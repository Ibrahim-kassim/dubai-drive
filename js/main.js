// DUBAI DRIVE: game loop, player, cars, people, weapon, police, doors, HUD, sound.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { TAU, clamp, lerp, wrapA, rand, pick, LAKE_R, RING_R, RING_W, LANE, MED, BLVD, CROSS, STUNT, DECK_Y, MALL, INTERIOR_X } from './config.js';
import { buildWorld } from './world.js';
import { makeHuman, poseHuman, randomLook } from './human.js';
import { makeCar, damageCar, updateCarFx, wreck, randomType, TYPES } from './cars.js';

const Q = new URLSearchParams(location.search), REC = Q.has('rec'), MOBILE = matchMedia('(pointer: coarse)').matches;
let NIGHT = Q.get('t') === 'night';
const $ = id => document.getElementById(id);

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, preserveDrawingBuffer: REC, powerPreference: 'high-performance' });
renderer.setPixelRatio(REC ? 1 : Math.min(devicePixelRatio, MOBILE ? 1.4 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(new THREE.Color('#d6a27a'), 0.0011);
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 6000);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: MOBILE ? 0 : 4 }));
composer.addPass(new RenderPass(scene, camera)); const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.5, 0.9); composer.addPass(bloom); composer.addPass(new OutputPass());
const W = buildWorld(scene, renderer, MOBILE);

let envRT = null;
function applyTime() {
  const U = W.skyU;
  if (NIGHT) { U.top.value.set('#03060f'); U.mid.value.set('#0b1630'); U.hor.value.set('#3a2a3a'); U.sunK.value = 0; U.stars.value = 1; scene.fog.color.set('#1a1622'); scene.fog.density = 0.0009;
    W.hemi.color.set('#6d7fb0'); W.hemi.groundColor.set('#1b1410'); W.hemi.intensity = 0.4; W.sun.color.set('#8ea6ff'); W.sun.intensity = 0.35; renderer.toneMappingExposure = 1.05; bloom.strength = 0.95; bloom.threshold = 0.75; }
  else { U.top.value.set('#2b4f8c'); U.mid.value.set('#d98b6a'); U.hor.value.set('#ffb070'); U.sunK.value = 1; U.stars.value = 0; scene.fog.color.set('#e0a57c'); scene.fog.density = 0.001;
    W.hemi.color.set('#ffd2a8'); W.hemi.groundColor.set('#4a3a30'); W.hemi.intensity = 1.0; W.sun.color.set('#ffbe85'); W.sun.intensity = 3.2; renderer.toneMappingExposure = 1.25; bloom.strength = 0.45; bloom.threshold = 0.92; }
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), W.sky.material));
  if (envRT) envRT.dispose(); envRT = pm.fromScene(es, 0.02, 0.1, 200); pm.dispose(); scene.environment = envRT.texture; scene.environmentIntensity = NIGHT ? 0.5 : 0.85;
  for (const m of W.NIGHTMATS) m.emissiveIntensity = NIGHT ? m.userData.night : m.userData.day; for (const o of W.NIGHTONLY) o.visible = NIGHT;
  $('bt').textContent = NIGHT ? '☀' : '☾';
}

// ---------- sound ----------
const AU = { ctx: null };
function startAudio() { if (AU.ctx || REC) return; try { const ctx = new (window.AudioContext || window.webkitAudioContext)(); AU.ctx = ctx;
  const g = ctx.createGain(); g.gain.value = 0; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
  o1.type = 'sawtooth'; o2.type = 'square'; o2.detune.value = 9; o1.connect(f); o2.connect(f); f.connect(g); g.connect(ctx.destination); o1.start(); o2.start(); Object.assign(AU, { g, f, o1, o2 });
  const sg = ctx.createGain(); sg.gain.value = 0; const so = ctx.createOscillator(); so.type = 'triangle'; so.connect(sg); sg.connect(ctx.destination); so.start(); Object.assign(AU, { sg, so }); } catch (e) {} }
function burst(dur, freq, vol, type = 'bandpass') { if (!AU.ctx) return; const ctx = AU.ctx, n = ctx.sampleRate * dur | 0, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2); const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = type; f.frequency.value = freq; g.gain.value = vol; s.buffer = b; s.connect(f); f.connect(g); g.connect(ctx.destination); s.start(); }
function engineSound(on, v, thr, nitro) { if (!AU.g) return; const t = AU.ctx.currentTime, hz = 38 + v * 2.6 + (nitro ? 30 : 0);
  AU.o1.frequency.setTargetAtTime(hz, t, 0.05); AU.o2.frequency.setTargetAtTime(hz * 1.5, t, 0.05); AU.f.frequency.setTargetAtTime(500 + v * 30 + (nitro ? 900 : 0), t, 0.08); AU.g.gain.setTargetAtTime(on ? 0.03 + thr * 0.035 + (nitro ? 0.03 : 0) : 0, t, 0.1); }
function sirenSound(on, t) { if (!AU.sg) return; const now = AU.ctx.currentTime; AU.so.frequency.setTargetAtTime(Math.sin(t * 3) > 0 ? 780 : 600, now, 0.05); AU.sg.gain.setTargetAtTime(on ? 0.025 : 0, now, 0.2); }

// ---------- the player ----------
const player = makeHuman({ skin: '#b9825a', hair: '#16110d', top: '#f1f1ee', bottom: '#2c3d5c', shoes: '#f4f4f4', height: 1.78, build: 1.02, longHair: false, sleeves: true }, scene);
const P = { x: 21, y: 0, z: -428, yaw: -0.12, v: 0, vy: 0, air: false, phase: 0, kick: 0, punch: 0, aim: false, down: 0, hp: 100, money: 500, heat: 0, car: null, zone: 'outside', t: 0, cool: 0, talkT: 0, ko: 0 };

// ---------- cars ----------
const cars = [];
function addCar(type, color, x, z, yaw, ai = null) { const C = makeCar(scene, type, color); const car = { C, x, y: 0, z, yaw, v: 0, vy: 0, steer: 0, air: false, slope: 0, ai, r: C.T.L * 0.42, police: false, hitCool: 0 }; cars.push(car); return car; }
const starter = addCar('super', '#d7263d', 12.2, -408, 0);
// a line-up in front of the mall: pick any
[['muscle', '#f2b705'], ['super', '#f5c400'], ['sedan', '#e9ecef'], ['suv', '#16181d'], ['taxi', null], ['muscle', '#1c1d21']].forEach(([t, c], i) => addCar(t, c, MALL.x1 + 26, MALL.z0 + 6 + i * 13, -Math.PI / 2));
// traffic
for (let k = 0; k < (MOBILE ? 22 : 34); k++) { const kind = rand(), ai = { v0: 11 + rand() * 6 };
  if (kind < 0.36) { ai.lane = 'ring'; ai.r = RING_R + (rand() < 0.5 ? -1 : 1) * (LANE * 0.5 + (rand() < 0.5 ? 0 : LANE)); ai.u = rand() * TAU; }
  else if (kind < 0.78) { ai.lane = 'blvd'; ai.side = rand() < 0.5 ? -1 : 1; ai.k = rand() * 3 | 0; ai.u = 240 + rand() * 640; }
  else { ai.lane = 'cross'; ai.side = rand() < 0.5 ? -1 : 1; ai.k = 1; ai.u = 240 + rand() * 640; }
  addCar(randomType(), null, 0, 0, 0, ai); }
