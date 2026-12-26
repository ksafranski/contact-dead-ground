// Loose stone: blocks that fall, land on one another, topple and come to rest, and small chips that fly and bounce.
// Everything heavy falls together: each block meets the ground, whatever stands, and every other falling block, and one that lies still is let go again when what it lies on goes.
import * as THREE from 'three';
import { ball, boxAt, boxOf, clash, fewest, met, moveBox, touch } from '../kit/contact.js';
import { clamp } from '../kit/noise.js';

const GRAVITY = 9.81, LONGEST = 1 / 58, MOST = 320, ROUNDS = 8, MARGIN = 0.02, SLACK = 0.006;
/** How well things grip: stone on earth, on stone, on somebody. */
const EARTH = 0.8, STONE = 0.62, CLOTH = 0.7;
const REACH = 0.3; // how near a stone's side has to come to the middle of a man to catch him, m
/** How little, m, it must have shifted, and for how long, before it counts as lying still: what is longer than a metre, more by as much. */
const STILL = 0.02, WHILE = 0.4;
const CORNERS = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x, y, z])));
/** For each contact: which way it faces and two ways across, how a push along each of the three turns both bodies, and what has been pushed so far. */
const ROW = 13, SIZE = 3 * 3 + 3 * ROW + 10, PUSH = 48, GAP = 51, GOAL = 52, GRIP = 53, AT = 54, SPEED = 57;

