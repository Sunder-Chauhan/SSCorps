import { describe, expect, it } from 'vitest';
import { COMMANDS, usage } from './cli.ts';

describe('cli usage', () => {
  it('lists every command', () => {
    for (const command of Object.keys(COMMANDS)) expect(usage()).toContain(command);
  });
});
