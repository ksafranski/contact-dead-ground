// The game: pick a map, play a run at it, see how it went, go again. The screens are in screens.js, what a run is made of in plan.js, and what there is to do in it in run.js.
import '../play/hud.css';
import './game.css';
import * as THREE from 'three';
import { ASSETS, defaults } from '../assets/index.js';
import { createSquad } from '../assets/squad.js';
import { SOUNDS, createSound, surroundings } from '../assets/sound.js';
import { letGo } from '../kit/materials.js';
import { PLACES } from '../maps/index.js';
import { createScreen } from '../play/screen.js';
import { createSights } from '../play/sights.js';
import { createMovePad } from '../play/movepad.js';
import { createFight } from '../play/fight.js';
import { createChase } from '../play/chase.js';
import { createHud } from '../play/hud.js';
import { createGamepad } from '../play/gamepad.js';
import { CAMPAIGNS, after, begin, legOf, orderOf, over, placeOf } from './campaign.js';
import { compose } from './build.js';
import { makePlan, musterOf } from './plan.js';
import { ARMOR, VISOR, createRecords } from './records.js';
import { createRun } from './run.js';
import { createScreens } from './screens.js';

const $ = (id) => document.getElementById(id), byId = Object.fromEntries(ASSETS.map((a) => [a.id, a])), GAMES = Object.values(PLACES).filter((p) => p.goal);
const saved = await fetch('/asset-settings.json').then((r) => r.json()).catch(() => ({})), settingsFor = (id) => ({ ...defaults(byId[id]), ...saved[id] }), records = createRecords();
const sound = createSound({ volume: records.all.volume }), screen = createScreen($('view')), { renderer, scene, camera, stage, picture } = screen;
/** at: 'home', 'brief' (what is to be done, while it loads), 'play', 'pause' or 'over'. */
const state = { at: 'home', place: null, field: null, squad: null, inst: null, first: true, plan: null, run: null, ready: false };
const playing = () => state.at === 'play' && !!state.run, listens = () => playing() && !state.run.over;

// ── What the characters stand on, whichever map it is ─────────────────────
const field = () => state.field, onField = (x, z, r, y) => field()?.collide(x, z, r, y) ?? [x, z];
const ground = {
  groundAt: (x, z, y, wide) => field()?.groundAt(x, z, y, wide) ?? 0, faces: (x, y, z, r, to, margin) => field()?.world.faces(x, y, z, r, to, margin) ?? 0,
  ledge: (...a) => field()?.ledge(...a) ?? null, headroom: (...a) => field()?.headroom(...a) ?? null, waterAt: (x, z) => field()?.waterAt(x, z) ?? -Infinity,
}, { groundAt, faces } = ground;
const free = (o) => o.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.dispose?.(); } }), gone = []; // gone: maps that have been left, until the next one is up

