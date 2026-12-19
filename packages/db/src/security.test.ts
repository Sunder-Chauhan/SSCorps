// Database security guarantees (SSC-ARC-004 §3–4; backlog B5-09, B5-12, B5-13, B5-14, B5-18).
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from './index.ts';
import { DB_URL, hasDb, installBindingKey, rolePool, scope, seedFixture, TEST_WORKLOAD_KEY, testCredential, withScope, withWorkload, type Fixture } from './testing.ts';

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
    await installBindingKey(owner);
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
    it('the worker cannot write idempotency results, outbox rows or audit rows at all (VER-P6-004/005)', async () => {
      const cred = testCredential('eng-maker-01', 'worker', a.tenantId, [a.projectId]);
      for (const sql of [
        `INSERT INTO exec.outbox (tenant_id, project_id, topic, payload) VALUES ($1, $2, 't', '{}')`,
        `INSERT INTO exec.idempotency_key (tenant_id, project_id, scope, key, result_digest, result) VALUES ($1, $2, 'model:x', 'key-12345', 'd', '{}')`,
        `INSERT INTO audit.audit_event (tenant_id, project_id, actor_kind, actor_id, action, subject_type, subject_id, decision)
           VALUES ($1, $2, 'human', 'human:ceo', 'ApproveTier4', 'task', 'x', 'approved')`,
      ]) {
        await expect(withWorkload(runtime, cred, [a.projectId], (c) => c.query(sql, [a.tenantId, a.projectId]))).rejects.toThrow(/permission denied/);
      }
      await expect(withWorkload(verifier, testCredential('cqo-verifier-01', 'verifier', a.tenantId, [a.projectId]), [a.projectId], (c) => c.query(
        `INSERT INTO audit.audit_event (tenant_id, project_id, actor_kind, actor_id, action, subject_type, subject_id, decision)
         VALUES ($1, $2, 'human', 'human:ceo', 'ApproveTier4', 'task', 'x', 'approved')`, [a.tenantId, a.projectId]))).rejects.toThrow(/permission denied/);
    });
  });

  describe('workload credential binding (VER-P6-002/003)', () => {
    it('an unbound worker session sees no rows even when it sets tenant and actor itself', async () => {
      const r = await withScope(runtime, scope(a, 'employee', 'eng-maker-01'), (c) => c.query('SELECT id FROM work.task WHERE id = $1', [a.taskId]));
      expect(r.rowCount).toBe(0);
    });
    it('a bound worker sees its tenant, and the tenant comes from the credential, not from settings', async () => {
      const r = await withWorkload(runtime, testCredential('eng-maker-01', 'worker', a.tenantId, [a.projectId]), [a.projectId], async (c) => {
        await c.query("SELECT set_config('app.tenant_id', $1, true)", [b.tenantId]);
        return c.query('SELECT sec.tenant_id()::text AS t, sec.actor_id() AS e, (SELECT count(*) FROM work.task WHERE id = $1)::int AS n', [a.taskId]);
      });
      expect(r.rows[0]).toEqual({ t: a.tenantId, e: 'eng-maker-01', n: 1 });
    });
    it('rejects forged, expired, wrong-role and wrong-key credentials', async () => {
      const good = testCredential('eng-maker-01', 'worker', a.tenantId, [a.projectId]);
      const [body] = good.split('.');
      const forged = `${Buffer.from(Buffer.from(body ?? '', 'base64url').toString().replace('eng-maker-01', 'eng-reviewer-01')).toString('base64url')}.${good.split('.')[1]}`;
      for (const cred of [forged, testCredential('eng-maker-01', 'worker', a.tenantId, [a.projectId], TEST_WORKLOAD_KEY, 1000),
        testCredential('eng-maker-01', 'verifier', a.tenantId, [a.projectId]), testCredential('eng-maker-01', 'worker', a.tenantId, [a.projectId], 'another-key-0123456789abcdef0123456')]) {
        await expect(withWorkload(runtime, cred, [a.projectId], (c) => c.query('SELECT 1'))).rejects.toThrow(/AUTH_FAILED/);
      }
    });
    it('a binding lasts one transaction only', async () => {
      const c = await runtime.connect();
      try {
        await c.query('BEGIN');
        await c.query('SELECT sec.bind_workload($1)', [testCredential('eng-maker-01', 'worker', a.tenantId, [a.projectId])]);
        await c.query('COMMIT');
        const r = await c.query('SELECT sec.tenant_id() AS t');
        expect(r.rows[0].t).toBeNull();
      } finally { c.release(); }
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

  describe('bound sessions act only as themselves, in their own projects (VER-P6R-001/003/006)', () => {
    const verdict = (f: Fixture, verifierId: string) => `INSERT INTO assurance.verification_record (tenant_id, project_id, task_id, artifact_digest, verifier_id, per_claim, overall)
      VALUES ('${f.tenantId}', '${f.projectId}', '${f.taskId}', 'sha256:d', '${verifierId}', '[]', 'pass')`;
    it('a verifier records only its own verdict, on its assigned task, while it is in verification', async () => {
      const f = await seedFixture(owner, 'READY');
      const cred = testCredential('cqo-verifier-01', 'verifier', f.tenantId, [f.projectId]);
      await expect(withWorkload(verifier, cred, [f.projectId], (c) => c.query(verdict(f, 'cqo-verifier-01')))).rejects.toThrow(/own verdict/);
      await owner.query(`UPDATE work.task SET state = 'IN_VERIFICATION', artifact_digest = 'sha256:d' WHERE id = $1`, [f.taskId]);
      await expect(withWorkload(verifier, cred, [f.projectId], (c) => c.query(verdict(f, 'ai-ceo')))).rejects.toThrow(/own verdict/);
      await expect(withWorkload(verifier, testCredential('cqo-verifier-02', 'verifier', f.tenantId, [f.projectId]), [f.projectId],
        (c) => c.query(verdict(f, 'cqo-verifier-02')))).rejects.toThrow(/own verdict/); // not the assigned verifier
      await withWorkload(verifier, cred, [f.projectId], (c) => c.query(verdict(f, 'cqo-verifier-01')));
    });
    it('a worker cannot checkpoint into another employee\'s task or attempt', async () => {
      const f = await seedFixture(owner, 'RUNNING');
      const attempt = randomUUID();
      await owner.query(`INSERT INTO exec.attempt (id, tenant_id, project_id, task_id, employee_id, spec_version, lease_owner, lease_expires_at, status)
        VALUES ($1, $2, $3, $4, 'eng-maker-01', 1, 'test', now() + interval '1 minute', 'ACTIVE')`, [attempt, f.tenantId, f.projectId, f.taskId]);
      const cp = `INSERT INTO exec.checkpoint (tenant_id, project_id, task_id, attempt_id, step_seq, state_json, state_schema_version, sha256)
        VALUES ('${f.tenantId}', '${f.projectId}', '${f.taskId}', '${attempt}', 0, '{}', 'x', '${'a'.repeat(64)}')`;
      await expect(withWorkload(runtime, testCredential('mkt-maker-01', 'worker', f.tenantId, [f.projectId]), [f.projectId], (c) => c.query(cp)))
        .rejects.toThrow(/own active lease/);
      await withWorkload(runtime, testCredential('eng-maker-01', 'worker', f.tenantId, [f.projectId]), [f.projectId], (c) => c.query(cp));
    });
    it('a worker writes and deletes only its own memory', async () => {
      const f = await seedFixture(owner);
      await owner.query(`INSERT INTO knowledge.runtime_memory (tenant_id, project_id, employee_id, content, embedding)
        VALUES ($1, $2, 'mkt-maker-01', 'theirs', array_fill(0.1, ARRAY[64])::public.vector)`, [f.tenantId, f.projectId]);
      const cred = testCredential('eng-maker-01', 'worker', f.tenantId, [f.projectId]);
      await expect(withWorkload(runtime, cred, [f.projectId], (c) => c.query(`INSERT INTO knowledge.runtime_memory (tenant_id, project_id, employee_id, content, embedding)
        VALUES ($1, $2, 'mkt-maker-01', 'forged', array_fill(0.1, ARRAY[64])::public.vector)`, [f.tenantId, f.projectId]))).rejects.toThrow(/own memory/);
      await expect(withWorkload(runtime, cred, [f.projectId], (c) => c.query(`DELETE FROM knowledge.runtime_memory WHERE employee_id = 'mkt-maker-01'`)))
        .rejects.toThrow(/own memory/);
    });
    it('the project scope comes from the credential; settings cannot widen it', async () => {
      const other = randomUUID();
      await owner.query(`INSERT INTO work.project (id, tenant_id, name) VALUES ($1, $2, 'Other')`, [other, a.tenantId]);
      const cred = testCredential('eng-maker-01', 'worker', a.tenantId, [other]);
      const seen = await withWorkload(runtime, cred, [], async (c) => {
        await c.query("SELECT set_config('app.project_ids', '', true)");
        return c.query('SELECT 1 FROM work.task WHERE id = $1', [a.taskId]);
      });
      expect(seen.rowCount).toBe(0); // a.taskId is in a.projectId, not in the credential's project
      await expect(withWorkload(runtime, testCredential('eng-maker-01', 'worker', a.tenantId, [b.projectId]), [], (c) => c.query('SELECT 1')))
        .rejects.toThrow(/outside its tenant/);
      await expect(withWorkload(runtime, testCredential('eng-maker-01', 'worker', a.tenantId, []), [], (c) => c.query('SELECT 1'))).rejects.toThrow(/AUTH_FAILED/);
    });
    it('refuses credentials with no expiry, a non-employee subject, or a role the employee does not hold', async () => {
      for (const [pool, cred] of [
        [runtime, testCredential('eng-maker-01', 'worker', a.tenantId, [a.projectId], TEST_WORKLOAD_KEY, null)],
        [runtime, testCredential('human:ceo', 'worker', a.tenantId, [a.projectId])],
        [runtime, testCredential('ai-ceo', 'worker', a.tenantId, [a.projectId])],
        [verifier, testCredential('eng-maker-01', 'verifier', a.tenantId, [a.projectId])],
      ] as const) {
        await expect(withWorkload(pool, cred, [], (c) => c.query('SELECT 1'))).rejects.toThrow(/AUTH_FAILED/);
      }
    });
  });

  describe('effects are bound to the approved plan and tiers fail closed (VER-P6-001)', () => {
    const planned = { type: 'repo.commit', target: 'site', payload: { file: 'a.md' } };
    async function runningTask(effects: unknown[]): Promise<{ f: Fixture; attempt: string }> {
      const f = await seedFixture(owner, 'RUNNING');
      await owner.query('UPDATE work.task SET spec = $2 WHERE id = $1', [f.taskId, { effects }]);
      const attempt = randomUUID();
      await owner.query(`INSERT INTO exec.attempt (id, tenant_id, project_id, task_id, employee_id, spec_version, lease_owner, lease_expires_at, status)
        VALUES ($1, $2, $3, $4, 'eng-maker-01', 1, 'test', now() + interval '1 minute', 'ACTIVE')`, [attempt, f.tenantId, f.projectId, f.taskId]);
      return { f, attempt };
    }
    const intent = (f: Fixture, attempt: string, e: { type: string; target: string; payload: object }, who = 'eng-maker-01', key = 'effect-key-1') =>
      withWorkload(runtime, testCredential(who, 'worker', f.tenantId, [f.projectId]), [f.projectId], (c) => c.query(
        'SELECT exec.record_side_effect_intent($1, $2, $3, $4, $5, $6)', [f.taskId, attempt, e.type, e.target, e.payload, `${f.taskId}:${key}`]));

    it('records an effect named in the plan and refuses any other type, target or payload', async () => {
      const { f, attempt } = await runningTask([planned]);
      await intent(f, attempt, planned);
      for (const bad of [{ ...planned, type: 'content.publish' }, { ...planned, target: 'prod' }, { ...planned, payload: { file: 'b.md' } }]) {
        await expect(intent(f, attempt, bad, 'eng-maker-01', `k-${bad.type}-${bad.target}-${JSON.stringify(bad.payload).length}`)).rejects.toThrow(/not in the approved plan/);
      }
    });
    it('only the leasing employee records intents, whatever it claims to be', async () => {
      const { f, attempt } = await runningTask([planned]);
      await expect(intent(f, attempt, planned, 'eng-reviewer-01')).rejects.toThrow(/only the leasing employee/);
    });
    it('an unregistered effect type needs Tier 4 human approval at dispatch even if the plan said otherwise', async () => {
      const odd = { type: 'bank.transfer', target: 'acct', payload: { amount: 1 } };
      const { f, attempt } = await runningTask([odd]);
      await intent(f, attempt, odd);
      const e = (await owner.query<{ id: string; idempotency_key: string; payload_digest: string }>(
        'SELECT id, idempotency_key, payload_digest FROM exec.side_effect WHERE task_id = $1', [f.taskId])).rows[0];
      const digest = 'sha256:' + 'a'.repeat(64);
      await owner.query(`INSERT INTO work.artifact (tenant_id, project_id, task_id, version, digest, content, proposed_effects, submitted_by)
        VALUES ($1, $2, $3, 1, $4, '{}', $5, 'eng-maker-01')`, [f.tenantId, f.projectId, f.taskId, digest, JSON.stringify([{ idempotency_key: e?.idempotency_key, payload_digest: e?.payload_digest }])]);
      await owner.query(`INSERT INTO assurance.review (tenant_id, project_id, task_id, artifact_digest, reviewer_id, decision) VALUES ($1, $2, $3, $4, 'eng-reviewer-01', 'pass')`,
        [f.tenantId, f.projectId, f.taskId, digest]);
      await owner.query(`INSERT INTO assurance.verification_record (tenant_id, project_id, task_id, artifact_digest, verifier_id, per_claim, overall)
        VALUES ($1, $2, $3, $4, 'cqo-verifier-01', '[]', 'pass')`, [f.tenantId, f.projectId, f.taskId, digest]);
      await owner.query(`UPDATE work.task SET state = 'EXECUTING_EFFECTS', artifact_digest = $2, requires_tier4 = false WHERE id = $1`, [f.taskId, digest]);
      await expect(withScope(gateway, scope(f), (c) => c.query('SELECT * FROM exec.begin_dispatch($1)', [e?.id]))).rejects.toThrow(/Tier 4/);
      expect((await owner.query('SELECT sec.effect_tier($1) AS t', ['repo.commit'])).rows[0].t).toBe(3);
    });
  });

  describe('stale dispatches become UNKNOWN (VER-P6-007)', () => {
    it('only the control plane marks a dispatch with no result as UNKNOWN, and only after the threshold', async () => {
      const f = await seedFixture(owner, 'EXECUTING_EFFECTS');
      const attempt = randomUUID();
      await owner.query(`INSERT INTO exec.attempt (id, tenant_id, project_id, task_id, employee_id, spec_version, lease_owner, lease_expires_at, status)
        VALUES ($1, $2, $3, $4, 'eng-maker-01', 1, 'test', now(), 'SUBMITTED')`, [attempt, f.tenantId, f.projectId, f.taskId]);
      const id = randomUUID();
      await owner.query(`INSERT INTO exec.side_effect (id, tenant_id, project_id, task_id, attempt_id, effect_type, target, payload, payload_digest, idempotency_key, status, updated_at)
        VALUES ($1, $2, $3, $4, $5, 'repo.commit', 't', '{}', 'd', $6, 'DISPATCHED', now() - interval '20 minutes')`, [id, f.tenantId, f.projectId, f.taskId, attempt, `${id}:k`]);
      await expect(withScope(runtime, scope(f), (c) => c.query("SELECT exec.mark_dispatch_unknown($1, '10 minutes')", [id]))).rejects.toThrow(/permission denied/);
      await expect(withScope(control, scope(f), (c) => c.query("SELECT exec.mark_dispatch_unknown($1, '30 minutes')", [id]))).rejects.toThrow(/not a stale dispatch/);
      await withScope(control, scope(f), (c) => c.query("SELECT exec.mark_dispatch_unknown($1, '10 minutes')", [id]));
      expect((await owner.query('SELECT status FROM exec.side_effect WHERE id = $1', [id])).rows[0].status).toBe('UNKNOWN');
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
      await withWorkload(runtime, testCredential('eng-maker-01', 'worker', a.tenantId, [a.projectId]), [a.projectId], async (c) => {
        for (const n of [1, 2, 3]) {
          // The worker tries to pose as telemetry from someone else; the database forces claim + bound actor.
          await c.query(`INSERT INTO exec.events (tenant_id, project_id, stream_id, seq, event_type, actor_kind, actor_id, source, payload, prev_hash, hash)
            VALUES ($1, $2, $3, 999, 'StepCompleted', 'system', 'gateway', 'telemetry', $4, 'forged', 'forged')`,
          [a.tenantId, a.projectId, stream, { step: n }]);
        }
      });
      const rows = await withScope(control, scope(a), (c) => c.query('SELECT seq, prev_hash, source, actor_id FROM exec.events WHERE stream_id = $1 ORDER BY seq', [stream]));
      expect(rows.rows.map((r) => r.seq)).toEqual([1, 2, 3]);
      expect(rows.rows.map((r) => [r.source, r.actor_id])).toEqual([['claim', 'eng-maker-01'], ['claim', 'eng-maker-01'], ['claim', 'eng-maker-01']]);
      expect(rows.rows[0].prev_hash).toBe('0'.repeat(64));
      const ok = await withScope(control, scope(a), (c) => c.query('SELECT exec.verify_stream($1) AS broken', [stream]));
      expect(ok.rows[0].broken).toBeNull();
      await expect(owner.query(`UPDATE exec.events SET payload = '{"step":9}' WHERE stream_id = $1`, [stream])).rejects.toThrow(/insert-only/);
    });

    it('keys the chains: no application role can read the chain key (CISO-005)', async () => {
      for (const pool of [control, runtime]) {
        await expect(pool.query('SELECT key FROM sec.chain_key')).rejects.toThrow(/permission denied/);
        await expect(pool.query(`SELECT sec.chain_hmac('[]'::jsonb)`)).rejects.toThrow(/permission denied/);
      }
    });

    it('chains the audit log and records the writing role, whatever the writer claims (CISO-003)', async () => {
      const subject = randomUUID();
      await withScope(control, scope(a), (c) => c.query(
        `INSERT INTO audit.audit_event (tenant_id, actor_kind, actor_id, action, subject_type, subject_id, decision, writer_role, seq, hash)
         VALUES ($1, 'human', 'ceo', 'forged.approval', 'task', $2, 'approved', 'sscorps_definer', 1, 'forged')`, [a.tenantId, subject]));
      const row = (await owner.query('SELECT writer_role, seq, hash FROM audit.audit_event WHERE subject_id = $1', [subject])).rows[0];
      expect(row.writer_role).toBe('sscorps_control');
      expect(row.hash).toMatch(/^[0-9a-f]{64}$/);
      expect(Number(row.seq)).toBeGreaterThan(1);
      expect((await owner.query('SELECT * FROM audit.verify_chain()')).rows[0].broken_seq).toBeNull();
      // Even the owner, with the insert-only trigger switched off, cannot edit a row without the chain showing it.
      const c = await owner.connect();
      try {
        await c.query('BEGIN');
        await c.query('ALTER TABLE audit.audit_event DISABLE TRIGGER audit_insert_only');
        await c.query(`UPDATE audit.audit_event SET actor_id = 'someone-else' WHERE subject_id = $1`, [subject]);
        expect(Number((await c.query('SELECT * FROM audit.verify_chain()')).rows[0].broken_seq)).toBe(Number(row.seq));
      } finally {
        await c.query('ROLLBACK');
        c.release();
      }
    });
  });
});
