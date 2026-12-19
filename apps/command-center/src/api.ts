// Command Center API client. The session token lives in sessionStorage only (cleared with the tab),
// never in localStorage or a URL. Every view reads the control plane; nothing is computed from AI text.
export type Row = Record<string, unknown>;
export interface Listing { source: 'telemetry' | 'claim' | 'mixed'; claim_fields?: string[]; rows: Row[] }

/** Provenance of one column in a listing: AI-written columns are claims even inside a platform record (VER-P8-CQO-005). */
export const columnSource = (listing: Pick<Listing, 'source' | 'claim_fields'>, col: string): 'telemetry' | 'claim' | 'mixed' =>
  listing.claim_fields?.includes(col) ? 'claim' : listing.source === 'mixed' ? 'telemetry' : listing.source;
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const KEY = 'sscorps.session';
export const session = {
  get: (): string => sessionStorage.getItem(KEY) ?? '',
  set: (token: string): void => sessionStorage.setItem(KEY, token.trim()),
  clear: (): void => sessionStorage.removeItem(KEY),
};

export async function api<T = Row>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${session.get()}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = (await res.json().catch(() => ({}))) as Row;
  if (!res.ok) throw new ApiError(res.status, String(data.error ?? 'ERROR'), String(data.message ?? res.statusText));
  return data as T;
}

const STEP_UP_MS = 5 * 60 * 1000;
// Only these roles mean anything to SSCorps; an IdP's own defaults (offline_access, ...) are not shown.
const SSCORPS_ROLES = new Set(['human_ceo', 'human_admin', 'developer', 'ciso', 'clo', 'cqo']);
const b64urlJson = <T>(part: string): T => JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as T;

/**
 * Decode (not verify: the control plane verifies) the session to show who is signed in and whether
 * step-up is fresh. Local sessions are body.sig; OIDC access tokens are header.body.sig (D8).
 */
export function whoAmI(token: string, now = Date.now()): { id: string; roles: string[]; stepUpFresh: boolean } | null {
  try {
    const parts = token.split('.');
    if (parts.length === 3) {
      const c = b64urlJson<{ sub: string; exp: number; auth_time?: number; preferred_username?: string; realm_access?: { roles?: string[] } }>(parts[1] ?? '');
      if (c.exp * 1000 <= now) return null;
      return { id: c.preferred_username ?? c.sub, roles: (c.realm_access?.roles ?? []).filter((r) => SSCORPS_ROLES.has(r)), stepUpFresh: typeof c.auth_time === 'number' && now - c.auth_time * 1000 <= STEP_UP_MS };
    }
    const claims = b64urlJson<{ sub: string; roles: string[]; exp: number; step_up_at?: number }>(parts[0] ?? '');
    if (claims.exp * 1000 <= now) return null;
    return { id: claims.sub, roles: claims.roles, stepUpFresh: typeof claims.step_up_at === 'number' && now - claims.step_up_at <= STEP_UP_MS };
  } catch {
    return null;
  }
}

// ---- OIDC authorization code + PKCE (D8). Public client: no secret in the browser. ----
export interface AuthConfig { mode: 'local' | 'oidc'; issuer?: string; client_id?: string }
const PKCE = 'sscorps.pkce';
const b64url = (b: ArrayBuffer | Uint8Array): string =>
  btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function authConfig(): Promise<AuthConfig> {
  const res = await fetch('/v1/auth/config');
  return res.ok ? (await res.json()) as AuthConfig : { mode: 'local' };
}

async function endpoints(issuer: string): Promise<{ authorization_endpoint: string; token_endpoint: string }> {
  const res = await fetch(`${issuer}/.well-known/openid-configuration`);
  if (!res.ok) throw new Error('identity provider unreachable');
  return (await res.json()) as { authorization_endpoint: string; token_endpoint: string };
}

/** Redirect to the identity provider. stepUp forces a fresh login (prompt=login, max_age=0) for Tier 4. */
export async function beginLogin(cfg: AuthConfig, stepUp = false): Promise<void> {
  if (!cfg.issuer || !cfg.client_id) throw new Error('OIDC is not configured');
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  sessionStorage.setItem(PKCE, JSON.stringify({ verifier, state }));
  const { authorization_endpoint } = await endpoints(cfg.issuer);
  const q = new URLSearchParams({ response_type: 'code', client_id: cfg.client_id, redirect_uri: `${location.origin}/`, scope: 'openid',
    code_challenge: challenge, code_challenge_method: 'S256', state });
  if (stepUp) { q.set('prompt', 'login'); q.set('max_age', '0'); }
  location.assign(`${authorization_endpoint}?${q}`);
}

/** Finish a login after the redirect: check state, redeem the code with the PKCE verifier, keep the access token. */
export async function completeLogin(cfg: AuthConfig): Promise<boolean> {
  const params = new URLSearchParams(location.search);
  const code = params.get('code');
  if (!code || !cfg.issuer || !cfg.client_id) return false;
  const saved = JSON.parse(sessionStorage.getItem(PKCE) ?? '{}') as { verifier?: string; state?: string };
  sessionStorage.removeItem(PKCE);
  history.replaceState(null, '', location.pathname); // the code never stays in the URL or history
  if (!saved.verifier || saved.state !== params.get('state')) throw new Error('sign-in state mismatch');
  const { token_endpoint } = await endpoints(cfg.issuer);
  const res = await fetch(token_endpoint, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: `${location.origin}/`, client_id: cfg.client_id, code_verifier: saved.verifier }) });
  if (!res.ok) throw new Error('sign-in failed at the identity provider');
  session.set(String(((await res.json()) as { access_token?: string }).access_token ?? ''));
  return true;
}

/** Split an event feed into platform telemetry and AI claims (SSC-ARC-001 §15). */
export function splitBySource(rows: Row[]): { telemetry: Row[]; claims: Row[] } {
  return { telemetry: rows.filter((r) => r.source === 'telemetry'), claims: rows.filter((r) => r.source === 'claim') };
}
