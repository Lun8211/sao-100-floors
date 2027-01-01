/**
 * 第 55 層 格朗札姆 — 延伸玩法系統（2026-12-31）
 * 8 每日事件/巡邏商隊/特價牌、9 生活技能（烹飪/採集計數/使魔）、
 * 12 NPC 日程查詢/親密度支線。5 雙語字典在 i18n55.js、面板在 ui/ext55-ui.js。
 * 基底：trade55（Cardinal 定價/交易/野外）之上疊加，不覆蓋其成果；
 * 只用其公開介面 addCol/addMaterial/refundCol/tradeState/addAffinity55。
 * 經濟紅線：Col 獎勵全走 addCol(repeat:true) 計入每日上限 8,800；
 * 特價是成交後退款（折扣非收入）。
 */
import {
  dailyEvent55, saleOfDay55, saleRefund55, caravanState55, RECIPES55,
  recipeById55, canCook55, skillLevel55, AFFINITY_QUESTS55, questStage55,
} from "./ext55-logic.js";
import { goodsById } from "./economy-config.js";
import { t55, itemName55 } from "./i18n55.js";

let kernel;
const SAVE_KEY = "floor055_ext";
let S = null;
let lang = "zh";
let cart = null, cartLabel = null, cartSeg = 0, cartDir = 1, cartPause = 0;
let fam = null, famLabel = null, famHealT = 0, extT = 0;
let signMesh = null, signDate = null, signCheckT = 0;
const ROUTE = [[-10.5, 15.5], [0, 17], [22, 17.5], [42, 6]]; // 商隊驛站→廣場→東大道→東門

/* Asia/Taipei 換日＋分開記進度：本模組自存 day 日序，只前進不後退 */
export const dayIndex55 = (nowMs = Date.now()) => Math.floor((nowMs + 8 * 3600e3) / 86400e3);
export const dayKeyOfIndex55 = idx => {
  const d = new Date(idx * 86400e3);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
};
export function todayStr55(nowMs = Date.now()) {
  return dayKeyOfIndex55(dayIndex55(nowMs instanceof Date ? nowMs.getTime() : nowMs));
}
const indexOfDayKey55 = key => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || "");
  return m ? Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400e3) : null;
};
function defaults() {
  return { day: dayIndex55(), date: todayStr55(), counters: { fish: 0, gather: 0, cook: 0, deliver: 0, caravan: 0 },
    eventClaimed: false, questStage: {}, skills: { fish: 0, cook: 0, gather: 0, bond: 0 },
    fishStock: {}, dishes: {}, familiar: { summoned: false } };
}
function st() {
  if (!S) {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(SAVE_KEY) || "null"); } catch (e) { /* 忽略 */ }
    S = { ...defaults(), ...(raw || {}) };
    S.counters = { ...defaults().counters, ...(S.counters || {}) };
    S.skills = { ...defaults().skills, ...(S.skills || {}) };
    S.familiar = { summoned: false, ...(S.familiar || {}) };
  }
  const today = dayIndex55();
  const stored = Number.isFinite(S.day) ? Math.floor(S.day) : indexOfDayKey55(S.date);
  if (stored == null) { S.day = today; S.date = dayKeyOfIndex55(today); }
  else if (today > stored) {               // 換日：今日計數/事件重置，技能/庫存/支線保留
    S.day = today; S.date = dayKeyOfIndex55(today);
    S.counters = defaults().counters;
    S.eventClaimed = false;
  } else { S.day = stored; S.date = dayKeyOfIndex55(stored); } // 倒退不重置
  return S;
}
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(st())); } catch (e) { /* 忽略 */ } }
const L = () => lang;
function addXp(skill, xp) {
  const s = st(), before = skillLevel55(s.skills[skill]).level;
  s.skills[skill] += xp;
  const after = skillLevel55(s.skills[skill]).level;
  if (after > before) kernel.toast?.(
    (L() === "en" ? "Life skill level up" : "生活技能升級"),
    `${skill} Lv.${after}`, 3);
  save();
}
function stock() {
  const t = kernel.tradeState ? kernel.tradeState() : { materials: {}, inventory: {} };
  return { fish: st().fishStock, mat: t.materials, goods: t.inventory, dish: st().dishes };
}
function takeStock(src, name, n) {
  if (src === "mat") {  // 素材在 trade 存檔：經 addMaterial 負數扣除
    const have = (kernel.tradeState?.().materials || {})[name] || 0;
    if (have < n) return false;
    kernel.addMaterial(name, -n); return true;
  }
  const bag = src === "fish" ? st().fishStock : src === "dish" ? st().dishes : null;
  if (!bag || (bag[name] || 0) < n) return false;
  bag[name] -= n; if (bag[name] <= 0) delete bag[name];
  save(); return true;
}

