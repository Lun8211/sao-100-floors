/**
* 第 47 層 回憶之丘與繁花之城 — 世界擴充系統（2026-12-15）
* 職責：擴充存檔（localStorage）、建築門（InstancedMesh 統一開關 + 動態碰撞）、
* 特色玩法（插花/品茶/旅店存檔/教堂許願敲鐘/溫室澆水）、探索收集結算、
* 許願池（撈花瓣/餵魚/投幣）、可控制物件切換、室內燈光與距離剔除。
* 依賴（kernel 共享）：ExpansionLogic, M, MM, anim, buildingAt, buildings, burst, cam,
* doorWorld, explore, featureSpots, flashZone, furnishInteriors, buildExpansionProps,
* groundH, localToWorld, nightT, npcs, openChoices, openDialogue, player, prepGeo,
* quest, rr, scene, Snd, started, toast, updateHUD
* 匯出（kernel 共享）：buildExpansion, expansionInteract, expansionState,
* saveExpansion, toggleDoor, updateExpansion
*/

let kernel;
let state, doors = [], doorMesh = null, teaStoryI = 0, waterCd = 0, fireCd = 0;
let insideId = null;

function loadState() {
try {
const L = kernel.ExpansionLogic;
const raw = JSON.parse(localStorage.getItem(L.SAVE_KEY)
  || localStorage.getItem(L.LEGACY_SAVE_KEY) || 'null'); // 舊鍵遷移
state = L.mergeSave(raw);
try { localStorage.setItem(L.SAVE_KEY, JSON.stringify(state)); } catch (e) {}
} catch (e) { state = kernel.ExpansionLogic.defaultSave();}
kernel.expansionState = state;
if (Number.isFinite(state.col) && kernel.player) kernel.player.col = state.col; // 讀回持久化柯爾
}
function saveExpansion() {
if (kernel.player) state.col = kernel.player.col; // 每次存檔同步柯爾，購買扣款不因重整回復
try { localStorage.setItem(kernel.ExpansionLogic.SAVE_KEY, JSON.stringify(state));} catch (e) {}
}

/* ---------- 門（全部建築共用一個 InstancedMesh = 1 draw call） ---------- */
function buildDoors() {
doors = [];
for (const b of kernel.buildings) {
const w = b.doorW || 1.3, h = b.doorH || 2.42;
if (b.id === 'chapel') {
doors.push({ b, sign: 1, w: w / 2, h, hingeLocal: -w / 2, angle: 0, target: 0, holdT: 0});
doors.push({ b, sign: -1, w: w / 2, h, hingeLocal: w / 2, angle: 0, target: 0, holdT: 0});
} else {
doors.push({ b, sign: 1, w, h, hingeLocal: b.doorX - w / 2, angle: 0, target: 0, holdT: 0});
}
}
const geo = kernel.prepGeo(kernel.RBOX(1, 1, 0.09, 0.03), kernel.M(0.5, 0.5, 0), 0xffffff);
doorMesh = new kernel.THREE.InstancedMesh(geo, kernel.MAT.door, doors.length);
doorMesh.instanceMatrix.setUsage(kernel.THREE.DynamicDrawUsage);
doorMesh.castShadow = true; doorMesh.frustumCulled = false;
kernel.scene.add(doorMesh);
kernel.anim.doors = doors;
// 室內燈（單一 PointLight 跟隨玩家所在/最近建築，不每棟一盞）
const light = new kernel.THREE.PointLight(0xffd6a1, 0, 16, 1.6); // 室內點光 #FFD6A1 decay 1.6
kernel.scene.add(light);
kernel.anim.interiorLight = light;
updateDoorMatrices();
}
function doorHingeWorld(d) {
return kernel.localToWorld(d.b, d.hingeLocal, d.b.d / 2);
}
function updateDoorMatrices() {
if (!doorMesh) return;
doors.forEach((d, i) => {
const p = doorHingeWorld(d);
const gy = d.b.gy || 0;
doorMesh.setMatrixAt(i, kernel.M(p.x, gy + 0.06, p.z,
d.b.ry - d.sign * d.angle, 0, 0, d.sign * d.w, d.h, 1));
});
doorMesh.instanceMatrix.needsUpdate = true;
}
function toggleDoor(b, forceOpen) {
let any = false;
for (const d of doors) if (d.b === b) {
d.target = forceOpen? 2.75: (d.target > 0.5? 0: 2.75); // 開至貼牆 158°，門扇不突出擋通道（2026-12-27 夜）
d.holdT = 5; any = true;
}
if (any) { kernel.Snd.noise(0.02, 0.28, 0.16, 420, 180, 1); kernel.Snd.tone(196, 'triangle', 0.01, 0.22, 0.05, 130);}
return any;
}
function doorOpenAmount(b) {
const ds = doors.filter(d => d.b === b);
return ds.length? Math.min(...ds.map(d => d.angle)): 0;
}

/* ---------- 組裝（assemble 在 flushBatches 前呼叫） ---------- */
function buildExpansion() {
kernel.furnishInteriors();
kernel.buildExpansionProps();
buildDoors();
// 套用存檔到世界狀態
const A = kernel.anim;
if (A.windmill) A.windmill.on = state.windmillOn;
if (A.waterwheel) A.waterwheel.on = state.waterwheelOn;
if (A.campfire) A.campfire.lit = state.campfireLit;
kernel.lampOverride = state.lampOn? null: 0;
for (const c of kernel.explore.chests) c.openAngle = state.chests.includes(c.id)? 1.9: 0;
updateChestLids(); updateSeedGlow(0);
checkMilestones(true); // 舊存檔里程碑補發（不敲鐘）
}
function updateChestLids() {
const lids = kernel.anim.chestLids; if (!lids) return;
for (const c of kernel.explore.chests) {
// 箱蓋樞紐在箱身後緣（本地 -Z）：先 yaw 再 pitch 開蓋
const hx = c.x - Math.sin(c.ry) * 0.31, hz = c.z - Math.cos(c.ry) * 0.31;
lids.setMatrixAt(c.lidIndex, kernel.MM(
kernel.M(hx, c.y + 0.54, hz), kernel.M(0, 0, 0, c.ry),
kernel.M(0, 0, 0, 0, -(c.openAngle || 0), 0)));
}
lids.instanceMatrix.needsUpdate = true;
}
function updateSeedGlow(t) {
const glow = kernel.anim.seedGlow; if (!glow) return;
for (const s of kernel.explore.seeds) {
const got = state.seeds.includes(s.id);
const sc = got? 0.001: 1 + Math.sin(t * 2.6 + s.x) * 0.18;
glow.setMatrixAt(s.glowIndex, kernel.M(s.x, s.y + 1.05 + Math.sin(t * 1.8 + s.z) * 0.09, s.z, 0, 0, 0, sc));
}
glow.instanceMatrix.needsUpdate = true;
}

