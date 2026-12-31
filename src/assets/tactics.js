// How the raiders fight once they are roused: who charges and who keeps his head down, what to get behind, and getting out of the way.
// Each man is always doing one thing (`m.act`): running to cover, down behind it, up shooting from it, throwing a grenade, charging, dodging, standing his ground, or working a heavy gun.
// Besides that he may be looking for you where he last knew you to be, working his way round to your side, pulling back, face to you and shooting, because it has got too hot, or on his way to something bigger to shoot with.
// Having found a good place he stays in it, and goes only for a reason: he can be seen there, there is nobody to shoot at from it, something is about to blow up, or he is one of those who press on.
import { scoped } from './kinds.js';
import * as THREE from 'three';
import { clamp, lerp } from '../kit/noise.js';
import { HIGH, lobFor } from './combat.js';

/**
 * flinch: how likely he is to react to a near miss. hide: seconds down between bursts. stay: how often he comes up to shoot from one place before he thinks of another.
 * near: how close he presses, m. leap: how often a dodge is a jump. rally: seconds between one dodge and the next. twice: how often he fires a second burst before he goes down again. frags: how many grenades he has.
 */
export const TEMPERS = {
  bold: { flinch: 0.75, hide: [0.5, 1.2], stay: [3, 5], near: 5.5, leap: 0.08, rally: [3.6, 6], twice: 0.7, frags: 1 },
  steady: { flinch: 0.85, hide: [0.8, 1.7], stay: [4, 7], near: 9, leap: 0.05, rally: [3.4, 5.6], twice: 0.6, frags: 2 },
  wary: { flinch: 0.95, hide: [1.1, 2.2], stay: [6, 10], near: 14, leap: 0.03, rally: [3, 5], twice: 0.45, frags: 2 },
};
/** Their grenades. from, to: how far off they throw one, m. fast: how hard they can throw, m/s. every: seconds between any two of them. first: seconds into a fight before the first. stray: how wide of you they aim, m. weak: their damage against yours. fuse: seconds. */
const TOSS = { from: 8.5, to: 24, every: [9, 17], first: [6, 11], stray: [0.5, 2.4], weak: 0.55, fuse: 2.7, fast: 19 };
const BIDE = [8, 15], BACK = 30; // BIDE: how long a bold man holds before he comes on again, s. BACK: how long he remembers the places he has left, s
const RUN = 4.7, LOOK = 13, AFAR = 30, RUSHES = 2, SIDES = [1, -1]; // RUN: m/s to cover. LOOK: how far he will go for it, m, and AFAR, one who only wants to hide. RUSHES: how many may charge at a time
const NIGH = 27; // NIGH: nearer than this, those who work a gun leave it and fight, m
export const FAR = 32, LOB = 54, LONG = 85, FLAT = 60, STEP = 19; // FAR: from further off than this, m, only a launcher or a sniper rifle does any good, so they keep out of sight and work their way in. LOB: how far the launcher carries. LONG: how far a sniper does. FLAT: how far off they fire a rocket. STEP: how far they look for the next cover when they do

/**
 * When it gets too hot for him. near, by, hit, blast, dead: what a shot past his ear, one a little further off, a wound, an explosion close by and a man going down beside him each add. cools: how much of that he gets over in a second. most: how much he takes before he pulls back.
 * back: how far he will go for something to get behind, m. calm: how long he stays down there, s. again: how long before he will do it again, s.
 */
const HEAT = { near: 0.17, by: 0.08, hit: 0.5, blast: 0.6, dead: 0.5, cools: 0.32, most: { bold: 3.1, steady: 2.4, wary: 1.9 }, back: 24, calm: [2.4, 4.6], again: [13, 21] };
/** Going away from you while you can see him: he keeps his front to you and shoots, and steps backwards. pace: how fast, m/s. to: from further off than this, m, he turns and runs. from, till: how nearly straight away from you it has to be for him to begin that, and to give it up (1: straight away, 0: across). out: how long you have to have been out of sight before he turns his back, s. veer: how much he goes from side to side. */
const BACKING = { pace: 2.7, to: 48, from: 0.25, till: 0.05, out: 0.5, veer: 0.4 };
/** Going round to your side. from, to: how far off you may be, m. angles: how far round, radians. every: how long between one time and the next, for each of them, s. */
const ROUND = { from: 11, to: 46, angles: [1.2, 1.7, 0.85], every: [15, 27] };
/** Looking for you. after: how long you have been out of sight when they begin, s. reach: how far from there they look at first, m, how much farther with each second, and at most. pace: m/s. */
const SEEK = { after: 4.5, reach: [4, 0.8, 20], pace: 2.5 };
const SHY = 20; // a sniper lets nobody come nearer than this, m

