import { MODES, SLOTS, TYPES, planDays, planOutfit, packList, signature, addDays } from './engine.js';
import { fetchForecast, findPlace, windowWeather } from './weather.js';
import { allItems, putItems, removeItems, getKv, setKv, cleanItem } from './store.js';
import { garment } from './garments.js';
import { framesFrom, toUpload, cropImage, mainColour, dotScreen } from './scan.js';
import { sampleWardrobe } from './sample.js';

const $ = (s, el = document) => el.querySelector(s);
const view = $('#view'), sheet = $('#sheet');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const pad = (n) => String(n).padStart(2, '0');
const localIso = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const longDate = (iso) => new Date(iso + 'T12:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
const hourLabel = (h) => `${Math.floor(h)}:${pad(Math.round((h % 1) * 60))}`;
const HOURS = { office: [8, 17], gym: [17.5, 19], casual: [19, 22] };
const SLOT_NAME = { outerwear: 'Outerwear', layer: 'Layer', top: 'Top', bottom: 'Bottoms', shoes: 'Shoes', accessory: 'Accessory' };
const PLURAL = { all: 'All', top: 'Tops', layer: 'Layers', outerwear: 'Outerwear', bottom: 'Bottoms', shoes: 'Shoes', accessory: 'Accessories' };

const defaultDays = () => Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, {
  office: d > 0 && d < 6, gym: [1, 3, 5].includes(d), casual: true,
}]));
const state = {
  tab: 'today', date: localIso(), mode: null, items: [], filter: 'all', place: null, hours: null, weatherError: '',
  days: defaultDays(), times: structuredClone(HOURS), saved: {}, rejected: new Map(), plan: null,
};

// ---------- data ----------
const schedule = () => Object.fromEntries(Object.entries(state.days).map(([d, on]) => {
  const day = Object.fromEntries(MODES.filter((m) => on[m]).map((m) => [m, [...state.times[m]]]));
  if (day.casual && !day.office) day.casual[0] = Math.min(day.casual[0], 10); // free days start in the morning
  return [d, day];
}));
const weatherFor = (date, from, to) => windowWeather(state.hours, date, from, to);
function replan() {
  state.plan = planDays(state.items, { start: localIso(), days: 7, schedule: schedule(), weatherFor, saved: state.saved });
}
const today = () => state.plan.days.find((d) => d.date === state.date) ?? state.plan.days[0];
const currentFit = () => {
  const day = today();
  return day.fits.find((f) => f.mode === state.mode) ?? day.fits[0];
};
function pickMode() {
  const now = new Date().getHours(), day = today();
  const next = day.date === localIso() ? day.fits.find((f) => f.to > now) : day.fits[0];
  state.mode = (next ?? day.fits.at(-1))?.mode ?? null;
}
async function saveFit(fit, date, extra = {}) {
  state.saved[`${date}|${fit.mode}`] = { slots: Object.fromEntries(SLOTS.map((s) => [s, fit.slots[s]?.id ?? null])), ...extra };
  const cutoff = addDays(localIso(), -30);
  for (const k of Object.keys(state.saved)) if (k.slice(0, 10) < cutoff) delete state.saved[k];
  await setKv('saved', state.saved);
}
async function loadWeather() {
  if (!state.place) return;
  try {
    state.hours = await fetchForecast(state.place);
    state.weatherError = '';
    await setKv('hours', state.hours);
  } catch {
    state.weatherError = state.hours ? 'The forecast couldn’t be updated, so this uses the last one saved.' : 'The forecast couldn’t be loaded, so this assumes a mild 17°.';
  }
  replan(); render();
}
async function addItems(list) {
  const real = list.some((i) => !i.sample);
  const samples = real ? state.items.filter((i) => i.sample).map((i) => i.id) : [];
  await putItems(list);
  if (samples.length) await removeItems(samples);
  state.items = await allItems();
  replan();
}

// ---------- rendering ----------
let toastTimer;
function toast(text) {
  $('#toast').textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('#toast').textContent = ''), 3800);
}
function render() {
  for (const b of document.querySelectorAll('nav button')) b.toggleAttribute('aria-current', b.dataset.tab === state.tab);
  view.innerHTML = { today: todayView, week: weekView, wardrobe: wardrobeView, settings: settingsView }[state.tab]();
}
const thumb = (i) => `<span class="thumb">${garment(i)}</span>`;
const photo = (i) => (i.image ? `<img class="snip" src="${i.image}" alt="" loading="lazy">` : '');