/** Hurts somebody a stone has caught. What comes in a heap counts for less, stone by stone. m.load: how much he has just taken, which combat.js lets go again. what: of what. */
export function bruise(m, harm, dir, what = 'stone') { const had = m.load ?? 0, hurt = harm / (1 + had / 60); m.load = had + hurt; m.hurt(hurt, dir.clone().normalize(), null, 0.15, { by: what }); }
/** world: from createWorld. people(): those a falling stone can hit. */
export function createDebris({ world, people = () => [] }) {
  const bodies = [], freed = [], turn = new THREE.Quaternion(), a = new THREE.Vector3(), r = new THREE.Vector3(), low = { x: 0, y: 1, z: 0 };
  let K = new Float64Array(SIZE * 512), was = new Float64Array(SIZE * 512), A = [], B = [], S = [], n = 0, pairs = new Map(), old = new Map(), marks = 1; const MANY = 40, spots = new Float64Array(MANY * 7), near = [], knocked = []; // knocked: what lay still and has been struck
  let nudged = false; world.watch = (s) => { if (!s.soft && !nudged) freed.push(s); };
  /** Lets go of something that lay still. What lies on it is only let go once it has really shifted. */
  function wake(s) { boxOf(s); nudged = true; const b = s.wake(); nudged = false; if (b && !s.soft) { b.left = s; if (s.from) [b.p0, b.q0] = s.from; } return b; }
  // Those who go down are in the way of stones (below), and stones are in the way of them
  world.loose = (x, y, z, r, to, margin, n) => {
    for (const b of bodies) { if (n > 5) break; const k = b.far + r + margin, dx = b.p.x - x, dy = b.p.y - y, dz = b.p.z - z; if (!b.solid || b.wait > 0 || dx * dx + dy * dy + dz * dz > k * k || !ball(b.box, x, y, z, r + margin, b.v)) continue; const o = n++ * 4; to[o] = touch.x; to[o + 1] = touch.y; to[o + 2] = touch.z; to[o + 3] = touch.d; }
    return n;
  };
  const crowd = [], leaning = [], rested = []; let glance = 0; // crowd: people near what is falling, as boxes; leaning: stones at rest on somebody; rested: those that have only just come to rest

  /** How far b, or a corner of it, is from where it was. */
  const shift = (b, p, q) => { const c = Math.min(1, Math.abs(b.q.dot(q))); return b.p.distanceTo(p) + 2 * Math.sqrt(1 - c * c) * b.far; };
  const name = (s) => (s.uid ??= marks++);
  /** Gets ready to stop b going into a (or into something that stands, when a is null) at a point. n: from a to b. */
  function contact(a, b, s, nx, ny, nz, px, py, pz, gap, grip) {
    if ((n + 1) * SIZE > K.length) { const k = new Float64Array(K.length * 2), w = new Float64Array(K.length * 2); k.set(K); w.set(was); K = k; was = w; }
    const o = n * SIZE; A[n] = a; B[n] = b; S[n] = s; n++; K[o] = nx; K[o + 1] = ny; K[o + 2] = nz; let tx, ty, tz; if (Math.abs(nx) < 0.6) { const l = Math.hypot(ny, nz); tx = 0; ty = nz / l; tz = -ny / l; } else { const l = Math.hypot(nx, nz); tx = -nz / l; ty = 0; tz = nx / l; }
    K[o + 3] = tx; K[o + 4] = ty; K[o + 5] = tz; K[o + 6] = ny * tz - nz * ty; K[o + 7] = nz * tx - nx * tz; K[o + 8] = nx * ty - ny * tx;
    const ax = a ? px - a.p.x : 0, ay = a ? py - a.p.y : 0, az = a ? pz - a.p.z : 0, bx = px - b.p.x, by = py - b.p.y, bz = pz - b.p.z;
    for (let d = 0; d < 3; d++) {
      const e = o + d * 3, c = o + 9 + d * ROW, x = K[e], y = K[e + 1], z = K[e + 2]; let m = b.im;
      let u = by * z - bz * y, v = bz * x - bx * z, w = bx * y - by * x, I = b.iw; K[c + 3] = u; K[c + 4] = v; K[c + 5] = w; K[c + 9] = I[0] * u + I[1] * v + I[2] * w; K[c + 10] = I[1] * u + I[3] * v + I[4] * w; K[c + 11] = I[2] * u + I[4] * v + I[5] * w; m += u * K[c + 9] + v * K[c + 10] + w * K[c + 11];
      if (a) { m += a.im; u = ay * z - az * y; v = az * x - ax * z; w = ax * y - ay * x; I = a.iw; K[c] = u; K[c + 1] = v; K[c + 2] = w; K[c + 6] = I[0] * u + I[1] * v + I[2] * w; K[c + 7] = I[1] * u + I[3] * v + I[4] * w; K[c + 8] = I[2] * u + I[4] * v + I[5] * w; m += u * K[c + 6] + v * K[c + 7] + w * K[c + 8]; }
      K[c + 12] = 1 / m; K[o + PUSH + d] = 0;
    }
    K[o + GAP] = gap; K[o + GRIP] = grip; K[o + AT] = px; K[o + AT + 1] = py; K[o + AT + 2] = pz; K[o + GOAL] = 0;
    // What it took to hold them apart a moment ago is the best guess for now
    let best = b.near * b.near, hit = -1; for (let i = from; i < to; i++) { const q = i * SIZE, d = (was[q + AT] - px) ** 2 + (was[q + AT + 1] - py) ** 2 + (was[q + AT + 2] - pz) ** 2; if (d < best) { best = d; hit = q; } }
    const along = speed(o, 0, a, b); K[o + SPEED] = along;
    if (hit >= 0) { was[hit + AT] = Infinity; for (let d = 0; d < 3; d++) shove(o, d, a, b, (K[o + PUSH + d] = was[hit + PUSH + d] * 0.95)); } else if (along < -1 && !s?.limb && !a?.ghost) { K[o + GOAL] = -along * Math.max(b.bounce, a ? a.bounce : 0); if (-along > b.hard) { b.hard = -along; b.soft = !a && !s; } if (a && -along > a.hard) { a.hard = -along; a.soft = false; } }
  }
  /** How fast they part along one of a contact's three ways. */
  function speed(o, d, a, b) {
    const e = o + d * 3, c = o + 9 + d * ROW, v = b.v, w = b.w; let s = K[e] * v.x + K[e + 1] * v.y + K[e + 2] * v.z + K[c + 3] * w.x + K[c + 4] * w.y + K[c + 5] * w.z;
    if (a) { const p = a.v, q = a.w; s -= K[e] * p.x + K[e + 1] * p.y + K[e + 2] * p.z + K[c] * q.x + K[c + 1] * q.y + K[c + 2] * q.z; } return s;
  }
  function shove(o, d, a, b, j) {
    const e = o + d * 3, c = o + 9 + d * ROW, x = K[e] * j, y = K[e + 1] * j, z = K[e + 2] * j, v = b.v, w = b.w, m = b.im; v.x += x * m; v.y += y * m; v.z += z * m; w.x += K[c + 9] * j; w.y += K[c + 10] * j; w.z += K[c + 11] * j;
    if (a) { const p = a.v, q = a.w, k = a.im; p.x -= x * k; p.y -= y * k; p.z -= z * k; q.x -= K[c + 6] * j; q.y -= K[c + 7] * j; q.z -= K[c + 8] * j; }
  }
  /** One round of holding everything apart. out: also easing apart what already overlaps. */
  function round(h, out) {
    for (let i = 0; i < n; i++) {
      const o = i * SIZE, a = A[i], b = B[i], most = K[o + GRIP] * K[o + PUSH];
      for (let d = 1; d < 3; d++) { const p = o + PUSH + d, had = K[p], j = clamp(had - speed(o, d, a, b) * K[o + 21 + d * ROW], -most, most); K[p] = j; shove(o, d, a, b, j - had); }
      const gap = K[o + GAP], goal = gap > 0 ? -gap / h : out ? Math.max(K[o + GOAL], Math.min((0.2 * Math.max(0, -gap - SLACK)) / h, 1)) : K[o + GOAL], p = o + PUSH, had = K[p], j = Math.max(0, had + (goal - speed(o, 0, a, b)) * K[o + 21]); K[p] = j; shove(o, 0, a, b, j - had);
    }
  }

  /** Where b's own points meet the ground, or something that isn't a box: the four that matter most. */
  function points(b, s, key) {
    let m = 0; const { pts, size } = b;
    for (const q of pts) {
      r.set(q[0] * size.x, q[1] * size.y, q[2] * size.z).applyQuaternion(b.q).add(b.p); const o = m * 7; let gap;
      if (s) { if (!world.dip(s, r.x, r.y, r.z)) continue; const w = world.out; gap = -w.d; spots[o + 4] = w.x; spots[o + 5] = w.y; spots[o + 6] = w.z; } else if ((gap = r.y - world.ground(r.x, r.z)) > b.near * 0.4) continue;
      spots[o] = r.x; spots[o + 1] = r.z; spots[o + 2] = gap; spots[o + 3] = r.y; if (++m === MANY) break;
    }
    if (!m) return; m = fewest(spots, m, 7); before(key);
    for (let o = 0; o < m * 7; o += 7) { if (!s) { world.slope(spots[o], spots[o + 1], low); spots[o + 4] = low.x; spots[o + 5] = low.y; spots[o + 6] = low.z; spots[o + 2] *= low.y; } contact(null, b, s, spots[o + 4], spots[o + 5], spots[o + 6], spots[o], spots[o + 3], spots[o + 1], spots[o + 2], s ? STONE : EARTH); }
    after(key);
  }
  /** Around the contacts of one body and another, or something standing: finds what they had a moment ago, and notes what they have now. */
  let from = 0, to = 0, start = 0; const before = (key) => { const at = old.get(key) ?? 0; from = Math.floor(at / 16); to = from + (at % 16); start = n; }, after = (key) => { if (n > start) pairs.set(key, start * 16 + (n - start)); };
  function touching(a, b, s, m, grip, key) { before(key); for (let i = 0; i < m; i++) contact(a, b, s, met.nx, met.ny, met.nz, met.at[i * 4], met.at[i * 4 + 1], met.at[i * 4 + 2], met.at[i * 4 + 3], grip); after(key); }
  const boxes = (p, q, a, b, s, key) => { const m = clash(p, q, a && a.near < b.near ? a.near * 0.4 : b.near * 0.4); if (m) touching(a, b, s, m, STONE, key); };

  /** Somebody in a stone's way. One who is lying on something holds up what comes down on him; otherwise he is light, and is pushed aside. */
  function body(l, b, h, key) {
    const m = clash(l, b.box, MARGIN + Math.min(0.3, b.v.length() * h)); if (!m || (l.stands && Math.abs(met.ny) > 0.5)) return; const a = l.stands || (l.held && met.ny > 0.35) ? null : l.body; touching(a, b, l, m, CLOTH, key);
  }
  function step(h) {
    const live = bodies.length; [K, was] = [was, K]; [pairs, old] = [old, pairs]; pairs.clear(); n = 0;
    for (const b of bodies) {
      if (b.wait > 0) { b.wait -= h; if (b.wait > 0) continue; } b.age += h; b.v.y -= GRAVITY * h; const lying = b.off < 0.1, slow = lying && b.age > 4 && b.v.lengthSq() < 0.16, k = Math.exp(-h * (0.05 + (slow ? 5 : lying ? 0.8 : 0))), t = Math.exp(-h * (0.15 + (slow ? 7 : lying ? (b.thin ? 6 : 2.4) : 0))); // rough stone doesn't creep for ever
      b.v.multiplyScalar(k); b.w.multiplyScalar(t); b.on = false;
      // How hard it is to turn, the way it lies now
      const { a } = b.box, [x, y, z] = b.ii, I = b.iw; I[0] = x * a[0] * a[0] + y * a[3] * a[3] + z * a[6] * a[6]; I[1] = x * a[0] * a[1] + y * a[3] * a[4] + z * a[6] * a[7]; I[2] = x * a[0] * a[2] + y * a[3] * a[5] + z * a[6] * a[8]; I[3] = x * a[1] * a[1] + y * a[4] * a[4] + z * a[7] * a[7]; I[4] = x * a[1] * a[2] + y * a[4] * a[5] + z * a[7] * a[8]; I[5] = x * a[2] * a[2] + y * a[5] * a[5] + z * a[8] * a[8];
    }
    for (let i = 0; i < live; i++) {
      const b = bodies[i]; if (b.wait > 0) continue; const { p } = b, reach = b.far;
      if (p.y - reach - 0.5 < world.ground(p.x, p.z)) points(b, null, b.id * 1048576);
      near.length = 0; for (const s of world.around(p.x, p.z, reach)) if (!s.soft && s.top > p.y - reach - MARGIN && s.low < p.y + reach + MARGIN) near.push(s);
      for (const s of near) { if (b.skip?.has(s)) continue; const q = b.solid ? boxOf(s) : null, key = b.id * 1048576 + (name(s) % 1048576); if (!q) { points(b, s, key); continue; } const x = q.x - p.x, y = q.y - p.y, z = q.z - p.z, d = q.r + b.box.r + MARGIN; if (x * x + y * y + z * z < d * d) boxes(q, b.box, null, b, s, key); }
      for (const { at, limbs } of crowd) { if (at.distanceToSquared(p) > (1.5 + reach) ** 2) continue; for (const l of limbs) { const x = l.x - p.x, y = l.y - p.y, z = l.z - p.z, d = l.r + b.box.r + 0.3; if (x * x + y * y + z * z < d * d) body(l, b, h, b.id * 1048576 + (name(l) % 1048576)); } }
      if (b.solid) for (let j = 0; j < live; j++) {
        const c = bodies[j], held = c.wait > 0; if (j === i || !c.solid || (j < i && !held)) continue; const x = c.p.x - p.x, y = c.p.y - p.y, z = c.p.z - p.z, d = b.box.r + c.box.r + MARGIN; if (x * x + y * y + z * z > d * d) continue;
        const key = b.id * 1048576 + (c.id % 1048576); if (held) boxes(c.box, b.box, null, b, null, key); else boxes(b.box, c.box, b, c, null, key);
      }
      // Lumps get out of the way of blocks, and never hold one up
      else for (const c of bodies) { if (!c.solid || c.wait > 0) continue; const x = c.p.x - p.x, y = c.p.y - p.y, z = c.p.z - p.z, d = b.box.r + c.box.r + MARGIN; if (x * x + y * y + z * z < d * d) boxes(c.box, b.box, null, b, c, b.id * 1048576 + (c.id % 1048576)); }
    }
    for (let i = 0; i < ROUNDS; i++) round(h, true);
    for (const b of bodies) {
      if (b.wait > 0) continue; b.lies = null; b.p.addScaledVector(b.v, h); const s = b.w.length(); if (s > 14) b.w.multiplyScalar(14 / s); if (s > 1e-5) b.q.premultiply(turn.setFromAxisAngle(a.copy(b.w).normalize(), Math.min(s, 14) * h)).normalize(); moveBox(b.box, b.p, b.q);
    }
    for (let i = 0; i < 3; i++) round(h, false); // without the easing, so that nothing is thrown by it
    for (let i = 0; i < n; i++) {
      const o = i * SIZE, a = A[i], b = B[i], s = S[i]; if ((K[o + PUSH] <= 0 && K[o + GAP] > 0) || a?.ghost) continue; b.on = true; if (s?.limb) { b.lies = s; continue; } if (a) a.on = true; else if (s?.wake && K[o + SPEED] < -0.8 && K[o + PUSH] > 0.3 * (s.mass ?? 0)) knocked.push([s, -K[o] * K[o + PUSH], -K[o + 1] * K[o + PUSH], -K[o + 2] * K[o + PUSH], K[o + AT], K[o + AT + 1], K[o + AT + 2], -K[o + SPEED]]);
    }
    for (const b of bodies) if (!(b.wait > 0)) { b.off = b.on ? 0 : b.off + h; if (shift(b, b.p1, b.q1) > (b.age > 14 ? 5 : b.age > 9 ? 2 : 1) * STILL * Math.max(1, 2 * b.far) || b.off > 0.15) { b.p1.copy(b.p); b.q1.copy(b.q); b.still = 0; } else b.still += h; b.calm = b.still; b.under = Infinity; if (b.left && shift(b, b.p0, b.q0) > STILL) { freed.push(b.left); b.left = null; } }
    // One comes to rest once what holds it up has, or it would be left hanging
    for (let more = true, k = 0; more && k < 40; k++) {
      more = false; for (let i = 0; i < n; i++) { const a = A[i], b = B[i], o = i * SIZE; if (!a || a.ghost || a.calm === b.calm) continue; const up = K[o + 1]; if (Math.abs(up) < 0.3 && K[o + PUSH] <= 0 && K[o + GAP] > 0) continue; if (up > -0.3 && a.calm < b.calm) { b.calm = a.calm; more = true; } else if (up < 0.3 && b.calm < a.calm) { a.calm = b.calm; more = true; } }
    }
    for (let i = 0; i < n; i++) if (S[i]?.pts && K[i * SIZE + 1] > -0.3) B[i].under = Math.min(B[i].under, S[i].calm); // a lump on a block that isn't still yet
    for (const b of bodies) b.done = !(b.wait > 0) && (((b.calm > WHILE || (!b.solid && b.age > 5 && b.off < 0.15)) && b.under > WHILE) || b.p.y < world.ground(b.p.x, b.p.z) - 3);
    for (const [s, x, y, z, px, py, pz, hard] of knocked) { if (!s.there) continue; const b = wake(s); if (b) { b.hard = hard; const m = 0.5 * b.im; b.v.set(x, y, z).multiplyScalar(m).clampLength(0, 1.5); b.w.set(px, py, pz).sub(b.p).cross(a.set(x, y, z)).multiplyScalar(0.5 * Math.min(...b.ii)).clampLength(0, 3); } } knocked.length = 0;
  }

  /** Lets go of whatever lay on something that has gone, and of what lay on that. */
  function release() {
    for (let i = 0; i < freed.length && i < 600; i++) {
      const s = freed[i]; if (s.there) continue; const p = boxOf(s) ?? { x: s.x, y: (s.low + s.top) / 2, z: s.z, h: [s.reach * 0.8, (s.top - s.low) / 2, s.reach * 0.8], a: UPRIGHT, r: s.reach * 1.5 };
      for (const o of [...world.around(s.x, s.z, s.reach + 0.05)]) if (o.wake && o.top > s.low && o.low < s.top + 0.06 && clash(p, boxOf(o), 0.05) && met.ny > -0.3) wake(o);
    }
    freed.length = 0;
  }
  /** Looks again, a little after they came to rest, whether stones really lie on something. */
  function doubt(dt) {
    for (const d of rested) d.t -= dt;
    for (let k = 0; k < 12 && rested.length && rested[0].t < 0; k++) {
      const { s, tries } = rested.shift(), b = s.there && s.wake && boxOf(s); if (!b) continue; let held = false;
      for (const o of world.around(s.x, s.z, s.reach + 0.05)) { if (o === s || o.soft || o.top < s.low - 0.05 || o.low > s.top) continue; const c = boxOf(o); if (!c || (clash(c, b, 0.035) && met.ny > 0.2)) { held = true; break; } }
      for (let i = 0; i < 8 && !held; i++) { const x = i & 1 ? 1 : -1, y = i & 2 ? 1 : -1, z = i & 4 ? 1 : -1, at = (k) => x * b.h[0] * b.a[k] + y * b.h[1] * b.a[k + 3] + z * b.h[2] * b.a[k + 6]; held = b.y + at(1) - world.ground(b.x + at(0), b.z + at(2)) < 0.05; }
      if (!held && !leaning.some((l) => l.s === s)) { const n = wake(s); if (n) n.tries = tries + 1; }
    }
  }
  /** Who is near enough to be in the way. */
  function gather() {
    crowd.length = 0;
    for (const m of people()) {
      const { doll } = m.inst, at = doll ? doll.p : m.inst.object.position; if (!bodies.some((b) => !(b.wait > 0) && b.p.distanceToSquared(at) < 6)) continue; if (doll) { crowd.push({ at, limbs: doll.parts() }); continue; }
      const l = (m.column ??= { limb: true, stands: true, x: 0, y: 0, z: 0, h: [0.2, 0.85, 0.2], a: UPRIGHT, r: 0.9 }); l.x = at.x; l.y = at.y + 0.9; l.z = at.z; if (m.alive) crowd.push({ at, limbs: [l] });
    }
  }
  /** How badly a stone hits him, by its weight and how fast it was coming at him: 0 if it misses. */
  function blow(b, m) {
    const at = m.inst.object.position, y = clamp(b.p.y, at.y + 0.3, at.y + 1.72), x = at.x - b.p.x, z = at.z - b.p.z, near = b.far + REACH; a.set(x, y - b.p.y, z); if (a.lengthSq() > near * near) return 0;
    const { a: q, h } = b.box; let gap = 0; for (let i = 0; i < 9; i += 3) gap += Math.max(0, Math.abs(a.x * q[i] + a.y * q[i + 1] + a.z * q[i + 2]) - h[i / 3]) ** 2;
    if (gap > REACH * REACH) return 0; const into = b.went.dot(a.normalize()); return into < 2.2 ? 0 : clamp(0.8 * into * Math.sqrt(b.mass * 2300), 3, 90);
  }
  /** Stones that lie on somebody come down when he is moved from under them. */
  function lean(dt) {
    if ((glance -= dt) > 0) return; glance = 0.2;
    for (let i = leaning.length - 1; i >= 0; i--) { const { s, l, x, y, z } = leaning[i]; if (s.there) { l.refresh(); if (Math.hypot(l.x - x, l.y - y, l.z - z) < 0.05) continue; if (s.wake) wake(s); } leaning.splice(i, 1); }
  }
  return {
    bodies,
    /** So much is coming down that what breaks had better not break into much. */
    get crowded() { return bodies.length > 170; },
    /** Too much is coming down already for anything that can wait. */
    get full() { return bodies.length >= MOST - 20; },
    /**
     * half: half sizes. solid: a block, which other blocks land on; without it, it holds nothing up and only makes way. points, size: where it touches the ground, if not at the corners, and how large it is drawn. thin: a plate, which soon stops rattling. bounce: how much of its speed it springs back with. skip: solids it takes no notice of, a Set.
     * v, w: how it moves and spins. wait: seconds before it is let go. move(p, q) draws it; land(speed, p, soft, b) when it hits hard, soft if that was earth; it may take b away again and put pieces in its place. rest(p, q) is called once it lies still, and may give back the solid it has become: if that has a `wake`, which adds it here again and returns the body, it is let go when it is struck or loses what it lies on.
     * Returns the body, or false if there are too many already. (near, in it: how close two places on it count as the same one from one moment to the next.)
     */
    add({ p, q, half, solid = false, points, size, thin = false, bounce = 0.04, skip = null, v, w, move, rest, land, wait = 0 }) {
      if (bodies.length >= MOST) return false; const mass = Math.max(0.004, 8 * half.x * half.y * half.z), x = half.x ** 2, y = half.y ** 2, z = half.z ** 2, k = 3 / mass, pts = points ?? CORNERS, s = points ? size : half;
      const b = { id: marks++, p: p.clone(), q: q.clone(), p0: p.clone(), q0: q.clone(), p1: p.clone(), q1: q.clone(), left: null, half, solid, pts, size: s, far: Math.max(half.length(), points ? Math.max(...points.map((c) => Math.hypot(c[0] * s.x, c[1] * s.y, c[2] * s.z))) : 0), near: Math.min(0.05, 0.4 * Math.min(half.x, half.y, half.z)), thin, bounce, skip, mass, im: 1 / mass, ii: [k / (y + z), k / (x + z), k / (x + y)], iw: new Float64Array(6), box: boxAt(p, q, half), v: v.clone(), went: v.clone(), w: w.clone(), move, rest, land, wait, on: false, still: 0, age: 0, hard: 0, hurt: false, done: false, calm: 0, under: Infinity, tries: 0, off: 1, soft: false, lies: null }; bodies.push(b); return b;
    },
    remove(b) { const i = bodies.indexOf(b); if (i >= 0) bodies.splice(i, 1); if (b.left) freed.push(b.left); },
    clear() { bodies.length = freed.length = rested.length = leaning.length = crowd.length = 0; pairs.clear(); old.clear(); },
    update(dt) {
      if (leaning.length) lean(dt); if (rested.length) doubt(dt); if (freed.length) release(); if (!bodies.length) return; gather(); for (const b of bodies) if (!b.hurt) b.went.copy(b.v); dt = Math.min(dt, 0.05); const steps = Math.ceil(dt / LONGEST); for (let i = 0; i < steps; i++) step(dt / steps);
      const over = []; for (let i = bodies.length - 1; i >= 0; i--) {
        const b = bodies[i]; if (b.wait > 0) continue; b.move(b.p, b.q);
        if (b.hard > 1.6) b.land?.(b.hard, b.p, b.soft, b); b.hard = 0; if (bodies[i] !== b) continue; // gone to pieces
        if (!b.hurt && b.went.lengthSq() > 5) for (const m of people()) { const harm = m.alive ? blow(b, m) : 0; if (!harm) continue; b.hurt = true; bruise(m, harm, b.went); b.v.multiplyScalar(0.4); a.copy(b.p).sub(m.inst.object.position).setY(0); b.v.addScaledVector(a.lengthSq() > 1e-4 ? a.normalize() : a.set(1, 0, 0), 1.3); break; }
        if (b.done) { bodies.splice(i, 1); over.push(b); }
      }
      for (const b of over) { const s = b.rest?.(b.p, b.q), l = b.lies; if (s) { s.mass = b.mass; if (b.left) s.from = [b.p0, b.q0]; } if (s && l && !l.stands) leaning.push({ s, l, x: l.x, y: l.y, z: l.z }); if (s && b.solid && b.tries < 3) rested.push({ s, t: 0.8, tries: b.tries }); }
    },
  };
}
const UPRIGHT = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);

