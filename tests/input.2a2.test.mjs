// tests/input.2a2.test.mjs - Stage 2A.2 tests. Run the whole suite with:  node --test --test-reporter=spec tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  InputHandler, TouchAdapter, TOUCH_LAYOUT, PROFILES, clampConfig, resolveCameraButton,
  PadObserver, SourceSwitcher,
} from '../input.mjs';

const PS5_ID = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)';
const XBOX_ID = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)';
const IDX = { south: 0, east: 1, west: 2, north: 3, l1: 4, r1: 5, l2: 6, r2: 7, start: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15 };

class Rig {
  constructor(profile = 'ps5', opts = {}) {
    this.h = new InputHandler(opts.handler || {});
    this.id = profile === 'ps5' ? PS5_ID : XBOX_ID;
    this.nb = opts.buttons ?? (profile === 'ps5' ? 18 : 17);
    this.down = new Set(); this.raw = new Set(); this.axes = [0, 0, 0, 0]; this.ctx = {}; this.log = [];
  }
  pad() {
    const buttons = Array.from({ length: this.nb }, () => ({ pressed: false, value: 0 }));
    for (const n of this.down) if (IDX[n] < this.nb) buttons[IDX[n]] = { pressed: true, value: 1 };
    for (const i of this.raw) if (i < this.nb) buttons[i] = { pressed: true, value: 1 };
    return { id: this.id, mapping: 'standard', buttons, axes: [...this.axes] };
  }
  at(t, { press = [], release = [], axes, ctx } = {}) {
    press.forEach(n => this.down.add(n)); release.forEach(n => this.down.delete(n));
    if (axes) this.axes = axes;
    if (ctx) this.ctx = ctx;
    const ev = this.h.update(t, this.pad(), this.ctx);
    this.log.push(...ev); return ev;
  }
  of(type) { return this.log.filter(e => e.type === type); }
}
const ACTIONS = new Set(['strike', 'push', 'pushOff', 'clinch', 'stanceSwitch', 'sidestep', 'pivot', 'lunge', 'feint', 'clinchStrike', 'taunt', 'camera', 'pause']);
const actionTypes = r => r.log.filter(e => ACTIONS.has(e.type)).map(e => e.type);

// ================================================================ 1. flick: pivot / sidestep / lunge
function flickRig(axesOut, returnAt, extra = {}) {
  const r = new Rig();
  r.at(0); r.at(40, { axes: axesOut }); if (returnAt != null) r.at(40 + returnAt, { axes: [0, 0, 0, 0] });
  return r;
}

test('pivot: lateral flick that snaps back within 200ms confirms (199/200 yes, 201 no)', () => {
  for (const [dt, n] of [[10, 1], [199, 1], [200, 1], [201, 0]]) {
    const r = flickRig([1, 0, 0, 0], dt);
    assert.equal(r.of('pivot').length, n, `snap back after ${dt}ms`);
    if (n) { assert.equal(r.of('pivot')[0].direction, 'right'); assert.equal(r.of('pivot')[0].flickT, 40); }
  }
});

test('pivot: direction follows the flick and the informational lunge still fires at the flick', () => {
  const r = flickRig([-1, 0, 0, 0], 60);
  assert.equal(r.of('pivot')[0].direction, 'left');
  assert.equal(r.of('lunge').length, 1); assert.equal(r.of('lunge')[0].lateral, true); assert.equal(r.of('lunge')[0].t, 40);
  assert.ok(r.of('pivot')[0].t > r.of('lunge')[0].t);
});

test('pivot: a sustained lateral push (normal strafing) never pivots, even after release much later', () => {
  const r = new Rig();
  r.at(0); r.at(40, { axes: [1, 0, 0, 0] });
  for (let t = 60; t <= 1000; t += 20) r.at(t);
  r.at(1020, { axes: [0, 0, 0, 0] });
  assert.equal(r.of('pivot').length, 0);
  assert.equal(r.of('sidestep').length, 0);
});

test('pivot: slow ramps and half-tilt strafing never pivot', () => {
  const r = new Rig();
  r.at(0); r.at(100, { axes: [0.5, 0, 0, 0] }); r.at(200, { axes: [1, 0, 0, 0] }); r.at(260, { axes: [0, 0, 0, 0] });
  assert.equal(r.of('pivot').length + r.of('lunge').length, 0);
});

test('pivot: forward, backward and diagonal flicks never pivot and are marked non-lateral', () => {
  for (const axes of [[0, -1, 0, 0], [0, 1, 0, 0], [0.7, -0.714, 0, 0], [-0.7, 0.714, 0, 0]]) {
    const r = flickRig(axes, 60);
    assert.equal(r.of('pivot').length, 0, JSON.stringify(axes));
    assert.equal(r.of('lunge').length, 1); assert.equal(r.of('lunge')[0].lateral, false);
    assert.equal(r.of('sidestep').length, 0);
  }
});

