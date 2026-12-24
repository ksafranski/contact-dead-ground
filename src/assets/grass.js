// Grass that is only ever drawn round the eye, but stands the same wherever you come back to. The graphics card plants it: each blade looks up
// the ground under it, how thick the grass is there, how the wind blows and who is wading through.
import * as THREE from 'three';
import { clamp, lerp, rng } from '../kit/noise.js';
import { GLSL_SURF } from '../kit/textures.js';
import { AIR, GLSL_AIR } from './air.js';

/** size of a patch (m), tufts in it, blades per tuft, segments per blade, width (m), and how near and far it is used: [starts, full, still full, gone]. */
const RINGS = [
  { size: 4, tufts: 760, blades: 6, segs: 3, wide: 0.0095, spread: 0.085, from: [-2, -1, 10, 14] },
  { size: 8, tufts: 800, blades: 6, segs: 2, wide: 0.02, spread: 0.17, from: [10, 14, 31, 39] },
  { size: 16, tufts: 760, blades: 7, segs: 1, wide: 0.05, spread: 0.4, from: [31, 39, 74, 92] },
];

const SHARE = [0.25, 0.5, 0.75, 1];

function patchOf({ size, tufts, blades, segs, wide, spread }, seed) {
  const r = rng(seed), root = [], blade = [], idx = [], ids = Array.from({ length: tufts }, r).sort((a, b) => a - b); // those that grow where it is thinnest come first
  for (let t = 0; t < tufts; t++) {
    const x = (r() - 0.5) * size, z = (r() - 0.5) * size, id = ids[t];
    for (let b = 0; b < blades; b++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * spread, bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d, face = r() * 6.283, lean = 0.1 + r() * 0.75, h = 0.55 + r() * 0.6, w = wide * (0.7 + r() * 0.6), start = root.length / 4;
      for (let s = 0; s <= segs; s++) { const v = s / segs, ww = w * (1 - v ** 1.8) * 0.5; for (const side of s < segs ? [-1, 1] : [0]) { root.push(bx, bz, face, id); blade.push(side * ww, v, lean, h); } }
      for (let s = 0; s < segs - 1; s++) { const k = start + s * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      const k = start + (segs - 1) * 2; idx.push(k, k + 1, k + 2);
    }
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((root.length / 4) * 3), 3)); // (three wants one; the shader places everything)
  g.setAttribute('normal', g.attributes.position); g.setAttribute('aRoot', new THREE.Float32BufferAttribute(root, 4)); g.setAttribute('aBlade', new THREE.Float32BufferAttribute(blade, 4)); g.setIndex(idx); return g;
}

