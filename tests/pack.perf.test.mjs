// tests/pack.perf.test.mjs - quality controller tests (this file will grow in Batch 3). The first five prove the thermal guard on the initial High tier using elapsed simulated time; then every other controller rule, the 300,000 ms upshift hold-off after a thermal downshift, and slow-pre failure injection with a real clock.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readdirSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// pack/*.js are browser modules; import a copy that sits next to a package.json declaring ES modules (portable across Node versions)
const dir = mkdtempSync(join(tmpdir(), 'pack-perf-')); mkdirSync(join(dir, 'pack'));
for (const f of readdirSync(join(ROOT, 'pack')).filter(f => f.endsWith('.js'))) copyFileSync(join(ROOT, 'pack', f), join(dir, 'pack', f));
writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
after(() => rmSync(dir, { recursive: true, force: true }));
const { QualityController, CONTROLLER, TIERS, summarize } = await import(pathToFileURL(join(dir, 'pack', 'perf.js')).href);
const { create: createPack } = await import(pathToFileURL(join(dir, 'pack', 'index.js')).href);

const HZ120 = 1000 / 120;   // 8.33 ms: a 120 Hz cadence leaves room below the 60 Hz thresholds, which is where the thermal guard is the only rule that can act
const FIVE_MIN = 300000;
/** Simulated clock: advances by the frame interval chosen for the current simulated time, feeds the pure controller, records every decision with its simulated time. */
function simulate(ctl, msAt, from, until, log = []) {
  let t = from;
  while (t < until) { const ms = msAt(t); t += ms; const d = ctl.sample(ms, 0.2, t); if (d.type !== 'none') log.push({ at: t, tier: ctl.tier, ...d }); }
  return { t, log };
}

test('thermal clock: the initial High tier starts its segment clock at the first valid sample, once, and keeps it until a tier change', () => {
  const ctl = new QualityController();
  assert.equal(ctl.segmentStart, null, 'no clock before any sample');
  let t = 0; ctl.sample(0, 0, t);                                            // the very first frame has no interval
  for (let i = 0; i < CONTROLLER.WARMUP; i++) { t += HZ120; ctl.sample(HZ120, 0.2, t); }
  assert.equal(ctl.segmentStart, null, 'warm-up frames are not valid samples');
  let first = null;
  for (let i = 0; i < 400 && first === null; i++) { t += HZ120; ctl.sample(HZ120, 0.2, t); if (ctl.segmentStart !== null) first = ctl.segmentStart; }
  assert.ok(first !== null, 'the clock starts once warm-up and settling are over');
  const afterStart = t;
  for (let i = 0; i < 2000; i++) { t += HZ120; ctl.sample(HZ120, 0.2, t); }
  assert.equal(ctl.segmentStart, first, 'the clock is not restarted by later samples');
  assert.ok(first > 0 && first <= afterStart && ctl.tier === 2, 'still the initial High tier');
});

test('thermal guard: a 15%+ rise that starts early still waits for the five-minute mark, then steps down exactly once (elapsed simulated time)', () => {
  const ctl = new QualityController();
  simulate(ctl, () => HZ120, 0, 5000);                                       // establish the segment clock on the initial tier
  const S = ctl.segmentStart; assert.ok(S !== null);
  const RISE_AT = S + 65000;                                                 // the rise starts after the one-minute baseline has been captured
  const { log } = simulate(ctl, t => (t < RISE_AT ? HZ120 : 9.8), 5000, S + 330000);
  assert.equal(log.length, 1, JSON.stringify(log));                          // nothing at all in the 235 s between the rise and the five-minute mark
  const e = log[0];
  assert.equal(e.type, 'tier'); assert.equal(e.from, 2); assert.equal(e.to, 1); assert.equal(e.emergency, false); assert.match(e.reason, /^thermal: median up 18%/);
  const elapsed = e.at - S;
  assert.ok(elapsed >= FIVE_MIN, 'fired ' + (FIVE_MIN - elapsed).toFixed(0) + ' ms too early (elapsed ' + elapsed.toFixed(0) + ' ms)');
  assert.ok(elapsed < FIVE_MIN + CONTROLLER.STEP * 10, 'fired at the first evaluation after the mark, not later (elapsed ' + elapsed.toFixed(0) + ' ms)');
  assert.equal(TIERS[ctl.tier].name, 'MED');
});

