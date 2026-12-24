// What is on screen when nobody is being played: the first screen, what is to be done, the pause, and how it went. One list of things to pick on each, for the mouse, the keys and a controller alike.
import { TWISTS, roll, today } from './plan.js';
import { ARMOR, GIFTS, VISOR } from './records.js';
import { createOpener } from './opener.js';

const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (k in n) n[k] = v; else n.setAttribute(k, v); n.append(...kids.filter((k) => k !== null && k !== undefined && k !== false)); return n; };
const count = (n) => Math.round(n).toLocaleString('en-US'), clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const KEYS = [['Mouse', 'Aim, fire'], ['Right button', 'Steady aim, or the scope'], ['Arrows or WASD', 'Move'], ['Shift', 'Run'], ['Space', 'Jump, climb'], ['E', 'Hit with your gun'], ['G', 'Grenade'], ['Q', 'Change guns, or pick one up'], ['1 to 3', 'Pick a gun'], ['V', 'First or third person'], ['M', 'Sound'], ['Esc', 'Pause']];
const STICKS = [['Right stick', 'Aim'], ['R2', 'Fire'], ['Click right stick', 'Steady aim, or the scope'], ['Left stick', 'Move'], ['Y', 'Run. Or click the left stick'], ['B', 'Jump, climb'], ['A', 'Hit with your gun'], ['L2', 'Grenade'], ['L1 and R1', 'Change guns, or pick one up'], ['D-pad', 'Pick a gun'], ['Start', 'Pause']];

