// ai_assisted: true · human_reviewed: false
// Core NPCs (13 NPC_DEFS + 2 Gate Guards), 4-period clock/tide schedules, auto-rig walk poses
// (stored strictly in n.walkRig — NEVER n.rig!), and Ivo/Nerys stationary handling (N5).
// Pure logic (zero Three.js imports, deterministic seeded PRNG); loaders & height sampler injected by engine.

import {
  buildRoute, createWalkerState, stepWalker, easeYaw, gaitFor, PRIO, NERYS_RADIUS
} from './npc-walk.js';
import { findStandingSpotNear, findLocalPath } from './npc-routes.js';
import { createInteractDirector } from './npc-interact.js';

const _gait = {};
const SHARED_NPC_BASE = '../../shared/models/npcs/';

/**
 * Watertight UV-seam-preserving vertex-cluster decimator for overly dense (>24k tri)
 * auto-rigged shared NPC GLBs (e.g. 147k-197k tris -> ~12k-15k tris).
 * Pure JS (zero Three.js imports); runs once per shared template BufferGeometry.
 */
export function decimateHeavyRig(group, cell = 0.020, minTris = 24000) {
  if (!group?.traverse) return 0;
  let savedTris = 0;
  group.traverse((o) => {
    if (!o?.isMesh || !o.geometry) return;
    const geo = o.geometry;
    geo.userData = geo.userData || {};
    if (geo.userData._f015Decimated) return;
    if (geo.morphAttributes && Object.keys(geo.morphAttributes).length > 0) {
      geo.userData._f015Decimated = true;
      return;
    }
    const pos = geo.attributes?.position;
    if (!pos || pos.count < 3) return;
    const idx = geo.index;
    const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    if (triCount <= minTris) {
      geo.userData._f015Decimated = true;
      return;
    }
    const nVerts = pos.count;
    let minX = 1e9, minY = 1e9, minZ = 1e9, maxX = -1e9, maxY = -1e9, maxZ = -1e9;
    for (let i = 0; i < nVerts; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const span = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1e-4);
    const step = Math.max(cell, span / 512), inv = 1 / step;
    const spMap = new Map(), vertSp = new Int32Array(nVerts);
    const spX = [], spY = [], spZ = [], spC = [];
    for (let i = 0; i < nVerts; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const gx = Math.min(1023, Math.max(0, ((x - minX) * inv) | 0));
      const gy = Math.min(1023, Math.max(0, ((y - minY) * inv) | 0));
      const gz = Math.min(1023, Math.max(0, ((z - minZ) * inv) | 0));
      const sk = gx + (gy << 10) + (gz << 20);
      let sid = spMap.get(sk);
      if (sid === undefined) {
        sid = spC.length; spMap.set(sk, sid);
        spX.push(x); spY.push(y); spZ.push(z); spC.push(1);
      } else {
        spX[sid] += x; spY[sid] += y; spZ[sid] += z; spC[sid]++;
      }
      vertSp[i] = sid;
    }
    for (let s = 0; s < spC.length; s++) {
      const c = 1 / spC[s]; spX[s] *= c; spY[s] *= c; spZ[s] *= c;
    }
    const uv = geo.attributes.uv, norm = geo.attributes.normal;
    const outMap = new Map(), vertOut = new Int32Array(nVerts), rep = [];
    const nX = norm ? [] : null, nY = norm ? [] : null, nZ = norm ? [] : null;
    for (let i = 0; i < nVerts; i++) {
      const sid = vertSp[i];
      const ub = uv ? ((((uv.getX(i) * 14) | 0) % 16) + 16) & 15 : 0;
      const vb = uv ? ((((uv.getY(i) * 14) | 0) % 16) + 16) & 15 : 0;
      const vk = sid * 256 + (ub << 4) + vb;
      let oid = outMap.get(vk);
      if (oid === undefined) {
        oid = rep.length; outMap.set(vk, oid); rep.push(i);
        if (norm) { nX.push(norm.getX(i)); nY.push(norm.getY(i)); nZ.push(norm.getZ(i)); }
      } else if (norm) {
        nX[oid] += norm.getX(i); nY[oid] += norm.getY(i); nZ[oid] += norm.getZ(i);
      }
      vertOut[i] = oid;
    }
    const outCount = rep.length;
    const seenTri = outCount < 16384 ? new Set() : null;
    const outIdx = [];
    for (let t = 0; t < triCount; t++) {
      const a = idx ? idx.getX(t * 3) : t * 3;
      const b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      const sa = vertSp[a], sb = vertSp[b], sc = vertSp[c];
      if (sa === sb || sb === sc || sc === sa) continue;
      const oa = vertOut[a], ob = vertOut[b], oc = vertOut[c];
      if (oa === ob || ob === oc || oc === oa) continue;
      if (seenTri) {
        const tk = oa * 268435456 + ob * 16384 + oc;
        if (seenTri.has(tk)) continue;
        seenTri.add(tk);
      }
      outIdx.push(oa, ob, oc);
    }
    const outTris = outIdx.length / 3;
    geo.userData._f015Decimated = true;
    if (outTris < 400 || outTris >= triCount * 0.78) return;

    const BufAttr = pos.constructor;
    const newPos = new Float32Array(outCount * 3);
    for (let k = 0; k < outCount; k++) {
      const sid = vertSp[rep[k]];
      newPos[k * 3] = spX[sid]; newPos[k * 3 + 1] = spY[sid]; newPos[k * 3 + 2] = spZ[sid];
    }
    geo.setAttribute('position', new BufAttr(newPos, 3));
    if (norm) {
      const newN = new Float32Array(outCount * 3);
      for (let k = 0; k < outCount; k++) {
        const x = nX[k], y = nY[k], z = nZ[k], l = Math.hypot(x, y, z) || 1;
        newN[k * 3] = x / l; newN[k * 3 + 1] = y / l; newN[k * 3 + 2] = z / l;
      }
      geo.setAttribute('normal', new BufAttr(newN, 3));
    }
    if (uv) {
      const newUv = new Float32Array(outCount * 2);
      for (let k = 0; k < outCount; k++) {
        const r = rep[k]; newUv[k * 2] = uv.getX(r); newUv[k * 2 + 1] = uv.getY(r);
      }
      geo.setAttribute('uv', new BufAttr(newUv, 2));
    }
    for (const name of ['skinIndex', 'skinWeight', 'color']) {
      const attr = geo.attributes[name];
      if (!attr) continue;
      const is = attr.itemSize, Ctor = attr.array?.constructor || Float32Array;
      const arr = new Ctor(outCount * is);
      for (let k = 0; k < outCount; k++) {
        const r = rep[k];
        arr[k * is] = attr.getX(r);
        if (is > 1) arr[k * is + 1] = attr.getY(r);
        if (is > 2) arr[k * is + 2] = attr.getZ(r);
        if (is > 3) arr[k * is + 3] = attr.getW(r);
      }
      geo.setAttribute(name, new BufAttr(arr, is, attr.normalized));
    }
    if (geo.attributes.tangent) geo.deleteAttribute('tangent');
    const IdxArr = outCount <= 65535 ? Uint16Array : Uint32Array;
    geo.setIndex(new BufAttr(new IdxArr(outIdx), 1));
    geo.computeBoundingBox?.();
    geo.computeBoundingSphere?.();
    savedTris += triCount - outTris;
  });
  return savedTris;
}

