// The figure's skeleton: which bone each point of body or cloth follows, and how the figure stands, fidgets and gestures.
import * as THREE from 'three';
import { arm, leg, armAlong, torso, SHOULDER, ELBOW, WRIST, HIP, KNEE, ANKLE } from './figure.js';

const V = (a, side = 1) => new THREE.Vector3(a[0] * side, a[1], a[2]);
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const SIDES = [1, -1]; // the figure's left is +x

const JOINTS = [['hips', null, [0, 0.96, 0]], ['spine', 'hips', [0, 1.06, -0.005]], ['chest', 'spine', [0, 1.22, -0.01]], ['head', 'chest', [0, 1.555, -0.008]]];
for (const s of SIDES) {
  const m = (p) => [p[0] * s, p[1], p[2]];
  JOINTS.push([`upper${s}`, 'chest', m(SHOULDER)], [`fore${s}`, `upper${s}`, m(ELBOW)], [`hand${s}`, `fore${s}`, m(WRIST)],
    [`thigh${s}`, 'hips', m(HIP)], [`shin${s}`, `thigh${s}`, m(KNEE)], [`foot${s}`, `shin${s}`, m(ANKLE)]);
}
const INDEX = Object.fromEntries(JOINTS.map(([n], i) => [n, i]));

/** Give a geometry its bone weights. kind: body, upper, lower or shoes. */
export function skin(geo, kind, cut = {}) {
  if (geo.attributes.skinIndex) return geo;
  const P = geo.attributes.position, idx = new Uint16Array(P.count * 4), wgt = new Float32Array(P.count * 4);
  const r = cut.r ?? [0.051, 0.039, 0.025], ease = cut.ease ?? 0;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), ax = Math.abs(x), s = x < 0 ? -1 : 1, w = {};
    const put = (n, v) => { if (v > 0.001) w[n] = (w[n] ?? 0) + v; };
    if (kind === 'shoes') put(`foot${s}`, 1);
    else {
      let a = 0;
      if (kind !== 'lower' && ax > 0.1 && (kind === 'body' || y > 0.86)) {
        const da = arm(ax, y, z, ...r), along = armAlong(), trunk = Math.min(torso(ax, y, z), kind === 'body' ? leg(ax, y, z, 0.083, 0.055, 0.036) : 1) - ease;
        // A wide blend over the shoulder, a tight one where the sleeve hangs beside the body.
        const cloth = kind !== 'body';
        a = step(-0.014, 0.014, trunk - da) * step(-0.02, 0.36, along) ** 0.7;
        if (y > 1.3) a = Math.max(a * step(0.12, 0.2, ax), step(0.13, 0.215, ax));
        if (cloth && cut.sleeve < 1 && y < 1.16) a = 0; // short sleeves stop above here
        if (kind === 'body' && y < 1.02 && ax > 0.21) a = 1; // hands
        const f = step(0.84, 1.16, along), h = kind === 'body' ? 1 - step(0.865, 0.925, y) : 0;
        put(`upper${s}`, a * (1 - f)); put(`fore${s}`, a * f * (1 - h)); put(`hand${s}`, a * f * h);
      }
      const t = 1 - a, l = 1 - step(0.83, 0.97, y);
      if (l) {
        const left = step(-0.022, 0.022, x), knee = 1 - step(0.42, 0.58, y), foot = kind === 'body' ? 1 - step(0.06, 0.12, y) : 0;
        for (const [q, k] of [[1, left], [-1, 1 - left]]) { put(`thigh${q}`, t * l * k * (1 - knee)); put(`shin${q}`, t * l * k * knee * (1 - foot)); put(`foot${q}`, t * l * k * knee * foot); }
      }
      const sp = step(0.95, 1.14, y), ch = step(1.12, 1.32, y), hd = kind === 'body' ? step(1.5, 1.61, y) : 0;
      put('hips', t * (1 - l) * (1 - sp)); put('spine', t * (1 - l) * sp * (1 - ch)); put('chest', t * ch * (1 - hd)); put('head', t * hd);
    }
    const top = Object.entries(w).sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((n, e) => n + e[1], 0);
    top.forEach(([n, v], k) => { idx[i * 4 + k] = INDEX[n]; wgt[i * 4 + k] = v / sum; });
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(wgt, 4));
  return geo;
}

