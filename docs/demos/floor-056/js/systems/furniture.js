/**
 * 第 56 層 — 家具互動（Jimmy 2026-12-27 實玩修復第 3/9 項）
 * 床（躺下休息回復）、椅子/長凳（坐下）、櫃子/書架（開門查看）、
 * 物品（查看/拾取）。作法比照 55 層 js/systems/furniture.js，適配 56 的
 * kernel.P / rig / toast 介面。家具生成處以 kernel.addFurniture 登記，
 * minigames.js expansionPrompt 以 kernel.furniturePrompt() 併入既有 E
 * 互動（最近者優先，不取代商店/任務點）。
 * 效能：登記表靜態陣列、提示搜尋只在 updatePrompts 呼叫時線性掃描
 * （家具總數 < 120，平方距離免開根號）；櫃門/拾取光暈各用 1 個池化
 * mesh/sprite 重用，update 內零配置（不建 Vector3/物件）。
 */
let kernel;
let doorPanel = null;   // 池化櫃門板（開啟時移到該櫃前方旋轉）
let itemGlow = null;    // 池化拾取光暈 sprite
let doorAnim = null;    // {item, t, open}

function addFurniture(kind, x, y, z, yaw, name, opts) {
  kernel.xFurniture = kernel.xFurniture || [];
  const it = Object.assign({ kind, x, y: y || 0, z, yaw: yaw || 0,
    name: name || "家具", open: false, taken: false }, opts || {});
  kernel.xFurniture.push(it);
  return it;
}

function ensurePool() {
  if (doorPanel || !kernel.scene || !kernel.THREE) return;
  const T = kernel.THREE;
  doorPanel = new T.Mesh(new T.BoxGeometry(.78, 1.7, .05),
    new T.MeshStandardMaterial({ color: 0x6d4a2c, roughness: .8 }));
  doorPanel.castShadow = true; doorPanel.visible = false;
  kernel.scene.add(doorPanel);
  if (kernel.glowTexture && kernel.haloMaterialParams) {
    itemGlow = new T.Sprite(new T.SpriteMaterial(Object.assign(
      kernel.haloMaterialParams(kernel.glowTexture(), .85, T),
      { color: 0xffe9a8 })));
    itemGlow.scale.set(1.1, 1.1, 1); itemGlow.visible = false;
    kernel.scene.add(itemGlow);
  }
}

function endPose() {
  const pose = kernel.furniturePose;
  if (!pose) return;
  kernel.furniturePose = null;
  const P = kernel.P;
  P.pos.set(pose.returnPos.x, pose.returnPos.y, pose.returnPos.z);
  P.vel.set(0, 0, 0); P.vy = 0; P.yaw = pose.returnYaw;
  /* 取消後位置必須安全（Jimmy 鐵律）：候選落點逐一驗證——
     原站位 → 家具前方 → 左右側 → 後方；驗證條件：不壓任何碰撞體、
     腳下有支撐（地面/地板/閣樓）、不在牆體夾層。取第一個全過者。 */
  const safeAt = (x, y, z) => {
    if (kernel.nearbyColliders && kernel.colliderPush) {
      for (const c of kernel.nearbyColliders(x, z, 1.1)) {
        if (c.enabled === false) continue;
        if (y >= c.y1 - .04 || y + 1.82 <= c.y0 + .04) continue;
        if (kernel.colliderPush(c, x, z, .36, y)) return false;
      }
    }
    if (kernel.highestSupport) {
      const sup = kernel.highestSupport(x, z, y + .7);
      if (sup.y < y - 1.1) return false;   // 落點下方懸空過高
    }
    /* 不穿牆落點：家具在室內時，落點必須同棟建築內（防螺旋搜尋跳牆外/岩縫） */
    if (kernel.buildingAt && pose.item) {
      const home = kernel.buildingAt(pose.item.x, pose.item.z, pose.item.y);
      if (home) {
        const at = kernel.buildingAt(x, z, y);
        if (!at || at.id !== home.id) return false;
      }
    }
    return true;
  };
  const it = pose.item, fx = Math.sin(it.yaw), fz = Math.cos(it.yaw);
  const baseY = pose.returnPos.y;
  const cands = [
    [pose.returnPos.x, baseY, pose.returnPos.z],
    [it.x + fx * 1.15, baseY, it.z + fz * 1.15],
    [it.x + fz * 1.15, baseY, it.z - fx * 1.15],
    [it.x - fz * 1.15, baseY, it.z + fx * 1.15],
    [it.x - fx * 1.3, baseY, it.z - fz * 1.3],
    [it.x + fx * 1.9, baseY, it.z + fz * 1.9],
  ];
  /* 擴大搜尋：以家具為心螺旋掃描（半徑 .9–3.4m、每圈 16 方位），
     擴大後的室內必有安全落點；仍找不到才退回碰撞推出。 */
  for (const r of [1.5, 2.1, 2.7, 3.4])
    for (let i = 0; i < 16; i++) {
      const a = it.yaw + i / 16 * Math.PI * 2;
      cands.push([it.x + Math.sin(a) * r, baseY, it.z + Math.cos(a) * r]);
    }
  let placed = false;
  for (const c of cands) {
    if (safeAt(c[0], c[1], c[2])) { P.pos.set(c[0], c[1], c[2]); placed = true; break; }
  }
  if (!placed && kernel.resolveCollisions)
    kernel.resolveCollisions(P.pos, .36, 1.82, { palisade: false });
  kernel.lastCancelSafe = placed;   // 驗收掛鉤
  if (kernel.rig && kernel.rig.root) kernel.rig.root.rotation.x = 0;
}