test('thermal guard: a rise within 15% of the baseline never fires, even after 20 simulated minutes on the tier', () => {
  const ctl = new QualityController();
  simulate(ctl, () => HZ120, 0, 5000); const S = ctl.segmentStart;
  const { log, t } = simulate(ctl, tt => (tt < S + 70000 ? HZ120 : 9.4), 5000, S + 20 * 60000);      // +13%
  assert.equal(log.length, 0, JSON.stringify(log)); assert.equal(ctl.tier, 2); assert.ok(t - S >= 20 * 60000);
});

test('thermal guard: repeated thermal step-downs are at least five simulated minutes apart (progressive heating over 40 minutes)', () => {
  const ctl = new QualityController();
  simulate(ctl, () => HZ120, 0, 5000); const S0 = ctl.segmentStart;
  const ramp = t => HZ120 * Math.pow(1.18, Math.floor(t / 330000));         // every 5.5 minutes the median frame time rises another 18%
  const { log, t } = simulate(ctl, ramp, 5000, 40 * 60000);
  const thermal = log.filter(e => e.type === 'tier' && /^thermal/.test(e.reason));
  const timeline = JSON.stringify(log.map(e => [Math.round(e.at / 1000) + 's', e.type === 'tier' ? e.from + '>' + e.to + ' ' + e.reason.slice(0, 18) : e.type]));
  assert.ok(thermal.length >= 3, 'the guard keeps acting as the device keeps heating: ' + timeline);
  assert.ok(thermal[0].at - S0 >= FIVE_MIN, 'the first drop is not before five minutes after the session clock started');
  for (let i = 1; i < thermal.length; i++) assert.ok(thermal[i].at - thermal[i - 1].at >= FIVE_MIN, 'thermal drops ' + (i - 1) + ' and ' + i + ' only ' + (thermal[i].at - thermal[i - 1].at).toFixed(0) + ' ms apart: ' + timeline);
  assert.ok(t >= 40 * 60000);
});

test('thermal baseline: captured at the first evaluation at or after one minute on the tier (not earlier, not much later), from the median at that moment', () => {
  const ctl = new QualityController();
  simulate(ctl, () => HZ120, 0, 5000); const S = ctl.segmentStart;
  simulate(ctl, () => HZ120, 5000, S + 59900);
  assert.equal(ctl.baseMed, null, 'no baseline before one minute of simulated time on the tier');
  simulate(ctl, () => HZ120, S + 59900, S + 61000);
  assert.ok(ctl.baseMed !== null && Math.abs(ctl.baseMed - HZ120) < 0.01, 'baseline captured by one minute plus one evaluation step');
  const b = ctl.baseMed; simulate(ctl, () => HZ120, S + 61000, S + 120000);
  assert.equal(ctl.baseMed, b, 'the baseline is captured once and not refreshed');
});

// ---- Batch 4: the remaining controller rules (60 Hz thresholds, debounce, emergencies, cooldowns, upshift, bounce lock, cadence, safe mode, gaps, constants) ----
const MS60 = 1000 / 60;
/** Like simulate(), with a per-frame pack CPU figure. msAt/cpuAt receive the simulated time (ms). */
function sim(ctl, msAt, cpuAt, from, until, log = []) {
  let t = from;
  while (t < until) { const ms = msAt(t); t += ms; const d = ctl.sample(ms, cpuAt(t), t); if (d.type !== 'none') log.push({ at: t, tier: ctl.tier, ...d }); }
  return { t, log };
}
const cpu02 = () => 0.2;
const START = 5000;                                                          // first valid sample is a few seconds in (warm-up and settling)
const fresh = (o) => { const c = new QualityController(o); sim(c, () => MS60, cpu02, 0, START); return c; };
/** Feeds slow frames until the controller makes its first tier change; returns {t, log:[that event]}. */
const slowUntilDown = (c, t0, ms = 24) => { let t = t0; const log = []; while (!log.length && t < t0 + 60000) { t += ms; const d = c.sample(ms, 0.2, t); if (d.type === 'tier') log.push({ at: t, tier: c.tier, ...d }); } return { t, log }; };

