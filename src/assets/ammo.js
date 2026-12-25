// Ammunition boxes on the way up and about the ruins: steel chests standing open, each with rounds for one gun, or with grenades. What is taken goes from sight, a third at a time.
// They are hard to break: explosions only knock them about. Who may take what is up to fight.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, prism, rod, stroke } from '../kit/hardsurface.js';
import { patch } from '../kit/materials.js';
import { clamp, lerp, rng } from '../kit/noise.js';
import { block, rockSolid } from '../kit/world.js';
import { fragMesh } from './frag.js';
import { shellShape } from './shells.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), PI = Math.PI;
/** size: across, up and deep, without the lid, m. holds: how many rounds. mark: what is stencilled on it. */
export const KINDS = {
  handgun: { size: [0.37, 0.18, 0.24], holds: 30, mark: ['9 MM', 'BALL'] },
  rifle: { size: [0.45, 0.19, 0.25], holds: 60, mark: ['5.56', 'BALL'] },
  sniper: { size: [0.5, 0.2, 0.25], holds: 6, mark: ['7.62', 'MATCH'] },
  shotgun: { size: [0.43, 0.2, 0.26], holds: 12, mark: ['12 GA', 'BUCKSHOT'] },
  launcher: { size: [0.47, 0.24, 0.3], holds: 6, mark: ['40 MM', 'H.E.'] },
  grenade: { size: [0.39, 0.2, 0.25], holds: 3, mark: ['FRAG', 'DELAY'] },
  rocket: { size: [0.8, 0.2, 0.36], holds: 3, mark: ['R.P.G.', 'H.E.A.T.'] },
};
const NAMES = Object.keys(KINDS), WALL = 0.011, SKID = 0.014, LEAN = 0.24, PARTS = 3; // LEAN: how far back the lid stands, radians. PARTS: in how many lots the contents go

