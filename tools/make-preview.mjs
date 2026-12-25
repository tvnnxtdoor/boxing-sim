#!/usr/bin/env node
// tools/make-preview.mjs - derives preview.html from index.html. Deterministic: no clocks, no environment input, LF output.
//   node tools/make-preview.mjs           write preview.html next to index.html
//   node tools/make-preview.mjs --check   exit 1 unless the committed preview.html is exactly what this script generates
// Exit codes: 0 ok, 1 mismatch (--check), 2 base blob is not the approved base, 3 an anchor is missing / duplicated / changed.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE_BLOB, EDITS } from './preview-edits.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const blobSha = buf => createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${buf.length}\0`), buf])).digest('hex');
const count = (s, a) => s.split(a).length - 1;
export function generate(baseBuf, edits = EDITS, expectBase = BASE_BLOB) {
  const got = blobSha(baseBuf); if (got !== expectBase) { const e = new Error(`base index.html is ${got}, expected ${expectBase}`); e.code = 2; throw e; }
  const base = baseBuf.toString('utf8'); let out = base;
  for (const { id, from, to } of edits) {
    const n = count(base, from); if (n !== 1) { const e = new Error(`anchor "${id}" occurs ${n} times in the base (expected exactly 1)`); e.code = 3; throw e; }
    if (count(out, from) !== 1) { const e = new Error(`anchor "${id}" was altered by an earlier edit`); e.code = 3; throw e; }
    out = out.replace(from, () => to);
  }
  let back = out; for (const { id, from, to } of [...edits].reverse()) { if (count(back, to) !== 1) { const e = new Error(`edit "${id}" is not uniquely reversible`); e.code = 3; throw e; } back = back.replace(to, () => from); }
  if (back !== base) { const e = new Error('reversing the edits does not reproduce the base'); e.code = 3; throw e; }
  return Buffer.from(out, 'utf8');
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const out = generate(readFileSync(join(ROOT, 'index.html'))); const target = join(ROOT, 'preview.html');
    if (process.argv.includes('--check')) { let cur = null; try { cur = readFileSync(target); } catch {} if (!cur || !cur.equals(out)) { console.error('preview.html is not what the generator produces'); process.exit(1); } console.log(`ok preview.html ${blobSha(out)} ${out.length} bytes`); }
    else { writeFileSync(target, out); console.log(`wrote preview.html ${blobSha(out)} ${out.length} bytes`); }
  } catch (e) { console.error('make-preview: ' + e.message); process.exit(e.code || 1); }
}