function useFurniture(it) {
  const P = kernel.P;
  if (kernel.furniturePose) { endPose(); return; }
  if (it.kind === "bed" || it.kind === "chair") {
    kernel.furniturePose = { kind: it.kind, item: it,
      returnPos: { x: P.pos.x, y: P.pos.y, z: P.pos.z },
      returnYaw: P.yaw, t: 0 };
    if (it.kind === "bed") {
      /* 躺點：床面中心沿床向偏移，頭腳都在床面內；yaw 為床長軸方向 */
      P.pos.set(it.x, (it.topY !== undefined ? it.topY : it.y + .58), it.z);
      kernel.toast(it.name + " · 躺下休息（HP/耐力回復，按 E 或移動鍵起身）", 3.2);
    } else {
      P.pos.set(it.x, it.y + (it.seatY !== undefined ? it.seatY : .52), it.z);
      kernel.toast(it.name + " · 坐下（耐力回復，按 E 或移動鍵站起）", 2.8);
    }
    P.vel.set(0, 0, 0); P.vy = 0; P.yaw = it.yaw; P.atk = -1;
    if (kernel.SFX) kernel.SFX.step(false);
  } else if (it.kind === "cabinet") {
    it.open = !it.open;
    ensurePool();
    doorAnim = { item: it, t: 0, open: it.open };
    if (doorPanel) {
      doorPanel.visible = true;
      doorPanel.position.set(it.x, it.y + .95, it.z);
      doorPanel.rotation.y = it.yaw;
    }
    if (kernel.SFX) kernel.SFX.creak();
    kernel.toast(it.name + (it.open ? " · 打開：" +
      (it.desc || "裡面整齊放著日常用品與備品，沒什麼貴重東西。")
      : " · 櫃門輕輕合上"), 3.2);
  } else { /* item 查看/拾取 */
    if (!it.taken) {
      it.taken = true;
      P.stamina = P.maxStamina;
      if (P.hp > 0 && P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + 18);
      ensurePool();
      if (itemGlow) {
        itemGlow.position.set(it.x, it.y + .8, it.z);
        itemGlow.visible = true;
        doorAnim = doorAnim || { item: it, t: 0, glow: true };
        if (doorAnim.glow) doorAnim.t = 0;
      }
      if (kernel.burst && kernel.V3) kernel.burst(
        new kernel.V3(it.x, it.y + .8, it.z), 10,
        { cols: [0x9fe8b0, 0xffe9a8], s0: .6, s1: 2, g: 2, life: .8 });
      if (kernel.SFX) kernel.SFX.ui();
      kernel.toast(it.name + " · " +
        (it.desc || "查看後收進口袋，精神一振（耐力全滿）。"), 3.2);
    } else {
      kernel.toast(it.name + " · 已經看過了，還是原樣放著", 2.2);
    }
  }
}

/* 最近家具提示（供 minigames expansionPrompt 合併；回傳同形狀物件） */
function furniturePrompt() {
  const P = kernel.P;
  if (!P || !P.started) return null;
  if (kernel.furniturePose) {
    return { txt: kernel.furniturePose.kind === "bed" ? "起身" : "站起",
      dist: 0, target: P.pos, fn: endPose };
  }
  let best = null, bd2 = 2.3 * 2.3;
  for (const it of kernel.xFurniture || []) {
    const dx = it.x - P.pos.x, dz = it.z - P.pos.z;
    const dy = (it.y || 0) - P.pos.y;
    if (dy > 2.2 || dy < -2.6) continue;      // 閣樓/地面不互搶
    const d2 = dx * dx + dz * dz;
    if (d2 < bd2) { bd2 = d2; best = it; }
  }
  if (!best) return null;
  const label = best.kind === "bed" ? "躺下休息"
    : best.kind === "chair" ? "坐下"
    : best.kind === "cabinet" ? (best.open ? "關上櫃子" : "打開櫃子查看")
    : (best.taken ? "查看（已看過）" : "查看/拾取");
  return { txt: best.name + " · " + label, dist: Math.sqrt(bd2),
    target: new kernel.V3(best.x, (best.y || 0) + 1, best.z),
    fn: () => useFurniture(best) };
}