/** on: { play(order), start(), resume(), home(), again(same), look() }. games: the maps there are. */
export function createScreens({ box, games, records, sound, on }) {
  const back = [0, 1].map(() => el('div', { className: 'backdrop' })), shade = el('div', { className: 'shade' }), page = el('div', { className: 'page' }); box.append(...back, shade, page);
  let now = 'home', sticks = false, front = 0, shown = '', leave = null, rampant = games[0].id, bar = null, go = null, at = null, opener = null;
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
    b.step = step; if (step) b.querySelector('.less').onclick = (e) => { e.stopPropagation(); step(-1); }, b.querySelector('.more').onclick = (e) => { e.stopPropagation(); step(1); }; b.say = (t) => { b.querySelector('.note span, .note').textContent = t; }; return b;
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
    sticks(yes) { sticks = yes; if (at) at(); }, hide() { box.hidden = true; document.activeElement?.blur?.(); }, volume() { if (now === 'home' || now === 'pause') at?.(); },
    fail(text) { page.append(el('p', { className: 'fault', textContent: text })); },

    // ── The opener, and then the first screen ─────────────────────────────
    open() { show('open', 'open'); scenery('ridge'); opener = createOpener(box, () => { api.home(); page.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 800, easing: 'ease-out' }); }); if (!opener) api.home(); },
    // ── The first screen ──────────────────────────────────────────────────
    home() {
      at = null; leave = null; const day = today(games), { all } = records, open = records.dares >= GIFTS[0].at, about = el('div', { className: 'about' });
      const tell = (map, extra) => { scenery(map.id); const best = all.best[map.id]; about.replaceChildren(el('p', { className: 'lead', textContent: extra ?? map.about }), ...(extra ? [] : [el('p', { className: 'best', textContent: best ? `Best ${count(best.score)}, in ${clock(best.time)}` : 'Not done yet' }), dares(map)])); };
      const rows = games.map((map) => { const b = item(map.name, () => begin({ map: map.id, kind: 'goal' }), { note: all.best[map.id] ? count(all.best[map.id].score) : '', className: 'map' }); b.tell = () => tell(map); return b; });
      const place = games.find((g) => g.id === day.map), dayRow = item('Today’s run', () => begin({ map: day.map, kind: 'goal', seed: day.seed, twist: day.twist, daily: day.day }), { note: all.daily?.day === day.day ? count(all.daily.score) : place.name });
      dayRow.tell = () => tell(place, `${place.name}, ${TWISTS[day.twist].name.toLowerCase()}. The same layout for everybody, all day.`);
      const wreck = () => games.find((g) => g.id === rampant), rampRow = item('Rampage', () => begin({ map: rampant, kind: 'rampage' }), { note: open ? wreck().name : 'Do a dare to open it', off: !open, step: open ? (n) => { const i = games.findIndex((g) => g.id === rampant); rampant = games[(i + n + games.length) % games.length].id; rampRow.say(wreck().name); rampRow.tell(); } : null });
      rampRow.tell = () => { const was = all.rampage[rampant]; tell(wreck(), `A launcher, all the grenades you like, and 90 seconds to wreck it.${was ? ` Best ${count(was.score)}.` : ''}`); };
      show('home', 'home', el('div', { className: 'column' }, el('h1', { textContent: 'Kontakt' }), el('nav', { ariaLabel: 'Maps' }, ...rows), el('nav', { ariaLabel: 'More', className: 'small' }, dayRow, rampRow), el('nav', { ariaLabel: 'Kit', className: 'small kit' }, ...kit())), about); at = null;
      const last = rows[Math.max(0, games.findIndex((g) => g.id === all.last))]; focus(last);
    },
    // ── What is to be done, while it is got ready ─────────────────────────
    brief({ place, plan, order }) {
      if (now !== 'brief' || !plan) scenery(place.id); leave = on.home; at = () => api.brief({ place, plan, order }); const was = go && now === 'brief' ? go.disabled : true, wild = order.kind === 'rampage', odd = plan?.twist && TWISTS[plan.twist];
      go = item('Loading', () => on.start(), { off: true, className: 'main' }); bar = el('div', { className: 'load' }, el('i'));
      show('brief', 'brief', el('div', { className: 'column' }, el('h1', { textContent: place.name }), el('p', { className: 'lead', textContent: wild ? `Ninety seconds. Wreck everything.` : place.brief }),
        el('dl', {}, ...(plan ? [...(odd ? [['This time', `${odd.name}. ${odd.about}`]] : []), ['You come from', plan.start.from], ['Layout', `No. ${plan.seed}`]] : []).flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })])), wild ? null : dares(place), el('nav', {}, go, plan && !order.daily ? item('Another layout', () => on.again(false), { className: 'other', off: true }) : null, item('Back', on.home)), bar), el('div', { className: 'keys' }, keys())); if (!was) api.ready();
    },
    progress(k) { if (bar) bar.firstChild.style.transform = `scaleX(${k})`; },
    ready() { if (now !== 'brief') return; go.disabled = false; go.querySelector('.name').textContent = 'Start'; const other = page.querySelector('.other'); if (other) other.disabled = false; bar.classList.add('done'); box.classList.add('live'); focus(go); },
    // ── Pause ─────────────────────────────────────────────────────────────
    pause({ place, order }) {
      leave = on.resume; at = () => api.pause({ place, order }); show('pause', 'pause', el('div', { className: 'column' }, el('h1', { textContent: 'Paused' }), el('nav', {}, item('Carry on', on.resume, { className: 'main' }), item('Start over', () => on.again(true)), item('Leave', on.home), volume())), el('div', { className: 'keys' }, keys())); focus(items()[0]);
    },
    // ── How it went ───────────────────────────────────────────────────────
    over({ place, order, why, sum, news }) {
      leave = on.home; at = null; const wild = order.kind === 'rampage', rows = [...(sum.clock ? [['Time', sum.clock]] : []), ['Raiders down', `${sum.down}`], ...(wild ? [] : [['Shots', `${sum.shots}`]])], best = (wild ? records.all.rampage : records.all.best)[order.map];
      show('over', `over ${sum.won ? 'won' : 'lost'}`, el('div', { className: 'column' }, el('h1', { textContent: why }), el('p', { className: 'score' }, el('b', { textContent: count(sum.score) }), el('span', { textContent: news.best ? 'Your best yet' : best ? `Best ${count(best.score)}` : '' })),
        el('dl', {}, ...rows.flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })]), el('dt', { textContent: 'Damage' }), el('dd', { textContent: sum.damage })), ...news.gifts.map((g) => el('p', { className: 'gift', textContent: `Opened: ${g.name}` })),
        el('nav', {}, item('Again', () => on.again(false), { className: 'main', note: 'new layout' }), item('Same layout', () => on.again(true), { note: `No. ${order.seed}` }), item('Pick a map', on.home))),
      el('div', { className: 'tally' }, ...(sum.style.length ? [el('h2', { textContent: 'Style' }), el('ul', {}, ...sum.style.slice(0, 7).map(([name, n, worth]) => el('li', {}, el('span', { textContent: n > 1 ? `${name}, ${n} times` : name }), el('b', { textContent: `+${count(worth)}` }))))] : []), wild ? null : el('h2', { textContent: 'Dares' }), wild ? null : dares(place, news.dares))); focus(items()[0]);
    },
  };
  function begin(order) { records.set('last', order.map); on.play({ seed: roll(), twist: null, daily: null, ...order }); }
  const dares = (map, fresh = []) => el('ul', { className: 'dares' }, ...map.dares.map(([text, id]) => el('li', { className: `${records.has(map.id, id) ? 'done' : ''} ${fresh.includes(id) ? 'fresh' : ''}`, textContent: text })));
  const keys = () => el('dl', {}, ...(sticks ? STICKS : KEYS).flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })]));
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
