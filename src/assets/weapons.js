// Weapon models. Convention: origin at the pistol grip, barrel along +z, +y up, metres.
// sockets.support tells the character's left hand where and how to hold the weapon.
import * as THREE from 'three';
import { Assembly, assemble, prism, box, turned, rod, tube, stroke } from '../kit/hardsurface.js';
import { weathered, glowMaterial, visorMaterial, wearControls } from '../kit/materials.js';
import { smooth } from '../kit/noise.js';
import { m16, m249, magnum, mk14, pistol, KNOB } from './arms.us.js';
import { ak, makarov, rpk, svd } from './arms.ru.js';

const PI = Math.PI, DRUM = 0.062, BORE = 0.087, SCOPE = 0.151, SIGHTS = 0.147, TUBE = 0.099; // height of the launcher's drum axis, of a rifle's barrel, of a scope, of plain sights and of the rocket launcher's tube
/** Guns that load themselves: how far the slide or the bolt comes back, m, and when it is all the way back, starts forward and is home again, s. */
const BACK = { handgun: [0.036, 0.03, 0.045, 0.11], makarov: [0.03, 0.03, 0.045, 0.11], rifle: [0.05, 0.016, 0.024, 0.06], ak: [0.075, 0.022, 0.03, 0.08], rpk: [0.075, 0.022, 0.03, 0.08], m249: [0.04, 0.018, 0.026, 0.066], mk14: [0.07, 0.026, 0.038, 0.1], svd: [0.07, 0.026, 0.038, 0.1] };
const PAINT = { key: 'paint', label: 'Body color', type: 'color' };
const TRIM = { key: 'trim', label: 'Trim color', type: 'color', default: '#b5521f' };
const WEAR = { key: 'wear', label: 'Wear', type: 'range', min: 0, max: 1, step: 0.01, default: 0.55 };
const DIRT = { key: 'dirt', label: 'Dirt', type: 'range', min: 0, max: 1, step: 0.01, default: 0.4 };

const SHAPES = new Map(); // each gun is only made once, however many carry one
function make(name, build, sockets, values) {
  const c = wearControls(values.wear, values.dirt, 0), s = { scale: 2.1 };
  const mats = {
    paint: weathered(c, { ...s, color: values.paint, roughness: 0.62, under: 0xaaa69d }),
    trim: weathered(c, { ...s, color: values.trim, roughness: 0.6, under: 0x8d8a84 }),
    metal: weathered(c, { ...s, color: 0x4b4b49, roughness: 0.48, metalness: 0.65, under: 0xaaa69d, chips: 0.9 }),
    steel: weathered(c, { ...s, color: 0x7d7b76, roughness: 0.38, metalness: 1, under: 0xb5b2ab, chips: 0.5 }),
    rubber: weathered(c, { ...s, color: 0x292826, roughness: 0.88, under: 0x3a3835, underMetal: 0, chips: 0.6 }),
    bore: new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1 }),
    brass: weathered(c, { ...s, color: 0xa87b36, roughness: 0.36, metalness: 1, under: 0xc9a869, chips: 0.4 }),
    shell: weathered(c, { ...s, color: 0x7e2218, roughness: 0.55, under: 0x9c5a4c, underMetal: 0, chips: 0.5 }),
    plastic: weathered(c, { ...s, color: 0x4b2012, roughness: 0.42, under: 0x6e4a38, underMetal: 0, chips: 0.35 }),
    wood: weathered(c, { ...s, color: 0x5a3a20, roughness: 0.66, under: 0x8f6f4a, underMetal: 0, chips: 0.55 }), war: weathered(c, { ...s, color: 0x3f4527, roughness: 0.55, under: 0x8d8a84, chips: 0.6 }),
    glow: glowMaterial(0xff8a2a, 4), lens: visorMaterial('#2a1f3a'),
  };
  if (!SHAPES.has(name)) { const kit = new Assembly(), moving = new Assembly(); build(kit, moving); SHAPES.set(name, [kit.shapes(), moving.shapes()]); }
  const [object, part] = SHAPES.get(name).map((s) => assemble(s, mats));
  object.name = name; part.name = `${name}-action`; object.add(part);
  return {
    object, sockets, support: 0,
    /** Working a bolt: how far his right hand has gone from the grip to its knob, 0 to 1, and where the knob is. */
    work: 0, knob: new THREE.Vector3(),
    /** The rocket launcher: how far it is brought down to put the next one in, 0 to 1, and whether there is one to put in. */
    dip: 0, bare: false,
    /** Works the action. x: seconds since the shot. The pump carries the hand on it (support: how far back that is, m). */
    cycle(x) {
      const b = BACK[name]; if (b) part.position.z = -b[0] * (x < b[1] ? smooth(0, b[1], x) : 1 - smooth(b[2], b[3], x));
      if (name === 'shotgun') { this.support = 0.075 * (smooth(0.3, 0.48, x) - smooth(0.52, 0.72, x)); part.position.z = -this.support; }
      if (name === 'sniper') {
        const go = (a, b, c, d) => smooth(a, b, x) - smooth(c, d, x), turn = -1.05 * go(0.42, 0.55, 0.98, 1.1), back = 0.082 * go(0.54, 0.73, 0.79, 0.98); this.work = go(0.16, 0.41, 1.1, 1.36);
        part.rotation.z = turn; part.position.set(BORE * Math.sin(turn), BORE * (1 - Math.cos(turn)), -back);
        const [kx, ky, kz] = KNOB, c = Math.cos(turn), s = Math.sin(turn); this.knob.set(kx * c - (ky - BORE) * s, BORE + kx * s + (ky - BORE) * c, kz - back);
      }
      if (name === 'rocket') { const go = (a, b) => smooth(a, b, x); this.dip = this.bare ? 0 : go(0.45, 0.95) - go(1.75, 2.35); part.visible = !this.bare && x > 1.12; part.position.z = 0.3 * (1 - go(1.12, 1.6)); }
      if (name === 'launcher') { const a = smooth(0.12, 0.5, x) * (PI / 3); part.rotation.z = a; part.position.set(DRUM * Math.sin(a), DRUM * (1 - Math.cos(a)), 0); }
    },
    set(key, v) {
      if (key === 'paint' || key === 'trim') mats[key].color.set(v);
      if (key === 'wear') c.uWear.value = v;
      if (key === 'dirt') c.uDirt.value = v;
    },
  };
}

