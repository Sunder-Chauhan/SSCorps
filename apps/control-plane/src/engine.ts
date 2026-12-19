// Task engine: the control plane is the sole writer of task state (SSC-ARC-001 §11.2, SSC-ARC-004 §1).
// Every state change goes through transition(), which checks the shared state machine, records a
// hash-chained TaskStateChanged event, an outbox row and an audit row in the same transaction.
import { randomUUID } from 'node:crypto';
import {
  allowedTransition, holdReleaseTarget, sha256Digest, signToken, type Actor, type CapabilityToken, type TaskState,
} from '@sscorps/contracts';
import { withScope, type Client, type Pool, type Scope } from '@sscorps/db';
import { decide, type Action, type Principal } from './pdp.ts';

export class EngineError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(`${code}: ${message}`);
    this.code = code;
  }
}

interface TaskRow {
  id: string; tenant_id: string; project_id: string; directive_id: string; department_id: string; title: string;
  spec: Record<string, unknown>; state: TaskState; paused_by_kind: string | null; paused_by_id: string | null;
  maker_id: string | null; senior_reviewer_id: string | null; verifier_id: string | null; requires_tier4: boolean;
  required_offices: string[]; depends_on: string[]; attempts: number; max_attempts: number; effects_dispatched: boolean;
  artifact_digest: string | null; rework_cycle: number; last_error: string | null;
}

export interface EngineConfig { tokenKey: string; leaseSeconds: number }

const SYSTEM: Principal = { kind: 'system', id: 'control-plane' };

function actorOf(p: Principal): Actor {
  return p.kind === 'human' ? 'human' : p.kind === 'employee' ? 'ai' : 'system';
}

export function scopeOf(p: Principal, tenantId: string, projects?: string | readonly string[]): Scope {
  const s: Scope = { tenantId, actorKind: p.kind, actorId: p.id };
  const list = typeof projects === 'string' ? [projects] : projects;
  if (list?.length) s.projectIds = [...list];
  if (p.kind === 'human') {
    s.actorRole = p.roles.join(',');
    if (p.stepUpAt) s.stepUpAt = p.stepUpAt;
  }
  return s;
}

export function authorize(p: Principal, action: Action, office?: string): void {
  const d = decide(p, action, office ? { office } : {});
  if (!d.allow) throw new EngineError('DENIED', d.reason);
}

// ---------------------------------------------------------------- recording helpers
export async function recordEvent(c: Client, t: { id: string; tenant_id: string; project_id: string }, type: string,
  p: Principal, payload: Record<string, unknown>): Promise<string> {
  const r = await c.query<{ event_id: string }>(
    `INSERT INTO exec.events (tenant_id, project_id, stream_id, seq, event_type, actor_kind, actor_id, source, payload, prev_hash, hash)
     VALUES ($1, $2, $3, 0, $4, $5, $6, 'telemetry', $7, '', '') RETURNING event_id`,
    [t.tenant_id, t.project_id, t.id, type, p.kind, p.id, payload]);
  await c.query(`INSERT INTO exec.outbox (tenant_id, project_id, topic, payload) VALUES ($1, $2, 'task', $3)`,
    [t.tenant_id, t.project_id, { task_id: t.id, event_type: type, ...payload }]);
  return r.rows[0]?.event_id ?? '';
}

export async function audit(c: Client, tenantId: string, projectId: string | null, p: Principal, action: string,
  subjectType: string, subjectId: string, decision: string, detail: Record<string, unknown> = {}): Promise<void> {
  await c.query(`INSERT INTO audit.audit_event (tenant_id, project_id, actor_kind, actor_id, action, subject_type, subject_id, decision, detail)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`, [tenantId, projectId, p.kind, p.id, action, subjectType, subjectId, decision, detail]);
}

async function lockTask(c: Client, taskId: string): Promise<TaskRow> {
  const r = await c.query<TaskRow>('SELECT * FROM work.task WHERE id = $1 FOR UPDATE', [taskId]);
  const t = r.rows[0];
  if (!t) throw new EngineError('NOT_FOUND', 'task');
  return t;
}

async function blockedReason(c: Client, taskId: string): Promise<string | null> {
  const r = await c.query<{ b: string | null }>('SELECT sec.task_blocked($1) AS b', [taskId]);
  return r.rows[0]?.b ?? null;
}

/** The single task-state writer. `as` is the principal whose authority the move uses. */
// Sending work back for rework starts a new checkpoint lineage (VER-P6-006).
const REWORK_FROM = new Set<TaskState>(['IN_REVIEW', 'IN_VERIFICATION', 'AWAITING_HUMAN']);

