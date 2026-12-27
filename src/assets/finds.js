// Places where somebody was before him, with something they left behind: an abandoned camp, a jeep from an older fight, a trench, and a crate that came down by parachute.
// Where they are, how the land lies there and what may be found in them is in maps/finds.js; this is what they look like.
// Everything in one of them is a single shape in a single material, so that it costs next to nothing to draw. It stays where it is, whatever hits it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, noise3, rng, smooth } from '../kit/noise.js';
import { patch } from '../kit/materials.js';
import { block, rockSolid } from '../kit/world.js';
import { FLOOR, RUN, WALL, placed } from '../maps/finds.js';
import { sack } from './heavy.js';
import { hulk } from './trucks.js';

const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// ── What they are made of ─────────────────────────────────────────────────
const CLOTH = 0, RUST = 1, WOOD = 2, STONE = 3, ASH = 4;
const stuff = () => patch(new THREE.MeshStandardMaterial({ roughness: 0.94, side: THREE.DoubleSide }), {
  key: 'finds', vertexPars: 'attribute vec4 aSkin; attribute float aFoot; varying vec4 vSkin; varying float vFoot; varying vec3 vP, vN2;', vertex: 'vSkin = aSkin; vFoot = aFoot; vP = position; vN2 = normal;', fragmentPars: 'varying vec4 vSkin; varying float vFoot; varying vec3 vP, vN2;',
  surface: /* glsl */ `
    float what = floor(vSkin.a + .5), big = fb(vP * 1.7), mid = fb(vP * 9. + 3.), fine = vn(vP * 74.); vec3 n = normalize(vN2) * (gl_FrontFacing ? 1. : -1.); base = vSkin.rgb;
    if (what < .5) { // cloth: faded on top, stained by the wet that has crept up it, and woven
      float weave = sin(vP.x * 900.) * sin((vP.y + vP.z) * 900.) * smoothstep(5., 1., length(vViewPosition)), stain = smoothstep(.45, .72, mid * .6 + big * .5); base *= mix(.78, 1.2, big) * mix(.93, 1.06, fine); base = mix(base, vec3(dot(base, vec3(.4))) * vec3(1.12, 1.05, .9), .35 * smoothstep(.2, .9, n.y)); base *= mix(1., .62, stain * .7); base *= 1. + weave * .05; height = (mid - .5) * .004; rough = .96;
      if (!gl_FrontFacing) base *= .55;
    } else if (what < 1.5) { // burnt iron, years ago: black where the soot has held, rust everywhere else
      float r = smoothstep(.3, .62, mid * .62 + big * .5 + (fine - .5) * .16), pale = smoothstep(.6, .8, mid * .7 + fine * .3); base = mix(vec3(.021, .018, .016), mix(vec3(.05, .024, .014), vec3(.135, .058, .027), clamp(fine * .55 + mid * .8 - .3, 0., 1.)), r * .92); base = mix(base, vec3(.2, .1, .05), pale * .35 * r); base = mix(base, vec3(.15, .135, .115), smoothstep(.6, .95, n.y) * .22 * big); rough = mix(.8, .97, r); metal = .25 * (1. - r); height = (mid * .6 + fine * .4) * .003;
    } else if (what < 2.5) { float g = fb(vP * vec3(5., 26., 5.) + big), black = smoothstep(.1, .02, vSkin.r); base *= mix(.55, 1.3, g) * mix(.9, 1.08, fine); base = mix(base, vec3(.2, .19, .18) * g, black * smoothstep(.62, .8, mid)); height = g * .003; rough = .95; }
    else if (what < 3.5) { base *= mix(.6, 1.25, mid) * mix(.85, 1.1, fine); base = mix(base, vec3(.05, .06, .025), smoothstep(.55, .75, big) * smoothstep(.3, .9, n.y) * .6); height = mid * .004; }
    else { base = mix(vec3(.018, .016, .015), vec3(.23, .22, .205), smoothstep(.42, .7, mid * .7 + fine * .35)); height = fine * .003; rough = .99; }
    float mud = smoothstep(.2, -.02, vFoot + (mid - .5) * .16) * step(what, 3.5); base = mix(base, vec3(.078, .056, .037) * mix(.7, 1.25, fine), mud * .85); cavity = mix(1., .45, smoothstep(.09, -.02, vFoot)); rough = mix(rough, .97, mud);`,
});

