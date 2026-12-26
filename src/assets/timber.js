// Trees and logs under explosions. A trunk snaps where it is hit, leaving a splintered stump; what stood on it topples away from the blast, comes to rest on its
// branches, and is a log from then on: something to climb over or lie behind, that rolls when a blast shoves it and breaks where one lands on it.
//
// Both are cut from the same description of a trunk, h metres along it before scaling:
// { kind, rings: [h], line(h): its middle, thick(h), swell(h, angle), sides, wrap, limbs: [{ h, points, sides }], clumps: [{ h, … }] or none, heart, tone }
import * as THREE from 'three';
import { clamp, lerp, noise2, smooth } from '../kit/noise.js';
import { block, post } from '../kit/world.js';
import { barkGeometry, leaves, limb, sheet } from './trees.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = (a, b) => a + (b - a) * Math.random(), rnd = (a = 1) => R(-a, a), GRAVITY = 9.81, STEP = 1 / 120, MOST = 36;

/**
 * Torn wood closing an end: first is where the ring at that end starts in `wood`, C the middle of it, way 1 or -1 along the axis. Pushes the ring itself out into a ragged rim.
 * rough: how ragged. tone: color of the wood. fresh: long splinters, partly charred.
 */
export function torn(wood, raw, { first, sides: S, C, axis, way, rough = 1, tone = [0.46, 0.34, 0.215], seed = 0, fresh = false }) {
  const { pos, tint } = raw, base = pos.length / 3, even = fresh ? 0.45 : 1, jag = (q) => rough * even * (0.02 + 0.2 * noise2((q % S) * 0.55 + 1.7 + seed, 4.2 + way) + 0.07 * noise2((q % S) * 2.3 + seed, 8.1 + way));
  for (let q = 0; q <= S; q++) { const j = (first + q) * 3, d = way * jag(q); wood.pos[j] += axis.x * d; wood.pos[j + 1] += axis.y * d; wood.pos[j + 2] += axis.z * d; }
  for (let i = 0; i <= 12; i++) {
    const k = 1 - i / 12, out = 0.35 + 0.6 * noise2(i * 0.9 + seed, 3 + way);
    for (let q = 0; q <= S; q++) {
      const j = (first + q) * 3, e = V(wood.pos[j], wood.pos[j + 1], wood.pos[j + 2]), n = noise2((q % S) * (0.35 + 0.3 * k) + 3 + seed, i * 2.3 + way);
      if (i) { const d = e.clone().sub(C).dot(axis), tall = fresh ? 0.12 * Math.max(0, noise2((q % S) * 0.9 + seed, i * 1.7) - 0.45) * Math.min(1, k * 2.5) : 0; e.addScaledVector(axis, -d).lerp(C, 1 - k).addScaledVector(axis, way * (rough * ((fresh ? 0.03 + 0.1 * noise2((q % S) * 0.8 + seed, i * 0.8 + way) : k ? 0.03 + 0.17 * out * n : 0.07) + tall) + (k ? (noise2((q % S) * 1.9 + seed, i * 1.3) - 0.5) * 0.03 : 0))); }
      const crack = i < 11 && noise2((q % S) * 1.31 + 9 + seed, 2 + way) > 0.68 ? 0.35 : 1, burnt = fresh ? 1 - 0.45 * smooth(0.5, 0.72, noise2((q % S) * 0.4 + seed, i * 0.5 + 7)) : 1, w = fresh ? lerp(0.45, 1.05, noise2((q % S) * 1.7 + seed, i * 0.6)) * (i ? 1 : 0.6) * lerp(1, crack, 0.4) * burnt : lerp(0.5, 1, n) * (i ? (i & 1 ? 0.72 : 1.08) : 0.4) * lerp(0.75, 1.05, k) * crack; // freshly torn it is pale all over: dark rings would look hollow
      pos.push(e.x, e.y, e.z); tint.push(tone[0] * w, tone[1] * w, tone[2] * w);
      if (i && q < S) { const a = base + i * (S + 1) + q, b = a - S - 1; raw.idx.push(b, a, b + 1, b + 1, a, a + 1); }
    }
  }
  if (!fresh) return;
  // Splinters standing up out of it, thin and many, longest round one side
  const wide = V(wood.pos[first * 3], wood.pos[first * 3 + 1], wood.pos[first * 3 + 2]).sub(C), x = wide.addScaledVector(axis, -wide.dot(axis)).clone(), z = V().crossVectors(axis, x), size = x.length(), lead = Math.random() * 6.283, at = V(), tip = V(), foot = V();
  for (let i = 0; i < 90; i++) {
    const a = Math.random() * 6.283, d = Math.random() ** 0.45 * 0.93, c = Math.cos(a), s = Math.sin(a), long = size * (0.28 + 0.9 * Math.random() ** 1.8) * (1 + 0.6 * Math.cos(a - lead)), w = size * R(0.03, 0.09) * Math.min(1.4, 0.7 + long / size * 0.5), k = R(0.55, 1.1) * (Math.random() < 0.25 ? 0.3 : 1), n = pos.length / 3, spin = Math.random() * 6;
    at.copy(C).addScaledVector(x, c * d).addScaledVector(z, s * d).addScaledVector(axis, -way * 0.03); tip.copy(at).addScaledVector(axis, way * (long + 0.05)).addScaledVector(x, (c * 0.22 + rnd(0.18)) * long / size).addScaledVector(z, (s * 0.22 + rnd(0.18)) * long / size);
    for (const up of [0, 0.6]) for (let e = 0; e < 3; e++) { const o = spin + e * 2.09, u = w * (up ? 0.7 : 1) / size; foot.lerpVectors(at, tip, up).addScaledVector(x, Math.cos(o) * u).addScaledVector(z, Math.sin(o) * u * (0.4 + 0.6 * (i & 1))); pos.push(foot.x, foot.y, foot.z); const l = k * (up ? 1.05 : 0.6) * (e ? 1 : 0.8); tint.push(tone[0] * l, tone[1] * l, tone[2] * l); }
    pos.push(tip.x, tip.y, tip.z); tint.push(tone[0] * k * 1.1, tone[1] * k * 1.1, tone[2] * k * 1.1);
    for (let e = 0; e < 3; e++) { const f = (e + 1) % 3; raw.idx.push(n + e, n + f, n + 3 + e, n + 3 + e, n + f, n + 3 + f, n + 3 + e, n + 3 + f, n + 6); }
  }
}
export function rawGeometry(raw) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(raw.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(raw.tint, 3)); g.setIndex(raw.idx); g.computeVertexNormals(); return g; }

