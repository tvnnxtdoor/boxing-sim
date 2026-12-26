// pack/index.js - entry point of the preview pack. Stage 1: plumbing (event counting, frame monitoring, quality controller, overlay). Stage 2A: 3D impact effects (fx).
// Contract with preview.html: create(api) returns the hook table below or throws; every hook is also guarded by preview.html, which calls teardown() on failure.
import { createPerf } from './perf.js';
import { createFx } from './fx.js';
export { makeRng, hashSeed } from './rng.js';
export const PACK_STAGE = 2;
const MODULES = [['perf', createPerf], ['fx', createFx]];            // later stages append audio, gfx and hud here, in that order
const KNOWN = MODULES.map(m => m[0]);
const TESTS = ['throw-create', 'throw-init', 'throw-init-late', 'throw-pre', 'throw-post', 'throw-event', 'throw-core', 'slow-pre'];
if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('pack-test') === 'hang') await new Promise(() => {});

export function parseFlags(search) {
  const q = new URLSearchParams(search || '');
  const pin = q.getAll('q').map(v => (v === '0' || v === '1' || v === '2') ? +v : null).find(v => v !== null);
  const mods = q.has('mods') ? q.get('mods').split(',').map(s => s.trim()).filter(s => KNOWN.includes(s)) : KNOWN.slice();
  const t = q.get('pack-test');
  return { pin: pin === undefined ? null : pin, mods, perf: q.get('perf') === '1', test: TESTS.includes(t) ? t : null };
}

export function create(api, opts = {}) {
  const flags = parseFlags(api.search);
  if (flags.test === 'throw-create') throw new Error('injected create failure');
  const now = opts.now || api.now || (() => performance.now());
  const live = new Map(), errors = []; let dead = false, preCalls = 0;
  const quality = { get tier() { const p = live.get('perf'); return p && p.controller ? p.controller.tier : 2; } };   // read-only view of the quality tier for effect modules
  const ctx = { api, flags, now, errors, stage: PACK_STAGE, cpu: { frame: 0, prev: 0 }, quality, requestSafe: level => requestSafe(level) };
  const fail = (name, e) => { errors.push({ name, message: String(e && e.message || e) }); if (errors.length > 20) errors.shift(); };
  function quarantine(name, e) { const m = live.get(name); live.delete(name); fail(name, e); try { if (m && m.teardown) m.teardown(); } catch (e2) { fail(name, e2); } }
  function requestSafe(level) { if (level >= 1) for (const n of ['gfx', 'fx']) if (live.has(n)) quarantine(n, new Error('safe mode ' + level)); if (level >= 2) table.teardown(); }
  function call(hook, a, b, c, d, e) {
    if (dead) return;
    for (const [name, m] of live) {
      if (!m[hook]) continue; const t0 = now();
      try { m[hook](a, b, c, d, e); } catch (err) { quarantine(name, err); }
      ctx.cpu.frame += now() - t0;
    }
  }
  for (const [name, factory] of MODULES) {
    if (!flags.mods.includes(name)) continue;
    let m = null;
    try { if (flags.test === 'throw-init' && name === 'perf') throw new Error('injected init failure'); m = factory(ctx); if (!m) continue; if (m.init) m.init(); live.set(name, m); }
    catch (e) { fail(name, e); try { if (m && m.teardown) m.teardown(); } catch (e2) { fail(name, e2); } }
  }
  const table = {
    event(t, a, d, s, x) { if (!dead) call('event', t, a, d, s, x); },
    pre(cam) { if (dead) return; if (flags.test === 'throw-core' && ++preCalls === 120) throw new Error('injected core failure'); call('pre', cam); },
    post() { if (!dead) call('post'); },
    mute() { if (dead) return false; for (const [name, m] of live) { if (!m.mute) continue; try { if (m.mute() === true) return true; } catch (e) { quarantine(name, e); } } return false; },
    own() { if (dead) return false; for (const [name, m] of live) { if (!m.own) continue; try { if (m.own() === true) return true; } catch (e) { quarantine(name, e); } } return false; },
    teardown() {
      if (dead) return; dead = true;
      for (const [name, m] of [...live].reverse()) { try { if (m.teardown) m.teardown(); } catch (e) { fail(name, e); } }
      live.clear();
    },
    status() { const mods = {}; for (const [n, m] of live) mods[n] = m.status ? m.status() : {}; return { stage: PACK_STAGE, dead, live: [...live.keys()], errors: errors.slice(), flags, modules: mods }; },
  };
  return table;
}
