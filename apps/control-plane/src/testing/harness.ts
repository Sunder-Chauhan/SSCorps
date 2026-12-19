// End-to-end harness: the real control-plane API in-process, the real Python gateway as a child
// process, and one-shot Python worker/verifier actions. Everything runs on loopback with the mock provider.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { childEnv, LocalIdentityAdapter, type HumanRole } from '@sscorps/adapters';
import { createPool, type Pool } from '@sscorps/db';
import { installBindingKey, seedTenant, TEST_WORKLOAD_KEY } from '@sscorps/db/testing';
import { issueWorkloadCredential } from '@sscorps/contracts';
import { buildApi } from '../api.ts';
import { GatewayModelClient } from '../orchestrator.ts';

const KEYS = {
  SSCORPS_SESSION_KEY: 'test-session-key-0123456789abcdef0123',
  SSCORPS_TOKEN_KEY: 'test-token-key-0123456789abcdef012345',
  SSCORPS_WORKLOAD_KEY: TEST_WORKLOAD_KEY,
};
const ROOT = join(import.meta.dirname, '..', '..', '..', '..');

export interface Harness {
  owner: Pool; control: Pool; tenantId: string; projectId: string; base: string; gatewayUrl: string; sandbox: string;
  /** Every gateway process: gatewayUrl first, then the `extraGateways` (separate processes, separate locks). */
  gatewayUrls: string[];
  session(id: string, roles: HumanRole[], stepUp?: boolean): string;
  call(method: string, path: string, token: string, body?: unknown): Promise<{ status: number; body: Record<string, unknown> }>;
  /** Gateway-free one-shot action as one employee. The child gets only that employee's credential,
   *  never a signing key (VER-P6-002). Async: a synchronous child would block the in-process API. */
  py(role: 'worker' | 'verifier', employee: string, ...args: string[]): Promise<{ code: number; out: Record<string, unknown> }>;
  credential(employee: string, role: 'worker' | 'verifier', projects?: string[]): string;
  stop(): Promise<void>;
}

async function freePort(): Promise<number> {
  const s = createServer();
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  const port = (s.address() as AddressInfo).port;
  await new Promise<void>((r) => s.close(() => r()));
  return port;
}

export async function startHarness(opts: { leaseSeconds?: number; connectorFault?: string; providerFault?: string; extraGateways?: number } = {}): Promise<Harness> {
  const owner = createPool(process.env.SSCORPS_DATABASE_URL ?? '');
  const control = createPool(process.env.SSCORPS_CONTROL_DATABASE_URL ?? '');
  const { tenantId, projectId } = await seedTenant(owner);
  // The database verifies workload credentials with the same key (migration 0008, VER-P6-003).
  await installBindingKey(owner);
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
  // Each child gets only its trust zone's allow-listed environment (VER-P6R-002): no owner URL, no other
  // role's database URL, and no signing key except the gateway's token key.
  const all = { ...process.env, SSCORPS_ENV: 'test', SSCORPS_CONTROL_URL: base, SSCORPS_GATEWAY_URL: gatewayUrl };
  const env = childEnv('gateway', all, { SSCORPS_TOKEN_KEY: KEYS.SSCORPS_TOKEN_KEY, SSCORPS_TENANT_ID: tenantId,
    SSCORPS_SANDBOX_DIR: sandbox, SSCORPS_CONNECTOR_FAULT: opts.connectorFault ?? '', SSCORPS_MOCK_FAULT: opts.providerFault ?? '' });
  const credential = (employee: string, role: 'worker' | 'verifier', projects: string[] = [projectId]) =>
    issueWorkloadCredential(KEYS.SSCORPS_WORKLOAD_KEY, employee, role, tenantId, projects, 600);
  const startGateway = async (port: number): Promise<ChildProcess> => {
    const child = spawn('uv', ['run', '--project', 'runtime', 'python', '-m', 'sscorps_runtime.drive', 'gateway', String(port)],
      { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'inherit'] });
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('gateway did not start')), 60_000);
      child.stdout?.on('data', (d: Buffer) => { if (d.toString().includes('listening')) { clearTimeout(timer); resolve(); } });
      child.on('exit', (c) => reject(new Error(`gateway exited ${c}`)));
    });
    return child;
  };
  const gateways: ChildProcess[] = [await startGateway(gwPort)];
  const gatewayUrls = [gatewayUrl];
  for (let i = 0; i < (opts.extraGateways ?? 0); i += 1) {
    const port = await freePort();
    gateways.push(await startGateway(port));
    gatewayUrls.push(`http://127.0.0.1:${port}`);
  }
  return {
    owner, control, tenantId, projectId, base, gatewayUrl, gatewayUrls, sandbox,
    session: (id, roles, stepUp = false) => identity.issue(id, roles, { stepUp }),
    async call(method, path, token, body) {
      const res = await fetch(`${base}${path}`, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      return { status: res.status, body: (await res.json()) as Record<string, unknown> };
    },
    credential,
    py(role, employee, ...args) {
      return new Promise((resolve) => {
        const own = childEnv(role, all, { SSCORPS_WORKLOAD_CREDENTIAL: credential(employee, role) });
        const child = spawn('uv', ['run', '--project', 'runtime', 'python', '-m', 'sscorps_runtime.drive', role, ...args], { cwd: ROOT, env: own });
        let stdout = ''; let stderr = '';
        child.stdout.on('data', (d: Buffer) => { stdout += d.toString(); });
        child.stderr.on('data', (d: Buffer) => { stderr += d.toString(); });
        child.on('close', (code) => {
          const line = stdout.trim().split('\n').pop() ?? '{}';
          let out: Record<string, unknown>;
          try { out = JSON.parse(line) as Record<string, unknown>; } catch { out = { raw: stdout }; }
          if (code !== 0 && code !== 3) {
            out.stderr = stderr;
            // Visible in the test log: a silent runtime failure otherwise shows up only as a wrong state later.
            console.error(`runtime ${role} ${args.join(' ')} exited ${code}:\n${stderr.slice(-4000)}`);
          }
          resolve({ code: code ?? -1, out });
        });
      });
    },
    async stop() {
      // uv starts python as a child; end the whole tree so no gateway is left running.
      for (const gateway of gateways) {
        if (process.platform === 'win32' && gateway.pid) spawnSync('taskkill', ['/pid', String(gateway.pid), '/T', '/F']);
        else gateway.kill();
      }
      await new Promise<void>((r) => server.close(() => r()));
      await control.end();
      await owner.end();
    },
  };
}