const scanButtons = (first) => `<div class="row">
  <button class="btn ${first ? 'go' : ''}" data-act="scan">Scan wardrobe</button>
  <button class="btn" data-act="add">Add one piece</button>
  ${first ? '<button class="btn" data-act="sample">Try a sample wardrobe</button>' : ''}</div>`;

function emptyView() {
  return `<div class="head"><h1>Film your wardrobe. Get dressed for the day ahead.</h1>
    <p class="soft">Walk slowly along your clothes with your camera. GENTMODE lists what you own, then plans office, gym and casual fits around the weather.</p></div>
    ${scanButtons(true)}
    <div class="stage" style="margin-top:1.5rem;max-width:34rem">${stageInner('casual', planOutfit(sampleWardrobe(), { mode: 'casual', weather: { feels: 12, min: 10, max: 15, rainChance: 0, rainMm: 0 }, date: '2026-01-01' }).slots)}</div>`;
}

function tape(day) {
  const start = 6, end = 23, pct = (h) => Math.min(100, Math.max(0, ((h - start) / (end - start)) * 100));
  let marks = '';
  for (let h = start; h <= end; h += 0.5) {
    marks += `<i style="left:${pct(h)}%;height:${h % 3 === 0 ? 16 : h % 1 ? 5 : 9}px"></i>`;
    if (h % 3) continue;
    const w = state.hours?.[`${day.date}T${pad(h)}`];
    marks += `<span class="${h === start ? 'first' : ''}" style="left:${pct(h)}%"><b>${h}:00</b>${w ? `${Math.round(w.temp)}°${w.rainChance >= 45 ? ' rain' : ''}` : ''}</span>`;
  }
  // Short fits keep a tappable width, nudging the next one along instead of hiding under it.
  const min = innerWidth < 600 ? 16 : 7;
  const spans = day.fits.map((f) => ({ f, l: pct(f.from), w: Math.max(min, pct(f.to) - pct(f.from)) }));
  spans.forEach((x, n) => { if (n) x.l = Math.max(x.l, spans[n - 1].l + spans[n - 1].w); });
  for (let n = spans.length - 1, edge = 100; n >= 0; n--) { spans[n].l = Math.max(0, Math.min(spans[n].l, edge - spans[n].w)); edge = spans[n].l; }
  return `<div class="tape"><div class="measure" aria-hidden="true">${marks}</div><div class="spans">${spans.map(({ f, l, w }) =>
    `<button data-act="mode" data-mode="${f.mode}" aria-pressed="${f.mode === state.mode}" aria-label="${cap(f.mode)}, ${hourLabel(f.from)} to ${hourLabel(f.to)}" style="left:${l}%;width:calc(${w}% - 4px)">${cap(f.mode)}</button>`).join('')}</div></div>`;
}

// Flat-lay positions as percentages of the stage: x, y, width.
function layout(slots) {
  const p = { top: [33, 6, 36], bottom: [37, 50, 34], shoes: [71, 66, 25], accessory: [8, 70, 17] };
  if (slots.outerwear) { p.outerwear = [3, 7, 42]; p.top = [55, 6, 38]; p.bottom = [32, 51, 36]; }
  if (slots.layer) {
    p.layer = slots.outerwear ? [34, 4, 37] : [10, 6, 40];
    p.top = slots.outerwear ? [64, 8, 33] : [50, 7, 38];
    if (slots.outerwear) p.outerwear = [2, 9, 39];
  }
  return p;
}
function stageInner(mode, slots) {
  const p = layout(slots);
  const size = { office: 38, gym: 58, casual: 35 }[mode];
  return `<div class="word" aria-hidden="true"><span style="font-size:${size}cqw">${mode.toUpperCase()}</span></div>`
    + ['bottom', 'outerwear', 'layer', 'top', 'shoes', 'accessory'].filter((s) => slots[s]).map((s, n) =>
      `<div class="piece" style="--x:${p[s][0]}%;--y:${p[s][1]}%;--w:${p[s][2]}%;--n:${n}">${garment(slots[s], esc(slots[s].name))}</div>`).join('');
}

function headline(fit) {
  const w = fit.weather;
  if (!w.known) return `${cap(fit.mode)}, planned for a mild day`;
  const feel = w.feels < 5 ? 'Freezing' : w.feels < 11 ? 'Cold' : w.feels < 16 ? 'Cool' : w.feels < 22 ? 'Mild' : w.feels < 28 ? 'Warm' : 'Hot';
  return `${feel}${w.rainChance >= 45 ? ' and wet' : w.wind >= 35 ? ' and windy' : ''}, ${w.min === w.max ? '' : `${w.min}° to `}${w.max}°`;
}

