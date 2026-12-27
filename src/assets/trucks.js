// What the raiders drive: a jeep with a machine gun on a post, and one kind of old army truck with three things on its back: benches for men, a load of stores, or a tank of fuel. Only how they look; how they go, and what becomes of them, is up to vehicles.js.
// Everything is in the vehicle's own space: +z ahead, +x to its left, y up from the ground, m.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Assembly, assemble, box, prism, rod, stroke, tube, turned } from '../kit/hardsurface.js';
import { wearControls, weathered } from '../kit/materials.js';
import { rng } from '../kit/noise.js';
import { lighter } from '../kit/slim.js';

const PI = Math.PI, SIDES = [-1, 1];
/** A bar and a pole from one point to another, as something to add to an Assembly: [shape, where, turned how]. */
function bar(a, b, w, h, o) { const d = b.map((v, i) => v - a[i]), long = Math.hypot(...d); return [box(w, h, long, o), a.map((v, i) => v + d[i] / 2), [-Math.asin(d[1] / long), Math.atan2(d[0], d[2]), 0, 'YXZ']]; }
function pole(a, b, r, seg = 10) { const d = b.map((v, i) => v - a[i]), long = Math.hypot(...d); return [rod(0, long, r, { seg, bevel: Math.min(0.0016, r * 0.2) }), a, [-Math.asin(d[1] / long), Math.atan2(d[0], d[2]), 0, 'YXZ']]; }
/** A block with sharp edges, for what there is a lot of. */
function slab(x, y, z, edge = 0.35, mapped = false) { const g = new THREE.BoxGeometry(x, y, z).toNonIndexed(), n = g.attributes.position.count, bake = new Float32Array(n * 2); for (let i = 0; i < n; i++) bake.set([edge, 1], i * 2); if (!mapped) g.deleteAttribute('uv'); g.setAttribute('aBake', new THREE.BufferAttribute(bake, 2)); return g; }
/** Points round an arc, from a to b, as [u, v] about a middle. */
const arc = (u, v, r, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const t = a + ((b - a) * i) / n; return [u + Math.cos(t) * r, v + Math.sin(t) * r]; });
const ring = (r, n = 24) => arc(0, 0, r, 0, PI * 2, n);

/** A wheel with a coarse tire, its outside to +x. */
function wheel(k, r, w, n, deep = 0.06) {
  const h = w / 2, turn = [0, PI / 2, 0];
  k.add('rubber', turned([[-h * 0.84, r * 0.6], [-h, r * 0.72], [-h * 0.97, r * 0.89], [-h * 0.72, r * 0.965], [h * 0.72, r * 0.965], [h * 0.97, r * 0.89], [h, r * 0.72], [h * 0.84, r * 0.6]], { seg: 26, bevel: 0.006 }), [0, 0, 0], turn);
  for (let i = 0; i < n; i++) for (const s of SIDES) { const a = ((i + (s > 0 ? 0.5 : 0)) / n) * PI * 2; k.add('rubber', slab(h * 1.02, r * deep, r * 0.115, 0.2), [s * h * 0.47, Math.cos(a) * r * 0.972, Math.sin(a) * r * 0.972], [a, s * 0.22, 0]); }
  k.add('paint', turned([[-h * 0.78, 0], [-h * 0.78, r * 0.5], [-h * 0.84, r * 0.58], [-h * 0.84, r * 0.625], [h * 0.84, r * 0.625], [h * 0.84, r * 0.58], [h * 0.76, r * 0.55], [h * 0.12, r * 0.46], [h * 0.06, r * 0.26], [h * 0.5, r * 0.2], [h * 0.5, 0]], { seg: 20, bevel: 0.004 }), [0, 0, 0], turn);
  k.add('metal', turned([[h * 0.5, r * 0.15], [h * 0.95, r * 0.13], [h * 1.02, r * 0.09], [h * 1.02, 0]], { seg: 16, bevel: 0.004 }), [0, 0, 0], turn); for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; k.add('metal', rod(0, r * 0.05, r * 0.035, { seg: 6 }), [h * 0.08, Math.cos(a) * r * 0.34, Math.sin(a) * r * 0.34], turn); }
}
/** A steering wheel, facing up and back at whoever sits at it. */
const RIM = 0.205, TILT = -0.95; // TILT: how far it lies back, radians
function helm(k, [x, y, z], r = RIM) {
  k.add('rubber', prism(stroke(ring(r, 26), 0.026), 0.026, { axis: 'z', bevel: 0.008, round: 0.004 }), [x, y, z], [TILT, PI, 0, 'YXZ']); k.add('rubber', rod(-0.02, 0.03, 0.04, { seg: 14 }), [x, y, z], [TILT, PI, 0, 'YXZ']);
  for (let i = 0; i < 3; i++) { const a = PI / 2 + (i / 3) * PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r; k.add('metal', ...pole([x, y, z], [x + c, y + s * Math.cos(TILT), z - s * Math.sin(TILT)], 0.009, 6)); }
  k.add('metal', ...pole([x, y, z], [x, y - Math.cos(-TILT) * 0.5 - 0.02, z + 0.42], 0.02, 8));
}

// ── The truck: frame, cab and what is common to all three ─────────────────
export const TRUCK = { front: 2.0, rear: -1.72, axles: [2.0, -1.14, -2.3], r: 0.5, w: 0.27, floor: 1.2, back: -3.55, nose: 3.12, half: 1.13, cab: 1.0,
  /** Each wheel: [left, forward, whether it steers]. Behind there are two to a side, but the inner ones hardly show, and are only a dark round thing on the axle. */
  wheels: [[0.92, 2.0, 1], [-0.92, 2.0, 1], ...[-1.14, -2.3].flatMap((z) => SIDES.map((s) => [s * 0.985, z, 0]))] };
