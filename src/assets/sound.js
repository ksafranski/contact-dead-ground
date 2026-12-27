// What is heard. Loads the sounds, plays each from where it happens, and keeps a busy fight from turning to mush. The files are in public/sounds.
import * as THREE from 'three';
import { clamp, smooth } from '../kit/noise.js';
import { LINES } from './voices.js';

/**
 * files: how many versions there are; no version plays twice running. vol: how loud, close to. near: metres within which it is that loud; from there it halves each time
 * the distance doubles. most: how many at once. gap: seconds before another may start. vary: how far the pitch wanders.
 */
const S = (files, vol, near = 3, { most = 4, gap = 0.04, vary = 0.05 } = {}) => ({ files, vol, near, most, gap, vary });
export const SOUNDS = {
  // Weapons
  pistol: S(3, 0.5, 9, { most: 5, vary: 0.03 }), ak: S(3, 0.48, 12, { most: 6, gap: 0.03, vary: 0.03 }), rpk: S(3, 0.48, 12, { most: 6, gap: 0.03, vary: 0.03 }), saw: S(3, 0.46, 12, { most: 6, gap: 0.03, vary: 0.025 }), makarov: S(3, 0.48, 9, { most: 5, vary: 0.03 }), heavy: S(2, 0.7, 13, { most: 4, vary: 0.03 }), magnum: S(2, 0.86, 16, { most: 3, vary: 0.02 }), shotgun: S(2, 0.72, 11, { most: 5, vary: 0.03 }), rifle: S(3, 0.46, 11, { most: 6, gap: 0.03, vary: 0.025 }), launcher: S(3, 0.55, 8, { vary: 0.03 }), rocket: S(2, 0.7, 11, { vary: 0.03 }), shell: S(2, 0.85, 22, { most: 3, vary: 0.03 }), mortar: S(3, 0.6, 9, { most: 2, vary: 0.03 }), incoming: S(3, 0.42, 9, { most: 2, gap: 0.5, vary: 0.04 }), breech: S(2, 0.3, 3, { most: 1 }), crank: S(2, 0.1, 2.5, { most: 1, gap: 0.2 }), pump: S(3, 0.2, 2.5), bolt: S(2, 0.2, 2.5, { vary: 0.02 }), empty: S(2, 0.16, 2.5, { most: 1, vary: 0.03 }), chamber: S(3, 0.16, 2.5),
  brass: S(3, 0.07, 1.5, { gap: 0.03, vary: 0.08 }), hull: S(3, 0.08, 1.5, { vary: 0.08 }), draw: S(3, 0.17, 2), unholster: S(3, 0.17, 2), stow: S(2, 0.14, 2),
  // His hands: a grenade's pin, his gun or his fist swung and landing, and the grenade landing
  pin: S(3, 0.3, 2.5, { most: 1, vary: 0.03 }), swing: S(2, 0.1, 2, { vary: 0.08 }), check: S(3, 0.36, 6, { most: 2, vary: 0.05 }), punch: S(3, 0.5, 5, { most: 2, vary: 0.07 }), 'frag-knock': S(3, 0.24, 4, { most: 3, gap: 0.05, vary: 0.07 }), 'frag-soft': S(3, 0.2, 3.5, { most: 3, gap: 0.05, vary: 0.08 }),
  // What shots do
  'hit-stone': S(2, 0.4, 4.5, { most: 5, vary: 0.1 }), 'hit-dirt': S(3, 0.32, 4, { most: 5, vary: 0.1 }), 'hit-wood': S(3, 0.4, 4.5, { vary: 0.08 }), 'hit-metal': S(3, 0.42, 5, { vary: 0.06 }), 'hit-water': S(3, 0.36, 4, { vary: 0.08 }), 'hit-body': S(2, 0.42, 9, { vary: 0.07 }), whizz: S(3, 0.34, 1.6, { most: 3, gap: 0.08, vary: 0.08 }),
  // Explosions, and things coming apart
  mounted: S(3, 0.62, 15, { most: 7, gap: 0.03, vary: 0.03 }), brakes: S(2, 0.3, 7, { most: 2, gap: 0.2, vary: 0.05 }), hiss: S(1, 0.3, 4, { most: 2, vary: 0.06 }), 'tank-blast': S(1, 1, 30, { most: 1, vary: 0 }),
  blast: S(3, 1, 15, { gap: 0.06 }), 'fuel-blast': S(3, 1, 19, { gap: 0.06 }), 'water-blast': S(3, 0.9, 14, { gap: 0.06 }), rubble: S(4, 0.26, 7, { most: 2, gap: 0.25 }),
  'stone-break': S(4, 0.5, 7, { most: 3, gap: 0.09, vary: 0.08 }), 'stone-thud': S(6, 0.25, 6, { most: 4, gap: 0.11, vary: 0.1 }), 'stone-knock': S(5, 0.15, 5, { most: 3, gap: 0.14, vary: 0.1 }), 'stone-crumble': S(4, 0.27, 7, { most: 3, gap: 0.18, vary: 0.1 }), collapse: S(3, 0.3, 13, { most: 2, gap: 1.2 }), 'tree-snap': S(4, 0.7, 10, { most: 3, gap: 0.12 }), 'tree-land': S(4, 0.75, 10, { most: 3, gap: 0.12 }), 'drum-knock': S(3, 0.36, 5, { gap: 0.07, vary: 0.08 }),
  // Moving about
  'steps-grass': S(6, 0.032, 2.2, { most: 6, gap: 0.03 }), 'steps-dirt': S(6, 0.032, 2.4, { most: 6, gap: 0.03 }), 'steps-stone': S(6, 0.036, 2.8, { most: 6, gap: 0.03 }), 'steps-water': S(6, 0.045, 3, { most: 6, gap: 0.03 }), 'steps-mech': S(6, 0.085, 4, { most: 6, gap: 0.03, vary: 0.03 }),
  gear: S(6, 0.012, 1.6, { gap: 0.1 }), jump: S(4, 0.07, 2), land: S(4, 0.11, 2.6), climb: S(4, 0.18, 2.2), 'body-fall': S(3, 0.34, 4),
  // The suit
  'shield-hit': S(3, 0.36, 3, { most: 3, gap: 0.07 }), 'shield-down': S(2, 0.4, 3, { most: 1 }), 'shield-up': S(2, 0.24, 3, { most: 1, vary: 0 }), warning: S(1, 0.15, 3, { vary: 0 }), clear: S(1, 0.26, 3, { most: 1, vary: 0 }),
  // The run: a horn far off when more are coming, the flag going up its pole, and the last seconds counted down
  horn: S(3, 0.34, 26, { most: 1, gap: 2, vary: 0.02 }), flag: S(2, 0.3, 4, { most: 1, gap: 2, vary: 0.03 }), tick: S(1, 0.1, 3, { most: 1, vary: 0 }),
  // Voices
  hurt: S(3, 0.36, 3, { most: 1, gap: 0.45, vary: 0.03 }), dying: S(2, 0.42, 3, { most: 1, vary: 0.02 }), 'raider-hurt': S(13, 0.42, 6, { most: 3, gap: 0.16, vary: 0.03 }), 'raider-cry': S(12, 0.4, 6, { most: 3, gap: 0.16, vary: 0.03 }), 'raider-dying': S(7, 0.46, 7, { most: 3, gap: 0.12, vary: 0.03 }),
  ...Object.fromEntries(Object.keys(LINES).map((line) => [`ru-${line}`, S(4, 0.42, 8, { most: 2, gap: 0.5, vary: 0.02 })])),
};
/** Sounds that go on: they run round and round. every: seconds before each repeats, just as it was made. */
export const LOOPS = {
  wind: { vol: 0.04, every: 18 }, stream: { vol: 0.2, near: 2.6, every: 6.9 }, falls: { vol: 0.34, near: 3, every: 7.3 }, fire: { vol: 0.4, near: 2.4, every: 4.3 }, leak: { vol: 0.16, near: 1.8, every: 1.7 }, engine: { vol: 0.3, near: 7, every: 6.2 },
  'jeep-idle': { vol: 0.52, near: 6, every: 4.0976 }, 'jeep-pull': { vol: 0.52, near: 6, every: 4.1806 }, 'jeep-rev': { vol: 0.5, near: 6, every: 4.166 }, 'jeep-rattle': { vol: 0.55, near: 4, every: 5.3 }, // made by scripts/engine.mjs, which says how long each is
};
const VOICES = 40, FAINT = 0.0035, SPEED = 343; // most at once; quieter than this isn't worth playing; how fast sound travels, m/s

