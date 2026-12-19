// Per-process environments (SSC-ARC-001 §6 trust zones, VER-P6-002 / VER-P6R-002). A process gets
// only what its zone needs: AI workers and verifiers never get a signing key, the owner (superuser)
// URL, or another role's database URL. Used by the CLI supervisor and the test harness alike.
export type EnvMap = Record<string, string>;
export type ProcessKind = 'control' | 'gateway' | 'worker' | 'verifier' | 'ui';

// Each process gets only what its trust zone needs (SSC-ARC-001 §6). Workers and verifiers get no
// signing key and no database URL but their own role's.
const ALLOW: Record<ProcessKind, readonly string[]> = {
  control: ['SSCORPS_ENV', 'SSCORPS_TENANT_ID', 'SSCORPS_CONTROL_DATABASE_URL', 'SSCORPS_SESSION_KEY', 'SSCORPS_TOKEN_KEY',
    'SSCORPS_WORKLOAD_KEY', 'SSCORPS_GATEWAY_URL', 'SSCORPS_CONTROL_PORT', 'SSCORPS_OIDC_ISSUER', 'SSCORPS_OIDC_CLIENT_ID', 'SSCORPS_OIDC_AUDIENCE'],
  gateway: ['SSCORPS_ENV', 'SSCORPS_TENANT_ID', 'SSCORPS_GATEWAY_DATABASE_URL', 'SSCORPS_TOKEN_KEY', 'SSCORPS_SANDBOX_DIR', 'SSCORPS_GATEWAY_PORT',
    'SSCORPS_MODEL_PROVIDER', 'SSCORPS_MODEL_ID', 'ANTHROPIC_API_KEY'],
  worker: ['SSCORPS_ENV', 'SSCORPS_RUNTIME_DATABASE_URL', 'SSCORPS_CONTROL_URL', 'SSCORPS_GATEWAY_URL'],
  verifier: ['SSCORPS_ENV', 'SSCORPS_VERIFIER_DATABASE_URL', 'SSCORPS_CONTROL_URL'],
  ui: ['SSCORPS_ENV', 'SSCORPS_OIDC_ISSUER'],
};
// Operating-system variables a child needs to start at all (PATH to find uv/node, Windows basics).
const SYSTEM = ['PATH', 'Path', 'PATHEXT', 'SYSTEMROOT', 'SystemRoot', 'COMSPEC', 'TEMP', 'TMP', 'HOME', 'USERPROFILE', 'APPDATA',
  'LOCALAPPDATA', 'PROGRAMDATA', 'UV_CACHE_DIR', 'PNPM_HOME'];

export function childEnv(kind: ProcessKind, env: Record<string, string | undefined>, extra: EnvMap = {}): EnvMap {
  const out: EnvMap = {};
  for (const name of [...SYSTEM, ...ALLOW[kind]]) {
    const v = env[name];
    if (v !== undefined) out[name] = v;
  }
  return { ...out, ...extra };
}
