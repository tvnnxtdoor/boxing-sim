// tests/pack.core.test.mjs - the pack's entry point: flags, hook table shape, quality pins, overlay, failure injection and the path back to legacy.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { loadPack, makeHarness, installDocument } from './support/fakes.mjs';

const pack = await loadPack(); after(() => pack.cleanup());
const { parseFlags } = pack.index;
const FRAME = 1000 / 60;

test('flags: a pin accepts only 0, 1 or 2, the first valid value wins, and anything else means automatic', () => {
  const pins = { '': null, '?q=0': 0, '?q=1': 1, '?q=2': 2, '?q=3': null, '?q=x': null, '?q=': null, '?Q=1': null, '?q=x&q=1': 1, '?q=1&q=0': 1, '?q=02': null, '?perf=1&q=2': 2 };
  for (const [s, want] of Object.entries(pins)) assert.equal(parseFlags(s).pin, want, JSON.stringify(s));
});
test('flags: mods, perf and pack-test are parsed strictly', () => {
  assert.deepEqual(parseFlags('').mods, ['perf', 'fx']); assert.deepEqual(parseFlags('?mods=perf').mods, ['perf']); assert.deepEqual(parseFlags('?mods=fx,perf').mods, ['fx', 'perf']);
  assert.deepEqual(parseFlags('?mods=nonsense').mods, []); assert.deepEqual(parseFlags('?mods=').mods, []); assert.deepEqual(parseFlags('?mods=perf,audio').mods, ['perf']);
  assert.equal(parseFlags('?perf=1').perf, true); assert.equal(parseFlags('?perf=0').perf, false); assert.equal(parseFlags('?perf').perf, false); assert.equal(parseFlags('').perf, false);
  for (const t of ['throw-create', 'throw-init', 'throw-init-late', 'throw-pre', 'throw-post', 'throw-event', 'throw-core', 'slow-pre']) assert.equal(parseFlags('?pack-test=' + t).test, t);
  assert.equal(parseFlags('?pack-test=bogus').test, null); assert.equal(parseFlags('').test, null);
});

test('hook table (Stage 2A): exactly the documented hooks, no HUD takeover, no audio mute, no effect ownership, perf is the only live module', () => {
  const h = makeHarness(pack);
  assert.deepEqual(Object.keys(h.table).sort(), ['event', 'mute', 'own', 'post', 'pre', 'status', 'teardown']);
  assert.equal('hud' in h.table, false, 'the legacy HUD stays in charge in Stage 1');
  assert.equal(h.table.mute(), false); assert.equal(h.table.own(), false);
  const s = h.table.status(); assert.equal(s.stage, 2); assert.deepEqual(s.live, ['perf']); assert.deepEqual(s.errors, []); assert.equal(s.dead, false);   // the fake API has no three.js, so the fx module declines to start
});
test('High is production-equivalent: 600 steady frames and many events make no renderer call at all', () => {
  const h = makeHarness(pack);
  for (let i = 0; i < 600; i++) { h.frame(); if (i % 50 === 0) h.table.event('hit', {}, {}, {}, { dmg: 3 }); }
  assert.deepEqual(h.calls, []); assert.equal(h.ratio, 1, 'the renderer was never touched');
});
test('events are counted by type without affecting anything else', () => {
  const h = makeHarness(pack); for (const t of ['hit', 'hit', 'block', 'evade', 'throw', 'throw', 'throw', 'bell']) h.table.event(t);
  assert.deepEqual(h.table.status().modules.perf.counts, { hit: 2, block: 1, evade: 1, throw: 3, bell: 1 }); assert.deepEqual(h.calls, []);
});

