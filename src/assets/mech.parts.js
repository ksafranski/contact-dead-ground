// Sculpt definitions for the mech trooper. Units are metres, y up, facing +z.
// Each part is sculpted in its bone's local space; limbs hang straight down (-y).
// Limbs are modelled once for the character's left (+x) and mirrored.
// Armour hulls are faceted: a front outline and a side outline, intersected.
import {
  ellipsoid, sphere, rbox, capsule, cyl, poly, half, slabY, union, blend, cut, inter, grow, plate, groove, mirror, displace, at,
} from '../kit/sdf.js';
import { noise3, smooth } from '../kit/noise.js';
import { along, chain, cross, dot, underPump, unit } from './hold.js';
import { fistForm } from './trooper.parts.js';

const { abs, max } = Math;
/** Rubberised cloth creases for the flexible sections between plates. */
const folds = (f, amp, w = () => 1, seed = 0) => displace(f, (x, y, z) => {
  const n = noise3(x * 13 + seed, y * 46 + z * 14, z * 13 + seed) * 0.65 + noise3(x * 30, y * 85 + x * 30, z * 30 + seed) * 0.35;
  return (abs(n - 0.5) * 2 - 0.35) * amp * w(y);
});
const sym = (pts) => [...pts, ...pts.filter(([x]) => x).map(([x, y]) => [-x, y]).reverse()];
/** Faceted hull from a front outline [x,y] and a side outline [z,y]. */
const hull = (front, side, k = 0.012) => inter(k, poly('z', front, -1, 1), poly('x', side, -1, 1));
const F = 0.6; // far enough to run an extrusion past any part
const bolts = (form, h, r, axis, list) => plate(form, h, union(...list.map(([a, b, s = 1]) => (axis === 'z' ? cyl(a, b, 0, a, b, s * F, r, 0.001) : cyl(0, b, a, s * F, b, a, r, 0.001)))), 0.002);
const slats = (f, x, ys, z, hx, hz, h = 0.005) => ys.reduce((g, y) => groove(g, rbox(x, y, z, hx, h, hz, 0.002), 0.016), f);

/** Bulks a whole part out sideways without changing its height. */
const bulk = (layers, s) => Object.fromEntries(Object.entries(layers).map(([k, f]) => [k, (x, y, z) => f(x / s, y, z / s)]));

// ── Head: low armoured sensor block with a slit visor ─────────────────────
function head() {
  const form = hull(
    sym([[0.062, 0.008], [0.098, 0.05], [0.124, 0.125], [0.124, 0.205], [0.084, 0.278]]),
    [[-0.115, 0.055], [0.02, 0.008], [0.128, 0.008], [0.162, 0.062], [0.168, 0.145], [0.15, 0.21], [0.075, 0.278], [-0.09, 0.278], [-0.158, 0.2], [-0.158, 0.1]], 0.016);
  const slot = poly('z', [[-0.2, 0.21], [0, 0.186], [0.2, 0.21], [0.2, 0.172], [0.07, 0.142], [-0.07, 0.142], [-0.2, 0.172]], 0.045, 0.4);
  const shell = cut(cut(form, slot, 0.004), capsule(0, -0.1, -0.012, 0, 0.045, -0.012, 0.08), 0.006);
  const brow = plate(form, 0.018, poly('z', sym([[0, 0.187], [0.135, 0.209], [0.115, 0.246], [0.05, 0.25]]), 0.02, 0.4), 0.004);
  const crest = plate(form, 0.02, rbox(0, 0.3, -0.03, 0.028, 0.1, 0.16, 0.004), 0.004);
  const jaw = plate(form, 0.013, inter(0.003, poly('x', [[0.03, 0.135], [0.3, 0.115], [0.3, -0.02], [0.05, -0.02], [-0.01, 0.06]], -F, F), (x) => 0.04 - abs(x)), 0.004);
  let armor = groove(union(shell, brow, crest, jaw), (x, y, z) => abs(z + 0.04) - 0.0032, 0.007);
  armor = slats(armor, 0, [0.036, 0.057, 0.078, 0.099], 0.15, 0.028, 0.06);
  const pod = mirror(union(cyl(0.1, 0.155, -0.02, 0.153, 0.155, -0.02, 0.04, 0.004), rbox(0.143, 0.2, -0.045, 0.012, 0.06, 0.02, 0.004)));
  return {
    armor: groove(armor, mirror(cyl(0.11, 0.155, -0.02, 0.18, 0.155, -0.02, 0.044, 0.001)), 0.02),
    dark: union(groove(pod, mirror(cyl(0.147, 0.155, -0.02, 0.17, 0.155, -0.02, 0.024, 0.001)), 0.007), capsule(0, 0, -0.012, 0, 0.09, -0.01, 0.074), cyl(0.143, 0.24, -0.05, 0.149, 0.37, -0.075, 0.0045, 0.002), rbox(-0.135, 0.232, 0.03, 0.018, 0.018, 0.04, 0.004)),
    visor: inter(0.003, grow(form, -0.009), grow(slot, 0.006)),
    glow: union(cyl(-0.135, 0.232, 0.064, -0.135, 0.232, 0.074, 0.011, 0.002)),
    accent: plate(form, 0.0225, rbox(0, 0.32, -0.03, 0.011, 0.1, 0.14, 0.002), 0.002),
  };
}

