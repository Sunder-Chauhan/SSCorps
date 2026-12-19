// Database access helpers. Every tenant-scoped query runs inside withScope(), which sets the
// RLS context with SET LOCAL in the same transaction (SSC-ARC-004 §3). There is no unscoped path
// for tenant tables: the application roles have no BYPASSRLS.
import pg from 'pg';

export type Pool = pg.Pool;
export type Client = pg.PoolClient;

export interface Scope {
  tenantId: string;
  /** Project scope; omitted = every project of the tenant (human console views only). */
  projectIds?: string[];
  actorKind: 'human' | 'employee' | 'system';
  actorId: string;
  actorRole?: string;
  departmentId?: string;
  clearance?: string;
  stepUpAt?: Date;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertScope(scope: Scope): void {
  if (!UUID.test(scope.tenantId)) throw new Error('INVALID_REQUEST: tenantId must be a UUID');
  for (const p of scope.projectIds ?? []) if (!UUID.test(p)) throw new Error('INVALID_REQUEST: projectIds must be UUIDs');
  if (scope.projectIds && scope.projectIds.length === 0) throw new Error('INVALID_REQUEST: projectIds must not be empty when given');
  if (!scope.actorId) throw new Error('INVALID_REQUEST: actorId required');
  if (scope.stepUpAt && scope.actorKind !== 'human') throw new Error('INVALID_REQUEST: only humans step up');
}

export function createPool(connectionString: string): pg.Pool {
  return new pg.Pool({ connectionString, max: 10 });
}

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name} (see .env.example)`);
  return value;
}

export async function inTransaction<T>(pool: pg.Pool, fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const value = await fn(client);
    await client.query('COMMIT');
    return value;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/** Run fn in a transaction with RLS scope set via SET LOCAL (never session-wide), SSC-ARC-004 §3.3. */
export async function withScope<T>(pool: pg.Pool, scope: Scope, fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  assertScope(scope);
  return inTransaction(pool, async (client) => {
    await client.query(
      `SELECT set_config('app.tenant_id', $1, true), set_config('app.project_ids', $2, true),
              set_config('app.actor_kind', $3, true), set_config('app.actor_id', $4, true),
              set_config('app.actor_role', $5, true), set_config('app.department_id', $6, true),
              set_config('app.clearance', $7, true), set_config('app.step_up_at', $8, true)`,
      [scope.tenantId, (scope.projectIds ?? []).join(','), scope.actorKind, scope.actorId, scope.actorRole ?? '',
        scope.departmentId ?? '', scope.clearance ?? '', scope.stepUpAt?.toISOString() ?? ''],
    );
    return fn(client);
  });
}

/**
 * Database passwords that were published in this public repository's templates and CI file. They
 * are acceptable only on a throwaway CI service container; a workspace must never use them
 * (VER-P8-CISO-001).
 */
export const PUBLIC_DEV_PASSWORDS: readonly string[] = ['local-dev-only', 'local-dev-control', 'local-dev-runtime', 'local-dev-gateway', 'local-dev-verifier'];

/** True when a postgres:// URL carries one of the published passwords. */
export function usesPublicPassword(url: string): boolean {
  try { return PUBLIC_DEV_PASSWORDS.includes(decodeURIComponent(new URL(url).password)); } catch { return false; }
}
