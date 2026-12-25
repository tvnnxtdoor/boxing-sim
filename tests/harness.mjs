// tests/harness.mjs - Stage 2B CP1: loads the real index.html game script in Node with stubs, deterministically.
// Nothing here modifies the game file. Rewrites are applied to an in-memory copy and each one is checked to match exactly once.
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const GAME_PATH = join(ROOT, 'index.html');
export const BRIDGE_PATH = join(ROOT, 'input-bridge.js');

// [name, text in the game, replacement, kind]. 'required' = needed to run in Node. 'observe' = read-only accessors.
// 'noai' = an opt-in switch that does nothing unless window.__NOAI is set.
const HOOKS = `HK:{I:()=>I,pad:()=>pad,cam:()=>camMode,guard:()=>pGuard,ptrs:()=>ptrs,held:()=>held,BTN:()=>BTN,diff:()=>diff,
setDiff:v=>{diff=v},startPunch:startPunch,spx:spx,sp:sp,readInputs:readInputs,touchAct:touchAct,lastKey:()=>lastKey,W:()=>W,H:()=>H,
X:()=>({I,pad,held,ptrs,lastKey,camLabelT,showDbg,testMode,diff,camMode,pGuard}),
BRX:()=>typeof BR==='undefined'?null:BR,FLAGSX:()=>typeof FLAGS==='undefined'?null:FLAGS,APIX:()=>typeof GAME_API==='undefined'?null:GAME_API,NEWINX:()=>typeof NEWIN==='undefined'?null:NEWIN,
loopX:()=>loop},`;
export const REWRITES = [
  ['three', "const THREE=await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js').catch(()=>null);", 'const THREE=globalThis.__THREE;', 'required'],
  ['mocap', "import('./mocap.js')", "Promise.reject(new Error('mocap disabled in harness'))", 'required'],
  ['hooks', 'window.__t={pose:pose,', 'window.__t={' + HOOKS + 'pose:pose,', 'observe'],
  // Optional: present only once index.html imports the bridge (CP2c). The game's own .catch(()=>null) stays in place.
  ['bridge', "import('./input-bridge.js')", 'globalThis.__BRIDGE_LOADER()', 'optional'],
  ['noai', 'function aiControl(f,o){\n', 'function aiControl(f,o){if(window.__NOAI&&f.ai){f.pw=1;f.spd=1;f.in={mx:0,mz:0,hx:0,hy:0,blk:false,low:false};return}\n', 'noai'],
];

export function extractScript(html) {
  const a = html.indexOf("<script type='module'>"), b = html.lastIndexOf('</script>');
  if (a < 0 || b < a) throw new Error('harness: module script not found in index.html');
  return html.slice(a + "<script type='module'>".length, b);
}

export function applyRewrites(src, { hooks = true, noai = true } = {}) {
  const applied = [];
  for (const [name, from, to, kind] of REWRITES) {
    if (kind === 'observe' && !hooks) continue;
    if (kind === 'noai' && !noai) continue;
    const n = src.split(from).length - 1;
    if (kind === 'optional' && n === 0) continue;
    if (n !== 1) throw new Error(`harness: rewrite "${name}" matched ${n} times (expected 1); the game source changed`);
    src = src.replace(from, () => to); applied.push(name);
  }
  return { src, applied };
}

function stub() {
  return new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
}
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const PAD_ID = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)';
const SKIP = new Set(['o', 'trail', 'sm', 'ft', 'mc', 'cur', 'a', 'b']);
const rep = (k, v) => (SKIP.has(k) ? undefined : v);
// Second, independent 32-bit hash (MurmurHash3-style). Together with fnv() this gives a 64-bit effective chain.
function murmur(s, seed = 0x9747b28c) {
  let h = seed;
  for (let i = 0; i < s.length; i++) { let k = Math.imul(s.charCodeAt(i), 0xcc9e2d51); k = (k << 15) | (k >>> 17); k = Math.imul(k, 0x1b873593); h ^= k; h = (h << 13) | (h >>> 19); h = (Math.imul(h, 5) + 0xe6546b64) | 0; }
  h ^= s.length; h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0).toString(36);
}
export function hash64(s) { return fnv(s) + '.' + murmur(s); }
function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); }


