// Fuel drums about the ruins. Shots hole them, enough of them and they catch fire, and a burning one goes up a few seconds later.
// Explosions knock them about and set them off, so one takes its neighbors with it. What a blast does is up to explode() in combat.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, smooth, rng, noise3 } from '../kit/noise.js';
import { patch } from '../kit/materials.js';
import { rockSolid, post } from '../kit/world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2;
const R = 0.29, H = 0.44; // radius and half height, m: a 200 liter drum
/** Damage before one catches fire, and before it goes up at once. A pistol round does 24, a shotgun close by about 100. BURN: how long it burns, s. */
const CATCH = 40, BURST = 95, BURN = [2.2, 3.2];
// ── Shapes ────────────────────────────────────────────────────────────────
/** A surface from rows of points, each row once round (closed) or edge to edge. at(i, j) gives [x, y, z, edge, soot]. */
function weave(rows, cols, at, closed = true) {
  const pos = [], wear = [], idx = [], wide = closed ? cols : cols + 1;
  for (let i = 0; i < rows; i++) for (let j = 0; j < wide; j++) { const [x, y, z, edge = 0, soot = 0] = at(i, j); pos.push(x, y, z); wear.push(edge, soot); }
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols; j++) { const a = i * wide + j, b = i * wide + ((j + 1) % wide), c = a + wide, d = b + wide; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aWear', new THREE.Float32BufferAttribute(wear, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Going round one way: from the middle of the bottom, up the side, to the middle of the lid. [radius, height, how exposed] */
const PROFILE = (() => {
  const side = [], hoop = (y) => side.push([0.283, y - 0.024, 0], [0.291, y - 0.014, 0.5], [0.2955, y, 0.85], [0.291, y + 0.014, 0.5], [0.283, y + 0.024, 0]), body = (a, b, n) => { for (let i = 1; i < n; i++) side.push([0.283, lerp(a, b, i / n), 0]); };
  body(-0.405, -0.169, 5); hoop(-0.145); body(-0.121, 0.121, 5); hoop(0.145); body(0.169, 0.405, 5);
  const rim = [[0.283, 0.405, 0], [0.285, 0.413, 0.4], [0.292, 0.421, 0.9], [0.293, 0.433, 1], [0.287, H, 1], [0.277, H, 1], [0.271, 0.432, 0.8], [0.268, 0.421, 0.2], [0.262, 0.418, 0], [0.13, 0.42, 0], [0.0001, 0.42, 0]];
  return [...rim.map(([r, y, e]) => [r, -y, e]).reverse(), ...side, ...rim];
})();
function drum(seed, battered) {
  const r = rng(seed), dents = Array.from({ length: battered ? 8 : 6 }, () => ({ a: r() * TAU, y: (r() - 0.5) * 0.7, wide: 0.06 + r() * 0.09, deep: (battered ? 0.022 : 0.013) + r() * (battered ? 0.03 : 0.021) })), seg = 30;
  const body = weave(PROFILE.length, seg, (i, j) => {
    const [rad, y, edge] = PROFILE[i], a = (j / seg) * TAU; let k = rad;
    if (rad > 0.27) for (const d of dents) { const u = Math.atan2(Math.sin(a - d.a), Math.cos(a - d.a)) * R, w = y - d.y; k -= d.deep * Math.exp(-(u * u + w * w) / (d.wide * d.wide)); }
    return [Math.sin(a) * k, y, Math.cos(a) * k, edge, 0];
  });
  // The two caps in the lid
  const cap = (x, z, s) => weave(4, 10, (i, j) => { const a = (j / 10) * TAU, k = [s, s, s * 0.86, 0.0001][i], y = [0.41, 0.432, 0.436, 0.436][i]; return [x + Math.sin(a) * k, y, z + Math.cos(a) * k, 0.7, 0]; });
  return mergeGeometries([body, cap(0.17, 0.05, 0.032), cap(-0.15, -0.09, 0.02)]);
}
/** What is left standing of one that burst: the lower part, torn open and folded back, black within. */
function husk(seed) {
  const seg = 44, up = 9, r = rng(seed), high = Array.from({ length: seg }, (_, j) => { const a = (j / seg) * TAU, x = Math.cos(a) * 1.6, z = Math.sin(a) * 1.6; return 0.2 + 0.42 * noise3(x + seed, z, 1) + (r() - 0.5) * 0.09; }), out = high.map((_, j) => { const a = (j / seg) * TAU; return 0.03 + 0.24 * noise3(Math.cos(a) * 2.3, Math.sin(a) * 2.3, seed + 5) ** 1.4; });
  const wall = (j, t, thin) => { const a = (j / seg) * TAU, y = high[j] * t, fold = out[j] * t * t * t, k = 0.283 - thin + fold + 0.012 * noise3(a * 3, y * 9, seed) - 0.02 * Math.sin(a * 2 + seed) * t; return [Math.sin(a) * k * 1.05, y - 0.2 - fold * 0.35, Math.cos(a) * k * 0.93]; };
  const n = up + 1, rows = 2 * n + 4, hoops = (y) => Math.max(0, 1 - Math.abs(y - 0.295) / 0.02) * 0.8;
  return weave(rows, seg, (i, j) => {
    if (i < 2) { const [x, , z] = wall(j, 0, 0), k = i ? 1 : 1e-4; return [x * k, -0.2, z * k, i, 0.42 + 0.2 * i]; }
    if (i < 2 + n) { const t = (i - 2) / up, [x, y, z] = wall(j, t, 0); return [x, y, z, Math.max(t > 0.93 ? 1 : i === 2 ? 0.9 : 0, hoops(y + 0.2)), clamp(0.42 + t * 0.7)]; }
    if (i < 2 + 2 * n) { const t = 1 - (i - 2 - n) / up; return [...wall(j, t, 0.007), 0, 1]; }
    const [x, , z] = wall(j, 0, 0.007), k = i === rows - 1 ? 1e-4 : 0.98; return [x * k, -0.188, z * k, 0, 1];
  });
}
/** The lid, blown off and bent. */
function lid(seed) {
  const P = [[1e-4, -0.004, 1], [0.24, -0.004, 1], [0.283, -0.016, 1], [0.293, -0.004, 0.7], [0.287, 0.014, 0.5], [0.274, 0.012, 0.4], [0.262, 0.002, 0.3], [0.13, 0.004, 0.25], [1e-4, 0.004, 0.2]], seg = 28;
  return weave(P.length, seg, (i, j) => { const [r, y, soot] = P[i], a = (j / seg) * TAU, x = Math.sin(a) * r, z = Math.cos(a) * r; return [x, y + x * x * 0.75 - 0.02 + 0.03 * noise3(x * 6, z * 6, seed), z, i > 2 && i < 6 ? 1 : 0, soot]; });
}
/** A torn piece of the side, sprung open. */
function panel(seed, tall, turn) {
  const n = 9, m = 12, r = rng(seed), left = Array.from({ length: n + 1 }, () => (r() - 0.5) * 0.24), right = left.map(() => (r() - 0.5) * 0.24), foot = Array.from({ length: m + 1 }, () => (r() - 0.5) * 0.09), head = foot.map(() => (r() - 0.5) * 0.09), curve = 0.34;
  const at = (i, j, thin) => { const v = i / n, u = j / m, a = (u - 0.5) * turn + left[i] * (1 - u) + right[i] * u, y = (v - 0.5) * tall + foot[j] * (1 - v) + head[j] * v, k = curve - thin + 0.02 * noise3(u * 4, v * 4, seed), twist = (v - 0.5) * 0.5; return [Math.sin(a + twist * 0.3) * k, y, Math.cos(a) * k - curve * 0.86 + (v - 0.5) ** 2 * 0.22]; };
  const skin = (thin, soot) => weave(n + 1, m, (i, j) => [...at(i, j, thin), i === 0 || i === n || j === 0 || j === m ? 1 : 0, soot(i, j)], false);
  const outer = skin(0, (i, j) => 0.25 + 0.6 * noise3(i * 0.4, j * 0.4, seed)), inner = skin(0.005, () => 1), k = inner.index.array; for (let i = 0; i < k.length; i += 3) [k[i], k[i + 1]] = [k[i + 1], k[i]]; inner.computeVertexNormals();
  return mergeGeometries([outer, inner]);
}

// ── Paint ─────────────────────────────────────────────────────────────────
/** The warning on the side: a flame in a diamond, and what is in it. */
function label() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 384; const x = c.getContext('2d');
  x.translate(128, 246); x.rotate(Math.PI / 4); x.fillStyle = '#2a1c12'; x.fillRect(-76, -76, 152, 152); x.fillStyle = '#b07a2a'; x.fillRect(-68, -68, 136, 136); x.strokeStyle = '#2a1c12'; x.lineWidth = 3; x.strokeRect(-60, -60, 120, 120); x.rotate(-Math.PI / 4);
  x.fillStyle = '#20150e'; x.beginPath(); x.moveTo(2, -58); x.bezierCurveTo(10, -30, 42, -16, 36, 18); x.bezierCurveTo(33, 38, 16, 44, 0, 44); x.bezierCurveTo(-20, 44, -38, 32, -36, 8); x.bezierCurveTo(-34, -8, -22, -14, -20, -32); x.bezierCurveTo(-10, -26, -8, -18, -8, -8); x.bezierCurveTo(2, -20, 6, -38, 2, -58); x.fill(); x.fillRect(-34, 54, 68, 7);
  x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#1d1512'; x.font = '700 58px "Barlow Condensed", "Arial Narrow", Impact, sans-serif'; x.textAlign = 'center'; x.fillText('FUEL', 128, 76); x.font = '600 26px "Barlow Condensed", "Arial Narrow", sans-serif'; x.fillText('200 L', 128, 108);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
let warning = null; // painted once, whatever map is up
const steel = () => patch(new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0 }), {
  key: 'drums', uniforms: { uLabel: { value: (warning ??= label()) } },
  vertexPars: 'attribute vec2 aWear; varying vec3 vP, vON; varying vec2 vWear; varying float vPick;',
  vertex: 'vPick = 0.; \n#ifdef USE_BATCHING\n vPick = fract(float(getIndirectIndex(gl_DrawID)) * .618);\n#endif\n vP = position; vON = normal; vWear = aWear;',
  fragmentPars: 'varying vec3 vP, vON; varying vec2 vWear; varying float vPick; uniform sampler2D uLabel;',
  surface: /* glsl */ `
    vec3 p = vP + vPick * 23.; float high = vP.y + .44, up = normalize(vON).y;
    float big = fb(p * 5.5), mid = fb(p * 27. + 3.), fine = vn(p * 170.), run = fb(vec3(p.x * 34., p.y * 2.6, p.z * 34.) + 9.), edge = vWear.x;
    // Sun has bleached the paint, more on some sides than others
    base *= mix(.66, 1.2, big) * mix(.92, 1.06, fine); base = mix(base, vec3(dot(base, vec3(.45))) * vec3(1.12, .98, .9), .22 + .34 * smoothstep(.25, .8, big));
    // The warning, worn through in places
    float a = atan(vP.x, vP.z), side = mod(a + 1.5708, 3.14159) - 1.5708; vec2 q = vec2(side * .285 / .3 + .5, (high - .295) / .45);
    if (abs(up) < .5 && q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) { vec4 l = texture2D(uLabel, q); base = mix(base, l.rgb * mix(.7, 1.1, big), l.a * smoothstep(.72, .5, mid * .75 + big * .25 + edge * .3) * .88); }
    // Rust starts at the rims and hoops, along the foot and where rain stands on the lid, and runs down from there
    float lid = smoothstep(.8, .95, up), r = edge * .3 + (mid - .5) * 1.5 + (big - .5) * 1.1 + (run - .5) * .9 * (1. - lid) + smoothstep(.24, .0, high) * .4 + lid * .24 + .08;
    float halo = smoothstep(.2, .42, r), rust = smoothstep(.36, .5, r); base = mix(base, base * vec3(.62, .42, .32), halo * .7);
    base = mix(base, mix(vec3(.052, .021, .011), vec3(.19, .072, .026), clamp(fine * .55 + mid * .9 - .2, 0., 1.)), rust); height -= rust * (.0004 + fine * .0004); rough = mix(rough + (big - .5) * .2, .93, rust);
    // Bare metal where it gets knocked
    float bare = smoothstep(.98, 1.1, edge * .72 + mid * .7) * (1. - rust); base = mix(base, vec3(.3, .29, .275), bare * .8); metal = bare * .6; rough = mix(rough, .45, bare);
    // Dust on top, mud splashed up from the ground
    float dust = lid * smoothstep(.2, .8, mid) * .45, mud = max(smoothstep(.3, .03, high + (mid - .5) * .34) * .85, smoothstep(.66, .74, vn(p * 44.) * .7 + fine * .3) * smoothstep(.62, .1, high) * .8); base = mix(base, vec3(.2, .155, .105), dust); base = mix(base, vec3(.078, .056, .036) * mix(.7, 1.3, fine), mud);
    // Burnt: bubbled paint and soot
    float soot = smoothstep(.12, .62, vWear.y + (mid - .5) * .55) * step(.001, vWear.y); base = mix(base, mix(vec3(.013, .012, .011), vec3(.055, .043, .034), smoothstep(.5, .8, mid)), soot * .95); rough = mix(rough, .9, soot); metal *= 1. - soot;
    cavity = mix(1., .55, smoothstep(.03, .0, high) * .8) * mix(1., .8, soot);`,
});

