// The playing camera: through his eyes, or a little above and behind him. The mouse turns it, and he aims where it looks.
import * as THREE from 'three';
import { clamp } from '../kit/noise.js';

const TURN = 0.0021, LOW = -0.62, HIGH = 0.5, DEEP = -0.95, STEEP = 0.95; // radians per pixel of mouse; how far down and up it looks, from behind and through his eyes
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * reach(from, dir, far): how far a ray gets before the scenery stops it. onFire(on): the mouse button.
 * Browsers that refuse to hold the mouse still work: he aims with ordinary movement, and turns on while the pointer is at the edge.
 */
export function createChase({ camera, canvas, groundAt, reach, onFire, onSteady = () => {} }) {
  // waver: how far his hold on the scope has drifted, radians left and up
  const c = { on: false, eyes: false, slow: 1, held: false, waver: [0, 0], yaw: Math.PI, pitch: -0.1, look: new THREE.Vector3(0, 0, -1), far: 3.5 };
  const at = new THREE.Vector3(), pivot = new THREE.Vector3(), side = new THREE.Vector3(), back = new THREE.Vector3();
  let idle = 9, seated = 0, fresh = true, room = 3.5, loose = false, edge = 0, mouse = false, goal = null, own = 0, pace = 0; // mouse: it is the mouse that aims, not a controller. goal: where the view is swinging round to by itself. own: how much the player has looked about meanwhile
  const tip = (by) => { c.pitch = clamp(c.pitch + by, c.eyes ? DEEP : LOW, c.eyes ? STEEP : HIGH); };
  /** Swings the view round, easing in and out. A player who looks elsewhere has it back at once. */
  const swing = (dt) => { if (goal === null) return; const off = wrap(goal - c.yaw); if (own > 0.15 || Math.abs(off) < 0.01) { goal = null; return; } pace = Math.min(1, pace + dt * 2); c.yaw = wrap(c.yaw + clamp(off * 3.5, -2.6, 2.6) * pace * dt); c.pitch += (-0.03 - c.pitch) * (1 - Math.exp(-dt * 2.5 * pace)); };
  const hold = (on) => { c.held = mouse = on; if (!on) { loose = false; edge = 0; onFire(false); onSteady(false); } document.body.classList.toggle('aiming', on); };
  const release = () => { if (document.pointerLockElement) document.exitPointerLock(); hold(false); };

  /** Takes hold of the mouse. Only does so while the browser is dealing with a click or a key. */
  function grab() {
    const free = () => { if (c.on && !document.pointerLockElement) { loose = true; hold(true); } };
    try { const p = canvas.requestPointerLock?.(); if (p?.catch) p.catch(free); else if (!canvas.requestPointerLock) free(); } catch { free(); }
  }
  canvas.addEventListener('mousedown', (e) => {
    if (c.on && mouse && e.button === 2) return onSteady(true);
    if (!c.on || e.button) return;
    if (mouse) return onFire(true);
    grab(); // the first click takes hold of the mouse; after that, clicks fire
  });
  window.addEventListener('mouseup', (e) => { if (!e.button) onFire(false); if (e.button === 2) onSteady(false); });
  canvas.addEventListener('contextmenu', (e) => { if (c.on) e.preventDefault(); });
  document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement === canvas) { loose = false; hold(true); } else if (!loose) hold(false); });
  document.addEventListener('mousemove', (e) => {
    if (!c.on || !mouse || (loose && e.target !== canvas)) { edge = 0; return; }
    idle = 0; own += (Math.abs(e.movementX) + Math.abs(e.movementY)) * TURN; c.yaw = wrap(c.yaw - clamp(e.movementX, -250, 250) * TURN * c.slow); tip(-clamp(e.movementY, -250, 250) * TURN * c.slow);
    if (loose) { const x = (e.clientX / innerWidth) * 2 - 1; edge = Math.sign(x) * clamp((Math.abs(x) - 0.55) / 0.3); }
  });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && loose) hold(false); });
  window.addEventListener('blur', () => { edge = 0; onFire(false); });
  canvas.addEventListener('wheel', (e) => { if (c.on) c.far = clamp(c.far * Math.exp(e.deltaY * 0.001), 2.4, 7); }, { passive: true });

  return Object.assign(c, {
    release, grab,
    /** A controller takes over the aim, and turns it by yaw and pitch (radians). */
    take() { if (!c.on || c.held) return; c.held = true; document.body.classList.add('aiming'); },
    turn(yaw, pitch) { if (!c.on) return; edge = 0; idle = 0; own += Math.abs(yaw) + Math.abs(pitch); c.yaw = wrap(c.yaw + yaw); tip(pitch); },
    set(on) { c.on = on; if (!on) release(); fresh = true; },
    /** Straight behind him, as at the start. */
    behind(yaw) { goal = null; c.yaw = yaw; c.pitch = c.eyes ? 0 : -0.1; fresh = true; },
    /** Round to a heading, in a second or so. */
    face(yaw) { goal = yaw; own = pace = 0; },
    /** In a jeep, he looks where it goes: round with it as it turns, and back to the front when he hasn't looked about for a moment. turned: how far it has just come round and tipped, { yaw, pitch, fresh (he has just got in) }. */
    trail(dt, heading, turned, speed) {
      idle += dt; if (turned.fresh) { turned.fresh = false; c.face(heading); } if (goal !== null) goal = wrap(goal + turned.yaw); c.yaw = wrap(c.yaw + turned.yaw); tip(turned.pitch * (c.eyes ? 0.85 : 0.5)); if (idle < 0.9 || speed < 1.5) return;
      const k = 1 - Math.exp(-dt * 2.2 * clamp((idle - 0.9) * 1.5) * clamp(speed / 6)); c.yaw = wrap(c.yaw + wrap(heading - c.yaw) * k); c.pitch += ((c.eyes ? -0.12 : -0.17) - c.pitch) * k * 0.6;
    },
    /** Through his eyes, from a point in the world. jar: how far the last shot threw his head back. lean: tilt of the head, radians. */
    see(dt, from, jar, lean) {
      if (edge) c.yaw = wrap(c.yaw - edge * 2 * dt); swing(dt);
      const p = c.pitch + c.waver[1], a = c.yaw + c.waver[0], k = Math.cos(p); c.look.set(Math.sin(a) * k, Math.sin(p), Math.cos(a) * k);
      camera.position.copy(from); camera.rotation.set(p + jar * 0.012, a + Math.PI, lean, 'YXZ'); camera.updateMatrixWorld(); fresh = true;
    },
    /** height: how tall he is. gait: which way he faces and how fast he goes. In a vehicle (gait.seat) it stands farther off, and higher. */
    update(dt, position, height, gait) {
      seated += ((gait.seat ? 1 : 0) - seated) * (1 - Math.exp(-dt * 4)); if (seated < 1e-3) seated = 0; const far = c.far + 3 * seated;
      if (edge) c.yaw = wrap(c.yaw - edge * 2 * dt); swing(dt);
      // With the mouse free, it drifts round behind him as he walks (not when he is coming toward it)
      if (!c.held && !gait.seat && gait.speed > 0.4) { const off = wrap(gait.heading - c.yaw); if (Math.abs(off) < 2.3) c.yaw = wrap(c.yaw + clamp(off * 1.5, -0.9, 0.9) * dt); }
      if (fresh) at.copy(position);
      at.x = position.x; at.z = position.z; at.y += (position.y - at.y) * (1 - Math.exp(-dt * (gait.airborne ? 5 : 9)));
      const s = Math.sin(c.yaw), k = Math.cos(c.yaw), p = Math.cos(c.pitch);
      c.look.set(s * p, Math.sin(c.pitch), k * p); side.set(-k, 0, s);
      pivot.copy(at).setY(at.y + height * (0.93 - 0.05 * seated));
      // Out over the shoulder, then back; closer in where a rock or a slope is in the way
      const out = Math.min(0.62, reach(pivot, side, 0.8) - 0.18); pivot.addScaledVector(side, Math.max(0, out) * (1 - 0.45 * seated));
      const open = Math.min(far, reach(pivot, back.copy(c.look).negate(), far + 0.3) - 0.3);
      room += (Math.max(0.7, open) - room) * (fresh ? 1 : 1 - Math.exp(-dt * (open < room ? 18 : 4)));
      camera.position.copy(pivot).addScaledVector(c.look, -room); camera.position.y += 0.12;
      camera.position.y = Math.max(camera.position.y, groundAt(camera.position.x, camera.position.z) + 0.3);
      camera.lookAt(camera.position.x + c.look.x, camera.position.y + c.look.y, camera.position.z + c.look.z);
      camera.updateMatrixWorld(); fresh = false;
    },
    /** How far ahead of the camera he is, so the sight ignores what is behind him. */
    get lead() { return c.eyes ? 0.15 : room; },
  });
}
