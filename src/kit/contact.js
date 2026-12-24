// Where two boxes, turned any way, touch each other. Loose stones stand on one another by this.

/** What clash() found: how many points, the way from the first box to the second (n), and for each point x, y, z and the gap there, less than nothing when they overlap. */
export const met = { count: 0, nx: 0, ny: 1, nz: 0, at: new Float64Array(16) };

/** A box: its middle, half sizes h, the directions of its three sides one after another in a, and how far its corners reach. */
export function boxAt(p, q, half, k = 1) { const b = { x: 0, y: 0, z: 0, h: [half.x * k, half.y * k, half.z * k], a: new Float64Array(9), r: Math.hypot(half.x, half.y, half.z) * k }; return moveBox(b, p, q); }
export function moveBox(b, p, q) {
  const { x, y, z, w } = q, a = b.a; b.x = p.x; b.y = p.y; b.z = p.z;
  a[0] = 1 - 2 * (y * y + z * z); a[1] = 2 * (x * y + w * z); a[2] = 2 * (x * z - w * y); a[3] = 2 * (x * y - w * z); a[4] = 1 - 2 * (x * x + z * z); a[5] = 2 * (y * z + w * x); a[6] = 2 * (x * z + w * y); a[7] = 2 * (y * z - w * x); a[8] = 1 - 2 * (x * x + y * y);
  return b;
}
/**
 * The box a solid (see world.js) fills, or null for a boulder, which is no box. Those that lie as they fell say so in `form`: { p, q, half }.
 * A round post is taken as a square one a little thinner.
 */
export function boxOf(s) {
  if (s.box) return s.box; const { form } = s; if (form) return (s.box = boxAt(form.p, form.q, form.half)); if (s.kind === 'rock') return null;
  const hy = (s.top - s.low) / 2, post = s.kind === 'post', c = post ? 1 : s.c, n = post ? 0 : s.s, hx = post ? s.r * 0.9 : s.hx, hz = post ? s.r * 0.9 : s.hz;
  return (s.box = { x: s.x, y: s.low + hy, z: s.z, h: [hx, hy, hz], a: new Float64Array([c, 0, -n, 0, 1, 0, n, 0, c]), r: Math.hypot(hx, hy, hz) });
}

const C = new Float64Array(9), D = new Float64Array(9), tA = new Float64Array(3), tB = new Float64Array(3), poly = new Float64Array(48), next = new Float64Array(48), dot = (a, i, x, y, z) => a[i] * x + a[i + 1] * y + a[i + 2] * z;

