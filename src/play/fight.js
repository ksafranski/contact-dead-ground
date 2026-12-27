// The player's side of a fight: what the sight is on, pulling the trigger, health, and the marks on screen.
import * as THREE from 'three';
import { clamp } from '../kit/noise.js';
import { createCombat, GUNS, lobFor, sureOf } from '../assets/combat.js';
import { SLAM } from '../assets/characters.js';
import { createLoose } from '../assets/loose.js';
import { createCrew } from './crew.js';
import { createDrive, createSeat } from './drive.js';
import { createSpoils } from './spoils.js';

/**
 * Slamming the side of his gun into somebody (or his fist, with no gun out). reach: how near they have to be for it to land, m from chest to chest. touch: how near he would like them; while he is still closing in, it waits a moment for that. lunge: from how far off he steps in to meet them, how close he
 * comes, and how fast at most, m/s. wide: radians to either side. harm, and to somebody who had no idea. shove, stagger: how fast it sends them back, m/s, and how hard it rocks them. every: seconds between them.
 */
const CHECK = { reach: 1.75, touch: 1.02, lunge: { from: 2.8, to: 0.86, fast: 5.9 }, wide: 0.8, harm: 36, sneak: 120, shove: 3, stagger: 1.8, every: 0.7 }, TOSS = 1.15; // TOSS: seconds between grenades
const NEAR = 1.7, AGAIN = 2.5; // how close he has to be to a gun on the ground to pick it up, m; and how long after he drops one before he is offered it again, s
const POCKETS = 3, REACH = 1.9, STORE = 1.6, SPARE = 20; // POCKETS: how many grenades he can carry. REACH: how near he has to pass to a fallen raider, or his gun, to take what rounds and grenades he can use, m. STORE: the same for a box of them. SPARE: rounds for the assault rifle that every raider has in his pouches, though none of them carries one
const KICK = { handgun: [0.25, 60], rifle: [0.3, 45], shotgun: [0.55, 110], sniper: [0.75, 110], launcher: [0.55, 110], rocket: [0.8, 170] }; // what the controller feels of a shot: how hard, and for how long, ms
const SHIELD = 100, HEALTH = 60, WAIT = 4, REFILL = 38, LOWER = 1.1; // seconds unhurt before the shield refills, points per second, seconds before the gun comes down

/**
 * sight(): { from, dir, start, held, first (through his eyes), scope (0 to 1: through the sniper rifle's scope) } while the playing camera is on (see chase.js), else null.
 * over(): it has been decided, and nothing hurts him any more. hurrying(): is he meant to be running? faces: what a ball at a point is up against (see kit/world.js). onTake(id): he has picked up a gun. onLost(what): the raiders have got hold of something: a gun off the ground, or a big one. makeGun(id): one to leave lying about.
 */
