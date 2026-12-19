// Deterministic doc integrity checker: relative links, Document ID uniqueness, SSC-* reference resolution, mermaid block count.
import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2] ?? '.';
// Known illustrative IDs used as examples inside schema documents, not real documents.
const EXAMPLE_IDS = new Set(['SSC-SOP-ENG-001']);
const SKIP_DIRS = new Set(['.git', 'node_modules', '.venv', 'dist', '.pytest_cache', '.ruff_cache', '.claude', '.sscorps']);
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (SKIP_DIRS.has(e.name)) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.md')) files.push(p);
  }
})(root);

const ids = new Map();
const refs = new Map();
const broken = [];
let links = 0, mermaid = 0;
const idRe = /(?:\*\*Document ID:\*\*|\| \*\*Document ID\*\* \|)\s*`?(SSC-[A-Z0-9-]+)/g;
// Reference pattern: SSC-XXX-NNN style IDs (ignore placeholders with < or *)
const refRe = /SSC-(?:[A-Z]+-)+(?:\d{3}|[A-Z]{2,}-\d{3}|\d{3}-[A-Z]+)/g;

for (const f of files) {
  const t = fs.readFileSync(f, 'utf8');
  const rel = path.relative(root, f).replace(/\\/g, '/');
  for (const m of t.matchAll(idRe)) {
    if (!ids.has(m[1])) ids.set(m[1], []);
    ids.get(m[1]).push(rel);
  }
  for (const m of t.matchAll(refRe)) {
    if (!refs.has(m[0])) refs.set(m[0], new Set());
    refs.get(m[0]).add(rel);
  }
  mermaid += (t.match(/```mermaid/g) || []).length;
  // strip code fences before link scan
  const noCode = t.replace(/```[\s\S]*?```/g, '');
  for (const m of noCode.matchAll(/\]\(([^)\s]+)\)/g)) {
    let target = m[1];
    if (/^(https?:|mailto:|#)/.test(target)) continue;
    links++;
    target = target.split('#')[0];
    if (!target) continue;
    const abs = path.resolve(path.dirname(f), decodeURIComponent(target));
    if (!fs.existsSync(abs)) broken.push(`${rel} -> ${m[1]}`);
  }
}

const dups = [...ids].filter(([, v]) => v.length > 1);
// A reference resolves if it equals a declared ID or is a range endpoint/prefix family (e.g. SSC-SEC-RB-001 declared inside an index table).
const declared = new Set(ids.keys());
const extraDeclared = new Set();
for (const f of files) {
  const t = fs.readFileSync(f, 'utf8');
  for (const m of t.matchAll(/(?:Runbook ID|ADR ID|Report ID|Contract ID)[^`]*`(SSC-[A-Z0-9-]+)`/g)) extraDeclared.add(m[1]);
  for (const m of t.matchAll(/^#{2,4} .*?`?(SSC-[A-Z]+(?:-[A-Z]+)*-\d{3})`?/gm)) extraDeclared.add(m[1]);
}
const unresolved = [...refs].filter(([k]) => !declared.has(k) && !extraDeclared.has(k) && !EXAMPLE_IDS.has(k));

console.log(JSON.stringify({
  files: files.length,
  relative_links: links,
  broken_links: broken,
  document_ids: declared.size,
  duplicate_ids: dups,
  section_declared_ids: extraDeclared.size,
  unresolved_refs: unresolved.map(([k, v]) => `${k} (${[...v].join(', ')})`),
  mermaid_blocks: mermaid,
}, null, 2));

if (broken.length || dups.length || unresolved.length) process.exit(1);
