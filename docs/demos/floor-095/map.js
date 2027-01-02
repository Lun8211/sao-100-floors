// 第 95 層空白地圖原型。
// 座標：東 = +x，北 = -z，1 單位 = 1 公尺，原點在樓層中心。
// 只畫空白圓盤、圓周、距離標示，以及很淡的中心點和指北。
// 另有一個約 1.7 m 高的走路角色，用來看出真實比例；可在「飛行檢視」和「走路模式」之間用 F 切換。
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createWaterMaterial } from "../../shared/water/water-material.js";
import { fillDepth } from "../../shared/water/water-core.js";
import { mountFloor95Ui } from "./ui.js";

/** 樓層圓盤半徑（公尺）。直徑 1.30 km。 */
export const FLOOR_RADIUS_M = 650;

const FONT = '"Noto Sans CJK TC", "Noto Sans CJK HK", "Noto Sans CJK SC", sans-serif';

/** 把文字畫到畫布上，做成永遠面向鏡頭的標籤。heightM 是標籤在場景中的高度（公尺）。 */
function makeLabel(text, { heightM, color = "#f2f6fb", background = "rgba(11, 20, 32, 0.72)" } = {}) {
  const fontPx = 64;
  const padX = 28;
  const padY = 16;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  ctx.font = `600 ${fontPx}px ${FONT}`;
  const textW = Math.ceil(ctx.measureText(text).width);
  canvas.width = textW + padX * 2;
  canvas.height = fontPx + padY * 2;
  // 重設畫布尺寸會清掉字型設定，所以再設一次。
  ctx.font = `600 ${fontPx}px ${FONT}`;
  ctx.fillStyle = background;
  ctx.beginPath();
  ctx.roundRect(0, 0, canvas.width, canvas.height, 18);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  sprite.scale.set(heightM * (canvas.width / canvas.height), heightM, 1);
  sprite.renderOrder = 10;
  sprite.userData.text = text;
  return sprite;
}

/** 在 XZ 平面上畫一條線段。 */
function lineOnGround(from, to, material) {
  const geometry = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(from[0], 0.6, from[1]),
    new THREE.Vector3(to[0], 0.6, to[1]),
  ]);
  return new THREE.Line(geometry, material);
}

function buildScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1420);

  // 水面地面：整片半徑 650 m 的圓盤都是水。depth 一律為正，避免陸地判定把水面藏掉。
  // 用細密平面再以 depth 裁成圓，波紋頂點才夠密；圓外 depth 為負，著色器會隱藏。
  const waterSegs = 160;
  const diskGeometry = new THREE.PlaneGeometry(FLOOR_RADIUS_M * 2, FLOOR_RADIUS_M * 2, waterSegs, waterSegs);
  diskGeometry.rotateX(-Math.PI / 2);
  const waterDepth = fillDepth(diskGeometry.attributes.position.array, 0, (x, z) => {
    return Math.hypot(x, z) <= FLOOR_RADIUS_M + 0.5 ? -5 : 1;
  });
  diskGeometry.setAttribute("depth", new THREE.BufferAttribute(waterDepth, 1));
  const water = createWaterMaterial(THREE, {
    preset: "harbor",
    waveScale: 4.5,
    waveHeight: 0.22,
    waveSpeed: 0.95,
    depthFull: 3.5,
    foamDepth: 0.8,
    ripple: 0.09,
    fresnel: 0.75,
  });
  const disk = new THREE.Mesh(diskGeometry, water.material);
  disk.name = "floor-disk";
  disk.renderOrder = -1;
  scene.add(disk);

  // 圓周：外緣剛好在半徑 650 m。
  const rimGeometry = new THREE.RingGeometry(FLOOR_RADIUS_M - 4, FLOOR_RADIUS_M, 256);
  const rim = new THREE.Mesh(
    rimGeometry,
    new THREE.MeshBasicMaterial({ color: 0xe8f1fa, side: THREE.DoubleSide }),
  );
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = 0.3;
  rim.name = "floor-circumference";
  scene.add(rim);

  // 直徑線：東西向，從 (-650, 0) 到 (+650, 0)。
  const diameterMat = new THREE.LineBasicMaterial({ color: 0x1d2b3a });
  scene.add(lineOnGround([-FLOOR_RADIUS_M, 0], [FLOOR_RADIUS_M, 0], diameterMat));
  const tick = 22;
  scene.add(lineOnGround([-FLOOR_RADIUS_M, -tick], [-FLOOR_RADIUS_M, tick], diameterMat));
  scene.add(lineOnGround([FLOOR_RADIUS_M, -tick], [FLOOR_RADIUS_M, tick], diameterMat));

  const diameterLabel = makeLabel("直徑 1.30 km", { heightM: 70 });
  diameterLabel.position.set(0, 2, 70);
  scene.add(diameterLabel);
  diameterLabel.visible = false;

  // 半徑線：由中心往南（+z）到圓周。
  const radiusMat = new THREE.LineBasicMaterial({ color: 0x24384c });
  scene.add(lineOnGround([0, 0], [0, FLOOR_RADIUS_M], radiusMat));
  const radiusLabel = makeLabel("半徑約 650 m", { heightM: 62 });
  radiusLabel.position.set(150, 2, FLOOR_RADIUS_M * 0.55);
  scene.add(radiusLabel);
  radiusLabel.visible = false;

  // 很淡的中心點。
  const center = new THREE.Mesh(
    new THREE.CircleGeometry(7, 32),
    new THREE.MeshBasicMaterial({ color: 0x1d2b3a, transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
  );
  center.rotation.x = -Math.PI / 2;
  center.position.y = 0.5;
  center.name = "floor-center";
  scene.add(center);

  // 指北：北是 -z，箭頭放在圓盤北側外面。
  const northMat = new THREE.MeshBasicMaterial({
    color: 0xd7e2ee, transparent: true, opacity: 0.45, side: THREE.DoubleSide,
  });
  const northZ = -FLOOR_RADIUS_M - 40;
  const shaft = new THREE.Mesh(new THREE.PlaneGeometry(6, 70), northMat);
  shaft.rotation.x = -Math.PI / 2;
  shaft.position.set(0, 0.5, northZ - 45);
  scene.add(shaft);
  const headShape = new THREE.Shape();
  headShape.moveTo(0, 0);
  headShape.lineTo(-16, 34);
  headShape.lineTo(16, 34);
  headShape.closePath();
  const head = new THREE.Mesh(new THREE.ShapeGeometry(headShape), northMat);
  // ShapeGeometry 在 XY 平面；轉到 XZ 平面後，形狀的 +y 會朝 -z（北）。
  head.rotation.x = -Math.PI / 2;
  head.position.set(0, 0.5, northZ - 80);
  scene.add(head);
  // 外牆：先放空群組，稍後載入石材競技場牆段並沿圓周排成一圈。
  const wall = new THREE.Group();
  wall.name = "floor-wall";
  scene.add(wall);

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(40000, 32, 16),
    new THREE.MeshBasicMaterial({
      color: 0x9ec4e6,
      side: THREE.BackSide,
      depthWrite: false,
    }),
  );
  sky.name = "sky-dome";
  scene.add(sky);

  return { scene, disk, rim, wall, sky, water };
}

/** 開場鏡頭：從南上方斜看，整個圓盤和距離標示都在畫面內。 */
const HOME_POSITION = new THREE.Vector3(0, 1750, 1150);
const HOME_TARGET = new THREE.Vector3(0, 0, -40);

const MIN_HEIGHT_M = 2; // 可以降到離地 2 公尺，貼近地面查看。
const MAX_HEIGHT_M = 12000;
const MAX_RANGE_M = 20000; // 水平方向可以飛到圓盤外很遠。
const LOOK_SENSITIVITY = 0.0045;
const MAX_PITCH = Math.PI / 2 - 0.02;

const MOVE_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "Space", "ShiftLeft", "ShiftRight"]);

/**
 * 飛行檢視鏡頭：用來從空中查看地圖，不是戰鬥飛行。
 * 以 yaw（左右轉）和 pitch（上下看）決定朝向。
 * 朝向公式：forward = (-sin(yaw)cos(pitch), sin(pitch), -cos(yaw)cos(pitch))。
 */
class FlightCamera {
  constructor(camera) {
    this.camera = camera;
    this.keys = new Set();
    this.dragging = false;
    this.lastPointer = { x: 0, y: 0 };
    this.yaw = 0;
    this.pitch = 0;
    this.reset();
  }

