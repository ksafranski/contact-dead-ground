// Every painted surface (kit/textures.js) by name, one material that can put any of them on anything, and things made of them: blocks, steel beams, tank traps, iron sheets.
// To add a surface: paint it, give it a line in SURFACES, and it is in the workshop. To put pieces on a map: its `built(put, tools)`, see buildBuilt() below.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, noise3, rng } from '../kit/noise.js';
import { patch } from '../kit/materials.js';
import { GLSL_SURF, LAYER, SURF } from '../kit/textures.js';
import { block, plank, post, rockSolid } from '../kit/world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** name; per: how many metres of a thing one repeat covers; tone: what its color is multiplied by; metal: how much of it shines as metal where it is smooth; built: made by people; laid: in courses or waves, which have to run true with the shape it is put on. */
export const SURFACES = {
  soil: { name: 'Trodden soil', per: 2.4 }, turf: { name: 'Turf', per: 1.8 }, litter: { name: 'Needles', per: 2 }, gravel: { name: 'Gravel', per: 1.6, tone: [0.9, 0.88, 0.84] },
  sand: { name: 'Sand', per: 2.4 }, dirt: { name: 'Loose dirt', per: 2.2 }, mud: { name: 'Cracked mud', per: 2.6, tone: [0.88, 0.88, 0.88] }, moss: { name: 'Moss', per: 1.5 },
  rock: { name: 'Gritstone', per: 2.4, tone: [0.66, 0.63, 0.58] }, slate: { name: 'Slate', per: 2.3 }, sandstone: { name: 'Sandstone', per: 2.8, tone: [0.8, 0.81, 0.82] },
  stone: { name: 'Dressed stone', per: 1.6, tone: [0.74, 0.7, 0.63], built: true }, brick: { name: 'Brick', per: 2.04, laid: true, built: true }, concrete: { name: 'Concrete', per: 2.2, tone: [0.82, 0.81, 0.79], built: true },
  steel: { name: 'Painted steel', per: 1.3, metal: 0.25, built: true }, iron: { name: 'Corrugated iron', per: 1.84, metal: 0.3, laid: true, built: true }, slates: { name: 'Roof slates', per: 2.1, laid: true, built: true }, cobbles: { name: 'Cobbles', per: 2, tone: [0.9, 0.9, 0.9], laid: true, built: true },
};
const LAYERS = Object.keys(LAYER).length, table = (f) => { const all = Array.from({ length: LAYERS }, () => f({ per: 1 })); for (const k in SURFACES) all[LAYER[k]] = f(SURFACES[k]); return all; };