// ── Torso: wedge cockpit-style hull, intakes, thruster pack ───────────────
function chest() {
  const form = hull(
    sym([[0.13, -0.035], [0.205, 0.075], [0.262, 0.2], [0.25, 0.345], [0.16, 0.405]]),
    [[-0.13, -0.035], [0.09, -0.035], [0.185, 0.12], [0.212, 0.235], [0.14, 0.37], [0.04, 0.405], [-0.15, 0.405], [-0.185, 0.3], [-0.185, 0.06]], 0.016);
  const well = capsule(0, 0.36, -0.012, 0, 0.8, -0.012, 0.112);
  let body = cut(form, well, 0.006);
  const pec = plate(form, 0.02, mirror(poly('z', [[0.028, 0.19], [0.175, 0.19], [0.222, 0.235], [0.212, 0.315], [0.15, 0.352], [0.028, 0.352]], 0.02, F)), 0.006);
  const gut = plate(form, 0.016, poly('z', sym([[0.045, -0.02], [0.085, 0.045], [0.06, 0.098]]), 0.02, F), 0.005);
  const intake = mirror(poly('z', [[0.1, 0.075], [0.165, 0.09], [0.196, 0.165], [0.088, 0.165], [0.078, 0.115]], 0.02, F));
  body = groove(body, intake, 0.034);
  body = groove(body, (x, y, z) => max(abs(z + 0.045) - 0.006, 0.1 - abs(x)), 0.02);
  // Collar guard: high at the back and sides, open in front of the visor
  let collar = cut(cyl(0, 0.33, -0.03, 0, 0.485, -0.045, 0.192, 0.006), capsule(0, 0.1, -0.03, 0, 0.9, -0.045, 0.162), 0.004);
  collar = cut(collar, half(0, -1, -0.62, -0.452), 0.006);
  let pack = blend(0.006, hull(sym([[0.12, 0.03], [0.17, 0.08], [0.17, 0.31], [0.12, 0.37]]), [[-0.27, 0.06], [-0.1, 0.03], [-0.1, 0.37], [-0.23, 0.37], [-0.285, 0.29]], 0.01), rbox(0, 0.2, -0.27, 0.05, 0.12, 0.03, 0.008));
  pack = slats(pack, 0, [0.13, 0.155, 0.18, 0.205, 0.23], -0.3, 0.034, 0.05);
  const nozzle = mirror(cut(cyl(0.092, 0.05, -0.2, 0.1, -0.075, -0.232, 0.056, 0.004), cyl(0.097, -0.02, -0.218, 0.103, -0.14, -0.248, 0.043, 0.002), 0.003));
  const stack = mirror(cut(cyl(0.172, 0.26, -0.215, 0.192, 0.5, -0.25, 0.033, 0.004), cyl(0.188, 0.45, -0.243, 0.198, 0.56, -0.26, 0.023, 0.002), 0.003));
  const joint = mirror(cyl(0.19, 0.31, 0, 0.305, 0.31, 0, 0.078, 0.008));
  const hot = [0.105, 0.128, 0.15].map((y) => rbox(0.138, y, 0.13, 0.07, 0.0045, 0.1, 0.001));
  return {
    armor: union(body, pec, gut, collar, pack),
    suit: folds(union(ellipsoid(0, 0.14, 0, 0.13, 0.2, 0.1), capsule(0, 0.26, -0.016, 0, 0.44, -0.01, 0.074)), 0.004),
    dark: union(
      groove(joint, mirror((x) => abs(x - 0.285) - 0.004), 0.008), nozzle, slats(stack, 0, [0.33, 0.35, 0.37], -0.23, 0.3, 0.1, 0.004),
      inter(0.002, grow(form, -0.012), mirror(union(...hot)), grow(intake, -0.002)),
      rbox(0, 0.268, 0.203, 0.021, 0.05, 0.022, 0.004), rbox(-0.13, 0.27, -0.3, 0.03, 0.022, 0.05, 0.005), rbox(0.125, 0.2, -0.3, 0.03, 0.022, 0.055, 0.005)),
    steel: union(bolts(form, 0.025, 0.0075, 'z', [[0.192, 0.215], [-0.192, 0.215], [0.05, 0.335], [-0.05, 0.335], [0.05, 0.207], [-0.05, 0.207]]), mirror(capsule(0.11, 0.35, -0.24, 0.14, 0.395, -0.12, 0.012))),
    accent: plate(form, 0.0228, union(...[0, 0.026, 0.052].map((d) => poly('z', [[-0.15 - d, 0.292], [-0.137 - d, 0.292], [-0.122 - d, 0.335], [-0.135 - d, 0.335]], 0.05, F))), 0.001),
    glow: union(rbox(0, 0.268, 0.2255, 0.009, 0.036, 0.0025, 0.001), plate(form, 0.0235, rbox(0.15, 0.328, 0.15, 0.02, 0.004, 0.1, 0.001), 0.001)),
  };
}

