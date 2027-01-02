// 第 34 層 3D 哨站鎮 — 主程式（第一期：鎮核心）
// ai_assisted: true | ai_role: 人類層主定世界觀與機制，AI 協助實作，待層主逐字審校 | human_curator: @jacky013579
import * as THREE from "three";
import { launchLinkStartLogin } from "../../shared/link-start-login.js";
import { createAincradCinemaPipeline } from "../floor-001/aincrad-lighting.js";
import { ZONE_DEFS, bandOf, settleDay, bossRoute, describeSettle, createEcologyState } from "./ecology.js";
import { buildTown, LANDMARKS, FENCE_R, CITY_GATES, CITY_SHOPS } from "./town.js";
import { NPC_DEFS, createNpcFigure } from "./npc.js";
import { createTownAudio } from "./audio.js";
import { createSfxBank } from "./sfx.js";
import { buildField } from "./field.js";
import { buildBossLair, LAIR_GATE, CAVE, BOSS_NAME } from "./boss.js";
import { groundHeightAt } from "./ground.js";
import { SAVE_VERSION, readSave,
  cleanupLegacyKeys, storageUsage, formatBytes,
  readLocalPrefs, writeLocalPrefs } from "./save.js";
import { createSharedSave, docToLocal, snapshotLocal } from "./shared-save.js";
const sfxBank = createSfxBank(); // SoundForge 全塔共用音效（相對路徑引用，零二進位）

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
// H1: 凡進 innerHTML 的外部字串（playerId 來自 URL/登入/存檔、forge uid 來自存檔）一律跳脫
const escapeHtml = v => String(v ?? "").replace(/[&<>"']/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// H3: URL 參數 allowlist（非法值視同未給，不進 QUALITY[...] 等查表）
const QUALITY_MODES = ["auto", "high", "medium", "low"];
const paramQuality = QUALITY_MODES.includes(params.get("quality")) ? params.get("quality") : null;
const clampSkyHour = v => { const h = Number(v);
  return Number.isFinite(h) ? ((h % 24) + 24) % 24 : null; };
const statusEl = $("status-line");
let statusTimer = 0;
function notice(msg, sticky = false) {
  statusEl.textContent = msg;
  clearTimeout(statusTimer);
  if (!sticky) statusTimer = setTimeout(() => { statusEl.textContent = ""; }, 7000);
}
function toast(msg, ms = 4200) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.remove("show"); void el.offsetWidth; el.classList.add("show");
  clearTimeout(el._t); el._t = setTimeout(() => { el.classList.remove("show"); }, ms);
}
/* S4（issue #143）：按鍵生效短暫回饋 chip，讓玩家分辨「沒生效」vs「不在範圍」 */
let _keyFbTimer = 0;
function keyFeedback(keyLabel, actionLabel) {
  const el = $("key-feedback"); if (!el) return;
  el.innerHTML = `<b>${escapeHtml(keyLabel)}</b>　${escapeHtml(actionLabel)}`;
  el.classList.add("show");
  clearTimeout(_keyFbTimer);
  _keyFbTimer = setTimeout(() => el.classList.remove("show"), 850);
}

/* ---------- Renderer / Scene / Camera ---------- */
const canvas = $("scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // 靜態場景陰影只渲染一次，NPC/玩家用貼地假陰影
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 1600);

// 共用電影光影管線：實際簽名 (renderer, camera) + render(scene)（文件三參數寫法是錯的）
let pipeline = null;
try {
  pipeline = createAincradCinemaPipeline(renderer, camera);
  if (pipeline) pipeline.setMood("dawn");
  else notice("光影管線不可用（非 WebGL2），以標準渲染運行", true);
} catch (e) {
  notice("光影管線啟用失敗，以標準渲染運行：" + e.message, true);
}

/* ---------- WebGL context 遺失處理（issue #143 S2：分頁消失/connection_lost） ----------
   preventDefault 允許瀏覽器之後觸發 contextrestored；遺失期間停渲染（不對死 context
   下指令）、嘗試存檔、顯示可恢復 overlay；恢復時重建材質/陰影並降一檔畫質（auto）。
   逾 8 秒未恢復，overlay 改提示重新載入（存檔自動讀回）。 */
let contextLost = false, contextLostAt = 0, contextLossCount = 0, _glOverlayTimer = 0;
canvas.addEventListener("webglcontextlost", e => {
  e.preventDefault();
  contextLost = true; contextLostAt = performance.now(); contextLossCount++;
  try { resetInputState(); } catch (_) {}
  try { if (started) saveNow("context-loss"); } catch (_) {}
  const ov = $("gl-overlay"), st = $("gl-state");
  if (st) st.textContent = "等待瀏覽器恢復中…（進度已嘗試存檔）";
  if (ov) { ov.hidden = false; $("gl-reload-btn")?.focus({ preventScroll: true }); }
  clearTimeout(_glOverlayTimer);
  _glOverlayTimer = setTimeout(() => {
    if (contextLost && st)
      st.textContent = "尚未自動恢復——建議重新載入，存檔會自動讀回。";
  }, 8000);
});
canvas.addEventListener("webglcontextrestored", () => {
  contextLost = false;
  clearTimeout(_glOverlayTimer);
  const ov = $("gl-overlay"); if (ov) ov.hidden = true;
  // context 重建後 GPU 資源全失效：材質/陰影標記重傳，尺寸重設
  scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  renderer.shadowMap.needsUpdate = true;
  resize();
  try { // 記憶體壓力下恢復：auto 降一檔，避免立刻再次遺失
    if (qualityMode === "auto" && qualityLevel === "high") applyQuality("medium");
    else if (qualityMode === "auto" && qualityLevel === "medium") applyQuality("low");
  } catch (_) {}
  notice("3D 畫面已恢復（context restored），進度保留");
  toast("畫面已恢復，繼續遊玩", 3600);
});
$("gl-reload-btn")?.addEventListener("click", () => {
  try { if (started) saveNow("context-loss-reload"); } catch (_) {}
  location.reload();
});

const town = buildTown(THREE, scene, notice);
let field = null; // 第二期獵區（field.js，背包/浮字定義後初始化）
let boss = null; // 第三期批一獸王巢穴（boss.js，field 後初始化）
let inCave = false; // 玩家在獨立岩窟場景（偏移座標，與主世界互斥顯示）
let playerStunUntil = 0; // Boss 咆哮全場僵直（performance.now 基準）
/* 共用模組狀態（Shared Sky v0.3 / 鍛造 S20，皆動態 import、失敗保留本地版） */
let sharedSky = null, skyClock = null, skyState = "pending", forge = null, forgeState = "pending";
let reduceFlicker = false;
const ecology = createEcologyState();
town.drawBoard(ecology);
town.setZoneBands(ecology);

/* ---------- 玩家（程序代理先行，共用 town-player 熱替換） ---------- */
const player = {
  pos: new THREE.Vector3(0, 0, 14),
  yaw: Math.PI,           // 面向北（告示板方向）
  speed: 0, walkPhase: 0, vy: 0, grounded: true,
  avatar: null, glb: null
};
{
  const { createNpcFigure: mk } = await import("./npc.js").catch(() => ({}));
  if (mk) {
    player.avatar = mk(THREE, { id: "player", name: "", role: "", color: 0x2e3a4a, accent: 0xc9cdd4, skin: 0xd9a37e, hair: 0x2a2018 });
    player.avatar.group.children = player.avatar.group.children.filter(c => !c.isSprite);
    scene.add(player.avatar.group);
  }
}
/* GLB 熱替換前驗證：loaded 非 null 不代表可見——空群組/全隱藏 mesh/
   尺寸異常（過小/過大/NaN）若直接換掉程序版，人物會消失只剩獨立錨定的武器。
   合格條件：group 內有可見 mesh（祖先鏈皆 visible、材質 visible、幾何有頂點）
   且可見 mesh 的世界包圍盒高度在 0.5–3m。回傳 {ok, reason, meshCount, height}。 */
function validateGlbFigure(loaded) {
  if (!loaded || !loaded.group)
    return { ok: false, reason: "無 group", meshCount: 0, height: 0 };
  loaded.group.updateMatrixWorld(true);
  const box = new THREE.Box3();
  let meshCount = 0;
  const walk = node => {
    if (!node || node.visible === false) return;
    if (node.isMesh && node.geometry?.attributes?.position?.count > 0) {
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      if (mats.some(m => m && m.visible !== false)) {
        meshCount++;
        box.expandByObject(node);
      }
    }
    for (const child of node.children || []) walk(child);
  };
  walk(loaded.group);
  if (meshCount === 0)
    return { ok: false, reason: "無可見 mesh（空群組或全隱藏）", meshCount, height: 0 };
  const size = new THREE.Vector3();
  box.getSize(size);
  const height = size.y;
  if (!Number.isFinite(height) || !Number.isFinite(size.x) || !Number.isFinite(size.z))
    return { ok: false, reason: "包圍盒尺寸非有限值", meshCount, height: 0 };
  if (height < 0.5 || height > 3)
    return { ok: false, reason: `高度異常 ${height.toFixed(2)}m（應 0.5–3m）`,
             meshCount, height: +height.toFixed(3) };
  return { ok: true, reason: "ok", meshCount, height: +height.toFixed(3) };
}
async function loadPlayerGlb() {
  try {
    const { loadTownPlayer } = await import("../floor-001/town-player.js");
    const loaded = await loadTownPlayer();
    if (!loaded) { notice("共用玩家模型不可用，保留程序化身"); return "null"; }
    const v = validateGlbFigure(loaded);
    player.glbValidation = v;
    if (!v.ok) {
      notice(`共用玩家模型不合格（${v.reason}），保留程序化身`);
      return `invalid: ${v.reason}（保留程序化身）`;
    }
    if (player.avatar) scene.remove(player.avatar.group);
    player.glb = loaded;
    scene.add(loaded.group);
    return "ok";
  } catch (e) {
    notice("共用玩家模型載入失敗，保留程序化身：" + e.message);
    return "error: " + e.message;
  }
}

/* ---------- NPC：時程移動 ---------- */
const npcs = NPC_DEFS.map(def => {
  const fig = createNpcFigure(THREE, def);
  const start = LANDMARKS[def.route[0][0]];
  fig.group.position.set(start.x + 2.5, 0, start.z + 2.5);
  scene.add(fig.group);
  return {
    def, fig, pos: fig.group.position.clone(),
    routeIdx: 0, dwell: def.route[0][1] * 0.4, speed: 0, talking: false, yaw: 0,
    glb: null, glbState: "pending", glbVisible: false, phase: Math.random() * 6
  };
});
/* NPC 共用 GLB 的距離 LOD：模型每隻 15–22 萬三角形（manifest 實測），
   36m 內且為最近 2 名才顯示 GLB（同屏 NPC 三角形上限約 42 萬），
   其餘/遠處/低畫質回程序版。GLB 無骨骼無動畫（skins:0 / animations:0 已查證），
   移動以輕微起伏＋側傾補步態感；GLB 不投射即時陰影（保留貼地假陰影）。 */
const NPC_GLB_LOD_DIST = 36;
const NPC_GLB_MAX_VISIBLE = 2;
function updateNpcLod(npc, dt) {
  const d = Math.hypot(npc.pos.x - player.pos.x, npc.pos.z - player.pos.z);
  let nearer = 0;
  for (const other of npcs)
    if (other !== npc && other.glb &&
        Math.hypot(other.pos.x - player.pos.x, other.pos.z - player.pos.z) < d) nearer++;
  const useGlb = !!npc.glb && qualityLevel !== "low" &&
    d < NPC_GLB_LOD_DIST && nearer < NPC_GLB_MAX_VISIBLE;
  if (useGlb !== npc.glbVisible) {
    npc.glbVisible = useGlb;
    if (npc.glb) npc.glb.group.visible = useGlb;
    for (const part of npc.fig.bodyParts) part.visible = !useGlb;
    // 身分道具：米拉長槍/哈洛鑰匙圈保留；塞西帳本/圖克圍裙/凜筆記本
    // 在 GLB 模式隱藏（模型自帶商人包/工匠圍裙/游俠裝備，程序扁盒反而穿模）
    npc.fig.props.visible = !useGlb || npc.def.id === "mira" || npc.def.id === "harrow";
  }
  // 名牌距離淡出（52m 外不顯示、38–52m 漸淡；對話中恆全亮），遠景不糊成一片
  if (npc.fig.nameSprite) {
    const op = npc.talking ? 1 : Math.max(0, Math.min(1, (52 - d) / 14));
    npc.fig.nameSprite.material.opacity = op;
    npc.fig.nameSprite.visible = op > 0.02;
  }
  if (useGlb) {
    npc.phase += dt * (npc.speed > 0.05 ? npc.speed * 3.6 : 1.1);
    const moving = npc.speed > 0.05;
    npc.glb.group.position.y = groundHeightAt(npc.pos.x, npc.pos.z)
      + (moving ? Math.abs(Math.sin(npc.phase)) * 0.05 : 0);
    npc.glb.group.rotation.z = moving ? Math.sin(npc.phase) * 0.035 : Math.sin(npc.phase) * 0.008;
  }
}
const turnTowardAngle = (cur, target, maxStep) => {
  let d = target - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return cur + Math.max(-maxStep, Math.min(maxStep, d));
};
function updateNpcs(dt) {
  for (const npc of npcs) {
    let targetSpeed = 0;
    if (npc.talking) {
      // 對話：平滑轉向玩家（不瞬轉）
      npc.yaw = turnTowardAngle(npc.yaw,
        Math.atan2(player.pos.x - npc.pos.x, player.pos.z - npc.pos.z), dt * 3.2);
    } else if (npc.dwell > 0) {
      npc.dwell -= dt;
      resolveCollisions(npc.pos, npc.pos); // 起點/停留點若在碰撞體內先推出（不穿模站立）
      // 停留：面向當前地標（看告示板/櫃台/工坊），不再凍結在抵達方向
      const spot = LANDMARKS[npc.def.route[npc.routeIdx][0]];
      npc.yaw = turnTowardAngle(npc.yaw,
        Math.atan2(spot.x - npc.pos.x, spot.z - npc.pos.z), dt * 1.6);
    } else {
      const nextIdx = (npc.routeIdx + 1) % npc.def.route.length;
      const target = LANDMARKS[npc.def.route[nextIdx][0]];
      const tx = target.x + 2.5, tz = target.z + 2.5;
      const dx = tx - npc.pos.x, dz = tz - npc.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.5 || ((npc.stuckT || 0) > 2.5 && dist < 7)) {
        // 僅近距離卡住才視同抵達；遠距離卡住走側繞（見下），不誤判抵達
        npc.routeIdx = nextIdx;
        npc.dwell = npc.def.route[nextIdx][1];
        npc.stuckT = 0;
      } else {
        // 近目標減速抵達（不全速撞點瞬停）；玩家貼身擋路時停步讓路
        targetSpeed = dist < 2.4 ? Math.max(0.5, 1.45 * dist / 2.4) : 1.45;
        const pdx = player.pos.x - npc.pos.x, pdz = player.pos.z - npc.pos.z;
        const pd = Math.hypot(pdx, pdz);
        if (pd < 1.0) targetSpeed = 0;
        else if (pd < 2.2 && (pdx * dx + pdz * dz) / (pd * dist) > 0.4)
          targetSpeed *= 0.4;
        // 卡住側繞：沿目標方向的垂直向走 1.4 秒繞開牆角，左右交替
        if ((npc.stuckT || 0) > 1.2 && dist >= 7 && !(npc.detourT > 0)) {
          npc.detourT = 1.4;
          // 探測左右側繞哪邊不撞牆（probe 經碰撞解算後位移小者），不盲目交替
          const probe = side => {
            const q = { x: npc.pos.x - (dz / dist) * side * 1.6,
                        z: npc.pos.z + (dx / dist) * side * 1.6 };
            const ox = q.x, oz = q.z;
            resolveCollisions(q, q);
            return Math.hypot(q.x - ox, q.z - oz);
          };
          npc.detourSide = probe(1) <= probe(-1) ? 1 : -1;
          npc.stuckT = 0;
        }
        // 行進方向：朝目標＋避讓玩家/其他 NPC 的側向推力
        let mx = dx / dist, mz = dz / dist;
        if (npc.detourT > 0) {
          npc.detourT -= dt;
          const px = -mz * npc.detourSide, pz = mx * npc.detourSide;
          mx = px + mx * 0.25; mz = pz + mz * 0.25;
        }
        const avoid = (ox, oz, radius, strength) => {
          const ax = npc.pos.x - ox, az = npc.pos.z - oz;
          const ad = Math.hypot(ax, az);
          if (ad > 0.01 && ad < radius) {
            const f = (radius - ad) / radius * strength;
            mx += ax / ad * f; mz += az / ad * f;
          }
        };
        avoid(player.pos.x, player.pos.z, 2.0, 0.85);
        for (const other of npcs)
          if (other !== npc) avoid(other.pos.x, other.pos.z, 1.5, 0.6);
        const ml = Math.hypot(mx, mz) || 1;
        mx /= ml; mz /= ml;
        npc.yaw = turnTowardAngle(npc.yaw, Math.atan2(mx, mz), dt * 3.0);
        // 沿面朝方向移動（轉向未完成時自然走弧線，不橫移滑行）
        const prevX = npc.pos.x, prevZ = npc.pos.z;
        const step = npc.speed * dt;
        npc.pos.x += Math.sin(npc.yaw) * step;
        npc.pos.z += Math.cos(npc.yaw) * step;
        // NPC 與玩家共用碰撞（原直線移動會穿建築/攤位）；目標在碰撞體內時
        // 被擋在邊緣，卡住逾時視同抵達（stuckT），不無限推牆
        resolveCollisions(npc.pos, { x: prevX, z: prevZ });
        const moved = Math.hypot(npc.pos.x - prevX, npc.pos.z - prevZ);
        npc.stuckT = targetSpeed > 0.2 && moved < npc.speed * dt * 0.3
          ? (npc.stuckT || 0) + dt : 0;
      }
    }
    // 速度加減速平滑（起步/停步/讓路皆漸變，步態擺幅隨之）
    npc.speed += (targetSpeed - npc.speed) * Math.min(1, dt * 3.2);
    if (npc.speed < 0.02 && targetSpeed === 0) npc.speed = 0;
    npc.pos.y = groundHeightAt(npc.pos.x, npc.pos.z); // 鎮內恆 0，公式與玩家一致
    npc.fig.group.position.copy(npc.pos);
    npc.fig.group.rotation.y = npc.yaw;
    npc.fig.update(dt, npc.speed, { talking: npc.talking });
    updateNpcLod(npc, dt);
  }
}

/* ---------- NPC 共用模型熱替換（全服擴充模型庫，延遲逐隻載入） ----------
   路徑依 docs/shared/models/manifest.json：../../shared/models/<分類>/<檔名>，
   以 ../floor-001/glb-rig-loader.js 的 getSmartGltfLoader()（Meshopt 已接好）載入。
   注意 loadSmartGlb 只載 floor-001/models/ 內建模並受其 manifest 開關控管，
   不適用 shared/models，故直接用 loader＋自行尺度校正/貼地。
   五隻合計約 12.7MB：進鎮後逐隻循序載入（不平行搶頻寬），
   明確選「流暢」低畫質時整批跳過、保留程序版；失敗保留程序版並明示。 */
const npcModelStatus = {};
let _sharedLoaderPromise = null;
function sharedModelLoader() {
  if (!_sharedLoaderPromise)
    _sharedLoaderPromise = import("../floor-001/glb-rig-loader.js")
      .then(m => m.getSmartGltfLoader());
  return _sharedLoaderPromise;
}
async function loadSharedModel(relPath, targetHeight, castShadow = true) {
  const loader = await sharedModelLoader();
  const gltf = await loader.loadAsync("../../shared/models/" + relPath);
  const model = gltf.scene;
  let tris = 0;
  model.traverse(n => {
    if (n.isMesh) {
      n.castShadow = castShadow; n.receiveShadow = true;
      const geo = n.geometry;
      tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
      const mats = Array.isArray(n.material) ? n.material : [n.material];
      for (const m of mats) if (m && m.map) m.map.colorSpace = THREE.SRGBColorSpace;
    }
  });
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3(), center = new THREE.Vector3();
  box.getSize(size); box.getCenter(center);
  // 空場景/無可見 mesh 時 tris=0 且包圍盒為空（size 非有限或高度 0），
  // 若照常縮放掛載，LOD 會隱藏程序身體、NPC 整隻消失——在此擋下走失敗保留程序版
  const rawCheck = validateGlbFigure({ group: model });
  if (rawCheck.meshCount === 0 || !Number.isFinite(size.y) || size.y <= 0)
    throw new Error(`模型不合格（${rawCheck.reason}）`);
  const s = targetHeight / Math.max(0.001, size.y);
  model.scale.setScalar(s);
  model.position.set(-center.x * s, -box.min.y * s, -center.z * s);
  const group = new THREE.Group();
  group.add(model);
  return { group, tris: Math.round(tris), animations: gltf.animations || [], size: { x: size.x * s, y: size.y * s, z: size.z * s } };
}
async function loadNpcGlbs() {
  // 只有使用者明確選「流暢」才跳過下載；auto 自動降檔不跳過（LOD 會隱藏，升回即顯示）
  if (qualityMode === "low") {
    for (const npc of npcs) { npc.glbState = "skipped-low"; npcModelStatus[npc.def.id] = "skipped（流暢畫質保留程序版）"; }
    notice("流暢畫質：跳過 NPC 共用模型（約 10.1MB），保留程序版 NPC");
    return npcModelStatus;
  }
  for (const npc of npcs) {
    if (!npc.def.model) { npc.glbState = "procedural"; npcModelStatus[npc.def.id] = "程序版（無合適共用模型）"; continue; }
    const { file, height, label } = npc.def.model;
    try {
      const loaded = await loadSharedModel(file, height, false); // 貼地假陰影已足夠，省陰影 pass 三角形
      const v = validateGlbFigure(loaded);
      if (!v.ok) {
        npc.glbState = "invalid";
        npcModelStatus[npc.def.id] = `不合格（${v.reason}，保留程序版）`;
        continue;
      }
      loaded.group.visible = false; // LOD 下一幀決定顯示
      npc.fig.group.add(loaded.group);
      npc.glb = loaded;
      npc.glbState = "ok";
      npcModelStatus[npc.def.id] = `ok ${file}（${label}，${loaded.tris} tris）`;
    } catch (e) {
      npc.glbState = "error";
      npcModelStatus[npc.def.id] = "失敗（保留程序版）：" + e.message;
    }
  }
  const ok = npcs.filter(n => n.glbState === "ok").length;
  const want = npcs.filter(n => n.def.model).length;
  notice(`NPC 共用模型載入 ${ok}/${want} 名` + (ok < want ? "，其餘保留程序版" : ""));
  renderer.shadowMap.needsUpdate = true;
  return npcModelStatus;
}

/* ---------- 輸入：鍵盤 / 拖曳視角 / 觸控搖桿 ---------- */
const keys = {};
let camYaw = Math.PI, camPitch = 0.34, camDist = 9.5;
let dragging = false, lastPX = 0, lastPY = 0;
// 多點觸控分流：視角拖曳只認 canvas 上按下的那根 pointerId，
// 搖桿/按鈕的觸點事件冒泡到 window 時一律忽略（真機「邊走邊滑視角亂跳」根因）
let camPointerId = null;
let camDownX = 0, camDownY = 0, camDownT = 0, camDownMouse = false;
const MOVE_FEEDBACK = { KeyW: ["W", "前進"], KeyA: ["A", "左移"], KeyS: ["S", "後退"],
  KeyD: ["D", "右移"], ArrowUp: ["↑", "前進"], ArrowDown: ["↓", "後退"],
  ArrowLeft: ["←", "左移"], ArrowRight: ["→", "右移"],
  ShiftLeft: ["Shift", "疾跑"], ShiftRight: ["Shift", "疾跑"] };
