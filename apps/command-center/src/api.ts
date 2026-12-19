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

/** Decode (not verify) the session payload to show who is signed in and whether step-up is fresh. */
export function whoAmI(token: string, now = Date.now()): { id: string; roles: string[]; stepUpFresh: boolean } | null {
  try {
    const body = token.split('.')[0] ?? '';
    const claims = JSON.parse(atob(body.replace(/-/g, '+').replace(/_/g, '/'))) as { sub: string; roles: string[]; exp: number; step_up_at?: number };
    if (claims.exp * 1000 <= now) return null;
    return { id: claims.sub, roles: claims.roles, stepUpFresh: typeof claims.step_up_at === 'number' && now - claims.step_up_at <= 5 * 60 * 1000 };
  } catch {
    return null;
  }
}

/** Split an event feed into platform telemetry and AI claims (SSC-ARC-001 §15). */
export function splitBySource(rows: Row[]): { telemetry: Row[]; claims: Row[] } {
  return { telemetry: rows.filter((r) => r.source === 'telemetry'), claims: rows.filter((r) => r.source === 'claim') };
}