function abdomen() {
  const seg = [-0.055, 0.0, 0.055, 0.11, 0.16].map((y, i) => hull(sym([[0.108 + i * 0.005, y - 0.021], [0.126 + i * 0.006, y], [0.108 + i * 0.005, y + 0.021]]), [[-0.09, y - 0.021], [0.088, y - 0.021], [0.108, y], [0.088, y + 0.021], [-0.09, y + 0.021], [-0.108, y]], 0.006));
  return {
    suit: ellipsoid(0, 0.05, 0, 0.115, 0.2, 0.09),
    dark: union(...seg),
    steel: mirror(union(cyl(0.128, -0.06, 0.055, 0.148, 0.1, 0.06, 0.011, 0.002), cyl(0.128, -0.06, -0.055, 0.148, 0.1, -0.06, 0.011, 0.002))),
  };
}

function hips() {
  const form = hull(
    sym([[0.045, -0.165], [0.085, -0.09], [0.128, -0.04], [0.168, 0.045], [0.14, 0.095]]),
    [[-0.07, -0.165], [0.07, -0.165], [0.13, -0.05], [0.155, 0.04], [0.11, 0.095], [-0.11, 0.095], [-0.155, 0.04], [-0.13, -0.05]], 0.012);
  const front = plate(form, 0.018, poly('z', sym([[0.032, -0.15], [0.062, -0.06], [0.05, 0.012]]), 0.01, F), 0.005);
  let skirt = at(poly('x', [[-0.085, 0.1], [0.085, 0.1], [0.115, 0.0], [0.07, -0.125], [-0.07, -0.125], [-0.115, 0.0]], -0.008, 0.008), [0.292, -0.03, 0], [0, 0, 0.17]);
  skirt = groove(grow(skirt, 0.007), at(rbox(0, 0, 0, 0.1, 0.0035, 0.2, 0.001), [0.292, -0.035, 0], [0, 0, 0.17]), 0.008);
  const pouch = (x, z, ry, w) => at(union(rbox(0, 0, 0, w, 0.036, 0.022, 0.009), rbox(0, 0.022, 0.003, w + 0.003, 0.017, 0.024, 0.006)), [x, 0.035, z], [0, ry, 0]);
  return {
    armor: groove(union(form, front, mirror(skirt)), slabY(0.058, 0.004), 0.009),
    dark: union(mirror(cyl(0.07, -0.02, 0, 0.21, -0.02, 0, 0.074, 0.006)), mirror(rbox(0.225, 0.055, 0, 0.07, 0.018, 0.03, 0.005)), rbox(0, 0.045, 0.158, 0.034, 0.024, 0.014, 0.004)),
    strap: union(mirror(pouch(0.108, 0.155, 0.35, 0.034)), pouch(0.055, -0.168, Math.PI, 0.042), pouch(-0.055, -0.168, Math.PI, 0.042)),
    steel: bolts(form, 0.022, 0.0065, 'z', [[0.034, -0.012], [-0.034, -0.012], [0.024, -0.12], [-0.024, -0.12]]),
  };
}