// ---- CP1.1: complete per-tick state (traceFull) --------------------------------------------------------------------
// The existing trace() above is unchanged; the v1 baseline digests are computed from it.
// RENDER_KEYS: fighter fields written only by draw()/pose() (joint smoothing 'sm', foot planting 'ft', and its previous-position
// copy 'px'/'pz'). The game's tick() never reads them, so they are render state, not gameplay state.
// ALLOWED_NEW: the ONLY fields allowed to be absent from comparisons. They are new Revision 5 fields that the original game
// does not have; a test proves none of these names exist in the original game's state, so excluding them cannot hide
// original gameplay state. Any other new key must show up as a difference.
export const RENDER_KEYS = new Set(['sm', 'ft', 'px', 'pz']);
export const ALLOWED_NEW = Object.freeze({ game: ['paused'], fighter: ['loose', 'stance', 'sid'] });
const isFighter = v => v && typeof v === 'object' && 'col' in v && 'gl' in v && 'skin' in v && 'hp' in v;
function plain(v, kind, top = false) {
  if (v === null || v === undefined) return v === undefined ? undefined : null;
  if (typeof v === 'function') return undefined;
  if (typeof v === 'number') return Number.isFinite(v) ? v : String(v);
  if (typeof v !== 'object') return v;
  if (!top && isFighter(v)) return { ref: v.id };
  if (Array.isArray(v)) return v.map(x => { const y = plain(x, null); return y === undefined ? null : y; });
  const o = {};
  for (const k of Object.keys(v)) {
    if (kind === 'fighter' && (RENDER_KEYS.has(k) || ALLOWED_NEW.fighter.includes(k))) continue;
    if (kind === 'game' && ALLOWED_NEW.game.includes(k)) continue;
    if (k === 'mc') { o[k] = !!v[k]; continue; }
    const x = kind === 'game' && (k === 'p' || k === 'e') ? plain(v[k], 'fighter', true) : plain(v[k], null);
    if (x !== undefined) o[k] = x;
  }
  return o;
}
const ALLOWED_NAMES = new Set([...ALLOWED_NEW.game, ...ALLOWED_NEW.fighter]);

/** Pure helpers for reports. */
export function diffObjects(a, b, path = '', out = [], limit = 12) {
  if (out.length >= limit) return out;
  const ao = a && typeof a === 'object', bo = b && typeof b === 'object';
  if (ao && bo) { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diffObjects(a[k], b[k], path ? path + '.' + k : k, out, limit); }
  else if (!Object.is(a, b)) out.push({ path, a, b });
  return out;
}
/** Given baseline and observed checkpoint lists (every `every` ticks), returns the tick window of the first mismatch, or null. */
export function chainWindow(want, got, every = 10) {
  const n = Math.max(want.length, got.length);
  for (let i = 0; i < n; i++) if (want[i] !== got[i]) return { fromTick: i * every + 1, toTick: (i + 1) * every, checkpoint: i };
  return null;
}
/** Key-set check: nothing from the original schema may disappear and nothing undocumented may appear. */
export function schemaProblems(observed, schema) {
  const problems = [];
  for (const kind of ['g', 'f']) {
    const allowed = new Set(kind === 'g' ? ALLOWED_NEW.game : [...ALLOWED_NEW.fighter, ...RENDER_KEYS]);
    for (const k of schema[kind]) if (!observed[kind].includes(k)) problems.push(`removed ${kind}.${k}`);
    for (const k of observed[kind]) if (!schema[kind].includes(k) && !allowed.has(k)) problems.push(`undocumented new ${kind}.${k}`);
  }
  return problems;
}

const GLOBAL_KEYS = ['__BRIDGE_LOADER', 'location', 'window', 'document', 'navigator', 'localStorage', 'requestAnimationFrame', '__THREE', 'innerWidth', 'innerHeight', 'devicePixelRatio', 'addEventListener', '__NOAI', '__AUTO', '__t'];

