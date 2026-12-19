// Engine guarantees against the real database (Phase 5 backlog tests that needed the engine):
// B5-02 #2 ledger transitions, B5-03/B5-11 lease expiry keeps effect states, B5-04 spec version on
// attempts, B5-06 pause/resume authority, B5-08/B5-17 hold release mapping and overlapping holds,
// B5-09 hold vs dispatch ordering, B5-10 retry after dispatch, B5-14 NOT_COMMITTED → FAILED.
import { randomUUID } from 'node:crypto';
import type { HumanPrincipal, HumanRole } from '@sscorps/adapters';
import { createPool, withScope, type Pool } from '@sscorps/db';
import { seedTenant } from '@sscorps/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  claimTask, decideApproval, pauseTask, placeHold, releaseHold, resolveSideEffect, resumeTask, retryTask, setEmergencyStop, settleEffects,
} from './engine.ts';
import type { Principal } from './pdp.ts';

const hasDb = Boolean(process.env.SSCORPS_DATABASE_URL && process.env.SSCORPS_CONTROL_DATABASE_URL);
const human = (id: string, role: HumanRole, stepUp = true): HumanPrincipal =>
  ({ kind: 'human', id, roles: [role], ...(stepUp ? { stepUpAt: new Date() } : {}) });
const CEO = human('human:ceo', 'human_ceo');
const CISO = human('human:ciso', 'ciso');
const CLO = human('human:clo', 'clo');
const ADMIN = human('human:admin', 'human_admin');
const AI_CEO: Principal = { kind: 'employee', id: 'ai-ceo', roleClass: 'executive' };
const ENGINE = { tokenKey: 'engine-test-token-key-0123456789abcdef', leaseSeconds: 60 };

