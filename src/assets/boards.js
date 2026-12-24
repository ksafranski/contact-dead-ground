// Things built of wood: a mill wheel, sheds, racks. Every plank and pole is a piece of its own, which can be shot loose, thrown by a blast, or left with nothing holding it.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, noise3, rng } from '../kit/noise.js';
import { patch } from '../kit/materials.js';
import { GLSL_SURF, SURF } from '../kit/textures.js';
import { block, rockSolid } from '../kit/world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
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
 * on: [pieces it hangs on: once they have all gone, so does it], open (nothing bumps into it while it is up) }) returns the piece. tools: { ground(x, z), jit(n), r() }.
 * groundAt, world, debris, moved as for barrels.
 */
export function buildBoards({ place, base, groundAt, world, debris, moved }) {
  const object = new THREE.Group(), list = [], { site } = place; object.name = 'woodwork'; let fx = null, broken = false;
  const r = rng(733), turn = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), site.yaw), tools = { r, jit: (n) => (r() - 0.5) * n, ground: (x, z) => groundAt(...place.fromCamp(x, z)) - base };
  place.wood?.((o) => {
    const [cx, y, cz] = o.at, [x, z] = place.fromCamp(cx, cz), b = { i: list.length, half: V(...o.half), p0: V(x, base + y, z), q0: turn.clone().multiply(o.q ?? new THREE.Quaternion().setFromEuler(new THREE.Euler(o.roll ?? 0, o.yaw ?? 0, o.pitch ?? 0, 'YZX'))), p: V(), q: new THREE.Quaternion(), on: o.on ?? null, open: !!o.open, round: !!o.round, rough: o.rough ?? 0, solid: null, moving: false, fallen: false, gone: false, worn: 0 };
    b.p.copy(b.p0); b.q.copy(b.q0); b.tough = clamp(b.half.x * b.half.y * b.half.z * 8 * 5200, 34, 420); list.push(b); return b;
  }, tools);
  const m4 = new THREE.Matrix4(), ONE = V(1, 1, 1), tint = new THREE.Color(), a = V(), c = V(), back = new THREE.Quaternion(); let mesh = null, shapes = [];
  if (list.length) {
    shapes = list.map((b) => shape(b.half, b.i + 1, b)); const sum = (f) => shapes.reduce((n, g) => n + f(g), 0); mesh = new THREE.BatchedMesh(list.length, sum((g) => g.attributes.position.count), sum((g) => g.index.count), wooden());
    list.forEach((b, i) => { b.id = mesh.addInstance(mesh.addGeometry(shapes[i])); mesh.setColorAt(b.id, tint.setScalar(0.86 + r() * 0.3)); }); mesh.name = 'boards'; mesh.castShadow = mesh.receiveShadow = true; mesh.renderOrder = 1; mesh.frustumCulled = false; mesh.sortObjects = false; mesh.userData.triangles = sum((g) => g.index.count / 3); object.add(mesh);
  }
  const draw = (b) => mesh.setMatrixAt(b.id, m4.compose(b.p, b.q, ONE)), drop = (b) => { if (b.solid) { world.remove(b.solid); fx?.gone(b.solid); b.solid = null; } };
  function settle(b) {
    if (b.solid) world.remove(b.solid); b.solid = null; if (b.open && !b.fallen) return;
    const up = a.set(0, 1, 0).applyQuaternion(back.copy(b.q).invert()), square = Math.max(Math.abs(up.x), Math.abs(up.y), Math.abs(up.z)) > 0.97; b.solid = world.add(square || !b.fallen ? solidOf(b.p, b.q, b.half, { wood: true, board: b }) : Object.assign(rockSolid(shapes[b.i], m4.compose(b.p, b.q, ONE), 14), { wood: true, board: b }));
    if (b.fallen) { b.solid.form = { p: b.p, q: b.q, half: b.half.clone().multiplyScalar(0.96) }; b.solid.wake = () => (b.moving || debris.full ? null : loosen(b, V(), V())); if (b.half.y < 0.06) b.solid.soft = true; } // a plank on the ground trips nobody
  }
  for (const b of list) { draw(b); settle(b); }
  function vanish(b) { drop(b); b.gone = true; b.moving = false; mesh.setVisibleAt(b.id, false); }
  /** Off it comes. v, w: how it goes. */
  function loosen(b, v, w, wait = 0) {
    if (b.moving || b.gone) return null; broken = true; drop(b); const first = !b.fallen; b.fallen = b.moving = true; let hit = false;
    const body = debris.add({ p: b.p, q: b.q, half: b.half.clone().multiplyScalar(0.96), solid: b.half.y > 0.05, v, w, wait, move(p, q) { b.p.copy(p); b.q.copy(q); draw(b); },
      land(speed, p, soft) { if (speed > 1.6 && !hit) { hit = true; fx?.thud(p.clone(), clamp(speed / 14) * clamp(b.half.x * 0.7, 0.15, 0.6)); } if (speed > 3) fx?.splinters(p, V(0, 0.8, 0), 2); }, rest() { b.moving = false; settle(b); moved(b.p); return b.solid; } }) || null;
    if (!body) vanish(b); if (first) moved(b.p0); return body;
  }
  /** Whatever hung on something that has gone comes down too. */
  function follow() { for (let more = true, k = 0; more && k < 12; k++) { more = false; for (const b of list) if (!b.fallen && !b.gone && b.on && b.on.every((o) => o.fallen || o.gone)) { more = true; loosen(b, V((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4), V((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6), 0.05 + k * 0.06 + Math.random() * 0.12); } } }
  return {
    object, list, get fx() { return fx; }, set fx(f) { fx = f; },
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
    unsettle(p, reach) { for (const b of list) if (b.fallen && !b.moving && !b.gone && b.p.distanceTo(p) < reach + b.half.x) loosen(b, V(), V()); },
    reset() { if (!broken) return false; broken = false; for (const b of list) if (b.fallen || b.gone || b.worn) { b.fallen = b.gone = b.moving = false; b.worn = 0; b.p.copy(b.p0); b.q.copy(b.q0); mesh.setVisibleAt(b.id, true); draw(b); settle(b); } return true; },
  };
}