addEventListener("keydown", e => {
  keys[e.code] = true;
  if (!started || e.repeat) {
    if (e.code === "Space" && started) e.preventDefault();
    return;
  }
  // S4: 移動/疾跑按下即回饋（面板開啟時明示輸入被面板擋下，而非無反應）
  if (MOVE_FEEDBACK[e.code]) {
    const [k, label] = MOVE_FEEDBACK[e.code];
    keyFeedback(k, document.querySelector(".panel.open, .overlay-panel.open")
      ? `${label}（面板開啟中，先關閉面板）` : label);
  }
  if (e.code === "KeyE") interact();
  if (e.code === "KeyF" || e.code === "KeyJ") { attack(); keyFeedback("F", "攻擊"); }
  if (e.code === "Space") {
    e.preventDefault();
    const ok = jump();
    keyFeedback("空白", ok ? "跳躍" : (player.grounded ? "跳躍（面板開啟中）" : "跳躍（空中）"));
  }
  if (e.code === "KeyQ") { if (inCave) { blowWhistle(); keyFeedback("Q", "驅獸哨"); } else { equipWeapon(weaponIdx + 1); keyFeedback("Q", "切換武器"); } }
  if (e.code === "KeyR") { blowWhistle(); keyFeedback("R", "驅獸哨"); }
  if (e.code === "KeyM") { toggleMap(); keyFeedback("M", "地圖"); }
  if (e.code === "KeyB") { // 背包：系統選單背包頁（觸控由選單分頁開啟）
    if ($("menu-panel").classList.contains("open") && menuTab === "bag") closePanels();
    else openMenu("bag");
    keyFeedback("B", "背包");
  }
  if (e.code === "Escape") {
    if (document.querySelector(".panel.open, .overlay-panel.open")) closePanels();
    else openMenu();
    keyFeedback("Esc", "選單");
  }
  if ($("menu-panel").classList.contains("open") &&
      (e.code === "ArrowDown" || e.code === "ArrowUp")) {
    e.preventDefault();
    const i = MENU_TABS.indexOf(menuTab);
    const d = e.code === "ArrowDown" ? 1 : -1;
    showMenuTab(MENU_TABS[(i + d + MENU_TABS.length) % MENU_TABS.length]);
  }
});
addEventListener("keyup", e => { keys[e.code] = false; });
// M12: 失焦/切背景時 keyup/pointerup 可能遺失，清掉殘留輸入避免人物自走/視角卡拖
let resetJoyState = () => {};
function resetInputState() {
  for (const k of Object.keys(keys)) keys[k] = false;
  dragging = false; camPointerId = null; camDownMouse = false;
  resetJoyState();
}
addEventListener("blur", resetInputState);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") resetInputState();
});
canvas.addEventListener("pointerdown", e => {
  if (camPointerId !== null) return; // 已有視角觸點，後按的指頭不搶
  camPointerId = e.pointerId; dragging = true;
  lastPX = e.clientX; lastPY = e.clientY;
  camDownX = e.clientX; camDownY = e.clientY; camDownT = performance.now();
  camDownMouse = e.pointerType === "mouse" && e.button === 0;
  try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
});
function endCamDrag(e) {
  if (e.pointerId !== camPointerId) return;
  camPointerId = null; dragging = false;
  // 桌機滑鼠左鍵：點擊（位移<6px、<400ms）揮劍，拖曳轉視角不誤觸；
  // attack() 內含 started/面板開啟檢查，觸控不走此路（有攻擊按鈕）
  if (camDownMouse && e.type === "pointerup" &&
      Math.hypot(e.clientX - camDownX, e.clientY - camDownY) < 6 &&
      performance.now() - camDownT < 400) attack();
  camDownMouse = false;
}
addEventListener("pointerup", endCamDrag);
addEventListener("pointercancel", endCamDrag);
addEventListener("pointermove", e => {
  if (!dragging || e.pointerId !== camPointerId) return;
  // 增量限幅：單幀位移異常（觸點跳變）不讓視角瞬移
  const dx = Math.max(-60, Math.min(60, e.clientX - lastPX));
  const dy = Math.max(-60, Math.min(60, e.clientY - lastPY));
  camYaw -= dx * 0.0052;
  // pitch 下限 -0.55：可仰望天空/上層樓板（鏡頭高度另有地板夾擠，不穿地不翻轉）
  camPitch = Math.max(-0.55, Math.min(1.15, camPitch + dy * 0.004));
  lastPX = e.clientX; lastPY = e.clientY;
});
canvas.addEventListener("wheel", e => {
  camDist = Math.max(4.5, Math.min(17, camDist + Math.sign(e.deltaY) * 1.1));
}, { passive: true });
const joy = { x: 0, y: 0, active: false };
{
  const el = $("joystick"), knob = $("joystick-knob");
  const setKnob = (dx, dy) => { knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`; };
  let joyPointerId = null;
  el.addEventListener("pointerdown", e => {
    if (joyPointerId !== null) return;
    joyPointerId = e.pointerId; joy.active = true;
    try { el.setPointerCapture(e.pointerId); } catch (_) {}
    move(e);
  });
  el.addEventListener("pointermove", e => { if (joy.active && e.pointerId === joyPointerId) move(e); });
  const endJoy = e => {
    if (e.pointerId !== joyPointerId) return;
    joyPointerId = null; joy.active = false; joy.x = joy.y = 0; setKnob(0, 0);
  };
  el.addEventListener("pointerup", endJoy);
  el.addEventListener("pointercancel", endJoy);
  resetJoyState = () => { joyPointerId = null; joy.active = false; joy.x = joy.y = 0; setKnob(0, 0); };
  function move(e) {
    const r = el.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy), max = r.width / 2 - 8;
    if (len > max) { dx *= max / len; dy *= max / len; }
    joy.x = dx / max; joy.y = dy / max;
    setKnob(dx, dy);
  }
}

/* ---------- 碰撞（圓形＋建築矩形＋城牆環） ---------- */
function resolveCollisions(pos, prev) {
  if (boss && Math.hypot(pos.x - CAVE.x, pos.z - CAVE.z) < 45) { boss.resolvePlayer(pos); return; }
  for (const c of town.colliders) {
    const dx = pos.x - c.x, dz = pos.z - c.z;
    const d = Math.hypot(dx, dz), min = c.r + 0.45;
    if (d > 0.001 && d < min) {
      pos.x = c.x + dx / d * min;
      pos.z = c.z + dz / d * min;
    }
  }
  // 建築矩形：距離粗分（>18m 跳過）→ 轉 local 夾擠推出（玩家半徑 0.45）
  for (const b of town.boxColliders) {
    const dx = pos.x - b.x, dz = pos.z - b.z;
    if (dx * dx + dz * dz > 324) continue;
    const cos = Math.cos(b.ry), sin = Math.sin(b.ry);
    const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
    const px = b.hw + 0.45 - Math.abs(lx), pz = b.hd + 0.45 - Math.abs(lz);
    if (px > 0 && pz > 0) {
      let nlx = lx, nlz = lz;
      if (px < pz) nlx = Math.sign(lx || 1) * (b.hw + 0.45);
      else nlz = Math.sign(lz || 1) * (b.hd + 0.45);
      pos.x = b.x + nlx * cos + nlz * sin;
      pos.z = b.z - nlx * sin + nlz * cos;
    }
  }
  // 城牆環：牆帶 r∈[168.6,173.4] 不可穿越，僅三城門洞（角寬 ±0.046 rad≈±7.9m，淨寬 9.5m）可出入；
  // 依前一幀位置判定在牆內/外，推回原側（不會卡死在牆帶內）
  {
    const r = Math.hypot(pos.x, pos.z);
    if (r > FENCE_R - 2.4 && r < FENCE_R + 2.4 && r > 0.001) {
      const ang = Math.atan2(pos.z, pos.x);
      const inGate = CITY_GATES.some(g => {
        let d = Math.abs(ang - g.ang); if (d > Math.PI) d = Math.PI * 2 - d;
        return d < 0.046; // 門洞淨寬 9.5m 對應角寬
      });
      if (!inGate) {
        const prevR = prev ? Math.hypot(prev.x, prev.z) : r;
        const target = prevR < FENCE_R ? FENCE_R - 2.45 : FENCE_R + 2.45;
        pos.x *= target / r; pos.z *= target / r;
      }
    }
  }
  // 活動範圍 clamp（鎮＋五獵區 r185–340，第二期）
  const r = Math.hypot(pos.x, pos.z);
  const maxR = 348;
  if (r > maxR) { pos.x *= maxR / r; pos.z *= maxR / r; }
}

/* ---------- 遊戲狀態 / 主線第一幕 ---------- */
const flags = {};
let objectiveStage = 0;
const PLAYER_MAX_HP = 18450;
let playerHp = PLAYER_MAX_HP;
let _hpShown = -1; // M1: HP 整數未變不碰 DOM（回復每幀呼叫）
function setPlayerHp(v) {
  playerHp = Math.max(0, Math.min(PLAYER_MAX_HP, Number.isFinite(v) ? v : playerHp));
  const shown = Math.ceil(playerHp);
  if (shown !== _hpShown) {
    _hpShown = shown;
    const pct = playerHp / PLAYER_MAX_HP * 100;
    $("hp-bar").style.width = pct + "%";
    $("hp-bar").classList.toggle("low", pct < 30); // UI: 低血量變色警示
    $("hp-progress")?.setAttribute("aria-valuenow", shown);
    const num = $("hp-num-text");
    if (num) num.textContent = `HP ${shown} / ${PLAYER_MAX_HP}`;
  }
  return playerHp;
}
function setObjective(text) { $("objective-text").textContent = text; }

/* ---------- 本地存檔（localStorage 單槽，save.js） ----------
   只保留最新一筆，本層 key 總量上限 64KB（超限先清舊暫存＋壓縮，仍超限拒存）。
   啟動清理本層遺留暫存/舊版 key（只清 sao-floor034- 前綴非主存檔者，絕不刪主進度）；
   主存檔不自動刪除，超過 30 天選單提示久未遊玩。進場自動讀檔；壞檔/版本不符
   不崩潰、不自動覆寫，選單設定頁可刪檔重置或手動覆寫。
   ?save=off 可停用（驗證 harness 用，不影響一般遊玩；停用時完全不碰 localStorage）。 */
const SAVE_DISABLED = params.get("save") === "off";
const SAVE_DEFAULTS = {
  player: { x: 0, z: 14, yaw: Math.PI, camYaw: Math.PI, hp: PLAYER_MAX_HP, maxHp: PLAYER_MAX_HP },
  inventory: { col: 0 }, // 新玩家跟共用預設：Col 0、無起始素材（層主定案）
  ecology: { pop: { A: 62, B: 68, C: 44, D: 55, E: 71 },
             kills: { A: 85, B: 90, C: 80, D: 80, E: 0 } }
};
const saveStorage = (() => { try { return window.localStorage; } catch (_) { return null; } })();
// 啟動清理：只刪本層舊備份/暫存/舊版 key，主存檔與其他前綴一律不碰
const saveBootCleanup = !SAVE_DISABLED && saveStorage
  ? cleanupLegacyKeys(saveStorage) : { removed: [], freedBytes: 0 };
const oldSaveInfo = SAVE_DISABLED || !saveStorage
  ? { state: SAVE_DISABLED ? "disabled" : "unavailable", reason: SAVE_DISABLED ? "存檔已停用（?save=off）" : "localStorage 不可用" }
  : readSave(saveStorage, SAVE_DEFAULTS); // 舊本地存檔：只讀供 once 遷移，之後保留備份不寫
let saveInfo = { state: SAVE_DISABLED ? "disabled" : "loading",
  reason: SAVE_DISABLED ? "存檔已停用（?save=off）" : "共用存檔載入中…" };
let pendingForgeData = null;
let sharedSave = null, sharedBaseline = null, sharedReplaced = false, sharedReady = null;
// 存檔操作佇列：基準（sharedBaseline）讀取→patch→更新必須序列化，否則手動與
// 自動存檔重疊時兩次拿到同一基準、差額各算一次（Cardinal-git 於 #1191 指出）。
let saveQueue = Promise.resolve();
function enqueueSaveOp(fn) {
  const run = saveQueue.then(fn, fn);
  saveQueue = run.then(() => {}, () => {});
  return run;
}
let emptyForgeData = null;
let saveLoadedAtBoot = false;
let autosaveTimer = 0;
let autosavePausedAfterDelete = false; // 刪檔後間隔/離開不立刻重建，關鍵事件或手動存才恢復

/* ---------- 對話 ---------- */
let talkingNpc = null;
function openDialog(npc) {
  talkingNpc = npc; npc.talking = true;
  npc.fig.group.rotation.y = Math.atan2(player.pos.x - npc.pos.x, player.pos.z - npc.pos.z);
  $("dialog-name").textContent = npc.def.name;
  $("dialog-role").textContent = npc.def.role + "・第 34 層";
  $("dialog-line").textContent = npc.def.greet;
  renderChoices(npc);
  openPanel("dialog-panel");
}
function renderChoices(npc) {
  const wrap = $("dialog-choices");
  wrap.innerHTML = "";
  if (npc.def.id === "rin" && (flags.flag_f034_cub_saved || flags.flag_f034_cub_left)) {
    const b = document.createElement("button");
    b.type = "button";
    if (flags.flag_f034_cub_saved && !flags.flag_f034_cub_reported) {
      b.textContent = "支線《幼獸》：把救下的幼獸交給凜";
      b.onclick = () => {
        flags.flag_f034_cub_reported = true;
        if (field) field.setCubState("shelter");
        $("dialog-line").textContent =
          "（凜蹲下檢查傷腿，動作很輕）固定得不錯，止血也對。……你沒有抱著牠跑，也沒有把牠當獵獲登記。\n" +
          "收容棚裡養好就野放，不建立夥伴關係——這是規矩。但你的名字，我記在紀錄的第一頁了。遷徙情報，以後你問，我答。";
        toast("支線《幼獸》完成：幼獸交由凜收容（flag_f034_cub_saved）");
        scheduleSave("幼獸交凜");
        if (!sfxBank.play("quest", { gain: 0.55 })) sfx(784, 1175, 0.22, 0.04);
        setObjective("幼獸已交由凜收容。繼續調查 C 區帳目異常，或到獵區狩獵累積獵照聲望。");
        renderChoices(npc);
      };
    } else if (flags.flag_f034_cub_reported) {
      b.textContent = "支線《幼獸》：幼獸的傷勢";
      b.onclick = () => { $("dialog-line").textContent =
        "傷腿在癒合，胃口很好。再過些日子就野放回 C 區溪谷——牠屬於獸道，不屬於任何人。你做得對。"; };
    } else {
      b.textContent = "支線《幼獸》：溪谷那隻幼獸";
      b.onclick = () => { $("dialog-line").textContent =
        "（凜停下筆）你遇見牠了，然後走開。……獸道自己決定，說得輕巧。\n" +
        "我不怪你——獵場的規矩本來就殘酷。但情報這種東西，我只給證明過自己的人。這次，你還沒證明。"; };
    }
    wrap.appendChild(b);
  }
  for (const topic of npc.def.topics) {
    if (topic.needFlag && !flags[topic.needFlag]) continue;
    const b = document.createElement("button");
    b.type = "button"; b.textContent = topic.label;
    b.onclick = () => {
      if (topic.quest) questLicense(npc);
      else $("dialog-line").textContent = topic.lines;
    };
    wrap.appendChild(b);
  }
  const close = document.createElement("button");
  close.type = "button"; close.className = "ghost"; close.textContent = "離開";
  close.onclick = closePanels;
  wrap.appendChild(close);
}
function questLicense(npc) {
  if (flags.flag_f034_hunting_license_issued) {
    $("dialog-line").textContent = "獵照印記在你身上，驅獸哨也發了。記住：獵照寫的是你在哪一區、用什么獵權獵的——系統在擊殺當下就寫死，秤重所改得了類別，改不了痕跡。\nC 區那個箭頭……有空去聽聽米拉怎麼說。";
    return;
  }
  $("dialog-line").textContent =
    "好。規則三條：一，獵照印記在擊殺當下由系統寫入獵區與獵權類別，走私品全塔標記，NPC 拒收；二，A 到 D 區獵權每週競標，散人 20% 配額抽籤，試獵照每日 300 Col 上下；三，E 區禁獵，自衛擊殺無經驗無掉落。\n這是驅獸哨，每人一支、不可交易。吹哨引怪有冷卻，獸群會適應哨音——省著用。\n最後選你的路：加入公會獵團、買試獵照，還是走散人聲望路線？";
  const wrap = $("dialog-choices");
  wrap.innerHTML = "";
  for (const [label, reply] of [
    ["加入公會獵團", "攻略團和守望會都在招人。記住防壟斷條款——單一公會最多兩區，誰想全包，競標所第一個不答應。"],
    ["買試獵照", "300 Col，今日 C 區指數低，試獵照限售。合法狩獵的憑證，別拿去洗白——秤重所的帳，我遲早會查。"],
    ["走散人聲望路線", "散人配額抽籤在競標所登記。聲望靠守鎮、休獵提案與合法獵獲累積，急不得。"]
  ]) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label;
    b.onclick = () => {
      flags.flag_f034_hunting_license_issued = true;
      objectiveStage = 1;
      setObjective("已領獵照與驅獸哨。到告示板結算一次生態，或去聽聽米拉、塞西、圖克、凜的說法（C 區帳目異常）。");
      $("dialog-line").textContent = reply + "\n\n獵照核發完成。數字不會說謊——但你替我留意，寫數字的人。";
      toast("取得：獵照（flag_f034_hunting_license_issued）＋驅獸哨");
      scheduleSave("領獵照");
      renderChoices(npc);
    };
    wrap.appendChild(b);
  }
}
function openCubDialog() {
  $("dialog-name").textContent = "幼獸・荒原巨狼幼崽";
  $("dialog-role").textContent = "支線《幼獸》・C 區溪谷";
  const wrap = $("dialog-choices");
  wrap.innerHTML = "";
  const mkBtn = (label, fn, ghost = false) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label;
    if (ghost) b.className = "ghost";
    b.onclick = fn; wrap.appendChild(b); return b;
  };
  if (flags.flag_f034_cub_saved) {
    $("dialog-line").textContent = "幼獸的傷腿已固定，正跛著腳跟在你身邊，偶爾抬頭看你。把牠帶回鎮上交給生態紀錄員凜・錄。";
    mkBtn("離開", closePanels, true);
  } else if (flags.flag_f034_cub_left) {
    $("dialog-line").textContent = "幼獸還蜷在溪邊的蘆葦下，傷腿腫著，眼睛半閉。你已經做過選擇了——獸道自己決定。";
    mkBtn("離開", closePanels, true);
  } else {
    $("dialog-line").textContent =
      "溪邊蘆葦下蜷著一隻荒原巨狼幼崽，後腿被獸夾夾傷，血跡未乾。母獸的足跡往上游去了，沒有回來。\n" +
      "凜說過：先固定、止血，不要抱著跑。處置抉擇會決定她信不信你。";
    mkBtn("固定傷腿、餵水，帶牠回鎮（救）", () => {
      flags.flag_f034_cub_saved = true;
      delete flags.flag_f034_cub_left;
      if (field) field.setCubState("follow");
      $("dialog-line").textContent =
        "你用布條固定傷腿、餵了溪水。幼獸掙扎了一下，隨即安靜下來，跛著腳跟上你的步伐。\n" +
        "把牠帶回哨站鎮，交給生態紀錄員凜・錄（紀錄所/告示板附近）。";
      wrap.innerHTML = ""; mkBtn("出發回鎮", closePanels, true);
      toast("支線《幼獸》：救下幼獸（flag_f034_cub_saved），帶回給凜");
      scheduleSave("救幼獸");
      if (!sfxBank.play("quest", { gain: 0.55 })) sfx(659, 988, 0.2, 0.04);
      setObjective("支線《幼獸》：把救下的幼獸帶回哨站鎮，交給凜・錄。");
    });
    mkBtn("留下，讓獸道自己決定（不救）", () => {
      flags.flag_f034_cub_left = true;
      if (field) field.setCubState("left");
      $("dialog-line").textContent =
        "你退開一步。幼獸望著你，發出一聲很輕的嗚咽，然後把頭埋回蘆葦裡。\n" +
        "獵場的規矩本來就殘酷——但凜若知道，會怎麼想？";
      wrap.innerHTML = ""; mkBtn("離開溪谷", closePanels, true);
      toast("支線《幼獸》：留下幼獸（flag_f034_cub_left）");
      scheduleSave("留下幼獸");
      setObjective("你把幼獸留在了 C 區溪谷。凜・錄或許會想知道這件事。");
    });
    mkBtn("先離開", closePanels, true);
  }
  openPanel("dialog-panel");
}
/* UI 面板統一開關：遮罩淡入淡出、關閉動畫（.closing 不帶 .open，狀態判定即時）、
   焦點移入面板並於關閉後還原、aria-hidden 同步。openPanel 內部先關其他面板（不播關閉動畫）。 */
const PANEL_IDS = ["dialog-panel", "board-panel", "teleport-panel", "forge-panel", "map-panel", "menu-panel"];
let _panelReturnFocus = null;
function _syncScrim() {
  // S4（issue #143）：全螢幕 overlay（選單/地圖）開啟時淡出周邊 HUD，
  // 不再壓住獸王路線/安全區/小地圖邊緣；關閉即恢復
  document.body.classList.toggle("overlay-open",
    ["menu-panel", "map-panel"].some(id => $(id).classList.contains("open")));
  const scrim = $("panel-scrim"); if (!scrim) return;
  const anyOpen = PANEL_IDS.some(id => $(id).classList.contains("open"));
  if (anyOpen) { scrim.hidden = false; requestAnimationFrame(() => scrim.classList.add("show")); }
  else { scrim.classList.remove("show"); setTimeout(() => { if (!PANEL_IDS.some(id => $(id).classList.contains("open"))) scrim.hidden = true; }, 180); }
}
function openPanel(id) {
  const el = $(id); if (!el) return;
  const ae = document.activeElement;
  if (ae && ae !== document.body && ae !== canvas && !el.contains(ae)) _panelReturnFocus = ae;
  closePanels({ animate: false, keepTalking: id === "dialog-panel", keepFocus: true });
  clearTimeout(el._closeTimer); el.classList.remove("closing");
  el.classList.add("open"); el.removeAttribute("aria-hidden");
  _syncScrim();
  const target = el.querySelector(".close-x") || el.querySelector("button");
  if (target) target.focus({ preventScroll: true });
}
function closePanels(opts) {
  const o = (opts && typeof opts === "object" && !opts.type) ? opts : {};
  const animate = o.animate !== false;
  let hadOpen = false, focusInside = false;
  for (const id of PANEL_IDS) {
    const el = $(id);
    if (el.contains(document.activeElement)) focusInside = true;
    if (!el.classList.contains("open")) continue;
    hadOpen = true;
    el.classList.remove("open"); el.setAttribute("aria-hidden", "true");
    if (animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.classList.add("closing");
      clearTimeout(el._closeTimer);
      el._closeTimer = setTimeout(() => el.classList.remove("closing"), 170);
    } else el.classList.remove("closing");
  }
  clearInterval(mapTimer);
  if (!o.keepTalking && talkingNpc) { talkingNpc.talking = false; talkingNpc = null; }
  _syncScrim();
  if (hadOpen && focusInside && !o.keepFocus && _panelReturnFocus?.isConnected)
    _panelReturnFocus.focus({ preventScroll: true });
}
document.querySelectorAll("[data-close]").forEach(b => b.onclick = () => closePanels());
$("panel-scrim")?.addEventListener("click", () => closePanels());
for (const id of PANEL_IDS) $(id).setAttribute("aria-hidden", "true");

/* ---------- 告示板面板（與 3D 板面、遠景色帶連動） ---------- */
const boardCards = {};
function buildBoardPanel() {
  const wrap = $("board-zones");
  for (const z of ZONE_DEFS) {
    const card = document.createElement("section");
    card.className = "zone";
    card.innerHTML =
      `<h3>${z.name}</h3><div class="meta">${z.compass}・${z.level}・${z.holder}</div>` +
      `<div><span class="popnum"></span><span class="band"></span></div>` +
      `<div class="bar"><i></i></div>` +
      (z.noHunting
        ? `<div class="note">禁獵緩衝帶：獵壓鎖定 0。指數繁盛是獸王的屏障。</div>`
        : `<label><span>獵壓（加權隻／日）</span><b class="killval"></b></label>
           <input type="range" min="0" max="400" step="5" aria-label="${z.name} 獵壓">
           <label class="restrow"><input type="checkbox">休獵（回復 ×2、獵壓歸零、不遷徙流出）</label>`);
    wrap.appendChild(card);
    const slider = card.querySelector("input[type=range]");
    const restBox = card.querySelector("input[type=checkbox]");
    boardCards[z.id] = { popnum: card.querySelector(".popnum"), band: card.querySelector(".band"),
      fill: card.querySelector(".bar i"), killval: card.querySelector(".killval"), slider, restBox };
    if (slider) slider.addEventListener("input", () => { ecology.kills[z.id] = Number(slider.value); syncEcologyUI(); scheduleSave("獵壓調整"); });
    if (restBox) restBox.addEventListener("change", () => { ecology.rest[z.id] = restBox.checked; syncEcologyUI(); scheduleSave("休獵調整"); });
  }
}
function syncEcologyUI() {
  $("board-day").textContent = ecology.day;
  for (const z of ZONE_DEFS) {
    const c = boardCards[z.id], pop = ecology.pop[z.id], band = bandOf(pop);
    c.popnum.textContent = pop.toFixed(1);
    c.band.textContent = band.label;
    c.band.style.color = band.color;
    c.fill.style.width = pop + "%";
    c.fill.style.background = band.color;
    if (c.slider) {
      c.slider.value = ecology.kills[z.id];
      c.slider.disabled = ecology.rest[z.id];
      c.killval.textContent = ecology.rest[z.id] ? "休獵中" : ecology.kills[z.id] + " 加權隻";
    }
    if (c.restBox) {
      c.restBox.checked = ecology.rest[z.id];
      const eligible = pop < 40 && !ZONE_DEFS.some(o => o.id !== z.id && ecology.rest[o.id]);
      c.restBox.disabled = !ecology.rest[z.id] && !eligible;
    }
  }
  const route = bossRoute(ecology.pop, ecology.rest);
  const routeEl = $("route");
  routeEl.textContent = route.label;
  routeEl.className = route.key;
  town.drawBoard(ecology);
  town.setZoneBands(ecology);
  if (field) field.syncEcology(); // 魔物數量/區色調隨生態指數
}
function settle(days) {
  const lines = [];
  for (let i = 0; i < days; i++) {
    const prev = { ...ecology.pop };
    const result = settleDay(ecology.pop, ecology.kills, ecology.rest);
    ecology.pop = result.pop;
    ecology.day += 1;
    const notes = describeSettle(result, prev, ecology.pop);
    lines.push(`第 ${ecology.day} 天：` + ZONE_DEFS.map(z => `${z.id} ${ecology.pop[z.id].toFixed(1)}`).join("・") +
      (notes.length ? "<br>" + notes.join("<br>") : ""));
    if (field) field.onSettle(result); // 遷徙粒子沿獸道＋崩落獸群衝牆
    if (result.collapsed.length) toast("⚠ 崩落警示：" + result.collapsed.join("、") + " 區跌破 20", 5200);
  }
  $("board-log").innerHTML = lines.join("<br>");
  syncEcologyUI();
  scheduleSave("生態結算");
}
$("settle1").onclick = () => settle(1);
$("settle7").onclick = () => settle(7);
$("board-reset").onclick = () => {
  Object.assign(ecology, createEcologyState());
  if (field) field.reset();
  $("board-log").textContent = "告示板已擦掉重寫，回到初始指數（A62・B68・C44・D55・E71）。把 C 區獵壓拉到 300，約第 6 天崩落。";
  syncEcologyUI();
  scheduleSave("告示板重置");
};
$("board-btn").onclick = () => openPanel("board-panel");
buildBoardPanel();
syncEcologyUI();

/* ---------- 互動偵測（S4：候選帶距離/範圍，範圍外給「還差幾 m」提示） ---------- */
function interactCandidates() {
  const list = [];
  for (const npc of npcs)
    list.push({ kind: "npc", npc, label: `與 ${npc.def.name} 對話`, short: npc.def.name,
      dist: Math.hypot(npc.pos.x - player.pos.x, npc.pos.z - player.pos.z), range: 4.2, bias: 0 });
  list.push({ kind: "board", label: "查看獵場告示板", short: "獵場告示板",
    dist: Math.hypot(LANDMARKS.board.x - player.pos.x, LANDMARKS.board.z - player.pos.z),
    range: 5.2, bias: 1 });
  list.push({ kind: "teleport", label: "開啟傳送選單", short: "轉移門",
    dist: Math.hypot(player.pos.x, player.pos.z), range: 8.5, bias: 2 });
  // 鍛造判定以工坊正面全寬為準（2026-12-26 層主實玩：原以建築中心距 range 9，
  // 可見工坊 GLB 偏移中心 8.9m，正面中/右超距無法訂做、只有左側可以）。
  // 距離＝玩家到正面牆線段（寬 11、進深 9，正面朝鎮心）的最短距離，
  // 正面左/中/右貼牆皆約 1m；range 5 涵蓋門前場院站位。
  const ws = LANDMARKS.workshop, wsLen = Math.hypot(ws.x, ws.z);
  const wfx = -ws.x / wsLen, wfz = -ws.z / wsLen; // 正面朝鎮心
  const wcx = ws.x + wfx * 4.5, wcz = ws.z + wfz * 4.5; // 正面牆中心
  const wsx = -wfz, wsz = wfx; // 牆面切線方向
  const wLat = Math.max(-5.5, Math.min(5.5,
    (player.pos.x - wcx) * wsx + (player.pos.z - wcz) * wsz));
  list.push({ kind: "forge", label: "圖克工坊・皮革防具訂製", short: "圖克工坊",
    dist: Math.hypot(player.pos.x - (wcx + wsx * wLat), player.pos.z - (wcz + wsz * wLat)),
    range: 5, bias: 2 });
  if (!inCave)
    list.push({ kind: "lair", label: "進入獸王巢穴（裂蹄加爾姆）", short: "獸王巢穴岩門",
      dist: Math.hypot(LAIR_GATE.x - player.pos.x, LAIR_GATE.z - player.pos.z), range: 6, bias: 2 });
  if (inCave && boss && boss.cleared)
    list.push({ kind: "cave-exit", label: "經轉移門離開巢穴", short: "通關轉移門",
      dist: Math.hypot(CAVE.x - player.pos.x, CAVE.z + CAVE.r - 1.6 - player.pos.z), range: 6, bias: 2 });
  if (field && field.cub.state !== "shelter")
    list.push({ kind: "cub", label: "查看受傷幼獸（支線《幼獸》）", short: "受傷幼獸",
      dist: Math.hypot(field.cub.pos.x - player.pos.x, field.cub.pos.z - player.pos.z),
      range: 4.6, bias: 1.5 });
  return list;
}
function nearestInteract() {
  // 範圍內：沿用原優先序（NPC 最近優先、地標給 bias 容差）
  let best = null, bestScore = Infinity;
  for (const c of interactCandidates()) {
    if (c.dist >= c.range) continue;
    const score = c.dist - c.bias;
    if (score < bestScore) { bestScore = score; best = c; }
  }
  return best;
}
/* 範圍外最近目標（還差 ≤7m 才提示，避免全鎮常駐提示干擾） */
function nearestInteractHint() {
  let best = null, bestGap = Infinity;
  for (const c of interactCandidates()) {
    const gap = c.dist - c.range;
    if (gap > 0 && gap <= 7 && gap < bestGap) { bestGap = gap; best = { ...c, gap }; }
  }
  return best;
}
const isTouch = matchMedia("(pointer: coarse)").matches;
$("interact-btn").addEventListener("click", () => interact());
let _interactMissAt = 0;
function interact() {
  if (!started) return;
  if (document.querySelector(".overlay-panel.open")) {
    keyFeedback("E", "互動（選單/地圖開啟中）");
    return;
  }
  const hit = nearestInteract();
  if (!hit) {
    // S4: 按 E 無目標不再無反應——明示不在範圍＋最近目標距離（1.2s 節流）
    const now = performance.now();
    if (now - _interactMissAt > 1200) {
      _interactMissAt = now;
      const hint = nearestInteractHint();
      const any = interactCandidates().sort((a, b) => (a.dist - a.range) - (b.dist - b.range))[0];
      keyFeedback("E", hint
        ? `還差 ${Math.ceil(hint.gap)}m：靠近${hint.short}再按 E`
        : `附近無可互動目標（最近：${any.short} ${Math.round(any.dist)}m）`);
      sfxBank.play("denied", { gain: 0.35 });
      const p = $("prompt");
      p.classList.remove("shake"); void p.offsetWidth; p.classList.add("shake");
    }
    return;
  }
  keyFeedback("E", hit.label);
  closePanels();
  if (hit.kind === "npc") openDialog(hit.npc);
  else if (hit.kind === "teleport") openTeleport();
  else if (hit.kind === "forge") openForge();
  else if (hit.kind === "cub") openCubDialog();
  else if (hit.kind === "lair") enterLair();
  else if (hit.kind === "cave-exit") exitLair("gate");
  else openPanel("board-panel");
}

/* ---------- 配樂 ---------- */
const audio = createTownAudio(msg => notice(msg));
const bootSettings = readLocalPrefs(saveStorage)?.settings ||
  (oldSaveInfo.state === "ok" ? oldSaveInfo.data.settings : null);
if (bootSettings) {
  audio.setMuted(bootSettings.musicMuted);
  sfxBank.setMuted(bootSettings.sfxMuted);
  reduceFlicker = bootSettings.reduceFlicker;
  $("music-btn").textContent = audio.muted ? "♪ 配樂：關" : "♪ 配樂：開";
}
$("music-btn").onclick = async () => {
  if (!audio.started) { await audio.start(); $("music-btn").textContent = audio.muted ? "♪ 配樂：關" : "♪ 配樂：開"; return; }
  $("music-btn").textContent = audio.toggleMute() ? "♪ 配樂：關" : "♪ 配樂：開";
  scheduleSave("配樂設定");
};

/* ---------- 畫質三檔＋FPS 動態像素比 ---------- */
const QUALITY = {
  high:   { pr: 1.5, shadow: 2048, veg: true,  pipe: true },
  medium: { pr: 1.25, shadow: 1024, veg: true, pipe: true },
  low:    { pr: 0.85, shadow: 0, veg: false, pipe: false }
};
let qualityMode = paramQuality ||
  (bootSettings && QUALITY_MODES.includes(bootSettings.quality) ? bootSettings.quality : "auto");
let qualityLevel = "high";
function applyQuality(level) {
  if (!QUALITY[level]) level = "high"; // H3: 未知檔位不查表崩潰
  qualityLevel = level;
  const q = QUALITY[level];
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.pr));
  renderer.shadowMap.enabled = q.shadow > 0;
  renderer.shadowMap.needsUpdate = true;
  scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  town.setVegetationVisible(q.veg);
  town.setCityQuality(level); // 人流/裝飾密度（流暢檔減量）
  if (field) field.setQuality(level); // 獵區草叢/蘆葦密度＋魔物 GLB LOD
  if (sharedSky) sharedSky.setQuality({ high: "high", medium: "low", low: "minimal" }[level]);
  resize();
  notice("畫質：" + { high: "精細", medium: "均衡", low: "流暢" }[level] +
    (q.pipe ? "（光影管線開）" : "（光影管線關，標準渲染）"));
}
$("quality").value = qualityMode;
$("quality").onchange = e => {
  qualityMode = QUALITY_MODES.includes(e.target.value) ? e.target.value : "auto";
  if (qualityMode !== "auto") applyQuality(qualityMode);
  scheduleSave("畫質設定");
};
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();
// S2: 低記憶體裝置（deviceMemory ≤2GB）auto 起始均衡檔，降低 context 被回收機率
applyQuality(qualityMode === "auto"
  ? ((navigator.deviceMemory && navigator.deviceMemory <= 2) ? "medium" : "high")
  : qualityMode);

/* ---------- 安全區狀態 / 區域橫幅（與出護欄判定共用 r > FENCE_R + 4） ---------- */
let zoneState = null; // "town" | "field"；null = 尚未判定（begin 先行設定，第一次判定不跳橫幅）
let zoneBannerTimer = 0;
function showZoneBanner(title, sub) {
  const el = $("zone-banner");
  $("zb-title").textContent = title;
  $("zb-sub").textContent = sub;
  el.classList.remove("show"); void el.offsetWidth; el.classList.add("show");
  clearTimeout(zoneBannerTimer);
  zoneBannerTimer = setTimeout(() => { el.classList.remove("show"); }, 2400);
}
function updateZoneState(zone, announce) {
  const el = $("zone-state");
  el.textContent = zone === "field" ? "野外・圈外" : "安全圈・圈內";
  el.className = "chip " + zone;
  if (!announce) return;
  if (zone === "field") showZoneBanner("獸道野外", "OUTER AREA ／ 已離開安全圈");
  else showZoneBanner("哨站鎮・安全圈", "INNER AREA ／ 圈內");
}

/* ---------- 小地圖（雷達：深底圓盤／安全圈／五區色帶／地標光點） ---------- */
const minimap = $("minimap").getContext("2d");
const ZONE_DIR = { A: [-0.72, -0.69], B: [0, -1], C: [0.72, -0.69], D: [-0.72, 0.72], E: [0.28, 0.96] };
function drawMinimap() {
  const g = minimap, s = 264, c = s / 2;
  if (inCave && boss) { // 窟內雷達：岩窟圓盤＋五岔口＋Boss 紅點＋玩家箭頭
    const k = c / 34;
    const X = x => c + (x - CAVE.x) * k, Y = z => c + (z - CAVE.z) * k;
    g.clearRect(0, 0, s, s);
    g.fillStyle = "rgba(14,16,22,.82)";
    g.beginPath(); g.arc(c, c, c - 1, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(239,166,51,.9)"; g.lineWidth = 2.4;
    g.beginPath(); g.arc(c, c, CAVE.r * k, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "rgba(125,211,252,.5)";
    g.beginPath(); g.arc(c, c, 6 * k, 0, Math.PI * 2); g.fill();
    g.textAlign = "center"; g.textBaseline = "middle";
    for (const [id, [dx, dz]] of Object.entries({ A: [-0.72, -0.69], B: [0, -1], C: [0.72, -0.69], D: [-0.72, 0.72], E: [0.28, 0.96] })) {
      const l = Math.hypot(dx, dz);
      g.fillStyle = "#ffe4b3"; g.font = "700 13px sans-serif";
      g.fillText(id, c + dx / l * 27 * k, c + dz / l * 27 * k);
    }
    const st = boss.stats();
    g.fillStyle = "#f87171"; g.shadowColor = "#ef4444"; g.shadowBlur = 10;
    g.beginPath(); g.arc(X(st.pos.x), Y(st.pos.z), 8, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
    g.save(); g.translate(X(player.pos.x), Y(player.pos.z)); g.rotate(Math.PI - player.yaw);
    g.fillStyle = "#34d399";
    g.beginPath(); g.moveTo(0, -10); g.lineTo(6.5, 7); g.lineTo(0, 3.4); g.lineTo(-6.5, 7);
    g.closePath(); g.fill(); g.restore();
    g.fillStyle = "#efa633"; g.font = "800 13px sans-serif";
    g.fillText("巢穴", c, 16);
    return;
  }
  const k = c / 355; // 含五獵區（r≤348）
  const X = x => c + x * k, Y = z => c + z * k;
  g.clearRect(0, 0, s, s);
  // 深底圓盤
  const bg = g.createRadialGradient(c, c, 10, c, c, c);
  bg.addColorStop(0, "rgba(16,26,40,.62)");
  bg.addColorStop(1, "rgba(10,16,26,.78)");
  g.fillStyle = bg;
  g.beginPath(); g.arc(c, c, c - 1, 0, Math.PI * 2); g.fill();
  g.save();
  g.beginPath(); g.arc(c, c, c - 2, 0, Math.PI * 2); g.clip();
  // 五區色帶扇形（護欄外環帶，依 band 顏色）
  for (const z of ZONE_DEFS) {
    const [dx, dz] = ZONE_DIR[z.id];
    const ang = Math.atan2(dz, dx), spread = 0.40;
    g.globalAlpha = 0.34;
    g.fillStyle = bandOf(ecology.pop[z.id]).color;
    g.beginPath();
    g.arc(c, c, c - 2, ang - spread, ang + spread);
    g.arc(c, c, FENCE_R * k, ang + spread, ang - spread, true);
    g.closePath(); g.fill();
    g.globalAlpha = 1;
  }
  // 安全區範圍圈（青色光暈邊＋淡填）
  g.beginPath(); g.arc(c, c, FENCE_R * k, 0, Math.PI * 2);
  g.fillStyle = "rgba(56,189,248,.07)"; g.fill();
  g.strokeStyle = "rgba(125,211,252,.9)"; g.lineWidth = 2;
  g.shadowColor = "rgba(56,189,248,.8)"; g.shadowBlur = 7; g.stroke(); g.shadowBlur = 0;
  // 城牆環（灰色粗環＋三城門缺口/琥珀門標）
  g.strokeStyle = "rgba(203,213,225,.95)"; g.lineWidth = 3.6;
  for (const [a0, a1] of [[-Math.PI / 2 + 0.05, -Math.PI * 3 / 4 - 0.05 + Math.PI * 2],
      [-Math.PI * 3 / 4 + 0.05, Math.PI * 3 / 4 - 0.05],
      [Math.PI * 3 / 4 + 0.05, Math.PI * 3 / 2 - 0.05]]) {
    g.beginPath(); g.arc(c, c, FENCE_R * k, a0, a1); g.stroke();
  }
  // 商店標記（橘方點）
  g.fillStyle = "rgba(251,146,60,.95)";
  for (const shop of CITY_SHOPS) g.fillRect(X(shop.x) - 2.2, Y(shop.z) - 2.2, 4.4, 4.4);
  // 虛線距離圈
  g.strokeStyle = "rgba(255,255,255,.28)"; g.lineWidth = 1; g.setLineDash([4, 5]);
  for (const rr of [57, 114]) { g.beginPath(); g.arc(c, c, rr * k, 0, Math.PI * 2); g.stroke(); }
  g.setLineDash([]);
  // 三獸道出口標記（琥珀圈）
  for (const key of ["gateN", "gateNW", "gateSW"]) {
    const gp = LANDMARKS[key];
    g.strokeStyle = "rgba(239,166,51,.95)"; g.lineWidth = 2.4;
    g.beginPath(); g.arc(X(gp.x), Y(gp.z), 6, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "rgba(255,228,179,.95)";
    g.beginPath(); g.arc(X(gp.x), Y(gp.z), 2.2, 0, Math.PI * 2); g.fill();
  }
  // 五區光點＋區字母
  g.textAlign = "center"; g.textBaseline = "middle";
  for (const z of ZONE_DEFS) {
    const [dx, dz] = ZONE_DIR[z.id];
    const px = c + dx * 268 * k, py = c + dz * 268 * k;
    const color = bandOf(ecology.pop[z.id]).color;
    g.fillStyle = color; g.shadowColor = color; g.shadowBlur = 9;
    g.beginPath(); g.arc(px, py, 10, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
    g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 1.4; g.stroke();
    g.fillStyle = "#10201a"; g.font = "700 13px sans-serif";
    g.fillText(z.id, px, py + 0.5);
  }
  // 轉移門（青色光點，廣場中心）
  g.fillStyle = "#7dd3fc"; g.shadowColor = "#38bdf8"; g.shadowBlur = 10;
  g.beginPath(); g.arc(X(LANDMARKS.plaza.x), Y(LANDMARKS.plaza.z), 4.6, 0, Math.PI * 2); g.fill();
  g.shadowBlur = 0;
  g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 1.2; g.stroke();
  // 告示板（琥珀菱形）
  {
    const bx = X(LANDMARKS.board.x), by = Y(LANDMARKS.board.z);
    g.save(); g.translate(bx, by); g.rotate(Math.PI / 4);
    g.fillStyle = "#efa633"; g.shadowColor = "rgba(239,166,51,.9)"; g.shadowBlur = 8;
    g.fillRect(-4.6, -4.6, 9.2, 9.2); g.shadowBlur = 0;
    g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 1.2;
    g.strokeRect(-4.6, -4.6, 9.2, 9.2);
    g.restore();
  }
  // NPC 金色小光點
  g.fillStyle = "#ffd98a"; g.shadowColor = "rgba(255,217,138,.9)"; g.shadowBlur = 6;
  for (const npc of npcs) {
    g.beginPath(); g.arc(X(npc.pos.x), Y(npc.pos.z), 3.4, 0, Math.PI * 2); g.fill();
  }
  g.shadowBlur = 0;
  // 玩家朝向箭頭（綠三角＋光暈；yaw=π 面向北 → 箭頭朝上）
  g.save();
  g.translate(X(player.pos.x), Y(player.pos.z));
  g.rotate(Math.PI - player.yaw);
  g.fillStyle = "#34d399"; g.shadowColor = "rgba(52,211,153,.95)"; g.shadowBlur = 9;
  g.beginPath();
  g.moveTo(0, -10); g.lineTo(6.5, 7); g.lineTo(0, 3.4); g.lineTo(-6.5, 7);
  g.closePath(); g.fill(); g.shadowBlur = 0;
  g.strokeStyle = "rgba(255,255,255,.95)"; g.lineWidth = 1.4; g.stroke();
  g.restore();
  g.restore(); // 解除圓形裁切
  // 頂部 N
  g.fillStyle = "#efa633"; g.font = "800 15px sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 4;
  g.fillText("N", c, 17); g.shadowBlur = 0;
}

/* ---------- 跳躍（空白鍵/觸控按鈕；重力落地，空中可移動與攻擊） ---------- */
const JUMP_V = 5.6, GRAVITY = 15; // 最高約 1.05m、滯空約 0.75s
function jump() {
  if (!started || !player.grounded ||
      document.querySelector(".panel.open, .overlay-panel.open")) return false;
  player.vy = JUMP_V; player.grounded = false;
  if (!sfxBank.play("jump", { gain: 0.4 })) sfx(500, 900, 0.12, 0.03);
  return true;
}

/* ---------- 主迴圈 ---------- */
let started = false;
let gameMinutes = 8 * 60;
let fpsFrames = 0, fpsTime = 0, fps = 0, autoCooldown = 0;
const clockEl = $("clock");
const promptEl = $("prompt"), interactBtnEl = $("interact-btn");
// M1: 面板開關旗標（MutationObserver 監看六個面板 class），主迴圈不再每幀 querySelector
let panelOpenFlag = false;
{
  const panels = ["dialog-panel", "board-panel", "teleport-panel", "forge-panel", "map-panel", "menu-panel"]
    .map(id => $(id)).filter(Boolean);
  const refresh = () => { panelOpenFlag = panels.some(p => p.classList.contains("open")); };
  const mo = new MutationObserver(refresh);
  for (const p of panels) mo.observe(p, { attributes: true, attributeFilter: ["class"] });
  refresh();
}
let _clockShown = "", _promptKey = null;
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  try { frameBody(now); }
  catch (e) { // M10: 單幀例外不殺迴圈（rAF 已排下一幀），只提示一次
    if (!frame._errNotified) {
      frame._errNotified = true;
      console.error("frame error", e);
      notice("畫面更新發生錯誤，已嘗試繼續運行：" + (e?.message || e), true);
    }
  }
}
function frameBody(now) {
  if (contextLost) { last = now; return; } // S2: context 遺失期間停渲染/停模擬，等 restored
  const rawDt = Number.isFinite(now) && Number.isFinite(last) ? (now - last) / 1000 : 0;
  const dt = Math.max(0, Math.min(0.05, rawDt)); // M10: 負值/NaN/切分頁大跳躍夾限
  last = now;
  fpsFrames++; fpsTime += Math.max(0, Math.min(1, rawDt));
  if (fpsTime >= 1) {
    fps = Math.round(fpsFrames / fpsTime);
    fpsFrames = 0; fpsTime = 0;
    if (qualityMode === "auto" && started && now > autoCooldown) {
      // S2: JS heap 壓力（Chromium performance.memory）>85% 先降檔，預防 context 被回收
      const mem = performance.memory;
      const memPressure = mem && mem.jsHeapSizeLimit > 0 &&
        mem.usedJSHeapSize / mem.jsHeapSizeLimit > 0.85;
      if (memPressure && qualityLevel !== "low") {
        applyQuality(qualityLevel === "high" ? "medium" : "low");
        autoCooldown = now + 15000;
        notice("記憶體壓力偏高，畫質自動降低以保持穩定");
      }
      else if (fps < 34 && qualityLevel === "high") { applyQuality("medium"); autoCooldown = now + 6000; }
      else if (fps < 28 && qualityLevel === "medium") { applyQuality("low"); autoCooldown = now + 6000; }
      else if (!memPressure && fps > 57 && qualityLevel === "low") { applyQuality("medium"); autoCooldown = now + 9000; }
      else if (!memPressure && fps > 57 && qualityLevel === "medium") { applyQuality("high"); autoCooldown = now + 9000; }
    }
  }
  if (started) {
    gameMinutes += dt * 1; // 生態/作息加速時鐘（與塔鐘 JST 分開，不合併）
    let clockText;
    if (skyClock) { // HUD 顯示塔鐘 JST（Shared Sky 同步）
      const jt = new Date(skyClock.ms + 9 * 3600e3);
      clockText = `JST ${String(jt.getUTCHours()).padStart(2, "0")}:${String(jt.getUTCMinutes()).padStart(2, "0")}`;
    } else {
      const hh = Math.floor(gameMinutes / 60) % 24, mm = Math.floor(gameMinutes % 60);
      clockText = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
    }
    if (clockText !== _clockShown) { _clockShown = clockText; clockEl.textContent = clockText; } // M1: 分鐘變才更新

    // 移動（鏡頭相對）
    let ix = ((keys.KeyD || keys.ArrowRight) ? 1 : 0) - ((keys.KeyA || keys.ArrowLeft) ? 1 : 0) + joy.x;
    let iz = ((keys.KeyS || keys.ArrowDown) ? 1 : 0) - ((keys.KeyW || keys.ArrowUp) ? 1 : 0) + joy.y;
    const stunned = now < playerStunUntil;
    const len = stunned ? 0 : Math.hypot(ix, iz);
    const panelOpen = panelOpenFlag; // M1: 旗標快取
    const prevPos = { x: player.pos.x, z: player.pos.z };
    if (len > 0.12 && !panelOpen) {
      ix /= Math.max(1, len); iz /= Math.max(1, len);
      const sprint = keys.ShiftLeft || keys.ShiftRight;
      player.speed = sprint ? 7.4 : 4.1;
      const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
      // 鏡頭相對：前進方向 = 鏡頭面向 (sin, cos)，右移 = (-cos, sin)；
      // 輸入 iz<0 為前進（W／搖桿上撥）、ix>0 為右移（D／搖桿右撥）
      const mx = -iz * sin - ix * cos;
      const mz = -iz * cos + ix * sin;
      player.pos.x += mx * player.speed * dt;
      player.pos.z += mz * player.speed * dt;
      const targetYaw = Math.atan2(mx, mz);
      let dy = targetYaw - player.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      player.yaw += dy * Math.min(1, dt * 12);
      player.walkPhase += dt * player.speed * 2.1;
      const stepIdx = Math.floor(player.walkPhase / Math.PI);
      if (player.grounded && stepIdx !== frame._stepIdx) {
        frame._stepIdx = stepIdx;
        sfxBank.footstep(surfaceAt(player.pos.x, player.pos.z),
          { sprint, pan: stepIdx % 2 ? 0.09 : -0.09 });
      }
    } else {
      player.speed = 0;
    }
    resolveCollisions(player.pos, prevPos);
    if (player.grounded) player.pos.y = inCave && boss ? boss.groundY(player.pos.x, player.pos.z) : groundHeightAt(player.pos.x, player.pos.z);
    if (!player.grounded) { // 跳躍物理：水平碰撞照常（不穿牆），落地貼合微地形＋落地音
      player.pos.y += player.vy * dt;
      player.vy -= GRAVITY * dt;
      const gh = inCave && boss ? boss.groundY(player.pos.x, player.pos.z) : groundHeightAt(player.pos.x, player.pos.z);
      if (player.pos.y <= gh) {
        player.pos.y = gh; player.vy = 0; player.grounded = true;
        const surf = surfaceAt(player.pos.x, player.pos.z);
        if (!sfxBank.play(surf === "grass" || surf === "mud-leaf" ? "landGrass" : "landStone",
            { gain: 0.55 })) sfx(180, 70, 0.1, 0.05);
      }
    }
    // 出護欄切野外曲＋安全區進出（共用同一判定）
    const r = Math.hypot(player.pos.x, player.pos.z);
    const zone = inCave ? "field" : r > FENCE_R + 4 ? "field" : "town";
    if (zone !== zoneState) {
      const first = zoneState === null;
      zoneState = zone;
      updateZoneState(zone, !first);
    }
    if (audio.started && zone !== frame._zone) { frame._zone = zone; audio.play(zone); }

    // 獵區判定橫幅＋進獵區延遲載入魔物 GLB＋配樂緊張層＋HP 回復
    if (field) {
      const zn = zone === "field" && !inCave ? field.zoneAt(player.pos.x, player.pos.z) : null;
      if (zn && zn.id !== frame._fieldZone) {
        frame._fieldZone = zn.id;
        const band = bandOf(ecology.pop[zn.id]);
        showZoneBanner(zn.def.name,
          `${zn.def.level}・族群指數 ${ecology.pop[zn.id].toFixed(1)}（${band.label}）` +
          (zn.noHunting ? "・禁獵緩衝帶" : `・${zn.def.holder}`));
        field.maybeLoadGlbs();
      } else if (!zn) frame._fieldZone = null;
      if (audio.started) audio.setTension(field.tension());
    }
    if (playerHp < PLAYER_MAX_HP) {
      // 窟內不吃安全區回復；喘息窗（階段轉換 5 秒）緩回 900/s（批一回復方式）
      const regen = inCave ? (boss && boss.breather ? 900 : 0) : zone === "town" ? 280 : 16;
      if (regen) setPlayerHp(playerHp + dt * regen);
    }
    const hit = panelOpen ? null : nearestInteract();
    const hint = (!panelOpen && !hit) ? nearestInteractHint() : null;
    // S4: 範圍內顯示距離、範圍外（還差 ≤7m）淡提示還差幾 m；距離以 1m 分桶更新 DOM
    const promptKey = hit ? `in|${hit.kind}|${hit.label}|${Math.round(hit.dist)}`
      : hint ? `far|${hint.kind}|${Math.ceil(hint.gap)}` : null;
    if (promptKey !== _promptKey) { // M1: 內容/距離桶變才碰 DOM
      _promptKey = promptKey;
      if (hit) {
        promptEl.classList.remove("far");
        promptEl.innerHTML = (isTouch ? escapeHtml(hit.label)
          : `<b>E</b>　${escapeHtml(hit.label)}`) +
          `<span class="dist">${hit.dist.toFixed(1)}m</span>`;
        promptEl.classList.add("show");
        interactBtnEl.textContent = hit.kind === "npc" ? "對話" : hit.kind === "teleport" ? "傳送" : hit.kind === "forge" ? "訂製" : hit.kind === "cub" ? "幼獸" : hit.kind === "lair" ? "進巢穴" : hit.kind === "cave-exit" ? "離開" : "查看";
        interactBtnEl.hidden = false;
      } else if (hint) {
        promptEl.classList.add("far");
        promptEl.innerHTML = `靠近${escapeHtml(hint.short)}` +
          `<span class="dist">還差 ${Math.ceil(hint.gap)}m${isTouch ? "" : "・按 E 互動"}</span>`;
        promptEl.classList.add("show");
        interactBtnEl.hidden = true;
      } else {
        promptEl.classList.remove("show", "far");
        interactBtnEl.hidden = true;
      }
    }
    drawMinimap();
  }
  if (!inCave) {
    updateNpcs(dt);
    town.update(dt, player.pos); // 人流避讓玩家
    if (field) field.update(dt, now);
  } else if (boss) { boss.update(dt, now); updateBossHud(); }
  updateWeapons(now);
  // 玩家化身
  const avatarGroup = player.glb ? player.glb.group : player.avatar?.group;
  if (avatarGroup) {
    avatarGroup.position.copy(player.pos);
    avatarGroup.rotation.y = player.yaw;
  }
  if (player.glb?.updatePose)
    player.glb.updatePose({ speed: player.speed, time: now / 1000, walkPhase: player.walkPhase, turnBank: 0 });
  else if (player.avatar) player.avatar.update(dt, player.speed);
  // 第三人稱鏡頭
  const cx = player.pos.x - Math.sin(camYaw) * Math.cos(camPitch) * camDist;
  const cz = player.pos.z - Math.cos(camYaw) * Math.cos(camPitch) * camDist;
  const cy = 1.7 + player.pos.y + Math.sin(camPitch) * camDist;
  camera.position.set(cx, Math.max(0.55, cy), cz);
  camera.lookAt(player.pos.x, 1.65 + player.pos.y - Math.min(0, camPitch) * 2.2, player.pos.z);
  updateHpBars();
  updateSharedSky(dt);
  if (pipeline && QUALITY[qualityLevel].pipe) pipeline.render(scene);
  else renderer.render(scene, camera);
}
requestAnimationFrame(frame);

/* ---------- 全螢幕地圖（Canvas 程序繪製，連生態即時狀態） ---------- */
let playerId = "PLAYER";
const MAP_BUILDINGS = [ // [key, 寬, 深, 標籤dx, 標籤dy]
  ["auction", 26, 18, 34, 26], ["scale", 22, 15, 6, -24], ["workshop", 24, 16, 0, 28],
  ["inn", 28, 18, -16, 30], ["record", 24, 16, 0, 28], ["office", 20, 14, -30, -20],
  ["tower", 13, 13, 0, 24], ["market", 20, 13, 30, -6]
];
/* S3（issue #143）：地圖標籤碰撞避免。依優先序逐一放置（中央重要地點優先），
   每個標籤試偏好偏移＋八方向多距離候選，避開已放置標籤與玩家箭頭保留區；
   偏移較遠時畫引線連回錨點。低優先（NPC/商店/分區）無空位時淡出或略過，
   不再擠成一團。回傳統計供驗證（placed/skipped/overlaps 應為 0）。 */
let mapLabelStats = { placed: 0, skipped: [], overlaps: 0 };
function drawMapLabels(g, labels, reserved) {
  const placed = [...reserved];
  const stats = { placed: 0, skipped: [], overlaps: 0 };
  const overlaps = (a, b) => a.x0 < b.x1 + 3 && a.x1 > b.x0 - 3 &&
    a.y0 < b.y1 + 3 && a.y1 > b.y0 - 3;
  const sorted = [...labels].sort((a, b) => a.priority - b.priority);
  for (const lb of sorted) {
    g.font = lb.font;
    const w = g.measureText(lb.text).width + 14, h = lb.size + 9;
    const candidates = [];
    if (lb.pref) candidates.push(lb.pref);
    for (const d of [20, 32, 46, 62, 80, 102, 128])
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        candidates.push([Math.cos(a) * d, Math.sin(a) * d * 0.72]);
      }
    let box = null;
    for (const [dx, dy] of candidates) {
      const cx = lb.x + dx, cy = lb.y + dy;
      const cand = { x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2, cx, cy };
      if (cand.x0 < 6 || cand.x1 > g.canvas.width - 6 ||
          cand.y0 < 6 || cand.y1 > g.canvas.height - 6) continue;
      if (placed.some(p => overlaps(cand, p))) continue;
      box = cand; break;
    }
    if (!box) { stats.skipped.push(lb.text); continue; }
    placed.push(box); stats.placed++;
    const offDist = Math.hypot(box.cx - lb.x, box.cy - lb.y);
    const alpha = lb.fade && offDist > 46 ? 0.62 : 1; // NPC 等低優先：遠偏移淡出
    g.save();
    g.globalAlpha = alpha;
    if (offDist > 24) { // 引線：錨點 → 標籤邊
      g.strokeStyle = "rgba(90,75,50,.55)"; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(lb.x, lb.y); g.lineTo(box.cx, box.cy); g.stroke();
      g.fillStyle = "rgba(90,75,50,.8)";
      g.beginPath(); g.arc(lb.x, lb.y, 2.4, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = "rgba(253,251,244,.9)";
    g.strokeStyle = "rgba(140,120,80,.45)"; g.lineWidth = 1;
    g.beginPath();
    if (g.roundRect) g.roundRect(box.x0, box.y0, w, h, h / 2);
    else g.rect(box.x0, box.y0, w, h);
    g.fill(); g.stroke();
    g.font = lb.font; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = lb.color;
    g.fillText(lb.text, box.cx, box.cy + 0.5);
    g.restore();
  }
  // 自檢：已放置標籤兩兩不重疊（保留區除外）
  const boxes = placed.slice(reserved.length);
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++)
      if (overlaps(boxes[i], boxes[j])) stats.overlaps++;
  mapLabelStats = stats;
  return stats;
}
function drawWorldMap() {
  const cv = $("world-map"), g = cv.getContext("2d");
  const s = cv.width, c = s / 2, k = c / 362; // 世界 ±362m（護欄 171＋五獵區場景 r185–340）
  const X = x => c + x * k, Y = z => c + z * k;
  g.clearRect(0, 0, s, s);
  // 紙面底＋經緯格線
  const bg = g.createRadialGradient(c, c, 60, c, c, c);
  bg.addColorStop(0, "#fdfbf4"); bg.addColorStop(0.75, "#f3ecd9"); bg.addColorStop(1, "#e7dec6");
  g.fillStyle = bg; g.fillRect(0, 0, s, s);
  g.strokeStyle = "rgba(140,120,80,.16)"; g.lineWidth = 1;
  for (let m = -240; m <= 240; m += 40) {
    g.beginPath(); g.moveTo(X(m), 0); g.lineTo(X(m), s); g.stroke();
    g.beginPath(); g.moveTo(0, Y(m)); g.lineTo(s, Y(m)); g.stroke();
  }
  g.save();
  g.beginPath(); g.arc(c, c, 352 * k, 0, Math.PI * 2); g.clip();
  // 五區扇形環帶（護欄外，band 色）＋區名與指數
  for (const z of ZONE_DEFS) {
    const [dx, dz] = ZONE_DIR[z.id];
    const ang = Math.atan2(dz, dx), spread = 0.46;
    const band = bandOf(ecology.pop[z.id]);
    g.globalAlpha = 0.5; g.fillStyle = band.color;
    g.beginPath();
    g.arc(c, c, 348 * k, ang - spread, ang + spread);
    g.arc(c, c, FENCE_R * k, ang + spread, ang - spread, true);
    g.closePath(); g.fill(); g.globalAlpha = 1;
    g.strokeStyle = "rgba(90,75,50,.35)"; g.lineWidth = 1.4; g.stroke();
    const lx = c + dx * 270 * k, ly = c + dz * 270 * k;
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = "rgba(253,251,244,.88)";
    g.beginPath(); g.arc(lx, ly, 37, 0, Math.PI * 2); g.fill();
    g.strokeStyle = band.color; g.lineWidth = 3; g.stroke();
    g.fillStyle = "#253241"; g.font = "800 21px Georgia,'Noto Serif TC',serif";
    g.fillText(z.id + " 區", lx, ly - 17);
    g.font = "700 15px 'Noto Sans TC',sans-serif"; g.fillStyle = "#526477";
    g.fillText(z.name.split("・")[1], lx, ly + 4);
    g.font = "800 19px ui-monospace,Consolas,monospace"; g.fillStyle = "#253241";
    g.fillText(ecology.pop[z.id].toFixed(1), lx, ly + 25);
  }
  // 安全區底色＋範圍圈
  g.beginPath(); g.arc(c, c, FENCE_R * k, 0, Math.PI * 2);
  g.fillStyle = "rgba(214,226,196,.55)"; g.fill();
  g.strokeStyle = "#0284c7"; g.lineWidth = 3.4;
  g.shadowColor = "rgba(56,189,248,.75)"; g.shadowBlur = 10; g.stroke(); g.shadowBlur = 0;
  g.strokeStyle = "rgba(2,132,199,.45)"; g.lineWidth = 1.4; g.setLineDash([7, 6]);
  g.beginPath(); g.arc(c, c, (FENCE_R - 9) * k, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
  // 分區色塊＋環形街道
  for (const [a0, a1, tone] of [[-0.75, 0.85, "rgba(214,150,80,.30)"], [0.85, 1.95, "rgba(200,120,90,.26)"],
      [-1.55, -0.75, "rgba(170,130,90,.26)"], [-2.75, -1.55, "rgba(150,160,170,.26)"],
      [1.95, 3.15, "rgba(190,175,130,.24)"], [-3.15, -2.75, "rgba(190,175,130,.24)"]]) {
    g.fillStyle = tone;
    g.beginPath(); g.moveTo(c, c);
    g.arc(c, c, FENCE_R * k, a0, a1); g.closePath(); g.fill();
  }
  g.strokeStyle = "rgba(122,96,64,.55)"; g.lineWidth = 5.5 * k;
  for (const rr of [57, 87, 117, 144]) { g.beginPath(); g.arc(c, c, rr * k, 0, Math.PI * 2); g.stroke(); }
  // 城牆環（灰粗環＋角樓點＋城門缺口）
  g.strokeStyle = "#5b6068"; g.lineWidth = 7;
  for (const [a0, a1] of [[-Math.PI / 2 + 0.045, -Math.PI * 3 / 4 - 0.045 + Math.PI * 2],
      [-Math.PI * 3 / 4 + 0.045, Math.PI * 3 / 4 - 0.045],
      [Math.PI * 3 / 4 + 0.045, Math.PI * 3 / 2 - 0.045]]) {
    g.beginPath(); g.arc(c, c, FENCE_R * k, a0, a1); g.stroke();
  }
  g.fillStyle = "#43484f";
  for (let i = 0; i < 12; i++) {
    const a = (i * 30 + 15) * Math.PI / 180;
    g.beginPath(); g.arc(c + Math.cos(a) * FENCE_R * k, c + Math.sin(a) * FENCE_R * k, 5.5, 0, Math.PI * 2); g.fill();
  }
  // 道路（廣場→地標、廣場→三出口、競標→秤重→工坊）
  g.lineCap = "round";
  const road = (a, b, w) => {
    g.strokeStyle = "rgba(122,96,64,.85)"; g.lineWidth = w * k + 2.4;
    g.beginPath(); g.moveTo(X(a.x), Y(a.z)); g.lineTo(X(b.x), Y(b.z)); g.stroke();
    g.strokeStyle = "#d9c49a"; g.lineWidth = w * k;
    g.beginPath(); g.moveTo(X(a.x), Y(a.z)); g.lineTo(X(b.x), Y(b.z)); g.stroke();
  };
  for (const key of ["auction", "inn", "office", "market", "record", "board", "gateN", "gateNW", "gateSW"])
    road(LANDMARKS.plaza, LANDMARKS[key], key.startsWith("gate") ? 8 : 5);
  road(LANDMARKS.auction, LANDMARKS.scale, 4);
  road(LANDMARKS.scale, LANDMARKS.workshop, 4);
  // 廣場石板圓
  g.beginPath(); g.arc(c, c, 21.5 * k, 0, Math.PI * 2);
  g.fillStyle = "#cfd2cc"; g.fill();
  g.strokeStyle = "rgba(90,95,90,.7)"; g.lineWidth = 2; g.stroke();
  g.strokeStyle = "rgba(180,154,94,.9)"; g.lineWidth = 2.6;
  g.beginPath(); g.arc(c, c, 17 * k, 0, Math.PI * 2); g.stroke();
  // 地標建築輪廓（名交給標籤排版器，S3 碰撞避免）
  const mapLabels = [];
  g.textAlign = "center"; g.textBaseline = "middle";
  for (const [key, bw, bd, lox, loy] of MAP_BUILDINGS) {
    const lm = LANDMARKS[key];
    g.fillStyle = "#a4713f"; g.strokeStyle = "#6e4a26"; g.lineWidth = 1.8;
    g.fillRect(X(lm.x) - bw * k / 2, Y(lm.z) - bd * k / 2, bw * k, bd * k);
    g.strokeRect(X(lm.x) - bw * k / 2, Y(lm.z) - bd * k / 2, bw * k, bd * k);
    g.strokeStyle = "rgba(110,74,38,.75)"; g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(X(lm.x) - bw * k / 2, Y(lm.z)); g.lineTo(X(lm.x) + bw * k / 2, Y(lm.z));
    g.stroke();
    mapLabels.push({ text: lm.name, x: X(lm.x), y: Y(lm.z), pref: [lox, loy],
      font: "700 16.5px 'Noto Sans TC',sans-serif", size: 16.5, color: "#3d2c17", priority: 3 });
  }
  // 三獸道出口
  for (const key of ["gateN", "gateNW", "gateSW"]) {
    const gp = LANDMARKS[key];
    g.strokeStyle = "#b45309"; g.lineWidth = 3.4;
    g.beginPath(); g.arc(X(gp.x), Y(gp.z), 10, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "#f59e0b";
    g.beginPath(); g.arc(X(gp.x), Y(gp.z), 4, 0, Math.PI * 2); g.fill();
  }
  // 城門名＋商店標記＋分區名（標籤排版器）
  g.textAlign = "center"; g.textBaseline = "middle";
  for (const gateDef of CITY_GATES) {
    const gx = c + Math.cos(gateDef.ang) * (FENCE_R - 14) * k;
    const gy = c + Math.sin(gateDef.ang) * (FENCE_R - 14) * k;
    mapLabels.push({ text: gateDef.name, x: gx, y: gy, pref: [0, 0],
      font: "800 16px 'Noto Sans TC',sans-serif", size: 16, color: "#7c2d12", priority: 4 });
  }
  for (const shop of CITY_SHOPS) {
    const sx = X(shop.x), sy = Y(shop.z);
    g.fillStyle = "#ea580c"; g.strokeStyle = "#fff"; g.lineWidth = 1.8;
    g.fillRect(sx - 5, sy - 5, 10, 10); g.strokeRect(sx - 5, sy - 5, 10, 10);
    mapLabels.push({ text: shop.name, x: sx, y: sy, pref: [0, 20], fade: true,
      font: "700 14px 'Noto Sans TC',sans-serif", size: 14, color: "#7c2d12", priority: 6 });
  }
  for (const [label, deg, rr] of [["商業街", 8, 122], ["酒吧・民宿區", 78, 126],
      ["獵人產業區", -62, 132], ["行政・紀錄區", -128, 112], ["民居街區", 142, 128]]) {
    const a = deg * Math.PI / 180;
    const lx = c + Math.cos(a) * rr * k, ly = c + Math.sin(a) * rr * k;
    mapLabels.push({ text: label, x: lx, y: ly, pref: [0, 0], fade: true,
      font: "800 17px 'Noto Serif TC',serif", size: 17, color: "rgba(90,60,30,.95)", priority: 7 });
  }
  // 哨站鎮名（中央重要地點，置於廣場西北內側空地，排版器避讓）
  mapLabels.push({ text: "哨站鎮", x: c - 118 * k, y: c - 96 * k, pref: [0, 0],
    font: "800 19px 'Noto Serif TC',serif", size: 19, color: "#3d2c17", priority: 2 });
  // 轉移門
  g.fillStyle = "#0284c7"; g.shadowColor = "rgba(56,189,248,.9)"; g.shadowBlur = 12;
  g.beginPath(); g.arc(c, c, 9, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
  g.strokeStyle = "#fff"; g.lineWidth = 2.4; g.stroke();
  mapLabels.push({ text: "轉移門廣場", x: c, y: c, pref: [0, 30],
    font: "800 16.5px 'Noto Sans TC',sans-serif", size: 16.5, color: "#075985", priority: 1 });
  // 告示板菱形
  {
    const bx = X(LANDMARKS.board.x), by = Y(LANDMARKS.board.z);
    g.save(); g.translate(bx, by); g.rotate(Math.PI / 4);
    g.fillStyle = "#efa633"; g.shadowColor = "rgba(239,166,51,.9)"; g.shadowBlur = 9;
    g.fillRect(-8, -8, 16, 16); g.shadowBlur = 0;
    g.strokeStyle = "#fff"; g.lineWidth = 2.2; g.strokeRect(-8, -8, 16, 16);
    g.restore();
    mapLabels.push({ text: "告示板", x: bx, y: by, pref: [0, 28],
      font: "800 15.5px 'Noto Sans TC',sans-serif", size: 15.5, color: "#8c5816", priority: 1 });
  }
  // NPC 即時位置點（名交排版器：低優先、擁擠時淡出/略過，縮放等效淡出）
  npcs.forEach(npc => {
    const nx = X(npc.pos.x), ny = Y(npc.pos.z);
    g.fillStyle = "#d97706"; g.shadowColor = "rgba(217,119,6,.85)"; g.shadowBlur = 8;
    g.beginPath(); g.arc(nx, ny, 6.4, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
    g.strokeStyle = "#fff"; g.lineWidth = 2; g.stroke();
    mapLabels.push({ text: npc.def.name, x: nx, y: ny, pref: [0, -22], fade: true,
      font: "700 14.5px 'Noto Sans TC',sans-serif", size: 14.5, color: "#7c4a03", priority: 4 });
  });
  // 標籤排版（玩家箭頭位置保留不被標籤覆蓋）
  {
    const px = X(player.pos.x), py = Y(player.pos.z);
    drawMapLabels(g, mapLabels,
      [{ x0: px - 20, x1: px + 20, y0: py - 24, y1: py + 18 }]);
  }
  // 玩家位置＋朝向箭頭
  g.save();
  g.translate(X(player.pos.x), Y(player.pos.z));
  g.rotate(Math.PI - player.yaw);
  g.fillStyle = "#16a34a"; g.shadowColor = "rgba(22,163,74,.9)"; g.shadowBlur = 12;
  g.beginPath();
  g.moveTo(0, -19); g.lineTo(12, 13); g.lineTo(0, 6); g.lineTo(-12, 13);
  g.closePath(); g.fill(); g.shadowBlur = 0;
  g.strokeStyle = "#fff"; g.lineWidth = 2.6; g.stroke();
  g.restore();
  g.restore(); // 解除裁切
  // 外框＋指北
  g.strokeStyle = "rgba(90,75,50,.55)"; g.lineWidth = 2.6;
  g.beginPath(); g.arc(c, c, 352 * k, 0, Math.PI * 2); g.stroke();
  g.fillStyle = "#b45309"; g.font = "800 26px Georgia,serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("N", 42, 34);
  g.beginPath(); g.moveTo(42, 48); g.lineTo(35, 64); g.lineTo(49, 64); g.closePath(); g.fill();
  // 側欄五區指數（DOM，與 canvas 同步）
  $("map-zones").innerHTML = ZONE_DEFS.map(z => {
    const band = bandOf(ecology.pop[z.id]);
    return `<div class="map-zone"><span class="dot" style="background:${band.color}"></span>` +
      `<span class="zname">${z.name}</span><span class="zpop">${ecology.pop[z.id].toFixed(1)}</span>` +
      `<span class="zband" style="background:${band.color}">${band.label}</span></div>`;
  }).join("");
}
let mapTimer = 0;
function openMap() {
  if (!started) return;
  openPanel("map-panel");
  drawWorldMap();
  clearInterval(mapTimer);
  mapTimer = setInterval(() => { if ($("map-panel").classList.contains("open")) drawWorldMap(); }, 600);
}
function toggleMap() {
  if ($("map-panel").classList.contains("open")) closePanels();
  else openMap();
}

/* ---------- 系統選單（角色／任務／道具／設定，接真實狀態） ---------- */
const MENU_TABS = ["char", "quest", "items", "bag", "settings"];
let menuTab = "char";
function renderMenu() {
  const hasLicense = !!flags.flag_f034_hunting_license_issued;
  $("page-char").innerHTML =
    `<div class="char-head"><div class="crest" aria-hidden="true"><span>34</span></div>` +
    `<div><div class="char-name">${escapeHtml(playerId)}</div>` +
    `<div class="char-sub">第 34 層・競獵之森與獸道哨站（Act IV 適正 Lv.46–50）</div></div></div>` +
    `<div class="side-label">狀態</div>` +
    `<div class="kv"><b>等級</b><span class="val">Lv.48</span></div>` +
    `<div class="kv"><b>HP</b><span class="val">${Math.ceil(playerHp)} / ${PLAYER_MAX_HP}</span></div>` +
    `<div class="menu-hp"><i style="width:${playerHp / PLAYER_MAX_HP * 100}%"></i></div>` +
    `<div class="kv"><b>所在區域</b><span class="val">${zoneState === "field" ? "獸道野外・圈外" : "哨站鎮安全圈・圈內"}</span></div>` +
    `<div class="kv"><b>獵照</b>${hasLicense ? '<span class="pill on">已核發</span>' : '<span class="pill off">未領取</span>'}</div>` +
    `<div class="kv"><b>驅獸哨</b>${hasLicense ? '<span class="pill on">持有</span>' : '<span class="pill off">未持有</span>'}</div>` +
    (hasLicense ? "" : `<p class="map-note">找獵場監哈洛・芬恩（告示板附近）領取第一張獵照與驅獸哨。</p>`);
  $("page-quest").innerHTML =
    `<div class="side-label">主線</div>` +
    `<div class="quest-row"><div class="q-head"><b>《獵權與獸道》第一幕</b>` +
    (hasLicense ? '<span class="pill amber">進行中</span>' : '<span class="pill on">可接取</span>') + `</div>` +
    `<p>${hasLicense
      ? "已領獵照與驅獸哨。到告示板結算一次生態，或去聽聽米拉、塞西、圖克、凜的說法（C 區帳目異常）。"
      : "前往獵場告示板，找哈洛・芬恩領取獵照與驅獸哨，選定你的狩獵路線。"}</p></div>` +
    `<div class="quest-row"><div class="q-head"><b>第三幕《獸王出林》</b>` +
    (flags.flag_f034_boss_cleared
      ? `<span class="pill on">已通關 ×${flags.flag_f034_boss_clears || 1}</span>`
      : hasLicense ? '<span class="pill amber">可挑戰</span>' : '<span class="pill off">需獵照</span>') +
    `</div><p>E 區南緣岩門（轉移門可直達巢穴前）。進門嗅聞判 drive/rest/assault 路線；` +
    `驅獸哨 Q 打斷咆哮（冷卻 60s、休獵 30s、第 3 次失效）；喘息窗緩回。` +
    `${flags.flag_f034_la_claimed ? "LA《裂蹄投擲刃組》已入手。" : "LA 獎勵：裂蹄投擲刃組（只發一次）。"}</p></div>` +
    `<div class="side-label">支線</div>` +
    (() => {
      const cubState = flags.flag_f034_cub_reported ? ["已完成", "on",
          "救下的幼獸已交由凜・錄收容，養好後野放回 C 區溪谷。凜記下了你的名字。"]
        : flags.flag_f034_cub_saved ? ["進行中", "amber",
          "已在 C 區溪谷救下幼獸（flag_f034_cub_saved）。把牠帶回哨站鎮，交給凜・錄。"]
        : flags.flag_f034_cub_left ? ["已抉擇", "off",
          "你把受傷幼獸留在了 C 區溪谷（flag_f034_cub_left），讓獸道自己決定。"]
        : ["可探索", "on", "C 區溪谷溪邊有受傷幼獸的嗚咽。救或不救，處置抉擇會決定凜信不信你。"];
      return `<div class="quest-row side"><div class="q-head"><b>《幼獸》</b>` +
        `<span class="pill ${cubState[1]}">${cubState[0]}</span></div><p>${cubState[2]}</p></div>`;
    })() +
    [["《秤上的手》", "秤重所的帳目與走私洗白——證據鏈的起點。"],
     ["《夜哨》", "聽聲辨位的夜間守哨，命令與判斷的拉扯。"],
     ["《情報的價格》", "競標情報能買，但競標所的信用買不到。"]]
      .map(([t, d]) => `<div class="quest-row side"><div class="q-head"><b>${t}</b>` +
        `<span class="pill off">未接取</span></div><p>${d}</p></div>`).join("");
  $("page-items").innerHTML =
    `<div class="side-label">持有道具</div>` +
    `<div class="item-row${hasLicense ? "" : " locked"}"><div class="item-ico">照</div><div>` +
    `<div class="q-head"><b>獵照</b>${hasLicense ? '<span class="pill on">持有</span>' : '<span class="pill off">未持有</span>'}</div>` +
    `<p>系統印記：擊殺當下寫入獵區與獵權類別，走私品全塔標記、NPC 拒收。由哈洛核發。</p></div></div>` +
    `<div class="item-row${hasLicense ? "" : " locked"}"><div class="item-ico">哨</div><div>` +
    `<div class="q-head"><b>驅獸哨</b>${hasLicense ? '<span class="pill on">持有</span>' : '<span class="pill off">未持有</span>'}</div>` +
    `<p>吹哨引怪有冷卻，獸群會適應哨音的音高與節奏——省著用。每人一支、不可交易。</p></div></div>` +
    `<div class="side-label">武器（非使用時斜背後背，攻擊自動拔劍，約 3 秒無攻擊收回）</div>` +
    WEAPONS.map((w, i) =>
      `<div class="item-row"><div class="item-ico">劍</div><div>` +
      `<div class="q-head"><b>${w.name}</b>` +
      (i === weaponIdx ? '<span class="pill on">裝備中</span>' : `<button type="button" class="equip-btn" data-weapon="${i}">裝備</button>`) +
      `</div><p>劍技《${w.skill}》・傷害 ${w.dmg[0]}–${w.dmg[1]}・冷卻 ${w.cd}s・射程 ${w.reach}m</p></div></div>`).join("") +
    `<div class="side-label">背包（圖克工坊訂製用）</div>` +
    `<div class="kv"><b>Col</b><span class="val">${invCount("col").toLocaleString()}</span></div>` +
    Object.entries(MATERIALS).map(([id, m]) =>
      `<div class="kv"><b>${m.name}</b><span class="val">× ${invCount(id)}</span></div>`).join("") +
    (forgeGear().length
      ? `<div class="side-label">訂製防具（圖克・皮）</div>` + forgeGear().map(g =>
          `<div class="item-row"><div class="item-ico">甲</div><div><div class="q-head"><b>${ARMOR_DEFS[g.base].name}${g.level ? " +" + g.level : ""}</b>` +
          `<span class="pill ${g.broken ? "off" : "on"}">${g.broken ? "損壞" : "耐久 " + Math.ceil(g.durability) + "/" + g.maxDurability}</span></div>` +
          `<p>防禦 ${ARMOR_DEFS[g.base].def + g.level * 6}・${escapeHtml(g.uid)}・工坊可強化/修理</p></div></div>`).join("")
      : `<p class="map-note">尚無訂製防具——去皮革工坊找圖克（地圖西南側工坊地標旁按 E）。</p>`) +
    `<div class="side-label">素材圖鑑（Act IV）</div>` +
    [["高地秘銀", "銀", "D 區岩脊礦脈與獵獲皆可得，鍛造高階武器的基底。"],
     ["地龍鱗片", "鱗", "岩脊地龍的鱗，防具與投擲刃的韌性來源。"],
     ["古森琥珀樹脂", "珀", "E 區邊緣古森的樹脂，採集計入獵壓，須有許可。"]]
      .map(([t, ico, d]) => `<div class="item-row"><div class="item-ico">${ico}</div><div>` +
        `<div class="q-head"><b>${t}</b><span class="pill amber">圖鑑</span></div><p>${d}</p></div></div>`).join("");
  document.querySelectorAll(".equip-btn[data-weapon]").forEach(b =>
    b.onclick = () => equipWeapon(Number(b.dataset.weapon)));
  renderBagPage();
  document.querySelectorAll("#quality-seg button").forEach(b =>
    b.classList.toggle("active", b.dataset.quality === qualityMode));
  $("menu-music-btn").textContent = $("music-btn").textContent;
  $("menu-music-btn").setAttribute("aria-pressed", audio.muted ? "false" : "true");
  $("music-btn").setAttribute("aria-pressed", audio.muted ? "false" : "true");
  $("menu-sfx-btn").textContent = sfxBank.muted ? "🔇 音效：關" : "🔊 音效：開";
  $("menu-sfx-btn").setAttribute("aria-pressed", sfxBank.muted ? "false" : "true");
  $("menu-flicker-btn").textContent = "減少閃爍：" + (reduceFlicker ? "開" : "自動");
  $("menu-flicker-btn").setAttribute("aria-pressed", reduceFlicker ? "true" : "false");
  renderSavePanel();
}
function showMenuTab(tab) {
  menuTab = tab;
  document.querySelectorAll(".menu-tabs button").forEach(b => {
    b.classList.toggle("active", b.dataset.tab === tab);
    b.setAttribute("aria-selected", b.dataset.tab === tab ? "true" : "false");
  });
  document.querySelectorAll(".menu-page").forEach(p =>
    p.classList.toggle("active", p.id === "page-" + tab));
  renderMenu();
}
function openMenu(tab = menuTab) {
  if (!started) return;
  openPanel("menu-panel");
  showMenuTab(tab);
}
function toggleMenu() {
  if ($("menu-panel").classList.contains("open")) closePanels();
  else openMenu();
}
document.querySelectorAll(".menu-tabs button").forEach(b =>
  b.onclick = () => showMenuTab(b.dataset.tab));
document.querySelectorAll("#quality-seg button").forEach(b => b.onclick = () => {
  qualityMode = QUALITY_MODES.includes(b.dataset.quality) ? b.dataset.quality : "auto";
  $("quality").value = qualityMode;
  if (qualityMode !== "auto") applyQuality(qualityMode);
  else applyQuality("high");
  scheduleSave("畫質設定");
  renderMenu();
});
$("menu-music-btn").onclick = async () => { await $("music-btn").onclick(); renderMenu(); };
$("menu-sfx-btn").onclick = () => {
  const m = sfxBank.setMuted(!sfxBank.muted);
  $("menu-sfx-btn").textContent = m ? "🔇 音效：關" : "🔊 音效：開";
  if (!m) sfxBank.play("confirm", { gain: 0.5 });
  scheduleSave("音效設定");
};
$("menu-flicker-btn").onclick = () => {
  reduceFlicker = !reduceFlicker;
  $("menu-flicker-btn").textContent = "減少閃爍：" + (reduceFlicker ? "開" : "自動");
  if (sharedSky) sharedSky.setReduceFlicker(reduceFlicker ? true : "auto");
  scheduleSave("閃爍設定");
};
$("map-btn").onclick = toggleMap;
$("menu-btn").onclick = toggleMenu;
document.querySelector(".minimap-wrap").addEventListener("click", toggleMap);
document.querySelector(".minimap-wrap").addEventListener("keydown", e => {
  if (e.code === "Enter" || e.code === "Space") { e.preventDefault(); toggleMap(); }
});


/* ---------- 武器系統＋傳送系統（參考第一層：attackProg 揮砍節奏、skillLight 光軌意象、
   teleportTo 落點表；本層以程序武器＋自製光弧落地，不複製第一層程式） ---------- */
const WEAPONS = [
  { id: "sword", name: "獵手單手劍", skill: "水平斬", color: 0x7dd3fc, dmg: [820, 1180], cd: 0.46, reach: 3.4 },
  { id: "rapier", name: "溪谷細劍", skill: "直線突刺", color: 0xf0abfc, dmg: [640, 940], cd: 0.34, reach: 3.7 },
  { id: "katana", name: "岩脊打刀", skill: "袈裟斬", color: 0xfbbf24, dmg: [980, 1420], cd: 0.58, reach: 3.5 }
];
let weaponIdx = 0, attackCdUntil = 0, swingStart = -9;
/* 武器背負狀態機（層主要求）：非使用狀態常駐斜背後背（劍柄朝右肩上、刀身貼背斜放），
   攻擊自動拔到右手，揮完約 3 秒無攻擊平滑收回後背；切換武器先背後、攻擊才拔。
   weaponBlend 0=後背、1=右手，拔劍 0.22s / 收劍 0.45s smoothstep 過渡，不瞬移。 */
let weaponMode = "back"; // back|draw|hand|sheath
let weaponBlend = 0, weaponTransFrom = 0, weaponTransStart = 0, weaponTransDur = 1;
let lastAttackAt = -99999;
function setWeaponMode(mode, now, dur) {
  weaponMode = mode;
  weaponTransFrom = weaponBlend;
  weaponTransStart = now;
  weaponTransDur = Math.max(1, dur);
}
const weaponGroup = new THREE.Group(); scene.add(weaponGroup);
const weaponMeshes = WEAPONS.map(w => {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0xd7dde6, roughness: 0.28, metalness: 0.85 });
  const gripM = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.9 });
  const guardM = new THREE.MeshStandardMaterial({ color: w.color, roughness: 0.4, metalness: 0.5,
    emissive: w.color, emissiveIntensity: 0.25 });
  const bladeLen = w.id === "rapier" ? 1.05 : 0.92;
  const blade = new THREE.Mesh(
    w.id === "rapier" ? new THREE.CylinderGeometry(0.008, 0.02, bladeLen, 8)
                      : new THREE.BoxGeometry(w.id === "katana" ? 0.035 : 0.055, bladeLen, 0.012), steel);
  blade.position.y = bladeLen / 2 + 0.16;
  if (w.id === "katana") blade.rotation.z = 0.06;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(w.id === "rapier" ? 0.012 : 0.03, 0.14, 6), steel);
  tip.position.y = bladeLen + 0.23;
  const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.025, 14), guardM);
  guard.position.y = 0.15;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.24, 10), gripM);
  grip.position.y = 0.02;
  g.add(blade, tip, guard, grip);
  g.visible = false;
  weaponGroup.add(g);
  return g;
});
weaponMeshes[0].visible = true;
// 劍技光弧（自製：環形扇面 additive，揮砍時亮起衰減）
const slashArc = new THREE.Mesh(
  new THREE.RingGeometry(1.1, 2.9, 28, 1, -0.5, 1.9),
  new THREE.MeshBasicMaterial({ color: WEAPONS[0].color, transparent: true, opacity: 0,
    side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
slashArc.rotation.order = "YXZ"; slashArc.renderOrder = 6;
scene.add(slashArc);
// 練習木樁（廣場東側訓練角＋北門外各一；命中浮字、HP 歸零重生）
const dummies = [];
function makeDummy(x, z, label) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.95 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.9, 10), wood);
  post.position.y = 0.95; post.castShadow = true;
  const cross = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.13, 0.13), wood);
  cross.position.y = 1.45;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xd9c49a, roughness: 1 }));
  head.position.y = 1.95;
  const target = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.06, 18),
    new THREE.MeshStandardMaterial({ color: 0xb03a2e, roughness: 0.8 }));
  target.rotation.x = Math.PI / 2; target.position.set(0, 1.35, 0.22);
  g.add(post, cross, head, target);
  scene.add(g);
  const d = { group: g, x, z, label, hp: 6000, maxHp: 6000, shake: 0 };
  dummies.push(d); return d;
}
makeDummy(20, 30, "訓練木樁"); makeDummy(24.5, 33, "訓練木樁"); makeDummy(9, -188, "北門外木樁") // 走廊淨通道外;
const floaters = [];
function damageFloater(x, y, z, text, color = "#ffd166") {
  const c = document.createElement("canvas"); c.width = 256; c.height = 96;
  const g = c.getContext("2d");
  g.font = "800 52px 'Noto Sans TC',sans-serif"; g.textAlign = "center";
  g.shadowColor = "rgba(0,0,0,.85)"; g.shadowBlur = 8;
  g.fillStyle = color; g.fillText(text, 128, 62);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(2.4, 0.9, 1); sp.position.set(x, y, z); sp.renderOrder = 8;
  scene.add(sp);
  floaters.push({ sp, born: performance.now() });
}
let _sfxCtx = null;
function sfx(freqA, freqB, dur = 0.16, gain = 0.05) {
  try {
    _sfxCtx = _sfxCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = _sfxCtx.createOscillator(), gn = _sfxCtx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(freqA, _sfxCtx.currentTime);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, freqB), _sfxCtx.currentTime + dur);
    gn.gain.setValueAtTime(gain, _sfxCtx.currentTime);
    gn.gain.exponentialRampToValueAtTime(0.0001, _sfxCtx.currentTime + dur);
    o.connect(gn).connect(_sfxCtx.destination);
    o.start(); o.stop(_sfxCtx.currentTime + dur);
  } catch (_) {}
}
function equipWeapon(idx, announce = true) {
  weaponIdx = ((idx % WEAPONS.length) + WEAPONS.length) % WEAPONS.length;
  weaponMeshes.forEach((m, i) => m.visible = i === weaponIdx);
  weaponMode = "back"; weaponBlend = 0; // 切換後先斜背後背，攻擊才拔
  slashArc.material.color.set(WEAPONS[weaponIdx].color);
  if (announce) { toast(`裝備：${WEAPONS[weaponIdx].name}（劍技《${WEAPONS[weaponIdx].skill}》）`);
    if (!sfxBank.play("confirm", { gain: 0.5 })) sfx(660, 990, 0.12, 0.04); }
  if ($("menu-panel").classList.contains("open")) renderMenu();
  if (announce) scheduleSave("切換武器");
  return WEAPONS[weaponIdx];
}
function attack() {
  if (!started || document.querySelector(".panel.open, .overlay-panel.open")) return null;
  const now = performance.now();
  const w = WEAPONS[weaponIdx];
  if (now < attackCdUntil) return null;
  attackCdUntil = now + w.cd * 1000;
  swingStart = now;
  lastAttackAt = now;
  if (weaponBlend < 1) setWeaponMode("draw", now, 220); // 攻擊自動拔劍到右手
  if (!sfxBank.play(w.id === "rapier" ? "thrust" : "slash", { gain: 0.55 })) sfx(1400, 300, 0.14, 0.035);
  const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
  let hit = null, hitDist = 1e9;
  for (const d of dummies) {
    const dx = d.x - player.pos.x, dz = d.z - player.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < w.reach && dist < hitDist &&
        (dx * fx + dz * fz) / Math.max(0.001, dist) > 0.3) { hit = d; hitDist = dist; }
  }
  let dmg = 0;
  if (inCave && boss) {
    dmg = Math.round(w.dmg[0] + Math.random() * (w.dmg[1] - w.dmg[0]));
    const res = boss.tryHit(player.pos.x, player.pos.z, w.reach, fx, fz, dmg);
    if (res) {
      if (!sfxBank.play("hit", { gain: 0.6 })) sfx(220, 90, 0.12, 0.06);
      return { weapon: w.id, hit: res.hit, dmg: res.dmg, weak: !!res.weak,
        bossHp: res.hp ?? null, killed: !!res.killed };
    }
    return { weapon: w.id, hit: null, dmg: 0 };
  }
  const monster = field ? field.nearestMonster(player.pos.x, player.pos.z, w.reach, fx, fz) : null;
  const monsterDist = monster
    ? Math.hypot(monster.pos.x - player.pos.x, monster.pos.z - player.pos.z) : 1e9;
  if (monster && monsterDist <= hitDist) {
    dmg = Math.round(w.dmg[0] + Math.random() * (w.dmg[1] - w.dmg[0]));
    const res = field.hitMonster(monster, dmg, player.pos.x, player.pos.z);
    if (!sfxBank.play("hit", { gain: 0.6 })) sfx(220, 90, 0.12, 0.06);
    return { weapon: w.id, hit: monster.spec.name, dmg, dummyHp: null,
      monster: monster.kind, monsterZone: monster.zone, monsterHp: res.hp, killed: res.killed };
  }
  if (hit) {
    dmg = Math.round(w.dmg[0] + Math.random() * (w.dmg[1] - w.dmg[0]));
    hit.hp -= dmg; hit.shake = 1;
    damageFloater(hit.x, 2.6, hit.z, String(dmg));
    if (!sfxBank.play("hit", { gain: 0.6 })) sfx(220, 90, 0.12, 0.06);
    if (hit.hp <= 0) {
      damageFloater(hit.x, 3.3, hit.z, "擊破！", "#7fd95e");
      toast(`${hit.label}被擊破，木樁重新立起（HP ${hit.maxHp}）`);
      hit.hp = hit.maxHp;
    }
  }
  return { weapon: w.id, hit: hit ? hit.label : null, dmg, dummyHp: hit ? hit.hp : null };
}
function updateWeapons(now) {
  const w = WEAPONS[weaponIdx];
  const p = Math.min(1, (now - swingStart) / 320); // 第一層 attackProg 0.32s 揮砍節奏
  const swinging = now - swingStart < 340;
  // 背負狀態機過渡（smoothstep 平滑，不瞬移跳變）
  const smooth = t => t * t * (3 - 2 * t);
  if (weaponMode === "draw") {
    const t = Math.min(1, (now - weaponTransStart) / weaponTransDur);
    weaponBlend = weaponTransFrom + (1 - weaponTransFrom) * smooth(t);
    if (t >= 1) { weaponBlend = 1; weaponMode = "hand"; }
  } else if (weaponMode === "hand" && now - lastAttackAt > 3000) {
    setWeaponMode("sheath", now, 450); // 揮完約 3 秒無攻擊自動收回後背
  } else if (weaponMode === "sheath") {
    const t = Math.min(1, (now - weaponTransStart) / weaponTransDur);
    weaponBlend = weaponTransFrom * (1 - smooth(t));
    if (t >= 1) { weaponBlend = 0; weaponMode = "back"; }
  }
  const k = weaponBlend;
  const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
  const rx = -fz, rz = fx; // 右手側（面向北時為東）
  const moving = player.speed > 0.05;
  const wp = player.walkPhase;
  const swayLat = moving ? Math.sin(wp) * 0.045 : Math.sin(now / 1100) * 0.008;
  const swayFwd = moving ? Math.cos(wp) * 0.055 : 0;
  const bobY = moving ? Math.abs(Math.sin(wp)) * 0.055 : Math.sin(now / 900) * 0.012;
  // 右手姿勢：握柄錨定右手（側 0.30m、高 0.88m、微前 0.06m）＋步態晃動（照舊）
  const handLat = 0.30 + swayLat, handFwd = 0.06 + swayFwd, handH = 0.88 + bobY;
  // 後背姿勢：握柄在右肩上（側 +0.20m、高 1.48m、背後 -0.27m），隨身體步態微 bob
  const backLat = 0.23 + (moving ? Math.sin(wp) * 0.012 : 0);
  const backFwd = -0.33, backH = 1.48 + bobY * 0.7;
  const lat = backLat + (handLat - backLat) * k;
  const fwd = backFwd + (handFwd - backFwd) * k;
  const hgt = backH + (handH - backH) * k;
  weaponGroup.position.set(player.pos.x + rx * lat + fx * fwd, hgt + player.pos.y,
    player.pos.z + rz * lat + fz * fwd);
  weaponGroup.rotation.set(0, player.yaw, 0, "YXZ");
  const m = weaponMeshes[weaponIdx];
  let handRot;
  if (swinging) { // 繞握柄旋轉揮砍，行走/跳躍中亦可（不鎖移動）
    const e = 1 - Math.pow(1 - p, 2);
    handRot = [-2.1 + e * 2.9, 0, 0.9 - e * 1.7];
  } else {
    handRot = [0.5 + (moving ? Math.cos(wp) * 0.16 : Math.sin(now / 1100) * 0.03), 0,
      0.35 + (moving ? Math.sin(wp) * 0.10 : 0)]; // 垂手持劍＋步態擺動
  }
  // 後背斜背：刀身貼背由右肩斜向左髖（group yaw 使 local x 與世界右向相反，
  // rotation.z≈-2.52 使 +y 刀身在世界座標指向左下；截圖實測校正）
  const backRot = [-0.14 + (moving ? Math.cos(wp) * 0.03 : 0), -0.18, -2.52];
  m.rotation.set(
    backRot[0] + (handRot[0] - backRot[0]) * k,
    backRot[1] + (handRot[1] - backRot[1]) * k,
    backRot[2] + (handRot[2] - backRot[2]) * k);
  slashArc.position.set(player.pos.x + fx * 0.6, 1.25 + player.pos.y, player.pos.z + fz * 0.6);
  slashArc.rotation.set(-1.05, player.yaw, swinging ? (1 - p) * 1.7 - 0.85 : 0);
  slashArc.material.opacity = swinging ? Math.sin(p * Math.PI) * 0.75 : 0;
  for (const d of dummies) {
    if (d.shake > 0) {
      d.shake = Math.max(0, d.shake - 0.06);
      d.group.rotation.z = Math.sin(now / 28) * 0.09 * d.shake;
    } else d.group.rotation.z = 0;
  }
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i], age = (now - f.born) / 1100;
    if (age >= 1) { scene.remove(f.sp); f.sp.material.map.dispose(); f.sp.material.dispose(); floaters.splice(i, 1); }
    else { f.sp.position.y += 0.016; f.sp.material.opacity = 1 - age * age; }
  }
}
// pointerdown 即觸發（不用 click）：搖桿按住行走時另一指點攻擊立即揮砍，邊走邊砍
for (const [id, fn, fb] of [["attack-btn", () => attack(), "攻擊"],
    ["weapon-btn", () => equipWeapon(weaponIdx + 1), "切換武器"],
    ["whistle-btn", () => blowWhistle(), "驅獸哨"],
    ["jump-btn", () => jump(), "跳躍"]]) {
  $(id).addEventListener("pointerdown", e => {
    e.preventDefault();
    const ok = fn();
    if (id === "jump-btn" && ok === false)
      keyFeedback("跳躍", player.grounded ? "面板開啟中" : "空中");
    else keyFeedback(fb, "已觸發");
  });
}

/* 傳送系統：落點表（第一層 teleportTo 做法）；第二期獵區落點移入各區場景內，
   獸王巢穴保留第三期標示 */
const TELEPORT_SPOTS = [
  { id: "plaza", name: "哨站鎮・轉移門廣場", sub: "安全圈中心", x: 0, z: 14, yaw: Math.PI },
  { id: "gateN", name: "北門（B 區・獸道草原）", sub: "城牆內側", x: 0, z: -160, yaw: Math.PI },
  { id: "gateNW", name: "西北門（A 區・疏林）", sub: "城牆內側", x: -113, z: -113, yaw: Math.PI * 0.75 },
  { id: "gateSW", name: "西南門（D 區・岩脊）", sub: "城牆內側", x: -113, z: 113, yaw: Math.PI * 0.25 },
  { id: "zoneA", name: "A 區・疏林（松林）", sub: "獵區內落點・Lv.46–47・獸道守望會", zone: "A", x: -165, z: -158, yaw: -2.332 },
  { id: "zoneB", name: "B 區・獸道草原", sub: "獵區內落點・Lv.46–48・獸道攻略團", zone: "B", x: 0, z: -228, yaw: Math.PI },
  { id: "zoneC", name: "C 區・溪谷", sub: "獵區內落點・Lv.47–49・銀背水鹿棲地", zone: "C", x: 165, z: -158, yaw: 2.332 },
  { id: "zoneD", name: "D 區・岩脊", sub: "獵區內落點・Lv.48–50・秘銀礦脈", zone: "D", x: -161, z: 161, yaw: -0.785 },
  { id: "zoneE", name: "E 區・古森邊緣（禁獵）", sub: "獵區內落點・Lv.49–50・禁獵緩衝帶", zone: "E", x: 64, z: 219, yaw: 0.284 },
  { id: "lair", name: "獸王巢穴前", sub: "E 區南緣岩門（裂蹄加爾姆）", x: LAIR_GATE.x, z: LAIR_GATE.z - 9, yaw: 0 }
];
function openTeleport() {
  const wrap = $("teleport-choices");
  wrap.innerHTML = "";
  for (const spot of TELEPORT_SPOTS) {
    const b = document.createElement("button");
    b.type = "button";
    b.innerHTML = `${spot.name}<small>${spot.sub}</small>`;
    b.onclick = () => teleportToSpot(spot.id);
    wrap.appendChild(b);
  }
  const close = document.createElement("button");
  close.type = "button"; close.className = "ghost"; close.textContent = "離開";
  close.onclick = closePanels;
  wrap.appendChild(close);
  openPanel("teleport-panel");
}
function teleportToSpot(id) {
  const spot = TELEPORT_SPOTS.find(s => s.id === id);
  if (!spot) return null;
  closePanels();
  const flash = $("teleport-flash");
  flash.classList.remove("go"); void flash.offsetWidth; flash.classList.add("go");
  if (!sfxBank.play("teleport", { gain: 0.7 })) {
    sfx(523, 1568, 0.5, 0.05);
    setTimeout(() => sfx(784, 2093, 0.45, 0.04), 140);
  }
  player.pos.set(spot.x, groundHeightAt(spot.x, spot.z), spot.z); player.vy = 0; player.grounded = true;
  player.yaw = spot.yaw;
  camYaw = spot.yaw + Math.PI;
  if (spot.zone && field) field.maybeLoadGlbs(); // 進獵區延遲載入魔物 GLB
  if (!spot.zone) showZoneBanner(spot.name, "TELEPORT ／ 第 34 層");
  // 獵區落點由主迴圈獵區判定顯示區名/指數橫幅
  scheduleSave("傳送");
  return { id: spot.id, x: spot.x, z: spot.z };
}

/* ---------- 共用模組接入：鍛造 S20（圖克工坊）＋ Shared Sky v0.3 ＋ SoundForge ----------
   鍛造：docs/shared/forge/forge.js createForge（純邏輯無 UI，UI 本層自建）
   天空：docs/shared/sky/sky-render.js AincradSky + sky-core AincradClock（JST 同步）
   音效：sfx.js 薄 bank 引用 floor-001 global SoundForge ogg（CC BY-SA 4.0）
   reduce_glb（S23）為 Blender 離線工具、非 runtime，本層零二進位不適用（見 PR 說明）。 */

/* 背包（鍛造 inventory 轉接層；Col 為可堆疊物品 col） */
const MATERIALS = {
  leather: { name: "獸皮革", price: 180 },
  "earth-dragon-scale": { name: "地龍鱗片", price: 1150 },   // economy.md 收購帶 900–1,400 中值
  "highland-mithril": { name: "高地秘銀", price: 2200 },      // 1,800–2,600 中值
  "ancient-amber-resin": { name: "古森琥珀樹脂", price: 1500 }, // 1,200–1,800 中值
  "beastking-scale": { name: "獸王鱗甲碎片", price: 4200, noBuy: true }, // Boss 掉落，圖克不販售
  "cracked-hoof-shard": { name: "裂蹄碎片", price: 5600, noBuy: true } // Boss 掉落，圖克不販售
};
const LA_ITEM = { id: "cracked-hoof-throwers", name: "裂蹄投擲刃組" }; // LA 獎勵（收藏呈現，投擲後續批）
const inventory = { col: 0 }; // 共用存檔載入後填入；新玩家 Col 0
function invCount(id) { return inventory[id] || 0; }
const invAdapter = {
  count: id => invCount(id),
  add(id, n) { inventory[id] = invCount(id) + n; return true; },
  remove(id, n) { if (invCount(id) < n) return false; inventory[id] -= n; return true; }
};
/* 背包格位（2026-12-26 層主核准新增）：初始 20 格、同種素材疊加一格上限 99
   （超過自動占新格）、訂製裝備每件 1 格、Col 為貨幣不占格。掉落自動入包；
   滿格時進「待拾清單」暫存不遺失，騰出空間後於背包頁一鍵領取。擴充在
   圖克工坊購買：+10 格遞增價 500→1000→2000→4000，上限 60 格。
   格位由 inventory 計數推導（單一真相來源，鍛造扣料自動一致）；
   舊存檔無 bag 欄位時素材計數直接遷移，超量部分轉待拾不遺失。 */
const BAG_STACK = 99, BAG_MAX = 60;
const BAG_EXPAND_PRICE = { 20: 500, 30: 1000, 40: 2000, 50: 4000 };
const bag = { capacity: 20, pending: [] }; // pending: [{id, n}] 待拾掉落
function bagSlotsUsed() {
  let used = forgeGear().length + (invCount(LA_ITEM.id) > 0 ? 1 : 0);
  for (const id of Object.keys(MATERIALS))
    if (invCount(id) > 0) used += Math.ceil(invCount(id) / BAG_STACK);
  return used;
}
function bagRoomFor(id) { // 該素材還能入包的數量（現有疊格餘量＋空格×99）
  const cur = invCount(id);
  const stackRoom = cur > 0 ? Math.ceil(cur / BAG_STACK) * BAG_STACK - cur : 0;
  return stackRoom + Math.max(0, bag.capacity - bagSlotsUsed()) * BAG_STACK;
}
function bagAdd(id, n) { // 入包；滿格餘量進待拾。回傳 {added, pending}
  const added = Math.min(n, bagRoomFor(id));
  if (added > 0) inventory[id] = invCount(id) + added;
  const rest = n - added;
  if (rest > 0) {
    const p = bag.pending.find(x => x.id === id);
    if (p) p.n += rest; else bag.pending.push({ id, n: rest });
  }
  return { added, pending: rest };
}
function bagClaimPending() { // 騰出空間後領取待拾（能領多少領多少）
  let claimed = 0;
  for (const p of bag.pending) {
    const take = Math.min(p.n, bagRoomFor(p.id));
    if (take > 0) { inventory[p.id] = invCount(p.id) + take; p.n -= take; claimed += take; }
  }
  bag.pending = bag.pending.filter(p => p.n > 0);
  if (claimed > 0) { toast(`待拾掉落已入背包 ×${claimed}`); scheduleSave("領取待拾"); }
  else toast("背包仍滿——先丟棄素材或到圖克工坊擴充背包");
  renderMenu(); if ($("forge-panel").classList.contains("open")) renderForge();
  return claimed;
}
function bagDiscard(id, n) {
  const drop = Math.min(n, invCount(id));
  if (drop <= 0) return 0;
  inventory[id] -= drop;
  toast(`丟棄 ${MATERIALS[id]?.name || id} ×${drop}`);
  scheduleSave("丟棄素材");
  renderMenu();
  return drop;
}
function bagExpandPrice() { return BAG_EXPAND_PRICE[bag.capacity] ?? null; }
function expandBag() { // 圖克工坊購買擴充
  const price = bagExpandPrice();
  if (price === null) { toast(`背包已達上限 ${BAG_MAX} 格`); return { ok: false, reason: "max" }; }
  if (invCount("col") < price) {
    sfxBank.play("denied", { gain: 0.5 });
    toast(`Col 不足：擴充背包需 ${price.toLocaleString()} Col`);
    return { ok: false, reason: "missing-col" };
  }
  inventory.col -= price;
  bag.capacity += 10;
  sfxBank.play("pickup", { gain: 0.5 });
  toast(`背包擴充完成：${bag.capacity} 格（-${price.toLocaleString()} Col）`);
  scheduleSave("背包擴充");
  renderForge(); if ($("menu-panel").classList.contains("open")) renderMenu();
  return { ok: true, capacity: bag.capacity, col: inventory.col };
}
function applyBagData(data) { // 讀檔/舊檔遷移：容量與待拾還原，超量素材轉待拾不遺失
  bag.capacity = [20, 30, 40, 50, 60].includes(data?.capacity) ? data.capacity : 20;
  bag.pending = Array.isArray(data?.pending)
    ? data.pending.filter(p => MATERIALS[p?.id] && p.n > 0)
        .map(p => ({ id: p.id, n: Math.floor(p.n) })) : [];
  // 舊存檔素材量可能超過容量：先把容量自動抬到容得下（上限 60，免費遷移），
  // 仍超量者把超出疊格的素材轉入待拾，總量不遺失。
  const used = bagSlotsUsed();
  if (used > bag.capacity)
    bag.capacity = Math.min(BAG_MAX, Math.max(bag.capacity, Math.ceil(used / 10) * 10));
  for (const id of Object.keys(MATERIALS)) {
    while (bagSlotsUsed() > bag.capacity && invCount(id) > 0) {
      const excess = Math.min(invCount(id), BAG_STACK);
      inventory[id] -= excess;
      const p = bag.pending.find(x => x.id === id);
      if (p) p.n += excess; else bag.pending.push({ id, n: excess });
    }
  }
}
let bagFilter = "all"; // all/material/consumable/equipment
function renderBagPage() {
  const el = $("page-bag"); if (!el) return;
  const used = bagSlotsUsed();
  const stacks = [];
  for (const [id, m] of Object.entries(MATERIALS)) {
    let left = invCount(id);
    while (left > 0) { const n = Math.min(BAG_STACK, left); stacks.push({ id, name: m.name, n, cat: "material" }); left -= n; }
  }
  if (invCount(LA_ITEM.id) > 0)
    stacks.push({ id: LA_ITEM.id, name: LA_ITEM.name, n: 1, cat: "equipment",
      sub: "LA 獎勵・投擲機制後續批" });
  for (const g of forgeGear())
    stacks.push({ id: g.uid, name: ARMOR_DEFS[g.base].name + (g.level ? " +" + g.level : ""),
      n: 1, cat: "equipment", sub: `耐久 ${Math.ceil(g.durability)}/${g.maxDurability}` });
  const shown = stacks.filter(s => bagFilter === "all" || s.cat === bagFilter);
  const cells = shown.map(s =>
    `<div class="bag-cell"><b>${escapeHtml(s.name)}</b><span class="bag-n">×${s.n}</span>` +
    `<span class="bag-cat">${s.cat === "material" ? "素材" : "裝備"}${s.sub ? "・" + s.sub : ""}</span>` +
    (s.cat === "material"
      ? `<span class="bag-acts"><button type="button" class="equip-btn" data-discard1="${s.id}">丟1</button>` +
        `<button type="button" class="equip-btn" data-discardall="${s.id}">丟全部</button></span>` : "") +
    `</div>`).join("");
  const emptyCells = bagFilter === "all"
    ? Array.from({ length: Math.max(0, bag.capacity - used) },
        () => `<div class="bag-cell empty"></div>`).join("") : "";
  const pendingLine = bag.pending.length
    ? `<div class="side-label">待拾掉落（背包滿格暫存，不會遺失）</div>` +
      bag.pending.map(p => `<div class="kv"><b>${MATERIALS[p.id].name}</b><span class="val">× ${p.n}</span></div>`).join("") +
      `<button type="button" class="equip-btn" id="bag-claim">領取待拾（需先騰出格位）</button>` : "";
  el.innerHTML =
    `<div class="side-label">背包 ${used} / ${bag.capacity} 格（同種素材疊加一格上限 ${BAG_STACK}，Col 不占格）</div>` +
    `<div class="kv"><b>Col</b><span class="val">${invCount("col").toLocaleString()}</span></div>` +
    `<div class="bag-filters">${[["all", "全部"], ["material", "素材"], ["consumable", "消耗"], ["equipment", "裝備"]]
      .map(([k, label]) => `<button type="button" class="equip-btn${bagFilter === k ? " active" : ""}" data-bagfilter="${k}">${label}</button>`).join("")}</div>` +
    (shown.length || emptyCells
      ? `<div class="bag-grid">${cells}${emptyCells}</div>`
      : `<p class="map-note">${bagFilter === "consumable" ? "尚無消耗品。" : "背包是空的——出城獵區擊破魔物，掉落素材會自動入包。"}</p>`) +
    pendingLine +
    `<p class="map-note">擴充背包（+10 格，上限 ${BAG_MAX} 格）在圖克工坊購買：20→30 格 500 Col、30→40 格 1,000 Col、40→50 格 2,000 Col、50→60 格 4,000 Col。滿格時掉落進待拾清單暫存，不會遺失。</p>`;
  el.querySelectorAll("[data-bagfilter]").forEach(b =>
    b.onclick = () => { bagFilter = b.dataset.bagfilter; renderBagPage(); });
  el.querySelectorAll("[data-discard1]").forEach(b =>
    b.onclick = () => bagDiscard(b.dataset.discard1, 1));
  el.querySelectorAll("[data-discardall]").forEach(b =>
    b.onclick = () => bagDiscard(b.dataset.discardall, invCount(b.dataset.discardall)));
  const claim = $("bag-claim");
  if (claim) claim.onclick = () => bagClaimPending();
}
const ARMOR_DEFS = {
  "f34-hunter-leather": { name: "獵手皮甲", def: 42 },
  "f34-scale-weave": { name: "鱗紋獵甲", def: 68 },
  "f34-mithril-scale": { name: "秘銀鑲鱗甲", def: 96 },
  "f34-beastking-scale": { name: "獸王鱗甲", def: 128 }
};
const FORGE_RECIPES = [
  { id: "tuke-hunter-leather", name: "獵手皮甲", fee: 600, def: 42,
    inputs: { leather: 3, "earth-dragon-scale": 1 },
    output: { equipment: { base: "f34-hunter-leather", maxDurability: 120 } },
    desc: "獸皮革鞣製＋鱗片護心，散人入門甲。" },
  { id: "tuke-scale-weave", name: "鱗紋獵甲", fee: 1200, def: 68,
    inputs: { leather: 3, "earth-dragon-scale": 2, "ancient-amber-resin": 1 },
    output: { equipment: { base: "f34-scale-weave", maxDurability: 180 } },
    desc: "鱗片交織、樹脂封邊，獸道獵團制式。" },
  { id: "tuke-mithril-scale", name: "秘銀鑲鱗甲", fee: 2400, def: 96,
    inputs: { leather: 2, "earth-dragon-scale": 2, "highland-mithril": 1, "ancient-amber-resin": 1 },
    output: { equipment: { base: "f34-mithril-scale", maxDurability: 260 } },
    desc: "秘銀絲鑲邊的鱗甲，圖克壓箱手藝。" },
  { id: "tuke-beastking-scale", name: "獸王鱗甲", fee: 3600, def: 128,
    inputs: { "beastking-scale": 2, "cracked-hoof-shard": 1, "ancient-amber-resin": 1 },
    output: { equipment: { base: "f34-beastking-scale", maxDurability: 340 } },
    desc: "裂蹄加爾姆鱗甲碎片與裂蹄碎片鍛成，圖克聽了都要先坐下。" }
];
let forgeInitPromise = null;
function initForge() { // M8: 冪等——併發呼叫共用同一 promise，成功後直接回狀態
  if (forge) return Promise.resolve(forgeState);
  if (forgeInitPromise) return forgeInitPromise;
  forgeInitPromise = initForgeOnce().finally(() => { forgeInitPromise = null; });
  return forgeInitPromise;
}
async function initForgeOnce() {
  if (forge) return forgeState;
  try {
    const { createForge } = await import("../../shared/forge/forge.js");
    forge = createForge({
      recipes: FORGE_RECIPES.map(({ id, inputs, fee, output }) => ({ id, inputs, fee, output })),
      inventory: invAdapter,
      rng: Math.random,
      workshopId: "f34-tuke",
      currency: "col",
      enhance: { rates: [0.9, 0.75, 0.6], cost: lv => ({ inputs: {}, fee: 400 * lv }), onFail: "keep", failWear: 4 },
      repair: { costPerPoint: 6, brokenMultiplier: 1.5 }
    });
    forgeState = "ok";
    if (!emptyForgeData) { try { emptyForgeData = structuredClone(forge.toJSON()); } catch (_) {} }
    if (pendingForgeData) {
      try { // H2: 壞 gear 不讓 forge.load 例外拖垮初始化
        const r = forge.load(structuredClone(pendingForgeData));
        if (!r || r.ok === false) notice("存檔防具還原失敗（鍛造模組版本不符），其餘存檔照常：" + (r?.reason || "unknown"), true);
      } catch (e) { notice("存檔防具還原失敗，其餘存檔照常：" + e.message, true); }
      pendingForgeData = null;
    }
  } catch (e) {
    forgeState = "error: " + e.message;
    notice("鍛造共用模組載入失敗，工坊訂製暫停：" + e.message, true);
  }
  return forgeState;
}
function forgeGear() {
  // H2: gear 可能來自存檔（未驗證）——base 不在 ARMOR_DEFS、非物件者跳過不 crash，
  // level/durability clamp、uid 轉字串截斷（進 innerHTML/屬性時再 escapeHtml）
  let raw;
  try { raw = forge ? forge.list() : pendingForgeData?.gear; } catch (_) { return []; }
  const list = Array.isArray(raw) ? raw : isPlainObj(raw) ? Object.values(raw) : [];
  const out = [];
  for (const g of list.slice(0, 100)) {
    if (!isPlainObj(g) || !Object.prototype.hasOwnProperty.call(ARMOR_DEFS, g.base)) continue;
    const maxDurability = Number.isFinite(g.maxDurability)
      ? Math.max(1, Math.min(100000, g.maxDurability)) : 1;
    out.push({
      base: g.base,
      uid: String(g.uid ?? "").slice(0, 80),
      level: Number.isFinite(g.level) ? Math.max(0, Math.min(3, Math.floor(g.level))) : 0,
      durability: Number.isFinite(g.durability)
        ? Math.max(0, Math.min(maxDurability, g.durability)) : maxDurability,
      maxDurability,
      broken: g.broken === true
    });
  }
  return out;
}
function isPlainObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
function craftArmor(recipeId) {
  if (!forge) return { ok: false, reason: "forge-unavailable" };
  // 訂製成品占 1 格：先算扣料後淨格位，滿格擋下不扣料
  const recipe = FORGE_RECIPES.find(x => x.id === recipeId);
  if (recipe) {
    let usedAfter = forgeGear().length + 1;
    for (const id of Object.keys(MATERIALS)) {
      const left = invCount(id) - (recipe.inputs[id] || 0);
      if (left > 0) usedAfter += Math.ceil(left / BAG_STACK);
    }
    if (usedAfter > bag.capacity) {
      sfxBank.play("denied", { gain: 0.5 });
      toast(`背包已滿（${bagSlotsUsed()}/${bag.capacity} 格）——訂製成品無處放，先丟棄素材或擴充背包`);
      return { ok: false, reason: "bag-full" };
    }
  }
  const r = forge.craft(recipeId, { maker: "圖克・皮" });
  if (r.ok) {
    sfxBank.play("anvil", { gain: 0.7 });
    setTimeout(() => sfxBank.play("quench", { gain: 0.55 }), 450);
    setTimeout(() => sfxBank.play("pickup", { gain: 0.5 }), 900);
    toast(`訂製完成：${ARMOR_DEFS[r.equipment?.base]?.name || "防具"}（${String(r.uid ?? "").slice(0, 80)}）`);
  } else {
    sfxBank.play("denied", { gain: 0.5 });
    toast(r.reason === "missing" ? "素材或 Col 不足——先向圖克買素材" : "訂製失敗：" + r.reason);
  }
  renderForge(); if ($("menu-panel").classList.contains("open")) renderMenu();
  scheduleSave("鍛造訂製");
  return r;
}
function buyMaterial(id) {
  const m = MATERIALS[id]; if (!m) return { ok: false };
  if (bagRoomFor(id) < 1) { // 滿格不扣款擋下（掉落才進待拾，購買不暫存）
    sfxBank.play("denied", { gain: 0.5 });
    toast(`背包已滿（${bagSlotsUsed()}/${bag.capacity} 格）——先丟棄素材或擴充背包再買`);
    return { ok: false, reason: "bag-full" };
  }
  if (invCount("col") < m.price) { sfxBank.play("denied", { gain: 0.5 }); toast("Col 不足"); return { ok: false, reason: "missing-col" }; }
  inventory.col -= m.price; inventory[id] = invCount(id) + 1;
  sfxBank.play("pickup", { gain: 0.5 });
  toast(`購入 ${m.name} ×1（${m.price.toLocaleString()} Col）`);
  renderForge(); scheduleSave("買素材");
  return { ok: true, id, count: inventory[id], col: inventory.col };
}
function enhanceArmor(uid) {
  if (!forge) return { ok: false, reason: "forge-unavailable" };
  const r = forge.enhance(uid, {});
  sfxBank.play(r.ok && r.success ? "anvil" : "denied", { gain: 0.65 });
  toast(r.ok ? (r.success ? `強化成功 +${r.level}` : "強化失敗（不降級，耐久磨損）") : "強化失敗：" + r.reason);
  renderForge(); scheduleSave("防具強化"); return r;
}
function repairArmor(uid) {
  if (!forge) return { ok: false, reason: "forge-unavailable" };
  const cost = forge.repairCost(uid);
  const r = forge.repair(uid, {});
  sfxBank.play(r.ok ? "anvil" : "denied", { gain: 0.6 });
  toast(r.ok ? `修理完成（${cost} Col）` : "修理失敗：" + r.reason);
  renderForge(); scheduleSave("防具修理"); return r;
}
function renderForge() {
  const wrap = $("forge-body"); if (!wrap) return;
  const invLine = `<div class="kv"><b>Col</b><span class="val">${invCount("col").toLocaleString()}</span></div>` +
    Object.entries(MATERIALS).map(([id, m]) =>
      `<div class="kv"><b>${m.name} ×${invCount(id)}</b>${m.noBuy
        ? '<span class="val">Boss 掉落</span>'
        : `<button type="button" class="equip-btn" data-buy="${id}">買 1（${m.price.toLocaleString()} Col）</button>`}</div>`).join("");
  const recipes = FORGE_RECIPES.map(r => {
    const need = Object.entries(r.inputs).map(([id, n]) =>
      `${MATERIALS[id].name}×${n}${invCount(id) >= n ? "" : "（缺）"}`).join("＋");
    const can = forge && Object.entries(r.inputs).every(([id, n]) => invCount(id) >= n) && invCount("col") >= r.fee;
    return `<div class="item-row"><div class="item-ico">甲</div><div>
      <div class="q-head"><b>${r.name}</b><span class="pill amber">防禦 ${r.def}</span>
      <button type="button" class="equip-btn" data-craft="${r.id}" ${can ? "" : "disabled"}>訂製（工錢 ${r.fee.toLocaleString()} Col）</button></div>
      <p>${r.desc}<br>素材：${need}</p></div></div>`;
  }).join("");
  const gear = forgeGear().map(g =>
    `<div class="item-row"><div class="item-ico">甲</div><div>
      <div class="q-head"><b>${ARMOR_DEFS[g.base].name}${g.level ? " +" + g.level : ""}</b>
      <span class="pill ${g.broken ? "off" : "on"}">耐久 ${Math.ceil(g.durability)}/${g.maxDurability}</span>
      <button type="button" class="equip-btn" data-enhance="${escapeHtml(g.uid)}">強化</button>
      <button type="button" class="equip-btn" data-repair="${escapeHtml(g.uid)}">修理</button></div>
      <p>${escapeHtml(g.uid)}・防禦 ${ARMOR_DEFS[g.base].def + g.level * 6}</p></div></div>`).join("");
  const expandPrice = bagExpandPrice();
  const expandLine = `<div class="kv"><b>背包 ${bagSlotsUsed()} / ${bag.capacity} 格</b>` +
    (expandPrice !== null
      ? `<button type="button" class="equip-btn" id="bag-expand">擴充 +10 格（${expandPrice.toLocaleString()} Col）</button>`
      : `<span class="val">已達上限 ${BAG_MAX} 格</span>`) + `</div>` +
    `<p class="map-note">背包擴充在圖克工坊購買：+10 格遞增價 500→1,000→2,000→4,000 Col，上限 ${BAG_MAX} 格。滿格時掉落進待拾清單暫存不遺失，選單「背包」頁領取。</p>`;
  wrap.innerHTML =
    `<p class="map-note">「皮不會說謊，秤會。素材帶獵照印記我才收——磨邊鱗別拿來。」初始背包為 demo 訂製體驗素材；素材售價依 economy.md 收購帶中值。</p>` +
    `<div class="side-label">背包擴充（圖克工坊）</div>${expandLine}` +
    `<div class="side-label">背包／向圖克買素材</div>${invLine}` +
    `<div class="side-label">訂製防具</div>${recipes}` +
    (gear ? `<div class="side-label">已訂製（強化成功率 90/75/60%，失敗不降級）</div>${gear}` : "");
  const expandBtn = wrap.querySelector("#bag-expand");
  if (expandBtn) expandBtn.onclick = () => expandBag();
  wrap.querySelectorAll("[data-buy]").forEach(b => b.onclick = () => buyMaterial(b.dataset.buy));
  wrap.querySelectorAll("[data-craft]").forEach(b => b.onclick = () => craftArmor(b.dataset.craft));
  wrap.querySelectorAll("[data-enhance]").forEach(b => b.onclick = () => enhanceArmor(b.dataset.enhance));
  wrap.querySelectorAll("[data-repair]").forEach(b => b.onclick = () => repairArmor(b.dataset.repair));
}
async function openForge() {
  await initForge();
  renderForge();
  openPanel("forge-panel");
  sfxBank.play("swipe", { gain: 0.45 });
}

/* ---------- 第二期獵區初始化（field.js） ----------
   擊殺→獵壓累積進 ecology.kills（告示板結算反映）＋掉落素材進背包；
   E 禁獵區擊殺警告、無掉落、聲望懲罰提示；魔物反擊扣玩家 HP（安全區不追入）。 */
function onMonsterKilled(m) {
  if (m.zone === "E") {
    flags.flag_f034_e_nohunt_violations = (flags.flag_f034_e_nohunt_violations || 0) + 1;
    toast(`⚠ E 區禁獵：擊殺${m.spec.name}無經驗、無掉落——獵照印記已記錄，聲望受損（違規 ${flags.flag_f034_e_nohunt_violations} 次）`, 5600);
    if (!sfxBank.play("denied", { gain: 0.55 })) sfx(220, 110, 0.25, 0.05);
    scheduleSave("E區違規");
    return;
  }
  ecology.kills[m.zone] += m.spec.weight;
  let dropId = "leather", dropN = 1;
  const roll = Math.random();
  if (m.zone === "D" && roll < 0.2) dropId = "highland-mithril";
  else if (m.zone === "D" && roll < 0.62) dropId = "earth-dragon-scale";
  else if ((m.kind === "wolf" || m.kind === "reedwolf") && roll < 0.32) dropId = "earth-dragon-scale";
  else if (m.kind === "flytrap" && roll < 0.38) dropId = "ancient-amber-resin";
  else if (m.kind === "boar" && roll < 0.3) dropN = 2;
  const got = bagAdd(dropId, dropN); // 自動入包；滿格餘量進待拾暫存不遺失
  toast(got.pending > 0
    ? `⚠ 背包已滿（${bagSlotsUsed()}/${bag.capacity} 格）：${MATERIALS[dropId].name} ×${got.pending} 進待拾清單暫存，不會遺失——騰出格位後到選單「背包」領取，或去圖克工坊擴充`
    : `擊破${m.spec.name}：${MATERIALS[dropId].name} ×${dropN} 入背包・${m.zone} 區獵壓 +${m.spec.weight}（告示板結算反映）`, 5600);
  if (!sfxBank.play("pickup", { gain: 0.5 })) sfx(880, 1320, 0.14, 0.04);
  syncEcologyUI();
  scheduleSave("擊殺掉落");
}
function onPlayerHit(dmg, m) {
  if (!started || document.querySelector(".panel.open, .overlay-panel.open")) return;
  if (m?.spec?.name === "roar-stun") { playerStunUntil = performance.now() + 2000; return; }
  setPlayerHp(playerHp - dmg);
  damageFloater(player.pos.x, 2.5, player.pos.z, "-" + dmg, "#ff8a7a");
  if (!sfxBank.play("hit", { gain: 0.5 })) sfx(160, 70, 0.16, 0.06);
  if (playerHp <= 0) {
    toast(inCave
      ? "HP 歸零——轉移門緊急回收回哨站鎮廣場，獸王重置（生態不變、無死亡懲罰）"
      : "HP 歸零——轉移門緊急回收回哨站鎮廣場（demo 不設死亡懲罰）", 5600);
    setPlayerHp(PLAYER_MAX_HP / 2);
    if (field) for (const mon of field.monsters) mon.aggro = false;
    if (inCave) exitLair("death");
    else {
      player.pos.set(0, 0, 14); player.vy = 0; player.grounded = true;
      showZoneBanner("哨站鎮・安全圈", "INNER AREA ／ 緊急回收");
    }
  }
}
field = buildField(THREE, scene, {
  ecology, player, flags,
  colliders: town.colliders, gates: CITY_GATES, fenceR: FENCE_R,
  shelterPos: { x: LANDMARKS.record.x + 7, z: LANDMARKS.record.z + 5 },
  toast, notice,
  floater: damageFloater,
  onKill: onMonsterKilled,
  onPlayerHit,
  loadSharedModel,
  getQualityMode: () => qualityMode,
  getQualityLevel: () => qualityLevel
});
field.setQuality(qualityLevel);
/* ---------- 第三期批一：獸王巢穴（boss.js） ----------
   入口 E 區南緣岩門 (75,332)，進門傳送獨立岩窟（偏移座標、互斥顯示）；
   批一以第一幕獵照為門檻（主線二幕抉擇批二接），路線進門嗅聞即時判定。
   窟內回復採喘息窗緩回（階段轉換 5 秒 900/s），不做消耗品（層主可改）。 */
function setWorldVisible(v) {
  if (town.group) town.group.visible = v;
  if (field) field.group.visible = v;
  for (const npc of npcs) npc.fig.group.visible = v;
  for (const d of dummies) d.group.visible = v;
}
function updateBossHud() {
  const hud = $("boss-hud"); if (!hud || !boss) return;
  const st = boss.stats();
  hud.hidden = !inCave;
  if (!inCave) return;
  $("boss-name").textContent = BOSS_NAME;
  const seg = 5, frac = Math.max(0, st.hp / st.maxHp);
  const bars = hud.querySelectorAll(".boss-seg i");
  bars.forEach((bar, i) => {
    const lo = (seg - 1 - i) / seg, hi = (seg - i) / seg;
    bar.style.width = Math.max(0, Math.min(1, (frac - lo) / (hi - lo))) * 100 + "%";
  });
  $("boss-sub").textContent =
    `Phase ${st.phase}・路線 ${st.route || "-"}・HP ${st.hp.toLocaleString()} / ${st.maxHp.toLocaleString()}` +
    (st.minions ? `・護王獸 ×${st.minions}` : "") +
    (boss.breather ? "・喘息窗緩回中" : "") +
    `・驅獸哨 ${st.whistleCdRemain > 0 ? "冷卻 " + st.whistleCdRemain + "s" : "可用（Q／哨鈕）"}（已吹 ${st.whistleUses} 次，第 3 次失效）`;
  const wb = $("whistle-btn");
  if (wb) { wb.hidden = !inCave; wb.textContent = st.whistleCdRemain > 0 ? `哨 ${st.whistleCdRemain}` : "驅獸哨"; }
}

/* ---------- SAO 式魔物旁跟隨血條（DOM 投影） ----------
   參考 SAO：菱形游標＋名稱/Lv＋細長血條貼在魔物旁，隨移動與鏡頭每幀投影更新。
   Boss 5 段弧形疊條（上長下短）；一般魔物單條微弧，仇恨/受傷才顯示（滿血未戰隱藏）；距離淡出、螢幕外隱藏、
   近右緣自動翻到左側。頂部 Boss HUD 降為底部小資訊條（Phase/路線/哨冷卻），血量以旁邊為主。 */
const MOB_LEVEL = { boar: 48, wolf: 52, reedwolf: 51, flytrap: 54 };
const hpBarPool = [];
let hpBarState = [];
/* 弧形血條（層主參考圖）：多段弧帶環繞魔物側邊，第一條最長、往下逐條變短，
   斜切端＋半透明邊框；翻邊時 SVG 鏡像，弧向與填充起點一併換邊。 */
const HP_BOSS_LENS = [238, 220, 200, 178, 154]; // 第 1→5 條由長變短
const HP_BOSS_X0 = [20, 17, 14, 11, 8];         // 左端逐條內縮，疊出環繞弧勢
const HP_MOB_LENS = [132];
const HP_COLORS = { // [高光, 主色, 暗部]
  green: ["#c9f7ae", "#69d84f", "#2f9e2e"],
  yellow: ["#fff0b3", "#f5c542", "#c47f0a"],
  red: ["#ffc4ae", "#e8452c", "#9c1c10"],
};
function hpArcPath(x0, len, y, h, f) {
  if (f <= 0) return "";
  const bow = len * 0.03;                       // 弧度：中段隆起、右端下垂
  const x1f = x0 + len, x1 = x0 + len * f;
  const cx = (x0 + x1f) / 2;
  const t = f, mt = 1 - t;                      // 二次貝茲在 t 處的 y（填充端沿弧走）
  const yTop = mt * mt * (y + 2.5) + 2 * t * mt * (y - bow) + t * t * (y + bow * 0.8);
  const slantL = Math.min(7, len * f * 0.4), slantR = Math.min(6, len * f * 0.4);
  const r2 = n => Math.round(n * 10) / 10;
  return `M${r2(x0 + slantL)},${r2(y + 2.5)} Q${r2(cx)},${r2(y - bow)} ${r2(x1)},${r2(yTop)}` +
    ` L${r2(x1 - slantR)},${r2(yTop + h)} Q${r2(cx)},${r2(y + h - bow)} ${r2(x0)},${r2(y + h + 2.5)} Z`;
}
function hpBarEl(i) {
  if (!hpBarPool[i]) {
    const el = document.createElement("div");
    el.className = "hpbar";
    let segs = "";
    for (let k = 0; k < 5; k++)
      segs += `<path class="hpbar-bg"></path><path class="hpbar-fill" fill="url(#hpgrad${i})"></path>`;
    el.innerHTML = '<span class="hpbar-cursor"></span><span class="hpbar-name"></span>' +
      `<svg class="hpbar-svg" viewBox="0 0 262 98" preserveAspectRatio="none" aria-hidden="true">` +
      `<defs><linearGradient id="hpgrad${i}" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0"/><stop offset="0.45"/><stop offset="1"/></linearGradient></defs>${segs}</svg>`;
    $("hpbar-layer").appendChild(el);
    hpBarPool[i] = el;
  }
  return hpBarPool[i];
}
const _hpV = new THREE.Vector3();
function updateHpBars() {
  const entries = [];
  if (inCave && boss) entries.push(...boss.bars());
  else if (field) for (const m of field.monsters) {
    if (m.state === "dead" || m.state === "dying") continue;
    if (!m.aggro && m.hp >= m.maxHp) continue; // 滿血未戰隱藏，避免雜亂
    const d = Math.hypot(player.pos.x - m.pos.x, player.pos.z - m.pos.z);
    if (d > 46) continue;
    entries.push({ id: "mob" + m.id, kind: "mob", name: m.spec.name, level: MOB_LEVEL[m.kind] || 50,
      hp: Math.max(0, m.hp), maxHp: m.maxHp, segments: 1,
      x: m.pos.x, y: m.pos.y + (m.kind === "flytrap" ? 2.9 : 1.95), z: m.pos.z, dist: d });
  }
  entries.sort((a, b) => (b.kind === "boss") - (a.kind === "boss") || (a.dist || 0) - (b.dist || 0));
  camera.updateMatrixWorld();
  const W = innerWidth, H = innerHeight;
  hpBarState = [];
  let used = 0;
  for (const e of entries.slice(0, 12)) {
    _hpV.set(e.x, e.y, e.z);
    const dist = camera.position.distanceTo(_hpV);
    _hpV.project(camera);
    if (_hpV.z > 1 || _hpV.z < -1) continue; // 鏡頭後方/螢幕外
    const sx = (_hpV.x * 0.5 + 0.5) * W, sy = (-_hpV.y * 0.5 + 0.5) * H;
    if (sx < -80 || sx > W + 80 || sy < -40 || sy > H + 40) continue;
    const bossBar = e.kind === "boss";
    const w = bossBar ? Math.min(262, W * 0.68) : 140;
    const flip = sx + 26 + w > W - 8; // 近右緣翻左側，仍貼魔物旁（弧向鏡像）
    const scale = bossBar ? Math.max(0.72, Math.min(1.05, 16 / Math.max(8, dist)))
                          : Math.max(0.85, Math.min(1.1, 14 / Math.max(7, dist)));
    const fade = bossBar ? 1 : dist > 34 ? Math.max(0, 1 - (dist - 34) / 12) : 1;
    if (fade <= 0.02) continue;
    const el = hpBarEl(used++);
    const frac = Math.max(0, Math.min(1, e.hp / e.maxHp));
    el.className = "hpbar" + (bossBar ? " boss" : "") + (flip ? " flip" : "");
    el.style.width = w + "px";
    el.style.opacity = fade.toFixed(2);
    const totalH = bossBar ? 24 + 98 * (w / 262) : 20 + 24 * (w / 140);
    const bx = Math.max(4, Math.min(W - w * scale - 4, flip ? sx - 26 - w * scale : sx + 26));
    const by = Math.max(4, Math.min(H - totalH * scale - 4, sy - totalH * scale * 0.42));
    el.style.transform = `translate(${bx}px,${by}px) scale(${scale.toFixed(2)})`;
    el.querySelector(".hpbar-name").textContent = `${e.name}　Lv.${e.level}`;
    const tone = frac > 0.5 ? "green" : frac > 0.25 ? "yellow" : "red";
    const key = `${e.kind}|${frac.toFixed(3)}|${tone}`;
    if (el._hpKey !== key) { // 弧段路徑只在血量/種類變化時重算，跟隨投影每幀走 transform
      el._hpKey = key;
      const svg = el.querySelector(".hpbar-svg");
      svg.setAttribute("viewBox", bossBar ? "0 0 262 98" : "0 0 140 24");
      const stops = svg.querySelectorAll("stop");
      HP_COLORS[tone].forEach((c, i) => stops[i].setAttribute("stop-color", c));
      const bgs = svg.querySelectorAll(".hpbar-bg"), fills = svg.querySelectorAll(".hpbar-fill");
      const lens = bossBar ? HP_BOSS_LENS : HP_MOB_LENS;
      for (let i = 0; i < 5; i++) {
        if (i >= e.segments) { bgs[i].setAttribute("d", ""); fills[i].setAttribute("d", ""); continue; }
        const x0 = bossBar ? HP_BOSS_X0[i] : 4;
        const y = bossBar ? 8 + i * 18 : 6, h = bossBar ? 12.5 : 10;
        const lo = (e.segments - 1 - i) / e.segments, hi = (e.segments - i) / e.segments;
        const f = Math.max(0, Math.min(1, (frac - lo) / (hi - lo)));
        bgs[i].setAttribute("d", hpArcPath(x0, lens[i], y, h, 1));
        fills[i].setAttribute("d", hpArcPath(x0, lens[i], y, h, f));
      }
    }
    hpBarState.push({ id: e.id, kind: e.kind, name: e.name, frac: +frac.toFixed(3),
      x: Math.round(sx), y: Math.round(sy), flip, dist: +dist.toFixed(1),
      segLens: bossBar ? HP_BOSS_LENS : HP_MOB_LENS, curved: true,
      box: { x: Math.round(bx), y: Math.round(by), w: Math.round(w * scale), h: Math.round(totalH * scale) } });
  }
  for (let i = used; i < hpBarPool.length; i++) hpBarPool[i].style.opacity = "0";
  return hpBarState;
}