test('pivot: forward flick with R1 held does not sidestep, pivot or consume R1 (a quick R1 tap still clinches)', () => {
  const r = new Rig();
  r.at(0, { press: ['r1'] }); r.at(40, { axes: [0, -1, 0, 0] }); r.at(80, { axes: [0, 0, 0, 0] }); r.at(100, { release: ['r1'] });
  assert.equal(r.of('sidestep').length, 0); assert.equal(r.of('pivot').length, 0);
  assert.deepEqual(r.of('clinch').map(e => e.mode), ['tap']);
});

test('sidestep: R1 + lateral flick is an immediate sidestep, consumes R1 and never also pivots or clinches', () => {
  const r = new Rig();
  r.at(0, { press: ['r1'] }); r.at(40, { axes: [-1, 0, 0, 0] });
  assert.equal(r.of('sidestep').length, 1); assert.equal(r.of('sidestep')[0].direction, 'left'); assert.equal(r.of('sidestep')[0].t, 40);
  r.at(80, { axes: [0, 0, 0, 0] }); r.at(100, { release: ['r1'] }); r.at(400);
  assert.equal(r.of('pivot').length, 0); assert.equal(r.of('clinch').length, 0);
});

test('sidestep: R1 pressed 44/45ms after a lateral flick upgrades it to a sidestep, 46ms does not', () => {
  for (const [dt, side] of [[44, 1], [45, 1], [46, 0]]) {
    const r = new Rig();
    r.at(0); r.at(40, { axes: [1, 0, 0, 0] }); r.at(40 + dt, { press: ['r1'] }); r.at(110, { axes: [0, 0, 0, 0] }); r.at(150, { release: ['r1'] });
    assert.equal(r.of('sidestep').length, side, `R1 +${dt}ms`);
    assert.equal(r.of('pivot').length, side ? 0 : 1);
    assert.deepEqual(r.of('clinch').map(e => e.mode), side ? [] : ['tap']);
  }
});

test('pivot: re-arms only after the stick falls back; a second flick pivots again', () => {
  const r = new Rig();
  r.at(0); r.at(40, { axes: [1, 0, 0, 0] }); r.at(80, { axes: [0, 0, 0, 0] });
  r.at(120, { axes: [-1, 0, 0, 0] }); r.at(160, { axes: [0, 0, 0, 0] });
  assert.deepEqual(r.of('pivot').map(e => e.direction), ['right', 'left']);
});

test('pivot: config is clamped (pivotReturnMs never above 200)', () => {
  assert.equal(clampConfig({ pivotReturnMs: 900 }).pivotReturnMs, 200);
  assert.equal(clampConfig({ pivotReturnMs: 1 }).pivotReturnMs, 50);
  assert.equal(clampConfig({}).pivotReturnMs, 200);
  const r = new Rig('ps5', { handler: { config: { pivotReturnMs: 900 } } });
  r.at(0); r.at(40, { axes: [1, 0, 0, 0] }); r.at(40 + 201, { axes: [0, 0, 0, 0] });
  assert.equal(r.of('pivot').length, 0);
});

test('pivot: lateral test uses the normalized direction (|x| >= 0.8)', () => {
  assert.equal(flickRig([0.9, -0.43, 0, 0], 50).of('lunge')[0].lateral, true);
  assert.equal(flickRig([0.6, -0.8, 0, 0], 50).of('lunge')[0].lateral, false);
});

// ================================================================ 2. R2 before a strike
test('feint: R2 pressed before a strike counts up to 67ms (66/67 yes, 68 no)', () => {
  for (const [dt, n] of [[10, 1], [66, 1], [67, 1], [68, 0]]) {
    const r = new Rig();
    r.at(0, { press: ['r2'] }); r.at(dt, { press: ['west'] }); r.at(dt + 70, { release: ['west'] });
    assert.equal(r.of('feint').length, n, `strike ${dt}ms after R2`);
    if (n) {
      const f = r.of('feint')[0], s = r.of('strike')[0];
      assert.equal(f.source, 'pre'); assert.equal(f.strikeId, s.id); assert.equal(s.feintRequestedAt, 0);
    }
  }
});

test('feint: a quick R2 tap (already released) before the strike still counts', () => {
  const r = new Rig();
  r.at(0, { press: ['r2'] }); r.at(30, { release: ['r2'] }); r.at(60, { press: ['west'] }); r.at(130, { release: ['west'] });
  assert.equal(r.of('feint').length, 1); assert.equal(r.of('feint')[0].source, 'pre');
});

test('feint: holding guard first and punching later is not a feint', () => {
  const r = new Rig();
  r.at(0, { press: ['r2'] }); r.at(150, { press: ['west'] }); r.at(220, { release: ['west'] });
  assert.equal(r.of('feint').length, 0);
});

test('feint: one R2 press feints at most one strike (pre then second strike, chord then next strike)', () => {
  let r = new Rig();
  r.at(0, { press: ['r2'] }); r.at(20, { press: ['west'] }); r.at(40, { press: ['north'] }); r.at(120, { release: ['west', 'north'] });
  assert.equal(r.of('feint').length, 1);
  assert.equal(r.of('strike').find(s => s.button === 'west').feintRequestedAt, 0);
  assert.equal(r.of('strike').find(s => s.button === 'north').feintRequestedAt, null);
  r = new Rig();
  r.at(0, { press: ['west'] }); r.at(20, { press: ['r2'] }); r.at(40, { press: ['north'] }); r.at(120, { release: ['west', 'north'] });
  assert.equal(r.of('feint').length, 1); assert.equal(r.of('feint')[0].source, 'chord');
});

