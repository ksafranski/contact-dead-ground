// Sculpts one body part off the main thread and returns its raw buffers.
import * as trooper from './trooper.parts.js';
import * as mech from './mech.parts.js';
import * as raider from './raider.parts.js';
import * as officer from './officer.parts.js';
import { sculpt, union } from '../kit/sdf.js';
import { slim, shown, packed } from '../kit/slim.js';

const BODIES = { trooper, mech, raider, officer };
/**
 * coarse: how many times larger the cells are than for the full model. slims: how far to slim it, once for each lighter model wanted (kit/slim.js); without any it comes as it is.
 * close: the materials of a part he sees right in front of him, which keep their full detail in play, and are slimmed by no more than nobody could see.
 */
self.onmessage = ({ data: { body, i, coarse = 1, slims } }) => {
  const p = BODIES[body].PARTS[i], layers = p.fn(), occluder = union(...Object.values(layers)), move = [];
  const out = Object.entries(layers).map(([mat, f]) => {
    const near = coarse < 2 && p.close?.includes(mat), g = sculpt(f, { ...p, cell: p.cell * (near ? 1 : coarse), occluder, name: `${p.bone}/${mat}` }), whole = Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, [a.array, a.itemSize]])), index = Uint32Array.from(g.index.array);
    const src = { pos: g.attributes.position.array, nor: g.attributes.normal.array, bake: g.attributes.aBake.array, index }, others = Object.entries(layers).filter(([m]) => m !== mat).map(([, h]) => h), cover = others.length && union(...others);
    const forms = slims ? slims.map((s, k) => { const fine = near && !k ? { most: 0.0002, bend: 0.1, tone: 0.12 } : s, idx = slim(src, fine.most, fine); return packed(whole, cover ? shown(src, idx, cover) : idx); }) : [{ attrs: whole, index }];
    for (const { attrs, index } of forms) { for (const [a] of Object.values(attrs)) move.push(a.buffer); move.push(index.buffer); }
    return { mat, forms };
  });
  self.postMessage({ i, out }, [...new Set(move)]);
};