  /** 回到開場視角。 */
  reset() {
    this.camera.position.copy(HOME_POSITION);
    const dir = HOME_TARGET.clone().sub(HOME_POSITION).normalize();
    this.yaw = Math.atan2(-dir.x, -dir.z);
    this.pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1));
    this.applyRotation();
  }

  applyRotation() {
    this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
  }

  /** 鏡頭目前的朝向（單位向量）。 */
  forward() {
    return new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
  }

  rotate(dx, dy) {
    // 往右拖，視角往右轉；往上拖，視角往上看。
    this.yaw -= dx * LOOK_SENSITIVITY;
    this.pitch -= dy * LOOK_SENSITIVITY;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -MAX_PITCH, MAX_PITCH);
    this.applyRotation();
  }

  /** 滾輪：沿著視線方向拉近或拉遠。 */
  zoom(deltaY) {
    const step = THREE.MathUtils.clamp(-deltaY, -240, 240) * (0.6 + this.camera.position.y / 900);
    this.camera.position.addScaledVector(this.forward(), step);
    this.clampPosition();
  }

  clampPosition() {
    const p = this.camera.position;
    p.y = THREE.MathUtils.clamp(p.y, MIN_HEIGHT_M, MAX_HEIGHT_M);
    p.x = THREE.MathUtils.clamp(p.x, -MAX_RANGE_M, MAX_RANGE_M);
    p.z = THREE.MathUtils.clamp(p.z, -MAX_RANGE_M, MAX_RANGE_M);
  }

  /** 依目前按住的鍵移動。dt 是秒。前後左右沿水平方向，升降另外處理。 */
  update(dt) {
    const k = this.keys;
    const forwardInput = (k.has("KeyW") ? 1 : 0) - (k.has("KeyS") ? 1 : 0);
    const rightInput = (k.has("KeyD") ? 1 : 0) - (k.has("KeyA") ? 1 : 0);
    const upInput = (k.has("Space") ? 1 : 0) - (k.has("ShiftLeft") || k.has("ShiftRight") ? 1 : 0);
    if (!forwardInput && !rightInput && !upInput) return;

    // 飛得越高移動越快，靠近地面時變慢，方便細看。
    const speed = 60 + this.camera.position.y * 0.45;
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const move = new THREE.Vector3()
      .addScaledVector(forward, forwardInput)
      .addScaledVector(right, rightInput);
    if (move.lengthSq() > 1) move.normalize();
    move.y = upInput;
    this.camera.position.addScaledVector(move, speed * dt);
    this.clampPosition();
  }

  snapshot() {
    return {
      position: this.camera.position.toArray(),
      forward: this.forward().toArray(),
      yaw: this.yaw,
      pitch: this.pitch,
      fov: this.camera.fov,
    };
  }
}


// ---------------------------------------------------------------------------
// 走路角色
// ---------------------------------------------------------------------------

/** 角色目標身高（公尺）。實際身高以世界座標包圍盒量測為準。 */
export const CHARACTER_HEIGHT_M = 1.7;

/**
 * 走路速度（公尺/秒），對齊第 90 層：一般 4.8 m/s，按住 Shift 加速到 10.2 m/s。
 * 角色始終貼在地面移動。速度會平滑加減速，做法和第 90 層相同。
 */
export const WALK_SPEED_MPS = 4.8;
export const SPRINT_SPEED_MPS = 10.2;

/** 角色中心離圓周至少保留的距離（公尺），讓整個身體都留在圓盤上。 */
/**
 * 附上的石材競技場牆段 floor95-colosseum-wall.glb。
 * 模型自身弧心在原點，內側面半徑 40 m，外側面半徑 43 m，線腳最外到 43.5 m，弧長 70°，原高 23.7 m。
 * 這段弧比地面圓周緊，直接平移會向外鼓，並在地面邊緣和牆之間留下空隙。
 * 因此在程式裡把曲率改成貼合半徑 650 m 的圓周，不改寫 glb。
 * 從 floor-095 頁面以相對路徑載入，模型檔和頁面放在一起。
 */
export const WALL_MODEL_URL = "./floor95-colosseum-wall.glb";
/** 40 段沿圓周剛好接滿一圈。比先前的 84 段少，讓每段沿牆方向放大 84 / 40 = 2.10 倍。 */
export const WALL_SEGMENT_COUNT = 40;
/** 模型內側面半徑（公尺）。這個面貼到地面邊緣半徑 650 m。 */
const WALL_SEGMENT_INNER_RADIUS_M = 40;
/** 模型一段的弧角（度）。 */
const WALL_SEGMENT_ARC_DEG = 70;
/** 模型原始高度（公尺）。 */
const WALL_SEGMENT_SOURCE_HEIGHT_M = 23.7;
/** 目標牆高（公尺）。 */
export const WALL_HEIGHT_M = 50;
const WALL_HEIGHT_SCALE = WALL_HEIGHT_M / WALL_SEGMENT_SOURCE_HEIGHT_M;
/**
 * 把模型弧角映到一圈的 1/40。
 * 沿牆方向因此相對先前 84 段的貼齊結果放大 84 / 40 = 2.10 倍，接近高度倍率 50 / 23.7 ≈ 2.1097，
 * 讓拱門比例回到接近原模型。40 段首尾相接，接縫閉合，不留缺口。
 * 徑向厚度不跟著放大：外側仍比內側厚約 3 m，線腳最外約 3.5 m。
 */
const WALL_ANGLE_SCALE = (Math.PI * 2 / WALL_SEGMENT_COUNT) / (WALL_SEGMENT_ARC_DEG * Math.PI / 180);
/** 牆內側貼齊地面邊緣，半徑 650 m。 */
export const WALL_INNER_RADIUS_M = FLOOR_RADIUS_M;
/** 線腳最外約在 650 + 3.5 = 653.5 m。 */
export const WALL_OUTER_RADIUS_M = FLOOR_RADIUS_M + 3.5;
export const WALL_CENTER_RADIUS_M = (WALL_INNER_RADIUS_M + WALL_OUTER_RADIUS_M) / 2;
export const WALL_THICKNESS_M = WALL_OUTER_RADIUS_M - WALL_INNER_RADIUS_M;

/** 角色身體和牆內側之間保留的空隙（公尺）。 */
const CHARACTER_WALL_GAP_M = 0.05;

/**
 * 把一段牆從模型自身的小圓弧，改成貼在半徑 650 m 圓周上的一段。
 * 先把節點變換烘焙進頂點，再按極座標重映射：
 * - 模型半徑 40 m 的內側面落到半徑 650 m。
 * - 相對內側面的徑向厚度保持原尺寸。
 * - 沿弧方向的角度按 WALL_ANGLE_SCALE 調整，使相鄰段首尾相接；40 段時沿牆方向約為原尺寸的 2.09 倍。
 * - 高度乘以 50 / 23.7，徑向厚度不隨高度一起放大。
 */
function fitSegmentToFloorEdge(source) {
  source.updateWorldMatrix(true, true);
  const baked = new THREE.Group();
  baked.name = "colosseum-wall-segment";
  const pos = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const normalMatrix = new THREE.Matrix3();

  source.traverse((obj) => {
    if (!obj.isMesh) return;
    const geometry = obj.geometry.clone();
    const position = geometry.attributes.position;
    const normal = geometry.attributes.normal;
    normalMatrix.getNormalMatrix(obj.matrixWorld);
    for (let i = 0; i < position.count; i++) {
      pos.fromBufferAttribute(position, i).applyMatrix4(obj.matrixWorld);
      const rho = Math.hypot(pos.x, pos.z);
      const phi = Math.atan2(pos.x, pos.z);
      const radius = FLOOR_RADIUS_M + (rho - WALL_SEGMENT_INNER_RADIUS_M);
      const worldPhi = phi * WALL_ANGLE_SCALE;
      position.setXYZ(
        i,
        Math.sin(worldPhi) * radius,
        pos.y * WALL_HEIGHT_SCALE,
        Math.cos(worldPhi) * radius,
      );
      if (normal) {
        nrm.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix).normalize();
        const radialX = Math.sin(phi);
        const radialZ = Math.cos(phi);
        const tangentX = Math.cos(phi);
        const tangentZ = -Math.sin(phi);
        const nr = nrm.x * radialX + nrm.z * radialZ;
        const nt = nrm.x * tangentX + nrm.z * tangentZ;
        const ny = nrm.y;
        const nt2 = nt * (rho / (radius * WALL_ANGLE_SCALE));
        const ny2 = ny / WALL_HEIGHT_SCALE;
        const radialNX = Math.sin(worldPhi);
        const radialNZ = Math.cos(worldPhi);
        const tangentNX = Math.cos(worldPhi);
        const tangentNZ = -Math.sin(worldPhi);
        nrm.set(
          nr * radialNX + nt2 * tangentNX,
          ny2,
          nr * radialNZ + nt2 * tangentNZ,
        ).normalize();
        normal.setXYZ(i, nrm.x, nrm.y, nrm.z);
      }
    }
    position.needsUpdate = true;
    if (normal) normal.needsUpdate = true;
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, obj.material);
    mesh.name = obj.name;
    mesh.castShadow = obj.castShadow;
    mesh.receiveShadow = obj.receiveShadow;
    baked.add(mesh);
  });
  return baked;
}

/**
 * 載入石材牆段，改曲率並沿牆加寬後複製 40 份，繞樓層中心旋轉排成一圈。
 * 內側面貼齊半徑 650 m 的地面邊緣，高度 50 m。
 */
