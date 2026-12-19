import { describe, expect, it } from 'vitest';
// @ts-expect-error -- plain ESM tool without type declarations
import { findSecrets } from './scan-secrets.mjs';

// Fixtures are assembled at runtime so this file itself never contains a matchable secret.
const k = (...parts: string[]) => parts.join('');

describe('secret scanner', () => {
  it('finds a real credential after an allowlisted one on the same line', () => {
    const line = `a=postgres://u:local-dev-only@h/db b=postgres://u:${k('hunter', '2')}@h/db`;
    expect(findSecrets(line)).toEqual(['URL credential']);
  });
  it('finds short URL passwords and wider token formats', () => {
    expect(findSecrets(`postgres://u:${k('pw', '1')}@h/db`)).toEqual(['URL credential']);
    expect(findSecrets(k('sk-', 'proj-', 'abc_DEF-123', 'x'.repeat(30)))).toContain('OpenAI-style key');
    expect(findSecrets(k('github', '_pat_', 'A'.repeat(50)))).toContain('GitHub fine-grained token');
  });
  it('ignores documented local development passwords', () => {
    expect(findSecrets('postgres://sscorps_owner:local-dev-only@127.0.0.1:55432/sscorps')).toEqual([]);
  });
});
