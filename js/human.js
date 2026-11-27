// A person built from smooth shapes with a simple skeleton (hips, spine, neck, shoulders, elbows, hips, knees, ankles),
// and a pose function for idle, walk, run, sprint, jump, kick, punch, aim, talk, sit and falling down.
import * as THREE from 'three';
import { clamp, rand, pick } from './config.js';

const SKINS = ['#f1c9a5', '#d9a77e', '#b9825a', '#8d5a3b', '#5e3a24'];
const HAIRS = ['#16110d', '#2b1d14', '#4a3222', '#8a6a4a', '#d8c08a', '#111111'];
const TOPS = ['#f1f1ee', '#1d3557', '#e63946', '#2a9d8f', '#e9c46a', '#264653', '#8d99ae', '#111111', '#7b2cbf', '#f4a261'];
const BOTTOMS = ['#2c3d5c', '#1b1b1f', '#7a6a55', '#3c4a3e', '#b9b3a8', '#22303f'];
const SHOES = ['#f4f4f4', '#1a1a1a', '#6b4a32', '#3a3a3a'];
export function randomLook() { return { skin: pick(SKINS), hair: pick(HAIRS), top: pick(TOPS), bottom: pick(BOTTOMS), shoes: pick(SHOES), height: 1.62 + rand() * 0.24, build: 0.9 + rand() * 0.25, longHair: rand() < 0.3, sleeves: rand() < 0.6 }; }

const lathe = (pts, seg = 18) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const taper = (r0, r1, len) => { const g = new THREE.CylinderGeometry(r1, r0, len, 12, 1); g.translate(0, -len / 2, 0); return g; };    // hangs down from its pivot