function todayView() {
  if (!state.items.length) return emptyView();
  const day = today(), fit = currentFit(), isToday = day.date === localIso();
  const back = isToday ? '' : '<button class="link" data-act="goto" data-date="" >Back to today</button>';
  if (!fit) return `<div class="head"><p class="soft">${longDate(day.date)}</p><h1>Nothing planned</h1><p>Turn on office, gym or casual for this day in Settings.</p>${back}</div>`;
  const worn = SLOTS.filter((s) => fit.slots[s]), pack = packList(day);
  const place = state.place ? '' : `<div class="note"><p>Add your location so fits follow the real forecast.</p><div class="row" style="margin-top:.6rem"><button class="btn go" data-act="locate">Use my location</button><button class="btn" data-act="tab" data-tab="settings">Enter a city</button></div></div>`;
  return `${place}<div class="head"><p class="soft">${longDate(day.date)}${state.place ? `, ${esc(state.place.name)}` : ''}</p><h1>${headline(fit)}</h1>
    ${state.weatherError ? `<p class="err">${state.weatherError}</p>` : ''}${back}</div>
  ${tape(day)}
  <div class="today"><div class="stage">${stageInner(fit.mode, fit.slots)}</div>
  <div style="display:grid;gap:1.25rem">
    ${fit.gaps.length ? `<p class="note" style="margin:0">Your wardrobe has no ${fit.mode} ${fit.gaps.map((g) => SLOT_NAME[g].toLowerCase()).join(' or ')} ready. <button class="link" data-act="add">Add one piece</button></p>` : ''}
    <div class="why">${fit.reasons.map((r) => `<p>${esc(r)}</p>`).join('')}</div>
    ${worn.length ? `<div class="row"><button class="btn ${fit.worn ? 'done' : 'go'}" data-act="wear" aria-pressed="${fit.worn}">${fit.worn ? 'Wearing it' : 'Wear this'}</button>
    <button class="btn" data-act="another" ${fit.worn ? 'disabled' : ''}>Another fit</button></div>
    <ul class="pieces">${worn.map((s) => `<li>${thumb(fit.slots[s])}<span><span class="name">${esc(fit.slots[s].name)}</span><br><span class="soft small">${SLOT_NAME[s]}</span></span>
      <button class="btn" data-act="swap" data-slot="${s}" aria-label="Swap ${esc(fit.slots[s].name)}" ${fit.worn ? 'disabled' : ''}>Swap</button></li>`).join('')}</ul>` : ''}
    ${pack.length ? `<div class="pack"><h2>Before you leave</h2><ul>${pack.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>` : ''}
  </div></div>`;
}

function weekView() {
  if (!state.items.length) return emptyView();
  return `<div class="head"><h1>Your next seven days</h1><p class="soft">Tap a fit to change it.</p></div><div class="week">${state.plan.days.map((d) => `
    <article class="day"><header><h2>${longDate(d.date)}</h2><span class="soft">${d.fits[0]?.weather.known ? `${Math.min(...d.fits.map((f) => f.weather.min))}° to ${Math.max(...d.fits.map((f) => f.weather.max))}°` : ''}</span></header>
    ${d.fits.length ? `<div class="fits">${d.fits.map((f) => `<button class="fit" data-act="goto" data-date="${d.date}" data-mode="${f.mode}"><b>${cap(f.mode)}</b>${f.weather.rainChance >= 45 ? ' <span class="small">rain</span>' : ''}<span class="line">${SLOTS.slice(0, 5).filter((s) => f.slots[s]).map((s) => garment(f.slots[s], esc(f.slots[s].name))).join('') || 'Nothing suitable yet'}</span></button>`).join('')}</div>` : '<p class="soft">Nothing planned</p>'}</article>`).join('')}</div>`;
}

function wardrobeView() {
  if (!state.items.length) return emptyView();
  const wash = state.items.filter((i) => i.inWash), check = state.items.filter((i) => i.check);
  const filters = ['all', 'top', 'layer', 'outerwear', 'bottom', 'shoes', 'accessory', ...(wash.length ? ['wash'] : []), ...(check.length ? ['check'] : [])];
  if (!filters.includes(state.filter)) state.filter = 'all';
  const f = state.filter, list = f === 'all' ? state.items : f === 'wash' ? wash : f === 'check' ? check : state.items.filter((i) => i.category === f);
  const n = state.items.length, order = (i) => SLOTS.indexOf(i.category);
  return `<div class="head"><h1>${n} ${n === 1 ? 'piece' : 'pieces'}</h1>${state.items.some((i) => i.sample) ? '<p class="soft">This is the sample wardrobe. It clears itself when you add your own clothes.</p>' : ''}${scanButtons(false)}</div>
  <div class="chips" role="group" aria-label="Filter">${filters.map((k) => `<button class="chip" data-act="filter" data-filter="${k}" aria-pressed="${k === f}">${PLURAL[k] ?? (k === 'wash' ? `In the wash (${wash.length})` : `To check (${check.length})`)}</button>`).join('')}</div>
  ${f === 'wash' ? '<div class="row" style="margin-bottom:1rem"><button class="btn go" data-act="washed">Laundry’s done</button></div>' : ''}
  ${list.length ? `<div class="grid">${[...list].sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name)).map((i) => `<button class="card ${i.inWash ? 'off' : ''}" data-act="edit" data-id="${i.id}"><span class="pic">${garment(i)}${photo(i)}${i.inWash ? '<span class="tag">In the wash</span>' : i.check ? '<span class="tag">Check</span>' : ''}</span><span class="name">${esc(i.name)}</span></button>`).join('')}</div>`
    : `<p class="soft">No ${PLURAL[f].toLowerCase()} yet. Fits will leave this out until you add some.</p>`}`;
}

