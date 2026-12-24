// Sculpts one body part off the main thread and returns its raw buffers.
import * as trooper from './trooper.parts.js';
import * as mech from './mech.parts.js';
import * as raider from './raider.parts.js';
import { sculpt, union } from '../kit/sdf.js';

const BODIES = { trooper, mech, raider };
/** close: the materials of a part he sees right in front of him, which keep their full detail in play. */
self.onmessage = ({ data: { body, i, coarse = 1 } }) => {
  const p = BODIES[body].PARTS[i], layers = p.fn(), occluder = union(...Object.values(layers)), move = [];
  const out = Object.entries(layers).map(([mat, f]) => {
    const g = sculpt(f, { ...p, cell: p.cell * (coarse < 2 && p.close?.includes(mat) ? 1 : coarse), occluder, name: `${p.bone}/${mat}` }), attrs = {};
    for (const [k, a] of Object.entries(g.attributes)) { attrs[k] = [a.array, a.itemSize]; move.push(a.array.buffer); }
    const index = Uint32Array.from(g.index.array); move.push(index.buffer);
    return { mat, attrs, index };
  });
  self.postMessage({ i, out }, move);
};
