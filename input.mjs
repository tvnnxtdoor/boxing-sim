// input.mjs - Boxing Sim independent input interpretation layer (Stage 2A).
// Pure logic: no DOM, no Three.js, no fighter objects, no game state, no simulation ticks.
// All timing uses caller-supplied real timestamps in milliseconds (e.g. requestAnimationFrame time).
// Output: timestamped logical actions + continuous snapshots. The combat state machine decides what they mean.

export const DEFAULT_CONFIG = Object.freeze({
  deadzone: 0.20,            // radial stick deadzone
  flickThreshold: 0.75,      // deadzone-rescaled magnitude that counts as a flick
  flickWindowMs: 80,         // rest -> threshold must happen within this window
  flickStartMax: 0.35,       // "rest" magnitude the flick must start from
  flickRearm: 0.5,           // magnitude the stick must fall below before another flick
  chordGraceMs: 45,          // clamped to 40..50
  tapHoldMs: 120,            // clamped to 100..130; held >= this is a heavy strike
  bufferExpiryMs: 233,
  bufferCapacity: 2,         // minimum 2
  feintMaxProgress: 0.4,     // R2 during first 40% of punch startup is a feint request
  feintRecentStrikeMs: 200,  // fallback when the caller gives no punchProgress
  analogPressThreshold: 0.5, // analog trigger value counted as pressed
});

export const GUARD_STYLES = Object.freeze(['High Guard', 'Philly Shell', 'Peek-a-Boo', 'Cross-Arm']);

// Logical button names are layout-neutral: south=Cross/A, east=Circle/B, west=Square/X, north=Triangle/Y.
const STD = { south: 0, east: 1, west: 2, north: 3, l1: 4, r1: 5, l2: 6, r2: 7, start: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15 };

export const PROFILES = Object.freeze({
  ps5: Object.freeze({
    name: 'PS5 DualSense',
    labels: { south: 'Cross', east: 'Circle', west: 'Square', north: 'Triangle', l1: 'L1', r1: 'R1', l2: 'L2', r2: 'R2', camera: 'Touchpad', start: 'Options' },
    // Index 17 is how some browsers expose the touchpad click. It is NOT assumed: it is used only if the pad reports it.
    // Index 8 (Create) is deliberately left unmapped so it can never become the camera button by accident.
    buttons: Object.freeze({ ...STD, camera: 17 }),
  }),
  xbox: Object.freeze({
    name: 'Xbox',
    labels: { south: 'A', east: 'B', west: 'X', north: 'Y', l1: 'LB', r1: 'RB', l2: 'LT', r2: 'RT', camera: 'View', start: 'Menu' },
    buttons: Object.freeze({ ...STD, camera: 8 }),
  }),
  generic: Object.freeze({
    name: 'Generic standard pad',
    labels: {},
    buttons: Object.freeze({ ...STD }), // camera intentionally unmapped: report it, never guess
  }),
});

// Strike resolution. Base buttons are direct; L1 is the punch modifier. Override with config.strikeTable.
export const DEFAULT_STRIKE_TABLE = Object.freeze({
  west:  { base: { hand: 'lead', kind: 'straight' }, l1: { hand: 'lead', kind: 'upper' } },
  north: { base: { hand: 'rear', kind: 'straight' }, l1: { hand: 'rear', kind: 'upper' } },
  south: { base: { hand: 'lead', kind: 'hook' },     l1: { hand: 'lead', kind: 'checkHook' } },
  east:  { base: { hand: 'rear', kind: 'hook' },     l1: { hand: 'rear', kind: 'checkHook' } },
});

