// IdentityAdapter (ADR-ARC-008 / OQ-ARC-01). Humans authenticate through an external IdP in
// production; until it is chosen, LocalIdentityAdapter issues HMAC-signed development sessions.
// AI principals never authenticate here: they use capability tokens (ADR-ARC-007).
import { createHmac, timingSafeEqual } from 'node:crypto';
import { assertLocalEnvironment } from './environment.ts';

export type HumanRole = 'human_ceo' | 'human_admin' | 'developer' | 'ciso' | 'clo' | 'cqo';

export interface HumanPrincipal {
  kind: 'human';
  id: string;
  roles: HumanRole[];
  /** Time of the most recent step-up (re-authentication); required for Tier 4 decisions. */
  stepUpAt?: Date;
}

export interface IdentityAdapter {
  /** Verify a bearer credential and return the human principal, or undefined when invalid/expired. */
  verify(token: string, now?: Date): Promise<HumanPrincipal | undefined>;
}

/** Step-up is valid for this long (SSC-ARC-003 §4: Tier 4 approvals need fresh step-up). */
export const STEP_UP_WINDOW_MS = 5 * 60 * 1000;

export function hasFreshStepUp(principal: HumanPrincipal, now: Date = new Date()): boolean {
  if (!principal.stepUpAt) return false;
  const age = now.getTime() - principal.stepUpAt.getTime();
  return age >= 0 && age <= STEP_UP_WINDOW_MS;
}

// kind and aud bind a session to this one use, so no other token signed elsewhere can pass as one (VER-P8-CISO-008).
interface SessionClaims { kind: 'human'; aud: 'sscorps-control'; sub: string; roles: HumanRole[]; exp: number; step_up_at?: number }

const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64url');

export class LocalIdentityAdapter implements IdentityAdapter {
  private readonly key: Buffer;

  constructor(signingKey: string, env: string | undefined = process.env.SSCORPS_ENV) {
    assertLocalEnvironment('LocalIdentityAdapter', 'OQ-ARC-01 IdP', env);
    if (signingKey.length < 32) throw new Error('Session signing key must be at least 32 characters');
    this.key = Buffer.from(signingKey, 'utf8');
  }

  /** Issue a development session. ttlSeconds is capped at 8 hours. */
  issue(sub: string, roles: HumanRole[], opts: { ttlSeconds?: number; stepUp?: boolean; now?: Date } = {}): string {
    const now = opts.now ?? new Date();
    const ttl = Math.min(opts.ttlSeconds ?? 3600, 8 * 3600);
    const claims: SessionClaims = { kind: 'human', aud: 'sscorps-control', sub, roles, exp: Math.floor(now.getTime() / 1000) + ttl };
    if (opts.stepUp) claims.step_up_at = now.getTime();
    const body = b64(JSON.stringify(claims));
    return `${body}.${this.sign(body)}`;
  }

  async verify(token: string, now: Date = new Date()): Promise<HumanPrincipal | undefined> {
    const [body, sig, extra] = token.split('.');
    if (!body || !sig || extra !== undefined) return undefined;
    const expected = Buffer.from(this.sign(body));
    const given = Buffer.from(sig);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return undefined;
    let claims: SessionClaims;
    try {
      claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionClaims;
    } catch {
      return undefined;
    }
    if (claims.kind !== 'human' || claims.aud !== 'sscorps-control') return undefined;
    if (typeof claims.exp !== 'number' || claims.exp * 1000 <= now.getTime()) return undefined;
    const principal: HumanPrincipal = { kind: 'human', id: claims.sub, roles: claims.roles };
    if (typeof claims.step_up_at === 'number') principal.stepUpAt = new Date(claims.step_up_at);
    return principal;
  }

  private sign(body: string): string {
    return createHmac('sha256', this.key).update(body).digest('base64url');
  }
}
