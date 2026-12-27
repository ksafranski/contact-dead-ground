// A map (see maps/), put together: land, water, trees, grass, boulders and buildings.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm2, noise3, rng, lerp, smooth } from '../kit/noise.js';
import { patch } from '../kit/materials.js';
import { createWorld, rockSolid } from '../kit/world.js';
import { GLSL_SURF, LAYER, SURF } from '../kit/textures.js';
import { createDebris } from './debris.js';
import { range } from '../maps/range.js';
import { buildRuins } from './ruins.js';
import { buildBarrels } from './barrels.js';
import { buildAmmo } from './ammo.js';
import { buildBoards } from './boards.js';
import { buildBuilt } from './surfaces.js';
import { buildBushes } from './bushes.js';
import { buildHeavy } from './heavy.js';
import { buildFinds } from './finds.js';
import { FINDS } from '../maps/finds.js';
import { buildVehicles } from './vehicles.js';
import { makeGround, buildTerrain } from './terrain.js';
import { createGrass } from './grass.js';
import { plantTrees, buildTrees } from './trees.js';
import { buildWater } from './water.js';
import { air } from './air.js';
import { createStrewn } from './craters.js';
import { lighter } from '../kit/slim.js';
import { CARVED, PIECES, createRubble, pieceGeometry, plain } from './rubble.js';

/** Sorts n things into squares of a grid by where they stand. */
function squares(n, at, size) {
  const all = new Map();
  for (let i = 0; i < n; i++) { const [x, z] = at(i), k = `${Math.floor(x / size)},${Math.floor(z / size)}`; if (!all.has(k)) all.set(k, []); all.get(k).push(i); }
  return [...all.values()];
}

