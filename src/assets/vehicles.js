// A convoy on the road: how its vehicles drive, what they stand, and how they burn. They look as trucks.js has them; who sits in them, and what he does about it when somebody shoots, is up to game/convoy.js.
// Each keeps to the road behind the one ahead, over whatever the ground does, for as long as there is somebody at the wheel. Without him it runs off to one side, into whatever stands there. One grenade cripples a vehicle, and it takes another or two to finish it. Badly hurt it burns, the fire grows, and in the end it goes up.
// The tank of the fuel truck goes up at once, and takes whatever is near with it; its cab only burns, but the fire works its way back.
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../kit/noise.js';
import { block } from '../kit/world.js';
import { GUN, HELD, JEEP, TANK, TRUCK, buildTruck, helmHold } from './trucks.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0), PI = Math.PI, SIDES = [-1, 1], R = (a, b) => lerp(a, b, Math.random()), rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const SMOKES = 0.28, ALIGHT = 0.62; // how much of what it stands has to be gone before it smokes, and stops for good, and before it catches fire
const CLEAR = 4.2, SPARE = 4.4, BRAKE = 4.4, PULL = 1.2; // CLEAR: the least room behind the one ahead, m. SPARE: how much more there is on the move. BRAKE, PULL: m/s²
const HOLES = 11; // rifle rounds in the tank before it catches
const VEER = 0.36, ASIDE = 0.7, SLUMPS = 0.8, WRECKS = 3.2, THROWN = 0.3; // off the road. VEER: how far the wheels turn, and ASIDE: how far off the road's way it comes round, radians. SLUMPS: how long his foot stays down, s. WRECKS: from what speed it does itself harm, m/s. THROWN: how much of a grenade it takes, beside it, to put it there

/** Solid parts, in its own space: [left, forward, half its width, half its length, from how high, to how high, what it is]. Thin ones keep a man from walking through, but don't stop a bullet: `soft`. */
const TRUCKED = [[0, 2.36, 0.66, 0.77, 0.4, 1.64, 'engine'], ...SIDES.map((s) => [s * 0.88, 2.04, 0.24, 0.72, 0.03, 1.2, 'wheel']), [0, 0.95, 1.01, 0.67, 0.45, 1.64, 'cab'], [0, 0.3, 1.0, 0.03, 1.64, 1.8, 'cab'], [0, 0.92, 1.02, 0.66, 2.38, 2.5, 'cab'], ...SIDES.map((s) => [s * 0.72, 0.3, 0.27, 0.03, 1.8, 2.38, 'cab']), [0, -1.7, 1.13, 1.86, 0.5, TRUCK.floor, 'bed'], ...SIDES.map((s) => [s * 0.95, -1.72, 0.22, 1.12, 0.03, 0.98, 'wheel'])];
const sides = (top) => [...SIDES.map((s) => [s * TRUCK.half, -1.7, 0.035, 1.86, TRUCK.floor, TRUCK.floor + top, 'boards']), [0, 0.16, 1.1, 0.03, TRUCK.floor, TRUCK.floor + top, 'boards']];
/** stout: how many grenades right against it it takes. burns: how long from the first flame until it goes up, s. spots: where it burns, in the order the fire gets there: [left, up, forward, how big]. */
const MADE = {
  jeep: { name: 'Jeep', stout: 1.65, burns: 10, solids: [[0, 1.2, 0.47, 0.58, 0.3, 1.03, 'engine'], ...SIDES.flatMap((s) => [[s * 0.66, 1.08, 0.2, 0.48, 0.03, 0.88, 'wheel'], [s * 0.66, -1.06, 0.13, 0.4, 0.03, 0.8, 'wheel'], [s * 0.74, -1.02, 0.03, 0.62, 0.42, 1.03, 'cab'], [s * 0.74, 0.12, 0.03, 0.5, 0.42, 0.7, 'cab']]), [0, 0.63, 0.72, 0.05, 0.45, 1.06, 'cab'], [0, -0.5, 0.72, 1.1, 0.3, JEEP.floor, 'bed'], [0, JEEP.back, 0.74, 0.05, 0.45, 1.02, 'cab']], spots: [[0, 1.0, 1.1, 2.6], [0.2, 0.95, 0.1, 2.4], [-0.3, 0.95, -1.0, 2.6], [0.66, 0.5, 1.08, 1.8]] },
  carrier: { name: 'Troop truck', stout: 2.3, burns: 15, solids: [...TRUCKED, ...sides(0.57)], spots: [[0, 1.6, 2.2, 3], [0.3, 1.7, 0.9, 2.8], [-0.6, 1.5, -0.8, 3], [0.6, 1.5, -2.2, 3], [0.98, 0.7, 2.0, 2]] },
  supply: { name: 'Supply truck', stout: 2.3, burns: 15, solids: [...TRUCKED, ...sides(0.76), [0, -0.76, 1.06, 0.84, 1.2, 1.86, 'crates'], [0, -0.34, 0.66, 0.37, 1.86, 2.28, 'crates'], [-0.46, -1.2, 0.42, 0.34, 1.86, 2.3, 'crates'], [0.5, -2.02, 0.45, 0.32, 1.2, 1.7, 'crates']], spots: [[0, 1.6, 2.2, 3], [0.3, 1.7, 0.9, 2.8], [0.1, 2.2, -0.4, 3.6], [-0.4, 2.0, -1.4, 3.4], [0.98, 0.7, 2.0, 2]] },
  fuel: { name: 'Fuel truck', stout: 2.3, burns: 14, solids: [...TRUCKED, [0, TANK.z, 0.86, TANK.long / 2, 1.24, 2.6, 'tank'], ...SIDES.map((s) => [s * 0.94, TANK.z, 0.11, TANK.long / 2, 1.52, 2.34, 'tank'])], spots: [[0, 1.6, 2.2, 3], [0.3, 1.7, 0.9, 3.2], [-0.2, 2.1, 0.2, 3.4], [0.5, 1.9, -1.2, 4], [-0.4, 1.9, -2.4, 4]] },
};
/** Where they sit and stand, in its own space: at (on the floor under him), turn (which way he faces), sit, hip (how high his hips are off the floor), back (how far behind `at`), lean, feet, and out (which side he gets down on, or 'tail'). */
const bench = (s, z, tail) => ({ at: [s * 0.9, TRUCK.floor, z], turn: -s * PI / 2, sit: 1, hip: 0.56, back: 0.03, lean: 0.1, feet: { L: [0.13, 0.36], R: [-0.13, 0.34] }, out: 'tail', tail });
const cabbed = (s) => ({ at: [s * 0.45, 1.015, 0.76], turn: 0, sit: 1, hip: 0.57, back: 0.06, lean: 0.02, feet: { L: [0.13, 0.42], R: [-0.13, 0.42] }, out: s });
const SEATS = {
  jeep: { driver: { at: [0.35, JEEP.floor, 0.0], turn: 0, sit: 1, hip: 0.44, back: 0.06, lean: 0.04, feet: { L: [0.12, 0.42], R: [-0.12, 0.44] }, out: 1, wheel: true }, gunner: { gun: true, turn: 0, sit: 0, lean: 0.06, dip: 0.05, feet: { L: [0.17, 0.08], R: [-0.17, -0.1] }, out: 'over' } },
  carrier: { driver: { ...cabbed(1), wheel: true }, bench1: bench(1, -2.95, 0), bench2: bench(-1, -2.85, 1), bench3: bench(1, -2.12, 2), bench4: bench(-1, -2.02, 3), bench5: bench(1, -1.3, 4), bench6: bench(-1, -1.2, 5), bench7: bench(1, -0.5, 6) },
  supply: { driver: { ...cabbed(1), wheel: true }, mate: cabbed(-1), bench1: bench(1, -2.95, 0), bench2: bench(-1, -2.85, 1) },
  fuel: { driver: { ...cabbed(1), wheel: true } },
};

