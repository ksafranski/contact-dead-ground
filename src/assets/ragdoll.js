// A body going down: joints become weights joined by rods of fixed length, pulled by gravity and stopped by the ground and whatever stands on it.
// The rig hands over the pose it was in, so the fall starts from whatever he was doing. It falls as dead weight: the heavy trunk leads and the
// limbs follow, nothing it lands on gives any speed back, it drags along what it lies on, and on a slope or over an edge it rolls and slides until it is held.
import * as THREE from 'three';
import { boxAt } from '../kit/contact.js';

const STEP = 1 / 120, GRAVITY = 9.81, ROUNDS = 10;
/** Collision radius of each joint, m; and how much of him is there, kg. */
const SIZE = { chest: 0.14, head: 0.13, hip: 0.1, shoulder: 0.1, elbow: 0.055, wrist: 0.045, knee: 0.075, ankle: 0.07, toe: 0.055, grip: 0.035, muzzle: 0.025 };
const WEIGHT = { chest: 16, head: 7, hip: 13, shoulder: 7, elbow: 3.2, wrist: 2.4, knee: 6.5, ankle: 3.6, toe: 1.8, grip: 2.2, muzzle: 1.8 };
/** How well cloth and webbing drag, how fast limbs lose what swing they have on their own, per second, and the slowest that counts as moving, m/s. */
const DRAG = 0.62, LIMP = 5, STILL = 0.09;
/** The boxes falling stones meet him as: from between some joints to between others, how thick and how wide, m to either side, how far past the ends, and kg. */
const LIMBS = [
  [['hipL', 'hipR'], ['shoulderL', 'shoulderR'], 0.13, 0.19, 0.06, 44], [['shoulderL', 'shoulderR'], ['head'], 0.11, 0.11, 0.09, 8],
  ...['L', 'R'].flatMap((s) => [[[`hip${s}`], [`knee${s}`], 0.085, 0.085, 0.03, 9], [[`knee${s}`], [`ankle${s}`], 0.065, 0.065, 0.07, 5], [[`shoulder${s}`], [`elbow${s}`], 0.055, 0.055, 0.03, 4], [[`elbow${s}`], [`wrist${s}`], 0.05, 0.05, 0.08, 3]]),
], STONE = 2300; // what a cubic meter of stone weighs, which is how debris.js reckons

/** Where a limb can come off, and what goes with it: high up, or at the elbow or knee. */
const CUTS = { arm: [['shoulder', 'elbow', 'wrist'], ['elbow', 'wrist']], leg: [['hip', 'knee', 'ankle', 'toe'], ['knee', 'ankle', 'toe']] };
const at0 = new THREE.Vector3();

/**
 * joints: world positions by name (chest, head, then hip, knee, ankle, toe, shoulder, elbow, wrist with L or R; grip and muzzle if armed).
 * velocity: how the body was moving. push: extra velocity from the hit, felt most in the chest. scale: body size against the trooper.
 * faces: from createWorld: what a ball at a point is up against.
 */
