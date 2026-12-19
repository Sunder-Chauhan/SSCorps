// Regression tests for the M5 independent review (SSC-VAL-P6-001): rework cycles (VER-P6-006),
// fabricated claims (VER-P6-008), workload credentials (VER-P6-002) and the AI-never-approves rule
// with a real workload credential (VER-P6-014). Mock provider fault: the first review of each task
// title asks for changes.
import { randomUUID } from 'node:crypto';
import { signToken } from '@sscorps/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startHarness, type Harness } from './testing/harness.ts';

const hasDb = Boolean(process.env.SSCORPS_DATABASE_URL && process.env.SSCORPS_CONTROL_DATABASE_URL);

describe.skipIf(!hasDb)('M5 review remediation (mock provider)', { timeout: 300_000 }, () => {
  let h: Harness;
  let ceo = '';
  let directiveId = '';
  type Row = { id: string; state: string; maker_id: string; senior_reviewer_id: string; verifier_id: string; rework_cycle: number };
  const tasks = async () => (await h.owner.query<Row>(
    `SELECT id, state, maker_id, senior_reviewer_id, verifier_id, rework_cycle FROM work.task WHERE directive_id = $1
     ORDER BY (spec->>'plan_index')::int`, [directiveId])).rows;
  const task = async (i: number) => {
    const t = (await tasks())[i];
    if (!t) throw new Error(`no task ${i}`);
    return t;
  };

  beforeAll(async () => {
    h = await startHarness({ providerFault: 'reject_first_review' });
    ceo = h.session('human:ceo', ['human_ceo'], true);
    const res = await h.call('POST', '/v1/directives', ceo, { project_id: h.projectId, objective: 'Remediation regression', budget: 5 });
    directiveId = String(res.body.directiveId);
    const plan = (await h.owner.query<{ id: string }>(`SELECT id FROM assurance.approval_request WHERE directive_id = $1 AND kind = 'plan'`, [directiveId])).rows[0];
    expect((await h.call('POST', `/v1/approvals/${plan?.id}/decision`, ceo, { decision: 'approved' })).status).toBe(200);
  }, 180_000);
  afterAll(async () => { await h.stop(); });

  it('VER-P6-002/014: workload credentials are role-, tenant- and key-bound; none can decide an approval', async () => {
    const t0 = await task(0);
    const approval = (await h.owner.query<{ id: string }>(`SELECT id FROM assurance.approval_request WHERE directive_id = $1`, [directiveId])).rows[0];
    const worker = h.credential(t0.maker_id, 'worker');
    expect((await h.call('POST', `/v1/approvals/${approval?.id}/decision`, worker, { decision: 'approved' })).status).toBe(401);
    expect((await h.call('POST', '/v1/holds', worker, {})).status).toBe(401);
    // A verifier credential is not a worker credential, and vice versa.
    expect((await h.call('POST', '/v1/work/claim', h.credential(t0.verifier_id, 'verifier'), { mode: 'work', worker_id: 'x' })).status).toBe(401);
    expect((await h.call('POST', `/v1/verification/${t0.id}/completed`, worker, {})).status).toBe(401);
    // Same claims under another key (a worker that minted its own), or for another tenant.
    const exp = Math.floor(Date.now() / 1000) + 300;
    const selfMinted = signToken({ sub: t0.maker_id, kind: 'workload', role: 'worker', tenant_id: h.tenantId, exp }, 'a-key-the-worker-made-up-0123456789');
    expect((await h.call('POST', '/v1/work/claim', selfMinted, { mode: 'work', worker_id: 'x' })).status).toBe(401);
    const otherTenant = h.credential(t0.maker_id, 'worker').replace(/^[^.]+/, (b) =>
      Buffer.from(Buffer.from(b, 'base64url').toString().replace(h.tenantId, '00000000-0000-4000-8000-000000000000')).toString('base64url'));
    expect((await h.call('POST', '/v1/work/claim', otherTenant, { mode: 'work', worker_id: 'x' })).status).toBe(401);
    const refusals = await h.owner.query(`SELECT 1 FROM audit.audit_event WHERE tenant_id = $1 AND decision = 'denied'`, [h.tenantId]);
    expect(refusals.rowCount).toBeGreaterThanOrEqual(6);
  });

  it('VER-P6-006: changes requested in review start a new cycle; the maker redoes the work with the findings and the task completes', async () => {
    const t0 = await task(0);
    expect((await h.py('worker', t0.maker_id, 'work')).out.task).toBe(t0.id);
    expect((await h.py('worker', t0.senior_reviewer_id, 'review')).out.task).toBe(t0.id);
    expect(await task(0)).toMatchObject({ state: 'READY', rework_cycle: 1 });
    const again = await h.py('worker', t0.maker_id, 'work');
    expect(again.out.task, JSON.stringify(again.out)).toBe(t0.id);
    const cps = await h.owner.query<{ cycle: number; n: number }>('SELECT cycle, count(*)::int AS n FROM exec.checkpoint WHERE task_id = $1 GROUP BY cycle ORDER BY cycle', [t0.id]);
    expect(cps.rows).toEqual([{ cycle: 0, n: 2 }, { cycle: 1, n: 2 }]);
    const arts = await h.owner.query<{ content: { rework_cycle: number; outputs: string[] } }>('SELECT content FROM work.artifact WHERE task_id = $1 ORDER BY version', [t0.id]);
    expect(arts.rows.map((a) => a.content.rework_cycle)).toEqual([0, 1]);
    // The findings were part of the model input, so the redone outputs differ.
    expect(arts.rows[1]?.content.outputs).not.toEqual(arts.rows[0]?.content.outputs);
    expect((await h.py('worker', t0.senior_reviewer_id, 'review')).out.task).toBe(t0.id);
    expect((await h.py('verifier', t0.verifier_id)).out.task).toBe(t0.id);
    expect((await task(0)).state).toBe('COMPLETED');
    const verdictAudit = await h.owner.query(`SELECT 1 FROM audit.audit_event WHERE subject_id = $1 AND action = 'VerificationVerdict' AND actor_id = $2`,
      [t0.id, t0.verifier_id]);
    expect(verdictAudit.rowCount).toBe(1); // written by the control plane, not by the verifier
  });

  it('VER-P6-008: claims of output the model never produced are SUSPECTED; nothing is dispatched', async () => {
    const t1 = await task(1);
    expect(t1.state).toBe('READY');
    for (let round = 0; round < 2; round += 1) {
      expect((await h.py('worker', t1.maker_id, 'work', '--fabricate')).out.task).toBe(t1.id);
      expect((await h.py('worker', t1.senior_reviewer_id, 'review')).out.task).toBe(t1.id); // first review asks for changes
    }
    expect((await task(1)).state).toBe('IN_VERIFICATION');
    expect((await h.py('verifier', t1.verifier_id)).out.task).toBe(t1.id);
    const v = await h.owner.query<{ overall: string; per_claim: { label: string }[] }>(
      'SELECT overall, per_claim FROM assurance.verification_record WHERE task_id = $1 ORDER BY created_at DESC LIMIT 1', [t1.id]);
    expect(v.rows[0]?.overall).toBe('fail');
    expect(v.rows[0]?.per_claim.filter((c) => c.label === 'SUSPECTED').length).toBeGreaterThanOrEqual(3);
    expect(await task(1)).toMatchObject({ state: 'READY', rework_cycle: 2 });
    const fx = await h.owner.query(`SELECT 1 FROM exec.side_effect WHERE task_id = $1 AND status <> 'INTENT_RECORDED'`, [t1.id]);
    expect(fx.rowCount).toBe(0);
  });

  it('VER-P6-006/P6R-008: after a failed verification, honest rework passes verification', async () => {
    const t1 = await task(1);
    expect((await h.py('worker', t1.maker_id, 'work')).out.task).toBe(t1.id);
    expect((await h.py('worker', t1.senior_reviewer_id, 'review')).out.task).toBe(t1.id);
    expect((await h.py('verifier', t1.verifier_id)).out.task).toBe(t1.id);
    const v = await h.owner.query<{ overall: string }>('SELECT overall FROM assurance.verification_record WHERE task_id = $1 ORDER BY created_at DESC LIMIT 1', [t1.id]);
    expect(v.rows[0]?.overall).toBe('pass');
    expect((await task(1)).state).not.toBe('READY'); // it moved on to its CQO clearance
  });

  it('VER-P6R-002: each AI process receives only its own settings', async () => {
    const worker = await h.py('worker', 'eng-maker-01', 'env-names');
    expect(worker.out.names).toEqual(['SSCORPS_CONTROL_URL', 'SSCORPS_ENV', 'SSCORPS_GATEWAY_URL', 'SSCORPS_RUNTIME_DATABASE_URL', 'SSCORPS_WORKLOAD_CREDENTIAL']);
    const verifier = await h.py('verifier', 'cqo-verifier-01', 'env-names');
    expect(verifier.out.names).toEqual(['SSCORPS_CONTROL_URL', 'SSCORPS_ENV', 'SSCORPS_VERIFIER_DATABASE_URL', 'SSCORPS_WORKLOAD_CREDENTIAL']);
  });

  it('VER-P6-005/012, P6R-004/007: the gateway checks purpose, stops, holds and the lease before any replay, and calls the provider once per key', async () => {
    const directive = randomUUID(); const id = randomUUID();
    await h.owner.query(`INSERT INTO work.directive (id, tenant_id, project_id, objective, budget_ceiling, created_by, status)
      VALUES ($1, $2, $3, 'gateway checks', 1, 'human:ceo', 'active')`, [directive, h.tenantId, h.projectId]);
    await h.owner.query(`INSERT INTO work.task (id, tenant_id, project_id, directive_id, department_id, title, state, maker_id, senior_reviewer_id, verifier_id, spec)
      VALUES ($1, $2, $3, $4, 'marketing', 'Gateway checks', 'READY', 'mkt-maker-01', 'mkt-reviewer-01', 'cqo-verifier-02', '{"steps":["s"],"effects":[]}')`,
    [id, h.tenantId, h.projectId, directive]);
    const claim = await h.call('POST', '/v1/work/claim', h.credential('mkt-maker-01', 'worker'), { mode: 'work', worker_id: 'gw' });
    expect((claim.body.task as { id: string }).id).toBe(id);
    const token = String(claim.body.token);
    const gen = async (purpose: string, key: string) => {
      const r = await fetch(`${h.gatewayUrl}/v1/generate`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ purpose, input: { title: 'Gateway checks', step: key }, idempotency_key: `${id}:${key}` }) });
      return { status: r.status, body: (await r.json()) as Record<string, unknown> };
    };
    expect((await gen('review', 'gw-review')).status).toBe(403); // a work token does not allow review calls
    const first = await gen('step', 'gw-1');
    expect(first.status).toBe(200);
    expect((await gen('step', 'gw-1')).body.event_id).toBe(first.body.event_id); // replay
    // Two concurrent requests with one new key reach the provider once.
    const pair = await Promise.all([gen('step', 'gw-2'), gen('step', 'gw-2')]);
    expect(pair.map((r) => r.status).sort()).toEqual(pair.some((r) => r.status === 409) ? [200, 409] : [200, 200]);
    const calls = await h.owner.query(`SELECT 1 FROM exec.events WHERE stream_id = $1 AND event_type = 'ModelCallCompleted' AND payload->>'idempotency_key' = $2`, [id, `${id}:gw-2`]);
    expect(calls.rowCount).toBe(1);
    // VER-P6R2-003: a provider error that is not a connection failure releases the key and the reservation.
    const spent = async () => Number((await h.owner.query('SELECT spent FROM finops.budget WHERE project_id = $1', [h.projectId])).rows[0]?.spent);
    const before = await spent();
    expect((await gen('step', 'mock:fail-once')).status).toBe(502);
    expect(await spent()).toBeCloseTo(before, 4);
    expect((await gen('step', 'mock:fail-once')).status).toBe(200); // the same key is retried, not stuck IN_PROGRESS
    // VER-P8-CQO-003: spent moves by exactly the recorded cost, to 6 decimal places.
    const s0 = await spent();
    const cheap = await gen('step', 'gw-precise');
    const cost = Number((await h.owner.query('SELECT payload->>\'cost\' AS c FROM exec.events WHERE event_id = $1', [cheap.body.event_id])).rows[0]?.c);
    expect(cost).toBeGreaterThan(0);
    expect(cost).toBeLessThan(0.0001); // would round to 0 at 4 decimal places
    expect(await spent()).toBeCloseTo(s0 + cost, 6);
    // VER-P8-CISO-004: a call that costs more than its reservation is charged in full, recorded as an
    // overrun, and once spent passes the ceiling every further call is refused.
    const ceiling = (await h.owner.query('SELECT ceiling FROM finops.budget WHERE project_id = $1', [h.projectId])).rows[0]?.ceiling;
    await h.owner.query('UPDATE finops.budget SET ceiling = spent + 0.06 WHERE project_id = $1', [h.projectId]);
    try {
      const s1 = await spent();
      expect((await gen('step', 'mock:expensive')).status).toBe(200);
      const over = await h.owner.query<{ payload: { cost: string } }>('SELECT payload FROM exec.events WHERE stream_id = $1 AND event_type = $2', [id, 'BudgetOverrun']);
      expect(over.rowCount).toBe(1);
      expect(await spent()).toBeCloseTo(s1 + Number(over.rows[0]?.payload.cost), 6);
      const b = (await h.owner.query('SELECT spent > ceiling AS over FROM finops.budget WHERE project_id = $1', [h.projectId])).rows[0];
      expect(b?.over).toBe(true);
      expect((await gen('step', 'gw-after-overrun')).status).toBe(402);
    } finally {
      await h.owner.query('UPDATE finops.budget SET ceiling = $2 WHERE project_id = $1', [h.projectId, ceiling]);
    }
    // A hold ends the work in flight (VER-P8-CISO-002): the attempt is cancelled, so even a replay of a
    // finished call is refused, and the token stays dead after the hold is released.
    const ciso = h.session('human:ciso', ['ciso'], true);
    const hold = await h.call('POST', '/v1/holds', ciso, { hold_type: 'security', office: 'CISO', subject_type: 'task', subject_id: id, reason: 'gw' });
    expect(hold.status, JSON.stringify(hold.body)).toBe(201);
    expect((await gen('step', 'gw-1')).status).toBe(409);
    expect((await h.owner.query('SELECT status FROM exec.attempt WHERE task_id = $1', [id])).rows.map((r) => r.status)).toEqual(['CANCELLED']);
    expect((await h.call('POST', `/v1/holds/${String(hold.body.hold_id)}/release`, ciso, {})).status).toBe(200);
    expect((await gen('step', 'gw-1')).status).toBe(409);
    // A lost lease ends model access.
    await h.owner.query("UPDATE exec.attempt SET lease_expires_at = now() - interval '1 second' WHERE task_id = $1", [id]);
    expect((await gen('step', 'gw-3')).status).toBe(409);
    // So is a project stop (which also pauses the task, so it goes last).
    const ceo = h.session('human:ceo', ['human_ceo'], true);
    expect((await h.call('POST', '/v1/emergency-stop', ceo, { scope: 'project', scope_id: h.projectId, reason: 'gateway test' })).status).toBe(200);
    expect((await gen('step', 'gw-1')).status).toBe(423);
    expect((await h.call('POST', '/v1/emergency-stop', ceo, { scope: 'project', scope_id: h.projectId, stopped: false, reason: 'done' })).status).toBe(200);
  });

  it('VER-P8R-003: a project hold refuses the AI CEO\'s plan calls at the gateway', async () => {
    const ciso = h.session('human:ciso', ['ciso'], true);
    const hold = await h.call('POST', '/v1/holds', ciso, { hold_type: 'security', office: 'CISO', subject_type: 'project', subject_id: h.projectId, reason: 'r003' });
    expect(hold.status, JSON.stringify(hold.body)).toBe(201);
    try {
      const res = await h.call('POST', '/v1/directives', ceo, { project_id: h.projectId, objective: 'Held project', budget: 1 });
      expect(res.status, JSON.stringify(res.body)).toBe(423);
      // VER-P8R2-002: nothing was half-created.
      const left = await h.owner.query(`SELECT 1 FROM work.directive WHERE project_id = $1 AND objective = 'Held project'`, [h.projectId]);
      expect(left.rowCount).toBe(0);
    } finally {
      expect((await h.call('POST', `/v1/holds/${String(hold.body.hold_id)}/release`, ciso, {})).status).toBe(200);
    }
  });

  it('VER-P8-CQO-005: AI-written task titles and approval summaries are served as claims', async () => {
    const reader = h.session('human:cqo', ['cqo']);
    const tasks = await h.call('GET', '/v1/tasks', reader);
    expect([tasks.body.source, tasks.body.claim_fields]).toEqual(['mixed', ['title']]);
    const approvals = await h.call('GET', '/v1/approvals', reader);
    expect([approvals.body.source, approvals.body.claim_fields]).toEqual(['mixed', ['summary']]);
    expect((await h.call('GET', '/v1/audit', reader)).body.source).toBe('telemetry');
  });

  it('VER-P6R2-001: a workload acts only in its credential\'s projects', async () => {
    const other = randomUUID(); const directive = randomUUID(); const id = randomUUID();
    await h.owner.query(`INSERT INTO work.project (id, tenant_id, name) VALUES ($1, $2, 'Other project')`, [other, h.tenantId]);
    await h.owner.query(`INSERT INTO work.directive (id, tenant_id, project_id, objective, budget_ceiling, created_by, status)
      VALUES ($1, $2, $3, 'project isolation', 1, 'human:ceo', 'active')`, [directive, h.tenantId, other]);
    await h.owner.query(`INSERT INTO work.task (id, tenant_id, project_id, directive_id, department_id, title, state, maker_id, senior_reviewer_id, verifier_id, spec)
      VALUES ($1, $2, $3, $4, 'marketing', 'Other project task', 'READY', 'mkt-maker-01', 'mkt-reviewer-01', 'cqo-verifier-02', '{"steps":["s"],"effects":[]}')`,
    [id, h.tenantId, other, directive]);
    const mine = h.credential('mkt-maker-01', 'worker');
    const claim = await h.call('POST', '/v1/work/claim', mine, { mode: 'work', worker_id: 'iso' });
    expect((claim.body.task as { id?: string } | null)?.id).not.toBe(id); // never the task in a project the credential does not name
    const submit = await h.call('POST', `/v1/work/${id}/submit`, mine, { attempt_id: randomUUID(), content: {}, claims: [] });
    expect(submit.status).toBe(404);
    const theirs = await h.call('POST', '/v1/work/claim', h.credential('mkt-maker-01', 'worker', [other]), { mode: 'work', worker_id: 'iso' });
    expect((theirs.body.task as { id: string }).id).toBe(id); // the same employee, credentialed for that project, gets it
  });
});