// Gestures. Wrists are given in the resting body's coordinates for the left arm (+x); `point` is where the fingers aim, `out` how far the elbow swings out.
const wave = (t, f) => Math.sin(t * Math.PI * 2 * f);
const GESTURES = {
  scratch: { time: 4.4, arms: { '-1': (t) => ({ at: [0.09, 1.64 + 0.01 * wave(t, 2.6), 0.075 + 0.008 * wave(t, 2.6)], point: [-0.2, 0.88, -0.45 + 0.14 * wave(t, 2.6)], out: [0.35, -1, 0.4] }) }, head: () => [0.13, 0.12, -0.13] },
  chin: { time: 5, arms: { '-1': (t) => ({ at: [0.055, 1.515, 0.175 + 0.004 * wave(t, 0.7)], point: [-0.35, 0.85, -0.42], out: [0.55, -0.8, 0.35] }), 1: () => ({ at: [-0.03, 1.19, 0.2], point: [-0.98, 0.05, 0.05], out: [0.7, -0.6, 0] }) }, head: (t) => [0.1, 0.14 * wave(t, 0.2), 0.05] },
  cuffs: { time: 4.6, arms: { 1: () => ({ at: [0.07, 1.16, 0.27], point: [-0.93, -0.1, 0.25], out: [0.8, -0.6, -0.2] }), '-1': (t) => ({ at: [0.05, 1.2 + 0.004 * wave(t, 1.6), 0.31 + 0.006 * wave(t, 1.6)], point: [-0.85, -0.35, -0.2], out: [0.8, -0.5, -0.1] }) }, head: () => [0.34, 0.06, 0] },
  watch: { time: 3.6, arms: { 1: () => ({ at: [0.1, 1.24, 0.27], point: [-0.95, 0.02, 0.1], out: [0.85, -0.45, -0.1] }) }, head: () => [0.36, 0.12, 0.03] },
  hip: { time: 6, arms: { 1: () => ({ at: [0.225, 1.02, 0.045], point: [-0.72, -0.5, 0.4], out: [1, 0, -0.35] }) }, head: () => [-0.02, 0.3, 0.03] },
  step: { time: 4.2, foot: { side: 1, to: [0.035, 0, 0.075] }, head: () => [0.02, -0.28, 0] },
  tap: { time: 3.8, tap: -1, head: (t) => [0.05 + 0.02 * wave(t, 1.8), -0.12, -0.05] },
  stretch: { time: 3.4, chest: -0.09, roll: 0.09, head: (t) => [-0.08, 0, 0.16 * wave(t, 0.4)] },
};
const ORDER = ['step', 'scratch', 'hip', 'tap', 'cuffs', 'stretch', 'chin', 'watch'];

const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
/** Bend a two-bone limb so its end reaches `goal`. Rotations stay as small as possible, which keeps cloth from wringing. */
function reach(root, mid, a, b, c, goal, pole) {
  const u0 = b.clone().sub(a), f0 = c.clone().sub(b), U = u0.length(), F = f0.length(), dir = goal.clone().sub(a);
  const D = Math.min(dir.length(), (U + F) * 0.9995); dir.normalize();
  const along = (U * U - F * F + D * D) / (2 * D), off = Math.sqrt(Math.max(0, U * U - along * along));
  const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  const elbow = dir.clone().multiplyScalar(along).addScaledVector(side, off), end = dir.multiplyScalar(D);
  root.quaternion.setFromUnitVectors(u0.normalize(), elbow.clone().normalize());
  const fore = end.sub(elbow).normalize().applyQuaternion(q1.copy(root.quaternion).invert());
  mid.quaternion.setFromUnitVectors(f0.normalize(), fore);
}

