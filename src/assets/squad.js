// Enemy infantry. Where they stand and what each carries comes from the map or, in the game, from the layout of the run (see game/plan.js). Until something sets them off they
// keep to their own business; how they fight after that is in tactics.js.
import { scoped } from './kinds.js';
import * as THREE from 'three';
import { clamp, lerp, rng } from '../kit/noise.js';
import { CHARACTERS } from './characters.js';
import { FLAT, LOB, LONG, createTactics } from './tactics.js';
import { createVoices } from './voices.js';

const RAIDER = CHARACTERS.find((c) => c.id === 'raider'), OFFICER = CHARACTERS.find((c) => c.id === 'officer');
const NATURES = ['bold', 'bold', 'steady', 'wary']; // shared out afresh each time among all but those with a launcher or a sniper rifle, who keep back
const LOSE = 80, WALK = 1.15, REACH = 34, // LOSE: they give up when you get this far away. REACH: they don't shoot from further than this
  STEPS = [7, 16], ROOM = 0.8, APART = 5, // ROOM: how far short of a man others stop, so weapons don't cross. APART: nearer than this to another, m, they draw away from him as they run
  NEAR = 2.4, BY = 5.5, QUIET = 7.5, // NEAR, BY: a shot that strikes this close to him, m, might as well have been past his ear, or makes him look round. QUIET: the same for one who had no idea there was anybody about
  DRAWN = 1.15, COLD = 6; // DRAWN: how long a sniper has you in his scope before he shoots, s. COLD: how long the fallen are left alone, at least, before the same body is used again, s

/** How each weapon is used: shots in a burst, seconds between them, seconds between bursts, and how wide of the mark (radians). might: how hard it hits you, against what it would do in your hands and as their other guns do. */
const DRILL = {
  makarov: { burst: [2, 3], every: 0.55, rest: [1.6, 2.9], shaky: 0.0295 },
  ak: { burst: [2, 4], every: 0.1, rest: [2.2, 3.6], shaky: 0.034 },
  rpk: { burst: [5, 8], every: 0.1, rest: [3, 4.6], shaky: 0.043 },
  svd: { burst: [1, 1], every: 1.5, rest: [2.6, 4.2], shaky: 0.009, might: 1.13 },
  shotgun: { burst: [1, 1], every: 1, rest: [2.2, 3.6], shaky: 0.0245 },
  launcher: { burst: [1, 1], every: 1, rest: [7.5, 11], shaky: 0.036 },
  sniper: { burst: [1, 1], every: 1.5, rest: [2.8, 4.4], shaky: 0.009, might: 0.7 }, // the rest none of them comes with, but he may find one
  m249: { burst: [5, 8], every: 0.09, rest: [3, 4.6], shaky: 0.043 },
  rocket: { burst: [1, 1], every: 1, rest: [6, 9], shaky: 0.024, might: 0.8 },
};
const FROM = { launcher: LOB, sniper: LONG, svd: LONG, rocket: FLAT }; // how far off those will shoot from
/**
 * What they know of where you are. All of them share it, and it is only as good as the last time one of them saw you or heard you.
 * fresh: for so long after that, s, whoever has a clear line to you picks you out at once; later he has to find you again, which takes him up to `spot` s with you in plain view, longer the farther off, the lower and the more to one side of him you are. eyes: how far off he finds you again at all, m: standing or moving, and down low and still.
 * steps: how far off they hear you run, m. stray: how far out they are about a shot they only heard, for each metre between you, and at most, m.
 */
const TRACK = { fresh: 2, spot: 0.45, eyes: [62, 20], steps: 8, stray: [0.07, 6] };
/** You will be on the wrong end of your own machine gun if you leave it to them. turn: how fast he swings it, rad/s. burst: rounds at a time; rest: seconds between. after: how long he goes on firing at where you were, s. */
const NEST = { turn: 1.5, burst: [6, 12], rest: [1.1, 2.1], shaky: 0.02, weak: 0.24, after: 3 };
/** What sets each man apart: see characters.js. legs: how fast he is on his feet. */
const MANNERS = [
  { size: 1, pace: 1.02, hunch: 0.03, blade: -0.04, life: 1, legs: 1 },
  { size: 1.015, pace: 1.05, hunch: 0.055, blade: 0.03, life: 0.75, legs: 0.95 },
  { size: 0.965, pace: 0.96, hunch: 0, blade: 0.05, life: 1.25, legs: 1.03 },
  { size: 0.985, pace: 0.98, hunch: 0.07, blade: -0.07, life: 0.9, legs: 1.01 },
  { size: 1.005, pace: 1.03, hunch: 0.015, blade: 0, life: 1.1, legs: 0.98 },
], SKINS = ['#a8785c', '#6f4a35', '#c09075', '#8d6047', '#b58468', '#7d543d', '#cda085'];
const HEALTH = 60, WEAK = 0.33, RIDING = 0.42; // WEAK: their damage against yours. RIDING: how far they see from a moving truck, against on foot

