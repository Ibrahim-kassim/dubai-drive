// Cars: real-looking low-poly models (CC-BY 3.0, Poly Pizza; credits in README), any of them can be driven;
// they dent where they are hit, lose parts, crack their glass, smoke, burn and blow up.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rand, pick, clamp } from './config.js';

// handling per kind (the size comes from the model)
export const TYPES = {
  muscle: { name: 'Muscle', top: 50, acc: 24, grip: 1.35 },
  super: { name: 'Super', top: 58, acc: 30, grip: 1.55 },
  sedan: { name: 'Sedan', top: 42, acc: 17, grip: 1.15 },
  suv: { name: 'SUV', top: 44, acc: 19, grip: 1.05 },
  taxi: { name: 'Taxi', top: 42, acc: 17, grip: 1.15 },
  police: { name: 'Police', top: 46, acc: 20, grip: 1.25 },
};
// which way each model faces, its real length, and which of its materials are paint, glass and lights
const MODELS = {
  camaro: { type: 'muscle', name: 'Muscle', rot: -Math.PI / 2, L: 4.8, paint: ['mat8'], glass: ['mat17'], head: ['mat21'], colors: ['#c8102e', '#f2b705', '#1c1d21', '#2457a6', '#e8e8e8'] },
  challenger: { type: 'muscle', name: 'Muscle', rot: 0, L: 5.0, paint: ['Body'], glass: ['Windows.002'], head: ['Headlights', 'Long Headlights'], tail: ['Tailights.002', 'Brakelights'], colors: ['#5b0f14', '#1c1d21', '#f2b705', '#e8e8e8', '#2457a6'] },
  f40: { type: 'super', name: 'Super', rot: 0, L: 4.36, paint: ['bodywork'], glass: ['glass'], head: ['front_lights'], tail: ['back_lights_2'], colors: ['#d7263d', '#f5c400', '#f4f4f6', '#1d1f24'] },
  gtr: { type: 'super', name: 'Sport', rot: 0, L: 4.65, paint: ['chasis', 'chasis_NONE'], glass: ['glass'], head: ['light'], tail: ['redlight'], colors: ['#1f4fbf', '#e8e8e8', '#1d1f24', '#8a929c', '#f5c400'] },
  ae86: { type: 'sedan', name: 'Coupe', rot: 0, L: 4.2, tex: true },
  sedan: { type: 'sedan', name: 'Sedan', rot: Math.PI, L: 4.6, paint: ['Material.001'], glass: ['Material.006'], colors: ['#e9ecef', '#9aa3ad', '#2f3d52', '#7a1f2b', '#c8102e', '#f2f2f2'] },
  rolls: { type: 'sedan', name: 'Luxury', rot: 0, L: 5.4, paint: ['car'], glass: ['glass'], head: ['light'], tail: ['rearlight'], colors: ['#1d1f24', '#e9ecef', '#3a3f47', '#5b1a24'] },
  hilux: { type: 'suv', name: 'Pickup', rot: Math.PI, L: 5.1, paint: ['M_0042_Sienna'], colors: ['#e9ecef', '#9aa3ad', '#2f3d52', '#b8892c', '#f2f2f2'] },
  rangerover: { type: 'suv', name: 'SUV', rot: 0, L: 4.45, tex: true, glass: ['Glass'] },
  taxi: { type: 'taxi', name: 'Taxi', rot: 0, L: 4.8, tex: true },
  police: { type: 'police', name: 'Police', rot: 0, L: 4.9, tex: true },
};
const BY_TYPE = {}; for (const [k, m] of Object.entries(MODELS)) (BY_TYPE[m.type] ||= []).push(k);
const WHEEL = /wheel|^tire\d|^circle|^mesh[2-5]_model/i, PART = /hood|mirror|bag|spare|pipes/i;
const TPL = {};

const smokeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const burnt = new THREE.Color('#1b1a19');

