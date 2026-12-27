// Weapons too heavy to carry, each dug in behind sandbags: a mortar, a howitzer and a machine gun. What they look like, how they are laid, and what is left of one that has been hit. Who fires them, and at what, is up to crew.js and battery.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Assembly, assemble, box, prism, rod, stroke, turned } from '../kit/hardsurface.js';
import { wearControls, weathered } from '../kit/materials.js';
import { clamp, lerp, rng, smooth } from '../kit/noise.js';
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

// ── Machine gun: belt-fed, on a post with three legs. It turns the whole way round ──
const PIN = 1.33, BORE = 0.075, NOSE = 1.3, SPADE = [0.112, 0.068, -0.6]; // how high the pin is that it swings on, how far above that the barrel is, from there to the muzzle, and where its two grips are, m
const LINK = 0.0245, BELT = new THREE.CatmullRomCurve3([[0.228, -0.09, 0], [0.222, 0.0, 0], [0.2, 0.082, 0], [0.155, 0.125, 0], [0.1, 0.112, 0], [0.052, 0.086, 0]].map((a) => V(...a))); // from one round to the next, and the way they go: up out of the can and over into the side of the gun
function machinegun(base, top, cradle, barrel) {
  // The post, its legs and their feet, and a brace to each
  base.add('metal', turned([[0.3, 0], [0.3, 0.036], [0.36, 0.044], [0.78, 0.044], [0.8, 0.066], [0.94, 0.066], [0.96, 0.048], [PIN - 0.2, 0.046], [PIN - 0.19, 0.058], [PIN - 0.13, 0.058], [PIN - 0.125, 0]], { seg: 28, bevel: 0.004 }), [0, 0, 0], [-PI / 2, 0, 0]);
  base.add('steel', ...pole([-0.05, PIN - 0.16, 0], [-0.12, PIN - 0.18, -0.02], 0.009)); base.add('metal', rod(-0.012, 0.012, 0.019, { seg: 14 }), [-0.125, PIN - 0.18, -0.02], [0, PI / 2, 0]);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2, at = (r, y, u = 0) => [Math.sin(a) * r + Math.cos(a) * u, y, Math.cos(a) * r - Math.sin(a) * u]; for (const u of [-0.026, 0.026]) base.add('paint', ...bar(at(0.05, 0.92, u), at(0.11, 0.82, u), 0.012, 0.07, { bevel: 0.002 }));
    base.add('paint', ...pole(at(0.075, 0.87), at(0.36, 0.42), 0.024, { seg: 18 })); base.add('metal', ...pole(at(0.335, 0.46), at(0.365, 0.413), 0.029, { seg: 18 })); base.add('paint', ...pole(at(0.36, 0.42), at(0.6, 0.045), 0.0185, { seg: 16 })); base.add('metal', ...pole(at(0.04, 0.34), at(0.345, 0.435), 0.0105, { seg: 12 }));
    base.add('metal', box(0.13, 0.016, 0.15, { bevel: 0.004 }), at(0.615, 0.02), [0, a, 0]); base.add('metal', prism([[-0.05, 0.02], [0.05, 0.02], [0.012, 0.085], [-0.018, 0.085]], 0.012, { bevel: 0.002 }), at(0.605, 0), [0, a, 0]); base.add('steel', rod(-0.03, 0.03, 0.007, { seg: 10 }), at(0.086, 0.855), [0, a + PI / 2, 0]);
  }
  // The fork it lies in
  top.add('metal', rod(-0.135, -0.075, 0.034, { seg: 22 }), [0, 0, 0], [-PI / 2, 0, 0]); top.add('metal', box(0.19, 0.022, 0.12, { bevel: 0.004 }), [0, -0.078, 0]);
  for (const s of [-1, 1]) { top.add('metal', prism([[-0.058, -0.085], [0.058, -0.085], [0.036, 0.034], [-0.036, 0.034]], 0.014, { bevel: 0.003, round: 0.012 }), [s * 0.088, 0, 0]); top.add('steel', rod(0, 0.016, 0.02, { seg: 6 }), [s * 0.094, 0, 0], [0, (s * PI) / 2, 0]); }
  // The body, square and plain, with its lid, the sight, and the handle that cocks it on the right
  cradle.add('metal', box(0.098, 0.15, 0.66, { bevel: 0.005 }), [0, 0.055, -0.17]); cradle.add('metal', box(0.126, 0.05, 0.2, { bevel: 0.004 }), [0, -0.01, 0.0]); cradle.add('metal', prism([[-0.36, 0.13], [0.15, 0.13], [0.15, 0.148], [0.11, 0.166], [-0.32, 0.166], [-0.36, 0.152]], 0.104, { bevel: 0.004, round: 0.008 }));
  for (const z of [-0.26, -0.2, -0.14]) cradle.add('metal', box(0.07, 0.006, 0.02, { bevel: 0.002 }), [0, 0.168, z]); cradle.add('steel', rod(-0.06, 0.06, 0.009, { seg: 12 }), [0, 0.142, 0.15], [0, PI / 2, 0]); cradle.add('steel', box(0.034, 0.012, 0.04, { bevel: 0.002 }), [0, 0.172, -0.33]);
  for (const s of [-1, 1]) { cradle.add('metal', box(0.007, 0.066, 0.36, { bevel: 0.002 }), [s * 0.051, 0.062, -0.27]); for (const [y, z] of [[0.115, -0.46], [0.0, -0.46], [0.115, -0.3], [0.0, -0.3], [0.0, -0.14], [0.115, 0.13], [0.0, 0.13]]) cradle.add('steel', rod(0.047, 0.0525, 0.0062, { seg: 10, bevel: 0.0014 }), [0, y, z], [0, (s * PI) / 2, 0]); }
  cradle.add('bore', box(0.004, 0.012, 0.25, { bevel: 0.0005 }), [-0.054, 0.062, -0.2]); cradle.add('steel', ...pole([-0.052, 0.062, -0.1], [-0.13, 0.062, -0.1], 0.0105)); cradle.add('metal', rod(-0.012, 0.012, 0.016, { seg: 14 }), [-0.128, 0.062, -0.1], [0, PI / 2, 0]); cradle.add('bore', box(0.004, 0.05, 0.13, { bevel: 0.0005 }), [0.0535, 0.09, 0]); cradle.add('metal', box(0.03, 0.01, 0.15, { bevel: 0.002 }), [0.064, 0.058, 0]);
  cradle.add('metal', box(0.052, 0.012, 0.075, { bevel: 0.002 }), [0, 0.158, -0.4]); cradle.add('steel', prism(stroke([[-0.021, 0], [-0.021, 0.075], [0.021, 0.075], [0.021, 0]], 0.006), 0.004, { axis: 'z', bevel: 0.0008 }), [0, 0.169, -0.43], [1.5, 0, 0]); cradle.add('steel', box(0.04, 0.007, 0.012, { bevel: 0.001 }), [0, 0.172, -0.39]); for (const s of [-1, 1]) cradle.add('metal', box(0.005, 0.02, 0.03, { bevel: 0.001 }), [s * 0.026, 0.172, -0.425]); // the leaf of the sight lies folded down, out of his way
  // At the back: a plate, two upright grips between two arms each, and the trigger for his thumbs between them
  cradle.add('metal', box(0.108, 0.156, 0.022, { bevel: 0.004 }), [0, 0.055, -0.505]); cradle.add('steel', turned([[-0.585, 0], [-0.585, 0.02], [-0.575, 0.026], [-0.515, 0.026], [-0.51, 0.033], [-0.505, 0.033]], { seg: 22, bevel: 0.002 }), [0, 0.02, 0]); const [gx, gy, gz] = SPADE;
  for (const s of [-1, 1]) {
    cradle.add('wood', turned([[-0.058, 0], [-0.058, 0.0135], [-0.03, 0.0172], [0.008, 0.0182], [0.04, 0.0162], [0.058, 0.0135], [0.058, 0]], { seg: 18, bevel: 0.002 }), [s * gx, gy, gz], [-PI / 2, 0, 0]); cradle.add('steel', rod(-0.074, 0.074, 0.006, { seg: 10 }), [s * gx, gy, gz], [-PI / 2, 0, 0]);
    for (const d of [-0.066, 0.066]) cradle.add('metal', ...bar([s * gx, gy + d, gz - 0.012], [s * 0.036, gy + d * 0.8, -0.505], 0.024, 0.011, { bevel: 0.002 }));
  }
  cradle.add('steel', prism([[-0.034, -0.02], [-0.01, -0.012], [0.01, -0.012], [0.034, -0.02], [0.04, 0.012], [0.012, 0.024], [-0.012, 0.024], [-0.04, 0.012]], 0.008, { axis: 'z', bevel: 0.0015 }), [0, 0.098, -0.545], [-0.2, 0, 0]); cradle.add('steel', rod(-0.03, 0.03, 0.007, { seg: 10 }), [0, 0.098, -0.525]);
  // The jacket the barrel slides in, with holes to let the heat out, and a bracket under it
  cradle.add('metal', turned([[0.14, 0], [0.14, 0.052], [0.2, 0.052], [0.21, 0.043], [0.5, 0.043], [0.51, 0.047], [0.54, 0.047], [0.545, 0.0265], [0.5, 0.0265], [0.5, 0]], { seg: 30, bevel: 0.0025 }), [0, BORE, 0]);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 8; j++) { const a = ((j + (i % 2) / 2) / 8) * PI * 2; cradle.add('bore', rod(0.0422, 0.0435, 0.0105, { seg: 12, bevel: 0.0003 }), [0, BORE, 0.24 + i * 0.046], [-a, PI / 2, 0, 'ZYX']); }
  cradle.add('metal', box(0.012, 0.035, 0.026, { bevel: 0.002 }), [0, BORE + 0.056, 0.525]); cradle.add('steel', box(0.004, 0.034, 0.012, { bevel: 0.0008 }), [0, BORE + 0.082, 0.525]); for (const s of [-1, 1]) cradle.add('metal', box(0.005, 0.044, 0.014, { bevel: 0.001 }), [s * 0.014, BORE + 0.08, 0.525]);
  // The can on its tray, with the lid laid back
  cradle.add('metal', ...bar([0.06, -0.075, 0.09], [0.3, -0.232, 0.09], 0.024, 0.012, { bevel: 0.002 })); cradle.add('metal', ...bar([0.06, -0.075, -0.09], [0.3, -0.232, -0.09], 0.024, 0.012, { bevel: 0.002 })); cradle.add('metal', box(0.19, 0.01, 0.3, { bevel: 0.002 }), [0.225, -0.236, 0]);
  for (const [x, z, w, l] of [[0.15, 0, 0.006, 0.296], [0.306, 0, 0.006, 0.296], [0.228, 0.145, 0.15, 0.006], [0.228, -0.145, 0.15, 0.006]]) cradle.add('paint', box(w, 0.188, l, { bevel: 0.0014 }), [x, -0.135, z]); cradle.add('paint', box(0.15, 0.006, 0.29, { bevel: 0.0014 }), [0.228, -0.226, 0]); cradle.add('bore', box(0.148, 0.004, 0.286, { bevel: 0.0005 }), [0.228, -0.14, 0]);
  for (const y of [-0.09, -0.18]) cradle.add('paint', box(0.004, 0.009, 0.26, { bevel: 0.001 }), [0.31, y, 0]); cradle.add('trim', box(0.0016, 0.02, 0.11, { bevel: 0.0003 }), [0.3098, -0.135, 0]); cradle.add('paint', box(0.16, 0.008, 0.304, { bevel: 0.002 }), [0.334, -0.115, 0], [0, 0, -1.72]); cradle.add('steel', box(0.03, 0.05, 0.006, { bevel: 0.001 }), [0.228, -0.08, 0.151]);
  // The barrel, a handle to carry it by, and the cone at its end
  barrel.add('steel', turned([[0.3, 0], [0.3, 0.024], [0.62, 0.0235], [0.66, 0.0205], [NOSE - 0.2, 0.0172], [NOSE - 0.195, 0.0225], [NOSE - 0.15, 0.0225], [NOSE - 0.14, 0.019], [NOSE, 0.031], [NOSE, 0.0275], [NOSE - 0.13, 0.0085], [NOSE - 0.2, 0.0085], [NOSE - 0.2, 0]], { seg: 26, bevel: 0.0016 }), [0, BORE, 0]); barrel.add('bore', rod(NOSE - 0.128, NOSE - 0.126, 0.0088, { seg: 14 }), [0, BORE, 0]);
  barrel.add('metal', turned([[0.6, 0.022], [0.6, 0.029], [0.635, 0.029], [0.635, 0.022]], { seg: 22, bevel: 0.0016 }), [0, BORE, 0]); barrel.add('metal', ...pole([-0.026, BORE + 0.01, 0.618], [-0.075, BORE + 0.062, 0.6], 0.0065)); barrel.add('wood', ...pole([-0.075, BORE + 0.062, 0.545], [-0.075, BORE + 0.062, 0.66], 0.0145));
}

