// The mannequin and every garment, sculpted as distance fields and meshed in the browser.
// Units are metres, y is up, the figure faces +z.
import * as THREE from 'three';

const { min, max, abs, sqrt, sin, cos, exp, PI } = Math;
const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const step = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const ball = (x, y, z, r) => sqrt(x * x + y * y + z * z) - r;
const egg = (x, y, z, a, b, c) => {
  const k = sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2), g = sqrt((x / a / a) ** 2 + (y / b / b) ** 2 + (z / c / c) ** 2);
  return g ? (k * (k - 1)) / g : -min(a, b, c);
};
// Tapered limb from a to b. Also reports how far along the point sits.
let along = 0;
const limb = (x, y, z, a, b, ra, rb) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const t = ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz);
  along = t;
  const c = clamp01(t);
  return ball(x - a[0] - dx * c, y - a[1] - dy * c, z - a[2] - dz * c, mix(ra, rb, c));
};
// Smooth curve through rows of [y, halfWidth, halfDepth, zCentre], sampled once into a table.
const profile = (rows) => {
  rows = [...rows].sort((a, b) => a[0] - b[0]);
  const lo = rows[0][0], hi = rows.at(-1)[0], N = 160, table = [];
  for (let i = 0; i <= N; i++) {
    const y = mix(lo, hi, i / N);
    let k = 0;
    while (k < rows.length - 2 && y > rows[k + 1][0]) k++;
    const p = [rows[max(k - 1, 0)], rows[k], rows[k + 1], rows[min(k + 2, rows.length - 1)]], t = clamp01((y - p[1][0]) / (p[2][0] - p[1][0]));
    table.push([1, 2, 3].map((c) => {
      const [a, b, d, e] = p.map((r) => r[c]);
      return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t ** 3);
    }));
  }
  return (x, y, z, grow = 0) => {
    const f = clamp01((y - lo) / (hi - lo)) * N, i = min(N - 1, f | 0), t = f - i, A = table[i], B = table[i + 1];
    const a = mix(A[0], B[0], t) + grow, b = mix(A[1], B[1], t) + grow, zz = z - mix(A[2], B[2], t);
    const e = 2.35, q = (abs(x / a) ** e + abs(zz / b) ** e) ** (1 / e); // a touch squarer than an ellipse, like a ribcage
    const side = (q - 1) * min(a, b) * (q > 1 ? 0.92 : 1);
    return max(side, y - hi, lo - y);
  };
};

export const SHOULDER = [0.17, 1.404, -0.014], ELBOW = [0.252, 1.135, -0.03], WRIST = [0.283, 0.885, 0.035];
export const HIP = [0.086, 0.92, -0.004], KNEE = [0.104, 0.5, 0.012], ANKLE = [0.118, 0.085, -0.022];
const TORSO = [[0.84, 0.13, 0.095, -0.01], [0.94, 0.166, 0.115, -0.014], [1.04, 0.152, 0.104, -0.002], [1.12, 0.138, 0.095, 0.004],
  [1.22, 0.15, 0.106, 0.004], [1.32, 0.17, 0.12, 0.002], [1.4, 0.172, 0.112, -0.006], [1.455, 0.142, 0.085, -0.014], [1.495, 0.085, 0.062, -0.016], [1.53, 0.054, 0.053, -0.01]];
export const torso = profile(TORSO);

export const arm = (x, y, z, r0, r1, r2, k = 0.03) => {
  const u = limb(x, y, z, SHOULDER, ELBOW, r0, r1), tu = along;
  const f = limb(x, y, z, ELBOW, WRIST, r1, r2), tf = along;
  along = min(tu, 1) + max(tf, 0);
  return smin(u, f, k);
};
export const armAlong = () => along;
export const leg = (x, y, z, r0, r1, r2, k = 0.04) =>
  smin(limb(x, y, z, HIP, KNEE, r0, r1), limb(x, y, z, KNEE, ANKLE, r1, r2), k);

// The slope from neck to shoulder point.
const yoke = (x, y, z, g) => limb(x, y, z, [0.03, 1.492, -0.024], [0.168, 1.418, -0.016], 0.034 + g, 0.04 + g);

function body(x, y, z) {
  x = abs(x);
  let d = torso(x, y, z);
  d = smin(d, limb(x, y, z, [0, 1.47, -0.018], [0, 1.62, 0.004], 0.056, 0.051), 0.05);
  // An abstract head: an egg with a jaw plane, no features.
  d = smin(d, smin(egg(x, y - 1.73, z - 0.006, 0.075, 0.105, 0.096), egg(x, y - 1.672, z - 0.03, 0.054, 0.066, 0.064), 0.05), 0.022);
  d = smin(d, yoke(x, y, z, 0), 0.05);
  const a = arm(x, y, z, 0.051, 0.039, 0.025);
  d = smin(d, a, 0.055);
  let l = leg(x, y, z, 0.083, 0.055, 0.036);
  l = smin(l, egg(x - 0.112, y - 0.35, z + 0.018, 0.05, 0.13, 0.053), 0.05);
  return smin(d, l, 0.035);
}

