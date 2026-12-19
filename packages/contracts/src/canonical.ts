// Canonical JSON and digests. Python mirror: sscorps_runtime.canonical (json.dumps sort_keys, compact).
// Contracts carry no floats in digested content, so both languages produce identical bytes.
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isInteger(value)) throw new Error('canonicalJson: floats are not allowed in digested content');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
}

export function sha256Digest(value: unknown): string {
  return `sha256:${createHash('sha256').update(canonicalJson(value), 'utf8').digest('hex')}`;
}

/** Signed compact token: base64url(canonical JSON claims) + "." + base64url(HMAC-SHA256). */
export function signToken(claims: object, key: string): string {
  const body = Buffer.from(canonicalJson(claims), 'utf8').toString('base64url');
  return `${body}.${createHmac('sha256', key).update(body).digest('base64url')}`;
}

export function verifyTokenSignature(token: string, key: string): unknown {
  const [body, sig, extra] = token.split('.');
  if (!body || !sig || extra !== undefined) return undefined;
  const expected = Buffer.from(createHmac('sha256', key).update(body).digest('base64url'));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return undefined;
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as unknown;
  } catch {
    return undefined;
  }
}

/** A workload credential names ONE AI employee in ONE role for ONE tenant (VER-P6-002/003). */
export interface WorkloadClaims { sub: string; kind: 'workload'; role: 'worker' | 'verifier'; tenant_id: string; project_ids: string[]; exp: number; jti?: string }

/**
 * Mint a workload credential. Only the control-plane side (the API and the local supervisor that
 * starts processes) holds the key; each worker or verifier process receives only its own
 * credential. The database verifies the same credential to bind tenant and actor (sec.bind_workload).
 */
export function issueWorkloadCredential(key: string, employeeId: string, role: WorkloadClaims['role'], tenantId: string, projectIds: string[],
  ttlSeconds = 8 * 3600): string {
  if (!projectIds.length) throw new Error('a workload credential names at least one project (VER-P6R-003)');
  // jti: each credential is distinct and can be named in audit and revocation lists (VER-P8-CISO-008).
  const claims: WorkloadClaims = { sub: employeeId, kind: 'workload', role, tenant_id: tenantId, project_ids: projectIds,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds, jti: randomUUID() };
  return signToken(claims, key);
}