test('spec constants: the controller and tier tables carry exactly the approved numbers and are frozen', () => {
  assert.ok(Object.isFrozen(CONTROLLER) && Object.isFrozen(TIERS) && TIERS.every(t => Object.isFrozen(t)));
  assert.deepEqual(TIERS.map(t => [t.id, t.name, t.scale, t.shadows, t.particles, t.crowd, t.voices, t.hud]), [[0, 'LOW', 0.7, 'none', 60, 'static', 8, 'flat'], [1, 'MED', 0.85, 'blob', 160, 'half', 12, 'noglow'], [2, 'HIGH', 1, 'map', 300, 'full', 16, 'full']]);
  const want = { WINDOW: 90, STEP: 30, WARMUP: 180, SETTLE: 90, GAP_MS: 1000, GAP_SETTLE: 30, DOWN_P95_MS: 20.4, DOWN_MED_MS: 18, CPU_DOWN_MED_MS: 3.5, CPU_DOWN_P95_MS: 6, UP_P95_MS: 17.4, UP_MED_MS: 17.2, CPU_UP_MED_MS: 2, UP_STREAK_FRAMES: 600,
    LONG_MS: 33.4, EMERGENCY_LONG_COUNT: 4, HARD_MS: 100, HARD_COUNT: 2, HARD_SPAN_MS: 1000, DOWN_COOLDOWN_MS: 5000, UP_COOLDOWN_MS: 30000, MAX_CHANGES: 4, CHANGE_SPAN_MS: 60000, BOUNCE_SPAN_MS: 20000, BOUNCES_TO_LOCK: 2,
    THERMAL_BASE_AFTER_MS: 60000, THERMAL_AFTER_MS: 300000, THERMAL_RATIO: 1.15, THERMAL_COOLDOWN_MS: 300000, THERMAL_UP_HOLD_MS: 300000, SAFE1_P95_MS: 25, SAFE1_AFTER_MS: 10000, SAFE2_AFTER_MS: 30000, CAD30_MED_MIN: 31, CAD30_MED_MAX: 36, CAD30_P95_MAX: 40 };
  assert.deepEqual({ ...CONTROLLER }, want);
});
test('statistics: percentiles are nearest-rank and summarize() does not modify its input', () => {
  const a = [5, 1, 4, 2, 3, 10, 9, 8, 7, 6]; const s = summarize(a);
  assert.deepEqual(a, [5, 1, 4, 2, 3, 10, 9, 8, 7, 6]); assert.deepEqual([s.n, s.med, s.p95, s.max], [10, 5, 10, 10]); assert.deepEqual(summarize([]), { n: 0, med: 0, p95: 0, max: 0 });
});

