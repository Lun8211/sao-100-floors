/** 第 56 層 武器/防具/雜貨數值套用測試（Node 直跑，不需瀏覽器）
 * 執行：node docs/demos/floor-056/tests/equip-stats.test.mjs
 * 驗：裝備提高、脫裝/換弱降低、重複裝備不疊加、裝備中/使用中不可賣、
 *     雜貨 Buff 不疊加且到期消失、Boss 戰套用攻擊 Buff（接線檢查）。 */
import assert from "node:assert";
import { readFileSync } from "node:fs";

const kernel = {
  expState: { coins: 100000, inventory: {}, materials: {}, affinity: {} },
  P: { hp: 50, maxHp: 100, stamina: 40, maxStamina: 100, loot: {},
       pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, z: 0 } },
  perfTime: 1000,
  toast() {}, subtitle() {},
  SFX: { ui() {}, coin() {} },
  saveExpansion() {}, expUI: { refresh() {} },
};
const trade = await import("../js/systems/trade.js");
const weaponShop = await import("../js/systems/weapon-shop.js");
trade.register(kernel);
weaponShop.register(kernel);

let n = 0;
const ok = (c, m) => { assert(c, m); n++; console.log("  ✓", m); };
const near = (a, b) => Math.abs(a - b) < 1e-9;
const S = () => kernel.expState;

console.log("防具：裝備提高 / 重複不疊 / 脫裝降低");
ok(near(kernel.armorStats().defPct, 0.03), "起始布裹衣減傷 3%");
const dmgStarter = kernel.armorDamageMul(100);
for (const id of ["dragonscale", "sentinel-helm", "iron-greaves"])
  ok(kernel.buyArmor("雲帆商隊領隊", id), "買入防具 " + id);
ok(!kernel.buyArmor("雲帆商隊領隊", "dragonscale"), "已持有防具不可重複買入");
for (let i = 0; i < 5; i++) kernel.equipArmor("dragonscale");
kernel.equipArmor("sentinel-helm");
kernel.equipArmor("iron-greaves");
for (let i = 0; i < 5; i++) kernel.equipArmor("sentinel-helm");
const full = kernel.armorStats();
ok(near(full.defPct, 0.44) && full.defFlat === 5,
  "三槽最強減傷 44%＋固定 5（重複裝備 5 次不疊加）");
ok(kernel.armorDamageMul(100) === 51 && kernel.armorDamageMul(100) < dmgStarter,
  "裝備後實際受傷 100→51（低於起始裝 " + dmgStarter + "）");
ok(full.stamRegenMul < 1, "防具重量拖慢耐力回復（" + full.stamRegenMul.toFixed(2) + "）");

console.log("防具：裝備中不可賣 / 脫裝後可賣 / 起始裝不可賣");
let coins = S().coins;
ok(kernel.sellBack("雲帆商隊領隊", "armor", "dragonscale") === false &&
   S().coins === coins && S().ownedArmors.includes("dragonscale"),
  "裝備中防具賣回被擋（金幣/持有不變）");
ok(typeof kernel.unequipArmor === "function" && kernel.unequipArmor("sentinel-helm"),
  "可卸下頭部防具");
ok(near(kernel.armorStats().defPct, 0.35) && kernel.armorDamageMul(100) > 51,
  "卸下頭盔後減傷 44%→35%、實際受傷上升");
ok(kernel.unequipArmor("dragonscale"), "可卸下身體防具");
ok(near(kernel.armorStats().defPct, 0.08),
  "卸下身體防具後只剩腳部 8%（不被自動換回布裹衣）");
ok(kernel.sellBack("雲帆商隊領隊", "armor", "dragonscale") === true &&
   !S().ownedArmors.includes("dragonscale"), "卸下後防具可賣回");
ok(kernel.unequipArmor("cloth-wrap") === false, "未裝備的防具卸下回傳 false");
kernel.equipArmor("cloth-wrap");
ok(kernel.unequipArmor("cloth-wrap") &&
   kernel.sellBack("雲帆商隊領隊", "armor", "cloth-wrap") === false,
  "起始防具即使卸下也不可賣");
kernel.equipArmor("cloth-wrap");

console.log("武器：裝備提高 / 重複不疊 / 卸下降低 / 裝備中不可賣");
ok(kernel.weaponStats().dmgMul === 1, "起始直劍單發倍率 1");
ok(kernel.buyWeapon("gatekeeper-greatsword"), "買入門閂大劍");
ok(!kernel.buyWeapon("gatekeeper-greatsword"), "已持有武器不可重複買入");
for (let i = 0; i < 5; i++) kernel.equipWeapon("gatekeeper-greatsword");
const gs = kernel.weaponStats();
ok(gs.dmgMul === 1.35 && gs.speedMul === 0.78 && gs.rangeMul === 1.18,
  "大劍數值套用（單發 1.35/攻速 0.78/距離 1.18，重複裝備不疊加）");
