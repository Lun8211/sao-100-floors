/**
 * SAO 100 Floors — Floor 015 Shared GLB Rig Loader
 *
 * Reuses the repository's shared 360-degree Meshopt PBR .glb models from
 * `../floor-001/models/` with zero binary duplication (per Discussion #150
 * and assets/README.md). Automatically upgrades unrigged A-pose humanoid
 * meshes into an 11-bone GPU THREE.SkinnedMesh with natural gait & slash poses.
 */

import * as THREE from 'three';
import { finish } from './surface-finish.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../floor-010/vendor/libs/meshopt_decoder.module.js';

const ASSET_VER = '13';
const SHARED_MODELS_BASE = new URL('../floor-001/models/', import.meta.url).href;

let _sharedLoader = null;
let _manifestPromise = null;

export function getSharedGltfLoader() {
  if (!_sharedLoader) {
    _sharedLoader = new GLTFLoader();
    _sharedLoader.setMeshoptDecoder(MeshoptDecoder);
  }
  return _sharedLoader;
}

export async function getSharedModelSet() {
  if (!_manifestPromise) {
    _manifestPromise = fetch(`${SHARED_MODELS_BASE}manifest.json?v=${ASSET_VER}`)
      .then((r) => (r.ok ? r.json() : { enabled: [] }))
      .then((d) => new Set(Array.isArray(d.enabled) ? d.enabled : []))
      .catch(() => new Set());
  }
  return _manifestPromise;
}

const ROLE_TUNE = {
  player:         { envMap: 1.32, normalScale: 1.08, isWeapon: false, autoRig: true,  armLineBase: 0.100, armSlope: 0.21, relaxZ: 0.44, shoulderY: 0.77 },
  ally:           { envMap: 1.35, normalScale: 1.08, isWeapon: false, autoRig: true,  armLineBase: 0.098, armSlope: 0.24, relaxZ: 0.48, shoulderY: 0.76 },
  npc_argo:       { envMap: 1.18, normalScale: 1.05, isWeapon: false, autoRig: true,  armLineBase: 0.112, armSlope: 0.24, relaxZ: 0.40, shoulderY: 0.76 },
  npc_blacksmith: { envMap: 1.15, normalScale: 1.08, isWeapon: false, autoRig: true,  armLineBase: 0.128, armSlope: 0.22, relaxZ: 0.34, shoulderY: 0.76 },
  weapon_sword:   { envMap: 1.72, normalScale: 1.05, isWeapon: true,  autoRig: false },
  weapon_rapier:  { envMap: 1.78, normalScale: 1.05, isWeapon: true,  autoRig: false },
  weapon_axe:     { envMap: 1.42, normalScale: 1.12, isWeapon: true,  autoRig: false },
  weapon_nodachi: { envMap: 1.75, normalScale: 1.08, isWeapon: true,  autoRig: false }
};

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

function enhancePbrMaterial(mat, role, tintHex = null, tintStrength = 0.28) {
  const cfg = ROLE_TUNE[role] || ROLE_TUNE.player;
  const maps = [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.emissiveMap, mat.aoMap];
  for (const tex of maps) {
    if (tex) {
      tex.anisotropy = 8;
      tex.needsUpdate = true;
    }
  }
  if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
  if (mat.normalMap && mat.normalScale) {
    mat.normalScale.set(cfg.normalScale, cfg.normalScale);
  }
  mat.envMapIntensity = cfg.envMap;
  if (tintHex != null && mat.color) {
    mat.color.lerp(new THREE.Color(tintHex), tintStrength);
  }
  if (typeof mat.roughness === 'number' && !mat.roughnessMap) {
    mat.roughness = cfg.isWeapon ? 0.22 : 0.48;
  }
  finish(mat);
  mat.needsUpdate = true;
  return mat;
}

