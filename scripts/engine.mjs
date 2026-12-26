// Makes the sounds of the old jeep: its engine at three speeds, and the rattling of everything on it. `node scripts/engine.mjs` writes them into public/sounds/ (it needs ffmpeg).
// Each goes round without a seam: a whole number of turns of the engine, and what rings on past the end is heard at the start. How they are mixed is `motor` in src/assets/combat.js.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const RATE = 44100, to = process.argv[2] ?? new URL('../public/sounds/', import.meta.url).pathname, tmp = mkdtempSync(join(tmpdir(), 'engine-'));
let seed = 7; const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }, rnd = (a = 1) => (rand() * 2 - 1) * a, R = (a, b) => a + (b - a) * rand();

/** Something that rings, struck by whatever is in `x`: at so many Hz, for so long (s, until it is a third). Goes round twice, so that the end runs into the start. */
function ring(x, hz, long, gain, y) {
  const r = Math.exp(-1 / (long * RATE)), w = (2 * Math.PI * hz) / RATE, a = 2 * r * Math.cos(w), b = -r * r, k = gain * Math.sin(w); let p = 0, q = 0;
  for (let round = 0; round < 2; round++) for (let i = 0; i < x.length; i++) { const v = x[i] * k + a * p + b * q; q = p; p = v; if (round) y[i] += v; }
}
/** Lets through what lies around so many Hz, so broadly that no note can be made out. */
const dull = (x, hz, gain, y) => ring(x, hz, 0.9 / (Math.PI * hz), gain, y);
/** Takes away what is above (or, high, below) so many Hz. */
function pass(x, hz, high = false) { const k = 1 - Math.exp((-2 * Math.PI * hz) / RATE); let l = 0; for (let round = 0; round < 2; round++) for (let i = 0; i < x.length; i++) { l += (x[i] - l) * k; if (round) x[i] = high ? x[i] - l : l; else if (i === x.length - 1) break; } return x; }
function save(name, x, rms) {
  let sum = 0; for (const v of x) sum += v * v; const k = rms / Math.sqrt(sum / x.length), n = x.length + Math.round(0.4 * RATE), wav = Buffer.alloc(44 + n * 2); // a little more than once round: see `hum` in sound.js
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) wav.writeInt16LE(Math.round(32000 * Math.tanh(x[i % x.length] * k)), 44 + i * 2);
  const f = join(tmp, `${name}.wav`); writeFileSync(f, wav); execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', f, '-b:a', '128k', join(to, `${name}.mp3`)]); console.log(`${name}: goes round every ${(x.length / RATE).toFixed(4)} s`);
}

/** Four cylinders, none of them quite like the others, one of them weak and now and then not firing at all. rpm: how fast. load: how hard it works. */
function engine(name, rpm, turns, load) {
  const cycle = (120 / rpm) * RATE, n = Math.round(cycle * turns), bang = new Float32Array(n), puff = new Float32Array(n), tick = new Float32Array(n), y = new Float32Array(n), put = (x, i, v) => { x[((Math.round(i) % n) + n) % n] += v; };
  const might = [1, 0.8, 1.08, 0.56], late = [0, 0.018, -0.012, 0.03];
  for (let t = 0; t < turns; t++) for (let c = 0; c < 4; c++) {
    const at = (t + c / 4 + late[c] / 4 + rnd(0.006)) * cycle, misses = c === 3 && rand() < 0.16, k = misses ? 0.12 : might[c] * R(0.86, 1.12), long = Math.round(RATE * 0.0016);
    for (let i = 0; i < long; i++) put(bang, at + i, (k * Math.sin((Math.PI * i) / long)) / long); // the push of it down the pipe
    const blat = Math.round(RATE * (0.013 + 0.008 * load)); for (let i = 0; i < blat; i++) put(puff, at + i + 20, k * rnd() * Math.exp((-3.2 * i) / blat) * (0.35 + 0.65 * load)); // and the gas after it, through a hole in the muffler
    for (const [d, g] of [[0.31, 1], [0.62, 0.6]]) { const hit = g * R(0.4, 1.2) * (c === 1 ? 1.7 : 0.8), o = (d / 4) * cycle + rnd(40), len = R(60, 150); for (let i = 0; i < len * 4; i++) put(tick, at + o + i, hit * rnd() * Math.exp(-i / len)); } // the valves, one of them loose: a dry tick of noise. Anything that rang here, over and over at one pitch, was heard as a tune
  }
  for (const [hz, long, g] of [[74, 0.022, 1], [118, 0.016, 1.15], [186, 0.011, 1], [292, 0.007, 0.75], [455, 0.0045, 0.5]]) ring(bang, hz, long, g * 60, y);
  const gas = new Float32Array(n); for (const [hz, long, g] of [[310, 0.0022, 1], [640, 0.0012, 0.95], [1150, 0.0007, 0.85], [2100, 0.0004, 0.5]]) ring(puff, hz, long, g, gas); for (let i = 0; i < n; i++) y[i] += gas[i] * (1.1 + 0.9 * load);
  const ticks = new Float32Array(n); for (const [hz, g] of [[1300, 1], [2600, 0.7]]) dull(tick, hz, g, ticks); for (let i = 0; i < n; i++) y[i] += ticks[i] * 0.42;
  // The gears, a thin whine with each turn's little unevenness in it
  const teeth = Math.round(23 * 2 * turns); for (let i = 0; i < n; i++) y[i] += 0.03 * load * Math.sin((2 * Math.PI * teeth * i) / n) * (1 + 0.5 * Math.sin((2 * Math.PI * 2 * turns * i) / n));
  save(name, pass(y, 42, true), 0.17);
}
engine('jeep-idle', 820, 28, 0.25); engine('jeep-pull', 1550, 54, 0.7); engine('jeep-rev', 2650, 92, 1);