// ── Shapes ────────────────────────────────────────────────────────────────
const OLIVE = [0.083, 0.088, 0.047], STEEL = [0.27, 0.262, 0.245], BRASS = [0.5, 0.33, 0.11], COPPER = [0.42, 0.19, 0.095], RED = [0.27, 0.026, 0.02], DARK = [0.02, 0.019, 0.017], GOLD = [0.44, 0.29, 0.06], CARD = [0.17, 0.125, 0.075];
const PAINT = 0, DULL = 0.5, METAL = 1;
/** Gives a part its color and what it is made of. tag: [row of the stencil, width, middle up] for a face the mark is on, laid out as it stands before it is moved. */
function part(g, color, stuff, { ao = 1, tag = null } = {}) {
  if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); const n = g.attributes.position.count, p = g.attributes.position, skin = new Float32Array(n * 4), mark = new Float32Array(n * 3).fill(-1), bake = new Float32Array(n * 3), was = g.attributes.aBake;
  for (let i = 0; i < n; i++) { skin.set([...color, stuff], i * 4); bake[i * 3] = was ? was.getX(i) : 0; bake[i * 3 + 1] = ao; if (tag) { const [row, w, y] = tag; mark.set([p.getX(i) / w + 0.5, (p.getY(i) - y) / (w / 3) + 0.5, row], i * 3); } }
  g.setAttribute('aSkin', new THREE.BufferAttribute(skin, 4)); g.setAttribute('aTag', new THREE.BufferAttribute(mark, 3)); g.setAttribute('aBake', new THREE.BufferAttribute(bake, 3)); return g;
}
/** The chest itself, its middle at the origin, open to the front. */
function chest(kind) {
  const { size: [L, H, D] } = KINDS[kind], row = NAMES.indexOf(kind), foot = -H / 2 + SKID, tall = H - SKID, mid = foot + tall / 2, list = [], put = (g, x, y, z) => { g.translate(x, y, z); list.push(g); }, wide = Math.min(L * 0.62, 0.3);
  put(part(box(L, WALL, D), OLIVE, PAINT), 0, foot + WALL / 2, 0);
  put(part(box(L, tall, WALL), OLIVE, PAINT, { tag: [row, wide, 0] }), 0, mid, D / 2 - WALL / 2); put(part(box(L, tall, WALL), OLIVE, PAINT), 0, mid, -D / 2 + WALL / 2);
  for (const s of [-1, 1]) {
    put(part(box(WALL, tall, D - 2 * WALL), OLIVE, PAINT), s * (L / 2 - WALL / 2), mid, 0);
    // A rolled edge round the top, pressed ribs, skids underneath
    put(part(box(L + 0.014, 0.015, 0.012), OLIVE, PAINT), 0, H / 2 - 0.009, s * (D / 2 + 0.002)); put(part(box(0.012, 0.015, D + 0.012), OLIVE, PAINT), s * (L / 2 + 0.002), H / 2 - 0.009, 0);
    put(part(box(L * 0.94, 0.013, 0.008, { bevel: 0.0028 }), OLIVE, PAINT), 0, mid + s * tall * 0.33, D / 2 + 0.0015); put(part(box(L * 0.94, 0.013, 0.008, { bevel: 0.0028 }), OLIVE, PAINT), 0, mid + s * tall * 0.33, -D / 2 - 0.0015);
    put(part(box(0.036, SKID + 0.004, D * 0.97), OLIVE, PAINT), s * L * 0.34, -H / 2 + SKID / 2 + 0.002, 0);
    // Catches hanging open at the front, a carrying handle at each end
    put(part(box(0.034, 0.042, 0.007), STEEL, METAL), s * L * 0.4, H / 2 - 0.038, D / 2 + 0.005); put(part(prism(stroke([[-0.013, 0.02], [-0.013, -0.024], [0.013, -0.024], [0.013, 0.02]], 0.0045), 0.0045, { axis: 'z', bevel: 0.0008, round: 0.0008 }), STEEL, METAL), s * L * 0.4, H / 2 - 0.066, D / 2 + 0.011);
    put(part(prism(stroke([[-0.052, 0.022], [-0.047, -0.026], [0.047, -0.026], [0.052, 0.022]], 0.0085), 0.0085, { bevel: 0.002, round: 0.002 }), STEEL, METAL), s * (L / 2 + 0.013), H / 2 - 0.058, 0);
    for (const z of [-0.052, 0.052]) put(part(box(0.016, 0.02, 0.018), OLIVE, PAINT), s * (L / 2 + 0.006), H / 2 - 0.038, z);
  }
  // Dark inside, darker the deeper
  for (const g of list) { const p = g.attributes.position, b = g.attributes.aBake; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < L / 2 - WALL * 0.6 && Math.abs(p.getZ(i)) < D / 2 - WALL * 0.6 && p.getY(i) > foot + WALL * 0.5) b.setY(i, lerp(0.22, 0.9, clamp((p.getY(i) - foot) / tall) ** 1.4)); }
  // The lid, thrown back on its hinge
  const lid = [], lay = (g, x, y, z) => { g.translate(x, y, z); lid.push(g); }, deep = 0.034;
  lay(part(box(L + 0.016, D + 0.012, 0.009), OLIVE, PAINT, { tag: [row, wide, 0] }), 0, D / 2 + 0.004, 0); lay(part(box(L + 0.016, 0.009, deep), OLIVE, PAINT), 0, D + 0.006, deep / 2);
  for (const s of [-1, 1]) { lay(part(box(0.009, D, deep), OLIVE, PAINT), s * (L / 2 + 0.0035), D / 2 + 0.004, deep / 2); lay(part(box(0.009, D * 0.92, 0.007), DARK, DULL), s * (L / 2 - 0.007), D / 2, 0.007); lay(part(box(L * 0.95, 0.009, 0.007), DARK, DULL), 0, D / 2 + s * D * 0.455, 0.007); lay(part(box(0.034, 0.016, 0.008), STEEL, METAL), s * L * 0.4, D + 0.014, deep * 0.7); }
  const hinge = part(rod(-L * 0.42, L * 0.42, 0.006, { seg: 10 }), STEEL, METAL).applyMatrix4(new THREE.Matrix4().makeRotationY(PI / 2)); lid.push(hinge);
  const turn = new THREE.Matrix4().makeRotationX(-LEAN).setPosition(0, H / 2 - 0.004, -D / 2 - 0.009); for (const g of lid) { g.applyMatrix4(turn); list.push(g); }
  return finished(list, H);
}
const finished = (list, H) => { const g = mergeGeometries(list), p = g.attributes.position, b = g.attributes.aBake; for (let i = 0; i < p.count; i++) b.setZ(i, p.getY(i) + H / 2); return g; };
/** Something round, from [along, radius, color, stuff] in order: each length has the color of the point it starts at. Stands up. */
function round(points, seg) { return points.slice(1).flatMap(([y1, r1], i) => { const [y0, r0, color, stuff] = points[i]; return color ? [part(new THREE.CylinderGeometry(r1, r0, y1 - y0, seg, 1, true).translate(0, (y0 + y1) / 2, 0), color, stuff)] : []; }); }
const ROUND = {
  handgun: () => round([[-5e-4, 1e-4, BRASS, METAL], [0, 0.0066, BRASS, METAL], [0.021, 0.0064, COPPER, METAL], [0.028, 0.0052, COPPER, METAL], [0.0335, 1e-4]], 6),
  rifle: () => round([[-5e-4, 1e-4, BRASS, METAL], [0, 0.005, BRASS, METAL], [0.036, 0.0047, BRASS, METAL], [0.04, 0.0033, BRASS, METAL], [0.044, 0.0032, COPPER, METAL], [0.051, 0.0024, COPPER, METAL], [0.057, 3e-4]], 6),
  sniper: () => round([[-5e-4, 1e-4, BRASS, METAL], [0, 0.0068, BRASS, METAL], [0.043, 0.0063, BRASS, METAL], [0.048, 0.0044, BRASS, METAL], [0.053, 0.0043, COPPER, METAL], [0.063, 0.0034, COPPER, METAL], [0.073, 3e-4]], 8),
  shotgun: () => round([[-5e-4, 1e-4, BRASS, METAL], [0, 0.0112, BRASS, METAL], [0.0015, 0.0112, BRASS, METAL], [0.0165, 0.0104, RED, DULL], [0.066, 0.0104, RED, DULL], [0.07, 0.0085, RED, DULL], [0.0705, 1e-4]], 10),
  launcher: () => round([[0, 0.029, STEEL, METAL], [0.012, 0.029, OLIVE, PAINT], [0.05, 0.029, OLIVE, PAINT], [0.052, 0.0265, GOLD, DULL], [0.066, 0.0255, GOLD, DULL], [0.08, 0.018, GOLD, DULL], [0.088, 0.009, STEEL, METAL], [0.0895, 1e-4]], 16),
};
/** One lot of what is in it, from the left: the rounds, and the board they lie on. */
function contents(kind, lot) {
  const { size: [L, H, D] } = KINDS[kind], w = (L - 2 * WALL - 0.002) / PARTS, d = D - 2 * WALL - 0.002, x0 = -L / 2 + WALL + 0.001 + w * lot, r = rng(91 + lot * 7 + NAMES.indexOf(kind) * 31), list = [], jit = (n) => (r() - 0.5) * n, depth = { handgun: 0.034, rifle: 0.03, sniper: 0.036, shotgun: 0.043, launcher: 0.092, grenade: 0.082, rocket: 0.085 }[kind], y = H / 2 - depth, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const add = (parts, x, h, z, rx, ry, rz) => { m.compose(V(x, h, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), V(1, 1, 1)); for (const g of parts) list.push(g.applyMatrix4(m)); };
  list.push(part(box(w, 0.008, d, { bevel: 0.0008 }), kind === 'grenade' ? CARD : DARK, DULL, { ao: 0.6 }).translate(x0 + w / 2, y - 0.004, 0));
  if (kind === 'handgun') for (let i = 0; i < 62; i++) { const h = i < 36 ? 0.007 : 0.0185; add(ROUND.handgun(), x0 + 0.016 + r() * (w - 0.032), y + h, (r() - 0.5) * (d - 0.05), PI / 2 + jit(0.35), r() * 6.28, 0); }
  if (kind === 'rifle' || kind === 'sniper' || kind === 'shotgun') {
    const [step, long, rad] = kind === 'rifle' ? [0.0112, 0.057, 0.005] : kind === 'sniper' ? [0.0148, 0.073, 0.0068] : [0.0232, 0.07, 0.0112], n = Math.floor(w / step), ranks = Math.floor(d / (long + 0.002)), gap = d / ranks;
    // Side by side in ranks, head to tail, with a second layer that has begun to go
    const top = Array.from({ length: ranks }, () => Array.from({ length: n - 1 }, () => r() > 0.24)), seen = (k, i) => !top[k][i] || !top[k][i - 1]; // those right underneath are left out
    for (let layer = 0; layer < 2; layer++) for (let k = 0; k < ranks; k++) for (let i = 0; i < n - layer; i++) { if (layer ? !top[k][i] : !seen(k, i)) continue; const s = (k + layer) & 1 ? 1 : -1, x = x0 + (w - n * step) / 2 + step * (i + 0.5 + layer / 2), z = -d / 2 + gap * (k + 0.5) - (s * long) / 2; add(ROUND[kind](), x + jit(0.0012), y + rad + layer * rad * 1.68, z + jit(0.003), (s * PI) / 2, jit(layer ? 0.12 : 0.04), 0); }
  }
  if (kind === 'launcher') for (let i = 0; i < 2; i++) for (let k = 0; k < 4; k++) add(ROUND.launcher(), x0 + w * (i + 0.5) / 2 + jit(0.003), y + 0.0005, -d / 2 + (d / 4) * (k + 0.5) + jit(0.003), jit(0.05), 0, jit(0.05));
  if (kind === 'rocket') { // one to a lot, side by side, on two cradles
    const g = shellShape('rocket').clone(), c = g.attributes.color, f = part(g, OLIVE, DULL), s = f.attributes.aSkin; const own = f.attributes.color; for (let i = 0; i < own.count; i++) { s.setXYZ(i, own.getX(i), own.getY(i), own.getZ(i)); if (own.getX(i) > 0.2) s.setW(i, METAL); } f.deleteAttribute('color'); if (c) add([f], 0.07 + jit(0.01), y + 0.046, (lot - 1) * 0.106, 0, PI / 2 + jit(0.03), 0);
    list.push(part(box(0.03, 0.03, d, { bevel: 0.002 }), CARD, DULL).translate((lot - 1) * 0.27, y + 0.012, 0));
  }
  if (kind === 'grenade') {
    const g = fragMesh().geometry.clone(), c = g.attributes.color, f = part(g, OLIVE, DULL), s = f.attributes.aSkin; for (let i = 0; i < c.count; i++) { s.setXYZ(i, c.getX(i) * 0.9, c.getY(i) * 0.9, c.getZ(i) * 0.9); if (c.getX(i) > 0.15 && c.getX(i) < 0.32) s.setW(i, METAL); } f.deleteAttribute('color');
    add([f], x0 + w / 2, y + 0.036, 0, jit(0.16), r() * 6.28, jit(0.16));
    for (const z of [-1, 1]) list.push(part(box(w, 0.045, 0.012, { bevel: 0.0012 }), CARD, DULL).translate(x0 + w / 2, y + 0.022, z * 0.052)); if (lot) list.push(part(box(0.008, 0.045, d * 0.98, { bevel: 0.0012 }), CARD, DULL).translate(x0, y + 0.022, 0));
  }
  return finished(list, H);
}