/** How a piece looks is told by its color in the batch: which surface (r), how mossy (g) and how sooty (b), each 0 to 1. aFoot: how far each corner is above the ground, m. */
export function surfaceMaterial() {
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.9 }), {
    key: 'surface', bent: true, uniforms: { ...SURF, uPer: { value: table((s) => 1 / s.per) }, uTone: { value: table((s) => new THREE.Vector3(...(s.tone ?? [1, 1, 1]))) }, uShine: { value: table((s) => s.metal ?? 0) }, uRoam: { value: table((s) => (s.laid ? 0 : 1)) } },
    vertexPars: `attribute float aFoot; varying vec3 vP, vON, vWN, vAx, vAy, vAz, vKind; varying float vFoot; varying vec4 vHow; uniform float uPer[${LAYERS}], uShine[${LAYERS}], uRoam[${LAYERS}]; uniform vec3 uTone[${LAYERS}]; varying vec3 vTone;`,
    vertex: `mat3 bM = mat3(modelMatrix) * mat3(batchingMatrix); vec3 kind = getBatchingColor(getIndirectIndex(gl_DrawID)).rgb; int which = int(kind.r + .5); vKind = kind; vHow = vec4(uPer[which], uShine[which], fract(float(getIndirectIndex(gl_DrawID)) * vec2(.6180, .7549))); vTone = uTone[which];
      vAx = bM[0]; vAy = bM[1]; vAz = bM[2]; vP = position + uRoam[which] * vec3(vHow.z * 5., vHow.w * 7., vHow.z * 11.); /* no two alike */ vON = normal; vWN = bM * normal; vFoot = aFoot;`,
    fragmentPars: `${GLSL_SURF}\nvarying vec3 vP, vON, vWN, vAx, vAy, vAz, vKind, vTone; varying float vFoot; varying vec4 vHow;`,
    surface: /* glsl */ `
      vec3 N = normalize(vWN), on = normalize(vON), c, n; float h, o, r; wrapped(vP * vHow.x, on, floor(vKind.r + .5), c, h, n, o, r);
      vec3 side = abs(on); vec2 lie = (side.y > .55 ? vP.xz : side.x > side.z ? vP.zy : vP.xy) + vHow.zw * 9.; vec4 a = noiseAt(lie * .13), b = noiseAt(lie * .71 + .4); vec2 ldx = dFdx(lie) * .66, ldy = dFdy(lie) * .66; float mid = a.g * .55 + b.g * .45;
      base = c * vTone * mix(.76, 1.24, a.r) * mix(.93, 1.07, vHow.w); metal = vHow.y * smoothstep(.78, .55, r);
      // Moss where it is sheltered, earth splashed up its foot, and soot
      float moss = smoothstep(.35, .8, N.y * .8 + (mid - .5) * 1.5 + (1. - o) * .5) * smoothstep(.82 - vKind.g * .62, .92 - vKind.g * .62, a.g * .7 + b.b * .3) * step(.01, vKind.g), foot = smoothstep(.34, -.06, vFoot + (mid - .5) * .5), soot = smoothstep(.12, .7, vKind.b + (b.b - .5) * .7) * step(.01, vKind.b);
      if (moss > .01) { Surf m = flat1(lie * .66, 14., ldx, ldy); moss = smoothstep(.3, .7, moss + (m.h - h) * .5); base = mix(base, m.c * .8, moss); o = mix(o, m.o, moss); } base = mix(base, base * vec3(.56, .47, .37) + vec3(.012, .009, .006), foot * .85); base = mix(base, vec3(.017, .016, .015), soot * .9);
      float cover = max(max(moss, foot * .7), soot); metal *= 1. - cover; rough = mix(r, .96, cover); cavity = mix(1., o, .92); bent = normalize(mat3(vAx, vAy, vAz) * mix(n, on, moss * .5));`,
  });
}
const look = (of, moss = 0, soot = 0, to = new THREE.Color()) => { if (!(of in SURFACES)) throw new Error(`there is no such surface as “${of}”: SURFACES in assets/surfaces.js`); return to.setRGB(LAYER[of], moss, soot); };

