import { describe, expect, it } from 'vitest';
import { usage } from './cli.ts';
import { childEnv } from '@sscorps/adapters';
import { PUBLIC_DEV_PASSWORDS, usesPublicPassword } from '@sscorps/db';
import { dbUrl, generatedDefaults, mergeEnv, parseEnv, splitSecrets, stripSecretLines } from './env.ts';
import { parseManifest } from './onboarding.ts';
import { createPool } from '@sscorps/db';
import { seedTenant } from '@sscorps/db/testing';
import { discoverWork } from './commands.ts';

describe('sscorps CLI', () => {
  it('lists the Phase 9 commands', () => {
    for (const c of ['init', 'install', 'start', 'session', 'doctor', 'onboard']) expect(usage()).toContain(c);
  });

  it('init fills empty values and never replaces what the operator set', () => {
    const template = '# c\nSSCORPS_ENV=\nSSCORPS_TOKEN_KEY=\nSSCORPS_CONTROL_URL=http://127.0.0.1:8787\n';
    const { text, added } = mergeEnv(template, { SSCORPS_TOKEN_KEY: 'mine' }, { SSCORPS_ENV: 'development', SSCORPS_TOKEN_KEY: 'generated', SSCORPS_TENANT_ID: 't' });
    const env = parseEnv(text);
    expect(env).toEqual({ SSCORPS_ENV: 'development', SSCORPS_TOKEN_KEY: 'mine', SSCORPS_CONTROL_URL: 'http://127.0.0.1:8787', SSCORPS_TENANT_ID: 't' });
    expect(added.sort()).toEqual(['SSCORPS_ENV', 'SSCORPS_TENANT_ID']);
    expect(text.startsWith('# c\n')).toBe(true);
  });

  it('D7: secrets go to the encrypted store, never to .env', () => {
    const text = 'SSCORPS_ENV=development\nSSCORPS_TOKEN_KEY=abc\nSSCORPS_DATABASE_URL=postgres://x\n# keep\nSSCORPS_CONTROL_URL=http://127.0.0.1:8787\n';
    expect(stripSecretLines(text)).toBe('SSCORPS_ENV=development\n# keep\nSSCORPS_CONTROL_URL=http://127.0.0.1:8787\n');
    const { config, secrets } = splitSecrets(parseEnv(text));
    expect(Object.keys(secrets).sort()).toEqual(['SSCORPS_DATABASE_URL', 'SSCORPS_TOKEN_KEY']);
    expect(Object.keys(config).sort()).toEqual(['SSCORPS_CONTROL_URL', 'SSCORPS_ENV']);
    for (const name of Object.keys(generatedDefaults())) {
      if (!['SSCORPS_ENV', 'SSCORPS_TENANT_ID', 'SSCORPS_PROJECT_ID'].includes(name)) expect(Object.keys(splitSecrets({ [name]: 'v' }).secrets)).toEqual([name]);
    }
  });

  it('generates strong keys and fresh ids', () => {
    const a = generatedDefaults(); const b = generatedDefaults();
    for (const k of ['SSCORPS_SESSION_KEY', 'SSCORPS_TOKEN_KEY', 'SSCORPS_WORKLOAD_KEY'] as const) {
      expect((a[k] ?? '').length).toBeGreaterThanOrEqual(43);
      expect(a[k]).not.toBe(b[k]);
    }
    expect(a.SSCORPS_TENANT_ID).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('AI processes get no signing key and no other role’s database URL (VER-P6-002)', () => {
    const env = { PATH: '/bin', SSCORPS_ENV: 'development', SSCORPS_SESSION_KEY: 's', SSCORPS_TOKEN_KEY: 't', SSCORPS_WORKLOAD_KEY: 'w',
      SSCORPS_DATABASE_URL: 'owner', SSCORPS_CONTROL_DATABASE_URL: 'c', SSCORPS_RUNTIME_DATABASE_URL: 'r', SSCORPS_VERIFIER_DATABASE_URL: 'v',
      SSCORPS_GATEWAY_DATABASE_URL: 'g', SSCORPS_CONTROL_URL: 'http://127.0.0.1:8787' };
    const worker = childEnv('worker', env, { SSCORPS_WORKLOAD_CREDENTIAL: 'cred' });
    expect(worker).toEqual({ PATH: '/bin', SSCORPS_ENV: 'development', SSCORPS_RUNTIME_DATABASE_URL: 'r',
      SSCORPS_CONTROL_URL: 'http://127.0.0.1:8787', SSCORPS_WORKLOAD_CREDENTIAL: 'cred' });
    expect(Object.keys(childEnv('verifier', env)).filter((k) => k.includes('KEY') || k === 'SSCORPS_DATABASE_URL')).toEqual([]);
    const gateway = childEnv('gateway', env);
    expect(gateway.SSCORPS_TOKEN_KEY).toBe('t');
    expect(gateway.SSCORPS_WORKLOAD_KEY).toBeUndefined();
    expect(gateway.SSCORPS_SESSION_KEY).toBeUndefined();
    expect(childEnv('control', env).SSCORPS_DATABASE_URL).toBeUndefined(); // never the owner (superuser) connection
  });

  it('onboarding manifests are validated strictly', () => {
    expect(parseManifest('{"name":" Pilot B ","budget_ceiling":25.5}')).toEqual({ name: 'Pilot B', budget_ceiling: 25.5 });
    for (const bad of ['[]', 'nope', '{"name":"","budget_ceiling":1}', '{"name":"x","budget_ceiling":0}', '{"name":"x","budget_ceiling":1.00001}',
      '{"name":"x","budget_ceiling":"5"}', '{"name":"x","budget_ceiling":5,"budget":9}']) {
      expect(() => parseManifest(bad), bad).toThrow();
    }
  });

  it('VER-P8-CISO-001: every install gets its own database passwords; published ones are replaced', () => {
    const urls = ['SSCORPS_DATABASE_URL', 'SSCORPS_CONTROL_DATABASE_URL', 'SSCORPS_RUNTIME_DATABASE_URL', 'SSCORPS_GATEWAY_DATABASE_URL', 'SSCORPS_VERIFIER_DATABASE_URL'];
    const a = generatedDefaults(); const b = generatedDefaults();
    for (const n of urls) {
      const pw = decodeURIComponent(new URL(a[n] ?? '').password);
      expect(pw.length).toBeGreaterThanOrEqual(43);
      expect(PUBLIC_DEV_PASSWORDS).not.toContain(pw);
      expect(a[n]).not.toBe(b[n]);
    }
    expect(a.SSCORPS_DB_OWNER_PASSWORD).toBe(decodeURIComponent(new URL(a.SSCORPS_DATABASE_URL ?? '').password));
    // An existing .env that still carries the published passwords is rotated; an operator's own URL is kept.
    const old = { SSCORPS_DATABASE_URL: dbUrl('sscorps_owner', 'local-dev-only'),
      SSCORPS_CONTROL_DATABASE_URL: dbUrl('sscorps_control', 'my-own-secret-value') };
    const tpl = urls.map((n) => `${n}=`).join('\n') + '\nSSCORPS_DB_OWNER_PASSWORD=\n';
    const env = parseEnv(mergeEnv(tpl, old, generatedDefaults(old)).text);
    expect(urls.filter((n) => usesPublicPassword(env[n] ?? ''))).toEqual([]);
    expect(env.SSCORPS_CONTROL_DATABASE_URL).toBe(old.SSCORPS_CONTROL_DATABASE_URL);
    expect(env.SSCORPS_DB_OWNER_PASSWORD).toBe(decodeURIComponent(new URL(env.SSCORPS_DATABASE_URL ?? '').password));
    // VER-P8R-004: a published owner password field is replaced too, and always matches the owner URL.
    const stale = parseEnv(mergeEnv(tpl, { ...old, SSCORPS_DB_OWNER_PASSWORD: 'local-dev-only' }, generatedDefaults(old)).text);
    expect(stale.SSCORPS_DB_OWNER_PASSWORD).not.toBe('local-dev-only');
    expect(stale.SSCORPS_DB_OWNER_PASSWORD).toBe(decodeURIComponent(new URL(stale.SSCORPS_DATABASE_URL ?? '').password));
    const mine = { SSCORPS_DATABASE_URL: dbUrl('sscorps_owner', 'operator-chosen-owner-pw') };
    expect(parseEnv(mergeEnv(tpl, mine, generatedDefaults(mine)).text).SSCORPS_DB_OWNER_PASSWORD).toBe('operator-chosen-owner-pw');
  });
});

describe.skipIf(!process.env.SSCORPS_DATABASE_URL)('sscorps start (database)', () => {
  it('finds the workspace\'s projects through RLS, as the tenant-wide supervisor (pilot finding)', async () => {
    const owner = createPool(process.env.SSCORPS_DATABASE_URL ?? '');
    try {
      const { tenantId, projectId } = await seedTenant(owner);
      const { employees, projects } = await discoverWork(process.env.SSCORPS_CONTROL_DATABASE_URL ?? '', tenantId);
      expect(projects).toEqual([projectId]);
      expect(employees.length).toBeGreaterThan(0);
      expect(employees.some((e) => e.role_class === 'executive')).toBe(false);
    } finally {
      await owner.end();
    }
  });
});
