// tests/preview.test.mjs - preview.html is exactly what the generator derives from the approved index.html; failure modes of the generator; storage and randomness rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, mkdirSync, copyFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generate, blobSha } from '../tools/make-preview.mjs';
import { BASE_BLOB, EDITS } from '../tools/preview-edits.mjs';
import { ROOT } from './support/fakes.mjs';

const PREVIEW_BLOB = '9165a9c2e9500a55468d74ce10223ffd14b3b646', PREVIEW_BYTES = 60374;
const read = f => readFileSync(join(ROOT, f)); const count = (s, a) => s.split(a).length - 1;
const INDEX = read('index.html'), PREVIEW = read('preview.html'), INDEX_TEXT = INDEX.toString(), PREVIEW_TEXT = PREVIEW.toString();
const EXPECTED_IDS = ['state', 'audio-mute', 'bell', 'evade', 'block', 'hit', 'knockdown', 'shove', 'clinch', 'throw', 'rise', 'render', 'own-particles', 'own-texts', 'hud-gate', 'cache-read', 'cache-write', 'loader'];
const packFiles = () => readdirSync(join(ROOT, 'pack')).filter(f => f.endsWith('.js')).map(f => [f, read('pack/' + f).toString()]);

test('production stays put: index.html is still exactly the approved C3 blob', () => { assert.equal(blobSha(INDEX), BASE_BLOB); assert.equal(BASE_BLOB, '5d6078461f045d90fb3a8aafc9e6a55857b29c82'); });
test('the edit list is exactly the approved 18 splices, each anchored exactly once in index.html, none a no-op', () => {
  assert.deepEqual(EDITS.map(e => e.id), EXPECTED_IDS); assert.equal(new Set(EDITS.map(e => e.id)).size, 18);
  for (const { id, from, to } of EDITS) { assert.equal(count(INDEX_TEXT, from), 1, id + ' anchor occurs exactly once'); assert.notEqual(from, to, id); assert.ok(to.length > from.length - 1, id); }
});
test('preview.html is byte-for-byte what the generator produces, with the pinned blob and size, LF only', () => {
  const a = generate(INDEX), b = generate(INDEX);
  assert.ok(a.equals(b), 'two runs give identical bytes'); assert.ok(a.equals(PREVIEW), 'the committed preview.html equals the generator output');
  assert.equal(blobSha(PREVIEW), PREVIEW_BLOB); assert.equal(PREVIEW.length, PREVIEW_BYTES); assert.equal(PREVIEW_TEXT.includes('\r'), false); assert.ok(PREVIEW_TEXT.endsWith('\n'));
});
test('reversing every edit (implemented independently of the generator) turns preview.html back into index.html', () => {
  let s = PREVIEW_TEXT; for (const { id, from, to } of [...EDITS].reverse()) { assert.equal(count(s, to), 1, id + ' replacement occurs exactly once in the preview'); s = s.replace(to, () => from); }
  assert.equal(s, INDEX_TEXT);
});

