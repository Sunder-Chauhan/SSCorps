// Policy decisions for the CISO/CLO/CQO independent veto (SSC-GOV-002 row "Release Security Review",
// VER-P6-011): an office clears, places and releases only its own gate.
import type { HumanPrincipal, HumanRole } from '@sscorps/adapters';
import { describe, expect, it } from 'vitest';
import { decide } from './pdp.ts';

const human = (role: HumanRole): HumanPrincipal => ({ kind: 'human', id: `human:${role}`, roles: [role], stepUpAt: new Date() });

describe('office gates', () => {
  it('only the named office clears its gate; the Human CEO does not clear in its place', () => {
    expect(decide(human('cqo'), 'approval.clearance', { office: 'CQO' }).allow).toBe(true);
    expect(decide(human('human_ceo'), 'approval.clearance', { office: 'CQO' }).allow).toBe(false);
    expect(decide(human('clo'), 'approval.clearance', { office: 'CQO' }).allow).toBe(false);
  });
  it('holds are placed and released in the placing office’s own name', () => {
    expect(decide(human('ciso'), 'hold.place', { office: 'CISO' }).allow).toBe(true);
    expect(decide(human('clo'), 'hold.place', { office: 'CISO' }).allow).toBe(false);
    expect(decide(human('human_ceo'), 'hold.release', { office: 'CISO' }).allow).toBe(false);
    expect(decide(human('human_ceo'), 'hold.place', { office: 'HUMAN_CEO' }).allow).toBe(true);
  });
  it('settling effects is an operator action, not a read (VER-P8-CQO-010)', () => {
    expect(decide(human('human_admin'), 'effect.settle').allow).toBe(true);
    for (const r of ['developer', 'ciso', 'clo', 'cqo'] as HumanRole[]) {
      expect(decide(human(r), 'read').allow).toBe(true);
      expect(decide(human(r), 'effect.settle').allow).toBe(false);
    }
  });

  it('AI and system principals never decide a gate', () => {
    expect(decide({ kind: 'employee', id: 'ai-ceo', roleClass: 'executive' }, 'approval.clearance', { office: 'CQO' }).allow).toBe(false);
    expect(decide({ kind: 'system', id: 'gateway' }, 'hold.release', { office: 'CQO' }).allow).toBe(false);
  });
});