/* 每幀：姿勢回復/移動鍵結束、櫃門動畫、光暈淡出（零配置） */
function updateFurniture(dt) {
  const pose = kernel.furniturePose;
  if (pose) {
    pose.t += dt;
    if (Math.hypot(kernel.P.pos.x - pose.item.x,
                   kernel.P.pos.z - pose.item.z) > 4) {
      kernel.furniturePose = null;   // 已被傳送/重生帶離，不拉回原位
      if (kernel.rig && kernel.rig.root) kernel.rig.root.rotation.x = 0;
      return;
    }
    const P = kernel.P;
    P.stamina = Math.min(P.maxStamina, P.stamina + dt * 26);
    if (pose.kind === "bed" && P.hp > 0 && P.hp < P.maxHp)
      P.hp = Math.min(P.maxHp, P.hp + dt * 6);
    /* 移動鍵/跳躍結束姿勢（E 由提示處理）；pose.t>.35 防同幀誤觸 */
    const k = kernel.keys || {};
    if (pose.t > .35 && (k.KeyW || k.KeyA || k.KeyS || k.KeyD ||
        k.ArrowUp || k.ArrowDown || k.ArrowLeft || k.ArrowRight || k.Space))
      endPose();
  }
  if (doorAnim) {
    doorAnim.t += dt;
    const t = Math.min(1, doorAnim.t / .55);
    const e = 1 - (1 - t) * (1 - t);
    if (doorPanel && doorAnim.item.kind === "cabinet") {
      const it = doorAnim.item;
      const ang = (doorAnim.open ? e : 1 - e) * 1.85;
      /* 繞櫃門左鉸鏈旋轉：門心 = 鉸鏈 + 旋轉後半寬偏移 */
      const hx = it.x - Math.cos(it.yaw) * .39;
      const hz = it.z + Math.sin(it.yaw) * .39;
      const a = it.yaw + ang;
      doorPanel.position.set(hx + Math.cos(a) * .39, it.y + .95,
        hz - Math.sin(a) * .39);
      doorPanel.rotation.y = a;
      if (t >= 1 && !doorAnim.open) doorPanel.visible = false;
    }
    if (itemGlow && doorAnim.glow) {
      itemGlow.material.opacity = .85 * (1 - t);
      if (t >= 1) itemGlow.visible = false;
    }
    if (t >= 1) doorAnim = null;
  }
}

/* 姿勢套用（loop 在 animatePlayer 後呼叫，覆寫 rig 根節點） */
function applyFurniturePose() {
  const pose = kernel.furniturePose;
  if (!pose || !kernel.rig || !kernel.rig.root) return;
  const rig = kernel.rig, P = kernel.P;
  if (pose.kind === "bed") {
    rig.root.position.copy(P.pos);
    rig.root.rotation.set(-Math.PI / 2 + .06, P.yaw, 0, "YXZ");
    if (rig.hips) rig.hips.position.y = .18;
  } else {
    rig.root.position.set(P.pos.x, P.pos.y - .46, P.pos.z);
    rig.root.rotation.set(0, P.yaw, 0);
    if (rig.hips) rig.hips.position.y = .52;
    if (rig.legL) { rig.legL.hip.rotation.x = -1.45; rig.legL.knee.rotation.x = 1.4; }
    if (rig.legR) { rig.legR.hip.rotation.x = -1.45; rig.legR.knee.rotation.x = 1.4; }
  }
}

export function register(context) {
  kernel = context;
  kernel.xFurniture = kernel.xFurniture || [];
  kernel.furniturePose = null;
  kernel.addFurniture = addFurniture;
  kernel.furniturePrompt = furniturePrompt;
  kernel.updateFurniture = updateFurniture;
  kernel.applyFurniturePose = applyFurniturePose;
  kernel.endFurniturePose = endPose;
  kernel.useFurniture = useFurniture;
}
export async function init(context) {
  kernel = context;
  const counts = {};
  for (const it of kernel.xFurniture || [])
    counts[it.kind] = (counts[it.kind] || 0) + 1;
  kernel.furnitureCounts = counts;
  console.info("[furniture] 互動登記", counts);
}