const FINGERS = [[0.03, 0.082, 0.0088], [0.011, 0.092, 0.0092], [-0.008, 0.086, 0.0088], [-0.025, 0.068, 0.0078]];
function hand(x, y, z) {
  x = abs(x);
  let d = smin(limb(x, y, z, ELBOW, WRIST, 0.039, 0.025), egg(x - 0.287, y - 0.832, z - 0.052, 0.0165, 0.05, 0.036), 0.025);
  for (const [dz, len, r] of FINGERS) {
    const a = [0.288, 0.805, 0.056 + dz], b = [0.29, 0.805 - len * 0.5, 0.062 + dz], c = [0.281, 0.805 - len, 0.062 + dz * 0.9];
    d = smin(d, smin(limb(x, y, z, a, b, r, r * 0.92), limb(x, y, z, b, c, r * 0.92, r * 0.72), 0.004), 0.008);
  }
  return smin(d, smin(limb(x, y, z, [0.279, 0.848, 0.076], [0.268, 0.806, 0.1], 0.0125, 0.0095), limb(x, y, z, [0.268, 0.806, 0.1], [0.264, 0.776, 0.106], 0.0095, 0.0072), 0.004), 0.014);
}

// ---------- cloth ----------
// Soft creases. `s` is a distance along the cloth, the rest breaks up the repetition.
const crease = (s, a, b) => {
  const gate = 0.5 + 0.5 * sin(a * 0.8 + b * 0.6 + s * 0.23); // folds start and stop, never full rings
  const w = sin(s + 2.2 * sin(a * 0.9) + 1.4 * sin(b + 1.3));
  return (w > 0 ? w ** 1.6 : -0.45 * (-w) ** 0.8) * gate;
};

/** Top half. o: { ease, hem, sleeve (0-2 along the arm), r: sleeve radii, neck, open, v, tuck, quilt, rib } */
function upper(o) {
  const e = o.ease, h = o.hem, w = e * 0.7 + o.hip;
  const low = o.tuck ? [[0.93, 0.168, 0.118, -0.012], [1.0, 0.16, 0.112, -0.004], [1.05, 0.163 + e * 0.6, 0.114 + e * 0.6, 0.002]]
    : [[h - 0.06, 0.177 + w + o.flare, 0.13 + w + o.flare, -0.01], [h, 0.177 + w + o.flare, 0.13 + w + o.flare, -0.01], [0.98, 0.168 + e * 0.9 + o.hip, 0.121 + e * 0.9 + o.hip, -0.005]];
  const form = profile([...low.filter((r) => r[0] < 1.06), [1.12, 0.156 + e - o.waist, 0.111 + e - o.waist, 0.004], [1.22, 0.163 + e, 0.117 + e, 0.005], [1.32, 0.174 + e, 0.124 + e, 0.003],
    [1.4, 0.175 + e, 0.115 + e, -0.006], [1.455, 0.14 + e * 0.8, 0.088 + e * 0.8, -0.014], [1.5, 0.08 + e * 0.6, 0.066 + e * 0.6, -0.016], [1.56, 0.056 + e * 0.5, 0.056 + e * 0.5, -0.01]]);
  const [r0, r1, r2] = o.r;
  const field = (sx, y, z) => {
    const x = abs(sx), side = sx < 0 ? 2.3 : 0;
    let t = form(x, y, z);
    if (o.quilt) t -= o.quilt * sqrt(sqrt(sin((y - 0.02) * PI / 0.082) ** 2 + 0.012));
    else {
      const drape = step(1.36, 1.05, y);
      t -= o.fold * drape * crease(x * 38 + y * 26 + side, y * 9 + side, z * 14);
      t -= o.fold * 0.8 * step(0.1, 0.17, x) * step(1.2, 1.36, y) * crease((x * 0.7 + y) * 60, z * 18 + side, x * 10);
    }
    let a = arm(x, y, z, r0, r1, r2, 0.02);
    const s = along;
    if (o.quilt) a -= o.quilt * 0.75 * sqrt(sqrt(sin(s * PI * 3.6) ** 2 + 0.012));
    else a -= o.fold * (0.25 + 0.9 * exp(-(((s - 1.02) / 0.28) ** 2)) + 0.6 * step(1.5, 1.8, s)) * crease(s * 17 + z * 34 + side, x * 14 + side, z * 20);
    if (o.cuff && s > 1.8) a += o.cuff * step(1.82, 1.88, s);
    t = smin(t, yoke(x, y, z, e * 0.85 + (o.quilt ? 0.006 : 0)), 0.045);
    if (o.sleeve < 1) a = max(a, (s - o.sleeve - 0.07) * 0.28);
    t = smin(t, a, 0.032);
    if (o.rib) t += o.rib * step(h + 0.055, h + 0.035, y) * (x < 0.23 ? 1 : 0);
    return t;
  };
  // Where the cloth stops: hem, sleeve ends, neckline, front opening. Negative means cloth.
  const cut = (sx, y, z) => {
    const x = abs(sx);
    const ad = arm(x, y, z, r0, r1, r2), s = along, out = form(x, y, z), isArm = s > 0.3 && ad < out;
    let c = isArm ? (o.sleeve < 1 ? min((s - o.sleeve) * 0.28, out - 0.007) : (s - o.sleeve) * 0.28) : // a short sleeve ends without cutting into the side of the body
      h - y + (o.curve ? -o.curve * step(0.05, 0.18, x) + o.curve * 0.4 : 0);
    if (y > 1.38) c = max(c, (1 - Math.hypot(x / o.neck[0], (z + 0.012) / (z > -0.012 ? o.neck[1] : o.neck[2]))) * 0.07);
    if (o.v && z > 0) c = max(c, min(mix(0, 0.078, clamp01((y - o.v) / (1.47 - o.v))) - x, y - o.v + 0.001));
    if (o.open && z > 0) c = max(c, o.open(y) - x);
    return c;
  };
  return { field, cut, neck: o.neck, r: o.r, ease: e, sleeve: o.sleeve, box: [[-0.42, h - 0.03, -0.24], [0.42, 1.6, 0.24]] };
}

