// Campaigns he puts together himself: any three to six of the maps, in any order, made into one story by fixed rules. No map knows of any other. Each leaves one mark, of one of three sorts (SORTS), and each has its own way of feeling a mark of any sort, so every order works.
// The same recipe always makes the same campaign, and the recipe is all that is kept (records.js). What comes out is a campaign like those in campaign.js.
import { rng } from '../kit/noise.js';
import { PLACES } from '../maps/index.js';
import { KEEN, roll } from './plan.js';

export const LEAST = 3, MOST = 6;
/** What a mark may be: they are not on the look-out, there are fewer of them, or he sets out with all he can carry. */
export const SORTS = ['unaware', 'fewer', 'stores'];

const alert = (sight, call) => ({ keen }) => { const k = { ...KEEN, ...keen }; return { keen: { ...k, sight: Math.round(k.sight * sight), call: Math.round(k.call * call) } }; }, DULL = alert(0.84, 0.72), SHARP = alert(1.08, 1.15);
const men = (count, more) => () => ({ count, more }), waves = (change) => (place) => ({ waves: (o) => place.waves(o).map((w) => ({ ...w, men: change(w.men) })) });
/**
 * What each map is in a campaign of somebody's own.
 * name: what the place is called there. lead, opening: the briefing, and the first thing on the display. issue: a gun he is given for it if he comes from another map: [which, how many rounds].
 * leaves: what he may do there that is felt in the next leg: { sort, ask, got(how) (see `after` in campaign.js), yes, no: what came of it, in words that go before what the next map makes of it }.
 * feels: what the next map makes of it: { sort: { yes, no, change(place) (what is different if he did it), else(place) (and if he didn't) } }. How `stores` is felt is the same everywhere.
 */