// ── Leg ───────────────────────────────────────────────────────────────────
function thigh() {
  const form = hull(
    [[-0.082, -0.095], [0.102, -0.06], [0.138, -0.16], [0.124, -0.35], [0.086, -0.42], [-0.07, -0.42], [-0.09, -0.3]],
    [[-0.1, -0.1], [0.105, -0.07], [0.142, -0.17], [0.122, -0.36], [0.075, -0.43], [-0.07, -0.42], [-0.112, -0.28]], 0.014);
  const channel = rbox(0, -0.3, -0.14, 0.034, 0.24, 0.078, 0.006);
  const face = plate(form, 0.018, poly('z', [[-0.056, -0.13], [0.066, -0.108], [0.09, -0.18], [0.078, -0.31], [0.045, -0.362], [-0.038, -0.362], [-0.062, -0.29]], 0.03, F), 0.005);
  const side = plate(form, 0.014, inter(0.004, poly('x', [[-0.07, -0.13], [0.06, -0.115], [0.075, -0.2], [0.05, -0.33], [-0.05, -0.33], [-0.08, -0.22]], 0.05, F)), 0.005);
  let armor = union(cut(form, channel, 0.004), face, side);
  armor = slats(armor, 0.014, [-0.31, -0.328], 0.16, 0.032, 0.06, 0.004);
  return {
    armor: groove(armor, slabY(-0.385, 0.0035), 0.008),
    suit: folds(capsule(0, 0, 0, 0, -0.16, 0, 0.09, 0.08), 0.007, () => 1, 3),
    dark: union(capsule(0, -0.1, 0, 0, -0.5, 0, 0.056, 0.05), rbox(0, -0.32, -0.075, 0.028, 0.026, 0.03, 0.005)),
    steel: bolts(form, 0.022, 0.0065, 'z', [[0.06, -0.135], [-0.036, -0.15], [0.05, -0.345], [-0.03, -0.345]]),
    accent: plate(form, 0.0165, poly('x', [[-0.05, -0.15], [0.045, -0.142], [0.05, -0.16], [-0.055, -0.168]], 0.05, F), 0.001),
  };
}
const holster = () => ({ dark: at(union(rbox(0.121, -0.2, 0, 0.016, 0.1, 0.05, 0.006), rbox(0.138, -0.235, 0.05, 0.022, 0.06, 0.006, 0.003), rbox(0.138, -0.255, -0.045, 0.022, 0.045, 0.006, 0.003)), [0.042, 0, 0]) });
const thighPouch = () => {
  const one = (z) => at(union(rbox(0, 0, 0, 0.02, 0.05, 0.031, 0.007), rbox(0.003, 0.036, 0, 0.021, 0.02, 0.033, 0.005)), [0.166, -0.225, z]);
  return { strap: union(one(0.034), one(-0.034)) };
};

