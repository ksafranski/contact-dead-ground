// Draws what is round the shield: over it and beside it the helmet (a rubber seal, a groove, and the shell curving back past his eyes), and along its foot its own edge, bound in worn metal, with nothing below but air.
// Shaded point by point from how far each is from the opening. Takes a good part of a second, so it is done here, out of the game's way.
import { clamp, lerp, smooth, rng, noise3 } from '../kit/noise.js';

const FIT = 0.972, PAD = 24; // PAD: px past the edge of the window, so there is something there when it rocks. The same as in style.css
const SEAL = 15, SHELL = 20, STEP = 58; // how far out from the opening the seal ends, the shell starts, and its second panel starts
const HEM = 12.5, SHADE = 26; // the binding along the edge of the glass, and how far above it the glass is a shade darker
const ARM = [36, 566, 634]; // where the glass hangs from the helmet: how far in its arms reach, and from where to where, in the outlines' box
const LIGHT = [-0.22, -0.78, 0.58]; // from the sky, through the visor
const FAIR = { scratches: 58, nicks: 22, chips: 0.56, dust: 0.3 }; // chips: the higher, the fewer

/** Noise that repeats, 256 by 256, worked out once. */
const grid = (scale, z) => { const out = new Float32Array(65536), wrap = (x, y) => noise3(x * scale, y * scale, z); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const a = smooth(192, 256, x), b = smooth(192, 256, y); out[x + y * 256] = lerp(lerp(wrap(x, y), wrap(x - 256, y), a), lerp(wrap(x, y - 256), wrap(x - 256, y - 256), a), b); } return out; };

let grain, blotch;