export const CORE_WALK_ROLES = Object.freeze({
  heinz:   { url: `${SHARED_NPC_BASE}npc_intel_ranger.glb`,              height: 1.74, role: 'npc_male' },
  marta:   { url: `${SHARED_NPC_BASE}npc_female_blacksmith_classic.glb`, height: 1.66, role: 'npc_female' },
  tobias:  { url: `${SHARED_NPC_BASE}npc_potion_crystal_merchant.glb`,   height: 1.74, role: 'npc_male' },
  klaus:   { url: '../floor-001/models/npc_blacksmith.glb',              height: 1.80, role: 'npc_blacksmith' },
  lotti:   { url: '../floor-001/models/npc_argo.glb',                    height: 1.60, role: 'npc_argo' },
  felix:   { url: `${SHARED_NPC_BASE}npc_potion_crystal_merchant.glb`,   height: 1.72, role: 'npc_male' },
  mina:    { url: `${SHARED_NPC_BASE}npc_female_blacksmith_lisbeth.glb`, height: 1.64, role: 'npc_female' },
  ingrid:  { url: `${SHARED_NPC_BASE}npc_female_blacksmith_classic.glb`, height: 1.68, role: 'npc_female' },
  baron:   { url: `${SHARED_NPC_BASE}npc_kob_shield_guard.glb`,          height: 1.82, role: 'npc_male' },
  otto:    { url: `${SHARED_NPC_BASE}npc_intel_ranger.glb`,              height: 1.72, role: 'npc_male' },
  ren:     { url: `${SHARED_NPC_BASE}npc_assault_light_knight.glb`,      height: 1.78, role: 'npc_male' },
  guard_w: { url: `${SHARED_NPC_BASE}npc_town_gate_guard.glb`,           height: 1.82, role: 'npc_male' },
  guard_e: { url: `${SHARED_NPC_BASE}npc_town_gate_guard.glb`,           height: 1.82, role: 'npc_male' }
});

/**
 * Any core NPC whose auto-rig deforms poorly during visual inspection can be listed here
 * to stay gracefully stationary while still turning smoothly toward visitors.
 */
export const STATIONARY_CORE_IDS = Object.freeze(new Set(['ivo', 'nerys']));

/**
 * Story routes & 4-period schedules for all 13 NPC_DEFS + 2 gate guards.
 * - Heinz & Lotti follow TIDE phases (`ebbing_drain`, `low_tide`, `rising_surge`, `high_tide`) per character cards.
 * - Marta, Klaus & Tobias follow CLOCK periods (`morning`, `afternoon`, `evening`, `night`) per character cards.
 * - Distant card locations (e.g. Lotti descending to niches, Heinz visiting tavern/crustflat, Tobias crossing ferry)
 *   are simplified to realistic directions within 18m of each NPC's home so players & quests never lose them.
 */
