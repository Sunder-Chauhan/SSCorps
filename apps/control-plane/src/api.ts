// Control-plane HTTP API (SSC-ARC-003). Two authentication paths, never mixed:
//  - humans: IdentityAdapter bearer session (local stub until OQ-ARC-01) → PDP;
//  - workloads (worker / verifier processes): HMAC workload credential naming one AI employee.
// Every handler takes its tenant from the credential, never from the request body.
import type { IncomingMessage } from 'node:http';
import type { HumanPrincipal, IdentityAdapter } from '@sscorps/adapters';
import { verifyTokenSignature, type WorkloadClaims } from '@sscorps/contracts';
import { withScope, type Pool } from '@sscorps/db';
import {
  authorize, cancelTask, claimTask, decideApproval, EngineError, pauseTask, placeHold, releaseHold, resolveSideEffect, resumeTask,
  retryTask, reviewVerdict, scopeOf, setEmergencyStop, settleEffects, submitArtifact, verificationCompleted, type EngineConfig,
} from './engine.ts';
import { HttpError, Router } from './http.ts';
import { chatWithAiCeo, createDirective, directiveReport, type ModelClient } from './orchestrator.ts';
import type { Principal } from './pdp.ts';

/** Public sign-in settings the Command Center needs for the OIDC code + PKCE flow (D8). No secrets. */
export interface AuthConfig { issuer: string; clientId: string; audience: string }
export interface ApiDeps { pool: Pool; identity: IdentityAdapter; model: ModelClient; engine: EngineConfig; workloadKey: string; tenantId: string; auth?: AuthConfig }

const STATUS: Record<string, number> = {
  DENIED: 403, AUTH_FAILED: 401, NOT_FOUND: 404, INVALID_REQUEST: 400, SCHEMA_VIOLATION: 422, SEPARATION_VIOLATION: 409,
  LEASE_LOST: 409, HELD: 423, PAUSED: 423, STOPPED: 423, NO_ELIGIBLE_VERIFIER: 409, PROVIDER_UNAVAILABLE: 503,
};

function wrap(e: unknown): never {
  if (e instanceof EngineError) throw new HttpError(STATUS[e.code] ?? 400, e.code, e.message);
  const pg = e as { code?: string; message?: string };
  // sec.fail raises SQLSTATE P0001 with "CODE: detail"; surface the catalogue code only.
  if (pg.code === 'P0001' && pg.message) {
    const code = pg.message.split(':')[0] ?? 'DENIED';
    throw new HttpError(STATUS[code] ?? 403, code, pg.message);
  }
  if (pg.code === '42501') throw new HttpError(403, 'DENIED', 'database permission denied');
  throw e;
}

function bearer(req: IncomingMessage): string {
  const h = req.headers.authorization ?? '';
  if (!h.startsWith('Bearer ')) throw new HttpError(401, 'AUTH_FAILED', 'missing bearer credential');
  return h.slice(7);
}

// The authenticated human of each request, so a refusal is audited against the person refused (PILOT-003).
const authenticated = new WeakMap<IncomingMessage, HumanPrincipal>();

async function human(deps: ApiDeps, req: IncomingMessage): Promise<HumanPrincipal> {
  const p = await deps.identity.verify(bearer(req));
  if (!p) throw new HttpError(401, 'AUTH_FAILED', 'invalid or expired session');
  authenticated.set(req, p);
  return p;
}

async function workload(deps: ApiDeps, req: IncomingMessage, role: WorkloadClaims['role']): Promise<{ employeeId: string; projectIds: string[] }> {
  const c = verifyTokenSignature(bearer(req), deps.workloadKey) as WorkloadClaims | undefined;
  if (!c || c.kind !== 'workload' || c.role !== role || c.tenant_id !== deps.tenantId || typeof c.exp !== 'number' || c.exp * 1000 <= Date.now()
    || !Array.isArray(c.project_ids) || c.project_ids.length === 0 || !c.project_ids.every((x) => typeof x === 'string')) {
    throw new HttpError(401, 'AUTH_FAILED', 'invalid workload credential');
  }
  // The subject must be an active AI employee whose role class fits the credential (VER-P6R-002).
  const e = await deps.pool.query<{ role_class: string; status: string }>('SELECT role_class, status FROM org.employee WHERE id = $1', [c.sub]);
  const emp = e.rows[0];
  const fits = role === 'verifier' ? emp?.role_class === 'verifier' : ['maker', 'senior_reviewer', 'lead'].includes(emp?.role_class ?? '');
  if (emp?.status !== 'active' || !fits) throw new HttpError(401, 'AUTH_FAILED', 'credential subject is not an active employee in this role');
  return { employeeId: c.sub, projectIds: c.project_ids };
}