async function transition(c: Client, t: TaskRow, to: TaskState, as: Principal, guard: string,
  extra: { pausedBy?: Principal; lastError?: string; holdReleaseFrom?: TaskState } = {}): Promise<TaskRow> {
  const from = t.state;
  const ctx = t.paused_by_kind ? { pausedByKind: t.paused_by_kind as 'human' | 'employee' | 'system' } : {};
  // Leaving ON_HOLD follows the shared hold-release mapping (checked by the caller with holdReleaseTarget).
  const permitted = extra.holdReleaseFrom !== undefined
    ? from === 'ON_HOLD' && actorOf(as) === 'human' && holdReleaseTarget(extra.holdReleaseFrom, t.effects_dispatched, 'human') === to
    : allowedTransition(from, to, actorOf(as), ctx);
  if (!permitted) throw new EngineError('DENIED', `${as.kind} may not move ${from} → ${to}`);
  if (['READY', 'RUNNING', 'EXECUTING_EFFECTS'].includes(to) && to !== from) {
    const blocked = await blockedReason(c, t.id);
    if (blocked && !(to === 'READY' && from === 'RUNNING')) throw new EngineError(blocked, `task is ${blocked.toLowerCase()}`);
  }
  const pausedKind = to === 'PAUSED' ? (extra.pausedBy ?? as).kind : null;
  const pausedId = to === 'PAUSED' ? (extra.pausedBy ?? as).id : null;
  const r = await c.query<TaskRow>(
    `UPDATE work.task SET state = $2, paused_by_kind = $3, paused_by_id = $4, last_error = coalesce($5, last_error), updated_at = now(),
       rework_cycle = rework_cycle + $6 WHERE id = $1 RETURNING *`,
    [t.id, to, pausedKind, pausedId, extra.lastError ?? null, to === 'READY' && REWORK_FROM.has(from) ? 1 : 0]);
  await recordEvent(c, t, 'TaskStateChanged', as, { from, to, guard });
  await audit(c, t.tenant_id, t.project_id, as, 'TaskStateChanged', 'task', t.id, to, { from, guard });
  const row = r.rows[0];
  if (!row) throw new EngineError('NOT_FOUND', 'task');
  // Dependants become READY in the same transaction their last dependency completes in.
  if (to === 'COMPLETED' && row.directive_id) await releaseReadyTasks(c, row.directive_id);
  return row;
}

// ---------------------------------------------------------------- claim (ClaimTask, B5-03)
export type ClaimMode = 'work' | 'review' | 'effects';

export interface Claim { task: TaskRow; attemptId: string; leaseExpiresAt: string; token: string; feedback: unknown[] }

/** Expired leases: attempt ABANDONED; RUNNING → READY or FAILED; EXECUTING_EFFECTS/RECONCILING keep their state. */
async function sweepExpiredLeases(c: Client): Promise<void> {
  const expired = await c.query<{ id: string; task_id: string }>(
    `UPDATE exec.attempt SET status = 'ABANDONED', error_code = 'LEASE_LOST', ended_at = now()
     WHERE status = 'ACTIVE' AND lease_expires_at < now() RETURNING id, task_id`);
  for (const a of expired.rows) {
    const t = await lockTask(c, a.task_id);
    if (t.state !== 'RUNNING') continue;
    if (t.attempts >= t.max_attempts) await transition(c, t, 'FAILED', SYSTEM, 'retries_exhausted', { lastError: 'LEASE_LOST' });
    else await transition(c, t, 'READY', SYSTEM, 'lease_lost_or_retryable_failure', { lastError: 'LEASE_LOST' });
  }
}

// projectIds: the workload credential's projects. Workloads see and act only in those projects
// (VER-P6R2-001); trusted callers (tests, the Command Center) may omit them.
export async function claimTask(pool: Pool, cfg: EngineConfig,
  worker: { employeeId: string; tenantId: string; workerId: string; projectIds?: readonly string[] }, mode: ClaimMode): Promise<Claim | null> {
  const p: Principal = { kind: 'system', id: `scheduler:${worker.workerId}` };
  return withScope(pool, scopeOf(p, worker.tenantId, worker.projectIds), async (c) => {
    await sweepExpiredLeases(c);
    const stop = await c.query(`SELECT 1 FROM org.runtime_control WHERE stopped AND (scope = 'global' OR (scope = 'employee' AND scope_id = $1))`, [worker.employeeId]);
    // Project-scope stops are enforced per task through sec.task_blocked().
    if (stop.rowCount) return null;
    const emp = await c.query<{ spec_version: number; department_id: string; ai_tier: number; status: string }>(
      'SELECT spec_version, department_id, ai_tier, status FROM org.employee WHERE id = $1', [worker.employeeId]);
    const e = emp.rows[0];
    if (!e || e.status !== 'active') throw new EngineError('AUTH_FAILED', 'unknown or inactive employee');
    const where = {
      work: `t.state = 'READY' AND t.maker_id = $1`,
      review: `t.state = 'IN_REVIEW' AND t.senior_reviewer_id = $1`,
      effects: `t.state = 'EXECUTING_EFFECTS' AND t.maker_id = $1`,
    }[mode];
    const r = await c.query<TaskRow>(
      `SELECT t.* FROM work.task t
       WHERE ${where} AND sec.task_blocked(t.id) IS NULL
         AND NOT EXISTS (SELECT 1 FROM exec.attempt a WHERE a.task_id = t.id AND a.status = 'ACTIVE')
       ORDER BY t.created_at LIMIT 1 FOR UPDATE OF t SKIP LOCKED`, [worker.employeeId]);
    let t = r.rows[0];
    if (!t) return null;
    const attemptId = randomUUID();
    const lease = await c.query<{ exp: string }>(
      `INSERT INTO exec.attempt (id, tenant_id, project_id, task_id, employee_id, spec_version, lease_owner, lease_expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, now() + make_interval(secs => $8)) RETURNING lease_expires_at::text AS exp`,
      [attemptId, t.tenant_id, t.project_id, t.id, worker.employeeId, e.spec_version, worker.workerId, cfg.leaseSeconds]);
    if (mode === 'work') {
      await c.query('UPDATE work.task SET attempts = attempts + 1 WHERE id = $1', [t.id]);
      t = await transition(c, { ...t, attempts: t.attempts + 1 }, 'RUNNING', SYSTEM, 'claimed_with_lease');
    }
    await recordEvent(c, t, 'TaskAccepted', { kind: 'employee', id: worker.employeeId }, { attempt_id: attemptId, mode });
    const iat = Math.floor(Date.now() / 1000);
    const claims: CapabilityToken = {
      token_id: randomUUID(), iss: 'control-plane', aud: ['model-gateway', 'tool-gateway', 'db-session'], sub: worker.employeeId,
      spec_version: e.spec_version, task_id: t.id, attempt_id: attemptId, tenant_id: t.tenant_id, project_ids: [t.project_id],
      // A token allows only the model calls its mode needs (VER-P6R-004).
      purposes: mode === 'work' ? ['step'] : mode === 'review' ? ['review'] : [],
      department_id: e.department_id, ai_tier: e.ai_tier, allowed_tools: [], allowed_model_classes: ['standard'],
      budget_reservation_id: randomUUID(), data_classification_ceiling: 'internal', residency_policy: 'any', iat, exp: iat + 900,
    };
    // Rework: hand the maker the findings that sent the task back (review, verification, human), as data.
    const feedback: unknown[] = [];
    if (mode === 'work' && t.rework_cycle > 0) {
      const fb = await c.query<{ kind: string; detail: unknown }>(
        `(SELECT 'review' AS kind, findings AS detail, created_at FROM assurance.review WHERE task_id = $1 AND decision <> 'pass')
         UNION ALL (SELECT 'verification', per_claim, created_at FROM assurance.verification_record WHERE task_id = $1 AND overall = 'fail')
         ORDER BY created_at DESC LIMIT 5`, [t.id]);
      feedback.push(...fb.rows.map((r) => ({ kind: r.kind, detail: r.detail })));
      if (t.last_error) feedback.push({ kind: 'last_error', detail: t.last_error });
    }
    return { task: t, attemptId, leaseExpiresAt: lease.rows[0]?.exp ?? '', token: signToken(claims, cfg.tokenKey), feedback };
  });
}

