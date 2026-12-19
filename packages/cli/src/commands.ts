// CLI commands with side effects. Local development only (SSCORPS_ENV=development): the identity and
// secret adapters are stubs until OQ-ARC-01 and OQ-ARC-05 are decided.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { childEnv, defaultKeyPath, isSecretName, LocalIdentityAdapter, loadStoreKey, openBytes, readStore, sealBytes, writeStore, type HumanRole, type ProcessKind } from '@sscorps/adapters';
import { issueWorkloadCredential } from '@sscorps/contracts';
import { createPool, PUBLIC_DEV_PASSWORDS, usesPublicPassword, withScope } from '@sscorps/db';
import { generatedDefaults, mergeEnv, parseEnv, splitSecrets, stripSecretLines, type EnvMap } from './env.ts';
import { onboardProject } from './onboarding.ts';

const isWin = process.platform === 'win32';

/**
 * Spawn arguments for a fixed command. On Windows, pnpm/uv/docker are .cmd/.exe shims that need a
 * shell; the command line is built only from literals in this file, never from user input.
 */
function shellArgs(cmd: string, args: string[]): [string, string[], boolean] {
  return isWin ? [[cmd, ...args].join(' '), [], true] : [cmd, args, false];
}

const storePath = (root: string) => join(root, '.sscorps', 'secrets.enc');
const storeKey = (tenantId: string, create = false) => loadStoreKey(defaultKeyPath(tenantId), { create });

/** Config from .env plus secrets from the encrypted store (D7). A legacy .env may still hold secrets. */
function readEnv(root: string): EnvMap {
  const path = join(root, '.env');
  if (!existsSync(path)) throw new Error('No .env here. Run `sscorps init` first.');
  const env = parseEnv(readFileSync(path, 'utf8'));
  if (!existsSync(storePath(root))) return env;
  return { ...env, ...readStore(storePath(root), storeKey(env.SSCORPS_TENANT_ID ?? '')) };
}

function requireCheckout(root: string): void {
  for (const f of ['.env.example', 'pnpm-workspace.yaml', join('runtime', 'pyproject.toml')]) {
    if (!existsSync(join(root, f))) throw new Error(`Run this from an SSCorps source checkout (missing ${f}).`);
  }
}

function requireLocal(env: EnvMap): void {
  // Production needs a real identity provider (D8): without an OIDC issuer only development is allowed.
  if (env.SSCORPS_ENV === 'production') {
    if (!env.SSCORPS_OIDC_ISSUER) throw new Error('SSCORPS_ENV=production requires SSCORPS_OIDC_ISSUER (D8).');
    // Over plain http anyone on the path could serve their own signing keys and forge logins.
    if (!env.SSCORPS_OIDC_ISSUER.startsWith('https://')) throw new Error('SSCORPS_ENV=production requires an https SSCORPS_OIDC_ISSUER.');
  }
  else if (env.SSCORPS_ENV !== 'development') throw new Error('SSCORPS_ENV must be development, or production with OIDC.');
  for (const name of ['SSCORPS_DATABASE_URL', 'SSCORPS_CONTROL_DATABASE_URL']) {
    const host = new URL(env[name] ?? 'postgres://invalid').hostname;
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(host)) throw new Error(`${name} must point at a loopback host.`);
  }
}

/**
 * `sscorps init`: write .env (config only) and the encrypted secret store, generating keys, ids and
 * passwords that are not yet set. Secrets found in a legacy .env move into the store (D7).
 */
export function init(root: string): string[] {
  requireCheckout(root);
  const envPath = join(root, '.env');
  const current = existsSync(envPath) ? readEnv(root) : {};
  const { text, added } = mergeEnv(readFileSync(join(root, '.env.example'), 'utf8'), current, generatedDefaults(current));
  const { secrets } = splitSecrets(parseEnv(text));
  const key = storeKey(parseEnv(text).SSCORPS_TENANT_ID ?? '', true);
  writeStore(storePath(root), key, { ...(existsSync(storePath(root)) ? readStore(storePath(root), key) : {}), ...secrets });
  writeFileSync(envPath, stripSecretLines(text), { encoding: 'utf8', mode: 0o600 });
  mkdirSync(join(root, '.sscorps', 'sandbox'), { recursive: true });
  return added;
}

interface Check { name: string; ok: boolean; detail: string }

