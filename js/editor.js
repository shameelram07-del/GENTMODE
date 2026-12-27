// Adding, correcting and removing clothes. Photos are shrunk here and never leave the device.
import { TYPES } from './engine.js';
import { KINDS, PATTERNS, clean, cleanCloset, colourName } from './closet.js';

const $ = (id) => document.getElementById(id);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const GROUPS = { shoes: 'Shoes', top: 'Shirts and tees', bottom: 'Trousers and shorts', layer: 'Knits and layers', outerwear: 'Outerwear' };
const hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

async function read(file) {
  const img = new Image(), url = URL.createObjectURL(file);
  try {
    img.src = url; await img.decode();
    const k = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight)), c = $('shot');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, c.width, c.height);
  } finally { URL.revokeObjectURL(url); }
}
/** Most common colour in part of the photo. */
function colourAt(x, y, r) {
  const c = $('shot'), l = Math.max(0, Math.round(x - r)), t = Math.max(0, Math.round(y - r)), w = Math.max(1, Math.min(c.width - l, Math.round(r * 2))), h = Math.max(1, Math.min(c.height - t, Math.round(r * 2)));
  const px = c.getContext('2d').getImageData(l, t, w, h).data, bins = new Map();
  for (let i = 0; i < px.length; i += 4) {
    const key = (px[i] >> 5) * 64 + (px[i + 1] >> 5) * 8 + (px[i + 2] >> 5), b = bins.get(key) ?? [0, 0, 0, 0];
    b[0]++; b[1] += px[i]; b[2] += px[i + 1]; b[3] += px[i + 2]; bins.set(key, b);
  }
  const b = [...bins.values()].sort((a, z) => z[0] - a[0])[0];
  return hex(b[1] / b[0], b[2] / b[0], b[3] / b[0]);
}
function thumbnail() {
  const s = $('shot'), c = document.createElement('canvas'), ratio = 54 / 66; c.width = 162; c.height = 198;
  const w = Math.min(s.width, s.height * ratio), h = w / ratio;
  c.getContext('2d').drawImage(s, (s.width - w) / 2, (s.height - h) / 2, w, h, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.78);
}

