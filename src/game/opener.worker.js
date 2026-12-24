// Draws the opener: КОНТАКТ in the raiders' red, put into the helmet's green a letter at a time until it says CONTACT, and the smaller line under it.
// It has a thread to itself because the soldiers are being made at the same time, which holds up the page for half a second.

// Letters as strokes on the grid of the visor lettering, 4 wide and 7 high (scripts/font.mjs). The Cyrillic ones have shapes of their own: in plain lettering only the Н would be seen to change
const RU = { К: 'M0 0V7M0 3.5H2.3M4 0V1.1L2.3 3.5L4 5.9V7', О: 'M1.4 0H2.6L4 1.8V5.2L2.6 7H1.4L0 5.2V1.8Z', Н: 'M0 0V7M4 0V7M0 3.5H4', Т: 'M0 1.5V0H4V1.5M2 0V7', А: 'M0 7V3.1L1.5 0H2.5L4 3.1V7M0 4.7H4' };
const EN = { K: 'M0 0V7M0 3.5H1L4 .2V0M1 3.5L4 6.8V7', O: 'M1 0H3L4 1V6L3 7H1L0 6V1Z', N: 'M0 7V0H.4L3.6 7H4V0', T: 'M0 0H4M2 0V7', A: 'M0 7V1L1 0H3L4 1V7M0 4.2H4', C: 'M4 1L3 0H1L0 1V6L1 7H3L4 6', D: 'M0 0H3L4 1V6L3 7H0Z', E: 'M3.8 0H0V7H3.8M0 3.5H3.1', G: 'M4 1L3 0H1L0 1V6L1 7H3L4 6V3.8H2.3', R: 'M0 7V0H3L4 1V3L3 4H0M2.2 4L4 6.4V7', U: 'M0 0V6L1 7H3L4 6V0' };
const STEP = 6.5, WIDE = 6 * STEP + 4, THICK = 1.06, SMALL = { size: 0.3, step: 7, top: 10.6, thick: 0.36 }; // from one letter to the next, the whole word, a stroke; and the smaller line, against the big letters
/** Seconds. turn: when each letter goes over to English. last: when the K's go over to C. sub: the smaller line. end: time for the menu. */
const COME = 0.7, TURN = [2.15, 1.7, 4.15, 3.0, 2.75, 3.65, 1.95], LAST = { 0: 5.0, 5: 5.28 }, SUB = 6.0, END = 8.2;
const FOE = '255 122 77', LIT = '141 255 176', PALE = '217 255 230';

const paths = (d) => d.split(/(?=M)/).map((one) => new Path2D(one)), seeded = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// Every bar of a letter goes out and comes on by itself, a little unsteadily, as on a set that has had some knocks
const on = (t) => (t < 0 ? 0 : t < 0.06 ? 0.45 : t < 0.12 ? 0.12 : t < 0.2 ? 0.75 : t < 0.25 ? 0.4 : 1), off = (t) => (t < 0 ? 1 : t < 0.06 ? 0.35 : t < 0.12 ? 0.75 : 0), glow = (t) => (t < 0 ? 0 : 0.75 * Math.exp(-t * 3.2));

/** Every bar there is: { path, x, y, size, thick, color, light(t), shine(t) }, light being how bright it is at a moment. */
const bars = (() => {
  const r = seeded(11), out = [], big = (d, i, color, light, shine) => { for (const path of paths(d)) out.push({ path, x: i * STEP, y: 0, size: 1, thick: THICK, color, ...((j) => ({ light: (t) => light(t, j), shine: (t) => shine?.(t, j) ?? 0 }))(r() * 0.14) }); };
  [...'КОНТАКТ'].forEach((c, i) => {
    const at = COME + 0.07 * i + r() * 0.12, turn = TURN[i], last = LAST[i] ?? Infinity;
    big(RU[c], i, FOE, (t, j) => on(t - at - j) * off(t - turn - j) * 0.95);
    big(EN['KONTAKT'[i]], i, LIT, (t, j) => on(t - turn - 0.28 - j) * off(t - last - j), (t, j) => glow(t - turn - 0.28 - j)); if (LAST[i]) big(EN.C, i, LIT, (t, j) => on(t - last - 0.3 - j / 3), (t, j) => glow(t - last - 0.3 - j / 3));
  });
  const line = 'DEAD GROUND', { size, step, top, thick } = SMALL, left = (WIDE - ((line.length - 1) * step + 4) * size) / 2;
  [...line].forEach((c, i) => { if (c === ' ') return; const at = SUB + i * 0.045 + r() * 0.1; for (const path of paths(EN[c])) out.push({ path, x: left + i * step * size, y: top, size, thick, color: PALE, light: (t) => on(t - at) * 0.95, shine: () => 0 }); }); return out;
})();

let canvas, c, w = 0, h = 0, time = 0, was = 0, over = false;
function draw(t) {
  const unit = Math.min(w * 0.56, h * 1.12) / WIDE, ox = (w - WIDE * unit) / 2, oy = h * 0.455 - 3.5 * unit, away = w * 3; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h); c.lineCap = 'square'; c.lineJoin = 'miter'; c.miterLimit = 6;
  // First the shade behind all of it, thrown by letters drawn out of sight, and then the letters, so that none of them shades another
  for (const shade of [true, false]) for (const b of bars) {
    const light = b.light(t); if (light < 0.004) continue; const shine = shade ? 0 : b.shine(t), k = unit * b.size; c.globalAlpha = light; c.strokeStyle = `rgb(${b.color})`; c.lineWidth = b.thick / b.size;
    c.shadowColor = shade ? 'rgb(2 12 7 / .75)' : shine > 0.01 ? `rgb(${b.color} / ${shine})` : 'transparent'; c.shadowBlur = shade ? 0.7 * unit : shine > 0.01 ? 1.6 * unit : 0; c.shadowOffsetX = shade ? away : 0;
    c.setTransform(k, 0, 0, k, ox + b.x * unit - (shade ? away : 0), oy + b.y * unit); c.stroke(b.path);
  }
}
function frame(now) {
  if (over) return; time += Math.min(0.1, (now - (was || now)) / 1000); was = now; draw(time); // nothing is missed while the page is out of sight
  if (time > END) { over = true; postMessage('over'); } else requestAnimationFrame(frame);
}
onmessage = ({ data }) => {
  if (data.canvas) { canvas = data.canvas; c = canvas.getContext('2d'); } if (data.stop) over = true;
  if (data.w) { w = canvas.width = data.w; h = canvas.height = data.h; draw(data.at ?? time); } if (data.canvas && data.at === undefined) requestAnimationFrame(frame);
};
