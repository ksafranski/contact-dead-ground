// Pines and birches, and the low growth between them: heather, bracken and rushes. Leaves are painted onto cards; trunks are solid.
import * as THREE from 'three';
import { clamp, lerp, rng, smooth, fbm2, noise2 } from '../kit/noise.js';
import { patch } from '../kit/materials.js';
import { GLSL_SURF, SURF } from '../kit/textures.js';
import { post, block } from '../kit/world.js';
import { AIR, GLSL_AIR } from './air.js';
import { createTimber, rawGeometry, torn } from './timber.js';

// ── Painted cards ─────────────────────────────────────────────────────────
/** draw(pen, r, ink): called once for color and once, in white, for what is solid. ink(css) picks the color to use. */
export function card(size, ground, seed, draw) {
  const sheet = (mask) => {
    const c = Object.assign(document.createElement('canvas'), { width: size, height: size }), pen = c.getContext('2d', { willReadFrequently: true }); pen.fillStyle = mask ? '#000' : ground; pen.fillRect(0, 0, size, size); pen.lineCap = 'round';
    draw(pen, rng(seed), (css) => { pen.strokeStyle = pen.fillStyle = mask ? '#fff' : css; }); return pen.getImageData(0, 0, size, size).data;
  };
  const color = sheet(false), mask = sheet(true), levels = []; let data = new Uint8Array(size * size * 4); for (let i = 0; i < size * size; i++) { data[i * 4] = color[i * 4]; data[i * 4 + 1] = color[i * 4 + 1]; data[i * 4 + 2] = color[i * 4 + 2]; data[i * 4 + 3] = mask[i * 4]; }
  // Smaller copies are made by hand, each keeping as much of the card covered as the first, so trees don't thin out with distance
  const cover = (d, k) => { let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] * k > 127) n++; return n / (d.length / 4); }, want = cover(data, 1);
  for (let n = size; ; n >>= 1) {
    levels.push({ data, width: n, height: n }); if (n === 1) break; const m = n >> 1, next = new Uint8Array(m * m * 4), from = data;
    for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) for (let c = 0; c < 4; c++) next[(x + y * m) * 4 + c] = (from[(2 * x + 2 * y * n) * 4 + c] + from[(2 * x + 1 + 2 * y * n) * 4 + c] + from[(2 * x + (2 * y + 1) * n) * 4 + c] + from[(2 * x + 1 + (2 * y + 1) * n) * 4 + c]) / 4;
    let lo = 0.5, hi = 6; for (let i = 0; i < 9; i++) { const k = (lo + hi) / 2; if (cover(next, k) < want) lo = k; else hi = k; } for (let i = 3; i < next.length; i += 4) next[i] = Math.min(255, next[i] * hi); data = next;
  }
  const t = new THREE.DataTexture(levels[0].data, size, size); t.mipmaps = levels; t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.anisotropy = 4; t.flipY = false; t.needsUpdate = true; return t;
}
export const hsl = (h, s, l) => `hsl(${h.toFixed(0)} ${s.toFixed(0)}% ${l.toFixed(0)}%)`;
const CARDS = {
  // y runs up the card: 0 at the stem
  pine: () => card(512, '#26301a', 5, (p, r, ink) => {
    // A bough: twigs off a stem, each a brush of needles thickest at its tip
    const brush = (x0, y0, a, len, n) => { const dx = Math.cos(a), dy = Math.sin(a); ink('#4a3826'); p.lineWidth = 2.6; p.beginPath(); p.moveTo(x0, y0); p.lineTo(x0 + dx * len, y0 + dy * len); p.stroke(); for (let i = 0; i < n; i++) { const u = Math.sqrt(0.06 + 0.94 * r()), side = r() < 0.5 ? -1 : 1, b = a + side * (0.3 + r() * 0.55) * (1.15 - 0.5 * u), m = 24 + r() * 20, x = x0 + dx * len * u, y = y0 + dy * len * u; ink(hsl(74 + r() * 26, 24 + r() * 16, (14 + r() * 20) * (0.72 + 0.4 * u))); p.lineWidth = 1.5 + r() * 0.7; p.beginPath(); p.moveTo(x, y); p.lineTo(x + Math.cos(b) * m, y + Math.sin(b) * m); p.stroke(); } };
    brush(256, 6, 1.57, 420, 150);
    for (let i = 0; i < 9; i++) for (const side of [-1, 1]) { const u = (i + 0.3 + r() * 0.5) / 9, len = (205 * (1 - u) ** 0.8 + 46) * (0.78 + r() * 0.35), a = 1.57 - side * (0.95 - 0.3 * u + (r() - 0.5) * 0.3), y = 40 + u * 350; brush(256, y, a, len, 24 + len * 0.32); if (len > 130) brush(256 + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.5, a + side * 0.7, len * 0.42, 34); }
  }),
  birch: () => card(512, '#4d5a22', 8, (p, r, ink) => { for (let k = 0; k < 22; k++) { let x = 256 + (r() - 0.5) * 110, y = 235 + (r() - 0.5) * 100, a = r() * 6.283; for (let i = 0; i < 24; i++) { a += (r() - 0.5) * 0.5; const nx = x + Math.cos(a) * 9, ny = y + Math.sin(a) * 9 - i * 0.12; ink('#4a3626'); p.lineWidth = 1.6; p.beginPath(); p.moveTo(x, y); p.lineTo(nx, ny); p.stroke(); x = nx; y = ny; for (let l = 0; l < 2; l++) { const b = r() * 6.283, s = 6 + r() * 6, lx = x + Math.cos(b) * 9, ly = y + Math.sin(b) * 9; ink(r() < 0.08 ? hsl(46, 45, 34) : hsl(70 + r() * 22, 28 + r() * 16, 15 + r() * 16)); p.beginPath(); p.ellipse(lx, ly, s, s * 0.62, b, 0, 6.3); p.fill(); } } } }),
  heather: () => card(256, '#4a3a3a', 12, (p, r, ink) => { for (let k = 0; k < 74; k++) { const x0 = 128 + (r() - 0.5) * 110, h = 90 + r() * 135, lean = (x0 - 128) * 0.7 + (r() - 0.5) * 50; for (let i = 0; i < 30; i++) { const u = i / 29, x = x0 + lean * u * u, y = h * u; ink(u > 0.55 ? r() < 0.25 ? hsl(20 + r() * 20, 24, 26 + r() * 14) : hsl(312 + r() * 26, 13 + r() * 17, 30 + r() * 22) : hsl(68 + r() * 26, 24, 11 + r() * 12)); p.beginPath(); p.arc(x + (r() - 0.5) * 5, y, u > 0.55 ? 2.5 + r() * 1.8 : 2 + r() * 1.5, 0, 6.3); p.fill(); } } }),
  // Fronds fanning from one root, each leaflet cut into lobes of its own
  bracken: () => card(1024, '#38431d', 15, (p, r, ink) => {
    p.scale(2, 2);
    for (let k = 0; k < 9; k++) {
      const a = 0.4 + (k / 8) * 2.35 + (r() - 0.5) * 0.2, len = 250 + r() * 200, dry = r() < 0.16, hue = 68 + r() * 12, light = 16 + r() * 9, stem = (u) => [256 + Math.cos(a) * len * u * (0.6 + 0.5 * u), Math.sin(a) * len * u * (1.25 - 0.42 * u)];
      for (let i = 4; i < 25; i++) {
        const u = i / 25, [x, y] = stem(u), [x2, y2] = stem(u + 0.02), b = Math.atan2(y2 - y, x2 - x), n = 60 * Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.16)) + 4;
        for (const side of [-1, 1]) {
          const c = b + side * (1.18 - 0.25 * u) + (r() - 0.5) * 0.12, sag = side * (r() - 0.3) * 0.25, tone = light + r() * 7 + 4 * u; ink(dry ? hsl(32 + r() * 8, 36, 20 + r() * 13) : hsl(hue + r() * 6, 30, tone));
          for (let j = 0; j < 12; j++) { const v = (j + 0.4) / 12, w = 6.6 * (1 - v) ** 0.9 * Math.min(1, n / 40) + 0.9, e = c - sag * v, cx = x + Math.cos(e) * n * v, cy = y + Math.sin(e) * n * v; for (const o of [-1, 1]) { const f = e + o * 1.02; p.beginPath(); p.ellipse(cx + Math.cos(f) * w * 0.5, cy + Math.sin(f) * w * 0.5, w * 0.6, Math.max(0.8, n * 0.027), f, 0, 6.3); p.fill(); } }
          ink(dry ? '#5a4022' : hsl(hue, 26, tone + 7)); p.lineWidth = 0.7; p.beginPath(); p.moveTo(x, y); p.lineTo(x + Math.cos(c - sag) * n, y + Math.sin(c - sag) * n); p.stroke();
        }
      }
      ink('#57512a'); p.lineWidth = 2.2; p.beginPath(); p.moveTo(256, 0); for (let u = 0; u <= 1; u += 0.05) p.lineTo(...stem(u)); p.stroke();
    }
  }),
  rushes: () => card(256, '#4b5526', 19, (p, r, ink) => { for (let k = 0; k < 64; k++) { const x0 = 128 + (r() - 0.5) * 90, h = 110 + r() * 138, lean = (x0 - 128) * 0.8 + (r() - 0.5) * 70; ink(r() < 0.25 ? hsl(44, 28, 24 + r() * 14) : hsl(70 + r() * 18, 26, 13 + r() * 14)); p.lineWidth = 2.2 + r() * 1.6; p.beginPath(); p.moveTo(x0, 0); p.quadraticCurveTo(x0 + lean * 0.2, h * 0.6, x0 + lean, h); p.stroke(); if (r() < 0.3) { ink('#4a3018'); p.beginPath(); p.ellipse(x0 + lean * 0.86, h * 0.92, 3.6, 10, -lean * 0.006, 0, 6.3); p.fill(); } } }),
};