test('generator failure modes: wrong base blob, and a missing, duplicated, changed or overlapping anchor, each fail with a distinct code and name the anchor', () => {
  const fails = (buf, edits, code, re) => assert.throws(() => generate(buf, edits, edits === undefined ? undefined : blobSha(buf)), e => e.code === code && re.test(e.message));
  assert.throws(() => generate(Buffer.from(INDEX_TEXT + '\n')), e => e.code === 2 && /expected 5d6078/.test(e.message));
  const ok = (buf, edits = EDITS) => generate(buf, edits, blobSha(buf));
  assert.throws(() => ok(Buffer.from(INDEX_TEXT.replace("fx(d,'BLOCKED','#fc6');thump(.3);", "fx(d,'BLOCKED','#fc6');thump(.30);"))), e => e.code === 3 && /anchor "block" occurs 0 times/.test(e.message));
  assert.throws(() => ok(Buffer.from(INDEX_TEXT + "\n/* fx(o,'SHOVE','#fff');thump(.5)} */")), e => e.code === 3 && /anchor "shove" occurs 2 times/.test(e.message));
  assert.throws(() => ok(Buffer.from(INDEX_TEXT.replace("function rise(f){f.state='stun';", "function rise(f){f.state='STUN';"))), e => e.code === 3 && /anchor "rise" occurs 0 times/.test(e.message));
  assert.throws(() => ok(INDEX, [...EDITS, { id: 'overlap', from: "function bell(){tone(900,880,1.2,.3,'sine')}", to: 'x' }]), e => e.code === 3 && /anchor "overlap" was altered by an earlier edit/.test(e.message));
  assert.ok(ok(INDEX).equals(PREVIEW), 'and the untouched base still generates the committed file');
});
test('generator command line, end to end in a scratch copy: write, check, tampered, missing and wrong-base cases give exit codes 0, 0, 1, 1 and 2', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mkprev-')); mkdirSync(join(dir, 'tools'));
  try {
    for (const f of ['make-preview.mjs', 'preview-edits.mjs']) copyFileSync(join(ROOT, 'tools', f), join(dir, 'tools', f)); copyFileSync(join(ROOT, 'index.html'), join(dir, 'index.html'));
    const run = args => spawnSync(process.execPath, [join(dir, 'tools', 'make-preview.mjs'), ...args], { encoding: 'utf8', cwd: dir });
    let r = run([]); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, new RegExp('wrote preview.html ' + PREVIEW_BLOB + ' ' + PREVIEW_BYTES + ' bytes')); assert.ok(readFileSync(join(dir, 'preview.html')).equals(PREVIEW));
    r = run(['--check']); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /^ok preview.html/);
    writeFileSync(join(dir, 'preview.html'), PREVIEW_TEXT.replace("pe('rise',f);", '')); r = run(['--check']); assert.equal(r.status, 1); assert.match(r.stderr, /not what the generator produces/);
    rmSync(join(dir, 'preview.html')); r = run(['--check']); assert.equal(r.status, 1);
    writeFileSync(join(dir, 'index.html'), INDEX_TEXT + '\n'); r = run([]); assert.equal(r.status, 2); assert.match(r.stderr, /base index.html is/); assert.equal(existsSync(join(dir, 'preview.html')), false, 'nothing is written when the base is wrong');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('storage isolation: the preview writes only the prefixed cache key, reads production\'s key only as a fallback, and the pack uses no storage API', () => {
  const sets = [...PREVIEW_TEXT.matchAll(/localStorage\.setItem\('([^']+)'/g)].map(m => m[1]); assert.deepEqual(sets, ['bsx-preview:mcb1']);
  const gets = [...PREVIEW_TEXT.matchAll(/localStorage\.getItem\('([^']+)'/g)].map(m => m[1]); assert.deepEqual(gets, ['bsx-preview:mcb1', 'mcb1']);
  assert.equal(count(PREVIEW_TEXT, "setItem('mcb1'"), 0);
  for (const tok of ['sessionStorage', 'indexedDB', 'document.cookie', 'caches.', 'serviceWorker']) assert.equal(count(PREVIEW_TEXT, tok), count(INDEX_TEXT, tok), tok + ' is not introduced by the preview');
  const files = packFiles(); assert.ok(files.length >= 3);
  for (const [f, src] of files) for (const tok of ['localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'caches.', 'serviceWorker']) assert.equal(src.includes(tok), false, f + ' must not use ' + tok);
});
test('randomness: no pack source touches the game\'s shared random stream or any other random source', () => {
  for (const [f, src] of packFiles()) assert.equal(/Math\.random|getRandomValues|randomUUID/.test(src), false, f);
});
test('event splices: exactly the nine documented event names are emitted, from the documented places', () => {
  assert.deepEqual([...new Set([...PREVIEW_TEXT.matchAll(/\bpe\('([a-z]+)'/g)].map(m => m[1]))].sort(), ['bell', 'block', 'clinch', 'evade', 'hit', 'knockdown', 'rise', 'shove', 'throw']);
  assert.equal(count(PREVIEW_TEXT, 'function pe('), 1); assert.equal(count(PREVIEW_TEXT, 'function packOff('), 1);
});
test('loader splice: pack=0 skips the pack, the import has a six-second timeout and is the only import of the pack, and the API object is the documented closed list', () => {
  assert.equal(count(PREVIEW_TEXT, "import('./pack/index.js')"), 1); assert.equal(count(PREVIEW_TEXT, "get('pack')==='0'"), 1); assert.equal(count(PREVIEW_TEXT, 'setTimeout(()=>r(null),6000)'), 1);
  const m = PREVIEW_TEXT.match(/PACKM\.create\(Object\.freeze\(\{([^}]*(?:\{[^}]*\}[^}]*)*)\}\)\)/); assert.ok(m, 'frozen API object');
  const keys = [...m[1].replace(/\{[^{}]*\}/g, '{}').matchAll(/(?:^|,)([A-Za-z0-9]+):/g)].map(x => x[1]);   // nested object literals (size) are not top-level keys
  assert.deepEqual(keys, ['apiVersion', 'base', 'search', 'THREE', 'scene', 'renderer', 'cam3', 'models', 'CAM', 'game', 'size', 'camMode', 'camLabelT', 'diff', 'guards', 'ac', 'unlock']);
  assert.equal(count(PREVIEW_TEXT, "const PREVIEW_BASE='" + BASE_BLOB + "'"), 1);
});
test('every call from game code into the pack is guarded: pe(), the render hooks, the HUD gate, the audio gate and the effects gate cannot throw into the simulation', () => {
  assert.equal(count(PREVIEW_TEXT, 'PK.mute()'), 1); assert.equal(count(PREVIEW_TEXT, 'PK.own()'), 1);
  assert.match(PREVIEW_TEXT, /function packMute\(\)\{if\(PK&&PK\.mute\)\{try\{return PK\.mute\(\)===true\}catch\(e\)\{packOff\(\)\}\}return false\}/);
  assert.match(PREVIEW_TEXT, /function packOwn\(\)\{if\(PK&&PK\.own\)\{try\{return PK\.own\(\)===true\}catch\(e\)\{packOff\(\)\}\}return false\}/);
  assert.equal(count(PREVIEW_TEXT, 'packMute()'), 2); assert.equal(count(PREVIEW_TEXT, 'packOwn()'), 3);   // definition + one use each (own: two uses)
  for (const call of ['PK.event(', 'PK.pre(', 'PK.post(', 'PK.hud(']) for (const m of PREVIEW_TEXT.matchAll(new RegExp(call.replace(/[.()]/g, '\\$&'), 'g'))) {
    const before = PREVIEW_TEXT.slice(Math.max(0, m.index - 60), m.index); assert.match(before, /try\{(?:[a-z]+=)?$|try\{ok=$/, call + ' is called inside try');
  }
});
