// The Hard Road: an old road through a pine wood, over a ford, past a farm, across open moor and up into a pass, with a raider post at each. Clear one, take what is there, and get on to the next.
import { lerp, smooth, fbm2 } from '../kit/noise.js';
import { layRoad, makePlace } from './place.js';
import { house } from './homes.js';
import { hedgehogs, shelter } from './steelwork.js';
import { leanTo, logPile } from './woodwork.js';

const SITE = { x: 30, z: -3, yaw: 0, level: 15, fade: 26, worn: [9, 16] };
const ROAD = [[-104, 41], [-84, 50], [-66, 57], [-50, 63], [-34, 63], [-18, 60], [-2, 61], [12, 61], [24, 60], [38, 58], [54, 52], [63, 40], [62, 26], [53, 13], [40, 5], [28, 3], [14, 2], [6, 0], [-10, -3], [-26, -6], [-42, -10], [-58, -18], [-66, -32], [-62, -47], [-50, -58], [-36, -65], [-22, -71], [-10, -78], [2, -90], [10, -106]];
/** Off the scarp, down past the farm, and over the low road, wide by then. */
const BURN = [[17, -58, 0.5], [13, -44, 0.65], [9, -30, 0.8], [5, -16, 0.95], [5, 0, 1.05], [10, 14, 1.25], [16, 28, 1.5], [15, 44, 1.9], [12, 61, 2.5], [8, 78, 2.4], [9, 98, 2.4], [6, 122, 2.4]];
const FORD = [38, 58], MOOR = [-42, -10], PASS = [-10, -78], WOOD = [-34, 63], FARM = [28, 3], IDLE = [[-31.5, 58.5], [22.2, 11.4]], road = layRoad(ROAD), far = (x, z, [a, b]) => Math.hypot(x - a, z - b);
/** From the world to the farm's own coordinates, which walls and the like are given in. */
const f = (x, z) => [x - SITE.x, z - SITE.z], wall = (a, b, tops, more) => ({ a: f(...a), b: f(...b), tops, ...more }), home = ({ x, z, ...o }) => { const [u, v] = f(x, z); return house({ x: u, z: v, door: 1.75, ...o }); }, pair = (x, z, t = 0) => { const [u, v] = f(x, z); return [[u, v, t], [u + 0.6, v + 0.14, t + 2]]; };

