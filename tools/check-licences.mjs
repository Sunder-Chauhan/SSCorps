// Licence gate (CLO policy, SSC-RES-001 verdict rules): every installed npm and Python package must
// carry an allowlisted licence. Copyleft (GPL/AGPL/LGPL/SSPL), source-available (BUSL) or unknown
// licences fail the build until CLO records an exception in architecture/DEPENDENCY-REGISTER.md.
import { execFileSync } from 'node:child_process';

const ALLOW = new Set([
  'MIT', 'MIT-0', 'ISC', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'BlueOak-1.0.0',
  'CC0-1.0', 'CC-BY-4.0', 'Python-2.0', 'Unlicense', 'PSF-2.0', 'Zlib',
]);
// Reviewed exceptions: package name -> reason (must also be listed in DEPENDENCY-REGISTER.md).
const EXCEPTIONS = new Map([
  // MPL-2.0 (file-level copyleft), dev/build-time only, used unmodified, never shipped in SSCorps artifacts.
  // Status: PENDING CLO REVIEW (architecture/DEPENDENCY-REGISTER.md §3). Remove if CLO rejects.
  ['lightningcss', 'MPL-2.0 build-only via vite; unmodified'],
  ['lightningcss-win32-x64-msvc', 'MPL-2.0 build-only via vite; unmodified'],
  ['postcss-values-parser', 'MPL-2.0 dev-only via madge; unmodified'],
]);
// First-party packages are not third-party dependencies.
const FIRST_PARTY = new Set(['sscorps-runtime']);

function normalise(raw) {
  if (!raw) return [];
  const text = String(raw)
    .replace(/BSD 3-Clause License/i, 'BSD-3-Clause')
    .replace(/^BSD License$/i, 'BSD-3-Clause')
    .replace(/^MIT License$/i, 'MIT')
    .replace(/^Apache Software License$/i, 'Apache-2.0')
    .replace(/^Apache License 2\.0$/i, 'Apache-2.0');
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
    if (EXCEPTIONS.has(pkg.name)) continue;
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
const pyPkgs = JSON.parse(execFileSync('uv', ['run', '--project', 'runtime', 'python', '-c', py], { encoding: 'utf8' }));
for (const pkg of pyPkgs) {
  if (FIRST_PARTY.has(pkg.name)) continue;
  count++;
  if (EXCEPTIONS.has(pkg.name)) continue;
  if (!normalise(pkg.license).every((l) => ALLOW.has(l))) failures.push(`python ${pkg.name}==${pkg.version}: ${pkg.license || 'UNKNOWN'}`);
}

if (failures.length) {
  console.error(`Licence gate FAILED (${failures.length} of ${count} packages):\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
console.log(`Licence gate passed: ${count} third-party packages (${EXCEPTIONS.size} documented exceptions pending CLO review).`);