/** The part of a trunk from lo to hi, with its branches: { wood, raw, leaf } geometries. ends: which of the two are freshly broken, or 'old' for a break that has weathered. */
function cut(src, lo, hi, ends) {
  const hs = [lo, ...src.rings.filter((h) => h > lo + 0.04 && h < hi - 0.04), hi], wood = sheet(), raw = { pos: [], tint: [], idx: [] }, S = src.sides;
  limb(hs.map((h) => [src.line(h), src.thick(h)]), S, wood, (i, a) => src.swell(hs[i], a), src.wrap && { ...src.wrap, run: src.wrap.run + (lo - src.rings[0]) });
  ends.forEach((kind, i) => {
    if (!kind) return; const h = i ? hi : lo, way = i ? 1 : -1, axis = src.line(h + 0.02).sub(src.line(h - 0.02)).normalize(), size = src.thick(h) / 0.24;
    torn(wood, raw, { first: i ? (hs.length - 1) * (S + 1) : 0, sides: S, C: src.line(h), axis, way, seed: kind === 'old' ? 0 : Math.random() * 60, fresh: kind !== 'old', rough: kind === 'old' ? src.rough[i] : 1.15 * clamp(size, 0.35, 1.3), tone: kind === 'old' ? undefined : src.tone });
  });
  for (const b of src.limbs) if (b.h > lo + 0.03 && b.h < hi - 0.03) limb(b.points, b.sides, wood);
  const clumps = src.clumps?.filter((c) => c.h > lo && c.h <= hi + 0.01) ?? [];
  return { wood: barkGeometry(wood), raw: raw.pos.length ? rawGeometry(raw) : null, leaf: clumps.length ? leaves(clumps, src.heart) : null };
}

