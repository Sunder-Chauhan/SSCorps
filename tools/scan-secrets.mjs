// Secret scan (CISO control; complements .gitignore).
//   node tools/scan-secrets.mjs            scan tracked + untracked, non-ignored files
//   node tools/scan-secrets.mjs --history  also scan every line ever added in git history
// Every occurrence on a line is checked. Only documented local development passwords are allowlisted,
// and only as the password part of a URL credential.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const PATTERNS = [
  ['private key', /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP |ENCRYPTED )?PRIVATE KEY-----/g],
  ['AWS access key', /\b(?:AKIA|ASIA|ABIA|ACCA)[0-9A-Z]{16}\b/g],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{30,}\b/g],
  ['GitHub fine-grained token', /\bgithub_pat_[A-Za-z0-9_]{40,}\b/g],
  ['Anthropic key', /\bsk-ant-[A-Za-z0-9_-]{20,}/g],
  ['OpenAI-style key', /\bsk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{32,}/g],
  ['Slack token', /\bxox[abeoprs]-[A-Za-z0-9-]{10,}/g],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/g],
  ['Stripe key', /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g],
  ['JWT', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g],
  ['URL credential', /\b[a-z][a-z0-9+.-]*:\/\/[^\s:@/]+:([^\s@/]+)@/gi],
];
const ALLOWED_URL_PASSWORDS = new Set(['local-dev-only', 'local-dev-control', 'local-dev-runtime', 'local-dev-gateway', 'local-dev-verifier']);
const SKIP = [/^pnpm-lock\.yaml$/, /^runtime\/uv\.lock$/, /\.(png|jpg|jpeg|gif|ico|woff2?)$/i, /^tools\/scan-secrets\.(mjs|test\.ts)$/];

export function findSecrets(line) {
  const hits = [];
  for (const [name, re] of PATTERNS) {
    for (const m of line.matchAll(re)) {
      if (name === 'URL credential' && ALLOWED_URL_PASSWORDS.has(m[1] ?? '')) continue;
      hits.push(name);
    }
  }
  return hits;
}

function scanText(label, text, hits) {
  text.split('\n').forEach((line, i) => {
    for (const name of findSecrets(line)) hits.push(`${label}:${i + 1} ${name}`);
  });
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/').replace(/^\//, '')}`) {
  const hits = [];
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
    .split('\n').filter((f) => f && !SKIP.some((re) => re.test(f)));
  for (const file of files) {
    let text;
    try { text = readFileSync(file, 'utf8'); } catch { continue; }
    scanText(file, text, hits);
  }
  let scope = `${files.length} files`;
  if (process.argv.includes('--history')) {
    const log = execFileSync('git', ['log', '-p', '--all', '--no-color', '--unified=0', '--format=commit %H'], { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });
    let commit = '?';
    let file = '?';
    let n = 0;
    for (const line of log.split('\n')) {
      if (line.startsWith('commit ')) commit = line.slice(7, 19);
      else if (line.startsWith('+++ b/')) file = line.slice(6);
      else if (line.startsWith('+') && !line.startsWith('+++') && !SKIP.some((re) => re.test(file))) {
        n++;
        for (const name of findSecrets(line.slice(1))) hits.push(`history ${commit} ${file} ${name}`);
      }
    }
    scope += ` and ${n} added lines in git history`;
  }
  if (hits.length) {
    console.error(`Secret scan FAILED (${hits.length}):\n  ${hits.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`Secret scan passed: ${scope}.`);
}
