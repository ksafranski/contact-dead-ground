// What is solid: blocks (boxes turned about the vertical), posts (upright cylinders) and rocks (any lump, kept as a height map).
// Answers: what is under this point, am I inside something, what does this ray hit, and is there a ledge here to climb.
import { ball, boxOf, touch } from './contact.js';
import { clamp, lerp } from './noise.js';

/** Highest a man steps up without thinking about it, m. */
export const STEP = 0.42;
const CELL = 1.5, key = (i, j) => (i + 512) * 1024 + (j + 512), TURNS = 24, LEVELS = 10;

/** A rock's top surface as heights on a grid, and how far out it reaches at each height and bearing. geometry is placed by matrix (elements e). */
export function rockSolid(geometry, matrix, n = 26) {
  const e = matrix.elements, p = geometry.attributes.position, idx = geometry.index, N = p.count, W = new Float32Array(N * 3), cx = e[12], cz = e[14];
  let reach = 0, top = -Infinity, low = Infinity;
  for (let i = 0; i < N; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), wx = e[0] * x + e[4] * y + e[8] * z, wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z;
    W[i * 3] = wx; W[i * 3 + 1] = wy; W[i * 3 + 2] = wz; reach = Math.max(reach, Math.abs(wx), Math.abs(wz)); top = Math.max(top, wy); low = Math.min(low, wy);
  }
  reach *= 1.02; const field = new Float32Array(n * n).fill(-1e3), g = (2 * reach) / (n - 1);
  for (let t = 0; t < idx.count; t += 3) {
    const a = idx.getX(t) * 3, b = idx.getX(t + 1) * 3, c = idx.getX(t + 2) * 3, ax = W[a], az = W[a + 2], bx = W[b], bz = W[b + 2], qx = W[c], qz = W[c + 2], den = (bz - qz) * (ax - qx) + (qx - bx) * (az - qz);
    if (Math.abs(den) < 1e-12) continue;
    const i0 = Math.ceil((Math.min(ax, bx, qx) + reach) / g), i1 = Math.floor((Math.max(ax, bx, qx) + reach) / g), j0 = Math.ceil((Math.min(az, bz, qz) + reach) / g), j1 = Math.floor((Math.max(az, bz, qz) + reach) / g);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = i * g - reach, z = j * g - reach, u = ((bz - qz) * (x - qx) + (qx - bx) * (z - qz)) / den, v = ((qz - az) * (x - qx) + (ax - qx) * (z - qz)) / den, w = 1 - u - v;
      if (u < -1e-4 || v < -1e-4 || w < -1e-4) continue; const h = u * W[a + 1] + v * W[b + 1] + w * W[c + 1], k = i + j * n; if (h > field[k]) field[k] = h;
    }
  }
  const s = { kind: 'rock', x: cx, z: cz, reach, low, top, field, n, g, ring: new Float32Array(TURNS * LEVELS) };
  for (let a = 0; a < TURNS; a++) for (let l = 0; l < LEVELS; l++) {
    const h = lerp(low, top, l / LEVELS), th = (a / TURNS) * 6.2832; let r = reach * 1.42;
    while (r > 0 && rockTop(s, cx + Math.cos(th) * r, cz + Math.sin(th) * r) < h) r -= g * 0.35;
    s.ring[a * LEVELS + l] = Math.max(0, r);
  }
  return s;
}
function rockTop(s, x, z) {
  const u = (x - s.x + s.reach) / s.g, v = (z - s.z + s.reach) / s.g, i = Math.floor(u), j = Math.floor(v), n = s.n;
  if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return -1e3;
  const f = s.field, k = i + j * n, a = f[k], b = f[k + 1], c = f[k + n], d = f[k + n + 1], fu = u - i, fv = v - j;
  // At the rim, where some corners are off the rock, take the nearest corner that is on it
  if (a < -900 || b < -900 || c < -900 || d < -900) return f[k + (fu > 0.5 ? 1 : 0) + (fv > 0.5 ? n : 0)];
  return (a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv;
}
function rockRim(s, dx, dz, h) {
  if (h >= s.top) return 0;
  const a = ((Math.atan2(dz, dx) / 6.2832 + 1) % 1) * TURNS, i = Math.floor(a), l = clamp(((h - s.low) / (s.top - s.low)) * LEVELS, 0, LEVELS - 1), m = Math.min(LEVELS - 2, Math.floor(l)), at = (i, m) => s.ring[(i % TURNS) * LEVELS + m];
  return lerp(lerp(at(i, m), at(i, m + 1), l - m), lerp(at(i + 1, m), at(i + 1, m + 1), l - m), a - i);
}

/** A plank or a pole up in a roof, turned any way: only what flies meets it (rays), so nobody bumps his head on it or climbs it. m: the matrix elements of how it is turned. */
export const plank = (p, m, half, extra) => {
  const a = [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]], h = [half.x, half.y, half.z], wide = (i) => Math.abs(a[i]) * h[0] + Math.abs(a[i + 3]) * h[1] + Math.abs(a[i + 6]) * h[2], hy = wide(1);
  return { kind: 'plank', over: true, x: p.x, y: p.y, z: p.z, a, h, low: p.y - hy, top: p.y + hy, reach: Math.max(wide(0), wide(2)), ...extra };
};
// A solid may have a `fence`: people walk round it as if it were that tall, instead of stepping up onto it.
export const block = (x, z, yaw, hx, hz, low, top, extra) => ({ kind: 'block', x, z, c: Math.cos(yaw), s: Math.sin(yaw), hx, hz, low, top, reach: Math.hypot(hx, hz), ...extra });
export const post = (x, z, r, low, top, extra) => ({ kind: 'post', x, z, r, low, top, reach: r, ...extra });