/* ── 9 生活技能：釣魚/採集 hook（minigames/wild-expansion 加法呼叫）── */
function extFishCaught(fish) {
  const s = st();
  s.fishStock[fish.name] = (s.fishStock[fish.name] || 0) + 1;
  s.counters.fish++;
  addXp("fish", 8 + (fish.rarity || 0) * 6); save();
}
function extGathered(mat) {
  const s = st();
  s.counters.gather++;
  addXp("gather", 6);
  const lv = skillLevel55(s.skills.gather).level;
  if (Math.random() < Math.min(0.2, lv * 0.02) && kernel.addMaterial) {
    kernel.addMaterial(mat, 1);
    kernel.toast?.(L() === "en" ? "Gathering bonus" : "採集加成",
      `${itemName55(mat, L())} +1（${L() === "en" ? "Gathering" : "採集"} Lv.${lv}）`, 2.4);
  }
  save();
}
function cook(recipeId) {
  const r = recipeById55(recipeId);
  if (!r || !canCook55(r, stock())) {
    kernel.toast?.(L() === "en" ? "Missing ingredients" : "食材不足",
      r ? r.inputs.map(i => `${itemName55(i.name, L())}×${i.n}`).join("、") : "", 2.8);
    return false;
  }
  for (const i of r.inputs) {
    if (i.src === "goods") {  // 雜貨庫存扣除：經 trade inventory（expState 為即時參照）
      const inv = kernel.expState.inventory;
      inv[i.name] -= i.n; if (inv[i.name] <= 0) delete inv[i.name];
      kernel.persistCol?.();
    } else takeStock(i.src, i.name, i.n);
  }
  const s = st();
  s.dishes[r.zh] = (s.dishes[r.zh] || 0) + 1;
  s.counters.cook++;
  addXp("cook", r.xp); save();
  kernel.sfx?.("heal");
  kernel.toast?.(`${t55(L(), "cooking")} · ${L() === "en" ? r.en : r.zh}`,
    `HP +${r.heal.toLocaleString("en-US")} · ${t55(L(), "regen")} ${r.regen}/s×60s`, 3.2);
  return true;
}
let regenUntil = 0, regenPerSec = 0;
function eatDish(name) {
  const r = RECIPES55.find(x => x.zh === name);
  if (!r || !takeStock("dish", name, 1)) return false;
  const p = kernel.player;
  p.hp = Math.min(p.maxHp, p.hp + r.heal);
  p.stamina = 100;
  regenPerSec = r.regen; regenUntil = extT + 60;
  kernel.sfx?.("heal"); kernel.refreshHUD?.();
  kernel.toast?.(L() === "en" ? r.en : r.zh, `HP +${r.heal.toLocaleString("en-US")}`, 2.8);
  return true;
}

