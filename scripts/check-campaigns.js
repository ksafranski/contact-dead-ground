// Goes through every campaign on paper: that its legs are on maps there are, that everything he may have done is told of later, that he always has something to shoot with, and that it comes to an end. What the maps are like in it is tried out in check-maps.js.
import { readFileSync } from 'node:fs';
import { GUNS } from '../src/assets/combat.js';
import { PLACES } from '../src/maps/index.js';
import { LEAST, MOST, ORDER, ROLES, SORTS, compose, inOrder, sound } from '../src/game/build.js';
import { CAMPAIGNS, after, begin, feltIn, orderOf, over, packed, placeOf } from '../src/game/campaign.js';

let faults = 0; const say = (where, what) => { faults++; console.warn(`  ${where}: ${what}`); }, gives = new Set([...readFileSync(new URL('../src/game/run.js', import.meta.url), 'utf8').matchAll(/done\.add\('(\w+)'\)/g)].map((m) => m[1]));
console.log('campaigns');
/** One of them, from end to end. */
function goThrough(id, t) {
  if (t.id !== id) say(id, `calls itself ${t.id}`); for (const k of ['name', 'about', 'end', 'close']) if (!t[k]) say(t.name ?? id, `${k} is missing`); const ids = new Set();
  t.legs.forEach((leg, n) => {
    const where = `${t.name}, leg ${n + 1}`; if (!PLACES[leg.map]?.goal) return say(where, `there is no map called “${leg.map}” to play`); for (const k of ['name', 'when', 'opening', 'lead']) if (!leg[k]) say(where, `${k} is missing`);
    for (const m of leg.marks) { if (ids.has(m.id)) say(where, `there are two marks called “${m.id}”`); ids.add(m.id); for (const k of ['ask', 'got', 'yes', 'no']) if (!m[k]) say(where, `the mark “${m.id}” has no ${k}`); const to = m.felt ?? n + 1; if (to <= n || to >= t.legs.length) say(where, `the mark “${m.id}” is told of in leg ${to + 1}, which there isn't`); for (const [, d] of String(m.got).matchAll(/done\.has\('(\w+)'\)/g)) if (!gives.has(d)) say(where, `nothing in game/run.js ever gives “${d}”`); }
    if (leg.change && !t.own) for (const [, m] of String(leg.change).matchAll(/has\('(\w+)'\)/g)) if (!ids.has(m)) say(where, `asks after “${m}”, which no leg before it leaves`);
  });
  // From end to end, having done everything or nothing, and with next to nothing left on him each time
  for (const luck of [true, false]) {
    let at = begin(), told = 0; const seeds = new Set(), how = { done: { has: () => luck }, time: luck ? 60 : 900, score: 1000, field: { heavy: { list: [{ broken: false, shells: luck ? 24 : 0 }] } } };
    while (!over(t, at)) {
      const leg = t.legs[at.n], place = placeOf(leg, at), pack = packed(leg, at), kit = place.kit ?? ['handgun', 'rifle'], order = orderOf(t, at); told += feltIn(t, at).length; seeds.add(`${order.map} ${order.seed}`); if (JSON.stringify(orderOf(t, JSON.parse(JSON.stringify(at)))) !== JSON.stringify(order)) say(leg.name, 'is not laid out the same the second time');
      if (pack) { if (kit.length !== at.carry.kit.length || new Set(kit).size !== kit.length) say(leg.name, `he sets out with ${kit.join(', ')}`); for (const g of kit) if (!(place.rounds[g] > 0) || place.rounds[g] > GUNS[g].rounds) say(leg.name, `he sets out with ${place.rounds[g]} rounds for the ${g}`); if (!kit.includes(place.hand)) say(leg.name, `there is no ${place.hand} for him to hold`); if (leg.issue && !(place.rounds[leg.issue[0]] >= leg.issue[1])) say(leg.name, `he is not given the ${leg.issue[0]}`); if (!(place.bombs >= 1 && place.bombs <= 3)) say(leg.name, `he sets out with ${place.bombs} grenades`); }
      at = after(t, at, { ...how, carry: luck ? { kit: ['rocket', 'shotgun'], hand: 'rocket', rounds: { rocket: 0, shotgun: 24 }, bombs: 0 } : { kit: ['handgun', 'rifle', 'shotgun'], hand: 'none', rounds: { handgun: 0, rifle: 0, shotgun: 0 }, bombs: 3 } });
    }
    if (told !== ids.size) say(t.name, `leaves ${ids.size} marks, and tells of ${told}`); if (Object.values(at.marks).some((v) => v !== luck)) say(t.name, `having done ${luck ? 'everything' : 'nothing'}, he is told otherwise: ${JSON.stringify(at.marks)}`); if (seeds.size !== t.legs.length) say(t.name, 'lays two legs out alike');
  }
}
for (const [id, t] of Object.entries(CAMPAIGNS)) goThrough(id, t);