export const CORE_SCHEDULES = Object.freeze({
  ivo: {
    stationary: true,
    reason: 'no_walk_clip',
    r: 0.38,
    note: '懸索信差伊沃僅有 Idle/Talk/Greet 動作，留在西站副索旁；偶爾朝妮莉絲鐘樓方位張望但絕不主動碰面'
  },
  nerys: {
    stationary: true,
    reason: 'no_walk_clip',
    r: NERYS_RADIUS, // 0.80m clearance for 206 cm halberd "Sixty-Eight"
    note: '潮鐘守妮莉絲僅有 Idle/Talk/Greet 動作且手持 206cm 長戟，留在鐘樓旁值守；偶爾朝伊沃西站方位張望但絕不主動碰面'
  },
  heinz: {
    driver: 'tide',
    speed: 0.88,
    periods: {
      ebbing_drain: [
        { x: -78.0, z: 18.0, lookAt: [-78, 26], dwell: 10, why: '退水急洩期在雙擺潮鐘樓南階核對開窗前水位' },
        { x: -68.0, z: 16.5, lookAt: [-55, 16], dwell: 12, why: '走到崖口方向監聽鋼柱低鳴（角色卡南下白殼鹽灘簡化至 18m 內崖緣觀測）' },
        { x: -67.5, z: 11.5, lookAt: [-60, 5.8], dwell: 9, why: '往渡口方向確認側風與開窗潮位' },
        { x: -75.0, z: 15.0, lookAt: [-86.5, 19.5], dwell: 8, why: '繞回鐘樓北側廣場準備對時' }
      ],
      low_tide: [
        { x: -78.0, z: 18.0, lookAt: [-74, 36], dwell: 9, why: '低潮通行窗核對南階測潮表' },
        { x: -72.0, z: 24.5, lookAt: [-65, 32], dwell: 12, why: '往南側崖邊與洛緹方向確認石龕水位（簡化於 18m 內）' },
        { x: -67.0, z: 17.5, lookAt: [-50, 22], dwell: 12, why: '在崖沿靜聽谷底鋼柱 68Hz 共鳴音高' },
        { x: -74.5, z: 14.5, lookAt: [-78, 26], dwell: 8, why: '回望鐘樓大鐘比對 9 分 15 秒相位差' }
      ],
      rising_surge: [
        { x: -78.0, z: 18.0, lookAt: [-86.5, 19.5], dwell: 10, why: '急漲湧潮警戒緊守潮鐘樓前' },
        { x: -83.8, z: 19.2, lookAt: [-86.5, 19.5], dwell: 12, why: '走近妮莉絲鐘樓哨位對照兩邊報時與 45/20/5 分鐘聲' },
        { x: -73.0, z: 15.0, lookAt: [-60, 5.8], dwell: 10, why: '面向渡口與崖梯口催促尚未撤離的人回城' }
      ],
      high_tide: [
        { x: -78.0, z: 18.0, lookAt: [-78, 26], dwell: 10, why: '滿潮碧海期整理本輪潮汐測繪圖紙' },
        { x: -87.5, z: 24.0, lookAt: [-94, 24], dwell: 13, why: '走向潮痕亭酒館門外聽打撈異聞（簡化於 18m 內）' },
        { x: -82.5, z: 14.5, lookAt: [-96, 18], dwell: 9, why: '在鐘樓與酒館之間的廣場慢步整理紀錄冊' }
      ]
    }
  },
  lotti: {
    driver: 'tide',
    speed: 0.98,
    periods: {
      ebbing_drain: [
        { x: -74.0, z: 36.0, lookAt: [-75.2, 37.2], dwell: 10, why: '退水急洩期在石龕小屋黃銅掛牌架前核對紅白牌記' },
        { x: -71.5, z: 34.8, lookAt: [-72, 41], dwell: 9, why: '回巡查員小屋門口檢查備用繩梯與防鏽油' },
        { x: -67.5, z: 34.5, lookAt: [-55, 38], dwell: 11, why: '走到南崖邊俯瞰即將露出的鹽灘與避潮石龕退路' }
      ],
      low_tide: [
        { x: -74.0, z: 36.0, lookAt: [-75.2, 37.2], dwell: 9, why: '低潮窗口出發前翻檢三座石龕紅記掛牌' },
        { x: -67.0, z: 32.5, lookAt: [-50, 35], dwell: 11, why: '沿崖緣東望巡視低潮下谷動線（角色卡下谷至石龕簡化至 18m 內）' },
        { x: -71.5, z: 26.5, lookAt: [-78, 18], dwell: 10, why: '往北靠近海因茨測潮處確認退潮時窗餘裕' }
      ],
      rising_surge: [
        { x: -74.0, z: 36.0, lookAt: [-75.2, 37.2], dwell: 8, why: '急漲警戒在掛牌架上記錄已返城人數' },
        { x: -82.5, z: 23.0, lookAt: [-86.5, 19.5], dwell: 12, why: '鐘聲響後趕往鐘樓旁向妮莉絲清點石龕撤離人數' },
        { x: -69.0, z: 32.5, lookAt: [-58, 36], dwell: 10, why: '在崖口守望確認最後一批採鹽人安全上岸' }
      ],
      high_tide: [
        { x: -74.0, z: 36.0, lookAt: [-75.2, 37.2], dwell: 10, why: '滿潮期整理繩結與石龕檢修單' },
        { x: -84.0, z: 27.0, lookAt: [-94, 24], dwell: 12, why: '往潮痕亭酒館方向與老酒友瑪爾塔小酌透氣（簡化於 18m 內）' },
        { x: -71.5, z: 34.5, lookAt: [-72, 41], dwell: 10, why: '回小屋門前修補借出的備用繩索' }
      ]
    }
  },
  marta: {
    driver: 'clock',
    speed: 0.96,
    periods: {
      morning: [
        { x: -60.0, z: 5.8, lookAt: [-58, 0], dwell: 9, why: '清晨在主懸索西站試車檢索並確認三條鍛鋼主索張力' },
        { x: -55.8, z: 3.8, lookAt: [-48.5, 0], dwell: 10, why: '走到西站乘降台檢視煞車閘與風旗' },
        { x: -52.8, z: 8.6, lookAt: [-50, 9], dwell: 11, why: '走去副索站邊念伊沃別再違規偷跑副索' },
        { x: -61.5, z: -4.2, lookAt: [-58, 0], dwell: 9, why: '巡看北側絞盤與潮位刻度柱' }
      ],
      afternoon: [
        { x: -60.0, z: 5.8, lookAt: [-58, 0], dwell: 10, why: '日間鎮守懸索西站調度客貨與收取渡資' },
        { x: -65.5, z: 5.2, lookAt: [-72, 5], dwell: 10, why: '走向西站外待運貨堆核對雲帆商隊鹽箱交期' },
        { x: -56.0, z: 2.8, lookAt: [-48.5, 0], dwell: 9, why: '檢視出站吊籠滑輪與防風側旗' },
        { x: -62.5, z: -2.8, lookAt: [-59.5, -10.5], dwell: 8, why: '觀察峽口風勢是否逼近 14 m/s 停駛紅旗門檻' }
      ],
      evening: [
        { x: -60.0, z: 5.8, lookAt: [-58, 0], dwell: 9, why: '傍晚替三條主鋼索上防鏽油、收班檢修' },
        { x: -66.5, z: 12.2, lookAt: [-78, 18], dwell: 12, why: '沿港街南望鐘樓與潮痕亭方向準備找老酒友（簡化於 18m 內）' },
        { x: -63.5, z: 3.2, lookAt: [-58, 0], dwell: 9, why: '巡回西站檢點鎖好的晚班貨箱' }
      ],
      night: [
        { x: -60.0, z: 5.8, lookAt: [-58, 0], dwell: 12, why: '夜間鎖上西站煞車閘並留守機房外' },
        { x: -56.8, z: 4.0, lookAt: [-48.5, 0], dwell: 10, why: '傾聽夜風吹過主鋼索的震動頻率' },
        { x: -62.5, z: 2.6, lookAt: [-60, 5.8], dwell: 10, why: '巡看渡口夜燈確認無人私闖吊籠' }
      ]
    }
  },
  klaus: {
    driver: 'clock',
    speed: 0.90,
    periods: {
      morning: [
        { x: -94.0, z: -23.4, lookAt: [-93.5, -21.6], dwell: 10, why: '清晨檢視水淬槽溫度並預熱工坊雙槽鹽浴爐' },
        { x: -91.5, z: -23.2, lookAt: [-91.5, -21.0], dwell: 11, why: '在戶外鍛砧前整理今日要打的高碳防鏽鋼胚' },
        { x: -89.0, z: -23.2, lookAt: [-89.5, -21.6], dwell: 10, why: '觀察熔鹽槽橘紅火候是否均勻' },
        { x: -96.5, z: -23.6, lookAt: [-98, -28.4], dwell: 9, why: '回鍛造工坊門口搬取布魯諾送來的硬木炭' }
      ],
      afternoon: [
        { x: -91.5, z: -23.2, lookAt: [-91.5, -21.0], dwell: 11, why: '午後在鍛砧邊替攻略組與生活玩家修刃淬火' },
        { x: -89.0, z: -23.2, lookAt: [-89.5, -21.6], dwell: 10, why: '將高碳鋼刃浸入鹽浴回火槽防鹽蝕' },
        { x: -91.2, z: -18.2, lookAt: [-88, -14], dwell: 10, why: '走到鍛造街前迎候前來交換裝備與沉鐵的旅人' },
        { x: -94.0, z: -23.4, lookAt: [-93.5, -21.6], dwell: 9, why: '回水淬槽檢驗冷卻刃面有沒有生出紅斑' }
      ],
      evening: [
        { x: -89.0, z: -23.2, lookAt: [-89.5, -21.6], dwell: 10, why: '傍晚清撈鹽浴槽殘渣並收檢火鉗' },
        { x: -88.2, z: -17.5, lookAt: [-84, -12], dwell: 11, why: '走到鹽崖鍛造街口吹海風透氣、看收工行人' },
        { x: -95.8, z: -22.8, lookAt: [-98, -28.4], dwell: 10, why: '清點工坊外備料架上的精鋼碎塊' },
        { x: -94.0, z: -23.4, lookAt: [-91.5, -21.0], dwell: 9, why: '回鍛爐前確認餘溫平穩' }
      ],
      night: [
        { x: -95.5, z: -23.5, lookAt: [-98, -28.4], dwell: 12, why: '夜間巡看鹽崖工坊門鎖與炭堆防火' },
        { x: -91.5, z: -23.2, lookAt: [-91.5, -21.0], dwell: 11, why: '在封好爐火的鍛砧前收妥工具' },
        { x: -94.0, z: -23.4, lookAt: [-93.5, -21.6], dwell: 11, why: '檢查淬火水槽蓋板防夜間海霧落灰' }
      ]
    }
  },
  tobias: {
    driver: 'clock',
    speed: 0.96,
    periods: {
      morning: [
        { x: 64.0, z: 6.5, lookAt: [70, 12], dwell: 10, why: '清晨在東岸索爾特崖中繼倉驗收剛刮回的粗鹽與魚排' },
        { x: 68.5, z: 1.5, lookAt: [67.5, -0.6], dwell: 11, why: '走到鹽市集攤前向老鹽婦瑪琳秤重封蠟並核對收購價' },
        { x: 73.2, z: 0.5, lookAt: [75, -2], dwell: 9, why: '在修理補給台旁檢查跨層貨箱封蠟與防鏽油庫存' },
        { x: 65.5, z: 9.2, lookAt: [70, 12], dwell: 9, why: '回中繼倉屋簷下搓著契約紙估算損耗率' }
      ],
      afternoon: [
        { x: 64.0, z: 6.5, lookAt: [58, 0], dwell: 9, why: '午後整理準備搭吊籠發往布萊恩港的精鹽帳單' },
        { x: 62.2, z: -2.2, lookAt: [60.5, -5.2], dwell: 11, why: '走到東岸渡口前與托倫打聽西站瑪爾塔有沒有掛紅旗停駛' },
        { x: 68.5, z: 1.5, lookAt: [66, -3.5], dwell: 10, why: '繞回鹽市集與商盟搬運工點收往第 8 層的貨物' },
        { x: 73.5, z: 4.5, lookAt: [86, 0], dwell: 9, why: '朝東岸曬鹽池方向查看今日結晶產量' }
      ],
      evening: [
        { x: 64.0, z: 6.5, lookAt: [70, 12], dwell: 11, why: '傍晚整理中繼倉日結帳本（角色卡往西岸潮痕亭簡化留駐索爾特崖 18m 內）' },
        { x: 71.2, z: 3.5, lookAt: [66, -3.5], dwell: 10, why: '沿索爾特崖主街巡聽各層物價風聲與公會採購動向' },
        { x: 67.5, z: 0.8, lookAt: [67.5, -0.6], dwell: 10, why: '在收攤前的鹽市燈下向瑪琳核對隔日墊付貨款' }
      ],
      night: [
        { x: 64.0, z: 6.5, lookAt: [70, 12], dwell: 12, why: '夜間巡檢索爾特崖中繼倉封蠟鹽桶與跨層貨箱' },
        { x: 65.5, z: 9.0, lookAt: [70, 12], dwell: 11, why: '在倉房門廊確認夜班商隊護衛交接無虞' },
        { x: 62.5, z: 4.2, lookAt: [58, 0], dwell: 10, why: '望向峽口夜霧與停運的懸索渡口' }
      ]
    }
  },
  felix: {
    driver: 'static', speed: 0.94,
    waypoints: [
      { x: -208.5, z: 24.5, lookAt: [-200, 14], dwell: 10, why: '在海風市集總管攤位迎客並清點當日雜貨' },
      { x: -212.5, z: 20.5, lookAt: [-198, 6], dwell: 10, why: '走到市集廣場中央招呼往來冒險者與查看急件鹽箱' },
      { x: -208.2, z: 3.4, lookAt: [-215.5, -20], dwell: 10, why: '往米娜裝備坊方向走去核對市集聯合貨單' },
      { x: -201.0, z: 27.8, lookAt: [-208, 24], dwell: 9, why: '巡看市集街口備貨箱再折回總管攤位' }
    ]
  },
  mina: {
    driver: 'static', speed: 0.92,
    waypoints: [
      { x: -215.5, z: -20.0, lookAt: [-203, -12], dwell: 10, why: '在海風市集裝備坊清點防鏽裝備與交換庫存' },
      { x: -212.5, z: -9.5, lookAt: [-208, 24], dwell: 10, why: '走到市集街口與費利克斯交流鍛造料單' },
      { x: -212.0, z: -26.5, lookAt: [-258, -36], dwell: 10, why: '試聽西崖與南東岬角大燈塔之間的潮鐘和聲' },
      { x: -216.5, z: -15.0, lookAt: [-222, -14], dwell: 9, why: '檢視裝備坊側架上新打好的防鹽護具' }
    ]
  },
  ingrid: {
    driver: 'static', speed: 0.94,
    waypoints: [
      { x: 212.0, z: 16.0, lookAt: [216, 10], dwell: 10, why: '在東台風車鹽田鎮核對四座抽滷風車轉速表' },
      { x: 211.0, z: 10.5, lookAt: [216, 10], dwell: 10, why: '走到風車鎮中心噴泉旁觀測今日海風方向' },
      { x: 217.5, z: 15.5, lookAt: [224, 16], dwell: 11, why: '巡看東側梯田結晶鹽池與滷水引槽閥門' },
      { x: 219.5, z: 11.0, lookAt: [216, 10], dwell: 9, why: '繞行風車廣場南側傾聽齒輪運轉是否合拍' }
    ]
  },
  baron: {
    driver: 'static', speed: 0.92,
    waypoints: [
      { x: 45.5, z: -116.5, lookAt: [20, -118], dwell: 10, why: '在錨石站 DKB 前哨入口戒備海門城牆動向' },
      { x: 49.0, z: -115.0, lookAt: [49.5, -109.5], dwell: 9, why: '巡視東側棧橋來路與前哨方向牌' },
      { x: 48.0, z: -120.0, lookAt: [45.5, -120], dwell: 10, why: '檢查錨石站避潮營地高台防線（高於滿潮 4m）' },
      { x: 43.2, z: -118.5, lookAt: [0, -152], dwell: 11, why: '遠眺北方沉潮海閘塔與北西古閘洩壓閥方位' }
    ]
  },
  otto: {
    driver: 'static', speed: 0.96,
    waypoints: [
      { x: -102.5, z: 169.5, lookAt: [-96, 158], dwell: 10, why: '在西南海霧鹽沼邊緣觀測濃霧與礁霧蜥動向' },
      { x: -99.2, z: 165.8, lookAt: [-96, 158], dwell: 10, why: '沿鹽沼木棧端點巡看通往礁灣碼頭的走私暗道' },
      { x: -104.2, z: 164.5, lookAt: [-110, 171], dwell: 10, why: '偵察西側岩坡留意暗號箱相關蹤跡' },
      { x: -106.0, z: 169, lookAt: [-102.5, 169.5], dwell: 9, why: '折回觀測高點警戒沼澤濕地邊界' }
    ]
  },
  ren: {
    driver: 'static', speed: 0.95,
    waypoints: [
      { x: 166.0, z: -140.0, lookAt: [160, -145], dwell: 10, why: '在北東 ALS 前進營點檢總攻集結物資' },
      { x: 170.5, z: -137.5, lookAt: [166, -140], dwell: 10, why: '巡視東側補給帳篷與攻略組成員編組' },
      { x: 168.5, z: -144.0, lookAt: [0, -152], dwell: 11, why: '站在北坡眺望沉潮海閘塔方向盤算支援時機' },
      { x: 162.8, z: -142.0, lookAt: [166, -140], dwell: 9, why: '巡查營地西側警戒線後返回指揮帳' }
    ]
  },
  guard_w: {
    driver: 'static', speed: 0.90,
    waypoints: [
      { x: -134.5, z: -5.0, lookAt: [-148, -4], dwell: 10, why: '布萊恩港西城門內側北崗值哨盤查進出旅人' },
      { x: -134.5, z: 4.5, lookAt: [-148, 4], dwell: 10, why: '沿西門內道換班巡檢南側城門崗位' },
      { x: -131.5, z: 4.0, lookAt: [-120, 0], dwell: 8, why: '轉頭巡視西城廣場來往商旅' },
      { x: -131.5, z: -4.5, lookAt: [-120, 0], dwell: 8, why: '回望城門拱廊折返北側哨位' }
    ]
  },
  guard_e: {
    driver: 'static', speed: 0.90,
    waypoints: [
      { x: 116.0, z: 2.2, lookAt: [130, 2], dwell: 10, why: '索爾特崖東城門北側站哨戒備東台來路' },
      { x: 116.0, z: 9.2, lookAt: [130, 9], dwell: 10, why: '沿東門城道換班巡至南側崗位' }
    ]
  }
});

