// What is remembered from one visit to the next, in this browser only: the best on each map, the dares done, how far he is in each campaign (tales) the best he has done in it (told), the campaign he put together himself (own: see build.js), and the look he has chosen.
const KEY = 'pick-a-fight';
const blank = () => ({ best: {}, dares: {}, armor: 'olive', visor: 'worn', volume: 0.8, first: true, wins: 0, tales: {}, told: {}, own: null });
export function createRecords() {
  let all = blank(); try { all = { ...all, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* nothing kept, or nowhere to keep it */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* nowhere to keep it */ } };
  const done = () => Object.values(all.dares).reduce((n, d) => n + d.length, 0);
  return {
    get all() { return all; }, set(key, v) { all[key] = v; keep(); }, get dares() { return done(); }, has: (map, dare) => !!all.dares[map]?.includes(dare),
    /** How far he is in a campaign, or null. */
    taleOf: (id) => all.tales[id] ?? null, setTale(id, at) { if (at) all.tales[id] = at; else delete all.tales[id]; keep(); },
    /** A campaign of his own, in place of the last one and all that came of it. */
    make(recipe) { all.own = recipe; delete all.tales.own; delete all.told.own; keep(); },
    /** Notes a campaign seen through to its end. Says whether it beat the last time. */
    finish(id, { score, time }) { const was = all.told[id], best = !was || score > was.score; if (best) all.told[id] = { score, time }; delete all.tales[id]; keep(); return best; },
    /** Notes how a run went. In a campaign (tale) it is no best for the map, as he may have had it easier or harder. Returns { best (it beat the last best), dares (new ones), gifts (what those opened up) }. */
    note({ map, score, time, won, dares = [], tale = null }) {
      const before = done(), was = all.best[map], best = won && !tale && (!was || score > was.score); if (best) all.best[map] = { score, time };
      const fresh = won ? dares.filter((d) => !all.dares[map]?.includes(d)) : []; if (fresh.length) all.dares[map] = [...(all.dares[map] ?? []), ...fresh];
      if (won) all.wins++; keep(); return { best, dares: fresh, gifts: GIFTS.filter((g) => g.at > before && g.at <= done()) };
    },
  };
}
/** What dares open up, and after how many. */
export const GIFTS = [
  { at: 2, id: 'slate', kind: 'armor', name: 'Slate armor' }, { at: 4, id: 'scarred', kind: 'visor', name: 'Scarred visor' }, { at: 6, id: 'sand', kind: 'armor', name: 'Sand armor' },
  { at: 9, id: 'moss', kind: 'armor', name: 'Moss armor' }, { at: 12, id: 'cracked', kind: 'visor', name: 'Cracked visor' }, { at: 15, id: 'soot', kind: 'armor', name: 'Soot armor' },
];
/** The paint, as settings of the trooper (see assets/characters.js); and how knocked about the visor is (see play/helmet.js). */
export const ARMOR = { olive: { name: 'Olive', armor: '#7d765c', accent: '#b5521f' }, slate: { name: 'Slate', armor: '#5d666b', accent: '#b98a2c' }, sand: { name: 'Sand', armor: '#a08d68', accent: '#4c5a4c' }, moss: { name: 'Moss', armor: '#56603f', accent: '#b0a889' }, soot: { name: 'Soot', armor: '#3b3a38', accent: '#8e2f22' } };
export const VISOR = { worn: { name: 'Worn', wear: 1 }, scarred: { name: 'Scarred', wear: 2.1 }, cracked: { name: 'Cracked', wear: 2.6, crack: true } };
