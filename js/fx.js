// Effects: real recorded-style sounds (made with earshot), particles, decals (bullet holes, craters, cracks), tracers, muzzle flash, shell casings.
import * as THREE from 'three';
import { rand } from './config.js';

// ---------------- sound ----------------
const SFX = { shot_pistol: 3, shot_rifle: 3, shot_heavy: 2, reload: 0, dry: 0, casing: 3, hit_dirt: 3, hit_metal: 2, hit_wood: 2, hit_glass: 2, splash: 2, boom: 2, crash: 2, punch: 2, screech: 0, door: 0, fall: 2, tree_fall: 0 };
export const AU = { ctx: null, buf: {}, out: null, lis: new THREE.Vector3(), right: new THREE.Vector3(1, 0, 0), ready: false };
export function initAudio() {
  if (AU.ctx) return AU.ctx; const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
  const ctx = AU.ctx = new C(); const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = 0.002; comp.release.value = 0.2;
  const out = AU.out = ctx.createGain(); out.gain.value = 0.9; out.connect(comp); comp.connect(ctx.destination);
  const load = async (n) => { try { const r = await fetch(`./assets/sfx/${n}.mp3`); const a = await r.arrayBuffer(); AU.buf[n] = await new Promise((ok, no) => ctx.decodeAudioData(a, ok, no)); } catch (e) {} };
  const jobs = []; for (const [n, k] of Object.entries(SFX)) { if (!k) jobs.push(load(n)); else for (let i = 1; i <= k; i++) jobs.push(load(`${n}_${i}`)); }
  Promise.all(jobs).then(() => AU.ready = true);
  return ctx;
}
export function setListener(cam) { AU.lis.copy(cam.position); AU.right.set(1, 0, 0).applyQuaternion(cam.quaternion); }
// play a sound; with a position it gets quieter with distance and pans left/right
export function sfx(name, o = {}) {
  const ctx = AU.ctx; if (!ctx || ctx.state !== 'running') return; const k = SFX[name]; const b = AU.buf[k ? `${name}_${1 + (Math.random() * k | 0)}` : name]; if (!b) return;
  let vol = o.vol ?? 1, pan = 0;
  if (o.pos) { const dx = o.pos.x - AU.lis.x, dy = o.pos.y - AU.lis.y, dz = o.pos.z - AU.lis.z, d = Math.hypot(dx, dy, dz), ref = o.ref || 10;
    vol /= 1 + Math.pow(Math.max(0, d - ref * 0.3) / ref, 1.4); if (vol < 0.01) return; pan = d > 0.5 ? Math.max(-0.85, Math.min(0.85, (dx * AU.right.x + dy * AU.right.y + dz * AU.right.z) / d)) : 0; }
  const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = (o.rate || 1) * (1 + (Math.random() - 0.5) * (o.vary ?? 0.08));
  const g = ctx.createGain(); g.gain.value = vol; let node = s;
  if (o.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; node.connect(f); node = f; }
  node.connect(g); if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(AU.out); } else g.connect(AU.out);
  s.start(ctx.currentTime + (o.delay || 0));
}