async function loadWallRing(wall) {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(WALL_MODEL_URL);
  const source = fitSegmentToFloorEdge(gltf.scene);
  const count = WALL_SEGMENT_COUNT;
  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    const piece = source.clone(true);
    piece.name = "colosseum-wall-segment-" + i;
    piece.rotation.y = theta;
    wall.add(piece);
  }
  wall.userData.segmentCount = count;
  wall.userData.loaded = true;
  return { loaded: true, url: WALL_MODEL_URL, segmentCount: count };
}

/** 角色身體在水平方向離角色中心最遠的距離（公尺），用骨架變形後的頂點計算。 */
function measureBodyRadius(character) {
  character.updateWorldMatrix(true, true);
  const origin = character.position;
  const v = new THREE.Vector3();
  let maxR = 0;
  character.traverse((obj) => {
    if (!obj.isMesh) return;
    if (obj.isSkinnedMesh) obj.skeleton.update();
    const pos = obj.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      if (obj.isSkinnedMesh) obj.applyBoneTransform(i, v);
      obj.localToWorld(v);
      maxR = Math.max(maxR, Math.hypot(v.x - origin.x, v.z - origin.z));
    }
  });
  return maxR;
}

/** 角色起始位置：在中心東南方，避開中心點和大型距離標籤。 */
const CHARACTER_START = { x: 30, z: 180 };

/**
 * 第 93 層共用動漫風桐人：hero_kirito_low.glb（無內建動作片段）。
 * 站立、走路、跑步、攻擊、格擋、閃避、劍技由程式驅動骨骼。
 * 相對路徑引用 ../../shared/models/players/hero_kirito_low.glb，不複製進樓層資料夾。
 */
export const CHARACTER_MODEL_URL = "../../shared/models/players/hero_kirito_low.glb";

const KIRITO_BONE_NAMES = [
  "Pelvis", "Spine", "Chest", "Neck", "Head",
  "ClavicleL", "ArmL", "ForearmL", "HandL",
  "ClavicleR", "ArmR", "ForearmR", "HandR",
  "ThighL", "CalfL", "FootL", "ToeL",
  "ThighR", "CalfR", "FootR", "ToeR",
];

/**
 * 程式驅動的桐人動作：記錄各骨休息四元數，再以本地歐拉角疊加。
 * 動作鍵（與第 95 層既有操作錯開）：
 * - 左鍵點擊（幾乎沒拖曳）攻擊
 * - 右鍵按住格擋
 * - 空白鍵閃避（僅第三人稱／第一人稱；飛行時空白鍵仍是上升）
 * - Z / X / C / V 劍技 1～4（1／2／3 仍是視角切換）
 */
