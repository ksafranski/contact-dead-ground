// Sculpt definitions for a raider officer. The raider's own build and joints (raider.parts.js), dressed for giving orders:
// a peaked cap, a belted tunic with red at the collar and shoulders, riding breeches and tall boots. No plates, no pack, no helmet, so that he can be told from his men a long way off.
import { ellipsoid, rbox, capsule, cyl, poly, half, slabY, union, blend, cut, inter, grow, plate, groove, mirror, at } from '../kit/sdf.js';
import { smooth } from '../kit/noise.js';
import { folds, handForm } from './trooper.parts.js';
import { CRADLE, DIM, GRIP, J, boots, cradle, holsterStrap } from './raider.parts.js';
export { CRADLE, DIM, GRIP };

const { abs } = Math;

// ── Cap, dark glasses, a trimmed moustache ────────────────────────────────
function head() {
  const skull = blend(0.03, ellipsoid(0, 0.17, -0.012, 0.08, 0.102, 0.1), rbox(0, 0.092, 0.03, 0.054, 0.048, 0.056, 0.036)), face = blend(0.022, skull, capsule(0, 0.146, 0.088, 0, 0.122, 0.1, 0.008, 0.012), mirror(ellipsoid(0.03, 0.128, 0.066, 0.02, 0.016, 0.018)), ellipsoid(0, 0.058, 0.076, 0.018, 0.014, 0.014));
  const neck = capsule(0, -0.05, -0.014, 0, 0.09, -0.012, 0.062, 0.058), ears = mirror(at(ellipsoid(0, 0, 0, 0.011, 0.03, 0.019), [0.08, 0.146, -0.014], [0, 0.35, 0.12]));
  // The band sits level round the brow; the top is broad and flat, stiffened, and higher in front
  const oval = (r, lo, hi) => (x, y, z) => Math.max(Math.hypot(x / 0.92, (z + 0.012) / 1.12) - r, lo - y - 0.1 * z, y + 0.1 * z - hi) * 0.9;
  const band = inter(0.003, oval(0.0935, 0.186, 0.226), (x, y, z) => 0.078 - Math.hypot(x / 0.92, (z + 0.012) / 1.12));
  const top = at(blend(0.018, ellipsoid(0, 0, 0, 0.128, 0.017, 0.142), ellipsoid(0, -0.014, 0, 0.1, 0.022, 0.118)), [0, 0.25, 0.004], [-0.17, 0, 0]);
  const crown = blend(0.012, top, oval(0.09, 0.2215, 0.24));
  const peak = at(inter(0.004, grow(poly('y', [[-0.084, 0], [0.084, 0], [0.074, 0.036], [0.044, 0.062], [0, 0.071], [-0.044, 0.062], [-0.074, 0.036]], -0.002, 0.002), 0.003)), [0, 0.193, 0.062], [0.42, 0, 0]);
  const badge = at(blend(0.004, ellipsoid(0, 0, 0, 0.014, 0.017, 0.006), rbox(0, -0.002, 0, 0.026, 0.0035, 0.003, 0.002)), [0, 0.2, 0.0925], [0, 0, 0]);
  const outline = [[0.006, 0.17], [0.017, 0.178], [0.05, 0.178], [0.064, 0.168], [0.058, 0.142], [0.036, 0.134], [0.014, 0.146]], lens = mirror(poly('z', outline, 0.02, 0.3));
  return {
    skin: union(face, neck, ears),
    accent: band,
    suit: folds(crown, 0.002, () => 1, 17),
    visor: plate(skull, 0.0165, lens, 0.003),
    dark: union(peak, badge, plate(skull, 0.0135, mirror(poly('z', outline.map(([x, y]) => [0.034 + (x - 0.034) * 1.12, 0.158 + (y - 0.158) * 1.16]), 0.02, 0.3)), 0.003), rbox(0, 0.166, 0.1, 0.012, 0.004, 0.006, 0.003), mirror(capsule(0.064, 0.168, 0.06, 0.083, 0.164, -0.012, 0.0026))),
    hair: union(folds(plate(skull, 0.0045, inter(0.012, half(0, 0.5, 1, 0.038), half(0, -1, 0, -0.104)), 0.012), 0.003, () => 1, 5), plate(skull, 0.0085, inter(0.003, half(0, 0, -1, -0.04), (x, y) => abs(y - 0.1035 + abs(x) * 0.22) - 0.0062 * (1 - abs(x) * 18), (x) => abs(x) - 0.03), 0.004)),
  };
}

// ── Tunic: high collar, two rows of pockets, cross belt ───────────────────
const trunk = () => blend(0.05, ellipsoid(0, 0.15, 0, 0.17, 0.235, 0.12), ellipsoid(0, 0.21, 0.012, 0.158, 0.12, 0.124),
  mirror(capsule(0.02, 0.334, -0.02, 0.15, 0.284, -0.004, 0.054, 0.062)), capsule(0, 0.27, -0.016, 0, 0.39, -0.012, 0.072, 0.064));