test('feint: R2 and strike in the same frame is exactly one feint (no double count)', () => {
  const r = new Rig();
  r.at(0, { press: ['west', 'r2'] }); r.at(80, { release: ['west'] });
  assert.equal(r.of('feint').length, 1); assert.equal(r.of('feint')[0].source, 'chord');
});

test('feint: strike-then-R2 window is unchanged (45 yes, 46 no)', () => {
  for (const [dt, n] of [[45, 1], [46, 0]]) {
    const r = new Rig();
    r.at(0, { press: ['west'] }); r.at(dt, { press: ['r2'] });
    assert.equal(r.of('feint').length, n);
  }
});

test('feint: pre window is configurable and clamped to 50..80', () => {
  assert.equal(clampConfig({ feintPreMs: 5 }).feintPreMs, 50);
  assert.equal(clampConfig({ feintPreMs: 500 }).feintPreMs, 80);
  for (const [dt, n] of [[80, 1], [81, 0]]) {
    const r = new Rig('ps5', { handler: { config: { feintPreMs: 500 } } });
    r.at(0, { press: ['r2'] }); r.at(dt, { press: ['north'] });
    assert.equal(r.of('feint').length, n, `strike ${dt}ms after R2`);
  }
});

test('feint: R2 tapped before a strike while clinched does nothing', () => {
  const r = new Rig();
  r.at(0, { press: ['r2'], ctx: { clinched: true } }); r.at(30, { press: ['west'] });
  assert.equal(r.of('feint').length, 0); assert.equal(r.of('clinchStrike').length, 1);
});

// ================================================================ 3. L2 + R2 strikes stay head punches
test('zone: L2 alone is a body punch, L2 with R2 already held stays a head punch', () => {
  let r = new Rig();
  r.at(0, { press: ['l2'] }); r.at(10, { press: ['west'] }); r.at(70, { release: ['west'] });
  assert.equal(r.of('strike')[0].zone, 'body');
  r = new Rig();
  r.at(0, { press: ['l2', 'r2'] }); r.at(200, { press: ['west'] }); r.at(260, { release: ['west'] });
  assert.equal(r.of('strike')[0].zone, 'head'); assert.equal(r.h.getSnapshot().guard, 'body');
});

test('zone: a feint with L2 keeps the body zone (chord and pre)', () => {
  let r = new Rig();
  r.at(0, { press: ['l2', 'west'] }); r.at(20, { press: ['r2'] }); r.at(80, { release: ['west'] });
  assert.equal(r.of('feint')[0].source, 'chord'); assert.equal(r.of('strike')[0].zone, 'body');
  r = new Rig();
  r.at(0, { press: ['r2', 'l2'] }); r.at(20, { press: ['west'] }); r.at(90, { release: ['west'] });
  assert.equal(r.of('feint')[0].source, 'pre'); assert.equal(r.of('strike')[0].zone, 'body');
});

test('zone: bodyStrikeWithGuardHeld=true opts into body punches with R2 held', () => {
  const r = new Rig('ps5', { handler: { config: { bodyStrikeWithGuardHeld: true } } });
  r.at(0, { press: ['l2', 'r2'] }); r.at(200, { press: ['west'] }); r.at(260, { release: ['west'] });
  assert.equal(r.of('strike')[0].zone, 'body');
});

test('zone: touch BLOCK + BODY + jab is a head punch, BODY + jab is a body punch', () => {
  let h = new InputHandler(), t = new TouchAdapter(h), log = [];
  t.press('blk'); t.press('body'); log.push(...t.update(0)); t.press('jab'); log.push(...t.update(200)); t.release('jab'); log.push(...t.update(260));
  assert.equal(log.find(e => e.type === 'strike').zone, 'head');
  h = new InputHandler(); t = new TouchAdapter(h); log = [];
  t.press('body'); log.push(...t.update(0)); t.press('jab'); log.push(...t.update(20)); t.release('jab'); log.push(...t.update(80));
  assert.equal(log.find(e => e.type === 'strike').zone, 'body');
});

// ================================================================ 4. R1 interactions and R1 + Circle neutral push
test('R1: tap clinches, hold clinches once at 120ms (existing behavior preserved)', () => {
  let r = new Rig(); r.at(0, { press: ['r1'] }); r.at(60, { release: ['r1'] });
  assert.deepEqual(actionTypes(r), ['clinch']); assert.equal(r.of('clinch')[0].mode, 'tap');
  r = new Rig(); r.at(0, { press: ['r1'] }); r.at(130); r.at(400, { release: ['r1'] });
  assert.deepEqual(actionTypes(r), ['clinch']); assert.equal(r.of('clinch')[0].mode, 'hold');
});

