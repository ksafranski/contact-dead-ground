// A stream running off the hills, and the pool it ends in, if it does. Shapes the ground it runs in, and draws the water.
import * as THREE from 'three';
import { clamp, lerp, rng, smooth, fbm2, noise2 } from '../kit/noise.js';
import { GLSL_SURF, SURF } from '../kit/textures.js';
import { DAY } from '../kit/light.js';
import { AIR } from './air.js';

/** A stream's course as closely spaced points { x, z, w, tx, tz (which way it flows), s (metres along) }. */
function lineOf(stream) {
  const c = new THREE.CatmullRomCurve3(stream.map(([x, z, w]) => new THREE.Vector3(x, w, z)), false, 'centripetal'), n = Math.round(c.getLength() / 0.4), p = c.getSpacedPoints(n);
  return p.map((v, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(n, i + 1)], d = Math.hypot(b.x - a.x, b.z - a.z); return { x: v.x, z: v.z, w: v.y, tx: (b.x - a.x) / d, tz: (b.z - a.z) / d, s: i * (c.getLength() / n) }; });
}

/** natural(x, z): the land before the water cut into it (same heights as pool.level). place: the map, for its stream, deep, ford, isles and pool. Returns how it changes the ground, and where the water stands. */
export function createCourse(natural, { stream, deep: DEEP, ford, isles = [], pool }) {
  const LINE = lineOf(stream), fords = [ford ?? []].flat(), BOX = LINE.reduce((b, p) => [Math.min(b[0], p.x), Math.min(b[1], p.z), Math.max(b[2], p.x), Math.max(b[3], p.z)], [1e9, 1e9, -1e9, -1e9]), WIDE = Math.max(...LINE.map((p) => p.w)), FAR = Math.max(6, WIDE + 3.6), LEAST = pool?.level ?? -Infinity;
  // The surface drops all the way, and never stands above the land beside it
  let top = Infinity; const n = LINE.length;
  for (const p of LINE) { let low = Infinity; for (const k of [-1.5, -0.8, 0, 0.8, 1.5]) low = Math.min(low, natural(p.x - p.tz * p.w * k, p.z + p.tx * p.w * k)); p.y = low - 0.2; }
  for (let r = 0; r < 6; r++) for (let i = 1; i < n - 1; i++) LINE[i].y = (LINE[i - 1].y + LINE[i].y * 2 + LINE[i + 1].y) / 4;
  for (const p of LINE) { top = Math.min(top - 0.002, p.y); p.y = Math.max(LEAST, top); }
  LINE.forEach((p, i) => { const a = LINE[Math.max(0, i - 2)], b = LINE[Math.min(n - 1, i + 2)]; p.fall = (a.y - b.y) / (b.s - a.s); });
  // Where it is steep it goes down in steps: a level stretch, then a drop over a ledge
  const LONG = LINE[n - 1].s, even = LINE.map((p) => p.y), read = (list, s) => { const k = clamp(s / LONG) * (n - 1), i = Math.min(n - 2, Math.floor(k)); return lerp(list[i], list[i + 1], k - i); }, falls = [];
  const falling = LINE.map((p) => p.fall), drops = []; let edge = even[0], from = 0, high = 0.3;
  for (let s = 0; s <= LONG; s += 0.05) {
    const y = read(even, s); if (read(falling, s) < 0.16) { edge = y; from = s; continue; }
    if (edge - y > high) { drops.push({ s: from, to: s, top: edge, low: y }); edge = y; from = s; high = 0.26 + 0.2 * fbm2(drops.length * 3.7, 9.1, 2); }
  }
  /** How high the water stands s metres along. Each level stretch is cut down to where it ends, so it never stands above its banks. */
  const level = (s) => { const d = drops.find((o) => s >= o.s && s < o.to); return d ? lerp(d.top, d.low + 0.03 * (1 - (s - d.s) / (d.to - d.s)), smooth(d.s, d.s + 0.34, s)) : read(even, s); };
  for (const d of drops) { const p = LINE[Math.round((d.s / LONG) * (n - 1))]; falls.push({ s: d.s, x: p.x, z: p.z, w: p.w, tx: p.tx, tz: p.tz, y: d.top, high: d.top - d.low }); }
  for (const p of LINE) p.y = Math.max(LEAST, level(p.s));
  const near = { p: LINE[0], d: 0 };
  /** The nearest part of the burn within `far` of a point: { p, d }, or null. */
  function closest(x, z, far = FAR) {
    if (x < BOX[0] - far || z < BOX[1] - far || x > BOX[2] + far || z > BOX[3] + far) return null;
    let best = far * far, k = -1; for (let i = 0; i < n; i += 4) { const dx = x - LINE[i].x, dz = z - LINE[i].z, d = dx * dx + dz * dz; if (d < best + 8 * Math.sqrt(best) * 0.2 + 1) { for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) { const ex = x - LINE[j].x, ez = z - LINE[j].z, e = ex * ex + ez * ez; if (e < best) { best = e; k = j; } } } }
    if (k < 0) return null; near.p = LINE[k]; near.d = Math.sqrt(best); return near;
  }
  /** Bars of gravel out in the water: how far from the middle of one a point is, 1 at its edge. */
  const onIsle = (o, x, z) => Math.hypot((x - o.x) / o.rx, (z - o.z) / o.rz) + (fbm2(x * 0.22 + 7, z * 0.22, 3) - 0.5) * 0.7;
  const inPool = (x, z) => (pool ? Math.hypot((x - pool.x) / pool.rx, (z - pool.z) / pool.rz) : 9);
  return {
    line: LINE, closest, falls, pool, ford, level: (s) => Math.max(LEAST, level(s)),
    /** The ground once the water has cut its bed, given its natural height. */
    carve(x, z, h) {
      const q = closest(x, z); if (q) {
        const { p } = q, rag = (fbm2(x * 0.9 + 4, z * 0.9, 2) - 0.5) * 0.7, d = Math.max(0, q.d + rag), w = p.w, deep = DEEP * lerp(0.75, 1.1, smooth(0.7, 1.4, w)) * fords.reduce((k, f) => Math.min(k, lerp(f.deep ?? 0.4, 1, smooth(...(f.reach ?? [1.7, 3.6]), Math.hypot(x - f.x, z - f.z)))), 1), last = smooth(LINE[n - 1].s, LINE[n - 1].s - 4, p.s);
        const bed = p.y - deep * (1 - smooth(0.1, w, d) * 0.85), side = p.y + (d - w) * 0.62 + 0.02; h = Math.min(h, d < w ? bed : Math.max(bed, side));
        if (d > w * 0.9 && d < w + 1.8 && last > 0) h = lerp(h, Math.max(h, p.y + 0.1 - (d - w) * 0.12), last * (1 - smooth(w + 0.9, w + 1.8, d))); // a lip where the land falls away beside it
        for (const o of isles) { const k = onIsle(o, x, z); if (k < 1.7) h = Math.max(h, lerp(p.y + o.high, p.y - deep, smooth(0.15, 1.6, k))); }
      }
      const o = inPool(x, z); if (o < 1.5) h = Math.min(h, lerp(pool.level - 0.95, h, smooth(0.15, 1.15, o + (fbm2(x * 0.5, z * 0.5, 2) - 0.5) * 0.35)));
      return h;
    },
    /** 0 dry land to 1 stream bed. */
    bedAt(x, z, h) { const q = closest(x, z, FAR - 2), a = q ? 1 - smooth(q.p.w * 0.85, q.p.w + 0.75, q.d + (fbm2(x * 1.3, z * 1.3, 2) - 0.5) * 0.9) : 0, o = inPool(x, z); return Math.max(a, o < 1.6 ? 1 - smooth(pool.level + 0.02, pool.level + 0.3, h + (fbm2(x * 1.3, z * 1.3, 2) - 0.5) * 0.25) : 0); },
    /** How damp the ground is: 1 at the water's edge, fading over a few metres. */
    dampAt(x, z, h) { const q = closest(x, z), a = q ? (1 - smooth(q.p.w, q.p.w + 4, q.d)) * (isles.length && q.d < q.p.w ? 1 - smooth(0.12, 0.45, h - q.p.y) : 1) : 0, o = inPool(x, z); return Math.max(a, o < 2 ? 1 - smooth(pool.level, pool.level + 1.1, h) : 0); },
    /** The height of the water's surface at a point, or -Infinity where there is none. */
    waterAt(x, z) { const o = inPool(x, z), q = closest(x, z, FAR - 2); return Math.max(o < 1.45 ? pool.level : -Infinity, q && q.d < q.p.w + 0.6 ? q.p.y : -Infinity); },
  };
}

