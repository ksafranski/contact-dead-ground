// The characters: sculpted parts on a bone hierarchy, posed with IK so the hands follow
// whatever weapon is held and the boots follow the ground.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mirrorGeometry } from '../kit/sdf.js';
import { clamp, lerp, smooth } from '../kit/noise.js';
import { weathered, visorMaterial, glowMaterial, wearControls } from '../kit/materials.js';
import { SHADOW_ONLY, rod, tube } from '../kit/hardsurface.js';
import { fragMesh } from './frag.js';
import { chargeMesh, clickerMesh, mineMesh } from './charge.js';
import { like, own, short } from './kinds.js';
import { createGait } from './locomotion.js';
import { createRagdoll } from './ragdoll.js';
import * as trooper from './trooper.parts.js';
import * as mech from './mech.parts.js';
import * as raider from './raider.parts.js';
import * as officer from './officer.parts.js';
import { WEAPONS } from './weapons.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const quat = (x, y, z, o = 'YXZ') => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, o));
const axes = (x, z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, V().crossVectors(z, x), z));
const L = 1, R = -1;

/**
 * Drawing a weapon runs 0 -> 1, and putting it away runs the same motion backwards:
 * the drawing hand reaches the mount (0 to GRAB), brings the weapon round, and the other hand joins at the end.
 * hand: which one draws. via: two points the grip swings past, from the chest (or from the mount, for the thigh and the ground).
 * swing: barrel direction half way, so it clears the body.
 */
const GRAB = 0.4, DRAW_TIME = 0.85, STOW_TIME = 0.7, PICK_TIME = 1.25; // PICK_TIME: up off the ground
const over = (side) => ({ hand: side, back: true, via: [V(side * 0.36, 0.78, -0.42), V(side * 0.5, 0.52, 0.34)], swing: axes(V(0.55, 0, -side * 0.83).normalize(), V(side * 0.7, -0.55, 0.46).normalize()) });
const DRAW = { right: over(R), left: over(L), outer: over(R), thigh: { hand: R, back: false, via: [V(-0.05, 0.3, 0.0), V(-0.3, -0.1, 0.3)] }, ground: { hand: R, back: false, via: [V(-0.02, 0.12, 0.03), V(-0.24, -0.16, 0.36)] } };
/** What the trooper and the mech set out with, and where each gun likes to ride: over a shoulder, or on the thigh. A long gun whose place is taken goes over the other shoulder, or on top of what is there. */
export const KIT = ['handgun', 'rifle', 'shotgun'];
const HOME = { handgun: 'thigh', shotgun: 'right', rifle: 'left', sniper: 'left', launcher: 'left', rocket: 'left' };
/** On his back: how far each long gun sits above and behind where the shotgun does, m, on either side (they are not the same on both sides), and how far out the one on top goes. */
const BULK = { shotgun: { up: 0, right: 0, left: 0.021 }, rifle: { up: 0.02, right: 0.012, left: 0.012 }, sniper: { up: 0.02, right: 0.046, left: 0.004 }, launcher: { up: -0.06, right: 0.026, left: 0.026 }, rocket: { up: -0.04, right: 0.02, left: 0.02 }, m249: { up: 0, right: 0.05, left: 0.05 } }, ON_TOP = 0.115;
/** Guns whose front end his left hand lies under, fingers slanting forward (see hold.js). */
const CRADLED = new Set(['shotgun', 'rifle', 'sniper', 'rocket']);

/** Recoil: back (m) and up (radians) at the peak of the kick, and how hard it rocks the body. */
const RECOIL = { handgun: { back: 0.017, up: 0.105, rock: 0.38 }, rifle: { back: 0.018, up: 0.023, rock: 0.36 }, sniper: { back: 0.066, up: 0.1, rock: 1.4 }, shotgun: { back: 0.05, up: 0.12, rock: 1 }, launcher: { back: 0.045, up: 0.1, rock: 0.9 }, rocket: { back: 0.03, up: 0.06, rock: 1 }, mk14: { back: 0.034, up: 0.05, rock: 0.7 }, m249: { back: 0.017, up: 0.016, rock: 0.34 }, makarov: { back: 0.015, up: 0.09, rock: 0.3 }, ak: { back: 0.019, up: 0.027, rock: 0.38 }, rpk: { back: 0.017, up: 0.018, rock: 0.34 }, svd: { back: 0.04, up: 0.062, rock: 0.85 } };
/** Through his own eyes: where they are from the head joint [up, forward]. */
const EYES = { trooper: [0.15, 0.1], mech: [0.18, 0.12], raider: [0.14, 0.09], officer: [0.14, 0.09] };
/** ...and where the grip of each weapon sits from them: at the hip, and raised to look along (the height is worked out). m: left, up, forward. tuck: elbows in and down, so his forearm comes up from below instead of across the view. */
const SEEN = { handgun: { hip: [-0.1, -0.2, 0.5], near: 0.46 }, rifle: { hip: [-0.15, -0.25, 0.38], near: 0.25, tuck: true }, sniper: { hip: [-0.155, -0.262, 0.42], near: 0.27, tuck: true }, shotgun: { hip: [-0.15, -0.235, 0.36], near: 0.33, tuck: true }, launcher: { hip: [-0.17, -0.262, 0.39], near: 0.36, tuck: true }, rocket: { hip: [-0.185, -0.275, 0.36], near: 0.3, tuck: true } };
/**
 * What his left hand can do besides holding a weapon. keys: at which second his wrist is where (left, up and forward of his eyes, m), how far the limb has come up (degrees: 0 hanging, 90 straight ahead, 180 overhead),
 * how far the palm is turned down or forward (degrees), how far the chest goes round with it (radians, left +) and how far it bends forward. In the first and last the hand is on the weapon.
 * stick, lay, click: C4 tossed underhand, a mine put down, and the box that sets the C4 off brought up before him. keep: until when it stays in his hand.
 * at: when the fist lands or the grenade leaves. till: how much later it can still land, for somebody who is not quite within reach yet. from: when it has the grenade. elbow: where that points.
 * check: slamming the side of the gun into somebody, both hands on it. Here the keys say where the grip of the gun is (left, up and forward of his eyes, m), how far the barrel is turned to the left and up (degrees),
 * the turn and the bend of his chest, and how far the gun is rolled over (degrees). It is drawn in and across, driven out, and brought back. elbows: where they point, left and right.
 */
const LONG = [[0], [0.1, -0.25, -0.26, 0.29, 46, 12, -0.26, -0.02, 8], [0.205, -0.25, -0.19, 0.68, 80, 11, 0.28, 0.19, -8], [0.3, -0.24, -0.19, 0.66, 80, 9, 0.26, 0.18, -8], [0.47, -0.19, -0.24, 0.42, 38, 3, 0.05, 0.03, 0], [0.7]];
/** How long that takes from start to finish, s. */
export const SLAM = LONG.at(-1)[0];
const MOVES = {
  check: { at: 0.19, till: 0.12, gun: true, elbows: [[0.7, -1, -0.1], [-1, -0.5, -0.25]], keys: LONG, handgun: [[0], [0.1, -0.17, -0.22, 0.28, 40, 10, -0.24, -0.02, 6], [0.2, -0.09, -0.13, 0.68, 76, 8, 0.3, 0.19, -6], [0.29, -0.08, -0.13, 0.66, 76, 6, 0.28, 0.18, -6], [0.45, -0.09, -0.19, 0.44, 34, 2, 0.05, 0.03, 0], [0.66]] },
  punch: { at: 0.19, till: 0.08, elbow: [0.75, -1, -0.35], keys: [[0], [0.12, 0.27, -0.27, 0.17, 62, 10, 0.16, -0.03], [0.21, 0.03, -0.1, 0.62, 90, 96, -0.46, 0.13], [0.28, 0.03, -0.12, 0.6, 88, 96, -0.42, 0.12], [0.44, 0.2, -0.28, 0.34, 74, 40, -0.12, 0.03], [0.66]] },
  stick: { at: 0.4, from: 0.13, elbow: [1, -0.6, 0], keys: [[0], [0.15, 0.24, -0.5, 0.12, 24, 0, 0.08, 0.05], [0.29, 0.24, -0.3, 0.16, 62, 40, 0.2, -0.02], [0.4, 0.08, -0.13, 0.56, 92, 84, -0.2, 0.1], [0.52, 0.02, -0.24, 0.52, 72, 70, -0.26, 0.12], [0.66, 0.12, -0.34, 0.36, 58, 30, -0.1, 0.04], [0.86]] },
  lay: { at: 0.52, from: 0.14, elbow: [1, -0.1, -0.2], keys: [[0], [0.18, 0.22, -0.5, 0.16, 30, 60, 0.05, 0.1], [0.4, 0.06, -0.66, 0.44, 50, 84, -0.16, 0.5], [0.58, 0.04, -0.7, 0.46, 50, 84, -0.18, 0.55], [0.82, 0.14, -0.42, 0.36, 50, 40, -0.06, 0.16], [1.05]] },
  click: { at: 0.24, from: 0.1, keep: 0.5, elbow: [1, -0.8, -0.1], keys: [[0], [0.17, 0.13, -0.17, 0.36, 112, -52, 0.05, 0], [0.3, 0.125, -0.165, 0.37, 112, -52, 0.05, 0], [0.42, 0.13, -0.19, 0.36, 108, -48, 0.03, 0], [0.66]] },
  throw: { at: 0.5, from: 0.16, elbow: [1, -0.35, 0.1], keys: [[0], [0.17, 0.3, -0.62, 0.02, 12, 0, 0.1, 0.05], [0.38, 0.35, 0.02, 0.0, 160, 78, 0.34, -0.06], [0.5, 0.16, 0.08, 0.5, 112, 86, -0.3, 0.1], [0.63, -0.03, -0.24, 0.5, 66, 70, -0.42, 0.16], [0.8, 0.12, -0.34, 0.36, 60, 30, -0.12, 0.05], [1.02]] },
};
/** What he has in his left hand for each of those: where it sits from his wrist, m, and how it is turned. */
const HELD = { throw: [[-0.042, -0.1, 0.012], [0.5, 0, 0.3]], stick: [[-0.05, -0.1, 0.03], [0, 0, Math.PI / 2]], lay: [[-0.03, -0.14, 0.02], [0, 0, Math.PI / 2]], click: [[-0.036, -0.085, 0.02], [-1.35, 0, 0.2]] };
/** Where a move has got to: the numbers of its keys, in a smooth run through all of them, and `by`: how far the hand has left the weapon, 0 to 1. */
function moved(keys, t, out) {
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; const n = keys.length - 1, key = (k) => keys[k === 0 ? 1 : k === n ? n - 1 : k], chest = (j) => j === 6 || j === 7, T = (k) => keys[k][0];
  const a = key(i), b = key(i + 1), h = T(i + 1) - T(i), u = clamp((t - T(i)) / h), u2 = u * u, u3 = u2 * u, slope = (k, j) => (k === 0 || k === n ? 0 : (key(k + 1)[j] - key(k - 1)[j]) / (T(k + 1) - T(k - 1)));
  for (let j = 1; j < 9; j++) out[j] = (2 * u3 - 3 * u2 + 1) * (chest(j) && i === 0 ? 0 : a[j]) + (u3 - 2 * u2 + u) * h * slope(i, j) + (3 * u2 - 2 * u3) * (chest(j) && i + 1 === n ? 0 : b[j]) + (u3 - u2) * h * slope(i + 1, j);
  out.by = i === 0 ? smooth(0, 1, u) : i + 1 === n ? 1 - smooth(0, 1, u) : 1; return out;
}
/** A spring given a shove: rises quickly, eases back without ringing on. */
const spring = (s, dt, w = 17, z = 0.62) => { for (let i = 0; i < 4; i++) { s.v += (-w * w * s.x - 2 * z * w * s.v) * (dt / 4); s.x += s.v * (dt / 4); } };

const cached = {}; // geometry is expensive, so it is sculpted once per page load, in parallel
function sculptParts(body, progress, coarse, slims) {
  const { PARTS } = BODIES[body];
  return new Promise((resolve, reject) => {
    const size = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 1)), done = [];
    let next = 0, finished = 0;
    const pool = Array.from({ length: size }, () => new Worker(new URL('./sculpt.worker.js', import.meta.url), { type: 'module' }));
    const close = () => pool.forEach((w) => w.terminate());
    const feed = (w) => { if (next < PARTS.length) w.postMessage({ body, i: next++, coarse, slims }); };
    progress?.(0, 'Sculpting armor');
    for (const w of pool) {
      w.onmessage = ({ data }) => {
        done[data.i] = data.out;
        finished++; progress?.(finished / PARTS.length, 'Sculpting armor');
        if (finished === PARTS.length) { close(); resolve(done); } else feed(w);
      };
      w.onerror = (e) => { close(); reject(new Error(e.message || 'Sculpt worker failed')); };
      feed(w);
    }
  });
}
/** One list of [bone, material, geometry] for each of slims, or a single one of the whole thing. */
async function build(body, progress, coarse, slims) {
  const all = (slims ?? [null]).map(() => []);
  (await sculptParts(body, progress, coarse, slims)).forEach((layers, i) => {
    const { bone, side } = BODIES[body].PARTS[i];
    for (const { mat, forms } of layers) forms.forEach(({ attrs, index }, k) => {
      const g = new THREE.BufferGeometry(), out = all[k];
      for (const k in attrs) g.setAttribute(k, new THREE.BufferAttribute(...attrs[k]));
      g.setIndex(new THREE.BufferAttribute(index, 1));
      if (!side) out.push([bone, mat, g]);
      if (side === true || side === 'L') out.push([bone + 'L', mat, g]);
      if (side === true || side === 'R') out.push([bone + 'R', mat, mirrorGeometry(g)]);
    });
  });
  return all;
}
const once = (key, make) => (cached[key] ??= make().catch((e) => { delete cached[key]; throw e; }));
/** The full model, piece by piece, for looking at closely. */
const fullModel = (body, progress) => once(body, async () => (await build(body, progress, 1))[0]);

