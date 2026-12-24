// Game controllers. Buttons go by position, except A and B, which trade places between makes: A always hits with the gun and B always jumps.
import { clamp } from '../kit/noise.js';

const REST = 0.14, PULL = 0.35; // how far a stick or trigger moves before it counts
const TURN = 2.7, TILT = 1.5, STEADY = 0.45, EASE = 16, STOP = 32; // fastest aim, rad/s sideways and up/down; share of that while steadying; how quickly it builds, and how quickly it stops: at once, or he slides past what he is aiming at
const JOG = 0.66; // stick all the way over, as a share of top speed. Sprinting is 1

/** Button order when the browser recognises the controller, and the usual order when it doesn't. */
const KNOWN = { jump: 0, check: 1, run: 2, swap: 3, prev: 4, next: 5, grenade: 6, fire: 7, help: 8, restart: 9, sprint: 10, steady: 11, up: 12, view: 13, left: 14, right: 15 };
const RAW = { jump: 1, check: 0, run: 4, swap: 3, prev: 6, next: 7, grenade: 8, fire: 9, help: 10, restart: 11, sprint: 13, steady: 14 };
/** On these A is the bottom button and B the right one. */
const XBOX = /xbox|xinput|045e/i;
const HAT = ['up', 'up', 'right', 'view', 'view', 'view', 'left', 'left']; // eight directions, clockwise from up

/** Takes out the slack around the middle, evenly in every direction. curve > 1 gives finer control near the middle. */
function stick(x, y, curve = 1) { const n = Math.hypot(x, y); if (n < REST) return [0, 0]; const k = clamp((n - REST) / (0.95 - REST)) ** curve / n; return [x * k, y * k]; }

/**
 * on: { move(right, up, hurry), look(yaw, pitch), take(), steady(on), fire(on), check(), grenade(), jump(), weapon(+1/-1, or which of the guns he carries, true), restart(), help(), view(), connected(name), gone() }
 * slow(): share of full aiming speed, for easing off on a target.
 */
/** menu(): is there a menu up? Then the left stick and the D-pad move about it, A picks and B goes back: on.nav(right, down), on.pick(), on.back(). */
export function createGamepad({ on, slow = () => 1, menu = () => false }) {
  let pushed = 0, id = null, was = {}, vx = 0, vy = 0, sprint = false, firing = false, steady = false, moving = false, settled = new Set(), current = null;
  const list = () => [...(navigator.getGamepads?.() ?? [])].filter((p) => p?.connected && (p.buttons.length > 3 && p.axes.length > 1));
  const quiet = () => { if (firing) on.fire(false); if (steady) on.steady(false); if (moving) on.move(0, 0, false); firing = steady = moving = sprint = false; vx = vy = 0; was = {}; };
  window.addEventListener('blur', quiet);

  function read(p) {
    // Some axes rest at one end until touched. Each is ignored until it has been seen near the middle
    const axis = (i) => { const v = p.axes[i] ?? 0; if (Math.abs(v) < 0.3) settled.add(i); return settled.has(i) ? v : 0; };
    const known = p.mapping === 'standard', map = !known ? RAW : XBOX.test(p.id) ? { ...KNOWN, jump: KNOWN.check, check: KNOWN.jump } : KNOWN, value = (k) => p.buttons[map[k]]?.value ?? 0, down = {};
    for (const k in map) down[k] = value(k) > PULL || !!p.buttons[map[k]]?.pressed;
    if (!known && p.axes.length > 9 && Math.abs(p.axes[9]) <= 1.01) down[HAT[Math.round(((p.axes[9] + 1) * 7) / 2) % 8]] = true;
    return { down, move: stick(axis(0), axis(1)), look: known || p.axes.length < 6 ? stick(axis(2), axis(3), 1.8) : stick(axis(2), axis(5), 1.8) };
  }

  return {
    get active() { return id !== null; },
    /** Steadying the aim is over, until the stick is clicked again. */
    relax() { steady = false; },
    /** A short buzz, on controllers that can. */
    buzz(strength, ms) { try { current?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.7 })?.catch?.(() => {}); } catch { /* not supported */ } },
    update(dt) {
      const all = list(), p = all.find((q) => `${q.index}${q.id}` === id) ?? all[0]; current = p ?? null;
      if (!p) { if (id !== null) { id = null; quiet(); on.gone(); } return; }
      if (`${p.index}${p.id}` !== id) { id = `${p.index}${p.id}`; quiet(); settled = new Set(); on.connected(p.id); was = read(p).down; } // the press that woke it isn't an order
      const { down, move: [mx, my], look: [lx, ly] } = read(p), hit = (k) => down[k] && !was[k];
      if (menu()) {
        if (moving || firing) quiet(); const x = Math.abs(mx) > 0.55 ? Math.sign(mx) : 0, y = Math.abs(my) > 0.55 ? Math.sign(my) : 0; pushed -= dt; if (!x && !y) pushed = 0;
        const dx = hit('right') - hit('left') || (pushed <= 0 ? x : 0), dy = hit('view') - hit('up') || (pushed <= 0 ? y : 0); if (dx || dy) { on.nav(dx, dy); if (x || y) pushed = 0.28; }
        if (hit('check')) on.pick(); if (hit('jump')) on.back(); if (hit('restart')) on.back(true); was = down; vx = vy = 0; return;
      }
      const m = Math.hypot(mx, my);
      if (hit('sprint')) sprint = !sprint; if (m < 0.5) sprint = false;
      if (m > 0) { const hurry = sprint || down.run, k = hurry ? 1 / m : JOG; on.move(mx * k, -my * k, hurry); } else if (moving) on.move(0, 0, false);
      moving = m > 0;
      if (hit('steady')) on.steady(steady = !steady);
      const pace = (steady ? STEADY : 1) * slow(), ease = (v, to) => v + (to - v) * (1 - Math.exp(-dt * (Math.abs(to) < Math.abs(v) || to * v < 0 ? STOP : EASE)));
      vx = ease(vx, lx * TURN * pace); vy = ease(vy, ly * TILT * pace);
      if (lx || ly || m || down.fire || down.grenade || down.check || down.steady) on.take();
      if (Math.abs(vx) + Math.abs(vy) > 0.002) on.look(-vx * dt, -vy * dt);
      const pull = !!down.fire; if (pull !== firing) on.fire(firing = pull);
      if (hit('jump')) on.jump(); if (hit('check')) on.check(); if (hit('grenade')) on.grenade();
      if (hit('next') || hit('swap')) on.weapon(1); if (hit('prev')) on.weapon(-1);
      if (hit('left')) on.weapon(0, true); if (hit('right')) on.weapon(1, true); if (hit('up')) on.weapon(2, true);
      if (hit('restart')) on.restart(); if (hit('help')) on.help(); if (hit('view')) on.view();
      was = down;
    },
  };
}

/** What each control does, for the card on screen. */
export const LAYOUT = [
  ['Left stick', 'Move. Push further to go faster'], ['Right stick', 'Aim'], ['R2', 'Fire'], ['L2', 'Throw a grenade'], ['L1 and R1', 'Change weapon. Over a gun on the ground, swap yours for it'],
  ['A', 'Hit with your gun'], ['B', 'Jump'], ['Click the left stick', 'Sprint. Or hold Y'], ['Click the right stick', 'Steady aim, closer view. The scope, with a sniper rifle. Again to stop'], ['D-pad', 'Left handgun, right assault rifle, up shotgun'],
  ['D-pad down', 'First or third person'], ['Start or +', 'Return to start'], ['Select or −', 'Show or hide this'],
];
