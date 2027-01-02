// AI-assisted original floor implementation for @Angus20030.
// Floor 084 cast, rebuilt after the floor keeper's concept sheet (第 84 層角色概念圖):
// rust-dark iron, worn brass and tattered red cloth on the fighters; leather,
// navy and olive work clothes on the townsfolk.
//
// Each figure is still assembled from a few shared primitives so the whole cast
// draws in a handful of instanced batches (kitbash-zones.ts), and it still hangs
// off the same pivots (torso, two shoulders, two hips) so the existing walk,
// guard and swing animation drive it unchanged. Facing is +z, feet at y = 0;
// shoulders pivot at y 1.40 and hips at y 0.86 as before.
import * as THREE from 'three/webgpu';
import type { Materials } from './environment.js';

export type CastKind = 'ally' | 'guard' | 'beast' | 'boss' | 'smith' | 'astronomer' | 'worker';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const SPH = new THREE.SphereGeometry(1, 14, 10);
const CYL = new THREE.CylinderGeometry(.82, 1, 1, 12);
const TUBE = new THREE.CylinderGeometry(1, 1, 1, 12);
const CONE = new THREE.ConeGeometry(1, 1, 8);
const TORUS = new THREE.TorusGeometry(1, .13, 6, 22);

type Geo = THREE.BufferGeometry;
function P(parent: THREE.Object3D, geo: Geo, material: THREE.Material, x: number, y: number, z: number,
  sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0, shadow = false) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.rotation.set(rx, ry, rz);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  parent.add(m);
  return m;
}

function random(seed: number) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

// A ring of cloth strips of uneven length: the torn tabards and skirts of the sheet.
function tatters(parent: THREE.Object3D, material: THREE.Material, y: number, rx: number, rz: number,
  from: number, to: number, count: number, shortest: number, longest: number, seed: number, width = .07) {
  const r = random(seed);
  for (let i = 0; i < count; i++) {
    const a = from + (to - from) * (count === 1 ? .5 : i / (count - 1));
    const length = shortest + (longest - shortest) * r();
    const strip = P(parent, BOX, material, Math.sin(a) * rx, y - length / 2, Math.cos(a) * rz,
      width * (.75 + r() * .5), length, .012, 0, a, (r() - .5) * .12);
    strip.rotation.x = .1 + r() * .06;
    strip.rotation.order = 'YXZ';
  }
}

interface Kit {
  rust: THREE.Material; dark: THREE.Material; brass: THREE.Material; red: THREE.Material;
  leather: THREE.Material; boot: THREE.Material; trousers: THREE.Material; skin: THREE.Material;
  hair: THREE.Material; blade: THREE.Material; eye: THREE.Material;
}
function kit(mat: Materials): Kit {
  const c = mat.costume;
  return {
    rust: c(0x5a4334, .3, .82, 1),
    dark: c(0x3a302a, .3, .8, .9),
    brass: c(0x7e5d33, .5, .62, .5),
    red: c(0x4c1613, 0, .95),
    leather: c(0x553724, .05, .78),
    boot: c(0x34261c, .05, .72),
    trousers: c(0x2c2624, 0, .9),
    skin: c(0xb47e60, 0, .66),
    hair: c(0x1c1612, 0, .8),
    blade: c(0x77736c, .6, .5, .7),
    eye: mat.lamp(0xff3a22, 2.6),
  };
}

// ---------------------------------------------------------------- body parts
interface Limbs { upper: THREE.Material; fore: THREE.Material; hand: THREE.Material; thigh: THREE.Material; shin: THREE.Material; foot: THREE.Material }
function arm(shoulder: THREE.Group, l: Limbs, thick = 1) {
  P(shoulder, CYL, l.upper, 0, -.15, 0, .067 * thick, .30, .067 * thick, Math.PI, 0, 0);
  P(shoulder, SPH, l.upper, 0, -.30, 0, .058 * thick, .058 * thick, .058 * thick);
  P(shoulder, CYL, l.fore, 0, -.42, .005, .057 * thick, .24, .057 * thick, Math.PI, 0, 0);
  P(shoulder, SPH, l.hand, 0, -.565, .012, .045 * thick, .055, .042 * thick);
}
function leg(hip: THREE.Group, l: Limbs, thick = 1) {
  P(hip, CYL, l.thigh, 0, -.21, 0, .08 * thick, .44, .085 * thick, Math.PI, 0, 0, true);
  P(hip, SPH, l.thigh, 0, -.43, .01, .066 * thick, .066, .07 * thick);
  P(hip, CYL, l.shin, 0, -.62, 0, .06 * thick, .36, .064 * thick, Math.PI, 0, 0, true);
  P(hip, BOX, l.foot, 0, -.81, .045, .105 * thick, .1, .23);
  P(hip, SPH, l.foot, 0, -.82, .15, .055 * thick, .045, .06);
}
function pivots(torso: THREE.Group, root: THREE.Group, shoulders: THREE.Group[], hips: THREE.Group[], width = .27) {
  shoulders.forEach((s, i) => { s.position.set((i ? 1 : -1) * width, 1.40, 0); s.rotation.z = (i ? 1 : -1) * .1; torso.add(s); });
  hips.forEach((h, i) => { h.position.set((i ? 1 : -1) * .115, .86, 0); root.add(h); });
}
function humanHead(torso: THREE.Group, k: Kit, y = 1.595) {
  P(torso, TUBE, k.skin, 0, y - .125, 0, .052, .09, .052);
  P(torso, SPH, k.skin, 0, y, .005, .093, .115, .103, 0, 0, 0, true);
  P(torso, SPH, k.skin, 0, y - .01, .1, .017, .026, .022);                 // nose
  P(torso, BOX, k.hair, -.034, y + .025, .094, .034, .009, .01);          // brows
  P(torso, BOX, k.hair, .034, y + .025, .094, .034, .009, .01);
  P(torso, SPH, k.skin, -.093, y - .005, 0, .018, .03, .022);             // ears
  P(torso, SPH, k.skin, .093, y - .005, 0, .018, .03, .022);
}
// one sword-hand grip: blade along +z, held pointing at the ground ahead
function grip(hand: THREE.Group, tilt = 1.12) {
  const g = new THREE.Group();
  g.position.set(0, -.55, .01);
  g.rotation.x = tilt;
  hand.add(g);
  return g;
}