// ── Shotgun: pump-action breacher ─────────────────────────────────────────
function shotgun(k, a) {
  k.add('rubber', prism([[0.028, 0.034], [-0.026, 0.034], [-0.034, 0.01], [-0.058, -0.074], [-0.05, -0.084], [-0.01, -0.09], [0.01, -0.01]], 0.034, { bevel: 0.0045, round: 0.007 }));
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.add('rubber', box(0.003, 0.005, 0.032, { bevel: 0.001 }), [s * 0.017, 0.004 - i * 0.0125, -0.015 - i * 0.0032], [0.26, 0, 0]);
  // Receiver
  k.add('metal', prism([[-0.09, 0.034], [-0.09, 0.088], [-0.064, 0.112], [0.19, 0.112], [0.208, 0.098], [0.208, 0.034], [0.19, 0.026], [-0.07, 0.026]], 0.046, { bevel: 0.0035 }));
  for (const s of [-1, 1]) {
    k.add('paint', prism([[-0.072, 0.04], [0.13, 0.04], [0.152, 0.054], [0.152, 0.066], [-0.056, 0.066], [-0.072, 0.056]], 0.005, { bevel: 0.0014 }), [s * 0.0235, 0, 0]);
    for (const z of [-0.055, 0.17]) k.add('steel', rod(-0.002, 0.002, 0.0045, { bevel: 0.001 }), [s * 0.0238, 0.052, z], [0, PI / 2, 0]);
  }
  k.add('bore', box(0.006, 0.02, 0.078, { bevel: 0.0006 }), [-0.0208, 0.088, 0.07]);
  k.add('steel', rod(-0.033, 0.033, 0.0095, { bevel: 0.001 }), [-0.0175, 0.087, 0.068]);
  k.add('steel', box(0.022, 0.0075, 0.0095), [-0.031, 0.087, 0.096]);
  k.add('metal', prism(stroke([[0.026, 0.03], [0.022, -0.004], [0.034, -0.018], [0.08, -0.018], [0.094, -0.004], [0.098, 0.03]], 0.0065), 0.019, { bevel: 0.0014, round: 0.001 }));
  k.add('steel', prism(stroke([[0.056, 0.03], [0.052, 0.012], [0.059, -0.008]], 0.0065), 0.0085, { bevel: 0.001, round: 0.001 }));
  // Stock: open frame, padded butt
  k.add('paint', prism([[-0.082, 0.096], [-0.082, 0.068], [-0.32, 0.058], [-0.335, 0.066], [-0.335, 0.094], [-0.322, 0.102], [-0.2, 0.102]], 0.034, { bevel: 0.003 }));
  k.add('paint', prism([[-0.076, 0.062], [-0.076, 0.03], [-0.19, 0.0], [-0.31, -0.036], [-0.335, -0.034], [-0.335, 0.07], [-0.302, 0.07], [-0.296, 0.0], [-0.18, 0.034], [-0.13, 0.06]], 0.03, { bevel: 0.0026 }));
  k.add('rubber', prism([[-0.333, 0.1], [-0.333, -0.04], [-0.345, -0.044], [-0.358, -0.03], [-0.354, 0.03], [-0.358, 0.094], [-0.348, 0.104]], 0.037, { bevel: 0.004 }));
  k.add('rubber', prism([[-0.3, 0.1], [-0.3, 0.114], [-0.288, 0.12], [-0.17, 0.118], [-0.156, 0.1]], 0.029, { bevel: 0.004 }));
  // Barrel, magazine tube, heat shield
  k.add('metal', turned([[0.2, 0], [0.2, 0.0165], [0.25, 0.0165], [0.258, 0.0138], [0.632, 0.0138], [0.636, 0.0185], [0.688, 0.0185], [0.688, 0.0112], [0.6, 0.0112], [0.6, 0]]), [0, 0.0885, 0]);
  for (let i = 0; i < 3; i++) for (let a = 0; a < 6; a++) k.add('bore', box(0.004, 0.0012, 0.009, { bevel: 0.0002 }), [Math.sin(a * PI / 3) * 0.0183, 0.0885 + Math.cos(a * PI / 3) * 0.0183, 0.647 + i * 0.0145], [0, 0, -a * PI / 3]);
  k.add('metal', turned([[0.2, 0], [0.2, 0.0142], [0.57, 0.0142], [0.572, 0.017], [0.598, 0.017], [0.606, 0.011], [0.606, 0]]), [0, 0.0515, 0]);
  k.add('metal', prism([[-0.019, 0.034], [0.019, 0.034], [0.021, 0.07], [0.019, 0.105], [-0.019, 0.105], [-0.021, 0.07]], 0.018, { axis: 'z', bevel: 0.0024 }), [0, 0, 0.548]);
  for (let i = 0; i < 9; i++) k.add('metal', prism([[-0.0195, 0.082], [0.0195, 0.082], [0.0195, 0.1], [0.011, 0.1095], [-0.011, 0.1095], [-0.0195, 0.1]], 0.0145, { axis: 'z', bevel: 0.0014 }), [0, 0, 0.226 + i * 0.0225]);
  // Pump
  a.add('rubber', prism([[-0.02, 0.026], [0.02, 0.026], [0.024, 0.05], [0.02, 0.072], [-0.02, 0.072], [-0.024, 0.05]], 0.15, { axis: 'z', bevel: 0.002 }), [0, 0, 0.33]);
  for (let i = 0; i < 6; i++) a.add('paint', prism([[-0.02, 0.0215], [0.02, 0.0215], [0.0285, 0.034], [0.0285, 0.066], [0.022, 0.075], [-0.022, 0.075], [-0.0285, 0.066], [-0.0285, 0.034]], 0.0195, { axis: 'z', bevel: 0.0026 }), [0, 0, 0.266 + i * 0.0256]);
  // Side saddle with spare shells
  k.add('rubber', box(0.007, 0.03, 0.132), [0.0268, 0.078, 0.036]);
  for (let i = 0; i < 5; i++) {
    const z = -0.016 + i * 0.0258;
    k.add('shell', rod(-0.022, 0.034, 0.0096), [0.039, 0.082, z], [-PI / 2, 0, 0]);
    k.add('brass', turned([[-0.036, 0], [-0.036, 0.0108], [-0.033, 0.0108], [-0.032, 0.0099], [-0.018, 0.0099], [-0.018, 0]], { bevel: 0.0006 }), [0.039, 0.082, z], [-PI / 2, 0, 0]);
  }
  // Rail and sights
  k.add('metal', box(0.02, 0.007, 0.2), [0, 0.1145, 0.07]);
  for (let i = 0; i < 13; i++) k.add('metal', box(0.024, 0.006, 0.0085, { bevel: 0.001 }), [0, 0.12, -0.022 + i * 0.0153]);
  for (const s of [-1, 1]) k.add('metal', prism([[-0.03, 0.12], [-0.006, 0.12], [-0.014, 0.139], [-0.028, 0.139]], 0.0045, { bevel: 0.001 }), [s * 0.01, 0, 0]);
  k.add('metal', prism([[0.538, 0.103], [0.56, 0.103], [0.556, 0.136], [0.55, 0.136]], 0.0055, { bevel: 0.0011 }));
  k.add('glow', rod(0, 0.001, 0.0018), [0, 0.131, 0.5492], [0, PI, 0]);
  k.add('trim', turned([[0.612, 0.0139], [0.612, 0.0146], [0.626, 0.0146], [0.626, 0.0139]], { bevel: 0.0003 }), [0, 0.0885, 0]);
}

