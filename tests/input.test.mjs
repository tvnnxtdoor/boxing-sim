// tests/input.test.mjs - run with:  node --test tests/input.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  InputHandler, TouchAdapter, TOUCH_LAYOUT, PROFILES, GUARD_STYLES, DEFAULT_CONFIG,
  applyDeadzone, clampConfig, detectProfile, REQUIRED_BUTTONS,
} from '../input.mjs';

const PS5_ID = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)';
const XBOX_ID = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)';
const IDX = { south: 0, east: 1, west: 2, north: 3, l1: 4, r1: 5, l2: 6, r2: 7, start: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15 };

// Scripted fake gamepad driving the real handler with explicit timestamps.
class Rig {
  constructor(profile = 'ps5', opts = {}) {
    this.profile = profile;
    this.h = new InputHandler(opts.handler || {});
    this.id = opts.id || (profile === 'ps5' ? PS5_ID : profile === 'xbox' ? XBOX_ID : 'Generic Pad');
    this.nb = opts.buttons ?? (profile === 'ps5' ? 18 : 17);
    this.mapping = opts.mapping ?? 'standard';
    this.camIdx = profile === 'ps5' ? 17 : 8;
    this.down = new Set(); this.raw = new Set();
    this.axes = [0, 0, 0, 0]; this.ctx = {}; this.log = [];
  }
  pad() {
    const buttons = Array.from({ length: this.nb }, () => ({ pressed: false, value: 0 }));
    for (const n of this.down) {
      const i = n === 'camera' ? this.camIdx : IDX[n];
      if (i < this.nb) buttons[i] = { pressed: true, value: 1 };
    }
    for (const i of this.raw) if (i < this.nb) buttons[i] = { pressed: true, value: 1 };
    return { id: this.id, mapping: this.mapping, buttons, axes: [...this.axes] };
  }
  at(t, { press = [], release = [], axes, ctx, analog } = {}) {
    press.forEach(n => this.down.add(n)); release.forEach(n => this.down.delete(n));
    if (axes) this.axes = axes;
    if (ctx) this.ctx = ctx;
    const pad = this.pad();
    if (analog) for (const [n, v] of Object.entries(analog)) pad.buttons[IDX[n]] = { pressed: false, value: v };
    const ev = this.h.update(t, pad, this.ctx);
    this.log.push(...ev);
    return ev;
  }
  of(type) { return this.log.filter(e => e.type === type); }
}
const types = ev => ev.map(e => e.type);
const BOTH = ['ps5', 'xbox'];

// ---------------------------------------------------------------- punches
for (const prof of BOTH) {
  test(`[${prof}] all four punches resolve to the locked hands and kinds`, () => {
    const table = [['west', 'lead', 'straight'], ['north', 'rear', 'straight'], ['south', 'lead', 'hook'], ['east', 'rear', 'hook']];
    for (const [btn, hand, kind] of table) {
      const r = new Rig(prof);
      r.at(0, { press: [btn] }); r.at(60, { release: [btn] });
      const s = r.of('strike');
      assert.equal(s.length, 1, btn);
      assert.equal(s[0].hand, hand); assert.equal(s[0].kind, kind);
      assert.equal(s[0].zone, 'head'); assert.equal(s[0].commitment, 'fast');
    }
  });
}

test('L1 modifier resolves uppercuts and check hooks', () => {
  const table = [['west', 'lead', 'upper'], ['north', 'rear', 'upper'], ['south', 'lead', 'checkHook'], ['east', 'rear', 'checkHook']];
  for (const [btn, hand, kind] of table) {
    const r = new Rig();
    r.at(0, { press: ['l1'] }); r.at(10, { press: [btn] }); r.at(70, { release: [btn] });
    const s = r.of('strike')[0];
    assert.equal(s.hand, hand); assert.equal(s.kind, kind); assert.equal(s.mods.l1, true);
  }
});

test('L2 modifier makes a body strike; L1+L2 combine', () => {
  let r = new Rig();
  r.at(0, { press: ['l2', 'west'] }); r.at(60, { release: ['west'] });
  assert.equal(r.of('strike')[0].zone, 'body');
  r = new Rig();
  r.at(0, { press: ['l1', 'l2', 'north'] }); r.at(60, { release: ['north'] });
  const s = r.of('strike')[0];
  assert.equal(s.zone, 'body'); assert.equal(s.kind, 'upper'); assert.equal(s.hand, 'rear');
});

// ---------------------------------------------------------------- fast vs heavy
test('tap under 120ms is fast, 120ms and over is heavy (boundary 119/120/121)', () => {
  for (const [rel, expect] of [[119, 'fast'], [120, 'heavy'], [121, 'heavy']]) {
    const r = new Rig();
    r.at(0, { press: ['west'] }); r.at(rel, { release: ['west'] });
    const s = r.of('strike');
    assert.equal(s.length, 1, `release at ${rel}`);
    assert.equal(s[0].commitment, expect, `release at ${rel}`);
    assert.equal(s[0].heavy, expect === 'heavy');
  }
});

test('heavy strike is emitted while the button is still held, exactly once', () => {
  const r = new Rig();
  r.at(0, { press: ['north'] });
  assert.equal(r.at(100).length, 0);
  const ev = r.at(121);
  const s = ev.filter(e => e.type === 'strike');
  assert.equal(s.length, 1); assert.equal(s[0].heavy, true); assert.equal(s[0].t, 120);
  r.at(300); r.at(500, { release: ['north'] });
  assert.equal(r.of('strike').length, 1);
});

