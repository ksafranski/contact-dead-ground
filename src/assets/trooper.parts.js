// Sculpt definitions for the trooper. Units are metres, y up, facing +z.
// Each part is sculpted in its bone's local space; limbs hang straight down (-y).
// Limbs are modelled once for the character's left (+x) and mirrored.
import {
  ellipsoid, sphere, rbox, capsule, cyl, poly, half, slabY, union, blend, cut, inter, grow, plate, groove, mirror, displace, at,
} from '../kit/sdf.js';
import { along, chain, cross, dot, underPump, unit } from './hold.js';
import { noise3, smooth } from '../kit/noise.js';

const { abs } = Math;
/** Cloth folds: tight horizontal creases, strongest where w(y) says so. */
export const folds = (f, amp, w, seed = 0) => displace(f, (x, y, z) => {
  const n = noise3(x * 13 + seed, y * 46 + z * 14, z * 13 + seed) * 0.65 + noise3(x * 30, y * 85 + x * 30, z * 30 + seed) * 0.35;
  return (abs(n - 0.5) * 2 - 0.35) * amp * w(y);
});
const xz = (f, fx, fz) => (x, y, z) => f(x / fx(y), y, z / fz(y)) * 0.82;

/** Build: how much broader (x) and deeper (z) a torso part is made, by height. Shoulders, mounts and holds are set to suit. */
const build = (fn, wide, deep) => () => Object.fromEntries(Object.entries(fn()).map(([mat, f]) => [mat, (x, y, z) => f(x / wide(y), y, z / deep(y))]));
const scaled = (fn, s) => () => Object.fromEntries(Object.entries(fn()).map(([mat, f]) => [mat, (x, y, z) => f(x / s, y / s, z / s) * s]));
const ribs = (low, high) => (y) => high + (low - high) * smooth(0.26, 0.0, y);

// ── Helmet ────────────────────────────────────────────────────────────────
function head() {
  const form = blend(0.05, ellipsoid(0, 0.168, -0.01, 0.124, 0.136, 0.154), rbox(0, 0.078, 0.052, 0.076, 0.062, 0.086, 0.036));
  const slot = poly('z', [[-0.2, 0.196], [0.2, 0.196], [0.2, 0.156], [0.082, 0.15], [0.05, 0.12], [-0.05, 0.12], [-0.082, 0.15], [-0.2, 0.156]], 0.022, 0.3);
  let shell = cut(form, slot, 0.006);
  shell = cut(shell, capsule(0, -0.1, -0.012, 0, 0.055, -0.012, 0.088), 0.008);
  const brow = plate(form, 0.017, poly('z', [[-0.14, 0.194], [0.14, 0.194], [0.112, 0.238], [0.045, 0.25], [-0.045, 0.25], [-0.112, 0.238]], 0.0, 0.3));
  const crest = plate(form, 0.012, rbox(0, 0.3, -0.07, 0.026, 0.13, 0.17, 0.01));
  const cheeks = plate(form, 0.01, inter(0.004, poly('x', [[0.0, 0.132], [0.078, 0.128], [0.15, 0.1], [0.15, 0.03], [0.05, 0.012], [-0.03, 0.05]], -0.3, 0.3), (x) => 0.044 - abs(x)));
  const nape = plate(form, 0.011, poly('x', [[-0.3, 0.2], [-0.095, 0.2], [-0.075, 0.09], [-0.09, 0.03], [-0.3, 0.03]], -0.3, 0.3));
  let armor = union(shell, brow, crest, cheeks, nape);
  armor = groove(armor, (x, y, z) => abs(z + 0.045) - 0.0032, 0.007);
  for (const y of [0.048, 0.066, 0.084]) armor = groove(armor, rbox(0, y, 0.13, 0.03, 0.0048, 0.05, 0.003), 0.014);
  const dark = union(
    mirror(cyl(0.1, 0.152, -0.02, 0.143, 0.152, -0.02, 0.037, 0.005)),
    mirror(cyl(0.05, 0.05, 0.095, 0.083, 0.036, 0.135, 0.019, 0.004)),
    capsule(0, 0.0, -0.012, 0, 0.09, -0.01, 0.079),
    cyl(0.128, 0.152, -0.03, 0.134, 0.31, -0.06, 0.0042, 0.002),
    rbox(-0.128, 0.232, 0.03, 0.017, 0.016, 0.036, 0.006),
  );
  return {
    armor: groove(armor, mirror(cyl(0.12, 0.152, -0.02, 0.16, 0.152, -0.02, 0.041, 0.002)), 0.02),
    dark: groove(dark, mirror(cyl(0.139, 0.152, -0.02, 0.16, 0.152, -0.02, 0.022, 0.002)), 0.006),
    visor: inter(0.004, grow(form, -0.007), grow(slot, 0.006)),
    glow: cyl(-0.128, 0.232, 0.06, -0.128, 0.232, 0.069, 0.0105, 0.002),
    accent: plate(form, 0.0145, rbox(0, 0.32, -0.07, 0.011, 0.13, 0.145, 0.004), 0.003),
  };
}