// ── Grenade launcher: six-shot revolver ───────────────────────────────────
function launcher(k, a) {
  const Y = DRUM;
  k.add('rubber', prism([[0.028, 0.03], [-0.026, 0.03], [-0.034, 0.006], [-0.058, -0.078], [-0.05, -0.088], [-0.01, -0.094], [0.01, -0.012]], 0.036, { bevel: 0.0045, round: 0.007 }));
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.add('rubber', box(0.003, 0.005, 0.032, { bevel: 0.001 }), [s * 0.018, 0.0 - i * 0.0125, -0.015 - i * 0.0032], [0.26, 0, 0]);
  // Rear frame, recoil plates and top strap
  k.add('metal', prism([[-0.1, 0.034], [-0.1, 0.1], [-0.07, 0.128], [0.084, 0.142], [0.098, 0.132], [0.098, 0.022], [-0.08, 0.022]], 0.05, { bevel: 0.0036 }));
  k.add('metal', turned([[0.076, 0], [0.076, 0.058], [0.084, 0.069], [0.1, 0.069], [0.1, 0]], { seg: 40, bevel: 0.003 }), [0, Y, 0]);
  k.add('metal', turned([[0.236, 0], [0.236, 0.069], [0.25, 0.069], [0.262, 0.056], [0.262, 0]], { seg: 40, bevel: 0.003 }), [0, Y, 0]);
  k.add('paint', prism([[-0.066, 0.124], [0.08, 0.138], [0.262, 0.138], [0.3, 0.13], [0.3, 0.146], [0.27, 0.156], [0.06, 0.156], [-0.06, 0.14]], 0.032, { bevel: 0.003 }));
  k.add('paint', prism([[0.09, -0.004], [0.25, -0.004], [0.27, 0.006], [0.27, -0.008], [0.25, -0.018], [0.09, -0.018], [0.076, -0.006], [0.076, 0.012]], 0.028, { bevel: 0.0026 }));
  for (const s of [-1, 1]) {
    k.add('paint', prism([[-0.084, 0.044], [0.05, 0.036], [0.066, 0.052], [0.066, 0.1], [0.05, 0.112], [-0.06, 0.1], [-0.084, 0.078]], 0.006, { bevel: 0.0018 }), [s * 0.0258, 0, 0]);
    k.add('trim', prism([[-0.03, 0.062], [0.03, 0.062], [0.044, 0.078], [-0.016, 0.078]], 0.003, { bevel: 0.0008, round: 0.0006 }), [s * 0.0288, 0, 0]);
    for (const z of [-0.066, 0.05]) k.add('steel', rod(-0.002, 0.002, 0.005, { bevel: 0.001 }), [s * 0.029, 0.052, z], [0, PI / 2, 0]);
  }
  // Drum: six chambers with loaded rounds showing at the front
  a.add('metal', turned([[0.106, 0], [0.106, 0.047], [0.23, 0.047], [0.23, 0]], { seg: 36 }), [0, Y, 0]);
  for (let i = 0; i < 6; i++) {
    const turn = (i / 6) * PI * 2, x = Math.sin(turn) * 0.0415, y = Y + Math.cos(turn) * 0.0415;
    a.add('paint', turned([[0.104, 0], [0.104, 0.0245], [0.112, 0.0255], [0.16, 0.0255], [0.163, 0.0236], [0.171, 0.0236], [0.174, 0.0255], [0.232, 0.0255], [0.232, 0.0205], [0.222, 0.0205], [0.222, 0]], { seg: 24 }), [x, y, 0]);
    a.add('brass', turned([[0.2, 0], [0.2, 0.0195], [0.226, 0.0195], [0.231, 0.015], [0.2335, 0.007], [0.234, 0]], { seg: 24 }), [x, y, 0]);
  }
  // Barrel in line with the top chamber
  const by = Y + 0.0415;
  k.add('metal', turned([[0.25, 0], [0.25, 0.034], [0.275, 0.034], [0.28, 0.0285], [0.44, 0.0285], [0.444, 0.035], [0.486, 0.035], [0.492, 0.031], [0.492, 0.0205], [0.36, 0.0205], [0.36, 0]], { seg: 36, bevel: 0.002 }), [0, by, 0]);
  k.add('trim', turned([[0.418, 0.0284], [0.418, 0.0298], [0.434, 0.0298], [0.434, 0.0284]], { seg: 36, bevel: 0.0005 }), [0, by, 0]);
  for (let i = 0; i < 4; i++) k.add('metal', tube(0, 0.007, 0.0325, 0.028, 0.007, { seg: 36 }), [0, by, 0.292 + i * 0.03]);
  for (let a = 0; a < 8; a++) k.add('bore', box(0.009, 0.0012, 0.022, { bevel: 0.0003 }), [Math.sin(a * PI / 4) * 0.0348, by + Math.cos(a * PI / 4) * 0.0348, 0.465], [0, 0, -a * PI / 4]);
  // Foregrip on an under-rail
  k.add('metal', box(0.026, 0.014, 0.16), [0, 0.066, 0.342]);
  for (let i = 0; i < 9; i++) k.add('metal', box(0.03, 0.007, 0.009, { bevel: 0.001 }), [0, 0.0575, 0.278 + i * 0.016]);
  k.add('rubber', prism([[0.312, 0.056], [0.364, 0.056], [0.36, 0.036], [0.354, 0.028], [0.352, -0.044], [0.344, -0.052], [0.324, -0.052], [0.316, -0.044], [0.318, 0.028]], 0.033, { bevel: 0.005, round: 0.006 }));
  // Trigger group and stock
  k.add('metal', prism(stroke([[0.026, 0.028], [0.022, -0.006], [0.032, -0.02], [0.066, -0.02], [0.078, -0.01], [0.08, 0.026]], 0.0068), 0.02, { bevel: 0.0014, round: 0.001 }));
  k.add('steel', prism(stroke([[0.054, 0.028], [0.05, 0.01], [0.057, -0.01]], 0.0065), 0.009, { bevel: 0.001, round: 0.001 }));
  for (const y of [0.05, 0.086]) k.add('steel', rod(-0.29, -0.09, 0.0092), [0, y, 0]);
  k.add('paint', prism([[-0.2, 0.034], [-0.25, 0.034], [-0.25, 0.108], [-0.2, 0.104]], 0.032, { bevel: 0.003 }));
  k.add('rubber', prism([[-0.28, 0.112], [-0.28, -0.012], [-0.302, -0.018], [-0.316, -0.004], [-0.31, 0.05], [-0.316, 0.106], [-0.304, 0.116]], 0.042, { bevel: 0.0045 }));
  // Ladder sight
  for (const s of [-1, 1]) k.add('metal', prism([[0.09, 0.154], [0.102, 0.154], [0.1, 0.196], [0.094, 0.196]], 0.0045, { bevel: 0.001 }), [s * 0.0125, 0, 0]);
  for (const y of [0.17, 0.194]) k.add('metal', box(0.0285, 0.0036, 0.005, { bevel: 0.0008 }), [0, y, 0.097]);
  k.add('metal', prism([[0.268, 0.152], [0.286, 0.148], [0.282, 0.176], [0.277, 0.176]], 0.0055, { bevel: 0.001 }));
  k.add('glow', rod(0, 0.001, 0.0019), [0, 0.1715, 0.2766], [0, PI, 0]);
}

