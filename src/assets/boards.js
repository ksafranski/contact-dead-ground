// Things built of wood: a mill wheel, sheds, racks. Every plank and pole is a piece of its own, which can be shot loose, thrown by a blast, or left with nothing holding it.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, noise3, rng } from '../kit/noise.js';
import { patch } from '../kit/materials.js';
import { GLSL_SURF, SURF } from '../kit/textures.js';
import { boxAt } from '../kit/contact.js';
import { block, plank, rockSolid } from '../kit/world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Where a long piece touches what it falls on: all along its edges, not only at the corners. */
const EDGES = [-0.96, -0.55, -0.18, 0.18, 0.55, 0.96].flatMap((x) => [-0.96, 0.96].flatMap((y) => [-0.96, 0.96].map((z) => [x, y, z])));
const SIDES = [[-1, 0], [1, 0], [0, -1], [0, 1]];
/** A plank or a pole, lying along x, at its true size. rough: how badly its ends have broken. */
function shape(half, seed, { round = false, rough = 0 } = {}) {
  const long = Math.max(2, Math.ceil(half.x / 0.22)), b = 0.011; let g;
  if (round) { g = new THREE.CylinderGeometry(half.y, half.y, half.x * 2, 11, long).rotateZ(Math.PI / 2); g.scale(1, 1, half.z / half.y); }
  else {
    const X = [-half.x, -half.x + b, ...Array.from({ length: long - 1 }, (_, i) => lerp(-half.x, half.x, (i + 1) / long)), half.x - b, half.x], Y = [-half.y, -half.y + b * 0.8, half.y - b * 0.8, half.y], Z = [-half.z, -half.z + b, 0, half.z - b, half.z]; g = new THREE.BoxGeometry(half.x * 2, half.y * 2, half.z * 2, X.length - 1, Y.length - 1, Z.length - 1); const p = g.attributes.position, pick = (v, H, L) => L[Math.round(((v + H) / (2 * H)) * (L.length - 1))];
    for (let i = 0; i < p.count; i++) { const x = pick(p.getX(i), half.x, X), y = pick(p.getY(i), half.y, Y), z = pick(p.getZ(i), half.z, Z), edge = [half.x - Math.abs(x), half.y - Math.abs(y), half.z - Math.abs(z)].filter((d) => d < 1e-4).length > 1 ? 0.35 : 0; p.setXYZ(i, x - Math.sign(x) * b * edge * (half.x - Math.abs(x) < 1e-4 ? 1 : 0), y - Math.sign(y) * b * edge * (half.y - Math.abs(y) < 1e-4 ? 1 : 0), z - Math.sign(z) * b * edge * (half.z - Math.abs(z) < 1e-4 ? 1 : 0)); }
  }
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4); const p = g.attributes.position, sag = (noise3(seed * 3.1, 0, 0) - 0.5) * 0.02 * half.x;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), u = x / half.x, w = round ? half.y * 0.13 : Math.min(half.y, 0.03) * 0.22, end = Math.abs(u) > 0.985;
    p.setXYZ(i, end ? x - Math.sign(x) * rough * noise3(y * 40 + seed, z * 23, Math.sign(x)) : x, y + (noise3(x * 2.2 + seed * 7, y * 9, z * 9) - 0.5) * w * 2 + sag * (1 - u * u), z + (noise3(x * 1.6 + seed * 11, y * 9 + 5, z * 9) - 0.5) * w * 2);
  }
  g.computeVertexNormals(); return g;
}
const wooden = () => patch(new THREE.MeshStandardMaterial({ roughness: 0.92 }), {
  key: 'boards', uniforms: SURF, bent: true,
  vertexPars: 'varying vec3 vP, vON, vWN, vAt; varying float vRound; varying vec2 vPick;',
  vertex: `mat4 bM = modelMatrix * batchingMatrix; float pick = float(getIndirectIndex(gl_DrawID)); vPick = fract(vec2(pick * .6180, pick * .7549)); vP = position; vON = normal; vWN = mat3(bM) * normal; vAt = (bM * vec4(position, 1.)).xyz;`,
  fragmentPars: `${GLSL_SURF}\nvarying vec3 vP, vON, vWN, vAt; varying vec2 vPick;`,
  surface: /* glsl */ `
    vec3 o = abs(normalize(vON)), N = normalize(vWN); vec2 g = (o.y > .6 ? vP.xz : vP.xy) + vPick * 7.; vec4 broad = noiseAt(vec2(g.x * .11, g.y * 1.15)), fine = noiseAt(vec2(g.x * .42, g.y * 5.2) + .31), big = noiseAt(vAt.xz * .21 + vAt.y * .17);
    float line = broad.g * .55 + fine.r * .45, crack = smoothstep(.36, .27, fine.g * .7 + broad.b * .3);
    vec3 wood = mix(vec3(.105, .082, .062), vec3(.33, .285, .235), smoothstep(.3, .68, line)); wood = mix(wood, vec3(.27, .255, .235) * (.5 + line), smoothstep(.4, .7, big.r) * .6) * mix(.72, 1.18, vPick.y);
    if (o.x > .75) { float ring = length(vP.yz + (vPick - .5) * .04) * 95.; wood = mix(vec3(.2, .15, .1), vec3(.36, .28, .19), .5 + .5 * sin(ring + fine.r * 5.)) * .8; crack *= .4; }
    float moss = smoothstep(.55, .8, N.y * .5 + big.g * .6 + (fine.b - .5) * .3) * .75, wet = smoothstep(.3, -.4, N.y + (broad.b - .5));
    base *= wood * (1. - crack * .72); base = mix(base, vec3(.055, .068, .026) * (.6 + fine.b), moss); base *= mix(1., .74, wet * .5);
    cavity = 1. - crack * .6; rough = mix(.93, .99, moss); bent = normalize(N + vec3(0., (fine.r - .5) * .35, 0.) + (broad.g - .5) * .2 * vec3(N.z, 0., -N.x));`,
});
/** How much room a turned plank takes, standing square to its own length. */
function solidOf(p, q, half, extra) {
  const m = new THREE.Matrix4().makeRotationFromQuaternion(q).elements, flat = Math.hypot(m[0], m[2]) > 0.5, yaw = flat ? Math.atan2(-m[2], m[0]) : Math.atan2(m[8], m[10]), c = Math.cos(yaw), s = Math.sin(yaw), on = (x, y, z) => Math.abs(x * m[0] + y * m[1] + z * m[2]) * half.x + Math.abs(x * m[4] + y * m[5] + z * m[6]) * half.y + Math.abs(x * m[8] + y * m[9] + z * m[10]) * half.z, hy = on(0, 1, 0);
  return block(p.x, p.z, yaw, on(c, 0, -s), on(s, 0, c), p.y - hy, p.y + hy, extra);
}

