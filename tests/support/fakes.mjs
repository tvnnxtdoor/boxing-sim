// tests/support/fakes.mjs - small test doubles for the pack tests: a copy of pack/ loadable as ES modules, a fake clock, a fake renderer and a fake document.
import { mkdtempSync, mkdirSync, readdirSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const BASE_BLOB = '5d6078461f045d90fb3a8aafc9e6a55857b29c82';

/** pack/*.js are browser modules; import a copy that sits next to a package.json declaring ES modules (portable across Node versions). */
export async function loadPack() {
  const dir = mkdtempSync(join(tmpdir(), 'pack-')); mkdirSync(join(dir, 'pack'));
  for (const f of readdirSync(join(ROOT, 'pack')).filter(f => f.endsWith('.js'))) copyFileSync(join(ROOT, 'pack', f), join(dir, 'pack', f));
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  const url = f => pathToFileURL(join(dir, 'pack', f)).href;
  return { dir, url, index: await import(url('index.js')), perf: await import(url('perf.js')), rng: await import(url('rng.js')), cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}
export function makeClock(start = 0) { const c = { t: start, now: () => c.t, advance(ms) { c.t += ms; return c.t; } }; return c; }
/** A pack instance wired to a fake renderer (records every pixel-ratio call the PACK makes) and a fake clock. */
export function makeHarness(pack, search = '', { dpr = 2, ratio = 1 } = {}) {
  const calls = []; let pr = ratio; const state = { dpr };
  const renderer = { getPixelRatio: () => pr, setPixelRatio: v => { calls.push(v); pr = v; }, info: { render: { calls: 1, triangles: 2 }, memory: { textures: 3, geometries: 4 } } };
  const clock = makeClock();
  const api = { search, base: BASE_BLOB, renderer, size: () => ({ W: 800, H: 400, DPR: state.dpr }) };
  const table = pack.index.create(api, { now: clock.now });
  return { table, calls, renderer, clock, state, api,
    gameResize() { const n = calls.length; renderer.setPixelRatio(state.dpr); calls.length = n; },   // what the game's own resize() does; not a pack call
    frame(ms = 1000 / 60) { clock.advance(ms); table.pre({}); table.post(); },
    get ratio() { return pr; } };
}
export function installDocument() {
  const els = []; const prev = globalThis.document;
  globalThis.document = { createElement: () => { const e = { style: {}, textContent: '', parentNode: null, removed: false }; els.push(e); return e; }, body: { appendChild: e => { e.parentNode = { removeChild: () => { e.removed = true; } }; } } };
  return { els, restore() { if (prev === undefined) delete globalThis.document; else globalThis.document = prev; } };
}