export function makeHuman(look, scene) {
  const L = { ...randomLook(), ...look }, k = L.height / 1.78, b = L.build;
  const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.78 });
  const M = { skin: mat(L.skin), top: mat(L.top), bottom: mat(L.bottom), shoes: mat(L.shoes), hair: mat(L.hair), eye: new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.3 }), white: mat('#f4f1ea') };
  const g = new THREE.Group(), root = new THREE.Group(); g.add(root);
  const mesh = (parent, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
  const joint = (parent, x, y, z) => { const j = new THREE.Group(); j.position.set(x, y, z); parent.add(j); return j; };
  const hips = joint(root, 0, 0.96 * k, 0);
  mesh(hips, new THREE.SphereGeometry(0.16, 16, 12), M.bottom).scale.set(1.12 * b, 0.62, 0.78);
  const spine = joint(hips, 0, 0.06 * k, 0);
  const torso = mesh(spine, lathe([[0.001, 0], [0.145, 0.0], [0.152, 0.1], [0.16, 0.24], [0.185, 0.38], [0.19, 0.44], [0.15, 0.5], [0.07, 0.535], [0.001, 0.54]]), M.top); torso.scale.set(b, k, 0.66 * b);
  const neck = joint(spine, 0, 0.54 * k, 0.005);
  mesh(neck, new THREE.CylinderGeometry(0.05, 0.058, 0.09, 12), M.skin, 0, 0.03, 0);
  const head = joint(neck, 0, 0.08, 0);
  const skull = mesh(head, new THREE.SphereGeometry(0.108, 24, 18), M.skin, 0, 0.1, 0); skull.scale.set(0.9, 1.12, 1.0);
  mesh(head, new THREE.SphereGeometry(0.075, 16, 10), M.skin, 0, 0.035, 0.03).scale.set(0.95, 0.8, 0.9);                       // jaw
  for (const s of [-1, 1]) { mesh(head, new THREE.SphereGeometry(0.016, 10, 8), M.white, s * 0.036, 0.115, 0.091); mesh(head, new THREE.SphereGeometry(0.009, 8, 6), M.eye, s * 0.036, 0.115, 0.104);
    mesh(head, new THREE.SphereGeometry(0.022, 8, 8), M.skin, s * 0.098, 0.1, 0.0).scale.set(0.5, 1, 0.8);                       // ears
    mesh(head, new THREE.BoxGeometry(0.035, 0.007, 0.01), M.hair, s * 0.036, 0.138, 0.1); }                                     // brows
  const nose = mesh(head, new THREE.ConeGeometry(0.016, 0.045, 8), M.skin, 0, 0.09, 0.108); nose.rotation.x = Math.PI / 2.2;
  mesh(head, new THREE.BoxGeometry(0.04, 0.006, 0.01), mat('#7a3f35'), 0, 0.058, 0.098);                                         // mouth
  const hair = mesh(head, new THREE.SphereGeometry(0.114, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), M.hair, 0, 0.11, -0.008); hair.scale.set(0.94, 1.12, 1.04);
  if (L.longHair) { const lh = mesh(head, new THREE.CylinderGeometry(0.1, 0.085, 0.24, 14, 1, true, Math.PI * 0.25, Math.PI * 1.5), M.hair, 0, 0.02, -0.01); lh.material.side = THREE.DoubleSide; }
  const limb = (parent, x, y, segs) => { const j0 = joint(parent, x, y, 0); let p = j0; const js = [j0];
    segs.forEach(([r0, r1, len, m], i) => { mesh(p, taper(r0, r1, len), m); mesh(p, new THREE.SphereGeometry(r0 * 1.02, 10, 8), m); if (i < segs.length - 1) { p = joint(p, 0, -len, 0); js.push(p); } else js.push(joint(p, 0, -len, 0)); });
    return js; };
  const armTop = L.sleeves ? M.top : M.skin, sh = 0.2 * b;
  const arms = [-1, 1].map(s => { const [shj, el, wr] = limb(spine, s * sh, 0.46 * k, [[0.052 * b, 0.044, 0.27 * k, armTop], [0.042, 0.034, 0.25 * k, M.skin]]);
    mesh(wr, new THREE.SphereGeometry(0.043, 12, 10), M.skin, 0, -0.04, 0.005).scale.set(0.75, 1.1, 0.5); return { sh: shj, el, wr }; });
  const legs = [-1, 1].map(s => { const [hp, kn, an] = limb(hips, s * 0.092 * b, -0.02, [[0.082 * b, 0.06, 0.43 * k, M.bottom], [0.058, 0.044, 0.42 * k, M.bottom]]);
    const shoe = mesh(an, new THREE.BoxGeometry(0.1, 0.07, 0.25), M.shoes, 0, -0.03, 0.05); shoe.geometry.translate(0, 0, 0); return { hip: hp, knee: kn, ank: an }; });
  const gun = new THREE.Group(); mesh(gun, new THREE.BoxGeometry(0.035, 0.05, 0.2), mat('#1a1a1c'), 0, 0, 0.08); mesh(gun, new THREE.BoxGeometry(0.03, 0.1, 0.045), mat('#1a1a1c'), 0, -0.06, 0.0);
  gun.position.set(0, -0.07, 0.02); arms[1].wr.add(gun); gun.visible = false;
  if (scene) scene.add(g);
  const H = { g, root, hips, spine, neck, head, arms, legs, gun, look: L, k, mats: M };
  H.setTop = c => M.top.color.set(c); H.setBottom = c => M.bottom.color.set(c);
  return H;
}

