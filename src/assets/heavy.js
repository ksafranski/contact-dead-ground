// Weapons too heavy to carry, each dug in behind sandbags: a mortar and a howitzer. What they look like, how they are laid, and what is left of one that has been hit. Who fires them, and at what, is up to crew.js and battery.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Assembly, assemble, box, prism, rod, stroke, turned } from '../kit/hardsurface.js';
import { wearControls, weathered } from '../kit/materials.js';
import { clamp, rng, smooth } from '../kit/noise.js';
import { block, post } from '../kit/world.js';
import { HEAVY } from './combat.js';
import { shellPaint, shellShape } from './shells.js';

const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** A bar from one point to another, as something to add to an Assembly: [shape, where, turned how]. */
function bar(a, b, w, h, o) { const d = b.map((v, i) => v - a[i]), long = Math.hypot(...d); return [box(w, h, long, o), a.map((v, i) => v + d[i] / 2), [-Math.asin(d[1] / long), Math.atan2(d[0], d[2]), 0, 'YXZ']]; }
function pole(a, b, r, o) { const d = b.map((v, i) => v - a[i]), long = Math.hypot(...d); return [rod(0, long, r, o), a, [-Math.asin(d[1] / long), Math.atan2(d[0], d[2]), 0, 'YXZ']]; }

