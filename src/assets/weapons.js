// Weapon models. Convention: origin at the pistol grip, barrel along +z, +y up, metres.
// sockets.support tells the character's left hand where and how to hold the weapon.
import * as THREE from 'three';
import { Assembly, assemble, prism, box, turned, rod, tube, stroke } from '../kit/hardsurface.js';
import { weathered, glowMaterial, visorMaterial, wearControls } from '../kit/materials.js';
import { smooth } from '../kit/noise.js';

const PI = Math.PI, DRUM = 0.062, BORE = 0.087, SCOPE = 0.151, SIGHTS = 0.147, RAIL_BORE = 0.0102, TUBE = 0.099; // height of the launcher's drum axis, of both rifles' barrels, of the sniper's scope and of the assault rifle's sights; how wide the ring at the back of those is; and of the rocket launcher's tube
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
      if (name === 'handgun') part.position.z = -0.036 * (x < 0.035 ? smooth(0, 0.035, x) : 1 - smooth(0.05, 0.13, x));
      if (name === 'shotgun') { this.support = 0.075 * (smooth(0.3, 0.48, x) - smooth(0.52, 0.72, x)); part.position.z = -this.support; }
      if (name === 'rifle') part.position.z = -0.05 * (x < 0.016 ? smooth(0, 0.016, x) : 1 - smooth(0.024, 0.06, x));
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

// ── Handgun: heavy slab-sided sidearm ─────────────────────────────────────
function handgun(k, a) {
  const grip = [[0.026, 0.036], [-0.03, 0.036], [-0.036, 0.014], [-0.056, -0.076], [-0.05, -0.084], [-0.008, -0.088], [0.012, -0.012]];
  k.add('rubber', prism(grip, 0.031, { bevel: 0.004, round: 0.006 }));
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.add('rubber', box(0.003, 0.0045, 0.03, { bevel: 0.001 }), [s * 0.0155, 0.006 - i * 0.0125, -0.013 - i * 0.0028], [0.22, 0, 0]);
  k.add('metal', prism([[-0.062, -0.082], [0.0, -0.09], [0.004, -0.1], [-0.064, -0.093]], 0.034, { bevel: 0.002 }));
  // Frame and trigger guard
  k.add('paint', prism([[-0.05, 0.034], [-0.06, 0.05], [-0.056, 0.062], [0.156, 0.062], [0.156, 0.04], [0.148, 0.034]], 0.031, { bevel: 0.002 }));
  k.add('paint', prism(stroke([[0.024, 0.036], [0.02, -0.002], [0.032, -0.014], [0.07, -0.014], [0.082, -0.002], [0.086, 0.036]], 0.0065), 0.018, { bevel: 0.0014, round: 0.001 }));
  k.add('steel', prism(stroke([[0.05, 0.036], [0.048, 0.018], [0.054, 0.0]], 0.006), 0.008, { bevel: 0.001, round: 0.001 }));
  for (let i = 0; i < 4; i++) k.add('metal', box(0.024, 0.005, 0.0075), [0, 0.032, 0.104 + i * 0.013]);
  // Slide
  a.add('metal', prism([[-0.062, 0.065], [-0.066, 0.094], [-0.056, 0.104], [0.166, 0.104], [0.176, 0.094], [0.176, 0.065]], 0.036, { bevel: 0.0036 }));
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) a.add('metal', box(0.003, 0.03, 0.004, { bevel: 0.0009 }), [s * 0.0182, 0.084, -0.052 + i * 0.008], [-0.18, 0, 0]);
  for (const s of [-1, 1]) {
    a.add('paint', prism([[0.03, 0.071], [0.158, 0.071], [0.166, 0.08], [0.158, 0.093], [0.044, 0.093]], 0.004, { bevel: 0.0012 }), [s * 0.0178, 0, 0]);
    a.add('trim', prism([[0.05, 0.078], [0.09, 0.078], [0.095, 0.086], [0.055, 0.086]], 0.0024, { bevel: 0.0006, round: 0.0004 }), [s * 0.0199, 0, 0]);
    k.add('steel', rod(-0.0015, 0.0015, 0.0038, { bevel: 0.0008 }), [s * 0.0162, 0.047, 0.012], [0, PI / 2, 0]);
    k.add('steel', rod(-0.0015, 0.0015, 0.003, { bevel: 0.0008 }), [s * 0.0162, 0.047, 0.09], [0, PI / 2, 0]);
  }
  a.add('bore', box(0.012, 0.013, 0.036, { bevel: 0.0005 }), [-0.0135, 0.0985, 0.002]);
  a.add('steel', box(0.011, 0.0125, 0.034), [-0.012, 0.0982, 0.002]);
  // Muzzle
  k.add('steel', tube(0.14, 0.19, 0.0125, 0.0075, 0.045), [0, 0.085, 0]);
  k.add('bore', rod(0.146, 0.148, 0.0074), [0, 0.085, 0]);
  a.add('metal', prism([[-0.0175, 0.066], [0.0175, 0.066], [0.0175, 0.099], [0.011, 0.106], [-0.011, 0.106], [-0.0175, 0.099]], 0.011, { axis: 'z', bevel: 0.0018 }), [0, 0, 0.178]);
  a.add('bore', rod(0, 0.0012, 0.0128), [0, 0.085, 0.1835]);
  k.add('steel', tube(0.176, 0.1885, 0.0122, 0.0075, 0.012), [0, 0.085, 0]);
  // Sights, hammer
  a.add('metal', prism([[0.142, 0.103], [0.158, 0.103], [0.158, 0.113], [0.154, 0.113]], 0.0045, { bevel: 0.0008 }));
  a.add('glow', rod(0, 0.001, 0.0014), [0, 0.1095, 0.1528], [0, PI, 0]);
  for (const s of [-1, 1]) a.add('metal', prism([[-0.054, 0.103], [-0.036, 0.103], [-0.042, 0.113], [-0.054, 0.113]], 0.008, { bevel: 0.001 }), [s * 0.0075, 0, 0]);
  k.add('steel', prism([[-0.062, 0.062], [-0.056, 0.082], [-0.07, 0.092], [-0.077, 0.086], [-0.068, 0.076]], 0.009, { bevel: 0.0012 }));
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

