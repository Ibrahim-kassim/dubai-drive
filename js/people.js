// People: rigged, animated CC0 characters (Quaternius, via poly.pizza) with a small animation state machine.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { rand, pick } from './config.js';

// fam A = 24-clip rig (guns, kicks, strafing), fam B = 11-clip rig (sitting, jumping)
export const KINDS = {
  casual:       { fam: 'A', src: 'casual',  sex: 'm', top: 'White', bottom: 'Red_Dark', cloth: ['White', 'Red_Dark', 'LightBrown'] },
  beach:        { fam: 'A', src: 'casual',  sex: 'm', top: 'White', bottom: 'Red_Dark', cloth: ['Red_Dark', 'White', 'LightBrown'] },
  business:     { fam: 'A', src: 'casual',  sex: 'm', cloth: ['Suit', 'Tie'] },
  hoodie:       { fam: 'A', src: 'casual',  sex: 'm', top: 'Purple', bottom: 'LightBlue', cloth: ['Purple', 'LightBlue'] },
  swat:         { fam: 'A', src: 'casual',  sex: 'm', cloth: [] },
  woman_a:      { fam: 'A', src: 'woman_a', sex: 'f', cloth: ['White', 'Grey', 'Brown', 'Orange'] },
  woman_b:      { fam: 'A', src: 'woman_a', sex: 'f', cloth: ['Red', 'LimeGreen', 'Brown'] },
  man:          { fam: 'B', src: 'man',     sex: 'm', cloth: ['Shirt', 'Pants'] },
  suit:         { fam: 'B', src: 'man',     sex: 'm', cloth: ['Pants'] },
  woman:        { fam: 'B', src: 'woman',   sex: 'f', cloth: ['Shirt', 'LightJacket', 'Pants', 'Jacket'] },
  woman_casual: { fam: 'B', src: 'woman',   sex: 'f', cloth: ['Shirt', 'Pants'] },
  woman_dress:  { fam: 'B', src: 'woman',   sex: 'f', cloth: ['Dress'] },
};
export const WALKERS = ['beach', 'business', 'hoodie', 'woman_a', 'woman_b', 'man', 'suit', 'woman', 'woman_casual', 'woman_dress', 'casual'];
export const SITTERS = ['man', 'suit', 'woman', 'woman_casual', 'woman_dress'];
const SKIN = ['#f0c8a8', '#ddb08a', '#c99572', '#ad7b55', '#8d5e3c', '#6a452c', '#4b2f1f'];
const HAIR = ['#14100c', '#1f1711', '#2e2116', '#4a3420', '#6b4a2b', '#b08850', '#121212'];
const CLOTH = ['#f2f2ef', '#1d2b44', '#2b2b2f', '#b23a48', '#3d6e5a', '#d9c7a3', '#6d4c8f', '#c46d2f', '#2f6db0', '#e7d24b', '#8a8f98', '#5a3e2b', '#e8a1b6', '#3b4d24'];
const UPPER = /^(Torso|Chest|Neck|Head|Shoulder|UpperArm|LowerArm|Wrist|Palm|Index|Middle|Ring|Pinky|Thumb)/;

const DATA = {};
export async function loadPeople(onProgress) {
  const loader = new GLTFLoader(), names = Object.keys(KINDS); let done = 0;
  await Promise.all(names.map(async n => { const g = await loader.loadAsync(`./assets/people/${n}.glb`); DATA[n] = g; onProgress && onProgress(++done / names.length); }));
  // clips per source, with the rig prefix removed (Man_Walk -> Walk), plus upper-body-only and lower-body-only copies for aiming while walking
  for (const n of names) { const g = DATA[n]; if (!g.animations.length) continue; const clips = {};
    for (const c of g.animations) { const name = c.name.replace(/^(Man|Female)_/, ''); c.name = name; clips[name] = c;
      clips[name + '_up'] = new THREE.AnimationClip(name + '_up', c.duration, c.tracks.filter(t => UPPER.test(t.name)));
      clips[name + '_low'] = new THREE.AnimationClip(name + '_low', c.duration, c.tracks.filter(t => !UPPER.test(t.name))); }
    g.clips = clips; }
  // height of each body, measured once
  for (const n of names) { const s = DATA[n].scene; s.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(s); DATA[n].h = b.max.y - b.min.y; }
}

