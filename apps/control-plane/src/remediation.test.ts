// Regression tests for the M5 independent review (SSC-VAL-P6-001): rework cycles (VER-P6-006),
// fabricated claims (VER-P6-008), workload credentials (VER-P6-002) and the AI-never-approves rule
// with a real workload credential (VER-P6-014). Mock provider fault: the first review of each task
// title asks for changes.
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
});