function enterLair() {
  if (!boss) return null;
  if (!flags.flag_f034_hunting_license_issued) {
    toast("岩門紋絲不動——先找哈洛・芬恩領獵照與驅獸哨（主線第一幕）。", 5200);
    if (!sfxBank.play("denied", { gain: 0.5 })) sfx(220, 110, 0.25, 0.05);
    return null;
  }
  saveNow("進巢穴前"); // 進門前自動存（戰中不存，死亡回廣場）
  const flash = $("teleport-flash");
  flash.classList.remove("go"); void flash.offsetWidth; flash.classList.add("go");
  if (!sfxBank.play("teleport", { gain: 0.7 })) sfx(392, 1175, 0.5, 0.05);
  inCave = true;
  setWorldVisible(false);
  player.pos.set(CAVE.x, 0, CAVE.z + CAVE.r - 6);
  player.vy = 0; player.grounded = true; player.yaw = Math.PI; camYaw = 0;
  const route = boss.enterCave();
  flags.flag_f034_boss_last_route = { drive: 1, rest: 2, assault: 3 }[route];
  showZoneBanner("獸王巢穴", `裂蹄加爾姆・嗅聞判定 ${route}（五岔口對五獵區）`);
  setObjective("主線第三幕《獸王出林》：擊敗裂蹄加爾姆。踏震跳躍/岩台躲、衝鋒撞牆打後腿（×2）、咆哮用驅獸哨（Q）打斷。");
  updateBossHud();
  scheduleSave("進巢穴");
  return route;
}
function exitLair(kind) {
  if (!inCave) return;
  inCave = false;
  if (boss) boss.exitCave();
  setWorldVisible(true);
  $("boss-hud").hidden = true;
  const wb = $("whistle-btn"); if (wb) wb.hidden = true;
  if (kind === "death") {
    player.pos.set(0, 0, 14); player.yaw = Math.PI; camYaw = 0;
    showZoneBanner("哨站鎮・安全圈", "INNER AREA ／ 緊急回收");
  } else {
    player.pos.set(LAIR_GATE.x, groundHeightAt(LAIR_GATE.x, LAIR_GATE.z - 9), LAIR_GATE.z - 9);
    player.yaw = Math.PI; camYaw = 0;
    showZoneBanner("E 區・古森邊緣", "獸王巢穴岩門外");
  }
  player.vy = 0; player.grounded = true;
  zoneState = null; frame._fieldZone = null;
  scheduleSave("離開巢穴");
}
function blowWhistle() {
  if (!flags.flag_f034_hunting_license_issued) {
    toast("你還沒有驅獸哨——找哈洛・芬恩領獵照（主線第一幕）。", 4200);
    return { ok: false, reason: "no-license" };
  }
  if (!inCave || !boss) {
    toast("驅獸哨在巢穴戰鬥中打斷咆哮/召喚（冷卻 60s，休獵路線 30s，第 3 次失效）。", 4600);
    if (!sfxBank.play("confirm", { gain: 0.4 })) sfx(1568, 2093, 0.18, 0.04);
    return { ok: false, reason: "outside" };
  }
  const r = boss.blowWhistle();
  if (!r.ok && r.reason === "cooldown") toast(`驅獸哨冷卻中，還差 ${r.remain} 秒。`, 3200);
  updateBossHud();
  return r;
}
function onBossVictory(route) {
  const clears = (flags.flag_f034_boss_clears || 0) + 1;
  flags.flag_f034_boss_clears = clears;
  flags.flag_f034_boss_cleared = true;
  const first = clears === 1;
  const drops = first
    ? [["beastking-scale", 3], ["ancient-amber-resin", 2], ["cracked-hoof-shard", 2]]
    : clears === 2
      ? [["beastking-scale", 2], ["ancient-amber-resin", 1], ["cracked-hoof-shard", 1]]
      : [["beastking-scale", 1], ["cracked-hoof-shard", 1]];
  const lines = [];
  for (const [id, n] of drops) {
    const got = bagAdd(id, n);
    lines.push(`${MATERIALS[id].name} ×${n}${got.pending ? `（${got.pending} 進待拾）` : ""}`);
  }
  let laLine = "";
  if (!flags.flag_f034_la_claimed) {
    flags.flag_f034_la_claimed = true;
    inventory[LA_ITEM.id] = 1;
    laLine = `・LA 獎勵《${LA_ITEM.name}》入手（背包裝備格，投擲機制後續批）`;
  }
  toast(`裂蹄加爾姆倒下（${route} 路線・第 ${clears} 次通關）！掉落：${lines.join("、")}${laLine}。光門已開啟，靠近按 E 離開。`, 9000);
  setObjective("獸王已倒下。經光門離開巢穴，回哨站鎮向哈洛、米拉回報（主線結算批二）。");
  if (!sfxBank.play("pickup", { gain: 0.6 })) sfx(880, 1568, 0.4, 0.05);
  updateBossHud();
  scheduleSave("Boss通關");
}
boss = buildBossLair(THREE, scene, {
  player, ecology, flags, toast, floater: damageFloater,
  colliders: town.colliders,
  onPlayerDamage: (dmg, label) => onPlayerHit(dmg, { spec: { name: label } }),
  onVictory: onBossVictory,
  onRoute: route => { flags.flag_f034_boss_last_route = { drive: 1, rest: 2, assault: 3 }[route]; },
  sfx: name => {
    if (name === "whistle") { if (!sfxBank.play("confirm", { gain: 0.55 })) sfx(2093, 2637, 0.22, 0.05); }
    else if (name === "roar") { if (!sfxBank.play("denied", { gain: 0.6 })) sfx(140, 60, 0.7, 0.08); }
    else if (name === "stomp") { if (!sfxBank.play("hit", { gain: 0.65 })) sfx(90, 45, 0.3, 0.09); }
    else if (name === "paw") sfx(300, 180, 0.2, 0.04);
  }
});


