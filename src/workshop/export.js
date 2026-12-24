import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { SHADOW_ONLY } from '../kit/hardsurface.js';

/** GLB can't carry the wear shader, so base color, cavities and chipped edges are baked to vertex colors. */
export async function exportGLB(object, name) {
  const copy = object.clone(true), mats = new Map();
  copy.getObjectByName('light')?.removeFromParent(); // the full model goes out, not the light one used in play
  const casts = []; copy.traverse((m) => { if (m.material === SHADOW_ONLY) casts.push(m); }); casts.forEach((m) => m.removeFromParent());
  copy.position.set(0, 0, 0); copy.rotation.set(0, 0, 0);
  copy.traverse((m) => {
    if (!m.isMesh) return;
    m.visible = true;
    const src = m.material, w = src.userData.weather, g = m.geometry, out = new THREE.BufferGeometry();
    out.setAttribute('position', g.attributes.position); out.setAttribute('normal', g.attributes.normal);
    if (g.index) out.setIndex(g.index);
    if (w) {
      const b = g.attributes.aBake.array, n = b.length / 2, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const e = b[i * 2] * w.chips * 0.55, a = 0.35 + 0.65 * b[i * 2 + 1];
        ['r', 'g', 'b'].forEach((k, j) => { col[i * 3 + j] = THREE.MathUtils.lerp(src.color[k], w.under[k], e) * a; });
      }
      out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    if (!mats.has(src)) mats.set(src, new THREE.MeshStandardMaterial({ name: m.name.split('_').pop(), color: w ? 0xffffff : src.color, vertexColors: !!w, roughness: src.roughness, metalness: src.metalness, emissive: src.emissive, emissiveIntensity: 1 }));
    m.geometry = out; m.material = mats.get(src); m.userData = {};
  });
  const data = await new GLTFExporter().parseAsync(copy, { binary: true });
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'model/gltf-binary' })); a.download = `${name}.glb`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return data.byteLength;
}