coins = S().coins;
ok(kernel.sellBack("雲帆商隊領隊", "weapon", "gatekeeper-greatsword") === false &&
   S().coins === coins && kernel.weaponOwned("gatekeeper-greatsword"),
  "裝備中武器賣回被擋（金幣/持有不變）");
ok(typeof kernel.unequipWeapon === "function" && kernel.unequipWeapon() &&
   kernel.weaponStats().dmgMul === 1 && kernel.currentWeapon().id === "watch-sword",
  "卸下武器換回守望直劍，單發倍率 1.35→1");
ok(kernel.sellBack("雲帆商隊領隊", "weapon", "gatekeeper-greatsword") === true &&
   !kernel.weaponOwned("gatekeeper-greatsword"), "卸下後武器可賣回");
ok(kernel.sellBack("雲帆商隊領隊", "weapon", "watch-sword") === false,
  "起始武器不可賣");
ok(kernel.buyWeapon("nightwell-dagger") && kernel.equipWeapon("nightwell-dagger") &&
   kernel.weaponStats().speedMul === 1.35 && kernel.weaponStats().dmgMul === 0.82,
  "換匕首攻速提高、單發降低（數值即時跟隨裝備）");
kernel.unequipWeapon();

console.log("雜貨：效果套用 / 不疊加 / 使用中不可賣 / 到期消失");
S().inventory = { "上等磨石": 3, "石匠鑿刀": 1, "備用馬蹄鐵": 2, "燈油一壺": 2, "松脂乾糧": 2 };
ok(kernel.useGoods("上等磨石") && near(kernel.atkBuffMul(), 1.12),
  "磨石使用後攻擊 Buff 1.12");
ok(kernel.useGoods("上等磨石") && near(kernel.atkBuffMul(), 1.12),
  "再次使用磨石只刷新時間，攻擊不疊成 1.25");
ok(kernel.useGoods("石匠鑿刀") === false && S().inventory["石匠鑿刀"] === 1 &&
   near(kernel.atkBuffMul(), 1.12), "更強 Buff 進行中，弱雜貨不消耗");
coins = S().coins;
ok(kernel.sellBack("市集攤主", "goods", "上等磨石") === false &&
   S().inventory["上等磨石"] === 1 && S().coins === coins,
  "攻擊 Buff 使用中的雜貨不可賣（庫存/金幣不變）");
kernel.perfTime += 181;
ok(kernel.atkBuffMul() === 1, "Buff 到期後攻擊倍率回到 1");
ok(kernel.sellBack("市集攤主", "goods", "上等磨石") === true,
  "Buff 結束後雜貨可賣回");
const dmgNoBuff = kernel.armorDamageMul(100);
ok(kernel.useGoods("備用馬蹄鐵") && kernel.armorDamageMul(100) < dmgNoBuff,
  "馬蹄鐵使用後實際受傷降低");
const dmgDefBuff = kernel.armorDamageMul(100);
ok(kernel.useGoods("備用馬蹄鐵") === false &&
   kernel.armorDamageMul(100) === dmgDefBuff, "減傷 Buff 不重複消耗/不疊加");
ok(kernel.sellBack("驛站馬伕", "goods", "備用馬蹄鐵") === false,
  "減傷 Buff 使用中的雜貨不可賣");
ok(kernel.useGoods("燈油一壺") && kernel.tradeState().lampOil === true &&
   kernel.sellBack("市集攤主", "goods", "燈油一壺") === false,
  "燈油生效中使用中不可賣");
kernel.perfTime += 301;
ok(kernel.tradeState().lampOil === false &&
   kernel.sellBack("市集攤主", "goods", "燈油一壺") === true,
  "燈油到期後可賣回");
kernel.P.hp = 90;
ok(kernel.useGoods("松脂乾糧") && kernel.P.hp === 100, "乾糧回復且不超過 HP 上限");
ok(kernel.useGoods("松脂乾糧") === false && S().inventory["松脂乾糧"] === 1,
  "滿血時回復雜貨不消耗");

console.log("接線：戰鬥/Boss/UI 實際讀取數值");
const src = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
ok(src("js/systems/combat.js").includes("ws.dmgMul*back*(kernel.atkBuffMul"),
  "野怪傷害套武器倍率＋雜貨 Buff");
ok(src("js/systems/movement.js").includes("kernel.armorDamageMul(amount)"),
  "玩家受傷經防具減傷");
ok((src("js/systems/boss.js").match(/atkBuffMul/g) || []).length >= 2,
  "Boss 本體與小巨像傷害套雜貨攻擊 Buff");
ok(src("js/ui/trade-ui.js").includes("unequipArmor") &&
   src("js/ui/trade-ui.js").includes("unequipWeapon") &&
   src("js/ui/trade-ui.js").includes("使用中不可賣"),
  "交易面板有卸下按鈕與使用中禁賣標示");

console.log("\n全部 " + n + " 項通過");