/* 地面材質判定（腳步聲）：與地板分區同步——石板（廣場/環街/放射路/城門路至
   城外銜接段 r200）/木板（市場・工坊・秤重所棧道）/土路落葉（巷弄・獸道・
   A 松針落葉土・C 溪谷濕泥・E 古森苔蘚落葉）/草地（B 草原）/碎石（D 岩脊）。
   音檔只引用 sfx.js 既有 SoundForge 四材質（stone/wood/grass/mud-leaf）。 */
function surfaceAt(x, z) {
  const r = Math.hypot(x, z);
  for (const k of ["market", "workshop", "scale"]) {
    const lm = LANDMARKS[k];
    if (Math.hypot(x - lm.x, z - lm.z) < 13) return "wood";
  }
  const gateLat = Math.min(...CITY_GATES.map(g =>
    Math.abs(-x * Math.sin(g.ang) + z * Math.cos(g.ang))));
  const onGateRoad = CITY_GATES.some(g =>
    Math.abs(-x * Math.sin(g.ang) + z * Math.cos(g.ang)) < 4.8 &&
    x * Math.cos(g.ang) + z * Math.sin(g.ang) > 19);
  if (onGateRoad && r < 200) return "stone"; // 城門大道＋門外石板銜接段
  if (r > FENCE_R + 4) { // 城外獵區：獸道踏實面土路，其餘依區地面材質
    if (gateLat < 5.6) return "mud-leaf"; // 三門主獸道（泥土車轍）
    const zn = field ? field.zoneAt(x, z) : null;
    if (zn && (zn.id === "C" || zn.id === "E")) {
      const a = Math.atan2(z, x);
      let d = Math.abs(a - zn.ang); if (d > Math.PI) d = Math.PI * 2 - d;
      if (d * r < 3.6 && r < 302) return "mud-leaf"; // C/E 支道
    }
    if (zn && zn.id === "D") return "stone";    // 岩脊碎石
    if (zn && zn.id === "A") return "mud-leaf"; // 疏林松針落葉土
    if (zn && zn.id === "C") return "mud-leaf"; // 溪谷濕泥礁石灘
    if (zn && zn.id === "E") return "mud-leaf"; // 古森苔蘚落葉
    return "grass"; // B 草原花草斑
  }
  if (r < 23) return "stone"; // 廣場石板圓盤
  if ([57, 87, 117, 144].some(rr => Math.abs(r - rr) < 3.9)) return "stone"; // 環形街道
  const segDist = (ax, az, bx, bz) => {
    const vx = bx - ax, vz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
    return Math.hypot(x - (ax + vx * t), z - (az + vz * t));
  };
  for (const k of ["auction", "inn", "office", "market", "record", "board"]) {
    const lm = LANDMARKS[k];
    if (segDist(0, 0, lm.x, lm.z) < 3.4) return "stone"; // 放射主路石板
  }
  return "mud-leaf"; // 巷弄土路/街區夯土
}


