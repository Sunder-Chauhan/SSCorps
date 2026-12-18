// Database access helpers. Every tenant-scoped query runs inside withScope(), which sets the
// RLS context with SET LOCAL in the same transaction (SSC-ARC-004 §3). There is no unscoped path
// for tenant tables: the application roles have no BYPASSRLS.
import pg from 'pg';

export type Pool = pg.Pool;
export type Client = pg.PoolClient;

export interface Scope {
  tenantId: string;
  projectId?: string;
  principalKind: 'human' | 'employee' | 'system';
  principalId: string;
  stepUpAt?: Date;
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

/** Run fn in a transaction with RLS scope set via SET LOCAL (never session-wide). */
export function withScope<T>(pool: pg.Pool, scope: Scope, fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  return inTransaction(pool, async (client) => {
    await client.query(
      `SELECT set_config('app.tenant_id', $1, true), set_config('app.project_id', $2, true),
              set_config('app.principal_kind', $3, true), set_config('app.principal_id', $4, true),
              set_config('app.step_up_at', $5, true)`,
      [scope.tenantId, scope.projectId ?? '', scope.principalKind, scope.principalId, scope.stepUpAt?.toISOString() ?? ''],
    );
    return fn(client);
  });
}
