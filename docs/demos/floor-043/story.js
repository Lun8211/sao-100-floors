// 城裡的人和第一段主線。只有資料和規則，不碰畫面，Node 可以直接測。
// 台詞取自 floors/floor-043/npcs/ 的人物檔案與 story-and-quests.md 第一幕。每句依序為中文、英文。
import { defineQuests } from '../../shared/quest-log/quest-log.js';
import { camp } from './duel-plan.js';
import { altar, burls, spears, thicket } from './root-plan.js';
import { court, herd, valve } from './kiln-plan.js';
import { gate, point, step, tower } from './layout.js';
import { afterOil, anvil, ascent, furnace, pastAct1, strata, summit, tideway } from './passage.js';
import { bridges, camp as aloft, door, gateway, relic, waystone } from './spire-plan.js';
import { heart } from './crown-plan.js';
import { boarding, claws, court as terrace, plate, swarm } from './rail-plan.js';
import { brood, buoys, court as pool } from './tide-plan.js';
import { keepers } from './rooms-plan.js';
import { court as scaffold, cuts, marks, patrol, pins, wedge, wedges } from './quarry-plan.js';

const { sin, cos, atan2 } = Math;
// 沿第 i 條街離中心 r 公尺、偏右 x 公尺。
const along = (i, r, x = 0) => {
  const [e, , s] = point(i * step, r, x, 0);
  return { x: e, z: s };
};
const facing = (p, to) => atan2(to.x - p.x, to.z - p.z);
// 廣場北側主樓的門前，座標與 plaza.js 的 workshops() 相同。
const inn = (u, v, a = 0.68) => ({ x: -16.85 + u * cos(a) + v * sin(a), z: -31.84 - u * sin(a) + v * cos(a) });

const models = '../../shared/models/npcs/';
const spire = along(1, tower);
// 人站的地方。range 是能交談的距離。
const hazel = along(1, 119, -3.7),
  corin = along(1, 113.6, -4.6),
  // 望塔街口靠街心的另一側，看得到整排棚布。
  gareth = along(1, 104, 5),
  // 曬索亭靠街心的一側，望得到湖。
  val = along(1, gate - 12.4, -5.7),
  alden = along(2, gate - 38.3, 7.4),
  // 兩位都在自己朝街敞開的店裡。
  { marla, luna } = keepers,
  selena = inn(4.7, 3.1),
  // 金門內側的貨車停靠坪。
  rowan = along(0, gate - 17, 8.6);
export const people = [
  { id: 'hazel', name: ['榛婆', 'Granny Hazel'], role: ['蜜餅攤主', 'Honey-Cake Seller'], model: 'models/npc-hazel-honeycake.glb', height: 1.53, tune: 'npc_female', ...hazel, yaw: facing(hazel, along(1, 108, 0)) },
  { id: 'corin', name: ['柯林', 'Corin'], role: ['攻略組副指揮', 'Vanguard Deputy'], model: models + 'npc_swordsman_corin.glb', height: 1.68, tune: 'npc_male', ...corin, yaw: facing(corin, along(1, 104, 2)) },
  // 平時背對大街望著湖，走近就看得到背上的盾。
  { id: 'val', name: ['瓦爾', 'Val'], role: ['銀梭旅團重盾先鋒', 'Silver Shuttle Shieldguard'], model: models + 'npc_kob_shield_guard.glb', height: 1.8, tune: 'npc_male', shield: true, ...val, yaw: facing(val, spire) },
  { id: 'alden', name: ['阿爾登', 'Alden'], role: ['製輪院老工匠長', 'Master Wheelwright'], model: 'models/npc-alden-wheelwright.glb', height: 1.72, tune: 'npc_male', ...alden, yaw: facing(alden, along(2, gate - 42, 2)) },
  { id: 'marla', name: ['瑪拉', 'Marla'], role: ['火街鍛造師', 'Forge Street Smith'], model: models + 'npc_blacksmith_marla.glb', height: 1.59, tune: 'npc_female', x: marla.x, z: marla.z, yaw: marla.yaw },
  { id: 'luna', name: ['露娜', 'Luna'], role: ['香藥與結晶商', 'Herb and Crystal Seller'], model: models + 'npc_potion_crystal_merchant.glb', height: 1.7, tune: 'npc_female', x: luna.x, z: luna.z, yaw: luna.yaw },
  { id: 'selena', name: ['賽琳娜', 'Selena'], role: ['星芒旅店掌櫃', 'Starbloom Innkeeper'], model: models + 'npc_female_blacksmith_classic.glb', height: 1.64, tune: 'npc_female', ...selena, yaw: 0.68 },
  { id: 'gareth', name: ['加雷斯', 'Gareth'], role: ['五門巡邏隊長', 'Captain of the Five Gates'], model: models + 'npc_town_gate_guard.glb', height: 1.78, tune: 'npc_male', ...gareth, yaw: facing(gareth, along(1, 112, 0)) },
  // 訂製模型還沒做，照人物檔案先用攻略組的輕甲騎士。出了城站在哪裡見 rail-plan.js 的 stands。
  // 五境打通以後才在塔裡。y 是壁龕的高度。
  ...[
    { id: 'wren', name: ['灰雀', 'Wren'], role: ['情報游俠', 'Information Broker'], model: models + 'npc_intel_ranger.glb', height: 1.7, tune: 'npc_male', spot: aloft.wren },
    { id: 'barton', name: ['巴頓', 'Barton'], role: ['攻略組二隊盾手', 'Vanguard Shieldman'], model: models + 'npc_kob_shield_guard.glb', height: 1.84, tune: 'npc_male', spot: aloft.tank },
  ].map(({ spot, ...o }) => ({ ...o, x: spot.x, y: spot.y, z: spot.z, yaw: facing(spot, aloft.spot) })),
  { id: 'rowan', name: ['洛安', 'Rowan'], role: ['五路送貨人', 'Five-Road Carter'], model: 'models/npc-rowan-carter.glb', height: 1.74, tune: 'npc_male', ...rowan, yaw: facing(rowan, along(0, gate - 24, 2)) },
];
const scope = along(1, gate - 9, 6.2),
  desk = along(2, gate - 41, 8.6),
  dyer = along(1, 173.6, -14.9),
  tackle = along(1, 796.7, 14.8),
  silver = along(0, 172.3, 14.8),
  wagon = along(0, gate - 13.6, 9.6);
// 任務用的兩件物品。
export const things = [
  { id: 'telescope', name: ['黃銅望遠鏡', 'Brass Telescope'], prompt: ['看望遠鏡', 'Look through'], ...scope, yaw: facing(scope, spire), r: 0.5 },
  { id: 'desk', name: ['製輪院的工作桌', 'Wheelwright’s Table'], prompt: ['查看工作桌', 'Check the table'], ...desk, yaw: facing(desk, along(2, gate - 41, 0)), hw: 0.95, hd: 0.5 },
  // 水街染坊門口的貨台。紅絲潤軸桐油在這裡買。
  { id: 'dyer', name: ['染坊貨台', 'Dye Shop Counter'], prompt: ['看看染坊貨台', 'Browse the dye counter'], ...dyer, yaw: facing(dyer, along(1, 173.6, 0)), hw: 0.95, hd: 0.5 },
  // 水街漁具鋪門口的攤台，掛著冷銀小鈴。
  { id: 'tackle', name: ['漁具鋪攤台', 'Tackle Shop Counter'], prompt: ['看看漁具攤台', 'Browse the tackle counter'], ...tackle, yaw: facing(tackle, along(1, 796.7, 0)), hw: 0.95, hd: 0.5 },
  // 金街銀器店門口的攤台。白瓷補釉膏在這裡買。
  { id: 'silver', name: ['銀器店攤台', 'Silver Shop Counter'], prompt: ['看看銀器攤台', 'Browse the silver counter'], ...silver, yaw: facing(silver, along(0, 172.3, 0)), hw: 0.95, hd: 0.5 },
  { id: 'wagon', name: ['鐵輪貨車', 'Iron-Wheeled Cart'], prompt: ['看看貨車', 'Look at the cart'], ...wagon, yaw: 0.35, hw: 0.62, hd: 1.15 },
];
// 噴泉旁的樂器小角，街頭藝人留下的五管銅鐘。順序和音高是一道謎，見 chimes.js。
const quintet = ([x, , z]) => ({ x: x + 8.6, z: z - 3.4 }),
  chimes = quintet(point(step * 1.5, 48, 0, 0));
things.push({ id: 'chimes', name: ['街頭的五管銅鐘', 'The Busker’s Five Chimes'], prompt: ['試試那架銅鐘', 'Try the chimes'], ...chimes, yaw: facing(chimes, { x: 0, z: 0 }), hw: 0.8, hd: 0.24 });
// 柯林進塔以後站的地方。
export const vanguard = { x: aloft.corin.x, y: aloft.corin.y, z: aloft.corin.z, yaw: facing(aloft.corin, aloft.spot) };
export const spots = new Map([...people, ...things].map((s) => [s.id, s]));
// 城外打完才看得到的東西。
export const sites = new Map([
  ['spears', { id: 'spears', name: ['四支斷矛', 'Four Broken Spears'], prompt: ['查看斷矛', 'Read the broken spears'], ...spears }],
  ['lid', { ...valve, id: 'lid', name: ['銅閥內蓋', 'Inside the Valve Lid'], prompt: ['查看閥蓋內側', 'Read the inside of the lid'] }],
  ['claws', { ...claws, name: ['巨閘內側', 'Inside of the Gate'], prompt: ['查看爪痕', 'Look at the claw marks'] }],
  ...wedges.map((o, i) => [o.id, { ...o, name: [`崩裂的青銅楔 #0${i + 1}`, `Broken Bronze Wedge #0${i + 1}`], prompt: ['查看青銅楔', 'Look at the bronze wedge'] }]),
  ['marks', { ...marks, name: ['九枚青銅楔', 'Nine Bronze Wedges'], prompt: ['查看楔頂的編號', 'Read the numbers on the wedges'] }],
  ['relic', { ...relic, name: ['橋頭的骨架', 'The Bones at the Bridgehead'], prompt: ['查看骨架', 'Look at the bones'] }],
  ['aidbox', { ...aloft.chest, name: ['公用急救箱', 'Shared Aid Box'], prompt: ['打開急救箱', 'Open the aid box'] }],
  ['camp', { ...aloft.stone, id: 'camp', name: ['營地的路石', 'Camp Waystone'], prompt: ['使用路石', 'Use the waystone'] }],
  ['base', { ...waystone, id: 'base', name: ['塔底的路石', 'Waystone at the Foot of the Tower'], prompt: ['使用路石', 'Use the waystone'] }],
  ['plaza', { id: 'plaza', x: 0, z: 0, name: ['轉移門', 'Teleport Gate'], prompt: ['使用轉移門', 'Use the teleport gate'] }],
  ['plate', { ...plate, name: ['熔爐冷卻蓋', 'Furnace Lid'], prompt: ['查看爐蓋銘牌', 'Read the nameplate'] }],
]);
// 望遠鏡裡看到的地方：塔門上方的五枚刻紋。
export const sight = { eye: { ...scope, y: 1.5 }, target: { ...along(1, tower - 26), y: 45 }, zoom: 9 };