// ---------------- particles (one draw call each for soft and glowing ones) ----------------
class Particles {
  constructor(scene, max, additive) {
    this.max = max; this.n = 0; const g = this.g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.alpha = new Float32Array(max); this.size = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.life0 = new Float32Array(max); this.grav = new Float32Array(max); this.drag = new Float32Array(max); this.grow = new Float32Array(max); this.a0 = new Float32Array(max); this.bounce = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uScale: { value: 500 }, uHard: { value: additive ? 0.15 : 0.55 } },
      vertexShader: 'attribute float alpha; attribute float size; varying float vA; varying vec3 vC; uniform float uScale; void main(){ vA=alpha; vC=color; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(size*uScale/max(0.1,-mv.z),1.,256.); }',
      fragmentShader: 'varying float vA; varying vec3 vC; uniform float uHard; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=vA*smoothstep(1.,uHard,d); if(a<0.004) discard; gl_FragColor=vec4(vC,a); }', vertexColors: true });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = additive ? 6 : 5; scene.add(this.pts);
  }
  spawn(x, y, z, vx, vy, vz, size, life, r, g, b, a, grav = 0, drag = 0, grow = 0, bounce = 0) {
    let i = this.n < this.max ? this.n++ : (Math.random() * this.max | 0); const i3 = i * 3;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z; this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    this.col[i3] = r; this.col[i3 + 1] = g; this.col[i3 + 2] = b; this.size[i] = size; this.life[i] = this.life0[i] = life; this.a0[i] = a; this.alpha[i] = a; this.grav[i] = grav; this.drag[i] = drag; this.grow[i] = grow; this.bounce[i] = bounce;
  }
  update(dt, floor) {
    for (let i = 0; i < this.n; i++) { if (this.life[i] <= 0) continue; const i3 = i * 3; this.life[i] -= dt;
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      const k = 1 - Math.min(1, this.drag[i] * dt); this.vel[i3] *= k; this.vel[i3 + 2] *= k; this.vel[i3 + 1] = this.vel[i3 + 1] * k - this.grav[i] * dt;
      this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      if (this.bounce[i] > 0) { const f = floor(this.pos[i3], this.pos[i3 + 2], this.pos[i3 + 1]); if (this.pos[i3 + 1] < f + 0.02) { this.pos[i3 + 1] = f + 0.02; if (this.vel[i3 + 1] < -0.5) this.vel[i3 + 1] *= -this.bounce[i]; else this.vel[i3 + 1] = 0; this.vel[i3] *= 0.6; this.vel[i3 + 2] *= 0.6; } }
      this.size[i] += this.grow[i] * dt; const t = this.life[i] / this.life0[i]; this.alpha[i] = this.a0[i] * Math.min(1, t * 3) * (this.grow[i] > 0 ? Math.min(1, t * 1.4) : 1); }
    while (this.n > 0 && this.life[this.n - 1] <= 0) this.n--;
    const g = this.g; g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.alpha.needsUpdate = g.attributes.size.needsUpdate = true; g.setDrawRange(0, this.n);
  }
}

// ---------------- textures ----------------
const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const R = (a, b) => a + Math.random() * (b - a);
// a crater: dark deep middle, a lit lip on one side and a shadowed lip on the other, a ring of thrown-out dirt and cracks
const craterTex = (base) => canvasTex(256, 256, (x, w) => { const c = w / 2;
  for (let k = 0; k < 70; k++) { const a = R(0, 6.28), d = R(52, 118), r = R(2, 7); x.fillStyle = `rgba(${base[0] * 0.8 | 0},${base[1] * 0.78 | 0},${base[2] * 0.75 | 0},${R(0.25, 0.7)})`; x.beginPath(); x.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, r, 0, 7); x.fill(); }
  x.strokeStyle = 'rgba(20,14,10,.55)'; x.lineWidth = 2; for (let k = 0; k < 9; k++) { let a = R(0, 6.28), d = 46; x.beginPath(); x.moveTo(c + Math.cos(a) * d, c + Math.sin(a) * d); for (let s = 0; s < 4; s++) { a += R(-0.25, 0.25); d += R(10, 22); x.lineTo(c + Math.cos(a) * d, c + Math.sin(a) * d); } x.stroke(); }
  let g = x.createRadialGradient(c, c, 30, c, c, 78); g.addColorStop(0, `rgba(${base[0] * 0.55 | 0},${base[1] * 0.5 | 0},${base[2] * 0.45 | 0},.95)`); g.addColorStop(0.75, `rgba(${base[0] * 0.75 | 0},${base[1] * 0.72 | 0},${base[2] * 0.68 | 0},.6)`); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.beginPath(); x.arc(c, c, 78, 0, 7); x.fill();
  g = x.createLinearGradient(c - 50, c - 50, c + 50, c + 50); g.addColorStop(0, 'rgba(255,240,215,.38)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.45)');
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = g; x.fillRect(0, 0, w, w); x.globalCompositeOperation = 'source-over';
  g = x.createRadialGradient(c + 6, c + 6, 4, c, c, 42); g.addColorStop(0, 'rgba(8,5,3,1)'); g.addColorStop(0.55, 'rgba(25,16,10,.95)'); g.addColorStop(1, 'rgba(40,28,18,0)'); x.fillStyle = g; x.beginPath(); x.arc(c, c, 44, 0, 7); x.fill();
  x.strokeStyle = 'rgba(255,235,200,.35)'; x.lineWidth = 3; x.beginPath(); x.arc(c, c, 40, 3.4, 5.4); x.stroke(); });