/* ── 使魔「小鋼」（雪貂）：跟隨、餵食、羈絆回復 ── */
function buildFamiliar() {
  const T = kernel.THREE, g = new T.Group();
  const fur = kernel.std({ color: 0xe8e2d4, roughness: .85 });
  const dark = kernel.std({ color: 0x4a4238, roughness: .8 });
  const body = new T.Mesh(new T.SphereGeometry(0.30, 14, 11), fur);
  body.scale.set(0.85, 0.72, 1.45); body.position.y = 0.34; body.castShadow = true; g.add(body);
  const head = new T.Mesh(new T.SphereGeometry(0.21, 14, 11), fur);
  head.position.set(0, 0.52, 0.42); head.castShadow = true; g.add(head);
  const mask = new T.Mesh(new T.SphereGeometry(0.215, 14, 8), dark);
  mask.scale.set(1, 0.55, 0.7); mask.position.set(0, 0.56, 0.44); g.add(mask);
  for (const sx of [-1, 1]) {
    const ear = new T.Mesh(new T.ConeGeometry(0.075, 0.16, 8), dark);
    ear.position.set(sx * 0.13, 0.72, 0.36); ear.rotation.z = sx * -0.25; g.add(ear);
    const leg = new T.Mesh(new T.CylinderGeometry(0.055, 0.065, 0.3, 8), dark);
    leg.position.set(sx * 0.16, 0.15, 0.28); g.add(leg);
    const leg2 = leg.clone(); leg2.position.z = -0.30; g.add(leg2);
  }
  const tail = new T.Mesh(new T.CylinderGeometry(0.05, 0.09, 0.62, 8), dark);
  tail.position.set(0, 0.42, -0.62); tail.rotation.x = 1.15; g.add(tail);
  const scarf = new T.Mesh(new T.TorusGeometry(0.19, 0.055, 8, 18),
    kernel.std({ color: 0xc44a52, roughness: .7 }));
  scarf.position.set(0, 0.47, 0.34); scarf.rotation.x = Math.PI / 2.3; g.add(scarf);
  g.visible = false;
  kernel.scene.add(g);
  fam = { g, tail, x: 0, z: 0, yaw: 0 };
  famLabel = kernel.makeLabel(L() === "en" ? "Xiaogang" : "小鋼",
    L() === "en" ? "Familiar" : "使魔 · 雪貂", false);
}
function toggleFamiliar(force) {
  const s = st();
  s.familiar.summoned = force !== undefined ? !!force : !s.familiar.summoned;
  if (fam) {
    fam.g.visible = s.familiar.summoned;
    fam.x = kernel.player.pos.x + 1.2; fam.z = kernel.player.pos.z + 1.2;
  }
  save();
  kernel.toast?.(t55(L(), "familiar"),
    s.familiar.summoned ? (L() === "en" ? "Xiaogang the ferret joins you." : "雪貂小鋼跟上來了。")
      : (L() === "en" ? "Xiaogang rests." : "小鋼先休息了。"), 2.6);
  return s.familiar.summoned;
}
function feedFamiliar() {
  const s = st();
  const fishName = Object.keys(s.fishStock)[0];
  if (fishName) takeStock("fish", fishName, 1);
  else if (!takeStock("mat", "無名村藥草", 1)) {
    kernel.toast?.(t55(L(), "familiar"),
      L() === "en" ? "No fish or herbs to feed." : "沒有魚或藥草可餵。", 2.6);
    return false;
  }
  if (!s.familiar.summoned) toggleFamiliar(true);
  addXp("bond", 12); save();
  kernel.sfx?.("chime");
  kernel.toast?.(L() === "en" ? "Xiaogang is happy" : "小鋼很開心",
    `${t55(L(), "familiar")} Lv.${skillLevel55(s.skills.bond).level}`, 2.8);
  return true;
}
function updateFamiliar(dt) {
  if (!fam || !st().familiar.summoned) { if (famLabel) famLabel.el.style.display = "none"; return; }
  const p = kernel.player.pos;
  const tx = p.x - Math.sin(kernel.player.yaw) * 1.6 + Math.cos(kernel.player.yaw) * 0.9;
  const tz = p.z - Math.cos(kernel.player.yaw) * 1.6 - Math.sin(kernel.player.yaw) * 0.9;
  const dx = tx - fam.x, dz = tz - fam.z, d = Math.hypot(dx, dz);
  if (d > 14) { fam.x = tx; fam.z = tz; }
  else if (d > 0.25) {
    const sp = Math.min(7.5, 2 + d * 1.6);
    fam.x += dx / d * sp * dt; fam.z += dz / d * sp * dt;
    fam.yaw = Math.atan2(dx, dz);
  }
  const gy = kernel.groundAt ? kernel.groundAt(fam.x, fam.z, 0.4) : 0;
  fam.g.position.set(fam.x, gy + Math.abs(Math.sin(extT * 7)) * (d > 0.4 ? 0.09 : 0.02), fam.z);
  fam.g.rotation.y = fam.yaw;
  fam.tail.rotation.z = Math.sin(extT * 5.2) * 0.35;
  kernel.placeLabel(famLabel, fam.x, gy + 1.05, fam.z, 30);
  famHealT -= dt;
  if (famHealT <= 0) {
    famHealT = 20;
    const lv = skillLevel55(st().skills.bond).level;
    if (kernel.player.hp > 0 && kernel.player.hp < kernel.player.maxHp) {
      kernel.player.hp = Math.min(kernel.player.maxHp, kernel.player.hp + 100 + lv * 30);
      kernel.refreshHUD?.();
    }
  }
}