test('warm-up and settling: terrible frames during the first 180 samples, or the 90 samples after a tier change, are ignored', () => {
  const c = new QualityController(); let t = 0; const log = [];
  for (let i = 0; i < CONTROLLER.WARMUP + 30; i++) { t += 90; const d = c.sample(90, 0.2, t); if (d.type !== 'none') log.push(d); }
  assert.equal(log.length, 0); assert.equal(c.tier, 2);
  const c2 = fresh(); const r = slowUntilDown(c2, START); assert.equal(r.log[0].to, 1); assert.equal(c2.settle, CONTROLLER.SETTLE, 'settling starts at the change'); assert.equal(c2.ring.length, 0, 'the window is emptied');
  let t2 = r.t; for (let i = 0; i < CONTROLLER.SETTLE - 1; i++) { t2 += 24; c2.sample(24, 0.2, t2); } assert.equal(c2.ring.length, 0, 'nothing is recorded while settling');
});
test('debounce: four slow frames in a 90-frame window are invisible to the 95th percentile; five slow frames are flagged, and a flag must repeat on the next evaluation before the tier changes', () => {
  const four = fresh(); const a = sim(four, t => (t > START + 3000 && t < START + 3000 + 4 * 24 ? 24 : MS60), cpu02, START, START + 20000);
  assert.equal(a.log.length, 0, 'four 24 ms frames: ' + JSON.stringify(a.log));
  const five = fresh(); let n = 0; const b = sim(five, () => (++n >= 200 && n < 205 ? 24 : MS60), cpu02, START, START + 20000);
  assert.equal(b.log.length, 1, JSON.stringify(b.log)); assert.equal(b.log[0].to, 1); assert.match(b.log[0].reason, /^p95 24\.0 ms/);
  const c = fresh(); let k = 0, firstFlag = null, changedAt = null, frames = 0;
  while (changedAt === null && frames < 3000) { frames++; const ms = (frames % 10 === 0) ? 21 : MS60; const d = c.sample(ms, 0.2, (c.last || START) + ms); if (c.badStreak === 1 && firstFlag === null) firstFlag = frames; if (d.type === 'tier') changedAt = frames; }
  assert.equal(changedAt - firstFlag, CONTROLLER.STEP, 'the change comes exactly one evaluation after the first flag: flagged at frame ' + firstFlag + ', changed at ' + changedAt);
});
test('down triggers: median above 18 ms, 95th percentile above 20.4 ms, pack CPU median above 3.5 ms and pack CPU 95th percentile above 6 ms each lower the tier; values just inside the limits do not', () => {
  const run = (ms, cpu) => { const c = fresh(); const r = sim(c, typeof ms === 'function' ? ms : () => ms, typeof cpu === 'function' ? cpu : () => cpu, START, START + 25000); return { c, r }; };
  let x = run(18.5, 0.2); assert.equal(x.r.log[0].to, 1); assert.match(x.r.log[0].reason, /median 18\.5/);
  x = run(17.9, 0.2); assert.equal(x.r.log.length, 0, 'median 17.9 ms is inside the limit');
  x = run(MS60, 3.6); assert.equal(x.r.log[0].to, 1); assert.match(x.r.log[0].reason, /pack cpu 3\.6/);
  x = run(MS60, 3.4); assert.equal(x.r.log.length, 0, 'pack CPU median 3.4 ms is inside the limit');
  let n = 0; x = run(MS60, () => (++n % 10 === 0 ? 7 : 0.2)); assert.equal(x.r.log[0].to, 1, 'one frame in ten at 7 ms of pack CPU moves the 95th percentile above 6 ms');
  n = 0; x = run(MS60, () => (++n % 20 === 0 ? 5.9 : 0.2)); assert.equal(x.r.log.length, 0, 'a 95th percentile of 5.9 ms is inside the limit');
});
test('emergencies: four frames over 33.4 ms drop one tier at the first evaluation; two frames over 100 ms within a second drop straight to Low; three long frames, or two hitches two seconds apart, do nothing', () => {
  const longs = n => { const c = fresh(); let i = 0; return sim(c, () => (++i >= 300 && i < 300 + n ? 40 : MS60), cpu02, START, START + 15000); };
  let r = longs(4); assert.equal(r.log.length, 1, JSON.stringify(r.log)); assert.equal(r.log[0].to, 1); assert.equal(r.log[0].emergency, true); assert.match(r.log[0].reason, /^4 frames over 33\.4 ms/);
  r = longs(3); assert.equal(r.log.length, 0, 'three 40 ms frames: ' + JSON.stringify(r.log));
  const hard = gap => { const c = fresh(); let t = START, i = 0; const log = []; while (t < START + 15000) { i++; const ms = (i === 300 || i === 300 + gap) ? 150 : MS60; t += ms; const d = c.sample(ms, 0.2, t); if (d.type !== 'none') log.push({ at: t, ...d }); } return { c, log }; };
  let h = hard(30); assert.equal(h.log.length, 1, JSON.stringify(h.log)); assert.equal(h.log[0].to, 0); assert.equal(h.log[0].emergency, true); assert.match(h.log[0].reason, /^two frames over 100 ms/);
  h = hard(150); assert.equal(h.log.length, 0, 'two hitches about 2.5 s apart are not a burst: ' + JSON.stringify(h.log));
  const c0 = new QualityController({ start: 0 }); sim(c0, () => MS60, cpu02, 0, START); let q = 0; const l0 = sim(c0, () => (++q === 300 || q === 310 ? 150 : MS60), cpu02, START, START + 15000).log; assert.equal(l0.filter(e => e.type === 'safe' || e.to < e.from).length, 0, 'already at Low: nothing lower to go to (an upshift after stable frames is normal): ' + JSON.stringify(l0));
});
test('cooldown and spacing: consecutive downshifts are at least five seconds apart; the rate limiter allows four changes per rolling minute', () => {
  const c = fresh(); const r = sim(c, () => 24, cpu02, START, START + 40000); const d = r.log.filter(e => e.type === 'tier');
  assert.deepEqual(d.map(e => [e.from, e.to]), [[2, 1], [1, 0]]); assert.ok(d[1].at - d[0].at >= CONTROLLER.DOWN_COOLDOWN_MS, 'gap ' + (d[1].at - d[0].at).toFixed(0) + ' ms');
  const w = new QualityController(); const T = 100000; w.changes = [T - 59000, T - 40000, T - 20000, T - 1000]; assert.equal(w._rateOk(T), false, 'four changes inside the last minute: blocked');
  assert.equal(w._rateOk(T + 500), false, 'still four changes in the last 60 s at +0.5 s'); assert.equal(w._rateOk(T + 1500), true, 'the oldest change (59 s old) has aged out at +1.5 s'); assert.equal(new QualityController()._rateOk(T), true);
  w.changes = [T - 61000, T - 40000, T - 20000, T - 1000]; assert.equal(w._rateOk(T), true, 'a change older than 60 s no longer counts');
});

