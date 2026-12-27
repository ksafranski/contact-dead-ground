// Take the Ridge: the highland range, with more ways to come at it, and all that may change from one run to the next.
import { RANGE } from './range.js';
import { makePlace } from './place.js';

export const ridge = makePlace({
  ...RANGE, id: 'ridge', name: 'Take the Ridge', sort: 'Capture', goal: 'flag', mast: null,
  /** For the first screen. */
  about: 'Clear the ruins, raise your flag, and hold them when more come.', brief: 'Raiders hold the ruins on the ridge. Drive them out, raise the flag in the courtyard, then beat off whoever comes to take it back.',
  dares: [['Win without firing a gun', 'noguns'], ['Bring down the tower', 'tower'], ['Raise the flag within three minutes', 'fast']],
  /** Where the flagpole stands, camp coordinates; and the part of the ruins that is called the tower. */
  flag: [0.35, 1.9], landmark: { name: 'tower', x: -7, z: -5.6, r: 3.2, above: 1.6 },
  hours: [7.2, 10.4], hour: 8.4, par: 330, room: { barrels: 26, boxes: { handgun: 2, rifle: 3, sniper: 2, shotgun: 3, grenade: 3, launcher: 1 } },
  /** Clear of rubble, whatever is put there: [x, z, r]. */
  clearings: [[0.35, 1.9, 0.7], [6.9, 0.6, 0.6], [-3.1, -5.35, 0.6], [0.4, -2.1, 0.6], [8.3, -5.2, 0.6], [-8.35, -4.6, 0.55], [-8.4, -3.9, 0.5], [-1.9, -5.2, 0.5], [-1.3, -5.15, 0.5], [8.35, 4.6, 0.5], [-5.2, -5.35, 0.5], [6.5, -5.2, 0.6], [-6.2, -3.3, 0.6]],
  /** Ways in. at: where he starts; rifle: where a sniper rifle lies, a few steps ahead of him; box: ammunition on the way from there, [x, z, yaw], in the world. */
  starts: [{ at: [0, 0], from: 'the south', rifle: [2.86, -5.84], box: [20.95, -17.3, 0.5] }, { at: [68, -22], from: 'the east', rifle: [63.55, -26.03], box: [50.8, -34.1, 0.6] }, { at: [-23, -66.4], from: 'the west', rifle: [-14.45, -63.6], box: [2, -58, 1.4] }, { at: [50, -104], from: 'the north', rifle: [47.87, -99.48], box: [38, -82, 0.3] }],
  paths: [...RANGE.paths, [[68, -22], [60, -30], [49, -36], [41, -44], [35, -50]], [[-22, -66], [-10, -62], [3, -57], [13, -57]], [[50, -104], [44, -92], [37, -80], [32, -68], [30, -63]]],
  /** Where they may be. The first point of each round is where he starts. */
  spots: [
    { beat: [[-2.3, 7.9], [3.4, 8.1]], hold: 10 }, { beat: [[3.6, 0.6]], hold: 17 }, { beat: [[9.3, 3.6], [9.2, -4.4]], hold: 14 }, { beat: [[-0.4, -3.6], [5.6, -4.2]], hold: 9 }, { beat: [[-5.7, 3.6], [-5.6, -0.6]], hold: 11 },
    { beat: [[-9.4, 4], [-9.5, -4]], hold: 12 }, { beat: [[-4, -8], [5, -8.2]], hold: 13 }, { beat: [[6.4, 4.3], [3.7, 4.8]], hold: 10 }, { beat: [[-6, -3.4]], hold: 9 }, { beat: [[-0.6, 3.9], [-0.2, -1.2]], hold: 10 },
    { beat: [[13.2, 6.6], [6.5, 9.6]], hold: 15 }, { beat: [[-8.9, 6.4], [-5.9, 9.3]], hold: 15 }, { beat: [[9.5, -7.7], [5.1, -11]], hold: 15 }, { beat: [[-8.4, -6.9], [-4.5, -10.2]], hold: 15 },
  ],
  count: [7, 10], more: [3, 4], perch: { beat: [[1.6, -8.6], [-1.6, -8.8]], hold: 40 },
  /** Fuel drums, in lots that go up together: [x, z, yaw, { lying }]. */
  lots: [
    [[3.15, 6.74, 0.4], [3.8, 6.86, 2.6]], [[6.3, 3.9, 1.2], [6.55, 3.25, 4]], [[2.6, -5.1, 0.2], [3.23, -5.2, 3.1], [2.98, -4.6, 5]], [[8.45, -1.55, 2.2], [8.5, -0.9, 5.5]], [[-6.6, 1.3, 0.9]], [[-4.2, 8.5, 0.7, { lying: true }]],
    [[-8.35, -4.6, 1], [-8.4, -3.95, 3]], [[-1.9, -5.2, 2], [-1.27, -5.15, 4]], [[8.35, 4.6, 0.3]], [[-5.2, -5.35, 1.4]], [[-9.2, 6.4, 2.4], [-9.5, 5.5, 0.6]],
  ], drumLots: [5, 7],
  /** Where boxes of ammunition may be: [x, z, which way it faces]. */
  shelves: [[-5.3, 6.62, 0.06], [-6.9, 4.25, 1.67], [3.2, -1.02, -0.05], [6.84, -4.3, -1.69], [-6.62, -5.4, 0.1], [6.9, 0.6, -1.6], [-3.1, -5.35, 0.05], [0.4, -2.1, 3.1], [8.3, -5.2, 1.5]],
  supplies: ['handgun', 'shotgun', 'rifle', 'grenade', 'rifle', 'grenade', 'shotgun', 'sniper'],
  /** Where the launcher may be hidden. */
  hides: [[-6.2, -3.3, 1], [6.5, -5.2, 2.2], [0.2, -8.6, 0.4], [10.4, 1.4, 1.2], [-9.8, 0.8, 2.6], [5.4, 9.4, 0.7]],
  /** Where more of them come from, in the world, and the way they come. */
  entries: [[[8, -98], [15.9, -80.4], [19.2, -71]], [[78, -60], [59.6, -57.4], [44.1, -55.1]], [[-24, -78], [-6, -68], [9.2, -60.6]], [[61.1, -12.8], [47.9, -25.7], [36, -36]]],
  /** What others have left behind, in the world: see maps/finds.js. */
  finds: [['camp', -14, -12, 0.6], ['wreck', 26, 2, 2.2], ['trench', 60, -46, -1.77]],
});