// ── Shapes ────────────────────────────────────────────────────────────────
const listed = (g) => { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i)); return g; };
/** A block, long, high and deep, m, with its edges taken off by `edge` and knocked about by `worn` (0 to 1). taper: how much narrower the top is, 0 to 1. */
function boxy([long, high, deep], { edge = 0.018, worn = 0.4, taper = 0, seed = 1 } = {}) {
  const H = [long / 2, high / 2, deep / 2], rows = H.map((h) => { const n = Math.max(1, Math.ceil((h - edge) / 0.16)); return [-h, ...Array.from({ length: n + 1 }, (_, i) => lerp(-h + edge, h - edge, i / n)), h]; }), g = new THREE.BoxGeometry(long, high, deep, rows[0].length - 1, rows[1].length - 1, rows[2].length - 1); g.deleteAttribute('uv'); g.deleteAttribute('normal');
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)].map((c, k) => rows[k][Math.round(((c + H[k]) / (2 * H[k])) * (rows[k].length - 1))]); p.setXYZ(i, ...v); }
  const m = mergeVertices(g, 1e-4), q = m.attributes.position;
  for (let i = 0; i < q.count; i++) {
    const v = [q.getX(i), q.getY(i), q.getZ(i)], out = v.map((c, k) => H[k] - Math.abs(c) < 1e-4), n = out.filter(Boolean).length, chip = n > 1 ? edge * 0.4 + worn * 0.13 * Math.max(0, noise3(v[0] * 3.3 + seed * 9, v[1] * 3.3, v[2] * 3.3 + seed) - 0.56) * 2.4 : 0;
    const [x, y, z] = v.map((c, k) => c - (out[k] ? Math.sign(c) * chip * (n > 2 ? 1.2 : 1) : 0) + (noise3(v[0] * 1.7 + seed * 3, v[1] * 1.7 + k * 7, v[2] * 1.7) - 0.5) * 0.012 * worn), s = 1 - taper * clamp(y / high + 0.5); q.setXYZ(i, x * s, y, z * s);
  }
  m.computeVertexNormals(); return listed(m);
}
/** A rolled steel beam lying along x: high, wide, and how thick its flanges and its web are, m. */
function beam(long, { high = 0.24, wide = 0.2, flange = 0.024, web = 0.018 } = {}) {
  const h = high / 2, w = wide / 2, t = web / 2, f = h - flange, s = new THREE.Shape([[-w, -h], [w, -h], [w, -f], [t + 0.012, -f], [t, -f + 0.012], [t, f - 0.012], [t + 0.012, f], [w, f], [w, h], [-w, h], [-w, f], [-t - 0.012, f], [-t, f - 0.012], [-t, -f + 0.012], [-t - 0.012, -f], [-w, -f]].map(([x, y]) => new THREE.Vector2(x, y)));
  return listed(new THREE.ExtrudeGeometry(s, { depth: long, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -long / 2).rotateY(Math.PI / 2));
}
/** Three beams bolted together crosswise: whichever way it lies it stands on three ends. Stood up so, its middle at the origin. */
const STAND = new THREE.Quaternion().setFromUnitVectors(V(1, 1, 1).normalize(), V(0, 1, 0)), CROSS = [new THREE.Quaternion(), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0))].map((q) => STAND.clone().multiply(q)), ASIDE = [V(0, 0.09, -0.09), V(-0.09, 0, 0.09), V(0.09, -0.09, 0)].map((v) => v.applyQuaternion(STAND)), HOG = { high: 0.17, wide: 0.15, flange: 0.02, web: 0.016 };
function hedgehog(long) {
  const legs = CROSS.map((q, i) => beam(long, HOG).applyQuaternion(q).translate(...ASIDE[i].toArray())), plates = CROSS.map((q) => listed(new THREE.BoxGeometry(0.42, 0.42, 0.014).toNonIndexed()).applyQuaternion(q)); return mergeGeometries([...legs, ...plates]);
}
/** What is left of a brick wall, or a brick pier (whole: true), course by course: its ends are toothed and its top is broken down in steps. */
const BRICK = SURFACES.brick.per / 8, ROW = SURFACES.brick.per / 24;
function bricks([long, high, deep], seed = 1, whole = false) {
  const cols = Math.max(1, Math.round(long / BRICK)), rows = Math.max(1, Math.round(high / ROW / 2)) * 2, r = rng(seed * 71 + 5), list = [], tall = Array.from({ length: cols }, (_, i) => (whole ? rows : Math.max(3, Math.round(rows * (0.5 + 0.62 * noise3(i * 0.19 + seed * 5.3, seed, 0.5) - 0.24 * Math.abs((i + 0.5) / cols - 0.5) + r() * 0.05)))));
  const box = (x0, x1, j) => { const g = new THREE.BoxGeometry(x1 - x0, ROW, deep + (whole ? 0 : (r() - 0.5) * 0.004)); g.translate((x0 + x1) / 2, (j + 0.5 - rows / 2) * ROW, 0); list.push(listed(g)); }, from = -Math.floor(cols / 2) * BRICK;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { if (tall[i] <= j) continue; let k = i; while (k + 1 < cols && tall[k + 1] > j) k++; const half = !whole && j % 2 ? BRICK / 2 : 0; box(from + i * BRICK + half, from + (k + 1) * BRICK + (half && k < cols - 1 ? half : 0), j); i = k; }
  return Object.assign(mergeGeometries(list), { tall: tall.map((n) => n * ROW), from, foot: (-rows / 2) * ROW });
}
/** Corrugated iron, x across the waves and y up them. They are in the painting: here only its edges run in and out, so it looks right against the sky as well. */
function sheet([wide, high], seed = 1, bent = 0.3) {
  const WAVE = SURFACES.iron.per / 24, n = Math.round((wide / WAVE) * 4), m = 6, r = rng(seed * 31), pos = [], nor = [], idx = [], side = [r(), r(), r(), r()];
  for (const face of [1, -1]) { const start = pos.length / 3; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const u = i / n - 0.5, v = j / m - 0.5, x = u * wide, y = v * high, curl = bent * (0.16 * Math.max(0, Math.abs(u) - 0.3) * (u > 0 ? side[0] : -side[1]) + 0.3 * Math.max(0, Math.abs(v) - 0.3) ** 1.5 * (v > 0 ? side[2] : -side[3])); pos.push(x, y, 0.009 * Math.cos((x / WAVE) * 6.2832) + curl + face * 0.0015); nor.push(0, 0, face); } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = start + j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(...(face > 0 ? [a, b, c, b, d, c] : [a, c, b, b, c, d])); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
/** The pieces there are. size: long, high, deep, m; of: what it is made of unless one says otherwise; shape(size, seed, piece); metal: bullets ring on it. */
export const PIECES = {
  block: { name: 'Block', size: [1.6, 0.8, 0.6], of: 'concrete', shape: (s, seed, o) => boxy(s, { seed, worn: o.worn ?? 0.5, taper: o.taper ?? 0 }) },
  tooth: { name: 'Dragon’s tooth', size: [1.15, 1, 1.15], of: 'concrete', shape: (s, seed, o) => boxy(s, { seed, worn: o.worn ?? 0.6, edge: 0.03, taper: 0.55 }) },
  bricks: { name: 'Brick wall', size: [BRICK * 9, ROW * 18, 0.24], of: 'brick', shape: (s, seed, o) => bricks(s, o.seed ?? seed, o.whole) },
  beam: { name: 'Steel beam', size: [3.4, 0.24, 0.2], of: 'steel', metal: true, shape: ([long, high, wide]) => beam(long, { high, wide }) },
  hedgehog: { name: 'Hedgehog', size: [2.1, 1.3, 2.1], of: 'steel', metal: true, shape: ([long]) => hedgehog(long) },
  sheet: { name: 'Iron sheet', size: [1.84, 2.2, 0.03], of: 'iron', metal: true, shape: (s, seed, o) => sheet(s, seed, o.bent) },
};
/** How high the middle of a piece is when it stands on level ground. */
const middle = (kind, size) => (kind === 'hedgehog' ? (size[0] / 2) * 0.5774 + 0.07 : size[1] / 2);
/** Many pieces drawn in one go. list: [{ shape, of, moss, soot, p, q, foot(x, y, z) }]; foot: how high a place is above the ground. */
function drawn(list, material) {
  const sum = (f) => list.reduce((n, o) => n + f(o.shape), 0), mesh = new THREE.BatchedMesh(list.length, sum((g) => g.attributes.position.count), sum((g) => g.index.count), material), m4 = new THREE.Matrix4(), ONE = V(1, 1, 1), a = V();
  for (const o of list) {
    m4.compose(o.p, o.q, ONE); const p = o.shape.attributes.position, foot = new Float32Array(p.count); for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i).applyMatrix4(m4); foot[i] = o.foot(a.x, a.y, a.z); } o.shape.setAttribute('aFoot', new THREE.BufferAttribute(foot, 1));
    o.id = mesh.addInstance(mesh.addGeometry(o.shape)); mesh.setMatrixAt(o.id, m4); mesh.setColorAt(o.id, look(o.of, o.moss, o.soot));
  }
  mesh.castShadow = mesh.receiveShadow = true; mesh.renderOrder = 1; mesh.sortObjects = false; mesh.userData.triangles = sum((g) => g.index.count / 3); return mesh;
}

