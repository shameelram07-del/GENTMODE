import { planOutfit, planDays, packList, signature, isNeutral } from './engine.js';
import { WARDROBE } from './wardrobe.js';
import { closet, cleanCloset } from './closet.js';
import { editor } from './editor.js';
import { sampleWeather } from './sample-weather.js';
import { findPlace, fetchForecast, windowWeather } from './weather.js';

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const d0 = new Date(), start = `${d0.getFullYear()}-${String(d0.getMonth() + 1).padStart(2, '0')}-${String(d0.getDate()).padStart(2, '0')}`;
const work = { office: [8, 17], gym: [17.5, 19], casual: [19, 22] }, free = { casual: [10, 22] };
const schedule = { 0: free, 1: work, 2: work, 3: work, 4: work, 5: work, 6: { gym: [9, 10.5], casual: [11, 22] } };
const index = (iso) => Math.round((Date.parse(iso) - Date.parse(start)) / 864e5);
// Kept on this device only. Private browsing can refuse storage; the app then just forgets.
const store = {
  get(k, or) { try { return JSON.parse(localStorage.getItem(`gentmode.${k}`)) ?? or; } catch { return or; } },
  set(k, v) { try { localStorage.setItem(`gentmode.${k}`, JSON.stringify(v)); return true; } catch { return false; } },
};
let changes = cleanCloset(store.get('closet', null)), items = closet(WARDROBE, changes);
let place = store.get('place', null), hours = null, failed = false, days;
const looks = Object.fromEntries(Object.entries(store.get('looks', {})).filter(([k]) => k.slice(0, 10) >= start)); // { 'date|mode': { slot: id } }
function weatherFor(iso, from, to) {
  if (!hours) return sampleWeather(index(iso), from, to);
  const w = windowWeather(hours, iso, from, to);
  w.wetFrom = null;
  for (let h = Math.ceil(to) - 1; h >= from; h--) if (hours[`${iso}T${String(h).padStart(2, '0')}`]?.rainChance >= 45) w.wetFrom = h;
  return w;
}
function plan() {
  days = planDays(items, { start, days: 7, schedule, weatherFor }).days;
  for (const d of days) for (const f of d.fits) {
    const own = looks[`${d.date}|${f.mode}`];
    const lost = own && ['top', 'bottom', 'shoes'].some((s) => !items.some((i) => i.id === own[s]));
    if (own && !lost) f.slots = Object.fromEntries(Object.entries(own).map(([s, id]) => [s, items.find((i) => i.id === id) ?? null]));
    f.own = !!own && !lost;
  }
}
plan();
function keep() {
  const f = fit(), date = days[state.day].date;
  f.slots = { ...state.slots }; f.own = true;
  looks[`${date}|${f.mode}`] = Object.fromEntries(Object.entries(f.slots).filter(([, i]) => i).map(([s, i]) => [s, i.id]));
  store.set('looks', looks);
  if (f === days[state.day].fits[0]) shoot(state.day);
}
const say = (iso, opts) => new Date(iso + 'T12:00').toLocaleDateString('en-NZ', opts);
const clock = (h) => ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'][Math.floor(h) % 12];

const state = { day: 0, mode: null, slots: {}, filter: 'all', seen: new Map(), changed: false };
let stage = null;
const fit = () => days[state.day].fits.find((f) => f.mode === state.mode) ?? days[state.day].fits[0];

