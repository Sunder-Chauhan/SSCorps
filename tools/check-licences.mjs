// Licence gate (CLO policy, SSC-RES-001 verdict rules): every installed npm and Python package must
// carry an allowlisted licence. Copyleft (GPL/AGPL/LGPL/SSPL), source-available (BUSL) or unknown
// licences fail the build until CLO records an exception in architecture/DEPENDENCY-REGISTER.md.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const ALLOW = new Set([
  'MIT', 'MIT-0', 'ISC', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'BlueOak-1.0.0',
  'CC0-1.0', 'CC-BY-4.0', 'Python-2.0', 'Unlicense', 'PSF-2.0', 'Zlib',
]);
// Exceptions: package-name prefix -> the exact licence it is excepted for. An exception never widens to
// another licence. Status per architecture/DEPENDENCY-REGISTER.md §3 (PENDING_CLO or ACCEPTED_CLO): while any exception is
// pending, the gate reports CONDITIONAL, never PASS — a maker cannot clear a CLO decision.
const EXCEPTIONS = [
  { prefix: 'lightningcss', licence: 'MPL-2.0', status: 'ACCEPTED_CLO', reason: 'CLO 2026-12-19 (SSC-VAL-P9-002 D5); build-only via vite (all platform binaries); unmodified' },
  { prefix: 'pathspec', licence: 'MPL-2.0', status: 'PENDING_CLO', reason: 'VER-P8-CLO-003: build-time only (hatchling dependency), not shipped, unmodified; no CLO decision yet' },
  { prefix: 'postcss-values-parser', licence: 'MPL-2.0', status: 'ACCEPTED_CLO', reason: 'CLO 2026-12-19 (SSC-VAL-P9-002 D5); dev-only via madge; unmodified' },
];
const exceptionFor = (name, licence) => EXCEPTIONS.find((e) => (name === e.prefix || name.startsWith(e.prefix + '-'))
  && (licence === e.licence || normalise(licence).join(' AND ') === e.licence));
const usedExceptions = new Set();
// First-party packages are not third-party dependencies.
const FIRST_PARTY = new Set(['sscorps-runtime']);

function normalise(raw) {
  if (!raw) return [];
  const text = String(raw)
    .replace(/BSD 3-Clause License/i, 'BSD-3-Clause')
    .replace(/^BSD License$/i, 'BSD-3-Clause')
    .replace(/(^| AND )MIT License(?= AND |$)/gi, '$1MIT')
    .replace(/(^| AND )Apache Software License(?= AND |$)/gi, '$1Apache-2.0')
    .replace(/^Apache License 2\.0$/i, 'Apache-2.0')
    .replace(/^Mozilla Public License 2\.0 \(MPL 2\.0\)$/i, 'MPL-2.0');
  // "(MIT OR Apache-2.0)" passes if any alternative is allowed; "A AND B" needs all.
  const cleaned = text.replace(/[()]/g, '');
  if (/ OR /i.test(cleaned)) return [cleaned.split(/ OR /i).map((s) => s.trim()).find((s) => ALLOW.has(s)) ?? cleaned];
  return cleaned.split(/ AND /i).map((s) => s.trim());
}

const failures = [];
let count = 0;

// npm (all workspaces, prod + dev)
const npm = JSON.parse(execFileSync('pnpm', ['licenses', 'list', '--json'], { encoding: 'utf8', shell: process.platform === 'win32' }));
for (const [licence, pkgs] of Object.entries(npm)) {
  for (const pkg of pkgs) {
    count++;
    const ex = exceptionFor(pkg.name, licence);
    if (ex) { usedExceptions.add(`${pkg.name} (${ex.licence}, ${ex.status})`); continue; }
    if (!normalise(licence).every((l) => ALLOW.has(l))) failures.push(`npm ${pkg.name}@${pkg.versions?.join(',') ?? '?'}: ${licence}`);
  }
}

// Python (runtime environment managed by uv)
const py = `
import json, importlib.metadata as m
out=[]
for d in m.distributions():
    md=d.metadata
    lic=md.get('License-Expression') or ''
    if not lic:
        cls=[c.split('::')[-1].strip() for c in (md.get_all('Classifier') or []) if c.startswith('License ::')]
        lic=' AND '.join(cls) if cls else (md.get('License') or '')
    out.append({'name':md['Name'],'version':md['Version'],'license':lic.split('\\n')[0][:80]})
print(json.dumps(out))`;
const checkPython = (pkgs, label) => {
  for (const pkg of pkgs) {
    if (FIRST_PARTY.has(pkg.name)) continue;
    count++;
    const ex = exceptionFor(pkg.name, pkg.license);
    if (ex) { usedExceptions.add(`${pkg.name} (${ex.licence}, ${ex.status})`); continue; }
    if (!normalise(pkg.license).every((l) => ALLOW.has(l))) failures.push(`${label} ${pkg.name}==${pkg.version}: ${pkg.license || 'UNKNOWN'}`);
  }
};
checkPython(JSON.parse(execFileSync('uv', ['run', '--project', 'runtime', 'python', '-c', py], { encoding: 'utf8' })), 'python');

// Python build backend (VER-P8-CLO-003): resolve [build-system].requires in an isolated environment and check
// that tree too; it runs on every build even though it is not shipped.
const pyproject = readFileSync('runtime/pyproject.toml', 'utf8');
const buildRequires = [...(/\[build-system\][^[]*?requires\s*=\s*\[([^\]]*)\]/.exec(pyproject)?.[1] ?? '').matchAll(/"([^"]+)"/g)].map((m) => m[1]);
if (!buildRequires.length) failures.push('python build-system: no requires found in runtime/pyproject.toml');
const withArgs = buildRequires.flatMap((r) => ['--with', r]);
checkPython(JSON.parse(execFileSync('uv', ['run', '--isolated', '--no-project', ...withArgs, 'python', '-c', py], { encoding: 'utf8' }))
  .filter((p) => !['pip', 'setuptools', 'wheel'].includes(p.name) || buildRequires.some((r) => r.startsWith(p.name))), 'python-build');

// Container images (VER-P8-CLO-003): every image the repository runs must be in this register. These run
// locally and in CI only and are never redistributed; their base OS layers carry other licences (GPL
// packages included), so each stays PENDING_CLO until the CLO records a decision.
const IMAGES = {
  'pgvector/pgvector': { licence: 'PostgreSQL (PostgreSQL, pgvector) + Debian base layers', status: 'PENDING_CLO' },
  'quay.io/keycloak/keycloak': { licence: 'Apache-2.0 (Keycloak) + UBI base layers', status: 'PENDING_CLO' },
};
for (const file of ['deploy/compose.yaml', '.github/workflows/ci.yml']) {
  for (const m of readFileSync(file, 'utf8').matchAll(/^\s*image:\s*([^\s#]+)/gm)) {
    const repo = m[1].split('@')[0].replace(/:[^/]*$/, '');
    count++;
    const reg = IMAGES[repo];
    if (!reg) failures.push(`image ${m[1]} (${file}): not in the image register`);
    else usedExceptions.add(`image ${repo} (${reg.licence}, ${reg.status})`);
  }
}

if (failures.length) {
  console.error(`Licence gate FAILED (${failures.length} of ${count} packages):\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
const pending = [...usedExceptions].filter((e) => e.includes('PENDING_CLO'));
if (pending.length) {
  console.log(`Licence gate CONDITIONAL: ${count} third-party packages; ${pending.length} rely on exceptions PENDING CLO REVIEW:\n  ${pending.join('\n  ')}`);
} else {
  console.log(`Licence gate PASS: ${count} third-party packages.`);
}