function buildAutoSkinnedHumanoid(model, box, size, center, H, role, tintHex = null, tintStrength = 0.28) {
  const cfg = ROLE_TUNE[role] || ROLE_TUNE.player;
  const s = size.y > 0.001 ? H / size.y : 1.0;

  const normMat = new THREE.Matrix4().compose(
    new THREE.Vector3(-center.x * s, -box.min.y * s, -center.z * s),
    new THREE.Quaternion(),
    new THREE.Vector3(s, s, s)
  );

  const sx = cfg.armLineBase * H;
  const sy = cfg.shoulderY * H;
  const ex = (cfg.armLineBase + 0.068) * H;
  const ey = (cfg.shoulderY - 0.145) * H;
  const lx = 0.068 * H;

  const hips = new THREE.Bone();          hips.name = 'Hips';          hips.position.set(0, 0.50 * H, 0);
  const spine = new THREE.Bone();         spine.name = 'Spine';        spine.position.set(0, 0.14 * H, 0);
  const head = new THREE.Bone();          head.name = 'Head';          head.position.set(0, 0.19 * H, 0);
  const leftArm = new THREE.Bone();       leftArm.name = 'LeftArm';    leftArm.position.set(sx, sy - 0.64 * H, 0);
  const leftForeArm = new THREE.Bone();   leftForeArm.name = 'LeftForeArm'; leftForeArm.position.set(ex - sx, ey - sy, 0);
  const rightArm = new THREE.Bone();      rightArm.name = 'RightArm';  rightArm.position.set(-sx, sy - 0.64 * H, 0);
  const rightForeArm = new THREE.Bone();  rightForeArm.name = 'RightForeArm'; rightForeArm.position.set(-(ex - sx), ey - sy, 0);
  const leftUpperLeg = new THREE.Bone();  leftUpperLeg.name = 'LeftUpperLeg';  leftUpperLeg.position.set(lx, -0.02 * H, 0);
  const leftLowerLeg = new THREE.Bone();  leftLowerLeg.name = 'LeftLowerLeg';  leftLowerLeg.position.set(0, -0.22 * H, 0);
  const rightUpperLeg = new THREE.Bone(); rightUpperLeg.name = 'RightUpperLeg'; rightUpperLeg.position.set(-lx, -0.02 * H, 0);
  const rightLowerLeg = new THREE.Bone(); rightLowerLeg.name = 'RightLowerLeg'; rightLowerLeg.position.set(0, -0.22 * H, 0);

  const rightHandSocket = new THREE.Group();
  rightHandSocket.name = 'RightHandSocket';
  rightHandSocket.position.set(-0.052 * H, -0.145 * H, 0.042 * H);
  rightForeArm.add(rightHandSocket);

  const backSocket = new THREE.Group();
  backSocket.name = 'BackSocket';
  backSocket.position.set(0, 0.04 * H, -0.075 * H);
  spine.add(backSocket);

  hips.add(spine, leftUpperLeg, rightUpperLeg);
  spine.add(head, leftArm, rightArm);
  leftArm.add(leftForeArm);
  rightArm.add(rightForeArm);
  leftUpperLeg.add(leftLowerLeg);
  rightUpperLeg.add(rightLowerLeg);

  const bones = [
    hips, spine, head,
    leftArm, leftForeArm, rightArm, rightForeArm,
    leftUpperLeg, leftLowerLeg, rightUpperLeg, rightLowerLeg
  ];
  const rootGroup = new THREE.Group();
  rootGroup.add(hips);
  rootGroup.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(bones);
  const tmpPos = new THREE.Vector3();
  const tmpNorm = new THREE.Vector3();
  const normalMat = new THREE.Matrix3();
  let primaryMaterial = null;

  model.updateMatrixWorld(true);
  const sourceMeshes = [];
  model.traverse((n) => { if (n.isMesh) sourceMeshes.push(n); });

  for (const srcMesh of sourceMeshes) {
    const srcGeo = srcMesh.geometry;
    const posAttr = srcGeo.attributes.position;
    if (!posAttr) continue;

    const bakeMat = new THREE.Matrix4().multiplyMatrices(normMat, srcMesh.matrixWorld);
    normalMat.getNormalMatrix(bakeMat);

    const vCount = posAttr.count;
    const newPos = new Float32Array(vCount * 3);
    const skinIndices = new Uint16Array(vCount * 4);
    const skinWeights = new Float32Array(vCount * 4);
    const srcNorm = srcGeo.attributes.normal;
    const newNorm = srcNorm ? new Float32Array(vCount * 3) : null;

    for (let i = 0; i < vCount; i++) {
      tmpPos.fromBufferAttribute(posAttr, i).applyMatrix4(bakeMat);
      const x = tmpPos.x;
      const y = tmpPos.y;
      const z = tmpPos.z;
      newPos[i * 3] = x;
      newPos[i * 3 + 1] = y;
      newPos[i * 3 + 2] = z;

      if (srcNorm && newNorm) {
        tmpNorm.fromBufferAttribute(srcNorm, i).applyMatrix3(normalMat).normalize();
        newNorm[i * 3] = tmpNorm.x;
        newNorm[i * 3 + 1] = tmpNorm.y;
        newNorm[i * 3 + 2] = tmpNorm.z;
      }

      const yn = y / H;
      const absX = Math.abs(x);
      const armEdge = (cfg.armLineBase + Math.max(0, (cfg.shoulderY - 0.01) - yn) * cfg.armSlope) * H;
      const armMask = smoothstep(armEdge - 0.015 * H, armEdge + 0.030 * H, absX)
                    * smoothstep(0.35, 0.40, yn)
                    * (1.0 - smoothstep(0.81, 0.86, yn));

      let b0 = 0, b1 = 1, b2 = 0, b3 = 0;
      let w0 = 0, w1 = 0, w2 = 0, w3 = 0;

      if (armMask > 0.01) {
        const isLeft = x >= 0;
        const armBone = isLeft ? 3 : 5;
        const foreBone = isLeft ? 4 : 6;
        const foreBlend = smoothstep(cfg.shoulderY - 0.11, cfg.shoulderY - 0.21, yn);
        b0 = armBone;  w0 = armMask * (1.0 - foreBlend);
        b1 = foreBone; w1 = armMask * foreBlend;
        b2 = 1;        w2 = 1.0 - armMask;
      } else if (yn >= 0.48) {
        const headW = smoothstep(0.80, 0.86, yn);
        const spineW = smoothstep(0.49, 0.59, yn) * (1.0 - headW);
        const hipsW = Math.max(0, 1.0 - spineW - headW);
        b0 = 0; w0 = hipsW;
        b1 = 1; w1 = spineW;
        b2 = 2; w2 = headW;
      } else {
        const legDepth = smoothstep(0.49, 0.36, yn);
        const kneeBlend = smoothstep(0.30, 0.20, yn);
        const leftRatio = smoothstep(-0.028 * H, 0.028 * H, x);
        const wH = 1.0 - legDepth;
        const wL = legDepth * leftRatio;
        const wR = legDepth * (1.0 - leftRatio);

        if (wL >= wR) {
          b0 = 0;  w0 = wH;
          b1 = 7;  w1 = wL * (1.0 - kneeBlend);
          b2 = 8;  w2 = wL * kneeBlend;
          b3 = 9;  w3 = wR;
        } else {
          b0 = 0;  w0 = wH;
          b1 = 9;  w1 = wR * (1.0 - kneeBlend);
          b2 = 10; w2 = wR * kneeBlend;
          b3 = 7;  w3 = wL;
        }
      }

      const sum = w0 + w1 + w2 + w3 || 1.0;
      skinIndices[i * 4]     = b0;
      skinIndices[i * 4 + 1] = b1;
      skinIndices[i * 4 + 2] = b2;
      skinIndices[i * 4 + 3] = b3;
      skinWeights[i * 4]     = w0 / sum;
      skinWeights[i * 4 + 1] = w1 / sum;
      skinWeights[i * 4 + 2] = w2 / sum;
      skinWeights[i * 4 + 3] = w3 / sum;
    }

    const skinnedGeo = new THREE.BufferGeometry();
    skinnedGeo.setAttribute('position', new THREE.BufferAttribute(newPos, 3));
    if (newNorm) skinnedGeo.setAttribute('normal', new THREE.BufferAttribute(newNorm, 3));
    if (srcGeo.attributes.uv) skinnedGeo.setAttribute('uv', srcGeo.attributes.uv.clone());
    if (srcGeo.attributes.tangent) skinnedGeo.setAttribute('tangent', srcGeo.attributes.tangent.clone());
    if (srcGeo.index) skinnedGeo.setIndex(srcGeo.index.clone());
    skinnedGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    skinnedGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    if (!newNorm) skinnedGeo.computeVertexNormals();
    skinnedGeo.computeBoundingSphere();

    const mat = Array.isArray(srcMesh.material)
      ? srcMesh.material.map((m) => enhancePbrMaterial(m.clone(), role, tintHex, tintStrength))
      : enhancePbrMaterial(srcMesh.material.clone(), role, tintHex, tintStrength);
    if (!primaryMaterial) primaryMaterial = Array.isArray(mat) ? mat[0] : mat;

    const skMesh = new THREE.SkinnedMesh(skinnedGeo, mat);
    skMesh.castShadow = true;
    skMesh.receiveShadow = true;
    skMesh.frustumCulled = false;
    skMesh.bind(skeleton);
    rootGroup.add(skMesh);
  }

  const baseHipsY = 0.50 * H;
  const relaxZ = cfg.relaxZ;

  function updatePose({
    speed = 0,
    walkPhase = 0,
    time = 0,
    combatReady = true,
    attackType = 'none',
    attackProg = 0,
    wading = 0
  } = {}) {
    const moveBlend = Math.max(0, Math.min(1, speed));
    const runBlend = smoothstep(0.48, 0.95, moveBlend);
    const phi = walkPhase;
    const sL = Math.sin(phi);
    const sR = -sL;
    const breath = Math.sin(time * 2.2) * 0.009;

    const gravityBounce = (Math.cos(2.0 * phi) * (0.014 + 0.010 * runBlend) + (0.008 * runBlend)) * H * moveBlend;
    // Prevent foot-ground penetration during walk/run cycles while keeping wading drop
    hips.position.y = Math.max(baseHipsY - (wading > 0.05 ? wading * 0.035 * H : 0.006 * H), baseHipsY + gravityBounce - wading * 0.035 * H);
    hips.position.x = -sL * 0.012 * H * moveBlend;
    hips.rotation.y = -sL * (0.075 + 0.035 * runBlend) * moveBlend;
    hips.rotation.z = sL * 0.018 * moveBlend;

    spine.rotation.x = 0.03 + moveBlend * (0.07 + 0.12 * runBlend) + breath + wading * 0.08;
    spine.rotation.y = sL * (0.10 + 0.05 * runBlend) * moveBlend;
    spine.rotation.z = 0;

    head.rotation.x = -spine.rotation.x * 0.72 + Math.sin(time * 1.35) * 0.02;
    head.rotation.y = -spine.rotation.y * 0.45;
    head.rotation.z = -hips.rotation.z * 0.6;

    const hipSwingAmp = (0.42 + 0.30 * runBlend) * moveBlend;
    const kneeLiftAmp = (0.62 + 0.56 * runBlend + wading * 0.25) * moveBlend;

    leftUpperLeg.rotation.z = -0.052;
    rightUpperLeg.rotation.z = 0.052;

    leftUpperLeg.rotation.x = -(sL * hipSwingAmp + 0.04 * moveBlend);
    leftLowerLeg.rotation.x = Math.max(0, Math.cos(phi - 0.38)) * kneeLiftAmp + Math.max(0, Math.sin(phi - 0.48)) * 0.16 * moveBlend + 0.04 * moveBlend;

    rightUpperLeg.rotation.x = -(sR * hipSwingAmp + 0.04 * moveBlend);
    rightLowerLeg.rotation.x = Math.max(0, Math.cos(phi + Math.PI - 0.38)) * kneeLiftAmp + Math.max(0, Math.sin(phi + Math.PI - 0.48)) * 0.16 * moveBlend + 0.04 * moveBlend;

    const armSwingAmp = (0.34 + 0.34 * runBlend) * moveBlend;
    leftArm.rotation.z = -relaxZ - 0.03 * moveBlend - wading * 0.12;
    leftArm.rotation.x = sL * armSwingAmp + (combatReady ? -0.18 : 0.02);
    leftArm.rotation.y = 0;
    leftForeArm.rotation.x = -(0.14 + moveBlend * (0.22 + 0.36 * runBlend));
    leftForeArm.rotation.z = 0.05;

    if (attackType === 'attack' || attackType === 'skill') {
      const p = Math.max(0, Math.min(1, attackProg));
      const swing = Math.sin(p * Math.PI);
      const slashArc = -2.0 + p * 2.25;
      spine.rotation.y += (0.34 - p * 0.74) * (attackType === 'skill' ? 1.28 : 0.85);
      spine.rotation.x += 0.15 * swing;
      rightArm.rotation.z = relaxZ * 0.24 + swing * 0.24;
      rightArm.rotation.x = slashArc;
      rightArm.rotation.y = -0.35 + p * 0.78;
      rightForeArm.rotation.x = -0.34;
      rightForeArm.rotation.z = -0.10;
    } else if (attackType === 'parry') {
      spine.rotation.y -= 0.22;
      rightArm.rotation.z = relaxZ * 0.22;
      rightArm.rotation.x = -0.78;
      rightArm.rotation.y = 0.58;
      rightForeArm.rotation.x = -0.65;
      rightForeArm.rotation.z = -0.22;
    } else if (combatReady) {
      rightArm.rotation.z = relaxZ * 0.72;
      rightArm.rotation.x = -0.26 + sR * 0.20 * moveBlend;
      rightArm.rotation.y = 0.10;
      rightForeArm.rotation.x = -0.32;
      rightForeArm.rotation.z = -0.06;
    } else {
      rightArm.rotation.z = relaxZ + 0.03 * moveBlend;
      rightArm.rotation.x = sR * armSwingAmp + 0.02;
      rightArm.rotation.y = 0;
      rightForeArm.rotation.x = -(0.14 + moveBlend * (0.22 + 0.36 * runBlend));
      rightForeArm.rotation.z = -0.05;
    }
  }

  updatePose({ speed: 0, walkPhase: 0, time: 0, combatReady: true });

  return {
    group: rootGroup,
    material: primaryMaterial,
    skeleton,
    bones: { hips, spine, head, leftArm, leftForeArm, rightArm, rightForeArm, leftUpperLeg, leftLowerLeg, rightUpperLeg, rightLowerLeg },
    rightHandSocket,
    backSocket,
    updatePose
  };
}

