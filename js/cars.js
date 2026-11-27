// Cars: five shapes (muscle, supercar, sedan, SUV, taxi), any of them can be driven; they dent, smoke, burn and blow up.
import * as THREE from 'three';
import { rand, pick, clamp } from './config.js';

const tyre = new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.85 }), rimM = new THREE.MeshStandardMaterial({ color: '#c8ccd2', metalness: 0.95, roughness: 0.2 });
const darkGlass = new THREE.MeshPhysicalMaterial({ color: '#0d1218', metalness: 0.9, roughness: 0.05, clearcoat: 1 });
const headM = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 6, 5.2), toneMapped: false }), tailM = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.2, 0.15), toneMapped: false });
const blackM = new THREE.MeshStandardMaterial({ color: '#111214', roughness: 0.6 }), chromeM = new THREE.MeshStandardMaterial({ color: '#d9dde2', metalness: 1, roughness: 0.15 });
const burntM = new THREE.MeshStandardMaterial({ color: '#1b1a19', roughness: 1 });

// side profiles (forward, up) in metres; cabin = the glass greenhouse
export const TYPES = {
  muscle: { name: 'Muscle', L: 4.8, W: 1.98, wr: [0.37, 0.39], wx: 0.84, wz: [1.5, -1.45], top: 50, acc: 24, grip: 1.35, colors: ['#f2b705', '#d1491f', '#1c1d21', '#2457a6'],
    body: [[-2.42, 0.4], [-2.44, 0.88], [-1.75, 0.98], [0.45, 1.0], [2.0, 0.92], [2.42, 0.82], [2.44, 0.42]], cabin: [[-1.7, 0.97], [-1.15, 1.32], [-0.1, 1.33], [0.45, 0.99]], stripes: true },
  super: { name: 'Super', L: 4.5, W: 2.0, wr: [0.36, 0.38], wx: 0.86, wz: [1.42, -1.42], top: 58, acc: 30, grip: 1.55, colors: ['#d7263d', '#f5c400', '#f4f4f6', '#1d1f24'],
    body: [[-2.3, 0.3], [-2.34, 0.66], [-1.75, 0.84], [0.85, 0.88], [1.95, 0.7], [2.34, 0.52], [2.28, 0.28]], cabin: [[-1.72, 0.83], [-0.95, 1.15], [0.1, 1.18], [0.84, 0.87]], wing: true },
  sedan: { name: 'Sedan', L: 4.45, W: 1.76, wr: [0.33, 0.33], wx: 0.76, wz: [1.35, -1.35], top: 42, acc: 17, grip: 1.15, colors: ['#e9ecef', '#9aa3ad', '#2f3d52', '#7a1f2b', '#f2f2f2'],
    body: [[-2.2, 0.36], [-2.24, 0.82], [-1.55, 0.95], [0.75, 0.95], [1.75, 0.86], [2.22, 0.76], [2.24, 0.36]], cabin: [[-1.6, 0.94], [-1.05, 1.42], [0.15, 1.43], [0.78, 0.94]] },
  suv: { name: 'SUV', L: 4.95, W: 1.98, wr: [0.42, 0.42], wx: 0.84, wz: [1.55, -1.5], top: 44, acc: 19, grip: 1.05, colors: ['#f2f2f2', '#16181d', '#b8892c', '#556065'],
    body: [[-2.45, 0.5], [-2.47, 1.15], [-2.1, 1.2], [1.4, 1.2], [2.3, 1.12], [2.47, 0.98], [2.47, 0.5]], cabin: [[-2.3, 1.19], [-2.22, 1.82], [0.9, 1.84], [1.35, 1.19]] },
  taxi: { name: 'Taxi', L: 4.45, W: 1.76, wr: [0.33, 0.33], wx: 0.76, wz: [1.35, -1.35], top: 42, acc: 17, grip: 1.15, colors: ['#e8dcc0'],
    body: [[-2.2, 0.36], [-2.24, 0.82], [-1.55, 0.95], [0.75, 0.95], [1.75, 0.86], [2.22, 0.76], [2.24, 0.36]], cabin: [[-1.6, 0.94], [-1.05, 1.42], [0.15, 1.43], [0.78, 0.94]], roof: '#c0392b' },
};

