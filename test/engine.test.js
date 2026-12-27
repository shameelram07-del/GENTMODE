import test from 'node:test';
import assert from 'node:assert/strict';
import { planOutfit, planDays, packList, isNeutral, colourScore, TYPES } from '../public/engine.js';
import { parseForecast, windowWeather } from '../public/weather.js';
import { sampleWardrobe } from '../public/sample.js';

const W = (o = {}) => ({ feels: 17, min: 15, max: 19, rainChance: 0, rainMm: 0, wind: 5, uv: 1, known: true, ...o });
const items = sampleWardrobe();
const date = '2026-12-28'; // a Monday
const warm = (r) => Object.values(r.slots).filter((i) => i && i.category !== 'accessory').reduce((n, i) => n + i.warmth, 0);

test('every mode gets a complete fit made only of pieces for that mode', () => {
  for (const mode of ['office', 'gym', 'casual']) {
    const r = planOutfit(items, { mode, weather: W(), date });
    assert.deepEqual(r.gaps, []);
    for (const s of ['top', 'bottom', 'shoes']) assert.ok(r.slots[s], `${mode} ${s}`);
    for (const i of Object.values(r.slots)) if (i) assert.ok(i.modes.includes(mode), i.name);
  }
});

test('cold days are dressed warmer than hot days', () => {
  for (const mode of ['office', 'casual']) {
    const cold = planOutfit(items, { mode, date, weather: W({ feels: 2, min: 0, max: 5 }) });
    const hot = planOutfit(items, { mode, date, weather: W({ feels: 28, min: 25, max: 31 }) });
    assert.ok(warm(cold) >= warm(hot) + 4, `${mode} ${warm(cold)} vs ${warm(hot)}`);
    assert.ok(cold.slots.outerwear);
    assert.ok(!hot.slots.layer);
  }
});

test('rain brings out something waterproof, or says there is nothing', () => {
  const wet = W({ feels: 13, rainChance: 80, rainMm: 2 });
  assert.ok(planOutfit(items, { mode: 'office', weather: wet, date }).slots.outerwear.waterproof);
  const dryOnly = items.map((i) => ({ ...i, waterproof: false }));
  const r = planOutfit(dryOnly, { mode: 'office', weather: wet, date });
  assert.match(r.reasons.join(' '), /umbrella/i);
});

test('pieces in the wash are skipped and gaps are reported', () => {
  const washed = items.map((i) => ({ ...i, inWash: i.category === 'top' && i.modes.includes('gym') }));
  assert.deepEqual(planOutfit(washed, { mode: 'gym', weather: W(), date }).gaps, ['top']);
  assert.deepEqual(planOutfit([], { mode: 'gym', weather: W(), date }).gaps, ['top', 'bottom', 'shoes']);
});

test('locks, excludes and rejected outfits are respected', () => {
  const a = planOutfit(items, { mode: 'casual', weather: W(), date });
  const b = planOutfit(items, {
    mode: 'casual', weather: W(), date, exclude: new Set([a.slots.top.id]),
    locks: { bottom: a.slots.bottom.id, shoes: a.slots.shoes.id, layer: null, outerwear: null },
  });
  assert.notEqual(b.slots.top.id, a.slots.top.id);
  assert.equal(b.slots.bottom.id, a.slots.bottom.id);
  assert.equal(b.slots.layer, null);
});

test('office tops are not repeated on consecutive days', () => {
  const schedule = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, { office: [8, 17] }]));
  const { days } = planDays(items, { start: date, days: 5, schedule, weatherFor: () => W() });
  const tops = days.map((d) => d.fits[0].slots.top.id);
  tops.slice(1).forEach((t, i) => assert.notEqual(t, tops[i]));
});

test('saved choices survive replanning, even after going in the wash', () => {
  const top = items.find((i) => i.category === 'top' && i.modes.includes('office'));
  const washed = items.map((i) => (i.id === top.id ? { ...i, inWash: true } : i));
  const { days } = planDays(washed, {
    start: date, days: 1, schedule: { 1: { office: [8, 17] } }, weatherFor: () => W(),
    saved: { [`${date}|office`]: { slots: { top: top.id }, worn: true } },
  });
  assert.equal(days[0].fits[0].slots.top.id, top.id);
  assert.equal(days[0].fits[0].worn, true);
});

test('pack list covers gym after work and rain', () => {
  const { days } = planDays(items, {
    start: date, days: 1, schedule: { 1: { office: [8, 17], gym: [17.5, 19] } },
    weatherFor: (_, from) => W(from > 12 ? { rainChance: 90 } : {}),
  });
  const list = packList(days[0]).join(' ');
  assert.match(list, /Umbrella/);
  assert.match(list, /Gym bag/);
});

test('colour rules: neutrals, one accent, clashes', () => {
  for (const c of ['#111111', '#ffffff', '#1f2a44', '#b99a6b', '#808080']) assert.ok(isNeutral(c), c);
  for (const c of ['#c0392b', '#2e8b57', '#f1c40f']) assert.ok(!isNeutral(c), c);
  const at = (category, color) => ({ category, color });
  assert.ok(colourScore([at('top', '#c0392b'), at('bottom', '#1f2a44')]) > colourScore([at('top', '#c0392b'), at('bottom', '#2e8b57')]));
});

test('a large wardrobe plans a week quickly', () => {
  const big = Array.from({ length: 8 }, (_, n) => items.map((i) => ({ ...i, id: `${i.id}-${n}` }))).flat();
  const day = { office: [8, 17], gym: [17.5, 19], casual: [19, 22] };
  const t = performance.now();
  planDays(big, { start: date, days: 7, schedule: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, day])), weatherFor: () => W() });
  assert.ok(performance.now() - t < 3000);
});

test('forecast parsing and time windows', () => {
  const time = Array.from({ length: 24 }, (_, h) => `2026-12-28T${String(h).padStart(2, '0')}:00`);
  const hours = parseForecast({ hourly: {
    time, temperature_2m: time.map((_, h) => h), apparent_temperature: time.map((_, h) => (h === 23 ? null : h)),
    precipitation_probability: time.map((_, h) => (h === 10 ? 70 : 0)), precipitation: time.map(() => 0),
    wind_speed_10m: time.map(() => 10), uv_index: time.map(() => 0),
  } });
  const w = windowWeather(hours, date, 8, 12);
  assert.deepEqual([w.min, w.max, w.rainChance, w.known], [8, 11, 70, true]);
  assert.equal(windowWeather(hours, date, 17.5, 18).min, 17);
  assert.equal(windowWeather(hours, '2027-01-30', 8, 12).known, false);
});

test('sample pieces use known types', () => items.forEach((i) => assert.equal(TYPES[i.type][0], i.category)));