function chassis(k) {
  for (const s of SIDES) {
    k.add('metal', box(0.085, 0.2, 6.4, { bevel: 0.006 }), [s * 0.42, 0.84, -0.22]);
    for (const z of TRUCK.axles) { for (let i = 0; i < 3; i++) k.add('metal', slab(0.075, 0.018, 1.0 - i * 0.26), [s * 0.5, 0.62 - i * 0.022, z]); k.add('metal', slab(0.1, 0.16, 0.1), [s * 0.5, 0.64, z]); }
    // Mud flaps, the back lights, and steps up to the cab
    k.add('rubber', slab(0.56, 0.5, 0.014), [s * 0.86, 0.66, -3.05], [0.06, 0, 0]); k.add('metal', slab(0.58, 0.05, 0.03), [s * 0.86, 0.93, -3.04]); k.add('metal', box(0.22, 0.12, 0.05, { bevel: 0.006 }), [s * 0.86, 0.98, -3.5]); k.add('red', slab(0.085, 0.07, 0.012), [s * 0.91, 0.98, -3.531]); k.add('trim', slab(0.07, 0.07, 0.012), [s * 0.81, 0.98, -3.531]);
    k.add('metal', box(0.3, 0.03, 0.92, { bevel: 0.005 }), [s * 0.98, 0.62, 0.92]); for (const z of [0.56, 1.28]) k.add('metal', ...bar([s * 0.45, 0.76, z], [s * 0.98, 0.63, z], 0.05, 0.03));
  }
  for (const z of [-1.14, -2.3]) for (const s of SIDES) k.add('rubber', rod(-0.12, 0.12, 0.485, { seg: 20, bevel: 0.03 }), [s * 0.7, 0.5, z], [0, PI / 2, 0]);
  for (const z of [2.86, 1.2, 0.1, -0.7, -1.72, -2.8, -3.36]) k.add('metal', slab(0.86, 0.14, 0.07), [0, 0.84, z]);
  for (const z of TRUCK.axles) { k.add('metal', rod(-0.86, 0.86, 0.062, { seg: 12 }), [0, 0.5, z], [0, PI / 2, 0]); k.add('metal', turned([[-0.17, 0], [-0.17, 0.09], [-0.08, 0.17], [0.08, 0.17], [0.17, 0.09], [0.17, 0]], { seg: 16, bevel: 0.01 }), [0, 0.5, z]); }
  k.add('metal', ...pole([0, 0.72, 1.2], [0, 0.55, -1.0], 0.045)); k.add('metal', ...pole([0, 0.5, -1.3], [0, 0.5, -2.15], 0.04)); k.add('metal', box(0.42, 0.34, 0.6, { bevel: 0.02 }), [0, 0.74, 0.5]);
  // Between the wheels: fuel to the left, a tool chest and the batteries to the right, and the exhaust
  k.add('paint', rod(-0.42, 0.42, 0.235, { seg: 26, bevel: 0.02 }), [0.82, 0.72, -0.14]); for (const z of [-0.4, 0.12]) k.add('metal', turned([[-0.025, 0.236], [-0.025, 0.243], [0.025, 0.243], [0.025, 0.236]], { seg: 26 }), [0.82, 0.72, z]); k.add('metal', rod(0, 0.05, 0.045, { seg: 14 }), [0.92, 0.93, 0.08], [-PI / 2, 0.3, 0]);
  k.add('paint', box(0.4, 0.36, 0.82, { bevel: 0.012 }), [-0.84, 0.76, -0.14]); k.add('metal', slab(0.012, 0.3, 0.02), [-1.045, 0.76, -0.14]); for (const z of [-0.36, 0.08]) k.add('metal', slab(0.02, 0.06, 0.05), [-1.046, 0.82, z]);
  k.add('metal', rod(-0.36, 0.36, 0.1, { seg: 16, bevel: 0.012 }), [-0.36, 0.56, 0.62]); k.add('metal', ...pole([-0.36, 0.56, 0.3], [-1.12, 0.55, -0.62], 0.036));
  // The bumper, with its hooks and a tow rope
  k.add('paint', box(2.2, 0.22, 0.09, { bevel: 0.01 }), [0, 0.8, 3.08]); for (const s of SIDES) { k.add('metal', prism(stroke([[0, 0.02], [0.09, 0.03], [0.11, -0.03], [0.05, -0.05]], 0.034), 0.034, { bevel: 0.006 }), [s * 0.44, 0.82, 3.12]); k.add('metal', slab(0.12, 0.13, 0.02), [s * 0.44, 0.8, 3.13]); }
  for (let i = 0; i < 4; i++) k.add('rope', prism(stroke(ring(0.13 - i * 0.004, 18), 0.022), 0.022, { axis: 'z', bevel: 0.006 }), [0.02 + i * 0.012, 0.86, 3.15 + i * 0.016], [0.1 * i, 0, 0.3 * i]);
}
function cab(k) {
  // Floor, the wall to the engine, the seat and what the driver has in front of him
  k.add('metal', box(1.9, 0.05, 1.3, { bevel: 0.006 }), [0, 0.99, 0.96]); k.add('paint', box(1.98, 0.72, 0.05, { bevel: 0.01 }), [0, 1.3, 1.6]); k.add('metal', box(1.7, 0.2, 0.16, { bevel: 0.03 }), [0, 1.57, 1.5]); k.add('metal', box(0.4, 0.09, 0.03, { bevel: 0.006 }), [0.45, 1.6, 1.415], [-0.2, 0, 0]);
  k.add('seat', box(1.72, 0.15, 0.5, { bevel: 0.035, round: 0.05 }), [0, 1.4, 0.72]); k.add('metal', slab(1.6, 0.3, 0.42), [0, 1.17, 0.7]); k.add('seat', box(1.72, 0.52, 0.12, { bevel: 0.035, round: 0.045 }), [0, 1.74, 0.42], [-0.12, 0, 0]); helm(k, [0.45, 1.74, 1.24]); k.add('metal', ...pole([0.1, 1.0, 1.2], [0.06, 1.42, 1.08], 0.012)); k.add('rubber', rod(-0.02, 0.025, 0.026, { seg: 12 }), [0.06, 1.44, 1.08], [-PI / 2, 0, 0]);
  // The shell: back wall with its window, roof, and the posts either side of the glass
  k.add('paint', box(1.98, 0.72, 0.035, { bevel: 0.006 }), [0, 1.34, 0.3]); for (const s of SIDES) k.add('paint', box(0.52, 0.72, 0.035, { bevel: 0.006 }), [s * 0.73, 2.04, 0.3]); k.add('paint', slab(0.96, 0.12, 0.034), [0, 1.74, 0.3]); k.add('paint', slab(0.96, 0.16, 0.034), [0, 2.32, 0.3]);
  k.add('paint', prism([[0.26, 2.38], [1.44, 2.4], [1.56, 2.4], [1.52, 2.45], [1.34, 2.5], [0.5, 2.515], [0.27, 2.47]], 2.02, { bevel: 0.02, round: 0.05 })); k.add('paint', slab(1.92, 0.05, 0.05), [0, 1.66, 1.575]);
  for (const s of SIDES) {
    k.add('paint', ...bar([s * 0.95, 1.62, 1.57], [s * 0.95, 2.42, 1.45], 0.075, 0.07, { bevel: 0.01 })); k.add('paint', box(0.05, 1.42, 0.12, { bevel: 0.01 }), [s * 0.985, 1.69, 0.36]); k.add('paint', slab(0.05, 0.1, 1.2), [s * 0.985, 2.36, 0.94]); k.add('paint', box(0.05, 0.12, 1.3, { bevel: 0.01 }), [s * 0.985, 1.0, 0.95]);
    // The wing over the front wheel, the lamp on it with bars round, and a mirror on an arm
    k.add('paint', prism([...arc(2.0, 0.52, 0.72, 0.1, 1.05, 4), [2.2, 1.2], [1.72, 1.2], ...arc(2.0, 0.52, 0.72, 2.2, 3.0, 4), ...arc(2.0, 0.52, 0.66, 3.0, 2.2, 4), [1.76, 1.14], [2.2, 1.14], ...arc(2.0, 0.52, 0.66, 1.05, 0.1, 4)], 0.46, { bevel: 0.01, round: 0.01 }), [s * 0.84, 0, 0]);
    k.add('paint', box(0.03, 0.42, 1.2, { bevel: 0.006 }), [s * 0.62, 1.12, 2.24]); k.add('metal', turned([[-0.07, 0], [-0.07, 0.07], [0, 0.115], [0.035, 0.118], [0.035, 0.1]], { seg: 22, bevel: 0.005 }), [s * 0.84, 1.33, 2.62]); k.add('metal', ...pole([s * 0.84, 1.2, 2.6], [s * 0.84, 1.26, 2.6], 0.03)); k.add('lamp', turned([[0.02, 0.1], [0.04, 0.07], [0.048, 0]], { seg: 22 }), [s * 0.84, 1.33, 2.62]);
    for (const d of [-0.07, 0, 0.07]) k.add('metal', slab(0.012, 0.27, 0.012), [s * 0.84 + d, 1.33, 2.69]); for (const d of [-0.12, 0.12]) k.add('metal', slab(0.2, 0.014, 0.014), [s * 0.84, 1.33 + d, 2.69]); k.add('metal', ...pole([s * 0.95, 2.2, 1.5], [s * 1.2, 2.16, 1.6], 0.011, 6)); k.add('metal', ...pole([s * 0.95, 1.86, 1.55], [s * 1.2, 1.9, 1.6], 0.011, 6)); k.add('metal', box(0.15, 0.27, 0.022, { bevel: 0.006, round: 0.02 }), [s * 1.2, 2.03, 1.61]);
  }
  k.add('paint', slab(0.05, 0.76, 0.045), [0, 2.04, 1.51], [-0.15, 0, 0]);
  // The engine, which shows when the hood is gone, and the radiator behind its bars
  k.add('metal', box(0.5, 0.5, 0.86, { bevel: 0.03 }), [0, 1.14, 2.1]); k.add('metal', rod(-0.36, 0.36, 0.09, { seg: 16, bevel: 0.01 }), [0.05, 1.46, 2.1]); for (let i = 0; i < 4; i++) k.add('metal', rod(0, 0.2, 0.034, { seg: 10 }), [0.25, 1.2, 1.82 + i * 0.18], [0, PI / 2, 0]); k.add('metal', rod(-0.02, 0.02, 0.2, { seg: 20 }), [0, 1.22, 2.6]);
  k.add('metal', slab(0.98, 0.56, 0.05), [0, 1.24, 2.75]); k.add('bore', slab(1.0, 0.56, 0.01), [0, 1.27, 2.8]); k.add('paint', box(1.12, 0.09, 0.14, { bevel: 0.014 }), [0, 1.56, 2.82]); k.add('paint', box(1.12, 0.09, 0.14, { bevel: 0.014 }), [0, 0.98, 2.82]); for (const s of SIDES) k.add('paint', box(0.09, 0.66, 0.14, { bevel: 0.014 }), [s * 0.53, 1.27, 2.82]); for (let i = 0; i < 9; i++) k.add('paint', slab(0.03, 0.52, 0.05), [-0.4 + i * 0.1, 1.27, 2.86]);
}
/** The hood, in two halves that meet along the middle. */
function hood(k) {
  k.add('paint', prism([[-0.66, 1.16], [-0.66, 1.46], [-0.56, 1.6], [-0.1, 1.665], [0.1, 1.665], [0.56, 1.6], [0.66, 1.46], [0.66, 1.16], [0.635, 1.16], [0.635, 1.45], [0.545, 1.575], [0.1, 1.64], [-0.1, 1.64], [-0.545, 1.575], [-0.635, 1.45], [-0.635, 1.16]], 1.22, { axis: 'z', bevel: 0.006, round: 0.03 }), [0, 0, 2.2]);
  k.add('metal', slab(0.03, 0.014, 1.18), [0, 1.67, 2.2]); for (const s of SIDES) { for (let i = 0; i < 6; i++) k.add('metal', slab(0.008, 0.2, 0.032), [s * 0.662, 1.32, 1.84 + i * 0.1]); k.add('metal', slab(0.02, 0.05, 0.09), [s * 0.665, 1.2, 2.62]); }
}
/** A door of the cab, from its hinges back: x 0 is its own middle, z 0 the hinge. s: 1 for the left. */
function door(k, s) {
  k.add('paint', box(0.045, 0.62, 1.06, { bevel: 0.012, round: 0.03 }), [0, 1.36, -0.55]); k.add('paint', slab(0.03, 0.04, 1.04), [0, 2.29, -0.56]); k.add('paint', ...bar([0, 1.66, -0.05], [0, 2.3, -0.13], 0.03, 0.05)); k.add('paint', slab(0.03, 0.66, 0.05), [0, 1.98, -1.05]);
  k.add('metal', box(0.03, 0.03, 0.13, { bevel: 0.006 }), [s * 0.035, 1.52, -0.94]); for (const y of [1.18, 1.55]) k.add('metal', slab(0.05, 0.07, 0.05), [s * 0.014, y, -0.02]);
}
const HINGE = [0.99, 0, 1.53]; // where a door hangs, on the left
function panes(k) { k.add('glass', slab(0.9, 0.7, 0.008), [0.47, 2.03, 1.513], [-0.15, 0, 0]); k.add('glass', slab(0.9, 0.7, 0.008), [-0.47, 2.03, 1.513], [-0.15, 0, 0]); k.add('glass', slab(0.94, 0.46, 0.006), [0, 2.02, 0.3]); for (const s of SIDES) k.add('glass', slab(0.006, 0.24, 0.92), [s * 0.99, 1.79, 0.98]); }

