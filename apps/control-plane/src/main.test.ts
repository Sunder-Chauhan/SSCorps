import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { IdentityAdapter } from '@sscorps/adapters';
import type { Pool } from '@sscorps/db';
import { buildApi } from './api.ts';
import type { ModelClient } from './orchestrator.ts';

let server: Server;
let base = '';

beforeAll(async () => {
  // Health and routing need no database; unused dependencies are inert stubs.
  const router = buildApi({ pool: {} as Pool, identity: { verify: async () => undefined } as IdentityAdapter, model: {} as ModelClient,
    engine: { tokenKey: 'k', leaseSeconds: 60 }, workloadKey: 'k', tenantId: '00000000-0000-0000-0000-000000000000' });
  server = createServer((req, res) => void router.handle(req, res));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

describe('control-plane http', () => {
  it('serves health with security headers', async () => {
    const res = await fetch(`${base}/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await res.json()).toEqual({ status: 'ok', service: 'control-plane' });
  });
  it('returns catalogue error codes for unknown routes', async () => {
    const res = await fetch(`${base}/nope`);
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: 'INVALID_REQUEST' });
  });
  it('refuses unauthenticated API calls', async () => {
    expect((await fetch(`${base}/v1/tasks`)).status).toBe(401);
    expect((await fetch(`${base}/v1/work/claim`, { method: 'POST', headers: { authorization: 'Bearer forged.sig' } })).status).toBe(401);
  });
  it('rejects malformed URIs with 400, not 500', async () => {
    const res = await fetch(`${base}/%E0%A4%A`);
    expect(res.status).toBe(400);
  });
});