async function activeAttempt(c: Client, attemptId: string, employeeId: string, taskId: string): Promise<void> {
  const r = await c.query(`SELECT 1 FROM exec.attempt WHERE id = $1 AND task_id = $2 AND employee_id = $3 AND status = 'ACTIVE' AND lease_expires_at > now()`,
    [attemptId, taskId, employeeId]);
  if (!r.rowCount) throw new EngineError('LEASE_LOST', 'attempt is not the active lease');
}

async function endAttempt(c: Client, attemptId: string, status: string): Promise<void> {
  await c.query(`UPDATE exec.attempt SET status = $2, ended_at = now() WHERE id = $1`, [attemptId, status]);
}

// ---------------------------------------------------------------- submit (ArtifactSubmitted)
export interface Claimed { claim: string; quote?: string; evidence_refs: { kind: 'event'; id: string }[] }

export async function submitArtifact(pool: Pool, employeeId: string, tenantId: string,
  input: { taskId: string; attemptId: string; content: Record<string, unknown>; claims: Claimed[]; openRisks?: string[]; untestedScope?: string[] },
  projectIds?: readonly string[]): Promise<string> {
  const p: Principal = { kind: 'employee', id: employeeId };
  return withScope(pool, scopeOf(p, tenantId, projectIds), async (c) => {
    let t = await lockTask(c, input.taskId);
    if (t.maker_id !== employeeId) throw new EngineError('DENIED', 'only the assigned maker submits');
    if (t.state !== 'RUNNING') throw new EngineError('INVALID_REQUEST', `task is ${t.state}`);
    await activeAttempt(c, input.attemptId, employeeId, t.id);
    // Proposed effects are exactly the recorded intents; the artifact digest covers them (SSC-ARC-001 §12.3 step 0).
    const fx = await c.query<{ idempotency_key: string; payload_digest: string; effect_type: string; target: string }>(
      `SELECT idempotency_key, payload_digest, effect_type, target FROM exec.side_effect WHERE task_id = $1 AND status = 'INTENT_RECORDED' ORDER BY idempotency_key`, [t.id]);
    const proposed = fx.rows;
    const digest = sha256Digest({ content: input.content, claims: input.claims, proposed_effects: proposed });
    const v = await c.query<{ n: number }>('SELECT coalesce(max(version), 0) + 1 AS n FROM work.artifact WHERE task_id = $1', [t.id]);
    await c.query(`INSERT INTO work.artifact (tenant_id, project_id, task_id, version, digest, content, claims, proposed_effects, open_risks, untested_scope, submitted_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) ON CONFLICT (task_id, digest) DO NOTHING`,
    [t.tenant_id, t.project_id, t.id, v.rows[0]?.n ?? 1, digest, input.content, JSON.stringify(input.claims), JSON.stringify(proposed),
      JSON.stringify(input.openRisks ?? []), JSON.stringify(input.untestedScope ?? []), employeeId]);
    await c.query('UPDATE work.task SET artifact_digest = $2 WHERE id = $1', [t.id, digest]);
    await endAttempt(c, input.attemptId, 'SUBMITTED');
    await recordEvent(c, t, 'ArtifactSubmitted', p, { artifact_digest: digest, proposed_effects: proposed.length });
    t = await transition(c, { ...t, artifact_digest: digest }, 'SUBMITTED', SYSTEM, 'artifact_submitted');
    await transition(c, t, 'IN_REVIEW', SYSTEM, 'senior_reviewer_assigned');
    return digest;
  });
}