// ---- 任務 ----
export const FLOOR = 43;
export const QUEST = 'act1-skipped-beat';
export const OIL = 'act2-first-oil';
export const GROVE = 'act2-severed-roots';
export const FIRE = 'act2-relief-kiln';
export const EARTH = 'act2-stair-ink-wedge';
export const METAL = 'act2-empty-cart';
export const WATER = 'act2-frost-tide';
export const ASCENT = 'act3-double-helix';
export const SUMMIT = 'act4-fifth-note';
// 每打通一境，指揮所發的懸賞。
export const bounty = 4500;
// 幕末拿到的東西。放進共用存檔的方式見 passage.js 的 recordAct()。
export const gifts = [
  { item_id: 'key_f043_five_realm_blueprint', name_zh: '殘破的《五行破境工圖》', name_en: 'Torn Five-Realm Gear Blueprint' },
  { item_id: 'gear_f043_root_oil', name_zh: '斷根鋸刃油壺', name_en: 'Root-Severing Oil Flask', category: 'equipment', indestructible: true },
];
export const quests = defineQuests([
  {
    floor: FLOOR,
    id: QUEST,
    title: '少一拍的早市',
    steps: [
      { id: 'hear-corin', text: '到望塔街口，聽柯林說明' },
      { id: 'see-five-marks', text: '到水門，用望遠鏡看孤塔的五枚刻紋' },
      { id: 'ask-val', text: '問岸邊的瓦爾，盾上的傷是怎麼來的' },
      { id: 'take-blueprint', text: '到木門的製輪院，向阿爾登領工圖和油壺' },
    ],
    reward: { id: gifts[0].item_id, kind: 'key_item', items: gifts.map((g) => g.item_id) },
  },
  // 材料和價錢取自瑪拉的人物檔案。任務名稱是本層暫定。
  {
    floor: FLOOR,
    id: OIL,
    title: '第一壺桐油',
    steps: [
      { id: 'cut-shears', text: '到淺紫花海，從紅綢剪娘身上取得剪片兩片、桐油一份' },
      { id: 'fill-flask', text: '回火街找瑪拉，付三百柯爾灌油' },
    ],
    reward: { id: 'f043_root_oil_filled', kind: 'service' },
  },
  {
    floor: FLOOR,
    id: GROVE,
    title: '斷根之林',
    steps: [
      { id: 'mend-puppet', text: '帶著紅絲潤軸桐油，不拔劍走近花海裡的木傀，替它上油' },
      { id: 'cut-root-1', text: '出木門進軸木林，砍斷第一處供血樹瘤' },
      { id: 'cut-root-2', text: '穿過藤牆，砍斷第二處樹瘤' },
      { id: 'cut-root-3', text: '砍斷最後一處樹瘤' },
      { id: 'slay-canggu', text: '到神木前的祭壇，擊敗朽林武尊・蒼骨' },
      { id: 'read-spears', text: '查看祭壇後的四支斷矛' },
      { id: 'report-corin', text: '回望塔街口，向柯林回報' },
    ],
    reward: { id: 'f043_wood_bounty', kind: 'service' },
  },
  {
    floor: FLOOR,
    id: FIRE,
    title: '減壓古窯',
    steps: [
      { id: 'win-gears', text: '到淺白花海，取得星盤測壓齒輪三枚、測壓玻璃鏡片兩片' },
      { id: 'fit-goggles', text: '回製輪院，請阿爾登組裝星盤測壓護目鏡' },
      { id: 'pack-cloak', text: '到軸木林採林下粉英五束，再到水街染坊買帆布兩塊' },
      { id: 'forge-cloak', text: '到火街，請瑪拉打造白瓷隔熱斗篷' },
      { id: 'shut-valve', text: '穿過鳴汽谷的蒸汽峽道，關上古窯總減壓銅閥' },
      { id: 'slay-kael', text: '擊敗熾骸骨翼・凱爾薩斯' },
      { id: 'read-lid', text: '查看銅閥內蓋的刻字' },
      { id: 'report-fire', text: '回望塔街口，向柯林回報' },
    ],
    reward: { id: 'f043_fire_bounty', kind: 'service' },
  },
  {
    floor: FLOOR,
    id: EARTH,
    title: '階硯鎮楔',
    steps: [
      { id: 'win-joints', text: '到暖橙花海，取得黃銅球關節四顆' },
      { id: 'fit-treads', text: '回製輪院，請阿爾登組裝寬底履帶踏沙靴' },
      { id: 'pin-bridge-1', text: '進階硯臺採石場，配好石料，放平第一座吊橋' },
      { id: 'pin-bridge-2', text: '放平第二座吊橋' },
      { id: 'pin-bridge-3', text: '放平最後一座吊橋' },
      { id: 'pry-wedge', text: '到刑場中央，撬動三號青銅楔' },
      { id: 'slay-targon', text: '擊敗縛岩重刑官・塔爾貢' },
      { id: 'read-marks', text: '查看塔爾貢留下的青銅楔編號' },
      { id: 'report-earth', text: '回望塔街口，向柯林回報' },
    ],
    reward: { id: 'f043_earth_bounty', kind: 'service' },
  },
  {
    floor: FLOOR,
    id: METAL,
    title: '空車撞閘',
    steps: [
      { id: 'win-ambers', text: '到淺粉花海，取得琥珀減震淬液三份' },
      { id: 'forge-bracers', text: '回火街，請瑪拉打造重鉛抗震護腕＆耳塞冑' },
      { id: 'ram-gate', text: '到金門外的碼頭，和洛安推空車撞開疊鋼巨閘' },
      { id: 'slay-gengjun', text: '擊敗鎏金重鎧龍・庚鈞' },
      { id: 'read-plate', text: '查看落在台地上的爐蓋銘牌' },
      { id: 'report-metal', text: '回望塔街口，向柯林回報' },
    ],
    reward: { id: 'f043_metal_bounty', kind: 'service' },
  },
  {
    floor: FLOOR,
    id: WATER,
    title: '凝霜踏潮',
    steps: [
      { id: 'win-powder', text: '到淺藍花海，取得冷晶粉六份，高純度的一份抵兩份' },
      { id: 'forge-boots', text: '回製輪院，請阿爾登打造凝霜踏潮靴' },
      { id: 'light-buoy-1', text: '出水門踏冰渡海，點亮第一座藍蓮航標' },
      { id: 'light-buoy-2', text: '點亮第二座藍蓮航標' },
      { id: 'light-buoy-3', text: '點亮最後一座藍蓮航標' },
      { id: 'slay-serentis', text: '擊敗潮汐裁決者・塞壬提斯' },
      { id: 'read-wax', text: '回水門，把三片蠟紙交給瓦爾拼起來' },
      { id: 'report-water', text: '回望塔街口，向柯林回報' },
    ],
    reward: { id: 'f043_water_bounty', kind: 'service' },
  },
  {
    floor: FLOOR,
    id: ASCENT,
    title: '雙螺旋之誓',
    steps: [
      { id: 'enter-tower', text: '渡過鏡湖，從敞開的塔門走進孤塔' },
      { id: 'cross-bridge-1', text: '踩下踏板，等橫桿掃完，走過第一座配重橋' },
      { id: 'cross-bridge-2', text: '走過第二座配重橋' },
      { id: 'light-waystone', text: '到一百七十五公尺的前線營地，點亮路石' },
      { id: 'take-wedges', text: '向柯林領取阻流銅楔' },
    ],
    reward: { id: 'f043_tower_camp', kind: 'service' },
  },
  {
    floor: FLOOR,
    id: SUMMIT,
    title: '五行墮神・第五聲',
    steps: [
      { id: 'cross-bridge-3', text: '升起鐵閘，走過第三座配重橋' },
      { id: 'open-hall', text: '登上塔頂，推開圓廳大門' },
      { id: 'slay-azrael', text: '擊敗五行墮神・阿茲拉爾' },
      { id: 'hear-market', text: '回到廣場，找榛婆聽完整首早市' },
    ],
    reward: { id: 'f043_floor_cleared', kind: 'service' },
  },
]);
export const bill = { col: 300, items: { mat_f043_crimson_blade: 2, mat_f043_tung_oil: 1 } };
// 交料付錢的三步。gear 是拿到手的破境裝備，材料和價錢取自 systems-and-gear.md。
export const bills = {
  'fill-flask': bill,
  'fit-goggles': { gear: 'gear_f043_pressure_goggles', slot: 'goggles', col: 1200, items: { mat_f043_pressure_gear: 3, mat_f043_gauge_glass: 2 } },
  'forge-cloak': { gear: 'gear_f043_porcelain_cloak', slot: 'cloak', col: 1800, items: { mat_f043_porcelain_plate: 1, mat_f043_blossom: 5, mat_f043_canvas: 2 } },
  'fit-treads': { gear: 'gear_f043_sand_treads', slot: 'treads', col: 2200, items: { mat_f043_kiln_bearing: 1, mat_f043_ball_joint: 4 } },
  'forge-bracers': { gear: 'gear_f043_lead_bracers', slot: 'bracers', col: 2400, items: { mat_f043_rock_wool: 1, mat_f043_amber_damper: 3 } },
  // instead：高純度冷晶粉一份抵兩份常規的。
  'forge-boots': { gear: 'gear_f043_cryo_boots', slot: 'boots', col: 3500, items: { mat_f043_jet_valve: 1, mat_f043_condenser_core: 1, mat_f043_nitrate_salt: 1, mat_f043_cold_powder: 6, mat_f043_ice_spike: 2 }, instead: { mat_f043_cold_powder: { id: 'mat_f043_pure_cold_powder', worth: 2 } } },
};
// 日誌和指引用的中英文。at 是要去的地方。
export const title = ['少一拍的早市', 'The Market That Skips a Beat'];
export const titles = { [QUEST]: title, [OIL]: ['第一壺桐油', 'The First Flask of Oil'], [GROVE]: ['斷根之林', 'The Severed Roots'], [FIRE]: ['減壓古窯', 'The Relief Kiln'], [EARTH]: ['階硯鎮楔', 'The Wedges of Stair-Ink'], [METAL]: ['空車撞閘', 'The Empty Cart'], [WATER]: ['凝霜踏潮', 'Frost on the Tide'], [ASCENT]: ['雙螺旋之誓', 'Oath of the Double Helix'], [SUMMIT]: ['五行墮神・第五聲', 'The Fallen God and the Fifth Note'] };
export const prize = [gifts.map((g) => g.name_zh).join('、'), gifts.map((g) => g.name_en).join(', ')];
export const goals = {
  new: { at: 'hazel', text: ['到望塔街口的蜜餅攤找榛婆', 'Find Granny Hazel at the honey-cake stall on Tower Avenue'] },
  'hear-corin': { at: 'corin', text: ['到望塔街口，聽柯林說明', 'Hear Corin’s briefing at the head of Tower Avenue'] },
  'see-five-marks': { at: 'telescope', text: ['到水門，用望遠鏡看孤塔的五枚刻紋', 'Use the telescope at the Water Gate to see the five marks'] },
  'ask-val': { at: 'val', text: ['問岸邊的瓦爾，盾上的傷是怎麼來的', 'Ask Val, on the shore, about the marks on the shield'] },
  'take-blueprint': { at: 'alden', text: ['到木門的製輪院，向阿爾登領工圖和油壺', 'Collect the blueprint and flask from Alden by the Wood Gate'] },
  done: { at: 'marla', quest: OIL, text: ['到火街的鍛造鋪找瑪拉，問油壺怎麼灌', 'Ask Marla on Forge Street about filling the flask'] },
  'cut-shears': { place: camp.find((q) => q.kind === 'shears'), quest: OIL, text: ['出木門往左到淺紫花海，擊敗紅綢剪娘', 'Leave by the Wood Gate, turn left and defeat the Crimson Shears in the lilac meadow'] },
  'fill-flask': { at: 'marla', quest: OIL, turnIn: true, text: ['回火街找瑪拉，付三百柯爾灌油', 'Return to Marla and pay 300 Col to fill the flask'] },
  oiled: { at: 'alden', quest: GROVE, text: ['到製輪院找阿爾登，問軸木林的路', 'Ask Alden at the Wheelwright Yard about the Axle Woods'] },
  'mend-puppet': { place: camp.find((q) => q.kind === 'puppet'), quest: GROVE, text: ['收著劍走近花海裡的木傀，按 F 上油', 'Sword sheathed, walk up to a puppet in the lilac meadow and press F'] },
  'cut-root-1': { place: burls[0], quest: GROVE, text: ['出木門進軸木林，砍斷第一處供血樹瘤', 'Enter the Axle Woods and sever the first feeding burl'] },
  'cut-root-2': { place: burls[1], quest: GROVE, text: ['穿過藤牆，砍斷第二處樹瘤', 'Cut through the bramble wall and sever the second burl'] },
  'cut-root-3': { place: burls[2], quest: GROVE, text: ['砍斷最後一處樹瘤', 'Sever the last burl'] },
  'slay-canggu': { place: altar, quest: GROVE, text: ['到神木前的祭壇，擊敗朽林武尊・蒼骨', 'Defeat Canggu at the altar before the great tree'] },
  'read-spears': { place: spears, quest: GROVE, text: ['查看祭壇後的四支斷矛', 'Read the four broken spears behind the altar'] },
  'report-corin': { at: 'corin', quest: GROVE, turnIn: true, text: ['回望塔街口，向柯林回報', 'Report to Corin at the head of Tower Avenue'] },
  regrown: { at: 'marla', quest: FIRE, text: ['到火街找瑪拉，問鳴汽谷的古窯', 'Ask Marla on Forge Street about the old kiln in Steam Valley'] },
  'win-gears': { place: herd[0], quest: FIRE, text: ['到淺白花海，向幼鹿和鹿神取得測壓齒輪和鏡片', 'Get pressure gears and gauge glass from the deer in the white meadow'] },
  'fit-goggles': { at: 'alden', quest: FIRE, turnIn: true, text: ['回製輪院，付一千兩百柯爾請阿爾登組裝護目鏡', 'Pay Alden 1,200 Col to assemble the goggles'] },
  'pack-cloak': { place: thicket, quest: FIRE, text: ['到軸木林採林下粉英，再到水街染坊買帆布', 'Pick woodland blossoms in the Axle Woods and buy canvas at the dye shop'] },
  'forge-cloak': { at: 'marla', quest: FIRE, turnIn: true, text: ['到火街，付一千八百柯爾請瑪拉打造隔熱斗篷', 'Pay Marla 1,800 Col to forge the heat cloak'] },
  'shut-valve': { place: valve, quest: FIRE, text: ['出火門穿過蒸汽峽道，關上古窯總減壓銅閥', 'Cross the steam canyon and shut the kiln’s main relief valve'] },
  'slay-kael': { place: court, quest: FIRE, text: ['在窯口前擊敗熾骸骨翼・凱爾薩斯', 'Defeat Kael’thas before the kiln'] },
  'read-lid': { place: valve, quest: FIRE, text: ['查看銅閥內蓋的刻字', 'Read the marks inside the valve lid'] },
  'report-fire': { at: 'corin', quest: FIRE, turnIn: true, text: ['回望塔街口，向柯林回報', 'Report to Corin at the head of Tower Avenue'] },
  windblown: { at: 'corin', quest: EARTH, text: ['到望塔街口找柯林，聽階硯臺的斥候回報', 'Hear the scouts’ report on Stair-Ink Terrace from Corin'] },
  'win-joints': { place: patrol[0], quest: EARTH, text: ['出土門往左到暖橙花海，取得黃銅球關節', 'Leave by the Earth Gate, turn left and gather brass ball joints in the orange meadow'] },
  'fit-treads': { at: 'alden', quest: EARTH, turnIn: true, text: ['回製輪院，付兩千兩百柯爾請阿爾登組裝踏沙靴', 'Pay Alden 2,200 Col to build the tread boots'] },
  'pin-bridge-1': { place: pins[0], quest: EARTH, text: ['出土門進採石場，把石料搬進吊籃，放平第一座吊橋', 'Enter the quarry beyond the Earth Gate. Load the basket with stone and level the first bridge'] },
  'pin-bridge-2': { place: pins[1], quest: EARTH, text: ['配好石料，放平第二座吊橋', 'Balance the stone and level the second bridge'] },
  'pin-bridge-3': { place: pins[2], quest: EARTH, text: ['配好石料，放平最後一座吊橋', 'Balance the stone and level the last bridge'] },
  'pry-wedge': { place: wedge, quest: EARTH, text: ['到刑場中央，撬動三號青銅楔', 'Pry loose bronze wedge #03 at the centre of the scaffold'] },
  'slay-targon': { place: scaffold, quest: EARTH, text: ['擊敗縛岩重刑官・塔爾貢', 'Defeat Targon, the Bound Earth Executioner'] },
  'read-marks': { place: marks, quest: EARTH, text: ['查看塔爾貢留下的青銅楔編號', 'Read the numbers on the wedges Targon left behind'] },
  'report-earth': { at: 'corin', quest: EARTH, turnIn: true, text: ['回望塔街口，向柯林回報', 'Report to Corin at the head of Tower Avenue'] },
  rekindled: { at: 'rowan', quest: METAL, text: ['到金街口找洛安，問鳴鉚嶺的礦軌', 'Ask Rowan, by the Metal Gate, about the ridge railway'] },
  'win-ambers': { place: swarm[0], quest: METAL, text: ['出金門往左到淺粉花海，取得琥珀減震淬液', 'Leave by the Metal Gate, turn left and gather amber quench in the pink meadow'] },
  'forge-bracers': { at: 'marla', quest: METAL, turnIn: true, text: ['到火街，付兩千四百柯爾請瑪拉打造護腕', 'Pay Marla 2,400 Col to forge the bracers'] },
  'ram-gate': { place: boarding, quest: METAL, text: ['出金門到礦軌碼頭，和洛安推空車撞開巨閘', 'Meet Rowan at the dock beyond the Metal Gate and ram the great gate'] },
  'slay-gengjun': { place: terrace, quest: METAL, text: ['在台地上擊敗鎏金重鎧龍・庚鈞', 'Defeat Geng Jun on the terrace'] },
  'read-plate': { place: plate, quest: METAL, text: ['查看落在台地上的爐蓋銘牌', 'Read the furnace lid on the terrace'] },
  'report-metal': { at: 'corin', quest: METAL, turnIn: true, text: ['回望塔街口，向柯林回報', 'Report to Corin at the head of Tower Avenue'] },
  ringing: { at: 'val', quest: WATER, text: ['到水門找瓦爾，問鏡堤怎麼過', 'Ask Val at the Water Gate how to cross Mirror Levee'] },
  'win-powder': { place: brood[0], quest: WATER, text: ['出金門往右到淺藍花海，取得冷晶粉', 'Leave by the Metal Gate, turn right and gather cold-salt powder in the pale blue meadow'] },
  'forge-boots': { at: 'alden', quest: WATER, turnIn: true, text: ['到製輪院，付三千五百柯爾請阿爾登打造踏潮靴', 'Pay Alden 3,500 Col to forge the tide boots'] },
  'light-buoy-1': { place: buoys[0], quest: WATER, text: ['出水門踏冰渡海，點亮第一座航標', 'Cross the sea on ice from the Water Gate and light the first buoy'] },
  'light-buoy-2': { place: buoys[1], quest: WATER, text: ['點亮第二座航標', 'Light the second buoy'] },
  'light-buoy-3': { place: buoys[2], quest: WATER, text: ['點亮最後一座航標', 'Light the last buoy'] },
  'slay-serentis': { place: pool, quest: WATER, text: ['在塔前的海面擊敗潮汐裁決者・塞壬提斯', 'Defeat Serentis on the sea before the tower'] },
  'read-wax': { at: 'val', quest: WATER, turnIn: true, text: ['回水門，把三片蠟紙交給瓦爾', 'Take the three wax slips back to Val at the Water Gate'] },
  'report-water': { at: 'corin', quest: WATER, turnIn: true, text: ['回望塔街口，向柯林回報', 'Report to Corin at the head of Tower Avenue'] },
  stilled: { at: 'corin', quest: ASCENT, text: ['塔門開了。到望塔街口找柯林', 'The tower door is open. Find Corin at the head of Tower Avenue'] },
  'enter-tower': { place: door, quest: ASCENT, text: ['從水門渡湖，走進敞開的塔門', 'Cross the lake from the Water Gate and enter the tower'] },
  'cross-bridge-1': { place: { ...gateway, y: bridges[0].y + 3 }, quest: ASCENT, text: ['沿樓梯往上，走過第一座配重橋', 'Climb the stairs and cross the first counterweight bridge'] },
  'cross-bridge-2': { place: { ...gateway, y: bridges[1].y + 3 }, quest: ASCENT, text: ['繼續往上，走過第二座配重橋', 'Keep climbing and cross the second counterweight bridge'] },
  'light-waystone': { place: aloft.stone, quest: ASCENT, text: ['到前線營地，點亮路石', 'Reach the forward camp and light the waystone'] },
  'take-wedges': { at: 'corin', quest: ASCENT, turnIn: true, text: ['向柯林領取阻流銅楔', 'Collect the choke wedges from Corin'] },
  encamped: { at: 'corin', quest: SUMMIT, text: ['準備好了就去找柯林', 'Find Corin when you are ready'] },
  'cross-bridge-3': { place: { ...gateway, y: bridges[2].y + 3 }, quest: SUMMIT, text: ['升起鐵閘，走過第三座配重橋', 'Raise the grille and cross the third counterweight bridge'] },
  'open-hall': { place: gateway, quest: SUMMIT, text: ['登上塔頂，推開圓廳大門', 'Climb to the top and open the doors of the Crown Hall'] },
  'slay-azrael': { place: heart, quest: SUMMIT, text: ['在圓廳擊敗五行墮神・阿茲拉爾', 'Defeat Azrael in the Crown Hall'] },
  'hear-market': { at: 'hazel', quest: SUMMIT, turnIn: true, text: ['回到廣場，找榛婆聽完整首早市', 'Return to Granny Hazel and hear the whole market tune'] },
};
// 進度：new 還沒接，各步驟的代號，ready 走完未領，done 已領。接著是第一壺桐油的兩步，filled 走完未領，oiled 已領。
// 再來是斷根之林的七步，rooted 走完未領，regrown 已領。接著是減壓古窯的八步，cooled 走完未領。
// 之後 windblown 等著接階硯鎮楔的九步，raised 走完未領，rekindled 已領。接著是空車撞閘的六步，struck 走完未領，ringing 已領。最後是凝霜踏潮的八步，crossed 走完未領，stilled 五境都已打通。
// 塔門打開以後是雙螺旋之誓的五步，climbed 走完未領，encamped 已領。再來是五行墮神・第五聲的四步，sounded 走完未領，dawned 本層主線走完。
// 土境比金境、水境晚加進來。已經先去了金境的人，把金和水走完再回頭走土境。
export function stageOf(log) {
  const state = log.state(FLOOR, QUEST);
  if (state !== 'done') return state === 'unknown' ? 'new' : state === 'active' ? log.next(FLOOR, QUEST).id : state;
  const oil = log.state(FLOOR, OIL);
  if (oil !== 'done') return oil === 'active' ? log.next(FLOOR, OIL).id : oil === 'ready' ? 'filled' : 'done';
  const grove = log.state(FLOOR, GROVE);
  if (grove !== 'done') return grove === 'active' ? log.next(FLOOR, GROVE).id : grove === 'ready' ? 'rooted' : 'oiled';
  const fire = log.state(FLOOR, FIRE);
  if (fire !== 'done') return fire === 'active' ? log.next(FLOOR, FIRE).id : fire === 'ready' ? 'cooled' : 'regrown';
  const metal = log.state(FLOOR, METAL),
    earth = log.state(FLOOR, EARTH);
  if (earth !== 'done' && (earth !== 'unknown' || metal === 'unknown' || log.state(FLOOR, WATER) === 'done')) return earth === 'active' ? log.next(FLOOR, EARTH).id : earth === 'ready' ? 'raised' : 'windblown';
  if (metal !== 'done') return metal === 'active' ? log.next(FLOOR, METAL).id : metal === 'ready' ? 'struck' : 'rekindled';
  const water = log.state(FLOOR, WATER);
  if (water !== 'done') return water === 'active' ? log.next(FLOOR, WATER).id : water === 'ready' ? 'crossed' : 'ringing';
  const climb = log.state(FLOOR, ASCENT);
  if (climb !== 'done') return climb === 'active' ? log.next(FLOOR, ASCENT).id : climb === 'ready' ? 'climbed' : 'stilled';
  const crown = log.state(FLOOR, SUMMIT);
  return crown === 'active' ? log.next(FLOOR, SUMMIT).id : { ready: 'sounded', done: 'dawned' }[crown] ?? 'encamped';
}

