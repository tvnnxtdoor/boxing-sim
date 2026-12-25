// pack/perf.js - frame-time monitoring, the quality controller and the optional overlay (?perf=1).
// Rules (see the approved specification): High is production-equivalent and is the ceiling; the controller only reduces from there and may restore up to
// the ceiling; ?q=0|1|2 pins a tier; gameplay responsiveness takes priority over holding 60 fps, so the ladder is bounded: Low, then safe mode, then full legacy.
export const TIERS = Object.freeze([
  Object.freeze({ id: 0, name: 'LOW', scale: 0.70, shadows: 'none', particles: 60, crowd: 'static', voices: 8, hud: 'flat' }),
  Object.freeze({ id: 1, name: 'MED', scale: 0.85, shadows: 'blob', particles: 160, crowd: 'half', voices: 12, hud: 'noglow' }),
  Object.freeze({ id: 2, name: 'HIGH', scale: 1.0, shadows: 'map', particles: 300, crowd: 'full', voices: 16, hud: 'full' }),
]);
export const CONTROLLER = Object.freeze({
  WINDOW: 90, STEP: 30, WARMUP: 180, SETTLE: 90, GAP_MS: 1000, GAP_SETTLE: 30,
  DOWN_P95_MS: 20.4, DOWN_MED_MS: 18.0, CPU_DOWN_MED_MS: 3.5, CPU_DOWN_P95_MS: 6,
  UP_P95_MS: 17.4, UP_MED_MS: 17.2, CPU_UP_MED_MS: 2, UP_STREAK_FRAMES: 600,
  LONG_MS: 33.4, EMERGENCY_LONG_COUNT: 4, HARD_MS: 100, HARD_COUNT: 2, HARD_SPAN_MS: 1000,
  DOWN_COOLDOWN_MS: 5000, UP_COOLDOWN_MS: 30000, MAX_CHANGES: 4, CHANGE_SPAN_MS: 60000,
  BOUNCE_SPAN_MS: 20000, BOUNCES_TO_LOCK: 2,
  THERMAL_BASE_AFTER_MS: 60000, THERMAL_AFTER_MS: 300000, THERMAL_RATIO: 1.15, THERMAL_COOLDOWN_MS: 300000, THERMAL_UP_HOLD_MS: 300000,
  SAFE1_P95_MS: 25, SAFE1_AFTER_MS: 10000, SAFE2_AFTER_MS: 30000,
  CAD30_MED_MIN: 31, CAD30_MED_MAX: 36, CAD30_P95_MAX: 40,
});
const NONE = Object.freeze({ type: 'none' });
export function percentile(sorted, p) { if (!sorted.length) return 0; const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1)); return sorted[i]; }
export function summarize(arr) { const s = arr.slice().sort((a, b) => a - b); return { n: s.length, med: percentile(s, 0.5), p95: percentile(s, 0.95), max: s.length ? s[s.length - 1] : 0 }; }

