// What each gun takes after. A new one is held, slung and lies in the hand as the one it is most like, unless a table has something of its own for it.
export const LIKE = { makarov: 'handgun', mk14: 'rifle', m249: 'rifle', ak: 'rifle', rpk: 'rifle', svd: 'sniper' };
export const like = (id) => LIKE[id] ?? id;
/** What a table says of this gun, or else of the one it is like. */
export const own = (table, id) => table[id] ?? table[LIKE[id]];
/** Held in two fists in front of him, and hung at his thigh. */
export const short = (id) => like(id) === 'handgun';
/** It has a scope, and whoever carries it shoots from far off. */
export const scoped = (id) => like(id) === 'sniper';
/**
 * The raiders' own guns, which are Russian: what a plan calls a handgun is for most of them a rifle, for some only a pistol, and now and then a machine gun; and their snipers have an SVD.
 * m: the raider, as in a plan. i: his number, so that they come out mixed, and the same way every time.
 */
export function issued(m, i) { if (m.weapon === 'sniper') m.weapon = 'svd'; else if (m.weapon === 'handgun') m.weapon = m.officer || m.seat === 'driver' || m.seat === 'gunner' || m.tag === 'bounty' || i % 3 === 1 ? 'makarov' : i % 9 === 5 ? 'rpk' : 'ak'; return m; }
