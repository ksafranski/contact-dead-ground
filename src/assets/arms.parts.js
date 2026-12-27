// What the guns of both sides have in common: where the barrel lies, and the parts that come back on one after another. Laid out as in weapons.js: the grip at the origin, the barrel along +z, his right at -x.
import { prism, box, turned, rod, stroke } from '../kit/hardsurface.js';

export const PI = Math.PI, BORE = 0.087, SCOPE = 0.151, SIGHTS = 0.147, PEEP = 0.0102; // height of the barrel, of a scope and of plain sights; and how wide the ring at the back of those is
/** The front end of a long gun, from the front, wherever a left hand lies under it: the same on every one of them, so that the same hand fits (see hold.js). top: how high it goes on above that, and how wide it is up there. */
export const under = (top = 0.075, wide = 0.022) => [[-0.02, 0.0215], [0.02, 0.0215], [0.0285, 0.034], [0.0285, 0.066], [wide, top], [-wide, top], [-0.0285, 0.066], [-0.0285, 0.034]];
/** A pistol grip, ribbed down its sides. */
export function grip(k, mat = 'rubber', { wide = 0.032, ribs = 6, back = [[-0.036, 0.008], [-0.058, -0.072], [-0.05, -0.084]], front = [[-0.012, -0.089], [0.008, -0.01]] } = {}) {
  k.add(mat, prism([[0.026, 0.034], [-0.03, 0.034], ...back, ...front], wide, { bevel: 0.0045, round: 0.007 }));
  for (let i = 0; i < ribs; i++) for (const s of [-1, 1]) k.add(mat, box(0.003, 0.005, 0.03, { bevel: 0.001 }), [s * wide / 2, 0.002 - i * 0.0125, -0.016 - i * 0.0032], [0.26, 0, 0]);
}
/** The trigger, and the bow that guards it. */
export function trigger(k, mat = 'metal', end = [0.09, 0.032]) {
  k.add(mat, prism(stroke([[0.026, 0.032], [0.022, 0], [0.032, -0.013], [0.074, -0.013], [0.088, -0.002], end], 0.0056), 0.0155, { bevel: 0.0014, round: 0.001 }));
  k.add('steel', prism(stroke([[0.054, 0.032], [0.05, 0.014], [0.057, -0.004]], 0.006), 0.0082, { bevel: 0.001, round: 0.001 }));
}
/** Pins and screws through the side. */
export const pins = (k, x, spots, r = 0.0042) => { for (const [z, y] of spots) for (const s of [-1, 1]) k.add('steel', rod(-0.002, 0.002, r, { bevel: 0.001 }), [s * x, y, z], [0, PI / 2, 0]); };
/** A rail to put things on, from z0 to z1, its underside at y. */
export function rail(k, z0, z1, y, mat = 'rubber') {
  k.add(mat, box(0.0205, 0.0065, z1 - z0), [0, y + 0.0032, (z0 + z1) / 2]); const n = Math.floor((z1 - z0) / 0.0156);
  for (let i = 0; i < n; i++) k.add(mat, box(0.0245, 0.0056, 0.0085, { bevel: 0.001 }), [0, y + 0.0092, z0 + 0.0078 + i * 0.0156]);
}
/** The ring he looks through, on two ears. foot: how low it stands. */
export function peep(k, z, foot = 0.126) {
  for (const s of [-1, 1]) k.add('rubber', prism([[z - 0.005, foot], [z + 0.005, foot], [z + 0.004, SIGHTS - 0.008], [z - 0.004, SIGHTS - 0.008]], 0.0044, { bevel: 0.001 }), [s * 0.0075, 0, 0]);
  k.add('rubber', turned([[-0.0025, PEEP], [-0.0025, 0.0126], [0.0025, 0.0126], [0.0025, PEEP], [-0.0025, PEEP]], { seg: 30, bevel: 0.0008 }), [0, SIGHTS, z]);
}
/** The post at the front, between two ears that lean out, with a speck of light on it. */
export function post(k, z, foot = 0.124) {
  for (const s of [-1, 1]) k.add('rubber', prism([[-0.0022, foot], [0.0022, foot], [0.0022, 0.137], [0.0042, 0.147], [0.0022, 0.155], [-0.0002, 0.155], [0.0004, 0.147], [-0.0022, 0.138]].map(([x, y]) => [x * s, y]), 0.009, { axis: 'z', bevel: 0.0007 }), [s * 0.0082, 0, z]);
  k.add('rubber', prism([[z - 0.003, foot], [z + 0.003, foot], [z + 0.002, SIGHTS], [z - 0.002, SIGHTS]], 0.0026, { bevel: 0.0006 })); k.add('glow', rod(0, 0.0008, 0.00125), [0, SIGHTS - 0.0019, z - 0.0026], [0, PI, 0]);
}
/** Slots cut along something round. n of them, from angle `from`, at r from the middle, y up. */
export const slots = (k, n, r, y, z, long, from = 0, wide = 0.0034) => { for (let i = 0; i < n; i++) { const t = from + (i * 2 * PI) / n; k.add('bore', box(wide, 0.0014, long, { bevel: 0.0003 }), [Math.sin(t) * r, y + Math.cos(t) * r, z], [0, 0, -t]); } };
/** The butt pad, from y0 to y1 at z. */
export const pad = (k, z, y0, y1, wide = 0.037) => k.add('rubber', prism([[z + 0.012, y1 - 0.004], [z + 0.012, y0 + 0.004], [z, y0], [z - 0.01, y0 + 0.012], [z - 0.007, (y0 + y1) / 2], [z - 0.01, y1 - 0.012], [z, y1]], wide, { bevel: 0.004 }));
/** Two legs folded back under the barrel, their hinge at z0 and their feet at z1. */
export function bipod(k, z0, z1, y, out = 0.02) {
  k.add('metal', box(out * 2 + 0.006, 0.014, 0.02, { bevel: 0.002 }), [0, y, z0]);
  for (const s of [-1, 1]) { const long = Math.abs(z1 - z0); k.add('metal', rod(-long / 2, long / 2, 0.0052, { bevel: 0.0008 }), [s * out, y - 0.004, (z0 + z1) / 2]); k.add('steel', rod(-long * 0.28, long * 0.28, 0.0062, { bevel: 0.0008 }), [s * out, y - 0.004, z0 + (z1 - z0) * 0.36]); k.add('rubber', rod(-0.012, 0.012, 0.0085, { bevel: 0.002 }), [s * out, y - 0.004, z1]); }
}
/** A scope on two rings that stand on something at y: eyepiece, tube, turrets and the bell at the front, with coated glass at both ends. from, to: its ends. */
export function scope(k, from, to, y, rings, { tube = 0.0152, bell = 0.0272, eye = 0.0215 } = {}) {
  for (const z of rings) {
    k.add('metal', prism([[-0.0145, y], [0.0145, y], [0.0175, y + 0.0115], [0.0195, SCOPE - 0.004], [0.0195, SCOPE + 0.006], [0.012, SCOPE + 0.0185], [-0.012, SCOPE + 0.0185], [-0.0195, SCOPE + 0.006], [-0.0195, SCOPE - 0.004], [-0.0175, y + 0.0115]], 0.018, { axis: 'z', bevel: 0.0022 }), [0, 0, z]);
    for (const s of [-1, 1]) k.add('steel', rod(-0.002, 0.002, 0.0036, { bevel: 0.0008 }), [s * 0.0182, y + 0.0135, z], [0, PI / 2, 0]);
  }
  const mid = (rings[0] + rings[1]) / 2;
  k.add('metal', turned([[from, eye - 0.005], [from, eye - 0.001], [from + 0.004, eye], [from + 0.04, eye], [from + 0.062, tube], [to - 0.102, tube], [to - 0.074, bell - 0.001], [to - 0.01, bell], [to, bell], [to, bell - 0.0034]], { seg: 36 }), [0, SCOPE, 0]);
  k.add('rubber', turned([[from + 0.016, eye - 0.0001], [from + 0.016, eye + 0.0017], [from + 0.034, eye + 0.0017], [from + 0.034, eye - 0.0001]], { seg: 36 }), [0, SCOPE, 0]);
  k.add('bore', turned([[to, bell - 0.0034], [to - 0.026, bell - 0.004]], { seg: 36 }), [0, SCOPE, 0]); k.add('bore', turned([[from + 0.02, eye - 0.0053], [from, eye - 0.005]], { seg: 36 }), [0, SCOPE, 0]);
  k.add('lens', turned([[to - 0.026, bell - 0.0036], [to - 0.023, (bell - 0.0036) * 0.76], [to - 0.0205, (bell - 0.0036) * 0.38], [to - 0.02, 0]], { seg: 36, bevel: 0.0001 }), [0, SCOPE, 0]);
  k.add('lens', turned([[from + 0.008, 0], [from + 0.0085, 0.008], [from + 0.011, eye - 0.0051]], { seg: 36, bevel: 0.0001 }), [0, SCOPE, 0]);
  const turret = (r, h) => turned([[0, 0], [0, r * 0.82], [0.008, r * 0.82], [0.009, r], [h - 0.002, r], [h, r * 0.9], [h, 0]], { seg: 24, bevel: 0.001 });
  k.add('metal', box(0.03, 0.03, 0.032, { bevel: 0.004 }), [0, SCOPE, mid]); k.add('metal', turret(0.0118, 0.022), [0, SCOPE + 0.013, mid], [-PI / 2, 0, 0]); k.add('metal', turret(0.0112, 0.019), [-0.013, SCOPE, mid], [0, -PI / 2, 0]);
}