// ── Torso ─────────────────────────────────────────────────────────────────
function chest() {
  const core = xz(rbox(0, 0.18, 0, 0.208, 0.186, 0.128, 0.088), (y) => 0.74 + 0.26 * smooth(-0.06, 0.26, y), (y) => 0.86 + 0.14 * smooth(-0.04, 0.2, y));
  const pecs = mirror(at(rbox(0, 0, 0, 0.09, 0.072, 0.042, 0.024), [0.097, 0.232, 0.102], [-0.14, 0.2, -0.07]));
  const gut = rbox(0, 0.085, 0.086, 0.088, 0.07, 0.038, 0.022);
  let armor = blend(0.016, core, pecs, gut);
  armor = cut(armor, mirror(sphere(0.282, 0.31, 0, 0.114)), 0.01);
  armor = cut(armor, capsule(0, 0.34, -0.02, 0, 0.6, -0.02, 0.097), 0.01);
  armor = cut(armor, (x, y) => (y + 0.012 - 0.34 * abs(x)) * 0.94, 0.008);
  armor = groove(armor, (x, y, z) => Math.max(abs(z + 0.012 + (y - 0.18) * 0.12) - 0.007, 0.12 - abs(x)), 0.03);
  armor = groove(armor, (x, y, z) => Math.max(abs(x) - 0.0045, 0.02 - z, 0.152 - y), 0.012);
  armor = groove(armor, mirror(at(rbox(0, 0, 0, 0.0045, 0.06, 0.1, 0.001), [0.066, 0.07, 0.1], [0, 0, -0.28])), 0.009);
  let collar = cut(cyl(0, 0.315, -0.02, 0, 0.424, -0.036, 0.134, 0.012), capsule(0, 0.2, -0.016, 0, 0.6, -0.03, 0.101), 0.008);
  collar = cut(collar, half(0, 1, -0.42, 0.424), 0.01);
  let pack = blend(0.014, rbox(0, 0.2, -0.158, 0.132, 0.142, 0.056, 0.024), rbox(0, 0.275, -0.18, 0.078, 0.06, 0.052, 0.02));
  for (const y of [0.09, 0.112, 0.134]) pack = groove(pack, rbox(0, y, -0.22, 0.05, 0.0055, 0.04, 0.003), 0.014);
  const suit = blend(0.05, ellipsoid(0, 0.16, 0, 0.178, 0.23, 0.112), capsule(-0.19, 0.305, 0, 0.19, 0.305, 0, 0.074), capsule(0, 0.28, -0.018, 0, 0.45, -0.008, 0.08, 0.076));
  const dark = union(
    rbox(0, 0.268, 0.128, 0.026, 0.024, 0.024, 0.006),
    mirror(cyl(0.098, 0.075, -0.208, 0.098, 0.325, -0.208, 0.031, 0.008)),
    mirror(cyl(0.098, 0.325, -0.208, 0.098, 0.352, -0.208, 0.018, 0.004)),
    mirror(capsule(0.098, 0.35, -0.2, 0.108, 0.36, -0.09, 0.0095)),
  );
  const mounts = union(rbox(-0.13, 0.27, -0.226, 0.03, 0.022, 0.03, 0.005), rbox(0.125, 0.2, -0.24, 0.03, 0.022, 0.034, 0.005));
  const strap = plate(core, 0.008, mirror(at(rbox(0, 0, 0, 0.02, 0.2, 0.3, 0.002), [0.148, 0.38, 0], [0, 0, 0.12])), 0.004);
  return {
    armor: union(armor, collar, pack),
    suit: folds(suit, 0.004, () => 1),
    dark: groove(union(dark, mounts), mirror((x, y, z) => Math.max(abs(abs(y - 0.2) - 0.085) - 0.004, z + 0.15)), 0.006),
    strap: inter(0.003, strap, (x, y) => 0.285 - y),
    accent: plate(armor, 0.003, at(rbox(0, 0, 0, 0.0085, 0.04, 0.2, 0.002), [-0.145, 0.25, 0.1], [0, 0, 0.2]), 0.002),
    glow: plate(armor, 0.004, rbox(0.132, 0.262, 0.15, 0.017, 0.0045, 0.07, 0.002), 0.002),
  };
}