// ── Playing him ───────────────────────────────────────────────────────────
const pad = createMovePad(document.createElement('div'), camera, { onReturn() {}, onFire: (on) => fight.trigger(on && listens()), onCheck: () => listens() && fight.check(), onGrenade: () => listens() && fight.grenade(), onWeapon: (n, exact) => weapon(n, exact), onCrouch: () => listens() && fight.crouch(), onCharge: (what) => listens() && fight.charge(what) });
const fight = createFight({
  renderer, scene, camera, groundAt, faces, sound, say() {}, onTake: (id) => hold(id), onLost: (what) => state.run?.lost(what), makeGun: (id) => byId[id].create(settingsFor(id)).object, onDown: () => finished(), hurrying: () => pad.hurrying(), feel: (strength, ms) => gamepad.buzz(strength, ms), over: () => !!state.run?.over && fight.player.alive,
  sight: () => (state.at === 'home' ? null : { from: camera.position, dir: chase.look, start: chase.lead, held: chase.held, first: !!state.inst?.view, scope: sights.scope }), field, squad: () => state.squad,
});
const chase = createChase({ camera, canvas: renderer.domElement, groundAt, onSteady: (on) => sights.steady(on), onFire: (on) => fight.trigger(on && listens()), reach: (from, dir, far) => fight.combat.trace(from, dir, far, { bodies: false, but: fight.player.car }).t });
const sights = createSights({ camera, chase, inst: () => state.inst, may: () => state.at !== 'home', first: () => state.first, alive: () => fight.player.alive, relax: () => gamepad.relax(), manning: () => !!fight.crew.on && !fight.crew.on.gun.auto });
const hud = createHud({ box: $('hud'), helmet: $('helmet'), scope: $('scope'), camera, fight, squad: () => state.squad, field, task: () => state.run.task() });
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), hold = (id) => state.inst.set('weapon', id), steering = { push: (right, up) => fight.crew.push(right, up), jump: () => fight.crew.leave() }; // at a heavy weapon, what would move him lays it, and in a jeep it drives that
/** Next or previous gun (n is 1 or -1), or, with exact, the nth he carries. With one on the ground at his feet, changing guns means taking that. */
function weapon(n, exact = false) {
  if (!listens() || !fight.player.alive || ((!exact || fight.crew.on || fight.drive.on) && fight.take())) return; const { inst } = state, { kit } = inst, i = kit.indexOf(inst.wanted ?? inst.weapon), to = exact ? kit[n] : kit[(Math.max(0, i) + n + kit.length) % kit.length]; if (to) hold(to);
}
const gamepad = createGamepad({
  slow: () => (fight.onFoe ? 0.6 : 1) * (1 - 0.6 * sights.scope), menu: () => state.at !== 'play',
  on: {
    move: (right, up) => listens() && pad.push(right, up), look: (yaw, pitch) => playing() && chase.turn(yaw, pitch), take: () => playing() && chase.take(), steady: (on) => sights.steady(on), fire: (on) => fight.trigger(on && listens()), pedals: (gas, brake) => fight.drive.pedals(listens() ? gas : 0, listens() ? brake : 0),
    jump: () => listens() && pad.jump(), crouch: () => listens() && fight.crouch(), check: () => listens() && fight.check(), next: () => listens() && fight.next(), use: () => listens() && fight.use(), charge: (what) => listens() && fight.charge(what), weapon, view: () => { state.first = !state.first; }, select: () => { state.first = !state.first; }, start: () => (state.at === 'play' ? pause() : screens.start()),
    nav: (x, y) => screens.move(x, y), pick: () => screens.pick(), back: () => screens.back(), connected(names) { pad.sticks = names; screens.sticks(names); }, gone() { pad.sticks = false; screens.sticks(false); chase.release(); pause(); },
  },
});

// ── Getting a run ready ───────────────────────────────────────────────────
const breath = () => new Promise((r) => setTimeout(r, 30));
/** Him and the raiders, once, for every map. Started at once, so that it is mostly done by the time somebody has picked one. */
const people = (async () => {
  const collide = (x, z, r, y) => onField(...(state.squad ? state.squad.block(x, z, r, null, y) : [x, z]), r, y), inst = await byId.trooper.create(settingsFor('trooper'), { ...ground, collide, settingsFor }); await inst.detail(1); paint(inst);
  state.squad = await createSquad({ ...ground, collide: onField, ruins: () => field().ruins, around: (x, z, r) => field().world.around(x, z, r), middle: () => [state.place.site.x, state.place.site.z], settingsFor, target: () => (state.run && !state.run.over ? fight.player : null), /* once it is decided they have nobody to fight, and lower their guns */ combat: () => fight.combat, spoils: () => fight.spoils, sound, keen: {},
    hides: (p, from) => bushed(p, from), lamps: () => { const f = field(); return f ? [...f.hearths.filter((h) => !h.out), ...f.barrels.lit, ...f.vehicles.fires] : []; },
    hooks: { fell: (m, how) => state.run?.fell(m, how), away: (m) => state.run?.away(m), noticed: (m) => state.run?.noticed(m) } });
  inst.object.visible = false; scene.add(inst.object, state.squad.object); state.inst = inst; fight.attach(inst); return true;
})(); people.catch((e) => { console.error(e); screens.fail("Couldn't load the soldiers. See the browser console."); });
function paint(inst = state.inst) { if (!inst) return; const { armor, accent } = ARMOR[records.all.armor] ?? ARMOR.olive, own = settingsFor('trooper'), first = records.all.armor === 'olive'; inst.set('armor', first ? own.armor : armor); inst.set('accent', first ? own.accent : accent); }
function dress() { paint(); hud.visor(VISOR[records.all.visor] ?? VISOR.worn); }