const obj = (b: unknown): Record<string, unknown> => {
  if (typeof b !== 'object' || b === null || Array.isArray(b)) throw new HttpError(400, 'INVALID_REQUEST', 'JSON object body required');
  return b as Record<string, unknown>;
};
const str = (b: Record<string, unknown>, k: string): string => {
  const v = b[k];
  if (typeof v !== 'string' || !v) throw new HttpError(400, 'INVALID_REQUEST', `${k} required`);
  return v;
};
const ok = (body: unknown, status = 200) => ({ status, body });

export function buildApi(deps: ApiDeps): Router {
  const t = deps.tenantId;
  const router = new Router();
  // Every refused request leaves an audit row (SOC feed): who was refused, where and why.
  const r = {
    add(method: string, path: string, handler: Parameters<Router['add']>[2]): void {
      router.add(method, path, async (req, body, params) => {
        try {
          return await handler(req, body, params);
        } catch (e) {
          if (e instanceof HttpError && [401, 403, 423].includes(e.status)) {
            const who = authenticated.get(req);
            await withScope(deps.pool, { tenantId: t, actorKind: 'system', actorId: 'control-plane' }, (c) => c.query(
              `INSERT INTO audit.audit_event (tenant_id, actor_kind, actor_id, action, subject_type, subject_id, decision, detail)
               VALUES ($1, $2, $3, $4, 'route', $5, 'denied', $6)`,
              [t, who ? 'human' : 'system', who?.id ?? 'unauthenticated', `${method} ${path}`, path,
                { code: e.code, reason: e.message.slice(0, 200), ...(who ? { roles: who.roles } : {}) }])).catch(() => undefined);
          }
          throw e;
        }
      });
    },
  };
  const run = async <T>(f: () => Promise<T>): Promise<T> => { try { return await f(); } catch (e) { return wrap(e); } };

  r.add('GET', '/health', async () => ok({ status: 'ok', service: 'control-plane' }));
  r.add('GET', '/v1/auth/config', async () => ok(deps.auth
    ? { mode: 'oidc', issuer: deps.auth.issuer, client_id: deps.auth.clientId, audience: deps.auth.audience }
    : { mode: 'local' }));

  // ---- human: directives, approvals, holds, controls
  r.add('POST', '/v1/directives', async (req, body) => {
    const p = await human(deps, req); const b = obj(body);
    return ok(await run(() => createDirective({ pool: deps.pool, model: deps.model, tokenKey: deps.engine.tokenKey }, p, t,
      { projectId: str(b, 'project_id'), objective: str(b, 'objective'), budget: Number(b.budget ?? 10) })), 201);
  });
  r.add('GET', '/v1/directives/:id', async (req, _b, { id = '' }) => ok(await run(async () => directiveReport(deps.pool, await human(deps, req), t, id))));
  r.add('POST', '/v1/approvals/:id/decision', async (req, body, { id = '' }) => {
    const p = await human(deps, req); const d = str(obj(body), 'decision');
    if (!['approved', 'rejected', 'changes_requested'].includes(d)) throw new HttpError(400, 'INVALID_REQUEST', 'decision');
    return ok({ result: await run(() => decideApproval(deps.pool, p, t, { requestId: id, decision: d as 'approved' })) });
  });
  r.add('POST', '/v1/holds', async (req, body) => {
    const p = await human(deps, req); const b = obj(body);
    return ok({ hold_id: await run(() => placeHold(deps.pool, p, t, {
      holdType: str(b, 'hold_type') as 'security', office: str(b, 'office') as 'CISO', subjectType: str(b, 'subject_type') as 'task',
      subjectId: str(b, 'subject_id'), ...(typeof b.project_id === 'string' && b.project_id ? { projectId: b.project_id } : {}),
      reason: str(b, 'reason') })) }, 201);
  });
  r.add('POST', '/v1/holds/:id/release', async (req, _b, { id = '' }) => ok({ released: await run(async () => releaseHold(deps.pool, await human(deps, req), t, id)) }));
  const taskOp = (path: string, op: (pool: Pool, p: Principal, tenant: string, id: string) => Promise<unknown>) =>
    r.add('POST', `/v1/tasks/:id/${path}`, async (req, _b, { id = '' }) => ok({ state: await run(async () => op(deps.pool, await human(deps, req), t, id)) }));
  taskOp('pause', pauseTask); taskOp('resume', resumeTask); taskOp('cancel', cancelTask); taskOp('retry', retryTask);
  r.add('POST', '/v1/side-effects/:id/resolve', async (req, body, { id = '' }) => {
    const p = await human(deps, req); const b = obj(body);
    return ok({ state: await run(() => resolveSideEffect(deps.pool, p, t, { effectId: id, resolution: str(b, 'resolution') as 'COMMITTED', evidence: str(b, 'evidence') })) });
  });
  r.add('POST', '/v1/emergency-stop', async (req, body) => {
    const p = await human(deps, req); const b = obj(body);
    const input: Parameters<typeof setEmergencyStop>[3] = { scope: str(b, 'scope') as 'global', stopped: b.stopped !== false, reason: str(b, 'reason') };
    if (typeof b.scope_id === 'string') input.scopeId = b.scope_id;
    return ok({ paused_tasks: await run(() => setEmergencyStop(deps.pool, p, t, input)) });
  });
  r.add('POST', '/v1/reconcile', async (req) => { authorize(await human(deps, req), 'effect.settle'); return ok({ changed: await run(() => settleEffects(deps.pool, t)) }); });

  // ---- read models for the Command Center (all from the database; source labelled)
  // claimFields names the columns whose text an AI wrote (a plan's task titles, summaries built from them):
  // those are claims even inside a platform record, so the listing is 'mixed' and says which (VER-P8-CQO-005).
  const read = (path: string, sql: string, label: 'telemetry' | 'claim' | 'mixed', claimFields: string[] = []) =>
    r.add('GET', path, async (req) => {
      const p = await human(deps, req); authorize(p, 'read');
      const rows = await run(() => withScope(deps.pool, scopeOf(p, t), async (c) => (await c.query(sql)).rows));
      return ok({ source: claimFields.length ? 'mixed' : label, claim_fields: claimFields, rows });
    });
  read('/v1/tasks', `SELECT id, directive_id, title, department_id, state, maker_id, senior_reviewer_id, verifier_id, attempts, paused_by_kind,
      requires_tier4, required_offices, artifact_digest, last_error, updated_at FROM work.task ORDER BY created_at DESC LIMIT 200`, 'telemetry', ['title']);
  read('/v1/directives', `SELECT id, project_id, objective, status, plan_digest, plan_approved_by, budget_ceiling, created_at FROM work.directive ORDER BY created_at DESC LIMIT 50`, 'telemetry');
  read('/v1/approvals', `SELECT id, kind, task_id, directive_id, office, tier, summary, subject_digest, status, requested_by, created_at FROM assurance.approval_request
      ORDER BY (status = 'pending') DESC, created_at DESC LIMIT 100`, 'telemetry', ['summary']);
  read('/v1/holds', `SELECT h.*, (SELECT count(*) FROM assurance.hold_task x WHERE x.hold_id = h.id)::int AS tasks FROM assurance.hold h ORDER BY placed_at DESC LIMIT 100`, 'telemetry');
  read('/v1/events', `SELECT event_id, stream_id, seq, event_type, actor_kind, actor_id, source, payload, created_at FROM exec.events ORDER BY id DESC LIMIT 200`, 'mixed');
  read('/v1/audit', `SELECT id, actor_kind, actor_id, action, subject_type, subject_id, decision, detail, created_at FROM audit.audit_event ORDER BY id DESC LIMIT 200`, 'telemetry');
  read('/v1/budget', `SELECT b.project_id, b.ceiling, b.spent, (SELECT coalesce(sum(input_tokens + output_tokens), 0)::int FROM finops.usage_record u WHERE u.project_id = b.project_id) AS tokens
      FROM finops.budget b`, 'telemetry');
  read('/v1/side-effects', `SELECT id, task_id, effect_type, target, status, external_ref, resolved_by, updated_at FROM exec.side_effect ORDER BY updated_at DESC LIMIT 100`, 'telemetry');
  read('/v1/runtime-control', `SELECT scope, scope_id, stopped, changed_by, reason, changed_at FROM org.runtime_control ORDER BY changed_at DESC`, 'telemetry');
  read('/v1/employees', `SELECT id, department_id, title, role_class, ai_tier, status FROM org.employee ORDER BY department_id, id`, 'telemetry');
  read('/v1/usage', `SELECT employee_id, model_id, count(*)::int AS calls, sum(input_tokens)::int AS input_tokens, sum(output_tokens)::int AS output_tokens,
      sum(cost)::text AS cost FROM finops.usage_record GROUP BY employee_id, model_id ORDER BY sum(cost) DESC`, 'telemetry');
  read('/v1/soc', `SELECT id, seq, writer_role, actor_kind, actor_id, action, subject_type, subject_id, decision, detail, created_at FROM audit.audit_event
      WHERE decision IN ('denied', 'stopped', 'lifted') OR action IN ('PlaceHold', 'ReleaseHold', 'RecordSideEffectResult', 'DispatchSideEffect')
      ORDER BY id DESC LIMIT 200`, 'telemetry');
  r.add('POST', '/v1/chat', async (req, body) => {
    const p = await human(deps, req); const b = obj(body);
    return ok(await run(() => chatWithAiCeo({ pool: deps.pool, model: deps.model, tokenKey: deps.engine.tokenKey }, p, t,
      { projectId: str(b, 'project_id'), message: str(b, 'message') })));
  });
  read('/v1/verifications', `SELECT task_id, artifact_digest, verifier_id, overall, per_claim, created_at FROM assurance.verification_record ORDER BY created_at DESC LIMIT 100`, 'telemetry');

  // ---- workloads (Python worker / verifier processes)
  r.add('POST', '/v1/work/claim', async (req, body) => {
    const w = await workload(deps, req, 'worker'); const b = obj(body ?? {});
    const mode = (b.mode ?? 'work') as 'work' | 'review' | 'effects';
    if (!['work', 'review', 'effects'].includes(mode)) throw new HttpError(400, 'INVALID_REQUEST', 'mode');
    const claim = await run(() => claimTask(deps.pool, deps.engine, { employeeId: w.employeeId, tenantId: t, workerId: String(b.worker_id ?? w.employeeId), projectIds: w.projectIds }, mode));
    return claim ? ok(claim) : ok({ task: null });
  });
  r.add('POST', '/v1/work/:id/submit', async (req, body, { id = '' }) => {
    const w = await workload(deps, req, 'worker'); const b = obj(body);
    const input: Parameters<typeof submitArtifact>[3] = { taskId: id, attemptId: str(b, 'attempt_id'), content: obj(b.content), claims: (b.claims ?? []) as never };
    return ok({ artifact_digest: await run(() => submitArtifact(deps.pool, w.employeeId, t, input, w.projectIds)) });
  });
  r.add('POST', '/v1/work/:id/review', async (req, body, { id = '' }) => {
    const w = await workload(deps, req, 'worker'); const b = obj(body);
    return ok({ state: await run(() => reviewVerdict(deps.pool, w.employeeId, t, { taskId: id, attemptId: str(b, 'attempt_id'), digest: str(b, 'artifact_digest'),
      decision: str(b, 'decision') as 'pass', findings: Array.isArray(b.findings) ? b.findings : [] }, w.projectIds)) });
  });
  r.add('POST', '/v1/work/settle', async (req) => { await workload(deps, req, 'worker'); return ok({ changed: await run(() => settleEffects(deps.pool, t)) }); });
  r.add('POST', '/v1/verification/:id/completed', async (req, _b, { id = '' }) => {
    const w = await workload(deps, req, 'verifier');
    return ok({ state: await run(() => verificationCompleted(deps.pool, w.employeeId, t, id, w.projectIds)) });
  });
  return router;
}
