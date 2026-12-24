// The flash off somebody's scope as he lines up on you: one small wink, the only warning a sharpshooter gives.
import * as THREE from 'three';
import { DAY } from '../kit/light.js';

function star() {
  const c = document.createElement('canvas'), n = 128, g = c.getContext('2d'); c.width = c.height = n; g.translate(n / 2, n / 2); g.globalCompositeOperation = 'lighter';
  const glow = (r, a) => { const f = g.createRadialGradient(0, 0, 0, 0, 0, r); f.addColorStop(0, `rgba(255,246,226,${a})`); f.addColorStop(0.25, `rgba(255,232,190,${a * 0.35})`); f.addColorStop(1, 'rgba(255,220,170,0)'); g.fillStyle = f; g.fillRect(-n / 2, -n / 2, n, n); };
  glow(34, 0.55); glow(11, 1); for (const [turn, long, thin] of [[0.35, 1, 0.05], [1.92, 0.66, 0.04]]) { g.save(); g.rotate(turn); g.scale(1, thin); glow(n / 2 * long, 0.9); g.restore(); } // streaks, one longer than the other
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
let picture = null;
/** Follows one man's scope. update(inst or null, camera, dt, sure): sure, 0 to 1, how much he has you in view. */
export function createGlint() {
  const material = new THREE.SpriteMaterial({ map: (picture ??= star()), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0 }), object = new THREE.Sprite(material), to = new THREE.Vector3(); object.visible = false; object.renderOrder = 6; let k = 0, t = 0;
  return {
    object, get strength() { return k; },
    update(inst, camera, dt, sure = 1) {
      t += dt; const s = inst?.scope?.() ?? null; let want = 0, far = 0;
      if (s) { to.copy(camera.position).sub(s.pos); far = to.length(); to.divideScalar(far || 1); want = THREE.MathUtils.smoothstep(s.dir.dot(to), 0.985, 0.9994) * sure * THREE.MathUtils.smoothstep(far, 7, 16); object.position.copy(s.pos).addScaledVector(to, 0.12); }
      k += (want - k) * (1 - Math.exp(-dt * (want > k ? 12 : 16))); object.visible = k > 0.02; if (!object.visible) return;
      const shimmer = 0.8 + 0.2 * Math.sin(t * 5.3) * Math.sin(t * 3.1 + 1); material.opacity = Math.min(1, k * 1.15) * shimmer; material.color.setScalar(3 + 24 * Math.min(0.5, DAY.sky.value.g)); /* it has to outshine the sky behind him */ object.scale.setScalar(THREE.MathUtils.clamp(far * 0.026, 0.45, 1.7) * (0.55 + 0.45 * k * shimmer) * (camera.fov / 60));
    },
    dispose() { object.removeFromParent(); material.dispose(); },
  };
}
