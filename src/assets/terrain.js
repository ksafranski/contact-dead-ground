// The land itself: its shape, the mesh that draws it, what covers it (turf, soil, gravel, rock, leaf litter), and the chart the grass grows by.
import * as THREE from 'three';
import { fbm2, noise2, smooth, lerp, clamp } from '../kit/noise.js';
import { patch } from '../kit/materials.js';
import { GLSL_SURF, LAYER, SURF } from '../kit/textures.js';
import { settled } from '../maps/finds.js';
import { createCraters } from './craters.js';
import { createCourse } from './water.js';

/** Ground shape, for a map (see maps/). groundAt(x,z) is what characters stand on; dirtAt is 0 (turf) to 1 (bare soil), or more where the sides of a trench are to be earth and not rock; course: the burn and its pool. */
export function makeGround({ hills = 1, dirt = 0.5 }, place) {
  const { site, land } = place, [ax, az, bx, bz, cx, cz] = land.shift;
  const trackX = (z) => 0.9 + Math.sin(z * 0.085 + 0.4) * 3.4 - Math.sin(0.4) * 3.4 + Math.sin(z * 0.21) * 0.8;
  const track = (x, z) => (land.track ? 1 - smooth(0.5, 1.75, Math.abs(x - trackX(z)) + (fbm2(x * 0.8, z * 0.8, 3) - 0.5) * 1.8) : 0);
  // The paths, and the level shelves the buildings stand on
  const road = place.road, trail = (x, z) => { const d = road?.off(x, z)?.d < 4.5 ? 9 : place.offPath(x, z); return d > 4 ? 0 : 1 - smooth(0.4, 1.5, d + (fbm2(x * 0.8, z * 0.8, 3) - 0.5) * 1.8); };
  const wild = (x, z) => {
    const r = Math.hypot(x, z), open = smooth(...land.open, r);
    let h = (fbm2(x * 0.0135 + ax, z * 0.0135 + az, 4) - 0.44) * land.rolling * hills * open;
    h += (fbm2(x * 0.05 + bx, z * 0.05 + bz, 3) - 0.5) * land.bumps * hills * (0.35 + 0.65 * open);
    h += smooth(75, 180, r) * land.rim * hills * (0.35 + fbm2(x * 0.02 + cx, z * 0.02 + cz, 3));
    h += (fbm2(x * 0.7, z * 0.7, 3) - 0.5) * 0.2 + (noise2(x * 3.1, z * 3.1) - 0.5) * 0.025;
    if (land.shape) h = land.shape(h, x, z); return h - Math.max(track(x, z), trail(x, z)) * 0.1;
  };
  const shelves = [{ ...site, at: [site.x, site.z] }, ...place.grounds].map(({ at: [x, z], level, fade }) => ({ x, z, level, fade, h: wild(x, z) }));
  const shelved = (x, z) => { let h = wild(x, z); for (const s of shelves) { const d = Math.hypot(x - s.x, z - s.z); if (d < s.fade) h = lerp(h, s.h + (h - s.h) * 0.03, 1 - smooth(s.level, s.fade, d)); } return h; };
  // A road is as good as level from side to side, whatever the hill does, with a rut for each wheel. It climbs evenly, however rough the ground was
  const rise = road?.line.map(({ x, z }) => shelved(x, z)).map((_, i, all) => { let sum = 0, n = 0; for (let k = Math.max(0, i - 9); k <= Math.min(all.length - 1, i + 9); k++) { const w = 10 - Math.abs(k - i); sum += all[k] * w; n += w; } return sum / n; });
  const rutted = (x, z, d) => { const w = d + (fbm2(x * 0.5, z * 0.5, 2) - 0.5) * 0.7; return 1 - smooth(0.2, 0.62, Math.abs(w - 0.86)); };
  const eased = (x, z) => { const h = shelved(x, z), r = road?.off(x, z); if (!r || r.d > 7) return h; const i = Math.min(rise.length - 2, Math.floor(r.k)), y = lerp(rise[i], rise[i + 1], r.k - i); return lerp(h, y + (h - y) * 0.08, 1 - smooth(1.9, 7, r.d)) - 0.075 * rutted(x, z, r.d); };
  // Heavy weapons stand on a level place of their own, trodden bare
  const pits = (place.heavy ?? []).map(({ at: [x, z] }) => ({ x, z, h: eased(x, z) })), raw = (x, z) => { let h = eased(x, z); for (const p of pits) { const d = Math.hypot(x - p.x, z - p.z); if (d < 9) h = lerp(h, p.h + (h - p.h) * 0.05, 1 - smooth(3.6, 9, d)); } return h; };
  const left = settled(place.finds, raw), zero = left.height(0, 0), natural = (x, z) => left.height(x, z) - zero, course = createCourse(natural, place);
  return {
    course, mid: place.mid, grain: place.grain, land, site, groundAt: (x, z) => course.carve(x, z, natural(x, z)),
    dirtAt: (x, z) => {
      const patches = smooth(0.72 - dirt * 0.26, 0.8 - dirt * 0.26, fbm2(x * 0.11 + 31, z * 0.11 + 5, 4) - 0.07 * smooth(25, 80, Math.hypot(x, z)));
      const worn = (1 - smooth(...site.worn, Math.hypot(x - site.x, z - site.z) + (fbm2(x * 0.35, z * 0.35, 3) - 0.5) * 7)) * 0.9;
      let dug = 0; for (const p of pits) { const d = Math.hypot(x - p.x, z - p.z); if (d < 6) dug = Math.max(dug, 1 - smooth(2.6, 4.6, d + (fbm2(x * 0.7, z * 0.7, 3) - 0.5) * 2.4)); }
      let way = 0; const r = road?.off(x, z); if (r && r.d < 3) { const edge = r.d + (fbm2(x * 0.9, z * 0.9, 3) - 0.5) * 1.5; way = Math.max(0.94 * rutted(x, z, r.d), (0.34 + 0.75 * smooth(0.42, 0.62, fbm2(x * 0.24 + 7, z * 0.24, 3))) * (1 - smooth(1.2, 1.9, edge))); }
      return Math.max(left.worn(x, z), clamp(Math.max(Math.max(track(x, z), trail(x, z), way) * smooth(0, 0.15, dirt), patches, worn, dug * 0.95)));
    },
  };
}