// ── What the trucks have on the back ──────────────────────────────────────
/** A wooden floor on steel, with low sides. rail: how high the sides are. */
function bed(k, rail) {
  const { floor, back, half } = TRUCK, z0 = 0.16, long = z0 - back, mid = (z0 + back) / 2, any = rng(5);
  for (let i = 0; i < 9; i++) k.add('wood', slab(0.245, 0.036, long - 0.02 - any() * 0.02, 0.3 + any() * 0.3), [-1.0 + i * 0.25, floor - 0.02, mid + (any() - 0.5) * 0.02]); for (let i = 0; i < 7; i++) k.add('metal', slab(2.2, 0.09, 0.06), [0, floor - 0.085, back + 0.12 + i * 0.58]);
  for (const s of SIDES) {
    k.add('metal', box(0.045, 0.11, long, { bevel: 0.006 }), [s * half, floor - 0.04, mid]); for (let j = 0; j < Math.round(rail / 0.19); j++) k.add('wood', slab(0.03, 0.165, long - 0.05, 0.5), [s * (half - 0.005), floor + 0.13 + j * 0.19, mid]); for (let i = 0; i < 5; i++) k.add('metal', slab(0.05, rail + 0.06, 0.055), [s * (half + 0.02), floor + rail / 2 + 0.02, back + 0.1 + i * 0.88]);
  }
  for (let j = 0; j < Math.round(rail / 0.19); j++) k.add('wood', slab(2.2, 0.165, 0.03, 0.5), [0, floor + 0.13 + j * 0.19, z0]); k.add('metal', slab(2.26, 0.11, 0.05), [0, floor - 0.04, z0]); k.add('metal', slab(2.26, 0.11, 0.05), [0, floor - 0.04, back]);
}
/** Benches down both sides, the bows that the canvas goes over, and the canvas itself rolled up at the front. The tailgate hangs open. */
function benches(k) {
  const { floor, back, half } = TRUCK; bed(k, 0.57);
  for (const s of SIDES) { for (let i = 0; i < 3; i++) k.add('wood', slab(0.115, 0.03, 3.36, 0.5), [s * (half - 0.12 - i * 0.13), floor + 0.44, (0.02 + back) / 2]); for (let i = 0; i < 5; i++) k.add('metal', ...bar([s * (half - 0.03), floor + 0.42, back + 0.24 + i * 0.8], [s * (half - 0.36), floor, back + 0.24 + i * 0.8], 0.04, 0.03)); }
  for (let i = 0; i < 4; i++) { const z = 0.08 - i * 1.17, r = 0.32, w = half - 0.01, top = 2.62; k.add('metal', prism(stroke([[w, floor], [w, top - r], ...arc(w - r, top - r, r, 0, PI / 2, 4), ...arc(-w + r, top - r, r, PI / 2, PI, 4), [-w, floor]], 0.032), 0.032, { axis: 'z', bevel: 0.007, round: 0.006 }), [0, 0, z]); }
  // Rolled canvas over the front two bows, tied down
  const roll = (z0, z1, sag) => { k.add('cloth', prism([[-1.16, 2.28], [-1.14, 2.42], [-0.86, 2.655], [0, 2.67 - sag], [0.86, 2.655], [1.14, 2.42], [1.16, 2.28], [1.13, 2.28], [1.11, 2.41], [0.85, 2.63], [0, 2.645 - sag], [-0.85, 2.63], [-1.11, 2.41], [-1.13, 2.28]], z0 - z1, { axis: 'z', bevel: 0.008, round: 0.05 }), [0, 0, (z0 + z1) / 2]); };
  roll(0.12, -1.02, 0.015); for (const s of SIDES) { k.add('cloth', turned([[-0.6, 0], [-0.6, 0.07], [-0.45, 0.095], [-0.1, 0.085], [0.2, 0.1], [0.5, 0.088], [0.6, 0.065], [0.6, 0]], { seg: 14, bevel: 0.02 }), [s * 1.16, 2.24, -0.46]); for (const z of [-0.85, -0.35, 0.02]) k.add('rope', prism(stroke(ring(0.105, 12), 0.014), 0.014, { axis: 'z', bevel: 0.004 }), [s * 1.16, 2.24, z]); }
  k.add('cloth', turned([[-1.05, 0], [-1.05, 0.06], [-0.7, 0.09], [0, 0.08], [0.6, 0.095], [1.05, 0.06], [1.05, 0]], { seg: 14, bevel: 0.02 }), [0, 2.66, -1.08], [0, PI / 2, 0]);
  // The tailgate, down, with its step
  for (let j = 0; j < 3; j++) k.add('wood', slab(2.16, 0.165, 0.03, 0.5), [0, floor - 0.16 - j * 0.19, back - 0.06]); for (const s of [-0.95, 0, 0.95]) k.add('metal', slab(0.05, 0.6, 0.05), [s, floor - 0.34, back - 0.085]); k.add('metal', prism(stroke([[-0.24, 0.24], [-0.24, 0], [0.24, 0], [0.24, 0.24]], 0.03), 0.03, { axis: 'z', bevel: 0.006 }), [0.3, floor - 0.88, back - 0.07]);
  // Packs under the benches
  const any = rng(11); for (const [x, z] of [[0.86, -0.4], [-0.86, -1.2], [0.86, -2.4], [-0.86, -2.9]]) k.add('cloth', box(0.34, 0.27, 0.42, { bevel: 0.05, round: 0.07 }), [x, floor + 0.14, z], [0, any() * 0.4 - 0.2, 0]);
}
/** Crates and sacks under a tarp. Room for two at the tail. */
const CRATES = [[0.56, 0, -0.32, 0.98, 0.62, 0.8], [-0.5, 0, -0.34, 1.05, 0.62, 0.84], [0.5, 0, -1.2, 1.05, 0.56, 0.84], [-0.56, 0, -1.22, 0.96, 0.7, 0.8], [0.02, 0.62, -0.34, 1.3, 0.46, 0.74], [-0.46, 0.7, -1.2, 0.84, 0.4, 0.66], [0.5, 0, -2.02, 0.9, 0.5, 0.64]]; // [left, up from the floor, forward, how wide, tall and long]
function crate(k, x, y, z, w, h, l, mat = 'crate') {
  k.add(mat, box(w - 0.03, h - 0.03, l - 0.03, { bevel: 0.006 }), [x, y + h / 2, z]); for (const s of SIDES) for (const d of [-1, 0, 1]) { k.add(mat, slab(0.022, h, 0.085, 0.6), [x + s * (w / 2 - 0.004), y + h / 2, z + d * (l / 2 - 0.045)]); k.add(mat, slab(0.085, h, 0.022, 0.6), [x + d * (w / 2 - 0.045), y + h / 2, z + s * (l / 2 - 0.004)]); }
  for (const s of SIDES) for (const v of [0.05, h - 0.05]) { k.add(mat, slab(0.026, 0.09, l, 0.6), [x + s * (w / 2 - 0.002), y + v, z]); k.add(mat, slab(w, 0.09, 0.026, 0.6), [x, y + v, z + s * (l / 2 - 0.002)]); } k.add('metal', slab(0.1, 0.022, 0.02), [x, y + h * 0.62, z - l / 2 - 0.02]);
}
function stores(k) {
  const { floor, back, half } = TRUCK; bed(k, 0.76); CRATES.forEach(([x, y, z, w, h, l], i) => crate(k, x, floor + y, z, w, h, l, i % 3 === 1 ? 'paint' : 'crate'));
  // Steel ammunition boxes and a couple of sacks at the back
  for (const [x, y, z, t] of [[-0.5, 0, -1.86, 0.1], [-0.72, 0, -1.88, 0.02], [-0.6, 0.2, -1.88, 0.3], [-0.3, 0, -1.9, -0.08]]) { k.add('paint', box(0.17, 0.19, 0.3, { bevel: 0.006 }), [x, floor + 0.1 + y, z], [0, t, 0]); k.add('metal', slab(0.1, 0.014, 0.03), [x, floor + 0.205 + y, z], [0, t, 0]); }
  for (const s of SIDES) { for (let i = 0; i < 3; i++) k.add('wood', slab(0.11, 0.03, 1.1, 0.5), [s * (half - 0.12 - i * 0.12), floor + 0.44, back + 0.62]); for (const d of [0.12, 1.1]) k.add('metal', ...bar([s * (half - 0.03), floor + 0.42, back + d], [s * (half - 0.34), floor, back + d], 0.04, 0.03)); }
  for (let j = 0; j < 3; j++) k.add('wood', slab(2.16, 0.165, 0.03, 0.5), [0, floor - 0.16 - j * 0.19, back - 0.06]); for (const s of [-0.95, 0, 0.95]) k.add('metal', slab(0.05, 0.6, 0.05), [s, floor - 0.34, back - 0.085]);
  // Ropes over the top
  for (const z of [-0.14, -0.58, -1.36]) k.add('rope', ...bar([1.12, floor + 0.76, z], [0.6, floor + 1.16, z], 0.02, 0.02)), k.add('rope', ...bar([-1.12, floor + 0.76, z], [-0.62, floor + 1.16, z], 0.02, 0.02));
}
/** The tarp over the front of the load: apart from the rest, for it burns off first. */
function tarp(k) {
  const { floor } = TRUCK, g = new THREE.PlaneGeometry(2.36, 1.16, 26, 14), p = g.attributes.position, over = (x) => { const a = Math.abs(x); return a < 0.68 ? 1.11 : a < 1.1 ? 1.11 - (a - 0.68) * 0.72 : 0.807 - (a - 1.1) * 3.6; };
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getY(i), y = floor + over(x) + 0.018 * Math.sin(x * 9 + z * 5) + 0.014 * Math.sin(z * 17 - x * 4) - 0.03 * Math.abs(z) ** 3; p.setXYZ(i, Math.sign(x) * Math.min(Math.abs(x), 1.14 + 0.02 * Math.sin(z * 14)), y, -z - 0.42); }
  const f = g.toNonIndexed(), n = f.attributes.position.count, bake = new Float32Array(n * 2); for (let i = 0; i < n; i++) bake.set([0, 1], i * 2); f.deleteAttribute('uv'); f.setAttribute('aBake', new THREE.BufferAttribute(bake, 2)); f.computeVertexNormals(); const s = g.clone(); s.computeVertexNormals(); const from = s.toNonIndexed(); f.setAttribute('normal', from.attributes.normal); k.add('cloth', f);
}
/** The tank: long and oval, with a walk along the top, straps, and the valves in a box at the back. */
export const TANK = { y: 1.93, z: -1.66, rx: 1.06, ry: 0.68, long: 3.4 };
function tank(k) {
  const { y, z, rx, ry, long } = TANK, oval = (u, v, n = 30) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * PI * 2) * u, Math.sin((i / n) * PI * 2) * v]);
  k.add('paint', prism(oval(rx, ry), long - 0.12, { axis: 'z', bevel: 0.012, round: 0.001 }), [0, y, z]); for (const s of SIDES) { k.add('paint', prism(oval(rx * 0.965, ry * 0.95), 0.1, { axis: 'z', bevel: 0.04, round: 0.001 }), [0, y, z + s * (long / 2 - 0.04)]); k.add('paint', prism(oval(rx + 0.014, ry + 0.014), 0.05, { axis: 'z', bevel: 0.008, round: 0.001 }), [0, y, z + s * (long / 2 - 0.12)]); }
  for (const d of [-0.62, 0.58]) k.add('paint', prism(oval(rx + 0.012, ry + 0.012), 0.06, { axis: 'z', bevel: 0.006, round: 0.001 }), [0, y, z + d]);
  for (const s of SIDES) { k.add('red', slab(0.012, 0.17, long - 0.36, 0.5), [s * (rx + 0.001), y, z]); k.add('sign', slab(0.012, 0.42, 0.42, 0, true), [s * (rx + 0.006), y + 0.02, z - 0.02]); for (const d of [-1.2, -0.4, 0.4, 1.2]) k.add('metal', ...bar([s * 0.42, 0.94, z + d], [s * 0.72, y - ry * 0.7, z + d], 0.09, 0.06)); k.add('metal', box(0.09, 0.09, long, { bevel: 0.006 }), [s * 0.5, y - ry - 0.0, z]); }
  // The walk, the lids, a rail, and the ladder
  k.add('metal', slab(0.62, 0.03, long - 0.3), [0, y + ry + 0.035, z]); for (let i = 0; i < 12; i++) k.add('metal', slab(0.6, 0.014, 0.03), [0, y + ry + 0.056, z - 1.45 + i * 0.264]); for (const d of [-1.0, 0.05, 1.05]) { k.add('paint', turned([[0, 0.24], [0.08, 0.24], [0.1, 0.22], [0.13, 0.1], [0.13, 0]], { seg: 22, bevel: 0.008 }), [0, y + ry + 0.03, z + d], [-PI / 2, 0, 0]); k.add('metal', slab(0.06, 0.05, 0.3), [0, y + ry + 0.17, z + d]); }
  for (const s of SIDES) { k.add('metal', slab(0.03, 0.03, 0.03), [s * 0.36, y + ry, z]); k.add('metal', ...pole([s * 0.3, y + ry + 0.2, z - long / 2 + 0.2], [s * 0.3, y + ry + 0.2, z + long / 2 - 0.2], 0.014, 6)); for (const d of [-1.45, 0, 1.45]) k.add('metal', ...pole([s * 0.3, y + ry, z + d], [s * 0.3, y + ry + 0.2, z + d], 0.012, 6)); k.add('metal', ...pole([0.62 + s * 0.16, 1.0, -3.45], [0.4 + s * 0.16, y + ry + 0.06, -3.37], 0.014, 6)); }
  for (let i = 0; i < 6; i++) { const t = (i + 0.5) / 6; k.add('metal', ...pole([0.46 - 0.22 * t, 1.0 + 1.67 * t, -3.45 + 0.08 * t], [0.78 - 0.22 * t, 1.0 + 1.67 * t, -3.45 + 0.08 * t], 0.012, 6)); }
  k.add('paint', box(0.78, 0.5, 0.26, { bevel: 0.014 }), [-0.42, 1.18, -3.5]); for (const x of [-0.62, -0.42, -0.22]) { k.add('metal', rod(0, 0.07, 0.05, { seg: 16 }), [x, 1.12, -3.64], [0, PI, 0]); k.add('red', prism(stroke(ring(0.055, 12), 0.014), 0.014, { axis: 'z', bevel: 0.003 }), [x, 1.3, -3.66]); k.add('metal', rod(0, 0.05, 0.012, { seg: 8 }), [x, 1.3, -3.62], [0, PI, 0]); }
  // Its hoses along the sides, in troughs
  for (const s of SIDES) { k.add('metal', prism([[-0.12, -0.02], [0.12, -0.02], [0.12, 0.09], [0.105, 0.09], [0.105, 0], [-0.105, 0], [-0.105, 0.09], [-0.12, 0.09]], 2.9, { axis: 'z', bevel: 0.004 }), [s * 0.98, 1.2, z]); k.add('rubber', rod(-1.42, 1.42, 0.05, { seg: 12, bevel: 0.01 }), [s * 0.98 - 0.045, 1.26, z]); k.add('rubber', rod(-1.4, 1.36, 0.05, { seg: 12, bevel: 0.01 }), [s * 0.98 + 0.055, 1.26, z]); k.add('red', rod(0, 0.42, 0.075, { seg: 16, bevel: 0.02 }), [s * 0.78, 1.0, 0.1], [-PI / 2, 0, 0]); }
}