/**
 * object: what to add things to. bark[kind], leaf[kind], shade[kind], raw: materials. standing: the trees that can fall, { src, group: [wood, crown], i, stand, solid, s }.
 * people(): who may be underneath. changed(): called when something has started or stopped moving. press(spots): flattens the grass there, [[x, z, r]].
 */
export function createTimber({ object, world, standing, bark, leaf, shade, raw, people, changed, press }) {
  const logs = [], stumps = [], shaken = [], m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4(), O = new THREE.Matrix4().makeScale(0, 0, 0), a = V(), b = V(), c = V(), d = V(), q = new THREE.Quaternion(); let fx = null, left = 0, lying = null, version = 0;
  const shown = (mesh, parent) => { mesh.castShadow = mesh.receiveShadow = true; mesh.renderOrder = 1; mesh.matrixAutoUpdate = false; parent.add(mesh); return mesh; };
  /** Meshes for one part, all in the trunk's own measure. M: where the trunk stood. */
  function build(src, lo, hi, ends, M) {
    const part = cut(src, lo, hi, ends), group = new THREE.Group(); group.matrixAutoUpdate = false; const e = M.elements, up = part.wood.attributes.normal; // moss stays on the side it grew on, however the trunk turns
    part.wood.setAttribute('aGrew', new THREE.Float32BufferAttribute(Array.from({ length: up.count }, (_, i) => (e[2] * up.getX(i) + e[6] * up.getY(i) + e[10] * up.getZ(i)) / Math.hypot(e[8], e[9], e[10])), 1)); const wood = shown(new THREE.Mesh(part.wood, bark[src.kind]), group); wood.matrix.copy(M);
    if (part.raw) shown(new THREE.Mesh(part.raw, raw), group).matrix.copy(M);
    // The crown keeps the place it grew in as its instance, which is what its color goes by; the group carries it from there
    if (part.leaf) {
      const m = shown(new THREE.InstancedMesh(part.leaf, leaf[src.kind], 1), group); m.setMatrixAt(0, M); m.customDepthMaterial = shade[src.kind]; m.renderOrder = 1.5; m.matrix.identity();
      // Which leaf is in front is settled first, as for the trees that stand (trees.js), or the ground and the sky behind would be painted over them
      const first = shown(new THREE.InstancedMesh(part.leaf, leaf[src.kind].userData.first, 1), group); first.instanceMatrix = m.instanceMatrix; first.castShadow = first.receiveShadow = false; first.renderOrder = 1.4;
    }
    object.add(group); return group;
  }
  const discard = (group) => { object.remove(group); group.traverse((m) => m.geometry?.dispose()); };
  const still = (group, yes) => group.traverse((m) => { if (m.isMesh) { if (yes) m.layers.enable(1); else m.layers.disable(1); } });

  /** A length of trunk that is free to move. M: where the trunk stood; D: how it has moved since. */
  function addLog(src, lo, hi, ends, M, D, s, v = V(), w = V()) {
    const at = (h) => src.line(h).applyMatrix4(M).applyMatrix4(D), mid = at((lo + hi) / 2), long = (hi - lo) * s, points = [], n = Math.max(4, Math.round(long / 0.6)); let sum = 0;
    for (let i = 0; i <= n; i++) { const h = lerp(lo + 0.05, hi - 0.03, i / n), r = src.thick(h) * s; points.push({ at: at(h).sub(mid), h, r: Math.max(0.03, r * 0.95), soft: false }); sum += r; }
    // Boughs give way under the weight, but hold it up
    const boughs = src.limbs.filter((l) => l.h > lo + 0.03 && l.h < hi - 0.03 && l.reach * s > 0.7); boughs.forEach((l, i) => { if (i % 2 === 0) points.push({ at: src.line(l.h).lerp(l.points.at(-1)[0], 0.62).applyMatrix4(M).applyMatrix4(D).sub(mid), h: l.h, r: 0.05, soft: true }); });
    const log = { src, lo, hi, ends, M, D0: D.clone(), c0: mid.clone(), s, p: mid.clone(), q: new THREE.Quaternion(), v, w, long, points, crown: boughs.length > 3, thick: sum / (n + 1), across: (long * long) / 11, along: boughs.length > 3 ? 0.5 : 0.62 * (sum / (n + 1)) ** 2, group: build(src, lo, hi, ends, M), solids: [], moving: true, rest: 0, age: 0, lain: 0, hurt: new Set(), hinge: null, landed: false };
    place(log); logs.push(log); still(log.group, false);
    if (logs.length > MOST) { const old = logs.filter((l) => !l.moving && l !== log).sort((x, y) => x.long - y.long)[0]; if (old) drop(old); }
    return log;
  }
  /** How it has moved since the trunk stood. */
  const moved = (l, out) => out.makeRotationFromQuaternion(l.q).multiply(m5.makeTranslation(-l.c0.x, -l.c0.y, -l.c0.z)).premultiply(m5.makeTranslation(l.p.x, l.p.y, l.p.z)).multiply(l.D0);
  const place = (l) => { moved(l, l.group.matrix); l.group.matrixWorldNeedsUpdate = true; };
  const loosen = (l) => { for (const s of l.solids) { world.remove(s); fx?.gone(s); } l.solids.length = 0; };
  const drop = (l) => { loosen(l); discard(l.group); logs.splice(logs.indexOf(l), 1); };
  const wake = (l) => { if (!l.moving) { loosen(l); l.moving = true; l.landed = true; l.hurt.clear(); still(l.group, false); } l.rest = l.age = l.lain = 0; };
  function settle(l) {
    l.moving = false; l.v.set(0, 0, 0); l.w.set(0, 0, 0); place(l); still(l.group, true);
    const trunk = l.points.filter((k) => !k.soft), spots = []; let from = null;
    for (const k of trunk) {
      const to = { p: k.at.clone().applyQuaternion(l.q).add(l.p), r: k.r / 0.95 }, was = from; from = to; if (!was || (was.r + to.r) / 2 < 0.07) continue;
      const dx = to.p.x - was.p.x, dz = to.p.z - was.p.z, flat = Math.hypot(dx, dz), r = (was.r + to.r) / 2, x = (was.p.x + to.p.x) / 2, z = (was.p.z + to.p.z) / 2, low = Math.min(was.p.y, to.p.y) - r * 0.95, top = (was.p.y + to.p.y) / 2 + r * 0.92;
      l.solids.push(world.add(block(x, z, Math.atan2(-dz, dx), flat / 2 + 0.02, r * 0.85, low, top, { wood: true, log: l }))); if (low < world.ground(x, z) + 0.25) spots.push([x, z, r + 0.12]);
    }
    if (l.crown) for (const k of l.points) if (k.soft) { a.copy(k.at).applyQuaternion(l.q).add(l.p); if (a.y < world.ground(a.x, a.z) + 0.3) spots.push([a.x, a.z, 0.45]); }
    press(spots); changed();
  }

  // ── Falling and rolling ─────────────────────────────────────────────────
  /** What a push J at r from the middle does to it. A long thin thing: hard to swing, easy to roll. */
  const axis = V(), turn = (l, r, J) => { a.crossVectors(r, J); const k = a.dot(axis); l.w.addScaledVector(axis, k / l.along).addScaledVector(b.copy(a).addScaledVector(axis, -k), 1 / l.across); };
  const give = (l, r, n) => { a.crossVectors(r, n); const k = a.dot(axis); return 1 + (k * k) / l.along + (a.lengthSq() - k * k) / l.across; };
  const spin = (l, dt) => { const s = l.w.length(); if (s > 1e-5) l.q.premultiply(q.setFromAxisAngle(a.copy(l.w).multiplyScalar(1 / s), s * dt)).normalize(); };
  function step(l, dt) {
    l.age += dt;
    if (l.hinge) {
      // Still held by the stump: it goes over about the break, slowly and then fast, until the last of the wood lets go
      const h = l.hinge; if ((h.wait -= dt) > 0) return; h.turn += (1.35 * GRAVITY / l.long * Math.sin(h.angle + 0.02) - 0.1 * h.turn * h.turn) * dt; h.angle += h.turn * dt;
      l.w.copy(h.axis).multiplyScalar(h.turn); spin(l, dt); l.p.copy(h.arm).applyQuaternion(l.q).add(h.at); l.v.crossVectors(l.w, a.copy(l.p).sub(h.at).clone());
      let touching = false; for (const k of l.points) if (k.h > l.lo + 1.2) { c.copy(k.at).applyQuaternion(l.q).add(l.p); if (c.y - k.r < world.ground(c.x, c.z) || world.inside(c.x, c.y, c.z)?.s) { touching = true; break; } }
      if (h.angle > h.lets || touching) { l.hinge = null; l.v.addScaledVector(h.way, 0.7); fx?.splinters(h.at, a.set(0, 1.5, 0).clone(), 6); } return;
    }
    l.v.y -= GRAVITY * dt; axis.copy(l.points[l.points.length > 1 ? 1 : 0].at).sub(l.points[0].at).applyQuaternion(l.q).normalize(); let hits = 0;
    for (const k of l.points) {
      const r = c.copy(k.at).applyQuaternion(l.q), x = l.p.x + r.x, y = l.p.y + r.y, z = l.p.z + r.z, at = world.inside(x, y - k.r, z); if (!at) continue;
      const n = d.set(at.x, at.y, at.z), deep = at.d, sv = a.crossVectors(l.w, r).add(l.v).clone(), vn = sv.dot(n); hits++;
      if (vn < -2.2 && !k.struck) { k.struck = true; fx?.land(V(x, y - k.r, z), k.soft, Math.min(1, -vn / 8), l.src.kind); if (!l.landed && !k.soft) { l.landed = true; fx?.thud(V(x, y, z), clamp(l.long / 9) * clamp(-vn / 6)); } }
      const slide = sv.clone().addScaledVector(n, -vn), J = V();
      if (k.soft) { const push = Math.max(0, 3.4 * Math.min(deep, 1) - 1.7 * vn) * dt; const s = slide.length() || 1; J.copy(n).multiplyScalar(push).addScaledVector(slide, -Math.min(0.12, (1.1 * push) / s)); J.multiplyScalar(1 / Math.max(1, give(l, r, n) * 0.35)); }
      else {
        const push = Math.max(0, -vn) / give(l, r, n), s = slide.length(); J.copy(n).multiplyScalar(push); if (s > 1e-4) { slide.multiplyScalar(1 / s); J.addScaledVector(slide, -Math.min(0.75 * push + 0.004, s / give(l, r, slide))); }
        // Out of whatever it is in, turning as well as lifting
        const out = (Math.min(deep, 0.1) * 0.22) / give(l, r, n); l.p.addScaledVector(n, out); a.crossVectors(r, b.copy(n).multiplyScalar(out).clone()); const roll = a.dot(axis), t = a.clone().addScaledVector(axis, -roll).multiplyScalar(1 / l.across).addScaledVector(axis, roll / l.along), g = t.length(); if (g > 1e-7) l.q.premultiply(q.setFromAxisAngle(t.multiplyScalar(1 / g), Math.min(g, 0.02))).normalize();
      }
      l.v.add(J); turn(l, r, J);
    }
    // Once it has all but stopped, the boughs under it lock
    if (hits) l.lain += dt; const locked = l.lain > 0.8 && l.v.length() < 0.35 && l.w.length() < 0.35 ? Math.min(9, (l.lain - 0.8) * 9) : 0, slow = hits ? Math.exp(-dt * (1.4 + locked + Math.max(0, l.lain - 3) * 0.8)) : 1; l.v.multiplyScalar(slow); l.w.multiplyScalar(hits ? slow * Math.exp(-dt * 1.4) : Math.exp(-dt * 0.12)); l.w.clampLength(0, 9);
    l.p.addScaledVector(l.v, dt); spin(l, dt); const calm = l.lain > 3.5 ? 2.2 : 1; l.rest = l.lain > 0.6 && l.v.length() < 0.11 * calm && l.w.length() < 0.12 * calm ? l.rest + dt : 0;
  }
  /** Anyone it comes down on. */
  function strike(l) {
    for (const m of people()) {
      if (!m.alive || l.hurt.has(m)) continue; const p = m.inst.core(); if (p.distanceTo(l.p) > l.long / 2 + 1) continue;
      for (const k of l.points) if (!k.soft) { const r = c.copy(k.at).applyQuaternion(l.q); if (Math.hypot(l.p.x + r.x - p.x, l.p.z + r.z - p.z) > 0.42 + k.r || Math.abs(l.p.y + r.y - p.y) > 0.9) continue; const v = a.crossVectors(l.w, r).add(l.v), s = v.length(); if (s > 2.4) { l.hurt.add(m); m.hurt(clamp(s * 9 * clamp(k.r / 0.12, 0.4, 1), 0, 70), v.clone().normalize(), null, 0.2, { by: 'tree' }); } break; }
    }
  }

  // ── What a blast does ───────────────────────────────────────────────────
  /** Which way it can fall clear of the other trees, as near to `way` as may be. */
  function clearWay(x, z, way, long) {
    let best = way, least = Infinity; for (let i = 0; i < 13; i++) {
      const off = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.17, u = Math.cos(way + off), v = Math.sin(way + off); let bad = Math.abs(off) * 0.9; // rather a little aside than through a neighbor
      for (const t of standing) if (!t.down) { const dx = t.stand.elements[12] - x, dz = t.stand.elements[14] - z, f = dx * u + dz * v; if (f > 0.5 && f < long) bad += 2.5 * (1 - smooth(0.3, 0.9, Math.abs(dx * v - dz * u))); }
      if (bad < least) { least = bad; best = way + off; }
    } return best;
  }
  function fell(t, p, force) {
    const { src, stand, s, solid } = t, e = stand.elements, base = e[13], hc = clamp((p.y - base) / s < 0.3 ? R(0.45, 1) : (p.y - base) / s, 0.4, 2.1);
    version++; t.down = true; for (const m of t.group) { m.setMatrixAt(t.i, O); m.instanceMatrix.needsUpdate = true; } world.remove(solid); fx?.gone(solid);
    const at = src.line(hc).applyMatrix4(stand), top = base + hc * s, mesh = build(src, src.rings[0], hc, [null, 'new'], stand), rest = post(solid.x, solid.z, solid.r, solid.low, top, { wood: true, bend: solid.bend }); still(mesh, true); stumps.push({ mesh, solid: world.add(rest), t, at });
    let dx = at.x - p.x, dz = at.z - p.z; const far = Math.hypot(dx, dz); if (far < 0.05) { dx = rnd(); dz = rnd(); } const way = clearWay(at.x, at.z, Math.atan2(dz, dx) + rnd(0.3), (src.rings.at(-1) - hc) * s), go = V(Math.cos(way), 0, Math.sin(way));
    const l = addLog(src, hc, src.rings.at(-1), ['new', null], stand, new THREE.Matrix4(), s);
    l.hinge = { at: at.clone(), arm: l.p.clone().sub(at), axis: V(go.z, 0, -go.x), way: go, angle: 0.015, turn: 0.16 + 0.12 * Math.min(force, 2), wait: 0.05, lets: R(0.75, 1.1) };
    fx?.splinters(at, go.clone().multiplyScalar(2.6).setY(1.8), 26); fx?.dust(at, 0.9, 'wood'); fx?.snap(at, 1); return { at, size: src.thick(hc) * s, gone: false };
  }
  /** Where along a log a point is nearest: { h, d }, d from the bark. */
  function nearest(l, p) { let best = { h: l.lo, d: Infinity, at: V() }, was = null; for (const k of l.points) { if (k.soft) continue; const at = k.at.clone().applyQuaternion(l.q).add(l.p); if (was) { b.copy(at).sub(was.at); const u = clamp(a.copy(p).sub(was.at).dot(b) / b.lengthSq()), x = was.at.clone().addScaledVector(b, u), d = x.distanceTo(p) - lerp(was.r, k.r, u); if (d < best.d) best = { h: lerp(was.h, k.h, u), d, at: x, r: lerp(was.r, k.r, u) }; } was = { at, h: k.h, r: k.r }; } return best; }
  /** A shove from p, felt most at the nearest part of it. */
  function shove(l, p, near, k) {
    wake(l); if (l.hinge) return; const away = near.at.clone().sub(p).setY(0).normalize().setY(0.45).normalize(), J = away.multiplyScalar((2.4 * k) / Math.max(0.5, l.long / 2.6)); axis.copy(l.points[1].at).sub(l.points[0].at).applyQuaternion(l.q).normalize();
    l.v.add(J); turn(l, near.at.clone().sub(l.p), J.clone().multiplyScalar(0.7)); l.w.clampLength(0, 5);
  }
  function split(l, p, near, k) {
    const gap = (0.1 + 0.1 * k) / l.s, D = moved(l, new THREE.Matrix4()), v = l.v.clone(), w = l.w.clone(), at = near.at.clone(), rest = [[l.lo, near.h - gap, [l.ends[0], 'new']], [near.h + gap, l.hi, ['new', l.ends[1]]]]; drop(l);
    for (const [lo, hi, ends] of rest) if ((hi - lo) * l.s > 0.7) { const o = addLog(l.src, lo, hi, ends, l.M, D, l.s, v.clone(), w.clone()); o.landed = true; shove(o, p, nearest(o, p), k * 0.8); }
    fx?.splinters(at, V(0, 3, 0), 30); fx?.dust(at, 1, 'wood'); fx?.snap(at, 0.8); return { at, size: near.r, gone: true };
  }
  return {
    logs, stumps, standing, /** How many trees are down. */ get felled() { return standing.filter((t) => t.down).length; },
    set fx(f) { fx = f; },
    /** A log that was there from the start. group: what it is drawn with till something breaks it. */
    adopt({ src, group, solids }) { lying = { src, group, solids, whole: true }; },
    /** An explosion at p. Returns what broke: [{ at, size, gone }]. */
    blast(p, power) {
      const k = Math.cbrt(power), done = [];
      if (lying?.whole && world.around(p.x, p.z, 1.2 * k).some((s) => lying.solids.includes(s))) {
        lying.whole = false; lying.group.visible = false; for (const s of lying.solids) { world.remove(s); fx?.gone(s); } const l = addLog(lying.src, 0, lying.src.long, ['old', 'old'], new THREE.Matrix4(), new THREE.Matrix4(), 1); l.landed = true;
      }
      for (const l of [...logs]) { if (l.p.distanceTo(p) > l.long / 2 + 3.2 * k) continue; const near = nearest(l, p); if (near.d < 0.8 * k && !l.hinge) done.push(split(l, p, near, k)); else if (near.d < 2.4 * k) shove(l, p, near, k * (1 - Math.max(0, near.d) / (2.6 * k))); }
      for (let i = stumps.length - 1; i >= 0; i--) { const s = stumps[i]; if (Math.hypot(s.at.x - p.x, s.at.z - p.z) > 0.75 * k + s.solid.r || p.y > s.at.y + 0.8 * k) continue; stumps.splice(i, 1); world.remove(s.solid); fx?.gone(s.solid); discard(s.mesh); fx?.splinters(s.at, V(0, 3.4, 0), 26); done.push({ at: s.at, size: 0.3, gone: true }); }
      for (const t of standing) {
        if (t.down) continue; const e = t.stand.elements, dx = e[12] - p.x, dz = e[14] - p.z; if (Math.hypot(dx, dz) > 4.5 * k) continue;
        const [x, z, r] = t.solid.bend(Math.max(p.y, e[13]), p.x - t.solid.x, p.z - t.solid.z), d = Math.hypot(x - p.x, z - p.z) - r;
        // Close to the bark once is enough. Further out it adds up, two or three at a stride away
        t.worn = (t.worn ?? 0) + (d < 1.05 * k ? 1 : 0.62 * power * (1 - smooth(0.9 * k, 3 * k, d)));
        if (t.worn >= 1 && p.y < t.solid.top) done.push(fell(t, p, k * Math.max(0.3, 1 - d / (1.6 * k)))); else if (!shaken.some((o) => o.t === t)) shaken.push({ t, age: 0, k: 0.035 * k * (1 - smooth(1 * k, 4.5 * k, d)), way: Math.atan2(z - p.z, x - p.x) });
      }
      if (done.length) changed(); return done;
    },
    /** A round into a trunk at a point. It takes a lot of them: about thirty from the pistol for a grown pine, a third of that for a birch. */
    chop(solid, point, dir, damage) {
      const t = standing.find((o) => o.solid === solid && !o.down); if (!t) return; t.worn = (t.worn ?? 0) + damage / (650 * (solid.r / 0.2) ** 1.5);
      if (t.worn >= 1) { fell(t, point.clone().addScaledVector(dir, -1), 0.5); changed(); }
    },
    /** Something heavy has driven into a trunk at a point: a thin one goes down, a thick one shakes. */
    ram(solid, point, dir, speed) {
      const t = standing.find((o) => o.solid === solid && !o.down); if (!t) return; t.worn = (t.worn ?? 0) + (speed / 6) ** 2 * (0.19 / solid.r) ** 2;
      if (t.worn >= 1) { fell(t, point.clone().addScaledVector(dir, -1), 0.8); changed(); } else if (!shaken.some((o) => o.t === t)) shaken.push({ t, age: 0, k: 0.007 * speed, way: Math.atan2(dir.z, dir.x) });
    },
    /** Goes up when a tree has come down, or they are all put back. */
    get version() { return version; },
    /** Lets go of any log within r of a place, in case what held it up has gone. */
    unsettle(p, r) { for (const l of logs) if (!l.moving && nearest(l, p).d < r) wake(l); },
    update(dt) {
      for (let i = shaken.length - 1; i >= 0; i--) {
        const o = shaken[i], { t } = o; o.age += dt; if (t.down) { shaken.splice(i, 1); continue; } const lean = o.k * Math.sin(o.age * 5.2) * Math.exp(-o.age * 1.7), e = t.stand.elements; if (o.age > 3) shaken.splice(i, 1);
        m4.makeRotationAxis(a.set(Math.sin(o.way), 0, -Math.cos(o.way)), o.age > 3 ? 0 : lean).multiply(m5.copy(t.stand).setPosition(0, 0, 0)).setPosition(e[12], e[13], e[14]); for (const m of t.group) { m.setMatrixAt(t.i, m4); m.instanceMatrix.needsUpdate = true; }
      }
      if (!logs.some((l) => l.moving)) return void (left = 0); left = Math.min(left + dt, 0.05);
      const going = logs.filter((l) => l.moving); for (; left >= STEP; left -= STEP) for (const l of going) step(l, STEP);
      for (const l of going) { place(l); strike(l); if (l.rest > 0.35 || l.age > 14) settle(l); }
    },
    /** Every tree back on its feet. */
    reset() {
      for (const l of [...logs]) drop(l); for (const s of stumps) { world.remove(s.solid); discard(s.mesh); } stumps.length = 0; shaken.length = 0;
      for (const t of standing) { t.worn = 0; if (t.down) { version++; t.down = false; world.add(t.solid); } } for (const t of standing) for (const m of t.group) { m.getMatrixAt(t.i, m4); if (!m4.equals(t.stand)) { m.setMatrixAt(t.i, t.stand); m.instanceMatrix.needsUpdate = true; } }
      if (lying && !lying.whole) { lying.whole = lying.group.visible = true; for (const s of lying.solids) world.add(s); }
    },
  };
}
