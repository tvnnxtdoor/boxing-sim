// tests/harness.mjs - Stage 2B CP1: loads the real index.html game script in Node with stubs, deterministically.
// Nothing here modifies the game file. Rewrites are applied to an in-memory copy and each one is checked to match exactly once.
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

export const GAME_PATH = join(dirname(fileURLToPath(import.meta.url)), '..', 'index.html');

// [name, text in the game, replacement, kind]. 'required' = needed to run in Node. 'observe' = read-only accessors.
// 'noai' = an opt-in switch that does nothing unless window.__NOAI is set.
const HOOKS = `HK:{I:()=>I,pad:()=>pad,cam:()=>camMode,guard:()=>pGuard,ptrs:()=>ptrs,held:()=>held,BTN:()=>BTN,diff:()=>diff,
setDiff:v=>{diff=v},startPunch:startPunch,spx:spx,sp:sp,readInputs:readInputs,touchAct:touchAct,lastKey:()=>lastKey,W:()=>W,H:()=>H},`;
export const REWRITES = [
  ['three', "const THREE=await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js').catch(()=>null);", 'const THREE=globalThis.__THREE;', 'required'],
  ['mocap', "import('./mocap.js')", "Promise.reject(new Error('mocap disabled in harness'))", 'required'],
  ['hooks', 'window.__t={pose:pose,', 'window.__t={' + HOOKS + 'pose:pose,', 'observe'],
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
function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); }

const GLOBAL_KEYS = ['window', 'document', 'navigator', 'localStorage', 'requestAnimationFrame', '__THREE', 'innerWidth', 'innerHeight', 'devicePixelRatio', 'addEventListener', '__NOAI', '__AUTO', '__t'];

/** Creates one isolated game instance. Only one instance may be alive at a time; call dispose() when done. */
export async function createGame(opts = {}) {
  const { seed = 1, noAI = true, hooks = true, size = [844, 390], html = null, noaiRewrite = true } = opts;
  const { src, applied } = applyRewrites(extractScript(html ?? readFileSync(GAME_PATH, 'utf8')), { hooks, noai: noaiRewrite });
  const saved = {}; for (const k of GLOBAL_KEYS) saved[k] = Object.getOwnPropertyDescriptor(globalThis, k);
  const setG = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  const listeners = {}; const els = {}; const state = { pad: null };
  const mkEl = () => ({ width: 0, height: 0, style: {}, getContext: () => stub(), addEventListener() {} });
  setG('__THREE', stub()); setG('window', globalThis);
  setG('document', { getElementById: id => els[id] || (els[id] = mkEl()), createElement: () => mkEl(), body: { appendChild() {} } });
  setG('navigator', { getGamepads: () => [state.pad], userAgent: 'harness' });
  const mem = {}; setG('localStorage', { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } });
  setG('requestAnimationFrame', () => 0);
  setG('innerWidth', size[0]); setG('innerHeight', size[1]); setG('devicePixelRatio', 3);
  setG('addEventListener', (t, fn) => { (listeners[t] ||= []).push(fn); });
  setG('__NOAI', !!noAI); setG('__AUTO', false);
  const realRandom = Math.random; Math.random = mulberry32(seed);
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const T = await new AsyncFunction(src + ';return window.__t')();
  const HK = T.HK;
  const G = {
    T, HK, applied, listeners,
    g: () => T.g(),
    setPad(buttons = [], axes = [0, 0, 0, 0], buttonCount = 18) {
      const b = Array.from({ length: buttonCount }, (_, i) => ({ pressed: buttons.includes(i), value: buttons.includes(i) ? 1 : 0 }));
      state.pad = { connected: true, id: PAD_ID, mapping: 'standard', buttons: b, axes: [...axes] };
    },
    disconnect() { state.pad = null; },
    tick(n = 1, o = {}) { for (let i = 0; i < n; i++) { T.tick(); if (o.draw) T.draw(); } },
    pointer(type, id, x, y) { for (const fn of listeners[type] || []) fn({ pointerId: id, clientX: x, clientY: y, preventDefault() {} }); },
    trace() {
      const g = T.g();
      return JSON.stringify({ t: g.t, phase: g.phase, pt: g.pt, rt: g.rt, hs: g.hs, round: g.round, tot: g.tot, shake: g.shake, cl: g.cl ? { t: g.cl.t, dur: g.cl.dur } : null,
        cam: HK ? HK.cam() : null, guard: HK ? HK.guard() : null, p: g.p, e: g.e }, rep);
    },
    digest() { return fnv(G.trace()); },
    dispose() {
      Math.random = realRandom;
      for (const k of GLOBAL_KEYS) { if (saved[k]) Object.defineProperty(globalThis, k, saved[k]); else delete globalThis[k]; }
    },
  };
  return G;
}

/** Recorder: ticks the game and keeps a coarse digest every `every` ticks. */
export function recorder(G, every = 10) {
  const r = { k: 0, d: [], hit: null, start: null, every, seen: {} };
  const mark = (k, c) => { if (c) r.seen[k] = true; };
  r.tick = (n = 1, o = {}) => { for (let i = 0; i < n; i++) { G.tick(1, o); r.k++;
    const p = G.g().p; if (r.start === null && p.punch) r.start = r.k; if (r.hit === null && p.hit) r.hit = r.k;
    mark('punch', p.punch); mark('feint', p.punch && p.punch.feint); mark('power', p.punch && p.punch.power); mark('side', p.side); mark('piv', p.piv);
    mark('clinch', p.state === 'clinch'); mark('push', p.pushT > 0); mark('taunt', p.taunt > 0); mark('blk', p.blk); mark('low', p.low); mark('stun', p.state === 'stun' || G.g().e.state === 'stun');
    if (r.k % every === 0) r.d.push(G.digest()); } };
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
  const G = await createGame({ seed: opts.seed ?? def.seed ?? 1, noAI: !def.ai, html: opts.html, hooks: opts.hooks ?? true, noaiRewrite: opts.noaiRewrite ?? true });
  try {
    const r = recorder(G, def.every || 10); def.run(G, r);
    const g = G.g(), p = g.p, e = g.e;
    return { digests: r.d, startTick: r.start, hitTick: r.hit, seen: Object.keys(r.seen).sort().join(','), final: { t: g.t, phase: g.phase, round: g.round, php: +p.hp.toFixed(3), ehp: +e.hp.toFixed(3), pst: +p.st.toFixed(3), est: +e.st.toFixed(3), thrown: p.thrown, landed: p.landed, cam: G.HK ? G.HK.cam() : null, guard: G.HK ? G.HK.guard() : null } };
  } finally { G.dispose(); }
}

export async function captureAll(opts = {}) { const out = {}; for (const n of Object.keys(SCENARIOS)) out[n] = await runScenario(n, opts); return out; }

if (process.argv.includes('--capture') && import.meta.url === pathToFileURL(process.argv[1]).href) {
  captureAll().then(o => console.log(JSON.stringify(o)));
}