test('tap/hold threshold is configurable 100-130ms and clamped', () => {
  for (const [cfg, below, at] of [[100, 99, 100], [130, 129, 130]]) {
    let r = new Rig('ps5', { handler: { config: { tapHoldMs: cfg } } });
    r.at(0, { press: ['west'] }); r.at(below, { release: ['west'] });
    assert.equal(r.of('strike')[0].commitment, 'fast');
    r = new Rig('ps5', { handler: { config: { tapHoldMs: cfg } } });
    r.at(0, { press: ['west'] }); r.at(at, { release: ['west'] });
    assert.equal(r.of('strike')[0].commitment, 'heavy');
  }
  assert.equal(clampConfig({ tapHoldMs: 50 }).tapHoldMs, 100);
  assert.equal(clampConfig({ tapHoldMs: 500 }).tapHoldMs, 130);
  assert.equal(DEFAULT_CONFIG.tapHoldMs, 120);
});

// ---------------------------------------------------------------- guard / feint
test('R2 is high guard, L2+R2 is body guard (priority), L2 alone is not a guard', () => {
  const r = new Rig();
  r.at(0, { press: ['l2'] });
  assert.equal(r.h.getSnapshot().guard, 'none');
  r.at(10, { press: ['r2'] });
  assert.equal(r.h.getSnapshot().guard, 'body');
  r.at(20, { release: ['l2'] });
  assert.equal(r.h.getSnapshot().guard, 'high');
  r.at(30, { release: ['r2'] });
  assert.equal(r.h.getSnapshot().guard, 'none');
  assert.deepEqual(r.of('guard').map(e => e.mode), ['body', 'high', 'none']);
});

test('analog trigger counts as pressed at 0.5 and above', () => {
  const r = new Rig();
  r.at(0, { analog: { r2: 0.49 } }); assert.equal(r.h.getSnapshot().guard, 'none');
  r.at(10, { analog: { r2: 0.5 } }); assert.equal(r.h.getSnapshot().guard, 'high');
});

test('feint: R2 chorded with a strike press is reported with the strike id', () => {
  const r = new Rig();
  r.at(0, { press: ['west'] }); r.at(20, { press: ['r2'] }); r.at(80, { release: ['west'] });
  const f = r.of('feint'), s = r.of('strike');
  assert.equal(f.length, 1); assert.equal(f[0].source, 'chord'); assert.equal(f[0].t, 20);
  assert.equal(f[0].strikeId, s[0].id); assert.equal(s[0].feintRequestedAt, 20);
});

test('feint: simultaneous R2 + strike in the same frame is a feint request', () => {
  const r = new Rig();
  r.at(0, { press: ['west', 'r2'] }); r.at(80, { release: ['west'] });
  assert.equal(r.of('feint').length, 1);
});

test('feint: R2 during first 40% of punch startup (caller context), boundary 0.4/0.41', () => {
  for (const [prog, n] of [[0.3, 1], [0.4, 1], [0.41, 0]]) {
    const r = new Rig();
    r.at(0, { ctx: { punchProgress: prog }, press: ['r2'] });
    assert.equal(r.of('feint').length, n, `progress ${prog}`);
    if (n) assert.equal(r.of('feint')[0].source, 'startup');
  }
});

test('feint: holding guard first then punching is a real punch, no feint', () => {
  const r = new Rig();
  r.at(0, { press: ['r2'] }); r.at(100, { press: ['west'] }); r.at(160, { release: ['west'] });
  assert.equal(r.of('feint').length, 0);
  assert.equal(r.of('strike')[0].mods.r2, true);
});

test('feint: recent-strike fallback only when no punchProgress is supplied', () => {
  let r = new Rig();
  r.at(0, { press: ['west'] }); r.at(50, { release: ['west'] }); r.at(150, { press: ['r2'] });
  assert.equal(r.of('feint')[0].source, 'recentStrike');
  r = new Rig();
  r.at(0, { press: ['west'] }); r.at(50, { release: ['west'] }); r.at(260, { press: ['r2'] });
  assert.equal(r.of('feint').length, 0);
});

// ---------------------------------------------------------------- clinch / push / stance
test('R1 tap starts clinch; R1 hold starts frame/clinch at 120ms once', () => {
  let r = new Rig();
  r.at(0, { press: ['r1'] }); r.at(60, { release: ['r1'] });
  assert.deepEqual(r.of('clinch').map(e => e.mode), ['tap']);
  r = new Rig();
  r.at(0, { press: ['r1'] }); r.at(60); r.at(130); r.at(400, { release: ['r1'] });
  assert.deepEqual(r.of('clinch').map(e => e.mode), ['hold']);
  assert.equal(r.of('clinch')[0].t, 120);
});

test('R1 + left-stick flick is a sidestep and does not also clinch', () => {
  const r = new Rig();
  r.at(0, { press: ['r1'] }); r.at(40, { axes: [1, 0, 0, 0] });
  r.at(100, { axes: [0, 0, 0, 0], release: ['r1'] });
  assert.equal(r.of('sidestep').length, 1);
  assert.equal(r.of('sidestep')[0].direction, 'right');
  assert.equal(r.of('clinch').length, 0);
  assert.equal(r.of('lunge').length, 0);
});

test('R1 is ignored when already clinched (reported)', () => {
  const r = new Rig();
  r.at(0, { press: ['r1'], ctx: { clinched: true } }); r.at(50, { release: ['r1'] });
  assert.equal(r.of('clinch').length, 0); assert.equal(r.of('ignored').length, 1);
});

test('contextual push-off: Circle/B while clinched is push-off only, never a rear hook', () => {
  for (const prof of BOTH) {
    const r = new Rig(prof);
    r.at(0, { press: ['east'], ctx: { clinched: true } });
    r.at(40, { release: ['east'] });
    r.at(200);
    assert.deepEqual(types(r.log).filter(t => t === 'pushOff' || t === 'strike'), ['pushOff']);
  }
});

test('push-off press that outlives the clinch does not become a rear hook on release', () => {
  const r = new Rig();
  r.at(0, { press: ['east'], ctx: { clinched: true } });
  r.at(10, { ctx: { clinched: false } }); r.at(90, { release: ['east'] }); r.at(200);
  assert.equal(r.of('pushOff').length, 1); assert.equal(r.of('strike').length, 0);
});