export const hardroad = makePlace({
  id: 'hardroad', name: 'The Hard Road', sort: 'Advance', goal: 'road', mast: null,
  about: 'Five raider posts along one road. Clear each one and keep moving.', brief: 'Raiders hold five posts along the old road to the pass. Clear a post, help yourself to its guns and ammunition, and get on to the next. Some of them have a mortar with the road in its sights, so don’t stand about in the open. Take one, and you can turn it on the post ahead. The ones in the wood and at the farm have nobody at them.',
  dares: [['Hit them with their own mortar', 'tube'], ['Reach the pass within four minutes', 'brisk'], ['Never lose any health', 'unhurt']], brisk: 240, landmark: null, twists: [null, 'keg', 'sharp', 'dry', 'dark'],
  cars: [{ kind: 'jeep', at: [-77.4, 52.9], yaw: 1.19 }],
  road: ROAD, mid: [0, 0], grain: { cell: 0.42, dense: 234 }, span: 200, walk: [0, 0], cells: 322, afoot: 46, plan: 194,
  heavy: [{ kind: 'mortar', at: [45, 66], yaw: -2.2, shells: 10 }, { kind: 'mortar', at: [-50, -1], yaw: 2.05, shells: 10 }, { kind: 'mortar', at: [-5, -69.5], yaw: -1.31, shells: 10 },
    // Two with nobody at them, for him: at the wood, laid on the ford, and at the farm, laid on the moor
    { kind: 'mortar', at: IDLE[0], yaw: 1.54, shells: 8, tough: true }, { kind: 'mortar', at: IDLE[1], yaw: -1.82, shells: 8, tough: true }],
  battery: { every: [6.5, 9.5], wide: [10, 7.5, 5.5, 4.5], lost: 9, near: 17, follows: false, forget: 9, weak: 0.7 }, lookout: 66, behind: { after: 38, most: 2 },
  land: { shift: [21.4, 63.8, 31, 8, 52, 27], rolling: 40, bumps: 5, rim: 34, open: [10, 66], track: false, rock: 'slate',
    shape(h, x, z) {
      const n = (k, a, b = 0) => fbm2(x * k + a, z * k + b, 3) - 0.5, bell = (v, w) => Math.exp(-((v / w) ** 2)), burn = bell(x - 13, 10), r = road.off(x, z), d = r ? r.d : 14;
      // The low road; a wooded brae; the farm and the moor above it
      const ghyll = bell(x - 7, 13) * smooth(-34, -26, z) * smooth(36, 26, z); let y = 4.6 * smooth(52, 14, z) + 4.6 * bell(z - 31, 8.5) * smooth(46, 34, x) * (1 - 0.85 * burn) - 1.2 * burn * smooth(26, 50, z) + 2.4 * smooth(4, -40, x) * smooth(24, 2, z);
      // A scarp to the north of them, which the road gets up at its western end
      y += 7.5 * lerp(smooth(-28, -45, z + 9 * n(0.06, 3)), smooth(-14, -60, z), smooth(-46, -58, x));
      // The pass, between crags, opening out where the last post is
      y += smooth(-50, -61, z) * smooth(5.5, 13.5, Math.min(d, far(x, z, PASS) - 8) + 7 * n(0.12, 40)) * (7.5 + 9 * n(0.05, 9));
      // Peat hags on the moor, about waist high: something to get down behind
      y += 1.15 * smooth(0.5, 0.59, fbm2(x * 0.14 + 2, z * 0.14, 3)) * smooth(-9, -17, x) * smooth(-66, -58, x) * smooth(26, 18, z) * smooth(-32, -25, z) * smooth(2.4, 4.5, d);
      y += 4.2 * n(0.05, 17) * (1 - 0.85 * ghyll) - (0.45 + 0.016 * z) * ghyll + 0.32 * n(0.5, 3); return h + (y - h) * (1 - smooth(98, 128, Math.hypot(x, z)));
    } },
  site: SITE, grounds: [{ at: [39, 60], level: 14, fade: 23 }, { at: [-42, -10], level: 11, fade: 20 }, { at: [-8, -77], level: 12, fade: 20 }],
  hours: [8.2, 10.2], hour: 9, par: 360, air: { mist: 1.5, low: -5, thin: 0.07 },
  room: { barrels: 24, boxes: { handgun: 3, rifle: 5, sniper: 3, shotgun: 3, grenade: 4, launcher: 2, rocket: 2 } }, keen: { sight: 44, ear: 1.3, call: 20 },
  kit: ['handgun', 'rifle'], hand: 'rifle', starts: [{ at: [-88, 48], from: 'the west', look: [-66, 57], rifle: [-82.4, 52.2] }],
  paths: [[[-34, 63], [-30, 69]], [[38, 58], [43, 63.5]], [[-42, -10], [-47, -4]], [[-10, -78], [-7, -72]], [[30, 3], [26, -4]]],
  stream: BURN, deep: 0.55, ford: [{ x: 12, z: 61, deep: 0.5, reach: [3, 6] }, { x: 5, z: 0, deep: 0.4 }],
  woods: { most: 680, thick: (x, z) => (z > 30 && x < 6 ? 0.19 * smooth(30, 40, z) * smooth(6, -8, x) : z > 18 && z < 44 && x < 40 ? 0.1 : 0.02), clear: 20, start: 5, path: 2.6, low: 13, tries: 12000, log: null, far: 104,
    open: (x, z) => far(x, z, [-34, 65]) < 8.5 || IDLE.some((p) => far(x, z, p) < 5.5) || far(x, z, [40, 59]) < 17 || far(x, z, PASS) < 14 || (x > 8 && x < 26 && z > 46) || (x < 2 && x > -70 && z < 17 && z > -30 && fbm2(x * 0.09 + 4, z * 0.09 + 8, 3) < 0.66) || (z < -34 && fbm2(x * 0.1 + 1, z * 0.1 + 3, 3) < 0.56) },
  boulders: [
    [-58, 66.5, 1.2, 0.6, 0], [-45, 58, 1.3, 2, 3], [-24, 66, 1.2, 1.1, 5], [-21.6, 55.6, 1.3, 3, 1], [-8, 65.6, 1.1, 0.4, 2], [2, 56.4, 1.4, 2.6, 4], [5.4, 67.4, 1.2, 5, 0], [20, 65.4, 1.3, 1.6, 3], [21.6, 54.6, 1.4, 0.2, 5], [28.6, 63.8, 0.9, 4, 1],
    [58.4, 57, 1.3, 1.9, 2], [57.6, 34, 1.4, 3.3, 4], [67.4, 30, 1.2, 0.8, 0], [58.4, 13.4, 1.3, 2.2, 3], [47.6, 3.6, 1.2, 5.1, 1], [10.6, -4.6, 1.2, 1, 5], [0, 5.4, 1.3, 2.9, 2],
    [-12, 3, 1.4, 0.7, 0], [-14.6, -9.4, 1.3, 2.4, 4], [-22, 0.4, 1.2, 4.4, 3], [-27.4, -12.6, 1.4, 1.3, 1], [-32, 4.6, 1.3, 3.7, 5], [-52.6, -9, 1.1, 0.3, 2], [-54, -23.4, 1.4, 2.8, 0], [-70.6, -26, 1.3, 1.7, 3], [-60.6, -37.6, 1.4, 4.9, 4],
    [-67, -51, 1.5, 0.9, 1], [-55, -51.4, 1.3, 3.1, 5], [-46, -64.4, 1.4, 2.1, 2], [-40, -58.6, 1.3, 0.5, 0], [-28.4, -72.4, 1.4, 1.5, 3], [-26, -64.6, 1.2, 5.6, 4], [-15.6, -84, 1.3, 2.5, 1], [6, -72.6, 1.4, 3.9, 5],
  ],
  walls: [
    // The ford: a bothy with its roof gone, and low walls down to the water
    ...home({ x: 42, z: 49.6, wide: 5.4, deep: 4.4, high: 2.4, doors: { s: 3 }, slits: { w: 2.2 }, worn: { n: 0.3, e: 0.5, s: 0.35, w: 0.2 }, turn: 0.1, seed: 3 }), wall([28.6, 64.2], [30, 70.4], [0.9, 1.15, 0.7, 1.1]), wall([32.6, 53.6], [30.6, 49.4], [1.1, 0.7, 1.05]), wall([37.4, 63.6], [41.4, 62.2], [1.05, 0.75]),
    // The farm: two houses, a byre across the road, and what is left of the yard wall
    ...home({ x: 21, z: -9.6, wide: 7, deep: 5, high: 2.5, doors: { s: 2.6 }, slits: { w: 2.4, n: 3.6 }, worn: { n: 0.25, e: 0.5, s: 0.3, w: 0.2 }, seed: 5 }), ...home({ x: 37.4, z: -10.4, wide: 5.6, deep: 7, high: 2.8, gable: 'z', turn: -0.08, doors: { s: 2, w: 3 }, slits: { e: 3.4 }, worn: { n: 0.3, e: 0.25, s: 0.45, w: 0.6 }, seed: 11 }), ...home({ x: 30.4, z: 12.8, wide: 8, deep: 5, high: 2.3, doors: { n: 3.2 }, slits: { e: 2.4, s: 4 }, worn: { n: 0.35, e: 0.3, s: 0.5, w: 0.75 }, turn: 0.06, seed: 8 }),
    wall([18.4, -0.2], [25.6, -0.6], [1.1, 0.8, 1.15, 0.6]), wall([31.6, -0.8], [37.4, 0.2], [0.7, 1.1, 0.9]), wall([43, -0.6], [44.4, -8.6], [1.1, 0.75, 1.15, 0.9]), wall([16.6, -2.4], [15.8, -9], [1, 0.6, 1.1]), wall([19.6, 7.4], [25.4, 8.4], [0.8, 1.1, 0.7]),
    // The moor: a fold, and a bit of dyke beside the road
    wall([-40.6, -14.4], [-34.4, -13.6], [1.1, 0.8, 1.05]), wall([-34.4, -13.6], [-33.8, -19], [1.05, 0.7, 1.1]), wall([-33.8, -19], [-40.2, -19.8], [1.1, 1, 0.65, 1]), wall([-33, -4.2], [-34, 0.2], [0.75, 1.1, 0.9]), wall([-45.6, -4.6], [-44.6, 0], [1, 0.8, 1.1]),
    // The pass: a wall across it with a way through for the road, and a hut
    wall([-15.6, -71.4], [-13.4, -67.6], [1.6, 2.1, 1.2]), wall([-18.4, -76.6], [-19.6, -80.2], [2, 1.5, 1.1]), ...home({ x: 3, z: -79.6, wide: 5, deep: 4, high: 2.4, turn: -0.78, doors: { w: 1.6 }, slits: { s: 2.4 }, worn: { n: 0.3, e: 0.4, s: 0.3, w: 0.35 }, seed: 14 }), wall([-9.6, -73.6], [-5.4, -74.4], [1.1, 0.7, 1.05]),
  ],
  columns: [], litter: [[42, 47, 10, 1.4], [38.6, 50.6, 9, 1.3], [24.6, -12.6, 12, 1.4], [33.6, -8.4, 14, 1.6], [26, 14.4, 14, 1.6], [-36, -21, 8, 1.2], [0, -81.4, 10, 1.3], [-14.6, -73.4, 7, 1], [-19.4, -74.6, 7, 1]].map(([x, z, n, r]) => [...f(x, z), n, r]),
  clearings: [[-30, 71.6, 0.7], [36, 65, 0.6], [43.2, 52.8, 0.6], [19, -9.4, 0.6], [38.6, -8.4, 0.6], [31, 13.4, 0.6], [23.6, 1.6, 0.6], [-37, -16.6, 0.6], [-38.8, -17.4, 0.6], [3.4, -80, 0.6], [-6.6, -75.8, 0.6]].map(([x, z, r]) => [...f(x, z), r]),
  wood(put, tools) {
    const at = (x, z) => { const [u, v] = f(x, z); return { x: u, z: v }; }; leanTo(put, { ...at(-29.6, 71.6), yaw: Math.PI, wide: 3.6, deep: 2.4, gaps: [3, 9], ...tools }); logPile(put, { ...at(-41.4, 68), yaw: 0.5, n: 5, rows: 3, ...tools }); logPile(put, { ...at(-26, 58), yaw: 1.3, n: 4, rows: 3, ...tools }); logPile(put, { ...at(-39.4, 57.6), yaw: -0.3, n: 4, rows: 2, ...tools });
    leanTo(put, { ...at(37, -2.6), yaw: 0.05, wide: 3, deep: 2, gaps: [6], ...tools }); logPile(put, { ...at(33.6, 53.8), yaw: 1.2, n: 4, rows: 2, ...tools });
  },
  /** Brick gateposts and what is left of the wall beside them, where the road comes into the farm; a barrier and a shelter at the ford. */
  built(put, tools) {
    for (const [x, z] of [[17, -0.7], [17.4, 5.5]]) { put('bricks', f(x, z), { size: [0.51, 1.53, 0.51], whole: true, on: f(x, z), up: -0.12, moss: 0.3 }); put('block', f(x, z), { size: [0.64, 0.12, 0.64], on: f(x, z), up: 1.41, moss: 0.5, worn: 0.3 }); }
    put('bricks', f(16.9, -1.95), { yaw: Math.PI / 2, size: [1.785, 1.36, 0.24], sink: 0.1, seed: 4, moss: 0.4 }); put('bricks', f(17.9, 7), { yaw: Math.PI / 2 + 0.12, size: [2.295, 1.36, 0.24], sink: 0.1, seed: 7, moss: 0.4 });
    hedgehogs(put, f(49, 49.6), f(50.6, 58.8), 2, tools); put('block', f(46.4, 51), { yaw: 0.5, size: [1.7, 0.85, 0.62], sink: 0.08 }); shelter(put, { x: 49.6 - SITE.x, z: 63.4 - SITE.z, yaw: -1.2 });
  },
  bushes: { gorse: 70, bramble: 36 },
  hearths: [f(-33, 69), f(28.6, -4.4)],
  // Nobody is about but those at the posts. at, to: where he stands, and what he walks to and from. face: which way he looks
  spots: [], count: [0, 0], shelves: [], supplies: [], loot: [], perch: { stop: 3, beat: [[-58.4, 3.4], [-56.6, 5.6]] },
  stops: [
    { name: 'The wood', line: 'Up the road, among the pines', at: WOOD, men: [3, 4], back: [[[-104, 41], [-84, 50], [-62, 58]], [[-66, 74], [-54, 70]]],
      posts: [{ at: [-36, 67], to: [-31, 66] }, { at: [-43.6, 65], to: [-42, 59.6] }, { at: [-26.6, 61], to: [-27, 67] }, { at: [-38, 55.6] }, { at: [-30.6, 69.6], stays: true, face: -1.8 }],
      shelves: [[-30.4, 72.2, Math.PI], [-28.6, 72, Math.PI], [-39.6, 66.2, 2], [-27.6, 57.2, 0.4]], supplies: ['rifle', 'shotgun', 'grenade'], loot: ['shotgun'], hides: [[-32.6, 71.2, 0.8], [-37.4, 69.4, 2.2]] },
    { name: 'The ford', line: 'Over the river', at: FORD, tube: 0, men: [4, 5], back: [[[-22, 60], [-6, 61], [16, 61]], [[60, 76], [50, 71]]],
      posts: [{ at: [31.4, 66.6], stays: true, face: -1.6 }, { at: [33.6, 51.4], stays: true, face: -1.5 }, { at: [39.6, 54.6], to: [33, 60.6] }, { at: [47, 57], to: [41, 59.6] }, { at: [38.8, 65], face: -1.4 }],
      shelves: [[36, 65, -0.3], [43.2, 52.8, 0.1], [40.4, 64.2, -0.4], [35, 52.2, 1.2]], supplies: ['rifle', 'launcher', 'handgun', 'grenade'], loot: ['launcher'], hides: [[42.4, 49.2, 0.6], [34.8, 63.4, 2.4]] },
    { name: 'The farm', line: 'Round the hill to the farm', at: FARM, men: [4, 5], back: [[[63, 40], [62, 26], [53, 13]], [[60, -16], [48, -10]]],
      posts: [{ at: [26, -2.6], to: [20.6, -2.8] }, { at: [34.4, -2.8], stays: true, face: 1.2 }, { at: [28.4, 9], to: [23, 6] }, { at: [38.6, 9.4], stays: true, face: 0.9 }, { at: [41, -4], to: [41.4, -8] }, { at: [30, 14], stays: true, face: 1.6 }, { at: [19, -5.8], to: [27.6, -7] }],
      shelves: [[19, -9.4, 1.5], [38.6, -8.4, 3], [31, 13.4, 3], [23.6, -1.8, 3.1], [35.6, -4.2, 0.1]], supplies: ['rifle', 'sniper', 'shotgun', 'grenade'], loot: ['sniper'], hides: [[22.4, -8.4, 0.7], [36.4, -11.6, 1.9], [33.2, 12, 2.6]] },
    { name: 'The moor', line: 'West, over the open moor', at: MOOR, tube: 1, men: [4, 5], back: [[[-6, -2], [-16, -4], [-28, -7]], [[-30, 26], [-36, 12]]],
      posts: [{ at: [-37.4, -12.2], stays: true, face: 1.5 }, { at: [-35.6, -1.8], stays: true, face: 1.6 }, { at: [-46.4, -14], to: [-39, -7] }, { at: [-46.6, -2.4], stays: true, face: 1.5 }, { at: [-51, -11.6], to: [-45, -8] }],
      shelves: [[-37, -16.6, 0.1], [-38.8, -17.4, 1.6], [-46.8, -3.4, 1.5], [-47.8, 1.8, 2.4]], supplies: ['rifle', 'rocket', 'handgun', 'sniper'], loot: ['rocket'], hides: [[-36, -17.6, 0.5], [-43.4, -2, 2.8]] },
    { name: 'The pass', line: 'Up the hill, into the pass', at: PASS, tube: 2, men: [5, 5], back: [[[-52, -57], [-36, -65], [-24, -70]]],
      posts: [{ at: [-13.2, -71.4], stays: true, face: -1.2 }, { at: [-16.8, -79], stays: true, face: -1 }, { at: [-6.6, -76.4], to: [-11.6, -76] }, { at: [-1.6, -76.6], stays: true, face: -1.1 }, { at: [-5, -86], to: [-9, -82.6] }, { at: [3.4, -79], stays: true, face: -1.2 }],
      shelves: [[3.4, -80.4, 0.8], [-6.6, -72.6, 3.1], [-12, -69, 1.9], [-3.6, -86.6, 0.8]], supplies: ['rifle', 'grenade', 'shotgun', 'rocket'], loot: ['launcher'], hides: [[2.2, -78.6, 0.4], [-8.4, -75.4, 1.6]] },
  ],
  lots: [pair(46.6, 61.8, 0.4), pair(36.4, 48, 1.4), pair(22.6, -5.8, 2), pair(40.4, -3, 0.8), pair(34.4, 9.2, 2.6), pair(-48.4, 3.4, 1.1), pair(-37, -21.4, 0.2), pair(-1.6, -73, 1.9), pair(-9, -86, 0.9), pair(-44, 70.4, 2.2)], drumLots: [5, 7],
  entries: [[[-104, 41], [-84, 50]], [[10, -106], [2, -90]]],
  /** What others have left behind, in the world: see maps/finds.js. */
  finds: [['wreck', -58, 52, 0.95], ['camp', -10, 72, 2.9], ['trench', -20, -14, 1.4], ['drop', 72, 22, -1.2], ['camp', -76, -46, 1.3]],
});
