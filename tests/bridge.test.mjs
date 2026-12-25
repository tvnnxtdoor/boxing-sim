// tests/bridge.test.mjs - Stage 2B CP2b: the bridge is inert, closed, and fails safe.
// Nothing here changes index.html. While index.html is the original game, the "wired" tests build a CP2c-style wiring IN MEMORY from it;
// once ONE explicitly pinned integrated blob is listed in INTEGRATED_BLOBS they use the real file unchanged. Either way they prove the
// inert bridge cannot change gameplay and that every failure path falls back to the legacy input.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, existsSync, readdirSync, rmSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { createGame, recorder, SCENARIOS, GAME_PATH, BRIDGE_PATH } from './harness.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const blobSha = buf => createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${buf.length}\0`), buf])).digest('hex');
const ORIGINAL_INDEX_BLOB = 'c727556c3859208b103e72ef7ffbf56d0b4c14f4';
const INTEGRATED_BLOBS = ['5d6078461f045d90fb3a8aafc9e6a55857b29c82'];  // append the approved integrated index.html blob here AND in tests/parity.test.mjs (empty = only the original is accepted)
const GAME_BLOB = blobSha(readFileSync(GAME_PATH));
const INTEGRATED = INTEGRATED_BLOBS.includes(GAME_BLOB);
const BRIDGE_SRC = readFileSync(BRIDGE_PATH, 'utf8');
const EXPECTED_API = ['apiVersion', 'flags', 'game', 'inputs', 'pad', 'size', 'camMode', 'setCamMode', 'setCamLabel', 'guardIdx', 'setGuardIdx', 'guardName',
  'spec', 'pickMC', 'startPunch', 'fx', 'tryClinch', 'tryPush', 'startSide', 'startPivot', 'tryTaunt', 'clinchPunch', 'pointers', 'held', 'buttons', 'touchAct', 'ctx', 'txt'];
const EXPECTED_EXPORTS = ['API_VERSION', 'BRIDGE_VERSION', 'HANDLER_EXPORTS', 'REQUIRED_API', 'create', 'lastError', 'validateApi', 'validateHandler'];
const HOOK_KEYS = ['apiVersion', 'draw', 'frame', 'padOn', 'readInputs', 'ready', 'status', 'titleLines', 'version'];

// Loads a byte-identical copy of input-bridge.js as .mjs next to a handler of our choosing (portable across Node versions, and lets us break the handler).
async function loadCopy(handler = 'real') {
  const dir = mkdtempSync(join(tmpdir(), 'bridge-'));
  writeFileSync(join(dir, 'input-bridge.mjs'), BRIDGE_SRC);
  if (handler === 'real') copyFileSync(join(ROOT, 'input.mjs'), join(dir, 'input.mjs'));
  else if (handler === 'syntax') writeFileSync(join(dir, 'input.mjs'), 'export const = ;');
  else if (handler === 'empty') writeFileSync(join(dir, 'input.mjs'), 'export const unrelated = 1;');
  try { return { mod: await import(pathToFileURL(join(dir, 'input-bridge.mjs')).href), dir }; } finally { /* dir removed by caller */ }
}
const loadReal = await loadCopy('real');
const B = loadReal.mod;
const HANDLER = await import(pathToFileURL(join(ROOT, 'input.mjs')).href);

const noop = () => {};
const makeApi = (over = {}) => { const api = {}; for (const [n, kind] of B.REQUIRED_API) api[n] = kind === 'fn' ? noop : kind === 'num' ? 1 : {};
  api.flags = { legacy: false, newin: true, preroll: null }; return Object.assign(api, over); };
const without = name => { const a = makeApi(); delete a[name]; return a; };
const recordingApi = () => { const log = [], plain = makeApi();
  for (const k of Object.keys(plain)) if (typeof plain[k] === 'function') plain[k] = (...a) => { log.push(['call', k]); };
  const api = new Proxy(plain, { get(t, k) { log.push(['get', String(k)]); return t[k]; }, set() { log.push(['set']); return true; }, deleteProperty() { log.push(['delete']); return true; }, defineProperty() { log.push(['define']); return true; } });
  return { api, log }; };

