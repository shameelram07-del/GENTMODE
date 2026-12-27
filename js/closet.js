// The owner's own changes to the catalogue: pieces added, corrected or removed. Pure functions, no DOM.
import { TYPES, MODES, hsl } from './engine.js';

export const PATTERNS = ['plain', 'striped', 'checked', 'printed', 'textured'];
export const KINDS = Object.keys(TYPES).filter((t) => TYPES[t][0] !== 'accessory'); // the figure can't wear accessories yet

export function colourName(hex) {
  const { h, s, l } = hsl(hex), hue = h, sat = s > 1 ? s / 100 : s, light = l > 1 ? l / 100 : l;
  if (light < 0.13) return 'Black';
  if (light > 0.9 || (light > 0.84 && sat < 0.2)) return 'White';
  if (sat < 0.12) return light < 0.35 ? 'Charcoal' : light > 0.7 ? 'Light grey' : 'Grey';
  if (hue < 50 && hue >= 15 && light > 0.72) return 'Cream';
  if (hue < 40 && hue >= 12) return sat > 0.75 && light > 0.42 ? 'Orange' : light < 0.36 ? 'Brown' : 'Tan';
  if (hue < 12 || hue >= 345) return light < 0.3 ? 'Burgundy' : light > 0.7 ? 'Pink' : 'Red';
  if (hue < 65) return light < 0.42 ? 'Olive' : 'Yellow';
  if (hue < 165) return light < 0.3 ? 'Dark green' : 'Green';
  if (hue < 195) return 'Teal';
  if (hue < 255) return light < 0.27 ? 'Navy' : light > 0.65 ? 'Light blue' : 'Blue';
  if (hue < 300) return 'Purple';
  return 'Pink';
}

/** A saved or loaded piece, checked field by field. Returns null if it can't be used. */
export function clean(p) {
  if (!p || typeof p !== 'object' || !KINDS.includes(p.type) || !/^#[0-9a-f]{6}$/i.test(p.color) || !/^[\w-]{1,60}$/.test(p.id)) return null;
  const [category, warmth, usual] = TYPES[p.type], modes = MODES.filter((m) => Array.isArray(p.modes) && p.modes.includes(m));
  return {
    id: p.id, type: p.type, category, warmth, color: p.color.toLowerCase(),
    name: String(p.name ?? '').trim().slice(0, 60) || `${colourName(p.color)} ${p.type}`,
    pattern: PATTERNS.includes(p.pattern) ? p.pattern : 'plain', modes: modes.length ? modes : [...usual],
    waterproof: !!p.waterproof, inWash: !!p.inWash, note: p.inWash ? 'in the wash' : '', mine: true, lastWorn: null,
    photo: typeof p.photo === 'string' && /^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(p.photo) && p.photo.length < 2e5 ? p.photo : null,
  };
}
export function cleanCloset(c) {
  return { own: (Array.isArray(c?.own) ? c.own : []).map(clean).filter(Boolean), gone: (Array.isArray(c?.gone) ? c.gone : []).filter((g) => typeof g === 'string') };
}

/** Catalogue plus the owner's changes. A stand-in steps aside for each occasion a piece of theirs now covers. */
export function closet(catalogue, { own, gone }) {
  const changed = new Map(own.map((i) => [i.id, i])), out = [...own.filter((i) => !catalogue.some((c) => c.id === i.id))];
  for (const c of catalogue) {
    if (gone.includes(c.id)) continue;
    if (changed.has(c.id)) { out.push(changed.get(c.id)); continue; }
    const modes = c.note !== 'stand-in' ? c.modes : c.modes.filter((m) => !own.some((i) => i.category === c.category && i.modes.includes(m)));
    if (modes.length) out.push({ ...c, modes, inWash: false, lastWorn: null });
  }
  return out;
}
