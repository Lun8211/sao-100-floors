/**
 * 第 56 層 帕尼村與巨樹古道 — 程式入口（組裝器）
 * 職責：建立 kernel、依原單檔順序註冊並初始化全部模組、接入共用模組。
 * 想改某個功能不要改這裡，去對應模組（見 README 目錄導覽）。
 */
import * as THREE_NS from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { createKernel } from './core/context.js';
import { loadSharedModules } from './core/shared-modules.js';
import * as m0 from './utils/math.js';
import * as m1 from './config.js';
import * as m2 from './world/terrain-height.js';
import * as m3 from './world/textures.js';
import * as m4 from './world/ground-paint.js';
import * as m5 from './core/renderer.js';
import * as m6 from './world/sky.js';
import * as m7 from './world/materials.js';
import * as m8 from './world/geometry.js';
import * as m9 from './systems/collision.js';
import * as m10 from './world/terrain-mesh.js';
import * as m11 from './world/props.js';
import * as m12 from './world/palisade-gate.js';
import * as m13 from './world/village.js';
import * as m14 from './world/giant-tree.js';
import * as m15 from './world/fortress.js';
import * as m16 from './world/canyon.js';
import * as m17 from './world/vegetation.js';
import * as m18 from './world/story-places.js';
import * as m19 from './characters/geocrawler.js';
import * as m20 from './characters/figure-atlas.js';
import * as m21 from './characters/face.js';
import * as m22 from './characters/head-hair.js';
import * as m23 from './characters/garments.js';
import * as m24 from './characters/figure-builder.js';
import * as m25 from './characters/npcs.js';
import * as m26 from './characters/creatures.js';
import * as m27 from './world/assemble.js';
import * as m27a0 from './world/loft.js';
import * as m27a from './world/interiors.js';
import * as m27b from './world/well.js';
import * as m27c from './world/exploration.js';
import * as mArt from './world/art-polish.js';
import * as mFurniture from './systems/furniture.js';
import * as mTelescope from './systems/telescope.js';
import * as mLabGate from './world/labyrinth-entrance.js';
import * as m28 from './systems/particles.js';
import * as m29 from './systems/audio.js';
import * as m30 from './characters/player.js';
import * as m31 from './characters/animation.js';
import * as m32 from './systems/input.js';
import * as m33 from './ui/hud.js';
import * as m34 from './systems/combat.js';
import * as m35 from './systems/movement.js';
import * as m36 from './characters/npc-ai.js';
import * as m37 from './systems/dialogue.js';
import * as m37a from './systems/village-life.js';
import * as m37b from './ui/expansion-ui.js';
import * as m37c from './systems/minigames.js';
import * as m37d from './systems/weapon-shop.js';
import * as mTradeUi from './ui/trade-ui.js'; /* 交易介面（2026-12-30） */
import * as mTrade from './systems/trade.js'; /* 交易/親密度/防具（2026-12-30） */
import * as mWild from './world/wild-expansion.js'; /* 南溪谷+對角野外（2026-12-30） */
import * as mExtLife from './systems/ext-life.js'; /* 每日/生活技能/支線/S07（2026-12-31） */
import * as mExtUi from './ui/ext-ui.js'; /* 延伸面板（2026-12-31） */
import * as mNavGuide from './systems/nav-guide.js'; /* 導航引導線/改道/任務引導（2026-12-31） */
import * as m38 from './characters/monster-ai.js';
import * as m39 from './characters/geocrawler-ai.js';
import * as m40 from './systems/daynight.js';
import * as mSky from './systems/sky-system.js';
import * as mSkyBridge from './systems/sky-bridge.js';
import * as mAtmo from './world/atmosphere.js'; /* 大氣散射殼層（?atmo=0 關） */
import * as m41 from './systems/camera.js';
import * as m42 from './core/quality.js';
import * as m43 from './ui/start.js';
import * as m44 from './systems/loop.js';
import * as m47 from './systems/boss-cinematic.js';
import * as m45 from './characters/boss-colossus.js';
import * as m46 from './systems/boss.js';
import * as mSkillVfx from './systems/skill-vfx.js'; /* 技能1/2/3共用劍光/feel橋接 */

import * as mSharedMenu from './ui/shared-menu.js';
import * as mSharedHud from './ui/shared-hud.js';
import * as mSharedModels from './world/shared-models.js';

const modules = [mSharedMenu, m0, m1, m2, m3, m4, m5, m6, m7, m8, m9, m10, m11, m12, m13, m14, m15, m16, m17, m18, m19, m20, m21, m22, m23, m24, m25, m26, m27, m27a0, m27a, m27b, m27c, mArt, mFurniture, mTelescope, mLabGate, m28, m29, m30, m31, m32, m33, m34, m35, m36, m37, m37a, m37b, m37c, m37d, mTradeUi, mTrade, mWild, mExtLife, mExtUi, mNavGuide, m38, m39, m40, mSky, mSkyBridge, mAtmo, m41, m42, m43, mSkillVfx, m44, m45, m46, mSharedHud, mSharedModels];

// 原單檔把 Three.js 與 addons 打包成全域 THREE；模組版用 importmap 載入，
// 再組回同形狀的物件，場景程式碼一行不用改。
const THREE = { ...THREE_NS, EffectComposer, RenderPass, UnrealBloomPass, OutputPass, RoundedBoxGeometry, BufferGeometryUtils };
const kernel = createKernel(THREE);
window.__kernel = kernel; // 驗收/除錯用

addEventListener('error', e => {
  const d = document.getElementById('err');
  if (d) { d.style.display = 'block'; d.textContent = '發生錯誤：' + (e.message || e.error || '未知'); }
});

// 共用模組（LINK START 登入、SAO VFX）先載入，失敗不擋場景。
loadSharedModules(kernel, { floorNumber: 56, floorTitle: '帕尼村與巨樹古道' });

modules.push(m47); // Boss 進場/擊殺演出（56）
// 兩階段組裝：先註冊全部函數（等同原閉包函數提升），再依序初始化。
for (const m of modules) m.register(kernel);
/* 載入最佳化（2026-12-27 實玩回報 NOW LOADING 太久）：共用選單/HUD/模型/天空
   都要動態 import docs/shared 大模組，原本依序 await 會擋住場景建置、loading
   訊息一直停在第一句。改為不阻塞：同步部分照常立即執行，遠端 import 背景
   完成後自動接上，失敗只少該效果（各模組本身已有 fallback）。 */
const NON_BLOCKING = new Set([mSharedMenu, mSharedHud, mSharedModels, mSkyBridge]);
for (const m of modules) {
  if (NON_BLOCKING.has(m)) void Promise.resolve().then(() => m.init(kernel)).catch(e => console.info('[load] 非關鍵模組略過', e));
  else await m.init(kernel);
}

// 共用光影管線（floor-001 aincrad-lighting）在場景就緒後接入，
// 軟體渲染或 ?lighting=legacy 時自動退回原本的渲染路徑。
loadSharedModules(kernel, { floorNumber: 56, floorTitle: '帕尼村與巨樹古道', lightingOnly: true });