/** Puts one together. ground(u, v): how high the ground is there, from the level of its middle. */
function kit(ground, seed) {
  const list = [], solids = [], r = rng(seed), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const add = (g, color, what, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0], size = [1, 1, 1]) => {
    const o = new THREE.BufferGeometry(), p = g.attributes.position, n = p.count, skin = new Float32Array(n * 4), c = new THREE.Color(color).multiplyScalar(0.88 + r() * 0.24); for (let i = 0; i < n; i++) skin.set([c.r, c.g, c.b, what], i * 4);
    o.setAttribute('position', p.clone()); o.setAttribute('normal', g.attributes.normal.clone()); o.setAttribute('aSkin', new THREE.BufferAttribute(skin, 4)); o.setIndex(g.index ? [...g.index.array] : [...Array(n).keys()]); o.applyMatrix4(m.compose(V(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), V(...size))); list.push(o); return o;
  };
  const box = (L, H, D) => new THREE.BoxGeometry(L, H, D), pole = (long, r0, r1 = r0, seg = 7) => new THREE.CylinderGeometry(r1, r0, long, seg, 1);
  /** A pole from one point to another. */
  const stick = (a, b, r0, color, what = WOOD) => { const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), long = d.length(), g = pole(long, r0, r0 * 0.9); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); return add(g, color, what, a.map((v, i) => (v + b[i]) / 2)); };
  /** A sheet of cloth, from at(s, t) → [x, y, z], both 0 to 1. */
  const sheet = (n, k, at, color) => { const pos = [], idx = []; for (let j = 0; j <= k; j++) for (let i = 0; i <= n; i++) pos.push(...at(i / n, j / k)); for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return add(g, color, CLOTH); };
  /** A stone. */
  const stone = (x, z, s) => { const g = new THREE.IcosahedronGeometry(s, 1), p = g.attributes.position, k = r() * 50; for (let i = 0; i < p.count; i++) { const f = 0.72 + 0.55 * noise3(p.getX(i) / s + k, p.getY(i) / s, p.getZ(i) / s); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * 0.8, p.getZ(i) * f); } g.computeVertexNormals(); add(g, 0x5a564e, STONE, [x, ground(x, z) + s * 0.3, z], [0, r() * 6, 0]); };
  /** Solid from here on, for people and for bullets. */
  const solid = (u, v, yaw, hx, hz, low, top, extra) => solids.push({ u, v, yaw, hx, hz, low, top, extra }), jit = (n) => (r() - 0.5) * n;
  return { add, box, pole, stick, sheet, stone, solid, ground, r, jit, list, solids, lumps: [] };
}
/** A tent for two: a sheet over a ridge. up: how high the ridge is at the front and at the back; where a pole has gone it lies in folds. */
function tent(k, { x, z, yaw, color, up = [1.3, 1.22], half = 1.02, long = 2.3 }) {
  const c = Math.cos(yaw), s = Math.sin(yaw), to = (u, v) => [x + c * u + s * v, z - s * u + c * v], seed = k.r() * 40, ridge = (v) => lerp(up[1], up[0], v) - 0.07 * Math.sin(PI * v) * (up[0] + up[1]) * 0.5, slack = (v) => 1 - smooth(0.35, 1.1, ridge(v));
  const spot = (u, v, h) => { const [a, b] = to(u, v); return [a, k.ground(a, b) + h, b]; };
  const over = (a, t) => { const w = a * 2 - 1, H = ridge(t), low = slack(t), side = Math.abs(w), fold = (noise3(w * 2.1 + seed, t * 5, 1) - 0.5) * (0.1 + 0.5 * low) + (noise3(w * 5 + seed, t * 11, 7) - 0.5) * (0.035 + 0.16 * low); // it sags between the ridge and the pegs
    return spot(w * half * (1 + 0.22 * low), (t - 0.5) * long + fold * 0.3, Math.max(0.012 + 0.03 * low * noise3(w * 9, t * 9, seed), H * (1 - side) - 0.09 * Math.sin(PI * side) + fold * Math.sin(PI * clamp(side * 0.9 + 0.1)))); };
  k.sheet(20, 18, over, color);
  // The end wall, and one flap at the front tied back; the other hangs
  if (up[1] > 0.8) k.sheet(8, 6, (a, t) => { const w = a * 2 - 1; return spot(w * half * (1 - t) * 0.97, -long / 2 + 0.04 + 0.05 * noise3(w * 3, t * 3, seed), t * ridge(0) * 0.97 + 0.01); }, color);
  if (up[0] > 0.8) { k.sheet(5, 6, (a, t) => spot(lerp(0.12 * (1 - t), half, a) * (1 - t) * 0.97, long / 2 - 0.02 + 0.1 * noise3(a * 3 + seed, t * 4, 2) * (1 - t), t * ridge(1) * 0.97 + 0.01), color); k.sheet(4, 6, (a, t) => spot(-half * (1 - t) * (0.97 - 0.12 * a), long / 2 - 0.03 + (0.28 * a + 0.05 * Math.sin(t * 9)) * (1 - t), t * ridge(1) * 0.97 + 0.01), color); }
  for (const [v, H] of [[long / 2, up[0]], [-long / 2, up[1]]]) if (H > 0.8) { k.stick(spot(0, v, -0.1), spot(0, v, H + 0.09), 0.018, 0x6d5636); const out = Math.sign(v) * 0.85, peg = spot(k.jit(0.3), v + out, 0.02); k.stick(spot(0, v, H + 0.03), peg, 0.005, 0x9a8b66, CLOTH); k.stick(peg, [peg[0], peg[1] + 0.09, peg[2]], 0.011, 0x6d5636); }
  if (up[1] < 0.8) k.stick(spot(0.75, -long / 2 - 0.5, 0.03), spot(-0.3, -long / 2 - 0.15, 0.05), 0.018, 0x6d5636); // the pole that went
  k.lumps.push({ at: over, n: 12 });
}
const plankish = [0x6f5d45, 0x5f503c, 0x7c6a4e], pick = (k, l) => l[Math.floor(k.r() * l.length)];
/** A wooden box without a lid. */
function crate(k, { x, z, yaw, L = 0.72, H = 0.4, D = 0.46, open = true, up = 0 }) {
  const y = k.ground(x, z) + up, c = Math.cos(yaw), s = Math.sin(yaw), at = (u, h, v) => [x + c * u + s * v, y + h, z - s * u + c * v], n = 3, w = H / n; for (let i = 0; i < n; i++) { for (const o of [-1, 1]) { k.add(k.box(L, w * 0.94, 0.02), pick(k, plankish), WOOD, at(0, w * (i + 0.5), o * D / 2), [0, yaw, k.jit(0.02)]); k.add(k.box(0.02, w * 0.94, D), pick(k, plankish), WOOD, at(o * L / 2, w * (i + 0.5), 0), [0, yaw, 0]); } }
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.add(k.box(0.05, H, 0.05), plankish[1], WOOD, at(a * (L / 2 - 0.03), H / 2, b * (D / 2 + 0.015)), [0, yaw, 0]); k.add(k.box(L, 0.02, D), 0x3a3023, WOOD, at(0, 0.03, 0), [0, yaw, 0]);
  if (!open) for (let i = 0; i < 4; i++) k.add(k.box(L + 0.04, 0.022, (D / 4) * 0.95), pick(k, plankish), WOOD, at(0, H + 0.01, D * ((i + 0.5) / 4 - 0.5)), [0, yaw, 0]); else k.add(k.box(L + 0.04, 0.022, D * 0.9), plankish[0], WOOD, at(L * 0.2, 0.02 + D * 0.38, D / 2 + 0.22), [1.05, yaw, 0]); k.solid(x, z, yaw, L / 2 + 0.02, D / 2 + 0.03, y - 0.1, y + H, { wood: true });
}
const roll = (k, x, z, yaw, color) => { const g = k.pole(0.52, 0.12, 0.12, 14).rotateZ(PI / 2), y = k.ground(x, z) + 0.11; k.add(g, color, CLOTH, [x, y, z], [0, yaw, 0]); for (const o of [-0.15, 0.15]) k.add(new THREE.TorusGeometry(0.122, 0.008, 5, 16).rotateY(PI / 2), 0x3b3020, CLOTH, [x + Math.cos(yaw) * o, y, z - Math.sin(yaw) * o], [0, yaw, 0]); };
const can = (k, x, z, s = 1, down = false) => k.add(k.pole(0.11 * s, 0.038 * s, 0.038 * s, 12), 0x5a3a24, RUST, [x, k.ground(x, z) + (down ? 0.036 : 0.053) * s, z], down ? [PI / 2, k.r() * 6, 0] : [0, 0, 0]);