onmessage = ({ data: { size, vw, vh, ratio, opening, round, brink, wear = 1, crack = false } }) => {
  const WORN = { scratches: Math.round(FAIR.scratches * wear), nicks: Math.round(FAIR.nicks * wear), chips: FAIR.chips - 0.05 * (wear - 1), dust: Math.min(0.5, FAIR.dust * (0.7 + 0.3 * wear)) };
  grain ??= grid(0.55, 3); blotch ??= grid(0.045, 8);
  const w = vw + PAD * 2, h = vh + PAD * 2, k = Math.min(Math.max(ratio, 1.25), 1.5, 2300 / w), W = Math.round(w * k), H = Math.round(h * k), u = clamp(Math.min(vw / 1440, vh / 860), 0.6, 1.4);
  const X = (x) => PAD + vw * (0.5 + (x / 1600 - 0.5) * FIT), Y = (y) => PAD + vh * (0.5 + (y / 900 - 0.5) * FIT), fit = new DOMMatrix([(vw * FIT) / 1600, 0, 0, (vh * FIT) / 900, X(0), Y(0)]), edge = new Path2D(); edge.addPath(new Path2D(opening), fit);
  const canvas = new OffscreenCanvas(W, H), pen = canvas.getContext('2d');

  // How far each point is from the opening, on a coarse grid: more than 0 outside. The way straight out of it comes from the slope of that
  const cell = 6, nx = Math.ceil(w / cell) + 2, ny = Math.ceil(h / cell) + 2, DEEP = 64 * u;
  const away = (round) => {
    const far = new Float32Array(nx * ny), ox = new Float32Array(nx * ny), oy = new Float32Array(nx * ny), px = new Float32Array(900), py = new Float32Array(900);
    for (let n = 0; n < 900; n++) { px[n] = X(round[n * 2]); py[n] = Y(round[n * 2 + 1]); }
    for (let j = 0; j < ny; j++) {
      const y = j * cell, walls = []; for (let n = 0, m = 899; n < 900; m = n++) if (py[n] > y !== py[m] > y) walls.push(px[n] + ((y - py[n]) / (py[m] - py[n])) * (px[m] - px[n])); walls.sort((a, b) => a - b);
      let last = 0, passed = 0; for (let i = 0; i < nx; i++) {
        const x = i * cell, o = i + j * nx; while (passed < walls.length && walls[passed] < x) passed++; if (i && last < -DEEP - cell) { last += cell; far[o] = -DEEP; continue; }
        let d = Infinity; for (let n = 0; n < 900; n++) { const a = px[n] - x, b = py[n] - y, q = a * a + b * b; if (q < d) d = q; }
        last = passed & 1 ? -Math.sqrt(d) : Math.sqrt(d); far[o] = Math.max(last, -DEEP);
      }
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = i + j * nx, a = far[i < nx - 1 ? o + 1 : o] - far[i ? o - 1 : o], b = far[j < ny - 1 ? o + nx : o] - far[j ? o - nx : o], l = Math.hypot(a, b) || 1; ox[o] = a / l; oy[o] = b / l; }
    return { far, ox, oy, px, py };
  };
  const { far, ox, oy, px, py } = away(round), pane = away(brink);
  const at = (x, y, of = far) => { const i = Math.min(nx - 2, (x / cell) | 0), j = Math.min(ny - 2, (y / cell) | 0), a = x / cell - i, b = y / cell - j, o = i + j * nx, p = of[o] + (of[o + 1] - of[o]) * a, q = of[o + nx] + (of[o + nx + 1] - of[o + nx]) * a; return p + (q - p) * b; };

  const image = pen.createImageData(W, H), out = image.data, glow = [[0.11, 0.84], [0.87, 0.86], [0.5, 0.06]].map(([a, b]) => [PAD + vw * a, PAD + vh * b]);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = i / k, y = j / k, raw = at(x, y), foot = at(x, y, pane.far) / u, o = (i + j * W) * 4;
    // The foot of the glass: a thin binding, worn bright along its edges, a gleam where the glass goes into it, and a little shade above that
    if (raw < 0 && foot > -HEM - SHADE) {
      if (foot < -HEM) { const s = 1 + (foot + HEM) / SHADE, gleam = Math.exp(-(((foot + HEM + 6.2) / 1.1) ** 2)) + 0.42 * smooth(-HEM - 6.4, -HEM - 5.4, foot) * (0.6 + 0.4 * smooth(-HEM - 6, -HEM, foot)); out[o] = 150 * gleam; out[o + 1] = 6 + 215 * gleam; out[o + 2] = 3 + 180 * gleam; out[o + 3] = 255 * Math.max(0.4 * s * s * s, Math.min(0.62, 0.5 * gleam)); }
      else if (foot < 1.2) {
        const t = clamp((foot + HEM) / HEM), gx = at(x, y, pane.ox), gy = at(x, y, pane.oy), fine = grain[(i & 255) + (j & 255) * 256] - 0.5, patch = blotch[(x & 255) + (y & 255) * 256], other = blotch[((x * 2.3 + 90) & 255) + ((y * 2.3 + 31) & 255) * 256], slope = grain[((i + 1) & 255) + (j & 255) * 256] - grain[(i & 255) + ((j + 1) & 255) * 256];
        const side = (t * 2 - 1) * 0.9, edges = Math.max(1 - smooth(0, 0.22, t), smooth(0.74, 1, t)), chip = smooth(WORN.chips - 0.03, WORN.chips + 0.04, patch * 0.55 + other * 0.4 + fine * 0.2 + (edges - 1) * 0.36); let r = lerp(31, 150, chip), g = lerp(35, 153, chip), b = lerp(33, 144, chip);
        const ax = gx * side + slope * 0.3, ay = gy * side - slope * 0.3, az = Math.sqrt(Math.max(0.05, 1 - ax * ax - ay * ay)), lit = Math.max(0, ax * LIGHT[0] + ay * LIGHT[1] + az * LIGHT[2]), v = (0.4 + 0.95 * lit) * (1 + fine * 0.3) * (1 - 0.45 * smooth(0.8, 1, t)), s = Math.max(0, lit - 0.7) ** 2 * 260 * (0.4 + chip), cover = clamp((1.2 - foot) * u * k + 0.5);
        out[o] = r * v + s; out[o + 1] = g * v + s; out[o + 2] = b * v + s; out[o + 3] = 255 * cover;
      }
    }
    if (raw <= -DEEP + 1) continue; const d = raw / u;
    // On the glass: only the shadow of the rim, deepest under the brow
    if (d < 0) { const s = 1 + d / 62, a = (0.62 - 0.2 * (y / h)) * s * s * s, was = out[o + 3] / 255; if (foot < 1) { const keep = was * (1 - a), all = a + keep; out[o] = (out[o] * keep) / all; out[o + 1] = (out[o + 1] * keep + 6 * a) / all; out[o + 2] = (out[o + 2] * keep + 3 * a) / all; out[o + 3] = 255 * all; } if (d < -1) continue; }
    const gx = at(x, y, ox), gy = at(x, y, oy);
    const fine = grain[(i & 255) + (j & 255) * 256] - 0.5, slope = grain[((i + 1) & 255) + (j & 255) * 256] - grain[(i & 255) + ((j + 1) & 255) * 256], patch = blotch[(x & 255) + (y & 255) * 256], other = blotch[((x * 2.3 + 90) & 255) + ((y * 2.3 + 31) & 255) * 256];
    // side: how far the surface leans outward (+) or in toward the opening (-). open: how much light gets to it
    let side, open, r, g, b, shine;
    if (d < SEAL) { const t = clamp((d - 1) / (SEAL - 1)); side = (t * 2 - 1) * 0.94; open = smooth(-0.12, 0.3, t) * (1 - 0.55 * smooth(0.72, 1, t)); r = 34; g = 38; b = 35; shine = 0.5; }
    else if (d < SHELL) { const t = smooth(SEAL, SEAL + 1.6, d), c = smooth(SHELL - 1.8, SHELL, d); side = lerp(0.94, -0.3, t) - 0.5 * c; open = lerp(0.42, 0.14, t) + 0.28 * c; r = lerp(34, 22, t) + 36 * c; g = lerp(38, 25, t) + 41 * c; b = lerp(35, 23, t) + 36 * c; shine = 0; }
    else {
      const e = d - SHELL, lip = 1 - smooth(0, 5, e), ridge = smooth(STEP - 2, STEP, d) * (1 - smooth(STEP, STEP + 4, d)); side = -0.42 - 0.4 * smooth(0, 130, e) + lip * -0.4 + ridge * 1.5;
      open = (0.2 + 0.8 / (1 + (e / 62) ** 1.7)) * (0.45 + 0.55 * smooth(0, 3, e)) * (1 - 0.5 * smooth(STEP - 9, STEP - 1, d) * (1 - smooth(STEP - 1, STEP, d))); r = 58; g = 66; b = 59; shine = 0.24;
      // Paint gone from the edges, down to what is under it; and dust that has settled
      const bare = Math.max(1 - smooth(1, 8, e), 0.85 * (1 - smooth(0, 5, Math.abs(d - STEP - 2)))), chip = smooth(WORN.chips, WORN.chips + 0.05, patch * 0.55 + other * 0.4 + fine * 0.14 + (bare - 1) * 0.5) * (bare > 0 ? 1 : 0); r = lerp(r, 134, chip); g = lerp(g, 138, chip); b = lerp(b, 128, chip); shine += chip * 0.35;
      const dust = WORN.dust * smooth(0.42, 0.8, other) * (0.35 + 0.65 * (y / h)); r = lerp(r, 98, dust); g = lerp(g, 90, dust); b = lerp(b, 72, dust);
    }
    side = clamp(side, -0.96, 0.96); const ax = gx * side + slope * 0.32, ay = gy * side - slope * 0.32, az = Math.sqrt(Math.max(0.05, 1 - ax * ax - ay * ay)), lit = Math.max(0, ax * LIGHT[0] + ay * LIGHT[1] + az * LIGHT[2]), spark = Math.max(0, lit - 0.62) ** 2 * 7 * shine;
    let v = open * (0.34 + 0.95 * lit) * (1 + fine * 0.34 + (patch - 0.5) * 0.3), s = spark * open * 74, green = 0; for (const [a, c] of glow) { const q = ((x - a) ** 2 + (y - c) ** 2) / (170 * u) ** 2; if (q < 4) green += Math.exp(-q * 1.6); } green *= open * 11;
    const cover = clamp(raw * k + 0.5), under = (out[o + 3] / 255) * (1 - cover); out[o] = (r * v + s) * cover + out[o] * (1 - cover); out[o + 1] = (g * v + s + green) * cover + out[o + 1] * (1 - cover); out[o + 2] = (b * v + s * 0.94 + green * 0.55) * cover + out[o + 2] * (1 - cover); out[o + 3] = 255 * (cover + under);
  }
  pen.setTransform(1, 0, 0, 1, 0, 0); pen.putImageData(image, 0, 0); pen.setTransform(k, 0, 0, k, 0, 0); pen.lineCap = 'round'; pen.lineJoin = 'round';

  /** A cut into the surface: dark, with its far edge catching the light. */
  const cut = (path, wide, dark, pale) => { pen.lineWidth = wide; pen.strokeStyle = `rgba(0,0,0,${dark})`; pen.stroke(path); pen.save(); pen.translate(wide * 0.35, wide * 0.75); pen.lineWidth = wide * 0.7; pen.strokeStyle = `rgba(196,212,200,${pale})`; pen.stroke(path); pen.restore(); };
  pen.lineWidth = 2.4 * u; pen.strokeStyle = '#020403'; pen.stroke(edge);
  // Seams between the panels, the vents over the brow, and the bolts
  const seam = new Path2D(), move = new DOMMatrix([vw / 1600, 0, 0, vh / 900, PAD, PAD]); seam.addPath(new Path2D('M646-20L668 24H932L954-20M196-20L228 26M1404-20L1372 26M-20 300L8 312M1620 300L1592 312'), move); cut(seam, 1.6 * u, 0.7, 0.13);
  for (const x of [716, 760, 804, 848]) { const a = PAD + (x * vw) / 1600, b = PAD + (7 * vh) / 900, slot = new Path2D(); slot.roundRect(a, b, (34 * vw) / 1600, 7 * u, 3 * u); pen.fillStyle = '#010202'; pen.fill(slot); cut(slot, 0.9 * u, 0.8, 0.14); }
  const bolt = (a, b, R, x) => {
    const face = pen.createLinearGradient(a, b - R, a, b + R); face.addColorStop(0, '#59615a'); face.addColorStop(1, '#1b1f1c');
    pen.fillStyle = 'rgba(0,0,0,.6)'; pen.beginPath(); pen.arc(a, b + 0.8 * u, R * 1.35, 0, 7); pen.fill(); pen.fillStyle = face; pen.beginPath(); pen.arc(a, b, R, 0, 7); pen.fill(); pen.fillStyle = '#050706'; pen.beginPath(); for (let n = 0; n < 6; n++) { const q = x + n * 1.0472; pen.lineTo(a + Math.cos(q) * R * 0.5, b + Math.sin(q) * R * 0.5); } pen.fill();
  };
  // The arms the glass hangs from, out of the ear piece on either side, screwed to it
  for (const s of [-1, 1]) {
    const a = X(s < 0 ? ARM[0] : 1600 - ARM[0]), t = Y(ARM[1]), f = Y(ARM[2]), arm = new Path2D(), face = pen.createLinearGradient(0, t, 0, f); arm.roundRect(s < 0 ? a - 200 : a, t, 200, f - t, 15 * u);
    face.addColorStop(0, '#454c47'); face.addColorStop(0.16, '#2b302d'); face.addColorStop(0.8, '#1d211f'); face.addColorStop(1, '#0d0f0e');
    pen.save(); pen.shadowColor = 'rgba(0,0,0,.6)'; pen.shadowBlur = 16 * u * k; pen.shadowOffsetY = 5 * u * k; pen.fillStyle = face; pen.fill(arm); pen.restore(); cut(arm, 1.3 * u, 0.6, 0.2); bolt(a + s * 21 * u, (t + f) / 2, 8.5 * u, ARM[1]);
  }
  for (const x of [60, 1540]) bolt(PAD + (x * vw) / 1600, PAD + (92 * vh) / 900, 7.5 * u, x);
  // Scratches, thinning out at both ends, a few of them side by side; and nicks in the seal
  const roll = rng(41), clear = (x, y, low) => at(clamp(x, 0, w - 1), clamp(y, 0, h - 1)) / u > low; let a = 0, b = 0, turn = 0;
  for (let n = 0, tries = 0; n < WORN.scratches && tries < 4000; tries++) {
    const beside = n % 5 > 2 && a; if (beside) { a += (3 + roll() * 6) * u; b += (2 + roll() * 5) * u; } else { a = PAD + roll() * vw; b = PAD + roll() * vh; turn = roll() * Math.PI; } const deep = roll() ** 2, size = (10 + deep * 62 + roll() * 16) * u, bend = (roll() - 0.5) * 0.5, points = [];
    for (let q = 0, x = a, y = b; q <= 8; q++) { points.push([x, y]); x += Math.cos(turn + bend * (q / 8)) * size / 8; y += Math.sin(turn + bend * (q / 8)) * size / 8; } if (!points.every(([x, y]) => clear(x, y, SHELL + 1))) { if (beside) a = 0; continue; } n++;
    for (let q = 0; q < 8; q++) { const s = Math.sin(((q + 0.5) / 8) * Math.PI), bit = new Path2D(); bit.moveTo(...points[q]); bit.lineTo(...points[q + 1]); pen.lineCap = 'butt'; cut(bit, (0.6 + deep * 0.8) * u * (0.6 + 0.4 * s), 0.55 * s, (0.24 + deep * 0.34) * s); }
  }
  for (let n = 0; n < WORN.nicks; n++) { const p = Math.floor(roll() * 900), q = (p + 4) % 900, x = px[p], y = py[p], l = Math.hypot(px[q] - x, py[q] - y) || 1, c = -(py[q] - y) / l, s = (px[q] - x) / l, from = 3 + roll() * 7, to = from + 2 + roll() * 5, out1 = clear(x + c * 6 * u, y + s * 6 * u, 2) ? 1 : -1, nick = new Path2D(); nick.moveTo(x + c * out1 * from * u, y + s * out1 * from * u); nick.lineTo(x + (c + s * 0.3) * out1 * to * u, y + (s - c * 0.3) * out1 * to * u); cut(nick, 0.8 * u, 0.6, 0.16); }

  // On the glass itself: a few long hairlines when it is scarred, and where something struck the corner of it, a crack
  const glass = (points, wide, a) => { const p = new Path2D(); points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); pen.lineWidth = wide * u; pen.strokeStyle = `rgba(214,240,224,${a})`; pen.stroke(p); pen.save(); pen.translate(0.7 * u, 0.9 * u); pen.lineWidth = wide * 0.8 * u; pen.strokeStyle = `rgba(4,12,8,${a * 0.8})`; pen.stroke(p); pen.restore(); };
  if (wear > 1.5) { const side = rng(97); for (let n = 0; n < 9; n++) { const left = side() < 0.5, x = PAD + vw * (left ? 0.05 + side() * 0.14 : 0.81 + side() * 0.14), y = PAD + vh * (0.12 + side() * 0.7), t = side() * 3.14, l = (18 + side() * 60) * u; glass([[x, y], [x + Math.cos(t) * l * 0.5 + side() * 3, y + Math.sin(t) * l * 0.5], [x + Math.cos(t) * l, y + Math.sin(t) * l]], 0.7, 0.13 + side() * 0.12); } }
  if (crack) {
    const side = rng(131), cx = PAD + vw * 0.915, cy = PAD + vh * 0.2; for (let n = 0; n < 9; n++) { let x = cx, y = cy, t = (n / 9) * 6.283 + side() * 0.4; const long = (n === 4 ? 250 : n === 3 ? 170 : 26 + side() * 62) * u, points = [[x, y]]; for (let q = 0; q < 9; q++) { t += (side() - 0.5) * 0.42; x += Math.cos(t) * long / 9; y += Math.sin(t) * long / 9; points.push([x, y]); } glass(points, n === 4 || n === 3 ? 1.1 : 0.9, 0.34); if (long > 100 * u) { const [a, b] = points[5]; glass([[a, b], [a + 20 * u, b + 34 * u], [a + 26 * u, b + 62 * u]], 0.8, 0.26); } }
    for (const r of [9, 19]) { const ring = []; for (let n = 0; n <= 7; n++) { const t = (n / 7) * 4.6 + 0.6; ring.push([cx + Math.cos(t) * r * u * (0.85 + side() * 0.3), cy + Math.sin(t) * r * u * (0.85 + side() * 0.3)]); } glass(ring, 0.8, 0.26); }
  }
  const done = canvas.transferToImageBitmap(); postMessage({ size, image: done }, [done]);
};