function profileGeo(pts, width, bevel = 0.07, shape = null) {
  const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 4, steps: 6 });
  g.rotateY(-Math.PI / 2); g.translate(width / 2, 0, 0);
  if (shape) {      // round the box into a car: sides lean in towards the top, nose and tail narrow in plan
    const p = g.attributes.position, ys = pts.map(q => q[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), zs = pts.map(q => q[0]), zf = Math.max(...zs), zb = Math.min(...zs);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), hy = Math.min(1, Math.max(0, (y - y0) / (y1 - y0)));
      const ez = z > 0 ? z / zf : z / zb, end = Math.min(1, Math.max(0, (ez - shape.endFrom) / (1 - shape.endFrom)));
      p.setX(i, x * (1 - shape.lean * hy * hy) * (1 - shape.end * end * end)); }
  }
  const ng = g.toNonIndexed(); ng.computeVertexNormals(); return ng;
}
function wheel(g, x, z, r, wd) { const w = new THREE.Group(); w.position.set(x, r, z);
  const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, wd, 22).rotateZ(Math.PI / 2), tyre); t.castShadow = true; w.add(t);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.64, r * 0.64, wd + 0.02, 10).rotateZ(Math.PI / 2), rimM); w.add(rim);
  for (let k = 0; k < 5; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(wd + 0.03, r * 1.1, 0.05), chromeM); sp.rotation.x = k / 5 * Math.PI; w.add(sp); }
  g.add(w); return w; }

const smokeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();

export function makeCar(scene, typeName, color) {
  const T = TYPES[typeName], g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const paint = new THREE.MeshPhysicalMaterial({ color: color || pick(T.colors), metalness: 0.6, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 });
  const shell = new THREE.Mesh(profileGeo(T.body, T.W, 0.07, { lean: 0.16, end: 0.14, endFrom: 0.72 }), paint); shell.castShadow = true; body.add(shell);
  const cabin = new THREE.Mesh(profileGeo(T.cabin, T.W * 0.84, 0.05, { lean: 0.28, end: 0.1, endFrom: 0.8 }), darkGlass); body.add(cabin);
  const roof = new THREE.Mesh(profileGeo([[T.cabin[1][0] + 0.05, T.cabin[1][1]], [T.cabin[2][0] - 0.05, T.cabin[2][1]], [T.cabin[2][0] - 0.07, T.cabin[2][1] + 0.03], [T.cabin[1][0] + 0.07, T.cabin[1][1] + 0.03]], T.W * 0.74, 0.03), paint); body.add(roof);
  const front = T.L / 2, back = -T.L / 2, mid = (T.body[T.body.length - 2][1] + T.body[T.body.length - 1][1]) / 2;
  const lights = [];
  for (const s of [-1, 1]) { const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.05), headM); hl.position.set(s * T.W * 0.32, mid + 0.18, front + 0.02); body.add(hl); lights.push(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.05), tailM); tl.position.set(s * T.W * 0.32, T.body[1][1] - 0.12, back - 0.02); body.add(tl); lights.push(tl);
    const mi = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.22), paint); mi.position.set(s * (T.W / 2 + 0.06), T.cabin[0][1] + 0.05, T.cabin[3][0] - 0.15); body.add(mi); }
  const grille = new THREE.Mesh(new THREE.BoxGeometry(T.W * 0.45, 0.16, 0.04), blackM); grille.position.set(0, mid, front + 0.04); body.add(grille);
  const bump = new THREE.Mesh(new THREE.BoxGeometry(T.W * 0.9, 0.12, 0.08), blackM); bump.position.set(0, T.body[0][1] + 0.04, front + 0.03); body.add(bump);
  if (T.stripes) for (const s of [-1, 1]) { const st = new THREE.Mesh(profileGeo([[T.body[2][0] - 0.02, T.body[2][1] + 0.005], [T.body[4][0] + 0.02, T.body[4][1] + 0.005], [T.body[4][0], T.body[4][1] + 0.02], [T.body[2][0], T.body[2][1] + 0.02]], 0.18, 0.005), blackM); st.position.x = s * 0.18; body.add(st); }
  if (T.wing) { const sp = new THREE.Mesh(new THREE.BoxGeometry(T.W * 0.95, 0.05, 0.36), paint); sp.position.set(0, 1.0, back + 0.25); body.add(sp); for (const s of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.1), blackM); st.position.set(s * 0.6, 0.9, back + 0.28); body.add(st); } }
  if (T.roof) { const sg = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 0.28), new THREE.MeshStandardMaterial({ color: '#fff7d6', emissive: new THREE.Color(1, 0.9, 0.5), emissiveIntensity: 0.6 })); sg.position.set(0, T.cabin[1][1] + 0.15, -0.4); body.add(sg);
    const st = new THREE.Mesh(new THREE.BoxGeometry(T.W * 0.98, 0.1, T.L * 0.55), new THREE.MeshStandardMaterial({ color: T.roof, roughness: 0.5 })); st.position.set(0, T.cabin[1][1] + 0.02, -0.35); st.scale.y = 0.4; body.add(st); }
  const wheels = [wheel(g, -T.wx, T.wz[0], T.wr[0], 0.28), wheel(g, T.wx, T.wz[0], T.wr[0], 0.28), wheel(g, -T.wx, T.wz[1], T.wr[1], 0.3), wheel(g, T.wx, T.wz[1], T.wr[1], 0.3)];
  // smoke / fire puffs
  const puffs = []; for (let k = 0; k < 10; k++) { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: '#777', transparent: true, opacity: 0, depthWrite: false })); p.position.set(0, 1.2, front - 0.8); body.add(p); puffs.push({ s: p, t: k / 10 }); }
  const fire = new THREE.PointLight('#ff7a2a', 0, 9, 2); fire.position.set(0, 1.4, front - 0.8); body.add(fire);
  scene.add(g);
  const C = { g, body, wheels, shell, cabin, paint, lights, puffs, fire, type: typeName, T, health: 100, dead: false, deadT: 0, dmgFront: 0, dmgBack: 0, origPos: shell.geometry.attributes.position.array.slice() };
  return C;
}