export function editor({ changes, update, catalogue }) {
  const box = $('piece'), modes = [...document.querySelectorAll('[name=mode]')];
  for (const [k, title] of Object.entries(GROUPS)) {
    const g = document.createElement('optgroup'); g.label = title;
    for (const t of KINDS.filter((t) => TYPES[t][0] === k)) g.append(new Option(cap(t), t));
    $('kind').append(g);
  }
  $('pattern').append(...PATTERNS.map((p) => new Option(cap(p), p)));
  let item = null, queue = [], count = 1, at = 1, shot = false, named = false, chose = false, sure = false, lastKind = 'sneakers';

  const suggest = () => { if (!named) $('title').value = `${colourName($('colour').value)} ${$('kind').value}`; };
  const setModes = (list) => modes.forEach((m) => { m.checked = list.includes(m.value); });
  function fill(i) {
    item = i; shot = false; sure = false; named = !!i; chose = !!i;
    $('kind').value = i?.type ?? lastKind; $('colour').value = i?.color ?? '#2b2b2e'; $('pattern').value = i?.pattern ?? 'plain';
    setModes(i?.modes ?? TYPES[$('kind').value][2]); $('rainproof').checked = i ? !!i.waterproof : $('kind').value === 'rain jacket'; $('wash').checked = !!i?.inWash;
    $('title').value = i?.name ?? ''; suggest();
    $('shot').hidden = true; $('piecenote').textContent = ''; $('remove').hidden = !i; $('remove').textContent = 'Remove';
    $('pick').textContent = i ? (i.photo ? 'Change photo' : 'Add a photo') : 'Add photos'; $('photos').multiple = !i;
    $('shotnote').textContent = i ? 'The photo shows in your list, and sets the colour on the figure.' : 'One piece in each photo. Choose several to add them one after another.';
    if (i?.photo) { const p = new Image(); p.onload = () => { if (item !== i || shot) return; const c = $('shot'); c.width = p.width; c.height = p.height; c.getContext('2d', { willReadFrequently: true }).drawImage(p, 0, 0); c.hidden = false; }; p.src = i.photo; }
    titles();
  }
  function titles() {
    $('piecetitle').textContent = item ? 'Edit this piece' : count > 1 ? `Piece ${at} of ${count}` : 'Add clothes';
    $('keep').textContent = queue.length ? 'Save and next' : 'Save'; $('skip').textContent = queue.length ? 'Skip' : 'Cancel';
  }
  async function take(file) {
    try {
      await read(file); shot = true; $('shot').hidden = false; $('piecenote').textContent = '';
      $('colour').value = colourAt($('shot').width / 2, $('shot').height / 2, Math.min($('shot').width, $('shot').height) * 0.22);
      $('shotnote').textContent = 'Colour wrong? Tap the cloth in the photo.'; suggest();
    } catch { $('piecenote').textContent = `${file.name} couldn’t be opened. Try a JPEG or PNG, or take a new photo.`; }
  }
  function next() {
    if (!queue.length) return box.close();
    const f = queue.shift(); at++; fill(null); box.scrollTop = 0; return take(f);
  }
  $('add').onclick = () => { queue = []; count = at = 1; fill(null); box.showModal(); };
  box.addEventListener('close', () => { queue = []; });
  $('pick').onclick = () => $('photos').click();
  $('photos').onchange = () => {
    const files = [...$('photos').files]; $('photos').value = '';
    if (!files.length) return;
    if (!item) { queue = files.slice(1); count = files.length; at = 1; titles(); }
    take(files[0]);
  };
  $('shot').onclick = (e) => {
    const c = $('shot'), r = c.getBoundingClientRect(), k = c.width / r.width;
    $('colour').value = colourAt((e.clientX - r.left) * k, (e.clientY - r.top) * k, Math.max(3, c.width * 0.02)); suggest();
  };
  $('kind').onchange = () => { if (!item) lastKind = $('kind').value; if (!chose) setModes(TYPES[$('kind').value][2]); if ($('kind').value === 'rain jacket') $('rainproof').checked = true; suggest(); };
  $('colour').oninput = suggest;
  $('title').oninput = () => { named = !!$('title').value.trim(); };
  modes.forEach((m) => { m.onchange = () => { chose = true; }; });
  $('skip').onclick = next;
  $('pieceform').onsubmit = (e) => {
    e.preventDefault();
    const picked = modes.filter((m) => m.checked).map((m) => m.value);
    if (!picked.length) { $('piecenote').textContent = 'Choose at least one place to wear it.'; return; }
    const p = clean({ id: item?.id ?? `own-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, type: $('kind').value, color: $('colour').value, pattern: $('pattern').value,
      name: $('title').value, modes: picked, waterproof: $('rainproof').checked, inWash: $('wash').checked, photo: shot ? thumbnail() : item?.photo });
    const { own, gone } = changes(), had = own.some((i) => i.id === p.id);
    if (!update({ own: had ? own.map((i) => (i.id === p.id ? p : i)) : [p, ...own], gone }, p.id)) { $('piecenote').textContent = 'This couldn’t be saved. The browser’s storage is full or turned off, which is usual in a private window.'; return; }
    next();
  };
  $('remove').onclick = () => {
    if (!sure) { sure = true; $('remove').textContent = 'Yes, remove it'; return; }
    const { own, gone } = changes(), { id } = item;
    if (!update({ own: own.filter((i) => i.id !== id), gone: catalogue.some((c) => c.id === id) ? [...new Set([...gone, id])] : gone })) { $('piecenote').textContent = 'This couldn’t be removed, because the browser’s storage is turned off.'; return; }
    box.close();
  };

  $('save').onclick = () => {
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify({ gentmode: 1, ...changes() })], { type: 'application/json' }));
    a.href = url; a.download = 'gentmode-clothes.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    $('copynote').textContent = 'Saved as gentmode-clothes.json. Send it to your other device, then choose Load a copy there.';
  };
  $('load').onclick = () => $('copy').click();
  $('copy').onchange = async () => {
    const f = $('copy').files[0]; $('copy').value = '';
    if (!f) return;
    try {
      const raw = JSON.parse(await f.text());
      if (raw?.gentmode !== 1) throw new Error('not a copy');
      // Add to what is here; the loaded copy wins where both changed the same piece.
      const got = cleanCloset(raw), mine = changes(), ids = new Set(got.own.map((i) => i.id));
      const next = { own: [...got.own, ...mine.own.filter((i) => !ids.has(i.id) && !got.gone.includes(i.id))], gone: [...new Set([...mine.gone.filter((g) => !ids.has(g)), ...got.gone])] };
      $('copynote').textContent = update(next) ? `Loaded ${got.own.length} ${got.own.length === 1 ? 'piece' : 'pieces'}.` : 'There isn’t room on this device to load that copy.';
    } catch { $('copynote').textContent = 'That file isn’t a Gentmode copy. Choose the gentmode-clothes.json file you saved.'; }
  };
  return { open(i) { queue = []; count = at = 1; fill(i); box.showModal(); } };
}