// lane maths: u runs 0..1800 along a straight road (-900..900), or is the angle on the ring
function lanePose(ai) {
  if (ai.lane === 'ring') return { x: Math.cos(ai.u) * ai.r, z: Math.sin(ai.u) * ai.r, yaw: -ai.u };
  const off = ai.u - 900;                                                     // -900..900 along the road
  if (ai.lane === 'blvd') { const z = ai.side * off; return { x: ai.side * (MED / 2 + LANE / 2 + 0.6 + ai.k * LANE), z, yaw: ai.side > 0 ? 0 : Math.PI }; }
  const x = ai.side * off; return { x, z: CROSS.z - ai.side * (LANE * 1.5), yaw: ai.side > 0 ? Math.PI / 2 : -Math.PI / 2 };
}
function advanceAI(car, dt) {
  const ai = car.ai; let v = ai.v0;
  // slow down for anything just ahead in the lane (cars, the player)
  const p = lanePose(ai), fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
  const ahead = (x, z, r) => { const dx = x - p.x, dz = z - p.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); return along > 0 && along < r && side < 2.2; };
  if (ahead(P.car ? P.car.x : P.x, P.car ? P.car.z : P.z, 14)) v = 0;
  for (const o of cars) if (o !== car && ahead(o.x, o.z, 10)) { v = Math.min(v, o.ai ? o.ai.v0 * 0.6 : 0); }
  ai.v = lerp(ai.v ?? v, v, Math.min(1, dt * 2));
  if (ai.lane === 'ring') ai.u += ai.v * dt / ai.r; else { ai.u += ai.v * dt; const off = ai.u - 900;
    if (Math.abs(off) < RING_R + 14 && off > -RING_R - 14) ai.u = 900 + RING_R + 16;                  // jump past the roundabout
    if (ai.lane === 'cross' && ai.side * off > STUNT.x0 - 40 && ai.side * off < STUNT.x3 + 30) ai.u = 900 + ai.side * (STUNT.x3 + 32) * 1;
    if (ai.u > 1800) ai.u = 0; }
  const q = lanePose(ai); car.x = q.x; car.z = q.z; car.yaw = q.yaw; car.v = ai.v;
}
cars.filter(c => c.ai).forEach(c => advanceAI(c, 0));

// ---------- people ----------
const PATHS = [];
const circlePath = r => ({ len: TAU * r, at: s => { const a = s / r; return { x: Math.cos(a) * r, z: Math.sin(a) * r }; }, proj: (x, z) => ((Math.atan2(z, x) + TAU) % TAU) * r });
const linePath = (ax, az, bx, bz) => { const len = Math.hypot(bx - ax, bz - az); return { len, line: true, at: s => { s = ((s % (2 * len)) + 2 * len) % (2 * len); const k = s < len ? s / len : 2 - s / len; return { x: ax + (bx - ax) * k, z: az + (bz - az) * k }; },
  proj: (x, z) => clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / len, 0, len) }; };
PATHS.push(circlePath(RING_R + RING_W / 2 + 5), circlePath(LAKE_R + 6), circlePath(RING_R + RING_W / 2 + 5));
for (const s of [-1, 1]) for (const [a, b] of [[-880, -236], [236, 880]]) PATHS.push(linePath(s * (BLVD.w / 2 + 3), a, s * (BLVD.w / 2 + 3), b));
for (const s of [-1, 1]) for (const [a, b] of [[-880, -236], [236, 405], [485, 880]]) PATHS.push(linePath(a, s * (CROSS.w / 2 + 2.5), b, s * (CROSS.w / 2 + 2.5)));
PATHS.push(linePath(MALL.x1 + 6, MALL.z0 + 3, MALL.x1 + 6, MALL.z1 - 3), linePath(MALL.x1 + 14, MALL.z0 - 10, MALL.x1 + 14, MALL.z1 + 10), linePath(1.5, -LAKE_R + 2, 1.5, -52));
const npcs = [];
function addNPC(look, x, z, yaw, opts = {}) { const H = makeHuman(look || randomLook(), scene); const n = { H, x, z, y: opts.y || 0, yaw, v: 0, phase: rand() * 6, state: opts.state || 'walk', t: 0, path: opts.path ?? null, s: 0, dir: rand() < 0.5 ? 1 : -1,
  speed: 1.1 + rand() * 0.5, role: opts.role || 'walker', sit: !!opts.sit, vx: 0, vz: 0, vy: 0, down: 0, talk: 0, bubbleT: 0, flee: null }; if (n.path != null) n.s = PATHS[n.path].proj(x, z); npcs.push(n); return n; }
for (let k = 0; k < (MOBILE ? 26 : 44); k++) { const pi = k % PATHS.length, Pp = PATHS[pi], s = rand() * Pp.len, q = Pp.at(s); const n = addNPC(null, q.x + (rand() - 0.5), q.z + (rand() - 0.5), 0, { path: pi }); n.s = s; }
// pairs chatting on the plaza
for (let k = 0; k < 5; k++) { const a = rand() * TAU, r = RING_R + RING_W / 2 + 9 + rand() * 6, x = Math.cos(a) * r, z = Math.sin(a) * r;
  addNPC(null, x, z, a, { state: 'chat' }); addNPC(null, x + Math.cos(a + 1.6) * 1.3, z + Math.sin(a + 1.6) * 1.3, a + Math.PI, { state: 'chat' }); }
// people indoors
for (const [id, rm] of Object.entries(W.rooms)) for (const q of rm.npcs || []) addNPC(null, q.x, q.z, q.yaw, { state: q.sit ? 'sit' : 'stand', role: q.role, sit: q.sit });
addNPC(null, 42, 8, Math.PI / 2, { state: 'stand', role: 'guest', y: DECK_Y });          // visitors on the top deck, looking out
addNPC(null, -41, -14, -2.2, { state: 'stand', role: 'guest', y: DECK_Y });
addNPC(null, 10, 41.5, 0.2, { state: 'stand', role: 'guest', y: DECK_Y });

const LINES = {
  walker: [['Nice day, huh?', 'يوم حلو اليوم، صح؟'], ['Have you seen the fountain at night?', 'شفت النافورة بالليل؟'], ['I am late for work!', 'متأخر عالشغل!'], ['Love this city.', 'بحب هالمدينة.'], ['The mall is over there.', 'المول من هونيك.']],
  guest: [['The view up here is crazy.', 'المنظر من فوق خيال.'], ['Selfie time!', 'وقت السيلفي!'], ['First time in the tower?', 'أول مرة بالبرج؟']],
  reception: [['Welcome! The lift to the top is behind me.', 'أهلاً وسهلاً! المصعد للقمة وراي.']],
  barista: [['Coffee is ready. 15 AED.', 'قهوتك جاهزة. 15 درهم.']], stylist: [['New look? 120 AED.', 'بدك لوك جديد؟ 120 درهم.']], seller: [['The newest phone: 3,999 AED. Just looking? 😄', 'أحدث موبايل: 3,999 درهم. بس عم تتفرّج؟ 😄']],
  hit: [['Hey! What was that for?!', 'شو عملتلك أنا؟!'], ['Help!', 'يا جماعة!'], ['Are you crazy?!', 'انهبلت؟!']],
};