// ---------- loading: each model becomes a few merged meshes (paint, glass, lights, trim, texture) + 4 wheels + loose parts ----------
function bake(list, withColor) { // list of [geometry in car space, material]
  const gs = list.map(([g, m]) => { const n = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k);
    if (!n.attributes.normal) n.computeVertexNormals(); if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
    if (withColor) { const c = m.color || new THREE.Color(1, 1, 1), a = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } n.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
    return n; });
  return gs.length === 1 ? gs[0] : mergeGeometries(gs, false);
}
export async function loadCars(onProgress) {
  const L = new GLTFLoader(), names = Object.keys(MODELS); let done = 0;
  await Promise.all(names.map(async name => {
    const M = MODELS[name], gltf = await L.loadAsync(`./assets/cars/${name}.glb`), root = new THREE.Group(); root.add(gltf.scene);
    // face +Z, real length, centred, wheels on the ground
    gltf.scene.rotation.y = M.rot; root.updateMatrixWorld(true); let b = new THREE.Box3().setFromObject(root), sz = b.getSize(new THREE.Vector3());
    gltf.scene.scale.multiplyScalar(M.L / sz.z); root.updateMatrixWorld(true); b = new THREE.Box3().setFromObject(root); const c = b.getCenter(new THREE.Vector3());
    root.position.set(-c.x, -b.min.y, -c.z); root.updateMatrixWorld(true); b.setFromObject(root); sz = b.getSize(new THREE.Vector3());
    const groups = { paint: [], glass: [], head: [], tail: [], trim: [], tex: [] }, wheels = new Map(), parts = new Map();
    const kindOf = m => (M.paint || []).includes(m.name) ? 'paint' : (M.glass || []).includes(m.name) ? 'glass' : (M.head || []).includes(m.name) ? 'head' : (M.tail || []).includes(m.name) ? 'tail' : m.map ? 'tex' : 'trim';
    root.traverse(o => { if (!o.isMesh) return; let w = null, p = null; for (let a = o; a && a !== root; a = a.parent) { if (WHEEL.test(a.name) && !/spare/i.test(a.name)) w = a; if (PART.test(a.name)) p = a; }
      const mats = Array.isArray(o.material) ? o.material : [o.material], g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      if (w) { (wheels.get(w) || wheels.set(w, []).get(w)).push([g, mats[0]]); return; }
      if (p) { (parts.get(p) || parts.set(p, []).get(p)).push([g, mats[0]]); return; }
      groups[kindOf(mats[0])].push([g, mats[0]]); });
    const tpl = { M, L: sz.z, W: sz.x, H: sz.y, body: [], wheels: [], parts: [], texMat: null };
    for (const [k, list] of Object.entries(groups)) { if (!list.length) continue;
      if (k === 'tex') { const byMat = new Map(); for (const [g, m] of list) (byMat.get(m) || byMat.set(m, []).get(m)).push([g, m]); for (const [m, l] of byMat) tpl.body.push({ kind: 'tex', geo: bake(l, false), mat: m }); }
      else tpl.body.push({ kind: k, geo: bake(list, k === 'trim'), mat: list[0][1] }); }
    for (const list of wheels.values()) { const tex = list.filter(([g, m]) => m.map), plain = list.filter(([g, m]) => !m.map); const geo = plain.length ? bake(plain, true) : null, tgeo = tex.length ? bake(tex, false) : null;
      const bb = new THREE.Box3(); for (const g of [geo, tgeo]) if (g) { g.computeBoundingBox(); bb.union(g.boundingBox); } const ctr = bb.getCenter(new THREE.Vector3());
      for (const g of [geo, tgeo]) if (g) g.translate(-ctr.x, -ctr.y, -ctr.z); tpl.wheels.push({ ctr, r: (bb.max.y - bb.min.y) / 2, geo, tgeo, tmat: tex.length ? tex[0][1] : null }); }
    tpl.wheels.sort((a, b) => b.ctr.z - a.ctr.z);      // front wheels first
    for (const list of parts.values()) { const kinds = list.map(([g, m]) => kindOf(m)), geo = bake(list, true); geo.computeBoundingBox(); const ctr = geo.boundingBox.getCenter(new THREE.Vector3()); geo.translate(-ctr.x, -ctr.y, -ctr.z);
      tpl.parts.push({ geo, ctr, paint: kinds.includes('paint'), tex: list[0][1].map ? list[0][1] : null }); }
    tpl.wr = tpl.wheels.length ? tpl.wheels.reduce((s, w) => s + w.r, 0) / tpl.wheels.length : 0.34;
    tpl.roofY = sz.y; TPL[name] = tpl; onProgress && onProgress(++done / names.length);
  }));
}

// ---------- lights on at night ----------
const LIGHTS = []; let NIGHT = false;
export function setCarNight(on) { NIGHT = on; for (const l of LIGHTS) if (!l.broken) l.mat.emissiveIntensity = on ? l.night : l.day; }

