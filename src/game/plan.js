// What a run is made of: who is where, what lies about, what light it is, and the one thing that is odd about it. All of it follows from the map and a number, so the same number is always the same run.
import { clamp, lerp, rng } from '../kit/noise.js';

export const TWISTS = {
  keg: { name: 'Powder keg', about: 'Twice the fuel drums' },
  fog: { name: 'Thick fog', about: 'You see less. So do they' },
  dry: { name: 'Running dry', about: 'You set out with little ammunition' },
  sharp: { name: 'Sharpshooter', about: 'One of them is a sniper. His scope winks before he fires' },
  bounty: { name: 'Bounty', about: 'One of them carries papers, and will run for it' },
};
const SKINS = ['#a8785c', '#6f4a35', '#c09075', '#8d6047', '#b58468', '#7d543d', '#cda085'];
export const RAMPAGE = 90; // s

/** Shuffles a copy. */
const mixed = (r, list) => { const l = [...list]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
/** A new number for a run. */
export const roll = () => 1 + Math.floor(Math.random() * 9998);
/** The number that goes with a day, and which map and which odd thing it falls to. */
export function today(places, date = new Date()) {
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`, n = [...day].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261), r = rng(n);
  return { day, seed: 1 + Math.floor(r() * 9998), map: places[Math.floor(r() * places.length)].id, twist: Object.keys(TWISTS)[Math.floor(r() * 5)] };
}

/** kind: 'goal' or 'rampage'. twist: one of TWISTS, or left to the number. open(a, b): whether somebody at one place on the ground could see somebody at the other. */
export function makePlan(place, { seed = roll(), kind = 'goal', twist = null, open = () => false } = {}) {
  const r = rng(seed * 7919 + 13), R = (a, b) => lerp(a, b, r()), whole = ([a, b]) => a + Math.floor(r() * (b - a + 1)), one = (l) => l[Math.floor(r() * l.length)], wild = kind === 'rampage';
  const odd = one(Object.keys(TWISTS)); twist = wild ? null : twist ?? odd; const world = ([x, z]) => place.fromCamp(x, z), { site } = place;
  const start = one(place.starts), hour = R(...place.hours);

  // Guns are dealt so that no two runs have quite the same mix, but never more than two launchers
  const held = place.goal === 'waves' && !wild, count = held ? 0 : whole(place.count), // when they come in waves nobody is there to begin with
    guns = mixed(r, [r() < 0.8 ? 'launcher' : 'shotgun', count > 9 && r() < 0.4 ? 'launcher' : 'handgun', 'shotgun', 'handgun', 'shotgun', 'handgun', 'shotgun', 'handgun', 'handgun', 'shotgun', 'handgun', 'shotgun', 'handgun', 'shotgun'].slice(0, count));
  const away = (s) => { const [x, z] = world(s.beat[0]); return Math.hypot(x - start.at[0], z - start.at[1]); };
  // Nobody has him in view as he sets out, if there are places enough where they wouldn't
  const bad = (s) => (away(s) < 30 ? 2 : 0) + (away(s) < 60 && open(start.at, world(s.beat[0])) ? 1 : 0), spots = mixed(r, place.spots).map((s) => [bad(s), s]).sort((a, b) => a[0] - b[0]).map(([, s]) => s).slice(0, count), man = (s, weapon, i) => ({ weapon, at: world(s.beat[0]), beat: s.beat.map(world), hold: weapon === 'launcher' ? 17 : s.hold, skin: SKINS[(i + seed) % SKINS.length], temper: s.temper ?? null });
  const raiders = spots.map((s, i) => man(s, guns[i % guns.length], i));
  const waves = held ? place.waves({ r, mixed }) : null; if (waves) for (const w of waves) w.men.forEach((m, i) => { m.skin = SKINS[(i * 3 + seed + w.ways.length) % SKINS.length]; });
  if (held) {
    if (twist === 'sharp') for (const w of [waves[1], waves[3]]) w.men.push({ weapon: 'sniper', tag: 'sharp', temper: 'wary', post: place.perch.beat.map(world), hold: 40 });
    if (twist === 'bounty') { const w = waves[2], m = w.men.find((o) => o.weapon === 'handgun'); Object.assign(m, { tag: 'bounty', flee: [...place.entries[w.ways[0]]].reverse().slice(1) }); w.men.splice(w.men.indexOf(m), 1); w.men.unshift(m); }
  } else if (twist === 'sharp') raiders[raiders.length - 1] = { ...man(place.perch, 'sniper', 3), tag: 'sharp' };
  if (twist === 'bounty' && !held) { const m = raiders.find((o) => o.weapon === 'handgun') ?? raiders[0]; const out = mixed(r, place.entries).sort((a, b) => Math.hypot(a[0][0] - start.at[0], a[0][1] - start.at[1]) < Math.hypot(b[0][0] - start.at[0], b[0][1] - start.at[1]) ? 1 : -1)[0]; Object.assign(m, { weapon: 'handgun', tag: 'bounty', flee: [...out].reverse() }); }

  // Fuel that has to go: three of the places it may be kept, not too close together
  const dumps = []; if (place.dumps && !wild) { for (const d of mixed(r, place.dumps)) if (dumps.length < 3 && dumps.every((o) => Math.hypot(o[0][0] - d[0][0], o[0][1] - d[0][1]) > 12)) dumps.push(d); }
  const exit = place.exits ? mixed(r, [...place.exits].sort((a, b) => Math.hypot(b[0] - start.at[0], b[1] - start.at[1]) - Math.hypot(a[0] - start.at[0], a[1] - start.at[1])).slice(0, 2))[0] : null;
  const lots = mixed(r, wild && place.dumps ? [...place.lots, ...place.dumps] : place.lots), some = whole(place.drumLots), barrels = [...dumps, ...(place.always ?? []), ...lots.slice(0, twist === 'keg' ? some * 2 : wild ? lots.length : some)].flat().slice(0, place.room.barrels).map(([x, z, yaw, { lying = false } = {}]) => { const [u, v] = world([x, z]); return { x: u, z: v, yaw: site.yaw + yaw, lying }; });
  const shelves = mixed(r, place.shelves), wanted = twist === 'dry' ? mixed(r, place.supplies).slice(0, 3) : place.supplies, boxes = wanted.slice(0, shelves.length).map((what, i) => { const [x, z, yaw] = shelves[i], [u, v] = world([x, z]); return { kind: what, x: u, z: v, yaw: site.yaw + yaw }; });
  if (start.box) { const [x, z, yaw] = start.box; boxes.push({ kind: 'rifle', x, z, yaw }); } // always something on the way in
  const [hx, hz, turn] = one(place.hides), [lx, lz] = world([hx, hz]), left = [{ id: 'launcher', x: lx, z: lz, yaw: turn }];
  if (start.rifle && !wild) { const [x, z] = start.rifle, a = place.toward(start.at, start.rifle); left.push({ id: 'sniper', x, z, yaw: a + 1.35 }); boxes.push({ kind: 'sniper', x: x + 0.62 * Math.sin(a + 0.3), z: z + 0.62 * Math.cos(a + 0.3), yaw: a + 3.35 }); } // a sniper rifle lying across the way in, with a box of rounds behind it
  const extra = place.more && !wild ? Array.from({ length: whole(place.more) }, (_, i) => ({ weapon: guns[(i + 1) % guns.length] === 'launcher' ? 'shotgun' : guns[(i + 1) % guns.length], hold: 9, temper: i % 2 ? 'steady' : 'bold', skin: SKINS[(i + 3 + seed) % SKINS.length] })) : [];
  return {
    place, seed, kind, twist, hour, start, raiders, extra, barrels, boxes, left, r, exit, dumps: dumps.map((d, i) => { const [x, z] = world([d.reduce((n, o) => n + o[0], 0) / d.length, d.reduce((n, o) => n + o[1], 0) / d.length]); return { x, z, from: dumps.slice(0, i).flat().length, n: d.length }; }),
    air: { ...place.air, ...(twist === 'fog' ? { mist: Math.max(place.air?.mist ?? 1, 11), low: 4, thin: 0.02 } : null) },
    supply: wild ? { share: 1, endless: true } : { share: twist === 'dry' ? 0.3 : 1 }, waves,
    /** How sharp they are: see squad.js. Fog blinds them as much as it does him. */
    keen: { sight: 46, ear: 2.2, call: 26, ...place.keen, ...(twist === 'fog' ? { sight: 24, reach: 22 } : null) },
  };
}
/** How many of each gun there have to be bodies for, over the whole of a run. */
export function musterOf(plan) { const need = {}, add = (list, to) => { for (const m of list) to[m.weapon] = (to[m.weapon] ?? 0) + 1; return to; }; add([...plan.raiders, ...(plan.extra ?? [])], need); (plan.waves ?? []).forEach((w, i, all) => { for (const [k, n] of Object.entries(add([...w.men, ...(all[i - 1]?.men.slice(0, 3) ?? [])], {}))) need[k] = Math.max(need[k] ?? 0, n); }); return need; } // the fallen of one wave are still lying there when the next one comes
