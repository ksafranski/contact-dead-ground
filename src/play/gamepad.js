// Game controllers. A always hits with the gun, B always jumps and Y always crouches, wherever the make has put them; everything else goes by position. Each make's own names for its buttons are what the screen shows.
import { clamp } from '../kit/noise.js';

const REST = 0.14, PULL = 0.35; // how far a stick or trigger moves before it counts
const TURN = 2.7, TILT = 1.5, STEADY = 0.45, EASE = 16, STOP = 32; // fastest aim, rad/s sideways and up/down; share of that while steadying; how quickly it builds, and how quickly it stops: at once, or he slides past what he is aiming at
const JOG = 0.66; // stick all the way over, as a share of top speed. Sprinting is 1
const AGAIN = [0.38, 0.14], CALM = 0.5; // in a menu: how long the stick is held before it goes on by itself, and then for each step; and how long A and B wait when one comes up, so that a blow or a jump just then picks nothing, s

/** Which button is where, when the browser recognises the controller. */
const KNOWN = { south: 0, east: 1, west: 2, north: 3, l1: 4, r1: 5, l2: 6, r2: 7, select: 8, start: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15 };
/** Other orders, when it doesn't: Nintendo's, the usual one, and the one with room for buttons nobody has, which goes by letter. On these the D-pad is no button but a `HAT`. */
const BARE = { ...KNOWN, up: -1, down: -1, left: -1, right: -1 }, SHORT = { ...BARE, west: 0, south: 1, east: 2 }, LONG = { ...BARE, A: 0, B: 1, X: 3, Y: 4, l1: 6, r1: 7, l2: 8, r2: 9, select: 10, start: 11, l3: 13, r3: 14 };
/** What the makes call them, and which picks and which goes back in a menu. The first whose `is` fits; most others have Xbox letters. */
const MAKES = [
  { is: /057e|nintendo|pro controller|joy-?con|8bitdo|2dc8/i, east: 'A', south: 'B', north: 'X', west: 'Y', hit: 'east', jump: 'south', duck: 'west', run: 'north', pick: 'east', back: 'south', l1: 'L1', r1: 'R1', l2: 'L2', r2: 'R2', select: 'Select or −', start: 'Start or +' },
  { is: /054c|playstation|dualshock|dualsense|^wireless controller/i, east: 'Circle', south: 'Cross', north: 'Triangle', west: 'Square', hit: 'east', jump: 'south', duck: 'north', run: 'west', pick: 'south', back: 'east', l1: 'L1', r1: 'R1', l2: 'L2', r2: 'R2', select: 'Share or Create', start: 'Options' },
  { is: /./, east: 'B', south: 'A', north: 'Y', west: 'X', hit: 'south', jump: 'east', duck: 'north', run: 'west', pick: 'south', back: 'east', l1: 'LB', r1: 'RB', l2: 'LT', r2: 'RT', select: 'View', start: 'Menu' },
];
const makeOf = (id) => MAKES.find((m) => m.is.test(id) || m === MAKES.at(-1));
/** Where everything is on this one: { hit: 1, jump: 0, … }. */
function layout(p, make) {
  const long = p.buttons.length > 14 && make.east.length === 1, at = p.mapping === 'standard' ? KNOWN : /057e/i.test(p.id) ? BARE : long ? { ...LONG, east: LONG[make.east], south: LONG[make.south], north: LONG[make.north], west: LONG[make.west] } : SHORT;
  return { ...at, hit: at[make.hit], jump: at[make.jump], pick: at[make.pick], back: at[make.back], duck: at[make.duck], run: at[make.run] };
}
const HAT = ['up', 'up', 'right', 'down', 'down', 'down', 'left', 'left']; // eight directions, clockwise from up

/** Takes out the slack around the middle, evenly in every direction. curve > 1 gives finer control near the middle. */
function stick(x, y, curve = 1) { const n = Math.hypot(x, y); if (n < REST) return [0, 0]; const k = clamp((n - REST) / (0.95 - REST)) ** curve / n; return [x * k, y * k]; }

/**
 * on: { move(right, up, hurry), look(yaw, pitch), take(), steady(on), fire(on), pedals(right, left: how far the triggers are pulled, 0 to 1), check(), jump(), crouch(), weapon(+1), next() and use() (what he throws, lays or sets off: picks the next, and does it), charge('c4', 'blow' or 'mine'), start(), select(), view(), connected(names, id), gone() }
 * slow(): share of full aiming speed, for easing off on a target. names: what this make calls its buttons, for the screen: see MAKES and labels().
 * menu(): is there a menu up? Then the left stick and the D-pad move about it, A picks and B goes back: on.nav(right, down), on.pick(), on.back(). Start is on.start() there too.
 */