// ---- 1. module contract
test('contract: the bridge exports exactly the documented names and a closed, labelled API list', () => {
  assert.deepEqual(Object.keys(B).sort(), EXPECTED_EXPORTS);
  assert.deepEqual(B.REQUIRED_API.map(r => r[0]), EXPECTED_API, 'any change to the API must also change this test');
  assert.equal(new Set(B.REQUIRED_API.map(r => r[0])).size, B.REQUIRED_API.length);
  for (const [, kind, cp] of B.REQUIRED_API) { assert.ok(['fn', 'num', 'obj'].includes(kind)); assert.match(cp, /^CP[2-7]$/, 'every member names the checkpoint that first needs it'); }
  assert.ok(Object.isFrozen(B.REQUIRED_API) && Object.isFrozen(B.HANDLER_EXPORTS));
  assert.equal(B.API_VERSION, 1); assert.equal(B.BRIDGE_VERSION, 'stage2b-cp2b-inert');
});

test('source hygiene: one import (the handler), no globals, no timers, no member writes, no dynamic code', () => {
  const code = BRIDGE_SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')
    .replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g, '""');
  assert.deepEqual(code.match(/\bimport\b/g), ['import'], 'exactly one import');
  assert.match(BRIDGE_SRC, /^import \* as IM from '\.\/input\.mjs';$/m);
  assert.ok(!/\bimport\s*\(/.test(code) && !/\bexport\s+default\b/.test(code));
  assert.ok(!/\b(window|document|navigator|localStorage|sessionStorage|location|requestAnimationFrame|cancelAnimationFrame|setTimeout|setInterval|queueMicrotask|addEventListener|fetch|XMLHttpRequest|performance|Date|Math|globalThis|self|top)\b/.test(code), 'no environment access');
  assert.ok(!/\b(eval|Function|with)\b/.test(code), 'no dynamic code');
  assert.ok(!/[\w\])]\s*\.\s*\w+\s*(?:[-+*\/%|&^]|\*\*|\?\?|\|\||&&|<<|>>>?)?=(?!=)/.test(code), 'no assignment to any member');
  assert.ok(!/(\+\+|--)\s*\w+\s*\.|\w+\s*\.\s*\w+\s*(\+\+|--)/.test(code), 'no member increments');
  assert.ok(BRIDGE_SRC.length < 8000, 'the inert bridge stays small');
});

// ---- 2. API validation (results are reported in the summary)
test('API validation: a complete API is accepted and returns the frozen inert hook object', () => {
  const r = B.create(makeApi()); assert.ok(r); assert.equal(B.lastError(), null);
  assert.deepEqual(Object.keys(r).sort(), HOOK_KEYS); assert.ok(Object.isFrozen(r));
  assert.equal(B.create(makeApi()), r, 'the same inert object every time');
  assert.equal(B.create(makeApi({ flags: { legacy: false, newin: true, preroll: 3 } })) !== null, true);
});
test('API validation: every missing member is rejected and named', () => {
  for (const name of EXPECTED_API) { assert.equal(B.create(without(name)), null, name); assert.match(B.lastError(), new RegExp('missing ' + name + '\\b'), name); }
});
test('API validation: every member of the wrong kind is rejected', () => {
  for (const [name, kind] of B.REQUIRED_API) { const bad = kind === 'fn' ? 'text' : kind === 'num' ? 'text' : null; assert.equal(B.create(makeApi({ [name]: bad })), null, name); assert.match(B.lastError(), new RegExp(name)); }
});
test('API validation: extra members, wrong version, bad flags and non-objects are rejected', () => {
  assert.equal(B.create(makeApi({ secret: noop })), null); assert.match(B.lastError(), /unexpected member secret/);
  assert.equal(B.create(makeApi({ apiVersion: 2 })), null); assert.match(B.lastError(), /apiVersion/);
  for (const flags of [{ legacy: 'no', newin: true, preroll: null }, { legacy: false, newin: 1, preroll: null }, { legacy: false, newin: true, preroll: 1 }, { legacy: false, newin: true, preroll: '2' }, { legacy: false, newin: true }]) assert.equal(B.create(makeApi({ flags })), null, JSON.stringify(flags));
  for (const bad of [null, undefined, 5, 'api', true]) assert.equal(B.create(bad), null);
  assert.equal(B.create([]), null);
});
test('API validation: a hostile API (throwing getters or traps) returns null and never throws', () => {
  const boom = new Proxy({}, { get() { throw new Error('boom-get'); }, has() { throw new Error('boom-has'); }, ownKeys() { throw new Error('boom-keys'); } });
  assert.equal(B.create(boom), null); assert.match(B.lastError(), /boom/);
  const lazy = makeApi(); Object.defineProperty(lazy, 'game', { get() { throw new Error('boom-member'); }, enumerable: true });
  assert.equal(B.create(lazy), null); assert.match(B.lastError(), /boom-member/);
});
test('API validation: validation reads members but never calls or writes anything', () => {
  const { api, log } = recordingApi(); assert.ok(B.create(api));
  assert.deepEqual(log.filter(e => e[0] !== 'get'), [], JSON.stringify(log.filter(e => e[0] !== 'get')));
});