/* ---------- 特色玩法 ---------- */
function playBouquet() {
const L = kernel.ExpansionLogic;
if (kernel.player.col < 80) { kernel.toast('Col 不足（插花材料 80 Col）', 'FLOWER SHOP'); return;}
if (state.rareFlowers > 0) kernel.toast('溫室稀有花材 ' + state.rareFlowers + ' 株將串入插花，評分上限提升', 'RARE FLOWER');
kernel.openChoices('插花小遊戲・選主花', L.BOUQUET_MAIN.map(f =>
[f.name, 'MAIN', () => kernel.openChoices('選配花', L.BOUQUET_ACCENT.map(a =>
[a.name, 'ACCENT', () => kernel.openChoices('選包裝', L.BOUQUET_WRAP.map(w =>
[w.name, 'WRAP', () => finishBouquet(f.id, a.id, w.id)]))]))]));
}
function finishBouquet(main, accent, wrap) {
const rareUsed = Math.min(3, state.rareFlowers || 0); // 稀有花材串花冠工坊插花
const r = kernel.ExpansionLogic.scoreBouquet(main, accent, wrap, { rare: rareUsed });
if (rareUsed) state.rareFlowers -= rareUsed;
kernel.player.col = kernel.player.col - 80 + r.tip;
if (kernel.giveFlower) kernel.giveFlower(r.name); else kernel.player.hasFlower = r.name;
if (r.grade === 'S' || r.grade === 'A') kernel.player.buff = Math.max(kernel.player.buff, 120);
state.bouquetBest = Math.max(state.bouquetBest, r.score);
saveExpansion(); kernel.updateHUD(); kernel.Snd.coin();
kernel.burst(kernel.player.pos.x, kernel.player.y + 1.6, kernel.player.pos.z,
r.grade === 'S'? 60: 30, 0xffb7cf, 2.2, 1.4, -0.8, 1.8);
kernel.openDialogue('插花完成', 'BOUQUET ' + r.grade + '・' + r.score + '/' + r.cap + ' 分', [
'「' + r.name + '」完成了。' + r.comment,
r.tip? '芙蘿拉多給了你 ' + r.tip + ' Col 小費' + (r.grade === 'S' || r.grade === 'A'? '，還附上花神的祝福（劍技威力提升）。': '。')
: '材料費 80 Col。配色訣竅：主花配白色或互補色，包裝跟主花同色系最穩。',
]);
}
function flowershopCounter() {
kernel.openChoices('花冠工坊櫃台', [
['買花束', 'FLOWER', buyShopFlower],
['工坊武器（琳達斯寄售）', 'WEAPONS', () => kernel.weaponShop?.openShop()],
['插花小遊戲', 'BOUQUET', playBouquet],
]);
}
function buyShopFlower() {
const items = [['晨露波斯菊', 120], ['金盞花束', 90], ['風鈴草花束', 150]];
kernel.openChoices('晨露花店', items.map(([name, price]) => [name, price + ' Col', () => {
if (kernel.player.col < price) { kernel.toast('Col 不足', ''); return;}
kernel.player.col -= price;
if (kernel.giveFlower) kernel.giveFlower(name); else kernel.player.hasFlower = name;
kernel.updateHUD(); kernel.Snd.coin();
kernel.toast('獲得「' + name + '」', 'ITEM GET');
}]));
}
const TEA_STORIES = [
['里拉的歌', '「花之庭園的歌」第三段，講的是使魔回來那天，整座城的花瓣都往丘頂飄。里拉說那不是風，是大家的心跳太整齊了。'],
['奧托的年輕時代', '奧托年輕時去巨大花森林採蜜，被非洲菊噴了一臉花粉，靠著池塘的魚群指路才走出來——他說魚會排成箭頭，沒人相信。'],
['花婆婆的座位', '廣場長椅靠噴泉那個位置，花婆婆坐了兩年。她說那是全城唯一能同時聽見鐘聲、水聲和花開聲音的地方。'],
['瑪莉安的溫室', '旅館溫室的花供應 48 層的工匠。瑪莉安說，澆水要跟花說話，因為「系統聽得懂，但花比較喜歡人聲」。'],
];
function playTea() {
const teas = [['波斯菊花茶', 30, 600], ['金盞蜂蜜茶', 45, 1000], ['風鈴草涼茶', 60, 1400]];
kernel.openChoices('花茶館・品茶聽故事', teas.map(([name, price, heal]) =>
[name, price + ' Col', () => {
if (kernel.player.col < price) { kernel.toast('Col 不足', ''); return;}
kernel.player.col -= price;
kernel.player.hp = Math.min(kernel.player.maxhp, kernel.player.hp + heal);
kernel.player.buff = Math.max(kernel.player.buff, 60);
const story = TEA_STORIES[teaStoryI++ % TEA_STORIES.length];
kernel.updateHUD(); kernel.Snd.ui();
kernel.burst(kernel.player.pos.x, kernel.player.y + 1.5, kernel.player.pos.z, 18, 0xa8e8b8, 1.4, 1.0, 0.6, 1.2);
kernel.openDialogue(name, 'TEA HOUSE', [
'熱氣帶著花香升起來，HP 回復了 ' + heal + '。老闆娘在櫃檯後輕聲說起故事——',
'' + story[1],
]);
}]));
}
function innRest(saveOnly) {
kernel.player.hp = kernel.player.maxhp;
const inn = kernel.buildings.find(b => b.id === 'inn');
const out = inn? kernel.doorWorld(inn).out: { x: kernel.player.pos.x, z: kernel.player.pos.z};
state.innSave = { x: out.x, z: out.z, yaw: kernel.player.yaw, hp: kernel.player.maxhp,
col: kernel.player.col, weapons: kernel.weaponShop?.snapshot?.() || null,
trade: kernel.trade?.snapshot?.() || null, /* 交易狀態與 Col 一起存，讀檔不白拿防具/道具 */
stage: kernel.quest.stage,
at: new Date().toLocaleString('zh-TW')};
saveExpansion(); kernel.updateHUD(); kernel.Snd.ui();
kernel.burst(kernel.player.pos.x, kernel.player.y + 1.5, kernel.player.pos.z, 36, 0xa8e8b8, 2, 1.3, 0.8, 1.5);
kernel.openDialogue('庭園旅館', 'SAVE POINT', [
saveOnly? '存檔水晶亮起柔光，紀錄了你在弗洛莉亞的足跡。'
: '花茶的香氣、溫室的暖意、遠處隱約的鐘聲。HP 完全回復，進度已存檔。',
'瑪莉安：「路上小心。累了就回來，這裡永遠有你的房間。」（存檔時間 ' + state.innSave.at + '）',
], null, null, { autoClose: { x: kernel.player.pos.x, z: kernel.player.pos.z } });
}
function innMenu() {
const items = [['休息並存檔（HP 全回復）', 'REST', () => innRest(false)]];
if (state.innSave) items.push(['讀取存檔（回到旅館門口）', 'LOAD', () => {
const s = state.innSave;
kernel.player.pos.set(s.x, 0, s.z);
kernel.player.y = kernel.groundH(s.x, s.z);
kernel.player.hp = Math.max(1, s.hp || kernel.player.maxhp);
// col 與武器/交易必須一起還原，否則存檔後買裝備再讀檔可白拿；舊存檔缺任一快照時不還原 col
if (s.weapons && s.trade && kernel.weaponShop?.restore?.(s.weapons) && kernel.trade?.restore?.(s.trade)) kernel.player.col = s.col;
saveExpansion(); kernel.updateHUD(); kernel.Snd.warp();
kernel.toast('已讀取存檔（' + (s.at || '') + '）', 'LOAD');
}]);
kernel.openChoices('庭園旅館櫃檯', items);
}
function chapelWish() {
if (kernel.wishCd > 0) { kernel.toast('願望已經收下了，明天再來吧', 'CHAPEL WISH'); return;} /* 與噴泉/許願池共用冷卻，防無冷卻刷回復 */
if (kernel.player.col < 10) { kernel.toast('Col 不足（許願 10 Col）', 'CHAPEL'); return;}
kernel.player.col -= 10; kernel.wishCd = 45; state.wishes++;
kernel.player.hp = Math.min(kernel.player.maxhp, kernel.player.hp + 1200);
kernel.player.buff = Math.max(kernel.player.buff, 90);
saveExpansion(); kernel.updateHUD(); kernel.Snd.coin();
kernel.burst(kernel.player.pos.x, kernel.player.y + 2.0, kernel.player.pos.z, 44, 0xffc4dc, 2.4, 1.6, -1.2, 2.2);
kernel.openDialogue('祭壇許願', 'CHAPEL WISH', [
'彩繪玻璃的光落在肩膀上，花瓣從高窗慢慢飄進來。',
'賽拉斯輕聲說：「願望不用說出口。這座城記得每一隻使魔的名字，也會記得你的。」HP 回復・祝福生效。',
]);
}
function ringChapelBell() {
if (kernel.bellCd > 0) { kernel.toast('鐘聲還在迴盪……', 'CHAPEL BELL'); return;}
kernel.bellCd = 3.2; kernel.anim.bellSwing = 1; kernel.Snd.bell();
setTimeout(() => { kernel.Snd.bell(); kernel.anim.bellSwing = 1;}, 1250);
setTimeout(() => { kernel.Snd.bell(); kernel.anim.bellSwing = 0.9;}, 2500);
kernel.anim.birdScatter = 6;
kernel.toast('鐘聲傳遍了整座繁花之城', 'CHAPEL BELL');
}
function waterGreenhouse() {
if (waterCd > 0) { kernel.toast('花苞還在吸收水分（' + Math.ceil(waterCd) + ' 秒）', 'GREENHOUSE'); return;}
waterCd = 25;
const bloom = kernel.anim.greenhouseBloom;
if (bloom) bloom.target = 1.35;
state.greenhouseBlooms++;
state.rareFlowers = (state.rareFlowers || 0) + 1; // 稀有花材：串花冠工坊插花提升上限
const first = state.greenhouseBlooms === 1;
if (first) kernel.player.col += 150;
saveExpansion(); kernel.updateHUD();
kernel.Snd.noise(0.08, 0.9, 0.2, 2400, 900, 0.8);
setTimeout(() => kernel.Snd.bloom(), 700);
const gh = kernel.buildings.find(b => b.id === 'greenhouse');
if (gh) for (let i = 0; i < 3; i++)
kernel.burst(gh.x + kernel.rr(-1.6, 1.6), 1.8, gh.z + kernel.rr(-2.4, 2.4), 26, 0x8ad4f2, 1.6, 1.2, -2.2, 1.4);
kernel.openDialogue('旅館溫室', 'GREENHOUSE', [
'水珠落在葉面上，整排花苞輕輕顫動——然後一朵接一朵綻放，香氣漫滿玻璃屋。',
(first? '瑪莉安從門口探頭：「你很有園丁的天分！這 150 Col 是溫室的謝禮。」'
: '花開的聲音很小，但整座溫室都聽得見。（累計催花 ' + state.greenhouseBlooms + ' 次）')
+ ' 採得稀有花材 1 株（持有 ' + state.rareFlowers + '，去花冠工坊插花可提升評分上限）。',
]);
}