/** ground(x, z): the bare earth. edge: how far from the middle of the map one may go. */
export function createWorld({ ground, edge = 150 }) {
  const cells = new Map(), high = new Map(), near = []; let stamp = 0, told = null, loose = null;
  const span = (s, f) => { for (let j = Math.floor((s.z - s.reach) / CELL); j <= Math.floor((s.z + s.reach) / CELL); j++) for (let i = Math.floor((s.x - s.reach) / CELL); i <= Math.floor((s.x + s.reach) / CELL); i++) f(key(i, j)); };
  const add = (s) => { s.seen = 0; s.there = true; span(s, (k) => { const to = s.over ? high : cells, c = to.get(k); if (c) c.push(s); else to.set(k, [s]); }); return s; };
  const remove = (s) => { s.there = false; span(s, (k) => { const c = (s.over ? high : cells).get(k), i = c ? c.indexOf(s) : -1; if (i >= 0) { c[i] = c[c.length - 1]; c.pop(); } }); if (!s.over) told?.(s); };
  /** Puts one that drives about somewhere else: set(s) says where. Nobody is told: it never really went. */
  function shift(s, set) { span(s, (k) => { const c = cells.get(k), i = c ? c.indexOf(s) : -1; if (i >= 0) { c[i] = c[c.length - 1]; c.pop(); } }); set(s); span(s, (k) => { const c = cells.get(k); if (c) c.push(s); else cells.set(k, [s]); }); }
  /** Everything whose square comes within r of a point. The list is reused by the next call. */
  function around(x, z, r) {
    near.length = 0; stamp++;
    for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) { const c = cells.get(key(i, j)); if (c) for (const s of c) if (s.seen !== stamp) { s.seen = stamp; near.push(s); } }
    return near;
  }
  /** The top of one solid at a point, or -1000. wide: how much bigger than the point he is. */
  function topOf(s, x, z, wide = 0) {
    const dx = x - s.x, dz = z - s.z;
    if (s.kind === 'rock') return rockTop(s, x, z);
    if (s.kind === 'post') return dx * dx + dz * dz <= (s.r + wide) ** 2 ? s.top : -1e3;
    return Math.abs(s.c * dx - s.s * dz) <= s.hx + wide && Math.abs(s.s * dx + s.c * dz) <= s.hz + wide ? s.top : -1e3;
  }
  /** The highest thing to stand on at a point that is no higher than y. */
  function floorAt(x, z, y = -Infinity, wide = 0) {
    let h = ground(x, z); if (y === -Infinity) return h;
    for (const s of around(x, z, wide)) { if (s.soft) continue; const t = topOf(s, x, z, wide); if (t > h && t <= y) h = t; }
    return h;
  }
  /** Keeps an upright body of radius r, feet at y, out of everything taller than a step. */
  function push(x, z, r, y, tall = 1.85) {
    for (let pass = 0; pass < 2; pass++) {
      let moved = false;
      for (const s of around(x, z, r)) {
        if ((s.fence ?? s.top) - y < STEP || s.low - y > tall) continue;
        const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
        if (s.kind !== 'block') {
          const rim = s.kind === 'post' ? s.r : rockRim(s, dx, dz, y + STEP); if (!rim || d >= rim + r || d < 1e-5) continue;
          x = s.x + (dx / d) * (rim + r); z = s.z + (dz / d) * (rim + r); moved = true; continue;
        }
        const lx = s.c * dx - s.s * dz, lz = s.s * dx + s.c * dz, qx = clamp(lx, -s.hx, s.hx), qz = clamp(lz, -s.hz, s.hz), ox = lx - qx, oz = lz - qz, o = Math.hypot(ox, oz); if (o >= r) continue;
        let nx, nz; // out by the nearest face when the middle of him is already inside
        if (o > 1e-5) { nx = qx + (ox / o) * r; nz = qz + (oz / o) * r; } else if (s.hx - Math.abs(lx) < s.hz - Math.abs(lz)) { nx = Math.sign(lx || 1) * (s.hx + r); nz = lz; } else { nx = lx; nz = Math.sign(lz || 1) * (s.hz + r); }
        x = s.x + s.c * nx + s.s * nz; z = s.z - s.s * nx + s.c * nz; moved = true;
      }
      if (!moved) break;
    }
    const d = Math.hypot(x, z); return d > edge ? [(x / d) * edge, (z / d) * edge] : [x, z];
  }
  /** How far a point is from the side of a solid at height y; less than nothing inside it. */
  function gap(s, x, z, y) {
    const dx = x - s.x, dz = z - s.z; if (s.kind !== 'block') return Math.hypot(dx, dz) - (s.kind === 'post' ? s.r : rockRim(s, dx, dz, Math.max(y, s.low)));
    const lx = Math.abs(s.c * dx - s.s * dz) - s.hx, lz = Math.abs(s.s * dx + s.c * dz) - s.hz; return Math.hypot(Math.max(0, lx), Math.max(0, lz)) + Math.min(0, Math.max(lx, lz));
  }
  /** Is anything solid between heights y0 and y1 within r of a point? */
  function filled(x, z, r, y0, y1) {
    for (const s of around(x, z, r)) {
      if (s.soft || s.top <= y0 || s.low >= y1) continue; const dx = x - s.x, dz = z - s.z;
      if (s.kind === 'block') { const lx = Math.abs(s.c * dx - s.s * dz) - s.hx, lz = Math.abs(s.s * dx + s.c * dz) - s.hz; if (Math.hypot(Math.max(0, lx), Math.max(0, lz)) < r) return s; }
      else if (Math.hypot(dx, dz) < (s.kind === 'post' ? s.r : rockRim(s, dx, dz, y0)) + (s.kind === 'post' ? r : r * 0.3)) return s;
    }
    return null;
  }
  /** How deep a point is in one solid, with the way out, in `out`. Says whether it is in it at all. */
  const out = { d: 0, x: 0, y: 1, z: 0, s: null }, way = (d, x, y, z, s) => { out.d = d; out.x = x; out.y = y; out.z = z; out.s = s; return true; };
  function dip(s, x, y, z) {
    if (y >= s.top || y <= s.low) return false; const dx = x - s.x, dz = z - s.z;
    if (s.form) { // lies as it fell: out by the nearest of its own faces
      const b = boxOf(s), ex = x - b.x, ey = y - b.y, ez = z - b.z; let least = Infinity, k = 0, side = 1;
      for (let i = 0; i < 3; i++) { const c = ex * b.a[i * 3] + ey * b.a[i * 3 + 1] + ez * b.a[i * 3 + 2], d = b.h[i] - Math.abs(c); if (d <= 0) return false; if (d < least) { least = d; k = i * 3; side = c < 0 ? -1 : 1; } }
      return way(least, b.a[k] * side, b.a[k + 1] * side, b.a[k + 2] * side, s);
    }
    if (s.kind === 'rock') { const t = rockTop(s, x, z) - y; if (t <= 0) return false; const n = Math.hypot(dx, dz) || 1; return way(t * 0.7, (dx / n) * 0.6, 0.8, (dz / n) * 0.6, s); }
    if (s.kind === 'post') { const d = Math.hypot(dx, dz); if (d >= s.r) return false; const up = s.top - y, side = s.r - d; return up < side ? way(up, 0, 1, 0, s) : way(side, dx / (d || 1), 0, dz / (d || 1), s); }
    const lx = s.c * dx - s.s * dz, lz = s.s * dx + s.c * dz, ax = s.hx - Math.abs(lx), az = s.hz - Math.abs(lz); if (ax <= 0 || az <= 0) return false;
    const up = s.top - y, down = y - s.low, m = Math.min(up, down, ax, az), i = Math.sign(lx), j = Math.sign(lz);
    return m === up ? way(m, 0, 1, 0, s) : m === down ? way(m, 0, -1, 0, s) : m === ax ? way(m, s.c * i, 0, -s.s * i, s) : way(m, s.s * j, 0, s.c * j, s);
  }
  /** How deep a point is in something, with the way out: { d, x, y, z, s }, or null. For things that tumble. */
  const least = { d: 0, x: 0, y: 1, z: 0, s: null };
  function inside(x, y, z) {
    let found = false; const g = ground(x, z) - y;
    if (g > 0) { slope(x, z, least); least.d = g * least.y; least.s = null; found = true; }
    for (const s of around(x, z, 0)) if (dip(s, x, y, z) && (!found || s.kind === 'post' || (s.kind === 'rock' && !s.form ? out.d / 0.7 >= least.d : !least.s || out.d >= least.d))) { least.d = out.d; least.x = out.x; least.y = out.y; least.z = out.z; least.s = s; found = true; }
    return found ? least : null;
  }
  /** Which way the bare ground faces at a point, into `to`. */
  function slope(x, z, to, e = 0.15) { const nx = ground(x - e, z) - ground(x + e, z), nz = ground(x, z - e) - ground(x, z + e), n = Math.hypot(nx, 2 * e, nz); to.x = nx / n; to.y = (2 * e) / n; to.z = nz / n; return to; }
  /**
   * What a ball of radius r at a point is up against, or within `margin` of: a flat face for each thing, as [x, y, z, how far the middle of the ball is from it] one after another in `to`.
   * Returns how many. For people going down.
   */
  const lie = { x: 0, y: 1, z: 0 };
  function faces(x, y, z, r, to, margin = 0.06) {
    let n = 0; const face = (nx, ny, nz, d) => { const o = n++ * 4; to[o] = nx; to[o + 1] = ny; to[o + 2] = nz; to[o + 3] = d; }, far = r + margin, g = y - ground(x, z);
    if (g < far * 1.6) { slope(x, z, lie); if (g * lie.y < far) face(lie.x, lie.y, lie.z, g * lie.y); }
    for (const s of around(x, z, far)) {
      if (n > 5) break; if (s.soft || y - far >= s.top || y + far <= s.low) continue; const b = s.kind === 'post' ? null : boxOf(s);
      if (b) { if (ball(b, x, y, z, far)) face(touch.x, touch.y, touch.z, touch.d); continue; }
      const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz) || 1e-6;
      if (s.kind === 'post') { const up = y - s.top, side = d - s.r; if (side <= 0 && up > -s.r) face(0, 1, 0, up); else if (up <= 0) { if (side < far) face(dx / d, 0, dz / d, side); } else if (Math.hypot(up, side) < far) { const m = Math.hypot(up, side); face((dx / d) * (side / m), up / m, (dz / d) * (side / m), m); } continue; }
      const t = rockTop(s, x, z); if (t < -900) { const side = d - rockRim(s, dx, dz, Math.max(y, s.low)); if (side < far) face(dx / d, 0, dz / d, side); continue; }
      const e = s.g * 0.7, h = (i, j) => Math.max(rockTop(s, x + i, z + j), s.low), nx = h(-e, 0) - h(e, 0), nz = h(0, -e) - h(0, e), m = Math.hypot(nx, 2 * e, nz), up = ((y - t) * 2 * e) / m; if (up < far) face(nx / m, (2 * e) / m, nz / m, up);
    }
    return loose ? loose(x, y, z, r, to, margin, n) : n;
  }

  // ── Rays ────────────────────────────────────────────────────────────────
  /** A rock's top, between t0 and t1 along a ray: walks in small steps until below it. Says false if it is below it from the start, and true if it has been dealt with, whether it was met or not. */
  function surface(s, o, d, t0, t1, res) {
    const below = (t) => o.y + d.y * t < rockTop(s, o.x + d.x * t, o.z + d.z * t), step = s.g * 0.8; if (below(t0)) return false;
    for (let t = t0 + step, was = t0; was < t1; was = t, t += step) if (below(Math.min(t, t1))) {
      let lo = was, hi = Math.min(t, t1); for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (below(m)) hi = m; else lo = m; } if (lo >= res.t) return true;
      const x = o.x + d.x * lo, z = o.z + d.z * lo, e = s.g * 0.6, h = (a, b) => Math.max(rockTop(s, x + a, z + b), s.low), nx = h(-e, 0) - h(e, 0), nz = h(0, -e) - h(0, e), n = Math.hypot(nx, 2 * e, nz);
      res.t = lo; res.s = s; res.nx = nx / n; res.ny = (2 * e) / n; res.nz = nz / n; return true;
    }
    return true;
  }
  /** Where a ray goes into a turned box and out of it again, in `cut`: from, to, and by which face, or -1 if it starts inside. */
  const cut = { from: 0, to: 0, axis: -1, sign: 1 };
  function pierce(b, o, d, far) {
    const { a, h } = b, dx = o.x - b.x, dy = o.y - b.y, dz = o.z - b.z; cut.from = 0; cut.to = far; cut.axis = -1;
    for (let i = 0; i < 3; i++) {
      const k = i * 3, p = dx * a[k] + dy * a[k + 1] + dz * a[k + 2], v = d.x * a[k] + d.y * a[k + 1] + d.z * a[k + 2]; if (Math.abs(v) < 1e-9) { if (Math.abs(p) > h[i]) return false; continue; }
      const n = (-Math.sign(v) * h[i] - p) / v, m = (Math.sign(v) * h[i] - p) / v; if (n > cut.from) { cut.from = n; cut.axis = k; cut.sign = v > 0 ? -1 : 1; } if (m < cut.to) cut.to = m; if (cut.from > cut.to) return false;
    }
    return true;
  }
  /**
   * What lies as it fell, or leans, is met in its true box (`form`, or `tilt` for one that still stands). A rock's heights only say where its top is:
   * without the box, one that has come to rest high up would stop everything below it as well, down to the ground.
   */
  function strike(s, o, d, far, res) {
    const dx = o.x - s.x, dz = o.z - s.z, turned = s.kind === 'plank' ? s : s.form && s.kind !== 'post' ? boxOf(s) : s.tilt;
    if (turned) {
      if (!pierce(turned, o, d, far) || cut.from >= res.t) return; const { from: t0, axis, sign } = cut, { a } = turned;
      if (s.kind === 'rock' && surface(s, o, d, t0, Math.min(cut.to, res.t), res)) return; // over the box's edge, but not yet down on the stone
      if (axis < 0) { if (s.kind !== 'block') return; res.t = 0; res.s = s; res.nx = -d.x; res.ny = -d.y; res.nz = -d.z; return; } // a plank or a stone he has his head or his gun in is no hindrance
      res.t = t0; res.s = s; res.nx = a[axis] * sign; res.ny = a[axis + 1] * sign; res.nz = a[axis + 2] * sign; return;
    }
    if (s.kind === 'block') {
      const px = s.c * dx - s.s * dz, pz = s.s * dx + s.c * dz, vx = s.c * d.x - s.s * d.z, vz = s.s * d.x + s.c * d.z; let t0 = 0, t1 = far, axis = -1, sign = 1;
      for (let i = 0; i < 3; i++) {
        const p = i === 0 ? px : i === 1 ? o.y : pz, v = i === 0 ? vx : i === 1 ? d.y : vz, lo = i === 0 ? -s.hx : i === 1 ? s.low : -s.hz, hi = i === 0 ? s.hx : i === 1 ? s.top : s.hz;
        if (Math.abs(v) < 1e-9) { if (p < lo || p > hi) return; continue; }
        const a = (lo - p) / v, b = (hi - p) / v, n = Math.min(a, b), m = Math.max(a, b); if (n > t0) { t0 = n; axis = i; sign = v > 0 ? -1 : 1; } if (m < t1) t1 = m; if (t0 > t1) return;
      }
      if (t0 >= res.t) return; res.t = t0; res.s = s;
      if (axis === 1) { res.nx = 0; res.ny = sign; res.nz = 0; } else if (axis === 0) { res.nx = s.c * sign; res.ny = 0; res.nz = -s.s * sign; } else if (axis === 2) { res.nx = s.s * sign; res.ny = 0; res.nz = s.c * sign; } else { res.nx = -d.x; res.ny = -d.y; res.nz = -d.z; }
      return;
    }
    const R = s.kind === 'post' ? s.r + (s.bend ? 0.45 : 0) : s.reach * 1.42, a = d.x * d.x + d.z * d.z, b = dx * d.x + dz * d.z, c = dx * dx + dz * dz - R * R, q = b * b - a * c; if (q < 0 || a < 1e-9) return;
    const w = Math.sqrt(q), t0 = Math.max(0, (-b - w) / a), t1 = Math.min(res.t, (-b + w) / a); if (t0 >= t1) return;
    if (s.kind === 'post' && s.bend) {
      let t = t0; // close in on where the trunk really is at the height of the hit
      for (let i = 0; i < 3; i++) { const y = o.y + d.y * t; if (y <= s.low || y >= s.top) return; const [cx, cz, r] = s.bend(y, dx + d.x * t, dz + d.z * t), ex = o.x - cx, ez = o.z - cz, f = ex * d.x + ez * d.z, g = f * f - a * (ex * ex + ez * ez - r * r); if (g < 0) return; t = (-f - Math.sqrt(g)) / a; if (i === 2 && t > 0 && t < res.t) { res.t = t; res.s = s; res.nx = (ex + d.x * t) / r; res.ny = 0; res.nz = (ez + d.z * t) / r; } }
      return;
    }
    if (s.kind === 'post') {
      const y = o.y + d.y * t0; if (y > s.low && y < s.top && t0 > 0) { res.t = t0; res.s = s; res.nx = (dx + d.x * t0) / s.r; res.ny = 0; res.nz = (dz + d.z * t0) / s.r; }
      else if (y >= s.top && d.y < 0) { const t = (s.top - o.y) / d.y; if (t < t1) { res.t = t; res.s = s; res.nx = res.nz = 0; res.ny = 1; } }
      return;
    }
    if (Math.min(o.y + d.y * t0, o.y + d.y * t1) <= s.top) surface(s, o, d, t0, t1, res);
  }
  /** The first solid along a ray (unit direction): { t, s, nx, ny, nz }, or null. Doesn't look at the bare ground. through: as if the planks and poles overhead weren't there. but: nor this vehicle, for one who rides in it. */
  function ray(o, d, far, through = false, but = null) {
    const res = { t: far, s: null, nx: 0, ny: 1, nz: 0 }; stamp++;
    let i = Math.floor(o.x / CELL), j = Math.floor(o.z / CELL); const si = d.x > 0 ? 1 : -1, sj = d.z > 0 ? 1 : -1, tx = Math.abs(d.x) > 1e-9 ? CELL / Math.abs(d.x) : Infinity, tz = Math.abs(d.z) > 1e-9 ? CELL / Math.abs(d.z) : Infinity;
    let nx = tx === Infinity ? Infinity : ((i + (si > 0 ? 1 : 0)) * CELL - o.x) / d.x, nz = tz === Infinity ? Infinity : ((j + (sj > 0 ? 1 : 0)) * CELL - o.z) / d.z, t = 0;
    while (t <= res.t) { const k = key(i, j), c = cells.get(k), up = through ? null : high.get(k); if (c) for (const s of c) if (s.seen !== stamp && !s.soft && !(but && s.car === but)) { s.seen = stamp; strike(s, o, d, far, res); } if (up) for (const s of up) if (s.seen !== stamp) { s.seen = stamp; strike(s, o, d, far, res); } if (nx < nz) { t = nx; nx += tx; i += si; } else { t = nz; nz += tz; j += sj; } if (t === Infinity) break; }
    return res.s ? res : null;
  }

  /** Something to climb onto, going (dx, dz) from (x, z) with feet at y: { x, y, z } to stand on and { ex, ez } for the edge, or null. most: how high he can reach. */
  function ledge(x, z, dx, dz, r, y, most = 2.15, far = 0.6) {
    let best = null, score = 0;
    for (let d = r + 0.02; d <= r + far; d += 0.07) {
      const px = x + dx * d, pz = z + dz * d; let h = -Infinity; for (const s of around(px, pz, 0)) { const t = s.soft ? -1e3 : topOf(s, px, pz); if (t > h && t <= y + most) h = t; }
      if (h - y <= STEP || h - 0.6 * d <= score + 0.02 && best) continue; best = { y: h, ex: px, ez: pz, d }; score = h - 0.6 * d;
    }
    if (!best || filled(x, z, r * 0.7, Math.max(y + 1.5, best.y), best.y + 1.6)) return null;
    for (const on of [0.3, 0.2, 0.1, 0]) {
      const px = best.ex + dx * on, pz = best.ez + dz * on, h = floorAt(px, pz, best.y + 0.3); if (Math.abs(h - best.y) > 0.3 || filled(px, pz, r * 0.75, h + 0.3, h + 1.75)) continue;
      return { x: px, y: h, z: pz, ex: best.ex, ez: best.ez, ey: best.y };
    }
    return null;
  }
  return {
    add, remove, shift, around, topOf, gap, floorAt, push, filled, inside, dip, out, slope, faces, ray, ledge, ground,
    /** f(s): told of every solid that goes, though it may be back a moment later (`there` says so). */
    set watch(f) { told = f; },
    /** f(x, y, z, r, to, margin, n): adds what is falling or rolling about just now to what faces() has found. */
    set loose(f) { loose = f; },
  };
}