// ---------------------------------------------------------------- review (ReviewVerdict)
export async function reviewVerdict(pool: Pool, reviewerId: string, tenantId: string,
  input: { taskId: string; attemptId: string; digest: string; decision: 'pass' | 'changes_requested'; findings: unknown[] },
  projectIds?: readonly string[]): Promise<TaskState> {
  const p: Principal = { kind: 'employee', id: reviewerId };
  return withScope(pool, scopeOf(p, tenantId, projectIds), async (c) => {
    const t = await lockTask(c, input.taskId);
    if (t.senior_reviewer_id !== reviewerId || t.maker_id === reviewerId) throw new EngineError('SEPARATION_VIOLATION', 'reviewer must be the assigned non-maker');
    if (t.state !== 'IN_REVIEW') throw new EngineError('INVALID_REQUEST', `task is ${t.state}`);
    if (t.artifact_digest !== input.digest) throw new EngineError('INVALID_REQUEST', 'review is not for the current artifact digest');
    await activeAttempt(c, input.attemptId, reviewerId, t.id);
    await c.query(`INSERT INTO assurance.review (tenant_id, project_id, task_id, artifact_digest, reviewer_id, decision, findings)
      VALUES ($1, $2, $3, $4, $5, $6, $7)`, [t.tenant_id, t.project_id, t.id, input.digest, reviewerId, input.decision, JSON.stringify(input.findings)]);
    await endAttempt(c, input.attemptId, 'SUBMITTED');
    await recordEvent(c, t, 'ReviewVerdict', p, { artifact_digest: input.digest, decision: input.decision });
    const to: TaskState = input.decision === 'pass' ? 'IN_VERIFICATION' : 'READY';
    const guard = input.decision === 'pass' ? 'review_passed_by_non_maker' : 'changes_requested_by_reviewer';
    return (await transition(c, t, to, p, guard)).state;
  });
}

// ---------------------------------------------------------------- after verification (VerificationVerdict)
async function openRequest(c: Client, t: TaskRow, kind: string, tier: number, summary: string, office: string | null): Promise<void> {
  const exists = await c.query(`SELECT 1 FROM assurance.approval_request WHERE task_id = $1 AND kind = $2 AND subject_digest = $3
      AND office IS NOT DISTINCT FROM $4 AND status = 'pending'`, [t.id, kind, t.artifact_digest, office]);
  if (exists.rowCount) return;
  await c.query(`INSERT INTO assurance.approval_request (tenant_id, project_id, task_id, kind, subject_digest, tier, summary, requested_by, office)
    VALUES ($1, $2, $3, $4, $5, $6, $7, 'control-plane', $8)`, [t.tenant_id, t.project_id, t.id, kind, t.artifact_digest, tier, summary, office]);
  await recordEvent(c, t, 'ApprovalRequested', SYSTEM, { kind, tier, office, subject_digest: t.artifact_digest });
}

/** Advance an IN_VERIFICATION task from the recorded verification and clearances on its current digest. */
async function advanceVerified(c: Client, taskId: string): Promise<TaskState> {
  const t = await lockTask(c, taskId);
  if (t.state !== 'IN_VERIFICATION') return t.state;
  const v = await c.query<{ overall: string }>(`SELECT overall FROM assurance.verification_record WHERE task_id = $1 AND artifact_digest = $2
      AND verifier_id = $3 ORDER BY created_at DESC LIMIT 1`, [t.id, t.artifact_digest, t.verifier_id]);
  const verdict = v.rows[0]?.overall;
  if (!verdict) return t.state;
  if (verdict === 'fail') return (await transition(c, t, 'READY', SYSTEM, 'verification_failed', { lastError: 'INSUFFICIENT_EVIDENCE' })).state;
  for (const office of t.required_offices) {
    const g = await c.query<{ decision: string }>(`SELECT decision FROM assurance.gate_record WHERE subject_id = $1 AND subject_digest = $2
        AND gate_kind = 'assurance_clearance' AND office = $3 ORDER BY decided_at DESC LIMIT 1`, [t.id, t.artifact_digest, office]);
    const d = g.rows[0]?.decision;
    if (!d) { await openRequest(c, t, 'assurance_clearance', 3, `${office} clearance for "${t.title}"`, office); return t.state; }
    if (d !== 'approved') return (await transition(c, t, 'READY', SYSTEM, 'verification_failed', { lastError: `${office} clearance ${d}` })).state;
  }
  const fx = await c.query<{ tier: number }>('SELECT sec.effect_tier(effect_type) AS tier FROM exec.side_effect WHERE task_id = $1 AND status = $2', [t.id, 'INTENT_RECORDED']);
  // Fail closed: any recorded effect whose registered tier is 4 (or that is unregistered) needs the Human CEO.
  if (t.requires_tier4 || fx.rows.some((r) => r.tier >= 4)) {
    await openRequest(c, t, 'human_approval', 4, `Tier 4 approval for "${t.title}"`, null);
    return (await transition(c, t, 'AWAITING_HUMAN', SYSTEM, 'verified_cleared_tier4_required')).state;
  }
  if (fx.rowCount) return (await transition(c, t, 'EXECUTING_EFFECTS', SYSTEM, 'verified_cleared_effects_below_tier4')).state;
  return (await transition(c, t, 'COMPLETED', SYSTEM, 'verified_cleared_no_effects')).state;
}