function choose(day, mode) {
  state.day = day;
  const now = new Date().getHours();
  state.mode = mode ?? (day === 0 ? days[0].fits.find((f) => f.to > now) ?? days[0].fits.at(-1) : days[day].fits[0]).mode;
  state.slots = { ...fit().slots }; state.changed = fit().own; state.off = null;
  paint();
}
function paint() {
  const f = fit(), w = f.weather, day = days[state.day];
  $('when').textContent = say(day.date, { weekday: 'long', day: 'numeric', month: 'long' });
  const feel = w.feels < 6 ? 'Freezing' : w.feels < 11 ? 'Cold' : w.feels < 16 ? 'Cool' : w.feels < 22 ? 'Mild' : 'Warm';
  const wet = w.rainChance >= 45;
  $('headline').replaceChildren(`${feel},`, make('i', { textContent: !wet ? 'and dry' : w.wetFrom > f.from + 1 ? `rain by ${clock(w.wetFrom)}` : 'and raining' }));
  if (!w.known) $('headline').textContent = 'No forecast';
  $('range').textContent = !w.known ? '' : hours ? `Feels like ${w.min}° to ${w.max}° in ${place.name}` : `${w.min}° to ${w.max}°, sample weather`;
  $('setplace').textContent = place ? 'Change city' : 'Set your city';
  $('source').textContent = `${hours ? 'Forecast by Open-Meteo. ' : failed ? 'The forecast couldn’t be reached, so this is sample weather. ' : 'Sample weather until you set your city. '}${items.some((i) => i.note === 'stand-in') ? 'Pieces marked stand-in aren’t yours. Add your own and they disappear. ' : ''}Your clothes, photos, looks and city are saved on this device only.`;
  $('modes').replaceChildren(...day.fits.map((x) => {
    const t = (h) => `${Math.floor(h) % 12 || 12}${h % 1 ? ':30' : ''}`;
    const b = make('button', { onclick: () => choose(state.day, x.mode) }, cap(x.mode), make('small', { textContent: `${t(x.from)} to ${t(x.to)}` }));
    b.setAttribute('aria-pressed', x.mode === state.mode);
    return b;
  }));
  $('lookname').textContent = state.changed ? 'Your own look' : `Dressed for ${{ office: 'the office', gym: 'the gym', casual: 'time off' }[state.mode]}`;
  $('why').textContent = reason(w);
  const pack = packList(day);
  $('pack').textContent = pack.length ? `Before you leave: ${pack.map((p) => p[0].toLowerCase() + p.slice(1)).join('; ')}.` : '';
  list(); strip();
  stage?.wear(state.slots);
}
// The outermost thing that can come off, and the last one that did.
function strip() {
  const i = state.slots.outerwear ?? state.slots.layer, o = state.off && !state.slots[state.off.category] ? state.off : null;
  $('takeoff').hidden = !i; $('takeoff').textContent = i ? `Take off the ${i.type}` : ''; $('takeoff').onclick = () => dress(i);
  $('puton').hidden = !o; $('puton').textContent = o ? `Put the ${o.type} back on` : ''; $('puton').onclick = () => dress(o);
}
function reason(w) {
  const worn = Object.values(state.slots).filter(Boolean), loud = worn.filter((i) => !isNeutral(i.color)), low = (i) => i.name.toLowerCase();
  const cover = state.slots.outerwear ?? state.slots.layer, out = [];
  out.push(state.mode === 'gym' ? 'Kept light, because you’ll warm up quickly.' : cover ? `The ${low(cover)} covers the ${w.min}° end of the day and comes off if it warms up.` : `No extra layer needed at ${w.max}°.`);
  const gap = ['top', 'bottom', 'shoes'].filter((s) => !state.slots[s]);
  if (gap.length) return `Nothing in your wardrobe fits this yet: add ${gap.map((s) => ({ top: 'a top', bottom: 'trousers or shorts', shoes: 'shoes' })[s]).join(' and ')} for ${{ office: 'the office', gym: 'the gym', casual: 'time off' }[state.mode]}.`;
  if (loud.length === 1) out.push(`The ${low(loud[0])} ${/s$/.test(loud[0].type) ? 'bring' : 'brings'} the colour, and everything else stays quiet.`);
  return out.join(' ');
}
const FILTERS = { all: 'Everything', outerwear: 'Outerwear', layer: 'Knits and layers', top: 'Shirts and tees', bottom: 'Trousers', shoes: 'Shoes' };
const RANK = Object.keys(FILTERS);
function swatch(i) {
  if (i.photo || i.art) return make('img', { className: 'cloth', src: i.photo ?? `${i.art}-small.webp`, alt: '', loading: 'lazy' });
  const c = make('span', { className: 'cloth' }), ink = parseInt(i.color.slice(1, 3), 16) > 130 ? 'rgba(40,30,34,.42)' : 'rgba(255,255,255,.4)';
  c.style.setProperty('--c', i.color);
  const p = { striped: `repeating-linear-gradient(90deg, ${ink} 0 2px, transparent 2px 9px)`, checked: `repeating-linear-gradient(90deg, ${ink} 0 1px, transparent 1px 13px), repeating-linear-gradient(0deg, ${ink} 0 1px, transparent 1px 13px)`,
    printed: `radial-gradient(circle, ${ink} 1.4px, transparent 2px) 0 0 / 11px 11px`, textured: `repeating-linear-gradient(45deg, ${ink} 0 .5px, transparent .5px 3px)` }[i.pattern];
  if (p) c.style.setProperty('--p', p);
  return c;
}
function list() {
  $('filters').replaceChildren(...RANK.map((k) => { const b = make('button', { textContent: FILTERS[k], onclick: () => { state.filter = k; list(); $('filters').children[RANK.indexOf(k)].focus(); } }); b.setAttribute('aria-pressed', k === state.filter); return b; }));
  const shown = items.filter((i) => state.filter === 'all' || i.category === state.filter);
  const on = (i) => state.slots[i.category]?.id === i.id;
  shown.sort((a, b) => on(b) - on(a) || RANK.indexOf(a.category) - RANK.indexOf(b.category));
  $('list').replaceChildren(...shown.map((i) => {
    const worn = on(i), optional = i.category === 'outerwear' || i.category === 'layer';
    const b = make('button', { className: 'piece', onclick: () => dress(i) }, swatch(i),
      make('span', {}, make('span', { className: 'name', textContent: i.name }), make('small', { textContent: cap(i.type) + (i.note ? `, ${i.note}` : '') })),
      make('span', { className: 'act', textContent: worn ? (optional ? 'Take off' : 'Wearing') : 'Put on' }));
    b.dataset.id = i.id; b.setAttribute('aria-pressed', worn);
    const e = make('button', { className: 'edit', textContent: 'Edit', onclick: () => edit.open(i) });
    e.setAttribute('aria-label', `Edit ${i.name}`);
    return make('div', { className: 'row' }, b, e);
  }));
  if (!shown.length) $('list').append(make('p', { className: 'none', textContent: 'Nothing here yet. Choose Add clothes to put something in.' }));
}
function dress(i) {
  const worn = state.slots[i.category]?.id === i.id, optional = i.category === 'outerwear' || i.category === 'layer';
  if (worn && !optional) return;
  state.slots = { ...state.slots, [i.category]: worn ? null : i }; state.changed = true;
  if (worn) state.off = i; else if (state.off?.category === i.category) state.off = null;
  strip();
  // Keep the list where it is while someone is browsing: update rows in place rather than re-sorting.
  for (const b of $('list').querySelectorAll('.piece')) {
    const x = items.find((y) => y.id === b.dataset.id), w = state.slots[x.category]?.id === x.id, o = x.category === 'outerwear' || x.category === 'layer';
    b.setAttribute('aria-pressed', w); b.lastChild.textContent = w ? (o ? 'Take off' : 'Wearing') : 'Put on';
  }
  $('lookname').textContent = 'Your own look'; $('why').textContent = reason(fit().weather);
  $('live').textContent = `${i.name} ${worn ? 'off' : 'on'}`;
  stage?.wear(state.slots); stage?.react(i.category);
  keep();
}
$('another').onclick = () => {
  const f = fit(), key = `${state.day}|${state.mode}`, seen = state.seen.get(key) ?? new Set([signature(f.slots)]);
  seen.add(signature(state.slots)); state.seen.set(key, seen);
  // Leave out the shirt or tee just shown, so each press is a visibly different look.
  const next = planOutfit(items, { mode: f.mode, weather: f.weather, date: days[state.day].date, avoid: seen, exclude: new Set([state.slots.top?.id]) });
  if (!next.slots.top) { seen.clear(); return; }
  state.slots = next.slots; state.changed = false; state.off = null; paint(); keep();
};

