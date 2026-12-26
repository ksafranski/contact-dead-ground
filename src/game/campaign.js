// Campaigns: several maps played as one story. Those written by us are here; those he puts together himself are made in build.js, and come out the same. What he carries goes with him from leg to leg, and what he did in one is felt in the next. Nothing here is drawn: the screens are in screens.js, and what a run is made of in plan.js.
import { GUNS } from '../assets/combat.js';
import { PLACES } from '../maps/index.js';
import { roll } from './plan.js';

const LEAST = { bombs: 1 }, POCKETS = 3; // he never sets out with less than this, nor with fewer rounds for a gun than lie by one that is found (`found` in GUNS)

/**
 * A leg: map: which one it is played on. name, when, lead: what it is called there, the time of day, and the story up to it. opening: the first thing on the display. hour: the time of day, where the map's own won't do.
 * marks: what can be done there that is felt later: { id, ask (what he is told to try), got(how) (whether he did; see `after`), yes, no (what the briefing says of it later), felt (in which leg, from 0, if that isn't the next) }.
 * change(place, has): what is different about the map in this campaign, as parts of it to put in place of its own. has(id): whether an earlier leg left that mark.
 * issue: a gun he is given for it, with so many rounds, in place of one of his. full: the mark that has him set out with all he can carry.
 */
export const CAMPAIGNS = {
  dead: {
    id: 'dead', name: 'Dead Ground', about: 'Colonel Sorokin holds a valley, and his guns look down on the only road in. You go in alone at dusk. By the next evening you are looking at his keep.',
    end: 'Sorokin is dead', close: 'His guns are silent, his fuel is burnt, and the road is open again. Nobody in the valley ever learned your name.',
    legs: [
      {
        map: 'lights', name: 'The Wood Line', when: 'Dusk', opening: 'They don’t know you are here. Keep it that way',
        lead: 'Everything Sorokin has runs on the fuel in this logging camp. Blow up all three dumps, then get out by the far side. Come up behind a man who has not seen you and one hit will do.',
        marks: [{ id: 'quiet', ask: 'Blow the first dump before they see you', got: ({ done }) => done.has('ghost'), yes: 'They blame each other for the fire. Nobody on the road is looking for you, and nobody follows.', no: 'They know somebody is in the valley. The posts on the road are watching for you.' }],
      },
      {
        map: 'hardroad', name: 'The Line', when: 'The next morning', hour: 8.4, opening: 'The only way to the keep is through',
        lead: 'You lay up until it was light. Five posts hold the road to the pass, some with a mortar that has the road in its sights. Take them one after another. The jeep is yours if you want it.',
        marks: [
          { id: 'maps', felt: 3, ask: 'Shoot the officer on the moor before he gets his maps away', got: ({ done }) => done.has('papers'), yes: 'The maps you took have Sorokin’s own hand on them. You will know him when you see him.', no: 'You don’t know which of the officers is Sorokin.' },
          { id: 'early', ask: 'Reach the pass within eight minutes', got: ({ time }) => time < 480, yes: 'You got here ahead of the news. There are fewer men on the hill.', no: 'Word got here before you. The hill is fully manned.' },
        ],
        change: (place, has) => ({
          papers: { stop: 3, beat: [[-58.4, 3.4], [-56.6, 5.6]], flee: [[-52, -57], [-36, -65], [-24, -70], [2, -90], [10, -106]] },
          ...(has('quiet') ? { behind: { ...place.behind, most: 0 }, keen: { ...place.keen, sight: 38, call: 16 } } : { behind: { after: 32, most: 3 }, keen: { ...place.keen, sight: 50, call: 26 } }),
        }),
      },
      {
        map: 'biggun', name: 'The Shoulder', when: 'That afternoon', hour: 15.7, opening: 'Keep moving. It fires where you were',
        lead: 'One howitzer on the shoulder of the hill covers the way to the keep. Take it, turn it on the three fuel dumps down in the valley, and beat off everybody who comes to get it back.',
        marks: [{ id: 'shelled', ask: 'Leave twelve of its shells for the keep', got: ({ field }) => { const h = field.heavy.list[0]; return !h.broken && h.shells >= 12; }, yes: 'You put the last of the shells into the keep. One of the escorts never got there, and nobody is left to walk the walls.', no: 'There were no shells left for the keep. It stands as it was.' }],
        change: (place, has) => (has('early') ? { count: [4, 6], more: [3, 4] } : {}),
      },
      {
        map: 'longshot', name: 'The Keep', when: 'Evening', hour: 16.6, opening: 'Sorokin is down there. He must not get away', issue: ['sniper', 16],
        lead: 'Sorokin has called his officers to the keep to hear what went wrong. They wear tan, their men grey. You are on the crag across the glen with a sniper rifle. Shoot the officers. Two of them may get away, but not Sorokin.',
        marks: [], change: (place, has) => { const { officers } = place; return { officers: { ...officers, boss: 'Sorokin', known: has('maps'), late: has('shelled') ? officers.late.slice(0, 1) : officers.late }, ...(has('shelled') ? { count: [0, 0] } : {}) }; },
      },
    ],
  },
};

