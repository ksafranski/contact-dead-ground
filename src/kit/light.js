// How daylight reaches things in the field, for every material at once: haze that thickens in the valleys and glows toward the sun, sharp
// shadows close by with a wide, still map of them beyond, and the shade of clouds drifting over. Import before anything is drawn.
import { Color, ShaderChunk, ShaderLib } from 'three';

/** Sun direction (3), glow round the sun (3), thickness per metre, how fast it thins with height, height it is measured from, most it hides, time, how much the clouds shade. */
export const HAZE = new Float32Array(12);
/** Sunlight and light from the sky, for things that light themselves, such as smoke. */
export const DAY = { sun: { value: new Color(1, 1, 1) }, sky: { value: new Color(0.4, 0.45, 0.5) } };
/** From a place in the wide shadow map to the same place in that of people farther off: scale (3), then shift (3). Both look the same way, so that is all there is between them. */
export const FOLK = new Float32Array(6);
/** The sharp map looks along the sun from `back` metres before the player to `past` metres beyond him. His own shadow is gone by `gone` metres past him, having begun to fade at `fades`: the sun is wide, and blurs away what falls from that far off. */
export const SHARP = { back: 150, past: 45, near: 1, fades: 13, gone: 25 };
const beyond = (m) => ((SHARP.back - SHARP.near + m) / (SHARP.back + SHARP.past - SHARP.near)).toFixed(5);
for (const k of ['standard', 'physical', 'basic', 'lambert', 'phong', 'points', 'dashed', 'sprite']) if (ShaderLib[k]) Object.assign(ShaderLib[k].uniforms, { uHaze: { value: HAZE }, uFolk: { value: FOLK } });

// What follows can only be put into three.js once. While somebody is working on the code, a file saved as the page loads can bring this one in a second time: start again, then
if (import.meta.hot && ShaderChunk.fog_vertex.includes('vHaze')) location.reload();
ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vHaze;\n#endif';
ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vHaze = transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif'; // from the eye to here, in the world
ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; uniform float fogDensity; uniform float uHaze[12]; varying vec3 vHaze;\n#endif';
ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  float hzD = length(vHaze), hzY = vHaze.y * uHaze[7], hzT = hzD * uHaze[6] * exp(-(cameraPosition.y - uHaze[8]) * uHaze[7]) * (abs(hzY) > 1e-3 ? (1. - exp(-hzY)) / hzY : 1.);
  float fogFactor = uHaze[9] * (1. - exp(-hzT - hzD * hzD * fogDensity * fogDensity)), hzS = max(dot(vHaze / hzD, vec3(uHaze[0], uHaze[1], uHaze[2])), 0.); hzS *= hzS;
  vec3 hzC = fogColor + vec3(uHaze[3], uHaze[4], uHaze[5]) * (hzS * hzS * hzS * .8 + hzS * .2);
  #ifdef HAZE_OVER
    hzC *= gl_FragColor.a;
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hzC, fogFactor);
#endif`;

// The usual soft shadow scatters a few samples, which shows as a grid of dots on his own arms and weapon. Right in front of the eye it is done smoothly
ShaderChunk.shadowmap_pars_fragment += /* glsl */ `
#if defined( USE_SHADOWMAP )
  #if defined( SHADOWMAP_TYPE_PCF )
    float closeShadow( sampler2DShadow map, vec2 size, float strength, float bias, float radius, vec4 at ) {
      at.xyz /= at.w; at.z += bias; if ( at.z > 1. ) return 1.; float lit = 0.;
      for ( int i = 0; i < 9; i ++ ) lit += texture( map, vec3( at.xy + vogelDiskSample( i, 9, 0. ) * radius / size, at.z ) );
      return mix( 1., lit / 9., strength );
    }
    // What the crowns of the trees let through: broad and soft, as the shade of leaves is, however near
    float canopy( sampler2DShadow map, float texel, float bias, vec3 at ) {
      at.z += bias; if ( at.z > 1. || any( lessThan( at.xy, vec2( 0. ) ) ) || any( greaterThan( at.xy, vec2( 1. ) ) ) ) return 1.; vec2 a = vec2( .9, .35 ) * texel, b = vec2( -.35, .9 ) * texel;
      return ( texture( map, vec3( at.xy + a, at.z ) ) + texture( map, vec3( at.xy - a, at.z ) ) + texture( map, vec3( at.xy + b, at.z ) ) + texture( map, vec3( at.xy - b, at.z ) ) ) * .25;
    }
  #else
    #define closeShadow getShadow
    #define canopy( map, texel, bias, at ) 1.
  #endif
#endif`;

