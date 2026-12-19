// Policy Decision Point (ADR-ARC-008, behind PolicyAdapter; OPA/Cedar decision OQ-ARC-02 is open).
// Encodes the SSC-GOV-002 rows the MVP exercises. Default deny. AI principals never decide human gates.
import type { HumanPrincipal, HumanRole } from '@sscorps/adapters';
import { hasFreshStepUp } from '@sscorps/adapters';

export type Principal = HumanPrincipal | { kind: 'employee'; id: string; roleClass?: string } | { kind: 'system'; id: string };

export type Action =
  | 'directive.create' | 'plan.approve' | 'approval.human' | 'approval.clearance' | 'hold.place' | 'hold.release'
  | 'task.pause' | 'task.resume' | 'task.cancel' | 'task.retry' | 'effect.resolve' | 'effect.settle' | 'stop.activate'
  | 'stop.lift' | 'stop.lift.global' | 'read';

export interface Decision { allow: boolean; reason: string; needsStepUp?: boolean }

const OFFICE_ROLE: Record<string, HumanRole> = { CISO: 'ciso', CLO: 'clo', CQO: 'cqo' };

interface Rule { roles: HumanRole[]; stepUp?: boolean; employees?: boolean }
const RULES: Record<Action, Rule> = {
  read: { roles: ['human_ceo', 'human_admin', 'developer', 'ciso', 'clo', 'cqo'] },
  'directive.create': { roles: ['human_ceo', 'human_admin'] },
  'plan.approve': { roles: ['human_ceo', 'human_admin'], stepUp: true },
  'approval.human': { roles: ['human_ceo'], stepUp: true },
  'approval.clearance': { roles: ['ciso', 'clo', 'cqo'], stepUp: true },
  'hold.place': { roles: ['human_ceo', 'ciso', 'clo', 'cqo'] },
  'hold.release': { roles: ['human_ceo', 'ciso', 'clo', 'cqo'], stepUp: true },
  'task.pause': { roles: ['human_ceo', 'human_admin', 'ciso', 'clo', 'cqo'], employees: true },
  'task.resume': { roles: ['human_ceo', 'human_admin', 'ciso', 'clo', 'cqo'], employees: true },
  'task.cancel': { roles: ['human_ceo', 'human_admin'] },
  'task.retry': { roles: ['human_ceo', 'human_admin'] },
  'effect.resolve': { roles: ['human_ceo', 'human_admin'], stepUp: true },
  // Settling applies results already recorded in the ledger and moves tasks on; it starts no new external
  // effect, so no step-up, but it is an operator action, not a read (VER-P8-CQO-010).
  'effect.settle': { roles: ['human_ceo', 'human_admin'] },
  'stop.activate': { roles: ['human_ceo', 'human_admin', 'developer', 'ciso', 'clo', 'cqo'] },
  'stop.lift': { roles: ['human_ceo', 'human_admin'], stepUp: true },
  // Lifting a global emergency stop is human_ceo only (SSC-ARC-001 §17.3).
  'stop.lift.global': { roles: ['human_ceo'], stepUp: true },
};

export function decide(principal: Principal, action: Action, ctx: { office?: string; now?: Date } = {}): Decision {
  const rule = RULES[action];
  if (principal.kind === 'employee') {
    // Only executive-class AI employees may pause/resume; the state machine additionally blocks
    // AI resume of a human or emergency-stop pause (B5-06).
    if (rule.employees && principal.roleClass === 'executive') return { allow: true, reason: 'executive within scope' };
    return { allow: false, reason: `AI principals may not ${action}` };
  }
  if (principal.kind === 'system') return { allow: false, reason: 'system principals act only through engine transitions' };
  let roles = rule.roles;
  if (action === 'approval.clearance' || action === 'hold.release' || action === 'hold.place') {
    // CISO, CLO and CQO hold independent vetoes (SSC-GOV-002): only the office itself places, clears
    // or releases its own gate. The Human CEO places and releases HUMAN_CEO holds (VER-P6-011).
    const officeRole = ctx.office ? OFFICE_ROLE[ctx.office] : undefined;
    roles = officeRole ? [officeRole] : ['human_ceo'];
  }
  if (!principal.roles.some((r) => roles.includes(r))) return { allow: false, reason: `requires one of ${roles.join(', ')}` };
  if (rule.stepUp && !hasFreshStepUp(principal, ctx.now)) return { allow: false, reason: 'fresh step-up authentication required', needsStepUp: true };
  return { allow: true, reason: 'role permitted' };
}
