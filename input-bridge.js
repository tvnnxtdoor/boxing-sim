// input-bridge.js - Stage 2B bridge between index.html and input.mjs.
// CP2b: INERT. It validates its inputs and returns hook objects that do nothing. No new input behavior exists yet.
//
// Safety rules (enforced by tests/bridge.test.mjs):
//  - The only import is './input.mjs'. If that file fails to load, importing this module rejects and the game falls back to legacy input.
//  - create() never throws. Any handler or API problem makes it return null, and lastError() says why.
//  - Nothing here touches window, document, timers, storage or the network, and nothing writes to game state.
//  - The API is closed: exactly the members listed in REQUIRED_API, no more.
import * as IM from './input.mjs';

export const BRIDGE_VERSION = 'stage2b-cp2b-inert';
export const API_VERSION = 1;

// [member, kind, first checkpoint that uses it]. kind: fn = function, num = number, obj = non-null object.
export const REQUIRED_API = Object.freeze([
  ['apiVersion', 'num', 'CP2'], ['flags', 'obj', 'CP2'],
  ['game', 'fn', 'CP3'], ['inputs', 'fn', 'CP3'], ['pad', 'fn', 'CP3'], ['size', 'fn', 'CP3'],
  ['camMode', 'fn', 'CP3'], ['setCamMode', 'fn', 'CP3'], ['setCamLabel', 'fn', 'CP3'],
  ['guardIdx', 'fn', 'CP3'], ['setGuardIdx', 'fn', 'CP3'], ['guardName', 'fn', 'CP3'],
  ['spec', 'fn', 'CP4'], ['pickMC', 'fn', 'CP4'], ['startPunch', 'fn', 'CP4'], ['fx', 'fn', 'CP4'],
  ['tryClinch', 'fn', 'CP5'], ['tryPush', 'fn', 'CP5'], ['startSide', 'fn', 'CP5'], ['startPivot', 'fn', 'CP5'],
  ['tryTaunt', 'fn', 'CP5'], ['clinchPunch', 'fn', 'CP5'],
  ['pointers', 'fn', 'CP6'], ['held', 'fn', 'CP6'], ['buttons', 'fn', 'CP6'], ['touchAct', 'fn', 'CP6'],
  ['ctx', 'fn', 'CP7'], ['txt', 'fn', 'CP7'],
]);

// What the bridge needs from input.mjs. Checked at create() time, never by a named import, so a handler that
// loads but lacks an export makes create() return null instead of breaking the whole module link.
export const HANDLER_EXPORTS = Object.freeze([
  ['InputHandler', 'function'], ['TouchAdapter', 'function'], ['PadObserver', 'function'], ['SourceSwitcher', 'function'],
  ['clampConfig', 'function'], ['applyDeadzone', 'function'], ['detectProfile', 'function'], ['resolveCameraButton', 'function'],
  ['DEFAULT_CONFIG', 'object'], ['DEFAULT_STRIKE_TABLE', 'object'], ['GUARD_STYLES', 'object'],
  ['TOUCH_LAYOUT', 'object'], ['PROFILES', 'object'], ['REQUIRED_BUTTONS', 'object'],
]);

const kindOk = (v, kind) => kind === 'fn' ? typeof v === 'function' : kind === 'num' ? typeof v === 'number' : v !== null && typeof v === 'object';

export function validateHandler(h) {
  const problems = [];
  if (h === null || (typeof h !== 'object' && typeof h !== 'function')) return ['handler: not a module namespace'];
  for (const [name, type] of HANDLER_EXPORTS) {
    const v = h[name];
    if (v === undefined) problems.push('handler: missing export ' + name);
    else if (typeof v !== type || v === null) problems.push('handler: export ' + name + ' is not a ' + type);
  }
  return problems;
}

// Reads members only; never calls any of them.
export function validateApi(api) {
  if (api === null || typeof api !== 'object') return ['api: not an object'];
  const problems = [], names = new Set(REQUIRED_API.map(r => r[0]));
  for (const [name, kind] of REQUIRED_API) {
    if (!(name in api)) problems.push('api: missing ' + name);
    else if (!kindOk(api[name], kind)) problems.push('api: ' + name + ' is not a ' + kind);
  }
  for (const k of Object.keys(api)) if (!names.has(k)) problems.push('api: unexpected member ' + k);
  if (api.apiVersion !== API_VERSION) problems.push('api: apiVersion must be ' + API_VERSION);
  const f = api.flags;
  if (f && typeof f === 'object') {
    if (typeof f.legacy !== 'boolean') problems.push('api: flags.legacy must be boolean');
    if (typeof f.newin !== 'boolean') problems.push('api: flags.newin must be boolean');
    if (!(f.preroll === null || f.preroll === 0 || f.preroll === 2 || f.preroll === 3)) problems.push('api: flags.preroll must be null, 0, 2 or 3');
  }
  return problems;
}

const STATUS = Object.freeze({ mode: 'inert', active: false });
// Every hook reports "not handled": the game keeps using its own code for everything.
const INERT = Object.freeze({
  ready: true, version: BRIDGE_VERSION, apiVersion: API_VERSION,
  readInputs() { return false; },   // false = legacy readInputs runs
  frame() {},                       // per-frame hook: nothing to do
  draw() {},                        // overlay hook: draws nothing
  padOn() { return undefined; },    // undefined = the game uses its own pad.on
  titleLines() { return null; },    // null = the game keeps its own title text
  status() { return STATUS; },
});

let lastErr = null;
export function lastError() { return lastErr; }

// Returns the inert hook object, or null if the handler or the API is not exactly what is expected. Never throws.
export function create(api, handler = IM) {
  lastErr = null;
  try {
    const problems = [...validateHandler(handler), ...validateApi(api)];
    if (problems.length) { lastErr = problems.join('; '); return null; }
    return INERT;
  } catch (e) {
    lastErr = 'bridge: ' + (e && e.message ? e.message : String(e));
    return null;
  }
}