/* ---------- 存檔核心：序列化／還原／自動存／選單管理 ---------- */
function serializeSave() {
  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    playerId,
    player: {
      // 窟內不存戰鬥位置：以岩門前為存檔落點（讀檔回門外，不卡偏移座標）
      x: inCave ? LAIR_GATE.x : +player.pos.x.toFixed(2),
      z: inCave ? LAIR_GATE.z - 9 : +player.pos.z.toFixed(2), yaw: player.yaw,
      camYaw, camPitch, camDist, hp: Math.ceil(playerHp), weaponIdx,
      objectiveStage, objectiveText: $("objective-text").textContent, gameMinutes
    },
    inventory: { ...inventory },
    bag: { capacity: bag.capacity, pending: bag.pending.map(p => ({ ...p })) },
    forge: forge ? forge.toJSON() : pendingForgeData,
    ecology: { day: ecology.day, pop: { ...ecology.pop },
      kills: { ...ecology.kills }, rest: { ...ecology.rest } },
    flags: { ...flags },
    settings: { quality: qualityMode, musicMuted: audio.muted,
      sfxMuted: sfxBank.muted, reduceFlicker }
  };
}
function saveNow(reason = "手動", opts = {}) {
  return enqueueSaveOp(() => saveNowInner(reason, opts));
}
async function saveNowInner(reason = "手動", { force = false } = {}) {
  if (inCave && boss && boss.fight && !force)
    return { ok: false, reason: "Boss 戰中不存檔", silent: true };
  if (SAVE_DISABLED) return { ok: false, reason: "存檔已停用" };
  if (sharedReplaced) return { ok: false, reason: "存檔已被其他分頁換掉，請重新整理" };
  if (saveInfo.state === "corrupt" && !force)
    return { ok: false, reason: "共用存檔損壞，自動存檔已暫停（選單設定可匯出原文或全塔重新開始）" };
  if (!started && !force) return { ok: false, reason: "尚未進場" };
  if (autosavePausedAfterDelete && !force) return { ok: false, reason: "本層重置後自動存檔暫停" };
  await sharedReady;
  if (!sharedSave) return { ok: false, reason: saveInfo.reason || "共用存檔不可用" };
  const data = serializeSave();
  writeLocalPrefs(saveStorage, { playerId, settings: data.settings,
    player: { x: data.player.x, z: data.player.z, yaw: data.player.yaw,
      camYaw: data.player.camYaw, camPitch: data.player.camPitch, camDist: data.player.camDist } });
  const r = await sharedSave.patch(data, sharedBaseline);
  if (r.ok) {
    sharedBaseline = snapshotLocal(data);
    saveInfo = { state: "ok", data, persistent: r.persistent };
    if (r.persistent === false) notice("共用存檔只存在本頁暫存——請至選單設定匯出備份", true);
    renderSavePanel();
  } else {
    notice("存檔失敗：" + (r.reason || r.status), true);
    renderSavePanel();
  }
  return { ...r, savedAt: Date.now(), trigger: reason };
}
function scheduleSave(reason = "自動") {
  if (SAVE_DISABLED || !started || saveInfo.state === "corrupt" || sharedReplaced) return;
  autosavePausedAfterDelete = false; // 關鍵事件代表新進度，恢復自動存
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => saveNow(reason), 800); // 關鍵事件 debounce 合併
}
function applySaveData(data) {
  if (inCave) { inCave = false; if (boss) boss.exitCave(); setWorldVisible(true);
    $("boss-hud").hidden = true; const wb = $("whistle-btn"); if (wb) wb.hidden = true; }
  playerId = data.playerId;
  $("player-id").textContent = playerId;
  player.pos.set(data.player.x, 0, data.player.z);
  resolveCollisions(player.pos, { x: data.player.x, z: data.player.z });
  player.pos.y = groundHeightAt(player.pos.x, player.pos.z);
  player.vy = 0; player.grounded = true; player.speed = 0;
  player.yaw = data.player.yaw;
  camYaw = data.player.camYaw; camPitch = data.player.camPitch; camDist = data.player.camDist;
  setPlayerHp(data.player.hp);
  objectiveStage = data.player.objectiveStage;
  gameMinutes = data.player.gameMinutes;
  for (const k of Object.keys(inventory)) delete inventory[k];
  Object.assign(inventory, data.inventory);
  for (const k of Object.keys(flags)) delete flags[k];
  Object.assign(flags, data.flags);
  ecology.day = data.ecology.day;
  ecology.pop = { ...data.ecology.pop };
  ecology.kills = { ...data.ecology.kills };
  ecology.rest = { ...data.ecology.rest };
  pendingForgeData = data.forge;
  if (forge && pendingForgeData) {
    try {
      const r = forge.load(structuredClone(pendingForgeData));
      if (!r || r.ok === false) notice("存檔防具還原失敗（鍛造模組版本不符），其餘照常", true);
    } catch (e) { notice("存檔防具還原失敗，其餘照常：" + e.message, true); }
    pendingForgeData = null;
  }
  applyBagData(data.bag); // 背包容量/待拾還原；舊存檔無 bag 時素材計數遷移不遺失
  equipWeapon(data.player.weaponIdx, false);
  if (field) {
    field.setCubState(flags.flag_f034_cub_reported ? "shelter"
      : flags.flag_f034_cub_saved ? "follow"
      : flags.flag_f034_cub_left ? "left" : "waiting");
    field.reset(); // 魔物回滿血/脫戰，生態指數以存檔為準
  }
  // 設定還原（畫質 URL 參數優先，不覆寫）
  if (!paramQuality && qualityMode !== data.settings.quality) {
    qualityMode = data.settings.quality;
    $("quality").value = qualityMode;
    applyQuality(qualityMode === "auto" ? "high" : qualityMode);
  }
  audio.setMuted(data.settings.musicMuted);
  $("music-btn").textContent = audio.muted ? "♪ 配樂：關" : "♪ 配樂：開";
  sfxBank.setMuted(data.settings.sfxMuted);
  $("menu-sfx-btn").textContent = sfxBank.muted ? "🔇 音效：關" : "🔊 音效：開";
  reduceFlicker = data.settings.reduceFlicker;
  $("menu-flicker-btn").textContent = "減少閃爍：" + (reduceFlicker ? "開" : "自動");
  if (sharedSky) sharedSky.setReduceFlicker(reduceFlicker ? true : "auto");
  setObjective(data.player.objectiveText ||
    (flags.flag_f034_cub_saved && !flags.flag_f034_cub_reported
      ? "支線《幼獸》：把救下的幼獸帶回哨站鎮，交給凜・錄。"
      : flags.flag_f034_hunting_license_issued
        ? "已領獵照與驅獸哨。到告示板結算一次生態，或去聽聽米拉、塞西、圖克、凜的說法（C 區帳目異常）。"
        : "前往獵場告示板，找哈洛・芬恩領取獵照與驅獸哨。"));
  zoneState = null; frame._fieldZone = null; frame._zone = null;
  syncEcologyUI();
  if ($("menu-panel").classList.contains("open")) renderMenu();
  renderSavePanel();
}
function loadSaveManual() { return enqueueSaveOp(loadSaveManualInner); }
async function loadSaveManualInner() {
  if (SAVE_DISABLED) { toast("存檔已停用"); return saveInfo; }
  await sharedReady;
  if (!sharedSave) { toast("共用存檔不可用：" + (saveInfo.reason || ""), 6000); return saveInfo; }
  const r = await sharedSave.load();
  if (r.status === "ok") {
    const data = docToLocal(r.doc, { ...SAVE_DEFAULTS, playerId,
      settings: serializeSave().settings });
    applyLocalPrefs(data);
    applySaveData(data);
    sharedBaseline = snapshotLocal(serializeSave());
    saveInfo = { state: "ok", data, persistent: r.persistent };
    toast("已讀取共用存檔");
    if (!sfxBank.play("confirm", { gain: 0.5 })) sfx(660, 990, 0.12, 0.04);
  } else {
    saveInfo = { state: "corrupt", reason: r.notice?.zh || r.reason || r.status };
    toast("共用存檔無法使用：" + saveInfo.reason + "（未覆寫，可匯出原文）", 7000);
  }
  renderSavePanel();
  return saveInfo;
}
function applyLocalPrefs(data) { // 位置/設定留本地；無本地鍵時用舊存檔位置
  const prefs = readLocalPrefs(saveStorage);
  const src = prefs?.player || (oldSaveInfo.state === "ok" ? oldSaveInfo.data.player : null);
  if (src) Object.assign(data.player, { x: src.x, z: src.z, yaw: src.yaw,
    camYaw: src.camYaw, camPitch: src.camPitch, camDist: src.camDist });
  if (prefs?.settings) data.settings = prefs.settings;
  else if (oldSaveInfo.state === "ok") data.settings = oldSaveInfo.data.settings;
  return data;
}
function resetGameToDefaults() {
  applySaveData({
    version: SAVE_VERSION, savedAt: 0, playerId,
    player: { x: 0, z: 14, yaw: Math.PI, camYaw: Math.PI, camPitch: 0.34, camDist: 9.5,
      hp: PLAYER_MAX_HP, weaponIdx: 0, objectiveStage: 0, objectiveText: "", gameMinutes: 480 },
    inventory: { ...inventory }, // 共用 Col/物品保留，只重本層進度
    bag: { capacity: 20, pending: bag.pending.map(p => ({ ...p })) },
    forge: emptyForgeData ? structuredClone(emptyForgeData) : null,
    ecology: { day: 0, pop: { ...SAVE_DEFAULTS.ecology.pop },
      kills: { ...SAVE_DEFAULTS.ecology.kills },
      rest: { A: false, B: false, C: false, D: false, E: false } },
    flags: {},
    settings: { quality: paramQuality || "auto", musicMuted: false,
      sfxMuted: false, reduceFlicker: false }
  });
  if (!emptyForgeData) pendingForgeData = null;
}
function renderSavePanel() {
  const el = $("save-status"); if (!el) return;
  const loadBtn = $("save-load-btn"), delBtn = $("save-delete-btn"),
    nowBtn = $("save-now-btn"), expBtn = $("save-export-btn");
  const usage = !SAVE_DISABLED && saveStorage ? storageUsage(saveStorage) : null;
  const sizeLine = usage
    ? `<br>本地鍵 ${usage.keyCount} 個・${formatBytes(usage.totalBytes)}` +
      `（舊存檔保留備份不再寫入；位置/設定存本地鍵）` : "";
  const cleanupLine = saveBootCleanup.removed.length
    ? `<br>啟動時已清理本層舊暫存 key ${saveBootCleanup.removed.length} 個` +
      `（釋放 ${formatBytes(saveBootCleanup.freedBytes)}）。` : "";
  const oldLine = oldSaveInfo.state === "corrupt"
    ? `<br><span class="bad">⚠ 舊本地存檔損壞（${escapeHtml(oldSaveInfo.reason)}），原文保留未刪、未遷移。</span>` : "";
  if (saveInfo.state === "ok") {
    const d = saveInfo.data;
    el.innerHTML = `共用存檔（aincrad-save）：<b>${escapeHtml(d.playerId)}</b><br>` +
      `HP ${Math.ceil(d.player.hp)}・Col ${(d.inventory.col || 0).toLocaleString()}・` +
      `生態第 ${d.ecology.day} 天（C ${d.ecology.pop.C.toFixed(1)}）・` +
      `獵照 ${d.flags.flag_f034_hunting_license_issued ? "已領" : "未領"}` +
      (saveInfo.persistent === false ? `<br><span class="bad">⚠ 只存在本頁暫存，請匯出備份。</span>` : "") +
      (sharedReplaced ? `<br><span class="bad">⚠ 存檔已被其他分頁換掉，本頁已停寫，請重新整理。</span>` : "") +
      oldLine + sizeLine + cleanupLine;
    loadBtn.disabled = false; delBtn.disabled = false; nowBtn.disabled = sharedReplaced;
    if (expBtn) expBtn.disabled = false;
    delBtn.textContent = "本層重置";
  } else if (saveInfo.state === "corrupt") {
    el.innerHTML = `<span class="bad">⚠ 共用存檔無法使用：${escapeHtml(saveInfo.reason)}</span><br>` +
      "自動存檔已暫停，不會覆寫原文。可匯出原文救援，或全塔重新開始（清掉所有樓層進度）。" +
      oldLine + sizeLine + cleanupLine;
    loadBtn.disabled = false; delBtn.disabled = false; nowBtn.disabled = true;
    if (expBtn) expBtn.disabled = false;
    delBtn.textContent = "全塔重新開始";
  } else {
    el.textContent = saveInfo.reason || "共用存檔載入中…";
    loadBtn.disabled = true; delBtn.disabled = true; nowBtn.disabled = true;
    if (expBtn) expBtn.disabled = true;
  }
}
$("save-now-btn").onclick = async () => {
  const r = await saveNow("手動", { force: true });
  toast(r.ok ? "已存入共用存檔" : "存檔失敗：" + r.reason);
  if (r.ok && !sfxBank.play("confirm", { gain: 0.5 })) sfx(660, 990, 0.12, 0.04);
};
$("save-load-btn").onclick = () => loadSaveManual();
$("save-export-btn").onclick = async () => {
  await sharedReady;
  if (!sharedSave) { toast("共用存檔不可用，無法匯出"); return; }
  const r = await sharedSave.exportFile();
  toast(r.ok ? (r.restorable ? "備份已匯出（可匯回）" : "已匯出原文（目前無法匯回，請保留原存檔）")
    : "匯出失敗：" + (r.reason || ""), 6000);
};
$("save-delete-btn").onclick = async () => {
  await sharedReady;
  if (!sharedSave) { toast("共用存檔不可用"); return; }
  if (saveInfo.state === "corrupt") {
    if (!confirm("全塔重新開始會清掉所有樓層的共用進度（舊內容進隔離區）。確定？")) return;
    const r = await sharedSave.replaceAll();
    if (!r.ok) { toast("重新開始失敗：" + (r.reason || r.status)); return; }
    location.reload(); return;
  }
  if (!confirm("本層重置：生態/任務/旗標/鍛造回初始。共用 Col、物品、待拾清單、Boss 通關與其他樓層進度保留。確定？")) return;
  const r = await enqueueSaveOp(async () => {
    // 重置前先在同一佇列強制存一次：剛領完待拾/賺到 Col 還沒自動存檔
    // （800ms debounce，Boss 戰中更拉長到整場）就重置，重置後基準會把
    // 畫面數字當已存、差額永遠不寫回，重讀即掉物/掉 Col
    // （Cardinal-git 於 #1210 指出）。存檔失敗就不重置。
    const saved = await saveNowInner("本層重置前", { force: true });
    if (!saved.ok) return { ...saved,
      reason: "重置前存檔失敗，已取消重置：" + (saved.reason || saved.status) };
    // 待拾清單同一次寫入保留（容量回 20），與畫面狀態一致、重讀不遺失
    const rr = await sharedSave.resetFloor(
      { capacity: 20, pending: bag.pending.map(p => ({ ...p })) });
    if (!rr.ok) return rr;
    autosavePausedAfterDelete = true;
    resetGameToDefaults();
    sharedBaseline = snapshotLocal(serializeSave());
    saveInfo = { state: "ok", data: serializeSave(), persistent: rr.persistent };
    return rr;
  });
  if (!r.ok) { toast("重置失敗：" + (r.reason || r.status)); return; }
  renderSavePanel();
  toast("本層已重置（共用 Col/物品/待拾保留）");
  if (!sfxBank.play("cancel", { gain: 0.5 })) sfx(520, 260, 0.16, 0.04);
};
// 自動存：間隔 15 秒＋離開頁面/切背景
setInterval(() => { if (started) saveNow("自動（間隔）"); }, 15000);
addEventListener("pagehide", () => { if (started) saveNow("離開頁面"); });
addEventListener("beforeunload", () => { if (started) saveNow("離開頁面"); });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && started) saveNow("切至背景");
});
// 共用存檔非同步載入（含舊檔 once 遷移）；進場 begin() 會等它完成
sharedReady = (async () => {
  if (SAVE_DISABLED) { renderSavePanel(); return saveInfo; }
  try {
    sharedSave = await createSharedSave({
      oldData: oldSaveInfo.state === "ok" ? oldSaveInfo.data : null,
      askRestart: async () => confirm(
        "你曾全塔重新開始。要帶入第 34 層以前的本地進度（Col/素材/生態）嗎？"),
      onNotice: msg => notice(msg, true),
      onReplaced: () => { sharedReplaced = true;
        notice("存檔已被其他分頁換掉，本頁已停寫，請重新整理。", true);
        renderSavePanel(); }
    });
    const r = await sharedSave.load();
    if (r.status === "ok") {
      const data = docToLocal(r.doc, { ...SAVE_DEFAULTS, playerId: "PLAYER",
        settings: { quality: "auto", musicMuted: false, sfxMuted: false, reduceFlicker: false } });
      applyLocalPrefs(data);
      applySaveData(data);
      sharedBaseline = snapshotLocal(serializeSave());
      saveInfo = { state: "ok", data, persistent: r.persistent };
      saveLoadedAtBoot = true;
      if (r.migrated) toast("舊存檔已遷移至共用存檔（Col/素材全額搬入，舊鍵保留備份）", 7000);
    } else {
      saveInfo = { state: "corrupt", reason: r.notice?.zh || r.reason || r.status };
      notice("共用存檔無法使用，未覆寫：" + saveInfo.reason, true);
    }
  } catch (e) {
    saveInfo = { state: "corrupt", reason: "共用存檔模組載入失敗：" + e.message };
    notice(saveInfo.reason, true);
  }
  renderSavePanel();
  return saveInfo;
})();
renderSavePanel();

