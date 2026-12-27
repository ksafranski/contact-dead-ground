// What a map is made of. Each map is a file of its own beside this one, saying how its land lies, where the water runs, which walls stand, and who and what is about.
// The builders in ../assets take it from there. range.js is the plainest example, and names every part.
import { CatmullRomCurve3, Vector3 } from 'three';
import { clamp } from '../kit/noise.js';
import { BOXES, FINDS } from './finds.js';

const TURN = Math.PI * 2, LOT = 8, REACH = 14; // LOT: the road is looked up by squares this big. REACH: and only this near to it, m
/** A road through these points, [[x, z], …]: { line: [{ x, z }] every 0.8 m, long (m), off(x, z): { d, k } how far a place is from the middle of it, m, and how far along the line that is, or null when it is nowhere near }. */
export function layRoad(points) {
  const curve = new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, 0, z)), false, 'centripetal'), long = curve.getLength(), line = curve.getSpacedPoints(Math.round(long / 0.8)).map(({ x, z }) => ({ x, z })), lots = new Map(), key = (x, z) => `${Math.floor(x / LOT)},${Math.floor(z / LOT)}`, out = { d: 0, k: 0 };
  line.forEach(({ x, z }, i) => { for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) { const k = key(x + u * LOT, z + v * LOT); if (!lots.has(k)) lots.set(k, []); lots.get(k).push(i); } });
  return { line, long, off(x, z) {
    const near = lots.get(key(x, z)); if (!near) return null; let best = REACH * REACH, at = -1; for (const i of near) { const dx = x - line[i].x, dz = z - line[i].z, d = dx * dx + dz * dz; if (d < best) { best = d; at = i; } } if (at < 0) return null;
    const a = line[Math.max(0, at - 1)], b = line[Math.min(line.length - 1, at + 1)], dx = b.x - a.x, dz = b.z - a.z, long = Math.hypot(dx, dz), t = ((x - line[at].x) * dx + (z - line[at].z) * dz) / long; out.d = Math.abs((x - line[at].x) * dz - (z - line[at].z) * dx) / long; if (at === 0 || at === line.length - 1) out.d = Math.sqrt(best); out.k = clamp(at + t / 0.8, 0, line.length - 1); return out;
  } };
}
/** Fills in what a map leaves out, and adds the ways between its own coordinates and the world's. */
export function makePlace(recipe) {
  const p = { boulders: [], columns: [], drums: [], litter: [], stores: [], boxes: [], left: [], barrels: [], posts: [], gate: null, pool: null, ford: null, mast: null, heavy: [], loot: ['launcher'], twists: null, cells: 70, haze: 1, road: null, cars: [], grounds: [], finds: [], ...recipe }, { site, paths } = p, cs = Math.cos(site.yaw), sn = Math.sin(site.yaw);
  if (Array.isArray(p.road)) p.road = layRoad(p.road);
  // Nothing grows and no stones lie where a heavy weapon is dug in
  if (p.heavy.length) { const own = p.bare; p.bare = (x, z) => p.heavy.some(({ at }) => Math.hypot(x - at[0], z - at[1]) < 4.6) || !!own?.(x, z); }
  if (p.cars.length) { const own = p.bare; p.bare = (x, z) => p.cars.some(({ at }) => Math.hypot(x - at[0], z - at[1]) < 3.4) || !!own?.(x, z); }
  // What others have left behind (assets/finds.js): [kind, x, z, yaw]. No tree or stone in it either, and room for what is found there: at most one box of a kind more
  p.finds = p.finds.map((f) => (Array.isArray(f) ? { kind: f[0], x: f[1], z: f[2], yaw: f[3] } : f));
  if (p.finds.length) { const own = p.bare; p.bare = (x, z) => p.finds.some((f) => Math.hypot(x - f.x, z - f.z) < FINDS[f.kind].r) || !!own?.(x, z); if (p.room) p.room = { ...p.room, boxes: Object.fromEntries(BOXES.map((k) => [k, (p.room.boxes[k] ?? 0) + 1])) }; }
  // A map laid out afresh for each run still has something to show when it is only looked at
  if (p.shelves && !recipe.stores) p.stores = p.shelves.slice(0, p.supplies.length).map(([x, z, yaw], i) => [p.supplies[i], x, z, yaw]);
  if (p.lots && !recipe.barrels) p.barrels = [...(p.always ?? []), ...p.lots.slice(0, p.drumLots[0])].flat();
  if (p.spots && !recipe.posts) p.posts = p.spots.slice(0, 6).map((s, i) => ({ weapon: ['ak', 'shotgun', 'makarov', 'launcher', 'shotgun', 'ak'][i], skin: '#a8785c', beat: s.beat, hold: s.hold }));
  return Object.assign(p, {
    /** Camp coordinates (x across, z toward the gate, from the middle of the site) to the world and back. */
    fromCamp: (x, z) => [site.x + cs * x + sn * z, site.z - sn * x + cs * z],
    toCamp: (x, z) => { x -= site.x; z -= site.z; return [cs * x - sn * z, sn * x + cs * z]; },
    /** How far a point is from the nearest path, m. */
    offPath(x, z) { let d = Infinity; for (const path of paths) for (let i = 1; i < path.length; i++) { const [ax, az] = path[i - 1], [bx, bz] = path[i], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t)); } if (p.road) { const r = p.road.off(x, z); if (r) d = Math.min(d, Math.max(0, r.d - (p.wide ?? 1.1))); } return d; },
    /** Which way it is from one point to another, as people's headings go. */
    toward: (from, to) => (Math.atan2(to[0] - from[0], to[1] - from[1]) + TURN) % TURN,
  });
}
