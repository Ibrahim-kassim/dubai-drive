// DUBAI DRIVE: game loop, player, cars, people, weapons, police, doors, camera, HUD, sound.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { TAU, clamp, lerp, wrapA, rand, pick, LAKE_R, RING_R, RING_W, LANE, MED, BLVD, CROSS, STUNT, DECK_Y, MALL } from './config.js';
import { buildWorld } from './world.js';
import { loadPeople, makePerson, randomWalker, SITTERS } from './people.js';
import { makeCar, damageCar, updateCarFx, wreck, randomType, loadCars, setCarNight, updateDebris } from './cars.js';
import { initAudio, sfx, setListener, makeFx, AU } from './fx.js';
import { loadGuns, makeArsenal, holdGun, WEAPONS } from './weapons.js';
import { makePolice } from './police.js';

const Q = new URLSearchParams(location.search), REC = Q.has('rec'), HUD = Q.has('hud'), MOBILE = matchMedia('(pointer: coarse)').matches;
let NIGHT = Q.get('t') === 'night';
const $ = id => document.getElementById(id);
const SENS = 0.0022 * (parseFloat(Q.get('sens')) || 1);

// ---------- renderer ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: REC, powerPreference: 'high-performance' });
const PR_MAX = REC ? 1 : Math.min(devicePixelRatio, MOBILE ? 1.25 : 1.5); let PR = PR_MAX; renderer.setPixelRatio(PR);
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(new THREE.Color('#d6a27a'), 0.0011);
const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 6000);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: MOBILE ? 0 : 2 }));
composer.addPass(new RenderPass(scene, camera)); const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.5, 0.9); composer.addPass(bloom); composer.addPass(new OutputPass());
const W = buildWorld(scene, renderer, MOBILE);
const floorAt = (x, z, y) => W.floorY(x, z, W.zoneAt(x, y));
const fx = makeFx(scene, floorAt);
initAudio();

// loading the people and guns (shown on the start screen)
const setLoad = k => { const el = $('load'); if (el) el.textContent = k >= 1 ? '' : `Loading… ${Math.round(k * 100)}%`; };
setLoad(0.02);
{ let a = 0, b = 0; const show = () => setLoad(a * 0.6 + b * 0.38); await Promise.all([loadPeople(k => { a = k; show(); }), loadCars(k => { b = k; show(); }), loadGuns()]); setLoad(1); }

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
  setCarNight(NIGHT); $('bt').textContent = NIGHT ? '☀' : '☾';
}

// ---------- synth engine + siren (recorded sounds live in fx.js) ----------
const SY = {};
function startAudio() { const ctx = AU.ctx; if (!ctx || REC) return; if (ctx.state !== 'running') ctx.resume(); if (SY.g) return;
  try { const g = ctx.createGain(); g.gain.value = 0; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
    o1.type = 'sawtooth'; o2.type = 'square'; o2.detune.value = 9; o1.connect(f); o2.connect(f); f.connect(g); g.connect(AU.out); o1.start(); o2.start(); Object.assign(SY, { g, f, o1, o2 });
    const sg = ctx.createGain(); sg.gain.value = 0; const so = ctx.createOscillator(); so.type = 'triangle'; so.connect(sg); sg.connect(AU.out); so.start(); Object.assign(SY, { sg, so }); } catch (e) {} }
function burst(dur, freq, vol, type = 'bandpass') { const ctx = AU.ctx; if (!ctx || ctx.state !== 'running') return; const n = ctx.sampleRate * dur | 0, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2); const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = type; f.frequency.value = freq; g.gain.value = vol; s.buffer = b; s.connect(f); f.connect(g); g.connect(AU.out); s.start(); }
function engineSound(on, v, thr, nitro) { if (!SY.g) return; const t = AU.ctx.currentTime, hz = 38 + v * 2.6 + (nitro ? 30 : 0);
  SY.o1.frequency.setTargetAtTime(hz, t, 0.05); SY.o2.frequency.setTargetAtTime(hz * 1.5, t, 0.05); SY.f.frequency.setTargetAtTime(500 + v * 30 + (nitro ? 900 : 0), t, 0.08); SY.g.gain.setTargetAtTime(on ? 0.03 + thr * 0.035 + (nitro ? 0.03 : 0) : 0, t, 0.1); }
function sirenSound(on, t) { if (!SY.sg) return; const now = AU.ctx.currentTime; SY.so.frequency.setTargetAtTime(Math.sin(t * 3) > 0 ? 780 : 600, now, 0.05); SY.sg.gain.setTargetAtTime(on ? 0.022 : 0, now, 0.2); }

// ---------- the player ----------
const player = makePerson('casual', scene, { height: 1.78, skin: '#b9825a', hair: '#16110d' });
player.setTop('#f1f1ee'); player.setBottom('#2c3d5c'); player.setShadows(true);
const P = { x: 21, y: 0, z: -428, yaw: -0.12, v: 0, vx: 0, vz: 0, vy: 0, air: false, kick: 0, punch: 0, aiming: false, aimToggle: false, zoom: 0, hp: 100, money: 1500, heat: 0, car: null, zone: 'outside', t: 0, talkT: 0, ko: 0, recoil: 0, hurtT: 0, evading: false, nitro: 1, bustT: 0 };
const view = { yaw: P.yaw, pitch: -0.12, carOff: 0, carPitch: 0, idle: 9, drag: 0, dragPitch: 0 };

// ---------- cars ----------
const cars = [];
function addCar(type, color, x, z, yaw, ai = null) { const C = makeCar(scene, type, color); const car = { C, x, y: 0, z, yaw, v: 0, vy: 0, steer: 0, air: false, slope: 0, ai, r: C.T.L * 0.42, police: false, hitCool: 0 }; cars.push(car); return car; }
const starter = addCar('super:f40', '#d7263d', 12.2, -408, 0);
[['muscle:camaro', '#f2b705'], ['super:gtr', '#1f4fbf'], ['sedan:rolls', '#1d1f24'], ['suv:rangerover', null], ['taxi', null], ['muscle:challenger', '#1c1d21']].forEach(([t, c], i) => addCar(t, c, MALL.x1 + 26, MALL.z0 + 6 + i * 13, -Math.PI / 2));
for (let k = 0; k < (MOBILE ? 22 : 34); k++) { const kind = rand(), ai = { v0: 11 + rand() * 6 };
  if (kind < 0.36) { ai.lane = 'ring'; ai.r = RING_R + (rand() < 0.5 ? -1 : 1) * (LANE * 0.5 + (rand() < 0.5 ? 0 : LANE)); ai.u = rand() * TAU; }
  else if (kind < 0.78) { ai.lane = 'blvd'; ai.side = rand() < 0.5 ? -1 : 1; ai.k = rand() * 3 | 0; ai.u = 240 + rand() * 640; }
  else { ai.lane = 'cross'; ai.side = rand() < 0.5 ? -1 : 1; ai.k = 1; ai.u = 240 + rand() * 640; }
  addCar(randomType(), null, 0, 0, 0, ai); }
function lanePose(ai) {
  if (ai.lane === 'ring') return { x: Math.cos(ai.u) * ai.r, z: Math.sin(ai.u) * ai.r, yaw: -ai.u };
  const off = ai.u - 900;
  if (ai.lane === 'blvd') { const z = ai.side * off; return { x: ai.side * (MED / 2 + LANE / 2 + 0.6 + ai.k * LANE), z, yaw: ai.side > 0 ? 0 : Math.PI }; }
  const x = ai.side * off; return { x, z: CROSS.z - ai.side * (LANE * 1.5), yaw: ai.side > 0 ? Math.PI / 2 : -Math.PI / 2 };
}
function advanceAI(car, dt) {
  const ai = car.ai; let v = ai.v0;
  const p = lanePose(ai), fx0 = Math.sin(p.yaw), fz0 = Math.cos(p.yaw);
  const ahead = (x, z, r) => { const dx = x - p.x, dz = z - p.z, along = dx * fx0 + dz * fz0, side = Math.abs(dx * fz0 - dz * fx0); return along > 0 && along < r && side < 2.2; };
  if (ahead(P.car ? P.car.x : P.x, P.car ? P.car.z : P.z, 14)) v = 0;
  for (const o of cars) if (o !== car && ahead(o.x, o.z, 10)) { v = Math.min(v, o.ai ? o.ai.v0 * 0.6 : 0); }
  for (const n of npcs) if ((n.state === 'down' || n.state === 'dead') && ahead(n.x, n.z, 9)) v = 0;
  ai.v = lerp(ai.v ?? v, v, Math.min(1, dt * 2));
  if (ai.lane === 'ring') ai.u += ai.v * dt / ai.r; else { ai.u += ai.v * dt; const off = ai.u - 900;
    if (Math.abs(off) < RING_R + 14 && off > -RING_R - 14) ai.u = 900 + RING_R + 16;
    if (ai.lane === 'cross' && ai.side * off > STUNT.x0 - 40 && ai.side * off < STUNT.x3 + 30) ai.u = 900 + ai.side * (STUNT.x3 + 32) * 1;
    if (ai.u > 1800) ai.u = 0; }
  const q = lanePose(ai); car.x = q.x; car.z = q.z; car.yaw = q.yaw; car.v = ai.v;
}

// ---------- people ----------
const PATHS = [];
const circlePath = r => ({ len: TAU * r, at: s => { const a = s / r; return { x: Math.cos(a) * r, z: Math.sin(a) * r }; }, proj: (x, z) => ((Math.atan2(z, x) + TAU) % TAU) * r });
const linePath = (ax, az, bx, bz) => { const len = Math.hypot(bx - ax, bz - az); return { len, line: true, at: s => { s = ((s % (2 * len)) + 2 * len) % (2 * len); const k = s < len ? s / len : 2 - s / len; return { x: ax + (bx - ax) * k, z: az + (bz - az) * k }; },
  proj: (x, z) => clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / len, 0, len) }; };