function createKiritoMotion(model) {
  const bones = {};
  const rest = {};
  const restPos = { Pelvis: null };
  const skins = [];
  model.traverse((obj) => {
    if (obj.isSkinnedMesh && obj.skeleton) skins.push(obj.skeleton);
  });
  const byName = new Map();
  for (const sk of skins) {
    for (const b of sk.bones) if (b?.name) byName.set(b.name, b);
  }
  for (const name of KIRITO_BONE_NAMES) {
    const bone = byName.get(name) || model.getObjectByName(name);
    if (!bone) continue;
    bones[name] = bone;
    rest[name] = bone.quaternion.clone();
    if (name === "Pelvis") restPos.Pelvis = bone.position.clone();
  }
  const eul = new THREE.Euler(0, 0, 0, "XYZ");
  const qOff = new THREE.Quaternion();
  function flushSkin() {
    model.updateMatrixWorld(true);
    for (const sk of skins) sk.update();
  }
  const pose = {
    speed: 0,
    blend: 0,
    turnBank: 0,
    action: "idle",
    actionT: 0,
    sprinting: false,
    blocking: false,
  };
  let action = { kind: "idle", t: 0, dur: 0, dir: "back", skill: 0 };
  let blocking = false;
  let lastDt = 1 / 60;

  function resetBones() {
    for (const name of Object.keys(bones)) bones[name].quaternion.copy(rest[name]);
    if (bones.Pelvis && restPos.Pelvis) bones.Pelvis.position.copy(restPos.Pelvis);
  }
  function addLocal(name, x, y, z) {
    const bone = bones[name];
    if (!bone) return;
    eul.set(x, y, z);
    qOff.setFromEuler(eul);
    bone.quaternion.copy(rest[name]).multiply(qOff);
  }
  function clamp01(t) {
    return Math.min(1, Math.max(0, t));
  }
  function smooth(t) {
    t = clamp01(t);
    return t * t * (3 - 2 * t);
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function loco(speed, time, walkPhase, turnBank, sprinting) {
    const moving = speed > 0.04;
    const run = moving && (sprinting || speed > 0.75);
    const amp = moving ? (run ? 1.0 : 0.55) : 0;
    const breath = Math.sin(time * 2.1) * 0.025;
    addLocal("Spine", breath, 0, 0);
    addLocal("Chest", breath * 0.6, 0, turnBank * 0.04);
    addLocal("Neck", -breath * 0.3, 0, 0);
    addLocal("Head", breath * 0.2, 0, 0);
    addLocal("Pelvis", moving ? Math.sin(walkPhase * 2) * 0.02 * amp : 0, 0, -turnBank * 0.05 * amp);
    if (amp > 0) {
      const swing = Math.sin(walkPhase);
      const knee = Math.max(0, -Math.cos(walkPhase));
      const kneeR = Math.max(0, Math.cos(walkPhase));
      const leg = run ? 1.15 : 0.75;
      const arm = run ? 0.95 : 0.6;
      addLocal("ThighL", swing * leg, 0, 0);
      addLocal("ThighR", -swing * leg, 0, 0);
      addLocal("CalfL", knee * leg * 1.15, 0, 0);
      addLocal("CalfR", kneeR * leg * 1.15, 0, 0);
      addLocal("FootL", -knee * 0.35, 0, 0);
      addLocal("FootR", -kneeR * 0.35, 0, 0);
      addLocal("ArmL", -swing * arm, 0, 0.08);
      addLocal("ArmR", swing * arm, 0, -0.08);
      addLocal("ForearmL", 0.2 + amp * 0.15, 0, 0);
      addLocal("ForearmR", 0.2 + amp * 0.15, 0, 0);
      addLocal("ClavicleL", 0, 0, -0.05 * amp);
      addLocal("ClavicleR", 0, 0, 0.05 * amp);
    } else {
      addLocal("ArmL", 0.08, 0, 0.12 + Math.sin(time * 1.3) * 0.02);
      addLocal("ArmR", 0.08, 0, -0.12 - Math.sin(time * 1.3) * 0.02);
      addLocal("ForearmL", 0.18, 0, 0);
      addLocal("ForearmR", 0.18, 0, 0);
      addLocal("ThighL", 0.02, 0.02, 0);
      addLocal("ThighR", 0.02, -0.02, 0);
    }
    model.rotation.z = -turnBank * (moving ? 0.1 : 0.02);
  }

  function attackPose(u) {
    // Peak is a forward slash: right arm swings out and down in front, torso twists.
    // Wind-up and strike are separate so they do not cancel at the peak.
    const wind = u < 0.28 ? smooth(u / 0.28) : u < 0.62 ? 1 - smooth((u - 0.28) / 0.34) : 0;
    const strike = u < 0.28 ? 0 : u < 0.55 ? smooth((u - 0.28) / 0.27) : u < 0.78 ? 1 : 1 - smooth((u - 0.78) / 0.22);
    addLocal("Spine", 0.18 * strike - 0.08 * wind, -0.55 * strike + 0.35 * wind, 0.12 * strike);
    addLocal("Chest", 0.22 * strike - 0.06 * wind, -0.7 * strike + 0.4 * wind, 0.1 * strike);
    addLocal("Pelvis", 0.08 * strike, -0.35 * strike + 0.2 * wind, 0);
    addLocal("ArmR", -0.4 * wind - 1.7 * strike, 1.1 * wind - 0.9 * strike, -1.3 * wind - 0.35 * strike);
    addLocal("ForearmR", 1.4 * wind + 0.15 * strike, 0.3 * wind, 0);
    addLocal("HandR", 0.2 * strike, 0, -0.6 * strike);
    addLocal("ArmL", 0.45 * strike + 0.2 * wind, 0.35, 0.7 * strike + 0.25 * wind);
    addLocal("ForearmL", 0.7, 0, 0);
    addLocal("ThighL", 0.55 * strike, 0.08, 0);
    addLocal("ThighR", -0.35 * strike, -0.05, 0);
    addLocal("CalfL", 0.25 * strike, 0, 0);
    addLocal("ClavicleR", 0, -0.35 * wind, 0.45 * wind + 0.2 * strike);
  }

  function blockPose() {
    addLocal("Spine", 0.05, 0.05, 0);
    addLocal("Chest", 0.08, 0, 0);
    addLocal("ArmR", -0.55, -0.35, -0.9);
    addLocal("ForearmR", 1.15, 0.2, 0);
    addLocal("HandR", 0, 0.3, 0);
    addLocal("ArmL", -0.35, 0.45, 0.7);
    addLocal("ForearmL", 1.0, -0.15, 0);
    addLocal("ClavicleL", 0, 0.15, -0.1);
    addLocal("ClavicleR", 0, -0.1, 0.15);
    addLocal("ThighL", 0.12, 0.05, 0);
    addLocal("ThighR", 0.18, -0.05, 0);
    addLocal("CalfL", 0.15, 0, 0);
    addLocal("CalfR", 0.25, 0, 0);
  }

  function dodgePose(u, dir) {
    // Hold a deep crouch and lean through the middle of the dodge so it reads from behind and from the side.
    const a = u < 0.22 ? smooth(u / 0.22) : u < 0.72 ? 1 : 1 - smooth((u - 0.72) / 0.28);
    const dx = dir === "left" ? 1 : dir === "right" ? -1 : 0;
    const back = dir === "forward" ? -1 : 1;
    addLocal("Pelvis", 0.32 * a * back, 0.08 * a * dx, 0.18 * a * dx);
    addLocal("Spine", 0.42 * a * back, 0.1 * a * dx, 0.16 * a * dx);
    addLocal("Chest", 0.28 * a * back, 0.08 * a * dx, 0.1 * a * dx);
    addLocal("Neck", -0.2 * a * back, 0, 0);
    addLocal("ThighL", -0.85 * a, 0.08 * a, 0.1 * a);
    addLocal("ThighR", -0.7 * a, -0.06 * a, -0.08 * a);
    addLocal("CalfL", 1.15 * a, 0, 0);
    addLocal("CalfR", 1.05 * a, 0, 0);
    addLocal("FootL", -0.35 * a, 0, 0);
    addLocal("FootR", -0.3 * a, 0, 0);
    addLocal("ArmL", -0.9 * a, 0.4 * a, 1.1 * a);
    addLocal("ArmR", -0.85 * a, -0.35 * a, -1.05 * a);
    addLocal("ForearmL", 0.8 * a, 0, 0);
    addLocal("ForearmR", 0.75 * a, 0, 0);
    if (bones.Pelvis) bones.Pelvis.position.y = restPos.Pelvis.y - 0.16 * a;
  }

  function skillPose(u, skill) {
    const a = smooth(u < 0.3 ? u / 0.3 : u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3);
    const strike = Math.sin(clamp01(u) * Math.PI);
    if (skill === 1) {
      addLocal("ArmR", -1.4 * a + 1.6 * strike, -0.2, -0.3);
      addLocal("ForearmR", 0.3 + 0.8 * a, 0, 0);
      addLocal("Spine", 0.15 * strike, -0.1 * strike, 0);
      addLocal("Chest", 0.1 * strike, -0.15 * strike, 0);
    } else if (skill === 2) {
      addLocal("ArmR", -0.4 * a, -1.2 * a + 1.4 * strike, -0.6 * a);
      addLocal("ForearmR", 0.5 * a, 0.3 * strike, 0);
      addLocal("Spine", 0, -0.35 * strike, 0);
      addLocal("Pelvis", 0, -0.2 * strike, 0);
    } else if (skill === 3) {
      addLocal("ArmR", -0.9 * a, 0.1, -0.15);
      addLocal("ForearmR", lerp(1.2, 0.1, strike), 0, 0);
      addLocal("Spine", 0.05, 0, 0);
      addLocal("Chest", 0.08 * a, 0, 0);
      addLocal("ThighL", 0.35 * a, 0, 0);
      addLocal("ThighR", -0.15 * a, 0, 0);
    } else {
      addLocal("ArmR", -0.8 * a, -0.8 * strike, -0.9 * a);
      addLocal("ArmL", -0.5 * a, 0.8 * strike, 0.7 * a);
      addLocal("ForearmR", 0.6 * a, 0, 0);
      addLocal("ForearmL", 0.5 * a, 0, 0);
      addLocal("Spine", 0.05, 0.6 * strike, 0);
      addLocal("Pelvis", 0, 0.5 * strike, 0);
      addLocal("Chest", 0, 0.4 * strike, 0);
    }
    addLocal("ClavicleR", 0, -0.15 * a, 0.1 * a);
  }

  function updatePose({ speed, time, walkPhase, turnBank, sprinting = false, dt = 1 / 60 }) {
    lastDt = dt > 0 ? dt : lastDt;
    resetBones();
    if (action.kind !== "idle") {
      action.t += lastDt;
      const u = action.dur > 0 ? clamp01(action.t / action.dur) : 1;
      if (action.kind === "attack") attackPose(u);
      else if (action.kind === "dodge") dodgePose(u, action.dir);
      else if (action.kind === "skill") skillPose(u, action.skill);
      if (action.t >= action.dur) action = { kind: "idle", t: 0, dur: 0, dir: "back", skill: 0 };
    } else if (blocking) {
      blockPose();
    } else {
      loco(speed, time, walkPhase, turnBank, sprinting);
    }
    pose.speed = speed;
    pose.blend = THREE.MathUtils.smoothstep(speed, 0, 0.5);
    pose.turnBank = turnBank;
    pose.action = action.kind === "idle" && blocking ? "block" : action.kind;
    pose.actionT = action.t;
    pose.sprinting = !!sprinting;
    pose.blocking = blocking;
    flushSkin();
  }

  function busy() {
    return action.kind !== "idle";
  }
  function triggerAttack() {
    if (busy() || blocking) return false;
    action = { kind: "attack", t: 0, dur: 0.9, dir: "back", skill: 0 };
    return true;
  }
  function setBlocking(on) {
    if (on && busy()) return false;
    blocking = !!on;
    return true;
  }
  function triggerDodge(dir = "back") {
    if (busy()) return false;
    blocking = false;
    action = { kind: "dodge", t: 0, dur: 0.8, dir, skill: 0 };
    return true;
  }
  function triggerSkill(n) {
    if (busy() || blocking) return false;
    action = { kind: "skill", t: 0, dur: 0.7, dir: "back", skill: n };
    return true;
  }

  return {
    updatePose,
    triggerAttack,
    setBlocking,
    triggerDodge,
    triggerSkill,
    poseState: () => ({ ...pose, bones: Object.keys(bones).length }),
    boneSample: () => {
      const out = {};
      for (const name of ["ArmR", "ForearmR", "ThighL", "ThighR", "Spine", "Pelvis"]) {
        const b = bones[name];
        if (!b) continue;
        out[name] = {
          q: b.quaternion.toArray().map((v) => Math.round(v * 1000) / 1000),
          rest: rest[name].toArray().map((v) => Math.round(v * 1000) / 1000),
        };
      }
      return out;
    },
    get action() {
      return action;
    },
    get blocking() {
      return blocking;
    },
  };
}

/**
 * 載入 hero_kirito_low.glb，放進角色群組，並接上程式驅動動作。
 * 群組原點在地面；模型等比縮放到約 1.7 m，腳底貼近 y = 0，水平方向置中。
 */
async function loadCharacterModel(character) {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(CHARACTER_MODEL_URL);
  const model = gltf.scene;
  model.name = "hero_kirito_low";
  model.rotation.y = Math.PI;

  model.traverse((obj) => {
    if (obj.isMesh) obj.frustumCulled = false;
  });

  character.add(model);
  character.updateWorldMatrix(true, true);
  model.traverse((obj) => {
    if (obj.isSkinnedMesh) obj.skeleton.update();
  });

  const motion = createKiritoMotion(model);
  motion.updatePose({ speed: 0, time: 0, walkPhase: 0, turnBank: 0, sprint: false, dt: 0 });
  character.updateWorldMatrix(true, true);

  const before = measureCharacter(character);
  const loadedHeight = before.max.y - before.min.y;
  const scale = CHARACTER_HEIGHT_M / loadedHeight;
  model.scale.multiplyScalar(scale);
  character.updateWorldMatrix(true, true);

  const scaled = measureCharacter(character);
  const center = scaled.getCenter(new THREE.Vector3());
  model.position.x -= center.x - character.position.x;
  model.position.z -= center.z - character.position.z;
  model.position.y -= scaled.min.y - character.position.y;
  character.updateWorldMatrix(true, true);

  const after = measureCharacter(character);
  return {
    url: CHARACTER_MODEL_URL,
    resolvedUrl: new URL(CHARACTER_MODEL_URL, window.location.href).href,
    loadedHeightM: loadedHeight,
    appliedScale: scale,
    heightM: after.max.y - after.min.y,
    feetY: after.min.y,
    animations: gltf.animations.map((clip) => clip.name),
    clipDurations: Object.fromEntries(gltf.animations.map((clip) => [clip.name, clip.duration])),
    animated: true,
    driver: "procedural-bones",
    updatePose: motion.updatePose,
    poseState: motion.poseState,
    motion,
  };
}

/** 只量角色本身的網格，不含旁邊的身高標籤。 */
function measureCharacter(character) {
  character.updateWorldMatrix(true, true);
  const box = new THREE.Box3();
  character.traverse((obj) => {
    if (obj.isMesh) box.expandByObject(obj);
  });
  return box;
}

/**
 * 走路模式的第三人稱鏡頭：跟在角色後方，看向角色胸口。
 * yaw 是鏡頭繞角色的水平角，pitch 是俯角，distance 是離角色的距離。
 */
class WalkCamera {
  constructor(camera, character) {
    this.camera = camera;
    this.character = character;
    this.dragging = false;
    this.lastPointer = { x: 0, y: 0 };
    // 只設定參數，不動共用鏡頭；開場仍由飛行鏡頭決定。
    this.yaw = 0;
    this.pitch = 0.22;
    this.distance = 5.5;
  }

  reset() {
    this.yaw = 0; // 鏡頭在角色南方（+z），往北看。
    this.pitch = 0.22;
    this.distance = 5.5; // 近距離，看得清楚 1.7 m 的身體。
    this.update();
  }

  rotate(dx, dy) {
    this.yaw -= dx * LOOK_SENSITIVITY;
    this.pitch += dy * LOOK_SENSITIVITY;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -0.1, 1.45);
  }

  /** 滾輪：調整跟隨距離。拉遠可以看到圓盤和大型距離標示，角色會顯得非常小。 */
  zoom(deltaY) {
    const factor = Math.exp(THREE.MathUtils.clamp(deltaY, -400, 400) * 0.0022);
    this.distance = THREE.MathUtils.clamp(this.distance * factor, 2.2, 4000);
  }

  update() {
    const target = this.character.position.clone();
    target.y += 1.0; // 看向胸口附近。
    const horizontal = Math.cos(this.pitch) * this.distance;
    const offset = new THREE.Vector3(
      Math.sin(this.yaw) * horizontal,
      Math.sin(this.pitch) * this.distance,
      Math.cos(this.yaw) * horizontal,
    );
    this.camera.position.copy(target).add(offset);
    if (this.camera.position.y < 0.25) this.camera.position.y = 0.25; // 不要鑽到地面下。
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(target);
  }

  snapshot() {
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    return {
      position: this.camera.position.toArray(),
      forward: forward.toArray(),
      yaw: this.yaw,
      pitch: this.pitch,
      distance: this.distance,
      fov: this.camera.fov,
    };
  }
}