function chest() {
  const body = trunk(), cloth = grow(body, 0.009), front = half(0, 0, -1, 0);
  const pocket = mirror(plate(body, 0.017, inter(0.005, front, poly('z', [[0.042, 0.15], [0.112, 0.15], [0.112, 0.226], [0.042, 0.226]], 0, 0.4)), 0.006)), flap = mirror(plate(body, 0.021, inter(0.003, front, poly('z', [[0.039, 0.212], [0.077, 0.2], [0.115, 0.212], [0.115, 0.234], [0.039, 0.234]], 0, 0.4)), 0.004));
  const placket = plate(body, 0.0135, inter(0.003, front, (x) => abs(x - 0.012) - 0.02), 0.004);
  const collar = cut(cyl(0, 0.352, -0.014, 0, 0.408, -0.008, 0.079, 0.006), union(cyl(0, 0.3, -0.014, 0, 0.45, -0.008, 0.069, 0.002), rbox(0, 0.4, 0.075, 0.008, 0.05, 0.03, 0.002)), 0.003);
  const studs = [0.09, 0.15, 0.21, 0.27].map((y) => (x, yy, z) => Math.max(Math.hypot(x - 0.012, yy - y) - 0.0085, -z));
  // Over the right shoulder and down to the left hip
  const strap = plate(body, 0.0155, (x, y) => abs(x * 0.74 + (y - 0.17) * 0.6 - 0.015) - 0.015, 0.003);
  const board = mirror(plate(body, 0.0165, inter(0.003, half(0, -1, 0, -0.29), (x, y, z) => abs(z + 0.008) - 0.024, (x) => 0.088 - x, (x) => x - 0.178), 0.004));
  return {
    suit: folds(union(cloth, pocket, flap, placket, collar), 0.0045, (y) => 1 - 0.7 * smooth(0.33, 0.37, y), 41),
    accent: union(board, mirror(inter(0.002, cut(cyl(0, 0.36, -0.014, 0, 0.4, -0.008, 0.0855, 0.003), cyl(0, 0.3, -0.014, 0, 0.45, -0.008, 0.074, 0.002), 0.002), (x, y, z) => Math.max(0.012 - x, x - 0.046, 0.02 - z))), plate(body, 0.0235, inter(0.001, front, poly('z', [[0.05, 0.243], [0.108, 0.243], [0.108, 0.258], [0.05, 0.258]], 0, 0.4)), 0.002)),
    strap,
    dark: union(...studs.map((s) => plate(body, 0.018, s, 0.003))),
  };
}
function abdomen() {
  const form = blend(0.05, ellipsoid(0, 0.08, 0, 0.146, 0.17, 0.11), ellipsoid(0, -0.02, -0.002, 0.16, 0.075, 0.119)), cloth = grow(form, 0.011);
  return { suit: folds(union(cloth, plate(form, 0.0155, inter(0.003, half(0, 0, -1, 0), (x) => abs(x - 0.012) - 0.02), 0.004)), 0.007, () => 1, 61) };
}
/** The belt, and the skirts of the tunic, which hang free over the thighs. */
function hips() {
  const body = ellipsoid(0, 0.02, 0, 0.166, 0.112, 0.122), form = blend(0.05, body, mirror(capsule(0.1, 0, 0, 0.108, -0.07, 0, 0.09)));
  const flare = (x, y, z) => { const k = 1 + 0.55 * Math.max(0, 0.05 - y); return (Math.hypot(x / (0.186 * k), z / (0.143 * k)) - 1) * 0.13; };
  const skirt = cut(inter(0.006, flare, half(0, 1, 0, 0.066), half(0, -1, 0, 0.142)), union(inter(0.004, grow(flare, -0.013), half(0, 1, 0, 0.03)), rbox(0, -0.12, -0.15, 0.005, 0.09, 0.08, 0.002)), 0.004);
  const pocket = mirror(at(union(rbox(0, 0, 0, 0.045, 0.036, 0.008, 0.006), rbox(0, 0.034, 0.003, 0.048, 0.013, 0.008, 0.004)), [0.112, -0.072, 0.121], [0.06, 0.62, 0]));
  const belt = plate(body, 0.033, slabY(0.062, 0.025), 0.004), buckle = rbox(0, 0.062, 0.151, 0.024, 0.021, 0.006, 0.003);
  return { suit: folds(union(form, skirt, pocket), 0.007, () => 1, 67), strap: belt, dark: cut(buckle, rbox(0, 0.062, 0.158, 0.014, 0.012, 0.006, 0.002), 0.002) };
}

