// Enemy infantry holding the ruins. They keep to their own business until someone attacks them, then all of them fight (see tactics.js for how).
import * as THREE from 'three';
import { clamp, rng } from '../kit/noise.js';
import { CHARACTERS } from './characters.js';
import { SITE, fromCamp } from './ruins.js';
import { LOB, createTactics } from './tactics.js';

const RAIDER = CHARACTERS.find((c) => c.id === 'raider');
/** Beats are [x, z] points in the camp (see ruins.js; the gate is at z = 6). Everyone starts at the first one. hold: how far off he likes to fight, m. */
const POSTS = [
  { weapon: 'shotgun', skin: '#a8785c', beat: [[-2.3, 7.9], [3.4, 8.1]], hold: 10 },
  { weapon: 'launcher', skin: '#6f4a35', beat: [[3.6, 0.6]], hold: 17 },
  { weapon: 'handgun', skin: '#c09075', beat: [[9.3, 3.6], [9.2, -4.4]], hold: 14 },
  { weapon: 'shotgun', skin: '#8d6047', beat: [[-0.4, -3.6], [5.6, -4.2]], hold: 9 },
  { weapon: 'shotgun', skin: '#b58468', beat: [[-5.7, 3.6], [-5.6, -0.6]], hold: 11 },
];
const NATURES = ['bold', 'bold', 'steady', 'wary']; // shared out afresh each time among all but the one with the launcher, who keeps back
const LOSE = 80, WALK = 1.15, REACH = 34, // LOSE: they give up when you get this far away. REACH: they don't shoot from further than this
  STEPS = [7, 16], ROOM = 0.8; // ROOM: how far short of a man others stop, so weapons don't cross

/** How each weapon is used: shots in a burst, seconds between them, seconds between bursts, and how wide of the mark (radians). */
const DRILL = {
  handgun: { burst: [2, 3], every: 0.55, rest: [1.3, 2.4], shaky: 0.024 },
  shotgun: { burst: [1, 1], every: 1, rest: [1.8, 3], shaky: 0.022 },
  launcher: { burst: [1, 1], every: 1, rest: [5, 7.5], shaky: 0.03 },
};
/** What sets each man apart: see characters.js. legs: how fast he is on his feet. */
const MANNERS = [
  { size: 1, pace: 1.02, hunch: 0.03, blade: -0.04, life: 1, legs: 1 },
  { size: 1.015, pace: 1.05, hunch: 0.055, blade: 0.03, life: 0.75, legs: 0.95 },
  { size: 0.965, pace: 0.96, hunch: 0, blade: 0.05, life: 1.25, legs: 1.03 },
  { size: 0.985, pace: 0.98, hunch: 0.07, blade: -0.07, life: 0.9, legs: 1.01 },
  { size: 1.005, pace: 1.03, hunch: 0.015, blade: 0, life: 1.1, legs: 0.98 },
];
const HEALTH = 60, WEAK = 0.33; // WEAK: their damage against yours
const BEATS = POSTS.map((p) => p.beat.map(([x, z]) => ({ at: fromCamp(x, z) })));

