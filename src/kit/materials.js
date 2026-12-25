// Weathered PBR materials. Wear is driven by the baked edge/occlusion data from the kits.
import * as THREE from 'three';
import { GLSL_NOISE } from './noise.js';

/** Patches a standard material: vary = varyings+assignments, surface = GLSL that sets base/rough/metal/height/ao. bent: it sets `bent`, a normal in the world, instead of `height`. */
export function patch(mat, { key, uniforms = {}, vertexPars = '', vertex = '', fragmentPars = '', surface, bent = false }) {
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${vertexPars}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertex}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL_NOISE}\n${fragmentPars}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 base = diffuseColor.rgb; float rough = roughness, metal = metalness, height = 0., cavity = 1.; vec3 bent = vec3(0., 1., 0.);
        { ${surface} }
        diffuseColor.rgb = base;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough, .04, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(metal, 0., 1.);')
      .replace('#include <normal_fragment_maps>', bent ? 'normal = normalize((viewMatrix * vec4(bent, 0.)).xyz);' : 'normal = bumpN(normal, -vViewPosition, height);')
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= cavity; reflectedLight.indirectSpecular *= cavity * cavity;
        reflectedLight.directDiffuse *= mix(.55, 1., cavity); reflectedLight.directSpecular *= cavity;`);
  };
  return mat;
}

/** Shared sliders for one asset: every material made with it responds to the same values. */
export const wearControls = (wear = 0.5, dirt = 0.5, mud = 0) => ({ uWear: { value: wear }, uDirt: { value: dirt }, uMud: { value: mud }, uChar: { value: 0 } }); // uChar: how burnt, 0 to 1

/**
 * chips: how readily the top coat flakes at edges. under/underMetal: what is beneath it.
 * fabric: 1 adds weave. scale: noise frequency (higher for small objects).
 * camo: strength of a blotch pattern in darker and lighter shades of `color`.
 */
export function weathered(controls, { color, roughness = 0.6, metalness = 0, under = 0x8d8a84, underMetal = 1, chips = 1, fabric = 0, scale = 1, grime = 1, camo = 0, ...rest }) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...rest });
  mat.userData.weather = { under: new THREE.Color(under), chips };
  return patch(mat, {
    key: 'weathered',
    uniforms: {
      ...controls, uUnder: { value: new THREE.Color(under) }, uUnderMetal: { value: underMetal }, uChips: { value: chips },
      uFabric: { value: fabric }, uScale: { value: scale }, uGrime: { value: grime }, uCamo: typeof camo === 'object' ? camo : { value: camo },
      uSoil: { value: new THREE.Color(0x4a3a28) }, uDust: { value: new THREE.Color(0x9a8566) },
    },
    vertexPars: 'attribute vec3 aRest; attribute vec2 aBake; varying vec3 vRest, vRestN; varying vec2 vBake;',
    vertex: 'vRest = aRest; vRestN = normal; vBake = aBake;',
    fragmentPars: `varying vec3 vRest, vRestN; varying vec2 vBake;
      uniform float uWear, uDirt, uMud, uChar, uUnderMetal, uChips, uFabric, uScale, uGrime, uCamo; uniform vec3 uUnder, uSoil, uDust;`,
    surface: /* glsl */ `
      vec3 p = vRest * uScale;
      float big = fb(p * 7.), mid = fb(p * 34. + 3.), fine = vn(p * 210.), streak = fb(p * vec3(46., 5., 46.));
      float edge = vBake.x, shade = 1. - vBake.y;
      if (uCamo > 0.) {
        // Blotches wider than tall, a dark set over a pale set, with slightly ragged edges
        vec3 c = vRest * vec3(8.5, 13., 8.5) + (mid - .5) * .5;
        float dk = smoothstep(.55, .575, fb(c + 40.)), lt = smoothstep(.57, .595, fb(c * 1.15 + 71.));
        base = mix(base, base * 1.75 + .012, lt * uCamo); base = mix(base, base * .3, dk * uCamo);
      }
      base *= mix(.8, 1.16, big) * mix(.93, 1.05, fine);
      rough += (big - .5) * .3 + (fine - .5) * .08;

      // Weave, faded out before it can alias
      float wv = p.y * 1500., wu = (p.x + p.z) * 1500.;
      float near = uFabric * (1. - smoothstep(.6, 1.6, fwidth(wv) + fwidth(wu)));
      float weave = sin(wv) * sin(wu);
      base *= 1. + near * weave * .16; height += near * weave * .00012;

      // Paint chips along edges, with a primer rim, plus fine scratches
      float e = edge * .5 + (mid - .5) * 1.5 + (big - .5) * .7 + (fine - .5) * .35;
      float limit = mix(1.05, .16, uWear);
      float chip = uChips * smoothstep(limit, limit + .035, e);
      float rim = uChips * smoothstep(limit - .11, limit - .02, e) * (1. - chip);
      vec3 q = vec3(p.x + p.y * .6, p.y - p.x * .5 + p.z * .3, p.z);
      float scr = 0., close = uChips * smoothstep(0., .6, uWear) * (1. - smoothstep(9., 13., length(vViewPosition)));
      if (close > 0.) {
        scr = smoothstep(.9, .96, vn(q * vec3(13., 420., 13.))) + smoothstep(.92, .97, vn(q.yxz * vec3(17., 380., 17.) + 9.));
        scr = clamp(scr, 0., 1.) * smoothstep(.42, .6, fb(p * 11. + 20.)) * close;
      }
      base = mix(base, base * .66 + .01, rim * .7);
      base = mix(base, uUnder * mix(.65, 1.1, fine), max(chip, scr * .7));
      metal = mix(metal, uUnderMetal * .55, chip);
      rough = mix(rough, mix(.85, .42, uUnderMetal), chip);
      height -= chip * .00035;

      // Grime: settles in recesses and runs down in streaks
      float g = shade * 1.7 + .12 + (big - .5) * 1.9 + (streak - .5) * 1.7 + (mid - .5) * .5;
      g = clamp(g * uDirt * uGrime * 1.35, 0., .88);
      base = mix(base, uSoil * mix(.35, .95, mid), g);
      // Dust: lies on upward faces
      float d = smoothstep(.25, .95, vRestN.y) * smoothstep(.3, .62, mid) * uDirt * .8 * uGrime;
      base = mix(base, uDust * mix(.7, 1.1, fine), d);
      // Mud: climbs from the ground and spatters above
      float line = vRest.y + (big - .5) * .55 + (mid - .5) * .35;
      float mud = smoothstep(.62, .12, line) * smoothstep(.36, .5, mid + .12 * (1. - vRest.y));
      float spat = smoothstep(.69, .73, vn(p * 62.) * .75 + fine * .25) * smoothstep(1.25, .3, vRest.y);
      mud = clamp(max(mud, spat), 0., 1.) * uMud;
      base = mix(base, uSoil * mix(.6, 1.35, fine * .5 + mid * .5), mud * .92);
      float cover = max(max(g * .9, d), mud);
      rough = mix(rough, .95, cover); metal *= 1. - cover;
      height += mud * (.0006 + mid * .0012);
      // Burnt: soot spreads from blotches until it is black all over, with a little ash on it
      if (uChar > 0.) {
        float s = big * .65 + mid * .45, burn = smoothstep(.8 - .66 * uChar, .94 - .66 * uChar, s) * .96;
        base = mix(base, vec3(.013, .0115, .0105) * mix(.6, 1.7, fine), burn); base = mix(base, vec3(.16, .152, .145), burn * smoothstep(.6, .74, mid) * .45); rough = mix(rough, .94, burn); metal *= 1. - burn;
      }
      cavity = mix(1., vBake.y, .85);`,
  });
}

export const visorMaterial = (color) => new THREE.MeshPhysicalMaterial({ color, metalness: 0.9, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1.5 });
export const glowMaterial = (color, i = 3) => new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: i, roughness: 0.4 });

/**
 * Lets go of the materials of things that have been taken down. The renderer holds on to those with shaders of their own until they are disposed of, and through them to the whole map they were made for.
 * Best done when what comes after has been drawn: shaders that both use are then kept. live: the scene, whose materials are left alone. Empties the list `gone`.
 */
export function letGo(gone, live) {
  const each = (root, f) => root.traverse((o) => { for (const m of [o.material, o.customDepthMaterial, o.customDistanceMaterial].flat()) if (m) f(m); }), used = new Set(), old = new Set(); if (!gone.length) return;
  each(live, (m) => used.add(m)); for (const o of gone.splice(0)) each(o, (m) => { if (!used.has(m)) old.add(m); }); for (const m of old) m.dispose();
}