// ── Rocket launcher: a plain old tube over the shoulder ───────────────────
function rocket(k, a) {
  const Y = TUBE;
  // The tube: open at both ends, flared at the back to let the blast out
  k.add('metal', turned([[-0.462, 0.0385], [-0.466, 0.0455], [-0.456, 0.0465], [-0.395, 0.0315], [-0.352, 0.0262], [-0.34, 0.0242], [0.44, 0.0242], [0.444, 0.0276], [0.47, 0.0276], [0.474, 0.0262], [0.474, 0.0208], [0.4, 0.0208], [0.4, 0]], { seg: 32 }), [0, Y, 0]);
  k.add('bore', turned([[-0.36, 0], [-0.36, 0.019], [-0.4, 0.024], [-0.4625, 0.0386]], { seg: 32 }), [0, Y, 0]); k.add('bore', rod(0.401, 0.403, 0.0207), [0, Y, 0]);
  for (const z of [-0.342, 0.19]) k.add('steel', turned([[z - 0.009, 0.0238], [z - 0.009, 0.0288], [z + 0.009, 0.0288], [z + 0.009, 0.0238]]), [0, Y, 0]);
  // Wood round it where his cheek and shoulder lie against it, held by two bands
  k.add('wood', turned([[-0.296, 0.0245], [-0.292, 0.0332], [-0.25, 0.0368], [-0.12, 0.0372], [0.086, 0.0362], [0.112, 0.032], [0.116, 0.0245]], { seg: 32, bevel: 0.003 }), [0, Y, 0]);
  for (const z of [-0.262, 0.066]) k.add('metal', turned([[z - 0.008, 0.036], [z - 0.008, 0.0386], [z + 0.008, 0.0386], [z + 0.008, 0.036]], { seg: 32, bevel: 0.0008 }), [0, Y, 0]);
  // The fore-end has the shape of the shotgun's pump, so the same hand fits (see hold.js)
  k.add('wood', prism([[-0.02, 0.0215], [0.02, 0.0215], [0.0285, 0.034], [0.0285, 0.066], [0.022, 0.0775], [-0.022, 0.0775], [-0.0285, 0.066], [-0.0285, 0.034]], 0.232, { axis: 'z', bevel: 0.0042 }), [0, 0, 0.316]);
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) k.add('bore', box(0.0016, 0.0042, 0.17, { bevel: 0.0005 }), [s * 0.0283, 0.042 + i * 0.013, 0.316]);
  for (const z of [0.206, 0.428]) k.add('metal', prism([[-0.0205, 0.02], [0.0205, 0.02], [0.0296, 0.034], [0.0296, 0.066], [0.0275, 0.1], [0.0275, Y], [0.0195, Y + 0.0195], [0, Y + 0.0276], [-0.0195, Y + 0.0195], [-0.0275, Y], [-0.0275, 0.1], [-0.0296, 0.066], [-0.0296, 0.034]], 0.013, { axis: 'z', bevel: 0.0016 }), [0, 0, z]);
  // Trigger group under it, with a grip before and a stub of one behind
  k.add('metal', prism([[-0.07, 0.036], [-0.07, 0.074], [0.092, 0.074], [0.092, 0.046], [0.076, 0.026], [-0.05, 0.026]], 0.03, { bevel: 0.0028 })); k.add('metal', prism([[-0.052, 0.034], [-0.052, 0.06], [0.06, 0.06], [0.072, 0.048], [0.06, 0.034]], 0.0345, { bevel: 0.0016 }));
  for (const s of [-1, 1]) for (const z of [-0.036, 0.046]) k.add('steel', rod(-0.002, 0.002, 0.0045, { bevel: 0.001 }), [s * 0.0178, 0.047, z], [0, PI / 2, 0]);
  k.add('steel', prism([[-0.082, 0.05], [-0.068, 0.046], [-0.064, 0.062], [-0.076, 0.072], [-0.088, 0.066]], 0.011, { bevel: 0.0016 })); // hammer
  k.add('wood', prism([[0.026, 0.03], [-0.026, 0.03], [-0.034, 0.006], [-0.056, -0.076], [-0.048, -0.087], [-0.01, -0.092], [0.009, -0.012]], 0.034, { bevel: 0.0055, round: 0.008 })); k.add('metal', prism([[-0.0575, -0.074], [-0.049, -0.0895], [-0.0095, -0.0945], [-0.0065, -0.084]], 0.03, { bevel: 0.002 }));
  k.add('metal', prism(stroke([[0.026, 0.028], [0.022, -0.006], [0.032, -0.02], [0.066, -0.02], [0.078, -0.01], [0.08, 0.026]], 0.006), 0.017, { bevel: 0.0014, round: 0.001 })); k.add('steel', prism(stroke([[0.054, 0.028], [0.05, 0.01], [0.057, -0.01]], 0.0065), 0.0085, { bevel: 0.001, round: 0.001 }));
  k.add('wood', prism([[-0.186, 0.064], [-0.23, 0.064], [-0.237, 0.03], [-0.244, -0.012], [-0.236, -0.02], [-0.212, -0.022], [-0.204, -0.014]], 0.03, { bevel: 0.005, round: 0.007 })); k.add('metal', prism([[-0.18, 0.06], [-0.18, 0.074], [-0.238, 0.074], [-0.238, 0.056]], 0.033, { bevel: 0.0018 }));
  // Sling, slack from the back band to the front one
  for (const z of [-0.262, 0.428]) k.add('steel', prism(stroke([[z - 0.01, Y - 0.03], [z - 0.012, Y - 0.046], [z + 0.012, Y - 0.046], [z + 0.01, Y - 0.03]], 0.0036), 0.004, { bevel: 0.0008, round: 0.0008 }), [0.0325, 0, 0]);
  const strap = Array.from({ length: 15 }, (_, i) => { const u = i / 14; return [-0.262 + 0.69 * u, Y - 0.046 - 0.17 * Math.sin(PI * u) ** 0.8 - 0.01 * Math.sin(9 * u)]; }); k.add('rubber', prism(stroke(strap, 0.0026), 0.024, { bevel: 0.0006, round: 0.0008 }), [0.036, 0, 0]);
  // Sights that fold up off the tube: a leaf with a notch, and a post
  k.add('metal', prism([[0.13, Y + 0.022], [0.166, Y + 0.022], [0.162, Y + 0.036], [0.134, Y + 0.036]], 0.024, { bevel: 0.0016 })); for (const s of [-1, 1]) k.add('metal', prism([[0.145, Y + 0.034], [0.151, Y + 0.034], [0.15, Y + 0.075], [0.146, Y + 0.075]], 0.0034, { bevel: 0.0008 }), [s * 0.0098, 0, 0]);
  for (const y of [0.044, 0.062]) k.add('metal', box(0.0225, 0.0034, 0.004, { bevel: 0.0008 }), [0, Y + y, 0.148]);
  k.add('metal', prism([[0.398, Y + 0.022], [0.422, Y + 0.022], [0.416, Y + 0.038], [0.404, Y + 0.038]], 0.018, { bevel: 0.0014 })); k.add('metal', prism([[0.4065, Y + 0.036], [0.4135, Y + 0.036], [0.4115, Y + 0.0705], [0.4085, Y + 0.0705]], 0.0026, { bevel: 0.0006 })); k.add('steel', tube(0.4, 0.42, 0.0125, 0.0108, 0.02, { seg: 20 }), [0, Y + 0.0685, 0]);
  k.add('trim', turned([[-0.322, 0.0241], [-0.322, 0.0254], [-0.31, 0.0254], [-0.31, 0.0241]], { bevel: 0.0004 }), [0, Y, 0]);
  // The round in the front of it
  a.add('steel', turned([[0.41, 0], [0.41, 0.0196], [0.488, 0.0196], [0.492, 0.0164], [0.516, 0.0164], [0.52, 0.021], [0.53, 0.021]], { seg: 28 }), [0, Y, 0]);
  a.add('war', turned([[0.528, 0.0205], [0.546, 0.0335], [0.562, 0.0415], [0.584, 0.0438], [0.64, 0.0428], [0.7, 0.031], [0.744, 0.0192], [0.75, 0.0165], [0.75, 0]], { seg: 32, bevel: 0.0012 }), [0, Y, 0]);
  a.add('brass', turned([[0.568, 0.0425], [0.57, 0.0446], [0.586, 0.0446], [0.588, 0.0425]], { seg: 32, bevel: 0.0005 }), [0, Y, 0]);
  a.add('steel', turned([[0.749, 0.0166], [0.768, 0.0152], [0.773, 0.0098], [0.786, 0.0086], [0.79, 0.0056], [0.792, 0]], { seg: 20, bevel: 0.0008 }), [0, Y, 0]);
}