/** folder: where the files are. volume: 0 to 1. */
export function createSound({ folder = `${import.meta.env?.BASE_URL ?? '/'}sounds/`, volume = 0.8 } = {}) {
  const store = new Map(), voices = [], started = {}, latest = {}, hums = {}, ear = new THREE.Vector3(), right = new THREE.Vector3(1, 0, 0), to = new THREE.Vector3();
  let ctx = null, bus = null, out = null, touched = false, beat = 0;
  // Browsers keep a page silent until somebody has clicked or pressed something on it
  for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, () => { touched = true; }, { once: true, capture: true });
  const listening = () => ctx?.state === 'running' && volume > 0;
  function wake() {
    if (ctx || !(touched || navigator.userActivation?.hasBeenActive)) return;
    ctx = new AudioContext({ latencyHint: 'interactive' }); bus = new GainNode(ctx, { gain: 0.8 }); out = new GainNode(ctx, { gain: volume });
    // Holds the loudest moments down, so that everything going off at once is loud and not a crackle
    bus.connect(new DynamicsCompressorNode(ctx, { threshold: -14, knee: 10, ratio: 6, attack: 0.002, release: 0.18 })).connect(out).connect(ctx.destination);
  }
  document.addEventListener('visibilitychange', () => { if (ctx) (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}); });

  /** Fetches everything, a few files at a time. */
  async function load() {
    const names = [...Object.entries(SOUNDS).flatMap(([n, { files }]) => Array.from({ length: files }, (_, i) => `${n}-${i + 1}`)), ...Object.keys(LOOPS)], reader = new OfflineAudioContext(2, 1, 48000), missing = [];
    const next = async () => { for (let n; (n = names.shift()); ) try { const r = await fetch(`${folder}${n}.mp3`); if (!r.ok) throw new Error(r.status); store.set(n, await reader.decodeAudioData(await r.arrayBuffer())); } catch { missing.push(n); } };
    await Promise.all(Array.from({ length: 5 }, next)); if (missing.length) console.warn(`No sound for ${missing.join(', ')}`);
  }

  /** How loud something is from here, and how far to one side. */
  const loudness = (at, near) => (at ? (near / Math.max(near, at.distanceTo(ear))) ** 1.1 : 1);
  const side = (at) => { if (!at) return 0; to.copy(at).sub(ear); const d = to.length(); return clamp((to.dot(right) / (d || 1)) * 0.85 * smooth(0.2, 2.2, d), -1, 1); };
  const hush = (v, time = 0.04) => { if (v.over) return; v.over = true; const t = ctx.currentTime; v.gain.gain.cancelScheduledValues(t); v.gain.gain.setTargetAtTime(0, t, time / 3); try { v.src.stop(t + time * 1.5); } catch { /* not started */ } };

  /**
   * Plays one. at: where it comes from, or null for the player's own, which are heard the same whichever way he faces. follow: `at` is moving, so keep up with it.
   * vol: how much of the usual loudness. delay: seconds from now. pitch: 1 is as recorded. among: only these versions, [how many to pass over, how many to choose from].
   * Returns it, for `hush`, if it could be heard at all.
   */
  function play(name, at = null, { vol = 1, delay = 0, pitch = 1, follow = false, among = null } = {}) {
    if (!listening()) return;
    const s = SOUNDS[name], d = at ? at.distanceTo(ear) : 0, level = s.vol * vol * loudness(at, s.near), now = ctx.currentTime, when = now + delay + (d > 5 ? d / SPEED : 0);
    if (level < FAINT || Math.abs(when - (started[name] ?? -9)) < s.gap) return;
    const same = voices.filter((v) => v.name === name && !v.over); if (same.length >= s.most) hush(same[0]);
    if (voices.length >= VOICES) { const least = voices.reduce((a, b) => (b.level < a.level ? b : a)); if (least.level > level) return; hush(least); }
    const [over, n] = among ?? [0, s.files]; let k = Math.floor(Math.random() * n); if (over + k + 1 === latest[name] && n > 1) k = (k + 1) % n; const i = over + k + 1; const buffer = store.get(`${name}-${i}`); if (!buffer) return;
    latest[name] = i; started[name] = when;
    const src = new AudioBufferSourceNode(ctx, { buffer, playbackRate: pitch * (1 + (Math.random() * 2 - 1) * s.vary) }), gain = new GainNode(ctx, { gain: level }), v = { name, src, gain, pan: null, at: at && (follow ? at : at.clone()), near: s.near, vol: s.vol * vol, level, over: false };
    let end = src.connect(gain); if (d > 9) end = end.connect(new BiquadFilterNode(ctx, { type: 'lowpass', Q: 0.4, frequency: 1500 + 16500 * Math.exp(-d / 40) })); // distance takes the edge off first
    if (at) { v.pan = new StereoPannerNode(ctx, { pan: side(at) }); end = end.connect(v.pan); } end.connect(bus);
    voices.push(v); src.onended = () => { const j = voices.indexOf(v); if (j >= 0) voices.splice(j, 1); v.over = true; end.disconnect(); }; src.start(when); return v;
  }

  return {
    load, play, ear,
    /** Cuts short what `play` returned. */
    hush(v) { if (v && !v.over) hush(v, 0.07); },
    /** Cuts short all of one kind. */
    stop(name) { if (ctx) for (const v of voices) if (v.name === name) hush(v, 0.12); },
    /** Keeps one of the LOOPS going, for as long as this is called every frame. level: 0 to 1. at: where it is, or null for all around. rate: how fast it is played, for an engine. */
    hum(name, level, at = null, rate = 1) { const h = (hums[name] ??= { want: 0, at: null, src: null, still: 0 }); h.want = level; h.rate = rate; h.at = at ? (h.at ?? new THREE.Vector3()).copy(at) : null; },
    get volume() { return volume; },
    set volume(v) { volume = clamp(v); if (!ctx) return; out.gain.setTargetAtTime(volume, ctx.currentTime, 0.03); if (!volume) for (const o of voices) hush(o); },
    /** Everything the game plays, before the volume control, and how many are sounding: for measuring. */
    get bus() { return bus; }, get count() { return voices.length; }, get ready() { return store.size; },
    /** camera: whose ears. Call it once a frame, after everything that makes a noise. */
    update(dt, camera) {
      wake(); ear.setFromMatrixPosition(camera.matrixWorld); right.setFromMatrixColumn(camera.matrixWorld, 0);
      const turn = (beat += dt) > 0.03; if (turn) beat = 0;
      if (!listening()) { for (const n in hums) hums[n].want = 0; return; }
      const now = ctx.currentTime;
      if (turn) for (const v of voices) if (v.pan && !v.over) { v.level = v.vol * loudness(v.at, v.near); v.gain.gain.setTargetAtTime(v.level, now, 0.03); v.pan.pan.setTargetAtTime(side(v.at), now, 0.03); }
      for (const n in hums) {
        const h = hums[n], l = LOOPS[n], level = h.want * l.vol * (h.at ? loudness(h.at, l.near) : 1); h.want = 0;
        if (!h.src) {
          if (level < FAINT || !store.has(n)) continue;
          h.src = new AudioBufferSourceNode(ctx, { buffer: store.get(n), loop: true, loopStart: 0.1, loopEnd: 0.1 + l.every }); h.gain = new GainNode(ctx, { gain: 0 }); h.pan = new StereoPannerNode(ctx, { pan: side(h.at) }); h.src.connect(h.gain).connect(h.pan).connect(bus); h.src.start(now, 0.1 + Math.random() * l.every);
        }
        h.still = level < FAINT ? h.still + dt : 0; if (h.still > 2) { h.src.stop(); h.pan.disconnect(); h.src = null; h.still = 0; continue; }
        if (turn) { h.src.playbackRate.setTargetAtTime(h.rate ?? 1, now, 0.07); h.gain.gain.setTargetAtTime(level, now, 0.12); if (h.at) h.pan.pan.setTargetAtTime(side(h.at), now, 0.06); }
      }
    },
  };
}