// ---------- police ----------
const police = [];
function spawnPolice() { if (police.length >= 2 || P.zone !== 'outside') return; const a = rand() * TAU, d = 130, x = (P.car ? P.car.x : P.x) + Math.cos(a) * d, z = (P.car ? P.car.z : P.z) + Math.sin(a) * d;
  if (W.blocked(x, z, 2)) return; const car = addCar('sedan', '#f4f6f8', x, z, 0); car.police = true;
  const bar = new THREE.Group(); const red = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.24), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.3, 0.2), toneMapped: false })), blue = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.24), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.8, 6), toneMapped: false }));
  red.position.x = -0.25; blue.position.x = 0.25; bar.add(red, blue); bar.position.set(0, 1.52, -0.3); car.C.body.add(bar); car.bar = { red, blue };
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(car.C.T.W + 0.02, 0.18, car.C.T.L * 0.7), new THREE.MeshStandardMaterial({ color: '#1f4fbf', roughness: 0.5 })); stripe.position.set(0, 0.7, 0); car.C.body.add(stripe);
  const sign = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#1f4fbf'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#fff'; x.font = 'bold 40px system-ui'; x.textAlign = 'center'; x.fillText('POLICE', 128, 46); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.35), new THREE.MeshBasicMaterial({ map: sign })); p.position.set(s * (car.C.T.W / 2 + 0.03), 0.7, 0); p.rotation.y = s * Math.PI / 2; car.C.body.add(p); }
  police.push(car); }

// ---------- inputs ----------
const keys = {}, edge = {};
const EDGE_KEYS = { KeyE: 'action', KeyF: 'hit', KeyT: 'talk', KeyQ: 'weapon', KeyN: 'night', KeyJ: 'shoot', Space: 'jump' };
addEventListener('keydown', e => { if (!keys[e.code] && EDGE_KEYS[e.code]) edge[EDGE_KEYS[e.code]] = true; keys[e.code] = true; startAudio(); if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); });
addEventListener('keyup', e => keys[e.code] = false);
let camDrag = 0, dragging = false, lastX = 0;
addEventListener('pointerdown', e => { if (e.target.closest('#touch') || e.target.closest('#start')) return; if (e.button === 0 && !MOBILE) edge.shoot = true; dragging = true; lastX = e.clientX; });
addEventListener('pointermove', e => { if (dragging && (e.buttons & 2 || MOBILE)) { camDrag += (e.clientX - lastX) * 0.006; } lastX = e.clientX; });
addEventListener('pointerup', () => dragging = false); addEventListener('contextmenu', e => e.preventDefault());
function readInput() { const I = { up: keys.ArrowUp || keys.KeyW, down: keys.ArrowDown || keys.KeyS, left: keys.ArrowLeft || keys.KeyA, right: keys.ArrowRight || keys.KeyD,
  brake: keys.Space, nitro: keys.ShiftLeft || keys.ShiftRight, slow: keys.KeyC || keys.AltLeft, ...edge }; for (const k in edge) edge[k] = false; return I; }

// ---------- helpers ----------
const fwd = yaw => [Math.sin(yaw), Math.cos(yaw)];
const toLocal = (car, x, z) => { const dx = x - car.x, dz = z - car.z, c = Math.cos(car.yaw), s = Math.sin(car.yaw); return [dx * c - dz * s, dx * s + dz * c]; };
let flash = 0, shake = 0, fadeT = 0, fadeTo = null, msgT = 0;
function say(en, ar, t = 2.6) { $('msg').innerHTML = `${en}<br><span>${ar}</span>`; msgT = t; }
function knock(n, fx, fz, power, by) { if (n.state === 'down') return; n.state = 'down'; n.t = 0; n.vx = fx * power; n.vz = fz * power; n.vy = 2 + power * 0.25; n.down = 0; n.flee = null;
  if (rand() < 0.5) bubble(n, pick(LINES.hit)); burst(0.15, 300, 0.25); if (by === 'player') P.heat = Math.min(5, P.heat + 0.6); panic(n.x, n.z, 25);
  if (by !== 'blast') splat(n.x, n.y + 1.2, n.z, fx, fz, power); }
// hit effect: a short spray of dark-red droplets and a small mark on the ground that fades (stylised, no gore)
const SPLAT = [], DROPS = [];
const splatTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  for (let k = 0; k < 14; k++) { const r = 8 + rand() * 26, px = 64 + (rand() - 0.5) * 60 * (k ? 1 : 0), py = 64 + (rand() - 0.5) * 60 * (k ? 1 : 0); x.fillStyle = `rgba(${110 + rand() * 40 | 0},${8 + rand() * 12 | 0},${12 + rand() * 12 | 0},${0.75 + rand() * 0.25})`; x.beginPath(); x.arc(px, py, k ? r * 0.4 : r, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const dropGeo = new THREE.SphereGeometry(0.035, 6, 4), dropMat = new THREE.MeshStandardMaterial({ color: '#7a0c12', roughness: 0.35 });
function splat(x, y, z, fx, fz, power) {
  for (let k = 0; k < 12; k++) { const m = new THREE.Mesh(dropGeo, dropMat); m.position.set(x, y, z); scene.add(m);
    DROPS.push({ m, vx: fx * (1 + rand() * 2) + (rand() - 0.5) * 2, vy: 1 + rand() * 2.5, vz: fz * (1 + rand() * 2) + (rand() - 0.5) * 2, t: 1.2 }); }
  const d = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: splatTex, transparent: true, depthWrite: false, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -4 }));
  d.rotation.x = -Math.PI / 2; d.rotation.z = rand() * 6; d.scale.setScalar(0.6 + Math.min(1.2, power * 0.1)); d.position.set(x + fx * 0.8, W.floorY(x, z, W.zoneAt(x, y)) + 0.03, z + fz * 0.8); scene.add(d); SPLAT.push({ d, t: 8 });
  if (SPLAT.length > 30) { const o = SPLAT.shift(); scene.remove(o.d); o.d.material.dispose(); o.d.geometry.dispose(); }
}
function updateSplats(dt) {
  for (let i = DROPS.length - 1; i >= 0; i--) { const p = DROPS[i]; p.t -= dt; p.vy -= 12 * dt; p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
    if (p.t <= 0 || p.m.position.y < 0) { scene.remove(p.m); DROPS.splice(i, 1); } }
  for (let i = SPLAT.length - 1; i >= 0; i--) { const s = SPLAT[i]; s.t -= dt; s.d.material.opacity = Math.min(1, s.t / 2); if (s.t <= 0) { scene.remove(s.d); s.d.material.dispose(); s.d.geometry.dispose(); SPLAT.splice(i, 1); } }
}
function panic(x, z, r) { for (const n of npcs) if (n.state === 'walk' || n.state === 'chat' || n.state === 'stand') { const d = Math.hypot(n.x - x, n.z - z); if (d < r && n.role === 'walker' || d < r * 0.4) { n.state = 'flee'; n.t = 0; n.flee = { x, z }; } } }
function bubble(n, [en, ar]) { n.bubble = `${ar}<br><small>${en}</small>`; n.bubbleT = 3.2; }
function nearestNPC(x, z, r, cone, yaw) { let best = null, bd = r; for (const n of npcs) { if (Math.abs(n.y - P.y) > 3 || n.state === 'down') continue; const dx = n.x - x, dz = n.z - z, d = Math.hypot(dx, dz);
  if (d < bd && (cone == null || Math.abs(wrapA(Math.atan2(dx, dz) - yaw)) < cone)) { best = n; bd = d; } } return best; }
