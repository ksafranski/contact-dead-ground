import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import './style.css';
import '../play/hud.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ASSETS, defaults } from '../assets/index.js';
import { letGo } from '../kit/materials.js';
import { KIT } from '../assets/characters.js';
import { createSquad } from '../assets/squad.js';
import { PLACES } from '../maps/index.js';
import { createScreen } from '../play/screen.js';
import { createSights } from '../play/sights.js';
import { createMovePad } from '../play/movepad.js';
import { createFight } from '../play/fight.js';
import { createChase } from '../play/chase.js';
import { createHud } from '../play/hud.js';
import { createSound, surroundings } from '../assets/sound.js';
import { createGamepad, labels } from '../play/gamepad.js';
import { exportGLB } from './export.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const byId = Object.fromEntries(ASSETS.map((a) => [a.id, a]));

// ── Settings: defaults < saved in project < unsaved edits in this browser ─
const DRAFT = 'workshop-draft';
const saved = await fetch('/asset-settings.json', { cache: 'no-store' }).then((r) => r.json()).catch(() => ({}));
const readDraft = () => { try { return JSON.parse(localStorage.getItem(DRAFT)) ?? {}; } catch { return {}; } };
let draft = readDraft();
const settingsFor = (id) => ({ ...defaults(byId[id]), ...saved[id], ...draft[id] });
const keepDraft = () => { try { localStorage.setItem(DRAFT, JSON.stringify(draft)); } catch { /* storage unavailable */ } };

// ── Sound ─────────────────────────────────────────────────────────────────
const LOUD = 'workshop-sound', kept = Number.parseFloat((() => { try { return localStorage.getItem(LOUD); } catch { return null; } })());
let level = kept > 0 ? kept : 0.8; // to go back to when it is turned on again
const sound = createSound({ volume: kept >= 0 ? kept : level });
function setVolume(v) { sound.volume = v; if (v > 0) level = v; try { localStorage.setItem(LOUD, v); } catch { /* storage unavailable */ } if ($('volume')) $('volume').value = v; }

// ── Renderer ──────────────────────────────────────────────────────────────
const screen = createScreen($('view')), { renderer, scene, camera, stage, picture } = screen;
const controls = new OrbitControls(camera, renderer.domElement);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, minDistance: 0.12, maxDistance: 70, zoomToCursor: true });

const state = { place: PLACES[new URLSearchParams(location.search).get('map')] ?? PLACES.range, asset: null, inst: null, field: null, squad: null, enemies: true, mode: 'field', first: true, menu: false, // first: play through his eyes. menu: the workshop panels are up while playing
  look: 'shaded', hour: 9.2, spin: false };
const clay = new THREE.MeshStandardMaterial({ color: 0xb5aca0, roughness: 0.75 });
const wire = new THREE.MeshStandardMaterial({ color: 0x9c9488, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
const lineMat = new THREE.MeshBasicMaterial({ color: 0x14110e, wireframe: true, transparent: true, opacity: 0.35 });

const busy = (on, text = '', frac = 0) => { $('loading').classList.toggle('on', on); $('loading-text').textContent = text; $('loading-bar').style.transform = `scaleX(${frac})`; };
let toastTimer;
const toast = (msg) => { $('toast').textContent = msg; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 2600); };
const free = (o) => o?.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.dispose?.(); } }), gone = []; // gone: the land there was before, until the next has been drawn
const outside = () => (state.mode === 'field' ? state.field : null);
const onField = (x, z, r, y) => outside()?.collide(x, z, r, y) ?? [x, z];
const collide = (x, z, r, y) => onField(...(state.squad?.object.visible ? state.squad.block(x, z, r, null, y) : [x, z]), r, y);
const groundAt = (x, z, y, wide) => outside()?.groundAt(x, z, y, wide) ?? 0;
const faces = (x, y, z, r, to, margin) => outside()?.world.faces(x, y, z, r, to, margin) ?? (y < r + margin ? (to.set([0, 1, 0, y]), 1) : 0);
const ledge = (...a) => outside()?.ledge(...a) ?? null, headroom = (...a) => outside()?.headroom(...a) ?? null, waterAt = (x, z) => outside()?.waterAt(x, z) ?? -Infinity;

