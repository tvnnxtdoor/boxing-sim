// tests/pack.fx.test.mjs - Stage 2A impact effects: spawning, determinism, tier caps, lifetime, disposal and isolation, with a minimal fake THREE (no GPU needed).
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { loadPack, makeClock, BASE_BLOB } from './support/fakes.mjs';

const pack = await loadPack(); after(() => pack.cleanup());
const { createFx } = await import(pack.url('fx.js'));

function fakeThree(log = { added: [], removed: [], disposed: [] }, opts = {}) {
  class Attr { constructor(array, size) { this.array = array; this.itemSize = size; this.needsUpdate = false; if (opts.throwAttr) throw new Error('attr boom'); } }
  class Geo { constructor() { this.attributes = {}; this.range = null; } setAttribute(n, a) { this.attributes[n] = a; } setDrawRange(s, c) { this.range = [s, c]; } dispose() { log.disposed.push('geo'); } }
  class Mat { constructor(o) { this.o = o; } dispose() { log.disposed.push('mat'); } }
  class Pts { constructor(g, m) { this.g = g; this.m = m; } }
  const scene = { add: o => log.added.push(o), remove: o => log.removed.push(o) };
  return { THREE: { REVISION: '160', BufferAttribute: Attr, BufferGeometry: Geo, PointsMaterial: Mat, Points: Pts }, scene, log };
}
function make({ base = BASE_BLOB, tier = 2, three = fakeThree() } = {}) {
  const clock = makeClock(0), quality = { tier }, ctx = { api: { base, THREE: three.THREE, scene: three.scene }, now: clock.now, quality };
  const fx = createFx(ctx); fx.init();
  return { fx, clock, quality, log: three.log, points: three.log.added[0], step(n = 1, ms = 1000 / 60) { for (let i = 0; i < n; i++) { clock.advance(ms); fx.pre(); } } };
}
const A = { x: -0.7, z: 0 }, D = { x: 0.7, z: 0 };
const hit = (m, dmg = 5, head = true, counter = false) => m.fx.event('hit', A, D, { zone: head ? 'head' : 'body' }, { dmg, head, counter });
const snap = m => Array.from(m.points.g.attributes.position.array.slice(0, m.fx.status().alive * 3));

