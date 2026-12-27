// Long Shot: across a glen from a small keep, with a rifle and not many rounds. Skill and patience.
import { smooth, fbm2 } from '../kit/noise.js';
import { makePlace } from './place.js';
import { house } from './homes.js';
import { beam, leanTo, logPile } from './woodwork.js';

const SITE = { x: 0, z: -14, yaw: 0, level: 12, fade: 21, worn: [8, 14] };
const BURN = [[74, 9, 0.7], [52, 13, 0.8], [34, 17, 0.9], [16, 18.5, 1], [-2, 17, 1.05], [-20, 19.5, 1.1], [-38, 24, 1.15], [-58, 26, 1.2], [-78, 31, 1.25]];
/** Two fuel drums. */
const pair = (x, z, t = 0) => [[x, z, t], [x + 0.62, z + 0.1, t + 2]];
export const longshot = makePlace({
  id: 'longshot', name: 'Long Shot', sort: 'Skill', goal: 'marks', mast: null,
  about: 'Six officers, sixteen rounds, and a glen in between.', brief: 'Officers are meeting at the keep, each with his own guards. Four are there and two more are on their way. They wear tan uniforms and peaked caps; their men are in grey. You are on the crag with a sniper rifle and sixteen rounds. Once the alarm goes up they hide, put their heads out now and then, and in the end run for it. No more than two may get away.',
  dares: [['Let none of the six get away', 'all'], ['Do it in nine rounds', 'sparing'], ['Three shots to the head', 'heads']], sparing: 9, landmark: { name: 'keep', x: -3.4, z: -3, r: 4, above: 1.6 },
  kit: ['handgun', 'sniper'], hand: 'sniper', rounds: { sniper: 16 }, twists: [null, null, 'sharp'], loot: [],
  mid: [0, 10], cells: 78, plan: 30,
  land: { shift: [18.4, 52.7, 9, 27, 63, 4], rolling: 40, bumps: 5, rim: 32, open: [10, 64], track: false, rock: 'sandstone', bank: { of: 'mud', much: 0.6 },
    /** The crag he lies on to the south, the floor of the glen, and the keep's low rise. */
    shape(h, x, z) { const crag = 9.5 * smooth(35, 54, z + 3 * Math.sin(x * 0.07) - Math.abs(x) * 0.05), floor = crag + 1.4 * smooth(6, -8, z) + (fbm2(x * 0.09, z * 0.09, 3) - 0.5) * 1.5 + (fbm2(x * 0.5, z * 0.5, 2) - 0.5) * 0.2, k = (1 - smooth(40, 68, Math.abs(x))) * (1 - smooth(46, 70, -z)); return h + (floor - h) * k; } },
  /** Where an officer may be standing, and to and fro between; his guards round about him. here: how many are there from the start. late: those who come in along one of the entries, after so many seconds. skulk: how long one hides before he runs, s. */
  officers: { here: 4, spare: 2, skulk: [16, 26], late: [{ after: 75, way: 1, to: [15.5, 9.5] }, { after: 135, way: 2, to: [-16.5, 9.4] }], posts: [
    { at: [0.6, 6.4], to: [-1.2, 3.4], guards: [[3.7, 6.9], [-2.8, 6.2]] }, { at: [13.6, 11.4], to: [16.2, 9.8], guards: [[11.4, 12.8], [18.4, 11.6], [15.6, 7.6]] },
    { at: [-25, 10.6], to: [-27.4, 9], guards: [[-22.6, 12], [-27, 12.6]] }, { at: [-13.4, 20.6], to: [-10, 21.2], guards: [[-15.6, 21.8], [-11.6, 23], [-7.8, 20.2]] }, { at: [24.4, 8.6], to: [27, 7.4], guards: [[22.4, 10.4], [28.6, 9.4]] },
    { at: [17.6, 22], to: [20.6, 20.8], guards: [[15.4, 23.2], [22.6, 22.4]] }, { at: [-15.4, -1.4], to: [-14.8, 2.4], guards: [[-17.6, 0.6], [-14, -3.8]] }, { at: [15.4, -8.4], to: [18.6, -5], guards: [[13.4, -6], [20.6, -7]] },
  ] },
  site: SITE, hours: [15.9, 16.6], hour: 16.3, par: 330, air: { mist: 1.15, low: -1, thin: 0.1 },
  room: { barrels: 14, boxes: { handgun: 2, sniper: 1, grenade: 2 } }, keen: { sight: 52, ear: 1.5, call: 17, word: 7, forget: 16 },
  starts: [{ at: [1, 60], from: 'the crag' }, { at: [-23, 59.5], from: 'the west end of the crag' }, { at: [25, 60], from: 'the east end of the crag' }],
  paths: [[[2, -8], [4, 4], [3, 17], [9, 30], [22, 42]], [[-7, -14], [-24, -12], [-46, -20], [-70, -26]], [[8, -16], [28, -20], [52, -30], [76, -34]], [[1, -22], [3, -38], [-4, -60], [-2, -80]]],
  stream: BURN, deep: 0.4, ford: [{ x: 3, z: 17.6, deep: 0.4 }],
  woods: { most: 420, thick: 0.05, clear: 17, start: 9, path: 3, low: 10, tries: 8000, log: null, /** Kept clear, so that he can see across. */ open: (x, z) => (Math.abs(x) < 46 && z > -42 && z < 66 && (z > 10 || fbm2(x * 0.08 + 7, z * 0.08, 3) < 0.6)) },
  bushes: { gorse: 26 },
  boulders: [[-4.6, 57.2, 1.5, 0.6, 0], [6.4, 56.8, 1.7, 2.2, 3], [-1.2, 55.6, 0.7, 1, 1], [-27, 56, 1.6, 0.4, 5], [-19.4, 55.4, 1.2, 3, 2], [21.6, 56.6, 1.5, 1.7, 4], [29.4, 55.8, 1.3, 4.1, 0], [12.4, 54, 1.0, 5, 1], [-11.5, 54.8, 1.2, 2.8, 3], [-16.5, 3.4, 1.2, 1.2, 2], [18, 2, 1.3, 3.5, 5], [-28, -6, 1.1, 0.2, 0], [30, -9.5, 1.2, 2.6, 4], [12.5, 26, 0.9, 1.4, 1], [-9, 28, 1.0, 4.4, 3]],
  walls: [
    ...house({ x: -3.4, z: -3, wide: 6.2, deep: 5.6, high: 4.6, gable: null, doors: { s: 2.4 }, slits: { n: 3, w: 2.6, e: 2.4 }, worn: { n: 0.2, e: 0.5, s: 0.35, w: 0.12 }, seed: 3 }), ...house({ x: 7.2, z: 2.4, wide: 6.4, deep: 4.6, turn: -0.25, high: 2.2, doors: { w: 1.7 }, slits: { s: 3 }, worn: { n: 0.6, e: 0.4, s: 0.3, w: 0.5 }, seed: 8 }),
    { a: [-12, 6.5], b: [-4.5, 8.4], tops: [0.7, 1.1, 1.2, 0.5, 0.9, 1.1] }, { a: [2.2, 9], b: [9.6, 8.2], tops: [1.1, 1.2, 0.7, 1, 0.6] }, { a: [-12.4, -5], b: [-11.8, 3], tops: [1.2, 0.8, 1.1, 0.6, 1] },
    // What is left of the sheepfolds, out on either side
    { a: [-28.4, 5.4], b: [-21.4, 6.8], tops: [1.2, 1.55, 1.4, 0.9, 1.5, 1.3] }, { a: [-18.6, 5.4], b: [-18.2, 12.4], tops: [1.4, 0.8, 1.5, 1.3] }, { a: [-22, 12.8], b: [-18, 13.2], tops: [1.35, 1.5, 1.1] }, { a: [20.4, 5.4], b: [28, 4], tops: [1.3, 1.55, 0.9, 1.45, 1.2] }, { a: [13.4, 6], b: [18.4, 5.4], tops: [1.45, 1.1, 1.5] }, { a: [-14.6, 17], b: [-7.4, 17.8], tops: [1.2, 1.5, 0.8, 1.45, 1.3] }, { a: [17, 17.6], b: [22.6, 17], tops: [1.4, 1.2, 1.5, 0.9] },
  ],
  columns: [], litter: [[-3, 0.8, 18, 2], [4, 1.4, 14, 1.6], [-6.8, -4, 12, 1.2], [10.8, 1, 10, 1.2]], clearings: [[-5, 1.4, 0.6], [4.6, 5.6, 0.6], [9, 6, 0.6], [-9.6, 4.6, 0.6], [1.6, 4.2, 0.5]], hearths: [[1.6, 4.2]],
  wood(put, tools) { leanTo(put, { x: -9.6, z: 4.4, yaw: 0.2, wide: 3, deep: 2.1, gaps: [3, 9], ...tools }); logPile(put, { x: 11.6, z: -4.4, yaw: 1.2, n: 4, rows: 3, ...tools }); const { ground: g, jit } = tools; for (const [x, z, yaw] of [[0, 5, 0.9], [2.8, 5.6, -0.4]]) put({ at: [x, g(x, z) + 0.14, z], half: [0.7, 0.17, 0.17], yaw, round: true, roll: jit(6), rough: 0.03 }); beam(put, [-5.9, g(-5.9, -1) + 0.1, -1.2], [-2.6, g(-2.6, -4.2) + 0.2, -4.4], 0.08, 0.1, { rough: 0.2 }); },
  /** Officers first look for the places at the front; the rest of the men go where there is room. All of them in view from the crag for part of their round. */
  spots: [{ beat: [[-9.4, 10.6], [-2, 12.4]], hold: 15 }, { beat: [[11.8, 11], [16.4, 2.6]], hold: 15 }, { beat: [[-15.4, -2], [-14.6, 6.8]], hold: 15 }, { beat: [[1.4, 6.4], [-1.4, 3.2]], hold: 15 }, { beat: [[22, 9], [31, 2]], hold: 15 }, { beat: [[-24, 11], [-33, 4]], hold: 15 }, { beat: [[3.4, -7.6], [-9, -8]], hold: 15 }, { beat: [[4.4, 24], [2.8, 15]], hold: 15 }, { beat: [[-19, 20], [-9, 21]], hold: 15 }, { beat: [[14, -9], [20, -3]], hold: 15 }, { beat: [[17, 22], [25, 19]], hold: 15 }],
  count: [1, 2], perch: { beat: [[6.8, -1.6], [9, -2.4]], hold: 80 },
  lots: [pair(4.4, -2, 0.4), pair(-8.2, 1.4, 1.2), pair(12.6, 3.4, 2), pair(-1, 9.6, 0.7), pair(-13.8, 8.4, 2.4), pair(8.4, 10, 1)], drumLots: [3, 5],
  shelves: [[-9.6, 4, 0.2], [4.6, 5.6, 2.9], [9, 6, 0.4]], supplies: ['handgun', 'grenade', 'handgun'], hides: [[-3.2, -3.4, 0.6]],
  entries: [[[-2, -84], [-4, -60], [3, -38], [1, -23]], [[78, -35], [52, -30], [28, -20]], [[-76, -28], [-46, -20], [-24, -12]]],
  /** What others have left behind, in the world: see maps/finds.js. */
  finds: [['camp', -6, 34, 2.8], ['wreck', 34, 30, 0.5], ['trench', -34, 2, 2.01], ['drop', -48, -38, 2.0]],
});
