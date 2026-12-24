// Takes out the triangles a shape can do without. Points are let go one at a time, the least missed first, for as long as what is left stays
// within a given distance of the shape as it was. How the surface turns, and how worn and how sheltered it is there, count as distance too, so
// creases, folds and grime are kept while flat plates lose nearly everything. (Garland and Heckbert's error quadrics, in eight dimensions.)
const D = 8, TRI = (D * (D + 1)) / 2, Q = TRI + D + 2; // the upper half of a matrix, a vector, a constant, and the area it speaks for

/**
 * pos, nor (3 each), bake (2): what there is at each point. index: the triangles.
 * most: how far the surface may stray, m. bend: how far its normal may (1 is a whole turn of 57 degrees), and tone its wear and grime, 0 to 1; without them only the outline counts, as for a shadow.
 * Returns the new index, into the same points, which stay as they were.
 */
export function slim({ pos, nor, bake, index }, most, { bend = Infinity, tone = Infinity } = {}) {
  const n = pos.length / 3, X = new Float64Array(n * D), turn = most / bend, mark = most / tone;
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { X[i * D + k] = pos[i * 3 + k]; X[i * D + 3 + k] = nor[i * 3 + k] * turn; } X[i * D + 6] = bake[i * 2] * mark; X[i * D + 7] = bake[i * 2 + 1] * mark; }
  const quad = new Float64Array(n * Q), p = new Float64Array(D), e1 = new Float64Array(D), e2 = new Float64Array(D), one = new Float64Array(Q);
  const idx = Uint32Array.from(index), T = idx.length / 3, gone = new Uint8Array(T), fixed = new Uint8Array(n);
  const area = (a, b, c, out) => { const ax = pos[b * 3] - pos[a * 3], ay = pos[b * 3 + 1] - pos[a * 3 + 1], az = pos[b * 3 + 2] - pos[a * 3 + 2], bx = pos[c * 3] - pos[a * 3], by = pos[c * 3 + 1] - pos[a * 3 + 1], bz = pos[c * 3 + 2] - pos[a * 3 + 2]; out[0] = ay * bz - az * by; out[1] = az * bx - ax * bz; out[2] = ax * by - ay * bx; return Math.hypot(out[0], out[1], out[2]); }, was = [0, 0, 0], now = [0, 0, 0];
  for (let t = 0; t < T; t++) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2], w = area(a, b, c, was) / 2; if (a === b || b === c || a === c) { gone[t] = 1; continue; } if (w < 1e-14) continue;
    let l = 0, m = 0; for (let k = 0; k < D; k++) { p[k] = X[a * D + k]; e1[k] = X[b * D + k] - p[k]; e2[k] = X[c * D + k] - p[k]; l += e1[k] * e1[k]; } l = Math.sqrt(l) || 1; for (let k = 0; k < D; k++) e1[k] /= l;
    for (let k = 0; k < D; k++) m += e1[k] * e2[k]; l = 0; for (let k = 0; k < D; k++) { e2[k] -= m * e1[k]; l += e2[k] * e2[k]; } l = Math.sqrt(l) || 1; for (let k = 0; k < D; k++) e2[k] /= l;
    let p1 = 0, p2 = 0, pp = 0; for (let k = 0; k < D; k++) { p1 += p[k] * e1[k]; p2 += p[k] * e2[k]; pp += p[k] * p[k]; }
    let o = 0; for (let i = 0; i < D; i++) for (let j = i; j < D; j++) one[o++] = ((i === j ? 1 : 0) - e1[i] * e1[j] - e2[i] * e2[j]) * w; for (let k = 0; k < D; k++) one[o++] = (p1 * e1[k] + p2 * e2[k] - p[k]) * w; one[o++] = (pp - p1 * p1 - p2 * p2) * w; one[o] = w;
    for (const v of [a, b, c]) for (let k = 0, at = v * Q; k < Q; k++) quad[at + k] += one[k];
  }
  // Which triangles meet at each point, as lists linked through the corners, so two can be joined into one
  const head = new Int32Array(n).fill(-1), tail = new Int32Array(n).fill(-1), next = new Int32Array(T * 3).fill(-1);
  for (let c = 0; c < T * 3; c++) if (!gone[(c / 3) | 0]) { const v = idx[c]; if (head[v] < 0) head[v] = c; else next[tail[v]] = c; tail[v] = c; }
  // An open rim stays as it is
  { const seen = new Map(); for (let t = 0; t < T; t++) if (!gone[t]) for (let k = 0; k < 3; k++) { const a = idx[t * 3 + k], b = idx[t * 3 + ((k + 1) % 3)], key = a < b ? a * n + b : b * n + a; seen.set(key, (seen.get(key) ?? 0) + 1); } for (const [key, times] of seen) if (times !== 2) { fixed[Math.floor(key / n)] = 1; fixed[key % n] = 1; } }
  /** How far off things would be, squared, if both points were at v. */
  const cost = (u, v) => {
    const a = u * Q, b = v * Q, x = v * D; let s = 0, o = 0; for (let i = 0; i < D; i++) { const xi = X[x + i]; let r = 0; for (let j = i; j < D; j++, o++) r += (quad[a + o] + quad[b + o]) * X[x + j] * (i === j ? 1 : 2); s += r * xi; }
    for (let k = 0; k < D; k++, o++) s += 2 * (quad[a + o] + quad[b + o]) * X[x + k]; s += quad[a + o] + quad[b + o]; return Math.max(0, s) / (quad[a + o + 1] + quad[b + o + 1] + 1e-30);
  };
  /** Whether moving u to v would fold the surface over or leave slivers. */
  const folds = (u, v) => {
    for (let c = head[u]; c >= 0; c = next[c]) {
      const t = (c / 3) | 0; if (gone[t]) continue; const a = idx[t * 3], b = idx[t * 3 + 1], d = idx[t * 3 + 2]; if (a === v || b === v || d === v) continue;
      const w0 = area(a, b, d, was), w1 = area(a === u ? v : a, b === u ? v : b, d === u ? v : d, now); if (w1 < 1e-12) return true; if (w0 > 1e-12 && was[0] * now[0] + was[1] * now[1] + was[2] * now[2] < 0.35 * w0 * w1) return true;
    }
    return false;
  };
  const ring = new Int32Array(n).fill(-1); let mark2 = 0;
  /** Two points may only be joined where they share just the two triangles between them, or the surface pinches. */
  const pinched = (u, v) => { const m = ++mark2 * 2; let both = 0; for (let c = head[u]; c >= 0; c = next[c]) { const t = (c / 3) | 0; if (!gone[t]) for (let k = 0; k < 3; k++) ring[idx[t * 3 + k]] = m; } for (let c = head[v]; c >= 0; c = next[c]) { const t = (c / 3) | 0; if (!gone[t]) for (let k = 0; k < 3; k++) { const w = idx[t * 3 + k]; if (w !== u && w !== v && ring[w] === m) { ring[w] = m + 1; both++; } } } return both > 2; };
  const limit = most * most, busy = new Uint8Array(n);
  for (let round = 0; round < 40; round++) {
    const from = [], to = [], price = []; const met = new Set();
    for (let t = 0; t < T; t++) if (!gone[t]) for (let k = 0; k < 3; k++) {
      const a = idx[t * 3 + k], b = idx[t * 3 + ((k + 1) % 3)]; if (a > b) continue; // each edge once: its other triangle has it the other way round
      const ab = fixed[a] ? Infinity : cost(a, b), ba = fixed[b] ? Infinity : cost(b, a), c = Math.min(ab, ba); if (c > limit) continue; from.push(ab <= ba ? a : b); to.push(ab <= ba ? b : a); price.push(c);
    }
    const order = Uint32Array.from(price, (_, i) => i).sort((a, b) => price[a] - price[b]); busy.fill(0); let done = 0; const cut = price[order[Math.floor(order.length * 0.6)]] ?? 0; // the dearest wait for the next round, when there may be cheaper
    for (const i of order) {
      if (price[i] > cut && done > 50) break; const u = from[i], v = to[i]; if (busy[u] || busy[v] || folds(u, v) || pinched(u, v)) continue;
      for (let c = head[u]; c >= 0; c = next[c]) { const t = (c / 3) | 0; if (gone[t]) continue; for (let k = 0; k < 3; k++) busy[idx[t * 3 + k]] = 1; if (idx[t * 3] === v || idx[t * 3 + 1] === v || idx[t * 3 + 2] === v) gone[t] = 1; }
      for (let c = head[u]; c >= 0; c = next[c]) if (!gone[(c / 3) | 0]) idx[c] = v;
      if (head[u] >= 0) { next[tail[v]] = head[u]; tail[v] = tail[u]; } for (let k = 0; k < Q; k++) quad[v * Q + k] += quad[u * Q + k]; busy[v] = 1; done++;
    }
    if (done < n * 0.002 + 1) break;
  }
  const out = []; for (let t = 0; t < T; t++) if (!gone[t]) out.push(idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]); return Uint32Array.from(out);
}

