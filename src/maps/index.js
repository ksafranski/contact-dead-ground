// Every map there is, by id, from the one that takes most patience to the one that takes none.
import { range } from './range.js';
import { ridge } from './ridge.js';
import { crossing } from './crossing.js';
import { lights } from './lights.js';
import { longshot } from './longshot.js';
import { battery } from './battery.js';
import { hardroad } from './hardroad.js';
import { convoy } from './convoy.js';
import { biggun } from './biggun.js';
import { freefire } from './freefire.js';

export const PLACES = Object.fromEntries([range, longshot, battery, lights, ridge, crossing, hardroad, convoy, biggun, freefire].map((p) => [p.id, p]));