const cards = days.map((d, n) => {
  const c = make('canvas', { width: 400, height: 720 }), text = make('p');
  c.setAttribute('aria-hidden', 'true');
  const b = make('button', { onclick: () => { choose(n, days[n].fits[0].mode); scrollTo({ top: 0 }); } }, c, make('h3', { textContent: n ? say(d.date, { weekday: 'long' }) : 'Today' }), text);
  $('days').append(make('li', {}, b));
  return { c, text };
});
function label() {
  cards.forEach(({ text }, n) => { const { mode, weather: w } = days[n].fits[0]; text.textContent = cap(mode) + (w.known ? `, ${w.min}° to ${w.max}°${w.rainChance >= 45 ? ', rain' : ''}` : ''); });
}
const shoot = async (n) => { if (!stage?.size) return; await stage.load(days[n].fits[0].slots); stage.snapshot(days[n].fits[0].slots, cards[n].c); };
// Clothes added, corrected or removed by the owner. Returns false if the device has no room left.
function update(next, show) {
  if (!store.set('closet', next)) return false;
  changes = next; items = closet(WARDROBE, changes); state.seen.clear();
  plan(); label(); choose(state.day, state.mode);
  const i = show && items.find((x) => x.id === show);
  if (i && i.modes.includes(state.mode) && !i.inWash && state.slots[i.category]?.id !== i.id) dress(i);
  if (i) $('live').textContent = `${i.name} saved`;
  shootAll();
  return true;
}
const edit = editor({ changes: () => changes, update, catalogue: WARDROBE });
let round = 0;
async function shootAll() { const mine = ++round; for (let n = 0; n < cards.length && mine === round; n++) { await shoot(n); await pause(120); } }
label(); choose(0);