const shadedMaterial = new WeakMap(); // the real material behind clay and wire views
function applyLook() {
  if (!state.inst) return;
  const wires = [];
  state.inst.object.traverse((m) => {
    if (m.userData.isWire) return wires.push(m);
    if (!m.isMesh || m.userData.fixed) return;
    if (!shadedMaterial.has(m)) shadedMaterial.set(m, m.material);
    m.material = state.look === 'shaded' ? shadedMaterial.get(m) : state.look === 'clay' ? clay : wire;
  });
  wires.forEach((w) => w.removeFromParent());
  if (state.look === 'wire') {
    const list = []; state.inst.object.traverse((m) => m.isMesh && !m.isSkinnedMesh && !m.userData.fixed && list.push(m));
    for (const m of list) { const w = new THREE.Mesh(m.geometry, lineMat); w.userData.isWire = true; m.add(w); }
  }
}

/** Play uses a lighter model; the fixed views and the wireframe show the full one. */
async function refine() {
  const { inst } = state; if (!inst?.detail) return;
  const full = !chase.on || state.look === 'wire';
  try { await inst.detail(full ? 0 : 1); } catch (e) { console.error(e); toast("Couldn't load the full model. See the browser console."); }
  busy(false); if (inst === state.inst) { applyLook(); stats(); }
}
function buildField() {
  letGo(gone, scene); if (state.field) { scene.remove(state.field.object); free(state.field.object); state.field.dispose(); gone.push(state.field.object); }
  state.field = byId.field.create(settingsFor('field'), state.place); stage.over(state.place);
  state.field.object.visible = state.mode === 'field';
  state.field.people = () => fight.combat.people(); scene.add(state.field.object); stage.recast();
}

// Enemies stand in the field against the trooper and the mech
/** Those who belong on this map, each at the first point of his round. */
const posts = () => state.place.posts.map(({ beat, ...post }) => { const world = beat.map((p) => state.place.fromCamp(...p)); return { ...post, at: world[0], beat: world }; });
/** Enough raiders for this map, with the guns it asks for. */
const garrison = () => { const need = {}; for (const { weapon } of state.place.posts) need[weapon] = (need[weapon] ?? 0) + 1; return state.squad.ready(need); };
const warm = async () => { const { sample } = fight.combat; state.squad.object.visible = false; await screen.warm(state.squad.object, sample); };
const facingEnemies = () => state.enemies && state.mode === 'field' && ['trooper', 'mech', 'field'].includes(state.asset.id);
let mustering = null;
async function muster() {
  if (facingEnemies() && !state.squad) {
    mustering ??= createSquad({ groundAt, faces, collide: onField, ledge, headroom, waterAt, ruins: () => state.field.ruins, around: (x, z, r) => state.field.world.around(x, z, r), middle: () => { const { x, z } = state.place.site; return [x, z]; }, settingsFor, target: () => (state.squad && fight.player.inst ? fight.player : null), combat: () => fight.combat, spoils: () => fight.spoils, sound, onClear: () => { sound.play('clear', null, { delay: 1.1 }); toast('All raiders down. Return to start brings them back.'); } });
    try { state.squad = await mustering; await garrison(); } catch (e) { console.error(e); mustering = null; return toast("Couldn't load the enemies. See the browser console."); }
    scene.add(state.squad.object); await warm();
  }
  if (!state.squad) return;
  const show = facingEnemies(), was = state.squad.object.visible;
  state.squad.object.visible = show; if (show !== was) { fight.reset(); if (show) state.squad.reset(posts()); }
}

