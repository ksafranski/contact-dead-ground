// A ruined stone outpost on the ridge: the raiders' camp. Every stone is its own solid thing, so walls can be climbed, shot through where
// there are gaps, and knocked down a stone at a time. Also finds the way round whatever is still standing.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, rng, noise3, smooth } from '../kit/noise.js';
import { block, post, rockSolid } from '../kit/world.js';
import { pieceGeometry, plain } from './rubble.js';

/** Where it stands, which way its gate faces (toward the start), and how far out the ground is level. */
export const SITE = { x: 26, z: -53, yaw: Math.atan2(-26, 53), level: 10, fade: 19 };
/** The worn path from the start up to the gate, [x, z]. */
export const PATH = [[1, -5.5], [6, -6], [13, -7.5], [22, -14], [29, -18.5], [32, -24], [31, -31], [26.5, -37], [22, -41.5], [22.6, -46]];
/** Where the boxes of ammunition stand (ammo.js): [kind, x, z, which way it faces], in camp coordinates. No rubble lies there. */
export const STORES = [
  ['shotgun', -5.3, 6.62, 0.06], // outside, left of the gate
  ['handgun', -6.9, 4.25, Math.PI / 2 + 0.1], // inside, to the west
  ['shotgun', 3.2, -1.02, -0.05], // behind the low wall
  ['rifle', 6.84, -4.3, -Math.PI / 2 - 0.12], // in the far corner
  ['grenade', -6.62, -5.4, 0.1], // in the tower room
];
const cs = Math.cos(SITE.yaw), sn = Math.sin(SITE.yaw);
/** Camp coordinates (x across, z toward the gate, from the middle) to the world and back. */
export const fromCamp = (x, z) => [SITE.x + cs * x + sn * z, SITE.z - sn * x + cs * z];
export const toCamp = (x, z) => { x -= SITE.x; z -= SITE.z; return [cs * x - sn * z, sn * x + cs * z]; };

const COURSE = 0.34, THICK = 0.62, PIECES = 340, LUMP = 0.1; // PIECES: how many bits of broken stone can lie about. LUMP: those no thicker than this, twice over, are only crumbs
/**
 * Walls in camp coordinates. tops: heights along the wall, evenly spaced. slits: windows, metres along.
 * doors: [from, to] in metres, open to the sky.
 */
const WALLS = [
  { a: [-7.5, 6], b: [-1.3, 6], tops: [3.6, 2.9, 2.6, 1.6, 2.4, 3.3, 2.7], slits: [2.1] },
  { a: [1.3, 6], b: [7.5, 6], tops: [2.7, 3.0, 2.2, 1.1, 0.7, 0.8, 1.5] },
  { a: [7.5, 6], b: [7.5, -6], tops: [1.5, 1.2, 0.7, 0, 0, 0.8, 1.7, 2.7, 3.2] },
  { a: [7.5, -6], b: [-7.5, -6], tops: [3.2, 3.5, 3.7, 2.9, 1.9, 1.1, 0, 0, 1.3, 3.1, 4.6, 5.3], slits: [2.6] },
  { a: [-7.5, -6], b: [-7.5, 6], tops: [5.3, 4.9, 4.1, 2.6, 1.2, 0.9, 1.7, 3, 3.6], slits: [2.6, 9.6] },
  { a: [-3.9, -6], b: [-3.9, -2.1], tops: [4.6, 4.2, 3.1, 2.3] },
  { a: [-3.9, -2.1], b: [-7.5, -2.1], tops: [2.3, 2.7, 3.4, 4.1], doors: [[0.75, 2.5]] },
  { a: [1.2, -1.6], b: [5, -1.6], tops: [0.7, 1.4, 2.0, 1.5, 0.6] },
];
const COLUMNS = [[-2.7, 3, 2.7], [2.7, 3, 1.0], [-2.7, 0, 0.55], [5.2, 1.6, 1.9]], GATE = { r: 1.3, spring: 2.05 };
const SILL = 3, LINTEL = 6; // courses

const lengthOf = (w) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
const along = (w, s) => { const k = s / lengthOf(w); return [lerp(w.a[0], w.b[0], k), lerp(w.a[1], w.b[1], k)]; };
const topAt = (w, s) => { const u = clamp(s / lengthOf(w)) * (w.tops.length - 1), i = Math.min(w.tops.length - 2, Math.floor(u)); return lerp(w.tops[i], w.tops[i + 1], u - i); };

