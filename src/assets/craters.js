// Holes blown in the ground. The land is a coarse mesh, so where a grenade lands its cells are taken over by finer ones: a bowl with a ragged lip,
// earth thrown out in rays, and scorching and ash that lie where they fell. People, bullets and loose stones meet the hole as it is drawn.
import * as THREE from 'three';
import { clamp, lerp, noise2, smooth } from '../kit/noise.js';
import { AIR } from './air.js';

/** Finer cells along each side of one of the land's; how many of the land's cells can be dug up in all; and how deep digging in one place can go, m. */
const SUB = 6, SIDE = SUB + 1, EACH = SIDE * SIDE, MOST = 8000, DEEPEST = 0.55;
/** How far out the ground is disturbed, and how far the scorching goes, in crater widths. */
const REACH = 2.05, SINGED = 3.5;

/** One explosion's print: at(x, z) gives [how much the ground rises, loose earth, scorching, ash]. deep: m. heading: which way the grenade was flying. */
function printOf({ x, z, r, deep, heading: [hx, hz], seed: s, burnt }) {
  const { x: wx, y: wz } = AIR.uWind.value, TURN = 256;
  // What differs only with the bearing is worked out once, all the way round
  const [wide, ragged, lipped, rayed, fine, reached, licked, tongue] = [[1.3, 0], [3.6, 9], [2.1, 20], [3.4, 40], [8.5, 50], [1.7, 60], [2.4, 70], [5.2, 80]].map(([f, o]) => Float32Array.from({ length: TURN + 1 }, (_, i) => { const a = (i / TURN) * 6.283185; return noise2(Math.cos(a) * f + s + o, Math.sin(a) * f - s + o * 1.7); }));
  return (px, pz) => {
    const dx = px - x, dz = pz - z, d = Math.hypot(dx, dz), c = d > 1e-4 ? dx / d : 1, n = d > 1e-4 ? dz / d : 0, turn = ((Math.atan2(n, c) / 6.283185 + 1) % 1) * TURN, at = Math.floor(turn), part = turn - at, round = (t) => t[at] + (t[at + 1] - t[at]) * part;
    const q = d / (r * (1 + (round(wide) - 0.5) * 0.6 + (round(ragged) - 0.5) * 0.34)), ahead = 1 + 0.3 * (c * hx + n * hz), lump = noise2(px * 4.1 + s, pz * 4.1) * 0.6 + noise2(px * 8.3, pz * 8.3 - s) * 0.4 - 0.5;
    let rise = 0;
    if (deep > 0 && d < r * REACH) {
      const bowl = q < 1.06 ? -deep * (0.78 * (1 - smooth(0, 1, q)) + 0.22 * (1 - smooth(0.2, 1.06, q))) : 0, lip = deep * 0.34 * ahead * (0.4 + 0.95 * round(lipped)) * Math.exp(-(((q - 1.12) / (q < 1.12 ? 0.21 : 0.4)) ** 2));
      const spill = Math.max(0, lump + 0.12) * deep * 0.5 * smooth(0.8, 1.05, q) * (1 - smooth(1.05, 2, q)), bed = lump * deep * 0.3 * (1 - smooth(0.6, 1.05, q)); rise = (bowl + lip + spill + bed) * (1 - smooth(r * 1.7, r * REACH, d));
    }
    // Earth in rays; scorching that reaches out a different way each time, and in blots; ash that settles mostly downwind
    const ray = smooth(0.42, 0.8, round(rayed) * 0.5 + round(fine) * 0.5), out = 1.3 + 1.5 * ray * (0.5 + round(reached)) * ahead, torn = noise2(px * 2.7 + s, pz * 2.7 - s) * 0.6 + noise2(px * 6.1, pz * 6.1) * 0.4, loose = clamp((1 - smooth(0.95, out, q)) * lerp(1, 0.35 + 1.3 * torn, smooth(0.95, 1.5, q)));
    const blot = noise2(px * 1.9 + s, pz * 1.9) * 0.6 + noise2(px * 4.3, pz * 4.3 + s) * 0.4, lick = 0.75 + 2.6 * round(licked) * round(tongue) * 1.6;
    const char = (1 - smooth(lick * 0.5, lick * 1.3, q)) * smooth(0.27, 0.6, blot + 0.2 * (1 - smooth(0.4, 1.4, q)));
    const ash = smooth(0.46, 0.7, noise2(px * 1.5 - s, pz * 1.5 + s) * 0.6 + noise2(px * 3.9, pz * 3.9) * 0.4) * smooth(0.15, 0.6, q) * (1 - smooth(1.3, 3, q)) * clamp(0.75 + 0.5 * (c * wx + n * wz));
    return [rise, loose, char * burnt, ash * burnt];
  };
}

