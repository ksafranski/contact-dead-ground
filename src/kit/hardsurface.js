// Hard-surface kit for weapons and gear: bevelled extrusions and turned (lathed) parts.
// Every edge gets a real bevel plus a support loop, so wear shows up on the edges only.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { lighter } from './slim.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const norm = (a) => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };
const angle = (a, b) => Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1])));
const DEG = Math.PI / 180;

function chamfer(pts, r, closed) {
  const out = [], n = pts.length;
  pts.forEach((p, i) => {
    if (!closed && (i === 0 || i === n - 1)) return out.push(p);
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], da = sub(a, p), db = sub(b, p);
    if (angle(norm([-da[0], -da[1]]), norm(db)) < 35 * DEG) return out.push(p);
    const la = Math.min(r, Math.hypot(...da) * 0.4), lb = Math.min(r, Math.hypot(...db) * 0.4);
    const na = norm(da), nb = norm(db);
    out.push([p[0] + na[0] * la, p[1] + na[1] * la], [p[0] + nb[0] * lb, p[1] + nb[1] * lb]);
  });
  return out;
}

// Adds support points beside worn corners. Returns points with e = edge wear, dirs per segment.
function dress(pts, s, closed) {
  const n = pts.length, segs = closed ? n : n - 1;
  const dir = Array.from({ length: segs }, (_, i) => norm(sub(pts[(i + 1) % n], pts[i])));
  const worn = pts.map((_, i) => ((closed || (i > 0 && i < n - 1)) && angle(dir[(i + segs - 1) % segs], dir[i % segs]) > 25 * DEG ? 1 : 0));
  const out = [];
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[(i + 1) % n], L = Math.hypot(...sub(b, a)), d = dir[i];
    out.push({ p: a, e: worn[i] });
    if (L > s * 2.5) {
      if (worn[i]) out.push({ p: [a[0] + d[0] * s, a[1] + d[1] * s], e: 0 });
      if (worn[(i + 1) % n]) out.push({ p: [b[0] - d[0] * s, b[1] - d[1] * s], e: 0 });
    }
  }
  if (!closed) out.push({ p: pts[n - 1], e: 0 });
  return out;
}

function segmentNormals(P, closed) {
  const n = P.length, segs = closed ? n : n - 1;
  const N = Array.from({ length: segs }, (_, i) => { const d = norm(sub(P[(i + 1) % n].p, P[i].p)); return [d[1], -d[0]]; });
  const mix = (i, j) => {
    if (!closed && (j < 0 || j >= segs)) return N[i];
    j = (j + segs) % segs;
    return angle(N[i], N[j]) < 50 * DEG ? norm([N[i][0] + N[j][0], N[i][1] + N[j][1]]) : N[i];
  };
  return N.map((_, i) => [mix(i, i - 1), mix(i, i + 1)]);
}

const finish = (pos, nor, bake) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aBake', new THREE.Float32BufferAttribute(bake, 2));
  return g;
};

/**
 * Bevelled extrusion of an outline, centred on the axis.
 * axis 'x' (default) reads points as [z,y] (a side profile), 'z' as [x,y], 'y' as [x,z].
 */
export function prism(points, width, { axis = 'x', bevel = 0.0016, round = bevel * 2.6, ao = 1 } = {}) {
  let pts = points;
  if (THREE.ShapeUtils.area(pts.map(([x, y]) => ({ x, y }))) < 0) pts = [...pts].reverse();
  pts = chamfer(pts, round, true);
  const h = width / 2, b = Math.min(bevel, h * 0.45), s = Math.min(bevel * 1.8, (h - b) * 0.45);
  const P = dress(pts, (b + s) * 1.6, true), n = P.length, SN = segmentNormals(P, true);
  const inset = (d) => P.map((q, i) => {
    const a = norm(sub(q.p, P[(i + n - 1) % n].p)), c = norm(sub(P[(i + 1) % n].p, q.p));
    const na = [-a[1], a[0]], nc = [-c[1], c[0]], m = norm([na[0] + nc[0], na[1] + nc[1]]);
    const k = d / Math.max(0.35, m[0] * na[0] + m[1] * na[1]);
    return [q.p[0] + m[0] * k, q.p[1] + m[1] * k];
  });
  const O = P.map((q) => q.p), Q = inset(b), R = inset(b + s);
  const rings = [[R, h, 0, 1], [Q, h, 1, 1], [O, h - b, 1, 0], [O, h - b - s, -1, 0], [O, -h + b + s, -1, 0], [O, -h + b, 1, 0], [Q, -h, 1, -1], [R, -h, 0, -1]];
  const pos = [], nor = [], bake = [];
  const map = axis === 'x' ? (u, v, w) => [-w, v, u] : axis === 'y' ? (u, v, w) => [u, -w, v] : (u, v, w) => [u, v, w];
  const put = (u, v, w, nn, e) => { pos.push(...map(u, v, w)); nor.push(...map(...nn)); bake.push(e, ao); };
  for (let r = 0; r < 7; r++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const vert = ([ring, w, e, f], k) => put(ring[k][0], ring[k][1], w, f ? [0, 0, f] : [...SN[i][k === i ? 0 : 1], 0], e < 0 ? P[k].e : e);
    const A = rings[r], Bb = rings[r + 1];
    vert(Bb, i); vert(Bb, j); vert(A, j); vert(Bb, i); vert(A, j); vert(A, i);
  }
  for (const t of THREE.ShapeUtils.triangulateShape(R.map(([x, y]) => new THREE.Vector2(x, y)), [])) {
    const [a, c, d] = t.map((i) => R[i]);
    const ccw = (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]) > 0;
    const T = ccw ? [a, c, d] : [a, d, c];
    for (const p of T) put(p[0], p[1], h, [0, 0, 1], 0);
    for (const p of [T[0], T[2], T[1]]) put(p[0], p[1], -h, [0, 0, -1], 0);
  }
  return finish(pos, nor, bake);
}