function shin() {
  const form = hull(
    sym([[0.076, -0.445], [0.112, -0.3], [0.118, -0.17], [0.08, -0.075]]),
    [[-0.075, -0.445], [0.078, -0.445], [0.112, -0.3], [0.132, -0.16], [0.085, -0.06], [-0.05, -0.1], [-0.135, -0.19], [-0.142, -0.3]], 0.014);
  const face = plate(form, 0.018, poly('z', sym([[0.042, -0.42], [0.064, -0.29], [0.07, -0.18], [0.045, -0.115]]), 0.02, F), 0.005);
  let armor = union(cut(form, rbox(0, -0.12, -0.13, 0.034, 0.11, 0.08, 0.005), 0.004), face);
  for (const s of [1, -1]) armor = slats(armor, s * 0.066, [-0.27, -0.292, -0.314, -0.336], -0.15, 0.024, 0.07, 0.0045);
  armor = groove(armor, (x, y, z) => max(abs(y + 0.375 + abs(x) * 0.3) - 0.0035, -0.02 - z), 0.008);
  // Knee guard floats in front of the hinge
  const kneeForm = poly('z', sym([[0.042, -0.07], [0.074, -0.01], [0.066, 0.062], [0.036, 0.098]]), 0.072, 0.088);
  const knee = union(grow(kneeForm, 0.009), rbox(0, 0.01, 0.099, 0.03, 0.045, 0.012, 0.004));
  const hinge = cyl(-0.084, 0, 0, 0.084, 0, 0, 0.058, 0.006);
  return {
    armor: union(armor, knee),
    dark: union(groove(hinge, (x) => abs(abs(x) - 0.06) - 0.004, 0.008), rbox(0, 0.0, 0.05, 0.022, 0.03, 0.03, 0.004), capsule(0, 0, 0, 0, -0.46, 0, 0.05, 0.046), rbox(0, -0.135, -0.07, 0.026, 0.022, 0.03, 0.004)),
    steel: union(cyl(-0.092, 0, 0, 0.092, 0, 0, 0.026, 0.003), bolts(form, 0.022, 0.006, 'z', [[0.046, -0.2], [-0.046, -0.2], [0.032, -0.395], [-0.032, -0.395]])),
    accent: plate(form, 0.0205, poly('z', sym([[0.0, -0.165], [0.05, -0.145], [0.05, -0.158], [0.0, -0.178]]), 0.02, F), 0.001),
  };
}
function foot() {
  const top = [[0.062, -0.14], [0.082, -0.06], [0.094, 0.09], [0.084, 0.185], [0.05, 0.232]], plan = sym(top);
  const form = inter(0.012, poly('x', [[-0.145, -0.112], [0.24, -0.112], [0.235, -0.075], [0.15, -0.03], [0.085, 0.032], [-0.06, 0.042], [-0.135, 0.0]], -1, 1), poly('y', plan, -1, 1));
  let armor = cut(form, cyl(-0.2, 0.03, 0, 0.2, 0.03, 0, 0.062, 0.002), 0.005);
  armor = groove(armor, (x, y, z) => abs(z - 0.118) - 0.0055, 0.022);
  armor = groove(armor, (x, y, z) => max(abs(x) - 0.006, 0.12 - z), 0.03);
  const instep = plate(form, 0.012, inter(0.003, rbox(0, 0, 0.1, 0.045, 0.2, 0.05, 0.003), (x, y, z) => z - 0.108, half(0, -1, 0, 0.06)), 0.004);
  let sole = grow(poly('y', plan, -0.123, -0.112), 0.007);
  for (let z = -0.12; z < 0.22; z += 0.036) sole = cut(sole, rbox(0, -0.135, z, 0.2, 0.012, 0.0075, 0.002), 0.002);
  const heel = rbox(0, -0.055, -0.145, 0.04, 0.04, 0.022, 0.006);
  return { armor: union(armor, instep, heel), rubber: sole, dark: union(cyl(-0.074, 0, 0, 0.074, 0, 0, 0.05, 0.006), rbox(0, -0.05, 0, 0.05, 0.05, 0.06, 0.006), mirror(rbox(0.045, 0.01, -0.1, 0.014, 0.024, 0.02, 0.004))), steel: cyl(-0.08, 0, 0, 0.08, 0, 0, 0.022, 0.003) };
}