/* Shared Sky v0.3：JST 同步天空＋上層天幕投影＋夜間補光下限（保證可玩）
   preset inline（floor 34，天幕高由 dome-heights 表自動取 340m）；
   實體上層底盤（town disc y=150）保留為第 35 層底面，天幕投影在其外圈。 */
const SKY_PRESET_034 = {
  id: "floor-034", floor: 34, name: { zh: "競獵之森與獸道哨站", en: "Hunting Grounds of the Beast Roads" },
  dome: { edgeFeatherM: 300, seams: 0 },
  atmosphere: { turbidity: 1.05, rayleigh: 1.0, exposure: 1.03 },
  fog: { density: 0.0011, horizonHaze: 0.34 },
  clouds: { coverage: 0.32, density: 0.8, speed: 1.0, altitudeM: 1700, windDeg: 70 },
  stars: { brightness: 1.3, milkyWay: 1.35 },
  moon: { glow: 1.1 }
};
/* 警戒六角穹頂（本地 overlay，仿 floor-001：生態崩落 assault 時開啟） */
let warningDome = null;
function buildWarningDome() {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.BackSide, fog: false,
    uniforms: { uTime: { value: 0 }, uAlpha: { value: 0.16 } },
    vertexShader: `varying vec3 vP; void main(){ vP = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vP; uniform float uTime; uniform float uAlpha;
      float hexEdge(vec2 p){ p = abs(p);
        return max(dot(p, vec2(0.8660254, 0.5)), p.y); }
      void main(){
        vec3 d = normalize(vP);
        vec2 uv = vec2(atan(d.z, d.x) * 14.0, d.y * 22.0);
        vec2 g = vec2(uv.x + uv.y * 0.5, uv.y);
        vec2 id = floor(g); vec2 f = fract(g) - 0.5;
        float e = hexEdge(f);
        float line = smoothstep(0.46, 0.5, e);
        float pulse = 0.75 + 0.25 * sin(uTime * 2.4);
        gl_FragColor = vec4(vec3(1.0, 0.16, 0.2), line * uAlpha * pulse);
      }`
  });
  warningDome = new THREE.Mesh(new THREE.SphereGeometry(760, 40, 24), mat);
  warningDome.renderOrder = -5; warningDome.visible = false;
  scene.add(warningDome);
}
async function initSharedSky() {
  if (sharedSky || skyState === "loading") return skyState;
  skyState = "loading";
  try {
    const [{ AincradClock }, { AincradSky, loadSkyData }] = await Promise.all([
      import("../../shared/sky/sky-core.js"),
      import("../../shared/sky/sky-render.js")
    ]);
    skyClock = new AincradClock();
    const skyHour = clampSkyHour(params.get("skyHour")); // H3: 非數字/NaN/Infinity 忽略，數值 wrap 0–24
    if (params.get("skyHour") !== null && skyHour !== null) { skyClock.setHours(skyHour); skyClock.setSpeed(0); }
    loadSkyData().catch(() => {}); // 星表/蝕表/層高非同步補齊，不擋建天空
    sharedSky = new AincradSky({
      renderer, scene, camera, preset: SKY_PRESET_034,
      quality: { high: "high", medium: "low", low: "minimal" }[qualityLevel],
      starMode: "aincrad", reduceFlicker: reduceFlicker ? true : "auto"
    });
    scene.fog = new THREE.FogExp2(0xb4cdd6, SKY_PRESET_034.fog.density); // applyLighting 只支援 FogExp2 密度
    if (town.legacySky) town.legacySky.visible = false;
    scene.background = null;
    buildWarningDome();
    skyState = "ok";
    updateSharedSky(0.016, true);
    notice("Shared Sky 已接入（JST 同步天空）");
  } catch (e) {
    skyState = "error: " + e.message;
    notice("Shared Sky 載入失敗，保留本地晨光天空：" + e.message, true);
  }
  return skyState;
}
let _lastKeyDir = null;
function updateSharedSky(dt, force = false) {
  if (!sharedSky || !skyClock) return;
  const ms = skyClock.tick(dt);
  sharedSky.update(ms, dt, { previewSpeed: skyClock.following ? 1 : Math.max(1, skyClock.speed) });
  if (force) sharedSky.refreshLighting();
  sharedSky.applyLighting({ sun: town.sun, hemi: town.hemi, fog: scene.fog, scene, distance: 260 });
  const L = sharedSky.lighting || {};
  const night = L.night ?? 0;
  // 夜間能見度下限（仿 floor-001 補光）：燈火強化＋hemi 下限＋曝光微升，保證可玩
  town.hemi.intensity = Math.max(town.hemi.intensity, 0.42);
  town.setNightFactor(night);
  renderer.toneMappingExposure = 1.05 + night * 0.22;
  // 太陽/月亮方向變動才重渲靜態陰影
  if (L.keyDir && (!_lastKeyDir || _lastKeyDir.distanceToSquared(L.keyDir) > 0.0008)) {
    _lastKeyDir = L.keyDir.clone();
    renderer.shadowMap.needsUpdate = true;
  }
  // 生態崩落（獸王強攻）→ 警戒六角穹頂
  if (warningDome) {
    const assault = bossRoute(ecology.pop, ecology.rest).key === "assault";
    warningDome.visible = assault;
    if (assault) warningDome.material.uniforms.uTime.value = performance.now() / 1000;
  }
}