test('pins: ?q=0 and ?q=1 apply their render scale from the first frame and re-apply it after the game resets the pixel ratio; ?q=2 never touches the renderer', () => {
  const lo = makeHarness(pack, '?q=0'); lo.frame(); assert.deepEqual(lo.calls, [1.4]); lo.gameResize(); assert.equal(lo.ratio, 2); lo.frame(); assert.deepEqual(lo.calls, [1.4, 1.4]);
  const mid = makeHarness(pack, '?q=1'); mid.frame(); assert.deepEqual(mid.calls, [1.7]);
  const hi = makeHarness(pack, '?q=2'); for (let i = 0; i < 50; i++) hi.frame(); hi.gameResize(); hi.frame(); assert.deepEqual(hi.calls, []);
  const flat = makeHarness(pack, '?q=0', { dpr: 1 }); flat.frame(); assert.ok(flat.ratio >= 1, 'the pixel-ratio floor is 1.0');
});
test('pins hold: very slow frames, a hidden-tab gap and 60 simulated seconds never change a pinned tier or its ratio', () => {
  for (const [q, want] of [['0', 1.4], ['1', 1.7]]) {
    const h = makeHarness(pack, '?q=' + q); for (let i = 0; i < 200; i++) h.frame();
    for (let i = 0; i < 1500; i++) h.frame(60); h.frame(5000); for (let i = 0; i < 200; i++) h.frame(FRAME);
    const s = h.table.status(); assert.equal(s.dead, false); assert.deepEqual(s.live, ['perf']); assert.equal(s.modules.perf.tier, +q); assert.equal(s.modules.perf.pinned, true); assert.equal(h.ratio, want); assert.deepEqual(h.calls, [want]);
  }
  const h2 = makeHarness(pack, '?q=2'); for (let i = 0; i < 1500; i++) h2.frame(60); assert.equal(h2.table.status().modules.perf.tier, 2); assert.deepEqual(h2.calls, []);
});

test('overlay: only with ?perf=1, shows the build stamp, tier, pin state and event counts, and is removed by teardown', () => {
  const d = installDocument();
  try {
    const off = makeHarness(pack); for (let i = 0; i < 30; i++) off.frame(); assert.equal(d.els.length, 0, 'no overlay by default');
    const h = makeHarness(pack, '?perf=1&q=1'); h.table.event('hit'); h.table.event('block'); for (let i = 0; i < 60; i++) h.frame();
    assert.equal(d.els.length, 1); const el = d.els[0];
    assert.match(el.textContent, /pack s2 base 5d6078/); assert.match(el.textContent, /tier MED\(1\) PINNED/); assert.match(el.textContent, /ev block:1 hit:1/); assert.match(el.textContent, /pr 1\.70/);
    assert.equal(el.style.cssText.includes('pointer-events:none'), true, 'the overlay never intercepts touches');
    h.table.teardown(); assert.equal(el.removed, true);
  } finally { d.restore(); }
});

test('teardown restores the renderer, removes the overlay, is idempotent, and leaves every hook a harmless no-op', () => {
  const d = installDocument();
  try {
    const h = makeHarness(pack, '?q=0&perf=1'); h.frame(); assert.equal(h.ratio, 1.4);
    h.table.teardown(); assert.equal(h.ratio, 2); const n = h.calls.length; assert.equal(d.els[0].removed, true);
    h.table.teardown(); h.table.pre({}); h.table.post(); h.table.event('hit'); h.table.mute(); h.table.own(); assert.equal(h.calls.length, n); assert.equal(h.table.status().dead, true); assert.equal(h.table.mute(), false); assert.equal(h.table.own(), false);
  } finally { d.restore(); }
});

