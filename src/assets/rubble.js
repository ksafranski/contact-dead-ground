// Boulders under explosions. A big one has pieces blown out of it, blast by blast, until it goes; a smaller one goes at once.
// What comes off are stones like any other: they tumble, pile up, can be stood on and hidden behind, and can be thrown about again.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, noise3, rng, smooth } from '../kit/noise.js';
import { rockSolid } from '../kit/world.js';

/** How many boulders can have pieces out of them at once; how many pieces can lie about; the smallest that counts as a boulder, m across the middle. */
export const CARVED = 12, PIECES = 120, LEAST = 0.34;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = (a, b) => a + (b - a) * Math.random(), rnd = (a = 1) => R(-a, a), UP = V(0, 1, 0);

/** Every stone says how freshly broken its face is, and how sooty. */
export function plain(g) { g.setAttribute('aFresh', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; }
/** Which ways the faces of something split point: all round, but not evenly. */
const facing = (n, turn, r) => Array.from({ length: n }, (_, i) => { const y = 1 - (2 * i + 1) / n, a = i * 2.4 + turn, s = Math.sqrt(1 - y * y), j = () => (r() - 0.5) * 0.75; return V(Math.cos(a) * s + j(), y + j(), Math.sin(a) * s + j()).normalize(); });
/** A piece of split stone: flat faces meeting at edges, longer one way than another, with some of the old weathered face left on one side. About 1 across the middle. */
export function pieceGeometry(seed, fine = 7) {
  const r = rng(seed * 311 + 5), planes = facing(11, r() * 6, r).map((n) => [n, 0.48 + r() * 0.34]), old = Math.floor(r() * 11), wide = [1.15 + r() * 0.4, 0.8 + r() * 0.25, 0.85 + r() * 0.35], at = V();
  let g = new THREE.IcosahedronGeometry(1, fine); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = plain(mergeVertices(g, 1e-4)); const p = g.attributes.position, f = g.attributes.aFresh;
  for (let i = 0; i < p.count; i++) {
    at.fromBufferAttribute(p, i); let d = 0.92, face = -1; planes.forEach(([n, k], j) => { const q = n.dot(at); if (q > 0.05 && k / q < d) { d = k / q; face = j; } });
    d += (noise3(at.x * 3 + seed, at.y * 3, at.z * 3) - 0.5) * 0.07 + (noise3(at.x * 9, at.y * 9 + seed, at.z * 9) - 0.5) * 0.035; p.setXYZ(i, at.x * d * wide[0], at.y * d * wide[1], at.z * d * wide[2]); f.setX(i, face === old ? 0 : 1);
  }
  g.computeVertexNormals(); return g;
}

/** Its outermost points, which are what it knocks against things with. */
function corners(g) {
  const p = g.attributes.position, at = V(), far = new Set(); for (const n of facing(20, 1, () => 0.5)) { let best = -1, most = -Infinity; for (let i = 0; i < p.count; i++) { const d = at.fromBufferAttribute(p, i).dot(n); if (d > most) { most = d; best = i; } } far.add(best); }
  return [...far].map((i) => at.fromBufferAttribute(p, i).toArray());
}

/**
 * Takes a piece out of a stone, where the line from its middle through `toward` comes out. All in the stone's own measure. r: how wide.
 * The hole has flat, sharp-edged faces, as split stone does. above(v): how high a point of it is off the ground, m: what it stands on stays.
 */
function bite(g, toward, r, above) {
  const p = g.attributes.position, f = g.attributes.aFresh, u = toward.clone().normalize(), at = V(), seed = Math.random() * 90; let face = 0.5;
  // Where there is a deep hole already, the next piece comes off beside it
  for (let tries = 0; tries < 7; tries++) { let most = -1; for (let i = 0; i < p.count; i++) { at.fromBufferAttribute(p, i); const d = at.length(), k = at.dot(u) / d; if (k > most) { most = k; face = d; } } if (face > 0.66) break; u.copy(toward).normalize().add(V(rnd(), rnd(0.8), rnd()).multiplyScalar(0.35 + tries * 0.12)).normalize(); }
  const c = u.clone().multiplyScalar(face + r * 0.12), planes = facing(12, seed, Math.random).map((n) => [n, r * R(0.68, 1.12) + n.dot(c)]);
  const cc = c.lengthSq(), reach = r * 2.1;
  for (let i = 0; i < p.count; i++) {
    at.fromBufferAttribute(p, i); const near = at.distanceToSquared(c) < reach * reach, d = at.length(); at.multiplyScalar(1 / d); const along = at.dot(c); if (!near && (along < 0 || cc - along * along > r * r * 3)) continue; let into = 0, out = Infinity;
    for (const [n, k] of planes) { const q = n.dot(at); if (q > 1e-4) out = Math.min(out, k / q); else if (q < -1e-4) into = Math.max(into, k / q); else if (k < 0) out = -1; }
    if (into < out && into < d - 0.004) {
      const a = Math.max(into, 0.3), x = at.x * a, y = at.y * a, z = at.z * a, rough = (noise3(x * 6 + seed, y * 6, z * 6) - 0.5) * 0.1 + (noise3(x * 17, y * 17 + seed, z * 17) - 0.5) * 0.04, deep = Math.max(into, 0.36 + 0.2 * noise3(at.x * 2.6, at.y * 2.6, at.z * 2.6 + seed)) + rough, to = Math.min(d, d + (deep - d) * smooth(0.02, 0.34, above(at.x * d, at.y * d, at.z * d)));
      p.setXYZ(i, at.x * to, at.y * to, at.z * to); f.setX(i, 1); at.multiplyScalar(to); } else at.multiplyScalar(d);
    // Scorched round about, unevenly
    if (at.distanceToSquared(c) < reach * reach) f.setY(i, Math.max(f.getY(i), (1 - smooth(r * 0.35, r * 2.1, at.distanceTo(c))) * smooth(0.3, 0.62, noise3(at.x * 3.1, at.y * 3.1 + seed, at.z * 3.1) * 0.7 + noise3(at.x * 9, at.y * 9, at.z * 9 + seed) * 0.3)));
  }
  g.computeVertexNormals();
}

/**
 * mesh: the BatchedMesh they are drawn in, with room for CARVED more shapes and PIECES more stones. each: the boulders { n, m, at, size, v, fine, mid, plain, now, solid }.
 * shapes[v]: every kind in full. pieces: shapes for what breaks off, already in the mesh as `ids`. changed(at, r): called when something there has come loose or come to rest.
 * soon(f): runs f in one of the next few frames, one at a time, so that no single frame has all the work.
 */
export function createRubble({ mesh, each, shapes, pieces, ids, world, debris, changed, soon }) {
  const touching = new Map(); for (const g of pieces) { g.computeBoundingBox(); touching.set(g, corners(g)); }
  const most = shapes[0], spare = Array.from({ length: CARVED }, () => mesh.addGeometry(most, most.attributes.position.count, most.index.count)), m4 = new THREE.Matrix4(), O = V(); let fx = null, next = 0;
  const bits = Array.from({ length: PIECES }, (_, i) => { const n = mesh.addInstance(ids[i % ids.length]); mesh.setVisibleAt(n, false); return { n, shape: pieces[i % ids.length], p: V(), q: new THREE.Quaternion(), size: V(1, 1, 1), half: V(), r: 0, solid: null, moving: false, used: false }; });
  const swap = (s, id) => { if (s.now !== id) mesh.setGeometryIdAt(s.n, (s.now = id)); };
  const lift = (s, gone) => { s.gone = gone; mesh.setVisibleAt(s.n, !gone); if (s.solid) { if (gone) { world.remove(s.solid); fx?.gone(s.solid); } else world.add(s.solid); } };
  const draw = (b) => mesh.setMatrixAt(b.n, m4.compose(b.p, b.q, b.size));
  const loosen = (b) => { if (b.solid) { world.remove(b.solid); fx?.gone(b.solid); } b.solid = null; };
  const hide = (b) => { loosen(b); b.used = b.moving = false; mesh.setVisibleAt(b.n, false); };
  function throwOut(b, v, spin, wait = 0) {
    const lay = b.solid && b.p.clone(); loosen(b); if (lay) changed(lay, b.r * 1.4); b.moving = true;
    const flown = debris.add({
      p: b.p, q: b.q, half: b.half.set(b.size.x * b.shape.boundingBox.max.x, b.size.y * b.shape.boundingBox.max.y, b.size.z * b.shape.boundingBox.max.z).multiplyScalar(0.72).clone(), solid: b.r > 0.1, points: touching.get(b.shape), size: b.size, v, w: V(rnd(), rnd(), rnd()).multiplyScalar(spin), wait,
      move: (p, q) => { b.p.copy(p); b.q.copy(q); draw(b); }, land: (speed, p, soft) => { if (speed > 1.8 && b.r > 0.1) fx?.knock(p, clamp((speed / 7) * (0.35 + b.r * 1.6)), soft, clamp(b.r * 1.6)); if (speed > 3.2 && b.r > 0.16) fx?.dust(p, clamp((speed / 9) * (0.5 + b.r), 0.2, 0.9)); },
      rest: () => { b.moving = false; draw(b); if (b.r > 0.1) b.solid = world.add(Object.assign(rockSolid(b.shape, m4, 14), { bit: b, form: { p: b.p, q: b.q, half: b.half }, wake: () => (debris.full ? null : throwOut(b, V(), 0)) })); changed(b.p, b.r * 1.4); return b.solid; },
    });
    if (!flown) { b.moving = false; hide(b); } return flown || null;
  }
  /** A new piece at p, about r across the middle. The oldest one lying about is used again when they run out. */
  function piece(p, r, v, spin, wait) {
    let b = null; for (let i = 0; i < PIECES && !b; i++) { const c = bits[(next = (next + 1) % PIECES)]; if (!c.moving) b = c; } if (!b) return;
    if (b.used) hide(b); b.used = true; b.r = r; b.p.copy(p); b.q.set(rnd(), rnd(), rnd(), rnd()).normalize(); b.size.set(r * R(0.85, 1.2), r * R(0.8, 1.15), r * R(0.8, 1.15)); draw(b); mesh.setVisibleAt(b.n, true); throwOut(b, v, spin, wait);
  }
  const back = new THREE.Matrix4();
  function carve(s, p, wide) {
    const id = s.slot ?? spare.pop(); if (id === undefined) return false;
    s.slot = id; s.fine0 ??= [s.fine, s.mid, s.plain, s.solid];
    soon(() => { if (s.slot !== id) return; s.shape ??= shapes[s.v].clone(); bite(s.shape, V().copy(p).applyMatrix4(back.copy(s.m).invert()), clamp(wide / s.size, 0.12, 0.5), (x, y, z) => { const w = O.set(x, y, z).applyMatrix4(s.m); return w.y - world.ground(w.x, w.z); }); O.set(0, 0, 0); s.shape.boundingSphere = s.shape.boundingBox = null; mesh.setGeometryAt(id, s.shape); s.fine = s.mid = s.plain = id; swap(s, id); });
    soon(() => { if (s.slot !== id || !s.shape) return; if (s.solid) { world.remove(s.solid); fx?.gone(s.solid); } s.solid = world.add(rockSolid(s.shape, s.m, s.size > 0.7 ? 34 : 22)); changed(s.at, s.size + 0.5); }); return true;
  }
  const count = (k) => Math.floor(k + Math.random());
  function shatter(s, p, force) {
    lift(s, true); fx?.crack(s.at, s.size); if (s.slot !== null && s.slot !== undefined) { spare.push(s.slot); s.slot = null; s.shape?.dispose(); s.shape = null; } const many = Math.round(clamp(5 + s.size * 6, 6, 20)), mean = s.size * Math.cbrt(0.13 / many), tall = s.solid ? s.solid.top - s.at.y : s.size * 0.6;
    for (let i = 0; i < many; i++) {
      const a = i * 2.4 + rnd(0.5), out = Math.sqrt((i + 0.5) / many) * s.size * 0.62, r = Math.min(0.55, mean * (i % 3 ? R(0.35, 0.95) : R(1.05, 1.5))), at = V(s.at.x + Math.cos(a) * out, 0, s.at.z + Math.sin(a) * out), floor = world.ground(at.x, at.z); at.y = Math.max(floor + r * 0.5, s.at.y + tall * R(0.1, 0.8) * (1 - out / s.size));
      const away = at.clone().sub(p); away.y = Math.max(away.y, 0.15); away.normalize(); const k = force / (0.55 + r * 2.4); piece(at, r, away.multiplyScalar(R(1.4, 4) * k).addScaledVector(UP, R(0.6, 2.4) * k), 3.2 / (0.5 + r * 2));
    }
    for (let i = 0; i < count(8 + s.size * 7); i++) { const at = V(s.at.x + rnd(0.6) * s.size, s.at.y + tall * R(0.1, 0.9), s.at.z + rnd(0.6) * s.size); fx?.chips(at, at.clone().sub(p).setY(0.6).normalize().multiplyScalar(3.4), 2); }
    for (let i = 0; i < 3 + s.size * 3; i++) fx?.dust(V(s.at.x + rnd(0.7) * s.size, s.at.y + tall * R(0, 0.8), s.at.z + rnd(0.7) * s.size), 0.7 + s.size * 0.55);
  }
  return {
    set fx(f) { fx = f; }, /** How many boulders have gone to pieces. */ get broken() { return each.filter((s) => s.gone && s.size >= LEAST).length; },
    /** A plainer shape for those that look small from here. */
    refine(eye) { for (const s of each) { const d = s.at.distanceTo(eye); swap(s, d > 16 + s.size * 26 ? s.plain : d > 4 + s.size * 4 ? s.mid : s.fine); } },
    /** Throws the smaller stones out of a place, and says where each was. */
    scatter: (x, z, r) => each.filter((s) => !s.gone && s.size < LEAST && Math.hypot(s.at.x - x, s.at.z - z) < r).map((s) => { lift(s, true); return { at: s.at, size: s.size }; }),
    /** An explosion at p. Returns what has gone or changed: [{ at, size, gone }]. */
    blast(p, power, hit) {
      const k = Math.cbrt(power), done = [];
      for (const b of bits) {
        if (!b.used || b.moving) continue; const d = b.p.distanceTo(p) - b.r * 0.6; if (d > 2 * k) continue;
        if (b.r < 0.17 * k && d < 0.5 * k) { fx?.chips(b.p, V(0, 2.5, 0), 4); hide(b); continue; }
        const push = (1 - Math.max(0, d) / (2 * k)) * k, away = b.p.clone().sub(p); away.y = Math.max(away.y, 0.1) + 0.35; throwOut(b, away.normalize().multiplyScalar((push * R(3, 5.5)) / (0.6 + b.r * 2)), (push * 7) / (0.5 + b.r * 2));
      }
      for (const s of each) {
        if (s.gone || s.size < LEAST || Math.hypot(s.at.x - p.x, s.at.z - p.z) > s.size * 1.5 + 2 * k) continue;
        const o = s.solid, d = !o || hit?.solid === o ? 0 : Math.hypot(Math.max(0, world.gap(o, p.x, p.z, clamp(p.y, o.low + 0.05, o.top - 0.12))), Math.max(0, p.y - o.top)), force = power * (1 - smooth(0.25, 1.6, d / k)); if (force < 0.05) continue;
        // How much it can take: those up to knee height go at once, one as tall as a man after three or four grenades
        s.worn = (s.worn ?? 0) + force; const tough = s.size < 0.75 ? 0.45 : 0.9 + (s.size - 0.75) * 1.4;
        const from = o ? V(p.x, clamp(p.y, o.low, o.top), p.z) : p.clone();
        if (s.worn < tough && d < 0.55 * k) {
          const wide = Math.min(R(0.62, 0.86) * k, s.size * 0.5); if (carve(s, from, wide)) {
            const out = from.clone().sub(s.at).normalize(), at = from.clone().addScaledVector(out, 0.1); for (let i = 0; i < count(7); i++) { const r = wide * (i > 1 ? R(0.1, 0.3) : R(0.3, 0.46)), v = out.clone().add(V(rnd(0.6), R(0.1, 0.7), rnd(0.6))).multiplyScalar(R(1.5, 3.6) / (0.6 + r * 2)); piece(at.clone().add(V(rnd(0.3), rnd(0.2), rnd(0.3)).multiplyScalar(wide)), r, v, 6, 0.05); } // once the hole is there
            fx?.chips(at, out.clone().multiplyScalar(3), 12); fx?.dust(at, 1.2); fx?.crack(at, 0.6); done.push({ at: s.at, size: s.size, stone: true, gone: false });
          } else s.worn = tough;
        }
        if (s.worn >= tough) { shatter(s, from, clamp(force, 0.5, 1.6)); done.push({ at: s.at, size: s.size, stone: true, gone: true }); }
      }
      if (done.length) changed(); return done;
    },
    /** Lets go of any pieces within r of a place that have lost what they lay on. */
    unsettle(p, r) { for (const b of bits) if (b.used && !b.moving && b.p.distanceTo(p) < r + b.r) { const low = b.solid?.low ?? b.p.y - b.r * 0.5; if (b.solid) world.remove(b.solid); const under = Math.max(world.floorAt(b.p.x, b.p.z, b.p.y), world.floorAt(b.p.x + b.r * 0.4, b.p.z, b.p.y), world.floorAt(b.p.x - b.r * 0.4, b.p.z, b.p.y)); if (b.solid) world.add(b.solid); if (under < low - 0.1) throwOut(b, O, 0.4); } },
    /** Puts every boulder back. */
    settle() {
      for (const b of bits) if (b.used) hide(b);
      for (const s of each) {
        if (s.fine0) { if (!s.gone && s.solid) world.remove(s.solid); [s.fine, s.mid, s.plain, s.solid] = s.fine0; if (s.slot !== null) spare.push(s.slot); s.shape?.dispose(); s.shape = s.slot = s.fine0 = null; swap(s, s.fine); if (!s.gone && s.solid) world.add(s.solid); }
        s.worn = 0; if (s.gone) lift(s, false);
      }
    },
  };
}