// ── Arm ───────────────────────────────────────────────────────────────────
function pauldron() {
  const form = hull(
    [[-0.075, 0.075], [-0.035, 0.16], [0.075, 0.185], [0.165, 0.13], [0.2, -0.01], [0.182, -0.14], [0.13, -0.14], [0.03, 0.02]],
    [[-0.135, -0.14], [0.135, -0.14], [0.185, -0.01], [0.15, 0.13], [0.075, 0.185], [-0.075, 0.185], [-0.15, 0.13], [-0.185, -0.01]], 0.014);
  const hollow = hull([[-0.2, -0.3], [0.158, -0.3], [0.168, -0.01], [0.13, 0.1], [0.06, 0.135], [-0.2, 0.05]], [[-0.13, -0.3], [0.13, -0.3], [0.15, -0.01], [0.12, 0.1], [0.06, 0.14], [-0.06, 0.14], [-0.12, 0.1], [-0.15, -0.01]], 0.02);
  const side = plate(form, 0.018, poly('x', [[-0.095, -0.115], [0.095, -0.115], [0.132, -0.01], [0.105, 0.095], [-0.105, 0.095], [-0.132, -0.01]], 0.06, F), 0.005);
  const cap = plate(form, 0.018, poly('y', [[-0.01, -0.085], [0.09, -0.085], [0.11, 0], [0.09, 0.085], [-0.01, 0.085]], 0.08, F), 0.005);
  const chev = (y) => poly('x', [[-0.06, y], [0, y - 0.034], [0.06, y], [0.06, y + 0.017], [0, y - 0.017], [-0.06, y + 0.017]], 0.06, F);
  return {
    armor: cut(union(form, side, cap), hollow, 0.004),
    accent: cut(plate(form, 0.0208, union(chev(0.03), chev(-0.005)), 0.001), hollow, 0.002),
    steel: cut(bolts(form, 0.023, 0.0075, 'x', [[0.092, 0.075], [-0.092, 0.075], [0.08, -0.095], [-0.08, -0.095]]), hollow, 0.002),
    dark: rbox(0.03, 0.12, 0, 0.05, 0.03, 0.06, 0.006),
  };
}
function upperArm() {
  const form = hull([[-0.066, -0.13], [0.078, -0.115], [0.086, -0.2], [0.066, -0.262], [-0.058, -0.262]], [[-0.07, -0.12], [0.075, -0.12], [0.088, -0.19], [0.066, -0.262], [-0.06, -0.262], [-0.08, -0.19]], 0.01);
  return {
    armor: groove(union(cut(form, rbox(0, -0.2, -0.1, 0.026, 0.14, 0.05, 0.004), 0.003), plate(form, 0.013, poly('x', [[-0.05, -0.14], [0.05, -0.14], [0.05, -0.235], [-0.045, -0.235]], 0.02, F), 0.004)), slabY(-0.238, 0.003), 0.006),
    dark: union(sphere(0, 0, 0, 0.077), capsule(0, 0, 0, 0, -0.34, 0, 0.05, 0.043), rbox(0, -0.18, -0.055, 0.022, 0.02, 0.03, 0.004)),
    suit: folds(capsule(0, -0.05, 0, 0, -0.13, 0, 0.066, 0.058), 0.006, () => 1, 12),
  };
}
function forearm() {
  const form = hull(
    [[-0.06, -0.075], [0.074, -0.06], [0.106, -0.125], [0.098, -0.245], [0.068, -0.292], [-0.05, -0.292], [-0.07, -0.2]],
    [[-0.085, -0.055], [0.066, -0.08], [0.098, -0.145], [0.08, -0.292], [-0.07, -0.292], [-0.106, -0.17]], 0.012);
  let armor = union(form, plate(form, 0.014, poly('z', [[-0.03, -0.11], [0.06, -0.095], [0.074, -0.15], [0.062, -0.255], [-0.025, -0.255], [-0.045, -0.18]], 0.02, F), 0.005));
  armor = groove(armor, slabY(-0.268, 0.0035), 0.008);
  armor = slats(armor, 0.016, [-0.21, -0.227, -0.244], 0.11, 0.028, 0.05, 0.004);
  const hinge = cyl(-0.066, 0, 0, 0.066, 0, 0, 0.05, 0.005);
  return {
    armor,
    dark: union(groove(hinge, (x) => abs(abs(x) - 0.046) - 0.0035, 0.007), capsule(0, 0, 0, 0, -0.32, 0, 0.046, 0.034), cyl(0, -0.29, 0, 0, -0.316, 0, 0.044, 0.004), rbox(0.102, -0.175, 0, 0.014, 0.05, 0.034, 0.004), rbox(0, -0.1, -0.095, 0.022, 0.02, 0.018, 0.004)),
    steel: union(cyl(-0.073, 0, 0, 0.073, 0, 0, 0.022, 0.003), bolts(form, 0.018, 0.0055, 'z', [[0.045, -0.115], [-0.02, -0.125]])),
  };
}
const wristScreen = () => ({ glow: rbox(0.116, -0.175, 0, 0.0035, 0.036, 0.022, 0.001) });