test('R1+Circle: Circle while R1 is held is a neutral push only (no hook, no clinch on release)', () => {
  const r = new Rig();
  r.at(0, { press: ['r1'] }); r.at(50, { press: ['east'] }); r.at(110, { release: ['east'] }); r.at(115, { release: ['r1'] }); r.at(500);
  assert.deepEqual(actionTypes(r), ['push']);
  assert.equal(r.of('push')[0].context, 'neutral'); assert.equal(r.of('push')[0].source, 'r1+circle');
});

test('R1+Circle: same frame is one push and nothing else', () => {
  const r = new Rig();
  r.at(0, { press: ['r1', 'east'] }); r.at(60, { release: ['r1', 'east'] }); r.at(500);
  assert.deepEqual(actionTypes(r), ['push']);
});

test('R1+Circle: Circle first then R1 within 45ms cancels the pending hook and pushes; at 46ms the hook stands and R1 clinches', () => {
  let r = new Rig();
  r.at(0, { press: ['east'] }); r.at(45, { press: ['r1'] }); r.at(90, { release: ['east', 'r1'] }); r.at(500);
  assert.deepEqual(actionTypes(r), ['push']);
  assert.equal(r.of('push')[0].cancelledStrikeId != null, true);
  r = new Rig();
  r.at(0, { press: ['east'] }); r.at(46, { press: ['r1'] }); r.at(90, { release: ['east', 'r1'] }); r.at(500);
  assert.deepEqual(actionTypes(r).sort(), ['clinch', 'strike']);
});

test('R1+Circle: after a clinch hold already fired, Circle is a neutral push (one clinch, one push, no hook)', () => {
  const r = new Rig();
  r.at(0, { press: ['r1'] }); r.at(130); r.at(200, { press: ['east'] }); r.at(260, { release: ['east'] }); r.at(400, { release: ['r1'] }); r.at(600);
  assert.deepEqual(actionTypes(r), ['clinch', 'push']);
  assert.equal(r.of('clinch')[0].mode, 'hold');
});

test('R1+Circle: R1 spent by stance or sidestep does not turn Circle into a push', () => {
  let r = new Rig();
  r.at(0, { press: ['l1', 'r1'] }); r.at(100, { release: ['l1'] }); r.at(150, { press: ['east'] }); r.at(210, { release: ['east'] }); r.at(300, { release: ['r1'] }); r.at(600);
  assert.deepEqual(actionTypes(r).sort(), ['stanceSwitch', 'strike']);
  r = new Rig();
  r.at(0, { press: ['r1'] }); r.at(40, { axes: [1, 0, 0, 0] }); r.at(80, { axes: [0, 0, 0, 0] }); r.at(150, { press: ['east'] }); r.at(210, { release: ['east'] }); r.at(300, { release: ['r1'] }); r.at(600);
  assert.deepEqual(actionTypes(r).sort(), ['sidestep', 'strike']);
});

test('R1+Circle: R1 released first, or R1 pressed long before without being held, gives a normal rear hook', () => {
  const r = new Rig();
  r.at(0, { press: ['r1'] }); r.at(40, { release: ['r1'] }); r.at(200, { press: ['east'] }); r.at(260, { release: ['east'] }); r.at(600);
  assert.deepEqual(actionTypes(r).sort(), ['clinch', 'strike']);
  assert.equal(r.of('strike')[0].kind, 'hook');
});

test('R1+Circle: while clinched R1 is ignored and Circle is push-off only', () => {
  const r = new Rig();
  r.at(0, { press: ['r1', 'east'], ctx: { clinched: true } }); r.at(60, { release: ['r1', 'east'] });
  assert.deepEqual(actionTypes(r), ['pushOff']);
});

test('R1+Circle: each Circle press while R1 is held pushes once; R1 itself never clinches afterwards', () => {
  const r = new Rig();
  r.at(0, { press: ['r1'] }); r.at(20, { press: ['east'] }); r.at(40, { release: ['east'] }); r.at(60, { press: ['east'] }); r.at(80, { release: ['east'] });
  r.at(100, { release: ['r1'] }); r.at(500);
  assert.deepEqual(actionTypes(r), ['push', 'push']);
});

test('R1+Circle: R1 + another strike button is unaffected (jab plus clinch, two presses, two actions)', () => {
  const r = new Rig();
  r.at(0, { press: ['r1', 'west'] }); r.at(60, { release: ['r1', 'west'] }); r.at(500);
  assert.deepEqual(actionTypes(r).sort(), ['clinch', 'strike']);
  assert.equal(r.of('push').length, 0);
});

test('R1+Circle: touch PUSH is unchanged and every other Circle test still holds', () => {
  const h = new InputHandler(), t = new TouchAdapter(h), log = [];
  t.press('push'); log.push(...t.update(0, { clinched: false })); t.release('push'); log.push(...t.update(50));
  assert.deepEqual(log.filter(e => ACTIONS.has(e.type)).map(e => e.type), ['push']);
});

