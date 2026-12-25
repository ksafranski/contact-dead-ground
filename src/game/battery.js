// The raiders' own howitzers and mortars. While any of its crew is alive and beside it, a gun shells whoever they have been told about: the first rounds wide, then closer, for as long as he stays where he is.
import * as THREE from 'three';
import { clamp } from '../kit/noise.js';
import { HEAVY, thrownAt } from '../assets/combat.js';

const GUNS = { howitzer: { ...HEAVY.howitzer, speed: 33.5, high: true, radius: 7, blast: 170, power: 3.4, life: 12, most: 118 }, mortar: { ...HEAVY.mortar, speed: 30, radius: 5.2, blast: 120, power: 1.9, most: 86 } }, WHISTLE = 1.55; // most: how far off they fire at anybody, m. Thrown high, so that there is time to get out from under it. WHISTLE: how long before it lands he hears it coming, s
/**
 * guns: the heavy weapons they have, from field.heavy.list. crew(h): those who work it who are still up. him(): where he is.
 * rules: { every: [least, most] seconds between a gun's rounds, wide: [m, …] (how far off the first, the second and so on come down), lost: how far he has to have moved for them to start again, m, near: closer than this they don't fire at him }.
 * spot(p): tells them where to shoot. follows: whether they see him for themselves.
 */
export function createBattery({ guns, crew, him, alive, combat, field, hear, rules, r = Math.random }) {
  const R = (a, b) => a + r() * (b - a), aim = new THREE.Vector3(), all = guns.map((h, i) => ({ h, next: R(...rules.every) * (0.4 + 0.5 * i), turn: 0 })), flying = []; let known = rules.follows ? 0 : -1, shots = 0, cold = 0; const last = new THREE.Vector3(1e6, 0, 0);
  return {
    get known() { return known >= 0; }, get shots() { return shots; }, flying,
    /** Somebody has given himself away at p. */
    spot(p) { cold = 0; if (known < 0) all.forEach((g, i) => { g.next = R(1.8, 3.4) + i * 2.6; }); known = 0; aim.copy(p); },
    update(dt) {
      for (let i = flying.length - 1; i >= 0; i--) { const f = flying[i]; if (!combat.grenades.includes(f)) { flying.splice(i, 1); continue; } if (!f.heard && f.lands - f.t < WHISTLE && f.land.distanceTo(him()) < 34) { f.heard = true; hear('incoming', f.land, { vol: clamp(1.25 - f.land.distanceTo(him()) / 34, 0.25, 1) }); } }
      if (known < 0 || !alive()) return; if (rules.follows) aim.copy(him()); else if ((cold += dt) > rules.forget) { known = -1; return; } // nothing more from there: they leave it
      for (const g of all) {
        const { h } = g, GUN = GUNS[h.kind]; if (h.broken || h.owner) continue; const men = crew(h), d = aim.distanceTo(h.p);
        // Laid while it is being loaded
        const goal = g.goal ?? aim, v = thrownAt(h.p, goal, GUN.speed, true), b = clamp(Math.atan2(Math.sin(Math.atan2(v.x, v.z) - h.yaw), Math.cos(Math.atan2(v.x, v.z) - h.yaw)), -h.gun.wide, h.gun.wide), lift = Math.asin(clamp(v.y / GUN.speed, 0, 1)), k = (a, to, m) => a + clamp(to - a, -m, m);
        if (men.length) h.lay(k(h.bearing, b, 0.3 * dt), k(h.lift, lift, 0.3 * dt)); else continue;
        if ((g.next -= dt) > 0 || him().distanceTo(h.p) < rules.near || d > GUN.most) continue;
        if (aim.distanceTo(last) > rules.lost) shots = 0; last.copy(aim); const wide = rules.wide[Math.min(shots, rules.wide.length - 1)], a = r() * 6.283, x = aim.x + Math.cos(a) * wide * R(0.7, 1.1), z = aim.z + Math.sin(a) * wide * R(0.7, 1.1); shots++;
        const at = new THREE.Vector3(x, field.groundAt(x, z), z), { from } = h.muzzle(), shell = combat.shell(men[0], from, thrownAt(from, at, GUN.speed, true), GUN, { weak: rules.weak ?? 0.8, name: h.kind === 'mortar' ? 'mortar' : 'shell' }); h.fired(); g.next = R(...rules.every); flying.push(shell); if (h.kind === 'howitzer') hear('breech', h.p, { delay: 1.4 });
      }
    },
  };
}