test('Circle/B outside a clinch is a rear hook and never a push-off', () => {
  const r = new Rig();
  r.at(0, { press: ['east'] }); r.at(60, { release: ['east'] });
  assert.equal(r.of('pushOff').length, 0);
  assert.equal(r.of('strike')[0].kind, 'hook'); assert.equal(r.of('strike')[0].hand, 'rear');
});

test('a pending strike is cancelled (not committed) if the fighter becomes clinched first', () => {
  const r = new Rig();
  r.at(0, { press: ['east'] }); r.at(20, { ctx: { clinched: true } }); r.at(90, { release: ['east'] });
  assert.equal(r.of('strike').length, 0); assert.equal(r.of('pushOff').length, 0);
  assert.equal(r.of('strikeCancelled').length, 1);
});

test('clinch body punches: Square/X lead, Triangle/Y rear, immediate, no normal strikes', () => {
  for (const prof of BOTH) {
    const r = new Rig(prof);
    r.at(0, { press: ['west', 'north'], ctx: { clinched: true } });
    r.at(60, { release: ['west', 'north'] }); r.at(200);
    assert.deepEqual(r.of('clinchStrike').map(e => e.hand).sort(), ['lead', 'rear']);
    assert.equal(r.of('strike').length, 0);
  }
});

test('stance switch: L1+R1 in any order within grace, same frame, and held-L1 then R1', () => {
  let r = new Rig(); r.at(0, { press: ['l1', 'r1'] });
  assert.equal(r.of('stanceSwitch').length, 1);
  r = new Rig(); r.at(0, { press: ['l1'] }); r.at(200, { press: ['r1'] });
  assert.equal(r.of('stanceSwitch').length, 1);
  r = new Rig(); r.at(0, { press: ['r1'] }); r.at(30, { press: ['l1'] });
  assert.equal(r.of('stanceSwitch').length, 1);
  assert.equal(r.h.getSnapshot().stance, 'southpaw');
  r = new Rig(); r.at(0, { press: ['r1'] }); r.at(60, { press: ['l1'] }); r.at(100, { release: ['r1', 'l1'] });
  assert.equal(r.of('stanceSwitch').length, 0); assert.deepEqual(r.of('clinch').map(e => e.mode), ['tap']);
});

test('stance switch consumes R1 (no clinch) and toggles back', () => {
  const r = new Rig();
  r.at(0, { press: ['l1', 'r1'] }); r.at(50, { release: ['l1', 'r1'] });
  r.at(100, { press: ['l1', 'r1'] }); r.at(150, { release: ['l1', 'r1'] });
  assert.equal(r.of('clinch').length, 0);
  assert.deepEqual(r.of('stanceSwitch').map(e => e.stance), ['southpaw', 'orthodox']);
});

// ---------------------------------------------------------------- d-pad
test('D-pad Up toggles Loose Movement Mode and it is reported as state', () => {
  const r = new Rig();
  assert.equal(r.h.getSnapshot().looseMovement, false);
  r.at(0, { press: ['up'] }); assert.equal(r.h.getSnapshot().looseMovement, true);
  r.at(20, { release: ['up'] }); r.at(40, { press: ['up'] });
  assert.equal(r.h.getSnapshot().looseMovement, false);
  assert.deepEqual(r.of('looseMovement').map(e => e.enabled), [true, false]);
});

test('only D-pad Down taunts', () => {
  const r = new Rig();
  for (const [i, n] of ['up', 'left', 'right', 'down'].entries()) { r.at(i * 100, { press: [n] }); r.at(i * 100 + 50, { release: [n] }); }
  assert.equal(r.of('taunt').length, 1);
});

test('D-pad Left/Right cycle four guard styles with wrap-around', () => {
  const r = new Rig();
  for (let i = 0; i < 4; i++) { r.at(i * 100, { press: ['right'] }); r.at(i * 100 + 50, { release: ['right'] }); }
  assert.deepEqual(r.of('guardStyle').map(e => e.index), [1, 2, 3, 0]);
  r.at(500, { press: ['left'] });
  assert.equal(r.of('guardStyle').at(-1).index, 3);
  assert.equal(r.of('guardStyle').at(-1).name, 'Cross-Arm');
  assert.deepEqual([...GUARD_STYLES], ['High Guard', 'Philly Shell', 'Peek-a-Boo', 'Cross-Arm']);
});

test('guard style never removes high guard, body guard, strikes or feints', () => {
  for (let style = 0; style < 4; style++) {
    const r = new Rig();
    for (let i = 0; i < style; i++) { r.at(i * 10, { press: ['right'] }); r.at(i * 10 + 5, { release: ['right'] }); }
    assert.equal(r.h.getSnapshot().guardStyle.index, style);
    r.at(1000, { press: ['r2'] }); assert.equal(r.h.getSnapshot().guard, 'high');
    r.at(1010, { press: ['l2'] }); assert.equal(r.h.getSnapshot().guard, 'body');
    r.at(1020, { release: ['r2', 'l2'] });
    r.at(1100, { press: ['west'] }); r.at(1160, { release: ['west'] });
    assert.equal(r.of('strike').length, 1);
  }
});

// ---------------------------------------------------------------- sticks
test('radial deadzone 0.20 with rescaling; y is reported up-positive', () => {
  assert.equal(applyDeadzone(0.19, 0).mag, 0);
  assert.equal(applyDeadzone(0.2, 0).mag, 0);
  assert.ok(Math.abs(applyDeadzone(0.6, 0).mag - 0.5) < 1e-9);
  assert.equal(applyDeadzone(1, 0).mag, 1);
  assert.equal(applyDeadzone(2, 0).mag, 1);
  const r = new Rig();
  r.at(0, { axes: [0, -1, 0, -1] });
  const s = r.h.getSnapshot();
  assert.equal(s.move.y, 1); assert.equal(s.head.y, 1);
  r.at(10, { axes: [0.15, 0.1, -0.1, 0.15] });
  assert.equal(r.h.getSnapshot().move.mag, 0); assert.equal(r.h.getSnapshot().head.mag, 0);
});