// Everything loose on it: panels, a tailgate, tools in a box, a seat on its springs. They knock in bunches, as the wheels find holes.
// Each knock is a burst of noise, with a hard edge and nothing in it that rings: struck metal with a pitch of its own, and a dozen of those one after another, is a xylophone
{
  const n = Math.round(5.3 * RATE), y = new Float32Array(n), THINGS = [ // every: knocks a second. long: how soon each is over, s. hz: about where it lies, and how much of it there
    { every: 4, hard: 1.5, long: [0.012, 0.03], hz: [[95, 1.5], [210, 0.9]] }, { every: 5, hard: 0.8, long: [0.006, 0.018], hz: [[330, 1], [820, 0.6]] },
    { every: 6, hard: 0.42, long: [0.004, 0.012], hz: [[1100, 1], [2300, 0.5]] }, { every: 7, hard: 0.2, long: [0.002, 0.006], hz: [[3000, 1], [5200, 0.6]] }];
  for (const { every, hard, long, hz } of THINGS) {
    const x = new Float32Array(n); for (let t = R(0, 0.3); t < 5.3; t += -Math.log(1 - rand() * 0.98) / every * 1.6) {
      const m = 1 + Math.floor(rand() * 3.6); let at = t, k = hard * R(0.3, 1); for (let j = 0; j < m; j++) { const len = R(...long) * RATE, from = Math.floor(at * RATE), soft = R(0.1, 0.8); let l = 0; for (let i = 0; i < len * 4; i++) { l += (rnd() - l) * (1 - soft * 0.8); x[(from + i) % n] += k * l * Math.min(1, i / 14) * Math.exp(-i / len); } at += R(0.015, 0.07); k *= R(0.4, 0.8); }
    }
    for (const [f, g] of hz) dull(x, f, g, y);
  }
  // Thin sheet buzzing against its bolts, coming and going
  const buzz = new Float32Array(n), tin = new Float32Array(n); for (let t = 0; t < 5.3; t += R(0.35, 0.9)) { const len = R(0.08, 0.22) * RATE, from = Math.floor(t * RATE), k = R(0.3, 1), beat = RATE / R(38, 62); let next = 0; for (let i = 0; i < len; i++) { if (i >= next) next += beat * R(0.6, 1.4); buzz[(from + i) % n] += k * rnd() * Math.sin((Math.PI * i) / len) * Math.exp((next - i - beat) / 160); } }
  dull(buzz, 1500, 0.5, tin); dull(buzz, 520, 0.6, tin); for (let i = 0; i < n; i++) y[i] += tin[i] * 0.5;
  save('jeep-rattle', pass(pass(y, 60, true), 6500), 0.085);
}
rmSync(tmp, { recursive: true });
