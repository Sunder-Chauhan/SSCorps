import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  allowedTransition, canonicalErrorCode, checkEnvelope, checkTokenClaims, holdReleaseTarget, TASK_STATES,
  validateEnvelope, type Actor, type PrincipalKind,
} from './index.ts';

const baseEnvelope = () => ({
  message_id: randomUUID(),
  message_type: 'TaskAssigned',
  schema_version: '1.0.0',
  tenant_id: randomUUID(),
  project_id: randomUUID(),
  correlation_id: randomUUID(),
  sender: { kind: 'system', id: 'scheduler' },
  recipient: { kind: 'employee', id: 'eng-backend-01' },
  payload: {},
  evidence_refs: [],
  idempotency_key: 'task-assign-0001',
  created_at: new Date().toISOString(),
});

const baseToken = () => {
  const iat = Math.floor(Date.now() / 1000);
  return {
    token_id: randomUUID(), iss: 'control-plane', aud: ['model-gateway'], sub: 'eng-maker-01', spec_version: 1,
    task_id: randomUUID(), attempt_id: randomUUID(), tenant_id: randomUUID(), project_ids: [randomUUID()], purposes: ["step"],
    department_id: 'engineering', ai_tier: 1, allowed_tools: [], allowed_model_classes: ['standard'],
    budget_reservation_id: randomUUID(), data_classification_ceiling: 'internal', residency_policy: 'any', iat, exp: iat + 900,
  };
};

describe('envelope schema', () => {
  it('accepts a valid envelope', () => {
    expect(checkEnvelope(baseEnvelope())).toEqual({ ok: true, errors: [] });
    expect(validateEnvelope(baseEnvelope())).toBe(true);
  });
  it('rejects free-text recipients and unknown fields', () => {
    expect(checkEnvelope({ ...baseEnvelope(), recipient: { kind: 'email', id: 'x@y' }, extra: 1 }).ok).toBe(false);
  });
  it('requires tenant and project for project work, not for a global emergency stop', () => {
    const { tenant_id: _t, project_id: _p, ...noScope } = baseEnvelope();
    expect(checkEnvelope(noScope).ok).toBe(false);
    expect(checkEnvelope({ ...noScope, message_type: 'EmergencyStopActivated' }).ok).toBe(true);
  });
});

describe('capability token claims (SSC-ARC-003 §4.1)', () => {
  it('accepts a 15-minute token', () => expect(checkTokenClaims(baseToken()).ok).toBe(true));
  it('rejects a lifetime over 15 minutes or non-positive', () => {
    const t = baseToken();
    expect(checkTokenClaims({ ...t, exp: t.iat + 901 }).ok).toBe(false);
    expect(checkTokenClaims({ ...t, exp: t.iat }).ok).toBe(false);
  });
  it('rejects unknown audiences and missing scope', () => {
    expect(checkTokenClaims({ ...baseToken(), aud: ['anything'] }).ok).toBe(false);
    const { project_ids: _p, ...noProjects } = baseToken();
    expect(checkTokenClaims(noProjects).ok).toBe(false);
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
  it('B5-06: an AI cannot resume a human or emergency-stop pause; unknown origin fails closed', () => {
    expect(allowedTransition('PAUSED', 'READY', 'ai', { pausedByKind: 'human' })).toBeUndefined();
    expect(allowedTransition('PAUSED', 'READY', 'ai', { pausedByKind: 'system' })).toBeUndefined();
    expect(allowedTransition('PAUSED', 'READY', 'ai')).toBeUndefined();
    expect(allowedTransition('PAUSED', 'READY', 'ai', { pausedByKind: 'employee' })).toBeDefined();
    expect(allowedTransition('PAUSED', 'READY', 'human', { pausedByKind: 'human' })).toBeDefined();
  });
  it('B5-14: a human may fail a RECONCILING task; nobody else may', () => {
    expect(allowedTransition('RECONCILING', 'FAILED', 'human')).toBeDefined();
    expect(allowedTransition('RECONCILING', 'FAILED', 'system')).toBeUndefined();
  });
});

describe('hold release (B5-08, B5-16)', () => {
  it('maps every non-terminal pre-hold state to exactly one target', () => {
    for (const s of TASK_STATES) {
      if (s === 'ON_HOLD' || s === 'COMPLETED' || s === 'CANCELLED') continue;
      expect(holdReleaseTarget(s, false, 'human'), s).toBeDefined();
    }
  });
  it('restores the mapped pre-hold state', () => {
    expect(holdReleaseTarget('PLANNED', false, 'human')).toBe('PLANNED');
    expect(holdReleaseTarget('PAUSED', false, 'human')).toBe('PAUSED');
    expect(holdReleaseTarget('IN_VERIFICATION', false, 'human')).toBe('IN_REVIEW');
    expect(holdReleaseTarget('EXECUTING_EFFECTS', true, 'human')).toBe('EXECUTING_EFFECTS');
  });
  it('refuses non-human releases', () => {
    expect(holdReleaseTarget('READY', false, 'ai')).toBeUndefined();
    expect(holdReleaseTarget('READY', false, 'system')).toBeUndefined();
  });
  it('never sends a task that dispatched effects back to READY or IN_REVIEW', () => {
    expect(holdReleaseTarget('RUNNING', true, 'human')).toBeUndefined();
    expect(holdReleaseTarget('IN_VERIFICATION', true, 'human')).toBeUndefined();
    expect(holdReleaseTarget('ON_HOLD', false, 'human')).toBeUndefined();
  });
});

describe('error catalogue', () => {
  it('resolves canonical codes and aliases', () => {
    expect(canonicalErrorCode('GATE_RECHECK_FAILED')).toBe('GATE_RECHECK_FAILED');
    expect(canonicalErrorCode('REQUIRE_APPROVAL')).toBe('APPROVAL_REQUIRED');
    expect(canonicalErrorCode('INDEPENDENCE_VIOLATION')).toBe('SEPARATION_VIOLATION');
    expect(canonicalErrorCode('MADE_UP')).toBeUndefined();
  });
});

describe('TypeScript / Python parity', () => {
  it('both implementations decide every transition and release identically', () => {
    const actors: Actor[] = ['system', 'human', 'ai'];
    const paused: (PrincipalKind | undefined)[] = [undefined, 'human', 'employee', 'system'];
    const ts: string[] = [];
    for (const from of TASK_STATES) for (const to of TASK_STATES) for (const a of actors) for (const p of paused) {
      ts.push(`${from}>${to}:${a}:${p ?? '-'}=${allowedTransition(from, to, a, p ? { pausedByKind: p } : {}) ? 1 : 0}`);
    }
    for (const s of TASK_STATES) for (const d of [false, true]) for (const a of actors) ts.push(`H:${s}:${d}:${a}=${holdReleaseTarget(s, d, a) ?? '-'}`);
    const py = `
import json
from sscorps_runtime.contracts import allowed_transition, hold_release_target, state_machine
S=state_machine()["states"]; A=["system","human","ai"]; P=[None,"human","employee","system"]; out=[]
for f in S:
  for t in S:
    for a in A:
      for p in P: out.append(f"{f}>{t}:{a}:{p or '-'}={1 if allowed_transition(f,t,a,p) else 0}")
for s in S:
  for d in (False, True):
    for a in A: out.append(f"H:{s}:{str(d).lower()}:{a}={hold_release_target(s,d,a) or '-'}")
print(json.dumps(out))`;
    const out = execFileSync('uv', ['run', '--project', 'runtime', 'python', '-c', py], { encoding: 'utf8' });
    expect(JSON.parse(out)).toEqual(ts);
  });
});