/** Whether a bush hides whoever is at p from somebody there, or without anybody to look, whether he is in one. It has to be close to him: from farther off one sees past it. */
function bushed(p, from) {
  const dx = from ? from.x - p.x : 0, dz = from ? from.z - p.z : 0, n = Math.hypot(dx, dz) || 1;
  for (const [x, z, s] of field()?.bushes.spots ?? []) { const u = x - p.x, v = z - p.z; if (Math.abs(u) > 3.5 || Math.abs(v) > 3.5) continue; const on = from ? Math.min(n, Math.max(0, (u * dx + v * dz) / n)) : 0; if (on < 3 && Math.hypot(u - (dx / n) * on, v - (dz / n) * on) < 0.85 * s) return true; } return false;
}
/** Nothing solid between two places on the ground, a man's eyes above it. */
const open = ([ax, az], [bx, bz]) => { const a = new THREE.Vector3(ax, groundAt(ax, az) + 1.6, az), b = new THREE.Vector3(bx, groundAt(bx, bz) + 1.4, bz); return fight.combat.clear(a, b); };
let turn = 0;
/** order: { map, seed, twist, tale (the campaign it is a leg of, if it is) }. Shows what is to be done, and builds it behind that. */
async function prepare(order) {
  try { await build(order); } catch (e) { console.error(e); if (state.order === order && !state.ready) screens.fail("Couldn't load this map. See the browser console."); }
}
async function build(order) {
  const mine = ++turn, tale = taleOf(order.tale), place = PLACES[order.map], here = tale ? placeOf(legOf(tale, records.taleOf(tale.id)), records.taleOf(tale.id)) : place, /* the map as it is in this run */ fresh = state.place !== place; state.ready = false; state.run?.dispose(); state.run = null; state.order = order; go('brief'); screens.brief({ place, plan: null, order }); const bar = (k) => { if (mine === turn) screens.progress(k); };
  bar(0.08); await breath(); if (mine !== turn) return;
  if (fresh) {
    if (state.field) { scene.remove(state.field.object); free(state.field.object); state.field.dispose(); gone.push(state.field.object); state.field = null; }
    state.place = place; state.field = byId.field.create(settingsFor('field'), place); stage.over(place); state.field.people = () => fight.combat.people(); scene.add(state.field.object);
  } else state.field.reset();
  bar(0.4); await breath(); await people; if (mine !== turn) return; const plan = (state.plan = makePlan(here, { ...order, open })); order.seed = plan.seed; order.twist = plan.twist; screens.brief({ place, plan, order });
  const made = await state.squad.ready(musterOf(plan), (k) => bar(0.4 + 0.4 * k)); if (mine !== turn) return; setUp(plan); bar(0.85); await breath(); if (mine !== turn) return;
  if (fresh || made) { state.squad.object.visible = false; await screen.warm(state.squad.object, fight.combat.sample); state.squad.object.visible = true; } if (mine !== turn) return; letGo(gone, scene); if (fresh) { hud.chart(); look(0); screen.gauge(() => draw(0)); }
  bar(1); state.ready = true; screens.ready();
}
/** Everybody and everything where this run has it. */
function setUp(plan) {
  const { place, start } = plan, { inst } = state, [x, z] = start.at, yaw = place.toward(start.at, start.look ?? [place.site.x, place.site.z]);
  pad.stop(); stage.setTime(plan.hour, plan.air); state.field.arrange(plan); fight.load = plan.supply; inst.outfit(place.kit); inst.set('weapon', place.hand ?? 'rifle'); inst.gait.reset(); inst.object.position.set(x, groundAt(x, z), z);
  if (inst.view) Object.assign(inst.view, { yaw, pitch: 0 }); inst.gait.heading = yaw; inst.object.visible = true; inst.snap(); inst.update(0, 0); chase.behind(yaw); fight.reset(); state.squad.keen = plan.keen; state.squad.reset(plan.raiders); stage.recast();
  state.run = createRun({ plan, fight, squad: state.squad, field: state.field, scene, camera, hear: (name, at, how) => SOUNDS[name] && sound.play(name, at, how), ended: (won, why) => { state.won = won; state.why = why; tail = won || fight.player.alive ? 2.6 : Infinity; calm(); }, slow: () => { drag = 1; } });
}