export async function verificationCompleted(pool: Pool, verifierId: string, tenantId: string, taskId: string,
  projectIds?: readonly string[]): Promise<TaskState> {
  return withScope(pool, scopeOf({ kind: 'employee', id: verifierId }, tenantId, projectIds), async (c) => {
    const t = await lockTask(c, taskId);
    if (t.verifier_id !== verifierId) throw new EngineError('DENIED', 'not the assigned verifier');
    const v = await c.query<{ overall: string }>('SELECT overall FROM assurance.verification_record WHERE task_id = $1 AND artifact_digest = $2 AND verifier_id = $3 ORDER BY created_at DESC LIMIT 1',
      [t.id, t.artifact_digest, verifierId]);
    await audit(c, t.tenant_id, t.project_id, { kind: 'employee', id: verifierId }, 'VerificationVerdict', 'task', t.id, v.rows[0]?.overall ?? 'missing', { artifact_digest: t.artifact_digest });
    return advanceVerified(c, taskId);
  });
}

// ---------------------------------------------------------------- human approvals and clearances
const SUPERSEDED = 'superseded' as const;

export async function decideApproval(pool: Pool, human: Principal, tenantId: string,
  input: { requestId: string; decision: 'approved' | 'rejected' | 'changes_requested' }): Promise<TaskState | 'plan'> {
  if (human.kind !== 'human') throw new EngineError('DENIED', 'approvals are decided by humans');
  const result = await decideInScope(pool, human, tenantId, input);
  if (result === SUPERSEDED) throw new EngineError('INVALID_REQUEST', 'artifact changed since the request; it was superseded');
  return result;
}

async function decideInScope(pool: Pool, human: Principal, tenantId: string,
  input: { requestId: string; decision: 'approved' | 'rejected' | 'changes_requested' }): Promise<TaskState | 'plan' | typeof SUPERSEDED> {
  if (human.kind !== 'human') throw new EngineError('DENIED', 'approvals are decided by humans');
  return withScope(pool, scopeOf(human, tenantId), async (c) => {
    const r = await c.query<{ id: string; kind: string; task_id: string | null; directive_id: string | null; subject_digest: string; office: string | null; status: string; project_id: string; tenant_id: string }>(
      'SELECT * FROM assurance.approval_request WHERE id = $1 FOR UPDATE', [input.requestId]);
    const req = r.rows[0];
    if (!req) throw new EngineError('NOT_FOUND', 'approval request');
    if (req.status !== 'pending') throw new EngineError('INVALID_REQUEST', `request is ${req.status}`);
    if (req.kind === 'plan') {
      authorize(human, 'plan.approve');
      await c.query(`UPDATE assurance.approval_request SET status = $2, decided_by = $3, decided_at = now() WHERE id = $1`, [req.id, input.decision, human.id]);
      if (input.decision === 'approved') await approvePlan(c, human, req.directive_id ?? '', req.subject_digest);
      return 'plan';
    }
    authorize(human, req.kind === 'human_approval' ? 'approval.human' : 'approval.clearance', req.office ?? undefined);
    const t = await lockTask(c, req.task_id ?? '');
    if (t.artifact_digest !== req.subject_digest) {
      // Committed with this transaction; the caller reports the refusal afterwards (VER-P6-010).
      await c.query(`UPDATE assurance.approval_request SET status = 'superseded' WHERE id = $1`, [req.id]);
      return SUPERSEDED;
    }
    const maker = t.maker_id ?? 'unknown';
    await c.query(`INSERT INTO assurance.gate_record (tenant_id, project_id, gate_kind, subject_type, subject_id, subject_digest, office, maker_id,
        decided_by, decided_by_kind, decision, step_up_at) VALUES ($1, $2, $3, 'task', $4, $5, $6, $7, $8, 'human', $9, $10)`,
    [t.tenant_id, t.project_id, req.kind, t.id, t.artifact_digest, req.office, maker, human.id, input.decision, human.stepUpAt ?? null]);
    await c.query(`UPDATE assurance.approval_request SET status = $2, decided_by = $3, decided_at = now() WHERE id = $1`, [req.id, input.decision, human.id]);
    await recordEvent(c, t, 'ApprovalDecided', human, { approval_request_id: req.id, kind: req.kind, office: req.office, decision: input.decision, subject_digest: t.artifact_digest });
    if (req.kind === 'assurance_clearance') return advanceVerified(c, t.id);
    if (input.decision !== 'approved') return (await transition(c, t, 'READY', human, 'human_requested_changes')).state;
    const fx = await c.query('SELECT 1 FROM exec.side_effect WHERE task_id = $1 AND status = $2', [t.id, 'INTENT_RECORDED']);
    return (await transition(c, t, fx.rowCount ? 'EXECUTING_EFFECTS' : 'COMPLETED', human,
      fx.rowCount ? 'human_approved_digest_effects_pending' : 'human_approved_digest_no_effects')).state;
  });
}

