// Hold the Crossing: a mill and a broken bridge on a wide river, early in the morning. They come over the water, in waves.
import { clamp, smooth, fbm2 } from '../kit/noise.js';
import { makePlace } from './place.js';
import { beam, wheel } from './woodwork.js';

const SITE = { x: 0, z: 14, yaw: Math.PI, level: 8, fade: 12, worn: [6, 11] };
/** Everything here is written in camp coordinates: x across, the river away to -z, him with his back to +z. */
const w = (x, z) => [SITE.x - x, SITE.z - z], W = (list) => list.map(([x, z]) => w(x, z));
const BED = [[-118, -46, 3.4], [-88, -33, 3.5], [-60, -20.5, 3.6], [-38, -12.6, 3.6], [-21, -10.7, 3.8], [-9, -11.4, 3.6], [0.5, -12.5, 3.6], [12, -13.9, 3.7], [23, -13.7, 3.9], [40, -10.2, 3.7], [62, -6.4, 3.7], [88, -13, 3.8], [118, -31, 3.8]], RIVER = BED.map(([x, z, r]) => [...w(x, z), r]);
/** How far from the middle of the river. */
const offRiver = (x, z) => { let d = Infinity; for (let i = 1; i < RIVER.length; i++) { const [ax, az] = RIVER[i - 1], [bx, bz] = RIVER[i], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return d; };
/** The middle of the river, straight across from x. */
const midst = (x) => { const i = BED.findIndex(([a], n) => n && a >= x), [a, b] = [BED[i - 1], BED[i]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); };
/** Where the bridge runs, how many spans it has, and how long each is. */
const BRIDGE = { x: 0.5, from: -6.4, spans: 5, long: 2.44, wide: 3.15 };

/** How n of them come on in a broad line: each has his own way, straight ahead of him out of the wood, down the bank and into the water; from there he looks for his own. Whoever has the bridge in front of him takes that. spans: [[from, to], …], the stretches of the river they come at. */
function abreast(n, spans, r) {
  const all = spans.reduce((s, [a, b]) => s + b - a, 0), jit = (k) => (r() - 0.5) * k;
  return Array.from({ length: n }, (_, i) => { let u = ((i + 0.5 + jit(0.4)) / n) * all; const [a] = spans.find(([a, b]) => (u <= b - a ? true : ((u -= b - a), false))), x = a + u, c = midst(x), far = [[x * 1.12, -53 + jit(5)], [x * 1.04, -37]]; return W(Math.abs(x - BRIDGE.x) < 2.5 ? [...far, [0.6, -22.4], [0.5, -4.6]] : [...far, [x, c - 5.6], [x, c]]); });
}
/** The same way, d to one side. */
const beside = (way, d) => { const [a, b] = [way[0], way.at(-1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return way.map(([x, z], i) => { const k = d * (i === way.length - 1 ? 0.6 : 1); return [x - (dz / l) * k, z + (dx / l) * k]; }); };

export const crossing = makePlace({
  id: 'crossing', name: 'Hold the Crossing', sort: 'Defence', goal: 'waves', mast: null,
  about: 'Keep the bridge and the mill through five waves.', brief: 'They want the crossing. Hold the mill and the bridge while they come over the river, five times. Walls that go stay gone. On either side of the ruins there is a heavy machine gun with 300 rounds. A rocket launcher lies close to where you start, and its box is filled up again after every wave.',
  dares: [['Bring down the bridge', 'tower'], ['Hit three of them with your gun', 'butts'], ['Never lose any health', 'unhurt']], landmark: { name: 'bridge', x: BRIDGE.x, z: -12.5, r: 6.4, above: 0.05 },
  mid: w(0, -8), cells: 104, plan: 34, water: true,
  /** A machine gun on either side of the ruins, each over a ford, with the bridge in reach. */
  heavy: [{ kind: 'machinegun', at: w(-17.2, -5.3), yaw: 0, shells: 300, tough: true }, { kind: 'machinegun', at: w(17.2, -4), yaw: 0, shells: 300, tough: true }],
  land: { shift: [12.6, 33.1, 21, 14, 40, 8], rolling: 46, bumps: 6, rim: 30, open: [6, 60], track: false, bank: { of: 'sand', much: 0.72 },
    /** Level meadows along the river, and the bed it has cut in them. */
    shape(h, x, z) { const d = offRiver(x, z), meadow = 0.011 * x + (fbm2(x * 0.06, z * 0.06, 3) - 0.5) * 1.1 * smooth(9, 26, d) + (fbm2(x * 0.6, z * 0.6, 2) - 0.5) * 0.16; return h + (meadow - h) * (1 - smooth(20, 46, d)) - 0.6 * (1 - smooth(3.9, 6.6, d)); } },
  site: SITE, hours: [6.7, 7.5], hour: 7.1, par: 420, air: { mist: 4.2, low: -1.2, thin: 0.16 },
  room: { barrels: 24, boxes: { handgun: 2, rifle: 3, sniper: 2, shotgun: 3, grenade: 3, launcher: 1, rocket: 1 } },
  /** rifle, rocket: where a sniper rifle and a rocket launcher lie, each with its box, in his view as he starts. */
  starts: [{ at: w(1.5, 1.5), from: 'the yard', rifle: [2.39, 16.39], rocket: w(-2.9, -0.4) }, { at: w(-8.6, 3.4), from: 'the mill', rifle: [3.02, 12.81], rocket: w(-3.2, 4.4) }, { at: w(14.4, -4.4), from: 'the east bank', rifle: [-7.53, 17.03], rocket: w(8.9, -2.8) }],
  paths: [W([[-46, 34], [-28, 20], [-13, 10.5], [-3, 7.8], [0.5, 1], [0.5, -6.5]]), W([[0.5, -18.6], [2, -28], [6, -40], [14, -62]]), W([[-9, 9], [-18, 1.5], [-21, -5.4]]), W([[-21, -16], [-19, -24], [-8, -33], [2, -36]]), W([[3, 5], [14, 0], [21, -5], [23, -8.4]]), W([[23, -19], [20, -28], [8, -38]]), W([[15.4, -4.5], [11, -3.6], [6, -2.4]])],
  stream: RIVER, deep: 0.8, ford: [[-21, -10.7], [23, -13.7]].map(([x, z], i) => { const [a, b] = w(x, z); return { x: a, z: b, deep: 0.42, reach: [3.4, 7], stones: [[-3.1, 0.3, 0.42], [-2.2, -0.2, 0.4], [-1.25, 0.15, 0.46], [-0.35, -0.12, 0.4], [0.55, 0.2, 0.43], [1.5, -0.15, 0.4], [2.45, 0.12, 0.45], [3.3, -0.1, 0.4]].map(([p, o, s]) => [i ? -p : p, o, s]) }; }),
  woods: { most: 460, thick: 0.045, clear: 14, start: 6, path: 3.4, low: 9, tries: 7000, log: null, /** Kept clear, so that he can see them come. */ open: (x, z) => { const [u, v] = [SITE.x - x, SITE.z - z], d = offRiver(x, z); return d < 6.6 || (Math.abs(u) < 34 && v < -8 && d < 19 + 3 * Math.sin(u * 0.31)) || (Math.abs(u) < 26 && v > -9 && v < 13); } },
  bushes: { bramble: 16 },
  bare: (x, z) => { const u = SITE.x - x, v = SITE.z - z; return Math.abs(u - BRIDGE.x) < 3.4 && v < -4 && v > -21.5; },
  boulders: [[-9.6, -25.4, 1.05, 0.6, 0], [-8.5, -24.6, 0.5, 2, 1], [11.6, -24.8, 1.25, 1.1, 3], [13.1, -24.2, 0.6, 5, 1], [-25.5, -19.6, 0.95, 2.2, 5], [28.4, -23.5, 1.0, 0.4, 2], [3.6, -30.5, 0.85, 3.1, 4], [-14.2, -7.4, 0.8, 0.9, 0], [16.8, -6.6, 0.9, 2.8, 4], [-3.4, -27.6, 0.7, 4.2, 2], [18.4, -29.6, 1.1, 3.4, 5]].map(([x, z, ...o]) => [...w(x, z), ...o]),

  walls: [
    // The mill
    { a: [-12.6, -5.9], b: [-5.4, -5.9], tops: [3.1, 3.6, 4.2, 3.9, 3.4, 2.4, 1.7, 2.6], slits: [1.7, 5.2] },
    { a: [-5.4, -5.9], b: [-5.4, 0.6], tops: [2.6, 2.1, 1.5, 1.2, 1.9, 2.8, 3.3], doors: [[3.1, 4.5]] },
    { a: [-5.4, 0.6], b: [-12.6, 0.6], tops: [3.3, 2.6, 1.3, 0.8, 0, 0, 1.2, 2.3, 3.4] },
    { a: [-12.6, 0.6], b: [-12.6, -5.9], tops: [3.4, 4.3, 4.6, 3.7, 3.0, 3.1], slits: [3.2] },
    { a: [-9.2, -5.9], b: [-9.2, -3.4], tops: [2.8, 1.9, 0.9] },
    // Along the bank, either side of the bridge
    { a: [2.9, -5.6], b: [9.6, -6.6], tops: [1.35, 1.1, 1.15, 0.6, 0, 0.9, 1.2, 1.05] },
    { a: [11.2, -7], b: [16.2, -7.5], tops: [0.9, 1.15, 1.0, 0.5] },
    { a: [-1.9, -5.4], b: [-4, -5.7], tops: [1.3, 0.95, 1.2] },
    // The byre, to the east
    { a: [7.4, -1.6], b: [11.4, -1.6], tops: [1.2, 1.9, 2.4, 2.7], slits: [2.2] },
    { a: [11.4, -1.6], b: [11.4, 2.9], tops: [2.7, 2.2, 1.4, 1.7] },
    { a: [11.4, 2.9], b: [7.4, 2.9], tops: [1.7, 0.9, 0.5, 0] },
    // At his back
    { a: [-6.4, 7], b: [-1.6, 7.7], tops: [0.8, 1.15, 1.05, 0.7] }, { a: [2.6, 7.5], b: [7.2, 6.6], tops: [0.6, 1.1, 1.2, 0.9] },
    // The far side
    { a: [-6.4, -21.4], b: [-2.2, -20.6], tops: [0.7, 1.3, 1.5, 1.1] }, { a: [3.4, -20.6], b: [7.4, -21.6], tops: [1.2, 1.0, 0.4, 0.8] }, { a: [-1.4, -34.6], b: [2.9, -35.2], tops: [0.8, 1.2, 0.9] },
  ],
  columns: [], litter: [[-11.6, 1.5, 24, 1.5], [-4.6, -4, 18, 1.2], [6.2, -5.2, 16, 1.2], [8.2, 3.6, 16, 1.2], [-7.4, 1.5, 14, 1.1], [-4.4, -20.2, 12, 1.1], [5.6, -20.4, 12, 1.1], [-8.2, -2, 16, 1.8], [1.5, 0, 16, 7]],
  clearings: [[-11.7, -4.9, 0.6], [-6.3, -0.4, 0.6], [4.2, -4.6, 0.6], [10.5, -0.7, 0.6], [-3, 6.2, 0.6], [13.2, -6.1, 0.6], [-4.5, 3.6, 0.6], [8.3, 1.9, 0.6], [-4.7, -2.4, 0.6], [6.2, 1.4, 0.6], [-3.2, -0.6, 0.9], [-2.9, 4.4, 0.9], [8.6, -2.7, 0.9]],
  /** The bridge: slabs laid on piers. Two of the spans have lost some of theirs. */
  masonry(put, { any, jit, r }) {
    const { x, from, spans, long, wide } = BRIDGE, C = 0.34, pier = (z, deep, thick) => { for (let c = 0; c < deep; c++) for (let k = -1; k <= 1; k++) put('wall', any(), x + (k * (wide + 0.1)) / 3 + jit(0.03), -(c + 0.5) * C, z + jit(0.03), jit(0.03), [(wide + 0.1) / 3 - 0.01, 1, thick * (1 + c * 0.02)]); };
    for (let i = 0; i <= spans; i++) pier(from - i * long, i && i < spans ? 7 : 3, i && i < spans ? 1.65 : 1.3);
    for (let i = 0; i < spans; i++) for (let k = -1; k <= 1; k++) { if ((i === 1 && k === 1) || (i === 3 && k === -1)) continue; put('deck', any(), x + (k * wide) / 3, C / 2 + jit(0.012), from - (i + 0.5) * long, Math.PI / 2 + jit(0.012), [long - 0.03, 1, wide / 3 / 0.62 - 0.02]); }
    for (const [z, h] of [[from + 0.95, 0], [from - spans * long - 0.95, 0]]) for (let k = -1; k <= 1; k++) put('deck', any(), x + (k * wide) / 3 + jit(0.03), h - 0.01, z + jit(0.05), jit(0.05), [wide / 3 - 0.02, 1, 1.05]);
    // What is left of the parapets
    for (const side of [-1, 1]) for (let s = 0.3; s < spans * long - 0.4;) { const l = 0.55 + r() * 0.45, z = from - s - l / 2, i = Math.floor((s + l / 2) / long), gone = (i === 1 && side > 0) || (i === 3 && side < 0) || Math.sin(s * 1.9 + side * 2.1) > 0.72; if (!gone) for (let c = 0; c < 2 + (r() < 0.3 ? 1 : 0); c++) put('wall', any(), x + side * (wide / 2 - 0.17) + jit(0.02), C + (c + 0.5) * C, z, Math.PI / 2 + jit(0.03), [l - 0.02, 1, 0.52], [0, 0], { crown: c > 0 }); s += l; }
  },
  wood(put, { jit, ground }) {
    wheel(put, { x: -8.9, y: 0.02, z: -7.25, r: 1.95, z1: -5.5, jit });
    // Roof beams the mill has kept, and two that have come down
    beam(put, [-12.5, 3.35, -4.4], [-5.5, 2.2, -4.6], 0.09, 0.11, { rough: 0.05, open: true }); beam(put, [-11.4, ground(-11.4, -0.6) + 0.05, -0.7], [-11.9, 3.7, -5.6], 0.085, 0.1, { rough: 0.16, open: true }); beam(put, [-10.6, ground(-10.6, -2) + 0.1, -2.9], [-6.2, ground(-6.2, -1.6) + 0.16, -1.1], 0.085, 0.1, { rough: 0.2 });
    // A rail at the head of the ford
    for (const [a, b] of [[[-23.4, -4.6], [-23.8, -2.4]], [[25.2, -7.4], [25.9, -5.2]]]) { const p = [a, b].map(([x, z]) => put({ at: [x, ground(x, z) + 0.42, z], half: [0.62, 0.06, 0.06], pitch: Math.PI / 2 + jit(0.12), round: true })), m = (h) => [a, b].map(([x, z]) => [x, ground(x, z) + h + jit(0.1), z]); beam(put, ...m(0.85), 0.045, 0.045, { round: true, on: p, rough: 0.05 }); beam(put, ...m(0.45), 0.045, 0.045, { round: true, on: p, rough: 0.05 }); }
  },

  /** For the workshop: where they may be standing about. */
  spots: [{ beat: [[-3.5, -22.6], [5, -23]], hold: 12 }, { beat: [[-14, -21], [-8, -23]], hold: 14 }, { beat: [[14, -22.5], [9, -25]], hold: 14 }, { beat: [[2.2, -29], [-3, -31]], hold: 16 }, { beat: [[-20, -21], [-24, -24]], hold: 13 }, { beat: [[22, -22], [27, -26]], hold: 13 }, { beat: [[6, -36], [-3, -38]], hold: 17 }, { beat: [[-12, -32], [-18, -30]], hold: 15 }],
  count: [6, 8], perch: { beat: [[-4.5, -40], [-6, -40.5]], hold: 40 },
  lots: [[[-2.6, -19.8, 1], [-3.2, -19.7, 3]], [[4.3, -19.5, 0.4], [4.95, -19.5, 2]], [[-4.6, -2.4, 2], [-4.65, -1.75, 0.5]], [[-22.9, -0.9, 1.2], [-22.5, -0.3, 4]], [[24.3, -3.6, 0.3], [24.8, -3.2, 2.4]], [[6.2, 1.4, 1.1]], [[9.2, -22.4, 0.7, { lying: true }], [10, -22.5, 2]], [[-12.4, -20.4, 2.6], [-12.9, -20, 0.2]], [[-24.6, -16.9, 1.4]], [[26.8, -20.2, 0.9], [26.3, -20.6, 3]], [[0.4, -26.8, 2.2]]], drumLots: [5, 7],
  shelves: [[-11.7, -4.9, 0.1], [-6.3, -0.4, 1.5], [4.2, -4.6, 0.12], [10.5, -0.7, 0.05], [-3, 6.2, 3.1], [13.2, -6.1, 0.1], [-4.5, 3.6, 1.2], [8.3, 1.9, 0.4]], supplies: ['rifle', 'shotgun', 'handgun', 'grenade', 'rifle', 'grenade', 'shotgun', 'sniper'],
  hides: [[-10.2, -5, 0.6], [10.4, 1.9, 2], [-14.2, 1.6, 1.2], [6.6, -22.6, 0.4], [14.4, -6, 2.6], [-5.2, 8.2, 0.7]],
  /** Over the bridge, by either ford, and round behind him by the road. */
  entries: [[[12, -60], [5, -39], [0.6, -22.4], [0.5, -4.6]], [[-34, -54], [-20, -27], [-21, -16.4], [-20.6, -4]], [[40, -54], [21, -29], [23, -19.4], [22.6, -7.4]], [[-52, 33], [-29, 20], [-13, 10.5]], [[48, 26], [28, 10], [15, 1]]].map(W),
  /** Who comes, and which ways: [men, ways, what he is told, the stretches of the river they come at]. In the fourth wave every other one comes round behind him instead. */
  waves({ r, mixed }) {
    const [f, g] = mixed(r, [1, 2]), back = r() < 0.5 ? 3 : 4, more = (list, extra) => (r() < 0.45 ? [...list, extra] : list), man = (weapon, i) => ({ weapon, hold: weapon === 'launcher' ? 19 : 9 + (i % 3) * 3, temper: weapon === 'launcher' ? 'wary' : i % 3 === 0 ? 'bold' : 'steady' });
    return [
      [more(['handgun', 'shotgun', 'handgun'], 'handgun'), [0], 'At the bridge', [[-11, 12]]], [more(['shotgun', 'handgun', 'shotgun', 'handgun'], 'handgun'), [0, f], f === 1 ? 'The bridge, and the west ford' : 'The bridge, and the east ford', [f === 1 ? [-27, 7] : [-6, 28]]], [more(['handgun', 'launcher', 'shotgun', 'handgun', 'handgun'], 'shotgun'), [f, g], 'Both fords', [[-29, -12], [13, 30]]],
      [['shotgun', 'handgun', 'shotgun', 'handgun', 'handgun'], [back, 0], 'Watch your back', [[-9, 10]]], [more(['shotgun', 'handgun', 'launcher', 'shotgun', 'handgun', 'shotgun'], 'handgun'), [0, f, g], 'The last of them', [[-28, 29]]],
    ].map(([men, ways, say, spans]) => {
      const behind = ways[0] > 2 ? this.entries[ways[0]] : null, round = men.filter((_, i) => behind && i % 2 === 0).length, lines = mixed(r, abreast(men.length - round, spans, r)); let k = 0;
      return { men: men.map((id, i) => ({ ...man(id, i), late: r() * 1.4, way: behind && i % 2 === 0 ? beside(behind, (k++ - (round - 1) / 2) * 5) : lines.pop() })), ways, say };
    });
  },
  /** What others have left behind, in the world: see maps/finds.js. */
  finds: [['camp', 48, -2, -1.9], ['wreck', 32, 38, 2.5], ['trench', 18, -16, -0.54]],
});