// ---------------------------------------------------------------- 戰鬥夥伴
function companion(torso: THREE.Group, root: THREE.Group, sh: THREE.Group[], hp: THREE.Group[], k: Kit, mat: Materials) {
  pivots(torso, root, sh, hp, .28);
  const limbs: Limbs = { upper: k.rust, fore: k.rust, hand: k.dark, thigh: k.trousers, shin: k.rust, foot: k.dark };
  // body: rounded breastplate over a mail-dark core, banded belly, belt and pouches
  P(torso, SPH, k.trousers, 0, .93, 0, .17, .11, .12);
  P(torso, CYL, k.dark, 0, 1.07, 0, .15, .24, .11);
  P(torso, SPH, k.rust, 0, 1.30, .015, .23, .21, .16, 0, 0, 0, true);
  for (let i = 0; i < 3; i++) P(torso, BOX, k.dark, 0, 1.13 - i * .06, .02, .3 - i * .02, .055, .21 - i * .01, .12);
  P(torso, BOX, k.leather, 0, .955, 0, .35, .055, .25);
  P(torso, BOX, k.brass, 0, .955, .128, .06, .05, .012);
  P(torso, BOX, k.leather, -.15, .9, .09, .08, .09, .06);
  P(torso, BOX, k.leather, .16, .9, .02, .06, .1, .08);
  P(torso, TORUS, k.brass, .06, .89, .13, .028, .028, .08);
  P(torso, SPH, mat.glow, -.075, 1.34, .17, .026, .026, .016);              // cyan core gem
  P(torso, TORUS, k.brass, -.075, 1.34, .168, .034, .034, .2);
  // tabard: torn red cloth front and back, iron tassets at the hips
  tatters(torso, k.red, .93, .15, .13, -.55, .55, 5, .28, .48, 11, .075);
  tatters(torso, k.red, .93, .15, .13, Math.PI - .5, Math.PI + .5, 4, .22, .4, 12, .08);
  for (const s of [-1, 1]) P(torso, BOX, k.rust, s * .17, .86, .01, .09, .17, .17, 0, 0, s * .12);
  // great helm with a cyan sight slit, gorget and red scarf trailing to the left
  P(torso, CYL, k.rust, 0, 1.47, 0, .11, .1, .1);
  P(torso, TUBE, k.rust, 0, 1.595, 0, .108, .2, .118, 0, 0, 0, true);
  P(torso, SPH, k.rust, 0, 1.695, 0, .108, .055, .118);
  P(torso, BOX, k.dark, 0, 1.585, .1, .17, .17, .05);
  P(torso, BOX, mat.glow, 0, 1.612, .126, .13, .014, .01);
  P(torso, BOX, k.dark, 0, 1.55, .127, .012, .06, .01);
  P(torso, BOX, k.brass, 0, 1.705, 0, .02, .035, .23);
  P(torso, TUBE, k.red, 0, 1.465, 0, .135, .07, .125);
  P(torso, BOX, k.red, -.1, 1.36, -.12, .09, .3, .014, .55, .3, .5);
  P(torso, BOX, k.red, -.2, 1.28, -.16, .07, .26, .012, .45, .4, .9);
  P(torso, BOX, k.red, -.28, 1.2, -.2, .05, .18, .01, .35, .5, 1.2);
  for (const [i, s] of [[0, -1], [1, 1]] as const) {
    arm(sh[i], limbs, 1.2);
    // layered pauldron and vambrace
    P(sh[i], SPH, k.rust, s * .015, .015, 0, .11, .075, .12);
    P(sh[i], BOX, k.dark, s * .06, -.03, 0, .13, .03, .16, 0, 0, s * .5);
    P(sh[i], BOX, k.rust, s * .08, -.08, 0, .11, .028, .15, 0, 0, s * .7);
    P(sh[i], BOX, k.rust, 0, -.17, .01, .1, .16, .1);
    P(sh[i], SPH, k.brass, 0, -.3, .02, .058, .05, .058);
    P(sh[i], CYL, k.rust, 0, -.44, .005, .058, .2, .058, Math.PI, 0, 0);
    leg(hp[i], limbs, 1.05);
    P(hp[i], BOX, k.rust, 0, -.18, .035, .14, .3, .1);
    P(hp[i], SPH, k.brass, 0, -.43, .05, .07, .065, .05);
  }
  // heater shield on the off arm
  const shield = new THREE.Group();
  shield.position.set(-.07, -.4, .08);
  shield.rotation.y = -1.05;              // face turned forward and out
  sh[0].add(shield);
  P(shield, BOX, k.rust, 0, 0, 0, .035, .44, .34);
  P(shield, BOX, k.rust, 0, -.24, 0, .035, .19, .19, Math.PI / 4, 0, 0);
  P(shield, BOX, k.brass, -.021, 0, 0, .01, .44, .025);
  P(shield, BOX, k.brass, -.021, .08, 0, .01, .025, .3);
  P(shield, BOX, k.brass, -.021, .2, 0, .01, .025, .34);
  P(shield, SPH, k.brass, -.025, 0, 0, .02, .04, .04);
  // broad short sword
  const g = grip(sh[1]);
  P(g, TUBE, k.leather, 0, 0, 0, .02, .16, .02, Math.PI / 2, 0, 0);
  P(g, SPH, k.brass, 0, 0, -.09, .03, .03, .03);
  P(g, BOX, k.brass, 0, 0, .1, .035, .26, .04);
  const blade = P(g, BOX, k.blade, 0, 0, .52, .022, .135, .8);
  P(g, BOX, k.blade, 0, 0, .94, .022, .095, .095, Math.PI / 4, 0, 0);
  P(g, BOX, k.dark, .012, 0, .5, .004, .025, .7);
  return blade;
}