/* ---------- 探索里程碑獎勵 ---------- */
let trailT = 0, crownMesh = null;
function equipFlowerCrown() {
if (crownMesh || !kernel.player.ch || !kernel.player.ch.head) return;
const items = [[kernel.TOR(0.16, 0.022), kernel.M(0, 0, 0, 0, Math.PI / 2), 0x4a6a3a]];
for (let i = 0; i < 14; i++) { const a = i / 14 * kernel.TAU;
items.push([kernel.BOX(0.18, 0.04, 0.12),
kernel.M(Math.cos(a) * 0.17, 0.015, Math.sin(a) * 0.17, -a, 0.35, 0, 0.62),
i % 3 === 0 ? [0xff8fb8, 0xffffff, 0xffd23e, 0x9a7fc9][i % 4] : 0x5d7d46]); }
crownMesh = kernel.partMesh(items, kernel.charMat || kernel.MAT.solid);
crownMesh.position.set(0, 0.31, 0.01); crownMesh.rotation.z = 0.08;
kernel.player.ch.head.add(crownMesh);
kernel.anim.flowerCrown = crownMesh;
}
function petalRainBell() {
kernel.anim.bellSwing = 1; if (kernel.Snd && kernel.Snd.bell) kernel.Snd.bell();
setTimeout(() => { kernel.anim.bellSwing = 1; if (kernel.Snd && kernel.Snd.bell) kernel.Snd.bell(); }, 1250);
for (let i = 0; i < 14; i++)
kernel.burst(kernel.rr(-30, 30), kernel.rr(6, 11), kernel.rr(-24, 40), 42,
[0xffb7cf, 0xff8fb8, 0xffffff, 0xffd23e][i % 4], 2.4, 2.6, -1.1, 0.4);
kernel.anim.birdScatter = 6;
}
function checkMilestones(silent) {
const L = kernel.ExpansionLogic;
const pct = L.progressSummary(state).pct;
const fresh = L.newlyUnlockedMilestones(0, pct, state.milestones || []);
if (!fresh.length) { if (state.flowerCrown) equipFlowerCrown(); return []; }
for (const m of fresh) {
state.milestones.push(m.id);
if (m.id === 'petal-trail') state.petalTrail = true;
if (m.id === 'flower-crown') { state.flowerCrown = true; equipFlowerCrown(); }
if (m.id === 'bell-petal-rain' && !silent) petalRainBell();
if (!silent) kernel.toast('探索里程碑 ' + m.pct + '% 解鎖：' + m.name + '——' + m.desc, 'MILESTONE', 4200);
}
saveExpansion();
return fresh;
}