// ---- 3. handler validation and import failure
test('handler validation: the real input.mjs passes; every missing or mistyped export makes create() return null', () => {
  assert.deepEqual(B.validateHandler(HANDLER), []); assert.ok(B.create(makeApi(), HANDLER));
  for (const [name, type] of B.HANDLER_EXPORTS) {
    const missing = { ...HANDLER }; delete missing[name]; assert.equal(B.create(makeApi(), missing), null, name); assert.match(B.lastError(), new RegExp('missing export ' + name));
    const wrong = { ...HANDLER, [name]: type === 'function' ? {} : () => 1 }; assert.equal(B.create(makeApi(), wrong), null, name); assert.match(B.lastError(), new RegExp(name));
  }
  assert.equal(B.create(makeApi(), {}), null); assert.equal(B.create(makeApi(), null), null);
  assert.equal(B.create(makeApi(), new Proxy({}, { get() { throw new Error('boom-handler'); } })), null); assert.match(B.lastError(), /boom-handler/);
});
test('handler import failure: a missing or broken input.mjs makes the module import reject (the game then keeps legacy input)', async () => {
  const dirs = [];
  try {
    for (const mode of ['none', 'syntax']) { const probe = mkdtempSync(join(tmpdir(), 'bridge-')); dirs.push(probe); writeFileSync(join(probe, 'input-bridge.mjs'), BRIDGE_SRC); if (mode === 'syntax') writeFileSync(join(probe, 'input.mjs'), 'export const = ;');
      await assert.rejects(import(pathToFileURL(join(probe, 'input-bridge.mjs')).href), undefined, mode); }
    const empty = await loadCopy('empty'); dirs.push(empty.dir);
    assert.equal(empty.mod.create(makeApi()), null, 'a handler that loads but lacks the exports fails safe at create()'); assert.match(empty.mod.lastError(), /missing export InputHandler/);
    const ok = await loadCopy('real'); dirs.push(ok.dir); assert.ok(ok.mod.create(makeApi()));
  } finally { for (const d of dirs) rmSync(d, { recursive: true, force: true }); rmSync(loadReal.dir, { recursive: true, force: true }); }
});
test('the real input-bridge.js file imports directly (needs Node 20.19+ or 22.7+ unless a package.json sets "type": "module")', async () => {
  const m = await import(pathToFileURL(BRIDGE_PATH).href); assert.deepEqual(Object.keys(m).sort(), EXPECTED_EXPORTS); assert.ok(m.create(makeApi()), process.version);
});