async function approvePlan(c: Client, human: Principal, directiveId: string, planDigest: string): Promise<void> {
  const d = await c.query<{ plan_digest: string; status: string }>('SELECT plan_digest, status FROM work.directive WHERE id = $1 FOR UPDATE', [directiveId]);
  const dir = d.rows[0];
  if (!dir || dir.status !== 'planned' || dir.plan_digest !== planDigest) throw new EngineError('INVALID_REQUEST', 'plan changed or not awaiting approval');
  await c.query(`UPDATE work.directive SET status = 'active', plan_approved_by = $2 WHERE id = $1`, [directiveId, human.id]);
  await releaseReadyTasks(c, directiveId);
}

/** PLANNED tasks of an active directive whose dependencies are all COMPLETED become READY. */
async function releaseReadyTasks(c: Client, directiveId: string): Promise<number> {
  const r = await c.query<TaskRow>(`SELECT t.* FROM work.task t JOIN work.directive d ON d.id = t.directive_id
      WHERE t.directive_id = $1 AND d.status = 'active' AND t.state = 'PLANNED'
        AND NOT EXISTS (SELECT 1 FROM work.task dep WHERE dep.id = ANY (t.depends_on) AND dep.state <> 'COMPLETED')
      FOR UPDATE OF t`, [directiveId]);
  for (const t of r.rows) await transition(c, t, 'READY', SYSTEM, 'plan_approved_and_dependencies_met');
  return r.rowCount ?? 0;
}

// ---------------------------------------------------------------- effects settlement and human resolution
/** Settle EXECUTING_EFFECTS tasks from the ledger (gateway-recorded outcomes). Also releases dependants. */
export async function settleEffects(pool: Pool, tenantId: string, staleAfter = '10 minutes'): Promise<number> {
  return withScope(pool, scopeOf(SYSTEM, tenantId), async (c) => {
    // A dispatch with no recorded result (gateway crash) becomes UNKNOWN, then the task reconciles (VER-P6-007).
    const stale = await c.query<{ id: string }>(`SELECT id FROM exec.side_effect WHERE status = 'DISPATCHED' AND updated_at < now() - $1::interval`, [staleAfter]);
    for (const e of stale.rows) await c.query('SELECT 1 FROM exec.mark_dispatch_unknown($1, $2::interval)', [e.id, staleAfter]);
    const r = await c.query<{ id: string }>(`SELECT id FROM work.task WHERE state = 'EXECUTING_EFFECTS'`);
    let changed = 0;
    for (const { id } of r.rows) {
      const t = await lockTask(c, id);
      const s = await c.query<{ status: string; n: number }>('SELECT status, count(*)::int AS n FROM exec.side_effect WHERE task_id = $1 GROUP BY status', [id]);
      const by = Object.fromEntries(s.rows.map((x) => [x.status, x.n]));
      if (by.FAILED) { await transition(c, t, 'FAILED', SYSTEM, 'effect_definitively_failed', { lastError: 'effect FAILED' }); changed++; }
      else if (by.UNKNOWN) { await transition(c, t, 'RECONCILING', SYSTEM, 'effect_unknown_or_not_found'); changed++; }
      else if (!by.INTENT_RECORDED && !by.DISPATCHED && by.COMMITTED) { await transition(c, t, 'COMPLETED', SYSTEM, 'all_effects_settled'); changed++; }
    }
    const dirs = await c.query<{ id: string }>(`SELECT id FROM work.directive WHERE status = 'active'`);
    for (const d of dirs.rows) {
      changed += await releaseReadyTasks(c, d.id);
      const open = await c.query(`SELECT 1 FROM work.task WHERE directive_id = $1 AND state NOT IN ('COMPLETED','CANCELLED')`, [d.id]);
      if (!open.rowCount) await c.query(`UPDATE work.directive SET status = 'completed' WHERE id = $1`, [d.id]);
    }
    return changed;
  });
}

export async function resolveSideEffect(pool: Pool, human: Principal, tenantId: string,
  input: { effectId: string; resolution: 'COMMITTED' | 'NOT_COMMITTED'; evidence: string }): Promise<TaskState> {
  authorize(human, 'effect.resolve');
  return withScope(pool, scopeOf(human, tenantId), async (c) => {
    const e = await c.query<{ task_id: string }>('SELECT task_id FROM exec.side_effect WHERE id = $1', [input.effectId]);
    const taskId = e.rows[0]?.task_id;
    if (!taskId) throw new EngineError('NOT_FOUND', 'side effect');
    const t = await lockTask(c, taskId);
    if (t.state !== 'RECONCILING') throw new EngineError('INVALID_REQUEST', `task is ${t.state}`);
    await c.query('SELECT exec.record_side_effect_resolution($1, $2, $3)', [input.effectId, input.resolution, input.evidence]);
    const s = await c.query<{ status: string; n: number }>('SELECT status, count(*)::int AS n FROM exec.side_effect WHERE task_id = $1 GROUP BY status', [taskId]);
    const by = Object.fromEntries(s.rows.map((x) => [x.status, x.n]));
    if (by.FAILED) return (await transition(c, t, 'FAILED', human, 'human_resolved_not_committed')).state;
    if (by.UNKNOWN || by.DISPATCHED) return t.state;
    if (by.INTENT_RECORDED) return (await transition(c, t, 'EXECUTING_EFFECTS', human, 'human_resolved_effects_remaining')).state;
    return (await transition(c, t, 'COMPLETED', human, 'human_resolved_all_settled')).state;
  });
}