/* ---------- 探索結算 ---------- */
function openChest(c) {
if (state.chests.includes(c.id)) { kernel.toast('寶箱已經開過了', 'CHEST'); return;}
state.chests.push(c.id);
kernel.player.col += c.reward;
saveExpansion(); kernel.updateHUD(); kernel.Snd.coin();
kernel.burst(c.x, c.y + 1.1, c.z, 46, 0xffd23e, 2.6, 1.6, -1.4, 2.2);
kernel.toast(c.name + '：獲得 ' + c.reward + ' Col（寶箱 ' + state.chests.length + '/5）', 'TREASURE');
checkMilestones();
}
function collectSeed(s) {
if (state.seeds.includes(s.id)) return;
state.seeds.push(s.id);
saveExpansion(); kernel.Snd.coin();
kernel.burst(s.x, s.y + 1.2, s.z, 34, s.col, 2.0, 1.5, -0.8, 1.8);
kernel.openDialogue('花種圖鑑 ' + state.seeds.length + '/8', 'SEED CODEX', [
'收集到「' + s.name + '」的種子。', s.desc,
state.seeds.length >= 8? '圖鑑集齊了！按 M 打開探索手冊看看完整收藏。': '按 M 可查看探索手冊與圖鑑進度。',
]);
checkMilestones();
}
function visitViewpoint(v) {
const fresh = kernel.ExpansionLogic.addUnique(state.viewpoints, v.id);
saveExpansion(); kernel.Snd.ui();
kernel.player.yaw = v.yaw;
kernel.cam.yaw = v.yaw + Math.PI; kernel.cam.pitch = 0.16; kernel.cam.dist = 7.2;
kernel.burst(v.x, v.y + 1.6, v.z, 26, 0xffe6a8, 1.8, 1.2, -0.6, 1.6);
kernel.openDialogue(v.name + (fresh? '（觀景點 ' + state.viewpoints.length + '/4）': ''),
'VIEWPOINT', [v.desc]);
checkMilestones();
}
function feedFish() {
const pond = kernel.anim.pond; if (!pond) return;
if (kernel.player.col < 5) { kernel.toast('Col 不足（魚飼料 5 Col）', 'POND'); return;}
kernel.player.col -= 5; pond.feed.t = 9;
kernel.updateHUD(); kernel.Snd.noise(0.02, 0.4, 0.14, 1800, 700, 1);
kernel.burst(pond.feed.x, 0.15, pond.feed.z, 22, 0xffd9a0, 1.3, 0.9, -2.4, 1.1);
kernel.toast('魚群聚集過來了！', 'FEED FISH');
}
function scoopPetal() {
const pond = kernel.anim.pond; if (!pond) return;
const p = kernel.player.pos;
let best = null, bd = 7.5;
for (const pt of pond.petals) {
const d = Math.hypot(pt.x - p.x, pt.z - p.z);
if (d < bd) { bd = d; best = pt;}
}
if (!best) { kernel.toast('附近沒有漂近的花瓣，等它們漂過來吧', 'POND'); return;}
state.petals++;
saveExpansion(); kernel.Snd.ui();
kernel.burst(best.x, 0.1, best.z, 16, 0xffb7cf, 1.2, 1.0, -1.6, 1.0);
// 花瓣在池心重生，繼續漂流
const a = kernel.rr(0, kernel.TAU);
best.x = kernel.POND.x + Math.cos(a) * 3; best.z = kernel.POND.z + Math.sin(a) * 3;
kernel.toast('撈到一片花瓣（累計 ' + state.petals + ' / 目標 12）', 'PETAL');
checkMilestones();
}
function pondWish() {
if (kernel.wishCd > 0) { kernel.toast('願望已經收下了，明天再來吧', 'POND'); return;}
if (kernel.player.col < 10) { kernel.toast('Col 不足（投幣許願 10 Col）', 'POND'); return;}
kernel.player.col -= 10; kernel.wishCd = 45; state.wishes++;
kernel.player.hp = Math.min(kernel.player.maxhp, kernel.player.hp + 900);
kernel.player.buff = Math.max(kernel.player.buff, 90);
saveExpansion(); kernel.updateHUD(); kernel.Snd.coin();
const pond = kernel.anim.pond;
if (pond) kernel.burst(pond.feed.x, 0.4, pond.feed.z, 40, 0xffe6a8, 2.2, 1.4, -1.8, 2.0);
kernel.toast('硬幣沉入池底，魚群繞著漣漪轉圈——祝福生效', 'BLESSING');
}