// ================================================================ 5. holdBuffer (hit-stop, pause)
function bufferedAt50() {
  const r = new Rig(); r.at(0, { press: ['west'] }); r.at(50, { release: ['west'] });
  assert.equal(r.of('strike')[0].t, 50); return r;
}

test('holdBuffer: without a hold a strike expires 233ms after commit (unchanged)', () => {
  const r = bufferedAt50();
  assert.ok(r.h.peekStrike(50 + 232)); assert.equal(r.h.peekStrike(50 + 233), null);
});

test('holdBuffer: a 100ms hit-stop hold extends the expiry by exactly 100ms', () => {
  const r = bufferedAt50();
  r.h.holdBuffer(100, 200);
  assert.ok(r.h.peekStrike(50 + 233 + 99)); assert.equal(r.h.peekStrike(50 + 233 + 100), null);
});

test('holdBuffer: a 5 second pause hold keeps the strike alive for 5s of paused time', () => {
  const r = bufferedAt50();
  r.h.holdBuffer(5000, 5100);
  assert.ok(r.h.peekStrike(50 + 232 + 5000)); assert.equal(r.h.peekStrike(50 + 233 + 5000), null);
});

test('holdBuffer: holds accumulate (frame by frame holds equal one big hold)', () => {
  const r = bufferedAt50();
  for (let t = 66; t <= 66 + 16 * 5; t += 16) r.h.holdBuffer(16, t);
  assert.ok(r.h.peekStrike(50 + 233 + 96 - 1)); assert.equal(r.h.peekStrike(50 + 233 + 96), null);
});

test('holdBuffer: an already expired strike is never revived by a later hold', () => {
  const r = bufferedAt50();
  r.h.holdBuffer(100, 400);
  assert.equal(r.h.peekStrike(400), null); assert.equal(r.h.getBufferedStrikes(400).length, 0);
  const ev = r.h.update(420, r.pad(), {});
  assert.equal(ev.filter(e => e.type === 'strikeExpired').length, 1);
});

test('holdBuffer: a strike committed during a hold does not age while the hold lasts', () => {
  const r = new Rig();
  r.at(0, { press: ['west'] }); r.at(50, { release: ['west'] });
  r.h.holdBuffer(16, 66);
  for (let t = 82; t <= 300; t += 16) r.h.holdBuffer(16, t);
  assert.ok(r.h.peekStrike(300));
  const total = (Math.floor((300 - 82) / 16) + 1) * 16 + 16;
  assert.ok(r.h.peekStrike(50 + 232 + total)); assert.equal(r.h.peekStrike(50 + 233 + total), null);
});

test('holdBuffer: ignores zero, negative and NaN; ack and flush still work after holds', () => {
  const r = bufferedAt50();
  r.h.holdBuffer(0, 100); r.h.holdBuffer(-5, 100); r.h.holdBuffer(NaN, 100);
  assert.equal(r.h.peekStrike(50 + 233), null);
  const q = bufferedAt50(); q.h.holdBuffer(50, 100);
  const id = q.h.peekStrike(100).id;
  assert.equal(q.h.ackStrike(id), true); assert.equal(q.h.ackStrike(id), false);
  const f = bufferedAt50(); f.h.holdBuffer(50, 100); assert.equal(f.h.flushStrikes('x'), 1); assert.equal(f.h.peekStrike(100), null);
});

// ================================================================ 6. source switching
const idleObs = { pad: { connected: true, pressed: false, held: false, stick: 0 }, touch: { pointerDown: false, held: false } };

test('switcher: starts on touch, an idle connected pad (even with stick drift) never takes over', () => {
  const sw = new SourceSwitcher(), po = new PadObserver();
  const drift = [[0, 0], [0.15, -0.1], [0.3, 0.2], [0.35, 0.35], [-0.4, 0.1]];
  let t = 0;
  for (let i = 0; i < 400; i++, t += 16) {
    const [x, y] = drift[i % drift.length];
    const gp = { buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes: [x, y, y, x] };
    const obs = po.observe(gp);
    assert.equal(sw.update(t, { pad: obs, touch: { pointerDown: false, held: false } }), null);
  }
  assert.equal(sw.current, 'touch');
});

test('switcher: stick threshold is 0.5 after deadzone (raw 0.59 no, raw 0.6 and 0.7 switch)', () => {
  let sw = new SourceSwitcher();
  assert.equal(sw.update(0, { pad: { connected: true, stick: applyRaw(0.59) } }), null);
  for (const raw of [0.6, 0.7]) {
    sw = new SourceSwitcher();
    assert.deepEqual(sw.update(0, { pad: { connected: true, stick: applyRaw(raw) } }), { from: 'touch', to: 'pad', t: 0 });
  }
});
function applyRaw(v) { return (v - 0.2) / 0.8; }

test('switcher: a deliberate pad press takes over from idle touch immediately and the pad press itself is observed', () => {
  const sw = new SourceSwitcher(), po = new PadObserver();
  const gp = { buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 2, value: i === 2 ? 1 : 0 })), axes: [0, 0, 0, 0] };
  const r = sw.update(1000, { pad: po.observe(gp), touch: {} });
  assert.deepEqual(r, { from: 'touch', to: 'pad', t: 1000 });
  assert.equal(sw.current, 'pad');
});

