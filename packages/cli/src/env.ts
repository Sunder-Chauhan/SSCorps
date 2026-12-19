// Pure helpers for the CLI: .env handling and per-process environments. No I/O here, so the rules
// that keep secrets out of AI processes are unit-tested (VER-P6-002).
import { randomBytes, randomUUID } from 'node:crypto';
import { isSecretName } from '@sscorps/adapters';
import { PUBLIC_DEV_PASSWORDS, usesPublicPassword } from '@sscorps/db';

export type EnvMap = Record<string, string>;

/** Parse KEY=VALUE lines; keeps order is not needed, comments and blanks are ignored. */
export function parseEnv(text: string): EnvMap {
  const out: EnvMap = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    out[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return out;
}

const DB = 'postgres://127.0.0.1:55432/sscorps';

/** A database URL for one role. Built with URL so the password is always percent-encoded. */
export function dbUrl(role: string, password: string): string {
  const u = new URL(DB);
  u.username = role;
  u.password = password;
  return u.toString();
}
const DB_URLS: Record<string, string> = {
  SSCORPS_DATABASE_URL: 'sscorps_owner', SSCORPS_CONTROL_DATABASE_URL: 'sscorps_control', SSCORPS_RUNTIME_DATABASE_URL: 'sscorps_runtime',
  SSCORPS_GATEWAY_DATABASE_URL: 'sscorps_gateway', SSCORPS_VERIFIER_DATABASE_URL: 'sscorps_verifier',
};

/**
 * Values `init` generates when absent: 32-byte keys, random UUIDs, and a random password per database
 * role (VER-P8-CISO-001). An owner URL the operator already set keeps its password, so the compose
 * file's SSCORPS_DB_OWNER_PASSWORD always matches it.
 */
export function generatedDefaults(current: EnvMap = {}): EnvMap {
  const key = () => randomBytes(32).toString('base64url');
  const out: EnvMap = {
    SSCORPS_ENV: 'development',
    SSCORPS_TENANT_ID: randomUUID(),
    SSCORPS_PROJECT_ID: randomUUID(),
    SSCORPS_SESSION_KEY: key(),
    SSCORPS_TOKEN_KEY: key(),
    SSCORPS_WORKLOAD_KEY: key(),
    SSCORPS_KEYCLOAK_ADMIN_PASSWORD: key(),
  };
  for (const [name, role] of Object.entries(DB_URLS)) out[name] = dbUrl(role, key());
  const keep = current.SSCORPS_DATABASE_URL && !usesPublicPassword(current.SSCORPS_DATABASE_URL);
  const owner = keep ? current.SSCORPS_DATABASE_URL ?? '' : out.SSCORPS_DATABASE_URL ?? '';
  out.SSCORPS_DB_OWNER_PASSWORD = decodeURIComponent(new URL(owner).password);
  return out;
}

/** A value counts as unset when empty or when it carries a password published in this repository. */
const unset = (v: string | undefined): boolean => !v || usesPublicPassword(v) || PUBLIC_DEV_PASSWORDS.includes(v);

/**
 * Fill the template's empty values from `defaults` without ever replacing a value the operator
 * already set in `current` (a published password does not count as set: it is replaced). Returns the new file text and the names (never the values) it added.
 */
export function mergeEnv(template: string, current: EnvMap, defaults: EnvMap): { text: string; added: string[] } {
  const added: string[] = [];
  const seen = new Set<string>();
  const lines = template.split(/\r?\n/).map((raw) => {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(raw.trim());
    if (!m) return raw;
    const name = m[1] ?? '';
    seen.add(name);
    const existing = current[name];
    if (!unset(existing)) return `${name}=${existing}`;
    const fallback = defaults[name] ?? m[2] ?? '';
    if (defaults[name]) added.push(name);
    return `${name}=${fallback}`;
  });
  for (const [name, value] of Object.entries(current)) if (!seen.has(name) && !unset(value)) lines.push(`${name}=${value}`);
  for (const [name, value] of Object.entries(defaults)) {
    if (!seen.has(name) && unset(current[name])) { lines.push(`${name}=${value}`); added.push(name); }
  }
  return { text: lines.join('\n').replace(/\n*$/, '\n'), added };
}

/** Split a full environment into .env config and store secrets (D7): secrets never stay in .env. */
export function splitSecrets(values: EnvMap): { config: EnvMap; secrets: EnvMap } {
  const config: EnvMap = {};
  const secrets: EnvMap = {};
  for (const [k, v] of Object.entries(values)) (isSecretName(k) ? secrets : config)[k] = v;
  return { config, secrets };
}

/** .env text with every secret line removed (comments and order kept). */
export function stripSecretLines(text: string): string {
  return text.split(/\r?\n/).filter((raw) => {
    const m = /^([A-Z0-9_]+)=/.exec(raw.trim());
    return !m || !isSecretName(m[1] ?? '');
  }).join('\n').replace(/\n*$/, '\n');
}
