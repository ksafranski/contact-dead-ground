// Driving a jeep that stands about (`cars` in a map): climbing in, the wheel and the pedals, running people down, and climbing out. How it goes over the ground, and what it stands, is in ../assets/vehicles.js.
// The gun on the back of it is worked like any other heavy weapon: see crew.js. He climbs up to that the same way.
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../kit/noise.js';

const REACH = 1.05, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // REACH: how near its side he has to be, m
const SWUNG = 0.55, STILL = 0.7; // how long he takes to climb in or out, s; and how slow it has to be for that, m/s
const RAM = { from: 2.4, harm: 24, every: 0.6 }, SPILL = [9, 8], NOISE = [15, 1.1], FULL = 0.5; // RAM: from what speed it hurts to be run into, m/s, how much for each m/s, and how long before it does again, s. SPILL: what it does to him to be thrown out as it goes over, at least, and how much more at most. NOISE: how far off they hear it, m, and how much farther for each m/s. FULL: how far the stick goes over for all of it
const OUT = { driver: [[1.42, -0.1], [-1.42, -0.1], [0, -2.3], [0, 2.5]], gunner: [[0, -2.3], [1.42, -1.1], [-1.42, -1.1], [0, 2.5]] }; // where he gets down, the best first

/** A place in a vehicle, and his way to it and from it. player: as in fight.js. */
export function createSeat({ player, field }) {
  let at = null; const p = new THREE.Vector3(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), cars = () => field().vehicles;
  /** Somewhere beside it to stand, in the world. Of one on its side, farther off, and not under it. */
  function clear({ v, name }) {
    const f = field(), { x: mx, z: mz } = v.stray ?? v.p, c = Math.cos(v.yaw), s = Math.sin(v.yaw), up = Math.sign(Math.sin(v.phi)) || 1; let first = null;
    for (const [x, z] of v.over ? [[up * 2, 0], [0, -2.5], [0, 2.7], [-up * 2.3, 0]] : OUT[name]) { p.set(mx + c * x + s * z, 0, mz - s * x + c * z); const y = f.groundAt(p.x, p.z, v.p.y + 0.6), [a, b] = f.collide(p.x, p.z, 0.34, y), to = new THREE.Vector3(a, y, b); first ??= to; if (Math.hypot(a - p.x, b - p.z) < 0.3 && Math.abs(y - v.p.y) < 1.2) return to; } return first;
  }
  /** It has gone over with him in it: he is thrown out, a bit the worse for it. */
  function spill(v) { at.free = { from: at.seat.p.clone(), to: clear(at), q: at.seat.q.clone(), yaw: at.seat.yaw }; const dir = at.free.to.clone().sub(at.free.from).setY(0).normalize(); player.hurt(SPILL[0] + Math.random() * SPILL[1], dir, null); }
  const seat = {
    /** { v, name, step: 'in', 'sit' or 'out' }, or null. */
    get at() { return at; }, get sits() { return at?.step === 'sit'; },
    take(v, name) {
      const { inst } = player, s = cars().seat(v, name); inst.aimAt(null); at = { v, name, seat: s, step: 'in', t: 0, from: v.object.worldToLocal(inst.object.position.clone()), turn: wrap(inst.gait.heading - v.yaw) }; player.car = v; s.p.copy(inst.object.position); s.sit = 0; s.yaw = inst.gait.heading; inst.gait.ride(s); seat.place(0);
    },
    leave() { if (!at || at.step === 'out') return; const { v } = at; Object.assign(at, { step: 'out', t: 0, from: v.object.worldToLocal(at.seat.p.clone()), to: v.object.worldToLocal(clear(at)), turn: wrap(at.seat.yaw - v.yaw), sat: at.seat.sit }); player.inst.work(null); if (v.over) spill(v); },
    /** How far his head is over to one side, looking along `yaw`, radians. Small tilts he makes up for himself. */
    tilt(yaw) { if (!at) return 0; const { v } = at, f = wrap(v.phi + v.roll * 0.35), k = at.free ? at.level ?? 1 : 1; return -f * Math.cos(yaw - v.yaw) * k * smooth(0.02, 0.2, Math.abs(f)); },
    /** At once, wherever he is: he is down, or it has gone up under him. */
    drop() { if (!at) return; at = null; player.car = null; player.inst?.work(null); if (player.inst?.gait.seat) player.inst.gait.ride(null); },
    /** It has gone up under him: he lands beside it, all at once. */
    thrown() { if (!at) return; const to = clear(at); seat.drop(); if (!player.alive || !player.inst) return; player.inst.object.position.copy(to).setY(field().groundAt(to.x, to.z, to.y + 0.5)); },
    /** Puts him where it has got to. After the vehicle has moved, before he does. */
    place(dt) {
      if (!at) return; const { v, name, seat: s, step } = at, { inst } = player; if (!v.here) return seat.drop(); cars().seat(v, name, s); if (step === 'sit') { s.sit = s.own.sit; s.dip = s.own.dip ?? 0; s.lean = s.own.lean; s.feet = s.own.feet; return; }
      if (at.free) { // off it, whatever it does meanwhile
        const { from, to, q: lay, yaw } = at.free, k = Math.min(1, (at.t += dt) / SWUNG); s.p.lerpVectors(from, to, smooth(0, 1, k)); s.p.y = lerp(from.y, to.y, k * k) + 0.35 * Math.sin(Math.PI * k); s.yaw = yaw; q.setFromAxisAngle(UP, yaw); s.q.copy(lay).slerp(q, smooth(0, 0.8, k)); s.sit = at.sat * (1 - smooth(0.05, 0.6, k)); s.dip = 0.3 * Math.sin(Math.PI * k); s.lean = 0; s.feet = { L: [0.14, 0.08], R: [-0.14, -0.08] };
        at.level = 1 - smooth(0, 0.8, k); if (k < 1) return; seat.drop(); inst.object.position.copy(to).setY(field().groundAt(to.x, to.z, to.y + 0.5)); return;
      }
      const k = Math.min(1, (at.t += dt) / SWUNG), out = step === 'out', here = v.object.worldToLocal(s.p.clone()), a = at.from, b = out ? at.to : here, turn = wrap(s.yaw - v.yaw);
      s.p.lerpVectors(a, b, smooth(0, 1, k)); s.p.y = out ? lerp(a.y, b.y, smooth(0.4, 1, k)) + 0.3 * Math.sin(Math.PI * Math.min(1, k * 1.2)) : lerp(a.y, b.y, smooth(0, 0.6, k)) + 0.22 * Math.sin(Math.PI * k); s.p.applyMatrix4(v.object.matrixWorld);
      const level = out ? smooth(0.2, 1, k) : 1 - smooth(0.3, 1, k), t = out ? at.turn : at.turn + wrap(turn - at.turn) * smooth(0, 0.9, k); s.yaw = v.yaw + t; q.setFromAxisAngle(UP, s.yaw); s.q.slerp(q, level); s.sit = out ? at.sat * (1 - smooth(0.05, 0.6, k)) : s.own.sit * smooth(0.35, 1, k); s.dip = 0.16 * Math.sin(Math.PI * k); s.lean = lerp(0.24 * Math.sin(Math.PI * k), s.own.lean, out ? 1 - k : k); s.feet = !out && k > 0.7 ? s.own.feet : { L: [0.14, 0.08], R: [-0.14, -0.08] };
      if (k < 1) return; if (!out) return void (at.step = 'sit'); const to = s.p.clone(); seat.drop(); inst.object.position.copy(to).setY(field().groundAt(to.x, to.z, to.y + 0.5));
    },
  };
  return seat;
}