export async function loadSharedGlb(filename, { targetHeight = 1.74, role = 'player', centerOrigin = false, enableAutoRig = true, tintHex = null, tintStrength = 0.28 } = {}) {
  const enabled = await getSharedModelSet();
  if (!enabled.has(filename)) return null;

  const loader = getSharedGltfLoader();
  const cfg = ROLE_TUNE[role] || ROLE_TUNE.player;

  return new Promise((resolve) => {
    loader.load(
      `${SHARED_MODELS_BASE}${filename}?v=${ASSET_VER}`,
      (gltf) => {
        const model = gltf.scene;
        model.updateMatrixWorld(true);

        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        let hasNativeSkin = false;
        let nativeRightHandBone = null;
        model.traverse((n) => {
          if (n.isSkinnedMesh) hasNativeSkin = true;
          if (n.isBone && !nativeRightHandBone && /righthand|hand_r|r_hand|mixamorigrighthand|^hand\.?r$/i.test(n.name)) {
            nativeRightHandBone = n;
          }
        });

        if (!hasNativeSkin && cfg.autoRig && enableAutoRig) {
          const rigged = buildAutoSkinnedHumanoid(model, box, size, center, targetHeight, role, tintHex, tintStrength);
          resolve({
            group: rigged.group,
            model: rigged.group,
            material: rigged.material,
            animations: gltf.animations || [],
            hasSkin: true,
            isProceduralRig: true,
            bones: rigged.bones,
            rightHandBone: rigged.rightHandSocket,
            backSocket: rigged.backSocket,
            updatePose: rigged.updatePose,
            aspect: size.x / Math.max(0.001, size.y)
          });
          return;
        }

        let primaryMaterial = null;
        model.traverse((n) => {
          if (n.isMesh) {
            n.castShadow = true;
            n.receiveShadow = true;
            const mats = Array.isArray(n.material) ? n.material : [n.material];
            for (const m of mats) {
              if (!m) continue;
              enhancePbrMaterial(m, role, tintHex, tintStrength);
              if (!primaryMaterial) primaryMaterial = m;
            }
          }
        });

        const wrapper = new THREE.Group();
        if (size.y > 0.001) {
          const s = targetHeight / size.y;
          model.scale.setScalar(s);
          model.position.x = -center.x * s;
          model.position.z = -center.z * s;
          model.position.y = centerOrigin ? -center.y * s : -box.min.y * s;
        }
        wrapper.add(model);

        resolve({
          group: wrapper,
          model,
          material: primaryMaterial,
          animations: gltf.animations || [],
          hasSkin: hasNativeSkin,
          isProceduralRig: false,
          rightHandBone: nativeRightHandBone,
          backSocket: null,
          updatePose: null,
          aspect: size.x / Math.max(0.001, size.y)
        });
      },
      undefined,
      () => resolve(null)
    );
  });
}
