#!/usr/bin/env node
// SSCorps CLI (Phase 9). Runs from an SSCorps source checkout against a local database.
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { HumanRole } from '@sscorps/adapters';

const COMMANDS = {
  init: 'Create .env and the encrypted secret store with fresh keys and ids (never overwrites values you set)',
  install: 'Install dependencies, start the local database, migrate, create this workspace',
  start: 'Start the control plane, gateway, AI workers, verifiers and the Command Center',
  onboard: 'Add a project from a manifest: sscorps onboard <manifest.json>',
  session: 'Print a local human session: sscorps session <role> [--step-up]',
  doctor: 'Check node, pnpm, uv and docker',
  secrets: 'List secret names, or store one from stdin: sscorps secrets list | sscorps secrets set <NAME>',
  exec: 'Run a command with the secret store opened: sscorps exec -- pnpm run check',
  backup: 'Write an encrypted, verified database backup to .sscorps/backups',
  restore: 'Restore a backup: sscorps restore <file> --yes [--into <database>] (without --into it replaces the live database)',
  stop: 'Stop the processes a previous `sscorps start` left running (for example after a crash)',
  audit: 'Verify the tamper-evident audit chain and print its head: sscorps audit verify',
} as const;
const ROLES: readonly HumanRole[] = ['human_ceo', 'human_admin', 'developer', 'ciso', 'clo', 'cqo'];

export function usage(): string {
  return ['Usage: sscorps <command>', '', ...Object.entries(COMMANDS).map(([c, d]) => `  ${c.padEnd(8)} ${d}`)].join('\n');
}

async function main(argv: string[]): Promise<number> {
  const root = process.cwd();
  const cmd = await import('./commands.ts');
  switch (argv[0]) {
    case 'init': {
      const added = cmd.init(root);
      console.log(added.length ? `Wrote .env; generated ${added.join(', ')}.` : '.env already complete; nothing changed.');
      console.log('Next: sscorps install');
      return 0;
    }
    case 'doctor': {
      const checks = cmd.doctor();
      for (const c of checks) console.log(`${c.ok ? 'ok  ' : 'MISSING'} ${c.name}: ${c.detail}`);
      return checks.every((c) => c.ok) ? 0 : 1;
    }
    case 'install':
      await cmd.install(root);
      console.log('Installed. Next: sscorps start');
      return 0;
    case 'onboard': {
      if (!argv[1]) { console.error('usage: sscorps onboard <manifest.json>'); return 2; }
      console.log(`Project created: ${await cmd.onboard(root, argv[1])}. Restart \`sscorps start\` so workers serve it.`);
      return 0;
    }
    case 'session': {
      const role = argv[1] as HumanRole;
      if (!ROLES.includes(role)) { console.error(`role must be one of ${ROLES.join(', ')}`); return 2; }
      console.log(cmd.session(root, role, argv.includes('--step-up')));
      return 0;
    }
    case 'start': {
      const stop = await cmd.start(root, { ui: !argv.includes('--no-ui'), onFatal: (code) => process.exit(code) });
      const end = () => { stop(); process.exit(0); };
      process.on('SIGINT', end);
      process.on('SIGTERM', end);
      console.log('SSCorps is starting. Command Center: http://127.0.0.1:5173  (Ctrl+C stops everything)');
      return new Promise<number>(() => undefined);
    }
    case 'backup': {
      const b = await cmd.backup(root);
      console.log(`Backup written and checked (${b.entries} entries, ${b.bytes} bytes, encrypted): ${b.file}`);
      if (!b.chainOk) {
        console.error(`WARNING: the audit chain does not verify (head ${b.auditHead}). Do not anchor this head; run sscorps audit verify.`);
        return 1;
      }
      console.log(`Audit chain head at backup time: ${b.auditHead}. Keep the store key safe: without it the backup cannot be read.`);
      return 0;
    }
    case 'restore': {
      const file = argv[1];
      if (!file || file.startsWith('--')) { console.error('usage: sscorps restore <file> --yes [--into <database>]'); return 2; }
      const into = argv.includes('--into') ? argv[argv.indexOf('--into') + 1] : undefined;
      // "--into" with no name must not fall back to the live database.
      if (argv.includes('--into') && (!into || into.startsWith('--'))) { console.error('restore: --into needs a database name'); return 2; }
      const r = cmd.restore(root, file, { yes: argv.includes('--yes'), ...(into ? { into } : {}) });
      console.log(`Restored into database ${r.database}.`);
      return 0;
    }
    case 'stop': {
      console.log(`Stopped ${cmd.stopRecorded(root)} recorded process(es).`);
      return 0;
    }
    case 'secrets': {
      if (argv[1] === 'list') { for (const n of cmd.listSecrets(root)) console.log(n); return 0; }
      if (argv[1] === 'set' && argv[2]) {
        const chunks: Buffer[] = [];
        for await (const c of process.stdin) chunks.push(c as Buffer);
        cmd.setSecret(root, argv[2], Buffer.concat(chunks).toString('utf8').trim());
        console.log(`Stored ${argv[2]} in the encrypted secret store.`);
        return 0;
      }
      console.error('usage: sscorps secrets list | sscorps secrets set <NAME>  (value on stdin)');
      return 2;
    }
    case 'audit': {
      if (argv[1] !== 'verify') { console.error('usage: sscorps audit verify'); return 2; }
      const r = await cmd.auditVerify(root);
      console.log(r.ok ? `Audit chain intact. Head: seq ${r.headSeq} ${r.headHash}` : `AUDIT CHAIN BROKEN at seq ${r.brokenSeq}`);
      if (r.ok) console.log('Record this head outside the database; the next head must extend it.');
      return r.ok ? 0 : 1;
    }
    case 'exec': {
      const i = argv.indexOf('--');
      return cmd.execWithSecrets(root, argv.slice(i >= 0 ? i + 1 : 1));
    }
    default:
      console.log(usage());
      return argv[0] ? 2 : 0;
  }
}

// Run when executed directly, including through an npm bin link (which may be a symlink or shim).
if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e: unknown) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  });
}