function settingsView() {
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const t = (h) => `${pad(Math.floor(h))}:${pad(Math.round((h % 1) * 60))}`;
  return `<div class="settings"><div class="head"><h1>Settings</h1></div>
  <section><h2>Location</h2><p class="soft" style="margin-bottom:.75rem">${state.place ? `Using the forecast for ${esc(state.place.name)}.` : 'No location set.'}</p>
    <form class="form" data-form="place"><label>City or town<input name="q" autocomplete="address-level2" required></label><div class="row"><button class="btn go">Search</button><button type="button" class="btn" data-act="locate">Use my location</button></div><div id="places" class="row" aria-live="polite"></div></form></section>
  <section><h2>Your week</h2><table class="sched"><thead><tr><th><span class="soft">Day</span></th>${MODES.map((m) => `<th scope="col">${cap(m)}</th>`).join('')}</tr></thead><tbody>
    ${[1, 2, 3, 4, 5, 6, 0].map((d) => `<tr><th scope="row">${names[d]}</th>${MODES.map((m) => `<td><label><input type="checkbox" data-day="${d}" data-mode="${m}" aria-label="${names[d]} ${m}" ${state.days[d][m] ? 'checked' : ''}></label></td>`).join('')}</tr>`).join('')}</tbody></table></section>
  <section><h2>Times</h2><div class="form">${MODES.map((m) => `<div class="two"><label>${cap(m)} from<input type="time" data-time="${m}" data-end="0" value="${t(state.times[m][0])}"></label><label>until<input type="time" data-time="${m}" data-end="1" value="${t(state.times[m][1])}"></label></div>`).join('')}</div></section>
  <section><h2>Backup</h2><p class="soft" style="margin-bottom:.75rem">Your wardrobe is stored only in this browser. Save a backup before you change phones or clear browsing data.</p><div class="row"><button class="btn" data-act="export">Save backup</button><button class="btn" data-act="import">Load backup</button></div></section></div>`;
}