/* UI 音效：按鈕點擊/確認/取消/選單滑入（SoundForge global） */
document.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b || b.disabled) return;
  if (b.classList.contains("close-x")) sfxBank.play("cancel", { gain: 0.45 });
  else if (b.id === "menu-btn" || b.id === "map-btn") sfxBank.play("swipe", { gain: 0.45 });
  else if (!b.dataset.craft && !b.dataset.buy) sfxBank.play("click", { gain: 0.4 });
}, true);

/* ---------- LINK START ---------- */
let beginPromise = null;
function begin(pid) { // M8: 冪等——重複/併發呼叫回同一 promise，不重跑進場流程
  if (beginPromise) return beginPromise;
  beginPromise = beginOnce(pid).catch(e => { beginPromise = null; throw e; }); // 失敗才允許重試
  return beginPromise;
}
async function beginOnce(pid) {
  await sharedReady; // 共用存檔（含遷移）完成才進場，避免預設值覆寫
  started = true;
  playerId = (pid || "PLAYER").toUpperCase();
  $("start-overlay").style.display = "none";
  for (const id of ["hud-topleft", "hud-topright", "objective", "toolbar", "controls-help"])
    $(id).hidden = false;
  $("player-id").textContent = playerId;
  $("attack-btn").hidden = false; $("weapon-btn").hidden = false; $("jump-btn").hidden = false;
  // 進場先設安全區狀態（避免第一次判定誤觸），再跳一次區域橫幅
  zoneState = Math.hypot(player.pos.x, player.pos.z) > FENCE_R + 4 ? "field" : "town";
  updateZoneState(zoneState, false);
  const entryZone = zoneState;
  setTimeout(() => { if (zoneState === entryZone) updateZoneState(entryZone, true); }, 350);
  sfxBank.unlock(); sfxBank.preload();
  initSharedSky(); initForge();
  await audio.start();
  if (saveLoadedAtBoot)
    toast(`歡迎回來，${playerId}。已讀取共用存檔，生態第 ${ecology.day} 天。`, 5600);
  else if (saveInfo.state === "corrupt")
    toast("⚠ 共用存檔無法使用：" + saveInfo.reason + "。未覆寫，請至選單→設定匯出原文或全塔重新開始。", 7000);
  else toast("歡迎來到哨站鎮。告示板在廣場東北側，哈洛通常在那附近。", 5200);
  // 首幀後延遲載入共用資產
  // 循序延遲載入：建築＋轉移門石拱先行，NPC 共用模型逐隻跟上，不平行搶頻寬
  town.loadGlbs({ skipGateArch: qualityMode === "low" })
    .then(() => { renderer.shadowMap.needsUpdate = true; return loadNpcGlbs(); })
    .catch(e => notice("共用模型延遲載入中斷，保留程序版：" + e.message));
  loadPlayerGlb().then(s => { window.__f034.playerGlb = s; });
}
$("link-start-btn").onclick = async () => {
  $("link-start-btn").disabled = true;
  try {
    const { playerId } = await launchLinkStartLogin({
      floorNumber: 34,
      floorTitle: "競獵之森與獸道哨站",
      floorSubtitle: "FLOOR 034 // HUNTING GROUNDS OF THE BEAST ROADS",
      allowCustomId: true
    });
    await begin(playerId);
  } catch (e) {
    notice("LINK START 序列失敗，直接進入：" + e.message, true);
    await begin("PLAYER");
  }
};
if (params.get("skipLogin") === "1") begin(params.get("playerId") || "TESTER");