/** Determine active period key for a core NPC based on clock hours or tide phase. */
export function getCorePeriodKey(id, { hours = 10, tidePhaseId = 'low_tide' } = {}) {
  const spec = CORE_SCHEDULES[id];
  if (!spec || spec.stationary) return 'stationary';
  if (spec.driver === 'tide') {
    if (spec.periods[tidePhaseId]) return tidePhaseId;
    return 'low_tide';
  }
  if (spec.driver === 'clock') {
    const h = ((hours % 24) + 24) % 24;
    if (id === 'marta') return h >= 5 && h < 10 ? 'morning' : h >= 10 && h < 17 ? 'afternoon' : h >= 17 && h < 21 ? 'evening' : 'night';
    if (id === 'klaus') return h >= 6 && h < 11 ? 'morning' : h >= 11 && h < 18 ? 'afternoon' : h >= 18 && h < 22 ? 'evening' : 'night';
    if (id === 'tobias') return h >= 7 && h < 10 ? 'morning' : h >= 10 && h < 19 ? 'afternoon' : h >= 19 && h < 23 ? 'evening' : 'night';
    return h >= 6 && h < 12 ? 'morning' : h >= 12 && h < 18 ? 'afternoon' : h >= 18 && h < 22 ? 'evening' : 'night';
  }
  return 'static';
}

