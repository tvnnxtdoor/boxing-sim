// tests/hooks.test.mjs - Stage 2B CP2c-T3: the seven-hook design, specified as six exact splice sites (EDITS) and verified in Node.
// index.html is either the original game (blob c727556) or ONE explicitly pinned integrated blob (INTEGRATED_BLOBS in tests/parity.test.mjs, empty today).
// Every behavior test runs against SUBJ: the real file when it is a pinned blob, otherwise the same wiring built in memory (original + EDITS).
// A pinned file must equal that wiring byte for byte, so one equality check extends every test below to the real file.
// Two kinds of parity are kept apart on purpose:
//   - simulation-state parity (F1-F3): per-tick state chains and random-call counts. It says nothing about what is drawn.
//   - canvas-command parity (D1-D5): the stream of canvas calls issued by draw(). It proves calls, order and arguments, NOT pixels.
// Pixel output, z-order appearance, fonts, touch hit areas, safe areas, DPR, WebGL and iOS Safari behavior are not provable here (later device checks).
// Hook contract: every hook is SYNCHRONOUS. A returned Promise is an invalid value. The try/catch guards see only synchronous throws;
// a Promise that rejects later is not observed and does not drop the bridge (see E7).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGame, recorder, SCENARIOS, GAME_PATH } from './harness.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const blobSha = buf => createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${buf.length}\0`), buf])).digest('hex');
const ORIGINAL_INDEX_BLOB = 'c727556c3859208b103e72ef7ffbf56d0b4c14f4';

// ---- the six approved splice sites (original fragment -> replacement), implementing the seven hooks
const EDITS = [
  [`throw new Error('three missing')}
const cv=document.getElementById('c')`, `throw new Error('three missing')}
// Stage 2B input bridge (CP2c, inert): requested only by ?newinput=1, never when ?legacyinput=1 is present.
const FLAGS=Object.freeze((()=>{const q=new URLSearchParams(location.search),pr=q.get('preroll');return{legacy:q.get('legacyinput')==='1',newin:q.get('newinput')==='1',preroll:pr==='0'||pr==='2'||pr==='3'?+pr:null}})());
const BRIDGE=FLAGS.newin&&!FLAGS.legacy?await import('./input-bridge.js').catch(()=>null):null;
let BR=null;
const cv=document.getElementById('c')`],
  [`function readInputs(){`, `function readInputs(){if(BR){try{if(BR.readInputs&&BR.readInputs()===true)return}catch(e){BR=null}}readInputsLegacy()}
function readInputsLegacy(){`],
  [`last=t;acc+=dt;`, `last=t;frameHook(t);acc+=dt;`],
  [`if(!pad.on&&g.phase!=='title'){touchUI()}
if(showDbg)dbg();
}`, `if(!padOn()&&g.phase!=='title'){touchUI()}
if(showDbg)dbg();
hookDraw();
}`],
  [`const L=['Square jab`, `const L=titleLines()||['Square jab`],
  [`resize();newMatch('title');
window.__t=`, `// ---- Stage 2B bridge hooks (CP2c). All inert: each is guarded, and any error drops the bridge so the legacy code stays in charge. ----
function frameHook(t){if(BR){try{if(BR.frame)BR.frame(t)}catch(e){BR=null}}}
function hookDraw(){if(BR){try{if(BR.draw)BR.draw(ctx,W,H)}catch(e){BR=null}}}
function padOn(){if(BR){try{if(BR.padOn){const v=BR.padOn();if(typeof v==='boolean')return v}}catch(e){BR=null}}return pad.on}
function titleLines(){if(BR){try{if(BR.titleLines){const r=BR.titleLines();if(Array.isArray(r)&&r.length>0&&r.length<=5&&r.every(x=>typeof x==='string'))return r}}catch(e){BR=null}}return null}
let GAME_API=null;
if(BRIDGE){GAME_API=Object.freeze({apiVersion:1,flags:FLAGS,game:()=>g,inputs:()=>I,pad:()=>pad,size:()=>({W:W,H:H}),camMode:()=>camMode,setCamMode:v=>{camMode=v},setCamLabel:v=>{camLabelT=v},guardIdx:()=>pGuard,setGuardIdx:v=>{pGuard=v},guardName:i=>GUARDS[i].n,spec:spx,pickMC:pickMC,startPunch:startPunch,fx:fx,tryClinch:tryClinch,tryPush:tryPush,startSide:startSide,startPivot:startPivot,tryTaunt:tryTaunt,clinchPunch:clinchPunch,pointers:()=>ptrs,held:()=>held,buttons:()=>BTN,touchAct:touchAct,ctx:()=>ctx,txt:txt});try{BR=BRIDGE.create(GAME_API)||null}catch(e){BR=null}}
resize();newMatch('title');
window.__t=`],
];
const count = (s, a) => s.split(a).length - 1;
const forward = html => { let s = html; for (const [o, w] of EDITS) { assert.equal(count(s, o), 1, 'original fragment must occur exactly once: ' + o.slice(0, 50)); s = s.replace(o, () => w); } return s; };
const reverse = html => { let s = html; for (const [o, w] of [...EDITS].reverse()) { assert.equal(count(s, w), 1, 'wired fragment must occur exactly once: ' + w.slice(0, 50)); s = s.replace(w, () => o); } return s; };
const mutate = (html, from, to) => { assert.equal(count(html, from), 1, 'mutation target must occur exactly once: ' + from.slice(0, 60)); return html.replace(from, () => to); };

