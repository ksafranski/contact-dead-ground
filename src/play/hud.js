// What the helmet shows, in one green lettering (scripts/font.mjs) and with nothing behind it but a little shade: shield and health, compass, enemy map, the guns he carries with what is left in them, grenades, what there is to do and the way to it, and where a hit came from.
import * as THREE from 'three';
import { clamp, lerp } from '../kit/noise.js';
import { GUNS } from '../assets/combat.js';
import { createHelmet } from './helmet.js';

const TAU = Math.PI * 2, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const INK = '141,255,176', DARK = '#05130b', FOE = '#ff7a4d', AMBER = '#ffc46b'; // the same colors as in style.css
export const NAMES = { handgun: 'G17 pistol', rifle: 'M16 rifle', shotgun: 'Shotgun', sniper: 'M2010 sniper rifle', mk14: 'Mk 14 rifle', m249: 'M249 machine gun', makarov: 'Makarov pistol', ak: 'AK-74 rifle', svd: 'SVD sniper rifle', rpk: 'RPK machine gun', launcher: 'Grenade launcher', rocket: 'Rocket launcher', mortar: 'Mortar', howitzer: 'Howitzer', machinegun: 'Heavy machine gun' }, GIFTS = { handgun: 'pistol round', makarov: 'Makarov round', rifle: 'M16 round', mk14: 'Mk 14 round', m249: 'M249 round', ak: 'AK-74 round', rpk: 'RPK round', svd: 'SVD round', sniper: 'M2010 round', c4: 'C4', mine: 'mine', shotgun: 'shell', launcher: 'launcher round', rocket: 'rocket', grenade: 'grenade' };
const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const MAP = 176, WIDE = 340, HIGH = 30, FONT = 'Visor, sans-serif'; // px
const PICKS = { frag: 'Grenade', c4: 'C4', blow: 'Detonator', mine: 'Mine' }; // what L1 goes round
const EYES = 5; // how many of those who are about to make him out are shown at once, round the sight
const NOTE = 6, DANGER = 2.5, LETTER = 4.4, LINE = 18; // NOTE: seconds a line under the order stays. DANGER: how far outside a grenade's reach he is first told of it, m. LETTER, LINE: half a letter's width and a line's height on the signs, px

