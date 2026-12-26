// tests/pack.parity.test.mjs - gameplay parity of preview.html with the real game harness: the pack must never change simulation state or the random sequence,
// every failure must fall back to legacy, and every splice must deliver the right event / honour its gate.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createGame, recorder, SCENARIOS } from './harness.mjs';
import { loadPack, ROOT } from './support/fakes.mjs';

const pack = await loadPack(); after(() => pack.cleanup());
const IMPORT = "import('./pack/index.js')";
const INDEX = readFileSync(join(ROOT, 'index.html'), 'utf8'), PREVIEW_RAW = readFileSync(join(ROOT, 'preview.html'), 'utf8');
assert.equal(PREVIEW_RAW.split(IMPORT).length - 1, 1, 'exactly one pack import in preview.html');
const PREVIEW = PREVIEW_RAW.replace(IMPORT, 'globalThis.__PL()');          // the harness has no module loader for ./pack, so the import is replaced by a loader the tests control (same technique as the bridge tests)
const ptxt = readFileSync(join(ROOT, 'tests', 'parity.test.mjs'), 'utf8');
const grab = (name, end) => { const a = ptxt.indexOf(`const ${name} = `) + `const ${name} = `.length; return JSON.parse(ptxt.slice(a, ptxt.indexOf(end, a))); };
const PRE = grab('PRE', ';\nconst CHAIN'), CHAIN = grab('CHAIN', ';\nconst SCHEMA'); const ALL = Object.keys(SCENARIOS);
const cpStr = n => { const s = CHAIN[n].cp; return s === '*' ? PRE : s.startsWith('* ') ? PRE + ' ' + s.slice(2) : s; };
const sameBaseline = (name, got, label = '') => { const w = name + (label ? ' ' + label : ''); assert.equal(got.cp, cpStr(name), w + ': per-tick state chain'); assert.equal(got.end, CHAIN[name].end, w); assert.equal(got.n, CHAIN[name].n, w + ': ticks'); assert.equal(got.rng, CHAIN[name].rng, w + ': random calls'); };
const real = () => Promise.resolve(pack.index);

/** Runs one named scenario on preview.html (or any html) with the pack loader and query of the test. Returns the state chain, random-call count and whatever `inspect` returns before disposal. */
async function run(name, { html = PREVIEW, query = '', loader = real, draw = false, prelude = null, inspect = null } = {}) {
  const def = SCENARIOS[name]; globalThis.__PL = loader;
  const G = await createGame({ seed: def.seed ?? 1, noAI: !def.ai, html, query });
  try {
    if (prelude) prelude(G);
    if (draw) { const t0 = G.tick; G.tick = (n = 1, o = {}) => t0(n, { ...o, draw: true }); }
    const r = recorder(G, def.every || 10); def.run(G, r);
    return { n: G.ticks, cp: G.cp.join(' '), end: G.chain, rng: G.rngCount(), info: inspect ? inspect(G) : null };
  } finally { G.dispose(); delete globalThis.__PL; }
}
/** A scripted pack module for the splice tests. `over` replaces hooks; every call is counted; hooks log into __LOG when a canvas log is active. Fighter states are captured at event time (the objects are live). */
function mockPack(over = {}) {
  const m = { creates: 0, teardowns: 0, calls: {}, events: [], api: null, args: {} };
  const bump = k => { m.calls[k] = (m.calls[k] || 0) + 1; if (globalThis.__LOG) globalThis.__LOG.push(['hook', k]); };
  m.module = { create(api) { m.creates++; m.api = api; return { event(t, a, d, s, x) { bump('event'); m.events.push({ t, a, d, s, x, as: a && a.state, ds: d && d.state }); }, pre(cam) { bump('pre'); m.args.pre = cam; }, post() { bump('post'); }, mute() { bump('mute'); return false; }, own() { bump('own'); return false; }, teardown() { m.teardowns++; }, ...Object.fromEntries(Object.entries(over).map(([k, f]) => [k, (...a) => { bump(k); m.args[k] = a; return f(...a); }])) }; } };
  m.loader = () => Promise.resolve(m.module); return m;
}

