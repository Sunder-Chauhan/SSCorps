import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EncryptedFileSecretAdapter, InjectedSecretAdapter, loadStoreKey, openSecrets, sealSecrets, writeStore } from './index.ts';

const key = Buffer.alloc(32, 7);

describe('encrypted secret store (D7)', () => {
  it('round-trips and never writes a value in plaintext', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sscorps-store-'));
    const path = join(dir, 'secrets.enc');
    writeStore(path, key, { SSCORPS_TOKEN_KEY: 'very-secret-token-key-value' });
    expect(readFileSync(path, 'utf8')).not.toContain('very-secret');
    expect(await new EncryptedFileSecretAdapter(path, key).get('SSCORPS_TOKEN_KEY')).toBe('very-secret-token-key-value');
  });
  it('refuses a wrong key and a tampered file', () => {
    const sealed = sealSecrets({ A: 'b' }, key);
    expect(() => openSecrets(sealed, Buffer.alloc(32, 8))).toThrow(/wrong key or tampered/);
    const s = JSON.parse(sealed) as { data: string };
    const flipped = Buffer.from(s.data, 'base64');
    flipped[0] = (flipped[0] ?? 0) ^ 1;
    expect(() => openSecrets(JSON.stringify({ ...s, data: flipped.toString('base64') }), key)).toThrow(/wrong key or tampered/);
  });
  it('creates a key file only when asked and validates SSCORPS_MASTER_KEY', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sscorps-key-'));
    const path = join(dir, 'k', 't.key');
    expect(() => loadStoreKey(path, { env: {} })).toThrow(/No secret-store key/);
    expect(loadStoreKey(path, { create: true, env: {} })).toHaveLength(32);
    expect(loadStoreKey(path, { env: {} }).equals(loadStoreKey(path, { create: true, env: {} }))).toBe(true);
    expect(() => loadStoreKey(path, { env: { SSCORPS_MASTER_KEY: 'short' } })).toThrow(/32 bytes/);
    writeFileSync(join(dir, 'bad.key'), 'abc');
    expect(() => loadStoreKey(join(dir, 'bad.key'), { env: {} })).toThrow(/not 32 bytes/);
  });
  it('injected adapter serves only secret names', async () => {
    const a = new InjectedSecretAdapter({ SSCORPS_TOKEN_KEY: 'x', PATH: '/bin' });
    expect(await a.get('SSCORPS_TOKEN_KEY')).toBe('x');
    await expect(a.get('PATH')).rejects.toThrow(/not a secret name/);
    await expect(a.get('SSCORPS_SESSION_KEY')).rejects.toThrow(/not injected/);
  });
});