// ---- 4. inertness
test('inert: importing the bridge touches no environment, and no hook reads or changes the API, the game or the page', async () => {
  const names = ['window', 'document', 'navigator', 'localStorage', 'location', 'requestAnimationFrame', 'addEventListener', 'setTimeout', 'setInterval', 'fetch'];
  const touched = [], saved = {}, before = Object.keys(globalThis).sort();
  for (const n of names) { saved[n] = Object.getOwnPropertyDescriptor(globalThis, n); const orig = saved[n] ? (saved[n].get ? saved[n].get.call(globalThis) : saved[n].value) : undefined;
    Object.defineProperty(globalThis, n, { configurable: true, get() { touched.push(n); return orig; }, set() { touched.push('set ' + n); } }); }
  let dir;
  try {
    const fresh = await loadCopy('real'); dir = fresh.dir;
    const { api, log } = recordingApi(); const hooks = fresh.mod.create(api); assert.ok(hooks);
    log.length = 0;
    const fakeCtx = new Proxy({}, { get() { touched.push('ctx get'); return noop; }, set() { touched.push('ctx set'); return true; } });
    assert.equal(hooks.readInputs(), false); assert.equal(hooks.readInputs(1, 2, 3), false); assert.equal(hooks.frame(16.7), undefined); assert.equal(hooks.draw(fakeCtx, 800, 400), undefined);
    assert.equal(hooks.padOn(), undefined); assert.equal(hooks.titleLines(), null); assert.deepEqual(hooks.status(), { mode: 'inert', active: false });
    assert.deepEqual(log, [], 'hooks never touch the API');
    assert.throws(() => { hooks.readInputs = () => true; }, TypeError); assert.throws(() => { hooks.extra = 1; }, TypeError); assert.throws(() => { hooks.status().active = true; }, TypeError);
  } finally {
    for (const n of names) { if (saved[n]) Object.defineProperty(globalThis, n, saved[n]); else delete globalThis[n]; }
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
  assert.deepEqual(touched, [], 'no environment access: ' + touched.join(','));
  assert.deepEqual(Object.keys(globalThis).sort(), before, 'no new globals');
});

// ---- 5. wired into the real game (in memory): the inert bridge cannot change gameplay, and every failure falls back to legacy
const CV = "const cv=document.getElementById('c'),ctx=cv.getContext('2d');";
const T_ANCHOR = 'window.__t={pose:pose,';
const FLAGS_CODE = `const Q=new URLSearchParams(location.search);const FLAGS={legacy:Q.get('legacyinput')==='1',newin:Q.get('newinput')==='1',preroll:['0','2','3'].includes(Q.get('preroll'))?+Q.get('preroll'):null};
const BRIDGE=FLAGS.newin&&!FLAGS.legacy?await import('./input-bridge.js').catch(()=>null):null;let BR=null;`;
const API_CODE = `function readInputs(){if(BR&&BR.readInputs){try{if(BR.readInputs())return}catch(e){BR=null}}readInputsLegacy()}
const GAME_API={apiVersion:1,flags:FLAGS,game:()=>g,inputs:()=>I,pad:()=>pad,size:()=>({W:W,H:H}),camMode:()=>camMode,setCamMode:v=>{camMode=v},setCamLabel:v=>{camLabelT=v},guardIdx:()=>pGuard,setGuardIdx:v=>{pGuard=v},guardName:i=>GUARDS[i].n,spec:spx,pickMC:pickMC,startPunch:startPunch,fx:fx,tryClinch:tryClinch,tryPush:tryPush,startSide:startSide,startPivot:startPivot,tryTaunt:tryTaunt,clinchPunch:clinchPunch,pointers:()=>ptrs,held:()=>held,buttons:()=>BTN,touchAct:touchAct,ctx:()=>ctx,txt:txt};
if(BRIDGE){try{BR=BRIDGE.create(GAME_API)}catch(e){BR=null}}
`;
const once = (s, a) => { assert.equal(s.split(a).length, 2, 'anchor must appear exactly once: ' + a.slice(0, 40)); };
const wire = () => { const html = readFileSync(GAME_PATH, 'utf8');
  if (INTEGRATED) return html;  // the pinned integrated file is used exactly as committed
  assert.equal(GAME_BLOB, ORIGINAL_INDEX_BLOB, 'index.html is neither the original nor an explicitly pinned integrated blob: ' + GAME_BLOB);
  once(html, CV); once(html, 'function readInputs(){'); once(html, T_ANCHOR);
  return html.replace(CV, () => FLAGS_CODE + CV).replace('function readInputs(){', () => 'function readInputsLegacy(){').replace(T_ANCHOR, () => API_CODE + T_ANCHOR); };
const counting = ({ create = null, read = null } = {}) => { const c = { creates: 0, reads: 0, hooks: null };
  c.module = { create(api) { c.creates++; if (create) return create(api, B); const h = B.create(api); if (!h) return h; c.hooks = h; return { ...h, readInputs() { c.reads++; return read ? read() : h.readInputs(); } }; } }; return c; };
const SUBSET = ['jab', 'power', 'clinchPush', 'dpad', 'bufLastWins', 'touchPunch'];
// Same as the harness's runScenario, but forwards bridge options (runScenario does not).
async function runWired(name, opts = {}) {
  const def = SCENARIOS[name]; const G = await createGame({ seed: def.seed ?? 1, noAI: !def.ai, ...opts });
  try { const r = recorder(G, def.every || 10); def.run(G, r); return { chain: { n: G.ticks, cp: G.cp.slice(), end: G.chain }, rng: G.rngCount(), punches: r.punches.join(' ') }; } finally { G.dispose(); }
}
const plainCache = {}; const plain = async n => (plainCache[n] ||= await runWired(n));
const sameAsPlain = async (name, opts) => { const a = await plain(name), b = await runWired(name, opts); assert.equal(b.chain.end, a.chain.end, name); assert.deepEqual(b.chain.cp, a.chain.cp, name); assert.equal(b.rng, a.rng, name + ' random calls'); assert.equal(b.chain.n, a.chain.n); return b; };

test('wired: the bridge is created only for ?newinput=1 without ?legacyinput=1, and validates against the real game API', async () => {
  const html = wire();
  for (const [query, legacy, expectCreate] of [['', false, 0], ['legacyinput=1', true, 0], ['newinput=1', false, 1], ['newinput=1', true, 0]]) {
    const c = counting(); const G = await createGame({ html, query, legacy, bridge: 'mock', mockBridge: c.module });
    try { assert.equal(c.creates, expectCreate, `query=${query} legacy=${legacy}`); assert.equal(G.HK.BRX() !== null, expectCreate === 1);
      if (expectCreate) { assert.equal(B.lastError(), null); assert.deepEqual(Object.keys(G.HK.APIX()).sort(), [...EXPECTED_API].sort(), 'the real game API is exactly the closed list'); } } finally { G.dispose(); }
  }
});
test('wired: the real game API members behave (state accessors return the live objects; nothing is called that has side effects)', async () => {
  const c = counting(); const G = await createGame({ html: wire(), query: 'newinput=1', bridge: 'mock', mockBridge: c.module });
  try { G.T.start(); G.tick(170); const api = G.HK.APIX();
    assert.equal(api.game(), G.g()); assert.equal(api.inputs(), G.HK.I()); assert.equal(api.pad(), G.HK.pad()); assert.equal(api.pointers(), G.HK.ptrs()); assert.equal(api.held(), G.HK.held()); assert.equal(api.buttons(), G.HK.BTN());
    assert.deepEqual(api.size(), { W: G.HK.W(), H: G.HK.H() }); assert.equal(api.camMode(), 0); assert.equal(api.guardIdx(), 0); assert.equal(typeof api.guardName(0), 'string');
    assert.deepEqual(api.flags, { legacy: false, newin: true, preroll: null }); assert.equal(typeof api.spec('lead', 'straight', 'head', false, false).cost, 'number');
  } finally { G.dispose(); }
});
for (const [label, query, legacy, make] of [
  ['default mode', '', false, () => counting()],
  ['?legacyinput=1', 'legacyinput=1', true, () => counting()],
  ['?newinput=1 with the inert bridge (its readInputs is called every tick and always declines)', 'newinput=1', false, () => counting()],
  ['?newinput=1&legacyinput=1 (legacy wins)', 'newinput=1', true, () => counting()],
  ['?newinput=1 with the bridge file unavailable', 'newinput=1', false, null],
  ['?newinput=1 with create() throwing', 'newinput=1', false, () => counting({ create: () => { throw new Error('create exploded'); } })],
  ['?newinput=1 with create() returning null', 'newinput=1', false, () => counting({ create: () => null })],
  ['?newinput=1 with readInputs() throwing (the bridge is dropped, legacy runs)', 'newinput=1', false, () => counting({ read: () => { throw new Error('hook exploded'); } })],
]) {
  test(`wired parity: ${label} is identical to the unwired original on every tick`, async () => {
    for (const name of SUBSET) {
      const c = make ? make() : null;
      await sameAsPlain(name, { html: wire(), query, legacy, bridge: c ? 'mock' : 'fail', mockBridge: c && c.module });
      if (c && query === 'newinput=1' && !legacy && label.includes('inert bridge')) assert.ok(c.reads > 100, name + ': the hook really ran (' + c.reads + ')');
      if (c && (!query || legacy)) assert.equal(c.reads, 0, name + ': the bridge was never consulted');
    }
  });
}
test('wired: an invalid game API (one member missing) makes create() return null and the game runs legacy, unchanged', async () => {
  const c = counting({ create: (api, Bridge) => { const { txt, ...rest } = api; return Bridge.create(rest); } }); const html = wire();
  for (const name of SUBSET.slice(0, 3)) await sameAsPlain(name, { html, query: 'newinput=1', bridge: 'mock', mockBridge: c.module });
  assert.ok(c.creates >= 3); assert.equal(c.reads, 0); assert.match(B.lastError(), /missing txt/);
});
test('MUTATION: a bridge that claims to handle input but does nothing is caught by the parity check (so an accidental activation cannot pass)', async () => {
  const c = counting({ read: () => true });
  const a = await plain('jab'), b = await runWired('jab', { html: wire(), query: 'newinput=1', bridge: 'mock', mockBridge: c.module });
  assert.notEqual(b.chain.end, a.chain.end); assert.equal(b.punches, '', 'the jab was swallowed');
});
test('MUTATION: a bridge hook that writes to game state is caught by the parity check', async () => {
  const c = counting({ read: () => { c.api.game().p.flash = 2; return false; } });
  c.module.create = api => { c.api = api; return { ready: true, readInputs() { c.api.game().p.flash = 2; return false; } }; };
  const a = await plain('jab'), b = await runWired('jab', { html: wire(), query: 'newinput=1', bridge: 'mock', mockBridge: c.module });
  assert.notEqual(b.chain.end, a.chain.end);
});

// ---- 6. frozen files
const FROZEN = { 'input.mjs': '62b8a0f622da5b043721fd097e65f1715ee4ae82', 'mocap.js': '3713a815a922d3d86d061ef8773178a48d48918c', 'README.md': '0985a1e599285abce408b429217cd6f7445a20ea', 'mocap/index.html': '10f966bbf7c7a12349414f89873a10656ed7cd35' };
test('frozen files: input.mjs, mocap.js, mocap/ and README.md are byte-identical to the approved blobs; index.html is the original or an explicitly pinned integrated blob', () => {
  for (const [rel, want] of Object.entries(FROZEN)) { const p = join(ROOT, rel);
    if (!existsSync(p)) { assert.equal(process.env.ALLOW_MISSING_FROZEN, '1', rel + ' is missing'); continue; }
    assert.equal(blobSha(readFileSync(p)), want, rel); }
  if (existsSync(join(ROOT, 'mocap'))) assert.deepEqual(readdirSync(join(ROOT, 'mocap')).sort(), ['index.html']);
  assert.ok(GAME_BLOB === ORIGINAL_INDEX_BLOB || INTEGRATED_BLOBS.includes(GAME_BLOB), `index.html blob ${GAME_BLOB} is neither the original nor an explicitly pinned integrated blob`);
});
test('index.html pin list: identical to the one in tests/parity.test.mjs (pin in both files or in neither) and made of full hashes other than the original', () => {
  const m = readFileSync(join(ROOT, 'tests', 'parity.test.mjs'), 'utf8').match(/^const INTEGRATED_BLOBS = (\[[^\]]*\]);/m);
  assert.ok(m, 'tests/parity.test.mjs declares INTEGRATED_BLOBS');
  assert.deepEqual(INTEGRATED_BLOBS, JSON.parse(m[1].replace(/'/g, '"')));
  assert.ok(INTEGRATED_BLOBS.every(b => /^[0-9a-f]{40}$/.test(b) && b !== ORIGINAL_INDEX_BLOB), 'pins must be full blob hashes other than the original');
});
