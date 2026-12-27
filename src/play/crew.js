// Working a heavy weapon (see ../assets/heavy.js): stepping up to it, laying it, firing it, and stepping away.
// The howitzer follows his eyes, as fast as its wheels can be cranked. The mortar is laid by hand: the movement keys turn it and set the range, and he can look about meanwhile. The machine gun goes where he looks, all the way round, and he walks round behind it. So does the one on a jeep, which he climbs up to (see drive.js).
import * as THREE from 'three';
import { clamp } from '../kit/noise.js';
import { thrownAt } from '../assets/combat.js';

const REACH = 1.5, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // REACH: how near he has to be to where its gunner stands, m
const CRANK = { howitzer: [0.4, 0.24], mortar: [0.42, 0.5] }; // how fast it can be turned, and tipped, rad/s
const PACE = [17, 0.4]; // the mortar's range and bearing with the keys or the stick all the way over, m/s and rad/s. A walk is less than half of that

/** player, combat, field(): see fight.js. seat: from createSeat. look(): what his sight is on, { point }, or null. feel, sound: as there. endless(): whether rounds never run out. shot(from, dir): a machine gun has just let one go. dry(): he has pulled the trigger of one with nothing in it. */
export function createCrew({ player, seat, combat, field, look, sound, feel, endless = () => false, shot = () => {}, dry = () => {} }) {
  let on = null, cool = 0, wait = 0, since = 9, back = null, pull = false, push = [0, 0], range = 60, bearing = 0, ease = 0, check = 0, crank = 0, off = 0, heat = 0, told = false; // heat: how long the machine gun has been going, 0 to 1. told: he knows it is empty. back: the gun he had in his hands
  const land = new THREE.Vector3(), to = new THREE.Vector3(), out = { last: null, shot: null }; let clear = false, steady = false; // land: where a round would come down as it is laid. clear: whether that is known. steady: it is laid where he wants it
  const heads = () => { const f = field(), on = f?.vehicles?.mounts ?? []; return on.length ? [...(f.heavy?.list ?? []), ...on] : f?.heavy?.list ?? []; }, pivot = (h) => new THREE.Vector3(h.p.x, h.p.y + h.hub, h.p.z);
  /** How it has to be laid to come down at a place: { bearing, lift }. */
  function lay(h, p) { const from = pivot(h), v = thrownAt(from, p, h.gun.speed, h.gun.high); return { bearing: clamp(wrap(Math.atan2(v.x, v.z) - h.yaw), -h.gun.wide, h.gun.wide), lift: clamp(Math.asin(v.y / h.gun.speed), -0.1, 1.5) }; }
  /** Where he is laying the mortar: that far off, that way, on the ground. */
  function mark(h) { const a = h.yaw + bearing, x = h.p.x + Math.sin(a) * range, z = h.p.z + Math.cos(a) * range; return to.set(x, field().groundAt(x, z), z); }
  function man(h) {
    const { inst } = player; on = h; h.owner = player; h.open(true); back = inst.wanted ?? inst.weapon; inst.set('weapon', 'none'); inst.aimAt(null); inst.gait.go(0, 0); cool = 0.5; since = off = 0; pull = false; push = [0, 0]; out.last = out.shot = null; clear = false; heat = 0; told = false; bearing = h.bearing; range = h.range ?? 60; ease = 0; sound?.play('crank', h.p); if (h.car) seat.take(h.car, 'gunner');
  }
  function leave() {
    if (!on) return; const { inst } = player; on.owner = null; on.open(false); on.range = range; if (on.car) { if (!player.alive) seat.drop(); else if (on.car.wreck) seat.thrown(); else seat.leave(); } on = null; pull = false; wait = 0; inst?.work(null); if (inst && player.alive) { inst.gait.watch = null; if (back && back !== 'none') inst.set('weapon', back); } since = 0;
  }
  function fire() {
    const h = on, { gun } = h, { from } = h.muzzle(), goal = gun.high ? mark(h).clone() : null, v = goal ? thrownAt(from, goal, gun.speed, true) : h.muzzle().dir.multiplyScalar(gun.speed), k = (gun.stray * (goal ? range : land.distanceTo(h.p))) / 100;
    // It never comes down twice in quite the same place
    if (goal) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * k; v.copy(thrownAt(from, goal.add(new THREE.Vector3(Math.cos(a) * d, 0, Math.sin(a) * d)), gun.speed, true)); } else v.applyAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * 0.012);
    out.shot = combat.shell(player, from, v, gun, { name: h.kind === 'mortar' ? 'mortar' : 'shell' }); h.fired(); if (!endless()) h.shells--; cool = gun.every; feel(h.kind === 'mortar' ? 0.5 : 1, h.kind === 'mortar' ? 120 : 260); if (h.kind === 'howitzer') { sound?.play('breech', h.p, { delay: 1.3 }); combat.rock(h.p, 0.8); }
  }
  /** The machine gun: it follows his eyes as fast as so much iron can be swung about, and fires for as long as he holds the trigger. */
  function rattle(h, dt, near) {
    const { gun } = h, on2 = look(), hub = pivot(h), rate = 1 - Math.exp(-dt * 15), turn = (a, most) => clamp(a * rate, -most * dt, most * dt); heat = Math.max(0, heat - dt * (pull && h.shells ? 0 : 1.4)); let left = 0, up = 0;
    if (on2) { to.copy(on2.point).sub(hub); const flat = Math.hypot(to.x, to.z), far = to.length(); if (h.toward) { const [a, b] = h.toward(on2.point); left = a - h.bearing; up = b - h.lift; } else { left = wrap(Math.atan2(to.x, to.z) - h.yaw - h.bearing); up = clamp(Math.atan2(to.y, flat) - Math.asin(Math.min(0.5, h.bore / far)), -0.55, 0.6) - h.lift; } land.copy(on2.point); }
    h.lay(h.bearing + turn(left, gun.quick[0] * ease), h.lift + turn(up, gun.quick[1] * ease)); steady = Math.abs(left) < 0.05 && Math.abs(up) < 0.05;
    if (!pull) told = false; if (!pull || cool > 0 || !near) return; if (!(h.shells > 0 || endless())) { if (!told) { told = true; dry(); sound?.play('empty'); } return; }
    const { from, dir } = h.muzzle(); combat.mounted(player, from, dir, gun, { shaky: gun.climb * heat, haze: 0.45 }); heat = Math.min(1, heat + 0.1); h.fired(); if (!endless()) h.shells--; cool = gun.every + Math.max(cool, -dt); feel(0.4, 60); combat.rock(h.p, 0.24); shot(from, dir); // late by up to a frame, it makes that up with the next, and so keeps its beat
  }
  return {
    get on() { return on; }, get heat() { return heat; }, get since() { return since; }, get cool() { return cool; }, get range() { return range; }, land, get known() { return clear; }, get steady() { return steady; }, out,
    /** Which way it points, as on a compass, degrees. */
    get way() { return on ? ((Math.PI - on.yaw - on.bearing) * 180 / Math.PI + 720) % 360 : 0; },
    /** The one he is standing at, if he could work it. */
    near() { const { inst } = player; if (on || seat.at || !inst || !player.alive || since < 0.6) return null; const p = inst.object.position; for (const h of heads()) { if (h.broken || h.taken?.alive || (h.gun.auto && !h.shells && !endless())) continue; const s = h.seat(); if (Math.hypot(s.x - p.x, s.z - p.z) < REACH && Math.abs(p.y - h.p.y) < 1.6) return h; } return null; },
    man, leave, fire(down) { pull = down; }, push(right, up) { push = [right, up]; },
    reset() { if (back && back !== 'none' && player.inst?.wanted === 'none') player.inst.set('weapon', back); back = null; if (on) { on.owner = null; on.open(false); on = null; player.inst?.work(null); } since = 9; cool = wait = 0; pull = false; out.last = out.shot = null; for (const h of heads()) h.range = undefined; },
    update(dt) {
      since += dt; cool -= dt; if (out.shot && !combat.grenades.includes(out.shot)) { out.last = out.shot.p.clone(); out.shot = null; } if (!on) return; const h = on, { inst } = player, { gun } = h;
      if (h.broken || !player.alive) return leave(); if (h.car) { if (!seat.at) return leave(); inst.work(seat.sits ? h.grip() : null); if (seat.sits) ease = Math.min(1, ease + dt * 2); return rattle(h, dt, seat.sits); }
      // Up to its side, and along with it as it turns, facing the way it points
      const s = h.seat(), p = inst.object.position, dx = s.x - p.x, dz = s.z - p.z, d = Math.hypot(dx, dz); off = d > 0.75 ? off + dt : 0; // off: how long he has been knocked away from it, with something in between
      if (d > 2.2 || off > 1.2) return leave();
      const quick = h.gun.auto; inst.gait.watch = inst.view ? null : s.yaw; if (d > (quick ? 0.05 : 0.13)) { const v = Math.min(quick ? 3.4 : 1.5, d * (quick ? 9 : 4)) / d; inst.gait.go(dx * v, dz * v); } else inst.gait.go(0, 0); inst.work(d < (quick ? 0.6 : 0.4) ? h.grip() : null); if (quick) { ease = Math.min(1, ease + dt * 2); return rattle(h, dt, d < 0.6); }
      const [turn, tip] = CRANK[h.kind]; let want;
      if (gun.high) {
        const [r, u] = push, was = range; bearing = clamp(bearing - r * Math.abs(r) ** 0.25 * PACE[1] * dt, -gun.wide, gun.wide); range = clamp(range + u * Math.abs(u) ** 0.25 * PACE[0] * dt, gun.near, gun.far); want = lay(h, mark(h)); if (r || u) { crank -= dt; if (crank < 0) { crank = 0.9; sound?.play('crank', h.p, { vol: was === range && !r ? 0.4 : 1 }); } }
        land.copy(to); clear = true;
      } else {
        const on2 = look(); if (on2) { to.copy(on2.point); if (to.distanceTo(h.p) > gun.far || !on2.what) { const a = Math.atan2(to.x - h.p.x, to.z - h.p.z); to.set(h.p.x + Math.sin(a) * gun.far, 0, h.p.z + Math.cos(a) * gun.far); to.y = field().groundAt(to.x, to.z); } } want = lay(h, to);
        if (Math.abs(want.bearing - h.bearing) > 0.05) { crank -= dt; if (crank < 0) { crank = 0.9; sound?.play('crank', h.p); } }
      }
      const step = (a, b, m) => a + clamp(b - a, -m, m); ease = Math.min(1, ease + dt * 1.4); h.lay(step(h.bearing, want.bearing, turn * dt * ease * (gun.high ? 3 : 1)), step(h.lift, want.lift, tip * dt * ease)); steady = Math.abs(want.bearing - h.bearing) < 0.006 && Math.abs(want.lift - h.lift) < 0.006;
      if (!gun.high && (check -= dt) < 0) { check = 0.08; const { from, dir } = h.muzzle(); land.lerp(combat.foresee(from, dir.multiplyScalar(gun.speed), gun).land, clear ? 0.7 : 1); clear = true; }
      if (wait > 0) { if ((wait -= dt) <= 0) fire(); } else if (pull && cool <= 0 && d < 0.75) { if (h.shells > 0 || endless()) { if (gun.wait) { wait = gun.wait; sound?.play('stow', h.p, { vol: 0.8 }); } else fire(); } else { cool = 0.6; sound?.play('empty'); } }
    },
  };
}
