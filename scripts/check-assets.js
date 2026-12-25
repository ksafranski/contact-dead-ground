// Builds every model headless: reports time and vertex counts, warns about clipped sculpts. node scripts/check-assets.js [trooper | mech | raider | officer | weapons …]
import * as trooper from '../src/assets/trooper.parts.js';
import * as mech from '../src/assets/mech.parts.js';
import * as raider from '../src/assets/raider.parts.js';
import * as officer from '../src/assets/officer.parts.js';
import { sculpt, union } from '../src/kit/sdf.js';
import { WEAPONS } from '../src/assets/weapons.js';
const only = process.argv.slice(2), wanted = (id) => !only.length || only.includes(id);
for (const [body, { PARTS }] of Object.entries({ trooper, mech, raider, officer })) {
if (!wanted(body)) continue;
let total = 0; const t0 = performance.now();
for (const p of PARTS) {
  const layers = p.fn(), occ = union(...Object.values(layers)), t = performance.now(); let n = 0;
  for (const [mat, f] of Object.entries(layers)) {
    const g = sculpt(f, { ...p, occluder: occ, name: `${p.bone}/${mat}` }), a = g.attributes;
    for (const k in a) if (a[k].array.some(Number.isNaN)) throw new Error(`NaN in ${p.bone}/${mat} ${k}`);
    if (!a.position.count) console.warn(`EMPTY ${p.bone}/${mat}`);
    n += a.position.count;
  }
  total += n * (p.side === true ? 2 : 1);
  console.log(p.bone.padEnd(10), String(n).padStart(7), 'verts', (performance.now() - t).toFixed(0) + 'ms');
}
console.log(body, total, 'verts', (performance.now() - t0).toFixed(0) + 'ms');
}
if (wanted('weapons')) for (const w of WEAPONS) {
  const v = Object.fromEntries(w.params.map((p) => [p.key, p.default])); let n = 0;
  w.create(v).object.traverse((m) => { if (m.isMesh) { n += m.geometry.attributes.position.count / 3; for (const k in m.geometry.attributes) if (m.geometry.attributes[k].array.some(Number.isNaN)) throw new Error(`NaN in ${w.id} ${m.name} ${k}`); } });
  console.log(w.id.padEnd(10), n, 'tris');
}
