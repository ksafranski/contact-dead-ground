// Surface textures, painted by the graphics card once at start-up: soil, turf, gravel, rock, dressed stone, bark, litter, noise and ripples.
// They tile, and come as two stacks: color with height, and slope (normal) with roughness and hollows.
import * as THREE from 'three';

export const LAYER = { soil: 0, turf: 1, gravel: 2, rock: 3, stone: 4, bark: 5, litter: 6, noise: 7, ripple: 8 };
const COUNT = 9, SIZE = 1024;

const PAINT = /* glsl */ `
precision highp float; varying vec2 vUv; uniform int uLayer;
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); vec2 a = mod(i, per), b = mod(i + 1., per); return mix(mix(h21(a), h21(vec2(b.x, a.y)), f.x), mix(h21(vec2(a.x, b.y)), h21(b), f.x), f.y); }
float fb(vec2 p, float per, int n){ float s = 0., a = .5, t = 0.; for (int i = 0; i < 8; i++) { if (i >= n) break; s += a * vn(p + float(i) * 7.3 * 0., per); t += a; a *= .52; p *= 2.; per *= 2.; } return s / t; }
// Nearest and second nearest of scattered points, and which one: x, y distances, zw its cell
vec4 cells(vec2 p, float per, float jit){ vec2 i = floor(p), f = fract(p); vec4 r = vec4(9., 9., 0., 0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), c = mod(i + g, per), d = g + .5 + (h22(c) - .5) * jit - f; float l = length(d); if (l < r.x) { r.y = r.x; r.x = l; r.zw = c; } else r.y = min(r.y, l); } return r; }
// Blades, needles or stalks lying every which way: height, and which one
vec2 strands(vec2 p, float per, float wide, float seed){ vec2 i = floor(p), f = fract(p); vec2 best = vec2(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) for (int k = 0; k < 2; k++) { vec2 g = vec2(x, y), c = mod(i + g, per) + seed + float(k) * 31.; vec2 o = h22(c); float a = h21(c + 5.7) * 6.283, len = .45 + .5 * h21(c + 9.1); vec2 d = f - g - o, u = vec2(cos(a), sin(a)); d += u.yx * vec2(-1., 1.) * dot(d, u) * dot(d, u) * (h21(c + 2.2) - .5) * .8; float s = clamp(dot(d, u), -len, len), q = length(d - u * s) / (wide * (1. - .7 * abs(s) / len)), h = max(0., 1. - q * q) * (.35 + .65 * h21(c + 3.3)); if (h > best.x) best = vec2(h, h21(c + 1.1)); } return best; }
void main(){
  vec2 u = vUv; vec3 c = vec3(.5); float h = .5;
  if (uLayer == 0) { // packed earth, crumbs and small stones trodden into it
    float big = fb(u * 5., 5., 5), crumb = fb(u * 46., 46., 4), fine = vn(u * 420., 420.); vec4 v = cells(u * 26. + (vec2(vn(u * 19., 19.), vn(u * 19. + 9., 19.)) - .5) * .7, 26., .9), w = cells(u * 78., 78., .95);
    float size = h21(v.zw + 3.), peb = step(.8, size) * smoothstep(.40, .12, v.x), grit = step(.72, h21(w.zw + 8.)) * smoothstep(.42, .1, w.x);
    float crack = smoothstep(.05, .0, v.y - v.x) * smoothstep(.5, .7, big) * .6;
    h = .42 + (big - .5) * .5 + (crumb - .5) * .34 + (fine - .5) * .06 + peb * .3 + grit * .13 - crack * .16;
    c = mix(vec3(.135, .092, .058), vec3(.29, .215, .145), clamp(big * .7 + crumb * .6 - .15, 0., 1.)) * (.82 + .3 * fine);
    c = mix(c, mix(vec3(.19, .17, .14), vec3(.32, .29, .25), h21(v.zw)) * (.85 + .3 * crumb), peb * .85); c = mix(c, mix(vec3(.17, .14, .11), vec3(.32, .28, .23), h21(w.zw)), grit * .7); c *= 1. - crack * .6;
  } else if (uLayer == 1) { // short turf: stems and thatch over earth
    vec2 q = u + (vec2(vn(u * 9., 9.), vn(u * 9. + 4., 9.)) - .5) * .012; vec2 a = strands(q * 34., 34., .075, 0.), b = strands(q * 52., 52., .07, 90.), d = strands(q * 78., 78., .08, 170.); float big = fb(u * 6., 6., 4), mid = fb(u * 40., 40., 3);
    h = max(max(a.x, b.x * .82), d.x * .6); float id = h == a.x ? a.y : h == b.x * .82 ? b.y : d.y; vec3 fresh = mix(vec3(.052, .075, .02), vec3(.15, .19, .055), id), dead = mix(vec3(.16, .125, .06), vec3(.36, .3, .16), id);
    c = mix(vec3(.05, .042, .024), mix(fresh, dead, smoothstep(.62, .78, id * .6 + mid * .5)), smoothstep(.02, .4, h)); c *= .75 + .5 * big; h = h * .8 + (big - .5) * .35 + .1;
  } else if (uLayer == 2) { // river gravel: rounded stones of several sizes
    vec4 a = cells(u * 11., 11., .85), b = cells(u * 23. + 3., 23., .9), d = cells(u * 58., 58., .95); float n = fb(u * 60., 60., 4), sa = .30 + .2 * h21(a.zw + 2.), ha = step(.42, h21(a.zw + 6.)) * sqrt(max(0., 1. - pow(a.x / sa, 2.))), hb = sqrt(max(0., 1. - pow(b.x / .5, 2.))) * .52, hd = sqrt(max(0., 1. - pow(d.x / .5, 2.))) * .22;
    h = max(max(ha * .95, hb), hd); vec2 id = h == ha * .95 ? a.zw : h == hb ? b.zw + 40. : d.zw + 90.; float k = h21(id + 1.), warm = h21(id + 4.);
    c = mix(vec3(.13, .125, .12), vec3(.42, .4, .37), k * k) * mix(vec3(1.), vec3(1.2, .95, .74), warm * warm) * (.8 + .4 * n) * smoothstep(-.05, .35, h); h = h * .9 + (n - .5) * .06;
  } else if (uLayer == 3) { // weathered rock: beds, breaks and pitting
    vec2 q = u + (vec2(fb(u * 4., 4., 4), fb(u * 4. + 2., 4., 4)) - .5) * .13; float big = fb(q * 4., 4., 6), bed = fb(vec2(q.x * 7., q.y * 14.), 7., 4), mid = fb(u * 24., 24., 5), fine = fb(u * 130., 130., 3); vec4 v = cells(q * 5., 5., 1.), w = cells(q * 13., 13., 1.);
    float crack = smoothstep(.03, 0., v.y - v.x + (mid - .5) * .05) * smoothstep(.5, .66, big) * .7 + .35 * smoothstep(.035, 0., w.y - w.x) * smoothstep(.56, .72, mid), facet = h21(v.zw) * .3 * smoothstep(0., .12, v.y - v.x) + h21(w.zw) * .13 * smoothstep(0., .1, w.y - w.x), pit = smoothstep(.7, .8, vn(u * 95., 95.)) * smoothstep(.45, .6, mid);
    h = .3 + (big - .5) * .7 + facet + (mid - .5) * .32 + (fine - .5) * .13 - crack * .34 - pit * .09 + (abs(bed - .5) - .1) * .3;
    c = mix(vec3(.2, .188, .172), vec3(.42, .4, .368), clamp(.5 + (big - .5) * 1.1 + (mid - .5) * .9, 0., 1.)) * (.82 + .36 * fine); c = mix(c, c * vec3(1.26, .98, .7), smoothstep(.52, .74, fb(u * 7. + 3., 7., 4))); c *= 1. - crack * .55 - pit * .3;
    float li = smoothstep(.6, .64, fb(u * 13. + 5., 13., 5)) * smoothstep(.42, .56, fine); c = mix(c, vec3(.47, .48, .39), li * .6); h += li * .03;
  } else if (uLayer == 4) { // dressed stone: tooled face, worn and pocked
    float big = fb(u * 5., 5., 5), mid = fb(u * 28., 28., 5), fine = fb(u * 170., 170., 3), tool = vn(vec2(u.x * 16., u.y * 144.) + (mid - .5) * 1.4, 16.); vec4 v = cells(u * 17., 17., 1.);
    float pr = .05 + .2 * h21(v.zw + 3.) * h21(v.zw + 8.), pit = smoothstep(pr, pr * .35, v.x + (mid - .5) * .16) * step(.6, h21(v.zw)) * (.4 + .6 * h21(v.zw + 5.)), chip = smoothstep(.62, .7, fb(u * 11., 11., 4)); tool = mix(tool, .5, smoothstep(.35, .6, mid));
    h = .5 + (big - .5) * .4 + (mid - .5) * .3 + (fine - .5) * .12 + (tool - .5) * .14 - pit * .3 - chip * .16; c = mix(vec3(.27, .245, .2), vec3(.5, .465, .39), clamp(.45 + (big - .5) * 1.3 + (mid - .5) * .8, 0., 1.)) * (.84 + .32 * fine); c = mix(c, c * vec3(1.2, .98, .72), smoothstep(.5, .72, fb(u * 6. + 1., 6., 4)));
    c *= 1. - pit * .38; float li = smoothstep(.61, .65, fb(u * 15. + 5., 15., 5)); c = mix(c, vec3(.5, .5, .41), li * .5); float dark = smoothstep(.58, .74, fb(u * vec2(20., 5.), 5., 4)); c *= 1. - dark * .28;
  } else if (uLayer == 5) { // bark: flaking plates, long ragged gaps of every width between them, and splits running down
    float mid = fb(u * vec2(48., 24.), 24., 5), fine = fb(u * 150., 150., 3), jag = fb(u * 44., 44., 4) - .5; vec2 warp = vec2(fb(u * 8., 8., 4), fb(u * 8. + 3., 8., 4)) - .5;
    vec2 q = vec2(u.x * 8., u.y * 4.) + warp * vec2(1.5, .9) + jag * vec2(.34, .2), i = floor(q), f = fract(q); vec4 r = vec4(9., 9., 0., 0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), cc = mod(i + g, vec2(8., 4.)), d = g + .5 + (h22(cc) - .5) * .95 - f; d.x *= 1.7; float l = length(d); if (l < r.x) { r.y = r.x; r.x = l; r.zw = cc; } else r.y = min(r.y, l); }
    float edge = r.y - r.x, wide = mix(.07, .42, smoothstep(.25, .8, fb(u * 9. + 2., 9., 3))), gap = smoothstep(wide, wide * .1, edge), dome = smoothstep(0., .75, edge);
    vec2 k = u * vec2(36., 9.) + warp * vec2(2.6, 1.) + jag * .8; float split = smoothstep(.8, .99, 1. - abs(2. * vn(k, 9.) - 1.)) * smoothstep(.4, .62, fb(u * 10. + 5., 10., 3)); vec4 v = cells(u * vec2(22., 11.) + warp * 1.6 + jag * .9, 11., 1.); float flake = h21(v.zw + r.zw * 3.), lip = smoothstep(.1, 0., v.y - v.x);
    h = .34 + dome * .3 + flake * .17 + (mid - .5) * .34 + (fine - .5) * .13 - gap * .24 - split * .16 - lip * .05;
    c = mix(vec3(.2, .165, .135), vec3(.4, .345, .29), clamp(mid * .75 + flake * .35 - .05, 0., 1.)); c = mix(c, vec3(.4, .255, .16), smoothstep(.6, .95, flake) * .55); c = mix(c, vec3(.15, .098, .068), gap * .8); c *= (1. - split * .4) * (1. - lip * .16) * (.76 + .48 * fine);
  } else if (uLayer == 6) { // needles, twigs and dead leaves
    vec2 a = strands(u * 40., 40., .035, 11.), b = strands(u * 64., 64., .04, 60.), d = strands(u * 15., 15., .045, 200.); float big = fb(u * 6., 6., 5), mid = fb(u * 50., 50., 3); h = max(max(a.x * .7, b.x * .55), d.x * step(.72, d.y)); float id = h == a.x * .7 ? a.y : b.y;
    c = mix(vec3(.07, .05, .032), mix(vec3(.16, .095, .05), vec3(.34, .22, .12), id), smoothstep(.02, .35, h)) * (.7 + .6 * big); c = mix(c, vec3(.06, .085, .025), smoothstep(.58, .75, big + (mid - .5) * .3) * .7); h = h * .7 + (big - .5) * .4 + .15;
  } else if (uLayer == 7) { // plain noise for variety: broad, middling, fine, scattered
    c = vec3(fb(u * 4., 4., 6), fb(u * 16., 16., 5), fb(u * 64., 64., 4)); h = cells(u * 12., 12., 1.).x;
  } else { // ripples
    vec2 q = u + (vec2(fb(u * 5., 5., 3), fb(u * 5. + 2., 5., 3)) - .5) * .12; float a = 1. - abs(2. * vn(q * 8., 8.) - 1.), b = 1. - abs(2. * vn(q * 17. + 3., 17.) - 1.); h = a * .5 + b * .28 + fb(q * 30., 30., 3) * .22; c = vec3(h);
  }
  gl_FragColor = vec4(c, h); gl_FragColor.a = clamp(h, 0., 1.);
}`;
// How deep each one's relief is, how rough it is, and how much its hollows darken
const RELIEF = [[2.6, 0.95, 0.9], [2.4, 0.93, 1], [5.5, 0.6, 1.1], [5, 0.86, 1], [3.2, 0.88, 0.8], [5.2, 0.95, 0.75], [2.6, 0.95, 1.1], [0, 0.5, 0], [3.2, 0.1, 0]];