test('right stick is continuous head movement and never produces flick actions', () => {
  const r = new Rig();
  r.at(0); r.at(40, { axes: [0, 0, 1, 0] });
  assert.equal(r.of('lunge').length + r.of('sidestep').length, 0);
  assert.equal(r.h.getSnapshot().head.x, 1);
});

test('flick magnitude boundary 0.75 (deadzone-rescaled): raw 0.79 no, 0.80 yes', () => {
  for (const [raw, n] of [[0.79, 0], [0.8, 1], [1, 1]]) {
    const r = new Rig();
    r.at(0); r.at(40, { axes: [raw, 0, 0, 0] });
    assert.equal(r.of('lunge').length, n, `raw ${raw}`);
  }
});

test('flick timing boundary: rest to threshold within 80ms (79/80 yes, 81 no)', () => {
  for (const [dt, n] of [[79, 1], [80, 1], [81, 0]]) {
    const r = new Rig();
    r.at(0); r.at(dt, { axes: [1, 0, 0, 0] });
    assert.equal(r.of('lunge').length, n, `dt ${dt}`);
  }
});

test('slow ramp and starting from a held tilt are not flicks', () => {
  let r = new Rig();
  r.at(0); r.at(100, { axes: [0.5, 0, 0, 0] }); r.at(200, { axes: [1, 0, 0, 0] });
  assert.equal(r.of('lunge').length, 0);
  r = new Rig();
  r.at(0, { axes: [0.5, 0, 0, 0] }); r.at(40, { axes: [1, 0, 0, 0] });
  assert.equal(r.of('lunge').length, 0);
});

test('flick re-arms only after the stick falls back; direction is reported', () => {
  const r = new Rig();
  r.at(0); r.at(40, { axes: [0, -1, 0, 0] }); r.at(80, { axes: [0, -1, 0, 0] });
  assert.equal(r.of('lunge').length, 1); assert.equal(r.of('lunge')[0].compass, 'up');
  r.at(120, { axes: [0, 0, 0, 0] }); r.at(160, { axes: [-1, 0, 0, 0] });
  assert.equal(r.of('lunge').length, 2); assert.equal(r.of('lunge')[1].compass, 'left');
});

test('sidestep direction follows the flick (left/right)', () => {
  const r = new Rig();
  r.at(0, { press: ['r1'] }); r.at(30, { axes: [-1, 0, 0, 0] });
  assert.equal(r.of('sidestep')[0].direction, 'left');
});

// ---------------------------------------------------------------- chord grace
test('chord grace: modifier at 44/45 counts, 46 does not (default 45ms)', () => {
  for (const [dt, upper] of [[44, true], [45, true], [46, false]]) {
    const r = new Rig();
    r.at(0, { press: ['west'] }); r.at(dt, { press: ['l1'] }); r.at(140, { release: ['west'] });
    assert.equal(r.of('strike')[0].kind === 'upper', upper, `l1 at ${dt}`);
  }
});

test('chord grace is configurable 40-50 and clamped', () => {
  for (const [cfg, ok, bad] of [[40, 40, 41], [50, 50, 51]]) {
    let r = new Rig('ps5', { handler: { config: { chordGraceMs: cfg } } });
    r.at(0, { press: ['west'] }); r.at(ok, { press: ['l2'] }); r.at(140, { release: ['west'] });
    assert.equal(r.of('strike')[0].zone, 'body');
    r = new Rig('ps5', { handler: { config: { chordGraceMs: cfg } } });
    r.at(0, { press: ['west'] }); r.at(bad, { press: ['l2'] }); r.at(140, { release: ['west'] });
    assert.equal(r.of('strike')[0].zone, 'head');
  }
  assert.equal(clampConfig({ chordGraceMs: 10 }).chordGraceMs, 40);
  assert.equal(clampConfig({ chordGraceMs: 99 }).chordGraceMs, 50);
});

test('a quick tap released inside the grace window waits for the window before committing', () => {
  const r = new Rig();
  r.at(0, { press: ['west'] }); r.at(20, { release: ['west'] });
  assert.equal(r.of('strike').length, 0);
  r.at(30, { press: ['l1'] });
  r.at(50);
  const s = r.of('strike');
  assert.equal(s.length, 1); assert.equal(s[0].kind, 'upper'); assert.equal(s[0].t, 45);
});

test('a committed strike is frozen and is never mutated by later input', () => {
  const r = new Rig();
  r.at(0, { press: ['west'] }); r.at(60, { release: ['west'] });
  const s = r.of('strike')[0];
  assert.ok(Object.isFrozen(s) && Object.isFrozen(s.mods));
  r.at(80, { press: ['l1', 'l2'] });
  assert.equal(s.kind, 'straight'); assert.equal(s.zone, 'head');
  assert.equal(r.h.peekStrike(90).kind, 'straight');
  assert.throws(() => { 'use strict'; s.kind = 'upper'; });
});

// ---------------------------------------------------------------- buffer
function commitStrikes(r, n, gap = 60) {
  for (let i = 0; i < n; i++) { const t = i * gap * 2; r.at(t, { press: ['west'] }); r.at(t + 50, { release: ['west'] }); }
}

test('buffer: default capacity two, oldest dropped on overflow, events reported', () => {
  const r = new Rig(); commitStrikes(r, 3);
  const b = r.h.getBufferedStrikes(400);
  assert.equal(b.length, 2);
  assert.deepEqual(b.map(s => s.id), r.of('strike').slice(1).map(s => s.id));
  assert.equal(r.of('strikeDropped').length, 1);
  assert.equal(r.of('strikeDropped')[0].strikeId, r.of('strike')[0].id);
});

test('buffer: capacity below 2 is raised to 2, larger capacities are honoured', () => {
  assert.equal(clampConfig({ bufferCapacity: 1 }).bufferCapacity, 2);
  const r = new Rig('ps5', { handler: { config: { bufferCapacity: 4 } } }); commitStrikes(r, 4, 30);
  assert.equal(r.h.getBufferedStrikes(240).length, 4);
});