export class Rig {
  constructor(parent) {
    const made = {};
    this.bones = JOINTS.map(([n, up, at]) => {
      const b = made[n] = new THREE.Bone(), from = up && JOINTS[INDEX[up]][2];
      b.position.set(...at.map((v, i) => v - (from ? from[i] : 0)));
      (up ? made[up] : parent).add(b);
      return b;
    });
    this.b = made; this.home = made.hips.position.clone();
    parent.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(this.bones);
    this.time = 0; this.queue = []; this.now = null; this.wait = 1.6; this.pose();
  }
  mesh(geo, mat, kind, cut) {
    const m = new THREE.SkinnedMesh(skin(geo, kind, cut), mat);
    m.bind(this.skeleton, new THREE.Matrix4()); m.frustumCulled = false;
    return m;
  }
  play(name) { if (!this.now || this.now.t > this.now.g.time - 0.9) { this.now = { g: GESTURES[name], t: 0, name }; } }
  update(dt) {
    this.time += dt;
    if (this.now) { this.now.t += dt; if (this.now.t >= this.now.g.time) { this.now = null; this.wait = 1.6 + Math.random() * 2.2; } }
    else if ((this.wait -= dt) <= 0) { if (!this.queue.length) this.queue = [...ORDER]; this.play(this.queue.shift()); }
    this.pose();
  }
  /** Set every bone for this moment. With `quiet`, a relaxed still stance. */
  pose(quiet = false) {
    const T = quiet ? 0 : this.time, { b } = this, g = quiet ? null : this.now?.g, t = this.now?.t ?? 0;
    const k = g ? step(0, 0.95, t) * (1 - step(g.time - 1, g.time, t)) : 0;
    const breath = Math.sin(T * 1.55), sway = 0.75 * Math.sin(T * 0.42 + 0.9) + 0.25 * Math.sin(T * 0.97);
    // Weight moves from one leg to the other; hips tip and shoulders answer the other way.
    const lean = mix(sway, g?.foot ? -1.25 * g.foot.side : g?.tap ? -1.1 * g.tap : sway * 0.6, k);
    b.hips.position.copy(this.home).add(new THREE.Vector3(lean * 0.019, -0.011 - 0.003 * Math.abs(lean), 0));
    b.hips.rotation.set(0, lean * 0.03, lean * 0.022);
    b.spine.rotation.set(0.006 * breath, -lean * 0.025, -lean * 0.02);
    b.chest.rotation.set(-0.011 * breath + (g?.chest ?? 0) * k, -lean * 0.03, -lean * 0.022);
    const look = [0.03 * Math.sin(T * 0.53), 0.2 * Math.sin(T * 0.31) * Math.sin(T * 0.77 + 1), 0.025 * Math.sin(T * 0.45)], aim = g?.head?.(t) ?? look;
    b.head.rotation.set(...look.map((v, i) => mix(v, aim[i], k)), 'YXZ');

    b.hips.updateMatrix();
    const inHips = b.hips.matrix.clone().invert(), hips0 = new THREE.Matrix4().makeTranslation(this.home);
    for (const s of SIDES) {
      const to = V(ANKLE, s); let toe = 0, turn = 0;
      if (g?.foot?.side === s) { // out, plant, and back
        const go = step(0.5, 1.2, t) - step(g.time - 1.3, g.time - 0.6, t), air = Math.sin(Math.PI * go) * (go < 1 ? 1 : 0);
        to.add(V(g.foot.to, s).multiplyScalar(go)); to.y += air * 0.035; toe = air * 0.22; turn = go * 0.16 * s;
      }
      if (g?.tap === s) toe = -0.2 * Math.max(0, Math.sin((t - 0.6) * 11)) * step(0.7, 1, t) * (1 - step(g.time - 1.2, g.time - 0.9, t));
      const goal = to.applyMatrix4(inHips).applyMatrix4(hips0);
      reach(b[`thigh${s}`], b[`shin${s}`], V(HIP, s), V(KNEE, s), V(ANKLE, s), goal, new THREE.Vector3(0.12 * s, 0, 1));
      // Keep the sole flat on the plinth whatever the leg is doing.
      q1.copy(b.hips.quaternion).multiply(b[`thigh${s}`].quaternion).multiply(b[`shin${s}`].quaternion).invert();
      b[`foot${s}`].quaternion.copy(q1).multiply(q2.setFromEuler(new THREE.Euler(toe, turn, 0)));

      const rest = V(WRIST, s), swing = Math.sin(T * 0.8 + s) * 0.008 + lean * 0.006;
      rest.add(new THREE.Vector3(0.008 * s + (g?.roll ?? 0) * 0.35 * s * k, 0.012 + 0.003 * breath, 0.02 + swing - (g?.roll ?? 0) * 0.5 * k));
      const pole = new THREE.Vector3(0.5 * s, 0, -1), act = g?.arms?.[s]?.(t), hand = b[`hand${s}`];
      let point = null;
      if (act) {
        const arc = Math.sin(Math.PI * k), at = V(act.at, s);
        rest.lerp(at, k).add(new THREE.Vector3(0.05 * s * arc, 0, 0.13 * arc)); // hands travel round the body, not through it
        pole.lerp(V(act.out, s), k); point = V(act.point, s).normalize();
      }
      const up = b[`upper${s}`], fore = b[`fore${s}`];
      reach(up, fore, V(SHOULDER, s), V(ELBOW, s), V(WRIST, s), rest, pole);
      hand.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.05 * Math.sin(T * 0.9 + s * 2));
      if (point) {
        const local = point.applyQuaternion(q1.copy(up.quaternion).multiply(fore.quaternion).invert());
        hand.quaternion.slerp(q2.setFromUnitVectors(new THREE.Vector3(0.02 * s, -0.97, 0.22).normalize(), local), k);
      }
    }
  }
}
