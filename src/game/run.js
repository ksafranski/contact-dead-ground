// One run at a map: what there is to do, in what order, and when it is over. Each kind of goal is a small set of steps; the rest is the same for all of them.
import * as THREE from 'three';
import { clamp } from '../kit/noise.js';
import { createFlag } from '../assets/flag.js';
import { createGlint } from '../assets/glint.js';
import { RAMPAGE } from './plan.js';
import { createScore } from './score.js';

const WINK = [0.55, 0.3]; // a sharpshooter's scope catches the light once, from this long before he shoots until this long before, s
const HOLD = 4.5, NEAR = 2.8; // s it takes to change the flag, and how close he has to stay to the pole, m
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/**
 * plan: from makePlan. fight, squad, field, camera: what it is played with. hear(name, at): makes a sound. ended(won, why): called once, as it ends. slow(): the last blow, seen slowly.
 */
export function createRun({ plan, fight, squad, field, scene, camera, hear, ended, slow }) {
  const { place, kind, twist } = plan, { player } = fight, score = createScore({ time: () => t, field: () => field }), done = new Set(), him = () => player.inst.object.position; let t = 0, over = false, said = null, still = 0; // done: names of things that count toward dares
  const [cx, cz] = [place.site.x, place.site.z], away = (x, z) => Math.hypot(him().x - x, him().z - z), up = () => squad.men.filter((m) => m.alive);
  const say = (text, long = 5) => { said = { text, until: t + long }; };
  const finish = (won, why) => { if (over) return; over = true; took = t; ended(won, why); }; let took = 0;
  /** Ways in that he can't see somebody appear at, best first. */
  const eye = new THREE.Vector3(), at = new THREE.Vector3(), look = new THREE.Vector3();
  function unseen(list) { camera.getWorldDirection(look); return [...list].map((way) => { const [x, z] = way[0]; at.set(x, field.groundAt(x, z) + 1.4, z); eye.copy(camera.position); const d = at.distanceTo(eye), ahead = at.clone().sub(eye).normalize().dot(look), open = fight.combat.clear(eye, at); return { way, bad: (open && ahead > 0.35 ? (d < 90 ? 100 : 20) : 0) + (d < 26 ? 60 : 0) + plan.r() * 8 }; }).sort((a, b) => a.bad - b.bad).map(({ way }) => way); }
  /** Sends some of them in along one of the ways. Those there is no body free for wait, and are tried again. */
  const coming = []; function send(list, ways) { list.forEach((m, i) => { const way = ways[i % ways.length], off = (i % 3) - 1; coming.push({ ...m, way, off, wait: i * 0.7 }); }); }
  function arrive(dt) { for (let i = coming.length - 1; i >= 0; i--) { const c = coming[i]; if ((c.wait -= dt) > 0) continue; const [[x, z], ...rest] = c.way; if (squad.deploy(c.post ? { ...c, at: [x, z], beat: c.post, route: [c.post[0]] } : { weapon: c.weapon, tag: c.tag, flee: c.flee, at: [x + c.off * 1.6, z + c.off], route: rest.map(([u, v]) => [u + c.off * 1.4, v]), hold: c.hold, temper: c.temper, skin: c.skin })) coming.splice(i, 1); else c.wait = 0.8; } }
  /** Fills up some of what he has emptied. */
  function restock() { const all = field.ammo.list.filter((b) => !b.out && b.left < b.most); all.sort(() => plan.r() - 0.5).slice(0, 3).forEach((b) => field.ammo.refill(b)); }
  /** Whether a landmark has come down: most of what stood of it, or its upper part. */
  const { landmark } = place, tall = landmark ? field.ruins.stones.filter((s) => { const [x, z] = place.toCamp(s.p0.x, s.p0.z); return s.part !== 'litter' && s.part !== 'loose' && Math.hypot(x - landmark.x, z - landmark.z) < landmark.r && s.p0.y - field.ruins.base > (landmark.above ?? 1); }) : [];
  const ruined = () => tall.length > 0 && tall.filter((s) => s.fallen).length > tall.length * 0.55;

  const GOALS = {
    /** Clear the place, change the flag, and beat off those who come for it. */
    flag() {
      const pole = createFlag({ at: place.fromCamp(...place.flag), groundAt: field.groundAt, world: field.world }); scene.add(pole.object); let step = 'clear', k = 0, was = plan.raiders.length, more = 0, lull = 0, flown = 0;
      return {
        update(dt) {
          pole.update(t); const left = up().length;
          if (step === 'clear') { if (!left && !coming.length) { step = 'flag'; hear('clear', null); say('The ruins are yours'); } }
          else if (step === 'flag') {
            const near = away(pole.x, pole.z) < NEAR && player.alive, before = k; k = clamp(k + (near ? dt / HOLD : -dt / 12)); if (near && !before) hear('flag', pole.object.position); pole.raise(k);
            if (k >= 1) { step = 'wait'; flown = t; lull = 5; score.goal('flag'); say('Flag up. They will want it back'); if (t < 180) done.add('fast'); }
          } else if (step === 'wait') { if ((lull -= dt) < 0) { step = 'hold'; const [first, second] = unseen(place.entries); more = was = plan.extra.length; send(plan.extra, plan.r() < 0.5 ? [first] : [first, second]); hear('horn', new THREE.Vector3(first[0][0], him().y, first[0][1])); say('Here they come', 6); } }
          else if (step === 'hold' && !left && !coming.length) finish(true, 'The ridge is yours');
        },
        last: () => step === 'hold' && !coming.length && up().length === 0,
        task() {
          const left = up().length + coming.length, camp = { x: cx, z: cz, up: 7.4, near: 17, sign: true, plot: false }, spot = { x: pole.x, z: pole.z, up: 6.1, near: 3.4, sign: true, plot: true };
          if (step === 'clear') return { title: 'Clear the ruins', line: squad.roused ? 'They know you are here' : 'They have not seen you', left, most: was, marks: [camp] };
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
          return quiet ? { title: 'Hold the crossing', line: n < 0 ? 'They will come over the river' : `Next in ${Math.max(1, Math.ceil(lull))}`, left: 0, most: 0, marks: [camp] } : { title: `Wave ${n + 1} of ${waves.length}`, line: 'Hold the crossing', left, most, marks: [camp] };
        },
        dispose() {},
      };
    },
    /** Blow up their fuel, wherever they keep it, and get out by the far side. */
    dumps() {
      const dumps = plan.dumps.map((d) => ({ ...d, gone: false })), [ex, ez] = plan.exit, { list } = field.barrels; let step = 'blow', wait = 3;
      return {
        update(dt) {
          for (const d of dumps) if (!d.gone && list.slice(d.from, d.from + d.n).filter((b) => b.gone).length >= d.n * 0.6) {
            d.gone = true; score.goal('dump'); const left = dumps.filter((o) => !o.gone).length; if (left === dumps.length - 1 && !done.has('seen')) done.add('ghost'); if (left) { say(left > 1 ? 'Two to go' : 'One to go'); hear('clear', null); } else { step = 'out'; slow(); say('All gone. Get out', 6); }
          }
          if (step !== 'out') return; if (wait > 0 && (wait -= dt) <= 0) { const ways = unseen(place.entries).filter((w) => Math.hypot(w[0][0] - ex, w[0][1] - ez) > 25); send(plan.extra, ways.slice(0, 2)); hear('horn', new THREE.Vector3(ways[0][0][0], him().y, ways[0][0][1])); say('More of them on the way', 6); }
          if (away(ex, ez) < 4.5 && player.alive) { if (t < 300) done.add('quick'); finish(true, 'Out, and nothing left behind'); }
        },
        last: () => false,
        task() {
          const left = dumps.filter((d) => !d.gone); if (step === 'out') return { title: 'Get out', line: squad.roused ? 'They are after you' : 'Nobody on your heels', left: 0, most: 0, marks: [{ x: ex, z: ez, up: 2.6, near: 4, sign: true, plot: true, label: 'Way out' }] };
          return { title: 'Blow up the fuel', line: squad.roused ? 'They are after you' : !up().length ? 'Nobody left to stop you' : done.has('seen') ? 'They have lost you' : 'They have not seen you', left: left.length, most: dumps.length, marks: left.map((d) => ({ x: d.x, z: d.z, up: 1.9, near: 6, sign: true, plot: true })) };
        },
        dispose() {},
      };
    },
    /** Ninety seconds, all the grenades he likes, and nothing that has to be left standing. */
    rampage() {
      let last = 10, wait = 4; return {
        update(dt) {
          const left = RAMPAGE - t; if (left <= last && last > 0) { last--; hear('tick', null); } if (left <= 0) { hear('horn', null); return finish(true, 'Time’s up'); }
          if (up().length + coming.length < 4 && (wait -= dt) < 0) { wait = 5; send([plan.r.one(plan.raiders)], unseen(place.entries).slice(0, 1)); }
        },
        last: () => false, task: () => ({ title: clock(Math.max(0, Math.ceil(RAMPAGE - t))), line: 'Wreck everything', left: 0, most: 0, bar: 1 - t / RAMPAGE, marks: [] }), dispose() {},
      };
    },
  };
  const glint = twist === 'sharp' ? createGlint() : null; if (glint) scene.add(glint.object);
  plan.r.one = (l) => l[Math.floor(plan.r() * l.length)];
  const goal = (GOALS[kind === 'rampage' ? 'rampage' : place.goal] ?? GOALS.flag)();
  const TOLD = { sharp: 'A sharpshooter is out there', bounty: 'One of them carries papers. Marked on your map' }; if (TOLD[twist]) say(TOLD[twist], 9);

  return {
    plan, score, done, get time() { return t; }, get over() { return over; },
    update(dt) { t += dt; still = squad.roused || kind !== 'goal' ? still + dt : still; if (glint) { const m = up().find((o) => o.tag === 'sharp'); glint.update(m?.inst ?? null, camera, dt, m && squad.sure(m) < WINK[0] && squad.sure(m) > WINK[1] ? 1 : 0); } if (over) return; arrive(dt); goal.update(dt); if (!player.alive) finish(false, 'You went down'); },
    fell(m, how) {
      still = 0;
      score.fell(m, { ...how, tag: m.tag }, { airborne: how.by === 'shot' && player.inst.gait.airborne }); if (m.tag === 'bounty') say('You have the papers');
      if (!over && goal.last()) slow();
    },
    away(m) { if (m.tag === 'bounty') say('The papers got away'); },
    noticed(m) { done.add('seen'); if (m.tag === 'bounty') say('The one with the papers is running'); },
    /** Something for the goal to know about: 'burst' (a fuel drum went up, at p). */
    tell(what, p) { goal.tell?.(what, p); },
    /** For the display: see play/hud.js. */
    task() {
      const now = goal.task(), prize = up().find((m) => m.tag === 'bounty'), line = said && t < said.until ? said.text : now.line, marks = [...now.marks]; if (prize) { const p = prize.inst.object.position; marks.push({ x: p.x, z: p.z, y: p.y, up: 2.3, near: 4, sign: true, plot: false, label: 'Papers' }); }
      // The last one or two of them, when nobody has fallen for a while: where to look
      const rest = up(); if (still > 40 && !coming.length && rest.length < 3) for (const m of rest) if (m !== prize) { const p = m.inst.object.position; marks.push({ x: p.x, z: p.z, y: p.y, up: 2.3, near: 4, sign: true, plot: false }); }
      return { ...now, marks, line, cheer: score.cheer };
    },
    /** What he did, for the last screen. */
    close(won) {
      const down = ruined(); if (down) done.add('tower'); if (!fight.spent) done.add('noguns'); if (fight.worst >= 1) done.add('unhurt'); if (!down) done.add('standing'); if (score.twice) done.add('twice'); if (score.count.check >= 3) done.add('butts'); if (score.count.tree) done.add('timber');
      const wreck = score.damage(down ? landmark.name : null); if (kind === 'rampage') score.more(wreck.worth * 4); else { score.more(wreck.worth); if (won) score.goal('win'); } const quick = won && kind !== 'rampage' ? score.timed(took, place.par) : 0;
      return { won, time: took, clock: kind === 'rampage' ? null : clock(took), score: score.points, quick, damage: wreck.text, down: score.count.down, style: score.sum(), shots: fight.spent, dares: place.dares.map(([, id]) => id).filter((id) => done.has(id)) };
    },
    dispose() { goal.dispose(); glint?.dispose(); },
  };
}
