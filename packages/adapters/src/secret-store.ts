// Encrypted local secret store (Human CEO decision D7, OQ-ARC-05). Secrets live in one AES-256-GCM
// file inside the workspace (.sscorps/secrets.enc, gitignored); the 32-byte key lives outside the
// workspace (SSCORPS_MASTER_KEY, or ~/.sscorps/keys/<tenant>.key). Only the sscorps supervisor
// opens the store; it hands each process just the secrets its trust zone needs (process-env.ts).
// Residual (CISO): processes of the same OS user can still read the key file. Separate OS service
// accounts per trust zone are the production step after this one.
import { spawnSync } from 'node:child_process';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import type { SecretAdapter } from './secrets.ts';

/** Names that are secrets: they belong in the store, never in .env. */
export const SECRET_NAMES: readonly string[] = [
  'SSCORPS_SESSION_KEY', 'SSCORPS_TOKEN_KEY', 'SSCORPS_WORKLOAD_KEY', 'SSCORPS_DB_OWNER_PASSWORD',
  'SSCORPS_DATABASE_URL', 'SSCORPS_CONTROL_DATABASE_URL', 'SSCORPS_RUNTIME_DATABASE_URL', 'SSCORPS_GATEWAY_DATABASE_URL',
  'SSCORPS_VERIFIER_DATABASE_URL', 'ANTHROPIC_API_KEY', 'SSCORPS_KEYCLOAK_ADMIN_PASSWORD',
];
export const isSecretName = (name: string): boolean => SECRET_NAMES.includes(name);

const AAD = Buffer.from('sscorps-secrets-v1');
interface Sealed { v: 1; alg: 'A256GCM'; iv: string; tag: string; data: string }