/* ---------- 家具互動動作（床/椅/櫃/物品） ---------- */
const FURNITURE_TEXT = {
shelf: ['櫃子裡整齊排著瓶罐與布包，標籤是手寫的花名。', '打開櫃門，花香混著木頭味飄出來——東西都收得好好的。'],
crate: ['木箱裡是花材與種子包，墊著乾草防潮。'],
table: ['桌上有茶具與一小束當季的花，桌面擦得很亮。'],
counter: ['櫃台後是帳本與秤，邊角放著客人預訂的花束。'],
plant: ['葉片油亮，花苞正要開。照顧它的人一定很用心。'],
fireplace: ['爐火溫溫地燒著，火星偶爾輕輕跳一下。'],
altar: ['祭壇上的花還新鮮，燭光在彩繪玻璃的光裡搖曳。'],
organ: ['管風琴的金色音管排成扇形，按鍵邊緣被歲月磨得發亮。'],
};
function furnitureAction(s) {
const p = kernel.player;
const faceSpot = () => { p.yaw = Math.atan2(s.x - p.pos.x, s.z - p.pos.z); };
const returnPos = { x: p.pos.x, z: p.pos.z, yaw: p.yaw }; // 起身還原站位（修復 1）
if (s.kind === 'chair' || s.kind === 'sofa') {
p.sitting = { ...s, returnPos }; p.lying = null;
p.pos.set(s.x, 0, s.z); p.y = s.y + (s.yOff || 0); p.yaw = s.ry; p.vel.set(0, 0, 0);
kernel.cam.yaw = s.ry + Math.PI + .45; kernel.cam.pitch = .18; kernel.cam.dist = 3.4;
kernel.Snd.ui();
kernel.toast(s.kind === 'sofa' ? '沙發陷下去一點，剛剛好的柔軟' : '坐下來歇一會兒', '', 2000);
return;
}
if (s.kind === 'bed') {
if (s.restedAt && Date.now() - s.restedAt < 60000) {
kernel.toast('剛休息過，還不睏（同一張床 60 秒後可再休息）', 'REST', 2400); return; }
s.restedAt = Date.now();
const dirX = Math.sin(s.ry), dirZ = Math.cos(s.ry);
p.lying = { ...s, returnPos, footX: s.x + dirX * .92, footZ: s.z + dirZ * .92, topY: s.y + .68 };
p.sitting = null;
p.pos.set(p.lying.footX, 0, p.lying.footZ); p.y = p.lying.topY; p.yaw = s.ry; p.vel.set(0, 0, 0);
kernel.cam.yaw = s.ry + Math.PI + .6; kernel.cam.pitch = .32; kernel.cam.dist = 3.6;
kernel.Snd.ui();
if (s.bType === 'inn') { // 旅館床：全回復＋存檔提示（不自動覆寫 innSave，存檔走櫃檯/水晶）
p.hp = p.maxhp; kernel.updateHUD();
kernel.toast('在旅館床上休息，HP 完全回復（存檔請到櫃檯或存檔水晶）', 'REST', 3200);
} else {
p.hp = Math.min(p.maxhp, p.hp + Math.round(p.maxhp * .25)); kernel.updateHUD();
kernel.toast('躺下來休息，HP 回復 25%', 'REST', 2600);
}
kernel.burst(s.x, s.y + 1.1, s.z, 18, 0xa8e8b8, 1.4, .9, -.4, 1.2);
return;
}
// 查看/打開類：面向家具＋伸手動作＋對話/吐司
faceSpot(); p.inspectT = 1.15; kernel.Snd.ui();
if (s.kind === 'crate' && !s.looted) {
s.looted = true; p.col += 20; kernel.updateHUD(); kernel.Snd.coin();
kernel.toast('木箱角落有主人留下的 20 Col（已拾取）', 'ITEM GET', 2600);
}
const lines = FURNITURE_TEXT[s.kind] || ['仔細看了看，沒有特別的東西。'];
kernel.openDialogue(s.label.replace(/^(查看|打開|在)/, '').replace(/查看$/, '') || '家具',
(s.bName || '室內') + (s.floor > 1 ? '・' + s.floor + 'F' : ''), lines,
null, null, { autoClose: { x: p.pos.x, z: p.pos.z } });
}