// To keep a thing from shading itself, what it receives is looked up a little off its surface, toward the sun. That also parts a shadow from what casts it,
// by more than a pebble is wide. The land has no need of it nearby, where only the sides of things turned from the sun cast: SHADOW_OFF is how much of it is
// used close by, SHADOW_OFF_FAR in the wide map
ShaderChunk.shadowmap_pars_vertex += `
#ifndef SHADOW_OFF
  #define SHADOW_OFF 1.
  #define SHADOW_OFF_FAR 1.
#endif`;
ShaderChunk.shadowmap_pars_fragment += ShaderChunk.shadowmap_pars_vertex.slice(ShaderChunk.shadowmap_pars_vertex.lastIndexOf('\n#ifndef SHADOW_OFF'));
{ // Only the first two sets of coordinates are carried over; the other maps are looked up from the second
  const v = ShaderChunk.shadowmap_vertex, i = v.indexOf('#pragma unroll_loop_start', v.indexOf('NUM_DIR_LIGHT_SHADOWS > 0', v.indexOf('vSunShadowWorldNormal'))), j = v.indexOf('#pragma unroll_loop_end', i), one = (k, off) => `shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ ${k} ].shadowNormalBias * ${off}, 0 ); vDirectionalShadowCoord[ ${k} ] = directionalShadowMatrix[ ${k} ] * shadowWorldPosition;`;
  ShaderChunk.shadowmap_vertex = `${v.slice(0, i)}${one(0, 'SHADOW_OFF')}\n#if NUM_DIR_LIGHT_SHADOWS > 1\n${one(1, 'SHADOW_OFF_FAR')}\n#endif\n${v.slice(j + 23)}`;
  for (const k of ['shadowmap_pars_vertex', 'shadowmap_pars_fragment']) ShaderChunk[k] = ShaderChunk[k].replace('varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];', '#if NUM_DIR_LIGHT_SHADOWS > 1\n varying vec4 vDirectionalShadowCoord[ 2 ];\n#else\n varying vec4 vDirectionalShadowCoord[ 1 ];\n#endif');
}

// Carrying one more set of shadow coordinates over the whole scene costs several times what drawing and reading the third map does, so it is worked out from the second
ShaderChunk.shadowmap_pars_fragment += '\n#if defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 2 )\n uniform vec3 uFolk[ 2 ];\n#endif';

// One sun. The other directional lights, when there are any, only carry shadow maps: the second the wide one, of what stands still, the third that of people farther off, the fourth that of the crowns of standing trees, over the same ground as the second
const from = ShaderChunk.lights_fragment_begin, a = from.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), b = from.indexOf('#pragma unroll_loop_end', a), c = from.indexOf('#endif', b) + 6;
ShaderChunk.lights_fragment_begin = `${from.slice(0, a)}
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  { getDirectionalLightInfo( directionalLights[ 0 ], directLight );
    #if defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 )
    // What is turned from the sun is dark anyway, unless light comes through it (LIT_THROUGH)
    #ifdef LIT_THROUGH
    if ( receiveShadow ) {
    #else
    if ( receiveShadow && dot( geometryNormal, directLight.direction ) > 0. ) {
    #endif
      DirectionalLightShadow near = directionalLightShadows[ 0 ]; float lit = 1.;
      #if ( NUM_DIR_LIGHT_SHADOWS > 1 ) && defined( USE_FOG )
        vec2 rim = abs( vDirectionalShadowCoord[ 0 ].xy - .5 ) * 2.; float wide = max( smoothstep( .78, .96, max( rim.x, rim.y ) ), smoothstep( ${beyond(SHARP.fades)}, ${beyond(SHARP.gone)}, vDirectionalShadowCoord[ 0 ].z ) );
        if ( wide < 1. ) lit = vViewPosition.z < 1.4 ? closeShadow( directionalShadowMap[ 0 ], near.shadowMapSize, near.shadowIntensity, near.shadowBias * SHADOW_OFF, near.shadowRadius, vDirectionalShadowCoord[ 0 ] ) : getShadow( directionalShadowMap[ 0 ], near.shadowMapSize, near.shadowIntensity, near.shadowBias * SHADOW_OFF, near.shadowRadius, vDirectionalShadowCoord[ 0 ] );
        if ( wide > 0. ) { DirectionalLightShadow far = directionalLightShadows[ 1 ]; float off = getShadow( directionalShadowMap[ 1 ], far.shadowMapSize, far.shadowIntensity, far.shadowBias * SHADOW_OFF_FAR, far.shadowRadius, vDirectionalShadowCoord[ 1 ] );
          #if ( NUM_DIR_LIGHT_SHADOWS > 2 )
            if ( off > 0. ) { DirectionalLightShadow folk = directionalLightShadows[ 2 ]; off = min( off, getShadow( directionalShadowMap[ 2 ], folk.shadowMapSize, folk.shadowIntensity, folk.shadowBias * SHADOW_OFF_FAR, folk.shadowRadius, vec4( vDirectionalShadowCoord[ 1 ].xyz * uFolk[ 0 ] + uFolk[ 1 ], 1. ) ) ); }
          #endif
          lit = mix( lit, off, wide ); }
        #if ( NUM_DIR_LIGHT_SHADOWS > 3 )
          if ( lit > 0. ) lit = min( lit, canopy( directionalShadowMap[ 3 ], 1. / directionalLightShadows[ 3 ].shadowMapSize.x, directionalLightShadows[ 3 ].shadowBias * SHADOW_OFF_FAR, vDirectionalShadowCoord[ 1 ].xyz ) );
        #endif
        // Clouds passing over: broad and soft
        vec2 sk = ( cameraPosition.xz + vHaze.xz ) * .021 - vec2( .9, .5 ) * uHaze[ 10 ] * .045; float cl = sin( sk.x + sin( sk.y * 1.3 ) * 1.2 ) + sin( sk.y * 1.7 - sk.x * .6 + 2.1 ) * .8 + sin( sk.x * 2.9 + sk.y * 2.3 ) * .3;
        lit *= 1. - uHaze[ 11 ] * smoothstep( .35, 1.25, cl );
      #else
        lit = getShadow( directionalShadowMap[ 0 ], near.shadowMapSize, near.shadowIntensity, near.shadowBias * SHADOW_OFF, near.shadowRadius, vDirectionalShadowCoord[ 0 ] );
      #endif
      directLight.color *= lit;
    }
    #endif
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
#endif${from.slice(c)}`;