/**
 * Lighter models, for play: sculpted in cells COARSE times as large, then slimmed as far as can't be seen from where each is used (kit/slim.js): close by, from 7 m and from 16.
 * The last only casts the shadows, so nothing but its outline counts. Level 0 is the full model.
 */
const COARSE = 1.6, SLIM = [{ most: 0.0005, bend: 0.18, tone: 0.2 }, { most: 0.002, bend: 0.45, tone: 0.4 }, { most: 0.0045, bend: 0.65, tone: 0.6 }], OUTLINE = { most: 0.004 };
const ARMS = /^(forearm|hand|cradle|fist|upperArm)/; // all he sees of himself, unless he looks down
const DOWN = -0.12; // rad: from here on he may see his own chest
const BONES = ['hips', 'spine', 'chest', 'head', ...['thigh', 'shin', 'foot', 'pauldron', 'upperArm', 'forearm', 'hand'].flatMap((n) => [n + 'L', n + 'R']), 'cradleL', 'fistL'];
/** Each joined into one piece per material, every point tied to its bone, so a whole body takes a few draws instead of dozens. far: with those for a distance too. Returns { levels: [pieces of each], shade }. A body somebody may look out of has its arms apart from the rest. */
const lightModel = (body, far, progress) => once(`${body}/${far ? 'far' : 'near'}`, async () => {
  const made = (await build(body, progress, COARSE, [...SLIM.slice(0, far ? 3 : 1), OUTLINE])).map((parts) => {
    const byMat = new Map();
    for (const [bone, mat, g] of parts) {
      const n = g.attributes.position.count, at = BONES.indexOf(bone), index = new Uint8Array(n * 4), weight = new Uint8Array(n * 4); if (!g.index.count) continue;
      for (let i = 0; i < n * 4; i += 4) { index[i] = at; weight[i] = 255; }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4, true));
      const k = (!far && ARMS.test(bone) ? '+' : '') + mat; byMat.set(k, [...(byMat.get(k) ?? []), g]);
    }
    return [...byMat].map(([k, list]) => [k.replace('+', ''), mergeGeometries(list), k[0] === '+']);
  });
  const bare = made.pop().map(([, g]) => { const b = new THREE.BufferGeometry(); for (const k of ['position', 'skinIndex', 'skinWeight']) b.setAttribute(k, g.attributes[k]); b.setIndex(g.index); return b; });
  return { levels: made, shade: mergeGeometries(bare) };
});

const down = V(0, -1, 0), holstered = quat(Math.PI / 2, 0, 0);
/**
 * What differs between bodies.
 * hold: weapon poses relative to the chest: grip position, then yaw (left +) and pitch (up +).
 * thigh: where the handgun rides: bone, position, rotation. back: where the shotgun does, from the middle of the chest: to the side, up and back, m.
 * tones: material colors that differ from the usual. lean: carries only the weapon in use and a sidearm.
 * feet: [at rest, armed] for left and right. hipY: standing height, and how far it drops when armed.
 */
const BODIES = {
  trooper: {
    ...trooper, PISTONS: [], tones: { glove: 0x7a6f58 }, hipY: [0.978, 0.045], waist: 0.1, sole: 0.09, hang: [0.392, -0.24, 0.05],
    gait: { max: 6, accel: 9, turn: 4, pace: 1, reach: 0.82, step: 1, jump: 3, spring: 6.5, radius: 0.34 },
    feet: { L: [V(0.13, 0, 0.02), V(0.17, 0, 0.17)], R: [V(-0.13, 0, 0.02), V(-0.19, 0, -0.17)] },
    hold: {
      handgun: { ready: [V(-0.06, 0.1, 0.465), 0.2, -0.5], aim: [V(-0.03, 0.31, 0.5), 0, 0] },
      rifle: { ready: [V(-0.205, 0.07, 0.35), 0.46, -0.2], aim: [V(-0.15, 0.244, 0.36), 0, 0] },
      sniper: { ready: [V(-0.205, 0.07, 0.35), 0.46, -0.2], aim: [V(-0.15, 0.24, 0.36), 0, 0] },
      shotgun: { ready: [V(-0.205, 0.07, 0.35), 0.46, -0.2], aim: [V(-0.15, 0.27, 0.36), 0, 0] },
      launcher: { ready: [V(-0.205, 0.07, 0.38), 0.4, -0.15], aim: [V(-0.16, 0.27, 0.39), 0, 0.12] },
      rocket: { ready: [V(-0.19, 0.255, 0.33), 0.12, -0.2], aim: [V(-0.17, 0.3, 0.34), 0, 0] },
    },
    thigh: ['thighR', V(-0.15, -0.135, -0.018), holstered], back: [0.181, 0.3, 0.309],
  },
  mech: {
    ...mech, hipY: [1.088, 0.065], waist: 0.115, sole: 0.11, hang: [0.46, -0.31, 0.07],
    gait: { max: 5, accel: 5, turn: 2.8, pace: 1.2, reach: 0.94, step: 1.3, jump: 2.8, spring: 5.5, radius: 0.5 },
    feet: { L: [V(0.18, 0, 0.02), V(0.23, 0, 0.19)], R: [V(-0.18, 0, 0.02), V(-0.25, 0, -0.18)] },
    hold: {
      handgun: { ready: [V(-0.06, 0.09, 0.53), 0.2, -0.5], aim: [V(-0.03, 0.33, 0.58), 0, 0] },
      rifle: { ready: [V(-0.23, 0.06, 0.42), 0.46, -0.2], aim: [V(-0.21, 0.244, 0.43), 0, 0] },
      sniper: { ready: [V(-0.23, 0.06, 0.42), 0.46, -0.2], aim: [V(-0.21, 0.24, 0.43), 0, 0] },
      shotgun: { ready: [V(-0.23, 0.06, 0.42), 0.46, -0.2], aim: [V(-0.21, 0.27, 0.43), 0, 0] },
      launcher: { ready: [V(-0.23, 0.06, 0.44), 0.4, -0.15], aim: [V(-0.22, 0.26, 0.46), 0, 0.12] },
      rocket: { ready: [V(-0.25, 0.25, 0.4), 0.12, -0.2], aim: [V(-0.23, 0.3, 0.42), 0, 0] },
    },
    thigh: ['thighR', V(-0.2, -0.135, -0.018), holstered], back: [0.169, 0.3, 0.373],
  },
  raider: {
    ...raider, PISTONS: [], hipY: [0.946, 0.012], waist: 0.095, sole: 0.09, hang: [0.284, -0.285, 0.055], wide: 0.226,
    gait: {
      max: 5.5, accel: 5.4, turn: 3.4, pace: 1, reach: 0.93, step: 0.95, jump: 2.9, spring: 6, radius: 0.32,
      human: { cycle: [[0, 1.3], [0.8, 1.2], [1.2, 1.08], [1.6, 0.98], [2, 0.9], [2.6, 0.78], [3.2, 0.74], [4.2, 0.71], [5, 0.68], [5.6, 0.65]], down: [[0, 0.64], [1.2, 0.62], [1.8, 0.57], [2.2, 0.46], [2.6, 0.39], [3.2, 0.35], [4.7, 0.29], [5.6, 0.27]], bob: [0.019, 0.034], sink: [0.004, 0.02], sway: [0.02, 0.008] },
    },
    tones: { strap: 0x34363a, boot: 0x232325, glove: 0x1f2022, dark: 0x292b2e }, lean: true,
    feet: { L: [V(0.12, 0, 0.02), V(0.14, 0, 0.12)], R: [V(-0.12, 0, 0.02), V(-0.16, 0, -0.13)] },
    // run: how he carries it when he runs, across the body. near: drawn in to his chest, with something right in front of him
    hold: {
      handgun: { ready: [V(-0.055, 0.08, 0.4), 0.2, -0.6], aim: [V(-0.03, 0.29, 0.48), 0, 0], run: [V(-0.06, 0.1, 0.33), 0.35, -0.75], near: [V(-0.05, 0.05, 0.23), 0.45, -0.8] },
      rifle: { ready: [V(-0.17, 0.05, 0.26), 0.5, -0.36], aim: [V(-0.125, 0.224, 0.3), 0, 0], run: [V(-0.17, 0.02, 0.24), 0.86, 0.2], near: [V(-0.15, 0, 0.17), 1.24, 0.5] },
      sniper: { ready: [V(-0.17, 0.05, 0.26), 0.5, -0.36], aim: [V(-0.125, 0.22, 0.3), 0, 0], run: [V(-0.17, 0.02, 0.24), 0.86, 0.2], near: [V(-0.15, 0, 0.17), 1.24, 0.5] },
      shotgun: { ready: [V(-0.17, 0.05, 0.26), 0.5, -0.36], aim: [V(-0.125, 0.25, 0.3), 0, 0], run: [V(-0.17, 0.02, 0.24), 0.86, 0.2], near: [V(-0.15, 0, 0.17), 1.24, 0.5] },
      launcher: { ready: [V(-0.17, 0.05, 0.27), 0.46, -0.32], aim: [V(-0.13, 0.25, 0.32), 0, 0.12], run: [V(-0.17, 0.04, 0.26), 0.8, 0.12], near: [V(-0.15, 0.01, 0.18), 1.18, 0.46] },
      rocket: { ready: [V(-0.16, 0.22, 0.28), 0.14, -0.2], aim: [V(-0.145, 0.27, 0.28), 0, 0], run: [V(-0.16, 0.22, 0.26), 0.2, 0.15], near: [V(-0.15, 0.2, 0.2), 0.3, 0.5] },
    },
    thigh: ['thighR', V(-0.147, -0.135, -0.018), holstered], back: [0.13, 0.29, 0.267],
  },
};
/** A raider in all but his clothes. */
BODIES.officer = { ...BODIES.raider, ...officer, tones: { strap: 0x3a2415, boot: 0x1c1512, glove: 0x2b211a, dark: 0x4d4431 } };

const PARAMS = [
  { key: 'weapon', label: 'In hand', type: 'select', options: [['handgun', 'G17 pistol'], ['rifle', 'M16 rifle'], ['shotgun', 'Shotgun'], ['sniper', 'M2010 sniper rifle'], ['mk14', 'Mk 14 rifle'], ['m249', 'M249 machine gun'], ['launcher', 'Launcher'], ['rocket', 'Rocket launcher'], ['makarov', 'Makarov pistol'], ['ak', 'AK-74 rifle'], ['svd', 'SVD sniper rifle'], ['rpk', 'RPK machine gun'], ['none', 'None']], default: 'rifle' },
  { key: 'stance', label: 'Stance', type: 'select', options: [['ready', 'Ready'], ['aim', 'Aim'], ['rest', 'Rest']], default: 'ready' },
  { key: 'armor', label: 'Armor color', type: 'color', default: '#7d765c' },
  { key: 'accent', label: 'Markings', type: 'color', default: '#b5521f' },
  { key: 'suit', label: 'Undersuit', type: 'color', default: '#2a2b2a' },
  { key: 'visor', label: 'Visor', type: 'color', default: '#6b3410' },
  { key: 'wear', label: 'Paint wear', type: 'range', min: 0, max: 1, step: 0.01, default: 0.6 },
  { key: 'dirt', label: 'Dirt', type: 'range', min: 0, max: 1, step: 0.01, default: 0.62 },
  { key: 'mud', label: 'Mud', type: 'range', min: 0, max: 1, step: 0.01, default: 0.7 },
];