test('switcher: touch tap during pad activity does not switch; after 400ms idle it does', () => {
  const sw = new SourceSwitcher({ initial: 'pad' });
  sw.update(0, { pad: { connected: true, pressed: true, held: false, stick: 0 } });
  assert.equal(sw.update(100, { pad: { connected: true }, touch: { pointerDown: true, held: true } }), null);
  assert.equal(sw.update(399, { pad: { connected: true }, touch: { pointerDown: true } }), null);
  const r = sw.update(400, { pad: { connected: true }, touch: { pointerDown: true } });
  assert.deepEqual(r, { from: 'pad', to: 'touch', t: 400 });
});

test('switcher: a held button or held trigger on the current source blocks switching indefinitely', () => {
  const sw = new SourceSwitcher({ initial: 'pad' });
  sw.update(0, { pad: { connected: true, pressed: true, held: true, stick: 0 } });
  for (let t = 100; t < 6000; t += 100) assert.equal(sw.update(t, { pad: { connected: true, held: true, pressed: false, stick: 0 }, touch: { pointerDown: true, held: true } }), null);
  assert.equal(sw.current, 'pad');
  assert.equal(sw.update(6000, { pad: { connected: true, held: false }, touch: { pointerDown: true } }), null);
  assert.deepEqual(sw.update(6400, { pad: { connected: true, held: false }, touch: { pointerDown: true } }), { from: 'pad', to: 'touch', t: 6400 });
});

test('switcher: a trigger held on the inactive pad is not activity and does not switch back', () => {
  const sw = new SourceSwitcher({ initial: 'touch' });
  sw.update(0, { touch: { pointerDown: true, held: true } });
  for (let t = 100; t < 3000; t += 100) assert.equal(sw.update(t, { pad: { connected: true, pressed: false, held: true, stick: 0 }, touch: { held: false } }), null);
  assert.equal(sw.current, 'touch');
});

test('switcher: dwell prevents flip-flopping (300ms)', () => {
  const sw = new SourceSwitcher({ idleMs: 100 });
  assert.ok(sw.update(1000, { pad: { connected: true, pressed: true } }));
  assert.equal(sw.update(1250, { pad: { connected: true }, touch: { pointerDown: true } }), null);
  assert.ok(sw.update(1300, { pad: { connected: true }, touch: { pointerDown: true } }));
});

test('PadObserver: reports new presses only on edges, held, analog triggers at 0.5, and disconnect', () => {
  const po = new PadObserver();
  const mk = (...on) => ({ buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: on.includes(i), value: on.includes(i) ? 1 : 0 })), axes: [0, 0, 0, 0] });
  assert.equal(po.observe(mk()).pressed, false);
  let o = po.observe(mk(7)); assert.equal(o.pressed, true); assert.equal(o.held, true);
  o = po.observe(mk(7)); assert.equal(o.pressed, false); assert.equal(o.held, true);
  const analog = mk(); analog.buttons[6] = { pressed: false, value: 0.49 }; assert.equal(po.observe(analog).held, false);
  analog.buttons[6] = { pressed: false, value: 0.5 }; assert.equal(po.observe(analog).pressed, true);
  assert.equal(po.observe(null).connected, false);
});

// ---- deactivate(): no phantom combat actions across a source switch
test('deactivate: pending strike is discarded, not committed, and nothing fires when the button is released later', () => {
  const r = new Rig();
  r.at(0, { press: ['west'] });
  const ev = r.h.deactivate(20);
  assert.deepEqual(ev.map(e => e.type), ['strikesFlushed', 'deactivated']);
  assert.equal(ev[0].pendingCancelled, 1);
  r.at(80, { release: ['west'] }); r.at(200);
  assert.equal(r.of('strike').length, 0);
  assert.equal(r.log.length, 0);
});

test('deactivate: buffered strikes are flushed', () => {
  const r = new Rig(); r.at(0, { press: ['west'] }); r.at(60, { release: ['west'] });
  assert.equal(r.h.getBufferedStrikes(70).length, 1);
  const ev = r.h.deactivate(80, 'source-switch');
  assert.equal(ev.find(e => e.type === 'strikesFlushed').count, 1);
  assert.equal(r.h.getBufferedStrikes(90).length, 0);
});

test('deactivate: a held trigger and guard are released at once and stay ignored until physically released', () => {
  const r = new Rig();
  r.at(0, { press: ['r2'] }); assert.equal(r.h.getSnapshot().guard, 'high');
  const ev = r.h.deactivate(50);
  assert.equal(ev.find(e => e.type === 'guard').mode, 'none');
  const mark = r.log.length;
  r.at(100); r.at(200);
  assert.equal(r.h.getSnapshot().guard, 'none'); assert.equal(r.log.length, mark);
  r.at(300, { release: ['r2'] }); r.at(400, { press: ['r2'] });
  assert.equal(r.h.getSnapshot().guard, 'high');
});

