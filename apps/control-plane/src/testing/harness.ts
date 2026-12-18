// End-to-end harness: the real control-plane API in-process, the real Python gateway as a child
// process, and one-shot Python worker/verifier actions. Everything runs on loopback with the mock provider.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalIdentityAdapter, type HumanRole } from '@sscorps/adapters';
import { createPool, type Pool } from '@sscorps/db';
import { seedTenant } from '@sscorps/db/testing';
import { buildApi } from '../api.ts';
import { GatewayModelClient } from '../orchestrator.ts';

const KEYS = {
  SSCORPS_SESSION_KEY: 'test-session-key-0123456789abcdef0123',
  SSCORPS_TOKEN_KEY: 'test-token-key-0123456789abcdef012345',
  SSCORPS_WORKLOAD_KEY: 'test-workload-key-0123456789abcdef0123',
};
const ROOT = join(import.meta.dirname, '..', '..', '..', '..');

export interface Harness {
  owner: Pool; control: Pool; tenantId: string; projectId: string; base: string; sandbox: string;
  session(id: string, roles: HumanRole[], stepUp?: boolean): string;
  call(method: string, path: string, token: string, body?: unknown): Promise<{ status: number; body: Record<string, unknown> }>;
  /** Async on purpose: a synchronous child would block this process's in-process control plane. */
  py(...args: string[]): Promise<{ code: number; out: Record<string, unknown> }>;
  stop(): Promise<void>;
}

async function freePort(): Promise<number> {
  const s = createServer();
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  const port = (s.address() as AddressInfo).port;
  await new Promise<void>((r) => s.close(() => r()));
  return port;
}

export async function startHarness(opts: { leaseSeconds?: number; connectorFault?: string } = {}): Promise<Harness> {
  const owner = createPool(process.env.SSCORPS_DATABASE_URL ?? '');
  const control = createPool(process.env.SSCORPS_CONTROL_DATABASE_URL ?? '');
  const { tenantId, projectId } = await seedTenant(owner);
  const sandbox = mkdtempSync(join(tmpdir(), 'sscorps-sandbox-'));
  const gwPort = await freePort();
  const gatewayUrl = `http://127.0.0.1:${gwPort}`;
  const identity = new LocalIdentityAdapter(KEYS.SSCORPS_SESSION_KEY);
  const api = buildApi({
    pool: control, identity, model: new GatewayModelClient(gatewayUrl),
    engine: { tokenKey: KEYS.SSCORPS_TOKEN_KEY, leaseSeconds: opts.leaseSeconds ?? 60 },
    workloadKey: KEYS.SSCORPS_WORKLOAD_KEY, tenantId,
  });
  const server: Server = createServer((req, res) => void api.handle(req, res));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const env = { ...process.env, ...KEYS, SSCORPS_ENV: 'test', SSCORPS_TENANT_ID: tenantId, SSCORPS_CONTROL_URL: base,
    SSCORPS_GATEWAY_URL: gatewayUrl, SSCORPS_SANDBOX_DIR: sandbox, SSCORPS_CONNECTOR_FAULT: opts.connectorFault ?? '' };
  const gateway: ChildProcess = spawn('uv', ['run', '--project', 'runtime', 'python', '-m', 'sscorps_runtime.drive', 'gateway', String(gwPort)],
    { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('gateway did not start')), 60_000);
    gateway.stdout?.on('data', (d: Buffer) => { if (d.toString().includes('listening')) { clearTimeout(timer); resolve(); } });
    gateway.on('exit', (c) => reject(new Error(`gateway exited ${c}`)));
  });
  return {
    owner, control, tenantId, projectId, base, sandbox,
    session: (id, roles, stepUp = false) => identity.issue(id, roles, { stepUp }),
    async call(method, path, token, body) {
      const res = await fetch(`${base}${path}`, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      return { status: res.status, body: (await res.json()) as Record<string, unknown> };
    },
    py(...args) {
      return new Promise((resolve) => {
        const child = spawn('uv', ['run', '--project', 'runtime', 'python', '-m', 'sscorps_runtime.drive', ...args], { cwd: ROOT, env });
        let stdout = ''; let stderr = '';
        child.stdout.on('data', (d: Buffer) => { stdout += d.toString(); });
        child.stderr.on('data', (d: Buffer) => { stderr += d.toString(); });
        child.on('close', (code) => {
          const line = stdout.trim().split('\n').pop() ?? '{}';
          let out: Record<string, unknown>;
          try { out = JSON.parse(line) as Record<string, unknown>; } catch { out = { raw: stdout }; }
          if (code !== 0 && code !== 3) out.stderr = stderr;
          resolve({ code: code ?? -1, out });
        });
      });
    },
    async stop() {
      // uv starts python as a child; end the whole tree so no gateway is left running.
      if (process.platform === 'win32' && gateway.pid) spawnSync('taskkill', ['/pid', String(gateway.pid), '/T', '/F']);
      else gateway.kill();
      await new Promise<void>((r) => server.close(() => r()));
      await control.end();
      await owner.end();
    },
  };
}