PATHS.push(circlePath(RING_R + RING_W / 2 + 5), circlePath(LAKE_R + 6), circlePath(RING_R + RING_W / 2 + 5));
for (const s of [-1, 1]) for (const [a, b] of [[-880, -236], [236, 880]]) PATHS.push(linePath(s * (BLVD.w / 2 + 3), a, s * (BLVD.w / 2 + 3), b));
for (const s of [-1, 1]) for (const [a, b] of [[-880, -236], [236, 405], [485, 880]]) PATHS.push(linePath(a, s * (CROSS.w / 2 + 2.5), b, s * (CROSS.w / 2 + 2.5)));
for (const [ax, az, bx, bz] of W.dubai.paths) PATHS.push(linePath(ax, az, bx, bz));
PATHS.push(linePath(MALL.x1 + 6, MALL.z0 + 3, MALL.x1 + 6, MALL.z1 - 3), linePath(MALL.x1 + 14, MALL.z0 - 10, MALL.x1 + 14, MALL.z1 + 10), linePath(1.5, -LAKE_R + 2, 1.5, -52));
const npcs = []; let npcId = 0;
function addNPC(kind, x, z, yaw, opts = {}) { const H = makePerson(kind || (opts.sit ? pick(SITTERS) : randomWalker()), scene, opts); H.g.position.set(x, opts.y || 0, z);
  const n = { id: npcId++, H, x, z, y: opts.y || 0, yaw, v: 0, state: opts.state || 'walk', t: rand() * 3, path: opts.path ?? null, s: 0, dir: rand() < 0.5 ? 1 : -1, acc: 0,
    speed: 1.1 + rand() * 0.5, role: opts.role || 'walker', sit: !!opts.sit, vx: 0, vz: 0, vy: 0, bubbleT: 0, flee: null, wave: rand() < 0.4,
    hp: opts.role === 'police' ? 150 : 100, brave: H.sex === 'm' && (opts.role || 'walker') === 'walker' && rand() < 0.4, punchId: 0, punchT: 0, hitId: 0, after: null };
  if (n.path != null) n.s = PATHS[n.path].proj(x, z); npcs.push(n); return n; }
// a person who died is taken away when nobody is looking, and someone new walks in far away
function respawn(n) { removeNPC(n); if (n.unit) { n.unit.cops.splice(n.unit.cops.indexOf(n), 1); n.unit = null; } if (n.gun) scene.remove(n.gun); if (n.role === 'police' || n.path == null) return; const Pp = PATHS[n.path];
  for (let k = 0; k < 10; k++) { const s = rand() * Pp.len, q = Pp.at(s); if (Math.hypot(q.x - camera.position.x, q.z - camera.position.z) > 90) { const m = addNPC(null, q.x, q.z, 0, { path: n.path }); m.s = s; return; } } }
function removeNPC(n) { n.H.dispose(); const i = npcs.indexOf(n); if (i >= 0) npcs.splice(i, 1); }
for (let k = 0; k < (MOBILE ? 24 : 40); k++) { const pi = k % PATHS.length, Pp = PATHS[pi], s = rand() * Pp.len, q = Pp.at(s); const n = addNPC(null, q.x + (rand() - 0.5), q.z + (rand() - 0.5), 0, { path: pi }); n.s = s; }
for (let k = 0; k < 5; k++) { const a = rand() * TAU, r = RING_R + RING_W / 2 + 9 + rand() * 6, x = Math.cos(a) * r, z = Math.sin(a) * r;
  addNPC(null, x, z, a, { state: 'chat' }); addNPC(null, x + Math.cos(a + 1.6) * 1.3, z + Math.sin(a + 1.6) * 1.3, a + Math.PI, { state: 'chat' }); }
for (const [id, rm] of Object.entries(W.rooms)) for (const q of rm.npcs || []) addNPC(q.sit ? pick(SITTERS) : null, q.x, q.z, q.yaw, { state: q.sit ? 'sit' : 'stand', role: q.role, sit: q.sit });
addNPC(null, 42, 8, Math.PI / 2, { state: 'stand', role: 'guest', y: DECK_Y });
addNPC(null, -41, -14, -2.2, { state: 'stand', role: 'guest', y: DECK_Y });
addNPC(null, 10, 41.5, 0.2, { state: 'stand', role: 'guest', y: DECK_Y });
cars.filter(c => c.ai).forEach(c => advanceAI(c, 0));
// the corniche: people strolling, people on benches looking at the sea, sellers at their carts
for (let k = 0; k < (MOBILE ? 9 : 18); k++) { const pi = k % W.dubai.paths.length, Pp = PATHS[pi], s = rand() * Pp.len, q = Pp.at(s); const n = addNPC(null, q.x, q.z, 0, { path: pi }); n.s = s; }
W.dubai.benches.forEach((b, i) => { if (i % (MOBILE ? 5 : 3) === 1) { const n = addNPC(pick(SITTERS), b.x + (rand() - 0.5) * 0.6, b.z + 0.02, b.yaw, { state: 'sit', sit: true }); n.home = { x: n.x, z: n.z, yaw: b.yaw }; } });
for (const v of W.dubai.vendors) addNPC(null, v.x, v.z, v.yaw, { state: 'stand', role: v.role });

const SHOP = {
  barista: ['CAFÉ · قهوة', [['Karak tea', 'شاي كرك', 3, 8], ['Coffee', 'قهوة', 15, 15], ['Croissant', 'كرواسون', 9, 12]]],
  karak: ['KARAK & SWEETS · كرك', [['Karak tea', 'شاي كرك', 3, 8], ['Luqaimat', 'لقيمات', 10, 14], ['Arabic coffee and dates', 'قهوة عربية وتمر', 12, 16]]],
  grocer: ['BAQALA · بقالة', [['Water', 'مي', 2, 5], ['Juice', 'عصير', 5, 10], ['Chips', 'شيبس', 3, 5], ['Chocolate', 'شوكولا', 4, 8], ['Energy drink (full nitro)', 'مشروب طاقة (نترو كامل)', 8, 0, 'nitro']]],
  shawarma: ['SHAWARMA · شاورما', [['Chicken shawarma', 'شاورما دجاج', 12, 25], ['Falafel wrap', 'سندويش فلافل', 8, 15], ['Fries', 'بطاطا', 7, 10]]],
  juicer: ['FRESH JUICE · عصير', [['Mango juice', 'عصير مانجو', 12, 15], ['Avocado shake', 'كوكتيل أفوكادو', 16, 18], ['Lemon mint', 'ليمون ونعنع', 10, 12]]],
  icecream: ['ICE CREAM · آيس كريم', [['Ice cream cone', 'بوظة كون', 8, 10], ['Popsicle', 'بوظة عصا', 5, 6], ['Pistachio cup', 'كاسة بوظة بالفستق', 12, 14]]],
  corn: ['CORN · ذرة', [['Grilled corn', 'ذرة مشوية', 7, 10], ['Corn cup', 'كاسة ذرة', 8, 12]]],
  goldsmith: ['GOLD · ذهب', [['Gold ring', 'خاتم دهب', 900, 0, 'gold'], ['Gold chain', 'سلسال دهب', 2400, 0, 'gold'], ['Gold watch', 'ساعة دهب', 8000, 0, 'gold']]],
  perfumer: ['OUD & PERFUME · عطور', [['Bakhoor', 'بخور', 60, 0], ['Perfume', 'عطر', 220, 0], ['Oud oil', 'دهن عود', 350, 0]]],
  stylist: ['FASHION · أزياء', [['New shirt', 'قميص جديد', 120, 0, 'top'], ['New trousers', 'بنطلون جديد', 90, 0, 'bottom'], ['Full new look', 'لوك كامل', 190, 0, 'look']]],
  seller: ['PHONES · موبايلات', [['Phone case', 'كفر موبايل', 40, 0], ['Earbuds', 'سماعات', 250, 0], ['New phone', 'موبايل جديد', 3999, 0]]],
};
const LINES = {
  walker: [['Nice day, huh?', 'يوم حلو اليوم، صح؟'], ['Have you seen the fountain at night?', 'شفت النافورة بالليل؟'], ['I am late for work!', 'متأخر عالشغل!'], ['Love this city.', 'بحب هالمدينة.'], ['The mall is over there.', 'المول من هونيك.']],
  guest: [['The view up here is crazy.', 'المنظر من فوق خيال.'], ['Selfie time!', 'وقت السيلفي!'], ['First time in the tower?', 'أول مرة بالبرج؟']],
  reception: [['Welcome! The lift to the top is behind me.', 'أهلاً وسهلاً! المصعد للقمة وراي.']],
  barista: [['Coffee is ready. 15 AED.', 'قهوتك جاهزة. 15 درهم.']], stylist: [['New look? 120 AED.', 'بدك لوك جديد؟ 120 درهم.']], seller: [['The newest phone: 3,999 AED. Just looking? 😄', 'أحدث موبايل: 3,999 درهم. بس عم تتفرّج؟ 😄']],
  hit: [['Hey! What was that for?!', 'شو عملتلك أنا؟!'], ['Help!', 'يا جماعة!'], ['Are you crazy?!', 'انهبلت؟!']],
  police: [['Hands up!', 'ارفع إيديك!'], ['Stop right there!', 'وقّف مكانك!']],
  thanks: [['Enjoy!', 'بالعافية!'], ['Thank you, come again!', 'شكراً، نورتنا!'], ['Have a nice day!', 'يومك سعيد!']], poor: [['Sorry, not enough money.', 'آسف، المصاري ما بتكفّي.']],
  icecream: [['Ice cream? Very cold today!', 'بوظة؟ باردة كتير اليوم!']], corn: [['Hot corn!', 'ذرة سخنة!']],
};

