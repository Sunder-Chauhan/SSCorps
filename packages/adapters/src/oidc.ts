// OIDC identity for humans (Human CEO decision D8, OQ-ARC-01). Verifies the access token the Command
// Center obtained from the identity provider (authorization code + PKCE; Keycloak locally, any OIDC
// provider in production). No dependency: JWKS keys are imported with node:crypto.
//   - signature: RS256 or ES256 only, key chosen by `kid` from the issuer's JWKS ("none"/HS* refused);
//   - claims: iss exact, aud contains the API audience, exp/nbf with 60 s skew, sub present;
//   - roles: realm_access.roles (Keycloak) or roles, kept only if they are SSCorps human roles;
//   - step-up: a login within STEP_UP_WINDOW_MS (auth_time) counts as step-up for Tier 4 decisions;
//     the Command Center forces it with prompt=login&max_age=0.
import { createPublicKey, verify as verifySignature, type KeyObject, type webcrypto } from 'node:crypto';
import type { HumanPrincipal, HumanRole, IdentityAdapter } from './identity.ts';

const ROLES: ReadonlySet<string> = new Set<HumanRole>(['human_ceo', 'human_admin', 'developer', 'ciso', 'clo', 'cqo']);
const SKEW_S = 60;

export interface OidcConfig {
  issuer: string;
  audience: string;
  /** Defaults to the issuer's discovery document. */
  jwksUri?: string;
  /** Injected in tests. */
  fetch?: typeof fetch;
}

interface Jwk extends webcrypto.JsonWebKey { kid?: string }
interface Header { alg?: string; kid?: string; typ?: string }
interface Claims {
  iss?: string; aud?: string | string[]; sub?: string; exp?: number; nbf?: number; auth_time?: number;
  realm_access?: { roles?: unknown }; roles?: unknown; preferred_username?: string;
}

const decode = <T>(part: string): T => JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as T;

export class OidcIdentityAdapter implements IdentityAdapter {
  private readonly cfg: OidcConfig;
  private readonly fetcher: typeof fetch;
  private keys = new Map<string, KeyObject>();
  private fetchedAt = 0;
  // One JWKS fetch at a time: requests that arrive while it runs wait for it instead of being refused.
  private refreshing: Promise<void> | undefined;

  constructor(cfg: OidcConfig) {
    if (!/^https?:\/\//.test(cfg.issuer)) throw new Error('OIDC issuer must be an http(s) URL');
    if (!cfg.audience) throw new Error('OIDC audience is required');
    this.cfg = cfg;
    this.fetcher = cfg.fetch ?? fetch;
  }

  async verify(token: string, now: Date = new Date()): Promise<HumanPrincipal | undefined> {
    const parts = token.split('.');
    if (parts.length !== 3) return undefined;
    const [h, p, s] = parts as [string, string, string];
    let header: Header; let claims: Claims;
    try { header = decode<Header>(h); claims = decode<Claims>(p); } catch { return undefined; }
    if (header.alg !== 'RS256' && header.alg !== 'ES256') return undefined;
    const key = await this.key(header.kid ?? '', now);
    // The header's algorithm must match the key's type (RS256 needs an RSA key, ES256 an EC key).
    if (!key || key.asymmetricKeyType !== (header.alg === 'RS256' ? 'rsa' : 'ec')) return undefined;
    const ok = verifySignature('sha256', Buffer.from(`${h}.${p}`), header.alg === 'ES256' ? { key, dsaEncoding: 'ieee-p1363' } : key,
      Buffer.from(s, 'base64url'));
    if (!ok) return undefined;
    const t = Math.floor(now.getTime() / 1000);
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (claims.iss !== this.cfg.issuer || !aud.includes(this.cfg.audience) || !claims.sub) return undefined;
    if (typeof claims.exp !== 'number' || claims.exp + SKEW_S <= t) return undefined;
    if (typeof claims.nbf === 'number' && claims.nbf - SKEW_S > t) return undefined;
    const raw = Array.isArray(claims.realm_access?.roles) ? claims.realm_access.roles : Array.isArray(claims.roles) ? claims.roles : [];
    const roles = raw.filter((r): r is HumanRole => typeof r === 'string' && ROLES.has(r));
    const principal: HumanPrincipal = { kind: 'human', id: `oidc:${claims.sub}`, roles };
    if (typeof claims.auth_time === 'number') principal.stepUpAt = new Date(claims.auth_time * 1000);
    return principal;
  }

  /** The signing key for `kid`; the JWKS is refetched at most once a minute (key rotation). */
  private async key(kid: string, now: Date): Promise<KeyObject | undefined> {
    const known = this.keys.get(kid);
    if (known) return known;
    if (!this.refreshing) {
      if (now.getTime() - this.fetchedAt < 60_000) return undefined;
      this.fetchedAt = now.getTime();
      this.refreshing = this.refresh().finally(() => { this.refreshing = undefined; });
    }
    await this.refreshing;
    return this.keys.get(kid);
  }

  private async refresh(): Promise<void> {
    try {
      let jwksUri = this.cfg.jwksUri;
      if (!jwksUri) {
        const doc = await this.json<{ issuer?: string; jwks_uri?: string }>(`${this.cfg.issuer}/.well-known/openid-configuration`);
        // The discovery document must name this issuer, and keys must come over the issuer's own scheme
        // (an https issuer never takes keys over plain http).
        if (doc.issuer !== this.cfg.issuer || !doc.jwks_uri) throw new Error('OIDC discovery does not match the issuer');
        if (new URL(doc.jwks_uri).protocol !== new URL(this.cfg.issuer).protocol) throw new Error('OIDC jwks_uri scheme differs');
        jwksUri = doc.jwks_uri;
      }
      const { keys } = await this.json<{ keys: Jwk[] }>(jwksUri);
      const next = new Map<string, KeyObject>();
      for (const jwk of keys) {
        if (!jwk.kid || (jwk.use && jwk.use !== 'sig') || !['RSA', 'EC'].includes(String(jwk.kty))) continue;
        next.set(jwk.kid, createPublicKey({ key: jwk, format: 'jwk' }));
      }
      this.keys = next;
    } catch {
      // fail closed: an unreachable IdP authenticates nobody (the old keys, if any, stay)
    }
  }

  private async json<T>(url: string): Promise<T> {
    const res = await this.fetcher(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`OIDC fetch ${res.status}`);
    return (await res.json()) as T;
  }
}