/** What is left of it: a trough with its edges bent out, and one end. */
function torn(k) {
  const { y, z, rx, ry, long } = TANK, n = 22, m = 20, wave = (u, s) => 1.5 + 0.34 * Math.sin(u * 11 + s * 2.1) + 0.22 * Math.sin(u * 23 + s * 5) - 0.5 * Math.exp(-((u - 0.6) ** 2) * 18), at = (i, j, thin) => { const u = i / n, t = (j / m) * 2 - 1, a = -PI / 2 + t * wave(u, Math.sign(t)), bent = 1 + 0.3 * Math.abs(t) ** 5 * (0.6 + 0.4 * Math.sin(u * 17 + Math.sign(t))), w = 1 - thin; return [Math.cos(a) * rx * w * bent, y + Math.sin(a) * ry * w * (0.92 + 0.08 * bent), z - long / 2 + 0.06 + (long - 0.12) * u]; };
  const skin = (thin, back) => { const pos = [], bake = []; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]; for (const [c, d] of back ? q.reverse() : q) { pos.push(...at(c, d, thin)); bake.push(d === 0 || d === m ? 1 : 0.1, 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aBake', new THREE.Float32BufferAttribute(bake, 2)); g.computeVertexNormals(); return g; };
  k.add('paint', skin(0, true)); k.add('metal', skin(0.012, false)); const end = [...arc(0, 0, 1, PI * 1.02, PI * 1.98, 14).map(([u, v]) => [u * rx * 0.97, v * ry * 0.97]), [0.8, 0.12], [0.5, -0.06], [0.22, 0.2], [-0.12, 0.02], [-0.4, 0.3], [-0.74, 0.1]]; k.add('paint', prism(end, 0.02, { axis: 'z', bevel: 0.004, round: 0.001 }), [0, y, z - long / 2 + 0.03], [0.1, 0, 0]);
  for (const s of SIDES) for (const d of [-1.2, -0.4, 0.4, 1.2]) k.add('metal', ...bar([s * 0.42, 0.94, z + d], [s * 0.72, y - ry * 0.7, z + d], 0.09, 0.06)); k.add('paint', box(0.78, 0.4, 0.2, { bevel: 0.014 }), [-0.42, 1.12, -3.5], [0.3, 0.1, 0.05]);
}

// ── The jeep ──────────────────────────────────────────────────────────────
export const JEEP = { front: 1.08, rear: -1.06, r: 0.38, w: 0.19, floor: 0.58, back: -1.62, nose: 1.78, half: 0.74, gun: [0, 1.72, -0.72], wheels: [[0.66, 1.08, 1], [-0.66, 1.08, 1], [0.66, -1.06, 0], [-0.66, -1.06, 0]] };
function tub(k) {
  const { floor, back, half } = JEEP;
  for (const s of SIDES) {
    k.add('metal', box(0.06, 0.12, 3.2, { bevel: 0.005 }), [s * 0.34, 0.5, 0.06]); for (const z of [JEEP.front, JEEP.rear]) { for (let i = 0; i < 2; i++) k.add('metal', slab(0.055, 0.014, 0.82 - i * 0.24), [s * 0.44, 0.42 - i * 0.018, z]); }
    // The side of the body: high at the back, cut down where they get in, round over the wheel
    k.add('paint', prism([[0.66, 0.46], [0.66, 1.0], [0.52, 1.04], [0.42, 1.0], [0.34, 0.76], [0.24, 0.7], [-0.16, 0.7], [-0.28, 0.76], [-0.4, 0.98], [-0.5, 1.02], [back, 1.02], [back, 0.5], ...arc(JEEP.rear, 0.42, 0.46, PI - 0.2, 0.1, 9).map(([a, b]) => [a, b]), [-0.56, 0.46]], 0.034, { bevel: 0.008, round: 0.02 }), [s * half, 0, 0]);
    k.add('paint', box(0.055, 0.035, 1.14, { bevel: 0.01 }), [s * half, 1.03, -1.06]); k.add('paint', box(0.24, 0.34, 0.98, { bevel: 0.014 }), [s * 0.61, 0.76, -1.1]);
    // Flat wings, lamps behind the grille's sides, a step
    k.add('paint', prism([[0.6, 0.62], [0.72, 0.86], [0.84, 0.89], [1.56, 0.87], [1.62, 0.8], [1.6, 0.77], [1.54, 0.83], [0.86, 0.85], [0.75, 0.82], [0.64, 0.6]], 0.36, { bevel: 0.008, round: 0.012 }), [s * 0.6, 0, 0]); k.add('paint', slab(0.02, 0.3, 0.98), [s * 0.43, 0.72, 1.14]); k.add('metal', box(0.13, 0.024, 0.62, { bevel: 0.005 }), [s * (half + 0.05), 0.46, 0.04]);
    k.add('metal', turned([[-0.05, 0], [-0.05, 0.05], [0, 0.088], [0.022, 0.09], [0.022, 0.078]], { seg: 20, bevel: 0.004 }), [s * 0.34, 0.86, 1.62]); k.add('lamp', turned([[0.014, 0.078], [0.028, 0.05], [0.034, 0]], { seg: 20 }), [s * 0.34, 0.86, 1.62]); k.add('red', slab(0.07, 0.05, 0.012), [s * 0.6, 0.74, back - 0.022]);
    // Two seats
    k.add('seat', box(0.44, 0.11, 0.44, { bevel: 0.03, round: 0.04 }), [s * 0.35, 0.88, -0.06]); k.add('metal', slab(0.38, 0.26, 0.34), [s * 0.35, 0.72, -0.06]); k.add('seat', box(0.44, 0.44, 0.09, { bevel: 0.03, round: 0.036 }), [s * 0.35, 1.14, -0.31], [-0.16, 0, 0]);
    // The windshield's frame
    k.add('paint', ...bar([s * 0.68, 1.03, 0.58], [s * 0.66, 1.52, 0.47], 0.042, 0.036, { bevel: 0.006 }));
  }
  k.add('paint', slab(1.34, 0.04, 0.036), [0, 1.52, 0.47]); k.add('paint', slab(1.36, 0.05, 0.036), [0, 1.07, 0.572]); k.add('paint', slab(0.03, 0.46, 0.03), [0, 1.29, 0.522], [-0.22, 0, 0]);
  k.add('paint', box(1.46, 0.04, 2.24, { bevel: 0.006 }), [0, floor - 0.03, -0.48]); k.add('metal', slab(0.8, 0.012, 1.2), [0, floor, -1.0]); k.add('paint', box(1.46, 0.5, 0.034, { bevel: 0.01 }), [0, 0.77, back]); k.add('paint', box(1.46, 0.52, 0.05, { bevel: 0.012 }), [0, 0.8, 0.66]); k.add('metal', box(1.36, 0.17, 0.07, { bevel: 0.02 }), [0, 0.95, 0.6]); helm(k, [0.35, 1.13, 0.36], 0.19);
  // Engine, grille with its slots, and the bumper
  k.add('metal', box(0.4, 0.36, 0.72, { bevel: 0.02 }), [0, 0.72, 1.12]); k.add('metal', rod(-0.26, 0.26, 0.07, { seg: 14 }), [0, 0.92, 1.1]); k.add('metal', slab(0.72, 0.36, 0.04), [0, 0.78, 1.55]); k.add('bore', slab(0.5, 0.36, 0.01), [0, 0.78, 1.585]);
  for (let i = 0; i <= 9; i++) k.add('paint', slab(0.026, 0.36, 0.03), [-0.25 + i * 0.0555, 0.78, 1.62]); for (const y of [0.985, 0.575]) k.add('paint', box(0.9, 0.055, 0.034, { bevel: 0.008 }), [0, y, 1.62]); for (const s of SIDES) k.add('paint', slab(0.05, 0.4, 0.03), [s * 0.425, 0.78, 1.62]);
  k.add('metal', box(1.42, 0.12, 0.06, { bevel: 0.008 }), [0, 0.52, 1.76]); for (const s of SIDES) k.add('metal', slab(0.06, 0.08, 0.2), [s * 0.34, 0.52, 1.66]); for (const z of [JEEP.front, JEEP.rear]) { k.add('metal', rod(-0.6, 0.6, 0.04, { seg: 10 }), [0, 0.38, z], [0, PI / 2, 0]); k.add('metal', turned([[-0.12, 0], [-0.12, 0.06], [-0.05, 0.12], [0.05, 0.12], [0.12, 0.06], [0.12, 0]], { seg: 14, bevel: 0.01 }), [0.1, 0.38, z]); }
  // What they carry: cans on the back, a spade and an axe on the side, ammunition for the gun, packs, and an aerial
  for (const x of [0.5]) { k.add('metal', box(0.34, 0.03, 0.18, { bevel: 0.004 }), [x, 0.66, back - 0.11]); k.add('paint', box(0.32, 0.44, 0.155, { bevel: 0.02, round: 0.035 }), [x, 0.9, back - 0.11]); k.add('metal', slab(0.36, 0.022, 0.012), [x, 0.94, back - 0.195]); for (const d of [-0.07, 0, 0.07]) k.add('paint', slab(0.018, 0.035, 0.1), [x + d, 1.13, back - 0.11]); }
  k.add('wood', ...pole([half + 0.04, 0.62, -0.5], [half + 0.04, 0.68, 0.34], 0.017, 8)); k.add('metal', box(0.02, 0.17, 0.24, { bevel: 0.005 }), [half + 0.04, 0.68, 0.45], [-0.05, 0, 0]); k.add('metal', ...pole([-0.62, 1.03, -1.55], [-0.66, 2.7, -1.72], 0.005, 5)); k.add('rubber', rod(0, 0.1, 0.022, { seg: 10 }), [-0.62, 1.0, -1.55], [-PI / 2, 0, 0]);
  for (const [x, z, t] of [[0.56, -0.86, 0.06], [0.58, -1.16, -0.04], [-0.57, -0.9, 0.1]]) { k.add('paint', box(0.15, 0.19, 0.28, { bevel: 0.006 }), [x, 1.03, z], [0, t, 0]); k.add('metal', slab(0.09, 0.014, 0.03), [x, 1.135, z], [0, t, 0]); } k.add('cloth', box(0.3, 0.24, 0.4, { bevel: 0.06, round: 0.08 }), [-0.58, 1.04, -1.32], [0, 0.2, 0]);
  // The post the gun stands on
  const [gx, gy, gz] = JEEP.gun; k.add('metal', turned([[0, 0.13], [0.02, 0.13], [0.03, 0.05], [0.4, 0.042], [gy - floor - 0.1, 0.038], [gy - floor - 0.1, 0]], { seg: 18, bevel: 0.005 }), [gx, floor, gz], [-PI / 2, 0, 0]); for (let i = 0; i < 3; i++) { const a = PI / 6 + (i / 3) * PI * 2; k.add('metal', ...pole([gx + Math.sin(a) * 0.24, floor, gz + Math.cos(a) * 0.24], [gx, floor + 0.46, gz], 0.016, 8)); }
}
function bonnet(k) { k.add('paint', prism([[-0.46, 0.94], [-0.45, 1.0], [-0.3, 1.045], [0.3, 1.045], [0.45, 1.0], [0.46, 0.94], [0.43, 0.94], [0.42, 0.985], [0.29, 1.025], [-0.29, 1.025], [-0.42, 0.985], [-0.43, 0.94]], 1.02, { axis: 'z', bevel: 0.006, round: 0.03 }), [0, 0, 1.13]); for (const s of SIDES) k.add('metal', slab(0.03, 0.03, 0.1), [s * 0.455, 0.93, 1.32]); k.add('trim', slab(0.3, 0.004, 0.09), [0, 1.0455, 1.1]); }
function shield(k) { k.add('glass', slab(0.62, 0.41, 0.007), [0.33, 1.295, 0.521], [-0.22, 0, 0]); k.add('glass', slab(0.62, 0.41, 0.007), [-0.33, 1.295, 0.521], [-0.22, 0, 0]); }
/** The machine gun, from the pin it swings on: +z is where it points. yoke: what turns with it, but doesn't tip. */
export const GUN = { muzzle: 1.16, grip: [0.078, 0.035, -0.45] };
function yoke(k) { k.add('metal', rod(-0.13, -0.05, 0.034, { seg: 14 }), [0, 0, 0], [-PI / 2, 0, 0]); for (const s of SIDES) k.add('metal', prism([[-0.05, -0.075], [0.05, -0.075], [0.03, 0.035], [-0.03, 0.035]], 0.014, { bevel: 0.003 }), [s * 0.072, 0, 0]); k.add('metal', slab(0.16, 0.02, 0.1), [0, -0.07, 0]); k.add('steel', rod(-0.09, 0.09, 0.013, { seg: 10 }), [0, 0, 0], [0, PI / 2, 0]); k.add('paint', box(0.13, 0.2, 0.3, { bevel: 0.006 }), [0.17, -0.02, 0.02]); k.add('metal', slab(0.1, 0.018, 0.22), [0.13, -0.11, 0.02]); }
function gun(k) {
  k.add('metal', box(0.088, 0.13, 0.62, { bevel: 0.006 }), [0, 0.035, -0.08]); k.add('metal', box(0.096, 0.03, 0.26, { bevel: 0.005 }), [0, 0.112, -0.06]); k.add('steel', slab(0.02, 0.02, 0.2), [-0.052, 0.05, -0.08]); k.add('steel', ...pole([-0.05, 0.05, 0.02], [-0.11, 0.05, 0.02], 0.011, 8));
  k.add('metal', turned([[0.22, 0], [0.22, 0.036], [0.6, 0.036], [0.62, 0.03], [0.62, 0]], { seg: 18, bevel: 0.003 }), [0, 0.035, 0]); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const a = (j / 6) * PI * 2 + (i % 2) * 0.5; k.add('bore', rod(0, 0.002, 0.0085, { seg: 8, bevel: 0.0003 }), [Math.cos(a) * 0.0352, 0.035 + Math.sin(a) * 0.0352, 0.26 + i * 0.058], [-a, PI / 2, 0, 'ZYX']); }
  k.add('steel', turned([[0.6, 0.018], [1.0, 0.0165], [1.01, 0.021], [GUN.muzzle, 0.025], [GUN.muzzle, 0.0115], [1.04, 0.0095], [1.04, 0]], { seg: 16, bevel: 0.0018 }), [0, 0.035, 0]); k.add('metal', slab(0.008, 0.05, 0.012), [0, 0.085, 0.6]); k.add('metal', slab(0.03, 0.05, 0.012), [0, 0.15, -0.2]);
  // Two upright grips at the back, and the thumb-piece between them
  k.add('metal', box(0.19, 0.1, 0.02, { bevel: 0.004 }), [0, 0.035, -0.395]); for (const s of SIDES) { k.add('wood', turned([[-0.055, 0], [-0.055, 0.014], [-0.02, 0.018], [0.03, 0.017], [0.055, 0.014], [0.055, 0]], { seg: 14, bevel: 0.003 }), [s * GUN.grip[0], GUN.grip[1], GUN.grip[2]], [-PI / 2, 0, 0]); for (const d of [-0.05, 0.05]) k.add('metal', slab(0.02, 0.012, 0.06), [s * GUN.grip[0], GUN.grip[1] + d, -0.425]); } k.add('steel', box(0.03, 0.05, 0.01, { bevel: 0.002 }), [0, 0.05, -0.415]);
  // The belt, up out of its box
  for (let i = 0; i < 9; i++) { const t = i / 8, a = t * 1.5; k.add('brass', rod(-0.055, 0.035, 0.0078, { seg: 7, bevel: 0.001 }), [0.055 + 0.11 * Math.sin(a), 0.075 - 0.07 * (1 - Math.cos(a)) + 0.03 * Math.sin(a * 2), 0.03]); k.add('steel', slab(0.02, 0.01, 0.03), [0.055 + 0.11 * Math.sin(a), 0.075 - 0.07 * (1 - Math.cos(a)) + 0.03 * Math.sin(a * 2), 0.0]); }
}

// ── Put together ──────────────────────────────────────────────────────────
/** What is painted on the side of the tank. */
let words = null;
function sign() {
  if (words) return words; const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), any = rng(8); x.fillStyle = '#4b4d38'; x.fillRect(0, 0, 256, 256); x.translate(128, 112); x.rotate(PI / 4); x.fillStyle = '#d8cfb4'; x.fillRect(-72, -72, 144, 144); x.fillStyle = '#8e2f1f'; x.fillRect(-64, -64, 128, 128); x.rotate(-PI / 4);
  x.fillStyle = '#e4dcc4'; x.beginPath(); x.moveTo(2, -58); x.bezierCurveTo(10, -30, 42, -16, 36, 14); x.bezierCurveTo(33, 32, 16, 38, 0, 38); x.bezierCurveTo(-20, 38, -38, 26, -36, 4); x.bezierCurveTo(-34, -10, -22, -16, -20, -34); x.bezierCurveTo(-10, -28, -8, -20, -8, -10); x.bezierCurveTo(2, -22, 6, -38, 2, -58); x.fill(); x.fillRect(-30, 46, 60, 6);
  x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#d8cfb4'; x.font = '700 42px "Barlow Condensed", "Arial Narrow", Impact, sans-serif'; x.textAlign = 'center'; x.fillText('FUEL', 128, 246); x.fillStyle = 'rgba(66,66,48,.9)'; for (let i = 0; i < 260; i++) { const r = any() ** 3 * 7 + 0.6; x.beginPath(); x.ellipse(any() * 256, any() * 256, r, r * (0.4 + any()), any() * 3, 0, 7); x.fill(); }
  words = new THREE.CanvasTexture(c); words.colorSpace = THREE.SRGBColorSpace; words.anisotropy = 8; return words;
}
const PARTS = {
  jeep: { tub: [tub], hood: [bonnet], glass: [shield], yoke: [yoke], gun: [gun] },
  carrier: { frame: [chassis, benches], cab: [cab], hood: [hood], doorL: [(k) => door(k, 1)], doorR: [(k) => door(k, -1)], glass: [panes] },
  supply: { frame: [chassis, stores], cab: [cab], hood: [hood], doorL: [(k) => door(k, 1)], doorR: [(k) => door(k, -1)], glass: [panes], tarp: [tarp] },
  fuel: { frame: [chassis], tank: [tank], torn: [torn], cab: [cab], hood: [hood], doorL: [(k) => door(k, 1)], doorR: [(k) => door(k, -1)], glass: [panes] },
}, SHAPES = {}, WHEELS = {}, SHARED = {};
function shapesOf(kind) { return (SHAPES[kind] ??= Object.fromEntries(Object.entries(PARTS[kind]).map(([name, fs]) => { const same = kind !== 'jeep' && !['frame', 'tarp', 'tank', 'torn'].includes(name), from = () => { const k = new Assembly(); for (const f of fs) f(k); return k.shapes(); }; return [name, same ? (SHARED[name] ??= from()) : from()]; }))); }
function wheelsOf(kind) { const small = kind === 'jeep', key = small ? 'small' : 'big'; return (WHEELS[key] ??= (() => { const k = new Assembly(); if (small) wheel(k, JEEP.r, JEEP.w, 26, 0.035); else wheel(k, TRUCK.r, TRUCK.w, 22); return k.shapes(); })()); }
const plainer = (g) => { const o = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) o.setAttribute(k, g.attributes[k]); if (g.index) o.setIndex(g.index); return lighter(mergeVertices(o, 1e-4), 0.01, { bend: 0.9 }); };
/** What years ago was a jeep: [{ g, at, turn }], in its own space, everything that burns having burnt. hulk.hood(): its hood, about its own middle. */
export function hulk() {
  const { tub, yoke } = shapesOf('jeep'), iron = ([name]) => ['paint', 'metal', 'steel'].includes(name), part = (s, more) => s.seen.filter(iron).map(([, g]) => ({ g: plainer(g), ...more })); // rust has eaten its finer edges
  return [...part(tub), ...part(yoke, { at: JEEP.gun, turn: [0.3, 1.9, 0] }), ...JEEP.wheels.flatMap(([x, z], i) => part(wheelsOf('jeep'), { at: [x, 0.29 + (i % 2) * 0.03, z], turn: [i * 1.3, i === 1 ? 0.35 : 0, 0] }))];
}
hulk.hood = () => { const g = mergeGeometries(shapesOf('jeep').hood.seen.filter(([n]) => ['paint', 'metal', 'steel'].includes(n)).map(([, g]) => plainer(g))); g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()); return g.translate(-c.x, -c.y, -c.z); };
export const PAINT = { jeep: 0x676b4b, carrier: 0x616650, supply: 0x6c6a50, fuel: 0x64664a };
/**
 * One of them: { object, parts: { name: Group }, wheels: InstancedMesh[] (one matrix for each of its wheels, in the same order as in TRUCK.wheels or JEEP.wheels; and `spare`, a wheel by itself), burn: { front, back }: how burnt it is, 0 to 1, burn.set(front, back) }.
 */