/** The trooper and the mech set out with the same guns every time. Whatever else he had in hand is put away for one of those. quiet: he isn't there yet. */
function equip(id = state.asset.id, quiet = false) {
  if (!['trooper', 'mech'].includes(id)) return; const now = settingsFor(id).weapon; if (!quiet) state.inst.outfit?.();
  if (now !== 'none' && !KIT.includes(now)) { (draft[id] ??= {}).weapon = 'rifle'; keepDraft(); if (!quiet) state.inst.set('weapon', 'rifle'); if (id === state.asset.id) drawInspector(); }
}
let token = 0;
async function buildAsset() {
  const mine = ++token, asset = state.asset, showing = asset.id === 'field' ? byId.trooper : asset; equip(showing.id, true);
  const inst = await showing.create(settingsFor(showing.id), { groundAt, collide, ledge, headroom, waterAt, faces, settingsFor, progress: (f, t) => busy(true, t, f) });
  busy(false);
  if (mine !== token) return;
  if (state.inst) { scene.remove(state.inst.object); if (state.inst.owned) free(state.inst.object); }
  inst.owned = showing.category !== 'Characters'; // character geometry is cached and reused
  state.inst = inst;
  if (showing.category === 'Weapons') inst.object.position.y = 1.15;
  scene.add(inst.object);
  fight.attach(asset.category === 'Characters' ? inst : null);
  followed.copy(inst.object.position); pad.attach(asset.category === 'Characters' ? inst.gait : null);
  if (asset.category === 'Characters') { setOut(); state.squad?.reset(posts()); }
  applyLook(); stats(); refine(); muster();
}

function stats() {
  const o = state.asset.id === 'field' ? state.field.object : state.inst.object; let tris = 0;
  o.traverseVisible((m) => { if (!m.isMesh || m.userData.isWire || m.userData.fixed) return; if (m.userData.triangles) return void (tris += m.userData.triangles); const g = m.geometry; tris += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (g.instanceCount ?? m.count ?? 1); });
  $('stats').textContent = `${Math.round(tris).toLocaleString('en-US')} triangles`;
}

// ── Movement ──────────────────────────────────────────────────────────────
const followed = new THREE.Vector3(), step = new THREE.Vector3();
/** Carries the camera along with a moving character. */
function follow(dt) {
  if (!state.inst) return;
  step.copy(state.inst.object.position).sub(followed); step.y *= 1 - Math.exp(-dt * (state.inst.gait?.airborne ? 2 : 8)); followed.add(step);
  for (const p of [camera.position, controls.target, ...(fly ? [fly.p, fly.t] : [])]) p.add(step);
}
/** At the start, facing the ruins. */
function setOut() {
  const { inst } = state, ahead = state.mode === 'field' ? state.place.toward(state.place.starts[0].at, [state.place.site.x, state.place.site.z]) : Math.PI;
  const [x, z] = state.mode === 'field' ? state.place.starts[0].at : [0, 0]; inst.object.position.set(x, groundAt(x, z), z);
  if (inst.view) Object.assign(inst.view, { yaw: ahead, pitch: 0 }); inst.gait.heading = ahead; inst.snap(); inst.update(0, 0); followed.copy(inst.object.position); chase.behind(ahead);
}
function returnToStart() {
  if (!state.inst?.gait) return;
  pad.stop(); state.inst.gait.reset(); equip(); setOut(); if (!chase.on) frame('front', true); fight.reset(); state.field?.reset(); state.squad?.reset(posts());
}
const pad = createMovePad($('move'), camera, { onReturn: returnToStart, onFire: (on) => fight.trigger(on), onCheck: () => fight.check(), onGrenade: () => fight.grenade(), onWeapon: (n, exact) => weapon(n, exact), onCrouch: () => fight.crouch(), onCharge: (what) => fight.charge(what) });
const fight = createFight({ renderer, scene, camera, groundAt, faces, onTake: (id) => hold(id), makeGun: (id) => byId[id].create(settingsFor(id)).object, onDown: returnToStart, say: toast, sound, hurrying: () => pad.hurrying(), feel: (strength, ms) => gamepad.buzz(strength, ms),
  sight: () => (chase.on ? { from: camera.position, dir: chase.look, start: chase.lead, held: chase.held, first: !!state.inst?.view, scope: sights.scope } : null),
  field: () => outside() ?? null, squad: () => (state.squad?.object.visible ? state.squad : null) });

