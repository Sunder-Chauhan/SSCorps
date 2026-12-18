// Forward-only migration runner (owner role only; never used by application processes).
// Each applied migration's SHA-256 is recorded; an edited, already-applied migration aborts the run.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPool, inTransaction, requireEnv } from './index.ts';

const migrationsDir = fileURLToPath(new URL('../migrations/', import.meta.url));

export async function migrate(connectionString: string): Promise<string[]> {
  const pool = createPool(connectionString);
  const applied: string[] = [];
  try {
    await pool.query(`CREATE TABLE IF NOT EXISTS public.schema_migrations (
      name text PRIMARY KEY, sha256 text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`);
    const done = new Map<string, string>(
      (await pool.query<{ name: string; sha256: string }>('SELECT name, sha256 FROM public.schema_migrations')).rows.map((r) => [r.name, r.sha256]),
    );
    for (const name of readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
      const sql = readFileSync(join(migrationsDir, name), 'utf8');
      const digest = createHash('sha256').update(sql).digest('hex');
      const previous = done.get(name);
      if (previous) {
        if (previous !== digest) throw new Error(`Migration ${name} was modified after it was applied; add a new migration instead.`);
        continue;
      }
      await inTransaction(pool, async (client) => {
        await client.query(sql);
        await client.query('INSERT INTO public.schema_migrations (name, sha256) VALUES ($1, $2)', [name, digest]);
      });
      applied.push(name);
    }
    return applied;
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const applied = await migrate(requireEnv('SSCORPS_DATABASE_URL'));
  console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Database is up to date.');
}