// a hit at a local point (x, z in car space) with a strength 0..1: push the body in around it
export function damageCar(C, lx, lz, power) {
  if (C.dead) return;
  C.health -= power * 38;
  const pos = C.shell.geometry.attributes.position, a = pos.array, R = 1.1, depth = 0.32 * clamp(power, 0, 1.2);
  const dirx = -Math.sign(lx) * (Math.abs(lx) > C.T.W * 0.4 ? 1 : 0), dirz = -Math.sign(lz) * (Math.abs(lz) > C.T.L * 0.35 ? 1 : 0.2);
  for (let i = 0; i < a.length; i += 3) { const dx = a[i] - lx, dz = a[i + 2] - lz, d = Math.hypot(dx, dz); if (d < R) { const f = (1 - d / R) ** 2 * depth;
    a[i] += dirx * f; a[i + 2] += dirz * f; a[i + 1] -= f * 0.35 * (a[i + 1] > 0.6 ? 1 : 0); } }
  pos.needsUpdate = true; C.shell.geometry.computeVertexNormals();
  if (lz > C.T.L * 0.3) { C.dmgFront += power; if (C.dmgFront > 0.6) C.lights.filter((l, i) => i % 2 === 0).forEach(l => l.visible = false); }
  if (lz < -C.T.L * 0.3) { C.dmgBack += power; if (C.dmgBack > 0.6) C.lights.filter((l, i) => i % 2 === 1).forEach(l => l.visible = false); }
  if (C.health < 55 && !C.cracked) { C.cracked = true; C.cabin.material = C.cabin.material.clone(); C.cabin.material.roughness = 0.6; C.cabin.material.color.set('#3a4652'); }
}
export function updateCarFx(C, dt, t) {
  const h = Math.max(0, C.health), smoke = C.dead ? 1 : clamp((60 - h) / 50, 0, 1), fire = C.dead ? clamp(1 - C.deadT / 12, 0, 1) : clamp((18 - h) / 18, 0, 1);
  for (const p of C.puffs) { p.t += dt * (0.5 + fire * 0.6); if (p.t > 1) p.t -= 1;
    p.s.position.set(Math.sin(p.t * 13 + p.s.id) * 0.25, 1.1 + p.t * (2 + fire * 2), C.T.L / 2 - 0.9 - p.t * 0.6); p.s.scale.setScalar(0.5 + p.t * (1.6 + fire));
    p.s.material.opacity = smoke * (1 - p.t) * 0.55; p.s.material.color.set(fire > 0.2 && p.t < 0.3 ? '#ff8a3a' : smoke > 0.6 ? '#2e2e2e' : '#8a8a8a'); }
  C.fire.intensity = fire * (18 + Math.sin(t * 20) * 6);
}
export function wreck(C) {
  C.dead = true; C.health = 0; C.deadT = 0; C.shell.material = burntM; C.cabin.material = burntM; C.lights.forEach(l => l.visible = false);
  C.body.children.forEach(o => { if (o.isMesh && o.material !== burntM && !o.isSprite && o !== C.shell) o.material = burntM; });
}
export function randomType() { const r = rand(); return r < 0.3 ? 'sedan' : r < 0.5 ? 'suv' : r < 0.66 ? 'taxi' : r < 0.84 ? 'muscle' : 'super'; }
