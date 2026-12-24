// What the plants feel: the wind, who is wading through the grass, and explosions.
import * as THREE from 'three';
import { SURF } from '../kit/textures.js';

const MEN = 8, BLASTS = 3, off = () => new THREE.Vector4(0, -1e3, 0, 0);
export const AIR = {
  ...SURF, uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uWind: { value: new THREE.Vector2(0.86, 0.5) },
  uMen: { value: Array.from({ length: MEN }, off) }, uBlasts: { value: Array.from({ length: BLASTS }, off) }, // x, y, z, and radius or age
};
export const GLSL_AIR = /* glsl */ `
#define MEN ${MEN}
#define BLASTS ${BLASTS}
uniform float uTime; uniform vec2 uWind; uniform vec4 uMen[MEN], uBlasts[BLASTS];
// Gusts roll over the land as broad waves with smaller ones riding on them. 0 still to 1 hard
float gustAt(vec2 p){ vec2 q = p - uWind * uTime * 5.2, r = p - uWind * uTime * 3.4; float a = textureLod(uColor, vec3(q * vec2(.0085, .0085), 7.), 2.).r, b = textureLod(uColor, vec3(r * .031 + .4, 7.), 1.).r; return clamp((a - .36) * 2.3, 0., 1.) * .72 + clamp((b - .3) * 1.8, 0., 1.) * .34; }`;

let blast = 0;
export const air = {
  blast(p) { AIR.uBlasts.value[(blast = (blast + 1) % BLASTS)].set(p.x, p.y, p.z, 0.001); },
  /** men: where people stand. */
  update(dt, t, sun, men) {
    AIR.uTime.value = t; AIR.uSun.value.copy(sun);
    AIR.uMen.value.forEach((v, i) => { const m = men[i]; if (m) v.set(m.x, m.y, m.z, 0.62); else v.set(0, -1e3, 0, 0); });
    for (const b of AIR.uBlasts.value) if (b.w > 0 && (b.w += dt) > 1.6) { b.w = 0; b.y = -1e3; }
  },
};
