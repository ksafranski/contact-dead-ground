// Every map there is, by id.
import { range } from './range.js';
import { ridge } from './ridge.js';
import { crossing } from './crossing.js';
import { lights } from './lights.js';

export const PLACES = Object.fromEntries([range, ridge, crossing, lights].map((p) => [p.id, p]));