/** What a ball at a point is up against (see kit/world.js) where there is nothing but a flat floor. */
const onFloor = (x, y, z, r, to, margin = 0.06) => { if (y > r + margin) return 0; to[0] = to[2] = 0; to[1] = 1; to[3] = y; return 1; };
async function create(body, values, { groundAt = () => 0, collide = (x, z) => [x, z], ledge, headroom, waterAt, progress, settingsFor = () => ({}), faces = onFloor, carry, far = false, room = null } = {}) {
  const { DIM, GRIP, CRADLE, PISTONS, hold, thigh, back, feet, hipY, waist, sole, hang: hangAt, gait: gaitCfg, tones = {}, lean: light, wide } = BODIES[body], N = gaitCfg.human;
  // manner: what sets one man apart from the next: size, pace of his steps, how far he hunches and turns side-on, how much he moves about
  const { size = 1, pace = 1, hunch: stoop = 0, blade = 0, life: lively = 1 } = values.manner ?? {};
  const model = await lightModel(body, far, progress);
  const c = wearControls(values.wear, values.dirt, values.mud), camo = { value: 0 }, plateCamo = { value: 0 }; // plates carry a fainter version of the cloth's pattern
  const setCamo = (v) => { camo.value = v; plateCamo.value = v * 0.45; }; setCamo(values.camo ?? 0);
  const mats = {
    armor: weathered(c, { color: values.armor, roughness: 0.66, under: 0xb9b3a6, camo: plateCamo }),
    guard: weathered(c, { color: values.armor, roughness: 0.66, under: 0xb9b3a6, scale: 2.1, chips: 0.8 }), // armor seen close to, with wear as fine as on the weapons
    accent: weathered(c, { color: values.accent, roughness: 0.66, under: 0xa89c88, underMetal: 0.4, chips: 1.15 }),
    suit: weathered(c, { color: values.suit, roughness: 0.9, chips: 0, fabric: 1, grime: 0.7, camo }),
    steel: weathered(c, { color: 0x8d8a83, roughness: 0.36, metalness: 0.9, under: 0xb0aca4, chips: 0.4 }),
    glove: weathered(c, { color: tones.glove ?? 0x24221f, roughness: 0.84, chips: 0, fabric: 0.4, grime: 0.8 }),
    pad: weathered(c, { color: 0x6a5f4a, roughness: 0.72, chips: 0, grime: 0.7, scale: 1.8 }),
    boot: weathered(c, { color: tones.boot ?? 0x2c2722, roughness: 0.78, under: 0x6d5a44, underMetal: 0, chips: 0.8 }),
    strap: weathered(c, { color: tones.strap ?? 0x4b4231, roughness: 0.92, under: 0x7d7154, underMetal: 0, chips: 0.55, fabric: 1 }),
    rubber: weathered(c, { color: 0x161514, roughness: 0.95, chips: 0 }),
    dark: weathered(c, { color: tones.dark ?? 0x2e3031, roughness: 0.5, metalness: 0.7, under: 0xb0aca4, chips: 0.9 }),
    visor: visorMaterial(values.visor),
    glow: glowMaterial(0xffa04a, 3.5),
  };
  if (values.skin) Object.assign(mats, {
    skin: weathered(c, { color: values.skin, roughness: 0.58, chips: 0, grime: 0.55 }),
    scarf: weathered(c, { color: values.scarf, roughness: 0.95, chips: 0, fabric: 1, grime: 0.6 }),
    pack: weathered(c, { color: 0x50504e, roughness: 0.95, chips: 0, fabric: 1, grime: 0.8, camo }),
    hair: weathered(c, { color: 0x3b3129, roughness: 0.9, chips: 0 }),
    canteen: weathered(c, { color: 0x3d4043, roughness: 0.6, under: 0x9a9c9e, chips: 0.8 }),
  });

  // Skeleton. Every bone hangs off root and is placed in root space each frame.
  const root = new THREE.Group(); root.name = body; root.scale.setScalar(size);
  const bones = {};
  for (const n of BONES) { bones[n] = new THREE.Group(); bones[n].name = n; root.add(bones[n]); }
  const slim = new THREE.Group(), skeleton = new THREE.Skeleton(BONES.map((n) => bones[n]), BONES.map(() => new THREE.Matrix4())), around = new THREE.Sphere(V(0, 1, 0), 2.6);
  slim.name = 'light'; root.add(slim);
  const skin = (g, mat, name) => { const m = new THREE.SkinnedMesh(g, mat); m.name = name; m.boundingSphere = around; m.bind(skeleton, new THREE.Matrix4()); return m; };
  const trunk = [], look = (yes) => { for (const m of trunk) m.visible = yes; }; // what of him is out of sight when he looks ahead
  const shapes = model.levels.map((pieces, i) => {
    const group = new THREE.Group(); group.level = i + 1; group.visible = !i; slim.add(group);
    for (const [mat, g, arm] of pieces) { const m = skin(g, mats[mat], `body_${mat}`); m.receiveShadow = true; group.add(m); if (!far && !arm) trunk.push(m); }
    return group;
  });
  // Head and shoulder plates are out of the picture when seen through his eyes, but his shadow keeps them
  const HIDDEN = ['head', 'pauldronL', 'pauldronR'], stand = Object.fromEntries(HIDDEN.map((n) => { const g = new THREE.Group(); root.add(g); return [n, g]; }));
  const shadowBones = new THREE.Skeleton(BONES.map((n) => stand[n] ?? bones[n]), BONES.map(() => new THREE.Matrix4()));
  const shade = skin(model.shade, SHADOW_ONLY, 'shade'); shade.bind(shadowBones, new THREE.Matrix4()); shade.castShadow = true; shade.userData.fixed = true; slim.add(shade);
  const afar = (o) => { if (far) o.traverse((m) => { if (m.castShadow) m.layers.enable(2); }); }; afar(shade); // those met at a distance cast into the map for that too (play/stage.js)
  let level = 1, whole = null; // whole: the full model's meshes, once they have been asked for
  const showLevel = () => { const full = level === 0 && !!whole; slim.visible = !full; whole?.forEach((m) => { m.visible = full; }); for (const g of shapes) g.visible = g.level === (level || 1); };
  /** Picks a level of detail. The full model (0) is sculpted the first time; until it is ready the lighter one stays up. */
  async function detail(l) {
    level = l; showLevel();
    if (l || whole) return;
    const parts = await fullModel(body, progress); if (whole) return;
    whole = parts.map(([bone, mat, g]) => { const m = new THREE.Mesh(g, mats[mat]); m.name = `${bone}_${mat}`; m.castShadow = m.receiveShadow = true; bones[bone].add(m); return m; });
    showLevel();
  }
  // Hydraulics: a sleeve fixed to one bone, a polished rod sliding out toward the other
  const pistons = PISTONS.flatMap(([a, b, r]) => [L, R].map((side) => {
    const s = side === L ? 'L' : 'R', end = ([bone, p]) => [bones[bone + s], V(p[0] * side, p[1], p[2])];
    const part = (geo, mat, name) => {
      geo.setAttribute('aRest', new THREE.BufferAttribute(geo.attributes.position.array.map((v, i) => v + (i % 3 === 1 ? 0.7 : 0)), 3));
      const m = new THREE.Mesh(geo, mats[mat]); m.name = name; m.castShadow = m.receiveShadow = true; root.add(m); return m;
    };
    return { a: end(a), b: end(b), sleeve: part(tube(0, 1, r, r * 0.62, 0.05, { seg: 18 }), 'dark', 'piston_dark'), rod: part(rod(-1, 0, r * 0.55, { seg: 14 }), 'steel', 'rod_steel') };
  }));
  const place = ([bone, p]) => p.clone().applyQuaternion(bone.quaternion).add(bone.position);
  // The left hand has three shapes: closed round a grip, fitted under the shotgun's pump, and a fist. Those not in use are shrunk away
  const under = CRADLE && { pos: V(...CRADLE.pos), bar: V(...CRADLE.bar), palm: V(...CRADLE.palm) }; const FIST = BODIES[body].PARTS.some((p) => p.bone === 'fist'); let cradled = false, balled = false;
  function leftHand() {
    const { handL, cradleL, fistL } = bones, up = cradled ? cradleL : balled && FIST ? fistL : handL;
    for (const b of [handL, cradleL, fistL]) { b.position.copy(handL.position); b.quaternion.copy(handL.quaternion); b.scale.setScalar(b === up ? 1 : 1e-5); }
  }
  function drive() {
    leftHand();
    for (const { a, b, sleeve, rod: shaft } of pistons) {
      const p = place(a), q = place(b), d = q.clone().sub(p), len = d.length(), turn = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d.normalize());
      sleeve.position.copy(p); sleeve.quaternion.copy(turn); sleeve.scale.z = Math.min(len * 0.6, 0.15);
      shaft.position.copy(q); shaft.quaternion.copy(turn); shaft.scale.z = len * 0.9;
    }
  }
  const arsenal = {};
  function equip(w) {
    const inst = w.create({ ...Object.fromEntries(w.params.map((p) => [p.key, p.default])), ...settingsFor(w.id) });
    arsenal[w.id] = { ...inst, pos: V(), rot: quat(0, 0, 0), id: w.id, tall: inst.sockets.eye ? inst.sockets.eye - 0.035 : new THREE.Box3().setFromObject(inst.object).max.y }; // tall: how far below his eye the grip is when he looks along it
    root.add(inst.object); afar(inst.object);
  }
  for (const w of WEAPONS) if (!carry || carry.includes(w.id)) equip(w);
  // What he carries, in order, and where each of those rides. The rest of the arsenal is only there to be picked up
  let kit = [], places = {}; const mounts = new Map();
  const sling = (id) => { places[id] = light ? own(HOME, id) : short(id) ? 'thigh' : [own(HOME, id), 'right', 'left', 'outer'].find((p) => !kit.some((o) => o !== id && places[o] === p)); };
  function outfit(guns = KIT) { places = {}; kit = (light ? Object.keys(arsenal) : [...guns]).filter((id) => arsenal[id]); kit.forEach(sling); }
  /** Where a gun rides: bone, position, rotation. */
  function mount(id) {
    const at = places[id] ?? own(HOME, id); if (at === 'thigh') return thigh; const key = id + at; let m = mounts.get(key);
    if (!m) { const side = at === 'left' ? L : R, b = own(BULK, id); mounts.set(key, (m = ['chest', V(side * back[0], back[1] + b.up, -back[2] - b[side === L ? 'left' : 'right'] - (at === 'outer' ? ON_TOP : 0)), axes(V(0, 0, side), down)])); }
    return m;
  }
  /** Puts one gun in the place of another among those he carries. */
  function trade(old, id) { const i = kit.indexOf(old), slot = i < 0 ? Math.max(0, kit.indexOf('rifle')) : i; if (i < 0) old = kit[slot]; kit[slot] = id; if (old !== active) delete places[old]; sling(id); }

  const state = { ...values }; let active = null; outfit(); if (state.weapon !== 'none' && !kit.includes(state.weapon)) trade(null, state.weapon);
  const blend = { aim: values.stance === 'aim' ? 1 : 0, rest: values.stance === 'rest' ? 1 : 0 };
  let first = true;

  // Orients a limb segment so -y runs along dir and +z leans toward front.
  const basis = (dir, front) => {
    const y = dir.clone().negate(), z = front.clone().addScaledVector(y, -front.dot(y)).normalize();
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y, z));
  };
  // Two-bone IK: returns the middle joint and the reachable end.
  const solve = (from, to, a, b, pole) => {
    const d = to.clone().sub(from), len = THREE.MathUtils.clamp(d.length(), Math.abs(a - b) + 0.02, (a + b) * 0.998);
    d.normalize();
    const cos = (a * a + len * len - b * b) / (2 * a * len), side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    return { mid: from.clone().addScaledVector(d, a * cos).addScaledVector(side, a * Math.sqrt(1 - cos * cos)), end: from.clone().addScaledVector(d, len), side };
  };
  const set = (n, p, q) => { bones[n].position.copy(p); bones[n].quaternion.copy(q); };

  const debug = { reach: {}, short: {} }, gait = createGait(root, { ...gaitCfg, pace: gaitCfg.pace * pace }, { groundAt, collide, ledge, headroom, waterAt });
  function arm(side, chestP, chestQ, wrist, handQ, loose, bend, bendBy, held = 0) {
    const s = side === L ? 'L' : 'R';
    const sh = V(...DIM.shoulder); if (N) sh.add(V(-0.012 * held, 0.014 * held * blend.aim + 0.006 * idle.heave, 0.03 * held)); // the shoulder comes forward with the reach, and rises as he breathes
    sh.x *= side; sh.applyQuaternion(chestQ).add(chestP);
    // Elbows drop outward when holding a weapon, and point straight back when the arms swing free
    const pole = (N ? V(side * lerp(0.42, side === R ? 0.75 : 0.5, blend.aim), -1, -0.3) : V(side * 1.05, -1, -0.25)).normalize().lerp(V(side * lerp(0.12, 0.6, gait.run), -0.1, -1), loose);
    if (tuck) pole.normalize().lerp(V(side * 0.35, -1, -0.4), tuck * (1 - loose));
    if (bendBy) pole.normalize().lerp(bend, bendBy); // reaching for a mount
    pole.applyQuaternion(chestQ);
    const { mid, end, side: out } = solve(sh, wrist, DIM.upperArm, DIM.forearm, pole);
    debug.reach[s] = wrist.distanceTo(end);
    const up = basis(mid.clone().sub(sh).normalize(), out.clone().negate());
    const fd = end.clone().sub(mid).normalize();
    // Forearm shares the hand's twist so the gauntlet lines up with the wrist
    const twist = V(0, 0, 1).applyQuaternion(handQ).multiplyScalar(0.8).add(V(0, 0, 1).applyQuaternion(up).multiplyScalar(0.35));
    set('upperArm' + s, sh, up); set('forearm' + s, mid, basis(fd, twist)); set('hand' + s, end, handQ);
    const rest = chestQ.clone().multiply(quat(0, 0, side * 0.14));
    // Throwing, his upper arm rolls right over: the pad on his shoulder goes up with it, not round it
    let along = 0.42; if (bendBy > 0 && act?.move.from) { along = lerp(along, 0.86, Math.min(1, bendBy)); const hang = V(0, -1, 0).applyQuaternion(rest); up.slerp(rest.clone().premultiply(new THREE.Quaternion().setFromUnitVectors(hang, mid.clone().sub(sh).normalize())), Math.min(1, bendBy)); }
    set('pauldron' + s, sh, rest.slerp(up, along));
  }
  let tuck = 0; // how far his elbows are kept in and down
  let sat = 0; // how far he is down on a seat, 0 to 1. The seat is gait.seat: see locomotion.js; besides that it has hang (0 to 1: his head has dropped onto his chest, and he won't lift it again), sit (0 for one who stands), hip (how high his hips are above the floor, m), lean (how far forward he leans, radians) and back (how far behind the middle of it his hips are, m)
  let task = null, busy = 0; // what he has a hand on, such as a handwheel: { side, p, q, bar, palm }, p and q in the world, and `and`: the same for his other hand. busy: how far he has reached for it
  const UP = V(0, 1, 0), KNEEL = 0.475 * (DIM.thigh / 0.44); // KNEEL: how far the hips come down when he drops to one knee
  /** How far down he is, 0 to 1: bent low on the move, he is not down as far as on one knee. */
  const sunk = () => (N ? idle.low.x : gait.ducked * (1 + gait.prowling * lerp(0.2, -0.08, gait.move)));
  const perch = { hip: 0.5, back: 0 }; let tick = 0; // this frame's time step
  function leg(side, hipsP, hipsQ, ft, kneel = 0) {
    const s = side === L ? 'L' : 'R', e = sole, g = (dx, dz) => gait.under(ft.x + dx, ft.z + dz);
    const hip = V(...DIM.hip); hip.x *= side; hip.applyQuaternion(hipsQ).add(hipsP);
    const unturn = root.quaternion.clone().invert(), yaw = ft.yaw - gait.heading;
    const up = V(g(-e, 0) - g(e, 0), 2 * e, g(0, -e) - g(0, e)).normalize().lerp(UP, Math.min(1, ft.lift * 6)).normalize().applyQuaternion(unturn);
    // Sit on the highest point under the sole so boots never sink
    const h = Math.max(g(0, 0), (g(e, 0) + g(-e, 0) + g(0, e) + g(0, -e)) / 4) - root.position.y;
    const flat = new THREE.Quaternion().setFromUnitVectors(UP, up).multiply(quat(0, yaw, 0)), fq = new THREE.Quaternion();
    const place = V(ft.x - root.position.x, 0, ft.z - root.position.z).applyQuaternion(unturn).divideScalar(size).setY((h + ft.lift) / size - 0.006), ankle = V();
    // Roll over the toe when pushing off, over the heel when landing. Returns how far the leg falls short of the ankle
    const tilt = (pitch) => {
      const pivot = V(0, 0, pitch > 0 ? sole * 1.5 : -sole * 0.8); fq.copy(flat).multiply(quat(pitch, 0, 0));
      ankle.copy(place).add(pivot.clone().applyQuaternion(flat)).add(V(0, DIM.ankle, 0).sub(pivot).applyQuaternion(fq));
      return ankle.distanceTo(hip) - (DIM.thigh + DIM.shin) * 0.998;
    };
    // A foot planted out of reach stays on the ground: the heel peels up if it is behind him, the toe if it is in front
    const pitch = ft.pitch + kneel, short = tilt(pitch); debug.short[s] = Math.max(0, short);
    let peel = 0;
    if (short > 0 && !ft.swinging && !gait.airborne) {
      const most = V(0, 0, 1).applyQuaternion(flat).dot(place.clone().sub(hip)) < 0 ? 1.1 : -0.6;
      let lo = 0, hi = 1;
      if (tilt(pitch + most) < 0) for (let n = 0; n < 9; n++) { const half = (lo + hi) / 2; if (tilt(pitch + most * half) > 0) lo = half; else hi = half; }
      peel = most * hi;
    }
    ft.peel = clamp(peel, (ft.peel ?? 0) - 14 * tick, (ft.peel ?? 0) + 14 * tick);
    const left = tilt(pitch + ft.peel); if (N) debug.short[s] = Math.max(0, left); // rolling onto the toe is reach enough: no need to sink as well
    // A leg swinging through never snaps straight and back: near its full length it gives, and the foot comes along
    if (N && ft.swinging && !gait.airborne) { const L1 = DIM.thigh + DIM.shin, d = ankle.distanceTo(hip), e1 = L1 * 0.06, over = d - (L1 - e1); if (over > 0) ankle.sub(hip).multiplyScalar(1 + ((L1 - e1 * Math.exp(-over / e1)) / d - 1) * smooth(0, 0.03, ft.lift)).add(hip); }
    // The knee is a hinge across the foot's heading, so it folds in line with the foot wherever the leg points
    const toe = yaw + side * 0.06, hinge = V(Math.cos(toe), 0, -Math.sin(toe));
    const front = V().crossVectors(ankle.clone().sub(hip), hinge).normalize();
    const { mid, end, side: out } = solve(hip, ankle, DIM.thigh, DIM.shin, front);
    debug.reach['foot' + s] = ankle.distanceTo(end);
    set('thigh' + s, hip, basis(mid.clone().sub(hip).normalize(), out));
    set('shin' + s, mid, basis(end.clone().sub(mid).normalize(), out));
    set('foot' + s, end, fq);
  }

  // Where a hand has to be to hold a weapon
  function gripOn(w, side, main = side === R) {
    const so = CRADLE && CRADLED.has(like(w.id)) ? under : w.sockets.support;
    return main ? handAt(w, side, V(0, -0.028, -0.014), V(0, 1, 0.24), V(-side, 0, 0)) : handAt(w, side, V(0, 0, -w.support).add(so.pos), so.bar, so.palm);
  }
  /** ...or any other part of it: pos on the weapon, bar and palm as for its sockets. */
  function handAt(w, side, pos, bar, palm) {
    const z = bar.clone().normalize(), x = palm.clone().addScaledVector(z, -palm.dot(z)).normalize().multiplyScalar(-side);
    const gq = w.rot.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, V().crossVectors(z, x), z)));
    return { gq, wrist: pos.clone().applyQuaternion(w.rot).add(w.pos).sub(V(GRIP[0] * side, GRIP[1], GRIP[2]).applyQuaternion(gq)) };
  }

  // The same while it is being drawn: a left-handed draw starts on the grip, then passes it to the right and moves to the foregrip
  function handOn(w, side, plan, drawn) {
    if (side === R || side !== plan.hand) return gripOn(w, side);
    const g = gripOn(w, L, true), s = gripOn(w, L), pass = smooth(0.76, 1, drawn);
    g.wrist.lerp(s.wrist, pass); g.gq.slerp(s.gq, pass);
    return g;
  }

  // The weapon out, or on its way out or back, and how far along it is
  let drawn = 0, dive = 0, ground = null, later = null; // ground: where the gun he is picking up lies, { id, p, q } in the world. later: what he is to hold once he has it
  // Shooting: what he is aiming at, how far up or down that is, and the springs that take the kick and any hit
  let mark = null, tilt = 0, twist = 0, since = 9;
  const wrap = (r) => Math.atan2(Math.sin(r), Math.cos(r)), off = () => (gait.watch === null ? 0 : wrap(gait.watch - gait.heading));
  const kick = { x: 0, v: 0 }, hitX = { x: 0, v: 0 }, hitZ = { x: 0, v: 0 }, barrel = V(0, 0, 1);
  let doll = null;
  // A punch, a throw or a slam of the gun under way: { kind, move, keys, t, done, room, stop }, and where it has got to. room(): how much there is in front of his chest, m. stop: seconds it is held up by what it hit
  let act = null; const now = { by: 0 }, frag = fragMesh(), things = { throw: frag, stick: chargeMesh(), lay: mineMesh(), click: clickerMesh() }; for (const o of Object.values(things)) { o.visible = false; root.add(o); } things.stick.userData.lamp.visible = false;
  // Up against something: he draws his gun in across his chest until there is room to raise it. by: how far he has. corner, up: with a wall beside him as well, he holds it upright
  const tight = { on: false, by: 0, corner: false, up: 0, wait: Math.random() * 0.1 };
  function cramp(dt) {
    if ((tight.wait -= dt) < 0) {
      tight.wait = 0.07 + Math.random() * 0.05; const w = arsenal[active], up = !!mark || state.stance === 'aim', s = V(0, DIM.shoulder[1], 0).applyQuaternion(bones.chest.quaternion).add(bones.chest.position), pitch = up ? tilt : -0.12, dir = V(0, Math.sin(pitch), Math.cos(pitch)).applyQuaternion(quat(0, twist, 0)).applyQuaternion(root.quaternion);
      const need = own(hold, active)[up ? 'aim' : 'ready'][0].z + w.sockets.muzzle.z * (up ? 1 : 0.92) + (up ? 0.07 : 0.13) + (tight.on ? 0.1 : 0) + 0.16 * gait.speed; // how much he takes up with it held out, and will have come on before he has drawn it in
      tight.on = (up ? [[-0.12, 0], [0.04, -0.06]] : [[-0.1, -0.18], [0.16, -0.36], [-0.02, -0.62], [0.17, -0.62]]).some(([x, y]) => { const p = toWorld(V(x, y, 0).applyQuaternion(quat(0, twist, 0)).add(s)); return room(p, dir, need) < need - 0.01; });
      if (tight.on) { const aside = V(0.95, 0.2, 0.25).normalize().applyQuaternion(quat(0, twist, 0)).applyQuaternion(root.quaternion), far = tight.corner ? 0.85 : 0.72; tight.corner = [-0.1, -0.35].some((y) => room(toWorld(V(0, y, 0.12).applyQuaternion(quat(0, twist, 0)).add(s)), aside, far) < far - 0.01); }
    }
    tight.up += ((tight.on && tight.corner && !short(active) ? 1 : 0) - tight.up) * (1 - Math.exp(-dt * 8));
    tight.by += ((tight.on ? 1 : 0) - tight.by) * (1 - Math.exp(-dt * 9)); if (tight.by < 1e-3) tight.by = 0;
  }
  // Seen through his eyes: { yaw, pitch, steady (0 to 1: sights up), low (weapon lowered), lob, block (0 to 1: something right in front of the barrel) }, or null
  let view = null; const eye = { at: V(), y: 0, v: 0, rest: 0, fresh: true, sway: 0, dip: 0, yaw: 0, pitch: 0 };
  const toWorld = (p) => p.clone().multiplyScalar(size).applyQuaternion(root.quaternion).add(root.position);

  // ── What a man does without thinking ────────────────────────────────────
  // shift: his weight on the left leg (1) or the right (-1). yaw, pitch: where he is glancing. low: how far down on his knees he is. puff: how out of breath he is. heave: the breath itself, -1 to 1
  const idle = { shift: { x: 0, v: 0, to: 0, wait: 1 + Math.random() * 4 }, yaw: { x: 0, v: 0, to: 0 }, pitch: { x: 0, v: 0, to: 0 }, low: { x: 0, v: 0, to: 0 }, wait: Math.random() * 2, puff: 0, beat: Math.random() * 6, heave: 0 };
  const ease = (s, dt, w) => { for (let i = 0; i < 2; i++) { s.v += (w * w * (s.to - s.x) - 2 * w * s.v) * (dt / 2); s.x += s.v * (dt / 2); } }; // sets off and arrives gently
  const pick = (a, b) => a + Math.random() * (b - a);
  /** busy: 0 to 1, his eyes are on his sights. */
  function live(dt, busy) {
    const s = idle.shift, m = gait.move; if ((s.wait -= dt) < 0) { s.wait = pick(3.5, 9) / lively; s.to = s.to > 0.3 ? pick(-1, -0.5) : s.to < -0.3 ? pick(-0.1, 1) : pick(0, 1) < 0.5 ? -0.9 : 0.9; }
    // A glance is quick, then he takes a moment to look
    if ((idle.wait -= dt) < 0) { idle.wait = pick(0.9, 3.4) / lively; const ahead = Math.random() < 0.38; idle.yaw.to = ahead ? pick(-0.1, 0.1) : pick(0.35, 1) * (idle.yaw.to > 0.2 ? -1 : idle.yaw.to < -0.2 ? 1 : Math.random() < 0.5 ? 1 : -1); idle.pitch.to = pick(-0.09, 0.07); }
    idle.low.to = gait.ducked * (1 - 0.85 * m); if (first) { idle.low.x = idle.low.to; idle.low.v = 0; } else ease(idle.low, dt, 8);
    ease(s, dt, 2.1); ease(idle.yaw, dt, 9); ease(idle.pitch, dt, 9);
    idle.free = (1 - busy) * (1 - 0.35 * m) * (1 - 0.8 * gait.run) * (1 - 0.5 * gait.ducked);
    idle.puff += (gait.run * m - idle.puff) * (1 - Math.exp(-dt * (gait.run > idle.puff ? 0.3 : 0.12))); idle.beat += dt * (1.6 + 1.9 * idle.puff); idle.heave = Math.sin(idle.beat) * (0.4 + idle.puff);
  }


  function update(dt, t) {
    if (doll) return lie(dt);
    tick = first ? 1 : dt;
    const k = first ? 1 : 1 - Math.exp(-dt * 9);
    const haul = gait.climb && !first ? gait.climb.hold : 0; // how much his weight is on his hands
    const held = (state.stance !== 'rest' || mark || view) && state.weapon !== 'none' ? state.weapon : null;
    if (first) { active = held; drawn = held ? 1 : 0; }
    else if (active && active === held) drawn = Math.min(1, drawn + dt / (ground ? PICK_TIME : DRAW_TIME));
    else if (active) drawn = Math.max(0, drawn - dt / STOW_TIME);
    if (!drawn) active = held;
    if (ground && drawn === 1) { ground = null; if (later) state.weapon = later; later = null; }
    const plan = active ? DRAW[ground ? 'ground' : places[active] ?? own(HOME, active)] : null, grab = active ? smooth(0, GRAB, drawn) : 0, reaching = grab * (1 - smooth(GRAB + 0.04, 0.8, drawn));
    dive = ground ? smooth(0, 0.36, drawn) * (1 - smooth(0.44, 0.92, drawn)) : 0; // how far down he has gone for a gun on the ground
    const low = plan && !plan.back && !ground ? reaching : 0, high = plan?.back ? reaching * plan.hand : 0; // toward the thigh; over a shoulder (side)
    blend.rest += ((held ? 0 : 1) - blend.rest) * k;
    { const to = gait.seat?.sit ?? 0; sat += (to - sat) * (first ? 1 : 1 - Math.exp(-dt * 7)); if (sat < 1e-3) sat = 0; }
    if (gait.seat && active) { tight.on = true; tight.by += (1 - tight.by) * k; tight.up += ((short(active) ? 0 : 1) - tight.up) * k; } // sitting close together, he holds his gun upright between his knees
    else if (room && N && !view && !first && active && drawn === 1 && (!act || !act.move.gun)) cramp(dt); else tight.on = tight.by > 0 && !!(tight.by = Math.max(0, tight.by - dt * 6));
    blend.aim += ((held && active === held && drawn > 0.6 && !tight.on && (view ? !view.low : mark || state.stance === 'aim') ? 1 : 0) - blend.aim) * k;
    const f = 1 - blend.rest, a = blend.aim, breathe = Math.sin(t * 1.7);
    if (act) { act.stop -= dt; act.t += dt * (act.stop > 0 ? 0.12 : 1); if (act.t >= act.keys.at(-1)[0]) act = null; } if (act) moved(act.keys, act.t, now); else now.by = now[6] = now[7] = 0;
    const butt = act?.move.gun ? now.by : 0, alone = now.by - butt; // how far he is into slamming the gun, or into something his left hand does alone
    busy += ((task?.on ? 1 : 0) - busy) * (first ? 1 : 1 - Math.exp(-dt * 5)); if (busy < 1e-3) busy = 0;
    if (!act?.move.gun) since += dt; if (active) arsenal[active].cycle(since); // a pump or a bolt waits until both hands are free for it
    tuck += ((view && drawn > 0.8 && own(SEEN, active)?.tuck ? 1 : 0) - tuck) * (first ? 1 : 1 - Math.exp(-dt * 6)); if (tuck < 1e-3) tuck = 0; // once both hands are on it
    for (const s of [kick, hitX, hitZ]) spring(s, dt);
    if (mark) {
      const dx = mark.x - root.position.x, dz = mark.z - root.position.z;
      if (!mark.ahead) gait.watch = Math.atan2(dx, dz);
      mark.tilt = mark.ahead ? 0 : clamp(Math.atan2(mark.y - root.position.y - size * (hipY[0] - KNEEL * sunk() + DIM.chestUp + DIM.shoulder[1]), Math.hypot(dx, dz)) + mark.lob, -0.6, 0.6);
    }
    if (view) { gait.watch = view.yaw; gait.close = true; tilt = view.pitch; } else tilt += ((mark?.tilt ?? 0) - tilt) * k;
    // Chest, head and weapon come round first; the feet follow
    twist += ((mark ? clamp(off(), -0.6, 0.6) : 0) - twist) * (first ? 1 : 1 - Math.exp(-dt * 11));
    const jar = kick.x * (RECOIL[active]?.rock ?? 0), look2 = tilt * (view ? 1 : a);

    // Feet: bladed stance when armed, parallel at rest, narrower on the move, wider in a turn
    const home = (k, turnout) => {
      const p = feet[k][0].clone().lerp(feet[k][1], f), m = gait.move; p.z += (k === 'L' ? 0.12 : -0.17) * (KNEEL / 0.475) * gait.ducked; // one foot well back, to go down on that knee
      // An ordinary man's feet land close to one line when he goes forward, closer still at a run; stepping sideways they stay apart
      const near = N ? lerp(0.25 * m, lerp(0.67, 0.86, gait.run) * m, smooth(0.5, 0.95, Math.abs(gait.dir.y))) - 0.3 * m * Math.min(1, Math.abs(gait.omega) / 2) * (1 - gait.run) : 0.42 * m - 0.5 * m * Math.min(1, Math.abs(gait.omega) / 2);
      return { x: p.x * (1 - near), z: p.z * (1 - m), yaw: turnout * (1 - 0.8 * m) * (1 - 0.6 * gait.ducked) };
    };
    gait.step(dt, { L: home('L', 0.12 + 0.05 * f), R: home('R', -0.12 - 0.42 * f) }, first);
    if (view) twist = gait.seat ? clamp(off(), -0.7, 0.7) : off(); // from a seat he turns only his head
    const turned = twist * (view ? 1 : lerp(0.6, 1, a));
    const { stride, late, bounce, bob, jolt, settle, roll, sway } = gait.body(), m = gait.move, dip = gait.crouch, am = Math.max(m, gait.hop);
    const lean = (n) => new THREE.Quaternion().setFromAxisAngle(V(gait.dir.y, 0, -gait.dir.x), gait.lean * n);
    // Running low, as a soldier moves under fire: hips down and back, chest forward over them, eyes level. Eased off on hills and in the air
    const duck = gait.ducked, leap = Math.max(gait.hop, clamp(dip / 0.1, 0, 1)); // a landing already bends him low, so the two don't stack
    const tac = gait.run * (0.85 + 0.15 * f), hunch = 0.15 * tac * (1 - 0.3 * a) * (1 - 0.8 * leap), squat = 0.055 * gaitCfg.step * tac * (1 - leap) * (1 - Math.min(1, 1.5 * gait.slope));
    const struck = quat(0.16 * hitZ.x - 0.05 * jar - 0.22 * look2, -0.05 * jar, -0.16 * hitX.x);
    let hipsQ, chestQ, hipsP, turnBy = 0, tipBy = 0, bow = 0; // turnBy, tipBy, bow: how far the stride turns and tips his chest, and how far forward he is bent, all of which the weapon goes along with
    if (N) {
      // His whole body goes into a throw: back on the rear foot, then over the front one
      const windup = act?.move.from ? smooth(0, 0.3, act.t) * (1 - smooth(0.33, 0.5, act.t)) : 0, over = act?.move.from ? smooth(0.36, 0.54, act.t) * (1 - smooth(0.68, 1.02, act.t)) : 0, heft = 0.32 * over - 0.2 * windup, wind = 0.22 * windup - 0.26 * over;
      live(dt, a);
      const { x: tx, z: tz } = gait.tilt, tip = Math.hypot(tx, tz), into = (n) => new THREE.Quaternion().setFromAxisAngle(tip > 1e-4 ? V(tz / tip, 0, -tx / tip) : V(1, 0, 0), tip * n), still = (1 - m) * (1 - gait.hop), W = idle.shift.x * still * (1 - duck) * (1 - 0.6 * a), glance = idle.yaw.x * idle.free, puff = idle.heave;
      const low2 = idle.low.x, fore = 0.03 * tac * (1 - 0.8 * leap) + 0.3 * stoop * (1 - 0.5 * a) + (gait.seat ? 0 : 0.24 * busy) + (gait.seat ? gait.seat.lean ?? 0 : 0) + duck * lerp(0.26 - 0.12 * a, 0.2 - 0.08 * a, m); // how far his whole trunk leans
      // The rest is in his upper back: at a run he rounds it, with his shoulders up and his head down between them, and his hips stay under him
      const curl = (0.17 * tac * (1 - 0.6 * a) + duck * lerp(0.08, 0.4 - 0.22 * a, m)) * (1 - 0.8 * leap) + 0.4 * stoop * (1 - 0.5 * a) + 0.2 * gait.tuck;
      turnBy = lerp(0.055, 0.17, gait.run) * stride * (1 - 0.65 * a); tipBy = -0.035 * roll * (1 - 0.7 * a); bow = fore + curl + gait.lean * 0.75;
      hipsQ = into(0.5).multiply(lean(0.45)).multiply(quat(0.4 * fore + 0.35 * heft, 0.5 * wind, 0)).multiply(quat(0.02 * f + 1.2 * dip + 0.26 * dive, -0.17 * f * (1 - 0.85 * m) + gait.legYaw * 0.8 - 0.6 * gait.twist - lerp(0.085, 0.14, gait.run) * stride + 0.05 * glance * still, lerp(0.062, 0.075, gait.run) * roll + 0.4 * gait.cross + 0.055 * W));
      chestQ = into(0.8).multiply(lean(0.75)).multiply(quat(fore + curl + heft + (0.025 + 0.025 * a) * f, wind, 0)).multiply(quat(-0.014 * puff - 0.03 * jolt * (1 - 0.7 * a) + 2 * dip * (1 - 0.5 * a) + 0.16 * low + 0.62 * dive, ((-0.24 - 0.12 * a) * (1 - 0.3 * m * (1 - a)) + blade) * f + gait.legYaw * 0.22 + turnBy + 0.16 * high - 0.1 * low + 0.2 * glance * still, tipBy - 0.035 * W + 0.2 * low - 0.05 * high));
      chestQ.multiply(struck).multiply(quat(now[7], 0, 0)).premultiply(quat(0, turned + now[6], 0));
      hipsP = V(Math.cos(gait.legYaw) * sway + 0.044 * W + 0.26 * tx, hipY[0] - hipY[1] * f * (1 - 0.75 * m) + gait.low * 0.85 + 0.002 * puff + bob - dip - 0.2 * squat - gait.give - KNEEL * Math.max(low2, 0.68 * dive) - 0.03 * smooth(0.5, 1, low2) - 0.09 * tip * m - 0.006 * Math.abs(W) - 0.036 * a * (1 - duck) - 0.042 * tac * (1 - leap) * (1 - Math.min(1, 1.5 * gait.slope)) - 0.035 * windup - 0.055 * over, 0.004 - 0.07 * windup + 0.1 * over - 0.05 * fore - 0.45 * Math.max(0, dip) - Math.sin(gait.legYaw) * sway + 0.26 * tz);
    } else {
      hipsQ = lean(0.6).multiply(quat(0.03 * f + 1.2 * dip + 0.26 * dive + 0.5 * hunch + duck * (0.12 + 0.1 * gait.prowling * m), -0.3 * f * (1 - 0.85 * m) + gait.legYaw * 0.8 - 0.6 * gait.twist - 0.13 * stride, 0.055 * roll + 0.4 * gait.cross));
      chestQ = lean(0.9).multiply(quat((0.07 + 0.05 * a) * f + 0.006 * breathe - 0.045 * jolt * (1 - 0.7 * a) + 2 * dip * (1 - 0.5 * a) + 0.16 * low + 0.62 * dive + hunch + duck * (0.34 - 0.16 * a + 0.2 * gait.prowling * m), (-0.42 - 0.14 * a) * f * (1 - 0.12 * m * (1 - a)) + gait.legYaw * 0.2 + 0.09 * stride * (1 - 0.7 * f) + 0.16 * high - 0.1 * low, -0.03 * roll * (1 - a) + 0.2 * low - 0.05 * high));
      chestQ.multiply(struck).multiply(quat(now[7], 0, 0)).premultiply(quat(0, turned + now[6], 0));
      hipsP = V(Math.cos(gait.legYaw) * sway, hipY[0] - hipY[1] * f * (1 - 0.75 * m) + gait.low * 0.85 + 0.0015 * breathe + bob - dip - squat - gait.give - KNEEL * Math.max(sunk(), 0.68 * dive), -0.005 - 0.5 * squat - 0.45 * Math.max(0, dip) - Math.sin(gait.legYaw) * sway);
    }
    if (sat || gait.seat) { const s = gait.seat; if (s) Object.assign(perch, { hip: s.hip ?? 0.5, back: s.back ?? 0 }); hipsP.y = lerp(hipsP.y - (s?.dip ?? 0), perch.hip, sat); hipsP.z = lerp(hipsP.z, -perch.back, sat); }
    if (butt) hipsP.add(V(0, -0.12 * now[7], 0.55 * now[7]).applyQuaternion(quat(0, turned, 0))); // his weight goes into it
    const spineP = V(0, waist, 0).applyQuaternion(hipsQ).add(hipsP);
    const chestP = V(0, DIM.chestUp + 0.002 * breathe + 0.008 * jolt, 0).applyQuaternion(hipsQ.clone().slerp(chestQ, N ? 0.38 : 0.5)).add(hipsP);
    set('hips', hipsP, hipsQ);
    set('spine', spineP, hipsQ.clone().slerp(chestQ, N ? 0.42 : 0.55));
    set('chest', chestP, chestQ);
    const look = (1 - a) * (1 - m) * Math.sin(t * 0.37) * Math.sin(t * 0.23) * 0.28;
    // The neck gives with each stride, so the head rides steadier than the chest
    set('head', V(0, DIM.headUp, -0.004).applyQuaternion(chestQ).add(chestP).add(V(0, -0.36 * bounce - 0.008 * jolt, 0)), quat(0.05 * f + 0.1 * a - 0.02 * settle + 0.2 * low + 0.3 * dive - 0.65 * look2 + 0.12 * hitZ.x + 0.9 * (gait.seat?.hang ?? 0), look + twist - 0.3 * low + gait.omega * 0.07 * (1 - a), -0.07 * a, 'YXZ'));
    if (N) {
      // His head leads a turn, and goes down to the sights when he aims
      const nod = idle.pitch.x * idle.free - 0.25 * Math.min(0.3, bow) * (1 - a);
      set('head', V(-0.022 * a, DIM.headUp - 0.012 * a - 0.042 * tac * (1 - a), 0.004 + 0.02 * a + 0.02 * Math.sin(bow)).applyQuaternion(chestQ).add(chestP).add(V(0, -0.36 * bounce - 0.006 * jolt, 0)), quat(0.03 * f + 0.07 * a - 0.02 * settle + 0.2 * low + 0.3 * dive - 0.65 * look2 + 0.12 * hitZ.x - nod + 0.9 * (gait.seat?.hang ?? 0), idle.yaw.x * idle.free * (1 - (gait.seat?.hang ?? 0)) + twist - 0.3 * low + clamp(gait.omega * 0.2, -0.45, 0.45) * (1 - a) + 0.12 * turnBy, -0.15 * a - 0.25 * gait.tilt.x + 0.2 * tipBy, 'YXZ'));
    }
    if (view) lookOut(dt, t, stride);
    leg(L, hipsP, hipsQ, gait.feet.L); leg(R, hipsP, hipsQ, gait.feet.R, 0.95 * (N ? smooth(0.35, 1, idle.low.x) : smooth(0.35, 1, duck) * (1 - m)));
    gait.short = gait.airborne ? 0 : Math.max(...['L', 'R'].map((s) => (gait.feet[s].swinging ? 0 : debug.short[s])));

    // Weapons: on their mounts, except the one being held, drawn or put away
    for (const [id, w] of Object.entries(arsenal)) {
      if (id !== active && !kit.includes(id)) { w.object.visible = false; continue; }
      const [bone, sp, sq] = mount(id);
      w.pos.copy(sp).applyQuaternion(bones[bone].quaternion).add(bones[bone].position);
      w.rot.copy(bones[bone].quaternion).multiply(sq);
      if (id === active) {
        if (ground) {
          // It lies where it lay until his hand is nearly there, and comes up the last of the way to meet it
          const lift = smooth(0.15, GRAB, drawn), inv = root.quaternion.clone().invert(); w.pos.copy(ground.p).sub(root.position).applyQuaternion(inv).divideScalar(size); w.rot.copy(inv).multiply(ground.q);
          w.pos.lerp(V(-0.16, -0.3, 0.42).applyQuaternion(chestQ).add(chestP), lift); w.rot.slerp(chestQ.clone().multiply(quat(0.1, 0.55, -0.5)), 0.7 * lift);
        }
        const [rp, ry, rx] = own(hold, id).ready, [ap, ay, ax] = own(hold, id).aim;
        const p = rp.clone(), q = quat(-rx, ry, 0);
        if (N) {
          // Across the body for a run. It goes with the chest: round with each stride, forward and down as he bends, and it lags a little behind the bounce
          const [cp, cy, cx] = own(hold, id).run, c = gait.run * m, sway2 = quat(0.03 * jolt * (1 - a), turnBy * 0.9, tipBy), up = V(0, DIM.shoulder[1], 0);
          p.lerp(cp, c).lerp(ap, a); q.slerp(quat(-cx, cy, 0), c).slerp(quat(-ax, ay, 0), a); if (tight.by) { const [np, ny, nx] = own(hold, id).near; p.lerp(np, tight.by); q.slerp(quat(-lerp(nx, 1.2, tight.up), lerp(ny, 0.55, tight.up), 0), tight.by); p.y -= 0.05 * tight.up * tight.by; }
          p.sub(up).applyQuaternion(sway2).add(up); q.premultiply(sway2);
          p.y += 0.004 * idle.heave - bob * 0.25 + gait.arms * 0.03 - DIM.shoulder[1] * (1 - Math.cos(bow)); p.z += DIM.shoulder[1] * (Math.sin(bow) + 0.8 * gait.tilt.z); p.x += DIM.shoulder[1] * 0.8 * gait.tilt.x; p.add(chestP);
        } else {
          p.lerp(ap, a).add(chestP); p.y += breathe * 0.002 - bob * 0.35 + gait.arms * 0.03; p.x += stride * 0.014; p.z += DIM.shoulder[1] * Math.sin(hunch); // keep pace with the shoulders as they come forward
          q.slerp(quat(-ax, ay, 0), a);
        }
        if (w.dip) { p.add(V(0.05, -0.17, 0.02).multiplyScalar(w.dip)); q.multiply(quat(0.34 * w.dip, 0.1 * w.dip, 0)); } // down off his shoulder for the next one
        if (alone) { p.add(V(-0.03, -0.03, -0.03).multiplyScalar(alone)); q.multiply(quat(0.2 * alone, -0.16 * alone, 0)); } // in one hand, the barrel sinks a little
        const kw = first || drawn <= GRAB ? 1 : k;
        w.heldPos = (w.heldPos ?? V()).lerp(p, kw); w.heldRot = (w.heldRot ?? q.clone()).slerp(q, kw);
        // Raised or lowered onto the target about the shoulders, and thrown back and up by the last shot
        const { back, up } = RECOIL[id], swing = quat(-look2 - up * kick.x, turned, 0), pivot = V(0, DIM.shoulder[1], 0).add(chestP);
        const heldRot = swing.clone().multiply(w.heldRot), heldPos = w.heldPos.clone().sub(pivot).applyQuaternion(swing).add(pivot).addScaledVector(V(0, 0, 1).applyQuaternion(heldRot), -back * kick.x);
        if (view) {
          // Held where he sees it: at the hip, up to his eye, or turned aside when running or up against something
          const up1 = a * (1 - Math.max(view.block, clamp(haul * 1.6))), { hip, near } = own(SEEN, id), s = view.steady * up1, down = 1 - up1, gaze = quat(-tilt, turned, 0), m2 = gait.move * (1 - 0.8 * view.steady);
          const at = V(...hip).lerp(V(0, -w.tall - 0.035, near), s).add(V(0.03 * down + stride * 0.011 * m2 - 0.012 * eye.sway * (1 - s), -0.07 * down - Math.abs(stride) * 0.009 * m2 + 0.0025 * breathe - 0.01 * eye.dip * (1 - s) + 0.022 * gait.arms, 0.05 * Math.max(0, -tilt) - 0.07 * view.block - back * 1.2 * kick.x));
          at.x -= 0.035 * alone; at.y -= 0.045 * alone; at.z -= 0.05 * alone;
          if (w.dip) at.add(V(-0.02, -0.2, 0.02).multiplyScalar(w.dip));
          heldPos.copy(at.applyQuaternion(gaze)).add(eye.at);
          heldRot.copy(gaze).multiply(quat(-up * kick.x * (1 - 0.5 * s) - eye.lob + 0.3 * down - 0.05 * eye.dip * (1 - s), 0.75 * down + 0.06 * eye.sway * (1 - s), 0.03 * stride * m2 - 0.25 * down)).multiply(quat(0.13 * alone, -0.2 * alone, -0.12 * alone));
          if (w.dip) heldRot.multiply(quat(0.42 * w.dip, 0.14 * w.dip, 0));
        }
        if (butt) {
          // Across his body and driven out, as far as whatever is in the way lets it
          const [up2, ahead] = EYES[body], from = view ? eye.at : V(0, up2, ahead).applyQuaternion(quat(0, turned, 0)).add(bones.head.position), gaze = quat(-look2, turned, 0), rad = Math.PI / 180;
          // Hard up against a wall there is no room to bring it round: a short shove is all he can do
          const free = act.room() / size - from.clone().sub(chestP).applyQuaternion(quat(0, -turned, 0)).z - 0.045, much = butt * smooth(0.06, 0.32, free), jab = (butt - much) * now[7];
          heldPos.lerp(V(now[1], now[2] - (view ? 0 : 0.1), Math.min(now[3], Math.max(0.2, free))).applyQuaternion(gaze).add(from), much); heldRot.slerp(gaze.multiply(quat(-now[5] * rad, now[4] * rad, now[8] * rad)), much);
          heldPos.add(V(0.1 * jab, 0.42 * jab, 0.15 * jab).applyQuaternion(quat(0, turned, 0))); heldRot.multiply(quat(-0.6 * jab, 1.2 * jab, 0));
        }
        const e = smooth(GRAB, 1, drawn), n = 1 - e, near = (v) => v.clone().applyQuaternion(chestQ);
        const from = w.pos.clone(), one = near(plan.via[0]).add(plan.back ? chestP : from), two = near(plan.via[1]).add(chestP);
        w.pos.multiplyScalar(n * n * n).addScaledVector(one, 3 * n * n * e).addScaledVector(two, 3 * n * e * e).addScaledVector(heldPos, e * e * e);
        if (plan.swing) {
          // Mount -> barrel out to the side -> pointing ahead, as one smooth sweep
          const mid = chestQ.clone().multiply(plan.swing);
          w.rot.slerp(mid, Math.min(1, e * 2)).slerp(mid.clone().slerp(heldRot, Math.max(0, e * 2 - 1)), smooth(0.25, 0.75, e));
        } else w.rot.slerp(heldRot, smooth(0.3, 1, e));
        // Draw the weapon in when the torso turns a hand out of reach of it
        const both = smooth(0.8, 1, drawn) * (1 - alone);
        if (e > 0) for (let i = 0; i < 5; i++) for (const side of [L, R]) {
          const sh = V(side * DIM.shoulder[0], DIM.shoulder[1], DIM.shoulder[2]).applyQuaternion(chestQ).add(chestP), draws = side === plan.hand;
          const d = sh.sub(handOn(w, side, plan, drawn).wrist), far = d.length() - (DIM.upperArm + DIM.forearm) * 0.965; // never quite locked straight
          if (far > 0) w.pos.addScaledVector(d.normalize(), Math.min(far, 0.2) * (draws ? smooth(0, 0.15, e) : both));
        }
      }
      w.object.position.copy(w.pos); w.object.quaternion.copy(w.rot);
      w.object.visible = !light || id === active || id === state.weapon || short(id);
    }

    // Arms: hanging at rest, otherwise reaching for the weapon sockets
    for (const side of [L, R]) {
      const hq = chestQ.clone().multiply(quat(-0.12, 0, side * 0.1));
      const hang = V(side * hangAt[0], hangAt[1], hangAt[2]).applyQuaternion(chestQ).add(chestP);
      // Free arms swing from the shoulder against the legs; elbows bend loosely when running, closing in front and opening behind
      if (am > 0.001) {
        const run = gait.run, swing = -side * stride, th = swing * lerp(0.42, 0.6, run) - lerp(0.04, 0.2, run) + gait.arms + 0.8 * hunch;
        const flex = lerp(0.16 + 0.2 * Math.max(0, swing), 0.86 - 0.24 * side * late - 0.1 * settle, run) + 0.6 * gait.hop * (1 - run), fore = th + flex, out = side * (lerp(0.16, 0.42, run) + 0.25 * gait.air); // elbows ride clear of the armor at a run
        const along = (ang, len, x) => V(x, -Math.cos(ang), Math.sin(ang)).setLength(len);
        const free = V(side * DIM.shoulder[0], DIM.shoulder[1] + 0.012 * settle, DIM.shoulder[2]).add(along(th, DIM.upperArm * 0.985, out))
          .add(along(fore, DIM.forearm * 0.985, side * lerp(0.08, -0.04, run))).applyQuaternion(chestQ).add(chestP);
        hang.lerp(free, am); hq.slerp(chestQ.clone().multiply(quat(-fore, 0, side * 0.1)), am);
      }
      let on = 0, bend = null, bendBy = 0; if (side === L) cradled = balled = false;
      if (active) {
        const w = arsenal[active], draws = side === plan.hand;
        on = draws ? grab : smooth(0.62, 0.97, drawn);
        if (side === L) cradled = !!CRADLE && CRADLED.has(like(active)) && on > 0 && (!draws || drawn > 0.88); // changes over while the hand is still down at his side
        const { gq, wrist } = handOn(w, side, plan, drawn);
        hang.lerp(wrist, on); hq.slerp(gq, on);
        // To the bolt and back, round the outside of the gun
        if (side === R && w.work > 0) { const k = w.work * smooth(0.9, 1, drawn) * (1 - now.by), { bar, palm } = w.sockets.bolt, b = handAt(w, R, w.knob, bar, palm); hang.lerp(b.wrist, k).add(V(-0.04 * Math.sin(Math.PI * k), 0, 0).applyQuaternion(w.rot)); hq.slerp(b.gq, k); }
        if (draws) {
          const arc = Math.sin(Math.PI * on) * (drawn < GRAB ? 1 : 0); // swing out round the armor, not through it
          hang.add(V(side * 0.15, plan.back ? 0.06 : 0, 0).multiplyScalar(arc).applyQuaternion(chestQ));
          bend = plan.back ? V(side * 0.75, 0.75, 0.1) : V(side * 0.45, 0, -1); bendBy = smooth(0.05, 0.3, drawn) * (1 - smooth(0.5, 1, drawn));
          if (plan.back && drawn > GRAB) bend.addScaledVector(V(side * 1.5, 0, 2.5), 1 - bendBy); // elbow comes down round the outside
        }
      }
      // Hands on the edge while he climbs: the left always, the right as well when it is a long way up and empty
      if (haul && (side === L || !active)) {
        const c = gait.climb, sideways = V(Math.cos(c.way), 0, -Math.sin(c.way)).multiplyScalar(side * 0.2), grip = c.edge.clone().add(sideways).add(V(0, 0.045, 0)).sub(root.position).divideScalar(size), inv = root.quaternion.clone().invert(), k = smooth(0, 1, haul);
        const flat = new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), V(Math.sin(c.way), -0.25, Math.cos(c.way)).normalize().applyQuaternion(inv)); // fingers forward over the top
        hang.lerp(grip.applyQuaternion(inv).add(V(0, 0.03, -0.09).applyQuaternion(quat(0, wrap(c.way - gait.heading), 0))), k); hq.slerp(flat, k); bend = V(side * 0.8, 0.1, -0.6); bendBy = k;
      }
      const job = !busy ? null : side === task.side ? task : task.and?.side === side ? task.and : null; if (job) {
        const inv = root.quaternion.clone().invert(), { gq, wrist } = handAt({ pos: job.p.clone().sub(root.position).applyQuaternion(inv).divideScalar(size), rot: inv.multiply(job.q) }, side, V(), job.bar, job.palm), sh = V(side * DIM.shoulder[0], DIM.shoulder[1], DIM.shoulder[2]).applyQuaternion(chestQ).add(chestP);
        const k = busy * (1 - smooth(1, 1.25, wrist.distanceTo(sh) / (DIM.upperArm + DIM.forearm))) * (1 - now.by); hang.lerp(wrist, k); hq.slerp(gq, k); on = Math.max(on, k); // he lets go of what he can't reach
      }
      if (butt) { bend = V(...act.move.elbows[side === L ? 0 : 1]); bendBy = butt; }
      if (side === L && alone) {
        const by = alone, [up, ahead] = EYES[body], up1 = tilt * (view ? 1 : a) * (act.move.from ? 0.5 : 1), gaze = quat(-up1, turned, 0), from = view ? eye.at : V(0, up, ahead).applyQuaternion(quat(0, turned, 0)).add(bones.head.position), rad = Math.PI / 180;
        hang.lerp(V(now[1], now[2], now[3]).applyQuaternion(gaze).add(from), by); hq.slerp(gaze.multiply(quat(-now[4] * rad, 0, 0)).multiply(quat(0, -now[5] * rad, 0)), by);
        bend = V(...act.move.elbow); bendBy = by; on = Math.max(on, by); if (by > 0.08) { cradled = false; balled = !act.move.from; }
        // As the arm goes out, the fist lines up with it
        const straight = act.move.from ? 0 : by * smooth(0.3, 0.52, now[3]); if (straight) { const p = V(0, -1, 0).applyQuaternion(hq), d = hang.clone().sub(V(...DIM.shoulder).applyQuaternion(chestQ).add(chestP)).normalize(); hq.premultiply(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(p, d), straight)); }
      }
      arm(side, chestP, chestQ, hang, hq, am * (1 - on), bend, bendBy, on);
    }
    for (const n of HIDDEN) { stand[n].position.copy(bones[n].position); stand[n].quaternion.copy(bones[n].quaternion); }
    drive();
    for (const kind in things) {
      const o = things[kind]; o.visible = act?.kind === kind && act.t > act.move.from && (!act.gone || (!!act.move.keep && act.t < act.move.keep)); if (!o.visible) continue;
      const { position, quaternion } = bones.handL, [at, turn] = HELD[kind]; o.position.set(...at).applyQuaternion(quaternion).add(position); o.quaternion.copy(quaternion).multiply(quat(...turn));
    }
    if (act && !act.gone && act.t >= act.move.at) { const met = act.done?.(toWorld(V(0, -0.1, 0).applyQuaternion(bones.handL.quaternion).add(bones.handL.position)), act.t >= act.move.at + (act.move.till ?? 0)); if (met !== null) { act.gone = true; act.stop = met ? 0.09 : 0; } }
    first = false;
  }

  /** Where his eyes are. They ride the stride more gently than the head does, so the picture stays easy to read. */
  function lookOut(dt, t, stride) {
    const [up, ahead] = EYES[body], p = bones.head.position, y = root.position.y + p.y + up;
    if (eye.fresh) { Object.assign(eye, { y, v: 0, rest: p.y, fresh: false, yaw: view.yaw, pitch: view.pitch, sway: 0, dip: 0, lob: 0 }); }
    eye.rest += (p.y - eye.rest) * (1 - Math.exp(-dt * 3)); const to = y - 0.55 * (p.y - eye.rest) * (gait.airborne ? 0 : 1);
    // Smooths out the bumps underfoot without falling behind on a slope
    const k = 1 - Math.exp(-dt * 20), guess = eye.y + eye.v * dt, off1 = to - guess; eye.y = guess + k * off1; if (dt > 0) eye.v += ((k * k) / (2 - k)) * off1 / dt;
    if (Math.abs(to - eye.y) > 0.3) { eye.y = to; eye.v = 0; }
    eye.at.set(p.x * 0.6, 0, p.z * 0.6).add(V(0, 0, ahead + 0.17 * Math.max(0, -Math.sin(view.pitch))).applyQuaternion(quat(0, twist, 0))).setY(eye.y - root.position.y);
    // The weapon trails a little behind a turn of the head
    if (dt > 0) { const q = 1 - Math.exp(-dt * 9), wy = clamp(wrap(view.yaw - eye.yaw) / dt / 2.5, -1, 1), wp = clamp((view.pitch - eye.pitch) / dt / 2, -1, 1); eye.sway += (wy - eye.sway) * q; eye.dip += (wp - eye.dip) * q; eye.lob += ((view.lob ?? 0) - eye.lob) * q; }
    eye.yaw = view.yaw; eye.pitch = view.pitch; look(view.pitch < DOWN - (act ? 0.3 : 0)); // leaning into a blow, his chest would come between his eyes and his gun
  }

  // ── Going down ──────────────────────────────────────────────────────────
  let fallen = null; // the pose he fell from, and which way each limb was facing
  function fall(push) {
    if (doll) return;
    const at = (n) => bones[n].position, tip = (n, p) => toWorld(p.clone().applyQuaternion(bones[n].quaternion).add(at(n)));
    const joints = { chest: toWorld(at('chest')), head: tip('head', V(0, 0.16, 0)) };
    for (const s of 'LR') Object.assign(joints, {
      [`hip${s}`]: toWorld(at('thigh' + s)), [`knee${s}`]: toWorld(at('shin' + s)), [`ankle${s}`]: toWorld(at('foot' + s)), [`toe${s}`]: tip('foot' + s, V(0, -0.02, 0.15)),
      [`shoulder${s}`]: toWorld(at('upperArm' + s)), [`elbow${s}`]: toWorld(at('forearm' + s)), [`wrist${s}`]: toWorld(at('hand' + s)),
    });
    const w = active && drawn > GRAB ? arsenal[active] : null;
    if (w) { joints.grip = toWorld(w.pos); joints.muzzle = toWorld(w.sockets.muzzle.clone().applyQuaternion(w.rot).add(w.pos)); }
    fallen = { w, wr: w && w.rot.clone(), wp: w && w.pos.clone(), front: {}, from: Object.fromEntries(BONES.map((n) => [n, { p: at(n).clone(), q: bones[n].quaternion.clone() }])) };
    for (const s of 'LR') { fallen.front['leg' + s] = V(0, 0, 1).applyQuaternion(bones['thigh' + s].quaternion); fallen.front['arm' + s] = V(0, 0, 1).applyQuaternion(bones['upperArm' + s].quaternion); }
    doll = createRagdoll(joints, { velocity: V(gait.vel.x, gait.airborne ? -1 : 0, gait.vel.y), push, scale: (DIM.thigh / 0.46) * size, faces });
    mark = null; gait.watch = null; act = ground = null; for (const o of Object.values(things)) o.visible = false; if (later) state.weapon = later; later = null;
  }
  function lie(dt) {
    doll.step(dt);
    const inv = root.quaternion.clone().invert(), P = Object.fromEntries(Object.entries(doll.P).map(([n, j]) => [n, j.p.clone().sub(root.position).applyQuaternion(inv).divideScalar(size)]));
    const e = smooth(0, 0.22, doll.time), mid = (a, b) => a.clone().add(b).multiplyScalar(0.5);
    const put = (n, p, q) => set(n, fallen.from[n].p.clone().lerp(p, e), fallen.from[n].q.clone().slerp(q, e));
    const frame = (x, y) => { const X = x.clone().normalize(), Z = V().crossVectors(X, y).normalize(); return axes(X, Z); };
    const hips = mid(P.hipL, P.hipR), hipsQ = frame(P.hipL.clone().sub(P.hipR), P.chest.clone().sub(hips)), chestQ = frame(P.shoulderL.clone().sub(P.shoulderR), mid(P.shoulderL, P.shoulderR).sub(P.chest));
    const hipsP = hips.sub(V(0, DIM.hip[1], DIM.hip[2]).applyQuaternion(hipsQ));
    put('hips', hipsP, hipsQ); put('chest', P.chest, chestQ);
    put('spine', V(0, waist, 0).applyQuaternion(hipsQ).add(hipsP), hipsQ.clone().slerp(chestQ, 0.55));
    const neck = V(0, DIM.headUp, 0).applyQuaternion(chestQ).add(P.chest), up = P.head.clone().sub(neck);
    put('head', neck, frame(V(1, 0, 0).applyQuaternion(chestQ), up));
    for (const [side, s] of [[L, 'L'], [R, 'R']]) {
      // A limb keeps facing the way it was until it bends enough to say otherwise
      const facing = (key, a, b, c, sign) => { const d = b.clone().sub(mid(a, c)), n = d.length(), f = fallen.front[key]; if (n > 0.01) f.lerp(d.multiplyScalar(sign / n), smooth(0.02, 0.1, n) * Math.min(1, dt * 12)).normalize(); return f; };
      // Where a limb has come off, both sides of the joint are there. A single bone left on its own keeps the turn it had
      const cut = (n) => P[n + s + '2'] ?? P[n + s], from = (a, b) => b.clone().sub(a).normalize(), lone = (key, dir) => { const q = basis(dir, (fallen.front[key + s] ??= fallen.front['arm' + s].clone())); fallen.front[key + s] = V(0, 0, 1).applyQuaternion(q); return q; }, { cuts } = doll;
      const hip = cut('hip'), knee = cut('knee'), shoulder = cut('shoulder'), elbow = cut('elbow'), noKnee = cuts['leg' + s] === 'low', noElbow = cuts['arm' + s] === 'low';
      const leg = noKnee ? null : facing('leg' + s, hip, P['knee' + s], P['ankle' + s], 1), arm = noElbow ? null : facing('arm' + s, shoulder, P['elbow' + s], P['wrist' + s], -1);
      put('thigh' + s, hip, leg ? basis(from(hip, P['knee' + s]), leg) : lone('leg', from(hip, P['knee' + s])));
      put('shin' + s, knee, basis(from(knee, P['ankle' + s]), leg ?? P['toe' + s].clone().sub(P['ankle' + s])));
      const z = P['toe' + s].clone().sub(P['ankle' + s]).normalize();
      put('foot' + s, P['ankle' + s], axes(V().crossVectors(knee.clone().sub(P['ankle' + s]), z).normalize(), z).multiply(quat(-0.13, 0, 0)));
      const uq = arm ? basis(from(shoulder, P['elbow' + s]), arm) : lone('arm', from(shoulder, P['elbow' + s])), fq = arm ? basis(from(elbow, P['wrist' + s]), arm) : lone('fore', from(elbow, P['wrist' + s]));
      put('upperArm' + s, shoulder, uq); put('forearm' + s, elbow, fq); put('hand' + s, P['wrist' + s], fq.clone().multiply(quat(0, 0, side * -0.1)));
      put('pauldron' + s, P['shoulder' + s], chestQ.clone().multiply(quat(0, 0, side * 0.14)).slerp(uq, cuts['arm' + s] === 'high' ? 0 : 0.42));
    }
    for (const [id, w] of Object.entries(arsenal)) {
      if (w === fallen.w) { // dropped: it settles on its side
        const z = P.muzzle.clone().sub(P.grip).normalize(), side = V(0, 1, 0).addScaledVector(z, -z.y).normalize(), flat = axes(side, z), n = smooth(0, 0.7, doll.time);
        w.rot.copy(fallen.wr).slerp(flat, n); w.pos.copy(P.grip).lerp(fallen.wp, 1 - e);
        w.pos.sub(V(0, 0.05, 0).applyQuaternion(w.rot).multiplyScalar(n)); // lies on its middle, not on the grip
      } else if (kit.includes(id)) { const [bone, sp, sq] = mount(id); w.pos.copy(sp).applyQuaternion(bones[bone].quaternion).add(bones[bone].position); w.rot.copy(bones[bone].quaternion).multiply(sq); }
      w.object.position.copy(w.pos); w.object.quaternion.copy(w.rot);
    }
    for (const n of HIDDEN) { stand[n].position.copy(bones[n].position); stand[n].quaternion.copy(bones[n].quaternion); }
    drive();
  }
  update(0, 0);

  // ── Shooting and being shot ─────────────────────────────────────────────
  const thick = ((wide ?? DIM.shoulder[0]) / 0.262) * size, near = V(), rel = V();
  const BODY = [['head', V(0, 0.06, 0), 'head', V(0, 0.2, 0.01), 0.125, 'head'], ['hips', V(), 'chest', V(0, 0.24, 0), 0.2, 'body'],
    ...['L', 'R'].flatMap((s) => [['thigh' + s, V(), 'shin' + s, V(), 0.1, 'limb'], ['shin' + s, V(), 'foot' + s, V(), 0.08, 'limb'], ['upperArm' + s, V(), 'forearm' + s, V(), 0.08, 'limb'], ['forearm' + s, V(), 'hand' + s, V(), 0.06, 'limb']])];
  /** Where a ray (unit direction) first meets the body: { t, part, deep }, or null. deep: the worst it goes through on its way, if it isn't stopped by an arm. */
  function hit(from, dir, far, extra = 0) {
    rel.copy(root.position).sub(from).setY(rel.y + 1); const along = clamp(rel.dot(dir), 0, far);
    if (rel.addScaledVector(dir, -along).length() > 1.6) return null;
    let best = null, deep = 'limb';
    for (const [a, ap, b, bp, r, part] of BODY) {
      const p = toWorld(ap.clone().applyQuaternion(bones[a].quaternion).add(bones[a].position)), q = toWorld(bp.clone().applyQuaternion(bones[b].quaternion).add(bones[b].position));
      const u = q.sub(p), w = from.clone().sub(p), uu = u.dot(u), ud = u.dot(dir), uw = u.dot(w), dw = dir.dot(w), den = uu - ud * ud;
      const s = clamp(den > 1e-6 ? (uw - ud * dw) / den : 0), t = s * ud - dw, R2 = r * thick + extra;
      const d = near.copy(w).addScaledVector(dir, t).addScaledVector(u, -s).length();
      if (t > 0 && t < far && d < R2) { const at = t - Math.sqrt(R2 * R2 - d * d); if (part === 'head' || (part === 'body' && deep === 'limb')) deep = part; if (!best || at < best.t) best = { t: Math.max(0, at), part }; }
    }
    if (best) best.deep = deep; return best;
  }

  return {
    object: root, update, debug, gait,
    set(key, v) {
      if (key === 'weapon') { if (v !== 'none' && !kit.includes(v)) trade(state.weapon, v); if (ground) return void (later = v); }
      state[key] = v;
      if (mats[key]?.color) mats[key].color.set(v); if (key === 'armor') mats.guard.color.set(v);
      if (key === 'wear') c.uWear.value = v;
      if (key === 'dirt') c.uDirt.value = v;
      if (key === 'mud') c.uMud.value = v;
      if (key === 'camo') setCamo(v);
    },
    /** To see through his eyes (see `view` above). null goes back to looking at him. Set it before update(). */
    set view(v) {
      if (!v === !view) return void (view = v);
      view = v; eye.fresh = true; look(true); for (const n of HIDDEN) bones[n].scale.setScalar(v ? 1e-5 : 1); if (!v) { gait.watch = mark ? gait.watch : null; gait.close = false; }
    },
    get view() { return view; },
    /** Where the eyes are, in the world, and how far the last shot has thrown the head back. */
    eyes: () => toWorld(eye.at), get jarred() { return kick.x * (RECOIL[active]?.rock ?? 0); },
    /** An explosion at p, k as strong as a grenade, moves him even when he is already down. */
    shove(p, k) { doll?.shove(p, 3.6 * k, 3.2 * k); },
    get doll() { return doll; },
    /** How burnt he is, 0 to 1. */
    get char() { return c.uChar.value; }, set char(v) { c.uChar.value = v; },
    /** A blast at p takes up to n arms or legs off him once he is down, the nearest first: his suit parts at the joints. He never loses more than three, nor his head. */
    sever(p, n, hard = 1) {
      if (!doll) return; const near = (k) => doll.P[(k[0] === 'a' ? 'elbow' : 'knee') + k[3]].p.distanceTo(p) + Math.random() * 0.35, whole = ['armL', 'armR', 'legL', 'legR'].filter((k) => !doll.cuts[k]).map((k) => [near(k), k]).sort((a, b) => a[0] - b[0]);
      for (const [, k] of whole.slice(0, Math.max(0, Math.min(n, whole.length - 1)))) doll.cut(k, Math.random() < 0.55, p, hard); around.radius = 9;
    },
    snap() { c.uChar.value = 0; around.radius = 2.6; first = eye.fresh = true; busy = sat = 0; tight.on = false; tight.by = tight.up = 0; doll = mark = act = ground = later = task = null; tilt = twist = 0; since = 9; for (const s of [kick, hitX, hitZ]) s.x = s.v = 0; },
    hit, fall,
    get down() { return doll ? doll.time : 0; },
    get weapon() { return active; },
    /** How far out the weapon is, 0 on its mount to 1 in both hands. */
    get drawn() { return drawn; },
    body,
    get armed() { return state.weapon !== 'none'; },
    /** Whether he has nothing left to put in a gun whose rounds show. */
    bare(id, none) { if (arsenal[id]) arsenal[id].bare = none; },
    /** Puts a hand on something: { side: -1 (right) or 1, p, q, bar, palm }, where it is and how it is turned in the world, and the hold on it as for a gun's sockets; and: the same again for the other hand. null: lets go. */
    work(t) { if (t) task = Object.assign(t, { on: true }); else if (task) task.on = false; },
    /** What he carries, in order. outfit(guns): back to what he set out with, or to these. */
    get kit() { return kit; }, outfit(guns) { outfit(guns); if (state.weapon !== 'none' && !kit.includes(state.weapon)) state.weapon = kit[1]; return state.weapon; },
    /** The one he is to have in hand, whether or not he has it yet. */
    get wanted() { return later ?? state.weapon; },
    /** How far down he has gone to pick something up, 0 to 1. */
    get stooped() { return dive; },
    /** How far the gun is up to his eye, 0 to 1. */
    get raised() { return blend.aim * (1 - now.by) * (view ? 1 - clamp(view.block * 1.6) : 1); },
    /** One who carries only his own gun gets the makings of another, so that he can pick it up; and is rid of it again. */
    learn(id) { if (!arsenal[id]) { equip(WEAPONS.find((w) => w.id === id)); arsenal[id].object.visible = false; } },
    forget() { for (const id of Object.keys(arsenal)) if (carry && !carry.includes(id)) { root.remove(arsenal[id].object); delete arsenal[id]; if (active === id) active = null; if (state.weapon === id) state.weapon = 'none'; ground = later = null; } outfit(kit); },
    /** Picks up a gun lying at p, turned as q, in the world, and lets go of the one in his hand. Returns that: { id, object, p, q }. */
    take(id, p, q) {
      const old = active, w = arsenal[old], left = { id: old, object: w.object.clone(), p: toWorld(w.pos), q: root.quaternion.clone().multiply(w.rot) }; left.object.visible = true;
      active = null; trade(old, id); ground = { id, p: p.clone(), q: q.clone() }; state.weapon = active = id; drawn = 0; later = null; since = 9; arsenal[id].cycle(9); arsenal[id].heldPos = arsenal[id].heldRot = undefined; return left;
    },
    /** The gun that fell from his hand as he went down, until it is taken: { id, p, q } in the world. strip(): somebody has. */
    get shed() { const w = doll && fallen.w; return w && w.object.visible ? { id: w.id, p: toWorld(w.pos), q: root.quaternion.clone().multiply(w.rot) } : null; },
    strip() { fallen.w.object.visible = false; },
    /** The middle of the chest, in the world. */
    core: () => toWorld(V(0, 0.16, 0).applyQuaternion(bones.chest.quaternion).add(bones.chest.position)),
    /** Raises the weapon at a point, turning to face it; lob adds elevation. aimAt(null) lowers it again. With ahead: true he just points where he is facing. */
    aimAt(p, { lob = 0, ahead = false } = {}) {
      if (doll) return;
      if (!p) { if (mark) { mark = null; gait.watch = null; } return; }
      if (ahead) gait.watch = null;
      mark = { x: p.x, y: p.y, z: p.z, lob, ahead, tilt: mark?.tilt ?? 0 };
    },
    /**
     * Starts something: 'check' (slams the side of his gun into what is in front of him; with no gun out, 'punch') 'throw' (a grenade), 'stick' (C4, tossed a few steps), 'lay' (a mine, put down before his feet) or 'click' (the box that sets C4 off). done(p): called as it lands or leaves, with where his left hand is in the world;
     * and whether this is its last chance; it says whether it met anything, or null to be asked again a moment later. room(): how much there is in front of the middle of his chest, m. Says what he is doing, or false if he couldn't.
     */
    act(kind, done, room = () => Infinity) {
      if (doll || act || gait.climb || this.changing) return false; if (kind === 'check' && !(active && drawn === 1)) kind = 'punch';
      const move = MOVES[kind]; act = { kind, move, keys: own(move, active) ?? move.keys, t: 0, done, room, gone: false, stop: 0 }; return kind;
    },
    /** What he is in the middle of: as act() has it, or null. */
    get acting() { return act?.kind ?? null; },
    /** There is something right in front of him, and no room to raise his gun. */
    get cramped() { return tight.on; },
    /** He is putting one weapon away for another. */
    get changing() { return !!active && (drawn < 1 || active !== state.weapon); },
    /** On target, weapon up, action closed. */
    ready: () => !gait.climb && !act && (view && !doll ? drawn === 1 && active === state.weapon && blend.aim > 0.85 && view.block < 0.6 : !doll && !!mark && drawn === 1 && active === state.weapon && blend.aim > 0.9 && (mark.ahead || Math.abs(wrap(off() - twist)) < 0.12)),
    /** Lets one go: starts the recoil and the action, and says where the muzzle is and points, in the world. */
    fire() {
      const w = arsenal[active], pos = toWorld(w.sockets.muzzle.clone().applyQuaternion(w.rot).add(w.pos)), dir = barrel.set(0, 0, 1).applyQuaternion(w.rot).applyQuaternion(root.quaternion).clone();
      kick.v += 17 * 1.75; since = 0;
      return { pos, dir };
    },
    /** Where the end of the barrel is, in the world. */
    muzzle(out) { const w = arsenal[active]; return out.copy(w.sockets.muzzle).applyQuaternion(w.rot).add(w.pos).multiplyScalar(size).applyQuaternion(root.quaternion).add(root.position); },
    /** Where the front of his scope is and which way it looks, in the world, or null when he hasn't a scope in his hands. */
    scope() { const w = arsenal[active]; return w?.sockets.glass && drawn === 1 && !doll ? { pos: toWorld(V(0, w.sockets.eye, w.sockets.glass).applyQuaternion(w.rot).add(w.pos)), dir: V(0, 0, 1).applyQuaternion(w.rot).applyQuaternion(root.quaternion) } : null; },
    /** Rocks him with a hit travelling along dir. */
    jolt(dir, force) { const d = dir.clone().applyQuaternion(root.quaternion.clone().invert()); hitX.v += d.x * 17 * force; hitZ.v += d.z * 17 * force; },
    detail,
  };
}

