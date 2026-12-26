// A convoy on the road: how its vehicles drive, what they stand, and how they burn. They look as trucks.js has them; who sits in them, and what he does about it when somebody shoots, is up to game/convoy.js.
// Each keeps to the road behind the one ahead, over whatever the ground does, for as long as there is somebody at the wheel. Without him it runs off to one side, into whatever stands there. One grenade cripples a vehicle, and it takes another or two to finish it. Badly hurt it burns, the fire grows, and in the end it goes up.
// The tank of the fuel truck goes up at once, and takes whatever is near with it; its cab only burns, but the fire works its way back.
// A map can also have some standing about for him to drive (`cars`). What the wheel and the pedals do is under Driving himself, below; how he gets in and out is in play/drive.js.
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../kit/noise.js';
import { block } from '../kit/world.js';
import { GUN, HELD, JEEP, TANK, TRUCK, buildTruck, helmHold } from './trucks.js';
import { HEAVY } from './combat.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0), PI = Math.PI, SIDES = [-1, 1], R = (a, b) => lerp(a, b, Math.random()), rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const SMOKES = 0.28, ALIGHT = 0.62; // how much of what it stands has to be gone before it smokes, and stops for good, and before it catches fire
const CLEAR = 4.2, SPARE = 4.4, BRAKE = 4.4, PULL = 1.2; // CLEAR: the least room behind the one ahead, m. SPARE: how much more there is on the move. BRAKE, PULL: m/s²
const HOLES = 11; // rifle rounds in the tank before it catches
const VEER = 0.36, ASIDE = 0.7, SLUMPS = 0.8, WRECKS = 3.2, THROWN = 0.3; // off the road. VEER: how far the wheels turn, and ASIDE: how far off the road's way it comes round, radians. SLUMPS: how long his foot stays down, s. WRECKS: from what speed it does itself harm, m/s. THROWN: how much of a grenade it takes, beside it, to put it there

/**
 * One he drives himself, old and tired. top: how fast it goes on the road and off it, and back: in reverse, m/s. pull, stop, roll: what the engine, the brakes and doing nothing do to that, m/s², low: how much more it pulls from a standstill, climb: and against a hill, in its lowest gear, for the root of the sine of its angle: enough to get up 45 degrees at a walk or a trot, and no quicker anywhere else. drags: what the open ground takes. clings: from what angle its tires begin to lose hold, and where they have none to speak of, radians: it may get up there, or slew round and go over. steep: a bank it can't get its nose up, m a m. lock: how far the front wheels turn, radians, though never so far at speed that it would have to
 * hold on by more than `grip`, on the road and off it, m/s². sound: from what speed running into something harms it, m/s, and how much. rounds: for its gun. wide: how far round that goes, to either side.
 */
const HIS = { top: [9.6, 7], back: 2.6, pull: 2.6, low: 1.7, drags: 0.5, stop: 7, roll: 1.3, climb: 5.5, clings: [0.8, 1.06], steep: 1.6, lock: 0.52, grip: [5, 4.6], sound: [4.5, 0.03], rounds: 240, wide: 2.5 }, GEARS = [0, 2.7, 5.6, 10], SHIFT = 0.42; // GEARS: from what speed it is in each, m/s. SHIFT: how long it takes to change up, and doesn't pull, s
/**
 * How it tips over: end on, it is a box on the ground, and rolls over its edges from one side to the next. EDGE: those edges round its middle, [left, up], from the right wheels round to the left ones and over the top. MIDDLE: how high that is, m. Higher, it goes over sooner. HEFT: how slow it is to start turning.
 * LOST: from what angle nobody can drive it any more, radians. TOSS: what a grenade right beside it does: throws it up, turns it over, up on its nose or tail, and aside.
 */
const MIDDLE = 1.15, EDGE = [[-0.72, -MIDDLE], [0.72, -MIDDLE], [0.5, 0.55], [-0.5, 0.55]], REST = EDGE.map(([x, y], i) => { const [u, w] = EDGE[(i + 1) % 4]; return -Math.atan2(w - y, u - x); }), HEFT = 0.45, LOST = 0.5, OVER = 0.9, TOSS = { up: [1, 2], over: 2, end: 1.3, aside: 2.2 }, RIGHTED = 1.5; // OVER: from what angle it lies on its side or its back. RIGHTED: how long it takes to push it up again, s
const HULL = 0.78, ALONG = [1.0, 0.07, -0.84]; // what it meets things with: three circles this big, so far forward of its middle, m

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
 * and for its `cars`: [{ kind: 'jeep', at: [x, z], yaw }], standing about for him to take. groundAt: the bare ground. waterAt: how high the water stands. world, debris: as in field.js. stir(at): the ways round things there have changed. ram(solid, p, dir, speed): one has run into something at p; says what share of its speed it keeps.
 * Set `fx` to { flame, pall, road, leak(p, v, floor), clang(p, k), gone(solid), up(vehicle, p, by), brakes(p) }: see combat.js.
 */