// ── Rocks ─────────────────────────────────────────────────────────────────
/** Boulder: a ball split by random fracture planes, then weathered with noise. Radius ~1. */
export function rockGeometry(seed, { detail = 24, cuts = 15, rough = 1, flat = 0.72 } = {}) {
  const r = rng(seed * 7919 + 13), planes = [];
  for (let i = 0; i < cuts; i++) {
    const y = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - y * y);
    planes.push([Math.cos(a) * s, y, Math.sin(a) * s, 0.6 + r() * 0.34]);
  }
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4);
  const p = g.attributes.position, sx = 0.85 + r() * 0.4, sz = 0.8 + r() * 0.4, o = seed * 17.3;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i); let d = 1.02;
    for (const [a, b, c, e] of planes) {
      const q = a * x + b * y + c * z;
      if (q > 0.05) { const v = e / q, h = Math.max(0.055 - Math.abs(d - v), 0) / 0.055; d = Math.min(d, v) - h * h * 0.055 * 0.25; }
    }
    const strata = Math.abs(noise3(x * 1.2 + o, y * 7, z * 1.2) - 0.5);
    d += rough * ((noise3(x * 2.3 + o, y * 2.3, z * 2.3) - 0.5) * 0.15 + (noise3(x * 6 + o, y * 6, z * 6) - 0.5) * 0.06 + (noise3(x * 15, y * 15 + o, z * 15) - 0.5) * 0.022 - Math.max(0, 0.05 - strata) * 0.5);
    p.setXYZ(i, x * d * sx, y * d * flat, z * d * sz);
  }
  g.computeVertexNormals();
  return g;
}
/** The kinds of rock a map's boulders and steep places may be of (its `rock`). tone: what its color is multiplied by; tile: repeats a metre; mossy: how readily moss takes. */
export const ROCKS = { rock: { name: 'Gritstone', tone: [0.6, 0.575, 0.53], tile: 0.42, mossy: 0.5 }, slate: { name: 'Slate', tone: [0.92, 0.92, 0.92], tile: 0.42, mossy: 0.4 }, sandstone: { name: 'Sandstone', tone: [0.7, 0.71, 0.72], tile: 0.34, mossy: 0.25 } };
export const rockUniforms = (kind = 'rock') => { const k = ROCKS[kind]; return { ...SURF, uTone: { value: new THREE.Color().setRGB(...k.tone) }, uMoss: { value: new THREE.Color(0x4a5224) }, uMossy: { value: k.mossy }, uLayer: { value: LAYER[kind] }, uTile: { value: k.tile } }; };
/** Stone, from the painted textures, wrapped round each piece and carried along when it moves. uLayer: which; uTile: how many repeats a metre. */
export function rockMaterial(u) {
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.9 }), {
    key: 'rock', uniforms: u, bent: true,
    vertexPars: 'attribute vec2 aFresh; varying vec2 vFresh; varying vec3 vP, vON, vWN, vAx, vAy, vAz; varying float vS, vLY; varying vec2 vPick;',
    vertex: `mat4 rockM = mat4(1.); float pick = 0.;
      #ifdef USE_INSTANCING
        rockM = instanceMatrix; pick = float(gl_InstanceID);
      #endif
      #ifdef USE_BATCHING
        rockM = batchingMatrix; pick = float(getIndirectIndex(gl_DrawID));
      #endif
      vec3 size = vec3(length(rockM[0].xyz), length(rockM[1].xyz), length(rockM[2].xyz)); vS = size.x; vPick = fract(vec2(pick * .6180, pick * .7549)); vP = position * size + vec3(vPick, vPick.x + vPick.y) * 9.;
      mat3 turned = mat3(modelMatrix) * mat3(rockM); vAx = turned[0] / size.x; vAy = turned[1] / size.y; vAz = turned[2] / size.z; vON = normal / size; vWN = mat3(vAx, vAy, vAz) * vON; vLY = position.y; vFresh = aFresh;`,
    fragmentPars: `${GLSL_SURF}\nvarying vec3 vP, vON, vWN, vAx, vAy, vAz; varying float vS, vLY; varying vec2 vPick, vFresh; uniform vec3 uTone, uMoss; uniform float uMossy, uLayer, uTile;`,
    surface: /* glsl */ `
      vec3 N = normalize(vWN), c, n; float h, o; wrapped(vP * uTile, normalize(vON), uLayer, c, h, n, o);
      vec3 up3 = abs(normalize(vON)); vec2 lie = up3.y > .55 ? vP.xz : up3.x > up3.z ? vP.zy : vP.xy; vec4 a = noiseAt(lie * .31), b = noiseAt(lie * .93 + .4); float mid = a.g * .6 + b.g * .4;
      float split = smoothstep(.32, .6, vFresh.x + (mid - .5) * .7), soot = smoothstep(.2, .85, vFresh.y + (b.b - .5) * .7);
      base *= mix(c * uTone * mix(.78, 1.24, a.r), (c * .55 + .2) * uTone * mix(.86, 1.14, b.r) * vec3(1.1, 1.09, 1.08), split * .8) * mix(.9, 1.1, vPick.x);
      // Moss on sheltered tops, damp and dirt toward the ground
      float moss = smoothstep(.42, .86, N.y + (mid - .5) * 1.3) * smoothstep(.78 - uMossy * .5, .86 - uMossy * .5, a.r * .7 + b.b * .3) * step(.12, vS) * (1. - split);
      base = mix(base, uMoss * (.35 + 1.3 * b.b), moss * .9); base = mix(base, base * vec3(.52, .44, .34), smoothstep(.05, -.45, vLY + (mid - .5) * .6) * mix(.8, .3, split)); base = mix(base, vec3(.016, .015, .014), soot * .86);
      cavity = mix(1., o, .9); rough = mix(mix(.9 - .12 * h, .98, moss), .97, soot); bent = normalize(mat3(vAx, vAy, vAz) * mix(n, normalize(vON), moss * .5));`,
  });
}

const ROUND = 12, BAND = 0.8, skins = new Map();
/** Points all over a stone, close enough together to tell where the ground meets it: its corners, and where those are few, places across its faces too. */
function skinOf(g) {
  if (skins.has(g)) return skins.get(g); const p = g.attributes.position, idx = g.index, all = [...p.array], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  if (p.count < 200) for (let t = 0; t < idx.count; t += 3) { a.fromBufferAttribute(p, idx.getX(t)); b.fromBufferAttribute(p, idx.getX(t + 1)); c.fromBufferAttribute(p, idx.getX(t + 2)); for (const [u, v] of [[0.33, 0.33], [0.5, 0.5], [0.5, 0], [0, 0.5], [0.25, 0.75], [0.75, 0.25]]) all.push(a.x * u + b.x * v + c.x * (1 - u - v), a.y * u + b.y * v + c.y * (1 - u - v), a.z * u + b.z * v + c.z * (1 - u - v)); }
  const skin = Float32Array.from(all); skins.set(g, skin); return skin;
}
/** How far a stone placed by m has to go down for the ground to meet it near its widest (BAND of the way out) all the way round, so that no side of it hangs clear. */
function hanging(g, m, groundAt) {
  const p = skinOf(g), e = m.elements, n = p.length / 3, wide = new Float32Array(ROUND), low = new Float32Array(ROUND).fill(Infinity), out = new Float32Array(n), way = new Uint8Array(n);
  for (let i = 0, k = 0; i < n; i++, k += 3) { const x = e[0] * p[k] + e[4] * p[k + 1] + e[8] * p[k + 2], z = e[2] * p[k] + e[6] * p[k + 1] + e[10] * p[k + 2], w = Math.floor((Math.atan2(z, x) / 6.2832 + 0.5) * ROUND) % ROUND; way[i] = w; out[i] = Math.hypot(x, z); wide[w] = Math.max(wide[w], out[i]); }
  for (let i = 0, k = 0; i < n; i++, k += 3) if (out[i] > wide[way[i]] * BAND) { const [x, y, z] = [0, 1, 2].map((c) => e[c] * p[k] + e[c + 4] * p[k + 1] + e[c + 8] * p[k + 2] + e[c + 12]); low[way[i]] = Math.min(low[way[i]], y - groundAt(x, z)); }
  return Math.max(0, ...low.filter((v) => v < Infinity));
}