async function forecast() {
  if (!place) return;
  try { hours = await fetchForecast(place); failed = false; } catch (e) { console.warn(e); hours = null; failed = true; }
  plan(); label(); choose(state.day, state.mode);
  await shootAll();
}
function setPlace(p) { place = p; store.set('place', p); $('place').close(); return forecast(); }
$('setplace').onclick = () => { $('found').replaceChildren(); $('placenote').textContent = ''; $('place').showModal(); $('city').focus(); };
$('shut').onclick = () => $('place').close();
$('search').onsubmit = async (e) => {
  e.preventDefault(); $('placenote').textContent = 'Searching…';
  try {
    const list = await findPlace($('city').value.trim());
    $('placenote').textContent = list.length ? '' : 'No match. Check the spelling, or try a larger town nearby.';
    $('found').replaceChildren(...list.map((p) => make('button', { onclick: () => setPlace(p) }, `${p.name}, ${p.region}`)));
  } catch { $('placenote').textContent = 'The search couldn’t be reached. Check your connection and try again.'; }
};
$('locate').onclick = () => {
  $('placenote').textContent = 'Finding you…';
  const no = () => { $('placenote').textContent = 'Your location isn’t available. Search for your city instead.'; };
  if (!navigator.geolocation) return no();
  // About 1 km is close enough for weather, so nothing finer is kept.
  navigator.geolocation.getCurrentPosition(({ coords: c }) => setPlace({ name: 'your area', lat: +c.latitude.toFixed(2), lon: +c.longitude.toFixed(2) }), no, { timeout: 15000, maximumAge: 6e5 });
};
$('hold').onclick = () => {
  if (!stage) return;
  stage.paused = !stage.paused; $('hold').textContent = stage.paused ? 'Move' : 'Hold still'; store.set('still', stage.paused);
};
try { navigator.serviceWorker?.register('sw.js').catch((e) => console.warn(e)); } catch { /* not offered inside some previews */ }

// The page is readable before the figure is sculpted.
(async () => {
  await pause(30);
  try {
    const { Stage } = await import('./stage.js'), canvas = $('figure');
    stage = new Stage(canvas);
    // Any tap on the upper body lifts off whatever is outermost.
    stage.onTap = (slot) => { const i = state.slots.outerwear ?? state.slots.layer; if (i && ['outerwear', 'layer', 'top'].includes(slot)) dress(i); };
    const fitCanvas = () => { const r = canvas.parentElement.getBoundingClientRect(); stage.frame = r.width < 560 ? { y: 0.85, h: 2.56, x: 0.21 } : { y: 0.87, h: 2.46, x: 0.13 }; stage.resize(Math.round(r.width), Math.round(r.height)); };
    new ResizeObserver(fitCanvas).observe(canvas.parentElement); fitCanvas();
    stage.paused = store.get('still', false); $('hold').textContent = stage.paused ? 'Move' : 'Hold still'; $('hold').hidden = stage.still;
    await Promise.race([stage.load(state.slots), pause(2500)]);
    stage.wear(state.slots, false); stage.render(); canvas.classList.add('on');
    window.gentmode = stage;
    await pause(900);
    await shootAll();
    document.documentElement.dataset.ready = '1';
  } catch (e) { console.error(e); if (!stage?.size) { stage = null; $('fallback').hidden = false; } }
})();
forecast();
