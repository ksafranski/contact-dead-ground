// Bushes: gorse, juniper and bramble. Sprays of leaves painted onto cards, a dozen or so of them standing out from one root. They stop nobody and no bullet, but they hide what is behind them.
// To add a kind: how a spray of it is painted, in SPRAYS, and how it grows, in KINDS.
import * as THREE from 'three';
import { fbm2, lerp, rng, smooth } from '../kit/noise.js';
import { card, hsl, leafMaterial, leaves, shadeMaterial } from './trees.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Stems fanning up from the foot of a card, bent a little. each(x, y, a, u): called every `step` along one; a: which way it heads there, u: how far along, 0 to 1. */
function fan(p, r, ink, { n, spread, long, bend = 0.6, stem, thick = 2.4, step = 8 }, each) {
  for (let k = 0; k < n; k++) {
    const lean = (r() - 0.5) * 2, len = long * (0.62 + 0.38 * r()) * (1 - 0.3 * lean * lean), curl = (r() - 0.5) * bend - lean * bend * 0.3; let a = Math.PI / 2 - lean * spread, x = 256 + lean * 92 + (r() - 0.5) * 40, y = 0; const m = Math.ceil(len / step), way = [[x, y, a, 0]];
    for (let i = 1; i <= m; i++) { a += curl / m + (r() - 0.5) * 0.12; x += Math.cos(a) * step; y += Math.sin(a) * step; way.push([x, y, a, i / m]); }
    ink(stem); p.lineWidth = thick; p.beginPath(); p.moveTo(way[0][0], 0); for (const [u, v] of way) p.lineTo(u, v); p.stroke(); for (const w of way) each(...w);
  }
}
/** Painted 512 across, y up from the root. */
const SPRAYS = {
  // All spines, dark within and bright at the tips, with yellow flowers
  gorse: () => card(512, '#2c3417', 31, (p, r, ink) => {
    const spines = (x, y, a, n, long, dark) => { for (let i = 0; i < n; i++) { const b = a + (r() - 0.5) * 2.5, m = long * (0.55 + 0.6 * r()); ink(hsl(74 + r() * 22, 26 + r() * 16, (12 + r() * 15) * dark)); p.lineWidth = 1.5 + r() * 0.9; p.beginPath(); p.moveTo(x, y); p.lineTo(x + Math.cos(b) * m, y + Math.sin(b) * m); p.stroke(); } };
    fan(p, r, ink, { n: 22, spread: 0.95, long: 330, stem: '#2b2718', thick: 4 }, (x, y, a, u) => spines(x, y, a, 7, 26, 0.6));
    fan(p, r, ink, { n: 30, spread: 1.05, long: 470, stem: '#3b3a20', step: 9 }, (x, y, a, u) => { if (u < 0.12) return; spines(x, y, a, 6, 22 - 8 * u, 0.72 + 0.62 * u); if (u > 0.42 && r() < 0.24) for (let i = 0; i < 4; i++) { ink(hsl(44 + r() * 8, 78 + r() * 12, 40 + r() * 16)); p.beginPath(); p.ellipse(x + (r() - 0.5) * 17, y + (r() - 0.5) * 17, 3 + r() * 2.4, 2.4 + r() * 1.6, r() * 3, 0, 6.3); p.fill(); } });
  }),
  // Upright sprays of short needles, grey-green, bluer on the young ones; a few berries
  juniper: () => card(512, '#2e3829', 37, (p, r, ink) => {
    const needles = (x, y, a, long, dark, hue) => { for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const b = a + s * (0.55 + r() * 0.65), m = long * (0.6 + 0.5 * r()); ink(hsl(hue + r() * 24, 19 + r() * 13, (14 + r() * 14) * dark)); p.lineWidth = 1.7 + r() * 0.8; p.beginPath(); p.moveTo(x, y); p.lineTo(x + Math.cos(b) * m, y + Math.sin(b) * m); p.stroke(); } };
    fan(p, r, ink, { n: 26, spread: 0.72, long: 350, stem: '#33261a', thick: 4 }, (x, y, a) => needles(x, y, a, 26, 0.62, 66));
    fan(p, r, ink, { n: 24, spread: 0.8, long: 450, bend: 0.35, stem: '#4a3826' }, (x, y, a, u) => {
      if (u < 0.1) return; needles(x, y, a, 17 - 6 * u, 0.8 + 0.6 * u, 70 + 20 * u); if (r() < 0.36) { const s = r() < 0.5 ? -1 : 1, b = a + s * (0.5 + r() * 0.35), m = 34 + r() * 46 * (1 - u * 0.6); for (let v = 0; v < 1; v += 0.15) needles(x + Math.cos(b) * m * v, y + Math.sin(b) * m * v, b, 13, 0.85 + 0.55 * u, 74 + 18 * u); }
      if (r() < 0.03) { ink(hsl(222, 22, 26)); p.beginPath(); p.arc(x + (r() - 0.5) * 16, y + (r() - 0.5) * 16, 3.6, 0, 6.3); p.fill(); }
    });
  }),
  // Long canes arching over, with leaves in threes, some of them already turned
  bramble: () => card(512, '#39431f', 41, (p, r, ink) => {
    const blade = (x, y, a, m, h, s, l) => { ink(hsl(h, s, l)); const dx = Math.cos(a), dy = Math.sin(a), w = m * 0.36; p.beginPath(); p.moveTo(x, y); for (let i = 1; i <= 7; i++) { const u = i / 7, k = Math.sin(Math.PI * u ** 0.72) * w * (i % 2 ? 1.05 : 0.95); p.lineTo(x + dx * m * u - dy * k, y + dy * m * u + dx * k); } for (let i = 6; i > 0; i--) { const u = i / 7, k = -Math.sin(Math.PI * u ** 0.72) * w * (i % 2 ? 1.05 : 0.95); p.lineTo(x + dx * m * u - dy * k, y + dy * m * u + dx * k); } p.closePath(); p.fill(); ink(hsl(h, s, l * 1.42)); p.lineWidth = 0.9; p.beginPath(); p.moveTo(x, y); p.lineTo(x + dx * m * 0.94, y + dy * m * 0.94); p.stroke(); };
    const three = (x, y, a, m, dark) => { const old = r() < 0.028, h = old ? 18 + r() * 24 : 74 + r() * 20, s = old ? 28 + r() * 12 : 22 + r() * 12, l = (old ? 20 + r() * 10 : 13 + r() * 13) * dark, b = a + (r() - 0.5) * 0.5; for (const o of [-1.05, 1.05, 0]) blade(x, y, b + o, m * (o ? 0.82 : 1), h + r() * 5, s, l * (0.88 + r() * 0.26)); };
    fan(p, r, ink, { n: 17, spread: 1, long: 330, stem: '#3a2620', thick: 3.4, step: 15 }, (x, y, a, u) => { three(x, y, a + (r() - 0.5) * 2.4, 25 + r() * 10, 0.62); });
    fan(p, r, ink, { n: 16, spread: 1.05, long: 480, bend: 2.2, stem: '#5b332a', thick: 3, step: 12 }, (x, y, a, u) => { if (u < 0.08) return; three(x, y, a + (r() < 0.5 ? -1 : 1) * (0.7 + r() * 0.7), 27 + r() * 13 - 8 * u, 0.85 + 0.42 * u); if (u > 0.6 && r() < 0.14) for (let i = 0; i < 5; i++) { ink(hsl(330, 26, 10 + r() * 8)); p.beginPath(); p.arc(x + (r() - 0.5) * 10, y + (r() - 0.5) * 10, 2.9, 0, 6.3); p.fill(); } });
  }),
};
/** wide: how far out it reaches, m; tall; n: how many sprays; droop: how far the outer ones lean over, radians; sway, glow: as for leaves (trees.js). clump, wild: how they lie on the land (scatter). */
export const KINDS = {
  gorse: { name: 'Gorse', wide: 0.8, tall: 1.25, n: 15, droop: 1.0, sway: 0.035, glow: 0.3, clump: 0.06, wild: [0.55, 0.68], high: true },
  juniper: { name: 'Juniper', wide: 0.62, tall: 1.6, n: 14, droop: 0.62, sway: 0.05, glow: 0.3, clump: 0.05, wild: [0.56, 0.7], high: true },
  bramble: { name: 'Bramble', wide: 1.05, tall: 1.05, n: 15, droop: 1.15, sway: 0.07, glow: 0.55, clump: 0.09, wild: [0.54, 0.66] },
};
/** One bush, its root at the origin: sprays all round, the inner ones upright, the outer ones leaning out and lower. */
function bush({ wide, tall, n, droop }, seed) {
  const r = rng(seed * 57 + 3), list = [];
  for (let i = 0; i < n; i++) {
    const out = Math.sqrt((i + 0.4) / n), a = i * 2.4 + r() * 0.5, tilt = droop * out * (0.8 + 0.35 * r()), t = lerp(tall, Math.max(wide, tall * 0.62), out) * (0.86 + 0.24 * r()) * 1.04, dir = V(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)), foot = V(Math.cos(a) * out * wide * 0.2, -0.07, Math.sin(a) * out * wide * 0.2);
    const turn = i % 3 === 2 ? 1.2 : (r() - 0.5) * 0.5; list.push({ p: foot.addScaledVector(dir, t * 0.42), t, s: t * lerp(0.92, 1.15, r()), l: 0.35 + 0.5 * out, q: new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2 - a + turn, 0))) });
  }
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + r() * 0.6, tilt = 0.5 + r() * 0.35, t = tall * (0.5 + 0.16 * r()), dir = V(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)); list.push({ p: V(Math.cos(a) * wide * 0.42, -0.1, Math.sin(a) * wide * 0.42).addScaledVector(dir, t * 0.42), t, s: t * 1.35, l: 0.5, q: new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2 - a, 0))) }); } // a skirt of low ones, down to the ground
  return leaves(list, V(0, tall * 0.18, 0));
}
const VARIANTS = 3;
/** The shapes and materials of one kind: { shapes, leaf, shade, dispose() }. */
export function bushKind(kind) {
  const k = KINDS[kind], map = SPRAYS[kind](), shapes = Array.from({ length: VARIANTS }, (_, i) => bush(k, i + 1));
  return { shapes, leaf: leafMaterial(map, { sway: k.sway, glow: k.glow, low: true }), shade: shadeMaterial(map), dispose() { map.dispose(); } };
}

