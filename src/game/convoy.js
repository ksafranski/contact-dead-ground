// The men of a convoy: who sits where, how they get down once somebody shoots at them, the gun on the jeep, and those who stay by the supplies. How the vehicles themselves drive and burn is in assets/vehicles.js.
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../kit/noise.js';
import { JEEP, TRUCK } from '../assets/trucks.js';

/** The gun on the jeep, as in GUNS (combat.js). */
export const MOUNTED = { pellets: 1, spread: 0.0065, damage: 24, range: 150, flash: 1.05, fast: 320, casing: { back: 0.75 }, sounds: 'mounted' };
const WEAK = 0.3, EVERY = 0.115, BURST = [5, 9], REST = [1.3, 2.3], SWING = 1.25, LIFT = 0.9, WIDE = 2.5; // WEAK: his damage against yours. EVERY: s between rounds. SWING, LIFT: how fast he brings it round and up, radians/s. WIDE: how far round, to either side
const WALKS = [2.6, 1.7], RAM = 26, FRAIL = 2; // on a truck's bed, and away from it, m/s times his own pace. RAM: what being run down does, for each m/s over a walk. FRAIL: how many times harder a driver is hit at the wheel: one burst that finds him is enough
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), R = (a, b) => lerp(a, b, Math.random());

/** plan.convoy.men: see plan.js. hear(name, at): makes a sound. */
export function createConvoy({ plan, fight, squad, field, hear }) {
  const { vehicles } = field, cars = vehicles.list.filter((v) => !v.his), crew = plan.convoy.men, own = V(), p = V(), aim = V(), him = () => fight.player; let alarmed = false, stood = null, aboard = 0, hot = 0, fired = 0, gunner = null;
  const local = (v, at, to = own) => v.object.worldToLocal(to.copy(at)), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), supply = cars.find((v) => v.kind === 'supply'), sheltered = (v) => (local(v, him().inst.object.position).x > 0 ? -1 : 1); // the side away from him

  // ── Aboard ──────────────────────────────────────────────────────────────
  /** Puts one in his seat, as his vehicle comes in. */
  function board(spec, v) {
    const m = squad.deploy({ ...spec, at: [v.p.x, v.p.z], beat: [[v.p.x, v.p.z]] }); aboard++; if (!m?.inst) return; const seat = vehicles.seat(v, spec.seat), { gait } = m.inst;
    m.ride = { v, name: spec.seat, seat, state: 'sit', t: 0, wait: null, guard: spec.guard ?? null, think, fell: off, frail: spec.seat === 'driver' ? FRAIL : 1, busy: !!(seat.own.gun || seat.own.wheel) }; v.men.push(m); if (seat.own.gun) gunner = m; gait.ride(seat); if (m.ride.busy) m.inst.set('weapon', 'none'); m.inst.snap(); hands(m); m.inst.update(0, 0);
  }
  const hands = (m) => { if (m.ride.busy) m.inst.work(vehicles.hands(m.ride.v, m.ride.name)); };
  /**
   * He no longer belongs to it: he is down, or on his own feet. When a driver falls, it runs off the road.
   * Says whether he stays where he sat: shot in a seat he slumps forward and goes with it, those in a cab for good, those on a bench until it stands still.
   */
  function off(m, blast = 0) { const seat = m.ride.seat, { v, name, state } = m.ride, i = v.men.indexOf(m); if (i >= 0) v.men.splice(i, 1); m.inst.work(null); if (name === 'driver' && state === 'sit' && !v.stopped) vehicles.adrift(v);
    if (m.alive || state !== 'sit' || !seat.sit || blast > 0.3 || v.wreck || (seat.own.out === 'tail' && !v.v)) return false; const o = { m, v, seat, t: 0, name, lean: seat.own.lean, to: name === 'driver' ? 0.66 : 0.8 }; slumped.push(o); v.slain.push(() => drop(o)); return true;
  }
  const slumped = []; function drop(o) { const i = slumped.indexOf(o); if (i < 0) return; slumped.splice(i, 1); o.m.inst.gait.ride(null); o.m.inst.fall(V((Math.random() - 0.5) * 0.4, 0.2, (Math.random() - 0.5) * 0.4)); }
  /** Those who died in their seats go where it goes. */
  function carried(dt) {
    for (const o of [...slumped]) {
      const { m, v, seat } = o; if (v.gone || m.alive) { slumped.splice(slumped.indexOf(o), 1); if (!m.alive) squad.leave(m); continue; } o.t += dt; if (seat.own.out === 'tail' && v.stopped && o.t > 1) { drop(o); continue; }
      const k = smooth(0, 0.55, o.t); vehicles.seat(v, o.name, seat); seat.lean = lerp(o.lean, o.to, k); seat.hang = k; seat.dip = 0.05 * k;
    }
  }
  /** On the ground, and in the fight like anybody else. */
  function loose(m) {
    const r = m.ride, { inst } = m, { gait } = inst, at = inst.object.position; off(m); if (gait.seat) gait.ride(null); m.ride = null; if (inst.wanted === 'none' || inst.weapon === 'none') inst.set('weapon', m.post.weapon); gait.go(0, 0); gait.watch = null;
    m.beat = [{ at: [at.x, at.z], way: null }]; m.stays = !!r.guard; m.goal = 0; m.act = null; m.left = 0; m.lost = 0; m.next = 0.35 + Math.random() * 0.8; if (m.alert) inst.set('stance', 'aim'); else { m.angry = 12; m.seen = 9; }
  }
  /** Out of a cab, or over the side of the jeep: swung round and down in one go. */
  function jump(m, side) {
    const r = m.ride, { v } = r, wide = v.kind === 'jeep' ? 1.42 : 1.72, from = local(v, r.seat.p).clone(), z = from.z + (r.seat.own.gun ? 0.15 : v.kind === 'jeep' ? -0.1 : -0.3), g = V(side * wide, 0, z).applyMatrix4(v.object.matrixWorld); g.y = field.groundAt(g.x, g.z);
    Object.assign(r, { state: 'jump', t: 0, last: v.kind === 'jeep' ? 0.62 : 0.8, from, to: local(v, g).clone(), turn: [r.seat.yaw - v.yaw, side * Math.PI / 2], sits: r.seat.sit }); m.inst.work(null); r.busy = false; if (!r.seat.own.gun && v.kind !== 'jeep') vehicles.door(v, side, 1); m.inst.set('weapon', m.post.weapon);
  }
  /** Up off the bench and round to the tail. After that he walks. */
  function rise(m) { const r = m.ride, from = local(r.v, r.seat.p).clone(); Object.assign(r, { state: 'rise', t: 0, last: 0.55, from, to: V(from.x * 0.3, from.y, Math.max(TRUCK.back + 0.5, from.z - 0.35)), turn: [r.seat.yaw - r.v.yaw, Math.PI], sits: r.seat.sit }); }
  /** One frame of either, and whether it is done. */
  function carry(m) {
    const r = m.ride, { v, seat } = r, k = clamp(r.t / r.last), e = smooth(0, 1, k), jumps = r.state === 'jump', { from, to } = r; vehicles.seat(v, r.name, seat);
    seat.p.lerpVectors(from, to, e); if (jumps) seat.p.y = lerp(from.y, to.y, smooth(0.42, 1, k)) + (from.y < 0.8 && v.kind === 'jeep' ? 0.34 * Math.sin(Math.PI * Math.min(1, k * 1.15)) * (k < 0.87 ? 1 : 0) : 0); seat.p.applyMatrix4(v.object.matrixWorld);
    const turn = r.turn[0] + wrap(r.turn[1] - r.turn[0]) * smooth(0, 0.75, k); seat.yaw = v.yaw + turn; seat.q.setFromAxisAngle(V(0, 1, 0), seat.yaw); seat.sit = r.sits * (1 - smooth(0.05, 0.6, k)); seat.dip = 0.2 * Math.sin(Math.PI * k); seat.lean = 0.3 * Math.sin(Math.PI * k); seat.feet = { L: [0.14, 0.08], R: [-0.14, -0.08] }; return k >= 1;
  }

  // ── The gun ─────────────────────────────────────────────────────────────
  /** Lays it on whoever they are after, and fires in bursts, each walked onto him. He goes on for a little at the last place he saw him. */
  function lay(m, dt, { foe, t }) {
    const r = m.ride, { v } = r, g = v.gun, o = (r.gun ??= { wait: R(0.4, 1), left: 0, next: 0, wide: 2.6, dark: 0, blind: 0, at: null, off: V(), sweep: Math.random() * 6 });
    let yaw, lift; o.sweep += dt; o.wait -= dt;
    if (m.sight && t && m.alert) { o.at = foe.inst.core(); o.dark = o.blind = 0; } else o.dark += dt;
    if (!m.alert || !o.at || !t) { yaw = 0.75 * Math.sin(o.sweep * 0.42); lift = -0.03; o.left = 0; if (alarmed && t) { local(v, t); yaw = Math.atan2(own.x, own.z) + 0.3 * Math.sin(o.sweep); } } // looks about; once he hears shooting, toward where it comes from
    else { aim.copy(o.at).add(o.off); local(v, aim).sub(p.set(...JEEP.gun)); yaw = Math.atan2(own.x, own.z); lift = Math.atan2(own.y - 0.035, Math.hypot(own.x, own.z)); }
    yaw = clamp(yaw, -WIDE, WIDE); const dy = yaw - g.yaw, dl = lift - g.lift, quick = m.alert ? 1 : 0.35; vehicles.aim(v, g.yaw + clamp(dy * 9 * dt, -SWING * quick * dt, SWING * quick * dt), g.lift + clamp(dl * 9 * dt, -LIFT * dt, LIFT * dt));
    if (!m.alert || !o.at || !t || !him().alive) return; const on = Math.abs(dy) < 0.07 && Math.abs(dl) < 0.06;
    if (!o.left) { if (o.wait > 0 || !on || (o.dark > 0.5 && (o.dark > 6 || o.blind > 1))) return; if (o.dark > 0.5) o.blind++; o.left = Math.round(R(...BURST)); o.next = 0; astray(o, foe); }
    if ((o.next -= dt) > 0) return; o.next = EVERY * R(0.92, 1.1); const { pos, dir } = vehicles.muzzle(v); fight.combat.mounted(m, pos, dir, MOUNTED, { weak: WEAK }); g.kick = 0; fired++; o.wide = Math.max(0.42 + 0.13 * foe.inst.gait.speed + 0.05 * v.v, v.stray && v.v ? 2 : 0, o.wide * 0.76); astray(o, foe);
    if (!--o.left) { o.wait = R(...REST) * (o.dark > 0.5 ? 1.5 : 1); o.wide = 1.5; }
  }
  /** Where the next round goes: beside him, or short. */
  function astray(o) { const a = Math.random() * 6.283, k = o.wide * Math.sqrt(Math.random()); o.off.set(Math.cos(a) * k, -Math.abs(Math.sin(a * 2.3)) * k * 0.45 + 0.12, Math.sin(a) * k); }

  // ── What each of them does until he is on the ground ────────────────────
  function think(m, dt, now) {
    const r = m.ride, { v, seat } = r, { gait } = m.inst; r.t += dt; if (v.gone) return squad.leave(m);
    if (r.state === 'sit') {
      if (seat.own.gun) lay(m, dt, now); vehicles.seat(v, r.name, seat); hands(m); if (!vehicles.halted) return; // they drive on till one of them can't
      const burning = v.fire > 0 || v.hurt > v.made.stout * 0.5; if (seat.own.gun ? !(v.fire > 0) : v.v > 0.35) return; // the gunner stays at it until it burns under him
      r.wait ??= (seat.own.out === 'tail' ? 0.3 + seat.own.tail * 0.42 : R(0.25, 0.7)) + Math.random() * 0.2; if ((r.wait -= dt * (burning ? 2 : 1)) > 0) return; if (seat.own.out === 'tail') rise(m); else jump(m, seat.own.out === 'over' ? sheltered(v) : seat.own.out);
    }
    if (r.state === 'jump') { if (carry(m)) { gait.ride(null); if (r.guard) away(m); else loose(m); } return; }
    if (r.state === 'rise') { if (!carry(m)) return; gait.ride(null); Object.assign(r, { state: 'walk', t: 0 }); }
    if (r.state === 'walk') { // along the bed and off the end of it: the drop is a drop like any other
      const at = gait.airborne ? 0 : local(v, m.inst.object.position).z; p.set(0, 0, 1).transformDirection(v.object.matrixWorld); gait.watch = null; const pace = (own.y > 0.7 ? WALKS[0] : WALKS[1]) * m.legs; gait.go(-p.x * pace, -p.z * pace);
      if ((at < TRUCK.back - 0.7 && own.y < 0.6) || r.t > 4) { if (r.guard) away(m); else loose(m); } return;
    }
    if (r.state === 'run') { const at = m.inst.object.position, d = flat(r.to, at); if (d < 0.6 || r.t > 5) return loose(m); const pace = 4.4 * m.legs; gait.duck = 0.3; gait.go(((r.to.x - at.x) / d) * pace, ((r.to.z - at.z) / d) * pace); }
  }
  /** One of those who look after the supplies: behind the truck from where he is shot at, at one end of it or the other. */
  function away(m) { const r = m.ride; if (!supply || supply.wreck || supply.fire > 0.3) { r.guard = null; return loose(m); } const [side, z] = r.guard, s = sheltered(supply); p.set(s * (1.75 + 0.35 * side), 0, z).applyMatrix4(supply.object.matrixWorld); const [x, w] = field.world.push(p.x, p.z, 0.45, supply.p.y); Object.assign(r, { state: 'run', t: 0, to: V(x, 0, w) }); if (r.v.men.includes(m)) r.v.men.splice(r.v.men.indexOf(m), 1); }

  /** Whoever stands in the way of one of them. */
  function trample(dt) {
    if ((hot -= dt) > 0 || !him().alive) return; const at = him().inst.object.position;
    for (const v of cars) if (v.here && v.v > 2 && flat(v.p, at) < 6) { local(v, at); if (Math.abs(own.x) < v.at.half + 0.42 && own.z < v.nose + 0.5 && own.z > -v.tail && own.y < 2) { hot = 0.8; him().hurt((v.v - 1.2) * RAM, p.set(0, 0, 1).transformDirection(v.object.matrixWorld).clone(), null, 0.5); return; } }
  }
  return {
    cars, get alarmed() { return alarmed; }, /** The one that has stopped them all, and how: { v, how: 'driver' | 'hit' }. */ get stood() { return stood; }, /** How many have yet to come in. */ get waiting() { return crew.length - aboard; }, /** The man at the gun, once he is there, and how many rounds he has fired. */ get gunner() { return gunner; }, get fired() { return fired; },
    /** Now they know, all of them. They don't stop for it. */
    alarm() { if (alarmed) return; alarmed = true; vehicles.hurry(); for (const m of squad.men) if (m.alive && !m.alert) { m.angry = Math.max(m.angry, 12); m.seen = Math.max(m.seen, Math.random() * 0.6); } },
    update(dt) {
      for (const v of cars) if (v.fresh) { v.fresh = false; for (const s of crew) if (s.car === v.kind) board(s, v); if (alarmed) for (const m of v.men) m.angry = 12; }
      if (!alarmed && vehicles.rolling && (cars.some((v) => v.hurt > 0 || v.wreck) || squad.men.some((m) => !m.alive || m.alert))) this.alarm();
      if (!stood && vehicles.rolling) { const v = cars.find((o) => o.here && (o.dead || o.wreck)); if (v) { stood = { v, how: v.stray ? 'driver' : 'hit' }; vehicles.halt(v); } } if (vehicles.rolling) trample(dt); carried(dt);
    },
  };
}