// ── Paint ─────────────────────────────────────────────────────────────────
/** What is stencilled on each, one above another. */
function stencils() {
  const c = document.createElement('canvas'), w = 384, h = 128; c.width = w; c.height = h * NAMES.length; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.textAlign = 'center';
  NAMES.forEach((n, i) => { const [big, small] = KINDS[n].mark; x.font = '700 84px "Barlow Condensed", "Arial Narrow", Impact, sans-serif'; x.fillText(big, w / 2, h * i + 72); x.font = '600 34px "Barlow Condensed", "Arial Narrow", sans-serif'; x.fillText(small, w / 2, h * i + 110); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}
let marks = null; // painted once, whatever map is up
const surface = () => patch(new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0 }), {
  key: 'ammo', uniforms: { uMark: { value: (marks ??= stencils()) } },
  vertexPars: 'attribute vec4 aSkin; attribute vec3 aBake, aTag; varying vec3 vP, vON, vBake, vTag; varying vec4 vSkin; varying float vPick;',
  vertex: 'vPick = 0.; \n#ifdef USE_BATCHING\n vPick = fract(float(getIndirectIndex(gl_DrawID)) * .618);\n#endif\n vP = position; vON = normal; vSkin = aSkin; vBake = aBake; vTag = aTag;',
  fragmentPars: 'varying vec3 vP, vON, vBake, vTag; varying vec4 vSkin; varying float vPick; uniform sampler2D uMark;',
  surface: /* glsl */ `
    vec3 p = vP + vPick * 19.; float up = normalize(vON).y, high = vBake.z, edge = vBake.x;
    float big = fb(p * 8.), mid = fb(p * 38. + 3.), fine = vn(p * 230.), run = fb(vec3(p.x * 46., p.y * 4., p.z * 46.) + 9.);
    base *= vSkin.rgb; float painted = 1. - smoothstep(.1, .3, vSkin.a), shiny = smoothstep(.7, .9, vSkin.a);
    metal = shiny * .85; rough = mix(mix(.72, .6, painted), .34 + mid * .22, shiny); base *= mix(.82, 1.12, mid);
    if (painted > 0.) {
      base *= mix(.76, 1.22, big) * mix(.94, 1.05, fine); base = mix(base, vec3(dot(base, vec3(.42))) * vec3(1.1, 1.02, .86), .12 + .3 * smoothstep(.35, .8, big));
      float s = texture2D(uMark, vec2(vTag.x, 1. - (floor(vTag.z + .5) + 1. - vTag.y) / ${NAMES.length}.)).a; if (vTag.z > -.5 && normalize(vON).z > .6 && all(greaterThan(vTag.xy, vec2(.01))) && all(lessThan(vTag.xy, vec2(.99)))) base = mix(base, vec3(.42, .33, .1) * mix(.75, 1.1, big), s * smoothstep(.74, .5, mid * .8 + big * .2 + fine * .08) * .85);
      // Knocked through to the steel along the edges, and rust where that has stood in the wet
      float chip = edge * .55 + (mid - .5) * 1.35 + (big - .5) * .7 + (fine - .5) * .3, bare = smoothstep(.55, .59, chip), r = edge * .3 + (mid - .5) * 1.4 + (big - .5) * 1.1 + (run - .5) * .8 + smoothstep(.06, .0, high) * .35, rust = smoothstep(.5, .66, r);
      base = mix(base, base * .6, smoothstep(.44, .54, chip) * (1. - bare) * .7); base = mix(base, vec3(.25, .24, .225) * mix(.7, 1.1, fine), bare); metal = bare * .6; rough = mix(rough + (big - .5) * .22, .46, bare); height -= bare * .0003;
      base = mix(base, mix(vec3(.05, .022, .012), vec3(.17, .068, .027), clamp(fine * .5 + mid * .8 - .2, 0., 1.)), rust * .9); rough = mix(rough, .93, rust); metal *= 1. - rust;
    }
    // Dust lies on it, dirt gathers inside, mud is splashed up from the ground
    float dust = smoothstep(.35, .95, up) * smoothstep(.3, .75, mid) * mix(.5, .18, shiny), mud = max(smoothstep(.075, .0, high + (mid - .5) * .09) * .9, smoothstep(.66, .73, vn(p * 70.) * .72 + fine * .28) * smoothstep(.2, .03, high) * .8) * (1. - shiny * .8), grime = (1. - vBake.y) * .55;
    base = mix(base, vec3(.2, .157, .107), dust); base = mix(base, vec3(.05, .038, .025), grime); base = mix(base, vec3(.082, .06, .038) * mix(.7, 1.3, fine), mud); float cover = max(max(dust, mud), grime); rough = mix(rough, .94, cover); metal *= 1. - cover;
    cavity = mix(.3, 1., vBake.y) * mix(1., .6, smoothstep(.03, .0, high));`,
});

