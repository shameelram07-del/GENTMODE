// Outfit planner. Pure functions, no DOM: shared by the app and the tests.

export const MODES = ['office', 'gym', 'casual'];
export const SLOTS = ['outerwear', 'layer', 'top', 'bottom', 'shoes', 'accessory'];
const REQUIRED = ['top', 'bottom', 'shoes'];

// type -> [category, default warmth 0-5, default modes]
export const TYPES = {
  tee: ['top', 1, ['casual']],
  'training top': ['top', 1, ['gym']],
  polo: ['top', 1, ['office', 'casual']],
  shirt: ['top', 2, ['office', 'casual']],
  'short-sleeve shirt': ['top', 1, ['casual']],
  knit: ['layer', 3, ['office', 'casual']],
  sweatshirt: ['layer', 3, ['casual']],
  overshirt: ['layer', 2, ['casual']],
  hoodie: ['layer', 3, ['casual', 'gym']],
  waistcoat: ['layer', 2, ['office']],
  blazer: ['outerwear', 2, ['office']],
  jacket: ['outerwear', 3, ['casual']],
  'rain jacket': ['outerwear', 2, ['office', 'casual', 'gym']],
  puffer: ['outerwear', 5, ['casual']],
  coat: ['outerwear', 5, ['office', 'casual']],
  trousers: ['bottom', 2, ['office']],
  chinos: ['bottom', 2, ['office', 'casual']],
  jeans: ['bottom', 3, ['casual']],
  shorts: ['bottom', 0, ['casual']],
  'gym shorts': ['bottom', 0, ['gym']],
  joggers: ['bottom', 2, ['gym', 'casual']],
  'dress shoes': ['shoes', 2, ['office']],
  boots: ['shoes', 3, ['office', 'casual']],
  sneakers: ['shoes', 2, ['casual']],
  trainers: ['shoes', 2, ['gym']],
  tie: ['accessory', 0, ['office']],
  belt: ['accessory', 0, ['office', 'casual']],
  watch: ['accessory', 0, ['office', 'casual']],
  cap: ['accessory', 0, ['casual', 'gym']],
  beanie: ['accessory', 2, ['casual']],
  scarf: ['accessory', 3, ['office', 'casual']],
  umbrella: ['accessory', 0, ['office', 'casual', 'gym']],
};

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const dayNumber = (iso) => Math.round(Date.parse(iso + 'T00:00:00Z') / 864e5);
export const addDays = (iso, n) =>
  new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

export function hsl(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  if (!d) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s, l };
}

// Black, white, grey, navy, denim, tan and brown go with anything.
export function isNeutral(hex) {
  const { h, s, l } = hsl(hex);
  if (s < 0.2 || l < 0.13 || l > 0.9) return true;
  if (h >= 200 && h <= 250 && l < 0.48 && s < 0.7) return true;
  return h >= 18 && h <= 50 && s < 0.62;
}