/** Every stone in camp coordinates: { kind (which shape), x, y, z, yaw, scale, tip, part }. y is above the level ground. Always comes out the same. */
function layout() {
  const list = [], r = rng(431), any = () => Math.floor(r() * 5), jit = (n) => (r() - 0.5) * n;
  const put = (part, kind, x, y, z, yaw, scale, tip = [0, 0], more) => list.push({ part, kind, x, y, z, yaw, scale, tip, ...more });
  for (const w of WALLS) {
    const len = lengthOf(w), yaw = Math.atan2(-(w.b[1] - w.a[1]), w.b[0] - w.a[0]);
    for (let c = -1; c * COURSE < 5.6; c++) {
      const gaps = [...(w.doors ?? []).filter(() => c >= 0), ...(w.slits ?? []).filter(() => c >= SILL && c <= LINTEL).map((s) => (c === LINTEL ? [s - 0.72, s + 0.72] : [s - 0.4, s + 0.4]))];
      if (c === LINTEL) for (const s of w.slits ?? []) if (topAt(w, s) > (c + 0.7) * COURSE) { const [x, z] = along(w, s); put('wall', any(), x, (c + 0.5) * COURSE, z, yaw, [1.46, 1, 1.04]); }
      for (let s = -r() * 0.5; s < len;) {
        let from = s, to = s + 0.5 + r() * 0.5; s = to; from = Math.max(from, -0.05); to = Math.min(to, len + 0.05);
        for (const [p, q] of gaps) { if (from >= p && to <= q) to = from; else if (from < p && to > p) to = p; else if (from < q && to > q) from = q; }
        const n = to - from, m = (from + to) / 2, top = topAt(w, m), high = (c + 0.62) * COURSE; if (n < 0.14 || high > top + jit(0.3) || (top < 0.2 && c >= 0)) continue;
        const crown = top - high < COURSE * 1.2, [x, z] = along(w, m), off = jit(0.045);
        put('wall', any(), x + Math.sin(yaw) * off, (c + 0.5) * COURSE + (crown ? jit(0.03) : 0), z + Math.cos(yaw) * off, yaw + jit(crown ? 0.14 : 0.022), [n * 0.995, 1 + jit(0.03), 1 + jit(0.06)], crown ? [jit(0.06), jit(0.07)] : [0, jit(0.008)], { crown });
      }
    }
  }
  // The gate's arch, with its keystone still up
  for (let i = 0; i < 11; i++) { const a = ((i + 0.5) / 11) * Math.PI, d = GATE.r + 0.21, key = i === 5 ? 1.18 : 1; put('arch', any(), -Math.cos(a) * d, GATE.spring + Math.sin(a) * d, 6, 0, [0.44 * key, 1.18, 1.1], [0, Math.PI - a + jit(0.03)]); }
  for (const side of [-1, 1]) for (let c = 0; c < 6; c++) put('wall', any(), side * (GATE.r + 0.22), (c + 0.5) * COURSE, 6, jit(0.03), [0.5, 1, 1.14]);
  for (const [x, z, h] of COLUMNS) { const t = COURSE * 1.6; for (let k = 0; k * t < h; k++) put('drum', 5 + (k & 1), x + jit(0.03), (k + 0.5) * t - 0.03, z + jit(0.03), r() * 6.28, [0.66, 1, 0.66], (k + 1) * t >= h ? [jit(0.09), jit(0.09)] : [0, 0]); put('base', any(), x, 0.03, z, 0.4, [0.86, 0.5, 1.38]); }
  // Drums and stones where they fell
  for (const [x, z, yaw] of [[-1.4, -1.2, 0.5], [-0.75, -1.65, 0.8], [3.9, 3.9, 2.1]]) put('loose', 5, x, 0.3, z, yaw, [0.64, 1, 0.64], [Math.PI / 2 + jit(0.1), jit(0.1)]);
  const litter = (x, z, n, spread, big) => { for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * spread, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, k = r(); if (k < 0.3) put('loose', any(), px, 0.1 + jit(0.08), pz, r() * 6.28, [0.35 + r() * 0.4, 0.8, 0.7], [jit(0.7), jit(0.7)]); else { const s = 0.05 + r() * r() * big; put('litter', 7 + (i % 3), px, s * 0.3, pz, r() * 6.28, [s, s, s], [jit(1), jit(1)]); } } };
  for (const [x, z, n, d] of [[7.9, 1.2, 34, 1.7], [-1, -6.3, 34, 1.7], [-7.9, -0.3, 22, 1.4], [6, 6.5, 22, 1.4], [-4.6, 6.6, 14, 1.2], [3, -1.2, 14, 1.3], [-5.6, -4, 14, 1.4], [-2.7, 0.4, 10, 0.9], [0, 0, 26, 8]]) litter(x, z, n, d, 0.24);
  return list.filter((s) => !(s.part === 'loose' || s.part === 'litter') || !STORES.some(([, x, z]) => Math.hypot(s.x - x, s.z - z) < (s.part === 'loose' ? 0.6 : 0.42)));
}

