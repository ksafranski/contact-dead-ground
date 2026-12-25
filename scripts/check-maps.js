// Builds every map without a browser and tries out what is written in it: that it is known everywhere it has to be, that everybody and everything it puts down stands clear, level and dry,
// that one can walk to it all, and that a run at it can be made and started. Says what is wrong and where; exits with 1 if anything is.
// node scripts/check-maps.js [guns] [id …]
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';

// Labels and leaves are painted on canvases, which nobody looks at here
const pen = new Proxy({}, { get: (_, k) => { k = String(k); if (/ImageData$/.test(k) && k !== 'putImageData') return (...a) => { const [w, h] = a.slice(-2); return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }; return /^create/.test(k) ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 1 }) : () => {}; }, set: () => true });
globalThis.document = { createElement: () => ({ width: 300, height: 150, style: {}, getContext: () => pen }) };

const { FIELD } = await import('../src/assets/field.js'), { PLACES } = await import('../src/maps/index.js'), { TWISTS, makePlan, musterOf } = await import('../src/game/plan.js'), { createRun } = await import('../src/game/run.js');
const { GUNS, HEAVY } = await import('../src/assets/combat.js'), { WEAPONS } = await import('../src/assets/weapons.js'), { SOUNDS, LOOPS } = await import('../src/assets/sound.js'), { NAMES, SHAPES, GIFTS } = await import('../src/play/hud.js'), { KINDS } = await import('../src/assets/ammo.js');

const root = new URL('../', import.meta.url), wantedId = (id) => !only.length || only.includes(id), here = (path) => existsSync(new URL(path, root)), read = (path) => readFileSync(new URL(path, root), 'utf8'), only = process.argv.slice(2); let faults = 0;
const say = (where, what) => { faults++; console.warn(`  ${where}: ${what}`); };

// ── Guns and sounds ───────────────────────────────────────────────────────
if (wantedId('guns')) {
console.log('guns and sounds'); const css = read('src/play/hud.css');
for (const id of Object.keys(GUNS)) {
  if (!WEAPONS.some((w) => w.id === id)) say(id, 'has no model in assets/weapons.js'); if (!KINDS[id]) say(id, 'has no box of rounds: KINDS in assets/ammo.js');
  for (const [name, table] of Object.entries({ NAMES, SHAPES, GIFTS })) if (!table[id]) say(id, `is missing from ${name} in play/hud.js`); if (id !== 'handgun' && !css.includes(`[data-gun=${id}]`)) say(id, 'has no marker of its own in play/hud.css');
}
/** What stands between the brackets of every table of that name in a file. */
const tables = (file, name) => { const text = read(file), out = []; for (const m of text.matchAll(new RegExp(`\\b${name}(?: =|:) \\{`, 'g'))) { let i = m.index + m[0].length, n = 1; const from = i; while (n && i < text.length) { const c = text[i++]; if (c === '{') n++; else if (c === '}') n--; } out.push(text.slice(from, i - 1)); } return out; };
// The rest of what each gun needs a line in. how he holds it: one table for each build
const NEEDS = { 'src/assets/characters.js': { HOME: 'where it hangs when it is put away', BULK: 'how far it stands off him there', RECOIL: 'how it kicks', SEEN: 'where it sits before his eyes', hold: 'how it is held' }, 'src/assets/ammo.js': { ROUND: 'one of its rounds' }, 'src/assets/loose.js': { SHAPE: 'how it lies on the ground' }, 'src/assets/combat.js': { SHOT: 'its sound' }, 'src/play/fight.js': { KICK: 'what the controller feels of it' } };
const OWN = { BULK: ['handgun'], ROUND: ['rocket'] }; // it hangs at his thigh, clear of everything; and it draws its own
for (const [file, list] of Object.entries(NEEDS)) for (const [name, what] of Object.entries(list)) { const found = tables(file, name); if (!found.length) say(file, `there is no ${name} in it any more: change NEEDS in scripts/check-maps.js`); for (const [i, t] of found.entries()) for (const id of Object.keys(GUNS)) if (!OWN[name]?.includes(id) && !new RegExp(`(^|[{,\\s])${id}: `).test(t)) say(id, `is missing from ${name}${found.length > 1 ? ` of the ${['trooper', 'mech', 'raider'][i] ?? `body no. ${i + 1}`}` : ''} in ${file}: ${what}`); }
for (const id of Object.keys(GUNS)) if (!read('src/assets/characters.js').includes(`['${id}', '`)) say(id, "can't be picked in the workshop: the `weapon` list in src/assets/characters.js");
for (const id of Object.keys(HEAVY)) for (const [name, table] of Object.entries({ NAMES, SHAPES })) if (!table[id]) say(id, `is missing from ${name} in play/hud.js`);
const files = new Set(readdirSync(new URL('public/sounds', root)).filter((f) => f.endsWith('.mp3')).map((f) => f.slice(0, -4))), wanted = new Set([...Object.entries(SOUNDS).flatMap(([n, { files: k }]) => Array.from({ length: k }, (_, i) => `${n}-${i + 1}`)), ...Object.keys(LOOPS)]);
for (const n of wanted) if (!files.has(n)) say(n, 'is in assets/sound.js, but there is no such file in public/sounds'); for (const n of files) if (!wanted.has(n) && !/^(debris|stone-fall)-/.test(n) /* what others were cut from */) say(`${n}.mp3`, 'is never played');
}