export function createRagdoll(joints, { velocity, push, scale = 1, faces }) {
  const P = {}, rods = [];
  const share = { chest: 1, head: 1.1, shoulder: 1, elbow: 0.7, wrist: 0.5, hip: 0.5, knee: 0.2, ankle: 0.02, toe: 0, grip: 0.4, muzzle: 0.3 };
  for (const [name, at] of Object.entries(joints)) {
    const kind = name.replace(/[LR]$/, ''), v = velocity.clone().multiplyScalar(kind === 'ankle' || kind === 'toe' ? 0.3 : 1).addScaledVector(push, share[kind]);
    P[name] = { p: at.clone(), was: at.clone().addScaledVector(v, -STEP), r: SIZE[kind] * scale, m: WEIGHT[kind], im: 1 / WEIGHT[kind], on: new Float64Array(24), n: 0, out: new Float64Array(6), up: false };
  }
  // lo and hi: how short and how long the gap may get, against its length now
  const rod = (a, b, lo = 1, hi = 1, len) => { const d = len ?? P[a].p.distanceTo(P[b].p), A = P[a], B = P[b], w = A.im + B.im; rods.push([A, B, d * lo, d * hi, A.im / w, B.im / w]); };
  rod('hipL', 'hipR'); rod('shoulderL', 'shoulderR'); rod('head', 'chest', 0.86, 1.02); rod('head', 'shoulderL', 0.8, 1.15); rod('head', 'shoulderR', 0.8, 1.15);
  for (const s of 'LR') {
    const o = s === 'L' ? 'R' : 'L';
    rod(`hip${s}`, 'chest'); rod(`shoulder${s}`, 'chest'); rod(`shoulder${s}`, `hip${s}`, 0.72, 1.06); rod(`shoulder${s}`, `hip${o}`, 0.74, 1.06);
    rod(`shoulder${s}`, `elbow${s}`); rod(`elbow${s}`, `wrist${s}`); rod(`hip${s}`, `knee${s}`); rod(`knee${s}`, `ankle${s}`); rod(`ankle${s}`, `toe${s}`); rod(`knee${s}`, `toe${s}`, 0.86, 1.18);
    // How far elbows and knees fold, and keeping limbs out of the body
    const arm = P[`shoulder${s}`].p.distanceTo(P[`elbow${s}`].p) + P[`elbow${s}`].p.distanceTo(P[`wrist${s}`].p), leg = P[`hip${s}`].p.distanceTo(P[`knee${s}`].p) + P[`knee${s}`].p.distanceTo(P[`ankle${s}`].p);
    rod(`shoulder${s}`, `wrist${s}`, 0.42, 1, arm); rod(`hip${s}`, `ankle${s}`, 0.42, 0.995, leg);
    rod(`elbow${s}`, 'chest', 0.24 * scale, 9, 1); rod(`wrist${s}`, 'chest', 0.23 * scale, 9, 1); rod(`knee${s}`, 'chest', 0.36 * scale, 9, 1);
  }
  rod('kneeL', 'kneeR', 0.17 * scale, 0.75 * scale, 1); rod('ankleL', 'ankleR', 0.15 * scale, 1.1 * scale, 1);
  if (P.grip) rod('grip', 'muzzle');

  const all = Object.values(P), d = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), front = new THREE.Vector3(), across = new THREE.Vector3(), mid = new THREE.Vector3(), go = new THREE.Vector3(), spin = new THREE.Vector3(), I = new THREE.Matrix3();
  // A hand or a gun that reached into a wall as he stood against it would stay wedged there: it is drawn back toward him first
  const within = (j) => { const n = faces(j.p.x, j.p.y, j.p.z, j.r, j.on, 0); for (let i = 0; i < n; i++) if (j.on[i * 4 + 3] < -0.01) return true; return false; };
  for (const [name, j] of Object.entries(P)) { const to = /hip|knee|ankle|toe/.test(name) ? P.hipL.p.clone().add(P.hipR.p).multiplyScalar(0.5) : P.chest.p; for (let i = 0; i < 12 && j !== P.chest && within(j); i++) { d.copy(to).sub(j.p).multiplyScalar(0.12); j.p.add(d); j.was.add(d); } }
  const cuts = {}, pieces = [[...all]]; // what has come off him, and the joints of each piece, he himself being the first
  let left = 0, quiet = 0, look = 0, tight = -1; // tight: how hard he is pressed on where he lies
  /** Bends a hinge the right way. The light joints move more than the heavy ones. */
  function hinge(a, mid, b, sign, least) {
    const off = d.copy(a.p).add(b.p).multiplyScalar(0.5).sub(mid.p).dot(front) * -sign; if (off >= least) return; // `mid` stays on the `sign` side of the line between its neighbors
    const k = ((least - off) * 0.5 * sign) / (mid.im + (a.im + b.im) / 4); mid.p.addScaledVector(front, k * mid.im); a.p.addScaledVector(front, (-k / 2) * a.im); b.p.addScaledVector(front, (-k / 2) * b.im);
  }
  function solve() {
    for (const [a, b, lo, hi, ka, kb] of rods) {
      const len = d.copy(b.p).sub(a.p).length() || 1e-6, to = len < lo ? lo : len > hi ? hi : len;
      if (to !== len) { d.multiplyScalar((len - to) / len); a.p.addScaledVector(d, ka); b.p.addScaledVector(d, -kb); }
    }
    y.copy(P.chest.p).multiplyScalar(2).sub(P.hipL.p).sub(P.hipR.p); front.crossVectors(x.copy(P.hipL.p).sub(P.hipR.p), y).normalize();
    for (const s of 'LR') if (!cuts[`leg${s}`]) hinge(P[`hip${s}`], P[`knee${s}`], P[`ankle${s}`], 1, 0.012);
    y.copy(P.shoulderL.p).add(P.shoulderR.p).addScaledVector(P.chest.p, -2); front.crossVectors(x.copy(P.shoulderL.p).sub(P.shoulderR.p), y).normalize();
    for (const s of 'LR') if (!cuts[`arm${s}`]) hinge(P[`shoulder${s}`], P[`elbow${s}`], P[`wrist${s}`], -1, 0);
    // The waist only twists so far: past that, the shoulders and hips turn each other back
    across.copy(P.hipL.p).sub(P.hipR.p).normalize(); x.normalize(); const apart = 0.72 - across.dot(x);
    if (apart > 0) {
      const k = apart * 0.02;
      P.shoulderL.p.addScaledVector(across, k); P.shoulderR.p.addScaledVector(across, -k); P.hipL.p.addScaledVector(x, k * 0.54); P.hipR.p.addScaledVector(x, -k * 0.54);
    }
    // Out of whatever it is in, and no further; and whatever presses on it drags
    for (const j of all) for (let i = 0; i < j.n; i++) {
      const o = i * 4, nx = j.on[o], ny = j.on[o + 1], nz = j.on[o + 2], deep = j.on[o + 3] - (nx * j.p.x + ny * j.p.y + nz * j.p.z); if (deep <= 0) continue;
      const by = Math.min(deep, 0.05); j.p.x += nx * by; j.p.y += ny * by; j.p.z += nz * by; j.out[i] += by;
      const sx = j.p.x - j.was.x, sy = j.p.y - j.was.y, sz = j.p.z - j.was.z, into = sx * nx + sy * ny + sz * nz, tx = sx - nx * into, ty = sy - ny * into, tz = sz - nz * into, slid = Math.hypot(tx, ty, tz); if (slid < 1e-7) continue;
      const k = Math.min(1, (DRAG * by) / slid); j.p.x -= tx * k; j.p.y -= ty * k; j.p.z -= tz * k;
    }
  }
  /** What each joint may meet during the next step. */
  function feel() { for (const j of all) { j.n = faces(j.p.x, j.p.y, j.p.z, j.r, j.on, 0.03 + j.p.distanceTo(j.was)); j.up = false; for (let i = 0; i < j.n; i++) { const o = i * 4; if (j.on[o + 1] > 0.4 && j.on[o + 3] < j.r + 0.03) j.up = true; j.on[o + 3] = j.r - j.on[o + 3] + j.on[o] * j.p.x + j.on[o + 1] * j.p.y + j.on[o + 2] * j.p.z; j.out[i] = 0; } } }
  /** Limbs lose the swing they have on their own, while the body as a whole goes on falling, turning and rolling as it was. */
  function settle(k, all) {
    let m = 0; mid.set(0, 0, 0); go.set(0, 0, 0); for (const j of all) { m += j.m; mid.addScaledVector(j.p, j.m); go.addScaledVector(d.copy(j.p).sub(j.was), j.m); } mid.divideScalar(m); go.divideScalar(m);
    let a = 1e-3, b = 1e-3, c = 1e-3, e = 0, f = 0, g = 0; spin.set(0, 0, 0); for (const j of all) { x.copy(j.p).sub(mid); y.copy(j.p).sub(j.was).sub(go); spin.addScaledVector(d.crossVectors(x, y), j.m); a += j.m * (x.y * x.y + x.z * x.z); b += j.m * (x.x * x.x + x.z * x.z); c += j.m * (x.x * x.x + x.y * x.y); e -= j.m * x.x * x.y; f -= j.m * x.x * x.z; g -= j.m * x.y * x.z; }
    spin.applyMatrix3(I.set(a, e, f, e, b, g, f, g, c).invert()); for (const j of all) { x.copy(j.p).sub(mid); y.copy(j.p).sub(j.was); d.crossVectors(spin, x).add(go).sub(y).multiplyScalar(k); j.was.sub(d); }
  }
  /** How far the worst of him is into anything. */
  const pressed = () => { let most = 0; for (const j of all) { const n = faces(j.p.x, j.p.y, j.p.z, j.r, j.on, 0); for (let i = 0; i < n; i++) most = Math.max(most, j.r - j.on[i * 4 + 3]); } return most; };
  const between = (names, to) => { to.set(0, 0, 0); for (const n of names) to.add(P[n].p); return to.divideScalar(names.length); }, one = new THREE.Vector3(1, 1, 1), way = new THREE.Vector3();
  const limbs = LIMBS.map(([from, to, thick, wide, over, kg]) => ({ limb: true, from, to, thick: thick * scale, wide: wide * scale, over: over * scale, ends: [...from, ...to].map((n) => P[n]), held: false, ...boxAt(at0, new THREE.Quaternion(), one), refresh: () => parts(), body: { p: new THREE.Vector3(), v: new THREE.Vector3(), w: new THREE.Vector3(), im: STONE / (kg * scale ** 3), iw: new Float64Array(6), bounce: 0, hard: 0, on: false, ghost: true } }));
  /** Him as boxes, where he is now. held: lying on something, so that nothing on top can push it down. body: how it moves, for debris.js. */
  function parts() {
    for (const l of limbs) {
      between(l.from, x); between(l.to, y); way.copy(y).sub(x); const long = way.length() || 1e-6, { a, h, body } = l; way.divideScalar(long); body.p.copy(x).add(y).multiplyScalar(0.5); l.x = body.p.x; l.y = body.p.y; l.z = body.p.z;
      if (l.from.length > 1) across.copy(P[l.from[1]].p).sub(P[l.from[0]].p); else across.copy(front.set(way.y, way.z, way.x)); across.addScaledVector(way, -across.dot(way)).normalize(); front.crossVectors(across, way);
      a[0] = across.x; a[1] = across.y; a[2] = across.z; a[3] = way.x; a[4] = way.y; a[5] = way.z; a[6] = front.x; a[7] = front.y; a[8] = front.z; h[0] = l.wide; h[1] = long / 2 + l.over; h[2] = l.thick; l.r = Math.hypot(h[0], h[1], h[2]);
      body.v.set(0, 0, 0); body.w.set(0, 0, 0); l.held = false; for (const j of l.ends) { body.v.add(d.copy(j.p).sub(j.was)); if (j.up) l.held = true; } if (quiet > 0.5) { l.held = true; body.v.set(0, 0, 0); } else body.v.multiplyScalar(1 / (l.ends.length * STEP));
    }
    return limbs;
  }
  /** Takes a limb off, away from a blast at `from`. key: 'armL' and so on. low: at the elbow or knee. hard: how hard it is thrown. */
  function cut(key, low, from, hard = 1) {
    if (cuts[key]) return; const [at, ...rest] = CUTS[key.slice(0, 3)][+low].map((n) => n + key[3]), joint = P[at], end = (P[`${at}2`] = { ...joint, p: joint.p.clone(), was: joint.was.clone(), on: new Float64Array(24), out: new Float64Array(6), n: 0 }), off = rest.map((n) => P[n]); cuts[key] = low ? 'low' : 'high';
    for (let i = rods.length - 1; i >= 0; i--) { const r = rods[i], a = off.includes(r[0]), b = off.includes(r[1]); if (a === b) continue; const o = a ? 1 : 0; if (r[o] === joint) r[o] = end; else rods.splice(i, 1); }
    for (const l of limbs) if (l.from[0] === at && rest.includes(l.to[0])) { l.from = [`${at}2`]; l.ends = [end, P[l.to[0]]]; }
    const piece = [end, ...off]; all.push(end); pieces[0] = pieces[0].filter((j) => !off.includes(j)); pieces.push(piece);
    const any = (n) => (Math.random() * 2 - 1) * n, away = piece.reduce((v, j) => v.add(j.p), new THREE.Vector3()).divideScalar(piece.length).sub(from).setY(0); if (away.lengthSq() < 1e-4) away.set(any(1), 0, any(1)); away.normalize().multiplyScalar((1.4 + 2 * Math.random()) * hard).add(d.set(any(0.6), (1.6 + 1.8 * Math.random()) * hard, any(0.6)));
    for (const j of piece) j.was.addScaledVector(d.set(any(1), any(1), any(1)).add(away), -STEP); quiet = 0; tight = -1; this.long = this.time + 6;
  }
  const held = () => ['chest', 'hipL', 'hipR', 'shoulderL', 'shoulderR'].some((n) => { const j = P[n]; return faces(j.p.x, j.p.y, j.p.z, j.r, j.on, 0.05) > 0; });
  return {
    P, time: 0, parts, cut, cuts,
    /** About where he is. */
    get p() { return P.chest.p; },
    /** Shoves him, as an explosion near by does: v at p, less further off. */
    shove(p, v, reach) { for (const j of all) { const k = 1 - j.p.distanceTo(p) / reach; if (k > 0) j.was.addScaledVector(d.copy(j.p).sub(p).setY(0).normalize().setY(0.5).normalize(), -v * k * STEP); } quiet = 0; this.long = this.time + 6; },
    step(dt) {
      this.time += dt;
      // At rest, unless what he lies on goes from under him, or something comes down on him or shoves against him
      if (quiet > 0.5) { if ((look -= dt) > 0) return; look = 0.08; const now = pressed(); if (tight < 0) tight = now; if (now < tight + 0.012 && held()) return; quiet = 0; tight = -1; this.long = this.time + 6; }
      left = Math.min(left + dt, 0.06); let most = 0;
      for (; left >= STEP; left -= STEP) {
        for (const j of all) { const vx = j.p.x - j.was.x, vy = j.p.y - j.was.y, vz = j.p.z - j.was.z; j.was.copy(j.p); j.p.x += vx * 0.999; j.p.y += vy * 0.999 - GRAVITY * STEP * STEP; j.p.z += vz * 0.999; }
        feel(); for (let i = 0; i < ROUNDS; i++) solve();
        // Being put back outside is no reason to fly off
        for (const j of all) for (let i = 0; i < j.n; i++) if (j.out[i] > 0) { const o = i * 4, nx = j.on[o], ny = j.on[o + 1], nz = j.on[o + 2], off = (j.p.x - j.was.x) * nx + (j.p.y - j.was.y) * ny + (j.p.z - j.was.z) * nz; if (off > 0) { const k = Math.min(off, j.out[i]); j.was.x += nx * k; j.was.y += ny * k; j.was.z += nz * k; } }
        const late = this.time > (this.long ?? 7) ? 12 : 0; for (const l of pieces) settle(1 - Math.exp(-STEP * (LIMP + late)), l); if (late) for (const j of all) j.was.lerp(j.p, 1 - Math.exp(-STEP * 4));
        for (const j of all) most = Math.max(most, (j.p.distanceTo(j.was) / STEP) * (j.m > 6 ? 1 : 0.5));
      }
      quiet = most < STILL && this.time > 0.8 ? quiet + dt : 0;
    },
  };
}
