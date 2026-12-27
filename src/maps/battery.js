// Counter-Battery: a wide river with a farm and four old mortars on one side, and four raider howitzers dug in on the other. Tactics: fire, be gone before the answer comes, and shoot the men off their guns from over the water.
import { clamp, smooth, fbm2 } from '../kit/noise.js';
import { makePlace } from './place.js';
import { grounded, house } from './homes.js';
import { shelter } from './steelwork.js';
import { beam, leanTo, logPile } from './woodwork.js';

const SITE = { x: 0, z: 42, yaw: 0, level: 13, fade: 22, worn: [8, 14] };
/** The mortars, from west to east, and the howitzers. */
const TUBES = [[-38, 20.5], [-6, 29], [14, 17.4], [38, 22]], GUNS = [[-44, -43], [-15, -51], [16, -47.4], [45, -41]], face = ([x, z]) => Math.atan2(x * 0.3 - x, 24 - z);
/** The middle of the river, and half its width. */
const RIVER = [[-124, -25, 9], [-92, -15, 9.5], [-60, -5, 10], [-30, -8, 10.4], [-4, -4.6, 10.2], [26, -8, 10.4], [56, -4, 10], [90, -12, 9.5], [124, -22, 9]], WIDE = 10.2;
const FORDS = [[-27, -7.6], [29, -7.7]], HOUSES = [[-15.6, 13.6], [22.6, 13.8]];
/** How far a point is from a line of others, and which side of it: more than 0 to the south. */
const off = (line, x, z) => { let d = Infinity, side = 1; for (let i = 1; i < line.length; i++) { const [ax, az] = line[i - 1], [bx, bz] = line[i], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)), n = Math.hypot(x - ax - dx * t, z - az - dz * t); if (n < d) { d = n; side = z > az + dz * t ? 1 : -1; } } return d * side; };
/** The sunken lane behind the bank, from one mortar to the next. */
const LANE = [[-56, 27], [-44, 24.6], [-33, 25.4], [-20, 26.4], [-10.6, 33], [-1, 33.4], [6, 25], [18.6, 21.6], [28, 21], [33.6, 26.4], [46, 26.8], [58, 31]];
/** From the world to the farm's own coordinates. */
const f = (x, z) => [x - SITE.x, z - SITE.z], F = (list) => list.map(([x, z, ...o]) => [...f(x, z), ...o]), pair = (x, z, t = 0) => [[...f(x, z), t], [...f(x + 0.6, z + 0.14), t + 2]], wall = (a, b, tops) => grounded([{ a: f(...a), b: f(...b), tops }])[0], hump = (x, z, a, b, r) => Math.exp(-((x - a) ** 2 + (z - b) ** 2) / (r * r));
export const battery = makePlace({
  id: 'battery', name: 'Counter-Battery', sort: 'Tactical', goal: 'guns', mast: null,
  about: 'Four old mortars against four howitzers, with a river in between.', brief: 'Four raider howitzers are dug in over the river. On this side there are four old mortars with a few shells each, and a howitzer takes two of them. Smoke gives you away, and so does shooting for long from one place: fire, then move to the next one while they answer. They remember where you have been. There is a sniper rifle on your way in, for the men who work the guns, and a rocket launcher somewhere down by the water.',
  dares: [['Use eight mortar shells or fewer', 'thrift'], ['Finish a howitzer up close, by hand', 'byhand'], ['Be done within seven minutes', 'brisk']], brisk: 420, landmark: null, twists: [null, 'keg', 'sharp', 'bounty'],
  heavy: [...TUBES.map((at) => ({ kind: 'mortar', at, yaw: Math.PI, shells: 5, tough: true })), ...GUNS.map((at) => ({ kind: 'howitzer', at, yaw: face(at), shells: 30, stout: 3.5 }))],
  /** How they work their guns: see game/battery.js. relief: who takes over a gun whose crew is down: so many pairs of men in all, and how long before they set out, s. */
  battery: { every: [14, 19], first: [1.4, 2.8], wide: [12, 9, 7, 5.4, 4.2], lost: 8, recall: true, near: 0, follows: false, forget: 26, weak: 0.62, relief: { pairs: 3, after: [18, 28] } },
  mid: [0, -4], cells: 176, walk: [0, -4], afoot: 60, plan: 30, water: true,
  land: { shift: [44.1, 20.6, 15, 71, 8, 36], rolling: 42, bumps: 5, rim: 32, open: [10, 66], track: false, bank: { of: 'sand', much: 0.62 },
    /** Down from the farm to the river, a bank on either side of it, and up again to where the guns are. Good places to shoot from, east and west. */
    shape(h, x, z) {
      const s = off(RIVER, x, z), d = Math.abs(s), up = s > 0 ? 2.7 * smooth(18, 44, d) + 2.6 * hump(x, z, 52, 38, 11) + 2.4 * hump(x, z, -51, 36, 10) : 3.8 * smooth(16, 41, d);
      const low = -0.006 * x + 1.15 * smooth(WIDE - 0.4, WIDE + 4.4 + 5 * Math.max(...FORDS.map(([a]) => 1 - smooth(3, 8, Math.abs(x - a)))), d) + up + (fbm2(x * 0.055 + 3, z * 0.055, 3) - 0.5) * 2.4 * smooth(15, 30, d) + (fbm2(x * 0.5, z * 0.5, 2) - 0.5) * 0.2 - (s > 12 && s < 50 ? 0.7 * (1 - smooth(0.8, 2.7, Math.abs(off(LANE, x, z)))) : 0);
      return h + (low - h) * Math.max((1 - smooth(56, 84, Math.abs(x))) * (1 - smooth(58, 80, Math.abs(z + 2))), 1 - smooth(20, 46, d));
    } },
  site: SITE, hours: [10.2, 13.4], hour: 11.4, par: 480, air: { mist: 0.75, low: -2, thin: 0.05 },
  room: { barrels: 22, boxes: { handgun: 1, rifle: 3, sniper: 3, shotgun: 2, grenade: 3, rocket: 1 } }, keen: { sight: 42, ear: 1.5, call: 20, forget: 16 },
  starts: [{ at: [0.6, 60], from: 'the south', rifle: [1.6, 54.4] }, { at: [-30, 50], from: 'the west', rifle: [-26.4, 46.2] }, { at: [31, 51], from: 'the east', rifle: [27.4, 47] }],
  paths: [[[1, 78], [0.6, 60], [0.8, 44], [-1, 33.4]], LANE, [[-20, 26.4], [-26, 16], [-27, 5], [-27, -20], [-31, -34], [-41, -39]], [[28, 21], [29.4, 12], [29, 4], [29, -20], [33, -32], [42, -37]], [[-31, -34], [-17, -45.6]], [[33, -32], [18, -42.4]]],
  stream: RIVER, deep: 1, ford: FORDS.map(([x, z]) => ({ x, z, deep: 0.34, reach: [8.4, 14], stones: [] })),
  /** Bars of gravel: one in the middle of the west ford, and a long one out in the river. */
  isles: [{ x: -27.4, z: -8.6, rx: 4.4, rz: 2.8, high: 0.34 }, { x: 5, z: -6.4, rx: 8.4, rz: 2.7, high: 0.52 }],
  woods: { most: 430, thick: 0.05, clear: 17, start: 7, path: 3, low: 10, tries: 8000, log: null, /** Clear along the river and in front of the guns, so that both sides see across. A few stands of trees to come up by. */ open: (x, z) => { const s = off(RIVER, x, z), d = Math.abs(s); return d < 14.5 || [...GUNS, ...TUBES, ...HOUSES].some(([a, b]) => Math.hypot(x - a, z - b) < 10) || (Math.abs(x) < 60 && (s < 0 ? z > -56 && fbm2(x * 0.07 + 13, z * 0.07 + 2, 3) < 0.66 : z < 58 && fbm2(x * 0.07 + 5, z * 0.07 + 9, 3) < 0.585)); } },
  bushes: { gorse: 20, bramble: 22 }, bare: (x, z) => HOUSES.some(([a, b]) => Math.hypot(x - a, z - b) < 4.6),
  grounds: HOUSES.map((at) => ({ at, level: 4.4, fade: 8 })),
  boulders: [[-45, 11, 1.2, 0.6, 0], [-31.6, 9.6, 0.9, 2, 3], [3, 9.4, 1.1, 1, 2], [35.4, 9.2, 1.2, 5, 1], [47, 15, 1.4, 2.2, 5], [-52, 30, 1.3, 1.1, 2], [55, 34, 1.3, 0.4, 4], [-23.4, 14.6, 0.8, 0.9, 1], [21.4, 8.6, 0.9, 3.3, 0], [-39, -21.6, 1.3, 2.2, 5], [-18.4, -21, 1.2, 0.4, 4], [6.4, -21.6, 1.3, 1.7, 0], [22, -22.4, 1.1, 2.9, 3], [41.6, -21, 1.2, 0.3, 1], [-52, -33, 1.4, 3.1, 0], [-27, -45, 1.3, 1.4, 3], [-3, -42, 1.4, 4.2, 2], [27.4, -44, 1.3, 2.8, 5], [35, -48, 1.2, 0.9, 1], [54, -34, 1.3, 3.6, 4], [-6, -57, 1.4, 1.2, 0], [-1.4, -7, 0.62, 2.1, 2], [8.8, -5.8, 0.5, 0.8, 4], [-30, -8, 0.45, 1.9, 1]],
  walls: [
    // The farm
    ...house({ x: -7, z: 1, wide: 7, deep: 5, high: 2.5, doors: { e: 2 }, slits: { n: 2.4, s: 4 }, worn: { n: 0.2, e: 0.3, s: 0.4, w: 0.2 }, seed: 5 }), ...house({ x: 9, z: 0.4, wide: 5.4, deep: 7, high: 2.7, gable: 'z', turn: 0.12, doors: { w: 3 }, slits: { n: 2.6 }, worn: { n: 0.25, e: 0.6, s: 0.5, w: 0.3 }, seed: 9 }),
    // The ferryman's house, and a byre: both with a window on the river
    ...grounded(house({ x: HOUSES[0][0], z: HOUSES[0][1] - 42, wide: 6.2, deep: 4.6, high: 2.5, turn: 0.05, doors: { s: 2.3 }, slits: { n: [1.7, 4.4], w: 2 }, worn: { n: 0.12, e: 0.35, s: 0.3, w: 0.2 }, seed: 6 })), ...grounded(house({ x: HOUSES[1][0], z: HOUSES[1][1] - 42, wide: 5.2, deep: 4.4, high: 2.2, turn: -0.08, doors: { s: 1.8 }, slits: { n: 2.6, e: 2 }, worn: { n: 0.15, e: 0.3, s: 0.55, w: 0.3 }, seed: 12 })),
    // Along the bank, with gaps where the paths go down to the water
    wall([-49, 15.4], [-41, 14.2], [0.9, 1.15, 1.2, 0.8, 1.1, 1.05]), wall([-37.6, 13.6], [-31.4, 13.4], [1.1, 1.2, 0.6, 1.15, 0.9]), wall([-9.4, 12.4], [-2.6, 11.8], [1.2, 0.8, 1.15, 1.1, 0.5]), wall([1.4, 11.8], [8.6, 12.4], [0.6, 1.1, 1.2, 1, 1.15, 0.8]), wall([11.4, 12.4], [17.4, 12.2], [1.15, 1.2, 0.7, 1.1]), wall([33, 13], [44.6, 13.6], [0.9, 1.2, 1.1, 0.6, 1.15, 1.2, 0.9, 1.05]),
    // Fields behind the lane
    wall([-32, 31], [-19, 32], [0.9, 1.1, 0.6, 1, 1.15, 0.8]), wall([-46, 31.4], [-38, 30.4], [1.1, 0.7, 1.15, 0.9]), wall([14.4, 28.4], [24.8, 27.6], [0.7, 1.15, 1, 0.8, 1.1]), wall([40.6, 32.6], [49, 32.4], [1.1, 1.2, 0.8, 1.1]),
    // The far bank
    wall([-38.4, -24.6], [-31, -24.2], [1.1, 1.2, 0.7, 1.05, 1.15]), wall([-14.4, -24.4], [-6, -25.2], [1.15, 0.8, 1.2, 1.1, 0.6]), wall([8.4, -26], [17, -25.4], [1.2, 1.05, 0.6, 1.15, 1.2]), wall([33, -24.8], [41.4, -24], [0.9, 1.2, 1.1, 0.7, 1.15]), wall([-25.6, -36.4], [-19, -38], [1.1, 0.7, 1.2, 0.9]), wall([22, -36.2], [29, -37.4], [1.15, 1.1, 0.6, 1.2]), wall([-6.2, -34.4], [2.4, -34.8], [1.2, 0.9, 1.15, 0.6, 1.1]),
  ],
  columns: [], litter: F([[-3.2, 43, 14, 1.6], [6, 43.6, 14, 1.6], [-7, 46.4, 10, 1.2], [-13.6, 17, 14, 1.4], [-19.8, 12.4, 10, 1.1], [23.4, 17.2, 14, 1.4], [26.4, 13, 10, 1.1]]),
  clearings: F([[-9, 42.6, 0.6], [8.6, 44, 0.6], [2.6, 48.4, 0.6], [-13.8, 12.8, 0.6], [-17.4, 14.4, 0.6], [23.6, 13, 0.6], [21.4, 14.6, 0.6], [-34.6, 15.4, 0.6], [-43, 16.4, 0.6], [-6.4, 14.4, 0.6], [5.6, 14.4, 0.6], [36.6, 15, 0.6], [41, 15.6, 0.6], [-1.4, 27, 0.6], [32.4, 18.4, 0.6]]),
  wood(put, tools) {
    const { ground, jit } = tools, at = (x, z) => { const [u, v] = f(x, z); return { x: u, z: v }; }; leanTo(put, { x: -4, z: 6.6, yaw: Math.PI, wide: 3.2, deep: 2.2, gaps: [4, 10], ...tools }); logPile(put, { x: 13.6, z: 3.6, yaw: 1.4, n: 4, rows: 3, ...tools }); logPile(put, { ...at(-10, 21.4), yaw: 0.2, n: 4, rows: 3, ...tools }); logPile(put, { ...at(47.4, 20), yaw: 1.1, n: 4, rows: 2, ...tools }); logPile(put, { ...at(-23, -30), yaw: 0.3, n: 4, rows: 3, ...tools }); logPile(put, { ...at(38, -31.4), yaw: -0.4, n: 4, rows: 2, ...tools }); leanTo(put, { ...at(1, -50.6), yaw: 0.1, wide: 3.4, deep: 2.2, gaps: [5], ...tools });
    // The ferry stage: its posts still stand in the water, and a rail or two between them
    const posts = []; for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const [u, v] = f(-16.4 + s * 0.95 + jit(0.08), 7.2 - i * 1.7 + jit(0.1)), high = 0.75 + (i === 2 && s > 0 ? 0.1 : 0.55) + Math.abs(jit(0.25)); posts.push(put({ at: [u, ground(u, v) + high - 0.45, v], half: [high, 0.085, 0.085], pitch: Math.PI / 2 + jit(0.1), yaw: jit(3), round: true, rough: 0.03 })); }
    for (const [i, k, h] of [[0, 2, 0.1], [1, 3, 0.05], [2, 3, 0.16]]) { const a = f(-16.4 + (i % 2 ? 0.95 : -0.95), 7.2 - Math.floor(i / 2) * 1.7), b = f(-16.4 + (k % 2 ? 0.95 : -0.95), 7.2 - Math.floor(k / 2) * 1.7), y = Math.max(ground(...a), ground(...b)) + 0.72 + h; beam(put, [a[0], y, a[1]], [b[0], y - 0.04, b[1]], 0.05, 0.09, { on: [posts[i], posts[k]], rough: 0.06 }); }
    // Driftwood, bedded in the gravel the way that lies
    for (const [x, z, yaw, l, r] of [[3.4, -6.3, 0.1, 1.5, 0.13], [6.4, -6.9, -0.25, 1.0, 0.09], [-26.2, -8.4, 0.3, 1.1, 0.1]]) { const [u, v] = f(x, z), c = Math.cos(yaw) * l * 0.9, s = Math.sin(yaw) * l * 0.9, one = ground(u - c, v + s), two = ground(u + c, v - s); put({ at: [u, (ground(u, v) + (one + two) / 2) / 2 + r * 0.45, v], half: [l, r, r], yaw, pitch: Math.atan2(two - one, l * 1.8), round: true, roll: jit(6), rough: 0.05 }); }
  },
  /** Iron roofs on posts, by the lane: something overhead while they look for him. */
  built(put) { for (const [x, z] of F([[-23.6, 29.2], [9.6, 31.4]])) shelter(put, { x, z, yaw: Math.PI }); },
  /** Along the far bank, and between the guns. Those who work the guns are put there besides: see plan.js. */
  spots: [[-35, -22.4], [-22.4, -26.6], [-10, -22.6], [2.4, -27], [12.4, -23], [24, -27], [37, -22.2], [-29.4, -39.6], [-1.4, -37.4], [26, -39.6]].map(([x, z], i) => ({ beat: F([[x, z], [x + (i % 2 ? 5.4 : -4.4), z + (i % 3) * 1.4 - 1.2]]), hold: 15 })),
  count: [4, 5], more: [4, 5], perch: { beat: F([[-4.4, -36.2], [-1.6, -36.4]]), hold: 80 },
  lots: [pair(-40, -47.4, 0.4), pair(-19.6, -55, 1.2), pair(20.6, -51.4, 2), pair(49.4, -44.6, 0.7), pair(-10.6, -54.4, 2.4), pair(11.4, -51, 1), pair(4.6, 45.6, 0.6), pair(-19.8, 17.8, 2), pair(26.8, 16.8, 0.3)], drumLots: [5, 7],
  shelves: F([[-9, 42.6, 1.5], [8.6, 44, 3], [2.6, 48.4, 0.2], [-13.8, 12.8, 0.1], [-17.4, 14.4, 1.6], [23.6, 13, 0.1], [21.4, 14.6, 1.5], [-34.6, 15.4, 3.1], [-43, 16.4, 3.1], [-6.4, 14.4, 3.1], [5.6, 14.4, 3], [36.6, 15, 3.1], [41, 15.6, 3.2]]), supplies: ['rifle', 'sniper', 'grenade', 'rifle', 'rocket', 'grenade', 'sniper', 'shotgun', 'rifle', 'handgun', 'grenade'],
  /** Where a rocket launcher may lie, and a grenade launcher: all of them down by the water. */
  loot: ['rocket', 'launcher'], hides: F([[-16.6, 12.6, 0.6], [22.4, 12.8, 2], [-45.4, 13, 1.2], [6.6, -5.6, 0.4], [40.4, 11.8, 2.6], [-6, 9.6, 0.9]]),
  /** Over the river by either ford. */
  entries: [[[-44, -66], [-33, -36], [-27, -20], [-27, 5], [-22, 22]], [[-8, -68], [-24, -42], [-27, -20], [-27, 5], [-12, 26]], [[48, -64], [35, -34], [29, -20], [29, 4], [24, 21]], [[10, -68], [24, -40], [29, -20], [29, 4], [34, 24]]],
  /** What others have left behind, in the world: see maps/finds.js. */
  finds: [['camp', 60, 14, 2.4], ['wreck', -56, 14, 0.9], ['trench', 4, -44, -0.05]],
});