// The camera follows a character from behind until a fixed view is picked
/** The trooper and the mech have the field to play in; everything else is for looking at. */
const playable = () => state.mode === 'field' && ['trooper', 'mech'].includes(state.asset?.id) && chase.on;
let shown = null;
/** Panels or helmet display, and whose eyes: whatever fits what is going on now. */
function settle() {
  const eyes = sights.settle(), play = playable() && !state.menu, key = `${eyes}${play}`;
  if (key === shown) return; shown = key;
  chase.eyes = eyes; document.body.classList.toggle('play', play); resize();
}
const setMenu = (on) => { if (state.menu !== on) { state.menu = on; settle(); } };
function switchView() { if (!playable()) return; state.first = !state.first; settle(); drawToolbar(); toast(state.first ? 'First person' : 'Third person'); }
// Esc gives the mouse back, and the workshop with it. Clicking the scene goes back to playing
let freed = 0;
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) { freed = performance.now(); if (playable()) setMenu(true); } });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && playable() && !document.pointerLockElement && performance.now() - freed > 300) setMenu(!state.menu);
  if (e.key.toLowerCase() === 'm' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !e.target.closest?.('input[type=text], select, textarea')) { setVolume(sound.volume ? 0 : level); toast(sound.volume ? 'Sound on' : 'Sound off'); }
  if (e.key.toLowerCase() === 'v' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !e.target.closest?.('input, select, textarea')) switchView();
});
$('view').addEventListener('mousedown', (e) => { if (!e.button) setMenu(false); });
/** What the display says there is to do. */
function task() {
  const men = state.squad?.object.visible ? state.squad.men : [], left = men.filter((m) => m.alive).length, { site } = state.place;
  return { title: !men.length ? state.place.name : left ? 'Clear the ruins' : 'Ruins cleared', left, most: men.length, fades: men.length > 0 && left > 0,
    line: !men.length ? (state.enemies && !state.squad ? 'The raiders are still loading' : 'Enemies are switched off') : !left ? 'Return to start brings the raiders back' : state.squad.roused ? 'They are after you' : "They won't fight until you attack",
    marks: [{ x: site.x, z: site.z, up: 7.4, near: 17, sign: left > 0 }, ...(state.field?.vehicles.his ?? []).filter((v) => !v.wreck && !v.dead && !v.driver).map((v) => ({ x: v.p.x, z: v.p.z, up: 2.1, near: 5, sign: true, plot: true, label: 'Jeep' }))] };
}
const hud = createHud({ box: $('hud'), helmet: $('helmet'), scope: $('scope'), camera, fight, squad: () => (state.squad?.object.visible ? state.squad : null), field: () => (state.mode === 'field' ? state.field : null), task });
const chase = createChase({ onSteady: (on) => sights.steady(on), camera, canvas: renderer.domElement, groundAt, onFire: (on) => fight.trigger(on), reach: (from, dir, far) => fight.combat.trace(from, dir, far, { bodies: false, but: fight.player.car }).t });
const sights = createSights({ camera, chase, inst: () => state.inst, may: playable, first: () => state.first, alive: () => fight.player.alive, relax: () => gamepad.relax() });
function follows(on) { chase.set(on); controls.enabled = !on; fly = null; resize(); if (on) chase.behind(state.inst?.gait?.heading ?? Math.PI); drawToolbar(); refine(); }