// ── Howitzer: an old field gun on two wheels, with its trails spread ───────
const WHEEL = [0.5, 1, -0.55]; // where the handwheel is that he has his hand on
const AXLE = 0.55, TRUNNION = 1.04, TRACK = 0.86, LONG = 2.42; // how high the axle and the barrel's pivot are, half the distance between the wheels, and from that pivot to the muzzle, m
function howitzer(base, top, cradle, barrel) {
  for (const s of [-1, 1]) {
    const x = s * TRACK, turn = [0, (s * PI) / 2, 0];
    base.add('rubber', turned([[-0.085, 0.405], [-0.098, 0.47], [-0.092, 0.525], [-0.06, 0.552], [0.06, 0.552], [0.092, 0.525], [0.098, 0.47], [0.085, 0.405]], { seg: 44, bevel: 0.006 }), [x, AXLE, 0], turn);
    for (let i = 0; i < 40; i++) { const a = (i / 40) * PI * 2; base.add('rubber', box(0.15, 0.012, 0.034, { bevel: 0.003 }), [x, AXLE + Math.cos(a) * 0.552, Math.sin(a) * 0.552], [a, 0, 0]); }
    base.add('paint', turned([[-0.07, 0], [-0.07, 0.12], [-0.02, 0.2], [-0.02, 0.33], [-0.075, 0.385], [-0.075, 0.418], [0.075, 0.418], [0.075, 0.385], [0.03, 0.35], [0.03, 0.2], [0.075, 0.13], [0.075, 0]], { seg: 40, bevel: 0.004 }), [x, AXLE, 0], turn);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2 + 0.2; base.add('bore', rod(0.0302, 0.034, 0.038, { seg: 16, bevel: 0.001 }), [x + s * 0.0005, AXLE + Math.cos(a) * 0.272, Math.sin(a) * 0.272], turn); }
    base.add('steel', turned([[0.07, 0.085], [0.12, 0.08], [0.15, 0.05], [0.15, 0]], { seg: 24, bevel: 0.004 }), [x, AXLE, 0], turn); for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; base.add('steel', rod(0.07, 0.092, 0.013, { seg: 6 }), [x, AXLE + Math.cos(a) * 0.108, Math.sin(a) * 0.108], turn); }
    // Trails: box beams, wide apart, with a spade dug in at the end of each
    const from = [s * 0.27, 0.6, -0.12], to = [s * 1.12, 0.17, -2.92], at = (u, y = 0) => from.map((v, i) => v + (to[i] - v) * u + (i === 1 ? y : 0));
    base.add('paint', ...bar(from, at(0.55), 0.13, 0.17, { bevel: 0.008 })); base.add('paint', ...bar(at(0.53), to, 0.112, 0.14, { bevel: 0.008 }));
    for (const u of [0.18, 0.52, 0.8]) base.add('metal', ...bar(at(u - 0.012), at(u + 0.012), 0.15, 0.185, { bevel: 0.004 }));
    base.add('paint', box(0.56, 0.4, 0.024, { bevel: 0.005 }), [s * 1.14, 0.06, -2.97], [0.28, s * 0.29, 0]); base.add('metal', box(0.4, 0.05, 0.05, { bevel: 0.006 }), [s * 1.14, 0.27, -2.95], [0, s * 0.29, 0]);
    base.add('steel', ...pole([s * 0.93, 0.4, -2.3], [s * 1.05, 0.34, -2.68], 0.013)); base.add('steel', ...pole(at(0.75, 0.05), [s * 0.93, 0.4, -2.3], 0.011)); base.add('steel', ...pole(at(0.9, 0.05), [s * 1.05, 0.34, -2.68], 0.011));
    // Rammer and shovel, strapped along them
    if (s > 0) base.add('wood', ...pole(at(0.12, 0.115), at(0.62, 0.105), 0.017)); else { base.add('wood', ...pole(at(0.2, 0.115), at(0.52, 0.105), 0.016)); base.add('metal', ...bar(at(0.53, 0.105), at(0.63, 0.1), 0.17, 0.012, { bevel: 0.003 })); }
  }
  base.add('metal', rod(-TRACK + 0.05, TRACK - 0.05, 0.05), [0, AXLE, 0], [0, PI / 2, 0]); base.add('paint', box(0.74, 0.17, 0.32, { bevel: 0.012 }), [0, 0.6, -0.05]); base.add('metal', turned([[0, 0], [0, 0.27], [0.05, 0.27], [0.05, 0]], { seg: 36, bevel: 0.006 }), [0, 0.68, -0.02], [-PI / 2, 0, 0]);
  // The upper carriage: two cheeks that hold the barrel, and the shield
  top.add('paint', box(0.52, 0.09, 0.62, { bevel: 0.01 }), [0, 0.775, -0.1]);
  for (const s of [-1, 1]) {
    top.add('paint', prism([[-0.38, 0.76], [0.2, 0.76], [0.13, 1.0], [0.085, 1.1], [-0.085, 1.1], [-0.14, 0.99]], 0.036, { bevel: 0.006, round: 0.03 }), [s * 0.21, 0, 0]); top.add('steel', rod(-0.03, 0.03, 0.062, { seg: 24 }), [s * 0.225, TRUNNION, 0], [0, PI / 2, 0]);
    top.add('metal', ...pole([s * 0.29, 0.84, 0.2], [s * 0.18, 1.0, 0.55], 0.034)); top.add('steel', ...pole([s * 0.18, 1.0, 0.55], [s * 0.15, 1.05, 0.7], 0.018));
    // The shield, leaning back, in an upper and a lower plate either side
    const plate = (pts) => prism(s > 0 ? pts : pts.map(([x, y]) => [-x, y]), 0.011, { axis: 'z', bevel: 0.0022, round: 0.02 }), lean = [-0.16, s * 0.13, 0], at = [0, 0.02, 0.4];
    top.add('paint', plate([[0.15, 0.62], [0.74, 0.62], [0.79, 0.95], [0.7, 1.36], [0.64, 1.42], [0.2, 1.46], [0.15, 1.4]]), at, lean); top.add('paint', plate([[0.12, 0.3], [0.62, 0.3], [0.68, 0.59], [0.12, 0.59]]), [0, 0.02, 0.38], [-0.05, s * 0.13, 0]);
    top.add('metal', plate([[0.144, 0.6], [0.176, 0.6], [0.176, 1.41], [0.144, 1.4]]), [0, 0.02, 0.41], lean); top.add('metal', plate([[0.16, 0.6], [0.75, 0.6], [0.75, 0.64], [0.16, 0.64]]), [0, 0.02, 0.409], lean);
    for (let i = 0; i < 7; i++) top.add('steel', rod(-0.002, 0.009, 0.0085, { seg: 10, bevel: 0.002 }), [s * (0.24 + i * 0.075) * Math.cos(0.13), 0.655, 0.505 - 0.0 + s * -s * (0.24 + i * 0.075) * Math.sin(0.13) - 0.095], lean);
    top.add('metal', ...pole([s * 0.24, 0.8, 0.05], [s * 0.5, 1.12, 0.3], 0.013));
  }
  // To the left, where the gunner is: two handwheels and the sight
  const wheel = (x, y, z, r, rot) => { const ring = Array.from({ length: 25 }, (_, i) => [Math.cos((i / 24) * PI * 2) * r, Math.sin((i / 24) * PI * 2) * r]); top.add('steel', prism(stroke(ring, 0.018), 0.018, { axis: 'z', bevel: 0.004, round: 0.004 }), [x, y, z], rot); for (let i = 0; i < 3; i++) top.add('steel', box(r * 1.9, 0.013, 0.008, { bevel: 0.002 }), [x, y, z], [rot[0], rot[1], (i / 3) * PI, 'YXZ']); top.add('wood', rod(0, 0.07, 0.013), [x, y, z], rot); };
  wheel(...WHEEL, 0.115, [0, PI / 2, 0]); wheel(0.34, 0.84, -0.12, 0.09, [0, PI / 2, 0]); top.add('metal', ...pole([0.15, WHEEL[1], WHEEL[2]], WHEEL, 0.015)); top.add('metal', ...pole([0.2, 0.84, -0.12], [0.34, 0.84, -0.12], 0.014));
  top.add('metal', ...bar([0.235, 1.06, -0.02], [0.33, 1.2, -0.06], 0.03, 0.03)); top.add('metal', box(0.062, 0.13, 0.07, { bevel: 0.006 }), [0.34, 1.23, -0.06]); top.add('rubber', turned([[-0.075, 0.017], [-0.075, 0.023], [-0.03, 0.02], [0, 0.017]], { seg: 20 }), [0.34, 1.26, -0.09]); top.add('steel', rod(0.03, 0.075, 0.018), [0.34, 1.26, -0.06]);
  // What the barrel slides in, from its pivot: a trough below, and the cylinder that brings it back above
  cradle.add('paint', prism([[-0.095, -0.2], [0.095, -0.2], [0.13, -0.15], [0.13, -0.06], [0.1, -0.06], [0.1, -0.12], [-0.1, -0.12], [-0.1, -0.06], [-0.13, -0.06], [-0.13, -0.15]], 1.85, { axis: 'z', bevel: 0.006 }), [0, 0, 0.26]); cradle.add('metal', rod(-0.42, 1.24, 0.052, { seg: 22 }), [0, 0.17, 0]); cradle.add('paint', box(0.16, 0.13, 0.1, { bevel: 0.012 }), [0, 0.14, 1.12]); cradle.add('paint', box(0.16, 0.13, 0.08, { bevel: 0.012 }), [0, 0.14, -0.28]);
  cradle.add('steel', rod(1.24, 1.27, 0.034), [0, 0.17, 0]); for (const z of [-0.5, 0.2, 0.95]) cradle.add('metal', box(0.275, 0.05, 0.05, { bevel: 0.006 }), [0, -0.07, z]);
  // The barrel, its breech and its brake
  barrel.add('paint', turned([[-0.62, 0], [-0.62, 0.115], [-0.36, 0.115], [-0.33, 0.1], [0.42, 0.093], [0.45, 0.083], [LONG - 0.32, 0.066], [LONG - 0.31, 0.074], [LONG - 0.27, 0.074], [LONG - 0.262, 0.098], [LONG - 0.012, 0.098], [LONG, 0.09], [LONG, 0.055], [LONG - 0.4, 0.055], [LONG - 0.4, 0]], { seg: 36, bevel: 0.005 }));
  barrel.add('bore', rod(LONG - 0.4, LONG - 0.398, 0.0548)); for (const s of [-1, 1]) for (const z of [0.2, 0.09]) barrel.add('bore', box(0.004, 0.092, 0.062, { bevel: 0.001 }), [s * 0.0972, 0, LONG - z]);
  barrel.add('metal', box(0.29, 0.27, 0.27, { bevel: 0.016 }), [0, 0, -0.7]); barrel.add('steel', box(0.13, 0.19, 0.06, { bevel: 0.006 }), [0.02, 0, -0.83]); barrel.add('steel', ...bar([-0.15, 0.06, -0.72], [-0.27, -0.05, -0.8], 0.022, 0.022)); barrel.add('wood', ...pole([-0.27, -0.05, -0.8], [-0.29, -0.13, -0.82], 0.016)); barrel.add('trim', turned([[1.3, 0.0745], [1.3, 0.0765], [1.36, 0.0762], [1.36, 0.0742]], { seg: 36, bevel: 0.0006 }));
}

