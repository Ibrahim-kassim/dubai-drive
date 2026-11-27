// Police: wanted stars, patrol cars that chase (avoiding walls, backing out when stuck, ramming at 3+ stars),
// officers who get out and arrest you, and who shoot at 3+ stars. No killing: people are knocked down and get up.
import * as THREE from 'three';
import { TAU, clamp, wrapA, rand, RING_R, LANE, MED, CROSS, STUNT } from './config.js';
import { makeGun, holdGun, WEAPONS } from './weapons.js';
import { turnBone } from './people.js';

export function makePolice(G) {
  const { scene, W, P } = G, units = [], SMG = WEAPONS.find(w => w.id === 'smg'), PISTOL = WEAPONS.find(w => w.id === 'pistol');
  let spawnT = 0, seenT = 99, losT = 0;
  const sign = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#1f4fbf'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#fff'; x.font = 'bold 40px system-ui'; x.textAlign = 'center'; x.fillText('POLICE', 128, 46); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const redM = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 0.3, 0.2), toneMapped: false }), blueM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.8, 7), toneMapped: false }), offM = new THREE.MeshStandardMaterial({ color: '#333', roughness: 0.4 });
  function decorate(car) {
    const bar = new THREE.Group(), red = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.26), redM), blue = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.26), blueM); red.position.x = -0.27; blue.position.x = 0.27; bar.add(red, blue); bar.position.set(0, 1.52, -0.3); car.C.body.add(bar); car.bar = { red, blue };
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(car.C.T.W + 0.02, 0.18, car.C.T.L * 0.7), new THREE.MeshStandardMaterial({ color: '#1f4fbf', roughness: 0.5 })); stripe.position.set(0, 0.7, 0); car.C.body.add(stripe);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.35), new THREE.MeshBasicMaterial({ map: sign })); p.position.set(s * (car.C.T.W / 2 + 0.03), 0.7, 0); p.rotation.y = s * Math.PI / 2; car.C.body.add(p); }
    const light = new THREE.PointLight('#ff3030', 0, 22, 2); light.position.set(0, 2.2, -0.3); car.C.body.add(light); car.flash = light;
    car.C.T = Object.assign({}, car.C.T, { top: 56, acc: 27, grip: 1.45 }); }
  const target = () => P.car ? { x: P.car.x, z: P.car.z, y: P.car.y, vx: Math.sin(P.car.yaw) * P.car.v, vz: Math.cos(P.car.yaw) * P.car.v, car: P.car } : { x: P.x, z: P.z, y: P.y, vx: P.vx || 0, vz: P.vz || 0, car: null };
  // a spot on a road, out of sight, 90-190 m away
  function roadSpot(px, pz) {
    for (let k = 0; k < 40; k++) { const r = rand(); let x, z, yaw;
      if (r < 0.4) { const a = rand() * TAU, rr = RING_R + (rand() < 0.5 ? -1 : 1) * LANE; x = Math.cos(a) * rr; z = Math.sin(a) * rr; yaw = -a; }
      else if (r < 0.7) { const s = rand() < 0.5 ? -1 : 1; z = pz + (rand() - 0.5) * 360; x = s * (MED / 2 + LANE * 1.5); yaw = s > 0 ? 0 : Math.PI; if (Math.abs(z) < RING_R + 16 || Math.abs(z) > 880) continue; }
      else { const s = rand() < 0.5 ? -1 : 1; x = px + (rand() - 0.5) * 360; z = CROSS.z - s * LANE * 1.5; yaw = s > 0 ? Math.PI / 2 : -Math.PI / 2; if (Math.abs(x) < RING_R + 16 || Math.abs(x) > 880 || (x > STUNT.x0 - 12 && x < STUNT.x3 + 12)) continue; }
      const d = Math.hypot(x - px, z - pz); if (d < 90 || d > 190 || W.blocked(x, z, 2.2)) continue;
      const cam = G.camera, toX = x - cam.position.x, toZ = z - cam.position.z, f = new THREE.Vector3(); cam.getWorldDirection(f); if (k < 25 && (toX * f.x + toZ * f.z) / Math.hypot(toX, toZ) > 0.5) continue;
      return { x, z, yaw }; }
    return null; }
  function spawn() { const t = target(), s = roadSpot(t.x, t.z); if (!s) return; const car = G.addCar('sedan', '#f4f6f8', s.x, s.z, s.yaw); car.police = true; decorate(car);
    units.push({ car, cops: [], stuck: 0, rev: 0, revTurn: 0 }); }
  function removeUnit(u) { for (const c of u.cops.slice()) removeCop(c); if (!u.car.C.dead && u.car !== P.car) { scene.remove(u.car.C.g); G.cars.splice(G.cars.indexOf(u.car), 1); } units.splice(units.indexOf(u), 1); }
  const strays = [];
  function removeCop(c) { const u = c.unit; if (u) u.cops.splice(u.cops.indexOf(c), 1); if (strays.includes(c)) strays.splice(strays.indexOf(c), 1); scene.remove(c.gun); G.removeNPC(c); }
  function deploy(u) { const car = u.car, c = Math.cos(car.yaw), s = Math.sin(car.yaw);
    for (const side of [-1, 1]) { const x = car.x + side * c * 1.7, z = car.z - side * s * 1.7; const n = G.addNPC('swat', x, z, car.yaw, { role: 'police', state: 'cop', height: 1.8 });
      n.unit = u; n.gun = makeGun(side < 0 ? 'smg' : 'pistol'); n.wpn = side < 0 ? SMG : PISTOL; scene.add(n.gun); n.fireT = 0.8 + rand(); n.burst = 3; n.los = true; n.shootT = 0; u.cops.push(n); }
    G.sfx('door', { pos: car.C.g.position, vol: 0.6, ref: 10 }); }

  // ---- a patrol car chasing ----
  function drive(u, dt) {
    const car = u.car, T = target(), lead = clamp(Math.hypot(T.x - car.x, T.z - car.z) / 40, 0, 0.9), tx = T.x + T.vx * lead, tz = T.z + T.vz * lead, d = Math.hypot(T.x - car.x, T.z - car.z);
    let want = Math.atan2(tx - car.x, tz - car.z); const L = 5 + Math.abs(car.v) * 0.45;
    const free = a => [L, L * 0.55, 2.4].every(l => !W.blocked(car.x + Math.sin(a) * l, car.z + Math.cos(a) * l, 1.25, car.y));
    if (u.detour > 0) { u.detour -= dt; want += u.revTurn * 0.9; }
    if (!free(want)) { for (const o of [0.5, -0.5, 1.0, -1.0, 1.6, -1.6]) if (free(want + o)) { want += o; break; } }
    let turn = clamp(wrapA(want - car.yaw) * 1.8, -1, 1); const I = {};
    const ram = T.car && P.heat >= 2.5, stopAt = T.car ? (ram ? -1 : 7) : 10;
    if (u.rev > 0) { u.rev -= dt; I.down = true; turn = -u.revTurn; if (u.rev <= 0) u.detour = 1.5; }
    else { I.up = d > stopAt + Math.abs(car.v) * 0.4; I.brake = !I.up && Math.abs(car.v) > 1.5;
      if (Math.abs(wrapA(want - car.yaw)) > 1.1 && car.v > 16) { I.up = false; I.brake = true; }
      if (I.up && Math.abs(car.v) < 1.2) { u.stuck += dt; if (u.stuck > 1.2) { u.rev = 1.1; u.revTurn = turn >= 0 ? 1 : -1; u.stuck = 0; } } else u.stuck = Math.max(0, u.stuck - dt * 2); }
    I.left = turn > 0.06; I.right = turn < -0.06; G.driveCar(car, I, dt, false); return d; }

  // ---- an officer on foot ----
  const _aim = new THREE.Vector3(), _o = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3();
  function cop(n, dt) {
    const u = n.unit, T = target(), dx = T.x - n.x, dz = T.z - n.z, d = Math.hypot(dx, dz), armed = P.heat >= 2.5;
    let want = Math.atan2(dx, dz), speed = 0, aim = false;
    const carOk = u && !u.car.C.dead, goBack = carOk && T.car && d > 26;
    if (goBack) { const cx = u.car.x - n.x, cz = u.car.z - n.z, cd = Math.hypot(cx, cz); want = Math.atan2(cx, cz); speed = 5.4; n.backT = (n.backT || 0) + dt; if (cd < 2.4 || n.backT > 7) { removeCop(n); return; } }
    else { n.backT = 0;
      if ((n.losT = (n.losT || 0) - dt) <= 0) { n.losT = 0.3; _o.set(n.x, n.y + 1.6, n.z); _d.set(T.x - n.x, (T.y + 1.4) - (n.y + 1.6), T.z - n.z); const L = _d.length(); _d.normalize(); const h = W.raycast(_o, _d, L); n.los = !h.kind || h.t > L - 1.2; }
      if (!armed) { if (!T.car) { if (d > 1.25) speed = d > 5 ? 5.5 : 3; else if (P.ko <= 0) G.bust(); }
        else { if (d > 3) speed = 5.5; else if (Math.abs(P.car.v) < 1.2) G.bust(true); } }
      else { aim = n.los && d < 45; if (d > 16 || !n.los) speed = 5.2; else if (d < 6) speed = -1.8;
        n.fireT -= dt; if (aim && n.fireT <= 0 && Math.abs(wrapA(want - n.yaw)) < 0.25) { const acc = clamp(0.52 - d * 0.011 - Math.hypot(T.vx, T.vz) * 0.035, 0.06, 0.55) * (P.heat >= 5 ? 1.25 : 1);
          _aim.set(T.x, T.y + (T.car ? 0.9 : 1.3), T.z); G.arsenal.npcFire(n, n.gun, _aim, acc, n.wpn); n.shootT = 0.15; n.burst--; n.fireT = n.burst > 0 ? 60 / n.wpn.rpm * 1.6 : 0.8 + rand() * 1.1; if (n.burst <= 0) n.burst = 2 + (rand() * 4 | 0); } } }
    n.yaw += wrapA(want - n.yaw) * Math.min(1, dt * 8); n.shootT -= dt;
    if (speed) { const vx = Math.sin(n.yaw) * speed, vz = Math.cos(n.yaw) * speed, nx = n.x + vx * dt, nz = n.z + vz * dt;
      if (!W.blocked(nx, nz, 0.3, n.y, true) && !G.cars.some(c => !c.C.dead && Math.hypot(c.x - nx, c.z - nz) < c.r * 0.7)) { n.x = nx; n.z = nz; } else n.yaw += 1.5 * dt; }
    n.y = W.floorY(n.x, n.z, W.zoneAt(n.x, n.y));
    n.H.g.visible = true; n.H.g.position.set(n.x, n.y, n.z); n.H.g.rotation.y = n.yaw;
    _r.set(-Math.cos(n.yaw), 0, Math.sin(n.yaw)); const pitch = aim ? Math.atan2((T.y + 1.3) - (n.y + 1.5), Math.max(1, d)) : 0;
    n.H.animate(dt, { speed: Math.abs(speed), aim, shoot: n.shootT > 0, pitch, right: _r, strafe: [0, speed < 0 ? -1 : 1], gun: true });
    holdGun(n.H, n.gun, aim ? _aim.set(T.x, T.y + 1.2, T.z) : null, n.yaw); }

  function update(dt) {
    const stars = P.heat < 0.25 ? 0 : Math.max(1, Math.round(P.heat)), want = stars <= 0 ? 0 : Math.min(G.MOBILE ? 3 : 4, [0, 1, 2, 2, 3, 4][Math.min(5, stars)]), T = target();
    spawnT -= dt; if (units.filter(u => !u.car.C.dead).length < want && spawnT <= 0 && P.zone === 'outside') { spawn(); spawnT = 3.5; }
    let seen = false;
    for (const u of units.slice()) { const car = u.car, d = Math.hypot(car.x - T.x, car.z - T.z);
      if (car === P.car) { for (const c of u.cops) { c.unit = null; strays.push(c); } units.splice(units.indexOf(u), 1); continue; }
      if (car.C.dead) { if (!u.cops.length) units.splice(units.indexOf(u), 1); continue; }
      if (d < 80) seen = true;
      if (!u.cops.length) { drive(u, dt); if (!T.car && d < 24 && Math.abs(car.v) < 3 && P.zone === 'outside' && P.heat > 0.5) deploy(u); else if (T.car && d < 9 && Math.abs(car.v) < 2 && Math.abs(P.car.v) < 1.5 && P.heat > 0.5 && P.heat < 2.5) deploy(u); }
      else { car.v *= 1 - Math.min(1, dt * 3); if (Math.abs(car.v) > 0.05) G.driveCar(car, {}, dt, false); }
      const on = Math.sin(P.t * 11 + units.indexOf(u)) > 0; car.bar.red.material = on ? redM : offM; car.bar.blue.material = on ? offM : blueM; car.flash.intensity = P.heat > 0.3 ? 30 : 0; car.flash.color.set(on ? '#ff3030' : '#3060ff');
      if (P.heat < 0.3 && d > 70) removeUnit(u); else if (d > 420) removeUnit(u); }
    for (const u of units) for (const c of u.cops) if (Math.hypot(c.x - T.x, c.z - T.z) < 70) seen = true;
    for (const c of strays.slice()) { const d = Math.hypot(c.x - T.x, c.z - T.z); if (d < 70) seen = true; if (P.heat < 0.3 && d > 40 || d > 300) removeCop(c); }
    seenT = seen ? 0 : seenT + dt; P.evading = P.heat > 0.2 && seenT > 4;
    P.heat = Math.max(0, P.heat - dt * (seenT > 4 ? 0.22 : 0.004));
    G.sirenOn = P.heat > 0.4 && units.some(u => !u.car.C.dead && Math.hypot(u.car.x - T.x, u.car.z - T.z) < 140);
  }
  function clearAll() { for (const u of units.slice()) removeUnit(u); for (const c of strays.slice()) removeCop(c); }
  return { update, cop, units, clearAll, removeCop };
}