const V = (...a) => new THREE.Vector3(...a);
const weapon = (id, name, blurb, build, paint, sockets, length, wear = WEAR.default) => ({
  id, name, category: 'Weapons', blurb, length,
  params: [{ ...PAINT, default: paint }, TRIM, { ...WEAR, default: wear }, DIRT],
  create: (v) => make(id, build, sockets, v),
});

// Hand sockets: bar = direction of the bar the fist closes on (thumb side), palm = the way the palm faces.
const upright = (pos) => ({ pos: V(...pos), bar: V(0, 1, 0), palm: V(-1, 0, 0) });
const FIST = { pos: V(0.012, -0.028, 0.012), bar: V(0, 1, 0.18), palm: V(-1, 0, -0.35) }, LAID = { support: { pos: V(0, 0.034, 0.33), bar: V(0, 0, 1), palm: V(0.5, 0.86, 0) } }; // where his left hand goes: round his right, or under the front end
export const WEAPONS = [
  weapon('handgun', 'G17 pistol', 'American side. A square 9 mm pistol on a polymer frame. Rides in the right thigh holster.', pistol, '#34332f', { support: FIST, muzzle: V(0, 0.0755, 0.134) }, 0.21, 0.28),
  weapon('rifle', 'M16 rifle', 'American side. The 5.56 mm service rifle, with its carrying handle and a full-length stock. Fires three at a time.', m16, '#3a3a37', { ...LAID, muzzle: V(0, BORE, 0.698), eye: SIGHTS }, 1.05, 0.34),
  weapon('sniper', 'M2010 sniper rifle', 'American side. Bolt action in .300 magnum on a metal chassis, with a scope and a big brake on the muzzle. One round is enough.', magnum, '#6f6549', { ...LAID, muzzle: V(0, BORE, 0.892), eye: SCOPE, glass: 0.285, bolt: { bar: V(0.84, -0.42, -0.1), palm: V(0.3, -0.12, 1) } }, 1.25, 0.4),
  weapon('mk14', 'Mk 14 rifle', 'American side. A 7.62 mm battle rifle in a new metal stock. One heavy round to a pull, and accurate a long way off.', mk14, '#55503f', { ...LAID, muzzle: V(0, BORE, 0.734), eye: SIGHTS }, 1.09, 0.38),
  weapon('m249', 'M249 machine gun', 'American side. Belt fed, two hundred rounds in the box. Fires for as long as the trigger is held.', m249, '#3c3c39', { ...LAID, muzzle: V(0, BORE, 0.684), eye: SIGHTS }, 1.04, 0.36),
  weapon('makarov', 'Makarov pistol', 'Raiders. A small steel pistol with a brown grip.', makarov, '#4b4b49', { support: FIST, muzzle: V(0, 0.066, 0.106) }, 0.18, 0.36),
  weapon('ak', 'AK-74 rifle', 'Raiders. Wood, stamped steel and a curved magazine. Fires for as long as the trigger is held.', ak, '#4b4b49', { ...LAID, muzzle: V(0, BORE, 0.645), eye: SIGHTS }, 0.99, 0.4),
  weapon('svd', 'SVD sniper rifle', 'Raiders. Long and thin, with a scope, and loads itself: a second shot comes quickly.', svd, '#4b4b49', { ...LAID, muzzle: V(0, BORE, 0.818), eye: SCOPE, glass: 0.226 }, 1.17, 0.38),
  weapon('rpk', 'RPK machine gun', 'Raiders. The rifle made heavier, on two legs, with a long magazine.', rpk, '#4b4b49', { ...LAID, muzzle: V(0, BORE, 0.76), eye: SIGHTS }, 1.11, 0.4),
  weapon('shotgun', 'Shotgun', 'Pump-action breacher with a shell saddle and vented shield.', shotgun, '#6e6a54', { support: { pos: V(0, 0.034, 0.33), bar: V(0, 0, 1), palm: V(0.5, 0.86, 0) }, muzzle: V(0, 0.0885, 0.69) }, 1.05),
  weapon('launcher', 'Grenade launcher', 'Six-shot revolver launcher with a vertical foregrip.', launcher, '#6e6a54', { support: upright([0, -0.008, 0.336]), muzzle: V(0, 0.1035, 0.49) }, 0.81),
  weapon('rocket', 'Rocket launcher', 'A tube with wood round it and a rocket in the end. One shot, then it has to be loaded again.', rocket, '#6a6652', { support: { pos: V(0, 0.034, 0.33), bar: V(0, 0, 1), palm: V(0.5, 0.86, 0) }, muzzle: V(0, TUBE, 0.474), back: 0.94 }, 1.27, 0.6),
];
