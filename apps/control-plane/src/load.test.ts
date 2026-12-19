// Load and cost tests (Phase 8). Opt-in: SSCORPS_BENCH=1 pnpm test apps/control-plane/src/load.test.ts
// Measures correctness under concurrency (no double claims, the budget is never exceeded) and
// reports latency. Numbers are for one laptop and the mock provider; they are not capacity claims.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startHarness, type Harness } from './testing/harness.ts';

const enabled = Boolean(process.env.SSCORPS_BENCH && process.env.SSCORPS_DATABASE_URL);
const pct = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))] ?? 0;

describe.skipIf(!enabled)('load and cost (mock provider)', { timeout: 300_000 }, () => {
  let h: Harness;
  let directiveId = '';
  const report: Record<string, unknown> = {};

  beforeAll(async () => {
    h = await startHarness({ leaseSeconds: 120, extraGateways: 1 });
    directiveId = randomUUID();
    await h.owner.query(`INSERT INTO work.directive (id, tenant_id, project_id, objective, budget_ceiling, created_by, status)
      VALUES ($1, $2, $3, 'load test', 1, 'human:ceo', 'active')`, [directiveId, h.tenantId, h.projectId]);
  }, 120_000);
  afterAll(async () => {
    await h.owner.query('ALTER TABLE finops.budget DROP CONSTRAINT IF EXISTS load_test_no_overreservation');
    console.log(`LOAD-REPORT ${JSON.stringify(report)}`);
    await h.stop();
  });

  const makeTasks = async (n: number, dept: string, maker: string, reviewer: string) => {
    const ids: string[] = [];
    for (let i = 0; i < n; i += 1) {
      const id = randomUUID();
      await h.owner.query(`INSERT INTO work.task (id, tenant_id, project_id, directive_id, department_id, title, state, maker_id, senior_reviewer_id, verifier_id, spec)
        VALUES ($1, $2, $3, $4, $5, $6, 'READY', $7, $8, 'cqo-verifier-01', '{"steps":["s"],"effects":[]}')`,
      [id, h.tenantId, h.projectId, directiveId, dept, `load ${i}`, maker, reviewer]);
      ids.push(id);
    }
    return ids;
  };
  const post = async (url: string, token: string, body: unknown) => {
    const t0 = performance.now();
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    return { status: res.status, body: (await res.json()) as Record<string, unknown>, ms: performance.now() - t0 };
  };

  it('concurrent claims never hand one task to two workers', async () => {
    const eng = await makeTasks(30, 'engineering', 'eng-maker-01', 'eng-reviewer-01');
    const mkt = await makeTasks(30, 'marketing', 'mkt-maker-01', 'mkt-reviewer-01');
    const requests = [
      ...Array.from({ length: 45 }, (_, i) => post(`${h.base}/v1/work/claim`, h.credential('eng-maker-01', 'worker'), { mode: 'work', worker_id: `eng-${i}` })),
      ...Array.from({ length: 45 }, (_, i) => post(`${h.base}/v1/work/claim`, h.credential('mkt-maker-01', 'worker'), { mode: 'work', worker_id: `mkt-${i}` })),
    ];
    const t0 = performance.now();
    const res = await Promise.all(requests);
    const wall = performance.now() - t0;
    expect(res.every((r) => r.status === 200), JSON.stringify(res.find((r) => r.status !== 200))).toBe(true);
    const claimed = res.map((r) => (r.body.task as { id?: string } | null)?.id).filter((id): id is string => Boolean(id));
    expect(new Set(claimed).size).toBe(claimed.length); // no task handed out twice
    expect(claimed.length).toBe(60); // and every task was handed out
    const active = await h.owner.query<{ n: number }>(`SELECT count(*)::int AS n FROM exec.attempt WHERE task_id = ANY($1) AND status = 'ACTIVE'`, [[...eng, ...mkt]]);
    expect(active.rows[0]?.n).toBe(60);
    const lat = res.map((r) => r.ms);
    report.claims = { requests: res.length, tasks: 60, claimed: claimed.length, empty: res.length - claimed.length,
      wall_ms: Math.round(wall), p50_ms: Math.round(pct(lat, 0.5)), p95_ms: Math.round(pct(lat, 0.95)) };
  });

  it('the budget guard never lets spend exceed the ceiling under concurrent model calls', async () => {
    const [task] = await makeTasks(1, 'engineering', 'eng-maker-01', 'eng-reviewer-01');
    // The ceiling fits ONE reservation (0.05) but not two, so two gateways racing a check-then-act guard
    // would both reserve (VER-P8R-001). A temporary constraint makes any over-reservation, even a transient
    // one later undone by the true-up, fail the request instead of hiding in the final total.
    await h.owner.query(`INSERT INTO finops.budget (tenant_id, project_id, ceiling, spent) VALUES ($1, $2, 0.07, 0)
      ON CONFLICT (project_id) DO UPDATE SET ceiling = 0.07, spent = 0`, [h.tenantId, h.projectId]);
    await h.owner.query(`ALTER TABLE finops.budget ADD CONSTRAINT load_test_no_overreservation
      CHECK (project_id <> '${h.projectId}'::uuid OR spent <= ceiling) NOT VALID`);
    let token = '';
    for (let i = 0; i < 70 && !token; i += 1) { // the claim test left other READY tasks for this maker only if it failed
      const c = await post(`${h.base}/v1/work/claim`, h.credential('eng-maker-01', 'worker'), { mode: 'work', worker_id: 'budget' });
      if ((c.body.task as { id?: string } | null)?.id === task) token = String(c.body.token);
      if (!c.body.task) break;
    }
    expect(token).not.toBe('');
    // Two gateway processes, so the in-process lock cannot serialize them (VER-P8-CQO-004).
    const calls = await Promise.all(Array.from({ length: 40 }, (_, i) =>
      post(`${h.gatewayUrls[i % h.gatewayUrls.length]}/v1/generate`, token, { purpose: 'step', input: { title: 'budget', step: `s${i}` }, idempotency_key: `${task}:load:${i}` })));
    const by = calls.reduce<Record<number, number>>((m, r) => ({ ...m, [r.status]: (m[r.status] ?? 0) + 1 }), {});
    await h.owner.query('ALTER TABLE finops.budget DROP CONSTRAINT load_test_no_overreservation');
    // A racy guard trips the constraint and the request fails with 500, so only 200 and 402 are allowed.
    expect(Object.keys(by).every((s) => s === '200' || s === '402'), JSON.stringify(by)).toBe(true);
    // The guard must admit work, not just refuse it: a guard that refuses everything fails here.
    expect(by[200] ?? 0, JSON.stringify(by)).toBeGreaterThan(0);
    expect(by[402] ?? 0, JSON.stringify(by)).toBeGreaterThan(0); // 40 x 0.05 > 0.07, so some must be refused
    const okByGateway = h.gatewayUrls.map((_, g) => calls.filter((r, i) => i % h.gatewayUrls.length === g && r.status === 200).length);
    const b = await h.owner.query<{ ceiling: string; spent: string }>('SELECT ceiling, spent FROM finops.budget WHERE project_id = $1', [h.projectId]);
    expect(Number(b.rows[0]?.spent)).toBeLessThanOrEqual(Number(b.rows[0]?.ceiling));
    const usage = await h.owner.query<{ n: number; cost: string }>(
      `SELECT count(*)::int AS n, coalesce(sum(cost), 0)::text AS cost FROM finops.usage_record WHERE project_id = $1`, [h.projectId]);
    expect(usage.rows[0]?.n).toBe(by[200] ?? 0); // every successful call is metered
    expect(Number(usage.rows[0]?.cost)).toBeCloseTo(Number(b.rows[0]?.spent), 6); // spend equals metered cost; reservations released
    const lat = calls.map((r) => r.ms);
    report.model_calls = { requests: calls.length, gateways: h.gatewayUrls.length, ok_by_gateway: okByGateway, by_status: by, spent: b.rows[0]?.spent, ceiling: b.rows[0]?.ceiling,
      p50_ms: Math.round(pct(lat, 0.5)), p95_ms: Math.round(pct(lat, 0.95)) };
  });
});