/**
 * The land's own grid: S points a side at MID + AT, bare (their heights before any digging), share (its attributes: position, normal, aMix, aScar),
 * cell(v): which cell and how far across it. mat: what the land is drawn with. chart: what the grass grows by.
 */
export function createCraters({ S, AT, MID, cell, bare, share, mat, chart }) {
  const slots = new Int16Array(S * S).fill(-1), cells = [], lift = new Float32Array(MOST * EACH), P = new Float32Array(MOST * EACH * 3), N = new Float32Array(MOST * EACH * 3), M = new Uint8Array(MOST * EACH * 4), C = new Uint8Array(MOST * EACH * 4);
  const geo = new THREE.BufferGeometry(), idx = new Uint32Array(MOST * SUB * SUB * 6), own = { position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(N, 3), aMix: new THREE.BufferAttribute(M, 4, true), aScar: new THREE.BufferAttribute(C, 4, true) };
  for (let c = 0, n = 0; c < MOST; c++) for (let b = 0; b < SUB; b++) for (let a = 0; a < SUB; a++) { const k = c * EACH + a + b * SIDE; idx[n++] = k; idx[n++] = k + SIDE; idx[n++] = k + 1; idx[n++] = k + 1; idx[n++] = k + SIDE; idx[n++] = k + SIDE + 1; }
  for (const k in own) { own[k].setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, own[k]); } geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'craters'; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.renderOrder = 2.9; mesh.userData.fixed = true;
  const pos = share.position.array, nor = share.normal.array, mix = share.aMix.array, scar = share.aScar.array, grass = chart.texture.image, kept = new Map(), byte = (v) => Math.round(clamp(v) * 255);

  /** Anything held at the land's corners, at a point (u, v) across cell k: flat over each of its two triangles, as it is drawn. */
  const flat = (from, size, o, k, u, v) => { const b = from[(k + 1) * size + o], c = from[(k + S) * size + o]; if (u + v < 1) { const a = from[k * size + o]; return a + (b - a) * u + (c - a) * v; } const d = from[(k + S + 1) * size + o]; return d + (c - d) * (1 - u) + (b - d) * (1 - v); };
  /** How much the ground has risen at a fine point, counted over the whole land. */
  const risen = (I, J) => { let i = Math.floor(I / SUB), j = Math.floor(J / SUB), a = I - i * SUB, b = J - j * SUB, s = slots[i + j * S]; if (s < 0 && !a) { s = slots[i - 1 + j * S]; a = s < 0 ? 0 : SUB; } if (s < 0 && !b) { s = slots[i + (j - 1) * S]; b = s < 0 ? 0 : SUB; } return s < 0 ? 0 : lift[s * EACH + a + b * SIDE]; };
  /** Nothing scorches on the bed of the stream. bed: how much of it there is. */
  const dry = (bed) => 1 - smooth(0.2, 0.65, bed);
  const along = (i, a) => AT[i] + ((AT[i + 1] - AT[i]) * a) / SUB, stretch = (attr, from, to) => { const n = attr.itemSize; attr.addUpdateRange(from * n, (to - from) * n); attr.needsUpdate = true; };

  /** The height of the ground at (u, v) across cell k. */
  function heightAt(k, u, v) {
    const s = slots[k]; if (s < 0) return flat(bare, 1, 0, k, u, v);
    const a = Math.min(SUB - 1, Math.floor(u * SUB)), b = Math.min(SUB - 1, Math.floor(v * SUB)), fu = u * SUB - a, fv = v * SUB - b, o = s * EACH + a + b * SIDE, y = (q) => P[q * 3 + 1];
    if (fu + fv < 1) return y(o) + (y(o + 1) - y(o)) * fu + (y(o + SIDE) - y(o)) * fv;
    const d = y(o + SIDE + 1); return d + (y(o + SIDE) - d) * (1 - fu) + (y(o + 1) - d) * (1 - fv);
  }
  const within = (x, z, r) => { const [i0] = cell(x - MID[0] - r), [i1] = cell(x - MID[0] + r), [j0] = cell(z - MID[1] - r), [j1] = cell(z - MID[1] + r); return [i0, i1, j0, j1]; };

  return {
    mesh, heightAt, dug: slots,
    /** Flattens the grass under something heavy. spots: [[x, z, r]]. */
    press(spots) {
      const { width: n, data } = grass, step = chart.size / n, g = (v, m) => Math.round((v - m) / step + (n - 1) / 2); let any = false;
      for (const [x, z, r] of spots) for (let j = Math.max(0, g(z - r, chart.z)), end = Math.min(n - 1, g(z + r, chart.z)); j <= end; j++) for (let i = Math.max(0, g(x - r, chart.x)); i <= Math.min(n - 1, g(x + r, chart.x)); i++) { const o = (i + j * n) * 4; if (!kept.has(o)) kept.set(o, data.slice(o, o + 4)); data[o + 1] = Math.min(data[o + 1], kept.get(o)[1] * 0.3); any = true; }
      if (any) chart.texture.needsUpdate = true;
    },
    /** free(x, z): how far the ground there may move, 0 (something stands on it) to 1. burnt: how much it is scorched. Returns the print, for whatever is thrown out to follow, and whether a hole was made. soon(f): puts each part of the work off to a frame of its own; without it, all is done at once. */
    dig({ x, z, r, deep, heading = [0, 0], free = () => 1, burnt = 1, soon = (f) => f() }) {
      const print = printOf({ x, z, r, deep, heading, seed: 3 + Math.random() * 90, burnt }), far = r * REACH, [i0, i1, j0, j1] = within(x, z, far), touched = [];
      const near = (i, j) => { const nx = clamp(x - MID[0], AT[i], AT[i + 1]), nz = clamp(z - MID[1], AT[j], AT[j + 1]); return Math.hypot(nx + MID[0] - x, nz + MID[1] - z) < far; }, room = deep > 0 && cells.length + (i1 - i0 + 1) * (j1 - j0 + 1) <= MOST;
      if (room) {
        // Taken up a little at a time near anything heavy, so nothing is left hanging over the hole
        const W = i1 - i0 + 2, hold = new Float32Array(W * (j1 - j0 + 2)); for (let j = j0; j <= j1 + 1; j++) for (let i = i0; i <= i1 + 1; i++) hold[i - i0 + (j - j0) * W] = free(MID[0] + AT[i], MID[1] + AT[j]);
        // A strip at a time, since there is a good deal to work out
        const strip = Math.max(1, Math.round(70 / (i1 - i0 + 1)));
        for (let from = j0; from <= j1; from += strip) soon(() => { for (let j = from; j <= Math.min(j1, from + strip - 1); j++) for (let i = i0; i <= i1; i++) {
          const k = i + j * S; if (slots[k] < 0 && near(i, j) && cells.length < MOST) { const c = cells.length; slots[k] = c; lift.fill(0, c * EACH, (c + 1) * EACH); C.fill(0, c * EACH * 4, (c + 1) * EACH * 4); cells.push(k); }
          const s = slots[k]; if (s < 0) continue; touched.push([s, i, j]); const h = i - i0 + (j - j0) * W;
          for (let b = 0; b <= SUB; b++) for (let a = 0; a <= SUB; a++) {
            const u = a / SUB, v = b / SUB, o = s * EACH + a + b * SIDE, px = MID[0] + along(i, a), pz = MID[1] + along(j, b), [rise, loose, char, ash] = print(px, pz), was = lift[o], burns = dry(flat(mix, 4, 1, k, u, v));
            const give = lerp(lerp(hold[h], hold[h + 1], u), lerp(hold[h + W], hold[h + W + 1], u), v), up = rise * give * (rise < 0 ? clamp((was + DEEPEST) / DEEPEST) : clamp(1 - was / 0.3)); lift[o] = was + up;
            P[o * 3] = px; P[o * 3 + 1] = flat(bare, 1, 0, k, u, v) + lift[o]; P[o * 3 + 2] = pz; for (let e = 0; e < 4; e++) M[o * 4 + e] = byte(flat(mix, 4, e, k, u, v));
            const q = o * 4; C[q] = Math.max(C[q], byte(loose * lerp(0.35, 1, give) * burns)); C[q + 1] = Math.max(C[q + 1] * (1 - 0.55 * loose), byte(char * burns)); C[q + 2] = Math.max(C[q + 2] * (1 - 0.8 * loose), byte(ash * burns)); C[q + 3] = byte(-lift[o] / 0.42);
          }
        } });
        soon(() => { for (const [s, i, j] of touched) for (let b = 0; b <= SUB; b++) for (let a = 0; a <= SUB; a++) {
          const o = (s * EACH + a + b * SIDE) * 3, k = i + j * S, I = i * SUB + a, J = j * SUB + b, u = a / SUB, v = b / SUB, ny = flat(nor, 3, 1, k, u, v), sx = -flat(nor, 3, 0, k, u, v) / ny + ((risen(I + 1, J) - risen(I - 1, J)) * SUB) / (2 * (AT[i + 1] - AT[i])), sz = -flat(nor, 3, 2, k, u, v) / ny + ((risen(I, J + 1) - risen(I, J - 1)) * SUB) / (2 * (AT[j + 1] - AT[j])), n = Math.hypot(sx, 1, sz);
          N[o] = -sx / n; N[o + 1] = 1 / n; N[o + 2] = -sz / n;
        }
        for (const [s] of touched) for (const k in own) stretch(own[k], s * EACH, (s + 1) * EACH);
        geo.setDrawRange(0, cells.length * SUB * SUB * 6);
        // The coarse land goes under the fine wherever all the cells round a corner have been taken over
        for (let j = j0; j <= j1 + 1; j++) {
          for (let i = i0; i <= i1 + 1; i++) {
            const k = i + j * S, round = [k, k - 1, k - S, k - S - 1].map((c) => slots[c]); if (round.some((s) => s < 0)) continue;
            let low = Infinity; for (const s of round) for (let o = s * EACH; o < (s + 1) * EACH; o++) low = Math.min(low, P[o * 3 + 1]); pos[k * 3 + 1] = low - 0.06;
          }
          stretch(share.position, i0 + j * S, i1 + 2 + j * S);
        } });
      }
      // Scorching farther out, on the coarse land
      soon(() => { const [a0, a1, b0, b1] = within(x, z, r * SINGED);
      for (let j = b0; j <= b1 + 1; j++) {
        for (let i = a0; i <= a1 + 1; i++) { const [, loose, char, ash] = print(MID[0] + AT[i], MID[1] + AT[j]), q = (i + j * S) * 4, burns = dry(mix[q + 1]); scar[q] = Math.max(scar[q], byte(loose * burns)); scar[q + 1] = Math.max(scar[q + 1] * (1 - 0.55 * loose), byte(char * burns)); scar[q + 2] = Math.max(scar[q + 2] * (1 - 0.8 * loose), byte(ash * burns)); }
        stretch(share.aScar, a0 + j * S, a1 + 2 + j * S);
      } });
      // Grass goes with the earth it grew in, and is singed where it was scorched
      soon(() => { const { width: n, data } = grass, step = chart.size / n, g = (v, m) => Math.round((v - m) / step + (n - 1) / 2), u0 = Math.max(0, g(x - r * SINGED, chart.x)), u1 = Math.min(n - 1, g(x + r * SINGED, chart.x));
      for (let j = Math.max(0, g(z - r * SINGED, chart.z)), end = Math.min(n - 1, g(z + r * SINGED, chart.z)); j <= end && u0 <= u1; j++) {
        for (let i = u0; i <= u1; i++) {
          const px = chart.x + (i - (n - 1) / 2) * step, pz = chart.z + (j - (n - 1) / 2) * step, [, loose, char] = print(px, pz), o = (i + j * n) * 4; if (!kept.has(o)) kept.set(o, data.slice(o, o + 4));
          const [ci, u] = cell(px - MID[0]), [cj, v] = cell(pz - MID[1]); data[o] = heightAt(ci + cj * S, u, v); data[o + 1] *= 1 - clamp(loose * 1.35); const burnt = char * 0.95; if (burnt > 0.08) data[o + 3] = Math.min(data[o + 3], -burnt);
        }
      }
      chart.texture.needsUpdate = true; }); // all of it: sending part makes the browser wait for the graphics card
      return { print, dug: room };
    },
    /** Puts the ground back. */
    heal() {
      if (!kept.size && !cells.length) return;
      for (const k of cells) { slots[k] = -1; for (const c of [k, k + 1, k + S, k + S + 1]) pos[c * 3 + 1] = bare[c]; } cells.length = 0; geo.setDrawRange(0, 0); scar.fill(0);
      for (const [o, was] of kept) grass.data.set(was, o); kept.clear(); for (const a of [share.position, share.aScar]) { a.clearUpdateRanges(); a.needsUpdate = true; } chart.texture.needsUpdate = true;
    },
  };
}

