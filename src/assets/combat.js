// Shots in flight and what they do: bullets, pellets, grenades, damage, and the flash, dust and smoke they make.
import { scoped, short } from './kinds.js';
import * as THREE from 'three';
import { clamp, lerp, rng, smooth } from '../kit/noise.js';
import { LAYER } from '../kit/textures.js';
import { air } from './air.js';
import { bruise, createChips } from './debris.js';
import { createEffects } from './effects.js';
import { rockGeometry, rockMaterial, rockUniforms } from './field.js';
import { FRAG, fragMesh } from './frag.js';
import { pieceGeometry } from './rubble.js';
import { shellMesh, shellPaint, shellShape } from './shells.js';
import { createSpills } from './spills.js';
import { wearControls, weathered } from '../kit/materials.js';

/**
 * every: seconds between shots. spread: radians. pellets, damage (each), range (m).
 * speed: grenades fly at this, m/s, and burst with `blast` damage out to `radius`. power: how much they break, 1 unless given. steel: how much more than that they do to a heavy gun.
 * casing: how far behind the muzzle spent cases come out, how long after the shot, and which kind (caseShape below). hip: extra spread when he is not looking along it.
 * burst: how many go off for one pull, `every` seconds apart, with `pause` seconds before the next lot; each after the first strays by `climb` more, radians.
 * sure: how far off it can be counted on, m, that is where two shots in three still land (for the shotgun, where two blasts are enough; for the launcher, as far as it will throw): [from the hip, with the sights up], or one number for both. Within that the marker turns red.
 * rounds: how many you set out with, and the most you can carry for it. found: how many are in one you take off a raider. The raiders themselves never run out.
 * drop: how much it falls on the way, 1 for as anything does. looks: what it is seen as (shells.js), if not a grenade. trail: 'rocket' for a burning one, 'thin' for hardly any smoke, and grenades leave a little. life: how long it may fly, s, 6 unless given.
 * auto: goes on firing while the trigger is held, and strays farther (climb, radians a shot) the longer it does. bolt: worked by hand after each shot. brake: a block on the muzzle that throws the blast out to both sides.
 * box: what kind of box, and what sort of dead man's pockets, it is filled from. per: how many of its rounds go for one of those, 1 unless given.
 * pierce: goes through an arm and on into the man behind it. fast: how fast its round looks, m/s, 210 unless given.
 */
export const GUNS = {
  handgun: { rounds: 68, found: 20, every: 0.24, spread: 0.0042, hip: 0.0025, pellets: 1, damage: 26, range: 90, sure: [36, 52], flash: 0.7, box: 'handgun', casing: { back: 0.11, wait: 0.03, kind: 0 } },
  rifle: { rounds: 210, found: 60, every: 0.068, burst: 3, pause: 0.25, climb: 0.0014, spread: 0.0019, hip: 0.0068, pellets: 1, damage: 21, range: 180, sure: [30, 85], fast: 320, flash: 0.75, box: 'rifle', casing: { back: 0.62, wait: 0.02, kind: 2, size: 0.72 } },
  sniper: { rounds: 20, found: 10, every: 1.5, spread: 0.0006, hip: 0.013, pellets: 1, damage: 135, range: 340, sure: [20, 300], pierce: true, bolt: true, brake: true, fast: 480, flash: 1.3, box: 'sniper', casing: { back: 0.84, wait: 0.66, kind: 2, size: 1.12 } },
  mk14: { rounds: 80, found: 30, every: 0.26, spread: 0.0012, hip: 0.0105, pellets: 1, damage: 46, range: 240, sure: [26, 130], pierce: true, fast: 380, flash: 0.95, box: 'sniper', per: 3, casing: { back: 0.68, wait: 0.03, kind: 2 } },
  m249: { rounds: 200, found: 100, every: 0.078, auto: true, climb: 0.0011, spread: 0.0042, hip: 0.0098, pellets: 1, damage: 21, range: 180, sure: [20, 48], fast: 320, flash: 0.82, box: 'rifle', per: 1.5, casing: { back: 0.6, wait: 0.02, kind: 2, size: 0.72 } },
  makarov: { rounds: 48, found: 16, every: 0.26, spread: 0.0055, hip: 0.0028, pellets: 1, damage: 22, range: 75, sure: [28, 40], flash: 0.62, box: 'handgun', casing: { back: 0.09, wait: 0.03, kind: 0, size: 0.94 } },
  ak: { rounds: 180, found: 30, every: 0.1, auto: true, climb: 0.0014, spread: 0.0032, hip: 0.0075, pellets: 1, damage: 23, range: 160, sure: [24, 62], fast: 300, flash: 0.85, box: 'rifle', casing: { back: 0.57, wait: 0.02, kind: 2, size: 0.68 } },
  svd: { rounds: 30, found: 10, every: 0.5, spread: 0.0012, hip: 0.013, pellets: 1, damage: 74, range: 280, sure: [20, 190], pierce: true, fast: 400, flash: 1, box: 'sniper', per: 1.5, casing: { back: 0.74, wait: 0.03, kind: 2 } },
  rpk: { rounds: 150, found: 75, every: 0.1, auto: true, climb: 0.0009, spread: 0.0036, hip: 0.0092, pellets: 1, damage: 23, range: 180, sure: [22, 56], fast: 300, flash: 0.85, box: 'rifle', casing: { back: 0.685, wait: 0.02, kind: 2, size: 0.68 } },
  shotgun: { rounds: 24, found: 8, every: 0.95, spread: 0.034, pellets: 9, damage: 11, range: 60, sure: 17, flash: 1.15, box: 'shotgun', casing: { back: 0.5, wait: 0.42, kind: 1 } },
  launcher: { rounds: 12, found: 8, every: 1.15, spread: 0.008, speed: 24, blast: 130, radius: 4.8, sure: 38, flash: 0.8, box: 'launcher' },
  rocket: { rounds: 8, found: 3, every: 2.5, spread: 0.0035, hip: 0.004, speed: 62, drop: 0.16, looks: 'rocket', trail: 'rocket', blast: 210, radius: 5.8, power: 2, steel: 1.75, range: 170, sure: [70, 130], flash: 1.25, box: 'rocket' },
};
/**
 * What is too heavy to carry, and is fired from where it stands (heavy.js, crew.js). high: thrown up steeply, to come down on something; else as flat as will reach. near, far: how far off it can be laid, m. wide: how far to either side of the way it was set up, radians.
 * stray: how far from there a round may come down, m, at 100 m. every: seconds before the next. wait: from pulling to the shot, s.
 * auto: a machine gun, which goes on for as long as the trigger is held. The rest of it is as for GUNS, and climb is how much wider it throws after a second or so of that. quick: how quickly it can be swung about and tipped, rad/s. loud: how loud its shots are to whoever is at it.
 */
export const HEAVY = {
  mortar: { speed: 34, high: true, near: 22, far: 108, wide: 1.25, stray: 1.1, every: 2.7, wait: 0.42, looks: 'bomb', trail: 'thin', life: 14, blast: 190, radius: 6.4, power: 2.7, flash: 1.3 },
  howitzer: { speed: 78, high: false, near: 9, far: 150, wide: 0.62, stray: 0.7, every: 4.4, wait: 0, looks: 'shell', trail: 'thin', life: 9, blast: 280, radius: 8, power: 4.4, flash: 3.4 },
  machinegun: { auto: true, wide: Math.PI, quick: [3.1, 2], every: 0.115, pellets: 1, spread: 0.0035, climb: 0.005, damage: 38, range: 170, sure: 95, pierce: true, fast: 340, flash: 1.1, loud: 0.8, sounds: 'mounted', casing: { back: 1.3 } },
};
/** How to send something off at that speed so that it comes down at `to`: its velocity. high: by the steeper of the two ways. Falls short if it is too far. */
export function thrownAt(from, to, speed, high = false, fall = 1) {
  const g = 9.81 * fall, dx = to.x - from.x, dz = to.z - from.z, d = Math.max(0.01, Math.hypot(dx, dz)), h = to.y - from.y, v2 = speed * speed, root = Math.sqrt(Math.max(0, v2 * v2 - g * (g * d * d + 2 * h * v2))), a = Math.atan2(v2 + (high ? root : -root), g * d), c = Math.cos(a) * speed;
  return new THREE.Vector3((dx / d) * c, Math.sin(a) * speed, (dz / d) * c);
}
/** How far off a gun can be counted on, m. steady: how far its sights are up, 0 to 1. */
export const sureOf = (id, steady = 0) => { const s = GUNS[id]?.sure ?? 0; return s.length ? s[0] + (s[1] - s[0]) * steady : s; };
/** A grenade thrown by hand, as a ball is: hard and flat. speed: slowest and fastest it leaves his hand, m/s, so how far he can throw it. effort: how much harder he throws for every metre further, m/s. rise: the least and the most he throws it upward, radians, on the level. fuse: seconds from then until it goes off. bounce: how much it springs back; slide: how much of its speed each knock leaves it. */
export const HAND = { blast: 125, radius: 4.8, speed: [5, 21], effort: 0.45, rise: [0.05, 0.4], fuse: 2.3, bounce: 0.24, slide: 0.55 };
const GRAVITY = 9.81, HEAD = 2.2, LIMB = 0.7, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