export function createGamepad({ on, slow = () => 1, menu = () => false }) {
  let pushed = 0, calm = 0, within = false, id = null, make = null, map = null, was = {}, vx = 0, vy = 0, sprint = false, going = false, soon = 0, firing = false, steady = false, moving = false, settled = new Set(), current = null; // going: he has got up to a run since the stick was clicked; soon: seconds left to push it. within: a menu was up a moment ago
  const list = () => [...(navigator.getGamepads?.() ?? [])].filter((p) => p?.connected && (p.buttons.length > 3 && p.axes.length > 1));
  const quiet = () => { if (firing) on.fire(false); if (steady) on.steady(false); if (moving) on.move(0, 0, false); firing = steady = moving = sprint = false; vx = vy = 0; }; // what is held down stays held: it isn't pressed anew
  window.addEventListener('blur', quiet);

  function read(p) {
    // Some axes rest at one end until touched. Each is ignored until it has been seen near the middle
    const axis = (i) => { const v = p.axes[i] ?? 0; if (Math.abs(v) < 0.3) settled.add(i); return settled.has(i) ? v : 0; };
    const known = p.mapping === 'standard', value = (k) => p.buttons[map[k]]?.value ?? 0, down = {};
    for (const k in map) down[k] = value(k) > PULL || !!p.buttons[map[k]]?.pressed;
    if (!known && p.axes.length > 9 && Math.abs(p.axes[9]) <= 1.01) down[HAT[Math.round(((p.axes[9] + 1) * 7) / 2) % 8]] = true;
    return { down, pull: [value('r2') || +down.r2, value('l2') || +down.l2], move: stick(axis(0), axis(1)), look: known || p.axes.length < 6 ? stick(axis(2), axis(3), 1.8) : stick(axis(2), axis(5), 1.8) };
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
      if (`${p.index}${p.id}` !== id) { id = `${p.index}${p.id}`; make = makeOf(p.id); map = layout(p, make); quiet(); settled = new Set(); on.connected(make, p.id); was = read(p).down; } // the press that woke it isn't an order
      const { down, pull: pulled, move: [mx, my], look: [lx, ly] } = read(p), hit = (k) => down[k] && !was[k];
      if (menu()) {
        if (!within) { within = true; quiet(); calm = CALM; pushed = Infinity; } calm -= dt; // the stick does nothing until it has been let go of
        const wide = Math.abs(mx) > Math.abs(my), x = wide && Math.abs(mx) > 0.55 ? Math.sign(mx) : down.right - down.left, y = x ? 0 : !wide && Math.abs(my) > 0.55 ? Math.sign(my) : down.down - down.up;
        const step = () => { on.nav(x, y); return AGAIN[+!first]; }, first = pushed === 0 || ['up', 'down', 'left', 'right'].some(hit); if (!x && !y) pushed = 0; else if (first || (pushed -= dt) <= 0) pushed = step();
        if (calm <= 0 && hit('pick')) on.pick(); else if (calm <= 0 && hit('back')) on.back(); else if (hit('start')) on.start(); was = down; return;
      } within = false;
      const m = Math.hypot(mx, my);
      if (hit('l3')) { sprint = !sprint; going = false; soon = 0.6; } soon -= dt; going ||= m >= 0.5; if ((going ? m < 0.5 : !m && soon <= 0) || hit('duck')) sprint = false; // clicked just before the stick is pushed, or while it is barely pushed, he runs all the same. Down he goes, at a run as well
      if (hit('r3')) { on.steady(steady = !steady); if (steady) sprint = false; } else if (steady && m > 0 && (hit('l3') || hit('run') || (!moving && (sprint || down.run)))) on.steady(steady = false); // he runs or he steadies his aim, whichever was asked for last
      if (m > 0) { const hurry = (sprint || down.run) && !steady, k = hurry ? 1 / m : JOG; on.move(mx * k, -my * k, hurry); } else if (moving) on.move(0, 0, false);
      moving = m > 0;
      const pace = (steady ? STEADY : 1) * slow(), ease = (v, to) => v + (to - v) * (1 - Math.exp(-dt * (Math.abs(to) < Math.abs(v) || to * v < 0 ? STOP : EASE)));
      vx = ease(vx, lx * TURN * pace); vy = ease(vy, ly * TILT * pace);
      if (lx || ly || m || down.r2 || down.l2 || down.hit || down.r3) on.take();
      if (Math.abs(vx) + Math.abs(vy) > 0.002) on.look(-vx * dt, -vy * dt);
      const pull = !!down.r2; if (pull !== firing) on.fire(firing = pull);
      on.pedals?.(...pulled); if (hit('jump')) on.jump(); if (hit('duck')) on.crouch(); if (hit('hit')) on.check(); if (hit('l2')) on.use();
      if (hit('r1')) on.weapon(1); if (hit('l1')) on.next();
      if (hit('left')) on.charge('c4'); if (hit('right')) on.charge('blow'); if (hit('up')) on.charge('mine');
      if (hit('start')) on.start(); if (hit('select')) on.select(); if (hit('down')) on.view();
      was = down;
    },
  };
}

/** What each control does, for the screen, in the words of the make: `n` is what connected() was given. start, select: what those two do here. down: what the bottom of the D-pad does, if not the same. */
export const labels = (n, { start, select, down = null }) => [
  ['Right stick', 'Aim'], [n.r2, 'Fire'], ['Click right stick', 'Steady aim, or the scope'], ['Left stick', 'Move'], ['Click left stick', `Run. Or hold ${n[n.run]}`], [n[n.jump], 'Jump, climb'], [n[n.duck], 'Crouch, or stand up'], [n[n.hit], 'Hit with your gun'], [n.l1, 'Pick grenade, C4, detonator or mine'], [n.l2, 'Throw it, lay it or set it off'],
  [n.r1, 'Change guns, pick one up, man a big one, or get into a jeep'], ...(down ? [['D-pad down', down]] : []), [n.select, select], [n.start, start],
];