const OUT = 54, GROW = 1.068, TILE = 32, STEPS = [1, 2, 4, 8];
/** Even cells over the part that is played on, growing toward the hills. cell: how big, m. dense: how many of them to every side of the middle; with OUT it has to come to a whole number of half TILEs. */
function gridOf({ cell: CELL = 0.365, dense: DENSE = 170 } = {}) {
  const HALF = DENSE + OUT, S = HALF * 2 + 1, NEAR = DENSE * CELL, at = (k) => { const a = Math.abs(k) - DENSE; return a <= 0 ? k * CELL : Math.sign(k) * (NEAR + (CELL * GROW * (GROW ** a - 1)) / (GROW - 1)); }, AT = Float64Array.from({ length: S }, (_, i) => at(i - HALF));
  /** Which cell a coordinate (from the middle) falls in, and how far across it. */
  function cell(v) {
    const a = Math.abs(v); let i = Math.floor(a <= NEAR ? v / CELL + HALF : HALF + Math.sign(v) * (DENSE + Math.log(1 + ((a - NEAR) * (GROW - 1)) / (CELL * GROW)) / Math.log(GROW)));
    i = clamp(i, 0, S - 2); while (i > 0 && AT[i] > v) i--; while (i < S - 2 && AT[i + 1] < v) i++;
    return [i, clamp((v - AT[i]) / (AT[i + 1] - AT[i]))];
  }
  return { CELL, S, AT, cell };
}