function nearestCar(x, z, r) { let best = null, bd = r; for (const c of cars) { const d = Math.hypot(c.x - x, c.z - z); if (d < bd && !c.C.dead) { best = c; bd = d; } } return best; }
function explode(car) { wreck(car.C); flash = 0.25; shake = 0.8; burst(1.2, 90, 0.6, 'lowpass'); burst(0.6, 600, 0.3);
  for (const n of npcs) { const d = Math.hypot(n.x - car.x, n.z - car.z); if (d < 9) knock(n, (n.x - car.x) / (d || 1), (n.z - car.z) / (d || 1), 8, 'blast'); }
  for (const o of cars) if (o !== car && !o.C.dead) { const d = Math.hypot(o.x - car.x, o.z - car.z); if (d < 8) { const [lx, lz] = toLocal(o, car.x, car.z); damageCar(o.C, lx, lz, 0.6); o.ai = null; } }
  if (P.car === car) { leaveCar(true); P.hp -= 45; knockPlayer(); } else if (!P.car && Math.hypot(P.x - car.x, P.z - car.z) < 8) { P.hp -= 30; knockPlayer(); }
  P.heat = Math.min(5, P.heat + 1); }
function knockPlayer() { P.ko = 2.2; P.down = 0; }
function enterCar(car) { if (car.ai) car.ai = null; P.car = car; car.v = car.v || 0; burst(0.15, 900, 0.15); if (car.police) P.heat = Math.min(5, P.heat + 1.5); }
function leaveCar(fast = false) { const c = P.car; P.car = null; const [fx, fz] = fwd(c.yaw); P.x = c.x - fz * 1.9; P.z = c.z + fx * 1.9; P.yaw = c.yaw; P.y = 0; if (!fast) c.v = 0; burst(0.15, 900, 0.15); }
function goTo(to) { let s; if (to === 'deck') s = W.deckSpawn; else if (to.startsWith('outside')) s = W.exits[to]; else s = W.rooms[to].spawn;
  P.x = s.x; P.z = s.z; P.yaw = s.yaw; P.y = s.y || 0; P.v = 0; P.vy = 0; P.zone = W.zoneAt(P.x, P.y); camInit = false; camDrag = 0; }

// ---------- update ----------
function update(I, dt) {
  P.t += dt; W.fountainAt(P.t);
  if (I.night) { NIGHT = !NIGHT; applyTime(); }
  if (I.weapon && !P.car) { P.aim = !P.aim; say(P.aim ? 'Weapon out (knocks people down, no harm done)' : 'Fists', P.aim ? 'السلاح طلع (بيوقّع الناس بس)' : 'إيدين'); }
  if (fadeT > 0) { fadeT -= dt; if (fadeTo && fadeT < 0.25) { goTo(fadeTo); fadeTo = null; } }
  // ----- player on foot / in a car -----
  if (P.ko > 0) { P.ko -= dt; P.down = Math.min(1, P.down + dt * 3); if (P.ko <= 0) { P.down = 0; if (P.hp <= 0) { P.hp = 100; P.money = Math.max(0, P.money - 100); P.heat = 0; goTo('outside_tower'); P.x = 21; P.z = -428; say('You woke up at the start. -100 AED', 'صحيت من أول وجديد. -100 درهم'); } } }
  else if (P.car) driveCar(P.car, I, dt, true);
  else onFoot(I, dt);
  // doors / car prompt
  let prompt = null;
  if (!P.car && P.ko <= 0) { const door = W.doors.find(d => Math.abs(d.y - P.y) < 3 && Math.hypot(d.x - P.x, d.z - P.z) < d.r);
    const car = P.zone === 'outside' ? nearestCar(P.x, P.z, 3.4) : null;
    if (door) { prompt = door.label; if (I.action) { fadeT = 0.5; fadeTo = door.to; burst(0.3, 500, 0.1); } }
    else if (car) { prompt = ['Get in · ' + TYPES[car.C.type].name, 'اركب']; if (I.action) enterCar(car); }
    const n = nearestNPC(P.x, P.z, 2.6); if (n && !prompt) prompt = ['T · Talk', 'T · احكي معه'];
    if (I.talk && n) talkTo(n);
    if (I.hit && P.kick === 0) { P.kick = 0.001; const v = nearestNPC(P.x, P.z, 1.9, 1.0, P.yaw);
      if (v) { v.hitAt = 0.2; v.hitBy = fwd(P.yaw); }                                     // lands when the leg is out
      const c = nearestCar(P.x + Math.sin(P.yaw) * 1.5, P.z + Math.cos(P.yaw) * 1.5, 2.2); if (c && !v) { const [lx, lz] = toLocal(c, P.x, P.z); damageCar(c.C, lx * 0.6, lz * 0.6, 0.12); burst(0.12, 200, 0.3); if (c.ai) c.ai.v0 = 0; } }
    if (I.shoot && P.aim) shoot(); }
  else if (P.car && I.action && Math.abs(P.car.v) < 4 && !P.car.air) leaveCar();
  if (P.car && Math.abs(P.car.v) < 1 && P.t > 1) prompt = ['E · Get out', 'E · انزل'];
  P.prompt = prompt;
  // ----- other cars -----
  for (const car of cars) { if (car === P.car) continue;
    if (car.C.dead) { car.C.deadT += dt; car.v *= 0.9; continue; }
    if (car.police) policeAI(car, dt); else if (car.ai) advanceAI(car, dt); else if (Math.abs(car.v) > 0.05) driveCar(car, {}, dt, false); }
  collideCars(dt);
  for (const car of cars) { if (!car.C.dead && car.C.health <= 0) { car.burnT = (car.burnT || 0) + dt; if (car.burnT === dt && car === P.car) say('The car is on fire — get out!', 'السيارة عم تحترق — انزل!'); if (car.burnT > 3.5) explode(car); } updateCarFx(car.C, dt, P.t); }
  // ----- people -----
  for (const n of npcs) updateNPC(n, dt);
  updateSplats(dt);
  // ----- heat + police -----
  P.heat = Math.max(0, P.heat - dt * (police.length ? 0.04 : 0.09)); P.cool -= dt;
  if (P.heat >= 2 && P.zone === 'outside' && rand() < dt * 0.5) spawnPolice();
  for (let i = police.length - 1; i >= 0; i--) if (P.heat < 0.5 && Math.hypot(police[i].x - (P.car ? P.car.x : P.x), police[i].z - (P.car ? P.car.z : P.z)) > 150) { scene.remove(police[i].C.g); cars.splice(cars.indexOf(police[i]), 1); police.splice(i, 1); }
  sirenSound(police.length > 0 && P.heat > 0.5, P.t);
  if (msgT > 0) msgT -= dt; flash = Math.max(0, flash - dt); shake = Math.max(0, shake - dt * 1.5); P.talkT = Math.max(0, P.talkT - dt);
}
function onFoot(I, dt) {
  const target = I.up ? (I.nitro ? 6.6 : I.slow ? 1.5 : 3.3) : I.down ? -1.6 : 0;
  P.v += clamp(target - P.v, -9 * dt, (target > P.v ? (I.nitro ? 7 : 5) : 9) * dt);                                 // speeds up and slows down smoothly
  P.yaw += ((I.left ? 1 : 0) - (I.right ? 1 : 0)) * (2.6 - Math.min(1, Math.abs(P.v) / 6.6) * 0.8) * dt;
  if (I.jump && !P.air) { P.air = true; P.vy = 5.4; burst(0.08, 1200, 0.06); }
  const [fx, fz] = fwd(P.yaw), nx = P.x + fx * P.v * dt, nz = P.z + fz * P.v * dt;
  if (!W.blocked(nx, nz, 0.35, P.y, true) && !cars.some(c => Math.hypot(c.x - nx, c.z - nz) < c.r * 0.75 && P.y < 1.2)) { P.x = nx; P.z = nz; }
  else if (!W.blocked(nx, P.z, 0.35, P.y, true)) P.x = nx; else if (!W.blocked(P.x, nz, 0.35, P.y, true)) P.z = nz; else P.v *= 0.5;
  P.zone = W.zoneAt(P.x, P.y); const floor = W.floorY(P.x, P.z, P.zone);
  if (P.air) { P.vy -= 15 * dt; P.y += P.vy * dt; if (P.y <= floor) { P.y = floor; P.air = false; P.vy = 0; } } else P.y = floor;
  P.phase += Math.abs(P.v) * dt * (Math.abs(P.v) > 3 ? 2.2 : 2.9);
  if (P.kick > 0) { P.kick += dt * 3.2; if (P.kick > 1) P.kick = 0; }
  engineSound(false, 0, 0, false);
}
function talkTo(n) { if (n.state === 'down' || n.state === 'flee') return; n.state = n.sit ? 'sit' : 'talk'; n.t = 0; n.talk = 1; n.yaw = Math.atan2(P.x - n.x, P.z - n.z); P.talkT = 1.5;
  const role = n.role in LINES ? n.role : 'walker'; bubble(n, pick(LINES[role]));
  if (role === 'barista') { if (P.money >= 15) { P.money -= 15; P.hp = Math.min(100, P.hp + 15); say('☕ Coffee: -15 AED, +15 health', '☕ قهوة: -15 درهم، +15 صحة'); } }
  if (role === 'stylist') { if (P.money >= 120) { P.money -= 120; player.setTop(pick(['#e63946', '#1d3557', '#2a9d8f', '#e9c46a', '#111111', '#7b2cbf', '#f4a261'])); player.setBottom(pick(['#2c3d5c', '#1b1b1f', '#7a6a55', '#b9b3a8'])); say('New look: -120 AED', 'لوك جديد: -120 درهم'); } else say('Not enough money', 'ما معك مصاري كفاية'); } }