test('state parity, all 48 scenarios: with the real pack live (overlay on), per-tick state chains, tick counts and random-call counts equal the recorded baselines, and the pack really ran', async () => {
  for (const name of ALL) {
    let table = null; const loader = () => Promise.resolve({ create: api => (table = pack.index.create(api)) });
    const got = await run(name, { loader, query: 'perf=1', inspect: () => table.status() }); sameBaseline(name, got, 'with the pack'); assert.deepEqual(got.info.live, ['perf'], name); assert.equal(got.info.dead, false);
  }
});

const DRAW_SCENARIOS = ['jab', 'power', 'touchPunch', 'clinchPush', 'aiSpam', 'bufClearKnockdown'];
const QUERIES = ['', 'perf=1', 'q=0', 'q=1', 'q=2', 'pack=0', 'mods=nonsense', 'pack-test=throw-create', 'pack-test=throw-init', 'pack-test=throw-init-late', 'pack-test=throw-pre', 'pack-test=throw-post', 'pack-test=throw-event', 'pack-test=throw-core'];
const LOADERS = { 'pack missing': () => Promise.resolve(null), 'pack import rejects': () => Promise.reject(new Error('404')), 'module without create': () => Promise.resolve({}), 'create returns null': () => Promise.resolve({ create: () => null }), 'create throws': () => Promise.resolve({ create() { throw new Error('boom'); } }) };
for (const name of DRAW_SCENARIOS) test('state parity with drawing, ' + name + ': identical to C3 under every query flag, injected failure and loader failure', async () => {
  const base = await run(name, { html: INDEX, draw: true, loader: null });
  for (const query of QUERIES) { const g = await run(name, { query, draw: true }); assert.equal(g.end, base.end, name + ' ?' + query); assert.equal(g.cp, base.cp, name + ' ?' + query); assert.equal(g.rng, base.rng, name + ' ?' + query + ': random calls'); }
  for (const [label, loader] of Object.entries(LOADERS)) { const g = await run(name, { loader, draw: true }); assert.equal(g.end, base.end, name + ' / ' + label); assert.equal(g.rng, base.rng, name + ' / ' + label + ': random calls'); }
});

test('a pack import that never finishes: preview.html starts the game after its six-second timeout, with state identical to the recorded baseline', async () => {
  const t0 = Date.now(); const got = await run('jab', { loader: () => new Promise(() => {}) }); const dt = Date.now() - t0;
  sameBaseline('jab', got, 'after the load timeout'); assert.ok(dt >= 5900 && dt < 12000, 'the wait was ' + dt + ' ms');
});

test('event hooks in the real game: right names, order, arguments and identities for each splice', async () => {
  const seq = async name => { const m = mockPack(); const got = await run(name, { loader: m.loader }); sameBaseline(name, got, 'with an event-recording pack'); return m; };
  const names = m => m.events.map(e => e.t);
  assert.deepEqual(names(await seq('idle')), ['bell']); assert.deepEqual(names(await seq('jab')), ['bell', 'throw', 'hit']);
  assert.deepEqual(names(await seq('push')), ['bell', 'shove']); assert.deepEqual(names(await seq('bufClearClinch')), ['bell', 'clinch']); assert.deepEqual(names(await seq('bufClearRound')), ['bell', 'bell', 'bell']); assert.deepEqual(names(await seq('feintChord')), ['bell', 'throw']);
  const j = await seq('jab'); const g = j.api.game(); const [, th, hit] = j.events;
  assert.equal(th.a, g.p); assert.equal(th.d, null); assert.equal(th.s.hand, 'lead'); assert.equal(th.s.kind, 'straight'); assert.equal(hit.a, g.p); assert.equal(hit.d, g.e); assert.equal(hit.s, th.s, 'the same punch spec object travels from throw to hit');
  assert.ok(hit.x.dmg > 0 && typeof hit.x.dmg === 'number'); assert.equal(hit.x.head, true); assert.equal(hit.x.counter, false); assert.equal(hit.s.zone, 'head');
  const b = await seq('body'); const bh = b.events.find(e => e.t === 'hit'); assert.equal(bh.s.zone, 'body'); assert.equal(bh.x.head, false);
  const p = await seq('power'); assert.equal(p.events.find(e => e.t === 'hit').s.power, true);
  const kd = await seq('rearHook'); const k = kd.events.find(e => e.t === 'knockdown'); assert.ok(k, 'a knockdown'); assert.equal(k.a, kd.api.game().p); assert.equal(k.d, kd.api.game().e); assert.equal(k.ds, 'down', 'the defender is already down when the event is emitted'); assert.ok(k.x === false || k.x === true || k.x === undefined);
  const ai = await seq('aiSpam'); const set = new Set(names(ai)); for (const t of ['bell', 'throw', 'hit', 'block', 'evade', 'knockdown', 'rise']) assert.ok(set.has(t), 'aiSpam produces ' + t);
  const rise = ai.events.find(e => e.t === 'rise'); assert.ok(rise.a === ai.api.game().p || rise.a === ai.api.game().e); assert.equal(rise.as, 'down', 'rise is announced before the fighter gets up');
  const blk = ai.events.find(e => e.t === 'block'); assert.ok(blk.a !== blk.d && blk.s && typeof blk.s.kind === 'string'); const ev = ai.events.find(e => e.t === 'evade'); assert.ok(ev.a !== ev.d && ev.s);
  const union = new Set(); for (const name of ALL) for (const t of names(await seq(name))) union.add(t);
  assert.deepEqual([...union].sort(), ['bell', 'block', 'clinch', 'evade', 'hit', 'knockdown', 'rise', 'shove', 'throw']);
});

