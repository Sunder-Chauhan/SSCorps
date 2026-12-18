// Shared wire contracts (ADR-ARC-014): JSON Schema / JSON data files are the single source;
// TypeScript validates at runtime with ajv, Python with jsonschema, against the same files.
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormatsModule from 'ajv-formats';
import envelopeSchema from '../schemas/envelope.schema.json' with { type: 'json' };
import tokenSchema from '../schemas/capability-token.schema.json' with { type: 'json' };
import stateMachine from '../schemas/task-state-machine.json' with { type: 'json' };
import errorCatalogue from '../schemas/error-codes.json' with { type: 'json' };

export type TaskState = (typeof stateMachine.states)[number];
export type Actor = 'system' | 'human' | 'ai';
export type ErrorCode = keyof typeof errorCatalogue.codes;

export interface Transition { from: string; to: string; actor: 'system' | 'human' | 'any'; guard?: string }

const addFormats = addFormatsModule as unknown as (ajv: Ajv2020) => Ajv2020;
const ajv = addFormats(new Ajv2020({ allErrors: true, strict: true }));
const envelopeValidator = ajv.compile(envelopeSchema);
const tokenValidator = ajv.compile(tokenSchema);

export interface ValidationResult { ok: boolean; errors: string[] }

function result(valid: boolean, errors: typeof envelopeValidator.errors): ValidationResult {
  return { ok: valid, errors: (errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message ?? 'invalid'}`) };
}

export function validateEnvelope(message: unknown): ValidationResult {
  return result(envelopeValidator(message), envelopeValidator.errors);
}

export function validateTokenClaims(claims: unknown): ValidationResult {
  return result(tokenValidator(claims), tokenValidator.errors);
}

export const TASK_STATES: readonly TaskState[] = stateMachine.states;
export const TERMINAL_STATES: ReadonlySet<string> = new Set(stateMachine.terminal);
const transitions = stateMachine.transitions as Transition[];

export function isTaskState(value: string): value is TaskState {
  return (TASK_STATES as readonly string[]).includes(value);
}

/** Whether `actor` may move a task from `from` to `to` (SSC-ARC-001 §11.2). Guards are checked by the caller. */
export function allowedTransition(from: TaskState, to: TaskState, actor: Actor): Transition | undefined {
  if (TERMINAL_STATES.has(from)) return undefined;
  // Holds and cancellation apply from any non-terminal state; only humans release holds.
  if (to === 'ON_HOLD' && from !== 'ON_HOLD') return { from, to, actor: 'any', guard: 'hold_placed' };
  if (to === 'CANCELLED') return { from, to, actor: 'any', guard: 'cancel_authorized' };
  return transitions.find((t) => t.from === from && t.to === to && (t.actor === 'any' || t.actor === actor));
}

/**
 * Target state when the last active hold on a task is released (SSC-ARC-001 §11.2 hold rules).
 * Returns undefined when the release must be refused.
 */
export function holdReleaseTarget(preHoldState: TaskState, anyEffectDispatched: boolean): TaskState | undefined {
  const mapping = stateMachine.holdReleaseMapping as Partial<Record<TaskState, TaskState>>;
  const target = mapping[preHoldState];
  if (!target) return undefined;
  if (anyEffectDispatched && (stateMachine.rules.noReturnAfterDispatch as string[]).includes(target)) return undefined;
  return target;
}

export function errorRetryPolicy(code: ErrorCode): 'gateway' | 'step' | 'none' {
  return errorCatalogue.codes[code] as 'gateway' | 'step' | 'none';
}

export function isErrorCode(code: string): code is ErrorCode {
  return Object.hasOwn(errorCatalogue.codes, code);
}