// ── Finding a way round ───────────────────────────────────────────────────
const CELL = 0.6, N = 70, HALF = (N * CELL) / 2, index = (x, z) => [Math.floor((x - SITE.x + HALF) / CELL), Math.floor((z - SITE.z + HALF) / CELL)];
const middle = (i, j) => [SITE.x - HALF + (i + 0.5) * CELL, SITE.z - HALF + (j + 0.5) * CELL];
/** A map of where a man can walk among the ruins. survey() draws it again after something has moved. */
function createPaths(world) {
  const shut = new Uint8Array(N * N);
  const survey = (cx = SITE.x, cz = SITE.z, r = HALF * 1.5) => { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const [x, z] = middle(i, j); if (Math.abs(x - cx) > r || Math.abs(z - cz) > r) continue; const [u, v] = world.push(x, z, 0.44, world.ground(x, z)); shut[i + j * N] = Math.hypot(u - x, v - z) > 1e-6 ? 1 : 0; } };
  const open = (i, j) => i >= 0 && j >= 0 && i < N && j < N && !shut[i + j * N];
  const direct = (x0, z0, x1, z1) => { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (CELL * 0.5)); for (let k = 1; k <= n; k++) { const [i, j] = index(lerp(x0, x1, k / n), lerp(z0, z1, k / n)); if (i >= 0 && j >= 0 && i < N && j < N && shut[i + j * N]) return false; } return true; };
  const AROUND = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  /** A map of walking distances to one place, drawn up the first time something is in the way. */
  function mapTo(gx, gz, most) {
    const cost = new Float64Array(N * N).fill(Infinity), heap = [];
    const push = (c, k) => { let i = heap.push([c, k]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= c) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let m = 2 * i + 1; if (m >= heap.length) break; if (m + 1 < heap.length && heap[m + 1][0] < heap[m][0]) m++; if (heap[m][0] >= heap[i][0]) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    // A goal outside the mapped square is reached from the nearest point on its edge
    let [i0, j0] = index(gx, gz).map((v) => clamp(v, 0, N - 1)), best = Infinity;
    if (!open(i0, j0)) { const [si, sj] = [i0, j0]; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) if (open(si + a, sj + b) && a * a + b * b < best) { best = a * a + b * b; i0 = si + a; j0 = sj + b; } }
    cost[i0 + j0 * N] = 0; push(0, i0 + j0 * N);
    while (heap.length) {
      const [c, k] = pop(); if (c > most) break; if (c > cost[k]) continue; const i = k % N, j = (k / N) | 0;
      for (const [a, b, w] of AROUND) { const u = i + a, v = j + b; if (!open(u, v) || (a && b && (!open(i + a, j) || !open(i, j + b)))) continue; const m = u + v * N; if (c + w < cost[m]) { cost[m] = c + w; push(c + w, m); } }
    }
    return cost;
  }
  /** next(x, z) gives the point to head for on the way to a place; far(x, z) about how many metres it is on foot. most: how far from the place it needs to know about. */
  function wayTo(gx, gz, most = Infinity) {
    let cost = null;
    return {
      far(x, z) { const d = Math.hypot(x - gx, z - gz); if (direct(x, z, gx, gz)) return d; const [i, j] = index(x, z); return i < 0 || j < 0 || i >= N || j >= N ? d : Math.max(d, (cost ??= mapTo(gx, gz, most / CELL))[i + j * N] * CELL); },
      next(x, z) {
        if (direct(x, z, gx, gz)) return [gx, gz];
        cost ??= mapTo(gx, gz, most / CELL);
        let [i, j] = index(x, z); if (i < 0 || j < 0 || i >= N || j >= N) return [gx, gz];
        let to = null;
        for (let n = 0; n < 7; n++) {
          let low = cost[i + j * N], u = i, v = j; for (const [a, b] of AROUND) if (open(i + a, j + b) && cost[i + a + (j + b) * N] < low) { low = cost[i + a + (j + b) * N]; u = i + a; v = j + b; }
          if (u === i && v === j) break; i = u; j = v; const p = middle(i, j); if (!to || direct(x, z, ...p)) to = p; else break;
        }
        return to ?? [gx, gz];
      },
    };
  }
  return { survey, wayTo, direct };
}