/** One just begun. n: which leg is next, from 0. marks: what the legs so far have left, { id: whether he did it }. carry: what he has on him, or null for what the first map gives him. score, time (s), falls: so far. */
export const begin = () => ({ seed: roll(), n: 0, marks: {}, carry: null, score: 0, time: 0, falls: 0 });
export const legOf = (tale, at) => tale.legs[at.n];
/** The order for its next leg, for main.js. The same campaign lays a leg out the same way however often he goes down in it. */
export const orderOf = (tale, at) => ({ map: legOf(tale, at).map, seed: 1 + ((at.seed * 31 + at.n * 1777) % 9998), twist: 'none', tale: tale.id });

/** What he sets out with: { kit, hand, rounds: { gun: how many }, bombs }, or null for what the map gives. */
export function packed(leg, { carry, marks }) {
  if (!carry) return null; let { kit, hand } = carry; const rounds = {}, { issue } = leg, all = !!(leg.full && marks[leg.full]);
  for (const id of kit) rounds[id] = all ? GUNS[id].rounds : Math.min(GUNS[id].rounds, Math.max(carry.rounds[id] ?? 0, GUNS[id].found));
  // What he is given takes the place of the last of his guns that isn't in his hand
  if (issue) { const [id, n] = issue; if (!kit.includes(id)) { const out = kit.findLast((g) => g !== hand) ?? kit[0]; kit = [...kit.filter((g) => g !== out), id]; delete rounds[out]; } rounds[id] = Math.max(rounds[id] ?? 0, n); hand = id; }
  return { kit: [...kit], hand: kit.includes(hand) ? hand : kit[1] ?? kit[0], /* he may have ended the last leg at a big gun */ rounds, bombs: all ? POCKETS : Math.max(LEAST.bombs, carry.bombs) };
}
/** The map as it is in this leg: its own, but for what the story and the marks change. */
export function placeOf(leg, at) {
  const place = PLACES[leg.map], pack = packed(leg, at);
  return { ...place, ...leg.change?.(place, (id) => !!at.marks[id]), ...(leg.hour ? { hours: [leg.hour, leg.hour] } : null), opening: leg.opening, ...(pack ? { kit: pack.kit, hand: pack.hand, rounds: pack.rounds, bombs: pack.bombs } : null) };
}
/** Where it stands once a leg is won. how: { done (see run.js), time, score, field, carry }. */
export const after = (tale, at, how) => ({ ...at, n: at.n + 1, marks: { ...at.marks, ...Object.fromEntries(legOf(tale, at).marks.map((m) => [m.id, !!m.got(how)])) }, carry: how.carry, score: at.score + how.score, time: at.time + how.time });
/** What earlier legs left that is felt in this one, in words: [[whether he did it, what came of it], …]. A mark says in which leg, if it isn't the next (`felt`, from 0). */
export const feltIn = (tale, at) => tale.legs.slice(0, at.n).flatMap((leg, i) => leg.marks.filter((m) => (m.felt ?? i + 1) === at.n).map((m) => [!!at.marks[m.id], at.marks[m.id] ? m.yes : m.no]));
export const over = (tale, at) => at.n >= tale.legs.length;