// ── Sandbags ──────────────────────────────────────────────────────────────
/** One, sewn together from two halves that meet at a ragged seam: whole, nothing shows of it, and torn apart each half has its own open end with sand in it. The points of one half come first, then those of the other: `half` of them each. */
function bag(seed) {
  const g = new THREE.SphereGeometry(1, 12, 7), p = g.attributes.position, r = rng(seed), P = (v, k) => Math.sign(v) * Math.abs(v) ** k, sag = (r() - 0.5) * 0.03, w = 0.9 + r() * 0.2;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), u = P(x, 0.55), pinch = 1 - 0.3 * Math.abs(u) ** 10, seam = Math.abs(x) < 1e-4; p.setXYZ(i, seam ? 0.035 * Math.sin(y * 9.7 + z * 14.3 + seed) : u * 0.302, P(y, 0.56) * 0.093 * pinch + sag * u * u + 0.006 * Math.sin(u * 7 + seed), P(z, 0.6) * 0.165 * w * (1 - 0.2 * Math.abs(u) ** 7)); }
  const n = g.attributes.normal, unit = new THREE.SphereGeometry(1, 12, 7).attributes.position, pos = [], nor = [], col = [], idx = []; let half = 0;
  for (const s of [1, -1]) {
    const at = new Map(), rim = new Map(), first = pos.length / 3, put = (i) => { if (!at.has(i)) { at.set(i, pos.length / 3); pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(1, 1, 1); } return at.get(i); };
    for (let t = 0; t < g.index.count; t += 3) { const v = [0, 1, 2].map((k) => g.index.getX(t + k)), x = v.map((i) => unit.getX(i) * s); if (Math.min(...x) < -1e-4 || Math.max(...x) < 1e-4) continue; idx.push(...v.map(put)); for (const i of v) if (Math.abs(unit.getX(i)) < 1e-4) rim.set(`${unit.getY(i).toFixed(3)} ${unit.getZ(i).toFixed(3)}`, i); }
    const round = [...rim.values()].sort((i, j) => Math.atan2(unit.getY(i), unit.getZ(i)) - Math.atan2(unit.getY(j), unit.getZ(j))), mid = pos.length / 3; pos.push(0.05 * s, -0.012, 0); nor.push(-s, 0.3, 0); col.push(0.7, 0.52, 0.32); // the hollow the sand has run out of
    for (const i of round) { pos.push(p.getX(i), p.getY(i) * 0.97, p.getZ(i) * 0.97); nor.push(-s, 0, 0); col.push(1.25, 0.98, 0.62); } for (let i = 0; i < round.length; i++) { const e = mid + 1 + i, f = mid + 1 + ((i + 1) % round.length); idx.push(...(s > 0 ? [mid, e, f] : [mid, f, e])); }
    half ||= pos.length / 3 - first;
  }
  const out = new THREE.BufferGeometry(); for (const [k, v] of [['position', pos], ['normal', nor], ['color', col]]) out.setAttribute(k, new THREE.Float32BufferAttribute(v, 3)); out.setIndex(idx); out.userData.half = half; return out;
}
const TALL = 0.146; let sacks = null;
/** One of five sandbags, lying along x, for whoever else has a use for one. */
export const sack = (i) => (sacks ??= Array.from({ length: 5 }, (_, i) => bag(i * 13 + 5)))[i];
/** A ring of them round a pit. from, to: which part of the way round, radians from straight ahead. feet: [left, forward, turned how] of one more here and there inside it. Returns the shape, in the pit's own space, where each of the lowest lies, and every bag there is: { k (how high up, from 0; -1 for those that hold nothing up), at (its middle), turned, a (how far round), start (its first point in the shape), n (how many it has), on (those it lies on) }. */
function ring({ r, from, to, courses, feet = [], groundAt, x, z, yaw, seed = 1 }) {
  sacks ??= Array.from({ length: 5 }, (_, i) => bag(i * 13 + 5)); const list = [], low = [], any = rng(seed), q = new THREE.Quaternion(), e = new THREE.Euler(), m = new THREE.Matrix4(), y0 = groundAt(x, z), c = Math.cos(yaw), s = Math.sin(yaw), bags = []; let points = 0;
  const laid = (b, k, a, at) => { const n = b.attributes.position.count, half = b.userData.half, turned = q.clone(); list.push(b); bags.push({ k, at, turned, a, start: points, n, on: [], halves: [1, -1].map((s) => ({ side: s, at: V(s * 0.15, 0, 0).applyQuaternion(turned).add(at), turned, start: points + (s > 0 ? 0 : half), n: s > 0 ? half : n - half })) }); points += n; };
  for (let k = 0; k < courses; k++) {
    const R = r - k * 0.03, n = Math.floor(((to - from) * R) / 0.545), step = (to - from) / n; for (let i = 0; i < n - (k % 2); i++) {
      if (k === courses - 1 && any() < 0.24) continue; const a = from + step * (i + 0.5 + (k % 2) / 2), u = Math.sin(a) * R + (any() - 0.5) * 0.04, v = Math.cos(a) * R + (any() - 0.5) * 0.04, g = groundAt(x + c * u + s * v, z - s * u + c * v) - y0;
      m.compose(V(u, g + 0.062 + k * TALL, v), q.setFromEuler(e.set((any() - 0.5) * 0.12, a + (any() - 0.5) * 0.16, (any() - 0.5) * 0.1, 'YXZ')), V(1 + any() * 0.05, 1, 1)); const b = sacks[Math.floor(any() * 5)].clone().applyMatrix4(m), n2 = b.attributes.position.count, bake = new Float32Array(n2 * 2); for (let j = 0; j < n2; j++) bake.set([0, clamp(0.32 + (b.attributes.position.getY(j) - g - k * TALL) * 4.6)], j * 2); b.setAttribute('aBake', new THREE.BufferAttribute(bake, 2)); laid(b, k, a, V(u, g + 0.062 + k * TALL, v)); if (!k) low.push([u, v, a, g]);
    }
  }
  // One laid over each foot of what stands in it
  for (const [u, v, a] of feet) { m.compose(V(u, groundAt(x + c * u + s * v, z - s * u + c * v) - y0 + 0.085, v), q.setFromEuler(e.set((any() - 0.5) * 0.2, a + (any() - 0.5) * 0.3, 0, 'YXZ')), V(0.8, 0.9, 0.85)); const b = sacks[Math.floor(any() * 5)].clone().applyMatrix4(m), bake = new Float32Array(b.attributes.position.count * 2).fill(0.8); for (let j = 0; j < bake.length; j += 2) bake[j] = 0; b.setAttribute('aBake', new THREE.BufferAttribute(bake, 2)); laid(b, -1, a, V().setFromMatrixPosition(m)); }
  for (const b of bags) if (b.k > 0) b.on = bags.filter((o) => o.k === b.k - 1 && Math.abs(o.a - b.a) * r < 0.42);
  const shape = mergeGeometries(list); shape.userData = {}; shape.setAttribute('aRest', shape.attributes.position.clone()); return { shape, low, bags, tall: courses * TALL };
}