/**
 * What a map has standing about of concrete, steel and the like. It stays where it is: neither bullets nor explosions move it. place.built(put, tools) puts the pieces where they go:
 * put(kind, [x, z], { yaw, size, of, up, mid, on, pitch, roll, lie, sink, moss, soot, worn, taper, bent, whole, seed }), kind being one of PIECES and [x, z] in camp coordinates. up: how far above the ground its foot is, m, or mid: its middle; the ground at `on`, if that is somewhere else. Without either it stands on the
 * ground at its lowest corner, let in by `sink`. lie: it leans as the ground does. tools: { ground(x, z), jit(n), r() }.
 */
export function buildBuilt({ place, groundAt, world }) {
  const object = new THREE.Group(), list = [], { site } = place, r = rng(977); object.name = 'built'; if (!place.built) return { object, list };
  place.built((kind, [cx, cz], o = {}) => {
    const def = PIECES[kind]; if (!def) throw new Error(`there is no such piece as “${kind}”: PIECES in assets/surfaces.js`); const size = o.size ?? def.size, [x, z] = place.fromCamp(cx, cz), half = V(...size.map((s) => s / 2)), yaw = site.yaw + (o.yaw ?? 0), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(o.roll ?? 0, yaw, o.pitch ?? 0, 'YZX')), e = Math.max(0.3, Math.min(half.x, 1.2));
    if (o.lie) q.premultiply(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(groundAt(x - e, z) - groundAt(x + e, z), 2 * e, groundAt(x, z - e) - groundAt(x, z + e)).normalize()));
    // Down until its lowest corners are all in the ground, or as high up as it was told
    const p = V(x, 0, z), shape = def.shape(size, list.length + 1, o), P = shape.attributes.position, a = V(); let low = Infinity, drop = Infinity; const pts = []; for (let i = 0; i < P.count; i++) { a.fromBufferAttribute(P, i).applyQuaternion(q); pts.push([a.x, a.y, a.z]); low = Math.min(low, a.y); }
    if (o.up !== undefined || o.mid !== undefined) p.y = groundAt(...(o.on ? place.fromCamp(...o.on) : [x, z])) + (o.mid ?? o.up - low); else { for (const [u, v, w] of pts) if (v < low + 0.12) drop = Math.min(drop, groundAt(x + u, z + w) - v); p.y = drop - (o.sink ?? 0.05); }
    const s = { kind, of: o.of ?? def.of, moss: o.moss ?? 0.3, soot: o.soot ?? 0, shape, p, q, half, foot: (u, v, w) => v - groundAt(u, w), solids: [] }, extra = { ...(def.metal ? { metal: true } : null), built: s }, m4 = new THREE.Matrix4().compose(p, q, V(1, 1, 1)), M = new THREE.Matrix4().makeRotationFromQuaternion(q).elements, add = (t) => s.solids.push(world.add(t)); list.push(s);
    if (kind === 'hedgehog') { CROSS.forEach((c, i) => add(plank(ASIDE[i].clone().applyQuaternion(q).add(p), new THREE.Matrix4().makeRotationFromQuaternion(q.clone().multiply(c)).elements, V(half.x, HOG.high / 2, HOG.wide / 2), extra))); add(post(x, z, half.x * 0.62, p.y - half.y, p.y + half.y * 0.92, { ...extra, soft: true })); } // bullets go between its legs, and people round it
    else if (kind === 'bricks') { const c = Math.cos(yaw), n = Math.sin(yaw), { tall, from, foot } = shape; for (let i = 0; i < tall.length; ) { let k = i; while (k + 1 < tall.length && tall[k + 1] === tall[i]) k++; const u = from + ((i + k + 1) / 2) * BRICK; add(block(x + c * u, z - n * u, yaw, ((k - i + 1) / 2) * BRICK, half.z, p.y + foot, p.y + foot + tall[i], extra)); i = k + 1; } }
    else if (Math.max(Math.abs(M[1]), Math.abs(M[5]), Math.abs(M[9])) > 0.985 && !o.taper && kind !== 'tooth') { const flat = Math.hypot(M[0], M[2]) > 0.5, t = flat ? Math.atan2(-M[2], M[0]) : Math.atan2(M[8], M[10]), c = Math.cos(t), n = Math.sin(t), on = (u, v, w) => Math.abs(u * M[0] + v * M[1] + w * M[2]) * half.x + Math.abs(u * M[4] + v * M[5] + w * M[6]) * half.y + Math.abs(u * M[8] + v * M[9] + w * M[10]) * Math.max(half.z, 0.02), hy = on(0, 1, 0); add(block(p.x, p.z, t, on(c, 0, -n), on(n, 0, c), p.y - hy, p.y + hy, extra)); }
    else add(Object.assign(rockSolid(shape, m4, 22), extra));
    return s;
  }, { r, jit: (n) => (r() - 0.5) * n, ground: (x, z) => groundAt(...place.fromCamp(x, z)) });
  if (list.length) { const mesh = drawn(list, surfaceMaterial()); mesh.name = 'pieces'; mesh.computeBoundingSphere(); object.add(mesh); }
  return { object, list };
}