// ---------------------------------------------------------------- 陸鉚（鍛冶領班）
function smith(torso: THREE.Group, root: THREE.Group, sh: THREE.Group[], hp: THREE.Group[], k: Kit, mat: Materials) {
  pivots(torso, root, sh, hp, .29);
  const shirt = mat.costume(0x2e2724, 0, .88);
  const apron = mat.costume(0x60402a, .05, .74);
  const limbs: Limbs = { upper: shirt, fore: k.skin, hand: k.skin, thigh: k.trousers, shin: k.boot, foot: k.boot };
  P(torso, SPH, k.trousers, 0, .93, 0, .18, .12, .13);
  P(torso, CYL, shirt, 0, 1.07, 0, .18, .25, .13);
  P(torso, SPH, shirt, 0, 1.29, 0, .245, .21, .155, 0, 0, 0, true);
  P(torso, SPH, k.skin, 0, 1.43, .07, .06, .05, .04);                     // open collar
  // leather apron to the knees with a torn hem, straps and a tool pocket
  P(torso, BOX, apron, 0, 1.03, .155, .34, .58, .02, -.04, 0, 0, true);
  P(torso, BOX, apron, 0, .62, .17, .37, .3, .02, -.08, 0, 0);
  tatters(torso, apron, .48, .1, .18, -.25, .25, 5, .05, .14, 21, .075);
  for (const s of [-1, 1]) P(torso, BOX, apron, s * .11, 1.38, .1, .035, .17, .015, -.3, 0, 0);
  P(torso, BOX, k.leather, -.07, 1.0, .172, .13, .14, .02);
  for (let i = 0; i < 3; i++) P(torso, TUBE, i === 1 ? k.dark : k.brass, -.1 + i * .03, 1.1, .178, .008, .1, .008);
  P(torso, BOX, k.leather, 0, .96, 0, .37, .05, .27);
  P(torso, BOX, k.brass, 0, .96, .14, .05, .045, .01);
  P(torso, BOX, k.red, .17, .82, .13, .085, .24, .014, .05, .4, .1);       // rag at the belt
  P(torso, BOX, k.red, .19, .72, .12, .06, .1, .012, .08, .4, -.15);
  // strap across the chest to the single shoulder plate
  P(torso, BOX, k.leather, -.04, 1.3, .15, .04, .4, .015, 0, 0, .75);
  // head: dark topknot, brow goggles, full beard
  humanHead(torso, k, 1.6);
  P(torso, SPH, k.hair, 0, 1.64, -.012, .1, .08, .108);
  P(torso, SPH, k.hair, 0, 1.73, -.02, .038, .042, .038);
  P(torso, TUBE, k.leather, 0, 1.655, 0, .101, .022, .109);
  for (const s of [-1, 1]) {
    P(torso, TUBE, k.brass, s * .04, 1.668, .1, .028, .022, .028, Math.PI / 2 - .5, 0, 0);
    P(torso, TUBE, mat.lamp(0xd9a352, .35), s * .04, 1.672, .112, .02, .006, .02, Math.PI / 2 - .5, 0, 0);
  }
  P(torso, SPH, k.hair, 0, 1.525, .055, .085, .075, .065);
  P(torso, BOX, k.hair, 0, 1.565, .1, .07, .016, .02);
  for (const [i, s] of [[0, -1], [1, 1]] as const) {
    arm(sh[i], limbs, 1.18);
    P(sh[i], TUBE, shirt, 0, -.29, 0, .072, .05, .072);                    // rolled sleeve
    P(sh[i], CYL, k.leather, 0, -.49, .005, .066, .09, .066, Math.PI, 0, 0);
    leg(hp[i], limbs, 1.12);
    P(hp[i], TUBE, k.boot, 0, -.47, 0, .072, .04, .076);
  }
  P(sh[0], SPH, k.rust, -.015, .02, 0, .11, .075, .12);
  P(sh[0], BOX, k.rust, -.06, -.04, 0, .12, .026, .15, 0, 0, -.6);
  // forging hammer hanging from the right hand
  const g = grip(sh[1], Math.PI / 2 + .25);
  const handle = P(g, TUBE, k.leather, 0, 0, .2, .02, .5, .02, Math.PI / 2, 0, 0);
  P(g, BOX, k.dark, 0, 0, .46, .085, .2, .085);
  P(g, TUBE, k.brass, 0, 0, .46, .05, .02, .05, Math.PI / 2, 0, 0);
  return handle;
}

