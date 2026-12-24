// What the picture is drawn with: the renderer, the scene and its light, and how sharp it is drawn, which gives way before the frame rate does.
import * as THREE from 'three';
import '../kit/light.js';
import { useSurfaces } from '../kit/textures.js';
import { createStage } from './stage.js';
import { createPicture } from './picture.js';

const LEAST = 0.75, MOST = 4.7e6, START = 3.2e6; // the fewest drawn pixels to each of the page's, the most there ever are in all, and how many until gauge() has been called
const HEAVY = 1.25, FILL = 0.82; // how much more there may be to draw in the thick of a fight than at the start, which looks out over the whole map, and how much of a frame that may take

/** How long the graphics card takes over what is drawn between start() and stop(), as it says itself some frames later. Null where the browser won't tell. */
function createClock(gl) {
  const X = gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (!X) return null; const out = [], spare = []; let on = null;
  return {
    start() { if (out.length > 5) return; on = spare.pop() ?? gl.createQuery(); gl.beginQuery(X.TIME_ELAPSED_EXT, on); }, stop() { if (!on) return; gl.endQuery(X.TIME_ELAPSED_EXT); out.push(on); on = null; },
    /** Seconds, or null if there is nothing new. */
    read() {
      let t = null; const off = gl.getParameter(X.GPU_DISJOINT_EXT);
      while (out.length && gl.getQueryParameter(out[0], gl.QUERY_RESULT_AVAILABLE)) { const q = out.shift(); t = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e9; spare.push(q); } return off ? null : t;
    },
  };
}

export function createScreen(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 0.03, 1500);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
  const stage = createStage(renderer, scene), picture = createPicture(renderer), sharp = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(sharp); useSurfaces(renderer); const clock = createClock(renderer.getContext()), { render } = picture;
  if (clock) picture.render = (...of) => { clock.start(); render(...of); clock.stop(); };
  // How sharp the picture is gives way before the frame rate does. Frames that miss the screen's rhythm come out uneven, which looks jumpy even when the average is high.
  // What the card can do is found out beforehand, working flat out (gauge). In play its clock says little about that: with time to spare it runs slower to save power, and the time looks full whatever is drawn.
  // It does tell whose fault a late frame is, though. If it was the card's, the picture gives way a little, and comes back when all has been well for a while
  let ratio = 0, most = sharp, pace = 1 / 60, load = 0, since = 0, strikes = 0, calm = 0, wait = 8, raised = false, held = false, page = 1; // wait: seconds of calm before it is made sharper; longer each time that turns out to have been too soon
  const at = (n) => Math.min(sharp, Math.max(LEAST, Math.sqrt(n / Math.max(page, 1)))); // so many pixels in all
  const draws = (r) => { ratio = r; since = 0; picture.setScale(ratio, most); };
  return {
    renderer, scene, camera, stage, picture, get ratio() { return ratio; }, /** How much of a frame's time the graphics card is at work. */ get load() { return load; }, /** Stays as sharp as this, whatever happens: for measuring. */ hold(r) { held = true; draws(r); },
    size(w, h) {
      page = w * h; const was = most; most = at(MOST); renderer.setSize(w, h, false); picture.setSize(w, h); camera.aspect = w / h;
      draws(ratio ? Math.min(most, Math.max(LEAST, was === most ? ratio : at(START))) : at(START));
    },
    /** Finds out how sharp the picture can be. draw(): draws a frame, of the start of a fight. Takes a fifth of a second or so. */
    gauge(draw) {
      if (held || document.hidden) return null; const gl = renderer.getContext(), one = new Uint8Array(4), done = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one), full = at(MOST), low = Math.max(LEAST, full * 0.75); most = full;
      const time = (r, n) => { draws(r); draw(); draw(); done(); const t = performance.now(); for (let i = 0; i < n; i++) draw(); done(); return (performance.now() - t) / n / 1000; };
      time(full, 4); const a = time(full, 6), b = time(low, 6), each = (a - b) / Math.max(full ** 2 - low ** 2, 0.01), rest = a - each * full ** 2, left = (pace * FILL) / HEAVY - rest; // what a frame costs whatever its size, and what each pixel adds
      const fits = a * HEAVY < pace * FILL || each <= 0 ? full : Math.min(full, Math.max(LEAST, Math.sqrt(Math.max(0, left) / each))); most = fits; strikes = calm = 0; wait = 8; draws(fits); return { a, b, fits };
    },
    /** How often the screen refreshes, timed before there is anything to draw. Anything past 60 a second counts as 60. */
    async time() {
      const gaps = []; let last = 0, done = false;
      await Promise.race([new Promise((r) => setTimeout(r, 600)), (async () => { while (!done && gaps.length < 16) { const t = await new Promise(requestAnimationFrame); if (last) gaps.push(t - last); last = t; } })()]);
      done = true; if (gaps.length > 7) pace = THREE.MathUtils.clamp(gaps.sort((a, b) => a - b)[gaps.length >> 1] / 1000, 1 / 60, 1 / 30);
    },
    /** Once a frame. loading: something is being built, so this frame says nothing. */
    adapt(dt, { loading = false } = {}) {
      const busy = clock?.read(); if (busy) load += (busy / pace - load) * 0.2; if (held) return;
      if (document.hidden || dt > 0.25 || loading) { strikes = 0; return; }
      since += dt; calm += dt; strikes *= Math.exp(-dt / 1.2);
      if (dt > pace * 1.45 && (!clock || load > 0.9)) { strikes++; calm = Math.min(calm, wait - 2); }
      if (strikes > 1.7 && since > 0.25 && ratio > LEAST) { if (raised && since < 4) wait = Math.min(wait * 2, 120); raised = false; draws(Math.max(LEAST, ratio * 0.93)); strikes = calm = 0; }
      else if (calm > wait && ratio < most) { draws(Math.min(most, ratio * 1.03)); raised = true; calm = wait - 1.5; }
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