/** The shapes of the boulders: the same on every map, and only copied out of here, so they are made once. */
let STONES = null;
function stones() {
  const variants = Array.from({ length: 6 }, (_, i) => plain(rockGeometry(i + 1, { detail: 26 }))), small = variants.map((_, i) => plain(rockGeometry(i + 1, { detail: 9 }))), rough = small.map((_, i) => plain(rockGeometry(i + 1, { detail: 3 }))), pieces = Array.from({ length: 7 }, (_, i) => pieceGeometry(i + 1));
  // What is drawn has far fewer triangles than what is stood on and blown apart: as near as makes no difference close by, and plainer from a few steps back
  const lean = (g, most, bend) => lighter(g, most, { bend, worn: 'aFresh', tone: 0.3 });
  return { variants, small, rough, pieces, drawn: new Map([...variants.map((g) => [g, lean(g, 0.005, 0.24)]), ...small.map((g) => [g, lean(g, 0.008, 0.3)])]), middling: variants.map((g) => lean(g, 0.011, 0.42)) };
}
/** strewn: from createStrewn, told of the pebbles. The group's userData.rubble is what explosions work on (rubble.js). */
function rocks(map, ground, amount, world, strewn, debris, changed, soon) {
  const { site, pool, mid } = map;
  const group = new THREE.Group(), mat = rockMaterial(rockUniforms(map.land.rock)); group.name = 'rocks'; group.userData.rubble = { refine() {}, scatter: () => [], blast: () => [], unsettle() {}, settle() {} };
  const { variants, small, rough, pieces, drawn, middling } = (STONES ??= stones()), lists = variants.map(() => []), far = small.map(() => []);
  const pebble = [rockGeometry(21, { detail: 1, cuts: 9 }), rockGeometry(22, { detail: 0, cuts: 5 })], plists = [[], []]; // the second for the smallest
  const rise = (x, z, e) => [(ground.groundAt(x + e, z) - ground.groundAt(x - e, z)) / (2 * e), (ground.groundAt(x, z + e) - ground.groundAt(x, z - e)) / (2 * e)], tilt = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), lie = new THREE.Vector3();
  /** sink: how high its middle is, in its own size, before it is let down to where it lies. bed: whether it is; those standing in the water at a height of their own are not. */
  const place = (list, x, z, s, yaw, sink, r, g, y = ground.groundAt(x, z), bed = true) => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.5, yaw, (r() - 0.5) * 0.5));
    // They settle into a slope and don't perch on it, the big ones deeper
    if (s > 0.3 || bed) { const [a, b] = rise(x, z, Math.max(s * 0.8, 0.05)); q.premultiply(tilt.setFromUnitVectors(UP, lie.set(-a, 1, -b).normalize())); if (s > 0.3) sink -= Math.min(0.3, Math.hypot(a, b) * 0.4); }
    m.compose(new THREE.Vector3(x, y + s * sink, z), q, new THREE.Vector3(s, s * lerp(0.8, 1.15, r()), s));
    if (g && bed) m.elements[13] -= Math.min(hanging(g, m, ground.groundAt), s * 0.5);
    if (s > 0.16 && g) m.solid = world.add(rockSolid(g, m, s > 0.7 ? 34 : 18)); list.push(m);
  };
  const r = rng(77);
  if (amount > 0) for (const [x, z, s, yaw, v] of map.boulders) place(lists[v], x, z, s, yaw, 0.24, r, variants[v]);
  // Along the burn and round the pool; flat ones to step across on where the path meets it
  const wet = rng(404), crossings = [map.ford ?? []].flat().map((cross) => ({ cross, ford: ground.course.line.reduce((b, p) => (Math.hypot(p.x - cross.x, p.z - cross.z) < Math.hypot(b.x - cross.x, b.z - cross.z) ? p : b)) }));
  if (amount > 0) for (const { cross, ford } of crossings) for (const [a, o, s] of cross.stones ?? [[-1.02, 0.1, 0.42], [-0.3, -0.18, 0.4], [0.38, 0.12, 0.44], [1.04, -0.08, 0.4]]) { const x = ford.x - ford.tz * a + ford.tx * o, z = ford.z + ford.tx * a + ford.tz * o; place(far[Math.floor(wet() * 6)], x, z, s, wet() * 6.283, 0, wet, small[0], ford.y + 0.06 - s * 0.6, false); }
  for (const p of ground.course.line) for (const side of [-1, 1]) if (wet() < 0.26 * amount && crossings.every(({ ford }) => Math.hypot(p.x - ford.x, p.z - ford.z) > 1.6) && !map.bare?.(p.x, p.z)) { const v = Math.floor(wet() * 6), a = side * p.w * (0.55 + wet() * 0.85), s = 0.09 + wet() ** 2.4 * (0.34 + p.fall * 0.8), x = p.x - p.tz * a, z = p.z + p.tx * a, swept = (p.fall > 0.2 && s < 0.2) || (map.heavy ?? []).some(({ at }) => Math.hypot(x - at[0], z - at[1]) < 2.4); place(swept ? [] : far[v], x, z, s, wet() * 6.283, 0.12, wet, swept ? null : small[v]); } // small ones don't stay put in the falls, and whoever dug a heavy weapon in threw them out
  // Ledges the burn drops over: stones wedged across it, the outer ones bigger
  const jam = rng(515); if (amount > 0) for (const f of ground.course.falls) for (let k = -2; k <= 2; k++) {
    const a = (k / 2) * f.w * 1.02 + (jam() - 0.5) * 0.3, o = -0.08 + (jam() - 0.5) * 0.3, s = (Math.abs(k) > 1 ? 0.34 : 0.2) + jam() * 0.16, v = Math.floor(jam() * 6); if (Math.abs(k) < 2 && jam() < 0.3) continue;
    const x = f.x - f.tz * a + f.tx * o, z = f.z + f.tx * a + f.tz * o; place(far[v], x, z, s, jam() * 6.283, 0, jam, small[v], Math.min(f.y - s * (Math.abs(k) > 1 ? 0.25 : 0.62), ground.groundAt(x + f.tx * s * 0.5, z + f.tz * s * 0.5) + s * 0.3)); // sitting on the bed, not hung in the water
  }
  if (pool) for (let i = 0; i < 46 * amount; i++) { const v = Math.floor(wet() * 6), a = wet() * 6.283, d = 0.84 + wet() * 0.4; place(far[v], pool.x + Math.cos(a) * pool.rx * d, pool.z + Math.sin(a) * pool.rz * d, 0.12 + wet() ** 3 * 0.75, wet() * 6.283, 0.12, wet, small[v]); }
  const clear = (x, z) => !(map.road?.off(x, z)?.d < 2.6); for (let i = 0; i < (map.span ? 460 : 300) * amount; i++) {
    const d = 6 + Math.pow(r(), 0.7) * 120, a = r() * 6.283, x = Math.cos(a) * d, z = Math.sin(a) * d, k = r(), v = Math.floor(r() * 6);
    if (fbm2(x * 0.06 + 9, z * 0.06, 3) < 0.45 || ground.dirtAt(x, z) > 0.9 || Math.hypot(x - site.x, z - site.z) < 13 || ground.course.bedAt(x, z, ground.groundAt(x, z)) > 0.3 || map.bare?.(x, z) || !clear(x, z)) continue;
    place(far[v], x, z, 0.18 + Math.pow(k, 4) * (1 + d * 0.022), r() * 6.283, 0.14, r, small[v]);
  }
  // Outcrops: half buried in the steep places
  const span = map.span ?? 150, more = (span / 150) ** 2; for (let i = 0, n = 0; i < 2600 * more && n < 130 * more * amount; i++) {
    const x = mid[0] + 2 + (wet() - 0.5) * span, z = mid[1] - 4 + (wet() - 0.5) * span, k = wet(), v = Math.floor(wet() * 6), e = 1.2, steep = Math.hypot(ground.groundAt(x + e, z) - ground.groundAt(x - e, z), ground.groundAt(x, z + e) - ground.groundAt(x, z - e)) / (2 * e);
    if (steep < 0.42 + wet() * 0.3 || Math.hypot(x - site.x, z - site.z) < 11.5 || map.bare?.(x, z) || map.road?.off(x, z)?.d < 3.4 || ground.course.bedAt(x, z, ground.groundAt(x, z)) > 0.1) continue; n++;
    place(far[v], x, z, 0.35 + k * k * 1.5, r() * 6.283, -0.12, wet, small[v]);
  }
  for (let i = 0; i < 5200 * amount; i++) {
    let d = 0.35 + Math.pow(r(), 0.8) * 17, a = r() * 6.283, x = Math.cos(a) * d, z = Math.sin(a) * d; const k = r(); if (map.road) { const { line } = map.road, p = line[Math.floor(r() * line.length)]; d = r() ** 0.7 * 2.6; x = p.x + Math.cos(a) * d; z = p.z + Math.sin(a) * d; if (ground.course.bedAt(x, z, ground.groundAt(x, z)) > 0.2) continue; } // about the start, or all along the road
    if (r() > 0.12 + ground.dirtAt(x, z)) continue;
    const s = 0.008 + Math.pow(k, 5) * 0.06, v = s < 0.02 ? 1 : 0; place(plists[v], x, z, s, r() * 6.283, 0.3, r, pebble[v]);
  }
  // Boulders go out in one draw, each skipped when out of view
  const kinds = [...variants.map((g, i) => [g, lists[i]]), ...small.map((g, i) => [g, far[i]])].filter(([, list]) => list.length), sum = (f) => kinds.reduce((n, k) => n + f(k), 0);
  if (kinds.length) {
    const own = [...kinds.map(([g]) => drawn.get(g)), ...rough, ...middling, ...pieces, ...Array(CARVED).fill(variants[0])], size = (f) => own.reduce((n, g) => n + f(g), 0);
    const m = new THREE.BatchedMesh(sum(([, l]) => l.length) + PIECES, size((g) => g.attributes.position.count), size((g) => g.index.count), mat), coarse = rough.map((g) => m.addGeometry(g)), half = middling.map((g) => m.addGeometry(g)), each = [];
    for (const [g, list] of kinds) { const id = m.addGeometry(drawn.get(g)), v = Math.max(variants.indexOf(g), small.indexOf(g)), mid = variants.includes(g) ? half[v] : id; for (const x of list) { const n = m.addInstance(id), e = x.elements; m.setMatrixAt(n, x); each.push({ n, m: x, v, at: new THREE.Vector3(e[12], e[13], e[14]), size: Math.hypot(e[0], e[1], e[2]), fine: id, mid, plain: coarse[v], now: id, solid: x.solid, gone: false }); } }
    group.userData.rubble = createRubble({ mesh: m, each, shapes: variants, pieces, ids: pieces.map((g) => m.addGeometry(g)), world, debris, changed, soon });
    m.castShadow = m.receiveShadow = true; m.renderOrder = 1; m.frustumCulled = false; m.sortObjects = false; m.userData.triangles = sum(([g, l]) => (g.index.count / 3) * l.length); group.add(m);
  }
  pebble.forEach((g, i) => {
    const list = plists[i]; for (const cell of squares(list.length, (k) => [list[k].elements[12], list[k].elements[14]], 9)) {
      const m = new THREE.InstancedMesh(g, mat, cell.length); cell.forEach((k, j) => { m.setMatrixAt(j, list[k]); strewn.add(m, j, list[k].elements[12], list[k].elements[14], true); });
      m.computeBoundingSphere(); m.castShadow = i === 0; m.receiveShadow = true; m.renderOrder = 1; group.add(m);
    }
  });
  return group;
}

