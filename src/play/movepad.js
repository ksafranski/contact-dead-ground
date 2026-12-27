// Circular movement control: direction from the centre steers, distance sets the speed.
// Up on the pad is always away from the camera.
import * as THREE from 'three';

const NAMES = [[0.06, 'Standing'], [2.2, 'Walk'], [4, 'Jog'], [Infinity, 'Run']], DEAD = 0.1;

export function createMovePad(box, camera, { onReturn, onFire, onCheck = () => {}, onGrenade = () => {}, onWeapon = () => {}, onCrouch = () => {}, onCharge = () => {} }) {
  let divert = null, gait = null, dragging = false, keep = false, stick = null, sticks = false; // stick: a controller's, as [right, up]
  const dir = new THREE.Vector2(); // world-space input, length 0..1
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const knob = el('i', { className: 'knob' }), walk = el('i', { className: 'ring' }), needle = el('i', { className: 'facing' });
  const pad = el('div', { className: 'pad', tabIndex: 0 }, walk, needle, knob);
  pad.setAttribute('role', 'application');
  pad.setAttribute('aria-label', 'Movement pad. Drag to steer; further from the centre is faster. Arrow keys or W, A, S and D also move, Shift runs, Space jumps, C crouches, F fires, E hits with the gun, G throws a grenade, X tosses C4 and T sets it off, B lays a mine, Q changes weapon or picks one up, 1 to 3 pick one he carries. Click the scene to aim with the mouse.');
  const speed = el('output'), name = el('span');
  const toggle = (group, v) => [...group.children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === v));
  const facing = el('div', { className: 'seg', role: 'group', ariaLabel: 'Facing' });
  let face = 'turn';
  for (const [v, text, title] of [['turn', 'Turn', 'Turns to face the way it is going'], ['strafe', 'Strafe', 'Keeps facing the same way, so you can test side steps and backing up']]) {
    const b = el('button', { textContent: text, title, onclick: () => { face = v; toggle(facing, v); if (gait) gait.facing = v; } }); b.dataset.v = v; facing.append(b);
  }
  toggle(facing, face);
  const hold = el('button', { textContent: 'Keep moving', title: 'Carry on after you let go, so you can move the camera', onclick: () => { keep = !keep; hold.setAttribute('aria-pressed', keep); if (!keep) stop(); } });
  hold.setAttribute('aria-pressed', false);
  const back = el('button', { textContent: 'Return to start', onclick: () => { stop(); onReturn(); } });
  const leap = el('button', { className: 'jump', textContent: 'Jump', title: 'Space bar', onclick: () => jump() }), low = el('button', { className: 'jump', textContent: 'Crouch', title: 'C key', onclick: () => onCrouch() });
  const shoot = el('button', { className: 'jump', textContent: 'Fire', title: 'F key, or click the mouse while aiming' });
  shoot.onpointerdown = (e) => { if (!e.button) { shoot.setPointerCapture(e.pointerId); onFire(true); } };
  shoot.onpointerup = shoot.onpointercancel = shoot.onlostpointercapture = () => onFire(false);
  const check = el('button', { className: 'jump', textContent: 'Hit with gun', title: 'E key', onclick: () => onCheck() }), lob = el('button', { className: 'jump', textContent: 'Grenade', title: 'G key', onclick: () => onGrenade() }), extras = [['C4', 'X key', 'c4'], ['Set it off', 'T key', 'blow'], ['Mine', 'B key', 'mine']].map(([textContent, title, what]) => el('button', { className: 'jump', textContent, title, onclick: () => onCharge(what) }));
  const note = el('p', { className: 'note' });
  box.append(el('div', { className: 'movehead' }, name, speed), pad, note, el('div', { className: 'seg pair' }, leap, shoot), el('div', { className: 'seg pair' }, check, lob), el('div', { className: 'seg pair' }, low, extras[2]), el('div', { className: 'seg pair' }, extras[0], extras[1]), facing, hold, back);

  const yaw = () => { const f = camera.getWorldDirection(new THREE.Vector3()); return Math.atan2(f.x, f.z); };
  const apply = () => { if (divert) return; const n = dir.length(); const k = n < DEAD ? 0 : (n - DEAD) / (1 - DEAD) / n; gait?.go(dir.x * k * gait.max, dir.y * k * gait.max); };
  // Pad right/up -> world, turned by the camera
  const steer = (right, up) => {
    if (divert) { dir.set(0, 0); return divert.push(right, up); } const n = Math.hypot(right, up), k = n > 1 ? 1 / n : 1, a = yaw(), s = Math.sin(a), c = Math.cos(a);
    dir.set((s * up - c * right) * k, (c * up + s * right) * k); apply();
  };
  const stop = () => { dir.set(0, 0); divert?.push(0, 0); apply(); };
  const fromPointer = (e) => { const r = pad.getBoundingClientRect(), R = r.width / 2 - 14; steer((e.clientX - r.left - r.width / 2) / R, -(e.clientY - r.top - r.height / 2) / R); };
  pad.onpointerdown = (e) => { if (e.button) return; pad.setPointerCapture(e.pointerId); dragging = true; fromPointer(e); };
  pad.onpointermove = (e) => dragging && fromPointer(e);
  pad.onpointerup = pad.onpointercancel = pad.onlostpointercapture = () => { if (!dragging) return; dragging = false; if (!keep) stop(); };

  // Keyboard, from anywhere on the page: arrows or W, A, S and D move, Shift runs, Space jumps
  const held = new Set(), WASD = { w: 'ArrowUp', a: 'ArrowLeft', s: 'ArrowDown', d: 'ArrowRight' }, way = (e) => (/^Arrow(Up|Down|Left|Right)$/.test(e.key) ? e.key : WASD[e.key.toLowerCase()]); let fast = false;
  const jump = () => (divert ? divert.jump() : gait?.jump());
  const keys = () => {
    const step = fast ? 1 : 0.42, x = held.has('ArrowRight') - held.has('ArrowLeft'), y = held.has('ArrowUp') - held.has('ArrowDown'), n = Math.hypot(x, y);
    if (divert?.keys && (n || !keep)) { dir.set(0, 0); return divert.keys(x, y); } if (n) steer((x / n) * step, (y / n) * step); else if (!keep) stop();
  };
  const release = () => { onFire(false); if (held.size) { held.clear(); if (!keep) stop(); } fast = false; };
  // Leave keys alone while a field is being edited, or a button was reached with Tab
  const busy = (e) => e.target.closest?.('input, select, textarea, [contenteditable]') || (e.key === ' ' && e.target.closest?.('button'));
  window.addEventListener('keydown', (e) => {
    fast = e.shiftKey;
    if (!gait || e.metaKey || e.ctrlKey || e.altKey || busy(e)) return;
    if (e.key === ' ') { e.preventDefault(); if (!e.repeat) jump(); }
    const to = way(e); if (to) { e.preventDefault(); if (!e.repeat) { held.add(to); keys(); } }
    if (e.key === 'Shift' && held.size) keys();
    if (e.key.toLowerCase() === 'f' && !e.repeat) onFire(true);
    if (e.key.toLowerCase() === 'e' && !e.repeat) onCheck(); if (e.key.toLowerCase() === 'g' && !e.repeat) onGrenade(); const what = { x: 'c4', t: 'blow', b: 'mine' }[e.key.toLowerCase()]; if (what && !e.repeat) onCharge(what);
    if (e.key.toLowerCase() === 'c' && !e.repeat) onCrouch(); if (e.key.toLowerCase() === 'q' && !e.repeat) onWeapon(1); if (/^[1-3]$/.test(e.key) && !e.repeat) onWeapon(e.key - 1, true);
  });
  window.addEventListener('keyup', (e) => { if (e.key.toLowerCase() === 'f') onFire(false); fast = e.shiftKey; if (held.delete(way(e)) || (e.key === 'Shift' && held.size)) keys(); });
  window.addEventListener('blur', release);
  // Clicking a button or slider shouldn't leave it holding on to Space and the arrows
  window.addEventListener('pointerup', () => setTimeout(() => { const a = document.activeElement; if (a?.matches?.('button, input[type=range]')) a.blur(); }));

  return {
    attach(g) { held.clear(); stop(); gait = g ?? null; box.hidden = !g; if (g) { g.facing = face; walk.style.setProperty('--r', DEAD + (1 - DEAD) * (2.2 / g.max)); } },
    stop, jump,
    /** While there is something else to steer, { push(right, up), jump() }, that gets it all and he stands still. With keys(right, up) as well, each -1, 0 or 1, it gets the keys as they are. null: he walks again. */
    set divert(d) { if (d === divert) return; divert?.push(0, 0); divert = d; dir.set(0, 0); if (gait) gait.go(0, 0); if (held.size) keys(); }, get divert() { return divert; },
    /** A controller's stick: right and up, length 0 to 1. Zero lets go. */
    push(right, up) { if (right || up) { stick = [right, up]; steer(right, up); } else if (stick) { stick = null; if (!keep) stop(); } },
    /** What the controller calls its buttons, or false to describe the keys. */
    set sticks(v) { sticks = v; }, get sticks() { return sticks; },
    /** Asked for more than a walk. */
    hurrying: () => dir.length() > 0.7,
    update() {
      if (!gait) return;
      if (stick && !dragging) steer(...stick); else if (held.size && !dragging) keys(); // keep to the camera if it turns meanwhile
      const a = yaw(), s = Math.sin(a), c = Math.cos(a);
      knob.style.transform = `translate(calc(-50% + ${(s * dir.y - c * dir.x) * 56}px), calc(-50% - ${(s * dir.x + c * dir.y) * 56}px))`;
      needle.style.transform = `rotate(${a - gait.heading}rad)`;
      speed.textContent = `${gait.speed.toFixed(1)} m/s`; const j = gait.lastJump; note.textContent = j ? `Last jump ${j.distance.toFixed(1)} m long, ${j.height.toFixed(1)} m high` : sticks ? `Left stick moves, right stick aims, ${sticks.r2} fires, ${sticks.l1} picks grenade, C4 or mine and ${sticks.l2} uses it, ${sticks[sticks.hit]} hits with the gun, ${sticks[sticks.duck]} crouches, ${sticks.r1} changes weapon` : 'Arrows or WASD move, Shift runs, Space jumps, C crouches, click fires, E hits with the gun, G throws a grenade, X tosses C4 and T sets it off, B lays a mine, Q changes weapon';
      name.textContent = gait.airborne ? 'Jump' : NAMES.find(([v]) => gait.speed < v)[1];
    },
  };
}
