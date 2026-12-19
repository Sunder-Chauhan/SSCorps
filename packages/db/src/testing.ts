// Test fixtures for database-backed tests. Seeding uses the owner connection; assertions use the
// application roles so that grants and RLS are what is actually tested.
import { createHmac, randomUUID } from 'node:crypto';
import type pg from 'pg';
import { createPool, withScope, type Scope } from './index.ts';

export const DB_URL = process.env.SSCORPS_DATABASE_URL;
export const hasDb = Boolean(DB_URL);

export function rolePool(role: 'control' | 'runtime' | 'gateway' | 'verifier'): pg.Pool {
  const url = process.env[`SSCORPS_${role.toUpperCase()}_DATABASE_URL`];
  if (!url) throw new Error(`SSCORPS_${role.toUpperCase()}_DATABASE_URL not set`);
  return createPool(url);
}

export interface Fixture { tenantId: string; projectId: string; directiveId: string; taskId: string }

/** Seed one tenant and project as owner. */
export async function seedTenant(owner: pg.Pool): Promise<{ tenantId: string; projectId: string }> {
  const tenantId = randomUUID();
  const projectId = randomUUID();
  await owner.query(`INSERT INTO work.tenant (id, name, kind) VALUES ($1, 'Test tenant', 'internal')`, [tenantId]);
  await owner.query(`INSERT INTO work.project (id, tenant_id, name) VALUES ($1, $2, 'Test project')`, [projectId, tenantId]);
  return { tenantId, projectId };
}

/** Seed one tenant/project/directive/task as owner (org registry comes from migrations). */
export async function seedFixture(owner: pg.Pool, state = 'READY'): Promise<Fixture> {
  const tenantId = randomUUID();
  const projectId = randomUUID();
  const directiveId = randomUUID();
  const taskId = randomUUID();
  // Departments and employees come from migration 0006 (org registry seed).
  await owner.query(`INSERT INTO work.tenant (id, name, kind) VALUES ($1, 'Test tenant', 'internal')`, [tenantId]);
  await owner.query(`INSERT INTO work.project (id, tenant_id, name) VALUES ($1, $2, 'Test project')`, [projectId, tenantId]);
  await owner.query(`INSERT INTO work.directive (id, tenant_id, project_id, objective, budget_ceiling, created_by)
      VALUES ($1, $2, $3, 'Test objective', 10, 'human:ceo')`, [directiveId, tenantId, projectId]);
  await owner.query(`INSERT INTO work.task (id, tenant_id, project_id, directive_id, department_id, title, state, maker_id, senior_reviewer_id, verifier_id)
      VALUES ($1, $2, $3, $4, 'engineering', 'Test task', $5, 'eng-maker-01', 'eng-reviewer-01', 'cqo-verifier-01')`,
    [taskId, tenantId, projectId, directiveId, state]);
  return { tenantId, projectId, directiveId, taskId };
}

export function scope(f: Fixture, actorKind: Scope['actorKind'] = 'system', actorId = 'test', stepUpAt?: Date): Scope {
  const s: Scope = { tenantId: f.tenantId, projectIds: [f.projectId], actorKind, actorId };
  if (stepUpAt) s.stepUpAt = stepUpAt;
  return s;
}

export { withScope };

/** Shared by every DB-backed test file (they share one database): the key the database uses to verify workload credentials. */
export const TEST_WORKLOAD_KEY = 'test-workload-key-0123456789abcdef0123';

export async function installBindingKey(owner: pg.Pool): Promise<void> {
  await owner.query('INSERT INTO sec.binding_key (id, key) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET key = EXCLUDED.key', [TEST_WORKLOAD_KEY]);
}

/** A workload credential in the contracts signToken format (keys already in canonical order). */
export function testCredential(employee: string, role: 'worker' | 'verifier', tenantId: string, projectIds: string[], key = TEST_WORKLOAD_KEY,
  exp: number | null = Math.floor(Date.now() / 1000) + 300): string {
  const claims = { ...(exp === null ? {} : { exp }), kind: 'workload', project_ids: projectIds, role, sub: employee, tenant_id: tenantId };
  const body = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  return `${body}.${createHmac('sha256', key).update(body).digest('base64url')}`;
}

/** Run fn in a transaction whose tenant and actor the database derives from a verified credential (VER-P6-003). */
export async function withWorkload<T>(pool: pg.Pool, credential: string, projectIds: string[], fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query('SELECT sec.bind_workload($1)', [credential]);
    await c.query("SELECT set_config('app.project_ids', $1, true)", [projectIds.join(',')]);
    const out = await fn(c);
    await c.query('COMMIT');
    return out;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}
