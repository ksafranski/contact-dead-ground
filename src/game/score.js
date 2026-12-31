// Points: for what there was to do, for how it was done, and what it did to the place.
const GAIN = { down: 50, win: 1000, flag: 400, dump: 300, wave: 200, bounty: 500, gun: 400, take: 500, officer: 250, way: 250, vehicle: 300, halt: 400 };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** time(): seconds since the run began. field(): the ground. */
export function createScore({ time, field }) {
  const lines = [], count = { down: 0, head: 0, check: 0, blast: 0, tree: 0, stone: 0, fuel: 0, unaware: 0 }, blows = []; let points = 0, style = 0, cheer = null, twice = 0, most = 0, lately = 0;
  /** One small line on the visor, and what it is worth. */
  function add(text, n) { points += n; style += n; lines.push([text, n]); cheer = { text: `${text} +${n}`, at: time() }; }
  return {
    get points() { return points; }, get style() { return style; }, get cheer() { return cheer && time() - cheer.at < 2.8 ? { text: cheer.text, age: time() - cheer.at } : null; }, count, add,
    /** Something that had to be done has been. */
    goal(what, times = 1) { points += GAIN[what] * times; }, get twice() { return twice; }, get most() { return most; }, /** How many went down together just now. */ get lately() { return lately; },
    /** One of them is down. how: see squad.js. */
    fell(m, how, { airborne = false } = {}) {
      points += GAIN.down; count.down++; if (how.unaware) count.unaware++; const { by } = how, t = time(); blows.push({ t, by }); if (by in count) count[by]++;
      const lot = blows.filter((b) => t - b.t < 1.1 && b.by !== 'shot' && b.by !== 'check').length; lately = lot; if (lot > 1) { twice++; most = Math.max(most, lot); }
      if (how.tag === 'bounty') { add('Bounty', GAIN.bounty); return; } if (how.tag === 'officer') add('Officer', GAIN.officer);
      if (lot > 1) return add(lot === 2 ? 'Two at once' : `${lot} at once`, 150 * lot);
      if (by === 'tree') return add('Timber', 300); if (by === 'stone') return add('Buried', 250); if (by === 'fuel') return add('Fuel to the fire', 150);
      if (by === 'check') return add(how.unaware ? 'Never saw you' : 'Gun butt', how.unaware ? 200 : 100); if (by === 'blast') return add(how.unaware ? 'Never knew' : 'Blown away', how.unaware ? 150 : 75); if (by === 'ram') return add('Run down', 100);
      if (how.part === 'head') { count.head++; if (how.far > 40) return add(`Clean shot, ${Math.round(how.far)} m`, 200); return add('Clean shot', 100); }
      if (airborne) return add('On the fly', 125); if (how.far > 45) return add(`Long shot, ${Math.round(how.far)} m`, 125); if (how.unaware) add('From nowhere', 50);
    },
    /** What was done to the place, in words, and in points. */
    damage(landmark = null) {
      const { trees, stones, boulders, drums } = field().wreckage, cars = (field().vehicles?.list ?? []).filter((v) => v.wreck).length, out = [cars && plural(cars, 'vehicle'), trees && plural(trees, 'tree'), stones && plural(stones, 'stone'), boulders && plural(boulders, 'boulder'), drums && plural(drums, 'fuel drum'), landmark && `1 ${landmark}`].filter(Boolean);
      return { text: out.length ? out.join(', ') : 'Not a stone out of place', worth: trees * 15 + stones * 2 + boulders * 15 + drums * 10 + (landmark ? 250 : 0) };
    },
    /** The style points, by name: [[name, how many times, points]], most first. */
    sum() { const by = new Map(); for (const [text, n] of lines) { const k = text.replace(/, \d+ m$/, ''), [c, p] = by.get(k) ?? [0, 0]; by.set(k, [c + 1, p + n]); } return [...by].map(([k, [c, p]]) => [k, c, p]).sort((a, b) => b[2] - a[2]); },
    timed(t, par) { const n = Math.max(0, Math.round((1 - t / par) * 50) * 20); points += n; return n; }, more(n) { points += n; }, GAIN,
  };
}