export function sealSecrets(values: Record<string, string>, key: Buffer): string {
  if (key.length !== 32) throw new Error('The secret-store key must be 32 bytes');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(AAD);
  const data = Buffer.concat([cipher.update(JSON.stringify(values), 'utf8'), cipher.final()]);
  const sealed: Sealed = { v: 1, alg: 'A256GCM', iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') };
  return `${JSON.stringify(sealed)}\n`;
}

export function openSecrets(text: string, key: Buffer): Record<string, string> {
  const s = JSON.parse(text) as Sealed;
  if (s.v !== 1 || s.alg !== 'A256GCM') throw new Error('Unknown secret-store format');
  // A full 16-byte tag only: a truncated tag weakens forgery resistance for anyone who can write the file.
  const iv = Buffer.from(s.iv, 'base64'); const tag = Buffer.from(s.tag, 'base64');
  if (iv.length !== 12 || tag.length !== 16) throw new Error('The secret store could not be opened: wrong key or tampered file');
  const decipher = createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
  decipher.setAAD(AAD);
  decipher.setAuthTag(tag);
  try {
    const plain = Buffer.concat([decipher.update(Buffer.from(s.data, 'base64')), decipher.final()]).toString('utf8');
    return JSON.parse(plain) as Record<string, string>;
  } catch (e) {
    throw new Error('The secret store could not be opened: wrong key or tampered file', { cause: e });
  }
}

// Database backups (sscorps backup): binary AES-256-GCM with the store key. Layout: magic | iv(12) | tag(16) | data.
const BACKUP_MAGIC = Buffer.from('SSCB1');
const BACKUP_AAD = Buffer.from('sscorps-backup-v1');

export function sealBytes(data: Buffer, key: Buffer): Buffer {
  if (key.length !== 32) throw new Error('The secret-store key must be 32 bytes');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(BACKUP_AAD);
  const body = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([BACKUP_MAGIC, iv, cipher.getAuthTag(), body]);
}

export function openBytes(sealed: Buffer, key: Buffer): Buffer {
  if (!sealed.subarray(0, BACKUP_MAGIC.length).equals(BACKUP_MAGIC)) throw new Error('Not an SSCorps backup');
  const at = BACKUP_MAGIC.length;
  if (sealed.length < at + 28) throw new Error('The backup could not be opened: wrong key or tampered file');
  const decipher = createDecipheriv('aes-256-gcm', key, sealed.subarray(at, at + 12), { authTagLength: 16 });
  decipher.setAAD(BACKUP_AAD);
  decipher.setAuthTag(sealed.subarray(at + 12, at + 28));
  try {
    return Buffer.concat([decipher.update(sealed.subarray(at + 28)), decipher.final()]);
  } catch (e) {
    throw new Error('The backup could not be opened: wrong key or tampered file', { cause: e });
  }
}

/** Where the key file lives when SSCORPS_MASTER_KEY is not set: the user's profile, outside the workspace. */
export function defaultKeyPath(tenantId: string, env: Record<string, string | undefined> = process.env): string {
  // The home directory, not an app-managed profile folder, so uninstalling a tool never deletes the key.
  const base = env.SSCORPS_KEY_DIR ?? join(homedir(), '.sscorps', 'keys');
  if (!/^[0-9a-f-]{36}$/i.test(tenantId)) throw new Error('A tenant id names the key file');
  return join(base, `${tenantId}.key`);
}

/** The store key: SSCORPS_MASTER_KEY (base64url, 32 bytes) or the key file; `create` makes the file if absent. */
/**
 * Owner-only access to the key file. POSIX: mode 0600. Windows ignores the mode bits, so drop inherited
 * permissions and grant only the current user full control (VER-P8-CISO-008 f). Fails loudly: a key file
 * others can read is not created silently.
 */
function restrictToOwner(path: string): void {
  if (process.platform !== 'win32') { chmodSync(path, 0o600); return; }
  const user = process.env.USERNAME ?? '';
  const domain = process.env.USERDOMAIN;
  const r = spawnSync('icacls', [path, '/inheritance:r', '/grant:r', `${domain ? `${domain}\\` : ''}${user}:F`], { encoding: 'utf8' });
  if (!user || r.status !== 0) throw new Error(`could not restrict ${path} to its owner: ${r.stderr || r.stdout || 'USERNAME unset'}`);
}

export function loadStoreKey(keyPath: string, opts: { create?: boolean; env?: Record<string, string | undefined> } = {}): Buffer {
  const fromEnv = (opts.env ?? process.env).SSCORPS_MASTER_KEY;
  if (fromEnv) {
    const k = Buffer.from(fromEnv, 'base64url');
    if (k.length !== 32) throw new Error('SSCORPS_MASTER_KEY must be 32 bytes, base64url');
    return k;
  }
  if (!existsSync(keyPath)) {
    if (!opts.create) throw new Error(`No secret-store key at ${keyPath}. Run \`sscorps init\`, or set SSCORPS_MASTER_KEY.`);
    mkdirSync(dirname(keyPath), { recursive: true });
    writeFileSync(keyPath, `${randomBytes(32).toString('base64url')}\n`, { mode: 0o600, flag: 'wx' });
    restrictToOwner(keyPath);
  }
  const k = Buffer.from(readFileSync(keyPath, 'utf8').trim(), 'base64url');
  if (k.length !== 32) throw new Error(`The key at ${keyPath} is not 32 bytes`);
  return k;
}

export function readStore(path: string, key: Buffer): Record<string, string> {
  return existsSync(path) ? openSecrets(readFileSync(path, 'utf8'), key) : {};
}

/** Atomic write: a crash never leaves a half-written store. */
export function writeStore(path: string, key: Buffer, values: Record<string, string>): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, sealSecrets(values, key), { mode: 0o600 });
  renameSync(tmp, path);
}

/** SecretAdapter over the encrypted store. Values are never logged. */
export class EncryptedFileSecretAdapter implements SecretAdapter {
  private readonly values: ReadonlyMap<string, string>;

  constructor(path: string, key: Buffer) {
    this.values = new Map(Object.entries(readStore(path, key)));
  }

  async get(name: string): Promise<string> {
    const value = this.values.get(name);
    if (!value) throw new Error(`Secret ${name} is not configured`);
    return value;
  }
}

/**
 * Secrets the sscorps supervisor injected into this process's environment after opening the store
 * (process-env.ts lets each zone receive only its own). Usable in any environment, unlike
 * LocalSecretAdapter: production processes get secrets only this way, never from a file.
 */
export class InjectedSecretAdapter implements SecretAdapter {
  private readonly env: Record<string, string | undefined>;

  constructor(env: Record<string, string | undefined> = process.env) {
    this.env = env;
  }

  async get(name: string): Promise<string> {
    if (!isSecretName(name)) throw new Error(`${name} is not a secret name`);
    const value = this.env[name];
    if (!value) throw new Error(`Secret ${name} was not injected into this process`);
    return value;
  }
}