test('buffer: expiry is 233ms from commit (232 alive, 233 expired) and reported once', () => {
  const r = new Rig();
  r.at(0, { press: ['west'] }); r.at(50, { release: ['west'] });
  assert.ok(r.h.peekStrike(50 + 232));
  assert.equal(r.h.peekStrike(50 + 233), null);
  r.at(400); r.at(420);
  assert.equal(r.of('strikeExpired').length, 1);
  assert.equal(DEFAULT_CONFIG.bufferExpiryMs, 233);
});

test('buffer: peek is oldest-first and non-destructive; ack removes once; duplicate ack fails', () => {
  const r = new Rig(); commitStrikes(r, 2);
  const a = r.h.peekStrike(230), again = r.h.peekStrike(230);
  assert.equal(a.id, again.id); assert.equal(a.id, r.of('strike')[0].id);
  assert.equal(r.h.ackStrike(a.id), true);
  assert.equal(r.h.ackStrike(a.id), false);
  assert.equal(r.h.peekStrike(230).id, r.of('strike')[1].id);
  assert.equal(r.h.ackStrike(9999), false);
});

test('buffer: flush clears buffered and pending strikes and reports it', () => {
  const r = new Rig(); commitStrikes(r, 2);
  r.at(200, { press: ['north'] });
  assert.equal(r.h.flushStrikes('stunned'), 3);
  r.at(260, { release: ['north'] }); r.at(300);
  assert.equal(r.h.getBufferedStrikes(300).length, 0);
  assert.equal(r.of('strike').length, 2);
  assert.equal(r.of('strikesFlushed')[0].reason, 'stunned');
});

// ---------------------------------------------------------------- simultaneous / release / duplicates
test('simultaneous Square+Triangle gives two distinct strikes (lead and rear)', () => {
  const r = new Rig(); r.at(0, { press: ['west', 'north'] }); r.at(60, { release: ['west', 'north'] });
  const s = r.of('strike');
  assert.equal(s.length, 2); assert.notEqual(s[0].id, s[1].id);
  assert.deepEqual(s.map(x => x.hand).sort(), ['lead', 'rear']);
});

test('all four punch buttons in one frame: four strikes, buffer keeps two, two drops reported', () => {
  const r = new Rig(); r.at(0, { press: ['west', 'north', 'south', 'east'] }); r.at(60, { release: ['west', 'north', 'south', 'east'] });
  assert.equal(r.of('strike').length, 4);
  assert.equal(r.of('strikeDropped').length, 2);
  assert.equal(r.h.getBufferedStrikes(60).length, 2);
});

test('modifier order does not matter inside the grace window', () => {
  const a = new Rig(); a.at(0, { press: ['l1', 'l2', 'west'] }); a.at(70, { release: ['west'] });
  const b = new Rig(); b.at(0, { press: ['west'] }); b.at(10, { press: ['l2'] }); b.at(20, { press: ['l1'] }); b.at(80, { release: ['west'] });
  for (const k of ['hand', 'kind', 'zone', 'commitment']) assert.equal(a.of('strike')[0][k], b.of('strike')[0][k]);
});

test('holding a button across many frames emits one action; release adds nothing; re-press adds one', () => {
  const r = new Rig();
  r.at(0, { press: ['west', 'r2', 'down'] });
  for (let t = 16; t < 1000; t += 16) r.at(t);
  r.at(1000, { release: ['west', 'r2', 'down'] }); r.at(1016);
  assert.equal(r.of('strike').length, 1); assert.equal(r.of('taunt').length, 1);
  assert.equal(r.of('guard').length, 2);
  r.at(1100, { press: ['west'] }); r.at(1160, { release: ['west'] });
  assert.equal(r.of('strike').length, 2);
  assert.notEqual(r.of('strike')[0].id, r.of('strike')[1].id);
});

test('repeating a frame with the same timestamp and state produces no duplicate events', () => {
  const r = new Rig();
  r.at(0, { press: ['west', 'up', 'left'] }); const n = r.log.length;
  r.at(0); r.at(0);
  assert.equal(r.log.length, n);
});

test('controller disconnect is treated as release of everything', () => {
  const r = new Rig();
  r.at(0, { press: ['west', 'r2'] });
  const ev = r.h.update(70, null, {});
  assert.equal(ev.filter(e => e.type === 'strike').length, 1);
  assert.equal(r.h.getSnapshot().guard, 'none');
});

// ---------------------------------------------------------------- PS5 / Xbox parity and mapping
function scenario(prof) {
  const r = new Rig(prof);
  let t = 0; const step = (o = {}) => { t += o.dt ?? 70; r.at(t, o); };
  step({ press: ['west'] }); step({ release: ['west'] });
  step({ press: ['l1', 'north'] }); step({ release: ['l1', 'north'] });
  step({ press: ['south', 'l2'] }); step({ dt: 150 }); step({ release: ['south', 'l2'] });
  step({ press: ['east'] }); step({ release: ['east'] });
  step({ press: ['r2'] }); step({ press: ['l2'] }); step({ release: ['r2', 'l2'] });
  step({ press: ['west', 'r2'] }); step({ release: ['west', 'r2'] });
  step({ press: ['r1'] }); step({ release: ['r1'] });
  step({ press: ['l1', 'r1'] }); step({ release: ['l1', 'r1'] });
  step({ press: ['up'] }); step({ release: ['up'] });
  step({ press: ['down'] }); step({ release: ['down'] });
  step({ press: ['left'] }); step({ release: ['left'] });
  step({ press: ['right'] }); step({ release: ['right'] });
  step({ press: ['camera'] }); step({ release: ['camera'] });
  step({ axes: [0, 0, 0, 0] }); step({ dt: 40, axes: [1, 0, 0, 0] }); step({ axes: [0, 0, 0, 0] });
  step({ press: ['r1'], ctx: { clinched: false } }); step({ dt: 40, axes: [-1, 0, 0, 0] }); step({ axes: [0, 0, 0, 0], release: ['r1'] });
  step({ ctx: { clinched: true }, press: ['east'] }); step({ release: ['east'] });
  step({ press: ['west', 'north'] }); step({ release: ['west', 'north'] });
  return r.log.map(({ seq, id, strikeId, ...rest }) => rest);
}