// ── Mortar: a plate, a tube and two legs ──────────────────────────────────
const BALL = 0.085, TUBE = 1.22, COLLAR = 0.78; // how high its foot is, how long the tube is, and how far up that the legs hold it, m
function mortar(base, top, cradle, barrel, leg) {
  base.add('paint', turned([[-0.03, 0], [-0.03, 0.27], [0.012, 0.285], [0.02, 0.27], [0.02, 0.1], [0.05, 0.075], [0.05, 0]], { seg: 32, bevel: 0.004 }), [0, 0.005, 0], [-PI / 2, 0, 0]);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; base.add('paint', box(0.014, 0.05, 0.2, { bevel: 0.003 }), [Math.sin(a) * 0.16, 0.036, Math.cos(a) * 0.16], [0.1, a, 0]); } for (const s of [-1, 1]) base.add('steel', prism(stroke([[-0.05, 0], [-0.04, 0.055], [0.04, 0.055], [0.05, 0]], 0.012), 0.012, { bevel: 0.002, round: 0.002 }), [s * 0.235, 0.022, 0]);
  barrel.add('metal', turned([[-0.055, 0], [-0.05, 0.024], [-0.02, 0.032], [0.0, 0.026], [0.02, 0.044], [0.11, 0.05], [0.13, 0.0455], [TUBE - 0.03, 0.0455], [TUBE - 0.026, 0.05], [TUBE, 0.05], [TUBE, 0.0412], [TUBE - 0.34, 0.0412], [TUBE - 0.34, 0]], { seg: 32, bevel: 0.0025 })); barrel.add('bore', rod(TUBE - 0.34, TUBE - 0.338, 0.0411)); barrel.add('trim', turned([[0.98, 0.0454], [0.98, 0.0466], [1.0, 0.0466], [1.0, 0.0454]], { seg: 32, bevel: 0.0005 }));
  // The collar, its two springs, and the screw that moves it from side to side
  barrel.add('paint', turned([[COLLAR - 0.04, 0.045], [COLLAR - 0.036, 0.061], [COLLAR + 0.036, 0.061], [COLLAR + 0.04, 0.045]], { seg: 28, bevel: 0.004 })); barrel.add('paint', box(0.2, 0.03, 0.05, { bevel: 0.005 }), [0, -0.07, COLLAR]); for (const s of [-1, 1]) barrel.add('steel', rod(COLLAR - 0.12, COLLAR + 0.1, 0.017), [s * 0.074, -0.055, 0]);
  barrel.add('steel', rod(-0.17, 0.17, 0.011), [0, -0.1, COLLAR], [0, PI / 2, 0]); barrel.add('metal', turned([[0, 0], [0, 0.036], [0.016, 0.036], [0.016, 0]], { seg: 20 }), [0.17, -0.1, COLLAR], [0, PI / 2, 0]); barrel.add('wood', rod(0, 0.05, 0.009), [0.186, -0.075, COLLAR], [0, PI / 2, 0]);
  barrel.add('metal', ...bar([0.05, -0.04, COLLAR - 0.02], [0.125, 0.03, COLLAR - 0.02], 0.02, 0.02)); barrel.add('metal', box(0.045, 0.085, 0.06, { bevel: 0.005 }), [0.135, 0.06, COLLAR - 0.02]); barrel.add('rubber', turned([[-0.06, 0.013], [-0.06, 0.019], [-0.02, 0.016], [0, 0.013]], { seg: 18 }), [0.135, 0.09, COLLAR - 0.04]); barrel.add('steel', rod(0, 0.04, 0.0145), [0.135, 0.09, COLLAR - 0.02]);
  // One leg, 1 m long along +z; it is drawn out as far as it has to reach
  leg.add('paint', rod(0, 0.6, 0.019, { seg: 18 })); leg.add('steel', rod(0.6, 0.97, 0.0135, { seg: 16 })); leg.add('metal', turned([[0.565, 0.018], [0.565, 0.025], [0.62, 0.025], [0.62, 0.013]], { seg: 18 })); leg.add('metal', turned([[0.965, 0], [0.965, 0.036], [0.975, 0.036], [1.02, 0.006], [1.02, 0]], { seg: 18, bevel: 0.002 }));
}