/** Creates one isolated game instance. Only one instance may be alive at a time; call dispose() when done. */
export async function createGame(opts = {}) {
  const { seed = 1, noAI = true, hooks = true, size = [844, 390], html = null, noaiRewrite = true, legacy = false, query = '', inject = [], keepTrace = false, onTick = null, bridge = 'real', mockBridge = null } = opts;
  const { src, applied } = applyRewrites(extractScript(html ?? readFileSync(GAME_PATH, 'utf8')), { hooks, noai: noaiRewrite });
  const saved = {}; for (const k of GLOBAL_KEYS) saved[k] = Object.getOwnPropertyDescriptor(globalThis, k);
  const setG = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  const listeners = {}, captureListeners = {}, docListeners = {}; const els = {}; const state = { pad: null };
  const mkEl = () => ({ width: 0, height: 0, style: {}, getContext: () => stub(), addEventListener() {} });
  setG('__THREE', stub()); setG('window', globalThis);
  const doc = { hidden: false, visibilityState: 'visible', getElementById: id => els[id] || (els[id] = mkEl()), createElement: () => mkEl(), body: { appendChild() {} }, addEventListener(t, fn) { (docListeners[t] ||= []).push(fn); } };
  setG('document', doc);
  // bridge loader used by the optional 'bridge' rewrite: real file, a missing/failing import, or a mock module
  setG('__BRIDGE_LOADER', () => bridge === 'mock' ? Promise.resolve(mockBridge) : bridge === 'fail' ? Promise.reject(new Error('bridge unavailable')) : import(pathToFileURL(BRIDGE_PATH).href));
  setG('navigator', { getGamepads: () => [state.pad], userAgent: 'harness' });
  const mem = {}; setG('localStorage', { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } });
  setG('requestAnimationFrame', () => 0);
  setG('innerWidth', size[0]); setG('innerHeight', size[1]); setG('devicePixelRatio', 3);
  setG('addEventListener', (t, fn, o) => { const cap = o === true || !!(o && o.capture); ((cap ? captureListeners : listeners)[t] ||= []).push(fn); });
  setG('__NOAI', !!noAI); setG('__AUTO', false);
  // legacy/query support for future checkpoints: the game may read location.search (the original game does not)
  setG('location', { search: (legacy ? '?legacyinput=1' : '') + (query ? (legacy ? '&' : '?') + query.replace(/^\?/, '') : ''), href: 'http://harness/' });
  const realRandom = Math.random; const rng = mulberry32(seed); let draws = 0; Math.random = () => { draws++; return rng(); };
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const T = await new AsyncFunction(src + ';return window.__t')();
  const HK = T.HK;
  const G = {
    T, HK, applied, listeners, captureListeners, docListeners, ticks: 0, chain: '', c1: '', c2: '', cp: [], log: [], rngLog: [], keys: { g: new Set(), f: new Set() },
    location: () => globalThis.location, rngCount: () => draws,
    g: () => T.g(),
    setPad(buttons = [], axes = [0, 0, 0, 0], buttonCount = 18) {
      const b = Array.from({ length: buttonCount }, (_, i) => ({ pressed: buttons.includes(i), value: buttons.includes(i) ? 1 : 0 }));
      state.pad = { connected: true, id: PAD_ID, mapping: 'standard', buttons: b, axes: [...axes] };
    },
    disconnect() { state.pad = null; },
    tick(n = 1, o = {}) {
      for (let i = 0; i < n; i++) {
        T.tick(); if (o.draw) T.draw(); G.ticks++;
        for (const inj of inject) if (inj.at === G.ticks) inj.fn(T.g(), G);   // test-only mutation hook, applied before the tick is captured
        const s = G.traceFull(); G.c1 = fnv(G.c1 + '|' + fnv(s)); G.c2 = murmur(G.c2 + '|' + murmur(s)); G.chain = G.c1 + '.' + G.c2; if (G.ticks % 10 === 0) G.cp.push(G.chain);
        if (keepTrace) { G.log.push(s); G.rngLog.push(draws); }
        const g = T.g(); for (const k of Object.keys(g)) G.keys.g.add(k); for (const f of [g.p, g.e]) for (const k of Object.keys(f)) G.keys.f.add(k);
        if (onTick) onTick(G);
      }
    },
    /** Dispatches like a browser: window capture listeners first, then bubble listeners; honors stopPropagation/stopImmediatePropagation. Returns the event. */
    fire(type, props = {}) {
      const ev = { type, target: els.c || (els.c = mkEl()), defaultPrevented: false, preventDefault() { ev.defaultPrevented = true; }, stopPropagation() { ev._sp = true; }, stopImmediatePropagation() { ev._sp = ev._sip = true; }, ...props };
      for (const fn of captureListeners[type] || []) { fn(ev); if (ev._sip) return ev; }
      if (ev._sp) return ev;
      for (const fn of listeners[type] || []) { fn(ev); if (ev._sip) return ev; }
      return ev;
    },
    pointer(type, id, x, y) { return G.fire(type, { pointerId: id, clientX: x, clientY: y }); },
    /** document-level events such as visibilitychange; hidden toggles document.hidden. */
    fireDoc(type, props = {}) { if ('hidden' in props) { doc.hidden = props.hidden; doc.visibilityState = props.hidden ? 'hidden' : 'visible'; } for (const fn of docListeners[type] || []) fn({ type, ...props }); },
    trace() {
      const g = T.g();
      return JSON.stringify({ t: g.t, phase: g.phase, pt: g.pt, rt: g.rt, hs: g.hs, round: g.round, tot: g.tot, shake: g.shake, cl: g.cl ? { t: g.cl.t, dur: g.cl.dur } : null,
        cam: HK ? HK.cam() : null, guard: HK ? HK.guard() : null, p: g.p, e: g.e }, rep);
    },
    digest() { return fnv(G.trace()); },
    /** Same hash as digest() but over traceCompat(): unaffected by documented new fields. Equals digest() on the original game. */
    digestCompat() { return fnv(G.traceCompat()); },
    /** v1 format with only the documented new fields removed; equals trace() on the original game (proved by a test). */
    traceCompat() {
      const g = T.g(); const drop = function (k, v) { return SKIP.has(k) || ((this === g || this === g.p || this === g.e) && ALLOWED_NAMES.has(k)) ? undefined : v; };
      return JSON.stringify({ t: g.t, phase: g.phase, pt: g.pt, rt: g.rt, hs: g.hs, round: g.round, tot: g.tot, shake: g.shake, cl: g.cl ? { t: g.cl.t, dur: g.cl.dur } : null,
        cam: HK ? HK.cam() : null, guard: HK ? HK.guard() : null, p: g.p, e: g.e }, drop);
    },
    /** Complete per-tick simulation state: all of g (effects, particles, clinch, messages, scores) both fighters, and the input globals. */
    traceFull() { const g = T.g(); return JSON.stringify({ g: plain(g, 'game', true), x: HK ? plain(HK.X(), null) : null }); },
    dispose() {
      Math.random = realRandom;
      for (const k of GLOBAL_KEYS) { if (saved[k]) Object.defineProperty(globalThis, k, saved[k]); else delete globalThis[k]; }
    },
  };
  return G;
}