/** Hand closed around a bar that runs along local z through GRIP. */
export const GRIP = [-0.03, -0.098, 0];
function hand() {
  const [gx, gy] = GRIP, r = 0.0325, fingers = [], knuckles = [], guards = [];
  [0.0335, 0.0112, -0.0112, -0.0335].forEach((z, i) => {
    const s = [0.98, 1.05, 1, 0.9][i], pts = [20, -45, -110, -172, -225].map((d) => { const a = (d * Math.PI) / 180; return [gx + Math.cos(a) * r * s, gy + Math.sin(a) * r * s]; });
    for (let k = 0; k < 4; k++) {
      fingers.push(capsule(pts[k][0], pts[k][1], z, pts[k + 1][0], pts[k + 1][1], z, 0.0098, 0.0094));
      knuckles.push(cyl(pts[k][0], pts[k][1], z - 0.0098, pts[k][0], pts[k][1], z + 0.0098, 0.0125, 0.0015));
    }
    const a = -0.22, c = [gx + Math.cos(a) * 0.0445 * s, gy + Math.sin(a) * 0.0445 * s];
    guards.push(at(rbox(0, 0, 0, 0.005, 0.0125, 0.009, 0.002), [c[0], c[1], z], [0, 0, a]));
  });
  const thumb = [capsule(-0.002, -0.03, 0.034, -0.022, -0.056, 0.055, 0.0155, 0.0135), capsule(-0.022, -0.056, 0.055, -0.058, -0.074, 0.052, 0.0125, 0.011), sphere(-0.022, -0.056, 0.055, 0.0165)];
  return {
    dark: union(rbox(0.002, -0.052, 0, 0.0155, 0.05, 0.045, 0.006), capsule(0, 0, 0, 0, -0.03, 0, 0.036, 0.03), ...fingers, ...knuckles, ...thumb),
    armor: union(grow(poly('x', [[-0.034, -0.02], [0.034, -0.02], [0.042, -0.05], [0.036, -0.078], [-0.036, -0.078], [-0.042, -0.05]], 0.016, 0.026), 0.003), ...guards),
  };
}
/** The same hand closed into a fist. */
const fist = () => ({ dark: fistForm(0.0008), armor: union(grow(poly('x', [[-0.034, -0.02], [0.034, -0.02], [0.042, -0.05], [0.036, -0.078], [-0.036, -0.078], [-0.042, -0.05]], 0.016, 0.026), 0.003), rbox(0.012, -0.112, 0, 0.012, 0.006, 0.04, 0.003)) });
/** The same hand under the shotgun's pump, fingers slanting forward up the far side: see hold.js. */
const UNDER = underPump(GRIP, { points: [-0.62, 0.38, 0.68], middle: [0.018, 0.0005, 0.292] }); // from lower down: his forearms are too bulky to run along the gun
export const CRADLE = UNDER.socket;
function cradle() {
  const { fingers, thumb } = UNDER, knuckles = [], guards = [];
  for (const f of fingers) {
    const [base, k, second, third] = f, away = unit(along(k.map((c, i) => (c + second[i]) / 2), [GRIP[0], GRIP[1], (k[2] + second[2]) / 2], -1)); // away: out from the pump
    for (const [p, q] of [[k, second], [second, third], [third, f[4]]]) { const w = unit(cross(unit(along(q, p, -1)), away)); knuckles.push(cyl(...along(p, w, -0.0098), ...along(p, w, 0.0098), 0.0122, 0.0015)); }
    const u = unit(along(second, k, -1)), o = unit(along(away, u, -dot(away, u))), w = cross(u, o), c = along(k.map((v, i) => v * 0.45 + second[i] * 0.55), o, 0.0115);
    guards.push((x, y, z) => { const d = [x - c[0], y - c[1], z - c[2]], a = abs(dot(d, u)) - 0.0105, b = abs(dot(d, w)) - 0.007, e = abs(dot(d, o)) - 0.003; return Math.hypot(max(a, 0), max(b, 0), max(e, 0)) + Math.min(max(a, b, e), 0) - 0.002; });
  }
  return {
    dark: union(rbox(0.002, -0.05, 0, 0.0135, 0.046, 0.042, 0.006), capsule(0, 0, 0, 0, -0.03, 0, 0.036, 0.028), ...fingers.flatMap((f) => chain(f, [0.0105, 0.0105, 0.01, 0.0096, 0.0088])), ...knuckles, capsule(0, -0.02, 0.01, ...thumb[0], 0.02, 0.0165), ...chain(thumb, [0.0165, 0.0135, 0.012, 0.0098]), sphere(...thumb[1], 0.0155)),
    armor: union(grow(poly('x', [[-0.034, -0.02], [0.034, -0.02], [0.042, -0.05], [0.036, -0.078], [-0.036, -0.078], [-0.042, -0.05]], 0.014, 0.024), 0.003), ...guards),
  };
}

