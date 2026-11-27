// Dubai: the landmarks people know (in an original, simplified form), the metro on Sheikh Zayed Road,
// a souk by the lake, and a corniche by the sea with benches, palms, ice cream carts and little shops.
import * as THREE from 'three';
import { TAU, rand, LAKE_R, RING_R, BLVD, INTERIOR_X } from './config.js';

export const COR = { z0: 898, z1: 938, sea: 968 };          // promenade from z0 to z1, sand to `sea`, then the Gulf
const SOUK = { r0: 166, r1: 188, a0: 3.5, a1: 4.36 };        // an arc of the lake shore, south-west of the tower

// zones the random city towers must keep clear of
export function planDubai(W) {
  W.reserved = [
    { x0: 38, x1: 112, z0: -665, z1: -380 },            // twin towers + slender tower (east of the big road)
    { x0: -130, x1: -30, z0: -640, z1: -480 },          // the ring museum
    { x0: -385, x1: -275, z0: -1045, z1: -955 },        // the frame
    { x0: -280, x1: -180, z0: 420, z1: 520 },           // the hotel tower by the mall
    { x0: 225, x1: 330, z0: 260, z1: 360 },             // the opera
    { x0: -1300, x1: 1300, z0: 820, z1: 1400 },         // corniche, beach and sea
  ];
  W.isReserved = (x, z, r) => W.reserved.some(q => x > q.x0 - r && x < q.x1 + r && z > q.z0 - r && z < q.z1 + r);
  // palms and street lights along the promenade
  W.extraPalms = []; W.extraLamps = [];
  for (let x = -880; x <= 880; x += 17) if (Math.abs(x) > 24) W.extraPalms.push([x, COR.z0 + 3, 0.9 + rand() * 0.25]);
  for (let x = -870; x <= 870; x += 34) if (Math.abs(x) > 24) W.extraLamps.push([x, COR.z1 - 1, Math.PI]);
}

