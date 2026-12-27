/**
 * Single source of truth for Floor 001 weapons (`sword`, `rapier`, `curved`),
 * localStorage persistence (`sao_f001_weapon`), and unified procedural character rig builder
 * with leak-free `disposeObject3D` cleanup on weapon swaps.
 */

import * as THREE from 'three';
import { disposeObject3D } from './disposable.js';

/** @typedef {import('./types.js').WeaponId} WeaponId */
/** @typedef {import('./types.js').WeaponSpec} WeaponSpec */

export const WEAPON_STORAGE_KEY = 'sao_f001_weapon';

/** @type {Readonly<Record<WeaponId, Readonly<WeaponSpec>>>} */
export const WEAPONS = Object.freeze({
  sword: Object.freeze({
    id: 'sword',
    name: '新手單手直劍',
    en: 'One-Handed Straight Sword',
    lightDmg: 105,
    skillDmg: 310,
    skillName: 'VERTICAL SQUARE · 垂直四方斬',
    trailHex: 0x6ce8ff,
    trailCss: '#7ceeff',
    recovery: 0.48,
    range: 3.4,
    bladeLen: 1.18,
    bladeCol: 0xdbe4ef,
    width: 0.068,
    desc: '劍技：垂直四方斬 · 蒼藍光軌 · 均衡收招'
  }),
  rapier: Object.freeze({
    id: 'rapier',
    name: '精鋼細劍',
    en: 'Tempered Steel Rapier',
    lightDmg: 92,
    skillDmg: 335,
    skillName: 'LINEAR FLURRY · 線性連刺',
    trailHex: 0xffb8cc,
    trailCss: '#ffc2d4',
    recovery: 0.34,
    range: 3.65,
    bladeLen: 1.28,
    bladeCol: 0xedf2f7,
    width: 0.028,
    desc: '劍技：線性連刺 · 櫻粉光軌 · 極速硬直'
  }),
  curved: Object.freeze({
    id: 'curved',
    name: '單手曲刀',
    en: 'One-Handed Curved Sabre',
    lightDmg: 124,
    skillDmg: 355,
    skillName: 'REAVER ARC · 奪命弧斬',
    trailHex: 0xf7c976,
    trailCss: '#f8d288',
    recovery: 0.58,
    range: 3.55,
    bladeLen: 1.24,
    bladeCol: 0xe2dfd9,
    width: 0.072,
    desc: '劍技：奪命弧斬 · 琥珀光軌 · 高傷重斬'
  })
});

/** @type {readonly Readonly<WeaponSpec>[]} */
export const WEAPON_LIST = Object.freeze([WEAPONS.sword, WEAPONS.rapier, WEAPONS.curved]);

/**
 * @param {string | null | undefined} id
 * @returns {id is WeaponId}
 */
export function isValidWeaponId(id) {
  return id === 'sword' || id === 'rapier' || id === 'curved';
}

/**
 * Retrieve weapon metadata by ID (falls back safely to `'sword'`).
 * @param {string | null | undefined} id
 * @returns {Readonly<WeaponSpec>}
 */
export function getWeaponSpec(id) {
  return isValidWeaponId(id) ? WEAPONS[id] : WEAPONS.sword;
}

/**
 * Read persisted weapon ID from `localStorage['sao_f001_weapon']`.
 * @returns {WeaponId}
 */
export function getSavedWeaponId() {
  try {
    const raw = localStorage.getItem(WEAPON_STORAGE_KEY);
    if (isValidWeaponId(raw)) return raw;
  } catch {
    // Ignore storage access restrictions.
  }
  return 'sword';
}

/**
 * Persist selected weapon ID to `localStorage['sao_f001_weapon']`.
 * @param {string} id
 * @returns {WeaponId}
 */
export function saveWeaponId(id) {
  const canonical = isValidWeaponId(id) ? id : 'sword';
  try {
    localStorage.setItem(WEAPON_STORAGE_KEY, canonical);
  } catch {
    // Ignore storage access restrictions.
  }
  return canonical;
}

/**
 * @typedef {Object} CharacterRigOptions
 * @property {WeaponId} [weaponId='sword']
 * @property {'town' | 'combat'} [variant='combat']
 * @property {number} [coatHex=0x171a22]
 * @property {number} [trimHex=0xd4b47c]
 * @property {number} [hairHex]
 * @property {number} [leatherHex]
 * @property {boolean} [isAlly=false]
 * @property {boolean} [withCape=true]
 * @property {boolean} [castShadow=true]
 */

/**
 * @typedef {Object} CharacterRig
 * @property {THREE.Group} root
 * @property {THREE.Group} body
 * @property {THREE.Mesh | null} cape
 * @property {THREE.Object3D} leftLeg
 * @property {THREE.Object3D} rightLeg
 * @property {THREE.Group | null} armPivot
 * @property {THREE.MeshStandardMaterial} bladeMat
 * @property {THREE.Object3D | null} bladeTip
 * @property {THREE.Object3D | null} bladeBase
 * @property {THREE.Group} weaponGroup
 * @property {WeaponId} weaponId
 * @property {() => void} dispose
 */