/** `sscorps doctor`: the tools `install` needs. */
export function doctor(): Check[] {
  const version = (cmd: string, args: string[]) => {
    const [c, a, shell] = shellArgs(cmd, args);
    const r = spawnSync(c, a, { encoding: 'utf8', shell });
    return r.status === 0 ? r.stdout.trim().split('\n')[0] ?? '' : '';
  };
  const node = process.versions.node;
  return [
    { name: 'node >= 24', ok: Number(node.split('.')[0]) >= 24, detail: node },
    ...[['pnpm', ['--version']], ['uv', ['--version']], ['docker', ['--version']]].map(([cmd, args]) => {
      const v = version(cmd as string, args as string[]);
      return { name: cmd as string, ok: Boolean(v), detail: v || 'not found' };
    }),
  ];
}

function run(root: string, cmd: string, args: string[], env?: EnvMap): void {
  // Fixed commands and arguments from this file only; `shell` is needed for pnpm.cmd on Windows.
  // `env` carries the store's secrets to db:up / db:migrate, which no longer find them in .env.
  const [c, a, shell] = shellArgs(cmd, args);
  const r = spawnSync(c, a, { cwd: root, stdio: 'inherit', shell, env: env ? { ...(process.env as EnvMap), ...env } : undefined });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (${r.status ?? r.error?.message ?? 'unknown'})`);
}

const isAuthFailure = (e: unknown) => (e as { code?: string }).code === '28P01';

/**
 * A database volume created before VER-P8-CISO-001 still has the owner password that was published in
 * this repository. If the generated password is refused but the published one works, change it to the
 * generated one, so the published password stops working on this machine.
 */
async function rotateFromPublicOwnerPassword(ownerUrl: string): Promise<void> {
  for (let i = 0; i < 30; i += 1) {
    const probe = createPool(ownerUrl);
    try {
      await probe.query('SELECT 1');
      return;
    } catch (e) {
      if (!isAuthFailure(e)) { await new Promise((r) => setTimeout(r, 1000)); continue; }
      const old = new URL(ownerUrl);
      old.password = PUBLIC_DEV_PASSWORDS[0] ?? '';
      const legacy = createPool(old.toString());
      try {
        const q = await legacy.query<{ q: string }>('SELECT quote_literal($1) AS q', [decodeURIComponent(new URL(ownerUrl).password)]);
        await legacy.query(`ALTER ROLE sscorps_owner PASSWORD ${q.rows[0]?.q ?? "''"}`);
        console.log('Rotated the database owner away from the published development password.');
        return;
      } catch (e2) {
        if (isAuthFailure(e2)) throw new Error('The database refused both the generated and the published owner password; check SSCORPS_DATABASE_URL.', { cause: e2 });
        throw e2;
      } finally {
        await legacy.end();
      }
    } finally {
      await probe.end();
    }
  }
  throw new Error('The database did not become reachable.');
}

/** `sscorps install`: dependencies, local database, migrations, this workspace's tenant and binding key. */
export async function install(root: string): Promise<void> {
  requireCheckout(root);
  const env = readEnv(root);
  requireLocal(env);
  const missing = doctor().filter((c) => !c.ok);
  if (missing.length) throw new Error(`Missing prerequisites: ${missing.map((c) => c.name).join(', ')}`);
  run(root, 'pnpm', ['install', '--frozen-lockfile']);
  run(root, 'uv', ['sync', '--project', 'runtime', '--frozen']);
  run(root, 'pnpm', ['db:up'], env);
  const ownerUrl = env.SSCORPS_DATABASE_URL ?? '';
  if (usesPublicPassword(ownerUrl)) throw new Error('SSCORPS_DATABASE_URL uses a published password. Run sscorps init first.');
  await rotateFromPublicOwnerPassword(ownerUrl);
  const owner = createPool(ownerUrl);
  try {
    for (let i = 0; ; i += 1) {
      try { await owner.query('SELECT 1'); break; } catch (e) {
        if (i >= 30) throw e;
        await new Promise((r) => setTimeout(r, 1000));
      }
    }
    run(root, 'pnpm', ['db:migrate'], env);
    run(root, 'pnpm', ['db:dev-roles'], env);
    await owner.query(`INSERT INTO work.tenant (id, name, kind) VALUES ($1, 'Local workspace', 'internal') ON CONFLICT (id) DO NOTHING`, [env.SSCORPS_TENANT_ID]);
    await owner.query(`INSERT INTO work.project (id, tenant_id, name) VALUES ($1, $2, 'Pilot') ON CONFLICT (id) DO NOTHING`, [env.SSCORPS_PROJECT_ID, env.SSCORPS_TENANT_ID]);
    // The database verifies workload credentials with the same key the control plane signs them with.
    await owner.query('INSERT INTO sec.binding_key (id, key) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET key = EXCLUDED.key', [env.SSCORPS_WORKLOAD_KEY]);
  } finally {
    await owner.end();
  }
}

/** `sscorps onboard <manifest.json>`: add a project with its own budget to this workspace. */
export async function onboard(root: string, manifestPath: string): Promise<string> {
  const env = readEnv(root);
  requireLocal(env);
  return onboardProject(env.SSCORPS_DATABASE_URL ?? '', env.SSCORPS_TENANT_ID ?? '', manifestPath);
}

/** `sscorps session <role>`: a local human session for the Command Center. */
export function session(root: string, role: HumanRole, stepUp: boolean, name = `human:${role}`): string {
  const env = readEnv(root);
  requireLocal(env);
  return new LocalIdentityAdapter(env.SSCORPS_SESSION_KEY ?? '', env.SSCORPS_ENV).issue(name, [role], { stepUp });
}

interface Proc { label: string; child: ChildProcess }

// PILOT-002: the supervisor records its children so a later `sscorps stop` (or the next start) can end
// them even when the supervisor itself was killed without a chance to clean up.
const runFile = (root: string) => join(root, '.sscorps', 'run.json');
// Only processes with one of these image names are ever killed from the file, so a reused PID that now
// belongs to some unrelated program is left alone.
const OUR_IMAGES = new Set(['node', 'node.exe', 'uv', 'uv.exe', 'python', 'python.exe', 'python3', 'cmd.exe', 'sh', 'bash']);

function imageOf(pid: number): string | undefined {
  if (isWin) {
    const r = spawnSync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8' });
    const name = /^"([^"]+)"/.exec(r.stdout?.trim() ?? '')?.[1];
    return name?.toLowerCase();
  }
  const r = spawnSync('ps', ['-p', String(pid), '-o', 'comm='], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim().split('/').pop() : undefined;
}

function killTree(pid: number): void {
  if (isWin) spawnSync('taskkill', ['/pid', String(pid), '/T', '/F']);
  else try { process.kill(pid, 'SIGTERM'); } catch { /* already gone */ }
}

/** `sscorps stop`: end the children a previous supervisor recorded. Returns how many were stopped. */
export function stopRecorded(root: string): number {
  if (!existsSync(runFile(root))) return 0;
  let n = 0;
  try {
    const rec = JSON.parse(readFileSync(runFile(root), 'utf8')) as { children?: { label: string; pid: number }[] };
    for (const c of rec.children ?? []) {
      if (!Number.isInteger(c.pid) || c.pid <= 0 || !OUR_IMAGES.has(imageOf(c.pid) ?? '')) continue;
      killTree(c.pid);
      n += 1;
    }
  } finally {
    rmSync(runFile(root), { force: true });
  }
  return n;
}

/** `sscorps start`: control plane, gateway, one worker per AI employee, verifiers and the Command Center. */
/**
 * What the supervisor runs: the active AI employees and the workspace's active projects (onboarded ones
 * included, at most 50 per credential). Read as the tenant-wide system actor, because RLS shows an
 * unscoped connection nothing (the pilot found `start` crashing on an empty project list).
 */
export async function discoverWork(controlUrl: string, tenantId: string): Promise<{ employees: { id: string; role_class: string }[]; projects: string[] }> {
  const control = createPool(controlUrl);
  try {
    return await withScope(control, { tenantId, actorKind: 'system', actorId: 'supervisor' }, async (c) => ({
      employees: (await c.query<{ id: string; role_class: string }>(
        `SELECT id, role_class FROM org.employee WHERE status = 'active' AND role_class <> 'executive' ORDER BY id`)).rows,
      projects: (await c.query<{ id: string }>(`SELECT p.id::text AS id FROM work.project p WHERE p.tenant_id = $1 AND p.status = 'active'
        ORDER BY p.id LIMIT 50`, [tenantId])).rows.map((r) => r.id),
    }));
  } finally {
    await control.end();
  }
}

export async function start(root: string, opts: { ui?: boolean; onFatal?: (code: number) => void } = {}): Promise<() => void> {
  const env = readEnv(root);
  requireLocal(env);
  const all = { ...(process.env as EnvMap), ...env, SSCORPS_SUPERVISOR_PID: String(process.pid) };
  const { employees, projects } = await discoverWork(env.SSCORPS_CONTROL_DATABASE_URL ?? '', env.SSCORPS_TENANT_ID ?? '');
  if (projects.length >= 50) console.warn('This workspace has 50 or more active projects; workers serve only the first 50 (one credential holds at most 50).');
  if (!projects.length) throw new Error('No active project in this workspace. Run `sscorps install`, or `sscorps onboard <manifest>`.');
  const leftover = stopRecorded(root);
  if (leftover) console.warn(`Stopped ${leftover} process(es) left by a previous supervisor that did not exit cleanly.`);
  const procs: Proc[] = [];
  let stopping = false;
  const launch = (label: string, kind: ProcessKind, cmd: string, args: string[], extra: EnvMap = {}) => {
    // node and uv are executables and start without a shell, so a missing one raises 'error' (ENOENT) instead
    // of a shell's exit 1 (VER-P8R2-001); pnpm is a .cmd on Windows and still needs one.
    const [c, a, shell] = cmd === process.execPath || cmd === 'uv' ? [cmd, args, false] : shellArgs(cmd, args);
    const child = spawn(c, a, { cwd: root, env: childEnv(kind, all, extra), stdio: ['ignore', 'pipe', 'pipe'], shell });
    const prefix = (d: Buffer) => d.toString().split(/\r?\n/).filter(Boolean).map((l) => `[${label}] ${l}`).join('\n');
    child.stdout?.on('data', (d: Buffer) => console.log(prefix(d)));
    child.stderr?.on('data', (d: Buffer) => console.error(prefix(d)));
    child.on('exit', (code) => {
      console.log(`[${label}] exited ${code ?? ''}`);
      // Any child that ends on its own (a shell's "command not found" included) ends the company (VER-P8R2-001).
      if (!stopping) { console.error(`[${label}] stopped unexpectedly; stopping everything`); stop(); opts.onFatal?.(1); }
    });
    // A child that cannot start takes the rest down with it: no half-running company (PILOT-001).
    child.on('error', (err) => { console.error(`[${label}] failed to start: ${err.message}; stopping everything`); stop(); opts.onFatal?.(1); });
    procs.push({ label, child });
  };
  const stop = () => {
    stopping = true;
    for (const p of procs) {
      if (p.child.exitCode !== null || !p.child.pid) continue;
      // uv and pnpm start their own children; end each whole tree.
      if (isWin) killTree(p.child.pid);
      else p.child.kill('SIGTERM');
    }
    rmSync(runFile(root), { force: true });
  };
  try {
    // Credentials first: a failure here must not leave half a company running.
    const creds = employees.map((e) => {
      const role = e.role_class === 'verifier' ? 'verifier' as const : 'worker' as const;
      return { e, role, credential: issueWorkloadCredential(env.SSCORPS_WORKLOAD_KEY ?? '', e.id, role, env.SSCORPS_TENANT_ID ?? '', projects) };
    });
    launch('control', 'control', process.execPath, [join('apps', 'control-plane', 'src', 'main.ts')]);
    launch('gateway', 'gateway', 'uv', ['run', '--project', 'runtime', 'sscorps-gateway']);
    // The supervisor holds the workload key; each AI process receives only its own credential.
    for (const { e, role, credential } of creds) {
      launch(e.id, role, 'uv', ['run', '--project', 'runtime', role === 'verifier' ? 'sscorps-verifier' : 'sscorps-worker'],
        { SSCORPS_WORKLOAD_CREDENTIAL: credential });
    }
    if (opts.ui !== false) launch('command-center', 'ui', 'pnpm', ['--filter', '@sscorps/command-center', 'dev']);
    mkdirSync(join(root, '.sscorps'), { recursive: true });
    writeFileSync(runFile(root), JSON.stringify({ supervisor: process.pid, children: procs.map((p) => ({ label: p.label, pid: p.child.pid })) }));
  } catch (e) {
    stop();
    throw e;
  }
  return stop;
}

// ------------------------------------------------------------------ backup and restore
// pg_dump/pg_restore run inside the database container; nothing needs the Postgres client on the host.
function compose(root: string, env: EnvMap, args: string[], input?: Buffer): Buffer {
  const r = spawnSync('docker', ['compose', '--env-file', '.env', '-f', 'deploy/compose.yaml', ...args],
    { cwd: root, env: { ...(process.env as EnvMap), ...env }, ...(input ? { input } : {}), maxBuffer: 2 ** 31 - 1 });
  if (r.status !== 0) throw new Error(`docker compose ${args.slice(0, 4).join(' ')} failed: ${r.stderr?.toString().trim() || r.error?.message || r.status}`);
  return r.stdout;
}
const DB_NAME = /^[a-z_][a-z0-9_]{0,62}$/;

/**
 * `sscorps backup`: a full pg_dump, sealed with the store key (AES-256-GCM), written owner-only under
 * .sscorps/backups. It is checked before it is kept: decrypted again and listed by pg_restore. The audit
 * chain head is printed with it so the operator can anchor both together.
 */
export async function backup(root: string): Promise<{ file: string; bytes: number; entries: number; auditHead: string; chainOk: boolean }> {
  const env = readEnv(root);
  const key = storeKey(env.SSCORPS_TENANT_ID ?? '');
  const dump = compose(root, env, ['exec', '-T', 'postgres', 'pg_dump', '-U', 'sscorps_owner', '-d', 'sscorps', '-Fc']);
  const sealed = sealBytes(dump, key);
  const listing = compose(root, env, ['exec', '-T', 'postgres', 'pg_restore', '--list'], openBytes(sealed, key)).toString();
  const entries = listing.split(/\r?\n/).filter((l) => l && !l.startsWith(';')).length;
  if (entries === 0) throw new Error('backup check failed: pg_restore listed no entries');
  const dir = join(root, '.sscorps', 'backups');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `sscorps-${new Date().toISOString().replace(/[:.]/g, '-')}.dump.enc`);
  writeFileSync(file, sealed, { mode: 0o600, flag: 'wx' });
  const head = await auditVerify(root);
  // The backup is kept either way (a copy of a tampered database is evidence), but a broken chain is reported.
  return { file, bytes: sealed.length, entries, auditHead: `seq ${head.headSeq} ${head.headHash}`, chainOk: head.ok };
}

/**
 * `sscorps restore <file> --yes [--into <db>]`: replaces a database with a backup in one transaction.
 * Without --into it overwrites the live database, so it needs --yes. --into restores into a separate
 * database (created if missing), which is how a backup is test-restored without touching live data.
 */
export function restore(root: string, file: string, opts: { yes: boolean; into?: string }): { database: string } {
  if (!opts.yes) throw new Error('restore replaces the target database; rerun with --yes');
  const database = opts.into ?? 'sscorps';
  if (!DB_NAME.test(database)) throw new Error('database name must be lowercase letters, digits and _');
  const env = readEnv(root);
  const dump = openBytes(readFileSync(file), storeKey(env.SSCORPS_TENANT_ID ?? ''));
  if (opts.into) {
    const exists = compose(root, env, ['exec', '-T', 'postgres', 'psql', '-U', 'sscorps_owner', '-d', 'postgres', '-tAc',
      `SELECT 1 FROM pg_database WHERE datname = '${database}'`]).toString().trim();
    if (!exists) compose(root, env, ['exec', '-T', 'postgres', 'createdb', '-U', 'sscorps_owner', database]);
  }
  compose(root, env, ['exec', '-T', 'postgres', 'pg_restore', '-U', 'sscorps_owner', '-d', database, '--clean', '--if-exists', '--single-transaction'], dump);
  return { database };
}

/** `sscorps secrets list`: names only, never values. */
/**
 * Verify the audit chain (VER-P8-CISO-003) as the database owner, who sees every row. Prints the head so
 * the operator can record it outside the database; a later head that does not extend a recorded one means
 * the log was re-chained.
 */
export async function auditVerify(root: string): Promise<{ ok: boolean; brokenSeq: string | null; headSeq: string; headHash: string }> {
  const owner = createPool(readEnv(root).SSCORPS_DATABASE_URL ?? '');
  try {
    const r = (await owner.query<{ broken_seq: string | null; head_seq: string; head_hash: string }>('SELECT * FROM audit.verify_chain()')).rows[0];
    return { ok: r?.broken_seq === null, brokenSeq: r?.broken_seq ?? null, headSeq: r?.head_seq ?? '0', headHash: r?.head_hash ?? '' };
  } finally {
    await owner.end();
  }
}

export function listSecrets(root: string): string[] {
  const env = readEnv(root);
  return Object.keys(env).filter(isSecretName).sort();
}

/** `sscorps secrets set NAME`: store one secret (value from stdin, never from argv or a log). */
export function setSecret(root: string, name: string, value: string): void {
  if (!isSecretName(name)) throw new Error(`${name} is not a secret name`);
  if (!value) throw new Error('Empty value');
  const env = parseEnv(readFileSync(join(root, '.env'), 'utf8'));
  const key = storeKey(env.SSCORPS_TENANT_ID ?? '');
  writeStore(storePath(root), key, { ...readStore(storePath(root), key), [name]: value });
}

/** `sscorps exec -- <command>`: run an operator command (tests, migrations) with the store opened. */
export function execWithSecrets(root: string, argv: string[]): number {
  const env = readEnv(root);
  const [cmd, ...args] = argv;
  if (!cmd) throw new Error('usage: sscorps exec -- <command> [args]');
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', shell: isWin, env: { ...(process.env as EnvMap), ...env } });
  return r.status ?? 1;
}