const FRESH = { down: false, gone: false, body: null, flat: 1, worn: 0 }; // a bag nothing has happened to

// ── One of them ───────────────────────────────────────────────────────────
const SETS = { howitzer: ['base', 'top', 'cradle', 'barrel'], mortar: ['base', 'top', 'cradle', 'barrel', 'leg'], machinegun: ['base', 'top', 'cradle', 'barrel'] }, BUILD = { howitzer, mortar, machinegun }, SHAPES = {};
function shapes(kind) { if (!SHAPES[kind]) { const kits = SETS[kind].map(() => new Assembly()); BUILD[kind](...kits); SHAPES[kind] = kits.map((k) => k.shapes()); } return SHAPES[kind]; }
/** Where whoever works it stands, in its own space [left, forward], as it is laid straight ahead. */
const SEAT = { howitzer: [0.97, -0.93], mortar: [0.42, -1.12], machinegun: [0, -1.0] }, HOLDS = { howitzer: 8, mortar: 12, machinegun: 120 }; // HOLDS: how many rounds can be seen lying ready; for the machine gun, how much of its brass on the ground
const HUB = { howitzer: TRUNNION, mortar: BALL, machinegun: PIN }, LIES = { howitzer: 0.06, mortar: 1.1, machinegun: 0 }; // how high above the ground each is tipped from, and how far up it points when nobody has touched it
const PIT = { howitzer: { r: 2.7, from: -1.72, to: 1.72, courses: 5 }, mortar: { r: 2.15, from: -2.45, to: 2.45, courses: 5 }, machinegun: { r: 1.66, from: -2.05, to: 2.05, courses: 6, feet: [0, 1, 2].map((i) => [Math.sin((i / 3) * PI * 2) * 0.64, Math.cos((i / 3) * PI * 2) * 0.64, (i / 3) * PI * 2]) } };