/**
 * The bushes of a map. place.bushes: { kind: how many at most }. They keep to drifts of their own, clear of paths, buildings, water, trees and the start.
 * groundAt, dirtAt, course, world, strewn: as for the low plants (trees.js). Returns { object, dispose() }.
 */
export function buildBushes({ place, trees = [], groundAt, course, world, strewn }) {
  const object = new THREE.Group(), made = [], r = rng(4040), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), { site, mid } = place, wide = (place.span ?? 150) * 0.86, all = []; object.name = 'bushes'; let dry = 0;
  for (const [kind, most] of Object.entries(place.bushes ?? {})) {
    const { clump, wild, high } = KINDS[kind], at = 13 + dry++ * 29, spots = [];
    for (let i = 0; i < 9000 && spots.length < most; i++) {
      const x = mid[0] + (r() - 0.5) * wide, z = mid[1] + (r() - 0.5) * wide, s = 0.62 + r() ** 1.6 * 0.66; if (r() > smooth(...wild, fbm2(x * clump + at, z * clump + at * 2, 3))) continue; const y = groundAt(x, z), e = 0.6;
      if (Math.hypot(x - site.x, z - site.z) < (place.woods.low ?? 13) + 1 || place.offPath(x, z) < 2.4 || place.starts.some(({ at: [a, b] }) => Math.hypot(x - a, z - b) < 6) || place.bare?.(x, z) || place.woods.open?.(x, z) || course.dampAt(x, z, y) > (high ? 0.05 : 0.35)) continue;
      if (Math.hypot(groundAt(x + e, z) - groundAt(x - e, z), groundAt(x, z + e) - groundAt(x, z - e)) / (2 * e) > 0.62 || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.5) || all.some(([a, b, o]) => Math.hypot(a - x, b - z) < 0.75 * (o + s)) || [...world.around(x, z, 0.5)].some((o) => Math.hypot(o.x - x, o.z - z) < o.reach + 0.25)) continue;
      const one = [x, z, s, r() * 6.283, Math.floor(r() * VARIANTS)]; spots.push(one); all.push(one);
    }
    if (!spots.length) continue; const { shapes, leaf, shade, dispose } = bushKind(kind), lots = new Map(); made.push(dispose);
    for (const s of spots) { const k = `${s[4]},${Math.floor(s[0] / 48)},${Math.floor(s[1] / 48)}`; if (!lots.has(k)) lots.set(k, []); lots.get(k).push(s); }
    for (const lot of lots.values()) {
      const m = new THREE.InstancedMesh(shapes[lot[0][4]], leaf, lot.length), e = 0.5; lot.forEach(([x, z, s, yaw], i) => { const y = groundAt(x, z); q.setFromEuler(new THREE.Euler(0, yaw, 0)).premultiply(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(groundAt(x - e, z) - groundAt(x + e, z), 4 * e, groundAt(x, z - e) - groundAt(x, z + e)).normalize())); m.setMatrixAt(i, m4.compose(V(x, y, z), q, V(s, s, s))); strewn?.add(m, i, x, z); });
      m.computeBoundingSphere(); m.receiveShadow = m.castShadow = true; m.customDepthMaterial = shade; m.renderOrder = 1.6; m.userData.low = true; object.add(m);
    }
  }
  return { object, spots: all, dispose() { for (const f of made) f(); } };
}

