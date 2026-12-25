// Counter-Battery: a farm on one side of a valley with a mortar in its paddock, and three raider howitzers dug in on the other. Tactics: find the range, fire, and be gone before the answer comes.
import { smooth, fbm2 } from '../kit/noise.js';
import { makePlace } from './place.js';
import { house } from './homes.js';
import { leanTo, logPile } from './woodwork.js';

const SITE = { x: 0, z: 42, yaw: 0, level: 13, fade: 24, worn: [8, 14] }, PAD = [2.4, 29.4];
const RIVER = [[84, -8, 0.8], [62, -4, 0.9], [40, -7, 1], [20, -5, 1.1], [0, -8, 1.15], [-22, -6, 1.2], [-44, -10, 1.3], [-64, -8, 1.4], [-88, -13, 1.5]];
const GUNS = [[-34, -43], [3, -50], [37, -40]], face = ([x, z]) => Math.atan2(PAD[0] - x, PAD[1] - z);
/** From the world to the farm's own coordinates. */
const f = (x, z) => [x - SITE.x, z - SITE.z], F = (list) => list.map(([x, z]) => f(x, z)), pair = (x, z, t = 0) => [[x, z, t], [x + 0.6, z + 0.14, t + 2]];
export const battery = makePlace({
  id: 'battery', name: 'Counter-Battery', sort: 'Tactical', goal: 'guns', mast: null,
  about: 'One old mortar against three howitzers across the valley.', brief: 'Three raider howitzers are dug in across the valley. There is a mortar in the paddock north of the farm. A ring on the ground shows where the next shell comes down: lay it on a gun and fire. Your smoke gives you away, so fire a few, get clear while they answer, and come back.',
  dares: [['Use eight mortar shells or fewer', 'thrift'], ['Finish a howitzer up close, by hand', 'byhand'], ['Be done within six minutes', 'brisk']], brisk: 360, landmark: null, twists: [null, 'keg', 'sharp', 'bounty'],
  heavy: [{ kind: 'mortar', at: PAD, yaw: Math.PI, shells: 16, tough: true }, ...GUNS.map((at) => ({ kind: 'howitzer', at, yaw: face(at), shells: 30 }))],
  battery: { every: [11, 16], wide: [13, 8, 5, 3.5], lost: 8, near: 0, follows: false, forget: 24, weak: 0.75 },
  mid: [0, -4], cells: 96, plan: 30,
  land: { shift: [44.1, 20.6, 15, 71, 8, 36], rolling: 42, bumps: 5, rim: 32, open: [10, 66], track: false,
    /** Down from the farm to the burn, and up again to where the guns are. */
    shape(h, x, z) { const low = 3.4 * smooth(2, 28, z) + 5.6 * smooth(-14, -40, z) + (fbm2(x * 0.055 + 3, z * 0.055, 3) - 0.5) * 3 * smooth(30, 10, z) + (fbm2(x * 0.5, z * 0.5, 2) - 0.5) * 0.2, k = (1 - smooth(48, 76, Math.abs(x))) * (1 - smooth(54, 76, Math.abs(z + 4))); return h + (low - h) * k; } },
  site: SITE, hours: [10.2, 13.4], hour: 11.4, par: 420, air: { mist: 0.9, low: -2, thin: 0.05 },
  room: { barrels: 20, boxes: { handgun: 2, rifle: 3, sniper: 1, shotgun: 2, grenade: 3, launcher: 1 } }, keen: { sight: 40, ear: 1.5, call: 18, forget: 14 },
  starts: [{ at: [0.6, 56], from: 'the south' }, { at: [-19, 50], from: 'the west' }, { at: [20, 52], from: 'the east' }],
  paths: [[[1, 74], [0.6, 56], [0.8, 44], [1.6, 32.6]], [[2.4, 26], [6, 12], [4, -5], [6, -20], [3, -42]], [[4, -5], [-14, -20], [-32, -36]], [[6, -20], [20, -28], [35, -34]]],
  stream: RIVER, deep: 0.4, ford: [{ x: 4, z: -7.5, deep: 0.4 }],
  woods: { most: 430, thick: 0.05, clear: 17, start: 7, path: 3, low: 10, tries: 8000, log: null, /** A few stands of trees to come up by, and the rest open. */ open: (x, z) => Math.abs(x) < 56 && z > -60 && z < 40 && (fbm2(x * 0.07 + 13, z * 0.07 + 2, 3) < 0.585 || GUNS.some(([a, b]) => Math.hypot(x - a, z - b) < 11) || Math.hypot(x - PAD[0], z - PAD[1]) < 15) },
  boulders: [[-14, 20, 1.2, 0.6, 0], [15, 17, 1.4, 2, 3], [-24, 4, 1.3, 1, 2], [26, 3, 1.2, 5, 1], [-7, -17, 1.3, 2.2, 5], [13, -18, 1.2, 0.4, 4], [-23, -31, 1.4, 3.1, 0], [-44, -35, 1.1, 1.4, 3], [-9, -40, 1.4, 4.2, 2], [14, -41, 1.3, 2.8, 5], [27, -32, 1.3, 0.9, 1], [48, -31, 1.2, 3.6, 4], [-10, 27.5, 0.9, 1.7, 1], [12.6, 28, 1.1, 0.2, 3]],
  walls: [
    ...house({ x: -7, z: 1, wide: 7, deep: 5, high: 2.5, doors: { e: 2 }, slits: { n: 2.4, s: 4 }, worn: { n: 0.2, e: 0.3, s: 0.4, w: 0.2 }, seed: 5 }), ...house({ x: 9, z: 0.4, wide: 5.4, deep: 7, high: 2.7, gable: 'z', turn: 0.12, doors: { w: 3 }, slits: { n: 2.6 }, worn: { n: 0.25, e: 0.6, s: 0.5, w: 0.3 }, seed: 9 }),
    { a: [-11.4, -7.4], b: [-2, -7.8], tops: [1.1, 1.2, 0.7, 1.05, 1.2, 0.9, 1.1] }, { a: [6.2, -7.6], b: [13.4, -6.8], tops: [1.15, 0.9, 1.2, 0.6, 1.1] }, { a: [-13, 7.8], b: [-5, 9.4], tops: [0.9, 1.1, 0.6, 1] }, { a: [5, 9], b: [12.4, 8], tops: [0.7, 1.15, 1, 0.8] },
  ],
  columns: [], litter: [[-3.2, 1, 14, 1.6], [6, 1.6, 14, 1.6], [-7, 4.4, 10, 1.2], [9, -4.2, 10, 1.2]], clearings: [[-9, 0.6, 0.6], [8.6, 2, 0.6], [-4.6, -6.4, 0.6], [7.6, -6.2, 0.6], [2.6, 6.4, 0.6], [-3.4, 5.4, 0.6], [11.4, 5.6, 0.6]],
  wood(put, tools) { leanTo(put, { x: -4, z: 6.6, yaw: Math.PI, wide: 3.2, deep: 2.2, gaps: [4, 10], ...tools }); logPile(put, { x: 13.6, z: 3.6, yaw: 1.4, n: 4, rows: 3, ...tools }); logPile(put, { x: -13.4, z: -2.6, yaw: 0.2, n: 4, rows: 2, ...tools }); },
  /** Out in the valley, and about the guns. Those who work the guns are put there besides: see plan.js. */
  spots: F([[-20, -34], [16, -45], [27, -46], [-13, -47], [-4, -24], [19, -21], [-26, -18], [2, -34], [44, -30]]).map(([x, z], i) => ({ beat: [[x, z], [x + (i % 2 ? 7 : -6), z + (i % 3) * 3 - 2]], hold: 14 })),
  count: [4, 5], more: [4, 5], perch: { beat: F([[12, -36], [9, -38]]), hold: 60 },
  lots: [pair(...f(-30, -47), 0.4), pair(...f(7.4, -53), 1.2), pair(...f(41, -43.5), 2), pair(...f(-38, -46.6), 0.7), pair(...f(-1.6, -53.4), 2.4), pair(...f(33, -44), 1), pair(4.6, 3.6, 0.6), pair(-1.6, -5.8, 2)], drumLots: [5, 7],
  shelves: [[-9, 0.6, 1.5], [8.6, 2, 3], [-4.6, -6.4, 3.1], [7.6, -6.2, 3.1], [2.6, 6.4, 0.2], [-3.4, 6, 3], [11.4, 5.6, 0.3]], supplies: ['rifle', 'shotgun', 'grenade', 'rifle', 'handgun', 'grenade', 'sniper'], loot: ['sniper', 'launcher'], hides: [[-8.6, 2.6, 0.6], [10, -1.2, 2], [3.4, 7.8, 1.2]],
  entries: [[[-66, -30], [-40, -14], [-22, 10], [-9, 31]], [[66, -26], [40, -10], [24, 12], [12, 32]], [[8, -70], [4, -24], [5, 8], [1, 25]]],
});