// ── Controller ────────────────────────────────────────────────────────────
let cardTimer;
const card = (names) => $('controls').replaceChildren(el('h2', { className: 'title', textContent: 'Controller' }), el('dl', {}, ...labels(names, { start: 'Return to start', select: 'Show or hide this', down: 'First or third person' }).flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })])));
const showCard = (on, ms) => { clearTimeout(cardTimer); $('controls').hidden = !on; if (on && ms) cardTimer = setTimeout(() => showCard(false), ms); };
const playing = () => state.asset?.category === 'Characters' && !!state.inst?.gait;
/** Has him take this gun in hand. */
function hold(id) { const p = state.asset.params.find((x) => x.key === 'weapon'); if (!p || id === settingsFor(state.asset.id).weapon) return; change(p, id); drawInspector(); stats(); }
/** Next or previous gun (n is 1 or -1), or, with exact, the nth he carries. With one on the ground at his feet, changing guns means taking that. */
function weapon(n, exact = false) {
  if (!playing()) return; if ((!exact || fight.crew.on || fight.drive.on) && playable() && fight.take()) return;
  const { kit } = state.inst, i = kit.indexOf(settingsFor(state.asset.id).weapon), to = exact ? kit[n] : kit[i < 0 ? 0 : (i + n + kit.length) % kit.length]; if (to) hold(to);
}
const steering = { push: (right, up) => fight.crew.push(right, up), jump: () => fight.crew.leave() }; // at a heavy weapon, what would move him lays it
const gamepad = createGamepad({
  slow: () => (fight.onFoe ? 0.6 : 1) * (1 - 0.6 * sights.scope), // eases off as the sight crosses someone
  on: {
    move: (right, up) => playing() && pad.push(right, up),
    look: (yaw, pitch) => { if (playing()) chase.turn(yaw, pitch); },
    take: () => { if (playing()) { chase.take(); setMenu(false); } }, view: switchView,
    steady: (on) => sights.steady(on),
    fire: (on) => { if (!playing()) return; if (on && !chase.on) follows(true); fight.trigger(on); }, pedals: (gas, brake) => fight.drive.pedals(playing() ? gas : 0, playing() ? brake : 0),
    jump: () => playing() && pad.jump(), crouch: () => playing() && fight.crouch(),
    check: () => playing() && fight.check(), next: () => playing() && fight.next(), use: () => { if (!playing()) return; if (!chase.on) follows(true); fight.use(); }, charge: (what) => { if (!playing()) return; if (!chase.on) follows(true); fight.charge(what); },
    weapon,
    start: () => playing() && returnToStart(), select: () => showCard($('controls').hidden),
    connected(names) { pad.sticks = names; card(names); toast('Controller connected'); showCard(true, 9000); },
    gone() { pad.sticks = false; showCard(false); chase.release(); toast('Controller disconnected'); },
  },
});

// ── Camera framing ────────────────────────────────────────────────────────
const VIEWS = { front: [0.42, 0.13], side: [Math.PI / 2, 0.06], back: [Math.PI + 0.45, 0.16], detail: [0.35, 0.05] };
let fly = null;
function frame(view = 'front', instant = false) {
  const a = state.asset, isBody = a.category === 'Characters', isField = a.id === 'field', gun = a.category === 'Weapons';
  let [yaw, pitch] = VIEWS[view], size = a.length;
  const t = new THREE.Vector3(0, isBody ? a.view.y : gun ? 1.2 : 0.4, 0);
  if (gun) { t.z = { handgun: 0.03, makarov: 0.02, rifle: 0.175, sniper: 0.265, mk14: 0.19, m249: 0.17, ak: 0.15, svd: 0.24, rpk: 0.21, shotgun: 0.165, launcher: 0.09, rocket: 0.16 }[a.id] ?? 0; if (view === 'front') { yaw = -1.12; pitch = 0.2; } if (view === 'side') yaw = -yaw; if (view === 'back') yaw = 1.12; if (view === 'detail') { yaw = -0.75; size *= 0.55; } }
  if (isBody && view === 'detail') { t.y = a.view.detailY; size = a.view.detail; }
  if (isField) { t.y = 1; if (view === 'front') { yaw = 0.62; pitch = 0.1; } }
  const wide = gun || !isBody, fov = THREE.MathUtils.degToRad(camera.fov), aspect = camera.aspect * viewShare();
  const dist = (size * (wide ? 0.6 : 0.62)) / Math.tan(fov / 2) / (wide ? Math.min(aspect, 1.35) : Math.min(aspect / 0.62, 1));
  if (isBody && state.inst?.gait) { t.add(state.inst.object.position); yaw += state.inst.gait.heading; }
  const p = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(t);
  p.y = Math.max(p.y, groundAt(p.x, p.z) + 0.25);
  if (instant) { camera.position.copy(p); controls.target.copy(t); fly = null; } else fly = { p, t };
}
controls.addEventListener('start', () => { fly = null; });

