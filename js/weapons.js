// Weapons: CC0 gun models (Quaternius), firing along the crosshair, spread/recoil, reloads, and what bullets do to the world.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { sfx } from './fx.js';

export const WEAPONS = [
  { id: 'fists', name: 'Fists', ar: 'إيدين' },
  { id: 'pistol', name: 'Pistol', ar: 'مسدس', len: 0.24, grip: [0.18, 0.25], muz: 0.72, rpm: 380, auto: false, mag: 12, reload: 1.25, aim: 0.005, hip: 0.024, move: 0.02, recoil: 0.035, bloom: 0.012, fov: 44, snd: 'shot_pistol', vol: 0.9, rate: 1, power: 4, car: 0.07, hole: 0.09, crater: 0.42, tr: 0.022 },
  { id: 'smg', name: 'SMG', ar: 'رشاش', len: 0.5, grip: [0.36, 0.3], muz: 0.74, rpm: 820, auto: true, mag: 32, reload: 1.6, aim: 0.011, hip: 0.03, move: 0.025, recoil: 0.014, bloom: 0.006, fov: 44, snd: 'shot_pistol', vol: 0.72, rate: 1.18, power: 3.2, car: 0.05, hole: 0.08, crater: 0.38, tr: 0.022 },
  { id: 'rifle', name: 'Rifle', ar: 'بندقية', len: 0.92, grip: [0.4, 0.3], muz: 0.7, rpm: 640, auto: true, mag: 30, reload: 1.9, aim: 0.0035, hip: 0.028, move: 0.03, recoil: 0.022, bloom: 0.007, fov: 36, snd: 'shot_rifle', vol: 0.85, rate: 1.05, power: 5, car: 0.09, hole: 0.11, crater: 0.5, tr: 0.03, trail: 0.45 },
  { id: 'shotgun', name: 'Shotgun', ar: 'شوتغن', len: 0.98, grip: [0.34, 0.28], muz: 0.72, rpm: 75, auto: false, mag: 6, reload: 2.4, aim: 0.05, hip: 0.065, move: 0.02, recoil: 0.075, bloom: 0, fov: 46, snd: 'shot_heavy', vol: 1, rate: 0.95, power: 2.6, pellets: 9, car: 0.04, hole: 0.07, crater: 0.36, tr: 0.02 },
  { id: 'sniper', name: 'Sniper', ar: 'قنّاصة', len: 1.16, grip: [0.42, 0.3], muz: 0.68, rpm: 42, auto: false, mag: 5, reload: 2.5, aim: 0.0003, hip: 0.07, move: 0.06, recoil: 0.085, bloom: 0, fov: 14, scope: [14, 5.5], snd: 'shot_rifle', vol: 1.15, rate: 0.82, power: 12, car: 0.34, hole: 0.2, crater: 0.85, tr: 0.04, trail: 1.6 },
];
const MODEL = {};