export const ROLES = {
  lights: {
    name: 'The Logging Camp', opening: 'They don’t know you are here. Keep it that way', lead: 'Their fuel is hidden in three places round a logging camp. Blow up all three, then get out by the far side. Come up behind a man who has not seen you and one hit will do.',
    leaves: { sort: 'unaware', ask: 'Blow the first dump before they see you', got: ({ done }) => done.has('ghost'), yes: 'They blame each other for the fire at the camp.', no: 'Somebody at the camp saw you, and lived to tell of it.' },
    feels: { unaware: { yes: 'The men here have heard nothing.', no: 'The men here have their eyes open.', change: DULL, else: SHARP }, fewer: { yes: 'There are fewer men in the camp.', no: 'The camp is fully manned.', change: men([6, 9], [2, 3]) } },
  },
  crossing: {
    name: 'The Mill', opening: 'They will come over the river', lead: 'They need the crossing at the mill, and they will come for it five times. Keep them on their side. There is a heavy machine gun on either side of the ruins, and a rocket launcher close to where you start.',
    leaves: { sort: 'stores', ask: 'Leave the bridge standing', got: ({ done }) => done.has('standing'), yes: 'The bridge at the mill still stands, and your people brought ammunition over it.', no: 'The bridge at the mill is gone, and nothing gets over the river to you.' },
    feels: { unaware: { yes: 'They think the mill is empty, and have left their grenade launchers behind.', no: 'They know who is at the mill, and come ready for it.', change: waves((l) => l.map((m) => (m.weapon === 'launcher' ? { ...m, weapon: 'shotgun' } : m))) }, fewer: { yes: 'There are fewer of them in each wave.', no: 'They come in full strength.', change: waves((l) => (l.length > 3 ? l.slice(0, -1) : l)) } },
  },
  convoy: {
    name: 'The Forest Road', opening: 'They will be here soon. Pick your place', issue: ['launcher', 8], lead: 'A convoy is coming down the forest road with all they have left to fight with. It won’t stop because you shoot at it. Shoot a driver, or put a grenade into a truck, and the rest stop and fight. Let none of them past.',
    leaves: { sort: 'fewer', ask: 'Finish the convoy within four minutes', got: ({ time }) => time < 240, yes: 'The men in the convoy were wanted elsewhere, and nobody has missed them yet.', no: 'The convoy held you up for so long that others were sent instead.' },
    feels: { unaware: { yes: 'The drivers are not watching the trees.', no: 'The drivers have been told to watch the trees.', change: DULL, else: SHARP }, fewer: { yes: 'There are fewer men on the trucks.', no: 'The trucks are full of men.', change: (place) => ({ convoy: { ...place.convoy, riders: [3, 5] } }) } },
  },
  ridge: {
    name: 'The Ruins', opening: 'Up to the ruins, and mind the open ground', lead: 'Raiders hold the ruins on the ridge, and see everything that moves below. Drive them out, raise your flag in the courtyard, and beat off those who come to take it back.',
    leaves: { sort: 'stores', ask: 'Leave the tower standing', got: ({ done }) => done.has('standing'), yes: 'Your people saw the flag by the tower on the ridge, and came up with ammunition.', no: 'With the tower on the ridge down, nobody knew where to find you.' },
    feels: { unaware: { yes: 'The men in the ruins are half asleep.', no: 'The men in the ruins are watching the slope.', change: DULL, else: SHARP }, fewer: { yes: 'There are fewer men in the ruins.', no: 'The ruins are fully manned.', change: men([5, 7], [2, 3]) } },
  },
  hardroad: {
    name: 'The Old Road', opening: 'One post at a time', lead: 'Five posts hold the old road to the pass, some with a mortar that has the road in its sights. Take them one after another, and help yourself to what they leave. The jeep is yours if you want it.',
    leaves: { sort: 'fewer', ask: 'Reach the pass within eight minutes', got: ({ time }) => time < 480, yes: 'You came over the pass ahead of the news.', no: 'The news came over the pass before you did.' },
    feels: { unaware: { yes: 'The posts are not looking for anybody.', no: 'Every post has been told to look for you.', change: DULL, else: SHARP }, fewer: { yes: 'The posts are short of men, and there is nobody to send after you.', no: 'The posts are fully manned.', change: (place) => ({ behind: { ...place.behind, most: 0 }, stops: place.stops.map((s) => ({ ...s, men: s.men.map((n) => n - 1) })) }) } },
  },
  battery: {
    name: 'The Batteries', opening: 'Fire, then move', lead: 'Four howitzers are dug in over the river, and four old mortars stand on your side. Smoke gives you away: fire one, then get to the next while they answer. Silence all four howitzers.',
    leaves: { sort: 'fewer', ask: 'Use eight mortar shells or fewer', got: ({ done }) => done.has('thrift'), yes: 'The shells you saved at the river came down on the next of them.', no: 'There were no shells to spare at the river.' },
    feels: { unaware: { yes: 'The gunners are not expecting anybody.', no: 'The gunners have a lookout posted.', change: DULL, else: SHARP }, fewer: { yes: 'There are fewer men to guard the guns.', no: 'The guns are well guarded.', change: men([2, 3], [2, 3]) } },
  },
  freefire: {
    name: 'The Village', opening: 'Nothing here worth saving', issue: ['rocket', 8], lead: 'They have pulled back into a village that nobody lives in any more. You have a rocket launcher and no end of ammunition. Leave nobody standing.',
    leaves: { sort: 'unaware', ask: 'Be done within five minutes', got: ({ time }) => time < 300, yes: 'The village fell too fast for anybody to send word.', no: 'You could hear the village fall for miles.' },
    feels: { unaware: { yes: 'They are scattered about the village, and slow to come together.', no: 'They are waiting for you, all together.', change: (place) => ({ ...DULL(place), horde: { ...place.horde, most: 6 }, count: [6, 6] }) }, fewer: { yes: 'There are fewer of them than there were.', no: 'Every man they could find is here.', change: (place) => ({ horde: { ...place.horde, total: 28 } }) } },
  },
  biggun: {
    name: 'The Hill', opening: 'Keep moving. It fires where you were', lead: 'One howitzer on the hill covers the whole slope. Take it, turn it on the three fuel dumps down in the valley, and beat off everybody who comes to get it back.',
    leaves: { sort: 'fewer', ask: 'Leave twelve of the howitzer’s shells', got: ({ field }) => { const h = field.heavy.list[0]; return !h.broken && h.shells >= 12; }, yes: 'You sent the last of the howitzer’s shells on ahead of you.', no: 'There were no shells left on the hill to send ahead of you.' },
    feels: { unaware: { yes: 'The men on the hill are taking it easy.', no: 'The men on the hill know you are coming.', change: DULL, else: SHARP }, fewer: { yes: 'There are fewer men on the hill.', no: 'The hill is fully manned.', change: men([4, 6], [3, 4]) } },
  },
  longshot: {
    name: 'The Keep', opening: 'Let them get comfortable first', issue: ['sniper', 16], lead: 'Their officers are meeting at the keep. They wear tan, their men grey. You are on the crag across the glen with a sniper rifle. Shoot the officers, and let no more than two get away.',
    leaves: { sort: 'unaware', ask: 'Let none of the officers get away', got: ({ done }) => done.has('all'), yes: 'No officer came back from the keep to give the alarm.', no: 'An officer got away from the keep, and gave the alarm.' },
    feels: { unaware: { yes: 'The guards look bored.', no: 'The guards are searching the crag.', change: DULL, else: SHARP }, fewer: { yes: 'One of the officers never got there, and nobody walks the walls.', no: 'The officers have all their guards with them.', change: ({ officers }) => ({ count: [0, 0], officers: { ...officers, late: officers.late.slice(0, 1) } }) } },
  },
};
const STORES = { yes: 'You set out with all you can carry.', no: 'You have what you have on you.' };