const slider = (key, label, def, max = 1, min = 0) => ({ key, label, type: 'range', min, max, step: 0.01, default: def, rebuild: true });
export const FIELD = {
  id: 'field', name: 'Highland field', category: 'Terrain', blurb: 'Hills, woods and a stream, with ruins on the ridge. Changes rebuild the ground.', length: 14,
  params: [slider('hills', 'Hill height', 1, 2), slider('grass', 'Grass', 1, 1.5), slider('dirt', 'Bare dirt', 0.5), slider('rocks', 'Rocks', 1, 2)],
  /** place: which map. */
  create(v, place = range) {
    const ground = makeGround(v, place), object = new THREE.Group(), wood = plantTrees(ground, place); object.name = 'field';
    const { dispose: clearLand, mesh, hills, surfaceAt, chart, update: refine, dig, press, heal } = buildTerrain(ground, wood), strewn = createStrewn(), world = createWorld({ ground: surfaceAt }), debris = createDebris({ world, people: () => people() }); const later = [], soon = (f) => { later.push(f); }; let people = () => [], version = 0, stale = 0, fx = null;
    /** Something that stood still has gone, or has come to rest. at, r: where, if it might have been in the water. */
    const wet = [], changed = (at, r) => { stale ||= 0.12; if (at && !wet.some((w) => w.r === r && Math.hypot(w.x - at.x, w.z - at.z) < 0.6)) wet.push({ x: at.x, z: at.z, r }); }; // wet: where the water has to be measured again. One place a frame: a shed that comes down would otherwise stop everything for a moment
    const land = { ...ground, groundAt: surfaceAt }, stones = rocks(place, land, v.rocks, world, strewn, debris, changed, soon), { rubble } = stones.userData, water = buildWater({ ...land, world }), turf = createGrass({ chart, heightAt: surfaceAt, amount: v.grass }), trees = buildTrees({ place, list: wood, ...land, world, strewn, people: () => people(), changed, press }), { timber } = trees;
    object.add(mesh, stones, trees.object, turf.object, water.object);
    const dressed = rockUniforms(); dressed.uTone.value.setRGB(0.74, 0.7, 0.63); dressed.uMossy.value = 0.42; dressed.uLayer.value = LAYER.stone; dressed.uTile.value = 0.62;
    const ruins = buildRuins({ place, groundAt: surfaceAt, waterAt: ground.course.waterAt, world, debris, material: rockMaterial(dressed), rock: (seed) => rockGeometry(seed, { detail: 5, cuts: 11 }) }); object.add(ruins.object);
    const barrels = buildBarrels({ place, groundAt: surfaceAt, world, debris, moved: (at) => { changed(); ruins.stir(at); } }), ammo = buildAmmo({ place, groundAt: surfaceAt, world, debris, moved: (at) => { changed(); ruins.stir(at); } }); const boards = buildBoards({ place, base: ruins.base, stones: ruins.stones, groundAt: surfaceAt, world, debris, moved: (at) => { changed(at, 1); ruins.stir(at); } }); const built = buildBuilt({ place, groundAt: surfaceAt, world }); for (const { p, half } of built.list) strewn.clear(p.x, p.z, Math.max(half.x, half.z) * 0.9); const finds = buildFinds({ place, groundAt: surfaceAt, world }); for (const f of finds.list) strewn.clear(f.x, f.z, FINDS[f.kind].r * 0.75); const bushes = buildBushes({ place, trees: wood, groundAt: surfaceAt, course: ground.course, world, strewn }); object.add(built.object, finds.object, bushes.object); const heavy = buildHeavy({ place, groundAt: surfaceAt, world, debris, moved: (at) => { changed(); if (at) ruins.stir(at); } }), vehicles = buildVehicles({ place, groundAt: surfaceAt, waterAt: ground.course.waterAt, world, debris, stir: (at) => ruins.stir(at), ram: (s, p, dir, speed) => { if (s.barrel) { barrels.ram(s.barrel, dir, speed); return 0.85; } const kept = heavy.ram(s, p, dir, speed); if (kept !== null) return kept; timber.ram(s, p, dir, speed); return 0; } }); for (const { at: [x, z] } of place.cars ?? []) strewn.clear(x, z, 2); object.add(vehicles.object); let shaken = 0; object.add(barrels.object, ammo.object, boards.object, heavy.object); for (const { at: [x, z] } of place.heavy ?? []) strewn.clear(x, z, 3); for (const { p } of ammo.list) strewn.clear(p.x, p.z, 0.42); ruins.survey();
    const hearths = (place.hearths ?? []).map(([x, z]) => { const [u, v] = place.fromCamp(x, z); return { p: new THREE.Vector3(u, surfaceAt(u, v), v), wait: 0, out: false }; });
    // What stands still, for the wide shadow map; the land itself only casts there
    for (const o of [trees.object, ruins.object, barrels.object, ammo.object, boards.object, built.object, finds.object, bushes.object, object.getObjectByName('rocks')]) o.traverse((m) => { if (m.castShadow && m.layers.isEnabled(0) && !m.userData.near) m.layers.enable(1); });
    object.add(hills);
    // Too small to be missed in a reflection
    const slight = [turf.object, bushes.object, ...trees.object.children.filter((o) => o.userData.low)];
    /** How far the ground may move: whatever still stands keeps what it stands on, and so do the banks of the water. */
    const standing = (x, z, r) => { const near = [...world.around(x, z, r)].filter((s) => { if (s.bit || s.log || s.barrel || s.ammo || s.board?.fallen) return false; const y = surfaceAt(s.x, s.z); return s.low < y + 0.5 && s.top > y - 0.25; }); return (px, pz) => { const y = surfaceAt(px, pz); let k = 1 - smooth(0.15, 0.6, ground.course.dampAt(px, pz, y)); for (const s of near) if (k > 0) k = Math.min(k, smooth(0.05, 0.5, world.gap(s, px, pz, y))); return k; }; };
    return {
      /** soon(f): runs f within a frame or a few, one such thing a frame. The flash of an explosion hides that. */
      place, object, world, debris, ruins, barrels, ammo, boards, built, finds, bushes, heavy, vehicles, hearths, rubble, timber, water, soon, dirtAt: ground.dirtAt, course: ground.course, waterAt: ground.course.waterAt,
      /** The highest thing to stand on no higher than y; without y, the bare ground. */
      groundAt: world.floorAt, collide: world.push, ledge: world.ledge, headroom: world.filled,
      /** f: gives everyone a falling stone could land on. */
      set people(f) { people = f; },
      /** What breaking things look like (combat.js): dust(p, size), chips(p, v, n), splinters(p, v, n), land(p, soft, k, kind), thud(p, k), gone(solid), and what barrels do: fuel(p, by), flame(p, v, size), leak(p, v, floor), clang(p, k). */
      get fx() { return fx; }, set fx(f) { fx = ruins.fx = rubble.fx = timber.fx = barrels.fx = ammo.fx = boards.fx = heavy.fx = vehicles.fx = f; },
      /** Goes up when anything that casts a shadow from where it stands has changed. */
      get version() { return version + ruins.version; },
      /**
       * What an explosion at p does to whatever stands there: barrels, boulders, trees, logs, walls. power: 1 for a grenade. hit: what it went off against, from trace(). by: who set it off.
       * Returns what broke, [{ at, size, gone }], so that whatever lay on it can be let go.
       */
      blast(p, { power = 1, steel = 1, hit = null, by = null } = {}) {
        barrels.blast(p, power, hit, by); vehicles.blast(p, { power, steel, hit, by }); ammo.blast(p, power, hit); boards.blast(p, power); for (const h of heavy.blast(p, power, by, steel)) changed(h.p, 3); for (const h of hearths) if (h.p.distanceTo(p) < 2.4 * Math.cbrt(power)) h.out = true; const broke = [...rubble.blast(p, power, hit), ...timber.blast(p, power)]; ruins.blast(p, 1.7 * Math.cbrt(power));
        for (const { at, size, stone, gone } of broke) {
          // A boulder leaves the hollow it sat in, bare earth with a little soot
          if (stone && gone) soon(() => dig({ x: at.x, z: at.z, r: size * 0.72, soon, deep: Math.min(0.2, 0.07 + size * 0.06), free: standing(at.x, at.z, size * 1.9), burnt: 0.3 }));
          rubble.unsettle(at, size + 0.5); timber.unsettle(at, size + 0.4); if (stone) water.sound(at.x, at.z, size * 1.7);
        }
        return broke;
      },
      /**
       * An explosion on the ground, r across at the lip. deep: m, or 0 for one that only scorches. heading: which way it was flying.
       * Returns { print, dug, stones }: the shape of it (craters.js), whether there is a hole, and the stones that were lying there.
       */
      crater(x, z, { r, deep, heading }) {
        const loose = deep ? rubble.scatter(x, z, r * 0.95) : []; strewn.sweep(x, z, r * 1.25);
        const hole = { ...dig({ x, z, r, deep, heading, soon, free: standing(x, z, r * 2.6) }), stones: loose }; if (hole.dug) soon(() => { const at = new THREE.Vector3(x, surfaceAt(x, z), z); rubble.unsettle(at, r * 1.3); timber.unsettle(at, r * 1.3); barrels.unsettle(at, r * 1.3); ammo.unsettle(at, r * 1.3); boards.unsettle(at, r * 1.3); heavy.unsettle(at, r * 1.3); });
        return hole;
      },
      /** Lays the drums, the boxes and the guns lying about out afresh, in the world's coordinates; see barrels.js and ammo.js. Call it on a field that has just been reset. */
      arrange({ barrels: drums, boxes, left }) { barrels.arrange(drums); ammo.arrange(boxes, left); for (const b of ammo.list) if (!b.out) strewn.clear(b.p.x, b.p.z, 0.42); for (const g of left) strewn.clear(g.x, g.z, 0.6); ruins.survey(); version++; },
      /** What has been wrecked since it was last put back: { trees, stones, boulders, drums }. */
      get wreckage() { return { trees: timber.felled, stones: ruins.stones.filter((s) => s.fallen && s.part !== 'litter').length, boulders: rubble.broken, drums: barrels.list.filter((b) => b.gone && !b.out).length }; },
      reset() { for (const h of hearths) h.out = false; later.length = wet.length = 0; debris.clear(); const moved = [barrels.reset(), ammo.reset(), boards.reset(), heavy.reset()]; vehicles.reset(); ruins.reset(); if (moved.some(Boolean)) ruins.survey(); rubble.settle(); timber.reset(); heal(); strewn.restore(); water.sound(); debris.clear(); version++; stale = 0; },
      update(dt, t, sun, camera) {
        later.shift()?.(); if (wet.length) { const { x, z, r } = wet.shift(); water.sound(x, z, r); } debris.update(dt); timber.update(dt); if (stale && (stale -= dt) <= 0) { stale = 0; version++; } if (shaken !== ruins.gone) { shaken = ruins.gone; boards.follow(); } ruins.update(dt, t); barrels.update(dt, ruins.version); ammo.update(ruins.version); heavy.update(dt); water.update(dt, t); turf.update(camera); refine(camera.position); rubble.refine(camera.position); trees.refine(camera.position);
        air.update(dt, t, sun, people().map((m) => m.inst.object.position).sort((a, b) => a.distanceToSquared(camera.position) - b.distanceToSquared(camera.position)));
      },
      /** Before the picture is drawn: what the pool reflects. */
      prepare(renderer, scene, camera) { water.mirror(renderer, scene, camera, slight); },
      /** Lets go of what it holds on the graphics card besides the shapes. Pictures that others use too are simply sent again. */
      dispose() { water.dispose(); clearLand(); trees.dispose(); bushes.dispose(); const maps = new Set(); object.traverse((m) => { for (const mat of [m.material, m.customDepthMaterial].flat()) if (mat) for (const v of [...Object.values(mat), ...Object.values(mat.uniforms ?? {}).map((u) => u?.value)]) if (v?.isTexture) maps.add(v); }); for (const t of maps) t.dispose(); },
    };
  },
};