// ---------------------------------------------------------------- 岑曜（觀星員）
function astronomer(torso: THREE.Group, root: THREE.Group, sh: THREE.Group[], hp: THREE.Group[], k: Kit, mat: Materials) {
  pivots(torso, root, sh, hp, .25);
  const coat = mat.costume(0x262f4c, .02, .84);
  const trim = mat.costume(0x181d30, .02, .8);
  const canvas = mat.costume(0xb8a780, 0, .9);
  const limbs: Limbs = { upper: coat, fore: coat, hand: k.leather, thigh: k.trousers, shin: k.boot, foot: k.boot };
  P(torso, SPH, k.trousers, 0, .93, 0, .16, .11, .115);
  P(torso, CYL, coat, 0, 1.08, 0, .15, .25, .11);
  P(torso, SPH, coat, 0, 1.29, 0, .2, .2, .135, 0, 0, 0, true);
  // long coat: flared skirt to the shins, dark front opening, tails behind
  P(torso, CYL, coat, 0, .7, 0, .21, .66, .165, 0, 0, 0, true);
  P(torso, BOX, trim, 0, .72, .165, .035, .64, .012);
  P(torso, BOX, coat, 0, .52, -.13, .3, .34, .02, .18, 0, 0);
  for (let i = 0; i < 4; i++) P(torso, SPH, k.brass, .03, 1.32 - i * .08, .132, .011, .011, .006);
  // high collar
  P(torso, CYL, coat, 0, 1.5, 0, .1, .14, .095);
  for (const s of [-1, 1]) P(torso, BOX, coat, s * .065, 1.55, .05, .075, .12, .014, -.2, s * .5, s * .2);
  // belts, cross strap, satchel of observation sheets, compass on a chain
  P(torso, BOX, k.leather, 0, 1.03, 0, .32, .045, .24);
  P(torso, BOX, k.brass, 0, 1.03, .123, .045, .04, .01);
  P(torso, BOX, k.leather, 0, .95, 0, .35, .035, .27, 0, 0, .12);
  P(torso, BOX, k.leather, .02, 1.26, .14, .035, .42, .015, 0, 0, -.6);
  P(torso, BOX, canvas, -.16, .9, .1, .07, .16, .13);
  P(torso, BOX, mat.costume(0xe0d6bb, 0, .92), -.16, .99, .1, .05, .05, .1);
  P(torso, TUBE, k.brass, .07, 1.12, .15, .034, .012, .034, Math.PI / 2, 0, 0);
  P(torso, BOX, mat.lamp(0x9fd6e6, .6), .07, 1.12, .157, .004, .03, .003, 0, 0, .7);
  // head: dark hair tied in a bun, side strands
  humanHead(torso, k, 1.6);
  P(torso, SPH, k.hair, 0, 1.645, -.015, .1, .08, .108);
  P(torso, SPH, k.hair, 0, 1.68, -.08, .042, .042, .042);
  for (const s of [-1, 1]) P(torso, BOX, k.hair, s * .082, 1.56, .04, .022, .13, .035, 0, 0, s * -.08);
  for (const [i] of [[0], [1]] as const) {
    arm(sh[i], limbs);
    P(sh[i], TUBE, trim, 0, -.52, .005, .056, .05, .056);
    leg(hp[i], limbs);
    P(hp[i], CYL, k.boot, 0, -.6, 0, .068, .32, .072, Math.PI, 0, 0);
  }
  // brass spyglass held upright against the shoulder
  const g = grip(sh[1], Math.PI - .28);
  const glass = P(g, TUBE, k.brass, 0, 0, .14, .022, .3, .022, Math.PI / 2, 0, 0);
  P(g, TUBE, k.brass, 0, 0, .38, .027, .2, .027, Math.PI / 2, 0, 0);
  P(g, TUBE, k.dark, 0, 0, .49, .031, .04, .031, Math.PI / 2, 0, 0);
  P(g, TUBE, k.leather, 0, 0, .3, .029, .04, .029, Math.PI / 2, 0, 0);
  return glass;
}