const holeTex = (rim, glass) => canvasTex(128, 128, (x, w) => { const c = w / 2;
  if (glass) { x.strokeStyle = 'rgba(235,245,255,.85)'; x.lineWidth = 1.4; for (let k = 0; k < 14; k++) { let a = k / 14 * 6.28 + R(-0.2, 0.2), d = 5; x.beginPath(); x.moveTo(c, c); for (let s = 0; s < 5; s++) { a += R(-0.2, 0.2); d += R(6, 12); x.lineTo(c + Math.cos(a) * d, c + Math.sin(a) * d); } x.stroke(); }
    x.lineWidth = 1; for (let r = 14; r < 56; r += R(9, 15)) { x.beginPath(); for (let k = 0; k <= 14; k++) { const a = k / 14 * 6.28, rr = r + R(-3, 3); k ? x.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr) : x.moveTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr); } x.stroke(); }
    x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.arc(c, c, 9, 0, 7); x.fill(); x.fillStyle = 'rgba(10,12,16,.9)'; x.beginPath(); x.arc(c, c, 4.5, 0, 7); x.fill(); return; }
  for (let k = 0; k < 16; k++) { const a = R(0, 6.28), d = R(8, 26); x.fillStyle = `rgba(${rim},${R(0.3, 0.7)})`; x.beginPath(); x.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, R(2, 6), 0, 7); x.fill(); }
  const g = x.createRadialGradient(c, c, 2, c, c, 22); g.addColorStop(0, 'rgba(5,4,3,1)'); g.addColorStop(0.45, 'rgba(25,20,16,.95)'); g.addColorStop(1, `rgba(${rim},0)`); x.fillStyle = g; x.beginPath(); x.arc(c, c, 22, 0, 7); x.fill(); });
const starTex = canvasTex(128, 128, (x, w) => { const c = w / 2; const g = x.createRadialGradient(c, c, 0, c, c, c); g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(0.18, 'rgba(255,220,140,.95)'); g.addColorStop(0.45, 'rgba(255,140,40,.35)'); g.addColorStop(1, 'rgba(255,100,20,0)'); x.fillStyle = g;
  x.beginPath(); for (let k = 0; k < 14; k++) { const a = k / 14 * 6.28, r = k % 2 ? c * 0.32 : c * R(0.75, 1); x.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r); } x.closePath(); x.fill(); });