/**
 * place: the map. Its `wood(put, tools)` puts the pieces where they go: put({ at: [x, y, z] (camp coordinates, y from the level of the site), half: [along, up, across], yaw, pitch, roll or q, round, rough,
 * on: [pieces it lies on], nailed (held only by those, and any one of them will do), open (nobody bumps into it while it is up, though a bullet does) }) returns the piece. tools: { ground(x, z), jit(n), r() }.
 * Whatever it touches of the walls and the ground holds it up as well. It needs something on both sides of its middle: with that gone on one side, it swings down from what still holds it.
 * stones: those of the ruins. groundAt, world, debris, moved as for barrels.
 */
export function buildBoards({ place, base, stones = [], groundAt, world, debris, moved }) {
  const object = new THREE.Group(), list = [], { site } = place; object.name = 'woodwork'; let fx = null, broken = false;
  const r = rng(733), turn = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), site.yaw), tools = { r, jit: (n) => (r() - 0.5) * n, ground: (x, z) => groundAt(...place.fromCamp(x, z)) - base };
  place.wood?.((o) => {
    const [cx, y, cz] = o.at, [x, z] = place.fromCamp(cx, cz), b = { i: list.length, half: V(...o.half), p0: V(x, base + y, z), q0: turn.clone().multiply(o.q ?? new THREE.Quaternion().setFromEuler(new THREE.Euler(o.roll ?? 0, o.yaw ?? 0, o.pitch ?? 0, 'YZX'))), p: V(), q: new THREE.Quaternion(), on: o.on ?? null, open: !!o.open, nailed: !!o.nailed, round: !!o.round, rough: o.rough ?? 0, solid: null, moving: false, fallen: false, gone: false, worn: 0 };
    b.p.copy(b.p0); b.q.copy(b.q0); b.tough = clamp(b.half.x * b.half.y * b.half.z * 8 * 5200, 34, 420); list.push(b); return b;
  }, tools);
  const m4 = new THREE.Matrix4(), ONE = V(1, 1, 1), tint = new THREE.Color(), a = V(), c = V(), back = new THREE.Quaternion(); let mesh = null, shapes = [];
  if (list.length) {
    shapes = list.map((b) => shape(b.half, b.i + 1, b)); const sum = (f) => shapes.reduce((n, g) => n + f(g), 0); mesh = new THREE.BatchedMesh(list.length, sum((g) => g.attributes.position.count), sum((g) => g.index.count), wooden());
    list.forEach((b, i) => { b.id = mesh.addInstance(mesh.addGeometry(shapes[i])); mesh.setColorAt(b.id, tint.setScalar(0.86 + r() * 0.3)); }); mesh.name = 'boards'; mesh.castShadow = mesh.receiveShadow = true; mesh.renderOrder = 1; mesh.frustumCulled = false; mesh.sortObjects = false; mesh.userData.triangles = sum((g) => g.index.count / 3); object.add(mesh);
  }
  const draw = (b) => mesh.setMatrixAt(b.id, m4.compose(b.p, b.q, ONE)), drop = (b) => { if (b.solid) { world.remove(b.solid); fx?.gone(b.solid); b.solid = null; } };
  function settle(b) {
    if (b.solid) world.remove(b.solid); b.solid = null; if (b.open && !b.fallen) return void (b.solid = world.add(plank(b.p, m4.makeRotationFromQuaternion(b.q).elements, b.half, { wood: true, board: b })));
    const up = a.set(0, 1, 0).applyQuaternion(back.copy(b.q).invert()), square = Math.max(Math.abs(up.x), Math.abs(up.y), Math.abs(up.z)) > 0.97; b.solid = world.add(square || !b.fallen ? solidOf(b.p, b.q, b.half, { wood: true, board: b }) : Object.assign(rockSolid(shapes[b.i], m4.compose(b.p, b.q, ONE), 14), { wood: true, board: b }));
    if (!b.fallen) b.solid.tilt = boxAt(b.p, b.q, b.half); // a slanting one stops no more than it looks
    if (b.fallen) { b.solid.form = { p: b.p, q: b.q, half: b.half.clone().multiplyScalar(0.96) }; b.solid.wake = () => (b.moving || debris.full ? null : loosen(b, V(), V())); if (b.half.y < 0.06) b.solid.soft = true; } // a plank on the ground trips nobody
  }
  for (const b of list) { draw(b); settle(b); }

  // ── What holds it all up ────────────────────────────────────────────────
  const along = (b, out) => out.set(b.half.x < b.half.z ? 0 : 1, 0, b.half.x < b.half.z ? 1 : 0).applyQuaternion(b.q0), far = (b) => Math.max(b.half.x, b.half.z), up = (b) => !b.fallen && !b.gone, TOUCH = 0.16, SLIP = 0.12; // TOUCH: how near a stone counts as under it or beside it, m. SLIP: how far short of its middle, of its half length, what holds it may end
  for (const b of list) {
    // Each: where along it, from -1 to 1 (from, to), and by what, any one of which will do: pieces of wood, stones, or the ground at a point. need: it can't do without
    b.by = []; const x = along(b, V()), y = V(), w = V();
    for (const o of b.on ?? []) {
      along(o, y); w.subVectors(o.p0, b.p0); const c = x.dot(y), at = w.dot(x);
      if (Math.abs(c) > 0.9) { const l = far(o) * Math.abs(c); b.by.push({ from: clamp((at - l) / far(b), -1, 1), to: clamp((at + l) / far(b), -1, 1), wood: o, need: true }); continue; } // side by side, as logs in a pile: it lies between them
      const t = clamp((c * at - w.dot(y)) / (1 - c * c), -far(o), far(o)), u = clamp((at + t * c) / far(b), -1, 1); b.by.push({ from: u, to: u, wood: o });
    }
    if (!b.nailed) for (const u of [-1, -0.5, 0, 0.5, 1]) {
      const p = x.clone().multiplyScalar(u * 0.97 * far(b)).add(b.p0), foot = p.y - b.half.y - 0.12, near = stones.filter((s) => s.part !== 'litter' && Math.abs(s.p0.x - p.x) + Math.abs(s.p0.z - p.z) < 2 && Math.hypot(...['x', 'y', 'z'].map((k, i) => Math.max(0, Math.abs(a.copy(p).sub(s.p0).applyQuaternion(back.copy(s.q0).invert())[k]) - s.half[k]))) < b.half.y + TOUCH);
      if (near.length) b.by.push({ from: u, to: u, stones: near }); if (foot < groundAt(p.x, p.z)) b.by.push({ from: u, to: u, x: p.x, z: p.z, foot });
    }
    b.firm = !b.by.length; b.stub = b.nailed || !spans(b); // stub: held at one end from the start, as a post in the ground is, or an axle in a wall
  }
  function holding(s) { return s.wood ? up(s.wood) : s.stones ? s.stones.some((o) => !o.fallen && !o.moving) : groundAt(s.x, s.z) > s.foot; }
  function spans(b, held = holding) { let lo = 2, hi = -2; for (const s of b.by) { if (!held(s)) { if (s.need) return false; continue; } lo = Math.min(lo, s.from); hi = Math.max(hi, s.to); } return b.stub ? hi > -2 : lo <= SLIP && hi >= -SLIP; }
  /** Those that nothing leads down from to the ground: a ring of them would otherwise hold itself up. */
  function adrift() { const safe = new Set(); for (let n = -1; n !== safe.size; ) { n = safe.size; for (const b of list) if (up(b) && !safe.has(b) && (b.firm || spans(b, (s) => (s.wood ? safe.has(s.wood) : holding(s))))) safe.add(b); } return list.filter((b) => up(b) && !safe.has(b)); }
  for (const b of adrift()) b.firm = true; // laid out with nothing to hold it: nothing can take that away
  /** Lets a piece go that has lost its hold: it swings down about whatever still has it. */
  function tip(b, wait) {
    const left = b.by.filter(holding).sort((p, q) => Math.abs(p.from) - Math.abs(q.from))[0], v = V((Math.random() - 0.5) * 0.7, 0, (Math.random() - 0.5) * 0.7), w = V((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 0.5);
    if (left && !b.stub) { const arm = along(b, V()).multiplyScalar(-left.from * far(b)); if (arm.length() > 0.1) { w.add(c.set(0, -1, 0).cross(arm).multiplyScalar(-1).normalize().multiplyScalar(0.7 + Math.random() * 0.5)); v.add(a.copy(w).cross(arm)); } } // arm: from there to its middle
    loosen(b, v, w, wait);
  }
  function vanish(b) { drop(b); b.gone = true; b.moving = false; mesh.setVisibleAt(b.id, false); }
  /** Where along a long piece that has come down something touches it, on any side: the first and the last such place, from -1 to 1. grip: the stones that do. */
  function met(b) {
    const x = V(1, 0, 0).applyQuaternion(b.q), y = V(0, b.half.y + 0.045, 0).applyQuaternion(b.q), z = V(0, 0, b.half.z + 0.045).applyQuaternion(b.q), grip = new Set(); let lo = 2, hi = -2;
    for (let u = -1; u < 1.01; u += 0.125) for (const [s, t] of SIDES) { a.copy(b.p).addScaledVector(x, u * b.half.x).addScaledVector(y, s).addScaledVector(z, t); const m = world.inside(a.x, a.y, a.z); if (!m) continue; if (m.s?.stone) grip.add(m.s); lo = Math.min(lo, u); hi = Math.max(hi, u); }
    return { lo, hi, x, grip };
  }
  /** One that lies still, but with nothing under one side of it: wedged in a wall, or on end. It works loose and falls on. Says whether it did. */
  function shrug(b) {
    if (b.half.x < 0.7 || b.shrugs > 4) return false; const { lo, hi, x, grip } = met(b); if (lo <= 0.13 && hi >= -0.13) return false;
    const from = hi < -1 ? 0 : hi < 0 ? hi : lo, w = V((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6), v = V(), free = from > 0 ? -1 : 1; // from: the place nearest its middle that is held; free: which way it sticks out
    if (from) { const arm = x.clone().multiplyScalar(-from * b.half.x); w.add(c.set(0, -1, 0).cross(arm).multiplyScalar(-1).normalize().multiplyScalar(1.1)); v.copy(w).cross(arm); if (Math.abs(x.y) < 0.6) v.addScaledVector(x, free * (0.5 + 0.35 * b.shrugs)); }
    const n = b.shrugs; b.moving = false; loosen(b, v, w, 0, n ? grip : null); b.shrugs = n + 1; return true; // what grips it at the second try as well, it slips out of
  }
  /** Off it comes. v, w: how it goes. skip: stones it isn't stopped by. */
  function loosen(b, v, w, wait = 0, skip = null) {
    if (b.moving || b.gone) return null; broken = true; b.shrugs = 0; drop(b); const first = !b.fallen; b.fallen = b.moving = true; let hit = false;
    const body = debris.add({ p: b.p, q: b.q, half: b.half.clone().multiplyScalar(0.96), solid: b.half.y > 0.05, points: b.half.x > 0.6 ? EDGES : undefined, size: b.half, skip, v, w, wait, move(p, q) { b.p.copy(p); b.q.copy(q); draw(b); },
      land(speed, p, soft) { if (speed > 1.6 && !hit) { hit = true; fx?.thud(p.clone(), clamp(speed / 14) * clamp(b.half.x * 0.7, 0.15, 0.6)); } if (speed > 3) fx?.splinters(p, V(0, 0.8, 0), 2); }, rest() { if (shrug(b)) return null; b.moving = false; settle(b); moved(b.p); return b.solid; } }) || null;
    if (!body) vanish(b); if (first) moved(b.p0); return body;
  }
  /** Whatever has lost what held it up comes down too, one after another. */
  function follow() {
    let n = 0; for (let k = 0; k < 16; k++) { let next = list.filter((b) => up(b) && !b.firm && !spans(b)); if (!next.length) next = adrift(); if (!next.length) break; n += next.length; for (const b of next) tip(b, 0.04 + k * 0.08 + Math.random() * 0.12); }
    if (n > 5) { a.set(0, 0, 0); let m = 0; for (const b of list) if (b.moving) { a.add(b.p); m++; } fx?.snap(a.divideScalar(m).clone(), clamp(0.35 + n * 0.02, 0.4, 0.8)); }
  }
  return {
    object, list, get fx() { return fx; }, set fx(f) { fx = f; },
    /** Something they may have rested on has gone. */ follow,
    /** How many have come down. */
    get broken() { return list.filter((b) => b.fallen || b.gone).length; },
    /** A bullet at p. */
    chip(b, p, dir, damage) { b.worn += damage; fx?.splinters(p, dir.clone().multiplyScalar(-1.4), 2); if (b.worn < b.tough || b.fallen) return; b.worn = 0; fx?.snap(p, 0.35); loosen(b, dir.clone().multiplyScalar(0.8), V(dir.z, 0, -dir.x).multiplyScalar(1.5)); follow(); },
    /** An explosion. */
    blast(p, power = 1) {
      const reach = 2.1 * Math.cbrt(power); let n = 0; for (const b of list) {
        if (b.gone || b.moving || b.p.distanceTo(p) > reach + b.half.x) continue; a.copy(p).sub(b.p).applyQuaternion(back.copy(b.q).invert()); const d = Math.hypot(...['x', 'y', 'z'].map((k) => Math.max(0, Math.abs(a[k]) - b.half[k]))), k = 1 - d / reach; if (k <= 0) continue;
        n++; c.set(clamp(a.x, -b.half.x, b.half.x), 0, 0).applyQuaternion(b.q); const away = b.p.clone().add(c).sub(p).setY(Math.max(0.1, b.p.y - p.y)).normalize(), v = away.multiplyScalar(1.5 + 6 * k).add(V((Math.random() - 0.5) * 2, 1 + Math.random() * 2.4 * k, (Math.random() - 0.5) * 2)); if (k > 0.75 && b.half.x < 0.7 && Math.random() < 0.5) { broken = true; vanish(b); moved(b.p0); fx?.splinters(b.p, v, 16); continue; }
        loosen(b, v, V((Math.random() - 0.5) * 9 * k, (Math.random() - 0.5) * 7 * k, (Math.random() - 0.5) * 9 * k));
      }
      if (n) { fx?.splinters(p.clone().setY(p.y + 0.3), V(0, 4, 0), Math.min(40, 8 + n * 4)); fx?.snap(p, clamp(0.3 + n * 0.08, 0.3, 0.9)); follow(); }
    },
    /** Lets go of any within r of a place that lay on what has gone. */
    unsettle(p, reach) { for (const b of list) if (b.fallen && !b.moving && !b.gone && b.p.distanceTo(p) < reach + b.half.x) loosen(b, V(), V()); follow(); },
    reset() { if (!broken) return false; broken = false; for (const b of list) if (b.fallen || b.gone || b.worn) { b.fallen = b.gone = b.moving = false; b.worn = 0; b.p.copy(b.p0); b.q.copy(b.q0); mesh.setVisibleAt(b.id, true); draw(b); settle(b); } return true; },
  };
}
