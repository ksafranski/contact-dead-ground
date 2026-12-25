// Sky, sun, image-based light and the neutral studio backdrop.
import * as THREE from 'three';
import { HAZE, DAY, FOLK, SHARP } from '../kit/light.js';
import { SURF } from '../kit/textures.js';
import { SHADOW_ONLY } from '../kit/hardsurface.js';

export function createStage(renderer, scene) {
  const sunDir = new THREE.Vector3(), horizon = new THREE.Color();
  const skyU = { uSun: { value: sunDir }, uHorizon: { value: horizon }, uZenith: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() }, uGround: { value: new THREE.Color(0x4d4536) }, uDisc: { value: 1 }, uTime: { value: 0 }, uColor: SURF.uColor };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.)).xyww; }',
    fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray uColor;
      varying vec3 vD; uniform vec3 uSun, uHorizon, uZenith, uSunCol, uGround; uniform float uDisc, uTime;
      void main(){
        vec3 d = normalize(vD); float y = max(d.y, 0.), s = max(dot(d, uSun), 0.);
        vec3 c = mix(uHorizon, uZenith, pow(smoothstep(0., .75, y), .62));
        c += uSunCol * (pow(s, 7.) * .13 + pow(s, 90.) * .3);
        if (d.y > .015) {
          // Heaped clouds, lit on the side toward the sun, under thin high ones combed out by the wind
          vec2 q = d.xz / (d.y + .16), w = vec2(.86, .5) * uTime * .00042, a = q * .083 + w, b = q * .31 + w * 2.6 + .3; vec4 n = texture(uColor, vec3(a, 7.)), m = texture(uColor, vec3(b, 7.));
          vec2 off = normalize(uSun.xz) * .011; float body = n.r * .72 + m.g * .3 + m.b * .09, toward = texture(uColor, vec3(a + off, 7.)).r * .72 + texture(uColor, vec3(b + off * 3.4, 7.)).g * .3 + m.b * .09;
          float cover = smoothstep(.535, .70, body), thick = smoothstep(.56, .86, body), lit = clamp(.62 + (body - toward) * 5.2 - thick * .34, 0., 1.);
          float wisp = texture(uColor, vec3(vec2(dot(q, vec2(.86, .5)) * .035, dot(q, vec2(-.5, .86)) * .13) + w * .6 + .6, 7.)).g; wisp = smoothstep(.5, .78, wisp);
          c = mix(c, uHorizon * .82 + uSunCol * .2, wisp * .34 * smoothstep(.05, .4, d.y));
          vec3 cloud = mix(uZenith * .42 + uHorizon * .4, uHorizon * .62 + uSunCol * .62, lit); cloud += uSunCol * pow(s, 14.) * (1. - thick) * .8;
          c = mix(c, cloud, cover * smoothstep(.015, .16, d.y) * .94);
        }
        c += uSunCol * smoothstep(.99955, .9998, s) * 30. * uDisc;
        c = mix(c, uGround * (uHorizon + .15), smoothstep(.0, -.12, d.y) * (1. - uDisc));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 48, 24), skyMat); sky.frustumCulled = false; sky.renderOrder = 4; // last of the solid things, so it is only painted where it shows
  const envScene = new THREE.Scene(); const envSky = sky.clone(); envScene.add(envSky);
  const pmrem = new THREE.PMREMGenerator(renderer);

  const sun = new THREE.DirectionalLight(0xffffff, 4);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.normalBias = 0.012; sun.shadow.bias = -0.0178 / (SHARP.back + SHARP.past - SHARP.near); sun.shadow.radius = 2.5; // 18 mm
  Object.assign(sun.shadow.camera, { near: SHARP.near, far: SHARP.back + SHARP.past });
  // Everything that stands still casts into a second, wide map, drawn only when something in it has changed. Such things are on layer 1
  const far = new THREE.DirectionalLight(0xffffff, 0), REACH = 105; far.castShadow = true; far.shadow.mapSize.set(4096, 4096); far.shadow.normalBias = 0.05; far.shadow.bias = -0.0006; far.shadow.radius = 1.6; far.shadow.autoUpdate = false;
  Object.assign(far.shadow.camera, { left: -REACH, right: REACH, top: REACH, bottom: -REACH, near: 1, far: 420 }); far.shadow.camera.layers.set(1); far.target.position.set(14, 0, -28);
  // The sharp map only reaches a few steps round the player. Raiders beyond it cast into one of their own, about as coarse as the wide one but drawn every frame, since there is
  // nobody else in it. They are on layer 2. It lies mostly ahead of the camera, ABOUT m to every side of its middle: raiders start up to 90 m off
  const folk = new THREE.DirectionalLight(0xffffff, 0), ABOUT = 54; folk.castShadow = true; folk.shadow.mapSize.set(2048, 2048); folk.shadow.normalBias = 0.03; folk.shadow.bias = -0.0002; folk.shadow.radius = 1.2;
  Object.assign(folk.shadow.camera, { left: -ABOUT, right: ABOUT, top: ABOUT, bottom: -ABOUT, near: 1, far: 260 }); folk.shadow.camera.layers.set(2);
  // The crowns of standing trees are on layer 3 and have a map to themselves, over the same ground as the wide one and drawn only when a tree has come down. Drawn afresh every frame,
  // close by, they cost more than everything else that casts put together, for a shade that is soft in any case: the sun is wide, and they are high up
  const crowns = new THREE.DirectionalLight(0xffffff, 0); crowns.castShadow = true; crowns.shadow.mapSize.copy(far.shadow.mapSize); crowns.shadow.bias = far.shadow.bias; crowns.shadow.autoUpdate = false; crowns.target = far.target;
  Object.assign(crowns.shadow.camera, { left: -REACH, right: REACH, top: REACH, bottom: -REACH, near: 1, far: 420 }); crowns.shadow.camera.layers.set(3);
  /** Gives a light its map, n points across. Only how deep things are is ever read from it, but three.js draws a color beside that as well, and makes room for it: with one byte to a point instead of four, the maps take 150 MB less. */
  function mapOf({ shadow }, n = shadow.mapSize.x) {
    shadow.mapSize.set(n, n); shadow.map?.depthTexture.dispose(); shadow.map?.dispose(); const deep = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); Object.assign(deep, { format: THREE.DepthFormat, compareFunction: THREE.LessEqualCompare, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    shadow.map = new THREE.WebGLRenderTarget(n, n, { format: THREE.RedFormat, depthTexture: deep }); shadow.camera.updateProjectionMatrix();
  }
  for (const l of [sun, far, folk, crowns]) mapOf(l);
  // Simple stand-ins cast the characters' shadows. By this point the visible scene is already listed, so they are drawn into the shadow only
  const aim = sun.shadow.updateMatrices; sun.shadow.updateMatrices = function (...a) { SHADOW_ONLY.visible = true; aim.apply(this, a); };
  scene.onAfterRender = () => { SHADOW_ONLY.visible = false; };
  const fog = new THREE.FogExp2(0xffffff, 0.0014); // the clear air; the rest is in HAZE
  scene.add(sky, sun, sun.target, far, far.target, folk, folk.target, crowns); // in this order: light.js goes by it

  // Studio: a plain floor with a 1 m / 10 cm grid for judging scale
  const studio = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6d6b66, roughness: 0.92 }));
  floor.receiveShadow = true;
  const grid = (size, n, col, o) => { const g = new THREE.GridHelper(size, n, col, col); g.material.transparent = true; g.material.opacity = o; g.material.depthWrite = false; g.position.y = 0.002; return g; };
  studio.add(floor, grid(2, 20, 0x2b2a28, 0.16), grid(20, 20, 0x2b2a28, 0.4));
  studio.add(new THREE.HemisphereLight(0xffffff, 0x8a8378, 1.6));
  scene.add(studio);
  const backdrop = new THREE.Color(0x8a8781);

  const side = new THREE.Vector3(), up = new THREE.Vector3(), ahead = new THREE.Vector3();
  /** Points a light's map at a place, r m to every side, from so far back. It moves in whole shadow texels, so edges don't shimmer while it follows somebody. */
  function point(light, center, r, back) {
    side.set(sunDir.z, 0, -sunDir.x).normalize(); up.crossVectors(sunDir, side); const px = (2 * r) / light.shadow.mapSize.x, at = light.target.position.copy(center);
    for (const ax of [side, up]) { const d = center.dot(ax); at.addScaledVector(ax, Math.round(d / px) * px - d); }
    light.position.copy(at).addScaledVector(sunDir, back);
  }
  /** How the wide map's coordinates turn into those of the raiders' map (FOLK in light.js). Both are flat pictures taken along the sun, side to the right and up upward. */
  function relate() {
    const a = far.shadow.camera, b = folk.shadow.camera, deep = b.far - b.near, k = REACH / ABOUT, off = ahead.subVectors(far.position, folk.position);
    FOLK.set([k, k, (a.far - a.near) / deep, (1 - k) / 2 + off.dot(side) / (2 * ABOUT), (1 - k) / 2 + off.dot(up) / (2 * ABOUT), (a.near - b.near - off.dot(sunDir)) / deep]);
  }

  /** The wide maps look the way the sun shines, over the whole map. */
  function wide() { for (const l of [far, crowns]) { l.position.copy(far.target.position).addScaledVector(sunDir, 210); l.updateMatrixWorld(); l.shadow.needsUpdate = true; } far.target.updateMatrixWorld(); }

  let mode = 'field', target; const seen = { of: null, version: 0, felled: 0 };
  const api = {
    sunDir, sky,
    /** The map below: what the wide shadows cover. */
    over({ mid }) { far.target.position.set(mid[0] + 2, 0, mid[1] - 2); wide(); },
    /** air: { mist: how many times as hazy as a clear day, low: how high the haze lies from, m, thin: how fast it thins above that, dusk: how far the light has gone, 0 to 1 }. */
    setTime(hour, { mist = 1, low: lie = -2, thin = 0.05, dusk = 0 } = {}) {
      const a = ((hour - 6) / 12) * Math.PI, el = Math.sin(a);
      sunDir.set(-Math.cos(a) * 0.8, Math.max(el * 0.8, 0.035), 0.78).normalize();
      const low = 1 - THREE.MathUtils.smoothstep(sunDir.y, 0.03, 0.5);
      skyU.uSunCol.value.setRGB(1, 0.94, 0.84).lerp(new THREE.Color().setRGB(1, 0.5, 0.2), low);
      skyU.uZenith.value.setRGB(0.12, 0.25, 0.5).lerp(new THREE.Color().setRGB(0.11, 0.15, 0.29), low);
      horizon.setRGB(0.62, 0.7, 0.76).lerp(new THREE.Color().setRGB(0.72, 0.5, 0.35), low);
      // The sun as good as gone: what light there is comes from the sky
      // Long, soft shadows out of a wood full of trees: half the detail looks the same and draws much faster
      const fine = dusk ? 2048 : 4096; if (sun.shadow.mapSize.x !== fine) { mapOf(sun, fine); sun.shadow.radius = dusk ? 1.4 : 2.5; }
      if (dusk) { skyU.uSunCol.value.multiplyScalar(1 - 0.66 * dusk); skyU.uZenith.value.lerp(new THREE.Color().setRGB(0.026, 0.045, 0.115), dusk); horizon.lerp(new THREE.Color().setRGB(0.235, 0.16, 0.17), dusk); }
      sun.color.copy(skyU.uSunCol.value); sun.intensity = THREE.MathUtils.lerp(4.4, 2.6, low) * (1 - 0.45 * dusk);
      fog.color.copy(horizon).multiplyScalar(0.74); const g = skyU.uSunCol.value; HAZE.set([sunDir.x, sunDir.y, sunDir.z, g.r * 0.34, g.g * 0.29, g.b * 0.22, 0.0034 * mist, thin, lie, 0.97]); HAZE[11] = 0.72; DAY.sun.value.copy(sun.color).multiplyScalar(sun.intensity * 0.3); DAY.sky.value.copy(horizon).lerp(skyU.uZenith.value, 0.35).multiplyScalar(0.62);
      wide();
      skyU.uDisc.value = 0; const old = target; target = pmrem.fromScene(envScene, 0, 0.1, 1000); scene.environment = target.texture; old?.dispose(); skyU.uDisc.value = 1;
      scene.environmentIntensity = 0.85 + 0.5 * dusk;
    },
    setMode(m) {
      mode = m; const f = m === 'field';
      sky.visible = far.visible = folk.visible = crowns.visible = f; studio.visible = !f; scene.fog = f ? fog : null; scene.background = f ? null : backdrop;
    },
    /** Shadow box follows the subject, so small objects get finer shadows. */
    focus(center, size) {
      const r = mode === 'field' ? Math.max(size * 1.1, 11) : Math.max(size * 1.3, 0.6), c = sun.shadow.camera;
      c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix();
      point(sun, center, r, SHARP.back);
    },
    /** Draws the wide shadows again if something that stood still in the field has changed since, or without one, in any case. */
    recast(field) {
      if (!field) far.shadow.needsUpdate = crowns.shadow.needsUpdate = true;
      else { const other = seen.of !== field; if (other || seen.version !== field.version) far.shadow.needsUpdate = true; if (other || seen.felled !== field.timber.version) crowns.shadow.needsUpdate = true; seen.of = field; seen.version = field.version; seen.felled = field.timber.version; }
    },
    update(t, camera) { skyU.uTime.value = HAZE[10] = t; sky.position.copy(camera.position); camera.getWorldDirection(ahead).setY(0).normalize().multiplyScalar(ABOUT * 0.75).add(camera.position); point(folk, ahead, ABOUT, 130); relate(); },
  };
  return api;
}
