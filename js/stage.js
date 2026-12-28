// Lights, fabric and the turntable.
import * as THREE from 'three';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';
import { sculpt, mannequin, hands, belt, cutFor } from './figure.js';
import { Rig } from './motion.js';

const PATTERN = { plain: 0, striped: 1, checked: 2, printed: 3, textured: 4 };
const WEAVE = { knit: 1, sweatshirt: 0.35, hoodie: 0.35, joggers: 0.35, puffer: 0, 'rain jacket': 0 };
const SHOES = new Set(['dress shoes', 'boots', 'sneakers', 'trainers']);
const KIND = { bottom: 'lower', shoes: 'shoes' };
const SHORT = new Set(['tee', 'training top', 'polo', 'short-sleeve shirt']);
const SMART = new Set(['trousers', 'chinos']);

// Real fabric, cut from a picture of the front of the shirt.
const loader = new THREE.TextureLoader(), arts = new Map();
function art(item) {
  if (!item?.art) return null;
  if (!arts.has(item.art)) {
    const a = { map: null };
    a.done = loader.loadAsync(`${item.art}.webp`).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 8; a.map = t; }).catch(() => arts.delete(item.art)); // plain colour until it can be fetched
    arts.set(item.art, a);
  }
  return arts.get(item.art);
}

