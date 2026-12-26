// What shooting looks like: tracers and the vapor they leave, muzzle flashes, smoke and fire that take the light, sparks, dust, splashes,
// and the marks left behind. Everything is drawn in three goes, however much is happening.
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../kit/noise.js';
import { HAZE, DAY } from '../kit/light.js';
import { GLSL_NOISE } from '../kit/noise.js';
import { patch } from '../kit/materials.js';
import { SURF } from '../kit/textures.js';
import { AIR } from './air.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Pictures of puffs, flames and such, painted once: slope across (2), inner detail, and how solid. Four by four. */
const ART = /* glsl */ `precision highp float; varying vec2 vUv; ${GLSL_NOISE}
  float bl(vec2 p, float s, int n){ float d = 0.; for (int i = 0; i < 9; i++) { if (i >= n) break; vec2 c = (vec2(h31(vec3(s, i, 1.)), h31(vec3(s, i, 2.))) - .5) * 1.05; float r = .3 + .34 * h31(vec3(s, i, 3.)); d = max(d, 1. - length(p - c) / r); } return d; }
  float puff(vec2 p, float s){ float e = fb(vec3(p * 2.6, s)) - .5, f = fb(vec3(p * 7., s + 4.)) - .5; float b = bl(p + e * .3, s, 9); return b * .85 + e * .55 + f * .3 - smoothstep(.55, 1., length(p)) * .9; }
  void main(){ vec2 g = floor(vUv * 4.), p = fract(vUv * 4.) * 2. - 1.; int k = int(g.x + g.y * 4.); float s = float(k) * 7.31 + 2., r = length(p), a = atan(p.y, p.x); vec4 o = vec4(.5, .5, 0., 0.); float edge = smoothstep(1., .82, max(abs(p.x), abs(p.y)));
    if (k < 4) { float e = .035, h = puff(p, s), hx = puff(p + vec2(e, 0.), s), hy = puff(p + vec2(0., e), s); vec2 n = vec2(h - hx, h - hy) / e * .32; n = n / sqrt(1. + dot(n, n)) + p * .35; o = vec4(clamp(n * .5 + .5, 0., 1.), clamp(h * .8 + .35 + (fb(vec3(p * 9., s)) - .5) * .6, 0., 1.), smoothstep(-.02, .42, h)); } // smoke and fire
    else if (k < 6) { float d = 0.; for (int i = 0; i < 46; i++) { vec3 q = vec3(h31(vec3(s, i, 5.)), h31(vec3(s, i, 6.)), h31(vec3(s, i, 7.))); float t = q.x * 6.283, u = .08 + pow(q.y, .7) * .8; vec2 c = vec2(cos(t), sin(t)) * u, m = p - c; float z = .02 + .07 * q.z * (1. - u * .7); m = vec2(dot(m, c / u), dot(m, vec2(-c.y, c.x) / u)) / vec2(1.7, 1.); d = max(d, smoothstep(z, z * .55, length(m) + (vn(vec3(p * 22., s)) - .5) * z * .8)); } o = vec4(p * .3 + .5, .4 + .5 * vn(vec3(p * 9., s)), d); } // clods or drops flung out
    else if (k == 6) o = vec4(.5, .5, exp(-r * r * 9.), pow(max(0., 1. - r), 2.2)); // glow
    else if (k == 7) { float w = 0.; for (int i = 0; i < 7; i++) { float t = (float(i) + h31(vec3(i, 3., 8.)) * .7) * .8976, u = .45 + .5 * h31(vec3(i, 4., 9.)), d = abs(mod(a - t + 3.1416, 6.2832) - 3.1416); w = max(w, (1. - smoothstep(0., .34 * (1. - r / u), d)) * step(r, u)); } w += exp(-r * r * 22.) * 1.5; w *= .65 + .7 * fb(vec3(p * 5., 3.)); o = vec4(.5, .5, clamp(w, 0., 1.), clamp(w, 0., 1.)); } // muzzle flash from the front
    else if (k == 8) { float u = p.x * .5 + .5, wide = .62 * pow(u, .55) * pow(1. - u, .65) * 1.7; float n = fb(vec3(p.x * 4., p.y * 5., 7.)); float w = smoothstep(wide, wide * .25, abs(p.y) + (n - .5) * .3) * smoothstep(0., .04, u); o = vec4(.5, .5, w * (1.2 - u), w); } // and from the side
    else if (k == 9) { float u = p.x * .5 + .5; float w = exp(-p.y * p.y * 26.) * smoothstep(0., .75, u) * smoothstep(1., .93, u); o = vec4(.5, .5, w, w); } // streak
    else if (k == 10) { float w = smoothstep(.6, .15, abs(p.x) + (fb(vec3(p * 5., 9.)) - .5) * .7 + max(0., p.y) * .32) * smoothstep(1., .1, p.y) * smoothstep(-1., -.7, p.y); w *= smoothstep(.25, .6, fb(vec3(p.x * 9., p.y * 3., 4.)) + .15 * (1. - p.y)); o = vec4(p.x * .4 + .5, .7, .8, w); } // a splash standing up
    else if (k == 11) { float w = smoothstep(.12, 0., abs(r - .78 + (fb(vec3(p * 4., 1.)) - .5) * .12)); o = vec4(p * .5 + .5, .6, w); }
    else if (k == 12) { float w = smoothstep(.62, .5, r + (vn(vec3(p * 3., s)) - .5) * .55); o = vec4(p * .5 + .5, .5 + .4 * vn(vec3(p * 6., s)), w); } // one lump
    else { float y = p.y * .5 + .5, x = p.x + (fb(vec3(y * 2.4, s, 1.)) - .5) * 1.5 * y, w = .62 * pow(max(0., 1. - y), .75) * smoothstep(-.05, .25, y) * (.7 + .65 * vn(vec3(y * 5., s, 2.))) + .015, m = abs(x) / w + (fb(vec3(p * vec2(5., 2.6), s)) - .5) * .7; o = vec4(p.x * .4 + .5, .5, clamp((1.05 - m * .8) * (1.2 - y), 0., 1.), smoothstep(1., .35, m) * smoothstep(.02, .16, y) * smoothstep(1., .8, y)); } // a tongue of flame
    o.a *= edge; gl_FragColor = o; }`;