/* ── 8 巡邏商隊車 + 特價牌 ── */
function buildCart() {
  const T = kernel.THREE, g = new T.Group();
  const wood = kernel.std({ color: 0x8a5f36, roughness: .8 });
  const darkWood = kernel.std({ color: 0x5d3f22, roughness: .85 });
  const canvas = kernel.std({ color: 0xd8c9a4, roughness: .9 });
  const bed = new T.Mesh(new T.BoxGeometry(1.9, 0.22, 3.0), wood);
  bed.position.y = 0.95; bed.castShadow = true; g.add(bed);
  for (const sx of [-1, 1]) {
    const side = new T.Mesh(new T.BoxGeometry(0.12, 0.62, 3.0), darkWood);
    side.position.set(sx * 0.92, 1.3, 0); side.castShadow = true; g.add(side);
  }
  const canopy = new T.Mesh(new T.CylinderGeometry(1.02, 1.02, 2.7, 14, 1, false, 0, Math.PI), canvas);
  canopy.rotation.z = Math.PI / 2; canopy.rotation.y = Math.PI / 2;
  canopy.position.y = 1.62; canopy.castShadow = true; g.add(canopy);
  const crate = new T.Mesh(new T.BoxGeometry(0.8, 0.8, 0.8), wood);
  crate.position.set(0.3, 1.45, -1.7); crate.castShadow = true; g.add(crate);
  const wheels = [];
  for (const [sx, sz] of [[-1, 1.05], [1, 1.05], [-1, -1.05], [1, -1.05]]) {
    const w = new T.Mesh(new T.CylinderGeometry(0.52, 0.52, 0.14, 16), darkWood);
    w.rotation.z = Math.PI / 2; w.position.set(sx * 1.0, 0.52, sz); w.castShadow = true;
    g.add(w); wheels.push(w);
  }
  const lamp = new T.Mesh(new T.SphereGeometry(0.13, 10, 8),
    kernel.std({ color: 0xffd9a0, emissive: 0xffa63e, emissiveIntensity: 1.8 }));
  lamp.position.set(0, 2.05, 1.75); g.add(lamp);
  g.position.set(ROUTE[0][0], 0, ROUTE[0][1]);
  kernel.scene.add(g);
  cart = { g, wheels, x: ROUTE[0][0], z: ROUTE[0][1], yaw: 0 };
  cartLabel = kernel.makeLabel(L() === "en" ? "Patrol Caravan" : "巡邏商隊",
    L() === "en" ? "Granzam ⇄ Pani" : "格朗札姆 ⇄ 帕尼", false);
}
function updateCart(dt) {
  if (!cart) return;
  const state = caravanState55(kernel.xClockH ?? 12);
  if (state === "patrol" && cartPause > 0) cartPause -= dt;
  else if (state === "patrol") {
    const target = ROUTE[cartSeg + cartDir];
    if (target) {
      const dx = target[0] - cart.x, dz = target[1] - cart.z, d = Math.hypot(dx, dz);
      if (d < 0.6) {
        cartSeg += cartDir;
        if (cartSeg >= ROUTE.length - 1) { cartDir = -1; cartPause = 6; }
        if (cartSeg <= 0) { cartDir = 1; cartPause = 6; }
      } else {
        const sp = 2.1;
        cart.x += dx / d * sp * dt; cart.z += dz / d * sp * dt;
        cart.yaw = Math.atan2(dx, dz);
        for (const w of cart.wheels) w.rotation.x += sp * dt / 0.52;
      }
    }
  } else {  // parked / rest：回驛站
    const dx = ROUTE[0][0] - cart.x, dz = ROUTE[0][1] - cart.z, d = Math.hypot(dx, dz);
    if (d > 0.6) {
      cart.x += dx / d * 2.1 * dt; cart.z += dz / d * 2.1 * dt;
      cart.yaw = Math.atan2(dx, dz);
    } else { cartSeg = 0; cartDir = 1; }
  }
  const gy = kernel.groundAt ? kernel.groundAt(cart.x, cart.z, 0.4) : 0;
  cart.g.position.set(cart.x, gy, cart.z);
  cart.g.rotation.y = cart.yaw;
  kernel.placeLabel(cartLabel, cart.x, gy + 3.1, cart.z, 46);
}
function buildSign() {
  const T = kernel.THREE, g = new T.Group();
  const post = kernel.std({ color: 0x5d3f22, roughness: .85 });
  for (const sx of [-1, 1]) {
    const p = new T.Mesh(new T.CylinderGeometry(0.07, 0.09, 2.3, 8), post);
    p.position.set(sx * 0.95, 1.15, 0); p.castShadow = true; g.add(p);
  }
  signMesh = new T.Mesh(new T.BoxGeometry(2.5, 1.15, 0.1),
    kernel.std({ roughness: .6 }));
  signMesh.position.y = 1.85; signMesh.castShadow = true; g.add(signMesh);
  g.position.set(6.5, 0, 13.2); g.rotation.y = -0.35;
  kernel.scene.add(g);
  refreshSign();
}
function refreshSign() {
  signDate = st().date;
  if (!signMesh || !kernel.signTex) return;
  const sale = saleOfDay55(st().date);
  const g = goodsById(sale.goodsId);
  const title = L() === "en" ? "TODAY 20% OFF" : "今日特價 · 8 折";
  const sub = `${sale.trader} · ${itemName55(g ? g.name : sale.goodsId, L())}`;
  signMesh.material.map = kernel.signTex(title, sub, "#3a2c18", "#ffd98a");
  signMesh.material.needsUpdate = true;
}