function shoot() { if (P.cool > 0) return; P.cool = 0.28; flash = 0.06; burst(0.12, 1800, 0.35, 'highpass'); P.heat = Math.min(5, P.heat + 0.35);
  const [fx, fz] = fwd(P.yaw); let target = nearestNPC(P.x, P.z, 40, 0.42, P.yaw), tx, tz, ty = 1.2;
  let car = null; if (!target) { let bd = 40; for (const c of cars) { const dx = c.x - P.x, dz = c.z - P.z, d = Math.hypot(dx, dz); if (d < bd && !c.C.dead && Math.abs(wrapA(Math.atan2(dx, dz) - P.yaw)) < 0.3) { car = c; bd = d; } } }
  if (target) { tx = target.x; tz = target.z; const d = Math.hypot(tx - P.x, tz - P.z); knock(target, (tx - P.x) / d, (tz - P.z) / d, 4, 'player'); }
  else if (car) { tx = car.x; tz = car.z; ty = 0.9; const [lx, lz] = toLocal(car, P.x, P.z); damageCar(car.C, lx * 0.5, lz * 0.5, 0.22); if (car.ai) car.ai.v0 = 0; }
  else { tx = P.x + fx * 40; tz = P.z + fz * 40; }
  tracer(P.x + fx * 0.6, P.y + 1.35, P.z + fz * 0.6, tx, P.y + ty, tz); panic(P.x, P.z, 35); }
const tracers = [];
function tracer(ax, ay, az, bx, by, bz) { const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(ax, ay, az), new THREE.Vector3(bx, by, bz)]);
  const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: new THREE.Color(6, 5, 2), toneMapped: false, transparent: true })); scene.add(l); tracers.push({ l, t: 0.09 }); }