const BUILD = {
  /** Two tents, one of them down, round a fire that has been out for a long time. */
  camp(k) {
    tent(k, { x: -2.15, z: -1.2, yaw: 0.85, color: 0x6b6848 }); tent(k, { x: 2.0, z: -1.75, yaw: -0.55, color: 0x5d6152, up: [1.12, 0.2], half: 1.05 });
    const [x, z] = [0.1, 0.75]; for (let i = 0; i < 10; i++) { const a = i * 0.628 + k.jit(0.2); k.stone(x + Math.cos(a) * 0.44, z + Math.sin(a) * 0.44, 0.1 + k.r() * 0.05); } { const g = new THREE.CircleGeometry(0.46, 18).rotateX(-PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const d = Math.hypot(p.getX(i), p.getZ(i)); p.setY(i, k.ground(x + p.getX(i), z + p.getZ(i)) + 0.055 * (1 - d / 0.46) + 0.012); } g.computeVertexNormals(); k.add(g, 0x222222, ASH, [x, 0, z]); }
    for (let i = 0; i < 4; i++) { const a = i * 1.6 + 0.3, u = x + Math.cos(a) * 0.1, v = z + Math.sin(a) * 0.1, y = k.ground(u, v); k.stick([u + Math.cos(a) * 0.3, y + 0.03, v + Math.sin(a) * 0.3], [u - Math.cos(a) * 0.12, y + 0.1 + i * 0.012, v - Math.sin(a) * 0.12], 0.036, 0x0f0d0c); }
    for (const [u, v, a, l] of [[-0.35, 2.35, 0.15, 1.4], [1.75, 1.0, 1.35, 1.2]]) { const g = k.pole(l, 0.16, 0.145, 12).rotateZ(PI / 2); k.add(g, 0x4f4030, WOOD, [u, k.ground(u, v) + 0.12, v], [0, a, 0]); } // to sit on
    roll(k, -1.05, -0.15, 0.7, 0x4a4d3a); roll(k, 1.15, -0.55, -0.4, 0x54503f); crate(k, { x: -3.35, z: 1.2, yaw: 0.5 }); can(k, 0.62, 1.42); can(k, -0.62, 0.35, 1, true); can(k, 0.75, 1.5, 1.2, true); k.stick([0.95, k.ground(0.95, 0.25) + 0.02, 0.25], [0.5, k.ground(0.5, 0.45) + 0.16, 0.45], 0.012, 0x4a3a28);
  },
  /** One that drove over something, or was hit, long before he got here. */
  wreck(k) {
    const tip = [0.035, 0, 0.075], y = k.ground(0, 0) - 0.13; for (const { g, at = [0, 0, 0], turn = [0, 0, 0] } of hulk()) k.add(new THREE.BufferGeometry().copy(g).applyMatrix4(new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn, 'YXZ')), V(1, 1, 1))), 0x553322, RUST, [0, y, 0], tip);
    { const [u, v] = [1.5, 1.95], g = hulk.hood(); k.add(g, 0x553322, RUST, [u, k.ground(u, v) + 0.07, v], [0.08, 0.9, PI - 0.06]); } // its hood lies where it came down
    for (const [u, v, a] of [[-1.3, 1.0, 0.4], [1.2, -2.0, 2], [-0.9, -2.35, 1.1], [2.3, 0.4, 0.2]]) k.add(k.box(0.3 + k.r() * 0.25, 0.012, 0.16 + k.r() * 0.16), 0x553322, RUST, [u, k.ground(u, v) + 0.03, v], [k.jit(0.4), a, k.jit(0.4)]);
    k.add(new THREE.TorusGeometry(0.3, 0.085, 8, 20).rotateX(PI / 2), 0x0d0c0b, WOOD, [-2.3, k.ground(-2.3, -0.9) + 0.06, -0.9], [0.1, 0, 0.05]); // a tire that the fire missed
    for (const [u, v, hx, hz, low, top] of [[0, 1.2, 0.47, 0.58, 0.1, 0.9], [0.68, 1.08, 0.18, 0.46, 0, 0.75], [-0.68, 1.08, 0.18, 0.46, 0, 0.75], [0, 0.63, 0.72, 0.05, 0.3, 0.94], [0, -0.5, 0.74, 1.14, 0, 0.46], [0.74, -1.02, 0.04, 0.62, 0.3, 0.9], [-0.74, -1.02, 0.04, 0.62, 0.3, 0.9], [0, -1.62, 0.74, 0.05, 0.3, 0.9]]) k.solid(u, v, 0, hx, hz, y + low, y + top + 0.1, { metal: true });
  },
  /** Dug in two bends, boarded, with a bank and sandbags on the side they expected trouble from. Its ends come up level with the ground. */
  trench(k) {
    for (let i = 1; i < RUN.length; i++) {
      const [ax, az] = RUN[i - 1], [bx, bz] = RUN[i], long = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / long, uz = (bz - az) / long, yaw = Math.atan2(-uz, ux), on = (a, o) => [ax + ux * a - uz * o, az + uz * a + ux * o];
      // Boards along both sides, some of them gone, and the posts that hold them. Lower where the trench runs out
      for (const o of [-1, 1]) for (let j = 0, n = Math.round(long / 0.82); j <= n; j++) { const [u, v] = on((j / n) * long, o * (FLOOR + 0.03)), g = k.ground(u, v), top = Math.min(k.ground(...on((j / n) * long, o * (FLOOR + WALL + 0.18))), g + 1.25); if (top - g < 0.3) continue; k.add(k.box(0.075, top - g + 0.34, 0.075), pick(k, plankish), WOOD, [u, (top + g) / 2, v], [k.jit(0.06), yaw, k.jit(0.07)]); }
      for (const o of [-1, 1]) for (let h = 0; h < 6; h++) for (let j = 0; j < 2; j++) { if (k.r() < 0.16) continue; const l = long * 0.5, a = l * (j + 0.5), [u, v] = on(a, o * (FLOOR + 0.1)), floor = k.ground(...on(a, 0)), lip = k.ground(...on(a, o * (FLOOR + WALL + 0.2))), y = floor + 0.13 + h * 0.2; if (y > lip + 0.02 || y < k.ground(...on(a + l * 0.45 * (i === 1 ? -1 : 1) * (i === 2 ? 0 : 1), 0)) - 0.12) continue; k.add(k.box(l * (0.96 + k.r() * 0.08), 0.18, 0.026), pick(k, plankish), WOOD, [u, y, v], [o * -0.05 + k.jit(0.05), yaw, k.jit(0.035)]); }
      for (let a = 0.25; a < long; a += 0.34) { const [u, v] = on(a, 0); if (k.r() < 0.14 || Math.abs(u) > 4.2) continue; const e = 0.2, rise = Math.atan2(k.ground(...on(a + e, 0)) - k.ground(...on(a - e, 0)), 2 * e); k.add(k.box(0.2, 0.03, 0.82), pick(k, plankish), WOOD, [u, k.ground(u, v) + 0.035, v], [k.jit(0.05), yaw, rise]); } // to keep his feet dry
      // Sandbags, two or three high, with a gap to climb out by
      const from = i === 1 ? long * 0.42 : 0, to = i === 3 ? long * 0.6 : long, gap = i === 2 ? [long * 0.38, long * 0.68] : [9, 9]; for (let h = 0; h < 3; h++) for (let a = from + 0.3 + (h % 2) * 0.29; a < to; a += 0.58) { if ((a > gap[0] - h * 0.1 && a < gap[1] + h * 0.1) || (h === 2 && k.r() < 0.45)) continue; const [u, v] = on(a, 1.5 - h * 0.03 + k.jit(0.05)); k.add(sack(Math.floor(k.r() * 5)), 0xa0906c, CLOTH, [u, k.ground(...on(a, 1.5)) + 0.045 + h * 0.128, v], [k.jit(0.12), yaw + k.jit(0.16), k.jit(0.1)], [1.04, 0.86, 1.08]); }
      for (const [a, b] of i === 2 ? [[from, gap[0] - 0.1], [gap[1] + 0.1, to]] : [[from, to]]) for (let c = a, n = Math.max(1, Math.round((b - a) / 0.8)), w = (b - a) / n; c < b - 0.05; c += w) { const [u, v] = on(c + w / 2, 1.5), g = k.ground(u, v); k.solid(u, v, yaw, w / 2, 0.17, g - 0.3, g + 0.33, { soil: true }); }
    }
    crate(k, { x: 3.2, z: -1.9, yaw: 0.3 }); for (const [u, v, a] of [[-2.6, -1.95, 0.4], [-2.05, -2.1, 1.3]]) k.add(sack(2), 0xa0906c, CLOTH, [u, k.ground(u, v) + 0.06, v], [0, a, 0]); can(k, 0.6, 0.35, 1.1, true); can(k, -1.0, -0.5);
  },
  /** Down by parachute, wide of wherever it was meant for. */
  drop(k) {
    crate(k, { x: 0, z: 0, yaw: 0.12, L: 1.15, H: 0.86, D: 0.86, open: false }); for (const u of [-0.32, 0.32]) k.add(k.box(0.06, 0.9, 0.91), 0x3a3325, CLOTH, [u, k.ground(0, 0) + 0.44, 0], [0, 0.12, 0]);
    { const [cx, cz] = [-2.05, -0.75], seed = 11; k.sheet(34, 10, (a, t) => { const w = a * 2 * PI, d = t * (1.55 + 0.35 * noise3(Math.cos(w) * 2, Math.sin(w) * 2, 3)), u = cx + Math.cos(w) * d * 1.12, v = cz + Math.sin(w) * d, f = Math.abs(Math.sin(w * 7 + 2.2 * noise3(d * 1.3, w, 4))) * 0.13 * smooth(0, 0.5, t); return [u, k.ground(u, v) + 0.02 + (f + 0.3 * noise3(u * 1.3 + seed, v * 1.3, 0) ** 2) * (1 - smooth(0.8, 1, t)), v]; }, 0x8a8973); for (let i = 0; i < 7; i++) { const w = -0.75 + i * 0.26, u = cx + Math.cos(w) * 1.75, v = cz + Math.sin(w) * 1.6; k.stick([u, k.ground(u, v) + 0.03, v], [-0.5, k.ground(0, 0) + 0.84, k.jit(0.4)], 0.006, 0x9c9474, CLOTH); } }
    k.add(k.box(1.1, 0.024, 0.2), plankish[0], WOOD, [0.35, k.ground(0.35, 0.75) + 0.03, 0.72], [0, 0.35, 0.02]);
  },
};

