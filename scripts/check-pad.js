// Plays with make-believe controllers of several makes: whether every button does what the screen says it does. node scripts/check-pad.js
const pads = []; globalThis.window = { addEventListener(name, f) { if (name === 'blur') window.blur = f; } }; Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true });
const { createGamepad, labels } = await import('../src/play/gamepad.js');
let bad = 0; const fault = (text) => { bad++; console.log(`  ${text}`); };

/** Which button is which on each, by the letters or signs printed on it. */
const usual = { L1: 4, R1: 5, L2: 6, R2: 7, select: 8, start: 9, L3: 10, R3: 11, up: 12, down: 13, left: 14, right: 15 }, std = (id, face) => ({ id, mapping: 'standard', n: 17, face, rest: usual });
const PADS = {
  '8BitDo, Nintendo': std('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', { A: 1, B: 0, X: 3, Y: 2 }),
  Xbox: std('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', { A: 0, B: 1, X: 2, Y: 3 }),
  'Xbox, on Windows': std('Xbox 360 Controller (XInput STANDARD GAMEPAD)', { A: 0, B: 1, X: 2, Y: 3 }),
  Logitech: std('Logitech Gamepad F310 (STANDARD GAMEPAD Vendor: 046d Product: c216)', { A: 0, B: 1, X: 2, Y: 3 }),
  PlayStation: std('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', { Cross: 0, Circle: 1, Square: 2, Triangle: 3 }),
  '8BitDo, not recognised': { id: '8BitDo SN30 Pro (Vendor: 2dc8 Product: 6001)', mapping: '', n: 16, axes: 10, face: { A: 0, B: 1, X: 3, Y: 4 }, rest: { L1: 6, R1: 7, L2: 8, R2: 9, select: 10, start: 11, L3: 13, R3: 14 } },
  'plain, not recognised': { id: 'USB Gamepad (Vendor: 0079 Product: 0006)', mapping: '', n: 12, axes: 10, face: { X: 0, A: 1, B: 2, Y: 3 }, rest: { L1: 4, R1: 5, L2: 6, R2: 7, select: 8, start: 9, L3: 10, R3: 11 } },
  'Nintendo, in Firefox': { id: '057e-2009-Pro Controller', mapping: '', n: 18, axes: 4, face: { B: 0, A: 1, Y: 2, X: 3 }, rest: { L1: 4, R1: 5, L2: 6, R2: 7, select: 8, start: 9, L3: 10, R3: 11 } },
};
for (const [make, def] of Object.entries(PADS)) {
  const log = [], say = (text) => fault(`${make}: ${text}`), pad = { id: def.id, index: 0, connected: true, mapping: def.mapping, axes: Array(def.axes ?? 4).fill(0), buttons: Array.from({ length: def.n }, () => ({ value: 0, pressed: false })) }, where = { ...def.rest, ...def.face }; if (pad.axes.length > 9) pad.axes[9] = 3.3; // a hat at rest
  let at = 'play', names = null, moved = null, slow = 0; pads.length = 0; pads.push(pad);
  const on = { move: (...a) => { moved = a; }, look: (a, b) => log.push(`look ${Math.sign(a)} ${Math.sign(b)}`), take() {}, steady: (v) => log.push(`steady ${v}`), fire: (v) => log.push(`fire ${v}`), check: () => log.push('hit'), next: () => log.push('next'), use: () => log.push('use'), charge: (what) => log.push(what), jump: () => log.push('jump'), crouch: () => log.push('crouch'), weapon: (n, exact) => log.push(`gun ${n}${exact ? ' exactly' : ''}`), select: () => log.push('select'), view: () => log.push('view'),
    start: () => { log.push('start'); at = at === 'play' ? 'pause' : 'play'; }, nav: (x, y) => log.push(`nav ${x} ${y}`), pick: () => log.push('pick'), back: () => log.push('back'), connected: (n) => { names = n; }, gone: () => log.push('gone') };
  const g = createGamepad({ on, menu: () => at !== 'play' }), run = (secs) => { for (let i = 0; i < secs * 60; i++) g.update(1 / 60); }, set = (k, v) => { pad.buttons[where[k]] = { value: v, pressed: v > 0.5 }; }, stick = (i, x, y) => { pad.axes[i] = x; pad.axes[i === 2 && pad.axes.length > 5 ? 5 : i + 1] = y; };
  const HATS = { up: -1, right: -3 / 7, down: 1 / 7, left: 5 / 7 }, press = (k, secs = 0.1) => { log.length = 0; if (k in HATS && !(k in where)) { if (pad.axes.length < 10) return null; pad.axes[9] = HATS[k]; run(secs); pad.axes[9] = 3.3; } else { set(k, 1); run(secs); set(k, 0); } run(0.1); return log.join(', '); };
  const wants = (k, want) => { const got = press(k); if (got !== null && got !== want) say(`${k} does “${got || 'nothing'}”, not “${want}”`); };
  run(0.2); if (!names) { say('is not noticed'); continue; }
  // In play
  const A = 'A' in def.face ? 'A' : 'Circle', B = 'B' in def.face ? 'B' : 'Cross', run_ = names[names.run], low = 'Y' in def.face ? 'Y' : 'Triangle'; wants(A, 'hit'); wants(B, 'jump'); wants('R2', 'fire true, fire false'); wants('L2', 'use'); wants('R1', 'gun 1'); wants('L1', 'next'); wants(low, 'crouch'); wants(run_, '');
  wants('left', 'c4'); wants('right', 'blow'); wants('up', 'mine'); wants('down', 'view'); wants('select', 'select'); wants('R3', 'steady true'); wants('R3', 'steady false');
  const card = Object.fromEntries(labels(names, { start: 'Pause', select: 'View' }).map(([k, v]) => [v, k])); if (card['Hit with your gun'] !== A || card['Jump, climb'] !== B || card['Crouch, or stand up'] !== low || !card['Run. Or hold ' + run_]) say('the screen names the wrong buttons'); if (!(run_ in def.face) || run_ === low) say(`it has no ${run_} to run with`);
  stick(0, 0, -1); run(0.1); const jog = Math.hypot(...moved); if (!(moved[1] > 0.5 && jog < 0.8)) say(`the left stick moves him by ${moved}`); set(run_, 1); run(0.1); if (!(Math.hypot(...moved) > 0.95 && moved[2])) say(`${run_} doesn't make him run`); set(run_, 0); run(0.1); press('L3'); if (!moved[2]) say("clicking the left stick doesn't make him run"); if (press(low) !== 'crouch' || moved[2]) say('he runs on when he is told to get down'); press('L3');
  press('R3'); if (moved[2]) say('he runs while he steadies his aim'); if (press('L3') !== 'steady false' || !moved[2]) say("running doesn't end the steady aim"); stick(0, 0, 0); run(0.1); if (Math.hypot(...moved)) say('he goes on after the stick is let go'); press('L3'); stick(0, 0, -1); run(0.1); if (!moved[2]) say("clicked just before the stick is pushed, the left stick doesn't make him run"); stick(0, 0, 0); run(0.1); press('L3'); run(1); stick(0, 0, -1); run(0.1); if (moved[2]) say('a click from long ago makes him run');
  stick(0, 0, -0.4); run(0.1); press('L3'); if (!moved[2]) say("clicking the left stick doesn't make him run when he is barely moving"); stick(0, 0, 0); run(0.1); stick(2, 1, 0); run(0.2); if (!log.includes('look -1 0')) say('the right stick turns him the wrong way'); stick(2, 0, 0); run(0.2);
  // Pausing, with everything going on at once
  press('R3'); stick(0, 0, -1); set('R2', 1); set(A, 1); run(0.2); const got = press('start'); if (at !== 'pause') say('pausing on the move doesn’t last'); if (got !== 'start, fire false, steady false') say(`pausing on the move does “${got}”`);
  log.length = 0; set('R2', 0); set(A, 0); run(0.05); press(A); if (log.length) say(`a blow just as a menu comes up does “${log}”`); stick(0, 0, 0); run(0.6);
  // In a menu
  const [yes, no] = 'Cross' in def.face ? ['Cross', 'Circle'] : ['A', 'B']; wants(yes, 'pick'); wants(no, 'back'); wants('down', 'nav 0 1'); wants('left', 'nav -1 0'); log.length = 0; stick(0, 0.6, 0.9); run(0.3); if (`${log}` !== 'nav 0 1') say(`the stick pushed down in a menu does “${log}”`); run(0.6); if (log.length < 4 || log.some((l) => l !== 'nav 0 1')) say(`held down, it does “${log}”`); stick(0, 0, 0); run(0.1);
  wants('start', 'start'); if (at !== 'play') say('Start doesn’t end the pause'); if (press('R3') !== 'steady true') say('after a pause, steadying his aim takes two clicks'); set('R2', 1); run(0.1); log.length = 0; pads.length = 0; run(0.1); if (`${log}` !== 'fire false,steady false,gone') say(`when it is switched off: “${log}”`);
}
console.log(`controller\n  ${bad ? `${bad} faults` : 'all well'}, ${Object.keys(PADS).length} makes`); process.exit(bad ? 1 : 0);