/** Extra elevation that drops a grenade on something d metres away. most: how high he will aim for that; HIGH is what the raiders do, who can't see where theirs land as well as you can. */
export const HIGH = 0.93, lobFor = (gun, d, most = 0.65) => (GUNS[gun]?.speed ? 0.5 * Math.asin(clamp((GRAVITY * (GUNS[gun].drop ?? 1) * d) / GUNS[gun].speed ** 2, 0, most)) : 0);

/** Spent cases. 0: brass for the handgun. 1: the shotgun's, red with a brass foot. 2: a rifle's, long and drawn in at the neck. */
function caseShape(kind) {
  if (kind === 2) { const g = new THREE.LatheGeometry([[0, -0.031], [0.0062, -0.031], [0.0062, 0.0125], [0.0043, 0.0185], [0.0043, 0.031]].map(([x, y]) => new THREE.Vector2(x, y)), 10), c = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) c.set([0.72, 0.5, 0.2], i); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
  const red = kind === 1, r = red ? 0.0105 : 0.0058, h = red ? 0.062 : 0.021, g = new THREE.CylinderGeometry(r, r, h, 10, red ? 4 : 1), p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.set(red && p.getY(i) > -h * 0.3 ? [0.32, 0.03, 0.022] : [0.72, 0.5, 0.2], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}

/** The cases that lie about, one set for each kind. They are made as large as they are, so `low` is how thick they are, in metres, and lying along x they come to rest on their sides. land(kind, p): called as one first comes down. */
export function createCases(world, land = () => {}) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.38 });
  return [0, 1, 2].map((kind) => createChips({ world, geometries: [caseShape(kind).rotateZ(Math.PI / 2)], material, each: 26, low: kind === 1 ? 0.0105 : 0.006, lies: true, land: (p) => land(kind, p) }));
}

/** Torn turf: a flat lump of earth with the grass still on it. */
function sodShape(seed) {
  const r = rng(seed), g = rockGeometry(seed, { detail: 1, cuts: 6, flat: 0.42 }).toNonIndexed(), p = g.attributes.position, pos = [...p.array], col = []; for (let i = 0; i < p.count; i++) { const k = 0.7 + r() * 0.6; col.push(...(p.getY(i) > 0.16 ? [0.075, 0.082, 0.032] : [0.062, 0.043, 0.028]).map((c) => c * k)); }
  for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 0.75, x = Math.cos(a) * d, z = Math.sin(a) * d, f = r() * 6.283, w = 0.055 + r() * 0.04, h = 0.45 + r() * 0.75, lean = 0.3 + r() * 0.7, dry = r() < 0.3; pos.push(x - Math.cos(f) * w, 0.2, z - Math.sin(f) * w, x + Math.cos(f) * w, 0.2, z + Math.sin(f) * w, x + Math.cos(a) * lean, 0.2 + h, z + Math.sin(a) * lean); col.push(0.04, 0.05, 0.016, 0.04, 0.05, 0.016, ...(dry ? [0.26, 0.22, 0.1] : [0.13, 0.165, 0.045])); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); out.computeVertexNormals(); return out;
}

