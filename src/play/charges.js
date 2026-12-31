// C4 and mines. C4 is tossed a few steps and stays where it lands, on the ground, on a wall or on the side of a truck, until he sets all of it off at once. A mine he lays in front of his feet, and it waits for a raider or his truck to go over it.
import * as THREE from 'three';
import { chargeMesh, mineMesh } from '../assets/charge.js';

/** What each does: as in GUNS (assets/combat.js). */
const DOES = { c4: { harm: 230, radius: 6.4, power: 2.7, steel: 2.2 }, mine: { harm: 190, radius: 4.6, power: 1.9, steel: 2.4 } };
/** How many he can carry of each, and how many may lie about at once where they never run out. */
export const PACK = { c4: 3, mine: 3 }; const MOST = 10;
const FAST = [2.5, 9.5], ARM = 1.1, TREAD = 0.95, WHEEL = 0.62, GAP = 0.1; // FAST: slowest and fastest he throws C4, m/s. ARM: seconds before a new mine is live. TREAD, WHEEL: how near a boot or a wheel has to come to one, m. GAP: seconds between one charge going off and the next
const NEXT = 1.9; // another one closer than this to an explosion goes with it, m for one as strong as a grenade

/** player, combat, field, squad: as in fight.js. */
export function createCharges({ player, combat, field, squad, groundAt, sound = null, feel = () => {} }) {
  const object = new THREE.Group(), out = [], UP = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), q = new THREE.Quaternion(), own = new THREE.Vector3(); let clock = 0;
  const drop = (c) => { const i = out.indexOf(c); if (i >= 0) out.splice(i, 1); c.mesh.removeFromParent(); };
  function put(kind, p) { const mesh = kind === 'c4' ? chargeMesh() : mineMesh(), c = { kind, mesh, p: p.clone(), n: UP.clone(), v: new THREE.Vector3(), turn: Math.random() * 6.28, on: null, still: false, t: 0, fuse: null }; mesh.position.copy(p); object.add(mesh); out.push(c); if (out.length > MOST) drop(out[0]); return c; }
  /** It comes to rest against what a trace has found, flat on it, and goes along with it if that is a vehicle. */
  function stick(c, hit) {
    c.still = true; c.n.copy(hit.normal); c.p.copy(hit.point); c.on = hit.solid ?? null; q.setFromAxisAngle(UP, c.turn); c.mesh.quaternion.setFromUnitVectors(UP, c.n).multiply(q); c.mesh.position.copy(c.p); c.ride = null;
    const car = c.on?.car; if (car) { car.object.updateWorldMatrix(true, false); c.ride = { car, at: car.object.worldToLocal(c.p.clone()), n: c.n.clone().applyQuaternion(car.object.getWorldQuaternion(q).invert()), q: car.object.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(c.mesh.quaternion) }; }
    const metal = c.on?.metal || c.on?.barrel || car; combat.hear(metal ? 'drum-knock' : 'frag-soft', c.p, { vol: metal ? 0.45 : 0.9 }); if (c.kind === 'c4' && !c.told) { c.told = true; squad()?.rouse(c.p, metal ? 3.5 : 1.6, 'thud'); } // somebody close by hears it land
  }
  /** On the way there, until something stops it. */
  function fly(c, dt) {
    c.v.y -= 9.81 * dt; const long = c.v.length() * dt; if (long < 1e-6) return; d.copy(c.v).normalize(); const hit = combat.trace(c.p, d, long, { bodies: false, but: player.car });
    if (hit.what) return stick(c, hit); c.p.addScaledVector(d, long); if (c.p.y < groundAt(c.p.x, c.p.z) - 0.5) c.p.y = groundAt(c.p.x, c.p.z) + 0.05; c.mesh.position.copy(c.p); c.mesh.rotateX(dt * 5); c.mesh.rotateZ(dt * 2);
  }
  function blow(c) {
    const { kind, n } = c, p = c.p.clone().addScaledVector(n, 0.12), does = DOES[kind], hit = c.on ? { what: 'rock', solid: c.on, normal: n.clone(), point: c.p.clone() } : null; drop(c);
    combat.explode(p, { ...does, by: player, hit, v: n.clone().negate() }); squad()?.rouse(p, 26, 'blast'); feel(0.8, 200);
  }
  /** Whether somebody, or something of theirs, is on it. */
  function trodden({ p }) {
    for (const m of squad()?.men ?? []) if (m.alive && !m.ride) { const o = m.inst.object.position; if (Math.abs(o.y - p.y) < 0.9 && Math.hypot(o.x - p.x, o.z - p.z) < TREAD) return true; }
    for (const v of field()?.vehicles?.list ?? []) { if (!v.here || v.gone || v.wreck || v.his || !(Math.abs(v.v) > 0.3) || v.p.distanceToSquared(p) > 60) continue; v.object.worldToLocal(own.copy(p)); if (v.at.wheels.some(([x, z]) => Math.hypot(x - own.x, z - own.z) < WHEEL)) return true; }
    return false;
  }
  return {
    object, /** Everything that lies about: { kind, p }. */ out,
    /** How many charges wait to be set off. */ get set() { return out.reduce((n, c) => n + (c.kind === 'c4' && c.fuse === null), 0); },
    /** Throws C4 from his hand to a place, or as near to it as he can. */
    toss(from, to) {
      const c = put('c4', from), dx = to.x - from.x, dz = to.z - from.z, far = Math.hypot(dx, dz) || 1e-3, up = to.y - from.y, t = Math.max(0.16, Math.min(0.75, 0.16 + far * 0.075)), flat = Math.min(FAST[1], far / t), k = flat / far;
      c.v.set(dx * k, Math.max(-6, Math.min(5, up / t + 4.9 * t)), dz * k); return c;
    },
    /** Lays a mine there. Says whether it could be: not in deep water, nor on a slope, nor on top of another. */
    lay(x, z, y) {
      const hit = combat.trace(own.set(x, y + 0.9, z).clone(), new THREE.Vector3(0, -1, 0), 2.2, { bodies: false }); if (!hit.what || hit.normal.y < 0.7 || hit.solid?.car || (field()?.waterAt(x, z) ?? -Infinity) > hit.point.y + 0.35) return false;
      if (out.some((c) => c.kind === 'mine' && c.p.distanceTo(hit.point) < 0.5)) return false; const c = put('mine', hit.point); stick(c, hit); if (c.on === null) c.mesh.position.addScaledVector(c.n, -0.016); return true; // pressed down into the earth
    },
    /** Sets off all the C4 there is. Says how much that was. */
    fire() { let n = 0; for (const c of out) if (c.kind === 'c4' && c.fuse === null) c.fuse = 0.05 + GAP * n++; return n; },
    /** An explosion at p, k as strong as a grenade. */
    shock(p, k) { for (const c of out) if (c.fuse === null && c.p.distanceTo(p) < NEXT * k) c.fuse = 0.09 + Math.random() * 0.08; },
    update(dt) {
      clock += dt;
      for (const c of [...out]) {
        c.t += dt; if (c.fuse !== null && (c.fuse -= dt) <= 0) { blow(c); continue; }
        if (!c.still) fly(c, dt); else if (c.ride) { const { car, at, n, q: r } = c.ride; if (car.gone) { drop(c); continue; } car.object.updateWorldMatrix(true, false); c.p.copy(at); car.object.localToWorld(c.p); car.object.getWorldQuaternion(q); c.n.copy(n).applyQuaternion(q); c.mesh.quaternion.copy(q).multiply(r); c.mesh.position.copy(c.p); } else if (c.on && c.on.there === false) { c.on = null; c.still = false; c.v.set(0, 0, 0); c.p.addScaledVector(c.n, 0.03); } // what it hung on has gone
        else if (!c.on && c.p.y > groundAt(c.p.x, c.p.z) + 0.06) { c.still = false; c.v.set(0, 0, 0); } // the ground has been blown from under it
        if (c.kind === 'c4') c.mesh.userData.lamp.visible = c.still && (clock * 1.4 + c.turn) % 1 < 0.16; else if (c.still && c.fuse === null && c.t > ARM) { if (!c.live) { c.live = true; combat.hear('empty', c.p, { vol: 0.8, pitch: 1.3 }); } if (trodden(c)) { c.fuse = 0.07; combat.hear('empty', c.p, { vol: 1, pitch: 0.8 }); } }
      }
    },
    reset() { while (out.length) drop(out[0]); },
  };
}
