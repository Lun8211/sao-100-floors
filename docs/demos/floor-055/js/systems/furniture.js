/**
 * 第 55 層 — 室內家具互動（Jimmy 2026-12-27 新增）
 * 床（躺下休息、回復）、椅子/凳子（坐下）、櫃子/書架/櫃台（打開查看）、
 * 物品（查看/拾取小物）。家具生成處以 kernel.addFurniture 統一登記，
 * interaction.js 以 furnitureInteractables() 併入既有 E 互動（最近者優先，
 * 不取代商店/鍛造/任務互動點）。姿勢由 loop.js 讀 kernel.furniturePose
 * 套用（sit/lie），移動鍵或再按 E 結束並回到原位。
 */
let kernel;

function addFurniture(kind, x, y, z, yaw, name, opts) {
  kernel.xFurniture = kernel.xFurniture || [];
  const it = Object.assign({ kind, x, y: y || 0, z, yaw: yaw || 0,
    name: name || "家具", open: false, taken: false }, opts || {});
  kernel.xFurniture.push(it);
  return it;
}

/* fix29 鐵律：互動物件取消後位置必須安全——不在碰撞內、地面高度合理 */
function safeStandPos(x, y, z) {
  const inside = (px, pz) => (kernel.colliders || []).some(c => !c.off &&
    px > c.x1 + 0.05 && px < c.x2 - 0.05 && pz > c.z1 + 0.05 && pz < c.z2 - 0.05 &&
    y + 0.4 > c.y0 && y + 0.4 < c.y1);
  let pt = { x, z };
  if (kernel.collide) kernel.collide(pt, 0.46, y);
  if (!inside(pt.x, pt.z)) return { x: pt.x, y, z: pt.z };
  for (let r = 0.6; r <= 3.2; r += 0.45)
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      const q = { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r };
      if (kernel.collide) kernel.collide(q, 0.46, y);
      const gy = kernel.groundAt ? kernel.groundAt(q.x, q.z, y) : y;
      if (!inside(q.x, q.z) && Math.abs(gy - y) < 1.6) return { x: q.x, y: gy, z: q.z };
    }
  return { x: pt.x, y, z: pt.z };
}

function endPose() {
  const pose = kernel.furniturePose;
  if (!pose) return;
  kernel.furniturePose = null;
  const p = kernel.player;
  const safe = safeStandPos(pose.returnPos.x, pose.returnPos.y, pose.returnPos.z);
  p.pos.set(safe.x, safe.y, safe.z);
  p.vel.set(0, 0, 0); p.yaw = pose.returnYaw;
  if (kernel.pc) { kernel.pc.mode = "idle"; kernel.pc.g.rotation.x = 0; }
}

function useFurniture(it) {
  const p = kernel.player;
  if (kernel.furniturePose) { endPose(); return; }
  if (it.kind === "bed" || it.kind === "chair") {
    kernel.furniturePose = { kind: it.kind, item: it,
      returnPos: { x: p.pos.x, y: p.pos.y, z: p.pos.z }, returnYaw: p.yaw, t: 0 };
    if (it.kind === "bed") {
      p.pos.set(it.x + Math.sin(it.yaw) * 0.8,
        (it.topY !== undefined ? it.topY : it.y + 0.86),
        it.z + Math.cos(it.yaw) * 0.8); /* 腳端偏移，躺下後頭腳都在床面內 */
      kernel.toast(it.name + " · 躺下休息", "HP 與耐力緩緩回復。按 E 或移動鍵起身。", 3);
    } else {
      p.pos.set(it.x, it.y + (it.seatY !== undefined ? it.seatY : 0.5) - 0.48, it.z);
      kernel.toast(it.name + " · 坐下", "歇口氣，耐力回復中。按 E 或移動鍵站起。", 2.6);
    }
    p.vel.set(0, 0, 0); p.yaw = it.yaw;
    kernel.sfx("step");
  } else if (it.kind === "cabinet") {
    it.open = !it.open;
    kernel.sfx(it.open ? "chime" : "step");
    kernel.burst(it.x, it.y + 1.2, it.z, 8, 0xffe9a8, 1.6, 1.4);
    kernel.toast(it.name + (it.open ? " · 打開" : " · 關上"),
      it.open ? (it.desc || "裡面整齊放著日常用品與備品，沒什麼貴重東西。")
              : "櫃門輕輕合上。", 3);
  } else { /* item 查看/拾取 */
    if (!it.taken) {
      it.taken = true;
      p.stamina = 100;
      if (p.hp > 0 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + 300);
      kernel.refreshHUD();
      kernel.burst(it.x, it.y + 1.0, it.z, 12, 0x9fe8b0, 2, 1.8);
      kernel.sfx("heal");
      kernel.toast(it.name + " · 查看", it.desc || "小東西收進口袋，精神一振（耐力全滿）。", 3);
    } else {
      kernel.toast(it.name, "已經看過了，還是原樣放著。", 2.2);
    }
  }
}

function furnitureInteractables() {
  const list = [];
  if (kernel.furniturePose) {
    const p = kernel.player.pos;
    list.push({ x: p.x, z: p.z, y: p.y, r: 3,
      label: kernel.furniturePose.kind === "bed" ? "起身" : "站起",
      fn: () => endPose() });
    return list;
  }
  const LABEL = { bed: "床 · 躺下休息", chair: "椅子 · 坐下",
    cabinet: "櫃子 · 打開查看", item: "物品 · 查看/拾取" };
  for (const it of kernel.xFurniture || []) {
    list.push({ x: it.x, z: it.z, y: it.y, r: 2.1,
      label: (it.name ? it.name + " · " : "") +
        (it.kind === "cabinet" && it.open ? "關上" :
         it.kind === "item" && it.taken ? "查看（已看過）" :
         (LABEL[it.kind] || "查看").split(" · ")[1]),
      fn: () => useFurniture(it) });
  }
  return list;
}

/* 躺/坐期間回復（loop 每幀呼叫） */
function updateFurniture(dt) {
  const pose = kernel.furniturePose;
  if (!pose) return;
  pose.t += dt;
  const p = kernel.player;
  p.stamina = Math.min(100, p.stamina + dt * 30);
  if (pose.kind === "bed" && p.hp > 0 && p.hp < p.maxHp) {
    p.hp = Math.min(p.maxHp, p.hp + dt * 260);
    if ((pose.t * 2 | 0) !== ((pose.t - dt) * 2 | 0)) kernel.refreshHUD();
  }
}

export function register(context) {
  kernel = context;
  kernel.xFurniture = kernel.xFurniture || [];
  kernel.furniturePose = null;
  kernel.addFurniture = addFurniture;
  kernel.furnitureInteractables = furnitureInteractables;
  kernel.updateFurniture = updateFurniture;
  kernel.endFurniturePose = endPose;
  kernel.safeStandPos = safeStandPos;
}

export async function init(context) {
  kernel = context;
  const counts = {};
  for (const it of kernel.xFurniture || []) counts[it.kind] = (counts[it.kind] || 0) + 1;
  kernel.furnitureCounts = counts;
  console.info("[furniture] 互動登記", counts);
}
