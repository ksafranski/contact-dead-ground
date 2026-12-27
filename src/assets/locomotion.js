// Walk/run gait. Feet are planted in world space and only move while swinging, so they
// don't skate. The rig reads the foot targets and body motion from here each frame.
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../kit/noise.js';
import { STEP } from '../kit/world.js';

const TAU = Math.PI * 2, GRAVITY = 9.81, PROWL = 2.1; // PROWL: how fast he gets along bent low, m/s
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * cfg: max (top speed, m/s), accel (m/s²), turn (fastest pivot, rad/s), pace (cycle time multiplier),
 * jump (take-off speed standing still, m/s; sets height and air time), spring (how firmly the legs absorb a landing),
 * reach (longest ground a planted foot may cover, m), radius (body radius for collisions, m)
 * human (optional): moves like an ordinary man, with weight to get going and to stop. cycle: [speed m/s, seconds for two steps] pairs, as measured in people; down: the share of that each foot is on the ground.
 * bob, sink, sway: how far the hips go up and down, ride lower, and move from side to side, [walking, running], m.
 * groundAt(x, z, y, wide): the highest thing to stand on that is no higher than y. collide: keeps him out of things.
 * ledge(x, z, dx, dz, r, y): something to climb that way, or null (see kit/world.js). headroom(x, z, r, y0, y1): what is in the way between two heights.
 * waterAt(x, z): the surface of any water there.
 */