function lower(o) {
  const waist = profile([[0.74, 0.1, 0.07, -0.01], [0.82, 0.16, 0.112, -0.012], [0.9, 0.179, 0.129, -0.013], [0.97, 0.175, 0.125, -0.009], [1.03, 0.167, 0.119, -0.003], [1.08, 0.166, 0.118, -0.001]]);
  const [r0, r1, r2] = o.r;
  const field = (sx, y, z) => {
    const x = abs(sx), side = sx < 0 ? 1.9 : 0;
    let l = leg(x, y, z, r0, r1, r2, 0.012);
    const knee = exp(-(((y - 0.5) / 0.1) ** 2)), stack = step(0.3, 0.1, y), seat = exp(-(((y - 0.83) / 0.07) ** 2));
    l -= o.fold * (0.12 + knee * 0.9 + stack * o.stack + seat * 0.8) * crease(y * 44 + (x - 0.1) * 40 * (seat * 1.6 + 0.4) + z * 22 + side, z * 13 + side, y * 7 + x * 12);
    if (o.sharp) l -= 0.006 * exp(-(((x - mix(0.118, 0.088, clamp01(y))) / 0.011) ** 2)) * step(0.94, 0.8, y);
    if (o.cinch) l += o.cinch * step(o.end + 0.06, o.end + 0.03, y);
    return smin(waist(x, y, z), l, 0.045);
  };
  const cut = (x, y) => max(o.end - y, y - 1.022);
  return { field, cut, box: [[-0.26, o.end - 0.03, -0.2], [0.26, 1.07, 0.2]] };
}

function shoe(o) {
  // Local frame: heel at z = -0.075, toe at z = 0.2, turned out slightly.
  const c = cos(0.13), s = sin(0.13);
  const local = (fn) => (sx, y, z) => { const x = abs(sx) - 0.119, w = z + 0.012; return fn(x * c - w * s, y, x * s + w * c); };
  const tip = 0.1 + o.toe - 0.036;
  const outline = (x, z, g) => smin(limb(x, 0, z, [0, 0, -0.036], [0.002, 0, 0.09], 0.036 + g, 0.045 + g), limb(x, 0, z, [0.002, 0, 0.09], [-0.004, 0, tip], 0.045 + g, 0.036 + g), 0.02);
  const sole = local((x, y, z) => {
    const lift = o.spring * 0.014 * step(0.11, 0.24, z), y1 = y - lift;
    let d = max(outline(x, z, o.welt), y1 - o.sole, 0.0005 - y1);
    if (o.heel) d = max(d, min(o.sole - 0.007 - y1, 0.012 - abs(z - 0.03)) * 0.7 * (z > 0.018 ? 1 : 0) - (z > 0.018 ? 0 : 1));
    return d * 0.85;
  });
  const upperLocal = (x, y, z) => {
    const lift = o.spring * 0.014 * step(0.11, 0.24, z), y1 = y - lift - o.sole, h = mix(0.074, o.box, step(0.0, 0.14, z)) * (1 - 0.35 * step(tip - 0.01, tip + 0.036, z));
    // Foot outline, domed towards the instep.
    const dome = outline(x * (1 + max(0, y1) * 3.2), z, -0.002 - max(0, y1) ** 2 * 5);
    let d = smin(max(dome, y1 - h), dome, 0.001);
    d = -smin(-dome, -(y1 - h), 0.034);
    d = smin(d, limb(x, y, z, [0, 0.06, -0.016], [0, o.shaft + 0.02, -0.014], 0.039, 0.043), 0.03);
    return max(d, -y1 - 0.004) * 0.85;
  };
  const top = local(upperLocal);
  const flatTop = (x, z) => { let y = 0.2; for (let i = 0; i < 40; i++) y -= upperLocal(x, y, z) * 0.8; return y; };
  const rows = Array.from({ length: o.laces }, (_, i) => { const z = 0.052 + i * 0.0135; return [z, flatTop(0, z), flatTop(0.016, z)]; });
  const lace = local((x, y, z) => { let d = 1; for (const [w, mid, side] of rows) d = min(d, limb(abs(x), y, z, [0.017, side + 0.0005, w], [0, mid + 0.002, w + 0.002], 0.0024, 0.0027)); return d; });
  const cut = local((x, y, z) => y - o.shaft + 0.01 - 0.22 * max(0, z - 0.02));
  const box = [[-0.23, -0.004, -0.12], [0.23, 0.2, 0.25]];
  return { field: top, cut, box, cell: 0.0052, extra: { field: sole, box, cell: 0.0046 }, lace: { field: lace, box: [[-0.17, 0.03, 0.0], [0.17, 0.14, 0.12]], cell: 0.0024 } };
}