// Those he puts together himself. First what each map says of itself, then every order of three or four of them, and every five or six in the order the game puts them in
for (const [id, p] of Object.entries(PLACES)) if (p.goal && !ROLES[id]) say(p.name, 'is missing from ROLES in game/build.js, so nobody can pick it');
for (const [id, role] of Object.entries(ROLES)) {
  const where = `build.js, ${id}`; if (!PLACES[id]?.goal) { say(where, 'there is no such map'); continue; } for (const k of ['name', 'opening', 'lead']) if (!role[k]) say(where, `${k} is missing`); if (role.issue && !GUNS[role.issue[0]]) say(where, `there is no gun called ${role.issue[0]}`);
  for (const k of ['sort', 'ask', 'got', 'yes', 'no']) if (!role.leaves[k]) say(where, `leaves.${k} is missing`); if (!SORTS.includes(role.leaves.sort)) say(where, `leaves a mark of the sort “${role.leaves.sort}”, which there isn't`);
  for (const sort of SORTS) if (sort !== 'stores') { const f = role.feels[sort]; if (!f?.yes || !f.no || !f.change) { say(where, `says nothing of “${sort}”`); continue; } const place = PLACES[id], same = (o) => Object.entries(o ?? {}).every(([k, v]) => JSON.stringify(v) === JSON.stringify(place[k]) && typeof v !== 'function'); if (same(f.change(place))) say(where, `“${sort}” changes nothing`); for (const k of Object.keys({ ...f.change(place), ...f.else?.(place) })) if (!(k in place) && k !== 'keen') say(where, `“${sort}” changes ${k}, which the map hasn't got`); }
}
let made = 0; const fault = faults, PART = { dawn: 7, morning: 9, midday: 13, afternoon: 15, evening: 18, dusk: 18 };
const go = (maps) => { if (faults > fault + 8) return; const recipe = { seed: 1 + (made++ % 97), maps }, t = compose(recipe); if (!t) return say(maps.join(', '), 'nothing comes of it'); goThrough('own', t); if (JSON.stringify(compose(recipe)) !== JSON.stringify(t)) say(maps.join(', '), 'does not come out the same the second time');
  t.legs.forEach((leg, i) => { const { hours: [a, b] } = PLACES[leg.map], was = t.legs[i - 1]; if (!(leg.hour >= a && leg.hour <= b)) say(maps.join(', '), `${leg.name} is at ${leg.hour}, and it can only be ${a} to ${b} there`); if (was && leg.hour <= was.hour && !/next/.test(leg.when)) say(maps.join(', '), `it is ${leg.when.toLowerCase()} at ${leg.name}, but the sun has gone back`); if (!Object.keys(PART).some((p) => leg.when.toLowerCase().includes(p))) say(maps.join(', '), `“${leg.when}” is no time of day`); });
  const end = placeOf(t.legs.at(-1), { ...begin(), n: maps.length - 1 }), name = t.end.split(' ')[0]; if (end.chief !== name && end.officers?.boss !== name) say(maps.join(', '), `${name} is not there at the end`); if (t.legs.slice(0, -1).some((l, n) => placeOf(l, { ...begin(), n }).chief)) say(maps.join(', '), `${name} is there too soon`); };
const orders = (n, so = []) => (so.length === n ? go(so) : ORDER.forEach((id) => !so.includes(id) && orders(n, [...so, id]))), sets = (n, from = 0, so = []) => { if (so.length === n) return go(inOrder(so)); for (let i = from; i < ORDER.length; i++) sets(n, i + 1, [...so, ORDER[i]]); };
orders(3); orders(4); sets(5); sets(6); for (const bad of [null, {}, { seed: 1, maps: ORDER.slice(0, LEAST - 1) }, { seed: 1, maps: ORDER.slice(0, MOST + 1) }, { seed: 1, maps: ['ridge', 'ridge', 'lights'] }, { seed: 1, maps: ['ridge', 'nowhere', 'lights'] }]) if (sound(bad) || compose(bad)) say('build.js', `makes something of ${JSON.stringify(bad)}`);
console.log(`  ${made} put together`);
console.log(faults ? `  ${faults} faults` : '  all well'); process.exit(faults ? 1 : 0);