function abdomen() {
  const form = ellipsoid(0, 0.05, 0, 0.15, 0.22, 0.112);
  const suit = displace(form, (x, y) => 0.0032 * Math.sin(y * 170));
  const rows = [0.128, 0.077, 0.026].map((y, i) => union(
    mirror(rbox(0.036 - i * 0.002, y, 0.12, 0.033 - i * 0.002, 0.0225, 0.12, 0.004)),
    mirror(at(rbox(0, 0, 0, 0.034, 0.02, 0.09, 0.004), [0.128, y - 0.01, 0.045], [0, 0.6, 0.16])),
  ));
  return { suit, dark: plate(form, 0.015, union(...rows), 0.006) };
}

function hips() {
  const body = ellipsoid(0, 0.02, 0, 0.17, 0.118, 0.122);
  const form = blend(0.05, body, mirror(capsule(0.105, 0, 0, 0.112, -0.07, 0, 0.088)));
  const cod = plate(form, 0.024, poly('z', [[-0.066, 0.022], [0.066, 0.022], [0.052, -0.06], [0.024, -0.118], [-0.024, -0.118], [-0.052, -0.06]], 0, 0.4), 0.01);
  const seat = plate(form, 0.022, poly('z', [[-0.11, 0.022], [0.11, 0.022], [0.09, -0.065], [0.03, -0.1], [-0.03, -0.1], [-0.09, -0.065]], -0.4, -0.02), 0.01);
  let tasset = at(poly('x', [[-0.078, 0.07], [0.078, 0.07], [0.086, -0.03], [0.05, -0.098], [-0.05, -0.098], [-0.086, -0.03]], -0.005, 0.005), [0.202, -0.02, 0], [0, 0, 0.16]);
  tasset = groove(grow(tasset, 0.0085), at(rbox(0, 0, 0, 0.05, 0.0035, 0.1, 0.001), [0.215, -0.045, 0], [0, 0, 0.16]), 0.007);
  const pouch = (x, y, z, ry, w = 0.034) => at(union(rbox(0, 0, 0, w, 0.038, 0.022, 0.01), rbox(0, 0.024, 0.003, w + 0.003, 0.018, 0.024, 0.007)), [x, y, z], [0, ry, 0]);
  return {
    suit: folds(form, 0.006, (y) => smooth(0.05, -0.05, y)),
    armor: groove(union(cod, seat, mirror(tasset)), (x, y, z) => Math.max(abs(y + 0.03) - 0.0035, 0.02 - z, abs(x) - 0.1), 0.008),
    strap: union(
      plate(body, 0.018, slabY(0.055, 0.023), 0.006),
      mirror(pouch(0.102, 0.036, 0.122, 0.6)), pouch(0.06, 0.036, -0.148, Math.PI), pouch(-0.045, 0.036, -0.15, Math.PI, 0.048),
    ),
    dark: rbox(0, 0.055, 0.139, 0.031, 0.022, 0.011, 0.005),
  };
}