/* ── 8 每日事件領獎 / 交付 ── */
function deliverMaterials() {
  const s = st(), ev = dailyEvent55(s.date);
  if (ev.counter !== "deliver" || s.eventClaimed) {
    kernel.toast?.(t55(L(), "deliver"),
      L() === "en" ? "No caravan delivery event today (or already claimed)." : "今日不是商隊交付事件（或已領取），素材先留著。", 2.8);
    return false;
  }
  const mats = kernel.tradeState?.().materials || {};
  let need = 3;
  const names = Object.keys(mats).filter(n => mats[n] > 0);
  const total = names.reduce((a, n) => a + mats[n], 0);
  if (total < need) {
    kernel.toast?.(t55(L(), "deliver"),
      L() === "en" ? `Need 3 materials (have ${total}).` : `需要 3 份素材（持有 ${total}）。`, 2.8);
    return false;
  }
  for (const n of names) {
    if (!need) break;
    const take = Math.min(need, mats[n]);
    kernel.addMaterial(n, -take); need -= take;
  }
  s.counters.deliver += 3; save();
  kernel.sfx?.("chime");
  kernel.toast?.(t55(L(), "deliver"), L() === "en" ? "Caravan received 3 materials." : "商隊收下 3 份素材。", 2.8);
  return true;
}
function claimEvent() {
  const s = st(), ev = dailyEvent55(s.date);
  if (s.eventClaimed || (s.counters[ev.counter] || 0) < ev.need) return false;
  const grant = kernel.addCol ? kernel.addCol(ev.rewardCol, { repeat: true, source: "daily-event55" }) : 0;
  s.eventClaimed = true; save();
  if (grant < ev.rewardCol && kernel.addMaterial) kernel.addMaterial("松脂塊", 2);
  kernel.sfx?.("chime");
  kernel.toast?.(`${t55(L(), "dailyEvent")} · ${L() === "en" ? ev.en : ev.zh}`,
    `+${grant.toLocaleString("en-US")} ${t55(L(), "col")}` +
    (grant < ev.rewardCol ? (L() === "en" ? " (daily cap; +2 resin)" : "（已達每日上限，補松脂塊×2）") : ""), 3.6);
  return true;
}