// ── Rifle: a short assault rifle, with plain sights on a rail ─────────────
function rifle(k, a) {
  k.add('rubber', prism([[0.026, 0.034], [-0.03, 0.034], [-0.036, 0.008], [-0.058, -0.072], [-0.05, -0.084], [-0.012, -0.089], [0.008, -0.01]], 0.032, { bevel: 0.0045, round: 0.007 }));
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.add('rubber', box(0.003, 0.005, 0.031, { bevel: 0.001 }), [s * 0.016, 0.004 - i * 0.0125, -0.016 - i * 0.0032], [0.26, 0, 0]);
  // Lower half, with the well the magazine goes up into
  k.add('paint', prism([[-0.092, 0.066], [-0.092, 0.046], [-0.07, 0.03], [0.088, 0.03], [0.09, -0.004], [0.098, -0.012], [0.166, -0.002], [0.172, 0.006], [0.186, 0.04], [0.186, 0.066]], 0.036, { bevel: 0.0026 }));
  for (const s of [-1, 1]) {
    k.add('paint', prism([[0.1, 0.004], [0.158, 0.012], [0.168, 0.046], [0.1, 0.046]], 0.0034, { bevel: 0.001 }), [s * 0.0184, 0, 0]);
    k.add('trim', prism([[0.02, 0.041], [0.054, 0.041], [0.061, 0.052], [0.027, 0.052]], 0.0022, { bevel: 0.0006, round: 0.0004 }), [s * 0.0186, 0, 0]);
    for (const z of [-0.074, 0.176]) k.add('steel', rod(-0.002, 0.002, 0.0042, { bevel: 0.001 }), [s * 0.0186, 0.054, z], [0, PI / 2, 0]);
  }
  // Selector and catch on the left, magazine button on the right
  k.add('steel', prism([[-0.03, 0.05], [-0.006, 0.046], [-0.004, 0.052], [-0.028, 0.058]], 0.004, { bevel: 0.001 }), [0.0196, 0, 0]); k.add('steel', rod(-0.002, 0.003, 0.005, { bevel: 0.001 }), [0.0185, 0.052, -0.028], [0, PI / 2, 0]);
  k.add('steel', prism([[0.066, 0.036], [0.074, 0.036], [0.077, 0.064], [0.069, 0.064]], 0.0036, { bevel: 0.0009 }), [0.0192, 0, 0]); k.add('steel', rod(-0.002, 0.003, 0.0046, { bevel: 0.001 }), [-0.0185, 0.044, 0.079], [0, -PI / 2, 0]);
  // Upper half: the port the cases come out of on the right, a lump behind it to throw them clear, and the button to push the bolt home
  k.add('metal', prism([[-0.092, 0.064], [-0.092, 0.092], [-0.08, 0.108], [0.19, 0.108], [0.196, 0.1], [0.196, 0.064]], 0.038, { bevel: 0.0034 }));
  k.add('bore', box(0.0024, 0.0165, 0.07, { bevel: 0.0005 }), [-0.0186, 0.0865, 0.074]);
  k.add('metal', prism([[0.012, 0.074], [0.03, 0.076], [0.03, 0.1], [0.02, 0.1]], 0.011, { bevel: 0.0026 }), [-0.0215, 0, 0]);
  k.add('metal', prism([[0.036, 0.0725], [0.112, 0.0725], [0.112, 0.0765], [0.036, 0.0765]], 0.0036, { bevel: 0.0009 }), [-0.0202, 0, 0]);
  k.add('metal', rod(-0.004, 0.017, 0.0075, { bevel: 0.0012 }), [-0.0168, 0.09, -0.018], [0, -2.5, 0]); k.add('steel', rod(0.016, 0.023, 0.0058, { bevel: 0.0012 }), [-0.0168, 0.09, -0.018], [0, -2.5, 0]);
  k.add('metal', prism([[-0.022, -0.107], [-0.02, -0.112], [0.02, -0.112], [0.022, -0.107], [0.0085, -0.088], [-0.0085, -0.088]].map(([x, z]) => [z, x]), 0.0085, { bevel: 0.0014 }), [0, 0.1, 0], [0, 0, PI / 2]); // cocking handle
  // Trigger
  k.add('metal', prism(stroke([[0.026, 0.032], [0.022, 0.0], [0.032, -0.013], [0.074, -0.013], [0.088, -0.004]], 0.0058), 0.0155, { bevel: 0.0014, round: 0.001 }));
  k.add('steel', prism(stroke([[0.054, 0.032], [0.05, 0.014], [0.057, -0.004]], 0.006), 0.0082, { bevel: 0.001, round: 0.001 }));
  // Magazine, curved forward, pressed steel with a rubber foot
  k.add('metal', prism([[0.1, 0.01], [0.16, 0.01], [0.163, -0.03], [0.171, -0.072], [0.186, -0.118], [0.127, -0.137], [0.112, -0.09], [0.103, -0.042]], 0.0235, { bevel: 0.0022 }));
  for (const [z0, z1] of [[0.117, 0.146], [0.1335, 0.163]]) for (const s of [-1, 1]) k.add('metal', prism([[z0 - 0.003, -0.018], [z0 + 0.003, -0.018], [z0 + 0.0065, -0.056], [z0 + 0.0125, -0.086], [z1 + 0.003, -0.119], [z1 - 0.003, -0.121], [z0 + 0.0065, -0.087], [z0 + 0.0005, -0.057]], 0.0026, { bevel: 0.0008 }), [s * 0.0121, 0, 0]);
  k.add('rubber', prism([[0.123, -0.133], [0.188, -0.112], [0.192, -0.122], [0.127, -0.144]], 0.028, { bevel: 0.002 }));
  // Stock, sliding on its tube, with a thick pad
  k.add('metal', rod(-0.3, -0.088, 0.0142, { bevel: 0.0012 }), [0, 0.083, 0]); k.add('metal', rod(-0.103, -0.09, 0.0186, { bevel: 0.0012 }), [0, 0.083, 0]);
  k.add('paint', prism([[-0.168, 0.104], [-0.164, 0.09], [-0.164, 0.062], [-0.186, 0.054], [-0.238, 0.04], [-0.292, -0.034], [-0.33, -0.038], [-0.33, 0.1], [-0.318, 0.108], [-0.176, 0.108]], 0.034, { bevel: 0.0036 }));
  for (const s of [-1, 1]) { k.add('bore', prism([[-0.247, 0.034], [-0.29, -0.022], [-0.314, -0.024], [-0.314, 0.034]], 0.0016, { bevel: 0.0004, round: 0.004 }), [s * 0.0168, 0, 0]); k.add('metal', prism([[-0.178, 0.07], [-0.3, 0.07], [-0.306, 0.076], [-0.3, 0.082], [-0.178, 0.082], [-0.172, 0.076]], 0.0024, { bevel: 0.0008 }), [s * 0.0172, 0, 0]); }
  k.add('metal', prism([[-0.196, 0.05], [-0.224, 0.042], [-0.222, 0.034], [-0.194, 0.042]], 0.016, { bevel: 0.0014 })); // the catch that lets it slide
  k.add('rubber', prism([[-0.328, 0.104], [-0.328, -0.042], [-0.34, -0.046], [-0.352, -0.032], [-0.348, 0.03], [-0.352, 0.096], [-0.342, 0.108]], 0.037, { bevel: 0.004 }));
  // Fore-end. The lower half is the shape of the shotgun's pump, so the same hand fits (see hold.js); the upper is narrower, with vents
  k.add('paint', prism([[-0.02, 0.0215], [0.02, 0.0215], [0.0285, 0.034], [0.0285, 0.066], [0.022, 0.075], [-0.022, 0.075], [-0.0285, 0.066], [-0.0285, 0.034]], 0.246, { axis: 'z', bevel: 0.0032 }), [0, 0, 0.321]);
  k.add('metal', prism([[-0.0205, 0.07], [0.0205, 0.07], [0.0212, 0.09], [0.0175, 0.105], [0.011, 0.1105], [-0.011, 0.1105], [-0.0175, 0.105], [-0.0212, 0.09]], 0.246, { axis: 'z', bevel: 0.0024 }), [0, 0, 0.321]);
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.add('bore', prism([[-0.0125, 0], [-0.009, -0.0042], [0.009, -0.0042], [0.0125, 0], [0.009, 0.0042], [-0.009, 0.0042]], 0.0016, { bevel: 0.0003, round: 0.0006 }), [s * 0.0209, 0.0875, 0.226 + i * 0.038]);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.add('bore', prism([[-0.012, 0], [-0.007, -0.0045], [0.007, -0.0045], [0.012, 0], [0.007, 0.0045], [-0.007, 0.0045]], 0.0016, { bevel: 0.0003, round: 0.0006 }), [s * 0.0283, 0.05, 0.386 + i * 0.024]);
  k.add('metal', prism([[-0.0205, 0.02], [0.0205, 0.02], [0.0295, 0.034], [0.0295, 0.066], [0.0235, 0.077], [0.022, 0.092], [0.018, 0.1065], [-0.018, 0.1065], [-0.022, 0.092], [-0.0235, 0.077], [-0.0295, 0.066], [-0.0295, 0.034]], 0.01, { axis: 'z', bevel: 0.002 }), [0, 0, 0.441]);
  k.add('steel', prism(stroke([[0.42, 0.024], [0.42, 0.011], [0.437, 0.011], [0.437, 0.024]], 0.0045), 0.012, { bevel: 0.001, round: 0.001 })); // sling loop
  // Barrel, gas block, and a slotted flash hider
  k.add('metal', turned([[0.43, 0], [0.43, 0.0108], [0.462, 0.0108], [0.466, 0.0092], [0.552, 0.0092], [0.554, 0.0104], [0.56, 0.0122], [0.602, 0.0122], [0.605, 0.0108], [0.605, 0.0058], [0.552, 0.0058], [0.552, 0]]), [0, BORE, 0]);
  k.add('metal', prism([[0.468, 0.072], [0.492, 0.072], [0.492, 0.098], [0.486, 0.103], [0.474, 0.103], [0.468, 0.098]], 0.023, { bevel: 0.0024 }));
  for (let i = 0; i < 6; i++) { const t = (i * PI) / 3; k.add('bore', box(0.0032, 0.0014, 0.029, { bevel: 0.0003 }), [Math.sin(t) * 0.0122, BORE + Math.cos(t) * 0.0122, 0.582], [0, 0, -t]); }
  k.add('trim', turned([[0.536, 0.0093], [0.536, 0.0101], [0.546, 0.0101], [0.546, 0.0093]], { bevel: 0.0003 }), [0, BORE, 0]);
  // Rail along the top, and the sights standing up from it: a ring to look through, a post between two ears. All blackened, so that nothing shines in his eye
  k.add('rubber', box(0.0205, 0.0075, 0.516), [0, 0.1125, 0.182]);
  for (let i = 0; i < 33; i++) if (i < 1 || (i > 3 && i < 31)) k.add('rubber', box(0.0245, 0.0056, 0.0085, { bevel: 0.001 }), [0, 0.1182, -0.066 + i * 0.0156]);
  k.add('rubber', prism([[-0.055, 0.115], [-0.018, 0.115], [-0.018, 0.124], [-0.026, 0.129], [-0.047, 0.129], [-0.055, 0.124]], 0.027, { bevel: 0.0018 })); k.add('steel', rod(-0.0155, 0.0155, 0.0026, { bevel: 0.0008 }), [0, 0.1235, -0.036], [0, PI / 2, 0]);
  for (const s of [-1, 1]) k.add('rubber', prism([[-0.041, 0.126], [-0.031, 0.126], [-0.032, 0.139], [-0.04, 0.139]], 0.0044, { bevel: 0.001 }), [s * 0.0075, 0, 0]);
  k.add('rubber', turned([[-0.0385, RAIL_BORE], [-0.0385, 0.0126], [-0.0335, 0.0126], [-0.0335, RAIL_BORE], [-0.0385, RAIL_BORE]], { seg: 30, bevel: 0.0008 }), [0, SIGHTS, 0]);
  k.add('rubber', prism([[0.409, 0.115], [0.438, 0.115], [0.438, 0.124], [0.432, 0.128], [0.415, 0.128], [0.409, 0.124]], 0.026, { bevel: 0.0018 }));
  for (const s of [-1, 1]) k.add('rubber', prism([[-0.0022, 0.124], [0.0022, 0.124], [0.0022, 0.137], [0.0042, 0.147], [0.0022, 0.155], [-0.0002, 0.155], [0.0004, 0.147], [-0.0022, 0.138]].map(([x, y]) => [x * s, y]), 0.009, { axis: 'z', bevel: 0.0007 }), [s * 0.0082, 0, 0.4235]);
  k.add('rubber', prism([[0.4205, 0.126], [0.4265, 0.126], [0.4255, SIGHTS], [0.4215, SIGHTS]], 0.0026, { bevel: 0.0006 })); k.add('glow', rod(0, 0.0008, 0.00125), [0, SIGHTS - 0.0019, 0.421], [0, PI, 0]);
  // The bolt, seen in the port
  a.add('steel', box(0.003, 0.0135, 0.064, { bevel: 0.0008 }), [-0.0192, 0.0865, 0.0745]);
}

