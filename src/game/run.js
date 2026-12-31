// One run at a map: what there is to do, in what order, and when it is over. Each kind of goal is a small set of steps; the rest is the same for all of them.
import { issued, scoped } from '../assets/kinds.js';
import * as THREE from 'three';
import { clamp } from '../kit/noise.js';
import { createFlag } from '../assets/flag.js';
import { createGlint } from '../assets/glint.js';
import { createScore } from './score.js';
import { createBattery } from './battery.js';
import { createConvoy } from './convoy.js';

const WINK = [0.55, 0.3]; // a sharpshooter's scope catches the light once, from this long before he shoots until this long before, s
const TAKEN = { mortar: 'They have got to a mortar. Keep moving', howitzer: 'They are back at the howitzer', machinegun: 'They have got to a machine gun', rocket: 'One of them has picked up a rocket launcher', launcher: 'One of them has picked up a grenade launcher' }; // what they have made use of
const LABEL = { mortar: 'Mortar', machinegun: 'Machine gun' }; // the heavy weapons he is shown the way to while nobody is at them
const HOLD = 4.5, NEAR = 2.8; // s it takes to change the flag, and how close he has to stay to the pole, m
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/**
 * plan: from makePlan. fight, squad, field, camera: what it is played with. hear(name, at): makes a sound. ended(won, why): called once, as it ends. slow(): the last blow, seen slowly.
 */
