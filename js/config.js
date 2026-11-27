// Shared layout and helpers for DUBAI DRIVE.
export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrapA = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
export const rand = (s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(20261127);
export const pick = a => a[rand() * a.length | 0];

export const LAKE_R = 150, ISLAND_R = 48, RING_R = 205, RING_W = 22, LANE = 3.6, MED = 4;
export const BLVD = { w: 30, z0: -900, z1: 900 }, CROSS = { z: 0, w: 22, x0: -900, x1: 900 }, WORLD = 1150;
export const STUNT = { x0: 420, x1: 434, x2: 456, x3: 470, h: 3.6, hw: 5.5, bw: 11 };
export const BRIDGE = { hw: 4, z0: -RING_R + RING_W / 2 + 2, z1: -ISLAND_R + 2 };     // footbridge from the ring to the tower (south side)
export const TOWER_H = 620, SPIRE_H = 210, DECK_Y = 446, DECK_R0 = 37, DECK_R1 = 49;
export const MALL = { x0: -330, x1: -190, z0: 290, z1: 370, h: 18 };                  // the mall, its shop doors face east (x = x1)
export const INTERIOR_X = 6000;                                                       // rooms live far away, out of sight
