// The asset catalog. Add a model here and it appears in the workshop.
// An asset is { id, name, category, blurb, length, params, create(values, ctx) }
// and create() returns { object, set?(key, value), update?(dt, time) }.
import { CHARACTERS } from './characters.js';
import { WEAPONS } from './weapons.js';
import { FIELD, BOULDER } from './field.js';
import { SURFACE_SHOWS, PIECE } from './surfaces.js';
import { BUSH } from './bushes.js';

export const ASSETS = [...CHARACTERS, ...WEAPONS, FIELD, ...SURFACE_SHOWS, BUSH, BOULDER, PIECE];
export const defaults = (asset) => Object.fromEntries(asset.params.map((p) => [p.key, p.default]));
