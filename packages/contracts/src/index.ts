// Shared wire contracts (ADR-ARC-014): the JSON Schema / JSON data files in ../schemas are the single
// source. Types are generated from them (generated.ts, by tools/gen-contracts.mjs); TypeScript validates
// with ajv and Python with jsonschema against the same files.
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormatsModule from 'ajv-formats';
import envelopeSchema from '../schemas/envelope.schema.json' with { type: 'json' };
import tokenSchema from '../schemas/capability-token.schema.json' with { type: 'json' };
import stateMachine from '../schemas/task-state-machine.json' with { type: 'json' };
import errorCatalogue from '../schemas/error-codes.json' with { type: 'json' };
import type { CapabilityToken, Envelope } from './generated.ts';

export type { CapabilityToken, Envelope } from './generated.ts';
export type TaskState = (typeof stateMachine.states)[number];
export type Actor = 'system' | 'human' | 'ai';
export type PrincipalKind = 'human' | 'employee' | 'system';
export type ErrorCode = keyof typeof errorCatalogue.codes;

export interface Transition { from: string; to: string; actor: 'system' | 'human' | 'any'; guard?: string }
export interface TransitionContext {
  /** Who placed the current pause (task.paused_by_kind); 'system' means an emergency stop. */
  pausedByKind?: PrincipalKind;
}

const addFormats = addFormatsModule as unknown as (ajv: Ajv2020) => Ajv2020;
const ajv = addFormats(new Ajv2020({ allErrors: true, strict: true }));
const envelopeValidator = ajv.compile(envelopeSchema);
const tokenValidator = ajv.compile(tokenSchema);

/** Capability tokens live at most 15 minutes (ADR-ARC-007, SSC-ARC-003 §4.1). */
export const MAX_TOKEN_TTL_SECONDS = 900;

export interface ValidationResult { ok: boolean; errors: string[] }

function result(valid: boolean, errors: typeof envelopeValidator.errors, extra: string[] = []): ValidationResult {
  const messages = [...(errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message ?? 'invalid'}`), ...extra];
  return { ok: valid && extra.length === 0, errors: messages };
}

export function validateEnvelope(message: unknown): message is Envelope {
  return envelopeValidator(message);
}

export function checkEnvelope(message: unknown): ValidationResult {
  return result(envelopeValidator(message), envelopeValidator.errors);
}

export function checkTokenClaims(claims: unknown): ValidationResult {
  const valid = tokenValidator(claims);
  const extra: string[] = [];
  if (valid) {
    const c = claims as unknown as CapabilityToken;
    const ttl = c.exp - c.iat;
    if (ttl <= 0 || ttl > MAX_TOKEN_TTL_SECONDS) extra.push(`/exp must be within ${MAX_TOKEN_TTL_SECONDS}s after iat`);
  }
  return result(valid, tokenValidator.errors, extra);
}

export const TASK_STATES: readonly TaskState[] = stateMachine.states;
export const TERMINAL_STATES: ReadonlySet<string> = new Set(stateMachine.terminal);
const transitions = stateMachine.transitions as Transition[];
const humanOnlyResume = new Set<string>(stateMachine.rules.resumeRequiresHumanWhenPausedBy);

export function isTaskState(value: string): value is TaskState {
  return (TASK_STATES as readonly string[]).includes(value);
}

/**
 * Whether `actor` may move a task from `from` to `to` (SSC-ARC-001 §11.2). Domain guards are checked by
 * the caller; authority rules that the contract can decide (human-only resume, B5-06) are decided here.
 */
export function allowedTransition(from: TaskState, to: TaskState, actor: Actor, ctx: TransitionContext = {}): Transition | undefined {
  if (TERMINAL_STATES.has(from)) return undefined;
  if (to === 'ON_HOLD' && from !== 'ON_HOLD') return { from, to, actor: 'any', guard: 'hold_placed' };
  if (to === 'CANCELLED') return { from, to, actor: 'any', guard: 'cancel_authorized' };
  if (from === 'PAUSED' && to === 'READY') {
    // A pause by a human or an emergency stop is lifted only by a human; unknown origin fails closed.
    const kind = ctx.pausedByKind;
    if ((kind === undefined || humanOnlyResume.has(kind)) && actor !== 'human') return undefined;
  }
  return transitions.find((t) => t.from === from && t.to === to && (t.actor === 'any' || t.actor === actor));
}

/**
 * Target state when the last active hold on a task is released (SSC-ARC-001 §11.2). Only a human may
 * release a hold; returns undefined when the release must be refused.
 */
export function holdReleaseTarget(preHoldState: TaskState, anyEffectDispatched: boolean, actor: Actor): TaskState | undefined {
  if (actor !== stateMachine.rules.holdReleaseActor) return undefined;
  const mapping = stateMachine.holdReleaseMapping as Partial<Record<TaskState, TaskState>>;
  const target = mapping[preHoldState];
  if (!target) return undefined;
  if (anyEffectDispatched && (stateMachine.rules.noReturnAfterDispatch as string[]).includes(target)) return undefined;
  return target;
}

export function canonicalErrorCode(code: string): ErrorCode | undefined {
  const aliased = (errorCatalogue.aliases as Record<string, string>)[code] ?? code;
  return Object.hasOwn(errorCatalogue.codes, aliased) ? (aliased as ErrorCode) : undefined;
}

export function errorRetryPolicy(code: ErrorCode): 'gateway' | 'step' | 'none' {
  return errorCatalogue.codes[code] as 'gateway' | 'step' | 'none';
}

export { canonicalJson, issueWorkloadCredential, sha256Digest, signToken, verifyTokenSignature, type WorkloadClaims } from './canonical.ts';