/* ---------- 互動候選（interaction.js 的 cand 注入） ---------- */
function expansionInteract(cand) {
const p = kernel.player.pos;
const L = kernel.ExpansionLogic;
// 門：僅門檻 1.6m 內顯示；室內且門已開顯示關門／離開（旅館 1F/2F 不再顯示開門進入，
// 2F 另由 cand 的 |Δy|<1.8 擋下）
let bestDoor = null, bd = L.DOOR_PROMPT_DIST;
for (const b of kernel.buildings) {
const d = kernel.doorWorld(b).at;
const dist = Math.hypot(p.x - d.x, p.z - d.z);
if (dist <= bd) { bd = dist; bestDoor = b;}
}
if (bestDoor) {
const at = kernel.doorWorld(bestDoor).at;
const label = L.doorPromptLabel({
inside: kernel.playerInside === bestDoor,
open: doorOpenAmount(bestDoor) > 0.6,
name: bestDoor.name, dist: bd });
if (label) cand(at.x, at.z, L.DOOR_PROMPT_DIST, label,
() => toggleDoor(bestDoor), bestDoor.gy || 0);
}
// 特色室內點
const actions = {
'bouquet': playBouquet, 'flowershop-counter': flowershopCounter, 'tea': playTea,
'inn-rest': innMenu, 'inn-save': () => innRest(true),
'chapel-wish': chapelWish, 'chapel-bell': ringChapelBell,
'greenhouse-water': waterGreenhouse,
};
for (const s of kernel.featureSpots || [])
if (actions[s.id]) cand(s.x, s.z, s.r, s.label, actions[s.id], s.y);
// 家具互動（2026-12-27）：床躺/椅坐/櫃開/物品查看，含擴大後新樓層家具
for (const s of kernel.furnitureSpots || [])
cand(s.x, s.z, s.kind === 'bed' ? 2.3 : 1.9, s.label, () => furnitureAction(s), s.y);
// 探索
for (const c of kernel.explore.chests)
cand(c.x, c.z, 2.0, state.chests.includes(c.id)? '打開過的寶箱': '開啟隱藏寶箱', () => openChest(c), c.y);
for (const s of kernel.explore.seeds)
if (!state.seeds.includes(s.id)) cand(s.x, s.z, 2.1, '收集花種・' + s.name, () => collectSeed(s), s.y);
for (const v of kernel.explore.viewpoints)
cand(v.x, v.z, 2.2, '觀景・' + v.name, () => visitViewpoint(v), v.y);
// 可控制物件
const A = kernel.anim;
if (A.windmill) cand(A.windmill.switchX, A.windmill.switchZ, 2.2,
A.windmill.on? '停下風車': '啟動風車', () => {
A.windmill.on =!A.windmill.on; state.windmillOn = A.windmill.on; saveExpansion();
kernel.Snd.ui(); kernel.toast(A.windmill.on? '風車緩緩轉起來，花瓣被風帶向花田': '風車停下了', 'WINDMILL');
});
if (A.waterwheel) cand(A.waterwheel.x, A.waterwheel.z, 3.0,
A.waterwheel.on? '停下水車': '啟動水車', () => {
A.waterwheel.on =!A.waterwheel.on; state.waterwheelOn = A.waterwheel.on; saveExpansion();
kernel.Snd.noise(0.03, 0.5, 0.16, 900, 400, 1);
kernel.toast(A.waterwheel.on? '水車轉動，水花濺起細虹': '水車停下了', 'WATERWHEEL');
});
if (A.lampSwitch) cand(A.lampSwitch.x, A.lampSwitch.z, 2.2,
state.lampOn? '熄滅全城路燈': '點亮全城路燈', () => {
state.lampOn =!state.lampOn;
kernel.lampOverride = state.lampOn? null: 0;
saveExpansion(); kernel.Snd.ui();
kernel.toast(state.lampOn? '路燈亮起，弗洛莉亞的夜有了金色邊': '路燈熄了，只剩螢火蟲與月光', 'LAMPS');
});
if (A.campfire) cand(A.campfire.x, A.campfire.z, 2.4,
A.campfire.lit? '在篝火邊休息': '點燃篝火', () => {
if (!A.campfire.lit) {
A.campfire.lit = true; state.campfireLit = true; saveExpansion();
kernel.Snd.noise(0.05, 0.7, 0.2, 700, 240, 0.8);
kernel.burst(A.campfire.x, A.campfire.y + 0.8, A.campfire.z, 30, 0xff9a3c, 1.6, 1.6, 0.4, 1.4);
kernel.toast('篝火點燃了，池畔暖了起來', 'CAMPFIRE');
} else if (fireCd <= 0) {
fireCd = 30;
kernel.player.hp = Math.min(kernel.player.maxhp, kernel.player.hp + 900);
kernel.updateHUD(); kernel.Snd.ui();
kernel.toast('烤著火看魚群，HP 回復了', 'CAMPFIRE');
} else kernel.toast('火還很旺，再坐一會兒吧', 'CAMPFIRE');
}, A.campfire.y);
if (A.flowerGate) cand(A.flowerGate.leverX, A.flowerGate.leverZ, 2.3,
A.flowerGate.target > 0.5? '關閉機關花門': '拉動拉桿・開啟機關花門', () => {
const g = A.flowerGate;
g.target = g.target > 0.5? 0: 1;
kernel.Snd.noise(0.04, 0.6, 0.2, 500, 220, 1);
kernel.toast(g.target? '花門緩緩開啟，花香湧了出來': '花門合攏了', 'FLOWER GATE');
});
// 許願池
if (A.pond) {
const pf = A.pond.platform;
cand(pf.x, pf.z, 3.0, '餵魚（5 Col）', feedFish);
cand(pf.x + 1.2, pf.z - 1.4, 3.0, '撈池面花瓣', scoopPetal);
cand(pf.x + 1.2, pf.z + 1.4, 3.0, '投幣許願（10 Col）', pondWish);
}
}

