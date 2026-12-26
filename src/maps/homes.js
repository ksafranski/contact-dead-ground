// Houses that have seen better days, as walls for a map. Camp coordinates, as in the maps.
/**
 * Four walls round a middle. wide, deep: outside, across and front to back; turn: radians. high: how much of it still stands at most, m. gable: which two ends come to a point ('x', 'z' or null).
 * doors, slits: { n, e, s, w: metres along that wall }. door: how wide a doorway is. worn: how knocked about each side is, 0 to 1, by the same letters. seed: one house is not like the next.
 */
export function house({ x, z, wide = 6.4, deep = 5, turn = 0, high = 2.5, gable = 'x', doors = {}, door = 1.6, slits = {}, worn = {}, seed = 1 }) {
  const c = Math.cos(turn), s = Math.sin(turn), w = wide / 2, d = deep / 2, to = (u, v) => [x + c * u + s * v, z - s * u + c * v], corner = { nw: to(-w, -d), ne: to(w, -d), se: to(w, d), sw: to(-w, d) }, rough = (i) => 0.5 + 0.5 * Math.sin(seed * 12.9 + i * 4.7) * Math.cos(seed * 3.1 + i * 1.9);
  const wall = (side, a, b, long, k0) => {
    const n = Math.max(5, Math.round(long / 0.95)), gone = worn[side] ?? 0.25, peak = (gable === 'x' && (side === 'e' || side === 'w')) || (gable === 'z' && (side === 'n' || side === 's'));
    const tops = Array.from({ length: n }, (_, i) => { const u = i / (n - 1), full = high + (peak ? (1 - Math.abs(u - 0.5) * 2) * long * 0.3 : 0), bite = gone * (0.35 + 1.1 * rough(k0 + i)) * (0.4 + 0.6 * Math.sin(u * Math.PI)); return Math.max(gone > 0.75 && bite > 0.8 ? 0 : 0.4, Math.round(full * (1 - Math.min(0.95, bite)) * 20) / 20); });
    const at = doors[side], slit = slits[side]; return { a, b, tops, ...(at === undefined ? null : { doors: [[at, at + door]] }), ...(slit === undefined ? null : { slits: [slit].flat() }) };
  };
  return [wall('n', corner.nw, corner.ne, wide, 0), wall('e', corner.ne, corner.se, deep, 11), wall('s', corner.se, corner.sw, wide, 23), wall('w', corner.sw, corner.nw, deep, 37)];
}
/** Walls that stand by themselves, away from the level ground of the site: all of these are built up from the lowest place under them. */
export function grounded(walls) { const foot = walls.flatMap(({ a, b }) => [0, 0.25, 0.5, 0.75, 1].map((k) => a.map((v, i) => v + (b[i] - v) * k))); return walls.map((w) => ({ ...w, foot })); }
/** Places along a line, evenly apart: for a row of drums, say. */
export const row = (a, b, n) => Array.from({ length: n }, (_, i) => a.map((v, k) => v + ((b[k] - v) * i) / Math.max(1, n - 1)));