function clothMaterial(item, lines, cover, tuck, under = 0) {
  const shoe = SHOES.has(item.type), shiny = item.type === 'dress shoes' || item.type === 'puffer';
  const m = new THREE.MeshPhysicalMaterial({
    color: item.color, side: THREE.DoubleSide, roughness: shoe ? (shiny ? 0.32 : 0.6) : shiny ? 0.5 : 0.88, metalness: 0,
    sheen: shoe ? 0 : 0.45, sheenRoughness: 0.55, sheenColor: new THREE.Color(item.color).lerp(new THREE.Color('#fff'), 0.35),
    clearcoat: item.type === 'dress shoes' ? 0.5 : 0, clearcoatRoughness: 0.25,
  });
  const segs = Array.from({ length: 12 }, (_, i) => new THREE.Vector4(...(lines[i] ?? [9, 9, 9, 9])));
  const u = m.userData.u = {
    uReveal: { value: 1 }, uUnder: { value: under }, uPattern: { value: art(item)?.map ? 0 : PATTERN[item.pattern] ?? 0 }, uWeave: { value: shoe ? 0 : WEAVE[item.type] ?? 0.12 }, uSegs: { value: segs },
    uCover: { value: new THREE.Vector4(cover?.x ?? 9, cover?.low ?? -9, cover?.high ?? 9, tuck ? 1.01 : -9) },
    uNeck: { value: new THREE.Vector3(...(cover?.neck ?? [0, 0, 0])) },
    uArt: { value: art(item)?.map ?? null }, uHasArt: { value: art(item)?.map ? 1 : 0 }, uLoose: { value: 0 },
    uLight: { value: new THREE.Color(item.color).getHSL({}).l > 0.45 ? 1 : 0 },
  };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj; varying vec3 vObjN; uniform float uReveal, uUnder;')
      .replace('#include <begin_vertex>', 'vObj = position; vObjN = normal; vec3 transformed = position + normal * ((1.0 - uReveal) * 0.05 - uUnder * (1.0 - smoothstep(1.38, 1.47, position.y)));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vObj; varying vec3 vObjN; uniform float uReveal, uPattern, uWeave, uLight; uniform vec4 uSegs[12]; uniform vec4 uCover; uniform vec3 uNeck; uniform sampler2D uArt; uniform float uHasArt, uLoose;
      float hash(vec3 p) { return fract(sin(dot(floor(p), vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float seg(vec2 p, vec4 s) { vec2 a = p - s.xy, b = s.zw - s.xy; return length(a - b * clamp(dot(a, b) / max(dot(b, b), 1e-6), 0.0, 1.0)); }
      float band(float x, float w) { float f = min(fwidth(x), 0.12) + 0.001; return 1.0 - smoothstep(w - f, w + f, abs(fract(x) - 0.5)); }
      // Distance round the body or the sleeve, so patterns wrap instead of smearing.
      float around() {
        if (abs(vObj.x) < 0.2 || vObj.y < 0.8) return abs(vObjN.x) > 0.8 ? sign(vObj.x) * (0.17 + vObj.z) : vObj.x; // front, back, and side panels
        vec2 q = vec2(vObj.x - sign(vObj.x) * mix(0.17, 0.283, clamp((1.4 - vObj.y) / 0.52, 0.0, 1.0)), vObj.z); return atan(q.x, q.y) * 0.07;
      }
      // Distance round the chest from the centre front, or the centre back, by walking the outline of the body.
      float girth() {
        float a = atan(abs(vObj.x) / 0.205, (vObj.z > -0.02 ? vObj.z : -vObj.z) / 0.135), s = 0.0, h = a / 8.0;
        for (int i = 0; i < 8; i++) { float t = (float(i) + 0.5) * h; s += length(vec2(0.205 * cos(t), 0.135 * sin(t))) * h; }
        // Over the shoulders cloth hangs straight rather than gathering at the neck.
        return mix(s, abs(vObj.x) * 1.04, smoothstep(1.2, 1.36, vObj.y));
      }
      // The picture covers the front. Sleeves, sides and back repeat its left panel, which has no pocket or buttons.
      vec3 fabric() {
        float side = smoothstep(1.24, 1.44, vObj.y); vec2 dx, dy;
        float g = girth(), low = 1.0 - (1.455 - vObj.y) / 0.586; vec2 uv; bool sleeve = abs(vObj.x) > mix(0.196, 0.178, side);
        if (sleeve) {
          vec2 q = vec2(abs(vObj.x) - mix(0.17, 0.283, clamp((1.4 - vObj.y) / 0.52, 0.0, 1.0)), vObj.z);
          uv = vec2(atan(q.x, q.y) * 0.07 / 0.4464, low);
        } else uv = vec2(g / 0.4464, low);
        bool front = uLoose < 0.5 && !sleeve && vObj.z > -0.02 && g < 0.2232;
        dx = dFdx(uv); dy = dFdy(uv); if (length(dx) + length(dy) > 0.2) { dx = vec2(0.002); dy = vec2(0.002); }
        if (front) uv.x = 0.5 + sign(vObj.x) * uv.x;
        else { float t = abs(fract((uv.x + 0.08) / 0.72) * 2.0 - 1.0); uv.x = 0.04 + 0.36 * t; }
        return textureGrad(uArt, uv, dx, dy).rgb;
      }
      float knitH(float a) { float k = a * 170.0; return abs(fract(k) - 0.5) * 2.0; }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (abs(vObj.x) > uCover.x || vObj.y < uCover.y || vObj.y > uCover.z || (vObj.y < uCover.w && abs(vObj.x) < 0.215)) discard;
      if (uNeck.x > 0.0 && length(vec2(vObj.x / uNeck.x, (vObj.z + 0.012) / (vObj.z > -0.012 ? uNeck.y : uNeck.z))) > 1.03) discard; // only what the neckline shows
      float grainR = hash(vObj * 260.0); if (grainR > uReveal * 1.02) discard;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      if (uHasArt > 0.5) diffuseColor.rgb = fabric();
      float ar = around(); vec3 ink = mix(vec3(0.85), vec3(0.09, 0.085, 0.09), uLight);
      if (uPattern == 1.0) { float w = band(ar * 26.0, 0.09) + band(ar * 26.0 + 0.26, 0.035); diffuseColor.rgb = mix(diffuseColor.rgb, ink, clamp(w, 0.0, 1.0) * 0.62); }
      if (uPattern == 2.0) { float w = band(ar * 17.0, 0.16) * 0.5 + band(vObj.y * 17.0, 0.16) * 0.5; float t = band(ar * 17.0 + 0.5, 0.03) + band(vObj.y * 17.0 + 0.5, 0.03); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.8), ink, uLight), w * 0.32 + clamp(t, 0.0, 1.0) * 0.2); }
      if (uPattern == 3.0) { vec2 g = vec2(ar, vObj.y) * 30.0; g.x += step(1.0, mod(g.y, 2.0)) * 0.5; float r = length(fract(g) - 0.5); diffuseColor.rgb = mix(diffuseColor.rgb, ink, (1.0 - smoothstep(0.09, 0.09 + fwidth(g.y) + 0.01, r)) * 0.8); }
      if (uPattern == 4.0) { float n = hash(vec3(ar * 420.0, vObj.y * 420.0, 1.0)) * 0.5 + hash(vec3(ar * 170.0, vObj.y * 900.0, 3.0)) * 0.5; diffuseColor.rgb *= 0.86 + n * 0.26; }
      float yarn = hash(vec3(ar * 900.0, vObj.y * 300.0, 0.0)) * hash(vec3(ar * 300.0, vObj.y * 900.0, 2.0)); diffuseColor.rgb *= 0.965 + yarn * (uHasArt > 0.5 ? 0.05 : 0.12);
      diffuseColor.rgb *= 1.0 - uWeave * 0.28 * (1.0 - knitH(ar)) * (1.0 - smoothstep(0.2, 0.7, fwidth(ar * 170.0)));
      if (vObjN.z > 0.05 && uHasArt < 0.5) { float d = 9.0; for (int i = 0; i < 12; i++) d = min(d, seg(vec2(abs(vObj.x), vObj.y), uSegs[i])); float f = fwidth(vObj.y) + 0.0002; diffuseColor.rgb *= 1.0 - 0.34 * (1.0 - smoothstep(0.0004, 0.0006 + f, d)); }
      if (!gl_FrontFacing) diffuseColor.rgb *= 0.45;`);
  };
  return m;
}
const flat = (color, roughness = 0.5) => new THREE.MeshStandardMaterial({ color, roughness });

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 0.92; // keeps cloth close to its true colour
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    const scene = this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.42; pm.dispose();
    this.camera = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
    const key = new THREE.DirectionalLight('#fff3e6', 2.5); key.position.set(-1.8, 3.2, 2.6); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -0.8, right: 0.8, top: 1.2, bottom: -1.1, near: 1, far: 7 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.006; key.shadow.radius = 5;
    key.target.position.set(0, 0.9, 0);
    const rimL = new THREE.DirectionalLight('#ffd9c4', 2.2); rimL.position.set(2.6, 2.1, -2.2);
    const rimR = new THREE.DirectionalLight('#ffe9e0', 1.5); rimR.position.set(-2.6, 1.6, -2.4);
    scene.add(key, key.target, rimL, rimR);
    this.table = new THREE.Group(); scene.add(this.table);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.07, 128), new THREE.MeshPhysicalMaterial({ color: '#4a1520', roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.35 }));
    plinth.position.y = -0.0355; plinth.receiveShadow = true; scene.add(plinth);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.0035, 8, 160), new THREE.MeshStandardMaterial({ color: '#d9a869', metalness: 1, roughness: 0.25 }));
    edge.rotation.x = Math.PI / 2; edge.position.y = -0.002; scene.add(edge);
    const bronze = new THREE.MeshPhysicalMaterial({ color: '#c9a184', roughness: 0.42, metalness: 0.25, clearcoat: 0.25, clearcoatRoughness: 0.4 });
    // Skin under clothes is not drawn, so it can't show through when cloth bends. 0: bare, 1: short sleeves, 2: long sleeves.
    this.dressed = { value: 0 };
    bronze.onBeforeCompile = (s) => {
      s.uniforms.uDressed = this.dressed;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform float uDressed;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uDressed > 0.5 && vRest.y > 0.935 && vRest.y < 1.44 && (uDressed > 1.5 || abs(vRest.x) < 0.2 || vRest.y > 1.26)) discard;');
    };
    this.rig = new Rig(this.table);
    for (const geo of [mannequin(), hands()]) { const m = this.rig.mesh(geo, bronze, 'body'); m.castShadow = m.receiveShadow = true; this.table.add(m); }
    this.worn = {}; this.angle = -0.38; this.spin = 0; this.tilt = 0; this.dirty = true; this.anims = [];
    this.frame = { y: 0.93, h: 2.12, x: 0 };
    this.#drag();
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.visible = true;
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.dirty = true; }).observe(canvas);
    let last = 0;
    const tick = (t) => {
      requestAnimationFrame(tick);
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      if (!this.visible || document.hidden) return;
      if (!this.held) { this.angle += this.spin * dt; this.spin *= 0.94; }
      if (!this.still && !this.paused) this.rig.update(dt);
      for (const a of [...this.anims]) { a.t = Math.min(1, a.t + dt / 0.75); a.fn(a.t); if (a.t === 1) this.anims.splice(this.anims.indexOf(a), 1); this.dirty = true; }
      if (this.dirty || this.held || Math.abs(this.spin) > 0.001 || (!this.still && !this.paused)) this.render();
    };
    requestAnimationFrame(tick);
  }
  #drag() {
    const c = this.canvas; let x = 0, time = 0;
    let from = null;
    c.addEventListener('pointerdown', (e) => { this.held = true; from = [e.clientX, e.clientY]; x = e.clientX; time = e.timeStamp; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', (e) => { if (!this.held) return; const d = (e.clientX - x) * 0.009; this.angle += d; this.spin = d / Math.max(0.008, (e.timeStamp - time) / 1000); x = e.clientX; time = e.timeStamp; });
    for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, (e) => { this.held = false;
      if (n === 'pointerup' && from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 8) { this.spin = 0; const s = this.pick(e.clientX, e.clientY); if (s) this.onTap?.(s); }
      this.spin = Math.max(-6, Math.min(6, this.spin)); });
    c.addEventListener('keydown', (e) => { const d = { ArrowLeft: -0.3, ArrowRight: 0.3 }[e.key]; if (d) { this.angle += d; this.dirty = true; e.preventDefault(); } });
  }
  resize(w, h) { this.size = [w, h]; this.renderer.setSize(w, h, false); this.aim(w / h); this.dirty = true; }
  aim(aspect, f = this.frame) {
    const c = this.camera, fov = (c.fov * Math.PI) / 360, need = Math.max(f.h, 1.12 / aspect);
    c.aspect = aspect;
    const d = need / 2 / Math.tan(fov);
    c.position.set(0, f.y + 0.16, d); c.lookAt(0, f.y, 0);
    c.setViewOffset(1000 * aspect, 1000, -f.x * 1000 * aspect, 0, 1000 * aspect, 1000);
    c.updateProjectionMatrix();
  }
  render() { this.table.rotation.y = this.angle; this.renderer.render(this.scene, this.camera); this.dirty = false; }

  // Someone who has just been handed a new piece looks down and straightens it.
  react(slot) { if (!this.still && !this.paused) this.rig.play(slot === 'shoes' ? 'step' : slot === 'bottom' ? 'hip' : 'cuffs'); }
  #build(slots) {
    const g = {}, tucked = slots.top?.type === 'shirt' && SMART.has(slots.bottom?.type), closes = (i) => i && ['knit', 'sweatshirt', 'puffer'].includes(cutFor(i.type)), shut = closes(slots.layer) || closes(slots.outerwear);
    for (const [slot, item] of Object.entries(slots)) {
      const type = item && slot !== 'accessory' && cutFor(item.type);
      if (!type) continue;
      const tuck = slot === 'top' && tucked;
      // Layers underneath are trimmed where the piece on top hides them, so nothing pokes through.
      let cover = null;
      const above = slot === 'top' ? [slots.layer, slots.outerwear].filter(Boolean) : slot === 'layer' ? [slots.outerwear].filter(Boolean) : [];
      if (above.length) {
        const closed = above.some(closes);
        cover = closed ? { x: 0.12, low: 1.44, neck: sculpt(cutFor(above.find(closes).type)).cut.neck } : { x: 0.165, low: slot === 'top' && !tuck ? 0.875 : -9 };
      }
      if (slot === 'bottom' && (!tucked || shut) && slots.top) cover = { high: 0.885 };
      const parts = sculpt(type, tuck), group = new THREE.Group(), under = !above.length || tuck ? 0 : slot === 'layer' ? 0.017 : cutFor(item.type) === 'short-sleeve shirt' ? 0.022 : 0.014, mat = clothMaterial(item, parts.lines, cover, tuck, under);
      const add = (geo, m) => { const x = this.rig.mesh(geo, m, KIND[slot] ?? 'upper', parts.cut); x.castShadow = !above.length; x.receiveShadow = true; group.add(x); }; // trimmed parts would still throw a shadow
      add(parts.shell, mat);
      const real = art(item)?.map; // its own buttons and pocket are in the picture
      if (parts.cloth.length) {
        const hidden = slot === 'top' && above.length && cover.x === 0.12 && cutFor(item.type) !== 'shirt';
        const pm = clothMaterial(item, parts.lines, cover && { x: cover.x, low: cover.low, neck: cover.neck }, false, under);
        if (real) pm.userData.u.uLoose.value = 1; // a collar is cut from the plain part of the cloth
        if (real && item.collar === 'plain') pm.userData.u.uHasArt.value = 0;
        if (!hidden) (real ? parts.cloth.slice(0, 1) : parts.cloth).forEach((c) => add(c, pm));
        mat.userData.more = pm;
      }
      const light = new THREE.Color(item.color).getHSL({}).l > 0.5;
      if (!real && (!cover || cover.x !== 0.12)) parts.trim.forEach((c) => add(c, flat(type === 'blazer' || type === 'coat' ? '#2a2320' : light ? '#f3efe8' : '#35302e', 0.35)));
      if (slot === 'bottom' && tucked && !shut) {
        const b = this.belt ??= belt(), hide = flat('#2b1a13', 0.4);
        add(b.geo, hide);
        const buckle = new THREE.TorusGeometry(0.0145, 0.0021, 8, 4); buckle.rotateZ(Math.PI / 4).scale(1.15, 1.05, 1).translate(0, 1, b.z + 0.008);
        add(buckle, new THREE.MeshStandardMaterial({ color: '#d9b27a', metalness: 1, roughness: 0.25 }));
      }
      if (parts.lace) add(parts.lace, flat(SHOES.has(item.type) && item.type !== 'sneakers' && item.type !== 'trainers' ? '#1a1210' : '#f4f1ec', 0.8));
      if (parts.sole) add(parts.sole, flat(type === 'dress shoes' || type === 'boots' ? '#1c1513' : '#f1eee8', 0.7));
      group.userData = { id: item.id, key: `${item.id}|${real ? 'art' : ''}|${item.type}${item.color}${item.pattern}|${tuck}|${JSON.stringify(cover)}|${under}`, mat };
      g[slot] = group;
    }
    return g;
  }
  /** Which piece is under this point on the screen: its slot, or null. */
  pick(px, py) {
    const r = this.canvas.getBoundingClientRect(), ray = new THREE.Raycaster(), all = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3);
    ray.setFromCamera(new THREE.Vector2(((px - r.left) / r.width) * 2 - 1, 1 - ((py - r.top) / r.height) * 2), this.camera);
    this.scene.updateMatrixWorld();
    let best = null;
    for (const [slot, g] of Object.entries(this.worn)) {
      g.traverse((o) => { if (o.isSkinnedMesh) o.boundingSphere = all; }); // it moves, so don't trust a cached one
      const hit = ray.intersectObject(g, true)[0];
      if (hit && (!best || hit.distance < best.distance)) best = { slot, distance: hit.distance };
    }
    return best?.slot ?? null;
  }
  /** Resolves once the pictures for these clothes are here, or can't be had. */
  load(slots) { return Promise.all(Object.values(slots).map((i) => art(i)?.done)); }
  wear(slots, animate = true) {
    this.asked = slots;
    if (Object.values(slots).some((i) => i?.art && !art(i)?.map)) this.load(slots).then(() => { if (this.asked === slots && Object.values(slots).some((i) => i?.art && arts.get(i.art)?.map)) this.#dress(slots, false); });
    this.#dress(slots, animate);
  }
  #dress(slots, animate) {
    const next = this.#build(slots), tops = ['top', 'layer', 'outerwear'].map((s) => slots[s]).filter(Boolean);
    this.dressed.value = !slots.top ? 0 : tops.some((i) => !SHORT.has(cutFor(i.type))) ? 2 : 1;
    for (const slot of new Set([...Object.keys(this.worn), ...Object.keys(next)])) {
      const old = this.worn[slot], now = next[slot];
      if (old?.userData.key === now?.userData.key) { if (now) next[slot] = old; continue; }
      if (old) { this.table.remove(old); old.traverse((o) => o.material?.dispose()); }
      if (!now) continue;
      this.table.add(now);
      if (animate && !this.still && old?.userData.id !== now.userData.id) {
        const mats = [now.userData.mat, now.userData.mat.userData.more].filter(Boolean);
        const set = (t) => mats.forEach((m) => { m.userData.u.uReveal.value = 1 - (1 - t) ** 3; });
        set(0); this.anims.push({ t: 0, fn: set });
      }
    }
    this.worn = next; this.dirty = true;
  }
  /** Draw another outfit into a 2D canvas without disturbing what is on screen. */
  snapshot(slots, target, angle = -0.42) {
    const keep = { dressed: this.dressed.value, worn: this.worn, angle: this.angle, anims: this.anims, ratio: this.renderer.getPixelRatio() }, [w, h] = [target.width, target.height];
    this.table.remove(...Object.values(keep.worn));
    this.worn = {}; this.#dress(slots, false);
    this.angle = angle; this.renderer.setPixelRatio(1); this.renderer.setSize(w, h, false); this.aim(w / h, { y: 0.92, h: 2.02, x: 0 });
    this.rig.pose(true); this.render();
    target.getContext('2d').drawImage(this.canvas, 0, 0);
    for (const g of Object.values(this.worn)) { this.table.remove(g); g.traverse((o) => o.material?.dispose()); }
    Object.assign(this, { worn: keep.worn, angle: keep.angle, anims: keep.anims });
    this.table.add(...Object.values(keep.worn)); this.dressed.value = keep.dressed;
    this.renderer.setPixelRatio(keep.ratio); this.resize(...this.size); this.rig.pose(this.still); this.render();
  }
}
