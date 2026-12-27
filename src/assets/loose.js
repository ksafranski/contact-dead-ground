// Guns lying about: those somebody has let go of. Each falls as a stiff body on a few round points and comes to rest on its side.
import * as THREE from 'three';
import { short } from './kinds.js';

const STEP = 1 / 120, GRAVITY = 9.81, GRIP = 0.6, FAST = 14, SPIN = 26; // GRIP: how much it drags on what it lies on. FAST, SPIN: no quicker than this, m/s and rad/s, so that one jammed into a wall is worked loose and not flung out of the world
/** Where each gun touches the ground, in its own space: [up, forward, radius], m. They all lie in its middle, so it ends up on its side. mid: its middle. */
const SHAPE = {
  handgun: { mid: [0.035, 0.04], points: [[0.074, 0.13, 0.013], [0.074, -0.052, 0.013], [-0.083, -0.028, 0.015], [0.0, 0.05, 0.009]] },
  makarov: { mid: [0.03, 0.025], points: [[0.066, 0.1, 0.012], [0.062, -0.052, 0.012], [-0.074, -0.028, 0.013], [0.0, 0.04, 0.008]] },
  rifle: { mid: [0.055, 0.1], points: [[0.087, 0.688, 0.011], [0.1, -0.33, 0.017], [-0.03, -0.335, 0.017], [-0.116, 0.143, 0.012], [-0.078, -0.03, 0.015], [0.135, -0.045, 0.013], [0.146, 0.542, 0.011], [0.055, 0.33, 0.028]] },
  mk14: { mid: [0.06, 0.12], points: [[0.087, 0.724, 0.012], [0.09, -0.33, 0.017], [-0.036, -0.334, 0.017], [-0.074, 0.14, 0.014], [-0.078, -0.03, 0.015], [0.147, 0.641, 0.01], [0.147, -0.052, 0.012], [0.055, 0.33, 0.028]] },
  m249: { mid: [0.04, 0.11], points: [[0.087, 0.674, 0.012], [0.095, -0.326, 0.018], [-0.034, -0.328, 0.018], [-0.092, 0.06, 0.036], [-0.092, 0.16, 0.036], [0.147, 0.563, 0.011], [0.128, -0.03, 0.014], [0.05, 0.42, 0.028]] },
  ak: { mid: [0.05, 0.1], points: [[0.087, 0.635, 0.012], [0.07, -0.322, 0.017], [-0.022, -0.32, 0.017], [-0.13, 0.17, 0.012], [-0.078, -0.036, 0.015], [0.147, 0.535, 0.011], [0.13, 0.16, 0.013], [0.05, 0.3, 0.028]] },
  rpk: { mid: [0.05, 0.13], points: [[0.087, 0.75, 0.011], [0.07, -0.322, 0.017], [-0.036, -0.32, 0.017], [-0.18, 0.19, 0.012], [-0.078, -0.036, 0.015], [0.147, 0.655, 0.011], [0.13, 0.16, 0.013], [0.05, 0.32, 0.028]] },
  svd: { mid: [0.06, 0.13], points: [[0.087, 0.808, 0.012], [0.07, -0.326, 0.017], [-0.036, -0.324, 0.016], [-0.03, 0.15, 0.013], [0.151, 0.2, 0.022], [0.151, -0.1, 0.02], [0.05, 0.44, 0.028]] },
  sniper: { mid: [0.07, 0.17], points: [[0.087, 0.87, 0.018], [0.066, -0.338, 0.019], [-0.036, -0.336, 0.019], [-0.046, 0.14, 0.014], [0.151, 0.27, 0.029], [0.151, -0.11, 0.022], [0.05, 0.52, 0.028]] },
  shotgun: { mid: [0.06, 0.12], points: [[0.0885, 0.675, 0.018], [0.09, -0.345, 0.018], [-0.03, -0.342, 0.018], [-0.08, -0.03, 0.017], [0.05, 0.33, 0.028], [0.08, 0.04, 0.03]] },
  launcher: { mid: [0.06, 0.1], points: [[0.1035, 0.475, 0.034], [0.1, -0.3, 0.02], [-0.01, -0.3, 0.02], [-0.085, -0.03, 0.018], [-0.045, 0.335, 0.017], [0.062, 0.17, 0.066]] },
  rocket: { mid: [0.09, 0.05], points: [[0.099, 0.6, 0.043], [0.099, 0.78, 0.012], [0.099, -0.455, 0.045], [-0.085, -0.03, 0.017], [0.045, 0.32, 0.028], [0.099, -0.1, 0.036]] },
};