export function createGait(root, cfg, { groundAt, collide, ledge = () => null, headroom = () => null, waterAt = () => -Infinity }) {
  const N = cfg.human, chart = (l, v) => { let i = 1; while (i < l.length - 1 && v > l[i][0]) i++; const [[a, p], [b, q]] = [l[i - 1], l[i]]; return lerp(p, q, clamp((v - a) / (b - a))); };
  const tipping = { x: 0, z: 0 }; // how fast he is leaning over
  const want = new THREE.Vector2(), vel = new THREE.Vector2(); // x, z in world space
  const foot = (offset) => ({ offset, x: 0, z: 0, yaw: 0, lift: 0, pitch: 0, swinging: false, from: null });
  const g = { feet: { L: foot(0), R: foot(0.5) }, facing: 'turn', watch: null, close: false, // close: never more than half a radian behind what he is watching
    tuck: 0, // how far an ordinary man is folded up in the middle of a jump, 0 to 1
    duck: 0, ducked: 0, haste: 1, spry: false, // spry: quick on his feet going backwards. duck: how low to keep, 0 (upright) to 1 (down on one knee); ducked: how low he is now. haste: how much quicker than usual he turns
    prowl: false, prowling: 0, // prowl: he has been told to keep low, on the move as well, until he runs, jumps or climbs; prowling: how far he has got used to it, 0 to 1
    heading: 0, legYaw: 0, phase: 0.5, duty: 0.6, omega: 0, twist: 0, slope: 0, grade: 0, cross: 0, short: 0, give: 0, speed: 0, move: 0, run: 0, rear: 0, dir: new THREE.Vector2(0, 1), lean: 0, low: 0, max: cfg.max,
    // Jumping: crouch lowers the hips (m), arms swings them back (-) or up (+), hop fades the pose in, air mutes the stride
    airborne: false, crouch: 0, arms: 0, hop: 0, air: 0, lastJump: null,
    // Climbing: { u (0 to 1), h (how high), edge (where the hands go), hold (0 to 1: how much they bear) }. ledge: what he could climb from here
    climb: null, ledge: null,
    seat: null, // riding: { p (the floor under him, in the world), q (how that is turned), yaw, v (how fast it is going), feet: { L, R } ([left, forward] of p, m) }
    wade: 0, // how deep in water he is, 0 to 1
    tilt: { x: 0, z: 0 } }; // human: which way he leans to get going, stop or turn, radians to his left and forward
  let queued = 0, spring = 1, dive = 0, prep = null, fly = null, sink = 0, whip = 0, rise = 0, even = 0, stood = null, scan = 0; // rise: how much of a step up is still to come; even: how far the hips ride above or below the ground right under him
  /** What a foot or a sole meets at a point. Past an edge there is nothing in reach, so the foot stays level with the other. */
  const under = (g.under = (x, z) => { const y = root.position.y; if (g.seat) return y; const h = groundAt(x, z, y + STEP); return !fly && !g.climb && h < y - 0.62 ? y : h; });

  // A foot's neutral spot in the world, given its spot relative to the body
  const spot = (h, ahead = 0) => {
    const a = g.heading + g.legYaw + ahead, c = Math.cos(a), s = Math.sin(a);
    return { x: root.position.x + c * h.x + s * h.z, z: root.position.z - s * h.x + c * h.z, yaw: a + h.yaw };
  };
  const offBy = (f, t) => Math.hypot(f.x - t.x, f.z - t.z) + Math.abs(wrap(f.yaw - t.yaw)) * 0.35;

  g.vel = vel;
  g.go = (x, z) => { want.set(x, z).clampLength(0, cfg.max); };
  g.jump = (power = 1) => { g.prowl = false; queued = 0.15; spring = power; }; // remembered briefly, so pressing just before landing still counts. power: how hard he pushes off
  g.reset = () => { g.seat = null; g.prowl = false; g.prowling = 0; root.rotation.set(0, 0, 0); queued = rise = even = 0; prep = fly = stood = g.lastJump = g.climb = g.ledge = null; g.airborne = false; sink = whip = g.low = g.short = g.give = g.grade = g.cross = g.slope = g.crouch = g.arms = g.hop = g.air = g.tuck = g.duck = g.ducked = dive = 0; g.haste = 1; g.spry = false; want.set(0, 0); vel.set(0, 0); g.heading = g.omega = g.twist = g.legYaw = g.speed = g.move = g.run = g.rear = g.lean = g.tilt.x = g.tilt.z = tipping.x = tipping.z = 0; g.watch = null; root.position.set(0, 0, 0); };

  /** Carried along: he goes where the seat goes, and none of what he does with his legs matters. */
  function riding(homes) {
    const { p, q, yaw, v, feet } = g.seat; root.position.copy(p); root.quaternion.copy(q); g.heading = yaw; vel.set(v.x, v.z); prep = fly = stood = g.climb = g.ledge = null; g.airborne = false; queued = rise = even = sink = whip = dive = 0;
    g.speed = g.move = g.run = g.rear = g.omega = g.twist = g.legYaw = g.lean = g.low = g.short = g.give = g.grade = g.cross = g.slope = g.crouch = g.arms = g.hop = g.air = g.tuck = g.ducked = g.wade = g.tilt.x = g.tilt.z = tipping.x = tipping.z = 0; g.dir.set(0, 1);
    for (const k of ['L', 'R']) { const f = g.feet[k], [x, z] = feet?.[k] ?? [homes[k].x, homes[k].z]; carried.set(x, 0, z).applyQuaternion(q); Object.assign(f, { x: p.x + carried.x, z: p.z + carried.z, yaw: yaw + (k === 'L' ? 0.14 : -0.14), lift: 0, pitch: 0, swinging: false, from: null }); }
  }
  const carried = new THREE.Vector3();
  /** Gets on something, or with null off it again, standing where he is. */
  g.ride = (seat) => { if (!seat && g.seat) { root.rotation.set(0, g.heading, 0); g.go(0, 0); } g.seat = seat; };

  g.step = (dt, homes, snap) => {
    if (g.seat) return riding(homes);
    // Velocity and heading
    if (snap) { stood = null; rise = even = 0; fly = g.climb = null; g.airborne = false; }
    // Going down and getting up gather speed and lose it again, like the body's own weight
    { const to = fly || g.climb ? 0 : clamp(g.duck), rate = 9; dive += (rate * rate * (to - g.ducked) - 2 * rate * dive) * dt; g.ducked += dive * dt; if (snap) { g.ducked = to; dive = 0; } g.prowling += ((g.prowl ? 1 : 0) - g.prowling) * (snap ? 1 : 1 - Math.exp(-dt * 8)); }
    if (g.climb) return climbing(dt, homes);
    const goalVel = want.clone(), watching = g.watch !== null, steering = !watching && g.facing === 'turn' && want.length() > 0.05;
    let err = 0;
    if (steering) {
      // Pivot first, then go: it only travels the way it faces, so big turns happen nearly on the spot
      err = wrap(Math.atan2(want.x, want.y) - g.heading);
      // Straight behind is a coin toss; keep turning the way it already was
      if (Math.abs(err) > 2.8 && g.omega * err < 0) err -= Math.sign(err) * TAU;
    }
    if (watching) {
      err = wrap(g.watch - g.heading); // facing something, wherever it walks: slower sideways, slower still backing up
      const ahead = Math.cos(Math.atan2(want.x, want.y) - g.heading);
      goalVel.clampLength(0, cfg.max * (ahead > 0 ? lerp(0.5, 1, ahead * ahead) : lerp(0.5, g.spry ? 0.5 : 0.27, -ahead)));
    }
    // Unhurried on the spot, quickest at a walk, wider turns at a run
    const swing = cfg.turn * lerp(lerp(0.6, 1, g.move), 0.55, g.run) * (fly ? 0.3 : 1) * g.haste;
    g.omega += (clamp(err * 6, -swing, swing) - g.omega) * (1 - Math.exp(-dt * lerp(8, 12, g.move)));
    if (Math.abs(g.omega) < 0.01 && !steering && !watching) g.omega = 0;
    g.heading += g.omega * dt;
    if (watching && g.close) { const off = wrap(g.watch - g.heading); if (Math.abs(off) > 0.5) g.heading += off - Math.sign(off) * 0.5; }
    if (steering) goalVel.set(Math.sin(g.heading), Math.cos(g.heading)).multiplyScalar(want.length() * (1 - smooth(0.5, 1.5, Math.abs(err))));
    if (g.prowl && !fly) goalVel.clampLength(0, PROWL);
    // Hard work uphill, careful downhill
    if (!fly) goalVel.multiplyScalar(1 - 0.45 * Math.max(0, g.grade) - 0.3 * Math.max(0, -g.grade));
    // Wading: slower the deeper it is
    g.wade += (clamp((waterAt(root.position.x, root.position.z) - root.position.y) / 0.9) - g.wade) * (snap ? 1 : 1 - Math.exp(-dt * 5));
    if (!fly && g.wade > 0.02) goalVel.multiplyScalar(1 - 0.62 * Math.sqrt(g.wade));
    // In the air there is nothing to push against: he keeps the speed he left the ground with, bar a slight drift
    if (fly) vel.add(want.length() > 0.05 ? want.clone().sub(vel).clampLength(0, 1.2 * dt) : goalVel.set(0, 0));
    const vx = vel.x, vz = vel.y, slower = goalVel.length() < vel.length(), bend = vel.length() * Math.abs(g.omega) * 1.3;
    // A man's legs push hardest from a standstill and have less to give the faster he is already going
    const most = fly ? 0 : (N ? cfg.accel * g.haste * (slower ? 1.35 : 1 - 0.5 * vel.length() / cfg.max) + Math.min(bend, 2.5) : cfg.accel * (slower ? 1.5 : 1) + bend) * dt;
    vel.add(goalVel.sub(vel).clampLength(0, most));
    if (dt > 0) {
      const x0 = root.position.x, z0 = root.position.z, [x, z] = collide(x0 + vel.x * dt, z0 + vel.y * dt, cfg.radius + (cfg.human ? 0.22 * Math.max(0, g.ducked - 0.4) * (1 - g.prowling * g.move) : 0), root.position.y); // down on one knee, he has the other out in front of him
      // Ease out of a rock rather than snap, for landing on the edge of one
      const out = Math.hypot(x - x0, z - z0), k = out > 0 ? Math.min(1, ((vel.length() + 3) * dt) / out) : 1;
      root.position.x = x0 + (x - x0) * k; root.position.z = z0 + (z - z0) * k;
      // Blocked by a rock: slide along it at the speed actually covered
      const real = new THREE.Vector2((x - x0) / dt, (z - z0) / dt);
      if (real.distanceTo(vel) > 0.05) vel.copy(real.clampLength(0, vel.length()));
    }
    if (N && dt > 0) {
      // He leans into whatever is changing his speed or direction, as anyone must to stay on his feet
      const ax = fly ? 0 : (vel.x - vx) / dt, az = fly ? 0 : (vel.y - vz) / dt, k = Math.min(1, 6.5 / (Math.hypot(ax, az) || 1)) / GRAVITY, c = Math.cos(g.heading), s = Math.sin(g.heading);
      const side = (ax * c - az * s) * k, on = (ax * s + az * c) * k; const to = [side * 0.62, on * (on < 0 ? 0.6 : 0.85)]; // forward most of all: braking and sidestepping are more a matter of where the feet go
      ['x', 'z'].forEach((k, i) => { if (snap) { g.tilt[k] = to[i]; tipping[k] = 0; } else for (let n = 0; n < 2; n++) { tipping[k] += (100 * (to[i] - g.tilt[k]) - 20 * tipping[k]) * (dt / 2); g.tilt[k] += tipping[k] * (dt / 2); } });
    }
    // Bend the knees when a planted leg came up short of the ground last frame (the rig reports `short`)
    g.give = clamp(g.give + (g.short * 28 - g.give * 2.5) * dt, 0, 0.16);
    look(dt); if (g.climb) return climbing(dt, homes);
    const landed = vertical(dt); if (g.climb) return climbing(0, homes);
    root.rotation.y = g.heading;

    const v = (g.speed = vel.length()), moving = v > 0.06, turning = Math.abs(g.omega) > 0.15;
    // Posture follows speed, but takes a moment to change when he runs into something and stops dead
    const settle = (was, to) => was + clamp(to - was, -10 * dt, 10 * dt);
    g.move = settle(g.move, smooth(0, 1.1, v)); g.run = settle(g.run, smooth(1.7, 3.2, v));
    // Turn the legs toward sideways travel so they don't cross; walk backwards rather than spin round
    const travel = moving ? wrap(Math.atan2(vel.x, vel.y) - g.heading) : 0, back = Math.abs(travel) > 1.75;
    const aim = clamp((back ? wrap(travel + Math.PI) : travel) * 0.65, -1, 1);
    g.legYaw += (aim - g.legYaw) * (1 - Math.exp(-dt * 7));
    if (moving) g.dir.set(Math.sin(travel), Math.cos(travel));
    g.lean += ((moving ? v * 0.024 + (g.grade > 0 ? 0.32 : 0.14) * g.grade : 0) - g.lean) * (1 - Math.exp(-dt * 5));

    // Steepness underfoot along the way it is going: shorter strides and lower hips on hills
    const ux = moving ? vel.x / v : 0, uz = moving ? vel.y / v : 0, px = root.position.x, pz = root.position.z;
    const grade = clamp(under(px + ux * 0.5, pz + uz * 0.5) - under(px - ux * 0.5, pz - uz * 0.5), -0.7, 0.7);
    // ...and from right to left across the body, which tips the hips
    const cx = Math.cos(g.heading) * 0.4, cz = -Math.sin(g.heading) * 0.4, cross = clamp((under(px + cx, pz + cz) - under(px - cx, pz - cz)) / 0.8, -0.7, 0.7);
    const follow = snap ? 1 : 1 - Math.exp(-dt * 6);
    g.grade += (grade - g.grade) * follow; g.cross += (cross - g.cross) * follow; g.slope = Math.abs(g.grade);

    // Timing: longer planted time when walking, a flight phase when running
    // (more air time at a sprint keeps the cadence, and so the arms, unhurried)
    let duty = moving ? lerp(0.62, 0.34, g.run) - 0.1 * smooth(2.8, 5.6, v) : 0.6, T = lerp(0.72, lerp(1.12, 0.62, smooth(0.3, 5, v)), smooth(0.05, 0.9, v)) * cfg.pace;
    // Backing up: slightly shorter, low, unhurried steps, with the knees soaking up some of the bob
    const rear = moving ? smooth(0.2, 0.8, -g.dir.y) : 0; g.rear += (rear - g.rear) * (snap ? 1 : 1 - Math.exp(-dt * 6));
    // Getting going, braking and turning all take shorter, quicker steps
    const gain = N && moving ? g.tilt.x * g.dir.x + g.tilt.z * g.dir.y : 0;
    if (N) { if (moving) duty = chart(N.down, v); T = lerp(0.72, chart(N.cycle, v) * (1 - 0.18 * (moving ? 1 - Math.abs(g.dir.y) : 0)), smooth(0.05, 0.9, v)) * cfg.pace * (1 - 0.7 * Math.min(0.4, Math.hypot(g.tilt.x, g.tilt.z)) * g.move); }
    if (moving) T = Math.min(T, (cfg.reach * (1 - 0.15 * rear) * (1 - 0.7 * g.slope)) / (v * duty));
    // Quicker steps while turning, so the feet keep up with the body
    T /= 1 + Math.abs(g.omega) * lerp(0.05, 0.16, g.move) * (1 - g.run);
    g.duty += (duty - g.duty) * (snap ? 1 : 1 - Math.exp(-dt * 8)); duty = g.duty;

    const feet = Object.entries(g.feet), goal = Object.fromEntries(feet.map(([k]) => [k, spot(homes[k])]));
    if (snap) for (const [k, f] of feet) Object.assign(f, goal[k], { lift: 0, pitch: 0, swinging: false });
    const settled = !moving && !turning && feet.every(([k, f]) => !f.swinging && offBy(f, goal[k]) < 0.05);
    if (fly) return flight(dt, homes);
    const before = landed && feet.map(([, f]) => ({ ...f }));
    if (landed) g.phase = landed.lead === 'L' ? 0 : 0.5;
    else if (settled) g.phase = 0.5; else g.phase = (g.phase + dt / T) % 1;

    const roll = moving ? Math.min(1, v / 1.3) * (g.dir.y > 0 ? 1 : -0.45) * Math.abs(Math.cos(travel - g.legYaw)) : 0;
    const push = lerp(0.85, 1.05, g.run) * roll, strike = -0.3 * roll * (1 - g.run * 0.7);
    // Land just ahead of the hips and stay down until well behind them, so the back leg trails
    const reachAhead = lerp(lerp(0.42, N ? 0.34 : 0.3, g.run), 0.5, rear) - 0.4 * clamp(gain, -0.4, 0.4); // under him when he is pushing on, well out in front to brake
    // Downhill the ground behind is already higher, so the heel barely needs to kick up
    const kick = clamp(1 + 1.5 * Math.min(0, g.grade), 0.3, 1);
    const were = feet.map(([, f]) => ({ x: f.x, z: f.z, pitch: f.pitch }));
    for (const [k, f] of feet) {
      const p = (g.phase + f.offset) % 1, t = goal[k];
      // On the spot, a foot that has missed the start of its turn to step waits for the next one rather than rush
      const late = !moving && !f.swinging && (offBy(f, t) < 0.05 || (p - duty) / (1 - duty) > 0.3);
      if (p < duty || settled || late) { // planted
        f.swinging = false; f.lift = 0;
        // A planted foot pivots on its sole rather than let the leg twist
        const tw = wrap(t.yaw - f.yaw); if (Math.abs(tw) > 0.5) f.yaw += tw - Math.sign(tw) * 0.5;
        const s = settled ? 0.4 : p / duty;
        f.pitch = settled ? f.pitch * Math.exp(-dt * 12) : s < 0.18 ? strike * (1 - s / 0.18) : push * Math.pow(Math.max(0, (s - 0.5) / 0.5), 1.6);
        continue;
      }
      if (!f.swinging) { const late = Math.min(0.5, (p - duty) / (1 - duty)); f.swinging = true; f.from = { x: f.x, z: f.z, yaw: f.yaw, s: N && moving && late < (1.5 * dt) / T / (1 - duty) ? 0 : late }; } // (a step begun on time is already a moment old, and shows it: no hanging back for a frame)
      const s = clamp(((p - duty) / (1 - duty) - f.from.s) / (1 - f.from.s), 0, 1), u = Math.pow(s, 1 + (N ? 0.12 : 0.2) * g.run), e = u * u * (3 - 2 * u) + (N ? 0.5 * g.run * u * (1 - u) * (1 - u) : 0), // (a man's foot is already on its way forward as it leaves the ground at a run)
        ahead = (1 - s) * (1 - duty) * T + duty * T * reachAhead;
      // Step to where the body will be facing, not where it faces now
      const lead = clamp(g.omega * ((1 - s) * (1 - duty) + duty / 2) * T, -Math.abs(err), Math.abs(err)), to = spot(homes[k], lead);
      const cl = Math.cos(lead / 2), sl = Math.sin(lead / 2);
      f.x = lerp(f.from.x, to.x + (vel.x * cl + vel.y * sl) * ahead, e); f.z = lerp(f.from.z, to.z + (vel.y * cl - vel.x * sl) * ahead, e);
      f.yaw = f.from.yaw + wrap(to.yaw - f.from.yaw) * e;
      // Running folds the knee: the heel kicks up behind early in the swing, then the leg reaches out
      f.lift = Math.sin(Math.PI * Math.pow(s, lerp(0.85, N ? 0.82 : 0.72, g.run))) * lerp(lerp(0.07, 0.06, g.move), lerp((N ? 0.29 : 0.34) * kick, 0.13, rear), g.run) * cfg.step;
      f.pitch = lerp(push + 0.45 * g.run * Math.max(roll, 0) * Math.sin(Math.PI * Math.min(1, s * 2)), strike, smooth(lerp(0.05, 0.25, g.run), 0.9, s));
    }
    // Up onto the toes as the legs extend
    if (prep?.push) for (const [, f] of feet) if (!f.swinging) f.pitch = Math.max(f.pitch, 0.6 * prep.push);
    // However abruptly his speed changes, a foot can only move and tip so fast
    if (!landed && !snap) feet.forEach(([, f], i) => {
      const w = were[i], d = Math.hypot(f.x - w.x, f.z - w.z), most = (4 + 3.4 * v) * dt, k = d > most ? most / d : 1;
      f.x = w.x + (f.x - w.x) * k; f.z = w.z + (f.z - w.z) * k; f.pitch = clamp(f.pitch, w.pitch - 24 * dt, w.pitch + 24 * dt);
    });
    // Touching down mid-stride: ease from the flight pose into the running one
    if (landed) feet.forEach(([, f], i) => { const b = before[i]; f.carry = { x: b.x - f.x, z: b.z - f.z, yaw: wrap(b.yaw - f.yaw), lift: b.lift - f.lift, pitch: b.pitch - f.pitch, k: 1 }; });
    for (const [, f] of feet) if (f.carry) {
      const c = f.carry; if (!landed) c.k *= Math.exp(-dt * 14);
      f.lift = Math.max(0, f.lift + c.lift * c.k); f.pitch += c.pitch * c.k;
      if (f.swinging) { f.x += c.x * c.k; f.z += c.z * c.k; f.yaw += c.yaw * c.k; }
      if (c.k < 0.02) f.carry = null;
    }
    // How far the body has turned past the feet; the hips stay between the two
    const twist = feet.reduce((n, [k, f]) => n + wrap(goal[k].yaw - f.yaw) / 2, 0);
    g.twist += (clamp(twist, -0.7, 0.7) - g.twist) * (snap ? 1 : 1 - Math.exp(-dt * 14));
    // Settle the hips toward the lower planted foot on slopes; slowly on the move, so it isn't a second bounce
    const down = feet.filter(([, f]) => !f.swinging);
    if (down.length) {
      const low = lerp(Math.min(...down.map(([, f]) => under(f.x, f.z))) - root.position.y, -0.3 * g.slope - 0.12 * Math.abs(g.cross), g.move);
      g.low += (low - g.low) * (snap ? 1 : 1 - Math.exp(-dt * lerp(10, 5, g.move)));
    }
  };

  /** On the move the hips glide over what is rough underfoot, such as the lip of a crater, and the legs take it up: how far the ground there is above or below what lies around it. */
  function level(x, z) {
    const here = groundAt(x, z); let sum = 0; for (let i = 0; i < 16; i++) { const a = i * 0.3927, r = i % 3 ? 0.62 : 0.3; sum += groundAt(x + Math.cos(a) * r, z + Math.sin(a) * r); }
    const off = (sum + here) / 17 - here; return (off / (1 + Math.abs(off) * (off > 0 ? 6 : 1.5))) * smooth(0.6, 3, vel.length());
  }
  // How fast the ground rises under him as he travels, m/s
  const climb = () => { const { x, z } = root.position; return clamp((groundAt(x + vel.x * 0.05, z + vel.y * 0.05) - groundAt(x, z)) / 0.05, -9, 0.9 * vel.length()); };

  /** Height above the ground: crouch, push off, fly, land. Returns the flight just ended, if it ended this step. */
  function vertical(dt) {
    const p = root.position, ease = (key, to, rate) => { g[key] += (to - g[key]) * (1 - Math.exp(-dt * rate)); };
    let landed = null;
    queued -= dt;
    if (fly) {
      p.y += fly.vy * dt - (GRAVITY * dt * dt) / 2; fly.vy -= GRAVITY * dt; fly.t += dt; fly.top = Math.max(fly.top, p.y);
      ease('crouch', 0, 14);
      const floor = groundAt(p.x, p.z, p.y - fly.vy * dt + STEP * 0.8, 0.12);
      if (fly.vy > 0 && headroom(p.x, p.z, cfg.radius * 0.5, p.y + 1.3, p.y + 1.95 * (cfg.step > 1 ? 1.08 : 1))) fly.vy = 0;
      // Down when the ground meets him, which going uphill can be while he is still rising
      const closing = climb() - fly.vy;
      if (p.y <= floor && closing > 0) {
        g.lastJump = { distance: Math.hypot(p.x - fly.x, p.z - fly.z), height: fly.top - fly.y, time: fly.t };
        sink = Math.min(6, closing) * lerp(1, 0.6, g.run); // the hips keep falling and the legs absorb it
        landed = fly; fly = null; g.airborne = false; rise = Math.max(0, floor - p.y); even = 0; stood = floor; p.y = floor - rise;
      }
    } else {
      // A step up or down is taken over a few frames; a hillside is just followed. With nothing in reach below, he falls
      const to = groundAt(p.x, p.z, p.y + rise + STEP, 0.12), was = stood ?? to, usual = 0.05 + vel.length() * dt * 1.3;
      if (to < was - 0.5 - usual) { stood = null; launch(true); return null; }
      if (Math.abs(to - was) > usual) rise = clamp(rise + to - was, -0.45, 0.6);
      rise *= Math.exp(-dt * (rise > 0 ? 11 : 15)); stood = to; even += ((groundAt(p.x, p.z) > to - 0.01 ? level(p.x, p.z) : 0) - even) * (1 - Math.exp(-dt * 40)); p.y = to - rise + even;
      if (!prep && queued > 0 && g.ledge) { mount(g.ledge); return null; }
      if (!prep && queued > 0) { prep = { t: 0, dip: lerp(0.15, 0.05, g.run), rise: lerp(0.08, 0.05, g.run), push: 0 }; queued = 0; }
      if (prep) {
        prep.t += dt; sink = 0;
        if (prep.t < prep.dip) ease('crouch', lerp(0.24, 0.1, g.run) * cfg.step, 18);
        else { prep.from ??= g.crouch; prep.push = Math.min(1, (prep.t - prep.dip) / prep.rise); g.crouch = lerp(prep.from, -0.03, prep.push); }
        if (prep.push >= 1) launch();
      } else {
        sink += (-cfg.spring * cfg.spring * g.crouch - 2 * cfg.spring * sink) * dt; g.crouch += sink * dt;
      }
    }
    // The arms swing through on a spring, so they gather speed and slow down instead of snapping up
    const to = prep && !prep.push ? -0.7 * (1 - 0.5 * g.run) : prep || (fly && fly.vy > -0.5) ? 0.85 * (1 - 0.6 * g.run) : fly ? 0.35 * (1 - 0.3 * g.run) : 0;
    whip += ((to - g.arms) * 170 - whip * 22) * dt; g.arms += whip * dt;
    if (N) ease('tuck', fly ? Math.sin(Math.PI * Math.min(1, (fly.u ?? 0) * 1.15)) : 0, 12);
    ease('hop', prep || fly ? 1 : 0, prep ? 20 : 8); ease('air', fly ? 1 : 0, 12);
    return landed;
  }

  function launch(fall = false) {
    const p = root.position, a = g.heading + g.legYaw, c = Math.cos(a), s = Math.sin(a), v = vel.length();
    // The foot furthest through its cycle is the one coming forward, so it leads; the other pushes off
    const at = (f) => (g.phase + f.offset) % 1, lead = v < 0.3 || at(g.feet.L) > at(g.feet.R) ? 'L' : 'R';
    const from = Object.fromEntries(Object.entries(g.feet).map(([k, f]) => {
      const x = f.x - p.x, z = f.z - p.z;
      return [k, { x: c * x - s * z, z: s * x + c * z, y: under(f.x, f.z) + f.lift - p.y, yaw: wrap(f.yaw - a), pitch: f.pitch }];
    }));
    // Distance is never set anywhere: it is just this speed carried for as long as he is in the air
    // Running uphill he is already travelling upward, and part of that goes into the jump
    fly = { vy: fall ? 0 : cfg.jump * spring + 0.1 * v + 0.5 * Math.max(0, climb()), t: 0, x: p.x, y: p.y, z: p.z, top: p.y, lead, from };
    prep = null; rise = 0; g.airborne = true;
  }

  /** What he is up against and could climb. Looked for a few times a second, and all the time in the air. */
  function look(dt) {
    if ((scan -= dt) > 0 && !fly) return; scan = 0.08;
    const n = want.length(), dx = n > 0.05 ? want.x / n : Math.sin(g.heading), dz = n > 0.05 ? want.y / n : Math.cos(g.heading), p = root.position;
    // Straight ahead first, then half a step to either side, for when he stands beside something taller
    g.ledge = null; for (const off of [0, 0.27, -0.27]) if ((g.ledge = ledge(p.x + dz * off, p.z - dx * off, dx, dz, cfg.radius, p.y, fly ? 1.75 : 2.15, fly ? 0.22 : 0.5))) break;
    // In the air, pushing toward something he can get his hands on is enough
    if (fly && g.ledge && n > 0.3 && fly.vy < 1.6 && fly.t > 0.08) mount(g.ledge);
  }
  /** Hands on the edge, up, and over. */
  function mount(l) {
    const p = root.position, h = l.y - p.y, a = Math.atan2(l.x - p.x, l.z - p.z);
    g.climb = { u: 0, h, time: lerp(0.5, 1.15, smooth(0.4, 2, h)) * (cfg.step > 1 ? 1.15 : 1), from: p.clone(), to: new THREE.Vector3(l.x, l.y, l.z), edge: new THREE.Vector3(l.ex, l.ey, l.ez), way: a, hold: 0, feet: Object.fromEntries(Object.entries(g.feet).map(([k, f]) => [k, { x: f.x, z: f.z, y: under(f.x, f.z) + f.lift, yaw: f.yaw }])) };
    fly = prep = null; queued = 0; g.airborne = false; g.ledge = null; vel.multiplyScalar(0.2); g.crouch = Math.max(g.crouch, 0);
  }
  function climbing(dt, homes) {
    const c = g.climb, p = root.position; c.u = Math.min(1, c.u + dt / c.time); const u = c.u, up = smooth(0.06, 0.78, u), over = smooth(0.42, 1, u);
    p.set(lerp(c.from.x, c.to.x, over), lerp(c.from.y, c.to.y, up), lerp(c.from.z, c.to.z, over)); c.hold = smooth(0, 0.14, u) * (1 - smooth(0.68, 0.9, u));
    if (g.watch !== null) { const off = wrap(g.watch - g.heading); g.heading += clamp(off, -5 * dt, 5 * dt); } else g.heading += clamp(wrap(c.way - g.heading), -5 * dt, 5 * dt);
    root.rotation.y = g.heading; g.speed = 0;
    const ease = (key, to, rate) => { g[key] += (to - g[key]) * (1 - Math.exp(-dt * rate)); };
    for (const k of ['move', 'run', 'omega', 'twist', 'grade', 'cross', 'slope', 'low', 'give', 'short', 'hop', 'air', 'legYaw']) ease(k, 0, 9);
    ease('crouch', 0.2 * Math.sin(Math.PI * smooth(0.35, 1, u)) * cfg.step, 12); ease('lean', 0.3 * Math.sin(Math.PI * u), 9); ease('arms', 0, 9);
    // One knee up onto the edge, then the other foot after it
    for (const [k, f] of Object.entries(g.feet)) {
      const h = homes[k], s = c.feet[k], t = spot(h), first = k === 'L', go = first ? smooth(0.22, 0.66, u) : smooth(0.5, 0.96, u), lift = Math.sin(Math.PI * go) * (first ? 0.16 : 0.1) * cfg.step;
      const ex = c.to.x + (t.x - p.x), ez = c.to.z + (t.z - p.z), dangle = p.y - (first ? -0.02 : 0.02);
      f.x = lerp(lerp(s.x, t.x, smooth(0, 0.3, u)), ex, go); f.z = lerp(lerp(s.z, t.z, smooth(0, 0.3, u)), ez, go); f.yaw = s.yaw + wrap(t.yaw - s.yaw) * smooth(0, 0.6, u);
      f.lift = Math.max(0, lerp(lerp(s.y, dangle, smooth(0, 0.25, u)), c.to.y, go) + lift - under(f.x, f.z)); f.pitch = 0.5 * Math.sin(Math.PI * smooth(0.05, 0.9, u)); f.swinging = true; f.from = null; f.carry = null;
    }
    if (u < 1) return;
    for (const [k, f] of Object.entries(g.feet)) Object.assign(f, spot(homes[k]), { lift: 0, swinging: false });
    g.climb = null; stood = c.to.y; rise = even = 0; g.phase = 0.5; vel.set(Math.sin(c.way), Math.cos(c.way)).multiplyScalar(want.length() > 0.3 ? 0.8 : 0);
  }

  /**
   * An ordinary man's feet in a jump, at times from take-off (0) to landing (1): [time, how far ahead of him, how high, how far the heel is up]. m, r: how much of a walk and of a run he took off at.
   * The leading knee drives up and the leg opens out in front to land on; the other kicks off, folds up behind him and swings through under him, on its way to the next step.
   */
  const LEAP = (first, m, r) => (first
    ? [[0.32, 0.06 + 0.1 * m + 0.14 * r, 0.3 + 0.16 * r, 0.1], [0.66, 0.09 + 0.17 * m + 0.26 * r, 0.2 + 0.06 * r, -0.12 - 0.12 * r], [1, 0.07 + 0.12 * m + 0.19 * r, 0, -0.06 - 0.1 * m]]
    : [[0.2, -0.05 - 0.2 * m - 0.27 * r, 0.12 + 0.1 * r, 0.5 + 0.6 * r], [0.48, -0.07 - 0.16 * m - 0.2 * r, 0.25 + 0.24 * r, 0.45 + 0.8 * r], [0.78, -0.05 - 0.04 * m - 0.02 * r, 0.22 + 0.22 * r, 0.25 + 0.45 * r], [1, -0.03 - 0.04 * m + 0.05 * r, 0.02 + 0.2 * r, 0.1 + 0.25 * r]]);
  /** Where a smooth line through these is at time u. keys: [time, ...values]. */
  function through(keys, u, i) {
    let n = 0; while (n < keys.length - 2 && u > keys[n + 1][0]) n++; const a = keys[n], b = keys[n + 1], h = b[0] - a[0], s = clamp((u - a[0]) / h), slope = (j) => { const p = keys[Math.max(0, j - 1)], q = keys[Math.min(keys.length - 1, j + 1)]; return ((q[i] - p[i]) / (q[0] - p[0])) * h; };
    const s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * a[i] + (s3 - 2 * s2 + s) * slope(n) + (3 * s2 - 2 * s3) * b[i] + (s3 - s2) * slope(n + 1);
  }
  /** Feet in the air: trail the pushing leg, tuck, and keep easing forward all the way, reaching for the ground in time to meet it. */
  function flight(dt, homes) {
    const p = root.position, a = g.heading + g.legYaw, c = Math.cos(a), s = Math.sin(a), toward = (was, to, rate) => was + clamp(to - was, -rate * dt, rate * dt);
    // The legs keep the stride they left the ground with; clipping a rock kills the speed at once, but not the pose
    const m = (fly.m = toward(fly.m ?? g.move, g.move, 2.5)), r = (fly.r = toward(fly.r ?? g.run, g.run, 2.5));
    let left = 0; // time until touchdown, allowing for the slope ahead
    for (let i = 0; i < 3; i++) left = (fly.vy + Math.sqrt(Math.max(0, fly.vy * fly.vy + 2 * GRAVITY * (p.y - groundAt(p.x + vel.x * left, p.z + vel.y * left, p.y))))) / GRAVITY;
    const leave = smooth(0, 0.18, fly.t), // Never held still: a slow drift toward the landing pose from the moment he is up, then the reach itself
      drift = 0.5 * smooth(0.1, 0.95, fly.t / (fly.t + Math.max(left, 0.001))), // (eased, because a rock passing below can bring the landing forward all at once)
      land = (fly.land = toward(fly.land ?? 0, 1 - smooth(0.02, 0.24, left), 9)),
      reach = (fly.reach = toward(fly.reach ?? 0, lerp(drift, 1, land), 9)), here = groundAt(p.x, p.z, p.y + 0.1);
    if (vel.length() > 0.3 || fly.way === undefined) fly.way = g.move ? wrap(Math.atan2(vel.x, vel.y) - a) : 0;
    fly.dir = fly.dir === undefined ? fly.way : fly.dir + clamp(wrap(fly.way - fly.dir), -4 * dt, 4 * dt);
    const dx = Math.sin(fly.dir), dz = Math.cos(fly.dir), roll = dz > 0 ? 1 : 0.35;
    if (N) fly.u = Math.max(fly.u ?? 0, toward(fly.u ?? 0, fly.t / (fly.t + Math.max(left, 0.001)), 3.2));
    for (const [k, f] of Object.entries(g.feet)) {
      const h = homes[k], first = k === fly.lead, from = fly.from[k];
      if (N) {
        const small = clamp((fly.t + left) / 0.5, 0.4, 1), ahead = (from.x - h.x) * dx + (from.z - h.z) * dz, keys = [[0, ahead, from.y, from.pitch], ...LEAP(first, m, r).map(([t, x, y, tip]) => [t, x * small * cfg.step, y * small * cfg.step, tip])], along = through(keys, fly.u, 1), aside = 1 - leave;
        const x = h.x + dx * along + (from.x - h.x - dx * ahead) * aside, z = h.z + dz * along + (from.z - h.z - dz * ahead) * aside; f.x = p.x + c * x + s * z; f.z = p.z - s * x + c * z; f.yaw = a + from.yaw + wrap(h.yaw - from.yaw) * leave;
        const below = Math.max(under(f.x, f.z), here - 0.5), end = keys.at(-1)[2], y = lerp(through(keys, fly.u, 2), end + below - here, land); f.lift = Math.max(0, p.y + y - under(f.x, f.z)); f.pitch = through(keys, fly.u, 3) * lerp(1, roll, leave); f.swinging = false; f.carry = null; continue;
      }
      const up = first ? [0.02 + 0.1 * m + 0.1 * r, 0.17 + 0.13 * r, -0.05 - 0.1 * r] : [-0.08 - 0.19 * m - 0.23 * r, 0.15 + 0.19 * r, 0.4 + 0.6 * r];
      const down = first ? [0.07 + 0.1 * m + 0.15 * r, 0, -0.12 * m] : [0.04 - 0.18 * m - 0.22 * r, 0.17 * r, 0.15 * m + 0.7 * r];
      const mix = (i, start) => lerp(lerp(start, up[i], leave), down[i], reach);
      const along = lerp(up[0], down[0], reach) * cfg.step;
      const x = lerp(from.x, h.x + dx * along, leave), z = lerp(from.z, h.z + dz * along, leave);
      f.x = p.x + c * x + s * z; f.z = p.z - s * x + c * z; f.yaw = a + from.yaw + wrap(h.yaw - from.yaw) * leave;
      const below = Math.max(under(f.x, f.z), here - 0.5), y = lerp(lerp(from.y, up[1] * cfg.step, leave), down[1] * cfg.step + below - here, land); // height waits for the landing, so ground passing below doesn't tug at the feet
      f.lift = Math.max(0, p.y + y - under(f.x, f.z)); f.pitch = mix(2, from.pitch) * lerp(1, roll, leave); f.swinging = false; f.carry = null;
    }
    // Bring the stride round to the leading leg, so arms and landing agree with it
    g.phase = (g.phase + wrap(((fly.lead === 'L' ? 0 : 0.5) - g.phase) * TAU) / TAU * (1 - Math.exp(-dt * 9)) + 1) % 1;
    g.twist *= Math.exp(-dt * 10); g.low *= Math.exp(-dt * 6);
  }

  /** Rhythmic body motion for this instant; stride is +1 when the left foot is furthest forward. */
  g.body = () => {
    const mid = g.phase - g.duty / 2, still = 1 - g.air, wave = (late) => Math.cos(2 * TAU * (mid - late)) * g.move * still;
    if (N) return {
      stride: Math.cos(TAU * g.phase) * g.move, late: Math.cos(TAU * (g.phase - 0.09)) * g.move, bounce: wave(0) * -N.bob[1] * g.run,
      bob: wave(0) * lerp(N.bob[0], -N.bob[1], g.run) * (1 - 0.3 * g.rear) - (lerp(N.sink[0], N.sink[1], g.run) + 0.015 * g.rear) * g.move,
      jolt: -wave(0.05) * g.run, settle: -wave(0.1) * g.run,
      roll: Math.cos(TAU * mid) * g.move * still, sway: Math.cos(TAU * mid) * lerp(N.sway[0], N.sway[1], g.run) * g.move * still,
    };
    return {
      stride: Math.cos(TAU * g.phase) * g.move,
      late: Math.cos(TAU * (g.phase - 0.09)) * g.move, // follow-through for the forearms
      bounce: wave(0) * -0.047 * g.run * cfg.step, // the up-and-down part of a run alone, for the neck to soak up
      bob: (wave(0) * lerp(0.028, -0.047, g.run) * (1 - 0.4 * g.rear) - 0.025 * g.rear * g.move - lerp(0.012, 0.045, g.run) * g.move) * cfg.step,
      // The landing travels up the body: chest dips just after the hips, then the shoulders and arms
      jolt: -wave(0.05) * g.run, settle: -wave(0.1) * g.run,
      roll: Math.cos(TAU * mid) * g.run * g.move * still,
      sway: Math.cos(TAU * mid) * lerp(0.03, 0.012, g.run) * g.move * still * cfg.step,
    };
  };
  return g;
}
