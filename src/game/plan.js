// What a run is made of: who is where, what lies about, what light it is, and the one thing that is odd about it. All of it follows from the map and a number, so the same number is always the same run.
import { issued } from '../assets/kinds.js';
import { lerp, rng, smooth } from '../kit/noise.js';
import { dealt } from '../maps/finds.js';

export const TWISTS = {
  keg: { name: 'Powder keg', about: 'Twice the fuel drums' },
  fog: { name: 'Thick fog', about: 'You see less. So do they' },
  dark: { name: 'Last light', about: 'The sun is gone. Keep low and they may never see you' },
  dry: { name: 'Running dry', about: 'You set out with little ammunition' },
  sharp: { name: 'Sharpshooter', about: 'One of them is a sniper. His scope winks before he fires' },
  bounty: { name: 'Bounty', about: 'One of them carries papers, and will run for it' },
};
const SKINS = ['#a8785c', '#6f4a35', '#c09075', '#8d6047', '#b58468', '#7d543d', '#cda085'];

/** How sharp they are, where a map doesn't say: see squad.js. */
export const KEEN = { sight: 46, ear: 2.2, call: 26, forget: 26 };
const DARK = 0.62; // how far the light has gone in the twist of that name
/** How far one can make somebody out in this light and this air, as a share of what it is on a clear day: less as the sun gets low, less again once it is gone, and less in mist. */
export const seeing = (hour, { mist = 1, dusk = 0 } = {}) => ((1 - 0.15 * smooth(4.8, 6, Math.abs(hour - 12))) * (1 - 0.42 * dusk)) / (1 + 0.09 * Math.max(0, mist - 1));

