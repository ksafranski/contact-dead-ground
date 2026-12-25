// Surface textures, painted by the graphics card once at start-up: those the land and its woods are made of, then more kinds of ground and rock, then what people build with.
// To add one: a name in LAYER, a branch in PAINT, a row in RELIEF, and a line in SURFACES (assets/surfaces.js), which shows it in the workshop.
// They tile, and come as two stacks: color with height, and slope (normal) with roughness and hollows.
import * as THREE from 'three';

export const LAYER = { soil: 0, turf: 1, gravel: 2, rock: 3, stone: 4, bark: 5, litter: 6, noise: 7, ripple: 8, sand: 9, dirt: 10, mud: 11, slate: 12, sandstone: 13, moss: 14, brick: 15, concrete: 16, steel: 17, iron: 18, slates: 19, cobbles: 20 };
const COUNT = Object.keys(LAYER).length, SIZE = 1024;

const PAINT = /* glsl */ `
precision highp float; varying vec2 vUv; uniform int uLayer;
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); vec2 a = mod(i, per), b = mod(i + 1., per); return mix(mix(h21(a), h21(vec2(b.x, a.y)), f.x), mix(h21(vec2(a.x, b.y)), h21(b), f.x), f.y); }
float fb(vec2 p, float per, int n){ float s = 0., a = .5, t = 0.; for (int i = 0; i < 8; i++) { if (i >= n) break; s += a * vn(p + float(i) * 7.3 * 0., per); t += a; a *= .52; p *= 2.; per *= 2.; } return s / t; }
// Nearest and second nearest of scattered points, and which one: x, y distances, zw its cell
vec4 cells(vec2 p, float per, float jit){ vec2 i = floor(p), f = fract(p); vec4 r = vec4(9., 9., 0., 0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), c = mod(i + g, per), d = g + .5 + (h22(c) - .5) * jit - f; float l = length(d); if (l < r.x) { r.y = r.x; r.x = l; r.zw = c; } else r.y = min(r.y, l); } return r; }
// Blades, needles or stalks lying every which way: height, and which one
vec2 strands(vec2 p, float per, float wide, float seed){ vec2 i = floor(p), f = fract(p); vec2 best = vec2(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) for (int k = 0; k < 2; k++) { vec2 g = vec2(x, y), c = mod(i + g, per) + seed + float(k) * 31.; vec2 o = h22(c); float a = h21(c + 5.7) * 6.283, len = .45 + .5 * h21(c + 9.1); vec2 d = f - g - o, u = vec2(cos(a), sin(a)); d += u.yx * vec2(-1., 1.) * dot(d, u) * dot(d, u) * (h21(c + 2.2) - .5) * .8; float s = clamp(dot(d, u), -len, len), q = length(d - u * s) / (wide * (1. - .7 * abs(s) / len)), h = max(0., 1. - q * q) * (.35 + .65 * h21(c + 3.3)); if (h > best.x) best = vec2(h, h21(c + 1.1)); } return best; }
// The same noise with a period of its own each way, for what runs or lies in one direction
float vn(vec2 p, vec2 per){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); vec2 a = mod(i, per), b = mod(i + 1., per); return mix(mix(h21(a), h21(vec2(b.x, a.y)), f.x), mix(h21(vec2(a.x, b.y)), h21(b), f.x), f.y); }
float fb(vec2 p, vec2 per, int n){ float s = 0., a = .5, t = 0.; for (int i = 0; i < 8; i++) { if (i >= n) break; s += a * vn(p, per); t += a; a *= .52; p *= 2.; per *= 2.; } return s / t; }
// How far outside a box with rounded corners a point is
float box(vec2 p, vec2 half2, float r){ vec2 d = abs(p) - half2 + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
// A ripple the wind has pushed over: a long back, and a short front
float rip(float p){ float f = fract(p); return f < .68 ? smoothstep(0., .68, f) : 1. - smoothstep(.68, 1., f); }
void main(){
  vec2 u = vUv; vec3 c = vec3(.5); float h = .5;
  if (uLayer == 0) { // packed earth, crumbs and small stones trodden into it
    float big = fb(u * 5., 5., 5), crumb = fb(u * 46., 46., 4), fine = vn(u * 420., 420.); vec4 v = cells(u * 26. + (vec2(vn(u * 19., 19.), vn(u * 19. + 9., 19.)) - .5) * .7, 26., .9), w = cells(u * 78., 78., .95);
    float size = h21(v.zw + 3.), peb = step(.8, size) * smoothstep(.40, .12, v.x), grit = step(.72, h21(w.zw + 8.)) * smoothstep(.42, .1, w.x);
    float crack = smoothstep(.05, .0, v.y - v.x) * smoothstep(.5, .7, big) * .6;
    h = .42 + (big - .5) * .5 + (crumb - .5) * .34 + (fine - .5) * .06 + peb * .3 + grit * .13 - crack * .16;
    c = mix(vec3(.135, .092, .058), vec3(.29, .215, .145), clamp(big * .7 + crumb * .6 - .15, 0., 1.)) * (.82 + .3 * fine);
    c = mix(c, mix(vec3(.19, .17, .14), vec3(.32, .29, .25), h21(v.zw)) * (.85 + .3 * crumb), peb * .85); c = mix(c, mix(vec3(.17, .14, .11), vec3(.32, .28, .23), h21(w.zw)), grit * .7); c *= 1. - crack * .6;
  } else if (uLayer == 1) { // short turf: stems and thatch over earth
    vec2 q = u + (vec2(vn(u * 9., 9.), vn(u * 9. + 4., 9.)) - .5) * .012; vec2 a = strands(q * 34., 34., .075, 0.), b = strands(q * 52., 52., .07, 90.), d = strands(q * 78., 78., .08, 170.); float big = fb(u * 6., 6., 4), mid = fb(u * 40., 40., 3);
    h = max(max(a.x, b.x * .82), d.x * .6); float id = h == a.x ? a.y : h == b.x * .82 ? b.y : d.y; vec3 fresh = mix(vec3(.052, .075, .02), vec3(.15, .19, .055), id), dead = mix(vec3(.16, .125, .06), vec3(.36, .3, .16), id);
    c = mix(vec3(.05, .042, .024), mix(fresh, dead, smoothstep(.62, .78, id * .6 + mid * .5)), smoothstep(.02, .4, h)); c *= .75 + .5 * big; h = h * .8 + (big - .5) * .35 + .1;
  } else if (uLayer == 2) { // river gravel: rounded stones of several sizes
    vec4 a = cells(u * 11., 11., .85), b = cells(u * 23. + 3., 23., .9), d = cells(u * 58., 58., .95); float n = fb(u * 60., 60., 4), sa = .30 + .2 * h21(a.zw + 2.), ha = step(.42, h21(a.zw + 6.)) * sqrt(max(0., 1. - pow(a.x / sa, 2.))), hb = sqrt(max(0., 1. - pow(b.x / .5, 2.))) * .52, hd = sqrt(max(0., 1. - pow(d.x / .5, 2.))) * .22;
    h = max(max(ha * .95, hb), hd); vec2 id = h == ha * .95 ? a.zw : h == hb ? b.zw + 40. : d.zw + 90.; float k = h21(id + 1.), warm = h21(id + 4.);
    c = mix(vec3(.13, .125, .12), vec3(.42, .4, .37), k * k) * mix(vec3(1.), vec3(1.2, .95, .74), warm * warm) * (.8 + .4 * n) * smoothstep(-.05, .35, h); h = h * .9 + (n - .5) * .06;
  } else if (uLayer == 3) { // weathered rock: beds, breaks and pitting
    vec2 q = u + (vec2(fb(u * 4., 4., 4), fb(u * 4. + 2., 4., 4)) - .5) * .13; float big = fb(q * 4., 4., 6), bed = fb(vec2(q.x * 7., q.y * 14.), 7., 4), mid = fb(u * 24., 24., 5), fine = fb(u * 130., 130., 3); vec4 v = cells(q * 5., 5., 1.), w = cells(q * 13., 13., 1.);
    float crack = smoothstep(.03, 0., v.y - v.x + (mid - .5) * .05) * smoothstep(.5, .66, big) * .7 + .35 * smoothstep(.035, 0., w.y - w.x) * smoothstep(.56, .72, mid), facet = h21(v.zw) * .3 * smoothstep(0., .12, v.y - v.x) + h21(w.zw) * .13 * smoothstep(0., .1, w.y - w.x), pit = smoothstep(.7, .8, vn(u * 95., 95.)) * smoothstep(.45, .6, mid);
    h = .3 + (big - .5) * .7 + facet + (mid - .5) * .32 + (fine - .5) * .13 - crack * .34 - pit * .09 + (abs(bed - .5) - .1) * .3;
    c = mix(vec3(.2, .188, .172), vec3(.42, .4, .368), clamp(.5 + (big - .5) * 1.1 + (mid - .5) * .9, 0., 1.)) * (.82 + .36 * fine); c = mix(c, c * vec3(1.26, .98, .7), smoothstep(.52, .74, fb(u * 7. + 3., 7., 4))); c *= 1. - crack * .55 - pit * .3;
    float li = smoothstep(.6, .64, fb(u * 13. + 5., 13., 5)) * smoothstep(.42, .56, fine); c = mix(c, vec3(.47, .48, .39), li * .6); h += li * .03;
  } else if (uLayer == 4) { // dressed stone: tooled face, worn and pocked
    float big = fb(u * 5., 5., 5), mid = fb(u * 28., 28., 5), fine = fb(u * 170., 170., 3), tool = vn(vec2(u.x * 16., u.y * 144.) + (mid - .5) * 1.4, 16.); vec4 v = cells(u * 17., 17., 1.);
    float pr = .05 + .2 * h21(v.zw + 3.) * h21(v.zw + 8.), pit = smoothstep(pr, pr * .35, v.x + (mid - .5) * .16) * step(.6, h21(v.zw)) * (.4 + .6 * h21(v.zw + 5.)), chip = smoothstep(.62, .7, fb(u * 11., 11., 4)); tool = mix(tool, .5, smoothstep(.35, .6, mid));
    h = .5 + (big - .5) * .4 + (mid - .5) * .3 + (fine - .5) * .12 + (tool - .5) * .14 - pit * .3 - chip * .16; c = mix(vec3(.27, .245, .2), vec3(.5, .465, .39), clamp(.45 + (big - .5) * 1.3 + (mid - .5) * .8, 0., 1.)) * (.84 + .32 * fine); c = mix(c, c * vec3(1.2, .98, .72), smoothstep(.5, .72, fb(u * 6. + 1., 6., 4)));
    c *= 1. - pit * .38; float li = smoothstep(.61, .65, fb(u * 15. + 5., 15., 5)); c = mix(c, vec3(.5, .5, .41), li * .5); float dark = smoothstep(.58, .74, fb(u * vec2(20., 5.), 5., 4)); c *= 1. - dark * .28;
  } else if (uLayer == 5) { // bark: flaking plates, long ragged gaps of every width between them, and splits running down
    float mid = fb(u * vec2(48., 24.), 24., 5), fine = fb(u * 150., 150., 3), jag = fb(u * 44., 44., 4) - .5; vec2 warp = vec2(fb(u * 8., 8., 4), fb(u * 8. + 3., 8., 4)) - .5;
    vec2 q = vec2(u.x * 8., u.y * 4.) + warp * vec2(1.5, .9) + jag * vec2(.34, .2), i = floor(q), f = fract(q); vec4 r = vec4(9., 9., 0., 0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), cc = mod(i + g, vec2(8., 4.)), d = g + .5 + (h22(cc) - .5) * .95 - f; d.x *= 1.7; float l = length(d); if (l < r.x) { r.y = r.x; r.x = l; r.zw = cc; } else r.y = min(r.y, l); }
    float edge = r.y - r.x, wide = mix(.07, .42, smoothstep(.25, .8, fb(u * 9. + 2., 9., 3))), gap = smoothstep(wide, wide * .1, edge), dome = smoothstep(0., .75, edge);
    vec2 k = u * vec2(36., 9.) + warp * vec2(2.6, 1.) + jag * .8; float split = smoothstep(.8, .99, 1. - abs(2. * vn(k, 9.) - 1.)) * smoothstep(.4, .62, fb(u * 10. + 5., 10., 3)); vec4 v = cells(u * vec2(22., 11.) + warp * 1.6 + jag * .9, 11., 1.); float flake = h21(v.zw + r.zw * 3.), lip = smoothstep(.1, 0., v.y - v.x);
    h = .34 + dome * .3 + flake * .17 + (mid - .5) * .34 + (fine - .5) * .13 - gap * .24 - split * .16 - lip * .05;
    c = mix(vec3(.2, .165, .135), vec3(.4, .345, .29), clamp(mid * .75 + flake * .35 - .05, 0., 1.)); c = mix(c, vec3(.4, .255, .16), smoothstep(.6, .95, flake) * .55); c = mix(c, vec3(.15, .098, .068), gap * .8); c *= (1. - split * .4) * (1. - lip * .16) * (.76 + .48 * fine);
  } else if (uLayer == 6) { // needles, twigs and dead leaves
    vec2 a = strands(u * 40., 40., .035, 11.), b = strands(u * 64., 64., .04, 60.), d = strands(u * 15., 15., .045, 200.); float big = fb(u * 6., 6., 5), mid = fb(u * 50., 50., 3); h = max(max(a.x * .7, b.x * .55), d.x * step(.72, d.y)); float id = h == a.x * .7 ? a.y : b.y;
    c = mix(vec3(.07, .05, .032), mix(vec3(.16, .095, .05), vec3(.34, .22, .12), id), smoothstep(.02, .35, h)) * (.7 + .6 * big); c = mix(c, vec3(.06, .085, .025), smoothstep(.58, .75, big + (mid - .5) * .3) * .7); h = h * .7 + (big - .5) * .4 + .15;
  } else if (uLayer == 7) { // plain noise for variety: broad, middling, fine, scattered
    c = vec3(fb(u * 4., 4., 6), fb(u * 16., 16., 5), fb(u * 64., 64., 4)); h = cells(u * 12., 12., 1.).x;
  } else if (uLayer == 9) { // dry sand, blown into ripples that fork and die out
    float broad = fb(u * 3., 3., 4), mid = fb(u * 12., 12., 4), grain = vn(u * 470., 470.), warp = (fb(u * vec2(3., 4.), vec2(3., 4.), 2) - .5) * 4.2 + (mid - .5) * .55, warp2 = (fb(u * vec2(4., 3.) + 2., vec2(4., 3.), 2) - .5) * 3.6 + (mid - .5) * .5; float pick = smoothstep(.44, .56, fb(u * 5. + 7., 5., 3));
    float r = mix(rip(u.y * 19. + warp), rip(u.y * 23. + warp2), pick), amp = .25 + .75 * smoothstep(.36, .58, broad); vec4 v = cells(u * 27. + (mid - .5) * 1.2, 27., 1.); float size = .06 + .2 * pow(h21(v.zw + 8.), 3.), bit = step(.86, h21(v.zw + 2.)) * smoothstep(size, size * .6, v.x);
    h = .42 + amp * (r - .5) * .36 + (broad - .5) * .32 + (mid - .5) * .12 + (grain - .5) * .05 + bit * .16;
    c = mix(vec3(.29, .238, .172), vec3(.47, .4, .302), clamp(.3 + (r - .5) * .4 * amp + (broad - .5) * .9 + (mid - .5) * .9 + .2, 0., 1.)); c = mix(c, c * vec3(.62, .6, .6), (1. - r) * amp * smoothstep(.42, .62, mid) * .8); // dark grains gather in the hollows
    c *= .8 + .4 * grain; c = mix(c, vec3(.1, .085, .07), step(.88, vn(u * 390. + 5., 390.)) * .55); c = mix(c, mix(vec3(.16, .145, .125), vec3(.42, .37, .3), h21(v.zw + 6.)), bit * .9);
  } else if (uLayer == 10) { // loose dirt: clods of every size with fine crumbs between, roots and a few stones
    vec2 q = u + (vec2(fb(u * 29., 29., 4), fb(u * 29. + 5., 29., 4)) - .5) * .024; vec4 a = cells(q * 8., 8., 1.), b = cells(q * 19. + 2., 19., 1.), d = cells(q * 47., 47., 1.); float big = fb(u * 4., 4., 4), mid = fb(u * 60., 60., 4), fine = vn(u * 400., 400.);
    float ha = step(.62, h21(a.zw + 3.)) * pow(max(0., 1. - pow(a.x / (.2 + .24 * h21(a.zw)), 2.)), .42), hb = step(.4, h21(b.zw + 3.)) * pow(max(0., 1. - pow(b.x / (.26 + .2 * h21(b.zw + 6.)), 2.)), .42) * .56, hd = pow(max(0., 1. - pow(d.x / (.26 + .22 * h21(d.zw)), 2.)), .5) * .27, top = max(max(ha, hb), hd), stone = step(.955, h21(b.zw + 9.)) * step(hb, top) * step(top, hb) * step(.2, hb); vec2 rt = strands(u * 6., 6., .016, 40.); float root = rt.x * step(.84, rt.y);
    h = .16 + top * .56 + (big - .5) * .3 + (mid - .5) * .24 + (fine - .5) * .05; h = max(h, .16 + root * .5 + (big - .5) * .3);
    c = mix(vec3(.05, .034, .021), vec3(.21, .148, .094), clamp(top * .62 + (mid - .5) * 1.2 + (big - .5) * .6 + .16, 0., 1.)) * (.8 + .4 * fine); c = mix(c, c * vec3(1.22, 1.18, 1.12), smoothstep(.45, .9, top) * smoothstep(.4, .6, mid)); // dried pale on top
    c = mix(c, mix(vec3(.105, .098, .086), vec3(.23, .21, .185), h21(b.zw)) * (.7 + .6 * mid), stone); c = mix(c, vec3(.2, .13, .08), smoothstep(.1, .5, root) * .8);
  } else if (uLayer == 11) { // mud that has dried and cracked: plates, curled up at the rim, and smaller cracks across some of them
    vec2 q = u + (vec2(fb(u * 7., 7., 5), fb(u * 7. + 3., 7., 5)) - .5) * .11; vec4 v = cells(q * 6., 6., .9), w = cells(q * 15. + 1., 15., 1.); float big = fb(u * 4., 4., 4), mid = fb(u * 30., 30., 5), fine = fb(u * 210., 210., 2), e = v.y - v.x, e2 = w.y - w.x, some = step(.45, h21(v.zw + 5.));
    float wide = .05 + .07 * big, gap = smoothstep(wide, wide * .35, e), small = smoothstep(.055, .012, e2) * some * (1. - gap), rim = smoothstep(wide * .8, wide + .05, e) * smoothstep(wide + .3, wide + .05, e);
    h = .52 + rim * .16 + (h21(v.zw) - .5) * .12 + (mid - .5) * .16 + (fine - .5) * .05 - small * .2; h = mix(h, .08 + mid * .16, gap);
    c = mix(vec3(.215, .168, .122), vec3(.4, .335, .262), clamp(.42 + (mid - .5) * 1.1 + (big - .5) * .9 + rim * .28, 0., 1.)) * (.86 + .28 * h21(v.zw + 2.)) * (.86 + .28 * fine); c = mix(c, vec3(.052, .038, .026), max(gap * .94, small * .72));
  } else if (uLayer == 12) { // slate: split in thin beds, each broken off at a depth of its own
    vec2 q = u + vec2(fb(u * 13. + 3., 13., 4) - .5, (fb(u * vec2(2., 3.), vec2(2., 3.), 2) - .5) * .8 + (fb(u * vec2(19., 34.), vec2(19., 34.), 4) - .5) * .5) * vec2(.06, .06); float t = q.y * 22. + (vn(vec2(2., q.y * 11.), vec2(3., 11.)) - .5) * 4.4 + (vn(vec2(1., q.y * 5.), vec2(3., 5.)) - .5) * 5., row = mod(floor(t), 22.), fy = fract(t), span = 1. + floor(h21(vec2(row, 3.)) * 3.6), s = q.x * span + h21(vec2(row, 7.)) + (h21(vec2(row, 21.)) - .5) * fy * span * .16, id = mod(floor(s), span), fx = fract(s); float mid = fb(u * 26., 26., 5), fine = fb(u * 140., 140., 3), leaf = fb(vec2(q.x * 6., q.y * 132.), vec2(6., 132.), 4), big = fb(u * 4. + 1., 4., 4);
    float k = h21(vec2(row, id + 11.)), jag = (mid - .5) * .5, deep = h21(vec2(row, 17.)), split = smoothstep(.1, .02, fy + jag * .3) * (.12 + .88 * deep * deep), snap = smoothstep(.016, .004, min(fx, 1. - fx) / span + jag * .03) * step(.3, h21(vec2(row, id + 31.)));
    h = .28 + k * .4 + (leaf - .5) * .34 + (1. - fy) * .06 + (mid - .5) * .16 + (big - .5) * .3 + (fine - .5) * .06 - split * .3 - snap * .2;
    c = mix(vec3(.098, .1, .104), vec3(.228, .229, .23), clamp(.45 + (k - .5) * .45 + (leaf - .5) * .9 + (mid - .5) * .5, 0., 1.)) * (.86 + .28 * fine); c *= mix(vec3(1.), vec3(.97, 1.03, .98), step(.7, h21(vec2(row, id + 5.)))) * mix(vec3(1.), vec3(1.07, .99, 1.01), step(.75, h21(vec2(row, id + 8.))));
    c = mix(c, vec3(.2, .118, .062), smoothstep(.55, .72, fb(u * vec2(9., 6.) + 4., vec2(9., 6.), 5)) * (.3 + .6 * split)); c *= 1. - max(split, snap) * .62; float li = smoothstep(.655, .68, fb(u * 23. + 5., 23., 5)) * smoothstep(.4, .55, fine); c = mix(c, vec3(.31, .315, .265), li * .5); h += li * .02;
  } else if (uLayer == 13) { // sandstone: broad beds, fine slanting grain within them, soft ones worn back and pitted
    vec2 q = u + vec2(0., (fb(u * 3., 3., 4) - .5) * .09); float bed = fb(vec2(1. + u.x, q.y * 9.), vec2(1., 9.), 2), thin = fb(vec2(4. + u.x * 2., q.y * 34.), vec2(2., 34.), 2), lean = vn(vec2(u.x * 2., q.y * 104. + sin(u.x * 6.2832 + floor(bed * 5.) * 2.1) * 5.), vec2(2., 104.)), big = fb(u * 4., 4., 5), mid = fb(u * 24., 24., 5), fine = fb(u * 190., 190., 2); vec4 v = cells(vec2(u.x * 18., q.y * 18.) + (mid - .5) * .7, 18., .9);
    float soft = smoothstep(.52, .3, bed + (big - .5) * .5), pit = soft * smoothstep(.4, .16, v.x) * step(.35, h21(v.zw)), joint = smoothstep(.035, 0., abs(vn(vec2(2., q.y * 23.), vec2(5., 23.)) - .5) + (mid - .5) * .02) * .6, crack = smoothstep(.012, .002, abs(fb(u * vec2(5., 2.) + 6., vec2(5., 2.), 5) - .5)) * smoothstep(.57, .66, big);
    h = .56 - soft * .2 + (big - .5) * .36 + (thin - .5) * .1 + (lean - .5) * .09 + (mid - .5) * .16 + (fine - .5) * .07 - pit * .28 - joint * .14 - crack * .3;
    c = mix(vec3(.39, .275, .165), vec3(.31, .178, .107), smoothstep(.35, .7, thin * .6 + bed * .4)); c = mix(c, vec3(.46, .36, .24), smoothstep(.55, .85, bed + (lean - .5) * .3)); c *= (.8 + .4 * lean) * (.82 + .36 * mid) * (.84 + .32 * fine); c *= 1. - pit * .42 - joint * .2 - crack * .5; c = mix(c, vec3(.15, .125, .1), smoothstep(.6, .78, fb(u * vec2(15., 3.) + 2., vec2(15., 3.), 5)) * .38);
  } else if (uLayer == 14) { // moss: cushions of fine stems, brighter at the tips
    vec2 q = u + (vec2(fb(u * 13., 13., 4), fb(u * 13. + 3., 13., 4)) - .5) * .07; vec4 v = cells(q * 7., 7., .95), w = cells(q * 19., 19., .95), z = cells(u * 150. + (vec2(vn(u * 60., 60.), vn(u * 60. + 7., 60.)) - .5) * 2.4, 150., 1.); float dome = sqrt(max(0., 1. - pow(v.x / .72, 2.))) * .6 + sqrt(max(0., 1. - pow(w.x / .62, 2.))) * .4, tuft = smoothstep(.7, .1, z.x) * (.35 + .65 * h21(z.zw)), big = fb(u * 4., 4., 4), mid = fb(u * 40., 40., 4); vec2 st = strands(u * 30., 30., .025, 70.), pile = strands(u * 64., 64., .1, 30.); tuft = max(tuft * .8, pile.x); float stalk = st.x * step(.9, st.y);
    h = .06 + dome * .6 + tuft * .14 + (mid - .5) * .26 + stalk * .1; c = mix(vec3(.022, .03, .009), mix(vec3(.082, .108, .024), vec3(.168, .182, .042), h21(v.zw + 1.) * .6 + big * .4), clamp(dome * .62 + tuft * .42 + (mid - .5) * .9 - .06, 0., 1.)); c = mix(c, vec3(.17, .115, .05), smoothstep(.62, .76, big + (mid - .5) * .5) * .7); c = mix(c, vec3(.26, .15, .07), stalk * .7);
  } else if (uLayer == 15) { // brick: 24 courses to the tile, 8 to a row, every fourth row laid end on; the mortar weathered back
    const vec2 T = vec2(2.04); float row = floor(u.y * 24.), four = mod(row, 4.), n = four > 2.5 ? 16. : 8., x = u.x * n + (four > 2.5 ? .5 : mod(row, 2.) * .5), id = mod(floor(x), n); vec2 cell = vec2(T.x / n, T.y / 24.), p = (vec2(fract(x), fract(u.y * 24.)) - .5) * cell, key2 = vec2(id, row);
    float big = fb(u * 4., 4., 4), mid = fb(u * 40., 40., 5), fine = fb(u * 230., 230., 2), k = h21(key2 + 3.), k2 = h21(key2 + 21.), sd = box(p - (h22(key2 + 5.) - .5) * .003, cell * .5 - .0062 - .002 * k2, .007) + (mid - .5) * .009 + max(0., fb(u * 26. + 4., 26., 4) - .62) * .09, in1 = smoothstep(.0022, -.0022, sd), edge = smoothstep(0., -.009, sd), spall = step(.93, k2) * smoothstep(-.006, -.016, sd + (mid - .5) * .02), pk = 0.; vec4 pv = cells(u * 96., 96., 1.); pk = step(.72, h21(pv.zw)) * smoothstep(.3, .12, pv.x + (fine - .5) * .3); float pock = pk * smoothstep(.42, .58, mid);
    h = mix(.3 + (mid - .5) * .24 + (fine - .5) * .1 - smoothstep(.56, .7, big) * .12, .58 + edge * .06 + (k - .5) * .1 + (mid - .5) * .09 + (fine - .5) * .05 - pock * .07 - spall * .16, in1);
    vec3 b = mix(vec3(.205, .08, .05), vec3(.31, .134, .08), k); b = mix(b, vec3(.35, .19, .105), step(.86, h21(key2 + 9.)) * .75); b = mix(b, vec3(.105, .055, .05), step(.88, h21(key2 + 13.)) * .85); b *= (.74 + .52 * mid) * (.82 + .36 * fine); b = mix(b, vec3(.4, .205, .13) * (.7 + .6 * mid), spall * .8); b *= 1. - pock * .35;
    c = mix(mix(vec3(.225, .195, .155), vec3(.41, .37, .305), clamp(mid * 1.2 - .1, 0., 1.)) * (.84 + .32 * fine), b, in1); c = mix(c, vec3(.43, .4, .355), smoothstep(.56, .78, fb(u * vec2(12., 6.) + 8., vec2(12., 6.), 5)) * .3); c *= 1. - smoothstep(.52, .74, fb(u * vec2(14., 3.) + 3., vec2(14., 3.), 5)) * .3; // lime that has washed out of it, and dirt washed down
  } else if (uLayer == 16) { // concrete, cast against boards: their grain and joints still in it, air holes, cracks, and patches where the stones show
    float row = floor(u.y * 9.), fy = fract(u.y * 9.), end = fract(u.x + h21(vec2(row, 2.))), big = fb(u * 4., 4., 5), mid = fb(u * 26., 26., 5), fine = fb(u * 240., 240., 2), grain = vn(vec2(u.x * 7., u.y * 306. + (fb(u * vec2(5., 9.), vec2(5., 9.), 3) - .5) * 2.2 + row * 9.), vec2(7., 306.)), k = h21(vec2(row, 1.)); vec4 v = cells(u * 26., 26., 1.), w = cells(u * 74., 74., 1.), g = cells(u * 44. + (mid - .5) * .9, 44., 1.);
    float r1 = .04 + .17 * pow(h21(v.zw + 4.), 3.), hole = max(smoothstep(r1, r1 * .6, v.x) * step(.55, h21(v.zw + 1.)), smoothstep(.2, .1, w.x) * step(.86, h21(w.zw + 1.))) * smoothstep(.36, .56, fb(u * 7. + 3., 7., 3)), seam = smoothstep(.035, .008, min(fy, 1. - fy) + (mid - .5) * .03) * (.3 + .7 * h21(vec2(row, 8.))) + smoothstep(.006, .001, abs(end - .5)) * .8, crack = smoothstep(.0075, .0015, abs(fb(u * 3. + 5., 3., 6) - .5)) * smoothstep(.47, .56, fb(u * 5. + 1., 5., 3)), spall = smoothstep(.665, .69, fb(u * 5. + 2., 5., 5) + (mid - .5) * .14); float gs = .2 + .28 * h21(g.zw + 4.), peb = step(.3, h21(g.zw + 7.)) * pow(max(0., 1. - pow(g.x / gs, 2.)), .6);
    h = .58 + (k - .5) * .13 + (grain - .5) * .024 * (1. - spall) + (big - .5) * .2 + (mid - .5) * .08 + (fine - .5) * .05 + seam * .15 - hole * .24 - crack * .26; h = mix(h, .36 + peb * .13 + (mid - .5) * .24 + (fine - .5) * .08, spall);
    c = mix(vec3(.245, .234, .212), vec3(.375, .36, .328), clamp(.46 + (big - .5) * 1.1 + (mid - .5) * .8 + (k - .5) * .55 + (grain - .5) * .09, 0., 1.)) * (.88 + .24 * fine); c = mix(c, mix(vec3(.27, .245, .205), mix(vec3(.17, .16, .145), vec3(.36, .33, .285), h21(g.zw)), smoothstep(.05, .4, peb)) * (.7 + .6 * mid), spall * .9); c *= 1. - hole * .55 - crack * .6 - seam * .2;
    c *= 1. - smoothstep(.5, .74, fb(u * vec2(23., 3.), vec2(23., 3.), 5)) * .46; c = mix(c, vec3(.27, .15, .075), smoothstep(.68, .82, fb(u * vec2(17., 3.) + 4., vec2(17., 3.), 5)) * .5);
  } else if (uLayer == 17) { // painted steel gone to rust: paint standing where it holds, blistered round the edges, scaled and pitted where it has gone
    float big = fb(u * 4., 4., 5), mid = fb(u * 22., 22., 5), fine = fb(u * 170., 170., 3), run = fb(u * vec2(29., 4.), vec2(29., 4.), 4), gone = big * .72 + mid * .34 + (run - .5) * .16, bare = smoothstep(.505, .525, gone + (fine - .5) * .05), near = smoothstep(.43, .51, gone); vec4 v = cells(u * 48. + (mid - .5) * .8, 48., 1.), w = cells(u * 13. + (mid - .5) * 1.4, 13., 1.);
    float scale = h21(w.zw) * smoothstep(0., .1, w.y - w.x), pit = smoothstep(.34, .1, v.x) * step(.5, h21(v.zw)), blister = smoothstep(.42, .1, v.x) * near * (1. - bare) * step(.45, h21(v.zw + 2.)); vec2 sc = strands(u * 7., 7., .007, 90.); float scratch = smoothstep(.2, .6, sc.x) * step(.84, sc.y);
    h = mix(.66 + (fine - .5) * .03 + blister * .1 + (mid - .5) * .05, .4 + scale * .1 + (mid - .5) * .2 + (fine - .5) * .14 - pit * .1, bare) - scratch * .05;
    vec3 paint = mix(vec3(.118, .13, .118), vec3(.182, .195, .178), clamp(mid + (big - .5), 0., 1.)) * (.92 + .16 * fine); paint *= 1. - smoothstep(.45, .7, fb(u * vec2(17., 3.) + 6., vec2(17., 3.), 5)) * .4; paint = mix(paint, vec3(.2, .095, .045), max(near * .5, smoothstep(.52, .75, run) * smoothstep(.36, .5, big) * .62)); vec3 rust = mix(vec3(.045, .024, .016), vec3(.2, .094, .044), clamp(mid * .8 + (fine - .5) * .9 + scale * .3 - .1, 0., 1.)); rust = mix(rust, vec3(.25, .132, .066), smoothstep(.6, .78, fb(u * 11. + 2., 11., 4)) * .6);
    c = mix(paint, rust * (1. - pit * .4), bare); c = mix(c, vec3(.3, .29, .275), scratch * .55);
  } else if (uLayer == 18) { // corrugated iron: 24 waves to the tile, galvanized once, rusting from the nails and the laps
    float x = u.x * 24., wave = .5 + .5 * cos(x * 6.2832), big = fb(u * 5., 5., 5), mid = fb(u * 48., 48., 5), fine = fb(u * 300., 300., 2), run = fb(vec2(u.x * 52., u.y * 4.), vec2(52., 4.), 5); vec4 sp = cells(u * 120., 120., 1.); float lap = smoothstep(.007, 0., abs(u.y - .5 + (mid - .5) * .003)), under = smoothstep(.06, 0., .5 - u.y) * step(u.y, .5);
    vec2 nail = vec2(fract(x * .5 + .5) - .5, 0.) * 2. / 24.; float ny = min(abs(u.y - .52), abs(u.y - .03)), below = u.y < .03 ? .03 - u.y : u.y < .52 ? .52 - u.y : 1.03 - u.y, d = length(vec2(nail.x, ny)), head = smoothstep(.0046, .0034, d), weep = smoothstep(.011 + .007 * mid, .0, abs(nail.x)) * exp(-below * 15.) * step(.35, h21(vec2(floor(mod(x * .5 + .5, 12.)), below + u.y > .9 ? 1. : 2.)));
    float rust = clamp(smoothstep(.57, .68, big * .7 + run * .32 + (mid - .5) * .4 - (wave - .5) * .05) + smoothstep(.35, .7, weep + (mid - .5) * .3) + smoothstep(.4, .7, under * .8 + (run - .5) + lap * .4), 0., 1.);
    h = .5 + (wave - .5) * .8 + head * .06 - lap * .05 + (fine - .5) * .012 + rust * (mid - .5) * .03; h = h * .8 + .1;
    c = mix(vec3(.175, .182, .185), vec3(.285, .293, .293), clamp(.5 + (h21(sp.zw) - .5) * .5 + (big - .5) * .9 + (mid - .5) * .3, 0., 1.)) * (.93 + .14 * fine); c = mix(c, c * vec3(.62, .58, .52), smoothstep(.52, .74, run) * .6); c = mix(c, mix(vec3(.09, .04, .022), vec3(.225, .108, .052), clamp(mid * .9 + (fine - .5) * .8, 0., 1.)), rust * .94); c *= mix(.72, 1.06, wave) * (1. - lap * .5); c = mix(c, vec3(.2, .115, .07), head * .7);
  } else if (uLayer == 19) { // roofing slates, lapped: the foot of each stands out over the next one down
    float row = floor(u.y * 14.), fy = fract(u.y * 14.), x = u.x * 8. + mod(row, 2.) * .5 + (h21(vec2(row, 4.)) - .5) * .12, mid = fb(u * 24., 24., 5), fine = fb(u * 170., 170., 3), big = fb(u * 4., 4., 4); float id = mod(floor(x), 8.), fx = fract(x); vec2 k = vec2(id, row);
    float chip = max(0., fb(u * 30. + 6., 30., 4) - .5) * .5 + step(.8, h21(k + 8.)) * smoothstep(.2, 0., min(fx, 1. - fx)) * .22, foot = fy - chip * .55, gap = smoothstep(.022, .008, min(fx, 1. - fx) + (mid - .5) * .012), leaf = fb(u * vec2(12., 9.) + floor(h21(k) * 9.), vec2(12., 9.), 5);
    float on = smoothstep(.0, .035, foot); h = .34 + .3 * (1. - fy) + (h21(k + 2.) - .5) * .13 + (leaf - .5) * .13 + (mid - .5) * .06 - gap * .3; h = mix(.2 + (mid - .5) * .1, h, on);
    c = mix(vec3(.098, .105, .118), vec3(.215, .22, .23), clamp(.42 + (h21(k + 1.) - .5) * .8 + (leaf - .5) * .7 + (mid - .5) * .3, 0., 1.)) * (.86 + .28 * fine); c *= mix(vec3(1.), vec3(1.09, .99, 1.02), step(.76, h21(k + 12.))) * mix(vec3(1.), vec3(.97, 1.04, .98), step(.8, h21(k + 14.))); c *= (1. - gap * .7) * mix(.4, 1., on) * (1. - .25 * smoothstep(.75, 1., fy)); float li = smoothstep(.64, .67, fb(u * 25. + 5., 25., 5)) * smoothstep(.36, .52, fine) * smoothstep(.35, .6, big); c = mix(c, vec3(.3, .31, .235), li * .55); c = mix(c, vec3(.06, .075, .025), smoothstep(.56, .7, big + (mid - .5) * .5) * smoothstep(.3, .02, fy) * .8);
  } else if (uLayer == 20) { // cobbles: squared stones in rows, worn round, with earth and moss trodden between them
    vec2 w0 = (vec2(fb(u * 6., 6., 3), fb(u * 6. + 2., 6., 3)) - .5) * .03; float y = (u.y + w0.y) * 14., row = mod(floor(y), 14.), x = (u.x + w0.x) * 10. + h21(vec2(row, 3.)), id = mod(floor(x), 10.); vec2 k = vec2(id, row), cell = vec2(.2, .143), p = (vec2(fract(x), fract(y)) - .5) * cell; float mid = fb(u * 26., 26., 5), fine = fb(u * 220., 220., 2), big = fb(u * 4., 4., 4);
    float sd = box(p - (h22(k) - .5) * .008, cell * .5 - .006 - .005 * h22(k + 7.), .026) + (mid - .5) * .016, on = smoothstep(.003, -.003, sd), dome = 1.; vec2 e4 = abs(p) / (cell * .5 - .012); dome = pow(clamp(1. - e4.x * e4.x * e4.x, 0., 1.) * clamp(1. - e4.y * e4.y * e4.y, 0., 1.), .5);
    h = mix(.2 + (mid - .5) * .24, .36 + dome * .34 + (h21(k + 2.) - .5) * .16 + (mid - .5) * .1 + (fine - .5) * .04, on); c = mix(vec3(.145, .14, .132), vec3(.285, .276, .26), h21(k + 1.)) * mix(vec3(1.), vec3(1.12, .98, .86), step(.68, h21(k + 5.))) * (.72 + .56 * mid) * (.76 + .48 * fine);
    c = mix(mix(vec3(.1, .074, .048), vec3(.06, .075, .024), smoothstep(.44, .6, big + (mid - .5) * .5)) * (.7 + .6 * mid), c, on); c *= mix(.72, 1., dome);
  } else { // ripples
    vec2 q = u + (vec2(fb(u * 5., 5., 3), fb(u * 5. + 2., 5., 3)) - .5) * .12; float a = 1. - abs(2. * vn(q * 8., 8.) - 1.), b = 1. - abs(2. * vn(q * 17. + 3., 17.) - 1.); h = a * .5 + b * .28 + fb(q * 30., 30., 3) * .22; c = vec3(h);
  }
  gl_FragColor = vec4(c, h); gl_FragColor.a = clamp(h, 0., 1.);
}`;
// How deep each one's relief is, how rough it is, and how much its hollows darken; then, for some, how rough the lowest parts are, where that is something else
const RELIEF = [[2.6, 0.95, 0.9], [2.4, 0.93, 1], [5.5, 0.6, 1.1], [5, 0.86, 1], [3.2, 0.88, 0.8], [5.2, 0.95, 0.75], [2.6, 0.95, 1.1], [0, 0.5, 0], [3.2, 0.1, 0],
  [2.8, 0.92, 0.7], [3.6, 0.95, 1.1], [3.4, 0.88, 1.1], [4.6, 0.7, 1], [3.6, 0.93, 0.9], [3.4, 0.95, 1.2], [3.6, 0.86, 0.9, 0.95], [2.8, 0.84, 0.8, 0.95], [3.4, 0.5, 0.8, 0.93], [1.6, 0.5, 0.35], [4.4, 0.62, 1], [4.4, 0.6, 1, 0.95]];