// ---------------- the effects system ----------------
export function makeFx(scene, floorAt) {
  const soft = new Particles(scene, 2600, false), glow = new Particles(scene, 1400, true);
  const TEX = { dirt: craterTex([150, 118, 84]), road: craterTex([92, 92, 96]), deck: craterTex([170, 162, 150]),
    concrete: holeTex('170,160,148', false), metal: holeTex('60,62,66', false), bark: holeTex('70,48,30', false), glass: holeTex('', true) };
  const decals = [], craters = [], MAXD = 160;
  const decalGeo = new THREE.PlaneGeometry(1, 1);
  const mats = {}; const matFor = (k) => mats[k] ||= new THREE.MeshStandardMaterial({ map: TEX[k], transparent: true, depthWrite: false, roughness: k === 'glass' ? 0.1 : 0.95, metalness: k === 'metal' ? 0.5 : 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const _n = new THREE.Vector3(), _p = new THREE.Vector3();
  function decal(kind, p, n, size, parent = null) {
    const m = new THREE.Mesh(decalGeo, matFor(kind)); m.scale.set(size, size, 1); m.renderOrder = 3;
    _n.copy(n).normalize(); m.position.copy(p).addScaledVector(_n, 0.012); m.lookAt(_p.copy(m.position).add(_n)); m.rotateZ(rand() * 6.28);
    if (parent) { parent.worldToLocal(m.position); const q = parent.getWorldQuaternion(new THREE.Quaternion()).invert(); m.quaternion.premultiply(q); parent.add(m); } else scene.add(m);
    decals.push(m); if (decals.length > MAXD) { const o = decals.shift(); o.parent && o.parent.remove(o); const ci = craters.indexOf(o); if (ci >= 0) craters.splice(ci, 1); }
    return m;
  }
  // a hole in the ground: repeated hits in the same place make it wider and deeper
  function crater(kind, p, size) {
    for (const c of craters) if (c.position.distanceToSquared(p) < (c.scale.x * 0.3) ** 2) { const s = Math.min(c.userData.max, c.scale.x + size * 0.35); c.scale.set(s, s, 1); return c; }
    const c = decal(kind, p, _n.set(0, 1, 0), size); c.userData.max = size * 3.2; craters.push(c); return c;
  }
  // tracer: a fast bright streak + (for big guns) a thin smoke trail that hangs in the air
  const trGeo = new THREE.BoxGeometry(1, 1, 1); trGeo.translate(0, 0, 0.5);
  const trMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.5, 1.4), toneMapped: false, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const tracers = [];
  function tracer(a, b, o = {}) { const d = a.distanceTo(b); if (d < 0.5) return; const m = new THREE.Mesh(trGeo, trMat); const len = Math.min(o.len || 5, d); m.scale.set((o.w || 0.02) * 0.6, (o.w || 0.02) * 0.6, len); m.position.copy(a); m.lookAt(b); m.renderOrder = 7; scene.add(m);
    tracers.push({ m, a: a.clone(), dir: b.clone().sub(a).normalize(), d, s: 0, len, speed: o.speed || 520 });
    if (o.trail) { const n = Math.min(40, d / 1.6 | 0); for (let i = 1; i < n; i++) { const t = i / n; soft.spawn(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, R(-0.05, 0.05), R(0.02, 0.12), R(-0.05, 0.05), 0.09, o.trail, 0.85, 0.85, 0.85, 0.16, 0, 0.3, 0.25); } } }
  // muzzle flash: two crossed glowing stars + a light + smoke
  const flashMat = new THREE.MeshBasicMaterial({ map: starTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, color: new THREE.Color(1.5, 1.15, 0.7), side: THREE.DoubleSide });
  const flash = new THREE.Group(); for (let k = 0; k < 3; k++) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flashMat); if (k === 1) pl.rotation.y = Math.PI / 2; if (k === 2) { pl.rotation.x = Math.PI / 2; pl.scale.set(0.55, 0.55, 1); } else { pl.scale.set(0.5, 1, 1); pl.position.z = 0.32; pl.rotation.z = Math.PI / 2; } flash.add(pl); }
  flash.visible = false; flash.renderOrder = 8; scene.add(flash); let flashT = 0;
  const flashLight = new THREE.PointLight('#ffc070', 0, 9, 2); scene.add(flashLight);
  function muzzle(p, dir, big = 1) { flash.position.copy(p); flash.lookAt(_p.copy(p).add(dir)); flash.rotateZ(rand() * 6.28); flash.scale.setScalar(R(0.2, 0.34) * big); flash.visible = true; flashT = 0.04; flashLight.position.copy(p); flashLight.intensity = 6 * big;
    for (let k = 0; k < 2 + big; k++) soft.spawn(p.x + dir.x * 0.15, p.y + dir.y * 0.15, p.z + dir.z * 0.15, dir.x * R(0.4, 1.4) + R(-0.2, 0.2), dir.y * R(0.4, 1.4) + R(0, 0.3), dir.z * R(0.4, 1.4) + R(-0.2, 0.2), 0.07 * big, R(0.4, 0.9), 0.75, 0.75, 0.75, 0.1, -0.2, 2, 0.35);
    for (let k = 0; k < 4; k++) glow.spawn(p.x, p.y, p.z, dir.x * R(4, 9) + R(-1, 1), dir.y * R(4, 9) + R(-1, 1), dir.z * R(4, 9) + R(-1, 1), 0.035, R(0.05, 0.12), 1, 0.7, 0.3, 1, 0, 2); }
  // shell casings: little brass cylinders that fly out to the right and bounce
  const CAS = 48, casGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.026, 6); casGeo.rotateX(Math.PI / 2);
  const casMesh = new THREE.InstancedMesh(casGeo, new THREE.MeshStandardMaterial({ color: '#c9a04a', metalness: 1, roughness: 0.3 }), CAS); casMesh.frustumCulled = false; casMesh.count = CAS; scene.add(casMesh);
  const cas = Array.from({ length: CAS }, () => ({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), t: 0, b: 0 })); let casI = 0;
  const _m = new THREE.Matrix4(), _qq = new THREE.Quaternion(), _s1 = new THREE.Vector3(1, 1, 1), _hid = new THREE.Matrix4().makeScale(0, 0, 0);
  function casing(p, right, up, scale = 1) { const c = cas[casI++ % CAS]; c.p.copy(p); c.v.copy(right).multiplyScalar(R(1.6, 2.6)).addScaledVector(up, R(1.6, 2.8)); c.v.x += R(-0.3, 0.3); c.v.z += R(-0.3, 0.3); c.w.set(R(-20, 20), R(-20, 20), R(-20, 20)); c.t = 6; c.b = 0; c.s = scale; }
  function update(dt, camera, pr = 1) {
    soft.mat.uniforms.uScale.value = glow.mat.uniforms.uScale.value = innerHeight * pr / (2 * Math.tan(camera.fov * Math.PI / 360));
    soft.update(dt, floorAt); glow.update(dt, floorAt);
    for (let i = tracers.length - 1; i >= 0; i--) { const t = tracers[i]; t.s += t.speed * dt; const head = Math.min(t.d, t.s), tail = Math.max(0, t.s - t.len);
      if (tail >= t.d - 0.01) { scene.remove(t.m); tracers.splice(i, 1); continue; } t.m.position.copy(t.a).addScaledVector(t.dir, tail); t.m.scale.z = Math.max(0.01, head - tail); }
    if (flashT > 0) { flashT -= dt; if (flashT <= 0) { flash.visible = false; flashLight.intensity = 0; } }
    for (let i = 0; i < CAS; i++) { const c = cas[i]; if (c.t <= 0) { casMesh.setMatrixAt(i, _hid); continue; } c.t -= dt;
      if (c.b < 3) { c.v.y -= 9.8 * dt; c.p.addScaledVector(c.v, dt); c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt; const f = floorAt(c.p.x, c.p.z, c.p.y);
        if (c.p.y < f + 0.006) { c.p.y = f + 0.006; c.v.y = -c.v.y * 0.35; c.v.x *= 0.5; c.v.z *= 0.5; c.w.multiplyScalar(0.5); if (c.b === 0) sfx('casing', { pos: c.p, vol: 0.12, ref: 3, rate: 1.4, vary: 0.25 }); c.b++; if (c.b >= 3) { c.r.x = Math.PI / 2 * 0; c.r.z = 0; } } }
      _qq.setFromEuler(c.r); _m.compose(c.p, _qq, _s1.setScalar(c.s || 1)); casMesh.setMatrixAt(i, _m); }
    casMesh.instanceMatrix.needsUpdate = true;
  }
  // ready-made bursts
  const B = {
    dust(p, n, col, size = 0.25, up = 1) { for (let k = 0; k < n; k++) soft.spawn(p.x, p.y + 0.05, p.z, R(-0.8, 0.8), R(0.6, 2.2) * up, R(-0.8, 0.8), size * R(0.6, 1.3), R(0.7, 1.8), col[0], col[1], col[2], 0.55, 0.6, 1.8, size * 1.6); },
    chunks(p, n, col, sp = 3, size = 0.04) { for (let k = 0; k < n; k++) soft.spawn(p.x, p.y + 0.03, p.z, R(-sp, sp) * 0.6, R(1.5, 4.5), R(-sp, sp) * 0.6, size * R(0.6, 1.4), R(1.2, 2.6), col[0] * R(0.7, 1.1), col[1] * R(0.7, 1.1), col[2] * R(0.7, 1.1), 1, 12, 0.3, 0, 0.35); },
    sparks(p, n, n2) { for (let k = 0; k < n; k++) { const vx = R(-3, 3) + (n2 ? n2.x * 3 : 0), vy = R(0.5, 4) + (n2 ? n2.y * 3 : 0), vz = R(-3, 3) + (n2 ? n2.z * 3 : 0); glow.spawn(p.x, p.y, p.z, vx, vy, vz, R(0.02, 0.04), R(0.12, 0.4), 1, R(0.55, 0.85), 0.3, 1, 9, 1, 0, 0.4); } },
    shards(p, n, n2) { for (let k = 0; k < n; k++) glow.spawn(p.x, p.y, p.z, R(-1.5, 1.5) + n2.x * 2, R(-0.5, 1.5) + n2.y * 2, R(-1.5, 1.5) + n2.z * 2, R(0.015, 0.03), R(0.6, 1.4), 0.55, 0.65, 0.75, 0.8, 9.8, 0.3, 0, 0.3); },
    splash(p, n) { for (let k = 0; k < n; k++) soft.spawn(p.x + R(-0.2, 0.2), p.y + 0.05, p.z + R(-0.2, 0.2), R(-0.9, 0.9), R(2.5, 6), R(-0.9, 0.9), R(0.06, 0.14), R(0.7, 1.3), 0.85, 0.93, 1, 0.75, 9.8, 0.2, 0.05); B.dust(p, 4, [0.9, 0.95, 1], 0.35, 0.5); },
    leaves(p, n) { for (let k = 0; k < n; k++) soft.spawn(p.x + R(-2, 2), p.y + R(-0.5, 0.5), p.z + R(-2, 2), R(-0.6, 0.6), R(-0.4, 0.2), R(-0.6, 0.6), R(0.08, 0.16), R(2.5, 4.5), R(0.18, 0.32), R(0.32, 0.45), R(0.1, 0.18), 1, 0.9, 1.6, 0, 0.1); },
    blood(p, d, n) { for (let k = 0; k < n; k++) soft.spawn(p.x, p.y, p.z, d.x * R(1, 3) + R(-0.8, 0.8), R(0.3, 2.2), d.z * R(1, 3) + R(-0.8, 0.8), R(0.03, 0.06), R(0.5, 1), 0.42, 0.03, 0.05, 1, 9.8, 0.4, 0, 0.05); },
    smoke(p, n, dark = 0.25, size = 1) { for (let k = 0; k < n; k++) soft.spawn(p.x + R(-0.5, 0.5), p.y + R(0, 0.6), p.z + R(-0.5, 0.5), R(-0.4, 0.4), R(1, 2.5), R(-0.4, 0.4), size * R(0.8, 1.6), R(2, 4), dark, dark, dark, 0.5, -0.2, 0.6, size * 0.9); },
    fire(p, n, size = 1) { for (let k = 0; k < n; k++) glow.spawn(p.x + R(-0.6, 0.6), p.y + R(0, 0.5), p.z + R(-0.6, 0.6), R(-0.5, 0.5), R(1.5, 4), R(-0.5, 0.5), size * R(0.4, 0.9), R(0.3, 0.8), 1, R(0.35, 0.6), 0.1, 0.9, -1, 0.5, -0.4); },
  };
  return { decal, crater, tracer, muzzle, casing, update, B, soft, glow, decals };
}