const T = { ease: 0.012, flare: 0.004, waist: 0, hem: 0.86, sleeve: 2.02, r: [0.067, 0.051, 0.037], neck: [0.077, 0.088, 0.067], fold: 0.0032, curve: 0, hip: 0 };
const up = (o) => upper({ ...T, ...o });
const boxy = { ease: 0.034, r: [0.09, 0.077, 0.058], flare: 0.006, fold: 0.004 };
const FRONT = (a, b) => (y) => mix(b, a, clamp01((y - 0.85) / 0.6));
const SHIRT_NECK = [0.066, 0.07, 0.061];
export const CUTS = {
  tee: () => up({ sleeve: 0.72, r: [0.074, 0.079, 0.05], ease: 0.016, flare: 0.004 }),
  'training top': () => up({ sleeve: 0.6, r: [0.064, 0.062, 0.05], ease: 0.006, flare: 0.002, hem: 0.88, fold: 0.002 }),
  polo: () => up({ sleeve: 0.7, r: [0.071, 0.071, 0.05], neck: SHIRT_NECK }),
  'short-sleeve shirt': () => up({ sleeve: 0.78, r: [0.078, 0.087, 0.05], ease: 0.02, flare: 0.008, curve: 0.02, neck: SHIRT_NECK }),
  shirt: (tuck) => up({ tuck, hem: tuck ? 0.95 : 0.84, curve: tuck ? 0 : 0.03, cuff: -0.003, neck: SHIRT_NECK }),
  knit: () => up({ ease: 0.02, hem: 0.88, r: [0.073, 0.058, 0.044], cuff: 0.006, rib: 0.01, fold: 0.0036 }),
  sweatshirt: () => up({ ease: 0.024, hem: 0.88, r: [0.078, 0.066, 0.052], cuff: 0.012, rib: 0.013, fold: 0.0045 }),
  overshirt: () => up({ ...boxy, ease: 0.028, hip: 0.008, hem: 0.83, r: [0.078, 0.064, 0.049], open: FRONT(0.032, 0.056), neck: [0.074, 0.08, 0.066] }),
  jacket: () => up({ ...boxy, hem: 0.88, r: [0.082, 0.068, 0.053], open: FRONT(0.03, 0.046), neck: [0.076, 0.082, 0.068], cuff: 0.006, rib: 0.01 }),
  blazer: () => up({ ease: 0.027, waist: 0.01, flare: 0.002, hip: 0.011, hem: 0.8, sleeve: 1.97, r: [0.074, 0.059, 0.047], fold: 0.0019, neck: [0.078, 0.09, 0.068], v: 1.085,
    open: (y) => (y < 1.03 ? 0.075 * clamp01((1.03 - y) / 0.23) ** 1.6 - 0.001 : -1) }),
  coat: () => up({ ease: 0.042, waist: 0.004, flare: 0.02, hem: 0.52, r: [0.09, 0.074, 0.059], fold: 0.003, neck: [0.086, 0.1, 0.074], v: 1.16 }),
  puffer: () => up({ ease: 0.03, flare: 0, hem: 0.88, r: [0.077, 0.069, 0.056], quilt: 0.018, neck: [0.07, 0.076, 0.064], cuff: 0.01, fold: 0 }),
  trousers: () => lower({ r: [0.1, 0.082, 0.077], end: 0.062, fold: 0.0026, stack: 1.1, sharp: true }),
  chinos: () => lower({ r: [0.099, 0.079, 0.069], end: 0.075, fold: 0.0034, stack: 1.3 }),
  jeans: () => lower({ r: [0.098, 0.077, 0.067], end: 0.072, fold: 0.004, stack: 1.5 }),
  joggers: () => lower({ r: [0.104, 0.084, 0.06], end: 0.105, fold: 0.005, stack: 1.2, cinch: 0.012 }),
  shorts: () => lower({ r: [0.108, 0.098, 0.09], end: 0.545, fold: 0.0035, stack: 0 }),
  'gym shorts': () => lower({ r: [0.112, 0.108, 0.09], end: 0.6, fold: 0.0045, stack: 0 }),
  'dress shoes': () => shoe({ sole: 0.014, heel: true, welt: 0.004, toe: 0.122, box: 0.036, shaft: 0.085, spring: 0.6, laces: 3 }),
  boots: () => shoe({ sole: 0.02, heel: true, welt: 0.005, toe: 0.112, box: 0.042, shaft: 0.165, spring: 0.5, laces: 3 }),
  sneakers: () => shoe({ sole: 0.023, welt: 0.005, toe: 0.104, box: 0.04, shaft: 0.086, spring: 0.7, laces: 5 }),
  trainers: () => shoe({ sole: 0.03, welt: 0.007, toe: 0.106, box: 0.042, shaft: 0.09, spring: 1.4, laces: 5 }),
};
const SAME = { 'rain jacket': 'jacket', waistcoat: 'knit', hoodie: 'sweatshirt' };
export const cutFor = (type) => (CUTS[type] ? type : SAME[type] ?? null);

