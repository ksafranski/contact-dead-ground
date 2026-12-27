// Free Fire: an empty village full of raiders and fuel, and everything he can carry. No need to be careful with any of it.
import { smooth, fbm2 } from '../kit/noise.js';
import { makePlace } from './place.js';
import { house } from './homes.js';
import { beam, leanTo, logPile } from './woodwork.js';

const SITE = { x: 0, z: 0, yaw: 0, level: 25, fade: 40, worn: [15, 25] };
const BURN = [[-84, -44, 0.7], [-58, -39, 0.8], [-34, -35, 0.95], [-12, -33.5, 1], [10, -34.5, 1.05], [32, -37, 1.1], [54, -41, 1.2], [82, -47, 1.3]];
const pair = (x, z, t = 0) => [[x, z, t], [x + 0.62, z + 0.12, t + 2]], three = (x, z, t = 0) => [...pair(x, z, t), [x + 0.28, z + 0.62, t + 4]];
export const freefire = makePlace({
  id: 'freefire', name: 'Free Fire', sort: 'Rampage', goal: 'rampage', mast: null,
  about: 'A rocket launcher, no end of ammunition, and a village to knock down.', brief: 'Thirty-six raiders, and nothing here worth saving. You have a rocket launcher and all the ammunition you could want. Put holes in everything.',
  dares: [['Bring down the kirk tower', 'tower'], ['Five at once', 'five'], ['Be done within four minutes', 'brisk']], brisk: 240, landmark: { name: 'kirk tower', x: 12.2, z: 9.4, r: 2.9, above: 1.7 }, twists: [null, null, 'keg', 'sharp'],
  kit: ['shotgun', 'rifle', 'rocket'], hand: 'rocket', endless: true, loot: [], horde: { total: 36, most: 8, bodies: { ak: 4, makarov: 3, rpk: 1, shotgun: 7, launcher: 2, svd: 2 } },
  mid: [0, 0], cells: 100, plan: 48,
  land: { shift: [81.3, 5.4, 37, 2, 70, 22], rolling: 36, bumps: 5, rim: 28, open: [16, 66], track: false, patch: { of: 'cobbles', much: 0.6, within: [17, 25] }, shape(h, x, z) { const d = Math.hypot(x, z), low = (fbm2(x * 0.05, z * 0.05, 3) - 0.5) * 1.6 + (fbm2(x * 0.5, z * 0.5, 2) - 0.5) * 0.16; return h + (low - h) * (1 - smooth(26, 50, d)); } },
  site: SITE, hours: [14.9, 15.9], hour: 15.4, par: 300, air: { mist: 1.2, low: -1, thin: 0.06 },
  room: { barrels: 40, boxes: { grenade: 2, sniper: 1 } }, keen: { sight: 50, ear: 2.4, call: 30 },
  starts: [{ at: [-41, 3], from: 'the west', rifle: [-35.6, 4] }, { at: [37, -1.6], from: 'the east', rifle: [31.6, -0.4] }, { at: [2, 41], from: 'the south', rifle: [3, 35.4] }],
  paths: [[[-70, 6], [-41, 3], [-20, 0.6], [0, 0], [20, -0.6], [42, -2], [70, -8]], [[2, 66], [2, 41], [-2.6, 22], [-3.4, 4]], [[4, -3], [4.4, -18], [3, -34], [6, -62]]],
  stream: BURN, deep: 0.38, ford: [{ x: 3, z: -34, deep: 0.36 }],
  woods: { most: 420, thick: 0.06, clear: 27, start: 6, path: 3.2, low: 10, tries: 8000, log: null },
  bushes: { gorse: 30 },
  boulders: [[-29, 8, 1.3, 0.6, 0], [28, -11, 1.4, 1.1, 3], [-24, -19, 1.2, 2.2, 5], [24, 20, 1.3, 0.4, 2], [8, 27, 1.1, 3.1, 4], [-13, 25, 1.2, 0.9, 0], [14, -26, 1.2, 2.8, 4], [-30, -4, 1.0, 4.2, 2]],
  walls: [
    ...house({ x: -15.6, z: -8, wide: 6.8, deep: 4.8, turn: 0.08, doors: { s: 2.8 }, slits: { s: 5.4, n: 3 }, worn: { n: 0.5, e: 0.2, s: 0.25, w: 0.4 }, seed: 2 }), ...house({ x: -4.6, z: -8.6, wide: 6.4, deep: 4.8, turn: -0.05, doors: { s: 2.4 }, slits: { s: 0.9 }, worn: { n: 0.3, e: 0.45, s: 0.2, w: 0.2 }, seed: 6 }), ...house({ x: 11.6, z: -9.4, wide: 8.2, deep: 5.6, high: 3, turn: 0.06, doors: { s: 3.4, w: 2 }, slits: { s: 6.6, n: 2.4 }, worn: { n: 0.25, e: 0.3, s: 0.3, w: 0.5 }, seed: 11 }),
    ...house({ x: -13, z: 8.8, wide: 6.4, deep: 4.8, turn: -0.1, doors: { n: 2.6 }, slits: { n: 5, s: 3 }, worn: { n: 0.2, e: 0.3, s: 0.6, w: 0.25 }, seed: 14 }), ...house({ x: 1.8, z: 9.2, wide: 5.6, deep: 4.8, turn: 0.04, doors: { n: 2 }, slits: { w: 2.2 }, worn: { n: 0.35, e: 0.25, s: 0.3, w: 0.4 }, seed: 17 }),
    // The kirk: its tower at the west end
    ...house({ x: 12.2, z: 9.4, wide: 3.6, deep: 3.8, high: 5.6, gable: null, doors: { n: 1.2 }, slits: { w: 1.8, s: 1.8 }, worn: { n: 0.12, e: 0.2, s: 0.08, w: 0.15 }, seed: 21 }), { a: [14.4, 6.9], b: [21.6, 6.9], tops: [2.9, 2.8, 2.2, 1.4, 2, 2.9, 3], slits: [2, 5] }, { a: [21.6, 6.9], b: [21.6, 12], tops: [3, 3.8, 4.6, 3.6, 2.6] }, { a: [21.6, 12], b: [14.4, 12], tops: [2.6, 1.8, 0.8, 1.6, 2.4, 2.8], doors: [[1.7, 3.3]] },
    { a: [-24, 3.8], b: [-19, 4.4], tops: [1, 1.2, 0.7, 1.1] }, { a: [-22.6, -4], b: [-22, -10], tops: [1.1, 0.8, 1.2, 0.9, 1] }, { a: [22.4, -4], b: [22.8, -12], tops: [1.1, 1.2, 0.6, 1, 1.15] }, { a: [-7, 16.4], b: [5.4, 16.8], tops: [1, 1.2, 0.7, 0, 0, 1.1, 0.9, 1.2] },
  ],
  columns: [], litter: [[-9.8, -6, 14, 1.8], [3.6, -5.8, 14, 1.8], [-8, 7, 14, 1.8], [7, 7, 14, 1.8], [17, -5.6, 12, 1.4], [18, 13, 12, 1.4]], clearings: [[-10.4, 3.8, 0.6], [6.6, -3.6, 0.6], [0, 0, 1.2]],
  wood(put, tools) {
    const { ground: g, jit } = tools; leanTo(put, { x: 4.4, z: -12.6, yaw: Math.PI, wide: 3, deep: 2.1, gaps: [4], ...tools }); leanTo(put, { x: -19.6, z: 9.6, yaw: 1.3, wide: 3, deep: 2.1, gaps: [3, 9], ...tools }); logPile(put, { x: 7.4, z: 13.4, yaw: 0.3, n: 4, rows: 3, ...tools }); logPile(put, { x: -10, z: -13.4, yaw: 1.2, n: 4, rows: 3, ...tools });
    beam(put, [-17.8, g(-17, -9) + 0.1, -9.4], [-13.6, g(-13, -7) + 0.18, -6.8], 0.085, 0.1, { rough: 0.2 }); beam(put, [9.4, g(9, -10) + 0.1, -10.8], [14, g(14, -8) + 0.2, -8.2], 0.085, 0.1, { rough: 0.2 });
    // A cart's worth of planks in the street
    for (let i = 0; i < 6; i++) put({ at: [-3 + jit(0.5), g(-3, 3) + 0.04 + i * 0.045, 3.4 + jit(0.3)], half: [1.3, 0.02, 0.1], yaw: 0.3 + jit(0.3), rough: 0.04 });
  },
  spots: [{ beat: [[-9.6, -2], [-3.6, 2.4]], hold: 13 }, { beat: [[7, -3], [14, 1.6]], hold: 13 }, { beat: [[-15.8, -7.6]], hold: 14 }, { beat: [[11, -8.8], [12.6, -9.6]], hold: 14 }, { beat: [[1.6, 8.8]], hold: 12 }, { beat: [[-13, 8.6]], hold: 12 }, { beat: [[17.4, 9.4], [16, 14.4]], hold: 14 }, { beat: [[4, -15], [-2, -13.4]], hold: 13 }, { beat: [[-5.6, 13.6], [6.8, 14]], hold: 13 }, { beat: [[19.4, -2.4], [23.6, 2]], hold: 15 }, { beat: [[-20, 0], [-24.6, -3]], hold: 15 }],
  count: [8, 8], perch: { beat: [[17, 10.4], [19, 9.6]], hold: 60 },
  lots: [three(-10, 4, 0.4), three(6.6, -3.8, 1.2), pair(-1.2, -5.2, 2), three(8.4, 3.6, 0.7), pair(-20.6, -5, 2.4), pair(17.4, -4.6, 1), three(18.6, 4.6, 1.8), pair(-8.6, 11.8, 0.2), pair(5.6, 11.2, 2.8), three(-17.4, 3.4, 0.9), pair(10.4, -13.4, 1.6), pair(-4, -12.4, 0.5), pair(-14.8, -11.6, 2.2), pair(21, -7.6, 1.3)], drumLots: [10, 12],
  shelves: [[-10.4, 3, 3], [6.6, -2.6, 0.2]], supplies: ['grenade', 'grenade'], hides: [[0, 0, 0]],
  entries: [[[-74, 6], [-44, 3], [-22, 0.6], [-9, 0.4]], [[74, -9], [44, -2], [24, -0.8], [9, -0.4]], [[2, 68], [2, 42], [-2.6, 22], [-3.2, 6]], [[6, -64], [3, -34], [4.4, -18], [4, -4]], [[-52, -30], [-30, -16], [-11, -4]], [[50, 34], [28, 20], [9, 4]]],
  /** What others have left behind, in the world: see maps/finds.js. */
  finds: [['camp', -60, -2, 1.6], ['wreck', 60, -16, -0.7], ['drop', -4, -44, 0.3]],
});