function driveCar(car, I, dt, isPlayer) {
  const T = car.C.T, onRoad = W.isRoad(car.x, car.z) || car.y > 0.2, boost = isPlayer && I.nitro && P.nitro > 0.02 && I.up && !car.C.dead;
  if (isPlayer) { if (boost) P.nitro = Math.max(0, P.nitro - dt * 0.22); else P.nitro = Math.min(1, P.nitro + dt * 0.07); car.boost = boost; }
  const dmg = clamp(car.C.health / 100, 0.35, 1), top = (!onRoad ? 18 : boost ? T.top * 1.18 : T.top) * (0.6 + 0.4 * dmg), acc = (boost ? T.acc * 1.5 : T.acc) * dmg;
  if (car.C.dead) { car.v *= 1 - 2 * dt; }
  else if (!car.air) { car.v += (I.up ? acc : 0) * dt - (I.down ? (car.v > 0 ? 30 : 12) : 0) * dt - (I.brake ? 42 * Math.sign(car.v) : 0) * dt;
    car.v *= 1 - (onRoad ? 0.22 : 1.3) * dt; if (car.v > top) car.v += (top - car.v) * Math.min(1, dt * 6); car.v = Math.max(car.v, -10); }
  car.steer += ((I.left ? 1 : 0) - (I.right ? 1 : 0) - car.steer) * Math.min(1, dt * 7);
  if (!car.air) car.yaw += car.steer * clamp(car.v / 9, -1, 1) * (T.grip - Math.min(0.65, Math.abs(car.v) / 85)) * dt;
  const [fx, fz] = fwd(car.yaw), nx = car.x + fx * car.v * dt, nz = car.z + fz * car.v * dt;
  if (!car.air) { const h0 = W.groundH(car.x, car.z), h1 = W.groundH(nx, nz);
    if (h0 > 0.5 && h1 < h0 - 0.5) { car.air = true; car.vy = car.slope * Math.abs(car.v) * 1.05; burst(0.5, 400, 0.22); }
    else if (!W.blocked(nx, nz, T.W * 0.5, h1)) { car.slope = (h1 - h0) / Math.max(0.01, Math.hypot(nx - car.x, nz - car.z)); car.x = nx; car.z = nz; car.y = h1; }
    else { const hitV = Math.abs(car.v); if (hitV > 6) { damageCar(car.C, 0, Math.sign(car.v) * T.L / 2, hitV / 30); shake = Math.max(shake, isPlayer ? hitV / 60 : 0); burst(0.3, 140, Math.min(0.5, hitV / 60)); } car.v *= -0.3; } }
  if (car.air) { car.vy -= 15 * dt; const ny = car.y + car.vy * dt; if (!W.blocked(nx, nz, T.W * 0.5, ny)) { car.x = nx; car.z = nz; } else car.v *= -0.2; car.y = ny;
    const floor = W.inPool(car.x, car.z) ? 0.1 : W.groundH(car.x, car.z);
    if (car.y <= floor) { car.y = floor; car.air = false; car.vy = 0; car.slope = 0; if (W.inPool(car.x, car.z)) { car.splash = 2.2; car.v = 0; burst(0.9, 600, 0.35); } else { burst(0.18, 120, 0.4); damageCar(car.C, 0, 0, 0.05); } } }
  if (car.splash > 0) { car.splash -= dt; if (car.splash <= 0) { car.x = STUNT.x0 - 40; car.z = CROSS.z - 2; car.yaw = Math.PI / 2; car.y = 0; car.v = 0; } }
  car.pitch = car.air ? -Math.atan2(car.vy, Math.max(8, Math.abs(car.v))) * 0.7 : -Math.atan(car.slope || 0); car.roll = -car.steer * clamp(car.v / 30, 0, 1) * 0.07;
  if (isPlayer) { P.x = car.x; P.z = car.z; P.y = car.y; P.zone = 'outside'; engineSound(!car.C.dead, Math.abs(car.v), I.up ? 1 : 0, car.boost);
    for (const n of npcs) if (n.state !== 'down' && Math.abs(n.y) < 2) { const d = Math.hypot(n.x - car.x, n.z - car.z); if (d < car.r + 0.4 && Math.abs(car.v) > 3.5) knock(n, fx, fz, Math.abs(car.v) * 0.5, 'player');
      else if (d < 9 && Math.abs(car.v) > 8 && (n.state === 'walk' || n.state === 'chat') && rand() < dt * 4) { n.state = 'flee'; n.t = 0; n.flee = { x: car.x, z: car.z }; } } }
}
function collideCars(dt) {
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) { const a = cars[i], b = cars[j];
    if (Math.abs(a.y - b.y) > 2) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = a.r + b.r - 0.6;
    if (d > min || d < 0.001) continue; const nx = dx / d, nz = dz / d, push = (min - d) / 2;
    const [afx, afz] = fwd(a.yaw), [bfx, bfz] = fwd(b.yaw), va = a.v * (afx * nx + afz * nz), vb = b.v * (bfx * nx + bfz * nz), rel = va - vb;
    a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
    if (rel > 1.5 && a.hitCool <= 0 && b.hitCool <= 0) { const power = rel / 28;
      { const [lx, lz] = toLocal(a, b.x, b.z); damageCar(a.C, lx * 0.6, lz * 0.6, power); } { const [lx, lz] = toLocal(b, a.x, a.z); damageCar(b.C, lx * 0.6, lz * 0.6, power); }
      a.v *= 0.35; if (b.ai) { b.ai = null; } b.v = Math.sign(bfx * nx + bfz * nz || 1) * rel * 0.5; b.yaw += (rand() - 0.5) * 0.6; a.hitCool = b.hitCool = 0.4;
      burst(0.35, 130, Math.min(0.6, power)); if (a === P.car || b === P.car) { shake = Math.max(shake, power * 0.8); P.heat = Math.min(5, P.heat + 0.3); } } }
  for (const c of cars) c.hitCool -= dt;
}
function policeAI(car, dt) { if (car.C.dead) return; const tx = P.car ? P.car.x : P.x, tz = P.car ? P.car.z : P.z, want = Math.atan2(tx - car.x, tz - car.z), d = Math.hypot(tx - car.x, tz - car.z);
  const turn = clamp(wrapA(want - car.yaw), -1, 1); const I = { up: d > 7 && P.heat > 0.5, down: d < 5, left: turn > 0.05, right: turn < -0.05 }; driveCar(car, I, dt, false);
  if (!P.car && d < 4 && Math.abs(car.v) < 6 && P.heat > 0.5 && P.ko <= 0) { P.money = Math.max(0, P.money - 200); P.heat = 0; say('Caught! Fine: -200 AED', 'انمسكت! مخالفة: -200 درهم', 3.5); }
  if (car.bar) { const on = Math.sin(P.t * 12) > 0; car.bar.red.visible = on; car.bar.blue.visible = !on; } }
function updateNPC(n, dt) {
  n.t += dt; if (n.bubbleT > 0) n.bubbleT -= dt;
  const camD = Math.hypot(n.x - camera.position.x, n.z - camera.position.z) + Math.abs(n.y - camera.position.y) * 0.5, near = camD < (MOBILE ? 80 : 120);
  if (n.hitAt != null) { n.hitAt -= dt; if (n.hitAt <= 0) { knock(n, n.hitBy[0], n.hitBy[1], 5, 'player'); n.hitAt = null; } }
  let speed = 0;
  if (n.state === 'walk' && n.path != null) { const Pp = PATHS[n.path]; n.s += n.dir * n.speed * dt; const q = Pp.at(n.s + n.dir * 1.5), want = Math.atan2(q.x - n.x, q.z - n.z);
    n.yaw += wrapA(want - n.yaw) * Math.min(1, dt * 4); speed = n.speed; }
  else if (n.state === 'flee') { const want = Math.atan2(n.x - n.flee.x, n.z - n.flee.z); n.yaw += wrapA(want - n.yaw) * Math.min(1, dt * 6); speed = 5.2;
    if (n.t > 4 + rand()) { n.state = n.path != null ? 'walk' : 'stand'; if (n.path != null) n.s = PATHS[n.path].proj(n.x, n.z); } }
  else if (n.state === 'talk') { if (n.t > 3.5) n.state = n.path != null ? 'walk' : n.sit ? 'sit' : 'stand'; n.talk = Math.max(0, 1 - n.t / 3.5); }
  else if (n.state === 'chat') { n.talk = 0.6 + 0.4 * Math.sin(n.t * 0.7 + n.phase); }
  else if (n.state === 'down') { n.vy -= 15 * dt; n.x += n.vx * dt; n.z += n.vz * dt; n.y = Math.max(W.floorY(n.x, n.z, W.zoneAt(n.x, n.y)) * (n.y > 100 ? 1 : 1), n.y + n.vy * dt); n.vx *= 1 - 3 * dt; n.vz *= 1 - 3 * dt;
    if (W.blocked(n.x, n.z, 0.3, n.y, true)) { n.x -= n.vx * dt; n.z -= n.vz * dt; n.vx = n.vz = 0; }
    n.down = Math.min(1, n.down + dt * 3.5); if (n.t > 6) { n.state = 'getup'; n.t = 0; } }
  else if (n.state === 'getup') { n.down = Math.max(0, 1 - n.t / 0.9); if (n.t > 1) { n.state = 'flee'; n.t = 0; n.flee = { x: P.x, z: P.z }; } }
  if (speed > 0) { const [fx, fz] = fwd(n.yaw), nx = n.x + fx * speed * dt, nz = n.z + fz * speed * dt;
    if (!W.blocked(nx, nz, 0.3, n.y, true) && !(P.car && Math.hypot(P.car.x - nx, P.car.z - nz) < 2.4)) { n.x = nx; n.z = nz; } else { n.yaw += 1.2 * dt * (n.dir || 1); if (n.state === 'walk') n.dir *= rand() < dt ? -1 : 1; } }
  n.v = speed; n.phase += speed * dt * (speed > 3 ? 2.2 : 2.9);
  n.H.g.visible = near;
  if (near) { n.H.g.position.set(n.x, n.y, n.z); n.H.g.rotation.y = n.yaw; poseHuman(n.H, { phase: n.phase, speed, t: P.t + n.phase, talk: n.state === 'talk' || n.state === 'chat' ? n.talk : 0, sit: n.state === 'sit', down: n.state === 'down' || n.state === 'getup' ? n.down : 0 }); }
}