/** seat: from createSeat. squad(), combat, sound, feel: see fight.js. */
export function createDrive({ player, seat, field, squad, combat, sound, feel }) {
  let on = null, back = null, since = 9, quits = false, stick = [0, 0], feet = 0, loud = 0, yaw = 0, pitch = 0; const own = new THREE.Vector3(), dir = new THREE.Vector3(), hit = new Map(), turned = { yaw: 0, pitch: 0, fresh: false }; // feet: the pedals of a controller, 1 to -1. quits: he wants to get out, as soon as it stands
  const cars = () => field()?.vehicles?.his ?? [], fine = (v) => v.here && !v.wreck && !v.dead && !v.driver;
  /** He leaves the wheel: it stops by itself. */
  function off() { if (!on) return; field().vehicles.man(on, null); on = null; quits = false; stick = [0, 0]; feet = 0; since = 0; const { inst } = player; if (inst && player.alive && back && back !== 'none') inst.set('weapon', back); back = null; }
  /** Those in the way of it. */
  function trample(dt) {
    for (const [m, t] of hit) if (t <= dt) hit.delete(m); else hit.set(m, t - dt); const fast = Math.abs(on.v); if (fast < RAM.from || on.over) return; const s = Math.sign(on.v);
    for (const m of squad()?.men ?? []) {
      if (!m.alive || m.ride || hit.has(m)) continue; const at = m.inst.object.position; if (Math.abs(at.x - on.p.x) + Math.abs(at.z - on.p.z) > 5) continue; on.object.worldToLocal(own.copy(at)); if (Math.abs(own.x) > on.at.half + 0.28 || own.z > on.nose + 0.4 || own.z < -on.tail - 0.4 || own.y > 1.2 || own.y < -1.4) continue;
      hit.set(m, RAM.every); dir.set(Math.sin(on.yaw) * s + Math.cos(on.yaw) * Math.sign(own.x) * 0.35, 0, Math.cos(on.yaw) * s - Math.sin(on.yaw) * Math.sign(own.x) * 0.35).normalize(); m.hurt((fast - 1) * RAM.harm, dir.clone(), player, clamp(fast / 16), { by: 'ram' }); combat.hear('body-fall', at, { vol: 1 }); feel(0.7, 120); on.v *= 0.93; on.sway.vx += 0.12;
    }
  }
  return {
    get on() { return on; }, get since() { return since; }, get quits() { return quits; }, /** How far it has turned since the last frame, and tipped, radians. */ turned,
    /** The one he could get into from where he stands. */
    near() { const { inst } = player; if (on || seat.at || since < 0.6 || !inst || !player.alive) return null; const at = inst.object.position; for (const v of cars()) { if (!fine(v) || Math.abs(v.v) > STILL) continue; if (v.over) { if (!v.righting && !v.w && !v.up && Math.hypot(at.x - v.stray.x, at.z - v.stray.z) < 2.5) return v; continue; } v.object.worldToLocal(own.copy(at)); if (v.righting) continue; if (Math.abs(own.y) < 1.4 && Math.hypot(Math.max(0, Math.abs(own.x) - v.at.half), Math.max(0, own.z - v.nose, -own.z - v.tail)) < REACH) return v; } return null; },
    take(v) { const { inst } = player; on = v; back = inst.wanted ?? inst.weapon; inst.set('weapon', 'none'); inst.gait.go(0, 0); quits = false; stick = [0, 0]; feet = 0; since = loud = 0; yaw = v.yaw; pitch = v.pitch; turned.fresh = true; hit.clear(); field().vehicles.man(v, player); seat.take(v, 'driver'); },
    /** He would like to get out: it brakes, and as soon as it stands he does. Giving gas again calls that off. */
    leave() { if (on) quits = true; },
    /** A stick, or a finger: right and up, as for walking. */ push(right, up) { const k = (a, dead) => Math.sign(a) * clamp((Math.abs(a) - dead) / (FULL - dead)); stick = [Math.sign(right) * Math.abs(k(right, 0.04)) ** 1.35, k(up, 0.12)]; if (stick[1] > 0.3) quits = false; },
    /** Keys, all or nothing. */ keys(right, up) { stick = [right, up]; if (up > 0) quits = false; }, jump() { if (on) quits = true; },
    /** What a controller's triggers say, 0 to 1. */ pedals(gas, brake) { feet = gas - brake; if (on && gas > 0.3) quits = false; },
    reset() { if (back && back !== 'none' && player.inst?.wanted === 'none') player.inst.set('weapon', back); back = null; if (on) { on.driver = null; on = null; } seat.drop(); quits = false; stick = [0, 0]; feet = 0; since = 9; hit.clear(); turned.yaw = turned.pitch = 0; },
    /** The wheel, before it moves; and then him, after. */
    steer() { if (!on) return; const w = on.wheel, sits = seat.sits; w.turn = sits ? -clamp(stick[0], -1, 1) : 0; w.gas = sits ? clamp(stick[1] + feet, -1, 1) : 0; w.halt = quits || !sits; },
    update(dt) {
      since += dt; turned.yaw = turned.pitch = 0; if (!on) return; const { vehicles } = field(); if (!player.alive || on.wreck || !seat.at) { const v = on; off(); if (seat.at) { if (v.wreck) seat.thrown(); else seat.leave(); } return; }
      turned.yaw = wrap(on.yaw - yaw); turned.pitch = on.pitch - pitch; yaw = on.yaw; pitch = on.pitch; player.inst.work(seat.sits ? vehicles.hands(on, 'driver') : null); trample(dt);
      if (on.over && (Math.abs(on.phi) > 1.75 || on.face > 0)) { off(); if (seat.at) seat.leave(); return; }
      if (on.bumped > 1.5) { feel(clamp(on.bumped / 9, 0.2, 1), 60 + 14 * on.bumped); combat.rock(on.p, clamp(on.bumped / 10) * 0.7); } on.bumped = 0;
      if ((loud -= dt) < 0) { loud = 0.7; squad()?.rouse(on.p, NOISE[0] + NOISE[1] * Math.abs(on.v), 'engine'); }
      if (quits && seat.sits && Math.abs(on.v) < STILL && !on.up) { off(); seat.leave(); }
    },
  };
}
