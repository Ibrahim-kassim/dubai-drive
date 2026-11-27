// The static world: sky, ground, roads, the tower (with lobby and top deck), city towers, the mall and its shops.
import * as THREE from 'three';
import { planDubai, buildDubai, COR } from './dubai.js';
import { TAU, rand, LAKE_R, ISLAND_R, RING_R, RING_W, LANE, MED, BLVD, CROSS, WORLD, STUNT, TOWER_H, SPIRE_H, DECK_Y, DECK_R0, DECK_R1, MALL, INTERIOR_X } from './config.js';

export function buildWorld(scene, renderer, MOBILE) {
  const W = { NIGHTMATS: [], NIGHTONLY: [], towers: [], solids: [], doors: [], jets: [], rooms: {} }; planDubai(W);
  // two lights shared by all the rooms: they move into the room you are in (few lights = fast shaders)
  W.roomLights = [new THREE.PointLight('#fff', 0, 40, 1.6), new THREE.PointLight('#fff', 0, 30, 1.6)]; for (const l of W.roomLights) scene.add(l);
  W.lightRoom = rm => { const [a, b] = W.roomLights; if (!rm) { a.intensity = b.intensity = 0; return; } a.color.set(rm.light); b.color.set(rm.light); a.position.set(rm.cx, rm.h - 0.6, rm.cz); b.position.set(rm.cx + rm.w / 4, rm.h - 0.6, rm.cz - rm.d / 4); a.distance = Math.max(rm.w, rm.d) * 1.6; b.distance = Math.max(rm.w, rm.d); const big = rm.w > 25; a.intensity = big ? 60 : 26; b.intensity = big ? 30 : 12; };
  const nightMat = (m, day, night) => { m.userData.day = day; m.userData.night = night; W.NIGHTMATS.push(m); return m; };
  const add = (o) => { scene.add(o); return o; };

  // ---------- sky + lights ----------
  const sunDir = new THREE.Vector3(-0.55, 0.12, 0.83).normalize();
  const skyU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: sunDir }, sunK: { value: 1 }, stars: { value: 0 } };
  W.sky = add(new THREE.Mesh(new THREE.SphereGeometry(4500, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top, mid, hor, sunDir; uniform float sunK, stars; varying vec3 vD;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      void main(){ float h = vD.y; vec3 c = mix(hor, mid, smoothstep(0.0, 0.18, h)); c = mix(c, top, smoothstep(0.14, 0.6, h));
        if (h < 0.0) c = mix(hor, hor * 0.35, smoothstep(0.0, -0.2, h));
        float s = max(dot(vD, sunDir), 0.0); c += sunK * (vec3(1.0,0.8,0.55) * pow(s, 900.0) * 9.0 + vec3(1.0,0.55,0.3) * pow(s, 9.0) * 0.5);
        vec2 g = floor(vec2(atan(vD.z, vD.x) * 300.0, vD.y * 300.0)); c += stars * step(0.9975, h21(g)) * smoothstep(0.08, 0.4, h) * 0.9;
        gl_FragColor = vec4(c, 1.0); }` })));
  W.sky.renderOrder = -1; W.skyU = skyU; W.sunDir = sunDir;
  W.hemi = add(new THREE.HemisphereLight('#ffd2a8', '#4a3a30', 1.0));
  W.sun = new THREE.DirectionalLight('#ffbe85', 3.2); W.sun.castShadow = true; W.sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
  Object.assign(W.sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 900 }); W.sun.shadow.bias = -0.0004; W.sun.shadow.normalBias = 0.06; scene.add(W.sun, W.sun.target);

  // ---------- textures ----------
  const tex = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  W.tex = tex;
  const noise = (x, w, h, base, n, a) => { x.fillStyle = base; x.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { const g = rand(); x.fillStyle = `rgba(${a[0] + g * a[3] | 0},${a[1] + g * a[3] | 0},${a[2] + g * a[3] | 0},${0.25 + rand() * 0.4})`; x.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1 + rand() * 2); } };
  const sandTex = tex(512, 512, (x, w, h) => { noise(x, w, h, '#d2a874', 26000, [170, 130, 85, 60]);
    for (let k = 0; k < 40; k++) { x.strokeStyle = `rgba(150,110,70,${0.05 + rand() * 0.06})`; x.lineWidth = 2 + rand() * 4; x.beginPath(); const y0 = rand() * h; x.moveTo(0, y0); for (let u = 0; u <= w; u += 32) x.lineTo(u, y0 + Math.sin(u / 60 + k) * 10); x.stroke(); } });
  sandTex.repeat.set(160, 160);
  const tiles = (base, line, n = 32) => tex(256, 256, (x, w, h) => { noise(x, w, h, base, 3000, [170, 160, 140, 40]); x.strokeStyle = line; x.lineWidth = 2;
    for (let p = 0; p <= w; p += n) { x.beginPath(); x.moveTo(p, 0); x.lineTo(p, h); x.stroke(); x.beginPath(); x.moveTo(0, p); x.lineTo(w, p); x.stroke(); } });
  const paveTex = tiles('#cdbfa8', 'rgba(90,80,65,.3)'); paveTex.repeat.set(40, 40);
  const roadTex = lanes => tex(64 * lanes, 512, (x, w, h) => { noise(x, w, h, '#2a2b30', 4000 * lanes, [28, 28, 32, 26]);
    x.fillStyle = 'rgba(240,236,225,.9)'; x.fillRect(4, 0, 4, h); x.fillRect(w - 8, 0, 4, h); for (let k = 1; k < lanes; k++) for (let y = 0; y < h; y += 64) x.fillRect(k * 64 - 2, y + 10, 4, 30); });
  function glassFacade(tint, mull, cols, rows, lit, warm) {
    const map = tex(512, 1024, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, tint[0]); g.addColorStop(1, tint[1]); x.fillStyle = g; x.fillRect(0, 0, w, h);
      const cw = w / cols, rh = h / rows; x.fillStyle = mull; for (let c = 0; c <= cols; c++) x.fillRect(c * cw - 2, 0, 4, h); for (let r = 0; r <= rows; r++) x.fillRect(0, r * rh - 1.5, w, 3);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (rand() < 0.25) { x.fillStyle = `rgba(255,255,255,${0.03 + rand() * 0.06})`; x.fillRect(c * cw + 2, r * rh + 2, cw - 4, rh - 4); } });
    const emi = tex(512, 1024, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); const cw = w / cols, rh = h / rows;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (rand() < lit) { const k = 0.5 + rand() * 0.5, wm = rand() < warm;
        x.fillStyle = wm ? `rgb(${255 * k | 0},${200 * k | 0},${120 * k | 0})` : `rgb(${170 * k | 0},${205 * k | 0},${255 * k | 0})`; x.fillRect(c * cw + 3, r * rh + 3, cw - 6, rh - 6); } });
    return nightMat(new THREE.MeshStandardMaterial({ map, emissiveMap: emi, emissive: '#ffffff', metalness: 0.75, roughness: 0.18, envMapIntensity: 1.2 }), 0.0, 1.25);
  }
  const GLASS = [glassFacade(['#5f7f9c', '#22384f'], '#c7ccd2', 8, 26, 0.32, 0.6), glassFacade(['#8aa6b8', '#3b5568'], '#e6e8ea', 10, 30, 0.28, 0.4),
    glassFacade(['#3c5a6d', '#132433'], '#9aa3ab', 7, 22, 0.35, 0.7), glassFacade(['#a58c6e', '#5a4632'], '#e9dfcf', 9, 24, 0.3, 0.85), glassFacade(['#6d8f8c', '#22403e'], '#cfd8d6', 12, 34, 0.3, 0.5)];

  const merged = (list, mat, shadows = true) => {
    let n = 0; const gs = list.map(g => { const gi = g.index ? g.toNonIndexed() : g; n += gi.attributes.position.count; return gi; });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let o = 0;
    for (const g of gs) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const m = new THREE.Mesh(out, mat); m.castShadow = m.receiveShadow = shadows; scene.add(m); return m; };
  const place = (g, x, y, z, ry = 0) => { const d = new THREE.Object3D(); d.position.set(x, y, z); d.rotation.y = ry; d.updateMatrix(); g.applyMatrix4(d.matrix); return g; };
  const box = (w, h, d, mat, x, y, z, ry = 0, shadow = true) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = shadow; scene.add(m); return m; };
  const solid = (x0, x1, z0, z1, y0 = -1, y1 = 1e4) => W.solids.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0, y1 });
  W.box = box; W.solid = solid;
  const signTex = (text, bg, fg, w = 512, h = 128, font = 'bold 64px system-ui') => tex(w, h, (x) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h / 2 + 4); });
  const sign = (text, bg, fg, w, h, x, y, z, ry, glow = 1.6) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), nightMat(new THREE.MeshStandardMaterial({ map: signTex(text, bg, fg), emissiveMap: signTex(text, '#000', fg), emissive: '#ffffff', roughness: 0.5 }), 0.4, glow)); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m; };

  // ---------- ground, lake, roads ----------
  const ground = add(new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), new THREE.MeshStandardMaterial({ map: sandTex, roughness: 1 }))); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  const plaza = add(new THREE.Mesh(new THREE.CircleGeometry(RING_R + 60, 96), new THREE.MeshStandardMaterial({ map: paveTex, roughness: 0.95 }))); plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.04; plaza.receiveShadow = true;
  W.waterMat = new THREE.MeshPhysicalMaterial({ color: '#0f3d52', metalness: 0.1, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6 });
  const water = add(new THREE.Mesh(new THREE.RingGeometry(ISLAND_R - 2, LAKE_R, 96), W.waterMat)); water.rotation.x = -Math.PI / 2; water.position.y = 0.12;
  const lakeEdge = add(new THREE.Mesh(new THREE.TorusGeometry(LAKE_R, 0.9, 8, 120), new THREE.MeshStandardMaterial({ color: '#d9cfbd', roughness: 0.8 }))); lakeEdge.rotation.x = Math.PI / 2; lakeEdge.position.y = 0.3;
  { const t = roadTex(4); t.repeat.set(1, 60); const g = new THREE.RingGeometry(RING_R - RING_W / 2, RING_R + RING_W / 2, 220, 1), uv = g.attributes.uv, pos = g.attributes.position;
    for (let i = 0; i < uv.count; i++) { const px = pos.getX(i), py = pos.getY(i); uv.setXY(i, (Math.hypot(px, py) - (RING_R - RING_W / 2)) / RING_W, (Math.atan2(py, px) + Math.PI) / TAU); }
    const m = add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }))); m.rotation.x = -Math.PI / 2; m.position.y = 0.08; m.receiveShadow = true; }
  const straightRoad = (x0, z0, x1, z1, w, lanes) => { const len = Math.hypot(x1 - x0, z1 - z0), t = roadTex(lanes); t.repeat.set(1, len / 40);
    const m = add(new THREE.Mesh(new THREE.PlaneGeometry(w, len), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }))); m.rotation.x = -Math.PI / 2; m.rotation.z = -Math.atan2(x1 - x0, z1 - z0);
    m.position.set((x0 + x1) / 2, 0.07, (z0 + z1) / 2); m.receiveShadow = true; };
  for (const [a, b] of [[BLVD.z0, -RING_R - RING_W / 2 + 2], [RING_R + RING_W / 2 - 2, BLVD.z1]]) for (const s of [-1, 1]) straightRoad(s * (MED / 2 + (BLVD.w - MED) / 4), a, s * (MED / 2 + (BLVD.w - MED) / 4), b, (BLVD.w - MED) / 2, 3);
  for (const [a, b] of [[CROSS.x0, -RING_R - RING_W / 2 + 2], [RING_R + RING_W / 2 - 2, CROSS.x1]]) straightRoad(a, CROSS.z, b, CROSS.z, CROSS.w, 4);
  const sideMat = new THREE.MeshStandardMaterial({ map: paveTex.clone(), roughness: 0.95 }); sideMat.map.repeat.set(2, 200);
  for (const [a, b] of [[BLVD.z0, -RING_R - RING_W / 2], [RING_R + RING_W / 2, BLVD.z1]]) { box(MED, 0.4, Math.abs(b - a), new THREE.MeshStandardMaterial({ color: '#cfc4b0', roughness: 0.9 }), 0, 0.2, (a + b) / 2, 0, false);
    for (const s of [-1, 1]) box(6, 0.18, Math.abs(b - a), sideMat, s * (BLVD.w / 2 + 3), 0.09, (a + b) / 2, 0, false); }
  for (const [a, b] of [[CROSS.x0, -RING_R - RING_W / 2], [RING_R + RING_W / 2, CROSS.x1]]) for (const s of [-1, 1]) box(Math.abs(b - a), 0.18, 5, sideMat, (a + b) / 2, 0.09, s * (CROSS.w / 2 + 2.5), 0, false);

  // ---------- the tower ----------
  const burjGlass = nightMat(new THREE.MeshStandardMaterial({ map: tex(256, 1024, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#9fb3c4'); g.addColorStop(0.5, '#d9e2ea'); g.addColorStop(1, '#8aa0b3'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.fillStyle = 'rgba(70,90,110,.55)'; for (let r = 0; r < h; r += 8) x.fillRect(0, r, w, 3); x.fillStyle = 'rgba(255,255,255,.55)'; for (let c = 0; c < w; c += 16) x.fillRect(c, 0, 3, h); }),
    emissiveMap: tex(256, 1024, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); for (let r = 0; r < h; r += 8) for (let c = 0; c < w; c += 16) if (rand() < 0.55) { const k = 0.55 + rand() * 0.45; x.fillStyle = `rgb(${255 * k | 0},${236 * k | 0},${200 * k | 0})`; x.fillRect(c + 3, r + 3, 12, 4); } }),
    emissive: '#ffffff', metalness: 0.85, roughness: 0.16, envMapIntensity: 1.4 }), 0.0, 1.6);
  const metalM = new THREE.MeshStandardMaterial({ color: '#e8edf2', metalness: 0.9, roughness: 0.25 });
  { const STEPS = 27, tierH = TOWER_H / STEPS, wingW = 26, glass = [], fins = [];
    glass.push(place(new THREE.CylinderGeometry(9, 22, TOWER_H, 6, 1), 0, TOWER_H / 2, 0));
    for (let w = 0; w < 3; w++) { const ang = Math.PI / 2 + w * TAU / 3; let len = 58;
      for (let k = 0; k < STEPS; k++) { if (k > 0 && k % 3 === w) len *= 0.86; if (len < 9) break; const top = (k + 1) * tierH, ww = wingW * (1 - 0.35 * k / STEPS);
        const g = new THREE.BoxGeometry(ww, tierH, len), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (len / 40), uv.getY(i) * (tierH / 60) + k * 0.13);
        glass.push(place(g, Math.cos(ang) * len / 2, top - tierH / 2, Math.sin(ang) * len / 2, -ang + Math.PI / 2));
        glass.push(place(new THREE.CylinderGeometry(ww / 2, ww / 2, tierH, 16, 1, false, 0, Math.PI), Math.cos(ang) * len, top - tierH / 2, Math.sin(ang) * len, -ang));
        fins.push(place(new THREE.BoxGeometry(0.8, tierH, 2.2), Math.cos(ang) * (len + ww / 2 - 0.2), top - tierH / 2, Math.sin(ang) * (len + ww / 2 - 0.2), -ang + Math.PI / 2)); } }
    merged(glass, burjGlass); fins.push(place(new THREE.CylinderGeometry(0.6, 8, SPIRE_H, 12), 0, TOWER_H + SPIRE_H / 2 - 10, 0)); merged(fins, metalM);
    const tip = add(new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 1.2, 0.8), toneMapped: false }))); tip.position.y = TOWER_H + SPIRE_H - 8;
    const led = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 2.4, 4.0), toneMapped: false });
    for (let w = 0; w < 3; w++) { const ang = Math.PI / 2 + w * TAU / 3 + Math.PI / 3, s = add(new THREE.Mesh(new THREE.BoxGeometry(1.2, TOWER_H * 0.92, 1.2), led)); s.position.set(Math.cos(ang) * 13, TOWER_H * 0.46, Math.sin(ang) * 13); W.NIGHTONLY.push(s); }
    const pod = add(new THREE.Mesh(new THREE.CylinderGeometry(ISLAND_R - 2, ISLAND_R, 6, 6), new THREE.MeshStandardMaterial({ color: '#cfc7b8', roughness: 0.7 }))); pod.position.y = 3; pod.receiveShadow = pod.castShadow = true; }
  // footbridge across the lake to the tower entrance (south side)
  { const bz0 = -LAKE_R - 1, bz1 = -ISLAND_R + 3, deck = new THREE.MeshStandardMaterial({ map: tiles('#e6dccb', 'rgba(120,100,80,.35)', 64), roughness: 0.8 });
    box(8, 0.5, bz1 - bz0, deck, 0, 0.35, (bz0 + bz1) / 2, 0, true); for (const s of [-1, 1]) box(0.25, 1.1, bz1 - bz0, new THREE.MeshPhysicalMaterial({ color: '#cfe6f2', transparent: true, opacity: 0.35, roughness: 0.05 }), s * 4, 1.1, (bz0 + bz1) / 2, 0, false);
    const door = box(6, 4.5, 0.4, nightMat(new THREE.MeshStandardMaterial({ color: '#2a3340', emissive: new THREE.Color(1, 0.85, 0.6), metalness: 0.6, roughness: 0.2 }), 0.15, 1.2), 0, 2.6, -ISLAND_R + 1.6, 0, false);
    sign('ENTRANCE · مدخل', '#1b2230', '#ffd37a', 8, 1.4, 0, 5.8, -ISLAND_R + 1.35, Math.PI);
    W.bridge = { x0: -4, x1: 4, z0: bz0, z1: bz1 }; W.doors.push({ x: 0, z: -ISLAND_R + 0.2, y: 0, r: 3, label: ['Enter the tower', 'ادخل البرج'], to: 'lobby' }); }

  // ---------- fountains + stunt ----------
  const jetMat = nightMat(new THREE.MeshStandardMaterial({ color: '#dff3ff', emissive: new THREE.Color(0.75, 0.88, 1.0), transparent: true, opacity: 0.5, depthWrite: false }), 0.2, 0.85);
  const jetGeo = new THREE.CylinderGeometry(0.22, 1.0, 1, 8, 1, true); jetGeo.translate(0, 0.5, 0);
  for (let k = 0; k < 90; k++) { const a = Math.PI * 0.15 + (k / 90) * Math.PI * 0.7, r = 92 + Math.sin(k * 0.7) * 10, m = add(new THREE.Mesh(jetGeo, jetMat)); m.position.set(Math.cos(a) * r, 0.2, Math.sin(a) * r); W.jets.push({ m, k, a, big: 28 }); }
  const rampMat = new THREE.MeshStandardMaterial({ map: tex(256, 64, (x, w, h) => { for (let k = 0; k < 16; k++) { x.fillStyle = k % 2 ? '#141414' : '#f2b705'; x.beginPath(); x.moveTo(k * 32 - 32, h); x.lineTo(k * 32, 0); x.lineTo(k * 32 + 32, 0); x.lineTo(k * 32, h); x.fill(); } }), roughness: 0.55 });
  const rampMesh = (xa, xb, up) => { const L = xb - xa, s = new THREE.Shape(); if (up) { s.moveTo(0, 0); s.lineTo(L, 0); s.lineTo(L, STUNT.h); } else { s.moveTo(0, 0); s.lineTo(L, 0); s.lineTo(0, STUNT.h); } s.closePath();
    const m = add(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: STUNT.hw * 2, bevelEnabled: false }), [rampMat, new THREE.MeshStandardMaterial({ color: '#3a3b40', roughness: 0.7 })])); m.position.set(xa, 0.02, CROSS.z - STUNT.hw); m.castShadow = m.receiveShadow = true; };
  rampMesh(STUNT.x0, STUNT.x1, true); rampMesh(STUNT.x2, STUNT.x3, false);
  { const pool = add(new THREE.Mesh(new THREE.BoxGeometry(STUNT.x2 - STUNT.x1, 0.2, STUNT.bw * 2), W.waterMat)); pool.position.set((STUNT.x1 + STUNT.x2) / 2, 0.25, CROSS.z);
    const wallM = new THREE.MeshStandardMaterial({ color: '#e6ddcc', roughness: 0.8 });
    for (const [w, d, x, z] of [[STUNT.x2 - STUNT.x1, 0.6, (STUNT.x1 + STUNT.x2) / 2, CROSS.z - STUNT.bw], [STUNT.x2 - STUNT.x1, 0.6, (STUNT.x1 + STUNT.x2) / 2, CROSS.z + STUNT.bw], [0.6, STUNT.bw * 2, STUNT.x1, CROSS.z], [0.6, STUNT.bw * 2, STUNT.x2, CROSS.z]]) box(w, 0.7, d, wallM, x, 0.35, z);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const m = add(new THREE.Mesh(jetGeo, jetMat)); m.position.set(STUNT.x1 + 3 + i * 5.3, 0.3, CROSS.z - 6 + j * 6); W.jets.push({ m, k: 200 + i * 3 + j, a: i + j, big: 3.4 }); } }
  W.fountainAt = t => { for (const j of W.jets) j.m.scale.set(1, Math.max(0.1, j.big * (1 + 0.92 * Math.sin(t * 1.6 + j.k * 0.35) * Math.sin(t * 0.37 + j.a * 3))), 1); };

  // ---------- the mall (3 shops) ----------
  { const { x0, x1, z0, z1, h } = MALL, wallM = new THREE.MeshStandardMaterial({ color: '#e9e1d2', roughness: 0.7 }), glassM = nightMat(new THREE.MeshStandardMaterial({ color: '#33566b', emissive: new THREE.Color(1, 0.86, 0.62), metalness: 0.6, roughness: 0.12 }), 0.05, 0.9);
    box(x1 - x0, h, z1 - z0, wallM, (x0 + x1) / 2, h / 2, (z0 + z1) / 2); solid(x0, x1 + 0.3, z0, z1, -1, h);
    box(0.3, h * 0.55, z1 - z0 - 6, glassM, x1 + 0.2, h * 0.3, (z0 + z1) / 2, 0, false);
    box(8, 1, z1 - z0 + 10, new THREE.MeshStandardMaterial({ color: '#c9b48e', roughness: 0.6 }), x1 + 3.5, h * 0.62, (z0 + z1) / 2);           // canopy
    sign('THE GRAND MALL', '#ffffff', '#1d2b3a', 40, 5, x1 + 0.4, h - 3.4, (z0 + z1) / 2, Math.PI / 2, 1.4);
    const plz = add(new THREE.Mesh(new THREE.PlaneGeometry(60, z1 - z0 + 40), new THREE.MeshStandardMaterial({ map: paveTex.clone(), roughness: 0.95 }))); plz.material.map.repeat.set(6, 10); plz.rotation.x = -Math.PI / 2; plz.position.set(x1 + 30, 0.05, (z0 + z1) / 2); plz.receiveShadow = true;
    const SHOPS = [['cafe', 'CAFÉ · قهوة', '#7a4a2b', z0 + 16], ['fashion', 'FASHION · أزياء', '#b0215d', (z0 + z1) / 2], ['phones', 'PHONES · موبايلات', '#1b6fd1', z1 - 16]];
    for (const [id, label, col, z] of SHOPS) { sign(label, col, '#ffffff', 12, 2.2, x1 + 0.45, 7.2, z, Math.PI / 2, 2.2);
      box(0.35, 4.2, 4.2, nightMat(new THREE.MeshStandardMaterial({ color: '#1e2530', emissive: new THREE.Color(1, 0.9, 0.7), metalness: 0.5, roughness: 0.2 }), 0.2, 1.4), x1 + 0.3, 2.1, z, 0, false);
      W.doors.push({ x: x1 + 1.8, z, y: 0, r: 2.6, label: [`Enter ${id === 'cafe' ? 'the café' : id === 'fashion' ? 'the fashion shop' : 'the phone shop'}`, 'ادخل المحل'], to: id }); }
    W.mallFront = { x: x1 + 6, z0: z0 + 4, z1: z1 - 4 }; }

  // ---------- city towers (merged) + footprints ----------
  const buckets = GLASS.map(() => []), spires = [];
  const tower = (x, z, w, d, h, mi, round) => {
    const g = round ? new THREE.CylinderGeometry(w / 2, w / 2, h, 24, 1) : new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, ou = Math.floor(rand() * 8) / 8, ov = Math.floor(rand() * 6) / 26;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (round ? w * 3.14 : Math.max(w, d)) / 30 + ou, uv.getY(i) * h / 90 + ov);
    buckets[mi].push(place(g, x, h / 2, z));
    const top = rand(); if (top < 0.3 && !round) { const g2 = new THREE.BoxGeometry(w * 0.68, h * 0.07, d * 0.68), u2 = g2.attributes.uv; for (let i = 0; i < u2.count; i++) u2.setXY(i, u2.getX(i) * w / 40 + ou, u2.getY(i) * h / 1200 + ov); buckets[mi].push(place(g2, x, h * 1.035, z)); if (rand() < 0.6) spires.push(place(new THREE.CylinderGeometry(0.35, 1.3, h * 0.2, 6), x, h * 1.07 + h * 0.1, z)); }
    else if (top < 0.48) spires.push(place(new THREE.CylinderGeometry(0.3, 1.1, h * 0.16, 6), x + (round ? 0 : w * 0.2), h + h * 0.08, z));
    W.towers.push(round ? { x, z, r: w / 2 + 0.6, h, kind: 'tower' } : { x, z, hw: w / 2 + 0.6, hd: d / 2 + 0.6, h, kind: 'tower' }); };
  const inMall = (x, z, r) => x > MALL.x0 - 40 - r && x < MALL.x1 + 70 + r && z > MALL.z0 - 40 - r && z < MALL.z1 + 40 + r;
  const occupied = (x, z, r) => W.isReserved(x, z, r) || Math.hypot(x, z) < RING_R + 70 + r || Math.abs(x) < BLVD.w / 2 + 16 + r || Math.abs(z) < CROSS.w / 2 + 14 + r || inMall(x, z, r);
  for (let k = 0; k < 520; k++) { const ang = rand() * TAU, dist = 300 + Math.pow(rand(), 1.3) * 1100, x = Math.cos(ang) * dist, z = Math.sin(ang) * dist, w = 26 + rand() * 30, d = 26 + rand() * 30;
    if (occupied(x, z, Math.max(w, d) / 2)) continue; const near = Math.exp(-((dist - 300) ** 2) / (2 * 420 * 420)); tower(x, z, w, d, 40 + rand() * 90 + near * (rand() * 260), rand() * GLASS.length | 0, rand() < 0.18); }
  for (const s of [-1, 1]) for (let z = -880; z < 880; z += 52 + rand() * 30) { if (Math.abs(z) < RING_R + 90) continue; const w = 30 + rand() * 18, x = s * (BLVD.w / 2 + 26 + w / 2 + rand() * 10), d = w * (0.8 + rand() * 0.4), h = 110 + rand() * 230, mi = rand() * GLASS.length | 0, rd = rand() < 0.15; if (W.isReserved(x, z, w / 2)) continue; tower(x, z, w, d, h, mi, rd); }
  buckets.forEach((b, i) => b.length && merged(b, GLASS[i])); if (spires.length) merged(spires, metalM);
  { const duneMat = new THREE.MeshStandardMaterial({ color: '#c79a66', roughness: 1, flatShading: true });
    for (let k = 0; k < 46; k++) { const a = k / 46 * TAU + rand() * 0.1, rr = 2300 + rand() * 600, hh = 50 + rand() * 90, m = add(new THREE.Mesh(new THREE.SphereGeometry(300 + rand() * 260, 10, 6, 0, TAU, 0, Math.PI / 2), duneMat)); m.scale.y = hh / 300; m.position.set(Math.cos(a) * rr, -2, Math.sin(a) * rr); if (m.position.z > 500) m.visible = false; } }

  // ---------- palms + street lights ----------
  const tm = new THREE.Matrix4(), tq = new THREE.Quaternion(), tv = new THREE.Vector3(), ts = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  W.palms = { list: [] };
  { const pts = [];
    pts.push(...W.extraPalms);
    for (let k = 0; k < 64; k++) { const a = k / 64 * TAU; if (Math.abs(a - Math.PI * 1.5) > 0.08) pts.push([Math.cos(a) * (LAKE_R + 14), Math.sin(a) * (LAKE_R + 14), 0.9 + rand() * 0.3]); pts.push([Math.cos(a + 0.05) * (RING_R + RING_W / 2 + 12), Math.sin(a + 0.05) * (RING_R + RING_W / 2 + 12), 0.9 + rand() * 0.3]); }
    for (const s of [-1, 1]) for (let x = CROSS.x0; x < CROSS.x1; x += 24) if (Math.abs(x) > RING_R + RING_W && (x < STUNT.x0 - 8 || x > STUNT.x3 + 8)) pts.push([x, s * (CROSS.w / 2 + 7.5), 0.85 + rand() * 0.3]);
    for (let z = MALL.z0 - 10; z <= MALL.z1 + 10; z += 16) pts.push([MALL.x1 + 22, z, 0.9 + rand() * 0.2]);
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 9, 7, 6); { const p = trunkGeo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 4.5; p.setX(i, p.getX(i) + Math.sin(y * 0.18) * 0.5); } trunkGeo.translate(0, 4.5, 0); }
    const fr = []; for (let k = 0; k < 9; k++) { const g = new THREE.PlaneGeometry(1.1, 5.2, 1, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 2.6; p.setY(i, y); p.setZ(i, -0.06 * y * y); p.setX(i, p.getX(i) * (1 - y / 6)); }
      g.rotateX(-1.0); g.rotateY(k / 9 * TAU); g.translate(0, 9, 0); g.computeVertexNormals(); fr.push(g.toNonIndexed()); }
    const frondGeo = new THREE.BufferGeometry(); { let n = 0; fr.forEach(g => n += g.attributes.position.count); const P = new Float32Array(n * 3), N = new Float32Array(n * 3); let o = 0; fr.forEach(g => { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; });
      frondGeo.setAttribute('position', new THREE.BufferAttribute(P, 3)); frondGeo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); }
    const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: '#7a5a3c', roughness: 1 }), pts.length), fronds = new THREE.InstancedMesh(frondGeo, new THREE.MeshStandardMaterial({ color: '#3d6b2e', roughness: 0.9, side: THREE.DoubleSide }), pts.length);
    pts.forEach(([x, z, s], k) => { tq.setFromAxisAngle(UP, rand() * 6); tm.compose(tv.set(x, 0.3, z), tq, ts.set(s, s, s)); trunks.setMatrixAt(k, tm); fronds.setMatrixAt(k, tm); fronds.setColorAt(k, new THREE.Color().setHSL(0.24 + rand() * 0.06, 0.45, 0.24 + rand() * 0.08));
      const fp = { x, z, r: 0.45 * s, h: 9 * s, kind: 'palm', i: k }; W.towers.push(fp); W.palms.list.push({ x, z, s, rot: tq.clone(), fp, a: 0, av: 0, ax: new THREE.Vector3(1, 0, 0), hp: 14, fall: false, active: false }); });
    trunks.castShadow = fronds.castShadow = true; scene.add(trunks, fronds); W.palms.trunks = trunks; W.palms.fronds = fronds; }
  { const pts = [];
    for (const s of [-1, 1]) for (let z = BLVD.z0; z < BLVD.z1; z += 30) if (Math.abs(z) > RING_R + RING_W + 6) pts.push([s * (BLVD.w / 2 + 1.5), z, s > 0 ? -Math.PI / 2 : Math.PI / 2]);
    pts.push(...W.extraLamps);
    for (let k = 0; k < 56; k++) { const a = k / 56 * TAU; pts.push([Math.cos(a) * (RING_R + RING_W / 2 + 1.5), Math.sin(a) * (RING_R + RING_W / 2 + 1.5), -a + Math.PI]); }
    const poleGeo = new THREE.CylinderGeometry(0.12, 0.17, 10, 6); poleGeo.translate(0, 5, 0); const headGeo = new THREE.BoxGeometry(0.5, 0.18, 1.8); headGeo.translate(0, 9.9, 1.0);
    const poles = new THREE.InstancedMesh(poleGeo, new THREE.MeshStandardMaterial({ color: '#cfd3d8', metalness: 0.7, roughness: 0.35 }), pts.length), heads = new THREE.InstancedMesh(headGeo, nightMat(new THREE.MeshStandardMaterial({ color: '#dcdcdc', emissive: new THREE.Color(1, 0.72, 0.4) }), 0, 3), pts.length);
    pts.forEach(([x, z, a], k) => { tq.setFromAxisAngle(UP, a); tm.compose(tv.set(x, 0.3, z), tq, ts.set(1, 1, 1)); poles.setMatrixAt(k, tm); heads.setMatrixAt(k, tm); W.towers.push({ x, z, r: 0.25, h: 10, kind: 'lamp' }); }); scene.add(poles, heads);
    const poolTex = tex(128, 128, (x, w, h) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,190,120,1)'); g.addColorStop(0.5, 'rgba(255,160,90,.4)'); g.addColorStop(1, 'rgba(255,140,70,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
    const pg = new THREE.PlaneGeometry(16, 16); pg.rotateX(-Math.PI / 2);
    const pools = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }), pts.length);
    pts.forEach(([x, z, a], k) => { tm.compose(tv.set(x + Math.sin(a) * 4, 0.15, z + Math.cos(a) * 4), tq.identity(), ts.set(1, 1, 1)); pools.setMatrixAt(k, tm); }); pools.renderOrder = 2; scene.add(pools); W.NIGHTONLY.push(pools); }

  // ---------- the observation deck (outside, high on the tower) ----------
  { const floor = add(new THREE.Mesh(new THREE.RingGeometry(DECK_R0 - 1, DECK_R1, 96), new THREE.MeshStandardMaterial({ map: tiles('#d8d2c6', 'rgba(100,90,80,.3)', 64), roughness: 0.7, side: THREE.DoubleSide }))); floor.rotation.x = -Math.PI / 2; floor.position.y = DECK_Y; floor.receiveShadow = true;
    const under = add(new THREE.Mesh(new THREE.CylinderGeometry(DECK_R1, DECK_R0, 2.5, 96, 1, true), new THREE.MeshStandardMaterial({ color: '#9aa7b3', metalness: 0.7, roughness: 0.3, side: THREE.DoubleSide }))); under.position.y = DECK_Y - 1.3;
    const rail = add(new THREE.Mesh(new THREE.CylinderGeometry(DECK_R1, DECK_R1, 1.4, 96, 1, true), new THREE.MeshPhysicalMaterial({ color: '#d8eef8', transparent: true, opacity: 0.28, roughness: 0.03, side: THREE.DoubleSide }))); rail.position.y = DECK_Y + 0.7;
    const top = add(new THREE.Mesh(new THREE.TorusGeometry(DECK_R1, 0.06, 6, 120), metalM)); top.rotation.x = Math.PI / 2; top.position.y = DECK_Y + 1.42;
    const wall = add(new THREE.Mesh(new THREE.CylinderGeometry(DECK_R0, DECK_R0, 5, 6, 1, true), new THREE.MeshStandardMaterial({ color: '#bfcad3', metalness: 0.7, roughness: 0.25, side: THREE.DoubleSide }))); wall.position.y = DECK_Y + 2.5;
    box(3.2, 3.4, 0.3, nightMat(new THREE.MeshStandardMaterial({ color: '#c9a659', emissive: new THREE.Color(1, 0.8, 0.45), metalness: 0.9, roughness: 0.2 }), 0.2, 1.0), 0, DECK_Y + 1.7, -DECK_R0 - 0.05, 0, false);
    sign('AT THE TOP · على القمة', '#1b2230', '#ffd37a', 9, 1.3, 0, DECK_Y + 4.0, -DECK_R0 - 0.2, Math.PI);
    W.doors.push({ x: 0, z: -DECK_R0 - 1.4, y: DECK_Y, r: 2.6, label: ['Lift down', 'نزول بالمصعد'], to: 'lobby' }); }

  // ---------- interiors (far away, enclosed) ----------
  const room = (id, cx, cz, w, d, h, wallCol, floorTex, light) => {
    const wallM = new THREE.MeshStandardMaterial({ color: wallCol, roughness: 0.6, side: THREE.DoubleSide });
    const fl = add(new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.35, metalness: 0.15 }))); fl.rotation.x = -Math.PI / 2; fl.position.set(cx, 0.02, cz); fl.receiveShadow = true;
    const ce = add(new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.9, side: THREE.DoubleSide }))); ce.rotation.x = Math.PI / 2; ce.position.set(cx, h, cz);
    for (const [ww, dd, x, z] of [[w, 0.3, cx, cz - d / 2], [w, 0.3, cx, cz + d / 2], [0.3, d, cx - w / 2, cz], [0.3, d, cx + w / 2, cz]]) box(ww, h, dd, wallM, x, h / 2, z, 0, false);
    for (let k = 0; k < 6; k++) { const lamp = add(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.06, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.8, 2.4), toneMapped: false }))); lamp.position.set(cx - w / 2 + w * (k % 3 + 0.5) / 3, h - 0.04, cz - d / 4 + d / 2 * (k / 3 | 0)); }
    W.rooms[id] = { cx, cz, h, w, d, light, x0: cx - w / 2 + 0.6, x1: cx + w / 2 - 0.6, z0: cz - d / 2 + 0.6, z1: cz + d / 2 - 0.6 };
    return W.rooms[id];
  };
  const marble = tex(512, 512, (x, w, h) => { x.fillStyle = '#efe9df'; x.fillRect(0, 0, w, h); for (let k = 0; k < 60; k++) { x.strokeStyle = `rgba(150,140,125,${0.06 + rand() * 0.12})`; x.lineWidth = 1 + rand() * 2; x.beginPath(); let px = rand() * w, py = rand() * h; x.moveTo(px, py); for (let i = 0; i < 8; i++) { px += (rand() - 0.5) * 120; py += (rand() - 0.3) * 80; x.lineTo(px, py); } x.stroke(); }
    x.strokeStyle = 'rgba(120,110,95,.35)'; x.lineWidth = 2; for (let p = 0; p <= w; p += 128) { x.beginPath(); x.moveTo(p, 0); x.lineTo(p, h); x.stroke(); x.beginPath(); x.moveTo(0, p); x.lineTo(w, p); x.stroke(); } }); marble.repeat.set(5, 4);
  const wood = tex(256, 256, (x, w, h) => { x.fillStyle = '#8a5a35'; x.fillRect(0, 0, w, h); for (let k = 0; k < 90; k++) { x.strokeStyle = `rgba(60,35,20,${0.1 + rand() * 0.2})`; x.beginPath(); const y = rand() * h; x.moveTo(0, y); x.bezierCurveTo(w / 3, y + rand() * 6, w * 2 / 3, y - rand() * 6, w, y); x.stroke(); } x.fillStyle = 'rgba(0,0,0,.2)'; for (let p = 0; p < h; p += 32) x.fillRect(0, p, w, 2); }); wood.repeat.set(3, 3);
  const gold = new THREE.MeshStandardMaterial({ color: '#c9a659', metalness: 0.9, roughness: 0.25 });
  // lobby
  { const r = room('lobby', INTERIOR_X, 0, 34, 26, 9, '#d8cfc0', marble, '#ffe2b8'), { cx, cz } = r;
    box(12, 1.1, 2, new THREE.MeshStandardMaterial({ color: '#2b2b2e', metalness: 0.4, roughness: 0.3 }), cx, 0.55, cz + 2, 0); solid(cx - 6, cx + 6, cz + 1, cz + 3);
    box(12.2, 0.08, 2.2, gold, cx, 1.14, cz + 2); sign('WELCOME · أهلاً وسهلاً', '#1b2230', '#ffd37a', 10, 1.4, cx, 5.5, cz + 12.8, Math.PI);
    for (const s of [-1, 1]) { box(3.2, 4, 0.3, nightMat(new THREE.MeshStandardMaterial({ color: '#c9a659', emissive: new THREE.Color(1, 0.8, 0.45), metalness: 0.9, roughness: 0.2 }), 0.25, 0.25), cx + s * 5, 2, cz + 12.85); }
    sign('ELEVATOR · المصعد ▲', '#1b2230', '#ffd37a', 6, 0.9, cx, 4.6, cz + 12.8, Math.PI);
    for (const [x, z] of [[cx - 11, cz - 5], [cx + 11, cz - 5]]) { box(4, 0.8, 1.6, new THREE.MeshStandardMaterial({ color: '#f1ece3', roughness: 0.8 }), x, 0.4, z); solid(x - 2, x + 2, z - 0.8, z + 0.8); }
    for (const [x, z] of [[cx - 15, cz + 10], [cx + 15, cz + 10], [cx - 15, cz - 10], [cx + 15, cz - 10]]) { const pot = box(1, 1, 1, gold, x, 0.5, z); const pl = add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 1), new THREE.MeshStandardMaterial({ color: '#2f5e2e', roughness: 0.9, flatShading: true }))); pl.position.set(x, 1.7, z); solid(x - 0.6, x + 0.6, z - 0.6, z + 0.6); }
    box(4, 3.8, 0.3, new THREE.MeshPhysicalMaterial({ color: '#cfe6f2', transparent: true, opacity: 0.4, roughness: 0.05 }), cx, 1.9, cz - 12.85); sign('EXIT · خروج', '#1b2230', '#ffffff', 3, 0.7, cx, 4.3, cz - 12.8, 0);
    W.doors.push({ x: cx, z: cz + 11.4, y: 0, r: 2.6, label: ['Lift to the top', 'المصعد للقمة'], to: 'deck' }, { x: cx, z: cz - 11.6, y: 0, r: 2.4, label: ['Go outside', 'اطلع برّا'], to: 'outside_tower' });
    r.spawn = { x: cx, z: cz - 9.5, yaw: 0 }; r.npcs = [{ x: cx, z: cz + 3.6, yaw: Math.PI, role: 'reception' }, { x: cx - 8, z: cz + 4, yaw: 0.6, role: 'guest' }, { x: cx + 9, z: cz - 2, yaw: -1.2, role: 'guest' }]; }
  // shops
  const shopRoom = (id, cz, wallCol, floorTex, light) => { const r = room(id, INTERIOR_X + 60, cz, 18, 14, 4.5, wallCol, floorTex, light), { cx } = r;
    box(3, 3.4, 0.3, new THREE.MeshPhysicalMaterial({ color: '#cfe6f2', transparent: true, opacity: 0.4, roughness: 0.05 }), cx, 1.7, cz - 6.85); sign('EXIT · خروج', '#1b2230', '#ffffff', 2.6, 0.6, cx, 3.9, cz - 6.8, 0);
    W.doors.push({ x: cx, z: cz - 5.6, y: 0, r: 2.2, label: ['Go outside', 'اطلع برّا'], to: 'outside_' + id }); r.spawn = { x: cx, z: cz - 4.6, yaw: 0 }; return r; };
  { const r = shopRoom('cafe', 0, '#e8d8c2', wood, '#ffcf96'), { cx, cz } = r;
    box(9, 1.1, 1.4, new THREE.MeshStandardMaterial({ color: '#4a2d1b', roughness: 0.5 }), cx, 0.55, cz + 3.6); solid(cx - 4.5, cx + 4.5, cz + 2.9, cz + 4.3);
    box(1.4, 1.2, 0.8, new THREE.MeshStandardMaterial({ color: '#c0c4c8', metalness: 0.9, roughness: 0.25 }), cx + 2.5, 1.7, cz + 3.8);
    for (const [x, z] of [[cx - 5, cz - 1], [cx - 1.5, cz - 1.5], [cx + 3.5, cz - 0.5]]) { box(1.1, 0.06, 1.1, new THREE.MeshStandardMaterial({ color: '#f5f0e8', roughness: 0.4 }), x, 0.78, z); box(0.12, 0.76, 0.12, gold, x, 0.38, z); solid(x - 0.6, x + 0.6, z - 0.6, z + 0.6);
      for (const s of [-1, 1]) box(0.5, 0.45, 0.5, new THREE.MeshStandardMaterial({ color: '#a0693d', roughness: 0.6 }), x + s * 0.9, 0.23, z); }
    sign('COFFEE 15 AED · قهوة', '#2b1a10', '#ffd9a8', 5, 0.9, cx, 3.2, cz + 6.8, Math.PI);
    r.npcs = [{ x: cx, z: cz + 5, yaw: Math.PI, role: 'barista' }, { x: cx - 5.9, z: cz - 1, yaw: Math.PI / 2, role: 'guest', sit: true }]; }
  { const r = shopRoom('fashion', 40, '#f2e9ef', marble.clone(), '#ffffff'), { cx, cz } = r;
    const RACK = ['#e63946', '#f1faee', '#1d3557', '#2a9d8f', '#e9c46a', '#111111', '#8d5fd3'];
    for (let k = 0; k < 4; k++) { const x = cx - 6 + k * 4, z = cz + 2; box(2.6, 0.06, 0.06, gold, x, 1.7, z); for (let j = 0; j < 6; j++) box(0.08, 0.9, 0.5, new THREE.MeshStandardMaterial({ color: RACK[(k * 3 + j) % RACK.length], roughness: 0.8 }), x - 1 + j * 0.4, 1.2, z); solid(x - 1.3, x + 1.3, z - 0.4, z + 0.4); }
    box(3.6, 1, 1.2, new THREE.MeshStandardMaterial({ color: '#1a1a1e', roughness: 0.3 }), cx + 5.5, 0.5, cz - 3); solid(cx + 3.7, cx + 7.3, cz - 3.6, cz - 2.4);
    box(1.6, 2.6, 0.1, new THREE.MeshStandardMaterial({ color: '#dfe9ef', metalness: 1, roughness: 0.02 }), cx - 7.5, 1.4, cz + 6.8);
    sign('NEW LOOK = 120 AED · لوك جديد', '#b0215d', '#ffffff', 6, 0.9, cx, 3.6, cz + 6.8, Math.PI);
    r.npcs = [{ x: cx + 5.5, z: cz - 1.8, yaw: Math.PI, role: 'stylist' }, { x: cx - 3, z: cz - 1, yaw: 0.4, role: 'guest' }]; }
  { const r = shopRoom('phones', 80, '#e9eef5', marble.clone(), '#e8f2ff'), { cx, cz } = r;
    for (let k = 0; k < 3; k++) { const x = cx - 5 + k * 5; box(3, 0.9, 1.2, new THREE.MeshStandardMaterial({ color: '#f7f7f7', roughness: 0.4 }), x, 0.45, cz + 1); solid(x - 1.5, x + 1.5, cz + 0.4, cz + 1.6);
      for (let j = 0; j < 4; j++) { const ph = box(0.32, 0.02, 0.62, new THREE.MeshStandardMaterial({ color: '#111', emissive: new THREE.Color(0.2, 0.45, 1), emissiveIntensity: 0.8 }), x - 1.05 + j * 0.7, 0.92, cz + 1); ph.rotation.x = -0.2; } }
    sign('SMART PHONES · موبايلات', '#1b6fd1', '#ffffff', 6, 0.9, cx, 3.6, cz + 6.8, Math.PI);
    r.npcs = [{ x: cx, z: cz + 3.4, yaw: Math.PI, role: 'seller' }, { x: cx + 4, z: cz - 1, yaw: 0, role: 'guest' }]; }
  W.exits = { outside_tower: { x: 0, z: -ISLAND_R - 4, yaw: Math.PI, y: 0 } };
  for (const d of W.doors) if (['cafe', 'fashion', 'phones'].includes(d.to)) W.exits['outside_' + d.to] = { x: MALL.x1 + 4.5, z: d.z, yaw: Math.PI / 2, y: 0 };
  W.deckSpawn = { x: 0, z: -DECK_R0 - 3.5, yaw: Math.PI, y: DECK_Y };
  W.dubai = buildDubai(scene, W, { add, box, tex, sign, signTex, nightMat, merged, place, shopRoom, wood, marble, gold, tiles });

  // ---------- rules ----------
  const onBridge = (x, z) => x > W.bridge.x0 + 0.3 && x < W.bridge.x1 - 0.3 && z > W.bridge.z0 - 1 && z < W.bridge.z1;
  W.isRoad = (x, z) => { const d = Math.hypot(x, z); if (Math.abs(d - RING_R) < RING_W / 2) return true;
    if (d > RING_R - 4 && Math.abs(x) < BLVD.w / 2 && Math.abs(x) > MED / 2) return true; if (d > RING_R - 4 && Math.abs(z - CROSS.z) < CROSS.w / 2) return true; return false; };
  W.zoneAt = (x, y) => x > INTERIOR_X - 100 ? 'inside' : y > DECK_Y - 5 ? 'deck' : 'outside';
  // a coarse grid over the footprints so collision checks only look at what is nearby
  const GRID = 40, grid = new Map(), cellKey = (i, j) => i * 4096 + j;
  W.buildGrid = () => { grid.clear(); for (const t of W.towers) { const ex = (t.r || Math.max(t.hw, t.hd)) + 4, i0 = Math.floor((t.x - ex) / GRID), i1 = Math.floor((t.x + ex) / GRID), j0 = Math.floor((t.z - ex) / GRID), j1 = Math.floor((t.z + ex) / GRID);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = cellKey(i, j); (grid.get(k) || grid.set(k, []).get(k)).push(t); } } };
  const near = (x, z) => grid.get(cellKey(Math.floor(x / GRID), Math.floor(z / GRID))) || [];
  W.blocked = (x, z, r, y = 0, onFoot = false) => {
    const zone = W.zoneAt(x, y);
    if (zone === 'inside') { const rm = Object.values(W.rooms).find(q => x > q.x0 - 4 && x < q.x1 + 4 && z > q.z0 - 4 && z < q.z1 + 4); if (!rm || x < rm.x0 + r - 0.4 || x > rm.x1 - r + 0.4 || z < rm.z0 + r - 0.4 || z > rm.z1 - r + 0.4) return true; }
    else if (zone === 'deck') { const d = Math.hypot(x, z); return d < DECK_R0 + r || d > DECK_R1 - r; }
    else {
      if (Math.abs(x) > WORLD || Math.abs(z) > WORLD) return true;
      if (z > COR.sea + 1 && y < 3) return true;                      // the sea
      const d = Math.hypot(x, z); if (d < LAKE_R + 0.6 + r && y < 2 && !(onFoot && onBridge(x, z))) return true;
      if (!onFoot && y < 0.4 && Math.abs(x) < MED / 2 + r && d > RING_R + RING_W / 2 - 2) return true;
      if (y < 0.7 && x > STUNT.x1 - r && x < STUNT.x2 + r && Math.abs(z - CROSS.z) < STUNT.bw + r) return true;
      for (const t of near(x, z)) { if (t.dead) continue; if (t.r ? (Math.abs(x - t.x) < t.r + r + 30 && Math.hypot(x - t.x, z - t.z) < t.r + r) : Math.abs(x - t.x) < t.hw + r && Math.abs(z - t.z) < t.hd + r) return true; }
    }
    for (const s of W.solids) if (y >= s.y0 && y < s.y1 && x > s.x0 - r && x < s.x1 + r && z > s.z0 - r && z < s.z1 + r) return true;
    return false;
  };
  W.groundH = (x, z) => { if (Math.abs(z - CROSS.z) > STUNT.hw) return 0;
    if (x >= STUNT.x0 && x <= STUNT.x1) return STUNT.h * (x - STUNT.x0) / (STUNT.x1 - STUNT.x0);
    if (x >= STUNT.x2 && x <= STUNT.x3) return STUNT.h * (STUNT.x3 - x) / (STUNT.x3 - STUNT.x2); return 0; };
  W.inPool = (x, z) => x > STUNT.x1 && x < STUNT.x2 && Math.abs(z - CROSS.z) < STUNT.bw;
  W.floorY = (x, z, zone) => zone === 'deck' ? DECK_Y : (x > W.bridge.x0 && x < W.bridge.x1 && z > W.bridge.z0 && z < W.bridge.z1 && zone === 'outside') ? 0.6 : 0;
  // ---------- palms react to hits: they sway, drop leaves and, after enough hits, fall over ----------
  { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), qa = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    W.palms.hit = (i, dx, dz, power) => { const p = W.palms.list[i]; if (!p || p.fall) return false; const l = Math.hypot(dx, dz) || 1;
      p.ax.set(dz / l, 0, -dx / l); p.av += power * 0.5 / p.s; p.hp -= power; p.active = true;
      if (p.hp <= 0) { p.fall = true; p.fp.dead = true; p.av = Math.max(p.av, 0.4); return true; } return false; };
    W.updatePalms = dt => { let any = false;
      for (const p of W.palms.list) { if (!p.active) continue; any = true;
        if (p.fall) { if (p.a < 1.45) { p.av += 2.6 * Math.sin(p.a + 0.15) * dt; p.a += p.av * dt; if (p.a >= 1.45) { p.a = 1.45; p.av = 0; p.active = false; W.onPalmDown && W.onPalmDown(p); } } }
        else { p.av += (-38 * p.a - 2.8 * p.av) * dt; p.a += p.av * dt; if (Math.abs(p.a) < 0.0005 && Math.abs(p.av) < 0.002) { p.a = 0; p.active = false; } }
        qa.setFromAxisAngle(p.ax, p.a); q.copy(qa).multiply(p.rot); m.compose(v.set(p.x, 0.3, p.z), q, sc.set(p.s, p.s, p.s));
        W.palms.trunks.setMatrixAt(p.fp.i, m); W.palms.fronds.setMatrixAt(p.fp.i, m); }
      if (any) { W.palms.trunks.instanceMatrix.needsUpdate = true; W.palms.fronds.instanceMatrix.needsUpdate = true; } }; }

  // ---------- bullets: the first thing a ray hits (ground, water, towers, walls, palms, lamps) ----------
  const cyl = (o, d, cx, cz, r, y0, y1, tMax) => { const ox = o.x - cx, oz = o.z - cz, a = d.x * d.x + d.z * d.z; if (a < 1e-9) return -1;
    const b = 2 * (ox * d.x + oz * d.z), c = ox * ox + oz * oz - r * r; if (c < 0) return -1; const D = b * b - 4 * a * c; if (D < 0) return -1;
    const t = (-b - Math.sqrt(D)) / (2 * a); if (t < 0 || t > tMax) return -1; const y = o.y + d.y * t; return y >= y0 && y <= y1 ? t : -1; };
  const aabb = (o, d, x0, x1, y0, y1, z0, z1, tMax, out) => { let tn = 0, tf = tMax, ax = -1;
    for (let k = 0; k < 3; k++) { const oo = k === 0 ? o.x : k === 1 ? o.y : o.z, dd = k === 0 ? d.x : k === 1 ? d.y : d.z, lo = k === 0 ? x0 : k === 1 ? y0 : z0, hi = k === 0 ? x1 : k === 1 ? y1 : z1;
      if (Math.abs(dd) < 1e-9) { if (oo < lo || oo > hi) return -1; continue; } let t1 = (lo - oo) / dd, t2 = (hi - oo) / dd, s = -1; if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; s = 1; }
      if (t1 > tn) { tn = t1; ax = k; out.s = s; } if (t2 < tf) tf = t2; if (tn > tf) return -1; }
    if (ax < 0) return -1; out.ax = ax; return tn; };
  const sph = (o, d, cx, cy, cz, r, tMax) => { const ox = o.x - cx, oy = o.y - cy, oz = o.z - cz, b = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - r * r; if (c < 0) return -1; const D = b * b - c; if (D < 0) return -1; const t = -b - Math.sqrt(D); return t >= 0 && t <= tMax ? t : -1; };
  W.raycast = (o, d, tMax = 400) => {
    let best = { t: tMax, kind: null, n: new THREE.Vector3(0, 1, 0), ref: null }; const take = (t, kind, nx, ny, nz, ref = null) => { if (t >= 0 && t < best.t) { best.t = t; best.kind = kind; best.n.set(nx, ny, nz); best.ref = ref; } };
    const zone = W.zoneAt(o.x, o.y), box = {};
    if (zone === 'inside') { const rm = Object.values(W.rooms).find(q => o.x > q.x0 - 1 && o.x < q.x1 + 1 && o.z > q.z0 - 1 && o.z < q.z1 + 1);
      if (rm) { const x0 = rm.x0 - 0.45, x1 = rm.x1 + 0.45, z0 = rm.z0 - 0.45, z1 = rm.z1 + 0.45, h = rm.h || 4.5;
        if (d.x > 0) take((x1 - o.x) / d.x, 'wall', -1, 0, 0); if (d.x < 0) take((x0 - o.x) / d.x, 'wall', 1, 0, 0); if (d.z > 0) take((z1 - o.z) / d.z, 'wall', 0, 0, -1); if (d.z < 0) take((z0 - o.z) / d.z, 'wall', 0, 0, 1);
        if (d.y < 0) take((0.02 - o.y) / d.y, 'tile', 0, 1, 0); if (d.y > 0) take((h - o.y) / d.y, 'wall', 0, -1, 0); }
      for (const s of W.solids) { if (s.x0 < INTERIOR_X - 100) continue; const t = aabb(o, d, s.x0, s.x1, 0, s.y1 > 1e3 ? 1.1 : s.y1, s.z0, s.z1, best.t, box); if (t >= 0) take(t, 'wood', box.ax === 0 ? box.s : 0, box.ax === 1 ? box.s : 0, box.ax === 2 ? box.s : 0); }
      return best; }
    if (zone === 'deck') { if (d.y < 0) { const t = (DECK_Y - o.y) / d.y, x = o.x + d.x * t, z = o.z + d.z * t, r = Math.hypot(x, z); if (r > DECK_R0 && r < DECK_R1) take(t, 'deck', 0, 1, 0); }
      const tr = (() => { const a = d.x * d.x + d.z * d.z, b = 2 * (o.x * d.x + o.z * d.z), c = o.x * o.x + o.z * o.z - DECK_R1 * DECK_R1, D = b * b - 4 * a * c; return D < 0 || a < 1e-9 ? -1 : (-b + Math.sqrt(D)) / (2 * a); })();
      if (tr > 0) { const y = o.y + d.y * tr; if (y < DECK_Y + 1.4) { const x = o.x + d.x * tr, z = o.z + d.z * tr; take(tr, 'glass', -x / DECK_R1, 0, -z / DECK_R1); } }
      { const t = cyl(o, d, 0, 0, DECK_R0, DECK_Y, DECK_Y + 5, best.t); if (t >= 0) { const x = o.x + d.x * t, z = o.z + d.z * t; take(t, 'metal', x / DECK_R0, 0, z / DECK_R0); } }
      return best; }
    // ground and water
    if (d.y < 0) { const gy = 0.06, t = (gy - o.y) / d.y; if (t > 0 && t < best.t) { const x = o.x + d.x * t, z = o.z + d.z * t, r = Math.hypot(x, z);
      if (z > COR.sea) take((0.04 - o.y) / d.y, 'water', 0, 1, 0);
      else if (r < LAKE_R && r > ISLAND_R - 2 && !(x > W.bridge.x0 && x < W.bridge.x1 && z > W.bridge.z0 && z < W.bridge.z1)) take((0.12 - o.y) / d.y, 'water', 0, 1, 0);
      else if (W.inPool(x, z)) take((0.35 - o.y) / d.y, 'water', 0, 1, 0);
      else take(t, W.isRoad(x, z) ? 'road' : (r < RING_R + 60 || (x > MALL.x1 && x < MALL.x1 + 60 && z > MALL.z0 - 20 && z < MALL.z1 + 20) || Math.abs(x) < BLVD.w / 2 + 6 || Math.abs(z - CROSS.z) < CROSS.w / 2 + 5) ? 'pave' : 'dirt', 0, 1, 0); } }
    // the tall tower: a tapering core with wings, close enough for bullets
    { const t = cyl(o, d, 0, 0, 30, 6, TOWER_H * 0.35, best.t); if (t >= 0) { const x = o.x + d.x * t, z = o.z + d.z * t; take(t, 'glass', x / 30, 0, z / 30); } const t2 = cyl(o, d, 0, 0, ISLAND_R - 1, 0, 6, best.t); if (t2 >= 0) { const x = o.x + d.x * t2, z = o.z + d.z * t2, l = Math.hypot(x, z); take(t2, 'concrete', x / l, 0, z / l); } }
    for (const s of W.solids) { if (s.x0 > INTERIOR_X - 100) continue; const t = aabb(o, d, s.x0, s.x1, 0, s.y1 > 1e3 ? 4 : s.y1, s.z0, s.z1, best.t, box); if (t >= 0) take(t, 'concrete', box.ax === 0 ? box.s : 0, box.ax === 1 ? box.s : 0, box.ax === 2 ? box.s : 0); }
    for (const f of W.towers) { if (f.dead) continue; const h = f.h || 60;
      if (f.r) { if (Math.abs(o.x - f.x) > best.t + f.r + 4 || Math.abs(o.z - f.z) > best.t + f.r + 4) continue;
        const t = cyl(o, d, f.x, f.z, f.r * (f.kind === 'tower' ? 0.97 : 1), 0, h, best.t); if (t >= 0) { const x = o.x + d.x * t - f.x, z = o.z + d.z * t - f.z, l = Math.hypot(x, z) || 1; take(t, f.kind === 'tower' ? 'glass' : f.kind, x / l, 0, z / l, f); }
        if (f.kind === 'palm') { const s = f.r / 0.45, t2 = sph(o, d, f.x, 8.6 * s, f.z, 3.1 * s, best.t); if (t2 >= 0) take(t2, 'leaves', -d.x, -d.y, -d.z, f); } }
      else { if (Math.abs(o.x - f.x) > best.t + f.hw + 4 || Math.abs(o.z - f.z) > best.t + f.hd + 4) continue; const t = aabb(o, d, f.x - f.hw + 0.6, f.x + f.hw - 0.6, 0, h, f.z - f.hd + 0.6, f.z + f.hd - 0.6, best.t, box);
        if (t >= 0) take(t, 'glass', box.ax === 0 ? box.s : 0, box.ax === 1 ? box.s : 0, box.ax === 2 ? box.s : 0, f); } }
    return best; };
  W.buildGrid();
  return W;
}