/** Only the points a set of triangles uses, in the order it comes to them. attrs: { name: [array, how many numbers each] }. */
export function packed(attrs, index) {
  const to = new Int32Array(Object.values(attrs)[0][0].length / Object.values(attrs)[0][1]).fill(-1), used = [], idx = new Uint32Array(index.length); for (let i = 0; i < index.length; i++) { const v = index[i]; if (to[v] < 0) { to[v] = used.length; used.push(v); } idx[i] = to[v]; }
  return { attrs: Object.fromEntries(Object.entries(attrs).map(([k, [a, size]]) => { const o = new a.constructor(used.length * size); used.forEach((v, i) => { for (let j = 0; j < size; j++) o[i * size + j] = a[v * size + j]; }); return [k, [o, size]]; })), index: idx };
}

/** Leaves out triangles that lie wholly inside something else. inside(x, y, z): how far a point is from its surface, less than nothing within. */
export function shown({ pos }, index, inside, deep = 0.0008) {
  const seen = new Int8Array(pos.length / 3), hid = (v) => (seen[v] ||= inside(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]) < -deep ? 1 : -1) > 0, out = [];
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i], b = index[i + 1], c = index[i + 2]; if (hid(a) && hid(b) && hid(c)) { const m = [0, 1, 2].map((k) => (pos[a * 3 + k] + pos[b * 3 + k] + pos[c * 3 + k]) / 3); if (inside(...m) < -deep) continue; } out.push(a, b, c);
  }
  return Uint32Array.from(out);
}

/** The same for a shape as three.js has it, with everything it says of its points. worn: which of those (two numbers to a point) counts as wear, if any. Returns a new one. */
export function lighter(g, most, { worn = null, ...how } = {}) {
  const p = g.attributes.position, n = p.count, idx = slim({ pos: p.array, nor: g.attributes.normal.array, bake: worn ? g.attributes[worn].array : new Float32Array(n * 2), index: g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i) }, most, how);
  const now = new Int32Array(n).fill(-1), kept = []; const index = Array.from(idx, (v) => (now[v] < 0 ? ((now[v] = kept.length), kept.push(v), now[v]) : now[v])), out = new g.constructor();
  for (const [name, a] of Object.entries(g.attributes)) { const w = a.itemSize, to = new a.array.constructor(kept.length * w); kept.forEach((v, i) => { for (let k = 0; k < w; k++) to[i * w + k] = a.array[v * w + k]; }); out.setAttribute(name, new a.constructor(to, w, a.normalized)); }
  out.setIndex(index); return out;
}