let made = null;
/** The two stacks: { color (rgb, height in alpha), slope (xy, roughness, hollows) } as texture uniforms' values. */
export function surfaces(renderer) {
  if (made) return made;
  const stack = () => { const t = new THREE.WebGLArrayRenderTarget(SIZE, SIZE, COUNT, { depthBuffer: false, generateMipmaps: false }); Object.assign(t.texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) }); return t; };
  const color = stack(), slope = stack(); color.texture.anisotropy = Math.min(6, color.texture.anisotropy); slope.texture.anisotropy = Math.min(3, slope.texture.anisotropy); // the bumps get by with less at a slant
  const draft = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter });
  const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', cam = new THREE.Camera(), page = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), scene = new THREE.Scene().add(page); page.frustumCulled = false;
  const paint = new THREE.ShaderMaterial({ vertexShader, fragmentShader: PAINT, uniforms: { uLayer: { value: 0 } }, depthTest: false, depthWrite: false });
  const copy = new THREE.ShaderMaterial({ vertexShader, uniforms: { uFrom: { value: draft.texture } }, fragmentShader: 'varying vec2 vUv; uniform sampler2D uFrom; void main(){ gl_FragColor = texture2D(uFrom, vUv); }', depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const carve = new THREE.ShaderMaterial({
    vertexShader, uniforms: { uFrom: { value: draft.texture }, uDeep: { value: 1 }, uRough: { value: 0.9 }, uHollow: { value: 1 }, uLow: { value: 0.9 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    fragmentShader: `varying vec2 vUv; uniform sampler2D uFrom; uniform float uDeep, uRough, uHollow, uLow; const float E = 1. / ${SIZE}.; float H(vec2 o){ return texture2D(uFrom, vUv + o * E).a; }
      void main(){ float dx = (H(vec2(-1., 0.)) - H(vec2(1., 0.))) * 2. + H(vec2(-1., -1.)) - H(vec2(1., -1.)) + H(vec2(-1., 1.)) - H(vec2(1., 1.)), dy = (H(vec2(0., -1.)) - H(vec2(0., 1.))) * 2. + H(vec2(-1., -1.)) - H(vec2(-1., 1.)) + H(vec2(1., -1.)) - H(vec2(1., 1.));
        vec3 n = normalize(vec3(vec2(dx, dy) * uDeep, 1.)); float h = H(vec2(0.)), wide = 0.; for (int i = 0; i < 12; i++) { float a = float(i) * .5236; wide += H(vec2(cos(a), sin(a)) * (i % 2 == 0 ? 5. : 12.)); }
        gl_FragColor = vec4(n.xy * .5 + .5, mix(uLow, uRough, smoothstep(.38, .56, h)), clamp(1. - max(0., wide / 12. - h) * 3.2 * uHollow, 0., 1.)); }`,
  });
  paint.blending = THREE.NoBlending;
  const was = renderer.getRenderTarget(), tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  const pass = (mat, target, layer = 0) => { page.material = mat; renderer.setRenderTarget(target, layer); renderer.render(scene, cam); };
  for (let i = 0; i < COUNT; i++) {
    paint.uniforms.uLayer.value = i; pass(paint, draft);
    if (i === COUNT - 1) color.texture.generateMipmaps = slope.texture.generateMipmaps = true; // once, after the last
    pass(copy, color, i); const [deep, rough, hollow, low = rough] = RELIEF[i]; Object.assign(carve.uniforms.uDeep, { value: deep }); carve.uniforms.uRough.value = rough; carve.uniforms.uHollow.value = hollow; carve.uniforms.uLow.value = low; pass(carve, slope, i);
  }
  renderer.setRenderTarget(was); renderer.toneMapping = tone; draft.dispose(); for (const m of [paint, copy, carve]) m.dispose(); page.geometry.dispose();
  return (made = { color: color.texture, slope: slope.texture });
}

/** Shared by every material that uses the stacks. Filled in by useSurfaces(). */
export const SURF = { uColor: { value: null }, uSlope: { value: null } };
export function useSurfaces(renderer) { const s = surfaces(renderer); SURF.uColor.value = s.color; SURF.uSlope.value = s.slope; }

/** For fragment shaders: reads one layer flat on the ground, or wrapped round something from three sides. */
export const GLSL_SURF = /* glsl */ `
precision highp sampler2DArray; uniform sampler2DArray uColor, uSlope;
struct Surf { vec3 c; float h; vec2 n; float r, o; };
Surf flat1(vec2 uv, float l, vec2 dx, vec2 dy){ vec4 a = textureGrad(uColor, vec3(uv, l), dx, dy), b = textureGrad(uSlope, vec3(uv, l), dx, dy); return Surf(a.rgb, a.a, b.xy * 2. - 1., b.z, b.w); }
// Three-sided: w.xyz are the weights of the sides. Bends the normal N (same space as p). r: how rough it is there
void wrapped(vec3 p, vec3 N, float l, out vec3 c, out float h, out vec3 n, out float o, out float r){
  vec3 w = pow(abs(N), vec3(5.)); w /= w.x + w.y + w.z; vec3 dx = dFdx(p), dy = dFdy(p); c = vec3(0.); h = 0.; o = 0.; r = 0.; n = N;
  if (w.x > .02) { Surf a = flat1(p.zy, l, dx.zy, dy.zy); c += a.c * w.x; h += a.h * w.x; o += a.o * w.x; r += a.r * w.x; n += vec3(0., a.n.y, a.n.x) * w.x; }
  if (w.y > .02) { Surf a = flat1(p.xz, l, dx.xz, dy.xz); c += a.c * w.y; h += a.h * w.y; o += a.o * w.y; r += a.r * w.y; n += vec3(a.n.x, 0., a.n.y) * w.y; }
  if (w.z > .02) { Surf a = flat1(p.xy, l, dx.xy, dy.xy); c += a.c * w.z; h += a.h * w.z; o += a.o * w.z; r += a.r * w.z; n += vec3(a.n.x, a.n.y, 0.) * w.z; }
  n = normalize(n);
}
void wrapped(vec3 p, vec3 N, float l, out vec3 c, out float h, out vec3 n, out float o){ float r; wrapped(p, N, l, c, h, n, o, r); }
vec4 noiseAt(vec2 uv){ return texture(uColor, vec3(uv, 7.)); }`;
