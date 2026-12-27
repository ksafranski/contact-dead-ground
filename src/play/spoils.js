// What the raiders make of the things you leave about: a mortar or a machine gun with nobody at it, a rocket launcher in the grass. Who goes for them, and when, is in ../assets/tactics.js.
import * as THREE from 'three';
import { GUNS } from '../assets/combat.js';
import { createBattery } from '../game/battery.js';

const LYING = { rocket: 24, launcher: 17, m249: 15 }; // the guns they pick up, and how far off each likes to fight with it, m
/** far: how far a man will go for a gun on the ground, or a big one, m. yours: nothing nearer to you than this is worth trying for, m. */
const WORTH = { far: [15, 26], yours: [7, 10] };
/** From how near and how far off you a big gun is any use to them, m. */
const USE = { mortar: [20, 84], howitzer: [26, 116], machinegun: [8, 80] };
const RULES = { every: [7.5, 11], first: [3.4, 5.2], wide: [11, 8, 6, 5], lost: 9, near: 18, forget: 10, weak: 0.7, uses: true }; // how they shell you with your own mortar: see battery.js

/** player, loose, combat, field, squad: as in fight.js. taken(what): one of them has got hold of something. */
export function createSpoils({ player, loose, combat, field, squad, sound = null, taken = () => {} }) {
  let battery = null, of = null, look = 0, big = false; const him = () => player.inst.object.position, away = (x, z) => Math.hypot(him().x - x, him().z - z), kinds = () => (field()?.heavy?.list ?? []).filter((h) => h.kind !== 'howitzer' || big);
  const others = (m) => (squad()?.men ?? []).filter((o) => o !== m && o.alive), wanted = (m, what) => others(m).some((o) => o.act?.find && (o.act.find.gun ?? o.act.find.heavy) === what);
  /** Whether a big gun can be laid on somebody at p. */
  function reaches(h, p) { const dx = p.x - h.p.x, dz = p.z - h.p.z, d = Math.hypot(dx, dz), [near, far] = USE[h.kind], b = Math.atan2(dx, dz) - h.yaw; return d > near && d < far && Math.abs(Math.atan2(Math.sin(b), Math.cos(b))) < h.gun.wide + 0.08; }
  const idle = (h) => !h.broken && !h.owner && !h.taken?.alive && h.shells > 0;
  const api = {
    /** Whether a howitzer is theirs to take over as well. */
    set big(v) { big = v; }, reaches,
    /** The nearest thing worth his while, as { x, z, gun } or { x, z, heavy }, or null. guess: where he thinks you are. */
    look(m, guess) {
      if (!player.inst) return null; const p = m.inst.object.position; let best = null, near = Infinity; const see = (x, z, most, yours, o) => { const d = Math.hypot(x - p.x, z - p.z); if (d < most && d < near && away(x, z) > Math.max(yours, d * 0.7)) { near = d; best = { x, z, ...o }; } };
      for (const g of loose.list) if (LYING[g.id] && g.rounds > 0 && g.t > 2.5 && !wanted(m, g)) see(g.p.x, g.p.z, WORTH.far[0], WORTH.yours[0], { gun: g });
      for (const h of kinds()) { if (!idle(h) || !reaches(h, guess) || wanted(m, h) || others(m).some((o) => Math.hypot(o.inst.object.position.x - h.p.x, o.inst.object.position.z - h.p.z) < 3 && (o.serves || o.tag?.includes('crew')))) continue; const s = h.seat(); see(s.x, s.z, WORTH.far[1], WORTH.yours[1], { heavy: h }); }
      return best;
    },
    /** Whether it is still to be had. */
    there: (find) => (find.gun ? loose.list.includes(find.gun) && away(find.x, find.z) > 2.5 : idle(find.heavy) && away(find.x, find.z) > 4),
    /** He picks it up, and lets go of what he had. */
    take(m, { gun }) {
      const { inst } = m, at = loose.where(gun), { id } = gun; inst.aimAt(null); inst.learn(id); const left = inst.take(id, at.p, at.q), a = inst.gait.heading, s = Math.sin(a), c = Math.cos(a); m.found = gun.rounds; loose.remove(gun);
      loose.drop(left, new THREE.Vector3(0.4 * s - 0.8 * c, 0.5, 0.4 * c + 0.8 * s), new THREE.Vector3(c, 0.8, -s)).rounds = GUNS[left.id].found; m.post.weapon = id; m.post.hold = LYING[id]; m.frags = 0; taken(id, m);
    },
    man(m, h) { h.taken = m; h.open(true); m.inst.aimAt(null); m.inst.set('weapon', 'none'); sound?.play('crank', h.p); taken(h.kind, m); },
    quit(m) { const h = m.mans; m.mans = null; if (h?.taken === m) { h.taken = null; if (!h.owner) h.open(false); } m.inst.work(null); m.inst.gait.watch = null; if (m.alive) m.inst.set('weapon', m.post.weapon); },
    update(dt) {
      const f = field(), s = squad(); if (!f?.heavy || !s || !player.inst) return; if (of !== f) { of = f; battery = createBattery({ guns: f.heavy.list.filter((h) => h.kind === 'mortar'), crew: (h) => (h.taken?.alive && h.taken.act?.kind === 'man' ? [h.taken] : []), him, alive: () => player.alive, combat, field: f, hear: (n, at, how) => sound?.play(n, at, how), rules: RULES }); }
      const { known } = s; if ((look -= dt) < 0) { look = 1; if (known.on && known.age < 4 && !known.empty && f.heavy.list.some((h) => h.kind === 'mortar' && h.taken?.alive)) battery.spot(known.p); } battery.update(dt);
    },
    reset() { of = null; },
  };
  return api;
}