// ---------- helpers ----------
const fwd = yaw => [Math.sin(yaw), Math.cos(yaw)];
const toLocal = (car, x, z) => { const dx = x - car.x, dz = z - car.z, c = Math.cos(car.yaw), s = Math.sin(car.yaw); return [dx * c - dz * s, dx * s + dz * c]; };
let flash = 0, shake = 0, fadeT = 0, fadeTo = null, msgT = 0;
function say(en, ar, t = 2.6) { $('msg').innerHTML = `${en}<br><span>${ar}</span>`; msgT = t; }
// people lose health with every hit: small hits make them stagger, big ones knock them down, enough of them and they die
function knock(n, fx0, fz0, power) { if (n.state === 'dead') return; n.state = 'down'; n.t = 0; n.vx = fx0 * power * 0.9; n.vz = fz0 * power * 0.9; n.vy = 1.5 + power * 0.2; n.flee = null; sfx('fall', { pos: n.H.g.position, vol: 0.5, ref: 6, delay: 0.35 }); }
function hurt(n, dmg, fx0, fz0, by, kind) {
  if (n.state === 'dead') return; n.hp -= dmg;
  if (by === 'player') P.heat = Math.min(5, P.heat + (n.role === 'police' ? 0.6 : kind === 'punch' || kind === 'hook' ? 0.12 : 0.25));
  panic(n.x, n.z, kind === 'punch' || kind === 'hook' || kind === 'kick' ? 10 : 30);
  if (n.hp <= 0) { die(n, fx0, fz0, by, dmg); return; }
  if (n.role !== 'police' && rand() < 0.45) bubble(n, pick(LINES.hit));
  const heavy = kind === 'blast' || kind === 'car' || kind === 'hook' || (kind === 'kick' && n.hp < 60) || (dmg >= 30 && rand() < 0.45);
  if (heavy) { knock(n, fx0, fz0, Math.min(8, 2.5 + dmg * 0.07)); if (kind !== 'blast') splat(n.x, n.y + 1.2, n.z, fx0, fz0, dmg / 12); }
  else if (n.state !== 'down' && n.state !== 'getup') { n.state = 'hit'; n.t = 0; n.hitId++; n.vx = fx0 * 0.9; n.vz = fz0 * 0.9; n.flee = null; }
  const melee = kind === 'punch' || kind === 'hook' || kind === 'kick';
  n.after = n.role === 'police' ? 'cop' : n.brave && by === 'player' && melee && n.hp > 30 && n.y < 100 ? 'fight' : 'flee';
}
function die(n, fx0, fz0, by, dmg) {
  const wasDown = n.state === 'down'; if (n.gun) n.gun.visible = false; n.state = 'dead'; n.t = 0; n.hp = 0; n.bubbleT = 0; n.flee = null; if (!wasDown) { n.vx = fx0 * 2.2; n.vz = fz0 * 2.2; n.vy = 1.8; }
  sfx('fall', { pos: n.H.g.position, vol: 0.7, ref: 7, delay: 0.3 }); splat(n.x, n.y + 1.1, n.z, fx0, fz0, 6 + dmg / 15, 40);
  if (by === 'player') P.heat = Math.min(5, P.heat + (n.role === 'police' ? 1.5 : 1.0)); panic(n.x, n.z, 45);
}
// hit effect: a short spray of dark-red droplets and a mark on the ground that fades (stylised, no gore)
const SPLAT = [];
const splatTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  for (let k = 0; k < 14; k++) { const r = 8 + rand() * 26, px = 64 + (rand() - 0.5) * 60 * (k ? 1 : 0), py = 64 + (rand() - 0.5) * 60 * (k ? 1 : 0); x.fillStyle = `rgba(${110 + rand() * 40 | 0},${8 + rand() * 12 | 0},${12 + rand() * 12 | 0},${0.75 + rand() * 0.25})`; x.beginPath(); x.arc(px, py, k ? r * 0.4 : r, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const splatGeo = new THREE.PlaneGeometry(1, 1);
function splat(x, y, z, fx0, fz0, power, life = 8) {
  fx.B.blood({ x, y, z }, { x: fx0, z: fz0 }, 12);
  const d = new THREE.Mesh(splatGeo, new THREE.MeshStandardMaterial({ map: splatTex, transparent: true, depthWrite: false, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -4 }));
  d.rotation.x = -Math.PI / 2; d.rotation.z = rand() * 6; d.scale.setScalar(0.6 + Math.min(1.2, power * 0.1)); d.position.set(x + fx0 * 0.8, floorAt(x, z, y) + 0.03, z + fz0 * 0.8); scene.add(d); SPLAT.push({ d, t: life });
  if (SPLAT.length > 30) { const o = SPLAT.shift(); scene.remove(o.d); o.d.material.dispose(); } }
function updateSplats(dt) { for (let i = SPLAT.length - 1; i >= 0; i--) { const s = SPLAT[i]; s.t -= dt; s.d.material.opacity = Math.min(1, s.t / 2); if (s.t <= 0) { scene.remove(s.d); s.d.material.dispose(); SPLAT.splice(i, 1); } } }
function panic(x, z, r) { for (const n of npcs) if (n.role !== 'police' && (n.state === 'walk' || n.state === 'chat' || n.state === 'stand' || n.state === 'talk')) { const d = Math.hypot(n.x - x, n.z - z); if (d < r && n.role === 'walker' || d < r * 0.4) { n.state = 'flee'; n.t = 0; n.flee = { x, z }; } } }
function bubble(n, [en, ar]) { n.bubble = `${ar}<br><small>${en}</small>`; n.bubbleT = 3.2; }
function nearestNPC(x, z, r, cone, yaw, withDown = false) { let best = null, bd = r; for (const n of npcs) { if (Math.abs(n.y - P.y) > 3 || n.state === 'dead' || (!withDown && (n.state === 'down' || n.state === 'getup'))) continue; const dx = n.x - x, dz = n.z - z, d = Math.hypot(dx, dz);
  if (d < bd && (cone == null || Math.abs(wrapA(Math.atan2(dx, dz) - yaw)) < cone)) { best = n; bd = d; } } return best; }
function nearestCar(x, z, r) { let best = null, bd = r; for (const c of cars) { const d = Math.hypot(c.x - x, c.z - z); if (d < bd && !c.C.dead) { best = c; bd = d; } } return best; }
function explode(car) { wreck(car.C); flash = 0.25; shake = Math.max(shake, 0.8 / (1 + Math.hypot(car.x - P.x, car.z - P.z) / 30));
  const p = { x: car.x, y: car.y + 0.8, z: car.z }; sfx('boom', { pos: p, vol: 1.2, ref: 40 }); fx.B.fire(p, 40, 1.6); fx.B.smoke(p, 18, 0.12, 2.2); fx.B.chunks(p, 30, [0.25, 0.25, 0.27], 7, 0.08); fx.B.sparks(p, 30);
  fx.crater('road', new THREE.Vector3(car.x, 0.07, car.z), 3.2);
  for (const n of npcs) { const d = Math.hypot(n.x - car.x, n.z - car.z); if (d < 9) hurt(n, 40 + 160 * (1 - d / 9), (n.x - car.x) / (d || 1), (n.z - car.z) / (d || 1), 'player', 'blast'); }
  for (const o of cars) if (o !== car && !o.C.dead) { const d = Math.hypot(o.x - car.x, o.z - car.z); if (d < 8) { const [lx, lz] = toLocal(o, car.x, car.z); damageCar(o.C, lx, lz, 0.6); o.ai = null; } }
  if (P.car === car) { leaveCar(true); P.hp -= 45; knockPlayer(); } else if (!P.car && Math.hypot(P.x - car.x, P.z - car.z) < 8) { P.hp -= 30; knockPlayer(); }
  P.heat = Math.min(5, P.heat + 1); }
function knockPlayer() { P.ko = 2.2; }
function enterCar(car) { if (car.ai) car.ai = null; P.car = car; car.v = car.v || 0; sfx('door', { vol: 0.5 }); if (car.police) P.heat = Math.min(5, P.heat + 1.5); P.aiming = P.aimToggle = false; }
function leaveCar(fast = false) { const c = P.car; P.car = null; const [fx0, fz0] = fwd(c.yaw); P.x = c.x - fz0 * 1.9; P.z = c.z + fx0 * 1.9; P.yaw = c.yaw; view.yaw = c.yaw; P.y = 0; if (!fast) c.v = 0; sfx('door', { vol: 0.5 }); }
function goTo(to) { let s; if (to === 'deck') s = W.deckSpawn; else if (to.startsWith('outside')) s = W.exits[to]; else s = W.rooms[to].spawn;
  P.x = s.x; P.z = s.z; P.yaw = s.yaw; view.yaw = s.yaw; P.y = s.y || 0; P.vx = P.vz = 0; P.vy = 0; P.zone = W.zoneAt(P.x, P.y); camInit = false; view.drag = 0; }
function bust(fromCar = false) { if (P.bustT > 0) return; P.bustT = 2.2; if (fromCar && P.car) leaveCar(); P.money = Math.max(0, P.money - 250); say('Arrested! Fine: -250 AED', 'انمسكت! مخالفة: -250 درهم', 3.5); sfx('door', { vol: 0.4 }); }

// ---------- the shared context for weapons + police ----------
const G = { scene, W, fx, P, cars, npcs, camera, MOBILE, sfx, addCar, driveCar, addNPC, removeNPC, say, bust, sirenOn: false };
G.hitCar = (car, p, local, power, by, glass) => { const [lx, lz] = local || toLocal(car, p.x, p.z); damageCar(car.C, lx * 0.5, lz * 0.5, power); if (car.ai) car.ai.v0 = 0; if (by === 'player') P.heat = Math.min(5, P.heat + (car.police ? 0.5 : 0.12)); };
G.hitPerson = (n, d, power, by, p) => { fx.B.blood(p, d, 10); hurt(n, power * 8.5, d.x, d.z, by, 'bullet'); };
G.hitPlayer = (d, power, by, p) => { if (P.ko > 0) return; P.hp -= 4 + power * 0.9; P.hurtT = 0.45; fx.B.blood(p, d, 8); shake = Math.max(shake, 0.12); if (P.hp <= 0) { knockPlayer(); } };
G.onTreeFall = (f, by) => { if (by === 'player') { P.heat = Math.min(5, P.heat + 0.3); } shake = Math.max(shake, 0.15); };
W.onPalmDown = p => { const s = p.s; fx.B.dust({ x: p.x - p.ax.z * 6 * s, y: 0.1, z: p.z + p.ax.x * 6 * s }, 18, [0.72, 0.6, 0.45], 0.8); sfx('fall', { pos: new THREE.Vector3(p.x, 0, p.z), vol: 1, ref: 15, rate: 0.5 }); };
const arsenal = makeArsenal(G); G.arsenal = arsenal;
const police = makePolice(G);

// ---------- inputs ----------
const keys = {}, edge = {};
const EDGE_KEYS = { KeyG: 'punch', KeyE: 'action', KeyF: 'hit', KeyT: 'talk', KeyQ: 'weapon', KeyN: 'night', KeyJ: 'shoot', Space: 'jump', KeyR: 'reload', KeyV: 'aimtoggle' };
const locked = () => document.pointerLockElement === canvas;
const lockMouse = () => { try { const r = canvas.requestPointerLock?.({ unadjustedMovement: true }); if (r && r.catch) r.catch(() => { try { canvas.requestPointerLock()?.catch?.(() => {}); } catch (e) {} }); } catch (e) {} };
addEventListener('keydown', e => { if (MENU && /^Digit[1-6]$/.test(e.code)) { if (!keys[e.code]) buy(+e.code.slice(5) - 1); keys[e.code] = true; return; } if (MENU && (e.code === 'Escape' || e.code === 'KeyT')) { closeMenu(); keys[e.code] = true; return; }
  if (!keys[e.code] && EDGE_KEYS[e.code]) edge[EDGE_KEYS[e.code]] = true; if (/^Digit[1-6]$/.test(e.code) && !keys[e.code]) edge.slot = +e.code.slice(5) - 1; keys[e.code] = true; startAudio();
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); });
addEventListener('keyup', e => keys[e.code] = false);
let dragging = false, lastX = 0, lastY = 0;
addEventListener('pointerdown', e => { if (e.target.closest('#touch') || e.target.closest('#start')) return; startAudio();
  if (!MOBILE && !REC && !locked() && e.button === 0) { lockMouse(); return; }
  if (e.button === 0 && !MOBILE) { keys.Mouse0 = true; edge.shoot = true; } if (e.button === 2) keys.Mouse2 = true;
  dragging = true; lastX = e.clientX; lastY = e.clientY; });
addEventListener('pointermove', e => {
  if (locked()) { const z = P.aiming && !P.car ? camera.fov / 58 : 1; const dx = e.movementX * SENS * z, dy = e.movementY * SENS * z;
    if (P.car) { view.carOff -= dx; view.carPitch = clamp(view.carPitch - dy, -0.5, 0.45); view.idle = 0; } else { view.yaw -= dx; view.pitch = clamp(view.pitch - dy, -1.25, 1.0); } return; }
  if (dragging && (e.buttons & 2 || MOBILE)) { view.drag -= (e.clientX - lastX) * 0.006; view.dragPitch = clamp(view.dragPitch - (e.clientY - lastY) * 0.004, -0.9, 0.9); view.idle = 0; } lastX = e.clientX; lastY = e.clientY; });
addEventListener('pointerup', e => { dragging = false; if (e.button === 0) keys.Mouse0 = false; if (e.button === 2) keys.Mouse2 = false; });
addEventListener('wheel', e => { if (P.car) return; const w = arsenal.w(); if (P.aiming && w.scope) P.zoom = e.deltaY > 0 ? 0 : 1; else edge.cycle = (edge.cycle || 0) + (e.deltaY > 0 ? 1 : -1); }, { passive: true });
addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('pointerlockchange', () => { keys.Mouse0 = keys.Mouse2 = false; $('lockhint').style.display = locked() || MOBILE || REC || $('start').style.display !== 'none' ? 'none' : 'block'; });
function readInput() { const I = { up: keys.ArrowUp || keys.KeyW, down: keys.ArrowDown || keys.KeyS, left: keys.ArrowLeft || keys.KeyA, right: keys.ArrowRight || keys.KeyD,
  brake: keys.Space, nitro: keys.ShiftLeft || keys.ShiftRight, slow: keys.KeyC || keys.AltLeft, fire: keys.Mouse0 || keys.KeyJ, aimHeld: keys.Mouse2, ...edge }; for (const k in edge) delete edge[k]; return I; }

// ---------- update ----------
function update(I, dt) {
  P.t += dt; W.fountainAt(P.t); W.updatePalms(dt); updateDebris(dt, floorAt); W.updateDubai(dt, P.t);
  if (MENU && (Math.hypot(MENU.n.x - P.x, MENU.n.z - P.z) > 3.5 || P.car || MENU.n.state === 'dead' || MENU.n.state === 'flee')) closeMenu();
  if (I.night) { NIGHT = !NIGHT; applyTime(); }
  // weapons: pick, aim, reload
  if (!P.car) { if (I.weapon) arsenal.select(arsenal.slot + 1); if (I.cycle) arsenal.select(arsenal.slot + Math.sign(I.cycle)); if (I.slot != null) arsenal.select(I.slot);
    if (I.reload) arsenal.reload(); if (I.aimtoggle) P.aimToggle = !P.aimToggle; }
  const w = arsenal.w(), armed = !!w.mag && !P.car && P.ko <= 0 && P.bustT <= 0;
  P.aiming = armed && (!!I.aimHeld || !!I.aim || P.aimToggle); if (!armed) P.aimToggle = false; if (!P.aiming) P.zoom = 0;
  arsenal.update(dt);
  if (fadeT > 0) { fadeT -= dt; if (fadeTo && fadeT < 0.25) { goTo(fadeTo); fadeTo = null; } }
  // ----- player on foot / in a car -----
  if (P.bustT > 0) { P.bustT -= dt; P.vx = P.vz = 0; if (P.bustT <= 0) { P.heat = 0; police.clearAll(); } }
  if (P.ko > 0) { P.ko -= dt; P.vx *= 0.9; P.vz *= 0.9; if (P.ko <= 0) { if (P.hp <= 0) { P.hp = 100; P.money = Math.max(0, P.money - 100); P.heat = 0; police.clearAll(); goTo('outside_tower'); P.x = 21; P.z = -428; say('You blacked out and woke up at the start. -100 AED', 'غبت عن الوعي وصحيت من أول وجديد. -100 درهم'); } } }
  else if (P.car) driveCar(P.car, I, dt, true);
  else if (P.bustT <= 0) onFoot(I, dt);
  // shooting
  if (armed && P.bustT <= 0 && (w.auto ? I.fire || I.shoot : I.shoot)) { const r = shootNow(); }
  // doors / cars / talking / fists
  let prompt = null;
  if (!P.car && P.ko <= 0 && P.bustT <= 0) { const door = W.doors.find(d => Math.abs(d.y - P.y) < 3 && Math.hypot(d.x - P.x, d.z - P.z) < d.r);
    const car = P.zone === 'outside' ? nearestCar(P.x, P.z, 3.4) : null;
    if (door) { prompt = door.label; if (I.action) { fadeT = 0.5; fadeTo = door.to; burst(0.3, 500, 0.1); } }
    else if (car) { prompt = ['Get in · ' + car.C.name, 'اركب']; if (I.action) enterCar(car); }
    const n = nearestNPC(P.x, P.z, 2.6); if (n && !prompt && n.role !== 'police') prompt = SHOP[n.role] ? ['T · Buy', 'T · اشتري'] : ['T · Talk', 'T · احكي معه'];
    if (I.talk && n && n.role !== 'police') talkTo(n);
    const punchIn = I.punch || (!armed && I.shoot && !MOBILE);
    if ((I.hit || punchIn) && P.kick <= 0 && (P.punch <= 0 || P.punch > 0.62)) { const kick = !!I.hit;
      // turn to the nearest person in reach, so fights feel easy
      const t0 = nearestNPC(P.x, P.z, 2.4, 1.3, P.yaw, true); if (t0) { P.yaw = Math.atan2(t0.x - P.x, t0.z - P.z); if (locked()) view.yaw += 0; }
      let dmg, kind; if (kick) { P.kick = 0.001; dmg = 22; kind = 'kick'; }
      else { P.combo = P.t - (P.lastPunch || -9) < 0.9 ? (P.combo + 1) % 3 : 0; P.lastPunch = P.t; P.punch = 0.001; P.punchId = (P.punchId || 0) + 1; P.punchSide = P.combo === 1 ? 'R' : 'L'; P.hook = P.combo === 2;
        dmg = P.hook ? 18 : P.combo === 1 ? 12 : 9; kind = P.hook ? 'hook' : 'punch'; burst(0.09, 900, 0.05); }
      const v = nearestNPC(P.x, P.z, kick ? 2.0 : 1.85, 1.0, P.yaw, true); if (v) { v.pending = { t: kick ? 0.22 : P.hook ? 0.2 : 0.13, dmg, kind, dir: fwd(P.yaw) }; }
      const c = nearestCar(P.x + Math.sin(P.yaw) * 1.5, P.z + Math.cos(P.yaw) * 1.5, 2.2); if (c && !v) { const [lx, lz] = toLocal(c, P.x, P.z); damageCar(c.C, lx * 0.6, lz * 0.6, kick ? 0.12 : 0.04); sfx('crash', { vol: kick ? 0.35 : 0.15, rate: 1.4 }); if (c.ai) c.ai.v0 = 0; } } }
  else if (P.car && I.action && Math.abs(P.car.v) < 4 && !P.car.air) leaveCar();
  if (P.car && Math.abs(P.car.v) < 1 && P.t > 1) prompt = ['E · Get out', 'E · انزل'];
  P.prompt = prompt;
  // ----- other cars -----
  for (const car of cars) { if (car === P.car) continue;
    if (car.C.dead) { car.C.deadT += dt; car.v *= 0.9; continue; }
    if (car.police) continue; if (car.ai) advanceAI(car, dt); else if (Math.abs(car.v) > 0.05) driveCar(car, {}, dt, false); }
  police.update(dt);
  collideCars(dt);
  for (const car of cars) { if (!car.C.dead && car.C.health <= 0) { car.burnT = (car.burnT || 0) + dt; if (car.burnT < dt * 1.5 && car === P.car) say('The car is on fire — get out!', 'السيارة عم تحترق — انزل!'); if (rand() < dt * 20) fx.B.fire({ x: car.x, y: car.y + 1, z: car.z }, 1, 0.7); if (car.burnT > 3.5) explode(car); } updateCarFx(car.C, dt, P.t, fx); }
  // ----- people -----
  frame++; for (const n of npcs.slice()) updateNPC(n, dt);
  updateSplats(dt);
  sirenSound(G.sirenOn, P.t);
  if (msgT > 0) msgT -= dt; flash = Math.max(0, flash - dt); shake = Math.max(0, shake - dt * 1.5); P.talkT = Math.max(0, P.talkT - dt); P.hurtT = Math.max(0, P.hurtT - dt);
  if (P.kick > 0) { P.kick += dt * 2.2; if (P.kick > 1) P.kick = 0; } if (P.punch > 0) { P.punch += dt * (P.hook ? 2.3 : 3.2); if (P.punch > 1) P.punch = 0; }
}
let frame = 0;
const _cd = new THREE.Vector3(), _pc = new THREE.Vector3();
function shootNow() {
  const w = arsenal.w(); if (arsenal.cool > 0 || arsenal.reloadT > 0 || arsenal.switchT > 0) return null;
  // the body turns to the crosshair at once when firing
  if (!P.car) { P.yaw = view.yaw; player.g.rotation.y = P.yaw; }
  camera.getWorldDirection(_cd); _pc.set(P.x, P.y + 1.4, P.z).sub(camera.position);
  const r = arsenal.fire(camera, { aiming: P.aiming, scoped: P.aiming && !!w.scope, speed: Math.hypot(P.vx, P.vz), air: P.air, tMin: P.aiming && w.scope ? 0.3 : Math.max(0, _pc.dot(_cd) - 0.3) });
  if (!r) return null;
  const k = r.recoil * (P.aiming ? 0.75 : 1); view.pitch += k; P.recoil += k; view.yaw += (Math.random() - 0.5) * k * 0.7; if (!locked()) { view.dragPitch += k; }
  shake = Math.max(shake, w.pellets || w.scope ? 0.09 : 0.03);
  if (!P.car) { P.heat = Math.min(5, P.heat + (npcs.some(n => Math.hypot(n.x - P.x, n.z - P.z) < 40) ? 0.12 : 0.04)); panic(P.x, P.z, 40); }
  return r; }
function onFoot(I, dt) {
  const mouse = locked(), aiming = P.aiming;
  const fIn = (I.up ? 1 : 0) - (I.down ? 1 : 0), sIn = (I.right ? 1 : 0) - (I.left ? 1 : 0);
  let tx = 0, tz = 0, speed = I.nitro && !aiming ? 6.6 : I.slow ? 1.5 : aiming ? 2.4 : 3.3;
  if (mouse) { if (fIn || sIn) { const a = view.yaw + Math.atan2(-sIn, fIn); tx = Math.sin(a) * speed; tz = Math.cos(a) * speed;
      if (!aiming && P.t - arsenal.lastShot > 0.6) P.yaw += wrapA(a - P.yaw) * Math.min(1, dt * 10); }
    if (aiming || P.t - arsenal.lastShot < 0.6) P.yaw += wrapA(view.yaw - P.yaw) * Math.min(1, dt * 20); }
  else { // tank controls (phone buttons, recordings)
    P.yaw += sIn * -1 * (2.6 - Math.min(1, Math.hypot(P.vx, P.vz) / 6.6) * 0.8) * dt * (aiming ? 0.6 : 1);
    const sp = fIn > 0 ? speed : fIn < 0 ? -1.6 : 0; tx = Math.sin(P.yaw) * sp; tz = Math.cos(P.yaw) * sp; }
  // speed up / slow down smoothly
  const accel = (Math.hypot(tx, tz) > Math.hypot(P.vx, P.vz) ? (I.nitro ? 7 : 5.5) : 9) * dt, dvx = tx - P.vx, dvz = tz - P.vz, dl = Math.hypot(dvx, dvz);
  if (dl > 0) { const k = Math.min(1, accel / dl); P.vx += dvx * k; P.vz += dvz * k; }
  if (I.jump && !P.air) { P.air = true; P.vy = 5.4; burst(0.08, 1200, 0.06); }
  const nx = P.x + P.vx * dt, nz = P.z + P.vz * dt;
  if (!W.blocked(nx, nz, 0.35, P.y, true) && !cars.some(c => Math.hypot(c.x - nx, c.z - nz) < c.r * 0.75 && P.y < 1.2)) { P.x = nx; P.z = nz; }
  else if (!W.blocked(nx, P.z, 0.35, P.y, true)) P.x = nx; else if (!W.blocked(P.x, nz, 0.35, P.y, true)) P.z = nz; else { P.vx *= 0.5; P.vz *= 0.5; }
  P.zone = W.zoneAt(P.x, P.y); const floor = W.floorY(P.x, P.z, P.zone);
  if (P.air) { P.vy -= 15 * dt; P.y += P.vy * dt; if (P.y <= floor) { P.y = floor; P.air = false; P.vy = 0; sfx('fall', { vol: 0.15, rate: 1.4 }); } } else P.y = floor;
  P.v = Math.hypot(P.vx, P.vz);
  engineSound(false, 0, 0, false);
}
function talkTo(n) { if (n.state === 'down' || n.state === 'flee' || n.state === 'getup' || n.state === 'dead' || n.state === 'fight') return; n.state = n.sit ? 'sit' : 'talk'; n.t = 0; n.yaw = Math.atan2(P.x - n.x, P.z - n.z); P.talkT = 1.5;
  const role = n.role in LINES ? n.role : 'walker'; if (!SHOP[n.role]) bubble(n, pick(LINES[role])); else openMenu(n); }
// ---------- shop menu: number keys or a tap to buy ----------
let MENU = null;
function openMenu(n) { MENU = { n, role: n.role }; const [title, items] = SHOP[n.role]; const el = $('menu');
  el.innerHTML = `<h3>${title}</h3>` + items.map(([en, ar, price], i) => `<button data-i="${i}"><b>${i + 1}</b> ${ar} <small>${en}</small><span>${price.toLocaleString('en')} AED</span></button>`).join('') + `<p>${MOBILE ? 'Tap to buy · اضغط لتشتري' : '1-' + items.length + ' to buy · T to close · ' + '1-' + items.length + ' لتشتري'}</p>`;
  el.style.display = 'block'; el.querySelectorAll('button').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); buy(+b.dataset.i); })); }