export async function loadGuns() {
  const L = new GLTFLoader();
  await Promise.all(WEAPONS.filter(w => w.len).map(async w => {
    const g = await L.loadAsync(`./assets/guns/${w.id}.glb`), m = g.scene; m.rotation.y = -Math.PI / 2; m.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(m), size = b.getSize(new THREE.Vector3()), k = w.len / size.z; m.scale.setScalar(k); m.updateMatrixWorld(true); b.setFromObject(m); b.getSize(size);
    // put the grip at the origin; the barrel points along +Z
    const grip = new THREE.Vector3(0, b.min.y + size.y * w.grip[1], b.min.z + size.z * w.grip[0]); m.position.sub(grip);
    m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.material = o.material.clone(); o.material.roughness = Math.min(o.material.roughness ?? 0.5, 0.45); o.material.metalness = Math.max(o.material.metalness ?? 0, 0.55); o.material.envMapIntensity = 1.2; } });
    const holder = new THREE.Group(); holder.add(m);
    MODEL[w.id] = { holder, muzzle: new THREE.Vector3(0, b.min.y + size.y * w.muz - grip.y, b.max.z - grip.z), eject: new THREE.Vector3(0.02, b.min.y + size.y * 0.8 - grip.y, (b.min.z + size.z * (w.grip[0] + 0.15)) - grip.z) };
  }));
}
export function makeGun(id) { const M = MODEL[id]; if (!M) return null; const g = M.holder.clone(true); g.userData.muzzle = M.muzzle; g.userData.eject = M.eject; g.userData.id = id; return g; }

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _t = new THREE.Vector3();
// put a gun in a person's right hand, pointing at a point (aiming) or along the forearm (lowered)
export function holdGun(person, gun, aimAt, bodyYaw) {
  const B = person.B; if (!B.handR) return; B.handR.getWorldPosition(_a);
  if (aimAt) _b.copy(aimAt).sub(_a).normalize();
  else { B.armR.getWorldPosition(_c); _b.copy(_a).sub(_c).normalize(); _t.set(Math.sin(bodyYaw), -0.55, Math.cos(bodyYaw)).normalize(); _b.lerp(_t, 0.55).normalize(); }
  gun.position.copy(_a).addScaledVector(_b, 0.02); _c.copy(gun.position).add(_b); gun.up.copy(_up); gun.lookAt(_c); gun.updateMatrixWorld(true);
}
export const muzzleOf = (gun, out = new THREE.Vector3()) => out.copy(gun.userData.muzzle).applyMatrix4(gun.matrixWorld);