// ── Assembly table: bone, rest position, bounds, sculpt resolution ────────
export const DIM = { chestUp: 0.28, headUp: 0.4, shoulder: [0.318, 0.31, 0], hip: [0.158, -0.02, 0], thigh: 0.5, shin: 0.46, upperArm: 0.34, forearm: 0.32, ankle: 0.13 };
const J = { hips: [0, 1.1, 0], spine: [0, 1.21, 0], chest: [0, 1.38, 0], head: [0, 1.78, 0], shoulder: [0.318, 1.69, 0], elbow: [0.318, 1.35, 0], wrist: [0.318, 1.03, 0], hip: [0.158, 1.08, 0], knee: [0.158, 0.59, 0], ankle: [0.158, 0.13, 0] };

/** Hydraulics that stretch between two bones: [bone, point], [bone, point], sleeve radius. Left side. */
export const PISTONS = [
  [['thigh', [0, -0.32, -0.102]], ['shin', [0, -0.135, -0.112]], 0.0175],
  [['upperArm', [0, -0.18, -0.084]], ['forearm', [0, -0.1, -0.112]], 0.013],
  [['shin', [0.05, -0.3, -0.118]], ['foot', [0.05, 0.012, -0.126]], 0.0125],
  [['shin', [-0.05, -0.3, -0.118]], ['foot', [-0.05, 0.012, -0.126]], 0.0125],
];

export const PARTS = [
  { bone: 'head', rest: J.head, fn: head, cell: 0.0042, bounds: [[-0.18, -0.1, -0.2], [0.18, 0.4, 0.21]] },
  { bone: 'chest', rest: J.chest, fn: chest, cell: 0.0055, bounds: [[-0.34, -0.12, -0.38], [0.34, 0.55, 0.26]] },
  { bone: 'spine', rest: J.spine, fn: abdomen, cell: 0.005, bounds: [[-0.19, -0.18, -0.14], [0.19, 0.28, 0.14]] },
  { bone: 'hips', rest: J.hips, fn: hips, cell: 0.0055, bounds: [[-0.36, -0.2, -0.22], [0.36, 0.13, 0.22]] },
  { bone: 'thigh', side: true, rest: J.hip, fn: thigh, cell: 0.005, bounds: [[-0.14, -0.58, -0.15], [0.18, 0.12, 0.18]] },
  { bone: 'thigh', side: 'R', rest: J.hip, fn: holster, cell: 0.004, bounds: [[0.12, -0.33, -0.07], [0.22, -0.08, 0.07]] },
  { bone: 'thigh', side: 'L', rest: J.hip, fn: thighPouch, cell: 0.004, bounds: [[0.13, -0.3, -0.09], [0.21, -0.15, 0.09]] },
  { bone: 'shin', side: true, rest: J.knee, fn: () => bulk(shin(), 1.13), cell: 0.0052, bounds: [[-0.17, -0.53, -0.19], [0.17, 0.13, 0.19]] },
  { bone: 'foot', side: true, rest: J.ankle, fn: () => bulk(foot(), 1.2), cell: 0.0052, bounds: [[-0.14, -0.15, -0.22], [0.14, 0.08, 0.32]] },
  { bone: 'pauldron', side: true, rest: J.shoulder, fn: pauldron, cell: 0.005, bounds: [[-0.11, -0.17, -0.22], [0.24, 0.23, 0.22]] },
  { bone: 'upperArm', side: true, rest: J.shoulder, fn: upperArm, cell: 0.0048, bounds: [[-0.11, -0.41, -0.11], [0.12, 0.1, 0.12]] },
  { bone: 'forearm', side: true, rest: J.elbow, fn: forearm, cell: 0.0045, bounds: [[-0.1, -0.37, -0.13], [0.14, 0.07, 0.13]] },
  { bone: 'forearm', side: 'L', rest: J.elbow, fn: wristScreen, cell: 0.003, bounds: [[0.1, -0.225, -0.035], [0.13, -0.125, 0.035]] },
  { bone: 'hand', side: true, rest: J.wrist, fn: hand, cell: 0.003, bounds: [[-0.095, -0.16, -0.075], [0.05, 0.05, 0.085]] },
  { bone: 'fist', side: 'L', rest: J.wrist, fn: fist, cell: 0.003, bounds: [[-0.095, -0.16, -0.075], [0.05, 0.05, 0.085]] },
  { bone: 'cradle', side: 'L', rest: J.wrist, fn: cradle, cell: 0.003, bounds: [[-0.095, -0.19, -0.08], [0.05, 0.05, 0.1]] },
];
