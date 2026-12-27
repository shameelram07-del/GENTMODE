// Turns a wardrobe video or photos into frames, crops and colours. Runs entirely in the browser.
const once = (el, ok, ms = 15000) => new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('This video couldn’t be read. Try recording it again, or use photos.')), ms);
  el.addEventListener(ok, () => { clearTimeout(t); res(); }, { once: true });
  el.addEventListener('error', () => { clearTimeout(t); rej(new Error('This file couldn’t be opened. Try an MP4 or MOV video, or JPEG photos.')); }, { once: true });
});

function draw(src, w, h, maxEdge) {
  const k = Math.min(1, maxEdge / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d', { willReadFrequently: true }).drawImage(src, 0, 0, c.width, c.height);
  return c;
}

// Variance of brightness steps: blurry frames from a moving camera score low.
function sharpness(canvas) {
  const c = draw(canvas, canvas.width, canvas.height, 240);
  const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
  let sum = 0;
  for (let i = 4; i < data.length; i += 4) sum += (data[i + 1] - data[i - 3]) ** 2;
  return sum / data.length;
}

export async function framesFrom(files, onFrame = () => {}) {
  const frames = [], videos = files.filter((f) => f.type.startsWith('video/')), photos = files.filter((f) => !f.type.startsWith('video/'));
  for (const f of photos.slice(0, 20)) {
    const url = URL.createObjectURL(f), img = new Image();
    try {
      const ready = once(img, 'load'); img.src = url; await ready;
      frames.push(draw(img, img.naturalWidth, img.naturalHeight, 1900)); // under the API's resize limit, so boxes line up
      onFrame(frames.at(-1), frames.length);
    } finally { URL.revokeObjectURL(url); }
  }
  for (const f of videos) {
    const room = 20 - frames.length;
    if (room <= 0) break;
    const v = document.createElement('video'), url = URL.createObjectURL(f);
    Object.assign(v, { muted: true, playsInline: true, preload: 'auto' });
    try {
      const ready = once(v, 'loadeddata'); v.src = url; await ready;
      const length = Number.isFinite(v.duration) ? v.duration : 20;
      const count = Math.min(room, 16, Math.max(3, Math.ceil(length / 1.5)));
      for (let n = 0; n < count; n++) {
        let best = null;
        for (const part of [0.25, 0.5, 0.75]) {
          const done = once(v, 'seeked');
          v.currentTime = Math.min(length - 0.05, ((n + part) * length) / count);
          await done;
          const c = draw(v, v.videoWidth, v.videoHeight, 1280), s = sharpness(c);
          if (!best || s > best.s) best = { c, s };
        }
        frames.push(best.c);
        onFrame(best.c, frames.length);
      }
    } finally { v.removeAttribute('src'); URL.revokeObjectURL(url); }
  }
  if (!frames.length) throw new Error('No video or photos were found in that selection.');
  return frames;
}

export const toUpload = (c) => ({ data: c.toDataURL('image/jpeg', 0.82).split(',')[1], width: c.width, height: c.height });

export function cropImage(canvas, { x1, y1, x2, y2 }, edge = 360) {
  const lim = (v, m) => Math.min(m, Math.max(0, v));
  const x = lim(Math.min(x1, x2), canvas.width - 8), y = lim(Math.min(y1, y2), canvas.height - 8);
  const w = Math.max(8, lim(Math.max(x1, x2), canvas.width) - x), h = Math.max(8, lim(Math.max(y1, y2), canvas.height) - y);
  const k = Math.min(1, edge / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  c.getContext('2d', { willReadFrequently: true }).drawImage(canvas, x, y, w, h, 0, 0, c.width, c.height);
  return c;
}

/** Most common colour in the middle of a crop. */
export function mainColour(canvas) {
  const { width: w, height: h } = canvas, px = canvas.getContext('2d').getImageData(0, 0, w, h).data, bins = new Map();
  for (let y = Math.floor(h * 0.2); y < h * 0.8; y += 2) for (let x = Math.floor(w * 0.2); x < w * 0.8; x += 2) {
    const i = (y * w + x) * 4, key = (px[i] >> 5) * 64 + (px[i + 1] >> 5) * 8 + (px[i + 2] >> 5);
    const b = bins.get(key) ?? [0, 0, 0, 0];
    b[0]++; b[1] += px[i]; b[2] += px[i + 1]; b[3] += px[i + 2];
    bins.set(key, b);
  }
  const top = [...bins.values()].sort((a, b) => b[0] - a[0])[0] ?? [1, 128, 128, 128];
  return '#' + top.slice(1).map((v) => Math.round(v / top[0]).toString(16).padStart(2, '0')).join('');
}

/** Dots that scatter, then settle into the frame being read. Returns { show(frame), stop() }. */
export function dotScreen(canvas) {
  const ctx = canvas.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const COLS = 64, ROWS = 80, cell = canvas.width / COLS;
  const dots = Array.from({ length: COLS * ROWS }, (_, i) => ({
    x: Math.random() * canvas.width, y: Math.random() * canvas.height, r: 1,
    tx: (i % COLS + 0.5) * cell, ty: (Math.floor(i / COLS) + 0.5) * cell, tr: 1, ease: 0.04 + Math.random() * 0.08,
  }));
  let raf = 0;
  const paint = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#e9edf3';
    for (const d of dots) {
      const e = still ? 1 : d.ease;
      d.x += (d.tx - d.x) * e; d.y += (d.ty - d.y) * e; d.r += (d.tr - d.r) * e;
      if (d.r > 0.35) ctx.fillRect(d.x - d.r, d.y - d.r, d.r * 2, d.r * 2);
    }
    if (!still) raf = requestAnimationFrame(paint);
  };
  paint();
  return {
    show(frame) {
      const t = document.createElement('canvas'); t.width = COLS; t.height = ROWS;
      const c = t.getContext('2d'), k = Math.max(COLS / frame.width, ROWS / frame.height);
      c.drawImage(frame, (COLS - frame.width * k) / 2, (ROWS - frame.height * k) / 2, frame.width * k, frame.height * k);
      const px = c.getImageData(0, 0, COLS, ROWS).data;
      dots.forEach((d, i) => {
        const l = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) / 255;
        d.tr = l * cell * 0.5;
        if (!still) { d.x += (Math.random() - 0.5) * 90; d.y += (Math.random() - 0.5) * 90; }
      });
      if (still) paint();
    },
    stop: () => cancelAnimationFrame(raf),
  };
}
