// Goes through every campaign on paper: that its legs are on maps there are, that everything he may have done is told of later, that he always has something to shoot with, and that it comes to an end. What the maps are like in it is tried out in check-maps.js.
import { readFileSync } from 'node:fs';
import { GUNS } from '../src/assets/combat.js';
import { PLACES } from '../src/maps/index.js';
import { CAMPAIGNS, after, begin, feltIn, orderOf, over, packed, placeOf } from '../src/game/campaign.js';

let faults = 0; const say = (where, what) => { faults++; console.warn(`  ${where}: ${what}`); }, gives = new Set([...readFileSync(new URL('../src/game/run.js', import.meta.url), 'utf8').matchAll(/done\.add\('(\w+)'\)/g)].map((m) => m[1]));
console.log('campaigns');
for (const [id, t] of Object.entries(CAMPAIGNS)) {
  if (t.id !== id) say(id, `calls itself ${t.id}`); for (const k of ['name', 'about', 'end', 'close']) if (!t[k]) say(t.name ?? id, `${k} is missing`); const ids = new Set();
  t.legs.forEach((leg, n) => {
    const where = `${t.name}, leg ${n + 1}`; if (!PLACES[leg.map]?.goal) return say(where, `there is no map called “${leg.map}” to play`); for (const k of ['name', 'when', 'opening', 'lead']) if (!leg[k]) say(where, `${k} is missing`);
    for (const m of leg.marks) { if (ids.has(m.id)) say(where, `there are two marks called “${m.id}”`); ids.add(m.id); for (const k of ['ask', 'got', 'yes', 'no']) if (!m[k]) say(where, `the mark “${m.id}” has no ${k}`); const to = m.felt ?? n + 1; if (to <= n || to >= t.legs.length) say(where, `the mark “${m.id}” is told of in leg ${to + 1}, which there isn't`); for (const [, d] of String(m.got).matchAll(/done\.has\('(\w+)'\)/g)) if (!gives.has(d)) say(where, `nothing in game/run.js ever gives “${d}”`); }
    if (leg.change) for (const [, m] of String(leg.change).matchAll(/has\('(\w+)'\)/g)) if (!ids.has(m)) say(where, `asks after “${m}”, which no leg before it leaves`);
  });
  // From end to end, having done everything or nothing, and with next to nothing left on him each time
  for (const luck of [true, false]) {
    let at = begin(), told = 0; const seeds = new Set(), how = { done: { has: () => luck }, time: luck ? 60 : 900, score: 1000, field: { heavy: { list: [{ broken: false, shells: luck ? 24 : 0 }] } } };
    while (!over(t, at)) {
      const leg = t.legs[at.n], place = placeOf(leg, at), pack = packed(leg, at.carry), kit = place.kit ?? ['handgun', 'rifle'], order = orderOf(t, at); told += feltIn(t, at).length; seeds.add(`${order.map} ${order.seed}`); if (JSON.stringify(orderOf(t, JSON.parse(JSON.stringify(at)))) !== JSON.stringify(order)) say(leg.name, 'is not laid out the same the second time');
      if (pack) { if (kit.length !== at.carry.kit.length || new Set(kit).size !== kit.length) say(leg.name, `he sets out with ${kit.join(', ')}`); for (const g of kit) if (!(place.rounds[g] > 0) || place.rounds[g] > GUNS[g].rounds) say(leg.name, `he sets out with ${place.rounds[g]} rounds for the ${g}`); if (!kit.includes(place.hand)) say(leg.name, `there is no ${place.hand} for him to hold`); if (leg.issue && !(place.rounds[leg.issue[0]] >= leg.issue[1])) say(leg.name, `he is not given the ${leg.issue[0]}`); if (!(place.bombs >= 1 && place.bombs <= 3)) say(leg.name, `he sets out with ${place.bombs} grenades`); }
      at = after(t, at, { ...how, carry: luck ? { kit: ['rocket', 'shotgun'], hand: 'rocket', rounds: { rocket: 0, shotgun: 24 }, bombs: 0 } : { kit: ['handgun', 'rifle', 'shotgun'], hand: 'none', rounds: { handgun: 0, rifle: 0, shotgun: 0 }, bombs: 3 } });
    }
    if (told !== ids.size) say(t.name, `leaves ${ids.size} marks, and tells of ${told}`); if (Object.values(at.marks).some((v) => v !== luck)) say(t.name, `having done ${luck ? 'everything' : 'nothing'}, he is told otherwise: ${JSON.stringify(at.marks)}`); if (seeds.size !== t.legs.length) say(t.name, 'lays two legs out alike');
  }
}
console.log(faults ? `  ${faults} faults` : '  all well'); process.exit(faults ? 1 : 0);