// ── For the workshop ──────────────────────────────────────────────────────
const names = (built) => Object.entries(SURFACES).filter(([, s]) => !!s.built === built).map(([k, { name }]) => [k, name]), slider = (key, label, def, more) => ({ key, label, type: 'range', min: 0, max: 1, step: 0.01, default: def, ...more });
/** One surface on a slab, a wall, a post and a ball, side by side. */
const show = (id, name, built, first, blurb) => ({
  id, name, category: 'Surfaces', blurb, length: 6.6, params: [{ key: 'of', label: 'Surface', type: 'select', options: names(built), default: first }, slider('moss', 'Moss', 0), slider('soot', 'Soot', 0)],
  create(v) {
    const now = { ...v }, at = (shape, x, y, z, yaw = 0) => ({ shape: listed(shape), of: now.of, moss: now.moss, soot: now.soot, p: V(x, y, z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), foot: () => 9 }), object = new THREE.Group();
    const list = [at(boxy([3.4, 0.4, 2.6], { worn: 0.1 }), 0, 0.2, 0.2), at(boxy([2.6, 1.9, 0.34], { worn: 0.1, seed: 4 }), 0, 1.35, -0.86), at(boxy([0.34, 1.3, 0.34], { worn: 0.2, seed: 7 }), -1.24, 1.05, 0.5, 0.5), at(new THREE.SphereGeometry(0.44, 48, 32), 0.98, 0.84, 0.46)], mesh = drawn(list, surfaceMaterial()); mesh.frustumCulled = false; object.name = id; object.add(mesh);
    return { object, set(k, x) { now[k] = x; for (const o of list) mesh.setColorAt(o.id, look(now.of, now.moss, now.soot)); } };
  },
});
export const SURFACE_SHOWS = [
  show('ground', 'Ground and rock', false, 'sand', 'What the land is covered with, and the kinds of rock, on a slab, a wall, a post and a ball.'),
  show('building', 'Building materials', true, 'brick', 'What people build with, on a slab, a wall, a post and a ball.'),
];
export const PIECE = {
  id: 'piece', name: 'Concrete and steel', category: 'Props', blurb: 'Pieces maps can have standing about. Bullets ring on the steel; nothing moves them.', length: 4.4,
  params: [{ key: 'kind', label: 'Piece', type: 'select', options: Object.entries(PIECES).map(([k, { name }]) => [k, name]), default: 'hedgehog', rebuild: true }, { key: 'of', label: 'Made of', type: 'select', options: [['', 'As usual'], ...names(true)], default: '', rebuild: true }, slider('moss', 'Moss', 0.3), slider('soot', 'Soot', 0)],
  create(v, { groundAt = () => 0 } = {}) {
    const def = PIECES[v.kind], now = { ...v }, y = groundAt(0, 0), o = { shape: def.shape(def.size, 2, {}), of: v.of || def.of, moss: v.moss, soot: v.soot, p: V(0, middle(v.kind, def.size) - 0.02, 0), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.5, 0)), foot: (a, b, c) => b + y - groundAt(a, c) }, mesh = drawn([o], surfaceMaterial()), object = new THREE.Group(); mesh.frustumCulled = false; object.name = 'piece'; object.add(mesh);
    return { object, set(k, x) { now[k] = x; mesh.setColorAt(o.id, look(o.of, now.moss, now.soot)); } };
  },
};
