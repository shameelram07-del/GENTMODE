// The owner as a stylised character: head, beard, brows, eyes and curls. Shapes only, no photo or scan data.
// Units are metres. Heights are absolute; depth is measured from the line of the ears (Z0).
import * as THREE from 'three';
import { limb, egg, ball, smin, step, mix, mesh } from './figure.js';

const { min, max, abs, sin, cos, exp, PI, hypot } = Math;
const Z0 = -0.008, EYE = [0.034, 1.7325, 0.0805];
export const TONE = { skin: '#bf7d5e', hair: '#1a1312', beard: '#1c1411', lips: '#95423b', eyes: '#351d14' };
const smax = (a, b, k) => -smin(-a, -b, k);
// Straight lines through [x, y] pairs.
const line = (pts) => (x) => { if (x <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return mix(pts[i - 1][1], pts[i][1], step(pts[i - 1][0], pts[i][0], x)); return pts.at(-1)[1]; };
// An almond shape: how far outside it a point sits.
const lens = (x, y, w, h) => { const R = (w * w + h * h) / (2 * h); return max(hypot(x, y - (R - h)), hypot(x, y + (R - h))) - R; };

const cheek = line([[0.02, 1.765], [0.036, 1.728], [0.05, 1.703], [0.072, 1.682], [0.1, 1.668], [0.13, 1.664]]);
/** Where hair of each kind grows, 0 to 1. x is taken from the right half; the face is symmetrical. */
function growth(x, y, z) {
  const lip = lens(x, y - (y > 1.6585 ? 1.6585 : 1.658), 0.031, y > 1.6585 ? 0.0088 : 0.0102);
  let beard = step(0.004, -0.004, y - cheek(z)) * step(0.012, 0.022, z - (y < 1.69 ? (1.69 - y) * 0.1 : 0)) * step(1.592, 1.604, y - max(0, 0.078 - z) * 0.7);
  const tash = step(0.0025, -0.0025, abs(y - (1.6765 - x * 0.24)) - (0.0058 + 0.07 * min(x, 0.02))) * step(0.043, 0.036, x) * step(0.085, 0.095, z);
  beard = max(beard, tash) * step(-0.001, 0.003, lip);
  const by = 1.7505 + 0.005 * sin(min(1, (x - 0.011) / 0.052) * PI * 0.72) - 0.004 * step(0.05, 0.064, x);
  const brow = step(0.0016, -0.0016, abs(y - by) - mix(0.0076, 0.0032, step(0.034, 0.066, x))) * step(0.0095, 0.0135, x) * step(0.066, 0.062, x) * step(0.05, 0.06, z);
  const front = line([[1.735, 0.04], [1.748, 0.05], [1.768, 0.064], [1.79, 0.082], [1.805, 0.13]])(y);
  const scalp = max(step(0.004, -0.004, z - front) * step(1.738, 1.744, y), step(-0.028, -0.036, z) * step(1.642, 1.654, y - max(0, x - 0.045) * 1.5), step(0.04, 0.036, z) * step(0.014, 0.02, z) * step(1.715, 1.73, y));
  // Lashes: a dark rim along the upper lid.
  const ey = y - EYE[1], rim = lens(x - EYE[0], ey + 0.0008 - (x - EYE[0]) * 0.05, 0.0163, 0.0053);
  const lash = step(0.0028, 0.0012, rim) * step(-0.0005, 0.0022, ey) * step(0.05, 0.06, z);
  return { beard, brow: max(brow, lash), lash, scalp, lips: step(0.0015, -0.001, lip) * step(0.095, 0.1, z) };
}

function skull(x, y, z) {
  let d = egg(x, y - 1.768, z - 0.004, 0.0735, 0.084, 0.0985);
  d = smin(d, egg(x, y - 1.708, z - 0.03, 0.0715, 0.092, 0.066), 0.03);
  d = smin(d, egg(x, y - 1.647, z - 0.055, 0.05, 0.044, 0.057), 0.03); // chin
  d = smin(d, limb(x, y, z, [0.049, 1.67, 0.012], [0.02, 1.622, 0.08], 0.016, 0.0165), 0.035); // jaw
  d = smin(d, egg(x, y - 1.669, z - 0.073, 0.033, 0.034, 0.042), 0.022);
  d = smin(d, egg(x - 0.045, y - 1.706, z - 0.066, 0.022, 0.017, 0.022), 0.03); // cheekbones
  d = smin(d, limb(x, y, z, [0.012, 1.7515, 0.0985], [0.054, 1.752, 0.0755], 0.0085, 0.008), 0.018); // brow
  d = -smin(-d, ball(x - EYE[0], y - EYE[1] - 0.001, z - 0.118, 0.0225), 0.016); // sockets
  // Nose: straight bridge, rounded tip, soft wings.
  d = smin(d, limb(x, y, z, [0, 1.742, 0.0985], [0, 1.703, 0.1235], 0.0078, 0.0098), 0.012);
  d = smin(d, limb(x, y, z, [0, 1.735, 0.086], [0, 1.7, 0.1], 0.013, 0.016), 0.014);
  d = smin(d, egg(x, y - 1.697, z - 0.1265, 0.0128, 0.0112, 0.0135), 0.009);
  d = smin(d, egg(x - 0.0135, y - 1.6935, z - 0.112, 0.0082, 0.0085, 0.0115), 0.007);
  d = -smin(-d, egg(x - 0.0068, y - 1.6845, z - 0.118, 0.0036, 0.0045, 0.0062), 0.003);
  // Neck, with the long muscles from ear to collarbone.
  d = smin(d, limb(x, y, z, [0, 1.46, -0.006], [0, 1.66, -0.004], 0.0615, 0.058), 0.028);
  return d;
}
function head(sx, y, z) {
  z -= Z0;
  const x = abs(sx);
  let d = skull(x, y, z);
  if (y < 1.55) return d;
  if (z > 0.06 && y > 1.63 && y < 1.69) { // lips
    d = smin(d, limb(x, y, z, [0.005, 1.6662, 0.119], [0.0265, 1.6592, 0.1], 0.0061, 0.0022), 0.004);
    d = smin(d, limb(x, y, z, [0, 1.6518, 0.1168], [0.022, 1.6572, 0.1015], 0.0078, 0.0025), 0.004);
    d = -smin(-d, limb(x, y, z, [0, 1.6588, 0.1265], [0.0285, 1.6585, 0.1075], 0.0022, 0.0014), 0.0025);
  }
  if (z > 0.05 && y > 1.7 && y < 1.77) { // lids round the eyeball
    const ex = x - EYE[0], ey = y - EYE[1];
    d = smin(d, ball(ex, ey, z - EYE[2], 0.0158), 0.007);
    d = max(d, -max(lens(ex, ey + 0.0008 - ex * 0.05, 0.0163, 0.0053), EYE[2] - z));
  }
  if (x > 0.055 && y > 1.65 && y < 1.76) { // ears
    const c = cos(0.42), s = sin(0.42), ux = x - 0.0735, uz = z + 0.004, ax = ux * c + uz * s, az = -ux * s + uz * c, yy = y - 1.7055, tz = az * 0.985 - yy * 0.17 + 0.008;
    let e = egg(ax - 0.007, yy - (0.004 - tz * 0.1), tz, 0.0062, 0.0325 - max(0, tz) * 0.25, 0.0195);
    e = -smin(-e, egg(ax - 0.0155, yy - 0.003, tz - 0.003, 0.0085, 0.0215, 0.0115), 0.004);
    e = smin(e, limb(ax, yy, tz, [0.006, -0.006, 0.01], [0.007, 0.012, -0.004], 0.0035, 0.0028), 0.005);
    d = smin(d, e, 0.007);
  }
  const g = growth(x, y, z), rough = sin(sx * 900 + 2 * sin(y * 300)) * sin(y * 520 + z * 300) * 0.0004;
  const full = 0.006 * step(1.69, 1.63, y) + 0.0025;
  return d - g.beard ** 1.6 * (full + rough) - (g.brow - g.lash) * (0.0022 + rough) - g.scalp * (0.0045 + rough);
}

const noise = (x, y, z) => sin(x * 71 + 1.7 * sin(z * 63)) * sin(y * 77 + 1.3 * sin(x * 59)) * sin(z * 69 + 2);
/** The mass under the curls. */
function mop(sx, y, z) {
  z -= Z0;
  const x = abs(sx), low = line([[-0.1, 1.738], [-0.02, 1.752], [0.035, 1.768], [0.07, 1.794], [0.1, 1.806]])(z);
  return smax(egg(x, y - 1.793, z + 0.003, 0.0905, 0.071, 0.104) - 0.006 * noise(sx, y, z), low - y, 0.02);
}

// Repeatable randomness, so the hair is the same every time.
const random = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function curls() {
  const P = [], N = [], I = [], rnd = random(77), v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  // A clump of hair: a flattened, ridged ribbon that narrows to its tip.
  const clump = (pts, across, wide, thin, phase) => {
    const R = 14, base = P.length / 3;
    pts.forEach((p, i) => {
      const u = i / (pts.length - 1), t = v().subVectors(pts[min(i + 1, pts.length - 1)], pts[max(i - 1, 0)]).normalize(), a = across.clone().addScaledVector(t, -across.dot(t)).normalize(), b = v().crossVectors(t, a);
      const size = (0.62 + 0.5 * sin(min(1, u * 1.3 + 0.1) * PI * 0.8)) * (u > 0.72 ? 1 - ((u - 0.72) / 0.28) ** 1.6 * 0.86 : 1);
      for (let k = 0; k < R; k++) {
        const w = (k / R) * PI * 2, ridge = 1 + 0.16 * (k % 2 ? 1 : -1), x = cos(w) * wide * size, y = sin(w) * thin * (0.5 + 0.5 * size) * ridge;
        const n = v().addScaledVector(a, cos(w) / wide * thin + 0.45 * sin(k * 2.4 + phase)).addScaledVector(b, sin(w)).normalize();
        P.push(p.x + a.x * x + b.x * y, p.y + a.y * x + b.y * y, p.z + a.z * x + b.z * y); N.push(n.x, n.y, n.z);
        if (i) { const m = base + i * R + k, q = base + i * R + (k + 1) % R; I.push(m - R, m, q, m - R, q, q - R); }
      }
    });
  };
  const COUNT = 215, gold = PI * (3 - Math.sqrt(5));
  for (let i = 0; i < COUNT; i++) {
    const h = 1 - (i + 0.5) / COUNT * 1.42, a = i * gold, q = Math.sqrt(1 - h * h), n = v(cos(a) * q, h, sin(a) * q);
    const root = v(n.x * 0.087, 1.793 + n.y * 0.068, n.z * 0.1 - 0.003);
    const low = line([[-0.1, 1.735], [-0.02, 1.758], [0.035, 1.774], [0.06, 1.798], [0.1, 1.806]])(root.z);
    if (root.y < low) continue;
    root.z += Z0;
    // Locks fall away from the crown, sweep off the parting at the front, and curl under.
    const fringe = step(0.03, 0.075, root.z);
    const flow = v(root.x * 7 + (rnd() - 0.5) * 1.1 + (root.x < 0.012 ? -1 : 1) * fringe * 0.6, mix(-0.35 - rnd() * 0.4, 0.05, fringe), (root.z + 0.02) * 6 + (rnd() - 0.5) * 0.9);
    flow.addScaledVector(n, -flow.dot(n)).normalize();
    const size = mix(0.014, 0.022, rnd()) * (root.y < 1.775 ? 0.7 : 1), turn = mix(3.9, 5.6, rnd()), side = v().crossVectors(n, flow).multiplyScalar(rnd() < 0.5 ? 1 : -1), drift = (rnd() - 0.3) * 0.014;
    const pts = [];
    for (let k = 0; k <= 17; k++) {
      const t = k / 17, w = -0.5 + t * turn, r = size * (1 - 0.4 * t);
      pts.push(root.clone().addScaledVector(n, r * sin(w) * 0.95 + size * 0.3).addScaledVector(flow, size * 0.7 - r * cos(w)).addScaledVector(side, drift * t + 0.002 * sin(t * 7 + i)));
    }
    clump(pts, side, mix(0.0062, 0.0098, rnd()), 0.0036, i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setIndex(I);
  return geo;
}

function iris() {
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), g = c.getContext('2d');
  g.fillStyle = '#efe6df'; g.fillRect(0, 0, 256, 256);
  const disc = (r, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(128, 128, r, 0, 7); g.fill(); };
  disc(66, '#120907'); disc(61, TONE.eyes);
  const glow = g.createRadialGradient(128, 145, 18, 128, 128, 60); glow.addColorStop(0, '#7a4a30'); glow.addColorStop(1, 'rgba(53,29,20,0)');
  disc(60, glow); disc(27, '#080504'); 
  g.fillStyle = 'rgba(255,255,255,.92)'; g.beginPath(); g.arc(146, 106, 9, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Skin that carries beard, brows, lips and cropped hair as painted regions. */
export function skinMaterial(dressed) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.6 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uDressed = dressed;
    for (const k of ['skin', 'hair', 'beard', 'lips']) s.uniforms[`c_${k}`] = { value: new THREE.Color(TONE[k]) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aRest; attribute vec4 aPaint; varying vec3 vRest; varying vec4 vPaint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = aRest; vPaint = aPaint;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRest; varying vec4 vPaint; uniform float uDressed; uniform vec3 c_skin, c_hair, c_beard, c_lips;
      float h3(vec3 p) { return fract(sin(dot(floor(p), vec3(127.1, 311.7, 74.7))) * 43758.5453); }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (uDressed > 0.5 && vRest.y > 0.935 && vRest.y < 1.44 && (uDressed > 1.5 || abs(vRest.x) < 0.2 || vRest.y > 1.26)) discard;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 q = vRest * vec3(900.0, 260.0, 900.0); float n = h3(q) - 0.5;
      vec3 c = c_skin * (1.0 + 0.05 * sin(vRest.y * 40.0) * sin(vRest.x * 60.0));
      float flush = exp(-pow((abs(vRest.x) - 0.042) / 0.018, 2.0) - pow((vRest.y - 1.702) / 0.014, 2.0)) + exp(-pow(vRest.x / 0.013, 2.0) - pow((vRest.y - 1.697) / 0.01, 2.0));
      c = mix(c, c * vec3(1.06, 0.8, 0.74), 0.4 * min(flush, 1.0));
      c = mix(c, c_lips, smoothstep(0.2, 0.8, vPaint.y) * 0.85);
      c = mix(c, c_beard * (1.0 + n * 0.8), smoothstep(0.12, 0.42, vPaint.x + n * 0.3));
      c = mix(c, c_beard * (1.0 + n * 0.6), smoothstep(0.3, 0.7, vPaint.z + n * 0.3));
      c = mix(c, c_hair * (1.0 + n * 0.8), smoothstep(0.14, 0.45, vPaint.w + n * 0.28));
      diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.36, vPaint.y); roughnessFactor = mix(roughnessFactor, 0.8, max(vPaint.x, max(vPaint.z, vPaint.w)));');
  };
  return m;
}

export function headMesh() {
  const geo = mesh({ field: head, cut: (x, y) => 1.5 - y, box: [[-0.112, 1.485, -0.125], [0.112, 1.87, 0.15]], cell: 0.0025, reach: 3.4 });
  const P = geo.attributes.position, paint = new Float32Array(P.count * 4);
  for (let i = 0; i < P.count; i++) { const g = growth(abs(P.getX(i)), P.getY(i), P.getZ(i) - Z0); paint.set([g.beard, g.lips, g.brow, g.scalp], i * 4); }
  geo.setAttribute('aPaint', new THREE.BufferAttribute(paint, 4));
  return geo;
}

/** Hair and eyes, fixed to the head bone. Returns look(x, y) and blink(0 to 1). */
export function features(bone, origin) {
  const g = new THREE.Group(); g.position.copy(origin).negate(); bone.add(g);
  const hair = new THREE.MeshPhysicalMaterial({ color: TONE.hair, roughness: 0.56, sheen: 0.1, sheenRoughness: 0.4, sheenColor: new THREE.Color('#4a3a36') });
  for (const geo of [mesh({ field: mop, box: [[-0.115, 1.72, -0.13], [0.115, 1.89, 0.12]], cell: 0.0045 }), curls()]) {
    const m = new THREE.Mesh(geo, hair); m.castShadow = m.receiveShadow = true; g.add(m);
  }
  const eyeball = new THREE.SphereGeometry(0.0138, 28, 20);
  // Project the iris straight on, so it stays round.
  const p = eyeball.attributes.position, uv = eyeball.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i) > 0 ? 0.5 + p.getX(i) / 0.0268 : 0.02, p.getZ(i) > 0 ? 0.5 + p.getY(i) / 0.0268 : 0.02);
  const white = new THREE.MeshPhysicalMaterial({ map: iris(), roughness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.08 });
  const lidGeo = new THREE.SphereGeometry(0.01475, 24, 12, 0, PI * 2, 0, PI * 0.5), lidMat = new THREE.MeshPhysicalMaterial({ color: TONE.skin, roughness: 0.6, side: THREE.DoubleSide });
  const eyes = [], lids = [];
  for (const s of [1, -1]) {
    const e = new THREE.Mesh(eyeball, white), l = new THREE.Mesh(lidGeo, lidMat);
    e.position.set(EYE[0] * s, EYE[1], EYE[2] + Z0); l.position.copy(e.position); e.receiveShadow = true;
    g.add(e, l); eyes.push(e); lids.push(l);
  }
  const blink = (t) => lids.forEach((l) => { l.rotation.x = mix(-0.3, 1.2, t); });
  blink(0);
  return { look: (x, y) => eyes.forEach((e) => e.rotation.set(-y, x, 0)), blink };
}
