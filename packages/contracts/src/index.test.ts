import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { allowedTransition, holdReleaseTarget, isErrorCode, TASK_STATES, validateEnvelope, validateTokenClaims } from './index.ts';

const baseEnvelope = () => ({
  message_id: randomUUID(),
  message_type: 'TaskAssigned',
  schema_version: '1.0.0',
  correlation_id: randomUUID(),
  sender: { kind: 'system', id: 'scheduler' },
  recipient: { kind: 'employee', id: 'eng-backend-01' },
  payload: {},
  evidence_refs: [],
  idempotency_key: 'task-assign-0001',
  created_at: new Date().toISOString(),
});

describe('envelope schema', () => {
  it('accepts a valid envelope', () => {
    expect(validateEnvelope(baseEnvelope())).toEqual({ ok: true, errors: [] });
  });
  it('rejects free-text recipients and unknown fields', () => {
    const bad = { ...baseEnvelope(), recipient: { kind: 'email', id: 'x@y' }, extra: 1 };
    expect(validateEnvelope(bad).ok).toBe(false);
  });
});

describe('capability token claims', () => {
  it('rejects wildcard roles and missing scope', () => {
    expect(validateTokenClaims({ sub: 'x', role: 'admin' }).ok).toBe(false);
  });
});

describe('task state machine', () => {
  it('never lets an AI move a task out of AWAITING_HUMAN', () => {
    for (const to of TASK_STATES) {
      if (to === 'CANCELLED' || to === 'ON_HOLD') continue;
      expect(allowedTransition('AWAITING_HUMAN', to, 'ai')).toBeUndefined();
    }
  });
  it('only lets humans retry FAILED tasks', () => {
    expect(allowedTransition('FAILED', 'READY', 'ai')).toBeUndefined();
    expect(allowedTransition('FAILED', 'READY', 'system')).toBeUndefined();
    expect(allowedTransition('FAILED', 'READY', 'human')).toBeDefined();
  });
  it('has no path from RUNNING straight to EXECUTING_EFFECTS', () => {
    for (const actor of ['ai', 'human', 'system'] as const) expect(allowedTransition('RUNNING', 'EXECUTING_EFFECTS', actor)).toBeUndefined();
  });
  it('blocks every transition out of terminal states', () => {
    expect(allowedTransition('COMPLETED', 'READY', 'human')).toBeUndefined();
    expect(allowedTransition('CANCELLED', 'ON_HOLD', 'human')).toBeUndefined();
  });
});

describe('hold release mapping', () => {
  it('restores the mapped pre-hold state', () => {
    expect(holdReleaseTarget('PAUSED', false)).toBe('PAUSED');
    expect(holdReleaseTarget('FAILED', true)).toBe('FAILED');
    expect(holdReleaseTarget('IN_VERIFICATION', false)).toBe('IN_REVIEW');
    expect(holdReleaseTarget('EXECUTING_EFFECTS', true)).toBe('EXECUTING_EFFECTS');
  });
  it('refuses to send a task that dispatched effects back to READY or IN_REVIEW', () => {
    expect(holdReleaseTarget('RUNNING', true)).toBeUndefined();
    expect(holdReleaseTarget('IN_VERIFICATION', true)).toBeUndefined();
  });
  it('never stores ON_HOLD as a pre-hold state', () => {
    expect(holdReleaseTarget('ON_HOLD', false)).toBeUndefined();
  });
});

describe('error catalogue', () => {
  it('contains the gateway re-check code', () => {
    expect(isErrorCode('GATE_RECHECK_FAILED')).toBe(true);
    expect(isErrorCode('MADE_UP')).toBe(false);
  });
});