// ---------------------------------------------------------------- 吊籠工人
function worker(torso: THREE.Group, root: THREE.Group, sh: THREE.Group[], hp: THREE.Group[], k: Kit, mat: Materials) {
  pivots(torso, root, sh, hp, .27);
  const jacket = mat.costume(0x4e4b34, .02, .88);
  const pants = mat.costume(0x433f2d, 0, .9);
  const harness = mat.costume(0xb07a28, .05, .7);
  const rope = mat.costume(0x8c7451, 0, .95);
  const hat = mat.costume(0x6e4a32, .5, .6, .4);
  const limbs: Limbs = { upper: jacket, fore: jacket, hand: k.leather, thigh: pants, shin: pants, foot: k.boot };
  P(torso, SPH, pants, 0, .93, 0, .17, .115, .125);
  P(torso, CYL, jacket, 0, 1.08, 0, .16, .25, .12);
  P(torso, SPH, jacket, 0, 1.29, 0, .215, .2, .145, 0, 0, 0, true);
  P(torso, CYL, jacket, 0, 1.47, 0, .085, .07, .08);
  for (const s of [-1, 1]) {
    P(torso, BOX, jacket, s * .08, 1.31, .14, .08, .07, .016);             // chest pockets
    P(torso, BOX, harness, s * .085, 1.27, .145, .038, .4, .012, 0, 0, s * .1);
    P(torso, BOX, harness, s * .085, 1.27, -.14, .038, .4, .012, 0, 0, s * -.1);
  }
  P(torso, BOX, harness, 0, 1.17, .15, .2, .035, .012);
  P(torso, BOX, k.brass, 0, 1.17, .156, .04, .04, .01);
  P(torso, BOX, harness, 0, .98, 0, .35, .06, .265);
  for (const s of [-1, 1]) P(torso, TORUS, k.brass, s * .16, .93, .09, .03, .036, .06, 0, s * .4, 0);
  P(torso, BOX, k.leather, .14, .92, .1, .07, .08, .06);
  // coiled rope slung across the back
  for (let i = 0; i < 4; i++) P(torso, TORUS, rope, -.02 + i * .012, 1.2 - i * .01, -.19 - i * .022, .16 - i * .006, .19 - i * .006, .5, 0, 0, .5);
  P(torso, BOX, rope, -.1, 1.33, .02, .03, .4, .03, 0, 0, .75);
  // head: hard hat with a lamp, short hair under the brim
  humanHead(torso, k, 1.595);
  P(torso, SPH, k.hair, 0, 1.6, -.04, .097, .1, .09);
  P(torso, SPH, hat, 0, 1.66, 0, .114, .078, .124);
  P(torso, TUBE, hat, 0, 1.64, .012, .134, .012, .145);
  P(torso, TUBE, k.brass, 0, 1.672, .118, .026, .03, .026, Math.PI / 2, 0, 0);
  P(torso, TUBE, mat.ember, 0, 1.672, .135, .019, .006, .019, Math.PI / 2, 0, 0);
  for (const [i] of [[0], [1]] as const) {
    arm(sh[i], limbs, 1.05);
    leg(hp[i], limbs, 1.08);
    P(hp[i], TUBE, harness, 0, -.07, 0, .088, .03, .093);
    P(hp[i], BOX, pants, (i ? 1 : -1) * .075, -.24, .01, .03, .12, .09);
    P(hp[i], CYL, k.boot, 0, -.7, 0, .07, .2, .075, Math.PI, 0, 0);
  }
  // oil lantern in the left hand
  const hand = sh[0];
  P(hand, TORUS, k.brass, 0, -.61, .02, .03, .03, .5, 0, Math.PI / 2, 0);
  P(hand, CONE, k.dark, 0, -.655, .02, .042, .03, .042);
  P(hand, TUBE, k.dark, 0, -.71, .02, .04, .085, .04);
  const flame = P(hand, SPH, mat.ember, 0, -.71, .02, .032, .045, .032);
  P(hand, TUBE, k.dark, 0, -.76, .02, .046, .018, .046);
  return flame;
}