/** Box by size, bevelled. */
export const box = (x, y, z, o = {}) => prism([[-z / 2, -y / 2], [z / 2, -y / 2], [z / 2, y / 2], [-z / 2, y / 2]], x, { round: 0.001, ...o });

/** Turned part along z. profile is [z, radius] from back to front; fold back inside for a bore. */
export function turned(profile, { seg = 28, bevel = 0.0016, ao = 1 } = {}) {
  const P = dress(chamfer(profile, bevel, false), bevel * 2.5, false);
  const SN = segmentNormals(P, false), pos = [], nor = [], bake = [];
  for (let i = 0; i < P.length - 1; i++) for (let s = 0; s < seg; s++) {
    const t0 = (s / seg) * Math.PI * 2, t1 = ((s + 1) / seg) * Math.PI * 2;
    const vert = (k, t) => {
      const [z, r] = P[k].p, m = SN[i][k - i], c = Math.cos(t), q = Math.sin(t);
      pos.push(r * c, r * q, z); nor.push(-m[1] * c, -m[1] * q, -m[0]); bake.push(P[k].e, ao);
    };
    vert(i, t0); vert(i, t1); vert(i + 1, t1); vert(i, t0); vert(i + 1, t1); vert(i + 1, t0);
  }
  return finish(pos, nor, bake);
}
export const rod = (z0, z1, r, o) => turned([[z0, 0], [z0, r], [z1, r], [z1, 0]], o);
export const tube = (z0, z1, r, bore, depth = z1 - z0, o) => turned([[z0, 0], [z0, r], [z1, r], [z1, bore], [z1 - depth, bore], [z1 - depth, 0]], o);

/** Thickens an open polyline into an outline, for trigger guards, struts and wires. */
export function stroke(path, t) {
  const n = path.length, side = (s) => path.map((p, i) => {
    const a = norm(sub(p, path[Math.max(0, i - 1)])), b = norm(sub(path[Math.min(n - 1, i + 1)], p));
    const d = norm([(i ? a[0] : b[0]) + (i < n - 1 ? b[0] : a[0]), (i ? a[1] : b[1]) + (i < n - 1 ? b[1] : a[1])]);
    return [p[0] - d[1] * s * t / 2, p[1] + d[0] * s * t / 2];
  });
  return [...side(1), ...side(-1).reverse()];
}

/** Worn by shapes that only cast shadows: the stage switches it on for the shadow pass alone. */
export const SHADOW_ONLY = new THREE.MeshBasicMaterial({ visible: false });

/** Collects parts by material name, then merges each material into one shape. */
export class Assembly {
  parts = {};
  add(material, geo, pos = [0, 0, 0], rot = [0, 0, 0]) {
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1)));
    (this.parts[material] ||= []).push(geo);
    return this;
  }
  /** { seen: [[material's name, shape]], cast: what all of it throws a shadow with, in one piece and without the fine detail }. To be used for any number of the same thing. */
  shapes() {
    const seen = Object.entries(this.parts).map(([name, list]) => { const g = mergeGeometries(list); g.setAttribute('aRest', g.attributes.position.clone()); return [name, g]; });
    const bare = seen.map(([, g]) => { const b = new THREE.BufferGeometry(); b.setAttribute('position', g.attributes.position); b.setIndex(g.index); return b; }); if (!bare.length) return { seen, cast: null };
    const all = mergeVertices(mergeGeometries(bare), 1e-5); all.computeVertexNormals(); const cast = lighter(all, 0.0012); cast.deleteAttribute('normal'); return { seen, cast };
  }
}
/** One of them, in these materials. */
export function assemble({ seen, cast }, materials) {
  const group = new THREE.Group();
  for (const [name, g] of seen) {
    if (!materials[name]) throw new Error(`No material "${name}"`);
    const mesh = new THREE.Mesh(g, materials[name]); mesh.name = name; mesh.receiveShadow = true; group.add(mesh);
  }
  if (cast) { const mesh = new THREE.Mesh(cast, SHADOW_ONLY); mesh.name = 'shade'; mesh.castShadow = true; mesh.userData.fixed = true; group.add(mesh); }
  return group;
}