/** Where each drop lands: drops thrown up, and a little mist hanging over it. Moved entirely by the graphics card. */
function buildSpray(course, { uTime, uColor }) {
  const r = rng(909), at = [], go = [], kind = [];
  for (const f of course.falls) {
    const s = f.s + 0.34, y = course.level(s + 0.1), put = (n, mist) => { for (let i = 0; i < n; i++) {
      const a = (r() - 0.5) * 1.7 * f.w, o = 0.26 + r() * 0.3, out = mist ? 0.12 : 0.35 + r() * 0.5, turn = (r() - 0.5) * 2.4, dx = f.tx * Math.cos(turn) - f.tz * Math.sin(turn), dz = f.tz * Math.cos(turn) + f.tx * Math.sin(turn);
      at.push(f.x - f.tz * a + f.tx * o, y + (mist ? 0.05 : 0.01), f.z + f.tx * a + f.tz * o, r()); go.push(dx * out, mist ? 0.16 + r() * 0.12 : (0.75 + r() * 0.95) * Math.sqrt(f.high / 0.36), dz * out, mist ? 1.5 + r() : 0.42 + r() * 0.22); kind.push(mist ? 0.2 + r() * 0.2 : 0.002 + r() * 0.0025, mist ? 1 : 0);
    } }; put(Math.round(40 * f.w), false); put(Math.round(6 * f.w), true);
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = kind.length / 2;
  for (const [n, list, k] of [['aAt', at, 4], ['aGo', go, 4], ['aKind', kind, 2]]) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(list), k));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime, uColor, uSunCol: DAY.sun, uSky: DAY.sky, uWind: AIR.uWind }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `attribute vec4 aAt, aGo; attribute vec2 aKind; uniform float uTime; uniform vec2 uWind; varying vec2 vAt; varying vec3 vLook;
      void main(){ float n = uTime / aGo.w + aAt.w * 7., age = fract(n), turn = floor(n), s = age * aGo.w, mist = aKind.y; float k = fract(sin(turn * 12.99 + aAt.w * 78.2) * 4375.5), j = fract(k * 57.3);
        vec3 p = aAt.xyz + vec3(k - .5, 0., j - .5) * .16 + aGo.xyz * s * (.65 + .7 * k); p.y -= (1. - mist) * 4.6 * s * s; p.xz += uWind * mist * s * .16;
        vec3 e = p - cameraPosition; float far = length(e); vec3 v = mix(aGo.xyz - vec3(0., 9.2 * s, 0.), vec3(0., 1., 0.), mist), side = normalize(cross(e / far, v)), up = normalize(cross(side, e / far)); // a drop is a short streak along its path
        float size = aKind.x * mix(1., .6 + 1.1 * age, mist), wide = max(size, far * .0007 * (1. - mist)); p += side * position.x * wide + up * position.y * mix(wide * 5., size, mist);
        float a = mix(.42 * smoothstep(0., .12, age) * smoothstep(1., .75, age) * size / wide * smoothstep(13., 7., far), .1 * smoothstep(0., .3, age) * smoothstep(1., .35, age), mist) * smoothstep(38., 22., far) * smoothstep(.15, mix(.35, 1.1, mist), far);
        vAt = position.xy; vLook = vec3(a, mist, k * 9.); gl_Position = a > .002 ? projectionMatrix * viewMatrix * vec4(p, 1.) : vec4(2., 2., 2., 1.); }`,
    fragmentShader: /* glsl */ `precision highp sampler2DArray; uniform sampler2DArray uColor; uniform vec3 uSunCol, uSky; varying vec2 vAt; varying vec3 vLook;
      void main(){ float d = 1. - dot(vAt, vAt); if (d <= 0.) discard; float a = vLook.x * mix(smoothstep(0., .6, d), d * d * smoothstep(.3, .75, texture(uColor, vec3(vAt * .13 + vLook.z, 7.)).r + d * .25), vLook.y); gl_FragColor = vec4((uSky * .75 + uSunCol * .42) * a, a); }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'spray'; mesh.frustumCulled = false; mesh.renderOrder = 4.6; return mesh;
}

const MIRROR = 1024;
/** groundAt: the finished ground. world: what stands in it, so the water thins out where it meets a stone. */
export function buildWater({ course, groundAt, world }) {
  const { pool } = course;
  const object = new THREE.Group(); object.name = 'water';
  const u = { ...SURF, uTime: { value: 0 }, uMirror: { value: null }, uMirrorAt: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 }, uRings: { value: Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, 0, -1)) } };
  const pos = [], flow = [], foam = [], bed = [], idx = [], L = course.line, ACROSS = 34, end0 = L.at(-1).s;
  /** The top of whatever is under the water there: bed or stone. */
  const under = (x, z) => { let h = groundAt(x, z); for (const s of world.around(x, z, 0)) if (s.kind === 'rock') h = Math.max(h, world.topOf(s, x, z)); return h; };
  // The burn: a ribbon a little wider than its bed, so its edges run into the banks, drawn in finer slices than the bed is cut in.
  // For each point: metres across and along, how long water takes to get there, and how much of it there is over the bed or a stone;
  // then how steep it is, how full of air (all of it in a drop, clearing downstream), and how hard it boils where a drop lands
  const SLICE = end0 > 90 ? 0.3 : 0.115, end = L.at(-1).s, slices = Math.round(end / SLICE), LAND = 0.32; let air = 0, late = 0;
  for (let i = 0; i <= slices; i++) {
    const s = (i / slices) * end, u = (s / end) * (L.length - 1), j = Math.min(L.length - 2, Math.floor(u)), f = u - j, mix = (key) => lerp(L[j][key], L[j + 1][key], f), w = mix('w'), wide = w + 1.1, tx = mix('tx'), tz = mix('tz'), cx = mix('x'), cz = mix('z');
    const steep = clamp(((course.level(s - 0.12) - course.level(s + 0.12)) / 0.24) * 1.4); air = Math.max(steep, air * Math.exp(-SLICE / 1.9), clamp(mix('fall') * 1.1 - 0.1)); late += SLICE / lerp(1, 2.4, Math.max(steep, air * 0.5));
    let boil = 0; for (const d of course.falls) { const o = s - d.s - LAND; if (o > -0.3 && o < 4) boil = Math.max(boil, smooth(-0.3, 0, o) * (1 - smooth(0.3, 0.9 + d.high * 4.6, o))); }
    for (let k = 0; k <= ACROSS; k++) {
      const a = (k / ACROSS) * 2 - 1, off = a * wide, x = cx - tz * off, z = cz + tx * off, rough = clamp(air * 1.2 - 0.1), side = 1 - smooth(w * 0.7, w * 1.25, Math.abs(off));
      // A drop never breaks in one straight line: here it goes early, there late, higher over one stone than the next
      let y = course.level(s + (fbm2(x * 1.1 + 5, z * 1.1, 2) - 0.5) * 1.1 * rough) + ((fbm2(x * 1.7 + 2, z * 1.7 + 8, 2) - 0.5) * 0.17 + (noise2(x * 4.3, z * 4.3) - 0.5) * 0.06) * rough + 0.045 * boil * side;
      const g = groundAt(x, z); if (rough > 0 && y < g + 0.12) y += (g + 0.06 + 0.06 * Math.exp((y - g - 0.12) * 8) - y) * (1 - smooth(w * 0.65, w * 1.05, Math.abs(off))); // runs over the ledges, never under them
      pos.push(x, y, z); bed.push(under(x, z), (w + 0.5 - Math.abs(off)) * 0.4, rough); flow.push(off, s, late, 0); foam.push(steep, air * lerp(0.45, 1, side), boil * lerp(0.3, 1, side), smooth(end, end - 2.4, s));
    }
    if (i) for (let k = 0; k < ACROSS; k++) { const a = i * (ACROSS + 1) + k, b = a - ACROSS - 1; idx.push(b, b + 1, a, a, b + 1, a + 1); }
  }
  // Water has no corners: take the peaks off, twice across and once along. Then see how much there is, and never any out over the bank
  const ROW = ACROSS + 1, many = pos.length / 3; for (const step of [1, 1, ROW]) { const was = pos.filter((_, i) => i % 3 === 1); for (let i = ROW; i < many - ROW; i++) if (i % ROW && (i + 1) % ROW) pos[i * 3 + 1] = lerp(was[i], (was[i - step] + was[i] * 2 + was[i + step]) / 4, bed[i * 3 + 2]); }
  for (let i = 0; i < many; i++) flow[i * 4 + 3] = Math.min(pos[i * 3 + 1] - bed[i * 3], bed[i * 3 + 1]);
  const start = pos.length / 3, R = 30, C = 64;
  if (pool) for (let j = 0; j <= R; j++) for (let i = 0; i < C; i++) { const a = (i / C) * 6.2832, r = (j / R) * 1.45, x = pool.x + Math.cos(a) * r * pool.rx, z = pool.z + Math.sin(a) * r * pool.rz; pos.push(x, pool.level, z); flow.push(x, z, 0, pool.level - under(x, z)); foam.push(0, 0, 0, 2); if (j < R) { const o = start + j * C, k = (i + 1) % C; idx.push(o + i, o + k, o + C + i, o + C + i, o + k, o + C + k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 4)); g.setAttribute('aFoam', new THREE.Float32BufferAttribute(foam, 4)); g.setIndex(idx); g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0x0c0f0b, roughness: 0.06, transparent: true, premultipliedAlpha: true, depthWrite: false, envMapIntensity: 1 });
  mat.defines.HAZE_OVER = ''; mat.customProgramCacheKey = () => 'water';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uColor; uniform float uTime; attribute vec4 aFlow, aFoam; varying vec4 vFlow, vFoam; varying vec3 vW; varying vec4 vM; varying vec3 vUpW; uniform mat4 uMirrorAt;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFlow = aFlow; vFoam = aFoam; vUpW = normal; float churn = max(aFoam.z, aFoam.y * .35) * smoothstep(.02, .2, aFlow.w);
        // Where it boils the surface heaves up and down on the spot
        if (churn > .01) { vec2 p = position.xz; float up = textureLod(uColor, vec3(p * .8 + vec2(uTime * .19, -uTime * .13), 7.), 3.).r + textureLod(uColor, vec3(p * .71 + vec2(-uTime * .16, uTime * .21) + .4, 7.), 3.).r - 1.; up *= .24 * churn; transformed.y += up; vFlow.w += up; }
        vW = transformed; vM = uMirrorAt * vec4(position, 1.);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GLSL_SURF}\nvarying vec4 vFlow, vFoam; varying vec3 vW; varying vec4 vM; varying vec3 vUpW; uniform float uTime, uMirrorOn; uniform sampler2D uMirror; uniform vec4 uRings[12]; float wFoam, wDeep, wMilk, wEdge; vec3 wN;
      // Scum on open water: soft rafts, torn into holes
      float lace(vec2 p){ vec4 k = noiseAt(p * .4); return smoothstep(.5, .66, k.g + (k.b - .5) * .35) * smoothstep(.42, .62, noiseAt(p * .27 + .3).r); }`)
      .replace('#include <color_fragment>', `
        wDeep = vFlow.w; if (wDeep < -.05) discard; bool pool = vFoam.w > 1.5; float steep = vFoam.x, air = vFoam.y, boil = vFoam.z, t = uTime; vec3 a, b; vec2 p = vFlow.xy;
        if (pool) { a = texture(uSlope, vec3(vW.xz * .32 + vec2(t * .018, t * .011), 8.)).xyz; b = texture(uSlope, vec3(vW.zx * .51 + vec2(-t * .013, t * .021), 8.)).xyz; }
        else { vec2 q = vec2(p.x * .5, vFlow.z * .32); a = texture(uSlope, vec3(q - vec2(0., t * .11), 8.)).xyz; b = texture(uSlope, vec3(q * 1.7 + .3 - vec2(t * .02, t * .19), 8.)).xyz; }
        vec2 r = (a.xy + b.xy - 1.) * (pool ? .09 : mix(.24, .6, steep));
        // Rings where something has struck the surface, white where it was torn up
        float dash = 0.; for (int i = 0; i < 12; i++) if (uRings[i].w >= 0.) { vec2 d = vW.xz - uRings[i].xz; float l = length(d), at = uRings[i].w * 1.5, w = (l - at) * 9., big = uRings[i].y; dash += big * exp(-uRings[i].w * 2.2) * (exp(-w * w * .16) * .55 + smoothstep(.75 * big, .1, l)); r += (d / max(l, .01)) * sin(w * 1.4) * exp(-w * w * .22) * exp(-uRings[i].w * 1.9) * uRings[i].y; }
        wFoam = wMilk = 0.; float shade = .5, fine = .5;
        if (!pool) {
          vec4 eddy = noiseAt(p * .2 + vec2(t * .012, -t * .03)); vec2 e = eddy.rg - .5; fine = noiseAt(p * .5 + .37).b;
          // Falling: threads of white drawn out down the drop, some of it faster than the rest
          vec2 ride = vec2(p.x + (a.x - .5) * .5, vFlow.z); float broad = noiseAt((ride - vec2(0., t * .36)) * vec2(.36, .17)).g, thin = noiseAt((ride - vec2(0., t * .47)) * vec2(.62, .25) + .37).b, veins = 1. - abs(2. * noiseAt((ride - vec2(t * .03, t * .31)) * vec2(.8, .4) + .7).g - 1.);
          float strand = noiseAt((ride - vec2(0., t * .55)) * vec2(1.45, .11) + .19).g, sheet = (broad - .5) * 1.3 + (thin - .5) * .9 + (strand - .5) * 1.25 + (veins - .8) * .3 + .5, fall = smoothstep(.36, 1.12, sheet + steep * .85 - .26) * smoothstep(.16, .5, steep);
          // Boiling: two patterns sliding through each other, so blobs and threads of foam swell, tear and close again where they are
          vec2 c = p * .47; float m = noiseAt(c + vec2(t * .10, t * .055) + e * .3).g, n = noiseAt(c * 1.13 + vec2(-t * .085, -t * .115) - e * .24 + .37).g, mass = m + n - 1.;
          float froth = smoothstep(-.16, .2, mass + (boil - .72) * .42 + (fine - .5) * .16), thread = 1. - smoothstep(.0, .11, abs(m - n)); float churn = boil * clamp(froth + thread * .5 * smoothstep(.1, .5, boil), 0., 1.);
          // Drifting off: carried along and turned about by the eddies, each patch fading out as a new one forms
          vec2 v = vec2(e.x * 2.6, mix(.5, 1.25, air) + e.y * 2.2); float T = 1.5, k1 = t / T + eddy.r * 2., k2 = k1 + .5, f1 = fract(k1), f2 = fract(k2);
          float drift = mix(lace(p - v * (f1 - .5) * T + floor(k1) * vec2(.37, .61)), lace(p - v * (f2 - .5) * T + floor(k2) * vec2(.53, .29) + .5), abs(2. * f1 - 1.)) * smoothstep(.04, .5, air) * (1. - steep);
          float collar = smoothstep(.1, .01, wDeep + (fine - .5) * .08) * (.12 + .6 * air);
          wFoam = clamp(max(max(fall, churn), drift * .8) + collar, 0., 1.); wMilk = clamp(steep * .55 + boil * .8 + air * .22, 0., 1.); shade = clamp(.5 + mass * 1.5 * (1. - steep) + (sheet - .5) * .5 * steep, 0., 1.);
          vec2 h1 = texture(uSlope, vec3(p * .8 + vec2(t * .13, t * .08) + e * .3, 8.)).xy, h2 = texture(uSlope, vec3(p * .93 - vec2(t * .10, t * .15) + .4, 8.)).xy; r = mix(r, (h1 + h2 - 1.) * .95, max(boil, air * .35) * (1. - steep));
        }
        if (dash > .02) { float torn = noiseAt(vW.xz * .8 + t * .05).g * .6 + noiseAt(vW.zx * 1.9 - t * .07).b * .5; wFoam = max(wFoam, smoothstep(.62, .95, torn + min(dash, 1.1) * .62)); }
        float far = length(vViewPosition); r *= 1. - .82 * smoothstep(5., 34., far); wN = normalize((pool ? vec3(0., 1., 0.) : normalize(vUpW)) + vec3(r.x, 0., r.y));
        // It thins away over a hand's breadth where it meets the bank or a stone, and raggedly
        wEdge = pool ? smoothstep(-.03, .03, wDeep) : smoothstep(-.01, mix(.05, .13, max(air, steep)), wDeep + (fine - .5) * .09 - .01);
        diffuseColor.rgb = mix(mix(vec3(.03, .028, .013), vec3(.17, .2, .185), wMilk), mix(vec3(.33, .37, .38), vec3(.6, .62, .62), shade), wFoam);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.05, .22, wMilk), .75, wFoam);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wN, 0.)).xyz);')
      .replace('#include <opaque_fragment>', `
        float face = max(dot(normalize(vViewPosition), normal), 0.), fres = (pool ? .02 : .035) + .98 * pow(1. - face, 5.), body = 1. - exp(-max(wDeep, 0.) / max(face, .3) * (pool ? 1.05 : mix(1.75, 7., wMilk)));
        // Low down it mirrors the banks, not the sky
        vec3 back = reflect(normalize(vHaze), wN); float open = pool ? .72 : smoothstep(.02, .55, back.y);
        vec3 shine = reflectedLight.directSpecular + reflectedLight.indirectSpecular * mix(vec3(.24, .25, .2), vec3(.9), open);
        if (pool && uMirrorOn > 0.) { vec2 m = vM.xy / vM.w + wN.xz * vec2(.35, .5) * .35; vec3 c = texture2D(uMirror, clamp(m, .002, .998)).rgb; shine = mix(shine, c * fres + reflectedLight.directSpecular, uMirrorOn); }
        float seen = wEdge * min(vFoam.w, 1.), alpha = clamp(max(body * .93, wFoam * .96) + fres * .35, 0., 1.) * seen;
        gl_FragColor = vec4((reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * alpha + shine * seen * (1. - wFoam * .7) * (1. - wMilk * .45), alpha);`)
      .replace('#include <premultiplied_alpha_fragment>', '');
  };
  const depth = g.attributes.aFlow, whole = depth.array.slice();
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.renderOrder = 4.5; mesh.name = 'surface'; mesh.frustumCulled = false; object.add(mesh);

  const spray = buildSpray(course, u); object.add(spray);

  // The pool reflects what stands round it: the scene drawn again from below, without the small stuff
  const target = new THREE.WebGLRenderTarget(MIRROR, MIRROR * 0.6, { type: THREE.HalfFloatType, samples: 0 }); u.uMirror.value = target.texture;
  const eye = new THREE.PerspectiveCamera(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q4 = new THREE.Vector4(), look = new THREE.Vector3(), up = new THREE.Vector3(), bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), frustum = new THREE.Frustum(), bounds = pool && new THREE.Sphere(new THREE.Vector3(pool.x, pool.level, pool.z), 11), pv = new THREE.Matrix4();
  let ring = 0, skip = false;
  return {
    object,
    /** Rings on the water at a point. */
    ring(x, z, size = 0.5) { u.uRings.value[(ring = (ring + 1) % 12)].set(x, size, z, 0); },
    update(dt, t) { u.uTime.value = t; for (const r of u.uRings.value) if (r.w >= 0 && (r.w += dt) > 3) r.w = -1; },
    /** Measures how deep it is again within r of a place, when a stone there has gone or come. Without a place, as it was at first. */
    sound(x, z, r) {
      if (x === undefined) { depth.array.set(whole); depth.needsUpdate = true; return; } let any = false;
      for (let i = 0; i < depth.count; i++) { const px = pos[i * 3], pz = pos[i * 3 + 2]; if (Math.abs(px - x) > r || Math.abs(pz - z) > r) continue; const over = pos[i * 3 + 1] - under(px, pz); depth.array[i * 4 + 3] = i < start ? Math.min(over, bed[i * 3 + 1]) : over; any = true; }
      if (any) depth.needsUpdate = true;
    },
    /** hide: what to leave out of the reflection. Call before drawing the picture. */
    mirror(renderer, scene, camera, hide) {
      if (!pool) return;
      frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const d = camera.position.distanceTo(bounds.center), y = camera.position.y - pool.level;
      u.uMirrorOn.value = 1 - smooth(44, 60, d); if (d > 60 || y < 0.05 || !frustum.intersectsSphere(bounds)) return void (u.uMirrorOn.value = d > 60 ? 0 : u.uMirrorOn.value);
      if (d > 9 && (skip = !skip)) return; camera.getWorldDirection(look); up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      eye.position.copy(camera.position).setY(2 * pool.level - camera.position.y); eye.up.set(up.x, -up.y, up.z); eye.lookAt(eye.position.x + look.x, eye.position.y - look.y, eye.position.z + look.z);
      eye.near = camera.near; eye.far = camera.far; eye.updateMatrixWorld(); eye.projectionMatrix.copy(camera.projectionMatrix); eye.projectionMatrix.elements[8] *= -1; eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      u.uMirrorAt.value.copy(bias).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
      // Cut off everything under the surface
      plane.setFromNormalAndCoplanarPoint(up.set(0, 1, 0), look.set(0, pool.level - 0.03, 0)).applyMatrix4(eye.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const P = eye.projectionMatrix.elements;
      q4.set((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); clip.multiplyScalar(2 / clip.dot(q4)); P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1; P[14] = clip.w;
      const seen = hide.map((o) => o.visible); for (const o of hide) o.visible = false; object.visible = false;
      const was = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, eye); renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = auto;
      hide.forEach((o, i) => { o.visible = seen[i]; }); object.visible = true;
    },
    dispose() { target.dispose(); },
  };
}