const LULL = [14, 32], GUST = [7, 12]; // seconds of still air between gusts, and how long a gust lasts
let still = 10, gust = 0, length = 9, force = 0.7;
/** Mostly still, with a soft gust now and then that swells and dies away. 0 to 1. */
function wind(dt) {
  if (still > 0) { still -= dt; return 0; }
  if ((gust += dt / length) < 1) return force * Math.sin(gust * Math.PI) ** 2;
  const from = ([a, b]) => a + Math.random() * (b - a); gust = 0; still = from(LULL); length = from(GUST); force = from([0.5, 1]); return 0;
}

let since = 1; const nearest = new THREE.Vector3(), foot = new THREE.Vector3(); let burn = 0, drop = 0;
/** The open air: gusts of wind, and the burn and its falls from where they are. course: from the field, or null indoors. */
export function surroundings(sound, course, dt) {
  if (!course) return; const { ear } = sound;
  if ((since += dt) > 0.12) {
    since = 0; const q = course.closest(ear.x, ear.z, 31 + course.line[0].w); burn = q ? 1 : 0; if (q) { const k = Math.min(1, Math.max(0, q.p.w - 1) / Math.max(q.d, 0.1)); nearest.set(q.p.x + (ear.x - q.p.x) * k, q.p.y, q.p.z + (ear.z - q.p.z) * k); } // a wide one is heard from its near bank
    drop = 0; let most = 0; for (const f of course.falls) { const y = f.y - f.high, big = clamp(0.35 + f.high * 0.6), k = big / Math.max(1, Math.hypot(f.x - ear.x, y - ear.y, f.z - ear.z)); if (k > most) { most = k; drop = big; foot.set(f.x, y, f.z); } }
  }
  sound.hum('wind', wind(dt) * clamp(0.75 + ear.y * 0.03, 0.7, 1)); sound.hum('stream', burn, nearest); sound.hum('falls', drop, foot);
}
