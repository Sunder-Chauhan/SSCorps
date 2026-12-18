import { describe, expect, it } from 'vitest';
import { splitBySource, whoAmI } from './api.ts';

const token = (claims: object) => `${btoa(JSON.stringify(claims)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.sig`;

describe('command center client helpers', () => {
  it('reads identity and step-up freshness, and treats expired sessions as signed out', () => {
    const now = Date.now();
    expect(whoAmI(token({ sub: 'human:ceo', roles: ['human_ceo'], exp: now / 1000 + 60, step_up_at: now - 1000 }), now))
      .toEqual({ id: 'human:ceo', roles: ['human_ceo'], stepUpFresh: true });
    expect(whoAmI(token({ sub: 'x', roles: [], exp: now / 1000 + 60, step_up_at: now - 6 * 60 * 1000 }), now)?.stepUpFresh).toBe(false);
    expect(whoAmI(token({ sub: 'x', roles: [], exp: now / 1000 - 1 }), now)).toBeNull();
    expect(whoAmI('garbage')).toBeNull();
  });
  it('never mixes AI claims into telemetry', () => {
    const { telemetry, claims } = splitBySource([{ source: 'telemetry' }, { source: 'claim' }, { source: 'other' }]);
    expect([telemetry.length, claims.length]).toEqual([1, 1]);
  });
});