// ── Leg ───────────────────────────────────────────────────────────────────
function thigh() {
  const form = blend(0.04, capsule(0, 0, 0, 0, -0.46, 0, 0.098, 0.064), ellipsoid(0.004, -0.17, 0.016, 0.088, 0.17, 0.09));
  const wrap = inter(0.004, half(-0.62, 0, -0.78, 0.012), poly('x', [[-0.2, -0.13], [0.0, -0.095], [0.2, -0.085], [0.2, -0.385], [0.0, -0.365], [-0.2, -0.3]], -0.3, 0.3));
  let armor = plate(form, 0.028, wrap, 0.01);
  armor = union(armor, plate(form, 0.038, inter(0.004, half(-0.5, 0, -0.86, -0.035), poly('x', [[-0.2, -0.15], [0.2, -0.13], [0.2, -0.3], [-0.2, -0.26]], -0.3, 0.3)), 0.009));
  return {
    suit: folds(form, 0.009, (y) => 0.4 + 0.8 * smooth(-0.3, -0.42, y) + 0.8 * smooth(-0.14, -0.03, y), 3),
    armor: groove(armor, slabY(-0.325, 0.0032), 0.007),
    strap: plate(form, 0.012, union(slabY(-0.17, 0.014), slabY(-0.31, 0.014)), 0.005),
  };
}
export const holster = () => ({
  dark: union(rbox(0.121, -0.2, 0.0, 0.009, 0.1, 0.05, 0.007), rbox(0.134, -0.235, 0.05, 0.02, 0.06, 0.006, 0.004), rbox(0.134, -0.255, -0.045, 0.02, 0.045, 0.006, 0.004)),
});
const thighPouch = () => {
  const one = (z) => at(union(rbox(0, 0, 0, 0.019, 0.05, 0.03, 0.009), rbox(0.003, 0.036, 0, 0.02, 0.02, 0.032, 0.006)), [0.13, -0.2, z], [0, -z * 5, 0]);
  return { strap: union(one(0.034), one(-0.034)) };
};