/** target(): the one they look out for, as { inst, side, alive }, or null. combat(): from createCombat, once there is one. groundAt, faces, collide, ledge, headroom and waterAt as for characters. ruins(): from the field; finds the way round the walls. around(x, z, r): solid things near a point. */
export async function createSquad({ groundAt, faces, collide, ledge, headroom, waterAt, ruins, around: things = () => [], target, combat = () => null, settingsFor = () => ({}), onClear, sound = null }) {
  const object = new THREE.Group(), men = [], random = rng(77);
  object.name = 'squad';
  let near = ROOM; // how close the target and any of them may come just now
  /** Keeps a body of radius r from walking through any of them. self: which of them it is, or null for the target. */
  const block = (x, z, r, self, y) => {
    for (const m of men) {
      if (m === self || !m.alive) continue;
      const p = m.inst.object.position; if (y !== undefined && Math.abs(y - p.y) > 1.7) continue; const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), min = r + (self ? ROOM : near);
      if (d < min && d > 1e-4) { x = p.x + (dx / d) * min; z = p.z + (dz / d) * min; }
    }
    return [x, z];
  };
  for (const post of POSTS) {
    const manner = MANNERS[men.length], man = { side: 'raider', legs: manner.legs, stroll: WALK * (0.9 + random() * 0.22), alive: true, health: HEALTH, most: HEALTH, angry: 0, next: 0, left: 0, sight: false, look: random() * 0.2, post, inst: null, goal: 0, wait: 1 + random() * 4, seen: 0, lost: 0, alert: false, nerve: 0.25 + random() * 0.5, level: 1, temper: 'wary', act: null, eyed: 0, jams: 0, pitch: 0.94 + random() * 0.12 }; // pitch: of his voice
    const around = (x, z, r, y) => {
      const t = target()?.inst.object.position;
      if (t && Math.abs(t.y - y) < 1.7) { const dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz), min = r + near; if (d < min && d > 1e-4) { x = t.x + (dx / d) * min; z = t.z + (dz / d) * min; } }
      return collide(...block(x, z, r, man, y), r, y);
    };
    const values = { ...settingsFor('raider'), weapon: post.weapon, stance: 'ready', skin: post.skin, manner };
    man.inst = await RAIDER.create(values, { groundAt, collide: around, ledge, headroom, waterAt, faces, settingsFor, carry: [post.weapon, 'handgun'], far: true });
    /** by: who did it. blast: 0 to 1 for explosions, which throw him. */
    man.hurt = (damage, dir, by, blast = 0) => {
      man.health -= damage; rouse(man.inst.object.position, 1);
      sound?.play(man.health > 0 ? 'raider-hurt' : 'raider-dying', man.inst.core(), { pitch: man.pitch });
      if (man.health > 0) { tactics.alarm(man, 'hit', dir.x, dir.z); return man.inst.jolt(dir, clamp(damage / 30, 0.25, 1.1)); }
      man.alive = false; tactics.leave(man); tactics.lost();
      const push = dir.clone().setY(0).normalize().multiplyScalar(clamp(0.7 + damage / 70, 0.8, 2.2) + blast * 3.2); push.y = 0.2 + blast * 3;
      man.inst.gait.go(0, 0); man.inst.fall(push);
      if (men.every((o) => !o.alive)) onClear?.();
    };
    men.push(man); object.add(man.inst.object);
  }
  /** An attack within r metres of any of them sets off all of them. */
  function rouse(p, r) { if (men.some((m) => m.alive && m.inst.object.position.distanceTo(p) < r)) for (const m of men) m.angry = 12; }
  const tactics = createTactics({ men, random, groundAt, collide, around: things, ruins, combat });
  let mapped = null; const drawn = () => `${ruins().version}${ruins().object.uuid}`;
  /** The way to a post, worked out again when the walls have changed. */
  const beatTo = (b) => { const now = drawn(); if (now !== mapped) { mapped = now; for (const l of BEATS) for (const o of l) o.way = null; } return (b.way ??= ruins().wayTo(...b.at)); };
  let way = null, plan = 0; // the way round the walls to whoever they are after, worked out now and then
  /** Where to head next to get to a place. */
  const toward = (p, t) => { if (plan <= 0 || !way) { plan = 0.5; way = ruins().wayTo(t.x, t.z); } return way.next(p.x, p.z); };
  function reset() {
    const natures = [...NATURES]; for (const m of men) m.temper = m.post.weapon === 'launcher' ? 'wary' : natures.splice(Math.floor(random() * natures.length), 1)[0];
    for (const m of men) {
      const { inst } = m, g = inst.gait, [x, z] = BEATS[men.indexOf(m)][0].at;
      g.reset(); g.watch = null; g.facing = 'turn'; inst.object.position.set(...((p) => [p[0], groundAt(...p), p[1]])(collide(x, z, 0.5, groundAt(x, z))));
      g.heading = Math.atan2(x - SITE.x, z - SITE.z) + random() * 1.6 - 0.8; Object.assign(m, { goal: 0, seen: 0, lost: 0, alert: false, wait: 1 + random() * 4, alive: true, health: HEALTH, angry: 0, next: 0, left: 0, sight: false, act: null, eyed: 0 });
      inst.set('stance', 'ready'); inst.snap(); inst.update(0, 0);
    }
  }
  /** Sets him walking. Out on the open hill nothing plans his way, so if a rock or a tree has stopped him he goes round it, one side and then the other. */
  function walk(m, dt, dx, dz, pace) {
    const g = m.inst.gait, h = Math.hypot(dx, dz) || 1; dx /= h; dz /= h;
    m.stuck = g.speed < pace * 0.35 ? (m.stuck ?? 0) + dt : 0; if (m.stuck > 0.8) { m.stuck = 0; m.dodge = 1.2; m.turn = -(m.turn ?? 1); if (++m.jams > 1) { m.jams = 0; g.jump(); } } // if that doesn't do it he climbs or jumps out
    if (g.speed > pace * 0.7) m.jams = 0;
    if (m.dodge > 0) { m.dodge -= dt; const a = m.turn * 1.25, c = Math.cos(a), s = Math.sin(a); [dx, dz] = [c * dx + s * dz, c * dz - s * dx]; }
    g.go(dx * pace, dz * pace);
  }
  function think(m, dt) {
    const { inst } = m, g = inst.gait, p = inst.object.position, foe = target(), t = foe?.alive ? foe.inst.object.position : null;
    m.angry -= dt;
    const d = t ? Math.hypot(t.x - p.x, t.z - p.z) : Infinity;
    if (!m.alert) {
      // Walking up to him is no quarrel. Once somebody attacks, it takes him a moment to turn on them
      m.seen = m.angry > 0 && t ? m.seen + dt : 0;
      if (m.seen > m.nerve) { m.alert = true; sound?.play('raider-shout', inst.core(), { pitch: m.pitch }); tactics.join(m); m.lost = 0; m.next = 0.5 + random() * 1.3; m.left = 0; inst.set('stance', 'aim'); }
    } else {
      m.lost = d > LOSE && !(m.angry > 0 && t) ? m.lost + dt : 0;
      if (m.lost > 3 || !t) { m.alert = false; tactics.leave(m); m.seen = 0; m.wait = 1.5; inst.set('stance', 'ready'); inst.aimAt(null); }
    }
    if (m.alert) {
      const c = foe.inst.core();
      // A look every so often is enough to know whether there is a clear shot
      if ((m.look -= dt) < 0) { m.look = 0.2; const eye = inst.core(); eye.y += 0.12; m.sight = !!combat()?.clear(eye, c); }
      m.next -= dt; return tactics.fight(m, dt, { foe, t, c, d, walk, toward, shoot: () => shoot(m, c, d) });
    }
    const beat = BEATS[men.indexOf(m)], goal = beat[m.goal], far = Math.hypot(goal.at[0] - p.x, goal.at[1] - p.z);
    m.wait -= dt;
    if (m.wait > 0) return g.go(0, 0);
    if (far > 0.5 && m.wait > -60) { const [nx, nz] = beatTo(goal).next(p.x, p.z); return walk(m, dt, nx - p.x, nz - p.z, far > 14 ? 2.6 : m.stroll); }
    m.goal = (m.goal + 1) % beat.length; m.wait = 3 + random() * 4; g.go(0, 0); // there, or stuck behind something
  }
  let quiet = 0; // keeps them from all firing on the same instant
  /** One shot, if he is ready for it. Says whether he fired. */
  function shoot(m, at, d) {
    const fight = combat(), how = DRILL[m.post.weapon];
    if (!fight || m.next > 0 || quiet > 0 || !m.sight || d > (m.post.weapon === 'launcher' ? LOB : REACH) || !m.inst.ready() || (m.post.weapon === 'launcher' && d < 5)) return false;
    if (!m.left) m.left = how.burst[0] + Math.floor(random() * (how.burst[1] - how.burst[0] + 1));
    // Harder to hit on the move, his or theirs
    fight.fire(m, at, { shaky: how.shaky * (1 + 0.35 * (target()?.inst.gait.speed ?? 0) + 0.3 * m.inst.gait.speed), weak: WEAK });
    quiet = 0.22; m.left--; m.next = m.left ? how.every * (0.85 + random() * 0.4) : how.rest[0] + random() * (how.rest[1] - how.rest[0]);
    return true;
  }
  reset();
  return {
    object, men, block, reset, rouse,
    /** Lets the target step right up to them for as long as it is called with true, and eases them apart again after. */
    crowd(on, dt) { near = on ? Math.max(ROOM - 0.28, near - dt * 3) : Math.min(ROOM, near + dt * 0.35); },
    /** A shot from the enemy: whoever it passes close to takes notice. dir is a unit vector; far: where it stopped, m. */
    menace(from, dir, far) {
      for (const m of men) if (m.alive && m.alert) { const c = m.inst.core().sub(from), along = c.dot(dir); if (along > 0 && along < far + 1.5 && c.addScaledVector(dir, -along).length() < 1.5) tactics.alarm(m, 'near', dir.x, dir.z); }
    },
    /** The enemy's sights are on one of them (or on nobody: null). Close up, he feels it. */
    eyed(who, dt, dir) {
      for (const m of men) { m.eyed = m === who ? m.eyed + dt : Math.max(0, m.eyed - dt); if (m.eyed > 0.55 && dir) { m.eyed = 0; if (m.inst.object.position.distanceTo(target().inst.object.position) < 13) tactics.alarm(m, 'eyed', dir.x, dir.z); } }
    },
    /** Whether any of them is after you. */
    get roused() { return men.some((m) => m.alive && m.alert); },
    update(dt, t, camera) {
      if (!object.visible) return;
      quiet -= dt; plan -= dt; tactics.next(); const near = Math.min(1, Math.tan(camera.fov * 0.00873) / 0.6); // through a scope they are as good as close by
      men.forEach((m, i) => {
        if (m.alive) think(m, dt);
        m.inst.update(dt, t + i * 7.3);
        // Lighter models with distance; a metre of slack so nobody flickers between two
        const d = camera.position.distanceTo(m.inst.object.position) * near, level = 1 + STEPS.filter((s, i) => d > s + (m.level > i + 1 ? -0.5 : 0.5)).length;
        if (level !== m.level) m.inst.detail(m.level = level);
      });
    },
    set(key, v) { if (key !== 'weapon' && key !== 'stance' && key !== 'skin') for (const m of men) m.inst.set(key, v); },
  };
}