/** faces: what a ball at a point is up against (see kit/world.js). knock(p, speed): one has hit something. */
export function createLoose({ faces, knock = () => {} }) {
  const object = new THREE.Group(), list = [], on = new Float64Array(24), r = new THREE.Vector3(), n = new THREE.Vector3(), u = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), turn = new THREE.Quaternion(); object.name = 'loose';
  /** What a push j along n at r does to its spin. Long and thin: hard to swing end over end, easy to roll. */
  const spun = (g, out, dir, j) => { a.crossVectors(r, dir).multiplyScalar(j).applyQuaternion(turn.copy(g.q).invert()); a.set(a.x / g.long, a.y / g.long, a.z / 0.0045); return out.add(a.applyQuaternion(g.q)); };
  /** How much it gives to a push along dir at r. */
  const gives = (g, dir) => 1 + spun(g, b.set(0, 0, 0), dir, 1).cross(r).dot(dir);
  const place = (g) => { g.object.quaternion.copy(g.q); g.object.position.copy(g.mid).applyQuaternion(g.q).negate().add(g.p); };
  function step(g) {
    g.v.clampLength(0, FAST); g.w.clampLength(0, SPIN); g.v.y -= GRAVITY * STEP; g.p.addScaledVector(g.v, STEP); const w = g.w.length(); if (w > 1e-5) g.q.premultiply(turn.setFromAxisAngle(a.copy(g.w).divideScalar(w), w * STEP)).normalize();
    let hard = 0, held = 0;
    for (const c of g.points) {
      r.copy(c.at).applyQuaternion(g.q); const count = faces(g.p.x + r.x, g.p.y + r.y, g.p.z + r.z, c.r, on, 0.01);
      for (let i = 0; i < count; i++) {
        n.fromArray(on, i * 4); const deep = c.r - on[i * 4 + 3]; if (deep < -0.003) continue; held++; const R = r.length(); r.addScaledVector(n, -c.r);
        u.crossVectors(g.w, r).add(g.v); const into = u.dot(n), bounce = into < -1.2 ? 0.22 : 0; hard = Math.max(hard, -into);
        const j = Math.max(0, -into * (1 + bounce) + Math.min(0.06, Math.max(0, deep - 0.002)) * 12) / gives(g, n); g.v.addScaledVector(n, j); spun(g, g.w, n, j);
        u.crossVectors(g.w, r).add(g.v); u.addScaledVector(n, -u.dot(n)); const slid = u.length(); if (slid > 1e-5) { u.divideScalar(-slid); const f = Math.min(slid / gives(g, u), GRIP * Math.max(j, 0.02)); g.v.addScaledVector(u, f); spun(g, g.w, u, f); }
        if (deep > 0) g.p.addScaledVector(n, Math.min(deep * 0.35, 0.03)); if (R) r.copy(c.at).applyQuaternion(g.q);
      }
    }
    if (hard > 1.1 && g.t - g.rang > 0.12) { g.rang = g.t; knock(g.p, hard); }
    // It rattles to a stop sooner than rolling and sliding alone would bring it
    const calm = Math.min(1, g.still * 3); g.v.multiplyScalar(held ? 0.985 - 0.05 * calm : 0.9995); g.w.multiplyScalar(held ? 0.965 - 0.1 * calm : 0.999); return held;
  }
  /** Whether what it lay on has gone. */
  const hanging = (g) => { let near = 0; for (const c of g.points) { r.copy(c.at).applyQuaternion(g.q).add(g.p); if (faces(r.x, r.y, r.z, c.r, on, 0.02)) near++; } return near < 2; };
  return {
    object, list,
    /** Lets go of one: { id, object, p, q } as from a character's take(), moving at v and turning at w. */
    drop({ id, object: mesh, p, q }, v, w) {
      const { mid, points } = SHAPE[id], m = new THREE.Vector3(0, ...mid), g = { id, object: mesh, mid: m, points: points.map(([y, z, rad]) => ({ at: new THREE.Vector3(0, y, z).sub(m), r: rad })), long: short(id) ? 0.012 : 0.085, p: m.clone().applyQuaternion(q).add(p), q: q.clone(), v: v.clone(), w: w.clone(), t: 0, rang: -1, held: 9, still: 0, busy: 0, look: 0, left: 0 };
      object.add(mesh); list.push(g); place(g); return g;
    },
    /** Somebody has picked it up. */
    remove(g) { const i = list.indexOf(g); if (i >= 0) { list.splice(i, 1); object.remove(g.object); } },
    /** Where it is, as { id, p, q } of the model. */
    where: (g) => ({ id: g.id, p: g.object.position.clone(), q: g.q.clone() }),
    /** An explosion at p, k as strong as a grenade. */
    shove(p, k) { for (const g of list) { const d = g.p.distanceTo(p), near = 1 - d / (3.6 * k); if (near <= 0) continue; g.still = g.busy = 0; g.v.addScaledVector(a.copy(g.p).sub(p).setY(0).normalize().setY(0.9), 5 * near * k); g.w.add(b.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(9 * near)); } },
    clear() { for (const g of list) object.remove(g.object); list.length = 0; },
    update(dt) {
      for (const g of list) {
        g.t += dt; if (g.still > 0.4) { if ((g.look -= dt) > 0) continue; g.look = 0.15; if (!hanging(g)) continue; g.still = g.busy = 0; }
        let held = 0; for (g.left = Math.min(g.left + dt, 0.05); g.left >= STEP; g.left -= STEP) held = step(g);
        if (held) g.held = 0; else g.held += dt; // rocking, it lets go of the ground for a moment at a time
        g.still = g.held < 0.1 && g.v.length() < 0.16 && g.w.length() < 1.1 ? g.still + dt : 0; g.busy += dt; if (g.busy > 5 && g.held < 0.1) g.still = 1; if (g.still > 0.4) { g.v.set(0, 0, 0); g.w.set(0, 0, 0); } place(g);
      }
    },
  };
}
