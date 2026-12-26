// npm run check: builds every model and every map without a browser, several at a time, and says what is wrong. Give it names (trooper, weapons, ridge, …) to check only those.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { readFileSync } from 'node:fs';

const maps = [...readFileSync(new URL('../src/maps/index.js', import.meta.url), 'utf8').matchAll(/from '\.\/(\w+)\.js'/g)].map((m) => m[1]), only = process.argv.slice(2);
const jobs = [...['trooper', 'mech', 'raider', 'officer', 'weapons'].map((id) => ['check-assets.js', id]), ['check-maps.js', 'guns'], ['check-campaigns.js', 'campaigns'], ['check-pad.js', 'controller'], ...maps.map((id) => ['check-maps.js', id])].filter(([, id]) => !only.length || only.includes(id));
if (!jobs.length) { console.error(`Nothing is called ${only.join(', ')}`); process.exit(1); }
let bad = 0; const t0 = performance.now(), run = ([script, id]) => new Promise((done) => { let out = ''; const p = spawn(process.execPath, [new URL(script, import.meta.url).pathname.replaceAll('%20', ' '), id]); p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; }); p.on('close', (code) => { if (code) bad++; process.stdout.write(out); done(); }); });
await Promise.all(Array.from({ length: Math.max(1, Math.min(4, availableParallelism() - 2)) }, async () => { for (let j; (j = jobs.shift()); ) await run(j); }));
console.log(bad ? `\n${bad} of them have something wrong` : `\nAll well, ${Math.round((performance.now() - t0) / 1000)} s`); process.exit(bad ? 1 : 0);
