import { planOutfit, planDays, packList, signature, isNeutral } from './engine.js';
import { WARDROBE } from './wardrobe.js';
import { sampleWeather } from './weather.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const items = WARDROBE.map((i) => ({ ...i, inWash: false, lastWorn: null }));
const d0 = new Date(), start = `${d0.getFullYear()}-${String(d0.getMonth() + 1).padStart(2, '0')}-${String(d0.getDate()).padStart(2, '0')}`;
const work = { office: [8, 17], gym: [17.5, 19], casual: [19, 22] }, free = { casual: [10, 22] };
const schedule = { 0: free, 1: work, 2: work, 3: work, 4: work, 5: work, 6: { gym: [9, 10.5], casual: [11, 22] } };
const index = (iso) => Math.round((Date.parse(iso) - Date.parse(start)) / 864e5);
const { days } = planDays(items, { start, days: 7, schedule, weatherFor: (iso, a, b) => sampleWeather(index(iso), a, b) });
const say = (iso, opts) => new Date(iso + 'T12:00').toLocaleDateString('en-NZ', opts);
const clock = (h) => ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'][Math.floor(h) % 12];

const state = { day: 0, mode: null, slots: {}, filter: 'all', seen: new Map(), changed: false };
let stage = null;
const fit = () => days[state.day].fits.find((f) => f.mode === state.mode) ?? days[state.day].fits[0];

function choose(day, mode) {
  state.day = day;
  const now = new Date().getHours();
  state.mode = mode ?? (day === 0 ? days[0].fits.find((f) => f.to > now) ?? days[0].fits.at(-1) : days[day].fits[0]).mode;
  state.slots = { ...fit().slots }; state.changed = false;
  paint();
}
function paint() {
  const f = fit(), w = f.weather, day = days[state.day];
  $('when').textContent = say(day.date, { weekday: 'long', day: 'numeric', month: 'long' });
  const feel = w.feels < 6 ? 'Freezing' : w.feels < 11 ? 'Cold' : w.feels < 16 ? 'Cool' : w.feels < 22 ? 'Mild' : 'Warm';
  const wet = w.rainChance >= 45;
  $('headline').replaceChildren(`${feel},`, make('i', { textContent: !wet ? 'and dry' : w.wetFrom > f.from + 1 ? `rain by ${clock(w.wetFrom)}` : 'and raining' }));
  $('range').textContent = `${w.min}° to ${w.max}°`;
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
  list();
  stage?.wear(state.slots);
}
function reason(w) {
  const worn = Object.values(state.slots).filter(Boolean), loud = worn.filter((i) => !isNeutral(i.color)), low = (i) => i.name.toLowerCase();
  const cover = state.slots.outerwear ?? state.slots.layer, out = [];
  out.push(state.mode === 'gym' ? 'Kept light, because you’ll warm up quickly.' : cover ? `The ${low(cover)} covers the ${w.min}° end of the day and comes off if it warms up.` : `No extra layer needed at ${w.max}°.`);
  if (loud.length === 1) out.push(`The ${low(loud[0])} brings the colour, and everything else stays quiet.`);
  return out.join(' ');
}
const FILTERS = { all: 'Everything', outerwear: 'Outerwear', layer: 'Knits and layers', top: 'Shirts and tees', bottom: 'Trousers', shoes: 'Shoes' };
const RANK = Object.keys(FILTERS);
function swatch(i) {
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
    return b;
  }));
}
function dress(i) {
  const worn = state.slots[i.category]?.id === i.id, optional = i.category === 'outerwear' || i.category === 'layer';
  if (worn && !optional) return;
  state.slots = { ...state.slots, [i.category]: worn ? null : i }; state.changed = true;
  // Keep the list where it is while someone is browsing: update rows in place rather than re-sorting.
  for (const b of $('list').children) {
    const x = items.find((y) => y.id === b.dataset.id), w = state.slots[x.category]?.id === x.id, o = x.category === 'outerwear' || x.category === 'layer';
    b.setAttribute('aria-pressed', w); b.lastChild.textContent = w ? (o ? 'Take off' : 'Wearing') : 'Put on';
  }
  $('lookname').textContent = 'Your own look'; $('why').textContent = reason(fit().weather);
  $('live').textContent = `${i.name} ${worn ? 'off' : 'on'}`;
  stage?.wear(state.slots);
}
$('another').onclick = () => {
  const f = fit(), key = `${state.day}|${state.mode}`, seen = state.seen.get(key) ?? new Set([signature(f.slots)]);
  seen.add(signature(state.slots)); state.seen.set(key, seen);
  // Leave out the shirt or tee just shown, so each press is a visibly different look.
  const next = planOutfit(items, { mode: f.mode, weather: f.weather, date: days[state.day].date, avoid: seen, exclude: new Set([state.slots.top?.id]) });
  if (!next.slots.top) { seen.clear(); return; }
  state.slots = next.slots; state.changed = false; paint();
};

const cards = days.map((d, n) => {
  const f = d.fits[0], c = make('canvas', { width: 400, height: 720 });
  c.setAttribute('aria-hidden', 'true');
  const b = make('button', { onclick: () => { choose(n, f.mode); $('look').scrollIntoView(); scrollTo({ top: 0 }); } }, c, make('h3', { textContent: n ? say(d.date, { weekday: 'long' }) : 'Today' }),
    make('p', { textContent: `${cap(f.mode)}, ${f.weather.min}° to ${f.weather.max}°${f.weather.rainChance >= 45 ? ', rain' : ''}` }));
  $('days').append(make('li', {}, b));
  return { c, slots: f.slots };
});
choose(0);

// The page is readable before the figure is sculpted.
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await pause(30);
  try {
    const { Stage } = await import('./stage.js'), canvas = $('figure');
    stage = new Stage(canvas);
    const fitCanvas = () => { const r = canvas.parentElement.getBoundingClientRect(); stage.frame = r.width < 560 ? { y: 0.94, h: 2.4, x: 0.21 } : { y: 0.93, h: 2.14, x: 0.13 }; stage.resize(Math.round(r.width), Math.round(r.height)); };
    new ResizeObserver(fitCanvas).observe(canvas.parentElement); fitCanvas();
    stage.wear(state.slots, false); stage.render(); canvas.classList.add('on');
    window.gentmode = stage;
    await pause(900);
    for (const { c, slots } of cards) { stage.snapshot(slots, c); await pause(120); }
    document.documentElement.dataset.ready = '1';
  } catch (e) { console.error(e); if (!stage?.size) { stage = null; $('fallback').hidden = false; } }
})();