// ---------- sheets ----------
let onSheetClose = null;
function openSheet(html, close) {
  onSheetClose?.();
  onSheetClose = close ?? null;
  sheet.innerHTML = html;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
sheet.addEventListener('close', () => { onSheetClose?.(); onSheetClose = null; sheet.innerHTML = ''; });

function editor(item, frames) {
  const isNew = !state.items.some((i) => i.id === item.id);
  let image = item.image, frame = frames?.[0];
  openSheet(`<form class="form" data-form="none"><h2>${isNew ? 'Add a piece' : 'Edit piece'}</h2>
    ${frames ? `<p class="soft">Drag a box around one piece of clothing.</p><div class="pickbox"><img alt="Wardrobe frame" draggable="false"><i hidden></i></div>${frames.length > 1 ? `<div class="strip">${frames.map((_, n) => `<button type="button" data-frame="${n}" aria-label="Frame ${n + 1}"><img alt=""></button>`).join('')}</div>` : ''}`
      : `<div class="row"><span class="thumb" id="pic" style="width:96px;height:96px"></span><button type="button" class="btn" id="photo">${image ? 'Change photo' : 'Add photo'}</button></div>`}
    <label>Name<input name="name" maxlength="60" required value="${esc(item.name)}" placeholder="Navy linen shirt"></label>
    <div class="two"><label>Type<select name="type">${Object.keys(TYPES).map((t) => `<option value="${t}" ${t === item.type ? 'selected' : ''}>${cap(t)}</option>`).join('')}</select></label>
    <label>Colour<input type="color" name="color" value="${item.color}"></label></div>
    <div class="two"><label>Pattern<select name="pattern">${['plain', 'striped', 'checked', 'printed', 'textured'].map((p) => `<option ${p === item.pattern ? 'selected' : ''} value="${p}">${cap(p)}</option>`).join('')}</select></label>
    <label>Warmth<select name="warmth">${['Barely there', 'Light', 'Medium', 'Warm', 'Very warm', 'Deep winter'].map((w, n) => `<option value="${n}" ${n === item.warmth ? 'selected' : ''}>${w}</option>`).join('')}</select></label></div>
    <div class="field">Wear it for<div class="row">${MODES.map((m) => `<label class="tick"><input type="checkbox" name="modes" value="${m}" ${item.modes.includes(m) ? 'checked' : ''}>${cap(m)}</label>`).join('')}</div></div>
    <label class="tick"><input type="checkbox" name="waterproof" ${item.waterproof ? 'checked' : ''}>Keeps rain out</label>
    <label class="tick"><input type="checkbox" name="inWash" ${item.inWash ? 'checked' : ''}>In the wash</label>
    <div class="row sticky"><button class="btn go">${isNew ? 'Add piece' : 'Save'}</button><button type="button" class="btn" data-act="close">${frames ? 'Finish' : 'Cancel'}</button>${isNew ? '' : '<button type="button" class="link" id="del">Delete</button>'}</div></form>`);
  const form = $('form', sheet), el = form.elements;
  const showPic = () => { const p = $('#pic', sheet); if (p) p.innerHTML = image ? `<img src="${image}" alt="">` : garment({ type: el.type.value, color: el.color.value, pattern: el.pattern.value }); };
  const takeCrop = (canvas) => { image = canvas.toDataURL('image/jpeg', 0.8); el.color.value = mainColour(canvas); showPic(); };
  const applyType = () => {
    const [, warmth, modes] = TYPES[el.type.value];
    el.warmth.value = warmth;
    for (const b of el.modes) b.checked = modes.includes(b.value);
    el.waterproof.checked = el.type.value === 'rain jacket';
    showPic();
  };
  el.type.onchange = applyType;
  el.color.oninput = el.pattern.onchange = showPic;
  showPic();
  if (frames) {
    const box = $('.pickbox', sheet), img = $('img', box), mark = $('i', box);
    const use = (n) => {
      frame = frames[n]; img.src = frame.toDataURL('image/jpeg', 0.8); mark.hidden = true;
      sheet.querySelectorAll('[data-frame]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.frame === String(n)));
    };
    sheet.querySelectorAll('[data-frame]').forEach((b, n) => { $('img', b).src = cropImage(frames[n], { x1: 0, y1: 0, x2: 1e5, y2: 1e5 }, 160).toDataURL('image/jpeg', 0.7); b.onclick = () => use(n); });
    use(0);
    let from = null;
    const at = (e) => { const r = box.getBoundingClientRect(), l = (v) => Math.min(1, Math.max(0, v)); return [l((e.clientX - r.left) / r.width), l((e.clientY - r.top) / r.height)]; };
    box.onpointerdown = (e) => { from = at(e); box.setPointerCapture(e.pointerId); };
    box.onpointermove = (e) => {
      if (!from) return;
      const to = at(e); mark.hidden = false;
      Object.assign(mark.style, { left: `${Math.min(from[0], to[0]) * 100}%`, top: `${Math.min(from[1], to[1]) * 100}%`, width: `${Math.abs(to[0] - from[0]) * 100}%`, height: `${Math.abs(to[1] - from[1]) * 100}%` });
    };
    box.onpointercancel = () => { from = null; };
    box.onpointerup = (e) => {
      if (!from) return;
      const to = at(e), start = from; from = null;
      if (Math.abs(to[0] - start[0]) < 0.02 || Math.abs(to[1] - start[1]) < 0.02) { mark.hidden = true; return; }
      takeCrop(cropImage(frame, { x1: start[0] * frame.width, y1: start[1] * frame.height, x2: to[0] * frame.width, y2: to[1] * frame.height }));
    };
  } else {
    $('#photo', sheet).onclick = async () => {
      const [f] = await choose('image/*');
      if (!f) return;
      try { const [c] = await framesFrom([f]); takeCrop(cropImage(c, { x1: 0, y1: 0, x2: c.width, y2: c.height })); } catch (e) { toast(e.message); }
    };
  }
  const del = $('#del', sheet);
  if (del) del.onclick = async () => {
    await removeItems([item.id]);
    state.items = await allItems(); replan(); sheet.close(); render(); toast(`${item.name} deleted`);
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const d = new FormData(form);
    const saved = cleanItem({ ...item, name: d.get('name').trim(), type: d.get('type'), color: d.get('color'), pattern: d.get('pattern'), warmth: Number(d.get('warmth')), modes: d.getAll('modes'), waterproof: d.has('waterproof'), inWash: d.has('inWash'), image, check: false, sample: false });
    await addItems([saved]);
    render(); toast(`${saved.name} saved`);
    if (frames) editor(blank(), frames); else sheet.close();
  };
}
const blank = () => cleanItem({ id: crypto.randomUUID(), name: ' ', type: 'tee', color: '#8b9097' });

function choose(accept, multiple = false) {
  return new Promise((done) => {
    const i = Object.assign(document.createElement('input'), { type: 'file', accept, multiple });
    i.onchange = () => done([...i.files]);
    i.oncancel = () => done([]);
    i.click();
  });
}

function scanIntro(error = '') {
  openSheet(`<div class="form"><h2>Scan your wardrobe</h2>${error ? `<p class="err">${esc(error)}</p>` : ''}
    <p>Lights on, doors open. Move slowly along the rail for 15 to 30 seconds, sliding clothes apart so the front of each piece shows. Finish with shoes, folded clothes and gym kit.</p>
    <p class="soft small">Still frames go to Claude to identify your clothes. The video itself never leaves this device.</p>
    <div class="row"><button class="btn go" data-act="pickscan">Choose video or photos</button><button class="btn" data-act="close">Cancel</button></div></div>`);
}

async function runScan(files) {
  if (!files.length) return;
  let open = true;
  openSheet(`<div class="form scan"><h2>Reading your wardrobe</h2><canvas class="dots" width="640" height="800" aria-hidden="true"></canvas><p id="step" role="status">Picking the sharpest frames</p><div class="row"><button class="btn" data-act="close">Cancel</button></div></div>`,
    () => { open = false; dots.stop(); clearInterval(cycle); abort.abort(); });
  const dots = dotScreen($('.dots', sheet)), abort = new AbortController();
  let cycle, frames;
  try {
    frames = await framesFrom(files, (c, n) => { if (open) { dots.show(c); $('#step', sheet).textContent = `Picking the sharpest frames: ${n}`; } });
  } catch (e) { if (open) scanIntro(e.message); return; }
  if (!open) return;
  $('#step', sheet).textContent = `Identifying clothes in ${frames.length} ${frames.length === 1 ? 'image' : 'frames'}. This can take a minute or two.`;
  let n = 0;
  cycle = setInterval(() => dots.show(frames[++n % frames.length]), 2600);
  try {
    const res = await fetch('/api/scan', {
      method: 'POST', signal: abort.signal,
      headers: { 'Content-Type': 'application/json', 'X-Passcode': encodeURIComponent((await getKv('passcode')) ?? '') },
      body: JSON.stringify({ images: frames.map(toUpload) }),
    });
    const data = await res.json();
    if (!open) return;
    if (data.needsPasscode) return askPasscode(files);
    if (data.error) throw new Error(data.error);
    if (!data.items.length) throw new Error('No clothes were found. Try a brighter, slower video.');
    review(data.items, frames);
  } catch (e) {
    if (open) scanFailed(e instanceof TypeError || e instanceof SyntaxError ? 'The scan couldn’t reach the server.' : e.message, files, frames);
  }
}
function askPasscode(files) {
  openSheet(`<form class="form"><h2>Enter your passcode</h2><p class="soft">This is the GENTMODE_PASSCODE set on your server.</p><label>Passcode<input type="password" name="p" required autocomplete="current-password"></label><div class="row"><button class="btn go">Continue scan</button><button type="button" class="btn" data-act="close">Cancel</button></div></form>`);
  $('form', sheet).onsubmit = async (e) => { e.preventDefault(); await setKv('passcode', e.target.elements.p.value); runScan(files); };
}
function scanFailed(message, files, frames) {
  openSheet(`<div class="form"><h2>The scan didn’t finish</h2><p class="err">${esc(message)}</p><p>You can still use these frames: draw a box around each piece and name it.</p>
    <div class="row"><button class="btn go" id="again">Scan again</button><button class="btn" id="manual">Mark pieces by hand</button><button class="btn" data-act="close">Cancel</button></div></div>`);
  $('#again', sheet).onclick = () => runScan(files);
  $('#manual', sheet).onclick = () => editor(blank(), frames);
}
function review(raw, frames) {
  const found = raw.map((r) => cleanItem({
    ...r, id: crypto.randomUUID(), check: r.sure === false, image: frames[r.image] ? cropImage(frames[r.image], r.box).toDataURL('image/jpeg', 0.8) : null,
  })).filter(Boolean);
  openSheet(`<form class="form"><h2>${found.length} ${found.length === 1 ? 'piece' : 'pieces'} found</h2><p class="soft">Untick anything that’s wrong or already in your wardrobe. You can fix names and types afterwards.</p>
    <ul class="found">${found.map((i, n) => `<li><label><input type="checkbox" name="keep" value="${n}" checked>${thumb(i)}<span><span class="name">${esc(i.name)}</span><br><span class="soft small">${cap(i.type)}${i.check ? ', best guess' : ''}</span></span>${photo(i)}</label></li>`).join('')}</ul>
    <div class="row sticky"><button class="btn go">Add to wardrobe</button><button type="button" class="btn" data-act="close">Discard</button></div></form>`);
  $('form', sheet).onsubmit = async (e) => {
    e.preventDefault();
    const keep = new FormData(e.target).getAll('keep').map((n) => found[n]);
    if (keep.length) await addItems(keep);
    state.tab = 'wardrobe'; state.filter = 'all'; sheet.close(); render(); toast(`${keep.length} added to your wardrobe`);
  };
}

// ---------- actions ----------
async function setPlace(place) {
  state.place = place; state.hours = null;
  await setKv('place', place);
  toast(`Forecast set to ${place.name}`);
  state.tab = 'today'; render();
  await loadWeather();
}
const actions = {
  tab: (d) => { state.tab = d.tab; if (d.tab === 'today' && state.date !== localIso()) { state.date = localIso(); pickMode(); } render(); scrollTo(0, 0); },
  mode: (d) => { state.mode = d.mode; render(); },
  goto: (d) => { state.date = d.date || localIso(); state.tab = 'today'; if (d.mode) state.mode = d.mode; else pickMode(); render(); scrollTo(0, 0); },
  filter: (d) => { state.filter = d.filter; render(); },
  close: () => sheet.close(),
  scan: () => scanIntro(),
  pickscan: async () => runScan(await choose('video/*,image/*', true)),
  add: () => editor(blank()),
  edit: (d) => editor(state.items.find((i) => i.id === d.id)),
  sample: async () => { await addItems(sampleWardrobe()); pickMode(); render(); },
  washed: async () => {
    await putItems(state.items.filter((i) => i.inWash).map((i) => ({ ...i, inWash: false })));
    state.items = await allItems(); state.filter = 'all'; replan(); render(); toast('Everything’s back in rotation');
  },
  locate: () => {
    if (!navigator.geolocation) return toast('This browser can’t share a location. Enter a city in Settings.');
    navigator.geolocation.getCurrentPosition(
      (p) => setPlace({ name: 'your location', lat: p.coords.latitude, lon: p.coords.longitude }),
      () => toast('Location is off. Enter a city in Settings instead.'), { timeout: 10000, maximumAge: 36e5 });
  },
  place: (d) => setPlace({ name: d.name, lat: Number(d.lat), lon: Number(d.lon) }),
  another: async () => {
    const day = today(), fit = currentFit(), key = `${day.date}|${fit.mode}`;
    const seen = state.rejected.get(key) ?? new Set();
    state.rejected.set(key, seen.add(signature(fit.slots)));
    let next = planOutfit(state.items, { mode: fit.mode, weather: fit.weather, date: day.date, planned: othersPlanned(day.date, fit.mode), avoid: seen });
    if (next.score === -Infinity) { seen.clear(); return toast('That’s every combination for this. Add more pieces for new ones.'); }
    await saveFit({ ...fit, slots: next.slots }, day.date); replan(); render();
  },
  swap: async (d) => {
    const day = today(), fit = currentFit(), key = `${day.date}|${fit.mode}|${d.slot}`, current = fit.slots[d.slot];
    const seen = state.rejected.get(key) ?? new Set();
    seen.add(current.id);
    const locks = Object.fromEntries(SLOTS.filter((s) => s !== d.slot).map((s) => [s, fit.slots[s]?.id ?? null]));
    const options = state.items.filter((i) => i.category === d.slot && i.modes.includes(fit.mode) && !i.inWash && i.id !== current.id);
    if (!options.length) return toast(`That’s your only ${fit.mode} option here.`);
    if (options.every((o) => seen.has(o.id))) { seen.clear(); seen.add(current.id); }
    state.rejected.set(key, seen);
    // Score only real alternatives, so an optional slot swaps to another piece instead of emptying.
    const tries = options.filter((o) => !seen.has(o.id)).map((o) => planOutfit(state.items, { mode: fit.mode, weather: fit.weather, date: day.date, planned: othersPlanned(day.date, fit.mode), locks: { ...locks, [d.slot]: o.id } }));
    const best = tries.reduce((a, b) => (b.score > a.score ? b : a));
    await saveFit({ ...fit, slots: best.slots }, day.date); replan(); render();
  },
  wear: async () => {
    const day = today(), fit = currentFit(), key = `${day.date}|${fit.mode}`, pieces = SLOTS.map((s) => fit.slots[s]).filter(Boolean);
    if (fit.worn) {
      const before = state.saved[key].before ?? {};
      await putItems(pieces.map((i) => ({ ...i, ...before[i.id], wears: Math.max(0, i.wears - 1) })));
      await saveFit(fit, day.date);
      toast('Undone');
    } else {
      const before = Object.fromEntries(pieces.map((i) => [i.id, { lastWorn: i.lastWorn, inWash: i.inWash }]));
      const washAfter = (i) => i.category === 'top' || (fit.mode === 'gym' && ['bottom', 'layer'].includes(i.category));
      await putItems(pieces.map((i) => ({ ...i, wears: i.wears + 1, lastWorn: day.date, inWash: i.inWash || washAfter(i) })));
      await saveFit(fit, day.date, { worn: true, before });
      toast(fit.mode === 'gym' ? 'Logged. Gym kit goes in the wash.' : 'Logged. The top goes in the wash.');
    }
    state.items = await allItems(); replan(); render();
  },
  export: async () => {
    const data = { app: 'gentmode', version: 1, items: state.items, days: state.days, times: state.times };
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' })), download: `gentmode-${localIso()}.json` });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
  import: async () => {
    const [f] = await choose('application/json,.json');
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data.app !== 'gentmode' || !Array.isArray(data.items)) throw new Error();
      const items = data.items.map(cleanItem).filter(Boolean);
      await addItems(items);
      state.tab = 'wardrobe'; pickMode(); render(); toast(`${items.length} pieces loaded`);
    } catch { toast('That file isn’t a GENTMODE backup.'); }
  },
};
function othersPlanned(date, mode) {
  const m = new Map();
  for (const d of state.plan.days) for (const f of d.fits) {
    if (d.date === date && f.mode === mode) continue;
    for (const i of Object.values(f.slots)) if (i) m.set(i.id, [...(m.get(i.id) ?? []), d.date]);
  }
  return m;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) Promise.resolve(actions[b.dataset.act](b.dataset)).catch((err) => { console.error(err); toast('That didn’t save. Check this browser has free storage.'); });
});
view.addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = $('#places');
  out.textContent = 'Searching';
  try {
    const list = await findPlace(new FormData(e.target).get('q'));
    out.innerHTML = list.length ? list.map((p) => `<button type="button" class="btn" data-act="place" data-name="${esc(p.name)}" data-lat="${p.lat}" data-lon="${p.lon}">${esc(p.name)}, <span class="soft">${esc(p.region)}</span></button>`).join('') : 'No match. Check the spelling, or try the nearest city.';
  } catch { out.textContent = 'The place search couldn’t be reached. Check your connection and try again.'; }
});
view.addEventListener('change', async (e) => {
  const d = e.target.dataset;
  if (d.day) { state.days[d.day][d.mode] = e.target.checked; await setKv('days', state.days); }
  else if (d.time) {
    const [h, m] = e.target.value.split(':').map(Number), next = [...state.times[d.time]];
    next[d.end] = h + m / 60;
    if (!Number.isFinite(next[d.end]) || next[0] >= next[1]) { toast('The end time has to be after the start.'); return render(); }
    state.times[d.time] = next; await setKv('times', state.times);
  } else return;
  replan(); pickMode();
});
// Coming back to the app the next morning should show the new day and a fresh forecast.
let loadedOn = localIso(), loadedAt = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || sheet.open) return;
  const now = localIso();
  if (now !== loadedOn) { loadedOn = state.date = now; replan(); pickMode(); render(); }
  if (Date.now() - loadedAt > 30 * 6e4) { loadedAt = Date.now(); loadWeather(); }
});

const [items, place, hours, days, times, saved] = await Promise.all([allItems(), ...['place', 'hours', 'days', 'times', 'saved'].map(getKv)]);
Object.assign(state, { items, place: place ?? null, hours: hours ?? null, days: days ?? state.days, times: times ?? state.times, saved: saved ?? {} });
replan(); pickMode(); render(); loadWeather();
navigator.storage?.persist?.();
navigator.serviceWorker?.register('/sw.js').catch(() => {});
