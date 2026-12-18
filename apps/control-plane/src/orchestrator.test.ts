// The AI CEO's plan is untrusted model output: it is validated before anything is stored.
import { describe, expect, it } from 'vitest';
import { parsePlan } from './orchestrator.ts';

const DEPTS = new Set(['engineering', 'marketing']);
const task = (over: Record<string, unknown> = {}) => ({ title: 'T', department_id: 'engineering', steps: ['s'], ...over });

describe('parsePlan', () => {
  it('accepts a valid plan and forces Tier 4 for external publish/send effects', () => {
    const plan = parsePlan(JSON.stringify({ tasks: [task(), task({ depends_on: [0], effects: [{ type: 'content.publish', target: 'x', payload: {} }] })] }), DEPTS);
    expect(plan.map((t) => t.requires_tier4)).toEqual([false, true]);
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
    expect(() => parsePlan(output, DEPTS)).toThrow(/SCHEMA_VIOLATION/);
  });
});
