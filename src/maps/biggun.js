// The Big Gun: an old hilltop battery with a raider howitzer in it, looking down the way he has to come. Take it, and turn it on what is behind him.
import { smooth, fbm2 } from '../kit/noise.js';
import { makePlace } from './place.js';
import { hedgehogs, teeth } from './steelwork.js';
import { leanTo, logPile } from './woodwork.js';

const SITE = { x: 0, z: 0, yaw: 0, level: 12, fade: 21, worn: [9, 15] };
const BURN = [[-46, -84, 0.6], [-48, -62, 0.7], [-44, -40, 0.85], [-47, -20, 0.95], [-43, 0, 1], [-46, 20, 1.05], [-42, 42, 1.15], [-47, 64, 1.2], [-44, 86, 1.3]];
/** Drums stood close together. */
const dump = (x, z, turn = 0) => [[0, 0], [0.62, 0.08], [0.3, 0.6], [-0.4, 0.52], [0.16, -0.62], [0.84, -0.5]].map(([u, v], i) => { const c = Math.cos(turn), s = Math.sin(turn); return [x + c * u + s * v, z - s * u + c * v, turn + i * 1.7]; }), pair = (x, z, t = 0) => [[x, z, t], [x + 0.6, z + 0.14, t + 2]];
export const biggun = makePlace({
  id: 'biggun', name: 'The Big Gun', sort: 'Assault', goal: 'gun', mast: null,
  about: 'Storm the hill, take their howitzer, and turn it on them.', brief: 'Their howitzer on the hill has this whole slope covered. Keep moving: its shells take a few seconds to come down, and land where you were. There is a rocket launcher on your way, just short of the burn. Take the gun, then use it on the three fuel dumps down in the valley and on everybody who comes to get it back.',
  dares: [['Hit three at once with the howitzer', 'three'], ['All three dumps with four shells', 'gunner'], ['Never lose any health', 'unhurt']], landmark: null, twists: [null, 'keg', 'sharp', 'dry', 'dark'],
  heavy: [{ kind: 'howitzer', at: [-8.8, 0.4], yaw: -Math.PI / 2, shells: 24, tough: true }],
  battery: { every: [8, 10.5], wide: [12, 8.5, 6, 4.5], lost: 7, near: 24, follows: true, weak: 0.7 },
  mid: [-36, 0], cells: 92, plan: 32,
  land: { shift: [9.7, 60.2, 24, 41, 17, 58], rolling: 40, bumps: 5, rim: 30, open: [10, 70], track: false,
    /** One long slope from the burn up to the battery, with folds in it to get your breath behind. */
    shape(h, x, z) { const up = 9.5 * smooth(-45, -10, x) - 1.5 * smooth(14, 40, x), fold = 1.15 * Math.sin(x * 0.27 + 0.05 * z) * smooth(-44, -36, x) * smooth(-13, -20, x), slope = up + fold + 2.2 * smooth(-50, -90, x) + (fbm2(x * 0.08, z * 0.08 + 5, 3) - 0.5) * 1.8 * smooth(-10, -24, x) + (fbm2(x * 0.5, z * 0.5, 2) - 0.5) * 0.2, k = (1 - smooth(44, 72, Math.abs(z))) * (1 - smooth(18, 46, x)); return h + (slope - h) * k; } },
  site: SITE, hours: [15.6, 16.8], hour: 16.2, par: 420, air: { mist: 1.4, low: -1, thin: 0.08 },
  room: { barrels: 34, boxes: { handgun: 2, rifle: 3, shotgun: 3, grenade: 3, rocket: 3, sniper: 1 } }, keen: { sight: 44, ear: 1.8, call: 22 },
  /** rocket: where a rocket launcher lies, short of the burn, on the way up: on the path, or the grass would hide it. */
  starts: [{ at: [-64, 9], from: 'the west', rifle: [-58, 9.4], box: [-57.5, 6, 1.4], rocket: [-51.6, 7] }, { at: [-61, -19], from: 'the north-west', rifle: [-56.2, -19], box: [-55.6, -16, 1.2], rocket: [-51.6, -15.6] }, { at: [-60, 30], from: 'the south-west', rifle: [-54.8, 29.4], box: [-54.6, 26, 1.9], rocket: [-48.6, 26] }],
  paths: [[[-90, 6], [-64, 9], [-43.5, 5], [-30, 9], [-20, 3], [-9, 5]], [[-84, -34], [-61, -19], [-46, -14], [-30, -15], [-16, -8]], [[-80, 42], [-60, 30], [-44, 24], [-28, 20], [-14, 10]], [[4, 2], [24, 6], [48, 2], [74, 8]]],
  stream: BURN, deep: 0.4, ford: [[-43.5, 5], [-46, -14], [-44, 24]].map(([x, z]) => ({ x, z, deep: 0.38 })),
  woods: { most: 440, thick: 0.05, clear: 17, start: 5, path: 3, low: 10, tries: 8000, log: null, /** The slope is bare but for a few trees; so is what lies in front of the gun. */ open: (x, z) => x < 6 && x > -104 && Math.abs(z) < 20 + Math.abs(x) * 0.44 && fbm2(x * 0.09 + 4, z * 0.09 + 8, 3) < 0.63 },
  boulders: [[-37, 7.6, 1.5, 0.6, 0], [-36, 6, 0.7, 2, 1], [-31.6, -11.6, 1.6, 1.1, 3], [-33, -10.4, 0.7, 5, 1], [-29.4, 14, 1.5, 2.2, 5], [-25.6, 0.8, 1.7, 0.4, 2], [-24.4, 2.4, 0.8, 3.1, 4], [-22, -14.4, 1.4, 0.9, 0], [-20.6, 11.8, 1.5, 2.8, 4], [-39, 21, 1.4, 4.2, 2], [-38.4, -18, 1.5, 3.4, 5], [-17.4, -5.4, 1.3, 1.7, 1], [-34, 27, 1.3, 1.2, 3], [-28.4, -20.6, 1.3, 0.3, 0], [-51, 13, 1.4, 2.4, 2], [-52, -8, 1.3, 1.5, 4], [-52, 33, 1.3, 0.8, 1], [-15.8, 16, 1.2, 5.2, 3]],
  walls: [
    // The battery: a thick wall round three sides, open to the west where the gun looks out
    { a: [-6.4, -9.4], b: [3.4, -9.8], tops: [1.2, 1.9, 2.6, 2.9, 2.2, 1.3, 1.9, 2.4], slits: [6.5] }, { a: [3.4, -9.8], b: [8.6, -5], tops: [2.4, 2.9, 3.4, 2.6, 1.6] }, { a: [8.6, -5], b: [8.8, 4.6], tops: [1.6, 0.9, 0, 0, 0.8, 1.9, 2.7, 3.1] }, { a: [8.8, 4.6], b: [3.6, 9.6], tops: [3.1, 3.3, 2.4, 1.2, 1.5] }, { a: [3.6, 9.6], b: [-6.6, 9.2], tops: [1.5, 2.1, 2.7, 1.9, 1.1, 0.6, 1.3, 1.1], slits: [3] },
    // The magazine, at the back of it
    { a: [2.6, -2.9], b: [5.8, -2.9], tops: [2.3, 2.4, 2.2, 2.3] }, { a: [5.8, -2.9], b: [5.8, 1.6], tops: [2.3, 2.6, 1.7, 2.2, 2.3] }, { a: [5.8, 1.6], b: [2.6, 1.6], tops: [2.3, 1.4, 0.8, 1.7] }, { a: [2.6, 1.6], b: [2.6, -2.9], tops: [1.7, 2.1, 2.3, 2.4, 2.3], doors: [[1.5, 2.8]] },
    { a: [-11.4, -7.2], b: [-10.6, -3.4], tops: [0.8, 1.15, 0.9, 1.1] }, { a: [-10.8, 5], b: [-11.8, 9], tops: [1.1, 0.7, 1.2, 0.9] },
  ],
  columns: [], litter: [[7.6, 0, 20, 1.6], [-5.6, 9.4, 12, 1.2], [-7, -9.2, 12, 1.2], [3.6, 3, 10, 1.2], [9.4, -5.6, 10, 1.2]], clearings: [[4.4, -1.8, 0.7], [4.6, 0.5, 0.6], [-1, 7.9, 0.6], [1.4, -8, 0.6], [6.6, 4.4, 0.6], [6.4, -5.2, 0.6]],
  wood(put, tools) { leanTo(put, { x: 0.6, z: 7.4, yaw: Math.PI, wide: 3.4, deep: 2.2, gaps: [3, 11], ...tools }); logPile(put, { x: 0.8, z: -7.4, yaw: 0.1, n: 4, rows: 3, ...tools }); },
  /** Dragon's teeth in front of the gun, hedgehogs down by the burn, and what the magazine was roofed with. */
  built(put, tools) {
    teeth(put, { x: -13.8, z: -1.5, yaw: Math.PI / 2, n: 4, skip: (i, j) => i === 2 && j === 1, ...tools }); hedgehogs(put, [-40.2, 12.6], [-40.6, 9.2], 2, tools); hedgehogs(put, [-40.8, -0.4], [-40.8, -0.4], 1, tools); hedgehogs(put, [-41.2, -9.6], [-40.8, -18.2], 2, tools);
    put('sheet', [0.4, -1.1], { yaw: 0.4, roll: Math.PI / 2, lie: true, sink: 0.012 }); put('sheet', [1.1, 0.7], { yaw: 1.1, roll: Math.PI / 2, lie: true, sink: -0.02 }); put('beam', [0.2, 2.3], { yaw: 0.25, lie: true, moss: 0.4 });
  },
  spots: [{ beat: [[-6.4, -4.6], [-5.4, 5.2]], hold: 14 }, { beat: [[-12.4, 7.6], [-9.4, 10.4]], hold: 15 }, { beat: [[-12.6, -8.4], [-7.4, -11]], hold: 15 }, { beat: [[0.6, 4.4], [4, 7.4]], hold: 12 }, { beat: [[0.4, -5.4], [5, -6.6]], hold: 12 }, { beat: [[-18.6, 4.6], [-16.4, -2]], hold: 15 }, { beat: [[-19, -9.4], [-23, -5.6]], hold: 15 }, { beat: [[-23.4, 9.6], [-18, 14.6]], hold: 15 }, { beat: [[7.2, 1], [7, -3.6]], hold: 12 }, { beat: [[-28, 3.2], [-27, -5]], hold: 16 }],
  count: [6, 8], more: [5, 6], perch: { beat: [[-9, 7.8], [-8.6, 6]], hold: 60 },
  /** The fuel, down in the valley behind him. All of it goes. */
  dumps: [dump(-84, -30, 0.3), dump(-93, 5, 1.4), dump(-82, 38, 2.2)], lots: [pair(-7.6, 7.4, 0.4), pair(1.4, -8.4, 1.2), pair(5.2, 5, 2), pair(-9, -7.4, 0.7), pair(7.4, -4.6, 2.4), pair(-16.6, 7.6, 1), pair(-18.4, -8, 1.8)], drumLots: [4, 5],
  shelves: [[4.6, 0.7, 3.1], [-1, 7.9, 3], [1.4, -8.4, 0.2], [7, 3.2, 3.6], [6.4, -5.2, 0.4], [4.8, -1.9, 0.2]], supplies: ['rocket', 'shotgun', 'rifle', 'grenade', 'grenade', 'rifle'], loot: ['rocket'], hides: [[4.2, -0.6, 1.5], [3.4, 7.2, 1.9], [5.2, -6.4, 0.83]],
  entries: [[[-112, 8], [-88, 6], [-64, 9], [-43.5, 5], [-24, 6], [-10, 4]], [[-104, -46], [-84, -35], [-61, -19], [-46, -14], [-24, -11], [-10, -5]], [[-100, 56], [-80, 43], [-60, 30], [-44, 24], [-24, 16], [-10, 7]]],
  /** What others have left behind, in the world: see maps/finds.js. */
  finds: [['camp', -16, 28, 3.0], ['wreck', -52, 40, 1.9], ['trench', -30, -30, 0.79]],
});