// a bone helper: rotate a bone about an axis given in world space
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3();
export function turnBone(bone, axisWorld, angle) { if (!bone || !angle) return; bone.parent.getWorldQuaternion(_q2); _v.copy(axisWorld).applyQuaternion(_q2.invert()).normalize(); _q.setFromAxisAngle(_v, angle); bone.quaternion.premultiply(_q); }

export function makePerson(kind, scene, opts = {}) {
  const K = KINDS[kind], src = DATA[kind], clips = DATA[K.src].clips;
  const model = SkeletonUtils.clone(src.scene), g = new THREE.Group(); g.add(model);
  const H = opts.height || (K.sex === 'f' ? 1.64 + rand() * 0.1 : 1.72 + rand() * 0.12); const k = H / src.h; model.scale.multiplyScalar(k);
  // materials: own copies so every person can wear their own colours
  const mats = {}; const meshes = [];
  model.traverse(o => { if (o.isMesh) { meshes.push(o); o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false;
    o.material = Array.isArray(o.material) ? o.material.map(m => mats[m.name] ||= m.clone()) : (mats[o.material.name] ||= o.material.clone()); } });
  for (const m of Object.values(mats)) { m.roughness = Math.max(m.roughness ?? 0.8, 0.55); m.metalness = Math.min(m.metalness ?? 0, 0.1); m.envMapIntensity = 0.6; }
  if (!opts.keepColors) {
    const skin = opts.skin || pick(SKIN); for (const n of ['Skin', 'Skin_Darker']) if (mats[n]) mats[n].color.set(skin).multiplyScalar(n === 'Skin_Darker' ? 0.85 : 1);
    const hair = opts.hair || pick(HAIR); for (const n of ['Hair', 'HairBase', 'Hair_Brown', 'Eyebrows']) if (mats[n]) mats[n].color.set(hair);
    if (mats.Hair_Blond && rand() < 0.6) mats.Hair_Blond.color.set(pick(HAIR));
    for (const n of K.cloth) if (mats[n] && rand() < 0.75) mats[n].color.set(pick(CLOTH)); }
  const bone = n => model.getObjectByName(n);
  const B = { hips: bone('Hips'), chest: bone('Chest') || bone('Torso'), neck: bone('Neck'), head: bone('Head'), armR: bone('LowerArmR'), handR: bone('WristR') || bone('PalmR'),
    legL: bone('UpperLegL'), legR: bone('UpperLegR'), kneeL: bone('LowerLegL'), kneeR: bone('LowerLegR') };
  // bones we bend by hand go back to their rest pose every frame (some clips do not key them)
  const REST = ['chest', 'neck', 'legL', 'legR', 'kneeL', 'kneeR'].filter(k => B[k]).map(k => [B[k], B[k].quaternion.clone()]);
  const mixer = new THREE.AnimationMixer(model), actions = {};
  const act = name => { if (!clips[name]) return null; return actions[name] ||= mixer.clipAction(clips[name]); };
  const P = { g, model, mixer, B, mats, kind, fam: K.fam, sex: K.sex, height: H, cur: null, curUp: null, once: null, t: 0, shadows: false };
  scene.add(g);
  P.setTop = c => { const m = mats[K.top] || mats.Shirt || mats.White; m && m.color.set(c); };
  P.setBottom = c => { const m = mats[K.bottom] || mats.Pants || mats.Red_Dark; m && m.color.set(c); };
  P.setShadows = on => { if (on === P.shadows) return; P.shadows = on; for (const m of meshes) m.castShadow = on; };
  // play a full-body clip (or a lower-body clip + an upper-body clip when aiming while moving)
  P.play = (name, up = null, fade = 0.22, speed = 1, loop = true) => {
    const a = act(name) || act('Idle'); if (!a) return;
    a.timeScale = speed;
    if (P.cur !== name) { const prev = P.cur && actions[P.cur === 'getup' ? 'Death' : P.cur]; a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop; a.enabled = true; a.setEffectiveWeight(1); a.play();
      if (prev) prev.crossFadeTo(a, fade, false); P.cur = name; }
    const u = up && act(up);
    if (P.curUp !== up) { const prevU = P.curUp && actions[P.curUp]; if (u) { u.reset(); u.enabled = true; u.setEffectiveWeight(1); u.play(); if (prevU) prevU.crossFadeTo(u, fade, false); else u.fadeIn(fade); } else if (prevU) prevU.fadeOut(fade); P.curUp = up; }
  };
  // pick the clip from what the person is doing
  P.animate = (dt, s) => {
    P.t += dt; const A = K.fam === 'A', sp = s.speed || 0;
    if (s.down) { if (P.cur !== 'Death') P.play('Death', null, 0.12, 1.2, false); }
    else if (s.getup) { const a = act('Death'); if (P.cur !== 'getup') { a.timeScale = -1.5; a.paused = false; a.setLoop(THREE.LoopOnce, 1); a.time = Math.min(a.time, a.getClip().duration); a.play(); P.cur = 'getup'; } }
    else if (s.sit) P.play(A ? 'Idle_Neutral' : 'Sitting', null, 0.3);
    else if (s.kick) P.play(A ? 'Kick_Right' : 'Punch', null, 0.08, A ? 1.6 : 1.4, false);
    else if (s.punch) P.play(A ? 'Punch_Right' : 'Punch', null, 0.08, 1.5, false);
    else if (s.air && !A) P.play('Jump', null, 0.1, 1.1, false);
    else if (s.aim && A) { // aiming: legs do the moving, arms hold the gun up
      const up = s.shoot ? 'Idle_Gun_Shoot_up' : 'Idle_Gun_Pointing_up';
      if (sp < 0.3) P.play('Idle_Gun_Pointing', null, 0.15);
      else { const sx = s.strafe ? s.strafe[0] : 0, sz = s.strafe ? s.strafe[1] : 1;
        const low = Math.abs(sx) > Math.abs(sz) ? (sx > 0 ? 'Run_Right_low' : 'Run_Left_low') : sz < 0 ? 'Run_Back_low' : sp > 3.8 ? 'Run_low' : 'Walk_low';
        P.play(low, up, 0.15, low === 'Walk_low' ? sp / 1.55 : Math.min(1.5, Math.max(0.6, sp / 4.6))); } }
    else if (s.air) P.play('Run', null, 0.1, 0.25);
    else if (sp > 3.6) P.play('Run', null, 0.25, Math.min(1.6, Math.max(0.75, sp / 5.4)));
    else if (sp > 0.15) P.play('Walk', null, 0.25, Math.max(0.5, sp / (A ? 1.55 : 1.35)));
    else if (s.talk) P.play(A ? (s.wave ? 'Wave' : 'Interact') : (s.wave ? 'Clapping' : 'Idle'), null, 0.3, A ? 0.9 : 1);
    else if (s.gun && A) P.play('Idle_Gun', null, 0.3);
    else P.play(A ? 'Idle' : (rand() < 0.5 ? 'Idle' : 'Idle'), null, 0.35);
    if (P.cur !== 'getup' && !(s.aim && A && sp >= 0.3) && P.curUp) P.play(P.cur, null);
    for (const [b, q] of REST) b.quaternion.copy(q);
    mixer.update(dt);
    // look up / down with the chest and neck while aiming
    if (s.aim && s.pitch && B.chest) { const ax = s.right; turnBone(B.chest, ax, s.pitch * 0.55); turnBone(B.neck, ax, s.pitch * 0.35); }
    if (s.air && A && B.legL) { const ax = s.right; turnBone(B.legL, ax, -0.6); turnBone(B.kneeL, ax, 0.9); turnBone(B.legR, ax, -0.2); turnBone(B.kneeR, ax, 0.5); }
  };
  P.getupDone = () => P.cur === 'getup' && actions.Death && actions.Death.time <= 0.02;
  P.dispose = () => { scene.remove(g); mixer.stopAllAction(); for (const m of Object.values(mats)) m.dispose(); };
  P.play('Idle', null, 0);
  return P;
}
export const randomWalker = () => pick(WALKERS.filter(k => k !== 'casual'));
