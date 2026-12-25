// Sculpt definitions for the raider, the regular enemy infantry. Same conventions as trooper.parts.js.
// He is a man in fatigues with some armor strapped on, where the trooper is sealed in it:
// face half open, bare forearms, plates only on the chest, knees and one shoulder.
import {
  ellipsoid, rbox, capsule, cyl, poly, half, slabY, union, blend, cut, inter, grow, plate, groove, mirror, at,
} from '../kit/sdf.js';
import { smooth } from '../kit/noise.js';
import { CRADLE, GRIP, cradleForm, folds, foot, handForm, holster } from './trooper.parts.js';
export { CRADLE, GRIP };

const { abs } = Math;

// ── Helmet, goggles and scarf ─────────────────────────────────────────────
function head() {
  const face = blend(0.03,
    ellipsoid(0, 0.17, -0.012, 0.08, 0.102, 0.1), rbox(0, 0.092, 0.03, 0.054, 0.048, 0.056, 0.036),
    capsule(0, 0.146, 0.088, 0, 0.122, 0.1, 0.008, 0.012));
  const neck = capsule(0, -0.05, -0.014, 0, 0.09, -0.012, 0.062, 0.058);

  // Open helmet: faceted crown, short peak, cut high over the ears and long at the nape
  const crown = inter(0.012, ellipsoid(0, 0.18, -0.016, 0.116, 0.122, 0.138), mirror(half(0.74, 0.67, 0, 0.231)), half(0, 0.62, 0.78, 0.253), half(0, 1, 0, 0.293));
  const cover = poly('x', [[0.3, 0.4], [0.3, 0.198], [0.07, 0.194], [0.035, 0.158], [-0.045, 0.152], [-0.078, 0.112], [-0.3, 0.092], [-0.3, 0.4]], -0.3, 0.3);
  let shell = cut(inter(0.006, crown, cover), grow(crown, -0.013), 0.004);
  const peak = inter(0.004, grow(poly('y', [[-0.088, 0.03], [0.088, 0.03], [0.07, 0.126], [0.036, 0.152], [-0.036, 0.152], [-0.07, 0.126]], 0.198, 0.202), 0.0045), (x, y, z) => -crown(x, y, z) - 0.014);
  const nape = plate(crown, 0.008, inter(0.004, half(0, 0, 1, -0.06), half(0, 1, 0, 0.165), half(0, -1, 0, -0.1)), 0.006);
  shell = groove(union(shell, peak, nape), (x, y, z) => Math.max(abs(y - 0.216 + 0.12 * z) - 0.0028, z - 0.07), 0.006);
  shell = groove(shell, (x, y, z) => Math.max(abs(abs(x) - 0.036) - 0.0026, 0.225 - y), 0.006);

  // Twin-lens goggles
  const outline = [[0, 0.152], [0.014, 0.142], [0.05, 0.138], [0.073, 0.152], [0.074, 0.18], [0.058, 0.191], [0, 0.189]];
  const both = [...outline, ...outline.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
  const lens = mirror(poly('z', [[0.009, 0.154], [0.02, 0.148], [0.048, 0.145], [0.065, 0.156], [0.066, 0.177], [0.054, 0.184], [0.009, 0.182]], 0.02, 0.3));
  const goggles = groove(plate(face, 0.019, poly('z', both, 0.012, 0.3), 0.007), lens, 0.006);

  // Scarf: pulled up over the nose, bunched round the neck
  const mask = plate(face, 0.0065, poly('x', [[0.2, 0.128], [0.06, 0.131], [-0.02, 0.098], [-0.2, 0.07], [-0.2, -0.05], [0.2, -0.05]], -0.3, 0.3), 0.006);
  const bunch = blend(0.03, ellipsoid(0, 0.004, -0.004, 0.092, 0.036, 0.092), ellipsoid(0, 0.032, 0.012, 0.08, 0.03, 0.086), rbox(0.01, -0.03, 0.074, 0.045, 0.04, 0.02, 0.016));
  return {
    skin: union(face, neck),
    armor: shell,
    scarf: folds(blend(0.012, mask, bunch), 0.0075, (y) => 0.25 + 0.75 * smooth(0.09, 0.03, y), 31),
    visor: inter(0.003, grow(face, 0.0165), lens),
    dark: union(
      goggles,
      mirror(cyl(0.074, 0.146, -0.012, 0.103, 0.146, -0.012, 0.033, 0.008)), // headset
      mirror(rbox(0.117, 0.188, -0.012, 0.006, 0.008, 0.052, 0.002)), // side rails
      at(rbox(0, 0, 0, 0.018, 0.02, 0.007, 0.003), [0, 0.236, 0.113], [-0.6, 0, 0]),
      capsule(0.088, 0.128, 0.006, 0.05, 0.098, 0.098, 0.0046), // mic boom
    ),
    strap: plate(face, 0.0095, poly('x', [[-0.022, 0.16], [0.0, 0.16], [0.074, 0.05], [0.056, 0.034]], -0.3, 0.3), 0.004),
    accent: plate(crown, 0.0015, (x, y, z) => Math.max(abs(x - 0.062) - 0.007, 0.2 - y, -z - 0.02), 0.001),
  };
}

// ── Torso ─────────────────────────────────────────────────────────────────
function chest() {
  const body = blend(0.05, ellipsoid(0, 0.15, 0, 0.17, 0.235, 0.12), ellipsoid(0, 0.21, 0.012, 0.158, 0.12, 0.124),
    mirror(capsule(0.02, 0.334, -0.02, 0.15, 0.284, -0.004, 0.054, 0.062)), capsule(0, 0.27, -0.016, 0, 0.39, -0.012, 0.072, 0.064)); // the shoulders slope down from the neck
  // Plate carrier: a slab front and back, held on by shoulder straps and a cummerbund
  const slab = [[-0.092, 0.03], [0.092, 0.03], [0.12, 0.062], [0.12, 0.2], [0.082, 0.278], [-0.082, 0.278], [-0.12, 0.2], [-0.12, 0.062]];
  const inset = slab.map(([x, y]) => [x * 0.74, 0.158 + (y - 0.158) * 0.74]);
  const front = union(plate(body, 0.031, poly('z', slab, 0.02, 0.4), 0.009), plate(body, 0.039, poly('z', inset, 0.02, 0.4), 0.006));
  const back = plate(body, 0.03, poly('z', slab, -0.4, -0.02), 0.009);
  let carrier = union(
    plate(body, 0.018, slabY(0.075, 0.056), 0.006),
    plate(body, 0.017, (x, y, z) => Math.max(abs(abs(x) - 0.092) - 0.027, 0.2 - y), 0.006),
    plate(body, 0.024, poly('z', slab.map(([x, y]) => [x * 1.09, 0.158 + (y - 0.158) * 1.07]), -0.4, 0.4), 0.007),
  );
  for (const y of [0.05, 0.075, 0.1]) carrier = groove(carrier, (x, yy) => Math.max(abs(yy - y) - 0.0028, 0.13 - abs(x)), 0.005);
  const mag = (x) => at(union(rbox(0, 0, 0, 0.034, 0.05, 0.018, 0.007), rbox(0, 0.026, 0.004, 0.036, 0.022, 0.018, 0.005)), [x, 0.018, 0.158 - abs(x) * 0.12], [0.06, x * 1.6, 0]);
  // Soft pack with a bedroll slung under it
  const pack = blend(0.02, rbox(0, 0.19, -0.172, 0.098, 0.1, 0.042, 0.034), rbox(0, 0.255, -0.178, 0.09, 0.04, 0.046, 0.028));
  const roll = capsule(-0.125, 0.042, -0.176, 0.125, 0.042, -0.176, 0.044);
  return {
    suit: folds(body, 0.006, () => 1, 41),
    armor: union(front, back),
    strap: union(carrier, mag(-0.075), mag(0), mag(0.075), mirror(plate(roll, 0.005, (x) => abs(x - 0.07) - 0.011, 0.003)), mirror(plate(pack, 0.005, (x) => abs(x - 0.055) - 0.009, 0.003))),
    pack: union(folds(pack, 0.006, () => 1, 52), folds(roll, 0.005, () => 1, 57)),
    dark: union(
      rbox(-0.092, 0.262, 0.152, 0.019, 0.032, 0.014, 0.004), cyl(-0.105, 0.29, 0.152, -0.105, 0.325, 0.15, 0.004, 0.001), // radio
      mirror(rbox(0.092, 0.232, 0.148, 0.017, 0.009, 0.012, 0.003)),
    ),
  };
}
function abdomen() {
  const form = blend(0.05, ellipsoid(0, 0.08, 0, 0.146, 0.17, 0.11), ellipsoid(0, -0.02, -0.002, 0.16, 0.075, 0.119)); // in at the waist, out over the hips
  return { suit: folds(form, 0.009, () => 1, 61) };
}
function hips() {
  const body = ellipsoid(0, 0.02, 0, 0.166, 0.112, 0.122);
  const form = blend(0.05, body, mirror(capsule(0.1, 0, 0, 0.108, -0.07, 0, 0.09)));
  const pouch = (x, y, z, ry, w, h = 0.036) => at(union(rbox(0, 0, 0, w, h, 0.021, 0.01), rbox(0, h * 0.62, 0.003, w + 0.003, h * 0.46, 0.022, 0.006)), [x, y, z], [0, ry, 0]);
  return {
    suit: folds(form, 0.009, () => 1, 67),
    strap: union(plate(body, 0.015, slabY(0.05, 0.02), 0.005), pouch(0.142, 0.02, 0.086, 1.0, 0.03), pouch(-0.142, 0.02, 0.086, -1.0, 0.03), pouch(0.09, 0.0, -0.132, 2.7, 0.05, 0.054)),
    dark: rbox(0, 0.05, 0.138, 0.026, 0.017, 0.008, 0.003),
    canteen: at(blend(0.01, ellipsoid(0, -0.01, 0, 0.044, 0.062, 0.026), cyl(0, 0.04, 0, 0, 0.066, 0, 0.013, 0.003)), [-0.092, -0.012, -0.142], [0, 0.4, 0]),
  };
}

// ── Leg: loose trousers bloused into tall boots, a strapped knee cup ──────
function thigh() {
  const form = blend(0.04, capsule(0, 0, 0, 0, -0.445, 0, 0.1, 0.069), ellipsoid(0.004, -0.16, 0.01, 0.092, 0.17, 0.094));
  const pocket = plate(form, 0.015, inter(0.006, half(-1, 0, 0, -0.03), poly('x', [[-0.062, -0.2], [0.062, -0.2], [0.066, -0.325], [-0.066, -0.325]], -0.3, 0.3)), 0.008);
  const flap = plate(form, 0.02, inter(0.004, half(-1, 0, 0, -0.03), poly('x', [[-0.066, -0.19], [0.066, -0.19], [0.066, -0.228], [0, -0.24], [-0.066, -0.228]], -0.3, 0.3)), 0.005);
  return { suit: folds(union(form, pocket, flap), 0.012, (y) => 0.55 + 0.6 * smooth(-0.32, -0.42, y) + 0.5 * smooth(-0.12, -0.03, y), 71) };
}
export const holsterStrap = () => {
  const form = blend(0.04, capsule(0, 0, 0, 0, -0.445, 0, 0.1, 0.069), ellipsoid(0.004, -0.16, 0.01, 0.092, 0.17, 0.094));
  return { ...holster(), strap: plate(form, 0.013, union(slabY(-0.15, 0.012), slabY(-0.255, 0.012)), 0.004) };
};
function shin() {
  const leg = blend(0.03, capsule(0, 0, 0, 0, -0.25, 0, 0.07, 0.056), ellipsoid(0, -0.1, -0.018, 0.066, 0.11, 0.07), ellipsoid(0, -0.196, -0.004, 0.07, 0.045, 0.072));
  const boot = blend(0.02, capsule(0, -0.215, -0.012, 0, -0.41, -0.002, 0.055, 0.05), ellipsoid(0, -0.24, -0.024, 0.055, 0.07, 0.056));
  let tall = union(boot, plate(boot, 0.006, slabY(-0.222, 0.014), 0.004));
  for (let y = -0.25; y > -0.4; y -= 0.022) tall = union(tall, capsule(-0.021, y, 0.047, 0.021, y - 0.008, 0.047, 0.0032));
  // Knee cup: a six-sided shell with a raised ridge, on two straps
  const kf = ellipsoid(0, 0.004, 0.004, 0.078, 0.098, 0.082);
  const hex = (s) => poly('z', [[-0.036, 0.074], [0.036, 0.074], [0.06, 0.012], [0.042, -0.078], [-0.042, -0.078], [-0.06, 0.012]].map(([x, y]) => [x * s, y * s]), 0.0, 0.3);
  const cup = groove(union(plate(kf, 0.014, hex(1), 0.01), plate(kf, 0.023, hex(0.62), 0.008)), (x, y) => Math.max(abs(abs(y + 0.004) - 0.02) - 0.0028, abs(x) - 0.03), 0.006);
  return {
    suit: folds(inter(0.006, leg, half(0, -1, 0, 0.236)), 0.011, () => 1, 83),
    boot: tall,
    armor: cup,
    strap: union(plate(leg, 0.007, union(slabY(0.03, 0.0095), slabY(-0.056, 0.0095)), 0.003), plate(kf, 0.008, hex(1.1), 0.005)),
  };
}
export const boots = () => { const { boot, rubber } = foot(); return { boot, rubber }; };

// ── Arm: sleeves rolled to the elbow ──────────────────────────────────────
const cap = () => ({ suit: folds(blend(0.03, ellipsoid(0.004, -0.018, 0, 0.063, 0.08, 0.07), ellipsoid(-0.034, 0.0, -0.002, 0.06, 0.056, 0.064)), 0.006, () => 1, 91) }); // runs on into the chest, with no gap at the armpit
/** Left shoulder only: three overlapping slats, each standing further out than the one above. */
function slats() {
  const form = blend(0.034, rbox(0.006, -0.04, 0, 0.057, 0.09, 0.063, 0.036), ellipsoid(0.004, -0.008, 0, 0.066, 0.076, 0.072));
  const slat = (hi, lo, t) => plate(form, t, inter(0.003, (x, y) => y - hi + 0.25 * x, (x, y) => lo - y - 0.25 * x, half(-1, 0, 0, 0.012)), 0.005);
  const all = union(slat(0.2, 0.028, 0.009), slat(0.044, -0.028, 0.0155), slat(-0.012, -0.086, 0.022));
  const mark = (x, y, z) => Math.max(abs(z - 0.0) - 0.024, abs(y + 0.25 * x + 0.004) - 0.011);
  return {
    armor: cut(all, grow(form, 0.003), 0.003),
    accent: cut(plate(form, 0.0173, inter(0.001, mark, half(-1, 0, 0, -0.04)), 0.001), grow(form, 0.01), 0.001),
    strap: plate(form, 0.004, inter(0.002, slabY(-0.105, 0.012), half(-1, 0, 0, 0.09)), 0.002),
  };
}
const sleeveForm = blend(0.04, capsule(0, 0, 0, 0, -0.33, 0, 0.06, 0.05), ellipsoid(0.002, -0.15, 0.008, 0.056, 0.1, 0.06), ellipsoid(0, -0.17, -0.012, 0.052, 0.1, 0.05));
const upperArm = () => ({ suit: folds(sleeveForm, 0.01, (y) => 0.6 + 0.6 * smooth(-0.2, -0.32, y), 97) });
const armband = () => ({ accent: folds(plate(sleeveForm, 0.0075, slabY(-0.155, 0.026), 0.005), 0.003, () => 1, 99) });
const armForm = blend(0.02, capsule(0, 0, 0, 0, -0.27, 0, 0.043, 0.0275), ellipsoid(0.004, -0.085, 0.002, 0.047, 0.09, 0.044));
function forearm() {
  const cuff = blend(0.006, capsule(0, 0.004, 0, 0, -0.036, 0, 0.054, 0.053), plate(armForm, 0.015, slabY(-0.036, 0.0165), 0.01), plate(armForm, 0.012, slabY(-0.062, 0.0125), 0.008));
  return { skin: armForm, suit: folds(cuff, 0.006, () => 1, 103) };
}
const bracer = () => ({
  armor: groove(plate(armForm, 0.012, inter(0.004, half(-1, 0, 0, -0.004), poly('x', [[-0.03, -0.115], [0.03, -0.115], [0.034, -0.14], [0.026, -0.222], [-0.026, -0.222], [-0.034, -0.14]], -0.2, 0.2)), 0.006), slabY(-0.168, 0.0024), 0.005),
  strap: plate(armForm, 0.005, union(slabY(-0.135, 0.008), slabY(-0.2, 0.008)), 0.003),
});
const watch = () => ({ dark: union(plate(armForm, 0.0045, slabY(-0.235, 0.009), 0.003), cyl(0.026, -0.235, 0, 0.041, -0.235, 0, 0.0165, 0.003)) });
/** Fingerless gloves. */
const gloved = (form) => {
  return { skin: form, glove: plate(form, 0.0028, inter(0.003, half(-1, 0, 0, 0.02), half(0, -1, 0, 0.1)), 0.002) };
};
export const hand = () => gloved(handForm());
/** The left hand as it lies under a shotgun's pump. */
export const cradle = () => gloved(cradleForm(0.002));

// ── Assembly table: bone, rest position, bounds, sculpt resolution ────────
// Lengths follow the usual shares of a man's height (here 1.85 m): shoulder joints a fifth of it apart, upper arm 0.18, thigh and shin a quarter each
export const DIM = { chestUp: 0.24, headUp: 0.375, shoulder: [0.19, 0.288, 0], hip: [0.095, -0.02, 0], thigh: 0.445, shin: 0.405, upperArm: 0.33, forearm: 0.27, ankle: 0.1 };
export const J = { hips: [0, 0.97, 0], spine: [0, 1.065, 0], chest: [0, 1.21, 0], head: [0, 1.585, 0], shoulder: [0.19, 1.498, 0], elbow: [0.19, 1.168, 0], wrist: [0.19, 0.898, 0], hip: [0.095, 0.95, 0], knee: [0.095, 0.505, 0], ankle: [0.095, 0.1, 0] };

export const PARTS = [
  { bone: 'head', rest: J.head, fn: head, cell: 0.004, bounds: [[-0.15, -0.13, -0.19], [0.15, 0.33, 0.19]] },
  { bone: 'chest', rest: J.chest, fn: chest, cell: 0.0056, bounds: [[-0.27, -0.12, -0.25], [0.27, 0.53, 0.22]] },
  { bone: 'spine', rest: J.spine, fn: abdomen, cell: 0.0062, bounds: [[-0.19, -0.18, -0.15], [0.19, 0.28, 0.15]] },
  { bone: 'hips', rest: J.hips, fn: hips, cell: 0.0056, bounds: [[-0.22, -0.19, -0.2], [0.22, 0.16, 0.19]] },
  { bone: 'thigh', side: true, rest: J.hip, fn: thigh, cell: 0.0056, bounds: [[-0.14, -0.55, -0.14], [0.15, 0.13, 0.15]] },
  { bone: 'thigh', side: 'R', rest: J.hip, fn: holsterStrap, cell: 0.0042, bounds: [[-0.13, -0.32, -0.13], [0.17, -0.08, 0.13]] },
  { bone: 'shin', side: true, rest: J.knee, fn: shin, cell: 0.005, bounds: [[-0.12, -0.49, -0.12], [0.12, 0.13, 0.13]] },
  { bone: 'foot', side: true, rest: J.ankle, fn: boots, cell: 0.0048, bounds: [[-0.09, -0.12, -0.13], [0.09, 0.08, 0.21]] },
  { bone: 'pauldron', side: true, rest: J.shoulder, fn: cap, cell: 0.006, bounds: [[-0.12, -0.12, -0.1], [0.1, 0.1, 0.1]] },
  { bone: 'pauldron', side: 'L', rest: J.shoulder, fn: slats, cell: 0.0045, bounds: [[-0.11, -0.16, -0.13], [0.14, 0.13, 0.13]] },
  { bone: 'upperArm', side: true, rest: J.shoulder, fn: upperArm, cell: 0.0054, bounds: [[-0.09, -0.41, -0.1], [0.1, 0.09, 0.1]] },
  { bone: 'upperArm', side: 'R', rest: J.shoulder, fn: armband, cell: 0.0045, bounds: [[-0.09, -0.21, -0.1], [0.1, -0.1, 0.1]] },
  { bone: 'forearm', side: true, rest: J.elbow, fn: forearm, cell: 0.0046, bounds: [[-0.08, -0.32, -0.08], [0.08, 0.08, 0.08]] },
  { bone: 'forearm', side: 'L', rest: J.elbow, fn: bracer, cell: 0.004, bounds: [[-0.07, -0.25, -0.07], [0.08, -0.09, 0.07]] },
  { bone: 'forearm', side: 'R', rest: J.elbow, fn: watch, cell: 0.0034, bounds: [[-0.05, -0.26, -0.05], [0.06, -0.21, 0.05]] },
  { bone: 'hand', side: true, rest: J.wrist, fn: hand, cell: 0.0034, bounds: [[-0.095, -0.16, -0.075], [0.05, 0.05, 0.085]] },
  { bone: 'cradle', side: 'L', close: ['skin'], rest: J.wrist, fn: cradle, cell: 0.0029, bounds: [[-0.095, -0.19, -0.08], [0.05, 0.05, 0.1]] },
];