// ── Sandbags ──────────────────────────────────────────────────────────────
function bag(seed) {
  const g = new THREE.SphereGeometry(1, 12, 7), p = g.attributes.position, r = rng(seed), P = (v, k) => Math.sign(v) * Math.abs(v) ** k, sag = (r() - 0.5) * 0.03, w = 0.9 + r() * 0.2;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), u = P(x, 0.55), pinch = 1 - 0.3 * Math.abs(u) ** 10; p.setXYZ(i, u * 0.302, P(y, 0.56) * 0.093 * pinch + sag * u * u + 0.006 * Math.sin(u * 7 + seed), P(z, 0.6) * 0.165 * w * (1 - 0.2 * Math.abs(u) ** 7)); }
  g.deleteAttribute('uv'); return g;
}
const TALL = 0.146; let sacks = null;
/** A ring of them round a pit. from, to: which part of the way round, radians from straight ahead. Returns the shape, in the pit's own space, and where each of the lowest lies. */
function ring({ r, from, to, courses, groundAt, x, z, yaw, seed = 1 }) {
  sacks ??= Array.from({ length: 5 }, (_, i) => bag(i * 13 + 5)); const list = [], low = [], any = rng(seed), q = new THREE.Quaternion(), e = new THREE.Euler(), m = new THREE.Matrix4(), y0 = groundAt(x, z), c = Math.cos(yaw), s = Math.sin(yaw);
  for (let k = 0; k < courses; k++) {
    const R = r - k * 0.03, n = Math.floor(((to - from) * R) / 0.545), step = (to - from) / n; for (let i = 0; i < n - (k % 2); i++) {
      if (k === courses - 1 && any() < 0.24) continue; const a = from + step * (i + 0.5 + (k % 2) / 2), u = Math.sin(a) * R + (any() - 0.5) * 0.04, v = Math.cos(a) * R + (any() - 0.5) * 0.04, g = groundAt(x + c * u + s * v, z - s * u + c * v) - y0;
      m.compose(V(u, g + 0.062 + k * TALL, v), q.setFromEuler(e.set((any() - 0.5) * 0.12, a + (any() - 0.5) * 0.16, (any() - 0.5) * 0.1, 'YXZ')), V(1 + any() * 0.05, 1, 1)); const b = sacks[Math.floor(any() * 5)].clone().applyMatrix4(m), n2 = b.attributes.position.count, bake = new Float32Array(n2 * 2); for (let j = 0; j < n2; j++) bake.set([0, clamp(0.32 + (b.attributes.position.getY(j) - g - k * TALL) * 4.6)], j * 2); b.setAttribute('aBake', new THREE.BufferAttribute(bake, 2)); list.push(b); if (!k) low.push([u, v, a, g]);
    }
  }
  const shape = mergeGeometries(list); shape.setAttribute('aRest', shape.attributes.position.clone()); return { shape, low, tall: courses * TALL };
}