// ── Panels ────────────────────────────────────────────────────────────────
async function select(id, instant) {
  state.asset = byId[id];
  if (id === 'field' && state.mode !== 'field') setMode('field');
  history.replaceState(null, '', `${location.search}#${id}`);
  drawCatalog(); drawInspector(); pad.stop();
  if (state.asset.category === 'Characters') follows(true); else { follows(false); frame('front', instant); }
  await buildAsset();
}
function drawCatalog() {
  const box = $('catalog'), maps = el('select', { id: 'map-pick', onchange: () => openMap(maps.value) }, ...Object.values(PLACES).map((p) => el('option', { value: p.id, textContent: p.name, selected: p === state.place }))); box.replaceChildren(el('h1', { textContent: 'Asset workshop' }), el('label', { className: 'maps', htmlFor: 'map-pick' }, 'Map', maps));
  for (const cat of [...new Set(ASSETS.map((a) => a.category))]) {
    box.append(el('h2', { textContent: cat }));
    for (const a of ASSETS.filter((x) => x.category === cat)) {
      const b = el('button', { className: 'item', textContent: a.name, onclick: () => state.asset.id !== a.id && select(a.id) });
      if (a.id === state.asset.id) b.setAttribute('aria-current', 'true');
      box.append(b);
    }
  }
}
/** Goes to another map, with whoever belongs there. */
async function openMap(id) {
  const url = new URL(location.href); if (id === 'range') url.searchParams.delete('map'); else url.searchParams.set('map', id); history.replaceState(null, '', url); state.place = PLACES[id];
  $('map-pick').blur(); busy(true, 'Shaping terrain', 0.3); await new Promise((r) => setTimeout(r, 40)); buildField(); setHour(state.place.hour ?? 9.2); if (state.squad) await garrison(); busy(false); if (state.mode !== 'field') setMode('field'); drawToolbar();
  if (state.inst?.gait) returnToStart(); else state.squad?.reset(posts()); stats();
}
const setHour = (h) => { state.hour = h; stage.setTime(h, state.place.air); };
function segmented(label, options, value, onpick) {
  const g = el('div', { className: 'seg', role: 'group', ariaLabel: label });
  for (const [v, text] of options) {
    const b = el('button', { textContent: text, onclick: () => { [...g.children].forEach((c) => c.setAttribute('aria-pressed', c === b)); onpick(v); } });
    b.setAttribute('aria-pressed', v === value); g.append(b);
  }
  return g;
}
let rebuildTimer;
function change(p, v) {
  const id = state.asset.id;
  (draft[id] ??= {})[p.key] = v; keepDraft(); markDirty();
  if (id === 'raider') state.squad?.set(p.key, v);
  if (!p.rebuild) return state.inst.set?.(p.key, v);
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(() => { if (id === 'field') { buildField(); state.inst.snap?.(); stats(); } else buildAsset(); }, 140);
}
function markDirty() { const d = Object.keys(draft).length > 0; const b = $('save'); if (b) b.disabled = !d; }
function drawInspector() {
  const a = state.asset, v = settingsFor(a.id), box = $('inspector');
  box.replaceChildren(el('h2', { className: 'title', textContent: a.name }), el('p', { className: 'blurb', textContent: a.blurb }));
  for (const p of a.params) {
    const id = `p-${p.key}`, row = el('div', { className: `row ${p.type}` });
    if (p.type === 'select') row.append(el('span', { className: 'label', textContent: p.label }), segmented(p.label, p.options, v[p.key], (x) => change(p, x)));
    if (p.type === 'color') {
      const hex = el('output', { textContent: v[p.key] });
      row.append(el('label', { htmlFor: id, textContent: p.label }), hex, el('input', { id, type: 'color', value: v[p.key], oninput: (e) => { hex.textContent = e.target.value; change(p, e.target.value); } }));
    }
    if (p.type === 'range') {
      const fmt = (x) => (p.step >= 1 ? String(x) : `${Math.round(x * 100)}%`), out = el('output', { textContent: fmt(v[p.key]) });
      const input = el('input', { id, type: 'range', min: p.min, max: p.max, step: p.step });
      input.value = v[p.key]; input.oninput = () => { out.textContent = fmt(+input.value); change(p, +input.value); };
      row.append(el('label', { htmlFor: id, textContent: p.label }), out, input);
    }
    box.append(row);
  }
  const actions = el('div', { className: 'actions' });
  if (import.meta.env.DEV) actions.append(el('button', { id: 'save', className: 'primary', textContent: 'Save to project', onclick: save }));
  if (a.id !== 'field') actions.append(el('button', { textContent: 'Export GLB', onclick: doExport }));
  actions.append(el('button', { textContent: 'Reset', title: 'Back to the built-in defaults', onclick: reset }));
  box.append(actions, el('p', { id: 'stats' }));
  markDirty();
}
async function save() {
  const merged = { ...saved };
  for (const id in draft) merged[id] = { ...saved[id], ...draft[id] };
  const r = await fetch('/__save-settings', { method: 'POST', body: JSON.stringify(merged) }).catch(() => null);
  if (!r?.ok) return toast("Couldn't save. Is the dev server running?");
  Object.assign(saved, merged); draft = {}; keepDraft(); markDirty(); toast('Saved to public/asset-settings.json');
}
async function reset() {
  const id = state.asset.id;
  if (saved[id]) draft[id] = defaults(byId[id]); else delete draft[id];
  keepDraft(); drawInspector();
  if (id === 'raider') for (const [k, v] of Object.entries(settingsFor(id))) state.squad?.set(k, v);
  if (id === 'field') { buildField(); state.inst.snap?.(); stats(); } else await buildAsset();
}
async function doExport() {
  try { await state.inst.detail?.(0); } catch (e) { console.error(e); return toast("Couldn't load the full model. See the browser console."); }
  busy(false); if (state.inst.view) { state.inst.view = null; state.inst.update(0, 0); }
  const look = state.look; state.look = 'shaded'; applyLook();
  try { const n = await exportGLB(state.inst.object, state.asset.id); toast(`Exported ${state.asset.id}.glb (${(n / 1e6).toFixed(1)} MB)`); }
  catch (e) { console.error(e); toast('Export failed. See the browser console.'); }
  state.look = look; applyLook(); refine();
}
function setMode(m) {
  state.mode = m; stage.setMode(m); if (state.field) state.field.object.visible = m === 'field';
  if (state.inst?.gait) { pad.stop(); fight.trigger(false); state.inst.gait.reset(); setOut(); follow(1); }
  if (state.inst) { fight.reset(); muster(); }
  drawToolbar();
}
function drawToolbar() {
  const time = el('input', { type: 'range', min: 6.3, max: 17.7, step: 0.05, id: 'hour' }); time.value = state.hour;
  time.oninput = () => setHour(+time.value);
  const loud = el('input', { type: 'range', min: 0, max: 1, step: 0.01, id: 'volume', title: 'M turns it off and on' }); loud.value = sound.volume; loud.oninput = () => setVolume(+loud.value);
  const spin = el('button', { textContent: 'Turntable', onclick: () => { state.spin = !state.spin; spin.setAttribute('aria-pressed', state.spin); } }); spin.setAttribute('aria-pressed', state.spin);
  const behind = state.asset?.category === 'Characters' ? [...(state.mode === 'field' && state.asset.id !== 'raider' ? [el('button', { textContent: 'First person', title: 'Through his eyes (V)', onclick: () => { state.first = true; follows(true); } })] : []), el('button', { textContent: 'Follow', title: 'Camera behind the character, with a sight (V)', onclick: () => { state.first = false; follows(true); } })] : [];
  behind.forEach((b, i) => b.setAttribute('aria-pressed', chase.on && (i === behind.length - 1 ? !(state.first && behind.length > 1) : state.first)));
  const foes = el('button', { textContent: 'Enemies', title: 'Show enemy soldiers in the field with the Trooper or Mech', onclick: () => { state.enemies = !state.enemies; foes.setAttribute('aria-pressed', state.enemies); muster(); } }); foes.setAttribute('aria-pressed', state.enemies);
  $('toolbar').replaceChildren(
    segmented('Stage', [['field', 'Field'], ['studio', 'Studio']], state.mode, (m) => { if (m === 'studio' && state.asset.id === 'field') { select('trooper'); } setMode(m); if (!chase.on) frame(); }),
    segmented('Shading', [['shaded', 'Shaded'], ['clay', 'Clay'], ['wire', 'Wire']], state.look, (l) => { state.look = l; applyLook(); refine(); }),
    el('div', { className: 'cams', role: 'group', ariaLabel: 'Camera' }, ...behind, ...['front', 'side', 'back', 'detail'].map((n) => el('button', { textContent: n[0].toUpperCase() + n.slice(1), onclick: () => { if (chase.on) follows(false); frame(n); } }))),
    spin, foes, el('label', { className: 'sun', htmlFor: 'hour' }, 'Sun', time), el('label', { className: 'sun', htmlFor: 'volume' }, 'Sound', loud),
  );
}