let made = null;
/** The two stacks: { color (rgb, height in alpha), slope (xy, roughness, hollows) } as texture uniforms' values. */
export function surfaces(renderer) {
  if (made) return made;
  const stack = () => { const t = new THREE.WebGLArrayRenderTarget(SIZE, SIZE, COUNT, { depthBuffer: false, generateMipmaps: false }); Object.assign(t.texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) }); return t; };
  const color = stack(), slope = stack(); color.texture.anisotropy = Math.min(6, color.texture.anisotropy); slope.texture.anisotropy = Math.min(3, slope.texture.anisotropy); // the bumps get by with less at a slant
  const draft = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter });
  const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', cam = new THREE.Camera(), page = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), scene = new THREE.Scene().add(page); page.frustumCulled = false;
  const paint = new THREE.ShaderMaterial({ vertexShader, fragmentShader: PAINT, uniforms: { uLayer: { value: 0 } }, depthTest: false, depthWrite: false });
  const copy = new THREE.ShaderMaterial({ vertexShader, uniforms: { uFrom: { value: draft.texture } }, fragmentShader: 'varying vec2 vUv; uniform sampler2D uFrom; void main(){ gl_FragColor = texture2D(uFrom, vUv); }', depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const carve = new THREE.ShaderMaterial({
    vertexShader, uniforms: { uFrom: { value: draft.texture }, uDeep: { value: 1 }, uRough: { value: 0.9 }, uHollow: { value: 1 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    fragmentShader: `varying vec2 vUv; uniform sampler2D uFrom; uniform float uDeep, uRough, uHollow; const float E = 1. / ${SIZE}.; float H(vec2 o){ return texture2D(uFrom, vUv + o * E).a; }
      void main(){ float dx = (H(vec2(-1., 0.)) - H(vec2(1., 0.))) * 2. + H(vec2(-1., -1.)) - H(vec2(1., -1.)) + H(vec2(-1., 1.)) - H(vec2(1., 1.)), dy = (H(vec2(0., -1.)) - H(vec2(0., 1.))) * 2. + H(vec2(-1., -1.)) - H(vec2(-1., 1.)) + H(vec2(1., -1.)) - H(vec2(1., 1.));
        vec3 n = normalize(vec3(vec2(dx, dy) * uDeep, 1.)); float h = H(vec2(0.)), wide = 0.; for (int i = 0; i < 12; i++) { float a = float(i) * .5236; wide += H(vec2(cos(a), sin(a)) * (i % 2 == 0 ? 5. : 12.)); }
        gl_FragColor = vec4(n.xy * .5 + .5, uRough, clamp(1. - max(0., wide / 12. - h) * 3.2 * uHollow, 0., 1.)); }`,
  });
  paint.blending = THREE.NoBlending;
  const was = renderer.getRenderTarget(), tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  const pass = (mat, target, layer = 0) => { page.material = mat; renderer.setRenderTarget(target, layer); renderer.render(scene, cam); };
  for (let i = 0; i < COUNT; i++) {
    paint.uniforms.uLayer.value = i; pass(paint, draft);
    if (i === COUNT - 1) color.texture.generateMipmaps = slope.texture.generateMipmaps = true; // once, after the last
    pass(copy, color, i); [carve.uniforms.uDeep.value, carve.uniforms.uRough.value, carve.uniforms.uHollow.value] = RELIEF[i]; pass(carve, slope, i);
  }
  renderer.setRenderTarget(was); renderer.toneMapping = tone; draft.dispose(); for (const m of [paint, copy, carve]) m.dispose(); page.geometry.dispose();
  return (made = { color: color.texture, slope: slope.texture });
}

/** Shared by every material that uses the stacks. Filled in by useSurfaces(). */
export const SURF = { uColor: { value: null }, uSlope: { value: null } };
export function useSurfaces(renderer) { const s = surfaces(renderer); SURF.uColor.value = s.color; SURF.uSlope.value = s.slope; }

/** For fragment shaders: reads one layer flat on the ground, or wrapped round something from three sides. */
export const GLSL_SURF = /* glsl */ `
precision highp sampler2DArray; uniform sampler2DArray uColor, uSlope;
struct Surf { vec3 c; float h; vec2 n; float r, o; };
Surf flat1(vec2 uv, float l, vec2 dx, vec2 dy){ vec4 a = textureGrad(uColor, vec3(uv, l), dx, dy), b = textureGrad(uSlope, vec3(uv, l), dx, dy); return Surf(a.rgb, a.a, b.xy * 2. - 1., b.z, b.w); }
// Three-sided: w.xyz are the weights of the sides. Bends the normal N (same space as p)
void wrapped(vec3 p, vec3 N, float l, out vec3 c, out float h, out vec3 n, out float o){
  vec3 w = pow(abs(N), vec3(5.)); w /= w.x + w.y + w.z; vec3 dx = dFdx(p), dy = dFdy(p); c = vec3(0.); h = 0.; o = 0.; n = N; vec3 s = sign(N);
  if (w.x > .02) { Surf a = flat1(p.zy, l, dx.zy, dy.zy); c += a.c * w.x; h += a.h * w.x; o += a.o * w.x; n += vec3(0., a.n.y, a.n.x) * w.x; }
  if (w.y > .02) { Surf a = flat1(p.xz, l, dx.xz, dy.xz); c += a.c * w.y; h += a.h * w.y; o += a.o * w.y; n += vec3(a.n.x, 0., a.n.y) * w.y; }
  if (w.z > .02) { Surf a = flat1(p.xy, l, dx.xy, dy.xy); c += a.c * w.z; h += a.h * w.z; o += a.o * w.z; n += vec3(a.n.x, a.n.y, 0.) * w.z; }
  n = normalize(n);
}
vec4 noiseAt(vec2 uv){ return texture(uColor, vec3(uv, 7.)); }`;
