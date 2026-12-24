// Makes public/fonts/visor.ttf, the lettering of the helmet display: node scripts/font.mjs
// Every letter is a few straight strokes on a grid 7 high, written as an SVG path. Small letters are the same as capitals. Digits are all as wide as each other.
import { mkdirSync, writeFileSync } from 'node:fs';

const THICK = 1.06, GAP = 1.75, UNIT = 100; // how thick a stroke is, the room between letters (both in grid squares), and font units to a square
const LETTERS = {
  0: 'M1 0H3L4 1V6L3 7H1L0 6V1Z', 1: 'M1.1 1.3L2.6 0V7', 2: 'M0 1L1 0H3L4 1V2.8L0 6V7H4', 3: 'M0 1L1 0H3L4 1V2.5L3 3.5L4 4.5V6L3 7H1L0 6M1.4 3.5H3', 4: 'M3.1 7V0H2.7L0 4.2V5H4.2',
  5: 'M4 0H0V3H3L4 4V6L3 7H1L0 6', 6: 'M3.6 0H1L0 1V6L1 7H3L4 6V4L3 3H0', 7: 'M0 0H4V1.4L1.6 5V7', 8: 'M1 0H3L4 1V2.5L3 3.5L4 4.5V6L3 7H1L0 6V4.5L1 3.5L0 2.5V1ZM1 3.5H3', 9: 'M.4 7H3L4 6V1L3 0H1L0 1V3L1 4H4',
  A: 'M0 7V1L1 0H3L4 1V7M0 4.2H4', B: 'M0 0H3L4 1V2.5L3 3.5L4 4.5V6L3 7H0ZM0 3.5H3', C: 'M4 1L3 0H1L0 1V6L1 7H3L4 6', D: 'M0 0H3L4 1V6L3 7H0Z', E: 'M3.8 0H0V7H3.8M0 3.5H3.1', F: 'M3.8 0H0V7M0 3.5H3.1',
  G: 'M4 1L3 0H1L0 1V6L1 7H3L4 6V3.8H2.3', H: 'M0 0V7M4 0V7M0 3.5H4', I: 'M0 0V7', J: 'M3.4 0V6L2.4 7H1L0 6', K: 'M0 0V7M0 3.5H1L4 .2V0M1 3.5L4 6.8V7', L: 'M0 0V7H3.6', M: 'M0 7V0H.4L2.4 3L4.4 0H4.8V7',
  N: 'M0 7V0H.4L3.6 7H4V0', O: 'M1 0H3L4 1V6L3 7H1L0 6V1Z', P: 'M0 7V0H3L4 1V3.2L3 4.2H0', Q: 'M1 0H3L4 1V6L3 7H1L0 6V1ZM2.4 5.2L4.2 7.2', R: 'M0 7V0H3L4 1V3L3 4H0M2.2 4L4 6.4V7', S: 'M4 1L3 0H1L0 1V2.5L1 3.5H3L4 4.5V6L3 7H1L0 6',
  T: 'M0 0H4M2 0V7', U: 'M0 0V6L1 7H3L4 6V0', V: 'M0 0V3.4L1.8 7H2.2L4 3.4V0', W: 'M0 0V7H.4L2.4 4L4.4 7H4.8V0', X: 'M0 0V.4L4 6.6V7M4 0V.4L0 6.6V7', Y: 'M0 0V1.4L2 3.8L4 1.4V0M2 3.8V7', Z: 'M0 0H4V.8L0 6.2V7H4',
  '.': 'M0 6.95V7', ',': 'M.2 6.8V7L-.2 8', "'": 'M0 0V1.2', '’': 'M0 0V1.2', '+': 'M0 3.5H3.2M1.6 1.9V5.1', '-': 'M0 3.5H2.4', '−': 'M0 3.5H2.4', '(': 'M1 0L0 1V6L1 7', ')': 'M0 0L1 1V6L0 7', '/': 'M0 7L2.4 0', ':': 'M0 1.9V1.95M0 5.5V5.55', '!': 'M0 0V4.6M0 6.95V7', '?': 'M0 1L1 0H3L4 1V2.6L2 4.2V4.8M2 6.95V7',
};

