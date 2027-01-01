// 55 層賣回邊界測試（Cardinal #1169）：舊武器舊價四成、素材整件付款。
// 跑法：node docs/demos/floor-055/tests/economy-sellback.test.mjs
import assert from "node:assert";
import { ECO55, weaponSellBackPrice, isLegacyWeaponId, materialSellPlan }
  from "../js/systems/economy-config.js";

let n = 0; const ok = (c, m) => { assert(c, m); n++; };
// 舊有武器（遷移標記）：舊價 4,500/9,600 四成
ok(weaponSellBackPrice("snow-warhammer", true) === 1800, "舊戰錘賣回 1800");
ok(weaponSellBackPrice("rift-greatsword", true) === 3840, "舊巨劍賣回 3840");
// 新價買入：33,000/44,000 四成，不占每日 8,800 上限（trade.js repeat:false）
ok(weaponSellBackPrice("snow-warhammer", false) === 13200, "新戰錘賣回 13200");
ok(weaponSellBackPrice("rift-greatsword") === 17600, "新巨劍賣回 17600");
ok(weaponSellBackPrice("snow-warhammer", true) < ECO55.dailyCap, "舊賣回低於日上限");
// 商店不賣/未知：0
ok(weaponSellBackPrice("ironlord-hammer", false) === 0, "君主之錘不可賣");
ok(weaponSellBackPrice("nope", true) === 0, "未知武器 0");
ok(isLegacyWeaponId("snow-warhammer") && isLegacyWeaponId("rift-greatsword")
  && !isLegacyWeaponId("ironlord-hammer"), "legacy id 範圍");
// 素材整件付款：剩 50、單價 120 → 拒收 0 件（舊版扣 1 件只付 50）
assert.deepStrictEqual(materialSellPlan(120, 1, 5, 50), { qty: 0, amount: 0 }); n++;
assert.deepStrictEqual(materialSellPlan(120, "all", 5, 50), { qty: 0, amount: 0 }); n++;
// 剩 250、全賣 5 件 → 只收 2 件整付 240
assert.deepStrictEqual(materialSellPlan(120, "all", 5, 250), { qty: 2, amount: 240 }); n++;
// 額度足夠：照想賣件數整付
assert.deepStrictEqual(materialSellPlan(120, 3, 5, 8800), { qty: 3, amount: 360 }); n++;
assert.deepStrictEqual(materialSellPlan(120, "all", 5, 8800), { qty: 5, amount: 600 }); n++;
// 邊界：持有不足、額度 0、單價異常
assert.deepStrictEqual(materialSellPlan(120, "all", 0, 8800), { qty: 0, amount: 0 }); n++;
assert.deepStrictEqual(materialSellPlan(120, 2, 5, 0), { qty: 0, amount: 0 }); n++;
assert.deepStrictEqual(materialSellPlan(0, 2, 5, 8800), { qty: 0, amount: 0 }); n++;
assert.deepStrictEqual(materialSellPlan(120, 99, 4, 8800), { qty: 4, amount: 480 }); n++;
console.log(`economy-sellback: ${n} passed`);
