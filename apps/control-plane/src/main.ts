import { createServer } from 'node:http';
import { InjectedSecretAdapter, LocalIdentityAdapter, OidcIdentityAdapter, watchSupervisor, type IdentityAdapter } from '@sscorps/adapters';
import { createPool, requireEnv } from '@sscorps/db';
import { buildApi } from './api.ts';
import { GatewayModelClient } from './orchestrator.ts';

export async function start(port = Number(process.env.SSCORPS_CONTROL_PORT ?? 8787)): Promise<void> {
  watchSupervisor();
  // Secrets arrive only from the sscorps supervisor, which opened the encrypted store (D7).
  const secrets = new InjectedSecretAdapter();
  // Humans sign in through OIDC when an issuer is configured (D8); LocalIdentityAdapter (development
  // HMAC sessions) refuses to run in any other environment, so production cannot fall back to it.
  const issuer = process.env.SSCORPS_OIDC_ISSUER;
  const auth = issuer ? { issuer, clientId: requireEnv('SSCORPS_OIDC_CLIENT_ID'), audience: process.env.SSCORPS_OIDC_AUDIENCE ?? 'sscorps-api' } : undefined;
  const identity: IdentityAdapter = auth
    ? new OidcIdentityAdapter({ issuer: auth.issuer, audience: auth.audience })
    : new LocalIdentityAdapter(await secrets.get('SSCORPS_SESSION_KEY'));

  const sessionKey = auth ? '' : await secrets.get('SSCORPS_SESSION_KEY');
  const tokenKey = await secrets.get('SSCORPS_TOKEN_KEY');
  const workloadKey = await secrets.get('SSCORPS_WORKLOAD_KEY');
  // One key per purpose: a reused key would let one kind of token pass as another (VER-P8-CISO-008).
  const keys = [sessionKey, tokenKey, workloadKey].filter(Boolean);
  if (new Set(keys).size !== keys.length) throw new Error('SSCORPS_SESSION_KEY, SSCORPS_TOKEN_KEY and SSCORPS_WORKLOAD_KEY must all differ');
  const api = buildApi({
    pool: createPool(requireEnv('SSCORPS_CONTROL_DATABASE_URL')),
    identity,
    ...(auth ? { auth } : {}),
    model: new GatewayModelClient(process.env.SSCORPS_GATEWAY_URL ?? 'http://127.0.0.1:8788'),
    engine: { tokenKey, leaseSeconds: 60 },
    workloadKey,
    tenantId: requireEnv('SSCORPS_TENANT_ID'),
  });
  createServer((req, res) => void api.handle(req, res)).listen(port, '127.0.0.1', () => console.log(`control-plane listening on 127.0.0.1:${port}`));
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'))) void start();
