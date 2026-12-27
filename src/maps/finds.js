// Places where somebody was before him, and what they may have left there: guns and ammunition, dealt out afresh for each run. A map says where (its `finds`: [[kind, x, z, yaw], …], in the world).
// What they look like is in assets/finds.js.
import { clamp, lerp, noise3, rng, smooth } from '../kit/noise.js';

export const BOXES = ['handgun', 'rifle', 'sniper', 'shotgun', 'grenade', 'launcher', 'rocket'];

/** How the trench runs, [across, forward], from one end to the other; how deep it is, how wide its floor, to either side of the middle, and how far its walls lean out, m. */
export const RUN = [[-4.9, 0.5], [-1.5, -0.45], [1.5, 0.45], [4.9, -0.4]], DEEP = 1.12, FLOOR = 0.66, WALL = 0.36;
/** How far a point is from the middle of the trench, and whether it is in front of it. */
function offRun(u, v) { let d = Infinity, side = 1; for (let i = 1; i < RUN.length; i++) { const [ax, az] = RUN[i - 1], [bx, bz] = RUN[i], dx = bx - ax, dz = bz - az, t = clamp(((u - ax) * dx + (v - az) * dz) / (dx * dx + dz * dz)), n = Math.hypot(u - ax - dx * t, v - az - dz * t); if (n < d) { d = n; side = v > az + dz * t ? 1 : -1; } } return [d, side]; }

/**
 * r: how far out nothing else grows or lies, m. level: how flat it is made, and from how far out: [flat to, as it was from]. worn: how bare it is trodden, and how far out; along: from the trench, that is, and not from the middle.
 * dig(u, v): how much higher or lower the ground is there. gun, box: where there is room for a gun and for a box of ammunition, [across, forward, yaw], before it is turned. suits: which guns one might come across there, the likeliest more than once.
 */
export const FINDS = {
  camp: { name: 'Abandoned camp', r: 4.9, level: [3.4, 7.5], worn: [0.86, 1.6, 3.8], gun: [[1.35, 1.75, 0.5], [-1.2, 1.95, 2.2]], box: [[-0.55, -2.25, 0.2], [2.95, 0.55, -1.2]], suits: ['rifle', 'ak', 'shotgun', 'mk14', 'ak'] },
  wreck: { name: 'Burnt-out jeep', r: 4.4, level: [2.2, 6], worn: [0.9, 1.5, 3.6], gun: [[1.75, -0.9, 0.7], [-1.7, 0.3, 2.6]], box: [[0.55, -2.55, 0.35], [-1.75, -1.35, 1.8]], suits: ['m249', 'rpk', 'rifle', 'launcher', 'm249'],
    dig(u, v) { const d = Math.hypot(u + 1.9, v - 2.6); return 0.14 * Math.exp(-(((d - 1.5) / 0.5) ** 2)) - 0.5 * (1 - smooth(0.2, 1.4, d)); } }, // what did for it
  trench: { name: 'Old trench', r: 6.6, level: [5, 9.5], worn: [1.5, 1.5, 2.5], along: true, gun: [[-0.2, 0.05, 1.5], [-3.1, 0.1, 1.2]], box: [[2.55, 0.28, 0.1], [-2.2, -0.12, -0.35]], suits: ['sniper', 'svd', 'rpk', 'mk14', 'launcher'],
    dig(u, v) { const [d, side] = offRun(u, v), on = smooth(5, 3.3, Math.abs(u)); return on * ((side > 0 ? 0.36 : 0.12) * Math.exp(-(((d - 1.7) / 0.5) ** 2)) - DEEP * (1 - smooth(FLOOR, FLOOR + WALL, d))); } },
  drop: { name: 'Supply drop', r: 4.2, level: [2.6, 6], worn: [0.55, 0.8, 2.6], gun: [[1.15, 0.95, 0.5]], box: [[0.1, 1.2, 0.15], [1.3, -0.35, -1.3]], suits: ['m249', 'rocket', 'launcher', 'sniper'] },
};
/** From one's own place to the world. */
export const placed = ({ x, z, yaw }, u, v) => { const c = Math.cos(yaw), s = Math.sin(yaw); return [x + c * u + s * v, z - s * u + c * v]; };
/** The land with these in it. h(x, z): how it lies without. Returns { height(x, z), worn(x, z): 0 to 1, and more than that where it has been dug and is earth however steep }. */
export function settled(finds, h) {
  const all = finds.map((f) => ({ ...f, ...FINDS[f.kind], h: h(f.x, f.z), c: Math.cos(f.yaw), s: Math.sin(f.yaw) })), own = (f, x, z) => { x -= f.x; z -= f.z; return [f.c * x - f.s * z, f.s * x + f.c * z]; };
  return {
    height(x, z) { let y = h(x, z); for (const f of all) { const d = Math.hypot(x - f.x, z - f.z); if (d < f.level[1]) { y = lerp(y, f.h + (y - f.h) * 0.12, 1 - smooth(...f.level, d)); if (f.dig) y += f.dig(...own(f, x, z)); } } return y; },
    worn(x, z) { let k = 0; for (const f of all) { const d = Math.hypot(x - f.x, z - f.z) + (noise3(x * 0.9, 0, z * 0.9) - 0.5) * 1.6; const far = f.along ? offRun(...own(f, x, z))[0] + d - Math.hypot(x - f.x, z - f.z) : d; if (d < f.r) k = Math.max(k, f.worn[0] * (1 - smooth(f.worn[1], f.worn[2], far))); } return k; },
  };
}

/** Which boxes go with a gun. */
const FOR = { rifle: 'rifle', ak: 'rifle', rpk: 'rifle', m249: 'rifle', sniper: 'sniper', svd: 'sniper', mk14: 'sniper', shotgun: 'shotgun', launcher: 'launcher', rocket: 'rocket' };
/** What lies in them this time: { boxes, left }, as in a plan. Not everything everywhere: a gun in about half of them and a box in most, but always one of each somewhere, and no two boxes alike. dry: ammunition is short. */
export function dealt(finds, seed, dry = false) {
  const r = rng(seed * 6007 + 29), one = (l) => l[Math.floor(r() * l.length)], boxes = [], left = [], sure = [Math.floor(r() * finds.length), Math.floor(r() * finds.length)];
  finds.forEach((f, i) => {
    const { gun, box, suits } = FINDS[f.kind], put = ([u, v, yaw]) => { const [x, z] = placed(f, u, v); return { x, z, yaw: f.yaw + yaw + (r() - 0.5) * 0.5 }; }, free = suits.filter((id) => left.every((g) => g.id !== id)), id = one(free.length ? free : suits), has = r() < 0.5 || i === sure[0], at = [one(gun), one(box)];
    if (has) left.push({ id, ...put(at[0]) }); const likes = has && r() < 0.6 ? FOR[id] : one(['rifle', 'rifle', 'shotgun', 'grenade', 'grenade', 'sniper', 'launcher', 'handgun']), kind = boxes.some((b) => b.kind === likes) ? BOXES.find((k) => k !== 'rocket' && boxes.every((b) => b.kind !== k)) : likes;
    if (r() < (dry ? 0.35 : 0.7) || i === sure[1]) boxes.push({ kind, ...put(at[1]) });
  });
  return { boxes, left };
}