// ── Coming and going ──────────────────────────────────────────────────────
let manned = null, tail = Infinity, drag = 0; // tail: seconds until the last screen. drag: how slowly time goes: 1 at the last blow, then easing back to 0
const calm = () => { pad.stop(); fight.trigger(false); sights.steady(false); };
/** at: see state. Only one of the screens, or the game, has the keys and the mouse. */
function go(at) {
  state.at = at; rest = owed = 0; const on = at === 'play'; document.body.classList.toggle('play', on); document.body.classList.toggle('away', !on); chase.set(at !== 'home'); chase.eyes = true; pad.attach(on ? state.inst?.gait : null); if (!on) calm(); if (at !== 'home') camera.updateMatrixWorld();
  if (on) screens.hide(); else hud.update(0, { on: false }); $('sight').classList.toggle('off', !on);
}
/** From a click or a key, so that the browser lets it have the mouse. */
function start() { if (!state.ready) return; tail = Infinity; drag = 0; go('play'); chase.behind(state.inst.gait.heading); if (pad.sticks) chase.take(); else chase.grab(); sound.play('chamber'); }
function resume() { go('play'); if (pad.sticks) chase.take(); else chase.grab(); }
function pause() { if (!playing() || tail < 9) return; go('pause'); screens.pause({ place: state.place, order: state.order }); }
/** The run is over and he has seen how it ended: what it came to. */
function finished() {
  if (state.at !== 'play') return; const { run, order } = state, tale = taleOf(order.tale), sum = run.close(state.won), news = records.note({ map: order.map, ...sum, tale }); tail = Infinity; go('over');
  if (!tale) return screens.over({ place: state.place, order, why: state.why, sum, news });
  // A leg of a campaign: he goes on from here with what he has left, or back to where it began with what he had then
  const was = records.taleOf(tale.id), now = sum.won ? after(tale, was, { done: run.done, time: sum.time, score: sum.score, field: state.field, carry: carried() }) : { ...was, falls: was.falls + 1 }, last = over(tale, now), best = last && records.finish(tale.id, now); if (!last) records.setTale(tale.id, now);
  screens.leg({ tale, was, now, last, best, why: state.why, sum, news });
}
function home() { turn++; state.run?.dispose(); state.run = null; state.ready = false; go('home'); if (state.squad) state.squad.reset([]); screens.home(); }
/** The campaign of that name: one of ours, or the one he put together himself ('own'). */
let own = null; const taleOf = (id) => CAMPAIGNS[id] ?? (id === 'own' ? (own?.recipe === records.all.own ? own : (own = compose(records.all.own))) : null);
/** What he has on him. */
const carried = () => { const { kit, weapon } = state.inst; return { kit: [...kit], hand: weapon, rounds: Object.fromEntries(kit.map((id) => [id, fight.rounds[id]])), bombs: fight.bombs }; };
/** On with a campaign, or from its beginning. */
function tell(id, fresh = false) { if (fresh || !records.taleOf(id)) records.setTale(id, begin()); prepare(orderOf(taleOf(id), records.taleOf(id))); }
let freed = 0;
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) { freed = performance.now(); pause(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return; const key = e.key.toLowerCase();
  if (key === 'escape' && playing() && !document.pointerLockElement && performance.now() - freed > 300) return pause();
  if (key === 'm') { records.set('volume', (sound.volume = sound.volume ? 0 : 0.8)); screens.volume(); } if (key === 'v' && playing()) state.first = !state.first;
});

const screens = createScreens({ box: $('screen'), games: GAMES, records, sound, tales: () => [...Object.values(CAMPAIGNS), taleOf('own')].filter(Boolean), on: { play: prepare, tell, start, resume, home, again: (same) => { const { order } = state; prepare({ ...order, seed: same ? order.seed : undefined, twist: same ? order.twist : null }).then(() => {}); }, look: dress } });