/** A scrap of sacking, one along: limp, in folds, frayed all round with threads hanging out of it. It is painted as the bags are, weave and dirt and all. */
function ragShape(seed) {
  const r = rng(seed), N = 9, pos = [], idx = [], wide = 0.5 + r() * 0.35, a = r() * 6.3, b = a + 1.2 + r(), f = 7 + r() * 5, tear = Array.from({ length: 40 }, () => r()), eat = (t, k) => 0.5 - 0.17 * tear[(k * 10 + Math.floor(t * 4.99)) % 40] - 0.07 * tear[(k * 10 + 7 + Math.floor(t * 13)) % 40]; // how far it reaches at each place along each of its sides
  const fold = (x, z) => 0.045 * Math.sin((x * Math.cos(a) + z * Math.sin(a)) * f + 2 * z) + 0.03 * Math.sin((x * Math.cos(b) + z * Math.sin(b)) * f * 1.9 + 5 * x) + 0.05;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const u = i / N, v = j / N, x = (u - 0.5) * 2 * (u < 0.5 ? eat(v, 0) : eat(v, 1)), z = (v - 0.5) * 2 * (v < 0.5 ? eat(u, 2) : eat(u, 3)) * wide; pos.push(x, fold(x, z), z); if (i < N && j < N) { const k = j * (N + 1) + i; idx.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2); } }
  for (let n = 0; n < 26; n++) { const s = Math.floor(r() * 4), t = Math.floor(r() * N), k = s === 0 ? t * (N + 1) : s === 1 ? t * (N + 1) + N : s === 2 ? t : N * (N + 1) + t, x = pos[k * 3], y = pos[k * 3 + 1], z = pos[k * 3 + 2], l = 0.06 + r() * 0.12, q = Math.atan2(z, x) + (r() - 0.5) * 1.4, i = pos.length / 3; pos.push(x - Math.sin(q) * 0.006, y, z + Math.cos(q) * 0.006, x + Math.sin(q) * 0.006, y, z - Math.cos(q) * 0.006, x + Math.cos(q) * l, y * 0.4, z + Math.sin(q) * l); idx.push(i, i + 1, i + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('aRest', new THREE.Float32BufferAttribute(pos.map((v, i) => v * 0.25 + (i % 3 === 1 ? seed * 0.7 : 0)), 3)); g.setAttribute('aBake', new THREE.Float32BufferAttribute(Array.from({ length: (pos.length / 3) * 2 }, (_, i) => (i % 2 ? clamp(0.35 + pos[((i - 1) / 2) * 3 + 1] * 6) : 0)), 2)); return g;
}

/** A splinter of wood, one along: split square, tapering, pale where it tore and dark on the bark side. */
function sliverShape(seed) {
  const r = rng(seed), g = new THREE.CylinderGeometry(0.03 + r() * 0.03, 0.09 + r() * 0.06, 2, 4, 3).rotateZ(1.57).toNonIndexed(), p = g.attributes.position, c = new Float32Array(p.count * 3), bend = (r() - 0.5) * 0.25;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), k = 0.7 + 0.5 * (((i * 7) % 5) / 5), bark = p.getY(i) > 0.05; p.setY(i, p.getY(i) + bend * x * x + 0.04 * Math.sin(x * 9 + seed)); c.set((bark ? [0.13, 0.1, 0.075] : [0.6, 0.43, 0.25]).map((v) => v * k), i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}

/**
 * people(): everyone who can be hit: { inst, side, alive, hurt(damage, dir, by) }.
 * field(): the land they are on (assets/field.js), or null. groundAt as for characters. heard(p, by): somebody has blown up a barrel. struck(p, dir, by, who): a shot of somebody's has just hit something at p, or someone. shake(p, k): an explosion at p, k as strong as a grenade. sound: from createSound(), if it is to be heard.
 */
export function createCombat({ renderer, groundAt, field = () => null, people, heard = () => {}, struck = () => {}, shake = () => {}, sound = null, random = Math.random }) {
  const object = new THREE.Group(), world = () => field()?.world, hear = (name, at, how) => sound?.play(name, at, how); object.name = 'combat';
  const fx = createEffects(renderer); object.add(fx.object);
  // One lamp, always present: adding lights mid-game would rebuild every material
  const lamp = new THREE.PointLight(0xffb060, 0, 22, 1.7); object.add(lamp); let glow = 0, fade = 20;
  const shellGeo = new THREE.CapsuleGeometry(0.02, 0.035, 4, 12).rotateX(Math.PI / 2), shellMat = new THREE.MeshStandardMaterial({ color: 0x8a6a34, metalness: 0.7, roughness: 0.4 });
  /** A stone or splinter flying fast enough to hurt whoever is in its way. */
  const bite = (c) => { for (const m of people()) { const at = m.inst.object.position, x = c.p.x - at.x, z = c.p.z - at.z, h = c.p.y - at.y; if (!m.alive || x * x + z * z > 0.12 || h < 0.1 || h > 1.8) continue; bruise(m, clamp(c.s * c.v.length() * 9, 1.5, 9), c.v); return true; } return false; };
  const sample = new THREE.Mesh(shellGeo, shellMat); sample.visible = false; sample.castShadow = sample.receiveShadow = false; object.add(sample); const second = new THREE.Mesh(shellShape('bomb'), shellPaint()); second.visible = false; object.add(second);
  // Bits of stone and spent cases, which bounce about and lie where they stop
  const land = { inside: (x, y, z) => world()?.inside(x, y, z) ?? null }, rubble = rockUniforms(); rubble.uTone.value.setRGB(0.8, 0.76, 0.68); rubble.uMossy.value = 0; rubble.uLayer.value = LAYER.stone; rubble.uTile.value = 1.4;
  /** Sharp-edged, as split stone is, and not worn round like a pebble. */
  const shard = (n) => { const g = pieceGeometry(n, 1).toNonIndexed(); g.deleteAttribute('aFresh'); g.computeVertexNormals(); return g; };
  const chips = createChips({ world: land, geometries: [41, 42, 43].map(shard), material: rockMaterial(rubble), each: 110, bite });
  // Grey, sharp bits off boulders
  const split = rockUniforms(); split.uTone.value.setRGB(0.4, 0.385, 0.36); split.uMossy.value = 0; split.uTile.value = 1.1;
  const grit = createChips({ world: land, geometries: [34, 35, 36, 37].map(shard), material: rockMaterial(split), each: 90, bounce: 0.22, bite });
  const thrown = [];
  // A case rings on stone, and all but vanishes into grass
  const cases = createCases(land, (kind, p) => { const on = under(p.x, p.z, p.y); hear(kind === 1 ? 'hull' : 'brass', p, { vol: on === 'stone' ? 1 : on === 'dirt' ? 0.55 : 0.28 }); });
  // What grenades throw out of the ground: stones, clods, crumbs of earth and torn turf
  const stony = rockUniforms(), earthy = rockUniforms(); earthy.uTone.value.setRGB(0.3, 0.29, 0.28); earthy.uMossy.value = 0; earthy.uLayer.value = LAYER.soil; earthy.uTile.value = 2.1; stony.uTile.value = 1.1; stony.uMossy.value = 0; stony.uTone.value.setRGB(0.5, 0.47, 0.42);
  const lumps = (seeds, o) => seeds.map((n) => { const g = rockGeometry(n, o), p = g.attributes.position, r = rng(n), wide = [0.75 + r() * 0.6, 0.65 + r() * 0.4, 0.7 + r() * 0.6]; for (let i = 0; i < p.count; i++) { const k = 0.8 + r() * 0.36; p.setXYZ(i, p.getX(i) * wide[0] * k, p.getY(i) * wide[1] * k, p.getZ(i) * wide[2] * k); } const flat = g.toNonIndexed(); flat.computeVertexNormals(); return flat; }), dirt = rockMaterial(earthy), soft = { world: land, bounce: 0.06, slide: 0.42 }, dug = {
    stones: createChips({ ...soft, geometries: lumps([41, 42, 43], { detail: 1, cuts: 10 }), material: rockMaterial(stony), each: 220, bounce: 0.2, slide: 0.55, bite }), clods: createChips({ ...soft, geometries: lumps([51, 52, 53], { detail: 1, cuts: 6, flat: 0.8 }), material: dirt, each: 260 }),
    crumbs: createChips({ ...soft, geometries: lumps([61, 62], { detail: 0, cuts: 5, flat: 0.8 }), material: dirt, each: 800 }), sods: createChips({ ...soft, geometries: [71, 72].map(sodShape), material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), each: 70 }),
  }, slivers = createChips({ ...soft, geometries: [91, 92, 93].map(sliverShape), material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), each: 90, bounce: 0.12, bite }),
    // What a sandbag leaves: a scrap of it here and there, and its sand, in crumbs and lying on the ground
    rags = createChips({ ...soft, geometries: [101, 102, 103].map(ragShape), material: weathered(wearControls(0.3, 0.75), { color: 0x857a62, roughness: 0.97, underMetal: 0, under: 0x6d5f44, chips: 0, fabric: 1, scale: 0.7, side: THREE.DoubleSide }), each: 16, slide: 0.3, drag: 1.8, low: 0.02, lies: true }), sandy = rockUniforms(), spills = createSpills({ ground: (x, z) => groundAt(x, z), dry: (x, z) => !((field()?.waterAt(x, z) ?? -Infinity) > groundAt(x, z)) }), sand = createChips({ ...soft, geometries: lumps([63, 64], { detail: 0, cuts: 5, flat: 0.7 }), material: rockMaterial(Object.assign(sandy, { uLayer: { value: LAYER.dirt }, uTile: { value: 2.4 }, uMossy: { value: 0 }, uTone: { value: new THREE.Color().setRGB(1.7, 1.42, 1.05) } })), each: 1100, slide: 0.3, low: 0.2 }), loose = [chips, grit, slivers, rags, sand, ...cases, ...Object.values(dug)];
  object.add(chips.object, grit.object, slivers.object, rags.object, sand.object, spills.mesh, ...cases.map((c) => c.object), ...Object.values(dug).map((c) => c.object));
  const grenades = [], rolled = new THREE.Quaternion(), Z = V(0, 0, 1), jolt = { size: 0, t: 0 };
  const rnd = (a = 1) => (random() * 2 - 1) * a, puff = (n) => V(rnd(), rnd(), rnd()).multiplyScalar(n);
  const flashAt = (p, power, rate) => { if (power < glow) return; lamp.position.copy(p); glow = power; fade = rate; };
  const scatterChips = (p, v, n, size = 0.05, of = chips) => { for (let i = 0; i < n; i++) of.add(p.clone().add(puff(0.12)), v.clone().multiplyScalar(0.4 + random() * 0.9).add(puff(1.6)), size * (0.35 + random() ** 2 * 1.3)); };
  /** What is underfoot at a point, near the height y. */
  function under(x, z, y) { const f = field(); if (!f) return 'stone'; const bare = f.groundAt(x, z), top = f.groundAt(x, z, y + 0.3); return f.waterAt(x, z) > top + 0.02 ? 'water' : top - bare > 0.05 ? 'stone' : f.dirtAt(x, z) > 0.5 ? 'dirt' : 'grass'; }
  let leak = 0; const leakAt = V(), left = []; // left: places something heavy has just gone from, and whatever small lay on it is to drop
  /** What stone, wood and walls do as they come apart. */
  const breaking = {
    dust: (p, size, kind) => fx.dust(p, size, kind === 'wood' ? [0.36, 0.29, 0.2] : kind === 'sand' ? [0.4, 0.33, 0.23] : undefined), chips: (p, v, n, kind) => (kind === 'stone' ? scatterChips(p, v, n, 0.06) : scatterChips(p, v, n, 0.085, grit)), gone: (solid) => { fx.marks.drop(solid.stone ?? solid); const { p, half } = solid; left.push(p ? [p.clone(), half.length() + 0.1] : [V(solid.x, (solid.low + solid.top) / 2, solid.z), Math.hypot(solid.reach, (solid.top - solid.low) / 2) + 0.1]); },
    // Out of a sandbag, burst or leaking. size: how far across it lies on the ground, m, or 0 for no more than crumbs. rag: how likely a scrap of the bag is
    spill: (p, v, { crumbs = 0, size = 0, rag = 0 }) => {
      for (let i = 0; i < crumbs; i++) sand.add(p.clone().add(puff(0.1)), v.clone().multiplyScalar(0.3 + random() * 0.8).add(puff(1)), 0.007 + random() ** 3 * 0.034); if (random() < rag) rags.add(p.clone().add(puff(0.14)), v.clone().multiplyScalar(0.5 + random() * 0.9).add(puff(1.2)).add(V(0, 1, 0)), 0.2 + random() * 0.16);
      if (size) { const far = 0.12 + random() * 0.3, x = p.x + v.x * far + rnd(0.12), z = p.z + v.z * far + rnd(0.12); spills.add(x, z, size, { dx: v.x, dz: v.z, thick: 0.05 * size, wait: 0.15 + far * 0.6 + Math.max(0, p.y - groundAt(x, z)) * 0.25 }); }
    },
    splinters: (p, v, n) => { for (let i = 0; i < n; i++) slivers.add(p.clone().add(puff(0.12)), v.clone().multiplyScalar(0.5 + random() * 0.8).add(puff(2.4)), 0.03 + random() ** 2 * 0.13); },
    land: (p, soft, k, kind) => { if (soft) fx.leaves(p, 4 + 8 * k, kind); else fx.dust(p.clone().setY(p.y + 0.08), 0.35 + 0.6 * k, [0.24, 0.19, 0.13]); },
    crack: (p, size) => hear('stone-break', p, { vol: clamp(0.35 + 0.6 * size, 0.35, 1.1), delay: 0.03 }), // A stone landing: a thump on earth, a knock on other stone, deeper the bigger it is. The slightest are left out: a heap settling would only tick
    knock: (p, k, soft = false, big = 0.5) => { if (k > (soft ? 0.13 : 0.2)) hear(soft ? 'stone-thud' : 'stone-knock', p, { vol: 0.15 + 0.85 * k, pitch: 1.2 - 0.35 * big }); },
    crumble: (p, k) => hear('stone-crumble', p, { vol: 0.35 + 0.65 * k, delay: 0.02 }), fall: (p, n) => hear('collapse', p, { vol: clamp(0.35 + n / 70, 0.4, 1), delay: 0.18 }),
    snap: (p, k) => hear('tree-snap', p, { vol: k, delay: 0.05 }),
    thud: (p, k) => { hear('tree-land', p, { vol: 0.35 + 0.65 * k }); if (k > jolt.size) { jolt.size = 0.45 * k; jolt.at = p; jolt.t = 0; } },
    // Vehicles (vehicles.js). One that blows up spares nobody either, least of all those still in it; a tank full of fuel goes up in a ball of fire, and leaves the road burning
    pall: (p, size, gray) => fx.pall(p, size, gray), road: (p, v, k) => fx.road(p, v, k), brakes: (p) => hear('brakes', p), hiss: (p) => hear('hiss', p),
    up: (v, p, by) => {
      const big = v.kind === 'fuel', inside = v.men.filter((m) => m.alive); v.men.length = 0; for (const free of v.slain) free(); v.slain.length = 0; explode(p, { harm: big ? 330 : 150, radius: big ? 11 : 5.2, power: big ? 4 : 1.4, by, fuel: true }); for (const m of inside) if (m.alive) { m.hurt(500, m.inst.core().sub(p).normalize(), by, 0.8, { by: 'fuel' }); wreck(m, 0.7, p, 1.2, true); }
      if (big) { hear('tank-blast', p); for (const [t, y, size] of [[0.05, 1.2, 2.5], [0.2, 4, 2.2], [0.42, 7.6, 1.8]]) later.push({ t, f: () => fx.burst(p.clone().add(V(rnd(1), y, rnd(1))), groundAt(p.x, p.z), { fuel: true, size }) }); for (let i = 0; i < 9; i++) spill(p, random() * 6.283, 2 + random() * 3.6, by, 5); } for (let i = 0; i < (big ? 10 : 4); i++) later.push({ t: 0.15 + i * 0.12, f: () => fx.pall(p.clone().add(V(rnd(1.2), 0.6 + i * 0.25, rnd(1.2))), big ? 2.1 : 1.3) }); if (by) heard(p, by);
    },
    // Barrels. One going up spares nobody, whoever set it off
    fuel: (p, by) => { explode(p, { harm: 140, radius: 4.8, power: 1.5, by, fuel: true }); if (by) heard(p, by); }, flame: (p, v, size) => fx.flame(p, v, size), smoulder: (p) => fx.smoulder([p]), leak: (p, v, floor) => { fx.leak(p, v, floor); leak = 0.3; leakAt.copy(p); }, clang: (p, k) => { if (k > 0.06) hear('drum-knock', p, { vol: 0.2 + 0.8 * k }); if (k > 0.3) { fx.sparks(p, UP, 5 * k, 3.5); fx.dust(p, 0.3 * k + 0.1, [0.24, 0.19, 0.13]); } },
  };

  /** First thing along a ray: ground, boulder or person. dir is a unit vector. through: the thin stuff of a roof doesn't count. */
  function trace(from, dir, far, { skip = null, side = null, extra = 0, bodies = true, through = false, but = skip?.car ?? null } = {}) {
    let t = far, what = null, who = null, part = null, deep = null, solid = null; const normal = V(0, 1, 0);
    const w = world()?.ray(from, dir, t, through, but); if (w) { t = w.t; what = 'rock'; solid = w.s; normal.set(w.nx, w.ny, w.nz); }
    if (bodies) for (const m of people()) {
      if (m === skip || !m.alive || m.side === side) continue;
      const h = m.inst.hit(from, dir, t, extra); if (h) { t = h.t; what = 'body'; who = m; part = h.part; deep = h.deep; solid = null; normal.copy(dir).negate(); }
    }
    // Walk the ground until it is above the ray, then close in on the spot
    const under = (s) => from.y + dir.y * s - groundAt(from.x + dir.x * s, from.z + dir.z * s);
    for (let s = 0.3, was = 0; s < t + 0.5; was = s, s += 0.45) if (under(Math.min(s, t)) < 0) {
      let a = was, b = Math.min(s, t); for (let i = 0; i < 7; i++) { const mid = (a + b) / 2; if (under(mid) < 0) b = mid; else a = mid; }
      t = b; what = 'ground'; who = solid = null; const x = from.x + dir.x * t, z = from.z + dir.z * t, e = 0.15; normal.set(groundAt(x - e, z) - groundAt(x + e, z), 2 * e, groundAt(x, z - e) - groundAt(x, z + e)).normalize(); break;
    }
    return { t, what, who, part, deep, solid, normal, point: from.clone().addScaledVector(dir, t) };
  }
  const clear = (a, b, skip, through = false) => { const d = b.clone().sub(a), n = d.length(); return !trace(a, d.multiplyScalar(1 / n), n - 0.3, { skip, bodies: false, through }).what; };

  /** Where a path that ends on the bed goes into the water, if it does. */
  function wetAt(from, dir, hit) {
    if (hit.what !== 'ground') return hit; const level = field()?.waterAt(hit.point.x, hit.point.z) ?? -Infinity; if (!(level > hit.point.y + 0.03) || dir.y > -1e-3) return hit;
    const t = (level - from.y) / dir.y; return t > 0 && t < hit.t ? { ...hit, what: 'water', t, normal: UP.clone(), point: from.clone().addScaledVector(dir, t) } : hit;
  }
  /** A round arriving. */
  function strike({ what, point, normal, solid, who, part }, dir, damage, thin, man) {
    const stone = solid?.stone, drum = solid?.barrel, kind = what === 'rock' ? (stone ? 'stone' : drum || solid.metal ? 'metal' : solid.wood ? 'wood' : solid.soil ? 'ground' : 'rock') : what;
    if (solid && !solid.there) return; // already gone from under it
    const car = solid?.car;
    if (man) struck(point, dir, man, who ?? null);
    if (who?.side !== 'player') hear(HIT[kind] ?? 'hit-dirt', point, { vol: thin < 1 ? 0.75 : 1 }); // his own shield is heard instead
    if (drum) { const { barrels } = field(), at = barrels.face(drum, point, dir); if (at) ({ point, normal } = at); fx.strike(kind, point, normal, dir, { solid, thin }); return barrels.pierce(drum, point, normal, damage, man); }
    fx.strike(kind, point, normal, dir, { solid: stone ?? solid ?? null, thin, flesh: !!who && !(who.shield > 0), head: part === 'head', far: man?.inst.core().distanceTo(point) ?? 0 });
    if (kind === 'water') field().water.ring(point.x, point.z, 0.35 + 0.35 * thin);
    if (kind === 'stone' || kind === 'rock') scatterChips(point.clone().addScaledVector(normal, 0.03), normal.clone().multiplyScalar(2.6).sub(dir), thin < 0.8 ? 1 : 3, 0.022, kind === 'rock' ? grit : chips);
    if (car) return field().vehicles.pierce(car, solid.what, point, normal, damage, man); if (stone) field().ruins.chip(stone, point, dir, damage); else if (solid?.sack) field().heavy.chip(solid, point, dir, damage); else if (solid?.board) field().boards.chip(solid.board, point, dir, damage); else if (kind === 'wood') field().timber.chop(solid, point, dir, damage);
  }

  /** The old jeep: three recordings of its engine, each at its own speed (`RPM`), of which the two nearest are heard, and over them everything that rattles. It never runs quite evenly. */
  const RPM = [['jeep-idle', 820], ['jeep-pull', 1550], ['jeep-rev', 2650]]; let limp = 0;
  function motor({ at, old: { revs, work, shakes } }) {
    limp += (Math.random() - 0.5) * 0.02 - limp * 0.06; const rpm = lerp(760, 2850, revs) * (1 + limp), k = rpm < RPM[1][1] ? clamp((rpm - RPM[0][1]) / (RPM[1][1] - RPM[0][1])) : 1 + clamp((rpm - RPM[1][1]) / (RPM[2][1] - RPM[1][1])), loud = 0.55 + 0.3 * work + 0.2 * revs;
    RPM.forEach(([name, own], i) => sound.hum(name, loud * Math.sqrt(clamp(1 - Math.abs(k - i))), at, rpm / own)); sound.hum('jeep-rattle', shakes, at, 0.94 + 0.12 * shakes);
  }
  const HIT = { stone: 'hit-stone', rock: 'hit-stone', metal: 'hit-metal', wood: 'hit-wood', water: 'hit-water', body: 'hit-body' }, SHOT = { handgun: 'pistol', rifle: 'rifle', sniper: 'magnum', mk14: 'heavy', m249: 'saw', makarov: 'makarov', ak: 'ak', svd: 'heavy', rpk: 'rpk', shotgun: 'shotgun', launcher: 'launcher', rocket: 'rocket' };
  /**
   * Fires whatever `man` is holding at a point. shaky: extra spread (radians). weak: damage multiplier.
   * The barrel has to be more or less on target already; this only takes out the last few degrees.
   */
  function fire(man, target, { shaky = 0, weak = 1, haze = 1 } = {}) {
    const gun = GUNS[man.inst.weapon]; if (!gun) return false;
    const { pos, dir } = man.inst.fire(), to = target.clone().sub(pos), far = to.length(), mine = man.side === 'player';
    to.normalize(); if (gun.speed) { const lob = lobFor(man.inst.weapon, Math.hypot(to.x, to.z) * far, mine ? undefined : HIGH), flat = Math.hypot(to.x, to.z) || 1e-6, a = Math.atan2(to.y, flat) + lob; to.set((to.x / flat) * Math.cos(a), Math.sin(a), (to.z / flat) * Math.cos(a)); }
    const off = dir.angleTo(to); if (off > 0.14 && far > 1.5) to.lerp(dir, 1 - 0.14 / off).normalize();
    const from = mine ? null : pos; hear(SHOT[man.inst.weapon], from); if (gun.pellets > 1) hear('pump', from, { delay: 0.32 }); if (gun.bolt) hear('bolt', from, { delay: 0.4 }); if (gun.speed) hear('chamber', from, { delay: gun.trail ? 1.35 : 0.16 });
    const f = gun.flash; flashAt(pos.clone().addScaledVector(dir, 0.3), (scoped(man.inst.weapon) && !mine ? 4 : 10) * f, 38); // a sniper's flash is seen, but doesn't light up the trees round him
    const hot = barrels.get(man) ?? { heat: 0, wait: 0 }; hot.heat = Math.min(1.6, hot.heat + (gun.burst || gun.auto ? 0.4 : 0.9)); hot.gun = man.inst.weapon; hot.haze = haze; barrels.set(man, hot);
    fx.muzzle(pos, dir, f, haze * (mine ? 1 - 0.4 * clamp(hot.heat - 0.6) : 1), gun.burst || gun.auto ? 0.5 : 1, mine ? V().crossVectors(dir, UP).normalize().multiplyScalar(1.5).addScaledVector(UP, 0.35) : undefined); // his own drifts off to the right, and thins as he keeps firing
    if (gun.brake) for (const s of [-1, 1]) fx.muzzle(pos.clone().addScaledVector(dir, -0.05), V().crossVectors(dir, UP).normalize().multiplyScalar(s).addScaledVector(dir, -0.35).normalize(), f * 0.55, haze * 0.5, 0.5); // out of both sides of the brake, and back
    if (gun.casing) { const side = V().crossVectors(dir, UP).normalize(); thrown.push({ wait: gun.casing.wait, kind: gun.casing.kind, size: gun.casing.size ?? 1, p: pos.clone().addScaledVector(dir, -gun.casing.back).addScaledVector(side, 0.03), v: side.multiplyScalar(1.7 + random() * 0.8).addScaledVector(UP, 1.5 + random() * 0.8).addScaledVector(dir, -0.3 + rnd(0.3)) }); }
    if (gun.speed) {
      if (gun.trail === 'rocket') { const rear = pos.clone().addScaledVector(dir, -0.94); fx.backblast(rear, dir.clone().negate(), groundAt(rear.x, rear.z)); }
      send(man, pos, scatter(to, gun.spread + shaky).multiplyScalar(gun.speed), gun, weak); return true;
    }
    volley(man, pos, to, gun, man.inst.weapon, { shaky, weak, haze }); return true;
  }
  /** A little to one side or another of the way it was meant to go. n: how much, radians. */
  const scatter = (to, n) => { const r = n * Math.sqrt(-2 * Math.log(1 - random() * 0.98)) * 0.75, a = random() * 6.283, x = V().crossVectors(to, UP).normalize(), y = V().crossVectors(x, to); return to.clone().addScaledVector(x, Math.cos(a) * r).addScaledVector(y, Math.sin(a) * r).normalize(); };
  /** What comes out of a barrel at pos, going `to`, and whom it hits. id: which gun, for whoever keeps score. */
  function volley(man, pos, to, gun, id, { shaky = 0, weak = 1, haze = 1 } = {}) {
    const hits = new Map(); let past = man.side === 'player' || !sound; // whether one has gone by his head already
    for (let i = 0; i < gun.pellets; i++) {
      const d = scatter(to, gun.spread + shaky), hit = wetAt(pos, d, trace(pos, d, gun.range, { skip: man, side: man.side })), power = clamp(1.35 - hit.t / gun.range);
      const thin = gun.pellets > 1 ? 0.55 : 1, hurts = gun.damage * power * weak;
      fx.shot(pos, d, hit.t, { thin, hot: man.side === 'player' ? [7.5, 4.4, 1.8] : [8.5, 3.2, 1.3], smoke: (gun.pellets > 1 ? 0.022 : 0.06) * haze, speed: gun.fast, hit: hit.what ? () => strike(hit, d, hurts, thin, man) : null });
      if (!past) { const by = sound.ear.clone().sub(pos), along = by.dot(d); if (along > 3 && along < hit.t && by.addScaledVector(d, -along).length() < 1.7) { past = true; hear('whizz', pos.clone().addScaledVector(d, along), { delay: Math.max(0, along / (gun.fast ?? 210) - 0.06) }); } }
      if (hit.who) { const h = hits.get(hit.who) ?? { hit, sum: 0, part: null }; const part = gun.pierce ? hit.deep : hit.part; h.sum += gun.damage * power * weak * (part === 'head' ? HEAD : part === 'limb' ? LIMB : 1); h.part = h.part === 'head' ? 'head' : part; hits.set(hit.who, h); }
    }
    for (const [who, { sum, part, hit }] of hits) if (who.alive) who.hurt(sum, to, man, 0, { by: 'shot', gun: id, part, far: hit.t });
  }
  /** One round from a gun that is fixed to something. man: who is at it. pos, dir: the end of its barrel, and where that points. gun: as in GUNS, with `sounds`, the name of what it sounds like. */
  function mounted(man, pos, dir, gun, { weak = 1, shaky = 0, haze = 1 } = {}) {
    hear(gun.sounds, pos, { vol: gun.loud ?? 1 }); flashAt(pos.clone().addScaledVector(dir, 0.3), 11 * gun.flash, 38); fx.muzzle(pos, dir, gun.flash, 0.7 * haze, 0.6); const side = V().crossVectors(dir, UP).normalize(); thrown.push({ wait: 0.02, kind: 2, size: 1.05, p: pos.clone().addScaledVector(dir, -gun.casing.back).addScaledVector(side, 0.06), v: side.multiplyScalar(1.5 + random() * 0.8).addScaledVector(UP, 0.5 + random() * 0.6) });
    volley(man, pos, dir, gun, 'mounted', { weak, shaky, haze });
  }

  /** Smoke still coming out of barrels that have just been fired: who, and { heat, gun, haze, wait }. */
  const barrels = new Map(), end = V(), still = V();
  function cool(dt, eye) {
    for (const [m, o] of barrels) {
      if ((o.heat -= dt * 0.62) <= 0 || m.inst.weapon !== o.gun || !m.alive) { barrels.delete(m); continue; }
      if ((o.wait -= dt) > 0) continue; o.wait = 0.055 + random() * 0.03; m.inst.muzzle(end); if (end.distanceTo(eye) > 30) continue; const { vel } = m.inst.gait; fx.wisp(end, still.set(vel.x * 0.35, 0, vel.y * 0.35), Math.min(1, o.heat) * o.haze);
    }
  }

  /** Where a grenade is going, for those it is coming at: { path: points a twentieth of a second apart, land: where it comes down }. */
  function foresee(from, v0, { drop = 1, life = 2.5 } = {}) {
    const p = from.clone(), v = v0.clone(), path = [p.clone()], steps = Math.min(280, Math.round(life * 20)); let i = 0;
    for (; i < steps; i++) {
      const was = p.clone(); v.y -= GRAVITY * drop * 0.05; p.addScaledVector(v, 0.05); const d = p.clone().sub(was), len = d.length(), hit = trace(was, d.multiplyScalar(1 / len), len, { bodies: false });
      if (hit.what) { path.push(hit.point.clone()); break; } path.push(p.clone());
    }
    return { path, land: path.at(-1), lands: i * 0.05 };
  }
  /** Something that flies and bursts where it strikes. */
  function send(by, from, v, gun, weak = 1) {
    const mesh = gun.looks ? shellMesh(gun.looks) : new THREE.Mesh(shellGeo, shellMat); mesh.castShadow = true; mesh.position.copy(from); object.add(mesh);
    const g = { mesh, p: from.clone(), v, by, gun, weak, t: 0, left: 0, ...foresee(from, v, gun) }; grenades.push(g); return g;
  }
  /** A round from one of the HEAVY, out of its barrel at `from` with velocity v. Says where it will come down and when: { land, lands (s) }. */
  function shell(by, from, v, gun, { weak = 1, name = 'shell' } = {}) {
    const dir = v.clone().normalize(), f = gun.flash; flashAt(from.clone().addScaledVector(dir, 0.4), 24 * f, 24); fx.muzzle(from, dir, f, 1, 1.4); hear(name, from); jolt.size = Math.max(jolt.size, 0.3 * f); jolt.at = from.clone(); jolt.t = 0;
    const floor = groundAt(from.x, from.z); if (f > 2) for (let i = 0; i < 9; i++) { const a = random() * 6.283, d = 0.7 + random() * 1.8, x = from.x + Math.cos(a) * d, z = from.z + Math.sin(a) * d; fx.scuff(V(x, groundAt(x, z), z), 2.6); } else fx.scuff(V(from.x, floor, from.z), 1.4);
    return send(by, from, v, gun, weak);
  }
  /** A grenade going off on open ground at p, high above it: the hole, what comes out of it, and what is left lying and smoking. v: how it was flying. wide: how much bigger than a grenade's. */
  function crater(f, p, high, v, wide = 1) {
    const k = 1 - smooth(0.2, 1.1, high), r = (0.82 + random() * 0.3) * (0.75 + 0.25 * k) * wide, run = Math.hypot(v.x, v.z) || 1, turfy = 1 - f.dirtAt(p.x, p.z), at = (a, d) => V(p.x + Math.cos(a) * d, 0, p.z + Math.sin(a) * d), any = () => random() * 6.283, R = (a, b) => a + (b - a) * random();
    for (const c of loose) c.stir(p, r * 1.1); fx.marks.lift(p, r * 1.7); spills.lift(p, r);
    const { print, dug: hole, stones } = f.crater(p.x, p.z, { r, deep: k > 0.15 ? Math.min(0.5, (0.27 + random() * 0.09) * wide) * k : 0, heading: [v.x / run, v.z / run] }), down = (q, up = 0) => q.setY(groundAt(q.x, q.z) + up);
    const fling = (what, n, size, hard) => { for (let i = 0; i < n; i++) { const a = any(), out = R(0.5, 3.6) * hard; what.add(down(at(a, r * R(0.1, 0.7)), 0.12), V(Math.cos(a) * out, R(2.2, 5.6) * Math.sqrt(hard), Math.sin(a) * out), size()); } };
    for (const s of stones) { const x = s.at.x - p.x, z = s.at.z - p.z, d = Math.hypot(x, z) || 1; for (let i = 0; i < 3; i++) dug.stones.add(s.at.clone().add(V(rnd(0.1), 0.15, rnd(0.1))), V((x / d) * R(1, 4), R(2.5, 5), (z / d) * R(1, 4)), s.size * R(0.3, 0.6)); }
    if (hole) {
      fling(dug.stones, 20, () => 0.022 + random() ** 2.3 * 0.095, 1.15); fling(dug.clods, 24, () => 0.025 + random() ** 2 * 0.075, 1); fling(dug.sods, Math.round(9 * turfy), () => R(0.05, 0.11), 0.85);
    }
    f.soon(() => { // once the hole is there
      if (hole) {
        // Lying where it fell: thick along the lip, thinning outward along the rays
        const lay = (what, n, size, sunk, near, far) => { for (let i = 0; i < n; i++) for (let go = 0; go < 6; go++) { const q = at(any(), r * (near + (far - near) * random() ** 1.7)), [, earth] = print(q.x, q.z); if (random() > earth + 0.3) continue; const s = size(); if (f.waterAt(q.x, q.z) > groundAt(q.x, q.z)) break; what.lay(down(q, s * sunk), s); break; } };
        lay(dug.clods, 26, () => 0.03 + random() ** 1.8 * 0.085, 0.12, 0.88, 1.9); lay(dug.stones, 16, () => 0.025 + random() ** 2.2 * 0.115, 0.05, 0.3, 3.2); lay(dug.crumbs, 150, () => 0.009 + random() ** 2.2 * 0.026, 0.2, 0.15, 3.6);
      }
      // Scorched by bits that came down burning, and pitted by splinters
      const mark = (n, near, far, size, kind, color) => { for (let i = 0; i < n; i++) { const q = down(at(any(), r * R(near, far))), e = 0.12; if (f.waterAt(q.x, q.z) > q.y) continue; fx.marks.add(q, V(groundAt(q.x - e, q.z) - groundAt(q.x + e, q.z), 2 * e, groundAt(q.x, q.z - e) - groundAt(q.x, q.z + e)).normalize(), size(), kind, color); } };
      mark(4 + Math.floor(random() * 3), 1.7, 3.9, () => R(0.16, 0.5), 4, [0.05, 0.045, 0.04]); mark(6, 1.6, 4.2, () => R(0.08, 0.2), 6, [0.13, 0.095, 0.062]);
      fx.smoulder(Array.from({ length: 5 }, () => down(at(any(), r * R(0.15, 1.35)))));
    });
  }
  /** How a grenade thrown by hand from one point at another would go: { v (how it leaves the hand), path (points along the way), land (where it ends up) }. */
  function arc(man, from, target, { fuse = HAND.fuse, fast = HAND.speed[1], lift: least = 0 } = {}) {
    const [slow] = HAND.speed, { effort, rise } = HAND, dx = target.x - from.x, dz = target.z - from.z, flat = Math.hypot(dx, dz) || 1e-3, dy = target.y - from.y, up = Math.atan2(dy, flat);
    // As flat as gets it there at that speed, and never at a slope it could not get up. Close by, or thrown over something (least), the way up is settled first and he throws no harder than it takes
    let much = clamp(slow + 3 + effort * flat, slow, fast); const v2 = much * much, root = v2 * v2 - GRAVITY * (GRAVITY * flat * flat + 2 * dy * v2);
    const need = Math.max(root > 0 ? Math.atan2(v2 - Math.sqrt(root), GRAVITY * flat) : rise[1], up + 0.04), a = clamp(Math.max(need, rise[0], least), -1, 1.25);
    if (a > need) much = clamp(Math.sqrt((GRAVITY * flat * flat) / (2 * Math.cos(a) ** 2 * Math.max(flat * Math.tan(a) - dy, 0.05))), slow * 0.6, fast);
    const v = V((dx / flat) * Math.cos(a), Math.sin(a), (dz / flat) * Math.cos(a)).multiplyScalar(much), o = { p: from.clone(), v: v.clone(), by: man, still: false, wet: false }, path = [o.p.clone()];
    for (let i = 1; i < fuse * 60 && !o.still; i++) { tumble(o, 1 / 60); if (i % 3 === 0) path.push(o.p.clone()); } path.push(o.p.clone()); return { v, path, land: path.at(-1) };
  }
  /** Throws a grenade by hand from a point at another, as near to it as he can. weak: damage multiplier. fuse: seconds until it goes off. fast: the hardest he can throw, m/s. lift: the least angle to throw it up at. It knows where it will end up, for those who have to get away from it. */
  function lob(man, from, target, { weak = 1, fuse = HAND.fuse, fast, lift } = {}) {
    const mesh = fragMesh(); mesh.position.copy(from); object.add(mesh);
    grenades.push({ mesh, p: from.clone(), by: man, gun: HAND, weak, fuse, t: 0, left: 0, turn: V(rnd(), rnd(), rnd()).normalize(), spin: 9 + random() * 6, wet: false, still: false, ...arc(man, from, target, { fuse, fast, lift }) });
  }
  /** Moves a thrown grenade on: it flies, bounces, rolls and lies still, and sinks in water. knock(speed, what, p): called when it hits something. */
  function tumble(g, dt, knock = null) {
    if (g.still) return; const was = g.p.clone(), level = field()?.waterAt(g.p.x, g.p.z) ?? -Infinity, under = g.p.y < level && groundAt(g.p.x, g.p.z) < level; g.v.y -= (under ? 0.55 : 1) * GRAVITY * dt; if (under) g.v.multiplyScalar(Math.exp(-5 * dt));
    if (under && !g.wet) { g.wet = true; knock?.(Math.abs(g.v.y), 'water', V(g.p.x, level, g.p.z)); }
    g.p.addScaledVector(g.v, dt); const d = g.p.clone().sub(was), len = d.length(); if (len < 1e-6) return;
    const hit = trace(was, d.multiplyScalar(1 / len), len + FRAG, { skip: g.by, side: g.by.side, extra: 0.03, bodies: !!knock }); if (!hit.what) return;
    const into = g.v.dot(hit.normal), body = hit.what === 'body'; g.p.copy(was).addScaledVector(d, Math.max(0, hit.t - FRAG)); if (hit.what === 'ground') g.p.y = Math.max(g.p.y, groundAt(g.p.x, g.p.z) + FRAG * 0.9);
    if (into < 0) { g.v.addScaledVector(hit.normal, -into * (1 + (into < -1 ? (body ? 0.05 : HAND.bounce) : 0))); g.v.multiplyScalar(body ? 0.4 : into < -1 ? HAND.slide : Math.exp(-3.2 * dt)); if (into < -0.8) knock?.(-into, hit.solid?.barrel || hit.solid?.metal ? 'metal' : hit.what, g.p); }
    if (hit.normal.y > 0.86 && g.v.length() < 0.35) { g.still = true; g.v.set(0, 0, 0); }
  }
  /** The sound of one landing: a clunk on stone, next to nothing in grass. */
  function clunk(speed, what, p, pitch = 1) {
    const k = clamp(speed / 7), on = what === 'ground' ? under(p.x, p.z, p.y) : what;
    if (on === 'water') { hear('hit-water', p, { vol: 0.4 + 0.3 * k }); fx.spout(p, 0.45 + 0.4 * k); field().water.ring(p.x, p.z, 0.7); } else if (k > 0.12) hear(on === 'grass' || on === 'dirt' ? 'frag-soft' : 'frag-knock', p, { vol: 0.25 + 0.75 * k, pitch });
  }
  const burst = ({ p, by, gun, weak, v }, hit) => explode(p, { harm: gun.blast * weak, radius: gun.radius, power: gun.power, steel: gun.steel, by, v, hit });
  /**
   * Any explosion. It throws fire and earth, digs a hole, breaks boulders, trees and walls, and hurts whoever it can reach.
   * harm: damage right beside it. radius: how far that reaches, m. power: how much it breaks, 1 for a grenade. by: whoever set it off, whose own side is spared
   * unless it is fuel, which also burns on the ground for a while.
   * v: which way it was going. hit: what it went off against, from trace(), if anything.
   */
  function explode(p, { harm = 130, radius = 4.8, power = 1, steel = 1, by = null, v = V(0, -1, 0), hit = null, fuel = false } = {}) {
    const f = field(), k = Math.cbrt(power), floor = groundAt(p.x, p.z), level = f?.waterAt(p.x, p.z) ?? -Infinity, wet = level > floor + 0.05, stone = hit?.what === 'rock' && !hit.solid.wood && !hit.solid.barrel && !hit.solid.metal && !hit.solid.soil, base = Math.max(floor, wet ? level : -Infinity), low = p.y - base < 1.4 * k;
    flashAt(p.clone().setY(Math.max(p.y, floor + 0.5)), 95 * k, 9); fx.burst(p, base, { wet: wet && low, stony: stone, fuel, size: k }); air.blast(p); hear(wet && low ? 'water-blast' : fuel ? 'fuel-blast' : 'blast', p); if (low && !wet) hear('rubble', p, { delay: 0.4 }); jolt.size = Math.max(jolt.size, k); jolt.at = p.clone(); jolt.t = 0;
    shake(p, k);
    // People first: whatever they are behind takes it for them, even if it is the last thing it does
    for (const m of people()) {
      if (!m.alive) m.inst.shove?.(p, k); else if (by && !fuel && m.side === by.side && m !== by) continue;
      const c = m.inst.core(), d = c.distanceTo(p), near = 1 - d / radius; if (near < 0 || (!m.ride && !m.car && !clear(p.clone().setY(Math.max(p.y, floor + 0.3)), c, null, true))) continue; // (a truck's boards are no shelter)
      if (m.alive) m.hurt(harm * (m === by ? 0.5 : 1) * (1 - smooth(0.8, radius, d)), c.sub(p).normalize(), by, near, { by: fuel ? 'fuel' : 'blast' }); wreck(m, near, p, k, fuel);
    }
    if (wet && low) { for (let i = 0; i < 4; i++) f.water.ring(p.x + rnd(0.5), p.z + rnd(0.5), 1.5); for (let i = 0; i < 7; i++) { const a = random() * 6.283, d = 0.5 + random() * 2.2; drips.push({ t: 0.7 + random() * 1.3, x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d }); } }
    if (stone) scatterChips(p, hit.normal.clone().multiplyScalar(5), 14, 0.06, hit.solid.stone ? chips : grit); if (!f) return;
    const broke = f.blast(p, { power, steel, hit, by }), high = (p.y - floor) / k; if (low && !wet) f.soon(() => crater(f, p, high, v, k));
    for (const { at, size } of broke) for (const c of loose) c.unsettle(at, size * 1.5 + 0.6);
    if (fuel) for (let i = 0, from = random() * 6.283; i < 5; i++) spill(p, from + i * 1.257 + rnd(0.4), 0.3 + random() * 1.9, by);
    // Soot on whatever stone is still standing round about
    for (let i = 0; i < 18; i++) { const d = puff(1).normalize(), h = trace(p, d, 2.4, { bodies: false }), s = h.solid?.stone; if (s?.solid) fx.marks.add(h.point, h.normal, 0.95 - h.t * 0.2, 4, [0.05, 0.045, 0.04], s); }
  }

  // Water that was blown up coming down again, bodies on fire: { m, left, wait }, and what follows a moment after an explosion: { t, f }
  const drips = [], torches = [], later = [];
  /** What a blast does to a body besides knocking it down: scorches it, further in sets it alight, and right beside it takes it apart. He himself only burns. */
  function wreck(m, near, p, k, fuel) {
    const { inst } = m, mine = m.side === 'player'; if (m.alive) { if (!mine) inst.char = Math.max(inst.char, 0.5 * near); return; }
    inst.char = Math.max(inst.char, clamp(0.35 + near)); if (near > 0.6 && !mine) inst.sever(p, near > 0.84 ? 2 + (random() < 0.4) : 1 + (random() < 0.35), 0.75 + 0.25 * k);
    if (near < 0.3) return; const left = 1.8 + 3 * near + (fuel ? 2.5 : 0), old = torches.find((o) => o.m === m); if (old) old.left = Math.max(old.left, left); else { if (torches.length > 2) torches.shift(); torches.push({ m, left, wait: 0.12, p: inst.core() }); }
  }
  const ALIGHT = ['chest', 'chest', 'hipL', 'hipR', 'shoulderL', 'shoulderR', 'kneeL', 'kneeR', 'elbowL', 'elbowR'];
  function smolder(dt) {
    for (let i = drips.length - 1; i >= 0; i--) { const d = drips[i]; if ((d.t -= dt) > 0) continue; drips.splice(i, 1); const f = field(), y = f?.waterAt(d.x, d.z) ?? -Infinity; if (y > groundAt(d.x, d.z) + 0.02) { fx.splash(V(d.x, y, d.z), 0.3 + random() * 0.25); f.water.ring(d.x, d.z, 0.35); } }
    for (let i = torches.length - 1; i >= 0; i--) {
      const o = torches[i], { doll } = o.m.inst; if (!doll) { torches.splice(i, 1); continue; } o.p.copy(doll.p); const wet = (field()?.waterAt(o.p.x, o.p.z) ?? -Infinity) > o.p.y - 0.05;
      if ((o.left -= dt) <= 0 || wet) { torches.splice(i, 1); fx.smoulder(['chest', 'hipL', 'kneeR'].map((n) => doll.P[n].p.clone())); continue; }
      const k = Math.min(1, o.left / 1.5); for (o.wait -= dt; o.wait < 0; o.wait += 0.05) { const j = doll.P[ALIGHT[Math.floor(random() * ALIGHT.length)]]; fx.flame(j.p.clone().add(V(rnd(0.07), 0.02, rnd(0.07))), V(0, 0.3 + 0.4 * random(), 0), (0.45 + 0.6 * random()) * (0.4 + 0.6 * k)); }
    }
  }

  // Burning fuel lying about: { p, r, left, wait (for the next flame), bite (for the next time it hurts), by }
  const fires = [];
  function spill(p, a, d, by, more = 0) {
    const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, y = groundAt(x, z); if (fires.length > 15 || Math.abs(y - p.y) > (more ? 3 : 1.2) || field().waterAt(x, z) > y || world().inside(x, y + 0.12, z)) return;
    fires.push({ p: V(x, y, z), r: 0.16 + random() * 0.26, left: 3 + more + random() * 3.5, wait: random() * 0.1, bite: 0.3, by });
  }
  function burn(dt, eye) {
    for (let i = fires.length - 1; i >= 0; i--) {
      const f = fires[i]; if ((f.left -= dt) <= 0) { fires.splice(i, 1); continue; } const k = Math.min(1, f.left / 1.6); f.p.y = groundAt(f.p.x, f.p.z);
      for (f.wait -= dt; f.wait < 0; f.wait += 0.045) { const a = random() * 6.283, d = Math.sqrt(random()) * f.r * k; fx.flame(V(f.p.x + Math.cos(a) * d, f.p.y + 0.04, f.p.z + Math.sin(a) * d), V(0, 0.25 + 0.4 * random(), 0), (0.75 + f.r * 1.7) * (0.35 + 0.65 * k) * (0.6 + 0.6 * random())); }
      if ((f.bite -= dt) < 0) { f.bite = 0.45; for (const m of people()) { const at = m.inst.object.position, dx = at.x - f.p.x, dz = at.z - f.p.z, d = Math.hypot(dx, dz); if (m.alive && d < f.r + 0.25 && Math.abs(at.y - f.p.y) < 0.6) m.hurt(5, V(dx / (d || 1), 0, dz / (d || 1)), f.by, 0, { by: 'fuel' }); } }
    }
    // The lamp serves for firelight too, by the nearest fire, whenever no shot or blast needs it more
    // Campfires: they are only drawn from near enough to see, and an explosion puts one out
    const hearths = (field()?.hearths ?? []).filter((h) => !h.out); for (const h of hearths) { const far = h.p.distanceTo(eye); if (far > 70) continue; for (h.wait -= dt; h.wait < 0; h.wait += far > 30 ? 0.09 : 0.05) { const a = random() * 6.283, d = Math.sqrt(random()) * 0.17; fx.flame(V(h.p.x + Math.cos(a) * d, h.p.y + 0.1, h.p.z + Math.sin(a) * d), V(0, 0.35 + 0.5 * random(), 0), 1.1 + 0.9 * random()); } }
    let near = null, best = hearths.length ? 48 : 30, lift = 0, warm = 1; for (const { p, glow: at = null } of [...fires, ...torches, ...(field()?.barrels.lit ?? []), ...(field()?.vehicles.fires ?? []), ...hearths]) { const d = p.distanceTo(eye); if (d < best) { best = d; near = at ?? p; lift = at ? 0.1 : 0.5; warm = hearths.some((h) => h.p === p) ? 2.6 : 1; } }
    sound?.hum('fire', near ? Math.min(1, (fires.length ? 0.55 : warm > 1 ? 0.25 : 0.4) + 0.09 * fires.length) : 0, near);
    ember += ((near ? warm * 6 + 1.6 * Math.sin(jolt.t * 17) + Math.sin(jolt.t * 41 + 1) : 0) - ember) * (1 - Math.exp(-dt * 9)); if (near && glow < ember) { hearth.copy(near).y += lift; lamp.position.lerp(hearth, glow > 0.5 ? 1 : 1 - Math.exp(-dt * 6)); glow = 0; lamp.intensity = ember; }
  }
  const hearth = V(); let ember = 0;

  /** What feet do to water and dry dirt, and how they sound. */
  function tread(eye) {
    const f = field();
    for (const m of people()) {
      const g = m.inst.gait, at = m.inst.object.position; if (at.distanceTo(eye) > 40) continue; const up = (m.up ??= {}), from = m.side === 'player' ? null : at, heavy = m.inst.body === 'mech';
      if (g.airborne && !up.air && g.hop > 0.2) hear('jump', from); if (g.airborne) up.top = up.air ? Math.max(up.top, at.y) : at.y; else if (up.air && !g.climb) hear('land', from, { vol: clamp(0.35 + (up.top - at.y) * 0.6, 0.35, 1.3) }); up.air = g.airborne;
      if (g.climb && !up.climb) hear('climb', from); up.climb = !!g.climb;
      for (const k of ['L', 'R']) {
        const { x, z, swinging } = g.feet[k], was = up[k]; up[k] = g.airborne ? 2 : swinging ? 1 : 0; if (up[k] && !was) (up.off ??= {})[k] = g.speed; if (!was || up[k] || g.climb) continue;
        const hard = was > 1 ? 1 : clamp(g.speed / 6), on = under(x, z, at.y);
        // The last foot down as he stops is heard, softly. Feet shuffling back under him once he stands still are not
        const pace = was > 1 ? 6 : Math.max(g.speed, 0.25 * (up.off?.[k] ?? 0)), loud = { vol: 0.2 + 0.8 * clamp(pace / 6) };
        if (pace > 0.12) { if (heavy) hear('steps-mech', from, loud); if (!heavy || on === 'water') hear(`steps-${on}`, from, loud); } if (hard > 0.45 && random() < 0.6) hear('gear', from, { vol: hard, delay: 0.05 });
        if (!f) continue; const level = f.waterAt(x, z), y = f.groundAt(x, z, at.y + 0.3), p = V(x, level, z);
        if (level > y + 0.02) { if (hard > 0.12) fx.splash(p, 0.22 + 0.5 * hard); f.water.ring(x, z, 0.3 + 0.5 * hard); }
        else if (hard > 0.5 && f.dirtAt(x, z) > 0.55 && y - f.groundAt(x, z) < 0.05) fx.scuff(p.setY(y + 0.03), hard);
      }
    }
  }

  /** Weapons coming off their mounts and going back, and bodies hitting the ground. */
  function handle() {
    for (const m of people()) {
      const { inst } = m, now = inst.drawn, was = m.drew ?? now, from = m.side === 'player' ? null : inst.object.position; m.drew = now;
      if (Math.abs(now - was) < 0.3) { if (was < 0.4 && now >= 0.4) hear(short(inst.weapon) ? 'unholster' : 'draw', from); else if (was >= 0.4 && now < 0.4) hear('stow', from); }
      if (!inst.down) m.fell = false; else if (!m.fell && inst.down > 0.2) { const c = inst.core(); if (inst.down > 1.5 || c.y - groundAt(c.x, c.z, c.y) < 0.45) { m.fell = true; hear('body-fall', from && c); } }
    }
  }

  return {
    object, trace, clear, /** How far it is to something solid that way, or `far`. */ room: (from, dir, far) => world()?.ray(from, dir, far)?.t ?? far, fire, shell, foresee, arc, lob, explode, people, grenades, hear, fx,
    /** The sound of a gun dropped at p. */
    dropped: (p, speed) => clunk(speed * 1.5, 'ground', p, 0.62),
    /** Barrels and vehicles on fire that will go up: [{ p, fuse, far (how near is too near, m, if not 5) }]. */
    get lit() { const f = field(); return !f ? [] : f.vehicles.lit.length ? [...f.barrels.lit, ...f.vehicles.lit] : f.barrels.lit; }, mounted,
    /** A grenade to draw once ahead of time, so the first one fired doesn't stall the game. */
    sample,
    reset() { for (const g of grenades) object.remove(g.mesh); grenades.length = thrown.length = fires.length = torches.length = drips.length = later.length = 0; barrels.clear(); left.length = 0; fx.clear(); for (const c of loose) c.clear(); spills.clear(); glow = lamp.intensity = jolt.size = ember = leak = 0; },
    /** A knock at p, much smaller than an explosion (k, 0 to 1), that the view should feel. */
    rock(p, k) { if (k > jolt.size) { jolt.size = k; jolt.at = p.clone(); jolt.t = 0; } },
    /** How hard an explosion is shaking the view from here, as small turns: up and down, side to side, over. */
    shake(eye) {
      if (jolt.size < 0.01) return null; const k = (jolt.size ** 2 * 0.05) / (1 + (jolt.at.distanceTo(eye) / 5) ** 2), t = jolt.t * 38;
      return [k * (Math.sin(t) + 0.5 * Math.sin(t * 1.7 + 1)), k * 0.8 * (Math.sin(t * 0.83 + 2) + 0.5 * Math.sin(t * 2.1)), k * 0.7 * Math.sin(t * 0.61 + 4)];
    },
    /** height: pixels the scene is drawn at, top to bottom. */
    update(dt, camera, height) {
      const f = field(); if (f && f.fx !== breaking) f.fx = breaking;
      glow *= Math.exp(-dt * fade); lamp.intensity = glow < 0.05 ? 0 : glow; if (!lamp.intensity) glow = 0;
      jolt.t += dt; jolt.size *= Math.exp(-dt * 3.4);
      for (let i = thrown.length - 1; i >= 0; i--) if ((thrown[i].wait -= dt) < 0) { const { p, v, kind, size } = thrown[i]; cases[kind].add(p, v, size); thrown.splice(i, 1); }
      for (let i = later.length - 1; i >= 0; i--) if ((later[i].t -= dt) <= 0) later.splice(i, 1)[0].f();
      smolder(dt); cool(dt, camera.position); if (sound && (f?.vehicles.rolling || f?.vehicles.driven)) { const run = f.vehicles.engine(camera.position); if (run?.old) motor(run); else sound.hum('engine', run?.level ?? 0, run?.at ?? null); } for (const m of people()) if (m.load > 0) m.load -= 45 * dt;
      burn(dt, camera.position); tread(camera.position); if (sound) { handle(); leak -= dt; sound.hum('leak', leak > 0 ? 1 : 0, leakAt); } for (let i = 0; i < 10 && left.length; i++) { const [p, r] = left.shift(); for (const c of loose) c.unsettle(p, r); } for (const c of loose) c.update(dt); spills.update(dt);
      for (let i = grenades.length - 1; i >= 0; i--) {
        const g = grenades[i], was = g.p.clone(); g.t += dt;
        if (g.gun.fuse) { // thrown by hand
          for (let n = 0; n < 2; n++) tumble(g, dt / 2, clunk); if (g.t > g.fuse) { object.remove(g.mesh); grenades.splice(i, 1); burst({ ...g, v: V(g.v.x, -1, g.v.z) }, null); if (g.by) heard(g.p, g.by); continue; }
          g.mesh.position.copy(g.p); const speed = g.v.length(); if (speed > 0.05) g.mesh.quaternion.premultiply(rolled.setFromAxisAngle(g.turn, Math.min(g.spin, speed / FRAG) * dt)); continue;
        }
        g.v.y -= GRAVITY * (g.gun.drop ?? 1) * dt; g.p.addScaledVector(g.v, dt);
        const d = g.p.clone().sub(was), len = d.length(), hit = wetAt(was, d.multiplyScalar(1 / len), trace(was, d, len, { skip: g.by, side: g.by.side, extra: 0.05 }));
        if (hit.what || g.t > (g.gun.life ?? 6)) { if (hit.what) g.p.copy(hit.point).addScaledVector(d, -0.05); object.remove(g.mesh); grenades.splice(i, 1); burst(g, hit); continue; }
        g.mesh.position.copy(g.p); g.mesh.quaternion.setFromUnitVectors(Z, d);
        const { trail } = g.gun, gap = trail === 'thin' ? 1.4 : trail ? 0.26 : 0.15; for (g.left -= len; g.left < 0; g.left += gap) fx.wake(g.p.clone().addScaledVector(d, g.left), g.v, trail); // a puff every so far, so the trail has no gaps
        if (trail === 'rocket') fx.burning(g.p.clone().addScaledVector(d, -0.45), d);
      }
      fx.update(dt, camera, height);
    },
  };
}