// st: { phase, speed (m/s), air (bool), vy, kick (0..1), punch (0..1), aim (bool), talk (0..1), sit (bool), down (0..1), t }
export function poseHuman(H, st) {
  const sp = st.speed || 0, wk = clamp(sp / 1.6, 0, 1), rn = clamp((sp - 2.6) / 3.5, 0, 1), s = Math.sin(st.phase || 0), c = Math.cos(st.phase || 0);
  const [la, ra] = H.arms, [ll, rl] = H.legs;
  // reset
  for (const l of H.legs) { l.hip.rotation.set(0, 0, 0); l.knee.rotation.set(0, 0, 0); l.ank.rotation.set(0, 0, 0); }
  for (const a of H.arms) { a.sh.rotation.set(0, 0, 0); a.el.rotation.set(0, 0, 0); }
  H.spine.rotation.set(0, 0, 0); H.neck.rotation.set(0, 0, 0); H.head.rotation.set(0, 0, 0); H.root.position.set(0, 0, 0); H.root.rotation.set(0, 0, 0); H.hips.rotation.set(0, 0, 0);
  const breathe = Math.sin((st.t || 0) * 1.8) * 0.012;
  if (st.sit) { for (const l of H.legs) { l.hip.rotation.x = -1.45; l.knee.rotation.x = 1.45; } H.root.position.y = -0.42 * H.k; la.sh.rotation.x = ra.sh.rotation.x = -0.4; la.el.rotation.x = ra.el.rotation.x = -0.9; H.spine.rotation.x = breathe; return; }
  // walk / run cycle
  const swing = (0.5 + 0.38 * rn) * wk, kneeB = (0.75 + 0.6 * rn) * wk;
  ll.hip.rotation.x = s * swing; rl.hip.rotation.x = -s * swing;
  ll.knee.rotation.x = Math.max(0, -c) * kneeB + 0.05; rl.knee.rotation.x = Math.max(0, c) * kneeB + 0.05;
  ll.ank.rotation.x = -Math.max(0, s) * 0.3 * wk; rl.ank.rotation.x = -Math.max(0, -s) * 0.3 * wk;
  la.sh.rotation.x = -s * (0.45 + 0.55 * rn) * wk; ra.sh.rotation.x = s * (0.45 + 0.55 * rn) * wk;
  la.el.rotation.x = ra.el.rotation.x = -(0.18 + 1.0 * rn) * Math.max(wk, 0.15);
  la.sh.rotation.z = -0.07 - 0.05 * rn; ra.sh.rotation.z = 0.07 + 0.05 * rn;
  H.spine.rotation.x = 0.04 * wk + 0.16 * rn + breathe; H.spine.rotation.y = s * 0.08 * wk;
  H.root.position.y = -Math.abs(c) * 0.035 * wk * (1 + rn) + 0.02 * wk;
  if (st.air) { const up = clamp((st.vy || 0) / 5, -1, 1);
    ll.hip.rotation.x = -0.75; ll.knee.rotation.x = 1.25; rl.hip.rotation.x = 0.15 + 0.2 * up; rl.knee.rotation.x = 0.45;
    la.sh.rotation.x = ra.sh.rotation.x = -0.9 - 0.4 * up; la.sh.rotation.z = -0.45; ra.sh.rotation.z = 0.45; la.el.rotation.x = ra.el.rotation.x = -0.5; H.spine.rotation.x = 0.1; }
  if (st.kick > 0) { const kk = Math.sin(Math.PI * clamp(st.kick, 0, 1)); rl.hip.rotation.x = -1.7 * kk; rl.knee.rotation.x = 0.5 * (1 - kk) + 0.05; ll.knee.rotation.x = 0.25 * kk; H.spine.rotation.x = -0.3 * kk; la.sh.rotation.z = -0.7 * kk; ra.sh.rotation.z = 0.7 * kk; }
  if (st.punch > 0) { const pk = Math.sin(Math.PI * clamp(st.punch, 0, 1)); ra.sh.rotation.x = -1.55 * pk; ra.el.rotation.x = -1.2 * (1 - pk) - 0.05; H.spine.rotation.y = -0.45 * pk; la.sh.rotation.x = -0.9; la.el.rotation.x = -1.6; }
  H.gun.visible = !!st.aim;
  if (st.aim) { ra.sh.rotation.x = -1.5; ra.el.rotation.x = -0.05; ra.sh.rotation.z = 0.12; la.sh.rotation.x = -1.35; la.sh.rotation.z = -0.45; la.el.rotation.x = -0.3; H.spine.rotation.y = 0.05; }
  if (st.talk > 0) { const tk = st.talk; ra.sh.rotation.x = -0.55 - Math.sin((st.t || 0) * 5) * 0.2 * tk; ra.el.rotation.x = -1.2; H.head.rotation.x = Math.sin((st.t || 0) * 7) * 0.05 * tk; }
  if (st.down > 0) { const d = clamp(st.down, 0, 1), e = 1 - Math.pow(1 - d, 3);
    H.root.rotation.x = -Math.PI / 2 * e; H.root.position.y = 0.16 * e; H.root.position.z = -0.6 * e;
    la.sh.rotation.z = -1.2 * e; ra.sh.rotation.z = 1.3 * e; ll.hip.rotation.x = 0.2 * e; rl.knee.rotation.x = 0.6 * e; H.neck.rotation.x = -0.3 * e; }
}
