import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { hasFreshStepUp, OidcIdentityAdapter } from './index.ts';

const ISS = 'http://127.0.0.1:8080/realms/sscorps';
const AUD = 'sscorps-api';
const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = (k: KeyObject, kid: string) => ({ ...k.export({ format: 'jwk' }), kid, use: 'sig' });
const now = new Date('2026-12-19T12:00:00Z');
const t = Math.floor(now.getTime() / 1000);
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');

function token(claims: Record<string, unknown>, opts: { alg?: string; kid?: string; key?: KeyObject } = {}): string {
  const alg = opts.alg ?? 'RS256';
  const head = b64({ alg, kid: opts.kid ?? 'r1', typ: 'JWT' });
  const body = b64({ iss: ISS, aud: [AUD, 'account'], sub: 'u-1', exp: t + 300, auth_time: t - 60, realm_access: { roles: ['human_ceo', 'offline_access'] }, ...claims });
  const data = Buffer.from(`${head}.${body}`);
  const sig = alg === 'ES256' ? sign('sha256', data, { key: opts.key ?? ec.privateKey, dsaEncoding: 'ieee-p1363' }) : sign('sha256', data, opts.key ?? rsa.privateKey);
  return `${head}.${body}.${sig.toString('base64url')}`;
}

function adapter(calls = { n: 0 }) {
  const fake = (async (url: string) => {
    calls.n += 1;
    const body = url.endsWith('openid-configuration') ? { issuer: ISS, jwks_uri: `${ISS}/certs` } : { keys: [jwk(rsa.publicKey, 'r1'), jwk(ec.publicKey, 'e1')] };
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
  return new OidcIdentityAdapter({ issuer: ISS, audience: AUD, fetch: fake });
}

describe('OidcIdentityAdapter (D8)', () => {
  it('accepts a valid RS256 or ES256 access token and keeps only SSCorps roles', async () => {
    const idp = adapter();
    const p = await idp.verify(token({}), now);
    expect(p).toMatchObject({ kind: 'human', id: 'oidc:u-1', roles: ['human_ceo'] });
    expect(p && hasFreshStepUp(p, now)).toBe(true);
    expect(await idp.verify(token({}, { alg: 'ES256', kid: 'e1' }), now)).toMatchObject({ id: 'oidc:u-1' });
  });
  it('refuses forged, foreign, expired, wrong-audience and unsigned tokens', async () => {
    const idp = adapter();
    const good = token({});
    const [h, , s] = good.split('.');
    const elevated = b64({ iss: ISS, aud: AUD, sub: 'u-1', exp: t + 300, realm_access: { roles: ['human_ceo', 'ciso'] } });
    expect(await idp.verify(`${h}.${elevated}.${s}`, now)).toBeUndefined();
    expect(await idp.verify(token({}, { key: other.privateKey }), now)).toBeUndefined();
    expect(await idp.verify(token({ exp: t - 61 }), now)).toBeUndefined();
    expect(await idp.verify(token({ aud: 'account' }), now)).toBeUndefined();
    expect(await idp.verify(token({ iss: 'http://evil/realms/sscorps' }), now)).toBeUndefined();
    expect(await idp.verify(token({ nbf: t + 600 }), now)).toBeUndefined();
    expect(await idp.verify(`${b64({ alg: 'none', kid: 'r1' })}.${b64({ iss: ISS, aud: AUD, sub: 'x', exp: t + 9 })}.`, now)).toBeUndefined();
    expect(await idp.verify(token({}, { alg: 'HS256' }), now)).toBeUndefined();
  });
  it('a login older than the step-up window is not step-up', async () => {
    const p = await adapter().verify(token({ auth_time: t - 3600 }), now);
    expect(p && hasFreshStepUp(p, now)).toBe(false);
  });
  it('accepts concurrent first requests while the keys are still being fetched', async () => {
    const calls = { n: 0 };
    const idp = adapter(calls);
    const results = await Promise.all(Array.from({ length: 5 }, () => idp.verify(token({}), now)));
    expect(results.every((p) => p?.id === 'oidc:u-1')).toBe(true);
    expect(calls.n).toBe(2); // one discovery + one JWKS fetch for all five
  });
  it('refetches keys at most once a minute for an unknown kid, and fails closed', async () => {
    const calls = { n: 0 };
    const idp = adapter(calls);
    await idp.verify(token({}, { kid: 'unknown' }), now);
    await idp.verify(token({}, { kid: 'unknown' }), now);
    expect(calls.n).toBe(2); // discovery + jwks, once
    const down = new OidcIdentityAdapter({ issuer: ISS, audience: AUD, fetch: (async () => new Response('', { status: 503 })) as typeof fetch });
    expect(await down.verify(token({}), now)).toBeUndefined();
  });
  it('refuses keys from a discovery document that names another issuer or downgrades the scheme', async () => {
    for (const doc of [{ issuer: 'https://evil.example', jwks_uri: `${ISS}/certs` }, { issuer: 'https://idp.example', jwks_uri: 'http://idp.example/certs' }]) {
      const iss = doc.issuer === 'https://evil.example' ? ISS : 'https://idp.example';
      const fake = (async (url: string) => new Response(JSON.stringify(url.endsWith('openid-configuration') ? doc
        : { keys: [jwk(rsa.publicKey, 'r1')] }), { status: 200 })) as typeof fetch;
      const idp = new OidcIdentityAdapter({ issuer: iss, audience: AUD, fetch: fake });
      expect(await idp.verify(token({ iss }), now)).toBeUndefined();
    }
  });
  it('binds the algorithm to the key type', async () => {
    expect(await adapter().verify(token({}, { alg: 'RS256', kid: 'e1' }), now)).toBeUndefined();
  });
});
