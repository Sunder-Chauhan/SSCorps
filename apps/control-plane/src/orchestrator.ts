// AI CEO orchestrator (SSC-ARC-001 §8). The AI CEO proposes; it never approves. A directive's plan is
// generated through the Model Gateway, validated, assigned with separation of duties, stored with its
// digest and sent to the human approval queue. No task runs until a human approves that exact digest.
import { sha256Digest, signToken, type CapabilityToken } from '@sscorps/contracts';
import { withScope, type Client, type Pool } from '@sscorps/db';
import { randomUUID } from 'node:crypto';
import { audit, authorize, EngineError, recordEvent, scopeOf } from './engine.ts';
import type { Principal } from './pdp.ts';

interface PlannedTask {
  title: string;
  department_id: string;
  steps: string[];
  depends_on: number[];
  requires_tier4: boolean;
  required_offices: ('CISO' | 'CLO' | 'CQO')[];
  effects: { type: string; target: string; payload: Record<string, unknown> }[];
}

export interface ModelClient {
  generate(token: string, request: { purpose: string; input: Record<string, unknown> }): Promise<{ output: string; event_id: string }>;
}

export class GatewayModelClient implements ModelClient {
  private readonly baseUrl: string;
  constructor(baseUrl: string) { this.baseUrl = baseUrl; }
  async generate(token: string, request: { purpose: string; input: Record<string, unknown> }): Promise<{ output: string; event_id: string }> {
    const res = await fetch(`${this.baseUrl}/v1/generate`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ ...request, idempotency_key: randomUUID() }),
    });
    const body = (await res.json()) as { output?: string; event_id?: string; error?: string; message?: string };
    if (!res.ok || typeof body.output !== 'string') throw new EngineError(body.error ?? 'PROVIDER_UNAVAILABLE', body.message ?? `gateway ${res.status}`);
    return { output: body.output, event_id: body.event_id ?? '' };
  }
}

/** Short-lived capability token for the AI CEO's own model calls (5 minutes, model gateway only). */
function aiCeoToken(tokenKey: string, tenantId: string, projectId: string, streamId: string, purpose: 'plan' | 'chat'): string {
  const iat = Math.floor(Date.now() / 1000);
  const claims: CapabilityToken = {
    token_id: randomUUID(), iss: 'control-plane', aud: ['model-gateway'], sub: 'ai-ceo', spec_version: 1, task_id: streamId,
    attempt_id: randomUUID(), tenant_id: tenantId, project_ids: [projectId], purposes: [purpose], department_id: 'executive', ai_tier: 2,
    allowed_tools: [], allowed_model_classes: ['standard'], budget_reservation_id: randomUUID(), data_classification_ceiling: 'internal',
    residency_policy: 'any', iat, exp: iat + 300,
  };
  return signToken(claims, tokenKey);
}

const MAX_TASKS = 12;
const MAX_STEPS = 8;

/** Validate the model's plan strictly: it is untrusted model output (SSC-SEC-005 §1.4). */
export function parsePlan(output: string, departments: ReadonlySet<string>, effectTier: (type: string) => number): PlannedTask[] {
  let raw: unknown;
  try { raw = JSON.parse(output); } catch { throw new EngineError('SCHEMA_VIOLATION', 'plan is not JSON'); }
  const tasks = (raw as { tasks?: unknown }).tasks;
  if (!Array.isArray(tasks) || tasks.length === 0 || tasks.length > MAX_TASKS) throw new EngineError('SCHEMA_VIOLATION', 'plan.tasks must have 1–12 entries');
  return tasks.map((t: unknown, i: number): PlannedTask => {
    const x = t as Record<string, unknown>;
    const fail = (m: string): never => { throw new EngineError('SCHEMA_VIOLATION', `task ${i}: ${m}`); };
    if (typeof x.title !== 'string' || !x.title || x.title.length > 200) fail('title');
    if (typeof x.department_id !== 'string' || !departments.has(x.department_id)) fail('unknown department');
    if (!Array.isArray(x.steps) || x.steps.length < 1 || x.steps.length > MAX_STEPS || !x.steps.every((s) => typeof s === 'string')) fail('steps');
    const deps = Array.isArray(x.depends_on) ? x.depends_on : [];
    if (!deps.every((d) => Number.isInteger(d) && (d as number) >= 0 && (d as number) < i)) fail('depends_on must reference earlier tasks');
    const offices = Array.isArray(x.required_offices) ? x.required_offices : [];
    if (!offices.every((o) => o === 'CISO' || o === 'CLO' || o === 'CQO')) fail('required_offices');
    const effects = Array.isArray(x.effects) ? x.effects : [];
    for (const e of effects as Record<string, unknown>[]) {
      if (typeof e.type !== 'string' || typeof e.target !== 'string' || typeof e.payload !== 'object' || e.payload === null) fail('effects');
    }
    // Tier comes from the effect registry, never from keywords; unregistered types are Tier 4 (VER-P6-001).
    const external = (effects as { type: string }[]).some((e) => effectTier(e.type) >= 4);
    return {
      title: x.title as string, department_id: x.department_id as string, steps: x.steps as string[], depends_on: deps as number[],
      requires_tier4: x.requires_tier4 === true || external, required_offices: offices as PlannedTask['required_offices'],
      effects: effects as PlannedTask['effects'],
    };
  });
}

