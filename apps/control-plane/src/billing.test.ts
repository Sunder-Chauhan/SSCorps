// Money spent on a failed model call stays charged (independent verification of 2026-12-19, defect 1).
// A refusal is billed by the provider even though its answer is unusable; an answer lost after sending may
// have been billed. Before the fix the gateway released the whole reservation in both cases, so the project
// ceiling never saw that spend. Mock provider faults stand in for the real provider's behaviour.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startHarness, type Harness } from './testing/harness.ts';

const hasDb = Boolean(process.env.SSCORPS_DATABASE_URL && process.env.SSCORPS_CONTROL_DATABASE_URL);

// The mock prices 0.000002 per token; its billed refusal reports 100 input + 7 output tokens.
const REFUSAL_COST = 0.000214;
const RESERVATION = 0.05;

for (const [fault, expected] of [['refusal', REFUSAL_COST], ['lost_answer', RESERVATION]] as const) {
  describe.skipIf(!hasDb)(`a failed model call is still charged: ${fault}`, { timeout: 300_000 }, () => {
    let h: Harness;
    let maker = '';

    beforeAll(async () => {
      h = await startHarness({ providerFault: fault });
      const ceo = h.session('human:ceo', ['human_ceo'], true);
      const res = await h.call('POST', '/v1/directives', ceo, { project_id: h.projectId, objective: `Billing ${fault}`, budget: 5 });
      const directiveId = String(res.body.directiveId);
      const plan = (await h.owner.query<{ id: string }>(`SELECT id FROM assurance.approval_request WHERE directive_id = $1 AND kind = 'plan'`, [directiveId])).rows[0];
      expect((await h.call('POST', `/v1/approvals/${plan?.id}/decision`, ceo, { decision: 'approved' })).status).toBe(200);
      maker = (await h.owner.query<{ maker_id: string }>(`SELECT maker_id FROM work.task WHERE directive_id = $1
        ORDER BY (spec->>'plan_index')::int LIMIT 1`, [directiveId])).rows[0]?.maker_id ?? '';
    }, 180_000);
    afterAll(async () => { await h.stop(); });

    const spent = async () => Number((await h.owner.query<{ spent: string }>('SELECT spent::text FROM finops.budget WHERE project_id = $1', [h.projectId])).rows[0]?.spent);
    const stepUsage = async () => (await h.owner.query<{ cost: string }>(
      `SELECT cost::text FROM finops.usage_record WHERE project_id = $1 AND employee_id = $2`, [h.projectId, maker])).rows;

    it('charges the spend, records it, and leaves the call retryable', async () => {
      const before = await spent();
      await h.py('worker', maker, 'work'); // the step call fails; the worker gives up this attempt
      const usage = await stepUsage();
      expect(usage.length).toBeGreaterThan(0);
      expect(Number(usage[0]?.cost)).toBeCloseTo(expected, 6);
      expect((await spent()) - before).toBeCloseTo(expected * usage.length, 6);
      const keys = await h.owner.query(`SELECT 1 FROM exec.idempotency_key WHERE result IS NULL AND key LIKE '%:step:%'`);
      expect(keys.rowCount).toBe(0); // released, so a retry takes a fresh reservation instead of replaying a failure
    });
  });
}