const TILE = { puff: 0, clods: 4, glow: 6, star: 7, jet: 8, streak: 9, splash: 10, ring: 11, lump: 12, flame: 13 };
/** Marks: slope across (2), how fresh (0 the dark of the hole, 1 broken new stone), how solid. Four holes, then soot, a hole in wood, torn earth. */
const MARKS = /* glsl */ `precision highp float; varying vec2 vUv; ${GLSL_NOISE}
  float dent(vec2 p, float s){ float a = atan(p.y, p.x), r = length(p) * (1. + (vn(vec3(cos(a) * 2.2, sin(a) * 2.2, s)) - .5) * .95 + (vn(vec3(cos(a) * 6., sin(a) * 6., s)) - .5) * .35); return -.75 * (1. - smoothstep(.1, .26, r)) - .5 * (1. - smoothstep(.2, .62, r)) + (fb(vec3(p * 7., s)) - .5) * .3 * smoothstep(.75, .3, r); }
  void main(){ vec2 g = floor(vUv * vec2(4., 2.)), p = fract(vUv * vec2(4., 2.)) * 2. - 1.; int k = int(g.x + g.y * 4.); float s = float(k) * 5.7 + 1., r = length(p), a = atan(p.y, p.x), n = fb(vec3(p * 5., s)), e = .03; vec4 o = vec4(.5, .5, 0., 0.);
    if (k < 4 || k == 5) { float h = dent(p, s); vec2 q = vec2(h - dent(p + vec2(e, 0.), s), h - dent(p + vec2(0., e), s)) / e * .3; float rr = r * (1. + (vn(vec3(cos(a) * 2.2, sin(a) * 2.2, s)) - .5) * .95 + (vn(vec3(cos(a) * 6., sin(a) * 6., s)) - .5) * .35);
      float line = smoothstep(.05, .0, abs(sin(a * 2.5 + s + (n - .5) * 2.))) * smoothstep(.95, .3, r) * smoothstep(.3, .45, r) * step(.45, vn(vec3(floor(a * .8 + s), s, 1.))); o = vec4(clamp(q * .5 + .5, 0., 1.), smoothstep(.12, .3, rr) * (.75 + .5 * n) * (1. - line), max(smoothstep(.66, .56, rr), line * .7)); }
    else if (k == 4) { float w = smoothstep(1., .1, r + (n - .5) * .9) * (.75 + .5 * vn(vec3(a * 3., r * 2., 3.))); o = vec4(.5, .5, 0., clamp(w, 0., 1.)); }
    else { float w = smoothstep(.85, .45, r + (n - .5) * .9); o = vec4(clamp(vec2(.5) + p * .3 * w, 0., 1.), n * .6, w); }
    o.a *= smoothstep(1., .86, max(abs(p.x), abs(p.y))); gl_FragColor = o; }`;
function painted(renderer, code, w, h) {
  const t = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), page = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: code, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
  page.frustumCulled = false; const was = renderer.getRenderTarget(); renderer.setRenderTarget(t); renderer.render(new THREE.Scene().add(page), new THREE.Camera()); renderer.setRenderTarget(was); page.geometry.dispose(); page.material.dispose(); return t.texture;
}

const quad = (attrs, N) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const out = {}; for (const k of attrs) { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); out[k] = a.array; } g.instanceCount = 0; return { g, out, sent(n) { g.instanceCount = n; for (const k of attrs) { const a = g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } } }; };
const over = { transparent: true, depthWrite: false, fog: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, defines: { HAZE_OVER: '' } };
const haze = () => ({ ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uHaze: { value: HAZE } });