test('failure injection at creation: create() throws before touching anything; a failed or late-failing init leaves a working, inert pack', () => {
  assert.throws(() => makeHarness(pack, '?pack-test=throw-create&q=0'), /injected create failure/);
  const d = installDocument();
  try {
    for (const t of ['throw-init', 'throw-init-late']) {
      const h = makeHarness(pack, '?q=0&perf=1&pack-test=' + t); const s = h.table.status();
      assert.deepEqual(s.live, [], t); assert.equal(s.errors.length, 1); assert.equal(s.errors[0].name, 'perf'); assert.match(s.errors[0].message, /injected/);
      for (let i = 0; i < 200; i++) h.frame(); h.table.event('hit'); assert.deepEqual(h.calls, [], t + ': a failed module never touches the renderer'); assert.equal(h.ratio, 1);
      assert.ok(d.els.every(e => e.removed || !e.parentNode), t + ': no overlay left behind');
    }
  } finally { d.restore(); }
});
test('failure injection during play: a throwing hook quarantines its module, restores what it changed, and the hook table keeps working', () => {
  for (const t of ['throw-pre', 'throw-post']) {
    const h = makeHarness(pack, '?q=0&pack-test=' + t); for (let i = 0; i < 119; i++) h.frame(); assert.equal(h.ratio, 1.4); assert.deepEqual(h.table.status().live, ['perf']);
    for (let i = 0; i < 20; i++) h.frame(); const s = h.table.status();
    assert.deepEqual(s.live, [], t); assert.equal(s.errors.length, 1); assert.match(s.errors[0].message, /injected/); assert.equal(h.ratio, 2, t + ': the pixel ratio is back to the game value'); assert.equal(s.dead, false, 'the pack object itself survives a module failure');
    const n = h.calls.length; for (let i = 0; i < 50; i++) h.frame(); h.table.event('hit'); assert.equal(h.calls.length, n);
  }
  const h = makeHarness(pack, '?pack-test=throw-event'); h.table.event('hit'); h.table.event('hit'); assert.deepEqual(h.table.status().live, ['perf']); h.table.event('hit'); assert.deepEqual(h.table.status().live, []); assert.equal(h.table.status().errors.length, 1);
});
test('failure injection in the hook table itself: the throw reaches the caller (preview.html catches it and calls teardown), which restores everything', () => {
  const h = makeHarness(pack, '?q=0&pack-test=throw-core'); let threw = null, frames = 0;
  while (!threw && frames < 200) { try { h.frame(); frames++; } catch (e) { threw = e; } }
  assert.match(String(threw && threw.message), /injected core failure/); assert.equal(frames, 119); assert.equal(h.ratio, 1.4);
  h.table.teardown(); assert.equal(h.ratio, 2); assert.equal(h.table.status().dead, true);
});

test('the full ladder: a device that cannot hold Low steps High, Medium, Low, then safe mode, then the pack switches itself off and the renderer is back to the game value', () => {
  const h = makeHarness(pack); let frames = 0;
  while (!h.table.status().dead && frames < 4000) { h.frame(40); frames++; }
  assert.equal(h.table.status().dead, true, 'gave up after ' + frames + ' frames'); assert.deepEqual(h.calls, [1.7, 1.4, 2]); assert.equal(h.ratio, 2);
  assert.ok(frames * 40 > 40000 && frames * 40 < 90000, 'took ' + (frames * 40 / 1000).toFixed(1) + ' simulated seconds');
  h.frame(); h.table.event('hit'); assert.equal(h.table.mute(), false); assert.equal(h.table.own(), false);
});

test('?pack-test=hang: the pack module never finishes loading (so preview.html times out and runs legacy); without it the module loads at once', () => {
  const run = flag => spawnSync(process.execPath, ['--input-type=module', '-e', `globalThis.location = { search: ${JSON.stringify(flag)} }; const p = import(${JSON.stringify(pack.url('index.js'))});
    const r = await Promise.race([p.then(() => 'resolved'), new Promise(r => setTimeout(() => r('pending'), 500))]); console.log(r); process.exit(0);`], { encoding: 'utf8', timeout: 10000 });
  assert.equal(run('?pack-test=hang').stdout.trim(), 'pending'); assert.equal(run('?perf=1').stdout.trim(), 'resolved'); assert.equal(run('').stdout.trim(), 'resolved');
});