test('failures delivered through the hooks: an event hook that throws switches the pack off once, the game state is untouched, and later events are not delivered', async () => {
  const m = mockPack({ event: () => { throw new Error('event boom'); } }); const got = await run('aiSpam', { loader: m.loader }); sameBaseline('aiSpam', got, 'with a throwing event hook');
  assert.equal(m.teardowns, 1); assert.equal(m.calls.event, 1, 'only the first event was delivered');
});

class FakeAudio {   // enough of the Web Audio surface for the game's tone()
  static oscillators = 0; get currentTime() { return 0; } get destination() { return {}; } get state() { return 'running'; } resume() {}
  createOscillator() { FakeAudio.oscillators++; return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }
  createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
}
async function oscillators(m) { FakeAudio.oscillators = 0; globalThis.AudioContext = FakeAudio;
  try { const got = await run('jab', { loader: m.loader, prelude: G => { G.pointer('pointerdown', 1, 5, 5); G.pointer('pointerup', 1, 5, 5); } }); return { n: FakeAudio.oscillators, got }; } finally { delete globalThis.AudioContext; } }
test('audio gate: the legacy beeps play unless the pack asks to mute them; a mute() that throws switches the pack off and the beeps return, with state untouched', async () => {
  const none = await oscillators(mockPack()); assert.ok(none.n >= 2, 'bell and hit sounds: ' + none.n);
  const muted = mockPack({ mute: () => true }); const q = await oscillators(muted); assert.equal(q.n, 0, 'muted: no legacy oscillators'); assert.ok(muted.events.some(e => e.t === 'bell') && muted.events.some(e => e.t === 'hit'), 'events still delivered');
  const bad = mockPack({ mute: () => { throw new Error('mute boom'); } }); const b = await oscillators(bad); assert.equal(b.n, none.n, 'legacy sound restored after the failure'); assert.equal(bad.teardowns, 1);
  assert.equal(q.got.end, none.got.end); assert.equal(b.got.end, none.got.end); assert.equal(q.got.rng, none.got.rng); assert.equal(b.got.rng, none.got.rng);
});

