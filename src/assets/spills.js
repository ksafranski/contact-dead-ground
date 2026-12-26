// Sand and dirt run out of something onto the ground: thin patches that follow the ground they lie on, thickest in the middle and ragged at the rim. All of them are one shape, and drawn at once.
import * as THREE from 'three';
import { clamp, smooth } from '../kit/noise.js';
import { patch } from '../kit/materials.js';
import { GLSL_SURF, LAYER, SURF } from '../kit/textures.js';

const N = 12, ROW = N + 1, EACH = ROW * ROW, RUNS = 0.7; // N: squares to each side of one. RUNS: how long it takes to run out, s

/** ground(x, z): the bare earth. dry(x, z): whether there is no water there. most: how many can lie about; after that the oldest go. */
export function createSpills({ ground, dry = () => true, most = 110 }) {
  const geo = new THREE.BufferGeometry(), attr = (n) => { const a = new THREE.BufferAttribute(new Float32Array(most * EACH * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; }, position = attr(3), normal = attr(3), aThick = attr(1), index = [];
  for (let k = 0; k < most; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = k * EACH + j * ROW + i; index.push(a, a + ROW, a + 1, a + 1, a + ROW, a + ROW + 1); }
  geo.setIndex(index); geo.setAttribute('position', position); geo.setAttribute('normal', normal); geo.setAttribute('aThick', aThick); geo.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(geo, patch(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.96, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), {
    key: 'spills', bent: true, uniforms: SURF, vertexPars: 'attribute float aThick; varying float vThick; varying vec3 vP, vN2;', vertex: 'vThick = aThick; vP = position; vN2 = normal;', fragmentPars: `${GLSL_SURF}\nvarying float vThick; varying vec3 vP, vN2;`,
    surface: /* glsl */ `
      vec3 N = normalize(vN2); vec4 b = noiseAt(vP.xz * 1.9 + .3); if (vThick + (b.g - .5) * .55 + (b.b - .5) * .25 < .02) discard; vec4 a = noiseAt(vP.xz * .47);
      vec2 uv = vP.xz * .9 + 3.; Surf d = flat1(uv, ${LAYER.dirt}., dFdx(uv), dFdy(uv)); vec3 c2 = d.c, n2 = normalize(N + vec3(d.n.x, 0., d.n.y)); float h2 = d.h, o2 = d.o;
      // Sand, with darker earth through it, and grains of it lying singly beyond the rim
      float earth = smoothstep(.42, .72, a.g * .6 + b.g * .4); vec4 g = noiseAt(vP.xz * 7.3); vec3 dry = vec3(.33, .262, .172) * mix(.72, 1.25, g.b * .5 + g.a * .5) * mix(.8, 1.2, h2); base = mix(dry, c2 * vec3(1.05, .93, .76), .12 + .6 * earth) * mix(.85, 1.12, b.r); bent = normalize(mix(N, n2, .8));
      float t = vThick + (b.g - .5) * .55 + (h2 - .5) * .35 + (b.b - .5) * .25; diffuseColor.a = smoothstep(.2, .42, t); if (diffuseColor.a < .02) discard; rough = .97; cavity = mix(1., o2, .8);`,
  })); mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.renderOrder = 3.2; mesh.visible = false;
  const list = Array.from({ length: most }, () => null); let next = 0, busy = [];
  /** Lays its points on the ground as it is now. */
  function drape(s) {
    const { i: k, x, z, r, long, c, s: sn, thick } = s, at = k * EACH;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const u = (i / N) * 2 - 1, v = (j / N) * 2 - 1, d = Math.hypot(u, v), px = x + (u * c + v * long * sn) * r, pz = z + (v * long * c - u * sn) * r, n = at + j * ROW + i, up = Math.max(0, 1 - d * d); position.setXYZ(n, px, ground(px, pz) + 0.012 + thick * up * up, pz); }
    const p = (i, j, f) => position[f](at + clamp(j, 0, N) * ROW + clamp(i, 0, N)); for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const ax = p(i + 1, j, 'getX') - p(i - 1, j, 'getX'), ay = p(i + 1, j, 'getY') - p(i - 1, j, 'getY'), az = p(i + 1, j, 'getZ') - p(i - 1, j, 'getZ'), bx = p(i, j + 1, 'getX') - p(i, j - 1, 'getX'), by = p(i, j + 1, 'getY') - p(i, j - 1, 'getY'), bz = p(i, j + 1, 'getZ') - p(i, j - 1, 'getZ'), nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax, l = Math.hypot(nx, ny, nz) || 1; normal.setXYZ(at + j * ROW + i, nx / l, ny / l, nz / l); }
    s.laid = true; touch(k);
  }
  /** How much of it there is at each point, as far as it has run out: only this changes from one moment to the next. */
  function run(s) { const grown = smooth(0, 1, clamp(s.t / RUNS)), out = s.from + (1 - s.from) * grown; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const d = Math.hypot((i / N) * 2 - 1, (j / N) * 2 - 1); aThick.setX(s.i * EACH + j * ROW + i, (1 - d / out) * 1.25 * (s.from + (1 - s.from) * grown)); } touch(s.i, [aThick]); }
  const touch = (k, which = [position, normal, aThick]) => { for (const a of which) { a.addUpdateRange(k * EACH * a.itemSize, EACH * a.itemSize); a.needsUpdate = true; } }, wipe = (k) => { list[k] = null; for (let i = 0; i < EACH; i++) aThick.setX(k * EACH + i, -9); touch(k, [aThick]); };
  return {
    mesh,
    /** Some runs out round x, z, or into what lies there already, which grows: r across from the middle, drawn out along (dx, dz), so much later, s. thick: m, in the middle. */
    add(x, z, r, { dx = 0, dz = 0, thick = 0.02, wait = 0 } = {}) {
      if (!dry(x, z)) return;
      const near = list.find((s) => s && Math.hypot(s.x - x, s.z - z) < s.r * 0.75);
      if (near) { const big = Math.min(1, Math.sqrt(near.r * near.r + r * r * 0.45)); if (big < near.r + 0.01) return; if (near.t >= 0) { const grown = smooth(0, 1, clamp(near.t / RUNS)); near.from = ((near.from + (1 - near.from) * grown) * near.r) / big; near.t = 0; } near.r = big; near.thick = Math.min(0.06, near.thick + thick * 0.3); near.laid = false; near.again = 0; if (!busy.includes(near)) busy.push(near); return; }
      const i = next, a = dx || dz ? Math.atan2(dx, dz) : Math.random() * 6.283, s = { i, x, z, r, long: 1 + Math.min(0.9, Math.hypot(dx, dz) * 0.3) + Math.random() * 0.3, c: Math.cos(a), s: Math.sin(a), thick, from: 0.35, t: -wait, again: 0 }; next = (next + 1) % most; busy = busy.filter((o) => o.i !== i); wipe(i); list[i] = s; busy.push(s); mesh.visible = true; geo.setDrawRange(0, Math.max(geo.drawRange.count, (i + 1) * N * N * 6));
    },
    /** The ground has gone within r of a place: what lay there goes with it, and what lies round it follows the ground. */
    lift(p, r) { for (const s of list) { if (!s || s.t < 0) continue; const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < r * 0.8) { busy = busy.filter((o) => o !== s); wipe(s.i); } else if (d < r * 2 + s.r * 2 && !busy.includes(s)) { s.again = 0.4; busy.push(s); } } },
    update(dt) { if (!busy.length) return; busy = busy.filter((s) => { s.t += dt; if (s.t < 0) return true; if (s.again > 0) { if ((s.again -= dt) > 0) return true; drape(s); return s.t < RUNS; } if (!s.laid) drape(s); run(s); return s.t < RUNS; }); },
    clear() { for (const s of list) if (s) wipe(s.i); busy = []; next = 0; geo.setDrawRange(0, 0); mesh.visible = false; },
  };
}