// ---------- making a car ----------
const trimMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 });
export function makeCar(scene, typeName, color) {
  let [type, model] = typeName.split(':'); if (!model) model = pick(BY_TYPE[type]); const tpl = TPL[model], M = tpl.M;
  const T = Object.assign({}, TYPES[type], { L: tpl.L, W: tpl.W, wr: [tpl.wr, tpl.wr] });
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const paintCol = new THREE.Color(color || (M.colors ? pick(M.colors) : '#ffffff'));
  const paint = new THREE.MeshPhysicalMaterial({ color: paintCol, metalness: 0.55, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.06 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#0e141b', metalness: 0.85, roughness: 0.06, clearcoat: 1, transparent: false });
  const head = new THREE.MeshStandardMaterial({ color: '#f4f2ea', emissive: new THREE.Color(1, 0.96, 0.85), emissiveIntensity: 0.15, roughness: 0.2 });
  const tail = new THREE.MeshStandardMaterial({ color: '#7a0a0a', emissive: new THREE.Color(1, 0.08, 0.05), emissiveIntensity: 0.25, roughness: 0.3 });
  const trim = trimMat.clone(); const texMats = new Map();
  const texMat = m => texMats.get(m) || texMats.set(m, new THREE.MeshStandardMaterial({ map: m.map, roughness: 0.42, metalness: 0.3, envMapIntensity: 0.9 })).get(m);
  const matFor = (kind, m) => kind === 'paint' ? paint : kind === 'glass' ? glass : kind === 'head' ? head : kind === 'tail' ? tail : kind === 'tex' ? texMat(m) : trim;
  const dent = [];
  for (const p of tpl.body) { const mesh = new THREE.Mesh(p.geo.clone(), matFor(p.kind, p.mat)); mesh.castShadow = p.kind !== 'glass'; mesh.receiveShadow = p.kind === 'paint' || p.kind === 'tex'; body.add(mesh); if (p.kind !== 'head' && p.kind !== 'tail') dent.push(mesh); }
  const parts = tpl.parts.map(p => { const mesh = new THREE.Mesh(p.geo.clone(), p.tex ? texMat(p.tex) : p.paint ? paint : trim); mesh.position.copy(p.ctr); mesh.castShadow = true; body.add(mesh); dent.push(mesh); return mesh; });
  const wheels = tpl.wheels.map(w => { const piv = new THREE.Group(); piv.position.copy(w.ctr); piv.rotation.order = 'YXZ';
    if (w.geo) { const m = new THREE.Mesh(w.geo, trim); m.castShadow = true; piv.add(m); } if (w.tgeo) { const m = new THREE.Mesh(w.tgeo, texMat(w.tmat)); m.castShadow = true; piv.add(m); } g.add(piv); return piv; });
  const lights = [{ mat: head, day: 0.15, night: 2.2, front: true }, { mat: tail, day: 0.25, night: 1.6, front: false }]; for (const l of lights) { LIGHTS.push(l); l.mat.emissiveIntensity = NIGHT ? l.night : l.day; }
  const front = tpl.L / 2;
  const puffs = []; for (let k = 0; k < 10; k++) { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: '#777', transparent: true, opacity: 0, depthWrite: false })); p.position.set(0, 1.2, front - 0.8); body.add(p); puffs.push({ s: p, t: k / 10 }); }
  const fire = new THREE.PointLight('#ff7a2a', 0, 9, 2); fire.position.set(0, 1.4, front - 0.8); body.add(fire);
  scene.add(g);
  return { g, body, wheels, parts, dent, paint, glass, trim, lights, puffs, fire, type, model, name: M.name, T, roofY: tpl.roofY, paintColor: paintCol, health: 100, dead: false, deadT: 0, dmgFront: 0, dmgBack: 0, scene };
}