export function buildTruck(kind) {
  const jeep = kind === 'jeep', make = () => {
    const c = wearControls(0.66, 0.7, 0.42), w = (o) => weathered(c, { scale: 0.55, ...o });
    return { c, mats: { paint: w({ color: PAINT[kind], roughness: 0.78, under: 0x6b4a36 }), metal: w({ color: 0x34342f, roughness: 0.66, metalness: 0.4, under: 0x6d5a4a }), steel: w({ color: 0x5d5c57, roughness: 0.45, metalness: 0.85, under: 0x9a968d, chips: 0.5, scale: 1 }), rubber: w({ color: 0x1f1e1b, roughness: 0.95, underMetal: 0, under: 0x35332f, chips: 0.25 }), wood: w({ color: 0x6a5338, roughness: 0.88, underMetal: 0, under: 0x9a8260, chips: 0.8 }), crate: w({ color: 0x7c6a48, roughness: 0.88, underMetal: 0, under: 0xa58d62, chips: 0.8 }),
      seat: w({ color: 0x3b3a30, roughness: 0.9, underMetal: 0, under: 0x6d5f44, chips: 0.5, fabric: 0.6 }), cloth: w({ color: 0x6d6a50, roughness: 0.96, underMetal: 0, under: 0x5a5340, chips: 0.25, fabric: 1 }), rope: w({ color: 0x8b7a58, roughness: 0.95, underMetal: 0, under: 0x6d5f44, chips: 0.3, fabric: 1, scale: 1.4 }), red: w({ color: 0x7a2a1d, roughness: 0.7, under: 0x55402e }), trim: w({ color: 0xa79c78, roughness: 0.75, under: 0x55503a }), brass: w({ color: 0x9a7636, roughness: 0.4, metalness: 0.85, under: 0xc9a65c, chips: 0.4, scale: 1 }) } };
  };
  const front = make(), back = make(), glass = new THREE.MeshStandardMaterial({ color: 0x7f8f88, roughness: 0.16, metalness: 0, transparent: true, opacity: 0.24, depthWrite: false }), lamp = new THREE.MeshStandardMaterial({ color: 0xb9bdb0, roughness: 0.2, metalness: 0.2 }), bore = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1 }), plate = kind === 'fuel' ? new THREE.MeshStandardMaterial({ map: sign(), roughness: 0.8 }) : null;
  const more = { glass, lamp, bore, sign: plate }, object = new THREE.Group(), body = new THREE.Group(), set = shapesOf(kind), parts = {}, behind = new Set(['frame', 'tarp', 'yoke', 'gun', 'tank', 'torn']); object.name = kind; object.add(body);
  for (const [name, shape] of Object.entries(set)) { const g = assemble(shape, { ...(behind.has(name) ? back : front).mats, ...more }); g.name = name; parts[name] = g; if (name === 'glass') { g.remove(g.getObjectByName('shade')); g.children[0].renderOrder = 3; } body.add(g); }
  for (const [name, s] of [['doorL', 1], ['doorR', -1]]) if (parts[name]) parts[name].position.set(s * HINGE[0], HINGE[1], HINGE[2]);
  if (parts.yoke) { parts.yoke.position.set(...JEEP.gun); parts.gun.removeFromParent(); parts.yoke.add(parts.gun); }
  const at = jeep ? JEEP : TRUCK, tyre = wheelsOf(kind), wheels = tyre.seen.map(([name, g]) => { const m = new THREE.InstancedMesh(g, front.mats[name], at.wheels.length); m.receiveShadow = true; m.frustumCulled = false; object.add(m); return m; }), cast = new THREE.InstancedMesh(tyre.cast, new THREE.MeshBasicMaterial({ visible: false }), at.wheels.length); cast.name = 'shade'; cast.castShadow = true; cast.frustumCulled = false; object.add(cast); wheels.push(cast); for (const m of wheels) m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const spare = assemble(tyre, front.mats); spare.name = 'spare'; if (jeep) { spare.position.set(-0.24, 0.86, JEEP.back - 0.13); spare.rotation.y = PI / 2; body.add(spare); } else { spare.visible = false; body.add(spare); }
  const pale = lamp.color.clone(), dark = new THREE.Color(0x0c0b0a), white = new THREE.Color(1, 1, 1), burn = { front: 0, back: 0, set(a, b) { burn.front = front.c.uChar.value = a; burn.back = back.c.uChar.value = b; lamp.color.copy(pale).lerp(dark, a); plate?.color.copy(white).lerp(dark, b); } };
  return { kind, object, body, parts, wheels, spare, at, burn };
}
/** Where a driver's hands go on the wheel in front of him, in the vehicle's space: { p, bar (along the rim), palm }. s: 1 for his left. */
export function helmHold(jeep, s) { const [x, y, z] = jeep ? [0.35, 1.13, 0.36] : [0.45, 1.74, 1.24], r = jeep ? 0.19 : RIM, a = PI / 2 - s * 1.12, c = Math.cos(a), n = Math.sin(a), up = Math.cos(TILT), on = -Math.sin(TILT); return { p: [x + c * r, y + n * r * up, z + n * r * on], bar: [-n * s, c * up * s, c * on * s], palm: [-c * 0.45, -on * 0.7, up * 0.7] }; }
/** What comes off when one blows up: the middle of each part from where it is hung, and half its size, m. */
export const HELD = { truck: { hood: { mid: [0, 1.42, 2.2], half: [0.66, 0.2, 0.61] }, doorL: { mid: [0, 1.66, -0.55], half: [0.04, 0.64, 0.53] }, doorR: { mid: [0, 1.66, -0.55], half: [0.04, 0.64, 0.53] }, spare: { mid: [0, 0, 0], half: [0.14, 0.46, 0.46] } }, jeep: { hood: { mid: [0, 1.0, 1.13], half: [0.46, 0.06, 0.51] }, spare: { mid: [0, 0, 0], half: [0.1, 0.35, 0.35] } } };