/** chart: { texture (height, thickness, dryness, damp or, below nothing, burnt), x, z (its middle), size (m) }. */
function material(chart, near) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.DoubleSide });
  const own = { uChart: { value: chart.texture }, uChartAt: { value: new THREE.Vector3(chart.x, chart.z, chart.size) }, uThick: { value: 1 } };
  m.userData.own = own; if (near) m.defines.WADED = ''; m.customProgramCacheKey = () => `grass${near}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, AIR, own);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray; uniform sampler2DArray uColor; uniform sampler2D uChart; uniform vec3 uChartAt; uniform float uThick; ${GLSL_AIR}
        attribute vec4 aRoot, aBlade, aPatch; attribute vec4 aRing; varying float vTip; varying vec3 vTone, vWP;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
      .replace('#include <begin_vertex>', `
        float c = cos(aPatch.z), n = sin(aPatch.z); vec2 at = aPatch.xy + vec2(c * aRoot.x + n * aRoot.y, c * aRoot.y - n * aRoot.x);
        float grow = aRoot.w, id = fract(aRoot.w + aPatch.w), id2 = fract(id * 37.31), id3 = fract(aRoot.z * 17.13 + id * 5.7);
        vec2 cuv = (at - uChartAt.xy) / uChartAt.z + .5; vec4 land = textureLod(uChart, cuv, 0.);
        float d = distance(at, cameraPosition.xz), near = smoothstep(aRing.x, aRing.y, d - id2 * .8) , far = 1. - smoothstep(aRing.z, aRing.w, d + id2 * 2.), thick = land.y * uThick;
        float burnt = clamp(-land.w * 1.25 + (id2 - .5) * .35 * step(land.w, -.01), 0., 1.), keep = step(grow, thick) * near * far * step(.001, cuv.x) * step(cuv.x, .999) * step(.001, cuv.y) * step(cuv.y, .999) * step(burnt, .5 + id3 * .6); if (keep <= 0.) { gl_Position = vec4(0., 0., 2., 1.); return; } land.w = max(land.w, 0.); // most don't grow, so nothing more is worked out for them
        float clump = textureLod(uColor, vec3(at * .043, 7.), 0.).g, tall = mix(.13, .46, smoothstep(.36, .68, clump) * .72 + id2 * .28) * (.4 + .6 * min(1., land.y * 1.25)) * (1. + land.w * .55);
        float h = tall * aBlade.w * keep * (1. - .55 * burnt), v = aBlade.y, gust = gustAt(at);
        // Which way it leans: its own habit, the wind, and whatever is pushing it over
        vec2 face = vec2(cos(aRoot.z), sin(aRoot.z)), bend = face * aBlade.z * (.7 + .3 * id3); float shiver = sin(uTime * (5. + 3. * id3) + id * 40. + at.x * 3.) * (.05 + .16 * gust); bend += uWind * (gust * 1.15 + .08 + shiver) + vec2(-uWind.y, uWind.x) * shiver * .5;
        float press = 0.;
        #ifdef WADED
        if (d < 24.) for (int i = 0; i < MEN; i++) { vec2 o = at - uMen[i].xz; float l = length(o), k = (1. - smoothstep(.12, uMen[i].w, l)) * step(abs(land.x - uMen[i].y), .9); bend += o / max(l, .03) * k * 1.7; press = max(press, k); }
        for (int i = 0; i < BLASTS; i++) if (uBlasts[i].w > 0.) { vec2 o = at - uBlasts[i].xz; float l = length(o), wave = uBlasts[i].w * 17., k = exp(-pow((l - wave) * .42, 2.)) * exp(-uBlasts[i].w * 2.6) * step(l, 24.); bend += o / max(l, .1) * k * 2.4; }
        #endif
        // Bent as an arc, so it keeps its length
        float A = max(length(bend), .001); A = 2.1 * (1. - exp(-A * .62)); vec2 way = bend / max(length(bend), .001); float len = h * (1. - .45 * press), s = A * v; vec3 spine = vec3(way.x * (1. - cos(s)) / A, sin(s) / A, way.y * (1. - cos(s)) / A) * len;
        // Turned partly toward the eye, so blades never vanish edge on
        vec2 toEye = normalize(cameraPosition.xz - at), side = normalize(mix(vec2(-face.y, face.x), vec2(-toEye.y, toEye.x) * sign(dot(vec2(-face.y, face.x), vec2(-toEye.y, toEye.x)) + .001), .45));
        vec3 transformed = vec3(at.x, land.x - .02, at.y) + spine + vec3(side.x, 0., side.y) * aBlade.x * keep * (1. + d * .012);
        vec3 up = normalize(vec3(way.x * -cos(s), sin(s) + .35, way.y * -cos(s))); objectNormal = normalize(mix(vec3(0., 1., 0.), up + vec3(side.x, 0., side.y) * sign(aBlade.x) * .55, .62));
        transformedNormal = normalize((viewMatrix * vec4(objectNormal, 0.)).xyz); vNormal = transformedNormal;
        float dry = clamp(land.z * .85 + (id2 - .5) * .3 + step(.86, id3) * .4 - land.w * .5, 0., 1.);
        vec3 lo = mix(vec3(.030, .043, .011), vec3(.085, .066, .028), dry), hi = mix(mix(vec3(.140, .176, .048), vec3(.19, .22, .08), id3), vec3(.36, .31, .155), dry);
        vTone = mix(lo, hi, v * v * .55 + v * .45) * mix(.75, 1.22, id2) * mix(.62, 1., smoothstep(0., .5, v)) * (1. + .32 * gust * v); vTone = mix(vTone, vec3(.02, .017, .013), clamp(burnt * 1.7 * (.45 + .55 * v), 0., .93));
        // Farther off, single blades stand out less from the turf
        vTone = mix(vTone, mix(vec3(.098, .118, .036), vec3(.19, .17, .075), dry) * (.7 + .5 * v), smoothstep(16., 60., d) * .62);
        vTip = v; vWP = transformed;`)
      .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4(transformed, 1.); gl_Position = projectionMatrix * mvPosition;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTip; varying vec3 vTone, vWP; uniform vec3 uSun;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vTone;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        // Light coming through the blade from behind, wherever the sun reaches it
        vec3 ray = normalize(vWP - cameraPosition); float thru = pow(max(dot(ray, uSun), 0.), 3.) * .9 + .16; reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(1.15, 1.1, .55) * thru * vTip * .3;`)
      .replace('#include <aomap_fragment>', 'float deep = mix(.42, 1., smoothstep(0., .7, vTip)); reflectedLight.indirectDiffuse *= deep; reflectedLight.indirectSpecular *= deep * .5; reflectedLight.directSpecular *= .55 * vTip;');
  };
  return m;
}