/** Finds where box B touches box A, or comes within `margin` of it. Returns how many points, up to four; the rest is in `met`. */
export function clash(A, B, margin = 0.02) {
  met.count = 0; const a = A.a, b = B.a, h = A.h, g = B.h, dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z;
  for (let i = 0; i < 3; i++) { const k = i * 3; tA[i] = dot(a, k, dx, dy, dz); tB[i] = dot(b, k, dx, dy, dz); for (let j = 0; j < 3; j++) { const c = dot(b, j * 3, a[k], a[k + 1], a[k + 2]); C[k + j] = c; D[k + j] = Math.abs(c) + 1e-6; } }
  let best = -Infinity, kind = 0;
  for (let i = 0; i < 3; i++) { const s = Math.abs(tA[i]) - h[i] - g[0] * D[i * 3] - g[1] * D[i * 3 + 1] - g[2] * D[i * 3 + 2]; if (s > margin) return 0; if (s > best) { best = s; kind = i; } }
  for (let j = 0; j < 3; j++) { const s = Math.abs(tB[j]) - g[j] - h[0] * D[j] - h[1] * D[3 + j] - h[2] * D[6 + j]; if (s > margin) return 0; if (s > best + 0.004) { best = s; kind = 3 + j; } }
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const c = C[i * 3 + j], l = Math.sqrt(Math.max(0, 1 - c * c)); if (l < 0.08) continue; // side by side: the faces have dealt with it
    const i1 = (i + 1) % 3, i2 = (i + 2) % 3, j1 = (j + 1) % 3, j2 = (j + 2) % 3, away = Math.abs(tA[i2] * C[i1 * 3 + j] - tA[i1] * C[i2 * 3 + j]);
    const s = (away - h[i1] * D[i2 * 3 + j] - h[i2] * D[i1 * 3 + j] - g[j1] * D[i * 3 + j2] - g[j2] * D[i * 3 + j1]) / l; if (s > margin) return 0;
    if (s > best + 0.008 + Math.abs(best) * 0.05) { best = s; kind = 6 + i * 3 + j; }
  }
  if (kind >= 6) return edges(A, B, Math.floor((kind - 6) / 3), (kind - 6) % 3, best, dx, dy, dz);
  // One face lies against the other box: what of the nearest face of that is within its edges
  const own = kind < 3, R = own ? A : B, O = own ? B : A, k = kind % 3, ra = R.a, oa = O.a, side = (own ? tA[k] : -tB[k]) < 0 ? -1 : 1, mx = ra[k * 3] * side, my = ra[k * 3 + 1] * side, mz = ra[k * 3 + 2] * side; // m: out of the face, toward the other
  met.nx = own ? mx : -mx; met.ny = own ? my : -my; met.nz = own ? mz : -mz;
  let f = 0, most = -1; for (let j = 0; j < 3; j++) { const c = Math.abs(dot(oa, j * 3, mx, my, mz)); if (c > most) { most = c; f = j; } }
  const turn = dot(oa, f * 3, mx, my, mz) > 0 ? -1 : 1, u = (k + 1) % 3, v = (k + 2) % 3, p = (f + 1) % 3, q = (f + 2) % 3, ex = O.x - R.x + oa[f * 3] * turn * O.h[f], ey = O.y - R.y + oa[f * 3 + 1] * turn * O.h[f], ez = O.z - R.z + oa[f * 3 + 2] * turn * O.h[f];
  let n = 0; for (const [i, j] of QUAD) { const x = ex + oa[p * 3] * O.h[p] * i + oa[q * 3] * O.h[q] * j, y = ey + oa[p * 3 + 1] * O.h[p] * i + oa[q * 3 + 1] * O.h[q] * j, z = ez + oa[p * 3 + 2] * O.h[p] * i + oa[q * 3 + 2] * O.h[q] * j; poly[n * 3] = dot(ra, u * 3, x, y, z); poly[n * 3 + 1] = dot(ra, v * 3, x, y, z); poly[n * 3 + 2] = x * mx + y * my + z * mz - R.h[k]; n++; }
  for (let e = 0; e < 4 && n; e++) { // each edge of the face cuts off what is past it
    const c = e >> 1, lim = R.h[c ? v : u], s = e & 1 ? -1 : 1; let m = 0;
    for (let i = 0; i < n; i++) {
      const o = i * 3, w = ((i + 1) % n) * 3, d0 = lim - s * poly[o + c], d1 = lim - s * poly[w + c]; if (d0 >= 0) { next[m * 3] = poly[o]; next[m * 3 + 1] = poly[o + 1]; next[m * 3 + 2] = poly[o + 2]; m++; }
      if (d0 >= 0 !== d1 >= 0) { const t = d0 / (d0 - d1); for (let z = 0; z < 3; z++) next[m * 3 + z] = poly[o + z] + (poly[w + z] - poly[o + z]) * t; m++; }
    }
    n = m; for (let i = 0; i < n * 3; i++) poly[i] = next[i];
  }
  let m = 0; for (let i = 0; i < n; i++) if (poly[i * 3 + 2] < margin) { for (let z = 0; z < 3; z++) poly[m * 3 + z] = poly[i * 3 + z]; m++; }
  m = fewest(poly, m); met.count = m;
  for (let i = 0; i < m; i++) { const pu = poly[i * 3], pv = poly[i * 3 + 1], gap = poly[i * 3 + 2], d = R.h[k] + gap / 2; met.at[i * 4] = R.x + ra[u * 3] * pu + ra[v * 3] * pv + mx * d; met.at[i * 4 + 1] = R.y + ra[u * 3 + 1] * pu + ra[v * 3 + 1] * pv + my * d; met.at[i * 4 + 2] = R.z + ra[u * 3 + 2] * pu + ra[v * 3 + 2] * pv + mz * d; met.at[i * 4 + 3] = gap; }
  return m;
}
const QUAD = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
/** An edge of one across an edge of the other: a single point. */
function edges(A, B, i, j, gap, dx, dy, dz) {
  const a = A.a, b = B.a, u = i * 3, w = j * 3; let nx = a[u + 1] * b[w + 2] - a[u + 2] * b[w + 1], ny = a[u + 2] * b[w] - a[u] * b[w + 2], nz = a[u] * b[w + 1] - a[u + 1] * b[w]; const l = Math.hypot(nx, ny, nz) * (nx * dx + ny * dy + nz * dz < 0 ? -1 : 1); nx /= l; ny /= l; nz /= l;
  let px = A.x, py = A.y, pz = A.z, qx = B.x, qy = B.y, qz = B.z;
  for (let k = 0; k < 3; k++) { if (k !== i) { const s = dot(a, k * 3, nx, ny, nz) > 0 ? A.h[k] : -A.h[k]; px += a[k * 3] * s; py += a[k * 3 + 1] * s; pz += a[k * 3 + 2] * s; } if (k !== j) { const s = dot(b, k * 3, nx, ny, nz) > 0 ? -B.h[k] : B.h[k]; qx += b[k * 3] * s; qy += b[k * 3 + 1] * s; qz += b[k * 3 + 2] * s; } }
  const ex = qx - px, ey = qy - py, ez = qz - pz, c = dot(b, w, a[u], a[u + 1], a[u + 2]), p = dot(a, u, ex, ey, ez), q = dot(b, w, ex, ey, ez), den = 1 - c * c, s = Math.max(-A.h[i], Math.min(A.h[i], (p - c * q) / den)), t = Math.max(-B.h[j], Math.min(B.h[j], (c * p - q) / den));
  met.nx = nx; met.ny = ny; met.nz = nz; met.at[0] = (px + a[u] * s + qx + b[w] * t) / 2; met.at[1] = (py + a[u + 1] * s + qy + b[w + 1] * t) / 2; met.at[2] = (pz + a[u + 2] * s + qz + b[w + 2] * t) / 2; met.at[3] = gap; return (met.count = 1);
}
/** Of n points (two across, then the gap, then whatever goes with them: `wide` numbers each) keeps the four that matter: the deepest, and those that spread the load widest. They end up in front. */
export function fewest(P, n, wide = 3) {
  if (n <= 4) return n; const put = (to, from) => { if (to !== from) for (let z = 0; z < wide; z++) { const v = P[to * wide + z]; P[to * wide + z] = P[from * wide + z]; P[from * wide + z] = v; } };
  let k = 0; for (let i = 1; i < n; i++) if (P[i * wide + 2] < P[k * wide + 2]) k = i; put(0, k);
  let far = -1; for (let i = 1; i < n; i++) { const d = (P[i * wide] - P[0]) ** 2 + (P[i * wide + 1] - P[1]) ** 2; if (d > far) { far = d; k = i; } } put(1, k);
  const ux = P[wide] - P[0], uy = P[wide + 1] - P[1]; let hi = 1e-6, lo = -1e-6, one = -1, two = -1; for (let i = 2; i < n; i++) { const c = ux * (P[i * wide + 1] - P[1]) - uy * (P[i * wide] - P[0]); if (c > hi) { hi = c; one = i; } if (c < lo) { lo = c; two = i; } }
  let m = 2; if (one >= 0) { if (two === m) two = one; put(m++, one); } if (two >= 0) put(m++, two); return m;
}