/* 驗證用狀態出口（不影響遊玩） */
window.__f034 = {
  get started() { return started; },
  get fps() { return fps; },
  get quality() { return qualityLevel; },
  get pipeline() { return !!pipeline; },
  get zone() { return zoneState ?? (Math.hypot(player.pos.x, player.pos.z) > FENCE_R + 4 ? "field" : "town"); },
  player, ecology, flags, npcs, audio, town, npcModelStatus, loadNpcGlbs, validateGlbFigure,
  settle, interact, openDialog, begin, renderer, scene, camera, resolveCollisions, updateNpcs,
  openMap, toggleMap, openMenu, toggleMenu, showMenuTab, drawWorldMap,
  attack, equipWeapon, openTeleport, teleportToSpot, WEAPONS, TELEPORT_SPOTS, dummies, jump,
  get weapon() { return WEAPONS[weaponIdx].id; },
  get weaponPos() { return { x: weaponGroup.position.x, y: weaponGroup.position.y, z: weaponGroup.position.z }; },
  get cam() { return { yaw: camYaw, pitch: camPitch, dist: camDist, camPointerId }; },
  teleport(x, z, yaw) { player.pos.set(x, groundHeightAt(x, z), z); player.vy = 0; player.grounded = true; if (yaw !== undefined) { player.yaw = yaw; camYaw = yaw + Math.PI; } },
  setCamera(yaw, pitch, dist) { camYaw = yaw; camPitch = pitch; camDist = dist; },
  sfxBank, openForge, craftArmor, buyMaterial, enhanceArmor, repairArmor,
  get sky() { return skyState; }, get forgeState() { return forgeState; },
  get skyNight() { return sharedSky?.lighting?.night ?? null; },
  setSkyHour(h) { const hh = clampSkyHour(h); if (skyClock && hh !== null) { skyClock.setHours(hh); skyClock.setSpeed(0); updateSharedSky(0.016, true); } },
  inventory, forgeGear, surfaceAt,
  bag, bagSlotsUsed, bagRoomFor, bagAdd, bagClaimPending, bagDiscard, expandBag, applyBagData,
  get field() { return field; },
  get playerHp() { return playerHp; },
  setPlayerHp,
  get weaponState() { return { mode: weaponMode, blend: +weaponBlend.toFixed(3) }; },
  openCubDialog, groundHeightAt,
  saveNow, loadSaveManual, serializeSave, renderSavePanel,
  get saveUsage() { return saveStorage ? storageUsage(saveStorage) : null; },
  get saveInfo() { return saveInfo; },
  get saveLoadedAtBoot() { return saveLoadedAtBoot; },
  get sharedReady() { return sharedReady; }, get sharedBaseline() { return sharedBaseline; },
  get contextLost() { return contextLost; },
  get contextLossCount() { return contextLossCount; },
  get mapLabelStats() { return mapLabelStats; },
  nearestInteract, nearestInteractHint, keyFeedback,
  get boss() { return boss; }, get inCave() { return inCave; },
  enterLair, exitLair, blowWhistle, updateBossHud, updateHpBars, get hpBarState() { return hpBarState; }
};

/* acceptance S22 驗收口（docs/shared/acceptance）：固定機位量 draw/tris/texture。
   跟隨鏡頭每幀重設，必須提供 setView 瞬移角色＋鏡頭。 */
window.__demo = {
  renderer, scene, camera,
  setView(view) {
    const pos = view?.camera?.position, tgt = view?.camera?.target;
    if (!pos || !tgt) return;
    if (inCave) exitLair();
    player.pos.set(tgt[0], groundHeightAt(tgt[0], tgt[2]), tgt[2]);
    player.vy = 0; player.grounded = true;
    const dx = pos[0] - tgt[0], dy = pos[1] - tgt[1], dz = pos[2] - tgt[2];
    camDist = Math.max(3, Math.min(30, Math.hypot(dx, dz)));
    camYaw = Math.atan2(-dx, -dz); // 鏡頭位 = 玩家 - (sin,cos)(camYaw)*dist
    camPitch = Math.max(0.05, Math.min(1.2, Math.atan2(dy, Math.hypot(dx, dz))));
    player.yaw = camYaw;
    renderer.shadowMap.needsUpdate = true;
  }
};
