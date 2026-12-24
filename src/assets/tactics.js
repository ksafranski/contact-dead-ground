// How the raiders fight once they are roused: who charges and who keeps his head down, what to get behind, and getting out of the way.
// Each man is always doing one thing (`m.act`): running to cover, down behind it, up shooting from it, charging, dodging, or standing in the open.
import * as THREE from 'three';
import { clamp, lerp } from '../kit/noise.js';
import { HIGH, lobFor } from './combat.js';

/**
 * flinch: how likely he is to react to a near miss. hide: seconds down between bursts. stay: bursts from one place before he moves on.
 * near: how close he presses, m. leap: how often a dodge is a jump. rally: seconds between one dodge and the next.
 */
export const TEMPERS = {
  bold: { flinch: 0.75, hide: [0.5, 1.1], stay: [1, 1], near: 5.5, leap: 0.55, rally: [1.7, 3] },
  steady: { flinch: 0.85, hide: [0.8, 1.7], stay: [1, 2], near: 9, leap: 0.4, rally: [1.4, 2.6] },
  wary: { flinch: 0.95, hide: [1.2, 2.3], stay: [2, 4], near: 14, leap: 0.3, rally: [1.2, 2.2] },
};
const RUN = 4.7, LOOK = 13, RUSHES = 2, SIDES = [1, -1]; // RUN: m/s to cover. LOOK: how far he will go for it, m. RUSHES: how many may charge at a time
export const FAR = 32, LOB = 54, LONG = 85, STEP = 19; // FAR: from further off than this, m, only a launcher or a rifle does any good, so they keep out of sight and work their way in. LOB: how far the launcher carries. LONG: how far a rifle does. STEP: how far they look for the next cover when they do