/** 第一人稱眼睛高度（公尺）。 */
export const EYE_HEIGHT_M = 1.6;

/**
 * 第一人稱鏡頭：放在角色眼睛位置，看出去的方向就是角色面向的方向。
 * 滑鼠拖曳改變 yaw（左右）和 pitch（上下）。
 */
class FirstPersonCamera {
  constructor(camera, walk) {
    this.camera = camera;
    this.walk = walk;
    this.dragging = false;
    this.lastPointer = { x: 0, y: 0 };
    this.yaw = 0;
    this.pitch = 0;
  }

  /** 進入第一人稱時，沿用角色目前的面向。 */
  syncToHeading() {
    this.yaw = this.walk.heading;
    this.pitch = 0;
    this.update();
  }

  rotate(dx, dy) {
    this.yaw -= dx * LOOK_SENSITIVITY;
    this.pitch -= dy * LOOK_SENSITIVITY;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -1.3, 1.3);
    // 角色面向跟著視線轉。
    this.walk.heading = this.yaw;
    this.walk.character.rotation.y = this.yaw;
  }

  update() {
    const p = this.walk.character.position;
    this.camera.position.set(p.x, p.y + EYE_HEIGHT_M, p.z);
    this.camera.up.set(0, 1, 0);
    this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
  }

  snapshot() {
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    return {
      position: this.camera.position.toArray(),
      forward: forward.toArray(),
      yaw: this.yaw,
      pitch: this.pitch,
      eyeHeightM: EYE_HEIGHT_M,
      fov: this.camera.fov,
    };
  }
}

/** 角色在地面上的移動。 */
class Walker {
  constructor(character) {
    this.character = character;
    this.keys = new Set();
    this.heading = 0; // 面向：0 表示朝北（-z）。
    this.velocity = new THREE.Vector2(); // 水平速度（x, z），公尺/秒。
    this.walkPhase = 0; // 跑步循環相位，隨移動距離增加（第 90 層：每公尺 2.35）。
    this.elapsed = 0; // 經過時間，用來循環 Idle。
    this.prevYaw = 0;
    this.turnBank = 0;
    this.horizSpeed = 0;
    this.distanceWalkedM = 0;
    this.sprinting = false;
    this.updatePose = null; // 模型載入後接上。
    this.bodyRadiusM = measureBodyRadius(character);
    this.limitRadius = WALL_INNER_RADIUS_M - this.bodyRadiusM - CHARACTER_WALL_GAP_M;
    this.reset();
  }

  reset() {
    this.character.position.set(CHARACTER_START.x, 0, CHARACTER_START.z);
    this.heading = 0;
    this.character.rotation.y = 0;
    this.character.rotation.z = 0;
    this.velocity.set(0, 0);
    this.prevYaw = 0;
    this.turnBank = 0;
    this.horizSpeed = 0;
    this.sprinting = false;
  }

  /** 把角色限制在外牆內側：身體最外緣不能碰到牆的內側面。 */
  clampToDisk() {
    const p = this.character.position;
    const limit = this.limitRadius;
    const r = Math.hypot(p.x, p.z);
    if (r > limit) {
      p.x *= limit / r;
      p.z *= limit / r;
    }
    p.y = 0;
  }

  /** cameraYaw 是走路鏡頭的水平角，WASD 以鏡頭方向為準。dt 是秒。 */
  /**
   * cameraYaw 是鏡頭的水平角，WASD 以鏡頭方向為準。dt 是秒。
   * faceMovement 為 true（第三人稱）時，角色轉向移動方向；
   * 為 false（第一人稱）時，角色保持面向鏡頭看出去的方向，側移不會轉頭。
   */
  update(dt, cameraYaw, faceMovement = true) {
    const k = this.keys;
    const forwardInput = (k.has("KeyW") ? 1 : 0) - (k.has("KeyS") ? 1 : 0);
    const rightInput = (k.has("KeyD") ? 1 : 0) - (k.has("KeyA") ? 1 : 0);
    this.sprinting = k.has("ShiftLeft") || k.has("ShiftRight");
    const maxSpeed = this.sprinting ? SPRINT_SPEED_MPS : WALK_SPEED_MPS;

    let target = new THREE.Vector2();
    if (forwardInput || rightInput) {
      // 鏡頭在角色的 (sin(yaw), cos(yaw)) 方向，所以鏡頭看出去的前方是 (-sin(yaw), -cos(yaw))。
      const forward = new THREE.Vector2(-Math.sin(cameraYaw), -Math.cos(cameraYaw));
      const right = new THREE.Vector2(Math.cos(cameraYaw), -Math.sin(cameraYaw));
      const dir = new THREE.Vector2()
        .addScaledVector(forward, forwardInput)
        .addScaledVector(right, rightInput);
      if (dir.lengthSq() > 0) target = dir.normalize().multiplyScalar(maxSpeed);
    }

    // 平滑加減速，和第 90 層一樣：係數 0.72 * 18.5。
    const lerpFactor = Math.min(1, 0.72 * 18.5 * dt);
    this.velocity.x += (target.x - this.velocity.x) * lerpFactor;
    this.velocity.y += (target.y - this.velocity.y) * lerpFactor;
    if (target.lengthSq() === 0 && this.velocity.length() < 0.02) this.velocity.set(0, 0);

    const p = this.character.position;
    const prevX = p.x;
    const prevZ = p.z;
    p.x += this.velocity.x * dt;
    p.z += this.velocity.y * dt;
    this.clampToDisk();
    const stepDist = Math.hypot(p.x - prevX, p.z - prevZ);
    this.distanceWalkedM += stepDist;
    this.horizSpeed = dt > 0 ? stepDist / dt : 0;

    if (this.velocity.length() > 0.18) {
      // 角色面向移動方向。預設面向 -z，rotation.y = atan2(-dx, -dz)。
      if (faceMovement) this.heading = Math.atan2(-this.velocity.x, -this.velocity.y);
      this.walkPhase += stepDist * 2.35;
    }

    // 轉身平滑一點（第 90 層用 14）。
    let diff = this.heading - this.character.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.character.rotation.y += diff * Math.min(1, dt * 14);

    let turnDelta = this.character.rotation.y - this.prevYaw;
    turnDelta = Math.atan2(Math.sin(turnDelta), Math.cos(turnDelta));
    this.turnBank = THREE.MathUtils.clamp((turnDelta / Math.max(dt, 0.001)) * 0.15, -1, 1);
    this.prevYaw = this.character.rotation.y;

    this.elapsed += dt;
    if (this.updatePose) {
      this.updatePose({
        speed: this.horizSpeed / 5.2,
        time: this.elapsed,
        walkPhase: this.walkPhase,
        turnBank: this.turnBank,
        sprinting: this.sprinting,
        dt,
      });
    }
  }

  /** 飛行檢視中角色不移動：只推進經過時間，讓待機動作繼續。 */
  idleTick(dt) {
    this.velocity.set(0, 0);
    this.horizSpeed = 0;
    this.sprinting = false;
    this.turnBank = 0;
    this.elapsed += dt;
    if (this.updatePose) {
      this.updatePose({
        speed: 0,
        time: this.elapsed,
        walkPhase: this.walkPhase,
        turnBank: 0,
        sprinting: false,
        dt,
      });
    }
  }