async function pickAssignees(c: Client, departmentId: string, used: Map<string, number>): Promise<{ maker: string; reviewer: string; verifier: string }> {
  const r = await c.query<{ id: string; role_class: string; department_id: string }>(
    `SELECT id, role_class, department_id FROM org.employee WHERE status = 'active' AND (department_id = $1 OR role_class = 'verifier') ORDER BY id`, [departmentId]);
  const least = (role: string, exclude: string[]) => r.rows.filter((e) => e.role_class === role && !exclude.includes(e.id))
    .sort((a, b) => (used.get(a.id) ?? 0) - (used.get(b.id) ?? 0))[0]?.id;
  const maker = least('maker', []);
  const reviewer = maker ? least('senior_reviewer', [maker]) : undefined;
  const verifier = maker && reviewer ? least('verifier', [maker, reviewer]) : undefined;
  if (!maker || !reviewer || !verifier) throw new EngineError('NO_ELIGIBLE_VERIFIER', `department ${departmentId} lacks a maker, reviewer or independent verifier`);
  for (const id of [maker, reviewer, verifier]) used.set(id, (used.get(id) ?? 0) + 1);
  return { maker, reviewer, verifier };
}

export interface OrchestratorDeps { pool: Pool; model: ModelClient; tokenKey: string }

/** Human creates a directive; the AI CEO proposes a plan; a plan approval request is queued for a human. */
export async function createDirective(deps: OrchestratorDeps, human: Principal, tenantId: string,
  input: { projectId: string; objective: string; budget: number }): Promise<{ directiveId: string; planDigest: string; tasks: number }> {
  authorize(human, 'directive.create');
  if (!input.objective.trim() || input.objective.length > 4000) throw new EngineError('INVALID_REQUEST', 'objective must be 1–4000 characters');
  if (!(input.budget >= 0 && input.budget <= 100_000)) throw new EngineError('INVALID_REQUEST', 'budget out of range');
  const directiveId = await withScope(deps.pool, scopeOf(human, tenantId, input.projectId), async (c) => {
    // A held project takes no new directive and no budget increase (VER-P8R2-002); the gateway refuses the plan
    // call too, but by then the directive row and the budget would already be committed.
    const held = await c.query(`SELECT 1 FROM assurance.hold WHERE released_at IS NULL AND subject_type = 'project' AND subject_id = $1 LIMIT 1`, [input.projectId]);
    if (held.rowCount) throw new EngineError('HELD', 'project is on hold');
    const d = await c.query<{ id: string }>(`INSERT INTO work.directive (tenant_id, project_id, objective, budget_ceiling, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [tenantId, input.projectId, input.objective, input.budget, human.id]);
    await c.query(`INSERT INTO finops.budget (tenant_id, project_id, ceiling) VALUES ($1, $2, $3)
      ON CONFLICT (project_id) DO UPDATE SET ceiling = finops.budget.ceiling + EXCLUDED.ceiling`, [tenantId, input.projectId, input.budget]);
    const id = d.rows[0]?.id ?? '';
    await audit(c, tenantId, input.projectId, human, 'CreateDirective', 'directive', id, 'created', { objective: input.objective });
    return id;
  });
  // Planning call through the Model Gateway as the AI CEO (stream = directive id).
  const result = await deps.model.generate(aiCeoToken(deps.tokenKey, tenantId, input.projectId, directiveId, 'plan'), { purpose: 'plan', input: { objective: input.objective } });
  const ai: Principal = { kind: 'employee', id: 'ai-ceo' };
  return withScope(deps.pool, scopeOf(ai, tenantId, input.projectId), async (c) => {
    const deptRows = await c.query<{ id: string }>('SELECT id FROM org.department');
    const tiers = new Map((await c.query<{ effect_type: string; tier: number }>('SELECT effect_type, tier FROM org.effect_type')).rows.map((r) => [r.effect_type, r.tier]));
    const plan = parsePlan(result.output, new Set(deptRows.rows.map((r) => r.id)), (type) => tiers.get(type) ?? 4);
    const planDigest = sha256Digest({ directive_id: directiveId, tasks: plan });
    const used = new Map<string, number>();
    const ids: string[] = [];
    for (const [index, t] of plan.entries()) {
      const a = await pickAssignees(c, t.department_id, used);
      const id = randomUUID();
      await c.query(`INSERT INTO work.task (id, tenant_id, project_id, directive_id, department_id, title, spec, maker_id, senior_reviewer_id, verifier_id,
          requires_tier4, required_offices, depends_on) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [id, tenantId, input.projectId, directiveId, t.department_id, t.title, { plan_index: index, steps: t.steps, effects: t.effects, plan_evidence: result.event_id },
        a.maker, a.reviewer, a.verifier, t.requires_tier4, t.required_offices, t.depends_on.map((i) => ids[i])]);
      ids.push(id);
    }
    await c.query(`UPDATE work.directive SET status = 'planned', plan = $2, plan_digest = $3 WHERE id = $1`, [directiveId, JSON.stringify(plan), planDigest]);
    await c.query(`INSERT INTO assurance.approval_request (tenant_id, project_id, directive_id, kind, subject_digest, tier, summary, requested_by)
      VALUES ($1, $2, $3, 'plan', $4, 3, $5, 'ai-ceo')`, [tenantId, input.projectId, directiveId, planDigest, `Plan for: ${input.objective.slice(0, 120)} (${plan.length} tasks)`]);
    await recordEvent(c, { id: directiveId, tenant_id: tenantId, project_id: input.projectId }, 'PlanProposed', ai,
      { directive_id: directiveId, plan_digest: planDigest, tasks: plan.map((t) => t.title) });
    return { directiveId, planDigest, tasks: plan.length };
  });
}

