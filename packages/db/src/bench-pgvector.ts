// OQ-ARC-06 benchmark (Phase 8): pgvector recall and latency per tenant WITH row-level security on.
// Builds a throwaway copy of knowledge.runtime_memory in schema `bench` (same columns, same RLS
// policy function), queries it as the sscorps_runtime role in a bound workload session (the path
// AI workers use for memory recall: tenant and project come from the credential), and compares
// each index strategy against exact results computed under the same RLS. Local databases only.
//   node --env-file=.env packages/db/src/bench-pgvector.ts      (BENCH_TENANTS, BENCH_ROWS, BENCH_QUERIES)
import { fileURLToPath } from 'node:url';
import { createPool, requireEnv } from './index.ts';
import { installBindingKey, seedTenant, testCredential, withWorkload } from './testing.ts';

interface Strategy { name: string; settings: string[]; index: 'none' | 'hnsw' | 'btree' }
const STRATEGIES: Strategy[] = [
  { name: 'exact, tenant b-tree (no ANN index)', settings: [], index: 'btree' },
  { name: 'hnsw ef_search=40', settings: ['SET LOCAL hnsw.ef_search = 40', 'SET LOCAL hnsw.iterative_scan = off'], index: 'hnsw' },
  { name: 'hnsw ef_search=200', settings: ['SET LOCAL hnsw.ef_search = 200', 'SET LOCAL hnsw.iterative_scan = off'], index: 'hnsw' },
  { name: 'hnsw ef_search=40 + iterative_scan=relaxed_order', settings: ['SET LOCAL hnsw.ef_search = 40', 'SET LOCAL hnsw.iterative_scan = relaxed_order'], index: 'hnsw' },
];
const K = 10;
const POLICY = process.env.BENCH_POLICY === 'inline' ? 'inline' : 'in_scope';
const DIM = 64;

const pct = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))] ?? 0;
const vec = () => `[${Array.from({ length: DIM }, () => (Math.random() - 0.5).toFixed(5)).join(',')}]`;

