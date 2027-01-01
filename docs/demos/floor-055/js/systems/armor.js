/**
 * 第 55 層 — 防具系統（2026-12-31）
 * 三欄位 body/head/feet，減傷合計封頂 45%（economy-config armorTotals）。
 * 狀態 ownedArmors/equippedArmor 存 floor055_world（trade.js 持有，
 * 經 kernel._armorState 注入）；本模組只彙總＋包裝 damagePlayer 套減傷。
 * Boss 格擋/彈反在內層 wrapper 先判定，防具減傷套在最終傷害上。
 */
import { armorById, ARMOR_SLOTS, armorTotals, armorDamage } from "./economy-config.js";

let kernel;
function armorStats() {
  const s = kernel._armorState ? kernel._armorState() : {};
  const pieces = {};
  const list = [];
  for (const slot of ARMOR_SLOTS) {
    const a = armorById((s.equippedArmor || {})[slot]);
    if (a) { pieces[slot] = a; list.push(a); }
  }
  return { ...armorTotals(list), pieces };
}
function armorDamageMul(amount) { return armorDamage(amount, armorStats()); }

export function register(context) {
  kernel = context;
  kernel.armorStats = armorStats;
  kernel.armorDamageMul = armorDamageMul;
}
export async function init(context) {
  kernel = context;
  const orig = kernel.damagePlayer;
  if (typeof orig === "function" && !orig._armorWrapped) {
    const wrapped = function (amount, fromX, fromZ, source, soft) {
      return orig(armorDamageMul(amount), fromX, fromZ, source, soft);
    };
    wrapped._armorWrapped = true;
    kernel.damagePlayer = wrapped;
  }
}