// ── Maps ──────────────────────────────────────────────────────────────────
const awards = new Set([...read('src/game/run.js').matchAll(/done\.add\('(\w+)'\)/g)].map((m) => m[1])), listed = new Set(Object.keys(PLACES));
for (const f of readdirSync(new URL('src/maps', root))) { const id = f.replace('.js', ''); if (!['index', 'place', 'homes', 'woodwork', 'steelwork'].includes(id) && !listed.has(id)) say(f, 'is not in maps/index.js'); }
const values = Object.fromEntries(FIELD.params.map((p) => [p.key, p.default]));
for (const place of Object.values(PLACES)) {
  const { id } = place; if (!wantedId(id)) continue; const t0 = performance.now(), before = faults; console.log(id);
  const kinds = new Set([...(place.supplies ?? []), ...(place.stops ?? []).flatMap((s) => s.supplies ?? []), ...Object.keys(place.room?.boxes ?? {})].flat()); for (const k of kinds) if (!KINDS[k]) say('supplies', `there is no such box as “${k}”: KINDS in assets/ammo.js`);
  if (place.goal && !new RegExp(`^    ${place.goal}\\(\\) \\{`, 'm').test(read('src/game/run.js'))) say('goal', `there is no “${place.goal}” in GOALS, in game/run.js`);
  let field; try { field = FIELD.create(values, place); field.reset(); field.arrange({ barrels: [], boxes: [], left: [] }); } catch (e) { say('the land', `can't be built: ${e.stack.split('\n').slice(0, 2).join(' ')}`); continue; } const { world } = field;
  /** Somebody or something stands here. at: in the world. r: how much room it takes, m. */
  const stands = (name, [x, z], r, { steep = 0.45, deep = 0.1 } = {}) => {
    if (![x, z].every(Number.isFinite)) return say(name, `is nowhere: ${x}, ${z}`); const at = `${x.toFixed(1)}, ${z.toFixed(1)}`, y = field.groundAt(x, z), [a, b] = world.push(x, z, r, y), off = Math.hypot(a - x, b - z), top = field.groundAt(x, z, 1e3) - y, e = 0.4;
    const slope = Math.hypot(field.groundAt(x + e, z) - field.groundAt(x - e, z), field.groundAt(x, z + e) - field.groundAt(x, z - e)) / (2 * e), wet = field.waterAt(x, z) - y;
    if (off > 0.06) say(name, `is ${off.toFixed(2)} m inside something, at ${at}`); else if (top > 0.25 && top < 1.9) say(name, `has something ${top.toFixed(2)} m high on it, at ${at}`); if (slope > steep) say(name, `is on a slope of ${slope.toFixed(2)}, at ${at}`); if (wet > deep) say(name, `is ${wet.toFixed(2)} m under water, at ${at}`);
  };
  const from = place.starts?.[0]?.at, away = from && place.goal ? field.ruins.wayTo(from[0], from[1], Infinity) : null;
  /** Somebody stands here who has to be able to walk about: there is a way from where the player starts, or from a step to the side of it. */
  const walks = (name, at, more) => { stands(name, at, 0.4, { steep: 0.65, ...more }); if (away && ![0, 0.6, -0.6].some((dx) => [0, 0.6, -0.6].some((dz) => away.far(at[0] + dx, at[1] + dz) < Infinity))) say(name, `can't be reached on foot, at ${at.map((v) => v.toFixed(1)).join(', ')}`); };
  const camp = (p) => place.fromCamp(p[0], p[1]), asIs = (p) => [p[0], p[1]], each = (list, f) => (list ?? []).forEach(f);
  const beat = (name, s, to) => s.beat.forEach((b, k) => walks(`${name}, ${k ? `point ${k} of his round` : 'where he starts'}`, to(b)));
  each(place.spots, (s, i) => beat(`spots[${i}]`, s, camp)); if (place.perch) beat('perch', place.perch, place.stops ? asIs : camp); each(place.shelves, (s, i) => stands(`shelves[${i}]`, camp(s), 0.3)); each(place.hides, (s, i) => stands(`hides[${i}]`, camp(s), 0.25)); each(place.starts, (s, i) => { stands(`starts[${i}]`, s.at, 0.5, { steep: 0.65 }); if (s.rifle) stands(`starts[${i}].rifle`, s.rifle, 0.25); if (s.box) stands(`starts[${i}].box`, s.box, 0.3); });
  for (const k of ['lots', 'dumps']) each(place[k], (l, i) => l.forEach((d, n) => stands(`${k}[${i}][${n}]`, camp(d), 0.27))); each(place.always, (l, i) => (Array.isArray(l[0]) ? l : [l]).forEach((d) => stands(`always[${i}]`, camp(d), 0.27))); each(place.exits, (e, i) => walks(`exits[${i}]`, e)); if (place.flag) walks('flag', camp(place.flag));
  each(place.entries, (w, i) => w.forEach((p, n) => walks(`entries[${i}][${n}]`, p, { deep: 0.9, steep: 0.8 })));
  // What it has standing about of concrete and steel: each piece stands on the ground, or lies on one that does, and none of them is in the way
  const pieces = field.built.list.map((b) => { const P = b.shape.attributes.position, pts = Array.from({ length: P.count }, (_, i) => new Vector3().fromBufferAttribute(P, i).applyQuaternion(b.q).add(b.p)); return { b, pts, held: pts.some((v) => v.y < world.ground(v.x, v.z) + 0.03), name: `built: ${b.kind} at ${place.toCamp(b.p.x, b.p.z).map((v) => v.toFixed(1)).join(', ')}` }; }), on = new Vector3();
  const touch = (a, { b }) => a.pts.some((v) => { on.copy(v).sub(b.p).applyQuaternion(b.q.clone().conjugate()); return Math.abs(on.x) < b.half.x + 0.05 && Math.abs(on.y) < b.half.y + 0.05 && Math.abs(on.z) < Math.max(b.half.z, 0.03) + 0.05; });
  for (let more = true; more; ) { more = false; for (const a of pieces) if (!a.held && pieces.some((o) => o.held && (touch(a, o) || touch(o, a)))) a.held = more = true; }
  for (const { b, held, name } of pieces) { if (!held) say(name, 'hangs in the air'); if (place.offPath(b.p.x, b.p.z) < 1.2 && b.p.y - world.ground(b.p.x, b.p.z) < 2) say(name, 'stands on a path'); }
  if (place.officers) { each(place.officers.posts, (p, i) => { walks(`officers.posts[${i}]`, camp(p.at)); if (p.to) walks(`officers.posts[${i}].to`, camp(p.to)); p.guards.forEach((g, n) => walks(`officers.posts[${i}].guards[${n}]`, camp(g))); }); each(place.officers.late, (l, i) => walks(`officers.late[${i}].to`, camp(l.to))); }
  each(place.stops, (s, i) => { const at = `stops[${i}]`; walks(at, s.at); s.posts.forEach((p, n) => { walks(`${at}.posts[${n}]`, p.at); if (p.to) walks(`${at}.posts[${n}].to`, p.to); }); s.shelves.forEach((p, n) => stands(`${at}.shelves[${n}]`, p, 0.3)); s.hides.forEach((p, n) => stands(`${at}.hides[${n}]`, p, 0.25)); s.back.forEach((w, n) => w.forEach((p) => walks(`${at}.back[${n}]`, p, { deep: 0.9, steep: 0.8 }))); if (s.supplies.length > s.shelves.length) say(at, `has ${s.supplies.length} supplies for ${s.shelves.length} shelves`); });

  if (place.goal) {
    // What the screens want of it, and the game's rules
    for (const k of ['name', 'sort', 'about', 'brief', 'par', 'hours']) if (!place[k]) say(k, 'is missing'); if (!here(`public/maps/${id}.jpg`)) say(`public/maps/${id}.jpg`, 'is missing: the picture behind the menu'); if (place.dares?.length !== 3) say('dares', 'there should be three'); for (const [text, what] of place.dares ?? []) if (!awards.has(what)) say(`dare “${text}”`, `nothing in game/run.js ever gives “${what}”`);
    const seen = new Set(); let most = 0;
    for (const twist of [null, ...(place.twists ?? Object.keys(TWISTS)).filter(Boolean)]) for (let seed = 1; seed <= 30; seed++) {
      let plan; try { plan = makePlan(place, { seed, twist, open: (a, b) => field.world.ray?.(new Vector3(a[0], field.groundAt(...a) + 1.6, a[1]), new Vector3(b[0] - a[0], 0, b[1] - a[1]).normalize(), Math.hypot(b[0] - a[0], b[1] - a[1])) == null }); } catch (e) { say(`run ${seed} ${twist ?? ''}`, `can't be made: ${e.stack.split('\n').slice(0, 2).join(' ')}`); break; }
      const once = (k, what) => { if (!seen.has(k + what)) { seen.add(k + what); say(k, `${what} (run ${seed}${twist ? `, ${twist}` : ''})`); } }, men = [...plan.raiders, ...(plan.extra ?? []), ...(plan.late ?? []).flatMap((l) => l.men), ...(plan.waves ?? []).flatMap((w) => w.men), ...plan.stops.flatMap((s) => [...s.men, ...(s.after ?? [])])], boxes = {};
      for (const b of plan.boxes) boxes[b.kind] = (boxes[b.kind] ?? 0) + 1; for (const [k, n] of Object.entries(boxes)) { if (!KINDS[k]) once('supplies', `there is no such box as “${k}”`); if (n > (place.room.boxes[k] ?? 0)) once('room.boxes', `holds ${place.room.boxes[k] ?? 0} of ${k}, and ${n} are wanted`); }
      for (const m of men) if (!GUNS[m.weapon]) once('raiders', `there is no such gun as “${m.weapon}”`); for (const g of plan.left) if (!GUNS[g.id]) once('loot', `there is no such gun as “${g.id}”`);
      if (twist === null && seed === 1) {
        const scene = new Scene(), camera = new PerspectiveCamera(), him = new Object3D(); him.position.set(plan.start.at[0], field.groundAt(...plan.start.at), plan.start.at[1]);
        const fight = { player: { alive: true, inst: { object: him, gait: { airborne: false } } }, crew: { on: null, out: {} }, combat: { clear: () => true, grenades: [], people: () => [], shell: () => ({ lands: 9, t: 0, land: new Vector3() }) }, spent: 0, worst: 1 }, squad = { men: [], roused: false, deploy: () => true, sure: () => Infinity }, hear = (n) => { if (!SOUNDS[n]) once('sound', `there is no such sound as “${n}”`); };
        try { const run = createRun({ plan, fight, squad, field, scene, camera, hear, ended() {}, slow() {} }); for (let i = 0; i < 200; i++) { run.update(0.1); const t = run.task(); if (!t.title || t.marks.some((m) => !Number.isFinite(m.x + m.z))) throw new Error('nothing to do'); } run.close(true); run.dispose(); } catch (e) { say('goal', e.stack.split('\n').slice(0, 3).join(' ')); }
      }
      most = Math.max(most, Object.values(musterOf(plan)).reduce((a, b) => a + b, 0));
    }
    if (most > 30) say('raiders', `${most} bodies have to be made for it; 26 is the most any map has needed so far`);
    console.log(`  ${most} bodies at most`);
  }
  field.dispose(); console.log(`  ${faults - before ? `${faults - before} faults` : 'all well'}, ${field.ruins.stones.length} stones, ${Math.round(performance.now() - t0)} ms`);
}
process.exit(faults ? 1 : 0);