function colourDistance(a, b) {
  const v = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  const [p, q] = [v(a), v(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / 441;
}

export function colourScore(items) {
  let score = 0;
  const loud = items.filter((i) => !isNeutral(i.color));
  if (loud.length === 1) score += 1.5; // two calm colours and one accent
  for (let i = 0; i < loud.length; i++) {
    for (let j = i + 1; j < loud.length; j++) {
      const gap = Math.abs(hsl(loud[i].color).h - hsl(loud[j].color).h);
      const d = Math.min(gap, 360 - gap);
      score -= d < 28 ? 0.5 : d > 150 ? 1.5 : 4;
    }
  }
  const patterned = items.filter((i) => i.pattern && i.pattern !== 'plain').length;
  if (patterned > 1) score -= 3 * (patterned - 1);
  const top = items.find((i) => i.category === 'top');
  const bottom = items.find((i) => i.category === 'bottom');
  if (top && bottom && colourDistance(top.color, bottom.color) < 0.12) score -= 2;
  return score;
}

// How much clothing the temperature asks for, on the same scale as summed item warmth.
export function warmthNeeded(feels, mode) {
  return clamp((27 - (mode === 'gym' ? feels + 7 : feels)) / 2, 1, 14);
}

const isWet = (w) => w.rainChance >= 45 || w.rainMm >= 0.5;

function scoreOutfit(items, weather, mode, penalty) {
  const warmth = items.reduce(
    (n, i) => n + (i.category === 'accessory' ? 0 : i.category === 'shoes' ? i.warmth * 0.25 : i.warmth), 0);
  const miss = warmth - warmthNeeded(weather.feels, mode);
  let score = -Math.abs(miss) * (miss > 0 ? 1.5 : 1.2);
  score += colourScore(items);
  const outer = items.find((i) => i.category === 'outerwear');
  const shoes = items.find((i) => i.category === 'shoes');
  if (isWet(weather)) {
    if (outer?.waterproof) score += 5;
    if (shoes?.waterproof) score += 1.5;
  } else if (outer?.type === 'rain jacket') score -= 1.5;
  if (mode === 'office' && items.some((i) => i.type === 'shirt')) score += 1;
  if (mode === 'office' && outer?.type === 'blazer' && weather.feels < 24) score += 1.5;
  for (const i of items) score -= penalty.get(i.id) ?? 0;
  return score;
}

// Recently worn or already-planned pieces cost more, tops most of all.
function wearPenalty(item, date, planned) {
  const last = [item.lastWorn, ...(planned.get(item.id) ?? [])].filter(Boolean);
  if (!last.length) return 0;
  const gap = Math.min(...last.map((d) => Math.abs(dayNumber(date) - dayNumber(d))));
  const weight = { top: 9, layer: 3, bottom: 7, outerwear: 0.8, shoes: 0.8, accessory: 0 }[item.category];
  return weight / (gap + 1) ** 0.8;
}

/**
 * Best outfit for one mode and weather window.
 * locks: { slot: itemId | null } pins a slot (null = leave it empty).
 * avoid: Set of outfit signatures already rejected; exclude: Set of item ids.
 */
// Ties are drawn by lot, a new draw each day, so a big wardrobe rotates instead of favouring whatever is listed first.
const draw = (text) => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };
export function planOutfit(items, { mode, weather, date, planned = new Map(), locks = {}, avoid = new Set(), exclude = new Set() }) {
  const penalty = new Map(items.map((i) => [i.id, wearPenalty(i, date, planned)]));
  const need = warmthNeeded(weather.feels, mode), lot = (id) => draw(date + id);
  const pool = {};
  for (const slot of SLOTS) {
    if (slot in locks) {
      pool[slot] = [items.find((i) => i.id === locks[slot]) ?? null];
      continue;
    }
    const usable = items
      .filter((i) => i.category === slot && i.modes.includes(mode) && !i.inWash && !exclude.has(i.id))
      .sort((a, b) => penalty.get(a.id) - penalty.get(b.id) || lot(a.id) - lot(b.id) || (a.id < b.id ? -1 : 1));
    const cap = { top: 12, bottom: 8, shoes: 5, layer: 6, outerwear: 6, accessory: 30 }[slot];
    // Keep wet-weather pieces in the running even when the cap would drop them.
    const kept = usable.slice(0, cap);
    if (isWet(weather)) for (const i of usable.slice(cap)) if (i.waterproof) kept.push(i);
    pool[slot] = REQUIRED.includes(slot) ? (kept.length ? kept : [null]) : [null, ...kept];
  }
  const gaps = REQUIRED.filter((s) => !pool[s][0]);

  let best = null;
  for (const top of pool.top) for (const bottom of pool.bottom) for (const shoes of pool.shoes)
    for (const layer of pool.layer) for (const outerwear of pool.outerwear) {
      const worn = [outerwear, layer, top, bottom, shoes].filter(Boolean);
      if (!worn.length) continue;
      const score = scoreOutfit(worn, weather, mode, penalty);
      if (best && score <= best.score) continue;
      const slots = { outerwear, layer, top, bottom, shoes };
      if (avoid.has(signature(slots))) continue;
      best = { slots, score };
    }
  if (!best) return { slots: {}, gaps, reasons: [], score: -Infinity };
  best.slots.accessory = 'accessory' in locks ? pool.accessory[0] : pickAccessory(pool.accessory, best.slots, weather, mode);
  return { ...best, gaps, reasons: explain(best.slots, weather, mode, need) };
}

function pickAccessory(pool, slots, weather, mode) {
  const worn = Object.values(slots).filter(Boolean);
  const fits = pool.filter((a) => a && a.type !== 'umbrella' && (weather.feels < 9 ? true : a.warmth < 2))
    .filter((a) => a.type !== 'tie' || slots.top?.type === 'shirt')
    .map((a) => ({ a, s: (weather.feels < 9 ? a.warmth * 2 : 0) + colourScore([...worn, a]) + (mode === 'gym' ? -1 : 0) }));
  fits.sort((x, y) => y.s - x.s);
  return fits[0] && fits[0].s > -2 ? fits[0].a : null;
}

export const signature = (slots) =>
  ['outerwear', 'layer', 'top', 'bottom', 'shoes'].map((s) => slots[s]?.id ?? '-').join('|');

function explain(slots, w, mode, need) {
  const out = [];
  const worn = Object.values(slots).filter(Boolean);
  const warmth = worn.reduce((n, i) => n + (i.category === 'shoes' ? i.warmth * 0.25 : i.category === 'accessory' ? 0 : i.warmth), 0);
  if (isWet(w)) {
    out.push(slots.outerwear?.waterproof
      ? `Rain is likely (${w.rainChance}%), so the ${slots.outerwear.name.toLowerCase()} goes on top.`
      : `Rain is likely (${w.rainChance}%) and nothing waterproof suits this fit. Take an umbrella.`);
  }
  if (warmth < need - 2.5) out.push(`This runs light for ${w.feels}°. It's the warmest match you own for this.`);
  else if (mode === 'gym') out.push('Kept light, since you’ll warm up.');
  else if (w.max - w.min >= 7 && (slots.layer || slots.outerwear))
    out.push(`It moves from ${w.min}° to ${w.max}°, so there’s a layer to take off.`);
  else out.push(`Built for a feels-like of ${w.feels}°.`);
  const loud = worn.filter((i) => !isNeutral(i.color));
  if (loud.length === 1) out.push(`The ${loud[0].name.toLowerCase()} is the one accent. Everything else stays neutral.`);
  return out;
}

/** Plan every scheduled fit from `start` for `days` days, spreading pieces across the week. */
export function planDays(items, { start, days, schedule, weatherFor, saved = {} }) {
  const planned = new Map();
  const note = (slots, date) => {
    for (const i of Object.values(slots)) if (i) planned.set(i.id, [...(planned.get(i.id) ?? []), date]);
  };
  const byId = new Map(items.map((i) => [i.id, i]));
  const result = [];
  for (let d = 0; d < days; d++) {
    const date = addDays(start, d);
    const weekday = new Date(date + 'T00:00:00Z').getUTCDay();
    const fits = MODES.filter((m) => schedule[weekday]?.[m]).map((mode) => {
      const [from, to] = schedule[weekday][mode];
      return { mode, from, to };
    }).sort((a, b) => a.from - b.from);
    for (const fit of fits) {
      fit.weather = weatherFor(date, fit.from, fit.to);
      const keep = saved[`${date}|${fit.mode}`];
      const locks = {};
      if (keep) for (const [s, id] of Object.entries(keep.slots)) if (id === null || byId.has(id)) locks[s] = id;
      Object.assign(fit, planOutfit(items, { mode: fit.mode, weather: fit.weather, date, planned, locks }));
      fit.worn = Boolean(keep?.worn);
      note(fit.slots, date);
    }
    result.push({ date, fits });
  }
  return { days: result, planned };
}

/** What to have by the door before leaving. */
export function packList(day) {
  const list = [];
  const wet = day.fits.find((f) => isWet(f.weather));
  if (wet) list.push('Umbrella');
  const first = day.fits[0];
  const gym = day.fits.find((f) => f.mode === 'gym');
  if (gym && gym !== first) {
    const kit = [gym.slots.top, gym.slots.bottom, gym.slots.shoes].filter(Boolean).map((i) => i.name.toLowerCase());
    if (kit.length) list.push(`Gym bag: ${kit.join(', ')}`);
  }
  if (day.fits.some((f) => f.weather.uv >= 3)) list.push('Sunscreen');
  return list;
}
