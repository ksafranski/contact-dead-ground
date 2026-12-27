// What is on screen when nobody is being played: the first screen, what is to be done, the pause, and how it went. One list of things to pick on each, for the mouse, the keys and a controller alike.
import { LEAST, MOST, ORDER, anyMaps, inOrder, minutes, recipeOf, whens } from './build.js';
import { feltIn, packed } from './campaign.js';
import { TWISTS, roll } from './plan.js';
import { ARMOR, GIFTS, VISOR } from './records.js';
import { createOpener } from './opener.js';
import { labels } from '../play/gamepad.js';
import { NAMES } from '../play/hud.js';

const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (k in n) n[k] = v; else n.setAttribute(k, v); n.append(...kids.filter((k) => k !== null && k !== undefined && k !== false)); return n; };
const count = (n) => Math.round(n).toLocaleString('en-US'), clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const KEYS = [['Mouse', 'Aim, fire'], ['Right button', 'Steady aim, or the scope'], ['Arrows or WASD', 'Move'], ['Shift', 'Run'], ['Space', 'Jump, climb'], ['C', 'Crouch, or stand up'], ['E', 'Hit with your gun'], ['G', 'Grenade'], ['X', 'Toss C4'], ['T', 'Set off the C4'], ['B', 'Lay a mine'], ['Q', 'Change guns, pick one up, man a big one, or get into a jeep'], ['1 to 3', 'Pick a gun'], ['V', 'First or third person'], ['M', 'Sound'], ['Esc', 'Pause']];