test('upshift: only after 600 good frames AND 30 seconds since the last change (to the second), never above High, never when frames or pack CPU are only just too slow', () => {
  const c = fresh(); const down = slowUntilDown(c, START); assert.equal(down.log[0].to, 1); const D = down.log[0].at;
  const calm = sim(c, () => MS60, cpu02, down.t, D + 29000); assert.equal(calm.log.length, 0, 'nothing before 30 s: ' + JSON.stringify(calm.log));
  const up = sim(c, () => MS60, cpu02, calm.t, D + 40000); assert.equal(up.log.length, 1); assert.equal(up.log[0].to, 2); assert.match(up.log[0].reason, /^stable for \d+ frames/);
  assert.ok(up.log[0].at - D >= CONTROLLER.UP_COOLDOWN_MS && up.log[0].at - D < CONTROLLER.UP_COOLDOWN_MS + 500, 'upshift ' + (up.log[0].at - D).toFixed(0) + ' ms after the downshift');
  const more = sim(c, () => MS60, cpu02, up.t, up.t + 120000); assert.equal(more.log.length, 0); assert.equal(c.tier, 2, 'never above High');
  for (const [label, ms, cpu] of [['median 17.5 ms', 17.5, 0.2], ['pack CPU 2.5 ms', MS60, 2.5]]) {
    const s = fresh(); const d = slowUntilDown(s, START); const k = sim(s, () => ms, () => cpu, d.t, d.t + 120000); assert.equal(k.log.length, 0, label + ' keeps the controller at Medium: ' + JSON.stringify(k.log)); assert.equal(s.tier, 1);
  }
});
/** Feeds stable 60 Hz frames until the controller makes its first tier change; returns {t, log:[that event]}. */
const calmUntilChange = (c, t0) => { let t = t0; const log = []; while (!log.length && t < t0 + 120000) { t += MS60; const d = c.sample(MS60, 0.2, t); if (d.type === 'tier') log.push({ at: t, tier: c.tier, ...d }); } return { t, log }; };
test('bounce lock: two downshifts within 20 s of an upshift lock the ceiling at the lower tier for the rest of the session', () => {
  const c = fresh();
  const d0 = slowUntilDown(c, START); assert.equal(d0.log[0].to, 1); assert.equal(c.bounces, 0, 'a downshift with no earlier upshift is not a bounce');
  const u0 = calmUntilChange(c, d0.t); assert.equal(u0.log[0].to, 2);
  const d1 = slowUntilDown(c, u0.t); assert.equal(d1.log[0].to, 1); assert.ok(d1.log[0].at - u0.log[0].at <= CONTROLLER.BOUNCE_SPAN_MS, 'bounce 1 came ' + (d1.log[0].at - u0.log[0].at).toFixed(0) + ' ms after the upshift'); assert.equal(c.bounces, 1); assert.equal(c.locked, false);
  const u1 = calmUntilChange(c, d1.t); assert.equal(u1.log[0].to, 2, 'still allowed to recover after the first bounce');
  const d2 = slowUntilDown(c, u1.t); assert.ok(d2.log[0].at - u1.log[0].at <= CONTROLLER.BOUNCE_SPAN_MS); assert.equal(c.bounces, 2); assert.equal(c.locked, true); assert.equal(c.ceiling, d2.log[0].to);
  const stable = sim(c, () => MS60, cpu02, d2.t, d2.t + 300000); assert.equal(stable.log.length, 0, 'five stable minutes: no upshift above the lock: ' + JSON.stringify(stable.log)); assert.equal(c.tier, d2.log[0].to);
  const slowLate = fresh(); const x0 = slowUntilDown(slowLate, START); const u = calmUntilChange(slowLate, x0.t); const gap = sim(slowLate, () => MS60, cpu02, u.t, u.t + 25000);
  const x1 = slowUntilDown(slowLate, gap.t); assert.equal(slowLate.bounces, 0, 'a downshift more than 20 s after the upshift is not a bounce: ' + (x1.log[0].at - u.log[0].at).toFixed(0) + ' ms');
});
test('cadence: a steady 30 Hz display is recognised once and not penalised, thresholds then double; a 60 Hz session that later runs at 30 Hz is treated as slow', () => {
  const c30 = new QualityController(); const a = sim(c30, () => 35, cpu02, 0, 120000); assert.equal(c30.k, 2); assert.equal(a.log.length, 0, '35 ms steady at 30 Hz: ' + JSON.stringify(a.log));
  const b = sim(c30, () => 45, cpu02, a.t, a.t + 30000); assert.equal(b.log[0].to, 1, 'but 45 ms exceeds the doubled limit of 40.8 ms');
  const c60 = fresh(); sim(c60, () => MS60, cpu02, START, START + 15000); assert.equal(c60.k, 1, 'calibrated as 60 Hz'); const d = sim(c60, () => 33, cpu02, START + 15000, START + 60000); assert.ok(d.log.length >= 1 && d.log[0].to === 1, JSON.stringify(d.log)); assert.equal(c60.k, 1, 'never recalibrated');
});
test('safe mode: at Low, a 95th percentile above 25 ms for 10 s asks for safe level 1 and for 30 s asks for level 2, each once; recovery resets the clock', () => {
  const c = new QualityController({ start: 0 }); sim(c, () => MS60, cpu02, 0, START); const r = sim(c, () => 27, cpu02, START, START + 60000);
  const safe = r.log.filter(e => e.type === 'safe'); assert.deepEqual(safe.map(e => e.level), [1, 2], JSON.stringify(r.log)); assert.equal(r.log.filter(e => e.type === 'tier').length, 0);
  const first = r.log.findIndex(e => e.type === 'safe'); const t0 = safe[0].at - CONTROLLER.SAFE1_AFTER_MS;                 // the clock started at the first bad evaluation, about one window in
  assert.ok(safe[0].at - START >= CONTROLLER.SAFE1_AFTER_MS && safe[0].at - START < CONTROLLER.SAFE1_AFTER_MS + 5000, 'level 1 at ' + (safe[0].at - START).toFixed(0)); assert.ok(safe[1].at - START >= CONTROLLER.SAFE2_AFTER_MS && safe[1].at - START < CONTROLLER.SAFE2_AFTER_MS + 5000, 'level 2 at ' + (safe[1].at - START).toFixed(0));
  const rec = new QualityController({ start: 0 }); sim(rec, () => MS60, cpu02, 0, START);
  const e1 = sim(rec, () => 27, cpu02, START, START + 8000); assert.equal(e1.log.length, 0); const e2 = sim(rec, () => MS60, cpu02, e1.t, e1.t + 6000); assert.equal(rec.lowBadSince, null, 'recovery resets the clock');
  const e3 = sim(rec, () => 27, cpu02, e2.t, e2.t + 9000); assert.equal(e3.log.length, 0, 'the 10 s clock restarted: ' + JSON.stringify(e3.log));
  const hi = fresh(); const e4 = sim(hi, () => 27, cpu02, START, START + 6000); assert.equal(e4.log.filter(e => e.type === 'safe').length, 0, 'safe mode only exists at Low');
});
test('gaps and bad intervals: a hidden-tab gap clears the window and settles for 30 frames; zero, negative and NaN intervals are ignored without throwing; an invalid pin means automatic', () => {
  const c = fresh(); sim(c, () => MS60, cpu02, START, START + 3000); assert.ok(c.ring.length > 0);
  const t = c.last; c.sample(1500, 0.2, t + 1500); assert.equal(c.ring.length, 0); assert.ok(c.settle >= CONTROLLER.GAP_SETTLE);
  for (const bad of [0, -5, NaN, Infinity]) assert.doesNotThrow(() => c.sample(bad, 0.2, t + 1600));
  const after = sim(c, () => 24, cpu02, t + 1600, t + 1600 + 100 * 24); assert.equal(after.log.length, 0, 'no decision in the first 100 frames after a gap');
  assert.equal(new QualityController({ pin: 3 }).pin, null); assert.equal(new QualityController({ pin: 3 }).tier, 2); assert.equal(new QualityController({ pin: 1 }).tier, 1);
});