// ------------------------------------------------------------------
export function makeArsenal(G) {
  const { scene, W, fx } = G;
  const A = { slot: 0, ammo: WEAPONS.map(w => w.mag || 0), cool: 0, reloadT: 0, switchT: 0, bloom: 0, lastShot: -9, gun: null, guns: {}, hitT: 0 };
  for (const w of WEAPONS) if (w.len) { const g = makeGun(w.id); g.visible = false; scene.add(g); A.guns[w.id] = g; }
  A.w = () => WEAPONS[A.slot];
  A.select = (i) => { i = (i + WEAPONS.length) % WEAPONS.length; if (i === A.slot) return; A.slot = i; A.switchT = 0.3; A.reloadT = 0; for (const g of Object.values(A.guns)) g.visible = false; A.gun = A.guns[WEAPONS[i].id] || null; sfx('dry', { vol: 0.25, rate: 0.7 }); };
  A.reload = () => { const w = A.w(); if (!w.mag || A.reloadT > 0 || A.ammo[A.slot] === w.mag) return; A.reloadT = w.reload; sfx('reload', { vol: 0.5, rate: 1.9 / w.reload * 0.9 }); };
  // the current spread (radians, half-angle) from aim, movement, air and recent shots
  A.spread = (aiming, scoped, speed, air) => { const w = A.w(); if (!w.mag) return 0; let s = scoped ? w.aim : aiming ? (w.scope ? w.hip * 0.6 : w.aim) : w.hip;
    return s + Math.min(1, speed / 6) * w.move + (air ? 0.05 : 0) + A.bloom; };

  // ---- one ray through the world, the cars and the people ----
  const box = {};
  function rayCar(o, d, car, tMax) { const c = Math.cos(car.yaw), s = Math.sin(car.yaw), T = car.C.T;
    const ox = o.x - car.x, oz = o.z - car.z, lo = [ox * c - oz * s, o.y - car.y, ox * s + oz * c], ld = [d.x * c - d.z * s, d.y, d.x * s + d.z * c];
    let tn = 0, tf = tMax, ax = -1, sg = 0; const top = Math.min(car.C.roofY || 1.42, 2.1), lim = [[-T.W / 2, T.W / 2], [0.25, top], [-T.L / 2, T.L / 2]];
    for (let k = 0; k < 3; k++) { if (Math.abs(ld[k]) < 1e-9) { if (lo[k] < lim[k][0] || lo[k] > lim[k][1]) return null; continue; }
      let t1 = (lim[k][0] - lo[k]) / ld[k], t2 = (lim[k][1] - lo[k]) / ld[k], si = -1; if (t1 > t2) { [t1, t2] = [t2, t1]; si = 1; } if (t1 > tn) { tn = t1; ax = k; sg = si; } if (t2 < tf) tf = t2; if (tn > tf) return null; }
    if (ax < 0) return null; const ly = lo[1] + ld[1] * tn, lz = lo[2] + ld[2] * tn; const ln = [ax === 0 ? sg : 0, ax === 1 ? sg : 0, ax === 2 ? sg : 0];
    return { t: tn, n: new THREE.Vector3(ln[0] * c + ln[2] * s, ln[1], -ln[0] * s + ln[2] * c), glass: ly > top * 0.66 && Math.abs(lz) < T.L * 0.3, local: [lo[0] + ld[0] * tn, lz] }; }
  function rayPerson(o, d, x, y, z, r, h, tMax) { const ox = o.x - x, oz = o.z - z, a = d.x * d.x + d.z * d.z; if (a < 1e-9) return -1; const b = 2 * (ox * d.x + oz * d.z), cc = ox * ox + oz * oz - r * r, D = b * b - 4 * a * cc; if (D < 0) return -1;
    const t = (-b - Math.sqrt(D)) / (2 * a); if (t < 0 || t > tMax) return -1; const yy = o.y + d.y * t; return yy >= y && yy <= y + h ? t : -1; }
  A.trace = (o, d, tMax = 420, skip = null, tMin = 0) => {
    const o2 = _t.copy(o).addScaledVector(d, tMin), hit = W.raycast(o2, d, tMax - tMin); hit.t += tMin; hit.car = null; hit.npc = null; hit.player = false;
    for (const car of G.cars) { if (car === skip || !car.C.g.visible && Math.hypot(car.x - o.x, car.z - o.z) > 60) continue; if (Math.abs(car.x - o.x) > hit.t + 4 || Math.abs(car.z - o.z) > hit.t + 4) continue;
      const r = rayCar(o2, d, car, hit.t - tMin); if (r) { hit.t = r.t + tMin; hit.kind = r.glass ? 'carglass' : 'car'; hit.n.copy(r.n); hit.car = car; hit.local = r.local; } }
    for (const n of G.npcs) { if (n === skip || n.state === 'down' || n.state === 'getup' || n.state === 'dead' || Math.abs(n.x - o.x) > hit.t + 2 || Math.abs(n.z - o.z) > hit.t + 2) continue;
      const t = rayPerson(o2, d, n.x, n.y, n.z, 0.3, (n.H.height || 1.75) * (n.state === 'sit' ? 0.72 : 1), hit.t - tMin); if (t >= 0) { hit.t = t + tMin; hit.kind = 'body'; hit.npc = n; hit.car = null; hit.n.set(-d.x, 0, -d.z).normalize(); } }
    if (skip !== 'player' && !G.P.car && G.P.ko <= 0) { const t = rayPerson(o2, d, G.P.x, G.P.y, G.P.z, 0.32, 1.78, hit.t - tMin); if (t >= 0) { hit.t = t + tMin; hit.kind = 'body'; hit.player = true; hit.npc = null; hit.car = null; } }
    hit.p = new THREE.Vector3().copy(o).addScaledVector(d, hit.t); return hit; };

  // ---- what a bullet does where it lands ----
  const DUST = { dirt: [0.72, 0.58, 0.42], pave: [0.76, 0.72, 0.66], road: [0.48, 0.48, 0.5], deck: [0.8, 0.78, 0.74], tile: [0.85, 0.82, 0.78], concrete: [0.78, 0.75, 0.7], wall: [0.82, 0.78, 0.72] };
  A.impact = (hit, d, w, by) => {
    const p = hit.p, k = hit.kind, B = fx.B, pw = w.power, big = Math.min(2, pw / 5);
    if (!k) return;
    if (k === 'dirt' || k === 'pave' || k === 'road' || k === 'deck') { fx.crater(k === 'dirt' ? 'dirt' : k === 'deck' ? 'deck' : 'road', p, w.crater * (k === 'dirt' ? 1.15 : 0.8)); B.dust(p, 4 + big * 5, DUST[k], 0.22 + big * 0.12); B.chunks(p, 5 + big * 6, DUST[k].map(c => c * 0.7), 2.5, 0.035);
      sfx('hit_dirt', { pos: p, vol: 0.45, ref: 6, rate: k === 'dirt' ? 1.1 : 1.6, vary: 0.25 }); }
    else if (k === 'tile') { fx.decal('concrete', p, hit.n, w.hole * 1.6); B.dust(p, 4, DUST.tile, 0.16); B.chunks(p, 5, [0.8, 0.78, 0.74], 2, 0.025); sfx('hit_dirt', { pos: p, vol: 0.4, ref: 6, rate: 1.8 }); }
    else if (k === 'water') { B.splash(p, 10 + big * 10); sfx('splash', { pos: p, vol: 0.45, ref: 7, rate: 1.4 }); }
    else if (k === 'glass' || k === 'carglass') { fx.decal('glass', p, hit.n, w.hole * 3.2, hit.car ? hit.car.C.body : null); B.shards(p, 6 + big * 6, hit.n); sfx('hit_glass', { pos: p, vol: 0.25, ref: 8, rate: 1.5, vary: 0.2 }); }
    else if (k === 'concrete' || k === 'wall') { fx.decal('concrete', p, hit.n, w.hole * 1.7); B.dust(p, 5 + big * 3, DUST.concrete, 0.18); B.chunks(p, 6, [0.75, 0.72, 0.68], 2.2, 0.03); B.sparks(p, 2, hit.n); sfx('hit_dirt', { pos: p, vol: 0.4, ref: 6, rate: 1.9 }); }
    else if (k === 'metal' || k === 'lamp' || k === 'car') { fx.decal('metal', p, hit.n, w.hole * 1.2, hit.car ? hit.car.C.body : null); B.sparks(p, 9 + big * 6, hit.n); sfx('hit_metal', { pos: p, vol: 0.32, ref: 7, rate: 1.4 + Math.random() * 0.4, vary: 0.2 }); }
    else if (k === 'wood') { fx.decal('bark', p, hit.n, w.hole * 1.4); B.chunks(p, 6, [0.45, 0.3, 0.18], 2, 0.03); sfx('hit_wood', { pos: p, vol: 0.5, ref: 6 }); }
    else if (k === 'palm' || k === 'leaves') { const f = hit.ref;
      if (k === 'palm') { fx.decal('bark', p, hit.n, w.hole * 1.5); B.chunks(p, 7, [0.5, 0.36, 0.22], 2.2, 0.035); sfx('hit_wood', { pos: p, vol: 0.55, ref: 7, rate: 0.9 }); }
      const s = f.r / 0.45; B.leaves({ x: f.x, y: 8.4 * s, z: f.z }, k === 'leaves' ? 6 + big * 6 : 3 + big * 3);
      if (W.palms.hit(f.i, d.x, d.z, pw * (k === 'palm' ? 0.25 : 0.12))) { sfx('tree_fall', { pos: p, vol: 0.9, ref: 14, rate: 0.6 }); G.onTreeFall && G.onTreeFall(f, by); } }
    if (hit.car) { G.hitCar(hit.car, p, hit.local, w.car, by, k === 'carglass'); }
    if (hit.npc) { G.hitPerson(hit.npc, d, pw, by, p); }
    if (hit.player) { G.hitPlayer(d, pw, by, p); }
  };

  // ---- the player's trigger ----
  const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _m = new THREE.Vector3(), _q = new THREE.Quaternion();
  A.spreadDir = (dir, cam, s) => { if (s <= 0) return dir; const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * s; _r.set(1, 0, 0).applyQuaternion(cam.quaternion); _u.set(0, 1, 0).applyQuaternion(cam.quaternion);
    return dir.addScaledVector(_r, Math.cos(a) * r).addScaledVector(_u, Math.sin(a) * r).normalize(); };
  A.fire = (cam, ctx) => { const w = A.w();
    if (!w.mag || A.switchT > 0 || A.reloadT > 0 || A.cool > 0) return null;
    if (A.ammo[A.slot] <= 0) { sfx('dry', { vol: 0.4 }); A.cool = 0.3; A.reload(); return null; }
    A.ammo[A.slot]--; A.cool = 60 / w.rpm; A.lastShot = G.P.t;
    const gun = A.gun, muz = muzzleOf(gun, _m), sp = A.spread(ctx.aiming, ctx.scoped, ctx.speed, ctx.air), tMin = Math.max(0, ctx.tMin || 0);
    let anyHit = false, aimP = null;
    for (let k = 0; k < (w.pellets || 1); k++) {
      _d.set(0, 0, -1).applyQuaternion(cam.quaternion); A.spreadDir(_d, cam, w.pellets ? w.aim + sp * 0.4 : sp);
      let hit = A.trace(cam.position, _d, 420, 'player', tMin);
      // the bullet really leaves from the muzzle: if something is in the way between the gun and the aimed point, it hits that instead
      const dir2 = _o.copy(hit.p).sub(muz); const dl = dir2.length(); dir2.normalize();
      if (dl > 0.3) { const h2 = A.trace(muz, dir2.clone(), dl - 0.05, 'player'); if (h2.kind && h2.t < dl - 0.15) hit = h2; }
      const dd = hit.p.clone().sub(muz).normalize();
      if (!w.pellets || k % 3 === 0) fx.tracer(muz, hit.p, { w: w.tr, len: w.id === 'sniper' ? 9 : 5, speed: w.id === 'sniper' ? 900 : 620, trail: w.trail });
      A.impact(hit, dd, w, 'player'); if (hit.npc || hit.car) anyHit = true; aimP = hit.p;
    }
    fx.muzzle(muz, _d.set(0, 0, 1).applyQuaternion(gun.quaternion), w.pellets ? 1.6 : w.id === 'sniper' ? 1.5 : w.id === 'pistol' ? 0.8 : 1);
    _r.set(1, 0, 0).applyQuaternion(gun.quaternion); fx.casing(_m.copy(gun.userData.eject).applyMatrix4(gun.matrixWorld), _r, _u.set(0, 1, 0), w.id === 'sniper' ? 1.8 : w.id === 'rifle' ? 1.4 : w.pellets ? 2.2 : 1);
    sfx(w.snd, { vol: w.vol, rate: w.rate, vary: 0.06 }); if (w.id === 'sniper' || w.pellets) sfx('reload', { vol: 0.25, rate: 1.6, delay: 0.45 });
    A.bloom = Math.min(0.06, A.bloom + w.bloom); if (anyHit) A.hitT = 0.14;
    if (A.ammo[A.slot] === 0) setTimeout(() => A.reload(), 250);
    return { recoil: w.recoil, aimP };
  };
  A.update = (dt) => { A.cool -= dt; A.bloom = Math.max(0, A.bloom - dt * 0.09); A.hitT -= dt; if (A.switchT > 0) A.switchT -= dt;
    if (A.reloadT > 0) { A.reloadT -= dt; if (A.reloadT <= 0) A.ammo[A.slot] = A.w().mag; } };

  // ---- someone else shooting (police) ----
  A.npcFire = (shooter, gun, target, acc, w) => {
    const muz = muzzleOf(gun, new THREE.Vector3()), aim = target.clone(); const miss = Math.random() > acc;
    if (miss) { aim.x += (Math.random() - 0.5) * 3; aim.z += (Math.random() - 0.5) * 3; aim.y += (Math.random() - 0.3) * 1.2; }
    const d = aim.sub(muz).normalize(); const hit = A.trace(muz, d, 160, shooter);
    if (miss && hit.player) { hit.player = false; }
    fx.tracer(muz, hit.p, { w: 0.022, len: 4, speed: 560 }); fx.muzzle(muz, d, 0.9); A.impact(hit, d, w, 'police');
    sfx(w.snd, { pos: muz, vol: w.vol * 0.9, ref: 25, rate: w.rate, vary: 0.08 });
    return hit; };
  return A;
}