export function buildDubai(scene, W, H) {
  const { add, box, tex, sign, nightMat, merged, place, shopRoom, wood, marble, gold } = H;
  const D = { paths: [], benches: [], vendors: [], trains: [], boats: [] };
  const R = (a, b) => a + rand() * (b - a);
  const foot = (o) => W.towers.push(o);

  // ---------- materials ----------
  const stone = new THREE.MeshStandardMaterial({ map: tex(256, 256, (x, w, h) => { x.fillStyle = '#d9bf93'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) { const g = rand(); x.fillStyle = `rgba(${150 + g * 60 | 0},${120 + g * 50 | 0},${80 + g * 40 | 0},.25)`; x.fillRect(rand() * w, rand() * h, 2, 2); }
    x.strokeStyle = 'rgba(120,95,60,.35)'; for (let y = 0; y < h; y += 32) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); } }), roughness: 0.95 });
  const arches = nightMat(new THREE.MeshStandardMaterial({ map: tex(512, 256, (x, w, h) => { x.fillStyle = '#d9bf93'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 6; i++) { const cx = 42 + i * 85; x.fillStyle = '#3b2a1a'; x.beginPath(); x.moveTo(cx - 26, h - 30); x.lineTo(cx - 26, 120); x.arc(cx, 120, 26, Math.PI, 0); x.lineTo(cx + 26, h - 30); x.fill();
        x.strokeStyle = '#8a6a43'; x.lineWidth = 3; for (let k = -20; k <= 20; k += 8) { x.beginPath(); x.moveTo(cx + k, 100); x.lineTo(cx + k, h - 30); x.stroke(); } } }),
    emissiveMap: tex(512, 256, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) { const cx = 42 + i * 85; x.fillStyle = '#ffb45a'; x.beginPath(); x.moveTo(cx - 24, h - 32); x.lineTo(cx - 24, 120); x.arc(cx, 120, 24, Math.PI, 0); x.lineTo(cx + 24, h - 32); x.fill(); } }),
    emissive: '#ffffff', roughness: 0.9 }), 0, 1.4);
  const woodM = new THREE.MeshStandardMaterial({ color: '#7a5232', roughness: 0.8 });
  const goldM = new THREE.MeshStandardMaterial({ color: '#c9a24a', metalness: 1, roughness: 0.28 });
  const steel = new THREE.MeshStandardMaterial({ color: '#dfe4e8', metalness: 1, roughness: 0.22 });
  const concrete = new THREE.MeshStandardMaterial({ color: '#d8d4cc', roughness: 0.85 });
  const white = new THREE.MeshStandardMaterial({ color: '#f4f4f2', roughness: 0.4 });
  const panel = (base, line, lit) => nightMat(new THREE.MeshStandardMaterial({ map: tex(256, 512, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, base[0]); g.addColorStop(1, base[1]); x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.fillStyle = line; for (let c = 0; c < w; c += 16) x.fillRect(c, 0, 3, h); for (let r = 0; r < h; r += 12) x.fillRect(0, r, w, 2); }),
    emissiveMap: tex(256, 512, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); for (let r = 0; r < h; r += 12) for (let c = 0; c < w; c += 16) if (rand() < lit) { x.fillStyle = rand() < 0.6 ? '#ffd9a0' : '#cfe0ff'; x.fillRect(c + 3, r + 2, 13, 9); } }),
    emissive: '#ffffff', metalness: 0.8, roughness: 0.2, envMapIntensity: 1.3 }), 0, 1.2);
  const silverGlass = panel(['#c9d3db', '#7f8e9b'], 'rgba(235,240,245,.9)', 0.35), blueGlass = panel(['#3e6a8f', '#14273a'], 'rgba(170,190,205,.8)', 0.4);
  const uvScale = (g, su, sv) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return g; };

  // ---------- Sheikh Zayed Road: the metro on the median, with gold stations and a moving train ----------
  { const deckY = 9, segs = [[-880, -250], [250, 880]], cols = [], decks = [], walls = [];
    for (const [a, b] of segs) { const len = b - a, cz = (a + b) / 2;
      decks.push(place(new THREE.BoxGeometry(7, 1.4, len), 0, deckY, cz)); for (const s of [-1, 1]) walls.push(place(new THREE.BoxGeometry(0.4, 1.1, len), s * 3.3, deckY + 1.2, cz));
      for (let z = a + 10; z < b; z += 32) cols.push(place(new THREE.CylinderGeometry(1.1, 1.3, deckY, 10), 0, deckY / 2, z)); }
    merged(decks, concrete); merged(walls, concrete); merged(cols, concrete);
    const shell = new THREE.MeshStandardMaterial({ map: tex(256, 256, (x, w, h) => { x.fillStyle = '#b98a3e'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(255,230,170,.55)'; x.lineWidth = 4; for (let k = 0; k < w; k += 32) { x.beginPath(); x.moveTo(k, 0); x.bezierCurveTo(k + 20, h * 0.3, k - 20, h * 0.7, k, h); x.stroke(); } }), metalness: 0.85, roughness: 0.3, side: THREE.DoubleSide });
    for (const z of [-560, 560]) { const g = new THREE.CylinderGeometry(12, 12, 74, 24, 1, true, -Math.PI / 2, Math.PI); g.rotateX(-Math.PI / 2); uvScale(g, 4, 2); const m = add(new THREE.Mesh(g, shell)); m.position.set(0, deckY + 0.8, z); m.scale.y = 0.8; m.castShadow = true;
      const pl = add(new THREE.Mesh(new THREE.BoxGeometry(14, 0.6, 70), concrete)); pl.position.set(0, deckY + 0.6, z);
      for (const s of [-1, 1]) { const st = add(new THREE.Mesh(new THREE.BoxGeometry(3.4, deckY + 2, 7), shell)); st.position.set(s * 19.6, (deckY + 2) / 2, z + 26); foot({ x: s * 19.6, z: z + 26, hw: 1.9, hd: 3.6, h: deckY + 2, kind: 'concrete' });
        const br = add(new THREE.Mesh(new THREE.BoxGeometry(8, 0.6, 3), concrete)); br.position.set(s * 14.5, deckY + 1.6, z + 26); }
      sign('METRO · مترو', '#c8102e', '#ffffff', 10, 1.6, 0, deckY + 11.5, z - 37.2, Math.PI, 1.5); }
    // the train: white cars with a red stripe and dark windows, nose rounded
    const body = new THREE.MeshStandardMaterial({ color: '#f2f4f6', metalness: 0.4, roughness: 0.25 }), win = new THREE.MeshStandardMaterial({ color: '#0e1720', metalness: 0.8, roughness: 0.1 }), red = new THREE.MeshStandardMaterial({ color: '#c8102e', roughness: 0.4 });
    for (const [a, b] of segs) { const g = new THREE.Group(), parts = { b: [], w: [], r: [] };
      for (let k = 0; k < 4; k++) { const z = k * 17.5 - 26; parts.b.push(place(new THREE.BoxGeometry(2.9, 3.1, 17), 0, 1.6, z)); parts.w.push(place(new THREE.BoxGeometry(2.95, 0.9, 15), 0, 2.2, z)); parts.r.push(place(new THREE.BoxGeometry(2.95, 0.25, 17), 0, 1.2, z)); }
      for (const s of [-1, 1]) parts.b.push(place(new THREE.SphereGeometry(1.5, 12, 8, 0, TAU, 0, Math.PI / 2).rotateX(s * Math.PI / 2).scale(1, 1.05, 2.2), 0, 1.6, s * 35));
      for (const [k, m] of [['b', body], ['w', win], ['r', red]]) { const mesh = new THREE.Mesh(mergeList(parts[k]), m); mesh.castShadow = true; g.add(mesh); }
      g.position.set(-1.6, deckY + 0.8, a + 40); scene.add(g); D.trains.push({ g, a: a + 40, b: b - 40, s: rand(), dir: 1, wait: 0, stops: [-560, 560].filter(z => z > a && z < b) }); } }

  // ---------- twin triangular towers and a slender tower with a spire, on the east side of the big road ----------
  const triTower = (x, z, r, h, rot) => { const g = uvScale(new THREE.CylinderGeometry(r, r, h, 3, 1), 3, h / 60); g.rotateY(rot); const top = new THREE.ConeGeometry(r, h * 0.13, 3); top.rotateY(rot);
    const m = add(new THREE.Mesh(g, silverGlass)); m.position.set(x, h / 2, z); m.castShadow = true; const t = add(new THREE.Mesh(top, steel)); t.position.set(x, h + h * 0.065, z); t.castShadow = true;
    const sp = add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.9, 30, 6), steel)); sp.position.set(x, h + h * 0.13 + 12, z);
    foot({ x, z, r: r * 0.75, h: h * 1.1, kind: 'tower' }); };
  triTower(72, -612, 26, 355, 0.3); triTower(70, -522, 22, 309, 0.3 + Math.PI);
  { const x = 74, z = -428, g = uvScale(new THREE.CylinderGeometry(9, 14, 300, 6), 3, 5); const m = add(new THREE.Mesh(g, blueGlass)); m.position.set(x, 150, z); m.castShadow = true;
    const cr = add(new THREE.Mesh(new THREE.ConeGeometry(9, 46, 6), steel)); cr.position.set(x, 323, z); const sp = add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 1.2, 40, 6), steel)); sp.position.set(x, 365, z);
    foot({ x, z, r: 14, h: 330, kind: 'tower' }); }

  // ---------- the ring museum: a silver ring with Arabic calligraphy windows on a green hill ----------
  { const cal = tex(1024, 256, (x, w, h) => { x.fillStyle = '#e3e7ea'; x.fillRect(0, 0, w, h); x.fillStyle = '#1a2129'; x.textAlign = 'center'; x.textBaseline = 'middle';
      const lines = ['المستقبل لمن يستطيع أن يتخيله ويصممه وينفذه', 'لن نعيش مئات السنين ولكن يمكن أن نبدع شيئاً يستمر', 'المستقبل لا ينتظر']; for (let i = 0; i < 3; i++) { x.font = `bold ${58 - i * 6}px "Geeza Pro", "Noto Naskh Arabic", serif`; x.save(); x.translate(w / 2, 50 + i * 80); x.scale(1.6, 1); x.fillText(lines[i], 0, 0); x.restore(); } });
    cal.repeat.set(3, 2); const m = new THREE.MeshStandardMaterial({ map: cal, metalness: 0.9, roughness: 0.25, envMapIntensity: 1.4 });
    const ring = add(new THREE.Mesh(new THREE.TorusGeometry(30, 11, 24, 72), m)); ring.scale.set(1, 1.28, 0.75); ring.rotation.y = Math.PI / 2; ring.position.set(-80, 43, -560); ring.castShadow = true;
    const hill = add(new THREE.Mesh(new THREE.SphereGeometry(48, 32, 12, 0, TAU, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#5f8a3a', roughness: 1 }))); hill.scale.y = 0.22; hill.position.set(-80, -0.5, -560);
    for (const dz of [-30, -12, 12, 30]) foot({ x: -80, z: -560 + dz, r: 11, h: 85, kind: 'metal' }); }

  // ---------- the golden frame at the south end ----------
  { const fm = new THREE.MeshStandardMaterial({ map: tex(128, 512, (x, w, h) => { x.fillStyle = '#c9a24a'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(255,240,200,.55)'; x.lineWidth = 3; for (let y = 0; y < h; y += 32) { x.beginPath(); x.arc(w / 2, y + 16, 12, 0, TAU); x.stroke(); x.strokeRect(w / 2 - 22, y + 2, 44, 28); } }), metalness: 1, roughness: 0.3 });
    const x = -330, z = -1000, parts = [uvScale(place(new THREE.BoxGeometry(15, 150, 12), x - 46, 75, z), 1, 4), uvScale(place(new THREE.BoxGeometry(15, 150, 12), x + 46, 75, z), 1, 4), uvScale(place(new THREE.BoxGeometry(107, 20, 12), x, 150, z), 4, 1)];
    merged(parts, fm); foot({ x: x - 46, z, hw: 8, hd: 7, h: 160, kind: 'metal' }); foot({ x: x + 46, z, hw: 8, hd: 7, h: 160, kind: 'metal' }); }

  // ---------- the hotel tower by the mall, with a sloping crown ----------
  { const x = -230, z = 470, g = uvScale(new THREE.CylinderGeometry(15, 26, 265, 8), 4, 5); const m = add(new THREE.Mesh(g, blueGlass)); m.position.set(x, 132, z); m.castShadow = true;
    const top = add(new THREE.Mesh(new THREE.CylinderGeometry(3, 15, 46, 8), silverGlass)); top.position.set(x, 288, z); const fin = add(new THREE.Mesh(new THREE.BoxGeometry(2, 60, 14), steel)); fin.position.set(x, 300, z + 2);
    const pod = add(new THREE.Mesh(new THREE.BoxGeometry(70, 14, 60), stone)); pod.position.set(x, 7, z); foot({ x, z, hw: 36, hd: 31, h: 300, kind: 'tower' }); }

  // ---------- the opera: a glass hull rising to a pointed bow ----------
  { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(78, 0); s.lineTo(78, 10); s.quadraticCurveTo(50, 22, 14, 48); s.lineTo(0, 16); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 40, bevelEnabled: false }); uvScale(g, 0.05, 0.05); const glassM = nightMat(new THREE.MeshStandardMaterial({ color: '#36506a', emissive: new THREE.Color(1, 0.82, 0.55), metalness: 0.8, roughness: 0.12, envMapIntensity: 1.3 }), 0.02, 0.7);
    const m = add(new THREE.Mesh(g, glassM)); m.position.set(240, 0, 330); m.rotation.y = -Math.PI / 2 + 0.2; m.castShadow = true;
    const ribs = []; for (let k = 0; k <= 8; k++) { const u = k / 8 * 78; ribs.push(new THREE.BoxGeometry(0.8, 1, 41).translate(u, 0, 20)); } const rib = new THREE.Mesh(mergeList(ribs), white); rib.position.copy(m.position); rib.rotation.copy(m.rotation); rib.position.y = 2; add(rib);
    foot({ x: 262, z: 300, r: 30, h: 48, kind: 'glass' }); foot({ x: 245, z: 270, r: 22, h: 30, kind: 'glass' }); }

  // ---------- the souk by the lake: sand-coloured walls, arches, wind towers, wooden lattice ----------
  { const st = [], ar = [], wd = [], n = 5;
    for (let i = 0; i < n; i++) { const a = SOUK.a0 + (i + 0.5) / n * (SOUK.a1 - SOUK.a0), r = (SOUK.r0 + SOUK.r1) / 2, x = Math.cos(a) * r, z = Math.sin(a) * r, yaw = -a + Math.PI / 2 + Math.PI, h = 9 + (i % 2) * 3;
      const wdt = (SOUK.a1 - SOUK.a0) / n * r + 0.6, dep = SOUK.r1 - SOUK.r0;
      st.push(place(new THREE.BoxGeometry(wdt, h, dep), x, h / 2, z, yaw));
      // front with arches, facing the lake
      const fx = Math.cos(a) * (SOUK.r0 - 0.05), fz = Math.sin(a) * (SOUK.r0 - 0.05); ar.push(place(uvScale(new THREE.PlaneGeometry(wdt, h * 0.8), 1, 1), fx, h * 0.4, fz, yaw));
      for (let k = -2; k <= 2; k++) st.push(place(new THREE.BoxGeometry(1.2, 1.2, 1.2), x + Math.cos(yaw) * k * wdt / 5, h + 0.6, z - Math.sin(yaw) * k * wdt / 5, yaw));
      if (i % 2 === 0) { st.push(place(new THREE.BoxGeometry(4.2, 7, 4.2), x, h + 3.5, z, yaw)); for (let s = 0; s < 4; s++) wd.push(place(new THREE.BoxGeometry(0.35, 4.5, 4.4), x + Math.cos(yaw) * (s - 1.5) * 0.9, h + 4.5, z - Math.sin(yaw) * (s - 1.5) * 0.9, yaw)); }
      wd.push(place(new THREE.BoxGeometry(wdt * 0.9, 0.3, 2.6), fx * 0.99, h * 0.62, fz * 0.99, yaw));     // wooden canopy
      foot({ x, z, r: dep / 2 + 1, h: h + 7, kind: 'concrete' }); }
    merged(st, stone); merged(ar, arches, false); merged(wd, woodM);
    const shops = [['gold', 'GOLD · ذهب', '#8a6a1f', 1], ['perfume', 'OUD & PERFUME · عطور', '#5b2a6b', 2], ['karak', 'KARAK & SWEETS · كرك', '#7a3b1f', 3]];
    for (const [id, label, col, i] of shops) { const a = SOUK.a0 + (i + 0.5) / n * (SOUK.a1 - SOUK.a0), yaw = -a - Math.PI / 2, dx = Math.cos(a), dz = Math.sin(a);
      sign(label, col, '#ffe8b0', 9, 1.4, dx * (SOUK.r0 - 0.4), 6.6, dz * (SOUK.r0 - 0.4), yaw, 1.6);
      const door = add(new THREE.Mesh(new THREE.BoxGeometry(3, 3.6, 0.3), woodM)); door.position.set(dx * (SOUK.r0 - 0.2), 1.8, dz * (SOUK.r0 - 0.2)); door.rotation.y = yaw;
      W.doors.push({ x: dx * (SOUK.r0 - 1.6), z: dz * (SOUK.r0 - 1.6), y: 0, r: 2.4, label: [`Enter · ${label.split(' · ')[0].toLowerCase()}`, 'ادخل المحل'], to: id });
      W.exits['outside_' + id] = { x: dx * (SOUK.r0 - 3.5), z: dz * (SOUK.r0 - 3.5), yaw: Math.atan2(-dx, -dz), y: 0 }; } }

  // ---------- the corniche: promenade, sand, the Gulf, benches, palms, carts, little shops ----------
  { const pave = new THREE.MeshStandardMaterial({ map: H.tiles('#e7dccb', 'rgba(150,120,90,.35)', 64), roughness: 0.9 }); pave.map.repeat.set(220, 5);
    const prom = add(new THREE.Mesh(new THREE.PlaneGeometry(1800, COR.z1 - COR.z0), pave)); prom.rotation.x = -Math.PI / 2; prom.position.set(0, 0.07, (COR.z0 + COR.z1) / 2); prom.receiveShadow = true;
    const sand = add(new THREE.Mesh(new THREE.PlaneGeometry(2400, COR.sea - COR.z1 + 30), new THREE.MeshStandardMaterial({ color: '#f0d7a8', roughness: 1 }))); sand.rotation.x = -Math.PI / 2; sand.position.set(0, 0.05, (COR.z1 + COR.sea) / 2 + 10); sand.receiveShadow = true;
    const kerb = add(new THREE.Mesh(new THREE.BoxGeometry(1800, 0.35, 0.6), concrete)); kerb.position.set(0, 0.17, COR.z1 + 0.3);
    // small moving waves: a normal map made from noise, shared by the sea and the lake
    const waves = (() => { const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), img = x.createImageData(N, N), hgt = new Float32Array(N * N);
      for (let k = 0; k < 60; k++) { const fx = 1 + (rand() * 7 | 0), fy = 1 + (rand() * 7 | 0), ph = rand() * TAU, a = 1 / (fx + fy); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) hgt[j * N + i] += Math.sin((i * fx + j * fy) / N * TAU + ph) * a; }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const dx = hgt[j * N + (i + 1) % N] - hgt[j * N + (i + N - 1) % N], dy = hgt[((j + 1) % N) * N + i] - hgt[((j + N - 1) % N) * N + i], l = Math.hypot(dx * 6, dy * 6, 1), o = (j * N + i) * 4;
        img.data[o] = (-dx * 6 / l * 0.5 + 0.5) * 255; img.data[o + 1] = (-dy * 6 / l * 0.5 + 0.5) * 255; img.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[o + 3] = 255; }
      x.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
    D.waves = waves; const seaWaves = waves.clone(); seaWaves.repeat.set(160, 60); D.seaWaves = seaWaves;
    D.seaMat = new THREE.MeshStandardMaterial({ color: '#0b6476', metalness: 0, roughness: 0.32, envMapIntensity: 0.32, fog: true, normalMap: seaWaves, normalScale: new THREE.Vector2(0.55, 0.55) });
    W.waterMat.normalMap = (() => { const t = waves.clone(); t.repeat.set(30, 30); D.lakeWaves = t; return t; })(); W.waterMat.normalScale = new THREE.Vector2(0.35, 0.35); W.waterMat.needsUpdate = true;
    const sea = add(new THREE.Mesh(new THREE.PlaneGeometry(8000, 3000), D.seaMat)); sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0.03, COR.sea + 1500);
    const foam = add(new THREE.Mesh(new THREE.PlaneGeometry(2400, 1.6), new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, roughness: 1 }))); foam.rotation.x = -Math.PI / 2; foam.position.set(0, 0.06, COR.sea + 0.4); D.foam = foam;
    // benches looking at the sea
    const seatG = mergeList([new THREE.BoxGeometry(1.9, 0.08, 0.5).translate(0, 0.45, 0), new THREE.BoxGeometry(1.9, 0.45, 0.06).translate(0, 0.72, -0.24)]), legG = mergeList([-0.8, 0.8].map(x => new THREE.BoxGeometry(0.08, 0.45, 0.5).translate(x, 0.22, 0)));
    const spots = []; for (let x = -560; x <= 560; x += 14) if (Math.abs(x) > 30) spots.push([x, COR.z1 - 4]);
    const seats = new THREE.InstancedMesh(seatG, woodM, spots.length), legs = new THREE.InstancedMesh(legG, new THREE.MeshStandardMaterial({ color: '#30343a', metalness: 0.7, roughness: 0.4 }), spots.length);
    const m4 = new THREE.Matrix4(); spots.forEach(([x, z], k) => { m4.makeTranslation(x, 0.07, z); seats.setMatrixAt(k, m4); legs.setMatrixAt(k, m4); D.benches.push({ x, z, yaw: 0 }); W.solids.push({ x0: x - 1, x1: x + 1, z0: z - 0.3, z1: z + 0.3, y0: -1, y1: 0.9 }); });
    seats.castShadow = legs.castShadow = true; scene.add(seats, legs);
    // ice cream carts with a striped umbrella
    const stripe = tex(128, 32, (x, w, h) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#ffffff' : '#ef4b7b'; x.fillRect(i * 16, 0, 16, h); } }), cartM = new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.6 });
    for (const [x, kind] of [[-330, 'icecream'], [-140, 'icecream'], [150, 'corn'], [360, 'icecream'], [560, 'icecream']]) { const z = COR.z0 + 10, g = new THREE.Group();
      const bodyM = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.95, 0.9), kind === 'corn' ? new THREE.MeshStandardMaterial({ color: '#f2c14e', roughness: 0.5 }) : white); bodyM.position.y = 0.85; g.add(bodyM);
      const band = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.25, 0.92), cartM); band.position.y = 1.1; g.add(band);
      for (const s of [-1, 1]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 14).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#222' })); wh.position.set(s * 0.95, 0.28, 0); g.add(wh); }
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6), white); pole.position.y = 2.1; g.add(pole);
      const um = new THREE.Mesh(new THREE.ConeGeometry(1.4, 0.55, 16, 1, true), cartM); um.position.y = 2.95; g.add(um);
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.4), new THREE.MeshBasicMaterial({ map: H.signTex(kind === 'corn' ? 'CORN · ذرة' : 'ICE CREAM · آيس كريم', '#ef4b7b', '#ffffff', 512, 128, 'bold 52px system-ui') })); lab.position.set(0, 0.85, 0.46); g.add(lab);
      g.position.set(x, 0.07, z); g.traverse(o => { if (o.isMesh) o.castShadow = true; }); scene.add(g);
      W.solids.push({ x0: x - 1, x1: x + 1, z0: z - 0.5, z1: z + 0.5, y0: -1, y1: 2 }); D.vendors.push({ x, z: z - 1.0, yaw: 0, role: kind }); }
    // a row of little shops on the land side of the promenade
    const rowM = new THREE.MeshStandardMaterial({ color: '#efe6d6', roughness: 0.8 });
    const rowX0 = -330, rowX1 = -130, rz = COR.z0 - 14; box(rowX1 - rowX0, 6, 22, rowM, (rowX0 + rowX1) / 2, 3, rz); W.solids.push({ x0: rowX0, x1: rowX1, z0: rz - 11, z1: rz + 11, y0: -1, y1: 6 });
    box(rowX1 - rowX0 + 4, 0.4, 4, woodM, (rowX0 + rowX1) / 2, 3.6, rz + 12);
    for (const [id, label, col, x] of [['baqala', 'BAQALA · بقالة', '#1f7a3a', -290], ['shawarma', 'SHAWARMA · شاورما', '#b5341e', -230], ['juice', 'FRESH JUICE · عصير', '#e07a16', -170]]) {
      sign(label, col, '#ffffff', 11, 1.6, x, 4.6, rz + 11.05, 0, 1.6); box(3.2, 3.2, 0.3, nightMat(new THREE.MeshStandardMaterial({ color: '#28323c', emissive: new THREE.Color(1, 0.9, 0.7), metalness: 0.5, roughness: 0.2 }), 0.2, 1.3), x, 1.6, rz + 11.1, 0, false);
      W.doors.push({ x, z: rz + 12.6, y: 0, r: 2.4, label: [`Enter · ${label.split(' · ')[0].toLowerCase()}`, 'ادخل المحل'], to: id }); W.exits['outside_' + id] = { x, z: rz + 15, yaw: 0, y: 0 }; }
    // walking lines along the sea
    D.paths.push([-420, COR.z0 + 6, 420, COR.z0 + 6], [-420, COR.z0 + 20, 420, COR.z0 + 20], [-300, COR.z1 + 12, 300, COR.z1 + 12], [-860, COR.z0 + 14, 860, COR.z0 + 14]);
    // the sail-shaped hotel on its island, and wooden boats
    { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(6, 0); s.quadraticCurveTo(80, 60, 92, 0); s.lineTo(96, 0); s.quadraticCurveTo(84, 160, 8, 300); s.lineTo(0, 321); s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: 46, bevelEnabled: true, bevelThickness: 3, bevelSize: 3, bevelSegments: 3 }); g.translate(-48, 0, -23);
      const sail = new THREE.Mesh(g, nightMat(new THREE.MeshStandardMaterial({ color: '#f6f6f4', emissive: new THREE.Color(0.55, 0.7, 1), roughness: 0.35, metalness: 0.2 }), 0, 0.9));
      sail.position.set(-420, 6, 1330); sail.rotation.y = 0.7; add(sail); sail.castShadow = true;
      const isl = add(new THREE.Mesh(new THREE.CylinderGeometry(70, 76, 8, 40), new THREE.MeshStandardMaterial({ color: '#e7d3ad', roughness: 1 }))); isl.position.set(-420, 0, 1330);
      const pad = add(new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 1.2, 28), white)); pad.position.set(-420 + Math.cos(0.7) * 40, 218, 1330 - Math.sin(0.7) * 40);
      const br = add(new THREE.Mesh(new THREE.BoxGeometry(6, 2, 300), concrete)); br.position.set(-420 + 40, 2, 1330 - 190); br.rotation.y = 0.15; }
    for (let k = 0; k < 4; k++) { const g = new THREE.Group(), hull = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 15, 14, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).scale(1, 0.75, 1), woodM); hull.rotation.z = Math.PI; hull.position.y = 1.2; g.add(hull);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 11), woodM); mast.position.y = 6; g.add(mast);
      const sailG = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 2.5, -5), new THREE.Vector3(0, 11, 4), new THREE.Vector3(0, 2.5, 5)]); sailG.computeVertexNormals();
      const sl = new THREE.Mesh(sailG, new THREE.MeshStandardMaterial({ color: '#f3ead6', side: THREE.DoubleSide, roughness: 0.9 })); g.add(sl);
      g.position.set(-500 + k * 330 + R(-40, 40), 0, COR.sea + 60 + R(0, 160)); g.rotation.y = R(0, TAU); scene.add(g); D.boats.push({ g, p: rand() * 6 }); } }

  // ---------- inside the new shops ----------
  { const tile = marble.clone(), woodF = wood.clone();
    const shelf = (x, z, cols) => { box(4, 2.2, 0.6, new THREE.MeshStandardMaterial({ color: '#f3f3f3', roughness: 0.6 }), x, 1.1, z); for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) box(0.36, 0.3, 0.2, new THREE.MeshStandardMaterial({ color: cols[(r * 8 + c) % cols.length], roughness: 0.5 }), x - 1.7 + c * 0.48, 0.45 + r * 0.5, z - 0.38); };
    const counter = (r, col) => { box(6, 1.05, 1.2, new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 }), r.cx, 0.53, r.cz + 3.6); W.solids.push({ x0: r.cx - 3, x1: r.cx + 3, z0: r.cz + 3, z1: r.cz + 4.2, y0: -1, y1: 2 }); };
    const defs = [['gold', 120, '#f3ead8', tile, '#ffe7b0', 'goldsmith', '#3a2a12'], ['perfume', 160, '#efe4f1', tile, '#ffe9f4', 'perfumer', '#3a1f3f'], ['karak', 200, '#f1e2cc', woodF, '#ffd39a', 'karak', '#5a3218'],
      ['baqala', 240, '#d6dfd0', tile, '#f2fff0', 'grocer', '#e9ecef'], ['shawarma', 280, '#f6e6d6', tile, '#ffe2c0', 'shawarma', '#9a3b22'], ['juice', 320, '#fff1dc', tile, '#fff2d8', 'juicer', '#e07a16']];
    for (const [id, cz, wall, fl, light, role, col] of defs) { const r = shopRoom(id, cz, wall, fl, light); counter(r, col);
      if (id === 'gold') for (let k = 0; k < 6; k++) box(0.9, 0.08, 0.5, goldM, r.cx - 2.5 + k, 1.12, r.cz + 3.6);
      if (id === 'perfume') for (let k = 0; k < 10; k++) { const b = add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.35, 8), new THREE.MeshPhysicalMaterial({ color: ['#c9a24a', '#7b2d8b', '#1d6fa3'][k % 3], metalness: 0.4, roughness: 0.1 }))); b.position.set(r.cx - 2.6 + k * 0.58, 1.23, r.cz + 3.6); }
      if (id === 'baqala') { shelf(r.cx - 5, r.cz - 1, ['#d7263d', '#f5c400', '#1f7a3a', '#2457a6', '#f08a24', '#ffffff']); shelf(r.cx + 4, r.cz - 1, ['#8a5a2b', '#e9e2d0', '#d7263d', '#2a9d8f']); W.solids.push({ x0: r.cx - 7, x1: r.cx - 3, z0: r.cz - 1.4, z1: r.cz - 0.6, y0: -1, y1: 3 }, { x0: r.cx + 2, x1: r.cx + 6, z0: r.cz - 1.4, z1: r.cz - 0.6, y0: -1, y1: 3 }); }
      if (id === 'shawarma') { const sp = add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 1.1, 14), new THREE.MeshStandardMaterial({ color: '#a9652c', roughness: 0.8 }))); sp.position.set(r.cx + 2, 1.6, r.cz + 3.7); D.spit = sp; }
      sign({ gold: 'GOLD · ذهب', perfume: 'OUD · عود', karak: 'KARAK · كرك', baqala: 'BAQALA · بقالة', shawarma: 'SHAWARMA · شاورما', juice: 'JUICE · عصير' }[id], col, '#ffffff', 6, 0.9, r.cx, 3.6, r.cz + 6.8, Math.PI);
      r.npcs = [{ x: r.cx, z: r.cz + 5, yaw: Math.PI, role }]; } }

  // ---------- moving bits ----------
  W.updateDubai = (dt, t) => {
    for (const tr of D.trains) { if (tr.wait > 0) { tr.wait -= dt; continue; } const z = tr.g.position.z + tr.dir * 18 * dt; tr.g.position.z = z;
      for (const s of tr.stops) if (Math.abs(z - s) < 0.5 && !tr.at) { tr.wait = 6; tr.at = s; } if (tr.at != null && Math.abs(z - tr.at) > 2) tr.at = null;
      if (z > tr.b) { tr.dir = -1; tr.wait = 4; } if (z < tr.a) { tr.dir = 1; tr.wait = 4; } }
    for (const b of D.boats) { b.g.position.y = Math.sin(t * 0.9 + b.p) * 0.25; b.g.rotation.z = Math.sin(t * 0.7 + b.p) * 0.05; }
    if (D.foam) D.foam.material.opacity = 0.4 + Math.sin(t * 0.8) * 0.15; if (D.spit) D.spit.rotation.y += dt * 0.8;
    if (D.seaWaves) { D.seaWaves.offset.set(t * 0.004, t * 0.009); D.lakeWaves.offset.set(-t * 0.006, t * 0.004); } };
  return D;
}
// merge several plain geometries (same attributes) into one
function mergeList(list) { let n = 0; const gs = list.map(g => { const q = g.index ? g.toNonIndexed() : g; n += q.attributes.position.count; return q; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let o = 0;
  for (const g of gs) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return out; }