// ---------------------------------------------------------------- 失控監工
function overseer(torso: THREE.Group, root: THREE.Group, sh: THREE.Group[], hp: THREE.Group[], k: Kit, mat: Materials) {
  pivots(torso, root, sh, hp, .28);
  const red = mat.costume(0x6e2d1e, .3, .8, 1);
  const hose = mat.costume(0x1f1b19, .2, .55);
  const limbs: Limbs = { upper: k.dark, fore: red, hand: k.dark, thigh: k.dark, shin: red, foot: k.dark };
  P(torso, BOX, k.dark, 0, .94, 0, .32, .13, .22);
  P(torso, CYL, k.dark, 0, 1.08, 0, .16, .2, .13);
  P(torso, BOX, k.dark, 0, 1.28, 0, .42, .32, .27, 0, 0, 0, true);
  P(torso, BOX, red, 0, 1.33, .1, .4, .24, .1, -.1, 0, 0);
  P(torso, BOX, red, 0, 1.16, .1, .3, .08, .08);
  for (let i = 0; i < 4; i++) P(torso, SPH, k.brass, -.16 + i * .107, 1.44, .14, .012, .012, .008);
  // counterweight pack and hoses looping to the shoulders
  P(torso, BOX, k.dark, 0, 1.3, -.2, .3, .32, .14);
  P(torso, TUBE, k.rust, 0, 1.3, -.28, .07, .26, .07);
  for (const s of [-1, 1]) P(torso, TORUS, hose, s * .17, 1.34, -.06, .13, .13, .4, 0, Math.PI / 2, 0);
  P(torso, TORUS, hose, 0, 1.12, .02, .17, .1, .3, Math.PI / 2, 0, 0);
  // squat helmet between the shoulders, red eye slits
  P(torso, BOX, k.rust, 0, 1.55, .02, .17, .17, .18);
  P(torso, BOX, k.dark, 0, 1.52, .11, .14, .08, .025);
  for (let i = 0; i < 3; i++) P(torso, BOX, hose, 0, 1.495 + i * .022, .124, .11, .006, .005);
  for (const s of [-1, 1]) P(torso, BOX, k.eye, s * .035, 1.585, .113, .042, .016, .008);
  P(torso, BOX, red, 0, 1.645, .01, .05, .03, .17);
  // torn red skirt and iron tassets
  tatters(torso, k.red, .92, .17, .14, -.6, .6, 5, .26, .44, 31, .085);
  tatters(torso, k.red, .92, .17, .14, Math.PI - .5, Math.PI + .5, 4, .2, .36, 32, .09);
  for (const s of [-1, 1]) P(torso, BOX, red, s * .19, .85, 0, .1, .18, .2, 0, 0, s * .14);
  for (const [i, s] of [[0, -1], [1, 1]] as const) {
    arm(sh[i], limbs, 1.4);
    P(sh[i], BOX, red, s * .035, .03, 0, .22, .15, .27, 0, 0, s * .15);
    P(sh[i], BOX, red, s * .06, -.08, 0, .19, .08, .25, 0, 0, s * .35);
    P(sh[i], BOX, k.brass, s * .035, .11, 0, .2, .018, .25, 0, 0, s * .15);
    P(sh[i], BOX, red, 0, -.44, 0, .15, .22, .16);
    P(sh[i], TUBE, k.brass, s * .06, -.22, -.05, .016, .2, .016);
    P(sh[i], BOX, k.dark, 0, -.585, .02, .11, .1, .11);
    leg(hp[i], limbs, 1.3);
    P(hp[i], BOX, red, 0, -.6, .03, .16, .3, .16);
    P(hp[i], SPH, k.brass, 0, -.43, .07, .06, .06, .04);
    P(hp[i], BOX, k.dark, 0, -.8, .06, .17, .12, .3);
  }
  // rusted cleaver
  const g = grip(sh[1]);
  P(g, TUBE, k.leather, 0, 0, 0, .024, .2, .024, Math.PI / 2, 0, 0);
  P(g, BOX, k.dark, 0, 0, .11, .04, .1, .05);
  const blade = P(g, BOX, red, 0, 0, .58, .03, .27, .9);
  P(g, BOX, red, 0, -.07, 1.03, .03, .14, .1);
  P(g, BOX, k.blade, 0, .135, .58, .033, .025, .88);
  return blade;
}