/** Dark ground between the wheels, where no light gets in. In the shade of trees nothing else says that a thing this heavy stands on it. */
function gloom(at) {
  const N = 32, data = new Uint8Array(N * N * 4), edge = (i) => smooth(0, 0.3, 0.5 - Math.abs((i + 0.5) / N - 0.5)); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) data[(y * N + x) * 4 + 3] = 255 * edge(x) * edge(y);
  const map = new THREE.DataTexture(data, N, N); map.minFilter = map.magFilter = THREE.LinearFilter; map.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(at.half * 2 + 0.7, at.nose - at.back + 0.5).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, map, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })); m.position.set(0, 0.16, (at.nose + at.back) / 2); m.renderOrder = 1.2; return m;
}

/**
 * place: the map, for its `road` and its `convoy`: { kinds: ['jeep', …] (from the front), speed (m/s), hurry: how many times that once they are shot at }.
 * groundAt: the bare ground. world, debris: as in field.js. stir(at): the ways round things there have changed. ram(solid, p, dir, speed): one has run into something at p; says what share of its speed it keeps.
 * Set `fx` to { flame, pall, road, leak(p, v, floor), clang(p, k), gone(solid), up(vehicle, p, by), brakes(p) }: see combat.js.
 */
export function buildVehicles({ place, groundAt, world, debris, stir, ram }) {
  const object = new THREE.Group(), { convoy, road } = place; object.name = 'vehicles'; let fx = null, clock = 0, on = false, stopping = false, hasty = false; const lit = [], fires = [];
  const list = (convoy?.kinds ?? []).map((kind, i) => make(kind, i)), unit = road ? road.long / (road.line.length - 1) : 1, m4 = new THREE.Matrix4(), one = V(1, 1, 1), e = new THREE.Euler(0, 0, 0, 'YXZ'), q = Q(), a = V(), b = V();
  function make(kind, i) {
    const made = MADE[kind], look = buildTruck(kind), { at } = look; look.object.visible = false; look.object.rotation.order = 'YXZ'; look.object.traverse((m) => { if (m.castShadow) m.layers.enable(2); }); object.add(look.object); look.object.add(gloom(at)); // seen from a good way off, they throw their shadows into the map for the men too (play/stage.js)
    const v = { kind, i, made, name: made.name, look, at, object: look.object, body: look.object.children[0], p: look.object.position, yaw: 0, nose: at.nose, tail: -at.back, s: 0, v: 0, here: false, gone: false, stopped: false, hurt: 0, fire: 0, fuse: 0, wreck: false, by: null, men: [], slain: [], flat: at.wheels.map(() => 0), gun: kind === 'jeep' ? { yaw: 0, lift: 0, kick: 9 } : null };
    v.solids = made.solids.map(([x, z, hx, hz, low, top, what]) => ({ ...block(0, 0, 0, hx, hz, 0, 1, { car: v, what, metal: what !== 'boards' && what !== 'crates', wood: what === 'boards' || what === 'crates', soft: what === 'boards', moves: true }), own: [x, z, low, top] }));
    v.loose = ['hood', 'doorL', 'doorR', 'spare'].filter((n) => (n === 'spare' ? look.spare : look.parts[n])).map((n) => { const g = n === 'spare' ? look.spare : look.parts[n]; return { name: n, g, p: g.position.clone(), q: g.quaternion.clone(), ...HELD[kind === 'jeep' ? 'jeep' : 'truck'][n] }; });
    v.fate = { p: V(), q: Q() }; clean(v); return v;
  }
  /** As good as new, and nowhere to be seen. */
  function clean(v) {
    const { look } = v; for (const s of v.solids) if (s.there) { world.remove(s); fx?.gone(s); } Object.assign(v, { s: 0, v: 0, y: null, pitch: 0, roll: 0, here: false, gone: false, stopped: false, told: false, hurt: 0, fire: 0, fuse: 0, blaze: 0, wreck: false, by: null, dead: false, stray: null, react: 0, turn: 0, steer: 0, hop: null, holes: [], men: [], slain: [], wait: 0, dust: 0, sway: { x: 0, z: 0, vx: 0, vz: 0 }, doors: { L: 0, R: 0 }, open: { L: 0, R: 0 }, moved: V(1e4, 0, 0), lit: null, smoke: 0, tilt: [0, 0], low: 0, was: 0 });
    v.flat.fill(0); for (const o of v.loose) { v.body.add(o.g); o.g.position.copy(o.p); o.g.quaternion.copy(o.q); o.g.visible = o.name !== 'spare' || v.kind === 'jeep'; o.body = null; } look.object.visible = false; look.burn.set(0, 0); look.parts.glass.visible = true; if (look.parts.tarp) look.parts.tarp.visible = true; if (look.parts.torn) { look.parts.torn.visible = false; look.parts.tank.visible = true; } v.body.position.set(0, 0, 0); v.body.rotation.set(0, 0, 0); if (v.gun) { Object.assign(v.gun, { yaw: 0, lift: 0, kick: 9 }); swing(v); }
  }

  // ── Where it is ─────────────────────────────────────────────────────────
  /** The middle of the road, so far along it. It goes on straight the way it came, for those who have yet to come in. */
  function along(s, to) { const f = Math.min(s / unit, road.line.length - 1.001), i = Math.max(0, Math.floor(f)), k = f - i, u = road.line[i], w = road.line[i + 1]; to.set(lerp(u.x, w.x, k), 0, lerp(u.z, w.z, k)); return to; }
  function pose(v, dt) {
    const { at } = v, half = at.w * 0.5 + Math.abs(at.wheels[0][0]) - 0.1, F = at.front, B = at.rear, o = v.stray, f = o ? a.set(o.x + Math.sin(o.yaw) * F, 0, o.z + Math.cos(o.yaw) * F) : along(v.s + F, a), r = o ? b.set(o.x + Math.sin(o.yaw) * B, 0, o.z + Math.cos(o.yaw) * B) : along(v.s + B, b), dx = f.x - r.x, dz = f.z - r.z, n = Math.hypot(dx, dz) || 1, yaw = Math.atan2(dx, dz), c = Math.cos(yaw), s = Math.sin(yaw), h = (p, side) => groundAt(p.x + c * side, p.z - s * side), fl = h(f, half), fr = h(f, -half), rl = h(r, half), rr = h(r, -half);
    const yf = (fl + fr) / 2, yr = (rl + rr) / 2, k = -B / (F - B), y = lerp(yr, yf, k), pitch = Math.atan2(yf - yr, F - B), roll = Math.atan2((fl + rl - fr - rr) / 2, half * 2), first = v.y === null, ease = first ? 1 : 1 - Math.exp(-dt * 11);
    v.y = first ? y : lerp(v.y, y, ease); v.pitch = lerp(v.pitch, pitch, ease); v.roll = lerp(v.roll, roll, ease); if (!o) v.steer = lerp(v.steer, clamp(Math.atan2(Math.sin(headed(v.s + F) - yaw), Math.cos(headed(v.s + F) - yaw)), -0.55, 0.55), first ? 1 : 1 - Math.exp(-dt * 6)); v.yaw = yaw;
    v.p.set(lerp(r.x, f.x, k), v.y, lerp(r.z, f.z, k)); v.object.rotation.set(-v.pitch, yaw, v.roll);
  }
  const headed = (s) => { const u = along(s - 0.9, V()), w = along(s + 0.9, V()); return Math.atan2(w.x - u.x, w.z - u.z); };
  /** The body rides on its springs, and the wheels stay down. */
  function ride(v, dt, acc) {
    const w = v.sway, t = clock; const rough = Math.min(1, v.v / 5) * (v.stray?.rough ? 4 : 1), to = [-acc * 0.0105 + rough * 0.006 * Math.sin(v.s * 2.3 + v.i), rough * 0.008 * Math.sin(v.s * 1.7 + v.i * 2) - v.steer * v.v * 0.006];
    for (let i = 0, n = Math.ceil(dt / 0.012), d = dt / n; i < n; i++) { w.vx += ((to[0] - w.x) * 95 - w.vx * 6.5) * d; w.vz += ((to[1] - w.z) * 80 - w.vz * 6) * d; w.x += w.vx * d; w.z += w.vz * d; } void t;
    // Lower where a tire is flat or burnt away, and off the ground for a moment as it goes up
    const lows = v.flat, wh = v.at.wheels, corner = (z, s) => wh.reduce((n, [x, u], i) => (Math.sign(u) === z && Math.sign(x) === s ? Math.max(n, lows[i]) : n), 0), fl = corner(1, 1), fr = corner(1, -1), rl = corner(-1, 1), rr = corner(-1, -1);
    const o = v.hop; if (o) { o.vy -= 9.8 * dt; o.y += o.vy * dt; o.k = Math.min(1, o.k + dt * 1.6); if (o.y <= 0) { o.y = 0; if (o.vy < -1.2) { fx?.clang(v.p.clone(), 0.9); fx?.road(v.p.clone(), V(), 2.4); } o.vy *= -0.22; if (Math.abs(o.vy) < 0.4 && o.k >= 1) v.hop = null; } v.low = o.y; }
    const k = o ? smooth(0, 1, o.k) : v.wreck ? 1 : 0; v.body.position.y = (o?.y ?? 0) - (fl + fr + rl + rr) / 4; v.body.rotation.x = w.x + (fl + fr - rl - rr) / 2 / (v.at.front - v.at.rear) + v.tilt[0] * k; v.body.rotation.z = w.z - ((fl + rl - fr - rr) / 2 / (2 * Math.abs(wh[0][0]))) + v.tilt[1] * k;
  }
  function wheels(v) {
    const { at, look } = v, c = Math.cos(v.yaw), s = Math.sin(v.yaw), tp = Math.tan(v.pitch), tr = Math.tan(v.roll);
    at.wheels.forEach(([x, z, steers], i) => {
      const g = groundAt(v.p.x + c * x + s * z, v.p.z - s * x + c * z), y = clamp(g - (v.p.y + z * tp + x * tr), -0.13, 0.13) + at.r - v.flat[i] + (v.hop?.y ?? 0) * 0.8; m4.compose(a.set(x, y, z), q.setFromEuler(e.set(v.turn * (x < 0 ? -1 : 1), (x < 0 ? PI : 0) + (steers ? v.steer : 0), 0)), v.lost === i ? b.set(1e-4, 1e-4, 1e-4) : one); for (const w of look.wheels) w.setMatrixAt(i, m4);
    }); for (const w of look.wheels) w.instanceMatrix.needsUpdate = true;
  }
  function swing(v) { const { yoke, gun } = v.look.parts, g = v.gun; yoke.rotation.y = g.yaw; gun.rotation.x = -g.lift; gun.position.z = -0.035 * Math.max(0, 1 - g.kick / 0.07); }
  /** Moves what is solid about it along with it, once it has gone far enough to matter. */
  function drag(v, always = false) {
    if (!always && v.moved.distanceToSquared(v.p) < 0.012) return; v.moved.copy(v.p); const c = Math.cos(v.yaw), s = Math.sin(v.yaw), tp = Math.tan(v.pitch), low = v.wreck && !v.hop ? 0.1 : 0;
    for (const o of v.solids) { const [x, z, y0, y1] = o.own, y = v.p.y + z * tp + x * Math.tan(v.roll) * 0.5 - low, set = (k) => { k.x = v.p.x + c * x + s * z; k.z = v.p.z - s * x + c * z; k.c = c; k.s = s; k.low = y + y0; k.top = y + y1; }; if (o.there) world.shift(o, set); else { set(o); world.add(o); } }
  }
  /** A point of its own, in the world. */
  const out = (v, x, y, z, to = V()) => to.set(x, y, z).applyMatrix4(v.body.matrixWorld);

  // ── Driving ─────────────────────────────────────────────────────────────
  const top = () => convoy.speed * (hasty ? convoy.hurry : 1);
  function enter(v, ahead) { v.here = true; v.object.visible = true; v.s = v.tail + 0.4; if (ahead?.here) v.s = Math.min(v.s, ahead.s - ahead.tail - v.nose - CLEAR - SPARE - (stopping ? 6 : 0)); v.v = top(); pose(v, 0); ride(v, 0.016, 0); wheels(v); drag(v, true); v.object.updateMatrixWorld(true); }
  function leave(v) { v.gone = true; v.here = false; v.object.visible = false; for (const s of v.solids) if (s.there) { world.remove(s); fx?.gone(s); } }
  function drive(v, dt) {
    if (v.stray) return coast(v, dt); const ahead = list.slice(0, v.i).reverse().find((o) => o.here), halts = stopping && (v.react -= dt) <= 0; let want = halts ? (ahead ? convoy.speed * 0.75 : 0) : top(); if (v.dead) want = 0;
    if (ahead) { const free = ahead.s - ahead.tail - v.s - v.nose - CLEAR; want = Math.min(want, halts ? 99 : Math.max(0, ahead.v + (free - SPARE) * 0.55), Math.sqrt(2 * BRAKE * 0.6 * Math.max(0, free - 0.2))); if (halts && free < 0.45 && ahead.v < 0.5) want = 0; } // they close up as they stop
    const was = v.v, acc = clamp((want - v.v) / 0.22, v.dead && !stopping ? -2.6 : -BRAKE, PULL); v.v = Math.max(0, v.v + acc * dt); if (v.v < 0.06 && want === 0) v.v = 0; if (was > 2.5 && acc < -3 && !v.told) { v.told = true; fx?.brakes(v.p.clone()); }
    v.s += v.v * dt; v.turn += (v.v * dt) / v.at.r; if (v.s + v.at.rear > road.long - 1) return leave(v);
    travel(v, dt, was); if (!v.v && want === 0) settle(v);
  }
  /** Stands where it is, for good. */
  function settle(v) { if (v.stopped) return; v.stopped = true; for (const s of v.solids) s.moves = false; drag(v, true); stir(v.p); for (const d of [-2.6, 2.6]) stir(out(v, 0, 0, d)); }
  /** Puts it where it has got to, with the dust it raises. */
  function travel(v, dt, was) {
    if (v.v > 0) { pose(v, dt); if ((v.dust -= v.v * dt * (v.stray?.rough ? 1.7 : 1)) < 0) { v.dust = R(0.5, 0.9); const w = v.at.wheels[Math.random() < 0.5 ? v.at.wheels.length - 1 : v.at.wheels.length - 2]; v.object.updateMatrixWorld(true); const p = V(w[0], 0.08, w[1] - 0.3).applyMatrix4(v.object.matrixWorld); fx?.road(p, V(Math.sin(v.yaw) * v.v * 0.25, 0, Math.cos(v.yaw) * v.v * 0.25), clamp(v.v / 6)); } } v.acc = v.v > 0 || was > 0 ? clamp((v.v - was) / Math.max(dt, 1e-4), -12, 12) : 0;
  }
  /** Nobody at the wheel: it runs on by itself, off the road to one side. */
  function adrift(v, side = 0) { v.dead = true; if (v.stray || v.stopped || v.wreck || !v.here || v.v < 1.5) return; v.stray = { x: v.p.x, z: v.p.z, yaw: v.yaw, side: side || (Math.random() < 0.5 ? 1 : -1), t: side ? 0.4 : 0, turned: 0, rough: false }; }
  function coast(v, dt) {
    const o = v.stray, { at } = v, was = v.v, bare = (road.off(o.x, o.z)?.d ?? 99) < 2.2; o.t += dt; o.rough = !bare; v.steer = lerp(v.steer, Math.abs(o.turned) < ASIDE ? o.side * VEER * smooth(0.1, 0.9, o.t) : 0, 1 - Math.exp(-dt * 4));
    // It turns about its rear wheels, slows on the rough, and more so uphill
    const by = ((v.v * Math.tan(v.steer)) / (at.front - at.rear)) * dt, x = o.x + Math.sin(o.yaw) * (at.rear + v.v * dt), z = o.z + Math.cos(o.yaw) * (at.rear + v.v * dt); o.yaw += by; o.turned += by; o.x = x - Math.sin(o.yaw) * at.rear; o.z = z - Math.cos(o.yaw) * at.rear;
    v.s += v.v * dt * Math.cos(o.turned); v.turn += (v.v * dt) / at.r; v.v = Math.max(0, v.v + Math.min(0, -(o.t < SLUMPS ? 0.2 : bare ? 0.7 : 1.7 + Math.max(0, o.t - 2.5)) - (bare ? 0 : 9.8 * Math.sin(v.pitch))) * dt); if (v.v < 0.15) v.v = 0; if (v.v) meet(v); travel(v, dt, was); if (!v.v) settle(v);
  }
  /** Whatever is in front of its nose. Drums fly, a thin tree goes down, and anything else stops it dead. */
  function meet(v) {
    const o = v.stray, c = Math.cos(o.yaw), s = Math.sin(o.yaw), wide = v.kind === 'jeep' ? 0.66 : 0.98;
    for (const side of [0, -wide, wide]) {
      const x = o.x + c * side + s * (v.nose + 0.08), z = o.z - s * side + c * (v.nose + 0.08), y = groundAt(x, z); for (const k of world.around(x, z, 0.3)) {
        if (k.car === v || k.soft || k.top < y + 0.42 || k.low > y + 1.5 || world.gap(k, x, z, y + 0.7) > 0.12) continue; const p = V(x, y + 0.85, z), dir = V(s, 0, c), speed = v.v, keeps = ram?.(k, p, dir, speed) ?? 0; v.v *= keeps; fx?.clang(p, clamp(speed / 6) * (1 - 0.5 * keeps)); if (keeps > 0.4) return;
        v.v = 0; v.sway.vx += speed * 0.13; v.sway.vz -= Math.sign(side) * speed * 0.05; fx?.road(p.clone().setY(y + 0.1), dir.multiplyScalar(-0.8), clamp(speed / 4) * 1.6); if (speed > WRECKS) { v.look.parts.glass.visible = false; v.hurt = Math.max(v.hurt, v.made.stout * (SMOKES + 0.02)); } return;
      }
    }
  }

  // ── Damage ──────────────────────────────────────────────────────────────
  const share = (v) => v.hurt / v.made.stout;
  function harm(v, much, by) { if (v.wreck || !v.here) return; v.hurt += much; if (by) v.by = by; if (share(v) > SMOKES) v.dead = true; if (share(v) > ALIGHT) ignite(v); if (share(v) >= 1) v.fuse ||= 0.12; }
  function ignite(v, from = 0.02) { if (v.wreck || v.fire) return; v.fire = from; v.dead = true; v.lit = { p: V(), fuse: v.made.burns, far: v.kind === 'fuel' ? 8.5 : 5 }; }
  /** How far a point is from the outside of it, m, and where that is in its own space. */
  const own = V(); function off(v, p) { own.copy(p); v.object.worldToLocal(own); const tall = v.kind === 'jeep' ? 1.05 : v.kind === 'fuel' ? 2.6 : 2.2; return Math.hypot(Math.max(0, Math.abs(own.x) - (v.kind === 'jeep' ? 0.78 : 1.15)), Math.max(0, own.y - tall, 0.3 - own.y), Math.max(0, own.z - v.nose, -own.z - v.tail)); }
  function fling(v, o, push) {
    const g = o.g, size = V(...o.half), mid = V(...o.mid), wide = v.kind === 'jeep' ? 0.8 : 1; if (o.name === 'spare' && v.kind !== 'jeep') { v.lost = 0; g.visible = true; g.position.set(v.at.wheels[0][0], v.at.r, v.at.wheels[0][1]); g.quaternion.identity(); }
    object.updateMatrixWorld(true); object.attach(g); const rest = Q().copy(g.quaternion), at = mid.clone().applyQuaternion(rest).add(g.position), sideways = V(mid.x + o.p.x || rnd(), 0, 0).normalize(), dir = V(o.name === 'hood' ? rnd(0.4) : sideways.x, 0, o.name === 'hood' ? 0.4 : rnd(0.6)).applyAxisAngle(UP, v.yaw);
    o.body = debris.add({ p: at, q: rest, half: size, thin: o.name !== 'spare', bounce: o.name === 'spare' ? 0.35 : 0.16, v: dir.multiplyScalar(R(2.2, 4.4) * push * wide).add(V(0, (o.name === 'hood' ? R(6, 8.4) : R(3.4, 5.6)) * Math.sqrt(push), 0)), w: V(rnd(5), rnd(3), rnd(5)), move: (p, r) => { g.quaternion.copy(r); g.position.copy(mid).applyQuaternion(r).negate().add(p); }, land: (speed, p) => fx?.clang(p, clamp(speed / 7)), rest: () => { o.body = null; } });
    if (!o.body) g.visible = false;
  }
  function blow(v) {
    const { look } = v, big = v.kind === 'fuel'; v.wreck = true; v.hurt = v.made.stout; v.fire = 0; v.fuse = 0; v.blaze = big ? 70 : 46; v.v = 0; v.dead = true; v.lit = { p: v.p.clone().setY(v.p.y + 0.8), fuse: 99, far: 4.2 }; for (const s of v.solids) if (s.what === 'boards') s.soft = true;
    look.burn.set(1, 1); look.parts.glass.visible = false; if (look.parts.tarp) look.parts.tarp.visible = false; if (look.parts.torn) { look.parts.torn.visible = true; look.parts.tank.visible = false; }
    v.object.updateMatrixWorld(true); const p = big ? out(v, 0, 2.0, TANK.z) : out(v, 0, 1.3, v.kind === 'jeep' ? 0.5 : 1.4); for (const o of v.loose) fling(v, o, big ? 1.5 : 1); v.flat = v.flat.map(() => R(0.07, 0.15)); v.tilt = [rnd(0.035), rnd(0.06)]; v.hop = { y: 0.01, vy: big ? 3.4 : v.kind === 'jeep' ? 4.2 : 2.6, k: 0 };
    if (big) for (const s of v.solids) if (s.what === 'tank') { s.own[3] = Math.min(s.own[3], 2.05); s.tall ??= true; } const { by } = v; if (v.gun) { v.gun.lift = 0.5; v.gun.yaw += rnd(0.5); swing(v); } fx?.up(v, p, by); drag(v, true);
  }
  /** Flames and smoke. */
  function burn(v, dt, eye) {
    const { made, look } = v, k = share(v), at = V(), far = eye ? eye.distanceTo(v.p) : 0, fewer = far > 60 ? 0.45 : far > 35 ? 0.7 : 1;
    if (v.fuse > 0 && (v.fuse -= dt) <= 0) return blow(v);
    if (v.fire && !v.wreck) {
      v.fire += dt / made.burns; v.hurt = Math.max(v.hurt, made.stout * Math.min(0.97, v.fire)); if (v.fire >= 1) return blow(v); v.lit.fuse = (1 - v.fire) * made.burns; v.lit.p.copy(out(v, 0, 0.8, v.fire > 0.5 && v.kind === 'fuel' ? -0.6 : 1.4)); lit.push(v.lit);
      look.burn.set(smooth(0.05, 0.75, v.fire), smooth(0.45, 1.05, v.fire) * 0.8); if (v.fire > 0.3) look.parts.glass.visible = false; if (look.parts.tarp && v.fire > 0.7) look.parts.tarp.visible = false;
    }
    const heat = v.wreck ? smooth(0, 14, v.blaze) * (0.55 + 0.45 * smooth(20, 46, v.blaze)) : v.fire ? 0.35 + 0.65 * smooth(0, 0.7, v.fire) : 0;
    if (heat > 0) {
      if (v.wreck) { v.blaze = Math.max(0, v.blaze - dt); lit.push(v.lit); } const n = v.wreck ? made.spots.length : 1 + Math.floor(v.fire * (made.spots.length - 0.5)); let first = null;
      for (v.wait -= dt; v.wait < 0; v.wait += 0.062 / (fewer * Math.min(3, n))) { const [x, y, z, big] = made.spots[Math.floor(Math.random() * n)]; out(v, x + rnd(0.32), y + rnd(0.1) - (v.wreck ? 0.15 : 0), z + rnd(0.4), at); fx?.flame(at.clone(), V(rnd(0.15), R(0.5, 1.2), rnd(0.15)), big * R(0.6, 1.15) * heat); }
      if ((v.smoke -= dt) < 0) { v.smoke = 0.21 / (fewer * (0.5 + heat)); const [x, y, z] = made.spots[Math.floor(Math.random() * n)]; fx?.pall(out(v, x, y + 0.7, z), 0.6 + 0.8 * heat); }
      const [x, y, z] = made.spots[Math.min(n - 1, 1)]; first = out(v, x, y + 0.5, z); fires.push({ p: first, size: heat });
    } else if (k > SMOKES && (v.smoke -= dt) < 0) { v.smoke = lerp(0.26, 0.14, clamp((k - SMOKES) / 0.4)) / fewer; fx?.pall(out(v, rnd(0.25), v.kind === 'jeep' ? 1.05 : 1.6, v.kind === 'jeep' ? 1.2 : 2.3), 0.5, 0.17 - 0.12 * clamp(k)); }
    // Fuel out of the holes in the tank
    if (v.holes.length && !v.wreck) for (const h of v.holes) if ((h.wait -= dt) < 0) { h.wait = 0.05; out(v, ...h.p, at); fx?.leak(at.clone(), h.n.clone().applyQuaternion(v.object.quaternion).multiplyScalar(1.6), v.p.y); }
  }

  const eye = V(); return {
    object, list, /** Those on fire, wrecks too: { p, fuse (how long until it goes up, s; 99 once it has), far (from how far off a man gets away from it, m) }. */ lit, /** Every fire on them, wrecks too: { p, size }. */ fires,
    get fx() { return fx; }, set fx(f) { fx = f; },
    /** On their way, out of the end of the road. */ roll() { if (!on && list.length) { on = true; stopping = hasty = false; } }, get rolling() { return on; },
    /** They are under attack: they drive on, as fast as they dare. */ hurry() { hasty = true; },
    /** One of them can't go on: the rest stop, those nearest to it first, and stay where they are. */ halt(by) { if (stopping || !on) return; stopping = true; list.forEach((v, i) => { v.react = 0.3 + 0.2 * Math.abs(i - (by?.i ?? 0)) + Math.random() * 0.35; }); }, get halted() { return stopping; },
    /** Its driver is gone. */ adrift, /** The middle of the road, so far along it. */ along: (s) => along(s, V()),
    /** An explosion at p. hit: what it went off against, from trace(). */
    blast(p, { power = 1, steel = 1, hit = null, by = null } = {}) {
      for (const v of list) {
        if (!v.here || v.wreck) continue; const d = off(v, p), reach = power > 3 ? 13 : 2.3 + 1.4 * power, near = hit?.solid?.car === v || d < 0.4; if (d > reach) continue; const x = own.x, y = own.y, z = own.z, much = power * steel * (near ? 1 : 0.85 * (1 - d / reach)); if (much > THROWN && v.v > 1.5) adrift(v, x > 0 ? -1 : 1);
        v.sway.vz -= clamp(x, -1, 1) * 0.55 * much; v.sway.vx += clamp(z / 2, -1, 1) * 0.3 * much; v.at.wheels.forEach(([wx, wz], i) => { if (Math.hypot(wx - x, wz - z) < 1.5 && y < 1.4) v.flat[i] = Math.max(v.flat[i], v.at.r * 0.24); }); if (much > 0.5) { v.look.parts.glass.visible = Math.random() < 0.3 && v.look.parts.glass.visible; }
        if (v.kind === 'fuel') { const t = Math.hypot(Math.max(0, Math.abs(x) - TANK.rx), Math.max(0, Math.abs(y - TANK.y) - TANK.ry), Math.max(0, Math.abs(z - TANK.z) - TANK.long / 2)); if (t < (power > 1.2 ? 1.6 : 1) && much > 0.3) { v.by = by ?? v.by; v.fuse ||= 0.07; continue; } harm(v, much, by); if (much > 0.4) ignite(v, 0.06); continue; }
        harm(v, much, by);
      }
    },
    /** A bullet in one of them. what: which part of it. */
    pierce(v, what, point, normal, damage, man) {
      if (v.wreck) return; const by = man?.side === 'player' ? man : null; if (!by) return;
      if (what === 'tank' && v.kind === 'fuel') { v.holes.push({ p: v.object.worldToLocal(point.clone()).toArray(), n: normal.clone().applyQuaternion(v.object.quaternion.clone().invert()), wait: 0 }); v.shots = (v.shots ?? 0) + Math.max(1, damage / 26); if (v.holes.length > 5) v.holes.shift(); if (v.shots > HOLES && !v.fire) { ignite(v, 0.55); v.by = by; } return; }
      if (what === 'wheel' && damage > 10) { const p = v.object.worldToLocal(point.clone()), i = v.at.wheels.findIndex(([x, z]) => Math.sign(x) === Math.sign(p.x) && Math.abs(z - p.z) < v.at.r); if (i >= 0 && !v.flat[i]) { v.flat[i] = v.at.r * 0.22; v.sway.vz -= Math.sign(p.x) * 0.25; fx?.hiss?.(point.clone()); } }
      harm(v, (damage / 2100) * (what === 'engine' ? 2 : 0.7), by);
    },
    /** For one of its seats: who sits there is put where it is now. seat: what this gave for him last time, or nothing. */
    seat(v, name, was = null) {
      const s = SEATS[v.kind][name], o = was ?? { p: V(), q: Q(), v: { x: 0, z: 0 }, ...s, name, own: s }; let turn = s.turn, [x, y, z] = s.at ?? [0, 0, 0]; if (s.gun) { const [gx, , gz] = JEEP.gun, d = -0.66; turn = v.gun.yaw; x = gx + Math.sin(turn) * d; z = gz + Math.cos(turn) * d; y = JEEP.floor; } out(v, x, y, z, o.p); v.body.getWorldQuaternion(o.q).multiply(q.setFromAxisAngle(UP, turn)); o.yaw = v.yaw + turn; o.v.x = Math.sin(v.yaw) * v.v; o.v.z = Math.cos(v.yaw) * v.v; return o;
    },
    /** Where his hands go there: on the wheel, or on the grips of the gun; or null. */
    hands(v, name) {
      const s = SEATS[v.kind][name]; if (s.gun) { v.look.parts.gun.updateWorldMatrix(true, false); const r = v.look.parts.gun.getWorldQuaternion(Q()), hold = (k) => ({ side: k, p: V(k * GUN.grip[0], GUN.grip[1], GUN.grip[2]).applyMatrix4(v.look.parts.gun.matrixWorld), q: r, bar: V(0, 1, 0), palm: V(-k, 0, 0.4) }); return { ...hold(-1), and: hold(1) }; }
      if (!s.wheel) return null; const r = v.body.getWorldQuaternion(Q()), hold = (k) => { const h = helmHold(v.kind === 'jeep', k); return { side: k, p: out(v, ...h.p), q: r, bar: V(...h.bar), palm: V(...h.palm) }; }; return { ...hold(-1), and: hold(1) };
    },
    /** Swings a door open (1) or to (0). */ door(v, side, to) { v.open[side > 0 ? 'L' : 'R'] = to; },
    /** Lays the gun: yaw from straight ahead, + to the left, and lift. */ aim(v, yaw, lift) { v.gun.yaw = yaw; v.gun.lift = clamp(lift, -0.5, 0.7); swing(v); },
    /** The end of its barrel, and the way it points. */ muzzle(v) { const g = v.look.parts.gun; g.updateWorldMatrix(true, false); return { pos: V(0, 0.035, GUN.muzzle).applyMatrix4(g.matrixWorld), dir: V(0, 0, 1).transformDirection(g.matrixWorld) }; },
    /** A point of its own space, in the world. */ point: out,
    /** How loud their engines are from here, and which is nearest: { level, at }. */
    engine(ear) { let near = null, best = 1e9, n = 0; for (const v of list) if (v.here && !v.wreck && !(v.stopped && (v.was += 0.016) > 5) && !(v.fire > 0.2)) { n++; const d = v.p.distanceTo(ear); if (d < best) { best = d; near = v; } } return near ? { level: (near.v > 1 ? 1 : 0.6) * (0.8 + 0.07 * n), at: near.p } : null; },
    /** Moves them all on. Before the men, who sit in them. */
    update(dt, camera) {
      lit.length = fires.length = 0; if (!on || dt <= 0) return; clock += dt; if (camera) eye.copy(camera);
      for (const v of list) {
        if (v.gone) continue; if (!v.here) { const ahead = list[v.i - 1]; if (ahead && !ahead.gone && !stopping && !(ahead.s - ahead.tail - (v.tail + v.nose) > CLEAR + SPARE)) continue; if (ahead && !ahead.here && !ahead.gone) continue; enter(v, ahead); v.fresh = true; }
        const still = v.stopped; if (!still) drive(v, dt); if (v.gone) continue; const shaky = Math.abs(v.sway.vx) + Math.abs(v.sway.vz) + Math.abs(v.sway.x) + Math.abs(v.sway.z) > 2e-4; let moved = !still || shaky || v.hop;
        for (const k of ['L', 'R']) { const g = v.look.parts[`door${k}`]; if (g && !v.wreck && Math.abs(v.doors[k] - v.open[k]) > 1e-3) { v.doors[k] += clamp(v.open[k] - v.doors[k], -dt * 3.2, dt * 3.2); g.rotation.y = (k === 'L' ? -1 : 1) * 1.12 * smooth(0, 1, v.doors[k]); } }
        if (moved) { const hopping = !!v.hop; ride(v, dt, still ? 0 : v.acc ?? 0); wheels(v); drag(v, hopping); } if (v.gun && v.gun.kick < 0.2) { v.gun.kick += dt; swing(v); } v.object.updateMatrixWorld(true); burn(v, dt, eye);
      }
    },
    reset() { on = stopping = hasty = false; lit.length = fires.length = 0; for (const v of list) { if (v.look.parts.torn) for (const s of v.solids) s.own[3] = v.made.solids[v.solids.indexOf(s)][5]; for (const s of v.solids) s.moves = true; v.lost = null; v.shots = 0; clean(v); } },
  };
}
