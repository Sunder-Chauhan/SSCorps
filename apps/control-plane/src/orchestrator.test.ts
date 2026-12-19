// The AI CEO's plan is untrusted model output: it is validated before anything is stored.
import { describe, expect, it } from 'vitest';
import { parsePlan } from './orchestrator.ts';

const DEPTS = new Set(['engineering', 'marketing']);
const TIER = (type: string) => ({ 'repo.commit': 3 } as Record<string, number>)[type] ?? 4;
const task = (over: Record<string, unknown> = {}) => ({ title: 'T', department_id: 'engineering', steps: ['s'], ...over });

describe('parsePlan', () => {
  it('takes the tier from the registry and treats unregistered effect types as Tier 4', () => {
    const fx = (type: string) => task({ effects: [{ type, target: 'x', payload: {} }] });
    const plan = parsePlan(JSON.stringify({ tasks: [task(), fx('repo.commit'), fx('content.publish'), fx('bank.transfer'), fx('dns.update')] }), DEPTS, TIER);
    expect(plan.map((t) => t.requires_tier4)).toEqual([false, false, true, true, true]);
  });
  it.each([
    ['not JSON', 'nope'],
    ['no tasks', '{"tasks":[]}'],
    ['unknown department', JSON.stringify({ tasks: [task({ department_id: 'finance' })] })],
    ['forward dependency', JSON.stringify({ tasks: [task({ depends_on: [1] }), task()] })],
    ['invented office', JSON.stringify({ tasks: [task({ required_offices: ['CFO'] })] })],
    ['too many steps', JSON.stringify({ tasks: [task({ steps: Array(9).fill('s') })] })],
    ['too many tasks', JSON.stringify({ tasks: Array(13).fill(task()) })],
  ])('rejects %s', (_name, output) => {
    expect(() => parsePlan(output, DEPTS, TIER)).toThrow(/SCHEMA_VIOLATION/);
  });
});