/** Small things standing or lying about that an explosion sweeps away. They come back when the ground is put back. */
export function createStrewn() {
  const all = [], gone = [], O = new THREE.Matrix4().makeScale(0, 0, 0);
  return {
    /** mesh: an InstancedMesh, and which of it. sure: goes whenever it is within reach; the rest go more or less by chance near the edge. */
    add(mesh, i, x, z, sure = false) { all.push({ mesh, i, x, z, sure, luck: (i * 0.618) % 1 }); },
    sweep(x, z, r) { for (const s of all) if (!s.was && Math.hypot(s.x - x, s.z - z) < r * (s.sure ? 1 : 0.7 + 0.6 * s.luck)) { s.mesh.getMatrixAt(s.i, (s.was = new THREE.Matrix4())); s.mesh.setMatrixAt(s.i, O); s.mesh.instanceMatrix.needsUpdate = true; gone.push(s); } },
    /** Nothing ever lies within r of here. */
    clear(x, z, r) { for (let i = all.length - 1; i >= 0; i--) { const s = all[i]; if (Math.hypot(s.x - x, s.z - z) < r) { s.mesh.setMatrixAt(s.i, O); s.mesh.instanceMatrix.needsUpdate = true; all.splice(i, 1); } } },
    restore() { for (const s of gone) { s.mesh.setMatrixAt(s.i, s.was); s.was = null; s.mesh.instanceMatrix.needsUpdate = true; } gone.length = 0; },
  };
}