function closeMenu() { MENU = null; $('menu').style.display = 'none'; }
function buy(i) { if (!MENU) return; const [, items] = SHOP[MENU.role], it = items[i]; if (!it) return; const [en, ar, price, heal, fx0] = it, n = MENU.n;
  if (P.money < price) { say('Not enough money', 'ما معك مصاري كفاية'); bubble(n, pick(LINES.poor)); return; }
  P.money -= price; if (heal) P.hp = Math.min(100, P.hp + heal); burst(0.06, 2400, 0.08);
  if (fx0 === 'nitro') P.nitro = 1; if (fx0 === 'top' || fx0 === 'look') player.setTop(pick(['#e63946', '#1d3557', '#2a9d8f', '#e9c46a', '#111111', '#7b2cbf', '#f4a261', '#f1f1ee']));
  if (fx0 === 'bottom' || fx0 === 'look') player.setBottom(pick(['#2c3d5c', '#1b1b1f', '#7a6a55', '#b9b3a8', '#e8e4da']));
  say(`${en}: -${price.toLocaleString('en')} AED${heal ? `, +${heal} health` : ''}`, `${ar}: -${price.toLocaleString('en')} درهم${heal ? `، +${heal} صحة` : ''}`); bubble(n, pick(LINES.thanks)); }
