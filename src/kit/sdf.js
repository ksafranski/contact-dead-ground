// Sculpting kit. Shapes are signed-distance functions (x,y,z) => metres (negative inside)
// that you blend, cut and offset, then turn into a mesh with sculpt().
import * as THREE from 'three';
import { clamp, smooth } from './noise.js';

const { abs, sqrt, min, max } = Math;

// ── Shapes ────────────────────────────────────────────────────────────────
export const ellipsoid = (cx, cy, cz, rx, ry, rz) => (x, y, z) => {
  x = (x - cx) / rx; y = (y - cy) / ry; z = (z - cz) / rz;
  const k0 = sqrt(x * x + y * y + z * z);
  if (k0 < 1e-4) return -min(rx, ry, rz);
  const a = x / rx, b = y / ry, c = z / rz;
  return (k0 * (k0 - 1)) / sqrt(a * a + b * b + c * c);
};
export const sphere = (cx, cy, cz, r) => (x, y, z) =>
  sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) - r;
/** Rounded box; hx/hy/hz are the full half extents including the rounding r. */
export const rbox = (cx, cy, cz, hx, hy, hz, r = 0.005) => (x, y, z) => {
  const a = abs(x - cx) - hx + r, b = abs(y - cy) - hy + r, c = abs(z - cz) - hz + r;
  const p = max(a, 0), q = max(b, 0), s = max(c, 0);
  return sqrt(p * p + q * q + s * s) + min(max(a, b, c), 0) - r;
};
export const capsule = (ax, ay, az, bx, by, bz, ra, rb = ra) => {
  const dx = bx - ax, dy = by - ay, dz = bz - az, l2 = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => {
    x -= ax; y -= ay; z -= az;
    const t = clamp((x * dx + y * dy + z * dz) / l2);
    x -= dx * t; y -= dy * t; z -= dz * t;
    return sqrt(x * x + y * y + z * z) - (ra + (rb - ra) * t);
  };
};
export const cyl = (ax, ay, az, bx, by, bz, r, round = 0.004) => {
  let dx = bx - ax, dy = by - ay, dz = bz - az;
  const L = sqrt(dx * dx + dy * dy + dz * dz); dx /= L; dy /= L; dz /= L;
  return (x, y, z) => {
    x -= ax; y -= ay; z -= az;
    const t = x * dx + y * dy + z * dz;
    const u = sqrt(max(x * x + y * y + z * z - t * t, 0)) - r + round;
    const v = abs(t - L / 2) - L / 2 + round;
    const p = max(u, 0), q = max(v, 0);
    return sqrt(p * p + q * q) + min(max(u, v), 0) - round;
  };
};
/** Polygon extruded along an axis. 'z' takes [x,y] points, 'x' takes [z,y], 'y' takes [x,z]. */
export const poly = (axis, pts, lo, hi) => {
  const n = pts.length;
  const d2 = (px, py) => {
    let d = 1e9, s = 1;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [ix, iy] = pts[i], [jx, jy] = pts[j];
      const ex = jx - ix, ey = jy - iy, wx = px - ix, wy = py - iy;
      const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey));
      const bx = wx - ex * t, by = wy - ey * t;
      d = min(d, bx * bx + by * by);
      const c1 = py >= iy, c2 = py < jy, c3 = ex * wy > ey * wx;
      if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
    }
    return s * sqrt(d);
  };
  const slab = (w) => max(lo - w, w - hi);
  if (axis === 'z') return (x, y, z) => max(d2(x, y), slab(z));
  if (axis === 'x') return (x, y, z) => max(d2(z, y), slab(x));
  return (x, y, z) => max(d2(x, z), slab(y));
};
/** Half space: keeps the side where dot(p, n) < d. */
export const half = (nx, ny, nz, d) => {
  const l = sqrt(nx * nx + ny * ny + nz * nz);
  return (x, y, z) => (x * nx + y * ny + z * nz - d) / l;
};
export const slabY = (c, h) => (x, y) => abs(y - c) - h;

// ── Operations ────────────────────────────────────────────────────────────
export const union = (...f) => (x, y, z) => {
  let d = f[0](x, y, z);
  for (let i = 1; i < f.length; i++) d = min(d, f[i](x, y, z));
  return d;
};
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
/** Union with a soft blend of width k. */
export const blend = (k, ...f) => (x, y, z) => {
  let d = f[0](x, y, z);
  for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k);
  return d;
};
export const cut = (a, b, k = 0.004) => (x, y, z) => -smin(-a(x, y, z), b(x, y, z), k);
export const inter = (k, ...f) => (x, y, z) => {
  let d = -f[0](x, y, z);
  for (let i = 1; i < f.length; i++) d = smin(d, -f[i](x, y, z), k);
  return -d;
};
export const grow = (f, o) => (x, y, z) => f(x, y, z) - o;
/** Armour plate: the surface of `form` pushed out by `t`, kept only inside `region`. */
export const plate = (form, t, region, k = 0.007) => inter(k, grow(form, t), region);
/** Panel line: removes `cutter` down to `depth` below the surface. */
export const groove = (f, cutter, depth) => (x, y, z) => {
  const d = f(x, y, z);
  return max(d, -max(cutter(x, y, z), -(d + depth)));
};
export const mirror = (f) => (x, y, z) => f(abs(x), y, z);
export const displace = (f, fn) => (x, y, z) => f(x, y, z) + fn(x, y, z);
/** Move/rotate a shape (Euler XYZ, radians). */
export const at = (f, [px, py, pz], [rx, ry, rz] = [0, 0, 0]) => {
  const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).elements;
  return (x, y, z) => {
    x -= px; y -= py; z -= pz;
    return f(e[0] * x + e[1] * y + e[2] * z, e[4] * x + e[5] * y + e[6] * z, e[8] * x + e[9] * y + e[10] * z);
  };
};