/** trees: [{ x, z, s }], for the litter under them. Returns { mesh, surfaceAt, chart, craters }. */
/** What a map's land may be covered with besides the usual (its `land`): tone, what its color is multiplied by, and size, repeats a metre. */
const COVER = { sand: { tone: [0.92, 0.9, 0.88], size: 0.42 }, mud: { tone: [0.62, 0.6, 0.56], size: 0.4 }, cobbles: { tone: [0.8, 0.765, 0.71], size: 0.5 }, dirt: { tone: [1, 1, 1], size: 0.45 }, moss: { tone: [0.8, 0.85, 0.75], size: 0.6 } }, CRAG = { rock: [0.5, 0.475, 0.43], slate: [0.7, 0.69, 0.68], sandstone: [0.6, 0.61, 0.62] };
export function buildTerrain({ groundAt, dirtAt, course, mid: MID, grain, land = {}, site = { x: 0, z: 0 } }, trees = []) {
  const { CELL, S, AT, cell } = gridOf(grain), pos = new Float32Array(S * S * 3), nor = new Float32Array(S * S * 3), mix = new Float32Array(S * S * 4);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const k = i + j * S, x = MID[0] + AT[i], z = MID[1] + AT[j], h = groundAt(x, z); pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
    mix[k * 4] = dirtAt(x, z); mix[k * 4 + 1] = course.bedAt(x, z, h); mix[k * 4 + 3] = course.dampAt(x, z, h);
  }
  for (const t of trees) {
    const r = 2.9 * t.s, [i0] = cell(t.x - MID[0] - r), [i1] = cell(t.x - MID[0] + r), [j0] = cell(t.z - MID[1] - r), [j1] = cell(t.z - MID[1] + r);
    for (let j = j0; j <= j1 + 1; j++) for (let i = i0; i <= i1 + 1; i++) { const k = i + j * S, d = Math.hypot(pos[k * 3] - t.x, pos[k * 3 + 2] - t.z); mix[k * 4 + 2] = Math.max(mix[k * 4 + 2], 1 - smooth(r * 0.35, r, d + (noise2(pos[k * 3] * 1.1, pos[k * 3 + 2] * 1.1) - 0.5) * 1.2)); }
  }
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const k = i + j * S, a = Math.max(0, i - 1), b = Math.min(S - 1, i + 1), c = Math.max(0, j - 1), d = Math.min(S - 1, j + 1);
    const nx = (pos[(a + j * S) * 3 + 1] - pos[(b + j * S) * 3 + 1]) / (AT[b] - AT[a]), nz = (pos[(i + c * S) * 3 + 1] - pos[(i + d * S) * 3 + 1]) / (AT[d] - AT[c]), n = Math.hypot(nx, 1, nz);
    nor[k * 3] = nx / n; nor[k * 3 + 1] = 1 / n; nor[k * 3 + 2] = nz / n;
  }
  const bare = new Float32Array(S * S); for (let k = 0; k < bare.length; k++) bare[k] = pos[k * 3 + 1];
  // Height of the drawn surface itself, so feet meet the triangles
  const surfaceAt = (x, z) => {
    const [i, u] = cell(x - MID[0]), [j, v] = cell(z - MID[1]), k = i + j * S; if (craters && craters.dug[k] >= 0) return craters.heightAt(k, u, v);
    const b = bare[k + 1], c = bare[k + S]; if (u + v < 1) { const o = bare[k]; return o + (b - o) * u + (c - o) * v; }
    const o = bare[k + S + 1]; return o + (c - o) * (1 - u) + (b - o) * (1 - v);
  };
  const share = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 3), aMix: new THREE.BufferAttribute(mix, 4), aScar: new THREE.BufferAttribute(new Uint8Array(S * S * 4), 4, true) }; let craters = null;
  const shape = (idx) => { const g = new THREE.BufferGeometry(); for (const k in share) g.setAttribute(k, share[k]); g.setIndex(idx); return g; };
  // land.bank, land.patch: { of: one of COVER, much: 0 to 1 }, patches of it along the water and on bare soil. within: [a, b], m from the middle of the camp, where a patch thins out and ends. land.rock: what steep places are of
  const cover = (o) => { if (!o) return { a: new THREE.Vector4(0, 1, 0, 0), t: new THREE.Vector3(1, 1, 1) }; const c = COVER[o.of]; if (!c) throw new Error(`there is no such cover for the land as “${o.of}”: COVER in assets/terrain.js`); return { a: new THREE.Vector4(LAYER[o.of], c.size, o.much, 0), t: new THREE.Vector3(...c.tone) }; }, bank = cover(land.bank), spread = cover(land.patch), crag = land.rock ?? 'rock';
  const mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.95 }), {
    key: 'land', bent: true, uniforms: { ...SURF, uBank: { value: bank.a }, uBankTone: { value: bank.t }, uPatch: { value: spread.a }, uPatchTone: { value: spread.t }, uPatchIn: { value: new THREE.Vector4(site.x, site.z, ...(land.patch?.within ?? [1e4, 2e4])) }, uCrag: { value: new THREE.Vector4(...CRAG[crag], LAYER[crag]) } },
    vertexPars: 'attribute vec4 aMix, aScar; varying vec4 vMix, vScar; varying vec3 vW, vWN;', vertex: 'vMix = aMix; vScar = aScar; vW = position; vWN = normal;',
    fragmentPars: `${GLSL_SURF}\nvarying vec4 vMix, vScar; varying vec3 vW, vWN; uniform vec4 uBank, uPatch, uPatchIn, uCrag; uniform vec3 uBankTone, uPatchTone;
      // Lays one covering over what is there, its high parts coming through first
      void lay(inout Surf s, vec2 uv, vec2 dx, vec2 dy, float l, float size, float k){ if (k < .003) return; Surf b = flat1(uv * size, l, dx * size, dy * size); float t = smoothstep(.34, .66, k + (b.h - s.h) * .33); s.c = mix(s.c, b.c, t); s.h = mix(s.h, b.h, t); s.n = mix(s.n, b.n, t); s.r = mix(s.r, b.r, t); s.o = mix(s.o, b.o, t); }
      void cover(inout Surf s, vec2 uv, vec2 dx, vec2 dy, vec4 l, vec3 tone, float k){ if (k < .003) return; Surf b = flat1(uv * l.y, l.x, dx * l.y, dy * l.y); float t = smoothstep(.34, .66, k + (b.h - s.h) * .4); s.c = mix(s.c, b.c * tone, t); s.h = mix(s.h, b.h, t); s.n = mix(s.n, b.n, t); s.r = mix(s.r, b.r, t); s.o = mix(s.o, b.o, t); }`,
    surface: /* glsl */ `
      vec2 uv = vW.xz, dx = dFdx(uv), dy = dFdy(uv); float dist = length(vViewPosition), away = smoothstep(9., 40., dist); vec3 N = normalize(vWN);
      vec4 broad = noiseAt(uv * .0131), mid = noiseAt(uv * .107 + .37); float n = (mid.g - .5) + (mid.b - .5) * .6, slope = 1. - N.y;
      float bed = clamp(vMix.y + n * .5 * step(.02, vMix.y), 0., 1.), soil = clamp(vMix.x + n * .75 * step(.02, vMix.x), 0., 1.), under = clamp(vMix.z + n * .4 * step(.02, vMix.z), 0., 1.), rocky = smoothstep(.17, .34, slope + n * .22) * smoothstep(1.3, 1.1, vMix.x);
      // Where something went off: loose earth, scorching, ash, and how deep in a hole. Noise breaks up their edges
      vec4 scar = vScar; vec3 speck = vec3(.5); bool hurt = max(scar.x, max(scar.y, scar.z)) > .004;
      if (hurt) {
        vec4 f1 = textureGrad(uColor, vec3(uv * .37 + .21, 7.), dx * .37, dy * .37), f2 = textureGrad(uColor, vec3(uv.yx * 1.31, 7.), dx.yx * 1.31, dy.yx * 1.31); speck = vec3(f1.b, f2.g, f2.b); float e = (f1.g - .5) * .8 + (f1.b - .5) * .7 + (f2.g - .5) * .55;
        scar.x = smoothstep(.22, .85, scar.x + e * 1.1 * smoothstep(0., .1, scar.x)); scar.y = smoothstep(.16, .82, scar.y + e * .95 * smoothstep(.0, .12, scar.y)); scar.z *= smoothstep(.42, .66, speck.y * .55 + speck.z * .45 + e * .25 + scar.z * .14); soil = max(soil, scar.x);
      }
      Surf s = Surf(vec3(.1), .4, vec2(0.), .95, 1.);
      if (soil < .97) {
        s = flat1(uv * .55, 1., dx * .55, dy * .55);
        // Seen again larger, so it doesn't repeat, and toned for how fresh the grass is there
        if (away > 0.) { vec4 w = textureGrad(uColor, vec3(uv.yx * .127, 1.), dx.yx * .127, dy.yx * .127); s.c = mix(s.c, w.rgb, away * .55); s.h = mix(s.h, w.a, away * .4); }
        float dry = smoothstep(.36, .64, broad.r + (mid.r - .5) * .5) * (1. - vMix.w * .6); s.c *= mix(vec3(.95, 1.1, .82), vec3(1.22, 1.16, .86), dry);
        // Far off, where no blades are drawn, it takes on their color
        s.c = mix(s.c, mix(vec3(.094, .113, .036), vec3(.176, .16, .068), dry) * (.62 + .76 * mid.g), smoothstep(20., 80., dist) * .82);
      }
      lay(s, uv, dx, dy, 6., .5, under); lay(s, uv, dx, dy, 0., .42, soil);
      if (uPatch.z > 0.) cover(s, uv, dx, dy, uPatch, uPatchTone, soil * smoothstep(uPatchIn.w, uPatchIn.z, length(uv - uPatchIn.xy) + n * 9.) * smoothstep(1. - uPatch.z, 1.28 - uPatch.z, .5 + n * .8 + (broad.g - .5) * 1.1));
      lay(s, uv, dx, dy, 2., .62, bed); s.n *= mix(1., .62, bed); s.c *= mix(vec3(1.), vec3(1.26, 1.06, .84), bed);
      if (uBank.z > 0.) { float near = clamp(max(vMix.y * 1.5, vMix.w * 1.15 - .1) + n * .5 * step(.02, vMix.w), 0., 1.); cover(s, uv, dx, dy, uBank, uBankTone, near * smoothstep(1. - uBank.z, 1.3 - uBank.z, .5 + (mid.b - .5) * .9 + (broad.b - .5) * 1.2)); }
      // Turned earth: dark, damp and in clods
      if (hurt && scar.x > .003) { vec2 w = uv + (speck.xy - .5) * .12; Surf b = flat1(w * .52 + .4, 10., dx * .52, dy * .52), g = flat1(uv.yx * 1.3, 0., dx.yx * 1.3, dy.yx * 1.3); float t = smoothstep(.3, .7, scar.x + (b.h - s.h) * .3); vec3 earth = mix(vec3(.030, .021, .014), vec3(.142, .100, .066), clamp(g.h * .75 + (b.h - .5) * .8 + (speck.y - .5) * .7 + (speck.x - .5) * .5, 0., 1.)); s.c = mix(s.c, mix(earth, g.c * .6, .22), t); s.h = mix(s.h, b.h * .6 + g.h * .4, t); s.n = mix(s.n, b.n * .8 + g.n.yx * 1.15, t); s.r = mix(s.r, .93, t); s.o = mix(s.o, min(b.o, g.o), t); }
      vec3 b3 = normalize(N + vec3(s.n.x, 0., s.n.y) * mix(1., .55, away));
      if (rocky > .01) { vec3 c, rn; float h, o; wrapped(vW * .3, N, uCrag.w, c, h, rn, o); float t = smoothstep(.34, .66, rocky + (h - s.h) * .33); c *= uCrag.rgb; if (away > 0.) { vec3 c2, n2; float h2, o2; wrapped(vW * .062, N, 3., c2, h2, n2, o2); c = mix(c, c * (.25 + 2.3 * h2), away * .85); rn = normalize(rn + (n2 - N) * away * 1.6); o = mix(o, o2, away * .7); } s.c = mix(s.c, c, t); s.o = mix(s.o, o, t); s.r = mix(s.r, .86, t); b3 = normalize(mix(b3, rn, t)); }
      // Wet beside the water, charred where something burned
      float wet = smoothstep(.62, .97, vMix.w + n * .4); base = s.c * mix(.8, 1.18, broad.g) * mix(1., .6, wet); rough = mix(s.r, .66 + .2 * s.h, wet * .85);
      float tuft = (1. - soil) * (1. - bed) * (1. - under) * (1. - rocky); cavity = mix(1., s.o, .85) * mix(1., .72, tuft * (1. - smoothstep(10., 40., dist)));
      if (hurt) { base = mix(base, vec3(.013, .0115, .0105) * (.5 + 1.5 * s.h), scar.y * .94); base = mix(base, vec3(.195, .187, .176) * (.5 + .9 * speck.z), scar.z * .55 * smoothstep(.25, .6, s.h)); rough = mix(rough, .97, max(scar.y, scar.z)); cavity *= 1. - .5 * scar.w; } bent = b3;`,
  });
  Object.assign(mat.defines, { SHADOW_OFF: '-.6', SHADOW_OFF_FAR: '.25' }); // shadows start right where a thing meets the ground (kit/light.js). Below nothing: looked up a little under the surface, or light shows in a line along the foot of a stone
  // In squares, each drawn coarser the farther off it is. Edges keep every point, so squares of different fineness always meet
  const mesh = new THREE.Group(), tiles = [], all = []; mesh.name = 'terrain';
  // It casts into the sharp map as well, or a shadow would go in at the top of a hill and come out again at the foot of it. Let down by SUNK m, so that no bump in it shades the next
  const SUNK = 0.25, sunk = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking }); sunk.customProgramCacheKey = () => 'sunk'; sunk.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed.y -= ${SUNK};`); };
  for (let tj = 0; tj < S - 1; tj += TILE) for (let ti = 0; ti < S - 1; ti += TILE) {
    const box = new THREE.Box3(), p = new THREE.Vector3(); for (let j = tj; j <= tj + TILE; j += 2) for (let i = ti; i <= ti + TILE; i += 2) box.expandByPoint(p.fromArray(pos, (i + j * S) * 3));
    const ball = box.getBoundingSphere(new THREE.Sphere()), levels = STEPS.map((step) => {
      const idx = [];
      if (step === 1) for (let j = tj; j < tj + TILE; j++) for (let i = ti; i < ti + TILE; i++) { const k = i + j * S; idx.push(k, k + S, k + 1, k + 1, k + S, k + S + 1); }
      else for (let j = tj; j < tj + TILE; j += step) for (let i = ti; i < ti + TILE; i += step) {
        const rim = [], side = (x, z, dx, dz, fine) => { for (let n = 0; n < step; n += fine ? 1 : step) rim.push(x + dx * n + (z + dz * n) * S); };
        side(i, j, 0, 1, i === ti); side(i, j + step, 1, 0, j + step === tj + TILE); side(i + step, j + step, 0, -1, i + step === ti + TILE); side(i + step, j, -1, 0, j === tj);
        const mid = i + step / 2 + (j + step / 2) * S; for (let n = 0; n < rim.length; n++) idx.push(mid, rim[n], rim[(n + 1) % rim.length]);
      }
      const g = shape(idx); g.boundingSphere = ball; if (step === 2) all.push(...idx); return g;
    });
    const m = new THREE.Mesh(levels[0], mat); m.receiveShadow = m.castShadow = true; m.customDepthMaterial = sunk; m.renderOrder = 3; mesh.add(m); tiles.push({ m, levels, ball, whole: false, size: Math.max(AT[ti + TILE] - AT[ti], AT[tj + TILE] - AT[tj]) / TILE }); // drawn after everything standing on it, so ground that is covered costs nothing
  }
  /** What the hills cast their long shadows with. Let down a little where the cells are big (LOW of what they are bigger by), or with the sun low each one shades the next, in stripes. */
  const LOW = 0.6, cast = shape(all), low = pos.slice(); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) low[(i + j * S) * 3 + 1] -= LOW * (Math.max(AT[Math.min(i + 1, S - 1)] - AT[Math.min(i, S - 2)], AT[Math.min(j + 1, S - 1)] - AT[Math.min(j, S - 2)]) - CELL);
  cast.setAttribute('position', new THREE.BufferAttribute(low, 3)); const hills = new THREE.Mesh(cast, mat); hills.castShadow = true; hills.layers.set(1); hills.frustumCulled = false; hills.userData.fixed = true;
  const update = (eye) => { for (const { m, levels, ball, size, whole } of tiles) { const k = whole ? 0 : ((eye.distanceTo(ball.center) - ball.radius) * 0.022) / size; m.geometry = levels[k < 2 ? 0 : k < 4 ? 1 : k < 8 ? 2 : 3]; } };

  // What the grass needs to know, on the same grid: height, how thick, how dry, how damp
  const n = 601, data = new Float32Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = MID[0] + (i - (n - 1) / 2) * CELL, z = MID[1] + (j - (n - 1) / 2) * CELL, [a] = cell(x - MID[0]), [b] = cell(z - MID[1]), k = a + b * S, o = (i + j * n) * 4, e = 0.4, y = surfaceAt(x, z);
    const soil = mix[k * 4], bed = mix[k * 4 + 1], shade = mix[k * 4 + 2], damp = mix[k * 4 + 3], steep = Math.hypot(surfaceAt(x + e, z) - surfaceAt(x - e, z), surfaceAt(x, z + e) - surfaceAt(x, z - e)) / (2 * e), start = smooth(0.2, 1, Math.hypot(x, z));
    data[o] = y; data[o + 1] = clamp((1 - soil * 1.25) * (1 - shade * 0.86) * (1 - smooth(0.62, 0.95, steep)) * (1 - smooth(0.1, 0.5, bed)) - smooth(0.5, 0.3, fbm2(x * 0.32 + 3, z * 0.32, 3)) * 0.3) * start;
    data[o + 2] = smooth(0.4, 0.7, fbm2(x * 0.07 + 50, z * 0.07, 3)); data[o + 3] = smooth(0.35, 0.95, damp);
  }
  const texture = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.FloatType); texture.minFilter = texture.magFilter = THREE.LinearFilter; texture.needsUpdate = true;
  const chart = { texture, x: MID[0], z: MID[1], size: n * CELL }; craters = createCraters({ S, AT, MID, cell, bare, share, mat, chart }); mesh.add(craters.mesh);
  /** Blows a hole; see craters.js. Squares with holes in them are always drawn in full, so the fine cells meet the rest. */
  const dig = (o) => { const made = craters.dig(o), r = o.r * 2.6, side = (S - 1) / TILE, t = (v) => clamp(Math.floor(cell(v)[0] / TILE), 0, side - 1); if (made.dug) for (let j = t(o.z - MID[1] - r); j <= t(o.z - MID[1] + r); j++) for (let i = t(o.x - MID[0] - r); i <= t(o.x - MID[0] + r); i++) tiles[i + j * side].whole = true; return made; };
  const dispose = () => { for (const { levels } of tiles) for (const g of levels) g.dispose(); hills.geometry.dispose(); texture.dispose(); };
  return { dispose, mesh, hills, update, surfaceAt, chart, dig, press: craters.press, heal() { craters.heal(); for (const q of tiles) q.whole = false; } };
}