describe.skipIf(!hasDb)('task engine guarantees', () => {
  let owner: Pool; let control: Pool; let gateway: Pool;
  let tenantId = ''; let projectId = ''; let directiveId = '';

  const task = async (state: string, extra: { effectsDispatched?: boolean; maker?: string } = {}) => {
    const id = randomUUID();
    await owner.query(`INSERT INTO work.task (id, tenant_id, project_id, directive_id, department_id, title, state, maker_id, senior_reviewer_id,
        verifier_id, effects_dispatched) VALUES ($1, $2, $3, $4, 'engineering', 'Engine test', $5, $6, 'eng-reviewer-01', 'cqo-verifier-01', $7)`,
    [id, tenantId, projectId, directiveId, state, extra.maker ?? 'eng-maker-01', extra.effectsDispatched ?? false]);
    return id;
  };
  const attempt = async (taskId: string, expired: boolean) => {
    const id = randomUUID();
    await owner.query(`INSERT INTO exec.attempt (id, tenant_id, project_id, task_id, employee_id, spec_version, lease_owner, lease_expires_at)
      VALUES ($1, $2, $3, $4, 'eng-maker-01', 1, 'test', now() + $5::interval)`, [id, tenantId, projectId, taskId, expired ? '-1 minute' : '5 minutes']);
    return id;
  };
  const effect = async (taskId: string, attemptId: string, status: string) => {
    const r = await owner.query<{ id: string }>(`INSERT INTO exec.side_effect (tenant_id, project_id, task_id, attempt_id, effect_type, target, payload,
        payload_digest, idempotency_key, status) VALUES ($1, $2, $3, $4, 'repo.commit', 'sandbox', '{}', 'sha256:x', $5, $6) RETURNING id`,
    [tenantId, projectId, taskId, attemptId, `key-${randomUUID()}`, status]);
    return r.rows[0]?.id ?? '';
  };
  const stateOf = async (id: string) => (await owner.query<{ state: string }>('SELECT state FROM work.task WHERE id = $1', [id])).rows[0]?.state;
  const hold = (p: Principal, office: 'CISO' | 'CLO', taskId: string) => placeHold(control, p, tenantId, {
    holdType: office === 'CISO' ? 'security' : 'legal', office, subjectType: 'task', subjectId: taskId, projectId, reason: 'engine test' });

  beforeAll(async () => {
    owner = createPool(process.env.SSCORPS_DATABASE_URL ?? '');
    control = createPool(process.env.SSCORPS_CONTROL_DATABASE_URL ?? '');
    gateway = createPool(process.env.SSCORPS_GATEWAY_DATABASE_URL ?? '');
    ({ tenantId, projectId } = await seedTenant(owner));
    directiveId = randomUUID();
    await owner.query(`INSERT INTO work.directive (id, tenant_id, project_id, objective, budget_ceiling, created_by, status)
      VALUES ($1, $2, $3, 'engine tests', 1, 'human:ceo', 'active')`, [directiveId, tenantId, projectId]);
  });
  afterAll(async () => {
    await owner.query(`DELETE FROM org.runtime_control WHERE changed_by IN ('human:ceo', 'human:admin')`);
    await Promise.all([owner.end(), control.end(), gateway.end()]);
  });

  it('B5-17: overlapping holds release only when the last one is lifted, to the earliest pre-hold state', async () => {
    const id = await task('READY');
    const h1 = await hold(CISO, 'CISO', id);
    const h2 = await hold(CLO, 'CLO', id);
    await expect(releaseHold(control, CLO, tenantId, h1)).rejects.toThrow(/DENIED/); // CLO cannot lift a CISO hold
    await expect(releaseHold(control, AI_CEO, tenantId, h1)).rejects.toThrow(/DENIED/);
    expect(await releaseHold(control, CISO, tenantId, h1)).toEqual({ [id]: 'ON_HOLD' });
    expect(await releaseHold(control, CLO, tenantId, h2)).toEqual({ [id]: 'READY' });
  });

  it('B5-08: a held task that already dispatched an effect returns to EXECUTING_EFFECTS, never READY', async () => {
    const id = await task('EXECUTING_EFFECTS', { effectsDispatched: true });
    const h = await hold(CISO, 'CISO', id);
    expect(await releaseHold(control, CISO, tenantId, h)).toEqual({ [id]: 'EXECUTING_EFFECTS' });
    const review = await task('AWAITING_HUMAN');
    const h2 = await hold(CLO, 'CLO', review);
    expect(await releaseHold(control, human('human:clo', 'clo', false), tenantId, h2).catch((e: Error) => e.message)).toMatch(/step-up/);
    expect(await releaseHold(control, CLO, tenantId, h2)).toEqual({ [review]: 'IN_REVIEW' });
  });

  it('VER-P6-011: an office places and releases only its own holds; the Human CEO cannot lift an office veto', async () => {
    const id = await task('READY');
    await expect(hold(CLO, 'CISO', id)).rejects.toThrow(/DENIED/); // a CLO cannot place a hold in the CISO's name
    await expect(hold(CEO, 'CISO', id)).rejects.toThrow(/DENIED/);
    const h = await hold(CISO, 'CISO', id);
    await expect(releaseHold(control, CEO, tenantId, h)).rejects.toThrow(/DENIED/);
    expect(await releaseHold(control, CISO, tenantId, h)).toEqual({ [id]: 'READY' });
    const events = await owner.query<{ event_type: string }>(`SELECT event_type FROM exec.events WHERE stream_id = $1 ORDER BY seq`, [id]);
    // VER-P6-009: release goes through the shared transition path, so it leaves a TaskStateChanged event.
    expect(events.rows.map((e) => e.event_type)).toContain('TaskStateChanged');
  });

  it('VER-P8-CISO-002: a hold takes its project from the subject and ends work in flight', async () => {
    const id = await task('RUNNING');
    const a = await attempt(id, false);
    await expect(placeHold(control, CISO, tenantId, { holdType: 'security', office: 'CISO', subjectType: 'task', subjectId: id,
      projectId: randomUUID(), reason: 'wrong project' })).rejects.toThrow(/does not match/);
    const h = await placeHold(control, CISO, tenantId, { holdType: 'security', office: 'CISO', subjectType: 'task', subjectId: id, reason: 'derived' });
    expect((await owner.query('SELECT project_id FROM assurance.hold WHERE id = $1', [h])).rows[0]?.project_id).toBe(projectId);
    expect((await owner.query('SELECT status FROM exec.attempt WHERE id = $1', [a])).rows[0]?.status).toBe('CANCELLED');
    await expect(placeHold(control, CISO, tenantId, { holdType: 'security', office: 'CISO', subjectType: 'project', subjectId: randomUUID(), reason: 'x' }))
      .rejects.toThrow(/NOT_FOUND/);
    await releaseHold(control, CISO, tenantId, h);
  });

  it('VER-P6-014: the real placeHold waits behind a dispatch lock, then the dispatch re-check refuses the held task', async () => {
    const id = await task('EXECUTING_EFFECTS');
    const effectId = await effect(id, await attempt(id, false), 'INTENT_RECORDED');
    // begin_dispatch (SECURITY DEFINER) takes FOR SHARE on the task first; hold the same lock here.
    const dispatcher = await owner.connect();
    let held = false;
    try {
      await dispatcher.query('BEGIN');
      await dispatcher.query('SELECT 1 FROM work.task WHERE id = $1 FOR SHARE', [id]);
      const placing = hold(CISO, 'CISO', id).finally(() => { held = true; });
      await new Promise((r) => setTimeout(r, 400));
      expect(held).toBe(false); // placeHold's FOR UPDATE waits for the in-flight dispatch transaction
      await dispatcher.query('COMMIT');
      await placing;
    } finally {
      dispatcher.release();
    }
    expect(await stateOf(id)).toBe('ON_HOLD');
    await expect(withScope(gateway, { tenantId, actorKind: 'system', actorId: 'gateway' }, (c) =>
      c.query('SELECT * FROM exec.begin_dispatch($1)', [effectId]))).rejects.toThrow(/GATE_RECHECK_FAILED/);
  });

  it('B5-09: a hold placed during a dispatch re-check is ordered before it; the dispatch is refused', async () => {
    const id = await task('EXECUTING_EFFECTS');
    const effectId = await effect(id, await attempt(id, false), 'INTENT_RECORDED');
    const holder = await control.connect();
    try {
      await holder.query('BEGIN');
      await holder.query(`SELECT set_config('app.tenant_id', $1, true), set_config('app.actor_kind', 'human', true)`, [tenantId]);
      await holder.query('SELECT 1 FROM work.task WHERE id = $1 FOR UPDATE', [id]); // what placeHold takes first
      let settled = false;
      const dispatch = withScope(gateway, { tenantId, actorKind: 'system', actorId: 'gateway' }, (c) =>
        c.query('SELECT * FROM exec.begin_dispatch($1)', [effectId])).finally(() => { settled = true; });
      dispatch.catch(() => undefined);
      await new Promise((r) => setTimeout(r, 400));
      expect(settled).toBe(false); // FOR SHARE waits behind the hold's FOR UPDATE
      await holder.query(`UPDATE work.task SET state = 'ON_HOLD' WHERE id = $1`, [id]);
      await holder.query('COMMIT');
      await expect(dispatch).rejects.toThrow(/GATE_RECHECK_FAILED: task is ON_HOLD/);
    } finally {
      holder.release();
    }
    expect((await owner.query('SELECT status FROM exec.side_effect WHERE id = $1', [effectId])).rows[0]?.status).toBe('INTENT_RECORDED');
  });

  it('B5-03/B5-11: an expired lease never moves EXECUTING_EFFECTS or RECONCILING', async () => {
    const fx = await task('EXECUTING_EFFECTS');
    const rec = await task('RECONCILING');
    const run = await task('RUNNING');
    for (const id of [fx, rec, run]) await attempt(id, true);
    await claimTask(control, ENGINE, { employeeId: 'eng-reviewer-01', tenantId, workerId: 'sweeper' }, 'review');
    expect([await stateOf(fx), await stateOf(rec), await stateOf(run)]).toEqual(['EXECUTING_EFFECTS', 'RECONCILING', 'READY']);
    const abandoned = await owner.query(`SELECT count(*)::int AS n FROM exec.attempt WHERE task_id = ANY($1) AND status = 'ABANDONED'`, [[fx, rec, run]]);
    expect(abandoned.rows[0]?.n).toBe(3);
  });

  it('B5-04: every attempt records the employee spec version it ran under', async () => {
    await task('READY', { maker: 'eng-maker-01' });
    const claim = await claimTask(control, ENGINE, { employeeId: 'eng-maker-01', tenantId, workerId: 'spec' }, 'work');
    expect(claim).not.toBeNull();
    const r = await owner.query<{ a: number; e: number }>(`SELECT a.spec_version AS a, e.spec_version AS e FROM exec.attempt a
      JOIN org.employee e ON e.id = a.employee_id WHERE a.id = $1`, [claim?.attemptId]);
    expect(r.rows[0]?.a).toBe(r.rows[0]?.e);
    await owner.query(`UPDATE work.task SET state = 'CANCELLED' WHERE id = $1`, [claim?.task.id]);
    await owner.query(`UPDATE exec.attempt SET status = 'CANCELLED' WHERE id = $1`, [claim?.attemptId]);
  });

  it('B5-14/B5-10: NOT_COMMITTED makes the task FAILED (never COMPLETED) and retry is refused after dispatch', async () => {
    const id = await task('RECONCILING', { effectsDispatched: true });
    const fx = await effect(id, await attempt(id, false), 'UNKNOWN');
    const stale = human('human:ceo', 'human_ceo', false);
    await expect(resolveSideEffect(control, stale, tenantId, { effectId: fx, resolution: 'NOT_COMMITTED', evidence: 'provider console shows nothing' }))
      .rejects.toThrow(/step-up/);
    expect(await resolveSideEffect(control, CEO, tenantId, { effectId: fx, resolution: 'NOT_COMMITTED', evidence: 'provider console shows nothing' })).toBe('FAILED');
    await expect(retryTask(control, CEO, tenantId, id)).rejects.toThrow(/dispatched/);
    await expect(retryTask(control, AI_CEO, tenantId, await task('FAILED'))).rejects.toThrow(/DENIED/);
    expect(await retryTask(control, ADMIN, tenantId, await task('FAILED'))).toBe('READY');
  });

  it('VER-P6-010: a request whose artifact changed is superseded, and the supersede is committed', async () => {
    const id = await task('AWAITING_HUMAN');
    await owner.query("UPDATE work.task SET artifact_digest = 'sha256:new' WHERE id = $1", [id]);
    const r = await owner.query<{ id: string }>(`INSERT INTO assurance.approval_request (tenant_id, project_id, task_id, kind, subject_digest, tier, summary, requested_by)
      VALUES ($1, $2, $3, 'human_approval', 'sha256:old', 4, 'engine test', 'system') RETURNING id`, [tenantId, projectId, id]);
    const req = r.rows[0]?.id ?? '';
    await expect(decideApproval(control, CEO, tenantId, { requestId: req, decision: 'approved' })).rejects.toThrow(/superseded/);
    expect((await owner.query('SELECT status FROM assurance.approval_request WHERE id = $1', [req])).rows[0]?.status).toBe('superseded');
    expect(await stateOf(id)).toBe('AWAITING_HUMAN');
  });

  it('VER-P6-007: a dispatch with no recorded result becomes UNKNOWN and its task moves to RECONCILING', async () => {
    const id = await task('EXECUTING_EFFECTS', { effectsDispatched: true });
    const fx = await effect(id, await attempt(id, false), 'DISPATCHED');
    await owner.query("UPDATE exec.side_effect SET updated_at = now() - interval '20 minutes' WHERE id = $1", [fx]);
    await settleEffects(control, tenantId, '10 minutes');
    expect((await owner.query('SELECT status FROM exec.side_effect WHERE id = $1', [fx])).rows[0]?.status).toBe('UNKNOWN');
    expect(await stateOf(id)).toBe('RECONCILING');
  });

  it('VER-P6-013: an emergency stop applies to its own tenant only', async () => {
    const other = await seedTenant(owner);
    const otherDirective = randomUUID();
    await owner.query(`INSERT INTO work.directive (id, tenant_id, project_id, objective, budget_ceiling, created_by, status)
      VALUES ($1, $2, $3, 'other tenant', 1, 'human:ceo', 'active')`, [otherDirective, other.tenantId, other.projectId]);
    const otherTask = randomUUID();
    await owner.query(`INSERT INTO work.task (id, tenant_id, project_id, directive_id, department_id, title, state, maker_id, senior_reviewer_id, verifier_id)
      VALUES ($1, $2, $3, $4, 'engineering', 'Other tenant task', 'READY', 'eng-maker-01', 'eng-reviewer-01', 'cqo-verifier-01')`,
    [otherTask, other.tenantId, other.projectId, otherDirective]);
    const mine = await task('READY', { maker: 'mkt-maker-01' });
    await owner.query("UPDATE work.task SET department_id = 'marketing', senior_reviewer_id = 'mkt-reviewer-01' WHERE id = $1", [mine]);
    const claimMine = () => claimTask(control, ENGINE, { employeeId: 'mkt-maker-01', tenantId, workerId: 'w' }, 'work');
    await setEmergencyStop(control, CEO, tenantId, { scope: 'global', stopped: true, reason: 'tenant isolation test' });
    try {
      expect(await claimMine()).toBeNull(); // stopped here
      const claim = await claimTask(control, ENGINE, { employeeId: 'eng-maker-01', tenantId: other.tenantId, workerId: 'w' }, 'work');
      expect(claim?.task.id).toBe(otherTask); // but not in the other tenant
    } finally {
      await setEmergencyStop(control, CEO, tenantId, { scope: 'global', stopped: false, reason: 'test done' });
    }
    expect(await stateOf(mine)).toBe('PAUSED'); // the stop paused this tenant's ready work …
    expect(await stateOf(otherTask)).toBe('RUNNING'); // … and left the other tenant's alone
  });

  it('B5-06: AI cannot resume a human or emergency-stop pause; only the human CEO lifts a global stop', async () => {
    const id = await task('READY');
    expect(await pauseTask(control, ADMIN, tenantId, id)).toBe('PAUSED');
    await expect(resumeTask(control, AI_CEO, tenantId, id)).rejects.toThrow(/DENIED/);
    expect(await resumeTask(control, ADMIN, tenantId, id)).toBe('READY');
    expect(await pauseTask(control, AI_CEO, tenantId, id)).toBe('PAUSED');
    expect(await resumeTask(control, AI_CEO, tenantId, id)).toBe('READY'); // the pausing executive may resume its own pause

    const stopped = await task('READY');
    expect(await setEmergencyStop(control, ADMIN, tenantId, { scope: 'global', stopped: true, reason: 'engine test' })).toBeGreaterThan(0);
    expect(await stateOf(stopped)).toBe('PAUSED');
    expect(await claimTask(control, ENGINE, { employeeId: 'eng-maker-01', tenantId, workerId: 'stopped' }, 'work')).toBeNull();
    await expect(resumeTask(control, AI_CEO, tenantId, stopped)).rejects.toThrow(/DENIED/);
    await expect(setEmergencyStop(control, ADMIN, tenantId, { scope: 'global', stopped: false, reason: 'lift' })).rejects.toThrow(/DENIED/);
    await setEmergencyStop(control, CEO, tenantId, { scope: 'global', stopped: false, reason: 'lift' });
    expect(await resumeTask(control, CEO, tenantId, stopped)).toBe('READY');
  });

  it('B5-02 #2: the gateway can make exactly the permitted ledger transitions', async () => {
    const statuses = ['INTENT_RECORDED', 'DISPATCHED', 'COMMITTED', 'FAILED', 'UNKNOWN', 'CANCELLED_BEFORE_COMMIT', 'COMPENSATED'];
    const allowed = new Set(['DISPATCHED>COMMITTED', 'DISPATCHED>FAILED', 'DISPATCHED>UNKNOWN', 'UNKNOWN>COMMITTED', 'UNKNOWN>FAILED']);
    const id = await task('EXECUTING_EFFECTS');
    const att = await attempt(id, false);
    for (const from of statuses) {
      for (const to of ['COMMITTED', 'FAILED', 'UNKNOWN', ...statuses]) {
        const fx = await effect(id, att, from);
        const ok = await withScope(gateway, { tenantId, actorKind: 'system', actorId: 'gateway' }, (c) =>
          c.query('SELECT * FROM exec.record_side_effect_result($1, $2, $3)', [fx, to, 'ref'])).then(() => true, () => false);
        expect(ok, `${from} → ${to}`).toBe(allowed.has(`${from}>${to}`));
      }
    }
  });
});