/** Recorder: ticks the game and keeps a coarse digest every `every` ticks. */
export function recorder(G, every = 10) {
  const r = { k: 0, d: [], hit: null, start: null, every, seen: {}, seenX: {}, punches: [], bufT: [] }; let lastPunch = null, lastBuf = false, lastPt = 0;
  const mark = (k, c) => { if (c) r.seen[k] = true; };
  r.tick = (n = 1, o = {}) => { for (let i = 0; i < n; i++) { G.tick(1, o); r.k++;
    const p = G.g().p; if (r.start === null && p.punch) r.start = r.k; if (r.hit === null && p.hit) r.hit = r.k;
    if (p.punch && (p.punch !== lastPunch || p.pt < lastPt)) r.punches.push(`${r.k}:${p.punch.hand}:${p.punch.kind}${p.punch.feint ? 'F' : ''}${p.punch.power ? 'P' : ''}`); lastPunch = p.punch; lastPt = p.punch ? p.pt : 0;
    if (!!p.buf !== lastBuf) { r.bufT.push(r.k + (p.buf ? '+' : '-')); lastBuf = !!p.buf; }
    mark('punch', p.punch); mark('feint', p.punch && p.punch.feint); mark('power', p.punch && p.punch.power); mark('side', p.side); mark('piv', p.piv);
    mark('clinch', p.state === 'clinch'); mark('push', p.pushT > 0); mark('taunt', p.taunt > 0); mark('blk', p.blk); mark('low', p.low); mark('stun', p.state === 'stun' || G.g().e.state === 'stun'); if (p.state === 'down') r.seenX.down = true; if (G.g().round > 1) r.seenX.round2 = true;
    if (r.k % every === 0) r.d.push(G.digestCompat()); } };
  r.pad = (n, b = [], ax = [0, 0, 0, 0], o = {}) => { G.setPad(b, ax); r.tick(n, o); };
  return r;
}

