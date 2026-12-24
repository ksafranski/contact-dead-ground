// Cloth that stirs in the wind, and a flagpole with two flags: theirs, and his to raise in its place.
import * as THREE from 'three';
import { post } from '../kit/world.js';

export const FLAG = new THREE.PlaneGeometry(1.7, 1.05, 24, 10).translate(0.85, 0, 0);
/** A flag's material, and its time (s) and slack (1 blowing out, less hanging down). */
export function createCloth(color, stripe = null) {
  const time = { value: 0 }, slack = { value: 1 }, material = new THREE.MeshStandardMaterial({ color, roughness: 0.95, side: THREE.DoubleSide }), band = new THREE.Color(stripe ?? color);
  material.customProgramCacheKey = () => (stripe === null ? 'flag' : 'flag2');
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: time, uSlack: slack, uBand: { value: band } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uSlack; varying vec2 vOn;').replace('#include <beginnormal_vertex>', 'float fw = position.x / 1.7; vec3 objectNormal = normalize(vec3(-(cos(position.x * 5.2 - uTime * 5.) * .68 + cos(position.x * 2.3 + position.y * 2. - uTime * 3.1) * .23) * fw * uSlack, 0., 1.));').replace('#include <begin_vertex>', 'vOn = position.xy; vec3 transformed = position; transformed.z += (sin(position.x * 5.2 - uTime * 5.) * .13 + sin(position.x * 2.3 + position.y * 2. - uTime * 3.1) * .1) * fw * uSlack; transformed.y -= fw * fw * (.22 + .5 * (1. - uSlack));');
    if (stripe !== null) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uBand; varying vec2 vOn;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uBand, step(abs(vOn.y), .16)); diffuseColor.rgb *= .82 + .18 * sin(vOn.x * 61.) * sin(vOn.y * 57.);');
  };
  return { material, time, slack };
}

const HIGH = 5.4;
/** One to raise. at: [x, z]. raise(k): 0 is theirs at the top, 0.5 is neither, 1 is his at the top. */
export function createFlag({ at: [x, z], groundAt, world }) {
  const object = new THREE.Group(), y = groundAt(x, z), wood = new THREE.MeshStandardMaterial({ color: 0x3a3128, roughness: 0.9 }), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, HIGH + 0.3, 10).translate(0, HIGH / 2 - 0.15, 0), wood), cap = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8).translate(0, HIGH + 0.02, 0), wood);
  const cloths = [createCloth(0x6b211a), createCloth(0xb8b29a, 0x3d4a3a)], flags = cloths.map(({ material }) => Object.assign(new THREE.Mesh(FLAG, material), { castShadow: true })); for (const f of flags) f.rotation.y = -0.5;
  pole.castShadow = true; object.add(pole, cap, ...flags); object.position.set(x, y, z); object.name = 'flag'; const solid = world.add(post(x, z, 0.06, y - 0.3, y + HIGH, { wood: true }));
  const LOW = 0.95, TOP = HIGH - 0.62, api = {
    object, solid, x, z,
    raise(k) { const [a, b] = [Math.min(1, k * 2), Math.max(0, k * 2 - 1)]; flags[0].visible = a < 1; flags[1].visible = b > 0; flags[0].position.y = TOP - (TOP - LOW) * a; flags[1].position.y = LOW + (TOP - LOW) * b; cloths[0].slack.value = 1 - 0.7 * a; cloths[1].slack.value = 0.3 + 0.7 * b; },
    update(t) { for (const c of cloths) c.time.value = t; },
    dispose() { world.remove(solid); object.removeFromParent(); object.traverse((m) => m.geometry?.dispose()); },
  };
  api.raise(0); return api;
}