// ---------- damage: push the body in around the hit, crack glass, break lights, knock parts off ----------
const DEBRIS = [];
export function damageCar(C, lx, lz, power) {
  if (C.dead) return;
  C.health -= power * 38;
  const R = 1.1, depth = 0.3 * clamp(power, 0, 1.2), T = C.T;
  const dirx = -Math.sign(lx) * (Math.abs(lx) > T.W * 0.38 ? 1 : 0), dirz = -Math.sign(lz) * (Math.abs(lz) > T.L * 0.33 ? 1 : 0.2);
  if (depth > 0.004) for (const mesh of C.dent) { const pos = mesh.geometry.attributes.position, a = pos.array, ox = mesh.position.x, oy = mesh.position.y, oz = mesh.position.z; let moved = false;
    for (let i = 0; i < a.length; i += 3) { const x = a[i] + ox, z = a[i + 2] + oz, dx = x - lx, dz = z - lz, d2 = dx * dx + dz * dz; if (d2 < R * R) { const f = (1 - Math.sqrt(d2) / R) ** 2 * depth;
      a[i] += dirx * f; a[i + 2] += dirz * f; if (a[i + 1] + oy > 0.65) a[i + 1] -= f * 0.35; moved = true; } }
    if (moved) { pos.needsUpdate = true; mesh.geometry.computeVertexNormals(); } }
  if (lz > T.L * 0.3) { C.dmgFront += power; if (C.dmgFront > 0.6) breakLight(C, true); }
  if (lz < -T.L * 0.3) { C.dmgBack += power; if (C.dmgBack > 0.6) breakLight(C, false); }
  if (C.health < 55 && !C.cracked) { C.cracked = true; C.glass.roughness = 0.55; C.glass.color.set('#3c4855'); C.glass.metalness = 0.4; }
  // a hard hit near a loose part (hood, mirror, roof bag, spare wheel…) knocks it off
  if (power > 0.3) for (const p of C.parts) { if (p.parent !== C.body) continue; const d = Math.hypot(p.position.x - lx, p.position.z - lz); if (d < 1.8 && rand() < 0.35 + power * 0.4) { detach(C, p, lx, lz, power); break; } }
}
function breakLight(C, front) { const l = C.lights.find(q => q.front === front); if (l && !l.broken) { l.broken = true; l.mat.emissiveIntensity = 0; l.mat.color.multiplyScalar(0.35); } }
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
function detach(C, p, lx, lz, power) {
  p.updateMatrixWorld(true); p.matrixWorld.decompose(_v, _q, _s); C.body.remove(p); C.scene.add(p); p.position.copy(_v); p.quaternion.copy(_q);
  const c = Math.cos(C.g.rotation.y), s = Math.sin(C.g.rotation.y), ox = p.userData.ox = (lx >= 0 ? 1 : -1), dx = ox * c * 0.6 + (lz > 0 ? 1 : -1) * s, dz = -ox * s * 0.6 + (lz > 0 ? 1 : -1) * c;
  DEBRIS.push({ m: p, v: new THREE.Vector3(dx * (2 + power * 5), 2.5 + power * 4, dz * (2 + power * 5)), w: new THREE.Vector3(rand() * 8 - 4, rand() * 8 - 4, rand() * 8 - 4), rest: false });
  C.dent.splice(C.dent.indexOf(p), 1);
  if (DEBRIS.length > 40) { const o = DEBRIS.shift(); o.m.parent && o.m.parent.remove(o.m); }
}
export function updateDebris(dt, floorAt) {
  for (const d of DEBRIS) { if (d.rest) continue; d.v.y -= 15 * dt; d.m.position.addScaledVector(d.v, dt); d.m.rotation.x += d.w.x * dt; d.m.rotation.y += d.w.y * dt; d.m.rotation.z += d.w.z * dt;
    const f = floorAt(d.m.position.x, d.m.position.z, d.m.position.y) + 0.06; if (d.m.position.y < f) { d.m.position.y = f; if (d.v.y < -1.5) { d.v.y *= -0.3; d.v.x *= 0.6; d.v.z *= 0.6; d.w.multiplyScalar(0.5); } else { d.rest = true; } } }
}
export function updateCarFx(C, dt, t) {
  const h = Math.max(0, C.health), smoke = C.dead ? 1 : clamp((60 - h) / 50, 0, 1), fire = C.dead ? clamp(1 - C.deadT / 12, 0, 1) : clamp((18 - h) / 18, 0, 1);
  if (smoke <= 0 && fire <= 0 && !C.smoking) return; C.smoking = smoke > 0 || fire > 0;
  for (const p of C.puffs) { p.t += dt * (0.5 + fire * 0.6); if (p.t > 1) p.t -= 1;
    p.s.position.set(Math.sin(p.t * 13 + p.s.id) * 0.25, 1.1 + p.t * (2 + fire * 2), C.T.L / 2 - 0.9 - p.t * 0.6); p.s.scale.setScalar(0.5 + p.t * (1.6 + fire));
    p.s.material.opacity = smoke * (1 - p.t) * 0.55; p.s.material.color.set(fire > 0.2 && p.t < 0.3 ? '#ff8a3a' : smoke > 0.6 ? '#2e2e2e' : '#8a8a8a'); }
  C.fire.intensity = fire * (18 + Math.sin(t * 20) * 6);
}
export function wreck(C) {
  C.dead = true; C.health = 0; C.deadT = 0; C.smoking = true;
  for (const l of C.lights) { l.broken = true; l.mat.emissiveIntensity = 0; }
  C.paint.color.copy(burnt); C.paint.clearcoat = 0; C.paint.roughness = 1; C.paint.metalness = 0.2; C.glass.color.set('#0c0c0c'); C.glass.roughness = 1; C.trim.color.set('#2a2826');
  C.body.traverse(o => { if (o.isMesh && o.material.map) { o.material.color.set('#2a2624'); o.material.roughness = 1; } });
  for (const p of C.parts.slice()) if (p.parent === C.body && rand() < 0.8) detach(C, p, (rand() - 0.5) * 2, (rand() - 0.5) * 4, 1);
}
export function randomType() { const r = rand(); return r < 0.3 ? 'sedan' : r < 0.5 ? 'suv' : r < 0.66 ? 'taxi' : r < 0.84 ? 'muscle' : 'super'; }