export const BOULDER = {
  id: 'boulder', name: 'Boulder', category: 'Props', blurb: 'Fractured rock. Each shape number is a different stone.', length: 2,
  params: [
    { key: 'of', label: 'Rock', type: 'select', options: Object.entries(ROCKS).map(([k, r]) => [k, r.name]), default: 'rock' },
    { key: 'seed', label: 'Shape', type: 'range', min: 1, max: 60, step: 1, default: 1, rebuild: true },
    { key: 'cuts', label: 'Facets', type: 'range', min: 4, max: 30, step: 1, default: 15, rebuild: true },
    { key: 'rough', label: 'Roughness', type: 'range', min: 0, max: 2, step: 0.01, default: 1, rebuild: true },
    { key: 'moss', label: 'Moss', type: 'range', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'tone', label: 'Tint', type: 'color', default: '#ffffff' },
  ],
  create(v) {
    const u = rockUniforms(v.of), own = u.uTone.value.clone(), tint = (hex) => u.uTone.value.set(hex).multiply(own); u.uMossy.value = v.moss; tint(v.tone);
    const m = new THREE.Mesh(rockGeometry(v.seed, { cuts: v.cuts, rough: v.rough, detail: 40 }), rockMaterial(u));
    m.scale.setScalar(0.7); m.position.y = 0.34; m.castShadow = m.receiveShadow = true;
    const object = new THREE.Group(); object.name = 'boulder'; object.add(m);
    return { object, set(k, x) { if (k === 'moss') u.uMossy.value = x; if (k === 'tone') tint((v.tone = x)); if (k === 'of') { const o = rockUniforms(x); own.copy(o.uTone.value); u.uLayer.value = o.uLayer.value; u.uTile.value = o.uTile.value; tint(v.tone); } } };
  },
};
