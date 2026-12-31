// What the raiders make of what they see and hear before there is a fight, or away from it. One who has noticed something odd looks up, one who has noticed more goes to see, and one who knows
// there is trouble gets behind something and keeps watch on where it came from. How many leave their posts to come and fight goes by how much noise there is: see UPROAR.
// Only where they are `keen` (see squad.js). How they fight is in tactics.js.
import * as THREE from 'three';
import { clamp, lerp } from '../kit/noise.js';

/** What a man is up to who isn't fighting, from nothing to worst: at his ease; looking up; going to see; behind cover with his gun up. */
export const MOOD = { ease: 0, heard: 1, search: 2, guard: 3 };
const { ease, heard: HEARD, search: SEARCH, guard: GUARD } = MOOD;
/** How long each lasts, s, unless something else comes up. */
const LASTS = [null, [2.6, 4.4], [30, 40], [18, 30]];
/**
 * How far off you can be seen, as a share of what they can see at all. low: down on one knee. still, slow, run: not moving, at a walk or bent low, and at a run. bush, tall: with a bush between you, bent low and upright.
 * flash: how much further in the dark for a moment after a shot. lamp: the same by a fire, and near: how close to it, m. wary: for one who is on the look-out, and how much sooner he makes you out.
 */
const SHOW = { low: 0.6, still: 0.65, slow: 0.85, run: 1.2, bush: 0.45, tall: 0.75, flash: 0.9, lamp: 0.9, near: 7, wary: [1.15, 1.5] };
/** How far your steps carry, m, times how sharp their ears are: bent low, at a walk, a jog and a run; and more in water. din: how much of that a loud fight drowns. */
const STEPS = { low: 0.6, walk: 2, jog: 3.8, run: 5.5, wade: 1.5, din: 0.6 };
/**
 * How much noise there has been lately, 0 to 1. shot: what each gun adds; blast. fades: in a second, once it has been quiet for `after` s. far: how much further off it all is heard at its worst.
 * come: what share of them leave their posts to fight, at first and at its worst. The rest hold where they are.
 */
const UPROAR = { shot: { handgun: 0.045, makarov: 0.045, rifle: 0.035, ak: 0.04, rpk: 0.04, m249: 0.035, shotgun: 0.1, sniper: 0.11, svd: 0.1, mk14: 0.08, launcher: 0.12, rocket: 0.25, mounted: 0.04 }, blast: 0.3, body: 0.2, fades: 0.045, after: 2, far: 0.9, come: [0.34, 0.85] };
const EDGE = 1.8; // this many times as far off as they can tell what a noise is, they still look up
const BODY = 11; // how near they have to be to one of their own lying dead to see him, m

