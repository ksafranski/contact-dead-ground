// The asset catalog. Add a model here and it appears in the workshop.
// An asset is { id, name, category, blurb, length, params, create(values, ctx) }
// and create() returns { object, set?(key, value), update?(dt, time) }.
import { CHARACTERS } from './characters.js';
import { WEAPONS } from './weapons.js';
import { FIELD, BOULDER } from './field.js';

export const ASSETS = [...CHARACTERS, ...WEAPONS, FIELD, BOULDER];
export const defaults = (asset) => Object.fromEntries(asset.params.map((p) => [p.key, p.default]));