const STRIKE_BUTTONS = ['west', 'north', 'south', 'east'];
// 'push', 'sidestepLeft' and 'sidestepRight' are virtual (touch-only) logical buttons; no gamepad index maps to them.
const ALL_BUTTONS = ['south', 'east', 'west', 'north', 'l1', 'r1', 'l2', 'r2', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right', 'camera', 'push', 'sidestepLeft', 'sidestepRight'];
// A non-standard controller must explicitly supply all of these (see opts.buttons) or opt in to standard fallback.
export const REQUIRED_BUTTONS = Object.freeze(['south', 'east', 'west', 'north', 'l1', 'r1', 'l2', 'r2', 'up', 'down', 'left', 'right']);
const STD_AXES = Object.freeze({ lx: 0, ly: 1, rx: 2, ry: 3 });
const validIndex = v => Number.isInteger(v) && v >= 0;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function clampConfig(c = {}) {
  const o = { ...DEFAULT_CONFIG, ...c };
  o.chordGraceMs = clamp(o.chordGraceMs, 40, 50);
  o.tapHoldMs = clamp(o.tapHoldMs, 100, 130);
  o.bufferCapacity = Math.max(2, Math.floor(o.bufferCapacity));
  o.strikeTable = c.strikeTable || DEFAULT_STRIKE_TABLE;
  return o;
}

export function applyDeadzone(x, y, dz = DEFAULT_CONFIG.deadzone) {
  const m = Math.hypot(x, y);
  if (!(m >= dz)) return { x: 0, y: 0, mag: 0 };
  const s = Math.min(1, (m - dz) / (1 - dz));
  return { x: (x / m) * s, y: (y / m) * s, mag: s };
}

export function detectProfile(gp) {
  const id = String((gp && gp.id) || '').toLowerCase();
  if (/xbox|045e|xinput/.test(id)) return 'xbox';
  if (/dualsense|054c/.test(id)) return 'ps5';
  return 'generic';
}

function compass8(x, y) {
  const names = ['right', 'up-right', 'up', 'up-left', 'left', 'down-left', 'down', 'down-right'];
  const a = Math.atan2(y, x);
  return names[(Math.round(a / (Math.PI / 4)) + 8) % 8];
}

export class InputHandler {
  constructor(opts = {}) {
    this.cfg = clampConfig(opts.config);
    this.profileSetting = opts.profile || 'auto';   // 'auto' | 'ps5' | 'xbox' | 'generic'
    this.overrides = { ...(opts.buttons || {}) };    // e.g. { camera: 17 } - configurable button indices
    this.axesOverride = { ...(opts.axes || {}) };    // e.g. { lx: 0, ly: 1, rx: 3, ry: 4 } - needed for non-standard pads
    // Explicit opt-in: on a non-standard pad, fill unspecified buttons/axes from the standard layout (a guess).
    this.allowStandardFallback = opts.allowStandardFallback === true;
    this.reset();
  }

  reset() {
    this.state = { looseMovement: false, guardStyle: 0, stance: 'orthodox', guard: 'none' };
    this._prev = {}; this._downT = {}; this._relT = {};
    this._pending = []; this._buffer = []; this._events = [];
    this._seq = 0; this._id = 0; this._warned = new Set();
    this._ctx = { clinched: false, punchProgress: null };
    this._lastCommit = null; this._r1 = null; this._now = 0;
    this._move = { x: 0, y: 0, mag: 0 }; this._head = { x: 0, y: 0, mag: 0 };
    this._flick = { hist: [], armed: true };
    this._profileKey = null;
  }

  // ---------- public API ----------
  /** Poll a Gamepad-like object at rAF frequency. `now` is a real timestamp in ms. Returns new events. */
  update(now, gamepad, context = {}) {
    const mapped = this._mapGamepad(now, gamepad);
    return this._process(now, mapped, context);
  }

  /** Same pipeline for an already-logical snapshot (touch adapter, tests, replay). */
  updateLogical(now, snap, context = {}) {
    return this._process(now, {
      buttons: snap.buttons || {},
      left: snap.sticks && snap.sticks.left || { x: 0, y: 0 },
      right: snap.sticks && snap.sticks.right || { x: 0, y: 0 },
    }, context);
  }

  getSnapshot() {
    return {
      t: this._now,
      move: { ...this._move }, head: { ...this._head },
      guard: this.state.guard,
      looseMovement: this.state.looseMovement,
      guardStyle: { index: this.state.guardStyle, name: GUARD_STYLES[this.state.guardStyle] },
      stance: this.state.stance,
      profile: this._profileKey,
    };
  }

  peekStrike(now) { this._prune(now); return this._buffer[0] || null; }
  getBufferedStrikes(now) { this._prune(now); return this._buffer.slice(); }
  ackStrike(id) {
    const i = this._buffer.findIndex(s => s.id === id);
    if (i < 0) return false;
    this._buffer.splice(i, 1); return true;
  }
  /** Drop buffered (and optionally still-pending) strikes, e.g. when the fighter is stunned. */
  flushStrikes(reason = 'flush', includePending = true) {
    const n = this._buffer.length; this._buffer = [];
    let p = 0;
    if (includePending) { p = this._pending.length; this._pending = []; }
    this._pushEvent('strikesFlushed', this._now, { count: n, pendingCancelled: p, reason });
    return n + p;
  }

  // ---------- internals ----------
  _pushEvent(type, t, data = {}) { this._events.push({ type, t, seq: ++this._seq, ...data }); }
  _report(code, detail = {}) {
    const key = code + JSON.stringify(detail);
    if (this._warned.has(key)) return;
    this._warned.add(key);
    this._pushEvent('unsupported', this._now, { code, ...detail });
  }

  _resolveProfile(gp) {
    const key = this.profileSetting === 'auto' ? detectProfile(gp) : this.profileSetting;
    return { key, profile: PROFILES[key] || PROFILES.generic };
  }

  _mapGamepad(now, gp) {
    const out = { buttons: {}, left: { x: 0, y: 0 }, right: { x: 0, y: 0 } };
    if (!gp) return out; // disconnected => everything released
    this._now = now;
    const { key, profile } = this._resolveProfile(gp);
    if (this._profileKey !== key) { this._profileKey = key; }
    const standard = gp.mapping === 'standard'; // browsers report '' for non-standard layouts
    let idx, axisMap;
    if (standard) {
      idx = { ...profile.buttons, ...this.overrides };
      axisMap = { ...STD_AXES, ...this.axesOverride };
    } else if (this.allowStandardFallback) {
      this._report('nonstandard-mapping-fallback', { mapping: gp.mapping, profile: key, note: 'unspecified buttons/axes use the standard layout (unverified)' });
      idx = { ...profile.buttons, ...this.overrides };
      axisMap = { ...STD_AXES, ...this.axesOverride };
    } else {
      // Never let a partial override authorize standard-index guesses for the remaining buttons.
      const missing = REQUIRED_BUTTONS.filter(nm => !validIndex(this.overrides[nm]));
      if (missing.length) {
        this._report('nonstandard-mapping', { mapping: gp.mapping, profile: key, missing });
        return out;
      }
      idx = { ...this.overrides };
      const need = ['lx', 'ly', 'rx', 'ry'];
      axisMap = need.every(k => validIndex(this.axesOverride[k])) ? { ...this.axesOverride } : null;
      if (!axisMap) this._report('nonstandard-axes-unmapped', { mapping: gp.mapping, profile: key, note: 'sticks stay at rest; configure axes {lx,ly,rx,ry}' });
    }
    const n = (gp.buttons && gp.buttons.length) || 0;
    const th = this.cfg.analogPressThreshold;
    for (const name of ALL_BUTTONS) {
      const i = idx[name];
      if (i == null) {
        if (name === 'camera') this._report('camera-unmapped', { profile: key, reason: 'no camera button is defined for this controller; configure buttons.camera' });
        continue;
      }
      if (i >= n) {
        if (name === 'camera') this._report('camera-button-not-exposed', { profile: key, index: i, buttonCount: n });
        continue;
      }
      const b = gp.buttons[i];
      out.buttons[name] = !!b && (b.pressed === true || (typeof b.value === 'number' && b.value >= th));
    }
    if (axisMap) {
      const ax = gp.axes || [];
      out.left = { x: ax[axisMap.lx] || 0, y: ax[axisMap.ly] || 0 };
      out.right = { x: ax[axisMap.rx] || 0, y: ax[axisMap.ry] || 0 };
    }
    return out;
  }

  _process(now, m, context) {
    this._now = now;
    const cfg = this.cfg, st = this.state;
    const ctx = this._ctx = {
      clinched: !!context.clinched,
      punchProgress: Number.isFinite(context.punchProgress) ? context.punchProgress : null,
    };
    const down = n => !!m.buttons[n];
    const pressed = n => down(n) && !this._prev[n];
    const released = n => !down(n) && !!this._prev[n];

    for (const n of ALL_BUTTONS) {
      if (pressed(n)) this._downT[n] = now;
      if (released(n)) this._relT[n] = now;
    }

    // continuous stick snapshots (y is up-positive: gamepad axis y is inverted here)
    const L = applyDeadzone(m.left.x, m.left.y, cfg.deadzone);
    const R = applyDeadzone(m.right.x, m.right.y, cfg.deadzone);
    this._move = { x: L.x, y: -L.y, mag: L.mag };
    this._head = { x: R.x, y: -R.y, mag: R.mag };

    // guard (continuous, body guard has priority over high guard)
    const guard = down('r2') ? (down('l2') ? 'body' : 'high') : 'none';
    if (guard !== st.guard) { this._pushEvent('guard', now, { mode: guard, prev: st.guard }); st.guard = guard; }

    // R1: clinch/frame initiation, stance chord (with L1), sidestep (with left flick)
    if (pressed('r1')) {
      if (ctx.clinched) this._pushEvent('ignored', now, { button: 'r1', reason: 'already clinched' });
      else {
        this._r1 = { t0: now, consumed: false, holdSent: false };
        if (down('l1')) this._stance(now);
      }
    }
    if (pressed('l1') && this._r1 && !this._r1.consumed && down('r1') && now - this._r1.t0 <= cfg.chordGraceMs) this._stance(now);

    // strike buttons
    for (const b of STRIKE_BUTTONS) {
      if (!pressed(b)) continue;
      if (ctx.clinched) {
        // same physical button, different logical action depending on combat context
        if (b === 'west') this._pushEvent('clinchStrike', now, { hand: 'lead', button: b });
        else if (b === 'north') this._pushEvent('clinchStrike', now, { hand: 'rear', button: b });
        else if (b === 'east') this._pushEvent('pushOff', now, { button: b });
        else this._pushEvent('ignored', now, { button: b, reason: 'no clinch action' });
      } else {
        this._pending.push({
          id: ++this._id, btn: b, t0: now, relT: null,
          mods: { l1: down('l1'), l2: down('l2'), r2: down('r2') },
          feintAt: null,
        });
      }
    }

    // chord modifiers that arrive inside the grace window (still uncommitted strikes only)
    for (const p of this._pending) {
      if (now - p.t0 > cfg.chordGraceMs) continue;
      if (pressed('l1')) p.mods.l1 = true;
      if (pressed('l2')) p.mods.l2 = true;
    }

    // R2 press: feint request (reported, never validated here)
    if (pressed('r2')) this._feint(now);

    // left stick flick: lunge, or sidestep while R1 is held
    this._detectFlick(now, L, down('r1'));

    // d-pad, camera, pause
    if (pressed('up')) { st.looseMovement = !st.looseMovement; this._pushEvent('looseMovement', now, { enabled: st.looseMovement }); }
    if (pressed('down')) this._pushEvent('taunt', now, {});
    if (pressed('left')) this._cycleStyle(now, -1);
    if (pressed('right')) this._cycleStyle(now, +1);
    if (pressed('camera')) this._pushEvent('camera', now, {});
    // touch-only virtual buttons: deliberate logical actions, never mapped onto strike buttons
    if (pressed('push')) { if (ctx.clinched) this._pushEvent('pushOff', now, { button: 'push' }); else this._pushEvent('push', now, { context: 'neutral' }); }
    if (pressed('sidestepLeft')) this._pushEvent('sidestep', now, { direction: 'left', source: 'touch' });
    if (pressed('sidestepRight')) this._pushEvent('sidestep', now, { direction: 'right', source: 'touch' });
    if (pressed('start')) this._pushEvent('pause', now, {});

    this._resolveR1(now, down('r1'));
    this._resolvePending(now, m);
    this._prune(now);

    this._prev = {}; for (const n of ALL_BUTTONS) this._prev[n] = down(n);
    const ev = this._events; this._events = [];
    return ev;
  }

  _stance(now) {
    const r = this._r1; if (r) r.consumed = true;
    this.state.stance = this.state.stance === 'orthodox' ? 'southpaw' : 'orthodox';
    this._pushEvent('stanceSwitch', now, { stance: this.state.stance });
  }

  _cycleStyle(now, dir) {
    const n = GUARD_STYLES.length;
    this.state.guardStyle = (this.state.guardStyle + dir + n) % n;
    this._pushEvent('guardStyle', now, { index: this.state.guardStyle, name: GUARD_STYLES[this.state.guardStyle], direction: dir > 0 ? 'next' : 'previous' });
  }

  _feint(now) {
    const cfg = this.cfg, ctx = this._ctx;
    // Only a strike pressed within the chord grace window qualifies; merely being uncommitted is not enough.
    const inWindow = this._pending.filter(p => now - p.t0 <= cfg.chordGraceMs);
    const pend = inWindow[inWindow.length - 1];
    if (pend) { pend.feintAt = now; this._pushEvent('feint', now, { source: 'chord', strikeId: pend.id }); return; }
    if (ctx.punchProgress != null) {
      if (ctx.punchProgress >= 0 && ctx.punchProgress <= cfg.feintMaxProgress)
        this._pushEvent('feint', now, { source: 'startup', progress: ctx.punchProgress, strikeId: this._lastCommit ? this._lastCommit.id : null });
      return;
    }
    if (this._lastCommit && now - this._lastCommit.t <= cfg.feintRecentStrikeMs)
      this._pushEvent('feint', now, { source: 'recentStrike', strikeId: this._lastCommit.id });
  }

  _detectFlick(now, L, r1Held) {
    const f = this._flick, cfg = this.cfg, eps = 1e-9;
    f.hist.push({ t: now, mag: L.mag });
    while (f.hist.length > 1 && now - f.hist[0].t > cfg.flickWindowMs + 1000) f.hist.shift();
    if (L.mag < cfg.flickRearm) f.armed = true;
    if (!f.armed || L.mag + eps < cfg.flickThreshold) return;
    const fromRest = f.hist.some(s => s !== f.hist[f.hist.length - 1] && now - s.t <= cfg.flickWindowMs && s.mag <= cfg.flickStartMax);
    if (!fromRest) return;
    f.armed = false;
    const vec = { x: L.x / (L.mag || 1), y: -L.y / (L.mag || 1) };
    if (r1Held) {
      if (this._r1) this._r1.consumed = true;
      this._pushEvent('sidestep', now, { direction: vec.x < 0 ? 'left' : 'right', vec });
    } else {
      this._pushEvent('lunge', now, { vec, compass: compass8(vec.x, vec.y) });
    }
  }

  _resolveR1(now, r1Down) {
    const r = this._r1, cfg = this.cfg;
    if (!r) return;
    if (r1Down) {
      if (!r.consumed && !r.holdSent && now - r.t0 >= cfg.tapHoldMs) {
        r.holdSent = true; r.consumed = true;
        this._pushEvent('clinch', r.t0 + cfg.tapHoldMs, { mode: 'hold' });
      }
      return;
    }
    const rel = this._relT.r1 != null ? this._relT.r1 : now;
    if (!r.consumed) {
      if (rel - r.t0 >= cfg.tapHoldMs) this._pushEvent('clinch', r.t0 + cfg.tapHoldMs, { mode: 'hold' });
      else this._pushEvent('clinch', rel, { mode: 'tap' });
    }
    this._r1 = null;
  }

  _resolvePending(now, m) {
    const cfg = this.cfg, keep = [];
    for (const p of this._pending) {
      if (this._ctx.clinched) { this._pushEvent('strikeCancelled', now, { strikeId: p.id, reason: 'clinch' }); continue; }
      if (!m.buttons[p.btn] && p.relT == null) p.relT = now;
      const dur = (p.relT != null ? p.relT : now) - p.t0;
      if (dur >= cfg.tapHoldMs) this._commit(p, p.t0 + cfg.tapHoldMs, 'heavy', now);
      else if (p.relT != null && now >= p.t0 + cfg.chordGraceMs) this._commit(p, Math.max(p.relT, p.t0 + cfg.chordGraceMs), 'fast', now);
      else keep.push(p);
    }
    this._pending = keep;
  }

  _commit(p, t, commitment, now) {
    const row = this.cfg.strikeTable[p.btn];
    const v = p.mods.l1 ? row.l1 : row.base;
    const strike = Object.freeze({
      id: p.id, type: 'strike', t, pressT: p.t0, emittedAt: now, button: p.btn,
      hand: v.hand, kind: v.kind, zone: p.mods.l2 ? 'body' : 'head',
      commitment, heavy: commitment === 'heavy',
      mods: Object.freeze({ ...p.mods }), feintRequestedAt: p.feintAt, seq: ++this._seq,
    });
    this._events.push(strike);
    this._lastCommit = { id: p.id, t };
    while (this._buffer.length >= this.cfg.bufferCapacity) {
      const d = this._buffer.shift();
      this._pushEvent('strikeDropped', now, { strikeId: d.id, reason: 'overflow' });
    }
    this._buffer.push(strike);
  }

  _prune(now) {
    if (!this._buffer.length) return;
    const keep = [];
    for (const s of this._buffer) {
      if (now - s.t >= this.cfg.bufferExpiryMs) this._pushEvent('strikeExpired', now, { strikeId: s.id });
      else keep.push(s);
    }
    this._buffer = keep;
  }
}

// ---------- touch adapter (interface only; not wired into the game) ----------
// Existing touch button ids -> logical buttons. PUSH, SIDE L and SIDE R use virtual logical buttons so they can
// never collide with the strike buttons. Unknown ids are reported, never guessed.
export const TOUCH_LAYOUT = Object.freeze({
  jab: ['west'], cross: ['north'], lhook: ['south'], rhook: ['east'],
  lup: ['l1', 'west'], rup: ['l1', 'north'],
  blk: ['r2'], body: ['l2'], clinch: ['r1'],
  push: ['push'], sidel: ['sidestepLeft'], sider: ['sidestepRight'],
});

export class TouchAdapter {
  constructor(handler, layout = TOUCH_LAYOUT) {
    this.handler = handler; this.layout = layout;
    this._count = {}; this._ids = new Set();
    this.left = { x: 0, y: 0 }; this.right = { x: 0, y: 0 };
  }
  press(id) {
    const m = this.layout[id];
    if (!m) { this.handler._report('touch-button-unmapped', { id }); return false; }
    if (this._ids.has(id)) return true;
    this._ids.add(id); for (const b of m) this._count[b] = (this._count[b] || 0) + 1;
    return true;
  }
  release(id) {
    const m = this.layout[id];
    if (!m || !this._ids.has(id)) return;
    this._ids.delete(id); for (const b of m) this._count[b] = Math.max(0, (this._count[b] || 0) - 1);
  }
  setStick(which, x, y) { this[which] = { x, y }; }
  snapshot() {
    const buttons = {}; for (const b in this._count) buttons[b] = this._count[b] > 0;
    return { buttons, sticks: { left: this.left, right: this.right } };
  }
  update(now, context) { return this.handler.updateLogical(now, this.snapshot(), context); }
}