/** men, random, ruins, combat, voices, tactics, target: as in squad.js. sharp(): how keen they are. known: where they think you are. walk: sets one of them walking. hides(p, eye): whether a bush stands between. lamps(): fires, each with its p. */
export function createWatch({ men, random, ruins, combat, voices, tactics, target, sharp, known, walk, hides = () => false, lamps = () => [] }) {
  const between = ([a, b]) => lerp(a, b, random()), at = (m) => m.inst.object.position, flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z), calm = (m) => m.alive && !m.alert;
  const eye = new THREE.Vector3(), aim = new THREE.Vector3(); let uproar = 0, quiet = 9, flash = 0, next = 0, sheltered = false; const show = { seen: 0, loud: 0 };

  // ── How well he keeps out of sight ──────────────────────────────────────
  /** How plain he is to see, whoever is looking, 1 being upright at a walk in the usual light. */
  function plain(foe) {
    const g = foe.inst.gait, p = at(foe), dim = sharp().dim ?? 0, v = foe.car ? 5 : g.speed, moving = v < 2.4 ? lerp(SHOW.still, SHOW.slow, clamp(v / 1.2)) : lerp(1, SHOW.run, clamp((v - 2.8) / 1.6));
    const lit = dim > 0 ? Math.max(flash * SHOW.flash, lamps().some((l) => flat(l.p, p) < SHOW.near) ? SHOW.lamp : 0) * dim : 0; return moving * lerp(1, SHOW.low, clamp(g.ducked)) * (1 + lit);
  }
  /** How far off one with his eye there could make him out, m, before it is asked which way he is facing. */
  function sees(m, foe, from) { const k = plain(foe) * (m.mood >= SEARCH ? SHOW.wary[0] : 1); return sharp().sight * k * (hides(at(foe), from) ? lerp(SHOW.tall, SHOW.bush, clamp(foe.inst.gait.ducked)) : 1); }
  /** How far off his steps can be heard, m. */
  function steps(foe) { const g = foe.inst.gait, v = g.speed; if (foe.car || g.airborne || v < 0.35) return 0; const s = g.ducked > 0.5 ? STEPS.low : v < 2.6 ? STEPS.walk * clamp(v / 1.6) : v < 4 ? STEPS.jog : STEPS.run; return (s + STEPS.wade * g.wade) * sharp().ear * (1 - STEPS.din * uproar); }

  // ── Growing uneasy ──────────────────────────────────────────────────────
  /** Those who have something better to do than go and look: they fight or they don't. */
  const bound = (m) => m.ride || m.route || m.hunts || m.march > 0 || m.serves || m.flee;
  /** He has reason to be this uneasy, because of something at p. wait: how long it takes him. quick: he goes there at a run. */
  function raise(m, mood, p, { wait = 0.2 + random() * 0.5, quick = false } = {}) {
    if (!calm(m)) return; if (bound(m)) { if (mood === GUARD) m.angry = Math.max(m.angry, 12); if (mood === GUARD || m.ride || m.route || m.march > 0) return; }
    if (mood === SEARCH && (m.stays || bound(m))) mood = HEARD; if (m.mood > mood) { if (m.mood === GUARD) m.tip.copy(p); return; }
    const same = m.mood === mood && flat(m.tip, p) < (mood === GUARD ? 14 : 4); (m.tip ??= new THREE.Vector3()).copy(p); m.calm = between(LASTS[mood]); if (same) return; m.mood = mood; m.task = null; m.pause = wait; m.quick = quick;
  }
  /** Back to what he was doing. */
  function settle(m) { m.mood = ease; m.task = null; m.odd = m.peak = 0; m.sent = false; m.inst.aimAt(null); m.inst.set('stance', 'ready'); Object.assign(m.inst.gait, { duck: 0, watch: null }); m.wait = 0.8 + random(); }
  /** Something small. Once he looks up; if there is more of it he goes to see. */
  function odd(m, p, much) { m.odd = Math.min(1.4, (m.odd ?? 0) + much); if (m.odd > 0.25) raise(m, m.odd >= 1 ? SEARCH : HEARD, p); }

  /** Whether he is one of those who go. The bold sooner than the rest, and never more than the noise calls for. */
  function goes(m) {
    if (bound(m)) return true; if (m.stays || (m.temper === 'wary' && uproar < 0.6)) return false;
    const all = men.filter((o) => o.alive && !bound(o)), out = all.filter((o) => o !== m && !o.holds && (o.alert || o.sent)).length; return out < Math.ceil(all.length * lerp(...UPROAR.come, uproar));
  }
  /** He knows there is a fight. He comes, or gets behind something and holds. late: how long it takes him to grasp it, s. */
  function callUp(m, p, late = 0) { if (!calm(m)) return; if (goes(m)) { m.sent = true; if (late && m.angry <= 0 && m.seen <= 0) m.seen = -late; m.angry = Math.max(m.angry, 12); } else raise(m, GUARD, p, { wait: 0.25 + random() * 0.5 + late }); }

  /** A noise at p that can be told for what it is from r metres off. what: 'shot', 'hit' (where a shot has struck), 'blast', 'engine' or 'thud'. by: which gun. */
  function noise(p, r, what = 'shot', by = null) {
    if (what === 'shot') { uproar = Math.min(1, uproar + (UPROAR.shot[by] ?? 0.05)); quiet = 0; flash = 1; } if (what === 'blast') { uproar = Math.min(1, uproar + UPROAR.blast); quiet = 0; }
    const far = r * sharp().ear * (what === 'shot' || what === 'blast' ? 1 + UPROAR.far * uproar : 1); let looks = 0;
    for (const { m, k } of men.filter(calm).map((m) => ({ m, k: at(m).distanceTo(p) / far })).filter((o) => o.k < EDGE).sort((a, b) => a.k - b.k)) {
      if (what === 'hit') { if (k < 1) m.angry = Math.max(m.angry, 12); continue; }
      if (what === 'thud') { if (k < 1) raise(m, k < 0.5 ? SEARCH : HEARD, p); continue; }
      if (what === 'engine') { if (k < 1.3) raise(m, k < 0.6 ? GUARD : HEARD, p); continue; }
      if (k > 1) { raise(m, uproar > 0.45 ? GUARD : HEARD, p); continue; }
      // Something blowing up says where it was, not who did it: a couple of them run to see, and the others get down
      if (what === 'blast') raise(m, looks < 2 && k < 0.7 && !m.stays && !bound(m) && m.mood !== GUARD && ++looks ? SEARCH : GUARD, p, { quick: true }); else callUp(m, p);
    }
  }
  /** One of them is shouting that he has seen you: those within reach of his voice hear it. */
  function shout(m) { const { call, word = 0.7 } = sharp(); for (const o of men.filter((o) => o !== m && calm(o) && at(o).distanceTo(at(m)) < call).sort((a, b) => flat(at(a), at(m)) - flat(at(b), at(m)))) callUp(o, known.p, random() * word); }

  /** Whether he has made you out: sooner the nearer you are and the more in front of him. On the way there, what he half sees and hears makes him uneasy. m.look: seconds until he looks again. */
  function notice(m, dt, foe, d, riding) {
    const p = at(m), t = at(foe), need = 0.75 + m.nerve; m.look -= dt; m.odd = Math.max(0, (m.odd ?? 0) - dt * 0.1);
    if (m.look < 0) {
      m.look = 0.22; eye.copy(m.inst.core()); eye.y += 0.35; const b = Math.atan2(t.x - p.x, t.z - p.z) - m.inst.gait.heading, a = Math.abs(Math.atan2(Math.sin(b), Math.cos(b))), far = d < sharp().sight * 2.4 ? riding * sees(m, foe, eye) * (a < 0.95 ? 1 : a < 1.7 ? 0.5 : 0.1) : 0;
      m.sight = d < far && !!combat()?.clear(eye, foe.inst.core()); m.sure = m.sight ? lerp(0.55, 3.2, clamp(1 - d / far)) * (m.mood >= SEARCH ? SHOW.wary[1] : 1) : 0; if (m.sight) (m.spot ??= new THREE.Vector3()).copy(t);
      const s = steps(foe); if (d < s) odd(m, t, (foe.inst.gait.speed > 4 ? 0.6 : 0.3) * (1.15 - d / s)); // somebody is walking about there
      if (m.angry <= 0) others(m, p);
    }
    m.seen = m.sure > 0 ? m.seen + dt * m.sure : Math.max(0, m.seen - dt * 0.4); if (m.angry > 0) m.seen += dt; const k = m.seen / need;
    if (m.sight) { m.peak = Math.max(m.peak ?? 0, k); if (k > 0.3) raise(m, HEARD, t, { wait: 0 }); } else if (m.peak > 0.6) { m.peak = 0; raise(m, SEARCH, m.spot, { wait: 0.8 }); } // there was something there: he goes to see
    return k > 1;
  }
  /** What he can tell from the others: one lying dead, or one who is fighting. */
  function others(m, p) {
    let near = null, far = 26; for (const o of men) {
      if (o === m) continue; const d = at(o).distanceTo(p); if (o.alive) { if (o.alert && d < far && m.mood !== GUARD) { far = d; near = o; } continue; }
      if (o.cold > 1.2 && !o.known && d < BODY && combat()?.clear(eye, o.inst.core())) { o.known = true; uproar = Math.min(1, uproar + UPROAR.body); voices.shout(m, 'dead', { wait: 0.3 }); raise(m, SEARCH, at(o)); for (const q of men) if (q !== m && calm(q) && at(q).distanceTo(p) < sharp().call) raise(q, GUARD, at(o), { wait: 0.6 + random() * (sharp().word ?? 0.7) }); }
    }
    if (near && combat()?.clear(eye, near.inst.core())) callUp(m, known.on ? known.p : at(near), random() * 0.6);
  }

  // ── What he does about it ───────────────────────────────────────────────
  const face = (m, p, off = 0) => { const q = at(m); m.inst.gait.watch = Math.atan2(p.x - q.x, p.z - q.z) + off; };
  /** To (x, z) round the walls. Says whether he is there, or has given up on it. */
  function go(m, dt, to, pace) { const p = at(m), left = flat(p, to); if (left < 0.5 || (to.t = (to.t ?? 6 + left / (pace * 0.6)) - dt) < 0) return true; const [nx, nz] = (to.way ??= ruins().wayTo(to.x, to.z)).next(p.x, p.z); m.inst.gait.watch = null; walk(m, dt, nx - p.x, nz - p.z, Math.min(pace, 0.5 + left * 2)); return false; }
  /** Sees to one who is uneasy. Says whether there was anything to see to. */
  function act(m, dt) {
    if (!m.mood) return false; const { inst } = m, g = inst.gait; if ((m.calm -= dt) < 0) { settle(m); return false; }
    if (m.pause > 0) { m.pause -= dt; g.go(0, 0); return true; }
    if (m.mood === HEARD) { g.go(0, 0); inst.aimAt(null); face(m, m.tip, 0.25 * Math.sin(m.calm * 1.7)); return true; }
    if (m.mood === SEARCH) {
      const job = (m.task ??= { to: { x: m.tip.x, z: m.tip.z }, left: 2 + Math.floor(random() * 2), look: 0 }); inst.set('stance', 'ready'); inst.aimAt(null); g.duck = 0;
      if (job.look > 0) { job.look -= dt; g.go(0, 0); g.watch = job.way + 1.1 * Math.sin(job.look * 2.2); if (job.look > 0) return true; if (--job.left <= 0) { settle(m); return true; } job.to = tactics.somewhere(m, m.tip, 7) ?? { x: at(m).x, z: at(m).z }; return true; }
      if (go(m, dt, job.to, m.quick && flat(at(m), job.to) > 7 ? 3.6 : 1.7) || flat(at(m), job.to) < 1.4) { job.way = g.heading; job.look = 2 + random() * 1.4; } return true;
    }
    const job = m.task; if (!job) { g.go(0, 0); face(m, m.tip); if (!sheltered) { sheltered = true; m.task = { to: m.stays ? null : tactics.shelter(m, m.tip), there: false }; } return true; } // one of them a frame: it takes some working out
    if (!job.there && job.to) { inst.set('stance', 'ready'); inst.aimAt(null); g.duck = 0.25; if (!go(m, dt, job.to, 3.9)) return true; } job.there = true; g.go(0, 0);
    // Down behind it, up for a look, and down again
    const up = Math.sin(m.calm * 1.1 + m.pitch * 40) > -0.25; g.duck = up ? 0 : 0.85; const p = at(m), a = Math.atan2(m.tip.x - p.x, m.tip.z - p.z) + 0.4 * Math.sin(m.calm * 0.7); inst.set('stance', 'aim'); inst.aimAt(aim.set(p.x + Math.sin(a) * 14, lerp(p.y, m.tip.y, clamp(14 / (flat(p, m.tip) || 1))) + 1.2, p.z + Math.cos(a) * 14).clone()); return true;
  }

  return {
    raise, noise, shout, notice, act, settle, sees, plain,
    /** How sure he is of you, 0 to 1. */ hunch: (m) => (m.alive && !m.alert && m.seen > 0 ? clamp(m.seen / (0.75 + m.nerve)) : 0),
    /** The worst any of them is at, short of fighting: see MOOD. */ get mood() { return men.reduce((n, m) => (calm(m) ? Math.max(n, m.mood ?? 0) : n), 0); },
    /** For the display: how plain he is to see and how much noise he makes, each 0 to 1. */ show, get uproar() { return uproar; }, reset() { uproar = flash = 0; quiet = 9; },
    update(dt) {
      quiet += dt; if (quiet > UPROAR.after) uproar = Math.max(0, uproar - UPROAR.fades * dt); flash = Math.max(0, flash - dt * 1.3); sheltered = false; const foe = target(); if (foe?.alive && foe.inst) { show.seen = clamp((plain(foe) * (hides(at(foe), null) ? SHOW.bush : 1) * (1 - 0.35 * (sharp().dim ?? 0)) - 0.12) / 0.95); show.loud = Math.max(flash, clamp(steps(foe) / (STEPS.run * sharp().ear))); }
      // The longer and louder it goes on, the more of those who hold their posts come after all
      if ((next -= dt) > 0) return; next = 0.9 + random() * 0.6; if (!known.on || uproar < 0.25) return; const hold = men.filter((m) => m.alive && (m.holds || (!m.alert && m.mood === GUARD && !m.stays))).sort((a, b) => flat(at(a), known.p) - flat(at(b), known.p));
      for (const m of hold) { const { stays } = m; if (m.holds) m.stays = false; if (goes(m)) { m.holds = false; if (!m.alert) { m.sent = true; m.angry = 12; } break; } m.stays = stays; }
    },
  };
}