/**
 * Unified sculpted SAO swordsman rig builder shared by Town (sheathed back sword + walk legs)
 * and Boss Rotunda (drawn weapon + combat armPivot + bladeTip/bladeBase ribbon anchors).
 * Includes deterministic `dispose()` so weapon swaps never leak GPU memory.
 *
 * @param {CharacterRigOptions} [options]
 * @returns {CharacterRig}
 */
export function buildCharacterRig(options = {}) {
  const {
    weaponId = 'sword',
    variant = 'combat',
    coatHex = 0x171a22,
    trimHex = 0xd4b47c,
    isAlly = false,
    withCape = true,
    castShadow = true
  } = options;

  const spec = getWeaponSpec(weaponId);
  const hairHex = options.hairHex ?? (isAlly ? 0xb87446 : 0x151822);
  const leatherHex = options.leatherHex ?? (isAlly ? 0xefe9dd : 0x242730);

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const coatMat = new THREE.MeshStandardMaterial({
    color: coatHex,
    roughness: 0.48,
    metalness: variant === 'combat' ? 0.28 : 0.25,
    side: THREE.DoubleSide
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: leatherHex,
    roughness: 0.44,
    metalness: 0.34
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimHex,
    roughness: 0.22,
    metalness: 0.88
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf0d6c3,
    roughness: 0.56,
    metalness: 0.04
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairHex,
    roughness: 0.62,
    metalness: 0.1
  });

  // Legs (shared CylinderGeometry for both legs to minimize geometry count)
  const legGeo = new THREE.CylinderGeometry(0.075, 0.06, 0.78, 10);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.12, 0.40, 0);
  const leftLegMesh = new THREE.Mesh(legGeo, leatherMat);
  leftLegMesh.castShadow = castShadow;
  leftLeg.add(leftLegMesh);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.12, 0.40, 0);
  const rightLegMesh = new THREE.Mesh(legGeo, leatherMat);
  rightLegMesh.castShadow = castShadow;
  rightLeg.add(rightLegMesh);

  if (variant === 'combat') {
    const kneeGeo = new THREE.SphereGeometry(0.068, 8, 8);
    const lKnee = new THREE.Mesh(kneeGeo, trimMat);
    lKnee.position.set(0, 0.12, 0.04);
    leftLeg.add(lKnee);
    const rKnee = new THREE.Mesh(kneeGeo, trimMat);
    rKnee.position.set(0, 0.12, 0.04);
    rightLeg.add(rKnee);
  }
  body.add(leftLeg, rightLeg);

  // Tailored Cuirass Torso + Harness
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.64, 14), coatMat);
  torso.position.y = 1.12;
  torso.scale.set(1.08, 1, 0.78);
  torso.castShadow = castShadow;
  body.add(torso);

  if (variant === 'combat') {
    const chestPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.20, 0.34, 12), leatherMat);
    chestPlate.position.set(0, 1.21, 0.02);
    chestPlate.scale.set(1.08, 1, 0.8);
    body.add(chestPlate);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.14, 12, 1, true), coatMat);
    collar.position.y = 1.47;
    body.add(collar);
  }

  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.68, 0.38), trimMat);
  strap.position.set(0, 1.14, 0);
  strap.rotation.z = 0.58;
  body.add(strap);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.225, 0.088, 14), trimMat);
  belt.position.y = 0.83;
  belt.scale.set(1.08, 1, 0.82);
  body.add(belt);

  // Split Armored Longcoat Tails
  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.45, 0.71, 16, 1, true, -Math.PI * 0.82, Math.PI * 1.64),
    coatMat
  );
  skirt.position.y = 0.48;
  skirt.rotation.y = Math.PI;
  skirt.castShadow = castShadow;
  body.add(skirt);

  // Layered Metal Pauldrons (shared geometry)
  const pauldronGeo = new THREE.SphereGeometry(0.122, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62);
  [-0.29, 0.29].forEach((x, idx) => {
    const p = new THREE.Mesh(pauldronGeo, trimMat);
    p.scale.set(1.16, 0.76, 1.05);
    p.position.set(x, 1.38, 0);
    p.rotation.z = idx === 0 ? 0.28 : -0.28;
    p.castShadow = castShadow;
    body.add(p);
  });

  // Head & Anime Hair Silhouette
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 14), skinMat);
  head.position.y = 1.59;
  head.castShadow = castShadow;
  body.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.68),
    hairMat
  );
  hair.position.set(0, 1.62, -0.02);
  body.add(hair);

  if (isAlly) {
    const backHair = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.52, 8), hairMat);
    backHair.position.set(0, 1.35, -0.15);
    backHair.rotation.x = 0.22;
    body.add(backHair);
  }

  // Flowing Cape
  /** @type {THREE.Mesh | null} */
  let cape = null;
  if (withCape) {
    cape = new THREE.Mesh(new THREE.PlaneGeometry(0.61, 1.1, 3, 5), coatMat);
    cape.position.set(0, 0.92, -0.24);
    cape.rotation.x = variant === 'combat' ? 0.18 : 0.16;
    cape.castShadow = castShadow;
    body.add(cape);
  }

  const bladeMat = new THREE.MeshStandardMaterial({
    color: spec.bladeCol,
    metalness: 0.95,
    roughness: 0.13,
    emissive: 0x000000,
    emissiveIntensity: 0
  });

  /** @type {THREE.Group | null} */
  let armPivot = null;
  /** @type {THREE.Object3D | null} */
  let bladeTip = null;
  /** @type {THREE.Object3D | null} */
  let bladeBase = null;
  const weaponGroup = new THREE.Group();

  if (variant === 'town') {
    // Iconic SAO Town Safe-Area silhouette: sword sheathed across the back
    weaponGroup.position.set(0.05, 1.15, -0.25);
    weaponGroup.rotation.z = -0.46;
    body.add(weaponGroup);

    const scabbard = new THREE.Mesh(
      new THREE.BoxGeometry(spec.width * 1.18, spec.bladeLen, 0.035),
      leatherMat
    );
    scabbard.position.y = -0.15;
    weaponGroup.add(scabbard);

    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.05), trimMat);
    guard.position.y = spec.bladeLen * 0.5 - 0.15;
    weaponGroup.add(guard);

    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.26, 8), bladeMat);
    hilt.position.y = spec.bladeLen * 0.5;
    weaponGroup.add(hilt);
  } else {
    // Left Guard Arm
    const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.54, 10), coatMat);
    leftArm.position.set(-0.31, 1.12, 0.04);
    leftArm.rotation.z = 0.16;
    body.add(leftArm);

    const leftGauntlet = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.2, 8), trimMat);
    leftGauntlet.position.set(-0.34, 0.88, 0.07);
    body.add(leftGauntlet);

    // Right Weapon Arm Pivot
    armPivot = new THREE.Group();
    armPivot.position.set(0.30, 1.34, 0.04);
    body.add(armPivot);

    const armMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.48, 10), coatMat);
    armMesh.position.set(0, -0.21, 0.06);
    armMesh.rotation.x = -0.35;
    armPivot.add(armMesh);

    const gauntlet = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.05, 0.18, 8), trimMat);
    gauntlet.position.set(0, -0.35, 0.13);
    gauntlet.rotation.x = -0.35;
    armPivot.add(gauntlet);

    // Drawn Weapon Assembly
    weaponGroup.position.set(0, -0.40, 0.19);
    weaponGroup.rotation.x = Math.PI * 0.38;
    armPivot.add(weaponGroup);

    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(spec.width, spec.bladeLen, 0.018),
      bladeMat
    );
    blade.position.y = spec.bladeLen * 0.5 + 0.08;
    blade.castShadow = castShadow;
    weaponGroup.add(blade);

    const bladePoint = new THREE.Mesh(new THREE.ConeGeometry(spec.width * 0.72, 0.18, 4), bladeMat);
    bladePoint.position.y = spec.bladeLen + 0.17;
    bladePoint.rotation.y = Math.PI / 4;
    weaponGroup.add(bladePoint);

    const guard = new THREE.Mesh(
      new THREE.BoxGeometry(spec.id === 'rapier' ? 0.18 : 0.28, 0.042, 0.055),
      trimMat
    );
    guard.position.y = 0.08;
    weaponGroup.add(guard);

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.24, 8), leatherMat);
    grip.position.y = -0.05;
    weaponGroup.add(grip);

    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), trimMat);
    pommel.position.y = -0.18;
    weaponGroup.add(pommel);

    bladeTip = new THREE.Object3D();
    bladeTip.position.y = spec.bladeLen + 0.22;
    weaponGroup.add(bladeTip);

    bladeBase = new THREE.Object3D();
    bladeBase.position.y = 0.12;
    weaponGroup.add(bladeBase);
  }

  return {
    root,
    body,
    cape,
    leftLeg,
    rightLeg,
    armPivot,
    bladeMat,
    bladeTip,
    bladeBase,
    weaponGroup,
    weaponId: spec.id,
    dispose: () => {
      disposeObject3D(root, { disposeTextures: false, removeFromParent: true });
    }
  };
}

/**
 * Leak-free weapon swap helper: disposes the previous rig via `disposeObject3D`,
 * preserves transform (`position`, `rotation.y`), builds and mounts the replacement rig.
 *
 * @param {CharacterRig | null | undefined} oldRig
 * @param {THREE.Object3D} parent
 * @param {CharacterRigOptions} options
 * @returns {CharacterRig}
 */
export function swapRigWeapon(oldRig, parent, options) {
  let px = 0;
  let py = 0;
  let pz = 0;
  let ry = 0;

  if (oldRig && oldRig.root) {
    px = oldRig.root.position.x;
    py = oldRig.root.position.y;
    pz = oldRig.root.position.z;
    ry = oldRig.root.rotation.y;
    disposeObject3D(oldRig.root, { disposeTextures: false, removeFromParent: true });
  }

  const nextRig = buildCharacterRig(options);
  nextRig.root.position.set(px, py, pz);
  nextRig.root.rotation.y = ry;
  if (parent) {
    parent.add(nextRig.root);
  }
  return nextRig;
}