export async function runBenchmark(tenants: number, rowsPerTenant: number, queriesPerTenant: number): Promise<Record<string, unknown>> {
  const ownerUrl = requireEnv('SSCORPS_DATABASE_URL');
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(ownerUrl).hostname)) throw new Error('local databases only');
  const owner = createPool(ownerUrl);
  const runtime = createPool(requireEnv('SSCORPS_RUNTIME_DATABASE_URL'));
  try {
    await owner.query('DROP SCHEMA IF EXISTS bench CASCADE');
    await owner.query('CREATE SCHEMA bench');
    await owner.query('CREATE TABLE bench.memory (LIKE knowledge.runtime_memory INCLUDING DEFAULTS)');
    await owner.query('ALTER TABLE bench.memory ENABLE ROW LEVEL SECURITY');
    await owner.query('ALTER TABLE bench.memory FORCE ROW LEVEL SECURITY');
    // BENCH_POLICY=inline writes the same predicate inline, so sec.tenant_id() is evaluated once per
    // query and the (tenant_id, project_id) index is usable; the default is the production policy.
    await owner.query(POLICY === 'inline'
      ? 'CREATE POLICY scope ON bench.memory USING (tenant_id = sec.tenant_id() AND (sec.project_ids() IS NULL OR project_id IS NULL OR project_id = ANY (sec.project_ids())))'
      : 'CREATE POLICY scope ON bench.memory USING (sec.in_scope(tenant_id, project_id))');
    await owner.query('GRANT USAGE ON SCHEMA bench TO sscorps_runtime');
    await owner.query('GRANT SELECT ON bench.memory TO sscorps_runtime');
    await installBindingKey(owner);
    const scopes: { tenantId: string; projectId: string }[] = [];
    for (let t = 0; t < tenants; t += 1) {
      const s = await seedTenant(owner);
      scopes.push(s);
      // Correlated on g so every row gets its own random vector.
      await owner.query(`INSERT INTO bench.memory (tenant_id, project_id, employee_id, content, embedding)
        SELECT $1::uuid, $2::uuid, 'eng-maker-01', 'bench', (SELECT array_agg(random() - 0.5 + 0 * g + 0 * i) FROM generate_series(1, ${DIM}) i)::public.vector
        FROM generate_series(1, $3::int) g`, [s.tenantId, s.projectId, rowsPerTenant]);
    }
    await owner.query('ANALYZE bench.memory');
    const queries = scopes.map((s) => ({ ...s, vectors: Array.from({ length: queriesPerTenant }, vec) }));
    const search = (strategySettings: string[], forceExact: boolean, s: { tenantId: string; projectId: string }, q: string) =>
      withWorkload(runtime, testCredential('eng-maker-01', 'worker', s.tenantId, [s.projectId], undefined, Math.floor(Date.now() / 1000) + 3600),
        [s.projectId], async (c) => {
        if (forceExact) { await c.query('SET LOCAL enable_indexscan = off'); await c.query('SET LOCAL enable_bitmapscan = off'); }
        for (const st of strategySettings) await c.query(st);
        const t0 = performance.now();
        const r = await c.query<{ id: string }>(`SELECT id FROM bench.memory ORDER BY embedding OPERATOR(public.<=>) $1::public.vector LIMIT ${K}`, [q]);
        return { ids: r.rows.map((x) => x.id), ms: performance.now() - t0 };
      });
    // Ground truth: exact search under the same RLS scope.
    const truth = new Map<string, Set<string>>();
    for (const s of queries) for (const q of s.vectors) truth.set(`${s.tenantId}|${q}`, new Set((await search([], true, s, q)).ids));
    const results: Record<string, unknown>[] = [];
    for (const st of STRATEGIES) {
      await owner.query('DROP INDEX IF EXISTS bench.memory_ann, bench.memory_scope');
      const t0 = performance.now();
      if (st.index === 'hnsw') await owner.query('CREATE INDEX memory_ann ON bench.memory USING hnsw (embedding public.vector_cosine_ops) WITH (m = 16, ef_construction = 64)');
      if (st.index === 'btree') await owner.query('CREATE INDEX memory_scope ON bench.memory (tenant_id, project_id)');
      const buildMs = performance.now() - t0;
      await owner.query('ANALYZE bench.memory');
      const lat: number[] = []; let recall = 0; let short = 0; let n = 0;
      for (const s of queries) {
        for (const q of s.vectors) {
          const { ids, ms } = await search(st.settings, false, s, q);
          const exp = truth.get(`${s.tenantId}|${q}`) ?? new Set();
          recall += ids.filter((id) => exp.has(id)).length / Math.max(1, exp.size);
          if (ids.length < K) short += 1;
          lat.push(ms); n += 1;
        }
      }
      results.push({ strategy: st.name, index_build_ms: Math.round(buildMs), recall_at_10: Number((recall / n).toFixed(4)),
        queries_with_fewer_than_10_rows: short, p50_ms: Number(pct(lat, 0.5).toFixed(2)), p95_ms: Number(pct(lat, 0.95).toFixed(2)) });
    }
    return { tenants, rows_per_tenant: rowsPerTenant, total_rows: tenants * rowsPerTenant, dimensions: DIM, queries: tenants * queriesPerTenant,
      k: K, policy: POLICY, rls: 'ENABLE + FORCE, policy sec.in_scope(tenant_id, project_id), role sscorps_runtime (bound workload session)', results };
  } finally {
    await owner.query('DROP SCHEMA IF EXISTS bench CASCADE');
    await Promise.all([owner.end(), runtime.end()]);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const n = (name: string, d: number) => Number(process.env[name] ?? d);
  console.log(JSON.stringify(await runBenchmark(n('BENCH_TENANTS', 20), n('BENCH_ROWS', 5000), n('BENCH_QUERIES', 20)), null, 2));
}