const options = Object.entries(KINDS).map(([k, { name }]) => [k, name]);
/** For the workshop: three of one kind, near each other. */
export const BUSH = {
  id: 'bush', name: 'Bushes', category: 'Surfaces', blurb: 'Painted sprays of leaves standing out from one root. Maps say which kinds grow there, and how many.', length: 4.6,
  params: [{ key: 'kind', label: 'Kind', type: 'select', options, default: 'gorse', rebuild: true }, { key: 'size', label: 'Size', type: 'range', min: 0.5, max: 1.6, step: 0.01, default: 1, rebuild: true }],
  create(v, { groundAt = () => 0 } = {}) {
    const object = new THREE.Group(), { shapes, leaf, shade } = bushKind(v.kind), y0 = groundAt(0, 0); object.name = 'bushes';
    [[0, 0, 1, 0], [1.75, -0.5, 0.78, 2], [-1.55, -0.9, 0.9, 4]].forEach(([x, z, s, yaw], i) => { const m = new THREE.InstancedMesh(shapes[i], leaf, 1); s *= v.size; m.setMatrixAt(0, new THREE.Matrix4().compose(V(x * v.size, groundAt(x * v.size, z * v.size) - y0, z * v.size), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), V(s, s, s))); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = shade; m.renderOrder = 1.6; m.frustumCulled = false; object.add(m); });
    return { object };
  },
};