/** Leaves on cards: soft edges, light through them, and movement in the wind. sway: how far, m. */
export function leafMaterial(map, { sway = 0.12, glow = 0.5, tint = 0xffffff, low = false } = {}) {
  const own = { uSway: { value: sway }, uGlow: { value: glow } }, blown = (s) => {
    Object.assign(s.uniforms, AIR, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uColor; uniform float uSway; ${GLSL_AIR}\nattribute float aLoose; varying float vHigh; varying vec3 vWP; varying float vTone;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec2 at = instanceMatrix[3].xz; vHigh = aLoose; vTone = .82 + .36 * fract(sin(dot(at, vec2(12.99, 78.23))) * 4375.5);`)
      .replace('#include <project_vertex>', `
        vec4 wp = modelMatrix * instanceMatrix * vec4(transformed, 1.); float gust = gustAt(${low ? 'at' : 'wp.xz'});
        vec2 blow = uWind * (gust * 1.3 - .25) + vec2(sin(uTime * 1.7 + wp.x * .8 + wp.y), cos(uTime * 1.4 + wp.z * .8 + wp.y * 1.3)) * (.1 + .25 * gust); wp.xz += blow * uSway * aLoose; wp.y += sin(uTime * 2.3 + wp.x * 2.1 + wp.z * 1.7) * uSway * .16 * aLoose * (.3 + gust);
        ${low ? `for (int i = 0; i < MEN; i++) { vec2 o = at - uMen[i].xz; float l = length(o), k = (1. - smoothstep(.15, .8, l)) * step(abs(instanceMatrix[3].y - uMen[i].y), 1.1); wp.xz += o / max(l, .05) * k * .3 * aLoose; wp.y -= k * .22 * aLoose; }
` : ''}
        vWP = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition; vViewPosition = -mvPosition.xyz;`);
  };
  const m = new THREE.MeshStandardMaterial({ map, color: tint, roughness: 0.75, side: THREE.DoubleSide, alphaToCoverage: true, defines: { LIT_THROUGH: '' } });
  m.customProgramCacheKey = () => `leaf${low}`;
  m.onBeforeCompile = (s) => {
    blown(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHigh, vTone; varying vec3 vWP; uniform vec3 uSun; uniform float uGlow;')
      .replace('#include <alphatest_fragment>', 'diffuseColor.a = clamp((diffuseColor.a - .5) / max(fwidth(diffuseColor.a), .0001) + .5, 0., 1.); if (diffuseColor.a < .02) discard; diffuseColor.rgb *= vTone;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n float thru = pow(max(dot(normalize(vWP - cameraPosition), uSun), 0.), 3.) * 1.2 + .22; reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(1.15, 1.1, .6) * thru * uGlow * .24; reflectedLight.directSpecular *= .3; reflectedLight.indirectSpecular *= .35;');
  };
  if (low) return m;
  // Crowns are many cards deep. First only which leaf is in front is settled, which costs next to nothing; then just those are lit
  const first = (m.userData.first = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, alphaToCoverage: true, colorWrite: false, fog: false, toneMapped: false })); first.customProgramCacheKey = () => 'leaf first';
  first.onBeforeCompile = (s) => { blown(s); s.vertexShader = s.vertexShader.replace('vViewPosition = -mvPosition.xyz;', ''); s.fragmentShader = 'uniform sampler2D map; varying vec2 vMapUv; void main(){ float a = texture2D(map, vMapUv).a; a = clamp((a - .5) / max(fwidth(a), .0001) + .5, 0., 1.); if (a < .02) discard; gl_FragColor = vec4(0., 0., 0., a); }'; };
  Object.assign(m, { depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); return m;
}
export const shadeMaterial = (map) => new THREE.MeshDepthMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, depthPacking: THREE.BasicDepthPacking });
/** Bark, plain or white as a birch's. lying: moss grows along the top. felled: for cut wood, which says itself where its moss is (aGrew). */
export function barkMaterial({ white = 0, tone = 0xffffff, lying = 0, felled = 0 } = {}) {
  return patch(new THREE.MeshStandardMaterial({ color: tone }), {
    key: 'bark', bent: true, uniforms: { ...SURF, uWhite: { value: white }, uLying: { value: lying }, uFelled: { value: felled } }, vertexPars: 'attribute float aGrew; varying float vGrew; attribute vec2 aWrap; varying vec2 vWrap; varying vec3 vWN, vSide; varying float vUp;',
    vertex: `mat4 bm = modelMatrix;
      #ifdef USE_INSTANCING
        bm = modelMatrix * instanceMatrix;
      #endif
      vWrap = aWrap; vGrew = aGrew; vWN = normalize(mat3(bm) * normal); vSide = normalize(cross(vec3(0., 1., 0.), vWN) + vec3(.0001)); vUp = position.y;`,
    fragmentPars: `${GLSL_SURF}\nvarying vec2 vWrap; varying vec3 vWN, vSide; varying float vUp, vGrew; uniform float uWhite, uLying, uFelled;`,
    surface: /* glsl */ `Surf b = flat1(vWrap, 5., dFdx(vWrap), dFdy(vWrap)); vec4 n = noiseAt(vWrap * vec2(1., .9)); vec3 pale = mix(vec3(.62, .6, .55), vec3(.05), smoothstep(.55, .62, noiseAt(vWrap * vec2(1., 4.) + .3).r) * .85);
      base *= mix(mix(b.c, b.c * vec3(1.5, 1.02, .72), smoothstep(2.5, 6., vUp + n.r * 2.)) * .95, pale * (.8 + .4 * n.b), uWhite * smoothstep(.2, 1.1, vUp + (n.r - .5))); base = mix(base, vec3(.05, .065, .025) * (.7 + n.b), smoothstep(.52, .7, n.g + .25 * mix(vWN.z, vGrew, uFelled) * (1. - uLying) - .05 * max(vUp, 0.) + uLying * (vWN.y * .3 - .1)) * .7 * (1. - uWhite * .6));
      float soil = (1. - smoothstep(.02, .3, vUp + (n.g - .5) * .35)) * (1. - uLying); base *= mix(vec3(1.), vec3(.5, .42, .34), soil * .85); // earth and litter splashed up the foot of it
      cavity = mix(1., b.o, .9) * (1. - soil * .3); rough = .94; vec3 N = normalize(vWN); bent = normalize(N + (normalize(vSide) * b.n.x + vec3(0., b.n.y, 0.)) * mix(1., .35, uWhite));`,
  });
}

// ── Shapes ────────────────────────────────────────────────────────────────
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** A tapering limb through points [Vector3, radius], with its own bark coordinates: the bark goes round a whole number of times, so it meets itself without a seam.
 *  swell(i, angle): how far point i's ring bulges that way, 1 for not at all. wrap: from another limb this is a part of, so the bark runs on { turns, along, run }. */
export function limb(points, sides, out, swell, wrap = null) {
  const frame = V(1, 0, 0), start = out.pos.length / 3, round = Math.max(...points.map((p) => p[1])) * 6.2832, turns = wrap?.turns ?? Math.max(1, Math.round(round * 0.7)), along = wrap?.along ?? Math.min(1.6, turns / round); let run = wrap?.run ?? 0;
  points.forEach(([p, r], i) => {
    const d = (points[i + 1]?.[0] ?? p).clone().sub(points[i - 1]?.[0] ?? p).normalize(), x = frame.clone().addScaledVector(d, -frame.dot(d)).normalize(), z = V().crossVectors(d, x); if (i) run += p.distanceTo(points[i - 1][0]);
    for (let k = 0; k <= sides; k++) { const a = (k / sides) * 6.2832, n = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a)), w = swell ? r * swell(i, k % sides ? a : 0) : r; out.pos.push(p.x + n.x * w, p.y + n.y * w, p.z + n.z * w); out.nor.push(n.x, n.y, n.z); out.wrap.push((k / sides) * turns, run * along); }
    if (i) for (let k = 0; k < sides; k++) { const a = start + i * (sides + 1) + k, b = a - sides - 1; out.idx.push(b, b + 1, a, a, b + 1, a + 1); }
  });
  if (!swell) return { turns, along, run: 0 };
  // The bulges catch the light too
  const at = (i, k) => V().fromArray(out.pos, (start + clamp(i, 0, points.length - 1) * (sides + 1) + ((k + sides) % sides)) * 3);
  points.forEach((_, i) => { for (let k = 0; k <= sides; k++) at(i, k + 1).sub(at(i, k - 1)).cross(at(i + 1, k).sub(at(i - 1, k))).normalize().toArray(out.nor, (start + i * (sides + 1) + k) * 3); });
  return { turns, along, run: 0 };
}
export const sheet = () => ({ pos: [], nor: [], wrap: [], idx: [] });
export const barkGeometry = (o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.nor, 3)); g.setAttribute('aWrap', new THREE.Float32BufferAttribute(o.wrap, 2)); g.setIndex(o.idx); return g; };
export function leaves(list, heart) {
  const pos = [], nor = [], uv = [], loose = [], idx = [];
  for (const { p, q, s, l = 1, t = s } of list) { const k = pos.length / 3; for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { const v = V(x * s * 0.5, (y - 0.42) * t, 0).applyQuaternion(q).add(p), n = v.clone().sub(heart).setY((v.y - heart.y) * 0.8 + 0.5).normalize(); pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); uv.push((x + 1) / 2, y); loose.push(l); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aLoose', new THREE.Float32BufferAttribute(loose, 1)); g.setIndex(idx); return g;
}
/** One tree about ten metres tall: { wood, plain, leaf } geometries, and what timber.js needs to cut it up. */
function tree(kind, seed) {
  const r = rng(seed * 131 + 7), pine = kind === 'pine', high = pine ? 9.5 + r() * 2 : 8 + r() * 1.6, wood = sheet(), plain = sheet(), clumps = [], limbs = [], bow = (r() - 0.5) * 0.9, bow2 = (r() - 0.5) * 0.7, at = (u) => V(bow * Math.sin(u * 2.2) * u, high * u, bow2 * Math.sin(u * 2.8) * u), girth = pine ? 0.23 : 0.13, thick = (u) => girth * (1 - u * 0.86) + (u < 0.06 ? (0.06 - u) * 1.6 * girth : 0);
  // It widens into the ground over a few thick roots, and goes on widening below it, so there is no gap on a slope
  const roots = Array.from({ length: 5 }, (_, i) => [(i + r() * 0.6) * 1.2566, 0.45 + 0.55 * r()]), foot = (h) => (h > 0 ? Math.exp(-h / 0.19) : 1 - h * 1.5), spread = (h) => 1 + 0.2 * foot(h) + 0.1 * Math.exp(-Math.max(0, h) / 0.6);
  const HIGH = [-0.45, -0.18, 0, 0.05, 0.11, 0.2, 0.34, 0.54, 0.85, 1.3], over = 8, up = [...HIGH, ...Array.from({ length: over }, (_, i) => lerp(HIGH.at(-1), high, (i + 1) / over))];
  const swellAt = (h, a) => { let root = 0; for (const [b, k] of roots) root = Math.max(root, k * Math.exp(-(((((a - b + 9.4248) % 6.2832) - 3.1416) / 0.36) ** 2))); return spread(h) + (0.42 * foot(h) + 0.35 * Math.exp(-Math.max(0, h) / 0.05)) * root + 0.09 * (noise2(Math.cos(a) * 1.2 + 5 + seed, Math.sin(a) * 1.2 + h * 0.7) - 0.5); };
  const wrap = limb(up.map((h) => [at(h / high).setY(h), thick(h / high)]), 20, wood, (i, a) => swellAt(up[i], a)), few = up.filter((_, i) => i % 2 === 0 || i === up.length - 1); // plain: the same tree from a way off
  limb(few.map((h) => [at(h / high).setY(h), thick(h / high)]), 8, plain, (i, a) => swellAt(few[i], a), wrap);
  const count = pine ? 34 : 30, spin = r() * 6;
  for (let i = 0; i < count; i++) {
    const k = i / (count - 1), u = pine ? lerp(0.4, 0.97, k) : lerp(0.28, 0.96, k), a = spin + i * 2.4 + (r() - 0.5) * 0.7, long = (pine ? lerp(2.7, 0.55, k ** 1.25) * lerp(0.75, 1.15, r()) * (k < 0.12 ? 0.75 : 1) : lerp(2.1, 0.5, k) * lerp(0.7, 1.2, r())), rise = pine ? lerp(0.05, 0.75, k) + (r() - 0.5) * 0.25 : lerp(0.7, 1.3, k), from = at(u), dir = V(Math.cos(a), rise, Math.sin(a)).normalize(), tip = from.clone().addScaledVector(dir, long), mid = from.clone().addScaledVector(dir, long * 0.5).add(V(0, pine ? 0.06 * long : -0.03, 0));
    limbs.push({ h: from.y, reach: long, sides: 5, points: [[from, thick(u) * 0.42], [mid, thick(u) * 0.27], [tip, 0.008]] }); limb(limbs.at(-1).points, 5, wood); limb([[from, thick(u) * 0.4], [tip, 0.012]], 3, plain);
    const n = pine ? (long > 1.4 ? 3 : 2) : 3, size = (pine ? 1.45 : 1.35) * lerp(0.8, 1.15, r()) * lerp(1.05, 0.72, k);
    for (let j = 0; j < n; j++) {
      const v = lerp(0.5, 1, j / (n - 1)), p = from.clone().lerp(tip, v).add(V((r() - 0.5) * 0.35, (r() - 0.3) * 0.25, (r() - 0.5) * 0.35));
      for (let c = 0; c < 2; c++) clumps.push({ p, h: from.y, s: size, l: clamp(v * (0.4 + u * 0.6)), q: new THREE.Quaternion().setFromEuler(new THREE.Euler((pine ? -0.55 : -0.2) + (r() - 0.5) * 0.9, r() * 6.283, (r() - 0.5) * 0.7, 'YXZ')) });
    }
  }
  clumps.push({ p: at(1), h: high, s: 0.9, l: 0.9, q: new THREE.Quaternion() }, { p: at(1), h: high, s: 0.9, l: 0.9, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 1.57, 0)) });
  const heart = V(0, high * (pine ? 0.66 : 0.6), 0), src = { kind, rings: up, line: (h) => at(h / high).setY(h), thick: (h) => thick(h / high), swell: swellAt, sides: 20, wrap, limbs, clumps, heart, tone: pine ? [0.78, 0.55, 0.33] : [0.8, 0.66, 0.46] };
  return { wood: barkGeometry(wood), plain: barkGeometry(plain), leaf: leaves(clumps, heart), /** Half the cards, each a little larger: from a way off, and for shadows. */ few: leaves(clumps.filter((_, i) => i % 2 === 0).map((c) => ({ ...c, s: c.s * 1.24 })), heart), src, high, girth, at, /** How far out the bark is at height h on bearing a, before scaling. */ radius: (h, a) => thick(h / high) * swellAt(h, a) };
}
/** A low plant: three cards crossing. */
const tuftOf = (wide, tall, lean) => leaves([0, 1, 2].map((i) => ({ p: V(0, tall * 0.42 - 0.03, 0), s: wide, t: tall, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, i * 1.05 + 0.3, 0, 'YXZ')) })), V(0, -0.5, 0));

// ── Where they stand ──────────────────────────────────────────────────────
/** Off to one side of the view from the start to the buildings? */
const inView = (x, z, site) => { const n = Math.hypot(site.x, site.z), a = (x * site.x + z * site.z) / n, b = Math.abs(x * site.z - z * site.x) / n; return a > 2 && a < n + 12 && b < 5 + a * 0.13; };
/** Deterministic: the same wood every time. ground: { groundAt, course }. place: the map. Returns [{ kind, x, z, s, yaw, v, far }]; far: out where nothing low grows under them. */
export function plantTrees({ groundAt, course }, place) {
  const { woods, site, starts, mid, pool } = place, r = rng(2024), list = [], bare = place.bare ?? (() => false);
  for (let i = 0; i < (woods.tries ?? 5200) && list.length < woods.most; i++) {
    const d = (woods.from ?? 13) + r() ** (woods.pack ?? 0.5) * 135, a = r() * 6.283, x = mid[0] + Math.cos(a) * d, z = mid[1] + Math.sin(a) * d, k = r(), wood = fbm2(x * 0.028 + 21, z * 0.028 + 4, 3) + smooth(45, 120, d) * 0.07 + (woods.thick.call ? woods.thick(x, z) : woods.thick), wet = course.dampAt(x, z, groundAt(x, z));
    if (starts.some(({ at }) => Math.hypot(x - at[0], z - at[1]) < (woods.start ?? 11)) || Math.hypot(x - site.x, z - site.z) < woods.clear || place.offPath(x, z) < (woods.path ?? 4.2) || (woods.view && inView(x, z, site)) || wet > 0.55 || woods.open?.(x, z) || (pool && Math.hypot((x - pool.x) / (pool.rx + 1.5), (z - pool.z) / (pool.rz + 1.5)) < 1) || bare(x, z)) continue;
    if (k > smooth(0.5, 0.62, wood) * 0.9 + (wet > 0.05 ? 0.22 : 0.012)) continue;
    const e = 1.2; if (Math.hypot(groundAt(x + e, z) - groundAt(x - e, z), groundAt(x, z + e) - groundAt(x, z - e)) / (2 * e) > 0.75) continue;
    const far = d > (woods.far ?? 78), gap = far ? 3.4 : 2.7; if (list.some((o) => Math.hypot(o.x - x, o.z - z) < gap)) continue;
    list.push({ kind: wet > 0.05 || noise2(x * 0.06 + 3, z * 0.06) > 0.72 ? 'birch' : 'pine', x, z, s: lerp(0.68, 1.2, r()), yaw: r() * 6.283, v: r() < 0.5 ? 0 : 1, far });
  }
  return list;
}

/** A pine that came down across the burn long ago: snapped off at both ends, a few broken stubs, resting on both banks. */
function fallenTree({ groundAt, course, world, material, bare, between }) {
  const r = rng(63), LONG = 5.8, thick = (u) => lerp(0.27, 0.18, u) + 0.05 * smooth(0.16, 0, u), at = V();
  // Somewhere it lies clear of rocks and trees, near level, with a gap under it
  let best = null; for (const p of course.line) {
    if (p.x < between[0] || p.x > between[1] || p.fall > 0.12) continue;
    for (const turn of [-0.55, -0.3, 0.3, 0.55]) for (const way of [1, -1]) {
      const a = Math.atan2(-p.tz, p.tx) + Math.PI / 2 + turn, dx = Math.cos(a) * way, dz = -Math.sin(a) * way;
      // Each end beds into the bank under it
      const end = (k) => { let high = -9; for (const back of [0, 0.35, 0.7, 1.05]) high = Math.max(high, groundAt(p.x + dx * k * (LONG / 2 - back), p.z + dz * k * (LONG / 2 - back))); return V(p.x + dx * k * LONG / 2, high + thick(k < 0 ? 0.1 : 1) * 0.62, p.z + dz * k * LONG / 2); }, A = end(-1), B = end(1);
      let bad = Math.abs(A.y - B.y) * 1.2 + Math.abs(p.x - 6) * 0.05 + 2 * Math.max(0, A.y - thick(0) - groundAt(A.x, A.z)) + 2 * Math.max(0, B.y - thick(1) - groundAt(B.x, B.z));
      for (let i = 0; i <= 14; i++) { const u = i / 14; at.lerpVectors(A, B, u); if (world.around(at.x, at.z, 0.7).some((s) => Math.hypot(s.x - at.x, s.z - at.z) < s.reach * 0.8 + 0.35 && s.top > at.y - 0.4)) bad += 1; bad += Math.max(0, groundAt(at.x, at.z) - (at.y - thick(u) * 0.5)) * 4; }
      if (!best || bad < best.bad) best = { bad, A, B };
    }
  }
  const { A, B } = best, axis = B.clone().sub(A).normalize(), across = V(axis.z, 0, -axis.x).normalize(), up = V().crossVectors(axis, across); if (up.y < 0) up.negate();
  const spine = (u) => A.clone().lerp(B, u).addScaledVector(up, 0.05 * Math.sin(u * 3.1) + 0.02 * Math.sin(u * 9)).addScaledVector(across, 0.09 * Math.sin(u * 4 + 1)), wood = sheet(), N = 18, S = 24, group = new THREE.Group(); group.name = 'fallen tree';
  const wrap = limb(Array.from({ length: N + 1 }, (_, i) => [spine(i / N), thick(i / N) * (1 + (r() - 0.5) * 0.06)]), S, wood);
  // Not quite round, and swollen here and there
  for (let i = 0; i <= N; i++) { const c = spine(i / N); for (let q = 0; q <= S; q++) { const j = (i * (S + 1) + q) * 3, k = 1 + 0.16 * (noise2(Math.cos((q / S) * 6.2832) * 1.3 + 5, Math.sin((q / S) * 6.2832) * 1.3 + i * 0.5) - 0.5); wood.pos[j] = c.x + (wood.pos[j] - c.x) * k; wood.pos[j + 1] = c.y + (wood.pos[j + 1] - c.y) * k; wood.pos[j + 2] = c.z + (wood.pos[j + 2] - c.z) * k; } }
  // Where it broke: a ragged rim, and torn, weathered wood closing the end
  const raw = { pos: [], tint: [], idx: [] }, limbs = [];
  for (const [first, way, rough] of [[0, -1, 0.45], [N * (S + 1), 1, 1]]) torn(wood, raw, { first, sides: S, C: spine(way < 0 ? 0 : 1), axis, way, rough });
  // What is left of its branches: short, snapped blunt
  for (const [u, a, long, w] of [[0.36, 0.9, 0.17, 0.05], [0.55, 2.2, 0.34, 0.042], [0.68, 0.5, 0.13, 0.045], [0.79, 1.7, 0.42, 0.036], [0.9, 2.8, 0.2, 0.034]]) {
    const o = spine(u), d = across.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)).addScaledVector(axis, 0.45).normalize(), out = (k) => o.clone().addScaledVector(d, thick(u) * 0.8 + k).addScaledVector(up, 0.25 * k * k);
    limbs.push({ h: u * LONG, reach: long, sides: 8, points: [[o, w * 1.9], [out(0), w * 1.5], [out(0.06), w], [out(long * 0.6), w * 0.85], [out(long), w * 0.7], [out(long + 0.025), w * 0.35], [out(long + 0.02), 0.001]] }); limb(limbs.at(-1).points, 8, wood);
  }
  for (const m of [new THREE.Mesh(barkGeometry(wood), material), new THREE.Mesh(rawGeometry(raw), bare)]) { m.castShadow = m.receiveShadow = true; m.renderOrder = 1; group.add(m); }
  const yaw = Math.atan2(-axis.z, axis.x), PIECES = 12, solids = []; for (let i = 0; i < PIECES; i++) { const u = (i + 0.5) / PIECES, c = spine(u), w = thick(u); solids.push(world.add(block(c.x, c.z, yaw, LONG / PIECES / 2 + 0.02, w * 0.8, c.y - w * 0.95, c.y + w * 0.92, { wood: true }))); }
  const at2 = (h) => clamp(h / LONG), src = { kind: 'lying', long: LONG, rings: Array.from({ length: N + 1 }, (_, i) => (i / N) * LONG), line: (h) => spine(h / LONG), thick: (h) => thick(at2(h)), swell: (h, a) => 1 + 0.16 * (noise2(Math.cos(a) * 1.3 + 5, Math.sin(a) * 1.3 + (h / LONG) * N * 0.5) - 0.5), sides: S, wrap, limbs, rough: [0.45, 1], tone: [0.62, 0.44, 0.27] };
  return { group, src, solids };
}

const FAR = 32, FEW = 52; // m: from here on a tree is drawn plainer, and with fewer leaves
/** strewn: from createStrewn, told of the low plants, which explosions tear up. */
export function buildTrees({ place, list, groundAt, dirtAt, course, world, strewn, people, changed, press }) {
  const { site, pool, woods, mid } = place, alongPath = place.offPath;
  const object = new THREE.Group(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), tilt = rng(5); object.name = 'trees';
  const bark = { pine: barkMaterial(), birch: barkMaterial({ white: 1 }) }, map = Object.fromEntries(Object.entries(CARDS).map(([k, f]) => [k, f()])), leaf = { pine: leafMaterial(map.pine, { sway: 0.2, glow: 0.35 }), birch: leafMaterial(map.birch, { sway: 0.3, glow: 0.8 }) }, shade = { pine: shadeMaterial(map.pine), birch: shadeMaterial(map.birch) };
  const free = (x, z, r) => !world.around(x, z, r).some((s) => Math.hypot(s.x - x, s.z - z) < s.reach * 0.9 + r); list = list.filter((t) => free(t.x, t.z, 0.3));
  const groups = new Map(); for (const t of list) { const k = `${t.kind}${t.v}${Math.floor(t.x / 42)},${Math.floor(t.z / 42)}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
  const shapes = {}, standing = [], stands = [];
  for (const all of groups.values()) {
    const { kind, v } = all[0], shape = (shapes[`${kind}${v}`] ??= tree(kind, v + (kind === 'pine' ? 1 : 5))), wood = new THREE.InstancedMesh(shape.wood, bark[kind], all.length), crown = new THREE.InstancedMesh(shape.leaf, leaf[kind], all.length);
    all.forEach((t, i) => {
      const y = groundAt(t.x, t.z) - 0.05; m4.compose(V(t.x, y, t.z), q.setFromEuler(new THREE.Euler((tilt() - 0.5) * 0.09, t.yaw, (tilt() - 0.5) * 0.09)), V(t.s, t.s, t.s)); wood.setMatrixAt(i, m4); crown.setMatrixAt(i, m4);
      // Bullets meet the trunk as it really grows: leaning, bowed and thinner higher up
      const stand = m4.clone(), co = Math.cos(t.yaw), si = Math.sin(t.yaw), bend = (h, dx, dz) => { const up = clamp((h - y) / t.s, 0, shape.high), c = shape.at(up / shape.high).applyMatrix4(stand); return [c.x, c.z, shape.radius(up, Math.atan2(-(si * dx + co * dz), co * dx - si * dz)) * t.s * 0.985]; };
      standing.push({ src: shape.src, group: [wood, crown], i, stand, s: t.s, down: false, solid: world.add(post(t.x, t.z, shape.girth * 1.02 * t.s, y - 0.5, y + shape.high * t.s * 0.8, { wood: true, bend })) });
    });
    for (const m of [wood, crown]) { m.computeBoundingSphere(); m.receiveShadow = true; m.renderOrder = 1; object.add(m); } wood.castShadow = true; crown.renderOrder = 1.5;
    // The same crowns twice more: once ahead of themselves (leafMaterial), and once for the shadows of their own they cast (play/stage.js)
    const also = (mat, more) => { const m = Object.assign(new THREE.InstancedMesh(shape.leaf, mat, all.length), more); m.instanceMatrix = crown.instanceMatrix; m.boundingSphere = crown.boundingSphere; object.add(m); return m; };
    const first = also(leaf[kind].userData.first, { renderOrder: 1.4 }), cast = also(shade[kind], { castShadow: true, customDepthMaterial: shade[kind] }); cast.geometry = shape.few; cast.layers.set(3); stands.push({ wood, near: shape.wood, far: shape.plain, crowns: [crown, first], leaf: shape.leaf, few: shape.few, all });
    const stem = Object.assign(new THREE.InstancedMesh(shape.plain, bark[kind], all.length), { instanceMatrix: wood.instanceMatrix, boundingSphere: wood.boundingSphere, castShadow: true }); wood.userData.near = true; stem.layers.set(1); object.add(stem); // for the wide shadow map
  }
  const bare = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), old = barkMaterial({ lying: 1 }), log = woods.log && fallenTree({ groundAt, course, world, material: old, bare, between: woods.log }); if (log) object.add(log.group);
  // Cut wood is drawn piece by piece, so it has materials of its own
  const timber = createTimber({ object, world, standing, bark: { pine: barkMaterial({ felled: 1 }), birch: barkMaterial({ white: 1, felled: 1 }), lying: old }, leaf, shade, raw: bare, people, changed, press }); if (log) timber.adopt(log);
  // Low growth: heather in drifts on the drier slopes, bracken round the trees, rushes at the water's edge
  const r = rng(808), beds = { heather: [], bracken: [], rushes: [] }, clear = (x, z) => dirtAt(x, z) < 0.35 && Math.hypot(x - site.x, z - site.z) > (woods.low ?? 13) && alongPath(x, z) > 1.7;
  const sheer = (x, z) => Math.hypot(groundAt(x + 0.6, z) - groundAt(x - 0.6, z), groundAt(x, z + 0.6) - groundAt(x, z - 0.6)) > 0.72; // bare rock, there
  const put = (kind, x, z, s) => !(place.span && sheer(x, z)) && free(x, z, kind === 'heather' ? 0.12 : 0.28) && beds[kind].push([x, z, s, r() * 6.283, lerp(0.85, 1.2, r())]);
  const wide = (place.span ?? 150) + 20; for (let i = 0; i < 26000 * (wide / 170) ** 2; i++) { const x = mid[0] + (r() - 0.5) * wide, z = mid[1] + (r() - 0.5) * wide, k = fbm2(x * 0.075 + 60, z * 0.075 + 8, 3), h = r(); if (k > 0.6 && h < smooth(0.6, 0.72, k) * 0.62 && Math.hypot(x, z) > 5 && clear(x, z) && course.dampAt(x, z, groundAt(x, z)) < 0.1) put('heather', x, z, 0.55 + r() * 0.5); }
  for (const t of list) if (!t.far) for (let i = 0; i < 5; i++) { const a = r() * 6.283, d = 0.7 + r() * 2.6, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d; if (r() < 0.6 && clear(x, z) && course.bedAt(x, z, groundAt(x, z)) < 0.2) put('bracken', x, z, 0.75 + r() * 0.55); }
  for (const p of course.line) for (const side of [-1, 1]) if (r() < 0.3 && alongPath(p.x, p.z) > 2.2) { const o = side * (p.w + 0.05 + r() * 0.7), x = p.x - p.tz * o, z = p.z + p.tx * o; put(r() < 0.24 ? 'bracken' : 'rushes', x, z, 0.6 + r() * 0.5); }
  if (pool) for (let i = 0; i < 900; i++) { const a = r() * 6.283, d = 0.6 + r() * 0.75, x = pool.x + Math.cos(a) * pool.rx * d, z = pool.z + Math.sin(a) * pool.rz * d, w = pool.level - groundAt(x, z); if (w > -0.12 && w < 0.32 && noise2(x * 0.45, z * 0.45) > 0.46) put('rushes', x, z, 0.8 + r() * 0.6); }
  const plants = { heather: [tuftOf(0.95, 0.72, -0.12), leafMaterial(map.heather, { sway: 0.05, glow: 0.4, low: true })], bracken: [tuftOf(1.5, 1.1, -0.28), leafMaterial(map.bracken, { sway: 0.1, glow: 0.55, low: true })], rushes: [tuftOf(0.85, 1.15, -0.06), leafMaterial(map.rushes, { sway: 0.14, glow: 0.7, low: true })] };
  for (const [kind, spots] of Object.entries(beds)) {
    const [g, mat] = plants[kind], cells = new Map(); for (const s of spots) { const k = `${Math.floor(s[0] / 24)},${Math.floor(s[1] / 24)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(s); }
    for (const cell of cells.values()) { const m = new THREE.InstancedMesh(g, mat, cell.length); cell.forEach(([x, z, s, yaw, tall], i) => { m.setMatrixAt(i, m4.compose(V(x, groundAt(x, z), z), q.setFromEuler(new THREE.Euler(0, yaw, 0)), V(s, s * tall, s))); strewn.add(m, i, x, z); }); m.computeBoundingSphere(); m.receiveShadow = true; m.renderOrder = 1.6; m.userData.low = true; object.add(m); }
  }
  return { object, timber, /** Trunks and boughs are drawn plainer from a way off. */ refine(eye) { for (const s of stands) { let d = Infinity; for (const t of s.all) d = Math.min(d, Math.hypot(t.x - eye.x, t.z - eye.z)); s.wood.geometry = d > FAR ? s.far : s.near; for (const c of s.crowns) c.geometry = d > FEW ? s.few : s.leaf; } }, dispose() { for (const t of Object.values(map)) t.dispose(); for (const s of stands) for (const g of [s.near, s.far, s.leaf, s.few]) g.dispose(); } };
}