// ---- 對話 ----
// 每一幕是幾個段落，從 start 開始。lines 逐句顯示，之後出現 choices。沒有 choices 就結束。
// choices 的 to 是下一段，do 交給 encounter.js 依序執行，兩者都沒有就離開。
// view 是看法：scope 透過望遠鏡看，back 讓對方轉過身去。
const bye = { text: ['先這樣。', 'That’s all for now.'] };
const realms = [
  ['金、水、木、火、土，五條街通往五個境域：鳴鉚嶺、鏡堤、軸木林、鳴汽谷、階硯臺。', 'Metal, Water, Wood, Fire and Earth. Five streets lead to five realms.'],
  ['先後不拘。每打通一境，塔上就亮一枚刻紋，指揮所發四千五百柯爾。', 'Take them in any order. Each one you open lights a mark on the tower and earns 4,500 Col from us.'],
];
const ask = { text: ['五境是哪裡？', 'What are the five realms?'], to: 'realms' };
// 柯林的簡報。沒先去蜜餅攤的人，在這裡一併接下任務。
const briefing = (deeds) => {
  const go = { text: ['我去水門看看。', 'I’ll go and look.'], do: deeds, to: 'go' },
    later = { text: ['晚點再說。', 'Maybe later.'] };
  return {
    start: {
      lines: [
        ['剛上第 43 層？歡迎。我是柯林，攻略組的前線副指揮。', 'New to Floor 43? Welcome. I’m Corin, deputy commander of the vanguard.'],
        ['三週前，銀梭旅團的八人先遣船搶先渡湖，只有一個人回來。', 'Three weeks ago the Silver Shuttle Brigade sent eight people across the lake. One came back.'],
        ['先去水門看看對岸那座巨塔。沒把五境打通、沒找阿爾登大師造出破境裝備前，千萬別拿命試水溫。', 'Go to the Water Gate and look at that tower. Don’t test the water with your life before the five realms are open and Master Alden has made your gear.'],
      ],
      choices: [go, ask, later],
    },
    realms: { lines: realms, choices: [go, later] },
    go: {
      lines: [
        ['好。沿望塔街走到底就是水門，岸邊架著望遠鏡。回來的那個人叫瓦爾，也在那裡，看完去問一問。', 'Good. Follow Tower Avenue to the Water Gate. There’s a telescope on the shore. The one who came back, Val, is there too. Ask what happened.'],
        ['然後去木門的製輪院找阿爾登大師領工圖。零陣亡通關不是口號，是每一刀前先把退路算清。', 'Then see Master Alden at the Wheelwright Yard by the Wood Gate for the blueprint. Zero casualties isn’t a slogan. It’s knowing your way out before every strike.'],
      ],
    },
  };
};
// 階硯臺的事，接任務以前和走在路上時柯林會說的話。
const brawl = [
  ['牠出招的時候砍不動，等牠收招再上，那時候一下抵兩下。', 'You can’t stagger it in mid-swing. Go in when it’s recovering, and every hit counts double.'],
  ['斧頭刮著地走，音調爬到頂就會掄出來。外圈還有一道沙浪，站到岩臺上就掃不到你。', 'When the axe grinds along the ground, it swings as the pitch peaks. A wall of sand follows, but it can’t reach you up on a ledge.'],
  ['背上的楔子一響，馬上離開牠腳邊。沙往回淌的時候橫著跑，看牠離地就往外滾。', 'When the wedges in its back ring, get away from its feet. When the sand pulls, run sideways, and roll out the moment it leaves the ground.'],
];
// 營地裡說的話。to 是交代完銅楔以後接著說的那一段。
const wedging = (to) => ({
  lines: [
    ['銅線每二十五秒會發燙八秒。趁那八秒把楔子釘進銅槽，那條線就斷四十五秒，牠對應的招式也跟著啞掉。', 'The lines heat up for eight seconds in every twenty-five. Drive a wedge into a slot while it’s hot and that line is cut for forty-five seconds. The attack it feeds goes dead with it.'],
    ['最多同時斷兩條。貪第三條，楔子會被熱流彈出來。', 'Two lines at once is the limit. Go for a third and the heat throws the wedge back out.'],
    ['打的時候按一叫主坦換手，按二叫人代釘，按三全員一起上。三樣都要等一陣子才能再叫。', 'In the fight, press 1 to have the tank switch in, 2 to send someone to drive a wedge, and 3 to have everyone attack. Each takes a while before you can call it again.'],
  ],
  ...(to ? { choices: [{ text: ['上面的橋呢？', 'What about the bridge above?'], to }] } : {}),
});
const grille = {
  lines: [
    ['第三座橋中間有一道鐵閘，兩邊的踏板要一起踩才會升。你踩一下，我們在對面數三、二、一，數完那一拍你再踩一次。', 'The third bridge has a grille across the middle. It only rises when both sides step together. Step once and we’ll count three, two, one from the far side. Step again on the beat after one.'],
    ['踩得夠準，配重會震過頭，鐵閘卡死在上面，橋底吊著的那口金箱也會被震上來。', 'If you’re dead on, the counterweights overshoot. The grille jams open, and the gilt chest hanging under the bridge gets shaken up onto the deck.'],
    ['真的對不上拍子，橋外側有條窄簷，盡頭有絞盤，用手搖也升得起來。', 'If you can’t find the beat, there’s a narrow ledge outside the railing with a winch at the end. You can crank it up by hand.'],
  ],
};
const council = {
  gorgon: { lines: [['第一個是戈爾貢，黑鐵重甲，又慢又重。舉劍過頭就往旁邊閃，別硬擋，牠砍下去那兩秒才是我們的。', 'The first is Gorgon, in black iron. Slow and heavy. When the blade goes up, step aside. Don’t block. The two seconds after it lands are ours.'], ['沾了水的地面結成冰，牠踩上去會滑倒。帶一袋水，潑在牠要走的路上。', 'If wet floor freezes under it, it slips. Bring a water skin and splash it where it’s about to walk.']] },
  seraphina: { lines: [['第二個是瑟拉菲娜，看不見，全靠聽。東西南北四劍，拍子一樣長，四下都彈開牠就會跪下。', 'The second is Seraphina. She can’t see and goes by sound. Four cuts, east, west, south, north, all on the same beat. Parry all four and she drops to her knees.']] },
  azrael: { lines: [['第三個，灰雀也只聽過名字，叫阿茲拉爾。背上有輪子，接著地上那五條線。楔子全留給牠。', 'The third is only a name, even to Wren. Azrael. There’s a wheel on its back tied to the five lines in the floor. Save every wedge for it.'], ['要是聽見牠敲鐘，數到第四聲，那一拍是空的。你手上如果有那支音叉，就在空拍的時候敲。', 'If you hear it ring chimes, count four. The next beat is empty. If you have that tuning fork, strike it then.']] },
  shells: { lines: [['換形態的時候會結成一顆蛋。砍不動，別浪費力氣。十秒清熔渣，十五秒插翼片、敲半截楔子，照這個順序做。', 'Between forms it seals itself in a shell. You can’t cut it, so don’t waste the effort. In the ten-second one, clear the slag. In the fifteen-second one, set up the feathers and seat half a wedge. In that order.'], ['最後三聲心跳響起來，立刻散開。', 'When you hear the last three heartbeats, spread out at once.']] },
  spare: wedging(null),
};
// 每次上塔前都問得到的幾件事。銅楔不夠五枚就補到五枚。
const resupply = [
  { text: ['戈爾貢怎麼打？', 'How do we fight Gorgon?'], to: 'gorgon' },
  { text: ['瑟拉菲娜呢？', 'And Seraphina?'], to: 'seraphina' },
  { text: ['最後那一個呢？', 'And the last one?'], to: 'azrael' },
  { text: ['蛋殼的時候做什麼？', 'What do we do while it’s in the shell?'], to: 'shells' },
  { text: ['銅楔不夠了。', 'I’m short of wedges.'], do: ['wedges'], to: 'spare' },
  bye,
];
const quarrying = {
  start: {
    lines: [['採石場的橋是用石料吊著的。橋頭有吊籃，掛著牌子，寫著要多重。', 'The quarry bridges hang on counterweights. There’s a basket at each one, with a tag that says how much it takes.'], ['重量剛好，橋才會平。走過去把插銷卡死，籃子裡的石料就能再搬出來用。', 'The bridge only sits level at the right weight. Cross, set the pin, and you can take the stone back out and use it again.']],
    choices: [{ text: ['抱著石料遇上敵人怎麼辦？', 'What if I’m attacked with my arms full?'], to: 'full' }, bye],
  },
  full: { lines: [['放下就好，石料不會跑。底下睡著的殘兵別急著吵醒，崖邊有塊鬆石，推下去省事得多。', 'Put it down. The stone isn’t going anywhere. Don’t rush to wake what’s sleeping below. There’s a loose boulder on the edge, and pushing it is far less work.']] },
};
const scouted = {
  start: {
    lines: [
      ['階硯臺的斥候回來了。三層採石場，三道斷崖，每座吊橋都垂著，一座都過不去。', 'The scouts are back from Stair-Ink Terrace. Three tiers of quarry, three chasms, and every drawbridge is hanging. Not one can be crossed.'],
      ['盡頭的刑場底下有東西在震。土街的牆，一天裂一道。', 'Something is shaking under the scaffold at the far end. Earth Street gets a new crack in its walls every day.'],
    ],
    choices: [{ text: ['我去看看。', 'I’ll go.'], do: ['accept-earth'], to: 'go' }, { text: ['刑場上有什麼？', 'What’s on the scaffold?'], to: 'lord' }, ask, bye],
  },
  lord: {
    lines: [
      ['縛岩重刑官，塔爾貢。單膝跪在正中央，背上釘滿青銅楔，鏈子一路拉到三座橋上。', 'Targon, the Bound Earth Executioner. It kneels on one knee at the centre with bronze wedges driven into its back, chained to all three bridges.'],
      ['斥候說牠一動也沒動過，像是壓著什麼。', 'The scouts say it hasn’t moved once. As if it were holding something down.'],
    ],
    choices: [{ text: ['我去看看。', 'I’ll go.'], do: ['accept-earth'], to: 'go' }, bye],
  },
  realms: { lines: realms, choices: [{ text: ['我去看看。', 'I’ll go.'], do: ['accept-earth'], to: 'go' }, bye] },
  go: {
    lines: [
      ['那邊的流沙會吃腳，走不快也滾不開。阿爾登有張踏沙靴的圖，底板就用火境那片窯燒軸瓦。', 'The quicksand there swallows your feet. You can’t run and you can’t roll. Alden has a drawing for a pair of tread boots, soled with that kiln-fired bearing from the Fire realm.'],
      ['還差四顆黃銅球關節。出土門往左，暖橙色的花海，白瓷獵犬的腿上就是。', 'You still need four brass ball joints. Leave by the Earth Gate and turn left. The porcelain hounds in the orange meadow have them in their legs.'],
      ['不必都用砍的。金街的銀器店賣白瓷補釉膏，兩百五十柯爾。收著劍替牠補好裂縫，換下來的關節牠會留給你。', 'You don’t have to cut them all down. The silver shop on Rivet Street sells porcelain glaze for 250 Col. Sheathe your sword, fill the cracks, and a hound leaves you the joint it no longer needs.'],
    ],
  },
};
const pinkTip = ['走淺粉花海別光盯大蜂蠍，先看腳底那些雙針藥罐蟲。你要是帶了榛婆的純淨蜂蜜，牠們可比你還積極衝去替督軍灌糖漿呢！', 'In the pink meadow, don’t just stare at the big hornet. Watch the twin-needle vialbugs at your feet. Bring some of Granny Hazel’s pure honey and they’ll be keener than you are to fill the warlord with syrup!'];
const rash = [
  ['行啊，露娜那裡有蜂蠟耳栓，一對撐兩分鐘。車停在碼頭，你敢坐我就敢推。', 'Sure. Luna sells wax earplugs, good for two minutes a pair. The cart’s at the dock. If you dare to ride, I dare to push.'],
  ['不過老龍壓下來那股重勁，耳栓可擋不了。', 'They won’t help with the weight when the old dragon bears down on you, though.'],
];
const scenes = {
  rowan: {
    any: {
      start: {
        lines: [
          ['嘿，讓一讓車輪。洛安，五條貨路都跑，城裡缺什麼我拉什麼。', 'Hey, mind the wheels. Rowan. I run all five roads and haul whatever the city is short of.'],
          ['我這手本事就一句話：滿車只聽得見重，空車才聽得見哪裡要命。', 'My whole trade in one line: a full cart only tells you it’s heavy. An empty one tells you where it’ll kill you.'],
        ],
        choices: [{ text: ['金門外頭怎麼了？', 'What’s wrong beyond the Metal Gate?'], to: 'road' }, { text: ['淺粉花海好走嗎？', 'Is the pink meadow safe?'], to: 'pink' }, bye],
      },
      road: { lines: [['鳴鉚嶺的軌釘一根根鬆了，疊鋼坯三個月沒下來過一車。', 'The spikes on Rivet Ridge are working loose, and not one load of folded steel has come down in three months.'], ['你先把手邊那條路走完，回頭找我，我有個很吵的主意。', 'Finish the road you’re on, then come back. I have a very loud idea.']] },
      pink: { lines: [pinkTip] },
    },
    rekindled: {
      start: {
        lines: [
          ['階硯臺的石料車進城了，是你幹的吧？爐子旺了，石頭也有了，瑪拉現在就缺鋼。', 'The stone carts from Stair-Ink are rolling in. That was you, right? Marla has the fire and the stone. All she’s missing is steel.'],
          ['疊鋼坯全堵在鳴鉚嶺上，路盡頭一扇疊鋼巨閘，從裡面拽死的，連重劍都砍不動！', 'It’s all stuck up on Rivet Ridge behind a folded-steel gate, dragged shut from the inside. Even a greatsword won’t cut it!'],
          ['所以別砍。把土境石配重塞滿礦車，咱們趁九十秒衝鋒一路撥道岔、格擋飛釘，借整段陡坡直接把大閘撞成鐵餅！', 'So we don’t cut it. We load a mine cart with stone ballast, throw the switches, block the flying spikes, and let ninety seconds of steep slope turn that gate into a pancake!'],
        ],
        choices: [{ text: ['算我一份。', 'Count me in.'], do: ['accept-metal'], to: 'go' }, { text: ['閘門後面有什麼？', 'What’s behind the gate?'], to: 'dragon' }, bye],
      },
      dragon: {
        lines: [
          ['一頭鐵殼龍，叫庚鈞，從前替整條金街顧爐子的。每六秒打一聲呼，整座山跟著喘。', 'An iron-shelled dragon called Geng Jun. It used to mind the furnace for all of Rivet Street. It snores every six seconds and the whole hill breathes with it.'],
          ['風口的礦晶每十五秒還會一起響一次，沒護著耳朵，當場腿軟。', 'And every fifteen seconds the ore crystals ring all at once. Leave your ears bare and your knees go.'],
        ],
        choices: [{ text: ['算我一份。', 'Count me in.'], do: ['accept-metal'], to: 'go' }, bye],
      },
      go: {
        lines: [
          ['爽快！塔爾貢身上那捲配重岩棉還在吧？別拿去墊桌腳，讓瑪拉替你打副抗震護腕。沒有的話，我車底墊著一捲，拿去。', 'That’s the spirit! You still have the rock wool from Targon? Don’t waste it. Marla can make you a pair of damped bracers. If you don’t, take the roll lining my cart.'],
          ['她還要三份琥珀淬液，淺粉花海的藥罐蟲和大蜂蠍身上都有。出金門往左手邊那片粉的就是。', 'She’ll want three measures of amber quench as well. The vialbugs and the big hornet in the pink meadow carry it. That’s the pink field to your left outside the Metal Gate.'],
          ['我先去碼頭裝配重。護腕打好了，出金門直走，看得到軌道就看得到我。', 'I’ll go ahead and load the ballast. When the bracers are done, walk straight out of the Metal Gate. Where there’s track, there’s me.'],
        ],
      },
    },
    'win-ambers': {
      start: { lines: [['琥珀淬液三份，都在淺粉花海。', 'Three measures of amber quench, all in the pink meadow.'], pinkTip], choices: [{ text: ['不等護腕行不行？', 'Can we go without the bracers?'], to: 'rash' }, bye] },
      rash: { lines: rash },
    },
    'forge-bracers': {
      start: { lines: [['料齊了？那就去火街找瑪拉。配重我裝了一半，你回來剛好。', 'Got it all? Then off to Marla. The ballast is half loaded, so you’ll be right on time.']], choices: [{ text: ['不等護腕行不行？', 'Can we go without the bracers?'], to: 'rash' }, bye] },
      rash: { lines: rash },
    },
    'ram-gate': {
      start: {
        lines: [
          ['唷，這副護腕！推過跳釘彎虎口都不震麻，以後雲帆商隊缺保鏢第一個報你名！', 'Oh, those bracers! Your hands won’t even go numb on Jumping-Nail Bend. If the Cloudsail Caravan ever needs a guard, yours is the first name I’ll give!'],
          ['配重裝好了，車上一塊鐵都沒有。鉤爪是阿爾登打的，借你。我在車尾拉煞車，你站前面。', 'Ballast’s in, not one ingot aboard. The switch hook is Alden’s work, and it’s yours for the ride. I’ll work the brake at the back. You stand up front.'],
        ],
        choices: [{ text: ['上車。', 'Get in.'], do: ['board'] }, { text: ['路上要注意什麼？', 'What do I watch for?'], to: 'how' }, { text: ['我再準備一下。', 'I need a moment.'] }],
      },
      how: {
        lines: [
          ['道岔燈往哪邊亮，鉤爪就往哪邊甩，車頭壓過去之前都來得及。', 'Whichever way the switch lamp points, throw the hook that way. You have until the front wheels reach it.'],
          ['釘子飛過來就舉劍，快碰到你的時候再舉最好。一路舉著也擋得住，就是耗勁道。', 'When a spike comes, raise your sword, and the later the better. Holding it up the whole way works too, but it costs us speed.'],
          ['勁道留得越足，撞得越響。不夠也別慌，我把車拉回坡頂再來一次。最後聽我喊，跳就對了。', 'The more momentum we keep, the harder we hit. If it’s not enough, don’t worry, we haul back up and go again. And when I shout, jump.'],
        ],
        choices: [{ text: ['上車。', 'Get in.'], do: ['board'] }, bye],
      },
    },
    'slay-gengjun': {
      start: {
        lines: [
          ['閘是撞開了，老龍也撞醒了！我在這邊顧著，你放手打。', 'Well, the gate’s open, and so is the old dragon’s eye! I’ll keep watch here. Give it everything.'],
          ['我聽牠喘氣聽了三個月。牠從天上砸下來以後，爐子會燒過頭，要趴著喘好幾口才爬得起來。就挑那時候。', 'I’ve listened to it breathe for three months. After it drops out of the sky the furnace overheats, and it lies there panting before it can get up. That’s your moment.'],
          ['翅膀合起來別去敲，震得手麻。等它張開，胸口那爐子就露出來了。', 'Don’t hit the wings when they’re folded, you’ll only numb your hands. Wait for them to open and the furnace in its chest is right there.'],
        ],
      },
    },
    'read-plate': {
      start: { lines: [['……靜下來了。三個月來頭一次聽不見牠打呼，反倒不習慣。', '…It’s quiet. First time in three months I can’t hear it snore. Feels odd.'], ['牠碎掉的時候落下一塊爐蓋，就在台地上，好像有字。倒下來的那扇門，內側也瞧一眼。', 'When it broke apart, the furnace lid fell on the terrace. There’s writing on it. Have a look at the inside of that gate, too.']] },
    },
    'report-metal': {
      start: { lines: [['過載期嚴禁開閘……原來牠不是不讓我們上來，是不讓那爐鋼漿下去。', 'Never open the gate while overloaded… So it wasn’t keeping us out. It was keeping that molten steel in.'], ['去跟柯林說吧。車我留著接駁，碼頭到台地一趟就到，不收你錢。', 'Go and tell Corin. I’ll keep the cart running between the dock and the terrace. No charge for you.']] },
    },
    ringing: {
      start: {
        lines: [
          ['（他把小銅槌往天上一拋，反手接住。）聽見沒？今早下山三車疊鋼坯，每顆軌釘都咬得死死的！', '(He tosses his little copper hammer into the air and catches it behind his back.) Hear that? Three loads of steel came down this morning, and every spike is holding tight!'],
          ['這三張空白聯運單，等我寫好貨名，寄給北段的雲帆商隊。五梭城的鋼又能往上走了。', 'These three blank waybills are for the Cloudsail Caravan up north, once I’ve filled them in. Five-Shuttle steel is going up in the world again.'],
        ],
        choices: [{ text: ['淺粉花海好走嗎？', 'Is the pink meadow safe?'], to: 'pink' }, bye],
      },
      pink: { lines: [pinkTip] },
    },
  },
  silver: {
    any: { start: { lines: [['攤台鋪著深藍絨布，擺著擦亮的護手扣和幾只銀盤。旁邊一排小瓷罐，罐口封著蠟，標籤寫著「白瓷補釉」。', 'Polished guard clasps and a few silver plates lie on dark blue velvet. Beside them stands a row of small porcelain jars sealed with wax, labelled “porcelain glaze”.']], choices: [{ text: ['看看有什麼。', 'See what’s for sale.'], do: ['shop:silver'] }, bye] } },
  },
  wagon: { any: { start: { lines: [['一輛鐵輪手推貨車，車斗空著。輪軸剛上過油，推柄上纏著紅油布，掛著一疊用麻繩捆好的貨運清單。', 'An iron-wheeled handcart with an empty bed. The axle is freshly oiled. Red oilcloth is wound around the handle, and a stack of waybills hangs from it, tied with hemp.']] } } },
  hazel: {
    new: {
      start: {
        lines: [
          ['哎呀，剛出轉移門吧？站近點暖暖手！', 'Oh, fresh out of the gate? Come closer and warm your hands!'],
          ['剛起鍋的焦糖蜜餅，一塊三百八十柯爾。頭一回來的，先掰一角給你嚐，不收錢。', 'Caramel honey cake, straight off the pan. 380 Col apiece, but a first-timer gets a corner to taste for free.'],
          ['肚子空著連劍都端不平，先咬一口熱蜜餅再去看門紋！', 'You can’t hold a sword level on an empty stomach. Take a hot bite, then go and look at those marks!'],
        ],
        choices: [
          { text: ['咬一口。', 'Take a bite.'], do: ['accept'], to: 'flute' },
          { text: ['我先逛逛。', 'I’ll look around first.'] },
        ],
      },
      flute: {
        lines: [
          ['燙吧？慢慢吃。你聽早市那支木笛，吹到第四聲就停了。', 'Hot, isn’t it? Take your time. Listen to the market flute. It stops after the fourth note.'],
          ['從前有第五聲的。對岸那座塔的門紋一枚枚暗下去，第五聲就再也沒響過，早市年年少一拍。', 'There used to be a fifth. The marks on the tower went dark one by one, and we never heard it again. The market has skipped that beat ever since.'],
          ['想知道塔上出了什麼事，去問柯林。穿深藍披肩的那位，就在街口。', 'If you want to know what’s wrong with the tower, ask Corin, the one in the dark blue cape, just down the street.'],
        ],
      },
    },
    any: {
      start: {
        lines: [['還沒吃熱的就急著往花海跑？蜜餅一塊三百八十柯爾，吃下去十五分鐘手腳都是暖的。', 'Running off to the meadows without a hot meal? It’s 380 Col a cake, and it keeps you warm for fifteen minutes.']],
        choices: [{ text: ['來一塊蜜餅。', 'One honey cake, please.'], do: ['shop:hazel'] }, { text: ['藥罐蟲真的愛吃蜂蜜？', 'Do vialbugs really like honey?'], to: 'honey' }, { text: ['那支木笛怎麼少一聲？', 'Why is the flute missing a note?'], to: 'flute' }, bye],
      },
      honey: { lines: [['可不是！爐邊這罐純淨焦糖蜂蜜，一罐兩百五十柯爾。收著劍走過去，往牠瓶口抹一圈就乖了。', 'They do! This jar of pure caramel honey is 250 Col. Keep your sword away, walk up, wipe some round the mouth of its vial, and it’s good as gold.'], ['牠們從前是替店家試甜的，認得我家的味道。', 'They used to taste syrup for the shops. They know my cooking.']] },
      flute: { lines: [['金、水、木、火、土，一門一聲。缺的是土門那聲，最細也最亮。', 'Metal, Water, Wood, Fire, Earth. One note for each gate. The missing one is Earth, the thinnest and brightest.'], ['我每天把遮棚捲高一格，就為了看清對岸亮了沒有。', 'I roll the awning up a notch every day, just to see whether anything is lit over there.']] },
    },
    'report-earth': {
      start: {
        lines: [['哎呀，一身灰！粗布巾拿去，先把臉擦乾淨。這塊焦邊的蜜餅不收錢，剛好配你這雙大腳靴。', 'Oh, you’re covered in dust! Take this cloth and wipe your face. This cake with the burnt edge is on the house. It suits those great big boots.']],
        choices: [{ text: ['來一塊蜜餅。', 'One honey cake, please.'], do: ['shop:hazel'] }, bye],
      },
    },
    stilled: {
      start: {
        lines: [
          ['（她抓起銅勺，在鍋沿輕輕敲了一下。）聽見沒有？第五聲！', '(She picks up her copper ladle and taps the rim of the pan.) Hear that? The fifth note!'],
          ['五口鐘昨天自己響了一遍，金、水、木、火、土。土門那一聲落下來，我這把老骨頭，手抖得差點把餅翻到地上。', 'The five bells rang by themselves yesterday. Metal, Water, Wood, Fire, Earth. When that last one landed, these old hands shook so hard I nearly dropped the cakes.'],
          ['可是吹笛子的還是只肯吹四聲。他說塔頂的東西沒下來以前，第五聲不能算數。', 'But the piper will still only play four. He says the fifth doesn’t count while that thing sits at the top of the tower.'],
        ],
        choices: [{ text: ['笛子旁邊那架銅鐘是誰的？', 'Whose are the chimes by the fountain?'], to: 'chimes' }, { text: ['來一塊蜜餅。', 'One honey cake, please.'], do: ['shop:hazel'] }, bye],
      },
      chimes: { lines: [['噴泉邊那五根銅管？以前的樂師留下的。誰能照五道門的順序敲完整一遍，架子上掛的那支音叉就送誰。', 'The five copper tubes by the fountain? Some old musician left them. Whoever plays all five gates in order may keep the tuning fork on the stand.'], ['掛了幾十年了。沒有第五聲的時候，誰敲得完呢？', 'It’s hung there for decades. Who could finish it, with no fifth note to play?']] },
    },
    'hear-market': {
      start: {
        lines: [
          ['你回來了！（平底鍋在她手裡敲得哐哐響。）回來了，都回來了！', 'You’re back! (The pan clangs in her hands.) You’re back, all of you!'],
          ['那天塔頂亮了一下，整條街都看見了。我抄起鍋子就敲。隔著一座湖，也不知道你們聽不聽得見。', 'The top of the tower flashed and the whole street saw it. I picked up the pan and struck it. There’s a whole lake between us, so I never knew if you could hear.'],
        ],
        choices: [{ text: ['聽見了。過了七秒，聽得很清楚。', 'We heard it. Seven seconds later, clear as anything.'], do: ['hear-market'], to: 'tune' }],
      },
      tune: {
        lines: [
          ['七秒啊……（她用圍裙按了按眼角。）那就好，那就好。', 'Seven seconds… (She presses her apron to the corner of her eye.) Good. That’s good.'],
          ['噓，聽。笛子要吹了。金、水、木、火……', 'Hush, listen. The flute is starting. Metal, Water, Wood, Fire…'],
          ['……土。（遮棚一排一排掀了起來。）這才叫早市。蜜餅不收你錢，今天不收，明天也不收。', '…Earth. (Row by row, the awnings go up.) Now that is a morning market. No charge for the cake. Not today, and not tomorrow.'],
        ],
      },
    },
    dawned: {
      start: {
        lines: [['笛子今天又吹完整了五聲。你聽，一點都不趕。', 'The flute played all five again today. Listen to it. Not in any hurry at all.'], ['樓上再高，餓了就回來。遮棚我捲得高高的，你老遠就看得見。', 'However high you climb, come back when you’re hungry. I keep the awning rolled right up, so you can see it from a long way off.']],
        choices: [{ text: ['來一塊蜜餅。', 'One honey cake, please.'], do: ['shop:hazel'] }, bye],
      },
    },
  },
  corin: {
    new: briefing(['accept', 'hear-corin']),
    'hear-corin': briefing(['hear-corin']),
    'see-five-marks': {
      start: { lines: [['水門在望塔街的盡頭，望遠鏡就架在岸邊。先看清楚塔上的五枚刻紋。', 'The Water Gate is at the end of Tower Avenue. Use the telescope on the shore and look at the five marks.']], choices: [ask, bye] },
      realms: { lines: realms },
    },
    'ask-val': {
      start: { lines: [['刻紋一枚都沒亮，對吧。去問問瓦爾，人就在望遠鏡旁邊的岸上。', 'None of the marks is lit, right? Go and ask Val, on the shore by the telescope.'], ['話不多，但那面盾看一眼就明白。', 'Val won’t say much, but one look at that shield explains it.']], choices: [ask, bye] },
      realms: { lines: realms },
    },
    'take-blueprint': {
      start: { lines: [['五枚刻紋一枚都沒亮，盾上的傷你也看到了。', 'Not one mark is lit, and you’ve seen the shield.'], ['木街走到底是製輪院。工圖在阿爾登大師手上，五套破境裝備都照那張圖造。', 'The Wheelwright Yard is at the end of Grove Street. Master Alden has the blueprint. All five sets of gear are built from it.']], choices: [ask, bye] },
      realms: { lines: realms },
    },
    'report-corin': {
      start: {
        lines: [
          ['塔上的木紋亮了，我在街口就看見。軸木林那邊，你一個人清掉的？', 'The Wood mark is lit. I saw it from here. You cleared the Axle Woods alone?'],
          ['四支斷矛……四個行會的工匠，把矛釘進它背後，不是要殺它，是替它撐著。', 'Four broken spears… Workers from four guilds drove them into its back. Not to kill it. To hold it up.'],
          ['這件事我會寫進前線的紀錄。四千五百柯爾，指揮所的懸賞，拿好。', 'I’ll put that in the front-line record. 4,500 Col, the command post’s bounty. It’s yours.'],
        ],
        choices: [{ text: ['收下懸賞。', 'Take the bounty.'], do: ['report-corin'], to: 'next' }],
      },
      next: { lines: [['還剩四枚。先回去修劍、吃飯、睡一覺，再來談下一境。', 'Four marks left. Mend your sword, eat, sleep, and then we’ll talk about the next realm.']] },
    },
    regrown: {
      start: { lines: [['木紋亮著，製輪院的車床也轉起來了。還剩四境，不急，一境一境來。', 'The Wood mark is lit and the lathes are turning again. Four realms to go. One at a time.'], ['火街的瑪拉在打聽鳴汽谷的事。想走下一境，先去鍛造鋪問問。', 'Marla on Forge Street has been asking about Steam Valley. If you want the next realm, start at the forge.']], choices: [ask, bye] },
      realms: { lines: realms },
    },
    'report-fire': {
      start: {
        lines: [
          ['火紋亮了，火街的煙囪也一根根冒起煙來。這一仗街口看得見。', 'The Fire mark is lit, and one by one the chimneys on Forge Street are smoking. We could see it from here.'],
          ['替整條街把餘熱吞下去的守衛……最後一口冷氣，還想著留給水門。', 'A warden who swallowed the heat for a whole street… and still wanted to leave the last cool breath for the Water Gate.'],
          ['這行字我會一個字不差地抄進紀錄。四千五百柯爾，拿好。', 'I’ll copy that line into the record, word for word. 4,500 Col. It’s yours.'],
        ],
        choices: [{ text: ['收下懸賞。', 'Take the bounty.'], do: ['report-fire'], to: 'next' }],
      },
      next: { lines: [['兩枚了，還剩三枚。身上有燙傷就去露娜那裡一趟，別硬撐。', 'Two down, three to go. If you’re burned, stop by Luna’s. Don’t tough it out.'], ['階硯臺的斥候剛回來。歇夠了，再來找我聽消息。', 'The scouts are just back from Stair-Ink Terrace. When you’ve rested, come and hear what they found.']] },
    },
    windblown: scouted,
    'win-joints': {
      start: { lines: [['出土門往左，暖橙色那一片。黃銅球關節要四顆。', 'Out of the Earth Gate and left, the orange field. You need four brass ball joints.'], ['槍騎一舉槍，獵犬就全撲上來。先把狗引開，或者先讓牠們聽你的。', 'When the lancer raises its spear, every hound charges. Draw the dogs off first, or win them over.']], choices: [ask, bye] },
      realms: { lines: realms },
    },
    'fit-treads': {
      start: { lines: [['關節齊了就去製輪院。沒有那雙靴子，在沙裡連滾都滾不開。', 'You have the joints? Go to the Wheelwright Yard. Without those boots you can’t even roll clear in the sand.']], choices: [ask, bye] },
      realms: { lines: realms },
    },
    'pin-bridge-1': quarrying,
    'pin-bridge-2': quarrying,
    'pin-bridge-3': quarrying,
    'pry-wedge': {
      start: { lines: [['三號楔撬開以前，先把藥水和結晶備齊。鏈子一斷，塔爾貢就站起來了。', 'Stock up on potions and crystals before you pry #03. When the chains go, Targon stands up.']], choices: [{ text: ['塔爾貢要怎麼打？', 'How do I fight Targon?'], to: 'fight' }, bye] },
      fight: { lines: brawl },
    },
    'slay-targon': { start: { lines: brawl } },
    'read-marks': { start: { lines: [['土紋亮了。塔爾貢背上那些楔子有編號，看清楚再回來告訴我。', 'The Earth mark is lit. Those wedges in Targon’s back are numbered. Read them, then come and tell me.']] } },
    'report-earth': {
      start: {
        lines: [
          ['土紋亮了，土街的牆也不裂了。你看你這一身灰。', 'The Earth mark is lit, and the walls on Earth Street have stopped cracking. Look at the dust on you.'],
          ['一號到三號釘在採石場，四號到九號……釘在牠背上。那天晚上牠單膝跪住斷層，讓工匠把楔子一枚一枚敲進去。', 'One to three in the quarry, four to nine… in its back. That night it knelt on the fault and let the workers drive them in, one after another.'],
          ['我們以為牠在受刑。牠是在替整座城撐著地基。這件事抄進紀錄。四千五百柯爾，拿好。', 'We thought it was being punished. It was holding up the whole city. That goes in the record. 4,500 Col. It’s yours.'],
        ],
        choices: [{ text: ['收下懸賞。', 'Take the bounty.'], do: ['report-earth'], to: 'next' }],
      },
      next: { lines: [['塔爾貢身上那捲岩棉和那袋硝石鹽都收好。往後瑪拉和阿爾登用得上。', 'Keep the rock wool and the bag of nitrate salt it carried. Marla and Alden will want them later.']] },
    },
    'report-earth-last': {
      start: {
        lines: [
          ['土紋亮了，土街的牆也不裂了。你看你這一身灰。', 'The Earth mark is lit, and the walls on Earth Street have stopped cracking. Look at the dust on you.'],
          ['一號到三號釘在採石場，四號到九號……釘在牠背上。那天晚上牠單膝跪住斷層，讓工匠把楔子一枚一枚敲進去。', 'One to three in the quarry, four to nine… in its back. That night it knelt on the fault and let the workers drive them in, one after another.'],
          ['我們以為牠在受刑。牠是在替整座城撐著地基。這件事抄進紀錄。四千五百柯爾，拿好。', 'We thought it was being punished. It was holding up the whole city. That goes in the record. 4,500 Col. It’s yours.'],
        ],
        choices: [{ text: ['收下懸賞。', 'Take the bounty.'], do: ['report-earth'], to: 'next' }],
      },
      next: { lines: [['五枚。……我當副指揮以來，頭一次寫「五境皆通」這四個字。', 'Five. …I’ve been deputy commander a long time, and I’ve never written “all five realms open” before.'], ['塔門也開了。先去街口聽一聽，今天的早市不會再少一拍了。', 'The tower door has opened too. Go and stand in the street and listen. The market won’t skip its beat today.']] },
    },
    rekindled: {
      start: { lines: [['木、火、土都亮了，還剩兩境。前線的人開始相信這一層打得完了。', 'Wood, Fire and Earth are lit. Two realms left. The front line is starting to believe this floor can be cleared.'], ['金街口的洛安在找人推車。聽起來不像正經辦法，但鳴鉚嶺也沒有別的路。', 'Rowan, by the Metal Gate, is looking for someone to push a cart. It doesn’t sound like a proper plan, but there’s no other way up Rivet Ridge.']], choices: [ask, bye] },
      realms: { lines: realms },
    },
    'report-metal': {
      start: {
        lines: [
          ['金紋亮了。鳴鉚嶺那一聲，整條望塔街的窗子都在響。你們真的拿礦車去撞？', 'The Metal mark is lit. That crash rattled every window on Tower Avenue. You really hit it with a mine cart?'],
          ['爪痕朝內……牠從裡面把閘拽死，是怕那爐鋼漿沖下山，淹了金街。', 'Claw marks dragged inward… It held that gate shut from the inside so the molten steel wouldn’t run down the hill and bury Rivet Street.'],
          ['待五門復鳴再行停機。牠一直在等。這句我抄進紀錄。四千五百柯爾，拿好。', '“Shut down only when all five gates sound again.” It was waiting. That goes in the record. 4,500 Col. It’s yours.'],
        ],
        choices: [{ text: ['收下懸賞。', 'Take the bounty.'], do: ['report-metal'], to: 'next' }],
      },
      next: { lines: [['四枚了，只剩水。最難的一境留在最後，先把耳朵和手腕養好。', 'Four down. Only Water remains, and it’s the hardest. Rest your ears and your wrists first.']] },
    },
    'report-metal-late': {
      start: {
        lines: [
          ['金紋亮了。鳴鉚嶺那一聲，整條望塔街的窗子都在響。你們真的拿礦車去撞？', 'The Metal mark is lit. That crash rattled every window on Tower Avenue. You really hit it with a mine cart?'],
          ['爪痕朝內……牠從裡面把閘拽死，是怕那爐鋼漿沖下山，淹了金街。', 'Claw marks dragged inward… It held that gate shut from the inside so the molten steel wouldn’t run down the hill and bury Rivet Street.'],
          ['待五門復鳴再行停機。牠一直在等。這句我抄進紀錄。四千五百柯爾，拿好。', '“Shut down only when all five gates sound again.” It was waiting. That goes in the record. 4,500 Col. It’s yours.'],
        ],
        choices: [{ text: ['收下懸賞。', 'Take the bounty.'], do: ['report-metal'], to: 'next' }],
      },
      next: { lines: [['三枚了，只剩水和土。最難的兩境留在後面，先把耳朵和手腕養好。', 'Three down. Only Water and Earth remain, and they’re the hardest two. Rest your ears and your wrists first.']] },
    },
    ringing: {
      start: { lines: [['木、火、土、金都亮了。鋼坯進城，前線的劍總算有得換。', 'Wood, Fire, Earth and Metal are lit. Steel is coming in, and the front line can finally replace its swords.'], ['只剩水了。水門的瓦爾在等一雙靴子，料你手上應該差不多齊了，去問問。', 'Only Water is left. Val, at the Water Gate, is waiting on a pair of boots, and you should have most of the parts. Go and ask.']], choices: [ask, bye] },
      realms: { lines: realms },
    },
    'ringing-late': {
      start: { lines: [['木、火、金都亮了。鋼坯進城，前線的劍總算有得換。', 'Wood, Fire and Metal are lit. Steel is coming in, and the front line can finally replace its swords.'], ['剩下水和土。水門的瓦爾在等一雙靴子，料你手上應該差不多齊了，去問問。', 'Water and Earth are left. Val, at the Water Gate, is waiting on a pair of boots, and you should have most of the parts. Go and ask.']], choices: [ask, bye] },
      realms: { lines: realms },
    },
    'report-water': {
      start: {
        lines: [
          ['水紋亮了。今早的潮準時退的，三個星期來頭一回。', 'The Water mark is lit. This morning the tide went out on time, for the first time in three weeks.'],
          ['五紋未齊，禁絕通航……巡堤的守衛，接到的命令就只有這一行。', '“Until all five marks are lit, no passage.” That one line was all the orders the levee’s warden ever had.'],
          ['這句抄進紀錄。四千五百柯爾，拿好。瓦爾肯把滑索掛出去，這件事也算你的功勞。', 'That goes in the record. 4,500 Col. It’s yours. Val is running the cable again, and that’s your doing too.'],
        ],
        choices: [{ text: ['收下懸賞。', 'Take the bounty.'], do: ['report-water'], to: 'next' }],
      },
      next: { lines: [['五枚。……我當副指揮以來，頭一次寫「五境皆通」這四個字。', 'Five. …I’ve been deputy commander a long time, and I’ve never written “all five realms open” before.'], ['先去街口聽一聽。今天的早市，不會再少一拍了。', 'Go and stand in the street and listen. The market won’t skip its beat today.']] },
    },
    'report-water-late': {
      start: {
        lines: [
          ['水紋亮了。今早的潮準時退的，三個星期來頭一回。', 'The Water mark is lit. This morning the tide went out on time, for the first time in three weeks.'],
          ['五紋未齊，禁絕通航……巡堤的守衛，接到的命令就只有這一行。', '“Until all five marks are lit, no passage.” That one line was all the orders the levee’s warden ever had.'],
          ['這句抄進紀錄。四千五百柯爾，拿好。瓦爾肯把滑索掛出去，這件事也算你的功勞。', 'That goes in the record. 4,500 Col. It’s yours. Val is running the cable again, and that’s your doing too.'],
        ],
        choices: [{ text: ['收下懸賞。', 'Take the bounty.'], do: ['report-water'], to: 'next' }],
      },
      next: { lines: [['四枚了，只剩一枚土紋。先把靴子晾乾，人也一樣。', 'Four down. Only Earth is left. Dry your boots first, and yourself too.']] },
    },
    stilled: {
      start: {
        lines: [
          ['金、水、木、火、土，五枚都亮著。塔門的五道閂一夜之間全退了，再也沒有合上。', 'Metal, Water, Wood, Fire, Earth. All five are lit. The five bolts on the tower door drew back overnight and haven’t closed since.'],
          ['三十六個人到齊了。頭一批昨晚進了塔，在一百七十五公尺高的壁龕紮了營。', 'All thirty-six of us are here. The first group went in last night and pitched camp in an alcove 175 metres up.'],
          ['上去只有樓梯和三座橋。橋上的守衛清掉了還會再補上來，所以你也得自己殺過去。', 'There’s nothing but stairs and three bridges. The guards on them come back after they’re cleared, so you’ll have to fight your own way through.'],
        ],
        choices: [{ text: ['我這就上去。', 'I’m going up.'], do: ['accept-ascent'], to: 'go' }, { text: ['橋要怎麼過？', 'How do I cross the bridges?'], to: 'bridge' }, { text: ['我再準備一下。', 'I need a moment.'] }],
      },
      bridge: {
        lines: [
          ['踩下踏板，配重就往下掉。兩秒後一根鋼桿貼著橋面掃過來，桿子過了才算真正能走。', 'Step on the plate and a counterweight drops. Two seconds later a steel bar sweeps along the deck. Only after it has passed can you really cross.'],
          ['護欄邊有凹進去的壁龕，躲在裡面掃不到。把盾衛引到橋中間再踩，讓桿子替你開路。', 'There are alcoves along the railing where it can’t reach you. Draw the shieldguards to the middle first, then step on the plate and let the bar do the work.'],
        ],
        choices: [{ text: ['我這就上去。', 'I’m going up.'], do: ['accept-ascent'], to: 'go' }, bye],
      },
      go: { lines: [['從水門出發，瓦爾的滑索能送你到塔前最後一座航標。剩下那段踏冰過去。', 'Set out from the Water Gate. Val’s cable will take you to the last buoy, and you can cross the rest on ice.'], ['我走在你前面。營地見。', 'I’ll go on ahead. See you at the camp.']] },
    },
    // 沒跟他說一聲就自己爬上來的人。
    camped: {
      start: {
        lines: [['你一個人打上來的？……下次先說一聲，我好派人接應。', 'You fought your way up alone? …Tell me first next time, so I can send someone to meet you.'], ['先去把路石點亮，倒下了也只從這裡重來。然後拿著這個。', 'Light the waystone, so if you fall you only start again from here. Then take these.']],
        choices: [{ text: ['我拿著。', 'I’ll take them.'], do: ['wedges'], to: 'plan' }],
      },
      plan: wedging(null),
    },
    'light-waystone': {
      start: { lines: [['上來了。先別坐下，去把那塊路石點亮。點亮以後，倒下了也只從這裡重來。', 'You made it. Don’t sit down yet. Light that waystone first. Once it’s lit, if you fall you only start again from here.']] },
    },
    'take-wedges': {
      start: {
        lines: [
          ['路石亮了就好。喝口水，這裡打不到。', 'Good, the waystone is lit. Have some water. Nothing can reach us here.'],
          ['阿爾登連夜鍛的阻流銅楔，拿著。頂上那座圓廳，地板嵌著五條銅線，全接到頭目身上。', 'Choke wedges. Alden forged them overnight. There are five copper lines set into the floor of that hall at the top, and every one of them feeds the boss.'],
        ],
        choices: [{ text: ['我拿著。', 'I’ll take them.'], do: ['take-wedges', 'accept-summit'], to: 'plan' }],
      },
      plan: wedging('bridge'),
      bridge: grille,
    },
    encamped: {
      start: { lines: [['再往上就是第三座橋，過了橋一路到頂。準備好就說一聲。', 'The third bridge is next, and then it’s stairs all the way to the top. Tell me when you’re ready.']], choices: [{ text: ['走吧。', 'Let’s go.'], do: ['accept-summit'], to: 'bridge' }, bye] },
      bridge: grille,
    },
    'cross-bridge-3': {
      start: { lines: [['鐵閘那邊我們的人已經就位了。你踩下踏板，我們就開始數。', 'Our people are in place on the far side of the grille. Step on the plate and we’ll start the count.']], choices: [{ text: ['再說一次怎麼踩。', 'Tell me again how it works.'], to: 'bridge' }, ...resupply] },
      bridge: grille,
      ...council,
    },
    'open-hall': { start: { lines: [['橋通了，剩下的都是樓梯。大門在兩百七十公尺，等人到齊了再推。', 'The bridge is open. It’s only stairs from here. The doors are at 270 metres, and we push them once everyone is in place.']], choices: resupply }, ...council },
    'slay-azrael': { start: { lines: [['還站得起來就好。零陣亡，這句話還算數。', 'You’re still on your feet. That’s what matters. Zero casualties still stands.'], ['缺什麼先補齊，想清楚哪一下是怎麼挨的，再上去。', 'Restock, work out how each hit landed, and then go back up.']], choices: resupply }, ...council },
    'hear-market': {
      start: {
        lines: [
          ['三十六個人上去，三十六個人下來。零陣亡。', 'Thirty-six went up, and thirty-six came down. Zero casualties.'],
          ['第 44 層的門開了。攻略組歇兩天就走，你也去歇一歇。', 'The door to Floor 44 is open. The vanguard moves on in two days. Get some rest yourself.'],
          ['對了，榛婆找你。她從昨天敲鍋敲到現在，手都沒停過。', 'Oh, and Granny Hazel is looking for you. She’s been banging that pan since yesterday and hasn’t stopped.'],
        ],
      },
    },
    dawned: {
      start: { lines: [['沙盤上的五枚小旗，我一枚都沒收。留著，給後面上來的人看。', 'I haven’t taken down a single flag from the sand table. They stay, for whoever comes up after us.'], ['第 44 層見。還是那句話，先把退路算清。', 'See you on Floor 44. Same as always, know your way out first.']], choices: [ask, bye] },
      realms: { lines: realms },
    },
    done: {
      start: { lines: [['工圖拿到了就好。五境先後不拘，不過從軸木林開始比較穩。', 'Good, you have the blueprint. Any order works, but the Axle Woods are the steadiest start.'], ['裝備、結晶、退路，三樣缺一樣就先回來。', 'Gear, crystals, a way out. If you’re missing one, come back first.']], choices: [ask, bye] },
      realms: { lines: realms },
    },
  },
  val: {
    ringing: {
      start: {
        lines: [
          ['金紋亮了。庚鈞胸口那支噴射閥、凱爾薩斯的冷凝管芯，都在你手上吧。', 'The Metal mark is lit. So you have Geng Jun’s jet valve, and Kael’thas’s condenser core.'],
          ['那靴子就造得出來了。圖是我帶回來的，我等這雙靴子等了三個星期。', 'Then the boots can be made. I brought that drawing back. I’ve been waiting three weeks for them.'],
        ],
        choices: [{ text: ['這道堤我來過。', 'I’ll cross this levee.'], do: ['accept-water'], to: 'go' }, { text: ['塞壬提斯是什麼？', 'What is Serentis?'], to: 'lord' }, bye],
      },
      lord: {
        lines: [
          ['頭上一圈花冠，腿邊長著鰭，拿一把月戟。在水面上滑，比浪還快。', 'A crown of flowers, fins at the legs, a moon halberd. It skims the water faster than the waves do.'],
          ['五紋沒亮齊，誰過去都攔。我們那船，連盾都來不及舉起來。', 'Until all five marks are lit, it stops everyone. My boat never even got a shield up.'],
        ],
        choices: [{ text: ['這道堤我來過。', 'I’ll cross this levee.'], do: ['accept-water'], to: 'go' }, bye],
      },
      go: {
        lines: [
          ['硝石鹽要階硯臺挖的才行，塔爾貢身上那袋就是。沒有的話，旅團出發前存過一包，給你。冰釘兩枚，也是船上剩的。', 'It takes nitrate salt from the Earth realm. The bag Targon carried will do. If you don’t have it, the brigade put one aside, so take that. Two ice spikes as well, left over from the boat.'],
          ['還差冷晶粉六份。出金門往右，那片淺藍的花海裡，囚羽雛怪的籠子裡就是。', 'You still need six measures of cold-salt powder. Leave by the Metal Gate and turn right. The caged chicks in the pale blue meadow carry it.'],
          ['籠子一破，裡頭那顆會炸，別貼著。漁具鋪有賣冷銀小鈴，收著劍搖給牠聽，牠就靜了，粉也純。', 'When the cage breaks, the core inside bursts, so keep back. The tackle shop sells a cold-silver bell. Ring it with your sword sheathed and the chick settles, and the powder is purer.'],
        ],
      },
    },
    'win-powder': {
      start: { lines: [['冷晶粉六份，在淺藍花海。用小鈴穩住再取的，一份抵兩份。', 'Six measures of cold-salt powder, in the pale blue meadow. Powder from a settled chick counts double.'], ['靴子造好以前別下深水。真掉下去，往階梯游，拔不了劍就別想著打。', 'Stay out of deep water until the boots are done. If you do fall in, swim for the steps. You can’t draw a sword, so don’t think of fighting.']] },
    },
    'forge-boots': {
      start: { lines: [['料齊了就去製輪院。靴跟那一格備用的，叫阿爾登一定要焊死。', 'You have it all? Go to the Wheelwright Yard. Make sure Alden welds that reserve in the heel shut.']] },
    },
    'light-buoy-1': {
      start: {
        lines: [
          ['靴子穩嗎？腳抬起來，我看看閥。……行。', 'Boots steady? Lift your foot, let me see the valve. …Good.'],
          ['主倉一百五十秒。見底了靴跟還有四十五秒，那是給你回頭用的，不是給你往前用的。', 'The main chamber lasts 150 seconds. After that the heel gives you 45. That’s for turning back, not for going on.'],
          ['先點最近的那座。點亮以後腳下會升起石台，我就把絞盤的滑索掛過去。', 'Light the nearest one first. A stone footing rises when it’s lit, and then I can run the cable out to it.'],
        ],
        choices: [{ text: ['落水了怎麼辦？', 'What if I fall in?'], to: 'fall' }, { text: ['遠處的水刃是什麼？', 'What are those blades of water?'], to: 'probe' }, bye],
      },
      fall: { lines: [['三秒。捏碎一包冷鹽，腳下立刻凍回來。', 'You have three seconds. Crush a salt pack and the ice comes straight back.'], ['身上沒鹽就別掙扎，暗潮會把你推回來。會嗆幾口水，死不了。', 'With no salt, don’t fight it. The undertow will push you back. You’ll swallow some water, but you’ll live.']] },
      probe: { lines: [['塞壬提斯在試你。航標沒亮，水刃就不會停。看準了閃，或是舉劍擋。', 'Serentis is testing you. Until the buoys are lit they won’t stop. Watch and dodge, or block.']] },
    },
    'light-buoy-2': {
      start: { lines: [['一座亮了。暗潮弱了三成，站在岸上都感覺得到。', 'One is lit. The undertow is down by almost a third. I can feel it from here.'], ['滑索掛好了，在絞盤旁邊。不想走冰就搭過去。', 'The cable is up, by the winch. Take it if you’d rather not walk the ice.']] },
    },
    'light-buoy-3': {
      start: { lines: [['還剩一座。點亮它，塞壬提斯就不會再躲在遠處了。', 'One left. Light it and Serentis won’t keep its distance any more.'], ['先補好鹽，帶兩包在身上，再點。', 'Fill up first, carry two packs, and then light it.']] },
    },
    'slay-serentis': {
      start: {
        lines: [
          ['塞壬提斯滑得比浪還快，直著追，追不上。', 'Serentis skims faster than the waves. Chase it in a straight line and you’ll never catch it.'],
          ['繞著弧跑。踏出一道彎的粗冰，引它滑過來，尾鰭一歪就倒。', 'Run in a curve. Lay down an arc of rough ice and lure it across. One slip of the tail and it’s down.'],
          ['戟離手的時候，那團漩流飛到你身邊就急排，凍成柱子，躲在後面。', 'When it throws the halberd, wait until the whirlpool is beside you, then vent. Freeze it into a pillar and get behind it.'],
        ],
        choices: [{ text: ['月亮暗下來呢？', 'And when the moon goes dark?'], to: 'moon' }, bye],
      },
      moon: { lines: [['那一下會連冰帶人砸進海裡。離開紅圈。有把握的話，落下的一瞬舉劍。', 'That blow smashes the ice and you with it. Leave the red circle. If you’re sure of yourself, raise your sword the instant it lands.']] },
    },
    'read-wax': {
      start: {
        lines: [
          ['……靜了。三個星期，頭一次聽見潮水自己退。', '…It’s quiet. Three weeks, and this is the first time I’ve heard the tide go out by itself.'],
          ['浮樁裡抽出來的蠟紙？給我。', 'Wax slips from inside the buoys? Give them here.'],
          ['（瓦爾把三片蠟紙在膝上拼齊，手指停在最後一個字上。）「五紋未齊，禁絕通航，違者攔截。」', '(Val pieces the three slips together on one knee, and stops with a finger on the last word.) “Until all five marks are lit, no passage. Stop all who defy this.”'],
          ['……原來它守的是規矩。這是初代巡堤留給它的，三個月前五紋一起滅了，它就再也沒讓人過去。', '…So it was keeping a rule. The first levee wardens left it this. When all five marks went out three months ago, it never let anyone through again.'],
          ['害死我們的不是這張，是另一張。那筆帳我自己會查。', 'This isn’t the paper that killed us. That was another one. I’ll settle that account myself.'],
        ],
        choices: [{ text: ['記下刻文。', 'Copy the inscription.'], do: ['read-wax'], to: 'after' }],
      },
      after: { lines: [['去跟柯林說吧。滑索我會一直掛著，要去哪座浮樁，過來拉一下絞盤。', 'Go and tell Corin. I’ll keep the cable up. Whichever buoy you want, come and pull the winch.']] },
    },
    'report-water': {
      start: { lines: [['蠟紙我收著。柯林在街口等你的消息。', 'I’ll keep the slips. Corin is waiting for word at the head of the street.']] },
    },
    stilled: {
      start: { lines: [['水靜了。底下那七個，總算能聽見岸上的鐘。', 'The water’s still. The seven down there can hear the bells on shore at last.'], ['塔門開了，我守在這裡。滑索能送到最後一座航標，剩下那段靠你自己的靴子。', 'The tower is open, and I’ll hold this shore. The cable reaches the last buoy. After that it’s up to your boots.']] },
    },
    'hear-market': { start: { lines: [['塔頂亮的時候，我在這裡數了七下，城裡的鍋聲才往湖那邊去。', 'When the top of the tower lit up, I counted seven before the sound from the city could have crossed the lake.'], ['那七個人要是在，也會數的。', 'The seven would have counted too, if they were here.']] } },
    dawned: { start: { lines: [['盾我重新磨過了。邊上那兩道，留著。', 'I’ve reground the shield. I kept those two marks.'], ['湖面這麼靜，偶爾也該有人來釣魚。', 'With the lake this quiet, somebody ought to come and fish here now and then.']] } },
    any: {
      start: {
        lines: [
          ['站住。往前半步就是鏡堤深水，水中連劍柄都拔不出來。', 'Stop. Half a step more and it’s deep water. You can’t even draw a sword down there.'],
          ['沒穿上阿爾登造出來的踏潮靴，別像我們那船人一樣，把命丟在半道上。', 'Without the tide boots Alden makes, don’t throw your life away halfway across like the rest of my boat.'],
        ],
      },
    },
    'ask-val': {
      start: {
        lines: [
          ['站住。往前半步就是鏡堤深水，水中連劍柄都拔不出來。', 'Stop. Half a step more and it’s deep water. You can’t even draw a sword down there.'],
          ['……柯林叫你來的？八個人上船，回來的就我一個。', '…Corin sent you? Eight of us boarded. I’m the only one who came back.'],
        ],
        choices: [{ text: ['你盾上那兩道是什麼？', 'What are those two marks on your shield?'], to: 'shield' }, { text: ['打擾了。', 'Sorry to bother you.'] }],
      },
      shield: {
        view: 'back',
        lines: [
          ['盾心釘著兩道筆直的深槽，窄得像細劍的劍身。第二道往上偏了一些。', 'Two straight, deep grooves mark the centre of the shield, narrow as a rapier’s blade. The second slants a little upward.'],
          ['……眼神挺利。這兩道不是塞壬提斯那把月戟砍的。', '…Sharp eyes. Those aren’t from Serentis and that moon halberd.'],
          ['船裂前最後三秒，有人拿細劍從背後往我盾心連刺兩記。我一定得查清楚是誰幹的。', 'In the last three seconds before the boat split, someone behind me thrust a rapier into my shield twice. I have to find out who.'],
        ],
        choices: [{ text: ['我記住了。', 'I’ll remember that.'], do: ['ask-val'], to: 'go' }],
      },
      go: { lines: [['我帶回來半張工圖，交給阿爾登了。木門，製輪院。去吧。', 'I brought back half a blueprint and gave it to Alden. Wood Gate, Wheelwright Yard. Go.']] },
    },
    done: {
      start: { lines: [['工圖拿到了？別急著下水。水境排最後，靴子沒造好之前，我不會放你過這道堤。', 'You have the blueprint? Don’t rush into the water. Leave that realm for last. Until your boots are made, you’re not passing this levee.']] },
    },
  },
  alden: {
    'win-powder': {
      start: {
        lines: [
          ['踏潮靴？瓦爾帶回來的那半張圖，畫的就是它。閥和管芯你都有了，硝石跟冰釘也齊。', 'The tide boots? They’re what Val’s half of the drawing shows. You have the valve and the core, and the nitrate and spikes too.'],
          ['只缺冷晶粉。常規的六份，用小鈴穩住再取的三份就夠。摻了羽毛渣的不要，會堵閥。', 'Only the cold-salt powder is missing. Six ordinary measures, or three from settled chicks. No feather grit in it, or it’ll clog the valve.'],
        ],
        choices: [{ text: ['買校準微齒輪。', 'Buy calibration cogs.'], do: ['shop:alden'] }, bye],
      },
    },
    'forge-boots': {
      start: {
        lines: [['五樣都齊了，尺寸也對。這雙我替你開整晚的床子，工錢三千五百柯爾。', 'All five parts, all true to size. I’ll run the lathe all night for this pair. 3,500 Col for the work.']],
        choices: [{ text: ['交出材料和三千五百柯爾。', 'Hand over the materials and 3,500 Col.'], do: ['forge-boots'], to: 'worn' }, { text: ['買校準微齒輪。', 'Buy calibration cogs.'], do: ['shop:alden'] }, bye],
      },
      worn: {
        lines: [
          ['聽好了，這雙靴子裡沒有半分鬼神戲法：庚金的閥、鳴汽谷的冷芯、階硯臺的極寒硝石配冷晶蓄壓粉。', 'Listen. There isn’t a scrap of trickery in these boots. Geng Jun’s valve, the cold core from Steam Valley, nitrate from the Earth realm and pressed cold-salt powder.'],
          ['鹽化在水裡要吸熱，腳下的水就凍成一塊冰。沒有水它什麼也不是，在岸上別指望它。', 'Salt takes in heat as it dissolves, so the water under your foot freezes into a slab. Without water it does nothing. Don’t count on it ashore.'],
          ['主倉一百五十秒。靴跟裡我還特地焊死了一層應急微儲鹽夾層，主倉見底它自己接上。冰會窄，走得也慢，四十五秒，夠你回頭。', 'The main chamber lasts 150 seconds. I also welded an emergency salt layer into the heel. It takes over by itself. The ice is narrow and you’ll be slow, but 45 seconds is enough to turn back.'],
          ['露娜那裡有補充包，出海前帶兩包。去吧，別把我的靴子留在湖底。', 'Luna sells refill packs. Take two before you go out. Off with you, and don’t leave my boots at the bottom of the lake.'],
        ],
      },
    },
    stilled: {
      start: {
        lines: [['靴子回來了，人也回來了。閥座磨掉半根頭髮，正常。', 'The boots came back, and so did you. The valve seat has worn by half a hair. That’s normal.'], ['我師父常說，造東西要替它想好回頭的路。', 'My master used to say, when you build a thing, build its way home too.'], ['五條銅線開了門，原本鎖在五境的力氣也全流回塔頂。我鍛了幾枚阻流銅楔，已經叫人扛上去了，記得找柯林拿。', 'Those five copper lines opened the door, and everything the realms were holding back has flowed to the top of the tower. I forged some choke wedges and had them carried up. Get them from Corin.']],
        choices: [{ text: ['買校準微齒輪。', 'Buy calibration cogs.'], do: ['shop:alden'] }, bye],
      },
    },
    'hear-market': { start: { lines: [['楔子頂用吧？……頂用就好。', 'The wedges held? …Good. That’s all I wanted to know.'], ['我把工圖收進抽屜了。畫它的那些人，今晚可以好好睡一覺。', 'I’ve put the blueprint away in the drawer. The people who drew it can sleep well tonight.']] } },
    dawned: { start: { lines: [['城裡的輪子轉得順，沒人來找我，倒有點不習慣。', 'Every wheel in the city runs smoothly and nobody comes to see me. It takes some getting used to.']], choices: [{ text: ['買校準微齒輪。', 'Buy calibration cogs.'], do: ['shop:alden'] }, bye] } },
    oiled: {
      start: {
        lines: [
          ['油壺灌好了？那就去軸木林。林道上有三處供血的樹瘤，粗得像車轂，一明一滅地跳。', 'Flask filled? Then it’s the Axle Woods. Three feeding burls stand along the road, thick as wheel hubs and pulsing.'],
          ['根沒斷，祭壇那東西你砍多少它補多少。先斷根，再上祭壇。', 'While the roots hold, whatever stands at the altar heals faster than you can cut. Sever the roots first.'],
          ['走之前先幫我一件事。花海裡那些提線木傀是行會造的驗布機，軸心缺油才亂動。拿著這瓶紅絲潤軸桐油，收著劍走過去，替它上一滴。', 'One favour before you go. Those puppets in the meadow are guild machines for checking cloth. They only run wild because the spindles are dry. Take this silk oil, keep your sword sheathed, and give one a drop.'],
        ],
        choices: [{ text: ['交給我。', 'Leave it to me.'], do: ['accept-grove'], to: 'go' }, { text: ['我再準備一下。', 'I need a moment.'] }],
      },
      go: { lines: [['劍別出鞘。它看見刃光才會動手。', 'Keep the blade in its sheath. It only strikes when it sees steel.'], ['油不夠就去水街的染坊買，兩百五十柯爾一瓶。', 'If you need more oil, the dye shop on Tower Avenue sells it for 250 Col.']] },
    },
    'mend-puppet': {
      start: { lines: [['收著劍走近，等它不晃了再上油。被發現了就退遠一點，讓它忘了你。', 'Walk up with your sword sheathed and oil it when it steadies. If it notices you, back off until it forgets.'], ['修好的那隻記性不錯。你要是在那附近跟剪娘打起來，它會幫你收線。', 'The one you mend has a good memory. Fight the Shears nearby and it’ll reel in the thread for you.']] },
    },
    regrown: {
      start: { lines: [['聽見沒有？車床在轉。三個月了，院子裡總算又有木屑味。', 'Hear that? The lathes are turning. Three months, and the yard finally smells of sawdust again.'], ['那四支矛桿上有我師父的鋼印。替它撐著背的人裡面，有他一個。', 'My master’s stamp is on one of those shafts. He was one of the people holding up its back.']] },
    },
    'win-gears': {
      start: {
        lines: [
          ['要護目鏡？齒輪三枚、鏡片兩片，都在淺白花海那群星盤鹿身上。', 'Goggles? Three gears and two lenses. The astrolabe deer in the white meadow carry both.'],
          ['幼鹿見了人會站著報信，三聲叫完鹿神就到。要嘛快，要嘛別讓牠叫。', 'A fawn that spots you stands and calls. Let it finish and the stag comes. Be quick, or don’t let it call at all.'],
          ['也不必都用砍的。牠們只是走時不準。收著劍走過去，換一枚校準微齒輪就好。修好的會把舊齒輪留給你。', 'You don’t have to cut them all down. Their timing is off, that’s all. Sheathe your sword, walk up and fit a calibration cog. A mended one leaves you its old gear.'],
        ],
        choices: [{ text: ['買校準微齒輪。', 'Buy calibration cogs.'], do: ['shop:alden'] }, bye],
      },
    },
    'fit-goggles': {
      start: {
        lines: [['三枚齒輪、兩片鏡片，尺寸都對。工錢一千兩百柯爾，坐著等，一會兒就好。', 'Three gears, two lenses, all true to size. 1,200 Col for the work. Sit down, it won’t take long.']],
        choices: [{ text: ['交出材料和一千兩百柯爾。', 'Hand over the parts and 1,200 Col.'], do: ['fit-goggles'], to: 'worn' }, { text: ['買校準微齒輪。', 'Buy calibration cogs.'], do: ['shop:alden'] }, bye],
      },
      worn: {
        lines: [
          ['（他翻下左眼的雙片放大鏡，隔著四層鏡片跟你對看了三秒，替你擰緊半圈螺絲。）', '(He flips down his double loupe, stares at you through four lenses for three seconds, and tightens one screw half a turn.)'],
          ['指針走到底，谷裡就噴氣。灰再濃，管子和閥門都看得見。', 'When the needle runs out, the valley blows. However thick the ash, you’ll see the pipes and the valve.'],
          ['熱擋不住，那是瑪拉的活。斗篷要五束林下粉英、兩塊帆布，先備齊再去找她。', 'It won’t stop the heat. That’s Marla’s trade. The cloak takes five woodland blossoms and two canvases. Have them ready before you go.'],
        ],
      },
    },
    'win-joints': {
      start: {
        lines: [
          ['踏沙靴？底板有了，那片窯燒軸瓦。還缺四顆黃銅球關節，暖橙花海的獵犬身上就是。', 'Tread boots? You have the soles, that kiln-fired bearing. I still need four brass ball joints. The hounds in the orange meadow carry them.'],
          ['腳底越寬，沙吃得越淺。道理就這麼一句，拿尺量得出來。', 'The wider the sole, the less the sand can swallow. That’s the whole of it, and you can check it with a rule.'],
        ],
        choices: [{ text: ['買校準微齒輪。', 'Buy calibration cogs.'], do: ['shop:alden'] }, bye],
      },
    },
    'fit-treads': {
      start: {
        lines: [['軸瓦一片，球關節四顆，都合尺寸。工錢兩千兩百柯爾，今天就能穿走。', 'One bearing, four joints, all true to size. 2,200 Col, and you’ll walk out in them today.']],
        choices: [{ text: ['交出材料和兩千兩百柯爾。', 'Hand over the materials and 2,200 Col.'], do: ['fit-treads'], to: 'worn' }, { text: ['買校準微齒輪。', 'Buy calibration cogs.'], do: ['shop:alden'] }, bye],
      },
      worn: {
        lines: [
          ['踩踩看。底板寬，沙陷不下去，四顆關節帶著履片一節一節咬地。', 'Try them. The sole is broad, so you won’t sink, and the four joints let the treads bite one link at a time.'],
          ['就是重。跑起來比平常多費一成二的力氣，走路也響，別想摸到誰背後。', 'They’re heavy, mind. Running costs you twelve per cent more, and they clatter. You won’t be creeping up on anyone.'],
          ['採石場那幾座橋是我師父監造的，靠石料配重，一斤都不能差。塔爾貢背上的楔子，也是我們院裡打的。', 'My master oversaw those quarry bridges. They hang on counterweights, and they won’t forgive a single pound. The wedges in Targon’s back came out of this yard too.'],
        ],
      },
    },
    rekindled: {
      start: {
        lines: [['九枚楔子的號碼，跟院裡的底冊對得上。四號到九號那一欄，我師父寫的是「借它的背」。', 'The numbers on the nine wedges match our ledger. Beside four to nine, my master wrote “lent by its back”.'], ['石料通了，街上的牆這兩天就能補。', 'Now that stone is coming in, the walls on the street can be mended this week.']],
        choices: [{ text: ['買校準微齒輪。', 'Buy calibration cogs.'], do: ['shop:alden'] }, bye],
      },
    },
    windblown: {
      start: {
        lines: [['窯燒軸瓦帶回來了？好東西，磨都磨不動。收著，土境的靴子用得上。', 'You brought back a kiln-fired bearing? Good. You can’t even file it. Keep it for the boots you’ll need in the Earth realm.']],
        choices: [{ text: ['買校準微齒輪。', 'Buy calibration cogs.'], do: ['shop:alden'] }, bye],
      },
    },
    any: {
      start: {
        lines: [['別盯著我這身木屑看。五路貨材斷了三個月，院裡的車床跟著停了大半。', 'Don’t stare at the sawdust. The trade roads have been cut for three months, and most of my lathes stand idle.'], ['沒法用尺量出來的本事，上了湖面都撐不過三步。', 'Skill you can’t measure with a rule won’t last three steps on the lake.']],
      },
    },
    'take-blueprint': {
      start: {
        lines: [
          ['別盯著我這身木屑看。瓦爾帶回來的半張工圖，我已經拼好七成。', 'Don’t stare at the sawdust. I’ve pieced together seven tenths of the half blueprint Val brought back.'],
          ['五套破境裝都畫在上面，一境一套。每件我都會刻上防誤賣工印。', 'All five sets of gear are on it, one for each realm. I’ll stamp every piece so it can’t be sold by mistake.'],
          ['這只斷根鋸刃油壺也帶走。壺是空的，頭一回灌油找瑪拉，軸木林的根瘤就靠它切。', 'Take this root-severing oil flask too. It’s empty, so see Marla for the first fill. It’s what cuts the root knots in the Axle Woods.'],
        ],
        choices: [{ text: ['收下工圖和油壺。', 'Take the blueprint and flask.'], do: ['take-blueprint'], to: 'go' }, { text: ['我再準備一下。', 'I need a moment.'] }],
      },
      go: { lines: [['先去把第一道阻路障礙斬斷吧。', 'Go and cut down the first thing in your way.'], ['沒法用尺量出來的本事，上了湖面都撐不過三步。', 'Skill you can’t measure with a rule won’t last three steps on the lake.']] },
    },
    done: {
      start: {
        lines: [['工圖別弄濕。缺哪樣材料，圖上都標了尺寸。', 'Keep the blueprint dry. Every material you need is marked on it, with sizes.']],
        choices: [{ text: ['油壺怎麼用？', 'How do I use the flask?'], to: 'flask' }, bye],
      },
      flask: { lines: [['抹在刃上，一次管三分鐘。切根瘤、切藤蔓、切麻線，別拿去砍石頭。', 'Spread it on the blade. One coat lasts three minutes. Root knots, vines and thread, but not stone.'], ['空壺先去火街找瑪拉灌。', 'Take the empty flask to Marla on Forge Street first.']] },
    },
  },
  marla: {
    regrown: {
      start: {
        lines: [
          ['別抱怨火候不夠！鳴汽谷那座古窯總減壓閘沒人關，火街地熱管只剩三成氣壓。', 'Don’t complain about the heat! Nobody’s shut the main relief valve in Steam Valley, so Forge Street is down to a third of its pressure.'],
          ['想敲大馬士革疊鋼、衝上強化十階，先去把凱爾薩斯從天上打下來再說！', 'If you want folded steel and a plus-ten edge, go and knock Kael’thas out of the sky first!'],
        ],
        choices: [{ text: ['我去關。', 'I’ll shut it.'], do: ['accept-fire'], to: 'go' }, { text: ['補油。', 'Refill the flask.'], do: ['shop:marla'] }, bye],
      },
      go: {
        lines: [
          ['就這樣進谷，走不到一半人就熟了。蒼骨那片白瓷還在吧？那是最好的隔熱料，我替你打成斗篷。', 'Walk in like that and you’ll be cooked before you’re halfway. You still have Canggu’s porcelain plate? Nothing stops heat better. I’ll make you a cloak.'],
          ['不過谷裡每十二秒噴一回氣，得先看得見它什麼時候來。去淺白花海弄測壓齒輪，讓阿爾登給你配一副護目鏡。', 'But the valley blows every twelve seconds, and you need to see it coming. Get pressure gears from the white meadow and have Alden fit you with goggles.'],
        ],
      },
    },
    'pack-cloak': {
      start: {
        lines: [['斗篷的料：白瓷隔熱片一片、林下粉英五束、帆布兩塊。粉英在軸木林的花叢裡，帆布水街染坊有賣。', 'For the cloak: one porcelain plate, five woodland blossoms and two canvases. The blossoms grow in the Axle Woods. The dye shop sells the canvas.'], ['粉英搗成冷膏浸進帆布，才吃得住熱。少一束都不行。', 'I pound the blossoms into a cold paste and soak the canvas. That’s what takes the heat. Not one blossom less.']],
        choices: [{ text: ['補油。', 'Refill the flask.'], do: ['shop:marla'] }, bye],
      },
    },
    'forge-cloak': {
      start: {
        lines: [['料都齊了？白瓷給我。工錢一千八百柯爾，爐子今天就為你開。', 'Everything here? Give me the porcelain. 1,800 Col, and the furnace is yours today.']],
        choices: [{ text: ['交出材料和一千八百柯爾。', 'Hand over the materials and 1,800 Col.'], do: ['forge-cloak'], to: 'worn' }, bye],
      },
      worn: {
        lines: [
          ['披上。平常的熱浪傷不到你，噴氣和火牆還是會燙，只剩一成五。', 'Put it on. Plain heat can’t touch you. Steam and walls of fire still burn, but only fifteen parts in a hundred.'],
          ['谷裡有倒下來的磚墩，白灰一揚起來就躲到靠城的那一側。路邊那截分流管，順手劈了它，後面噴的氣會弱一些。', 'There are fallen brick piers in the valley. When the ash rises, get on the side facing the city. Cut the side pipe on your way and the blasts after that are weaker.'],
          ['去吧。閥關緊了，給我聽個響！', 'Go on. Shut that valve tight enough for me to hear it!'],
        ],
      },
    },
    'win-ambers': {
      start: {
        lines: [['洛安那小子說動你了？護腕的料：岩棉一捲、琥珀減震淬液三份。岩棉吃震，琥珀液卸力。', 'So Rowan talked you into it? For the bracers: one roll of rock wool and three measures of amber quench. The wool takes the shock, the amber bleeds it off.'], ['琥珀液在淺粉花海，藥罐蟲和督軍背上那幾支瓶子裡就是。', 'The amber is in the pink meadow, in the vials on the vialbugs and on the warlord’s back.']],
        choices: [{ text: ['補油。', 'Refill the flask.'], do: ['shop:marla'] }, bye],
      },
    },
    'forge-bracers': {
      start: {
        lines: [['岩棉、三份琥珀液，都在。連耳塞冑一起打，工錢兩千四百柯爾。', 'Rock wool and three measures of amber, all here. I’ll make the ear-guard with it. 2,400 Col.']],
        choices: [{ text: ['交出材料和兩千四百柯爾。', 'Hand over the materials and 2,400 Col.'], do: ['forge-bracers'], to: 'worn' }, bye],
      },
      worn: {
        lines: [
          ['扣緊。風口再怎麼響都暈不了你，庚鈞那股壓人的重勁也只剩一半。', 'Buckle it tight. The ringing on the ridge can’t stun you now, and Geng Jun’s crushing weight is down to half.'],
          ['去把那扇閘給我撞開。鋼坯下山的頭一爐，我打給你看！', 'Now go and knock that gate down. When the steel comes, you can watch me work the first batch!'],
        ],
      },
    },
    ringing: {
      start: {
        lines: [['疊鋼坯進城了！三個月沒聞過這味道。從今天起，我這裡一律打八折。', 'The folded steel is here! Three months since I smelled that. From today everything here is twenty per cent off.'], ['磨料也是鋼磨的，補油一樣算你便宜，一壺一百二十柯爾。', 'The grit in your flask is ground from steel too, so a refill is down to 120 Col.']],
        choices: [{ text: ['補油。', 'Refill the flask.'], do: ['shop:marla'] }, { text: ['有什麼武器保養的訣竅？', 'Any tips on caring for a weapon?'], to: 'care' }, bye],
      },
      care: { lines: [['武器不會背叛主人，除非你連上油和修刃的十分鐘都省！', 'A weapon never betrays its owner, unless you’re too cheap to spend ten minutes on oil and an edge!']] },
    },
    windblown: {
      start: {
        lines: [['聽見沒？整條街的風箱都在響！三個月沒燒過這麼旺的火了。', 'Hear that? Every bellows on the street is going! We haven’t had a fire like this in three months.'], ['把最後一口冷氣留給水門……那傢伙，比誰都懂火。', 'Leave the last cool breath for the Water Gate… That one understood fire better than any of us.']],
        choices: [{ text: ['補油。', 'Refill the flask.'], do: ['shop:marla'] }, { text: ['有什麼武器保養的訣竅？', 'Any tips on caring for a weapon?'], to: 'care' }, bye],
      },
      care: { lines: [['武器不會背叛主人，除非你連上油和修刃的十分鐘都省！', 'A weapon never betrays its owner, unless you’re too cheap to spend ten minutes on oil and an edge!']] },
    },
    oiled: {
      start: {
        lines: [['油用完了？補滿一壺一百五十柯爾，不用再帶剪片。', 'Out of oil? 150 Col fills the flask, and you don’t need more blades.']],
        choices: [{ text: ['補油。', 'Refill the flask.'], do: ['shop:marla'] }, { text: ['有什麼武器保養的訣竅？', 'Any tips on caring for a weapon?'], to: 'care' }, bye],
      },
      care: { lines: [['武器不會背叛主人，除非你連上油和修刃的十分鐘都省！', 'A weapon never betrays its owner, unless you’re too cheap to spend ten minutes on oil and an edge!']] },
    },
    done: {
      start: {
        lines: [
          ['空壺帶來了？阿爾登的手藝，壺底那圈鋸齒一摸就知道。', 'You brought the empty flask? That ring of teeth is Alden’s work. I’d know it anywhere.'],
          ['頭一壺得用紅綢剪娘的剪片磨成料。兩片剪片、一份桐油，再加三百柯爾。', 'The first fill needs blades from a Crimson Shears, ground to grit. Two blades, one measure of tung oil and 300 Col.'],
          ['那傢伙守在淺紫花海深處，兩條血。雙剪舉過頭頂就快躲，別拿劍去擋。', 'It guards the far side of the lilac meadow and has two bars of HP. When both shears go overhead, get out of the way. Don’t block.'],
        ],
        choices: [{ text: ['我去取來。', 'I’ll get them.'], do: ['accept-oil'], to: 'go' }, { text: ['有什麼武器保養的訣竅？', 'Any tips on caring for a weapon?'], to: 'care' }, bye],
      },
      care: { lines: [['武器不會背叛主人，除非你連上油和修刃的十分鐘都省！', 'A weapon never betrays its owner, unless you’re too cheap to spend ten minutes on oil and an edge!']] },
      go: {
        lines: [
          ['腳下有紅線就別硬衝，被纏住的時候吃那一剪，半條命就沒了。', 'Don’t charge through red thread. Take that cut while you’re tangled and half your life is gone.'],
          ['劍技放完那一下動不了，要挑對面收招的時候放。去吧。', 'You can’t move after a sword skill, so use one while the other side is recovering. Off you go.'],
        ],
      },
    },
    'cut-shears': {
      start: {
        lines: [['剪片兩片，桐油一份。淺紫花海在城牆東角外頭。出木門往左，沿著城牆走就到。', 'Two blades and one tung oil. The lilac meadow is outside the eastern corner. Leave by the Wood Gate, turn left and follow the wall.']],
        choices: [{ text: ['剪娘怎麼打？', 'How do I fight it?'], to: 'fight' }, bye],
      },
      fight: { lines: [['看準刀落下來那一瞬舉劍，整個架式都會被你盪開。', 'Raise your sword the instant the blow lands and you’ll knock its whole stance open.'], ['挨急了會丟下替身抽身後退，地上紅圈一亮就走遠點。', 'Pressed hard, it slips away and leaves a decoy. When the red circle lights up, get clear.']] },
    },
    'fill-flask': {
      start: {
        lines: [['剪片帶回來了？拿來我看……刃口還熱著。行，三百柯爾，當場灌。', 'Got the blades? Let me see… The edge is still warm. Fine. 300 Col and I’ll fill it right now.']],
        choices: [{ text: ['交出材料和三百柯爾。', 'Hand over the materials and 300 Col.'], do: ['fill-flask'], to: 'filled' }, bye],
      },
      filled: {
        lines: [
          ['好了。抹在刃上，一次管三分鐘。用完回來補，一百五十柯爾。', 'Done. One coat on the blade lasts three minutes. Come back for a refill at 150 Col.'],
          ['軸木林的根瘤就等著你切。活著回來，劍才輪得到我修。', 'The root knots in the Axle Woods are waiting. Come back alive, or I’ll have no sword to mend.'],
        ],
      },
    },
    any: {
      start: {
        lines: [['別抱怨火候不夠！鳴汽谷那座古窯總減壓閘沒人關，火街地熱管只剩三成氣壓。', 'Don’t complain about the heat! Nobody’s shut the main relief valve in Steam Valley, so Forge Street is down to a third of its pressure.']],
        choices: [
          { text: ['有什麼武器保養的訣竅？', 'Any tips on caring for a weapon?'], to: 'care' },
          { text: ['軸木林要準備什麼？', 'What do I need for the Axle Woods?'], to: 'oil' },
          bye,
        ],
      },
      care: { lines: [['武器不會背叛主人，除非你連上油和修刃的十分鐘都省！', 'A weapon never betrays its owner, unless you’re too cheap to spend ten minutes on oil and an edge!']] },
      oil: { lines: [['斷根鋸刃油壺。桐油混精鋼磨料，專門對付根瘤和藤蔓。', 'A root-severing oil flask. Tung oil and steel grit, made for root knots and vines.'], ['空壺找阿爾登拿。紅綢剪娘的剪片兩片、桐油一份、三百柯爾，我就給你灌頭一壺。', 'Get the empty flask from Alden. Two blades from a Red-Silk Seamstress, one measure of tung oil and 300 Col, and I’ll fill it for the first time.']] },
    },
  },
  luna: {
    any: {
      start: {
        lines: [['歡迎來到香藥鋪。結晶貴在保命，便宜的永遠只剩碑文。', 'Welcome to the herb shop. Crystals cost what a life costs. The only cheap thing is an epitaph.']],
        choices: [
          { text: ['看看貨架。', 'Let me see the shelf.'], do: ['shop:luna'] },
          { text: ['出城前該帶什麼？', 'What should I carry outside?'], to: 'pack' },
          { text: ['鳴汽谷那麼熱，有辦法嗎？', 'Is there anything for the heat in Steam Valley?'], to: 'heat' },
          { text: ['階硯臺的流沙，有辦法嗎？', 'Is there anything for the quicksand on Stair-Ink?'], to: 'sand' },
          { text: ['鳴鉚嶺那陣響聲，擋得住嗎？', 'Can anything block the ringing on Rivet Ridge?'], to: 'ringing' },
          { text: ['下水要帶什麼？', 'What do I need on the water?'], to: 'tide' },
          { text: ['那艘先遣船的事，你知道嗎？', 'Do you know about the advance ship?'], to: 'ship' },
          bye,
        ],
      },
      heat: { lines: [['高純度冷卻膏，抹上撐一百二十秒，擋掉七成五的熱。一千四百柯爾，不便宜。', 'Purified cooling salve. One coat lasts 120 seconds and blocks three quarters of the heat. It isn’t cheap, at 1,400 Col.'], ['長久之計還是請瑪拉打一件隔熱斗篷。冷卻膏是趕路用的。', 'For the long run, have Marla make you a heat cloak. The salve is for people in a hurry.']] },
      sand: { lines: [['綁腳寬木屐板，一千兩百柯爾，撐一百二十秒。綁上以後沙陷不住腳，滾也滾得開，就是走得慢一成。', 'Wooden pattens, 1,200 Col, good for 120 seconds. Strap them on and the sand can’t hold you, and you can roll again. You’ll walk a tenth slower.'], ['它擋不住塔爾貢把沙往回扯的那股力。要跟牠打，還是請阿爾登做雙踏沙靴。', 'They won’t help when Targon drags the sand toward it. For that fight, have Alden make you the tread boots.']] },
      ringing: { lines: [['重鉛蜂蠟耳栓，一對一千三百柯爾，撐一百二十秒。礦晶每十五秒響一次，響之前塞好就不會暈。', 'Lead-wax earplugs, 1,300 Col a pair, good for 120 seconds. The crystals ring every fifteen seconds. Have them in beforehand and you won’t be stunned.'], ['常要上山的話，請瑪拉打副抗震護腕比較划算，連耳塞冑一起。', 'If you go up there often, a pair of damped bracers from Marla is the better buy. The ear-guard comes with it.']] },
      tide: { lines: [['瞬冷鹽晶補充包，六百五十柯爾，給踏潮靴用的。走著也能換，要一點二秒。掉進水裡三秒內捏碎，腳下會立刻凍起來。', 'Cold-salt refill packs, 650 Col, for the tide boots. You can change one while walking, in 1.2 seconds. Crush one within three seconds of falling in and the water freezes under you.'], ['還沒有靴子，就用一次性的踏冰綁帶，一千八百柯爾，只撐六十秒。請別走遠。', 'If you don’t have the boots, there are single-use ice straps at 1,800 Col. They last sixty seconds, so please don’t go far.']] },
      pack: { lines: [['常規探路帶緩回紅水就夠。要進淺粉花海或打首領，請務必備齊瞬效結晶。', 'Slow red potions are enough for scouting. For the pink meadow or a boss, please carry instant crystals.'], ['寧可多背三顆用不上的，也不要在野外少那一秒。', 'Better three you never use than one second too few.']] },
      ship: { lines: [['回來的那位叫瓦爾，傷口是我清理的。人還在水門，話不多。', 'The one who came back is Val. I treated the wounds. Val stays by the Water Gate and says little.']] },
    },
  },
  selena: {
    any: {
      start: {
        lines: [['歡迎來到星芒旅店。孤塔不會自己長腿跑掉，先睡個安穩覺，把貴重的東西鎖好再拚命。', 'Welcome to the Starbloom Inn. The tower won’t grow legs and leave. Sleep well and lock up your valuables before you risk your neck.']],
        choices: [
          { text: ['城裡最近怎麼樣？', 'How are things in the city?'], to: 'city' },
          { text: ['哪裡看得到孤塔？', 'Where can I see the tower?'], to: 'view' },
          bye,
        ],
      },
      city: { lines: [['五條貨路斷了三條，物價一天一個樣。早市的木笛也總是少一拍，聽著心慌。', 'Three of the five trade roads are cut and prices change daily. Even the market flute skips a beat every morning. It’s unsettling.']] },
      view: { lines: [['樓上朝東的拱窗正對著它。想看得更近，就去水門。柯林副指揮在望塔街口，路問他最清楚。', 'The east window upstairs faces it. For a closer look, go to the Water Gate. Deputy Corin is at the head of Tower Avenue and knows the way best.']] },
    },
  },
  dyer: {
    any: { start: { lines: [['貨台上晾著靛藍布，底下疊著素帆布，旁邊排著幾瓶紅絲潤軸桐油。', 'Indigo cloth hangs over the counter, with plain canvas stacked below and a few bottles of silk spindle oil beside it.']], choices: [{ text: ['看看有什麼。', 'See what’s for sale.'], do: ['shop:dyer'] }, bye] } },
  },
  tackle: {
    any: { start: { lines: [['攤台上橫著幾根釣竿和一捆捆細麻繩，竿架上掛著一排冷銀小鈴。手指一碰，聲音又薄又清。', 'Fishing rods and hanks of thin cord lie across the counter. A row of cold-silver bells hangs from the rack. Touch one and it gives a thin, clear note.']], choices: [{ text: ['看看有什麼。', 'See what’s for sale.'], do: ['shop:tackle'] }, bye] } },
  },
  spears: {
    any: {
      start: {
        lines: [
          ['四支斷矛插在祭壇後面。矛桿上打著四枚鋼印，分別是金、水、火、土四個行會的工號，旁邊刻著初代搶修隊隊員的姓氏。', 'Four broken spears stand behind the altar. Each shaft is stamped with a guild number, Metal, Water, Fire and Earth, beside the initials of the first repair team.'],
          ['停擺那一夜，巨木倒下，藤牆失控。蒼骨轉過身，用一身白瓷大鎧替撤退的工匠擋著。', 'On the night everything stopped, the great tree fell and the brambles ran wild. Canggu turned its back and shielded the retreating workers with its porcelain armour.'],
          ['矛不是用來刺它的。四個工匠把矛桿釘進它背後，當作支架，替它撐住脊梁。', 'The spears were never meant to wound it. Four workers drove them into its back as props, to hold up its spine.'],
        ],
        choices: [{ text: ['記下刻文。', 'Copy the inscription.'], do: ['read-spears'] }],
      },
    },
    regrown: { start: { lines: [['四支斷矛還立在那裡，矛桿上的鋼印磨得發亮。', 'The four broken spears still stand there, their stamps worn bright.']] } },
  },
  lid: {
    any: {
      start: {
        lines: [
          ['閥蓋內側燻得焦黑，上面是測溫鋼針刮出來的壓強紀錄，一行比一行急：三成、六成、九成，過載。', 'The inside of the lid is scorched black. Someone scratched pressure readings into it with a steel thermometer needle, each line more hurried than the last: three tenths, six tenths, nine tenths, overload.'],
          ['停擺那一夜，高壓蒸汽順著火管往火街衝。巡檢斷層的骨瓷測溫翼衛凱爾薩斯，把超載的餘熱全導進自己的骨瓷輕甲和雙翼。', 'On the night everything stopped, high-pressure steam ran down the fire pipes toward Forge Street. Kael’thas, the winged warden who read the fault’s temperature, drew all the excess heat into that bone-porcelain armour and those wings.'],
          ['面甲就是那時候熔掉的，熔成一片沒有眼睛的蒼白。', 'That was when the mask melted, into a pale blank without eyes.'],
          ['最後一行刻著：「若有人讀到此行，請替我把最後一口冷氣留給水門。」', 'The last line reads: “If anyone reads this, please save the last breath of cool air for the Water Gate.”'],
        ],
        choices: [{ text: ['記下刻文。', 'Copy the inscription.'], do: ['read-lid'] }],
      },
    },
    windblown: { start: { lines: [['閥蓋已經涼了，刻字還看得清楚。', 'The lid has gone cold. The scratched words are still clear.']] } },
  },
  claws: {
    any: {
      start: {
        lines: [
          ['半扇巨閘往外翻倒，內側朝著台地。八層疊鋼上深深陷著兩道爪痕，最深的地方足有半寸。', 'Half of the great gate has swung outward, its inner face to the terrace. Two sets of claw marks are sunk into the eight layers of folded steel, half an inch at the deepest.'],
          ['爪痕的方向是朝內的。有人從裡面死死拽著這扇門，不讓它開。', 'The marks run inward. Something inside was holding this gate shut with all its strength.'],
        ],
      },
    },
  },
  plate: {
    any: {
      start: {
        lines: [
          ['胸口熔爐的冷卻蓋落在台地上，還燙手。蓋面壓鑄著一塊燒變了形的金工銘牌。', 'The cooling lid from the furnace in its chest lies on the terrace, still hot. Cast into it is a goldsmith’s nameplate, warped by the heat.'],
          ['「鑄爐守衛・庚鈞｜額定壓強 1200｜過載期嚴禁開閘洩波，待五門復鳴再行停機。」', '“Furnace Warden Geng Jun | Rated pressure 1200 | Never open the gate while overloaded. Shut down only when all five gates sound again.”'],
          ['停擺那一夜以後，五門再也沒有一起響過。牠就這樣守著一爐停不下來的鋼漿，從裡面把閘門拽死。', 'After the night everything stopped, the five gates never sounded together again. So it stayed with a furnace it could not shut down, and held the gate from the inside.'],
        ],
        choices: [{ text: ['記下刻文。', 'Copy the inscription.'], do: ['read-plate'] }],
      },
    },
    ringing: { start: { lines: [['爐蓋已經涼了，銘牌上的字還認得出來。', 'The lid has gone cold. The words on the nameplate can still be read.']] } },
  },
  wedge1: {
    any: { start: { lines: [['半人高的青銅楔斜斜插在岩縫裡，楔身從中間裂開，頂端刻著「製輪院　#01」。', 'A bronze wedge half a man tall leans in the rock, split down the middle. Its head is stamped “Wheelwright Yard #01”.'], ['裂口裡卡著凝固的石粉。強震那一夜，它是頭一枚撐不住的。', 'Stone dust has set hard inside the crack. On the night of the great quake it was the first to give way.']] } },
  },
  wedge2: {
    any: { start: { lines: [['第二枚青銅楔，頂端刻著「製輪院　#02」。整枚往城的方向歪了過去，根部的岩石碎成一圈。', 'The second bronze wedge, stamped “Wheelwright Yard #02”. The whole thing has tilted toward the city, and the rock around its foot is shattered.'], ['旁邊有人用鑿子草草刻了一行字：「撐不住了。剩下的，牠說釘在牠背上。」', 'Beside it, someone has chiselled a hurried line: “It won’t hold. It says to drive the rest into its back.”']] } },
  },
  marks: {
    any: {
      start: {
        lines: [
          ['塔爾貢倒下的地方，六枚青銅楔歪歪斜斜地插在地上。頂端的編號接著採石場那三枚，從四號數到九號。', 'Where Targon fell, six bronze wedges stand crooked in the ground. Their numbers follow on from the three in the quarry, four through nine.'],
          ['停擺那一夜強震，斷層塌陷，整座主城往下沉。縛岩重刑官單膝壓住斷層，讓工匠用九枚減震楔把岩軀和地基鎖在一起。', 'On the night everything stopped, the quake opened the fault and the whole city began to sink. The executioner knelt on it with one knee, and let the workers lock its body to the foundations with nine damping wedges.'],
          ['戰鬥裡那陣尖銳的鐘鳴不是牠在怒吼，是楔子快要斷了。', 'That shrill ringing in the fight was never its rage. It was the wedges, about to break.'],
          ['每一枚楔子側面都刻著同一行小字：「城還在，你就不用一個人撐。」', 'Along the side of every wedge runs the same small line: “While the city stands, you needn’t hold it alone.”'],
        ],
        choices: [{ text: ['記下刻文。', 'Copy the inscription.'], do: ['read-marks'] }],
      },
    },
    rekindled: { start: { lines: [['六枚青銅楔靜靜躺在碎石間，編號還看得清楚。', 'The six bronze wedges lie quietly in the rubble, their numbers still clear.']] } },
  },
  gareth: {
    any: {
      start: {
        lines: [
          ['（銅尺啪地收回去。）五門守備隊，加雷斯。往前走到底是水門，四百五十公尺，一路都在城內。', '(A brass ruler snaps shut.) Gareth, Five Gates Watch. Straight ahead is the Water Gate, four hundred and fifty metres, all of it inside the city.'],
          ['出了城門那條磚線就不算安全區。把裝備扣緊再跨步。', 'Past the line of bricks at the gate you’re out of the safe zone. Buckle everything down before you step over it.'],
        ],
        choices: [{ text: ['五座城門外面是什麼？', 'What lies outside the five gates?'], to: 'gates' }, { text: ['你拿尺在量什麼？', 'What are you measuring?'], to: 'rule' }, bye],
      },
      gates: {
        lines: [
          ['金門通鳴鉚嶺，水門出去是鏡湖，木門走軸木林，火門是鳴汽谷，土門是階硯臺。', 'The Metal Gate leads to Rivet Ridge, the Water Gate to the Mirror Lake, the Wood Gate to the Axle Woods, the Fire Gate to Steam Valley and the Earth Gate to Stair-Ink Terrace.'],
          ['花海裡的機偶三個月前開始傷人。帶隻身手好的同伴，或者帶對修牠們的東西。', 'The automata in the meadows started hurting people three months ago. Take a partner who can fight, or take whatever mends them.'],
        ],
      },
      rule: {
        lines: [
          ['棚布。沿街的棚布不得高過窗框那條銅線，四十年前定的規矩。', 'Awnings. No awning on this street may rise above the copper line on the window frames. That rule is forty years old.'],
          ['過了線，從廣場就看不見孤塔還缺哪枚刻紋。城裡的人每天抬頭看的就是那個。', 'Past the line, nobody in the plaza can see which marks the tower is still missing. It’s what this city looks up at every morning.'],
        ],
      },
    },
    dawned: {
      start: {
        lines: [
          ['（他摘下羽毛帽，朝湖的方向站得筆直。）守了這麼多年，第五聲終於回來了。', '(He takes off his feathered hat and stands to attention, facing the lake.) All these years on the gates, and the fifth note is finally back.'],
          ['今天棚布全拉到最高，我一家都沒罰。', 'Every awning on the street is rolled to the top today. I haven’t fined a single one.'],
        ],
      },
    },
  },
  // ---- 孤塔 ----
  wren: {
    any: {
      start: {
        lines: [['上來這兒可比爬前四十二層累多了。', 'Getting up here is harder work than the first forty-two floors put together.'], ['先說好，頂樓那顆黑蛋和黑白蛋都砍不動，別傻傻往上面交大招。那十秒和十五秒是給你做事用的。', 'One thing first. You can’t cut the black egg or the black-and-white one, so don’t throw your best skill at them. Those ten and fifteen seconds are for getting work done.']],
        choices: [{ text: ['橋上的石像鬼怎麼對付？', 'What about the gargoyles on the bridge?'], to: 'wing' }, { text: ['這份情報多少錢？', 'How much for that?'], to: 'fee' }, bye],
      },
      wing: { lines: [['牠們繞著橋飛，平時砍不到。撲下來會在地上喘一口氣，那時候再打。', 'They circle the bridge out of reach. When one pounces it needs a moment on the ground. Hit it then.'], ['第二座橋有兩根桿子，高的那根專門打得到飛的。算準了，連劍都不用拔。', 'The second bridge has two bars, and the high one is just right for things that fly. Time it well and you won’t even need your sword.']] },
      fee: { lines: [['不收。在艾恩葛朗特，最貴的從來不是情報，是你以為免費的那份。', 'Nothing. In Aincrad the most expensive thing was never information. It’s the kind you think is free.'], ['所以活著下來，請我喝茶。', 'So come back alive and buy me a cup of tea.']] },
    },
  },
  barton: {
    any: {
      start: {
        lines: [['二隊的巴頓，頂上由我扛正面。瓦爾那面盾我背不動，不過我站得住。', 'Barton, second squad. I’m holding the front up there. I couldn’t carry Val’s shield, but I can stand my ground.'], ['我撐不久。血見底了我會自己退，那時候你叫一聲 Switch，換你頂三秒。', 'I won’t last forever. When I’m low I’ll fall back on my own. Call Switch then, and give me three seconds.']],
        choices: [{ text: ['交給我。', 'Count on me.'] }],
      },
    },
  },
  relic: {
    any: { start: { lines: [['一具穿著舊甲的骨架靠在橋頭，齊腰斷成兩截。斷口離橋面一公尺出頭，切得又平又直。', 'A skeleton in old armour lies against the bridgehead, cut in two at the waist. The cut is a little over a metre off the deck, flat and straight.'], ['另外半截滾在護欄的壁龕旁邊。那個人差一步就躲進去了。', 'The other half lies by the alcove in the railing. One more step and they would have made it.']] } },
  },
  aidbox: {
    any: { start: { lines: [['箱蓋上用粉筆寫著：「攻略組公用。照原價投幣，零頭免了。」', 'Chalked on the lid: “Vanguard supplies. Pay the usual price. Never mind the small change.”']], choices: [{ text: ['看看有什麼。', 'See what’s inside.'], do: ['shop:aidbox'] }, { text: ['用公用磨刀石修一下武器。', 'Use the shared whetstone on my weapon.'], do: ['life:patch'] }, bye] } },
  },
  chimes: {
    any: { start: { lines: [['噴泉旁立著一座木架，五根長短不一的銅管沒有人敲。架子邊上掛著一支音叉。', 'A wooden stand by the fountain holds five copper tubes of different lengths. Nobody is playing them. A tuning fork hangs from one side.'], ['旁邊釘著一塊木牌：「五門齊響之日，照順序敲完，音叉請帶走。」', 'A board is nailed beside it: “On the day all five gates sound, play them in order and take the fork.”']] } },
    stilled: { start: { lines: [['五根銅管擦得發亮。木牌上寫著：「照五門的順序敲完，音叉請帶走。」', 'The five copper tubes have been polished. The board reads: “Play the five gates in order and take the fork.”']], choices: [{ text: ['敲敲看。', 'Play them.'], do: ['chimes'] }, bye] } },
    dawned: { start: { lines: [['掛音叉的釘子空著。銅管隨時可以敲。', 'The nail where the fork hung is empty. The tubes are there for anyone to play.']], choices: [{ text: ['敲敲看。', 'Play them.'], do: ['chimes'] }, bye] } },
  },
  telescope: {
    any: { start: { view: 'scope', lines: [['孤塔立在湖心。塔門上方排著金、水、木、火、土五枚刻紋。', 'The tower stands in the lake. Above its door are five marks: Metal, Water, Wood, Fire and Earth.']] } },
    'see-five-marks': {
      start: {
        view: 'scope',
        lines: [
          ['孤塔立在湖心。塔門上方排著金、水、木、火、土五枚刻紋。', 'The tower stands in the lake. Above its door are five marks: Metal, Water, Wood, Fire and Earth.'],
          ['塔門緊閉。五境還沒有打通，刻紋只看得見漆色，一枚都沒有亮。', 'The door is shut. No realm is open yet. The marks show only their paint, and none is lit.'],
        ],
        choices: [{ text: ['記下來。', 'Note it down.'], do: ['see-five-marks'] }],
      },
    },
  },
  desk: {
    any: { start: { lines: [['桌上攤著拼到一半的工圖，旁邊壓著銅尺和一只空油壺。', 'A half-pieced blueprint lies open beside a brass rule and an empty oil flask.']] } },
    done: { start: { lines: [['桌上壓著銅尺和幾塊輪輻。', 'A brass rule and a few wheel spokes lie on the table.']] } },
  },
};
// 首領倒下那一刻刻紋就亮了，不必等到回報。望遠鏡裡看到的照實際亮了哪幾枚寫。
const names = { metal: ['金', 'Metal'], water: ['水', 'Water'], wood: ['木', 'Wood'], fire: ['火', 'Fire'], earth: ['土', 'Earth'] },
  listed = (ids) => [ids.map((k) => names[k][0]).join('、'), ids.map((k) => names[k][1]).join(', ').replace(/, (?=[^,]*$)/, ' and ')],
  tally = '零一兩三四五';