/** place: the map, for its `finds`: [{ kind, x, z, yaw }]. groundAt: the bare ground. world: gets what of them is solid. */
export function buildFinds({ place, groundAt, world }) {
  const object = new THREE.Group(), mat = place.finds.length ? stuff() : null; object.name = 'finds';
  const list = place.finds.map((f, i) => {
    const y0 = groundAt(f.x, f.z), k = kit((u, v) => groundAt(...placed(f, u, v)) - y0, 41 + i * 17), at = new THREE.Matrix4().makeRotationY(f.yaw).setPosition(f.x, y0, f.z), solids = []; BUILD[f.kind](k);
    const g = mergeGeometries(k.list), p = g.attributes.position, foot = new Float32Array(p.count); for (let j = 0; j < p.count; j++) foot[j] = p.getY(j) - k.ground(p.getX(j), p.getZ(j)); g.setAttribute('aFoot', new THREE.BufferAttribute(foot, 1));
    const mesh = new THREE.Mesh(g, mat); mesh.position.set(f.x, y0, f.z); mesh.rotation.y = f.yaw; mesh.castShadow = mesh.receiveShadow = true; mesh.renderOrder = 1; mesh.name = f.kind; object.add(mesh);
    for (const s of k.solids) { const [x, z] = placed(f, s.u, s.v); solids.push(world.add(block(x, z, f.yaw + s.yaw, s.hx, s.hz, y0 + s.low, y0 + s.top, { ...s.extra, find: true }))); }
    for (const { at: over, n } of k.lumps) { const pos = [], idx = []; for (let j = 0; j <= n; j++) for (let l = 0; l <= n; l++) pos.push(...over(l / n, j / n)); for (let j = 0; j < n; j++) for (let l = 0; l < n; l++) { const a = j * (n + 1) + l; idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); s.setIndex(idx); s.computeBoundingBox(); const c = s.boundingBox.getCenter(V()); s.translate(-c.x, 0, -c.z); solids.push(world.add(Object.assign(rockSolid(s, at.clone().multiply(new THREE.Matrix4().makeTranslation(c.x, 0, c.z)), 22), { soil: true, find: true }))); }
    return { ...f, y: y0, mesh, solids };
  });
  return { object, list };
}