// ---- subject selection: the real file when it is a pinned integrated blob, otherwise the wiring built in memory
const ptxt = readFileSync(join(ROOT, 'tests', 'parity.test.mjs'), 'utf8');
const pinMatch = ptxt.match(/^const INTEGRATED_BLOBS = (\[[^\]]*\]);/m);
assert.ok(pinMatch, 'tests/parity.test.mjs declares INTEGRATED_BLOBS');
const INTEGRATED_BLOBS = JSON.parse(pinMatch[1].replace(/'/g, '"'));
const FILE = readFileSync(GAME_PATH), FILE_BLOB = blobSha(FILE), FILE_TEXT = FILE.toString();
const INTEGRATED = INTEGRATED_BLOBS.includes(FILE_BLOB);
assert.ok(FILE_BLOB === ORIGINAL_INDEX_BLOB || INTEGRATED, 'index.html is neither the original nor an explicitly pinned integrated blob: ' + FILE_BLOB);
const ORIG = INTEGRATED ? reverse(FILE_TEXT) : FILE_TEXT;
const WIRED = forward(ORIG);
const SUBJ = INTEGRATED ? FILE_TEXT : WIRED;

// ---- recorded baselines (read from tests/parity.test.mjs as text; never redefined here)
const grab = (name, end) => { const a = ptxt.indexOf(`const ${name} = `) + `const ${name} = `.length; return JSON.parse(ptxt.slice(a, ptxt.indexOf(end, a))); };
const PRE = grab('PRE', ';\nconst CHAIN'), CHAIN = grab('CHAIN', ';\nconst SCHEMA'), BASE = grab('BASELINE', ';\n');
const ORIGINAL_31 = Object.keys(BASE).slice(0, 31), ALL_48 = Object.keys(BASE);
const cpStr = n => { const s = CHAIN[n].cp; return s === '*' ? PRE : s.startsWith('* ') ? PRE + ' ' + s.slice(2) : s; };
const sameBaseline = (name, got, label = '') => { const w = label ? name + ' ' + label : name; assert.equal(got.cp, cpStr(name), w + ': per-tick state chain'); assert.equal(got.end, CHAIN[name].end, w); assert.equal(got.n, CHAIN[name].n, w + ': ticks'); assert.equal(got.rng, CHAIN[name].rng, w + ': random calls'); };

// ---- game and bridge helpers
const HOOKS = ['readInputs', 'frame', 'draw', 'padOn', 'titleLines'];
/** A scripted bridge module. beh[k] === null removes hook k; beh[k] = (callNumber, ...hookArgs) => value scripts it. beh.create replaces create(). */
function mock(beh = {}, log = []) {
  const m = { log, counts: Object.fromEntries(HOOKS.map(k => [k, 0])), creates: 0, loads: 0, api: null };
  const hooks = {};
  for (const k of HOOKS) { if (beh[k] === null) continue;
    hooks[k] = (...a) => { const n = ++m.counts[k]; log.push(['hook', k, n, a.length]); return beh[k] ? beh[k](n, ...a) : (k === 'readInputs' ? false : undefined); }; }
  const mod = { create(api) { m.creates++; m.api = api; log.push(['create']); return beh.create ? beh.create(api, hooks) : hooks; } };
  m.mod = new Proxy(mod, { get(t, k) { if (k === 'then') { m.loads++; return undefined; } return t[k]; } });
  return m;
}
const REQ = m => ({ query: 'newinput=1', bridge: 'mock', mockBridge: m.mod });
async function runScn(name, o = {}) {
  const { html = SUBJ, draw = false, inspect = null, ...game } = o; const def = SCENARIOS[name];
  const G = await createGame({ seed: def.seed ?? 1, noAI: !def.ai, html, ...game });
  try {
    if (draw) { const t0 = G.tick; G.tick = (n = 1, op = {}) => t0(n, { ...op, draw: true }); }
    const r = recorder(G, def.every || 10); def.run(G, r);
    const out = { n: G.ticks, cp: G.cp.join(' '), end: G.chain, rng: G.rngCount(), punches: r.punches.join(' '), startTick: r.start };
    if (inspect) out.info = inspect(G);
    return out;
  } finally { G.dispose(); }
}
const live = G => G.HK.BRX() !== null;

// ---- canvas-command recording (in-memory instrumentation only; the same technique as the harness tests' inject)
const CV = "const cv=document.getElementById('c'),ctx=cv.getContext('2d');";
const REC_CV = "const cv=document.getElementById('c'),ctx=globalThis.__REC(cv.getContext('2d'));";
const TOUCH = 'function touchUI(){';
const instrument = html => { assert.equal(count(html, CV), 1, 'canvas line'); assert.equal(count(html, TOUCH), 1, 'touchUI definition');
  return html.replace(CV, () => REC_CV).replace(TOUCH, () => TOUCH + "globalThis.__LOG.push(['touchUI']);"); };
const prim = x => (x === null || ['number', 'string', 'boolean', 'undefined'].includes(typeof x)) ? x : '[' + typeof x + ']';
function installLog() {
  const log = []; globalThis.__LOG = log;
  globalThis.__REC = inner => new Proxy(inner, {
    get(t, k) { const v = t[k]; return typeof v === 'function' ? (...a) => { log.push(['c', String(k), ...a.map(prim)]); return Reflect.apply(v, t, a); } : v; },
    set(t, k, v) { log.push(['s', String(k), prim(v)]); t[k] = v; return true; } });
  return log;
}
const removeLog = () => { delete globalThis.__LOG; delete globalThis.__REC; };
const canvasOnly = log => log.filter(e => e[0] === 'c' || e[0] === 's' || e[0] === 'touchUI');
/** Draws ONE frame of a named screen and returns the recorded stream. kind: title | touch (no controller) | pad (controller) | end. */
async function screen(html, kind, o = {}) {
  const log = installLog();
  try {
    const m = o.mk ? o.mk(log) : null;
    const game = m ? { ...REQ(m), ...(o.game || {}) } : { ...(o.game || {}) };
    const G = await createGame({ html: instrument(html), ...game });
    try {
      if (kind !== 'title') { G.T.start(); G.tick(170);
        if (kind === 'touch') { G.disconnect(); G.tick(2); }
        else if (kind === 'pad') { G.setPad([]); G.tick(2); }
        else { G.disconnect(); const g = G.g(); g.phase = 'end'; g.pt = 0; g.winner = g.p; g.how = 'KO'; g.msg = ['m1', 'm2']; } }
      log.length = 0; G.T.draw();
      return { log: log.slice(), m, live: live(G) };
    } finally { G.dispose(); }
  } finally { removeLog(); }
}
const baseCache = {};
const baseScreen = async kind => (baseCache[kind] ||= (await screen(ORIG, kind)).log);
const LINES = JSON.parse('[' + /const L=\[('[^']*'(?:,'[^']*')*)\]/.exec(ORIG)[1].replace(/'/g, '"') + ']');
const idx = (log, pred, from = 0) => { for (let i = from; i < log.length; i++) if (pred(log[i])) return i; return -1; };
const isHook = (k, n) => e => e[0] === 'hook' && e[1] === k && (n === undefined || e[2] === n);
const isText = s => e => e[0] === 'c' && e[1] === 'fillText' && e[2] === s;
const MARKER = ['c', 'fillRect', -1, -2, -3, -4];
const markerDraw = { draw: (n, ctx) => { ctx.fillRect(-1, -2, -3, -4); } };

// ================= probes: each one throws (assert) when the behavior is wrong, so the same code checks SUBJ and detects mutants =================
const FLAG_CASES = [
  ['', { legacy: false, newin: false, preroll: null }, false],
  ['legacyinput=1', { legacy: true, newin: false, preroll: null }, false],
  ['newinput=1', { legacy: false, newin: true, preroll: null }, true],
  ['newinput=1&legacyinput=1', { legacy: true, newin: true, preroll: null }, false],
  ['legacyinput=1&newinput=1', { legacy: true, newin: true, preroll: null }, false],
  ['newinput=0', { legacy: false, newin: false, preroll: null }, false],
  ['newinput=true', { legacy: false, newin: false, preroll: null }, false],
  ['newinput=2', { legacy: false, newin: false, preroll: null }, false],
  ['NEWINPUT=1', { legacy: false, newin: false, preroll: null }, false],
  ['legacyinput=true&newinput=1', { legacy: false, newin: true, preroll: null }, true],
  ['newinput=1&preroll=0', { legacy: false, newin: true, preroll: 0 }, true],
  ['newinput=1&preroll=2', { legacy: false, newin: true, preroll: 2 }, true],
  ['newinput=1&preroll=3', { legacy: false, newin: true, preroll: 3 }, true],
  ['newinput=1&preroll=1', { legacy: false, newin: true, preroll: null }, true],
  ['newinput=1&preroll=x', { legacy: false, newin: true, preroll: null }, true],
  ['newinput=1&preroll=', { legacy: false, newin: true, preroll: null }, true],
  ['newinput=1&preroll=02', { legacy: false, newin: true, preroll: null }, true],
  ['legacyinput=1&preroll=3', { legacy: true, newin: false, preroll: 3 }, false],
];
async function pFlags(html) {
  for (const [query, flags, requested] of FLAG_CASES) {
    const m = mock({}, []); const G = await createGame({ html, query, bridge: 'mock', mockBridge: m.mod });
    try {
      assert.deepEqual(G.HK.FLAGSX(), flags, 'FLAGS for ?' + query); assert.ok(Object.isFrozen(G.HK.FLAGSX()), 'FLAGS is frozen');
      assert.equal(m.loads > 0, requested, 'the bridge is only fetched when requested: ?' + query);
      assert.equal(m.creates, requested ? 1 : 0, 'create() is only called when requested: ?' + query);
      assert.equal(live(G), requested, 'bridge reference for ?' + query); assert.equal(G.HK.APIX() !== null, requested, 'the API is only built when requested: ?' + query);
    } finally { G.dispose(); }
  }
}
async function pApi(html) {
  const m = mock({}, []); const G = await createGame({ html, ...REQ(m) });
  try {
    const api = m.api; assert.ok(api, 'create() received the API'); assert.equal(m.creates, 1);
    assert.equal(G.HK.APIX(), api, 'GAME_API is the top-level identifier handed to create()');
    assert.ok(Object.isFrozen(api) && Object.isFrozen(api.flags) && api.flags === G.HK.FLAGSX(), 'frozen API and flags');
    assert.throws(() => { api.flags.legacy = true; }, TypeError); assert.throws(() => { api.extra = 1; }, TypeError);
    assert.throws(() => { api.txt = null; }, TypeError); assert.throws(() => { delete api.game; }, TypeError);
    assert.equal(G.HK.FLAGSX().legacy, false);
  } finally { G.dispose(); }
  const G2 = await createGame({ html });
  try { assert.equal(G2.HK.APIX(), null, 'no API without a request'); assert.equal(G2.HK.BRX(), null); } finally { G2.dispose(); }
}
async function pOrder(html) {
  const log = []; const reads = []; const frames = [];
  const m = mock({ readInputs: () => { reads.push(m.api.game().t); return false; }, frame: (n, t) => { frames.push(t); } }, log);
  const G = await createGame({ html, ...REQ(m) });
  try {
    const names = () => log.map(e => e[1]);
    G.T.draw(); assert.deepEqual(log.filter(e => e[0] === 'hook').map(e => [e[1], e[3]]), [['titleLines', 0], ['padOn', 0], ['draw', 3]], 'title screen: text, touch-UI gate, overlay last; draw(ctx, W, H)');
    log.length = 0; reads.length = 0; G.T.start(); G.tick(3);
    assert.deepEqual(log.map(e => [e[1], e[3]]), [['readInputs', 0], ['readInputs', 0], ['readInputs', 0]], 'once per tick, no arguments'); assert.deepEqual(reads, [1, 2, 3], 'after g.t++');
    log.length = 0; G.T.draw(); assert.deepEqual(names(), ['padOn', 'draw'], 'in a match: gate, then the overlay last');
    log.length = 0; const loop = G.HK.loopX(); const t1 = 5000, t2 = 5000 + 2 * 1000 / 60 + 1; loop(t1); loop(t2);
    const n = names(); const f = [], ixs = n.map((x, i) => x === 'frame' ? i : -1).filter(i => i >= 0); assert.equal(ixs.length, 2, 'one frame hook per loop pass'); assert.equal(ixs[0], 0, 'frame is first in the pass');
    assert.deepEqual(frames, [t1, t2], 'frame(t) receives the loop time'); assert.equal(log[0][3], 1);
    for (const [a, b] of [[ixs[0], ixs[1]], [ixs[1], n.length]]) { const pass = n.slice(a, b); assert.equal(pass[0], 'frame'); assert.deepEqual(pass.slice(-2), ['padOn', 'draw'], 'each pass ends with the gate and the overlay'); assert.ok(pass.slice(1, -2).length >= 1 && pass.slice(1, -2).every(x => x === 'readInputs'), 'ticks run between frame and draw'); }
  } finally { G.dispose(); }
}
async function pInputOrder(html) {
  let seen = []; const m = mock({ readInputs: () => { seen.push(m.api.inputs().blk); return false; } }, []);
  const G = await createGame({ html, ...REQ(m) });
  try { G.T.start(); G.tick(170); seen = []; G.setPad([7]); G.tick(1);
    assert.deepEqual(seen, [false], 'the bridge ran before legacy updated the inputs'); assert.equal(G.HK.I().blk, true, 'then legacy ran in the same tick'); G.tick(1); assert.deepEqual(seen, [false, true]); } finally { G.dispose(); }
}
async function pStrictTrue(html) {
  let swallow = true; const m = mock({ readInputs: () => swallow }, []); const G = await createGame({ html, ...REQ(m) });
  try { G.T.start(); G.tick(170); G.setPad([7]); G.tick(1); assert.equal(G.HK.I().blk, false, 'the literal true suppresses legacy for this tick');
    swallow = false; G.tick(1); assert.equal(G.HK.I().blk, true, 'legacy resumes on the next tick'); assert.ok(live(G)); assert.equal(m.counts.readInputs, G.ticks); } finally { G.dispose(); }
}
const READ_INVALID = [undefined, null, false, 0, 1, '', 'x', 'true', {}, [], NaN, Promise.resolve(true), (async () => true)()];
async function pReadInvalid(html) {
  for (const v of READ_INVALID) {
    const m = mock({ readInputs: () => v }, []);
    const got = await runScn('jab', { html, ...REQ(m), inspect: G => ({ live: live(G), ticks: G.ticks }) });
    sameBaseline('jab', got, 'with readInputs() returning ' + String(typeof v === 'object' && v !== null ? Object.prototype.toString.call(v) : v));
    assert.ok(got.info.live, 'an invalid return value does not disable the bridge'); assert.equal(m.counts.readInputs, got.info.ticks, 'the hook keeps being called on every tick');
    assert.equal(got.startTick, BASE.jab.startTick);
  }
}
const DRAW_BASE = {}; const drawBase = async name => (DRAW_BASE[name] ||= await runScn(name, { html: SUBJ, draw: true }));
const PAD_INVALID = [undefined, null, 0, 1, '', 'x', 'true', {}, [], NaN];
async function pPadInvalid(html) {
  const base = await drawBase('jab');
  for (const v of PAD_INVALID) {
    const m = mock({ padOn: () => v }, []);
    const got = await runScn('jab', { html, draw: true, ...REQ(m), inspect: G => ({ live: live(G), ticks: G.ticks }) });
    assert.equal(got.end, base.end, 'state unchanged by padOn() returning ' + String(v)); assert.equal(got.rng, base.rng);
    assert.ok(got.info.live, 'an invalid padOn() value does not disable the bridge'); assert.equal(m.counts.padOn, got.info.ticks); assert.equal(m.counts.draw, got.info.ticks, 'the other hooks keep being called'); assert.equal(m.counts.readInputs, got.info.ticks);
  }
}
const TITLE_INVALID = [undefined, null, [], {}, 'text', 5, true, [1, 2], [null], ['a', 5], ['a', 'b', 'c', 'd', 'e', 'f'], 7];
async function pTitleInvalid(html) {
  for (const v of TITLE_INVALID) {
    const m = mock({ titleLines: () => v }, []); const G = await createGame({ html, ...REQ(m) });
    try { for (let i = 0; i < 5; i++) G.T.draw();
      assert.ok(live(G), 'an invalid titleLines() value does not disable the bridge'); assert.equal(m.counts.titleLines, 5); assert.equal(m.counts.padOn, 5); assert.equal(m.counts.draw, 5, 'the other hooks keep being called'); } finally { G.dispose(); }
  }
}
async function pDrawOrder(html) {
  const mk = log => mock(markerDraw, log);
  for (const kind of ['touch', 'pad', 'end', 'title']) {
    const { log } = await screen(html, kind, { mk }); const iP = idx(log, isHook('padOn')), iD = idx(log, isHook('draw')), iT = idx(log, e => e[0] === 'touchUI');
    assert.ok(iP >= 0 && iD > iP, kind + ': padOn before the overlay'); assert.deepEqual(log[log.length - 1], MARKER, kind + ': the overlay draws last');
    assert.equal(log[log.length - 2][1], 'draw', kind + ': nothing between the draw hook and its own calls');
    if (kind === 'touch' || kind === 'end') { assert.ok(iT > iP && iT < iD, kind + ': padOn gates the touch UI, which is drawn before the overlay'); } else assert.equal(iT, -1, kind + ': no touch UI');
    if (kind === 'title') { const iBox = idx(log, isText('BOXING SIM')), iTL = idx(log, isHook('titleLines')), iL1 = idx(log, isText(LINES[0]));
      assert.ok(iBox >= 0 && iBox < iTL && iTL < iL1 && iL1 < iP, 'title: heading, then titleLines(), then the help text, then the gate'); }
  }
}
const swap = (log, map) => log.map(e => e.map(x => (typeof x === 'string' && map.has(x)) ? map.get(x) : x));
async function pTitle(html) {
  const base = canvasOnly(await baseScreen('title')); assert.ok(idx(base, isText(LINES[0])) >= 0 && idx(base, isText(LINES[3])) >= 0, 'the original help text is drawn');
  for (const v of TITLE_INVALID) { const r = await screen(html, 'title', { mk: log => mock({ titleLines: () => v }, log) });
    assert.deepEqual(canvasOnly(r.log), base, 'invalid titleLines() value ' + JSON.stringify(v) + ' falls back to the original title text'); assert.ok(r.live); }
  const r0 = await screen(html, 'title', { mk: log => mock({ titleLines: () => { throw new Error('boom'); } }, log) });
  assert.deepEqual(canvasOnly(r0.log), base, 'a throwing titleLines() still draws the original text'); assert.equal(r0.live, false, 'and drops the bridge');
  const custom = ['one', 'two', 'three', 'four']; const r4 = await screen(html, 'title', { mk: log => mock({ titleLines: () => custom }, log) });
  assert.deepEqual(canvasOnly(r4.log), swap(base, new Map(LINES.map((l, i) => [l, custom[i]]))), 'four valid lines replace only the help-line text'); assert.ok(r4.live);
  for (const arr of [['solo'], ['a', 'b', 'c', 'd', 'e']]) { const r = await screen(html, 'title', { mk: log => mock({ titleLines: () => arr }, log) });
    let from = idx(r.log, isHook('titleLines')); for (const s of arr) { from = idx(r.log, isText(s), from); assert.ok(from >= 0, 'line ' + s + ' is drawn in order'); }
    for (const l of LINES) assert.equal(idx(r.log, isText(l)), -1, 'the original help text is replaced'); assert.ok(r.live); }
}
const TOUCH_VALUES = [['undefined', undefined], ['null', null], ['0', 0], ['1', 1], ["''", ''], ["'x'", 'x'], ["'true'", 'true'], ['{}', {}], ['[]', []], ['NaN', NaN], ['true', true], ['false', false]];
async function pTouch(html) {
  assert.equal(canvasOnly(await baseScreen('touch')).filter(e => e[0] === 'touchUI').length, 1, 'original: touch UI drawn without a controller');
  assert.equal(canvasOnly(await baseScreen('pad')).filter(e => e[0] === 'touchUI').length, 0, 'original: no touch UI with a controller');
  for (const [label, v] of TOUCH_VALUES) {
    const t = await screen(html, 'touch', { mk: log => mock({ padOn: () => v }, log) }), p = await screen(html, 'pad', { mk: log => mock({ padOn: () => v }, log) });
    assert.equal(t.log.filter(e => e[0] === 'touchUI').length, v === true ? 0 : 1, 'no controller, padOn() = ' + label); assert.equal(p.log.filter(e => e[0] === 'touchUI').length, v === false ? 1 : 0, 'controller, padOn() = ' + label);
    assert.ok(t.live && p.live, 'padOn() = ' + label + ' does not disable the bridge');
  }
  const bad = { padOn: () => { throw new Error('boom'); } };
  const t = await screen(html, 'touch', { mk: log => mock(bad, log) }); assert.equal(t.log.filter(e => e[0] === 'touchUI').length, 1, 'a throwing padOn() never hides the touch UI'); assert.equal(t.live, false);
  const p = await screen(html, 'pad', { mk: log => mock(bad, log) }); assert.equal(p.log.filter(e => e[0] === 'touchUI').length, 0); assert.equal(p.live, false);
}

// ================= A. specification and identity =================
test('A1 spec: each of the six original fragments occurs exactly once, forward/reverse round-trip, and none of the new names exists in the original', () => {
  assert.equal(EDITS.length, 6); for (const [o] of EDITS) assert.equal(count(ORIG, o), 1, 'anchor: ' + o.slice(0, 50));
  assert.equal(blobSha(Buffer.from(ORIG)), ORIGINAL_INDEX_BLOB, 'the base text is the original game'); assert.equal(reverse(forward(ORIG)), ORIG); assert.equal(forward(ORIG), WIRED);
  for (const n of ['FLAGS', 'BRIDGE', 'BR', 'GAME_API', 'frameHook', 'hookDraw', 'padOn', 'titleLines', 'readInputsLegacy']) assert.ok(!new RegExp('(?<![\\w$.])' + n + '(?![\\w$])').test(ORIG), n + ' must not exist in the original');
});
test('A2 identity: index.html is the original or ONE pinned blob that equals the approved edits applied to the original, byte for byte', () => {
  assert.ok(FILE_BLOB === ORIGINAL_INDEX_BLOB || INTEGRATED_BLOBS.includes(FILE_BLOB));
  if (INTEGRATED) { assert.equal(blobSha(Buffer.from(ORIG)), ORIGINAL_INDEX_BLOB, 'reversing the pinned file gives exactly the original'); assert.equal(FILE_TEXT, WIRED, 'the pinned file is exactly original + approved edits'); }
  else assert.equal(FILE_TEXT, ORIG, 'the file is the untouched original');
  assert.equal(SUBJ, INTEGRATED ? FILE_TEXT : WIRED);
});
test('A3 scope lint: only the approved names are added, no pause / preroll / startPunch / fighter-field changes, uniform guards, strict hardening, frozen flags and API', () => {
  const ADDED = EDITS.map(e => e[1]).join('\n'); const names = [...new Set([...ADDED.matchAll(/\b(?:const|let|function)\s+([A-Za-z_$][\w$]*)/g)].map(m => m[1]))].sort();
  assert.deepEqual(names, ['BR', 'BRIDGE', 'FLAGS', 'GAME_API', 'L', 'cv', 'frameHook', 'hookDraw', 'padOn', 'q', 'r', 'readInputs', 'readInputsLegacy', 'titleLines', 'v']);
  for (const bad of [/paused/, /pausedTick/, /\bloose\b/, /\bstance\b/, /\bsid\b/, /startPunch\(f,s,/, /\.pre\b/]) assert.ok(!bad.test(ADDED), 'out of scope: ' + bad);
  assert.equal(count(SUBJ, 'function startPunch(f,s){'), 1, 'startPunch is unchanged');
  for (const n of ['readInputs', 'frameHook', 'hookDraw', 'padOn', 'titleLines']) { const line = new RegExp('function ' + n + '\\(.*').exec(SUBJ)[0]; assert.ok(line.includes('if(BR){try{') && line.includes('catch(e){BR=null}'), n + ': existence check, try/catch, drop the bridge'); }
  assert.ok(SUBJ.includes('BR.readInputs&&BR.readInputs()===true'), 'readInputs: only the literal true suppresses legacy');
  assert.ok(SUBJ.includes("if(typeof v==='boolean')return v"), 'padOn: only explicit booleans'); assert.ok(SUBJ.includes("Array.isArray(r)&&r.length>0&&r.length<=5&&r.every(x=>typeof x==='string')"), 'titleLines: 1-5 strings only');
  assert.ok(/^let GAME_API=null;$/m.test(SUBJ), 'GAME_API is a top-level identifier'); assert.equal(count(SUBJ, 'if(BRIDGE){GAME_API=Object.freeze({apiVersion:1,'), 1, 'the API is built only when the bridge is requested and is frozen');
  assert.ok(SUBJ.includes('const FLAGS=Object.freeze((()=>{'), 'FLAGS is frozen'); assert.equal(count(SUBJ, 'BRIDGE.create(GAME_API)||null'), 1);
});

// ================= B. flags =================
test('B1 flags: parsing and precedence matrix; the bridge is fetched and created only when requested, and ?legacyinput=1 always wins', () => pFlags(SUBJ));
test('B2 API: FLAGS and GAME_API are frozen, GAME_API is the top-level identifier handed to create(), and it is not built unless requested', () => pApi(SUBJ));

// ================= C. hook order =================
test('C1 order: frame first in the loop pass, readInputs once per tick right after g.t++, then titleLines, padOn and draw(ctx, W, H) last', () => pOrder(SUBJ));
test('C2 order: the bridge reads input before the legacy reader in the same tick, and legacy is the fallback', () => pInputOrder(SUBJ));

// ================= D. canvas-command parity (commands, order and arguments - NOT pixels) =================
function diffLines(a, b) {
  const A = a.split('\n'), Bn = b.split('\n'), n = A.length, m = Bn.length; const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === Bn[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const removed = [], added = []; let i = 0, j = 0;
  while (i < n && j < m) { if (A[i] === Bn[j]) { i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) removed.push(A[i++]); else added.push(Bn[j++]); }
  while (i < n) removed.push(A[i++]); while (j < m) added.push(Bn[j++]); return { removed, added };
}
test('D1 static text: every original line survives unchanged except the four lines the edits touch, and those differ only by the spliced tokens', () => {
  const { removed, added } = diffLines(ORIG, SUBJ);
  assert.equal(removed.length, 4, 'only four original lines are touched: ' + removed.map(l => l.slice(0, 40)).join(' | ')); assert.equal(added.length, 17);
  const expectAdded = r => r === 'function readInputs(){' ? null : r.includes('last=t;acc+=dt;') ? r.replace('last=t;acc+=dt;', 'last=t;frameHook(t);acc+=dt;') : r === "if(!pad.on&&g.phase!=='title'){touchUI()}" ? "if(!padOn()&&g.phase!=='title'){touchUI()}" : r.startsWith("const L=['Square jab") ? r.replace("const L=['Square jab", "const L=titleLines()||['Square jab") : undefined;
  for (const r of removed) { const e = expectAdded(r); assert.notEqual(e, undefined, 'unexpected original line changed: ' + r.slice(0, 60)); if (e) assert.ok(added.includes(e), 'the edited line differs only by the spliced token: ' + r.slice(0, 60)); }
  assert.ok(added.includes('hookDraw();'));
  for (const kept of ["if(showDbg)dbg();", "if(g.phase==='title')title();", "if(testMode)testScr();", 'function touchUI(){']) assert.ok(SUBJ.includes(kept) && diffLines(ORIG, SUBJ).removed.every(l => l !== kept), kept);
});
test('D2 canvas commands: with no bridge, the real inert bridge, a bridge without hooks and a bridge whose hooks return nothing, every screen issues exactly the original canvas calls', async () => {
  const cfgs = [['no bridge', {}], ['real inert bridge', { game: { query: 'newinput=1' } }], ['mock without any hook', { mk: log => mock({ readInputs: null, frame: null, draw: null, padOn: null, titleLines: null }, log) }], ['mock hooks returning nothing', { mk: log => mock({}, log) }]];
  for (const kind of ['title', 'touch', 'pad', 'end']) {
    const base = canvasOnly(await baseScreen(kind)); assert.ok(base.length > 20 && idx(base, e => e[1] === 'fillText') >= 0, kind + ': the baseline stream is not vacuous');
    for (const [label, o] of cfgs) { const r = await screen(SUBJ, kind, o); assert.deepEqual(canvasOnly(r.log), base, kind + ' / ' + label); if (o.mk || o.game) assert.ok(r.live, kind + ' / ' + label + ': bridge stays live'); }
  }
});
test('D3 draw ordering: padOn() gates the touch UI, the draw hook issues its commands last, and titleLines() sits between the heading and the help text', () => pDrawOrder(SUBJ));
test('D4 title fallback: any invalid titleLines() value gives the original title text; valid 1-5 string arrays replace only the help lines', () => pTitle(SUBJ));
test('D5 touch controls: only an explicit boolean from padOn() changes the touch UI; invalid values and exceptions never hide it', () => pTouch(SUBJ));

// ================= E. failure and fallback =================
async function drive(G, extra = 0) {
  for (let i = 0; i < 4; i++) G.T.draw(); G.T.start(); const loop = G.HK.loopX(); for (let i = 0; i < 6; i++) loop(5000 + i * 40); G.tick(30, { draw: true });
  for (let i = 0; i < extra; i++) { loop(6000 + i * 20); G.tick(1, { draw: true }); }
}
test('E1 exception: a synchronous throw in any hook, on its 1st or 3rd call, drops the bridge exactly once', async () => {
  for (const hook of HOOKS) for (const N of [1, 3]) {
    const m = mock({ [hook]: n => { if (n === N) throw new Error('boom ' + hook); return hook === 'readInputs' ? false : undefined; } }, []); const G = await createGame({ html: SUBJ, ...REQ(m) });
    try { await drive(G); assert.equal(m.counts[hook], N, hook + ' is called exactly ' + N + ' time(s)'); assert.equal(live(G), false, hook + ' threw, so the bridge is dropped'); } finally { G.dispose(); }
  }
});
test('E2 no repeated invocation: after a failure no hook is called again and nothing is re-created or re-fetched', async () => {
  for (const hook of HOOKS) {
    const m = mock({ [hook]: n => { throw new Error('boom ' + hook); } }, []); const G = await createGame({ html: SUBJ, ...REQ(m) });
    try { const loads0 = m.loads; assert.ok(loads0 > 0, 'the bridge was fetched at startup'); await drive(G); const snap = { ...m.counts }; await drive(G, 100);
      assert.deepEqual(m.counts, snap, hook + ': no hook is invoked after the failure'); assert.equal(m.creates, 1, 'created once'); assert.equal(m.loads, loads0, 'never fetched again'); assert.equal(live(G), false); } finally { G.dispose(); }
  }
});
const loopRun = async m => { const G = await createGame({ html: SUBJ, ...(m ? REQ(m) : {}) }); try { G.T.start(); const loop = G.HK.loopX(); for (let i = 0; i < 20; i++) loop(5000 + i * 17); return { d: G.digest(), rng: G.rngCount(), live: live(G) }; } finally { G.dispose(); } };
test('E3 legacy continues: an exception in readInputs() on the very tick of an input still lets legacy read it in the same tick; other hooks failing never change state', async () => {
  for (const name of ['jab', 'power', 'bufLastWins', 'touchPunch', 'sidestepJab']) {
    const N = 170 + BASE[name].startTick; assert.ok(BASE[name].startTick > 0, name);
    const m = mock({ readInputs: n => { if (n === N) throw new Error('boom'); return false; } }, []);
    const got = await runScn(name, { ...REQ(m), inspect: G => live(G) });
    sameBaseline(name, got, 'readInputs() throwing on the input tick'); assert.equal(got.startTick, BASE[name].startTick, 'the input registered on its original tick'); assert.equal(m.counts.readInputs, N); assert.equal(got.info, false);
  }
  const base = await drawBase('jab');
  for (const hook of ['draw', 'padOn']) { const m = mock({ [hook]: () => { throw new Error('boom'); } }, []); const got = await runScn('jab', { draw: true, ...REQ(m), inspect: G => live(G) });
    assert.equal(got.end, base.end, hook + ' throwing leaves state alone'); assert.equal(got.rng, base.rng); assert.equal(got.info, false); assert.equal(m.counts[hook], 1); }
  const a = await loopRun(null), m2 = mock({ frame: () => { throw new Error('boom'); } }, []), b = await loopRun(m2);
  assert.equal(b.d, a.d, 'frame() throwing leaves state alone'); assert.equal(b.rng, a.rng); assert.equal(b.live, false); assert.equal(m2.counts.frame, 1);
});
test('E4 missing optional hooks: a bridge lacking any hook, or all of them, is never dropped and changes nothing', async () => {
  const base = await drawBase('jab'); const cases = [...HOOKS.map(k => [k, mock({ [k]: null }, [])]), ['empty object', mock({ create: () => ({}) }, [])], ['ready only', mock({ create: () => ({ ready: true }) }, [])]];
  for (const [label, m] of cases) { const got = await runScn('jab', { draw: true, ...REQ(m), inspect: G => ({ live: live(G), ticks: G.ticks }) });
    assert.equal(got.end, base.end, label); assert.equal(got.rng, base.rng); assert.ok(got.info.live, label + ' stays live');
    for (const h of ['readInputs', 'draw', 'padOn']) assert.equal(m.counts[h], HOOKS.includes(label) ? (h === label ? 0 : got.info.ticks) : 0, label + ' / ' + h); }
});
test('E5a invalid readInputs() values: anything other than the literal true runs legacy in the same tick and never disables the bridge', () => pReadInvalid(SUBJ));
test('E5b invalid padOn() values: the bridge stays live, other hooks keep running, and state is untouched', () => pPadInvalid(SUBJ));
test('E5c invalid titleLines() values: the bridge stays live and the other hooks keep running', () => pTitleInvalid(SUBJ));
test('E5d literal true: suppresses legacy input for exactly that tick, then legacy resumes and the bridge stays live', () => pStrictTrue(SUBJ));
test('E6 load and create failures: a missing import, a module without create(), create() returning nothing or throwing, and odd values all leave the legacy game identical to the original', async () => {
  const bad = new Error('create exploded');
  const cases = [['bridge file unavailable', { bridge: 'fail' }, false], ['module without create', { bridge: 'mock', mockBridge: {} }, false], ['module is null', { bridge: 'mock', mockBridge: null }, false],
    ['create() returns null', { bridge: 'mock', mockBridge: { create: () => null } }, false], ['create() returns undefined', { bridge: 'mock', mockBridge: { create: () => undefined } }, false], ['create() returns 0', { bridge: 'mock', mockBridge: { create: () => 0 } }, false],
    ['create() throws', { bridge: 'mock', mockBridge: { create() { throw bad; } } }, false], ['create() returns 5', { bridge: 'mock', mockBridge: { create: () => 5 } }, true], ['create() returns a string', { bridge: 'mock', mockBridge: { create: () => 'x' } }, true], ['create() returns true', { bridge: 'mock', mockBridge: { create: () => true } }, true]];
  for (const [label, o, expectLive] of cases) for (const name of ['jab', 'touchPunch']) { const got = await runScn(name, { query: 'newinput=1', ...o, inspect: G => live(G) }); sameBaseline(name, got, label); assert.equal(got.info, expectLive, label); }
});
test('E7 async contract: hooks are synchronous; a returned Promise is an invalid value (legacy runs), and a Promise that rejects later is not observed, so the bridge is not dropped for it', async () => {
  for (const make of [() => async () => true, () => () => Promise.resolve(true), () => () => { const p = Promise.reject(new Error('late')); p.catch(() => {}); return p; }]) {
    const m = mock({ readInputs: make() }, []); const G = await createGame({ html: SUBJ, ...REQ(m) });
    try { G.T.start(); G.tick(170); G.setPad([7]); G.tick(1); assert.equal(G.HK.I().blk, true, 'a Promise is not the literal true: legacy ran in the same tick'); assert.ok(live(G)); assert.equal(m.counts.readInputs, G.ticks); } finally { G.dispose(); }
  }
  const late = () => { const p = Promise.reject(new Error('late')); p.catch(() => {}); return p; };
  const m = mock({ frame: late, draw: late, padOn: late, titleLines: late }, []); const G = await createGame({ html: SUBJ, ...REQ(m) });
  try { await drive(G); assert.ok(live(G), 'rejections are not observed by the synchronous guard'); for (const h of ['frame', 'draw', 'padOn', 'titleLines']) assert.ok(m.counts[h] > 3, h + ' keeps being called'); } finally { G.dispose(); }
});

// ================= F. simulation-state parity (per-tick state and random-call counts; says nothing about what is drawn) =================
test('F1 state parity, legacy modes: the 31 original scenarios in ?legacyinput=1 and in both-flags mode match the recorded per-tick chains, and the bridge is never fetched', async () => {
  for (const name of ORIGINAL_31) for (const o of [{ legacy: true }, { legacy: true, query: 'newinput=1' }]) {
    const m = mock({}, []); const got = await runScn(name, { ...o, bridge: 'mock', mockBridge: m.mod }); sameBaseline(name, got, JSON.stringify(o)); assert.equal(m.loads, 0, name + ': not fetched'); assert.equal(m.creates, 0); }
});
test('F2 state parity, real bridge: all 48 scenarios under ?newinput=1 with the real inert bridge match the recorded per-tick chains', async () => {
  assert.equal(ALL_48.length, 48);
  for (const name of ALL_48) { const got = await runScn(name, { query: 'newinput=1', inspect: G => live(G) }); sameBaseline(name, got, 'real bridge'); assert.equal(got.info, true, name + ': the real bridge is live'); }
});
test('F3 state parity under rendering: with draw() running every tick, original and wired games have identical state chains and random-call counts (hooks add no state and no random calls)', async () => {
  for (const name of ['jab', 'touchPunch', 'clinchPush', 'aiSpam']) {
    const a = await runScn(name, { html: ORIG, draw: true }); for (const o of [{}, { query: 'newinput=1' }]) { const b = await runScn(name, { html: SUBJ, draw: true, ...o }); assert.equal(b.cp, a.cp, name + ' ' + JSON.stringify(o)); assert.equal(b.end, a.end); assert.equal(b.rng, a.rng, name + ': random calls'); } }
});

// ================= G. reversal and mutation protection =================
const REMOVALS = [
  ['hook 1 (flags and conditional import)', "const BRIDGE=FLAGS.newin&&!FLAGS.legacy?await import('./input-bridge.js').catch(()=>null):null;", 'const BRIDGE=null;', [pFlags]],
  ['hook 2 (readInputs wrapper)', 'function readInputs(){if(BR){try{if(BR.readInputs&&BR.readInputs()===true)return}catch(e){BR=null}}readInputsLegacy()}', 'function readInputs(){readInputsLegacy()}', [pOrder, pInputOrder]],
  ['hook 3 (frame)', 'last=t;frameHook(t);acc+=dt;', 'last=t;acc+=dt;', [pOrder]],
  ['hook 4 (padOn)', "if(!padOn()&&g.phase!=='title'){touchUI()}", "if(!pad.on&&g.phase!=='title'){touchUI()}", [pDrawOrder, pTouch]],
  ['hook 5 (draw)', 'if(showDbg)dbg();\nhookDraw();\n}', 'if(showDbg)dbg();\n}', [pDrawOrder, pOrder]],
  ['hook 6 (titleLines)', "const L=titleLines()||['Square jab", "const L=['Square jab", [pDrawOrder, pTitle]],
  ['hook 7 (API and create)', 'try{BR=BRIDGE.create(GAME_API)||null}catch(e){BR=null}', '', [pFlags, pApi]],
];
for (const [name, from, to, probes] of REMOVALS) test('G1 removal: ' + name + ' is detected', async () => {
  const mutant = mutate(SUBJ, from, to); assert.notEqual(mutant, SUBJ);
  for (const p of probes) await assert.rejects(() => p(mutant), undefined, name + ' must be caught by ' + p.name);
});
const WRAP = 'function readInputs(){if(BR){try{if(BR.readInputs&&BR.readInputs()===true)return}catch(e){BR=null}}readInputsLegacy()}';
const ORDER_MUTANTS = [
  ['frameHook runs after the tick loop instead of before it', html => mutate(mutate(html, 'last=t;frameHook(t);acc+=dt;', 'last=t;acc+=dt;'), 'if(n===4)acc=0;draw()', 'if(n===4)acc=0;frameHook(t);draw()'), [pOrder]],
  ['hookDraw runs before the touch-UI gate', html => mutate(html, "if(!padOn()&&g.phase!=='title'){touchUI()}\nif(showDbg)dbg();\nhookDraw();", "hookDraw();\nif(!padOn()&&g.phase!=='title'){touchUI()}\nif(showDbg)dbg();"), [pDrawOrder]],
  ['the legacy reader runs before the bridge', html => mutate(html, WRAP, 'function readInputs(){readInputsLegacy();if(BR){try{if(BR.readInputs&&BR.readInputs()===true)return}catch(e){BR=null}}}'), [pInputOrder]],
  ['hookDraw is moved out of draw() into the loop', html => mutate(mutate(html, 'if(showDbg)dbg();\nhookDraw();\n}', 'if(showDbg)dbg();\n}'), 'if(n===4)acc=0;draw()', 'if(n===4)acc=0;draw();hookDraw()'), [pDrawOrder]],
];
for (const [name, make, probes] of ORDER_MUTANTS) test('G2 order: ' + name + ' is detected', async () => {
  const mutant = make(SUBJ); assert.notEqual(mutant, SUBJ);
  for (const p of probes) await assert.rejects(() => p(mutant), undefined, name + ' must be caught by ' + p.name);
});
const HARDENING = [
  ['readInputs() reverted to any truthy value', 'BR.readInputs&&BR.readInputs()===true', 'BR.readInputs&&BR.readInputs()', pReadInvalid],
  ['padOn() reverted to any defined value', "if(typeof v==='boolean')return v", 'if(v!==undefined)return !!v', pTouch],
  ['titleLines() reverted to any array', "Array.isArray(r)&&r.length>0&&r.length<=5&&r.every(x=>typeof x==='string')", 'Array.isArray(r)', pTitle],
];
for (const [name, from, to, designated] of HARDENING) test('G3 hardening reversal: ' + name + ' is detected, independently of the other two hardenings', async () => {
  const mutant = mutate(SUBJ, from, to);
  for (const p of [pReadInvalid, pTouch, pTitle]) { if (p === designated) await assert.rejects(() => p(mutant), undefined, name + ' must be caught by ' + p.name); else await p(mutant); }
});
test('G4 reversal: removing every approved edit from the subject gives exactly the original game', () => { assert.equal(reverse(SUBJ), ORIG); assert.equal(blobSha(Buffer.from(reverse(SUBJ))), ORIGINAL_INDEX_BLOB); });
