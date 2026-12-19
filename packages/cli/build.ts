// Bundles the CLI into one self-contained ES module (dist/sscorps.mjs) so the package installs
// without the pnpm workspace. Publishing it is a Human CEO (Tier 4) decision; this only builds.
import { chmodSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { rolldown } from 'rolldown';

const bundle = await rolldown({
  input: 'src/cli.ts',
  platform: 'node',
  external: ['pg-native'], // optional native driver; pg falls back to its pure-JS client
});
const out = await bundle.write({ file: 'dist/sscorps.mjs', format: 'esm', codeSplitting: false,
  banner: '// SSCorps CLI bundle. Licences of the third-party packages bundled here: THIRD-PARTY-NOTICES.txt beside this file.' });
await bundle.close();

// Third-party notices for every npm package whose code is in the bundle: name, version, licence and
// the package's own licence text. Workspace packages (@sscorps/*) are this project's own code.
const pkgs = new Map<string, { name: string; version: string; license: string; text: string }>();
for (const chunk of out.output) {
  if (chunk.type !== 'chunk') continue;
  for (const id of Object.keys(chunk.modules)) {
    const i = id.lastIndexOf(`${sep}node_modules${sep}`);
    if (i < 0) continue;
    let dir = dirname(id);
    while (!existsSync(join(dir, 'package.json')) && dir.length > i) dir = dirname(dir);
    const pj = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { name: string; version: string; license?: string };
    if (pkgs.has(pj.name) || pj.name.startsWith('@sscorps/')) continue;
    const lic = readdirSync(dir).find((f) => /^(licen[sc]e|copying)(\.|$)/i.test(f));
    pkgs.set(pj.name, { name: pj.name, version: pj.version, license: pj.license ?? 'UNKNOWN', text: lic ? readFileSync(join(dir, lic), 'utf8').trim() : '(no licence file shipped)' });
  }
}
const list = [...pkgs.values()].sort((a, b) => a.name.localeCompare(b.name));
const bad = list.filter((p) => !/^(MIT|ISC|BSD-2-Clause|BSD-3-Clause|Apache-2\.0|0BSD)$/.test(p.license));
if (bad.length) throw new Error(`bundled packages need CLO review before packaging: ${bad.map((p) => `${p.name} (${p.license})`).join(', ')}`);
writeFileSync('dist/THIRD-PARTY-NOTICES.txt', ['SSCorps CLI: third-party software bundled in sscorps.mjs', '',
  ...list.map((p) => `${'='.repeat(72)}\n${p.name}@${p.version} (${p.license})\n${'='.repeat(72)}\n${p.text}\n`)].join('\n'));
console.log(`notices: ${list.map((p) => `${p.name}@${p.version} ${p.license}`).join(', ')}`);
chmodSync('dist/sscorps.mjs', 0o755);
console.log('built dist/sscorps.mjs');