  motionState() {
    return {
      horizSpeedMps: this.horizSpeed,
      walkPhase: this.walkPhase,
      turnBank: this.turnBank,
      sprinting: this.sprinting,
      distanceWalkedM: this.distanceWalkedM,
      elapsed: this.elapsed,
    };
  }
}

// ---------------------------------------------------------------------------
// 模式切換與輸入
// ---------------------------------------------------------------------------

const SWITCH_HINT = "按 F 依序切換：飛行檢視 → 第三人稱 → 第一人稱";

const MODE_TEXT = {
  flight: {
    title: "目前視角：飛行檢視",
    switchHint: SWITCH_HINT,
    rows: [
      ["W / S", "前進 / 後退"],
      ["A / D", "左移 / 右移"],
      ["空白鍵", "上升"],
      ["Shift", "下降"],
      ["滑鼠拖曳", "旋轉視角"],
      ["滾輪", "拉近 / 拉遠"],
      ["R", "回到開場視角"],
      ["F", "切換到第三人稱"],
      ["1 / 2 / 3", "飛行 / 第三人稱 / 第一人稱"],
    ],
  },
  third: {
    title: "目前視角：第三人稱",
    switchHint: SWITCH_HINT,
    rows: [
      ["W / S", "往前走 / 往後退"],
      ["A / D", "往左走 / 往右走"],
      ["Shift", "按住加速跑"],
      ["左鍵點擊", "攻擊"],
      ["右鍵按住", "格擋"],
      ["空白鍵", "閃避"],
      ["Z / X / C / V", "劍技 1～4"],
      ["滑鼠拖曳", "繞著角色轉視角"],
      ["滾輪", "拉近角色 / 拉遠看圓盤"],
      ["R", "角色回到起始位置"],
      ["F", "切換到第一人稱"],
      ["1 / 2 / 3", "飛行 / 第三人稱 / 第一人稱"],
    ],
  },
  first: {
    title: "目前視角：第一人稱",
    switchHint: SWITCH_HINT,
    rows: [
      ["W / S", "往前走 / 往後退"],
      ["A / D", "往左走 / 往右走"],
      ["Shift", "按住加速跑"],
      ["左鍵點擊", "攻擊"],
      ["右鍵按住", "格擋"],
      ["空白鍵", "閃避"],
      ["Z / X / C / V", "劍技 1～4"],
      ["滑鼠拖曳", "轉動視線"],
      ["R", "角色回到起始位置"],
      ["F", "切換到飛行檢視"],
      ["1 / 2 / 3", "飛行 / 第三人稱 / 第一人稱"],
    ],
  },
};

function renderControlsPanel(mode) {
  const panel = document.getElementById("controls");
  if (!panel) return;
  const info = MODE_TEXT[mode];
  panel.dataset.mode = mode;
  panel.setAttribute("aria-label", info.title);
  const title = document.createElement("strong");
  title.id = "mode-title";
  title.textContent = info.title;
  const hint = document.createElement("p");
  hint.id = "mode-switch";
  hint.textContent = info.switchHint;
  const dl = document.createElement("dl");
  for (const [keyName, action] of info.rows) {
    const dt = document.createElement("dt");
    dt.textContent = keyName;
    const dd = document.createElement("dd");
    dd.textContent = action;
    dl.append(dt, dd);
  }
  document.getElementById("controls-mode").replaceChildren(title, hint, dl);
}

// H 只切換右下操作說明；切換視角後仍保留目前的顯示狀態。
window.addEventListener("keydown", (e) => {
  if (e.code !== "KeyH" || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  const target = e.target;
  if (target instanceof Element && (target.isContentEditable || target.closest("input, textarea, select, dialog[open]"))) return;
  if (document.querySelector("dialog[open]") || window.__floor95Ui?.menu.open) return;
  const panel = document.getElementById("controls");
  if (!panel) return;
  panel.classList.toggle("is-collapsed");
  e.preventDefault();
});

function bindControls(state, canvas) {
  const { flight, walk, walkCamera, firstPerson } = state;
  const SKILL_KEYS = { KeyZ: 1, KeyX: 2, KeyC: 3, KeyV: 4 };
  let pointerDownAt = null;

  function motion() {
    return state.modelInfo?.motion || null;
  }
  function dodgeDirFromKeys() {
    const k = walk.keys;
    if (k.has("KeyW")) return "forward";
    if (k.has("KeyS")) return "back";
    if (k.has("KeyA")) return "left";
    if (k.has("KeyD")) return "right";
    return "back";
  }

  // 輸入框與輸入法組字時不攔截按鍵，登入名稱才能輸入 W、A、S、D、空白與 Shift。
  function typingInField(e) {
    if (e.isComposing) return true;
    const target = e.target;
    if (!(target instanceof Element)) return false;
    return target.isContentEditable || !!target.closest("input, textarea, select, [contenteditable]");
  }

  window.addEventListener("keydown", (e) => {
    if (typingInField(e)) return;
    if (window.__floor95Ui?.menu.open && MOVE_KEYS.has(e.code)) {
      e.preventDefault();
      return;
    }
    if (e.code === "KeyF") {
      if (!e.repeat) state.cycleMode();
      return;
    }
    const direct = { Digit1: "flight", Digit2: "third", Digit3: "first", Numpad1: "flight", Numpad2: "third", Numpad3: "first" }[e.code];
    if (direct) {
      if (!e.repeat) state.setMode(direct);
      return;
    }
    if (e.code === "KeyR") {
      if (state.mode === "flight") flight.reset();
      else {
        walk.reset();
        if (state.mode === "third") walkCamera.reset();
        else firstPerson.syncToHeading();
      }
      return;
    }
    if (state.mode !== "flight") {
      if (e.code === "Space") {
        e.preventDefault();
        if (!e.repeat) motion()?.triggerDodge(dodgeDirFromKeys());
        return;
      }
      const skill = SKILL_KEYS[e.code];
      if (skill) {
        e.preventDefault();
        if (!e.repeat) motion()?.triggerSkill(skill);
        return;
      }
    }
    if (!MOVE_KEYS.has(e.code)) return;
    e.preventDefault();
    if (state.mode === "flight") {
      flight.keys.add(e.code);
    } else if (e.code !== "Space") {
      walk.keys.add(e.code);
    }
  });
  window.addEventListener("keyup", (e) => {
    flight.keys.delete(e.code);
    walk.keys.delete(e.code);
  });
  window.addEventListener("blur", () => {
    flight.keys.clear();
    walk.keys.clear();
    motion()?.setBlocking(false);
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button === 2) {
      if (state.mode !== "flight") {
        e.preventDefault();
        motion()?.setBlocking(true);
      }
      return;
    }
    if (e.button !== 0) return;
    pointerDownAt = { x: e.clientX, y: e.clientY, moved: 0 };
    state.dragTarget = state.mode === "flight" ? flight : state.mode === "third" ? walkCamera : firstPerson;
    state.dragTarget.dragging = true;
    state.dragTarget.lastPointer = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = "grabbing";
  });
  canvas.addEventListener("pointermove", (e) => {
    if (pointerDownAt) {
      pointerDownAt.moved = Math.max(
        pointerDownAt.moved,
        Math.hypot(e.clientX - pointerDownAt.x, e.clientY - pointerDownAt.y),
      );
    }
    const target = state.dragTarget;
    if (!target || !target.dragging) return;
    target.rotate(e.clientX - target.lastPointer.x, e.clientY - target.lastPointer.y);
    target.lastPointer = { x: e.clientX, y: e.clientY };
  });
  const endDrag = (e) => {
    if (e.button === 2) {
      motion()?.setBlocking(false);
      return;
    }
    if (e.button === 0 || e.type === "pointercancel") {
      if (pointerDownAt && pointerDownAt.moved < 6 && state.mode !== "flight") {
        motion()?.triggerAttack();
      }
      pointerDownAt = null;
    }
    if (state.dragTarget) state.dragTarget.dragging = false;
    state.dragTarget = null;
    canvas.style.cursor = "grab";
    if (canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.style.cursor = "grab";

  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      if (state.mode === "flight") flight.zoom(e.deltaY * unit);
      else if (state.mode === "third") walkCamera.zoom(e.deltaY * unit);
    },
    { passive: false },
  );
}