// ── One of them ───────────────────────────────────────────────────────────
const SETS = { howitzer: ['base', 'top', 'cradle', 'barrel'], mortar: ['base', 'top', 'cradle', 'barrel', 'leg'] }, BUILD = { howitzer, mortar }, SHAPES = {};
function shapes(kind) { if (!SHAPES[kind]) { const kits = SETS[kind].map(() => new Assembly()); BUILD[kind](...kits); SHAPES[kind] = kits.map((k) => k.shapes()); } return SHAPES[kind]; }
/** Where whoever works it stands, in its own space [left, forward], as it is laid straight ahead. */
const SEAT = { howitzer: [0.97, -0.93], mortar: [0.42, -1.12] }, HOLDS = { howitzer: 8, mortar: 12 }; // HOLDS: how many rounds can be seen lying ready
const PIT = { howitzer: { r: 2.7, from: -1.72, to: 1.72, courses: 5 }, mortar: { r: 2.15, from: -2.45, to: 2.45, courses: 5 } };

/**
 * place: the map, for its `heavy`: [{ kind, at: [x, z] and yaw (the way it points) in the world, shells (how many rounds there are for it), tough (it can't be destroyed) }].
 * Returns { object, list, update, blast, reset }. Set `fx` to { flame, smoulder, boom(p) }.
 */