export function skyline(lit) {
  const on = Object.keys(names).filter((k) => lit.includes(k)),
    off = Object.keys(names).filter((k) => !lit.includes(k)),
    [a, b] = [listed(on), listed(off)];
  if (!on.length) return scenes.telescope.any;
  const line = !off.length
    ? ['塔門上方，金、水、木、火、土五枚刻紋全亮著。底下那扇門的門閂，一道都沒有合上。', 'Above the tower door all five marks are lit. Not one of the bolts below them is closed.']
    : [`塔門上方，${a[0]}${on.length > 1 ? tally[on.length] + '枚' : ''}刻紋亮著。${b[0]}${off.length > 1 ? tally[off.length] + '枚' : ''}還是暗的。`, `Above the tower door, ${a[1]} ${on.length > 1 ? 'are' : 'is'} lit. ${b[1]} ${off.length > 1 ? 'are' : 'is'} still dark.`];
  return { start: { view: 'scope', lines: [line] } };
}
// lit 是已經亮起的刻紋。土境可能比金境、水境晚走，同一句話要看誰先誰後。
export function sceneOf(id, stage, lit = []) {
  const own = scenes[id];
  if (!own) return null;
  const step = { ready: 'done', filled: 'fill-flask', rooted: 'report-corin', cooled: 'report-fire', raised: 'report-earth', struck: 'report-metal', crossed: 'report-water', climbed: 'take-wedges', sounded: 'hear-market' }[stage] ?? stage;
  if (id === 'telescope' && step !== 'see-five-marks') return skyline(lit);
  // 最後才走土境的人，回報的時候五枚已經到齊。
  if (own[step + '-last'] && lit.includes('metal') && lit.includes('water')) return own[step + '-last'];
  if (own[step + '-late'] && !lit.includes('earth')) return own[step + '-late'];
  // 走階硯鎮楔時，先走過金境或水境的人，城裡的話也接著那一境。
  // 會派下一趟差事的那幾段先跳過，一次只走一境。
  if (strata.includes(step) && !own[step]) {
    const spare = (s) => (s && !Object.values(s).some((n) => n.choices?.some((c) => c.do?.some((d) => d.startsWith('accept-')))) ? s : null);
    return (lit.includes('water') ? spare(own.stilled) : null) ?? (lit.includes('metal') ? spare(own.ringing) : null) ?? spare(own.windblown) ?? (id === 'rowan' ? own.any : null) ?? spare(own.regrown) ?? (id === 'marla' ? own.oiled : null) ?? spare(own.done) ?? own.any ?? own.new;
  }
  // 油壺灌好以後，瑪拉一律先問要不要補油。
  if (id === 'marla' && !own[step] && afterOil(step)) return own.oiled;
  // 塔門開了以後，沒有新話要說的人沿用五境打通時的那一段。打完守層戰才換成後面的。
  if (summit.indexOf(step) >= 3 || step === 'sounded') return own[step] ?? (step === 'dawned' ? null : own['hear-market']) ?? own.dawned ?? own.stilled ?? own.ringing ?? own.any ?? own.oiled;
  if ([...ascent, ...summit].includes(step) && !own[step]) return own.stilled ?? own.ringing ?? own.any ?? own.rekindled ?? own.oiled;
  if (tideway.includes(step) && !own[step] && (own.ringing ?? own.rekindled ?? own.windblown ?? own.regrown)) return own.ringing ?? own.rekindled ?? own.windblown ?? own.regrown;
  if (anvil.includes(step) && !own[step] && (own.rekindled ?? own.windblown ?? own.regrown)) return own.rekindled ?? own.windblown ?? own.regrown;
  // 走古窯的時候，沒有新話要說的人沿用軸木林打通以後的那一段。
  if (furnace.includes(step) && !own[step] && own.regrown) return own.regrown;
  return own[step] ?? (pastAct1(step) && id !== 'marla' ? own.done : null) ?? own.any ?? own.new;
}
export const everyScene = scenes;
// 看著鏡頭的方向，目標在畫面的哪一邊。零為正前方，順時針為正。
export const bearing = (from, to, yaw) => {
  const a = atan2(to.x - from.x, -(to.z - from.z)) + yaw;
  return atan2(sin(a), cos(a));
};