export function createRun({ plan, fight, squad, field, scene, camera, hear, ended, slow }) {
  const { place, twist } = plan, { player } = fight, score = createScore({ time: () => t, field: () => field }), done = new Set(), him = () => player.inst.object.position; let t = 0, over = false, said = null, still = 0; // done: names of things that count toward dares
  const [cx, cz] = [place.site.x, place.site.z], away = (x, z) => Math.hypot(him().x - x, him().z - z), up = () => squad.men.filter((m) => m.alive);
  /** What they know of him, in a few words. */
  const wind = (after = 'They are after you', none = 'They have not seen you') => (squad.roused ? after : [none, 'One of them heard something', 'They are looking about', 'They are on their guard'][squad.watch?.mood ?? 0]);
  const say = (text, long = 5) => { said = { text, until: t + long }; };
  // Their commander, in the last leg of a campaign he put together himself: it can't be won while that one lives. owed: what it would have ended with, if he didn't
  const { chief = null } = place, boss = () => (chief ? up().find((m) => m.boss) : null); let owed = null;
  const finish = (won, why) => { if (over) return; if (won && boss()) { if (!owed) { owed = why; say(`${chief} is still alive. Find him`, 6); } return; } over = true; took = t; ended(won, why); }; let took = 0;
  /** Ways in that he can't see somebody appear at, best first. */
  const eye = new THREE.Vector3(), at = new THREE.Vector3(), look = new THREE.Vector3();
  function unseen(list) { camera.getWorldDirection(look); return [...list].map((way) => { const [x, z] = way[0]; at.set(x, field.groundAt(x, z) + 1.4, z); eye.copy(camera.position); const d = at.distanceTo(eye), ahead = at.clone().sub(eye).normalize().dot(look), open = fight.combat.clear(eye, at); return { way, bad: (open && ahead > 0.35 ? (d < 90 ? 100 : 20) : 0) + (d < 26 ? 60 : 0) + plan.r() * 8 }; }).sort((a, b) => a.bad - b.bad).map(({ way }) => way); }
  /** Sends some of them in, each along a way of his own if he has one (way, and how long he hangs back, late), or in file along one of the ways. Those there is no body free for wait, and are tried again. */
  const coming = []; function send(list, ways) { list.forEach((m, i) => { const way = m.way ?? ways[i % ways.length], off = m.way ? 0 : (i % 3) - 1; coming.push({ ...m, way, off, wait: m.late ?? i * 0.7 }); }); }
  function arrive(dt) { for (let i = coming.length - 1; i >= 0; i--) { const c = coming[i]; if ((c.wait -= dt) > 0) continue; const [[x, z], ...rest] = c.way; if (squad.deploy(c.post ? { ...c, at: [x, z], beat: c.post, route: [c.post[0]] } : { weapon: c.weapon, officer: c.officer, boss: c.boss, tag: c.tag, flee: c.flee, at: [x + c.off * 1.6, z + c.off], route: rest.map(([u, v]) => [u + c.off * 1.4, v]), hold: c.hold, temper: c.temper, skin: c.skin })) coming.splice(i, 1); else c.wait = 0.8; } }
  /** Fills up some of what he has emptied, and always the rockets. */
  function restock() { const all = field.ammo.list.filter((b) => !b.out && b.left < b.most); all.sort(() => plan.r() - 0.5).filter((b) => b.kind !== 'rocket').slice(0, 3).concat(all.filter((b) => b.kind === 'rocket')).forEach((b) => field.ammo.refill(b)); }
  /** Mortars he could go to: with shells left, and nobody near them to say otherwise. far: how far off he is told of them, m. */
  const idle = (far, sign = true) => (fight.crew.on ? [] : field.heavy.list.filter((h) => LABEL[h.kind] && !h.broken && h.shells && away(h.p.x, h.p.z) < far && !up().some((m) => m.inst.object.position.distanceTo(h.p) < 12)).map((h) => ({ x: h.p.x, z: h.p.z, up: 1.7, near: 3, sign, plot: true, label: LABEL[h.kind] })));
  /** Jeeps he could take, and are near enough to be told of. */
  const parked = (far) => (fight.player.car ? [] : (field.vehicles?.his ?? []).filter((v) => !v.wreck && !v.dead && away(v.p.x, v.p.z) < far).map((v) => ({ x: v.p.x, z: v.p.z, up: 2.1, near: 5, sign: true, plot: true, label: v.name })));
  /** Whether a landmark has come down: most of what stood of it, or its upper part. */
  const { landmark } = place, tall = landmark ? field.ruins.stones.filter((s) => { const [x, z] = place.toCamp(s.p0.x, s.p0.z); return s.part !== 'litter' && s.part !== 'loose' && Math.hypot(x - landmark.x, z - landmark.z) < landmark.r && s.p0.y - field.ruins.base > (landmark.above ?? 1); }) : [];
  const ruined = () => tall.length > 0 && tall.filter((s) => s.fallen).length > tall.length * 0.55;

  const GOALS = {
    /** Clear the place, change the flag, and beat off those who come for it. */
    flag() {
      const pole = createFlag({ at: place.fromCamp(...place.flag), groundAt: field.groundAt, world: field.world }); scene.add(pole.object); let step = 'clear', k = 0, was = plan.raiders.length, more = 0, lull = 0;
      return {
        update(dt) {
          pole.update(t); const left = up().length;
          if (step === 'clear') { if (!left && !coming.length) { step = 'flag'; hear('clear', null); say('The ruins are yours'); } }
          else if (step === 'flag') {
            const near = away(pole.x, pole.z) < NEAR && player.alive, before = k; k = clamp(k + (near ? dt / HOLD : -dt / 12)); if (near && !before) hear('flag', pole.object.position); pole.raise(k);
            if (k >= 1) { step = 'wait'; lull = 5; score.goal('flag'); say('Flag up. They will want it back'); if (t < 180) done.add('fast'); }
          } else if (step === 'wait') { if ((lull -= dt) < 0) { step = 'hold'; const [first, second] = unseen(place.entries); more = was = plan.extra.length; send(plan.extra, plan.r() < 0.5 ? [first] : [first, second]); hear('horn', new THREE.Vector3(first[0][0], him().y, first[0][1])); say('Here they come', 6); } }
          else if (step === 'hold' && !left && !coming.length) finish(true, 'The ridge is yours');
        },
        last: () => step === 'hold' && !coming.length && up().length === 0,
        task() {
          const left = up().length + coming.length, camp = { x: cx, z: cz, up: 7.4, near: 17, sign: true, plot: false }, spot = { x: pole.x, z: pole.z, up: 6.1, near: 3.4, sign: true, plot: true };
          if (step === 'clear') return { title: 'Clear the ruins', line: wind('They know you are here'), left, most: was, marks: [camp] };
          if (step === 'flag') return { title: 'Raise the flag', line: k > 0 ? 'Stay by the pole' : 'In the courtyard', left: 0, most: 0, bar: k, marks: [spot] };
          if (step === 'wait') return { title: 'Hold the ruins', line: 'They will want it back', left: 0, most: 0, marks: [spot] };
          return { title: 'Hold the ruins', line: 'Beat them off', left, most: more, marks: [{ ...spot, sign: away(cx, cz) > 24 }] };
        },
        dispose: () => pole.dispose(),
      };
    },
    /** Keep the place through one wave after another, with a breather and something to shoot with in between. */
    waves() {
      const { waves } = plan; let n = -1, quiet = true, lull = 11, most = 0, since = 0; const last = () => n === waves.length - 1;
      return {
        update(dt) {
          const left = up().length + coming.length; since += dt;
          if (quiet) { if ((lull -= dt) > 0) return; const w = waves[++n], ways = w.ways.map((i) => place.entries[i]); quiet = false; since = 0; most = w.men.length; send(w.men, ways); hear('horn', new THREE.Vector3(ways[0][0][0], him().y, ways[0][0][1])); say(w.say, 7); return; }
          if (!left && last()) return finish(true, 'The crossing is yours');
          if (!left || (left < 2 && since > 45 && !last())) { quiet = true; lull = left ? 2 : 10; score.goal('wave'); hear('clear', null); restock(); say(last() ? '' : 'That was all of them, for now', 5); } // one who hangs back doesn't hold up the rest
        },
        last: () => last() && !quiet && !coming.length && up().length === 0,
        task() {
          const left = up().length + coming.length, camp = { x: cx, z: cz, up: 6, near: 22, sign: away(cx, cz) > 30, plot: false };
          return quiet ? { title: 'Hold the crossing', line: n < 0 ? 'They will come over the river' : `Next in ${Math.max(1, Math.ceil(lull))}`, left: 0, most: 0, marks: [camp, ...idle(60)] } : { title: `Wave ${n + 1} of ${waves.length}`, line: 'Hold the crossing', left, most, marks: [camp, ...idle(60, false)] };
        },
        dispose() {},
      };
    },
    /** Blow up their fuel, wherever they keep it, and get out by the far side. */
    dumps() {
      const dumps = plan.dumps.map((d) => ({ ...d, gone: false })), [ex, ez] = plan.exit, { list } = field.barrels; let step = 'blow', wait = 3, quiet = true, lit = false; // lit: the first drum has gone. quiet: nobody had seen him until then; the bang itself doesn't count
      return {
        update(dt) {
          if (!lit && !(lit = list.some((b) => b.gone))) quiet = !done.has('seen');
          for (const d of dumps) if (!d.gone && list.slice(d.from, d.from + d.n).filter((b) => b.gone).length >= d.n * 0.6) {
            d.gone = true; score.goal('dump'); const left = dumps.filter((o) => !o.gone).length; if (left === dumps.length - 1 && quiet) done.add('ghost'); if (left) { say(left > 1 ? 'Two to go' : 'One to go'); hear('clear', null); } else { step = 'out'; slow(); say('All gone. Get out', 6); }
          }
          if (step !== 'out') return; if (wait > 0 && (wait -= dt) <= 0) { const ways = unseen(place.entries).filter((w) => Math.hypot(w[0][0] - ex, w[0][1] - ez) > 25); send(plan.extra, ways.slice(0, 2)); hear('horn', new THREE.Vector3(ways[0][0][0], him().y, ways[0][0][1])); say('More of them on the way', 6); }
          if (away(ex, ez) < 4.5 && player.alive) { if (t < 300) done.add('quick'); finish(true, 'Out, and nothing left behind'); }
        },
        last: () => false,
        task() {
          const left = dumps.filter((d) => !d.gone); if (step === 'out') return { title: 'Get out', line: wind('They are after you', 'Nobody on your heels'), left: 0, most: 0, marks: [{ x: ex, z: ez, up: 2.6, near: 4, sign: true, plot: true, label: 'Way out' }] };
          return { title: 'Blow up the fuel', line: !up().length ? 'Nobody left to stop you' : wind('They are after you', done.has('seen') ? 'They have lost you' : 'They have not seen you'), left: left.length, most: dumps.length, marks: left.map((d) => ({ x: d.x, z: d.z, up: 1.9, near: 6, sign: true, plot: true })) };
        },
        dispose() {},
      };
    },
    /** Shoot the officers. One who knows he is hunted makes a run for it. */
    marks() {
      const { spare, boss = null, known = false } = place.officers, late = [...plan.late], here = plan.raiders.filter((m) => m.tag === 'officer').length, n = here + late.length, his = () => up().filter((m) => m.tag === 'officer'), few = ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight']; let gone = 0, got = 0, on = here, fell = 1e9; // on: how many have been here so far. fell: since when there has been nobody left
      return {
        away(m) { if (m.tag !== 'officer') return; gone++; if (m.boss) return finish(false, `${boss} got away`); if (gone <= spare) say(gone === spare ? 'Another one away, and that has to be the last' : 'One of them got away'); },
        update() {
          const left = his().length; if (on - left - gone > got) { got = on - left - gone; if (left || late.length) hear('clear', null); } if (gone > spare) return finish(false, 'Too many got away');
          // The others get there in their own time, or sooner when there is nobody left to shoot at
          if (late.length && t > (left ? late[0].after : Math.min(late[0].after, fell + 5))) { const { men } = late.shift(); men.forEach((m) => squad.deploy(m)); on++; say('Another officer is coming in, with an escort', 6); fell = 1e9; return; }
          if (left) fell = 1e9; else fell = Math.min(fell, t); if (!left && !late.length && t > 1) { if (!gone) done.add('all'); finish(true, gone ? `${few[got]} out of ${few[n].toLowerCase()}` : `All ${few[n].toLowerCase()} of them`); }
        },
        fell(m) { if (m.boss) say(`That was ${boss}. Now the rest of them`, 6); },
        last: () => his().length === 0 && !late.length && gone <= spare,
        task() { const list = his(); return { title: 'Shoot the officers', line: gone > spare ? 'Too many got away' : list.some((m) => m.alert && !(m.skulk > 0)) ? 'One of them is running for it' : list.some((m) => m.alert) ? 'They have gone into hiding' : wind('They know somebody is up here'), left: list.length + late.length, most: n, marks: list.map((m) => { const p = m.inst.object.position; return { x: p.x, z: p.z, y: p.y, up: 2.5, near: 6, sign: true, plot: false, label: known && m.boss ? boss : 'Officer' }; }) }; },
        dispose() {},
      };
    },
    /**
     * Put their howitzers out of action, by breaking them or by leaving nobody to work them. They shell him as soon as they know where he is: from the smoke of a mortar or a rocket, from his shooting for long from one place, or because one of them has him in view.
     * Other men take over a gun whose crew is down, as long as there are any.
     */
    guns() {
      const { crew } = fight, all = field.heavy.list.filter((h) => h.kind === 'howitzer'), tubes = field.heavy.list.filter((h) => h.kind === 'mortar'), out = new Set(), enemy = shellers(all), mine = new Set(), { relief } = plan, wait = relief.pairs ? place.battery.relief.after : null, empty = new Map(), hurt = new Map(), shells = () => tubes.reduce((n, h) => n + h.shells, 0), full = shells();
      let shot = null, fell = -9, sent = 0, spent = fight.spent, loud = 0, view = 0, look = 2, pairs = relief.pairs; // mine: his rounds in the air. fell: when one last came down. empty: guns with nobody left, and since when. loud: how much he has given himself away by shooting. view: how many looks in a row one of them has had him in sight
      const LOUD = { rocket: 1, sniper: 0.55, launcher: 0.5, rifle: 0.1, shotgun: 0.2, handgun: 0.12, mk14: 0.35, m249: 0.1, makarov: 0.12, ak: 0.1, rpk: 0.1, svd: 0.5 }, tagged = (h) => up().some((m) => m.tag === `crew${h.index}`) || coming.some((c) => c.tag === `crew${h.index}`), manned = () => all.some((h) => !h.broken && enemy.crew(h).length), spot = (why) => { if (!enemy.known && manned()) say(why, 5); enemy.spot(him()); };
      const silence = (h, how) => {
        out.add(h); score.goal('gun'); if (h.broken && t - fell > 0.9 && away(h.p.x, h.p.z) < 16) done.add('byhand'); const left = all.length - out.size; if (!left) { if (full - shells() <= 8) done.add('thrift'); slow(); return finish(true, 'The valley is quiet'); }
        hear('clear', null); const more = sent++ < 2; say(`${how}${left > 1 ? (more ? '. They are sending men across' : `. ${left} to go`) : '. One left'}`, 7); if (more) { const ways = unseen(place.entries); send(plan.extra, [ways[0]]); }
      };
      return {
        update(dt) {
          // What tells them where he is
          if (crew.out.shot && crew.out.shot !== shot) { shot = crew.out.shot; mine.add(shot); spot('They have seen your smoke'); } for (const g of mine) if (!fight.combat.grenades.includes(g)) { mine.delete(g); fell = t; }
          loud = Math.max(0, loud - dt / 16); if (fight.spent > spent) { loud += (fight.spent - spent) * (LOUD[player.inst.weapon] ?? 0.1); spent = fight.spent; if (loud >= 1) { loud = 0.4; spot('They have seen where you are shooting from'); } }
          if ((look -= dt) < 0) { look = 2; view = up().some((m) => m.alert && m.sight && (enemy.known || !m.serves) && m.inst.object.position.distanceTo(him()) < 95) ? view + 1 : 0; if (view > 1) spot('One of them has you in sight, and is calling it in'); }
          enemy.update(dt);
          for (const h of all) {
            if (out.has(h)) continue; if (h.broken) { silence(h, 'That is one of them'); if (out.size === all.length) return; continue; }
            if (h.hurt > (hurt.get(h) ?? 0) + 0.3) { hurt.set(h, h.hurt); say('That hit it. Once more', 4); }
            if (tagged(h)) { empty.delete(h); continue; }
            // Nobody left at it: somebody else has to take over, if there is anybody
            if (!empty.has(h)) { empty.set(h, wait && pairs > 0 ? wait[0] + plan.r() * (wait[1] - wait[0]) : 0); if (empty.get(h)) { pairs--; say('Nobody left at that gun. It won\'t be for long', 6); } }
            if (!empty.get(h)) { silence(h, 'Nobody left to work that one'); if (out.size === all.length) return; continue; }
            const left = empty.get(h) - dt; if (left > 0) { empty.set(h, left); continue; }
            empty.delete(h); const back = [h.p.x + Math.sin(h.yaw + Math.PI) * 24, h.p.z + Math.cos(h.yaw + Math.PI) * 24]; send(relief.pairOf(h.index, 3).map((m) => ({ ...m, post: m.beat })), [[back]]); say('New men are running to a howitzer', 5);
          }
        },
        last: () => false,
        task() {
          const left = all.filter((h) => !out.has(h)), bare = left.find((h) => !h.broken && !enemy.crew(h).length), some = shells(), near = tubes.filter((h) => h.shells).sort((a, b) => away(a.p.x, a.p.z) - away(b.p.x, b.p.z));
          return { title: 'Silence the howitzers', line: crew.on ? 'Lay the ring on a howitzer' : enemy.flying.length ? 'Shells coming in. Move' : bare ? 'One of them has nobody at it' : some ? enemy.known ? 'They know where you are. Move' : 'Mortars on this side, or a rifle' : 'No mortar shells left. Shoot their crews', left: left.length, most: all.length, marks: [
            ...left.map((h) => ({ x: h.p.x, z: h.p.z, up: 2.4, near: 7, sign: true, plot: true, label: enemy.crew(h).length ? 'Howitzer' : 'No crew' })), ...(crew.on ? [] : near.map((h, i) => ({ x: h.p.x, z: h.p.z, up: 1.7, near: 3, sign: i < 2, plot: true, label: 'Mortar' })))] };
        },
        dispose() {},
      };
    },
    /** Take their howitzer, then use it on their fuel and on whoever comes for it. */
    gun() {
      const h = field.heavy.list[0], enemy = shellers([h]), dumps = plan.dumps.map((d) => ({ ...d, gone: false })), { list } = field.barrels; let step = 'take', wait = 3.5, sent = 0, had = h.shells;
      return {
        update(dt) {
          for (const d of dumps) if (!d.gone && list.slice(d.from, d.from + d.n).filter((b) => b.gone).length >= d.n * 0.6) { d.gone = true; score.goal('dump'); const left = dumps.filter((o) => !o.gone).length; if (step === 'take') continue; if (left) { hear('clear', null); say(left > 1 ? 'Two dumps to go' : 'One dump to go'); } else { if (had - h.shells <= 4) done.add('gunner'); say('That was all their fuel. Now the rest of them', 6); } }
          if (step === 'take') { enemy.update(dt); if (h.owner === player) { step = 'turn'; had = h.shells; score.goal('take'); hear('clear', null); say('The gun is yours. Their fuel is in the valley', 7); } return; }
          enemy.update(dt); const left = up().length + coming.length; if (sent < 2 && (wait -= dt) <= 0 && (!sent || left < 3)) { sent++; wait = 6; const ways = [...place.entries].sort(() => plan.r() - 0.5); send(plan.extra, ways.slice(0, 2)); hear('horn', new THREE.Vector3(ways[0][0][0], him().y, ways[0][0][1])); say(sent > 1 ? 'More of them, up the slope' : 'They want it back. Up the slope', 6); }
          if (sent > 1 && !left && dumps.every((d) => d.gone)) finish(true, 'The hill is yours');
        },
        last: () => step === 'turn' && sent > 1 && !coming.length && !up().length && dumps.every((d) => d.gone),
        task() {
          const men = up().length + coming.length, left = dumps.filter((d) => !d.gone); if (step === 'take') { const idle = !enemy.crew(h).length; return { title: 'Take the howitzer', line: idle ? 'Nobody at the gun. Man it' : enemy.flying.length ? 'Shell coming in. Keep moving' : 'It has you in sight', left: 0, most: 0, marks: [{ x: h.p.x, z: h.p.z, up: 2.3, near: 4, sign: true, plot: true, label: 'Howitzer' }] }; }
          const marks = left.map((d) => ({ x: d.x, z: d.z, up: 2, near: 6, sign: true, plot: true, label: 'Fuel' })); if (fight.crew.on !== h) marks.push({ x: h.p.x, z: h.p.z, up: 2.3, near: 4, sign: true, plot: true, label: 'Howitzer' });
          return { title: left.length ? 'Blow up the fuel' : 'Beat them off', line: men ? `${men} of them on the hill` : 'Nobody in sight', left: left.length || men, most: left.length ? dumps.length : men, marks };
        },
        dispose() {},
      };
    },
    /** Along a road, from one of their posts to the next: clear it, stand at it, and go on. Their mortars have the road covered, and he who stays too long in one place gets company from behind. */
    road() {
      const { stops } = plan, { behind } = place, of = (i) => up().filter((m) => m.tag?.startsWith(`post${i}`)), near = (i, r) => of(i).filter((m) => { const p = m.inst.object.position; return Math.hypot(p.x - stops[i].at[0], p.z - stops[i].at[1]) < r; }), ahead = [];
      const tubes = stops.map((s, i) => { if (s.tube === null) return null; const h = field.heavy.list[s.tube]; return Object.assign(shellers([h], () => of(i).filter((m) => m.tag.endsWith('crew') && m.inst.object.position.distanceTo(h.p) < 5.5)), { h, look: 0 }); }); let n = 0, rest = 0, sent = 0, told = false, had = stops[0].men.length; // rest: how long he has been hanging about where he was last, s
      return {
        update(dt) {
          for (let i = ahead.length - 1; i >= 0; i--) if (squad.deploy(ahead[i])) ahead.splice(i, 1);
          // A mortar's crew are told as soon as anybody at their post knows of him, and keep a lookout down the road besides
          const e = tubes[n]; if (e) { if ((e.look -= dt) < 0) { e.look = 1.2; const d = him().distanceTo(e.h.p), was = e.known; if (e.crew(e.h).length && !e.h.broken && (of(n).some((m) => m.alert) || (d < place.lookout && rest === 0))) { e.spot(him()); if (!was && d > place.battery.near) say('A mortar has the road in its sights. Keep moving', 6); } } e.update(dt); }
          const { at } = stops[n]; if (player.alive && away(...at) < 7 && !near(n, 26).length) {
            score.goal('way'); n++; if (n === stops.length) { slow(); return finish(true, 'The road is yours'); }
            hear('clear', null); say(`${stops[n - 1].name} is yours. On to ${stops[n].name[0].toLowerCase()}${stops[n].name.slice(1)}`, 7); rest = 0.01; told = false; had = stops[n].men.length; if (stops[n + 1]) ahead.push(...stops[n + 1].men);
          }
          if (n && rest > 0) { const was = stops[n - 1]; if (away(...was.at) > 24) rest = 0; else if ((rest += dt) > behind.after && sent < behind.most) { rest = 0.01; sent++; const ways = unseen(was.back); send(was.after, [ways[0]]); hear('horn', new THREE.Vector3(ways[0][0][0], him().y, ways[0][0][1])); say('Men coming up the road behind you', 6); } else if (!told && rest > behind.after * 0.6 && sent < behind.most) { told = true; say('Time to go. Somebody will have heard that', 6); } }
        },
        last: () => false,
        task() {
          const s = stops[n] ?? stops.at(-1), men = of(Math.min(n, stops.length - 1)), d = away(...s.at), shell = tubes[n]?.flying.length, line = shell ? 'Mortar shell coming in. Keep moving' : d > 34 && !men.some((m) => m.alert) ? s.line : men.length ? (men.some((m) => m.alert) ? 'Clear them out' : wind('They have not seen you')) : 'Clear. Get to the marker';
          return { title: `Waypoint ${Math.min(n + 1, stops.length)} of ${stops.length}`, line, left: d < 46 || men.some((m) => m.alert) ? men.length : 0, most: had, marks: [{ x: s.at[0], z: s.at[1], up: 2.7, near: 5, sign: true, plot: true, label: s.name }, ...(tubes[n]?.known && men.length ? [{ x: tubes[n].h.p.x, z: tubes[n].h.p.z, up: 1.6, near: 5, sign: false, plot: true }] : []), ...idle(32), ...parked(45)] };
        },
        dispose() {},
      };
    },
    /** As many of them as there are, as fast as they come. */
    rampage() {
      const { total, most } = place.horde; let more = total - plan.raiders.length, k = 0; const left = () => more + up().length + coming.length;
      return {
        update() { if (more > 0 && up().length + coming.length < most) { const n = Math.min(more, 2), ways = unseen(place.entries); more -= n; send(Array.from({ length: n }, () => issued({ ...(k++ % 7 === 5 ? { weapon: 'launcher' } : k % 9 === 4 ? { weapon: 'sniper' } : { weapon: k % 2 ? 'shotgun' : 'handgun' }), hold: k % 9 === 4 ? 40 : 9 + (k % 3) * 3, temper: k % 9 === 4 ? 'wary' : k % 3 ? 'bold' : 'steady' }, k)), ways.slice(0, 2)); if (k % 8 === 2) hear('horn', new THREE.Vector3(ways[0][0][0], him().y, ways[0][0][1])); } if (!left()) finish(true, 'Nobody left to shoot'); },
        last: () => left() === 0,
        task() { const n = left(); return { title: 'Leave nobody standing', line: `${n} to go`, left: 0, most: 0, bar: Math.max(0.001, 1 - n / total), marks: [] }; },
        dispose() {},
      };
    },
    /** Four vehicles come along the road, and don't stop until one of them has to. If the first gets past, it is lost. Then burn them all, and see to those who were in them. See convoy.js. */
    convoy() {
      const WARN = 90; // how far from getting away, m, before it says so
      const { after, past } = place.convoy, { vehicles } = field, exit = vehicles.along(past), con = createConvoy({ plan, fight, squad, field, hear }), { cars } = con; let step = 'set', gone = 0, told = false, least = plan.convoy.men.length; const standing = () => cars.filter((v) => !v.wreck), room = () => past - cars[0].s, low = (v) => v.name.toLowerCase(), left = () => up().length + con.waiting, STATE = (v) => (v.fire ? 'on fire' : v.hurt > 0.3 ? 'crippled' : 'to go');
      return {
        update(dt) {
          con.update(dt); if (cars.length && con.gunner && !con.gunner.alive && !con.fired) done.add('gunner');
          if (step === 'set') { if (t < after) return; step = 'come'; vehicles.roll(); say('Engines, to the west. Stop one, and they all stop', 6); return; }
          if (step === 'come') { const { stood } = con;
            if (stood) { step = 'fight'; score.goal('halt'); hear('clear', null); say(stood.how === 'driver' ? `The ${low(stood.v)} is off the road. They are stopping` : `The ${low(stood.v)} is ${stood.v.wreck ? 'gone' : 'finished'}. They are stopping`, 5); }
            else if (room() < 0 || cars[0].gone) return finish(false, 'The convoy got past you'); else if (!told && con.alarmed) { told = true; if (room() > WARN) say('They know, and they are not stopping', 3); } return;
          }
          const now = cars.length - standing().length; if (now > gone) { score.goal('vehicle', now - gone); gone = now; const last = standing(); if (last.length) say(last.length === 1 ? `Only the ${low(last[0])} left` : `${last.length} vehicles to go`, 4); else if (left()) say('That is all four. Now the rest of them', 5); }
          if (left() < least) least = left(); if (!standing().length && !left()) finish(true, 'Nothing got through');
        },
        last: () => step === 'fight' && !standing().length && !left(),
        task() {
          const rest = standing(), men = left();
          const out = { x: exit.x, z: exit.z, y: field.groundAt(exit.x, exit.z), up: 2.4, near: 4, sign: true, plot: true, label: 'They get away' }; if (step === 'set') return { title: 'Lie in wait', line: `Convoy in ${clock(Math.max(0, after - t) + 0.99)}`, left: 0, most: 0, marks: [out] };
          const marks = rest.filter((v) => v.here).map((v) => ({ x: v.p.x, z: v.p.z, y: v.p.y, up: v.kind === 'jeep' ? 2.7 : 3.5, near: 5, sign: step === 'fight' || v.i === 0, plot: true, label: step === 'fight' ? v.name : 'Convoy' }));
          if (step === 'come') return { title: 'Stop the convoy', line: room() < WARN ? `${Math.max(0, Math.ceil(room()))} m and they are past you` : 'Shoot a driver, or blow one up', left: 0, most: 0, marks: [...marks, out] };
          return { title: rest.length ? 'Destroy the convoy' : 'Finish them', line: rest.length ? rest.length > 2 ? `${rest.length} vehicles to go` : rest.map((v) => `${v.name} ${STATE(v)}`).join('. ') : `${men} to go`, left: men, most: plan.convoy.men.length, marks };
        },
        dispose() {},
      };
    },
  };
  /** The raiders' howitzers or mortars, and who is at each: see battery.js. */
  function shellers(guns, crew = (h) => up().filter((m) => (m.tag === `crew${h.index}` || h.taken === m) && m.inst.object.position.distanceTo(h.p) < 5.5)) { const b = createBattery({ guns, crew, him, alive: () => player.alive, combat: fight.combat, field, hear, rules: place.battery, r: plan.r }); return Object.assign(b, { crew }); }
  const glint = createGlint(); scene.add(glint.object); fight.spoils && (fight.spoils.big = place.goal === 'gun'); // the scope of whichever of their snipers is about to shoot
  plan.r.one = (l) => l[Math.floor(plan.r() * l.length)];
  if (!GOALS[place.goal]) throw new Error(`${place.id} has the goal “${place.goal}”. There is no such thing in GOALS, in run.js`); const goal = GOALS[place.goal]();
  if (place.opening) say(place.opening, 8);
  const TOLD = { sharp: 'A sharpshooter is out there', bounty: 'One of them carries papers. Marked on your map' }; if (TOLD[twist]) say(TOLD[twist], 9);

  return {
    plan, score, done, get time() { return t; }, get over() { return over; },
    update(dt) { t += dt; still = squad.roused || squad.watch?.mood > 1 ? still + dt : still; { const m = up().filter((o) => scoped(o.post?.weapon)).sort((a, b) => squad.sure(a) - squad.sure(b))[0]; glint.update(m?.inst ?? null, camera, dt, m && squad.sure(m) < WINK[0] && squad.sure(m) > WINK[1] ? 1 : 0); } if (over) return; arrive(dt); if (!owed) goal.update(dt); else if (!boss()) finish(true, owed); if (!player.alive) finish(false, 'You went down'); },
    fell(m, how) {
      still = 0;
      score.fell(m, { ...how, tag: m.tag }, { airborne: how.by === 'shot' && player.inst.gait.airborne }); if (fight.crew.on?.kind === 'howitzer' && score.lately >= 3) done.add('three'); if (fight.crew.on?.kind === 'mortar' && how.by === 'blast') done.add('tube'); if (m.tag === 'bounty') { done.add('papers'); say('You have the papers'); } goal.fell?.(m); if (chief && m.boss) say(`That was ${chief}`, 6);
      if (!over && (owed ? m.boss : goal.last())) slow();
    },
    /** They have made use of something he left. */
    lost(what) { if (!over && TAKEN[what]) say(TAKEN[what], 5); },
    away(m) { goal.away?.(m); if (m.tag === 'bounty') say('The papers got away'); },
    noticed(m) { done.add('seen'); if (m.tag === 'bounty') say('The one with the papers is running'); },
    /** Something for the goal to know about: 'burst' (a fuel drum went up, at p). */
    tell(what, p) { goal.tell?.(what, p); },
    /** For the display: see play/hud.js. */
    task() {
      const him = boss(), now = owed ? { title: `Find ${chief}`, line: 'It isn’t over while he lives', left: 0, most: 0, marks: [] } : goal.task(), prize = up().find((m) => m.tag === 'bounty'), line = said && t < said.until ? said.text : now.line, marks = [...now.marks]; if (prize) { const p = prize.inst.object.position; marks.push({ x: p.x, z: p.z, y: p.y, up: 2.3, near: 4, sign: true, plot: false, label: 'Papers' }); } if (him) { const p = him.inst.object.position; marks.push({ x: p.x, z: p.z, y: p.y, up: 2.5, near: 6, sign: true, plot: !!owed, label: chief }); }
      // The last one or two of them, when nobody has fallen for a while: where to look
      const rest = up(); if (still > 40 && !coming.length && rest.length < 3) for (const m of rest) if (m !== prize && m !== him) { const p = m.inst.object.position; marks.push({ x: p.x, z: p.z, y: p.y, up: 2.3, near: 4, sign: true, plot: false }); }
      return { ...now, marks, line, cheer: score.cheer };
    },
    /** What he did, for the last screen. */
    close(won) {
      const down = ruined(); if (down) done.add('tower'); if (!fight.spent) done.add('noguns'); if (fight.worst >= 1) done.add('unhurt'); if (!down) done.add('standing'); if (score.twice) done.add('twice'); if (score.count.check >= 3) done.add('butts'); if (score.count.tree) done.add('timber');
      if (fight.spent <= (place.sparing ?? 6)) done.add('sparing'); if (score.count.head >= 3) done.add('heads'); if (score.most >= 5) done.add('five'); if (took < (place.brisk ?? 0)) done.add('brisk');
      const wreck = score.damage(down ? landmark.name : null); score.more(wreck.worth); if (won) score.goal('win'); const quick = won ? score.timed(took, place.par) : 0;
      return { won, time: took, clock: clock(took), score: score.points, quick, damage: wreck.text, down: score.count.down, style: score.sum(), shots: fight.spent, dares: place.dares.map(([, id]) => id).filter((id) => done.has(id)) };
    },
    dispose() { goal.dispose(); glint.dispose(); },
  };
}