/**
 * place: the map, for its `heavy`: [{ kind, at: [x, z] and yaw (the way it points) in the world, shells (how many rounds there are for it), tough (it can't be destroyed), stout (how much it stands, 1 unless given) }].
 * debris: what comes loose falls through it. moved(at): something here has gone, or has come to rest: at says where the ways round it have changed, if they have.
 * Returns { object, list, update, blast, ram, chip, unsettle, reset }. Set `fx` to what `breaking` is in combat.js.
 */
export function buildHeavy({ place, groundAt, world, debris, moved = () => {} }) {
  const object = new THREE.Group(), list = (place.heavy ?? []).map(make); object.name = 'heavy'; for (const h of list) object.add(h.object); let fx = null, clock = 0;
  function make({ kind, at: [x, z], yaw = 0, shells = 12, tough = false, stout = 1 }, index) {
    const controls = wearControls(0.62, 0.62, 0.25), sacks = wearControls(0.62, 0.62, 0.25), w = (o) => weathered(controls, { scale: 0.8, ...o }), mats = {
      paint: w({ color: 0x575a38, roughness: 0.7, under: 0x7b5a40 }), trim: w({ color: 0xa88a4a, roughness: 0.65 }), metal: w({ color: 0x3f403c, roughness: 0.55, metalness: 0.5, under: 0x8d8a84 }), steel: w({ color: 0x76736c, roughness: 0.42, metalness: 0.9, under: 0xaaa69d, chips: 0.5 }),
      rubber: w({ color: 0x24231f, roughness: 0.93, underMetal: 0, under: 0x35332f, chips: 0.4 }), wood: w({ color: 0x6b4d2e, roughness: 0.8, underMetal: 0, under: 0x9a7a52, chips: 0.6 }), bore: new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1 }), cloth: weathered(sacks, { color: 0x857a62, roughness: 0.95, underMetal: 0, under: 0x6d5f44, chips: 0.3, fabric: 1, scale: 0.7, vertexColors: true }),
    };
    const all = new THREE.Group(), body = new THREE.Group(), parts = Object.fromEntries(SETS[kind].map((n, i) => [n, assemble(shapes(kind)[i], mats)])), y = groundAt(x, z), gun = HEAVY[kind], field = kind === 'howitzer', nest = kind === 'machinegun'; all.position.set(x, y, z); all.rotation.y = yaw; all.add(body);
    // base stands still; top turns; swing tips up and down on it, and carries the cradle and the barrel, which kicks back
    const turning = new THREE.Group(), swing = new THREE.Group(), slide = new THREE.Group(), legs = []; body.add(parts.base, turning); turning.add(parts.top, swing); swing.position.y = HUB[kind]; if (nest) parts.top.position.y = PIN; swing.add(parts.cradle, slide); slide.add(parts.barrel);
    if (kind === 'mortar') for (const s of [-1, 1]) { const g = new THREE.Group(); g.add(s < 0 ? parts.leg : assemble(shapes(kind)[4], mats)); turning.add(g); legs.push([s, g]); }
    const pit = ring({ ...PIT[kind], groundAt, x, z, yaw, seed: 7 + index * 3 }), bags = new THREE.Mesh(pit.shape, mats.cloth); bags.castShadow = bags.receiveShadow = true; bags.name = 'bags'; all.add(bags);
    // Rounds lying ready: on a plank for the howitzer, standing in an open crate for the mortar, in closed cans for the machine gun, whose spent brass gathers under it
    const n = HOLDS[kind], ready = new THREE.InstancedMesh(shellShape(field ? 'round' : nest ? 'brass' : 'bomb'), shellPaint(), n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), any = rng(3 + index), store = new Assembly(), [sx, sz] = field ? [-1.5, -1.35] : nest ? [1.42, -1.2] : [-0.95, -0.5], lie = groundAt(x + Math.cos(yaw) * sx + Math.sin(yaw) * sz, z - Math.sin(yaw) * sx + Math.cos(yaw) * sz) - y;
    if (field) { for (const d of [-0.26, 0.2]) store.add('wood', box(1.25, 0.05, 0.1, { bevel: 0.005 }), [sx, lie + 0.03, sz + d], [0, 0.05, 0]); } else if (nest) { for (const [u, h, v, t] of [[0, 0, 0, 0.7], [0.03, 0.192, -0.02, 0.86]]) { const c = Math.cos(t), k = Math.sin(t), at = (a, y, b) => [sx + u + c * a + k * b, lie + h + y, sz + v - k * a + c * b]; store.add('paint', box(0.155, 0.176, 0.3, { bevel: 0.003 }), at(0, 0.092, 0), [0, t, 0]); store.add('paint', box(0.163, 0.022, 0.31, { bevel: 0.003 }), at(0, 0.178, 0), [0, t, 0]); store.add('trim', box(0.0016, 0.02, 0.12, { bevel: 0.0003 }), at(-0.0785, 0.1, 0), [0, t, 0]); store.add('steel', box(0.012, 0.05, 0.03, { bevel: 0.001 }), at(0, 0.15, 0.156), [0, t + PI / 2, 0]); store.add('metal', prism(stroke([[-0.05, 0], [-0.04, 0.018], [0.04, 0.018], [0.05, 0]], 0.005), 0.012, { bevel: 0.001 }), at(0, 0.189, 0), [0, t, 0]); } } else { for (const d of [-0.17, 0.17]) store.add('wood', box(0.5, 0.2, 0.018, { bevel: 0.003 }), [sx, lie + 0.11, sz + d]); for (const d of [-0.25, 0.25]) store.add('wood', box(0.018, 0.2, 0.36, { bevel: 0.003 }), [sx + d, lie + 0.11, sz]); store.add('wood', box(0.5, 0.02, 0.34, { bevel: 0.003 }), [sx, lie + 0.02, sz]); store.add('wood', box(0.52, 0.018, 0.37, { bevel: 0.003 }), [sx - 0.36, lie + 0.12, sz + 0.06], [0.1, 0.3, 1.2]); }
    const kept = assemble(store.shapes(), mats); all.add(kept, ready); ready.castShadow = ready.receiveShadow = true;
    for (let i = 0; i < n; i++) { if (nest) { const a = any() * 6.283, r = 0.3 * Math.sqrt(-Math.log(1 - any() * 0.97)) * (1.15 - 0.5 * (i / n)), u = -0.16 + Math.cos(a) * r, v = -0.02 + Math.sin(a) * r, g = groundAt(x + Math.cos(yaw) * u + Math.sin(yaw) * v, z - Math.sin(yaw) * u + Math.cos(yaw) * v) - y; m.compose(V(u, g + 0.012 + 0.05 * (i / n) * Math.exp(-r * r * 9), v), q.setFromEuler(new THREE.Euler((any() - 0.5) * 0.5, any() * 6.283, any() * 6, 'YXZ')), V(1, 1, 1)); } else if (field) { const row = i < 5 ? 0 : 1, k = row ? i - 5 : i; m.compose(V(sx - 0.5 + k * 0.158 + row * 0.08 + (row ? 0 : 0), lie + 0.13 + row * 0.128, sz + 0.13 + (any() - 0.5) * 0.05), q.setFromEuler(new THREE.Euler(0, 0.05 + (any() - 0.5) * 0.05, any() * 6)), V(1, 1, 1)); } else m.compose(V(sx - 0.185 + (i % 4) * 0.123, lie + 0.245, sz - 0.11 + Math.floor(i / 4) * 0.11), q.setFromEuler(new THREE.Euler(-PI / 2 + (any() - 0.5) * 0.12, 0, any() * 6, 'YXZ')), V(1, 1, 1)); ready.setMatrixAt(i, m); }
    ready.computeBoundingSphere(); if (nest) ready.count = 0;
    // The belt. shown: how far it has run
    const belt = nest ? new THREE.InstancedMesh(shellShape('cartridge'), shellPaint(), Math.floor(BELT.getLength() / LINK)) : null; let shown = -1; if (belt) { belt.castShadow = true; belt.frustumCulled = false; belt.name = 'belt'; swing.add(belt); }
    // What can be walked into and shot at. trail: the leg next to the gunner
    const trail = [], c = Math.cos(yaw), s = Math.sin(yaw), out = (u, v) => [x + c * u + s * v, z - s * u + c * v], solids = pit.low.map(([u, v, a, g]) => { const [px, pz] = out(u, v); return block(px, pz, yaw + a, 0.29, 0.16, y + g - 0.3, y + g + pit.tall - 0.05, { soil: true }); }), wall = pit.low.map(([, , a, g], i) => { const s = solids[i]; return Object.assign(s, { sack: { solid: s, foot: y + g, full: s.top, lean: 0, bags: pit.bags.filter((b) => b.k >= 0 && Math.abs(b.a - a) * PIT[kind].r < 0.42) } }).sack; });
    if (field) { for (const d of [-1, 1]) { const [px, pz] = out(d * TRACK, 0); solids.push(block(px, pz, yaw, 0.11, 0.54, y - 0.2, y + 1.08, { metal: true, heavy: true })); for (const u of [0.22, 0.5, 0.78]) { const [a, b] = out(d * (0.27 + 0.85 * u), -0.12 - 2.8 * u); solids.push(block(a, b, yaw - d * 0.29, 0.08, 0.42, y - 0.2, y + 0.68 - 0.42 * u, { metal: true, heavy: true })); if (d > 0) trail.push(solids.at(-1)); } } const [px, pz] = out(0, 0.32); solids.push(block(px, pz, yaw, 0.76, 0.1, y + 0.3, y + 1.44, { metal: true, heavy: true })); const [ax, az] = out(0, -0.35); solids.push(block(ax, az, yaw, 0.26, 0.6, y + 0.3, y + 1.15, { metal: true, heavy: true })); } else if (nest) solids.push(post(x, z, 0.16, y - 0.2, y + PIN - 0.18, { metal: true, heavy: true })); else { const [px, pz] = out(0, 0.12); solids.push(post(px, pz, 0.28, y - 0.2, y + 0.9, { metal: true, heavy: true })); }
    if (!nest) { const [px, pz] = out(sx, sz); solids.push(block(px, pz, yaw, field ? 0.6 : 0.27, field ? 0.42 : 0.2, y + lie - 0.2, y + lie + 0.3, { wood: true })); }
    const arm = field ? null : solids.find((o) => o.metal); for (const o of solids) { world.add(o); if (o.sack) o.sack.h = index; }
    for (const o of [parts.base, bags, kept]) o.traverse((k) => { if (k.castShadow) k.layers.enable(1); });
    const pt = { kind, index, gun, tough, stout, object: all, p: all.position, yaw, most: shells, hub: HUB[kind], bore: nest ? BORE : 0, bearing: 0, lift: LIES[kind], shells, hurt: 0, broken: false, kick: 9, drop: null, owner: null, /** The raider who has taken it over: see play/spoils.js. */ taken: null, solids, smoke: 0, arm, stands: arm?.top, wall, heap: heap(pit, bags, all, yaw),
      /** Points it: bearing from the way it was set up, + to the left, and how far up, radians. */
      lay(bearing, lift) {
        pt.bearing = nest ? Math.atan2(Math.sin(bearing), Math.cos(bearing)) : clamp(bearing, -gun.wide, gun.wide); pt.lift = lift; turning.rotation.y = pt.bearing; swing.rotation.x = -lift;
        if (legs.length) { const cy = BALL + COLLAR * Math.sin(lift) - 0.07 * Math.cos(lift), cz = COLLAR * Math.cos(lift) + 0.07 * Math.sin(lift); for (const [side, g] of legs) { const from = V(side * 0.09, cy, cz), to = V(side * 0.34, 0.02, 0.72), d = to.clone().sub(from), long = d.length(); g.position.copy(from); g.quaternion.setFromUnitVectors(V(0, 0, 1), d.divideScalar(long)); g.scale.set(1, 1, long); } }
      },
      /** The end of the barrel, and which way it points, in the world. */
      muzzle() { all.updateMatrixWorld(true); const dir = V(0, 0, 1).transformDirection(swing.matrixWorld); return { from: V(0, nest ? BORE : 0, (field ? LONG : nest ? NOSE : TUBE) + 0.02).applyMatrix4(swing.matrixWorld), dir }; },
      /** Where to stand to work it: x, z in the world, and which way it faces. Beside the howitzer, whose wheels and legs stand still as its barrel turns; round with the others. */
      seat() { const a = yaw + pt.bearing, t = field ? yaw : a, [u, v] = SEAT[kind], k = Math.cos(t), l = Math.sin(t); return { x: x + k * u + l * v, z: z - l * u + k * v, yaw: a }; },
      /** The handwheel he works it by, for his right hand: over the top of the rim. The mortar's are out of his reach. The machine gun has a grip for each hand, held from the outside with the fingers round the front. */
      grip() { if (nest) { swing.updateWorldMatrix(true, false); const q = swing.getWorldQuaternion(new THREE.Quaternion()), hold = (k) => ({ side: k, p: V(k * SPADE[0], SPADE[1], SPADE[2]).applyMatrix4(swing.matrixWorld), q, bar: V(0, 1, 0), palm: V(-k, 0, 0.4) }); return { ...hold(-1), and: hold(1) }; } if (!field) return null; turning.updateWorldMatrix(true, false); return { side: -1, p: V(WHEEL[0], WHEEL[1] + 0.12, WHEEL[2]).applyMatrix4(turning.matrixWorld), q: turning.getWorldQuaternion(new THREE.Quaternion()), bar: V(0.4, 0, 0.9), palm: V(-0.2, -1, 0.1) }; },
      /** Whether he may step over its leg, which he has to if he comes to it from behind. */
      open(yes) { for (const o of trail) o.fence = yes ? -1e3 : undefined; },
      /** It has gone off. */
      fired() { pt.kick = 0; },
      /** Runs the belt on as rounds go through it, and leaves their brass on the ground. */
      feed(dt) {
        const gone = pt.most - pt.shells; ready.count = Math.min(n, Math.round(gone * 0.42)); belt.visible = pt.shells > 0; const to = shown < 0 || gone < shown ? gone : Math.min(gone, shown + Math.max(6, (gone - shown) * 14) * dt); if (to === shown) return; shown = to;
        const long = BELT.getLength(), k = belt.count; for (let i = 0; i < k; i++) { const t = ((i + (shown % 1)) * LINK) / long, p = BELT.getPointAt(Math.min(1, t)), d = BELT.getTangentAt(Math.min(1, t)); belt.setMatrixAt(i, m.compose(p.setZ(0.012), q.setFromEuler(new THREE.Euler(0, 0, Math.atan2(d.y, d.x))), V(1, 1, 1))); } belt.instanceMatrix.needsUpdate = true;
      }, slide, ready, belt, controls, sacks, body, swing,
    };
    pt.lay(0, pt.lift); if (nest) pt.feed(0); return pt;
  }
  // ── Sandbags that come apart ────────────────────────────────────────────
  // They wear down and burst as stones do. They stay one shape, or every bag would cost as much to draw as a whole pit: one that moves has its points in that shape moved
  const HALF = V(0.29, 0.085, 0.16), TOUGH = 110, FALLS = 4, R = (a, b) => a + (b - a) * Math.random(), rnd = (a) => (Math.random() * 2 - 1) * a, u = V(), turn = new THREE.Quaternion();
  // TOUGH: how much harm from shots one takes. FALLS: from what speed one may burst as it lands, m/s
  function heap(pit, mesh, all, yaw) { const { position, normal, aBake } = pit.shape.attributes; for (const b of pit.bags) for (const o of [b, ...b.halves]) Object.assign(o, FRESH, { p: V(), q: new THREE.Quaternion() }); return { bags: pit.bags, loose: [], mesh, at: all.position, back: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -yaw), out: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw), home: [position, normal, aBake].map((a) => a.array.slice()), flying: 0, touched: false }; }
  const where = (h, b) => V().copy(b.at).applyQuaternion(h.heap.out).add(h.heap.at);
  /** Draws one, or half of one, where it has got to, or not at all. */
  function lay(h, b) {
    const { mesh, home, back, at } = h.heap, { position, normal, aBake } = mesh.geometry.attributes, own = b.halves ? null : b.turned.clone().invert(), to = V().copy(b.p).sub(at).applyQuaternion(back); turn.copy(back).multiply(b.q).multiply(b.turned.clone().invert());
    for (let i = b.start; i < b.start + b.n; i++) {
      if (b.gone) { position.setXYZ(i, to.x, to.y, to.z); continue; }
      u.fromArray(home[0], i * 3).sub(b.at); if (own) { // half of one: an empty sack, fallen in towards its open end, which is frayed
        u.applyQuaternion(own); const t = clamp((u.x * b.side + 0.15) / 0.28), k = 1 - t, z = u.z * 45 + b.start; u.x -= b.side * k * k * (0.02 + 0.05 * Math.sin(z)); u.y = u.y * b.flat * (0.3 + 0.7 * t) + k * 0.014 * Math.sin(z * 1.7) + t * 0.008 * Math.sin(u.x * 60 + z * 0.6); u.z *= 1 + 0.22 * k; u.applyQuaternion(b.turned);
      } else u.y *= b.flat; u.applyQuaternion(turn).add(to); position.setXYZ(i, u.x, u.y, u.z); u.fromArray(home[1], i * 3).applyQuaternion(turn); normal.setXYZ(i, u.x, u.y, u.z); aBake.setY(i, 0.85);
    }
    for (const a of [position, normal, aBake]) { a.addUpdateRange(b.start * a.itemSize, b.n * a.itemSize); a.needsUpdate = true; }
  }
  /** Lets one, or half of one, go. */
  function loosen(h, o, v, w = null) {
    const whole = !!o.halves, hard = v.length(), size = V(whole ? HALF.x : 0.145, HALF.y * o.flat, HALF.z), skip = whole ? new Set(h.wall.filter((c) => c.bags.includes(o)).map((c) => c.solid)) : null; if (!h.heap.loose.includes(o)) h.heap.loose.push(o);
    o.body = debris.add({ p: o.p, q: o.q, half: size, bounce: 0.02, skip, v, w: w ?? V(rnd(hard), rnd(hard * 0.6), rnd(hard)), move: (p, q) => { o.p.copy(p); o.q.copy(q); lay(h, o); }, land: (speed, p, soft, b) => { fx?.knock(p, clamp(speed / 9), true, whole ? 0.8 : 0.4); if (whole && speed > FALLS && Math.random() < 0.6) { debris.remove(b); o.body = null; h.heap.flying--; tear(h, o, b.v.clone().multiplyScalar(0.4), 0.35); } else if (speed > 3) fx?.dust(p, 0.3, 'sand'); }, rest: () => { o.body = null; if (!--h.heap.flying) moved(); } });
    if (o.body) { h.heap.flying++; if (hard < 2) o.body.hurt = true; /* it only slides off, and does nobody harm */ } else o.gone = true; /* too much is flying about already */ lay(h, o);
  }
  /** Bursts one. Its sand goes everywhere, and that is most of what is left: now and then an empty half of it, or a scrap. force: 0 to 1. */
  function tear(h, b, v, force) {
    const i = h.heap.loose.indexOf(b), few = debris.crowded, along = V(1, 0, 0).applyQuaternion(b.q), left = b.halves.filter(() => Math.random() > 0.8 + 0.12 * force); if (i >= 0) h.heap.loose.splice(i, 1); b.gone = true; // the whole of it is no more
    fx?.dust(b.p, 0.5 + 0.5 * force, 'sand'); fx?.spill(b.p, v, { crumbs: Math.round((few ? 8 : 20) + 8 * force), size: R(0.38, 0.62) + 0.2 * force, rag: 0.22 }); for (const o of b.halves) { o.down = true; o.flat = R(0.25, 0.4); o.q.copy(b.q); o.p.copy(b.p).addScaledVector(along, o.side * 0.15); if (left.includes(o)) loosen(h, o, V().copy(v).multiplyScalar(R(0.7, 1.1)).addScaledVector(along, o.side * (0.8 + 2 * force)).add(V(rnd(0.5), R(0, 1), rnd(0.5))), V(rnd(3), rnd(3), rnd(3)).multiplyScalar(0.6 + 1.6 * force)); else { o.gone = true; lay(h, o); } }
  }
  /** Takes bags out of a heap, and those that lay on them come down after them. hit(b, p): how one at p is thrown, as { v, force }, force being how hard it is burst (0: not at all), or nothing if it stays. */
  function burst(h, hit) {
    const loose = []; for (const b of h.heap.bags) { if (b.down) continue; const p = where(h, b), how = hit(b, p.clone()); if (how) { b.down = true; b.p.copy(p); b.q.copy(h.heap.out).multiply(b.turned); loose.push([b, how]); } } if (!loose.length) return false;
    for (let more = true; more;) { more = false; for (const b of h.heap.bags) if (!b.down && b.on.some((o) => o.down)) { more = b.down = true; b.p.copy(where(h, b)); b.q.copy(h.heap.out).multiply(b.turned); loose.push([b, { v: V(rnd(0.7), R(0, 0.5), rnd(0.7)), force: 0 }]); } }
    h.heap.touched = true; h.heap.mesh.frustumCulled = false; let at = null;
    for (const c of h.wall) { const { solid } = c; if (!solid.there) continue; const high = c.bags.reduce((n, b) => (b.down ? n : Math.max(n, b.k + 1)), 0), top = Math.min(c.full, c.foot + high * TALL - 0.03); if (high && top >= solid.top) continue; fx?.gone(solid); if (high) solid.top = top; else world.remove(solid); at = V(solid.x, c.foot, solid.z); moved(at); }
    for (const [b, { v, force }] of loose) if (force) tear(h, b, v, force); else loosen(h, b, v); if (loose.some(([, o]) => o.force)) fx?.crumble(loose[0][0].p, clamp(0.25 + loose.length / 40)); if (!at) moved(); return true;
  }
  /** Knocked over by something that drove into it. */
  function flatten(h, dir) { const smoke = h.smoke; wreck(h); h.smoke = smoke; h.controls.uChar.value = h.sacks.uChar.value = 0; h.lay(0, 0.35); h.body.rotation.set(0, 0, dir.clone().applyQuaternion(h.heap.back).x > 0 ? -1.42 : 1.42); h.body.position.y = 0.2; /* onto its side: tipped along its barrel it would only point somewhere else */ h.arm.top = h.p.y + 0.3; }
  function wreck(h) {
    h.broken = true; h.shells = 0; h.controls.uChar.value = 1; h.sacks.uChar.value = 0.3; h.lay(h.bearing + 0.12, h.kind === 'howitzer' ? -0.13 : 0.5); h.body.rotation.set(0.05, 0, h.index % 2 ? 0.13 : -0.13); h.body.position.y = -0.06; h.ready.count = 0; h.smoke = 14;
  }
  return {
    object, list, get fx() { return fx; }, set fx(f) { fx = f; },
    /** An explosion, who set it off, and how much more it does to steel than to anything else. Says which of them it has put out of action. */
    blast(p, power = 1, by = null, steel = 1) {
      const gone = [], k = Math.cbrt(power), near = 1.5 * k, far = 2.9 * k; for (const h of list) {
        // The bags round it: right beside it they all go, and farther off only the top ones
        if (h.p.distanceTo(p) < far + 3.5) { const most = PIT[h.kind].courses - 1; burst(h, (b, at) => { const d = at.distanceTo(p); if (d > lerp(near, far, Math.max(0, b.k) / most)) return null; const hard = (1 - d / (far + 0.8)) * Math.sqrt(k); return { v: at.sub(p).setY(at.y * 0.4).normalize().multiplyScalar(hard * R(4, 8)).add(V(rnd(0.8), hard * R(2.5, 5), rnd(0.8))), force: Math.random() < 0.55 + hard ? clamp(hard * 1.1, 0.15, 1) : 0 }; }); }
        if (h.broken || h.tough) continue; const d = Math.max(0, h.p.clone().setY(h.p.y + 0.7).distanceTo(p) - 0.9), reach = 1.6 + 1.9 * Math.cbrt(power); if (d > reach) continue; h.hurt += power * steel * (1 - d / reach) * 1.25; if (h.hurt < h.stout) { if (h.stout > 1 && h.hurt > h.stout * 0.3) h.smoke = Math.max(h.smoke, 7); continue; } h.cook = h.shells ? 0.35 : 0; h.by = by; wreck(h); gone.push(h);
      } return gone;
    },
    /**
     * Something has driven into one of these solids, at p, going dir at so many m/s. Bags fly if it comes at any speed, and give way in a moment if it only leans on them. What stands on legs goes over; the howitzer doesn't.
     * Says what share of its speed that leaves it, or nothing if the solid is none of these.
     */
    ram(s, p, dir, speed) {
      if (s.sack) {
        const c = s.sack; if (speed < 1.2 && (c.lean += 0.05) < 1) return 0; const quick = Math.max(speed, 1.2);
        burst(list[c.h], (b, at) => (c.bags.includes(b) ? { v: dir.clone().multiplyScalar(quick * R(0.5, 1.05)).add(V(rnd(0.12 * quick), quick * R(0.1, 0.38), rnd(0.12 * quick))), force: Math.random() < 0.08 * speed ? clamp(speed / 14, 0.1, 0.6) : 0 } : null)); fx?.dust(p, clamp(quick / 7) * 0.7, 'sand'); fx?.knock(p, clamp(0.3 + quick / 8), true, 0.9); return 0.96;
      }
      const h = list.find((o) => o.arm === s); if (!h) return null; if (speed < 2) return 0; fx?.clang(p, clamp(speed / 6)); flatten(h, dir); return 0.7;
    },
    /** A shot into one of these solids: it wears down the bag it went into, which leaks and sinks, and bursts in the end. */
    chip(s, p, dir, damage) {
      const h = list[s.sack.h]; let b = null, best = 9; for (const o of s.sack.bags) if (!o.down) { const d = u.copy(where(h, o)).sub(p); d.y *= 2; if (d.length() < best) { best = d.length(); b = o; } } if (!b) return; b.worn += damage; fx?.spill(p, dir.clone().multiplyScalar(-1.1), { crumbs: 2 + Math.round(damage / 12), size: Math.random() < damage / 60 ? R(0.16, 0.28) : 0 });
      if (b.worn >= TOUGH) return void burst(h, (o, at) => (o === b ? { v: dir.clone().multiplyScalar(0.7).add(V(rnd(0.4), 0.4, rnd(0.4))), force: 0.3 } : null));
      if (h.heap.bags.some((o) => !o.down && o.on.includes(b))) return; h.heap.touched = true; b.flat = 1 - 0.35 * (b.worn / TOUGH); b.p.copy(where(h, b)); b.p.y -= HALF.y * (1 - b.flat); b.q.copy(h.heap.out).multiply(b.turned); lay(h, b);
    },
    /** The ground there is no longer what it was. */
    unsettle(p, r) {
      for (const h of list) { if (h.p.distanceTo(p) > r + 9) continue; if (h.heap.touched) for (const b of [...h.heap.loose]) if (!b.gone && !b.body && b.p.distanceTo(p) < r + 0.3 && b.p.y > groundAt(b.p.x, b.p.z) + 0.16) loosen(h, b, V());
        const out = h.wall.filter((c) => c.solid.there && Math.hypot(c.solid.x - p.x, c.solid.z - p.z) < r + 0.3 && groundAt(c.solid.x, c.solid.z) < c.foot - 0.12); if (out.length) burst(h, (b) => (b.k === 0 && out.some((c) => c.bags.includes(b)) ? { v: V(rnd(0.3), 0, rnd(0.3)), force: 0 } : null)); }
    },
    update(dt) {
      clock += dt; for (const h of list) {
        h.kick += dt; const x = h.kick, back = h.belt ? 0.024 * (x < 0.016 ? x / 0.016 : 1 - smooth(0.02, 0.095, x)) : h.kind === 'howitzer' ? 0.46 * (x < 0.07 ? x / 0.07 : 1 - smooth(0.12, 1.15, x)) : 0.03 * (x < 0.04 ? x / 0.04 : 1 - smooth(0.05, 0.25, x)); h.slide.position.z = x < 1.3 ? -back : 0; if (h.kind === 'howitzer' && !h.broken) h.body.rotation.x = x < 0.5 ? -0.012 * Math.sin((x / 0.5) * PI) : 0;
        if (h.belt) h.feed(dt); else { const n = Math.min(h.ready.instanceMatrix.count, h.shells); if (h.ready.count !== n) h.ready.count = n; }
        if (h.cook > 0 && (h.cook -= dt) <= 0) fx?.fuel(h.p.clone().add(V(0, 1.75, 0)), h.by); // its shells go up with it, above the gun, or it would shelter its own crew
        if (h.smoke > 0) { h.smoke -= dt; if (Math.floor(clock * 3) !== Math.floor((clock - dt) * 3)) fx?.smoulder?.(h.p.clone().add(V((Math.random() - 0.5) * 0.8, 0.8, (Math.random() - 0.5) * 0.8))); }
      }
    },
    /** Puts them back as they were. Says whether any bags had to be laid again. */
    reset() { let any = false; for (const h of list) {
      const { heap } = h; if (h.arm) h.arm.top = h.stands; if (heap.touched) { any = true; heap.touched = false; heap.flying = 0; heap.mesh.frustumCulled = true; const { position, normal, aBake } = heap.mesh.geometry.attributes; [position, normal, aBake].forEach((a, i) => { a.array.set(heap.home[i]); a.clearUpdateRanges(); a.needsUpdate = true; }); heap.loose.length = 0; for (const b of heap.bags) for (const o of [b, ...b.halves]) Object.assign(o, FRESH); for (const c of h.wall) { c.solid.top = c.full; if (!c.solid.there) world.add(c.solid); } } for (const c of h.wall) c.lean = 0;
      h.open(false); Object.assign(h, { broken: false, hurt: 0, shells: h.most, kick: 9, smoke: 0, cook: 0, owner: null, taken: null }); h.controls.uChar.value = h.sacks.uChar.value = 0; h.body.rotation.set(0, 0, 0); h.body.position.y = 0; h.lay(0, LIES[h.kind]); } return any; },
  };
}