// ---- canvas-command gates: the same recording technique as tests/hooks.test.mjs ----
const CV = "const cv=document.getElementById('c'),ctx=cv.getContext('2d');", REC_CV = "const cv=document.getElementById('c'),ctx=globalThis.__REC(cv.getContext('2d'));", TOUCH = 'function touchUI(){';
const instrument = html => { assert.equal(html.split(CV).length - 1, 1); assert.equal(html.split(TOUCH).length - 1, 1); return html.replace(CV, () => REC_CV).replace(TOUCH, () => TOUCH + "globalThis.__LOG.push(['touchUI']);"); };
const prim = x => (x === null || ['number', 'string', 'boolean', 'undefined'].includes(typeof x)) ? x : '[' + typeof x + ']';
/** Draws `draws` frames of one screen; each result is the canvas stream of one draw() (hook markers excluded). */
async function screens(html, kind, loader, { draws = 1, setup = null } = {}) {
  const log = []; globalThis.__LOG = log; globalThis.__PL = loader;
  globalThis.__REC = inner => new Proxy(inner, { get(t, k) { const v = t[k]; return typeof v === 'function' ? (...a) => { log.push(['c', String(k), ...a.map(prim)]); return Reflect.apply(v, t, a); } : v; }, set(t, k, v) { log.push(['s', String(k), prim(v)]); t[k] = v; return true; } });
  const G = await createGame({ html: instrument(html) });
  try {
    if (kind !== 'title') { G.T.start(); G.tick(170); if (kind === 'touch') { G.disconnect(); G.tick(2); } else { G.disconnect(); const g = G.g(); g.phase = 'end'; g.pt = 0; g.winner = g.p; g.how = 'KO'; g.msg = ['m1']; } }
    if (setup) setup(G);
    const out = []; for (let i = 0; i < draws; i++) { log.length = 0; G.T.draw(); out.push(log.filter(e => e[0] !== 'hook')); }
    return out;
  } finally { G.dispose(); delete globalThis.__LOG; delete globalThis.__REC; delete globalThis.__PL; }
}
const noSaveRestore = s => s.filter(e => !(e[0] === 'c' && (e[1] === 'save' || e[1] === 'restore')));
const hasText = (s, t) => s.some(e => e[0] === 'c' && e[1] === 'fillText' && e[2] === t), countCmd = (s, c) => s.filter(e => e[0] === 'c' && e[1] === c).length;
const plain = async (kind, o) => (await screens(INDEX, kind, null, o))[0];
const withFx = G => { const g = G.g(); g.fxs.push({ t: 0, x: 0, y: 1.9, z: 0, text: 'ZZ-HIT', col: '#fff' }); g.parts.push({ x: 0, y: 1.6, z: 0, vx: 0, vy: 0, vz: 0, t: 0, col: '#fff' }); };