// ---------------------------------------------------------------- 巡梁獵犬
function hound(torso: THREE.Group, root: THREE.Group, sh: THREE.Group[], hp: THREE.Group[], k: Kit, mat: Materials) {
  const sinew = mat.costume(0x5e1b17, .25, .55);
  const bone = mat.costume(0xcdbf9e, .1, .6);
  // ribbed chassis over red cable muscle
  P(torso, SPH, sinew, 0, .7, .04, .13, .15, .36);
  for (let i = 0; i < 5; i++) P(torso, TORUS, k.rust, 0, .7, .3 - i * .085, .155 - i * .004, .19 - i * .008, .45);
  P(torso, SPH, k.rust, 0, .69, .36, .17, .2, .15, 0, 0, 0, true);
  P(torso, SPH, k.dark, 0, .72, -.3, .15, .15, .19, 0, 0, 0, true);
  P(torso, BOX, k.rust, 0, .82, -.3, .24, .05, .26, -.05, 0, 0);
  for (let i = 0; i < 7; i++) {
    const z = .4 - i * .12;
    P(torso, BOX, i % 2 ? k.dark : k.rust, 0, .88 - Math.abs(z) * .06, z, .08, .04, .1);
    P(torso, CONE, k.brass, 0, .92 - Math.abs(z) * .06, z, .016, .05, .016, -.4, 0, 0);
  }
  for (const s of [-1, 1]) {
    P(torso, TUBE, k.brass, s * .17, .66, .3, .08, .025, .08, 0, 0, Math.PI / 2);
    P(torso, TUBE, k.brass, s * .16, .68, -.3, .07, .025, .07, 0, 0, Math.PI / 2);
    P(torso, BOX, k.brass, s * .15, .58, .06, .02, .08, .3);
  }
  tatters(torso, k.red, .6, .15, .2, Math.PI / 2 - .5, Math.PI / 2 + .5, 3, .12, .22, 41, .07);
  tatters(torso, k.red, .6, .15, .2, -Math.PI / 2 - .5, -Math.PI / 2 + .5, 3, .12, .22, 42, .07);
  // neck, wolf head, open jaw with teeth, ears, red eyes
  P(torso, CYL, k.dark, 0, .8, .5, .075, .22, .075, 1.0, 0, 0);
  P(torso, BOX, k.rust, 0, .89, .6, .17, .14, .2, .1, 0, 0, true);
  P(torso, BOX, k.rust, 0, .85, .76, .11, .085, .2, .18, 0, 0);
  P(torso, BOX, k.dark, 0, .77, .72, .095, .035, .22, .34, 0, 0);
  for (const s of [-1, 1]) {
    P(torso, CONE, k.rust, s * .06, 1.0, .55, .035, .11, .03, -.25, 0, s * -.2);
    P(torso, SPH, k.eye, s * .062, .905, .69, .02, .016, .016);
    for (let i = 0; i < 3; i++) P(torso, CONE, bone, s * .035, .8, .8 - i * .045, .01, .03, .01, Math.PI, 0, 0);
  }
  // segmented tail curling up to a brass sting
  const tail: [number, number][] = [[.84, -.5], [.93, -.6], [1.04, -.65], [1.14, -.63], [1.21, -.56]];
  tail.forEach(([y, z], i) => P(torso, SPH, i % 2 ? k.dark : k.rust, 0, y, z, .045 - i * .004, .05, .05));
  P(torso, CONE, k.brass, 0, 1.24, -.5, .025, .12, .025, .9, 0, 0);
  // digitigrade legs with brass knees and claws
  const legs: [THREE.Group, number, number][] = [[sh[0], .3, 1], [sh[1], .3, 1], [hp[0], -.3, -1], [hp[1], -.3, -1]];
  legs.forEach(([g, z, front], i) => {
    const side = i % 2 === 0 ? -1 : 1;
    g.position.set(side * .14, .62, z);
    g.rotation.set(0, 0, 0);
    root.add(g);
    P(g, BOX, k.rust, 0, -.12, -front * .02, .09, .27, .13, front * .15, 0, 0);
    P(g, SPH, k.brass, 0, -.28, front * -.04, .045, .045, .045);
    P(g, TUBE, k.dark, 0, -.42, front * -.01, .03, .27, .03, -front * .2, 0, 0);
    P(g, TUBE, k.brass, side * .03, -.4, front * -.02, .01, .22, .01, -front * .2, 0, 0);
    P(g, BOX, k.dark, 0, -.585, .04, .085, .045, .13);
    for (let c = -1; c <= 1; c++) P(g, CONE, k.brass, c * .028, -.595, .12, .011, .05, .011, Math.PI / 2, 0, 0);
  });
  const hidden = P(torso, BOX, k.dark, 0, 0, 0, .01, .01, .01);
  hidden.visible = false;
  return hidden;
}