export function createFight({ renderer, scene, camera, groundAt, faces, field, squad, sight, hurrying, onDown, onTake = () => {}, onLost = () => {}, makeGun, say, sound = null, feel = () => {}, over = () => false }) {
  const $ = (id) => document.getElementById(id), cross = $('sight'), hurt = $('hurt'), blow = { from: 0, age: 9 }; // blow: which way the last hit came from
  const player = {
    inst: null, side: 'player', car: null, alive: true, shield: SHIELD, health: HEALTH, safe: 9,
    hurt(damage, dir, by, blast = 0) {
      if (over()) return; this.safe = 0; blow.from = Math.atan2(-dir.x, -dir.z); blow.age = 0; feel(clamp(damage / 50, 0.2, 0.9), 140); red = Math.min(1, red + damage / 45);
      const past = Math.max(0, damage - this.shield), had = this.shield; this.shield = Math.max(0, this.shield - damage); this.health -= past; worst = Math.min(worst, Math.max(0, this.health / HEALTH)); sound?.stop('shield-up');
      if (had > 0) sound?.play(this.shield ? 'shield-hit' : 'shield-down', null, { vol: clamp(0.45 + damage / 40) }); if (past > 0 && this.health > 0) sound?.play('hurt', null, { vol: clamp(0.5 + past / 40) });
      if (this.health > 0) return this.inst.jolt(dir, clamp(damage / 60, 0.12, 0.8));
      this.alive = false; held = false; shot = volley = 0; sound?.play('dying');
      seat.drop(); const push = dir.clone().setY(0).normalize().multiplyScalar(1 + blast * 2.6); push.y = 0.2 + blast * 2.4;
      this.inst.gait.go(0, 0); this.inst.fall(push);
    },
  };
  const people = () => [...(player.inst ? [player] : []), ...(squad()?.men ?? [])];
  const combat = createCombat({ renderer, groundAt, field, people, sound, heard: (p, by) => { if (by.side === 'player') squad()?.rouse(p, 15); }, struck: (p, dir, by, who) => { if (by.side === 'player') squad()?.struck(p, dir, who); }, shake: (p, k) => { loose.shove(p, k); squad()?.shook(p); } }); scene.add(combat.object);
  const loose = createLoose({ faces, knock: (p, speed) => combat.dropped(p, speed) }); scene.add(loose.object);
  const spoils = createSpoils({ player, loose, combat, field, squad, sound, taken: (what) => onLost(what) });
  const seat = createSeat({ player, field }), drive = createDrive({ player, seat, field, squad, combat, sound, feel });
  const crew = createCrew({ player, seat, combat, field, sound, feel, look: () => { const s = sight(); return s && look(s); }, endless: () => load.endless, dry: () => { dry.gun = 0; }, shot: (from, dir) => { spent++; const on = look(sight() ?? { from, dir, start: 0 }); noticed(on, from, dir); } });
  let offer = null, want = null; // the heavy weapon he is standing at, as { heavy }, the jeep, as { car }, or as { over } if it lies on its side, or the gun on the ground he could have: { id, gun } or, off a fallen raider, { id, man }; and the one he has asked for
  // What he has left: rounds for each gun, by id, and grenades. dry: seconds since he last pulled the trigger on an empty gun, or reached for a grenade he hasn't got. news: what he has just been given, as [gun or 'grenade', how many]
  const rounds = {}, taken = new Map(), news = { got: [], age: 9 }, dry = { gun: 9, bombs: 9 }; let bombs = POCKETS, clicked = false, spent = 0, lobbed = 0, worst = 1; // spent, lobbed: shots and grenades so far. worst: how low his health has been, 0 to 1
  let good = false; // the sight is on someone this gun can be counted on to hit from here
  let load = { share: 1, endless: false, rounds: null, bombs: null }; // what he sets out with: the share of all he can carry, whether it never runs out, and so many for this gun or that, by id, or so many grenades
  let due = null, rest = 0; // due: a slam of the gun or a throw asked for while his hands were busy, { what, left (seconds it is still wanted, not counting a change of weapon) }; rest: seconds before the next
  let volley = 0, from = null; // rounds still to come of the burst he has begun, and the gun it came from
  let held = false, shot = 0, idle = 9, cool = 0, red = 0, mark = 0, last = 0, wide = 0, pip = 0, foe = false, range = null; // wide: how much his last shots have thrown him off, 0 to 1; pip: seconds to the next warning; foe: the sight is on someone; range: how far off what it is on is, m

  const start = new THREE.Vector3();
  /** Shooting at the raiders, or right beside them, is what starts the fight. on: what he fired at; from there, that way. */
  function noticed(on, from, dir) { squad()?.rouse(on.point, on.who ? 3 : 6); squad()?.rouse(player.inst.object.position, 18); squad()?.heard(); squad()?.menace(from, dir, on.point.distanceTo(from)); }
  /** What the middle of the screen is on: { point, who }. */
  function look(s) {
    start.copy(s.from).addScaledVector(s.dir, s.start);
    const hit = combat.trace(start, s.dir, Math.max(110, crew.on?.gun.far ?? 0, GUNS[player.inst.weapon]?.range ?? 0), { side: 'player', extra: 0.04, but: player.car }), p = player.inst.object.position;
    // Something right at his elbow is not worth turning for
    if (Math.hypot(hit.point.x - p.x, hit.point.z - p.z) < 1.6) hit.point.copy(start).addScaledVector(s.dir, 12);
    return hit;
  }

  // ── The gun as a club ───────────────────────────────────────────────────
  const ahead = new THREE.Vector3(), aside = new THREE.Vector3(), toward = new THREE.Vector3(); let prey = null; // prey: who he is stepping in on
  /** Which way he is facing, level, and where his chest is. */
  function facing() { const s = sight(), { inst } = player, yaw = s ? Math.atan2(s.dir.x, s.dir.z) : inst.gait.heading; ahead.set(Math.sin(yaw), 0, Math.cos(yaw)); return { s, c: inst.core() }; }
  /** Whoever is nearest in front of him, within reach. */
  function before(c, reach) {
    let who = null, near = reach; for (const m of squad()?.men ?? []) { if (!m.alive) continue; const p = m.inst.core(); toward.copy(p).sub(c); const up = Math.abs(toward.y), d = toward.setY(0).length(); if (up < 1 && d < near && toward.angleTo(ahead) < CHECK.wide && combat.clear(c, p, player)) { near = d; who = m; } }
    return who && { who, d: near };
  }
  /** How much there is in front of his chest before the gun would meet somebody, or a wall anywhere along it, m. */
  function space() {
    const { s, c } = facing(), hit = before(c, 2), from = s?.first ? s.from : c, off = (from.x - c.x) * ahead.x + (from.z - c.z) * ahead.z, wall = []; // wall: how far ahead it is before him, and somewhat to his left
    for (const k of [0, 0.75]) { aside.set(ahead.x + ahead.z * k, 0, ahead.z - ahead.x * k).normalize(); const w = combat.trace(from, aside, 1.1, { bodies: false }), z = w.t * aside.dot(ahead); wall.push(w.what ? { z, x: z * k } : null); }
    const [mid, left] = wall, end = left && mid ? Math.min(mid.z, mid.z + ((left.z - mid.z) / left.x) * 0.6) : Math.min(mid?.z ?? Infinity, left?.z ?? Infinity); // end: at the end of the barrel, if the wall runs on
    return Math.min(hit ? hit.d - 0.2 : Infinity, off + end);
  }
  /** It lands: on whoever is in front of him, or on whatever he is standing against. Says whether it met anything, or null if he is still on his way in to somebody. */
  function landed(p, last) {
    const { s, c } = facing(), hit = before(c, CHECK.reach), armed = player.inst.acting === 'check'; if (prey?.alive && !last && !(hit?.d < CHECK.touch)) return null; prey = null;
    if (hit) {
      const { who } = hit, to = who.inst.core().sub(c).setY(0).normalize(), { vel } = player.inst.gait, on = vel.x * to.x + vel.y * to.z - 0.4; if (on > 0) { vel.x -= to.x * on; vel.y -= to.z * on; } // the blow stops him
      const at = who.inst.core().addScaledVector(to, -0.2); at.y += 0.12;
      const sneak = !who.alert && who.health === who.most; combat.hear(armed ? 'check' : 'punch', at);
      combat.fx.dust(at, 0.16, [0.3, 0.27, 0.24], to.clone().negate()); combat.rock(at, armed ? 0.42 : 0.25); feel(armed ? 0.9 : 0.75, 120); player.inst.jolt(to, armed ? -0.16 : -0.08);
      who.hurt(sneak ? CHECK.sneak : CHECK.harm, to, player, 0.1, { by: 'check' }); who.next = Math.max(who.next, 0.9); if (who.alive) { who.inst.jolt(to, CHECK.stagger); who.inst.gait.vel.x += to.x * CHECK.shove; who.inst.gait.vel.y += to.z * CHECK.shove; } squad()?.rouse(at, who.alive ? 6 : 2.5); return true;
    }
    const from = s?.first ? s.from : c, wall = combat.trace(from, s?.first ? s.dir : ahead, 0.92, { bodies: false }); if (!wall.what || (wall.what === 'ground' && wall.normal.y > 0.8)) return false;
    const { solid } = wall, { point } = wall; combat.hear(solid?.barrel || solid?.metal ? 'drum-knock' : solid?.wood ? 'hit-wood' : armed ? 'stone-knock' : 'punch', point, { vol: solid?.wood ? 0.5 : 0.7 }); if (armed && !solid?.barrel && !solid?.metal) combat.hear('frag-knock', point, { vol: 0.8, pitch: 0.75 });
    if (solid && !solid.barrel && !solid.metal) combat.fx.dust(point, 0.22, solid.wood ? [0.36, 0.29, 0.2] : undefined, wall.normal); combat.rock(point, 0.32); feel(0.6, 90); if (solid?.board) field()?.boards.chip(solid.board, point, wall.normal.clone().negate(), armed ? 60 : 25); return true;
  }
  /** On the way in he steps up to the man he is going for, if he was a little too far off. */
  function stepIn() {
    if (!prey) return; const { inst } = player, { gait } = inst; if (!inst.acting || !prey.alive || gait.airborne || gait.climb) return void (prey = null);
    const { c } = facing(); toward.copy(prey.inst.core()).sub(c).setY(0); const d = toward.length(), { to, fast } = CHECK.lunge; toward.divideScalar(d || 1);
    const v = Math.min(fast, (d - to) * 9), now = gait.vel.x * toward.x + gait.vel.y * toward.z; if (v > now) { gait.vel.x += toward.x * (v - now) * 0.5; gait.vel.y += toward.z * (v - now) * 0.5; }
  }
  function thrown(from) {
    lobbed++; if (!load.endless) bombs = Math.max(0, bombs - 1); const s = sight(), at = s ? look(s).point : from.clone().add(new THREE.Vector3(Math.sin(player.inst.gait.heading), 0, Math.cos(player.inst.gait.heading)).multiplyScalar(12)); feel(0.2, 60);
    const hand = combat.clear(player.inst.core(), from, player) ? from : player.inst.core(), goal = at.clone(), far = (p) => Math.hypot(p.x - goal.x, p.z - goal.z);
    // It skids on from where it comes down, so at a place on the ground he throws a little short, to have it end up there
    if (s && look(s).what === 'ground') for (let i = 0; i < 3; i++) { const { land } = combat.arc(player, hand, at); if (far(land) < 0.5 || far(land) > 8) break; at.x += (goal.x - land.x) * 0.8; at.z += (goal.z - land.z) * 0.8; at.y = groundAt(at.x, at.z); }
    combat.lob(player, hand, at);
  }
  /** What he has been asked to do besides shooting, as soon as his hands are free for it. */
  function handy(dt) {
    rest -= dt; if (!due || rest > 0) { if (due && (due.left -= dt) < 0) due = null; return; }
    const { inst } = player, lob = due.what === 'throw'; if (lob && !bombs) return void (due = null); const did = inst.act(due.what, lob ? thrown : landed, space); if (!did) { if (!inst.changing && (due.left -= dt) < 0) due = null; return; }
    due = null; rest = lob ? TOSS : CHECK.every; idle = 0; if (lob) return void sound?.play('pin', null, { delay: 0.14 });
    sound?.play('swing', null, { delay: 0.07, pitch: did === 'check' ? 0.82 : 1 }); if (did === 'check') sound?.play('gear', null, { vol: 1.6, pitch: 0.9 });
    // A pump or a bolt he had not got to yet waits its turn, and so does its sound
    const gun = GUNS[inst.weapon], ago = gun ? gun.every - cool : 9, [works, after] = inst.weapon === 'shotgun' ? ['pump', 0.32] : inst.weapon === 'sniper' ? ['bolt', 0.4] : []; if (did === 'check' && works && cool > 0 && ago < after) { sound?.stop(works); sound?.play(works, null, { delay: SLAM + after - ago }); }
    const { c } = facing(), { gait } = inst; prey = before(c, CHECK.lunge.from)?.who ?? null; if (!prey && !gait.airborne && gait.speed < 4) { gait.vel.x += ahead.x * 1.3; gait.vel.y += ahead.z * 1.3; } // he steps into it
  }

  // ── Guns on the ground ──────────────────────────────────────────────────
  const mid = new THREE.Vector3();
  /** What is still to be had from a fallen raider: { rounds (for his own gun), spare (for the assault rifle), bombs }. */
  const purse = (m) => { let p = taken.get(m); if (p?.life !== m.life) taken.set(m, p = { life: m.life, rounds: m.found || GUNS[m.post.weapon].found, spare: { rounds: SPARE }, bombs: 1 }); return p; };
  /** How many more of these he has room for: rounds for a gun he carries, or grenades. None for a gun he hasn't got. */
  const room = (id) => (id === 'grenade' ? POCKETS - bombs : player.inst.kit.includes(id) ? GUNS[id].rounds - rounds[id] : 0);
  /** Walking past, he helps himself to rounds for the guns he carries, and to grenades if he has room for them: off the fallen, from guns on the ground, and out of the boxes. */
  function gather() {
    const { inst } = player, at = inst.object.position, got = [];
    const load = (id, from) => { const n = Math.min(from.rounds, room(id)); if (n > 0) { rounds[id] += n; from.rounds -= n; got.push([id, n]); } };
    for (const m of squad()?.men ?? []) {
      if (m.alive || m.inst.down < 0.7) continue; const far = m.inst.core().distanceTo(at); if (far > REACH + 1.5 || Math.min(far, m.inst.shed?.p.distanceTo(at) ?? far) > REACH) continue; const p = purse(m);
      load(m.post.weapon, p); load('rifle', p.spare); if (p.bombs && bombs < POCKETS) { p.bombs--; bombs++; got.push(['grenade', 1]); }
    }
    for (const g of loose.list) if (g.rounds && g.t > AGAIN && g.p.distanceTo(at) < REACH) load(g.id, g);
    const boxes = field()?.ammo; if (boxes) for (const b of boxes.list) {
      if (!b.left || b.p.distanceToSquared(at) > STORE * STORE) continue; const n = Math.min(b.left, room(b.kind)); if (n <= 0 || !combat.clear(inst.core(), mid.copy(b.p).setY(b.p.y + 0.4), player)) continue; // not through a wall
      boxes.take(b, n); if (b.kind === 'grenade') bombs += n; else rounds[b.kind] += n; got.push([b.kind, n]);
    }
    if (got.length) { news.got = got; news.age = 0; sound?.play('stow', null, { vol: 0.8 }); }
  }
  /** Guns that were there before any of this: put out once the ground is in place. */
  const spares = new Map(); let laid = false;
  function lay() {
    const f = field(); if (!f || laid) return; laid = true;
    for (const { id, x, z, yaw } of f.ammo.left) {
      const object = spares.get(id) ?? makeGun(id), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, Math.PI / 2, 'YXZ')); spares.set(id, object);
      Object.assign(loose.drop({ id, object, p: new THREE.Vector3(x, f.groundAt(x, z) + 0.1, z), q }, new THREE.Vector3(), new THREE.Vector3()), { rounds: GUNS[id].found, t: AGAIN });
    }
  }
  /** The nearest one within reach that he isn't carrying already. */
  function lying() {
    const { inst } = player; if (!inst || !player.alive || !inst.armed || inst.changing || inst.gait.climb) return null; const at = inst.object.position; let best = null, near = NEAR;
    const look = (p, o) => { const d = Math.hypot(p.x - at.x, p.z - at.z); if (d < near && p.y - at.y < 1.5 && p.y - at.y > -0.8) { near = d; best = o; } };
    for (const g of loose.list) if (g.t > AGAIN && !inst.kit.includes(g.id)) look(g.p, { id: g.id, gun: g });
    for (const m of squad()?.men ?? []) { if (m.alive || m.inst.down < 0.7 || m.inst.core().distanceTo(at) > 5) continue; const g = m.inst.shed; if (g && !inst.kit.includes(g.id)) look(mid.set(0, 0.06, 0.15).applyQuaternion(g.q).add(g.p), { id: g.id, man: m }); }
    return best;
  }
  /** Down for it, and what he had goes on the ground instead. */
  function pickUp({ gun, man }) {
    const { inst } = player, at = man ? man.inst.shed : loose.where(gun); if (!at) return; const left = inst.take(at.id, at.p, at.q); rounds[at.id] = man ? purse(man).rounds : gun.rounds ?? GUNS[at.id].found; if (man) { purse(man).rounds = 0; man.inst.strip(); } else loose.remove(gun);
    const a = inst.view?.yaw ?? inst.gait.heading, s = Math.sin(a), c = Math.cos(a), { vel } = inst.gait; // out to his right and a little ahead
    const spare = rounds[left.id]; loose.drop(left, new THREE.Vector3(vel.x * 0.7 + 0.5 * s - 0.9 * c, 0.5, vel.y * 0.7 + 0.5 * c + 0.9 * s), new THREE.Vector3(1.1 * c + 1.6 * s, 0.9, 1.6 * c - 1.1 * s)).rounds = spare; cool = 0; idle = 0; feel(0.25, 70); onTake(at.id);
  }

  /** Down low he holds a gun steadier: how much less it strays from the hip. */
  const low = () => 1 - 0.35 * (player.inst?.gait.ducked ?? 0);
  /** How far his next shot may stray on top of what the gun itself does, radians. */
  const astray = (gun, s) => (gun.hip ?? 0) * low() * (s.first ? 1 - player.inst.view.steady : 0.35) + (volley && gun.climb ? gun.climb * (gun.burst - volley) : 0);
  function update(dt, height) {
    const { inst } = player, s = inst && player.alive ? sight() : null;
    if (inst?.acting !== 'check') cool -= dt; idle += dt; news.age += dt; dry.gun += dt; dry.bombs += dt; blow.age += dt; mark -= dt; shot -= dt; red *= Math.exp(-dt * 2.5); wide *= Math.exp(-dt * 7);
    let on = null, lined = false; crew.update(dt); drive.update(dt); const busy = crew.on || seat.at;
    if (inst) { const { gait } = inst; if (busy || !player.alive || gait.climb || hurrying()) gait.prowl = false; gait.duck = gait.prowl ? 1 : 0; } // he stands up to run, to climb and to get at anything
    if (inst && player.alive) {
      if (!busy) { handy(dt); stepIn(); } squad()?.crowd(inst.acting === 'check', dt); if (want && !inst.acting && !inst.changing) { pickUp(want); want = null; } { const h = want ? null : crew.near(), v = want || h ? null : drive.near(); offer = want || busy ? null : h ? { heavy: h } : v ? (v.over ? { over: v } : { car: v }) : lying(); } inst.bare?.('rocket', !(rounds.rocket > 0)); if (!inst.acting && !busy) gather(); if (inst.acting || inst.weapon !== from) volley = 0; const pull = held || shot > 0 || volley > 0; if (pull) idle = 0;
      if (s) on = look(s);
      // Mouse in hand, he keeps the weapon on the sight, except at a run. Otherwise he only raises it to fire
      const shoot = () => {
        lined = inst.ready();
        const gun = GUNS[inst.weapon]; if (!pull || cool > 0 || !lined) return; if (!(rounds[inst.weapon] > 0)) { shot = volley = 0; if (!clicked) { clicked = true; dry.gun = 0; sound?.play('empty'); } return; }
        if (!combat.fire(player, on.point, { shaky: astray(gun, s), haze: 1 - Math.max(0.8 * (s.scope ?? 0), s.first ? 0.6 * inst.view.steady : 0) })) return;
        const late = Math.max(cool, -dt); volley = gun.burst ? (volley || gun.burst) - 1 : 0; from = inst.weapon; // late: how long ago it was due, so that a burst keeps its pace whatever the frame rate
        spent++; if (!load.endless) rounds[inst.weapon]--; cool = volley ? gun.every + late : gun.burst ? gun.pause : gun.every; shot = 0; wide = gun.burst ? Math.min(1, wide + 0.4) : 1; feel(...(KICK[inst.weapon] ?? KICK.shotgun));
        const c = inst.core(); if (gun.speed) { squad()?.rouse(on.point, on.who ? 3 : 6); squad()?.rouse(inst.object.position, 18); squad()?.heard(); } else noticed(on, c, on.point.clone().sub(c).normalize());
      };
      if (busy) { if (inst.view) Object.assign(inst.view, { low: false, lob: 0, block: 0 }); idle = LOWER; }
      else if (on && s.first) {
        // Through his eyes the weapon follows the view by itself; it only has to come up, and stay out of walls
        const p = inst.object.position, { view } = inst, ahead = combat.trace(s.from, s.dir, 1.3, { bodies: false }).t;
        view.low = hurrying() && idle > LOWER * 0.7; view.lob = lobFor(inst.weapon, Math.hypot(on.point.x - p.x, on.point.z - p.z)); view.block += (clamp((0.95 - ahead) / 0.5) - view.block) * (1 - Math.exp(-dt * 12));
        shoot();
      } else if (on && (idle < LOWER || (s.held && !hurrying()))) {
        const p = inst.object.position; inst.aimAt(on.point, { lob: lobFor(inst.weapon, Math.hypot(on.point.x - p.x, on.point.z - p.z)) });
        shoot();
      } else inst.aimAt(null);
      squad()?.eyed(on?.who ?? null, dt, s?.dir);
      const back = player.safe <= WAIT; player.safe += dt; pip -= dt;
      if (back && player.shield < SHIELD * 0.25 && player.safe > 0.5) { if (pip <= 0) { sound?.play('warning'); pip = 1.1; } } else pip = 0;
      if (back && player.safe > WAIT && player.shield < SHIELD) sound?.play('shield-up', null, { vol: 0.5 + 0.5 * (1 - player.shield / SHIELD) });
      if (player.safe > WAIT) { player.shield = Math.min(SHIELD, player.shield + REFILL * dt); player.health = Math.min(HEALTH, player.health + REFILL * dt); }
    } else { offer = want = null; crew.leave(); seat.drop(); if (inst && inst.down > 3.6) onDown(); }
    lay(); loose.update(dt); spoils.update(dt);
    combat.update(dt, camera, height);
    const sum = squad()?.men.reduce((n, m) => n + m.health, 0) ?? 0; if (sum < last) mark = 0.16; last = sum; // something of his just hit

    // On screen
    foe = !!s && !!on?.who; range = on?.what ? on.point.distanceTo(s.from) : null; const manned = crew.on?.gun.auto ? crew.on.gun : null, gun = manned ?? GUNS[inst?.weapon]; good = foe && range <= (crew.on ? crew.on.gun.sure ?? 0 : sureOf(inst.weapon, s.first ? inst.view.steady : 0.35)); cross.hidden = !s || s.scope > 0.5 || (!!seat.at && !crew.on); cross.classList.toggle('low', !!s?.first && !crew.on && (inst.view.low || inst.view.block > 0.6));
    if (s) { cross.classList.toggle('foe', good); cross.classList.toggle('hit', mark > 0); cross.classList.toggle('wait', manned ? !crew.steady : crew.on ? crew.cool > 0 : s.held && !lined); cross.dataset.gun = crew.on?.kind ?? inst.weapon; // each gun has a marker of its own, as wide as its shots really go: see hud.css
      const stray = gun ? (gun.spread + (manned ? gun.climb * crew.heat : (gun.hip ?? 0) * low() * (s.first ? 1 - inst.view.steady : 0.35))) * 1.5 : 0, px = innerHeight / 2 / Math.tan((camera.fov * Math.PI) / 360); cross.style.setProperty('--gap', `${(Math.max(5, Math.tan(stray) * px) + wide * (gun?.pellets > 1 ? 12 : 8)).toFixed(1)}px`); cross.style.setProperty('--up', (s.first ? inst.view.steady : 0).toFixed(2)); }
    hurt.style.opacity = red.toFixed(3);
  }
  /** Everything he can carry. */
  const stock = () => { for (const id in GUNS) rounds[id] = load.rounds?.[id] ?? Math.max(1, Math.round(GUNS[id].rounds * load.share)); bombs = load.bombs ?? Math.round(POCKETS * load.share); taken.clear(); news.age = dry.gun = dry.bombs = 9; };
  function reset() { stock(); spent = lobbed = 0; worst = 1; Object.assign(player, { alive: true, shield: SHIELD, health: HEALTH, safe: 9 }); held = false; volley = 0; due = null; rest = 0; idle = blow.age = 9; shot = cool = red = mark = last = 0; player.inst?.aimAt(null); crew.reset(); drive.reset(); combat.reset(); loose.clear(); spoils.reset(); laid = false; offer = want = null; }
  return {
    /** What he does with a heavy weapon: see crew.js. */
    player, combat, loose, crew, /** What they may take over: see spoils.js. */ spoils, /** At the wheel of a jeep: see drive.js. */ drive, update, reset,
    /** The vehicles go on, and he with the one he is in. Before he and the raiders are moved. */
    ride(dt) { drive.steer(); field()?.vehicles.update(dt, camera.position); seat.place(dt); },
    /** How far his head goes over with what he rides in, looking that way, radians. */ tilt: (yaw) => seat.tilt(yaw), blow, most: { shield: SHIELD, health: HEALTH },
    /** Whether the sight is on someone; whether he is near enough for the gun in hand (good); and how far off whatever it is on is, m. */
    get onFoe() { return foe; }, get good() { return good; }, get range() { return range; },
    /** The gun on the ground he could pick up, as { id }, or null. take(): does so, dropping the one in hand. Says whether there was one. */
    get offer() { return offer; }, take() { if (crew.on) { crew.leave(); return true; } if (drive.on) { drive.leave(); return true; } if (seat.at) return true; if (!offer) return false; if (offer.heavy) { crew.man(offer.heavy); held = false; offer = null; return true; } if (offer.over) { field().vehicles.right(offer.over); offer = null; return true; } if (offer.car) { drive.take(offer.car); held = false; due = null; offer = null; return true; } want = offer; offer = null; return true; }, attach(inst) { player.inst = inst; reset(); },
    /** Down on one knee, or up again. */
    crouch() { const { inst } = player; if (!player.alive || !inst || crew.on || seat.at || inst.gait.climb || inst.gait.airborne) return; inst.gait.prowl = !inst.gait.prowl; sound?.play('gear', null, { vol: 0.7, pitch: inst.gait.prowl ? 0.9 : 1 }); },
    check() { if (crew.on || seat.at) return; if (player.alive && player.inst) due = { what: 'check', left: 0.45 }; },
    grenade() { if (!player.alive || !player.inst || crew.on || seat.at) return; if (!bombs) { dry.bombs = 0; return void sound?.play('empty'); } due = { what: 'throw', left: 0.6 }; },
    /** What he has left, for the display: rounds by gun, and grenades (bombs, of pockets). dry, news: see above. */
    /** What he sets out with from the next reset on: { share, endless }. */
    set load(l) { load = { share: 1, endless: false, rounds: null, bombs: null, ...l }; }, get endless() { return load.endless; }, get spent() { return spent; }, get lobbed() { return lobbed; }, get worst() { return worst; },
    rounds, news, dry, pockets: POCKETS, get bombs() { return bombs; },
    /** Pressing always gets one shot off, once he is lined up, however brief the press. */
    trigger(on) {
      if (crew.on || !on) crew.fire(on && !!crew.on); if (crew.on || seat.at) return;
      if (on && player.inst && !player.inst.armed) return say('Pick a weapon first, under In hand');
      held = on && player.alive && !!player.inst; clicked = false; if (held) shot = 0.9;
    },
  };
}