/** heightAt: the ground, for telling which patches are in view. */
export function createGrass({ chart, heightAt, amount = 1 }) {
  const object = new THREE.Group(), mats = [material(chart, true), material(chart, false)], frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), ball = new THREE.Sphere(); object.name = 'grass'; for (const m of mats) m.userData.own.uThick.value = amount;
  // Patches where little grows are drawn with only the first part of their tufts (SHARE), and those where none does not at all
  const { data, width: side } = chart.texture.image, lush = Float32Array.from({ length: side * side }, (_, k) => data[k * 4 + 1]);
  const thickest = (cx, cz, half) => { const f = (v, m) => ((v - m) / chart.size + 0.5) * side, a = Math.max(0, Math.floor(f(cx - half, chart.x)) - 1), b = Math.min(side - 1, Math.ceil(f(cx + half, chart.x)) + 1), c = Math.max(0, Math.floor(f(cz - half, chart.z)) - 1), d = Math.min(side - 1, Math.ceil(f(cz + half, chart.z)) + 1); let m = 0; for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) m = Math.max(m, lush[i + j * side]); return m * amount; };
  const rings = RINGS.map((ring, i) => {
    const whole = patchOf(ring, 11 + i * 7), most = Math.ceil((2 * ring.from[3]) / ring.size + 2) ** 2, edge = new THREE.InstancedBufferAttribute(new Float32Array(ring.from), 4, false, 1e6);
    const parts = SHARE.map((share) => {
      const g = new THREE.InstancedBufferGeometry(), at = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4); at.setUsage(THREE.DynamicDrawUsage); for (const [k, a] of Object.entries(whole.attributes)) g.setAttribute(k, a);
      g.setIndex(whole.index); g.setDrawRange(0, (whole.index.count / ring.tufts) * Math.ceil(ring.tufts * share)); g.setAttribute('aPatch', at); g.setAttribute('aRing', edge); g.instanceCount = 0;
      const m = new THREE.Mesh(g, mats[i < 2 ? 0 : 1]); m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 2; m.userData.fixed = true; object.add(m); return { share, g, at, mesh: m, n: 0 };
    });
    return { ...ring, parts, heights: new Map() };
  });
  const hash = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  return {
    object,
    /** Plants the patches that can be seen from here. */
    update(camera) {
      frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const { x, z } = camera.position;
      for (const r of rings) {
        const { size, from } = r, out = from[3], i0 = Math.floor((x - out) / size), i1 = Math.floor((x + out) / size), j0 = Math.floor((z - out) / size), j1 = Math.floor((z + out) / size); for (const p of r.parts) p.n = 0;
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const cx = (i + 0.5) * size, cz = (j + 0.5) * size, d = Math.hypot(cx - x, cz - z), half = size * 0.71; if (d - half > out || d + half < from[0]) continue;
          if (Math.abs(cx - chart.x) > chart.size / 2 + half || Math.abs(cz - chart.z) > chart.size / 2 + half) continue;
          const k = i * 4096 + j; let h = r.heights.get(k); if (!h) { let lo = Infinity, hi = -Infinity; for (const a of [-0.5, 0, 0.5]) for (const b of [-0.5, 0, 0.5]) { const y = heightAt(cx + a * size, cz + b * size); lo = Math.min(lo, y); hi = Math.max(hi, y); } r.heights.set(k, (h = [(lo + hi) / 2 + 0.2, Math.hypot(half, (hi - lo) / 2 + 0.4), thickest(cx, cz, size / 2 + r.spread)])); } if (h[2] <= 0) continue;
          ball.center.set(cx, h[0], cz); ball.radius = h[1]; if (!frustum.intersectsSphere(ball)) continue;
          const u = hash(i, j), p = r.parts.find((q) => h[2] <= q.share) ?? r.parts.at(-1); p.at.setXYZW(p.n++, cx, cz, Math.floor(u * 4) * 1.5708, u);
        }
        for (const { g, mesh, at, n } of r.parts) { g.instanceCount = n; mesh.visible = n > 0; if (n) { at.clearUpdateRanges(); at.addUpdateRange(0, n * 4); at.needsUpdate = true; } }
      }
    },
  };
}