let screechT = 0;
function driveCar(car, I, dt, isPlayer) {
  const T = car.C.T, onRoad = W.isRoad(car.x, car.z) || car.y > 0.2, boost = isPlayer && I.nitro && P.nitro > 0.02 && I.up && !car.C.dead;
  if (isPlayer) { if (boost) P.nitro = Math.max(0, P.nitro - dt * 0.22); else P.nitro = Math.min(1, P.nitro + dt * 0.07); car.boost = boost; }
  const dmg = clamp(car.C.health / 100, 0.35, 1), top = (!onRoad ? 18 : boost ? T.top * 1.18 : T.top) * (0.6 + 0.4 * dmg), acc = (boost ? T.acc * 1.5 : T.acc) * dmg;
  if (car.C.dead) { car.v *= 1 - 2 * dt; }
  else if (!car.air) { car.v += (I.up ? acc : 0) * dt - (I.down ? (car.v > 0 ? 30 : 12) : 0) * dt - (I.brake ? 42 * Math.sign(car.v) : 0) * dt;
    car.v *= 1 - (onRoad ? 0.22 : 1.3) * dt; if (car.v > top) car.v += (top - car.v) * Math.min(1, dt * 6); car.v = Math.max(car.v, -10); }
  car.steer += ((I.left ? 1 : 0) - (I.right ? 1 : 0) - car.steer) * Math.min(1, dt * 7);
  if (!car.air) car.yaw += car.steer * clamp(car.v / 9, -1, 1) * (T.grip - Math.min(0.65, Math.abs(car.v) / 85)) * dt;
  if (isPlayer && (Math.abs(car.steer) > 0.8 && Math.abs(car.v) > 24 || I.brake && Math.abs(car.v) > 18) && (screechT -= dt) <= 0) { sfx('screech', { vol: 0.28 }); screechT = 1.6; }
  const [fx0, fz0] = fwd(car.yaw), nx = car.x + fx0 * car.v * dt, nz = car.z + fz0 * car.v * dt;
  if (!car.air) { const h0 = W.groundH(car.x, car.z), h1 = W.groundH(nx, nz);
    if (h0 > 0.5 && h1 < h0 - 0.5) { car.air = true; car.vy = car.slope * Math.abs(car.v) * 1.05; burst(0.5, 400, 0.22); }
    else if (!W.blocked(nx, nz, T.W * 0.5, h1)) { car.slope = (h1 - h0) / Math.max(0.01, Math.hypot(nx - car.x, nz - car.z)); car.x = nx; car.z = nz; car.y = h1; }
    else { const hitV = Math.abs(car.v); if (hitV > 6) { damageCar(car.C, 0, Math.sign(car.v) * T.L / 2, hitV / 30); if (hitV > 12) { const q = { x: car.x + fx0 * T.L * 0.5 * Math.sign(car.v), y: 0.8, z: car.z + fz0 * T.L * 0.5 * Math.sign(car.v) }; fx.B.chunks(q, hitV / 2 | 0, [car.C.paintColor.r, car.C.paintColor.g, car.C.paintColor.b], 3, 0.05); fx.B.shards(q, hitV | 0, { x: -fx0, y: 1, z: -fz0 }); } shake = Math.max(shake, isPlayer ? hitV / 60 : 0); sfx('crash', { pos: car.C.g.position, vol: Math.min(1.2, hitV / 25), ref: 12 }); } car.v *= -0.3; } }
  if (car.air) { car.vy -= 15 * dt; const ny = car.y + car.vy * dt; if (!W.blocked(nx, nz, T.W * 0.5, ny)) { car.x = nx; car.z = nz; } else car.v *= -0.2; car.y = ny;
    const floor = W.inPool(car.x, car.z) ? 0.1 : W.groundH(car.x, car.z);
    if (car.y <= floor) { car.y = floor; car.air = false; car.vy = 0; car.slope = 0; if (W.inPool(car.x, car.z)) { car.splash = 2.2; car.v = 0; sfx('splash', { vol: 1, rate: 0.6 }); fx.B.splash(car.C.g.position, 60); } else { sfx('crash', { vol: 0.5, rate: 0.8 }); damageCar(car.C, 0, 0, 0.05); } } }
  if (car.splash > 0) { car.splash -= dt; if (car.splash <= 0) { car.x = STUNT.x0 - 40; car.z = CROSS.z - 2; car.yaw = Math.PI / 2; car.y = 0; car.v = 0; } }
  car.pitch = car.air ? -Math.atan2(car.vy, Math.max(8, Math.abs(car.v))) * 0.7 : -Math.atan(car.slope || 0); car.roll = -car.steer * clamp(car.v / 30, 0, 1) * 0.07;
  if (isPlayer) { P.x = car.x; P.z = car.z; P.y = car.y; P.zone = 'outside'; engineSound(!car.C.dead, Math.abs(car.v), I.up ? 1 : 0, car.boost);
    for (const n of npcs) if (n.state !== 'down' && n.state !== 'getup' && n.state !== 'dead' && Math.abs(n.y) < 2) { const d = Math.hypot(n.x - car.x, n.z - car.z); if (d < car.r + 0.4 && Math.abs(car.v) > 3.5) { hurt(n, Math.abs(car.v) * 4.2, fx0, fz0, 'player', 'car'); sfx('punch', { vol: 0.6 }); }
      else if (d < 9 && Math.abs(car.v) > 8 && (n.state === 'walk' || n.state === 'chat') && rand() < dt * 4) { n.state = 'flee'; n.t = 0; n.flee = { x: car.x, z: car.z }; } } }
  else if (car.police) for (const n of npcs) if (n.role !== 'police' && n.state !== 'down' && Math.abs(n.y) < 2 && Math.abs(car.v) > 5 && Math.hypot(n.x - car.x, n.z - car.z) < car.r + 0.3 && n.state !== 'dead') hurt(n, Math.abs(car.v) * 3, fx0, fz0, 'police', 'car');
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
      const hp = { x: (a.x + b.x) / 2, y: 0.7, z: (a.z + b.z) / 2 }; sfx('crash', { pos: a.C.g.position, vol: Math.min(1.3, 0.3 + power * 1.5), ref: 14 }); fx.B.sparks(hp, 8 + power * 20 | 0);
      if (power > 0.25) { for (const c of [a, b]) fx.B.chunks(hp, 4 + power * 10 | 0, [c.C.paintColor.r, c.C.paintColor.g, c.C.paintColor.b], 3, 0.05); fx.B.shards(hp, 6 + power * 12 | 0, { x: 0, y: 1, z: 0 }); }
      if (a === P.car || b === P.car) { shake = Math.max(shake, power * 0.8); P.heat = Math.min(5, P.heat + ((a.police || b.police) ? 0.6 : 0.3)); } } }
  for (const c of cars) c.hitCool -= dt;
}
const _right = new THREE.Vector3();
function updateNPC(n, dt) {
  n.t += dt; if (n.bubbleT > 0) n.bubbleT -= dt;
  const camD = Math.hypot(n.x - camera.position.x, n.z - camera.position.z) + Math.abs(n.y - camera.position.y) * 0.5, near = camD < (MOBILE ? 75 : 110);
  if (n.pending) { n.pending.t -= dt; if (n.pending.t <= 0) { const h = n.pending; n.pending = null; if (n.state !== 'dead' && Math.hypot(n.x - P.x, n.z - P.z) < 2.5) { hurt(n, h.dmg, h.dir[0], h.dir[1], 'player', h.kind); sfx('punch', { pos: n.H.g.position, vol: h.kind === 'punch' ? 0.6 : 0.9, ref: 6, rate: h.kind === 'punch' ? 1.2 : 0.95 }); shake = Math.max(shake, h.kind === 'hook' || h.kind === 'kick' ? 0.06 : 0.03); } } }
  if (n.state === 'hit') { n.x += n.vx * dt; n.z += n.vz * dt; n.vx *= 1 - 6 * dt; n.vz *= 1 - 6 * dt; if (n.t > 0.55) { n.state = n.after || 'flee'; n.t = 0; n.flee = { x: P.x, z: P.z }; } }
  if (n.state === 'dead') { if (n.t < 3) { n.vy -= 15 * dt; n.x += n.vx * dt; n.z += n.vz * dt; n.y = Math.max(floorAt(n.x, n.z, n.y), n.y + n.vy * dt); n.vx *= 1 - 3 * dt; n.vz *= 1 - 3 * dt; }
    if (n.t > 45 && camD > 60) { respawn(n); return; } }
  if (n.role === 'police' && n.state !== 'down' && n.state !== 'getup' && n.state !== 'hit' && n.state !== 'dead') { if (n.state !== 'cop') n.state = 'cop'; police.cop(n, dt); n.H.setShadows(camD < 30); return; }
  let speed = 0;
  if (n.state === 'walk' && n.path != null) { const Pp = PATHS[n.path]; n.s += n.dir * n.speed * dt; const q = Pp.at(n.s + n.dir * 1.5), want = Math.atan2(q.x - n.x, q.z - n.z);
    n.yaw += wrapA(want - n.yaw) * Math.min(1, dt * 4); speed = n.speed; }
  else if (n.state === 'flee') { const want = Math.atan2(n.x - n.flee.x, n.z - n.flee.z); n.yaw += wrapA(want - n.yaw) * Math.min(1, dt * 6); speed = 5.2;
    if (n.t > 4 + rand()) { n.state = n.path != null ? 'walk' : n.sit && (!n.home || Math.hypot(n.x - n.home.x, n.z - n.home.z) < 1) ? 'sit' : 'stand'; if (n.path != null) n.s = PATHS[n.path].proj(n.x, n.z); } }
  else if (n.state === 'talk') { if (n.t > 3.5) n.state = n.path != null ? 'walk' : n.sit ? 'sit' : 'stand'; }
  else if (n.state === 'down') { n.vy -= 15 * dt; n.x += n.vx * dt; n.z += n.vz * dt; n.y = Math.max(floorAt(n.x, n.z, n.y), n.y + n.vy * dt); n.vx *= 1 - 3 * dt; n.vz *= 1 - 3 * dt;
    if (W.blocked(n.x, n.z, 0.3, n.y, true)) { n.x -= n.vx * dt; n.z -= n.vz * dt; n.vx = n.vz = 0; }
    if (n.t > 5.5 + (n.id % 3)) { n.state = 'getup'; n.t = 0; } }
  else if (n.state === 'getup') { if (n.t > 1.3) { n.state = n.after || (n.role === 'walker' ? 'flee' : n.sit ? 'sit' : 'stand'); n.t = 0; n.flee = { x: P.x, z: P.z }; } }
  else if (n.state === 'fight') { // brave ones hit back with their fists
    const dx = P.x - n.x, dz = P.z - n.z, d = Math.hypot(dx, dz); n.yaw += wrapA(Math.atan2(dx, dz) - n.yaw) * Math.min(1, dt * 10);
    if (P.car || d > 14 || n.t > 18 || P.ko > 0 || (P.aiming && arsenal.w().mag)) { n.state = 'flee'; n.t = 0; n.flee = { x: P.x, z: P.z }; if (rand() < 0.5) bubble(n, pick(LINES.hit)); }
    else if (d > 1.25) speed = d > 4 ? 4.6 : 2.2;
    else { n.punchT -= dt; if (n.punchT <= 0) { n.punchT = 0.75 + rand() * 0.6; n.punchId++; n.punchSide = n.punchId % 2 ? 'L' : 'R'; n.swingT = 0.4;
      n.landT = 0.17; } } }
  if (n.landT > 0) { n.landT -= dt; if (n.landT <= 0 && n.state === 'fight' && Math.hypot(P.x - n.x, P.z - n.z) < 1.8 && P.ko <= 0 && !P.car) { P.hp -= 6 + rand() * 4; P.hurtT = 0.3; shake = Math.max(shake, 0.08); sfx('punch', { vol: 0.7, rate: 1.1 }); if (P.hp <= 0) knockPlayer(); } }
  if (n.swingT > 0) n.swingT -= dt;
  if (speed > 0) { const [fx0, fz0] = fwd(n.yaw), nx = n.x + fx0 * speed * dt, nz = n.z + fz0 * speed * dt;
    if (!W.blocked(nx, nz, 0.3, n.y, true) && !(P.car && Math.hypot(P.car.x - nx, P.car.z - nz) < 2.4)) { n.x = nx; n.z = nz; } else { n.yaw += 1.2 * dt * (n.dir || 1); if (n.state === 'walk') n.dir *= rand() < dt ? -1 : 1; } }
  n.v = speed; n.H.g.visible = near; n.acc += dt;
  if (near) { n.H.g.position.set(n.x, n.y, n.z); n.H.g.rotation.y = n.yaw;
    // far people animate less often (saves time), near ones every frame
    if (camD < 45 || (frame + n.id) % 3 === 0) { n.H.animate(n.acc, { speed, talk: n.state === 'talk' || n.state === 'chat', wave: n.wave && n.state === 'chat', sit: n.state === 'sit', down: n.state === 'down' || n.state === 'dead', getup: n.state === 'getup', hit: n.state === 'hit', hitId: n.hitId, punch: n.swingT > 0, punchSide: n.punchSide, punchId: n.punchId }); n.acc = 0; }
    n.H.setShadows(camD < 30); }
}