/** squad: { men, random }. groundAt and collide as for characters. around(x, z, r): solid things nearby. waterAt: as for characters. ruins() and combat() as for the squad. */
export function createTactics({ men, random, groundAt, collide, waterAt = () => -Infinity, around, ruins, combat }) {
  const between = ([a, b]) => lerp(a, b, random()), at = (m) => m.inst.object.position, a = new THREE.Vector3(), b = new THREE.Vector3();
  const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z), clear = (x, y, z, eye) => combat().clear(a.set(x, y, z), b.copy(eye));
  /** From how far off his gun is no use, and he had better get closer. */
  const reachOf = (m) => (m.post.weapon === 'rifle' ? LONG - 6 : FAR);
  const eyeOf = (foe) => foe.inst.core().setY(foe.inst.core().y + 0.3);
  /** Whether there is room to stand somewhere, on much the same level. */
  const roomy = (x, z, y, r = 0.36) => { const h = groundAt(x, z, y + 0.42); if (Math.abs(h - y) > 0.9) return false; const [u, v] = collide(x, z, r, h); return Math.hypot(u - x, v - z) < 0.02; };

  // ── Cover ───────────────────────────────────────────────────────────────
  /** Hidden from an eye there when down on one knee. */
  const hidden = (x, y, z, eye) => { const dx = eye.x - x, dz = eye.z - z, d = Math.hypot(dx, dz) || 1, sx = (dz / d) * 0.2, sz = (-dx / d) * 0.2; return !clear(x + sx, y + 1, z + sz, eye) && !clear(x - sx, y + 1, z - sz, eye) && !clear(x, y + 0.5, z, eye); };
  /** How to shoot from there: { over: true, x, z } standing up, or bent low { over: false, x, z }, there or a step to one side; or null. */
  function peek(x, y, z, eye) {
    if (clear(x, y + 1.42, z, eye)) return { over: true, x, z };
    const dx = eye.x - x, dz = eye.z - z, d = Math.hypot(dx, dz) || 1, first = random() < 0.5 ? 1 : -1;
    for (const out of [0.75, 1.2, 1.7]) for (const side of SIDES) { const s = side * first * out, u = x + (dz / d) * s, v = z - (dx / d) * s; const g = groundAt(u, v, y + 0.42); if (roomy(u, v, y) && clear(u, g + 1.32, v, eye)) return { over: !clear(u, g + 1.02, v, eye), x: u, z: v }; }
    return null;
  }
  /** The best place for him to get behind, or null: { x, z, y, peek }. haste: under fire, so the nearest will do. nearer: on his way in, so it has to be closer to the enemy than he is now. */
  function findCover(m, foe, haste, nearer = false) {
    const p = at(m), t = foe.inst.object.position, eye = eyeOf(foe), temper = TEMPERS[m.temper], now = flat(p, t), reach = nearer ? STEP : LOOK, hold = nearer ? Math.max(m.post.hold, now - 13) : now > reachOf(m) ? now : m.post.weapon === 'rifle' ? now : m.post.hold, list = [], seen = new Set(), from = ruins().wayTo(p.x, p.z, reach * 1.5);
    const fuel = [...around(p.x, p.z, reach)].filter((s) => s.barrel); // not the best thing to shelter beside
    const others = men.filter((o) => o !== m && o.alive).map((o) => o.act?.spot ?? at(o)), bearing = (q) => Math.atan2(q.x - t.x, q.z - t.z);
    for (const s of [...around(p.x, p.z, reach)]) {
      const g = groundAt(s.x, s.z); if (s.soft || s.barrel || s.top < g + 0.75 || s.low > g + 0.5 || (s.kind === 'post' && s.r < 0.17)) continue;
      const ax = s.x - t.x, az = s.z - t.z, n = Math.hypot(ax, az) || 1, ux = ax / n, uz = az / n;
      const thick = s.kind === 'block' ? Math.min(s.hx / Math.max(1e-3, Math.abs(s.c * ux - s.s * uz)), s.hz / Math.max(1e-3, Math.abs(s.s * ux + s.c * uz))) : s.kind === 'post' ? s.r : s.reach * 0.8;
      const [x, z] = collide(s.x + ux * (thick + 0.5), s.z + uz * (thick + 0.5), 0.42, groundAt(s.x, s.z)), key = `${Math.round(x / 0.7)},${Math.round(z / 0.7)}`; if (seen.has(key)) continue; seen.add(key);
      const spot = { x, z, y: groundAt(x, z) }, off = flat(spot, t); if (off < 5 || (nearer && off > now - 4) || waterAt(x, z) > spot.y + 0.35 || others.some((o) => flat(o, spot) < 1.7)) continue;
      if (flat(spot, p) < 1.3 && m.spent) continue; // time to go somewhere else
      const run = flat(spot, p), side = Math.min(1.2, ...others.map((o) => Math.abs(Math.atan2(Math.sin(bearing(o) - bearing(spot)), Math.cos(bearing(o) - bearing(spot))))));
      // Running across in front of the enemy, or toward him, is the last thing he wants when he is under fire
      const u = clamp(((t.x - p.x) * (x - p.x) + (t.z - p.z) * (z - p.z)) / (run * run || 1)), pass = Math.hypot(p.x + (x - p.x) * u - t.x, p.z + (z - p.z) * u - t.z);
      list.push({ spot, cost: (fuel.some((q) => flat(q, spot) < 2.6) ? 3 : 0) + run * (haste ? 1.5 : 0.6) + Math.abs(off - hold) * (haste ? 0.25 : 1) + Math.max(0, 6 - pass) * 2 - side * (m.temper === 'steady' ? 4 : 2) + random() * 2 });
    }
    list.sort((q, r) => q.cost - r.cost); let spare = null;
    for (const { spot } of list.slice(0, 44)) {
      if (!roomy(spot.x, spot.z, spot.y) || !hidden(spot.x, spot.y, spot.z, eye)) continue;
      if (from.far(spot.x, spot.z) > reach * 1.5) continue; // the far side of a long wall
      if (nearer) return spot;
      spot.peek = peek(spot.x, spot.y, spot.z, eye); if (spot.peek || (haste && random() < 0.5)) return spot; spare ??= spot;
    }
    return haste || m.blind < 2 ? spare : null; // nowhere to shoot from: he will lie in wait there, for a while
  }
  let tick = 0; const turn = (m) => tick % men.length === men.indexOf(m); // looking for cover takes a little working out, so they take turns, a frame each
  function takeCover(m, foe, haste = false, nearer = false) {
    const spot = findCover(m, foe, haste, nearer); if (!spot) return false;
    const temper = TEMPERS[m.temper]; m.bursts = Math.round(between(temper.stay)); m.spent = false;
    begin(m, 'run', { spot, way: ruins().wayTo(spot.x, spot.z, (nearer ? STEP : LOOK) * 1.8), most: 1.5 + flat(spot, at(m)) / 2.4, haste, coming: nearer }); return true;
  }

  // ── Doing one thing after another ───────────────────────────────────────
  function begin(m, kind, more = {}) { m.act = { kind, t: 0, ...more }; m.inst.gait.haste = kind === 'dodge' || more.haste ? 1.35 : 1; }
  /** Somebody is shooting at them from a long way off. Out of his sight first; then in, two at a time, from one bit of cover to the next, or weaving across the open. */
  function closeIn(m, foe) {
    const p = at(m), safe = hidden(p.x, p.y, p.z, eyeOf(foe)), lob = m.post.weapon === 'launcher' && flat(p, at(foe)) < LOB - 4 && m.blind < 3 && (random() < 0.4 || men.some((o) => o !== m && o.alive)), wait = () => begin(m, 'hide', { spot: { x: p.x, z: p.z, y: p.y }, wait: 1.2 + random() * 2.6 });
    if (!safe || lob) { if (takeCover(m, foe, !safe)) return; if (safe) return wait(); }
    if (safe && (m.held-- > 0 || men.filter((o) => o !== m && o.alive && o.act?.coming).length >= RUSHES)) return wait();
    if (takeCover(m, foe, false, true)) return;
    begin(m, 'rush', { most: 7 + random() * 5, dash: 0.6 + random() * 0.6, veer: 0, side: random() < 0.5 ? 1 : -1, turn: 1, coming: true });
  }
  /** What next? */
  function decide(m, foe) {
    if (!turn(m)) return;
    const d = flat(at(m), foe.inst.object.position), rushing = men.filter((o) => o !== m && o.alive && o.act?.kind === 'rush').length;
    if (d > reachOf(m)) return closeIn(m, foe);
    if (m.temper === 'bold' && m.bide <= 0 && rushing < RUSHES && d < 40) return begin(m, 'rush', { most: 8 + random() * 5, dash: 1.2 + random() * 1.1, veer: 0, side: random() < 0.5 ? 1 : -1, turn: 1 });
    if ((d < 45 || m.post.weapon === 'rifle') && takeCover(m, foe)) return;
    begin(m, 'stand', { most: 1.8 + random() * 1.8, side: random() < 0.5 ? 1 : -1, turn: 0.4 + random() });
  }
  /** Gun up and on him. */
  function aim(m, c, d) { m.inst.set('stance', 'aim'); m.inst.aimAt(c, { lob: lobFor(m.post.weapon, d, HIGH) }); }
  /** Gun down, looking the way he is going, or at something. */
  function lower(m, x, z) { m.inst.set('stance', 'ready'); m.inst.aimAt(null); const p = at(m); if (Math.hypot(x - p.x, z - p.z) > 0.1) m.inst.gait.watch = Math.atan2(x - p.x, z - p.z); }
  /** Keeps to a spot. Returns how far off it he is. */
  function settle(m, x, z, pace) { const p = at(m), dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), v = d > 0.12 ? Math.min(pace, d * 3.2) : 0; m.inst.gait.go((dx / (d || 1)) * v, (dz / (d || 1)) * v); return d; }

  const DO = {
    run(m, dt, { foe, c, d, walk }) {
      const { act, inst } = m, p = at(m), { spot } = act, left = flat(p, spot), [nx, nz] = act.way.next(p.x, p.z);
      // A short hop he makes facing the enemy; anything longer he turns and runs for, bent low
      if (left < 2.2 && (act.short ?? (act.short = act.t < 0.05))) aim(m, c, d); else if (left < 1.1) lower(m, c.x, c.z); else lower(m, nx, nz);
      inst.gait.duck = left < 1.1 ? 0.7 : 0.3;
      if (left < 0.3 || act.t > act.most) return begin(m, left < 1.2 && hidden(p.x, p.y, p.z, eyeOf(foe)) ? 'hide' : 'stand', left < 1.2 ? { spot, wait: between(TEMPERS[m.temper].hide) * (act.haste ? 1.2 : 0.7) + (act.coming ? 0.6 + random() * 1.8 : 0), most: 1.5, side: 1, turn: 1 } : { most: 1.5, side: 1, turn: 1 });
      walk(m, dt, nx - p.x, nz - p.z, Math.min((act.haste ? RUN + 0.4 : RUN) * m.legs, 0.5 + Math.sqrt(left * (act.haste ? 14 : 10)))); // easing off in time to stop there
    },
    hide(m, dt, { foe, c, d }) {
      const { act, inst } = m, p = at(m), { spot } = act; settle(m, spot.x, spot.z, 1.3); lower(m, c.x, c.z); inst.gait.duck = 1;
      if ((act.check = (act.check ?? 0.3) - dt) < 0) { act.check = 0.3; act.seen = hidden(p.x, p.y, p.z, eyeOf(foe)) ? 0 : (act.seen ?? 0) + 1; }
      // Found out: somewhere else, quickly, or fight it out
      if (act.seen > 1 || d < 4) { if (!turn(m)) return; m.spent = true; if (m.temper === 'bold' && m.bide <= 0) return decide(m, foe); if (!takeCover(m, foe, true)) begin(m, 'stand', { most: 1.6, side: 1, turn: 0.5 }); return; }
      if (act.t < act.wait) return;
      const glance = d > reachOf(m) && m.post.weapon !== 'launcher'; if (glance && random() < 0.65) return decide(m, foe); // too far off to shoot back: on his way, or a quick look over the top first
      if (m.bursts <= 0 || (m.temper === 'bold' && m.bide <= 0)) { m.spent = true; decide(m, foe); if (m.act !== act) return; }
      const way = (spot.peek = peek(spot.x, spot.y, spot.z, eyeOf(foe))); if (!way) { m.blind++; m.bursts = 0; act.wait = act.t + 0.6; return; }
      m.next = Math.max(m.next, 0.3 + random() * 0.3); m.left = 0; begin(m, 'peek', { spot, way, fired: false, glance: glance ? 0.8 + random() * 0.7 : 0 });
    },
    peek(m, dt, { c, d, shoot }) {
      const { act, inst } = m, { way, spot } = act; aim(m, c, d); inst.gait.duck = way.over ? 0 : 0.35;
      const off = settle(m, way.x, way.z, 1.9);
      // Out where he meant to be and still no shot: a little further
      act.blind = off < 0.2 && !m.sight ? (act.blind ?? 0) + dt : 0;
      if (act.blind > 0.45) { act.blind = 0; const ux = way.over ? (c.z - spot.z) / d : way.x - spot.x, uz = way.over ? (spot.x - c.x) / d : way.z - spot.z, n = Math.hypot(ux, uz) || 1, x = way.x + (ux / n) * 0.45, z = way.z + (uz / n) * 0.45; if ((act.steps = (act.steps ?? 0) + 1) < 4 && roomy(x, z, spot.y)) act.way = { ...way, x, z }; else act.t = 9; }
      if (off < 0.5 && inst.gait.ducked < 0.5 && shoot()) act.fired = true;
      if (act.glance && act.t > act.glance) { m.bursts--; return begin(m, 'hide', { spot, wait: 0.5 + random() * 1.5 }); }
      act.dark = m.sight ? 0 : (act.dark ?? 0) + dt; if (act.dark > 1.3 && !act.fired) { m.blind++; m.bursts = 0; return begin(m, 'hide', { spot, wait: 0.3 + random() * 0.5 }); } // nobody to be seen from here
      if ((act.fired && !m.left && (act.done = (act.done ?? 0) + dt) > 0.35) || act.t > (m.post.weapon === 'rifle' ? 5 : 3.4)) { if (act.fired) m.blind = 0; m.bursts--; begin(m, 'hide', { spot, wait: between(TEMPERS[m.temper].hide) }); }
    },
    // In by bounds: a run with the gun held across him, then a few steps slow and steady with it up, shooting, and off again
    rush(m, dt, { foe, t, c, d, walk, shoot, toward }) {
      const { act, inst } = m, p = at(m), { near } = TEMPERS.bold, last = d < near + 4.5;
      if (act.t > act.most && d > 3) { m.bide = 2 + random() * 3; return decide(m, foe); }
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
      const far = (d > m.post.hold + 9 && m.post.weapon !== 'rifle') || !m.sight; aim(m, c, d); inst.gait.duck = 0.12; shoot();
      if (far) { const [nx, nz] = toward(p, t); return walk(m, dt, nx - p.x, nz - p.z, d > m.post.hold + 14 ? 3.6 : 2.6); }
      if (m.post.weapon === 'rifle' && d > 14) return inst.gait.go(0, 0); // steady, with the scope on you
      circle(m, dt, t, d, Math.max(4.5, m.post.hold - 3), 1.5);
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
  /** Moves round him, one way and then the other, with a moment's stand between, at about the distance he likes. */
  function circle(m, dt, t, d, want, pace) {
    const { act, inst } = m, p = at(m), nx = (t.x - p.x) / (d || 1), nz = (t.z - p.z) / (d || 1);
    if ((act.turn -= dt) < 0) { act.turn = 0.9 + random() * 1.5; act.side = act.side && random() < 0.5 ? 0 : act.side ? -act.side : random() < 0.5 ? 1 : -1; }
    if (act.side && !roomy(p.x + nz * act.side * 1.1, p.z - nx * act.side * 1.1, p.y)) act.side = -act.side;
    const off = d - want, push = Math.abs(off) < 0.6 && !act.side ? 0 : clamp(off * 0.7, -1, 0.5) * 1.4; // now and then he plants his feet
    inst.gait.go(nz * act.side * pace + nx * push, -nx * act.side * pace + nz * push);
  }

  // ── Getting out of the way ──────────────────────────────────────────────
  /** Out of the line of something coming along (dx, dz), to whichever side has room, or straight back. */
  function sidestep(m, dx, dz, { sprint = false, hop = false } = {}) {
    const n = Math.hypot(dx, dz) || 1, p = at(m), first = random() < 0.5 ? 1 : -1; dx /= n; dz /= n; let dir = null;
    for (const s of [first, -first]) if (!dir && [0.8, 1.6, 2.5].every((k) => roomy(p.x + dz * s * k, p.z - dx * s * k, p.y))) dir = [dz * s, -dx * s];
    if (!dir) { if (!roomy(p.x + dx * 1.5, p.z + dz * 1.5, p.y)) return false; dir = [dx, dz]; sprint = false; }
    const leap = hop || random() < TEMPERS[m.temper].leap, then = m.act.kind === 'rush' ? m.act : null;
    begin(m, 'dodge', { dir, sprint, leap, last: sprint ? 0.75 + random() * 0.35 : 0.5 + random() * 0.3, pace: sprint ? RUN : 2.8, then }); return true;
  }
  /** Something has just come his way. why: 'hit', 'near' (a shot went past), 'eyed' (someone close has him in his sights). (dx, dz): the way it was going. */
  function alarm(m, why, dx, dz) {
    const { act } = m; if (!m.alert || !act) return; const temper = TEMPERS[m.temper];
    if (act.kind === 'hide') { if (why !== 'eyed') act.wait = Math.min(act.wait + 0.25, act.t + 1.6); return; } // keeps his head down a little longer
    if (act.kind === 'dodge' || act.kind === 'run' || m.due > 0 || m.shy > 0 || random() > temper.flinch) return;
    m.due = (why === 'hit' ? 0.08 : 0.14) + random() * 0.2; m.from = [dx, dz, why]; m.shy = between(temper.rally);
  }
  function react(m, foe, d) {
    const [dx, dz] = m.from, { act } = m;
    if (act.kind === 'peek') { m.bursts--; return begin(m, 'hide', { spot: act.spot, wait: between(TEMPERS[m.temper].hide) * 1.2 }); }
    if (act.kind === 'dodge' || act.kind === 'run' || act.kind === 'hide') return;
    // Cover if there is some close by, else aside
    if (m.temper !== 'bold' && random() < 0.65 && takeCover(m, foe, true)) return;
    if (m.temper === 'bold' && m.health < 24 && !m.shaken) { m.shaken = true; m.bide = 3 + random() * 2; if (takeCover(m, foe, true)) return; }
    if (!sidestep(m, dx, dz, { sprint: m.temper !== 'bold' && random() < 0.6 })) takeCover(m, foe, true);
  }
  /** A barrel on fire close by: he gets away from it, once he has noticed. */
  function fumes(m, dt) {
    for (const b of combat().lit) {
      const p = at(m), dx = p.x - b.p.x, dz = p.z - b.p.z, n = Math.hypot(dx, dz) || 1, told = (b.told ??= new Map()); if (n > 5 || Math.abs(p.y - b.p.y) > 2.5 || told.get(m) === 0) continue;
      if (!told.has(m)) { told.set(m, random() < 0.8 ? 0.35 + random() * 0.6 : 0); continue; }
      const left = Math.max(0, told.get(m) - dt); told.set(m, left); if (left > 0) continue; m.shy = 1; m.due = 0;
      if (roomy(p.x + (dx / n) * 1.4, p.z + (dz / n) * 1.4, p.y)) begin(m, 'dodge', { dir: [dx / n, dz / n], sprint: true, leap: false, last: 1.1, pace: RUN + 0.3, then: null }); else sidestep(m, dx, dz, { sprint: true });
      return;
    }
  }
  /** A grenade on its way: those near where it will come down, or in its path, run and jump clear. */
  function shells(m, dt) {
    for (const g of combat().grenades) {
      if (g.by.side === m.side) continue; const told = (g.told ??= new Map()); if (told.get(m) === 0) continue;
      if (!told.has(m)) {
        const p = at(m), danger = g.land.distanceTo(p) < g.gun.radius + 0.3 || g.path.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1 && Math.abs(q.y - p.y - 1) < 1.3);
        told.set(m, danger && random() < 0.85 ? 0.12 + random() * 0.2 : 0); continue;
      }
      const left = told.get(m) - dt; told.set(m, Math.max(0, left)); if (left > 0) continue; told.set(m, 0);
      const p = at(m), dx = p.x - g.land.x, dz = p.z - g.land.z, n = Math.hypot(dx, dz), v = g.v;
      m.shy = 1; m.due = 0;
      if (n > 0.7 && roomy(p.x + (dx / n) * 1.4, p.z + (dz / n) * 1.4, p.y)) begin(m, 'dodge', { dir: [dx / n, dz / n], sprint: true, leap: true, last: 0.8, pace: RUN + 0.5, then: null }); else sidestep(m, v.x, v.z, { sprint: true, hop: true });
      return;
    }
  }

  return {
    alarm, next() { tick++; },
    /** One of them is down. The last man left stops waiting for the others and comes out to fight. */
    lost() { const left = men.filter((m) => m.alive); if (left.length === 1) { const [m] = left; m.temper = m.post.weapon === 'launcher' || m.post.weapon === 'rifle' ? 'steady' : 'bold'; m.bide = 2 + random() * 3; } },
    /** He joins the fight. Those who charge give the rest a moment first. */
    join(m) { m.bide = m.temper === 'bold' ? 0.6 + random() * 3.5 : 0; m.act = null; m.due = m.shy = m.eyed = 0; m.shaken = m.spent = false; m.bursts = 1; m.blind = 0; m.held = random() < 0.6 ? 1 : 0; },
    leave(m) { m.act = null; m.inst.gait.duck = 0; m.inst.gait.haste = 1; m.inst.gait.watch = null; },
    /** now: { foe, t (where the enemy is), c (his chest), d (how far), walk, shoot, toward }: see squad.js. */
    fight(m, dt, now) {
      m.bide -= dt; m.shy -= dt; shells(m, dt); fumes(m, dt);
      if (m.due > 0 && (m.due -= dt) <= 0) { if (turn(m)) react(m, now.foe, now.d); else m.due = 1e-3; }
      if (!m.act) { decide(m, now.foe); if (!m.act) return; }
      m.act.t += dt; DO[m.act.kind](m, dt, now);
    },
  };
}