/* ---------- 每幀更新 ---------- */
/* 玩家支撐高度：地形 / 一樓地面 / 樓梯斜面 / 上層樓板（refY=目前腳底高度） */
function floorSupport(x, z, refY) {
const gy = kernel.groundH(x, z);
// 戶外平台（轉移門/花床階/石基台座/門口台階/噴泉邊等）與地形、樓板取最高（2026-12-27 修復 3/4/6）
const plat = kernel.platformTop ? kernel.platformTop(x, z, refY) : -Infinity;
const b = kernel.buildingAt(x, z);
if (!b || (b.floors | 0) < 2) return Math.max(gy, plat);
const { lx, lz } = kernel.worldToLocal(b, x, z);
const local = kernel.ExpansionLogic.supportLocalY(b, lx, lz, refY - (b.gy || 0));
return Math.max(gy, plat, (b.gy || 0) + local);
}
/* 逐棟驗收探針用：建築清單（名稱/類型/樓層/門/特色玩法） */
function buildingReport() {
return kernel.buildings.map(b => ({ id: b.id, name: b.name, type: b.type,
floors: b.floors, featured: !!b.featured, x: +b.x.toFixed(1), z: +b.z.toFixed(1),
w: +b.w.toFixed(1), d: +b.d.toFixed(1),
door: doors.filter(d => d.b === b).length }));
}
/* 家具互動數量（驗收探針）：依 kind 統計登記點 */
function furnitureCounts() {
const c = {};
for (const s of kernel.furnitureSpots || []) c[s.kind] = (c[s.kind] || 0) + 1;
c.total = (kernel.furnitureSpots || []).length;
return c;
}
function updateExpansion(t, dt) {
const A = kernel.anim, p = kernel.player.pos;
// 近相機淡出：斜樑/橫樑/吊燈 mesh 距相機 <1.8m → opacity 0.15（花坊斜樑不擋鏡）
if (kernel.nearFadeMeshes && kernel.camera) {
const cp = kernel.camera.position;
for (const nf of kernel.nearFadeMeshes) {
let md = 1e9;
for (const pt of nf.pts) md = Math.min(md, Math.hypot(cp.x - pt.x, cp.y - pt.y, cp.z - pt.z));
const target = kernel.ExpansionLogic.nearFadeOpacity(md);
for (const m of nf.mats) m.opacity += (target - m.opacity) * Math.min(1, dt * 10);
for (const mesh of nf.meshes) mesh.visible = nf.mats[0].opacity > 0.03;
}
}
// 里程碑花瓣拖尾
if (state.petalTrail && kernel.started && kernel.player.speed > 1.2) {
trailT -= dt;
if (trailT <= 0) { trailT = 0.13;
kernel.burst(p.x - Math.sin(kernel.player.yaw) * 0.4, kernel.player.y + 0.55,
p.z - Math.cos(kernel.player.yaw) * 0.4, 3, 0xffb7cf, 0.55, 0.9, -0.55, 0.25); }
}
waterCd = Math.max(0, waterCd - dt);
fireCd = Math.max(0, fireCd - dt);
// 門：NPC 靠近自動開、玩家手動開；無人時緩緩關上
let doorsDirty = false;
for (const d of doors) {
const at = kernel.doorWorld(d.b).at;
let near = Math.hypot(p.x - at.x, p.z - at.z) < 1.7;
for (const n of kernel.npcs) {
if (Math.hypot(n.pos.x - at.x, n.pos.z - at.z) < 2.9) {
if (d.target < 0.5) d.target = 1.85;
d.holdT = Math.max(d.holdT, 1.4); near = true; break;
}
}
d.holdT = Math.max(0, d.holdT - dt);
if (d.holdT <= 0 &&!near && d.target > 0) d.target = 0;
const na = kernel.ExpansionLogic.doorStep(d.angle, d.target, dt);
if (na!== d.angle) { d.angle = na; doorsDirty = true;}
}
if (doorsDirty) updateDoorMatrices();
// 動態碰撞：未全開的門 + 未開的花門
const dyn = kernel.dynamicColliders || (kernel.dynamicColliders = []);
dyn.length = 0;
for (const d of doors) {
if (d.angle > 0.85) continue;
const hinge = doorHingeWorld(d);
const dirA = d.b.ry - d.sign * d.angle;
const mx = hinge.x + Math.cos(dirA) * d.sign * d.w * 0.5;
const mz = hinge.z - Math.sin(dirA) * d.sign * d.w * 0.5;
dyn.push({ x: mx, z: mz, r: 0.52 * (1 - d.angle * 0.55)});
}
if (A.flowerGate) {
const g = A.flowerGate;
g.open = kernel.ExpansionLogic.doorStep(g.open, g.target, dt, 1.1);
for (const s of [-1, 1]) {
const hingeX = g.x + s * 1.45;
const ang = s > 0? Math.PI - g.open * 1.9: g.open * 1.9;
// 面板幾何沿 +X 延伸；左扇由 -1.45 向右、右扇鏡像
const m = s < 0
? kernel.M(hingeX, kernel.groundH(g.x, g.z), g.z, -g.open * 1.9)
: kernel.M(hingeX, kernel.groundH(g.x, g.z), g.z, Math.PI + g.open * 1.9);
void ang;
g.panels.setMatrixAt(s < 0? 0: 1, m);
}
g.panels.instanceMatrix.needsUpdate = true;
if (g.open < 0.72) {
dyn.push({ x: g.x - 0.72, z: g.z, r: 0.78});
dyn.push({ x: g.x + 0.72, z: g.z, r: 0.78});
}
}
// 玩家室內判定 + 造訪紀錄 + 室內燈
const inside = kernel.buildingAt(p.x, p.z);
kernel.playerInside = inside;
if (inside && inside.id!== insideId) {
// 進門觸發新區名（flashZone 先取消前一標題淡出 timer，再顯示建築名）
if (kernel.started && kernel.flashZone)
kernel.flashZone(inside.name || '民宅', '47TH FLOOR · INTERIOR');
if (kernel.ExpansionLogic.addUnique(state.visited, inside.id)) {
saveExpansion();
if (kernel.started) kernel.toast('進入「' + (inside.name || '民宅') + '」（造訪 ' +
state.visited.length + '/' + kernel.buildings.length + '）', 'INTERIOR', 2400);
}
}
insideId = inside? inside.id: null;
// 牆/屋頂透視 uniforms（修復 5）：只淡出所在建築，進出平滑過渡
if (kernel.shellUniforms) {
  const U = kernel.shellUniforms;
  const targetAmt = inside ? 1 : 0;
  U.uShellAmt.value += (targetAmt - U.uShellAmt.value) * Math.min(1, dt * 6);
  if (inside) {
    U.uShellCenter.value.set(inside.x, inside.z);
    U.uShellAxis.value.set(Math.cos(inside.ry), Math.sin(inside.ry));
    U.uShellHalf.value.set(inside.w / 2 + 0.95, inside.d / 2 + 0.95);
  }
  U.uShellPlayer.value.set(p.x, kernel.player.y, p.z);
  if (kernel.camera) U.uShellCam.value.copy(kernel.camera.position);
}
if (A.interiorLight) {
let target = inside, bd = 1e9;
if (!target) for (const b of kernel.buildings) {
const d = Math.hypot(p.x - b.x, p.z - b.z);
if (d < bd) { bd = d; target = b;}
}
if (target && bd < 26) {
A.interiorLight.position.set(inside ? p.x : target.x, inside ? kernel.player.y + 2.3 : (target.gy || 0) + 2.6, inside ? p.z : target.z);
const want = inside? 1.4 * 18: (0.55 + kernel.nightT * 0.85) * 18; // 強度基準 1.4（物理衰減換算）
A.interiorLight.intensity += (want - A.interiorLight.intensity) * Math.min(1, dt * 5);
} else A.interiorLight.intensity *= Math.max(0, 1 - dt * 4);
}
// 寶箱蓋 / 花種光暈
let chestDirty = false;
for (const c of kernel.explore.chests) {
const want = state.chests.includes(c.id)? 1.9: 0;
if (Math.abs((c.openAngle || 0) - want) > 0.01) {
c.openAngle = kernel.ExpansionLogic.doorStep(c.openAngle || 0, want, dt, 2.6);
chestDirty = true;
}
}
if (chestDirty) updateChestLids();
updateSeedGlow(t);
// 風車 / 水車
if (A.windmill) {
A.windmill.speed += ((A.windmill.on? 0.85: 0) - A.windmill.speed) * Math.min(1, dt * 0.7);
if (A.windmill.speed > 0.001) A.windmill.blades.rotateZ(A.windmill.speed * dt);
A.windmill.blades.visible = Math.hypot(p.x - A.windmill.x, p.z - A.windmill.z) < 130;
}
if (A.waterwheel) {
A.waterwheel.speed += ((A.waterwheel.on? 0.55: 0) - A.waterwheel.speed) * Math.min(1, dt * 0.8);
if (A.waterwheel.speed > 0.001) A.waterwheel.wheel.rotateX(A.waterwheel.speed * dt);
A.waterwheel.wheel.visible = Math.hypot(p.x - A.waterwheel.x, p.z - A.waterwheel.z) < 95;
}
// 篝火
if (A.campfire) {
const f = A.campfire;
const near = Math.hypot(p.x - f.x, p.z - f.z) < 80;
f.flame.visible = f.lit && near;
if (f.lit) {
const fl = 1 + Math.sin(t * 11) * 0.13 + Math.sin(t * 23 + 1) * 0.08;
f.flame.scale.set(fl, 1 + Math.sin(t * 13 + 2) * 0.18, fl);
f.flame.rotation.y = t * 1.7;
f.light.intensity = near? 13 + Math.sin(t * 9) * 3: 0;
if (near && Math.random() < dt * 2.2)
kernel.burst(f.x, f.y + 1.0, f.z, 2, 0xffb060, 0.4, 1.6, 0.8, 0.7);
} else f.light.intensity = 0;
}
// 溫室開花
if (A.greenhouseBloom) {
const bl = A.greenhouseBloom;
if (Math.abs(bl.bloom - bl.target) > 0.005) {
bl.bloom += (bl.target - bl.bloom) * Math.min(1, dt * 0.55);
bl.spots.forEach((s, i) => {
const sc = bl.bloom * (0.8 + (i % 5) * 0.09);
bl.mesh.setMatrixAt(i, kernel.M(s.x, s.y + bl.bloom * 0.12, s.z, i, 0, 0, sc, sc * 0.82, sc));
});
bl.mesh.instanceMatrix.needsUpdate = true;
if (bl.target > 1 && bl.bloom > 1.25) bl.target = 0.45; // 花期後回到花苞，可再催
}
}
// 許願池魚群與花瓣（距離剔除）
if (A.pond) {
const pond = A.pond;
const near = Math.hypot(p.x - kernel.POND.x, p.z - kernel.POND.z) < 85;
pond.fishMesh.visible = pond.petalMesh.visible = pond.streakMesh.visible = near;
if (near) {
pond.feed.t = Math.max(0, pond.feed.t - dt);
pond.fish.forEach((f, i) => {
const np = kernel.ExpansionLogic.fishGather(f,
pond.feed.t > 0? pond.feed: null, dt, pond.feed.t);
const heading = Math.atan2(np.x - f.x, np.z - f.z);
f.x = np.x; f.z = np.z; f.a = np.a;
pond.fishMesh.setMatrixAt(i, kernel.M(f.x, -0.52 + Math.sin(t * 2.2 + f.ph) * 0.05, f.z,
heading, 0, Math.sin(t * 6 + f.ph) * 0.16));
});
pond.fishMesh.instanceMatrix.needsUpdate = true;
pond.petals.forEach((pt, i) => {
pt.a += dt * pt.sp;
pt.x += Math.cos(pt.a) * dt * 0.22;
pt.z += Math.sin(pt.a) * dt * 0.22;
const dc = Math.hypot(pt.x - kernel.POND.x, pt.z - kernel.POND.z);
if (dc > kernel.POND.r - 1.6) { // 漂回池心
pt.x += (kernel.POND.x - pt.x) * dt * 0.25;
pt.z += (kernel.POND.z - pt.z) * dt * 0.25;
}
pond.petalMesh.setMatrixAt(i, kernel.M(pt.x,
-0.34 + Math.sin(t * 1.7 + pt.ph) * 0.025, pt.z, pt.a + t * 0.08));
});
pond.petalMesh.instanceMatrix.needsUpdate = true;
pond.streakMesh.material.opacity = 0.22 + Math.sin(t * 1.3) * 0.1 + kernel.nightT * 0.12;
}
}
// 光柱 / 城鎮花瓣層
if (A.lightPillars) {
A.lightPillars.material.uniforms.uTime.value = t;
A.lightPillars.material.uniforms.uOn.value = 0.13 + kernel.nightT * 0.5;
}
if (A.expPetals) {
const E = A.expPetals;
E.dat.forEach((s, i) => {
s.y -= s.sp * dt;
s.x += (Math.sin(t * 0.9 + s.ph) * 0.7 + 0.55) * dt;
s.z += Math.cos(t * 0.8 + s.ph) * 0.5 * dt;
if (s.y < kernel.groundH(s.x, s.z) + 0.15 || s.x > 38 || s.z > 48 || s.z < -30) {
s.x = -34 + ((i * 37) % 68); s.z = -24 + ((i * 53) % 66); s.y = 7 + (i % 7);
}
E.pos[i * 3] = s.x; E.pos[i * 3 + 1] = s.y; E.pos[i * 3 + 2] = s.z;
});
E.pts.geometry.attributes.position.needsUpdate = true;
}
}

export function register(context) {
kernel = context;
kernel.buildExpansion = buildExpansion;
kernel.expansionInteract = expansionInteract;
kernel.updateExpansion = updateExpansion;
kernel.toggleDoor = toggleDoor;
kernel.saveExpansion = saveExpansion;
kernel.doorOpenAmount = doorOpenAmount;
kernel.floorSupport = floorSupport;
kernel.buildingReport = buildingReport;
kernel.furnitureCounts = furnitureCounts;
kernel.checkMilestones = checkMilestones;
}
export async function init(context) {
kernel = context;
kernel.dynamicColliders = [];
kernel.playerInside = null;
kernel.lampOverride = null;
loadState();
}