const FIGHT = G => { G.T.start(); G.tick(170); const g = G.g(); g.p.x = 0; g.p.z = 0; g.e.x = 1.0; g.e.z = 0; };
const IDLE = [0, 0, 0, 0];
const btnCenter = (G, id) => { const b = G.HK.BTN().find(q => q.id === id); return [b.x + b.w / 2, b.y + b.h / 2]; };

/** Scenarios use the original (legacy) bindings. Each returns the recorder; digests are compared against a stored baseline. */
export const SCENARIOS = {
  idle: { run(G, r) { FIGHT(G); r.pad(60); } },
  move: { run(G, r) { FIGHT(G); r.pad(40, [], [0, -1, 0, 0]); r.pad(40, [], [1, 0, 0, 0]); r.pad(30, [], [0, 1, 0, 0]); r.pad(30, [], [-0.7, -0.7, 0, 0]); r.pad(20); } },
  headGuard: { run(G, r) { FIGHT(G); r.pad(20, [], [0, 0, 0, 1]); r.pad(20, [], [0, 0, 0, -1]); r.pad(20, [], [0, 0, 1, 0]); r.pad(20, [7]); r.pad(20, [6, 7]); r.pad(20); } },
  jab: { run(G, r) { FIGHT(G); r.pad(1, [2]); r.pad(40); } },
  cross: { run(G, r) { FIGHT(G); r.pad(1, [3]); r.pad(50); } },
  leadHook: { run(G, r) { FIGHT(G); r.pad(1, [4, 2]); r.pad(50); } },
  rearHook: { run(G, r) { FIGHT(G); r.pad(1, [4, 3]); r.pad(50); } },
  leadUpper: { run(G, r) { FIGHT(G); r.pad(1, [2, 0]); r.pad(50); } },
  rearUpper: { run(G, r) { FIGHT(G); r.pad(1, [3, 1]); r.pad(50); } },
  power: { run(G, r) { FIGHT(G); r.pad(1, [5, 2]); r.pad(60); } },
  body: { run(G, r) { FIGHT(G); r.pad(1, [6, 2]); r.pad(50); } },
  feintChord: { run(G, r) { FIGHT(G); r.pad(1, [2]); r.pad(1, [2, 7]); r.pad(50); } },
  feintPreIn: { run(G, r) { FIGHT(G); r.pad(1, [7]); r.pad(2, [7]); r.pad(1, [7, 2]); r.pad(50); } },
  feintPreOut: { run(G, r) { FIGHT(G); r.pad(1, [7]); r.pad(3, [7]); r.pad(1, [7, 2]); r.pad(50); } },
  combo: { run(G, r) { FIGHT(G); r.pad(1, [2]); r.pad(7); r.pad(1, [3]); r.pad(50); } },
  sidestepJab: { run(G, r) { FIGHT(G); r.pad(10); r.pad(1, [4], [0, 0, 0.1, 0]); r.pad(2, [4], [0, 0, 1, 0]); r.pad(16); r.pad(1, [2]); r.pad(40); } },
  pivotJab: { run(G, r) { FIGHT(G); r.pad(10); r.pad(1, [5], [0.1, 0, 0, 0]); r.pad(2, [5], [1, 0, 0, 0]); r.pad(10); r.pad(1, [2]); r.pad(40); } },
  tauntHit: { run(G, r) { FIGHT(G); G.g().e.taunt = 60; r.pad(1, [2]); r.pad(40); } },
  openHit: { run(G, r) { FIGHT(G); G.g().e.open = 40; r.pad(1, [2]); r.pad(40); } },
  counterHit: { run(G, r) { FIGHT(G); G.HK.startPunch(G.g().e, G.HK.spx('lead', 'straight', 'head', false, false)); r.pad(1, [2]); r.pad(40); } },
  // --- buffer-semantics characterization of the ORIGINAL game (added in CP2a; the 31 scenarios above are unchanged) ---
  bufLastWins: { run(G, r) { FIGHT(G); r.pad(1, [2]); r.pad(1); r.pad(1, [3]); r.pad(1); r.pad(1, [4, 2]); r.pad(60); } },
  bufEarlyCross: { run(G, r) { FIGHT(G); r.pad(1, [2]); r.pad(2); r.pad(1, [3]); r.pad(60); } },
  bufLateCross: { run(G, r) { FIGHT(G); r.pad(1, [2]); r.pad(10); r.pad(1, [3]); r.pad(60); } },
  bufAgeIn: { run(G, r) { FIGHT(G); G.g().p.st = 4; r.pad(1, [5, 4, 3]); r.pad(12); G.g().p.st = 100; r.pad(40); } },
  bufAgeOut: { run(G, r) { FIGHT(G); G.g().p.st = 4; r.pad(1, [5, 4, 3]); r.pad(13); G.g().p.st = 100; r.pad(40); } },
  bufHoldTaunt: { run(G, r) { FIGHT(G); r.pad(1, [13]); r.pad(3); r.pad(1, [2]); r.pad(120); } },
  bufClearHit: { run(G, r) { FIGHT(G); G.HK.startPunch(G.g().e, G.HK.spx('lead', 'straight', 'head', false, false)); r.pad(1, [2]); r.pad(1); r.pad(1, [3]); r.pad(60); } },
  bufClearTaunt: { run(G, r) { FIGHT(G); G.g().p.st = 4; r.pad(1, [5, 4, 3]); r.pad(3); r.pad(1, [13]); r.pad(5); G.g().p.st = 100; r.pad(40); } },
  bufClearSide: { run(G, r) { FIGHT(G); G.g().p.st = 6.4; r.pad(1, [5, 4, 3]); r.pad(2); r.pad(1, [4], [0, 0, 0.1, 0]); r.pad(2, [4], [0, 0, 1, 0]); r.pad(20); G.g().p.st = 100; r.pad(40); } },
  bufClearPivot: { run(G, r) { FIGHT(G); G.g().p.st = 4; r.pad(1, [5, 4, 3]); r.pad(2); r.pad(1, [5], [0.1, 0, 0, 0]); r.pad(2, [5], [1, 0, 0, 0]); r.pad(20); G.g().p.st = 100; r.pad(40); } },
  bufClearClinch: { run(G, r) { FIGHT(G); G.g().e.x = 0.9; G.g().p.st = 4; r.pad(1, [5, 4, 3]); r.pad(2); r.pad(1, [0]); r.pad(30); G.g().p.st = 100; r.pad(40); } },
  bufClearPush: { run(G, r) { FIGHT(G); G.g().p.st = 4; r.pad(1, [5, 4, 3]); r.pad(2); r.pad(1, [1]); r.pad(30); G.g().p.st = 100; r.pad(40); } },
  bufNoFlow: { run(G, r) { FIGHT(G); r.pad(1, [4, 3]); r.pad(2); r.pad(1, [4, 3]); r.pad(80); } },
  bufClearKnockdown: { run(G, r) { FIGHT(G); G.g().p.hp = 0.5; G.HK.startPunch(G.g().e, G.HK.spx('lead', 'straight', 'head', false, false)); r.pad(1, [2]); r.pad(1); r.pad(1, [3]); r.pad(60); } },
  bufClearRound: { run(G, r) { FIGHT(G); G.g().p.st = 4; r.pad(1, [5, 4, 3]); r.pad(1); G.g().rt = 2; r.pad(400); } },
  autoBuf: { seed: 5, run(G, r) { FIGHT(G); globalThis.__AUTO = true; r.pad(400); } },
  touchBufLastWins: { run(G, r) { FIGHT(G); G.disconnect(); r.tick(2); const tap = id => { const [x, y] = btnCenter(G, id); G.pointer('pointerdown', 7, x, y); r.tick(1); G.pointer('pointerup', 7, x, y); };
    tap('jab'); r.tick(1); tap('cross'); r.tick(1); tap('lhook'); r.tick(60); } },
  clinchPush: { run(G, r) { FIGHT(G); G.g().e.x = 0.9; r.pad(1, [0]); r.pad(40); r.pad(1, [2]); r.pad(20); r.pad(1, [1]); r.pad(60); } },
  push: { run(G, r) { FIGHT(G); r.pad(1, [1]); r.pad(40); } },
  dpad: { run(G, r) { FIGHT(G); for (const i of [13, 15, 14, 14, 14]) { r.pad(1, [i]); r.pad(5); } r.pad(100); } },
  sidestep: { run(G, r) { FIGHT(G); r.pad(10); r.pad(1, [4], [0, 0, 0.1, 0]); r.pad(2, [4], [0, 0, 1, 0]); r.pad(30); } },
  pivot: { run(G, r) { FIGHT(G); r.pad(10); r.pad(1, [5], [0.1, 0, 0, 0]); r.pad(2, [5], [1, 0, 0, 0]); r.pad(30); } },
  aiIdle: { ai: true, seed: 7, every: 30, run(G, r) { G.T.start(); r.pad(900); } },
  aiClose: { ai: true, seed: 3, every: 30, run(G, r) { G.T.start(); r.pad(170); r.pad(45, [], [1, 0, 0, 0]); r.pad(150, [7]); r.pad(1, [2]); r.pad(40); r.pad(200, [6, 7]); r.pad(200); } },
  aiSpam: { ai: true, seed: 11, every: 30, run(G, r) { G.T.start(); r.pad(170); for (let i = 0; i < 20; i++) { r.pad(1, [2]); r.pad(9, [], [0, -0.5, 0, 0]); r.pad(1, [3]); r.pad(9, [7]); } r.pad(200); } },
  touchPunch: { run(G, r) { FIGHT(G); G.disconnect(); r.tick(2); for (const id of ['jab', 'lhook', 'cross']) { const [x, y] = btnCenter(G, id); G.pointer('pointerdown', 1, x, y); r.tick(1); G.pointer('pointerup', 1, x, y); r.tick(30); } } },
  touchActions: { run(G, r) { FIGHT(G); G.disconnect(); r.tick(2); G.g().e.x = 0.9; for (const id of ['clinch', 'push', 'sidel', 'sider']) { const [x, y] = btnCenter(G, id); G.pointer('pointerdown', 2, x, y); r.tick(1); G.pointer('pointerup', 2, x, y); r.tick(40); } } },
  touchGuardMove: { run(G, r) { FIGHT(G); G.disconnect(); r.tick(2); const [bx, by] = btnCenter(G, 'blk'), [dx, dy] = btnCenter(G, 'body'), W = G.HK.W(), H = G.HK.H();
    G.pointer('pointerdown', 3, bx, by); r.tick(10); G.pointer('pointerdown', 4, dx, dy); r.tick(10); G.pointer('pointerup', 3, bx, by); G.pointer('pointerup', 4, dx, dy); r.tick(5);
    G.pointer('pointerdown', 5, W * 0.2, H * 0.6); G.pointer('pointermove', 5, W * 0.27, H * 0.5); r.tick(40); G.pointer('pointerup', 5, 0, 0); r.tick(10); } },
};