/**
 * place: the map, whose `barrels` these are. groundAt: the bare ground. world: gets a solid for each. debris: carries those that are knocked over. moved(at): one has gone from somewhere or come to rest there.
 * Set `fx` to { fuel(p, by), flame(p, v, size), leak(p, v, floor), gone(solid), clang(p, k) }.
 */
export function buildBarrels({ place, groundAt, world, debris, moved }) {
  // room: how many there may be at once, when they are laid out afresh for each run (arrange)
  const { site, fromCamp } = place, PLACES = Array.from({ length: Math.max(place.barrels.length, place.room?.barrels ?? 0) }, (_, i) => place.barrels[i] ?? null);
  const drums = [drum(3), drum(8), drum(14, true)], wrecks = [husk(2), husk(7), lid(4), panel(5, 0.42, 1.5), panel(9, 0.3, 1.1)], all = [...drums, ...wrecks], sum = (f) => all.reduce((n, g) => n + f(g), 0);
  const mesh = new THREE.BatchedMesh(PLACES.length * 5, sum((g) => g.attributes.position.count), sum((g) => g.index.count), steel()), ids = all.map((g) => mesh.addGeometry(g)), m4 = new THREE.Matrix4(), ONE = V(1, 1, 1), tint = new THREE.Color(), any = rng(21), rnd = (n = 1) => (Math.random() * 2 - 1) * n;
  mesh.name = 'barrels'; mesh.castShadow = mesh.receiveShadow = true; mesh.renderOrder = 1; mesh.frustumCulled = false; mesh.sortObjects = false; mesh.userData.triangles = PLACES.length * (drums[0].index.count / 3);
  const ring = (r, y, n) => Array.from({ length: n }, (_, i) => [Math.sin((i / n) * TAU) * r, y, Math.cos((i / n) * TAU) * r]), TOUCH = [...ring(R, -H, 10), ...ring(R, H, 10), ...ring(R, 0, 6)];
  const BLOCK = V(R * 0.86, H, R * 0.86), WRECK = [{ g: [0, 1], half: V(0.27, 0.2, 0.27), points: [...ring(0.29, -0.2, 8), ...ring(0.33, 0.14, 8)], stands: true }, { g: [2], half: V(0.28, 0.05, 0.28), points: [...ring(0.285, 0, 8), ...ring(0.12, 0, 4), [0.285, 0.05, 0], [-0.285, 0.05, 0]] }, { g: [3], half: V(0.24, 0.2, 0.08), points: [-0.2, 0, 0.2].flatMap((y) => [-0.24, 0, 0.24].map((x) => [x, y, x ? -0.03 : 0.05])) }, { g: [4], half: V(0.18, 0.15, 0.06), points: [-0.14, 0, 0.14].flatMap((y) => [-0.18, 0, 0.18].map((x) => [x, y, x ? 0 : 0.05])) }];
  const draw = (o) => mesh.setMatrixAt(o.id, m4.compose(o.p, o.q, ONE)), show = (o, on) => mesh.setVisibleAt(o.id, on);
  /** Stands one on the ground, or lays it down. */
  function stand(b, x, z, yaw, lying) {
    const e = 0.2, h = (a, b) => groundAt(x + a, z + b), floor = (h(e, 0) + h(-e, 0) + h(0, e) + h(0, -e)) / 4, lean = new THREE.Quaternion().setFromUnitVectors(UP, V(h(-e, 0) - h(e, 0), 2 * e, h(0, -e) - h(0, e)).normalize()), turn = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
    b.shape = lying ? 2 : b.i % 2; mesh.setGeometryIdAt(b.id, ids[b.shape]); b.p0.set(x, floor + (lying ? 0.268 : H - 0.012), z); b.q0.copy(turn).premultiply(lean); if (lying) b.q0.multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2)); b.p.copy(b.p0); b.q.copy(b.q0);
  }
  const list = PLACES.map((spot, i) => {
    const b = { i, id: mesh.addInstance(ids[i % 2]), shape: i % 2, p0: V(), q0: new THREE.Quaternion(), p: V(), q: new THREE.Quaternion(), out: !spot }; if (spot) { const [cx, cz, yaw, { lying = false } = {}] = spot; stand(b, ...fromCamp(cx, cz), site.yaw + yaw, lying); } else show(b, false);
    const k = 0.82 + any() * 0.34; tint.setRGB(0.2 * k, 0.034 * k * (0.8 + any() * 0.6), 0.023 * k); mesh.setColorAt(b.id, tint); draw(b);
    b.bits = WRECK.map((w) => { const kind = w.g[i % w.g.length], o = { ...w, id: mesh.addInstance(ids[drums.length + kind]), shape: wrecks[kind], p: V(), q: new THREE.Quaternion(), solid: null, used: false }; mesh.setColorAt(o.id, tint); draw(o); show(o, false); return o; });
    return Object.assign(b, { gone: !spot, body: null, solid: null, worn: 0, lit: false, fuse: 0, by: null, holes: [], wait: 0 });
  });
  const R1 = (a, b) => lerp(a, b, Math.random());
  let fx = null, seen = -1, dirty = false;
  const a = V(), c = V(), d = V(), back = new THREE.Quaternion();
  const drop = (o) => { if (o.solid) { world.remove(o.solid); fx?.gone(o.solid); o.solid = null; } };
  /** Solid again, where it lies. */
  function settle(b) {
    drop(b); draw(b); const up = a.copy(UP).applyQuaternion(b.q).y;
    b.solid = world.add(Math.abs(up) > 0.985 ? post(b.p.x, b.p.z, R, b.p.y - H, b.p.y + H, { barrel: b }) : Object.assign(rockSolid(drums[b.shape], m4.compose(b.p, b.q, ONE), 20), { barrel: b, form: { p: b.p, q: b.q, half: BLOCK } }));
    b.solid.wake = () => { if (debris.full) return null; topple(b, V(), V()); return b.body; };
  }
  for (const b of list) if (!b.out) settle(b);
  function topple(b, v, w, wait = 0) {
    if (b.body) { b.body.v.add(v); b.body.w.add(w); return; } const was = b.p.clone(); drop(b); dirty = true; moved(was);
    b.body = debris.add({ p: b.p, q: b.q, half: BLOCK, solid: true, bounce: 0.14, points: TOUCH, size: ONE, v, w, wait, move: (p, q) => { b.p.copy(p); b.q.copy(q); draw(b); }, land: (speed, p) => fx?.clang(p, clamp(speed / 8)), rest: () => { b.body = null; settle(b); moved(b.p); return b.solid; } });
    if (!b.body) settle(b);
  }
  const light = (b, by, fuse) => { b.by = by ?? b.by; if (!b.lit) { b.lit = true; b.fuse = fuse; if (!b.holes.length) b.holes.push({ p: V(0.17, H, 0.05), n: UP.clone() }); } else b.fuse = Math.min(b.fuse, fuse); };
  /** What it lies on is still under it, and not all to one side. */
  function steady(b) {
    let n = 0, x = 0, z = 0; const at = TOUCH.map(([u, v, w]) => V(u, v, w).applyQuaternion(b.q).add(b.p));
    const mine = b.solid; world.remove(mine); for (const q of at) if (world.floorAt(q.x, q.z, q.y + 0.1) > q.y - 0.08) { n++; x += q.x - b.p.x; z += q.z - b.p.z; } world.add(mine);
    return n > 0 && Math.hypot(x / n, z / n) < 0.15;
  }
  /** Sends a piece of a burst one flying. */
  function toss(o, v, w) {
    drop(o); o.body = debris.add({
      p: o.p, q: o.q, half: o.half, bounce: 0.14, points: o.points, size: ONE, thin: !o.stands, v, w, move: (p, q) => { o.p.copy(p); o.q.copy(q); draw(o); }, land: (speed, p) => fx?.clang(p, clamp(speed / 14)),
      rest: () => { o.body = null; if (o.stands) { o.solid = world.add(Object.assign(rockSolid(o.shape, m4.compose(o.p, o.q, ONE), 14), { bit: o })); moved(o.p); } },
    });
    if (!o.body) { show(o, false); o.used = false; }
  }
  function burst(b) {
    const { by } = b, p = b.p.clone(), q = b.q.clone(); b.gone = true; b.lit = false; if (b.body) debris.remove(b.body); b.body = null; drop(b); show(b, false); dirty = true; moved(p); fx?.fuel(p, by);
    // It opens along the seam: the foot hops and falls over, the rest is thrown wide
    b.bits.forEach((o, i) => {
      const g = Math.random() * TAU, out = [R1(1.5, 3.4), R1(1.5, 4), R1(3, 6.5), R1(3, 7)][i], v = V(Math.cos(g) * out, [R1(3, 5), R1(7, 11), R1(3, 6), R1(3.5, 7)][i], Math.sin(g) * out), w = V(rnd(), rnd() * 0.5, rnd()).multiplyScalar([4, 9, 11, 13][i]);
      o.p.copy(p).add(a.set(0, [-0.2, 0.42, 0, 0.1][i], 0).applyQuaternion(q)); if (i > 1) o.p.add(V(Math.cos(g) * 0.25, 0, Math.sin(g) * 0.25)); o.p.y = Math.max(o.p.y, groundAt(o.p.x, o.p.z) + 0.25); o.q.copy(q); o.used = true; draw(o); show(o, true);
      toss(o, v, w);
    });
  }
  return {
    object: mesh, list, steady,
    set fx(f) { fx = f; },
    /** Those on fire, which had better be left alone: [{ p, fuse, glow (where the light comes from) }]. */
    get lit() { return list.filter((b) => b.lit); },
    /** Where a shot really meets one: { point, normal }. The solid it was traced against is only roughly round once it is on its side. */
    face(b, point, dir) {
      back.copy(b.q).invert(); a.copy(point).addScaledVector(dir, -0.6).sub(b.p).applyQuaternion(back); d.copy(dir).applyQuaternion(back); const k = 0.284; let t = Infinity; c.set(0, 0, 0);
      const A = d.x * d.x + d.z * d.z, B = a.x * d.x + a.z * d.z, q = B * B - A * (a.x * a.x + a.z * a.z - k * k); if (q > 0 && A > 1e-6) { const s = (-B - Math.sqrt(q)) / A, y = a.y + d.y * s; if (s > 0 && Math.abs(y) < H) { t = s; c.set((a.x + d.x * s) / k, 0, (a.z + d.z * s) / k); } }
      if (Math.abs(d.y) > 1e-4) { const lid = -Math.sign(d.y) * 0.421, s = (lid - a.y) / d.y; if (s > 0 && s < t && Math.hypot(a.x + d.x * s, a.z + d.z * s) < 0.268) { t = s; c.set(0, Math.sign(lid), 0); } }
      if (t === Infinity) return null; return { point: a.addScaledVector(d, t).applyQuaternion(b.q).add(b.p).clone(), normal: c.applyQuaternion(b.q).clone() };
    },
    /** A round goes in at a point. */
    pierce(b, point, normal, damage, by) {
      if (b.gone) return; b.worn += damage; back.copy(b.q).invert(); if (b.holes.length > 3) b.holes.shift(); b.holes.push({ p: point.clone().sub(b.p).applyQuaternion(back), n: normal.clone().applyQuaternion(back) }); b.wet = 2.4;
      if (b.worn >= BURST) light(b, by, 0.03); else if (b.worn >= CATCH) light(b, by, R1(...BURN));
    },
    /** An explosion at p: the nearest go up with it, those further off are bowled over and catch fire. */
    blast(p, power, hit, by) {
      const k = Math.cbrt(power);
      for (const b of list) {
        if (b.gone) continue; a.copy(p).sub(b.p).applyQuaternion(back.copy(b.q).invert()); const far = Math.max(0, Math.hypot(a.x, Math.max(0, Math.abs(a.y) - H), a.z) - R); if (far > 3.4 * k) continue;
        if (far > 0.6 && hit?.solid !== b.solid) { c.copy(b.p).sub(p); const n = c.length(), w = world.ray(p, c.multiplyScalar(1 / n), n - R, true); if (w && w.s !== b.solid && !w.s.barrel) continue; } // a wall in between
        if (far < 1.05 * k) { light(b, by, 0.05 + far * 0.1 + Math.random() * 0.07); if (far < 0.2) continue; }
        const push = (1 - far / (3.4 * k)) * k; c.copy(b.p).sub(p).setY(0).normalize(); d.crossVectors(UP, c).multiplyScalar(push * R1(2.5, 5)).add(V(0, rnd(1.5), 0)); if (push > 0.12) topple(b, c.clone().multiplyScalar(push * R1(2.4, 3.6)).setY(push * R1(1.2, 2.4)), d.clone());
        if (far < 2.5 * k) light(b, by, R1(0.45, 1.5)); else b.worn += 25;
      }
    },
    /** Something heavy has driven into one: it goes flying. */
    ram(b, dir, speed) { if (!b.gone) topple(b, dir.clone().multiplyScalar(speed * R1(0.7, 1)).add(V(rnd(1), speed * R1(0.25, 0.45), rnd(1))), V(rnd(2) + dir.z * speed, rnd(2), rnd(2) - dir.x * speed)); },
    /** Lets go of any within r of a place that have lost what they stood on. */
    unsettle(p, r) { for (const b of list) if (b.solid && b.p.distanceTo(p) < r + H && !steady(b)) topple(b, V(), V(rnd(0.3), 0, rnd(0.3))); for (const { bits } of list) for (const o of bits) if (o.used && !o.body && o.p.distanceTo(p) < r + 0.4) toss(o, V(), V(rnd(), 0, rnd())); },
    /** Lays them out afresh, for a new run: [{ x, z, yaw, lying }], in the world. */
    arrange(spots) {
      this.reset(); list.forEach((b, i) => { const s = spots[i]; drop(b); b.out = b.gone = !s; show(b, !!s); if (s) { stand(b, s.x, s.z, s.yaw, !!s.lying); settle(b); } }); seen = -1;
    },
    /** Puts them all back. Says whether any had been touched. */
    reset() {
      const was = dirty; for (const b of list) { for (const o of b.bits) { drop(o); o.body = null; if (o.used) show(o, false); o.used = false; } Object.assign(b, { gone: b.out, body: null, worn: 0, lit: false, fuse: 0, by: null, wait: 0, wet: 0, told: null }); b.holes.length = 0; b.p.copy(b.p0); b.q.copy(b.q0); if (was && !b.out) { show(b, true); settle(b); } }
      dirty = false; return was;
    },
    /** version: of the walls, which some may be leaning on. */
    update(dt, version) {
      if (version !== seen) { seen = version; for (const b of list) if (b.solid && !steady(b)) topple(b, V(), V(rnd(0.3), 0, rnd(0.3))); }
      for (const b of list) {
        if (b.gone) continue; if (b.wet > 0 && !b.lit && (b.wet -= dt) > 0) for (const h of b.holes) if (Math.random() < b.wet * 0.5) fx?.leak(a.copy(h.p).applyQuaternion(b.q).add(b.p), c.copy(h.n).applyQuaternion(b.q), groundAt(b.p.x, b.p.z));
        if (!b.lit) continue; b.fuse -= dt; if (b.fuse <= 0) { burst(b); continue; }
        // Fire spurts from the holes, harder as it nears the end
        const [first] = b.holes; b.glow = (b.glow ?? V()).copy(first.n).multiplyScalar(0.42).add(first.p).applyQuaternion(b.q).add(b.p);
        for (b.wait -= dt; b.wait < 0; b.wait += 0.028) { const h = b.holes[Math.floor(Math.random() * b.holes.length)], k = smooth(1.6, 0, b.fuse); fx?.flame(a.copy(h.p).applyQuaternion(b.q).add(b.p), c.copy(h.n).applyQuaternion(b.q).multiplyScalar(0.7 + 2.2 * k), (0.8 + 0.8 * k) * R1(0.7, 1.25)); }
      }
    },
  };
}