/** on: { play(order), start(), resume(), home(), again(same), look(), tell(id, fresh) (on with a campaign, or from its beginning) }. games: the maps there are. tales(): the campaigns there are just now, his own among them. */
export function createScreens({ box, games, tales, records, sound, on }) {
  const back = [0, 1].map(() => el('div', { className: 'backdrop' })), shade = el('div', { className: 'shade' }), page = el('div', { className: 'page' }); box.append(...back, shade, page);
  let from = null, now = 'home', sticks = false, front = 0, draft = null, shown = '', leave = null, bar = null, go = null, at = null, opener = null;
  const picture = (id) => `${import.meta.env?.BASE_URL ?? '/'}maps/${id}.jpg`; for (const g of games) new Image().src = picture(g.id);
  /** The picture behind it all, one fading into the next. */
  function scenery(id) { if (id === shown) return; shown = id; front ^= 1; back[front].style.backgroundImage = `url(${picture(id)})`; back[front].classList.add('on'); back[front ^ 1].classList.remove('on'); }

  // ── Things to pick ──────────────────────────────────────────────────────
  const items = () => [...page.querySelectorAll('button:not(:disabled)')];
  let here = null; // the one it is on
  const focus = (b) => { if (!b) return; here?.classList.remove('on'); here = b; b.classList.add('on'); b.focus({ preventScroll: true }); b.tell?.(); };
  /** One thing to pick. step(n): left and right change it. note: what stands beside its name. */
  function item(name, pick, { note = null, step = null, off = false, className = '' } = {}) {
    const b = el('button', { type: 'button', className: `item ${className}`, disabled: off, onclick: () => (step && !pick ? step(1) : pick?.()), onmouseenter: () => !b.disabled && b !== here && focus(b), onfocus: () => b !== here && focus(b) }, el('span', { className: 'name', textContent: name }), step ? el('span', { className: 'note step' }, el('i', { className: 'less' }), el('span', { textContent: note }), el('i', { className: 'more' })) : note && el('span', { className: 'note', textContent: note }));
    b.step = step; if (step) b.querySelector('.less').onclick = (e) => { e.stopPropagation(); step(-1); }, b.querySelector('.more').onclick = (e) => { e.stopPropagation(); step(1); }; b.say = (t) => { (b.querySelector('.note span') ?? b.querySelector('.note')).textContent = t; }; return b;
  }
  function show(name, sort, ...kids) { opener?.close(); opener = null; now = name; box.hidden = false; box.className = sort; page.replaceChildren(...kids); page.scrollTop = 0; }
  const api = {
    /** Up and down go through the list, left and right change the one it is on or cross to the next column. */
    move(x, y) {
      const all = items(); if (!all.includes(here)) return focus(all[0]); if (x && here.step) return here.step(x);
      const a = here.getBoundingClientRect(), mid = (r) => [r.left + r.width / 2, r.top + r.height / 2], [ax, ay] = mid(a); let best = null, least = Infinity;
      for (const b of all) { if (b === here) continue; const [bx, by] = mid(b.getBoundingClientRect()), dx = bx - ax, dy = by - ay, ahead = x ? dx * x : dy * y, off = x ? Math.abs(dy) : Math.abs(b.getBoundingClientRect().left - a.left); if (ahead < 6) continue; const d = ahead + off * 2.2; if (d < least) { least = d; best = b; } } if (best) focus(best);
    },
    pick() { if (opener) return opener.finish(); if (items().includes(here)) here.click(); else focus(items()[0]); }, back() { if (opener) return opener.finish(); leave?.(); },
    /** Start on a controller: out of the pause, or on with whatever is to be started. */
    start() { if (now === 'pause') leave(); else if (now === 'brief') { if (!go.disabled) go.click(); } else api.pick(); },
    /** names: what the controller calls its buttons, or false. */
    sticks(names) { sticks = names; if (at) at(); }, hide() { box.hidden = true; document.activeElement?.blur?.(); }, volume() { if (now === 'pause') at?.(); else if (now === 'home') api.front(from); },
    fail(text) { page.append(el('p', { className: 'fault', textContent: text })); },

    // ── The opener, and then the first screen ─────────────────────────────
    open() { show('open', 'open'); scenery('ridge'); opener = createOpener(box, () => { api.home(); page.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 800, easing: 'ease-out' }); }); if (!opener) api.home(); },
    // ── The first screen, and what is behind each thing on it ─────────────
    /** Back to where he picked what he has just left: the maps, a campaign, or the first screen. */
    home() { if (from === 'maps') return api.maps(); if (from && from !== 'build') return api.tale(from); api.front(); },
    front(on = null) {
      from = at = leave = null; const { all } = records, about = el('div', { className: 'about' }), list = tales(), tell = (b, id, ...kids) => { b.tell = () => { scenery(id); about.replaceChildren(...kids.filter(Boolean)); }; return b; };
      const rows = list.map((t) => { const now = records.taleOf(t.id), told = all.told[t.id]; return tell(item(t.name, () => api.tale(t.id), { note: now ? `Leg ${now.n + 1} of ${t.legs.length}` : t.own ? 'Your own' : 'Campaign', className: 'map' }), t.legs[now?.n ?? 0].map, el('p', { className: 'lead', textContent: t.about }), el('p', { className: 'best', textContent: now ? `${now.n ? `${t.legs[now.n - 1].name} is behind you. ` : ''}Next: ${t.legs[now.n].name}` : told ? `Best ${count(told.score)}, in ${clock(told.time)}` : 'Not done yet' })); });
      const build = tell(item('Build your own', () => api.build(), { note: 'Campaign', className: 'map' }), 'crossing', el('p', { className: 'lead', textContent: 'Pick a few maps, and they become one story, with a commander to finish at the end of it.' }));
      const single = tell(item('Single maps', () => api.maps(), { note: `${games.length} maps`, className: 'map' }), all.last ?? games[0].id, el('p', { className: 'lead', textContent: 'One map, a few minutes, and a new layout every time.' }), el('p', { className: 'best', textContent: `${games.filter((g) => all.best[g.id]).length} of ${games.length} done` }));
      show('home', 'home', el('div', { className: 'column' }, el('h1', { textContent: 'Kontakt' }), el('nav', { ariaLabel: 'Play' }, ...rows, build, single), el('nav', { ariaLabel: 'Kit', className: 'small kit' }, ...kit())), about); focus(on === 'maps' ? single : on === 'build' ? build : rows[Math.max(0, list.findIndex((t) => t.id === on))]);
    },
    maps() {
      from = 'maps'; at = null; leave = () => api.front('maps'); const { all } = records, about = el('div', { className: 'about' });
      const tell = (map) => { scenery(map.id); const best = all.best[map.id]; about.replaceChildren(el('p', { className: 'lead', textContent: map.about }), el('p', { className: 'best', textContent: best ? `Best ${count(best.score)}, in ${clock(best.time)}` : 'Not done yet' }), dares(map)); };
      const rows = games.map((map) => { const b = item(map.name, () => begin({ map: map.id }), { note: map.sort, className: 'map' }); b.tell = () => tell(map); return b; });
      show('maps', 'home', el('div', { className: 'column' }, el('h1', { textContent: 'Single maps' }), el('nav', { ariaLabel: 'Maps' }, ...rows), el('nav', { className: 'small' }, item('Back', leave))), about); focus(rows[Math.max(0, games.findIndex((g) => g.id === all.last))]);
    },
    /** A campaign: its legs, how far he is, and what he has done that will be felt. */
    tale(id) {
      from = id; at = null; leave = () => api.front(id); const t = tales().find((o) => o.id === id), now = records.taleOf(id), told = records.all.told[id], n = now?.n ?? 0; scenery(t.legs[n].map); let sure = false;
      const again = now && item('Start from the beginning', () => { if (!sure) { sure = true; return again.say('Sure? This leg will be lost'); } on.tell(id, true); }, { note: ' ' });
      show('tale', 'home', el('div', { className: 'column' }, el('h1', { textContent: t.name }), el('p', { className: 'lead', textContent: t.about }), el('nav', {}, item(now ? 'Carry on' : 'Begin', () => on.tell(id), { className: 'main', note: t.legs[n].name }), again, t.own && item('Build another', () => api.build()), item('Back', leave)), told && el('p', { className: 'best', textContent: `Best ${count(told.score)}, in ${clock(told.time)}` })),
        el('div', { className: 'about' }, el('ol', { className: 'legs' }, ...t.legs.map((l, i) => el('li', { className: i < n ? 'done' : i === n ? 'next' : '' }, el('b', { textContent: l.name }), el('span', { textContent: l.when }), i < n && l.marks.length ? asks(l, now.marks) : null))))); focus(items()[0]);
    },
    /** Where he puts one together himself: which maps, and in what order. Until he moves one, they are kept in the order that makes most sense. */
    build() {
      from = 'build'; at = null; leave = () => api.front('build'); if (!draft) { const maps = records.all.own?.maps.filter((id) => ORDER.includes(id)) ?? []; draft = { maps, moved: `${maps}` !== `${inOrder(maps)}` }; } const byId = Object.fromEntries(games.map((g) => [g.id, g])), about = el('div', { className: 'about' }), held = records.taleOf('own') && tales().find((t) => t.id === 'own'); let on = null, sure = false;
      const pickOut = (id) => { const { maps } = draft, i = maps.indexOf(id); if (i >= 0) maps.splice(i, 1); else if (maps.length < MOST) { maps.push(id); if (!draft.moved) draft.maps = inOrder(maps); } if (!draft.maps.length) draft.moved = false; tidy(); };
      const move = (id, n) => { const { maps } = draft, i = maps.indexOf(id), j = i + n; if (i < 0 || !maps[j]) return; [maps[i], maps[j]] = [maps[j], maps[i]]; draft.moved = true; tidy(); };
      const rows = ORDER.map((id) => { const b = item(byId[id].name, () => pickOut(id), { note: ' ', step: (n) => move(id, n), className: 'map pick' }); b.id_ = id; b.tell = () => { on = id; panel(); }; return b; });
      const any = item('Surprise me', () => { draft = { maps: anyMaps(), moved: false }; tidy(); focus(done); }), done = item('Put it together', () => { if (held && !sure) { sure = true; return done.say(`Sure? ${held.name} will be lost`); } records.make(recipeOf(draft.maps)); draft = null; api.tale('own'); }, { note: ' ' });
      /** What he has so far, with the hours they come at, and about the one he is on. */
      function panel() {
        const { maps } = draft, hours = whens(maps), g = byId[on]; if (g) scenery(on);
        about.replaceChildren(...[g && el('p', { className: 'lead', textContent: g.about }), g && el('p', { className: 'best', textContent: `${g.sort}, about ${minutes([on])} minutes` }), maps.length ? el('ol', { className: 'legs' }, ...maps.map((id, i) => el('li', { className: id === on ? 'next' : 'done' }, el('b', { textContent: `${i + 1}. ${byId[id].name}` }), el('span', { textContent: hours[i] })))) : null].filter(Boolean));
      }
      function tidy() {
        const { maps } = draft, n = maps.length; sure = false; for (const b of rows) { const i = maps.indexOf(b.id_); b.classList.toggle('in', i >= 0); b.setAttribute('aria-pressed', i >= 0); b.say(i >= 0 ? `${i + 1}` : byId[b.id_].sort); }
        done.disabled = n < LEAST; done.say(n < LEAST ? `${LEAST - n} more to pick` : n === MOST ? `${n} maps, and no more. About ${minutes(maps)} minutes` : `${n} maps, about ${minutes(maps)} minutes`); panel();
      }
      show('build', 'home', el('div', { className: 'column' }, el('h1', { textContent: 'Build your own' }), el('p', { textContent: 'Pick three to six. Left and right move one.' }), el('nav', { ariaLabel: 'Maps' }, ...rows), el('nav', { className: 'small' }, done, any, item('Back', leave))), about); tidy(); focus(rows[0]);
    },
    // ── What is to be done, while it is got ready ─────────────────────────
    brief({ place, plan, order }) {
      if (now !== 'brief' || !plan) scenery(place.id); leave = on.home; const t = tales().find((o) => o.id === order.tale), so = t && records.taleOf(t.id), leg = t?.legs[so.n]; at = () => api.brief({ place, plan, order }); const was = go && now === 'brief' ? go.disabled : true, odd = plan?.twist && TWISTS[plan.twist];
      go = item('Loading', () => on.start(), { off: true, className: 'main' }); bar = el('div', { className: 'load' }, el('i'));
      show('brief', 'brief', leg ? el('div', { className: 'column' }, el('p', { className: 'best', textContent: `${t.name}, leg ${so.n + 1} of ${t.legs.length}. ${leg.when}` }), el('h1', { textContent: leg.name }), el('p', { className: 'lead', textContent: leg.lead }), told(feltIn(t, so)),
        leg.marks.length ? el('div', {}, el('h2', { textContent: 'It will matter later' }), asks(leg)) : null, so.carry && el('dl', {}, el('dt', { textContent: 'You carry' }), el('dd', { textContent: load(packed(leg, so)) })), el('nav', {}, go, item('Back', on.home)), bar) : el('div', { className: 'column' }, el('h1', { textContent: place.name }), el('p', { className: 'lead', textContent: place.brief }),
        el('dl', {}, ...(plan ? [...(odd ? [['This time', `${odd.name}. ${odd.about}`]] : []), ['You come from', plan.start.from], ['Layout', `No. ${plan.seed}`]] : []).flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })])), dares(place), el('nav', {}, go, plan ? item('Another layout', () => on.again(false), { className: 'other', off: true }) : null, item('Back', on.home)), bar), el('div', { className: 'keys' }, keys())); if (!was) api.ready();
    },
    progress(k) { if (bar) bar.firstChild.style.transform = `scaleX(${k})`; },
    ready() { if (now !== 'brief') return; go.disabled = false; go.querySelector('.name').textContent = 'Start'; const other = page.querySelector('.other'); if (other) other.disabled = false; bar.classList.add('done'); box.classList.add('live'); focus(go); },
    // ── Pause ─────────────────────────────────────────────────────────────
    pause({ place, order }) {
      leave = on.resume; at = () => api.pause({ place, order }); show('pause', 'pause', el('div', { className: 'column' }, el('h1', { textContent: 'Paused' }), el('nav', {}, item('Carry on', on.resume, { className: 'main' }), item('Start over', () => on.again(true)), item('Leave', on.home), volume())), el('div', { className: 'keys' }, keys())); focus(items()[0]);
    },
    // ── How it went ───────────────────────────────────────────────────────
    over({ place, order, why, sum, news }) {
      leave = on.home; at = null; const rows = [['Time', sum.clock], ['Raiders down', `${sum.down}`], ['Shots', `${sum.shots}`]], best = records.all.best[order.map];
      show('over', `over ${sum.won ? 'won' : 'lost'}`, el('div', { className: 'column' }, el('h1', { textContent: why }), el('p', { className: 'score' }, el('b', { textContent: count(sum.score) }), el('span', { textContent: news.best ? 'Your best yet' : best ? `Best ${count(best.score)}` : '' })),
        el('dl', {}, ...rows.flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })]), el('dt', { textContent: 'Damage' }), el('dd', { textContent: sum.damage })), ...news.gifts.map((g) => el('p', { className: 'gift', textContent: `Opened: ${g.name}` })),
        el('nav', {}, item('Again', () => on.again(false), { className: 'main', note: 'new layout' }), item('Same layout', () => on.again(true), { note: `No. ${order.seed}` }), item('Pick a map', on.home))),
      el('div', { className: 'tally' }, ...(sum.style.length ? [el('h2', { textContent: 'Style' }), el('ul', {}, ...sum.style.slice(0, 7).map(([name, n, worth]) => el('li', {}, el('span', { textContent: n > 1 ? `${name}, ${n} times` : name }), el('b', { textContent: `+${count(worth)}` }))))] : []), el('h2', { textContent: 'Dares' }), dares(place, news.dares))); focus(items()[0]);
    },
    /** How a leg went, and what it will be to the next; or, after the last of them, how it all went. was, now: the campaign before and after it. */
    leg({ tale: t, was, now: so, last, best, why, sum, news }) {
      const leg = t.legs[was.n], next = t.legs[so.n]; leave = on.home; at = null; const rows = last ? [['In all', clock(so.time)], ['Went down', so.falls === 1 ? 'Once' : so.falls ? `${so.falls} times` : 'Never']] : [['Time', sum.clock], ['Raiders down', `${sum.down}`], ['Shots', `${sum.shots}`], ...(sum.won ? [['You carry', load(packed(next ?? leg, so))]] : [])];
      show('over', `over ${sum.won ? 'won' : 'lost'}`, el('div', { className: 'column' }, el('p', { className: 'best', textContent: last ? t.name : `${t.name}, leg ${was.n + 1} of ${t.legs.length}: ${leg.name}` }), el('h1', { textContent: last ? t.end : why }), last && el('p', { className: 'lead', textContent: t.close }),
        sum.won ? el('p', { className: 'score' }, el('b', { textContent: count(so.score) }), el('span', { textContent: last ? (best ? 'Your best yet' : `Best ${count(records.all.told[t.id].score)}`) : `+${count(sum.score)}` })) : el('p', { className: 'lead', textContent: 'You start this leg again, with what you had then.' }), el('dl', {}, ...rows.flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })])), ...news.gifts.map((g) => el('p', { className: 'gift', textContent: `Opened: ${g.name}` })),
        el('nav', {}, ...(last ? [item('Done', on.home, { className: 'main' })] : [item(sum.won ? `On to ${next.name[0].toLowerCase()}${next.name.slice(1)}` : 'Try again', () => on.tell(t.id), { className: 'main' }), item('Leave it for now', on.home, { note: 'Your progress is kept' })]))),
      el('div', { className: 'tally' }, ...(last ? t.legs.filter((l) => l.marks.length).flatMap((l) => [el('h2', { textContent: l.name }), asks(l, so.marks)]) : [sum.won && leg.marks.length && el('h2', { textContent: 'It will matter later' }), sum.won && leg.marks.length && asks(leg, so.marks), ...(sum.style.length ? [el('h2', { textContent: 'Style' }), el('ul', {}, ...sum.style.slice(0, 7).map(([name, n, worth]) => el('li', {}, el('span', { textContent: n > 1 ? `${name}, ${n} times` : name }), el('b', { textContent: `+${count(worth)}` }))))] : [])].filter(Boolean)))); focus(items()[0]);
    },
  };
  /** What can be done in a leg that is felt later, ticked off where it has been. */
  const asks = (leg, has = {}) => el('ul', { className: 'dares' }, ...leg.marks.map((m) => el('li', { className: has[m.id] ? 'done' : '', textContent: m.ask })));
  /** What came of the legs before. */
  const told = (list) => (list.length ? el('ul', { className: 'felt' }, ...list.map(([good, text]) => el('li', { className: good ? 'good' : 'bad', textContent: text }))) : null);
  const load = ({ kit, rounds, bombs }) => [...kit.map((id) => `${NAMES[id]} ${rounds[id]}`), `${bombs} grenade${bombs === 1 ? '' : 's'}`].join(', ');
  function begin(order) { records.set('last', order.map); on.play({ seed: roll(), twist: null, ...order }); }
  const dares = (map, fresh = []) => el('ul', { className: 'dares' }, ...map.dares.map(([text, id]) => el('li', { className: `${records.has(map.id, id) ? 'done' : ''} ${fresh.includes(id) ? 'fresh' : ''}`, textContent: text })));
  const keys = () => el('dl', {}, ...(sticks ? labels(sticks, { start: 'Pause', select: 'First or third person', down: 'First or third person' }) : KEYS).flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })]));
  const volume = () => { const b = item('Sound', null, { note: `${Math.round(sound.volume * 100)}`, step: (n) => { sound.volume = Math.round(Math.min(1, Math.max(0, sound.volume + n * 0.1)) * 10) / 10; records.set('volume', sound.volume); b.say(`${Math.round(sound.volume * 100)}`); sound.play('pistol', null, { vol: 0.4 }); } }); return b; };
  /** What he wears: whatever has been opened so far. */
  function kit() {
    const pickOf = (key, name, all, first) => { const have = Object.keys(all).filter((id) => id === first || GIFTS.some((g) => g.id === id && g.at <= records.dares)), b = item(name, null, { note: all[records.all[key]].name, step: (n) => { const i = have.indexOf(records.all[key]); records.set(key, have[(i + n + have.length) % have.length]); b.say(all[records.all[key]].name); on.look(); } }); const next = GIFTS.find((g) => g.at > records.dares && g.kind === key); if (have.length < 2) { b.disabled = true; b.querySelector('.note').textContent = `${next.at} dares for more`; } return b; };
    return [pickOf('armor', 'Armor', ARMOR, 'olive'), pickOf('visor', 'Visor', VISOR, 'worn'), volume()];
  }
  // The arrow keys go about the list; Enter and Space pick, as for any button
  addEventListener('keydown', (e) => {
    if (box.hidden || e.metaKey || e.ctrlKey || e.altKey) return; const way = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] }[e.key]; if (way) { e.preventDefault(); api.move(...way); } if (e.key === 'Escape' && !e.repeat) { if (now !== 'pause') api.back(); }
  });
  return api;
}