test('PS5 and Xbox produce identical logical event streams for the same inputs', () => {
  const a = scenario('ps5'), b = scenario('xbox');
  assert.ok(a.length > 25);
  assert.deepEqual(a, b);
  assert.ok(a.some(e => e.type === 'camera'));
});

test('profile detection, and both profiles share logical punch buttons', () => {
  assert.equal(detectProfile({ id: PS5_ID }), 'ps5');
  assert.equal(detectProfile({ id: XBOX_ID }), 'xbox');
  assert.equal(detectProfile({ id: 'Unknown Pad' }), 'generic');
  for (const k of ['south', 'east', 'west', 'north', 'l1', 'r1', 'l2', 'r2'])
    assert.equal(PROFILES.ps5.buttons[k], PROFILES.xbox.buttons[k]);
});

test('camera: PS5 touchpad cycles camera when the browser exposes it (index 17)', () => {
  const r = new Rig('ps5');
  r.at(0, { press: ['camera'] }); r.at(40, { release: ['camera'] });
  assert.equal(r.of('camera').length, 1); assert.equal(r.of('unsupported').length, 0);
});

test('camera: Xbox View cycles camera (index 8)', () => {
  const r = new Rig('xbox');
  r.at(0, { press: ['camera'] }); r.at(40, { release: ['camera'] });
  assert.equal(r.of('camera').length, 1);
});

test('camera: PS5 touchpad not exposed is reported once, never remapped to another button', () => {
  const r = new Rig('ps5', { buttons: 17 });
  r.at(0, { press: ['camera'] }); r.at(40); r.at(80, { release: ['camera'] });
  assert.equal(r.of('camera').length, 0);
  const u = r.of('unsupported');
  assert.equal(u.length, 1); assert.equal(u[0].code, 'camera-button-not-exposed');
});

test('camera: PS5 Create (index 8) and Xbox index 17 are not camera buttons', () => {
  let r = new Rig('ps5'); r.raw.add(8); r.at(0); r.at(50);
  assert.equal(r.of('camera').length, 0);
  r = new Rig('xbox', { buttons: 18 }); r.raw.add(17); r.at(0); r.at(50);
  assert.equal(r.of('camera').length, 0);
});

test('camera: unknown controller reports camera-unmapped; explicit config makes it work', () => {
  let r = new Rig('generic');
  r.at(0); r.at(10);
  assert.equal(r.of('unsupported').length, 1); assert.equal(r.of('unsupported')[0].code, 'camera-unmapped');
  r = new Rig('generic', { handler: { buttons: { camera: 16 } } });
  r.raw.add(16); r.at(0); r.at(50);
  assert.equal(r.of('camera').length, 1); assert.equal(r.of('unsupported').length, 0);
});

test('non-standard mapping is reported and no buttons are guessed', () => {
  const r = new Rig('xbox', { mapping: '' });
  r.at(0, { press: ['west'] }); r.at(80, { release: ['west'] });
  assert.equal(r.of('strike').length, 0);
  assert.equal(r.of('unsupported')[0].code, 'nonstandard-mapping');
});

test('button indices are configurable overrides', () => {
  const r = new Rig('xbox', { handler: { buttons: { west: 14 } }, buttons: 17 });
  r.raw.add(14); r.at(0); r.at(80, { release: [] });
  r.raw.delete(14); r.at(100);
  assert.equal(r.of('strike')[0].button, 'west');
});

// ---------------------------------------------------------------- architecture guards + touch adapter
test('input.mjs is self-contained: no imports, no Three.js, no DOM, no wall-clock, no game state', () => {
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'input.mjs'), 'utf8');
  assert.doesNotMatch(src, /^\s*import\s/m);
  assert.doesNotMatch(src, /THREE\./);
  assert.doesNotMatch(src, /\b(document|window|navigator)\./);
  assert.doesNotMatch(src, /performance\.now|Date\.now|setTimeout|setInterval/);
  assert.doesNotMatch(src, /\b(hp|stamina|damage|health|fighter)\b\s*[-+*\/]?=[^=]/i);
});

test('touch adapter: logical taps share the same pipeline; unknown buttons are reported not guessed', () => {
  const h = new InputHandler(); const t = new TouchAdapter(h);
  const log = [];
  t.press('jab'); log.push(...t.update(0)); t.release('jab'); log.push(...t.update(60));
  t.press('lup'); log.push(...t.update(100)); t.release('lup'); log.push(...t.update(160));
  const s = log.filter(e => e.type === 'strike');
  assert.deepEqual(s.map(x => x.kind), ['straight', 'upper']);
  assert.equal(t.press('bogus'), false);
  assert.equal(h.update(200, null).filter(e => e.type === 'unsupported' && e.code === 'touch-button-unmapped').length, 1);
});

test('touch adapter: BLOCK + BODY gives body guard; shared logical buttons are reference counted', () => {
  const h = new InputHandler(); const t = new TouchAdapter(h);
  t.press('blk'); t.press('body'); t.update(0);
  assert.equal(h.getSnapshot().guard, 'body');
  t.press('lup'); t.press('rup'); t.release('lup');
  assert.equal(t.snapshot().buttons.l1, true);
  t.release('rup'); assert.equal(t.snapshot().buttons.l1, false);
});

// ================================================================ Stage 2A.1 regression tests
// ---- 1. feint chord window
test('2A.1 feint chord: R2 at 44/45ms after the strike press is a chord feint, 46ms is not', () => {
  for (const [dt, n] of [[0, 1], [44, 1], [45, 1], [46, 0]]) {
    const r = new Rig();
    r.at(0, { press: ['west'] }); r.at(dt, { press: ['r2'] });
    assert.equal(r.of('feint').length, n, `R2 at ${dt}ms`);
    if (n) assert.equal(r.of('feint')[0].source, 'chord');
  }
});