/** The guns from the side, barrel to the left, traced from the models: [width, height, outline]. */
export const SHAPES = {
  handgun: [100, 96, 'M7 1l4 0 1 3 36 0 0 -1 40 1 1 -3 4 0 1 3 3 0 0 18 -1 1 2 1 0 3 -1 0 -1 4 -4 1 0 4 -2 1 -1 4 -2 1 0 5 -1 0 1 5 1 0 2 13 1 0 0 4 1 0 1 9 1 0 0 8 -1 1 3 1 0 3 -3 1 -1 1 -21 0 0 1 -4 -1 0 -2 5 -2 0 -1 -2 -1 -1 -10 -1 0 -1 -4 -2 -1 0 -9 -3 -4 0 -7 -1 0 -1 -3 -2 1 0 2 -2 2 -23 0 -1 -2 -3 -1 -2 -19 -12 0 0 1 -2 0 0 -1 -9 0 0 -2 -1 0 0 -6 1 0 -1 -8 1 -1 -3 -1 0 -7 2 0 1 -3 3 0zM31 32l-1 0 1 16 3 3 21 0 1 -3 1 0 -1 -15 0 -1 -10 0 1 1 0 8 -1 0 -2 6 -2 0 -1 -4 3 -4 -1 -1 1 -6z'],
  rifle: [319, 90, 'M222 1l1 0 0 3 5 1 0 3 1 0 -1 2 1 0 0 3 1 0 0 4 4 0 1 3 1 0 0 -3 73 0 0 2 2 0 0 -2 4 1 0 2 1 0 0 17 -1 0 0 3 1 0 0 16 -1 0 0 3 -4 1 -1 -4 -2 2 -8 0 0 -1 -3 0 -3 -3 -2 0 -1 3 5 2 0 2 -1 0 0 -1 -5 -2 0 -5 1 -1 -2 0 -1 -2 -2 0 -1 -2 -5 -2 -2 -3 -2 0 -4 -4 -5 -1 0 -1 -4 0 0 -1 -3 0 0 -1 -3 0 0 -1 -3 0 0 -1 -3 0 0 -1 -7 -1 -3 -3 -5 0 0 -2 -1 0 -2 2 1 1 0 5 -3 4 -2 0 0 1 -11 0 0 1 2 0 3 15 1 0 2 11 1 0 0 6 -2 2 -3 0 0 1 -9 -1 -4 -20 -1 0 -1 -6 -2 -2 0 -3 -1 0 0 5 1 1 -4 5 -13 0 -2 -2 0 -1 2 0 0 1 13 0 1 -3 1 0 -1 -9 -7 0 1 1 0 6 -1 0 -1 3 -1 0 1 -10 -9 0 -1 1 0 8 2 2 -5 1 0 13 -1 0 -1 11 -1 0 -2 8 -1 4 -2 0 0 -1 -7 -1 0 -1 -3 0 0 -1 -4 -1 0 -1 2 0 0 -4 1 0 3 -15 1 0 0 -14 -2 -1 -1 -9 -3 -3 0 -6 2 -2 -3 0 0 7 -5 1 0 6 -92 0 0 -1 -2 1 0 -16 -3 0 0 5 -1 1 -4 0 0 -1 4 0 0 -5 -4 0 -1 4 -8 0 -1 -5 -41 1 0 -6 1 -1 38 1 1 -3 2 -1 0 -2 3 -3 0 -8 1 -1 2 0 0 8 2 1 2 5 3 2 0 2 4 0 0 -2 3 0 0 -1 90 0 0 1 5 0 1 1 1 -2 12 0 0 -2 10 -4 1 -2 34 0 1 -4 4 -1zM185 12l-3 1 -1 2 -4 1 0 1 31 0 8 0 0 -4z'],
  sniper: [379, 86, 'M248 1l7 0 0 5 37 0 0 -1 5 0 0 -1 10 1 0 13 -10 1 0 -1 -5 0 0 -1 -19 0 0 4 2 0 0 2 2 0 0 -2 2 0 0 2 3 0 0 -2 2 0 1 4 8 0 0 2 13 0 1 1 0 6 -8 1 1 2 1 -1 17 0 0 -2 -4 0 0 -1 -3 0 -2 -2 1 -5 1 -1 5 0 0 -1 1 1 25 0 0 -1 1 1 5 0 2 2 0 5 -2 0 -1 2 -6 0 0 2 6 0 2 3 1 0 1 -3 13 0 0 1 2 0 0 -2 5 1 0 -3 4 0 1 1 0 5 1 0 -1 1 0 24 1 0 0 2 -1 0 0 4 -2 2 -3 0 0 -3 -2 2 -2 0 -2 -3 -1 1 -5 0 0 -1 -12 -2 0 -1 -6 -2 -1 -2 -8 -3 -1 -2 -2 0 0 -1 -2 0 -4 -3 -3 0 -2 -2 -3 0 -2 -2 -3 0 0 -1 -3 0 0 -1 -6 -2 0 3 -2 1 0 2 -4 0 0 -3 -4 1 0 1 -13 0 8 28 -1 0 0 4 -2 0 0 1 -10 1 -1 -3 -1 0 -1 -8 -1 0 0 -3 -1 0 0 -4 -1 0 0 -4 -1 0 -2 -8 -1 0 0 5 -3 3 -13 0 -1 1 -2 -3 -2 0 -1 -8 -1 0 0 2 -3 2 0 16 -1 1 -5 0 0 1 -14 1 -1 -1 0 -8 -1 0 0 -10 -7 -6 -2 0 0 1 -42 0 -49 0 0 2 30 0 0 -1 7 0 0 5 -7 0 0 -1 -30 1 0 -1 -6 0 0 -5 -2 0 0 -16 -74 0 0 1 -5 0 0 1 -25 0 -1 -3 -1 0 1 -7 5 0 0 -1 1 1 7 0 0 -1 1 1 7 0 1 -1 0 1 9 0 0 1 74 0 0 -2 5 -1 0 -2 2 0 0 2 3 0 -1 -2 3 0 0 2 2 0 0 -2 3 0 -1 2 3 0 0 -2 2 0 0 2 3 0 -1 -2 3 0 0 2 2 0 0 -2 3 0 -1 2 3 0 0 -2 2 0 0 2 3 0 -1 -2 3 0 0 2 2 0 0 -2 3 0 -1 2 3 0 0 -2 2 0 0 2 3 0 -1 -2 3 0 0 2 2 0 0 -2 3 0 -1 2 3 0 0 -2 2 0 0 2 3 0 0 -2 2 0 0 2 2 0 0 -2 3 0 -1 2 3 0 0 -2 2 0 0 2 3 0 0 -2 2 0 0 2 3 0 -1 -2 3 0 0 2 2 0 0 -2 2 0 0 2 3 0 0 -2 2 0 1 3 2 0 0 -2 5 0 0 -2 3 0 0 2 2 0 0 -2 3 0 0 2 2 0 0 -2 2 0 0 2 2 0 0 -2 3 0 0 2 2 0 1 -6 -19 0 0 1 -3 0 -2 2 -24 0 0 -17 24 0 0 1 5 1 0 1 37 0zM238 17l-1 0 0 6 2 0 1 -2 2 0 0 2 2 0 0 -2 3 0 0 2 2 0 0 -2 2 0 0 2 3 0 0 -2 2 0 0 2 2 0 0 -2 3 0 0 2 2 0 0 -2 2 0 0 2 3 0 -1 -6zM321 34l-1 0 0 2 17 0 1 0 0 -2zM316 44l-1 1 2 0 0 1 2 0 0 1 2 0 0 1 2 0 0 1 2 0 0 1 2 0 4 3 6 1 0 1 8 2 0 1 5 -1 0 -13 -2 2 -14 0 0 -1zM244 49l-1 0 0 8 3 3 13 0 2 -2 0 -7 -1 -1 0 -1 -6 0 1 4 -1 0 -1 5 -2 0 1 -5 1 0 -1 -4z'],
  mk14: [329, 78, 'M236 1l2 0 0 12 3 2 0 2 1 0 -1 2 3 1 0 2 2 1 -1 4 2 0 0 -2 2 -2 18 1 1 -5 2 -2 4 0 0 -1 25 0 0 1 5 0 3 4 0 3 3 0 1 -3 7 0 2 2 1 -4 4 1 0 3 1 0 0 14 -1 0 1 21 -1 0 -1 4 -3 0 -1 -4 -2 2 -4 0 0 -1 -4 -1 -1 -3 -3 -2 0 -2 -3 -2 0 -2 -3 -2 0 -2 -3 -2 0 -2 -3 -2 -2 -5 -38 0 -2 3 -4 1 0 2 -3 1 0 1 -15 0 1 4 1 0 1 8 1 0 0 3 1 0 1 8 1 0 0 3 1 0 0 6 -2 2 -3 0 0 1 -9 -1 -3 -15 -1 0 0 -4 -1 0 0 -4 -2 -2 -1 -5 -1 0 0 6 -3 4 -13 0 -5 -4 0 -8 -1 0 0 2 -2 0 -1 27 -3 1 0 1 -17 2 -1 -3 -1 0 1 -1 0 -27 -2 -2 -2 0 -1 -2 -3 0 0 -1 -1 0 0 3 -1 0 -69 0 0 -9 -19 0 0 1 -27 -1 0 -5 18 -1 0 -1 -58 1 0 -1 -3 0 0 -7 24 0 0 -5 1 0 0 -3 2 -1 0 -8 2 0 0 9 2 0 1 7 2 2 28 0 0 -1 4 0 0 1 24 0 0 -3 3 0 0 -2 2 0 0 2 2 0 0 -2 3 0 0 2 2 0 0 -2 3 0 0 2 2 0 0 -2 2 0 0 2 2 0 1 -2 2 0 0 2 2 0 0 -2 3 0 0 2 2 0 0 -2 2 0 0 2 2 0 1 -2 2 0 0 2 2 0 0 -2 3 0 0 2 2 0 0 -2 2 0 0 2 3 0 0 -2 2 0 0 2 2 0 0 -2 3 0 0 2 2 0 0 -2 2 0 0 2 3 0 0 -2 2 0 1 4 8 -1 0 -1 20 0 2 3 1 0 0 -2 33 0 0 1 3 1 2 -3 5 0 0 -2 3 -2zM69 26l-1 1 3 0 0 1 18 0 1 0 0 -2zM197 40l-2 1 0 7 4 4 13 0 0 -2 2 -1 -1 -7 0 -2 -7 0 1 6 -1 0 0 3 -3 1 1 -3 1 0 0 -6 -1 -1z'],
  m249: [313, 84, 'M215 1l2 0 0 9 3 0 0 3 2 2 0 2 -2 0 0 1 14 0 2 3 1 0 0 -3 2 0 0 -1 61 0 0 1 2 0 1 4 1 0 1 -5 4 1 0 2 1 0 0 18 -1 0 0 4 1 0 0 17 -1 0 0 3 -4 1 -1 -6 -3 3 -10 0 -2 -3 -2 0 -2 -3 -2 0 -2 -3 -2 0 -2 -3 -2 0 -2 -3 -2 0 -2 -2 -7 -1 0 -1 -3 0 0 -1 -3 0 0 -1 -3 0 0 -1 -14 -1 -3 -3 0 3 -3 3 -18 0 1 4 1 0 1 8 1 0 0 3 1 0 1 8 1 0 0 3 1 0 0 6 -2 2 -3 0 0 1 -9 -1 -3 -15 -1 0 0 -4 -1 0 0 -4 -1 0 -1 -5 -2 -2 -1 8 -2 2 -3 0 0 21 -1 0 0 5 -1 1 -4 0 0 1 -32 0 0 -1 -5 0 0 -3 -1 0 0 -35 2 0 0 -1 10 0 1 0 0 -2 -19 0 -2 -2 0 -13 -2 0 1 1 0 16 -65 0 0 -7 -25 1 -1 -3 -1 0 0 -3 1 0 1 -4 -40 0 0 1 -7 0 0 -1 -3 0 0 -7 33 1 0 -6 1 0 0 -3 1 0 0 -9 3 0 0 10 1 0 1 8 38 -1 0 -4 32 0 0 -4 24 0 0 -2 8 1 0 1 3 1 0 2 1 0 -1 3 -2 -2 0 -3 -3 0 1 8 1 0 1 -2 17 0 -1 -3 2 -2 4 -1 0 -1 12 0 0 -1 3 0 0 1 5 0 0 -1 3 0 0 1 5 0 0 -1 3 0 0 1 5 0 0 -1 10 1 3 -3zM58 26l-1 0 1 3 17 0 1 0 0 -3zM182 40l-1 1 2 0 0 1 6 0 1 0 -1 -2zM192 40l-1 0 0 2 1 0 0 3 2 1 0 6 3 0 0 -1 2 -2 -1 -9zM65 43l6 0 0 2 42 0 0 -1 7 0 0 4 0 1 -7 0 0 -1 -48 0z'],
  makarov: [88, 86, 'M7 1l3 0 0 2 62 0 0 -2 4 0 0 2 3 1 0 5 2 -2 4 1 -1 5 -3 2 0 2 -2 0 0 2 3 0 0 4 -4 3 -5 1 -1 16 1 0 2 15 1 0 2 14 1 0 0 4 -2 1 0 2 1 0 0 2 -2 2 -15 0 0 1 -8 0 -1 -1 1 -3 4 0 0 -1 -1 0 -1 -7 -1 0 0 -3 -1 0 0 -4 -1 0 0 -3 -1 0 0 -4 -1 0 0 -3 -1 0 -2 -12 -5 5 -4 0 0 -1 -10 0 -6 -5 0 -2 -3 -2 -1 -11 -5 -1 -2 -2 0 -4 -7 0 -1 -1 0 -5 -2 -1 0 -6 2 0 0 -3 3 -1zM21 26l-1 0 1 10 4 4 0 2 2 2 3 0 0 1 12 0 4 -4 -1 -11 -1 -3 -9 0 -1 12 -1 0 0 2 -3 0 0 -2 3 -4 -1 -8z'],
  ak: [298, 99, 'M33 1l2 0 0 9 2 0 2 9 20 0 0 -2 1 0 0 -2 2 -1 1 -3 21 0 0 -2 44 0 1 1 0 8 1 0 0 -6 3 -3 16 -2 0 -1 2 0 0 -3 1 0 1 5 -15 2 0 1 9 1 3 3 1 -1 71 0 1 1 0 5 -1 0 1 4 2 -2 65 0 0 2 2 1 1 -3 1 0 1 1 0 12 1 0 0 12 -1 0 0 10 -1 1 -2 -1 0 -2 -2 2 -6 0 -2 -2 -6 -1 1 3 4 0 0 2 -2 0 0 -1 -4 -1 -1 -5 -3 0 0 -1 -3 0 -2 -2 -6 -1 -2 -2 -3 0 -2 -2 -3 0 0 -1 -3 0 -2 -2 -6 -1 -2 -2 -12 -1 -2 -2 0 2 -2 2 -17 0 1 9 1 0 1 6 2 2 0 3 1 0 0 3 1 0 0 3 1 0 0 7 -9 2 -4 -4 -3 -12 -1 0 -2 -8 -1 0 0 -2 -3 -4 0 -3 -1 0 1 7 -2 1 -1 3 -15 0 -2 -3 -2 0 0 -3 -2 -1 0 -6 -1 0 0 7 -1 0 -1 10 -1 0 -3 12 -1 0 -5 12 -3 3 0 3 -2 2 -4 1 -1 2 -2 0 0 1 -6 2 -1 2 -2 0 0 -2 2 0 -1 -2 1 0 0 -2 3 -4 0 -3 1 0 1 -5 1 0 1 -5 1 0 0 -4 1 0 1 -8 1 0 0 -4 1 0 0 -8 1 0 0 -10 -12 0 -1 -1 0 -2 -1 0 0 -12 -2 0 1 1 0 15 -1 1 -51 0 0 -14 -52 0 0 -1 52 0 0 -2 -78 1 0 -7 23 -1 0 2 6 0 1 -7 2 -2zM71 17l-1 0 0 2 13 0 1 0 0 -2zM169 39l-1 0 0 6 1 0 0 3 4 3 12 0 0 -2 2 -1 0 -5 -1 -1 0 -3 -6 0 0 7 -3 3 1 -10z'],
  svd: [351, 85, 'M236 1l7 0 0 6 7 0 0 -1 15 1 0 -1 7 0 0 -1 8 1 0 -1 6 0 0 -1 7 0 0 15 -7 0 0 -1 -6 0 0 -1 -8 1 0 -1 -7 0 0 -1 -9 0 0 4 4 1 -1 5 12 0 0 1 3 1 0 3 2 0 0 -1 14 0 1 -4 3 -1 0 -1 28 0 2 2 1 4 15 0 4 4 1 0 0 -2 2 0 0 5 1 0 0 31 -1 0 0 4 -2 0 0 -2 -2 2 -5 0 0 -1 -25 0 0 1 -30 4 0 1 -13 2 0 1 -4 0 0 1 -4 -1 -2 2 -7 1 -4 -4 -3 -15 -1 0 0 -3 -1 0 -3 -11 -1 0 0 6 1 1 -2 1 -1 3 -13 0 -1 1 -1 -2 -2 0 -2 -2 -1 -10 -3 0 -2 17 -6 1 0 1 -6 0 0 1 -8 0 -1 -1 1 -19 -8 0 -1 -3 -1 0 -1 5 -8 0 -69 0 0 -16 -38 0 0 -1 -66 1 0 -6 1 -1 22 0 0 1 2 0 0 -2 2 -2 -1 -1 0 -5 6 0 0 7 1 0 1 3 50 0 0 -3 2 -1 0 -2 21 0 0 4 74 0 0 1 3 0 0 -1 36 0 -1 -5 4 -1 0 -4 -17 0 0 1 -5 0 0 1 -23 0 -1 -1 0 -11 1 -1 23 0 0 1 5 0 0 1 17 0 0 -1 13 1zM230 16l-1 0 0 4 20 0 1 0 0 -4zM276 41l-1 0 -1 5 -3 1 0 1 -15 0 0 5 1 0 0 4 1 0 1 7 1 0 2 8 7 -1 0 -1 5 0 0 -1 4 0 0 -1 5 0 0 -1 26 -3 0 -1 20 -2 3 -3 2 0 2 -8 2 0 0 -1 -32 -2 0 -1 -7 0 0 -1 -18 -2 0 -1 -5 0zM221 48l-1 0 0 7 1 0 0 3 2 0 1 2 13 0 1 -3 1 0 -1 -7 0 -2 -7 0 1 1 0 6 -3 3 1 -10z'],
  rpk: [333, 116, 'M31 1l3 0 0 9 1 0 3 8 50 0 0 -2 3 -2 0 -3 22 0 0 -2 50 0 0 9 1 0 0 -5 1 0 0 -2 2 0 0 -2 10 -1 0 -1 7 0 1 -3 2 -1 0 5 -14 2 0 1 4 0 0 1 5 0 2 2 73 0 1 9 1 -1 14 0 0 -1 49 0 0 1 3 0 0 2 2 1 0 -3 2 0 0 5 1 0 0 32 -1 0 0 4 -2 0 0 -3 -2 2 -5 0 0 -1 -3 0 0 -1 -5 -1 0 -1 -5 -1 0 -1 -11 -1 -1 -2 -2 0 -5 -5 0 -2 -3 -3 -3 0 -2 -2 -3 0 0 -1 -8 -2 0 -1 -9 0 -1 -2 -4 4 -17 0 1 7 1 0 0 3 1 0 4 15 2 2 0 5 -3 1 0 1 -7 1 -3 -3 -1 -6 -2 -2 0 -3 -1 0 -2 -9 -1 0 0 -2 -3 -4 0 -3 -1 0 0 7 -3 3 -14 0 -4 -3 0 -3 -2 0 -1 -6 -1 0 0 11 -1 0 0 6 -1 0 -1 8 -1 0 -2 9 -2 2 0 3 -3 4 0 3 -1 0 -2 6 -2 1 0 2 -3 3 -3 7 -2 0 -1 2 -2 0 0 1 -6 2 -1 2 -4 1 0 -2 2 0 -1 -2 1 0 0 -2 1 0 0 -2 1 0 0 -2 1 0 0 -2 3 -4 0 -3 3 -4 0 -3 1 0 0 -3 1 0 0 -3 1 0 0 -3 1 0 0 -3 1 0 1 -9 1 0 0 -4 1 0 0 -8 1 0 0 -13 1 0 0 -2 -12 0 -2 -2 0 -13 -2 0 0 17 -58 0 0 -14 -3 0 0 5 -8 0 0 -1 -47 0 0 -1 -3 0 0 -3 -27 0 0 -1 88 0 0 -1 -89 0 0 -1 -2 0 0 1 -14 0 -1 -1 0 -6 16 0 0 1 1 -1 11 0 1 -8 2 0 -1 -1zM100 17l-1 1 13 0 1 -1zM53 27l-1 1 43 0 1 -1zM203 39l-1 0 1 9 3 1 1 2 12 0 2 -2 0 -10 -7 0 1 5 -1 0 -1 5 -2 0 0 -2 2 -2 -1 -6z'],
  mk14: [329, 78, 'M236 1l2 0 0 12 3 2 0 2 1 0 -1 2 3 1 0 2 2 1 -1 4 2 0 0 -2 2 -2 18 1 1 -5 2 -2 4 0 0 -1 25 0 0 1 5 0 3 4 0 3 3 0 1 -3 7 0 2 2 1 -4 4 1 0 3 1 0 0 14 -1 0 1 21 -1 0 -1 4 -3 0 -1 -4 -2 2 -4 0 0 -1 -4 -1 -1 -3 -3 -2 0 -2 -3 -2 0 -2 -3 -2 0 -2 -3 -2 0 -2 -3 -2 -2 -5 -38 0 -2 3 -4 1 0 2 -3 1 0 1 -15 0 1 4 1 0 1 8 1 0 0 3 1 0 1 8 1 0 0 3 1 0 0 6 -2 2 -3 0 0 1 -9 -1 -3 -15 -1 0 0 -4 -1 0 0 -4 -2 -2 -1 -5 -1 0 0 6 -3 4 -13 0 -5 -4 0 -8 -1 0 0 2 -2 0 -1 27 -3 1 0 1 -17 2 -1 -3 -1 0 1 -1 0 -27 -2 -2 -2 0 -1 -2 -3 0 0 -1 -1 0 0 3 -1 0 -69 0 0 -9 -19 0 0 1 -27 -1 0 -5 18 -1 0 -1 -58 1 0 -1 -3 0 0 -7 24 0 0 -5 1 0 0 -3 2 -1 0 -8 2 0 0 9 2 0 1 7 2 2 28 0 0 -1 4 0 0 1 24 0 0 -3 3 0 0 -2 2 0 0 2 2 0 0 -2 3 0 0 2 2 0 0 -2 3 0 0 2 2 0 0 -2 2 0 0 2 2 0 1 -2 2 0 0 2 2 0 0 -2 3 0 0 2 2 0 0 -2 2 0 0 2 2 0 1 -2 2 0 0 2 2 0 0 -2 3 0 0 2 2 0 0 -2 2 0 0 2 3 0 0 -2 2 0 0 2 2 0 0 -2 3 0 0 2 2 0 0 -2 2 0 0 2 3 0 0 -2 2 0 1 4 8 -1 0 -1 20 0 2 3 1 0 0 -2 33 0 0 1 3 1 2 -3 5 0 0 -2 3 -2zM69 26l-1 1 3 0 0 1 18 0 1 0 0 -2zM197 40l-2 1 0 7 4 4 13 0 0 -2 2 -1 -1 -7 0 -2 -7 0 1 6 -1 0 0 3 -3 1 1 -3 1 0 0 -6 -1 -1z'],
  m249: [313, 84, 'M215 1l2 0 0 9 3 0 0 3 2 2 0 2 -2 0 0 1 14 0 2 3 1 0 0 -3 2 0 0 -1 61 0 0 1 2 0 1 4 1 0 1 -5 4 1 0 2 1 0 0 18 -1 0 0 4 1 0 0 17 -1 0 0 3 -4 1 -1 -6 -3 3 -10 0 -2 -3 -2 0 -2 -3 -2 0 -2 -3 -2 0 -2 -3 -2 0 -2 -3 -2 0 -2 -2 -7 -1 0 -1 -3 0 0 -1 -3 0 0 -1 -3 0 0 -1 -14 -1 -3 -3 0 3 -3 3 -18 0 1 4 1 0 1 8 1 0 0 3 1 0 1 8 1 0 0 3 1 0 0 6 -2 2 -3 0 0 1 -9 -1 -3 -15 -1 0 0 -4 -1 0 0 -4 -1 0 -1 -5 -2 -2 -1 8 -2 2 -3 0 0 21 -1 0 0 5 -1 1 -4 0 0 1 -32 0 0 -1 -5 0 0 -3 -1 0 0 -35 2 0 0 -1 10 0 1 0 0 -2 -19 0 -2 -2 0 -13 -2 0 1 1 0 16 -65 0 0 -7 -25 1 -1 -3 -1 0 0 -3 1 0 1 -4 -40 0 0 1 -7 0 0 -1 -3 0 0 -7 33 1 0 -6 1 0 0 -3 1 0 0 -9 3 0 0 10 1 0 1 8 38 -1 0 -4 32 0 0 -4 24 0 0 -2 8 1 0 1 3 1 0 2 1 0 -1 3 -2 -2 0 -3 -3 0 1 8 1 0 1 -2 17 0 -1 -3 2 -2 4 -1 0 -1 12 0 0 -1 3 0 0 1 5 0 0 -1 3 0 0 1 5 0 0 -1 3 0 0 1 5 0 0 -1 10 1 3 -3zM58 26l-1 0 1 3 17 0 1 0 0 -3zM182 40l-1 1 2 0 0 1 6 0 1 0 -1 -2zM192 40l-1 0 0 2 1 0 0 3 2 1 0 6 3 0 0 -1 2 -2 -1 -9zM65 43l6 0 0 2 42 0 0 -1 7 0 0 4 0 1 -7 0 0 -1 -48 0z'],
  makarov: [88, 86, 'M7 1l3 0 0 2 62 0 0 -2 4 0 0 2 3 1 0 5 2 -2 4 1 0 3 -4 4 0 2 -3 0 1 2 3 0 0 4 -4 3 -5 0 1 4 -1 0 -1 13 1 0 2 15 1 0 2 14 1 0 0 4 -2 1 0 2 1 0 0 2 -2 2 -15 0 0 1 -8 0 -1 -1 1 -3 4 0 0 -1 -1 0 -1 -7 -1 0 0 -3 -1 0 0 -4 -1 0 0 -3 -1 0 0 -4 -1 0 0 -3 -1 0 -2 -12 -5 5 -4 0 0 -1 -10 0 -6 -5 0 -2 -3 -2 -1 -11 -5 -1 -2 -2 0 -4 3 -1 0 -1 -10 0 -1 -4 -2 -1 0 -6 2 0 0 -3 3 -1zM21 26l-1 0 1 10 4 4 0 2 2 2 3 0 0 1 12 0 4 -4 -1 -11 -1 -3 -9 0 -1 12 -1 0 0 2 -3 0 0 -2 3 -4 -1 -8z'],
  ak: [298, 99, 'M33 1l2 0 0 9 2 0 2 9 20 0 0 -2 1 0 0 -2 2 -1 1 -3 21 0 0 -2 44 0 1 1 0 8 1 0 0 -6 3 -3 16 -2 0 -1 2 0 0 -3 1 0 1 5 -15 2 0 1 9 1 3 3 1 -1 71 0 1 1 0 5 -1 0 1 4 2 -2 65 0 0 2 2 1 1 -3 1 0 1 1 0 12 1 0 0 12 -1 0 0 10 -1 1 -2 -1 0 -2 -2 2 -6 0 -2 -2 -6 -1 1 3 4 0 0 2 -2 0 0 -1 -4 -1 -1 -5 -6 -1 -2 -2 -6 -1 -2 -2 -3 0 -2 -2 -6 -1 -2 -2 -6 -1 0 -1 -5 -1 0 -1 -9 0 -2 -2 0 2 -2 2 -4 0 -13 0 1 9 1 0 1 6 2 2 0 3 1 0 0 3 1 0 0 3 1 0 0 7 -9 2 -4 -4 -3 -12 -1 0 -2 -8 -1 0 0 -2 -3 -4 0 -3 -1 0 1 7 -2 1 -1 3 -15 0 -2 -3 -2 0 0 -3 -2 -1 0 -6 -31 0 -1 -3 -1 0 0 -12 -2 0 1 1 0 15 -1 1 -51 0 0 -14 -52 0 0 -1 52 0 0 -2 -78 1 0 -7 23 -1 0 2 6 0 1 -7 2 -2zM71 17l-1 0 0 2 13 0 1 0 0 -2zM169 39l-1 0 0 6 1 0 0 3 4 3 12 0 0 -2 2 -1 0 -5 -1 -1 0 -3 -6 0 0 7 -3 3 1 -10zM148 42l15 0 1 8 -1 0 0 6 -1 0 0 3 -1 0 0 3 -1 0 0 3 -2 2 -1 5 -2 1 -2 6 -4 4 0 3 -8 5 -7 3 -1 2 -2 0 0 -2 2 0 -1 -2 1 0 0 -2 1 0 0 -2 1 0 0 -2 1 0 0 -2 3 -4 0 -3 1 0 2 -8 1 0 0 -5 1 0 0 -4 1 0 0 -7 1 0 0 -9z'],
  svd: [351, 85, 'M236 1l7 0 0 6 7 0 0 -1 15 1 0 -1 7 0 0 -1 8 1 0 -1 6 0 0 -1 7 0 0 15 -7 0 0 -1 -6 0 0 -1 -8 1 0 -1 -7 0 0 -1 -9 0 0 4 4 1 -1 5 12 0 0 1 3 1 0 3 2 0 0 -1 14 0 1 -4 3 -1 0 -1 28 0 2 2 1 4 15 0 4 4 1 0 0 -2 2 0 0 5 1 0 0 31 -1 0 0 4 -2 0 0 -2 -2 2 -5 0 0 -1 -25 0 0 1 -30 4 0 1 -13 2 0 1 -4 0 0 1 -4 -1 -2 2 -7 1 -4 -4 -3 -15 -1 0 0 -3 -1 0 -3 -11 -1 0 0 6 1 1 -2 1 -1 3 -13 0 -1 1 -1 -2 -2 0 -2 -2 -1 -10 -3 0 -2 17 -6 1 0 1 -6 0 0 1 -8 0 -1 -1 1 -19 -8 0 -1 -3 -1 0 -1 5 -8 0 -69 0 0 -16 -38 0 0 -1 -66 1 0 -6 1 -1 22 0 0 1 2 0 0 -2 2 -2 -1 -1 0 -5 6 0 0 7 1 0 1 3 50 0 0 -3 2 -1 0 -2 21 0 0 4 74 0 0 1 3 0 0 -1 36 0 -1 -5 4 -1 0 -4 -17 0 0 1 -5 0 0 1 -23 0 -1 -1 0 -11 1 -1 23 0 0 1 5 0 0 1 17 0 0 -1 13 1zM230 16l-1 0 0 4 20 0 1 0 0 -4zM276 41l-1 0 -1 5 -3 1 0 1 -15 0 0 5 1 0 0 4 1 0 1 7 1 0 2 8 7 -1 0 -1 5 0 0 -1 4 0 0 -1 5 0 0 -1 26 -3 0 -1 20 -2 3 -3 2 0 2 -8 2 0 0 -1 -32 -2 0 -1 -7 0 0 -1 -18 -2 0 -1 -5 0zM221 48l-1 0 0 7 1 0 0 3 2 0 1 2 13 0 1 -3 1 0 -1 -7 0 -2 -7 0 1 1 0 6 -3 3 1 -10z'],
  rpk: [333, 116, 'M31 1l3 0 0 9 1 0 3 8 50 0 0 -2 3 -2 0 -3 22 0 0 -2 50 0 0 9 1 0 0 -5 1 0 0 -2 2 0 0 -2 10 -1 0 -1 7 0 1 -3 2 -1 0 5 -14 2 0 1 4 0 0 1 5 0 2 2 73 0 1 9 1 -1 14 0 0 -1 49 0 0 1 3 0 0 2 2 1 0 -3 2 0 0 5 1 0 0 32 -1 0 0 4 -2 0 0 -3 -2 2 -5 0 0 -1 -3 0 0 -1 -5 -1 0 -1 -5 -1 0 -1 -11 -1 -1 -2 -2 0 -5 -5 0 -2 -3 -3 -3 0 -2 -2 -3 0 0 -1 -8 -2 0 -1 -9 0 -2 -2 -3 4 -17 0 1 7 1 0 0 3 1 0 4 15 2 2 0 5 -3 1 0 1 -7 1 -3 -3 -1 -6 -2 -2 0 -3 -1 0 -2 -9 -1 0 0 -2 -3 -4 0 -3 -1 0 0 7 -3 3 -14 0 -4 -3 0 -3 -2 0 0 -2 -1 1 -1 0 0 10 -1 0 0 6 -1 0 0 3 -1 0 0 4 -1 0 -1 6 -2 2 0 3 -1 0 -5 12 -2 1 -1 4 -2 1 0 2 -2 1 -2 5 -2 0 -1 2 -2 0 0 1 -6 2 -1 2 -4 1 0 -2 2 0 -1 -1 1 -3 2 -1 0 -2 1 0 0 -2 1 0 0 -2 3 -4 0 -3 3 -4 0 -3 1 0 0 -3 1 0 0 -3 1 0 0 -3 1 0 0 -3 1 0 0 -5 1 0 1 -10 1 0 0 -13 1 0 0 -3 1 -1 15 0 2 2 0 -5 -30 0 -2 -2 0 -13 -2 0 0 17 -58 0 0 -14 -3 0 0 5 -8 0 0 -1 -47 0 0 -1 -3 0 0 -3 -27 0 0 -1 88 0 0 -1 -89 0 0 -1 -2 0 0 1 -14 0 -1 -1 0 -6 16 0 0 1 1 -1 11 0 1 -8 2 0 -1 -1zM100 17l-1 1 13 0 1 -1zM53 27l-1 1 43 0 1 -1zM203 39l-1 0 1 9 3 1 1 2 12 0 2 -2 0 -10 -7 0 1 5 -1 0 -1 5 -2 0 0 -2 2 -2 -1 -6z'],
  shotgun: [316, 71, 'M212 1l4 1 1 7 8 1 8 6 24 -3 -1 -3 6 -3 32 0 4 3 -2 2 9 0 2 4 2 -4 4 1 2 36 -3 6 -80 -21 -16 1 8 29 -3 4 -8 2 -11 -32 0 7 -4 4 -15 0 -5 -5 -1 -9 -27 0 -4 -3 -15 0 -1 4 -43 0 -1 -4 -57 1 -3 -2 0 -7 14 -1 0 -3 -38 2 -1 -11 40 1 1 -10 4 10 102 0 9 -3 1 -3 50 1zM46 20l0 3 40 -1 1 -2zM235 23l12 2 16 8 33 8 2 -16zM180 35l0 8 4 4 13 0 3 -3 -1 -8 -7 -1 -2 10 0 -10z'],
  launcher: [245, 89, 'M119 1l3 12 43 5 13 13 31 0 2 -2 10 -1 3 3 9 0 5 -5 4 1 1 5 0 27 -2 5 -6 0 -2 -4 0 -12 -9 0 -2 2 -44 -2 -5 5 -16 0 9 28 -4 6 -11 -1 -8 -30 0 6 -3 5 -18 -3 -48 1 -6 -4 4 -1 -2 -18 -18 0 3 3 -1 27 -7 4 -4 -4 -3 -30 -17 0 -1 -4 10 -1 -20 3 -11 -2 2 -20 56 2 6 -13 3 6 50 0zM74 19l4 3 0 39 1 -40 39 1 -1 39 2 -40 3 -2zM179 37l0 5 30 0 0 -5zM224 37l0 5 9 0 0 -5zM126 53l0 10 4 2 10 -1 0 -10 -6 -1 -2 10 0 -10z'],
  c4: [84, 62, 'M20 4H46V12H60L78 0L81 4L62 18H84V56H0V18H20ZM12 26V48H18V26ZM66 26V48H72V26Z'],
  blow: [48, 84, 'M20 0H28V16H44V84H4V16H20ZM14 26V42H34V26ZM14 52V58H34V52ZM14 66V72H34V66Z'],
  mine: [96, 44, 'M34 0H62V6H72V12H88L96 20V36L88 44H8L0 36V20L8 12H24V6H34ZM10 24V29H86V24Z'],
  grenade: [62, 84, 'M17 0H48L58 12V44L52 40V17L45 9H39V18H21V9H17ZM21 22H39L52 34L56 48H4L8 34ZM4 53H56L51 68L39 80H21L9 68Z'],
  rocket: [317, 74, 'M98 1l2 1 0 5 -3 1 3 7 46 0 3 -1 9 1 1 -3 2 0 1 -10 1 0 0 10 2 0 2 3 14 -4 4 1 77 0 4 -1 1 1 5 1 1 2 9 0 1 -1 15 -1 17 -4 1 24 -4 0 -24 -5 -15 0 -2 2 -3 0 1 3 -4 1 -6 6 1 10 -6 2 -4 -2 -18 13 -16 6 -24 4 -39 -2 -24 -7 -20 -12 -11 -11 -7 1 -1 -8 -2 -1 0 -4 2 -1 -9 1 -1 -3 -10 0 -13 7 -4 0 -14 -1 -37 -8 -1 -4 6 -3 32 -7 17 0 14 7 10 -1 1 -2 13 1 2 -7 -3 0 0 -7zM154 28l0 1 -5 0 1 12 -1 1 -50 -1 6 7 19 12 26 9 30 3 22 -2 -2 -1 -6 -26 1 5 -3 4 -10 0 -4 -3 0 -9 1 -1 -2 -3 -1 -6 -4 0 -2 -2zM244 31l-23 0 -6 8 -9 1 7 23 -1 5 17 -5 11 -6 9 -9 -3 -16z'],
  machinegun: [106, 83, 'M42 0l2 1 0 3 16 0 3 -2 25 0 0 -1 7 0 1 2 -1 1 9 -1 2 1 -1 1 1 6 -2 2 -1 -1 -4 0 1 1 -1 1 -2 -2 -17 0 -1 11 1 1 -6 0 0 7 2 0 -1 3 2 3 -1 3 5 16 2 1 0 5 3 12 3 7 4 0 1 1 -1 1 -11 -1 1 -1 3 0 0 -2 -5 -17 -2 -1 -5 4 0 2 -5 0 -1 -2 -14 -5 -13 20 2 2 -10 0 1 -2 2 1 2 -3 1 0 11 -17 0 -2 3 -3 11 -17 -1 -2 3 -5 3 -1 0 -7 -7 0 1 -1 -1 -1 0 -12 -20 0 0 -2 -3 1 -9 -1 -22 -1 -7 1 0 -4 35 1 1 -1 -2 0 0 -2 7 0zM78 58l-4 -15 0 20 5 -3zM55 59l14 4 -1 -23 -2 0z'],
  mortar: [77, 86, 'M10 0l2 2 0 2 7 10 1 1 0 1 6 9 1 0 1 1 0 -1 1 -1 2 0 1 4 4 3 -3 2 -2 -3 -1 1 22 35 3 3 2 5 0 2 2 1 -1 1 5 0 1 -1 2 2 8 -2 0 4 2 1 -1 3 -40 0 -1 -3 2 -1 0 -2 14 -1 1 -1 -24 -37 -3 0 -2 -5 -9 24 0 2 -1 1 0 2 -2 0 -5 15 2 2 -5 2 -2 -4 3 -1 5 -14 -1 -2 3 -3 7 -22 -1 -5 3 -2 -3 -3 1 -3 -13 -19z'],
  howitzer: [310, 104, 'M4 1l14 3 0 2 4 1 42 9 7 0 0 -7 60 12 0 9 6 0 2 1 4 0 1 3 15 3 0 7 7 1 0 -1 18 4 -1 2 -3 11 -14 -2 -2 1 1 3 74 11 1 4 -1 1 0 20 3 4 -4 21 10 3 2 2 9 -3 9 1 3 5 19 -12 3 -3 -15 -24 -3 -5 -31 -8 -11 -1 -53 -7 -2 7 -5 3 -3 3 -7 0 -3 3 -17 0 -7 -3 -10 -8 -4 -9 -10 -5 0 -5 -7 -6 -37 -8 -10 -10 -38 -9 -4 1 -14 -3z'],
  eye: [48, 30, 'M0 15L12 4L24 0L36 4L48 15L36 26L24 30L12 26ZM24 5A10 10 0 1 0 24 25A10 10 0 1 0 24 5ZM24 10A5 5 0 1 1 24 20A5 5 0 1 1 24 10Z'],
  ear: [48, 40, 'M0 13H10L22 2V38L10 27H0ZM28 12L33 9L37 20L33 31L28 28L31 20ZM38 5L43 2L48 20L43 38L38 35L42 20Z'],
  shield: [40, 46, 'M20 0L40 6V25L34 36L20 46L6 36L0 25V6Z'],
  health: [44, 44, 'M14 0H30V14H44V30H30V44H14V30H0V14H14Z'],
};
const shape = (id) => { const [w, h, d] = SHAPES[id]; return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMaxYMid" aria-hidden="true"><path fill-rule="evenodd" d="${d}"/></svg>`; };
/** A row of cells, lit along a share of its length. What it loses stays pale for a moment. */
const cells = '<div class="cells"><i></i><i></i></div>';
function gauge(box) { const [lost, lit] = box.children; let was = ''; return (share) => { const v = `inset(0 ${(100 - 100 * clamp(share)).toFixed(1)}% 0 0)`; if (v !== was) lost.style.clipPath = lit.style.clipPath = was = v; }; }

/** What the sniper rifle's scope shows over the picture: a cross with marks along it, and the edge of the glass. */
const SCOPE = `<svg viewBox="-500 -500 1000 1000" aria-hidden="true"><g fill="none" stroke="#0b0b0a"><path stroke-width="9" d="M-500 0H-250M500 0H250M0 500V250"/><path stroke-width="1.7" d="M-250 0H-14M250 0H14M0 250V14M0 -500V-14"/>
  <path stroke-width="1.7" d="${[1, 2, 3, 4].map((i) => [-1, 1].map((s) => `M${s * i * 50} -${i % 2 ? 6 : 10}V${i % 2 ? 6 : 10}`).join('') + `M-${i % 2 ? 6 : 10} ${i * 50}H${i % 2 ? 6 : 10}`).join('')}"/></g><circle class="dot" r="3.2"/></svg><output></output>`;

/** The land from above, shaded, drawn once: { image, size (m) }. */
function survey({ groundAt, dirtAt }) {
  const size = 260, n = 208, step = size / n, image = Object.assign(document.createElement('canvas'), { width: n, height: n }), pen = image.getContext('2d'), out = pen.createImageData(n, n), h = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[i + j * n] = groundAt((i + 0.5) * step - size / 2, (j + 0.5) * step - size / 2);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    // Lit from the north-west over a few metres, so hills read and bumps don't. Tracks show pale
    const h0 = (a, b) => h[clamp(i + a, 0, n - 1) + clamp(j + b, 0, n - 1) * n], lit = clamp(0.42 + ((h0(3, 0) - h0(-3, 0)) * 0.5 + (h0(0, 3) - h0(0, -3)) * 0.6) / (6 * step), 0, 1);
    const v = 24 + lit * 62 + clamp((h0(0, 0) + 2) / 12) * 26 + clamp(dirtAt((i + 0.5) * step - size / 2, (j + 0.5) * step - size / 2) * 2 - 1) * 34;
    out.data.set([v * 0.34, v * 0.92, v * 0.58, 255], (i + j * n) * 4);
  }
  pen.putImageData(out, 0, 0); return { image, size };
}