/** Validate core waypoints against engine static colliders & walkable height so nobody clips walls/cliffs. */
export function resolveCoreRoute(id, rawWaypoints, homeX, homeY, homeZ, speed, isWalkable, r = 0.35) {
  if (!rawWaypoints || rawWaypoints.length < 2) return null;
  const maxHomeDist = 18.0;
  const snapped = [];
  for (let i = 0; i < rawWaypoints.length; i++) {
    const wp = rawWaypoints[i];
    if (Math.hypot(wp.x - homeX, wp.z - homeZ) > maxHomeDist) continue;
    const h = isWalkable(wp.x, homeY, wp.z, r);
    const spot = (h !== null && h !== false && Math.abs(h - homeY) < 2.2)
      ? { x: wp.x, y: h, z: wp.z }
      : findStandingSpotNear(wp.x, wp.z, homeX, homeY, homeZ, 0.9, maxHomeDist, r, isWalkable);
    if (!spot) continue;
    snapped.push({
      x: spot.x, y: spot.y, z: spot.z,
      dwell: wp.dwell ?? 9, dwellMax: (wp.dwell ?? 9) + 4,
      lookAt: wp.lookAt || null, clip: 'Idle', why: wp.why || ''
    });
  }
  if (snapped.length < 2) return null;
  const verified = [snapped[0]];
  for (let i = 1; i < snapped.length; i++) {
    const prev = verified[verified.length - 1];
    const cur = snapped[i];
    const leg = findLocalPath(prev.x, prev.y, prev.z, cur.x, cur.z, homeX, prev.y, homeZ, maxHomeDist, r, isWalkable);
    if (!leg || !leg.length) continue;
    for (let k = 0; k < leg.length - 1; k++) {
      verified.push({ x: leg[k].x, y: leg[k].y, z: leg[k].z, dwell: 0, dwellMax: 0, clip: 'Walk', why: '' });
    }
    const lp = leg[leg.length - 1];
    verified.push({ ...cur, x: lp.x, y: lp.y, z: lp.z });
  }
  if (verified.filter((w) => w.dwell > 0).length < 2) return null;
  let canLoop = verified.length >= 3;
  if (canLoop) {
    const last = verified[verified.length - 1];
    const first = verified[0];
    const close = findLocalPath(last.x, last.y, last.z, first.x, first.z, homeX, last.y, homeZ, maxHomeDist, r, isWalkable);
    if (close && close.length > 0) {
      for (let k = 0; k < close.length - 1; k++) {
        verified.push({ x: close[k].x, y: close[k].y, z: close[k].z, dwell: 0, dwellMax: 0, clip: 'Walk', why: '' });
      }
    } else {
      canLoop = false;
    }
  }
  return buildRoute({ id: `core:${id}`, waypoints: verified, loop: canLoop, speed, cornerRadius: 1.1 });
}