async function main() {
  const { scene, disk, rim, wall, sky, water } = buildScene();

  // 模型是 PBR 材質，需要燈光才看得到。圓盤和線條是不受光的材質，外觀不變。
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8a9bb0, 2.2);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.0);
  sun.position.set(3, 6, 4);
  scene.add(sun);

  let wallInfo = { loaded: false, url: WALL_MODEL_URL, segmentCount: 0, error: null };
  try {
    wallInfo = { ...(await loadWallRing(wall)), error: null };
  } catch (err) {
    wallInfo.error = String(err && err.message ? err.message : err);
    console.error("競技場牆段模型載入失敗：", WALL_MODEL_URL, err);
  }

  const character = new THREE.Group();
  character.name = "walk-character";
  scene.add(character);
  let modelInfo = { loaded: false, url: CHARACTER_MODEL_URL, error: null };
  try {
    modelInfo = { loaded: true, ...(await loadCharacterModel(character)), error: null };
  } catch (err) {
    modelInfo.error = String(err && err.message ? err.message : err);
    console.error("走路角色模型載入失敗：", CHARACTER_MODEL_URL, err);
    const note = document.createElement("div");
    note.id = "model-error";
    note.textContent = "走路角色模型載入失敗：" + CHARACTER_MODEL_URL;
    note.style.cssText = "position:fixed;left:16px;top:80px;color:#ffb4b4;font:14px sans-serif";
    document.body.appendChild(note);
  }

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60000);
  const flight = new FlightCamera(camera);
  const walk = new Walker(character);
  walk.updatePose = modelInfo.updatePose || null;
  const walkCamera = new WalkCamera(camera, character);
  const firstPerson = new FirstPersonCamera(camera, walk);

  const VIEW_ORDER = ["flight", "third", "first"];

  const state = {
    mode: "flight", // 開場停在飛行檢視，看得到整個圓盤。
    flight,
    walk,
    walkCamera,
    firstPerson,
    dragTarget: null,
    savedFlight: null,
    get modelInfo() {
      return modelInfo;
    },
    /** 切換到 flight（飛行檢視）、third（第三人稱）或 first（第一人稱）。 */
    setMode(next) {
      if (next === "walk") next = "third";
      if (!VIEW_ORDER.includes(next) || next === this.mode) return;
      flight.keys.clear();
      walk.keys.clear();
      flight.dragging = false;
      walkCamera.dragging = false;
      firstPerson.dragging = false;
      this.dragTarget = null;
      if (this.mode === "flight") {
        // 記住飛行鏡頭，切回來時回到原本的位置和朝向。
        this.savedFlight = {
          position: camera.position.clone(),
          yaw: flight.yaw,
          pitch: flight.pitch,
        };
      }
      this.mode = next;
      if (next === "flight") {
        if (this.savedFlight) {
          camera.position.copy(this.savedFlight.position);
          flight.yaw = this.savedFlight.yaw;
          flight.pitch = this.savedFlight.pitch;
          flight.applyRotation();
        } else {
          flight.reset();
        }
      } else if (next === "third") {
        walkCamera.reset();
      } else {
        firstPerson.syncToHeading();
      }
      // 第一人稱隱藏整個角色，避免頭部擋住視線。
      character.visible = next !== "first";
      renderControlsPanel(this.mode);
    },
    /** F：飛行檢視 → 第三人稱 → 第一人稱 → 飛行檢視。 */
    cycleMode() {
      const i = VIEW_ORDER.indexOf(this.mode);
      this.setMode(VIEW_ORDER[(i + 1) % VIEW_ORDER.length]);
    },
  };


  // 天氣粒子：放在整張地圖上空（約 1600 m 見方、高 10–710 m），不跟著鏡頭，
  // 飛行檢視從高處也看得到。點的大小以公尺計，夠大才不會在遠距離消失。
  const weatherCount = 1800;
  const weatherPositions = new Float32Array(weatherCount * 3);
  for (let i = 0; i < weatherCount; i++) {
    weatherPositions[i * 3] = (Math.random() - 0.5) * 1600;
    weatherPositions[i * 3 + 1] = 10 + Math.random() * 700;
    weatherPositions[i * 3 + 2] = (Math.random() - 0.5) * 1600;
  }
  const weatherGeometry = new THREE.BufferGeometry();
  weatherGeometry.setAttribute("position", new THREE.BufferAttribute(weatherPositions, 3));
  const weather = new THREE.Points(
    weatherGeometry,
    new THREE.PointsMaterial({
      color: 0xdce8f5,
      size: 1.4,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }),
  );
  weather.name = "weather-particles";
  weather.visible = false;
  weather.frustumCulled = false;
  scene.add(weather);

  // 日夜和天氣的目前狀態。白天沿用使用者原本的天空顏色 0x9ec4e6。
  const skyLook = {
    time: "day",
    weather: "clear",
    times: {
      day: { sky: 0x9ec4e6, hemi: 2.2, sun: 2.0, sunColor: 0xffffff, disk: 0x9fb3c6 },
      dusk: { sky: 0xd4895c, hemi: 1.1, sun: 1.2, sunColor: 0xffb070, disk: 0xb08978 },
      night: { sky: 0x0b1420, hemi: 0.35, sun: 0.25, sunColor: 0x9bb6e0, disk: 0x3d4c5c },
    },
  };

  /** 依 skyLook 套用天空顏色、燈光、地面顏色、粒子和霧。 */
  const waterSunDir = new THREE.Vector3(3, 6, 4).normalize();
  const waterSkyColor = new THREE.Color();
  function waterNightFactor() {
    return skyLook.time === "night" ? 1 : skyLook.time === "dusk" ? 0.45 : 0;
  }
  function applySkyLook() {
    const look = skyLook.times[skyLook.time];
    sky.material.color.setHex(look.sky);
    hemi.intensity = look.hemi;
    sun.intensity = look.sun;
    sun.color.setHex(look.sunColor);
    // 水面跟日夜：night 壓暗反射與泡沫，sky 用當前天色。
    waterSkyColor.setHex(look.sky);
    water.update(0, { sun: waterSunDir, night: waterNightFactor(), sky: waterSkyColor });

    const raining = skyLook.weather === "rain";
    const snowing = skyLook.weather === "snow";
    weather.visible = raining || snowing;
    weather.material.color.setHex(snowing ? 0xffffff : 0x1d4f78);
    weather.material.size = snowing ? 14 : 11;

    // 霧的濃度刻意壓低，整張地圖仍看得到。
    if (skyLook.weather === "fog") {
      scene.fog = new THREE.FogExp2(0xb7c0c8, 0.00022);
    } else if (raining) {
      scene.fog = new THREE.FogExp2(0x9eb4c6, 0.00012);
    } else {
      scene.fog = null;
    }
    if (skyLook.weather === "fog") sky.material.color.lerp(new THREE.Color(0xb7c0c8), 0.45);
    if (raining) sky.material.color.lerp(new THREE.Color(0x6d8496), 0.35);
  }

  /** 右上角的天空面板：日夜（白天、黃昏、夜晚）和天氣（晴、雨、雪、霧）。 */
  function addSkyControls() {
    const panel = document.createElement("div");
    panel.id = "sky-controls";
    panel.style.cssText = "position:fixed;right:16px;top:16px;z-index:5;padding:10px 12px;color:#e6eef6;background:rgba(11,20,32,0.82);border:1px solid rgba(215,226,238,0.28);border-radius:10px;font:13px/1.5 \"Noto Sans CJK TC\", \"Noto Sans CJK HK\", sans-serif;";
    const title = document.createElement("strong");
    title.textContent = "天空";
    panel.appendChild(title);

    function row(label, items, key) {
      const line = document.createElement("div");
      line.style.marginTop = "6px";
      const name = document.createElement("span");
      name.textContent = label + " ";
      line.appendChild(name);
      for (const [id, text] of items) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = text;
        button.dataset[key] = id;
        button.style.cssText = "margin:2px;padding:3px 8px;cursor:pointer;";
        button.addEventListener("click", () => {
          skyLook[key] = id;
          applySkyLook();
          for (const other of panel.querySelectorAll("button[data-" + key + "]")) {
            other.style.outline = other.dataset[key] === id ? "2px solid #ffd27a" : "none";
          }
        });
        line.appendChild(button);
      }
      panel.appendChild(line);
    }

    row("日夜", [["day", "白天"], ["dusk", "黃昏"], ["night", "夜晚"]], "time");
    row("天氣", [["clear", "晴"], ["rain", "雨"], ["snow", "雪"], ["fog", "霧"]], "weather");
    document.getElementById("top-right").prepend(panel);
    applySkyLook();
    panel.querySelector('button[data-time="day"]').style.outline = "2px solid #ffd27a";
    panel.querySelector('button[data-weather="clear"]').style.outline = "2px solid #ffd27a";
  }
  addSkyControls();

  // 指南針上方固定代表前方；箭頭保留在世界中，兩者互不影響。
  const compass = document.getElementById("compass");
  const compassDial = document.getElementById("compass-dial");
  const compassLabels = [...compass.querySelectorAll(".compass-label")];
  const compassSource = document.getElementById("compass-source");
  const directions = [["北", 0, -1], ["東", 1, 0], ["南", 0, 1], ["西", -1, 0]];
  function updateCompass() {
    // 飛行檢視是空中自由鏡頭，角色面向通常難以辨認，因此使用鏡頭水平朝向。
    const useCamera = state.mode === "flight";
    const yaw = useCamera ? flight.yaw : character.rotation.y;
    const degrees = ((-yaw * 180 / Math.PI) % 360 + 360) % 360;
    compassDial.style.transform = "rotate(" + (-degrees) + "deg)";
    compassLabels.forEach((label) => {
      label.style.transform = "translate(-50%, -50%) rotate(" + degrees + "deg)";
    });
    const forward = directions[Math.round(degrees / 90) % 4][0];
    const rounded = Math.round(degrees) % 360;
    const source = useCamera ? "飛行鏡頭" : "角色面向";
    const text = source + " · " + forward + " " + rounded + "°";
    if (compassSource.textContent !== text) compassSource.textContent = text;
    compass.dataset.source = useCamera ? "camera" : "character";
    compass.dataset.bearing = degrees.toFixed(2);
    compass.setAttribute("aria-label", "指南針，" + text);
  }
  updateCompass();

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  document.body.appendChild(renderer.domElement);
  bindControls(state, renderer.domElement);
  renderControlsPanel(state.mode);

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  window.addEventListener("resize", resize);
  resize();

  let lastTime = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;
    if (state.mode === "flight") {
      flight.update(dt);
      // 飛行檢視時角色站著不動，仍要推進待機動作。
      walk.idleTick(dt);
    } else if (state.mode === "third") {
      walk.update(dt, walkCamera.yaw);
      walkCamera.update();
    } else {
      walk.update(dt, firstPerson.yaw, false);
      firstPerson.update();
    }
    sky.position.copy(camera.position);
    if (weather.visible) {
      // 雨每秒落 70 m，雪每秒落 18 m，雪比較慢，並左右輕微飄動。
      const fall = skyLook.weather === "snow" ? 18 : 70;
      const attr = weather.geometry.getAttribute("position");
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) - fall * dt;
        if (y < 4) y = 700;
        attr.setY(i, y);
        if (skyLook.weather === "snow") attr.setX(i, attr.getX(i) + Math.sin(now / 700 + i) * 4 * dt);
      }
      attr.needsUpdate = true;
    }
    water.update(dt, { sun: waterSunDir, night: waterNightFactor(), sky: waterSkyColor, paused: !!(window.__floor95Ui && window.__floor95Ui.menu.open) });
    if (window.__floor95Ui) window.__floor95Ui.tick();
    updateCompass();
    renderer.render(scene, camera);
  });

  // 給驗證用：直接從幾何資料讀出半徑，不靠標籤文字。
  disk.geometry.computeBoundingBox();
  rim.geometry.computeBoundingBox();
  const diskBox = disk.geometry.boundingBox;
  window.__floor95 = {
    threeRevision: THREE.REVISION,
    radiusM: FLOOR_RADIUS_M,
    diameterKm: (FLOOR_RADIUS_M * 2) / 1000,
    rimOuterRadiusM: rim.geometry.parameters.outerRadius,
    ground: "water",
    waterPreset: "harbor",
    diskBoundingBox: {
      min: diskBox.min.toArray(),
      max: diskBox.max.toArray(),
    },
    diskRotationX: disk.rotation.x,
    sceneChildren: scene.children.map((c) => c.name || c.type),
    camera: () => (state.mode === "flight" ? flight.snapshot() : state.mode === "third" ? walkCamera.snapshot() : firstPerson.snapshot()),
    resetCamera: () => flight.reset(),
    mode: () => state.mode,
    setMode: (next) => state.setMode(next),
    cycleMode: () => state.cycleMode(),
    characterVisible: () => character.visible,
    heightLabelVisible: () => false,
    characterHeading: () => walk.character.rotation.y,
    /** 角色面向的水平方向（單位向量）。 */
    characterFacing: () => {
      const h = walk.character.rotation.y;
      return [-Math.sin(h), 0, -Math.cos(h)];
    },
    cameraHeightAboveFeetM: () => camera.position.y - character.position.y,
    walkSpeedMps: WALK_SPEED_MPS,
    sprintSpeedMps: SPRINT_SPEED_MPS,
    motion: () => walk.motionState(),
    pose: () => (modelInfo.poseState ? modelInfo.poseState() : null),
    action: () => (modelInfo.motion ? { kind: modelInfo.motion.action.kind, t: modelInfo.motion.action.t, blocking: modelInfo.motion.blocking } : null),
    triggerAttack: () => modelInfo.motion?.triggerAttack() || false,
    triggerDodge: (dir) => modelInfo.motion?.triggerDodge(dir || "back") || false,
    triggerSkill: (n) => modelInfo.motion?.triggerSkill(n) || false,
    setBlocking: (on) => modelInfo.motion?.setBlocking(!!on) || false,
    boneSample: () => modelInfo.motion?.boneSample?.() || null,
    characterPosition: () => character.position.toArray(),
    characterDistanceFromCenter: () => Math.hypot(character.position.x, character.position.z),
    /** 從角色網格的世界座標包圍盒量測，不含身高標籤。 */
    characterBounds: () => {
      const box = measureCharacter(character);
      return {
        min: box.min.toArray(),
        max: box.max.toArray(),
        heightM: box.max.y - box.min.y,
        feetY: box.min.y,
      };
    },
    characterHeightM: () => {
      const box = measureCharacter(character);
      return box.max.y - box.min.y;
    },
    characterFeetY: () => measureCharacter(character).min.y,
    model: () => ({ ...modelInfo }),
    wall: () => {
      const box = new THREE.Box3().setFromObject(wall);
      return {
        name: wall.name,
        style: "colosseum-wall-glb-fitted",
        modelUrl: WALL_MODEL_URL,
        loaded: wallInfo.loaded,
        error: wallInfo.error,
        segmentCount: wall.children.length,
        heightScaledOnly: false,
        alongWallScaleVs84: 84 / WALL_SEGMENT_COUNT,
        heightScale: WALL_HEIGHT_SCALE,
        angleScale: WALL_ANGLE_SCALE,
        innerRadiusM: WALL_INNER_RADIUS_M,
        outerRadiusM: WALL_OUTER_RADIUS_M,
        thicknessM: WALL_THICKNESS_M,
        heightM: WALL_HEIGHT_M,
        boundingBox: { min: box.min.toArray(), max: box.max.toArray() },
        parts: wall.children.slice(0, 3).map((c) => c.name),
      };
    },
    wallRadii: () => {
      wall.updateWorldMatrix(true, true);
      const v = new THREE.Vector3();
      let minR = Infinity;
      let maxR = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let samples = 0;
      wall.traverse((obj) => {
        if (!obj.isMesh) return;
        const pos = obj.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i);
          obj.localToWorld(v);
          const radius = Math.hypot(v.x, v.z);
          minR = Math.min(minR, radius);
          maxR = Math.max(maxR, radius);
          minY = Math.min(minY, v.y);
          maxY = Math.max(maxY, v.y);
          samples++;
        }
      });
      return { minRadiusM: minR, maxRadiusM: maxR, minY, maxY, heightM: maxY - minY, samples };
    },
    characterBodyRadiusM: () => walk.bodyRadiusM,
    characterLimitRadiusM: () => walk.limitRadius,
    /** 角色身體離樓層中心最遠的水平距離，用來確認沒有穿進牆裡。 */
    characterOuterReachM: () => Math.hypot(character.position.x, character.position.z) + measureBodyRadius(character),
    /** 驗證用：把角色放到指定位置，仍會套用外牆內側的限制。 */
    placeCharacter: (x, z) => {
      character.position.set(x, 0, z);
      walk.clampToDisk();
      return character.position.toArray();
    },
  };
  // 共用介面：選單、狀態列、任務、商店、存檔。
  const ui = await mountFloor95Ui({
    walk,
    getPosition: () => character.position.toArray(),
    setPosition: (x, z) => {
      character.position.set(x, 0, z);
      walk.clampToDisk();
    },
    getHeading: () => walk.heading,
    setHeading: (h) => {
      walk.heading = h;
      character.rotation.y = h;
    },
    onLook: (dx, dy) => {
      if (state.mode === "third") walkCamera.rotate(dx, dy);
      else if (state.mode === "first") firstPerson.rotate(dx, dy);
      else flight.rotate(dx, dy);
    },
  });
  window.__floor95Ui = ui;
  window.__floor95.ui = () => ({
    menuOpen: ui.menu.open,
    saveStatus: ui.saveStatus,
    col: ui.col,
    bag: ui.bag,
    questEntries: ui.questLog.entries(),
    questNext: ui.questLog.next(95, "walk-the-rim"),
    statusVisible: !!document.querySelector(".sh-root"),
    shopId: ui.shop.id,
  });
  window.__floor95.openMenu = (tab) => ui.menu.show(tab || "profile");
  window.__floor95.closeMenu = () => ui.menu.close();
  window.__floor95.openQuest = () => ui.menu.show("journal");
  window.__floor95.openShop = () => ui.menu.show("shop");
  window.__floor95.saveNow = () => ui.persist("manual");
  window.__floor95.setTime = (t) => {
    skyLook.time = t;
    applySkyLook();
    for (const other of document.querySelectorAll("#sky-controls button[data-time]")) {
      other.style.outline = other.dataset.time === t ? "2px solid #ffd27a" : "none";
    }
  };
  window.__floor95.waterNight = () => waterNightFactor();

  document.documentElement.dataset.ready = "1";
}

main();