test('2A.1 feint chord: a pending strike does not qualify just because it is uncommitted', () => {
  const r = new Rig();
  r.at(0, { press: ['west'] }); r.at(100, { press: ['r2'] }); // heavy not committed until 120ms
  assert.equal(r.of('feint').length, 0);
  r.at(200, { release: ['west'] });
  const s = r.of('strike');
  assert.equal(s.length, 1); assert.equal(s[0].feintRequestedAt, null);
});

test('2A.1 feint chord: outside the window the punchProgress rule applies (0.3 feint, 0.5 none)', () => {
  let r = new Rig();
  r.at(0, { press: ['west'], ctx: { punchProgress: 0.3 } }); r.at(100, { press: ['r2'] });
  assert.equal(r.of('feint').length, 1); assert.equal(r.of('feint')[0].source, 'startup');
  r = new Rig();
  r.at(0, { press: ['west'], ctx: { punchProgress: 0.5 } }); r.at(100, { press: ['r2'] });
  assert.equal(r.of('feint').length, 0);
});

test('2A.1 feint chord: window is configurable (40ms: 40 yes, 41 no)', () => {
  for (const [dt, n] of [[40, 1], [41, 0]]) {
    const r = new Rig('ps5', { handler: { config: { chordGraceMs: 40 } } });
    r.at(0, { press: ['west'] }); r.at(dt, { press: ['r2'] });
    assert.equal(r.of('feint').length, n, `R2 at ${dt}ms`);
  }
});

test('2A.1 feint fallback: recent-strike fallback only without punchProgress, and it never targets the stale pending strike', () => {
  let r = new Rig();
  r.at(0, { press: ['west'] }); r.at(50, { release: ['west'] });       // A commits at 50
  r.at(100, { press: ['north'] });                                      // B pending (outside window at 200)
  r.at(200, { press: ['r2'] });
  const f = r.of('feint');
  assert.equal(f.length, 1); assert.equal(f[0].source, 'recentStrike');
  assert.equal(f[0].strikeId, r.of('strike')[0].id);
  r = new Rig();
  r.at(0, { press: ['west'] }); r.at(50, { release: ['west'] });
  r.at(100, { press: ['north'], ctx: { punchProgress: 0.9 } }); r.at(200, { press: ['r2'] });
  assert.equal(r.of('feint').length, 0);
});

test('2A.1 feint chord: with two pending strikes only the one inside the window is targeted', () => {
  const r = new Rig();
  r.at(0, { press: ['west'] }); r.at(30, { press: ['north'] }); r.at(70, { press: ['r2'] }); // north is 40ms old, west is 70ms old
  const f = r.of('feint');
  assert.equal(f.length, 1);
  r.at(200, { release: ['west', 'north'] });
  const byBtn = Object.fromEntries(r.of('strike').map(s => [s.button, s]));
  assert.equal(f[0].strikeId, byBtn.north.id);
  assert.equal(byBtn.west.feintRequestedAt, null);
});

// ---- 2. non-standard mapping validation
const FULL = { south: 10, east: 11, west: 12, north: 13, l1: 14, r1: 15, l2: 16, r2: 17, up: 18, down: 19, left: 20, right: 21 };

function oddPad(handlerOpts, press = []) {
  const r = new Rig('generic', { handler: handlerOpts, buttons: 24, mapping: '', id: 'Mystery Pad' });
  press.forEach(i => r.raw.add(i));
  return r;
}

test('2A.1 mapping: no override on a non-standard pad is rejected and lists every missing button', () => {
  const r = oddPad({}, [2]); r.at(0); r.at(80); r.raw.delete(2); r.at(100);
  const u = r.of('unsupported')[0];
  assert.equal(u.code, 'nonstandard-mapping');
  assert.deepEqual(u.missing, [...REQUIRED_BUTTONS]);
  assert.equal(r.of('strike').length, 0);
});

test('2A.1 mapping: camera-only override does not make the rest of a non-standard pad look supported', () => {
  const r = oddPad({ buttons: { camera: 22 } }, [2, 22]);
  r.at(0); r.at(50); r.raw.delete(2); r.raw.delete(22); r.at(100);
  assert.equal(r.of('strike').length, 0);
  assert.equal(r.of('camera').length, 0);
  const u = r.of('unsupported')[0];
  assert.equal(u.code, 'nonstandard-mapping');
  assert.ok(u.missing.includes('west') && !u.missing.includes('camera'));
});

test('2A.1 mapping: partial combat override is rejected and names exactly the missing buttons', () => {
  const partial = { south: 10, east: 11, west: 12, north: 13, l1: 14, r1: 15, l2: 16, r2: 17 }; // no d-pad
  const r = oddPad({ buttons: partial }, [12]);
  r.at(0); r.at(70); r.raw.delete(12); r.at(100);
  assert.equal(r.of('strike').length, 0);
  assert.deepEqual(r.of('unsupported')[0].missing, ['up', 'down', 'left', 'right']);
});

test('2A.1 mapping: invalid (negative / non-integer) override indices count as missing', () => {
  const r = oddPad({ buttons: { ...FULL, west: -1, north: 2.5 } });
  r.at(0);
  assert.deepEqual(r.of('unsupported')[0].missing, ['west', 'north']);
});

test('2A.1 mapping: complete override works on a non-standard pad and uses only the supplied indices', () => {
  const r = oddPad({ buttons: FULL }, [12]);              // west on custom index 12
  r.at(0); r.raw.delete(12); r.at(60);
  const s = r.of('strike');
  assert.equal(s.length, 1); assert.equal(s[0].button, 'west'); assert.equal(s[0].kind, 'straight');
  assert.equal(r.of('unsupported').some(e => e.code === 'nonstandard-mapping'), false);
  // standard index 2 (which would be "west" on a standard pad) is NOT used
  const q = oddPad({ buttons: FULL }, [2]); q.at(0); q.raw.delete(2); q.at(60);
  assert.equal(q.of('strike').length, 0);
});