/* ── 12 親密度支線 / 送禮 ── */
function giftHerb(npcName) {
  if (!takeStock("mat", "無名村藥草", 1)) {
    kernel.toast?.(t55(L(), "gift"), L() === "en" ? "No herbs." : "沒有無名村藥草。", 2.6);
    return false;
  }
  kernel.addAffinity55?.(npcName, 1, "gift");
  kernel.sfx?.("chime");
  return true;
}
function completeQuest(npcName) {
  const s = st();
  const aff = kernel.tradeAffinityOf ? kernel.tradeAffinityOf(npcName) : 0;
  const q = questStage55(npcName, aff, s.questStage[npcName] || 0);
  if (!q || q.done || !q.unlocked) return false;
  const give = q.stage.give;
  if (!takeStock(give.src, give.name, give.n)) {
    kernel.toast?.(L() === "en" ? q.stage.en : q.stage.zh,
      `${itemName55(give.name, L())} ×${give.n}`, 2.8);
    return false;
  }
  s.questStage[npcName] = (s.questStage[npcName] || 0) + 1;
  const grant = kernel.addCol ? kernel.addCol(q.stage.rewardCol, { repeat: true, source: "affinity-quest55" }) : 0;
  if (q.stage.rewardMat) kernel.addMaterial?.(q.stage.rewardMat, 1);
  kernel.addAffinity55?.(npcName, 1);
  save(); kernel.sfx?.("chime");
  kernel.toast?.(`${npcName} · ${L() === "en" ? q.stage.en : q.stage.zh}`,
    `+${grant.toLocaleString("en-US")} ${t55(L(), "col")}` +
    (q.stage.rewardMat ? ` · ${itemName55(q.stage.rewardMat, L())}×1` : "") +
    ` · ${t55(L(), "affinity")} +1`, 3.8);
  return true;
}

/* ── 特價退款 wrap（折扣非收入）── */
function wrapBuyGoods() {
  const orig = kernel.buyGoods;
  if (typeof orig !== "function" || orig._ext55Wrapped) return;
  const wrapped = function (npcName, goodsId, qty = 1) {
    const ok = orig(npcName, goodsId, qty);
    if (ok) {
      const sale = saleOfDay55(st().date);
      if (npcName === sale.trader && goodsId === sale.goodsId) {
        const g = goodsById(goodsId);
        const unit = g && kernel.tradePriceFor ? kernel.tradePriceFor(npcName, g.price) : (g ? g.price : 0);
        const refund = g ? saleRefund55(unit, Math.max(1, Math.min(20, qty | 0 || 1))) : 0;
        if (refund > 0 && kernel.refundCol) {
          kernel.refundCol(refund);
          kernel.toast?.(t55(L(), "saleSign"),
            `${itemName55(g.name, L())} ${t55(L(), "off20")} · +${refund.toLocaleString("en-US")} ${t55(L(), "col")}`, 3);
        }
      }
    }
    return ok;
  };
  wrapped._ext55Wrapped = true;
  kernel.buyGoods = wrapped;
}

