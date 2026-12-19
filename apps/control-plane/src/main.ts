import { createServer } from 'node:http';
import { LocalIdentityAdapter, LocalSecretAdapter } from '@sscorps/adapters';
import { createPool, requireEnv } from '@sscorps/db';
import { buildApi } from './api.ts';
import { GatewayModelClient } from './orchestrator.ts';

export async function start(port = Number(process.env.SSCORPS_CONTROL_PORT ?? 8787)): Promise<void> {
  const env = Object.fromEntries(Object.entries(process.env).filter((e): e is [string, string] => typeof e[1] === 'string'));
  const secrets = new LocalSecretAdapter(env);
  const api = buildApi({
    pool: createPool(requireEnv('SSCORPS_CONTROL_DATABASE_URL')),
    identity: new LocalIdentityAdapter(await secrets.get('SSCORPS_SESSION_KEY')),
    model: new GatewayModelClient(process.env.SSCORPS_GATEWAY_URL ?? 'http://127.0.0.1:8788'),
    engine: { tokenKey: await secrets.get('SSCORPS_TOKEN_KEY'), leaseSeconds: 60 },
    workloadKey: await secrets.get('SSCORPS_WORKLOAD_KEY'),
    tenantId: requireEnv('SSCORPS_TENANT_ID'),
  });
  createServer((req, res) => void api.handle(req, res)).listen(port, '127.0.0.1', () => console.log(`control-plane listening on 127.0.0.1:${port}`));
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'))) void start();
