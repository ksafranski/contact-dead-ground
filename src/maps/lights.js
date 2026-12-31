// Lights Out: a logging camp in the woods, as the light goes. In quietly, blow up their fuel, and out the other side.
import { clamp, smooth, fbm2 } from '../kit/noise.js';
import { makePlace } from './place.js';
import { beam, leanTo, logPile } from './woodwork.js';

const SITE = { x: 0, z: 0, yaw: 0, level: 9, fade: 17, worn: [8, 14] };
const BURN = [[62, -33, 0.6], [42, -27, 0.75], [25, -22, 0.85], [8, -20.5, 0.95], [-8, -21.5, 1.0], [-22, -17, 1.05], [-32, -6, 1.1], [-38, 8, 1.2], [-46, 22, 1.25], [-62, 38, 1.3]];
const offBurn = (x, z) => { let d = Infinity; for (let i = 1; i < BURN.length; i++) { const [ax, az] = BURN[i - 1], [bx, bz] = BURN[i], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return d; };
/** Drums stood close together: one goes, they all go. */
const dump = (x, z, turn = 0) => [[0, 0], [0.62, 0.08], [0.3, 0.6], [-0.4, 0.52], [0.16, -0.62]].map(([u, v], i) => { const c = Math.cos(turn), s = Math.sin(turn); return [x + c * u + s * v, z - s * u + c * v, turn + i * 1.7]; });

export const lights = makePlace({
  id: 'lights', name: 'Lights Out', sort: 'Stealth', goal: 'dumps', mast: null,
  about: 'Slip into their camp, blow up the fuel, and get out.', brief: 'They keep their fuel in three places around the camp. Get in without being seen, blow up all three, then make for the way out. Keep low, keep out of the firelight, and come up behind a man who has not seen you: one hit will do. C4 by the drums can be set off from the trees.',
  dares: [['Blow the first fuel dump before they see you', 'ghost'], ['Drop a tree on one of them', 'timber'], ['Be out within five minutes', 'quick']],
  mid: [0, 0], cells: 78, plan: 34,
  land: { shift: [71.3, 9.4, 33, 61, 12, 77], rolling: 34, bumps: 6.5, rim: 26, open: [12, 62], track: false, shape(h, x, z) { const d = offBurn(x, z), low = 0.021 * x - 0.55 + (fbm2(x * 0.2, z * 0.2, 2) - 0.5) * 0.3; return h + (low - h) * (1 - smooth(3, 13, d)); } },
  twists: ['keg', 'fog', 'dry', 'sharp', 'bounty'], site: SITE, hours: [17.35, 17.6], hour: 17.45, par: 330, air: { mist: 2.6, low: -1, thin: 0.09, dusk: 0.52 },
  room: { barrels: 34, boxes: { handgun: 2, rifle: 3, sniper: 2, shotgun: 2, grenade: 3, launcher: 1 } }, keen: { sight: 30, ear: 1.6, call: 18, forget: 12 },
  starts: [{ at: [4.2, 53.1], from: 'the south', rifle: [2.6, 47.25], box: [4.6, 42, 0.8] }, { at: [52, -8], from: 'the east', rifle: [46.37, -5.93], box: [42.5, -5, 2.2] }, { at: [-6, -52], from: 'the north', rifle: [-4.83, -46.63], box: [-8.5, -41.5, 0.3] }, { at: [-52, 2], from: 'the west', rifle: [-47.28, 0.34], box: [-41.3, 4.4, 1.6] }],
  /** Ways out: the one he takes is well away from where he came in. */
  exits: [[1, 56], [57, -9], [-9, -56], [-57, 4]],
  paths: [[[4, 74], [3, 52], [2, 34], [3.5, 20], [1, 7]], [[78, -14], [52, -8], [34, -4], [17, -0.5], [6, 0.5]], [[-9, -72], [-6, -52], [-8, -36], [-6, -24], [-7.5, -12], [-6, -2]], [[-74, 6], [-52, 2], [-34, 3], [-20, 1], [-7, 1]]],
  stream: BURN, deep: 0.4, ford: [[-6.4, -21.4], [-34, 2.5]].map(([x, z]) => ({ x, z, deep: 0.45 })),
  woods: { most: 640, thick: 0.13, pack: 1.05, clear: 15.5, start: 4, path: 2.5, low: 12, from: 14, tries: 9000, log: null },
  boulders: [[15.8, 11.5, 1.2, 0.6, 0], [17, 12.4, 0.6, 2, 1], [-16.6, -8.6, 1.35, 1.1, 3], [-17.6, 10.4, 1.1, 2.2, 5], [19.4, -9.4, 1.3, 0.4, 2], [7.6, -17.2, 0.95, 3.1, 4], [-11.8, 17.4, 1.2, 0.9, 0], [12.4, 21.6, 1.0, 2.8, 4], [-24.5, 4.8, 0.95, 4.2, 2], [25.4, 3.6, 1.1, 3.4, 5], [-2.4, 24.8, 0.8, 1.7, 1], ...Array.from({ length: 8 }, (_, i) => [0.9 + Math.cos(i * 0.785) * 0.47, 2.3 + Math.sin(i * 0.785) * 0.47, 0.13 + (i % 3) * 0.02, i * 1.9, i % 6])],

  walls: [
    // The bothy
    { a: [-3.5, -3.6], b: [3.5, -3.6], tops: [2.1, 2.05, 2.1, 1.7, 2.1, 2.05, 1.9], doors: [[2.9, 4.1]], slits: [5.5] },
    { a: [3.5, -3.6], b: [3.5, -8.2], tops: [2.0, 2.7, 3.35, 2.6, 1.9] }, { a: [3.5, -8.2], b: [-3.5, -8.2], tops: [1.9, 2.1, 1.5, 0.7, 1.3, 2.05, 2.1], slits: [1.6] }, { a: [-3.5, -8.2], b: [-3.5, -3.6], tops: [2.1, 2.75, 3.4, 2.7, 2.1] },
    // Old field walls
    { a: [8.4, 6.6], b: [14.2, 8.6], tops: [0.7, 1.15, 1.2, 0.8, 1.05] }, { a: [-15.4, 1.2], b: [-13.2, 6.4], tops: [1.1, 1.25, 0.6, 1.0] }, { a: [-1.6, 15.6], b: [-6.4, 14.8], tops: [0.9, 1.2, 0.7] }, { a: [15.4, -4.4], b: [14.6, -9.2], tops: [1.0, 1.2, 1.1, 0.6] },
  ],
  columns: [], litter: [[0.4, -8.9, 22, 1.4], [0.7, -5.8, 16, 1.6], [4.4, -4.2, 12, 1], [11.2, 8, 12, 1.2], [-14.4, 3.6, 12, 1.2]],
  clearings: [[9.4, -3.3, 1.2], [2.6, -7.2, 0.6], [-2.4, -4.6, 0.6], [2.9, 11.9, 0.6], [-11.3, 4.4, 0.6], [6.4, 5, 0.6], [13, 4.9, 0.6], [0.9, 2.3, 0.4]],
  /** Where a fire is kept burning. */
  hearths: [[0.9, 2.3]],
  wood(put, all) {
    const { r, ...tools } = all, { jit, ground } = tools, g = ground(0, -5.9);
    // The bothy's roof: a ridge, rafters, and about half of its boards
    const ridge = beam(put, [-3.75, g + 3.42, -5.9], [3.75, g + 3.4, -5.9], 0.06, 0.085, { open: true }), rafters = []; for (let i = 0; i <= 6; i++) { const x = -3.3 + i * 1.1; for (const side of [1, -1]) if (!(i === 3 && side < 0)) rafters.push([i, side, beam(put, [x + jit(0.05), g + 3.38, -5.9 + side * 0.03], [x + jit(0.05), g + 2.13, -5.9 + side * 2.62], 0.04, 0.05, { open: true, on: [ridge], rough: 0.04 })]); }
    for (const side of [1, -1]) for (let k = 0; k < 11; k++) { const u = (k + 0.5) / 11, y = g + 3.46 - 1.27 * u, z = -5.9 + side * (0.03 + 2.63 * u); for (const [from, to] of [[-3.7, -0.6], [-0.55, 3.7]]) { if ((side < 0 && from > -1 && k > 2) || (side < 0 && from < -1 && k > 7) || (side > 0 && from > -1 && k > 5 && k < 9)) continue; if (r() < 0.12) continue; const mid = (from + to) / 2, on = rafters.filter(([i, s]) => s === side && -3.3 + i * 1.1 > from && -3.3 + i * 1.1 < to).map(([, , b]) => b); put({ at: [mid + jit(0.12), y, z], half: [(to - from) / 2 + jit(0.14), 0.012, 0.135], roll: side * 0.447 + jit(0.03), on, open: true, rough: 0.05 }); } }
    leanTo(put, { x: 9.4, z: -3.4, yaw: -0.5, wide: 3.6, deep: 2.4, gaps: [4, 11], ...tools }); leanTo(put, { x: -10.6, z: 4, yaw: 1.35, wide: 3, deep: 2.1, gaps: [2, 3, 9], ...tools });
    logPile(put, { x: 4.6, z: 7.6, yaw: 0.25, n: 5, rows: 3, ...tools }); logPile(put, { x: -5.6, z: 9.6, yaw: 1.1, n: 4, rows: 3, ...tools }); logPile(put, { x: 13.2, z: 1.8, yaw: 1.5, n: 4, rows: 2, long: 3.8, ...tools }); logPile(put, { x: -10.4, z: -8.2, yaw: 0.5, n: 5, rows: 4, r: 0.17, ...tools }); logPile(put, { x: 7.4, z: -12.6, yaw: 2.6, n: 3, rows: 2, ...tools });
    // To sit on, round the fire; and what is burning in it
    for (const [x, z, yaw] of [[0.7, 4.05, 0.1], [-0.9, 1.7, 1.4], [2.7, 1.5, 1.2]]) put({ at: [x, ground(x, z) + 0.14, z], half: [0.75, 0.17, 0.17], yaw, round: true, roll: jit(6), rough: 0.03 });
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + jit(0.3), x = 0.9 + Math.cos(a) * 0.17, z = 2.3 + Math.sin(a) * 0.17; put({ at: [x, ground(x, z) + 0.13, z], half: [0.27, 0.035, 0.035], yaw: -a, pitch: -0.55, round: true, open: true, rough: 0.04 }); }
    // A chock under the end of the ridge, where the wall has lost a stone
    ridge.on = [put({ at: [3.5, g + 3.19, -5.9], half: [0.17, 0.13, 0.12], yaw: 0.06, rough: 0.02 })];
    // Chopping block, and split wood by it
    put({ at: [6.7, ground(6.7, 2.6) + 0.22, 2.6], half: [0.24, 0.21, 0.21], pitch: Math.PI / 2, round: true }); for (let i = 0; i < 9; i++) { const x = 7.6 + jit(0.9), z = 2.9 + jit(1.0); put({ at: [x, ground(x, z) + 0.05, z], half: [0.2, 0.045, 0.06], yaw: jit(6), roll: jit(0.8), rough: 0.03 }); }
  },

  spots: [
    { beat: [[2.2, 3.6]], hold: 11 }, { beat: [[-0.8, 3.1], [-0.6, 5.6]], hold: 11 }, { beat: [[-0.2, -2.4], [5.6, -4.8]], hold: 11 }, { beat: [[7.6, -0.6], [12.4, -5.6]], hold: 12 }, { beat: [[2.4, 9.8], [-2.8, 12.2], [-7.8, 7]], hold: 12 }, { beat: [[-12.2, -0.6], [-12.8, -9]], hold: 12 }, { beat: [[-3.8, -11], [4.6, -10.6]], hold: 12 },
    { beat: [[17.6, 7.4], [11, 17], [2, 21]], hold: 14 }, { beat: [[-19, 13], [-9.5, 19.6]], hold: 14 }, { beat: [[-22, -2], [-20, -12]], hold: 14 }, { beat: [[-11, -16], [6, -15.4]], hold: 14 }, { beat: [[21, -1.5], [19, -14]], hold: 14 }, { beat: [[2.4, 25], [2.6, 35]], hold: 15 }, { beat: [[27, -2.6], [37, -4.6]], hold: 15 }, { beat: [[-24, 1.4], [-29.5, 2.4]], hold: 15 }, { beat: [[-6, -26], [-7.6, -36]], hold: 15 },
  ],
  count: [8, 12], more: [3, 4], perch: { beat: [[13.6, 12.6], [15.9, 14.1]], hold: 40 },
  /** Where they may keep their fuel. Three of these are used each time. */
  dumps: [dump(0.2, -11.4), dump(12, -1.2, 0.8), dump(-9.4, 11.4, 2), dump(6.6, 11.6, 1.2), dump(-14.6, -4, 2.6), dump(10.4, -10, 0.4)],
  lots: [[[3, -2.7, 1]], [[-5, -4.6, 0.4], [-5.1, -5.25, 2]], [[7, 1, 2]], [[-6.8, 3.4, 0.7]], [[15.6, 4.4, 1.3]], [[-3.6, 13.4, 2.2], [-4.2, 13.5, 0.2]], [[-16.8, 5, 0.9]], [[5.2, 4.2, 1.8, { lying: true }]]], drumLots: [2, 4],
  shelves: [[9.5, -3.7, -0.5], [2.6, -7.3, 0.05], [2.9, 11.9, 0.3], [-11.1, 4.2, 1.35], [6.4, 5, 0.2], [-2.5, -4.6, 0.1], [13, 4.9, 1.5]], supplies: ['handgun', 'shotgun', 'rifle', 'grenade', 'rifle', 'grenade', 'sniper'],
  hides: [[-2.5, -7.2, 0.6], [8, -6.2, 2], [-13, 8.8, 1.2], [8.4, 13.2, 0.4], [-14, -7.6, 2.6], [1.8, -18, 0.7]],
  entries: [[[3, 67.2], [3, 42], [2, 24]], [[66, -11], [42, -6], [22, -2]], [[-8, -64], [-7, -40], [-6, -25]], [[-66, 5], [-40.4, 2.8], [-23, 2]]],
  /** What others have left behind, in the world: see maps/finds.js. */
  finds: [['camp', -24, -44, 0.7], ['drop', 60, -18, 1.1], ['trench', -14, 52, 2.88]],
});