function shin() {
  const form = blend(0.03, capsule(0, 0, 0, 0, -0.44, 0, 0.064, 0.047), ellipsoid(0, -0.14, -0.022, 0.06, 0.12, 0.062));
  const ridge = blend(0.025, form, capsule(0, -0.07, 0.054, 0, -0.36, 0.044, 0.02, 0.014));
  let greave = plate(ridge, 0.031, inter(0.004, half(0, 0, -1, 0.012), poly('x', [[-0.1, -0.09], [0.05, -0.058], [0.2, -0.075], [0.2, -0.375], [0.03, -0.35], [-0.1, -0.375]], -0.3, 0.3)), 0.009);
  greave = groove(greave, mirror(at(rbox(0, 0, 0, 0.0036, 0.12, 0.2, 0.001), [0.036, -0.2, 0.1], [0, 0, 0.06])), 0.007);
  const calf = plate(form, 0.027, inter(0.004, half(0, 0, 1, -0.03), slabY(-0.175, 0.085)), 0.009);
  let knee = at(rbox(0, 0, 0, 0.066, 0.074, 0.04, 0.022), [0, 0.008, 0.06], [-0.1, 0, 0]);
  knee = groove(knee, at(rbox(0, 0, 0, 0.042, 0.048, 0.05, 0.008), [0, 0.008, 0.1]), 0.012);
  const kneeCap = at(rbox(0, 0, 0, 0.036, 0.042, 0.03, 0.01), [0, 0.01, 0.077], [-0.1, 0, 0]);
  return {
    suit: folds(form, 0.006, (y) => smooth(-0.12, 0, y), 8),
    armor: union(greave, calf, knee, kneeCap),
    boot: folds(plate(form, 0.012, slabY(-0.42, 0.075), 0.006), 0.004, () => 1, 5),
    strap: plate(form, 0.02, union(slabY(-0.375, 0.011)), 0.004),
  };
}
export function foot() {
  const upper = blend(0.045, ellipsoid(0, -0.022, -0.022, 0.058, 0.082, 0.074), rbox(0, -0.05, 0.075, 0.049, 0.038, 0.102, 0.034));
  let sole = grow(poly('y', [[-0.036, -0.088], [0.036, -0.088], [0.044, -0.03], [0.05, 0.1], [0.032, 0.172], [-0.032, 0.172], [-0.05, 0.1], [-0.044, -0.03]], -0.092, -0.076), 0.008);
  for (let z = -0.07; z < 0.17; z += 0.03) sole = cut(sole, rbox(0, -0.1, z, 0.1, 0.009, 0.0065, 0.002), 0.002);
  const toe = plate(upper, 0.011, half(0, 0.35, -1, -0.112), 0.006);
  const instep = plate(upper, 0.014, inter(0.004, rbox(0, 0.0, 0.055, 0.04, 0.05, 0.034, 0.006), half(0, -1, 0, 0.046)), 0.006);
  const heel = plate(upper, 0.01, inter(0.004, half(0, 0, 1, -0.05), half(0, 1, 0, -0.012)), 0.006);
  return { boot: upper, rubber: sole, armor: union(toe, instep, heel) };
}

// ── Arm ───────────────────────────────────────────────────────────────────
function pauldron() {
  const form = blend(0.05, ellipsoid(0.014, 0.0, 0, 0.116, 0.122, 0.122), rbox(0.038, 0.018, 0, 0.082, 0.084, 0.098, 0.046));
  const hollow = grow(form, -0.02);
  const skirt = poly('z', [[-0.055, 0.3], [0.3, 0.3], [0.3, -0.098], [0.1, -0.098], [-0.03, 0.02], [-0.055, 0.05]], -0.4, 0.4);
  const lower = inter(0.008, form, skirt);
  const upper = plate(form, 0.015, inter(0.004, half(-0.35, -1, 0, 0.028), half(-1, 0.3, 0, 0.026)), 0.01);
  const rim = plate(form, 0.007, inter(0.004, skirt, half(0, 1, 0, -0.068)), 0.006);
  return {
    armor: cut(union(lower, upper, rim), hollow, 0.004),
    accent: cut(plate(form, 0.0175, inter(0.002, half(-0.35, -1, 0, 0.012), half(-1, 0, 0, -0.03), (x, y, z) => abs(abs(z - 0.002) - 0.017) - 0.009), 0.002), hollow, 0.002),
  };
}
function upperArm() {
  const form = blend(0.04, capsule(0, 0, 0, 0, -0.31, 0, 0.066, 0.05), ellipsoid(0.002, -0.17, 0.012, 0.058, 0.09, 0.06));
  return {
    suit: folds(form, 0.008, (y) => 0.6 + 0.6 * smooth(-0.2, -0.3, y), 12),
    armor: plate(form, 0.015, inter(0.004, half(-1, 0, 0, 0.012), poly('x', [[-0.2, -0.14], [0.2, -0.13], [0.2, -0.225], [0, -0.25], [-0.2, -0.225]], -0.3, 0.3)), 0.008),
    strap: plate(form, 0.009, slabY(-0.185, 0.012), 0.004),
  };
}
/** A slim guard over the sleeve: a fitted shell, flat on its sides, with a raised plate on the outside. His own arms are what he sees most of, so it stays close to them. */
function forearm() {
  const form = capsule(0, 0, 0, 0, -0.28, 0, 0.045, 0.0285), taper = (y) => 0.8 + 0.2 * smooth(-0.24, -0.08, y);
  const flats = xz(rbox(0.002, -0.15, 0, 0.0535, 0.2, 0.0505, 0.014), taper, taper);
  let shell = inter(0.004, grow(form, 0.0125), flats, poly('x', [[-0.2, -0.118], [-0.02, -0.092], [0.2, -0.074], [0.2, -0.236], [-0.2, -0.236]], -0.3, 0.3));
  shell = groove(shell, (x, y, z) => Math.max(abs(z) - 0.0022, x), 0.008); // where it closes, along the inside
  const top = plate(form, 0.0165, inter(0.003, half(-1, 0, 0, -0.012), poly('x', [[-0.024, -0.106], [0.026, -0.098], [0.034, -0.116], [0.027, -0.206], [-0.027, -0.206], [-0.034, -0.124]], -0.3, 0.3)), 0.004);
  const elbow = blend(0.008, rbox(0, 0.004, -0.038, 0.031, 0.042, 0.024, 0.018), rbox(0, 0.004, -0.054, 0.016, 0.024, 0.014, 0.006));
  return {
    suit: inter(0.002, folds(form, 0.005, () => 1, 20), half(0, -1, 0, 0.248)),
    glove: inter(0.002, folds(grow(form, 0.002), 0.0022, () => 1, 31), half(0, 1, 0, -0.246)), // the cuff: rounded over the wrist like the hand is, so the two meet cleanly however it bends
    guard: union(cut(union(shell, top), grow(form, 0.003), 0.003), elbow),
    dark: rbox(0.0545, -0.15, 0, 0.0075, 0.031, 0.02, 0.004),
    strap: plate(form, 0.0055, slabY(-0.247, 0.0085), 0.003),
  };
}
const wristScreen = () => ({ glow: rbox(0.0612, -0.15, 0, 0.0025, 0.023, 0.0125, 0.001) });

