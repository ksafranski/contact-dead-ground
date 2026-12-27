// The Convoy: a forest road along the edge of a thick wood, and four vehicles coming down it. He lies among the trees and picks his moment.
import { lerp, smooth, fbm2 } from '../kit/noise.js';
import { layRoad, makePlace } from './place.js';
import { leanTo, logPile } from './woodwork.js';

const SITE = { x: -7, z: 41, yaw: 0, level: 4, fade: 11, worn: [2.5, 5.5] };
/** Where the road runs: through a gap in the hills to the west, out of the wood, along the edge of it, and away behind the hill to the east. */
const across = (x) => -8 + 3.4 * Math.sin(x * 0.045 + 0.4) + 24 * smooth(-44, -104, x) - 26 * smooth(46, 104, x), ROAD = Array.from({ length: 28 }, (_, i) => [-155 + i * 10, across(-155 + i * 10)]), road = layRoad(ROAD);
const BURN = [[98, -74, 0.7], [70, -58, 0.8], [44, -47, 0.9], [18, -42, 1], [-8, -40.5, 1.05], [-34, -40, 1.1], [-60, -37, 1.2], [-88, -34, 1.3], [-112, -36, 1.3]];
/** Felled patches, with room to see and to throw: [x, how far from the road, how wide]. */
const GLADES = [[-34, 15.4, 4.6], [2, 15.4, 5], [35, 15.4, 4.8]], glade = (x, z, more = 0) => GLADES.some(([a, s, r]) => Math.hypot(x - a, z - across(a) - s) < r + more);
/** From so far along x, and so far off the road (toward the wood), to the camp's own coordinates; and to the world. */
const c = (x, s) => [x - SITE.x, across(x) + s - SITE.z], w = (x, s) => [x, across(x) + s], f = (x, z) => [x - SITE.x, z - SITE.z], dyke = (x0, x1, s, tops) => ({ a: c(x0, s), b: c(x1, s), tops, foot: [c(x0, s), c((x0 + x1) / 2, s), c(x1, s)] }), pair = (x, s, t = 0) => { const [u, v] = c(x, s); return [[u, v, t], [u + 0.62, v + 0.1, t + 2]]; };
const slope = (x) => Math.atan2(across(x - 1) - across(x + 1), 2); // so that things lie along the road

