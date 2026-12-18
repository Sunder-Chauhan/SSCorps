#!/usr/bin/env node
// SSCorps CLI entry point. Commands are implemented in Phase 9; Phase 5 ships the contract.
export const COMMANDS = {
  init: 'Create an SSCorps workspace in the current directory',
  install: 'Install dependencies and prepare the local database',
  start: 'Start the control plane, runtime roles and Command Center locally',
} as const;

export function usage(): string {
  return ['Usage: sscorps <command>', '', ...Object.entries(COMMANDS).map(([c, d]) => `  ${c.padEnd(8)} ${d}`)].join('\n');
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'))) {
  console.log(usage());
}