// ---------- camera + drawing ----------
const camPos = new THREE.Vector3(), pivot = new THREE.Vector3(), rig = { dist: 4.3, side: 0, up: 0.25, fov: 58 }; let camYaw = P.yaw, carCamYaw = P.yaw, camInit = false;
const fireLight = new THREE.PointLight('#ff7a2a', 0, 14, 2); scene.add(fireLight); let inRoom = null;
const roomLight = new THREE.HemisphereLight('#fff3e2', '#6b5a48', 0.6); roomLight.visible = false; scene.add(roomLight);
const headlight = new THREE.SpotLight('#fff4dc', 300, 90, 0.5, 0.65, 1.4); scene.add(headlight, headlight.target); W.NIGHTONLY.push(headlight);
const _dir = new THREE.Vector3(), _rt = new THREE.Vector3(), _tmp = new THREE.Vector3(), _aimP = new THREE.Vector3();
let aimPitchNow = 0;
function render(dt, camOverride) {
  for (const car of cars) { const g = car.C.g; g.position.set(car.x, car.y, car.z); g.rotation.y = car.yaw; car.C.body.rotation.set(car.pitch || 0, 0, car.roll || 0, 'YXZ');
    const spin = car.v * dt / car.C.T.wr[0]; car.C.wheels.forEach((wh, i) => { wh.rotation.x += spin; if (i < 2) wh.rotation.y = car.steer * 0.45; });
    const cd = Math.hypot(car.x - camera.position.x, car.z - camera.position.z); g.visible = cd < 600 && P.zone !== 'inside'; car.C.lod(cd); }
  // the one fire light sits on the nearest burning car
  { let best = null, bd = 80; for (const car of cars) if (car.C.fireK > 0.1) { const d = Math.hypot(car.x - P.x, car.z - P.z); if (d < bd) { bd = d; best = car; } }
    if (best) { fireLight.position.set(best.x, best.y + 1.6, best.z); fireLight.intensity = best.C.fireK * (18 + Math.sin(P.t * 20) * 6); } else fireLight.intensity = 0; }
  const portrait = innerWidth < innerHeight, inCar = !!P.car, inside = P.zone === 'inside', onDeck = P.zone === 'deck', w = arsenal.w(), armed = !!w.mag && !inCar;
  const aiming = P.aiming && !inCar, scoped = aiming && !!w.scope && arsenal.switchT <= 0;
  // ----- view direction -----
  const mouse = locked();
  if (inCar) { carCamYaw += wrapA(P.car.yaw - carCamYaw) * Math.min(1, dt * 3.2); view.idle += dt; if (view.idle > 1.2 || !mouse && !dragging) { view.carOff *= 1 - Math.min(1, dt * 2.5); view.carPitch *= 1 - Math.min(1, dt * 2.5); view.drag *= 1 - Math.min(1, dt * 2.5); view.dragPitch *= 1 - Math.min(1, dt * 2.5); }
    view.yaw = carCamYaw + view.carOff + view.drag; }
  else if (!mouse) { if (aiming) { P.yaw = wrapA(P.yaw + view.drag); camYaw = P.yaw; view.drag = 0; } camYaw += wrapA(P.yaw - camYaw) * Math.min(1, dt * 3.6); if (!dragging && !aiming) { view.drag *= 1 - Math.min(1, dt * 0.8); view.dragPitch *= 1 - Math.min(1, dt * 0.8); }
    view.yaw = camYaw + view.drag; view.pitch = (onDeck ? -0.35 : -0.12) + view.dragPitch; }
  // recoil: most of the kick comes back down by itself
  const rec = P.recoil * Math.min(1, dt * 6); view.pitch -= rec * 0.75; if (!mouse) view.dragPitch -= rec * 0.75; P.recoil -= rec;
  let yaw = view.yaw, pitch = inCar ? -0.17 + view.carPitch + view.dragPitch : view.pitch;
  if (scoped) { const steady = keys.ShiftLeft || keys.ShiftRight ? 0.25 : 1; yaw += Math.sin(P.t * 0.9) * 0.0028 * steady; pitch += Math.sin(P.t * 1.3 + 1) * 0.0022 * steady; }
  _dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); _rt.set(-Math.cos(yaw), 0, Math.sin(yaw));
  // ----- rig: distance, side offset, height, field of view -----
  let dist, side, up, fov;
  if (inCar) { dist = portrait ? 11.5 : 9.5; side = 0; up = 0.6; fov = (portrait ? 72 : 58) + clamp(Math.abs(P.car.v) / 57, 0, 1) * 8 + (P.car.boost ? 6 : 0); }
  else if (scoped) { dist = 0; side = 0; up = 0; fov = w.scope[P.zoom]; }
  else if (aiming) { dist = portrait ? 2.6 : 1.75; side = portrait ? 0.36 : 0.62; up = 0.1; fov = w.fov + (portrait ? 16 : 0); }
  else { dist = inside ? 3.0 : onDeck ? 4.8 : 4.3; side = armed ? 0.42 : 0; up = 0.22; fov = portrait ? 72 : 58; }
  const k = Math.min(1, dt * (scoped ? 30 : 11)); rig.dist += (dist - rig.dist) * k; rig.side += (side - rig.side) * k; rig.up += (up - rig.up) * k; rig.fov += (fov - rig.fov) * Math.min(1, dt * (scoped ? 30 : 9));
  if (inCar) pivot.set(P.car.x, P.car.y + 1.5, P.car.z);
  else { _tmp.set(P.x, P.y + (scoped ? 1.62 : 1.5), P.z); if (!camInit || scoped) pivot.copy(_tmp); else pivot.lerp(_tmp, Math.min(1, dt * 22)); if (P.air) pivot.y = P.y + 1.5; }
  camPos.copy(pivot).addScaledVector(_dir, -rig.dist).addScaledVector(_rt, rig.side); camPos.y += rig.up;
  // keep the camera out of walls and above the ground
  if (rig.dist > 0.3) { _tmp.copy(camPos).sub(pivot); const L = _tmp.length(); _tmp.normalize(); const h = W.raycast(pivot, _tmp, L + 0.3); if (h.kind && h.t < L + 0.3) camPos.copy(pivot).addScaledVector(_tmp, Math.max(0.3, h.t - 0.3)); }
  camInit = true;
  if (camOverride) { const look = camPos.clone().add(_dir); camOverride(camPos, look); camera.position.copy(camPos); camera.lookAt(look); }
  else { camera.position.copy(camPos); camera.lookAt(_tmp.copy(camPos).add(_dir)); }
  if (shake > 0) camera.position.add(_tmp.set((rand() - 0.5) * shake, (rand() - 0.5) * shake, (rand() - 0.5) * shake));
  camera.fov = rig.fov; camera.updateProjectionMatrix(); W.sky.position.copy(camera.position); setListener(camera);
  // ----- player body + gun -----
  player.g.visible = !P.car && !scoped; player.g.position.set(P.x, P.y, P.z); player.g.rotation.y = P.yaw;
  const sp = Math.hypot(P.vx, P.vz), lv = sp > 0.1 ? [(P.vx * -Math.cos(P.yaw) + P.vz * Math.sin(P.yaw)) / sp * -1, (P.vx * Math.sin(P.yaw) + P.vz * Math.cos(P.yaw)) / sp] : [0, 1];
  const showAim = (aiming || P.t - arsenal.lastShot < 0.6) && armed && P.ko <= 0;
  aimPitchNow += ((showAim ? clamp(pitch, -0.9, 0.9) : 0) - aimPitchNow) * Math.min(1, dt * 14);
  if (!P.car) player.animate(dt, { speed: P.ko > 0 || P.bustT > 0 ? 0 : sp, air: P.air, kick: P.kick > 0, punch: P.punch > 0, punchSide: P.punchSide, punchId: P.punchId, hook: P.hook, aim: showAim, shoot: P.t - arsenal.lastShot < 0.12, pitch: aimPitchNow, right: _rt, strafe: [-lv[0], lv[1]],
    gun: armed, talk: P.talkT > 0, wave: true, down: P.ko > 0.6 || P.ko > 0 && P.hp <= 0, getup: P.ko > 0 && P.ko <= 0.6 && P.hp > 0 });
  for (const [id, g] of Object.entries(arsenal.guns)) g.visible = false;
  if (arsenal.gun && armed && !scoped && player.g.visible && arsenal.switchT < 0.15) { arsenal.gun.visible = true;
    let aimAt = null; if (showAim) { const h = arsenal.trace(camPos, _dir, 300, 'player', Math.max(0, _tmp.set(P.x, P.y + 1.4, P.z).sub(camPos).dot(_dir) - 0.3)); aimAt = _aimP.copy(h.p); }
    holdGun(player, arsenal.gun, aimAt, P.yaw); }
  else if (arsenal.gun && scoped) { arsenal.gun.visible = false; holdGun(player, arsenal.gun, _aimP.copy(camPos).addScaledVector(_dir, 50), P.yaw); arsenal.gun.position.copy(camPos).addScaledVector(_dir, 0.35).addScaledVector(_rt, 0.12); arsenal.gun.position.y -= 0.12; arsenal.gun.lookAt(_aimP); arsenal.gun.updateMatrixWorld(true); }
  // ----- lights follow -----
  const fx0 = Math.sin(P.car ? P.car.yaw : P.yaw), fz0 = Math.cos(P.car ? P.car.yaw : P.yaw);
  W.sun.position.set(P.x + W.sunDir.x * 300, P.y + W.sunDir.y * 300 + 40, P.z + W.sunDir.z * 300); W.sun.target.position.set(P.x, P.y, P.z); W.sun.target.updateMatrixWorld();
  if (P.car) { headlight.position.set(P.car.x + fx0 * 2.4, P.car.y + 0.8, P.car.z + fz0 * 2.4); headlight.target.position.set(P.car.x + fx0 * 22, 0, P.car.z + fz0 * 22); headlight.target.updateMatrixWorld(); }
  headlight.visible = NIGHT && !!P.car;
  { const rm = inside ? Object.values(W.rooms).find(q => P.x > q.x0 - 3 && P.x < q.x1 + 3 && P.z > q.z0 - 3 && P.z < q.z1 + 3) || null : null; if (rm !== inRoom) { inRoom = rm; W.lightRoom(rm); } }
  W.sun.visible = !inside; W.hemi.visible = !inside; roomLight.visible = inside; scene.environmentIntensity = inside ? 0.28 : NIGHT ? 0.5 : 0.85; renderer.toneMappingExposure = inside ? 0.95 : NIGHT ? 1.05 : 1.25;
  bloom.strength = inside ? 0.3 : NIGHT ? 0.95 : 0.45; bloom.threshold = inside ? 0.96 : NIGHT ? 0.75 : 0.92;
  scene.fog.density = inside ? 0 : onDeck ? 0.00045 : NIGHT ? 0.0009 : 0.001;
  fx.update(dt, camera, PR);
  // ----- HUD -----
  put('kmh', 'text', inCar ? '' + Math.round(Math.abs(P.car.v) * 3.6) : armed ? '' : Math.abs(P.v) > 5 ? '🏃' : '🚶'); put('unit', 'visibility', inCar ? 'visible' : 'hidden');
  put('nfill', 'width', (P.nitro * 100).toFixed(0) + '%'); put('hp', 'width', clamp(P.hp, 0, 100).toFixed(0) + '%'); put('money', 'text', P.money.toLocaleString('en') + ' AED');
  const stars = P.heat < 0.25 ? 0 : Math.max(1, Math.round(P.heat)), blink = P.evading && Math.sin(P.t * 10) > 0; let sh = ''; for (let i = 0; i < 5; i++) sh += `<b class="${i < stars ? (blink ? 'off' : 'on') : ''}">★</b>`; put('stars', 'html', stars > 0 ? sh : '');
  put('chp', 'width', inCar ? clamp(P.car.C.health, 0, 100).toFixed(0) + '%' : '0%'); put('carhp', 'display', inCar ? 'block' : 'none');
  put('wpn', 'display', P.car ? 'none' : 'block'); put('wpn', 'html', armed ? `${w.name} · ${w.ar}<br><b>${arsenal.reloadT > 0 ? '⟳' : arsenal.ammo[arsenal.slot]}</b><small> / ${w.mag}</small>` : P.car ? '' : `${w.name} · ${w.ar}`);
  // crosshair: the gap shows the real spread
  if (armed && !scoped && P.ko <= 0 && (!REC || HUD)) { put('cross', 'display', 'block'); const s = arsenal.spread(aiming, false, sp, P.air), gap = Math.tan(s) / Math.tan(camera.fov * Math.PI / 360) * innerHeight / 2 + 4;
    const gs = gap.toFixed(0) + 'px'; if (HUDC.gap !== gs) { HUDC.gap = gs; $('cross').style.setProperty('--g', gs); } put('cross', 'className', arsenal.hitT > 0 ? 'hit' : ''); } else put('cross', 'display', 'none');
  put('scope', 'display', scoped && (!REC || HUD) ? 'block' : 'none');
  put('dmg', 'opacity', Math.min(0.85, P.hurtT * 1.8 + (P.hp < 30 ? 0.25 + Math.sin(P.t * 5) * 0.1 : 0)).toFixed(2));
  put('prompt', 'display', P.prompt && !REC ? 'block' : 'none'); if (P.prompt) put('prompt', 'html', `${MOBILE ? '' : (P.prompt[0].startsWith('T') || P.prompt[0].startsWith('E') ? '' : 'E · ')}${P.prompt[0]} <span>${P.prompt[1]}</span>`);
  put('msg', 'opacity', (msgT > 0 ? Math.min(1, msgT * 2) : 0).toFixed(2)); put('fade', 'opacity', (fadeT > 0 ? Math.min(1, (0.5 - Math.abs(fadeT - 0.25)) * 4) : 0).toFixed(2)); put('flash', 'opacity', (flash > 0.1 ? (flash - 0.1) * 4 : 0).toFixed(2));
  let html = ''; const v = _tmp;
  for (const n of npcs) if (n.bubbleT > 0 && n.H.g.visible) { v.set(n.x, n.y + 2.15, n.z).project(camera); if (v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1)
    html += `<div class="bub" style="left:${(v.x * 0.5 + 0.5) * 100}%;top:${(-v.y * 0.5 + 0.5) * 100}%;opacity:${Math.min(1, n.bubbleT).toFixed(2)}">${n.bubble}</div>`; }
  put('bubbles', 'html', html);
  if (frame % 3 === 0 || REC) drawMap(); composer.render();
}
const map = $('map'), mctx = map.getContext('2d');
const HUDC = {}; const put = (id, prop, v) => { const k = id + prop; if (HUDC[k] === v) return; HUDC[k] = v; const el = $(id); if (prop === 'text') el.textContent = v; else if (prop === 'html') el.innerHTML = v; else if (prop === 'className') el.className = v; else el.style[prop] = v; };
function drawMap() {
  const Wd = map.width, c = mctx, sc = Wd / 600, yaw = P.car ? P.car.yaw : view.yaw;
  c.save(); c.clearRect(0, 0, Wd, Wd); c.beginPath(); c.arc(Wd / 2, Wd / 2, Wd / 2, 0, 7); c.clip(); c.fillStyle = 'rgba(40,30,22,.9)'; c.fillRect(0, 0, Wd, Wd);
  if (P.zone === 'outside') { c.translate(Wd / 2, Wd / 2); c.rotate(Math.PI + yaw); c.scale(sc, sc); c.translate(-P.x, -P.z);
    c.fillStyle = '#1f6f86'; c.fillRect(-2000, 968, 4000, 2000); c.fillStyle = '#e7dccb'; c.fillRect(-900, 898, 1800, 40);
    c.fillStyle = '#1d5a78'; c.beginPath(); c.arc(0, 0, LAKE_R, 0, 7); c.fill(); c.strokeStyle = '#d8d2c6'; c.lineWidth = RING_W; c.beginPath(); c.arc(0, 0, RING_R, 0, 7); c.stroke();
    c.fillStyle = '#d8d2c6'; c.fillRect(-BLVD.w / 2, BLVD.z0, BLVD.w, BLVD.z1 - BLVD.z0); c.fillRect(CROSS.x0, -CROSS.w / 2, CROSS.x1 - CROSS.x0, CROSS.w);
    c.fillStyle = '#ffc65c'; c.beginPath(); c.arc(0, 0, 30, 0, 7); c.fill(); c.fillStyle = '#3cc8ff'; c.fillRect(STUNT.x1, -STUNT.bw, STUNT.x2 - STUNT.x1, STUNT.bw * 2);
    c.fillStyle = '#b0215d'; c.fillRect(MALL.x0, MALL.z0, MALL.x1 - MALL.x0, MALL.z1 - MALL.z0);
    for (const car of cars) { c.fillStyle = car.police ? (Math.sin(P.t * 10) > 0 ? '#ff3c3c' : '#3c7bff') : car.ai ? '#ffffff' : '#ffc65c'; c.beginPath(); c.arc(car.x, car.z, car.police ? 6 : 4.5, 0, 7); c.fill(); }
    c.fillStyle = '#3c7bff'; for (const n of npcs) if (n.role === 'police') { c.beginPath(); c.arc(n.x, n.z, 3.5, 0, 7); c.fill(); } }
  c.restore(); c.save(); c.translate(Wd / 2, Wd / 2); c.fillStyle = '#ff2e4c'; c.strokeStyle = '#fff'; c.lineWidth = Wd / 90;
  c.beginPath(); c.moveTo(0, -Wd * 0.07); c.lineTo(Wd * 0.05, Wd * 0.05); c.lineTo(0, Wd * 0.025); c.lineTo(-Wd * 0.05, Wd * 0.05); c.closePath(); c.fill(); c.stroke(); c.restore();
}
function layoutHud() { const k = Math.min(innerWidth, innerHeight) / 1080 * (MOBILE ? 1.3 : 1), ms = Math.round(280 * k);
  map.width = map.height = ms * 2; map.style.width = map.style.height = ms + 'px'; $('kmh').style.fontSize = Math.round(130 * k) + 'px'; $('unit').style.fontSize = Math.round(36 * k) + 'px';
  $('bars').style.width = Math.round(260 * k) + 'px'; $('logo').style.fontSize = Math.round(40 * k) + 'px'; $('money').style.fontSize = Math.round(40 * k) + 'px'; $('stars').style.fontSize = Math.round(44 * k) + 'px'; $('wpn').style.fontSize = Math.round(26 * k) + 'px';
  $('stars').style.top = `calc(3% + ${ms + 14}px)`;
  if (REC) { $('help').style.display = 'none'; } }
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(PR); composer.setPixelRatio(PR); renderer.setSize(w, h, false); composer.setSize(w, h); bloom.setSize(w / 2, h / 2); camera.aspect = w / h; camera.updateProjectionMatrix(); layoutHud(); }
addEventListener('resize', resize); resize(); applyTime();
// compile every material once now so the first shot or hit does not stall the game
{ const o = new THREE.Vector3(0, -50, 0); fx.crater('dirt', o, 0.4); fx.decal('glass', o, new THREE.Vector3(0, 1, 0), 0.3); fx.decal('metal', o, new THREE.Vector3(0, 1, 0), 0.3); fx.decal('concrete', o, new THREE.Vector3(0, 1, 0), 0.3); fx.decal('bark', o, new THREE.Vector3(0, 1, 0), 0.3); fx.decal('road', o, new THREE.Vector3(0, 1, 0), 0.3); fx.decal('deck', o, new THREE.Vector3(0, 1, 0), 0.3);
  splat(0, -50, 0, 0, 1, 1); fx.tracer(o, new THREE.Vector3(1, -50, 1)); fx.muzzle(o, new THREE.Vector3(0, 0, 1)); for (const g of Object.values(arsenal.guns)) g.visible = true;
  render(0.016); renderer.compile(scene, camera); for (const g of Object.values(arsenal.guns)) g.visible = false;
  for (const d of fx.decals.splice(0)) d.parent && d.parent.remove(d); for (const s of SPLAT) scene.remove(s.d); SPLAT.length = 0; }