// ── Loop ──────────────────────────────────────────────────────────────────
const narrow = () => innerWidth < 820;
const viewShare = () => (narrow() ? 1 : Math.max(0.4, (innerWidth - 480) / innerWidth));
function resize() {
  screen.size(innerWidth, innerHeight);
  // Keep the subject centred in the space the panels leave free
  const [x, y] = document.body.classList.contains('play') ? [0, 0] : narrow() ? [0, innerHeight * 0.14] : [38, 14];
  camera.setViewOffset(innerWidth, innerHeight, x, y, innerWidth, innerHeight);
  camera.fov = sights.fov();
  $('sight').style.transform = `translate(${innerWidth / 2 - x}px, ${innerHeight / 2 - y}px)`;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
const timer = new THREE.Timer(), focus = new THREE.Vector3();
function tick(now) {
  timer.update(now); const raw = timer.getDelta(); screen.adapt(raw, { loading: $('loading').classList.contains('on') });
  advance(Math.min(raw, 0.05), timer.getElapsed());
}
function advance(dt, t) {
  if (fly) {
    const k = 1 - Math.exp(-dt * 6); camera.position.lerp(fly.p, k); controls.target.lerp(fly.t, k);
    if (camera.position.distanceTo(fly.p) < 0.002) fly = null;
  }
  gamepad.update(dt); pad.divert = fight.crew.on ? steering : fight.drive.on ? fight.drive : null; sights.update(dt); settle(); if (outside()) fight.ride(dt);
  state.inst?.update?.(dt, t); state.squad?.update(dt, t, camera); fight.update(dt, picture.height); follow(dt); pad.update();
  const { inst } = state, { drive } = fight; if (drive.on) chase.trail(dt, drive.on.yaw, drive.turned, Math.abs(drive.on.v));
  if (inst?.view) chase.see(dt, inst.eyes(), inst.jarred, fight.tilt(chase.yaw));
  else if (chase.on) chase.update(dt, state.inst?.object.position ?? followed, state.asset.length, state.inst?.gait ?? { speed: 0, heading: 0 });
  else { controls.autoRotate = state.spin; controls.autoRotateSpeed = 2.2; controls.update(dt); }
  const shake = chase.on && fight.combat.shake(camera.position); if (shake) { camera.rotateX(shake[0]); camera.rotateY(shake[1]); camera.rotateZ(shake[2]); camera.updateMatrixWorld(); }
  const floor = groundAt(camera.position.x, camera.position.z) + (state.mode === 'field' ? 0.42 : 0.05); if (!chase.on && camera.position.y < floor) camera.position.y = floor;
  if (state.mode === 'field') { camera.updateMatrixWorld(); state.field?.update(dt, t, stage.sunDir, camera); }
  focus.copy(state.inst?.object.position ?? focus.set(0, 0, 0)); focus.y += state.asset.category === 'Weapons' ? 0 : 0.9;
  stage.focus(focus, state.asset.length); stage.update(t, camera);
  hud.update(dt, { on: playable() && !state.menu, first: !!inst?.view, yaw: chase.yaw, pitch: chase.pitch, through: sights.scope, sticks: pad.sticks });
  camera.updateMatrixWorld(); surroundings(sound, outside()?.course, dt); sound.update(dt, camera);
  outside()?.prepare(renderer, scene, camera);
  if (outside()) stage.recast(state.field);
  picture.render(scene, camera, outside() ? { sun: stage.sunDir } : { grade: false });
}

setHour(state.place.hour ?? 9.2); stage.setMode('field'); resize();
const wanted = location.hash.slice(1);
state.asset = byId[wanted] ?? ASSETS[0];
drawToolbar(); drawCatalog(); drawInspector(); busy(true, 'Shaping terrain', 0);
await screen.time();
buildField();
renderer.setAnimationLoop(tick);
await select(state.asset.id, true);
sound.load();
if (import.meta.env.DEV) window.workshop = { sound, get ratio() { return screen.ratio; }, state, camera, controls, renderer, picture, stage, scene, frame, select, fight, chase, pad, gamepad, hud, setMenu, tick: advance };