test('2A.1 mapping: complete override does not silently assign optional buttons (start, camera)', () => {
  const r = oddPad({ buttons: FULL }, [9, 8]);   // the standard Options/Menu and View/Create positions
  r.at(0); r.at(50);
  assert.equal(r.of('pause').length, 0); assert.equal(r.of('camera').length, 0);
  assert.equal(r.of('unsupported').filter(e => e.code === 'camera-unmapped').length, 1);
  const c = oddPad({ buttons: { ...FULL, camera: 22 } }, [22]); c.at(0); c.raw.delete(22); c.at(50);
  assert.equal(c.of('camera').length, 1);
});

test('2A.1 mapping: sticks on a non-standard pad stay at rest unless axes are configured', () => {
  let r = oddPad({ buttons: FULL }); r.axes = [0, 0, 0, 0, 0, 1, 0]; r.at(0);
  assert.equal(r.h.getSnapshot().move.mag, 0);
  assert.equal(r.of('unsupported').filter(e => e.code === 'nonstandard-axes-unmapped').length, 1);
  r = oddPad({ buttons: FULL, axes: { lx: 5, ly: 6, rx: 0, ry: 1 } }); r.axes = [0, 0, 0, 0, 0, 1, 0]; r.at(0);
  assert.equal(r.h.getSnapshot().move.x, 1);
  assert.equal(r.of('unsupported').some(e => e.code === 'nonstandard-axes-unmapped'), false);
});

test('2A.1 mapping: explicit allowStandardFallback opt-in uses standard indices and reports that it is a guess', () => {
  const r = oddPad({ allowStandardFallback: true }, [2]);
  r.at(0); r.raw.delete(2); r.at(60);
  assert.equal(r.of('strike').length, 1);
  const u = r.of('unsupported').filter(e => e.code === 'nonstandard-mapping-fallback');
  assert.equal(u.length, 1);
  const q = oddPad({ allowStandardFallback: false }, [2]); q.at(0); q.raw.delete(2); q.at(60);
  assert.equal(q.of('strike').length, 0);
});

test('2A.1 mapping: standard-mapping pads are unaffected by a partial override', () => {
  const r = new Rig('xbox', { handler: { buttons: { west: 14 } }, buttons: 17 });
  r.raw.add(14); r.at(0); r.raw.delete(14); r.at(80);
  assert.equal(r.of('strike')[0].button, 'west');
  assert.equal(r.of('unsupported').length, 0);
});

// ---- 3. touch capabilities
test('2A.1 touch: PUSH, SIDE L and SIDE R are all mapped (no null entries in the layout)', () => {
  for (const id of ['push', 'sidel', 'sider']) assert.ok(Array.isArray(TOUCH_LAYOUT[id]) && TOUCH_LAYOUT[id].length === 1, id);
  assert.deepEqual(Object.entries(TOUCH_LAYOUT).filter(([, v]) => !v), []);
});

test('2A.1 touch: SIDE L / SIDE R emit left/right sidesteps once per tap, no strikes', () => {
  const h = new InputHandler(); const t = new TouchAdapter(h); const log = [];
  t.press('sidel'); log.push(...t.update(0)); log.push(...t.update(16)); t.release('sidel'); log.push(...t.update(32));
  t.press('sider'); log.push(...t.update(100)); t.release('sider'); log.push(...t.update(116)); log.push(...t.update(300));
  const s = log.filter(e => e.type === 'sidestep');
  assert.deepEqual(s.map(e => e.direction), ['left', 'right']);
  assert.ok(s.every(e => e.source === 'touch'));
  assert.equal(log.filter(e => e.type === 'strike' || e.type === 'lunge').length, 0);
});

test('2A.1 touch: PUSH is contextual - push-off in a clinch, neutral push otherwise, never a rear hook', () => {
  let h = new InputHandler(); let t = new TouchAdapter(h); let log = [];
  t.press('push'); log.push(...t.update(0, { clinched: true })); t.release('push'); log.push(...t.update(60, { clinched: true })); log.push(...t.update(300, { clinched: true }));
  assert.deepEqual(log.filter(e => e.type === 'pushOff' || e.type === 'push' || e.type === 'strike').map(e => e.type), ['pushOff']);
  h = new InputHandler(); t = new TouchAdapter(h); log = [];
  t.press('push'); log.push(...t.update(0, { clinched: false })); t.release('push'); log.push(...t.update(60)); log.push(...t.update(300));
  assert.deepEqual(log.filter(e => e.type === 'pushOff' || e.type === 'push' || e.type === 'strike').map(e => e.type), ['push']);
  assert.equal(log.find(e => e.type === 'push').context, 'neutral');
});

test('2A.1 touch: push and sidestep buttons do not conflict with strike or hook buttons pressed together', () => {
  const h = new InputHandler(); const t = new TouchAdapter(h); const log = [];
  t.press('rhook'); t.press('sidel'); log.push(...t.update(0)); t.release('rhook'); t.release('sidel'); log.push(...t.update(70));
  assert.equal(log.filter(e => e.type === 'strike').length, 1);
  assert.equal(log.find(e => e.type === 'strike').button, 'east');
  assert.equal(log.filter(e => e.type === 'sidestep').length, 1);
  assert.equal(log.filter(e => e.type === 'push' || e.type === 'pushOff').length, 0);
});

test('2A.1 touch: gamepad polling never produces the virtual touch buttons', () => {
  const r = new Rig('ps5');
  for (let i = 0; i < 18; i++) r.raw.add(i);
  r.at(0); r.at(50);
  assert.equal(r.of('push').length, 0);
  assert.equal(r.log.filter(e => e.type === 'sidestep' && e.source === 'touch').length, 0);
});