test('without a genuine three.js build or a scene the module declines to start, so the rest of the pack is unaffected', () => {
  assert.equal(createFx({ api: {}, now: () => 0 }), null); assert.equal(createFx({ api: { THREE: {}, scene: {} }, now: () => 0 }), null);
  const f = fakeThree(); assert.equal(createFx({ api: { THREE: { ...f.THREE, REVISION: undefined }, scene: f.scene }, now: () => 0 }), null, 'no REVISION: not a real three.js');
  assert.equal(createFx({ api: { THREE: f.THREE, scene: {} }, now: () => 0 }), null, 'scene without add()');
});
test('a head hit sprays a burst around the defender\'s head, away from the attacker; a body hit starts lower', () => {
  const m = make(); hit(m, 6, true); const s = m.fx.status(); assert.ok(s.alive >= 12 && s.alive <= 60, 'alive ' + s.alive);
  const p = snap(m); for (let i = 0; i < p.length; i += 3) { assert.ok(Math.abs(p[i] - 0.58) < 0.1, 'x near the defender'); assert.ok(p[i + 1] > 1.45 && p[i + 1] < 1.7, 'head height ' + p[i + 1]); }
  m.step(6); const q = snap(m); let mx = 0; for (let i = 0; i < q.length; i += 3) mx += q[i]; assert.ok(mx / (q.length / 3) > 0.58, 'the spray drifts away from the attacker (towards +x)');
  const b = make(); hit(b, 6, false); const bp = snap(b); assert.ok(bp.every((v, i) => i % 3 !== 1 || (v > 1.0 && v < 1.25)), 'body-hit height');
});
test('bigger hits and counters throw more particles; blocks, shoves and clinches throw few; throws, rises and bells throw none', () => {
  const n = f => { const m = make(); f(m); return m.fx.status().alive; };
  const small = n(m => hit(m, 2)), big = n(m => hit(m, 10)), counter = n(m => hit(m, 6, true, true)), normal = n(m => hit(m, 6));
  assert.ok(big > small && counter > normal, JSON.stringify({ small, big, counter, normal }));
  const block = n(m => m.fx.event('block', A, D, {})), shove = n(m => m.fx.event('shove', A, D)), clinch = n(m => m.fx.event('clinch', A, D)); assert.ok(block > 0 && block < normal && shove > 0 && clinch > 0);
  assert.equal(n(m => { m.fx.event('throw', A, null, {}); m.fx.event('rise', A); m.fx.event('bell'); }), 0);
});
test('a knockdown raises a ring of dust at floor level around the fallen fighter plus a sweat burst', () => {
  const m = make(); m.fx.event('knockdown', A, D, null, true); const p = snap(m); const low = []; for (let i = 0; i < p.length; i += 3) if (p[i + 1] < 0.1) low.push(p.slice(i, i + 3));
  assert.ok(low.length >= 24, 'ring size ' + low.length); assert.ok(low.every(q => Math.hypot(q[0] - D.x, q[2] - D.z) < 0.3), 'around the defender'); assert.ok(m.fx.status().alive > low.length, 'plus the sweat burst');
});
test('determinism: the same events give identical particles; a different build seed gives different ones; nothing reads the game\'s random stream', () => {
  const run = base => { const m = make({ base }); hit(m, 7); m.step(5); m.fx.event('block', A, D, {}); m.step(5); return snap(m); };
  assert.deepEqual(run('abc'), run('abc')); assert.notDeepEqual(run('abc'), run('abd'));
  const saved = Math.random; let calls = 0; Math.random = () => { calls++; return 0.5; }; try { run('abc'); } finally { Math.random = saved; } assert.equal(calls, 0);
});
test('tier caps: Low 60, Medium 160, High 300 live particles however many events arrive, and quality changes apply immediately', () => {
  for (const [tier, cap] of [[0, 60], [1, 160], [2, 300]]) { const m = make({ tier }); for (let i = 0; i < 400; i++) hit(m, 12, true, true); assert.ok(m.fx.status().alive <= cap && m.fx.status().alive >= cap * 0.9, 'tier ' + tier + ' alive ' + m.fx.status().alive); assert.equal(m.fx.status().cap, cap); }
  const m = make({ tier: 2 }); for (let i = 0; i < 100; i++) hit(m, 12); assert.ok(m.fx.status().alive > 160); m.quality.tier = 1; m.step(1); assert.ok(m.fx.status().alive <= 160, 'dropping a tier trims the pool'); m.quality.tier = 0; m.step(1); assert.ok(m.fx.status().alive <= 60);
  const lo = make({ tier: 0 }), hi = make({ tier: 2 }); hit(lo, 6); hit(hi, 6); assert.ok(lo.fx.status().alive < hi.fx.status().alive, 'lower tiers spawn fewer particles per event');
});
test('lifetime: particles fall, fade and disappear within about two seconds of simulated time; frame gaps are clamped', () => {
  const m = make(); hit(m, 8); const y0 = snap(m).filter((v, i) => i % 3 === 1).reduce((a, b) => a + b, 0) / m.fx.status().alive;
  m.step(20); const y1 = snap(m).filter((v, i) => i % 3 === 1).reduce((a, b) => a + b, 0) / m.fx.status().alive; assert.ok(y1 < y0 + 0.3, 'gravity pulls the spray down: ' + y0.toFixed(2) + ' -> ' + y1.toFixed(2));
  const col = Array.from(m.points.g.attributes.color.array.slice(0, m.fx.status().alive * 3)); assert.ok(col.every(v => v >= 0 && v <= 1.0001));
  m.step(125); assert.equal(m.fx.status().alive, 0, 'all gone after ~2.2 s'); assert.deepEqual(m.points.g.range, [0, 0]);
  const g = make(); g.step(1); hit(g, 8); g.clock.advance(60000); g.fx.pre(); assert.ok(g.fx.status().alive > 0, 'a 60 s stall counts as at most three frames, not a full lifetime');
});
test('teardown removes the points from the scene, disposes the GPU resources once, and later events and frames are harmless', () => {
  const m = make(); hit(m); m.fx.teardown(); m.fx.teardown(); assert.equal(m.log.removed.length, 1); assert.equal(m.log.removed[0], m.points); assert.deepEqual(m.log.disposed.sort(), ['geo', 'mat']);
  assert.doesNotThrow(() => { hit(m); m.fx.pre(); }); assert.equal(m.fx.status().alive, 0);
});
test('inside the pack: fx is live next to perf, a failing fx is quarantined alone, ?mods=perf turns it off, and safe mode 1 removes it while perf carries on', () => {
  const mk = (search, three) => { const clock = makeClock(0); const renderer = { getPixelRatio: () => 1, setPixelRatio() {}, info: {} }; const t = three || fakeThree(); const table = pack.index.create({ search, base: BASE_BLOB, renderer, size: () => ({ DPR: 1 }), THREE: t.THREE, scene: t.scene }, { now: clock.now }); return { table, clock, t, frame(ms = 1000 / 60) { clock.advance(ms); table.pre({}); table.post(); } }; };
  const a = mk(''); assert.deepEqual(a.table.status().live, ['perf', 'fx']); assert.equal(a.t.log.added.length, 1); a.table.event('hit', A, D, { zone: 'head' }, { dmg: 6, head: true, counter: false }); assert.ok(a.table.status().modules.fx.alive > 0);
  assert.deepEqual(mk('?mods=perf').table.status().live, ['perf']);
  for (const [q, cap] of [['?q=0', 60], ['?q=1', 160], ['?q=2', 300], ['', 300]]) { const p = mk(q); for (let i = 0; i < 400; i++) p.table.event('hit', A, D, { zone: 'head' }, { dmg: 12, head: true, counter: true }); assert.equal(p.table.status().modules.fx.cap, cap, 'pack quality tier ' + (q || 'auto') + ' reaches fx'); assert.ok(p.table.status().modules.fx.alive <= cap); }
  const bad = mk('', fakeThree(undefined, { throwAttr: true })); assert.deepEqual(bad.table.status().live, ['perf']); assert.equal(bad.table.status().errors[0].name, 'fx'); for (let i = 0; i < 200; i++) bad.frame(); assert.equal(bad.table.status().dead, false);
  const lad = mk(''); a.table.teardown(); assert.equal(a.t.log.removed.length, 1, 'pack teardown removes the effects'); let frames = 0, sawNoFx = false;
  while (!lad.table.status().dead && frames < 4000) { lad.frame(40); frames++; const live = lad.table.status().live; if (live.includes('perf') && !live.includes('fx')) sawNoFx = true; }
  assert.ok(sawNoFx, 'safe mode 1 dropped fx before the pack gave up'); assert.equal(lad.t.log.removed.length, 1); assert.deepEqual(lad.t.log.disposed.sort(), ['geo', 'mat']);
});