// ---- the 300,000 ms automatic-upshift hold-off after a thermal-triggered downshift ----
const HOLD = CONTROLLER.THERMAL_UP_HOLD_MS;
/** A 120 Hz session whose median rises 18% (to 9.8 ms) 65 s into the segment; steps frame by frame until the thermal downshift. */
function untilThermal(after = 9.8) {
  const ctl = new QualityController(); let t = 0, S = null, ev = null;
  while (!ev && t < 600000) { const ms = (S !== null && t >= S + 65000) ? after : HZ120; t += ms; const d = ctl.sample(ms, 0.2, t); if (S === null) S = ctl.segmentStart; if (d.type === 'tier') ev = { at: t, ...d }; }
  assert.ok(ev && /^thermal/.test(ev.reason), 'a thermal downshift happened: ' + JSON.stringify(ev));
  return { ctl, t, S, T: ev.at, ev };
}
test('thermal hold-off: no automatic upshift for 300,000 simulated ms after a thermal downshift, although every other upshift condition is met; evaluation resumes at the first evaluation after expiry', () => {
  const { ctl, t, T } = untilThermal(); assert.equal(HOLD, 300000); assert.equal(ctl.upHoldUntil, T + HOLD); assert.equal(ctl.tier, 1);
  const during = simulate(ctl, () => 9.8, t, T + HOLD - 1000);
  assert.equal(during.log.length, 0, 'blocked during the hold-off: ' + JSON.stringify(during.log)); assert.equal(ctl.tier, 1);
  assert.ok(ctl.goodFrames >= CONTROLLER.UP_STREAK_FRAMES && during.t - T > CONTROLLER.UP_COOLDOWN_MS * 9, 'the streak and the 30 s cooldown were long satisfied: only the hold-off blocked the upshift');
  const after = simulate(ctl, () => 9.8, during.t, T + HOLD + 5000); assert.equal(after.log.length, 1, JSON.stringify(after.log));
  const up = after.log[0]; assert.equal(up.type, 'tier'); assert.equal(up.to, 2); assert.match(up.reason, /^stable for \d+ frames/);
  assert.ok(up.at - T >= HOLD, 'upshift ' + (HOLD - (up.at - T)).toFixed(0) + ' ms too early'); assert.ok(up.at - T < HOLD + CONTROLLER.STEP * 9.8 + 1, 'at the first evaluation after expiry, ' + (up.at - T - HOLD).toFixed(0) + ' ms late');
});
test('thermal hold-off is elapsed time, not frame count: with 9.8, 12 and 16 ms frames after the drop the upshift always lands at 300,000 ms (to the next evaluation)', () => {
  for (const ms of [9.8, 12, 16]) {
    const { ctl, t, T } = untilThermal(ms); const early = simulate(ctl, () => ms, t, T + HOLD - 500); assert.equal(early.log.length, 0, ms + ' ms frames: ' + JSON.stringify(early.log));
    const late = simulate(ctl, () => ms, early.t, T + HOLD + 2000); assert.equal(late.log.length, 1, ms + ' ms frames'); assert.ok(late.log[0].at - T >= HOLD && late.log[0].at - T < HOLD + CONTROLLER.STEP * ms + 1, ms + ' ms frames: upshift at +' + (late.log[0].at - T).toFixed(0));
  }
});
test('thermal hold-off blocks only upshifts: ordinary and emergency downshifts still happen at once, and recovery afterwards still waits for the original expiry', () => {
  const a = untilThermal(); const slow = simulate(a.ctl, () => 24, a.t, a.T + 60000); const d = slow.log.find(e => e.type === 'tier');
  assert.ok(d && d.to === 0 && /^p95 24\.0 ms/.test(d.reason) && d.at - a.T < 60000, 'ordinary downshift during the hold-off: ' + JSON.stringify(slow.log)); assert.equal(a.ctl.upHoldUntil, a.T + HOLD, 'the hold-off is neither extended nor restarted by the ordinary downshift');
  const calm = simulate(a.ctl, () => 9.8, slow.t, a.T + HOLD - 1000); assert.equal(calm.log.length, 0, 'no recovery before the original expiry'); const rec = simulate(a.ctl, () => 9.8, calm.t, a.T + HOLD + 5000);
  assert.equal(rec.log.length, 1); assert.equal(rec.log[0].to, 1); assert.ok(rec.log[0].at - a.T >= HOLD && rec.log[0].at - a.T < HOLD + 1000);
  const b = untilThermal(); let n = 0; const hard = simulate(b.ctl, () => (++n === 400 || n === 410 ? 150 : 9.8), b.t, b.T + 30000); const e = hard.log.find(x => x.type === 'tier');
  assert.ok(e && e.to === 0 && e.emergency === true && /^two frames over 100 ms/.test(e.reason) && e.at - b.T < HOLD, 'emergency downshift during the hold-off: ' + JSON.stringify(hard.log));
  const c = untilThermal(); let k = 0; const longs = simulate(c.ctl, () => (++k >= 400 && k < 404 ? 40 : 9.8), c.t, c.T + 30000); assert.ok(longs.log.some(x => x.type === 'tier' && x.to === 0 && x.emergency), 'four long frames during the hold-off: ' + JSON.stringify(longs.log));
});
test('thermal hold-off belongs to thermal downshifts only: an ordinary downshift leaves it unset and its upshift still comes after 30 s; a second thermal downshift restarts it', () => {
  const c = fresh(); const d = slowUntilDown(c, START); assert.equal(c.upHoldUntil, -Infinity); const up = calmUntilChange(c, d.t); assert.equal(up.log[0].to, 2); assert.ok(up.log[0].at - d.log[0].at < CONTROLLER.UP_COOLDOWN_MS + 500);
  const { ctl, t, T } = untilThermal(); const log = []; sim(ctl, tt => (tt < T + 700000 ? 9.8 : 9.8 * 1.18 * 1.18), cpu02, t, T + 1500000, log);
  const thermal = log.filter(e => /^thermal/.test(e.reason || '')); assert.ok(log.length >= 2 && log[0].to === 2 && log[0].at - T >= HOLD, JSON.stringify(log.map(e => [Math.round((e.at - T) / 1000), e.reason])));
  assert.ok(thermal.length >= 1 && thermal[0].at - log[0].at >= CONTROLLER.THERMAL_AFTER_MS, 'the next thermal drop needs five minutes on the tier after the delayed upshift: ' + JSON.stringify(log.map(e => [Math.round((e.at - T) / 1000), e.reason]))); assert.equal(ctl.upHoldUntil, thermal[thermal.length - 1].at + HOLD, 'each thermal drop restarts the hold-off from its own time');
});
test('thermal hold-off does not touch manual pins: pinned controllers never change tier and never arm the hold-off, even through a 20-minute thermal-shaped session', () => {
  for (const pin of [0, 1, 2]) { const c = new QualityController({ pin }); const r = simulate(c, t => (t < 300000 ? HZ120 : 9.8), 0, 20 * 60000); assert.equal(r.log.length, 0); assert.equal(c.tier, pin); assert.equal(c.upHoldUntil, -Infinity); assert.equal(c.segmentStart, null, 'pinned controllers run no thermal clock'); }
});
test('after the hold-off expires the usual upshift conditions still apply: frames or pack CPU that are only just too slow keep the tier lowered', () => {
  for (const [label, ms, cpu] of [['median 17.5 ms', 17.5, 0.2], ['pack CPU 2.5 ms', 9.8, 2.5]]) {
    const { ctl, t, T } = untilThermal(); const r = sim(ctl, () => ms, () => cpu, t, T + HOLD + 180000); assert.equal(r.log.length, 0, label + ': ' + JSON.stringify(r.log)); assert.equal(ctl.tier, 1);
  }
});

test('pack-CPU failure injection with a real clock: ?pack-test=slow-pre makes the perf hook spend 8 ms per frame after frame 120, and the controller reacts to the pack CPU alone', () => {
  const calls = []; let pr = 1; const renderer = { getPixelRatio: () => pr, setPixelRatio: v => { calls.push(v); pr = v; }, info: {} };
  const table = createPack({ search: '?pack-test=slow-pre', base: 'x', renderer, size: () => ({ W: 800, H: 400, DPR: 2 }) });         // no fake clock: the default real clock
  const t0 = performance.now(); let frames = 0;
  while (calls.length === 0 && frames < 2000 && performance.now() - t0 < 20000) { table.pre({}); table.post(); frames++; }
  const s = table.status().modules.perf; assert.deepEqual(calls, [1.7], 'one downshift, High to Medium (2 x 0.85)'); assert.equal(s.tier, 1);
  assert.match(s.lastReason, /^HIGH>MED .*pack cpu [78]\.\d ms/, s.lastReason); assert.ok(frames > 120 + CONTROLLER.WARMUP && frames < 2000, 'frames until the downshift: ' + frames);
  assert.ok(performance.now() - t0 > 1500, 'real time really passed: ' + (performance.now() - t0).toFixed(0) + ' ms');
});
