// Things maps have built of wood, piece by piece. Camp coordinates; heights from the level of the site. See assets/boards.js.
import * as THREE from 'three';

const E = new THREE.Euler(), Q = (yaw, pitch = 0, roll = 0) => new THREE.Quaternion().setFromEuler(E.set(roll, yaw, pitch, 'YZX'));
/** A pole or a beam from one point to another. */
export function beam(put, a, b, w, h = w, more = {}) {
  const [x, y, z] = b.map((v, i) => v - a[i]), long = Math.hypot(x, y, z); return put({ at: a.map((v, i) => v + (b[i] - v) / 2), half: [long / 2, h, w], q: Q(Math.atan2(-z, x), Math.asin(y / long), more.twist ?? 0), ...more });
}
/** An undershot mill wheel, some of it rotted away. It stands across z, on an axle that runs back to z1. */
export function wheel(put, { x, y, z, r, wide = 0.42, z1, lean = 0.05, jit }) {
  const hub = put({ at: [x, y, (z - wide - 0.25 + z1) / 2], half: [Math.abs(z1 - z + wide + 0.25) / 2, 0.15, 0.15], yaw: Math.PI / 2, round: true }), tip = Q(0, 0, lean), N = 12, at = (a, d, o) => { const p = new THREE.Vector3(Math.cos(a) * d, Math.sin(a) * d, o).applyQuaternion(tip); return [x + p.x, y + p.y, z + p.z]; }, turned = (a) => tip.clone().multiply(Q(0, a)), rims = [];
  for (const side of [-1, 1]) {
    const spokes = [], rim = []; rims.push(rim); // rim: the pieces round the edge, by where they are
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI + 0.26; if (side > 0 && k === 1) { put({ at: at(a, r * 0.42, side * wide), half: [r * 0.4, 0.05, 0.03], q: turned(a), on: [hub], open: true, rough: 0.12 }); continue; } spokes[k] = put({ at: at(a, 0, side * wide), half: [r * 0.95, 0.055, 0.03], q: turned(a), on: [hub], open: true }); }
    for (let k = 0; k < N; k++) { if ((side > 0 && (k === 2 || k === 3)) || (side < 0 && k === 3)) continue; const a = ((k + 0.5) / N) * Math.PI * 2; rim[k] = put({ at: at(a, r * 0.965, side * (wide + 0.035)), half: [r * Math.sin(Math.PI / N) * 1.03, 0.095, 0.035], q: turned(a + Math.PI / 2 + jit(0.03)), nailed: true, rough: 0.02 }); }
    rim.forEach((b, k) => { b.on = [rim[(k + N - 1) % N], rim[(k + 1) % N], k % 2 ? null : spokes[(k / 2) % 3]].filter(Boolean); }); // each to those beside it, and every other one to a spoke
  }
  for (let k = 0; k < N; k++) { if (k === 3 || k === 4 || k === 8) continue; const a = (k / N) * Math.PI * 2 + 0.02; put({ at: at(a, r * 0.95, 0), half: [0.2, 0.017, wide + (k === 1 ? -0.12 : 0.05)], q: turned(a + jit(0.08)), on: rims.map((rim) => rim[k] ?? rim[(k + N - 1) % N]).filter(Boolean), rough: 0.04 }); }
  return hub;
}
/** A lean-to: a sloping roof of poles and planks on four posts, open to the front (+z before it is turned). */
export function leanTo(put, { x, z, yaw = 0, wide = 3, deep = 2.2, high = 2.1, low = 1.35, ground, jit, gaps = [] }) {
  const c = Math.cos(yaw), s = Math.sin(yaw), to = (u, v) => [x + c * u + s * v, z - s * u + c * v], post = (u, v, h) => { const [a, b] = to(u, v), g = ground(a, b); return put({ at: [a, (g - 0.15 + h) / 2, b], half: [(h - g + 0.15) / 2, 0.055, 0.055], pitch: Math.PI / 2, yaw: jit(0.2), round: true }); }, g = ground(x, z), H = g + high, L = g + low, w = wide / 2, d = deep / 2;
  const front = [post(-w, d, H), post(w, d, H)], back = [post(-w, -d, L), post(w, -d, L)], flat = (u, v, h, more) => { const [a, b] = to(u, v); return put({ at: [a, h, b], yaw, ...more }); };
  const bars = [flat(0, d, H + 0.05, { half: [w + 0.2, 0.05, 0.05], round: true, on: front }), flat(0, -d, L + 0.05, { half: [w + 0.2, 0.05, 0.05], round: true, on: back })], pitch = Math.atan2(H - L, deep), long = Math.hypot(deep, H - L) / 2 + 0.22, n = Math.round(wide / 0.24);
  for (let i = 0; i <= n; i++) { if (gaps.includes(i)) continue; const u = -w + (i / n) * wide, [a, b] = to(u, jit(0.06)); put({ at: [a, (H + L) / 2 + 0.115 + jit(0.012), b], half: [long + jit(0.12), 0.013, 0.108], q: Q(yaw - Math.PI / 2, -pitch * -1 + jit(0.015)), on: bars, rough: 0.05, open: true }); }
  for (let i = 0; i < 3; i++) flat(jit(0.1), -d - 0.03, g + 0.28 + i * 0.36, { half: [w + 0.1, 0.13, 0.014], on: back, rough: 0.05 });
}
/** Cut trunks, stacked. n: how many in the lowest row. */
export function logPile(put, { x, z, yaw = 0, n = 4, rows = 3, r = 0.19, long = 3.4, ground, jit }) {
  const c = Math.cos(yaw), s = Math.sin(yaw), g = ground(x, z); let under = null;
  for (let k = 0; k < rows; k++) { const row = []; for (let i = 0; i < n - k; i++) { const v = (i - (n - k - 1) / 2) * r * 2.04, a = r * (0.92 + jit(0.14)); row.push(put({ at: [x + s * v + c * jit(0.25), g + r * 0.86 + k * r * 1.74, z + c * v - s * jit(0.25)], half: [long / 2 + jit(0.3), a, a], yaw: yaw + jit(0.03), roll: jit(6), round: true, on: under ? [under[i], under[i + 1]] : null, rough: 0.03 })); } under = row; }
}