export async function runScenario(name, opts = {}) {
  const def = SCENARIOS[name];
  const G = await createGame({ seed: opts.seed ?? def.seed ?? 1, noAI: !def.ai, html: opts.html, hooks: opts.hooks ?? true, noaiRewrite: opts.noaiRewrite ?? true,
    legacy: opts.legacy, query: opts.query, inject: opts.inject, keepTrace: opts.keepTrace, onTick: opts.onTick });
  try {
    const r = recorder(G, def.every || 10); def.run(G, r);
    const g = G.g(), p = g.p, e = g.e;
    const out = { digests: r.d, startTick: r.start, hitTick: r.hit, seen: Object.keys(r.seen).sort().join(','), seenX: Object.keys(r.seenX).sort().join(','), punches: r.punches.join(' '), buf: r.bufT.join(' '), final: { t: g.t, phase: g.phase, round: g.round, php: +p.hp.toFixed(3), ehp: +e.hp.toFixed(3), pst: +p.st.toFixed(3), est: +e.st.toFixed(3), thrown: p.thrown, landed: p.landed, cam: G.HK ? G.HK.cam() : null, guard: G.HK ? G.HK.guard() : null },
      chain: { n: G.ticks, cp: G.cp.slice(), end: G.chain }, rng: G.rngCount(), keys: { g: [...G.keys.g].sort(), f: [...G.keys.f].sort() } };
    if (opts.keepTrace) { out.log = G.log; out.rngLog = G.rngLog; }
    return out;
  } finally { G.dispose(); }
}