/** The maps that can be part of one, in the order that makes most sense: in by dusk, and then on through the next day. */
export const ORDER = Object.keys(ROLES).filter((id) => PLACES[id]?.goal).sort((a, b) => (b === 'lights') - (a === 'lights') || PLACES[a].hour - PLACES[b].hour || (a === 'longshot') - (b === 'longshot'));
export const inOrder = (maps) => [...maps].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
/** About how long one takes, in minutes. */
export const minutes = (maps) => maps.reduce((n, id) => n + Math.round(PLACES[id].par / 60), 0);
/** Four or five of them, picked by chance. */
export function anyMaps() { const left = [...ORDER], out = []; for (let n = 4 + Math.floor(Math.random() * 2); n; n--) out.push(...left.splice(Math.floor(Math.random() * left.length), 1)); return inOrder(out); }
/** What is kept of one: { seed, maps }. */
export const recipeOf = (maps) => ({ seed: roll(), maps: [...maps] });
/** Whether something can still be made of a recipe that was kept: the maps may have changed since. */
export const sound = (r) => Array.isArray(r?.maps) && r.maps.length >= LEAST && r.maps.length <= MOST && new Set(r.maps).size === r.maps.length && r.maps.every((id) => ORDER.includes(id)) && Number.isFinite(r.seed);

const RANKS = ['Captain', 'Major', 'Colonel'], NAMES = ['Varga', 'Kessler', 'Dragan', 'Brandt', 'Maric', 'Orlov', 'Hollan', 'Petrak', 'Rusk', 'Wenzel', 'Tarn', 'Ilves'];
const TITLES = ['Broken Slate', 'Cold Smoke', 'The Long Way Up', 'North Wind', 'Ash and Iron', 'Low Cloud', 'The Far Bank', 'Black Heather', 'No Lights Showing', 'Hard Frost', 'Empty Country', 'The Last Mile', 'Wet Powder', 'Grey Water'];
const ABOUT = [(who) => `${who} has taken this country a piece at a time. Take it back the same way, and finish with the one who gave the orders.`, (who) => `Everybody here answers to ${who}. You start at the edge of it all, alone, and work your way in.`, (who) => `${who} has more men than you have rounds. So take one place after another, and leave the last one for last.`];
const COUNT = ['', '', '', 'Three', 'Four', 'Five', 'Six'];