// ---------------------------------------------------------------- holds (B5-08, B5-09, B5-17)
export async function placeHold(pool: Pool, p: Principal, tenantId: string,
  input: { holdType: 'security' | 'legal' | 'quality'; office: 'CISO' | 'CLO' | 'CQO' | 'HUMAN_CEO'; subjectType: 'task' | 'project'; subjectId: string; projectId?: string; reason: string }): Promise<string> {
  authorize(p, 'hold.place', input.office);
  return withScope(pool, scopeOf(p, tenantId), async (c) => {
    const ids = input.subjectType === 'task' ? [input.subjectId]
      : (await c.query<{ id: string }>(`SELECT id FROM work.task WHERE project_id = $1 AND state NOT IN ('COMPLETED','CANCELLED') ORDER BY id`, [input.subjectId])).rows.map((r) => r.id);
    // FOR UPDATE on every affected task orders the hold strictly against any in-flight dispatch (FOR SHARE).
    const tasks = [];
    for (const id of ids) tasks.push(await lockTask(c, id));
    // The hold's project is derived from its subject, never taken from the caller (VER-P8-CISO-002):
    // project-scoped readers such as the model gateway must see every hold that applies to them.
    let projectId: string;
    if (input.subjectType === 'task') {
      projectId = tasks[0]?.project_id ?? '';
    } else {
      const pr = await c.query<{ id: string }>('SELECT id FROM work.project WHERE id = $1', [input.subjectId]);
      if (!pr.rowCount) throw new EngineError('NOT_FOUND', 'project');
      projectId = input.subjectId;
    }
    if (input.projectId && input.projectId !== projectId) throw new EngineError('INVALID_REQUEST', 'project_id does not match the hold subject');
    const h = await c.query<{ id: string; placed_at: string }>(`INSERT INTO assurance.hold (tenant_id, project_id, hold_type, subject_type, subject_id, placed_by_office, placed_by, reason)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, placed_at`, [tenantId, projectId, input.holdType, input.subjectType, input.subjectId, input.office, p.id, input.reason]);
    const hold = h.rows[0];
    if (!hold) throw new EngineError('INVALID_REQUEST', 'hold not created');
    await audit(c, tenantId, projectId, p, 'PlaceHold', input.subjectType, input.subjectId, 'placed', { hold_id: hold.id, office: input.office, reason: input.reason });
    for (const t of tasks) {
      if (t.state === 'COMPLETED' || t.state === 'CANCELLED') throw new EngineError('INVALID_REQUEST', 'terminal tasks cannot be held');
      let pre: string = t.state;
      if (t.state === 'ON_HOLD') {
        const earliest = await c.query<{ pre_hold_state: string }>(`SELECT ht.pre_hold_state FROM assurance.hold_task ht JOIN assurance.hold h ON h.id = ht.hold_id
          WHERE ht.task_id = $1 AND h.released_at IS NULL ORDER BY ht.placed_at LIMIT 1`, [t.id]);
        pre = earliest.rows[0]?.pre_hold_state ?? 'FAILED';
      }
      await c.query(`INSERT INTO assurance.hold_task (hold_id, task_id, tenant_id, project_id, pre_hold_state, placed_at) VALUES ($1, $2, $3, $4, $5, $6)`,
        [hold.id, t.id, t.tenant_id, t.project_id, pre, hold.placed_at]);
      // A hold ends work in flight: the attempt loses model access at once, not when its lease expires.
      await c.query(`UPDATE exec.attempt SET status = 'CANCELLED', ended_at = now() WHERE task_id = $1 AND status = 'ACTIVE'`, [t.id]);
      if (t.state !== 'ON_HOLD') await transition(c, t, 'ON_HOLD', p, 'hold_placed');
      await recordEvent(c, t, 'HoldPlaced', p, { hold_id: hold.id, hold_type: input.holdType, office: input.office });
    }
    return hold.id;
  });
}

export async function releaseHold(pool: Pool, human: Principal, tenantId: string, holdId: string): Promise<Record<string, TaskState>> {
  if (human.kind !== 'human') throw new EngineError('DENIED', 'only a human releases a hold');
  return withScope(pool, scopeOf(human, tenantId), async (c) => {
    const h = await c.query<{ placed_by_office: string; released_at: string | null }>('SELECT placed_by_office, released_at FROM assurance.hold WHERE id = $1 FOR UPDATE', [holdId]);
    const hold = h.rows[0];
    if (!hold) throw new EngineError('NOT_FOUND', 'hold');
    if (hold.released_at) throw new EngineError('INVALID_REQUEST', 'hold already released');
    authorize(human, 'hold.release', hold.placed_by_office === 'HUMAN_CEO' ? undefined : hold.placed_by_office);
    const rows = await c.query<{ task_id: string }>('SELECT task_id FROM assurance.hold_task WHERE hold_id = $1 ORDER BY task_id', [holdId]);
    const tasks = [];
    for (const r of rows.rows) tasks.push(await lockTask(c, r.task_id));
    await c.query(`UPDATE assurance.hold SET released_at = now(), released_by = $2, released_by_kind = 'human' WHERE id = $1`, [holdId, human.id]);
    const out: Record<string, TaskState> = {};
    for (const t of tasks) {
      const others = await c.query(`SELECT 1 FROM assurance.hold_task ht JOIN assurance.hold h ON h.id = ht.hold_id WHERE ht.task_id = $1 AND h.released_at IS NULL`, [t.id]);
      if (others.rowCount) { out[t.id] = t.state; continue; }
      // placeHold copies the earliest pre-hold state into every overlapping hold's row (B5-17), so this hold's row is authoritative.
      const pre = await c.query<{ pre_hold_state: TaskState }>('SELECT pre_hold_state FROM assurance.hold_task WHERE hold_id = $1 AND task_id = $2', [holdId, t.id]);
      const preState = pre.rows[0]?.pre_hold_state;
      const target = preState ? holdReleaseTarget(preState, t.effects_dispatched, 'human') : undefined;
      if (!preState || !target) throw new EngineError('DENIED', `no permitted release target for ${t.id}`);
      await transition(c, t, target, human, 'hold_released', { holdReleaseFrom: preState });
      await recordEvent(c, t, 'HoldReleased', human, { hold_id: holdId, from: 'ON_HOLD', to: target, pre_hold_state: preState });
      await audit(c, t.tenant_id, t.project_id, human, 'ReleaseHold', 'task', t.id, target, { hold_id: holdId });
      out[t.id] = target;
    }
    return out;
  });
}