/** Runs one scenario twice and reports the first tick where complete state differs, the differing fields, and the first tick where random-call counts differ. */
export async function firstDivergence(name, optsA = {}, optsB = {}) {
  const A = await runScenario(name, { ...optsA, keepTrace: true }), B = await runScenario(name, { ...optsB, keepTrace: true });
  const n = Math.min(A.log.length, B.log.length); let tick = null, fields = [], rngTick = null;
  for (let i = 0; i < n; i++) {
    if (rngTick === null && A.rngLog[i] !== B.rngLog[i]) rngTick = i + 1;
    if (tick === null && A.log[i] !== B.log[i]) { tick = i + 1; fields = diffObjects(JSON.parse(A.log[i]), JSON.parse(B.log[i]), '', [], 80); }
    if (tick !== null && rngTick !== null) break;
  }
  if (tick === null && A.log.length !== B.log.length) { tick = n + 1; fields = [{ path: 'ticks', a: A.log.length, b: B.log.length }]; }
  if (tick === null && rngTick === null) return null;
  return { tick, fields, rngTick, rngA: A.rng, rngB: B.rng };
}

export async function captureAll(opts = {}) { const out = {}; for (const n of Object.keys(SCENARIOS)) out[n] = await runScenario(n, opts); return out; }

const isMain = import.meta.url === pathToFileURL(process.argv[1] || '').href;
if (isMain && process.argv.includes('--capture')) {
  captureAll().then(o => console.log(JSON.stringify(o)));
} else if (isMain && process.argv.includes('--diff')) {
  // node tests/harness.mjs --diff <scenario> [--ref original-index.html]
  // With --ref: the reference game (for example `git show 188e908:index.html > ref.html`) against the current index.html.
  // Without --ref: the current index.html in legacy mode against its default mode.
  const a = process.argv, name = a[a.indexOf('--diff') + 1], ri = a.indexOf('--ref');
  firstDivergence(name, ri >= 0 ? { html: readFileSync(a[ri + 1], 'utf8') } : { legacy: true }, {}).then(d => console.log(d ? JSON.stringify(d, null, 1) : 'no difference in state or random-call counts'));
}