// ── Loop ──────────────────────────────────────────────────────────────────
function resize() {
  screen.size(innerWidth, innerHeight); camera.setViewOffset(innerWidth, innerHeight, 0, 0, innerWidth, innerHeight); camera.fov = sights.fov(); camera.updateProjectionMatrix(); $('sight').style.transform = `translate(${innerWidth / 2}px, ${innerHeight / 2}px)`; if (state.run && state.ready && state.at !== 'play') draw(0);
}
addEventListener('resize', resize);
// Behind the words, before and after a run, the picture is drawn half as often, and in the end holds still: a laptop without a fan is at its best when it goes into a fight cool
const SLOWER = 1 / 40, STILL = 40; // s
const timer = new THREE.Timer(), focus = new THREE.Vector3(); let time = 0, rest = 0, owed = 0; // rest: how long there has been nothing but words to look at. owed: time that has yet to be drawn
function tick(now) {
  timer.update(now); const raw = timer.getDelta(); gamepad.update(Math.min(raw, 0.05)); if (state.at !== 'play') hud.rim(); if (state.at === 'home' || !state.run) return sound.update(raw, camera); screen.adapt(raw, { loading: !state.ready }); if (state.at === 'pause' || !state.ready) return sound.update(raw, camera); // with nothing asked of them, the wind and the water die away
  if (state.at === 'play') { rest = owed = 0; return advance(Math.min(raw, 0.05)); }
  owed += raw; if ((rest += raw) > STILL) { surroundings(sound, state.field.course, raw); sound.update(raw, camera); } else if (owed >= SLOWER) { advance(Math.min(owed, 0.05)); owed = 0; }
}
function advance(raw) {
  if (state.at === 'brief') { time += raw; sights.update(raw); chase.eyes = sights.settle(); state.inst.update(0, time); look(raw); return draw(raw); }
  // The last blow is seen slowly, and time picks up again of itself
  drag = Math.max(0, drag - raw / 1.7); const dt = raw * (1 - 0.78 * THREE.MathUtils.smoothstep(drag, 0, 0.45)); time += dt;
  if (fight.crew.on !== manned) { manned = fight.crew.on; if (manned && Math.abs(wrap(chase.yaw - manned.yaw)) > manned.gun.wide * 0.9) chase.face(manned.yaw + manned.bearing); } // stepping up to a gun with his back to where it points
  pad.divert = manned ? steering : fight.drive.on ? fight.drive : null; sights.update(dt); chase.eyes = sights.settle(); fight.ride(dt); state.inst.update(dt, time); state.squad.update(dt, time, camera); fight.update(dt, picture.height); state.run?.update(dt); pad.update(); look(dt);
  const shake = fight.combat.shake(camera.position); if (shake) { camera.rotateX(shake[0]); camera.rotateY(shake[1]); camera.rotateZ(shake[2]); camera.updateMatrixWorld(); }
  draw(dt); if ((tail -= raw) < 0) finished();
}
const look = (dt) => { const { inst } = state, { drive } = fight; if (drive.on) chase.trail(dt, drive.on.yaw, drive.turned, Math.abs(drive.on.v)); if (inst.view) chase.see(dt, inst.eyes(), inst.jarred, fight.tilt(chase.yaw)); else chase.update(dt, inst.object.position, 1.9 - (0.46 - 0.1 * inst.gait.move) * inst.gait.ducked, inst.gait); };
function draw(dt) {
  const { field: f, inst } = state; camera.updateMatrixWorld(); f.update(dt, time, stage.sunDir, camera); focus.copy(inst.object.position); focus.y += 0.9; stage.focus(focus, 1.9); stage.update(time, camera);
  hud.update(dt, { on: state.at === 'play', first: !!inst.view, yaw: chase.yaw, pitch: chase.pitch, through: sights.scope, sticks: pad.sticks }); camera.updateMatrixWorld(); if (state.at !== 'pause') surroundings(sound, f.course, dt); sound.update(dt, camera);
  f.prepare(renderer, scene, camera); stage.recast(f); picture.render(scene, camera, { sun: stage.sunDir });
}

stage.setTime(9.2); stage.setMode('field'); resize(); dress(); document.body.classList.add('away'); hud.rim(); screens.open(); await screen.time(); renderer.setAnimationLoop(tick); sound.load();
if (import.meta.env.DEV) window.workshop = { sound, get ratio() { return screen.ratio; }, get load() { return screen.load; }, state, camera, renderer, picture, stage, scene, fight, chase, pad, gamepad, hud, sights, screens, records, prepare, start, home, finished, setUp, go, draw: () => draw(0), setMenu() {}, tick: advance, screen };