// ── Stonework ─────────────────────────────────────────────────────────────
/** One dressed stone, 1 m long: a box with worn edges and an uneven face. */
function stone(seed, h = COURSE, d = THICK) {
  const b = 0.028, cols = (H, n) => [-H, -H + b, ...Array.from({ length: n }, (_, i) => lerp(-H + b, H - b, (i + 1) / (n + 1))), H - b, H];
  const X = cols(0.5, 2), Y = cols(h / 2, 0), Z = cols(d / 2, 1), g = new THREE.BoxGeometry(1, h, d, X.length - 1, Y.length - 1, Z.length - 1), p = g.attributes.position;
  const snap = (v, H, list) => list[Math.round(((v + H) / (2 * H)) * (list.length - 1))];
  for (let i = 0; i < p.count; i++) p.setXYZ(i, snap(p.getX(i), 0.5, X), snap(p.getY(i), h / 2, Y), snap(p.getZ(i), d / 2, Z));
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); const m = mergeVertices(g, 1e-4), q = m.attributes.position;
  for (let i = 0; i < q.count; i++) {
    const v = [q.getX(i), q.getY(i), q.getZ(i)], H = [0.5, h / 2, d / 2], edges = v.filter((c, k) => H[k] - Math.abs(c) < 1e-3).length, pull = edges > 1 ? 0.017 * (edges - 1) : 0;
    q.setXYZ(i, ...v.map((c, k) => c - (H[k] - Math.abs(c) < 1e-3 ? Math.sign(c) * pull : 0) + (noise3(v[0] * 4 + seed * 9.1, v[1] * 5 + k * 13, v[2] * 4) - 0.5) * 0.045));
  }
  m.computeVertexNormals(); return m;
}
/** The same faces with corners of their own: those `broken` picks flat and fresh, the rest as they were. */
function cracked(m, broken) {
  const p = m.attributes.position, n = m.attributes.normal, idx = m.index, N = idx.count, P = new Float32Array(N * 3), Q = new Float32Array(N * 3), F = new Float32Array(N * 2), a = V(), b = V(), c = V();
  for (let t = 0; t < N; t += 3) {
    const v = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)], raw = v.every(broken); a.fromBufferAttribute(p, v[0]); b.fromBufferAttribute(p, v[1]).sub(a); c.fromBufferAttribute(p, v[2]).sub(a); b.cross(c).normalize();
    v.forEach((i, j) => { const o = (t + j) * 3; P[o] = p.getX(i); P[o + 1] = p.getY(i); P[o + 2] = p.getZ(i); Q[o] = raw ? b.x : n.getX(i); Q[o + 1] = raw ? b.y : n.getY(i); Q[o + 2] = raw ? b.z : n.getZ(i); F[(t + j) * 2] = raw ? 0.8 : 0; });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); g.setAttribute('aFresh', new THREE.BufferAttribute(F, 2)); g.setIndex(Array.from({ length: N }, (_, i) => i)); return g;
}
/** A piece of a dressed stone, 1 m long like a whole one: snapped off rough at one end, or at both, or with an upper corner gone as well. */
function shard(seed, { both = false, corner = false } = {}, h = COURSE, d = THICK) {
  const b = 0.028, X = [-0.5, both ? -0.3 : -0.5 + b, -0.08, 0.12, 0.5], Y = [-h / 2, -h / 2 + b, -0.03, 0.06, h / 2 - b, h / 2], Z = [-d / 2, -d / 2 + b, -0.12, 0.02, 0.15, d / 2 - b, d / 2], g = new THREE.BoxGeometry(1, h, d, X.length - 1, Y.length - 1, Z.length - 1), p = g.attributes.position;
  const snap = (v, H, list) => list[Math.round(((v + H) / (2 * H)) * (list.length - 1))]; for (let i = 0; i < p.count; i++) p.setXYZ(i, snap(p.getX(i), 0.5, X), snap(p.getY(i), h / 2, Y), snap(p.getZ(i), d / 2, Z));
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); const m = mergeVertices(g, 1e-4), q = m.attributes.position, r = rng(seed * 71), lean = [(r() - 0.5) * 1.1, (r() - 0.5) * 1.1, (r() - 0.5) * 1.1, (r() - 0.5) * 1.1], raw = new Set(), cut = new Set();
  for (let i = 0; i < q.count; i++) {
    const x = q.getX(i), y = q.getY(i), z = q.getZ(i), end = x > 0.49 ? 1 : both && x < -0.49 ? -1 : 0, edges = [[y, h / 2], [z, d / 2], ...(end ? [] : [[x, 0.5]])].filter(([v, H]) => H - Math.abs(v) < 1e-3).length, pull = edges > 1 ? 0.017 * (edges - 1) : 0; let [u, v, w] = [x, y, z].map((c, k) => c + (noise3(x * 4 + seed * 9.1, y * 5 + k * 13, z * 4) - 0.5) * 0.045);
    if (!end && Math.abs(x) > 0.49) u -= Math.sign(x) * pull; if (h / 2 - Math.abs(y) < 1e-3) v -= Math.sign(y) * pull; if (d / 2 - Math.abs(z) < 1e-3) w -= Math.sign(z) * pull;
    if (end) { raw.add(i); const k = end > 0 ? 0 : 2; u -= end * 0.42 * clamp(0.42 + (lean[k] * y) / h + (lean[k + 1] * z) / d + (noise3(y * 11 + seed * 3, z * 11, seed + end) - 0.5) * (corner ? 0.4 : 0.85)); }
    if (corner && x > 0 && y > 0.05) { cut.add(i); const k = smooth(-0.1, 0.5, x); v -= h * k * clamp(0.42 + (lean[2] * z) / d + (noise3(x * 7, z * 9, seed * 5) - 0.5) * 0.3, 0.12, 0.5) * (y / (h / 2)); }
    q.setXYZ(i, u, v, w);
  }
  m.computeVertexNormals(); return cracked(m, (i) => raw.has(i) || cut.has(i));
}
/** A lump out of the middle of one: flat faces all round, 1 m to either side each way. */
function chunk(seed) {
  const g = pieceGeometry(seed, 4), f = g.attributes.aFresh; g.computeBoundingBox(); const b = g.boundingBox, c = b.getCenter(V()), h = b.getSize(V()).multiplyScalar(0.5); g.translate(-c.x, -c.y, -c.z).scale(1 / h.x, 1 / h.y, 1 / h.z); g.computeVertexNormals(); return cracked(g, (i) => f.getX(i) > 0.5);
}
/** A column drum, 1 m across and COURSE * 1.6 tall. */
function drum(seed) {
  const g = mergeVertices((() => { const c = new THREE.CylinderGeometry(0.5, 0.5, COURSE * 1.6, 20, 3); c.deleteAttribute('uv'); c.deleteAttribute('normal'); return c; })(), 1e-4), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), rim = Math.abs(y) > COURSE * 0.79 ? 0.955 : 1, k = rim * (1 + (noise3(x * 4 + seed * 7, y * 4, z * 4) - 0.5) * 0.08); p.setXYZ(i, x * k, y, z * k); }
  g.computeVertexNormals(); return g;
}
/** Half of one, split down the middle. */
function halfDrum(seed) {
  const g = drum(seed), p = g.attributes.position, raw = new Set(); for (let i = 0; i < p.count; i++) if (p.getZ(i) < 0.02) { raw.add(i); p.setZ(i, (noise3(p.getX(i) * 5 + seed, p.getY(i) * 5, 3) - 0.5) * 0.16); }
  g.translate(0, 0, -0.22); g.computeVertexNormals(); return cracked(g, (i) => raw.has(i));
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ROUND_ABOUT = new THREE.Quaternion(0, 1, 0, 0), SIZE = [COURSE / 2, THICK / 2], INSET = 0.96; // INSET: their worn edges let them lie a little closer than their size
/** Where a drum of a column touches the ground, so that it can roll. */
const ROUND = [-1, 1].flatMap((y) => Array.from({ length: 12 }, (_, i) => [Math.sin((i / 12) * Math.PI * 2) * 0.97, y * 0.97, Math.cos((i / 12) * Math.PI * 2) * 0.97]));
/** The box a turned stone fills, as a solid lined up with its own length. */
function solidOf(p, q, half, extra) {
  const m = new THREE.Matrix4().makeRotationFromQuaternion(q).elements, flat = Math.hypot(m[0], m[2]) > 0.5, yaw = flat ? Math.atan2(-m[2], m[0]) : Math.atan2(m[8], m[10]), c = Math.cos(yaw), s = Math.sin(yaw);
  const on = (x, y, z) => Math.abs(x * m[0] + y * m[1] + z * m[2]) * half.x + Math.abs(x * m[4] + y * m[5] + z * m[6]) * half.y + Math.abs(x * m[8] + y * m[9] + z * m[10]) * half.z, hy = on(0, 1, 0);
  return block(p.x, p.z, yaw, on(c, 0, -s), on(s, 0, c), p.y - hy, p.y + hy, extra);
}

/**
 * groundAt: the bare ground. world: gets a solid for every stone. debris: carries the ones that come loose. material: for the stone. rock(seed): a small boulder shape, for rubble.
 * Set `fx` to { dust(p, size), chips(p, v, n, kind), gone(stone), knock, crumble, crack, fall } to show and sound what breaking them does (combat.js).
 */
export function buildRuins({ groundAt, world, debris, material, rock }) {
  const object = new THREE.Group(), base = groundAt(SITE.x, SITE.z); object.name = 'ruins';
  const kinds = [...[1, 2, 3, 4, 5].map((s) => plain(stone(s))), plain(drum(1)), plain(drum(2)), ...[5, 6, 9].map((s) => plain(rock(s))), shard(1), shard(2), shard(3), shard(4, { both: true }), shard(5, { corner: true }), shard(6, { corner: true }), halfDrum(3), chunk(51), chunk(52), chunk(53)], list = layout(), sum = (f) => kinds.reduce((n, g, i) => n + f(g, list.filter((s) => s.kind === i).length), 0);
  const mesh = new THREE.BatchedMesh(list.length + PIECES, sum((g) => g.attributes.position.count), sum((g) => g.index.count), material), room = list.length, ids = kinds.map((g) => mesh.addGeometry(g)), m4 = new THREE.Matrix4(), tint = new THREE.Color(), shade = rng(9);
  list.forEach((s, i) => {
    const [x, z] = fromCamp(s.x, s.z); s.i = i; s.id = mesh.addInstance(ids[s.kind]); s.size = V(...s.scale);
    s.p0 = V(x, base + s.y, z); s.q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(s.tip[0], SITE.yaw + s.yaw, s.tip[1], 'YXZ')); s.p = s.p0.clone(); s.q = s.q0.clone();
    s.half = s.kind < 5 ? V(s.scale[0] / 2, SIZE[0] * s.scale[1], SIZE[1] * s.scale[2]) : s.kind < 7 ? V(0.5 * s.scale[0], COURSE * 0.8, 0.5 * s.scale[2]) : V(s.scale[0] * 0.8, s.scale[1] * 0.62, s.scale[2] * 0.8);
    s.tough = clamp(s.half.x * s.half.y * s.half.z * 8 * 900, 40, 170) * (s.crown ? 0.55 : 1);
    mesh.setMatrixAt(s.id, m4.compose(s.p, s.q, s.size)); const k = 0.86 + shade() * 0.3, warm = (shade() - 0.5) * 0.1; mesh.setColorAt(s.id, tint.setRGB(k * (1 + warm), k, k * (1 - warm))); s.tint = tint.clone();
    s.weak = (0.75 + shade() * 0.75) * (s.kind > 4 ? 1.25 : lerp(1.3, 0.85, clamp(s.half.x * 2)));
  });
  // What stones break into. Each is a stone like the others, but only as long as it is wanted
  const spare = [], bits = Array.from({ length: PIECES }, (_, i) => { const id = mesh.addInstance(ids[10]); mesh.setVisibleAt(id, false); const b = { bit: true, part: 'bit', i: room + i, id, kind: 10, size: V(1, 1, 1), half: V(), weak: 1, p: V(), q: new THREE.Quaternion(), p0: V(0, -1e3, 0), q0: new THREE.Quaternion(), on: null, fallen: true, moving: false, solid: null, used: false, worn: 0, tough: 60, scale: [1, 1, 1] }; spare.push(b); return b; });
  mesh.castShadow = mesh.receiveShadow = true; mesh.renderOrder = 1; mesh.frustumCulled = false; mesh.sortObjects = false; mesh.userData.triangles = sum((g, l) => (g.index.count / 3) * l); mesh.name = 'stones'; object.add(mesh);
  const draw = (s) => mesh.setMatrixAt(s.id, m4.compose(s.p, s.q, s.size));

  /** Solid where it lies. One that has come down is so in its true shape, however it leans, and is let go again if it is struck or what it lies on goes. */
  function settle(s) {
    if (s.solid) world.remove(s.solid); s.solid = null; if (s.part === 'litter' && s.scale[0] < 0.17) return; const up = at.set(0, 1, 0).applyQuaternion(q.copy(s.q).invert()), square = (s.kind < 5 || (s.bit && s.kind > 9 && s.kind < 17)) && Math.max(Math.abs(up.x), Math.abs(up.y), Math.abs(up.z)) > 0.995;
    s.solid = world.add(s.part === 'drum' && s.p.equals(s.p0) ? post(s.p.x, s.p.z, s.half.x, s.p.y - s.half.y, s.p.y + s.half.y, { stone: s }) : !s.fallen || square ? solidOf(s.p, s.q, s.half, { stone: s }) : Object.assign(rockSolid(kinds[s.kind], m4.compose(s.p, s.q, s.size), 14), { stone: s }));
    if (s.bit || s.fallen || s.part === 'loose' || s.part === 'litter') { s.solid.form = { p: s.p, q: s.q, half: s.half.clone().multiplyScalar(INSET) }; s.solid.wake = () => rouse(s); }
    if (s.bit && s.half.y <= LUMP) s.solid.soft = true; // nothing jams on one, or trips over it
  }
  const at = V(), q = new THREE.Quaternion();
  list.forEach(settle);
  // What each stone rests on: five places along its underside. Those of the arch lean on each other instead
  const ACROSS = [-0.42, -0.21, 0, 0.21, 0.42], arch = list.filter((s) => s.part === 'arch');
  for (const s of list) {
    s.on = null; if (s.part === 'loose' || s.part === 'litter') continue;
    if (s.part === 'arch') { const i = arch.indexOf(s); s.lean = [arch[i - 1], arch[i + 1]]; continue; }
    s.on = ACROSS.map((k) => { at.set(k * s.half.x * 2, 0, 0).applyQuaternion(s.q).add(s.p); const y = at.y - s.half.y - 0.07; if (y < groundAt(at.x, at.z)) return true; for (const o of world.around(at.x, at.z, 0)) if (o.stone && o.stone !== s && y < o.top + 0.03 && y > o.low) { const dx = at.x - o.x, dz = at.z - o.z; if (o.kind === 'post' ? Math.hypot(dx, dz) < o.r : Math.abs(o.c * dx - o.s * dz) < o.hx + 0.02 && Math.abs(o.s * dx + o.c * dz) < o.hz + 0.02) return o.stone; } return null; });
    s.always = !holds(s); // odd ones out, wedged in some way this doesn't see
  }
  const pier = [-1, 1].map((side) => list.filter((s) => s.part === 'wall' && Math.abs(s.x - side * (GATE.r + 0.22)) < 0.02 && Math.abs(s.z - 6) < 0.02).sort((p, q) => q.y - p.y)[0]);
  if (arch.length) { arch[0].lean[0] = pier[0]; arch.at(-1).lean[1] = pier[1]; }
  /** Does it still have something under both ends, or under its middle? */
  function holds(s) {
    if (s.lean) return s.lean.every((o) => o && !o.fallen);
    let first = 9, last = -1; s.on.forEach((o, i) => { if (o === true || (o && !o.fallen)) { first = Math.min(first, i); last = Math.max(last, i); } });
    return first <= 2 && last >= 2;
  }

  const paths = createPaths(world); paths.survey();
  const changed = []; let due = 0, version = 0, broken = false;
  const api = {
    object, base, stones: list, bits, wayTo: paths.wayTo, direct: paths.direct, fx: null,
    /** Something else in the way has come or gone: at a place, or all over. */
    stir: (p) => stir(p), survey() { paths.survey(); version++; },
    /** Goes up every time the ruins change shape. */
    get version() { return version; },
    update(dt, t) {
      time.value = t;
      if (changed.length && (due -= dt) < 0) { const p = changed.shift(); paths.survey(p.x, p.z, 5); if (!changed.length) version++; } // one place at a time, or everything would stop for a moment
    },
    /** A bullet: wears a stone down until it is knocked out of the wall. */
    chip(s, p, dir, damage) {
      s.worn = (s.worn ?? 0) + damage; if (s.worn < s.tough) return false;
      s.worn = 0; loosen(s, dir.clone().multiplyScalar(1.1 + Math.random() * 0.9), p); topple(); return true;
    },
    /** An explosion at p: the nearest stones burst, those around them crack or are thrown out whole, and whatever stood on them follows. */
    blast(p, reach = 1.5) {
      const near = [...list, ...bits].filter((s) => s.solid && !s.moving && s.p.distanceTo(p) < reach + 1).map((s) => { const q = at.copy(p).sub(s.p).applyQuaternion(s.q.clone().invert()), d = Math.hypot(...['x', 'y', 'z'].map((k) => Math.max(0, Math.abs(q[k]) - s.half[k]))); return [d, s]; }).filter(([d]) => d < reach).sort((a, b) => a[0] - b[0]);
      let burst = 0;
      for (const [d, s] of near) {
        const away = s.p.clone().sub(p), k = 1 - d / reach; away.y += 0.25; away.normalize();
        const thrown = () => away.clone().multiplyScalar(2 + 4.5 * k).add(V((Math.random() - 0.5) * 1.5, 0.6 + Math.random() * 1.4, (Math.random() - 0.5) * 1.5));
        if (d < 0.55 && burst < 9) { burst++; if (s.bit || s.half.x < 0.17 || spare.length < 6) crumble(s, away.multiplyScalar(3.5)); else split(s, thrown(), V(), 1.7 + k * 0.5); continue; }
        if (s.p0.y - base < 0 && s.p.equals(s.p0)) continue; // footings stay put
        if (!s.bit && s.kind < 7 && d < 1.1 && spare.length > 20 && Math.random() < k * 0.9) { split(s, thrown(), V(), 1); continue; }
        if (Math.random() < k * 2.2) loosen(s, away.multiplyScalar(2 + 5.5 * k).add(V((Math.random() - 0.5) * 1.5, 0.6 + Math.random() * 1.6, (Math.random() - 0.5) * 1.5)), null);
        else s.worn = (s.worn ?? 0) + s.tough * k;
      }
      if (burst) api.fx?.crumble(p, 1); if (near.length) topple();
    },
    /** Puts every stone back. */
    reset() {
      if (!broken) return; broken = false; for (const b of bits) if (b.used) free(b);
      for (const s of list) if (s.fallen || s.moving || s.worn || !s.p.equals(s.p0)) { s.fallen = s.moving = false; s.worn = 0; s.p.copy(s.p0); s.q.copy(s.q0); mesh.setVisibleAt(s.id, true); draw(s); settle(s); }
      mast.position.copy(foot); mast.quaternion.identity(); mastUp = true; slack.value = 1; paths.survey(); version++;
    },
  };
  const stir = (p) => { due = 0.3; if (!changed.some((q) => q.distanceTo(p) < 2.5)) changed.push(p.clone()); }, touched = (p) => { broken = true; stir(p); };
  /** Takes a stone away altogether. */
  function vanish(s) { if (s.solid) world.remove(s.solid); s.solid = null; s.moving = false; mesh.setVisibleAt(s.id, false); touched(s.p); api.fx?.gone(s); if (s.bit) free(s); else s.fallen = true; }
  function free(b) { if (b.solid) world.remove(b.solid); b.solid = null; b.used = b.moving = false; b.worn = 0; mesh.setVisibleAt(b.id, false); spare.push(b); }
  /** Nothing left of it but chips and dust. */
  function crumble(s, v) { vanish(s); api.fx?.chips(s.p, v, 6, 'stone'); api.fx?.dust(s.p, 0.6 + s.half.length()); }
  /** A piece of s: which shape, how large, where from its middle, and turned how, if at all. */
  function piece(s, kind, size, half, off, turned, v, w) {
    const b = spare.pop(); if (!b) return false; b.used = b.fallen = true; b.kind = kind; b.size.copy(size); b.half.copy(half); b.p.copy(off).applyQuaternion(s.q).add(s.p); b.q.copy(s.q); if (turned) b.q.multiply(turned); b.moving = true; b.weak = 0.8 + Math.random() * 0.7;
    mesh.setGeometryIdAt(b.id, ids[kind]); mesh.setColorAt(b.id, (b.tint = s.tint)); draw(b); mesh.setVisibleAt(b.id, true); if (!tumble(b, v, w, 0, true)) { free(b); return false; } return true;
  }
  /**
   * Breaks a stone where it is, across its length, as they do. v, w: how it was moving. force: 1 for a hard fall, more beside an explosion.
   * The pieces go on as it was going, a little apart from each other; where it gave way there are lumps, and some of it goes to chips and dust.
   */
  function split(stone, v, w, force) {
    const s = { p: stone.p.clone(), q: stone.q.clone(), half: stone.half.clone(), size: stone.size.clone(), kind: stone.kind, tint: stone.tint }, again = stone.bit; vanish(stone);
    const long = s.half.x * 2, few = debris.crowded || spare.length < 40, rnd = (a) => (Math.random() * 2 - 1) * a, along = V(1, 0, 0).applyQuaternion(s.q), n = s.kind === 5 || s.kind === 6 ? 2 : again ? 0 : long < 0.36 || few ? 1 : long > 0.85 && Math.random() < 0.6 ? 3 : 2, off = V(), size = V(), half = V();
    const go = (out) => at.copy(off).applyQuaternion(s.q).cross(w).multiplyScalar(-1).add(v).addScaledVector(out, (0.35 + Math.random() * 0.7) * force).add(V(rnd(0.35), Math.random() * 0.5, rnd(0.35)).multiplyScalar(force)), spin = () => V(rnd(1), rnd(1), rnd(1)).multiplyScalar(1.6 * force).add(w);
    /** A lump about r thick to either side, somewhere between x0 and x1 along it. */
    const lump = (r, x0, x1) => { r = Math.min(r, s.half.y * 0.95); half.set(r * (1 + Math.random() * 0.5), r, r * (0.95 + Math.random() * 0.35)); off.set(lerp(x0, x1, Math.random()), rnd(1) * (s.half.y - r), rnd(0.9) * Math.max(0, s.half.z - half.z)); size.copy(half).divideScalar(0.84); q.setFromEuler(new THREE.Euler(rnd(1), rnd(3), rnd(1))); piece(s, 17 + Math.floor(Math.random() * 3), size, half, off, q, go(V(rnd(1), 0.4, rnd(1)).normalize()), spin()); };
    if (n === 2 && s.kind > 4) { along.set(0, 0, 1).applyQuaternion(s.q); for (const e of [1, -1]) { off.set(0, 0, e * 0.24 * s.size.z); piece(s, 16, s.size, half.set(s.half.x * 0.96, s.half.y, s.half.z * 0.48), off, e < 0 && ROUND_ABOUT, go(along.clone().multiplyScalar(e)), spin()); } }
    else if (n) {
      const cuts = [0]; if (n === 1) cuts.push(0.55 + Math.random() * 0.22); else for (let i = 1; i < n; i++) cuts.push(i / n + rnd(0.13)); if (n > 1) cuts.push(1); const end = Math.random() < 0.5 ? 1 : -1; let crushed = 0;
      for (let i = 0; i + 1 < cuts.length; i++) {
        const l = (cuts[i + 1] - cuts[i]) * long, mid = ((cuts[i] + cuts[i + 1]) / 2 - 0.5) * long * (n === 1 ? end : 1), middle = i > 0 && i + 2 < cuts.length;
        // Some of it is crushed outright, the more of it the harder the blow
        if (n > 1 && !few && !crushed && Math.random() < 0.3 * force) { crushed++; for (const k of [-1, 1]) lump(0.1 + Math.random() * 0.055, mid + k * l * 0.12, mid + k * l * 0.34); continue; }
        const kind = middle ? 13 : Math.random() < 0.45 ? 14 + (Math.random() < 0.5 ? 1 : 0) : 10 + Math.floor(Math.random() * 3), thin = middle ? 1 : 0.9 + Math.random() * 0.1;
        off.set(mid, 0, 0); size.set(l, s.size.y * thin, s.size.z); half.set(l * (middle ? 0.41 : 0.45), s.half.y * thin * (kind > 13 ? 0.93 : 1), s.half.z); piece(s, kind, size, half, off, (n === 1 ? end > 0 : i > 0 && !middle) && ROUND_ABOUT, go(along.clone().multiplyScalar(Math.sign(mid) || 1)), spin());
      }
      if (n === 1 && !few) lump(0.08 + Math.random() * 0.05, -end * long * 0.2, -end * long * 0.4);
    } else for (const k of [-1, 1]) lump(0.1 + Math.random() * 0.05, k * long * 0.1, k * long * 0.36);
    for (let i = few || spare.length < 110 ? 2 : Math.random() < 0.5 ? 1 : 0; i < 2; i++) lump(0.035 + Math.random() * 0.05, -0.3 * long, 0.3 * long);
    api.fx?.chips(s.p, v.clone().multiplyScalar(0.3).add(V(0, 0.8 * force, 0)), Math.round(4 + 4 * force), 'stone'); api.fx?.dust(s.p, 0.6 + 0.5 * force * Math.min(1, long));
  }
  /** Sets it falling: v, w. Returns what debris.js knows it by, or null if too much is coming down already. */
  function tumble(s, v, w, wait = 0, fresh = false) {
    let lay = fresh ? null : s.p.clone(), faced = s.q.clone(); // where it lay, until it has really left it
    return debris.add({
      p: s.p, q: s.q, half: s.half.clone().multiplyScalar(INSET), solid: !s.bit || s.half.y > LUMP, ...(s.kind === 5 || s.kind === 6 ? { points: ROUND, size: s.half } : null), v, w, wait,
      move(p, q) { s.p.copy(p); s.q.copy(q); draw(s); if (lay && (lay.distanceTo(p) > 0.015 || Math.abs(faced.dot(q)) < 0.9998)) { touched(lay); api.fx?.gone(s); lay = null; } },
      land(speed, p, soft, b) {
        const big = clamp(s.half.x * s.half.y * s.half.z * 60, 0.05, 1);
        if ((s.bit ? s.kind > 9 && s.kind < 16 && s.half.x > 0.13 : s.kind < 7) && speed > (soft ? 5.2 : 3.7) * s.weak * (s.bit ? 1.25 : 1) && spare.length > 12 && (!debris.crowded || Math.random() < 0.35)) { debris.remove(b); split(s, b.v, b.w, clamp(speed / 7, 0.6, 1.3)); api.fx?.crumble(s.p, clamp(speed / 9, 0.3, 1) * (0.5 + 0.5 * big)); return; }
        api.fx?.knock(p, clamp(speed / 7) * (0.35 + 0.65 * big), soft, big); if (speed > 3) api.fx?.dust(p, clamp((speed / 9) * (0.4 + 0.6 * big), 0.2, 0.8)); if (speed > 4.5) api.fx?.chips(p, V(0, 1, 0), 2, 'stone');
      },
      rest() { s.moving = false; settle(s); if (!lay) touched(s.p); return s.solid; },
    }) || null;
  }
  const lift = (s) => { world.remove(s.solid); s.solid = null; s.fallen = s.moving = true; };
  /** Takes a stone out of the wall and lets it tumble. from: where it was struck, if it was. */
  function loosen(s, v, from, wait = 0) {
    if (s.moving || !s.solid) return; lift(s);
    if (from) { api.fx?.chips(from, v.clone().multiplyScalar(-0.8), 3); api.fx?.dust(from, 0.6); api.fx?.crack(from, 0.1); }
    if (!tumble(s, v, V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(wait ? 0.5 : 4), wait)) { vanish(s); api.fx?.dust(s.p, 0.8); }
  }
  /** One that lay still has been struck, or has lost what it lay on. */
  function rouse(s) { if (s.moving || !s.solid || debris.full) return null; lift(s); return tumble(s, V(), V()); }
  /** Anything left with nothing under it comes down, from the hole upward. */
  function topple() {
    let n = 0; const mid = V(); for (let round = 0; round < 24; round++) {
      const next = list.filter((s) => !s.fallen && !s.always && (s.on || s.lean) && !holds(s)); if (!next.length) break;
      for (const s of next) { n++; mid.add(s.p); } for (const s of next) loosen(s, V((Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.3), null, 0.02 + round * 0.03 + Math.random() * 0.06);
    }
    if (n > 7) api.fx?.fall(mid.divideScalar(n), n);
    if (mastUp && holder.fallen) {
      mastUp = false; slack.value = 0.15;
      debris.add({ p: mast.position.clone(), q: mast.quaternion.clone(), half: V(0.05, 2.1, 0.05), solid: true, v: V(0.6, 0, 0.4), w: V(0.5, 0, -0.6), wait: 0.15, move: (p, q) => { mast.position.copy(p); mast.quaternion.copy(q); } });
    }
  }

  // The raiders' colors on the tower
  const time = { value: 0 }, slack = { value: 1 }, [px, pz] = fromCamp(-7.2, -5.7), flag = new THREE.PlaneGeometry(1.7, 1.05, 24, 10).translate(0.85, 0, 0), cloth = new THREE.MeshStandardMaterial({ color: 0x6b211a, roughness: 0.95, side: THREE.DoubleSide });
  cloth.customProgramCacheKey = () => 'flag';
  cloth.onBeforeCompile = (s) => { s.uniforms.uTime = time; s.uniforms.uSlack = slack; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uSlack;').replace('#include <beginnormal_vertex>', 'float fw = position.x / 1.7; vec3 objectNormal = normalize(vec3(-(cos(position.x * 5.2 - uTime * 5.) * .68 + cos(position.x * 2.3 + position.y * 2. - uTime * 3.1) * .23) * fw * uSlack, 0., 1.));').replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.z += (sin(position.x * 5.2 - uTime * 5.) * .13 + sin(position.x * 2.3 + position.y * 2. - uTime * 3.1) * .1) * fw * uSlack; transformed.y -= fw * fw * (.22 + .5 * (1. - uSlack));'); };
  const mast = new THREE.Group(), foot = V(px, base + 6.6, pz), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 4.2, 8), new THREE.MeshStandardMaterial({ color: 0x3a3128, roughness: 0.9 })), banner = new THREE.Mesh(flag, cloth);
  banner.position.set(0, 1.45, 0); banner.rotation.y = -0.4; banner.castShadow = pole.castShadow = true; mast.add(pole, banner); mast.position.copy(foot); object.add(mast);
  let mastUp = true; const holder = list.filter((s) => s.part === 'wall' && Math.hypot(s.p.x - px, s.p.z - pz) < 0.8).sort((a, b) => b.p.y - a.p.y)[0];
  return api;
}