test('deactivate: held R1, L1, Circle and D-pad at switch time cannot fire clinch, stance, push, taunt or loose movement later', () => {
  const r = new Rig();
  r.at(0, { press: ['r1', 'l1', 'east', 'down', 'up'] });
  r.log.length = 0;
  r.h.deactivate(30);
  r.at(100); r.at(200, { release: ['r1', 'l1', 'east', 'down', 'up'] }); r.at(500);
  assert.equal(r.log.length, 0);
});

test('deactivate: a pending lateral flick and a mid-flick stick cannot become a pivot later', () => {
  const r = new Rig();
  r.at(0); r.at(40, { axes: [1, 0, 0, 0] });
  r.h.deactivate(50);
  r.at(80, { axes: [0, 0, 0, 0] }); r.at(300);
  assert.equal(r.of('pivot').length, 0);
});

test('deactivate: the next fresh press after a switch works normally and handler state persists', () => {
  const r = new Rig();
  r.at(0, { press: ['up'] }); assert.equal(r.h.getSnapshot().looseMovement, true);
  r.at(20, { release: ['up'] });
  r.h.deactivate(40);
  assert.equal(r.h.getSnapshot().looseMovement, true);
  r.at(100, { press: ['west'] }); r.at(160, { release: ['west'] });
  assert.equal(r.of('strike').length, 1);
});

test('deactivate: the recent-strike feint fallback cannot fire from before the switch', () => {
  const r = new Rig(); r.at(0, { press: ['west'] }); r.at(50, { release: ['west'] });
  r.h.deactivate(60);
  r.at(100, { press: ['r2'] });
  assert.equal(r.of('feint').length, 0);
});

test('deactivate fuzz: after a switch, releasing whatever was held and drifting sticks never produces an event', () => {
  let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const names = ['south', 'east', 'west', 'north', 'l1', 'r1', 'l2', 'r2', 'up', 'down', 'left', 'right'];
  for (let iter = 0; iter < 300; iter++) {
    const r = new Rig(); let t = 0;
    const steps = 3 + Math.floor(rnd() * 8);
    for (let i = 0; i < steps; i++, t += 7 + Math.floor(rnd() * 40)) {
      const n = names[Math.floor(rnd() * names.length)];
      if (r.down.has(n)) r.at(t, { release: [n] }); else r.at(t, { press: [n] });
      if (rnd() < 0.2) r.at(t += 5, { axes: [rnd() * 2 - 1, rnd() * 2 - 1, 0, 0] });
    }
    r.h.deactivate(t);
    const mark = r.log.length;
    for (const n of [...r.down]) { t += 5 + Math.floor(rnd() * 300); r.at(t, { release: [n] }); }
    for (let k = 0; k < 6; k++) { t += 20; r.at(t, { axes: [0.1, 0.1, 0.1, 0.1] }); }
    t += 600; r.at(t, { axes: [0, 0, 0, 0] });
    assert.deepEqual(r.log.slice(mark).map(e => e.type), [], `iteration ${iter}`);
  }
});

test('source switching during combat (real handlers): pad busy blocks touch, idle pad hands over cleanly', () => {
  const pad = new Rig(), ph = pad.h, th = new InputHandler(), ta = new TouchAdapter(th);
  const sw = new SourceSwitcher({ initial: 'pad' }), po = new PadObserver();
  const frame = (t, touchDown = false) => {
    const obs = po.observe(pad.pad());
    const sw1 = sw.update(t, { pad: obs, touch: { pointerDown: touchDown, held: ta._ids.size > 0 } });
    return sw1;
  };
  pad.at(0, { press: ['west'] }); assert.equal(frame(0), null);
  pad.at(30, { press: ['r2'] }); assert.equal(frame(30, true), null);        // touch tap while pad is held: no switch
  pad.at(60, { release: ['west'] }); assert.equal(frame(60, true), null);
  assert.equal(pad.of('strike').length, 1);
  pad.at(100, { release: ['r2'] }); frame(100);
  for (let t = 116; t < 450; t += 16) { pad.at(t); assert.equal(frame(t, t > 300), null); }   // last pad activity at 60: still pad until 460
  const sw2 = frame(470, true);
  assert.deepEqual(sw2, { from: 'pad', to: 'touch', t: 470 });
  const ev = ph.deactivate(470);
  assert.ok(ev.every(e => e.type !== 'strike'));
  ta.press('jab'); const tev = ta.update(470); ta.release('jab'); const tev2 = ta.update(540);
  assert.equal([...tev, ...tev2].filter(e => e.type === 'strike').length, 1);
});

test('source switching: touch to pad hands over without a phantom strike from touch buttons still down', () => {
  const th = new InputHandler(), ta = new TouchAdapter(th);
  ta.press('jab'); ta.update(0);
  ta.releaseAll(); const ev = th.deactivate(20);
  assert.equal(ev.filter(e => e.type === 'strike').length, 0);
  const after = [...ta.update(40), ...ta.update(200)];
  assert.equal(after.filter(e => ACTIONS.has(e.type)).length, 0);
});