// ── Leg: breeches, wide at the thigh and close at the knee, into tall boots ─
function thigh() {
  const form = blend(0.05, capsule(0, 0, 0, 0, -0.445, 0, 0.1, 0.066), ellipsoid(0.03, -0.17, 0.0, 0.098, 0.16, 0.096));
  return { suit: folds(form, 0.01, (y) => 0.6 + 0.7 * smooth(-0.32, -0.42, y), 71), accent: plate(form, 0.0025, inter(0.001, half(-1, 0, 0, -0.03), (x, y, z) => abs(z + 0.004) - 0.0095, half(0, 1, 0, -0.05)), 0.001) }; // the stripe down the side
}
function shin() {
  const leg = capsule(0, 0, 0, 0, -0.25, 0, 0.068, 0.05);
  const shaft = blend(0.03, capsule(0, -0.06, -0.006, 0, -0.41, -0.002, 0.074, 0.051), ellipsoid(0, -0.13, -0.022, 0.07, 0.1, 0.074)), tall = inter(0.005, shaft, (x, y, z) => y + 0.052 + 0.16 * z);
  const lip = inter(0.003, grow(shaft, 0.0045), (x, y, z) => abs(y + 0.064 + 0.16 * z) - 0.009), crease = (x, y, z) => Math.max(abs(Math.sin((y + 0.02 * Math.sin(x * 40)) * 95)) - 0.12, y + 0.29, -y - 0.4);
  return { suit: folds(inter(0.006, leg, half(0, -1, 0, 0.09)), 0.007, (y) => 0.2 + 0.8 * smooth(-0.045, -0.01, y), 83), boot: union(groove(tall, crease, 0.003), lip) };
}

// ── Arm: sleeves to the wrist, with a turned-back cuff ────────────────────
const sleeve = blend(0.04, capsule(0, 0, 0, 0, -0.33, 0, 0.061, 0.051), ellipsoid(0.002, -0.15, 0.008, 0.056, 0.1, 0.06), ellipsoid(0, -0.17, -0.012, 0.052, 0.1, 0.05));
const upperArm = () => ({ suit: folds(sleeve, 0.009, (y) => 0.5 + 0.6 * smooth(-0.2, -0.32, y), 97) });
function forearm() {
  const form = blend(0.02, capsule(0, 0, 0, 0, -0.235, 0, 0.053, 0.0385), ellipsoid(0.004, -0.085, 0.002, 0.051, 0.09, 0.048)), wrist = capsule(0, -0.2, 0, 0, -0.272, 0, 0.0315, 0.029);
  return { suit: folds(union(form, plate(form, 0.007, slabY(-0.2, 0.034), 0.004)), 0.006, (y) => 1 - 0.7 * smooth(-0.14, -0.17, y), 103), accent: plate(form, 0.0092, slabY(-0.163, 0.0035), 0.001), glove: wrist };
}
const hand = () => ({ glove: handForm() });
/** The top of the sleeve. It runs on into the chest, with no gap at the armpit. */
const sleeveHead = () => ({ suit: folds(blend(0.03, ellipsoid(0.002, -0.024, 0, 0.0635, 0.074, 0.067), ellipsoid(-0.034, -0.004, -0.002, 0.056, 0.052, 0.062)), 0.005, () => 1, 109) });

export const PARTS = [
  { bone: 'head', rest: J.head, fn: head, cell: 0.004, bounds: [[-0.16, -0.13, -0.19], [0.16, 0.33, 0.19]] },
  { bone: 'chest', rest: J.chest, fn: chest, cell: 0.0052, bounds: [[-0.27, -0.12, -0.2], [0.27, 0.53, 0.2]] },
  { bone: 'spine', rest: J.spine, fn: abdomen, cell: 0.0062, bounds: [[-0.2, -0.19, -0.16], [0.2, 0.29, 0.16]] },
  { bone: 'hips', rest: J.hips, fn: hips, cell: 0.0052, bounds: [[-0.25, -0.2, -0.2], [0.25, 0.16, 0.2]] },
  { bone: 'thigh', side: true, rest: J.hip, fn: thigh, cell: 0.0056, bounds: [[-0.14, -0.55, -0.14], [0.17, 0.13, 0.15]] },
  { bone: 'thigh', side: 'R', rest: J.hip, fn: holsterStrap, cell: 0.0042, bounds: [[-0.13, -0.32, -0.13], [0.17, -0.08, 0.13]] },
  { bone: 'shin', side: true, rest: J.knee, fn: shin, cell: 0.005, bounds: [[-0.12, -0.49, -0.12], [0.12, 0.13, 0.13]] },
  { bone: 'foot', side: true, rest: J.ankle, fn: boots, cell: 0.0048, bounds: [[-0.09, -0.12, -0.13], [0.09, 0.08, 0.21]] },
  { bone: 'pauldron', side: true, rest: J.shoulder, fn: sleeveHead, cell: 0.0055, bounds: [[-0.12, -0.12, -0.1], [0.1, 0.1, 0.1]] },
  { bone: 'upperArm', side: true, rest: J.shoulder, fn: upperArm, cell: 0.0054, bounds: [[-0.09, -0.41, -0.1], [0.1, 0.09, 0.1]] },
  { bone: 'forearm', side: true, rest: J.elbow, fn: forearm, cell: 0.0046, bounds: [[-0.08, -0.32, -0.08], [0.08, 0.08, 0.08]] },
  { bone: 'hand', side: true, rest: J.wrist, fn: hand, cell: 0.0034, bounds: [[-0.095, -0.16, -0.075], [0.05, 0.05, 0.085]] },
  { bone: 'cradle', side: 'L', close: ['skin'], rest: J.wrist, fn: cradle, cell: 0.0029, bounds: [[-0.095, -0.19, -0.08], [0.05, 0.05, 0.1]] },
];