/**
 * target(): the one they look out for, as { inst, side, alive }, or null. combat(): from createCombat, once there is one. groundAt, faces, collide, ledge, headroom and waterAt as for characters.
 * ruins(): from the field; finds the way round the walls. around(x, z, r): solid things near a point. middle(): the middle of the site, [x, z].
 * keen: null, and nobody minds you until you attack, when all of them do. Or { sight (how far off they notice you, m), ear (how far noise carries, 1 for not far), call (how far off one hears another shout, m),
 * word (how long it may take one of them to grasp what the shouting is about, s), reach (as far as they can see to shoot, m, if that is less than usual), forget (how long you have to be out of sight before they go back to what they were doing, s, if they ever do) }, and each looks out for himself and calls the others.
 * spoils(): what lies about that they could use against you, once there is any (see spoils.js).
 * hooks: { fell(man, how), away(man), noticed(man) }: one is down, and what did it (see `hurt`); one has got away; one has seen you.
 */
export async function createSquad({ spoils = () => null, groundAt, faces, collide, ledge, headroom, waterAt, ruins, around: things = () => [], middle = () => [0, 0], target, combat = () => null, settingsFor = () => ({}), onClear, sound = null, keen = null, hooks = {} }) {
  const object = new THREE.Group(), bodies = [], men = [], random = rng(77); // bodies: all there are. men: those in play, up or down
  object.name = 'squad';
  const voices = createVoices({ sound, men });
  let near = ROOM, sharp = keen; // near: how close the target and any of them may come just now
  /** Keeps a body of radius r from walking through any of them. self: which of them it is, or null for the target. */
  const block = (x, z, r, self, y) => {
    for (const m of men) {
      if (m === self || !m.alive || m.ride) continue;
      const p = m.inst.object.position; if (y !== undefined && Math.abs(y - p.y) > 1.7) continue; const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), min = r + (self ? ROOM : near);
      if (d < min && d > 1e-4) { x = p.x + (dx / d) * min; z = p.z + (dz / d) * min; }
    }
    return [x, z];
  };
  /** One more body, with a gun he keeps for good. key: which gun, or 'officer' for one in an officer's uniform, who has a pistol. */
  async function build(key) {
    const chief = key === 'officer', weapon = chief ? 'makarov' : key, kind = chief ? OFFICER : RAIDER, manner = MANNERS[bodies.length % MANNERS.length], skin = SKINS[bodies.length % SKINS.length], post = { weapon, skin, hold: 12 };
    const man = { side: 'raider', key, legs: manner.legs, stroll: WALK * (0.9 + random() * 0.22), alive: false, health: 0, most: HEALTH, angry: 0, next: 0, left: 0, sight: false, held: 0, look: random() * 0.2, post, beat: [], inst: null, goal: 0, wait: 0, seen: 0, lost: 0, alert: false, nerve: 0.25 + random() * 0.5, level: 1, temper: 'wary', act: null, eyed: 0, jams: 0, life: 0, pitch: 0.95 + random() * 0.1, voice: voices.voice(bodies.length) }; // pitch, voice: how he sounds (see voices.js). life: how many times this body has been used
    const others = (x, z, r, y) => {
      const t = target()?.inst.object.position;
      if (t && Math.abs(t.y - y) < 1.7) { const dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz), min = r + near; if (d < min && d > 1e-4) { x = t.x + (dx / d) * min; z = t.z + (dz / d) * min; } }
      return collide(...block(x, z, r, man, y), r, y);
    };
    man.inst = await kind.create({ ...settingsFor(kind.id), weapon, stance: 'ready', skin, manner }, { groundAt, collide: others, ledge, headroom, waterAt, faces, settingsFor, carry: [weapon, 'makarov'], far: true, room: (p, dir, far) => combat()?.room(p, dir, far) ?? far });
    /**
     * by: who did it, or null for something that fell on him. blast: 0 to 1 for explosions, which throw him.
     * how: { by: 'shot', 'blast', 'fuel', 'check', 'stone' or 'tree', and for shots, far (m) and part }, for whoever is keeping score.
     */
    man.hurt = (damage, dir, by, blast = 0, how = null) => {
      const unaware = !man.alert && man.health === man.most; man.health -= damage * (man.ride?.frail ?? 1); man.how = how;
      if (blast > 0 || how?.by === 'blast') voices.hush(man, 1.2); else if (man.health > 0) voices.cry(man); else if (voices.free(man)) voices.die(man); // an explosion is over before he could make a sound
      if (sharp) { man.angry = 12; man.seen = 9; } else rouse(man.inst.object.position, 1);
      if (man.health > 0) { alarm(man, 'hit', dir.x, dir.z); return man.inst.jolt(dir, clamp(damage / 30, 0.25, 1.1)); }
      man.alive = false; man.cold = 0; const stays = man.ride?.fell?.(man, blast); man.ride = null; tactics.leave(man); tactics.lost(man); // in a seat, he may stay in it
      const push = dir.clone().setY(0).normalize().multiplyScalar(clamp(0.7 + damage / 70, 0.8, 2.2) + blast * 3.2); push.y = 0.2 + blast * 3;
      man.inst.gait.go(0, 0); if (stays) man.inst.jolt(dir, 0.9); else man.inst.fall(push); hooks.fell?.(man, { by: how?.by ?? 'shot', ...how, whose: by, unaware });
      if (men.every((o) => !o.alive)) onClear?.();
    };
    bodies.push(man); return man;
  }
  /** An attack within r metres. In the workshop that sets off all of them; those who are keen each hear it or not. */
  function rouse(p, r) {
    if (sharp) { for (const m of men) if (m.alive && m.inst.object.position.distanceTo(p) < r * sharp.ear) m.angry = Math.max(m.angry, 12); return; }
    if (men.some((m) => m.alive && m.inst.object.position.distanceTo(p) < r)) for (const m of men) m.angry = 12;
  }
  // ── Where they think you are ────────────────────────────────────────────
  // ghost stands in for you in everything they do. While somebody has you in sight it is where you are; after that it stays where you were last
  const known = { on: false, age: 0, empty: false, p: new THREE.Vector3(), high: 1.3 }, still = new THREE.Vector2(), ghost = { side: 'player', alive: true, inst: { object: { position: known.p }, core: () => known.p.clone().setY(known.p.y + known.high), gait: { get vel() { return known.age < 0.1 ? target()?.inst.gait.vel ?? still : still; } } } };
  function sighted(foe) { known.on = true; known.age = 0; known.empty = false; known.p.copy(foe.inst.object.position); known.high = foe.inst.core().y - known.p.y; }
  /** They heard him, from `far` m off: so he is about there. */
  function guessed(foe, far) {
    if (known.on && known.age < 0.6) return; const t = foe.inst.object.position, a = random() * 6.283, r = Math.min(TRACK.stray[1], TRACK.stray[0] * far) * (0.4 + 0.6 * random()), [x, z] = collide(t.x + Math.cos(a) * r, t.z + Math.sin(a) * r, 0.4, t.y);
    known.on = true; known.age = 0; known.empty = false; known.p.set(x, groundAt(x, z, t.y + 0.5), z); known.high = 1.25;
  }
  const nearest = (t) => men.reduce((d, m) => (m.alive && m.alert ? Math.min(d, m.inst.object.position.distanceTo(t)) : d), Infinity);
  function track(dt) {
    const foe = target(); if (!foe?.alive || !men.some((m) => m.alive && m.alert)) { known.on = false; return; } known.age += dt;
    if (men.some((m) => m.alive && m.alert && m.sight)) return sighted(foe); const g = foe.inst.gait; if (!known.on || (g.speed > 3.4 && !g.airborne)) { const d = nearest(foe.inst.object.position); if (!known.on || d < TRACK.steps) guessed(foe, d); }
  }
  /** Whether he has you in sight, given a clear line to you. dt: since he last looked. */
  function spots(m, foe, dt) {
    const p = m.inst.object.position, t = foe.inst.object.position, g = foe.inst.gait; if (m.sight || (known.on && known.age < TRACK.fresh)) { m.spy = 0; return true; }
    const d = Math.hypot(t.x - p.x, t.z - p.z), b = Math.atan2(t.x - p.x, t.z - p.z) - m.inst.gait.heading, a = Math.abs(Math.atan2(Math.sin(b), Math.cos(b))), low = g.ducked * clamp(1.4 - g.speed / 2), far = lerp(...TRACK.eyes, clamp(low)) * (scoped(m.post.weapon) ? 1.4 : 1);
    m.spy = (m.spy ?? 0) + (dt / TRACK.spot) * (d < 3 ? 1 : (a < 1 ? 1 : a < 1.8 ? 0.35 : 0.05) * clamp(1.5 * (1 - d / far), 0, 1.2)); if (m.spy < 1) return false; m.spy = 0; m.next = Math.max(m.next, 0.3 + random() * 0.4); voices.shout(m, ['there', 'see'], { chance: 0.7 }); return true;
  }
  const tactics = createTactics({ men, random, groundAt, collide, waterAt, around: things, ruins, combat, voices, known, spoils, him: () => target()?.inst.object.position ?? null });
  /** Something has come close to one who knows about the fight. Riding, there is nothing he can do about it but hold on. */
  const alarm = (m, ...how) => { if (!m.ride) tactics.alarm(m, ...how); };
  let mapped = null; const drawn = () => `${ruins().version}${ruins().object.uuid}`;
  /** The way to a place on somebody's round, worked out again when the walls have changed. */
  const beatTo = (b) => { const now = drawn(); if (now !== mapped) { mapped = now; for (const m of men) for (const o of m.beat) o.way = null; } return (b.way ??= ruins().wayTo(...b.at)); };
  let way = null, plan = 0; // the way round the walls to whoever they are after, worked out now and then
  /** Where to head next to get to a place. */
  const toward = (p, t) => { if (plan <= 0 || !way) { plan = 0.5; way = ruins().wayTo(t.x, t.z); } return way.next(p.x, p.z); };

  // ── Coming and going ────────────────────────────────────────────────────
  const eye = new THREE.Vector3(), seen = new THREE.Vector3(); let lens = null;
  /** Whether the camera could be looking at him. */
  const watched = (m) => { if (!lens) return false; seen.copy(m.inst.core()); if (seen.distanceTo(lens.position) > 70) return false; seen.project(lens); return seen.z < 1 && Math.abs(seen.x) < 1.15 && Math.abs(seen.y) < 1.2; };
  /** A body with this gun (or uniform) that is free: one not in play, or else one that has lain a while where nobody is looking. */
  function spare(key) {
    const all = bodies.filter((m) => m.key === key), idle = all.find((m) => !men.includes(m)); if (idle) return idle;
    const old = all.filter((m) => !m.alive && m.cold > COLD && !watched(m)).sort((a, b) => b.cold - a.cold)[0]; if (old) leave(old); return old ?? null;
  }
  /** Takes somebody out of play altogether. */
  function leave(m) { const i = men.indexOf(m); if (i >= 0) men.splice(i, 1); m.alive = false; m.ride = null; m.inst.object.visible = false; }
  /**
   * Puts one in. spec: { weapon, at: [x, z], beat: [[x, z], …] (his round; he stands about at each), hold (how far off he likes to fight, m), temper, yaw, skin,
   * route: [[x, z], …] (he comes in along it at a run, and then goes for you wherever you are), flee: [[x, z], …] (once he is on to you he runs for it along this, and doesn't fight), skulk: [least, most] (but first he hides for about so long, s),
   * officer (in an officer's uniform), stays (a guard: he keeps to where he is posted instead of coming for you), serves (he works a heavy gun, and goes on with it while you are a good way off), face (which way he looks as he stands there), march (how many of the first places on his round he walks past without a stop), tag (whatever the caller wants to know him by), boss (the one officer who matters most) }.
   * Returns him, or null if there is no body to spare just now.
   */
  function deploy(spec) {
    const m = spare(spec.officer ? 'officer' : spec.weapon); if (!m) return null; const { inst } = m, g = inst.gait, [x, z] = spec.at, [cx, cz] = middle();
    Object.assign(m, { life: m.life + 1, post: { weapon: spec.weapon, hold: spec.hold ?? 12, skin: spec.skin ?? m.post.skin }, beat: (spec.beat ?? [spec.at]).map((at) => ({ at, way: null })), route: spec.route ? [...spec.route] : null, flee: spec.flee ? [...spec.flee] : null, skulk: spec.skulk ? lerp(...spec.skulk, random()) : 0, stays: !!spec.stays, serves: !!spec.serves, face: spec.face ?? null, march: spec.march ?? 0, tag: spec.tag ?? null, boss: !!spec.boss, hunts: !!spec.route, temper: spec.temper ?? 'steady',
      goal: 0, seen: 0, lost: 0, alert: false, wait: spec.route || spec.march ? 0 : 1 + random() * 4, alive: true, health: HEALTH, angry: 0, next: 0, left: 0, sight: false, held: 0, act: null, eyed: 0, jams: 0, stuck: 0, dodge: 0, cold: 0, load: 0, how: null, shaken: false, called: false, fright: 0, spooked: false, heeded: null, frags: undefined, spy: 0, heat: 0, broke: 0, wide: 0, mans: null, found: 0, past: [], cried: 0, winded: 0, spoke: undefined, ride: null, unseen: 0 });
    inst.forget(); inst.set('weapon', spec.weapon); if (spec.skin) inst.set('skin', spec.skin); inst.object.visible = true; g.reset(); g.watch = null; g.facing = 'turn'; inst.object.position.set(...((p) => [p[0], groundAt(...p, 1e3), p[1]])(collide(x, z, 0.5, groundAt(x, z))));
    g.heading = spec.yaw ?? (spec.route ? Math.atan2(spec.route[0][0] - x, spec.route[0][1] - z) : Math.atan2(x - cx, z - cz) + random() * 1.6 - 0.8);
    inst.set('stance', 'ready'); inst.snap(); inst.update(0, 0); men.push(m); return m;
  }
  /** Those who are on the map to begin with, and nobody else. natures: shares out who is bold and who is not. */
  function reset(specs = []) {
    for (const m of [...men]) leave(m); voices.reset(); const natures = [];
    for (const s of specs) { if (!natures.length) natures.push(...NATURES); deploy({ ...s, temper: s.temper ?? (FROM[s.weapon] ? 'wary' : natures.splice(Math.floor(random() * natures.length), 1)[0]) }); }
  }
  /** Sees to it that there are enough bodies for so many of each gun at once: { shotgun: 4, officer: 2, … }. progress(share). */
  async function ready(need, progress = () => {}) {
    const all = Object.entries(need).flatMap(([weapon, n]) => Array(Math.max(0, n - bodies.filter((m) => m.key === weapon).length)).fill(weapon)); let done = 0;
    for (const weapon of all) { const m = await build(weapon); m.inst.object.visible = false; object.add(m.inst.object); progress(++done / all.length); } return all.length;
  }

  // ── What each of them does ──────────────────────────────────────────────
  /** Sets him walking. Out on the open hill nothing plans his way, so if a rock or a tree has stopped him he goes round it, one side and then the other. */
  function walk(m, dt, dx, dz, pace) {
    const g = m.inst.gait, h = Math.hypot(dx, dz) || 1; dx /= h; dz /= h;
    if (m.alert && h > 3 && !m.serves) for (const o of men) if (o !== m && o.alive && !o.ride) { const p = m.inst.object.position, q = o.inst.object.position, u = p.x - q.x, v = p.z - q.z, d = Math.hypot(u, v); if (d < APART && d > 0.1) { const k = 0.7 * (1 - d / APART); dx += (u / d) * k; dz += (v / d) * k; } } // not in a bunch
    m.stuck = g.speed < pace * 0.35 ? (m.stuck ?? 0) + dt : 0; if (m.stuck > 0.8) { m.stuck = 0; m.dodge = 1.2; m.turn = -(m.turn ?? 1); if (++m.jams > (g.ledge ? 1 : 4)) { m.jams = 0; g.jump(); } } // if that doesn't do it he climbs out, or in the end jumps
    if (g.speed > pace * 0.7) m.jams = 0;
    if (m.dodge > 0) { m.dodge -= dt; const a = m.turn * 1.25, c = Math.cos(a), s = Math.sin(a); [dx, dz] = [c * dx + s * dz, c * dz - s * dx]; }
    g.go(dx * pace, dz * pace);
  }
  /** Runs to one point after another. Says whether he is there. */
  function along(m, dt, route, pace) {
    const p = m.inst.object.position, [x, z] = route[0], d = Math.hypot(x - p.x, z - p.z); if (d < 1.6) { route.shift(); return !route.length; }
    const [nx, nz] = beatTo((m.leg?.at === route[0] ? m.leg : (m.leg = { at: route[0], way: null }))).next(p.x, p.z), g = m.inst.gait; g.duck = 0.15; g.watch = null; m.inst.aimAt(null); walk(m, dt, nx - p.x, nz - p.z, pace * m.legs); return false;
  }
  /** Whether he has noticed anything: you, sooner the nearer you are and the more in front of him, and from less far off if you keep low; your running feet; or one of his own lying dead. */
  function notice(m, dt, foe, d) {
    const p = m.inst.object.position, t = foe.inst.object.position, g = foe.inst.gait; m.look -= dt; if (m.look < 0) {
      m.look = 0.22; eye.copy(m.inst.core()); eye.y += 0.35; const a = Math.abs(Math.atan2(Math.sin(Math.atan2(t.x - p.x, t.z - p.z) - g0(m)), Math.cos(Math.atan2(t.x - p.x, t.z - p.z) - g0(m)))), far = (m.ride ? RIDING : 1) * sharp.sight * (a < 0.95 ? 1 : a < 1.7 ? 0.5 : 0.1) * (g.speed < 1.8 ? 0.75 : 1) * (1 - 0.35 * g.ducked);
      m.sight = d < far && !!combat()?.clear(eye, foe.inst.core()); m.sure = m.sight ? lerp(0.55, 3.2, clamp(1 - d / far)) : 0;
      if (g.speed > 3.4 && d < 5.5 * sharp.ear && !g.airborne) m.sure = Math.max(m.sure, 0.9); // that is somebody running
      if (m.angry <= 0) for (const o of men) if (!o.alive && o.cold > 1.2 && !o.found && o.inst.object.position.distanceTo(p) < 11 && combat()?.clear(eye, o.inst.core())) { o.found = true; m.angry = 12; }
    }
    m.seen = m.sure > 0 ? m.seen + dt * m.sure : Math.max(0, m.seen - dt * 0.4); if (m.angry > 0) m.seen += dt;
    if (m.sight && m.seen > 0.35) { m.inst.gait.watch = Math.atan2(t.x - p.x, t.z - p.z); m.wait = Math.max(m.wait, 0.8); } else if (!m.angry) m.inst.gait.watch = null; // what was that?
    return m.seen > 0.75 + m.nerve;
  }
  const g0 = (m) => m.inst.gait.heading;
  /** Something has struck close to a man who had no idea there was a fight: down he goes, looking for where it came from. (dx, dz): the way it was going. */
  function startle(m, dx, dz) {
    m.angry = 12; m.spooked = true; if (sharp) m.seen = Math.max(m.seen, m.nerve + 0.1); if (m.fright > 0) return;
    m.fright = 1.6; m.start = 0.1 + random() * 0.16; m.from = [dx, dz]; voices.shout(m, 'who', { chance: 0.6, wait: 0.35 + random() * 0.3 });
  }
  /** A grenade has come down beside a man who has no idea there is anybody about. As often as not he hears it. */
  function heed(m, p) { for (const g of combat()?.grenades ?? []) if (g.by.side !== m.side && g.t > 0.5 && g.fuse && m.heeded !== g && g.p.distanceTo(p) < 4.5) { m.heeded = g; if (random() < 0.5) { m.angry = 12; m.seen = 9; } } }
  /** He has made up his mind that there is somebody to fight. */
  function stand(m) {
    m.alert = true; m.fright = 0; m.spy = 0; { const foe = target(); if (foe) { if (m.sight) sighted(foe); else if (!known.on) guessed(foe, m.inst.object.position.distanceTo(foe.inst.object.position)); } } if (!m.flee) voices.shout(m, ['contact', 'there', 'see'], { wait: 0.05 + random() * 0.25 }); tactics.join(m); if (m.ride) return hooks.noticed?.(m); if (m.skulk) m.skulk += 11 * men.filter((o) => o !== m && o.alive && o.alert && o.skulk > 0).length; /* not all of them make a run for it at once */ m.lost = 0; m.next = 0.5 + random() * 1.3; m.left = 0; m.inst.gait.watch = null; m.inst.set('stance', 'aim'); hooks.noticed?.(m);
    if (sharp && !m.called) { m.called = true; const p = m.inst.object.position; for (const o of men) if (o !== m && o.alive && !o.alert && o.inst.object.position.distanceTo(p) < sharp.call) { if (o.angry <= 0 && o.seen <= 0) o.seen = -random() * (sharp.word ?? 0.7); o.angry = Math.max(o.angry, 12); } } // it takes them a moment; whoever was on to you already is not put off by it
  }
  function think(m, dt) {
    const { inst } = m, g = inst.gait, p = inst.object.position, foe = target(), t = foe?.alive ? foe.inst.object.position : null;
    m.angry -= dt;
    const d = t ? Math.hypot(t.x - p.x, t.z - p.z) : Infinity;
    if (m.ride) { // in a vehicle, or on his way out of one: what he does there is up to whoever put him in it (game/convoy.js)
      if (!m.alert) { heed(m, p); if (sharp && t && notice(m, dt, foe, d)) stand(m); } else if (t && (m.look -= dt) < 0) { m.look = 0.2; eye.copy(inst.core()); eye.y += 0.3; m.sight = !!combat()?.clear(eye, foe.inst.core()); }
      return m.ride.think(m, dt, { foe, t, d });
    }
    if (!m.alert) {
      if (m.angry < 11) m.spooked = false; heed(m, p);
      if (sharp) { if (t && notice(m, dt, foe, d)) stand(m); }
      else { m.seen = m.angry > 0 && t ? m.seen + dt : 0; if (m.seen > m.nerve) stand(m); } // walking up to him is no quarrel. Once somebody attacks, it takes him a moment to turn on them
    } else if (!m.flee) {
      m.lost = !t || (d > LOSE && !m.hunts && !(m.angry > 0)) ? m.lost + dt : 0;
      m.dark = sharp?.forget && !m.sight && d > 16 ? (m.dark ?? 0) + dt : 0;
      if (m.lost > 3 || !t || m.dark > (sharp?.forget ?? 1e9)) { m.alert = m.called = false; tactics.leave(m); m.seen = m.dark = m.angry = 0; m.wait = 1.5; inst.set('stance', 'ready'); inst.aimAt(null); }
    }
    if (m.skulk > 0 && m.alert) m.skulk = d < 20 ? 0 : m.skulk - dt; // in hiding, until he dares to run for it, or you are nearly on him
    if (m.alert && m.flee && !(m.skulk > 0 && t) && (!m.route || d < 24)) { m.route = null; if (along(m, dt, m.flee, 4.3)) { leave(m); hooks.away?.(m); } return; }
    // Those who are on their way in keep coming until they are near enough to fight, unless they have to get out of the way of something
    if (m.alert && m.route && d > m.post.hold + 14 && m.act?.kind !== 'dodge' && !(m.due > 0)) { m.act = null; if (along(m, dt, m.route, 4.4)) m.route = null; return; }
    if (m.alert) {
      if (m.route && d < m.post.hold + 10) m.route = null; const c = foe.inst.core(); // from here on it is where he thinks you are that counts
      // A look every so often is enough to know whether there is a clear shot
      if ((m.look -= dt) < 0) { m.look = 0.2; const from = inst.core(); from.y += 0.12; m.sight = !!combat()?.clear(from, c) && spots(m, foe, 0.2); if (m.sight) sighted(foe); }
      m.held = m.sight && inst.ready() ? m.held + dt : 0; m.unseen = m.sight ? 0 : m.unseen + dt; m.next -= dt; const g2 = known.p, d2 = Math.hypot(g2.x - p.x, g2.z - p.z), c2 = ghost.inst.core(); return tactics.fight(m, dt, { foe: ghost, t: g2, c: c2, d: d2, walk, toward, shoot: () => shoot(m, c2, d2), man: (h, dt) => rattle(m, h, c2, dt) });
    }
    if (m.fright > 0) {
      m.fright -= dt; if ((m.start -= dt) > 0) return; const [dx, dz] = m.from; g.go(0, 0); g.duck = 0.8; g.watch = Math.atan2(-dx, -dz); m.wait = Math.max(m.wait, 2); if (m.fright <= 0) { g.duck = 0; g.watch = null; } return;
    }
    if (m.route) { if (!along(m, dt, m.route, 4.4)) return; m.route = null; m.hunts = true; m.angry = 12; m.seen = 9; return; }
    const { beat } = m, goal = beat[m.goal], far = Math.hypot(goal.at[0] - p.x, goal.at[1] - p.z);
    m.wait -= dt;
    if (m.wait > 0) { if (m.face !== null && !m.march && g.watch === null) g.watch = m.face + 0.55 * Math.sin(m.pitch * 90 + m.goal * 2.1); return g.go(0, 0); }
    if (far > 0.5 && m.wait > -60) { const [nx, nz] = beatTo(goal).next(p.x, p.z); return walk(m, dt, nx - p.x, nz - p.z, far > 14 && !sharp ? 2.6 : m.stroll); }
    if (m.march > 0) { m.march--; beat.shift(); m.goal = 0; return; } // on his way somewhere: straight on to the next
    m.goal = (m.goal + 1) % beat.length; m.wait = m.face === null ? 3 + random() * 4 : 7 + random() * 9; g.go(0, 0); // there, or stuck behind something
  }
  let quiet = 0; // keeps them from all firing on the same instant
  /** One shot, if he is ready for it. Says whether he fired. */
  function shoot(m, at, d) {
    const fight = combat(), { weapon } = m.post, how = DRILL[weapon];
    if (!fight || m.next > 0 || quiet > 0 || !m.sight || d > Math.min(FROM[weapon] ?? REACH, sharp?.reach ?? 1e3) || !m.inst.ready() || (weapon === 'launcher' && d < 5) || (weapon === 'rocket' && d < 9) || (scoped(weapon) && m.held < DRAWN)) return false;
    if (!m.left) m.left = how.burst[0] + Math.floor(random() * (how.burst[1] - how.burst[0] + 1));
    // Harder to hit on the move, his or theirs
    fight.fire(m, at, { shaky: how.shaky * (1 + 0.35 * (target()?.inst.gait.speed ?? 0) + 0.3 * m.inst.gait.speed), weak: WEAK * (how.might ?? 1) }); if (m.found && !--m.found) { m.post.weapon = 'makarov'; m.post.hold = 12; m.inst.set('weapon', 'makarov'); } // that was the last round there was for it
    quiet = 0.22; m.left--; m.held = 0; m.next = m.left ? how.every * (0.85 + random() * 0.4) : how.rest[0] + random() * (how.rest[1] - how.rest[0]);
    return true;
  }
  /** At a machine gun that you have left to him: he swings it onto you and fires in bursts, and for a while at where you were last. */
  function rattle(m, h, at, dt) {
    const { gun } = h, dx = at.x - h.p.x, dz = at.z - h.p.z, y = at.y - h.p.y - h.hub - h.bore, turn = Math.atan2(Math.sin(Math.atan2(dx, dz) - h.yaw - h.bearing), Math.cos(Math.atan2(dx, dz) - h.yaw - h.bearing)), up = clamp(Math.atan2(y, Math.hypot(dx, dz)), -0.55, 0.6) - h.lift;
    h.lay(h.bearing + clamp(turn, -NEST.turn * dt, NEST.turn * dt), h.lift + clamp(up, -NEST.turn * dt, NEST.turn * dt)); m.pause = (m.pause ?? 0) - dt;
    if (m.pause > 0 || !h.shells || Math.abs(turn) > 0.06 || Math.abs(up) > 0.06 || !(m.sight || known.age < NEST.after)) return; if (!(m.belt > 0)) m.belt = NEST.burst[0] + Math.floor(random() * (NEST.burst[1] - NEST.burst[0]));
    const { from, dir } = h.muzzle(); combat().mounted(m, from, dir, gun, { weak: NEST.weak, shaky: NEST.shaky * (1 + 0.2 * (target()?.inst.gait.speed ?? 0)) }); h.fired(); h.shells--; m.pause = gun.every; if (--m.belt <= 0) m.pause = lerp(...NEST.rest, random());
  }
  return {
    object, men, bodies, block, reset,
    /** Where they think you are: { on (whether they have any idea), age (since they last saw or heard you, s), p }. */
    known,
    /** You have fired: whoever is after you hears about where from. */
    heard() { const foe = target(); if (foe?.alive && known.on) guessed(foe, nearest(foe.inst.object.position)); },
    /** Something has blown up at p. */
    shook(p) { for (const m of men) if (m.alive && m.alert && !m.ride && m.inst.object.position.distanceTo(p) < 9) tactics.press(m, 'blast'); }, rouse, ready, deploy, leave,
    get keen() { return sharp; }, set keen(v) { sharp = v; },
    /** Lets the target step right up to them for as long as it is called with true, and eases them apart again after. */
    crowd(on, dt) { near = on ? Math.max(ROOM - 0.28, near - dt * 3) : Math.min(ROOM, near + dt * 0.35); },
    /** A shot from the enemy: whoever it passes close to takes notice. dir is a unit vector; far: where it stopped, m. */
    menace(from, dir, far) {
      for (const m of men) if (m.alive && (m.alert || sharp)) { const c = m.inst.core().sub(from), along = c.dot(dir); if (along > 0 && along < far + 1.5 && c.addScaledVector(dir, -along).length() < 1.5) { if (m.alert) alarm(m, 'near', dir.x, dir.z); else startle(m, dir.x, dir.z); } }
    },
    /** A shot from the enemy has struck something at p, or somebody (who). Everyone it lands near notices. dir: the way it was going. */
    struck(p, dir, who) {
      for (const m of men) if (m.alive && m !== who) { const d = seen.copy(m.inst.object.position).setY(m.inst.object.position.y + 0.9).distanceTo(p); if (d > (m.alert ? BY : QUIET)) continue; if (m.alert) alarm(m, d < NEAR ? 'near' : 'by', dir.x, dir.z); else startle(m, dir.x, dir.z); }
    },
    /** The enemy's sights are on one of them (or on nobody: null). Close up, he feels it. */
    eyed(who, dt, dir) {
      for (const m of men) { m.eyed = m === who ? m.eyed + dt : Math.max(0, m.eyed - dt); if (m.eyed > 0.55 && dir) { m.eyed = 0; const t = target(); if (t && m.inst.object.position.distanceTo(t.inst.object.position) < 13) alarm(m, 'eyed', dir.x, dir.z); } }
    },
    /** How soon one of them will shoot, if nothing puts him off, s. */
    sure: (m) => (m.alive && m.sight && m.held > 0 ? Math.max(DRAWN - m.held, m.next) : Infinity),
    /** Whether any of them is after you. */
    get roused() { return men.some((m) => m.alive && m.alert); },
    /** How many are still up. */
    get left() { return men.reduce((n, m) => n + (m.alive ? 1 : 0), 0); },
    update(dt, t, camera) {
      if (!object.visible) return; lens = camera;
      quiet -= dt; plan -= dt; track(dt); tactics.next(dt); voices.update(dt); const zoomed = Math.min(1, Math.tan(camera.fov * 0.00873) / 0.6); // through a scope they are as good as close by
      [...men].forEach((m, i) => {
        if (m.alive) think(m, dt); else m.cold += dt;
        m.inst.update(dt, t + i * 7.3);
        // Lighter models with distance; a metre of slack so nobody flickers between two
        const d = camera.position.distanceTo(m.inst.object.position) * zoomed, level = 1 + STEPS.filter((s, i) => d > s + (m.level > i + 1 ? -0.5 : 0.5)).length;
        if (level !== m.level) m.inst.detail(m.level = level);
      });
    },
    set(key, v) { if (key !== 'weapon' && key !== 'stance' && key !== 'skin') for (const m of bodies) m.inst.set(key, v); },
  };
}