/** Puffs, sparks and flashes. heat: glows as fire does, cooling to `color`. stretch: drawn out along its flight, seconds' worth. */
function createPuffs(atlas, N = 1500) {
  const { g, out, sent } = quad(['aAt', 'aLook', 'aTint', 'aGo'], N), live = [], eye = V(), ahead = V();
  // Nothing is painted in the corners of a puff, so they are cut off: there can be a lot of these on top of each other. For the same reason whatever is the same all over one is worked out at its corners
  g.setAttribute('position', new THREE.Float32BufferAttribute([[-1, -0.46], [-0.46, -1], [0.46, -1], [1, -0.46], [1, 0.46], [0.46, 1], [-0.46, 1], [-1, 0.46]].flatMap(([x, y]) => [x, y, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 7, 4, 5, 6, 4, 6, 7]);
  const mat = new THREE.ShaderMaterial({
    ...over, uniforms: { ...haze(), uAtlas: { value: atlas }, uSun: AIR.uSun, uSunCol: DAY.sun, uSky: DAY.sky },
    vertexShader: /* glsl */ `uniform vec3 uSun; varying vec4 vSun;
      #ifdef USE_FOG
        uniform vec3 fogColor; uniform float fogDensity, uHaze[12]; varying vec4 vFog;
      #endif
      attribute vec4 aAt, aLook, aTint, aGo; varying vec2 vUv; varying vec4 vTint, vMore; varying vec2 vTurn; varying float vY; // aAt: place, size. aLook: turn, tile, heat, glow. aGo: streak, floor
      void main(){ float c = cos(aLook.x), s = sin(aLook.x); vec4 mvPosition = viewMatrix * vec4(aAt.xyz, 1.); vec2 p = position.xy; vTurn = vec2(c, s);
        if (dot(aGo.xyz, aGo.xyz) > 1e-6) { vec3 v = (viewMatrix * vec4(aGo.xyz, 0.)).xyz; vec3 d = normalize(mvPosition.xyz); vec3 side = normalize(cross(v, d)); mvPosition.xyz += v * (p.x * .5 - .5) + side * p.y * max(aAt.w, -mvPosition.z * .0009); vTurn = vec2(1., 0.); }
        else mvPosition.xy += vec2(c * p.x - s * p.y, s * p.x + c * p.y) * aAt.w;
        vUv = (vec2(mod(aLook.y, 4.), floor(aLook.y / 4.)) + p * .496 + .5) / 4.; vTint = aTint; float close = smoothstep(.12, .12 + aAt.w * .6, -mvPosition.z); vTint.a *= mix(close, 1., step(.5, aLook.w)); vMore = vec4(aLook.z, aLook.w, aGo.w, aAt.w);
        vec3 off = transpose(mat3(viewMatrix)) * mvPosition.xyz; vSun.xyz = (viewMatrix * vec4(uSun, 0.)).xyz; vSun.w = pow(max(-vSun.z, 0.), 3.);
        #ifdef USE_FOG
          float hzD = length(off), hzY = off.y * uHaze[7], hzT = hzD * uHaze[6] * exp(-(cameraPosition.y - uHaze[8]) * uHaze[7]) * (abs(hzY) > 1e-3 ? (1. - exp(-hzY)) / hzY : 1.), hzS = max(dot(off / hzD, vec3(uHaze[0], uHaze[1], uHaze[2])), 0.); hzS *= hzS; // as in kit/light.js
          vFog = vec4(fogColor + vec3(uHaze[3], uHaze[4], uHaze[5]) * (hzS * hzS * hzS * .8 + hzS * .2), uHaze[9] * (1. - exp(-hzT - hzD * hzD * fogDensity * fogDensity)));
        #endif
        gl_Position = projectionMatrix * mvPosition; vY = off.y + cameraPosition.y; }`,
    fragmentShader: /* glsl */ `#ifdef USE_FOG
        varying vec4 vFog;
      #endif
      uniform sampler2D uAtlas; uniform vec3 uSunCol, uSky; varying vec4 vSun; varying vec2 vUv, vTurn; varying vec4 vTint, vMore; varying float vY;
      void main(){ vec4 t = texture2D(uAtlas, vUv); float a = t.a * vTint.a; if (vMore.w > .12) a *= smoothstep(0., vMore.w * .45, vY - vMore.z + .02); if (a < .003) discard;
        vec2 q = t.xy * 2. - 1.; vec3 n = vec3(vTurn.x * q.x - vTurn.y * q.y, vTurn.y * q.x + vTurn.x * q.y, 0.); n.z = sqrt(max(.05, 1. - dot(n.xy, n.xy)));
        float lit = clamp(dot(n, vSun.xyz) * .62 + .38, 0., 1.), back = vSun.w * (1. - t.a * .7); vec3 c = vTint.rgb * (.7 + .45 * t.z) * (uSunCol * (lit + back * .8) + uSky * (.75 + .25 * n.y));
        vec3 fire = vec3(0.); if (vMore.x > .001) { float h = vMore.x * (.35 + .95 * t.z); fire = vec3(smoothstep(.02, .5, h) * h * 2.6, pow(h, 2.3) * 1.35, pow(h, 4.6) * .8) * 4.2; c *= 1. - clamp(h * 1.4, 0., .9); }
        gl_FragColor = vMore.y > .5 ? vec4(vTint.rgb * t.z * vTint.a * 1., 0.) : vec4((c + fire) * a, a * (1. - clamp(vMore.x * .35, 0., .5)));
        #ifdef USE_FOG
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vFog.rgb * gl_FragColor.a, vFog.a);
        #endif
      }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 6;
  return {
    mesh,
    add(o) { if (live.length >= N) live.shift(); live.push({ p: V(), v: V(), t: 0, life: 1, from: 0.1, to: 0.1, color: [1, 1, 1], alpha: 1, tile: 0, turn: Math.random() * 6.283, spin: 0, heat: 0, cool: 1, glow: 0, fall: 0, drag: 0, wind: 0, stretch: 0, floor: -1e3, rise: 0.08, ...o }); },
    clear() { live.length = 0; sent(0); },
    update(dt, camera) {
      let n = 0; const waiting = []; for (const s of live) { s.t += dt; if (s.t < 0) { waiting.push(s); continue; } if (s.t >= s.life) continue; s.v.y -= s.fall * dt; const k = Math.exp(-s.drag * dt); s.v.multiplyScalar(k); if (s.wind) { s.v.x += AIR.uWind.value.x * s.wind * dt; s.v.z += AIR.uWind.value.y * s.wind * dt; } s.p.addScaledVector(s.v, dt); if (s.p.y < s.floor) { s.p.y = s.floor; if (s.fall > 5) { s.v.multiplyScalar(0.25); s.v.y = Math.abs(s.v.y) * 0.4; } } live[n++] = s; }
      live.length = n; if (!n) { live.push(...waiting); return sent(0); }
      camera.getWorldDirection(ahead); eye.copy(camera.position); for (const s of live) s.d = (s.p.x - eye.x) * ahead.x + (s.p.y - eye.y) * ahead.y + (s.p.z - eye.z) * ahead.z; live.sort((a, b) => b.d - a.d);
      const { aAt, aLook, aTint, aGo } = out; let m = 0;
      for (const s of live) {
        const u = s.t / s.life, i = m * 4, grow = 1 - (1 - u) ** 2.4; m++; s.turn += s.spin * dt * (1 - u * 0.7);
        aAt[i] = s.p.x; aAt[i + 1] = s.p.y; aAt[i + 2] = s.p.z; aAt[i + 3] = lerp(s.from, s.to, grow);
        aLook[i] = s.turn; aLook[i + 1] = s.tile; aLook[i + 2] = s.heat * Math.max(0, 1 - s.t / s.cool) ** 1.3; aLook[i + 3] = s.glow;
        const f = s.alpha * smooth(0, s.rise, u) * (s.glow ? 1 - u * u : (1 - u) ** 1.35); aTint[i] = s.color[0]; aTint[i + 1] = s.color[1]; aTint[i + 2] = s.color[2]; aTint[i + 3] = f;
        aGo[i] = s.v.x * s.stretch; aGo[i + 1] = s.v.y * s.stretch; aGo[i + 2] = s.v.z * s.stretch; aGo[i + 3] = s.floor;
      }
      sent(m); live.push(...waiting);
    },
  };
}

/** Straight lines through the air: tracers, and the vapor hanging where they went. */
function createLines(N = 160) {
  const { g, out, sent } = quad(['aFrom', 'aTo', 'aTint', 'aMore'], N), live = [];
  const mat = new THREE.ShaderMaterial({
    ...over, side: THREE.DoubleSide, uniforms: { ...haze(), uColor: SURF.uColor, uPx: { value: 0.001 } },
    vertexShader: /* glsl */ `#include <fog_pars_vertex>
      attribute vec4 aFrom, aTo, aTint, aMore; uniform float uPx; varying vec2 vAt; varying vec4 vTint, vMore; varying float vLong;
      void main(){ float u = position.x * .5 + .5; vec3 p = mix(aFrom.xyz, aTo.xyz, u), d = aTo.xyz - aFrom.xyz; vLong = length(d); d /= max(vLong, 1e-4); vec3 e = p - cameraPosition; float far = length(e), w = mix(aFrom.w, aTo.w, u), least = far * uPx, wide = max(w, least); vec3 side = cross(d, e / far); side /= max(length(side), .02);
        p += side * position.y * wide; vAt = vec2(position.y, u); vTint = aTint; vTint.a *= w / wide * smoothstep(.0, .5, far); vMore = aMore; vec4 mvPosition = viewMatrix * vec4(p, 1.);
        #include <fog_vertex>
        gl_Position = projectionMatrix * mvPosition; }`,
    fragmentShader: /* glsl */ `precision highp sampler2DArray; uniform sampler2DArray uColor;
      #include <fog_pars_fragment>
      varying vec2 vAt; varying vec4 vTint, vMore; varying float vLong; // vMore: vapor or not, age 0 to 1, seed, distance along
      void main(){ float x = vAt.x, u = vAt.y;
        if (vMore.x < .5) { float core = exp(-x * x * 22.), glow = exp(-x * x * 3.2) * (1. - x * x), k = smoothstep(0., .85, u) * smoothstep(1., .985, u); gl_FragColor = vec4((vTint.rgb * glow * .3 + mix(vTint.rgb, vec3(dot(vTint.rgb, vec3(.5))), .55) * core * 1.6) * k * vTint.a, 0.); }
        else { float m = vMore.w + u * vLong; vec2 q = vec2(m * .16 + vMore.z, vMore.z * 3. + vMore.y * .12); vec4 n = texture(uColor, vec3(q, 7.)); float off = (n.r - .5) * 2.2 * vMore.y, y = x - off; float a = max(0., 1. - y * y * 1.5); a *= a * smoothstep(.12 + vMore.y * .42, .5 + vMore.y * .3, n.g + .16) * (.6 + .8 * n.b); a *= vTint.a * smoothstep(0., .6, m); gl_FragColor = vec4(vTint.rgb * a, a); }
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 5.5;
  return {
    mesh, px: mat.uniforms.uPx,
    /** from, dir (unit), far: the whole path. hot: color of the tracer. */
    add(o) { if (live.length >= N / 2) live.shift(); live.push({ t: 0, gone: 0, speed: 210, long: 7, wide: 0.02, smoke: 0.2, seed: Math.random(), ...o }); },
    clear() { live.length = 0; sent(0); },
    update(dt) {
      const { aFrom, aTo, aTint, aMore } = out; let n = 0, keep = 0;
      const put = (s, a, b, wa, wb, c, k, more) => { const i = n++ * 4; aFrom[i] = s.from.x + s.dir.x * a; aFrom[i + 1] = s.from.y + s.dir.y * a; aFrom[i + 2] = s.from.z + s.dir.z * a; aFrom[i + 3] = wa; aTo[i] = s.from.x + s.dir.x * b; aTo[i + 1] = s.from.y + s.dir.y * b; aTo[i + 2] = s.from.z + s.dir.z * b; aTo[i + 3] = wb; aTint.set(c, i); aTint[i + 3] = k; aMore.set(more, i); };
      for (const s of live) {
        s.t += dt * s.speed; if (s.hit && s.t >= s.far) { s.hit(); s.hit = null; } const head = Math.min(s.t, s.far), tail = Math.max(0, s.t - s.long), late = Math.max(0, (s.t - s.far) / s.speed), life = 0.75; if (tail >= s.far && late > life) continue; live[keep++] = s;
        if (tail < s.far && head > tail) put(s, tail, head, s.wide * 0.4, s.wide, s.hot, 1, [0, 0, 0, 0]);
        if (s.smoke) { const age = clamp(late / life); s.from.x += AIR.uWind.value.x * dt * 0.25 * age; s.from.z += AIR.uWind.value.y * dt * 0.25 * age; const w = 0.018 + 0.075 * Math.sqrt(age); put(s, 0, head, w, w * 0.8, [0.62, 0.62, 0.61], s.smoke * (1 - age) ** 1.4, [1, age, s.seed, 0]); }
      }
      live.length = keep; sent(n);
    },
  };
}

/** Holes, soot and torn earth, lying on whatever was hit. */
function createMarks(atlas, N = 220) {
  const geo = new THREE.PlaneGeometry(1, 1), tile = new THREE.InstancedBufferAttribute(new Float32Array(N), 1); geo.setAttribute('aTile', tile);
  const mat = patch(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.95 }), {
    key: 'marks', bent: true, uniforms: { uMarks: { value: atlas } }, vertexPars: 'attribute float aTile; varying vec2 vMk; varying vec3 vAx, vAy, vAz;',
    vertex: 'vMk = (vec2(mod(aTile, 4.), floor(aTile / 4.)) + (uv - .5) * .98 + .5) / vec2(4., 2.); mat3 mk = mat3(instanceMatrix); vAx = normalize(mk[0]); vAy = normalize(mk[1]); vAz = normalize(mk[2]);',
    fragmentPars: 'uniform sampler2D uMarks; varying vec2 vMk; varying vec3 vAx, vAy, vAz;',
    surface: 'vec4 m = texture2D(uMarks, vMk); vec2 q = m.xy * 2. - 1.; base = mix(vec3(.012, .011, .01), base, m.z); diffuseColor.a = m.a; if (m.a < .01) discard; bent = normalize(vAx * q.x + vAy * q.y + vAz * sqrt(max(.1, 1. - dot(q, q)))); rough = .95; cavity = .35 + .65 * m.z;',
  });
  // Depth as if it were a little nearer the eye, so uneven stone doesn't swallow it, though it stays put on screen
  const inner = mat.onBeforeCompile; mat.onBeforeCompile = (s) => { inner(s); s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvec4 nearer = projectionMatrix * vec4(mvPosition.xyz * (1. - .05 / max(length(mvPosition.xyz), .2)), 1.); gl_Position.z = nearer.z / nearer.w * gl_Position.w;'); };
  const mesh = new THREE.InstancedMesh(geo, mat, N), O = new THREE.Matrix4().makeScale(0, 0, 0), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), r = new THREE.Quaternion(), Z = V(0, 0, 1), tint = new THREE.Color(), held = new Array(N).fill(null), where = new Array(N).fill(null); let next = 0;
  for (let i = 0; i < N; i++) { mesh.setMatrixAt(i, O); mesh.setColorAt(i, tint); } mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = 3.5; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const wipe = (i) => { held[i] = null; mesh.setMatrixAt(i, O); mesh.instanceMatrix.needsUpdate = true; };
  return {
    mesh,
    /** on: what it is stuck to; it goes when that does. */
    add(p, normal, size, kind, color, on = null) { const i = next; next = (next + 1) % N; held[i] = on; (where[i] ??= V()).copy(p); q.setFromUnitVectors(Z, normal).multiply(r.setFromAxisAngle(Z, Math.random() * 6.283)); mesh.setMatrixAt(i, m4.compose(V().copy(p).addScaledVector(normal, 0.006), q, V(size, size, size))); mesh.setColorAt(i, tint.setRGB(...color)); tile.setX(i, kind); tile.needsUpdate = mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true; },
    drop(on) { held.forEach((h, i) => { if (h && h === on) wipe(i); }); },
    /** Those on the ground within r of a place, when the ground itself goes. */
    lift(p, r) { where.forEach((w, i) => { if (w && !held[i] && Math.hypot(w.x - p.x, w.z - p.z) < r && Math.abs(w.y - p.y) < 0.8) { wipe(i); where[i] = null; } }); },
    clear() { held.forEach((_, i) => wipe(i)); where.fill(null); next = 0; },
  };
}

let art = null;
export function createEffects(renderer) {
  art ??= { atlas: painted(renderer, ART, 1024, 1024), marks: painted(renderer, MARKS, 1024, 512) };
  const object = new THREE.Group(), puffs = createPuffs(art.atlas), plumes = puffs, lines = createLines(), marks = createMarks(art.marks); object.add(marks.mesh, lines.mesh, puffs.mesh);
  const rnd = (a = 1) => (Math.random() * 2 - 1) * a, R = (a, b) => lerp(a, b, Math.random()), ball = (n) => V(rnd(), rnd(), rnd()).multiplyScalar(n), smoke = () => TILE.puff + Math.floor(Math.random() * 4);
  const NONE = V();
  /** Directions within a cone about n. wide: 0 straight, 1 a half sphere. */
  const spray = (n, wide) => ball(wide).add(n).normalize();
  const STONE = [0.4, 0.375, 0.33], EARTH = [0.17, 0.125, 0.085], fx = {
    object, lines, marks,
    /** Leaving the barrel. f: how big a flash. haze: how thick the smoke is, 1 unless he is looking right along it. some: share of the smoke, for guns that fire fast. aside: which way it is blown, m/s, so that it clears the line he is looking along. */
    muzzle(p, d, f, haze = 1, some = 1, aside = NONE) {
      const at = p.clone().addScaledVector(d, 0.03);
      puffs.add({ p: at.clone(), v: d.clone().multiplyScalar(0.01), life: 0.05, from: 0.13 * f, to: 0.19 * f, tile: TILE.star, glow: 1, color: [3.4, 1.7, 0.55], rise: 0.01 });
      puffs.add({ p: at.clone().addScaledVector(d, 0.36 * f), v: d.clone().multiplyScalar(18), stretch: 0.021 * f, life: 0.045, from: 0.075 * f, to: 0.1 * f, tile: TILE.jet, glow: 1, color: [3.6, 1.7, 0.5], rise: 0.01 });
      puffs.add({ p: at.clone(), life: 0.07, from: 0.34 * f, to: 0.42 * f, tile: TILE.glow, glow: 1, color: [0.5, 0.22, 0.07], rise: 0.01 });
      for (let i = 0; i < 6 * f; i++) puffs.add({ p: at.clone(), v: spray(d, 0.24).multiplyScalar(R(6, 17)), stretch: 0.014, life: R(0.05, 0.16), from: 0.006, to: 0.003, tile: TILE.streak, glow: 1, color: [14, 6, 1.6], drag: 5, fall: 4, rise: 0.01 });
      // Smoke: a jet that rolls out ahead of the barrel, and a cloud that hangs about it and drifts off
      const n = (5 + 5 * f) * some; for (let i = 0; i < n; i++) puffs.add({ p: at.clone().addScaledVector(d, i * 0.05 / some), v: d.clone().multiplyScalar(R(0.9, 4.4) * f).add(ball(0.26)).addScaledVector(aside, R(0.6, 1.4)), life: R(0.7, 1.6), from: 0.045, to: R(0.28, 0.6) * f, tile: smoke(), color: [0.43, 0.425, 0.41], alpha: 0.13 * haze, drag: 3.8, fall: -0.22, wind: 0.5, spin: rnd(1.2) });
      for (let i = 0; i < 3 * some; i++) puffs.add({ p: at.clone(), v: spray(d, 0.9).multiplyScalar(R(0.4, 1.5)).addScaledVector(aside, R(0.8, 1.6)), life: R(1.1, 2.1), from: 0.05, to: R(0.3, 0.55) * f, tile: smoke(), color: [0.45, 0.445, 0.43], alpha: 0.1 * haze, drag: 3.2, fall: -0.3, wind: 0.65, spin: rnd(0.8) });
    },
    /** A thread of smoke curling up out of a hot barrel. k: how much is left of it, 1 to 0. */
    wisp(p, v, k) { puffs.add({ p: p.clone(), v: v.clone().add(V(rnd(0.035), R(0.16, 0.3), rnd(0.035))), life: R(0.7, 1.2), from: 0.008, to: R(0.05, 0.1), tile: smoke(), color: [0.5, 0.495, 0.48], alpha: 0.17 * k, drag: 0.8, fall: -0.16, wind: 0.55, spin: rnd(1.6), rise: 0.12 }); },
    /** hot: tracer color. hit(): called as it lands. */
    shot(from, dir, far, { thin = 1, hot = [8, 4.2, 1.6], smoke = 0.07, speed = 210, hit = null }) { lines.add({ from: from.clone(), dir, far, speed, wide: 0.021 * thin, long: 5 * thin, hot, smoke, hit }); },
    sparks(p, n, count, speed = 7) { for (let i = 0; i < count; i++) puffs.add({ p: p.clone(), v: spray(n, 0.8).multiplyScalar(R(0.25, 1) * speed), stretch: 0.022, life: R(0.1, 0.42), from: 0.006, to: 0.003, tile: TILE.streak, glow: 1, color: [15, 7, 1.9], drag: 1.6, fall: 9.8, rise: 0.01 }); },
    dust(p, size = 1, color = STONE, n = null) { const floor = p.y - 0.6; for (let i = 0; i < 3 + 4 * size; i++) puffs.add({ p: p.clone().add(ball(0.12 * size)), v: (n ? spray(n, 0.6).multiplyScalar(R(0.4, 2.2)) : ball(1)).multiplyScalar(size), life: R(0.7, 1.7) * (0.7 + size * 0.5), from: 0.1 * size, to: R(0.5, 1) * size, tile: smoke(), color, alpha: 0.42, drag: 3, fall: 0.12, wind: 0.6, spin: rnd(0.8), floor }); },
    /** Dust off a boot. */
    scuff(p, k) { for (let i = 0; i < 2 + 2 * k; i++) puffs.add({ p: p.clone().add(V(rnd(0.08), 0.02, rnd(0.08))), v: V(rnd(0.5), R(0.1, 0.4), rnd(0.5)), life: R(0.5, 1), from: 0.05, to: R(0.18, 0.34) * k, tile: smoke(), color: [0.27, 0.21, 0.15], alpha: 0.2, drag: 2.5, wind: 0.4, spin: rnd(1), floor: p.y - 0.02 }); },
    /** A round striking: what it is made of decides what comes off. flesh: through to the man inside. far: how far off the shooter is, so that a hit can still be seen from there. */
    strike(kind, p, n, d, { solid = null, thin = 1, flesh = false, head = false, far = 0 } = {}) {
      const out = n.clone().multiplyScalar(1.1).sub(d).normalize(), k = Math.sqrt(thin);
      const cloud = (color, count, speed, to, alpha = 0.5) => { for (let i = 0; i < count; i++) puffs.add({ p: p.clone().addScaledVector(n, 0.02), v: spray(out, 0.45).multiplyScalar(R(0.25, 1) * speed), life: R(0.45, 1.15), from: 0.035 * k, to: R(0.55, 1) * to * k, tile: smoke(), color, alpha, drag: 4.4, fall: 0.35, wind: 0.5, spin: rnd(1.5) }); };
      const bits = (color, count, speed, size, tile = TILE.lump) => { for (let i = 0; i < count; i++) puffs.add({ p: p.clone(), v: spray(out, 0.75).multiplyScalar(R(0.3, 1) * speed), life: R(0.4, 0.9), from: R(0.5, 1) * size, to: R(0.4, 0.8) * size, tile, color, alpha: 1, fall: 9.8, spin: rnd(14), rise: 0.01 }); };
      if (kind === 'stone' || kind === 'rock') { const c = kind === 'stone' ? STONE : [0.33, 0.32, 0.3]; cloud(c, 7 * k, 3.4, 0.5); bits([c[0] * 0.8, c[1] * 0.8, c[2] * 0.8], 6 * k, 5, 0.018); fx.sparks(p, out, 4 * k, 6); puffs.add({ p: p.clone().addScaledVector(n, 0.03), life: 0.05, from: 0.1 * k, to: 0.14 * k, tile: TILE.glow, glow: 1, color: [6, 3, 1], rise: 0.01 }); marks.add(p, n, R(0.1, 0.15) * k, Math.floor(Math.random() * 4), c.map((v) => v * 1.25), solid); }
      else if (kind === 'wood') { cloud([0.36, 0.27, 0.17], 4 * k, 2.4, 0.3, 0.4); bits([0.42, 0.29, 0.16], 9 * k, 4.5, 0.016); if (!solid?.moves) marks.add(p, n, R(0.09, 0.13) * k, 5, [0.4, 0.27, 0.15], solid); }
      else if (kind === 'water') { fx.spout(p, k); }
      else if (kind === 'metal') { cloud([0.3, 0.27, 0.24], 2 * k, 1.8, 0.2, 0.3); fx.sparks(p, out, 11 * k, 8.5); puffs.add({ p: p.clone().addScaledVector(n, 0.03), life: 0.06, from: 0.09 * k, to: 0.13 * k, tile: TILE.star, glow: 1, color: [8, 4.4, 1.6], rise: 0.01 }); if (!solid?.moves) marks.add(p, n, R(0.05, 0.065) * k, Math.floor(Math.random() * 4), [0.34, 0.32, 0.3], solid); }
      else if (kind === 'body' && flesh) {
        // A pink haze that hangs for a moment: most of it carried on the way the round was going, some back off him
        const pink = [0.4, 0.1, 0.11], seen = Math.min(2, Math.max(1, 0.7 + far / 18)), big = (head ? 1.2 : 1) * seen; for (let i = 0; i < 8 * k; i++) { const back = i % 3 === 0; puffs.add({ p: p.clone().addScaledVector(d, back ? -0.05 : 0.12), v: spray(back ? out : d, 0.5).multiplyScalar(R(0.5, back ? 1.8 : 3.4) * big), life: R(0.4, 0.95), from: 0.06 * k, to: R(0.24, 0.46) * k * big, tile: smoke(), color: pink.map((c) => c * R(0.75, 1.2)), alpha: (k < 0.8 ? 0.17 : 0.34) * Math.min(1.5, seen), drag: 4.6, fall: 0.9, wind: 0.5, spin: rnd(1.5), rise: 0.03 }); }
        for (let i = 0; i < 12 * k * (head ? 1.3 : 1); i++) puffs.add({ p: p.clone(), v: spray(i & 1 ? d : out, 0.6).multiplyScalar(R(1.2, 5)), stretch: 0.02, life: R(0.2, 0.5), from: 0.007 * seen, to: 0.004 * seen, tile: TILE.streak, color: [0.6, 0.08, 0.1], alpha: 0.8, drag: 1.5, fall: 9.8, rise: 0.01 });
        cloud([0.3, 0.29, 0.28], 2 * k, 1.4, 0.2, 0.3); if (!head) fx.sparks(p, out, 2 * k, 5);
      }
      else if (kind === 'body') { cloud([0.3, 0.29, 0.28], 3 * k, 1.6, 0.24, 0.36); fx.sparks(p, out, 9 * k, 7.5); puffs.add({ p: p.clone().addScaledVector(n, 0.03), life: 0.06, from: 0.12 * k, to: 0.17 * k, tile: TILE.star, glow: 1, color: [8, 4, 1.4], rise: 0.01 }); }
      else { const up = V(-d.x * 0.25, 1, -d.z * 0.25).normalize(); puffs.add({ p: p.clone().addScaledVector(up, 0.06), v: up.clone().multiplyScalar(2.2), life: 0.42, from: 0.07 * k, to: 0.34 * k, tile: TILE.clods + (Math.random() < 0.5 ? 0 : 1), color: EARTH.map((v) => v * 0.6), alpha: 1, fall: 7, rise: 0.02 }); for (let i = 0; i < 8 * k; i++) puffs.add({ p: p.clone(), v: spray(up, 0.36).multiplyScalar(R(0.8, 4.4)), life: R(0.5, 1.2), from: 0.04 * k, to: R(0.2, 0.5) * k, tile: smoke(), color: EARTH, alpha: 0.55, drag: 4, fall: 1.2, wind: 0.6, spin: rnd(1.5), floor: p.y - 0.02 }); bits([0.09, 0.066, 0.045], 8 * k, 4.6, 0.02); marks.add(p, n, R(0.16, 0.26) * k, 6, [0.13, 0.095, 0.062], null); }
    },
    /** A round going into water: a thin column thrown straight up, and drops falling back round it. size 1 stands about a meter high. */
    spout(p, size = 1) {
      const up = Math.sqrt(size), W = [0.86, 0.91, 0.94];
      for (let i = 0; i < 4; i++) puffs.add({ t: -0.02 * i, p: p.clone().add(V(rnd(0.03), 0.04, rnd(0.03))), v: V(rnd(0.2), (4.5 - 0.85 * i) * up, rnd(0.2)), life: 0.8 - 0.07 * i, from: 0.1 * size, to: (0.26 + 0.05 * i) * size, turn: rnd(0.12), tile: TILE.splash, color: W, alpha: 0.95, fall: 9.8, rise: 0.02, floor: p.y - 0.05 });
      for (let i = 0; i < 5; i++) puffs.add({ p: p.clone(), v: V(rnd(0.7), R(1.6, 3.8), rnd(0.7)).multiplyScalar(up), life: R(0.45, 0.75), from: 0.05 * size, to: R(0.2, 0.34) * size, tile: TILE.clods + (i & 1), color: W, alpha: 0.85, fall: 9.8, spin: rnd(1), rise: 0.02 });
      for (let i = 0; i < 20 * size; i++) puffs.add({ p: p.clone(), v: spray(V(0, 1.5, 0), 0.55).multiplyScalar(R(1.6, 5.4) * up), stretch: 0.026, life: R(0.45, 1), from: R(0.007, 0.013), to: 0.005, tile: TILE.streak, color: [1.6, 1.7, 1.75], alpha: 0.85, fall: 9.8, floor: p.y - 0.01, rise: 0.01 });
      for (let i = 0; i < 4 * size; i++) puffs.add({ p: p.clone().add(V(0, 0.1, 0)), v: V(rnd(0.6), R(0.6, 1.9), rnd(0.6)), life: R(0.6, 1.2), from: 0.1 * size, to: R(0.4, 0.62) * size, tile: smoke(), color: [0.8, 0.84, 0.87], alpha: 0.26, drag: 2.4, fall: 0.5, wind: 0.6 });
    },
    /** An explosion under water: it all goes up at once, hangs, and comes down as rain. */
    geyser(p, size = 1) {
      const up = Math.sqrt(size), white = () => { const g = R(0.78, 1); return [0.86 * g, 0.91 * g, 0.94 * g]; }, floor = p.y - 0.05;
      for (let i = 0; i < 30; i++) { const a = R(0, 6.283), r = Math.random() ** 1.5 * 0.55, v = V(Math.cos(a) * r * 3.2, R(5.5, 12.6) * (1 - 0.75 * r), Math.sin(a) * r * 3.2).multiplyScalar(up); puffs.add({ t: -R(0, 0.1), p: p.clone().add(V(Math.cos(a) * r * size, 0.05, Math.sin(a) * r * size)), v, life: R(1.1, 2.1), from: R(0.22, 0.4) * size, to: R(0.7, 1.35) * size, turn: rnd(0.25), tile: i % 3 ? TILE.splash : TILE.clods + (i & 1), color: white(), alpha: 0.9, fall: 9.8, drag: 0.22, spin: rnd(0.35), floor, rise: 0.02 }); }
      for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283 + rnd(0.2), s = R(2.6, 6); puffs.add({ p: p.clone().add(V(Math.cos(a) * 0.4 * size, 0.05, Math.sin(a) * 0.4 * size)), v: V(Math.cos(a) * s, R(2.4, 5), Math.sin(a) * s).multiplyScalar(up), life: R(0.7, 1.2), from: 0.2 * size, to: R(0.6, 1.05) * size, tile: i & 1 ? TILE.clods + (i & 2 ? 1 : 0) : smoke(), color: white(), alpha: i & 1 ? 0.9 : 0.5, fall: 9.8, drag: 0.5, spin: rnd(1), floor, rise: 0.02 }); }
      for (let i = 0; i < 90; i++) puffs.add({ p: p.clone(), v: spray(V(0, 1.5, 0), 0.75).multiplyScalar(R(4, 13) * up), stretch: 0.034, life: R(0.9, 2.3), from: R(0.01, 0.028), to: 0.01, tile: TILE.streak, color: [1.5, 1.6, 1.65], alpha: 0.8, fall: 9.8, drag: 0.15, floor, rise: 0.01 });
      for (let i = 0; i < 16; i++) puffs.add({ t: -R(0.1, 0.6), p: p.clone().add(V(rnd(0.7), R(0.4, 3.2), rnd(0.7)).multiplyScalar(size)), v: V(rnd(0.9), R(0.3, 1.6), rnd(0.9)), life: R(1.6, 3.4), from: 0.5 * size, to: R(1.5, 2.7) * size, tile: smoke(), color: [0.8, 0.84, 0.87], alpha: 0.24, drag: 1.3, fall: 0.35, wind: 0.8, spin: rnd(0.4), floor });
    },
    splash(p, size = 1) {
      puffs.add({ p: p.clone().add(V(0, 0.2 * size, 0)), v: V(0, 1.4 * size, 0), life: 0.45, from: 0.13 * size, to: 0.44 * size, turn: 0, tile: TILE.splash, color: [0.8, 0.85, 0.88], alpha: 0.75, fall: 5, rise: 0.02 });
      for (let i = 0; i < 14 * size; i++) puffs.add({ p: p.clone(), v: V(rnd(1.3), R(1.2, 4.2), rnd(1.3)).multiplyScalar(Math.sqrt(size)), stretch: 0.022, life: R(0.3, 0.75), from: 0.007, to: 0.005, tile: TILE.streak, color: [1.5, 1.6, 1.65], alpha: 0.8, fall: 9.8, rise: 0.01 });
      for (let i = 0; i < 3 * size; i++) puffs.add({ p: p.clone(), v: V(rnd(0.5), R(0.4, 1.2), rnd(0.5)), life: R(0.4, 0.8), from: 0.1 * size, to: 0.42 * size, tile: smoke(), color: [0.72, 0.76, 0.8], alpha: 0.24, drag: 2, wind: 0.5 });
    },
    /** One step of a rocket or grenade's wake. */
    wake(p, v, kind = null) {
      if (kind === 'thin') return void puffs.add({ p: p.clone(), v: v.clone().multiplyScalar(0.02), life: R(0.5, 0.9), from: 0.03, to: R(0.1, 0.18), tile: smoke(), color: [0.55, 0.55, 0.54], alpha: 0.12, drag: 2, wind: 0.5, spin: rnd(1), rise: 0.05 });
      if (kind === 'rocket') return void puffs.add({ p: p.clone().add(ball(0.03)), v: v.clone().multiplyScalar(0.05).add(ball(0.3)), life: R(1.1, 2.3), from: 0.07, to: R(0.42, 0.72), tile: smoke(), color: [0.6, 0.59, 0.57], alpha: 0.4, drag: 2.2, fall: -0.1, wind: 0.6, spin: rnd(1.1), rise: 0.03 });
      puffs.add({ p: p.clone().add(ball(0.015)), v: v.clone().multiplyScalar(0.04).add(ball(0.14)), life: R(0.9, 1.7), from: 0.035, to: R(0.2, 0.36), tile: smoke(), color: [0.62, 0.61, 0.59], alpha: 0.42, drag: 2, fall: -0.12, wind: 0.5, spin: rnd(1.2), rise: 0.03 });
    },
    /** The fire at the back of a rocket on its way. */
    burning(p, d) {
      puffs.add({ p: p.clone(), life: 0.03, from: 0.2, to: 0.24, tile: TILE.glow, glow: 1, color: [7, 3.4, 1.1], rise: 0.01 }); puffs.add({ p: p.clone().addScaledVector(d, -0.18), v: d.clone().multiplyScalar(-14), stretch: 0.03, life: 0.04, from: 0.05, to: 0.02, tile: TILE.jet, glow: 1, color: [5, 2.4, 0.7], rise: 0.01 });
    },
    /** What comes out of the back of a rocket launcher, at p along d, and what it blows up off the ground (floor: how high that is). */
    backblast(p, d, floor) {
      puffs.add({ p: p.clone().addScaledVector(d, 0.3), v: d.clone().multiplyScalar(10), stretch: 0.05, life: 0.06, from: 0.16, to: 0.24, tile: TILE.jet, glow: 1, color: [3.4, 1.7, 0.55], rise: 0.01 }); puffs.add({ p: p.clone(), life: 0.08, from: 0.5, to: 0.7, tile: TILE.glow, glow: 1, color: [0.8, 0.36, 0.12], rise: 0.01 });
      for (let i = 0; i < 26; i++) puffs.add({ p: p.clone().addScaledVector(d, R(0, 0.5)), v: spray(d, 0.24).multiplyScalar(R(2, 11)), life: R(0.9, 2.2), from: 0.08, to: R(0.5, 1.1), tile: smoke(), color: [0.5, 0.49, 0.47], alpha: 0.24, drag: 3.6, fall: -0.12, wind: 0.6, spin: rnd(1.2), floor });
      for (let i = 0; i < 9; i++) { const u = R(0.6, 2.8), a = V(p.x + d.x * u + rnd(0.6), floor + 0.05, p.z + d.z * u + rnd(0.6)); puffs.add({ p: a, v: V(d.x * R(0.5, 2) + rnd(0.7), R(0.2, 0.9), d.z * R(0.5, 2) + rnd(0.7)), life: R(0.8, 1.8), from: 0.12, to: R(0.45, 0.85), tile: smoke(), color: [0.27, 0.21, 0.15], alpha: 0.26, drag: 2.4, wind: 0.5, spin: rnd(1), floor }); }
    },
    /** Leaves and needles shaken out of a tree: they flutter down. */
    leaves(p, n, kind) { for (let i = 0; i < n; i++) { const g = R(0.6, 1.3), c = kind === 'birch' ? [0.13, 0.15, 0.04] : [0.085, 0.1, 0.04]; puffs.add({ p: p.clone().add(V(rnd(0.7), R(0.1, 0.8), rnd(0.7))), v: V(rnd(1.6), R(0.4, 2.4), rnd(1.6)), life: R(1.2, 2.8), from: R(0.012, 0.026), to: 0.014, tile: TILE.lump, color: c.map((v) => v * g), alpha: 1, drag: 2.6, fall: 2.2, wind: 0.6, spin: rnd(6), floor: p.y - 0.02, rise: 0.01 }); } },
    /** One lick of flame, leaving p at v, and now and then the black smoke off it. size: 1 is about a hand's breadth. */
    flame(p, v, size = 1) {
      puffs.add({ p: p.clone().add(ball(0.03 * size)).add(V(0, 0.09 * size, 0)), v: v.clone().add(ball(0.12)), life: R(0.32, 0.62), from: R(0.1, 0.15) * size, to: R(0.2, 0.34) * size, turn: rnd(0.28), tile: TILE.flame + Math.floor(Math.random() * 3), color: [0.05, 0.03, 0.02], alpha: 0.85, heat: R(0.5, 0.64), cool: 1.5, drag: 2.2, fall: -1.6, spin: rnd(0.5), wind: 0.5, rise: 0.16 });
      if (Math.random() < 0.3) puffs.add({ t: -R(0.15, 0.35), p: p.clone().addScaledVector(v, 0.2).add(V(0, 0.22 * size, 0)), v: V(rnd(0.2), R(0.9, 1.7), rnd(0.2)), life: R(1.1, 2.3), from: 0.11 * size, to: R(0.35, 0.75) * size, tile: smoke(), color: [0.07, 0.066, 0.062], alpha: 0.32, drag: 0.8, fall: -0.4, spin: rnd(0.8), wind: 0.6, rise: 0.15 });
    },
    /** Black smoke off burning fuel, rubber and paint, rolling up and away on the wind. size: how wide it starts, m. gray: how pale it is, 0 for black. */
    pall(p, size = 1, gray = 0) {
      const g = R(0.022, 0.05) + gray, life = R(3.2, 5.6) * Math.sqrt(Math.max(0.5, size)); puffs.add({ p: p.clone().add(ball(0.22 * size)), v: V(rnd(0.3), R(1.5, 2.5) * Math.sqrt(size), rnd(0.3)), life, from: 0.4 * size, to: R(1.6, 2.7) * size, tile: smoke(), color: [g, g * 0.98, g * 0.95], alpha: gray ? 0.42 : 0.62, drag: 0.35, fall: -0.2, wind: 0.8, spin: rnd(0.5), rise: gray ? 0.12 : 0.16 });
    },
    /** Dust off a dirt road behind a wheel. k: how fast it is going, 0 to 1. */
    road(p, v, k = 1) { for (let i = 0; i < Math.ceil(1.6 * k); i++) puffs.add({ p: p.clone().add(ball(0.12)), v: v.clone().add(V(rnd(0.5), R(0.25, 0.8), rnd(0.5))), life: R(1, 2.1), from: 0.18, to: R(0.8, 1.5) * (0.6 + 0.4 * k), tile: smoke(), color: [0.3, 0.24, 0.17], alpha: 0.15 + 0.07 * k, drag: 1.7, wind: 0.6, spin: rnd(0.7), rise: 0.12 }); },
    /** A thread of fuel out of a hole. */
    leak(p, v, floor) { puffs.add({ p: p.clone(), v: v.clone().multiplyScalar(R(0.7, 1)), stretch: 0.045, life: 0.6, from: 0.006, to: 0.005, tile: TILE.streak, color: [0.3, 0.2, 0.08], alpha: 0.75, fall: 9.8, floor: floor + 0.01, rise: 0.01 }); },
    /** wet: over water. stony: against stone. fuel: a rolling ball of burning fuel and black smoke, and less earth. size: 1 for a grenade. */
    burst(p, floor, { wet = false, stony = false, fuel = false, size = 1 } = {}) {
      const puffs = size === 1 ? plumes : { add: (o) => plumes.add({ ...o, ...(o.v && { v: o.v.multiplyScalar(Math.sqrt(size)) }), from: o.from * size, to: o.to * size, life: o.life * Math.sqrt(size) }) };
      const low = p.y - floor < 1.2, ground = stony ? STONE : EARTH, base = V(p.x, floor, p.z);
      if (wet && low && !fuel) { // the water takes the fire and the smoke, and is what is thrown up
        plumes.add({ p: base.clone().add(V(0, 0.1, 0)), life: 0.12, from: 1.2 * size, to: 2.2 * size, tile: TILE.glow, glow: 1, color: [4, 2.4, 1], rise: 0.01 });
        for (let i = 0; i < 5; i++) puffs.add({ t: -R(0, 0.15), p: base.clone().add(V(rnd(0.3), 0.5, rnd(0.3))), v: V(rnd(1.2), R(2, 5), rnd(1.2)), life: R(1.4, 2.8), from: 0.4, to: R(1.2, 2), tile: smoke(), color: [0.2, 0.2, 0.2], alpha: 0.3, drag: 1.4, wind: 0.75, spin: rnd(0.6), floor }); return fx.geyser(base, size);
      }
      puffs.add({ p: p.clone(), life: 0.09, from: 1.5, to: 2.6, tile: TILE.star, glow: 1, color: [11, 6.4, 2.4], rise: 0.01 }); puffs.add({ p: p.clone(), life: 0.16, from: 3.2, to: 4.4, tile: TILE.glow, glow: 1, color: [3, 1.5, 0.5], rise: 0.01 });
      // A ball of fire that rolls outward and goes out as black smoke
      for (let i = 0; i < 17; i++) { const v = spray(V(0, fuel ? 0.8 : 0.5, 0), 1).multiplyScalar(R(2, 7.5)); puffs.add({ p: p.clone().addScaledVector(v, 0.035), v, life: R(0.8, 1.7), from: R(0.25, 0.5), to: R(1, 1.75), tile: smoke(), color: [0.075, 0.068, 0.062], alpha: 0.86, heat: fuel ? R(0.95, 1.35) : R(1.05, 1.6), cool: fuel ? R(0.55, 1.05) : R(0.28, 0.55), drag: fuel ? 3.8 : 4.6, fall: fuel ? -3.4 : -1.5, spin: rnd(2.4), wind: 0.5, floor, rise: 0.015 }); }
      // Smoke standing over it, paler as it thins, leaning with the wind
      for (let i = 0; i < 15; i++) { const g = fuel ? R(0.05, 0.1) : R(0.13, 0.27); puffs.add({ t: -R(0.04, fuel ? 0.7 : 0.3), p: p.clone().add(V(rnd(0.55), R(0, 0.7), rnd(0.55))), v: V(rnd(0.9), R(1, 3.7), rnd(0.9)), life: R(2.4, 4.8), from: R(0.5, 0.8), to: R(1.8, 3.2), tile: smoke(), color: [g * 1.04, g, g * 0.95], alpha: 0.5, drag: 1.25, fall: -0.22, spin: rnd(0.5), wind: 0.75, floor }); }
      if (low) {
        // Dust racing out along the ground
        for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283 + rnd(0.2), s = R(6, 12); puffs.add({ p: base.clone().add(V(Math.cos(a) * 0.4, 0.2, Math.sin(a) * 0.4)), v: V(Math.cos(a) * s, R(0.2, 1.1), Math.sin(a) * s), life: R(1, 2.1), from: 0.3, to: R(1.1, 1.9), tile: smoke(), color: ground, alpha: 0.42, drag: 4.4, spin: rnd(0.8), wind: 0.6, floor, rise: 0.03 }); }
        // Earth thrown up in fingers
        for (let i = 0; i < (fuel ? 5 : 11); i++) { const v = spray(V(0, 1.1, 0), 0.75).multiplyScalar(R(5, 11)); for (let j = 0; j < 3; j++) puffs.add({ p: base.clone().add(V(0, 0.1, 0)), v: v.clone().multiplyScalar(1 - j * 0.2), life: R(0.7, 1.25), from: 0.14 + j * 0.05, to: 0.5 + j * 0.16, tile: j ? smoke() : TILE.clods + (i & 1), color: ground.map((c) => c * (j ? 0.72 : 0.5)), alpha: j ? 0.55 : 1, fall: 9.8, drag: 0.7, spin: rnd(2), floor, rise: 0.02 }); }
        for (let i = 0; i < (fuel ? 20 : 44); i++) puffs.add({ p: base.clone(), v: spray(V(0, 0.9, 0), 0.9).multiplyScalar(R(3, 13)), life: R(0.8, 1.9), from: R(0.012, 0.05), to: 0.02, tile: TILE.lump, color: ground.map((c) => c * 0.5), alpha: 1, fall: 9.8, drag: 0.35, spin: rnd(16), floor: floor + 0.01, rise: 0.01 });
      }
      for (let i = 0; i < 46; i++) puffs.add({ p: p.clone(), v: spray(V(0, 0.55, 0), 1).multiplyScalar(R(5, 21)), stretch: 0.028, life: R(0.25, 1), from: R(0.008, 0.017), to: 0.004, tile: TILE.streak, glow: 1, color: [17, 7, 1.7], drag: 1.7, fall: 9.8, floor, rise: 0.01 });
      if (wet) fx.geyser(base, 0.6 * size);
    },
    /** What goes on after a blast: threads of smoke from places in the hole, one after another, and embers going out. spots: points on the ground. */
    smoulder(spots) {
      for (const s of spots) {
        const g = R(0.2, 0.34); for (let i = 0, wait = R(0.5, 1.4), n = 3 + Math.random() * 5; i < n; i++, wait += R(0.45, 1)) puffs.add({ t: -wait, p: s.clone().add(V(rnd(0.05), 0.03, rnd(0.05))), v: V(rnd(0.1), R(0.4, 0.75), rnd(0.1)), life: R(1.8, 3.2), from: 0.05, to: R(0.3, 0.6), tile: smoke(), color: [g, g, g * 0.98], alpha: 0.2 * (1 - i / (n + 2)), drag: 0.5, fall: -0.12, wind: 0.35, spin: rnd(0.8), rise: 0.2 });
        for (let i = 0; i < 3; i++) puffs.add({ p: s.clone().add(V(rnd(0.16), 0.015, rnd(0.16))), life: R(1.5, 5), from: R(0.008, 0.016), to: 0.005, tile: TILE.glow, glow: 1, color: [5, 1.25, 0.18], rise: 0.02 });
      }
    },
    clear() { puffs.clear(); lines.clear(); marks.clear(); },
    /** height: pixels the scene is drawn at, top to bottom. */
    update(dt, camera, height) { lines.px.value = (Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / height) * 1.5; lines.update(dt); puffs.update(dt, camera); },
  };
  return fx;
}
