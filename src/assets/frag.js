// The hand grenade: a steel ball with a fuse on top and a lever down its side.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** How big it is, m across the middle to the edge. */
export const FRAG = 0.037;
let shape = null, coat = null;
function build() {
  const paint = (g, color, dull = 0) => { const n = g.attributes.position.count, c = new Float32Array(n * 3), p = g.attributes.position; for (let i = 0; i < n; i++) { const k = 1 - dull * (0.5 + 0.5 * Math.sin(p.getX(i) * 410 + p.getY(i) * 530 + p.getZ(i) * 370)); c.set(color.map((v) => v * k), i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
  const olive = [0.085, 0.098, 0.05], steel = [0.3, 0.29, 0.27], r = FRAG;
  // The seam round its middle, and a band of yellow under the fuse
  const side = [[0, -r], [0.4 * r, -0.92 * r], [0.75 * r, -0.66 * r], [0.95 * r, -0.3 * r], [r, -0.06 * r], [0.965 * r, -0.03 * r], [0.965 * r, 0.03 * r], [r, 0.06 * r], [0.95 * r, 0.32 * r], [0.76 * r, 0.68 * r]], top = [[0.76 * r, 0.68 * r], [0.62 * r, 0.82 * r]], cap = [[0.62 * r, 0.82 * r], [0.38 * r, 0.96 * r], [0.38 * r, 1.12 * r]];
  const turned = (pts) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 28), bar = (w, h, d, x, y, tilt) => new THREE.BoxGeometry(w, h, d).rotateZ(tilt).translate(x, y, 0);
  return mergeGeometries([
    paint(turned(side), olive, 0.25), paint(turned(top), [0.5, 0.34, 0.05], 0.2), paint(turned(cap), olive, 0.2),
    paint(new THREE.CylinderGeometry(0.34 * r, 0.38 * r, 0.42 * r, 16).translate(0, 1.32 * r, 0), steel, 0.3), paint(bar(0.95 * r, 0.09 * r, 0.42 * r, 0.42 * r, 1.55 * r, -0.12), steel, 0.3), paint(bar(0.09 * r, 1.5 * r, 0.4 * r, 1.04 * r, 0.78 * r, 0.16), steel, 0.3),
  ].map((g) => g.toNonIndexed()));
}
export function fragMesh() {
  shape ??= build(); coat ??= new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.5 });
  const m = new THREE.Mesh(shape, coat); m.castShadow = true; return m;
}
