// Turns the drawn scene into the picture on screen: the scene is drawn with its full range of light, then bright parts bleed a little,
// and one last pass sharpens, tones and grades it at the screen's own resolution, whatever size the scene was drawn at.
import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (uniforms, fragmentShader, more) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: `varying vec2 vUv;\n${fragmentShader}`, depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...more });
const LEVELS = 5;

export function createPicture(renderer) {
  const half = { type: THREE.HalfFloatType, depthBuffer: false }, target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), chain = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(4, 4, half)), beams = new THREE.WebGLRenderTarget(4, 4, half);
  const page = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), scene = new THREE.Scene().add(page), eye = new THREE.Camera(); page.frustumCulled = false;
  const down = pass({ uFrom: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 }, uPart: { value: new THREE.Vector2(1, 1) } }, /* glsl */ `uniform sampler2D uFrom; uniform vec2 uPx, uPart; uniform float uFirst;
    vec3 at(vec2 o){ vec3 c = min(texture2D(uFrom, min(vUv * uPart + o * uPx, uPart - uPx * .5)).rgb, vec3(24.)); return uFirst > 0. ? c / (1. + max(c.r, max(c.g, c.b)) * .35) : c; }
    void main(){ vec3 c = at(vec2(0.)) * .25 + (at(vec2(-1.)) + at(vec2(1.)) + at(vec2(-1., 1.)) + at(vec2(1., -1.))) * .125 + (at(vec2(-2., 0.)) + at(vec2(2., 0.)) + at(vec2(0., -2.)) + at(vec2(0., 2.))) * .0625;
      if (uFirst > 0.) { float l = max(c.r, max(c.g, c.b)); c = c / max(1. - l * .35, .08); l = max(c.r, max(c.g, c.b)); c *= smoothstep(.75, 2.6, l); } gl_FragColor = vec4(c, 1.); }`);
  const up = pass({ uFrom: { value: null }, uPx: { value: new THREE.Vector2() } }, /* glsl */ `uniform sampler2D uFrom; uniform vec2 uPx; vec3 at(float x, float y){ return texture2D(uFrom, vUv + vec2(x, y) * uPx).rgb; }
    void main(){ gl_FragColor = vec4(at(0., 0.) * .25 + (at(-1., 0.) + at(1., 0.) + at(0., -1.) + at(0., 1.)) * .125 + (at(-1., -1.) + at(1., 1.) + at(-1., 1.) + at(1., -1.)) * .0625, 1.); }`, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  // Shafts of light: whatever is bright near the sun, drawn out away from it
  const rays = pass({ uFrom: { value: null }, uSun: { value: new THREE.Vector2() }, uPower: { value: 0 } }, /* glsl */ `uniform sampler2D uFrom; uniform vec2 uSun; uniform float uPower;
    void main(){ vec2 d = (uSun - vUv) / 20.; float j = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))); vec2 p = vUv + d * j; vec3 c = vec3(0.); float w = 1.; for (int i = 0; i < 18; i++) { c += min(texture2D(uFrom, p).rgb, vec3(3.)) * w; p += d; w *= .93; } gl_FragColor = vec4(c * uPower * .055, 1.); }`);
  const last = pass({ uPic: { value: target.texture }, uGlow: { value: chain[0].texture }, uBeams: { value: beams.texture }, uPx: { value: new THREE.Vector2() }, uExposure: { value: 1 }, uGrade: { value: 1 }, uSharp: { value: 0.35 }, uBeam: { value: 0 }, uPart: { value: new THREE.Vector2(1, 1) } }, /* glsl */ `
    uniform sampler2D uPic, uGlow, uBeams; uniform vec2 uPx, uPart; vec3 pic(vec2 at){ return texture2D(uPic, min(at, uPart - uPx * .5)).rgb; } uniform float uExposure, uGrade, uSharp, uBeam;
    vec3 fit(vec3 v){ vec3 a = v * (v + .0245786) - .000090537, b = v * (.983729 * v + .4329510) + .238081; return a / b; }
    vec3 film(vec3 c){ const mat3 i = mat3(vec3(.59719, .07600, .02840), vec3(.35458, .90834, .13383), vec3(.04823, .01566, .83777)), o = mat3(vec3(1.60475, -.10208, -.00327), vec3(-.53108, 1.10813, -.07276), vec3(-.07367, -.00605, 1.07602)); return clamp(o * fit(i * (c * uExposure / .6)), 0., 1.); }
    float lum(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
    void main(){
      vec2 uv = vUv, at = uv * uPart; vec3 c = pic(at), n = pic(at + vec2(0., uPx.y)), s = pic(at - vec2(0., uPx.y)), e = pic(at + vec2(uPx.x, 0.)), w = pic(at - vec2(uPx.x, 0.));
      // Crisper by comparing each point with those around it, never past what is already there by much
      float l = lum(c) + .02, m = (lum(n) + lum(s) + lum(e) + lum(w)) * .25 + .02; c *= clamp(pow(l / m, uSharp), .82, 1.22);
      c += texture2D(uGlow, uv).rgb * .1 + texture2D(uBeams, uv).rgb * uBeam;
      c = film(c);
      if (uGrade > 0.) { float y = lum(c); c = mix(vec3(y), c, 1.1); c += vec3(-.002, .0, .004) * (1. - smoothstep(0., .3, y)); c *= mix(vec3(1.), vec3(1.025, 1.004, .965), smoothstep(.3, .9, y)); c = mix(c, c * c * (3. - 2. * c), .2); }
      c = pow(max(c, 0.), vec3(1. / 2.2)); c += (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) - .5) / 255.;
      gl_FragColor = vec4(c, 1.);
    }`);
  // The scene is drawn into a part of its target, larger or smaller from one frame to the next: making a target of another size takes long enough to be felt
  let scale = 1, room = 1, width = 4, height = 4; const part = new THREE.Vector2(1, 1), sunAt = new THREE.Vector3();
  const draw = (mat, to) => { page.material = mat; renderer.setRenderTarget(to); renderer.render(scene, eye); };
  function fit() {
    const w = Math.max(8, Math.round(width * room)), h = Math.max(8, Math.round(height * room)), k = Math.min(1, scale / room), x = Math.max(8, Math.round(w * k)), y = Math.max(8, Math.round(h * k)), as = target.width === w && target.height === h;
    if (!as) target.setSize(w, h); target.viewport.set(0, 0, x, y); part.set(x / w, y / h); if (as) return;
    chain.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); beams.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
  }
  return {
    target,
    /** Pixels the scene is drawn at, top to bottom. */
    get height() { return target.viewport.w; },
    /** Size on the page (px), how many scene pixels to each of those, and the most there will be; without that, just as many. */
    setSize(w, h) { width = w; height = h; fit(); }, setScale(s, most = s) { scale = s; room = most; fit(); },
    /** sun: its direction. grade: film look on or off (off for judging colors in the studio). */
    render(world, camera, { sun = null, grade = true } = {}) {
      const { shadowMap } = renderer, auto = shadowMap.autoUpdate; renderer.setRenderTarget(target); renderer.render(world, camera); shadowMap.autoUpdate = false;
      let from = target; for (const [i, t] of chain.entries()) { down.uniforms.uFrom.value = from.texture; down.uniforms.uPx.value.set(1 / from.width, 1 / from.height); down.uniforms.uFirst.value = i ? 0 : 1; if (i) down.uniforms.uPart.value.set(1, 1); else down.uniforms.uPart.value.copy(part); draw(down, t); from = t; }
      const keep = renderer.autoClear; renderer.autoClear = false;
      for (let i = LEVELS - 1; i > 0; i--) { up.uniforms.uFrom.value = chain[i].texture; up.uniforms.uPx.value.set(1 / chain[i].width, 1 / chain[i].height); draw(up, chain[i - 1]); }
      renderer.autoClear = keep; let beam = 0;
      if (sun) { sunAt.copy(sun).multiplyScalar(500).add(camera.position).project(camera); const edge = Math.max(Math.abs(sunAt.x), Math.abs(sunAt.y)); if (sunAt.z < 1) beam = 1 - THREE.MathUtils.smoothstep(edge, 0.9, 1.7); }
      if (beam > 0) { rays.uniforms.uFrom.value = chain[1].texture; rays.uniforms.uSun.value.set(sunAt.x * 0.5 + 0.5, sunAt.y * 0.5 + 0.5); rays.uniforms.uPower.value = 1; draw(rays, beams); }
      const { uniforms: u } = last; u.uBeam.value = beam * 0.12; u.uPx.value.set(1 / target.width, 1 / target.height); u.uPart.value.copy(part); u.uGrade.value = grade ? 1 : 0; u.uExposure.value = renderer.toneMappingExposure; draw(last, null); shadowMap.autoUpdate = auto;
    },
  };
}