export const convoy = makePlace({
  id: 'convoy', name: 'The Convoy', sort: 'Ambush', goal: 'convoy', mast: null,
  about: 'Four vehicles on a forest road. Stop them before they get past you.', brief: 'A raider convoy is coming down the forest road: a jeep with a machine gun, a truck full of men, a supply truck and, last of all, a fuel truck. It will not stop because you shoot at it. Shoot a driver and his truck runs off the road, or put a grenade into one so that it breaks down: then the rest stop and fight. If they get past you, you have lost. After that burn all four.',
  dares: [['Drop the gunner before he fires', 'gunner'], ['Finish within three minutes', 'brisk'], ['Never lose any health', 'unhurt']], brisk: 180, landmark: null, twists: [null, null, 'fog', 'keg'],
  /** What comes, from the front; how fast, m/s, and how many times that once they are shot at; after how long, s; how far along the road the first has got away, m; and how many ride in the back of the troop truck. */
  convoy: { kinds: ['jeep', 'carrier', 'supply', 'fuel'], speed: 6.2, hurry: 1.25, after: 22, past: 222, riders: [5, 7] },
  road, wide: 1.5, mid: [0, 2], grain: { cell: 0.42, dense: 234 }, span: 180, walk: [0, 4], cells: 300, afoot: 46, plan: 120,
  land: { shift: [44.2, 18.6, 12, 71, 33, 9], rolling: 40, bumps: 5, rim: 34, open: [10, 66], track: false, rock: 'slate',
    shape(h, x, z) {
      const s = z - across(clampX(x)), n = (k, a, b = 0) => fbm2(x * k + a, z * k + b, 3) - 0.5, off = smooth(3, 9, Math.abs(s));
      // Up a bank into the wood, and on uphill; on the other side rough pasture, down to the burn and up the hill beyond it
      let y = 1.25 * smooth(4.6, 9.4, s) + 4.6 * smooth(9, 52, s) - 0.55 * smooth(-3.4, -6, s) - 1.5 * smooth(-10, -30, s) + 9 * smooth(-37, -72, s) + 1.2 * smooth(-70, 30, x);
      y += (2.2 * n(0.055, 17) + 0.9 * n(0.16, 5, 9)) * off + 0.26 * n(0.5, 3) * off; return h + (y - h) * (1 - smooth(84, 124, Math.hypot(x, z)) * (x < 0 ? smooth(7, 30, Math.abs(s)) : 1)); // the hills all round leave a gap for it
    } },
  site: SITE, hours: [7.6, 8.8], hour: 8.2, par: 260, air: { mist: 1.7, low: -4, thin: 0.075 },
  room: { barrels: 16, boxes: { handgun: 1, rifle: 3, sniper: 3, launcher: 3, grenade: 3 } }, keen: { sight: 50, ear: 2.4, call: 34 },
  kit: ['handgun', 'rifle', 'launcher'], hand: 'launcher', starts: [{ at: [-7, 33], from: 'the wood', look: [-5, -8], rifle: [-4.4, 27.6] }],
  paths: [[[-7, 40], [-7, 33], [-4, 26.6], [1, 15.6]], [[-7, 33], [-17, 24], [-26, 14], [-33, 8.6]], [[-4, 26.6], [10, 21], [23, 13.4], [34, 9.4]]],
  stream: BURN, deep: 0.4, ford: [],
  woods: { from: 0, most: 760, pack: 0.7, thick: (x, z) => { const s = z - across(clampX(x)), out = smooth(70, 100, Math.hypot(x, z)); return s > 0 ? 0.4 * smooth(6, 10, s) - 0.34 * out : s > -40 ? 0.015 : 0.03 - 0.02 * out; }, clear: 4.6, start: 2.8, path: 1.7, low: 4, tries: 13000, log: null, far: 88,
    open: (x, z) => { const s = z - across(clampX(x)); return (s > -9 && s < 8.6) || glade(x, z) || (s < 0 && s > -36 && fbm2(x * 0.1 + 4, z * 0.1 + 8, 3) < 0.6); } },
  boulders: [
    // Beside the road, for them, and in among the trees
    ...[[-46, -7.4, 1.3, 0.6, 0], [-33, -8.6, 1.2, 2.2, 3], [-22.4, -7, 1.4, 1.1, 5], [-9, -8.4, 1.1, 3, 1], [3.4, -7.4, 1.4, 0.4, 2], [16, -8.2, 1.2, 2.6, 4], [27.4, -7.2, 1.3, 5, 0], [41, -8, 1.4, 1.6, 3], [54, -7.4, 1.2, 0.2, 5], [-41.6, 7.6, 1.1, 4, 1], [-15.4, 7.8, 1.2, 1.9, 2], [20.6, 7.6, 1.1, 3.3, 4], [48.6, 8, 1.3, 0.8, 0], [-40, 22, 1.4, 2.2, 3], [-10.4, 13.6, 1.3, 5.1, 1], [10.6, 23, 1.3, 1, 5], [27, 24, 1.4, 2.9, 2], [44, 20, 1.2, 0.7, 0], [-24, 27, 1.3, 2.4, 4]].map(([x, s, ...o]) => [...w(x, s), ...o]),
    [-26, -28, 1.5, 4.4, 3], [12, -26, 1.6, 1.3, 1], [34, -31, 1.4, 3.7, 5],
  ],
  // What is left of the old dyke along the edge of the wood
  walls: [dyke(-39.4, -31.6, 10.8, [0.7, 1.1, 0.95, 1.15, 0.6]), dyke(-28.4, -24, 11, [0.9, 1.1, 0.55]), dyke(-3.4, 1.6, 10.6, [0.6, 1.05, 1.15, 0.8]), dyke(4.6, 9, 10.9, [1.1, 0.9, 0.6]), dyke(29.4, 34.4, 10.7, [0.8, 1.15, 1, 0.7]), dyke(37.6, 41.4, 11, [1.1, 0.75, 1])],
  columns: [], litter: [], clearings: [[...f(-10.6, 41.2), 0.7], [...f(-3.6, 42), 0.6], [...c(-34, 14.4), 0.6], [...c(1, 14.6), 0.6], [...c(36.6, 14.8), 0.6]],
  wood(put, tools) {
    const { ground: g, jit } = tools, at = (x, s) => { const [u, v] = c(x, s); return { x: u, z: v }; }; leanTo(put, { x: -10.6 - SITE.x, z: 41.6 - SITE.z, yaw: Math.PI, wide: 3.2, deep: 2.2, gaps: [4], ...tools });
    // Timber waiting beside the road to be fetched, and what has been felled in the glades
    for (const [x, s, n, rows] of [[-28, 6.2, 5, 3], [12.6, 6.3, 5, 4], [44, 6.2, 4, 3], [-4, -6.4, 4, 3], [33.6, -6.6, 5, 3]]) logPile(put, { ...at(x, s), yaw: slope(x), n, rows, ...tools });
    for (const [x, s, yaw, long, r] of [[-37, 15.2, 0.25, 2.3, 0.25], [-30.6, 18.6, -0.5, 2, 0.22], [-1.6, 17.6, 0.3, 2.4, 0.27], [6, 14, -0.2, 2.1, 0.23], [32, 14.4, 0.15, 2.3, 0.26], [39.4, 17.8, -0.45, 2, 0.22]]) { const [u, v] = c(x, s); put({ at: [u, g(u, v) + r * 0.84, v], half: [long, r, r], yaw: slope(x) + yaw, round: true, roll: jit(6), rough: 0.03 }); }
  },
  bushes: { gorse: 40, bramble: 90 }, hearths: [f(-4.6, 39.4)],
  // Nobody is about: they are all on the road (see plan.js)
  spots: [], count: [0, 0], loot: [], perch: null,
  shelves: [[...f(-10.6, 41.4), Math.PI], [...f(-9.2, 41.3), Math.PI - 0.2], [...c(-34, 13.6), 0.2], [...c(1.6, 14.2), 0.1], [...c(36, 14.2), -0.2], [...c(-32.6, 14), 0.5], [...c(37.4, 14.4), 0.1], [...c(3, 14.3), -0.3]], supplies: ['grenade', 'rifle', 'launcher', 'launcher', 'launcher', 'rifle', 'grenade', 'sniper'],
  lots: [pair(-19, 5.6, 0.4), pair(22.6, 5.8, 1.2), pair(-12.4, -5.8, 2), pair(24, -5.9, 0.8), pair(47, -5.7, 2.4), pair(-37, -5.8, 1.6)], drumLots: [1, 2],
  entries: [[w(-72, 0), w(-60, 0)], [w(72, 0), w(60, 0)]],
  /** What others have left behind, in the world: see maps/finds.js. */
  finds: [['wreck', 56, 4, 0.8], ['camp', -88, 2, 0.9], ['trench', -38, -24, 0.1], ['drop', 74, -34, 0.4]],
});
function clampX(x) { return Math.max(-118, Math.min(118, x)); }