/**
 * Create the core NPC life controller (for all engine.npcs, including unknown future NPC_DEFS entries).
 * Loads enableAutoRig models into `n.walkRig` (NEVER `n.rig`!).
 */
export function createCoreNpcLife(engine, { registry, interact, loadModel = null, getWalkableHeight = null } = {}) {
  const entries = [];
  const interactByNpc = new Map();
  for (let i = 0; i < (engine.interactables || []).length; i++) {
    const it = engine.interactables[i];
    if (it.type === 'npc' && it.npcId) interactByNpc.set(it.npcId, it);
  }
  const heightAt = getWalkableHeight || ((x, z, y) => y ?? 32);

  const isCoreWalkable = (x, y, z, r = 0.35) => {
    const h = heightAt(x, z, y + 0.8);
    if (!Number.isFinite(h) || Math.abs(h - y) > 0.65) return null;
    if (h < (engine.waterY ?? 0.2) + 0.25) return null;
    if (engine._resolveHorizontalColliders) {
      const res = engine._resolveHorizontalColliders(x, z, h, Math.max(0.32, r), false);
      if (Math.hypot(res.x - x, res.z - z) > 0.08) return null;
    }
    return h;
  };

  // Ivo & Nerys glance subtly toward each other's compass bearing (never meeting!)
  const IVO_HOME = { x: -50, z: 9 };
  const NERYS_HOME = { x: -86.5, z: 19.5 };

  const npcs = engine.npcs || [];
  for (let i = 0; i < npcs.length; i++) {
    const n = npcs[i];
    const id = n.def.id;
    const spec = CORE_SCHEDULES[id] || null;
    const homeX = n.def.x, homeZ = n.def.z;
    const homeY = n.y ?? heightAt(homeX, homeZ);
    const isStat = !spec || Boolean(spec.stationary) || STATIONARY_CORE_IDS.has(id);
    const rad = spec?.r ?? (id === 'nerys' ? NERYS_RADIUS : 0.35);
    n._radius = rad;

    // Build initial route (or null if stationary / unknown NPC_DEFS entry -> stays put without error!)
    const routeCache = new Map();
    let periodKey = isStat ? 'stationary' : getCorePeriodKey(id, {
      hours: engine.aincradClock?.time?.hours ?? 10,
      tidePhaseId: engine.tidePhase?.id ?? 'low_tide'
    });
    const getRouteForPeriod = (pk) => {
      if (isStat || !spec) return null;
      if (routeCache.has(pk)) return routeCache.get(pk);
      const raw = spec.driver === 'static' ? spec.waypoints : spec.periods?.[pk];
      const built = resolveCoreRoute(id, raw, homeX, homeY, homeZ, spec.speed ?? 0.94, isCoreWalkable, rad);
      routeCache.set(pk, built);
      return built;
    };

    const initRoute = getRouteForPeriod(periodKey);
    const lookTargets = id === 'ivo'
      ? [
          { yaw: n.def.rotY, dwell: 12, dwellVar: 6 },
          { yaw: n.def.rotY + 0.45, dwell: 8, dwellVar: 5 },
          { yaw: Math.atan2(NERYS_HOME.x - homeX, NERYS_HOME.z - homeZ), dwell: 5, dwellVar: 3 }
        ]
      : id === 'nerys'
      ? [
          { yaw: n.def.rotY, dwell: 13, dwellVar: 6 },
          { yaw: n.def.rotY - 0.4, dwell: 8, dwellVar: 5 },
          { yaw: Math.atan2(IVO_HOME.x - homeX, IVO_HOME.z - homeZ), dwell: 5, dwellVar: 3 }
        ]
      : null;

    const walker = createWalkerState({
      id: `core:${id}`,
      group: 'core',
      x: homeX, y: homeY, z: homeZ,
      yaw: n.def.rotY || 0,
      r: rad,
      priority: isStat ? PRIO.STATIONARY : PRIO.WALKER,
      route: initRoute,
      stationary: isStat || !initRoute,
      lookTargets,
      startPhase: 0
    });
    if (!walker.stationary) {
      walker.dwell = (i % 5) * 0.6;
      walker.lastStopIdx = 0;
      const wh = heightAt(walker.x, walker.z, homeY + 0.8);
      if (Number.isFinite(wh) && Math.abs(wh - homeY) < 1.5) walker.y = wh;
      n.mesh.position.set(walker.x, walker.y, walker.z);
      n.def.x = walker.x;
      n.def.z = walker.z;
      n.y = walker.y;
    }
    walker._host = n;
    walker._isNamed = true;
    n._walkRouted = !walker.stationary;
    n._walkState = walker;

    // Load auto-rigged walking visual into n.walkRig (NEVER n.rig!) for non-Ivo/Nerys core NPCs
    const glbCfg = !n.rig && CORE_WALK_ROLES[id] ? CORE_WALK_ROLES[id] : null;
    if (loadModel && glbCfg && !n.walkRig && !n._walkRigLoading) {
      n._walkRigLoading = true;
      loadModel(glbCfg.url, {
        targetHeight: glbCfg.height,
        role: glbCfg.role,
        enableAutoRig: true
      }).then((rig) => {
        if (!rig?.group || engine._disposed) return;
        decimateHeavyRig(rig.group);
        // Match world-engine static NPC shadow budget (castShadow: false) so draw calls never exceed baseline
        rig.group.traverse?.((obj) => {
          if (obj.isMesh) { obj.castShadow = false; obj.receiveShadow = true; }
        });
        // Remove previous static glbVisual if any
        if (n.glbVisual && n.glbVisual !== rig.group) {
          n.glbVisual.removeFromParent();
        }
        n.walkRig = rig; // NEVER n.rig!
        n.glbVisual = rig.group;
        const dSq = (n.def.x - engine.playerPos.x) ** 2 + (n.def.z - engine.playerPos.z) ** 2;
        const near = dSq <= 14 * 14;
        rig.group.visible = near;
        if (n.mesh.userData.procBody) n.mesh.userData.procBody.visible = !near;
        n.mesh.add(rig.group);
        rig.updatePose?.({ speed: 0, walkPhase: 0, time: 0, combatReady: false });
        engine.menuDirty = true;
      }).catch(() => {});
    }

    entries.push({
      id, n, spec, walker, isStat, homeX, homeY, homeZ,
      periodKey, getRouteForPeriod, walkPhase: i * 1.1,
      interactable: interactByNpc.get(id) || null
    });
  }

  let periodCheckT = 0;
  const interactDir = interact || createInteractDirector({ seed: 15060 });
  const _allCoreWalkers = [];

  const CORE_OUTER_SKIP_SQ = 500 * 500;
  const WALK_RIG_LOD_SQ = 14 * 14;
  const TALK_RIG_LOD_SQ = 22 * 22;

  function update(dt) {
    if (dt <= 0) return;
    const playerPos = engine.playerPos;
    const camPos = engine.camera?.position || null;
    if (playerPos && (playerPos.x * playerPos.x + playerPos.z * playerPos.z) > CORE_OUTER_SKIP_SQ &&
        (!camPos || (camPos.x * camPos.x + camPos.z * camPos.z) > CORE_OUTER_SKIP_SQ)) {
      return;
    }
    const hours = engine.aincradClock?.time?.hours ?? 10;
    const tidePhaseId = engine.tidePhase?.id ?? 'low_tide';
    const talkingId = engine.talkingNpcId;
    const isFast = engine.qualityMode === 'fast';
    const isOrbit = engine.camMode === 'orbit' || (camPos ? camPos.y > 160 : false);
    const camOnlyLod = engine.camMode === 'qa' || engine.camMode === 'orbit';
    const mw = engine.camera?.matrixWorldInverse?.elements || null;
    let camFwdX = 0, camFwdZ = 0, hasCone = false;
    if (mw) {
      const fx = -mw[2], fz = -mw[10], fl = Math.hypot(fx, fz);
      if (fl > 0.2) { camFwdX = fx / fl; camFwdZ = fz / fl; hasCone = true; }
    }

    // Drive core + East villager + patrol inter-NPC interactions ONLY within 68m of player
    // so distant cliffs never burn their 40s interaction cooldown off-screen before the player arrives!
    _allCoreWalkers.length = 0;
    const intCutSq = 68 * 68;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (((e.n.def.x - playerPos.x) ** 2 + (e.n.def.z - playerPos.z) ** 2) > intCutSq) continue;
      _allCoreWalkers.push(e.walker);
    }
    const fillWalkers = engine.mapFill?.getWalkers?.();
    if (fillWalkers) {
      for (let i = 0; i < fillWalkers.length; i++) {
        const fw = fillWalkers[i];
        if (((fw.x - playerPos.x) ** 2 + (fw.z - playerPos.z) ** 2) > intCutSq) continue;
        _allCoreWalkers.push(fw);
      }
    }
    interactDir.update(dt, engine.elapsed || 0, {
      walkers: _allCoreWalkers,
      playerPos,
      talkingNpcId: talkingId,
      isWalkable: isCoreWalkable,
      registry
    });

    periodCheckT -= dt;
    const checkPeriod = periodCheckT <= 0;
    if (checkPeriod) periodCheckT = 1.5;

    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const { n, walker } = e;

      // Skip far-away core NPCs in fast quality (> 75m from player)
      const dxP = n.def.x - playerPos.x, dzP = n.def.z - playerPos.z;
      const distSqP = dxP * dxP + dzP * dzP;
      if (isFast && distSqP > 75 * 75) {
        if (walker.actor) walker.actor.active = false;
        continue;
      }

      // Check 4-period schedule switch when not currently talking or interacting
      if (checkPeriod && !e.isStat && !walker.interacting && talkingId !== e.id) {
        const nextPk = getCorePeriodKey(e.id, { hours, tidePhaseId });
        if (nextPk !== e.periodKey) {
          const nextRoute = e.getRouteForPeriod(nextPk);
          if (nextRoute) {
            e.periodKey = nextPk;
            walker.route = nextRoute;
            walker.s = 0;
            walker.dir = 1;
            walker.lastStopIdx = -1;
            walker.dwell = 0;
          }
        }
      }

      const isTalking = talkingId === e.id;
      const onScreen = Boolean(n.mesh?.visible && distSqP < 65 * 65);
      stepWalker(walker, dt, {
        registry,
        isWalkable: isCoreWalkable,
        playerPos,
        talkingToPlayer: isTalking,
        stopNearPlayerDist: 0, // Core NPCs pause when actually talking (E) or yielding to player body
        coarse: !onScreen
      });

      // Sync visual mesh, cloned def.x/z (minimap/collider/shield/LOD), and interactable anchor
      if (e.id === 'ivo' || e.id === 'nerys') {
        // Strictly stationary! Only ease n.mesh.rotation.y gently; NEVER touch n.rig head/clips!
        n.mesh.rotation.y = easeYaw(n.mesh.rotation.y, walker.yaw, dt, 1.8);
      } else {
        const snapY = heightAt(walker.x, walker.z, walker.y + 0.8);
        if (Number.isFinite(snapY) && Math.abs(snapY - walker.y) < 1.2) walker.y = snapY;
        n.mesh.position.set(walker.x, walker.y, walker.z);
        n.mesh.rotation.y = walker.yaw;
        n.def.x = walker.x;
        n.def.z = walker.z;
        n.y = walker.y;
        if (e.interactable) {
          e.interactable.x = walker.x;
          e.interactable.y = walker.y;
          e.interactable.z = walker.z;
        }
      }

      const moving = walker.wantMove && walker.speed > 0.08;
      n._walkMoving = moving;
      n._walkWaiting = walker.dwell > 0 || walker.interacting || isTalking;
      n._clip = walker.clip;
      n._interactId = walker.actor?.interactId || null;

      // Enforce 14m (22m talking) + camera-cone proxy LOD for auto-rigged shared NPCs (leaves Ivo/Nerys native n.rig untouched)
      if (n.walkRig && n.glbVisual && !n.rig) {
        let bestDSq = distSqP;
        let inCone = true;
        if (camPos) {
          const cdx = n.def.x - camPos.x, cdz = n.def.z - camPos.z;
          const camDSq = cdx * cdx + cdz * cdz;
          bestDSq = camOnlyLod ? camDSq : Math.min(distSqP, camDSq);
          if (hasCone && camDSq > 16) {
            inCone = (cdx * camFwdX + cdz * camFwdZ) >= -0.25 * Math.sqrt(camDSq);
          }
        }
        const lodSq = isTalking ? TALK_RIG_LOD_SQ : WALK_RIG_LOD_SQ;
        const showWalkRig = !isOrbit && inCone && bestDSq <= lodSq;
        n.glbVisual.visible = showWalkRig;
        if (n.mesh?.userData?.procBody) n.mesh.userData.procBody.visible = !showWalkRig;
      }

      // Update walkRig pose ONLY when visible & close enough (N7: off-screen skips animation; 30Hz throttle when idle or >7m)
      if (n.walkRig?.updatePose && n.mesh.visible && n.glbVisual?.visible) {
        const throttlePose = !moving || distSqP > 49;
        e._poseDt = (e._poseDt || 0) + dt;
        if (!throttlePose || e._poseDt >= 1 / 30) {
          const pdt = throttlePose ? e._poseDt : dt;
          e._poseDt = 0;
          const g = gaitFor(moving ? walker.speed : 0, CORE_WALK_ROLES[e.id]?.height, _gait);
          e.walkPhase += pdt * g.rate;
          e.stride = (e.stride || 0) + (g.blend - (e.stride || 0)) * Math.min(1, pdt * 9);
          n.walkRig.updatePose({
            speed: e.stride,
            walkPhase: e.walkPhase,
            time: engine.elapsed + i * 1.7,
            combatReady: false
          });
        }
      }
    }
  }

  return {
    entries,
    walkers: entries.map((e) => e.walker),
    interact: interactDir,
    isWalkable: isCoreWalkable,
    update
  };
}
