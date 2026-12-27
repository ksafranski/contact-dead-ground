// What he leaves behind him: C4, with a receiver taped to it, the box in his hand that sets it off, and a mine.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { prism, box, turned, rod } from '../kit/hardsurface.js';

const PI = Math.PI, OLIVE = [0.085, 0.098, 0.05], TAN = [0.3, 0.25, 0.15], DARK = [0.022, 0.021, 0.02], TAPE = [0.05, 0.052, 0.048], STEEL = [0.26, 0.25, 0.23], YELLOW = [0.5, 0.34, 0.05];
const shapes = {}; let coat = null, lamp = null, bulb = null;
const part = (g, color, x = 0, y = 0, z = 0, turn = null) => { if (g.index) g = g.toNonIndexed(); if (turn) g.rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]); g.translate(x, y, z); const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(color, i * 3); const o = new THREE.BufferGeometry(); o.setAttribute('position', g.attributes.position); o.setAttribute('normal', g.attributes.normal); o.setAttribute('color', new THREE.BufferAttribute(c, 3)); return o; };
// Everything stands on y = 0, its top up
const BUILD = {
  /** Two blocks side by side, strapped, with the receiver on top. */
  c4: () => [
    ...[-1, 1].map((s) => part(box(0.05, 0.036, 0.2, { bevel: 0.004 }), OLIVE, s * 0.0262, 0.018, 0)), ...[-1, 1].map((s) => part(box(0.034, 0.0012, 0.05, { bevel: 0.0003 }), YELLOW, s * 0.0262, 0.0364, 0.064)),
    ...[-0.03, 0.03].map((z) => part(box(0.107, 0.0392, 0.017, { bevel: 0.0015 }), TAPE, 0, 0.0186, z)), part(box(0.05, 0.02, 0.072, { bevel: 0.0025 }), DARK, 0, 0.0465, -0.004), part(rod(0, 0.085, 0.0014, { bevel: 0.0003 }), DARK, 0.018, 0.054, 0.026, [-PI / 2 + 0.3, 0, 0]),
    part(rod(0, 0.05, 0.0018, { bevel: 0.0003 }), [0.3, 0.03, 0.02], -0.014, 0.047, 0.03), part(rod(0, 0.014, 0.0042, { bevel: 0.0006 }), STEEL, -0.014, 0.044, 0.074, [0.6, 0, 0]),
  ],
  /** A flat tin, with a plate on top that gives when it is stepped on. */
  mine: () => [
    part(turned([[0, 0], [0, 0.128], [0.006, 0.136], [0.03, 0.136], [0.037, 0.128], [0.041, 0.1], [0.041, 0]], { seg: 36, bevel: 0.002 }), OLIVE, 0, 0, 0, [-PI / 2, 0, 0]), part(turned([[0.041, 0.07], [0.053, 0.066], [0.056, 0.058], [0.056, 0]], { seg: 32, bevel: 0.0014 }), [0.065, 0.075, 0.04], 0, 0, 0, [-PI / 2, 0, 0]),
    ...Array.from({ length: 8 }, (_, i) => part(box(0.008, 0.005, 0.034, { bevel: 0.001 }), OLIVE, Math.sin((i * PI) / 4) * 0.108, 0.0415, Math.cos((i * PI) / 4) * 0.108, [0, (i * PI) / 4, 0])), part(turned([[0.056, 0.016], [0.062, 0.014], [0.062, 0]], { seg: 18, bevel: 0.0008 }), STEEL, 0, 0, 0, [-PI / 2, 0, 0]), part(box(0.05, 0.001, 0.012, { bevel: 0.0002 }), YELLOW, 0, 0.0566, 0.036),
  ],
  /** The size of a small radio, held in the fist, with a button under his thumb. */
  clicker: () => [part(box(0.034, 0.105, 0.026, { bevel: 0.004 }), DARK, 0, 0, 0), part(rod(0, 0.1, 0.0022, { bevel: 0.0004 }), DARK, 0.01, 0.05, 0, [-PI / 2, 0, 0]), part(rod(0, 0.006, 0.0072, { bevel: 0.001 }), [0.42, 0.03, 0.02], -0.004, 0.034, 0.012), part(prism([[-0.02, -0.03], [0.02, -0.03], [0.02, -0.012], [-0.02, -0.012]], 0.002, { axis: 'z', bevel: 0.0004 }), YELLOW, 0, 0, 0.0132)],
};
function made(kind) {
  shapes[kind] ??= mergeGeometries(BUILD[kind]()); coat ??= new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.62 });
  const m = new THREE.Mesh(shapes[kind], coat); m.castShadow = true; return m;
}
/** With a small red light on it, `userData.lamp`, to be blinked. */
export function chargeMesh() { const m = made('c4'); bulb ??= new THREE.SphereGeometry(0.0042, 10, 8); lamp ??= new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.35, 0.2) }); const l = new THREE.Mesh(bulb, lamp); l.position.set(0.012, 0.058, 0.012); m.add(l); m.userData.lamp = l; return m; }
export const mineMesh = () => made('mine');
export const clickerMesh = () => made('clicker');
