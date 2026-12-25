// Things put together of steel, iron and concrete, for the maps. put, tools: as `built` in a map is given them (assets/surfaces.js). Camp coordinates.

/** A shelter with an iron roof on steel posts, higher in front, which is its +z side before it is turned by yaw. wide: across; deep: front to back; high: the front posts, m. */
export function shelter(put, { x, z, yaw = 0, wide = 3.4, deep = 2.2, high = 2.35, fall = 0.34, moss = 0.35 }) {
  const c = Math.cos(yaw), s = Math.sin(yaw), at = (u, v) => [x + c * u + s * v, z - s * u + c * v], on = [x, z], H = 0.14, T = 0.12, tilt = Math.atan2(fall, deep), n = Math.max(1, Math.round((wide + 0.3) / 1.84)), long = (deep + 0.7) / Math.cos(tilt);
  for (const [v, h] of [[deep / 2, high], [-deep / 2, high - fall]]) { for (const u of [-wide / 2 + 0.1, wide / 2 - 0.1]) put('beam', at(u, v), { yaw, pitch: Math.PI / 2, size: [h + 0.4, H, T], up: -0.4, on, moss }); put('beam', at(0, v), { yaw, size: [wide + 0.2, H, T], up: h, on, moss }); }
  for (let i = 0; i < n; i++) put('sheet', at((i - (n - 1) / 2) * 1.7633, 0), { yaw, roll: Math.PI / 2 - tilt, size: [1.84, long, 0.03], mid: high - fall / 2 + H + 0.012 + (i % 2) * 0.0025, on, moss, bent: 0 });
}
/** Hedgehogs in a row across [from, to], each turned its own way. */
export function hedgehogs(put, from, to, n, { jit, size = 2.1 }) {
  for (let i = 0; i < n; i++) { const u = n > 1 ? i / (n - 1) : 0.5; put('hedgehog', [from[0] + (to[0] - from[0]) * u + jit(0.3), from[1] + (to[1] - from[1]) * u + jit(0.3)], { yaw: i * 2.1 + jit(0.8), size: [size, size * 0.62, size], moss: 0.15, sink: 0.08, lie: true }); }
}
/** Dragon's teeth: rows of them, set so that nothing drives through. */
export function teeth(put, { x, z, yaw = 0, n = 5, rows = 2, gap = 1.75, jit, r, skip = () => false }) {
  const c = Math.cos(yaw), s = Math.sin(yaw); for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { if (skip(i, j)) continue; const u = (i - (n - 1) / 2 + (j % 2) * 0.5) * gap, v = (j - (rows - 1) / 2) * gap * 0.9; put('tooth', [x + c * u + s * v + jit(0.12), z - s * u + c * v + jit(0.12)], { yaw: yaw + jit(0.16), size: [1.1 + jit(0.08), 0.95 + jit(0.16), 1.1], worn: 0.4 + r() * 0.6, moss: 0.35 + r() * 0.35, sink: 0.14, lie: true }); }
}
