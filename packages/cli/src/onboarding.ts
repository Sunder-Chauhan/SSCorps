// Project onboarding adapter (Phase 9): bring a new project into a local SSCorps workspace from a
// manifest file. The manifest names the project and its budget ceiling; work then arrives as
// directives from the Command Center, where a human approves every plan. Local development only.
import { readFileSync } from 'node:fs';
import { createPool } from '@sscorps/db';

export interface ProjectManifest {
  /** Display name, 1–120 characters. */
  name: string;
  /** Spending ceiling for AI model calls in this project; > 0, at most 4 decimal places. */
  budget_ceiling: number;
}

const ALLOWED = new Set(['name', 'budget_ceiling']);

/** Validate a manifest. Unknown fields are refused, so a typo never silently drops a setting. */
export function parseManifest(text: string): ProjectManifest {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error('manifest is not valid JSON'); }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new Error('manifest must be a JSON object');
  const m = raw as Record<string, unknown>;
  const unknown = Object.keys(m).filter((k) => !ALLOWED.has(k));
  if (unknown.length) throw new Error(`unknown manifest field(s): ${unknown.join(', ')}`);
  const name = typeof m.name === 'string' ? m.name.trim() : '';
  if (name.length < 1 || name.length > 120) throw new Error('name must be 1–120 characters');
  const ceiling = m.budget_ceiling;
  if (typeof ceiling !== 'number' || !Number.isFinite(ceiling) || ceiling <= 0 || ceiling > 1_000_000
    || Math.round(ceiling * 10_000) !== ceiling * 10_000) {
    throw new Error('budget_ceiling must be a number above 0 and at most 1,000,000, with at most 4 decimal places');
  }
  return { name, budget_ceiling: ceiling };
}

/** Create the project and its budget in this workspace's tenant; returns the new project id. */
export async function onboardProject(ownerUrl: string, tenantId: string, manifestPath: string): Promise<string> {
  const manifest = parseManifest(readFileSync(manifestPath, 'utf8'));
  const owner = createPool(ownerUrl);
  const c = await owner.connect();
  try {
    await c.query('BEGIN');
    const p = await c.query<{ id: string }>('INSERT INTO work.project (tenant_id, name) VALUES ($1, $2) RETURNING id', [tenantId, manifest.name]);
    const id = p.rows[0]?.id ?? '';
    await c.query('INSERT INTO finops.budget (tenant_id, project_id, ceiling, spent) VALUES ($1, $2, $3, 0)', [tenantId, id, manifest.budget_ceiling]);
    await c.query('COMMIT');
    return id;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
    await owner.end();
  }
}
