// Secret scan over tracked and staged files (CISO control; complements .gitignore).
// Fails on high-confidence credential patterns. Local development defaults that are
// documented as non-secret are allowlisted by exact value.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const PATTERNS = [
  ['private key', /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/],
  ['AWS access key', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{36,}\b/],
  ['Anthropic key', /\bsk-ant-[A-Za-z0-9_-]{20,}/],
  ['OpenAI key', /\bsk-(?:proj-)?[A-Za-z0-9]{32,}\b/],
  ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['JWT', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  ['URL credential', /\b[a-z][a-z0-9+.-]*:\/\/[^\s:@/]+:([^\s@/]{6,})@/i],
];
// Documented local-only development passwords (see .env.example, deploy/compose.yaml).
const ALLOWED_URL_PASSWORDS = new Set(['local-dev-only', 'local-dev-control', 'local-dev-runtime', 'local-dev-gateway', 'local-dev-verifier']);
const SKIP = [/^pnpm-lock\.yaml$/, /^runtime\/uv\.lock$/, /\.(png|jpg|jpeg|gif|ico|woff2?)$/i];

const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
  .split('\n').filter((f) => f && !SKIP.some((re) => re.test(f)));
const hits = [];
for (const file of files) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch { continue; }
  text.split('\n').forEach((line, i) => {
    for (const [name, re] of PATTERNS) {
      const m = re.exec(line);
      if (!m) continue;
      if (name === 'URL credential' && ALLOWED_URL_PASSWORDS.has(m[1] ?? '')) continue;
      hits.push(`${file}:${i + 1} ${name}`);
    }
  });
}
if (hits.length) {
  console.error(`Secret scan FAILED (${hits.length}):\n  ${hits.join('\n  ')}`);
  process.exit(1);
}
console.log(`Secret scan passed: ${files.length} files.`);
