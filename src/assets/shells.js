// What the heavy weapons send off, as it is seen in the air or standing about beside them: a rocket, a mortar bomb, a howitzer's shell, a machine gun's rounds. They point along +z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const OLIVE = [0.052, 0.062, 0.026], STEEL = [0.3, 0.29, 0.27], DARK = [0.045, 0.043, 0.04], BRASS = [0.47, 0.31, 0.1], BAND = [0.42, 0.27, 0.04], COPPER = [0.36, 0.13, 0.055];
/** Something turned, from [along, radius, color]: each length has the color of the point it starts at. */
function turned(points, seg = 18) {
  return points.slice(1).map(([z1, r1], i) => { const [z0, r0, color] = points[i], g = new THREE.CylinderGeometry(Math.max(r1, 1e-4), Math.max(r0, 1e-4), z1 - z0 || 1e-4, seg, 1, true).translate(0, (z0 + z1) / 2, 0).rotateX(Math.PI / 2); return tint(g, color); });
}
function tint(g, color) { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(color, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); return g; }
const fins = (n, z, long, r0, r1, color) => Array.from({ length: n }, (_, i) => tint(new THREE.BoxGeometry(0.0022, r1 - r0, long).translate(0, (r0 + r1) / 2, z).rotateZ((i / n) * Math.PI * 2), color));
const MAKE = {
  rocket: () => [...turned([[-0.42, 0.012, DARK], [-0.4, 0.0165, STEEL], [-0.02, 0.0165, STEEL], [0, 0.0205, OLIVE], [0.034, 0.0415, OLIVE], [0.056, 0.0438, BRASS], [0.064, 0.0438, OLIVE], [0.112, 0.0428, OLIVE], [0.172, 0.031, OLIVE], [0.216, 0.0192, STEEL], [0.24, 0.0152, STEEL], [0.262, 0.0056, STEEL], [0.264, 0]]), ...fins(4, -0.35, 0.09, 0.014, 0.075, DARK)],
  bomb: () => [...turned([[-0.21, 0.01, DARK], [-0.205, 0.0155, DARK], [-0.1, 0.0155, OLIVE], [-0.03, 0.036, OLIVE], [0.0, 0.0405, BAND], [0.012, 0.0405, OLIVE], [0.06, 0.038, OLIVE], [0.115, 0.022, STEEL], [0.14, 0.0165, STEEL], [0.158, 0.006, STEEL], [0.16, 0]]), ...fins(8, -0.175, 0.06, 0.014, 0.039, DARK)],
  shell: () => turned([[-0.22, 0, DARK], [-0.22, 0.056, OLIVE], [-0.17, 0.061, BRASS], [-0.15, 0.061, OLIVE], [0.05, 0.061, BAND], [0.064, 0.061, OLIVE], [0.16, 0.047, OLIVE], [0.24, 0.023, STEEL], [0.275, 0.01, STEEL], [0.28, 0]], 22),
  /** A shell with the case it is fired from, as they lie ready. */
  round: () => [...turned([[-0.62, 0, BRASS], [-0.62, 0.071, BRASS], [-0.605, 0.071, BRASS], [-0.6, 0.066, BRASS], [-0.22, 0.062, BRASS], [-0.2, 0.061, OLIVE], [0.05, 0.061, BAND], [0.064, 0.061, OLIVE], [0.16, 0.047, OLIVE], [0.24, 0.023, STEEL], [0.275, 0.01, STEEL], [0.28, 0]], 18)],
  /** One round of a machine gun's belt, with the clip that holds it to the next; and what is left of it. */
  cartridge: () => [...turned([[-0.062, 0, BRASS], [-0.062, 0.0102, BRASS], [-0.056, 0.0102, BRASS], [-0.055, 0.0088, BRASS], [-0.052, 0.0101, BRASS], [0.02, 0.0094, BRASS], [0.03, 0.0068, BRASS], [0.04, 0.0066, COPPER], [0.054, 0.0058, COPPER], [0.076, 0.0008, COPPER], [0.077, 0]], 9), ...turned([[-0.03, 0.0112, DARK], [-0.006, 0.0112, DARK]], 9), tint(new THREE.BoxGeometry(0.02, 0.003, 0.02).translate(0.011, 0.0095, -0.018), DARK)],
  brass: () => turned([[-0.05, 0, BRASS], [-0.05, 0.0102, BRASS], [-0.044, 0.0102, BRASS], [-0.043, 0.0088, BRASS], [-0.04, 0.0101, BRASS], [0.032, 0.0094, BRASS], [0.042, 0.0068, BRASS], [0.05, 0.0066, DARK], [0.049, 0]], 8),
  case: () => turned([[-0.2, 0, BRASS], [-0.2, 0.071, BRASS], [-0.185, 0.071, BRASS], [-0.18, 0.066, BRASS], [0.2, 0.062, DARK], [0.198, 0.056, DARK], [-0.17, 0.056, DARK], [-0.17, 0, DARK]], 16),
};
const made = {}; let paint = null;
export const shellShape = (kind) => (made[kind] ??= mergeGeometries(MAKE[kind]()));
export const shellPaint = () => (paint ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.35, side: THREE.DoubleSide }));
export function shellMesh(kind) { const m = new THREE.Mesh(shellShape(kind), shellPaint()); m.castShadow = true; return m; }