test('source switching: held touch BLOCK is released on switch and guard drops to none', () => {
  const th = new InputHandler(), ta = new TouchAdapter(th);
  ta.press('blk'); ta.update(0); assert.equal(th.getSnapshot().guard, 'high');
  ta.releaseAll(); const ev = th.deactivate(10);
  assert.equal(th.getSnapshot().guard, 'none'); assert.equal(ev.find(e => e.type === 'guard').mode, 'none');
  ta.update(30); assert.equal(th.getSnapshot().guard, 'none');
});

// ================================================================ 7. touch pause and camera
test('touch: PAUSE button maps to the pause event once per tap; releaseAll clears every held touch input', () => {
  assert.deepEqual([...TOUCH_LAYOUT.pause], ['start']);
  const h = new InputHandler(), t = new TouchAdapter(h), log = [];
  t.press('pause'); log.push(...t.update(0)); log.push(...t.update(16)); t.release('pause'); log.push(...t.update(32));
  assert.equal(log.filter(e => e.type === 'pause').length, 1);
  t.press('blk'); t.press('body'); t.setStick('left', 1, 0); t.releaseAll();
  assert.deepEqual(t.snapshot().buttons, {}); assert.deepEqual(t.snapshot().sticks.left, { x: 0, y: 0 });
  assert.ok(t.press('blk'));
  t.release('blk'); assert.equal(t.snapshot().buttons.r2, false);
});

test('camera: resolveCameraButton picks touchpad, then Create fallback, never assumes either', () => {
  assert.deepEqual(resolveCameraButton('ps5', 18), { index: 17, source: 'primary' });
  assert.deepEqual(resolveCameraButton('ps5', 17), { index: 8, source: 'fallback', primary: 17 });
  assert.deepEqual(resolveCameraButton('ps5', 8), { index: null, source: 'unavailable', primary: 17 });
  assert.deepEqual(resolveCameraButton('xbox', 17), { index: 8, source: 'primary' });
  assert.deepEqual(resolveCameraButton('generic', 17), { index: null, source: 'none' });
  assert.deepEqual(resolveCameraButton('ps5', 18, { camera: 11 }), { index: 11, source: 'override' });
  assert.equal(PROFILES.ps5.cameraFallback, 8);
});

test('camera: PS5 reporting 17 buttons falls back to Create (index 8), reported once', () => {
  const r = new Rig('ps5', { buttons: 17 });
  r.raw.add(8); r.at(0); r.raw.delete(8); r.at(30); r.raw.add(8); r.at(60); r.raw.delete(8); r.at(90);
  assert.equal(r.of('camera').length, 2);
  const u = r.of('unsupported');
  assert.equal(u.length, 1); assert.equal(u[0].code, 'camera-button-not-exposed'); assert.equal(u[0].fallback, 8);
});

test('camera: PS5 reporting 18 buttons uses the touchpad and Create does nothing', () => {
  let r = new Rig('ps5', { buttons: 18 });
  r.raw.add(17); r.at(0); r.raw.delete(17); r.at(40);
  assert.equal(r.of('camera').length, 1); assert.equal(r.of('unsupported').length, 0);
  r = new Rig('ps5', { buttons: 18 }); r.raw.add(8); r.at(0); r.raw.delete(8); r.at(40);
  assert.equal(r.of('camera').length, 0);
});

test('camera: PS5 with too few buttons for either is reported and nothing is remapped', () => {
  const r = new Rig('ps5', { buttons: 8 });
  r.raw.add(7); r.at(0); r.at(50);
  assert.equal(r.of('camera').length, 0);
  assert.equal(r.of('unsupported').length, 1);
});

test('camera: Xbox View (index 8) and an explicit override still work; non-standard pads never guess a camera button', () => {
  let r = new Rig('xbox'); r.raw.add(8); r.at(0); r.raw.delete(8); r.at(40);
  assert.equal(r.of('camera').length, 1);
  r = new Rig('ps5', { buttons: 18, handler: { buttons: { camera: 11 } } }); r.raw.add(11); r.at(0); r.raw.delete(11); r.at(40);
  assert.equal(r.of('camera').length, 1);
  const h = new InputHandler({ buttons: { south: 10, east: 11, west: 12, north: 13, l1: 14, r1: 15, l2: 16, r2: 17, up: 18, down: 19, left: 20, right: 21 } });
  const pad = { id: 'Mystery', mapping: '', buttons: Array.from({ length: 24 }, (_, i) => ({ pressed: i === 17 || i === 8, value: 1 })), axes: [] };
  const ev = [...h.update(0, pad, {}), ...h.update(50, pad, {})];
  assert.equal(ev.filter(e => e.type === 'camera').length, 0);
});

test('placeholders: stance, loose movement and checkHook are still reported but documented as not implemented in the game', async () => {
  const { readFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const { dirname, join } = await import('node:path');
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'input.mjs'), 'utf8');
  assert.match(src, /NOT IMPLEMENTED IN GAME/);
  for (const w of ['stance switch', 'loose movement', 'checkHook']) assert.ok(src.includes(w), w);
});