/** Shuffles a copy. */
const mixed = (r, list) => { const l = [...list]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
/** A new number for a run. */
export const roll = () => 1 + Math.floor(Math.random() * 9998);

/** twist: one of TWISTS, 'none', or left to the number. open(a, b): whether somebody at one place on the ground could see somebody at the other. */
export function makePlan(place, { seed = roll(), twist = null, open = () => false } = {}) {
  const r = rng(seed * 7919 + 13), R = (a, b) => lerp(a, b, r()), whole = ([a, b]) => a + Math.floor(r() * (b - a + 1)), one = (l) => l[Math.floor(r() * l.length)];
  const odd = one(place.twists ?? Object.keys(TWISTS)); twist = twist ?? odd; const world = ([x, z]) => place.fromCamp(x, z), { site } = place;
  const start = one(place.starts), own = R(...place.hours), hour = twist === 'dark' ? 17.5 : own;

  // Guns are dealt so that no two runs have quite the same mix, but never more than two launchers
  const held = place.goal === 'waves', count = held ? 0 : whole(place.count), // when they come in waves nobody is there to begin with
    guns = mixed(r, [r() < 0.8 ? 'launcher' : 'shotgun', count > 9 && r() < 0.4 ? 'launcher' : 'handgun', 'shotgun', 'handgun', 'shotgun', 'handgun', 'shotgun', 'handgun', 'handgun', 'shotgun', 'handgun', 'shotgun', 'handgun', 'shotgun'].slice(0, count));
  const away = (s) => { const [x, z] = world(s.beat[0]); return Math.hypot(x - start.at[0], z - start.at[1]); };
  // Nobody has him in view as he sets out, if there are places enough where they wouldn't
  const bad = (s) => (away(s) < 30 ? 2 : 0) + (away(s) < 60 && open(start.at, world(s.beat[0])) ? 1 : 0), spots = mixed(r, place.spots).map((s) => [bad(s), s]).sort((a, b) => a[0] - b[0]).map(([, s]) => s).slice(0, count), man = (s, weapon, i) => ({ weapon, at: world(s.beat[0]), beat: s.beat.map(world), hold: weapon === 'launcher' ? 17 : s.hold, skin: SKINS[(i + seed) % SKINS.length], temper: s.temper ?? null });
  const raiders = spots.map((s, i) => man(s, guns[i % guns.length], i));
  // The ones he is after, each with a few men of his own standing round him, and those who only get there later. One guard in each party comes looking for whoever is shooting; the others stay by him
  const late = []; if (place.officers) {
    const { posts, late: more = [], skulk } = place.officers, sets = mixed(r, posts), kept = []; let n = 0; for (const p of sets) if (kept.length < place.officers.here && kept.every((o) => Math.hypot(o.at[0] - p.at[0], o.at[1] - p.at[1]) > 12)) kept.push(p); for (const p of sets) if (kept.length < place.officers.here && !kept.includes(p)) kept.push(p);
    const skin = () => SKINS[(n++ * 3 + seed) % SKINS.length], chief = (more) => ({ weapon: 'handgun', officer: true, tag: 'officer', temper: 'wary', stays: true, skulk, flee: [...mixed(r, place.entries)[0]].reverse(), skin: skin(), ...more }), guard = (i, more) => ({ weapon: one(i % 2 ? ['handgun', 'handgun', 'shotgun'] : ['shotgun', 'handgun', 'launcher'].slice(0, n % 5 ? 2 : 3)), temper: i ? 'wary' : 'steady', stays: i > 0, hold: 14, skin: skin(), ...more });
    for (const p of kept) { const [x, z] = world(p.at); raiders.push(chief({ at: [x, z], beat: [p.at, ...(p.to ? [p.to] : [])].map(world) })); p.guards.forEach((g, i) => { const [u, v] = world(g), a = Math.atan2(u - x, v - z); raiders.push(guard(i, { at: [u, v], beat: [[u, v], [u + Math.cos(a) * 1.1, v - Math.sin(a) * 1.1]], face: a, yaw: a })); }); }
    if (place.officers.boss) one(raiders.filter((m) => m.officer)).boss = true; // in a campaign one of them matters more than the rest
    // On foot along one of the ways in, in a loose file, to where they are expected
    more.forEach(({ after, way, to }) => { const line = place.entries[way], end = world(to), step = (dx, dz) => [...line, end].map(([x, z]) => [x + dx, z + dz]), file = (dx, dz, ahead) => { const pts = step(dx, dz), a = Math.atan2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]), at = [pts[0][0] + Math.sin(a) * ahead, pts[0][1] + Math.cos(a) * ahead]; return { at, beat: pts.slice(1), march: pts.length - 2, yaw: a }; };
      late.push({ after, men: [chief(file(0, 0, 0)), guard(0, file(0.9, 0.5, 3.2)), guard(1, { ...file(-1.5, 0.9, 1), face: -0.8 }), guard(2, { ...file(1.4, -1.2, -2.6), face: 0.9 })] }); });
  }
  // Posts along a road, each with a few men, some of them at a mortar, and with what they had there to shoot with. The first two are manned to begin with; run.js mans the others as he gets nearer
  const stops = (place.stops ?? []).map((s, i) => {
    const n = whole(s.men), tag = `post${i}`, tube = s.tube === undefined ? null : place.heavy[s.tube], skin = (k) => SKINS[(i * 4 + k * 3 + seed) % SKINS.length], men = [], arms = [...mixed(r, i > 1 ? ['launcher', 'shotgun', 'handgun'] : ['shotgun', 'handgun', 'handgun']), 'shotgun', 'handgun'];
    if (tube) { const { at, yaw } = tube, out = (u, v) => [at[0] + Math.cos(yaw) * u + Math.sin(yaw) * v, at[1] - Math.sin(yaw) * u + Math.cos(yaw) * v]; [[0.42, -1.12], [-0.62, -1.3]].forEach(([u, v], k) => men.push({ weapon: k ? 'shotgun' : 'handgun', at: out(u, v), beat: [out(u, v)], hold: 14, temper: 'wary', stays: true, tag: `${tag} crew`, face: yaw, yaw, skin: skin(k) })); }
    for (const p of mixed(r, s.posts).slice(0, n - men.length)) { const k = men.length, weapon = arms[k - (tube ? 2 : 0)]; men.push({ weapon, at: p.at, beat: [p.at, ...(p.to ? [p.to] : [])], hold: weapon === 'launcher' ? 17 : p.hold ?? 11, stays: !!p.stays, tag, yaw: p.face, skin: skin(k), temper: p.stays ? 'wary' : null }); }
    return { name: s.name, line: s.line, at: s.at, back: s.back, tube: s.tube ?? null, men };
  });
  // In a campaign: an officer at one of the posts, with papers that he will run off with
  if (place.papers) { const { stop, beat, flee } = place.papers; stops[stop].men.push({ weapon: 'handgun', officer: true, tag: 'bounty', temper: 'wary', at: beat[0], beat, flee, hold: 12, skin: SKINS[(seed + 2) % SKINS.length] }); }
  // And in the last leg of one that he put together himself: their commander, in place of one of those who would be there anyway. At the last post, in the last wave, or beside a driver
  const lead = (m) => m && Object.assign(m, { weapon: 'handgun', officer: true, boss: true, temper: 'wary', hold: 12 });
  if (place.chief && stops.length) lead(stops.at(-1).men.find((m) => !m.tag.endsWith('crew')));
  if (stops.length) raiders.push(...stops[0].men, ...stops[1].men);
  // Two men to each of their howitzers: one at its wheels, one at its shells
  const works = !!place.battery?.relief, pairOf = (i, more = 0) => { const { at, yaw } = place.heavy[i], out = (u, v) => [at[0] + Math.cos(yaw) * u + Math.sin(yaw) * v, at[1] - Math.sin(yaw) * u + Math.cos(yaw) * v]; return [[[1.05, -0.95]], [[-0.55, -1.7], [-0.9, -2.3]]].map((beat, k) => ({ weapon: k ? 'shotgun' : 'ak', at: out(...beat[0]), beat: beat.map(([u, v]) => out(u, v)), hold: 12, skin: SKINS[(i * 2 + k + seed + more) % SKINS.length], temper: 'wary', tag: `crew${i}`, yaw, ...(works ? { face: yaw, serves: true, stays: true } : null) })); };
  if (place.battery) (place.heavy ?? []).forEach(({ kind }, i) => { if (kind === 'howitzer') raiders.push(...pairOf(i)); });
  // Those who come along the road, each in his seat (assets/vehicles.js). guard: he looks after the supplies, and from where: [how far out from its side, how far forward of its middle]
  let convoy = null; if (place.convoy) {
    const n = whole(place.convoy.riders), arms = ['shotgun', 'handgun', ...mixed(r, ['launcher', 'shotgun', 'handgun', 'shotgun', 'handgun'])], posts = mixed(r, [[1, 1.4], [0, -2.6], [2, -0.6], [1, -3.4], [0, 2.4]]), tempers = mixed(r, ['bold', 'steady', 'bold', 'wary', 'steady', 'steady', 'wary']);
    const men = [{ car: 'jeep', seat: 'gunner', weapon: 'handgun', temper: 'steady' }, { car: 'jeep', seat: 'driver', weapon: 'handgun', temper: 'wary' }, { car: 'carrier', seat: 'driver', weapon: 'handgun', temper: 'wary' }, ...Array.from({ length: n }, (_, i) => ({ car: 'carrier', seat: `bench${i + 1}`, weapon: arms[i], temper: tempers[i], guard: i === 1 || (i === 0 && n > 6) ? posts[i] : null })),
      { car: 'supply', seat: 'driver', weapon: 'handgun', temper: 'wary', guard: posts[2] }, { car: 'supply', seat: 'mate', weapon: 'shotgun', temper: 'steady', guard: posts[3] }, { car: 'supply', seat: 'bench1', weapon: 'handgun', temper: 'steady', guard: posts[4] }, { car: 'fuel', seat: 'driver', weapon: 'handgun', temper: 'wary' }];
    if (place.chief) lead(men.find((m) => m.car === 'supply' && m.seat === 'mate'));
    convoy = { men: men.map((m, i) => ({ ...m, tag: m.car, hold: m.weapon === 'launcher' ? 20 : m.guard ? 16 : 12, skin: SKINS[(i * 3 + seed) % SKINS.length] })) };
  }
  const waves = held ? place.waves({ r, mixed }) : null; if (waves) for (const w of waves) w.men.forEach((m, i) => { m.skin = SKINS[(i * 3 + seed + w.ways.length) % SKINS.length]; });
  if (place.chief && held) lead(waves.at(-1).men[0]); else if (place.chief && !stops.length && !convoy) lead(raiders.find((m) => !m.tag));
  // A sniper or two of theirs, apart from the one who is a twist: high up if that place is free, or else at the longest of the others. In the third wave and the last they bring one
  const marksman = (m) => m && Object.assign(m, { weapon: 'sniper', hold: Math.max(40, m.hold), temper: 'wary' });
  if (held) for (const w of [waves[2], waves[4]]) { const m = w?.men.findLast((o) => o.weapon === 'handgun' && !o.officer); if (m) { marksman(m); m.post = [world(one(place.perch.beat))]; } }
  else if (stops.length) for (const i of [2, 4]) marksman(stops[i].men.findLast((m) => !m.tag.endsWith('crew') && !m.officer && m.weapon !== 'launcher'));
  else if (place.perch && place.goal !== 'marks') {
    const free = raiders.filter((m) => !m.tag && !m.officer && m.weapon !== 'launcher'), first = free.at(-1); if (first && twist !== 'sharp') Object.assign(marksman(first), { at: world(place.perch.beat[0]), beat: place.perch.beat.map(world), hold: place.perch.hold });
    if (count > 8 || (first && twist === 'sharp' && count > 5)) marksman(free.filter((m) => m !== first).sort((a, b) => b.hold - a.hold)[0]);
  }
  if (held) {
    if (twist === 'sharp') for (const w of [waves[1], waves[3]]) w.men.push({ weapon: 'sniper', tag: 'sharp', temper: 'wary', post: place.perch.beat.map(world), hold: 40 });
    if (twist === 'bounty') { const w = waves[2], m = w.men.find((o) => o.weapon === 'handgun'); Object.assign(m, { tag: 'bounty', flee: [...place.entries[w.ways[0]]].reverse().slice(1) }); w.men.splice(w.men.indexOf(m), 1); w.men.unshift(m); }
  } else if (twist === 'sharp' && place.stops) stops[place.perch.stop].men.push({ weapon: 'sniper', tag: 'sharp', temper: 'wary', at: place.perch.beat[0], beat: place.perch.beat, hold: 60, skin: SKINS[seed % SKINS.length] });
  else if (twist === 'sharp') raiders[Math.max(0, raiders.findLastIndex((m) => !m.tag && m.weapon !== 'sniper'))] = { ...man(place.perch, 'sniper', 3), tag: 'sharp' };
  if (twist === 'bounty' && !held) { const m = raiders.find((o) => o.weapon === 'handgun' && !o.tag) ?? raiders[0]; const out = mixed(r, place.entries).sort((a, b) => Math.hypot(a[0][0] - start.at[0], a[0][1] - start.at[1]) < Math.hypot(b[0][0] - start.at[0], b[0][1] - start.at[1]) ? 1 : -1)[0]; Object.assign(m, { weapon: 'handgun', tag: 'bounty', flee: [...out].reverse() }); }

  // Fuel that has to go: three of the places it may be kept, not too close together
  const dumps = []; if (place.dumps) { for (const d of mixed(r, place.dumps)) if (dumps.length < 3 && dumps.every((o) => Math.hypot(o[0][0] - d[0][0], o[0][1] - d[0][1]) > 12)) dumps.push(d); }
  const exit = place.exits ? mixed(r, [...place.exits].sort((a, b) => Math.hypot(b[0] - start.at[0], b[1] - start.at[1]) - Math.hypot(a[0] - start.at[0], a[1] - start.at[1])).slice(0, 2))[0] : null;
  const lots = mixed(r, place.lots), some = whole(place.drumLots), barrels = [...dumps, ...(place.always ?? []), ...lots.slice(0, twist === 'keg' ? some * 2 : some)].flat().slice(0, place.room.barrels).map(([x, z, yaw, { lying = false } = {}]) => { const [u, v] = world([x, z]); return { x: u, z: v, yaw: site.yaw + yaw, lying }; });
  const shelves = mixed(r, place.shelves), wanted = twist === 'dry' ? mixed(r, place.supplies).slice(0, 3) : place.supplies, boxes = wanted.slice(0, shelves.length).map((what, i) => { const [x, z, yaw] = shelves[i], [u, v] = world([x, z]); return { kind: what, x: u, z: v, yaw: site.yaw + yaw }; });
  if (start.box) { const [x, z, yaw] = start.box; boxes.push({ kind: 'rifle', x, z, yaw }); } // always something on the way in
  const [hx, hz, turn] = one(place.hides ?? [[0, 0, 0]]), [lx, lz] = world([hx, hz]), left = place.loot.slice(0, 1).map((id) => ({ id, x: lx, z: lz, yaw: turn })); for (const s of place.stops ?? []) { const on = mixed(r, s.shelves), guns = mixed(r, s.hides); s.supplies.slice(0, twist === 'dry' ? -1 : undefined).forEach((kind, i) => { const [x, z, yaw] = on[i]; boxes.push({ kind, x, z, yaw }); }); s.loot.forEach((id, i) => { const [x, z, yaw] = guns[i]; left.push({ id, x, z, yaw }); }); } for (const id of place.loot.slice(1)) { const [u, v, a] = one(place.hides.filter((h) => h[0] !== hx)), [x, z] = world([u, v]); left.push({ id, x, z, yaw: a }); }
  if (start.rocket) { const [x, z] = start.rocket, a = place.toward(start.at, start.rocket); left.push({ id: 'rocket', x, z, yaw: a + 1.35 }); boxes.push({ kind: 'rocket', x: x + 0.75 * Math.sin(a + 0.35), z: z + 0.75 * Math.cos(a + 0.35), yaw: a + 3.35 }); } // and a rocket launcher, the same way
  if (start.rifle) { const [x, z] = start.rifle, a = place.toward(start.at, start.rifle); left.push({ id: 'sniper', x, z, yaw: a + 1.35 }); boxes.push({ kind: 'sniper', x: x + 0.62 * Math.sin(a + 0.3), z: z + 0.62 * Math.cos(a + 0.3), yaw: a + 3.35 }); } // a sniper rifle lying across the way in, with a box of rounds behind it
  if (start.rifle && place.arms !== false) { const [x, z] = start.rifle, a = place.toward(start.at, start.rifle), [far, side] = place.spare ?? [0.4, -1.5]; left.push({ id: seed % 2 ? 'm249' : 'mk14', x: x + far * Math.sin(a) + side * Math.cos(a), z: z + far * Math.cos(a) - side * Math.sin(a), yaw: a + 1.1 }); } // and beside it a machine gun or a heavy rifle, turn about
  if (place.finds.length) { const more = dealt(place.finds, seed, twist === 'dry'); boxes.push(...more.boxes); left.push(...more.left); } // and what others have left behind, off the way in
  if (place.behind) for (const s of stops) s.after = ['handgun', 'shotgun'].map((weapon, i) => ({ weapon, hold: 10, temper: 'bold', tag: 'behind', skin: SKINS[(i + 5 + seed) % SKINS.length] }));
  const extra = place.more ? Array.from({ length: whole(place.more) }, (_, i) => ({ weapon: guns[(i + 1) % guns.length] === 'launcher' ? 'shotgun' : guns[(i + 1) % guns.length], hold: 9, temper: i % 2 ? 'steady' : 'bold', skin: SKINS[(i + 3 + seed) % SKINS.length] })) : [];
  for (const list of [raiders, extra, convoy?.men, ...stops.flatMap((s) => [s.men, s.after]), ...(late ?? []).map((l) => l.men), ...(waves ?? []).map((w) => w.men)]) list?.forEach(issued);
  return {
    place, seed, twist, hour, start, raiders, late, stops, extra, convoy, /** Two men to take over howitzer no. i of place.heavy, for as many times as the map allows. */ relief: { pairs: place.battery?.relief?.pairs ?? 0, pairOf }, barrels, boxes, left, r, exit, dumps: dumps.map((d, i) => { const [x, z] = world([d.reduce((n, o) => n + o[0], 0) / d.length, d.reduce((n, o) => n + o[1], 0) / d.length]); return { x, z, from: dumps.slice(0, i).flat().length, n: d.length }; }),
    air: { ...place.air, ...(twist === 'fog' ? { mist: Math.max(place.air?.mist ?? 1, 11), low: 4, thin: 0.02 } : null), ...(twist === 'dark' ? { dusk: Math.max(place.air?.dusk ?? 0, DARK) } : null) },
    supply: { share: twist === 'dry' ? 0.3 : 1, endless: !!place.endless, rounds: place.rounds ?? null, bombs: place.bombs ?? null }, waves,
    /** How sharp they are: see squad.js. What a map says goes for its usual light and air. Fog and dark blind them as much as they do him, and both together more. */
    keen: keenness(place, own, hour, twist),
  };
}
function keenness(place, usual, hour, twist) {
  const all = { ...KEEN, ...place.keen }, { air = {} } = place, dusk = Math.max(air.dusk ?? 0, twist === 'dark' ? DARK : 0), now = { mist: twist === 'fog' ? Math.max(air.mist ?? 1, 11) : air.mist, dusk }, worse = Math.min(1, seeing(hour, now) / seeing(usual, air)), sight = all.sight * worse;
  return { ...all, sight, dim: dusk, ...(twist === 'fog' || twist === 'dark' ? { reach: Math.max(22, sight * 0.9) } : null) };
}
/** How many of each gun there have to be bodies for, over the whole of a run. */
export function musterOf(plan) { const need = {}, add = (list, to) => { for (const m of list) { const k = m.officer ? 'officer' : m.weapon; to[k] = (to[k] ?? 0) + 1; } return to; }; add([...(plan.stops?.length ? [] : plan.raiders), ...(plan.extra ?? []), ...(plan.convoy?.men ?? []), ...(plan.relief?.pairs ? plan.raiders.filter((m) => m.serves).slice(0, 4) : []), ...(plan.late ?? []).flatMap((l) => l.men)], need); (plan.stops ?? []).forEach((s, i, all) => { for (const [k, n] of Object.entries(add([...s.men, ...(all[i + 1]?.men ?? []), ...(all[i + 2]?.men ?? []), ...(s.after ?? [])], {}))) need[k] = Math.max(need[k] ?? 0, n); }); for (const [k, n] of Object.entries(plan.place.horde?.bodies ?? {})) need[k] = Math.max(need[k] ?? 0, n); (plan.waves ?? []).forEach((w, i, all) => { for (const [k, n] of Object.entries(add([...w.men, ...(all[i - 1]?.men.slice(0, 3) ?? [])], {}))) need[k] = Math.max(need[k] ?? 0, n); }); return need; } // the fallen of one wave are still lying there when the next one comes