/** An SVG path as lists of points: [{ points, closed }]. Only M, L, H, V and Z are used. */
function strokes(path) {
  const out = []; let x = 0, y = 0, now;
  for (const [, c, rest] of path.matchAll(/([MLHVZ])([^MLHVZ]*)/g)) {
    const n = (rest.match(/-?\d*\.?\d+/g) ?? []).map(Number); if (c === 'Z') { now.closed = true; continue; }
    if (c === 'H') x = n[0]; else if (c === 'V') y = n[0]; else [x, y] = n;
    if (c === 'M') out.push((now = { points: [], closed: false })); now.points.push([x, y]);
  }
  return out;
}
/** One side of a line of points, half a stroke away to the left of the way it runs. Corners meet in a point unless they are too sharp. */
function side(points, closed) {
  const h = THICK / 2, n = points.length, out = [], dir = (i) => { const a = points[(i + n) % n], b = points[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  points.forEach(([x, y], i) => {
    const first = !closed && i === 0, last = !closed && i === n - 1, a = first ? null : dir(i - 1), b = last ? null : dir(i);
    if (first) return out.push([x - b[0] * h + b[1] * h, y - b[1] * h - b[0] * h]); if (last) return out.push([x + a[0] * h + a[1] * h, y + a[1] * h - a[0] * h]);
    const cos = a[0] * b[0] + a[1] * b[1], turn = a[0] * b[1] - a[1] * b[0];
    if (cos < -0.2 && turn > 0) return out.push([x + a[1] * h, y - a[0] * h], [x + b[1] * h, y - b[0] * h]);
    const k = h / (1 + cos); out.push([x + (a[1] + b[1]) * k, y - (a[0] + b[0]) * k]);
  });
  return out;
}
const outline = (path) => strokes(path).flatMap(({ points, closed }) => { const back = [...points].reverse(); return closed ? [side(points, true), side(back, true)] : [[...side(points, false), ...side(back, false)]]; });

// The font file: big-endian tables, as TrueType lays them down
const u8 = (v) => [v & 255], u16 = (v) => [(v >> 8) & 255, v & 255], u32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255], tag = (s) => [...s].map((c) => c.charCodeAt(0)), even = (b, n = 4) => { while (b.length % n) b.push(0); return b; };
const glyphs = [{ name: '', wide: 400, contours: [] }, { name: ' ', wide: 330, contours: [] }];
for (const [name, path] of Object.entries(LETTERS)) {
  const xs = strokes(path).flatMap((s) => s.points.map((p) => p[0])), low = Math.min(...xs), digit = /\d/.test(name), wide = digit ? 4 + GAP : Math.max(...xs) - low + GAP, at = (digit ? GAP / 2 : GAP / 2 - low);
  glyphs.push({ name, wide: Math.round(wide * UNIT), contours: outline(path).map((c) => c.map(([x, y]) => [Math.round((x + at) * UNIT), Math.round((7 - y) * UNIT)])) });
}
const boxOf = (cs) => { const p = cs.flat(); return p.length ? [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))] : [0, 0, 0, 0]; };
const glyf = [], loca = [];
for (const { contours } of glyphs) {
  loca.push(glyf.length); if (!contours.length) continue; const all = contours.flat(); let end = -1, px = 0, py = 0;
  glyf.push(...u16(contours.length), ...boxOf(contours).flatMap(u16), ...contours.flatMap((c) => u16((end += c.length))), ...u16(0), ...all.map((_, i) => (i ? 1 : 0x41)));
  for (const [x] of all) { glyf.push(...u16(x - px)); px = x; } for (const [, y] of all) { glyf.push(...u16(y - py)); py = y; } even(glyf);
}
loca.push(glyf.length);
const box = boxOf(glyphs.flatMap((g) => g.contours)), n = glyphs.length, UP = 800, DOWN = 200, widest = Math.max(...glyphs.map((g) => g.wide));
// Which letter each character code means, in runs of one
const codes = glyphs.flatMap((g, i) => (g.name ? [...new Set([g.name, g.name.toLowerCase()])].map((c) => [c.charCodeAt(0), i]) : [])).sort((a, b) => a[0] - b[0]), runs = [...codes, [0xffff, 0]], half = 2 ** Math.floor(Math.log2(runs.length));
const map = [...u16(4), ...u16(16 + runs.length * 8), ...u16(0), ...u16(runs.length * 2), ...u16(half * 2), ...u16(Math.log2(half)), ...u16((runs.length - half) * 2), ...runs.flatMap(([c]) => u16(c)), ...u16(0), ...runs.flatMap(([c]) => u16(c)), ...runs.flatMap(([c, i]) => u16(c === 0xffff ? 1 : i - c)), ...runs.flatMap(() => u16(0))];
const names = [[1, 'Visor'], [2, 'Regular'], [3, 'Visor 1'], [4, 'Visor'], [5, 'Version 1.0'], [6, 'Visor']], words = names.map(([id, s]) => [id, [...s].flatMap((c) => u16(c.charCodeAt(0)))]); let off = 0;
const tables = {
  'OS/2': [...u16(4), ...u16(450), ...u16(400), ...u16(5), ...u16(0), ...[650, 600, 0, 75, 650, 600, 0, 350, 50, 250].flatMap(u16), ...u16(0), ...Array(10).fill(0), ...u32(1), ...u32(0), ...u32(0), ...u32(0), ...tag('NONE'), ...u16(0x40), ...u16(32), ...u16(0x2019), ...u16(UP), ...u16(-DOWN), ...u16(0), ...u16(900), ...u16(300), ...u32(1), ...u32(0), ...u16(700), ...u16(700), ...u16(0), ...u16(32), ...u16(1)],
  cmap: [...u16(0), ...u16(1), ...u16(3), ...u16(1), ...u32(12), ...map],
  glyf, head: [...u32(0x10000), ...u32(0x10000), ...u32(0), ...u32(0x5f0f3cf5), ...u16(3), ...u16(1000), ...Array(16).fill(0), ...box.flatMap(u16), ...u16(0), ...u16(8), ...u16(2), ...u16(1), ...u16(0)],
  hhea: [...u32(0x10000), ...u16(UP), ...u16(-DOWN), ...u16(0), ...u16(widest), ...u16(box[0]), ...u16(0), ...u16(box[2]), ...u16(1), ...u16(0), ...u16(0), ...Array(8).fill(0), ...u16(0), ...u16(n)],
  hmtx: glyphs.flatMap((g) => [...u16(g.wide), ...u16(boxOf(g.contours)[0])]), loca: loca.flatMap(u32),
  maxp: [...u32(0x10000), ...u16(n), ...u16(Math.max(...glyphs.map((g) => g.contours.flat().length))), ...u16(Math.max(...glyphs.map((g) => g.contours.length))), ...[0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0].flatMap(u16)],
  name: [...u16(0), ...u16(names.length), ...u16(6 + names.length * 12), ...words.flatMap(([id, b]) => { const r = [...u16(3), ...u16(1), ...u16(0x409), ...u16(id), ...u16(b.length), ...u16(off)]; off += b.length; return r; }), ...words.flatMap(([, b]) => b)],
  post: [...u32(0x30000), ...u32(0), ...u16(-100), ...u16(50), ...u32(0), ...Array(16).fill(0)],
};
const sum = (b) => { let s = 0; for (let i = 0; i < b.length; i += 4) s = (s + (((b[i] << 24) | ((b[i + 1] ?? 0) << 16) | ((b[i + 2] ?? 0) << 8) | (b[i + 3] ?? 0)) >>> 0)) >>> 0; return s; };
const list = Object.entries(tables), pow = 2 ** Math.floor(Math.log2(list.length)); let at = 12 + list.length * 16; const index = [], body = [];
for (const [name, bytes] of list) { index.push(...tag(name), ...u32(sum(bytes)), ...u32(at), ...u32(bytes.length)); const full = even([...bytes]); body.push(...full); at += full.length; }
const file = [...u32(0x10000), ...u16(list.length), ...u16(pow * 16), ...u16(Math.log2(pow)), ...u16((list.length - pow) * 16), ...index, ...body];
const head = 12 + list.length * 16 + list.slice(0, list.findIndex(([t]) => t === 'head')).reduce((s, [, b]) => s + Math.ceil(b.length / 4) * 4, 0); file.splice(head + 8, 4, ...u32((0xb1b0afba - sum(file)) >>> 0));
mkdirSync(new URL('../public/fonts/', import.meta.url), { recursive: true }); writeFileSync(new URL('../public/fonts/visor.ttf', import.meta.url), Uint8Array.from(file)); console.log(`visor.ttf: ${n} glyphs, ${file.length} bytes`);
