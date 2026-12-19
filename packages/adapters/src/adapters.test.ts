import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { hasFreshStepUp, LocalIdentityAdapter, LocalSecretAdapter } from './index.ts';

const KEY = 'test-signing-key-test-signing-key-0001';

describe('LocalIdentityAdapter', () => {
  it('round-trips a session and rejects tampering', async () => {
    const idp = new LocalIdentityAdapter(KEY, 'development');
    const token = idp.issue('ceo', ['human_ceo']);
    expect(await idp.verify(token)).toMatchObject({ kind: 'human', id: 'ceo', roles: ['human_ceo'] });
    const [body, sig] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ sub: 'ceo', roles: ['human_ceo', 'ciso'], exp: 9e9 })).toString('base64url');
    expect(await idp.verify(`${forged}.${sig}`)).toBeUndefined();
    expect(await idp.verify(`${body}.${sig}.x`)).toBeUndefined();
  });
  it('refuses a correctly signed token that is not a human session (kind/aud, VER-P8-CISO-008)', async () => {
    const idp = new LocalIdentityAdapter(KEY, 'development');
    const sign = (claims: object) => {
      const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
      return `${body}.${createHmac('sha256', Buffer.from(KEY, 'utf8')).update(body).digest('base64url')}`;
    };
    const exp = Math.floor(Date.now() / 1000) + 60;
    expect(await idp.verify(sign({ kind: 'human', aud: 'sscorps-control', sub: 'ceo', roles: ['human_ceo'], exp }))).toMatchObject({ id: 'ceo' });
    expect(await idp.verify(sign({ sub: 'ceo', roles: ['human_ceo'], exp }))).toBeUndefined();
    expect(await idp.verify(sign({ kind: 'workload', aud: 'sscorps-control', sub: 'ceo', roles: ['human_ceo'], exp }))).toBeUndefined();
    expect(await idp.verify(sign({ kind: 'human', aud: 'model-gateway', sub: 'ceo', roles: ['human_ceo'], exp }))).toBeUndefined();
  });
  it('expires sessions and caps their lifetime at 8 hours', async () => {
    const idp = new LocalIdentityAdapter(KEY, 'development');
    const now = new Date('2026-12-18T00:00:00Z');
    const token = idp.issue('dev', ['developer'], { ttlSeconds: 999_999, now });
    expect(await idp.verify(token, new Date('2026-12-18T07:59:00Z'))).toBeDefined();
    expect(await idp.verify(token, new Date('2026-12-18T08:00:01Z'))).toBeUndefined();
  });
  it('tracks step-up freshness', async () => {
    const idp = new LocalIdentityAdapter(KEY, 'development');
    const now = new Date('2026-12-18T00:00:00Z');
    const principal = await idp.verify(idp.issue('ceo', ['human_ceo'], { stepUp: true, now }), now);
    expect(principal && hasFreshStepUp(principal, new Date('2026-12-18T00:04:00Z'))).toBe(true);
    expect(principal && hasFreshStepUp(principal, new Date('2026-12-18T00:06:00Z'))).toBe(false);
  });
  it('runs only in an allow-listed local environment and refuses weak keys', () => {
    for (const env of ['production', 'Production', 'prod', 'staging', '']) expect(() => new LocalIdentityAdapter(KEY, env)).toThrow();
    expect(() => new LocalIdentityAdapter('short', 'development')).toThrow();
  });
});

describe('LocalSecretAdapter', () => {
  it('returns configured secrets, refuses missing ones and production', async () => {
    const secrets = new LocalSecretAdapter({ MODEL_KEY: 'x' }, 'development');
    expect(await secrets.get('MODEL_KEY')).toBe('x');
    await expect(secrets.get('NOPE')).rejects.toThrow();
    for (const env of ['production', 'prod', 'staging', '']) expect(() => new LocalSecretAdapter({}, env)).toThrow();
  });
});