// ---------- phone buttons ----------
if (MOBILE && !REC) { $('touch').style.display = 'block'; $('help').style.display = 'none';
  const hold = (id, code) => { const el = $(id); const on = e => { e.preventDefault(); e.stopPropagation(); keys[code] = true; el.classList.add('on'); startAudio(); }, off = e => { e.preventDefault(); keys[code] = false; el.classList.remove('on'); };
    el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off); };
  hold('bl', 'ArrowLeft'); hold('br', 'ArrowRight'); hold('bu', 'ArrowUp'); hold('bd', 'ArrowDown'); hold('bn', 'ShiftLeft'); hold('bs', 'KeyJ');
  for (const [id, ev] of [['be', 'action'], ['bt', 'night'], ['bj', 'jump'], ['bh', 'hit'], ['bk', 'talk'], ['bg', 'weapon'], ['bs', 'shoot'], ['ba', 'aimtoggle'], ['bp', 'punch']]) $(id).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); edge[ev] = true; startAudio(); }); }

// ---------- API for recording + tests ----------
window.GAME = {
  P, cars, npcs, starter, view, arsenal, police, W, camera, fx, addCar, renderer,
  player, playerChest: () => ({ cur: player.cur, up: player.curUp, q: player.B.chest.quaternion.toArray().map(v => +v.toFixed(2)), acts: player.mixer._actions.filter(a => a.isRunning() && a.getEffectiveWeight() > 0.01).map(a => a.getClip().name + ':' + a.getEffectiveWeight().toFixed(2)) }),
  reset(o = {}) { if (o.night !== undefined && o.night !== NIGHT) { NIGHT = o.night; applyTime(); } if (o.player) Object.assign(P, o.player); camInit = false; camYaw = P.car ? P.car.yaw : P.yaw; carCamYaw = camYaw; view.yaw = P.yaw; },
  enter(car) { enterCar(car || starter); camInit = false; },
  step(I, dt = 1 / 30, cam) { update(I || {}, dt); render(dt, cam ? (p, l) => { p.set(cam.p[0], cam.p[1], cam.p[2]); l.set(cam.l[0], cam.l[1], cam.l[2]); } : null); return P; },
};
if (!REC) { const st = $('start'); const go = e => { st.style.display = 'none'; startAudio(); if (!MOBILE) lockMouse(); };
  st.addEventListener('pointerdown', go); addEventListener('keydown', e => { if (st.style.display !== 'none') go(e); });
  // resolution follows the speed of the computer: lower when frames get slow, back up when there is room
  let last = performance.now(), acc = 0, cnt = 0, since = 0;
  const loop = now => { const ms = now - last, dt = Math.min(0.05, ms / 1000); last = now; update(readInput(), dt); render(dt);
    if (st.style.display === 'none' && !document.hidden) { acc += ms; cnt++; since += ms; if (since > 2000) { const avg = acc / cnt; acc = cnt = since = 0;
      if (avg > 21 && PR > 0.7) { PR = Math.max(0.7, PR - 0.15); resize(); } else if (avg < 13.5 && PR < PR_MAX) { PR = Math.min(PR_MAX, PR + 0.1); resize(); } } }
    requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
else $('start').style.display = 'none';
window.GAME.ready = true;
