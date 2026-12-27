// The highland range: a ruined outpost on a ridge, with a burn running past below it. The workshop's own field, and what Take the Ridge is fought over.
import { makePlace } from './place.js';

export const RANGE = {
  id: 'range', name: 'Highland range',
  /** The middle of the part drawn in fine detail, which reaches 62 m each way. */
  mid: [12, -26],
  /**
   * The lie of the land. shift: where in the noise it is cut from, in pairs: the big hills, the bumps on them, the rim. rolling, bumps, rim: how high each of those is, m.
   * open: how far from the origin it is flat, and full height from. track: an old track running north and south past the origin. shape(h, x, z): a last say over each height, before the site is leveled.
   */
  land: { shift: [40.2, 11.7, 7, 3, 90, 0], rolling: 44, bumps: 6.5, rim: 24, open: [3, 46], track: true, shape: null },
  /** Where the buildings stand, which way they face (toward the start), how far out the ground is level, and how far it is trodden bare. */
  site: { x: 26, z: -53, yaw: Math.atan2(-26, 53), level: 10, fade: 19, worn: [7.5, 12.5] },
  /** Worn paths, [x, z]. */
  paths: [[[1, -5.5], [6, -6], [13, -7.5], [22, -14], [29, -18.5], [32, -24], [31, -31], [26.5, -37], [22, -41.5], [22.6, -46]]],
  /** Where one sets out from: [x, z]. */
  starts: [{ at: [0, 0] }],

  /** The stream, [x, z, half width], downhill all the way; how deep it is, m; where the path crosses, and it runs shallow. */
  stream: [[52, 3, 0.5], [45, -1, 0.7], [37, -3.2, 0.8], [30, -5.2, 0.9], [24, -8.6, 1.0], [18.4, -10.6, 1.35], [13, -11.6, 1.15], [8, -12.6, 1.2], [3.6, -15.4, 1.25], [0.2, -19.2, 1.3], [-2.4, -23, 1.6], [-1, -27, 2.4]],
  deep: 0.42, ford: { x: 18.4, z: -10.9 },
  /** Still water at the end of it: the middle, how wide each way, and how high it stands. */
  pool: { x: 1, z: -29.2, rx: 9.6, rz: 6.6, level: -1.72 },

  /** Woods: how many trees, how thick (more is thicker), the middle, how near the site they come, and one stretch kept open so the site can be seen from the start. */
  woods: { most: 330, thick: 0, clear: 21, view: true, log: [2.5, 15] },
  /** Boulders set by hand: [x, z, size, yaw, which]. */
  boulders: [[-2.7, -1.9, 1.15, 0.6, 0], [-1.75, -2.75, 0.55, 2, 1], [-3.6, -0.7, 0.42, 4, 2], [3.9, -3.4, 0.8, 1.1, 3], [4.7, -2.7, 0.35, 5, 1], [-1.45, 1.35, 0.17, 0.3, 2], [1.95, 1.5, 0.2, 2.2, 0], [-5.5, -7.5, 2.1, 1.4, 4], [8.5, -9.5, 2.5, 3.4, 5], [-9.5, 2.5, 1.2, 2.4, 3]],

  // From here on in camp coordinates
  /** Walls. tops: heights along the wall, evenly spaced. slits: windows, metres along. doors: [from, to] in metres, open to the sky. */
  walls: [
    { a: [-7.5, 6], b: [-1.3, 6], tops: [3.6, 2.9, 2.6, 1.6, 2.4, 3.3, 2.7], slits: [2.1] },
    { a: [1.3, 6], b: [7.5, 6], tops: [2.7, 3.0, 2.2, 1.1, 0.7, 0.8, 1.5] },
    { a: [7.5, 6], b: [7.5, -6], tops: [1.5, 1.2, 0.7, 0, 0, 0.8, 1.7, 2.7, 3.2] },
    { a: [7.5, -6], b: [-7.5, -6], tops: [3.2, 3.5, 3.7, 2.9, 1.9, 1.1, 0, 0, 1.3, 3.1, 4.6, 5.3], slits: [2.6] },
    { a: [-7.5, -6], b: [-7.5, 6], tops: [5.3, 4.9, 4.1, 2.6, 1.2, 0.9, 1.7, 3, 3.6], slits: [2.6, 9.6] },
    { a: [-3.9, -6], b: [-3.9, -2.1], tops: [4.6, 4.2, 3.1, 2.3] },
    { a: [-3.9, -2.1], b: [-7.5, -2.1], tops: [2.3, 2.7, 3.4, 4.1], doors: [[0.75, 2.5]] },
    { a: [1.2, -1.6], b: [5, -1.6], tops: [0.7, 1.4, 2.0, 1.5, 0.6] },
  ],
  /** Columns, [x, z, how much of it stands]; the arch over the gate: where, half its width, and how high it springs from; drums lying where they fell, [x, z, yaw]. */
  columns: [[-2.7, 3, 2.7], [2.7, 3, 1.0], [-2.7, 0, 0.55], [5.2, 1.6, 1.9]], gate: { z: 6, r: 1.3, spring: 2.05 },
  drums: [[-1.4, -1.2, 0.5], [-0.75, -1.65, 0.8], [3.9, 3.9, 2.1]],
  /** Fallen stones: [x, z, how many, how far spread]. */
  litter: [[7.9, 1.2, 34, 1.7], [-1, -6.3, 34, 1.7], [-7.9, -0.3, 22, 1.4], [6, 6.5, 22, 1.4], [-4.6, 6.6, 14, 1.2], [3, -1.2, 14, 1.3], [-5.6, -4, 14, 1.4], [-2.7, 0.4, 10, 0.9], [0, 0, 26, 8]],
  /** The raiders' colors: the foot of the mast, and how far above the ground that is. */
  mast: [-7.2, -5.7, 6.6],

  /** Boxes of ammunition: [kind, x, z, which way it faces]. No rubble lies there. */
  stores: [
    ['shotgun', -5.3, 6.62, 0.06], // outside, left of the gate
    ['handgun', -6.9, 4.25, Math.PI / 2 + 0.1], // inside, to the west
    ['shotgun', 3.2, -1.02, -0.05], // behind the low wall
    ['rifle', 6.84, -4.3, -Math.PI / 2 - 0.12], // in the far corner
    ['grenade', -6.62, -5.4, 0.1], // in the tower room
  ],
  /** Fuel drums: where, which way each is turned, and whether it is lying down. */
  barrels: [
    [3.15, 6.74, 0.4], [3.8, 6.86, 2.6], // by the wall, right of the gate
    [6.3, 3.9, 1.2], [6.55, 3.25, 4], // inside, the low wall
    [2.6, -5.1, 0.2], [3.23, -5.2, 3.1], [2.98, -4.6, 5], // against the back wall
    [8.45, -1.55, 2.2], [8.5, -0.9, 5.5], // outside, to the east
    [-6.6, 1.3, 0.9], // inside, to the west
    [-4.2, 8.5, 0.7, { lying: true }], // rolled away from the gate
  ],
  /** Who is there. beat: the points he walks between; he starts at the first. hold: how far off he likes to fight, m. */
  posts: [
    { weapon: 'shotgun', skin: '#a8785c', beat: [[-2.3, 7.9], [3.4, 8.1]], hold: 10 },
    { weapon: 'launcher', skin: '#6f4a35', beat: [[3.6, 0.6]], hold: 17 },
    { weapon: 'ak', skin: '#c09075', beat: [[9.3, 3.6], [9.2, -4.4]], hold: 14 },
    { weapon: 'shotgun', skin: '#8d6047', beat: [[-0.4, -3.6], [5.6, -4.2]], hold: 9 },
    { weapon: 'shotgun', skin: '#b58468', beat: [[-5.7, 3.6], [-5.6, -0.6]], hold: 11 },
  ],

  // And in the world's
  /** More boxes, on the way: beside the path, just over the stream. */
  boxes: [['launcher', 20.95, -17.3, 0.5], ['rifle', 21.65, -17.5, 0.72], ['sniper', 2.96, -6.45, 6.04]],
  /** Guns somebody has left lying: [gun, x, z, which way it points]. */
  left: [['launcher', 20.35, -16.55, 2.2], ['sniper', 2.86, -5.84, 4.04], ['mk14', 1.6, -5.1, 3.7], ['m249', 0.5, -6.6, 4.4]],
};
export const range = makePlace(RANGE);