/** squad: { men, random, voices }. groundAt and collide as for characters. around(x, z, r): solid things nearby. waterAt: as for characters. ruins() and combat() as for the squad. */
export function createTactics({ men, random, groundAt, collide, waterAt = () => -Infinity, around, ruins, combat, voices, known, spoils = () => null, him = () => null }) {
  const between = ([a, b]) => lerp(a, b, random()), at = (m) => m.inst.object.position, a = new THREE.Vector3(), b = new THREE.Vector3(), a2 = new THREE.Vector3();
  const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z), clear = (x, y, z, eye) => combat().clear(a.set(x, y, z), b.copy(eye));
  /** From how far off his gun is no use, and he had better get closer. */
  const reachOf = (m) => (scoped(m.post.weapon) ? LONG - 6 : m.post.weapon === 'rocket' ? FLAT : FAR);
  const eyeOf = (foe) => foe.inst.core().setY(foe.inst.core().y + 0.3);
  /** Whether there is room to stand somewhere, on much the same level. */
  const roomy = (x, z, y, r = 0.36) => { const h = groundAt(x, z, y + 0.42); if (Math.abs(h - y) > 0.9) return false; const [u, v] = collide(x, z, r, h); return Math.hypot(u - x, v - z) < 0.02; };

  // ── Cover ───────────────────────────────────────────────────────────────
  /** Hidden from an eye there when down on one knee. */
  const hidden = (x, y, z, eye) => { const dx = eye.x - x, dz = eye.z - z, d = Math.hypot(dx, dz) || 1, sx = (dz / d) * 0.2, sz = (-dx / d) * 0.2; return !clear(x + sx, y + 1, z + sz, eye) && !clear(x - sx, y + 1, z - sz, eye) && !clear(x, y + 0.5, z, eye); };
  /** The enemy has come round far enough to see him there, and not just an elbow. */
  const found = (x, y, z, eye) => clear(x, y + 0.95, z, eye) || clear(x, y + 0.5, z, eye);
  /** How to shoot from there: { over: true, x, z } standing up, or bent low { over: false, x, z }, there or a step to one side; or null. */
  function peek(x, y, z, eye) {
    if (clear(x, y + 1.42, z, eye)) return { over: true, x, z };
    const dx = eye.x - x, dz = eye.z - z, d = Math.hypot(dx, dz) || 1, first = random() < 0.5 ? 1 : -1;
    for (const out of [0.75, 1.2, 1.7]) for (const side of SIDES) { const s = side * first * out, u = x + (dz / d) * s, v = z - (dx / d) * s; const g = groundAt(u, v, y + 0.42); if (roomy(u, v, y) && clear(u, g + 1.32, v, eye)) return { over: !clear(u, g + 1.02, v, eye), x: u, z: v }; }
    return null;
  }
  /** The best place for him to get behind, or null: { x, z, y, peek }. haste: under fire, so the nearest will do. nearer: on his way in, so it has to be closer to the enemy than he is now. tight: only a step or two away. back: well away from the enemy, whether or not there is anything to shoot at from there. near: he only wants to keep watch, so as close to where he is as may be. */
  function findCover(m, foe, haste, nearer = false, tight = false, back = false, near = false) {
    const p = at(m), t = foe.inst.object.position, eye = eyeOf(foe), now = flat(p, t), reach = back ? HEAT.back : tight ? 3.4 : nearer ? STEP : m.skulk > 0 ? AFAR : LOOK, hold = near ? now : back ? now + 11 : nearer ? Math.max(m.post.hold, now - 13) : now > reachOf(m) ? now : scoped(m.post.weapon) ? Math.max(now, SHY + 12) : m.post.hold, list = [], seen = new Set(), from = ruins().wayTo(p.x, p.z, reach * 1.5);
    const fuel = [...around(p.x, p.z, reach)].filter((s) => s.barrel || s.what === 'tank' || s.car?.fire); // not the best thing to shelter beside
    const others = men.filter((o) => o !== m && o.alive).map((o) => o.act?.spot ?? at(o)), bearing = (q) => Math.atan2(q.x - t.x, q.z - t.z);
    for (const s of [...around(p.x, p.z, reach)]) {
      const g = groundAt(s.x, s.z); if (s.soft || s.barrel || s.top < g + 0.75 || s.low > g + 0.5 || (s.kind === 'post' && s.r < 0.17)) continue;
      const ax = s.x - t.x, az = s.z - t.z, n = Math.hypot(ax, az) || 1, ux = ax / n, uz = az / n;
      const thick = s.kind === 'block' ? Math.min(s.hx / Math.max(1e-3, Math.abs(s.c * ux - s.s * uz)), s.hz / Math.max(1e-3, Math.abs(s.s * ux + s.c * uz))) : s.kind === 'post' ? s.r : s.reach * 0.8;
      const [x, z] = collide(s.x + ux * (thick + 0.62), s.z + uz * (thick + 0.62), 0.5, groundAt(s.x, s.z)), key = `${Math.round(x / 0.7)},${Math.round(z / 0.7)}`; if (seen.has(key)) continue; seen.add(key);
      const spot = { x, z, y: groundAt(x, z) }, off = flat(spot, t); if (off < 5 || (nearer && off > now - 4) || (back && (off < now + 3 || off > Math.max(now + 6, 48))) || waterAt(x, z) > spot.y + 0.35 || others.some((o) => flat(o, spot) < 1.7)) continue;
      if (flat(spot, p) < (tight ? 0.4 : 1.3) && m.spent) continue; // time to go somewhere else
      const been = tight ? 0 : m.past.reduce((n, q) => (flat(q, spot) < 2.8 ? Math.max(n, 1 - (clock - q.t) / BACK) : n), 0); if (been > (haste ? 0.8 : 0.3)) continue; // and not straight back to where he has just come from
      const run = flat(spot, p), side = Math.min(1.2, ...others.map((o) => Math.abs(Math.atan2(Math.sin(bearing(o) - bearing(spot)), Math.cos(bearing(o) - bearing(spot))))));
      // Running across in front of the enemy, or toward him, is the last thing he wants when he is under fire
      const u = clamp(((t.x - p.x) * (x - p.x) + (t.z - p.z) * (z - p.z)) / (run * run || 1)), pass = Math.hypot(p.x + (x - p.x) * u - t.x, p.z + (z - p.z) * u - t.z);
      list.push({ spot, cost: been * 12 + (fuel.some((q) => flat(q, spot) < (q.car ? 4.5 : 2.6)) ? (fuel.some((q) => q.car) ? 9 : 3) : 0) + run * (haste ? 1.5 : 0.6) + Math.abs(off - hold) * (haste ? 0.25 : 1) + Math.max(0, 6 - pass) * 2 - side * (m.temper === 'steady' ? 5 : 3.5) + others.reduce((n, o) => n + Math.max(0, 6 - flat(o, spot)), 0) * 0.9 + random() * 2 });
    }
    list.sort((q, r) => q.cost - r.cost); let spare = null;
    for (const { spot } of list.slice(0, 44)) {
      if (!roomy(spot.x, spot.z, spot.y) || !hidden(spot.x, spot.y, spot.z, eye)) continue;
      if (from.far(spot.x, spot.z) > reach * 1.5) continue; // the far side of a long wall
      if (nearer || back) return spot;
      spot.peek = peek(spot.x, spot.y, spot.z, eye); if (spot.peek || (haste && random() < 0.5)) return spot; spare ??= spot;
    }
    return !back && (haste || m.blind < 2) ? spare : null; // nowhere to shoot from: he will lie in wait there, for a while
  }
  let tick = 0, clock = 0, truce = 0; const turn = (m) => tick % men.length === men.indexOf(m); // looking for cover takes a little working out, so they take turns, a frame each
  function takeCover(m, foe, haste = false, nearer = false, tight = false) {
    const spot = findCover(m, foe, haste, nearer, tight); if (!spot) return false; const p = at(m), far = flat(spot, p);
    if (!tight) { m.bursts = scoped(m.post.weapon) ? 1 + Math.round(random()) : Math.round(between(TEMPERS[m.temper].stay)); /* one shot or two from the same place, and a sniper is gone */ if (far > 2) { m.past = [...m.past.filter((q) => clock - q.t < BACK), { x: p.x, z: p.z, t: clock }].slice(-4); m.since = clock; } } m.spent = false; m.blind = 0;
    if (haste && far > 3 && m.sight) voices.shout(m, 'cover', { chance: 0.5, wait: 0.15 }); else if (!haste && far > 5) voices.shout(m, 'round', { chance: 0.35 });
    begin(m, 'run', { spot, way: ruins().wayTo(spot.x, spot.z, (nearer ? STEP : m.skulk > 0 ? AFAR : LOOK) * 1.8), most: 1.5 + flat(spot, at(m)) / 2.4, haste, coming: nearer }); return true;
  }

  /** Too hot for him: back, out of it, to something that hides him, or failing that just away. Says whether he is off. */
  function fallBack(m, foe) {
    const p = at(m), t = at(foe), spot = findCover(m, foe, true, false, false, true) ?? open(m, p, t); if (!spot) { m.broke = 2.5; return false; }
    m.heat = 0; m.broke = between(HEAT.again); m.wide = Math.min(m.wide, 2); m.bide = Math.max(m.bide, 9); m.since = -99; m.spent = false; m.blind = 0; m.bursts = 1; if (m.mans) spoils().quit(m); m.past = [...m.past, { x: p.x, z: p.z, t: clock }].slice(-4); voices.shout(m, 'cover', { chance: 0.8, urgent: true });
    begin(m, 'run', { spot, way: ruins().wayTo(spot.x, spot.z, HEAT.back * 1.8), most: 2 + flat(spot, p) / 2.6, haste: true, back: true }); return true;
  }
  /** Somewhere to run to when there is nothing to get behind. */
  function open(m, p, t) {
    const b = Math.atan2(p.x - t.x, p.z - t.z); for (const a of [0, 0.5, -0.5, 1, -1]) { const x = p.x + Math.sin(b + a) * 11, z = p.z + Math.cos(b + a) * 11, y = groundAt(x, z); if (waterAt(x, z) < y + 0.35 && roomy(x, z, y) && ruins().wayTo(x, z, 20).far(p.x, p.z) < 18) return { x, z, y }; } return null;
  }
  /** Round to one side of him, wide, while the others keep him busy: { x, z } to pass and { x, z } to end up at, or null. */
  function findRound(m, foe) {
    const p = at(m), t = at(foe), eye = eyeOf(foe), d = flat(p, t), b = Math.atan2(p.x - t.x, p.z - t.z), R = clamp(d, 13, 25), others = men.filter((o) => o !== m && o.alive && o.alert).map((o) => { const q = o.act?.to ?? at(o); return Math.atan2(q.x - t.x, q.z - t.z); }); let best = null;
    const point = (a, r) => { const x = t.x + Math.sin(a) * r, z = t.z + Math.cos(a) * r, y = groundAt(x, z); return waterAt(x, z) > y + 0.35 || !roomy(x, z, y) ? null : { x, z, y }; };
    for (const s of SIDES) for (const turned of ROUND.angles) {
      const to = point(b + s * turned, R), by = point(b + (s * turned) / 2, Math.max(R, d) * 1.12 + 2); if (!to || !by) continue; const alone = Math.min(1.2, ...others.map((o) => Math.abs(Math.atan2(Math.sin(o - b - s * turned), Math.cos(o - b - s * turned)))));
      const good = alone * 3 + (clear(to.x, to.y + 1.2, to.z, eye) ? 0 : 1.5) + (clear(by.x, by.y + 1.2, by.z, eye) ? 0 : 2) + random(); if (!best || good > best.good) best = { good, by, to };
    }
    if (!best) return null; const { by, to } = best; return ruins().wayTo(to.x, to.z, R * 3).far(by.x, by.z) < R * 2 && ruins().wayTo(by.x, by.z, R * 3).far(p.x, p.z) < R * 2.4 ? best : null;
  }
  const HEAVY = (m) => m.post.weapon === 'launcher' || scoped(m.post.weapon) || m.post.weapon === 'rocket', up = () => men.filter((m) => m.alive && m.alert && !m.ride);
  function goRound(m, foe, d) {
    if (m.wide > 0 || m.stays || m.serves || HEAVY(m) || (m.temper === 'bold' && random() < 0.5) || d < ROUND.from || d > ROUND.to || lost()) return false; const all = up(); if (all.length < 2 || all.filter((o) => o.act?.kind === 'flank').length >= Math.max(1, Math.floor(all.length / 3))) return false;
    m.wide = between(ROUND.every); const way = findRound(m, foe); if (!way) return false; m.spent = false; voices.shout(m, 'round', { chance: 0.7 }); begin(m, 'flank', { to: way.to, legs: [way.by, way.to].map((q) => ({ ...q, way: ruins().wayTo(q.x, q.z, 60) })), most: 14 }); return true;
  }
  // ── Looking for him ─────────────────────────────────────────────────────
  /** Whether they no longer know where he is. */
  const lost = () => known.empty || known.age > SEEK.after;
  /** Somewhere he might be, for one of them to go and look. The longer it takes, the warmer they get: nobody hides from them for ever. */
  function hunch(m) {
    const p = at(m), t = him() ?? known.p, warm = known.blind ? 0 : clamp((known.age - 6) / 45, 0, 0.8), [from, more, most] = SEEK.reach, r = Math.min(most, from + more * known.age), cx = lerp(known.p.x, t.x, warm), cz = lerp(known.p.z, t.z, warm), others = men.filter((o) => o !== m && o.alive && o.act?.kind === 'seek').map((o) => o.act.to); let best = null;
    for (let i = 0; i < 9; i++) {
      const a = random() * 6.283, d = Math.sqrt(random()) * r, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, y = groundAt(x, z); if (waterAt(x, z) > y + 0.35 || !roomy(x, z, y)) continue;
      const good = (clear(x, y + 1, z, a2.copy(m.inst.core())) ? 0 : 2) + Math.min(6, ...others.map((o) => flat(o, { x, z }))) * 0.5 - Math.hypot(x - p.x, z - p.z) * 0.06 + random(); if (!best || good > best.good) best = { good, x, z, y };
    }
    if (!best) return null; const way = ruins().wayTo(best.x, best.z, 45); return way.far(p.x, p.z) < 45 ? { to: best, way } : null;
  }
  /** He goes looking, if there are not enough of them at it. */
  function seek(m, d) {
    if (!lost() || m.stays || m.serves || HEAVY(m) || d > 26) return false; const all = up(), n = all.filter((o) => o.act?.kind === 'seek').length; if (n >= Math.max(1, Math.ceil(all.length * 0.6))) return false;
    const go = hunch(m); if (!go) return false; if (!n) voices.shout(m, 'round', { chance: 0.5 }); begin(m, 'seek', { ...go, left: 2 + Math.floor(random() * 3), pause: 0 }); return true;
  }
  // ── Something bigger to shoot with ──────────────────────────────────────
  /** Whether there is a gun he had better go for: one lying about, or one that stands there with nobody at it. */
  function plunder(m, d) {
    const s = spoils(); if (!s || m.serves || m.mans || HEAVY(m) || m.loot > clock || d < 8) return false; m.loot = clock + 2 + random() * 2; const find = s.look(m, known.p); if (!find) return false;
    voices.shout(m, 'cover', { chance: 0.5 }); begin(m, 'fetch', { find, to: find, way: ruins().wayTo(find.x, find.z, 45), most: 3 + flat(find, at(m)) / 2.5 }); return true;
  }

  // ── Doing one thing after another ───────────────────────────────────────
  function begin(m, kind, more = {}) { m.act = { kind, t: 0, ...more }; m.inst.gait.spry = false; m.inst.gait.haste = kind === 'dodge' || more.haste ? 1.35 : 1; }
  /** Somebody is shooting at them from a long way off. Out of his sight first; then in, two at a time, from one bit of cover to the next, or weaving across the open. */
  function closeIn(m, foe) {
    const p = at(m), safe = hidden(p.x, p.y, p.z, eyeOf(foe)), lob = m.post.weapon === 'launcher' && flat(p, at(foe)) < LOB - 4 && m.blind < 3 && (random() < 0.4 || men.some((o) => o !== m && o.alive)), wait = () => begin(m, 'hide', { spot: { x: p.x, z: p.z, y: p.y }, wait: 2 + random() * 3 });
    if (m.stays) { if (safe && random() < 0.7) return wait(); if (takeCover(m, foe, !safe)) return; if (safe) return wait(); if (m.skulk > 0 && ++m.blind > 2) m.skulk = 0; return hold(m, m.skulk > 0 ? 0.6 : 3 + random() * 3, true); } // he keeps to where he is posted, and an officer with nowhere to hide runs for it
    if (!safe || lob) { if (takeCover(m, foe, !safe)) return; if (safe) return wait(); }
    if (safe && (m.linger-- > 0 || men.filter((o) => o !== m && o.alive && o.act?.coming).length >= RUSHES)) return wait();
    if (takeCover(m, foe, false, true)) return;
    begin(m, 'rush', { most: 7 + random() * 5, dash: 0.6 + random() * 0.6, veer: 0, side: random() < 0.5 ? 1 : -1, turn: 1, coming: true });
  }
  /** One who has been sent in and hasn't had him in sight for so long, s, goes looking: too far off to do any good, like somebody out of reach. */
  const astray = (m, d) => d > reachOf(m) || (m.hunts && m.unseen > 12 && d > 9);
  /** What next? */
  function decide(m, foe) {
    if (!turn(m)) return;
    const d = flat(at(m), foe.inst.object.position);
    if (m.serves && d > NIGH) return begin(m, 'serve', { n: 0, low: 0, till: 1 + random() * 3 });
    if (plunder(m, d) || seek(m, d)) return;
    if (astray(m, d)) return closeIn(m, foe);
    if (scoped(m.post.weapon) && d < SHY && m.broke <= 0 && fallBack(m, foe)) return;
    if (m.spooked) { m.spooked = false; if (takeCover(m, foe, true)) return; } // shot at out of nowhere: behind something first
    if (goRound(m, foe, d)) return;
    if (charges(m, d)) return charge(m);
    if (clock - m.since < 9 && m.sight && d > 6 && d < m.post.hold + 9) { if (!toss(m, foe, d, 0.5)) hold(m, 2.5 + random() * 3); return; } // he has only just come here
    if ((d < 45 || scoped(m.post.weapon)) && takeCover(m, foe)) return;
    if (!toss(m, foe, d, 0.6)) hold(m, 6 + random() * 6);
  }
  const charges = (m, d) => m.temper === 'bold' && m.bide <= 0 && d < 40 && men.filter((o) => o !== m && o.alive && o.act?.kind === 'rush').length < RUSHES;
  function charge(m) { voices.shout(m, ['press', 'round'], { chance: 0.6 }); begin(m, 'rush', { most: 8 + random() * 5, dash: 1.2 + random() * 1.1, veer: 0, side: random() < 0.5 ? 1 : -1, turn: 1 }); }
  /** Stands his ground, or goes down on one knee, and shoots from there. */
  function hold(m, most, low = random() < 0.55) { begin(m, 'stand', { most, low, side: 0, turn: low ? 60 : 3 + random() * 4 }); }
  /** He has shot from here long enough. Another place, if there is a better one; if not, he stays. Says whether he is off. */
  function moveOn(m, foe, d) {
    if (!turn(m)) return false; if (plunder(m, d) || seek(m, d)) return true; if (astray(m, d)) { closeIn(m, foe); return m.act.kind !== 'hide'; } if (goRound(m, foe, d)) return true; if (charges(m, d)) { charge(m); return true; }
    m.spent = true; if (takeCover(m, foe)) return true; m.spent = false; m.bursts = Math.ceil(between(TEMPERS[m.temper].stay) / 2); return false;
  }

  // ── Grenades ────────────────────────────────────────────────────────────
  const hand = new THREE.Vector3(), mark = new THREE.Vector3(), goal = new THREE.Vector3();
  /** Where to throw from a point for it to end up at another, for the way it rolls on: moves the second one there. Low if it goes, or else high, over what he is behind. Returns { land, lift }. */
  function reckon(m, from, to) {
    goal.copy(to); let best = null;
    for (const lift of [0, 0.95]) {
      const p = goal.clone(); let { land } = combat().arc(m, from, p, { ...TOSS, lift });
      for (let i = 0; i < 2 && flat(land, goal) > 0.8 && flat(land, goal) < 9; i++) { p.x += (goal.x - land.x) * 0.8; p.z += (goal.z - land.z) * 0.8; ({ land } = combat().arc(m, from, p, { ...TOSS, lift })); }
      const off = flat(land, goal); if (!best || off < best.off) best = { off, land, lift, p }; if (off < 2) break;
    }
    to.copy(best.p); return best;
  }
  /** Throws one at the enemy, if it is time for one, he has any left, and it would come down near him and not near a friend. chance: how likely he is to think of it. */
  function toss(m, foe, d, chance) {
    if (!(m.frags > 0) || truce > 0 || d < TOSS.from || d > TOSS.to || random() > chance) return false; const t = at(foe), v = foe.inst.gait.vel, p = at(m), k = random() * 6.283, off = between(TOSS.stray);
    mark.set(t.x + v.x * 0.5 + Math.sin(k) * off, 0, t.z + v.y * 0.5 + Math.cos(k) * off); mark.y = groundAt(mark.x, mark.z, t.y + 0.5) + 0.1; const n = flat(mark, p) || 1; hand.set(p.x + ((mark.x - p.x) / n) * 0.4, p.y + 1.75, p.z + ((mark.z - p.z) / n) * 0.4);
    const spot = mark.clone(), { land } = reckon(m, hand, mark);
    if (flat(land, t) > 4 || flat(land, p) < 6 || men.some((o) => o !== m && o.alive && flat(at(o), land) < 5)) { truce = 0.3; m.eager = true; return false; } // not from here: he tries again when he steps out
    truce = between(TOSS.every); m.frags--; m.eager = false; voices.shout(m, 'frag', { urgent: true }); begin(m, 'throw', { at: spot, spot: m.act?.spot ?? null, thrown: false }); return true;
  }
  /** Gun up and on him. */
  function aim(m, c, d) { m.inst.set('stance', 'aim'); m.inst.aimAt(c, { lob: lobFor(m.post.weapon, d, HIGH) }); }
  /** Gun down, looking the way he is going, or at something. */
  function lower(m, x, z) { m.inst.set('stance', 'ready'); m.inst.aimAt(null); const p = at(m); if (Math.hypot(x - p.x, z - p.z) > 0.1) m.inst.gait.watch = Math.atan2(x - p.x, z - p.z); }
  /** On his way to (nx, nz), left m from where he will stop. Shows nobody his back who can shoot at it: if that way leads away from the enemy, he goes backwards, gun up, shooting. Says whether he does; if not, he is to turn and run. */
  function backs(m, dt, { c, d, walk, shoot }, nx, nz, left) {
    const { act, inst } = m, g = inst.gait, p = at(m), ax = p.x - c.x, az = p.z - c.z, dx = nx - p.x, dz = nz - p.z, n = Math.hypot(dx, dz) || 1, away = (ax * dx + az * dz) / (n * (Math.hypot(ax, az) || 1));
    act.out = m.sight ? 0 : (act.out ?? 9) + dt; g.spry = d < BACKING.to && act.out < BACKING.out && away > (g.spry ? BACKING.till : BACKING.from); if (!g.spry) return false;
    act.most += dt * 0.5; aim(m, c, d); g.duck = 0.25; shoot(); act.sway ??= random() * 6; const w = left > 3 ? BACKING.veer * Math.sin(act.sway + act.t * 1.9) : 0; // slower than running, so it may take him longer
    walk(m, dt, dx / n - (dz / n) * w, dz / n + (dx / n) * w, Math.min(BACKING.pace * m.legs, 0.5 + left * 2)); return true;
  }
  /** Keeps to a spot. Returns how far off it he is. */
  function settle(m, x, z, pace) { const p = at(m), dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), v = d > 0.12 ? Math.min(pace, d * 3.2) : 0; m.inst.gait.go((dx / (d || 1)) * v, (dz / (d || 1)) * v); return d; }

  const DO = {
    run(m, dt, now) {
      const { foe, c, d, walk } = now, { act, inst } = m, p = at(m), { spot } = act, left = flat(p, spot), [nx, nz] = act.way.next(p.x, p.z);
      if (left >= 0.3 && act.t <= act.most && backs(m, dt, now, nx, nz, left)) return;
      // A short hop he makes facing the enemy; anything longer, out of his sight or across it, he turns and runs for, bent low
      if (left < 2.2 && (act.short ?? (act.short = act.t < 0.05))) aim(m, c, d); else if (left < 1.1) lower(m, c.x, c.z); else lower(m, nx, nz);
      inst.gait.duck = left < 1.1 ? 0.7 : 0.3;
      if (left < 0.3 || act.t > act.most) return left < 1.2 && !found(spot.x, spot.y, spot.z, eyeOf(foe)) ? begin(m, 'hide', { spot, wait: act.back ? between(HEAT.calm) : between(TEMPERS[m.temper].hide) * (act.haste ? 1.2 : 0.7) + (act.coming ? 1 + random() * 2.4 : 0) }) : hold(m, 4 + random() * 3, true); // out in the open after all: he makes the best of it
      walk(m, dt, nx - p.x, nz - p.z, Math.min((act.haste ? RUN + 0.4 : RUN) * m.legs, 0.5 + Math.sqrt(left * (act.haste ? 14 : 10)))); // easing off in time to stop there
    },
    hide(m, dt, { foe, c, d }) {
      const { act, inst } = m, p = at(m), { spot } = act; settle(m, spot.x, spot.z, 1.3); lower(m, c.x, c.z); inst.gait.duck = 1;
      if ((act.check = (act.check ?? 0.3) - dt) < 0) { act.check = 0.3; const q = flat(p, spot) < 0.4 ? spot : p; act.seen = found(q.x, q.y, q.z, eyeOf(foe)) ? (act.seen ?? 0) + 1 : 0; }
      // Found out: round to the other side of it, if that will do. If he has only just got here he fights it out where he is; else somewhere else, quickly
      if (act.seen > 1 || d < 4) { if (!turn(m)) return; m.spent = true; if (charges(m, d)) return charge(m); if (d > 4 && takeCover(m, foe, true, false, true)) return; if (clock - m.since < 6 || !takeCover(m, foe, true)) hold(m, 2.4 + random() * 2.2, d > 6); return; }
      if (act.t < act.wait) return;
      if (toss(m, foe, d, m.sight || m.blind < 1 ? 0.55 : 0.95)) return; // all the more when he is keeping out of sight
      const glance = d > reachOf(m) && m.post.weapon !== 'launcher'; if (glance && random() < (m.skulk > 0 ? 0.25 : 0.65)) return decide(m, foe); // too far off to shoot back: on his way, or a quick look over the top first
      if ((m.bursts <= 0 || charges(m, d)) && moveOn(m, foe, d)) return;
      const way = (spot.peek = peek(spot.x, spot.y, spot.z, eyeOf(foe))); if (!way) { if (++m.blind > 2) m.bursts = 0; act.wait = act.t + 1.2 + random() * 1.4; return; } // he waits for him to show himself, and only then goes looking
      m.next = Math.max(m.next, 0.3 + random() * 0.3); m.left = 0; if (!glance) voices.shout(m, 'fire', { chance: 0.22, wait: 0.2 }); begin(m, 'peek', { spot, way, fired: false, again: random() < TEMPERS[m.temper].twice && m.post.weapon !== 'launcher' && !scoped(m.post.weapon), glance: glance ? 0.8 + random() * 0.7 : 0 });
    },
    peek(m, dt, { foe, c, d, shoot }) {
      const { act, inst } = m, { way, spot } = act; aim(m, c, d); inst.gait.duck = way.over ? 0 : 0.35;
      const off = settle(m, way.x, way.z, 1.9);
      if (!act.tried && off < 0.25 && !act.fired && !m.left && truce <= 0) { act.tried = true; if (toss(m, foe, d, m.eager ? 0.9 : 0.25)) return; }
      // Out where he meant to be and still no shot: a little further
      act.blind = off < 0.2 && (!m.sight || inst.cramped) ? (act.blind ?? 0) + dt : 0;
      if (act.blind > 0.45) { act.blind = 0; const ux = way.over ? (c.z - spot.z) / d : way.x - spot.x, uz = way.over ? (spot.x - c.x) / d : way.z - spot.z, n = Math.hypot(ux, uz) || 1, x = way.x + (ux / n) * 0.45, z = way.z + (uz / n) * 0.45; if ((act.steps = (act.steps ?? 0) + 1) < 4 && roomy(x, z, spot.y)) act.way = { ...way, x, z }; else act.t = 9; }
      if (off < 0.5 && inst.gait.ducked < 0.5 && shoot()) { act.fired = true; if (!m.left && act.again) { act.again = false; act.fired = false; act.until = act.t + 4; m.next = Math.min(m.next, 1.4); } }
      if (act.glance && act.t > act.glance) { m.bursts--; return begin(m, 'hide', { spot, wait: 0.5 + random() * 1.5 }); }
      act.dark = m.sight ? 0 : (act.dark ?? 0) + dt; if (act.dark > 2 && !act.fired) { if (++m.blind > 2) m.bursts = 0; return begin(m, 'hide', { spot, wait: 0.8 + random() * 1.4 }); } // nobody to be seen from here
      if ((act.fired && !m.left && (act.done = (act.done ?? 0) + dt) > 0.35) || act.t > (act.until ?? (scoped(m.post.weapon) ? 5 : 3.6))) { if (act.fired || act.until) { m.blind = 0; voices.shout(m, 'reload', { chance: 0.22, wait: 0.5 }); } m.bursts--; begin(m, 'hide', { spot, wait: between(TEMPERS[m.temper].hide) }); }
    },
    // Wide round to one side of him, low and fast, and down behind something there
    flank(m, dt, now) {
      const { foe, d, walk } = now, { act, inst } = m, p = at(m), leg = act.legs[0]; if ((m.sight && d < 9) || act.t > act.most) return decide(m, foe);
      if (flat(p, leg) < 1.3) { act.legs.shift(); if (act.legs.length) return; m.since = -99; if (takeCover(m, foe)) return; return hold(m, 4 + random() * 3, true); }
      const [nx, nz] = leg.way.next(p.x, p.z); if (backs(m, dt, now, nx, nz, 9)) return; lower(m, nx, nz); inst.gait.duck = 0.3; walk(m, dt, nx - p.x, nz - p.z, RUN * m.legs);
    },
    // From one place he might be in to the next, gun ready, with a look round at each
    seek(m, dt, { foe, d, walk }) {
      const { act, inst } = m, p = at(m), g = inst.gait; if (m.sight || !lost()) return decide(m, foe); g.duck = 0.12;
      if (act.pause > 0) { act.pause -= dt; g.go(0, 0); g.watch = act.face + Math.sin(act.pause * 2.6) * 1.1; if (act.pause > 0) return; if (--act.left <= 0) { act.left = 1; m.since = -99; } const go = hunch(m); if (!go) { if (!takeCover(m, foe)) hold(m, 3 + random() * 2, true); return; } Object.assign(act, go, { t: 0 }); return; }
      if (flat(p, act.to) < 1.2 || act.t > 9) { act.face = g.heading; act.pause = 0.9 + random() * 1.1; return; }
      const [nx, nz] = act.way.next(p.x, p.z); lower(m, nx, nz); walk(m, dt, nx - p.x, nz - p.z, SEEK.pace * m.legs);
    },
    // Off to get hold of something bigger, and back into it with that
    fetch(m, dt, now) {
      const { foe, d, walk } = now, { act, inst } = m, p = at(m), s = spoils(), { find } = act; if (act.got) { inst.gait.go(0, 0); if (inst.changing && act.t < 4) return; m.since = -99; if (!takeCover(m, foe)) hold(m, 5, true); return; }
      if (act.t > act.most || !s?.there(find)) { m.loot = clock + 6; return decide(m, foe); }
      if (flat(p, find) < (find.heavy ? 0.5 : 0.9)) { if (find.heavy) { m.mans = find.heavy; s.man(m, find.heavy); return begin(m, 'man', { low: 0, idle: 0 }); } if (inst.changing || inst.acting) return inst.gait.go(0, 0); s.take(m, find); act.got = true; act.t = 0; return; }
      const [nx, nz] = act.way.next(p.x, p.z); if (backs(m, dt, now, nx, nz, flat(p, find))) return; lower(m, nx, nz); inst.gait.duck = 0.3; walk(m, dt, nx - p.x, nz - p.z, flat(p, find) < 2 ? 2 : RUN * m.legs);
    },
    // At one of the big guns, until it is empty, or gets too hot, or there is nobody to shoot at from it
    man(m, dt, { foe, t, d, walk, man }) {
      const h = m.mans; if (!h) return decide(m, foe); const { act, inst } = m, p = at(m), g = inst.gait, s = spoils(), seat = h.seat(), off = Math.hypot(seat.x - p.x, seat.z - p.z); act.low = Math.max(0, act.low - dt); act.idle = known.age > 3 ? act.idle + dt : 0;
      if (h.broken || h.owner || !(h.shells > 0) || d < 6 || off > 3 || act.idle > 14 || !s.reaches(h, t)) { s.quit(m); m.loot = clock + 9; return decide(m, foe); }
      g.duck = act.low > 0 ? 1 : 0.05; g.watch = seat.yaw; settle(m, seat.x, seat.z, 2.6); inst.work(off < 0.6 && !act.low ? h.grip() : null); if (h.gun.auto && !act.low && off < 0.6) man(h, dt);
    },
    // At his gun, whatever comes: up and at work, to and fro between it and its shells, and down behind the bags for a moment when a shot comes close
    serve(m, dt, { foe, d, walk }) {
      const { act, inst } = m, p = at(m), g = inst.gait; if (d < NIGH) return decide(m, foe); const { at: [x, z] } = m.beat[act.n % m.beat.length], left = Math.hypot(x - p.x, z - p.z);
      act.low = Math.max(0, act.low - dt); g.duck = act.low > 0 ? 1 : 0.06; if (left > 0.5) { const [nx, nz] = (act.way ??= ruins().wayTo(x, z)).next(p.x, p.z); lower(m, nx, nz); return walk(m, dt, nx - p.x, nz - p.z, left > 2 ? RUN * 0.85 : m.stroll); }
      if (act.low > 0) { lower(m, foe.inst.object.position.x, foe.inst.object.position.z); return g.go(0, 0); }
      lower(m, p.x + Math.sin(m.face), p.z + Math.cos(m.face)); settle(m, x, z, 1); if (act.t > act.till) { act.n++; act.way = null; act.till = act.t + 2.6 + random() * 3.4; }
    },
    // In by bounds: a run with the gun held across him, then a few steps slow and steady with it up, shooting, and off again
    rush(m, dt, { foe, t, c, d, walk, shoot, toward }) {
      const { act, inst } = m, p = at(m), { near } = TEMPERS.bold, last = d < near + 4.5;
      if (act.t > act.most && d > 3) { m.bide = between(BIDE); return decide(m, foe); }
      if (d > near + (act.close ? 2 : 0) || !m.sight) {
        act.close = false; const [nx, nz] = toward(p, t), dx = nx - p.x, dz = nz - p.z;
        if ((act.dash -= dt) < 0) { const far = d > FAR; act.up = !act.up && m.sight && !far; act.dash = act.up ? 1.1 + random() * 0.8 : far ? 0.75 + random() * 0.7 : 1.3 + random() * 1.2; if (!act.up) act.veer = (act.veer > 0 ? -1 : act.veer < 0 ? 1 : act.side) * (far ? 0.3 + random() * 0.35 : 0.12 + random() * 0.24); }
        const up = last || act.up, w = m.sight && d > 9 ? act.veer : 0, cw = Math.cos(w), sw = Math.sin(w);
        if (up) { aim(m, c, d); if (d < 24) shoot(); } else lower(m, p.x + dx * cw + dz * sw, p.z + dz * cw - dx * sw);
        inst.gait.duck = up ? 0.1 : 0.3; return walk(m, dt, dx * cw + dz * sw, dz * cw - dx * sw, last ? 2.5 : up ? 1.7 : RUN * m.legs);
      }
      aim(m, c, d); inst.gait.duck = 0.1; shoot(); act.close = true; circle(m, dt, t, d, near - 0.6, 1.9);
    },
    stand(m, dt, { foe, t, c, d, walk, shoot, toward }) {
      const { act, inst } = m, p = at(m); if (act.t > act.most) return decide(m, foe);
      // Out of sight, he watches for him to come out for a while before he goes after him
      act.dim = m.sight ? 0 : (act.dim ?? 0) + dt; const far = !m.stays && (d > m.post.hold + 9 && !scoped(m.post.weapon)) || (!m.stays && act.dim > 3); aim(m, c, d); inst.gait.duck = act.low && !act.side && !far ? 0.85 : 0.12; shoot(); if (m.stays && d > FAR) return inst.gait.go(0, 0);
      if (far) { const [nx, nz] = toward(p, t); return walk(m, dt, nx - p.x, nz - p.z, d > m.post.hold + 14 ? 3.6 : 2.6); }
      if (scoped(m.post.weapon) && d > 14) return inst.gait.go(0, 0); // steady, with the scope on you
      circle(m, dt, t, d, Math.max(4.5, m.post.hold - 3), 1.5);
    },
    // Up on his feet, round to face him, and over it goes, with a step into it. Then back down behind whatever he had
    throw(m, dt, { foe, c }) {
      const { act, inst } = m, g = inst.gait, p = at(m), step = act.thrown && !act.shut && act.t > act.from + 0.24 && act.t < act.from + 0.5 ? 1.5 : 0; g.go(Math.sin(g.heading) * step, Math.cos(g.heading) * step); g.duck = 0; lower(m, act.at.x, act.at.z); const off = Math.atan2(act.at.x - p.x, act.at.z - p.z) - g.heading, back = () => (act.spot ? begin(m, 'hide', { spot: act.spot, wait: between(TEMPERS[m.temper].hide) }) : hold(m, 2 + random() * 2));
      if (!act.thrown) {
        // Up against something tall, he goes back a pace first, for his arm and his head to come over in
        const n = flat(act.at, p) || 1, ux = (act.at.x - p.x) / n, uz = (act.at.z - p.z) / n; act.shut = combat().room(inst.core(), a.set(ux, 0, uz), 1.25) < 1.15; if (act.shut && act.t < 1.1 && roomy(p.x - ux * 0.35, p.z - uz * 0.35, p.y)) return g.go(-ux * 1.5, -uz * 1.5);
        if ((Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > 0.45 || g.ducked > 0.4) && act.t < 1.5) return; const { life } = m;
        act.thrown = !!inst.act('throw', (q) => { if (m.alive && m.life === life) { const from = combat().clear(inst.core(), q) ? q : inst.core(), to = act.at.clone(), { lift } = reckon(m, from, to); combat().lob(m, from, to, { ...TOSS, lift }); } }); act.from = act.t; if (!act.thrown && act.t > 2.1) back();
      } else if (inst.acting !== 'throw') back();
    },
    dodge(m, dt, { foe, c, d, shoot }) {
      const { act, inst } = m, g = inst.gait, [x, z] = act.dir, p = at(m);
      if (act.sprint) lower(m, p.x + x * 3, p.z + z * 3); else { aim(m, c, d); if (!g.airborne) shoot(); }
      if (act.leap && !act.up && g.speed > (act.sprint ? 2.4 : 1.7) && !g.ledge) { act.up = true; g.jump(0.8); }
      if (g.airborne) act.flew = true;
      // Lands low and gathers himself before the next thing
      if (act.t < act.last || g.airborne || (act.up && !act.flew && act.t < act.last + 0.4)) { g.duck = act.leap ? 0 : 0.25; return g.go(x * act.pace, z * act.pace); }
      g.duck = 0.6; act.rest = (act.rest ?? 0) + dt; g.go(x * 0.6, z * 0.6); if (act.rest < (act.flew ? 0.32 : 0.16)) return;
      if (act.then) { m.act = { ...act.then, t: act.then.t }; g.haste = 1; } else decide(m, foe);
    },
  };
  /** Holds his ground at about the distance he likes, and now and then moves a few steps to one side. */
  function circle(m, dt, t, d, want, pace) {
    const { act, inst } = m, p = at(m), nx = (t.x - p.x) / (d || 1), nz = (t.z - p.z) / (d || 1);
    if ((act.turn -= dt) < 0) { act.side = act.side ? 0 : (m.drift = m.drift && random() < 0.85 ? m.drift : random() < 0.5 ? 1 : -1); act.turn = act.side ? 0.9 + random() * 0.9 : 5 + random() * 4; } // now and then a few steps to one side, on the same way round as before
    if (act.side && !roomy(p.x + nz * act.side * 1.1, p.z - nx * act.side * 1.1, p.y)) act.side = m.drift = -act.side;
    if (act.low && !act.side && d > want - 4) return inst.gait.go(0, 0); // on one knee he stays where he is
    const off = d - want, push = Math.abs(off) < (act.side ? 0.6 : 2.4) ? 0 : clamp(off * 0.7, -1, 0.5) * 1.4; // feet planted, unless he is much too near or too far
    inst.gait.go(nz * act.side * pace + nx * push, -nx * act.side * pace + nz * push);
  }

  // ── Getting out of the way ──────────────────────────────────────────────
  /** Out of the line of something coming along (dx, dz), to whichever side has room, or straight back. */
  function sidestep(m, dx, dz, { sprint = false, hop = false } = {}) {
    const n = Math.hypot(dx, dz) || 1, p = at(m), first = m.drift && random() < 0.85 ? -m.drift : random() < 0.5 ? 1 : -1; dx /= n; dz /= n; let dir = null;
    for (const s of [first, -first]) if (!dir && [0.8, 1.6, 2.5].every((k) => roomy(p.x + dz * s * k, p.z - dx * s * k, p.y))) { dir = [dz * s, -dx * s]; m.drift = -s; } // the same way round as last time, or he only goes to and fro
    if (!dir) { if (!roomy(p.x + dx * 1.5, p.z + dz * 1.5, p.y)) return false; dir = [dx, dz]; sprint = false; }
    const leap = hop || random() < TEMPERS[m.temper].leap, then = m.act?.kind === 'rush' ? m.act : null; // he may only just have got here, and not be doing anything yet
    begin(m, 'dodge', { dir, sprint, leap, last: sprint ? 0.75 + random() * 0.35 : 0.5 + random() * 0.3, pace: sprint ? RUN : 2.8, then }); return true;
  }
  /** Something has just come his way. why: 'hit', 'near' (a shot went past, or struck right beside him), 'by' (struck a little further off), 'eyed' (someone close has him in his sights). (dx, dz): the way it was going. */
  function alarm(m, why, dx, dz) {
    const { act } = m; if (!m.alert || !act) return; press(m, why); const temper = TEMPERS[m.temper];
    if (act.kind === 'hide') { if (why !== 'eyed') act.wait = Math.min(act.wait + 0.25, act.t + 1.6); return; } // keeps his head down a little longer
    if (act.kind === 'dodge' || act.kind === 'run' || act.kind === 'throw' || m.due > 0 || m.shy > 0 || random() > temper.flinch * (why === 'by' ? 0.6 : 1)) return;
    m.due = (why === 'hit' ? 0.08 : 0.14) + random() * 0.2; m.from = [dx, dz, why]; m.shy = between(temper.rally);
  }
  /** It all adds up: see HEAT. */
  function press(m, why) { m.heat = Math.min(5, m.heat + (HEAT[why] ?? 0)); }
  function react(m, foe, d) {
    const [dx, dz] = m.from, { act } = m; if (!act) return;
    if (act.kind === 'man') { act.low = Math.min(2, act.low + 0.6 + random() * 0.6); return; } if (act.kind === 'fetch') return; // he has made up his mind
    if (act.kind === 'serve') { act.low = Math.min(5, act.low + 1.7 + random() * 1.7); return; }
    if (act.kind === 'peek') return begin(m, 'hide', { spot: act.spot, wait: between(TEMPERS[m.temper].hide) * 1.3 });
    if (act.kind === 'dodge' || act.kind === 'run' || act.kind === 'hide' || act.kind === 'throw') return;
    if (act.kind === 'stand' && d > 7 && !act.low && random() < 0.55) return hold(m, 2 + random() * 2, true); // down on one knee, and back at him
    if (act.kind === 'stand' && act.low && d > 7 && random() < 0.65) { act.most = Math.max(act.most, act.t + 1.5); return; } // already down: he stays there and shoots
    // Cover if there is some close by, else aside
    if (m.temper !== 'bold' && random() < 0.65 && takeCover(m, foe, true)) return;
    if (m.temper === 'bold' && m.health < 24 && !m.shaken) { m.shaken = true; m.bide = between(BIDE); if (takeCover(m, foe, true)) return; }
    if (!sidestep(m, dx, dz, { sprint: m.temper !== 'bold' && random() < 0.6 })) takeCover(m, foe, true);
  }
  /** A barrel on fire close by: he gets away from it, once he has noticed. */
  function fumes(m, dt) {
    for (const b of combat().lit) {
      const p = at(m), dx = p.x - b.p.x, dz = p.z - b.p.z, n = Math.hypot(dx, dz) || 1, told = (b.told ??= new Map()); if (n > (b.far ?? 5) || Math.abs(p.y - b.p.y) > 2.5 || told.get(m) === 0) continue;
      if (!told.has(m)) { told.set(m, b.far || random() < 0.8 ? 0.35 + random() * 0.6 : 0); continue; }
      const left = Math.max(0, told.get(m) - dt); told.set(m, left); if (left > 0) continue; m.shy = 1; m.due = 0; if (b.far) told.set(m, 1.2 + random()); // a burning truck is not something to stay beside, however good the cover: he goes on until he is well away
      if (roomy(p.x + (dx / n) * 1.4, p.z + (dz / n) * 1.4, p.y)) begin(m, 'dodge', { dir: [dx / n, dz / n], sprint: true, leap: false, last: 1.1, pace: RUN + 0.3, then: null }); else sidestep(m, dx, dz, { sprint: true });
      return;
    }
  }
  /** A grenade on its way, whoever threw it: those near where it will come down, or in its path, run for it. */
  function shells(m, dt) {
    for (const g of combat().grenades) {
      if ((g.by === m && g.t < 0.5) || (g.gun.life && g.lands - g.t > 0.95)) continue; const told = (g.told ??= new Map()); if (told.get(m) === 0) continue;
      if (!told.has(m)) {
        const p = at(m), danger = g.land.distanceTo(p) < g.gun.radius + 0.3 || (g.by.side !== m.side && g.path.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1 && Math.abs(q.y - p.y - 1) < 1.3));
        told.set(m, danger && random() < 0.85 ? 0.12 + random() * 0.2 : 0); continue;
      }
      const left = told.get(m) - dt; told.set(m, Math.max(0, left)); if (left > 0) continue; told.set(m, 0);
      const p = at(m), dx = p.x - g.land.x, dz = p.z - g.land.z, n = Math.hypot(dx, dz), v = g.v;
      m.shy = 1; m.due = 0; if (g.by.side !== m.side) voices.shout(m, 'down', { chance: 0.8, urgent: true }); const dive = random() < 0.2;
      if (n > 0.7 && roomy(p.x + (dx / n) * 1.4, p.z + (dz / n) * 1.4, p.y)) begin(m, 'dodge', { dir: [dx / n, dz / n], sprint: true, leap: dive, last: 1, pace: RUN + 0.5, then: null }); else sidestep(m, v.x, v.z, { sprint: true, hop: dive });
      return;
    }
  }

  const lookout = { p: new THREE.Vector3() }, trouble = { inst: { object: { position: lookout.p }, core: () => lookout.p.clone().setY(lookout.p.y + 1.2) } }; // stands in for whoever it was that made the noise
  return {
    /** Somewhere to keep watch on p from: { x, z }, or null. */
    shelter(m, p) { lookout.p.copy(p); m.blind = 0; m.spent = false; const s = findCover(m, trouble, false, false, false, false, true); return s && { x: s.x, z: s.z }; },
    /** Somewhere within r of p that he can walk to: { x, z }, or null. */
    somewhere(m, p, r) { for (let i = 0; i < 8; i++) { const a = random() * 6.283, d = r * (0.35 + 0.65 * random()), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, y = groundAt(x, z); if (waterAt(x, z) > y + 0.35 || !roomy(x, z, y)) continue; const way = ruins().wayTo(x, z, 40); if (way.far(at(m).x, at(m).z) < 30) return { x, z, way }; } return null; },
    alarm, press, next(dt) { tick++; clock += dt; if (men.some((m) => m.alive && m.alert)) truce -= dt; else truce = Math.max(truce, between(TOSS.first)); },
    /** One of them is down. The last man left stops waiting for the others and comes out to fight. */
    lost(gone) {
      const left = men.filter((m) => m.alive); for (const m of left) if (m.alert && !m.ride && flat(at(m), at(gone)) < 9) press(m, 'dead'); const near = left.filter((m) => m.alert && flat(at(m), at(gone)) < 16).sort((q, r) => flat(at(q), at(gone)) - flat(at(r), at(gone)))[0]; if (near) voices.shout(near, 'dead', { chance: 0.75, wait: 0.6 + random() * 0.7 });
      if (left.length === 1) { const [m] = left; m.temper = HEAVY(m) ? 'steady' : 'bold'; m.bide = 4 + random() * 5; }
    },
    /** He joins the fight. Those who charge give the rest a moment first. */
    join(m) { m.bide = m.temper === 'bold' ? 2.5 + random() * 6 : 0; m.act = null; m.due = m.shy = m.eyed = m.heat = m.broke = m.loot = 0; m.wide = 3 + random() * 8; m.shaken = m.spent = false; m.bursts = 1; m.blind = 0; m.linger = random() < 0.6 ? 1 : 0; m.past = []; m.since = -99; m.frags ??= m.post.weapon === 'launcher' || scoped(m.post.weapon) ? 0 : TEMPERS[m.temper].frags; },
    leave(m) { if (m.mans) spoils()?.quit(m); m.act = null; m.inst.gait.duck = 0; m.inst.gait.spry = false; m.inst.gait.haste = 1; m.inst.gait.watch = null; },
    /** now: { foe, t (where the enemy is), c (his chest), d (how far), walk, shoot, toward }: see squad.js. */
    fight(m, dt, now) {
      m.bide -= dt; m.shy -= dt; m.broke -= dt; m.wide -= dt; m.heat = Math.max(0, m.heat - HEAT.cools * dt); shells(m, dt); fumes(m, dt); if (m.mans && m.act?.kind !== 'man') spoils().quit(m);
      const doing = m.act?.kind, { foe, d } = now;
      // More of it than he can stand. From behind cover it takes half as much again
      if (m.heat > HEAT.most[m.temper] * (doing === 'hide' ? 1.5 : 1) && m.broke <= 0 && !m.serves && doing && doing !== 'dodge' && doing !== 'throw' && !(doing === 'run' && m.act.back) && turn(m) && fallBack(m, foe)) return;
      // Where he was last seen there is nobody
      if (!known.empty && known.age > 1.2 && !m.sight && d < 5 && (d < 1.5 || clear(now.t.x, now.t.y + 1, now.t.z, m.inst.core()))) known.empty = true;
      if ((doing === 'stand' || doing === 'rush' || doing === 'hide') && lost() && !m.sight && (m.hush = (m.hush ?? 0) - dt) < 0 && turn(m)) { m.hush = 0.8 + random() * 1.4; if (seek(m, d)) return; }
      if (doing === 'rush' && known.empty && d < 3) return hold(m, 2 + random() * 2, true);
      if (m.due > 0 && (m.due -= dt) <= 0) { if (turn(m)) react(m, now.foe, now.d); else m.due = 1e-3; }
      if (!m.act) { decide(m, now.foe); if (!m.act) return; }
      m.act.t += dt; DO[m.act.kind](m, dt, now);
    },
  };
}