/** Small stones thrown out by a hit. They stay where they land until the oldest are needed again. bounce: how much they spring back; slide: how much speed each knock leaves them. bite(c): called for the larger ones while they fly fast; says whether one has hit somebody. low: how much of its size is under the middle of it as it lies. drag: how much the air slows it. lies: it settles flat, as cloth does. */
export function createChips({ world, geometries, material, each = 90, bounce = 0.3, slide = 0.62, land = null, bite = null, low = 0.5, drag = 0, lies = false }) {
  const object = new THREE.Group(), O = new THREE.Matrix4().makeScale(0, 0, 0), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), size = new THREE.Vector3();
  const sets = geometries.map((g) => { const mesh = new THREE.InstancedMesh(g, material, each); for (let i = 0; i < each; i++) mesh.setMatrixAt(i, O); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.renderOrder = 1; mesh.count = 1; object.add(mesh); return { mesh, next: 0, held: new Array(each).fill(null) }; });
  let live = [], turn = 0, riders = []; // riders: what lies on something that may drive off
  /** Which way it would roll off where it lies, if that is steep. */
  const downhill = (c) => { const under = c.p.y - c.s * low - 0.065, from = Math.random() * 6.283; for (let i = 0; i < 8; i++) { const a = from + i * 0.785, x = Math.cos(a), z = Math.sin(a); if (!world.inside(c.p.x + x * 0.13, under, c.p.z + z * 0.13)) return [x, z]; } return null; };
  const take = (p, v, s) => { const set = sets[(turn = (turn + 1) % sets.length)], i = set.next; set.next = (i + 1) % each; set.mesh.count = Math.max(set.mesh.count, i + 1); const was = set.held[i]; if (was?.live) live.splice(live.indexOf(was), 1); return (set.held[i] = { set, i, p: p.clone(), v: v.clone(), s, a: Math.random() * 6, b: Math.random() * 6, spin: 6 + Math.random() * 14, age: 0, live: false }); };
  const draw = (c) => c.set.mesh.setMatrixAt(c.i, m4.compose(c.p, q.setFromEuler(e.set(c.a, c.b, 0)), size.setScalar(c.s)));
  return {
    object,
    /** Puts one down where it is to lie. */
    lay(p, s) { const c = take(p, new THREE.Vector3(), s); draw(c); c.set.mesh.instanceMatrix.needsUpdate = true; },
    /** Throws those lying within r of a place out of it again. */
    stir(p, r) { for (const { held } of sets) for (const c of held) if (c && !c.live) { const x = c.p.x - p.x, z = c.p.z - p.z, d = Math.hypot(x, z); if (d > r || Math.abs(c.p.y - p.y) > 1.2) continue; const k = (2 + Math.random() * 3) / Math.max(d, 0.15); c.v.set(x * k, 2 + Math.random() * 3, z * k).clampLength(0, 6.5); c.age = 0; c.live = true; live.push(c); } },
    /** Lets go of those within r of a place that have nothing under them any more. */
    unsettle(p, r) { for (const { held } of sets) for (const c of held) if (c && !c.live && c.p.distanceTo(p) < r && !world.inside(c.p.x, c.p.y - c.s * low - 0.07, c.p.z)) { c.v.set(0, 0, 0); c.age = 0; c.live = true; live.push(c); } },
    add(p, v, s) { const c = take(p, v, s); c.live = true; live.push(c); },
    clear() { live = []; riders = []; for (const set of sets) { const { mesh } = set; set.held.fill(null); set.next = 0; mesh.count = 1; for (let i = 0; i < each; i++) mesh.setMatrixAt(i, O); mesh.instanceMatrix.needsUpdate = true; } },
    update(dt) {
      if (riders.length) riders = riders.filter((r) => { const { c, s, x, z, top } = r; if (c.live || c.set.held[c.i] !== c) return false; if (Math.abs(s.x - x) + Math.abs(s.z - z) + Math.abs(s.top - top) < 0.03) return true; c.v.set(0, 0, 0); c.age = 0; c.live = true; live.push(c); return false; });
      if (!live.length) return; const used = new Set();
      live = live.filter((c) => {
        c.age += dt; if (drag) c.v.multiplyScalar(Math.max(0, 1 - drag * dt)); c.v.y -= GRAVITY * dt; c.p.addScaledVector(c.v, dt); c.a += c.spin * dt; c.b += c.spin * 0.7 * dt;
        if (bite && !c.bit && c.s > 0.028 && c.v.lengthSq() > 27 && bite(c)) { c.bit = true; c.v.multiplyScalar(0.25); }
        const at = world.inside(c.p.x, c.p.y - c.s * low, c.p.z); let on = c.age < (at ? 6 : 12); // never in the air, unless it has got lost
        if (at) { c.p.x += at.x * at.d; c.p.y += at.y * at.d; c.p.z += at.z * at.d; const vn = c.v.x * at.x + c.v.y * at.y + c.v.z * at.z; if (vn < 0) { if (land && !c.down) { c.down = true; land(c.p); } const k = vn * (1 + bounce); c.v.x -= at.x * k; c.v.y -= at.y * k; c.v.z -= at.z * k; c.v.multiplyScalar(slide); c.spin *= 0.6; } if (c.v.lengthSq() < 0.05) { const off = at.s && downhill(c); if (off && on) c.v.set(off[0] * 0.9, 0.2, off[1] * 0.9); else on = false; } } if (lies && (at || !on)) { const flat = Math.round(c.a / Math.PI) * Math.PI; c.spin = 0; c.a = on ? c.a + (flat - c.a) * Math.min(1, dt * 14) : flat; }
        if (!on && at?.s?.car) riders.push({ c, s: at.s, x: at.s.x, z: at.s.z, top: at.s.top });
        draw(c); used.add(c.set.mesh); return (c.live = on);
      });
      for (const m of used) m.instanceMatrix.needsUpdate = true;
    },
  };
}