export function buildHeavy({ place, groundAt, world }) {
  const object = new THREE.Group(), list = (place.heavy ?? []).map(make); object.name = 'heavy'; for (const h of list) object.add(h.object); let fx = null, clock = 0;
  function make({ kind, at: [x, z], yaw = 0, shells = 12, tough = false }, index) {
    const controls = wearControls(0.62, 0.62, 0.25), sacks = wearControls(0.62, 0.62, 0.25), w = (o) => weathered(controls, { scale: 0.8, ...o }), mats = {
      paint: w({ color: 0x575a38, roughness: 0.7, under: 0x7b5a40 }), trim: w({ color: 0xa88a4a, roughness: 0.65 }), metal: w({ color: 0x3f403c, roughness: 0.55, metalness: 0.5, under: 0x8d8a84 }), steel: w({ color: 0x76736c, roughness: 0.42, metalness: 0.9, under: 0xaaa69d, chips: 0.5 }),
      rubber: w({ color: 0x24231f, roughness: 0.93, underMetal: 0, under: 0x35332f, chips: 0.4 }), wood: w({ color: 0x6b4d2e, roughness: 0.8, underMetal: 0, under: 0x9a7a52, chips: 0.6 }), bore: new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1 }), cloth: weathered(sacks, { color: 0x857a62, roughness: 0.95, underMetal: 0, under: 0x6d5f44, chips: 0.3, fabric: 1, scale: 0.7 }),
    };
    const all = new THREE.Group(), body = new THREE.Group(), parts = Object.fromEntries(SETS[kind].map((n, i) => [n, assemble(shapes(kind)[i], mats)])), y = groundAt(x, z), gun = HEAVY[kind], field = kind === 'howitzer'; all.position.set(x, y, z); all.rotation.y = yaw; all.add(body);
    // base stands still; top turns; swing tips up and down on it, and carries the cradle and the barrel, which kicks back
    const turning = new THREE.Group(), swing = new THREE.Group(), slide = new THREE.Group(), legs = []; body.add(parts.base, turning); turning.add(parts.top, swing); swing.position.y = field ? TRUNNION : BALL; swing.add(parts.cradle, slide); slide.add(parts.barrel);
    if (!field) for (const s of [-1, 1]) { const g = new THREE.Group(); g.add(s < 0 ? parts.leg : assemble(shapes(kind)[4], mats)); turning.add(g); legs.push([s, g]); }
    const pit = ring({ ...PIT[kind], groundAt, x, z, yaw, seed: 7 + index * 3 }), bags = new THREE.Mesh(pit.shape, mats.cloth); bags.castShadow = bags.receiveShadow = true; bags.name = 'bags'; all.add(bags);
    // Rounds lying ready: on a plank for the howitzer, standing in an open crate for the mortar
    const n = HOLDS[kind], ready = new THREE.InstancedMesh(shellShape(field ? 'round' : 'bomb'), shellPaint(), n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), any = rng(3 + index), store = new Assembly(), [sx, sz] = field ? [-1.5, -1.35] : [-0.95, -0.5], lie = groundAt(x + Math.cos(yaw) * sx + Math.sin(yaw) * sz, z - Math.sin(yaw) * sx + Math.cos(yaw) * sz) - y;
    if (field) { for (const d of [-0.26, 0.2]) store.add('wood', box(1.25, 0.05, 0.1, { bevel: 0.005 }), [sx, lie + 0.03, sz + d], [0, 0.05, 0]); } else { for (const d of [-0.17, 0.17]) store.add('wood', box(0.5, 0.2, 0.018, { bevel: 0.003 }), [sx, lie + 0.11, sz + d]); for (const d of [-0.25, 0.25]) store.add('wood', box(0.018, 0.2, 0.36, { bevel: 0.003 }), [sx + d, lie + 0.11, sz]); store.add('wood', box(0.5, 0.02, 0.34, { bevel: 0.003 }), [sx, lie + 0.02, sz]); store.add('wood', box(0.52, 0.018, 0.37, { bevel: 0.003 }), [sx - 0.36, lie + 0.12, sz + 0.06], [0.1, 0.3, 1.2]); }
    const kept = assemble(store.shapes(), mats); all.add(kept, ready); ready.castShadow = ready.receiveShadow = true;
    for (let i = 0; i < n; i++) { if (field) { const row = i < 5 ? 0 : 1, k = row ? i - 5 : i; m.compose(V(sx - 0.5 + k * 0.158 + row * 0.08 + (row ? 0 : 0), lie + 0.13 + row * 0.128, sz + 0.13 + (any() - 0.5) * 0.05), q.setFromEuler(new THREE.Euler(0, 0.05 + (any() - 0.5) * 0.05, any() * 6)), V(1, 1, 1)); } else m.compose(V(sx - 0.185 + (i % 4) * 0.123, lie + 0.245, sz - 0.11 + Math.floor(i / 4) * 0.11), q.setFromEuler(new THREE.Euler(-PI / 2 + (any() - 0.5) * 0.12, 0, any() * 6, 'YXZ')), V(1, 1, 1)); ready.setMatrixAt(i, m); }
    ready.computeBoundingSphere();
    // What can be walked into and shot at. trail: the leg next to the gunner
    const trail = [], c = Math.cos(yaw), s = Math.sin(yaw), out = (u, v) => [x + c * u + s * v, z - s * u + c * v], solids = pit.low.map(([u, v, a, g]) => { const [px, pz] = out(u, v); return block(px, pz, yaw + a, 0.29, 0.16, y + g - 0.3, y + g + pit.tall - 0.05, { soil: true }); });
    if (field) { for (const d of [-1, 1]) { const [px, pz] = out(d * TRACK, 0); solids.push(block(px, pz, yaw, 0.11, 0.54, y - 0.2, y + 1.08, { metal: true, heavy: true })); for (const u of [0.22, 0.5, 0.78]) { const [a, b] = out(d * (0.27 + 0.85 * u), -0.12 - 2.8 * u); solids.push(block(a, b, yaw - d * 0.29, 0.08, 0.42, y - 0.2, y + 0.68 - 0.42 * u, { metal: true, heavy: true })); if (d > 0) trail.push(solids.at(-1)); } } const [px, pz] = out(0, 0.32); solids.push(block(px, pz, yaw, 0.76, 0.1, y + 0.3, y + 1.44, { metal: true, heavy: true })); const [ax, az] = out(0, -0.35); solids.push(block(ax, az, yaw, 0.26, 0.6, y + 0.3, y + 1.15, { metal: true, heavy: true })); } else { const [px, pz] = out(0, 0.12); solids.push(post(px, pz, 0.28, y - 0.2, y + 0.9, { metal: true, heavy: true })); }
    { const [px, pz] = out(sx, sz); solids.push(block(px, pz, yaw, field ? 0.6 : 0.27, field ? 0.42 : 0.2, y + lie - 0.2, y + lie + 0.3, { wood: true })); }
    for (const o of solids) world.add(o);
    for (const o of [parts.base, bags, kept]) o.traverse((k) => { if (k.castShadow) k.layers.enable(1); });
    const pt = { kind, index, gun, tough, object: all, p: all.position, yaw, most: shells, bearing: 0, lift: field ? 0.06 : 1.1, shells, hurt: 0, broken: false, kick: 9, drop: null, owner: null, solids, smoke: 0,
      /** Points it: bearing from the way it was set up, + to the left, and how far up, radians. */
      lay(bearing, lift) {
        pt.bearing = clamp(bearing, -gun.wide, gun.wide); pt.lift = lift; turning.rotation.y = pt.bearing; swing.rotation.x = -lift;
        if (!field) { const cy = BALL + COLLAR * Math.sin(lift) - 0.07 * Math.cos(lift), cz = COLLAR * Math.cos(lift) + 0.07 * Math.sin(lift); for (const [side, g] of legs) { const from = V(side * 0.09, cy, cz), to = V(side * 0.34, 0.02, 0.72), d = to.clone().sub(from), long = d.length(); g.position.copy(from); g.quaternion.setFromUnitVectors(V(0, 0, 1), d.divideScalar(long)); g.scale.set(1, 1, long); } }
      },
      /** The end of the barrel, and which way it points, in the world. */
      muzzle() { all.updateMatrixWorld(true); const dir = V(0, 0, 1).transformDirection(swing.matrixWorld); return { from: V(0, 0, field ? LONG + 0.02 : TUBE + 0.02).applyMatrix4(swing.matrixWorld), dir }; },
      /** Where to stand to work it: x, z in the world, and which way it faces. Beside the howitzer, whose wheels and legs stand still as its barrel turns; round with the mortar. */
      seat() { const a = yaw + pt.bearing, t = field ? yaw : a, [u, v] = SEAT[kind], k = Math.cos(t), l = Math.sin(t); return { x: x + k * u + l * v, z: z - l * u + k * v, yaw: a }; },
      /** The handwheel he works it by, for his right hand: over the top of the rim. The mortar's are out of his reach. */
      grip() { if (!field) return null; turning.updateWorldMatrix(true, false); return { side: -1, p: V(WHEEL[0], WHEEL[1] + 0.12, WHEEL[2]).applyMatrix4(turning.matrixWorld), q: turning.getWorldQuaternion(new THREE.Quaternion()), bar: V(0.4, 0, 0.9), palm: V(-0.2, -1, 0.1) }; },
      /** Whether he may step over its leg, which he has to if he comes to it from behind. */
      open(yes) { for (const o of trail) o.fence = yes ? -1e3 : undefined; },
      /** It has gone off. */
      fired() { pt.kick = 0; }, slide, ready, controls, sacks, body, swing,
    };
    pt.lay(0, pt.lift); return pt;
  }
  function wreck(h) {
    h.broken = true; h.shells = 0; h.controls.uChar.value = 1; h.sacks.uChar.value = 0.3; h.lay(h.bearing + 0.12, h.kind === 'howitzer' ? -0.13 : 0.5); h.body.rotation.set(0.05, 0, h.index % 2 ? 0.13 : -0.13); h.body.position.y = -0.06; h.ready.count = 0; h.smoke = 14;
  }
  return {
    object, list, get fx() { return fx; }, set fx(f) { fx = f; },
    /** An explosion, and who set it off. Says which of them it has put out of action. */
    blast(p, power = 1, by = null) {
      const gone = []; for (const h of list) {
        if (h.broken || h.tough) continue; const d = Math.max(0, h.p.clone().setY(h.p.y + 0.7).distanceTo(p) - 0.9), reach = 1.6 + 1.9 * Math.cbrt(power); if (d > reach) continue; h.hurt += power * (1 - d / reach) * 1.25; if (h.hurt < 1) continue; h.cook = h.shells ? 0.35 : 0; h.by = by; wreck(h); gone.push(h);
      } return gone;
    },
    update(dt) {
      clock += dt; for (const h of list) {
        h.kick += dt; const x = h.kick, back = h.kind === 'howitzer' ? 0.46 * (x < 0.07 ? x / 0.07 : 1 - smooth(0.12, 1.15, x)) : 0.03 * (x < 0.04 ? x / 0.04 : 1 - smooth(0.05, 0.25, x)); h.slide.position.z = x < 1.3 ? -back : 0; if (h.kind === 'howitzer' && !h.broken) h.body.rotation.x = x < 0.5 ? -0.012 * Math.sin((x / 0.5) * PI) : 0;
        const n = Math.min(h.ready.instanceMatrix.count, h.shells); if (h.ready.count !== n) h.ready.count = n;
        if (h.cook > 0 && (h.cook -= dt) <= 0) fx?.fuel(h.p.clone().add(V(0, 1.75, 0)), h.by); // its shells go up with it, above the gun, or it would shelter its own crew
        if (h.smoke > 0) { h.smoke -= dt; if (Math.floor(clock * 3) !== Math.floor((clock - dt) * 3)) fx?.smoulder?.(h.p.clone().add(V((Math.random() - 0.5) * 0.8, 0.8, (Math.random() - 0.5) * 0.8))); }
      }
    },
    reset() { for (const h of list) { h.open(false); Object.assign(h, { broken: false, hurt: 0, shells: h.most, kick: 9, smoke: 0, cook: 0, owner: null }); h.controls.uChar.value = h.sacks.uChar.value = 0; h.body.rotation.set(0, 0, 0); h.body.position.y = 0; h.lay(0, h.kind === 'howitzer' ? 0.06 : 1.1); } },
  };
}
