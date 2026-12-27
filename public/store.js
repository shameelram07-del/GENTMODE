// Everything stays on this device, in IndexedDB.
import { TYPES, MODES } from './engine.js';

const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('gentmode', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('items', { keyPath: 'id' }); r.result.createObjectStore('kv'); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
let db;
async function run(store, mode, fn) {
  db ??= open();
  const tx = (await db).transaction(store, mode), req = fn(tx.objectStore(store));
  return new Promise((ok, no) => {
    tx.oncomplete = () => ok(req?.result);
    tx.onerror = tx.onabort = () => no(tx.error);
  });
}
export const allItems = () => run('items', 'readonly', (s) => s.getAll());
export const putItems = (items) => run('items', 'readwrite', (s) => { items.forEach((i) => s.put(i)); });
export const removeItems = (ids) => run('items', 'readwrite', (s) => { ids.forEach((i) => s.delete(i)); });
export const getKv = (k) => run('kv', 'readonly', (s) => s.get(k));
export const setKv = (k, v) => run('kv', 'readwrite', (s) => s.put(v, k));

/** Coerce anything from a scan or a backup file into a safe item, or null. */
export function cleanItem(x) {
  if (!x || !Object.hasOwn(TYPES, x.type) || !/^#[0-9a-f]{6}$/i.test(x.color)) return null;
  const [category, warmth, modes] = TYPES[x.type];
  const m = Array.isArray(x.modes) ? MODES.filter((k) => x.modes.includes(k)) : [];
  const day = (d) => (/^\d{4}-\d\d-\d\d$/.test(d) ? d : null);
  return {
    id: /^[\w-]{1,64}$/.test(x.id) ? x.id : crypto.randomUUID(),
    name: String(x.name || x.type).slice(0, 60), type: x.type, category, color: x.color.toLowerCase(),
    pattern: ['striped', 'checked', 'printed', 'textured'].includes(x.pattern) ? x.pattern : 'plain',
    warmth: Number.isFinite(x.warmth) ? Math.min(5, Math.max(0, Math.round(x.warmth))) : warmth,
    waterproof: x.waterproof === true, modes: m.length ? m : [...modes],
    inWash: x.inWash === true, lastWorn: day(x.lastWorn), wears: Number.isInteger(x.wears) ? x.wears : 0,
    image: /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x.image) ? x.image : null,
    check: x.check === true, sample: x.sample === true,
  };
}