/** Hand closed around a bar that runs along local z through GRIP. */
export const GRIP = [-0.03, -0.098, 0];
/** The left hand under the shotgun's pump, and where it goes: see hold.js. */
const UNDER = underPump(GRIP);
export const CRADLE = UNDER.socket;
/** soft: how far the fingers melt into one another. */
export function cradleForm(soft = 0.003) {
  const { fingers, thumb } = UNDER, wrist = capsule(0, 0, 0, 0, -0.03, 0, 0.0305, 0.0235);
  const palm = blend(0.012, rbox(0.002, -0.051, 0, 0.0125, 0.043, 0.0375, 0.0125), wrist, capsule(0, -0.02, 0.008, ...thumb[0], 0.02, 0.0178));
  return blend(soft, blend(0.01, palm, ...chain(thumb, [0.0172, 0.0122, 0.0108, 0.0084])), ...fingers.flatMap((f) => chain(f, [0.0115, 0.0114, 0.0106, 0.0098, 0.0086])));
}
export function handForm(slim = false) {
  const [gx, gy] = GRIP, r = 0.0325, thin = slim ? 0.0012 : 0;
  const parts = [rbox(0.002, -0.052, 0, 0.0155 - thin, 0.05, 0.042 - 2 * thin, 0.014), capsule(0, 0, 0, 0, -0.03, 0, slim ? 0.0305 : 0.034, slim ? 0.0245 : 0.026)];
  [0.032, 0.0108, -0.0108, -0.032].forEach((z, i) => {
    const s = [0.98, 1.05, 1, 0.9][i], pts = [20, -45, -110, -172, -225].map((d) => { const a = (d * Math.PI) / 180; return [gx + Math.cos(a) * r * s, gy + Math.sin(a) * r * s]; });
    for (let k = 0; k < 4; k++) parts.push(capsule(pts[k][0], pts[k][1], z, pts[k + 1][0], pts[k + 1][1], z * 0.97, 0.0114 - thin - k * 0.0006, 0.0108 - thin - k * 0.0006));
  });
  // The thumb: over the back of the bar, then bent forward to lie along the far side of it
  parts.push(capsule(-0.002, -0.03, 0.03, -0.022, -0.056, 0.052, 0.0155, 0.0134), capsule(-0.022, -0.056, 0.052, -0.0515, -0.0665, 0.0505, 0.0134, 0.0118), capsule(-0.0515, -0.0665, 0.0505, -0.0605, -0.0945, 0.0455, 0.0118, 0.0102));
  return blend(slim ? 0.0025 : 0.006, ...parts); // slim: the fingers show as fingers
}
/** A closed fist: the fingers folded into the palm and the thumb laid across them. */
export function fistForm(soft = 0.0016) {
  const parts = [rbox(0.002, -0.052, 0, 0.0148, 0.049, 0.0405, 0.014), capsule(0, 0, 0, 0, -0.03, 0, 0.0305, 0.0245), rbox(-0.021, -0.08, 0, 0.017, 0.015, 0.031, 0.009)];
  [0.0318, 0.0107, -0.0107, -0.0316].forEach((z, i) => {
    const s = [0.97, 1.04, 1, 0.9][i], line = [[0.004, -0.0965 - 0.004 * s, z], [-0.039 * s, -0.1005 - 0.003 * s, z * 0.97], [-0.0455 * s, -0.073, z * 0.95], [-0.02, -0.066, z * 0.95]];
    for (let k = 0; k < 3; k++) parts.push(capsule(...line[k], ...line[k + 1], 0.0124 - k * 0.0008, 0.0116 - k * 0.0008));
  });
  const thumb = [[-0.002, -0.028, 0.03], [-0.026, -0.05, 0.0465], [-0.054, -0.0685, 0.035], [-0.0605, -0.079, 0.012]];
  return blend(soft, blend(0.004, ...parts.slice(0, 3)), ...parts.slice(3), ...chain(thumb, [0.0165, 0.0138, 0.0122, 0.0105]));
}
const fist = () => glove(fistForm(), 0.0022);
const glove = (form, deep = 0.0036) => ({
  glove: folds(form, deep, (y) => smooth(-0.045, -0.012, y), 31), // creased where the wrist bends
  guard: union(rbox(0.0165, -0.058, 0, 0.0055, 0.0185, 0.026, 0.005), rbox(0.0145, -0.0865, 0, 0.005, 0.0065, 0.034, 0.004)),
});
const hand = () => glove(handForm(true));
function cradle() {
  const form = cradleForm();
  // Padding over the back of the thumb, in pieces that leave the joints free
  const out = UNDER.turn([0.32, 0.84, -0.44]), [heel, root, joint, tip] = UNDER.thumb; // out: toward his eye
  const piece = (a, b, from, to, wide, sink) => { // on the bone from a to b, between two points along it
    const d = b.map((c, i) => c - a[i]), len = Math.hypot(...d), u = d.map((c) => c / len), o = unit(along(out, u, -dot(out, u))), w = cross(u, o), mid = a.map((c, i) => c + d[i] * (from + to) / 2), long = len * (to - from) / 2;
    return (x, y, z) => { const p = [x - mid[0], y - mid[1], z - mid[2]]; return Math.max(Math.hypot(Math.max(abs(dot(p, u)) - long + 0.004, 0), Math.max(abs(dot(p, w)) - wide + 0.004, 0)) - 0.004, sink - dot(p, o)); };
  };
  const pads = union(piece(joint, tip, 0.14, 1.02, 0.0072, 0.001), piece(root, joint, 0.16, 0.86, 0.0082, 0.001), piece(heel, root, 0.22, 0.84, 0.0105, 0.002));
  return { ...glove(form, 0.0022), pad: plate(form, 0.0017, pads, 0.0015) };
}