function extState() {
  const s = st(), ev = dailyEvent55(s.date), sale = saleOfDay55(s.date);
  return { date: s.date, lang, event: ev, eventProgress: s.counters[ev.counter] || 0,
    eventClaimed: s.eventClaimed, sale, counters: { ...s.counters },
    skills: Object.fromEntries(Object.entries(s.skills).map(([k, v]) => [k, skillLevel55(v)])),
    fishStock: { ...s.fishStock }, dishes: { ...s.dishes },
    familiar: { ...s.familiar }, questStage: { ...s.questStage },
    caravan: { state: caravanState55(kernel.xClockH ?? 12),
      x: cart ? +cart.x.toFixed(1) : null, z: cart ? +cart.z.toFixed(1) : null },
    daily: kernel.dailyColState ? kernel.dailyColState() : null };
}
function extInteractables() {
  const list = [];
  list.push({ x: 6.5, z: 13.2, y: 0, r: 3.4,
    label: `${t55(L(), "saleSign")} · ${t55(L(), "extBtn")}`,
    fn: () => kernel.ext55UI?.open("today") });
  if (cart && caravanState55(kernel.xClockH ?? 12) !== "rest") {
    list.push({ x: cart.x, z: cart.z, y: 0, r: 4.2,
      label: `${t55(L(), "caravan")} · ${L() === "en" ? "check in / trade" : "確認補給線 / 交易"}`,
      fn: () => {
        const s = st();
        if (!s.counters.caravan) { s.counters.caravan = 1; save(); }
        kernel.toast?.(t55(L(), "caravan"),
          L() === "en" ? "Supply line clear. Jialian's goods are on board."
            : "補給線暢通，車上是嘉蓮的貨。", 3);
        kernel.openTradeByName?.("嘉蓮");
      } });
  }
  const cf = kernel.xPlaces?.campfire;
  if (cf) list.push({ x: cf.x, z: cf.z, y: 0, r: 3.8,
    label: `${t55(L(), "cooking")} · ${t55(L(), "tabLife")}`,
    fn: () => kernel.ext55UI?.open("life") });
  const pond = kernel.xPlaces?.pond?.spot;
  if (pond) list.push({ x: pond.x, z: pond.z, y: pond.y, r: 3.6,
    label: `${t55(L(), "familiar")} · ${st().familiar.summoned ? t55(L(), "dismiss") : t55(L(), "summon")}`,
    fn: () => toggleFamiliar() });
  return list;
}
function updateExt(t, dt) {
  extT += dt;
  signCheckT -= dt;   // 跨日檢查節流 30 秒，避免每幀建 Date
  if (signCheckT <= 0) { signCheckT = 30; if (signDate !== st().date) refreshSign(); }
  updateCart(dt);
  updateFamiliar(dt);
  if (regenPerSec > 0 && extT < regenUntil && kernel.player.hp > 0) {
    kernel.player.hp = Math.min(kernel.player.maxHp, kernel.player.hp + regenPerSec * dt);
  } else regenPerSec = 0;
}

export function register(context) {
  kernel = context;
  kernel.extInteractables = extInteractables;
  kernel.extFishCaught = extFishCaught;
  kernel.extGathered = extGathered;
  kernel.ext55 = {
    state: extState, cook, eatDish, deliverMaterials, claimEvent,
    giftHerb, completeQuest, toggleFamiliar, feedFamiliar, refreshSign,
    setLang(l) { lang = l === "en" ? "en" : "zh"; refreshSign(); },
    getLang: () => lang, recipes: RECIPES55, quests: AFFINITY_QUESTS55,
  };
}
export async function init(context) {
  kernel = context;
  try { lang = localStorage.getItem("sao055-lang") === "en" ? "en" : "zh"; } catch (e) { /* 忽略 */ }
  st(); save();
  buildCart(); buildSign(); buildFamiliar();
  if (st().familiar.summoned) toggleFamiliar(true);
  wrapBuyGoods();
  const origUpdate = kernel.updateExpansion;
  if (typeof origUpdate === "function" && !origUpdate._ext55Wrapped) {
    const wrapped = function (t, dt) { origUpdate(t, dt); updateExt(t, dt); };
    wrapped._ext55Wrapped = true;
    kernel.updateExpansion = wrapped;
  }
  if (window.__game) window.__game.ext55 = { state: extState };
}