/** Directive status report: every number comes from the database (projections), never from model text. */
export async function directiveReport(pool: Pool, p: Principal, tenantId: string, directiveId: string): Promise<Record<string, unknown>> {
  authorize(p, 'read');
  return withScope(pool, scopeOf(p, tenantId), async (c) => {
    const d = await c.query('SELECT id, objective, status, plan_digest, plan_approved_by, budget_ceiling FROM work.directive WHERE id = $1', [directiveId]);
    if (!d.rowCount) throw new EngineError('NOT_FOUND', 'directive');
    const tasks = await c.query(`SELECT id, title, department_id, state, maker_id, senior_reviewer_id, verifier_id, attempts, artifact_digest, last_error
      FROM work.task WHERE directive_id = $1 ORDER BY (spec->>'plan_index')::int`, [directiveId]);
    const spend = await c.query<{ cost: string; calls: number }>(`SELECT coalesce(sum(u.cost), 0)::text AS cost, count(*)::int AS calls FROM finops.usage_record u
      WHERE u.task_id IN (SELECT id FROM work.task WHERE directive_id = $1)`, [directiveId]);
    const byState: Record<string, number> = {};
    for (const t of tasks.rows as { state: string }[]) byState[t.state] = (byState[t.state] ?? 0) + 1;
    return { directive: d.rows[0], tasks: tasks.rows, by_state: byState, spend: spend.rows[0], source: 'telemetry' };
  });
}

/**
 * AI CEO chat. Facts come from the database and are labelled telemetry; the AI CEO's words are
 * returned separately and labelled as a claim. The chat can explain and propose; it cannot approve,
 * release holds or change state (those are separate, PDP-checked human actions).
 */
export async function chatWithAiCeo(deps: OrchestratorDeps, human: Principal, tenantId: string,
  input: { projectId: string; message: string }): Promise<Record<string, unknown>> {
  authorize(human, 'read');
  if (!input.message.trim() || input.message.length > 2000) throw new EngineError('INVALID_REQUEST', 'message must be 1–2000 characters');
  const facts = await withScope(deps.pool, scopeOf(human, tenantId, input.projectId), async (c) => {
    const byState = await c.query<{ state: string; n: number }>('SELECT state, count(*)::int AS n FROM work.task WHERE project_id = $1 GROUP BY state', [input.projectId]);
    const pendingApprovals = await c.query<{ n: number }>("SELECT count(*)::int AS n FROM assurance.approval_request WHERE project_id = $1 AND status = 'pending'", [input.projectId]);
    const holds = await c.query<{ n: number }>('SELECT count(*)::int AS n FROM assurance.hold WHERE project_id = $1 AND released_at IS NULL', [input.projectId]);
    const budget = await c.query<{ ceiling: string; spent: string }>('SELECT ceiling::text, spent::text FROM finops.budget WHERE project_id = $1', [input.projectId]);
    return { tasks_by_state: Object.fromEntries(byState.rows.map((r) => [r.state, r.n])), pending_approvals: pendingApprovals.rows[0]?.n ?? 0,
      active_holds: holds.rows[0]?.n ?? 0, budget: budget.rows[0] ?? null };
  });
  const stream = randomUUID();
  const reply = await deps.model.generate(aiCeoToken(deps.tokenKey, tenantId, input.projectId, stream, 'chat'), { purpose: 'chat', input: { message: input.message, facts } });
  await withScope(deps.pool, scopeOf(human, tenantId, input.projectId), (c) =>
    audit(c, tenantId, input.projectId, human, 'ChatWithAiCeo', 'chat', stream, 'answered', { message: input.message.slice(0, 200) }));
  return { facts: { source: 'telemetry', ...facts }, reply: { source: 'claim', author: 'ai-ceo', text: reply.output, evidence_event: reply.event_id } };
}
