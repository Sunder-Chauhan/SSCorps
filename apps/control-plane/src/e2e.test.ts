// End-to-end MVP flow (SSC-PLAN-001 Phase 6/M5): human directive → AI CEO plan → human plan
// approval → maker → senior reviewer → independent verifier → assurance clearance → Tier 4 human
// approval → gateway-dispatched effects → settlement. Includes a crash and checkpoint resume.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startHarness, type Harness } from './testing/harness.ts';

const hasDb = Boolean(process.env.SSCORPS_DATABASE_URL && process.env.SSCORPS_CONTROL_DATABASE_URL);

describe.skipIf(!hasDb)('end-to-end company flow (mock provider)', { timeout: 240_000 }, () => {
  let h: Harness;
  let ceo: string; let ceoNoStepUp: string; let cqo: string; let clo: string;
  let directiveId = '';
  const tasks = async () => (await h.owner.query<{ id: string; title: string; state: string; maker_id: string; senior_reviewer_id: string; verifier_id: string }>(
    'SELECT id, title, state, maker_id, senior_reviewer_id, verifier_id FROM work.task WHERE directive_id = $1 ORDER BY (spec->>\'plan_index\')::int', [directiveId])).rows;
  const pending = async (kind: string) => (await h.owner.query<{ id: string; office: string | null }>(
    `SELECT id, office FROM assurance.approval_request WHERE tenant_id = $1 AND kind = $2 AND status = 'pending' ORDER BY created_at`, [h.tenantId, kind])).rows;
  const work = (who: string, action: string, ...extra: string[]) => h.py('worker', who, action, ...extra);

  beforeAll(async () => {
    h = await startHarness({ leaseSeconds: 2 });
    ceo = h.session('human:ceo', ['human_ceo'], true);
    ceoNoStepUp = h.session('human:ceo', ['human_ceo'], false);
    cqo = h.session('human:cqo', ['cqo'], true);
    clo = h.session('human:clo', ['clo'], true);
  }, 120_000);
  afterAll(async () => { await h.stop(); });

  it('AI CEO proposes a plan; nothing runs before a human approves it', async () => {
    const res = await h.call('POST', '/v1/directives', ceo, { project_id: h.projectId, objective: 'Launch the internal pilot blog', budget: 5 });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    directiveId = String(res.body.directiveId);
    const ts = await tasks();
    expect(ts.map((t) => t.state)).toEqual(['PLANNED', 'PLANNED', 'PLANNED']);
    for (const t of ts) expect(new Set([t.maker_id, t.senior_reviewer_id, t.verifier_id]).size).toBe(3);
    expect((await work('eng-maker-01', 'work')).out.task).toBeNull();
    // A developer may not create directives; an AI has no route to approve anything.
    expect((await h.call('POST', '/v1/directives', h.session('dev', ['developer']), { project_id: h.projectId, objective: 'x' })).status).toBe(403);
    const [plan] = await pending('plan');
    expect((await h.call('POST', `/v1/approvals/${plan?.id}/decision`, ceoNoStepUp, { decision: 'approved' })).status).toBe(403);
    expect((await h.call('POST', `/v1/approvals/${plan?.id}/decision`, ceo, { decision: 'approved' })).status).toBe(200);
    expect((await tasks())[0]?.state).toBe('READY');
  });

  it('a crashed worker resumes from its checkpoint without repeating a step', async () => {
    const crashed = await work('eng-maker-01', 'work', '--crash-after', '0');
    expect(crashed.code).toBe(3);
    const t0 = (await tasks())[0];
    expect(t0?.state).toBe('RUNNING');
    await new Promise((r) => setTimeout(r, 2500)); // lease (2 s) expires; the next claim sweeps it
    const resumed = await work('eng-maker-01', 'work');
    expect(resumed.out.task, JSON.stringify(resumed.out)).toBe(t0?.id);
    const calls = await h.owner.query<{ step: string; n: number }>(
      `SELECT payload->>'output' AS step, count(*)::int AS n FROM exec.events WHERE stream_id = $1 AND event_type = 'ModelCallCompleted' GROUP BY 1`, [t0?.id]);
    expect(calls.rows.every((r) => r.n === 1)).toBe(true);
    expect(calls.rows).toHaveLength(2);
    const attempts = await h.owner.query<{ status: string }>('SELECT status FROM exec.attempt WHERE task_id = $1 ORDER BY started_at', [t0?.id]);
    expect(attempts.rows.map((a) => a.status)).toEqual(['ABANDONED', 'SUBMITTED']);
    // VER-P8-CQO-002: the resumed attempt started from the checkpoint. It made no call at all for step 0
    // (not even a replay), and it wrote the checkpoint for step 1 only.
    const replays = await h.owner.query('SELECT 1 FROM exec.events WHERE stream_id = $1 AND event_type = $2', [t0?.id, 'ModelCallReplayed']);
    expect(replays.rowCount).toBe(0);
    const cps = await h.owner.query<{ step_seq: number; status: string }>(`SELECT c.step_seq, a.status FROM exec.checkpoint c
      JOIN exec.attempt a ON a.id = c.attempt_id WHERE c.task_id = $1 ORDER BY c.step_seq`, [t0?.id]);
    expect(cps.rows).toEqual([{ step_seq: 0, status: 'ABANDONED' }, { step_seq: 1, status: 'SUBMITTED' }]);
    expect((await tasks())[0]?.state).toBe('IN_REVIEW');
  });

  it('review and independent verification complete a task with no effects', async () => {
    expect((await work('eng-reviewer-01', 'review')).out.task).toBeTruthy();
    const t0 = (await tasks())[0];
    expect(t0?.state).toBe('IN_VERIFICATION');
    expect((await h.py('verifier', t0?.verifier_id ?? '')).out.task).toBe(t0?.id);
    expect((await tasks())[0]?.state).toBe('COMPLETED');
    const v = await h.owner.query<{ overall: string; per_claim: { label: string }[] }>('SELECT overall, per_claim FROM assurance.verification_record WHERE task_id = $1', [t0?.id]);
    expect(v.rows[0]?.overall).toBe('pass');
    expect(v.rows[0]?.per_claim.every((c) => c.label === 'CONFIRMED')).toBe(true);
    await work('eng-maker-01', 'settle');
    expect((await tasks())[1]?.state).toBe('READY');
  });

  it('CQO clearance gates effects; the gateway dispatches only after it', async () => {
    await work('eng-maker-01', 'work');
    await work('eng-reviewer-01', 'review');
    const t1 = (await tasks())[1];
    await h.py('verifier', t1?.verifier_id ?? '');
    expect((await tasks())[1]?.state).toBe('IN_VERIFICATION');
    const [req] = await pending('assurance_clearance');
    expect(req?.office).toBe('CQO');
    expect((await h.call('POST', `/v1/approvals/${req?.id}/decision`, clo, { decision: 'approved' })).status).toBe(403);
    expect((await h.call('POST', `/v1/approvals/${req?.id}/decision`, cqo, { decision: 'approved' })).body.result).toBe('EXECUTING_EFFECTS');
    await expect.poll(async () => (await h.owner.query('SELECT status FROM exec.side_effect WHERE task_id = $1', [t1?.id])).rows[0]?.status,
      { timeout: 15_000, interval: 500 }).toBe('COMMITTED');
    await work('eng-maker-01', 'settle');
    expect((await tasks()).map((t) => t.state)).toEqual(['COMPLETED', 'COMPLETED', 'READY']);
  });

  it('a Tier 4 publish needs CLO clearance and a step-up human approval; an AI never approves', async () => {
    const t2 = (await tasks())[2];
    await work(t2?.maker_id ?? '', 'work');
    await work(t2?.senior_reviewer_id ?? '', 'review');
    await h.py('verifier', t2?.verifier_id ?? '');
    const [clr] = await pending('assurance_clearance');
    expect(clr?.office).toBe('CLO');
    await h.call('POST', `/v1/approvals/${clr?.id}/decision`, clo, { decision: 'approved' });
    expect((await tasks())[2]?.state).toBe('AWAITING_HUMAN');
    const [tier4] = await pending('human_approval');
    expect((await h.call('POST', `/v1/approvals/${tier4?.id}/decision`, cqo, { decision: 'approved' })).status).toBe(403);
    expect((await h.call('POST', `/v1/approvals/${tier4?.id}/decision`, ceoNoStepUp, { decision: 'approved' })).status).toBe(403);
    expect((await h.call('POST', `/v1/approvals/${tier4?.id}/decision`, ceo, { decision: 'approved' })).body.result).toBe('EXECUTING_EFFECTS');
    await expect.poll(async () => (await h.owner.query('SELECT status FROM exec.side_effect WHERE task_id = $1', [t2?.id])).rows[0]?.status,
      { timeout: 15_000, interval: 500 }).toBe('COMMITTED');
    await work('eng-maker-01', 'settle');
    expect((await tasks()).every((t) => t.state === 'COMPLETED')).toBe(true);
    const d = await h.call('GET', `/v1/directives/${directiveId}`, ceo);
    expect((d.body.directive as { status: string }).status).toBe('completed');
  });

  it('evidence integrity: chains verify, claims and telemetry are separated, effects hit only the sandbox', async () => {
    for (const t of await tasks()) {
      expect((await h.owner.query<{ broken: number | null }>('SELECT exec.verify_stream($1) AS broken', [t.id])).rows[0]?.broken).toBeNull();
      const bySource = await h.owner.query<{ event_type: string; source: string }>('SELECT DISTINCT event_type, source FROM exec.events WHERE stream_id = $1', [t.id]);
      for (const e of bySource.rows) expect(e.source).toBe(e.event_type === 'StepCompleted' ? 'claim' : 'telemetry');
    }
    const lines = readFileSync(join(h.sandbox, 'effects.jsonl'), 'utf8').trim().split('\n');
    expect(lines).toHaveLength(2);
    const spend = await h.owner.query<{ spent: string }>('SELECT spent::text FROM finops.budget WHERE project_id = $1', [h.projectId]);
    expect(Number(spend.rows[0]?.spent)).toBeGreaterThan(0);
  });

  it('Command Center: AI CEO chat separates facts from claims; refusals reach the SOC feed', async () => {
    const chat = await h.call('POST', '/v1/chat', ceo, { project_id: h.projectId, message: 'What is waiting for me?' });
    expect(chat.status).toBe(200);
    expect((chat.body.facts as { source: string; pending_approvals: number }).source).toBe('telemetry');
    expect((chat.body.facts as { pending_approvals: number }).pending_approvals).toBe(0);
    expect((chat.body.reply as { source: string }).source).toBe('claim');
    expect((await h.call('POST', '/v1/emergency-stop', h.session('dev', ['developer']), { scope: 'global', stopped: false, reason: 'x' })).status).toBe(403);
    const soc = await h.call('GET', '/v1/soc', ceo);
    // PILOT-003: the refusal names the person refused, not the control plane.
    const refused = (soc.body.rows as { decision: string; action: string; actor_kind: string; actor_id: string }[]).filter((r) => r.decision === 'denied' && r.action === 'POST /v1/emergency-stop');
    expect(refused.some((r) => r.actor_kind === 'human' && r.actor_id === 'dev')).toBe(true);
    for (const path of ['/v1/usage', '/v1/budget', '/v1/events', '/v1/audit', '/v1/side-effects', '/v1/employees', '/v1/verifications']) {
      expect((await h.call('GET', path, ceo)).status, path).toBe(200);
    }
  });
});