// ── Meshing ───────────────────────────────────────────────────────────────
/**
 * Surface-nets mesher. Bakes per vertex: aBake.x = exposed edge (where paint chips),
 * aBake.y = ambient occlusion (where grime collects), aRest = rest-pose position.
 */
export function sculpt(f, { bounds: [lo, hi], cell = 0.006, rest = [0, 0, 0], occluder = f, name = '' }) {
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1;
  const V = new Float32Array(nx * ny * nz), B = 8, reach = B * cell * 0.87 * 1.45;
  const id = (i, j, k) => i + nx * (j + ny * k);
  // Evaluate in blocks, skipping any that are clearly far from the surface.
  for (let bk = 0; bk < nz; bk += B) for (let bj = 0; bj < ny; bj += B) for (let bi = 0; bi < nx; bi += B) {
    const ei = min(bi + B, nx), ej = min(bj + B, ny), ek = min(bk + B, nz);
    const c = f(lo[0] + (bi + B / 2) * cell, lo[1] + (bj + B / 2) * cell, lo[2] + (bk + B / 2) * cell);
    const far = abs(c) > reach;
    for (let k = bk; k < ek; k++) for (let j = bj; j < ej; j++) for (let i = bi; i < ei; i++)
      V[id(i, j, k)] = far ? c : f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  }
  let open = false;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
    if ((!i || !j || !k || i === nx - 1 || j === ny - 1 || k === nz - 1) && V[id(i, j, k)] < 0) open = true;
  if (open) console.warn(`sculpt(${name}): shape touches its bounds, mesh will have holes`);

  const pos = [], idx = [], vid = new Int32Array(V.length).fill(-1);
  const C = [[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]];
  const E = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0;
    for (let c = 0; c < 8; c++) { v[c] = V[id(i + C[c][0], j + C[c][1], k + C[c][2])]; if (v[c] < 0) m |= 1 << c; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) {
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]), p = C[a], q = C[b];
      sx += p[0] + (q[0] - p[0]) * t; sy += p[1] + (q[1] - p[1]) * t; sz += p[2] + (q[2] - p[2]) * t; n++;
    }
    vid[id(i, j, k)] = pos.length / 3;
    pos.push(lo[0] + (i + sx / n) * cell, lo[1] + (j + sy / n) * cell, lo[2] + (k + sz / n) * cell);
  }
  const quad = (a, b, c, d, flip) => (flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d));
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = V[id(i, j, k)] < 0;
    if (s !== V[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], !s);
    if (s !== V[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], !s);
    if (s !== V[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], !s);
  }

  const n = pos.length / 3, P = new Float32Array(pos), N = new Float32Array(n * 3), bake = new Float32Array(n * 2), R = new Float32Array(n * 3);
  const s = max(0.007, cell * 1.3);
  for (let i = 0; i < n; i++) {
    let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], gx, gy, gz, l;
    const grad = (h) => {
      gx = f(x + h, y, z) - f(x - h, y, z); gy = f(x, y + h, z) - f(x, y - h, z); gz = f(x, y, z + h) - f(x, y, z - h);
      l = sqrt(gx * gx + gy * gy + gz * gz) || 1;
    };
    for (let it = 0; it < 2; it++) { // snap to the true surface
      const h = cell * 0.35; grad(h);
      const d = clamp(f(x, y, z) / max(l / (2 * h), 0.5), -cell * 0.5, cell * 0.5) * 0.9;
      x -= (gx / l) * d; y -= (gy / l) * d; z -= (gz / l) * d;
    }
    grad(cell * 0.7);
    gx /= l; gy /= l; gz /= l;
    P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
    N[i * 3] = gx; N[i * 3 + 1] = gy; N[i * 3 + 2] = gz;
    R[i * 3] = x + rest[0]; R[i * 3 + 1] = y + rest[1]; R[i * 3 + 2] = z + rest[2];
    // Edge: how far the surface falls away on both sides of this point.
    let tx, ty, tz;
    if (abs(gy) < 0.9) { tx = gz; ty = 0; tz = -gx; } else { tx = 0; ty = -gz; tz = gy; }
    l = sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= l; ty /= l; tz /= l;
    const bx = gy * tz - gz * ty, by = gz * tx - gx * tz, bz = gx * ty - gy * tx;
    const k = (f(x + tx * s, y + ty * s, z + tz * s) + f(x - tx * s, y - ty * s, z - tz * s)
      + f(x + bx * s, y + by * s, z + bz * s) + f(x - bx * s, y - by * s, z - bz * s)) / (2 * s);
    bake[i * 2] = smooth(0.045, 0.32, k);
    let occ = 0, w = 0.5;
    for (const h of [0.012, 0.03, 0.065]) { occ += w * clamp((h - occluder(x + gx * h, y + gy * h, z + gz * h)) / h); w *= 0.62; }
    bake[i * 2 + 1] = clamp(1 - occ * 0.95);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('aBake', new THREE.BufferAttribute(bake, 2));
  g.setAttribute('aRest', new THREE.BufferAttribute(R, 3));
  g.setIndex(idx);
  return g;
}

/** Mirror a sculpted mesh to the other side of the body. */
export function mirrorGeometry(g) {
  const m = g.clone();
  for (const k of ['position', 'normal', 'aRest']) { const a = m.attributes[k].array; for (let i = 0; i < a.length; i += 3) a[i] = -a[i]; }
  const ix = m.index.array;
  for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; }
  return m;
}