// ---------------------------------------------------------------- pause / resume / cancel / retry / emergency stop
export async function pauseTask(pool: Pool, p: Principal, tenantId: string, taskId: string): Promise<TaskState> {
  authorize(p, 'task.pause');
  return withScope(pool, scopeOf(p, tenantId), async (c) => (await transition(c, await lockTask(c, taskId), 'PAUSED', p, 'pause_or_emergency_stop')).state);
}

export async function resumeTask(pool: Pool, p: Principal, tenantId: string, taskId: string): Promise<TaskState> {
  authorize(p, 'task.resume');
  return withScope(pool, scopeOf(p, tenantId), async (c) => {
    const t = await lockTask(c, taskId);
    if (t.state !== 'PAUSED') throw new EngineError('INVALID_REQUEST', `task is ${t.state}; ResumeTask applies only to PAUSED`);
    if (t.paused_by_kind === 'employee' && p.kind === 'employee' && t.paused_by_id !== p.id) throw new EngineError('DENIED', 'only the pausing executive or a human may resume');
    return (await transition(c, t, 'READY', p, 'resume_authority_matches_paused_by')).state;
  });
}

export async function cancelTask(pool: Pool, p: Principal, tenantId: string, taskId: string): Promise<TaskState> {
  authorize(p, 'task.cancel');
  return withScope(pool, scopeOf(p, tenantId), async (c) => (await transition(c, await lockTask(c, taskId), 'CANCELLED', p, 'cancel_authorized')).state);
}

/** Human-only retry of a FAILED task; refused once any external effect was dispatched (B5-10). */
export async function retryTask(pool: Pool, p: Principal, tenantId: string, taskId: string): Promise<TaskState> {
  authorize(p, 'task.retry');
  return withScope(pool, scopeOf(p, tenantId), async (c) => {
    const t = await lockTask(c, taskId);
    if (t.effects_dispatched) throw new EngineError('DENIED', 'retry refused: an external effect was dispatched; reconcile instead');
    await c.query('UPDATE work.task SET attempts = 0 WHERE id = $1', [t.id]);
    return (await transition(c, { ...t, attempts: 0 }, 'READY', p, 'retry_and_no_effect_ever_dispatched')).state;
  });
}

export async function setEmergencyStop(pool: Pool, p: Principal, tenantId: string,
  input: { scope: 'global' | 'employee' | 'project'; scopeId?: string; stopped: boolean; reason: string }): Promise<number> {
  const scopeId = input.scope === 'global' ? '*' : input.scopeId;
  if (!scopeId) throw new EngineError('INVALID_REQUEST', 'scopeId required');
  authorize(p, input.stopped ? 'stop.activate' : input.scope === 'global' ? 'stop.lift.global' : 'stop.lift');
  return withScope(pool, scopeOf(p, tenantId), async (c) => {
    await c.query(`INSERT INTO org.runtime_control (tenant_id, scope, scope_id, stopped, changed_by, reason) VALUES ($6, $1, $2, $3, $4, $5)
      ON CONFLICT (tenant_id, scope, scope_id) DO UPDATE SET stopped = EXCLUDED.stopped, changed_by = EXCLUDED.changed_by, reason = EXCLUDED.reason, changed_at = now()`,
    [input.scope, scopeId, input.stopped, p.id, input.reason, tenantId]);
    await audit(c, tenantId, null, p, input.stopped ? 'EmergencyStopActivated' : 'EmergencyStopLifted', 'runtime_control', `${input.scope}:${scopeId}`, input.stopped ? 'stopped' : 'lifted', { reason: input.reason });
    if (!input.stopped) return 0;
    // Stop work in flight: READY/RUNNING tasks in scope are paused by the system (only a human may resume them).
    const filter = input.scope === 'global' ? '' : input.scope === 'project' ? 'AND project_id = $1' : 'AND maker_id = $1';
    const r = await c.query<{ id: string }>(`SELECT id FROM work.task WHERE state IN ('READY','RUNNING') ${filter}`, input.scope === 'global' ? [] : [scopeId]);
    const stopper: Principal = { kind: 'system', id: 'emergency-stop' };
    for (const { id } of r.rows) {
      const t = await lockTask(c, id);
      await c.query(`UPDATE exec.attempt SET status = 'CANCELLED', ended_at = now() WHERE task_id = $1 AND status = 'ACTIVE'`, [id]);
      await transition(c, t, 'PAUSED', stopper, 'pause_or_emergency_stop');
    }
    return r.rowCount ?? 0;
  });
}
