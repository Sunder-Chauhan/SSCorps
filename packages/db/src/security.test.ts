// Database security guarantees (SSC-ARC-004 §3–4; backlog B5-09, B5-12, B5-13, B5-14, B5-18).
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from './index.ts';
import { DB_URL, hasDb, rolePool, scope, seedFixture, withScope, type Fixture } from './testing.ts';

describe.skipIf(!hasDb)('database security', () => {
  let owner: pg.Pool;
  let control: pg.Pool;
  let runtime: pg.Pool;
  let gateway: pg.Pool;
  let verifier: pg.Pool;
  let a: Fixture;
  let b: Fixture;

  beforeAll(async () => {
    owner = createPool(DB_URL as string);
    [control, runtime, gateway, verifier] = [rolePool('control'), rolePool('runtime'), rolePool('gateway'), rolePool('verifier')];
    a = await seedFixture(owner);
    b = await seedFixture(owner);
  });
  afterAll(async () => { await Promise.all([owner, control, runtime, gateway, verifier].map((p) => p.end())); });

  describe('tenant isolation (RLS)', () => {
    it('a tenant A session cannot read, count or update tenant B rows', async () => {
      await withScope(control, scope(a), async (c) => {
        const rows = await c.query('SELECT id FROM work.task WHERE id = $1', [b.taskId]);
        expect(rows.rowCount).toBe(0);
        const own = await c.query('SELECT id FROM work.task WHERE id = $1', [a.taskId]);
        expect(own.rowCount).toBe(1);
        const upd = await c.query(`UPDATE work.task SET title = 'x' WHERE id = $1`, [b.taskId]);
        expect(upd.rowCount).toBe(0);
      });
    });
    it('a session without tenant context sees nothing (fail closed)', async () => {
      const r = await control.query('SELECT count(*)::int AS n FROM work.task');
      expect(r.rows[0].n).toBe(0);
    });
    it('cannot insert rows into another tenant', async () => {
      await expect(withScope(control, scope(a), (c) => c.query(
        `INSERT INTO work.directive (tenant_id, project_id, objective, budget_ceiling, created_by) VALUES ($1, $2, 'x', 1, 'h')`,
        [b.tenantId, b.projectId]))).rejects.toThrow(/row-level security/);
    });
  });

  describe('roles and scope', () => {
    it('no application role can log in as superuser, bypass RLS or inherit', async () => {
      const r = await owner.query(`SELECT rolname, rolsuper, rolbypassrls, rolinherit, rolcreaterole FROM pg_roles
        WHERE rolname IN ('sscorps_control','sscorps_runtime','sscorps_gateway','sscorps_verifier','sscorps_audit_ro','sscorps_definer')`);
      expect(r.rowCount).toBe(6);
      for (const row of r.rows) expect([row.rolsuper, row.rolbypassrls, row.rolinherit, row.rolcreaterole]).toEqual([false, false, false, false]);
    });
    it('rejects malformed scope before touching the database', async () => {
      await expect(withScope(control, { tenantId: "x' OR 1=1", actorKind: 'system', actorId: 't' }, async () => 1)).rejects.toThrow(/UUID/);
      await expect(withScope(control, { ...scope(a), projectIds: ['nope'] }, async () => 1)).rejects.toThrow(/UUID/);
    });
    it('a project-scoped session cannot see another project of the same tenant', async () => {
      const otherProject = randomUUID();
      await owner.query(`INSERT INTO work.project (id, tenant_id, name) VALUES ($1, $2, 'Other')`, [otherProject, a.tenantId]);
      const r = await withScope(control, { ...scope(a), projectIds: [otherProject] }, (c) => c.query('SELECT id FROM work.task WHERE id = $1', [a.taskId]));
      expect(r.rowCount).toBe(0);
    });
    it('B5-02: the ledger is exec.side_effect with the documented status set', async () => {
      const r = await owner.query(`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conrelid = 'exec.side_effect'::regclass AND contype = 'c' AND conname LIKE '%status%'`);
      for (const s of ['INTENT_RECORDED','DISPATCHED','COMMITTED','FAILED','UNKNOWN','CANCELLED_BEFORE_COMMIT','COMPENSATED']) expect(r.rows[0].def).toContain(s);
    });
  });

  describe('role grants (B5-13)', () => {
    it('the worker cannot write task state', async () => {
      await expect(withScope(runtime, scope(a, 'employee', 'eng-maker-01'), (c) =>
        c.query(`UPDATE work.task SET state = 'COMPLETED' WHERE id = $1`, [a.taskId]))).rejects.toThrow(/permission denied/);
    });
    it('the worker cannot write idempotency results it did not create through the engine path or the outbox as another tenant', async () => {
      await expect(withScope(runtime, scope(a, 'employee', 'eng-maker-01'), (c) => c.query(
        `INSERT INTO exec.outbox (tenant_id, project_id, topic, payload) VALUES ($1, $2, 't', '{}')`, [b.tenantId, b.projectId]))).rejects.toThrow(/row-level security/);
      await expect(withScope(runtime, scope(a, 'employee', 'eng-maker-01'), (c) => c.query(
        `UPDATE exec.idempotency_key SET result = '{}'`))).rejects.toThrow(/permission denied/);
    });
    it('the worker cannot write assurance records or the ledger directly', async () => {
      await expect(withScope(runtime, scope(a, 'employee', 'eng-maker-01'), (c) => c.query(
        `INSERT INTO assurance.verification_record (tenant_id, project_id, task_id, artifact_digest, verifier_id, per_claim, overall)
         VALUES ($1, $2, $3, 'x', 'cqo-verifier-01', '[]', 'pass')`, [a.tenantId, a.projectId, a.taskId]))).rejects.toThrow(/permission denied/);
      await expect(withScope(runtime, scope(a, 'employee', 'eng-maker-01'), (c) =>
        c.query(`UPDATE exec.side_effect SET status = 'COMMITTED'`))).rejects.toThrow(/permission denied/);
    });
    it('the verifier cannot read maker working state', async () => {
      await expect(withScope(verifier, scope(a), (c) => c.query('SELECT * FROM exec.checkpoint'))).rejects.toThrow(/permission denied/);
    });
    it('the control plane cannot fabricate verification records', async () => {
      await expect(withScope(control, scope(a, 'human', 'ceo'), (c) => c.query(
        `INSERT INTO assurance.verification_record (tenant_id, project_id, task_id, artifact_digest, verifier_id, per_claim, overall)
         VALUES ($1, $2, $3, 'x', 'cqo-verifier-01', '[]', 'pass')`, [a.tenantId, a.projectId, a.taskId]))).rejects.toThrow(/permission denied/);
    });
  });

  describe('privileged functions (B5-12, B5-18)', () => {
    it('only the gateway may execute result functions', async () => {
      for (const pool of [runtime, control, verifier]) {
        await expect(withScope(pool, scope(a), (c) => c.query(`SELECT exec.record_side_effect_result($1, 'COMMITTED', 'x')`, [randomUUID()])))
          .rejects.toThrow(/permission denied/);
      }
      await expect(withScope(runtime, scope(a), (c) => c.query('SELECT exec.begin_dispatch($1)', [randomUUID()]))).rejects.toThrow(/permission denied/);
    });
    it('functions are owned by the non-login definer and pin search_path', async () => {
      const r = await owner.query(`SELECT p.proname, r.rolname, r.rolcanlogin, r.rolbypassrls, p.proconfig
        FROM pg_proc p JOIN pg_roles r ON r.oid = p.proowner JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE p.prosecdef AND n.nspname IN ('exec','sec','work','assurance')`);
      expect(r.rowCount).toBeGreaterThanOrEqual(5);
      for (const row of r.rows) {
        expect(row.rolname).toBe('sscorps_definer');
        expect(row.rolcanlogin).toBe(false);
        expect(row.rolbypassrls).toBe(false);
        expect((row.proconfig as string[]).some((c) => c.startsWith('search_path='))).toBe(true);
      }
    });
    it('PUBLIC has EXECUTE on no SSCorps function', async () => {
      const r = await owner.query(`SELECT p.oid::regprocedure::text AS f FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname IN ('exec','sec','work','assurance','org','audit') AND has_function_privilege('public', p.oid, 'EXECUTE')`);
      expect(r.rows).toEqual([]);
    });
    it('human resolution refuses AI principals and humans without fresh step-up', async () => {
      for (const s of [scope(a, 'employee', 'ai-ceo'), scope(a, 'human', 'ceo'), scope(a, 'human', 'ceo', new Date(Date.now() - 10 * 60_000))]) {
        await expect(withScope(control, s, (c) => c.query(`SELECT exec.record_side_effect_resolution($1, 'COMMITTED', 'evidence text here')`, [randomUUID()])))
          .rejects.toThrow(/DENIED/);
      }
    });
  });

  describe('event log integrity', () => {
    it('computes the hash chain itself and refuses updates', async () => {
      const stream = randomUUID();
      await withScope(runtime, scope(a, 'employee', 'eng-maker-01'), async (c) => {
        for (const n of [1, 2, 3]) {
          await c.query(`INSERT INTO exec.events (tenant_id, project_id, stream_id, seq, event_type, actor_kind, actor_id, source, payload, prev_hash, hash)
            VALUES ($1, $2, $3, 999, 'StepCompleted', 'employee', 'eng-maker-01', 'claim', $4, 'forged', 'forged')`,
          [a.tenantId, a.projectId, stream, { step: n }]);
        }
      });
      const rows = await withScope(control, scope(a), (c) => c.query('SELECT seq, prev_hash FROM exec.events WHERE stream_id = $1 ORDER BY seq', [stream]));
      expect(rows.rows.map((r) => r.seq)).toEqual([1, 2, 3]);
      expect(rows.rows[0].prev_hash).toBe('0'.repeat(64));
      const ok = await withScope(control, scope(a), (c) => c.query('SELECT exec.verify_stream($1) AS broken', [stream]));
      expect(ok.rows[0].broken).toBeNull();
      await expect(owner.query(`UPDATE exec.events SET payload = '{"step":9}' WHERE stream_id = $1`, [stream])).rejects.toThrow(/insert-only/);
    });
  });
});
