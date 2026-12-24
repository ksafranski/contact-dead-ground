// What the picture is drawn with: the renderer, the scene and its light, and how sharp it is drawn, which gives way before the frame rate does.
import * as THREE from 'three';
import '../kit/light.js';
import { useSurfaces } from '../kit/textures.js';
import { createStage } from './stage.js';
import { createPicture } from './picture.js';

const LEAST = 0.75; // the fewest drawn pixels to each of the page's
export function createScreen(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 0.03, 1500);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
  const stage = createStage(renderer, scene), picture = createPicture(renderer), sharp = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(sharp); picture.setScale(sharp); useSurfaces(renderer);
  // Trade resolution for a steady frame rate. Frames that miss the screen's rhythm come out uneven, which looks jumpy even when the average is high
  let ratio = sharp, pace = 1 / 60, sum = 0, count = 0, quick = 0;
  let ceiling = sharp, calm = 0, wait = 60; // ceiling: the most that has held up. Tried higher again after a wait, longer each time
  return {
    renderer, scene, camera, stage, picture, get ratio() { return ratio; },
    size(w, h) { renderer.setSize(w, h, false); picture.setSize(w, h); camera.aspect = w / h; },
    /** How often the screen refreshes, timed before there is anything to draw. Anything past 60 a second counts as 60. */
    async time() {
      const gaps = []; let last = 0, done = false;
      await Promise.race([new Promise((r) => setTimeout(r, 600)), (async () => { while (!done && gaps.length < 16) { const t = await new Promise(requestAnimationFrame); if (last) gaps.push(t - last); last = t; } })()]);
      done = true; if (gaps.length > 7) pace = THREE.MathUtils.clamp(gaps.sort((a, b) => a - b)[gaps.length >> 1] / 1000, 1 / 60, 1 / 30);
    },
    /** Once a frame. loading: something is being built, so this frame says nothing. fighting: no change for the better just now. */
    adapt(dt, { loading = false, fighting = false } = {}) {
      if (document.hidden || dt > 0.25 || loading) { sum = count = 0; return; }
      if ((calm += dt) > wait) { ceiling = sharp; calm = 0; wait *= 2; }
      sum += dt; if (++count < 40) return;
      const mean = sum / count; sum = count = 0; quick = mean < pace * 1.04 ? quick + 1 : 0;
      let next = ratio;
      if (mean > pace * 1.1) { next = Math.max(LEAST, Math.min(ratio - 0.125, Math.floor(ratio * Math.sqrt((pace * 0.95) / mean) * 8) / 8)); ceiling = next; calm = 0; } // straight to what should fit, not in steps
      else if (quick > 7 && !fighting) next = Math.min(ceiling, ratio + 0.25);
      if (next !== ratio) { ratio = next; quick = 0; picture.setScale(ratio); }
    },
    /** Draws these once, in view or not, along with everything else, so nothing has to be prepared in the middle of a fight. */
    async warm(...objects) {
      const culled = [], hidden = [], show = (o) => { if (o.isMesh && o.frustumCulled) { culled.push(o); o.frustumCulled = false; } if (!o.visible) { hidden.push(o); o.visible = true; } };
      const was = objects.map((o) => o.visible); for (const o of objects) o.visible = true;
      renderer.setRenderTarget(picture.target); const ready = renderer.compileAsync(scene, camera).catch(() => {}); renderer.setRenderTarget(null); await ready;
      for (const o of objects) o.traverse(show);
      picture.render(scene, camera);
      for (const o of culled) o.frustumCulled = true; for (const o of hidden) o.visible = false; objects.forEach((o, i) => { o.visible = was[i]; });
    },
  };
}