/**
 * fight: from createFight. squad(): the enemies, or null. field(): the ground, or null.
 * task(): what there is to do, as { title, line (one more, smaller), fades (whether that line goes after a while), left and most (how many of what there is to deal with), bar (0 to 1: how far along something is, or null),
 * cheer: { text, age (s) }, a word on something done well, or null; marks: [{ x, z, up (how far above the ground its sign hangs, m), near (closer than this it goes), sign (whether it shows in the view at all), label }] }. The compass and the map have all the marks.
 */
export function createHud({ box, helmet, scope, camera, fight, squad, field, task }) {
  const rim = createHelmet(helmet); scope.innerHTML = SCOPE; const distance = scope.querySelector('output');
  box.innerHTML = `<div id="vitals">${['shield', 'health'].map((id) => `<div class="${id}" role="img">${shape(id)}${cells}<b></b></div>`).join('')}<canvas id="compass"></canvas></div><canvas id="map"></canvas><div id="hush">${['eye', 'ear'].map((id) => `<div class="${id}">${shape(id)}${cells}</div>`).join('')}</div>
    <div id="arms"><p id="news"></p><ol>${`<li>${cells}<b></b></li>`.repeat(3)}</ol><div id="bombs">${['mine', 'blow', 'c4'].map((k) => `<span class="${k}">${shape(k).repeat(fight.pack[k] ?? 1)}</span>`).join('')}<span class="frag">${shape('grenade').repeat(fight.pockets)}</span></div></div>
    <div id="order"><strong></strong><p></p><div id="along" class="cells"><i></i><i></i></div><span></span></div><div id="goals"></div><div id="struck"></div><div id="eyes">${'<i></i>'.repeat(EYES)}</div><div id="frag">${shape('grenade')}</div><p id="cheer" class="note"></p><p id="hint" class="note" hidden></p><p id="take" class="note" hidden><b></b><span></span></p><div id="aim" hidden><i></i><output></output></div><div id="laid" hidden><span></span><span></span></div>`;
  const $ = (s) => box.querySelector(s), all = (s) => [...box.querySelectorAll(s)], dpr = Math.min(devicePixelRatio, 2), ratio = (c, w, h) => { c.width = w * dpr; c.height = h * dpr; c.style.width = `${w}px`; c.style.height = `${h}px`; const p = c.getContext('2d'); p.scale(dpr, dpr); return p; };
  const strip = ratio($('#compass'), WIDE, HIGH), map = ratio($('#map'), MAP, MAP), vitals = $('#vitals'), [shield, health] = ['Shield', 'Health'].map((name) => { const row = $(`.${name.toLowerCase()}`), bar = gauge(row.querySelector('.cells')), count = row.querySelector('b'); return (v) => { bar(v); const n = `${Math.ceil(clamp(v) * 100)}`; if (count.textContent !== n) { count.textContent = n; row.setAttribute('aria-label', `${name} ${n}`); } }; });
  const slots = all('#arms li').map((row) => ({ row, id: null, bar: gauge(row.querySelector('.cells')), count: row.querySelector('b') })), bombs = $('#bombs'), pins = all('#bombs .frag svg'), bags = ['c4', 'mine'].map((k) => ({ k, box: $(`#bombs .${k}`), pins: all(`#bombs .${k} svg`) })), blower = $('#bombs .blow'), news = $('#news');
  const [order, tally, along, note] = $('#order').children, goals = $('#goals'), signs = [], progress = gauge(along), struck = $('#struck'), frag = $('#frag'), hint = $('#hint'), cheer = $('#cheer'), take = $('#take'), hush = $('#hush'), [plain, noisy] = all('#hush .cells').map(gauge), eyes = all('#eyes i').map((node) => ({ node, was: '' })), [takeKey, takeWhat] = take.children, aim = $('#aim'), laid = $('#laid');
  const text = (node, v) => { if (node.textContent !== v) node.textContent = v; };
  const spot = new THREE.Vector3(), gate = new THREE.Vector3();
  /** Where the middle of that picture is: that of the site, or of the whole map if it goes on beyond it. */
  const middleOf = (site) => { const { walk } = field().place; return walk ? { x: walk[0], z: walk[1] } : site; };
  /** The stones still standing, from above, redrawn when some of them come down. */
  const plan = { of: null, image: Object.assign(document.createElement('canvas'), { width: 288, height: 288 }), size: 26 };
  function drawPlan(ruins) {
    const now = `${ruins.version}${ruins.object.uuid}`; if (plan.of === now) return; plan.of = now; const { site } = field().place; plan.size = field().place.plan ?? 26; const { image } = plan, wide = Math.max(288, Math.round(plan.size * 5)); image.width = image.height = wide;
    const pen = image.getContext('2d'), k = wide / plan.size, { x: ox, z: oz } = middleOf(site); pen.setTransform(k, 0, 0, k, wide / 2 - ox * k, wide / 2 - oz * k); pen.fillStyle = `rgb(${INK})`;
    for (const { solid: b, base } of ruins.stones) { if (!b || b.low - base > 0.5 || b.top - base < 0.42) continue; pen.save(); if (b.kind === 'post') { pen.beginPath(); pen.arc(b.x, b.z, b.r + 0.05, 0, TAU); pen.fill(); } else if (b.kind === 'rock') { pen.beginPath(); pen.arc(b.x, b.z, b.reach * 0.75, 0, TAU); pen.fill(); } else { pen.transform(b.c, -b.s, b.s, b.c, b.x, b.z); pen.fillRect(-b.hx - 0.06, -b.hz - 0.06, b.hx * 2 + 0.12, b.hz * 2 + 0.12); } pen.restore(); }
  }
  // Signs in the view stay below the panel at the top. Measured again when the window changes
  let clear = 0; const measure = () => { const r = vitals.getBoundingClientRect(); clear = r.height ? r.bottom + 36 : 0; }; addEventListener('resize', () => { clear = 0; });
  let land = null, landOf = null, range = 70, able = 0, since = 0, turn = 0, lift = 0, was = null, skip = 0, drew = 9;
  strip.font = `15px ${FONT}`; strip.textAlign = 'center';
  /** Fine lines across the map, like a screen's. */
  const rows = (() => { const c = Object.assign(document.createElement('canvas'), { width: 1, height: 3 }), p = c.getContext('2d'); p.fillStyle = 'rgba(0,0,0,.3)'; p.fillRect(0, 0, 1, 1); return map.createPattern(c, 'repeat'); })();

  const river = { of: null, path: null }, lane = { of: null, path: null }; // one too wide to be missed is on the map, and so is a road to follow

  function drawCompass(yaw, me, marks) {
    const facing = Math.PI - yaw, px = WIDE / (Math.PI * 0.62), at = (b) => WIDE / 2 + wrap(b - facing) * px;
    strip.clearRect(0, 0, WIDE, HIGH);
    const fade = (x) => clamp((WIDE / 2 - Math.abs(x - WIDE / 2)) / 60);
    for (let k = 0; k < 24; k++) {
      const b = (k * TAU) / 24, x = at(b), a = fade(x); if (!a || Math.abs(wrap(b - facing)) > 1.2) continue;
      const main = k % 3 === 0; strip.fillStyle = `rgba(${INK},${a * (main ? 1 : 0.5)})`;
      if (main) strip.fillText(POINTS[k / 3], x, 27); strip.fillRect(x - 0.75, 0, 1.5, main ? 10 : 5);
    }
    strip.fillStyle = `rgb(${INK})`; strip.beginPath(); strip.moveTo(WIDE / 2 - 5, 0); strip.lineTo(WIDE / 2 + 5, 0); strip.lineTo(WIDE / 2, 7); strip.fill();
    // The way to each thing there is to do, held at the end of the strip when it is out of sight
    for (const m of marks) { const off = clamp(wrap(Math.atan2(m.x - me.x, -(m.z - me.z)) - facing), -0.92, 0.92), x = WIDE / 2 + off * px;
    strip.beginPath(); strip.moveTo(x, 4); strip.lineTo(x + 5, 9.5); strip.lineTo(x, 15); strip.lineTo(x - 5, 9.5); strip.closePath(); strip.lineWidth = 3; strip.strokeStyle = 'rgba(2,16,8,.75)'; strip.stroke(); strip.fillStyle = AMBER; strip.fill(); }
  }

  function drawMap(yaw, me, men, marks) {
    const R = MAP / 2, s = (R - 6) / range, c = Math.cos(yaw), n = Math.sin(yaw);
    // Facing up: the world is turned so that straight ahead is the top
    const to = (x, z) => { x -= me.x; z -= me.z; return [R + (-c * x + n * z) * s, R - (n * x + c * z) * s]; };
    map.clearRect(0, 0, MAP, MAP); map.save(); map.beginPath(); map.arc(R, R, R - 3, 0, TAU); map.clip();
    map.fillStyle = DARK; map.fillRect(0, 0, MAP, MAP);
    map.save(); map.translate(R, R); map.transform(-c * s, -n * s, n * s, -c * s, 0, 0); map.translate(-me.x, -me.z); map.globalAlpha = 0.9;
    if (land) map.drawImage(land.image, -land.size / 2, -land.size / 2, land.size, land.size);
    const { course, place } = field() ?? {}; if (place?.water) { if (river.of !== course) { river.of = course; river.path = new Path2D(); course.line.forEach((p, i) => { if (i % 5 === 0) river.path.lineTo(p.x, p.z); }); } map.globalAlpha = 1; map.strokeStyle = `rgba(${INK},.2)`; map.lineWidth = course.line[0].w * 2 + 0.6; map.lineJoin = 'round'; map.stroke(river.path); }
    if (place?.road) { if (lane.of !== place) { lane.of = place; lane.path = new Path2D(); place.road.line.forEach((p, i) => { if (i % 3 === 0) lane.path.lineTo(p.x, p.z); }); } map.globalAlpha = 1; map.strokeStyle = `rgba(${INK},.34)`; map.lineWidth = 2.6; map.lineJoin = 'round'; map.stroke(lane.path); }
    map.globalAlpha = 0.85; const { ruins } = field() ?? {}; if (ruins) { drawPlan(ruins); const { x, z } = middleOf(field().place.site); map.drawImage(plan.image, x - plan.size / 2, z - plan.size / 2, plan.size, plan.size); } map.globalAlpha = 1;
    // A grid on the ground, 20 m to a square
    map.strokeStyle = `rgba(${INK},.13)`; map.lineWidth = 1 / s; map.beginPath(); for (let k = Math.ceil(-range / 20); k <= range / 20; k++) { const gx = (Math.round(me.x / 20) + k) * 20, gz = (Math.round(me.z / 20) + k) * 20; map.moveTo(gx, me.z - range); map.lineTo(gx, me.z + range); map.moveTo(me.x - range, gz); map.lineTo(me.x + range, gz); } map.stroke();
    map.restore(); map.fillStyle = rows; map.fillRect(0, 0, MAP, MAP);
    // What is in view
    const wide = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect); map.fillStyle = `rgba(${INK},.1)`; map.beginPath(); map.moveTo(R, R); map.arc(R, R, R, -Math.PI / 2 - wide, -Math.PI / 2 + wide); map.fill();
    map.strokeStyle = `rgba(${INK},.3)`; map.lineWidth = 1; map.beginPath(); map.arc(R, R, R / 2, 0, TAU); map.stroke();
    for (const m of marks) if (m.plot) { let [x, y] = to(m.x, m.z); const dx = x - R, dy = y - R, d = Math.hypot(dx, dy); if (d > R - 11) { x = R + (dx / d) * (R - 11); y = R + (dy / d) * (R - 11); } map.beginPath(); map.moveTo(x, y - 6); map.lineTo(x + 6, y); map.lineTo(x, y + 6); map.lineTo(x - 6, y); map.closePath(); map.lineWidth = 3; map.strokeStyle = 'rgba(3,14,8,.9)'; map.stroke(); map.fillStyle = AMBER; map.fill(); }
    for (const m of men) {
      const p = m.inst.object.position; let [x, y] = to(p.x, p.z); const dx = x - R, dy = y - R, d = Math.hypot(dx, dy), out = d > R - 11; if (out) { x = R + (dx / d) * (R - 11); y = R + (dy / d) * (R - 11); }
      if (!m.alive) { if (!out) { map.strokeStyle = `rgba(${INK},.5)`; map.lineWidth = 1.5; map.beginPath(); map.moveTo(x - 3, y - 3); map.lineTo(x + 3, y + 3); map.moveTo(x + 3, y - 3); map.lineTo(x - 3, y + 3); map.stroke(); } continue; }
      // Points the way he faces: hollow while he is at ease, yellow once he is uneasy (filled when he goes to see or stands guard), solid red once he is after you
      const a = yaw - m.inst.gait.heading; map.save(); map.translate(x, y); map.rotate(a); map.beginPath(); map.moveTo(0, -7); map.lineTo(4.6, 4.5); map.lineTo(0, 2.4); map.lineTo(-4.6, 4.5); map.closePath();
      map.lineWidth = 3.5; map.strokeStyle = 'rgba(3,14,8,.9)'; map.stroke(); if (!m.alert && m.mood > 0) { map.fillStyle = m.mood > 1 ? AMBER : DARK; map.fill(); map.strokeStyle = AMBER; map.lineWidth = 1.5; map.stroke(); } else if (m.alert) { map.fillStyle = FOE; map.fill(); } else { map.fillStyle = DARK; map.fill(); map.strokeStyle = FOE; map.lineWidth = 1.5; map.stroke(); }
      map.restore();
    }
    // Where a heavy weapon would land its next round, as it is laid, and where the last one fell
    const { crew } = fight; if (crew.on && crew.known) {
      const [x, y] = to(crew.land.x, crew.land.z), [a, b] = to(crew.on.p.x, crew.on.p.z); map.strokeStyle = `rgba(${INK},.6)`; map.lineWidth = 1.5; map.setLineDash([4, 4]); map.beginPath(); map.moveTo(a, b); map.lineTo(x, y); map.stroke(); map.setLineDash([]);
      if (crew.out.last) { const [u, v] = to(crew.out.last.x, crew.out.last.z); map.strokeStyle = AMBER; map.beginPath(); map.arc(u, v, 4, 0, TAU); map.stroke(); }
      map.lineWidth = 2; map.strokeStyle = '#d9ffe6'; map.beginPath(); map.moveTo(x - 6, y); map.lineTo(x + 6, y); map.moveTo(x, y - 6); map.lineTo(x, y + 6); map.stroke();
    }
    for (const c of fight.charges.out) { const [x, y] = to(c.p.x, c.p.z); if (Math.hypot(x - R, y - R) > R - 8) continue; map.fillStyle = AMBER; map.strokeStyle = 'rgba(3,14,8,.9)'; map.lineWidth = 2; map.beginPath(); if (c.kind === 'c4') map.rect(x - 3, y - 3, 6, 6); else map.arc(x, y, 3.4, 0, TAU); map.stroke(); map.fill(); } // what he has left lying about
    for (const g of fight.combat.grenades) if (g.gun.life && g.by.side !== 'player') { const [x, y] = to(g.land.x, g.land.z); map.strokeStyle = FOE; map.lineWidth = 1.5; map.beginPath(); map.arc(x, y, Math.max(4, g.gun.radius * s), 0, TAU); map.stroke(); } // theirs, on its way: where it will come down
    map.fillStyle = `rgb(${INK})`; map.strokeStyle = 'rgba(3,14,8,.9)'; map.lineWidth = 3; map.beginPath(); map.moveTo(R, R - 8); map.lineTo(R + 5.5, R + 6); map.lineTo(R, R + 3); map.lineTo(R - 5.5, R + 6); map.closePath(); map.stroke(); map.fill();
    map.restore(); map.strokeStyle = `rgba(${INK},.75)`; map.lineWidth = 1.5; map.beginPath(); map.arc(R, R, R - 2, 0, TAU); map.stroke();
    map.beginPath(); for (let k = 0; k < 36; k++) { const a = (k * TAU) / 36, i = R - (k % 9 ? 7 : 12); map.moveTo(R + Math.sin(a) * i, R - Math.cos(a) * i); map.lineTo(R + Math.sin(a) * (R - 3), R - Math.cos(a) * (R - 3)); } map.stroke();
    // North, on the rim
    const a = yaw - Math.PI, x = R + Math.sin(a) * (R - 13), y = R - Math.cos(a) * (R - 13); map.fillStyle = DARK; map.beginPath(); map.arc(x, y, 8.5, 0, TAU); map.fill(); map.fillStyle = `rgb(${INK})`; map.font = `12px ${FONT}`; map.textAlign = 'center'; map.textBaseline = 'middle'; map.fillText('N', x, y + 0.5);
  }

  let told = null, shown = '';
  /** The guns he has on him, in their places, and what is left for each. */
  function drawArms(inst, sticks) {
    bombs.dataset.pick = sticks ? fight.extra : ''; blower.hidden = !sticks || !fight.charges.set;
    const { rounds, dry, crew } = fight, heavy = crew.on, now = heavy ? heavy.kind : inst.wanted ?? inst.weapon;
    slots.forEach((slot, i) => {
      const id = heavy ? (i ? null : heavy.kind) : inst.kit[i]; slot.row.hidden = !id; if (!id) return; const most = heavy ? heavy.most : GUNS[id].rounds, left = heavy ? heavy.shells : rounds[id];
      if (id !== slot.id) { slot.id = id; slot.row.querySelector('svg.gun')?.remove(); slot.row.insertAdjacentHTML('afterbegin', shape(id)); slot.row.firstChild.classList.add('gun'); slot.row.style.setProperty('--n', most > 90 ? most / 9 : most > 60 ? most / 4.5 : most > 30 ? most / 3 : most); }
      slot.bar(left / most); text(slot.count, `${left}`); const on = id === now, { classList: c } = slot.row; c.toggle('on', on); c.toggle('low', left <= most * 0.25); c.toggle('out', on && dry.gun < 0.7);
    });
    pins.forEach((p, i) => p.classList.toggle('gone', i >= fight.bombs)); pins[0].parentNode.classList.toggle('low', !fight.bombs); pins[0].parentNode.classList.toggle('out', dry.bombs < 0.7); for (const { k, box: b, pins: l } of bags) { l.forEach((p, i) => p.classList.toggle('gone', i >= fight.packs[k])); b.classList.toggle('low', !fight.packs[k]); b.classList.toggle('out', dry[k] < 0.7); }
    const { got, age } = fight.news; const seen = clamp((2.6 - age) / 0.4).toFixed(2); if (seen !== shown) news.style.opacity = shown = seen; if (age < 2.6 && got !== told) {
      told = got; const sum = {}; for (const [id, n] of got) sum[id] = (sum[id] ?? 0) + n;
      text(news, Object.entries(sum).map(([id, n]) => `+${n} ${GIFTS[id]}${n > 1 && id !== 'c4' ? 's' : ''}`).join(', '));
    }
  }

  /** What he needs to lay a heavy weapon: which way it points and how far off it will come down, and in the view, where that is. For the mortar a ring lying on the ground there, as wide as what it does, with the distance beside it to hold against the one over what he is after. */
  function drawLay(sticks, marks) {
    const { crew } = fight, h = crew.on; laid.className = ''; laid.hidden = !h || !!h.gun.auto; if (h?.gun.auto && crew.since < 5) { take.hidden = false; text(takeKey, sticks ? sticks.r1 : 'Q'); text(takeWhat, `Leave it.  Hold ${sticks ? sticks.r2 : 'the left button'} to keep firing`); } if (!h || !crew.known) return void (aim.hidden = true); const high = h.gun.high, [way, far] = laid.children;
    if (crew.since < 7) { take.hidden = false; text(takeKey, sticks ? sticks.r1 : 'Q'); text(takeWhat, high ? `Leave it.  ${sticks ? 'Left stick turns it and sets the range' : 'A and D turn it, W and S set the range, Shift is quicker'}` : 'Leave it.  It turns to where you look'); }
    text(way, `Bearing ${String(Math.round(crew.way) % 360).padStart(3, '0')}`); text(far, high ? `Range ${Math.round(crew.range)} m` : `${crew.cool > 0 ? 'Loading' : 'Ready'}`);
    const [ring, there] = aim.children; gate.copy(crew.land); spot.copy(gate).applyMatrix4(camera.matrixWorldInverse); const ahead = spot.z < -1; spot.copy(gate).project(camera); aim.hidden = !ahead || Math.abs(spot.x) > 0.95 || Math.abs(spot.y) > 0.95; aim.className = high ? `high${crew.steady && marks.some((m) => m.plot && Math.hypot(m.x - crew.land.x, m.z - crew.land.z) < h.gun.radius * 0.45) ? ' on' : ''}` : crew.steady ? 'on' : '';
    if (high && !aim.hidden) { const away = Math.max(4, gate.distanceTo(camera.position)), px = (innerHeight / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / away) * h.gun.radius * 0.8, flat = clamp((camera.position.y - gate.y) / away, 0.13, 1); ring.style.width = `${(px * 2).toFixed(1)}px`; ring.style.height = `${(px * 2 * flat).toFixed(1)}px`; there.style.top = `${(px * flat + 8).toFixed(1)}px`; text(there, `${Math.round(crew.range)} m`); }
    laid.hidden = high && !aim.hidden; /* the ring says it all, while it is in view */
    if (!aim.hidden) aim.style.transform = `translate(${((spot.x + 1) / 2) * innerWidth}px, ${((1 - spot.y) / 2) * innerHeight}px)`;
  }
  /** At the wheel: how fast he goes, and what is left of the jeep. */
  function drawDrive(sticks) {
    const { drive } = fight, v = drive.on, [fast, state] = laid.children, worn = v.hurt / v.made.stout; laid.hidden = false; laid.className = 'drive'; text(fast, `${Math.round(Math.abs(v.v) * 3.6)} km/h`); text(state, v.over ? 'Rolled over' : v.fire ? 'On fire' : v.dead ? 'Broken down' : worn > 0.28 ? 'Smoking' : v.v < -0.3 ? 'Reverse' : 'Running');
    const say = v.dead ? 'Get out' : drive.since < 8 ? `Get out.  ${sticks ? `${sticks.r2} drives, ${sticks.l2} brakes, left stick steers` : 'W drives, S brakes, A and D steer'}` : ''; if (say) { take.hidden = false; text(takeKey, sticks ? sticks.r1 : 'Q'); text(takeWhat, say); }
  }
  /** While nobody is after him: how plain he is to see and to hear, and which way those are who are about to make him out. */
  function drawHush(yaw, me, men) {
    const { watch, roused, keen } = squad() ?? {}, on = !!keen && !!watch && !roused && fight.player.alive && !fight.drive.on && men.some((m) => m.alive); hush.hidden = !on;
    if (on) { const { seen, loud } = watch.show; plain(Math.round(seen * 10) / 10); noisy(Math.round(loud * 10) / 10); hush.firstChild.classList.toggle('bad', seen > 0.65); hush.lastChild.classList.toggle('bad', loud > 0.65); }
    const list = keen && watch && fight.player.alive ? men.map((m) => ({ m, k: watch.hunch(m) })).filter((o) => o.k > 0.06).sort((a, b) => b.k - a.k) : [];
    eyes.forEach((e, i) => { const o = list[i]; if (!o) { if (e.was) { e.was = ''; e.node.style.opacity = 0; } return; } const p = o.m.inst.object.position, a = yaw - Math.atan2(p.x - me.x, p.z - me.z), now = `rotate(${a.toFixed(3)}rad)`; if (now !== e.was) e.node.style.transform = e.was = now; e.node.style.opacity = (0.45 + 0.55 * o.k).toFixed(2); e.node.style.setProperty('--k', o.k.toFixed(2)); e.node.className = o.k > 0.6 ? 'bad' : ''; });
  }
  const chart = (ground) => { if (ground && ground !== landOf) { land = survey(ground); landOf = ground; } };
  return {
    /** Draws the map of the ground they are on, so that it needn't be done as play begins. */ chart: () => chart(field()),
    /** How knocked about the visor is; see helmet.js. */
    visor(look) { rim.look = look; }, /** Draws the helmet's rim without the rest, for a menu. */ rim() { rim.draw(); helmet.style.transform = ''; },
    /** yaw, pitch: where he looks. first: through his eyes, so the helmet shows. through: how far he is into the sniper rifle's scope, 0 to 1. sticks: playing with a controller, and what it calls its buttons. */
    update(dt, { on, first, yaw, pitch, through = 0, sticks = false }) {
      scope.hidden = !through; helmet.classList.toggle('scoped', through > 0.5); box.hidden = !on; helmet.hidden = !(on && first); if (!on) return void (scope.hidden = true);
      const { player } = fight, { inst } = player; if (!inst) return void (box.hidden = helmet.hidden = true);
      const me = inst.object.position, men = squad()?.men ?? [], ground = field(), now = task(), { marks, left, most } = now;
      // The helmet lags a touch behind a turn of the head, and rocks with a hit
      if (was && dt > 0) { const k = 1 - Math.exp(-dt * 10); turn += (clamp(wrap(yaw - was[0]) / dt, -3, 3) - turn) * k; lift += (clamp((pitch - was[1]) / dt, -2, 2) - lift) * k; } was = [yaw, pitch];
      if (first) { rim.draw(); helmet.style.transform = `translate3d(${(-turn * 3.2).toFixed(2)}px, ${(-lift * 3.2 + inst.jarred * 7).toFixed(2)}px, 0)`; }
      if (through) {
        // The glass comes up to his eye, and slides about a little against it as he turns
        scope.style.opacity = clamp(through * 1.6).toFixed(3); scope.style.transform = `translate(-50%, -50%) translate(${(turn * 7).toFixed(2)}px, ${(lift * 7 + inst.jarred * 16).toFixed(2)}px) scale(${(0.62 + 0.38 * through).toFixed(4)})`; scope.classList.toggle('foe', fight.good); text(distance, fight.range === null ? '' : `${Math.round(fight.range)} m`);
      }
      const { offer } = fight; take.hidden = !offer; if (offer) { text(takeKey, sticks ? sticks.r1 : 'Q'); text(takeWhat, offer.over ? `Push the ${offer.over.name.toLowerCase()} back over` : offer.car ? `Drive the ${offer.car.name.toLowerCase()}` : offer.heavy ? `Man the ${NAMES[offer.heavy.kind].toLowerCase()}` : `Pick up the ${/^(Shot|Gren|Rock)/.test(NAMES[offer.id]) ? NAMES[offer.id].toLowerCase() : NAMES[offer.id]}`); }
      if (!offer && fight.charges.set && player.alive && !fight.crew.on && !fight.drive.on) { take.hidden = false; const ready = !sticks || fight.extra === 'blow'; text(takeKey, sticks ? (ready ? sticks.l2 : sticks.l1) : 'T'); text(takeWhat, !ready ? 'Pick the detonator' : `Set off the C4${fight.charges.set > 1 ? `, all ${fight.charges.set}` : ''}`); }
      drawLay(sticks, marks); if (fight.drive.on) drawDrive(sticks);
      chart(ground);
      const nearest = men.reduce((d, m) => (m.alive ? Math.min(d, Math.hypot(m.inst.object.position.x - me.x, m.inst.object.position.z - me.z)) : d), Infinity), to = clamp((nearest < Infinity ? nearest : marks.length ? Math.min(...marks.map((m) => Math.hypot(m.x - me.x, m.z - me.z))) : 40) * 1.7, 17, 78); const { crew } = fight, reach = crew.on && !crew.on.gun.auto ? Math.max(to, clamp(crew.land.distanceTo(me) * 1.18, 30, 122)) : to;
      range = lerp(range, reach, 1 - Math.exp(-dt * 1.2));
      if (Math.abs(wrap(yaw - drew)) > 0.0015 || (skip = !skip)) { drew = yaw; drawCompass(yaw, me, marks); drawMap(yaw, me, men, marks); } // every other frame is plenty, unless he is turning

      const up = player.alive ? player.shield / fight.most.shield : 0, well = Math.max(0, player.health) / fight.most.health;
      shield(up); health(well); vitals.classList.toggle('down', up <= 0); vitals.classList.toggle('hurt', well < 0.4); drawArms(inst, sticks);
      text(order, now.title); if (note.textContent !== now.line) { note.textContent = now.line; since = 0; } since += dt; note.classList.toggle('past', !!now.fades && since > NOTE); tally.setAttribute('aria-label', `${left} left`);
      tally.hidden = !most; while (tally.children.length < most) tally.append(document.createElement('i')); for (let i = 0; i < tally.children.length; i++) { const c = tally.children[i]; c.hidden = i >= most; c.classList.toggle('gone', i >= left); }
      cheer.style.opacity = now.cheer ? clamp((2.8 - now.cheer.age) / 0.5).toFixed(2) : 0; if (now.cheer) text(cheer, now.cheer.text);
      along.hidden = !(now.bar > 0); if (now.bar > 0) progress(now.bar);
      // A sign over each thing there is to do, until he is there
      if (!clear) measure(); while (signs.length < marks.length) { const sign = Object.assign(document.createElement('div'), { className: 'goal', innerHTML: '<b></b><output></output>' }); goals.append(sign); signs.push({ sign, far: sign.querySelector('output'), x: 0, y: 0, up: 0 }); }
      signs.forEach((s, i) => {
        const { sign, far } = s;
        const m = marks[i]; if (!m?.sign || through > 0.5) return void (sign.hidden = true); const d = Math.hypot(m.x - me.x, m.z - me.z); gate.set(m.x, (m.y ?? ground?.groundAt(m.x, m.z) ?? 0) + m.up, m.z);
        spot.copy(gate).applyMatrix4(camera.matrixWorldInverse); const ahead = spot.z < -1; spot.copy(gate).project(camera); sign.hidden = !ahead || d < m.near || Math.abs(spot.x) > 0.93 || Math.abs(spot.y) > 0.9; if (sign.hidden) return;
        s.x = ((spot.x + 1) / 2) * innerWidth; s.y = Math.max(((1 - spot.y) / 2) * innerHeight, clear); sign.style.transform = `translate(${s.x}px, ${s.y}px)`; text(far, m.label ? `${m.label} ${Math.round(d)} m` : `${Math.round(d)} m`);
      });
      // Where the words of two would lie across each other, those of the one farther up go above
      const shown = signs.filter((s) => !s.sign.hidden).sort((a, b) => b.y - a.y); shown.forEach((s, i) => {
        let top = s.y; for (let j = 0; j < i; j++) { const q = shown[j]; if (Math.abs(q.x - s.x) < (q.far.textContent.length + s.far.textContent.length) * LETTER + (s.up ? 12 : 4) && Math.abs(q.y - q.up - top) < LINE) { top = q.y - q.up - LINE; j = -1; } }
        const up = Math.round(s.y - top); if (up !== s.up) s.far.style.marginBottom = `${(s.up = up)}px`;
      });
      // Something he could climb: shown once he has stood at it a moment
      able = inst.gait.ledge && !inst.gait.climb && !through && !fight.crew.on && !fight.player.car && !fight.offer && player.alive ? able + dt : 0; const { dry } = fight, spent = dry.gun < 1.2 ? `${NAMES[fight.crew.on?.kind ?? inst.weapon] ?? 'Gun'} empty` : dry.bombs < 1.2 ? 'No grenades left' : dry.c4 < 1.2 ? 'No C4 left' : dry.mine < 1.2 ? (fight.packs.mine > 0 ? 'No place for a mine' : 'No mines left') : sticks && dry.pick < 1.2 ? PICKS[fight.extra] : ''; hint.hidden = !spent && able < 0.25; if (!hint.hidden) text(hint, spent || 'Jump to climb');
      drawHush(yaw, me, men); const { from, age } = fight.blow; struck.style.opacity = age < 1.1 ? (1 - age / 1.1).toFixed(2) : 0; if (age < 1.1) struck.style.transform = `rotate(${yaw - from}rad)`;
      // A live grenade of theirs near enough to hurt him: which way it is
      let live = null, close = DANGER; for (const g of fight.combat.grenades) { if (!g.fuse || g.by.side === 'player') continue; const d = Math.hypot(g.p.x - me.x, g.p.z - me.z); if (d < g.gun.radius + close) { live = g; close = d - g.gun.radius; } }
      frag.style.opacity = !live || !player.alive ? 0 : close < 0 ? 1 : 0.6; if (live) { const a = yaw - Math.atan2(live.p.x - me.x, live.p.z - me.z); frag.style.transform = `translate(${(Math.sin(a) * 124).toFixed(1)}px, ${(-Math.cos(a) * 124).toFixed(1)}px)`; }
    },
  };
}
