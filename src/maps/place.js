// What a map is made of. Each map is a file of its own beside this one, saying how its land lies, where the water runs, which walls stand, and who and what is about.
// The builders in ../assets take it from there. range.js is the plainest example, and names every part.
import { clamp } from '../kit/noise.js';

const TURN = Math.PI * 2;
/** Fills in what a map leaves out, and adds the ways between its own coordinates and the world's. */
export function makePlace(recipe) {
  const p = { boulders: [], columns: [], drums: [], litter: [], stores: [], boxes: [], left: [], barrels: [], posts: [], gate: null, pool: null, ford: null, mast: null, cells: 70, haze: 1, ...recipe }, { site, paths } = p, cs = Math.cos(site.yaw), sn = Math.sin(site.yaw);
  // A map laid out afresh for each run still has something to show when it is only looked at
  if (p.shelves && !recipe.stores) p.stores = p.shelves.slice(0, p.supplies.length).map(([x, z, yaw], i) => [p.supplies[i], x, z, yaw]);
  if (p.lots && !recipe.barrels) p.barrels = [...(p.always ?? []), ...p.lots.slice(0, p.drumLots[0])].flat();
  if (p.spots && !recipe.posts) p.posts = p.spots.slice(0, 6).map((s, i) => ({ weapon: ['handgun', 'shotgun', 'handgun', 'launcher', 'shotgun', 'handgun'][i], skin: '#a8785c', beat: s.beat, hold: s.hold }));
  return Object.assign(p, {
    /** Camp coordinates (x across, z toward the gate, from the middle of the site) to the world and back. */
    fromCamp: (x, z) => [site.x + cs * x + sn * z, site.z - sn * x + cs * z],
    toCamp: (x, z) => { x -= site.x; z -= site.z; return [cs * x - sn * z, sn * x + cs * z]; },
    /** How far a point is from the nearest path, m. */
    offPath(x, z) { let d = Infinity; for (const path of paths) for (let i = 1; i < path.length; i++) { const [ax, az] = path[i - 1], [bx, bz] = path[i], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return d; },
    /** Which way it is from one point to another, as people's headings go. */
    toward: (from, to) => (Math.atan2(to[0] - from[0], to[1] - from[1]) + TURN) % TURN,
  });
}