/** What ball() found: the way out of the box, and how far the middle of the ball is from its face, less than nothing inside it. */
export const touch = { x: 0, y: 1, z: 0, d: 0 };
/** Is a point within `far` of a box? v: how the box is moving, if it is: whatever a fast one runs into goes ahead of it, not out behind. */
export function ball(b, x, y, z, far, v = null) {
  const ex = x - b.x, ey = y - b.y, ez = z - b.z, a = b.a, fast = v ? Math.hypot(v.x, v.y, v.z) : 0; let ox = 0, oy = 0, oz = 0, deep = Infinity, k = 0, side = 1, d2 = 0;
  for (let i = 0; i < 9; i += 3) {
    const c = ex * a[i] + ey * a[i + 1] + ez * a[i + 2], h = b.h[i / 3], over = Math.abs(c) - h; if (over > 0) { const w = c < 0 ? -over : over; ox += a[i] * w; oy += a[i + 1] * w; oz += a[i + 2] * w; d2 += w * w; continue; } if (d2 > 0) continue;
    const along = fast > 2 ? (a[i] * v.x + a[i + 1] * v.y + a[i + 2] * v.z) / fast : 0, ahead = along < 0 ? -1 : 1, front = Math.abs(along) > 0.35 && c * ahead > -0.4 * h, out = front ? h - c * ahead : -over;
    if (out < deep) { deep = out; k = i; side = front ? ahead : c < 0 ? -1 : 1; }
  }
  if (d2 > far * far) return false;
  if (d2 > 1e-8) { const d = Math.sqrt(d2); touch.x = ox / d; touch.y = oy / d; touch.z = oz / d; touch.d = d; } else { touch.x = a[k] * side; touch.y = a[k + 1] * side; touch.z = a[k + 2] * side; touch.d = -deep; }
  return true;
}