// ---------- meshing ----------
const grad = (f, x, y, z, e, out) => {
  const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e);
  const nx = a - b - c + d, ny = -a - b + c + d, nz = -a + b - c + d, l = Math.hypot(nx, ny, nz) || 1;
  out[0] = nx / l; out[1] = ny / l; out[2] = nz / l;
};

/** Surface nets, with a coarse pass first so empty space costs almost nothing. */
function mesh({ field, cut, box, cell = 0.0095 }) {
  const [lo, hi] = box, n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell) + 1), [nx, ny, nz] = n, sy = nx, sz = nx * ny;
  const v = new Float32Array(nx * ny * nz), B = 4;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const m = field(lo[0] + (i + 1.5) * cell, lo[1] + (j + 1.5) * cell, lo[2] + (k + 1.5) * cell), far = abs(m) > cell * B * 1.9;
    for (let c = k; c < min(k + B, nz); c++) for (let b = j; b < min(j + B, ny); b++) for (let a = i; a < min(i + B, nx); a++)
      v[a + b * sy + c * sz] = far ? m : field(lo[0] + a * cell, lo[1] + b * cell, lo[2] + c * cell);
  }
  const P = [], N = [], C = [], id = new Int32Array(v.length).fill(-1), g = [0, 0, 0];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = i + j * sy + k * sz;
    let mask = 0;
    for (let q = 0; q < 8; q++) if (v[o + (q & 1) + (q >> 1 & 1) * sy + (q >> 2) * sz] < 0) mask |= 1 << q;
    if (!mask || mask === 255) continue;
    let x = 0, y = 0, z = 0, count = 0;
    for (let q = 0; q < 8; q++) for (const w of [1, 2, 4]) {
      if (q & w) continue;
      const r = q | w;
      if ((mask >> q & 1) === (mask >> r & 1)) continue;
      const a = v[o + (q & 1) + (q >> 1 & 1) * sy + (q >> 2) * sz], b = v[o + (r & 1) + (r >> 1 & 1) * sy + (r >> 2) * sz], t = a / (a - b);
      x += (q & 1) + (w === 1 ? t : 0); y += (q >> 1 & 1) + (w === 2 ? t : 0); z += (q >> 2) + (w === 4 ? t : 0); count++;
    }
    let px = lo[0] + (i + x / count) * cell, py = lo[1] + (j + y / count) * cell, pz = lo[2] + (k + z / count) * cell;
    grad(field, px, py, pz, 0.003, g);
    const d = max(-cell, min(cell, field(px, py, pz)));
    px -= g[0] * d; py -= g[1] * d; pz -= g[2] * d;
    grad(field, px, py, pz, 0.0022, g);
    id[o] = P.length / 3;
    P.push(px, py, pz); N.push(g[0], g[1], g[2]); C.push(cut ? cut(px, py, pz) : -1);
  }
  const tris = [], quad = (a, b, c, d, flip) => { if (min(a, b, c, d) >= 0) flip ? tris.push([a, c, b], [a, d, c]) : tris.push([a, b, c], [a, c, d]); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = i + j * sy + k * sz, s = v[o] < 0;
    if (s !== v[o + 1] < 0) quad(id[o - sy - sz], id[o - sz], id[o], id[o - sy], !s);
    if (s !== v[o + sy] < 0) quad(id[o - 1 - sz], id[o - 1], id[o], id[o - sz], !s);
    if (s !== v[o + sz] < 0) quad(id[o - 1 - sy], id[o - sy], id[o], id[o - 1], !s);
  }
  // Trim exactly along cut = 0, then turn the cloth in so every edge has thickness.
  const index = [], seams = new Map();
  const at = (a, b) => {
    const key = a < b ? a * 1e6 + b : b * 1e6 + a;
    if (seams.has(key)) return seams.get(key);
    const t = C[a] / (C[a] - C[b]), m = P.length / 3;
    for (let q = 0; q < 3; q++) { P.push(mix(P[a * 3 + q], P[b * 3 + q], t)); }
    for (let q = 0; q < 3; q++) { N.push(mix(N[a * 3 + q], N[b * 3 + q], t)); }
    C.push(0); seams.set(key, m);
    return m;
  };
  const hem = (a, b) => {
    const m = P.length / 3, T = 0.007;
    for (const [e, depth] of [[a, 0], [b, 0], [a, T], [b, T]]) {
      for (let q = 0; q < 3; q++) P.push(P[e * 3 + q] - N[e * 3 + q] * depth);
      const dir = depth ? -0.4 : 0.6;
      for (let q = 0; q < 3; q++) N.push(N[e * 3 + q] * dir);
      C.push(0);
    }
    index.push(m, m + 2, m + 1, m + 1, m + 2, m + 3);
  };
  for (const t of tris) {
    const inside = t.filter((q) => C[q] < 0).length;
    if (inside === 3) index.push(...t);
    if (inside === 0 || inside === 3) continue;
    const r = inside === 1 ? t.findIndex((q) => C[q] < 0) : t.findIndex((q) => C[q] >= 0), [a, b, c] = [t[r], t[(r + 1) % 3], t[(r + 2) % 3]];
    const ab = at(a, b), ac = at(a, c);
    if (inside === 1) { index.push(a, ab, ac); hem(ab, ac); } else { index.push(ab, b, c, ab, c, ac); hem(ac, ab); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return geo;
}

// ---------- details laid on the cloth ----------
const frontZ = (f, x, y) => { let z = 0.3; for (let i = 0; i < 60; i++) { const d = f(x, y, z); if (d < 0.0004) break; z -= d * 0.8; if (z < -0.05) return null; } return z; };

/** A flat pattern piece (outline in x, y) draped on the front of a garment. Used for lapels, pockets and flaps. */
function patch(field, outline, lift, mirror = true, bow = 0) {
  const geos = [];
  for (const side of mirror ? [1, -1] : [1]) {
    const shape = outline.map(([x, y]) => new THREE.Vector2(x, y)), dense = [];
    shape.forEach((p, i) => { const q = shape[(i + 1) % shape.length], k = Math.ceil(p.distanceTo(q) / 0.008); for (let s = 0; s < k; s++) dense.push(p.clone().lerp(q, s / k)); });
    const ys = dense.map((p) => p.y);
    // Rows of strips: simple, even, and follows the body closely.
    const rows = Math.ceil((max(...ys) - min(...ys)) / 0.006), P = [], N = [], I = [], COLS = 8, g = [0, 0, 0];
    for (let r = 0; r <= rows; r++) {
      const y = mix(min(...ys) + 1e-4, max(...ys) - 1e-4, r / rows), hits = [];
      dense.forEach((p, i) => { const q = dense[(i + 1) % dense.length]; if (p.y > y !== q.y > y) hits.push(((q.x - p.x) * (y - p.y)) / (q.y - p.y) + p.x); });
      const a = min(...hits), b = max(...hits);
      for (let c = 0; c <= COLS + 2; c++) { // the two extra columns fold the edges back to the cloth
        const e = c === 0 || c === COLS + 2, t = clamp01((c - 1) / COLS), x = mix(a, b, t) * side, z = frontZ(field, x, y) ?? 0;
        grad(field, x, y, z, 0.006, g);
        const up = e ? -0.002 : lift + bow * sin(t * PI);
        P.push(x + g[0] * up, y + g[1] * up, z + g[2] * up); N.push(...(e ? [g[0] * 0.5 + side * (c ? 0.8 : -0.8), g[1] * 0.5, g[2] * 0.3] : g));
        if (r && c) { const m = P.length / 3 - 1, w = COLS + 3; side > 0 ? I.push(m - w - 1, m - w, m, m - w - 1, m, m - 1) : I.push(m - w - 1, m, m - w, m - w - 1, m - 1, m); }
      }
    }
    geos.push([P, N, I]);
  }
  return join(geos);
}
function join(list) {
  const P = [], N = [], I = [];
  for (const [p, n, i] of list) { const o = P.length / 3; for (const v of p) P.push(v); for (const v of n) N.push(v); for (const v of i) I.push(v + o); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setIndex(I);
  return geo;
}

/**
 * A collar that grows out of the neckline and is laid on the cloth.
 * rows(front) lists [outward, up, lift]: the lift keeps that row at least so far off the cloth, and the last row rests exactly on it.
 */
function collar({ field, neck }, gap, rows) {
  const U = 110, P = [], I = [], g = [0, 0, 0];
  for (let u = 0; u <= U; u++) {
    const a = mix(gap, 2 * PI - gap, u / U), front = abs(u / U - 0.5) * 2, sx = sin(a), sz = cos(a); // front: 1 at the opening, 0 at the nape
    const k = 1 / Math.hypot(sx / neck[0], sz / (sz > 0 ? neck[1] : neck[2])), ex = sx * k, ez = -0.012 + sz * k;
    let ey = 1.62;
    for (let i = 0; i < 60; i++) ey -= field(ex, ey, ez) * 0.7;
    const line = rows(front), W = line.length;
    line.forEach(([out, rise, lift], q) => {
      const v = [ex + sx * out, ey + rise, ez + sz * out];
      if (lift != null) for (let i = 0; i < 6; i++) {
        const gapTo = lift - field(...v);
        if (gapTo < 0 && q < W - 1) break;
        grad(field, ...v, 0.004, g);
        for (let c = 0; c < 3; c++) v[c] += g[c] * gapTo * 0.9;
      }
      P.push(...v);
      if (u && q) { const m = P.length / 3 - 1; I.push(m - W - 1, m - W, m, m - W - 1, m, m - 1); }
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setIndex(I);
  geo.computeVertexNormals();
  return geo;
}
const shirtCollar = (c, size = 1, gap = 0.13) => collar(c, gap, (f) => {
  const low = 1 - 0.3 * step(0.5, 1, f), tip = step(0.72, 1, f) * size;
  return [[-0.001, -0.006], [-0.002, 0.015 * low], [0.001, 0.02 * low], [0.0055, 0.019 * low], [0.012, 0.012 * low, 0.004], [0.02 + tip * 0.004, 0.01 - tip * 0.012, 0.0045], [0.033 * size + tip * 0.008, -0.006 - tip * 0.034, 0.0042]];
});
const tailored = (c, size, end) => collar(c, end, (f) => {
  const low = 1 - 0.75 * step(0.35, 1, f);
  return [[0, -0.006], [-0.001, 0.016 * low], [0.004, 0.022 * low], [0.011, 0.02 * low, 0.004], [0.026 * size, 0.009 * low, 0.006], [0.046 * size, -0.006, 0.0055]];
});
const standCollar = (c) => collar(c, 0.06, () => [[0.001, -0.006], [-0.004, 0.05], [0.002, 0.058], [0.012, 0.057], [0.02, 0.045, 0.006], [0.026, 0.012, 0.007], [0.024, 0, 0.004]]);
const ring = (c) => collar(c, 0, () => [[0.002, -0.006], [-0.005, 0.004], [-0.004, 0.006], [0, 0.0068], [0.005, 0.0045, 0.0022], [0.0155, -0.002, 0.0018], [0.017, -0.003, 0.0002]]);
const buttons = (field, x, ys, r = 0.0056) => {
  const g = [0, 0, 0], disc = new THREE.CylinderGeometry(r, r, 0.0026, 20).toNonIndexed(), list = [];
  for (const y of ys) {
    const z = frontZ(field, x, y);
    if (z == null) continue;
    grad(field, x, y, z, 0.006, g);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...g));
    const d = disc.clone().applyQuaternion(q).translate(x + g[0] * 0.002, y + g[1] * 0.002, z + g[2] * 0.002);
    list.push([[...d.attributes.position.array], [...d.attributes.normal.array], [...Array(d.attributes.position.count).keys()]]);
  }
  return join(list);
};
const range = (a, b, n) => Array.from({ length: n }, (_, i) => mix(a, b, i / (n - 1)));
const pocket = (x, y, w, h) => [[x - w, y], [x + w, y], [x + w, y - h * 0.86], [x, y - h], [x - w, y - h * 0.86]];

const LAPEL = [[0.004, 1.085], [0.03, 1.19], [0.053, 1.31], [0.069, 1.4], [0.079, 1.458], [0.112, 1.43], [0.1, 1.413], [0.131, 1.398], [0.114, 1.31], [0.074, 1.2], [0.022, 1.1]];
const WIDE = [[0.004, 1.16], [0.05, 1.33], [0.08, 1.465], [0.12, 1.43], [0.108, 1.412], [0.146, 1.392], [0.102, 1.27], [0.03, 1.17]];
const edges = (o, from = 0, to = o.length) => o.slice(from, to).map((a, i) => [...a, ...o[(from + i + 1) % o.length]]);
const FLAP = [[0.07, 0.982], [0.145, 0.987], [0.147, 0.945], [0.072, 0.94]];

/** Stitch and edge lines as [x1, y1, x2, y2] on the front (mirrored), plus extra pieces per garment. */
const DETAIL = {
  shirt: (c, tuck) => ({ lines: [[0.016, 1.45, 0.016, 0.8]], cloth: [shirtCollar(c)], trim: [buttons(c.field, 0, range(1.405, tuck ? 1.09 : 0.94, tuck ? 5 : 7))] }),
  'short-sleeve shirt': (c) => ({ lines: [[0.016, 1.45, 0.016, 0.8]], cloth: [shirtCollar(c, 1.15, 0.3), patch(c.field, pocket(0.078, 1.335, 0.032, 0.082), 0.0022, false)], trim: [buttons(c.field, 0, range(1.39, 0.94, 6))] }),
  polo: (c) => ({ lines: [[0.013, 1.45, 0.013, 1.31], [0, 1.31, 0.013, 1.31]], cloth: [shirtCollar(c, 1.05, 0.2)], trim: [buttons(c.field, 0, [1.4, 1.35])] }),
  overshirt: (c) => { const p = pocket(0.105, 1.335, 0.036, 0.092); return { lines: edges(p), cloth: [shirtCollar(c, 1.2, 0.5), patch(c.field, p, 0.0032)], trim: [buttons(c.field, 0.05, range(1.36, 0.95, 5))] }; },
  jacket: (c) => { const p = pocket(0.108, 1.325, 0.036, 0.085); return { lines: [[0.03, 0.935, 0.2, 0.935], ...edges(p)], cloth: [shirtCollar(c, 1.25, 0.46), patch(c.field, p, 0.0034)], trim: [buttons(c.field, 0.045, range(1.36, 0.96, 5), 0.0068)] }; },
  blazer: (c) => ({ lines: [...edges(LAPEL, 4, 10), ...edges(FLAP, 1, 4)],
    cloth: [tailored(c, 1, 0.92), patch(c.field, LAPEL, 0.0075, true, 0.005), patch(c.field, FLAP, 0.0045), patch(c.field, [[0.092, 1.3], [0.146, 1.309], [0.147, 1.29], [0.093, 1.281]], 0.0026, false)],
    trim: [buttons(c.field, 0.004, [1.068, 0.975], 0.0085)] }),
  coat: (c) => ({ lines: [...edges(WIDE, 2, 7), ...edges([[0.085, 0.93], [0.17, 0.936], [0.172, 0.885], [0.087, 0.88]], 1, 4)],
    cloth: [tailored(c, 1.25, 0.9), patch(c.field, WIDE, 0.009, true, 0.005), patch(c.field, [[0.085, 0.93], [0.17, 0.936], [0.172, 0.885], [0.087, 0.88]], 0.005)], trim: [buttons(c.field, 0.02, [1.12, 1.0, 0.88], 0.011)] }),
  puffer: (c) => ({ lines: [[0.004, 1.5, 0.004, 0.86]], cloth: [standCollar(c)] }),
  trousers: () => ({ lines: [[0.128, 0.99, 0.152, 0.86], [0.001, 0.98, 0.001, 0.87]] }),
  jeans: () => ({ lines: [[0.07, 0.99, 0.1, 0.945], [0.1, 0.945, 0.17, 0.935], [0.022, 0.99, 0.02, 0.89], [0.02, 0.89, 0, 0.87]] }),
  joggers: () => ({ lines: [[0, 0.985, 0.18, 0.985], [0.13, 0.98, 0.16, 0.86]] }),
  knit: (c) => ({ lines: [[0, 0.925, 0.2, 0.925]], cloth: [ring(c)] }),
  sweatshirt: (c) => ({ lines: [[0, 0.925, 0.2, 0.925]], cloth: [ring(c)] }),
  tee: (c) => ({ cloth: [ring(c)] }),
  'training top': (c) => ({ lines: [[0.085, 1.45, 0.13, 1.2], [0.13, 1.2, 0.128, 0.88]], cloth: [ring(c)] }),
};
DETAIL.chinos = DETAIL.trousers; DETAIL.shorts = DETAIL.trousers; DETAIL['gym shorts'] = DETAIL.joggers;

const cache = new Map();
/** -> { shell, cloth: [], trim: [], sole, lines } */
export function sculpt(type, tuck = false) {
  const key = `${type}|${tuck}`;
  if (!cache.has(key)) {
    const cut = CUTS[type](tuck), detail = DETAIL[type]?.(cut, tuck) ?? {};
    cache.set(key, { cut, shell: mesh(cut), cloth: detail.cloth ?? [], trim: detail.trim ?? [], lines: detail.lines ?? [], sole: cut.extra ? mesh(cut.extra) : null, lace: cut.lace ? mesh(cut.lace) : null });
  }
  return cache.get(key);
}
export const hands = () => mesh({ field: hand, cut: (x, y) => y - 0.95, box: [[-0.32, 0.69, -0.03], [0.32, 0.97, 0.13]], cell: 0.0042 });
/** Belt: a band that follows the waist of tucked trousers. */
export function belt() {
  const waist = CUTS.chinos().field, U = 120, P = [], I = [], rows = [[-0.001, 0.984], [0.0045, 0.986], [0.0052, 1.0], [0.0045, 1.014], [-0.001, 1.016]];
  for (let u = 0; u <= U; u++) {
    const a = (u / U) * PI * 2;
    let r = 0.3;
    for (let i = 0; i < 50; i++) r -= waist(sin(a) * r, 1.0, cos(a) * r) * 0.7;
    rows.forEach(([g, y], k) => { P.push(sin(a) * (r + g), y, cos(a) * (r + g)); if (u && k) { const m = P.length / 3 - 1, W = rows.length; I.push(m - W - 1, m - 1, m, m - W - 1, m, m - W); } });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I); geo.computeVertexNormals();
  return { geo, z: frontZ(waist, 0, 1.0) };
}
export const mannequin = () => mesh({ field: body, cut: (x, y) => max(0.06 - y, (abs(x) > 0.22 ? 0.93 : 0) - y), box: [[-0.34, 0.03, -0.2], [0.34, 1.86, 0.2]], cell: 0.0095 });