// ── Sniper rifle: bolt action, with a scope ───────────────────────────────
const KNOB = [-0.069, 0.066, -0.036]; // the end of the bolt handle, closed
function sniper(k, a) {
  k.add('rubber', prism([[0.026, 0.034], [-0.03, 0.034], [-0.036, 0.008], [-0.056, -0.072], [-0.048, -0.083], [-0.01, -0.088], [0.01, -0.01]], 0.033, { bevel: 0.0045, round: 0.007 }));
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.add('rubber', box(0.003, 0.005, 0.031, { bevel: 0.001 }), [s * 0.0165, 0.004 - i * 0.0125, -0.015 - i * 0.003], [0.24, 0, 0]);
  // Stock: one solid piece, hollowed behind the grip, with a raised rest for the cheek and a thick pad
  k.add('paint', prism([[-0.084, 0.074], [-0.084, 0.03], [-0.118, 0.022], [-0.165, 0.008], [-0.25, -0.018], [-0.3, -0.046], [-0.34, -0.048], [-0.34, 0.07], [-0.3, 0.074]], 0.036, { bevel: 0.0042 }));
  for (const s of [-1, 1]) k.add('metal', prism([[-0.17, 0.05], [-0.17, 0.028], [-0.2, 0.018], [-0.275, -0.004], [-0.3, -0.004], [-0.3, 0.05]], 0.003, { bevel: 0.001 }), [s * 0.0178, 0, 0]);
  k.add('paint', prism([[-0.318, 0.07], [-0.318, 0.094], [-0.306, 0.107], [-0.228, 0.107], [-0.214, 0.096], [-0.214, 0.07]], 0.03, { bevel: 0.005 }));
  for (const z of [-0.29, -0.242]) k.add('steel', rod(-0.0165, 0.0165, 0.0042, { bevel: 0.0008 }), [0, 0.08, z], [0, PI / 2, 0]);
  k.add('rubber', prism([[-0.338, 0.076], [-0.338, -0.052], [-0.35, -0.056], [-0.363, -0.042], [-0.358, 0.008], [-0.363, 0.066], [-0.352, 0.08]], 0.039, { bevel: 0.004 }));
  k.add('metal', prism(stroke([[-0.262, -0.02], [-0.262, -0.034], [-0.278, -0.042]], 0.005), 0.012, { bevel: 0.001, round: 0.001 })); // sling loop
  // Bed and receiver. The bolt runs out over the wrist of the stock, so nothing there stands higher than its underside
  k.add('paint', prism([[-0.088, 0.072], [-0.088, 0.034], [-0.07, 0.026], [0.09, 0.026], [0.1, 0.02], [0.182, 0.02], [0.192, 0.026], [0.215, 0.026], [0.215, 0.072]], 0.044, { bevel: 0.003 }));
  for (const s of [-1, 1]) {
    k.add('metal', prism([[-0.074, 0.038], [0.075, 0.038], [0.09, 0.05], [0.09, 0.064], [-0.06, 0.064], [-0.074, 0.054]], 0.004, { bevel: 0.0012 }), [s * 0.0222, 0, 0]);
    k.add('trim', prism([[0.012, 0.045], [0.052, 0.045], [0.06, 0.057], [0.02, 0.057]], 0.0024, { bevel: 0.0006, round: 0.0004 }), [s * 0.0244, 0, 0]);
    for (const z of [-0.06, 0.155]) k.add('steel', rod(-0.002, 0.002, 0.0044, { bevel: 0.001 }), [s * 0.0228, 0.05, z], [0, PI / 2, 0]);
  }
  k.add('metal', turned([[-0.082, 0.0118], [-0.082, 0.0195], [-0.012, 0.0195], [-0.01, 0.0118]]), [0, BORE, 0]); // rear bridge
  k.add('metal', turned([[0.108, 0.0118], [0.11, 0.0205], [0.2, 0.0205], [0.216, 0.0175], [0.216, 0]]), [0, BORE, 0]); // front ring
  k.add('metal', prism([[0.003, 0.072], [0.021, 0.072], [0.021, 0.102], [0.012, 0.107], [0.003, 0.107]], 0.13, { axis: 'z', bevel: 0.002 }), [0, 0, 0.05]); // far wall, with the port open on the right
  k.add('bore', box(0.02, 0.006, 0.12, { bevel: 0.0006 }), [-0.006, 0.0745, 0.05]);
  k.add('metal', prism(stroke([[0.026, 0.03], [0.022, -0.004], [0.034, -0.018], [0.074, -0.018], [0.088, -0.006], [0.092, 0.03]], 0.0062), 0.017, { bevel: 0.0014, round: 0.001 }));
  k.add('steel', prism(stroke([[0.052, 0.03], [0.048, 0.012], [0.055, -0.007]], 0.006), 0.0085, { bevel: 0.001, round: 0.001 }));
  // Magazine
  k.add('metal', prism([[0.104, 0.03], [0.18, 0.03], [0.176, -0.044], [0.17, -0.05], [0.106, -0.042], [0.102, -0.036]], 0.027, { bevel: 0.0024 }));
  for (const z of [0.122, 0.141, 0.16]) for (const s of [-1, 1]) k.add('metal', prism([[z - 0.0035, 0.012], [z + 0.0035, 0.012], [z + 0.002, -0.036], [z - 0.005, -0.036]], 0.003, { bevel: 0.0008 }), [s * 0.0138, 0, 0]);
  k.add('rubber', prism([[0.099, -0.036], [0.178, -0.045], [0.177, -0.055], [0.1, -0.046]], 0.031, { bevel: 0.002 }));
  // Fore-end. Where he holds it, it is the shape of the shotgun's pump, so the same hand fits (see hold.js)
  k.add('paint', prism([[-0.02, 0.0215], [0.02, 0.0215], [0.0285, 0.034], [0.0285, 0.066], [0.022, 0.075], [-0.022, 0.075], [-0.0285, 0.066], [-0.0285, 0.034]], 0.31, { axis: 'z', bevel: 0.0034 }), [0, 0, 0.365]);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.add('bore', prism([[-0.012, 0], [-0.007, -0.005], [0.007, -0.005], [0.012, 0], [0.007, 0.005], [-0.007, 0.005]], 0.0016, { bevel: 0.0003, round: 0.0006 }), [s * 0.0283, 0.05, 0.43 + i * 0.03]);
  k.add('metal', prism([[-0.0205, 0.02], [0.0205, 0.02], [0.0295, 0.034], [0.0295, 0.066], [0.0228, 0.0762], [-0.0228, 0.0762], [-0.0295, 0.066], [-0.0295, 0.034]], 0.012, { axis: 'z', bevel: 0.0022 }), [0, 0, 0.514]);
  k.add('steel', prism(stroke([[0.486, 0.024], [0.486, 0.01], [0.504, 0.01], [0.504, 0.024]], 0.0045), 0.012, { bevel: 0.001, round: 0.001 }));
  // Heavy barrel, fluted, with a brake
  k.add('metal', turned([[0.2, 0], [0.2, 0.0162], [0.3, 0.0158], [0.42, 0.0122], [0.722, 0.0116], [0.724, 0.0152], [0.73, 0.0166], [0.796, 0.0166], [0.8, 0.0148], [0.8, 0.0062], [0.72, 0.0062], [0.72, 0]]), [0, BORE, 0]);
  for (let i = 0; i < 6; i++) { const t = ((i + 0.5) * PI) / 3; k.add('bore', box(0.0042, 0.0014, 0.21, { bevel: 0.0003 }), [Math.sin(t) * 0.0116, BORE + Math.cos(t) * 0.0116, 0.575], [0, 0, -t]); }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.add('bore', box(0.0014, 0.0135, 0.0085, { bevel: 0.0003 }), [s * 0.0166, BORE + 0.001, 0.742 + i * 0.0175]);
  k.add('trim', turned([[0.703, 0.0117], [0.703, 0.0125], [0.715, 0.0125], [0.715, 0.0117]], { bevel: 0.0003 }), [0, BORE, 0]);
  // Rail and rings
  k.add('metal', box(0.021, 0.008, 0.21), [0, 0.1105, 0.052]);
  for (let i = 0; i < 14; i++) k.add('metal', box(0.025, 0.006, 0.0085, { bevel: 0.001 }), [0, 0.1165, -0.047 + i * 0.0152]);
  for (const z of [-0.012, 0.118]) {
    k.add('metal', prism([[-0.0145, 0.1165], [0.0145, 0.1165], [0.0175, 0.128], [0.0195, SCOPE - 0.004], [0.0195, SCOPE + 0.006], [0.012, SCOPE + 0.0185], [-0.012, SCOPE + 0.0185], [-0.0195, SCOPE + 0.006], [-0.0195, SCOPE - 0.004], [-0.0175, 0.128]], 0.02, { axis: 'z', bevel: 0.0022 }), [0, 0, z]);
    for (const s of [-1, 1]) k.add('steel', rod(-0.002, 0.002, 0.0036, { bevel: 0.0008 }), [s * 0.0182, 0.13, z], [0, PI / 2, 0]);
  }
  // Scope: eyepiece, tube, three turrets and the bell at the front, with coated glass at both ends
  k.add('metal', turned([[-0.128, 0.0165], [-0.128, 0.0205], [-0.124, 0.0215], [-0.088, 0.0215], [-0.066, 0.0152], [0.17, 0.0152], [0.198, 0.0262], [0.262, 0.0272], [0.272, 0.0272], [0.272, 0.0238]], { seg: 36 }), [0, SCOPE, 0]);
  k.add('rubber', turned([[-0.112, 0.0214], [-0.112, 0.0232], [-0.094, 0.0232], [-0.094, 0.0214]], { seg: 36 }), [0, SCOPE, 0]);
  for (let i = 0; i < 18; i++) { const t = (i / 18) * PI * 2; k.add('rubber', box(0.0034, 0.0018, 0.015, { bevel: 0.0005 }), [Math.sin(t) * 0.0234, SCOPE + Math.cos(t) * 0.0234, -0.103], [0, 0, -t]); }
  k.add('bore', turned([[0.272, 0.0238], [0.246, 0.0232]], { seg: 36 }), [0, SCOPE, 0]); k.add('bore', turned([[-0.108, 0.0162], [-0.128, 0.0165]], { seg: 36 }), [0, SCOPE, 0]);
  k.add('lens', turned([[0.246, 0.0236], [0.249, 0.018], [0.2515, 0.009], [0.252, 0]], { seg: 36, bevel: 0.0001 }), [0, SCOPE, 0]);
  k.add('lens', turned([[-0.12, 0], [-0.1195, 0.008], [-0.117, 0.0164]], { seg: 36, bevel: 0.0001 }), [0, SCOPE, 0]);
  const turret = (r, h) => turned([[0, 0], [0, r * 0.82], [0.008, r * 0.82], [0.009, r], [h - 0.002, r], [h, r * 0.9], [h, 0]], { seg: 24, bevel: 0.001 });
  k.add('metal', box(0.03, 0.03, 0.032, { bevel: 0.004 }), [0, SCOPE, 0.056]);
  k.add('metal', turret(0.0118, 0.022), [0, SCOPE + 0.013, 0.056], [-PI / 2, 0, 0]); k.add('metal', turret(0.0112, 0.019), [-0.013, SCOPE, 0.056], [0, -PI / 2, 0]); k.add('metal', turret(0.0125, 0.014), [0.013, SCOPE, 0.056], [0, PI / 2, 0]);
  for (let i = 0; i < 12; i++) { const t = (i / 12) * PI * 2; k.add('metal', box(0.0022, 0.012, 0.0022, { bevel: 0.0004 }), [Math.sin(t) * 0.0118, SCOPE + 0.0275, 0.056 + Math.cos(t) * 0.0118], [0, t, 0]); }
  // Bolt: the body, its handle bent down to the right, and the cap behind
  a.add('steel', turned([[-0.108, 0], [-0.108, 0.0085], [-0.102, 0.0112], [0.108, 0.0112], [0.108, 0]]), [0, BORE, 0]);
  a.add('metal', turned([[-0.128, 0], [-0.128, 0.008], [-0.122, 0.0128], [-0.094, 0.0136], [-0.09, 0.0112]]), [0, BORE, 0]);
  const [kx, ky, kz] = KNOB, reach = Math.hypot(kx + 0.01, ky - BORE), tip = Math.atan2(ky - BORE, kx + 0.01);
  a.add('steel', turned([[0, 0], [0, 0.0066], [reach - 0.014, 0.0044], [reach - 0.011, 0.0072], [reach - 0.004, 0.0112], [reach + 0.005, 0.0112], [reach + 0.011, 0.0072], [reach + 0.0125, 0]], { seg: 20 }), [-0.01, BORE, kz], [0, PI / 2, tip, 'ZYX']);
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
export const WEAPONS = [
  weapon('handgun', 'Handgun', 'Slab-sided sidearm. Rides in the right thigh holster.', handgun, '#6f6a55', { support: { pos: V(0.012, -0.028, 0.012), bar: V(0, 1, 0.18), palm: V(-1, 0, -0.35) }, muzzle: V(0, 0.085, 0.19) }, 0.26),
  weapon('rifle', 'Assault rifle', 'Short automatic rifle that fires three at a time. Plain sights on a rail.', rifle, '#6a6652', { support: { pos: V(0, 0.034, 0.33), bar: V(0, 0, 1), palm: V(0.5, 0.86, 0) }, muzzle: V(0, BORE, 0.605), eye: SIGHTS }, 0.96, 0.46),
  weapon('sniper', 'Sniper rifle', 'High-powered bolt action with a scope. Slow to fire; one round is usually enough.', sniper, '#6a6650', { support: { pos: V(0, 0.034, 0.33), bar: V(0, 0, 1), palm: V(0.5, 0.86, 0) }, muzzle: V(0, BORE, 0.8), eye: SCOPE, bolt: { bar: V(0.84, -0.42, -0.1), palm: V(0.3, -0.12, 1) } }, 1.17),
  weapon('shotgun', 'Shotgun', 'Pump-action breacher with a shell saddle and vented shield.', shotgun, '#6e6a54', { support: { pos: V(0, 0.034, 0.33), bar: V(0, 0, 1), palm: V(0.5, 0.86, 0) }, muzzle: V(0, 0.0885, 0.69) }, 1.05),
  weapon('launcher', 'Grenade launcher', 'Six-shot revolver launcher with a vertical foregrip.', launcher, '#6e6a54', { support: upright([0, -0.008, 0.336]), muzzle: V(0, 0.1035, 0.49) }, 0.81),
  weapon('rocket', 'Rocket launcher', 'A tube with wood round it and a rocket in the end. One shot, then it has to be loaded again.', rocket, '#6a6652', { support: { pos: V(0, 0.034, 0.33), bar: V(0, 0, 1), palm: V(0.5, 0.86, 0) }, muzzle: V(0, TUBE, 0.474), back: 0.94 }, 1.27, 0.6),
];
