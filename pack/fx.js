// pack/fx.js - Stage 2A impact effects: a pooled 3D particle burst (sweat spray, glove-hit sparks, block dust, knockdown dust ring) driven by game events.
// Purely additive: it never owns the legacy 2D effects, never touches game state, and uses only the pack's own seeded generator.
import { makeRng, hashSeed } from './rng.js';
import { TIERS } from './perf.js';

const HEAD_Y = 1.58, BODY_Y = 1.12, FLOOR_Y = 0.04, GRAVITY = 0.0042, DRAG = 0.965, FRAME_MS = 1000 / 60;

export function createFx(ctx) {
  const api = ctx.api, THREE = api.THREE, scene = api.scene;
  if (!THREE || typeof THREE.REVISION !== 'string' || !scene || typeof scene.add !== 'function') return null;   // needs a genuine three.js build and a scene; otherwise the pack simply runs without this module
  const rng = makeRng(hashSeed(String(api.base || '') + ':fx'));
  const CAP = TIERS[2].particles;
  const pos = new Float32Array(CAP * 3), col = new Float32Array(CAP * 3);
  const vx = new Float32Array(CAP), vy = new Float32Array(CAP), vz = new Float32Array(CAP), life = new Float32Array(CAP), span = new Float32Array(CAP), base = new Float32Array(CAP * 3);
  let alive = 0, last = null, spawned = 0, disposed = false, points = null, geo = null, mat = null;
  const quality = ctx.quality || { tier: 2 };
  const cap = () => TIERS[quality.tier === 0 || quality.tier === 1 ? quality.tier : 2].particles;
  const scale = () => (quality.tier === 0 ? 0.4 : quality.tier === 1 ? 0.7 : 1);

  function put(x, y, z, ux, uy, uz, r, g, b, frames) {
    const limit = cap(); let i;
    if (alive < limit) i = alive++; else i = Math.floor(rng() * alive);                 // pool full: recycle a random live slot instead of growing
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; vx[i] = ux; vy[i] = uy; vz[i] = uz;
    base[i * 3] = r; base[i * 3 + 1] = g; base[i * 3 + 2] = b; col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b; life[i] = span[i] = frames; spawned++;
  }
  function burst(x, y, z, dirx, dirz, n, speed, spread, palette, frames) {
    n = Math.round(n * scale());
    for (let k = 0; k < n; k++) {
      const c = palette[Math.floor(rng() * palette.length)], sp = speed * (0.45 + rng() * 0.8), a = (rng() - 0.5) * spread, ca = Math.cos(a), sa = Math.sin(a);
      const ux = (dirx * ca - dirz * sa) * sp, uz = (dirx * sa + dirz * ca) * sp;
      put(x + (rng() - 0.5) * 0.06, y + (rng() - 0.5) * 0.08, z + (rng() - 0.5) * 0.06, ux, (0.006 + rng() * 0.02) * (speed / 0.04), uz, c[0], c[1], c[2], frames * (0.6 + rng() * 0.7));
    }
  }
  const SWEAT = [[0.92, 0.96, 1], [0.8, 0.9, 1], [1, 1, 1]], SPARK = [[1, 0.88, 0.55], [1, 0.7, 0.35]], DUST = [[0.62, 0.6, 0.56], [0.74, 0.72, 0.68]];
  function away(a, d) { const dx = d.x - a.x, dz = d.z - a.z, L = Math.hypot(dx, dz) || 1; return [dx / L, dz / L]; }

  return {
    name: 'fx',
    init() {
      geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setDrawRange(0, 0);
      mat = new THREE.PointsMaterial({ size: 0.04, vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false, sizeAttenuation: true });
      points = new THREE.Points(geo, mat); points.frustumCulled = false; scene.add(points);
    },
    event(type, a, d, s, x) {
      if (disposed || !d || !a) return;
      if (type === 'hit') {
        const dmg = Math.max(0, (x && x.dmg) || 0), head = !x || x.head !== false, [ux, uz] = away(a, d), y = head ? HEAD_Y : BODY_Y, boost = x && x.counter ? 1.5 : 1;
        const px = d.x - ux * 0.12, pz = d.z - uz * 0.12;
        burst(px, y, pz, ux, uz, (5 + dmg * 2.6) * boost, 0.03 + Math.min(dmg, 12) * 0.0035, 1.9, SWEAT, 34);
        burst(px, y, pz, ux, uz, (2 + dmg * 0.9) * boost, 0.045 + Math.min(dmg, 12) * 0.004, 1.2, SPARK, 9);
      } else if (type === 'block') {
        const [ux, uz] = away(a, d); burst(d.x - ux * 0.2, 1.3, d.z - uz * 0.2, ux, uz, 5, 0.022, 2.4, DUST, 20);
      } else if (type === 'knockdown') {
        for (let k = 0; k < 28; k++) { const ang = (k / 28) * Math.PI * 2 + rng() * 0.2, sp = 0.02 + rng() * 0.02; if (scale() < 1 && rng() > scale()) continue; const c = DUST[k & 1]; put(d.x + Math.cos(ang) * 0.25, FLOOR_Y, d.z + Math.sin(ang) * 0.25, Math.cos(ang) * sp, 0.004 + rng() * 0.008, Math.sin(ang) * sp, c[0], c[1], c[2], 38 + rng() * 22); }
        const [ux, uz] = away(a, d); burst(d.x, HEAD_Y - 0.2, d.z, ux, uz, 14, 0.05, 2.6, SWEAT, 40);
      } else if (type === 'shove' || type === 'clinch') {
        const [ux, uz] = away(a, d); burst((a.x + d.x) / 2, 1.25, (a.z + d.z) / 2, ux, uz, 4, 0.016, 3, DUST, 18);
      }
    },
    pre() {
      if (disposed) return;
      const t = ctx.now(), dt = last === null ? 1 : Math.min(3, Math.max(0, (t - last) / FRAME_MS)); last = t;
      const limit = cap(); if (alive > limit) alive = limit;
      for (let i = 0; i < alive;) {
        life[i] -= dt;
        if (life[i] <= 0 || pos[i * 3 + 1] < FLOOR_Y * 0.5) { alive--; if (i !== alive) { for (const A of [pos, col, base]) for (let c = 0; c < 3; c++) A[i * 3 + c] = A[alive * 3 + c]; vx[i] = vx[alive]; vy[i] = vy[alive]; vz[i] = vz[alive]; life[i] = life[alive]; span[i] = span[alive]; } continue; }
        const k = Math.pow(DRAG, dt); vx[i] *= k; vz[i] *= k; vy[i] = vy[i] * k - GRAVITY * dt;
        pos[i * 3] += vx[i] * dt; pos[i * 3 + 1] += vy[i] * dt; pos[i * 3 + 2] += vz[i] * dt;
        const f = Math.min(1, life[i] / (span[i] * 0.5)); col[i * 3] = base[i * 3] * f; col[i * 3 + 1] = base[i * 3 + 1] * f; col[i * 3 + 2] = base[i * 3 + 2] * f;   // fade towards black (additive-looking fade on a dark arena)
        i++;
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.setDrawRange(0, alive);
    },
    teardown() {
      if (disposed) return; disposed = true; alive = 0;
      try { if (points && scene.remove) scene.remove(points); } finally { try { if (geo) geo.dispose(); } finally { if (mat) mat.dispose(); } }
    },
    status() { return { alive, spawned, cap: cap() }; },
  };
}