export function buildVehicles({ place, groundAt, waterAt = () => -Infinity, world, debris, stir, ram }) {
  const object = new THREE.Group(), { convoy, road } = place; object.name = 'vehicles'; let fx = null, clock = 0, on = false, stopping = false, hasty = false; const lit = [], fires = [];
  const list = [...(convoy?.kinds ?? []).map((kind) => ({ kind })), ...(place.cars ?? [])].map(({ kind, at }, i) => make(kind, i, at ? place.cars[i - (convoy?.kinds.length ?? 0)] : null)), his = list.filter((v) => v.his), unit = road ? road.long / (road.line.length - 1) : 1, m4 = new THREE.Matrix4(), one = V(1, 1, 1), e = new THREE.Euler(0, 0, 0, 'YXZ'), q = Q(), a = V(), b = V();
  function make(kind, i, spot) {
    const made = MADE[kind], look = buildTruck(kind), { at } = look; look.object.visible = false; look.object.rotation.order = 'YXZ'; look.object.traverse((m) => { if (m.castShadow) m.layers.enable(2); }); object.add(look.object); const shade = gloom(at); look.object.add(shade); // seen from a good way off, they throw their shadows into the map for the men too (play/stage.js)
    const v = { kind, i, his: spot, shade, wheel: { gas: 0, turn: 0, halt: false }, driver: null, made, name: made.name, look, at, object: look.object, body: look.object.children[0], p: look.object.position, yaw: 0, nose: at.nose, tail: -at.back, s: 0, v: 0, here: false, gone: false, stopped: false, hurt: 0, fire: 0, fuse: 0, wreck: false, by: null, men: [], slain: [], flat: at.wheels.map(() => 0), gun: kind === 'jeep' ? { yaw: 0, lift: 0, kick: 9 } : null };
    v.solids = made.solids.map(([x, z, hx, hz, low, top, what]) => ({ ...block(0, 0, 0, hx, hz, 0, 1, { car: v, what, metal: what !== 'boards' && what !== 'crates', wood: what === 'boards' || what === 'crates', soft: what === 'boards', moves: true }), own: [x, z, low, top] }));
    v.loose = ['hood', 'doorL', 'doorR', 'spare'].filter((n) => (n === 'spare' ? look.spare : look.parts[n])).map((n) => { const g = n === 'spare' ? look.spare : look.parts[n]; return { name: n, g, p: g.position.clone(), q: g.quaternion.clone(), ...HELD[kind === 'jeep' ? 'jeep' : 'truck'][n] }; });
    v.fate = { p: V(), q: Q() }; if (spot && v.gun) v.mount = mounted(v); clean(v); return v;
  }
  /** As good as new, and nowhere to be seen. */
  function clean(v) {
    const { look } = v; for (const s of v.solids) if (s.there) { world.remove(s); fx?.gone(s); } Object.assign(v, { s: 0, v: 0, y: null, pitch: 0, roll: 0, here: false, gone: false, stopped: false, told: false, hurt: 0, fire: 0, fuse: 0, blaze: 0, wreck: false, by: null, dead: false, stray: null, react: 0, turn: 0, steer: 0, hop: null, holes: [], men: [], slain: [], wait: 0, dust: 0, sway: { x: 0, z: 0, vx: 0, vz: 0 }, doors: { L: 0, R: 0 }, open: { L: 0, R: 0 }, moved: V(1e4, 0, 0), lit: null, smoke: 0, tilt: [0, 0], low: 0, was: 0, up: false, vy: 0, climb: 0, driver: null, bumped: 0, phi: 0, w: 0, face: 0, wp: 0, over: false, righting: null, push: { x: 0, z: 0 }, foot: 0, gear: 0, shift: 0, revs: 0, spins: 0, rate: 0, luck: 0, bite: 0, slews: 0 }); v.shade.visible = true; Object.assign(v.wheel, { gas: 0, turn: 0, halt: false });
    v.flat.fill(0); for (const o of v.loose) { v.body.add(o.g); o.g.position.copy(o.p); o.g.quaternion.copy(o.q); o.g.visible = o.name !== 'spare' || v.kind === 'jeep'; o.body = null; } look.object.visible = false; look.burn.set(0, 0); look.parts.glass.visible = true; if (look.parts.tarp) look.parts.tarp.visible = true; if (look.parts.torn) { look.parts.torn.visible = false; look.parts.tank.visible = true; } v.body.position.set(0, 0, 0); v.body.rotation.set(0, 0, 0); if (v.gun) { Object.assign(v.gun, { yaw: 0, lift: 0, kick: 9 }); swing(v); }
  }

  // ── Where it is ─────────────────────────────────────────────────────────
  /** The middle of the road, so far along it. It goes on straight the way it came, for those who have yet to come in. */
  function along(s, to) { const f = Math.min(s / unit, road.line.length - 1.001), i = Math.max(0, Math.floor(f)), k = f - i, u = road.line[i], w = road.line[i + 1]; to.set(lerp(u.x, w.x, k), 0, lerp(u.z, w.z, k)); return to; }
  function pose(v, dt) {
    const { at } = v, half = at.w * 0.5 + Math.abs(at.wheels[0][0]) - 0.1, F = at.front, B = at.rear, o = v.stray, f = o ? a.set(o.x + Math.sin(o.yaw) * F, 0, o.z + Math.cos(o.yaw) * F) : along(v.s + F, a), r = o ? b.set(o.x + Math.sin(o.yaw) * B, 0, o.z + Math.cos(o.yaw) * B) : along(v.s + B, b), dx = f.x - r.x, dz = f.z - r.z, n = Math.hypot(dx, dz) || 1, yaw = Math.atan2(dx, dz), c = Math.cos(yaw), s = Math.sin(yaw), floor = v.his ? (x, z) => floorFor(v, x, z) : groundAt, h = (p, side) => floor(p.x + c * side, p.z - s * side), fl = h(f, half), fr = h(f, -half), rl = h(r, half), rr = h(r, -half);
    const yf = (fl + fr) / 2, yr = (rl + rr) / 2, k = -B / (F - B), y = lerp(yr, yf, k), pitch = Math.atan2(yf - yr, F - B), roll = Math.atan2((fl + rl - fr - rr) / 2, half * 2), first = v.y === null, ease = first ? 1 : 1 - Math.exp(-dt * 11);
    if (v.his && !first && dt > 0) fly(v, y, ease, dt); else v.y = first ? y : lerp(v.y, y, ease); if (v.up) { v.wp -= 0.25 * dt; v.pitch = clamp(v.pitch + v.wp * dt, -0.95, 0.95); } else { const was = v.roll; v.pitch = lerp(v.pitch, pitch, ease); v.roll = lerp(v.roll, roll, ease); if (dt > 0) v.rate = lerp(v.rate, (v.roll - was) / dt, 1 - Math.exp(-dt * 14)); } if (!o) v.steer = lerp(v.steer, clamp(Math.atan2(Math.sin(headed(v.s + F) - yaw), Math.cos(headed(v.s + F) - yaw)), -0.55, 0.55), first ? 1 : 1 - Math.exp(-dt * 6)); v.yaw = yaw;
    v.p.set(lerp(r.x, f.x, k), v.y, lerp(r.z, f.z, k)); v.object.rotation.set(-v.pitch, yaw, v.roll + v.phi);
    if (v.phi) { const x = MIDDLE * Math.sin(v.phi), y = -corner(lowest(v.phi), v.phi)[1] - MIDDLE * Math.cos(v.phi), cr = Math.cos(v.roll), sr = Math.sin(v.roll), l = x * cr - y * sr; v.p.x += Math.cos(yaw) * l; v.p.z -= Math.sin(yaw) * l; v.p.y += x * sr + y * cr; } v.shade.visible = Math.abs(v.phi) < 0.25;
  }
  const headed = (s) => { const u = along(s - 0.9, V()), w = along(s + 0.9, V()); return Math.atan2(w.x - u.x, w.z - u.z); };
  /** What is under a wheel of his: the ground, or a low stone he can drive over. */
  function floorFor(v, x, z) { let h = groundAt(x, z); const most = (v.y ?? h) + 0.42; for (const k of world.around(x, z, 0)) { if (k.car || k.soft) continue; const t = world.topOf(k, x, z); if (t > h && t < most) h = t; } return h; }
  /** Over a crest quickly enough, it leaves the ground, and comes down again as anything does. y: how high the ground would have it. */
  function fly(v, y, ease, dt) {
    if (v.up) { v.vy -= 9.8 * dt; v.y += v.vy * dt; if (v.y > y) return; const fell = Math.max(0, v.climb - v.vy); v.up = false; v.y = y; v.climb = 0; v.wp = 0; v.w *= 0.8; if (fell > 4.5) harm(v, 0.02 * (fell - 4.5)); if (fell > 1.5) { v.sway.vx += Math.min(0.5, fell * 0.06); v.bumped = Math.max(v.bumped, fell * 0.6); fx?.clang(v.p.clone(), clamp((fell - 1.5) / 7)); fx?.road(v.p.clone(), V(), clamp(fell / 5) * 1.6); } return; }
    const free = v.y + (v.climb - 9.8 * dt) * dt; if (Math.abs(v.v) > 4.5 && free > y + 0.05) { v.up = true; if (Math.abs(v.rate) > 0.35) v.w += clamp(v.rate * 0.7, -1.3, 1.3); // it goes on tipping the way the ground sent it
      v.vy = v.climb - 9.8 * dt; v.y = free; return; }
    const to = lerp(v.y, y, ease); v.climb = lerp(v.climb, (to - v.y) / dt, 1 - Math.exp(-dt * 14)); v.y = to;
  }
  /** The body rides on its springs, and the wheels stay down. */
  function ride(v, dt, acc) {
    const w = v.sway, t = clock; const rough = v.up ? 0 : Math.min(1, Math.abs(v.v) / 5) * (v.stray?.rough ? (v.his ? 2 : 4) : 1), to = [-acc * 0.0105 + rough * 0.006 * Math.sin(v.s * 2.3 + v.i), rough * 0.008 * Math.sin(v.s * 1.7 + v.i * 2) - v.steer * v.v * (v.his ? Math.abs(v.v) * 0.0035 : 0.006)];
    for (let i = 0, n = Math.ceil(dt / 0.012), d = dt / n; i < n; i++) { w.vx += ((to[0] - w.x) * 95 - w.vx * 6.5) * d; w.vz += ((to[1] - w.z) * 80 - w.vz * 6) * d; w.x += w.vx * d; w.z += w.vz * d; } void t;
    // Lower where a tire is flat or burnt away, and off the ground for a moment as it goes up
    const lows = v.flat, wh = v.at.wheels, corner = (z, s) => wh.reduce((n, [x, u], i) => (Math.sign(u) === z && Math.sign(x) === s ? Math.max(n, lows[i]) : n), 0), fl = corner(1, 1), fr = corner(1, -1), rl = corner(-1, 1), rr = corner(-1, -1);
    const o = v.hop; if (o) { o.vy -= 9.8 * dt; o.y += o.vy * dt; o.k = Math.min(1, o.k + dt * 1.6); if (o.y <= 0) { o.y = 0; if (o.vy < -1.2) { fx?.clang(v.p.clone(), 0.9); fx?.road(v.p.clone(), V(), 2.4); } o.vy *= -0.22; if (Math.abs(o.vy) < 0.4 && o.k >= 1) v.hop = null; } v.low = o.y; }
    const k = o ? smooth(0, 1, o.k) : v.wreck ? 1 : 0; v.body.position.y = (o?.y ?? 0) - (fl + fr + rl + rr) / 4; v.body.rotation.x = w.x + (fl + fr - rl - rr) / 2 / (v.at.front - v.at.rear) + v.tilt[0] * k; v.body.rotation.z = w.z - ((fl + rl - fr - rr) / 2 / (2 * Math.abs(wh[0][0]))) + v.tilt[1] * k;
  }
  function wheels(v) {
    const { at, look } = v, c = Math.cos(v.yaw), s = Math.sin(v.yaw), tp = Math.tan(v.pitch), tr = Math.tan(clamp(v.roll + v.phi, -1.2, 1.2)), hangs = Math.abs(v.phi) > LOST;
    at.wheels.forEach(([x, z, steers], i) => {
      const g = groundAt(v.p.x + c * x + s * z, v.p.z - s * x + c * z), y = (hangs ? -0.1 : clamp(g - (v.p.y + z * tp + x * tr), -0.13, 0.13)) + at.r - v.flat[i] + (v.hop?.y ?? 0) * 0.8; m4.compose(a.set(x, y, z), q.setFromEuler(e.set(v.turn * (x < 0 ? -1 : 1), (x < 0 ? PI : 0) + (steers ? v.steer : 0), 0)), v.lost === i ? b.set(1e-4, 1e-4, 1e-4) : one); for (const w of look.wheels) w.setMatrixAt(i, m4);
    }); for (const w of look.wheels) w.instanceMatrix.needsUpdate = true;
  }
  function swing(v) { const { yoke, gun } = v.look.parts, g = v.gun; yoke.rotation.y = g.yaw; gun.rotation.x = -g.lift; gun.position.z = -0.035 * Math.max(0, 1 - g.kick / 0.07); }
  /** Moves what is solid about it along with it, once it has gone far enough to matter. */
  function drag(v, always = false) {
    if (!always && v.moved.distanceToSquared(v.p) < 0.012) return; v.moved.copy(v.p); const c = Math.cos(v.yaw), s = Math.sin(v.yaw), tp = Math.tan(v.pitch), low = v.wreck && !v.hop ? 0.1 : 0;
    if (Math.abs(v.phi) > 0.3 || v.lies) { // on its side, each part takes up the room it does lying down
      v.lies = Math.abs(v.phi) > 0.3; const f = v.lies ? v.phi + v.roll : 0, cf = Math.cos(f), sf = Math.sin(f), wide = Math.abs(cf), tall = Math.abs(sf);
      v.solids.forEach((o, i) => { const [x, z, y0, y1] = o.own, hx = v.made.solids[i][2], ym = (y0 + y1) / 2, hy = (y1 - y0) / 2, l = cf * x - sf * ym, y = v.p.y + z * tp + sf * x + cf * ym, up = tall * hx + wide * hy, set = (k) => { k.x = v.p.x + c * l + s * z; k.z = v.p.z - s * l + c * z; k.c = c; k.s = s; k.hx = wide * hx + tall * hy; k.reach = Math.hypot(k.hx, k.hz); k.low = y - up; k.top = y + up; }; if (o.there) world.shift(o, set); else { set(o); world.add(o); } }); if (v.lies) return;
    }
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
    if (v.v || v.up || v.his) { pose(v, dt); if (!v.up && !v.lies && (v.dust -= Math.abs(v.v) * dt * (v.stray?.rough ? 1.7 : 1)) < 0) { v.dust = R(0.5, 0.9); const w = v.at.wheels[Math.random() < 0.5 ? v.at.wheels.length - 1 : v.at.wheels.length - 2]; v.object.updateMatrixWorld(true); const p = V(w[0], 0.08, w[1] - 0.3).applyMatrix4(v.object.matrixWorld); fx?.road(p, V(Math.sin(v.yaw) * v.v * 0.25, 0, Math.cos(v.yaw) * v.v * 0.25), clamp(Math.abs(v.v) / 6 + v.spins)); } } v.acc = v.v || was ? clamp((v.v - was) / Math.max(dt, 1e-4), -12, 12) : 0;
  }
  /** Nobody at the wheel: it runs on by itself, off the road to one side. */
  function adrift(v, side = 0) { if (v.his) return; v.dead = true; if (v.stray || v.stopped || v.wreck || !v.here || v.v < 1.5) return; v.stray = { x: v.p.x, z: v.p.z, yaw: v.yaw, side: side || (Math.random() < 0.5 ? 1 : -1), t: side ? 0.4 : 0, turned: 0, rough: false }; }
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
        if (k.car === v || k.soft || k.top < y + 0.42 || k.low > y + 1.5 || world.gap(k, x, z, y + 0.7) > 0.12) continue; const p = V(x, y + 0.85, z), dir = V(s, 0, c), speed = v.v, keeps = ram?.(k, p, dir, speed) ?? 0; v.v *= keeps; if (!k.sack) fx?.clang(p, clamp(speed / 6) * (1 - 0.5 * keeps)); if (keeps > 0.4) return;
        v.v = 0; v.sway.vx += speed * 0.13; v.sway.vz -= Math.sign(side) * speed * 0.05; fx?.road(p.clone().setY(y + 0.1), dir.multiplyScalar(-0.8), clamp(speed / 4) * 1.6); if (speed > WRECKS) { v.look.parts.glass.visible = false; v.hurt = Math.max(v.hurt, v.made.stout * (SMOKES + 0.02)); } return;
      }
    }
  }

  // ── Driving himself ─────────────────────────────────────────────────────
  /** Stands where the map has it, ready to be taken. */
  function put(v) { const { at: [x, z], yaw = 0 } = v.his; v.here = true; v.object.visible = true; v.stray = { x, z, yaw, side: 0, t: 9, turned: 0, rough: true }; pose(v, 0); ride(v, 0.016, 0); wheels(v); drag(v, true); v.stopped = true; for (const s of v.solids) s.moves = false; v.object.updateMatrixWorld(true); }
  /** v.wheel: gas (1 to -1: the brake, and once it stands, reverse), turn (1: all the way to the left), halt (on the brake, whatever else). With nobody in it the brake is on. */
  function steer(v, dt) {
    const o = v.stray, { at } = v, was = v.v, base = at.front - at.rear, bare = +((road?.off(o.x, o.z)?.d ?? 99) > 2.6), ends = v.dead || v.wreck, { gas, turn } = v.driver ? v.wheel : { gas: 0, turn: 0 }, halt = !v.driver || v.wheel.halt; o.rough = !!bare;
    if (v.righting) return right(v, dt); const wet = clamp((waterAt(o.x, o.z) - v.p.y) / 0.9), hurt = share(v) > SMOKES ? 0.66 : 1, most = HIS.top[bare] * hurt * (1 - 0.65 * wet), way = Math.sign(v.v), fast = Math.abs(v.v), lost = Math.abs(v.phi) > LOST; v.spins = 0; v.foot += clamp(gas - v.foot, -5 * dt, 2.4 * dt);
    const grade = gas && Math.sign(gas) === Math.sign(v.pitch) ? Math.sin(Math.abs(v.pitch)) : 0, slip = v.up || lost ? 0 : smooth(HIS.clings[0], HIS.clings[1], Math.abs(v.pitch)); if ((v.luck -= dt) < 0) { v.luck = 0.6 + 1.2 * Math.random(); v.bite = rnd(); v.slews = rnd(); }
    const gear = v.v < 0 ? 0 : v.gear < 2 && grade < 0.2 && fast > GEARS[v.gear + 1] ? v.gear + 1 : v.gear && fast < GEARS[v.gear] * 0.82 ? v.gear - 1 : v.gear; if (gear > v.gear) v.shift = SHIFT; v.gear = gear; v.shift = Math.max(0, v.shift - dt);
    if (lost && !v.up) { v.v -= clamp(v.v, -6 * dt, 6 * dt); v.steer *= 1 - Math.min(1, dt * 3); } // it only scrapes along
    if (!v.up && !lost) {
      let acc = 0, brakes = 0; if (halt) brakes = HIS.stop; else if (gas && way && Math.sign(gas) !== way) brakes = HIS.stop * Math.abs(gas); else if (gas && !ends) { acc = v.shift ? 0 : (HIS.pull + HIS.low * clamp(1 - fast / 3.4) + HIS.climb * Math.sqrt(grade) * (1 - slip * (0.4 + 0.9 * v.bite))) * hurt * (1 - 0.4 * wet) * (Math.abs(v.foot) * Math.sign(gas) - way * (v.v / (gas > 0 ? most : HIS.back)) ** 2); if (bare) brakes = HIS.drags; } else brakes = HIS.roll + (fast / HIS.top[0]) ** 2;
      const hill = -9.8 * Math.sin(v.pitch), holds = (halt || brakes > 2 || !gas) && Math.abs(v.pitch) < (halt || brakes > 2 ? 0.8 : 0.1); if (fast > 0.3 || !holds) acc += hill; if (!ends && grade > 0.24 && (fast < 0.8 || slip > 0.1)) { v.spins = 0.5; v.turn += gas * 9 * dt; v.dust -= 2.5 * dt; } /* the hill is too much for it: its wheels spin */ v.v += acc * dt; if (brakes) { const by = brakes * dt; v.v = Math.abs(v.v) <= by && holds ? 0 : v.v - Math.sign(v.v) * Math.min(by, Math.abs(v.v)); }
      if (halt && was > 6.5 && !v.told) { v.told = true; fx?.brakes(v.p.clone()); } if (!halt) v.told = false;
      v.steer = lerp(v.steer, turn * Math.min(HIS.lock, Math.atan((base * HIS.grip[bare]) / (v.v * v.v + 0.5))), 1 - Math.exp(-dt * 4.2)); o.yaw += ((v.v * Math.tan(v.steer)) / base) * dt; if (slip) o.yaw += slip * (1.3 * v.slews - 2.2 * v.roll * Math.sign(v.pitch)) * dt; /* no hold: the end that is uphill falls away to one side */
      if (fast > 0.3) { // a bank too steep for it: its nose, or its tail, goes in and there it stays
        const s = Math.sin(o.yaw), c = Math.cos(o.yaw), wheel = way > 0 ? at.front : at.rear, end = way > 0 ? v.nose + 0.1 : -v.tail - 0.1; if ((groundAt(o.x + s * end, o.z + c * end) - groundAt(o.x + s * wheel, o.z + c * wheel)) / Math.abs(end - wheel) > HIS.steep) { if (fast > 1.2) { v.bumped = Math.max(v.bumped, fast); v.sway.vx += way * Math.min(1, fast * 0.12); const p = V(o.x + s * end, v.p.y + 0.4, o.z + c * end); fx?.clang(p, clamp(fast / 7)); fx?.road(p, V(), clamp(fast / 4) * 1.5); if (fast > HIS.sound[0]) harm(v, HIS.sound[1] * (fast - HIS.sound[0]) ** 1.5); } v.v = -way * Math.min(0.9, fast * 0.15); }
      }
    }
    // About its rear wheels, as they all turn: `o` is the middle of it, and that swings out
    const d = ((v.v * Math.tan(v.steer)) / base) * dt * (v.up || lost ? 0 : 1), y0 = o.yaw - d, on = v.v * dt * (v.up ? 1 : Math.cos(v.pitch)); o.x += Math.sin(y0) * (at.rear + on) - Math.sin(o.yaw) * at.rear; o.z += Math.cos(y0) * (at.rear + on) - Math.cos(o.yaw) * at.rear;
    v.s += Math.abs(v.v) * dt; if (!lost) v.turn += (v.v * dt) / at.r; const aside = Math.hypot(v.push.x, v.push.z); if (aside) { o.x += v.push.x * dt; o.z += v.push.z * dt; const k = Math.max(0, 1 - ((v.up ? 0.2 : 7) * dt) / aside); v.push.x *= k; v.push.z *= k; if (k * aside < 0.02) v.push.x = v.push.z = 0; }
    topple(v, dt, v.up || lost ? 0 : (v.v * v.v * Math.tan(v.steer)) / base); shove(v); travel(v, dt, was); const lo = GEARS[v.gear], up = clamp((fast - lo) / (GEARS[v.gear + 1] - lo)), want = !v.driver ? 0 : lost ? 0.75 : clamp((v.gear ? 0.3 : 0) + 0.7 * up + (v.spins ? 0.55 : 0) + 0.12 * Math.abs(gas)) * (v.shift ? 0.45 : 1); v.revs = lerp(v.revs, want, 1 - Math.exp(-dt * 5));
    if (!v.v && !v.up && !v.driver && v.face >= 0 && !v.w && !v.push.x && !v.push.z) settle(v);
  }

  // ── Tipping over ────────────────────────────────────────────────────────
  /** One of its edges from the middle of it, turned by f: [left, up]; and which of them is lowest. */
  const corner = (i, f) => { const [x, y] = EDGE[i], c = Math.cos(f), s = Math.sin(f); return [c * x - s * y, s * x + c * y]; }, lowest = (f) => { let n = 0, low = 9; for (let i = 0; i < 4; i++) { const y = corner(i, f)[1]; if (y < low) { low = y; n = i; } } return n; };
  /** How hard its weight, and going round a bend (`bend`, m/s² to the left), turn it about one of its edges. Above 0 its left side comes up. */
  function lever(v, i, bend) { const [x, y] = corner(i, v.phi), fx = -9.8 * Math.sin(v.roll) - bend, fy = -9.8 * Math.cos(v.roll); return (y * fx - x * fy) / (HEFT + x * x + y * y); }
  function topple(v, dt, bend) {
    if (v.up) { if (v.w) { v.phi += v.w * dt; v.face = -1; } } else {
      const o = v.stray, c = Math.cos(o.yaw), s = Math.sin(o.yaw), n = Math.ceil(dt / 0.004), d = dt / n;
      for (let i = 0; i < n; i++) {
        if (v.face >= 0) { const a = lever(v, v.face, bend), b = lever(v, (v.face + 1) % 4, bend); if (Math.abs(v.w) < 0.02 && a <= 0 && b >= 0) { v.w = 0; break; } const way = Math.abs(v.w) >= 0.02 ? Math.sign(v.w) : a > 0 ? 1 : -1; v.face = -1; v.phi += way * 1e-4; }
        const k = lowest(v.phi), x = corner(k, v.phi)[0]; v.w += lever(v, k, bend) * d; v.phi += v.w * d; const by = x - corner(k, v.phi)[0]; o.x += c * by; o.z -= s * by; const j = lowest(v.phi); if (j === k) continue;
        const hard = Math.abs(v.w), side = j === (k + 1) % 4 ? k : j; v.w *= side ? 0.45 : 0.3; // down on the next side of it
        if (hard > 0.7) { const p = V(v.p.x, v.y + 0.3, v.p.z); fx?.clang(p, clamp(hard / 3.2)); fx?.road(p, V(), clamp(hard / 3) * 1.8); v.bumped = Math.max(v.bumped, hard * 2.2); v.sway.vz -= Math.sign(v.w) * Math.min(0.6, hard * 0.16); if (side) { harm(v, 0.03 + 0.03 * hard); v.look.parts.glass.visible = false; } }
        if (Math.abs(v.w) < 0.5) { v.phi = REST[side] + Math.round((v.phi - REST[side]) / (2 * PI)) * 2 * PI; v.w = 0; v.face = side; }
      }
    }
    if (v.face >= 0 && Math.abs(v.phi) > PI + 0.01) v.phi -= Math.sign(v.phi) * 2 * PI; if (v.face === 0) v.phi = 0; v.over = Math.abs(Math.atan2(Math.sin(v.phi), Math.cos(v.phi))) > OVER;
  }
  /** Pushed up onto its wheels again. On a slope they turn it down the hill as well, or it would only go over again. */
  function right(v, dt) {
    const g = v.righting, o = v.stray; g.t += dt / RIGHTED; v.phi = g.from * (1 - smooth(0, 1, g.t) * g.t); v.v = v.w = 0; if (Math.abs(v.roll) > 0.25) o.yaw -= Math.sign(v.roll) * 1.1 * dt;
    if (g.t >= 1) { v.righting = null; v.phi = v.w = v.face = 0; v.over = false; v.sway.vz -= Math.sign(g.from) * 0.5; fx?.clang(v.p.clone(), 0.7); fx?.road(v.p.clone(), V(), 1.6); } shove(v); travel(v, dt, 0);
  }
  /** It moves again, or may. */
  function wake(v) { if (!v.stopped) return; v.stopped = false; for (const s of v.solids) s.moves = true; }
  /** An explosion, at x, z in its own space, throws it about. much: in grenades. */
  function toss(v, x, z, much) {
    const m = Math.min(2.2, much), side = clamp(clamp(x / 0.9, -1, 1) + rnd(0.2), -1, 1), end = clamp(z / 1.7, -1, 1), c = Math.cos(v.yaw), s = Math.sin(v.yaw), away = TOSS.aside * m; wake(v); v.righting = null;
    v.up = true; v.vy = Math.max(0, v.climb) + TOSS.up[0] + TOSS.up[1] * m; v.w += side * TOSS.over * m; v.wp = end * TOSS.end * m; v.push.x -= (c * side + s * end) * away; v.push.z -= (-s * side + c * end) * away; v.v *= 0.75;
  }
  /** Which way out of a solid it is from a point beside it, level: [x, z]. */
  function outOf(k, x, z) {
    const dx = x - k.x, dz = z - k.z; if (k.kind !== 'block') { const n = Math.hypot(dx, dz) || 1; return [dx / n, dz / n]; }
    const lx = k.c * dx - k.s * dz, lz = k.s * dx + k.c * dz, ox = lx - clamp(lx, -k.hx, k.hx), oz = lz - clamp(lz, -k.hz, k.hz), n = Math.hypot(ox, oz); let nx = ox / n, nz = oz / n; if (n < 1e-5) { const wide = k.hx - Math.abs(lx) < k.hz - Math.abs(lz); nx = wide ? Math.sign(lx || 1) : 0; nz = wide ? 0 : Math.sign(lz || 1); }
    return [k.c * nx + k.s * nz, -k.s * nx + k.c * nz];
  }
  /** Out of whatever it has run into, on any side. It slides along what it only grazes. Drums fly, and thin trees go down. */
  function shove(v) {
    const o = v.stray; let hard = 0, spot = null;
    for (const f of ALONG) {
      const s = Math.sin(o.yaw), c = Math.cos(o.yaw), x = o.x + s * f, z = o.z + c * f, y = v.up ? v.p.y : Math.max(groundAt(x, z), v.p.y);
      for (const k of [...world.around(x, z, HULL)]) {
        if (k.car === v || k.soft || k.there === false || k.top < y + 0.42 || k.low > y + 1.5) continue; const u = o.x + s * f, w = o.z + c * f, deep = HULL - world.gap(k, u, w, y + 0.7); if (deep <= 0) continue;
        const [nx, nz] = outOf(k, u, w), into = -(s * nx + c * nz) * v.v, p = V(u - nx * HULL, y + 0.7, w - nz * HULL);
        if (into > (k.sack ? 0 : 1.5)) { const keeps = ram?.(k, p, V(s * Math.sign(v.v), 0, c * Math.sign(v.v)), Math.abs(v.v)) ?? 0; if (keeps > 0.4 || k.there === false) { v.v *= k.sack ? keeps : keeps > 0.4 ? 0.93 : 0.72; v.sway.vx += into * 0.03; v.bumped = Math.max(v.bumped, into * 0.4); if (!k.sack) fx?.clang(p, clamp(into / 10)); continue; } }
        o.x += nx * deep; o.z += nz * deep; o.yaw += clamp((nx * c - nz * s) * deep * f * 0.7, -0.05, 0.05); if (into > 0) { v.v *= 1 - (into / Math.abs(v.v)) ** 2; if (into > hard) { hard = into; spot = p; } }
      }
    }
    const [x, z] = world.push(o.x, o.z, 0, 1e3); if (x !== o.x || z !== o.z) { o.x = x; o.z = z; v.v *= 0.9; } // the end of the map
    if (hard > 1.2) { const back = Math.sign(v.v || 1); v.bumped = Math.max(v.bumped, hard); v.sway.vx += back * Math.min(1.2, hard * 0.1); v.sway.vz += rnd(hard * 0.03); fx?.clang(spot, clamp(hard / 7)); fx?.road(spot.clone().setY(v.p.y + 0.1), V(), clamp(hard / 5) * 1.4); const [safe, much] = HIS.sound; if (hard > safe) { harm(v, much * (hard - safe) ** 1.5); if (hard > 8) v.look.parts.glass.visible = false; } }
  }
  /** The gun on the back of one of his, as crew.js has the others: see heavy.js. toward(p): how it has to be laid to point at a place. */
  function mounted(v) {
    const base = V(), at = V(), m = { kind: 'machinegun', car: v, gun: HEAVY.machinegun, most: HIS.rounds, shells: HIS.rounds, hub: JEEP.gun[1], bore: 0.035, wide: HIS.wide, owner: null, open() {}, fired() { v.gun.kick = 0; },
      get p() { return v.object.localToWorld(base.set(...JEEP.gun)).setY(base.y - JEEP.gun[1]); }, get yaw() { return v.yaw; }, get bearing() { return v.gun.yaw; }, get lift() { return v.gun.lift; }, get broken() { return v.wreck || v.over || v.fire > 0.3; },
      lay(yaw, lift) { v.gun.yaw = clamp(yaw, -HIS.wide, HIS.wide); v.gun.lift = clamp(lift, -0.42, 0.7); swing(v); }, toward(p) { v.object.worldToLocal(at.copy(p)); const x = at.x - JEEP.gun[0], y = at.y - JEEP.gun[1], z = at.z - JEEP.gun[2], n = Math.hypot(x, z); return [clamp(Math.atan2(x, z), -HIS.wide, HIS.wide), Math.atan2(y - 0.035, n)]; },
      muzzle() { const g = v.look.parts.gun; g.updateWorldMatrix(true, false); return { from: V(0, 0.035, GUN.muzzle).applyMatrix4(g.matrixWorld), dir: V(0, 0, 1).transformDirection(g.matrixWorld) }; },
      seat() { const t = v.gun.yaw, p = v.object.localToWorld(at.set(JEEP.gun[0] - Math.sin(t) * 0.66, 0, JEEP.gun[2] - Math.cos(t) * 0.66)); return { x: p.x, z: p.z, yaw: v.yaw + t }; }, grip: () => api.hands(v, 'gunner') }; return m;
  }

  // ── Damage ──────────────────────────────────────────────────────────────
  const share = (v) => v.hurt / v.made.stout;
  function harm(v, much, by) { if (v.wreck || !v.here) return; v.hurt += much; if (by) v.by = by; if (share(v) > (v.his ? ALIGHT : SMOKES)) v.dead = true; /* his keeps going as long as it can */ if (share(v) > ALIGHT) ignite(v); if (share(v) >= 1) v.fuse ||= 0.12; }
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
    v.object.updateMatrixWorld(true); const p = big ? out(v, 0, 2.0, TANK.z) : out(v, 0, 1.3, v.kind === 'jeep' ? 0.5 : 1.4); for (const o of v.loose) fling(v, o, big ? 1.5 : 1); v.flat = v.flat.map(() => R(0.07, 0.15)); v.tilt = [rnd(0.035), rnd(0.06)]; v.hop = v.his ? null : { y: 0.01, vy: big ? 3.4 : v.kind === 'jeep' ? 4.2 : 2.6, k: 0 }; if (v.his) { toss(v, rnd(0.5), rnd(0.9), 1); v.vy = 4.6; }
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

  const eye = V(), api = {
    object, list, /** Those on fire, wrecks too: { p, fuse (how long until it goes up, s; 99 once it has), far (from how far off a man gets away from it, m) }. */ lit, /** Every fire on them, wrecks too: { p, size }. */ fires,
    get fx() { return fx; }, set fx(f) { fx = f; },
    /** On their way, out of the end of the road. */ roll() { if (!on && list.length) { on = true; stopping = hasty = false; } }, get rolling() { return on; }, /** Somebody has the engine of one of his running. */ get driven() { return his.some((v) => v.driver); }, /** Pushes one of his up onto its wheels. */ right(v) { if (!v.over || v.wreck || v.righting) return; wake(v); v.righting = { t: 0, from: Math.atan2(Math.sin(v.phi), Math.cos(v.phi)) }; }, /** Those he can take, and the guns on them. */ his, mounts: his.flatMap((v) => v.mount ?? []),
    /** Somebody at the wheel of one of his, or null: nobody any more. */ man(v, who) { v.driver = who; Object.assign(v.wheel, { gas: 0, turn: 0, halt: false }); if (who) wake(v); },
    /** They are under attack: they drive on, as fast as they dare. */ hurry() { hasty = true; },
    /** One of them can't go on: the rest stop, those nearest to it first, and stay where they are. */ halt(by) { if (stopping || !on) return; stopping = true; list.forEach((v, i) => { v.react = 0.3 + 0.2 * Math.abs(i - (by?.i ?? 0)) + Math.random() * 0.35; }); }, get halted() { return stopping; },
    /** Its driver is gone. */ adrift, /** The middle of the road, so far along it. */ along: (s) => along(s, V()),
    /** An explosion at p. hit: what it went off against, from trace(). */
    blast(p, { power = 1, steel = 1, hit = null, by = null } = {}) {
      for (const v of list) {
        if (!v.here || v.wreck) continue; const d = off(v, p), reach = power > 3 ? 13 : 2.3 + 1.4 * power, near = hit?.solid?.car === v || d < 0.4; if (d > reach) continue; const x = own.x, y = own.y, z = own.z, much = power * steel * (near ? 1 : 0.85 * (1 - d / reach)); if (v.his && much > THROWN) { v.bumped = Math.max(v.bumped, 5 * much); toss(v, x, z, much); } if (much > THROWN && v.v > 1.5) adrift(v, x > 0 ? -1 : 1);
        v.sway.vz -= clamp(x, -1, 1) * 0.55 * much; v.sway.vx += clamp(z / 2, -1, 1) * 0.3 * much; v.at.wheels.forEach(([wx, wz], i) => { if (Math.hypot(wx - x, wz - z) < 1.5 && y < 1.4) v.flat[i] = Math.max(v.flat[i], v.at.r * 0.24); }); if (much > 0.5) { v.look.parts.glass.visible = Math.random() < 0.3 && v.look.parts.glass.visible; }
        if (v.kind === 'fuel') { const t = Math.hypot(Math.max(0, Math.abs(x) - TANK.rx), Math.max(0, Math.abs(y - TANK.y) - TANK.ry), Math.max(0, Math.abs(z - TANK.z) - TANK.long / 2)); if (t < (power > 1.2 ? 1.6 : 1) && much > 0.3) { v.by = by ?? v.by; v.fuse ||= 0.07; continue; } harm(v, much, by); if (much > 0.4) ignite(v, 0.06); continue; }
        harm(v, much, by);
      }
    },
    /** A bullet in one of them. what: which part of it. */
    pierce(v, what, point, normal, damage, man) {
      if (v.wreck) return; const by = man?.side === 'player' ? man : null; if (!by && !v.his) return; // those who shoot at his do it harm too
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
    /** How loud their engines are from here, and which is nearest: { level, at }. With somebody in one of his, { at, old: { revs, work, shakes } }, each 0 to 1: how fast the engine turns, how hard it pulls, and how much everything on it rattles. */
    engine(ear) { let near = null, best = 1e9, n = 0; for (const v of list) if (v.here && !v.wreck && !(v.his && (!v.driver || v.dead)) && !(v.stopped && (v.was += 0.016) > 5) && !(v.fire > 0.2)) { n++; const d = v.p.distanceTo(ear); if (d < best) { best = d; near = v; } } if (near?.driver) return { at: near.p, old: { revs: near.revs, work: near.over ? 0 : Math.abs(near.foot) * (near.shift ? 0.2 : 1), shakes: clamp(0.1 + (near.up || near.over ? 0 : Math.abs(near.v) * (near.stray.rough ? 0.12 : 0.075)) + 0.8 * (Math.abs(near.sway.vx) + Math.abs(near.sway.vz)) + 0.35 * Math.abs(near.w)) } }; return near ? { level: (near.v > 1 ? 1 : 0.6) * (0.8 + 0.07 * n), at: near.p } : null; },
    /** Moves them all on. Before the men, who sit in them. */
    update(dt, camera) {
      lit.length = fires.length = 0; if ((!on && !his.length) || dt <= 0) return; clock += dt; if (camera) eye.copy(camera);
      for (const v of list) {
        if (v.gone || (!on && !v.his)) continue; if (!v.here) { const ahead = list[v.i - 1]; if (ahead && !ahead.gone && !stopping && !(ahead.s - ahead.tail - (v.tail + v.nose) > CLEAR + SPARE)) continue; if (ahead && !ahead.here && !ahead.gone) continue; enter(v, ahead); v.fresh = true; }
        const still = v.stopped; if (!still) { if (v.his) steer(v, dt); else drive(v, dt); } if (v.gone) continue; const shaky = Math.abs(v.sway.vx) + Math.abs(v.sway.vz) + Math.abs(v.sway.x) + Math.abs(v.sway.z) > 2e-4; let moved = !still || shaky || v.hop;
        for (const k of ['L', 'R']) { const g = v.look.parts[`door${k}`]; if (g && !v.wreck && Math.abs(v.doors[k] - v.open[k]) > 1e-3) { v.doors[k] += clamp(v.open[k] - v.doors[k], -dt * 3.2, dt * 3.2); g.rotation.y = (k === 'L' ? -1 : 1) * 1.12 * smooth(0, 1, v.doors[k]); } }
        if (moved) { const hopping = !!v.hop; ride(v, dt, still ? 0 : v.acc ?? 0); wheels(v); drag(v, hopping); } if (v.gun && v.gun.kick < 0.2) { v.gun.kick += dt; swing(v); } v.object.updateMatrixWorld(true); burn(v, dt, eye);
      }
    },
    reset() { on = stopping = hasty = false; lit.length = fires.length = 0; for (const v of list) { if (v.look.parts.torn) for (const s of v.solids) s.own[3] = v.made.solids[v.solids.indexOf(s)][5]; for (const s of v.solids) s.moves = true; v.lost = null; v.shots = 0; clean(v); if (v.his) put(v); if (v.mount) Object.assign(v.mount, { shells: v.mount.most, owner: null }); } },
  };
  for (const v of his) put(v); return api;
}