/** Pure controller: feed it frame intervals (ms), the previous frame's pack CPU time (ms) and a clock (ms); it returns decisions. No DOM, no renderer. */
export class QualityController {
  constructor({ pin = null, start = 2 } = {}) {
    this.pin = (pin === 0 || pin === 1 || pin === 2) ? pin : null;
    this.tier = this.pin !== null ? this.pin : start; this.ceiling = this.tier === start && this.pin === null ? 2 : this.tier;
    this.k = 1; this.calibrated = false;
    this.warm = 0; this.settle = 0; this.sinceEval = 0; this.ring = []; this.cpuRing = [];
    this.badStreak = 0; this.goodFrames = 0; this.hard = []; this.changes = []; this.lastChangeAt = -Infinity; this.lastUpAt = null; this.bounces = 0; this.locked = false;
    this.segmentStart = null; this.baseMed = null; this.lastThermalAt = -Infinity; this.upHoldUntil = -Infinity; this.lowBadSince = null; this.safeLevel = 0;
    this.last = null;
  }
  _clear() { this.ring.length = 0; this.cpuRing.length = 0; this.sinceEval = 0; this.badStreak = 0; this.goodFrames = 0; }
  _change(to, reason, t, emergency) {
    const C = CONTROLLER, from = this.tier;
    if (to < from && this.lastUpAt !== null && t - this.lastUpAt <= C.BOUNCE_SPAN_MS) { this.bounces++; if (this.bounces >= C.BOUNCES_TO_LOCK) { this.locked = true; this.ceiling = to; } }
    if (to > from) this.lastUpAt = t;
    this.tier = to; this.lastChangeAt = t; this.changes.push(t); this.settle = C.SETTLE; this._clear(); this.segmentStart = t; this.baseMed = null; this.lowBadSince = null;
    return { type: 'tier', from, to, reason, emergency: !!emergency };
  }
  _rateOk(t) { const C = CONTROLLER; this.changes = this.changes.filter(x => t - x < C.CHANGE_SPAN_MS); return this.changes.length < C.MAX_CHANGES; }
  sample(dt, cpu, t) {
    const C = CONTROLLER; this.last = t;
    if (this.pin !== null) return NONE;
    if (!(dt > 0) || dt > C.GAP_MS) { this._clear(); this.settle = Math.max(this.settle, C.GAP_SETTLE); this.lowBadSince = null; return NONE; }
    if (this.warm < C.WARMUP) { this.warm++; return NONE; }
    if (this.settle > 0) { this.settle--; return NONE; }
    this.ring.push(dt); this.cpuRing.push(cpu || 0);
    if (this.segmentStart === null) this.segmentStart = t;   // the initial tier's thermal clock starts at the first valid sample
    if (this.ring.length > C.WINDOW) { this.ring.shift(); this.cpuRing.shift(); }
    if (dt > C.HARD_MS) { this.hard.push(t); }
    this.hard = this.hard.filter(x => t - x <= C.HARD_SPAN_MS);
    if (this.hard.length >= C.HARD_COUNT && this.tier > 0) { this.hard.length = 0; return this._change(0, 'two frames over ' + C.HARD_MS + ' ms', t, true); }
    if (this.ring.length < C.WINDOW) return NONE;
    if (++this.sinceEval < C.STEP) return NONE;
    this.sinceEval = 0;
    return this._evaluate(t);
  }
  _evaluate(t) {
    const C = CONTROLLER, st = summarize(this.ring), cp = summarize(this.cpuRing);
    if (!this.calibrated) { this.calibrated = true; if (st.med >= C.CAD30_MED_MIN && st.med <= C.CAD30_MED_MAX && st.p95 <= C.CAD30_P95_MAX) this.k = 2; }
    const k = this.k;
    this.stats = { ...st, cpuMed: cp.med, cpuP95: cp.p95 };
    const longCount = this.ring.filter(x => x > C.LONG_MS * k).length;
    if (longCount >= C.EMERGENCY_LONG_COUNT && this.tier > 0) return this._change(this.tier - 1, longCount + ' frames over ' + (C.LONG_MS * k).toFixed(1) + ' ms', t, true);
    const downHit = st.p95 > C.DOWN_P95_MS * k || st.med > C.DOWN_MED_MS * k || cp.med > C.CPU_DOWN_MED_MS || cp.p95 > C.CPU_DOWN_P95_MS;
    if (downHit) { this.badStreak++; this.goodFrames = 0; } else this.badStreak = 0;
    if (downHit && this.badStreak >= 2 && this.tier > 0 && t - this.lastChangeAt >= C.DOWN_COOLDOWN_MS && this._rateOk(t))
      return this._change(this.tier - 1, 'p95 ' + st.p95.toFixed(1) + ' ms, median ' + st.med.toFixed(1) + ' ms, pack cpu ' + cp.med.toFixed(1) + ' ms', t, false);
    if (this.tier === 0 && st.p95 > C.SAFE1_P95_MS * k) {
      if (this.lowBadSince === null) this.lowBadSince = t;
      const bad = t - this.lowBadSince;
      if (bad >= C.SAFE2_AFTER_MS && this.safeLevel < 2) { this.safeLevel = 2; return { type: 'safe', level: 2 }; }
      if (bad >= C.SAFE1_AFTER_MS && this.safeLevel < 1) { this.safeLevel = 1; return { type: 'safe', level: 1 }; }
    } else if (this.tier === 0) this.lowBadSince = null;
    const good = !downHit && st.p95 < C.UP_P95_MS * k && st.med < C.UP_MED_MS * k && cp.med < C.CPU_UP_MED_MS;
    this.goodFrames = good ? this.goodFrames + C.STEP : 0;
    if (good && this.goodFrames >= C.UP_STREAK_FRAMES && this.tier < this.ceiling && !this.locked && t - this.lastChangeAt >= C.UP_COOLDOWN_MS && t >= this.upHoldUntil && this._rateOk(t))
      return this._change(this.tier + 1, 'stable for ' + this.goodFrames + ' frames', t, false);
    if (this.segmentStart !== null) {
      const age = t - this.segmentStart;
      if (this.baseMed === null && age >= C.THERMAL_BASE_AFTER_MS) this.baseMed = st.med;
      if (this.baseMed !== null && age >= C.THERMAL_AFTER_MS && st.med >= C.THERMAL_RATIO * this.baseMed && this.tier > 0 && t - this.lastThermalAt >= C.THERMAL_COOLDOWN_MS && this._rateOk(t)) {
        this.lastThermalAt = t; this.upHoldUntil = t + C.THERMAL_UP_HOLD_MS; return this._change(this.tier - 1, 'thermal: median up ' + Math.round((st.med / this.baseMed - 1) * 100) + '%', t, false);
      }
    }
    return NONE;
  }
}