const part = (h) => (h < 7.6 ? 'dawn' : h < 11.9 ? 'morning' : h < 14 ? 'midday' : h < 17 ? 'afternoon' : 'dusk'), LIGHT = 0.4; // LIGHT: hours at the least between one leg and the next on the same day
/** When each leg is: the sun only ever goes forward, and where it would have to go back, it is the next day. [{ hour, when, link (how he got from the last one to this) }]. */
function clock(maps) {
  let was = null; return maps.map((id) => {
    const { hours: [first, last], hour: own } = PLACES[id], next = was === null || last < was + LIGHT, hour = next ? own : Math.max(own, was + LIGHT), p = part(hour), same = !next && part(was) === p; let when, link = '';
    if (was === null) when = p[0].toUpperCase() + p.slice(1); else if (next) { when = p === 'dawn' ? 'Dawn, the next day' : p === 'midday' ? 'Midday, the next day' : `The next ${p === 'dusk' ? 'evening' : p}`; link = was < 14 && hour > 14 ? 'You lay low for a night and a day.' : p === 'dawn' || p === 'morning' ? 'You lay up until it was light.' : 'You lay low until the next day.'; } else { when = same ? `Later that ${p === 'dusk' ? 'evening' : p}` : p === 'midday' ? 'Midday' : `That ${p === 'dusk' ? 'evening' : p}`; link = same ? 'There is no time to rest.' : ''; }
    was = hour; return { hour, when, link };
  });
}
/** The hours of a list of maps, in words, for the screen where they are picked. */
export const whens = (maps) => clock(maps).map((c) => c.when);

/** The campaign that a recipe makes, or null if nothing can be made of it. */
export function compose(recipe) {
  if (!sound(recipe)) return null; const { seed, maps } = recipe, r = rng(seed * 6151 + 29), one = (l) => l[Math.floor(r() * l.length)], name = one(TITLES), surname = one(NAMES), who = `${one(RANKS)} ${surname}`, about = one(ABOUT)(who), times = clock(maps);
  const legs = maps.map((id, n) => {
    const role = ROLES[id], last = n === maps.length - 1, prev = n ? maps[n - 1] : null, sort = prev && ROLES[prev].leaves.sort, felt = sort && sort !== 'stores' ? role.feels[sort] : null, { hour, when, link } = times[n];
    // What this leg leaves, in words that already know which map comes next
    const marks = last ? [] : (() => { const { sort: to, ask, got, yes, no } = role.leaves, then = to === 'stores' ? STORES : ROLES[maps[n + 1]].feels[to]; return [{ id, ask, got, yes: `${yes} ${then.yes}`, no: `${no} ${then.no}` }]; })();
    const boss = (place) => (!last ? {} : place.goal === 'marks' ? { officers: { ...place.officers, boss: surname, known: true } } : { chief: surname });
    return {
      map: id, name: role.name, when, hour, issue: role.issue, full: sort === 'stores' ? prev : null, marks, opening: last ? `${who} is here. Don’t leave without him` : role.opening,
      lead: [link, role.lead, last ? (id === 'longshot' ? `${who} is one of them, and he must not get away.` : `${who} is here too. It isn’t over while he lives.`) : ''].filter(Boolean).join(' '),
      change(place, has) { const own = felt ? (has(prev) ? felt.change(place) : felt.else?.(place)) : null, now = { ...place, ...own }; return { ...own, ...boss(now) }; },
    };
  });
  return { id: 'own', own: true, recipe, name, about: `${about} ${COUNT[maps.length]} maps, about ${minutes(maps)} minutes.`, end: `${surname} is dead`, close: `${who} gave no more orders after that. Those who were left went home, or nowhere at all.`, legs };
}