// ---------- camera + drawing ----------
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(); let camYaw = P.yaw, camInit = false;
const muzzle = new THREE.PointLight('#ffd27a', 0, 8, 2); scene.add(muzzle);
const roomLight = new THREE.HemisphereLight('#fff3e2', '#6b5a48', 0.9); roomLight.visible = false; scene.add(roomLight);   // soft light used only indoors (the sun is off there)
const headlight = new THREE.SpotLight('#fff4dc', 300, 90, 0.5, 0.65, 1.4); scene.add(headlight, headlight.target); W.NIGHTONLY.push(headlight);
function render(dt, camOverride) {
  // cars
  for (const car of cars) { const g = car.C.g; g.position.set(car.x, car.y, car.z); g.rotation.y = car.yaw; car.C.body.rotation.set(car.pitch || 0, 0, car.roll || 0, 'YXZ');
    const spin = car.v * dt / car.C.T.wr[0]; car.C.wheels.forEach((w, i) => { w.rotation.x += spin; if (i < 2) w.rotation.y = car.steer * 0.45; });
    const vis = Math.hypot(car.x - camera.position.x, car.z - camera.position.z) < 600 && P.zone !== 'inside'; g.visible = vis; }
  // player
  player.g.visible = !P.car; player.g.position.set(P.x, P.y, P.z); player.g.rotation.y = P.yaw;
  poseHuman(player, { phase: P.phase, speed: Math.abs(P.v), air: P.air, vy: P.vy, kick: P.kick, aim: P.aim && !P.car, t: P.t, talk: P.talkT > 0 ? 1 : 0, down: P.ko > 0 ? P.down : 0 });
  for (let i = tracers.length - 1; i >= 0; i--) { const tr = tracers[i]; tr.t -= dt; tr.l.material.opacity = Math.max(0, tr.t / 0.09); if (tr.t <= 0) { scene.remove(tr.l); tr.l.geometry.dispose(); tracers.splice(i, 1); } }
  muzzle.intensity = flash > 0 && flash < 0.07 ? 30 : 0; if (muzzle.intensity) { const [fx, fz] = fwd(P.yaw); muzzle.position.set(P.x + fx * 0.8, P.y + 1.4, P.z + fz * 0.8); }
  // lights follow
  const fx0 = Math.sin(P.car ? P.car.yaw : P.yaw), fz0 = Math.cos(P.car ? P.car.yaw : P.yaw);
  W.sun.position.set(P.x + W.sunDir.x * 300, P.y + W.sunDir.y * 300 + 40, P.z + W.sunDir.z * 300); W.sun.target.position.set(P.x, P.y, P.z); W.sun.target.updateMatrixWorld();
  if (P.car) { headlight.position.set(P.car.x + fx0 * 2.4, P.car.y + 0.8, P.car.z + fz0 * 2.4); headlight.target.position.set(P.car.x + fx0 * 22, 0, P.car.z + fz0 * 22); headlight.target.updateMatrixWorld(); }
  headlight.visible = NIGHT && !!P.car;
  // camera
  const portrait = innerWidth < innerHeight, inCar = !!P.car, inside = P.zone === 'inside', yaw = inCar ? P.car.yaw : P.yaw;
  camYaw += wrapA(yaw - camYaw) * Math.min(1, dt * (inCar ? 3.2 : 3.6)); camDrag *= 1 - Math.min(1, dt * (dragging ? 0 : 0.8));
  const onDeck = P.zone === 'deck';
  W.sun.visible = !inside; W.hemi.visible = !inside; roomLight.visible = inside; renderer.toneMappingExposure = inside ? 0.95 : NIGHT ? 1.05 : 1.25;
  const cy = camYaw + camDrag, back = inCar ? (portrait ? 11.5 : 9.5) : inside ? 2.9 : onDeck ? 4.2 : 4.4, hgt = inCar ? 3.8 : inside ? 1.9 : onDeck ? 7 : 2.1, lookH = inCar ? (portrait ? 2.4 : 1.3) : onDeck ? -3.5 : 1.55;
  const want = new THREE.Vector3(P.x - Math.sin(cy) * back, P.y + hgt, P.z - Math.cos(cy) * back);
  if (inside) { const rm = Object.values(W.rooms).find(q => P.x > q.x0 - 3 && P.x < q.x1 + 3 && P.z > q.z0 - 3 && P.z < q.z1 + 3); if (rm) { want.x = clamp(want.x, rm.x0 - 0.3, rm.x1 + 0.3); want.z = clamp(want.z, rm.z0 - 0.3, rm.z1 + 0.3); } }
  if (!camInit) { camPos.copy(want); camInit = true; } else camPos.lerp(want, Math.min(1, dt * 6));
  const ahead = inCar ? 8 : onDeck ? 14 : 3; camLook.set(P.x + Math.sin(cy) * ahead, P.y + lookH, P.z + Math.cos(cy) * ahead);
  if (camOverride) camOverride(camPos, camLook);
  camera.position.copy(camPos); if (shake > 0) camera.position.add(new THREE.Vector3((rand() - 0.5) * shake, (rand() - 0.5) * shake, (rand() - 0.5) * shake)); camera.lookAt(camLook);
  const fov = (portrait ? 72 : 58) + (inCar ? clamp(Math.abs(P.car.v) / 57, 0, 1) * 8 + (P.car.boost ? 6 : 0) : 0);
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); W.sky.position.copy(camera.position);
  scene.fog.density = inside ? 0 : onDeck ? 0.00045 : NIGHT ? 0.0009 : 0.001;
  // HUD
  $('kmh').textContent = inCar ? Math.round(Math.abs(P.car.v) * 3.6) : P.aim ? '🔫' : Math.abs(P.v) > 5 ? '🏃' : '🚶'; $('unit').style.visibility = inCar ? 'visible' : 'hidden';
  $('nfill').style.width = (P.nitro * 100).toFixed(0) + '%'; $('hp').style.width = clamp(P.hp, 0, 100) + '%'; $('money').textContent = P.money.toLocaleString('en') + ' AED';
  $('heat').textContent = '🚨'.repeat(Math.ceil(P.heat - 0.2)); $('chp').style.width = inCar ? clamp(P.car.C.health, 0, 100) + '%' : '0%'; $('carhp').style.display = inCar ? 'block' : 'none';
  const pr = $('prompt'); pr.style.display = P.prompt && !REC ? 'block' : 'none'; if (P.prompt) pr.innerHTML = `${MOBILE ? '' : (P.prompt[0].startsWith('T') || P.prompt[0].startsWith('E') ? '' : 'E · ')}${P.prompt[0]} <span>${P.prompt[1]}</span>`;
  $('msg').style.opacity = msgT > 0 ? Math.min(1, msgT * 2) : 0; $('fade').style.opacity = fadeT > 0 ? Math.min(1, (0.5 - Math.abs(fadeT - 0.25)) * 4) : 0; $('flash').style.opacity = flash > 0.1 ? (flash - 0.1) * 4 : 0;
  // speech bubbles
  const bb = $('bubbles'); let html = ''; const v = new THREE.Vector3();
  for (const n of npcs) if (n.bubbleT > 0 && n.H.g.visible) { v.set(n.x, n.y + 2.15, n.z).project(camera); if (v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1)
    html += `<div class="bub" style="left:${(v.x * 0.5 + 0.5) * 100}%;top:${(-v.y * 0.5 + 0.5) * 100}%;opacity:${Math.min(1, n.bubbleT)}">${n.bubble}</div>`; }
  bb.innerHTML = html;
  drawMap(); composer.render();
}
const map = $('map'), mctx = map.getContext('2d');
function drawMap() {
  const Wd = map.width, c = mctx, sc = Wd / 600, yaw = P.car ? P.car.yaw : P.yaw;
  c.save(); c.clearRect(0, 0, Wd, Wd); c.beginPath(); c.arc(Wd / 2, Wd / 2, Wd / 2, 0, 7); c.clip(); c.fillStyle = 'rgba(40,30,22,.9)'; c.fillRect(0, 0, Wd, Wd);
  if (P.zone === 'outside') { c.translate(Wd / 2, Wd / 2); c.rotate(Math.PI + yaw); c.scale(sc, sc); c.translate(-P.x, -P.z);
    c.fillStyle = '#1d5a78'; c.beginPath(); c.arc(0, 0, LAKE_R, 0, 7); c.fill(); c.strokeStyle = '#d8d2c6'; c.lineWidth = RING_W; c.beginPath(); c.arc(0, 0, RING_R, 0, 7); c.stroke();
    c.fillStyle = '#d8d2c6'; c.fillRect(-BLVD.w / 2, BLVD.z0, BLVD.w, BLVD.z1 - BLVD.z0); c.fillRect(CROSS.x0, -CROSS.w / 2, CROSS.x1 - CROSS.x0, CROSS.w);
    c.fillStyle = '#ffc65c'; c.beginPath(); c.arc(0, 0, 30, 0, 7); c.fill(); c.fillStyle = '#3cc8ff'; c.fillRect(STUNT.x1, -STUNT.bw, STUNT.x2 - STUNT.x1, STUNT.bw * 2);
    c.fillStyle = '#b0215d'; c.fillRect(MALL.x0, MALL.z0, MALL.x1 - MALL.x0, MALL.z1 - MALL.z0);
    for (const car of cars) { c.fillStyle = car.police ? '#3c7bff' : car.ai ? '#ffffff' : '#ffc65c'; c.beginPath(); c.arc(car.x, car.z, 4.5, 0, 7); c.fill(); } }
  c.restore(); c.save(); c.translate(Wd / 2, Wd / 2); c.fillStyle = '#ff2e4c'; c.strokeStyle = '#fff'; c.lineWidth = Wd / 90;
  c.beginPath(); c.moveTo(0, -Wd * 0.07); c.lineTo(Wd * 0.05, Wd * 0.05); c.lineTo(0, Wd * 0.025); c.lineTo(-Wd * 0.05, Wd * 0.05); c.closePath(); c.fill(); c.stroke(); c.restore();
}
function layoutHud() { const k = Math.min(innerWidth, innerHeight) / 1080 * (MOBILE ? 1.3 : 1), ms = Math.round(280 * k);
  map.width = map.height = ms * 2; map.style.width = map.style.height = ms + 'px'; $('kmh').style.fontSize = Math.round(130 * k) + 'px'; $('unit').style.fontSize = Math.round(36 * k) + 'px';
  $('bars').style.width = Math.round(260 * k) + 'px'; $('logo').style.fontSize = Math.round(40 * k) + 'px'; $('money').style.fontSize = Math.round(40 * k) + 'px'; $('heat').style.fontSize = Math.round(40 * k) + 'px';
  if (REC) { $('help').style.display = 'none'; } }
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); composer.setSize(w, h); bloom.setSize(MOBILE ? w / 2 : w, MOBILE ? h / 2 : h); camera.aspect = w / h; camera.updateProjectionMatrix(); layoutHud(); }
addEventListener('resize', resize); resize(); applyTime();
P.nitro = 1;
// compile every material once now (incl. the hit marks and shots), so the first kick or shot does not stall the game
{ splat(0, -50, 0, 0, 1, 1); tracer(0, -50, 0, 1, -50, 1); render(0.016); renderer.compile(scene, camera);
  for (const s of SPLAT) scene.remove(s.d); SPLAT.length = 0; for (const p of DROPS) scene.remove(p.m); DROPS.length = 0; }