/**
 * place: the map, for its `stores`, `boxes` and `left`. groundAt: the bare ground. world: gets a solid for each. debris: carries those that are knocked over. moved(at): one has gone from somewhere or come to rest there.
 * Set `fx` to { gone(solid), clang(p, k) }.
 */
export function buildAmmo({ place, groundAt, world, debris, moved }) {
  const places = [...place.boxes.map(([kind, x, z, yaw]) => ({ kind, x, z, yaw })), ...place.stores.map(([kind, cx, cz, yaw]) => { const [x, z] = place.fromCamp(cx, cz); return { kind, x, z, yaw: place.site.yaw + yaw }; })];
  // room: how many of each kind there may be at once, when they are laid out afresh for each run (arrange)
  for (const [kind, n] of Object.entries(place.room?.boxes ?? {})) for (let i = places.filter((p) => p.kind === kind).length; i < n; i++) places.push({ kind, out: true });
  const used = NAMES.filter((n) => places.some((p) => p.kind === n));
  const shapes = Object.fromEntries(used.map((n) => [n, [chest(n), ...Array.from({ length: PARTS }, (_, i) => contents(n, i))]])), all = Object.values(shapes).flat();
  const mesh = new THREE.BatchedMesh(places.length * (1 + PARTS), all.reduce((n, g) => n + g.attributes.position.count, 0), 0, surface()), ids = new Map(all.map((g) => [g, mesh.addGeometry(g)])), m4 = new THREE.Matrix4(), ONE = V(1, 1, 1), tint = new THREE.Color(), any = rng(57), rnd = (n = 1) => (Math.random() * 2 - 1) * n, R1 = (a, b) => lerp(a, b, Math.random());
  mesh.name = 'ammo'; mesh.castShadow = mesh.receiveShadow = true; mesh.renderOrder = 1; mesh.frustumCulled = false; mesh.sortObjects = false; mesh.userData.triangles = places.reduce((n, p) => n + shapes[p.kind].reduce((k, g) => k + g.attributes.position.count / 3, 0), 0);
  let fx = null, seen = -1, dirty = false; const a = V(), c = V(), d = V();
  /** The way the ground lies under one, and how high. */
  function stand(x, z, yaw, L, D) {
    const s = Math.sin(yaw), k = Math.cos(yaw), h = (u, w) => groundAt(x + k * u + s * w, z - s * u + k * w), r = h(L / 2, 0), l = h(-L / 2, 0), f = h(0, D / 2), b = h(0, -D / 2), turn = new THREE.Quaternion().setFromAxisAngle(UP, yaw), n = V((l - r) / L, 1, (b - f) / D).normalize();
    return { y: Math.max((r + l + f + b) / 4, (r + l) / 2, (f + b) / 2), q: turn.multiply(new THREE.Quaternion().setFromUnitVectors(UP, n)) };
  }
  const list = places.map(({ kind, x = 0, z = 0, yaw = 0, out = false }) => {
    const { size: [L, H, D], holds } = KINDS[kind], at = stand(x, z, yaw, L, D), half = V(L / 2, H / 2, D / 2), y = [-1, 1].flatMap((u) => [-1, 1].flatMap((v) => [-1, 1].map((w) => [u * half.x, v * half.y, w * half.z]))), tip = D * Math.cos(LEAN), over = -half.z - 0.009 - D * Math.sin(LEAN);
    const b = { kind, out, most: holds, left: out ? 0 : holds, half, points: [...y, [half.x, half.y + tip, over], [-half.x, half.y + tip, over]], hull: new THREE.BoxGeometry(L, H, D), p0: V(x, at.y - 0.004, z).add(V(0, half.y, 0).applyQuaternion(at.q)), q0: at.q, body: null, solid: null, shown: -1 };
    b.p = b.p0.clone(); b.q = b.q0.clone(); const k = 0.86 + any() * 0.32; tint.setRGB(k * (0.96 + any() * 0.1), k, k * (0.92 + any() * 0.12)); b.ids = shapes[kind].map((g) => { const id = mesh.addInstance(ids.get(g)); mesh.setColorAt(id, tint); return id; }); tint.setRGB(1, 1, 1); for (const id of b.ids.slice(1)) mesh.setColorAt(id, tint); return b;
  });
  const draw = (b) => { m4.compose(b.p, b.q, ONE); for (const id of b.ids) mesh.setMatrixAt(id, m4); };
  /** As much of it as is left, in whole lots. */
  const fill = (b) => { mesh.setVisibleAt(b.ids[0], !b.out); const n = Math.ceil((PARTS * b.left) / b.most); if (n === b.shown) return; b.shown = n; for (let i = 0; i < PARTS; i++) mesh.setVisibleAt(b.ids[i + 1], i < n); };
  const drop = (b) => { if (b.solid) { world.remove(b.solid); fx?.gone(b.solid); b.solid = null; } };
  /** Solid again, where it lies. Standing up it is walked round, low as it is, not stepped on (fence). */
  function settle(b) {
    drop(b); draw(b); const { p, half } = b, x = a.set(1, 0, 0).applyQuaternion(b.q).clone(), up = a.copy(UP).applyQuaternion(b.q).y, extra = { metal: true, ammo: b, form: { p: b.p, q: b.q, half } };
    b.solid = world.add(up > 0.96 ? block(p.x, p.z, Math.atan2(-x.z, x.x), half.x, half.z, p.y - half.y, p.y + half.y, { ...extra, fence: p.y - half.y + 0.6 }) : Object.assign(rockSolid(b.hull, m4.compose(p, b.q, ONE), 14), extra)); b.up = up;
    b.solid.wake = () => { if (debris.full) return null; topple(b, V(), V()); return b.body; };
  }
  function topple(b, v, w) {
    if (b.body) { b.body.v.add(v); b.body.w.add(w); return; } const was = b.p.clone(); drop(b); dirty = true; moved(was);
    b.body = debris.add({ p: b.p, q: b.q, half: b.half, solid: true, bounce: 0.12, points: b.points, size: ONE, v, w, move: (p, q) => { b.p.copy(p); b.q.copy(q); draw(b); }, land: (speed, p) => fx?.clang(p, clamp(speed / 12)), rest: () => { b.body = null; settle(b); moved(b.p); return b.solid; } });
    if (!b.body) settle(b);
  }
  for (const b of list) { fill(b); if (!b.out) settle(b); }
  /** What it stands on is still under it, and not all to one side. */
  function steady(b) {
    let n = 0, x = 0, z = 0; const { solid } = b; world.remove(solid);
    for (const [u, v, w] of b.points) { a.set(u, v, w).applyQuaternion(b.q).add(b.p); if (world.floorAt(a.x, a.z, a.y + 0.1) > a.y - 0.06) { n++; x += a.x - b.p.x; z += a.z - b.p.z; } } world.add(solid); return n > 1 && Math.hypot(x / n, z / n) < 0.17;
  }
  return {
    object: mesh, list, steady,
    /** Guns left lying about, [{ id, x, z, yaw }], for whoever looks after loose ones. */
    left: place.left.map(([id, x, z, yaw]) => ({ id, x, z, yaw })),
    set fx(f) { fx = f; },
    /** n rounds are taken out of one. */
    take(b, n) { b.left = Math.max(0, b.left - n); dirty = true; fill(b); },
    /** An explosion at p throws those near it. */
    blast(p, power, hit) {
      const k = Math.cbrt(power);
      for (const b of list) {
        if (b.out) continue; c.copy(b.p).sub(p); const far = Math.max(0, c.length() - b.half.x); if (far > 3.2 * k) continue;
        if (far > 0.5 && hit?.solid !== b.solid) { const n = c.length(), w = world.ray(p, d.copy(c).multiplyScalar(1 / n), n - b.half.x, true); if (w && w.s !== b.solid && !w.s.ammo && !w.s.barrel) continue; } // a wall in between
        const push = (1 - far / (3.2 * k)) * k; if (push < 0.12) continue; c.setY(0); if (c.lengthSq() < 1e-4) c.set(rnd(), 0, rnd()); c.normalize(); d.crossVectors(UP, c).multiplyScalar(push * R1(3, 7)).add(V(0, rnd(3), 0)); topple(b, c.clone().multiplyScalar(push * R1(2.6, 4.2)).setY(push * R1(2.2, 4)), d.clone());
      }
    },
    /** Lets go of any within r of a place that have lost what they stood on. */
    unsettle(p, r) { for (const b of list) if (b.solid && b.p.distanceTo(p) < r + 0.3 && !steady(b)) topple(b, V(), V(rnd(0.3), 0, rnd(0.3))); },
    /** Lays them out afresh, for a new run: boxes [{ kind, x, z, yaw }] and guns left lying [{ id, x, z, yaw }], in the world. */
    arrange(spots, guns) {
      this.reset(); const to = [...spots]; for (const b of list) {
        const i = to.findIndex((s) => s.kind === b.kind), s = i < 0 ? null : to.splice(i, 1)[0]; drop(b); b.out = !s; b.left = s ? b.most : 0; fill(b); if (!s) { b.p0.y = b.p.y = -1e3; continue; }
        const { size: [L, H, D] } = KINDS[b.kind], at = stand(s.x, s.z, s.yaw, L, D); b.q0.copy(at.q); b.p0.set(s.x, at.y - 0.004, s.z).add(V(0, H / 2, 0).applyQuaternion(at.q)); b.p.copy(b.p0); b.q.copy(b.q0); settle(b);
      }
      this.left.length = 0; this.left.push(...guns); seen = -1;
    },
    /** One of them is filled up again. */
    refill(b) { b.left = b.most; fill(b); },
    /** Full again, and back where they belong. */
    reset() { const was = dirty; for (const b of list) { b.body = null; b.left = b.out ? 0 : b.most; fill(b); if (was && !b.out) { b.p.copy(b.p0); b.q.copy(b.q0); settle(b); } } dirty = false; return was; },
    /** version: of the walls, which some may be leaning on. */
    update(version) { if (version !== seen) { seen = version; for (const b of list) if (b.solid && !steady(b)) topple(b, V(), V(rnd(0.3), 0, rnd(0.3))); } },
  };
}