/** tuned: per parameter, a new default or an object of changes. extra: parameters only this one has. */
const character = (id, name, blurb, length, view, tuned = {}, extra = []) => ({
  id, name, category: 'Characters', blurb, length, view,
  params: [...PARAMS.map((p) => (p.key in tuned ? { ...p, ...(typeof tuned[p.key] === 'object' ? tuned[p.key] : { default: tuned[p.key] }) } : p)), ...extra],
  create: (values, ctx) => create(id, values, ctx),
});
// view: camera heights for the full-body and detail shots, and the size of the detail shot
export const CHARACTERS = [
  character('trooper', 'Trooper', 'Armored infantry, 1.95 m. Carries a handgun, an assault rifle and a shotgun; pick the one in hand below.', 2.05, { y: 0.98, detailY: 1.52, detail: 0.92 }, { visor: '#50625a' }),
  character('mech', 'Mech', 'Heavy mech frame, 2.1 m. Carries a handgun, an assault rifle and a shotgun; pick the one in hand below.', 2.3, { y: 1.08, detailY: 1.68, detail: 1.12 }, { wear: 0.8, dirt: 0.8, mud: 0.94 }),
  character('raider', 'Raider', 'Enemy infantry, 1.85 m. Light armor over grey camo fatigues; carries one long gun and a sidearm.', 1.95, { y: 0.93, detailY: 1.45, detail: 0.86 }, {
    weapon: 'shotgun', armor: '#595b5d', accent: '#7c2a24', suit: { label: 'Fatigues', default: '#717273' }, visor: { label: 'Goggles', default: '#3a4648' }, wear: 0.5, dirt: 0.38, mud: 0.5,
  }, [
    { key: 'camo', label: 'Camo', type: 'range', min: 0, max: 1, step: 0.01, default: 0.6 },
    { key: 'scarf', label: 'Scarf', type: 'color', default: '#33363a' },
    { key: 'skin', label: 'Skin', type: 'color', default: '#a8785c' },
  ]),
  character('officer', 'Officer', 'Commands the raiders, 1.85 m. Dress uniform and a peaked cap instead of armor; carries only a pistol.', 1.95, { y: 0.93, detailY: 1.45, detail: 0.86 }, {
    weapon: 'makarov', armor: '#595b5d', accent: '#6f231d', suit: { label: 'Uniform', default: '#8f8469' }, visor: { label: 'Glasses', default: '#15181a' }, wear: 0.4, dirt: 0.6, mud: 0.45,
  }, [
    { key: 'camo', label: 'Camo', type: 'range', min: 0, max: 1, step: 0.01, default: 0 },
    { key: 'scarf', label: 'Scarf', type: 'color', default: '#33363a' },
    { key: 'skin', label: 'Skin', type: 'color', default: '#a8785c' },
  ]),
];