// ---------------------------------------------------------------- 星穹鋼鐵帝王
function emperor(torso: THREE.Group, root: THREE.Group, sh: THREE.Group[], hp: THREE.Group[], k: Kit, mat: Materials) {
  pivots(torso, root, sh, hp, .3);
  const star = mat.lamp(0xb49cff, 2.2);
  const limbs: Limbs = { upper: k.dark, fore: k.rust, hand: k.dark, thigh: k.trousers, shin: k.rust, foot: k.dark };
  P(torso, SPH, k.trousers, 0, .93, 0, .18, .12, .13);
  P(torso, CYL, k.dark, 0, 1.07, 0, .17, .24, .12);
  P(torso, SPH, k.dark, 0, 1.3, .015, .28, .23, .18, 0, 0, 0, true);
  for (let i = 0; i < 3; i++) P(torso, BOX, k.rust, 0, 1.13 - i * .06, .03, .36 - i * .02, .06, .24, .12);
  // chest compass sharing the giant mirror's scale (boss.md)
  P(torso, TUBE, k.brass, 0, 1.31, .17, .135, .025, .135, Math.PI / 2, 0, 0);
  P(torso, TORUS, k.brass, 0, 1.31, .185, .135, .135, .4);
  for (let i = 0; i < 4; i++) {
    const long = i % 2 === 0;
    P(torso, BOX, star, 0, 1.31, .188, .012, long ? .25 : .15, .006, 0, 0, i * Math.PI / 4);
  }
  P(torso, SPH, star, 0, 1.31, .19, .025, .025, .012);
  // scale tassets and a long torn red skirt
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 7; i++) {
      const a = -1.1 + i * (2.2 / 6);
      P(torso, BOX, row ? k.rust : k.dark, Math.sin(a) * .19, .9 - row * .1, Math.cos(a) * .15, .085, .12, .02, .12, a, 0);
    }
  }
  tatters(torso, k.red, .86, .16, .14, -.7, .7, 7, .3, .5, 51, .07);
  tatters(torso, k.red, .86, .16, .14, Math.PI - .7, Math.PI + .7, 6, .3, .52, 52, .08);
  // helm, slit visor, spiked crown
  P(torso, CYL, k.dark, 0, 1.47, 0, .12, .1, .11);
  P(torso, TUBE, k.dark, 0, 1.6, 0, .11, .2, .12, 0, 0, 0, true);
  P(torso, SPH, k.dark, 0, 1.7, 0, .11, .05, .12);
  P(torso, BOX, k.rust, 0, 1.59, .1, .17, .17, .05);
  P(torso, BOX, mat.lamp(0xffd27a, 1.4), 0, 1.615, .126, .12, .012, .01);
  P(torso, TUBE, k.brass, 0, 1.73, 0, .118, .04, .125);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    P(torso, CONE, k.brass, Math.sin(a) * .11, 1.8, Math.cos(a) * .115, .022, i % 2 ? .07 : .11, .022);
  }
  P(torso, SPH, star, 0, 1.745, .125, .018, .022, .01);
  // armillary halo behind the shoulders with a violet crystal mast
  P(torso, TORUS, k.brass, 0, 1.5, -.24, .3, .3, .2);
  P(torso, TORUS, k.brass, 0, 1.5, -.24, .25, .25, .2, 0, .9, 0);
  P(torso, TORUS, k.brass, 0, 1.5, -.24, .22, .22, .2, Math.PI / 2, 0, 0);
  P(torso, TUBE, k.brass, 0, 1.78, -.24, .012, .3, .012);
  P(torso, CONE, star, 0, 1.97, -.24, .028, .08, .028);
  P(torso, SPH, k.brass, 0, 1.5, -.24, .04, .04, .04);
  for (const [i, s] of [[0, -1], [1, 1]] as const) {
    arm(sh[i], limbs, 1.4);
    for (let j = 0; j < 3; j++) P(sh[i], BOX, j % 2 ? k.rust : k.dark, s * (.02 + j * .035), .05 - j * .065, 0, .2 - j * .03, .04, .22 - j * .02, 0, 0, s * (.3 + j * .25));
    P(sh[i], BOX, k.rust, 0, -.17, .01, .12, .17, .12);
    P(sh[i], CONE, k.brass, s * .06, .12, 0, .02, .09, .02, 0, 0, -s * .3);
    P(sh[i], SPH, k.brass, 0, -.3, .02, .06, .055, .06);
    P(sh[i], CYL, k.rust, 0, -.44, .005, .065, .22, .065, Math.PI, 0, 0);
    leg(hp[i], limbs, 1.3);
    P(hp[i], BOX, k.dark, 0, -.17, .04, .17, .3, .12);
    P(hp[i], SPH, k.brass, 0, -.43, .06, .075, .07, .05);
    P(hp[i], BOX, k.dark, 0, -.8, .055, .13, .12, .27);
  }
  // tall kite shield with the compass star
  const arm0 = sh[0];
  P(arm0, BOX, k.dark, -.09, -.34, .06, .04, .58, .4);
  P(arm0, BOX, k.dark, -.09, -.66, .06, .04, .26, .26, Math.PI / 4, 0, 0);
  for (const [y, h, w] of [[-.34, .58, .03], [-.08, .03, .4]] as const) P(arm0, BOX, k.brass, -.112, y, .06, .012, h, w);
  P(arm0, TORUS, k.brass, -.115, -.4, .06, .11, .11, .3, 0, Math.PI / 2, 0);
  for (let i = 0; i < 4; i++) P(arm0, BOX, k.brass, -.118, -.4, .06, .008, i % 2 ? .14 : .22, .012, i * Math.PI / 4, 0, 0);
  // serrated greatsword
  const g = grip(sh[1]);
  P(g, TUBE, k.leather, 0, 0, 0, .022, .22, .022, Math.PI / 2, 0, 0);
  P(g, SPH, k.brass, 0, 0, -.13, .035, .035, .035);
  P(g, BOX, k.brass, 0, 0, .12, .04, .32, .045);
  for (const s of [-1, 1]) P(g, SPH, k.brass, 0, s * .16, .12, .03, .03, .03);
  const blade = P(g, BOX, k.blade, 0, 0, .78, .025, .17, 1.26);
  P(g, BOX, k.blade, 0, 0, 1.43, .025, .12, .12, Math.PI / 4, 0, 0);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) P(g, BOX, k.blade, 0, s * .085, .3 + i * .115, .02, .045, .045, Math.PI / 4, 0, 0);
  P(g, BOX, k.dark, .014, 0, .74, .004, .03, 1.1);
  return blade;
}

const BUILDERS = { ally: companion, smith, astronomer, worker, guard: overseer, beast: hound, boss: emperor };

/** Builds a Floor 084 character on the rig's groups and returns its blade (or a stand-in). */
export function dressCast(kind: CastKind, mat: Materials, root: THREE.Group, torso: THREE.Group,
  shoulders: THREE.Group[], hips: THREE.Group[]) {
  return BUILDERS[kind](torso, root, shoulders, hips, kit(mat), mat);
}