// ── Assembly table: bone, rest position, bounds, sculpt resolution ────────
const J = { hips: [0, 1.0, 0], chest: [0, 1.25, 0], head: [0, 1.65, 0], shoulder: [0.262, 1.56, 0], elbow: [0.262, 1.25, 0], wrist: [0.262, 0.97, 0], hip: [0.105, 0.98, 0], knee: [0.105, 0.52, 0], ankle: [0.105, 0.1, 0] };
export const DIM = { chestUp: 0.25, headUp: 0.4, shoulder: [0.262, 0.31, 0], hip: [0.105, -0.02, 0], thigh: 0.46, shin: 0.42, upperArm: 0.31, forearm: 0.28, ankle: 0.1 };

export const PARTS = [
  { bone: 'head', rest: J.head, fn: head, cell: 0.0042, bounds: [[-0.17, -0.1, -0.2], [0.17, 0.35, 0.2]] },
  { bone: 'chest', rest: J.chest, fn: build(chest, ribs(1.16, 1.07), ribs(1.14, 1.09)), cell: 0.0055, bounds: [[-0.35, -0.12, -0.335], [0.35, 0.56, 0.25]] },
  { bone: 'spine', rest: [0, 1.1, 0], fn: build(abdomen, () => 1.18, () => 1.16), cell: 0.0055, bounds: [[-0.24, -0.2, -0.19], [0.24, 0.3, 0.19]] },
  { bone: 'hips', rest: J.hips, fn: build(hips, () => 1.05, () => 1.08), cell: 0.0055, bounds: [[-0.275, -0.19, -0.22], [0.275, 0.17, 0.22]] },
  { bone: 'thigh', side: true, rest: J.hip, fn: thigh, cell: 0.0052, bounds: [[-0.15, -0.55, -0.15], [0.15, 0.13, 0.16]] },
  { bone: 'thigh', side: 'R', rest: J.hip, fn: holster, cell: 0.004, bounds: [[0.09, -0.32, -0.07], [0.17, -0.08, 0.07]] },
  { bone: 'thigh', side: 'L', rest: J.hip, fn: thighPouch, cell: 0.004, bounds: [[0.08, -0.27, -0.09], [0.18, -0.12, 0.09]] },
  { bone: 'shin', side: true, rest: J.knee, fn: shin, cell: 0.0048, bounds: [[-0.12, -0.52, -0.13], [0.12, 0.11, 0.15]] },
  { bone: 'foot', side: true, rest: J.ankle, fn: foot, cell: 0.0045, bounds: [[-0.09, -0.12, -0.13], [0.09, 0.08, 0.21]] },
  { bone: 'pauldron', side: true, rest: J.shoulder, fn: scaled(pauldron, 0.88), cell: 0.0048, bounds: [[-0.12, -0.13, -0.17], [0.17, 0.17, 0.17]] },
  { bone: 'upperArm', side: true, rest: J.shoulder, fn: upperArm, cell: 0.005, bounds: [[-0.09, -0.38, -0.1], [0.1, 0.09, 0.1]] },
  { bone: 'forearm', side: true, close: ['guard', 'glove'], rest: J.elbow, fn: forearm, cell: 0.004, bounds: [[-0.09, -0.34, -0.1], [0.1, 0.08, 0.1]] },
  { bone: 'forearm', side: 'L', rest: J.elbow, fn: wristScreen, cell: 0.0024, bounds: [[0.05, -0.19, -0.03], [0.075, -0.11, 0.03]] },
  { bone: 'hand', side: true, close: ['glove', 'guard'], rest: J.wrist, fn: hand, cell: 0.0032, bounds: [[-0.095, -0.16, -0.075], [0.05, 0.05, 0.085]] },
  { bone: 'fist', side: 'L', close: ['glove', 'guard'], rest: J.wrist, fn: fist, cell: 0.0026, bounds: [[-0.095, -0.16, -0.075], [0.05, 0.05, 0.085]] },
  { bone: 'cradle', side: 'L', close: ['glove', 'guard', 'pad'], rest: J.wrist, fn: cradle, cell: 0.0022, bounds: [[-0.095, -0.19, -0.08], [0.05, 0.05, 0.1]] },
];