test('draw gates, passive pack: a pack without hud/own, or whose hud() and own() decline, draws exactly the legacy canvas commands on the title, match and end screens', async () => {
  for (const kind of ['title', 'touch', 'end']) {
    const base = await plain(kind); assert.ok(base.length > 20 && hasText(base, kind === 'title' ? 'BOXING SIM' : kind === 'end' ? 'YOU WIN!' : 'YOU'), kind + ': the baseline is not vacuous');
    assert.deepEqual((await screens(PREVIEW, kind, mockPack().loader))[0], base, kind + ' / hooks without hud'); assert.deepEqual(noSaveRestore((await screens(PREVIEW, kind, mockPack({ hud: () => false }).loader))[0]), base, kind + ' / hud() declines');
  }
});
test('hud gate: hud() returning true replaces the legacy match HUD (but not the title), keeps the touch UI, and receives (ctx, W, H, game)', async () => {
  const m = mockPack({ hud: () => true }); const s = (await screens(PREVIEW, 'touch', m.loader))[0]; const base = await plain('touch');
  assert.ok(hasText(base, 'YOU') && hasText(base, 'ROUND 1/3'), 'the legacy HUD draws these'); assert.equal(hasText(s, 'YOU'), false); assert.equal(hasText(s, 'ROUND 1/3'), false);
  assert.ok(s.some(e => e[0] === 'touchUI'), 'the touch UI is still drawn'); assert.equal(m.args.hud.length, 4); assert.equal(m.args.hud[3], m.api.game()); assert.equal(typeof m.args.hud[1], 'number'); assert.equal(typeof m.args.hud[2], 'number');
  const t = mockPack({ hud: () => true }); assert.deepEqual((await screens(PREVIEW, 'title', t.loader))[0], await plain('title'), 'the title screen stays legacy'); assert.equal(t.calls.hud || 0, 0, 'hud() is not even called on the title screen');
  const e = mockPack({ hud: () => true }); const end = (await screens(PREVIEW, 'end', e.loader))[0]; assert.equal(hasText(end, 'YOU WIN!'), false, 'a pack that returns true owns the end screen too');
});
test('hud failure: a hud() that throws is isolated, the canvas state is restored, the legacy HUD is drawn in the same frame and the pack is torn down once', async () => {
  const m = mockPack({ hud: () => { throw new Error('hud boom'); } }); const [first, second] = await screens(PREVIEW, 'touch', m.loader, { draws: 2 }); const base = await plain('touch');
  assert.equal(countCmd(first, 'save'), 1); assert.equal(countCmd(first, 'restore'), 1, 'save and restore are balanced even when hud() throws'); assert.deepEqual(noSaveRestore(first), base, 'the legacy HUD appears in the same frame');
  assert.equal(m.teardowns, 1); assert.deepEqual(second, base, 'the next frame is pure legacy: no hooks, no save/restore'); assert.equal(m.calls.hud, 1);
});
test('effects gate: own() true skips the legacy particle and floating-text loops (exactly their commands); own() that throws restores them and tears the pack down once', async () => {
  const base = (await screens(INDEX, 'touch', null, { setup: withFx }))[0]; assert.ok(hasText(base, 'ZZ-HIT'));
  const own = mockPack({ own: () => true }); const s = (await screens(PREVIEW, 'touch', own.loader, { setup: withFx }))[0];
  assert.equal(hasText(s, 'ZZ-HIT'), false); assert.equal(countCmd(s, 'arc'), countCmd(base, 'arc') - 1, 'the one particle is not drawn'); assert.equal(s.length < base.length, true);
  const bad = mockPack({ own: () => { throw new Error('own boom'); } }); const t = (await screens(PREVIEW, 'touch', bad.loader, { setup: withFx }))[0]; assert.deepEqual(t, base, 'legacy effects drawn'); assert.equal(bad.teardowns, 1);
  const decl = mockPack({ own: () => false }); assert.deepEqual((await screens(PREVIEW, 'touch', decl.loader, { setup: withFx }))[0], base);
});
test('render hooks: pre(cam) runs after the canvas is cleared and before the legacy overlays, post() right after the 3D render; a throwing pre() lets the frame finish and tears the pack down once', async () => {
  const m = mockPack(); const s = await screens(PREVIEW, 'touch', m.loader); void s;
  const log = []; globalThis.__LOG = log; const m2 = mockPack(); globalThis.__PL = m2.loader; globalThis.__REC = inner => new Proxy(inner, { get(t, k) { const v = t[k]; return typeof v === 'function' ? (...a) => { log.push(['c', String(k)]); return Reflect.apply(v, t, a); } : v; } });
  const G = await createGame({ html: instrument(PREVIEW) });
  try { G.T.start(); G.tick(10); log.length = 0; G.T.draw();
    const at = (pred) => log.findIndex(pred); const iClear = at(e => e[1] === 'clearRect'), iPre = at(e => e[1] === 'pre'), iPost = at(e => e[1] === 'post'), iText = at(e => e[1] === 'fillText');
    assert.ok(iClear >= 0 && iClear < iPre && iPre < iPost && iPost < iText, JSON.stringify([iClear, iPre, iPost, iText])); assert.equal(m2.calls.pre, 1); assert.equal(m2.calls.post, 1); assert.ok(m2.args.pre, 'pre receives the camera');
  } finally { G.dispose(); delete globalThis.__LOG; delete globalThis.__REC; delete globalThis.__PL; }
  const bad = mockPack({ pre: () => { throw new Error('pre boom'); } }); const [first, second] = await screens(PREVIEW, 'touch', bad.loader, { draws: 2 }); const base = await plain('touch');
  assert.deepEqual(first, base, 'the frame completes with the legacy output'); assert.deepEqual(second, base); assert.equal(bad.teardowns, 1); assert.equal(bad.calls.pre, 1, 'pre() is never called again'); assert.equal(bad.calls.post || 0, 0);
});