export function createPerf(ctx) {
  const api = ctx.api, flags = ctx.flags, now = ctx.now, test = flags.test;
  const ctl = new QualityController({ pin: flags.pin });
  const view = []; const counts = Object.create(null);
  let el = null, last = null, lastPaint = -Infinity, changedRatio = false, preCalls = 0, postCalls = 0, eventCalls = 0, lastReason = 'start', fatal = null;
  const renderer = api.renderer;
  const curRatio = () => (renderer && renderer.getPixelRatio ? renderer.getPixelRatio() : null);
  function reconcile() {
    if (!renderer || !renderer.setPixelRatio) return;
    const dpr = (api.size && api.size().DPR) || 1, cur = curRatio();
    if (ctl.tier === 2) { if (changedRatio && cur !== null) { if (Math.abs(cur - dpr) > 0.001) renderer.setPixelRatio(dpr); else changedRatio = false; if (Math.abs(curRatio() - dpr) <= 0.001) changedRatio = false; } return; }
    const target = Math.max(1, Math.round(dpr * TIERS[ctl.tier].scale * 100) / 100);
    if (cur === null || Math.abs(cur - target) > 0.001) { renderer.setPixelRatio(target); changedRatio = true; }
  }
  function paint(t) {
    if (!el) return; lastPaint = t;
    const v = summarize(view), T = TIERS[ctl.tier], inf = renderer && renderer.info, rd = inf && inf.render, mem = inf && inf.memory;
    const ev = Object.keys(counts).sort().map(k => k + ':' + counts[k]).join(' ');
    el.textContent = 'pack s' + ctx.stage + ' base ' + String(api.base || '').slice(0, 6) + (ctx.errors.length ? ' ERR ' + ctx.errors.map(e => e.name).join(',') : '') + '\n' +
      'tier ' + T.name + '(' + ctl.tier + ') ' + (ctl.pin !== null ? 'PINNED' : ctl.locked ? 'locked' : 'auto') + ' scale ' + T.scale.toFixed(2) + ' pr ' + (curRatio() === null ? '-' : curRatio().toFixed(2)) + ' safe ' + ctl.safeLevel + '\n' +
      'fps ' + (v.med ? (1000 / v.med).toFixed(0) : '-') + ' med ' + v.med.toFixed(1) + ' p95 ' + v.p95.toFixed(1) + ' max ' + v.max.toFixed(0) + ' cad ' + (ctl.k === 2 ? '30' : '60') + '\n' +
      'pack cpu ' + (ctl.stats ? ctl.stats.cpuMed.toFixed(2) + '/' + ctl.stats.cpuP95.toFixed(2) : '-') + ' ms  last: ' + lastReason + '\n' +
      (rd ? 'calls ' + rd.calls + ' tris ' + rd.triangles : 'calls -') + (mem ? ' tex ' + mem.textures + ' geo ' + mem.geometries : '') + '\n' + (ev ? 'ev ' + ev : 'ev -');
  }
  return {
    name: 'perf',
    init() {
      if (test === 'throw-init-late') throw new Error('injected late init failure');
      if (flags.perf && typeof document !== 'undefined') {
        el = document.createElement('div');
        el.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:99999;font:10px/1.25 ui-monospace,Menlo,monospace;color:#9f9;background:rgba(0,0,0,.55);padding:3px 5px;pointer-events:none;white-space:pre;border-radius:3px';
        document.body.appendChild(el);
      }
    },
    pre() {
      preCalls++;
      if (test === 'throw-pre' && preCalls === 120) throw new Error('injected pre failure');
      if (test === 'slow-pre' && preCalls > 120) { const t0 = now(); while (now() - t0 < 8); }
      const t = now(), dt = last === null ? 0 : t - last; last = t;
      if (dt > 0 && dt <= CONTROLLER.GAP_MS) { view.push(dt); if (view.length > 120) view.shift(); }
      const d = ctl.sample(dt, ctx.cpu.prev, t);
      if (d.type === 'tier') lastReason = TIERS[d.from].name + '>' + TIERS[d.to].name + ' ' + d.reason;
      else if (d.type === 'safe') { lastReason = 'safe mode ' + d.level; ctx.requestSafe(d.level); if (d.level >= 2) return; }
      reconcile();
    },
    post() {
      postCalls++;
      if (test === 'throw-post' && postCalls === 120) throw new Error('injected post failure');
      ctx.cpu.prev = ctx.cpu.frame; ctx.cpu.frame = 0;
      const t = now(); if (el && t - lastPaint >= 250) paint(t);
    },
    event(type) {
      eventCalls++;
      if (test === 'throw-event' && eventCalls === 3) throw new Error('injected event failure');
      counts[type] = (counts[type] || 0) + 1;
    },
    teardown() {
      try { if (changedRatio && renderer && renderer.setPixelRatio) { renderer.setPixelRatio((api.size && api.size().DPR) || 1); changedRatio = false; } } catch (e) { fatal = e; }
      try { if (el && el.parentNode) el.parentNode.removeChild(el); } catch (e) { fatal = e; }
      el = null;
    },
    status() { return { tier: ctl.tier, pinned: ctl.pin !== null, locked: ctl.locked, safeLevel: ctl.safeLevel, changes: ctl.changes.length, calibrated30: ctl.k === 2, changedRatio, counts: { ...counts }, lastReason, fatal: fatal && String(fatal.message) }; },
    controller: ctl,
  };
}