// ---------- phone buttons ----------
if (MOBILE && !REC) { $('touch').style.display = 'block'; $('help').style.display = 'none';
  const hold = (id, code) => { const el = $(id); const on = e => { e.preventDefault(); e.stopPropagation(); keys[code] = true; el.classList.add('on'); startAudio(); }, off = e => { e.preventDefault(); keys[code] = false; el.classList.remove('on'); };
    el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off); };
  hold('bl', 'ArrowLeft'); hold('br', 'ArrowRight'); hold('bu', 'ArrowUp'); hold('bd', 'ArrowDown'); hold('bn', 'ShiftLeft');
  for (const [id, ev] of [['be', 'action'], ['bt', 'night'], ['bj', 'jump'], ['bh', 'hit'], ['bk', 'talk'], ['bg', 'weapon'], ['bs', 'shoot']]) $(id).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); edge[ev] = true; startAudio(); }); }

// ---------- API for recording ----------
window.GAME = {
  P, cars, npcs, starter,
  reset(o = {}) { if (o.night !== undefined && o.night !== NIGHT) { NIGHT = o.night; applyTime(); } if (o.player) Object.assign(P, o.player); camInit = false; camYaw = P.car ? P.car.yaw : P.yaw; },
  enter(car) { enterCar(car || starter); camInit = false; },
  step(I, dt = 1 / 30, cam) { update(I || {}, dt); render(dt, cam ? (p, l) => { p.set(cam.p[0], cam.p[1], cam.p[2]); l.set(cam.l[0], cam.l[1], cam.l[2]); } : null); return P; },
};
if (!REC) { const st = $('start'); const go = () => { st.style.display = 'none'; startAudio(); }; st.addEventListener('pointerdown', go); addEventListener('keydown', go, { once: true });
  let last = performance.now(); const loop = now => { const dt = Math.min(0.05, (now - last) / 1000); last = now; update(readInput(), dt); render(dt); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
else $('start').style.display = 'none';
window.GAME.ready = true;
