// ai_assisted: true · human_reviewed: true
// Hand-crafted story-authentic routes for all 53 named outer-disc residents (disc/story.js FOLK).
// Every stop references real place.json / scene_*.json objects and includes a story `why`.
// Pure logic (zero Three.js, deterministic seeded PRNG); resolves against walkHeight/pushOut/treeBlocks.

import { buildRoute, createSeededRng, hashString, UNRIGGED_LOOKS } from './npc-walk.js';

export const UNRIGGED_NAMED_IDS = Object.freeze([
  'northpass', 'quenchyard', 'southgate', 'hunters',
  'gullcliff', 'vanguard', 'beaconhill', 'eastrim'
]);

/**
 * All 53 named outer-disc residents (exact 1:1 with disc/story.js FOLK).
 * - 8 unrigged entries: { stationary: true, reason: 'no_skeleton', lookTargets: [{ props, pick?, why, dwell }] }
 * - 45 rigged entries: { speed, loop, stops: [{ props?, special?, pick?, standOff?, dwell: [min, max], clip?, why }] }
 */
export const NAMED_ROUTES = Object.freeze({
  // ======================== 4 HERO SCENES ========================
  market: {
    name: '奧黛莉', role: '外港秤量官', look: 'matron', speed: 0.94, loop: true,
    stops: [
      { props: ['stall_cloth', 'basket_apple'], pick: 0, standOff: 1.4, dwell: [8, 12], clip: 'Talk', why: '替布匹與鮮果攤校對銅秤，確認沒有短斤少兩' },
      { props: ['salt_pile_small', 'box_carrot', 'crate_flat'], pick: 0, standOff: 1.3, dwell: [9, 14], clip: 'Idle', why: '近看鹽晶邊角是否尖銳，分辨有沒有泡過海水' },
      { props: ['stall_salt', 'barrel_side', 'crate_stack'], pick: 0, standOff: 1.4, dwell: [10, 15], clip: 'Talk', why: '抽檢收鹽商攤位的百克砝碼，提防底部偷鑿鉛洞' },
      { props: ['rope_coil', 'bollard', 'lamp_post'], pick: 0, standOff: 1.2, dwell: [7, 11], clip: 'Idle', why: '走到外港木樁邊查看今年已漫過白線的滿潮刻痕' },
      { special: 'home', dwell: [8, 12], clip: 'Idle', why: '回到秤量處整理當日驗章紀錄' }
    ]
  },
  plaza: {
    name: '小皮普', role: '噴泉邊的孩子', look: 'child', speed: 1.32, loop: true,
    stops: [
      { special: 'ring', center: [-400, -705], radius: 5.8, angle: 0.75, dwell: [4, 7], clip: 'Idle', why: '繞著噴泉圓環快步小跑，聽水聲從四條路傳回來' },
      { special: 'ring', center: [-400, -705], radius: 5.6, angle: 1.85, dwell: [8, 12], clip: 'Idle', why: '伏在噴泉池沿往水底張望，尋找那枚被咬過的一柯爾硬幣' },
      { props: ['notice_board', 'lamp_post'], pick: 0, standOff: 1.5, dwell: [5, 8], clip: 'Idle', why: '跑到圓環告示處瞄一眼懸索站是不是又掛了紅旗' },
      { props: ['cart_sacks', 'barrel', 'rail'], pick: 0, standOff: 1.3, dwell: [4, 6], clip: 'Wave', why: '聽見大人走近就溜到麻袋貨車旁繞開幾步再探頭' },
      { special: 'home', dwell: [5, 8], clip: 'Idle', why: '折回噴泉南側準備再繞一圈' }
    ]
  },
  saltworks: {
    name: '芙蕾雅', role: '白殼鹽場領班', look: 'crowd_f2', speed: 0.96, loop: false,
    stops: [
      { special: 'world', x: -351.2, y: 26.2, z: -1388.2, lookAt: [-347.4, -1396.6], dwell: [9, 13], clip: 'Idle', why: '站在木棧道西段俯瞰鹽池，絕不踏入空心的鹽池中央' },
      { special: 'world', x: -346.8, y: 26.2, z: -1386.0, lookAt: [-347.0, -1404.0], dwell: [10, 14], clip: 'Idle', why: '停在棧道中段遠望北側上階鹽池結晶厚度與瀑水槽' },
      { special: 'world', x: -342.2, y: 26.2, z: -1383.8, lookAt: [-335.0, -1394.0], dwell: [9, 13], clip: 'Talk', why: '沿池埂上方棧道走到轉角，向東階鹽工喊話催促第一響鐘前收完鹽耙' },
      { special: 'world', x: -338.8, y: 26.2, z: -1382.0, lookAt: [-333.0, -1381.0], dwell: [10, 14], clip: 'Idle', why: '在棧道東端檢查下階鹽工進度並傾聽遠處潮鐘動靜' }
    ]
  },
  cave: {
    name: '羅恩', role: '鹽晶窟掌燈人', look: 'elder', speed: 0.82, loop: true,
    stops: [
      { props: ['salt_lamp'], pick: 0, standOff: 1.3, dwell: [10, 15], clip: 'Idle', why: '察看近口鹽晶燈亮度變化，比潮鐘早半刻辨識漲退潮' },
      { props: ['lamp_post', 'jar_group'], pick: 0, standOff: 1.3, dwell: [8, 12], clip: 'Idle', why: '檢查窟道立燈油量並整理供燈陶罐' },
      { props: ['salt_lamp', 'bench'], pick: 1, standOff: 1.4, dwell: [11, 16], clip: 'Idle', why: '緩步走到另一盞晶柱鹽燈前傾聽窟頂大晶柱低鳴' },
      { props: ['stall_salt', 'cart_sacks', 'barrel'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Talk', why: '到補給攤邊向進出窟市的攻略組確認平安歸路' },
      { special: 'home', dwell: [8, 12], clip: 'Idle', why: '回到掌燈座前守望鹽窟主道' }
    ]
  },

  // ======================== 8 UNRIGGED NAMED RESIDENTS (NO SKELETON -> STATIONARY) ========================
  northpass: {
    name: '希格', role: '北隘哨長', look: 'gateguard', stationary: true, reason: 'no_skeleton',
    lookTargets: [
      { props: ['brazier'], pick: 0, dwell: 7, why: '留意每四小時添炭的北隘烽火盆火勢' },
      { props: ['s_northpass', 'banner_red'], pick: 0, dwell: 8, why: '仰望北隘瞭望塔與遠方迷宮塔頂烽火方向' },
      { props: ['crate', 'crate_stack'], pick: 0, dwell: 6, why: '清點北上攻略隊伍停靠報數的補給木箱' },
      { props: ['bench', 'barrel_water'], pick: 0, dwell: 6, why: '巡視隘口報到處確認出發人數' }
    ]
  },
  quenchyard: {
    name: '希爾德', role: '沉鐵匠舍的接手人', look: 'smith', stationary: true, reason: 'no_skeleton',
    lookTargets: [
      { props: ['barrel_water'], pick: 0, dwell: 9, why: '凝視從不結冰的淬火池與池中無人來取的劍胚' },
      { props: ['brazier', 'campfire'], pick: 0, dwell: 7, why: '回望冰冷的舊鍛爐，思索要不要升起硬木炭火' },
      { props: ['minecart', 'crate_stack'], pick: 0, dwell: 6, why: '查看礦車裡如鐘般作響的沉鐵胚料' },
      { props: ['stall_gear', 'notice_board'], pick: 0, dwell: 6, why: '打量前任匠人留下的工具架與字條' }
    ]
  },
  southgate: {
    name: '葛哈德', role: '南海門守備長', look: 'gateguard', stationary: true, reason: 'no_skeleton',
    lookTargets: [
      { props: ['s_seawall', 's_keep'], pick: 0, dwell: 8, why: '盯著鎖住出海口的南海門鐵閘與閘上無名石像' },
      { props: ['brazier'], pick: 0, dwell: 7, why: '確認城牆警戒火盆與九十秒落閘信號點' },
      { props: ['stall_gear', 'crate_stack'], pick: 0, dwell: 7, why: '檢視閘鏈工具架與守軍備料堆' },
      { props: ['barrel_water', 'lamp_post'], pick: 0, dwell: 6, why: '傾聽出海口比峽谷內更沉重的浪聲' }
    ]
  },
  hunters: {
    name: '薇拉', role: '獵人營隊長', look: 'ranger', stationary: true, reason: 'no_skeleton',
    lookTargets: [
      { props: ['drying_rack', 'stall_gear'], pick: 0, dwell: 8, why: '檢視鞣皮架上須鞣三遍的皮革與索翼鶚飛羽' },
      { props: ['campfire'], pick: 0, dwell: 7, why: '留意獵人營地中央火堆與歸隊同伴' },
      { props: ['s_huntlodge', 'tent'], pick: 0, dwell: 7, why: '巡視獵棚與風向，戒備突如其來的寂靜俯衝' },
      { props: ['log_stack', 'fence_wattle'], pick: 0, dwell: 6, why: '掃視營地木籬外圍警戒高空異動' }
    ]
  },
  gullcliff: {
    name: '碧雅', role: '海鳥崖觀察員', look: 'ranger', stationary: true, reason: 'no_skeleton',
    lookTargets: [
      { props: ['s_gullhide', 'gull'], pick: 0, dwell: 9, why: '觀察海鳥崖築巢群鳥，確認牠們是否提前四十五分鐘起飛' },
      { props: ['basket_fish', 'rope_coil'], pick: 0, dwell: 7, why: '檢視觀測棚旁的魚籃與崖壁繫繩' },
      { props: ['campfire', 'bench'], pick: 0, dwell: 6, why: '回望營火與隨身記時沙漏' },
      { props: ['lamp_post', 'crate'], pick: 0, dwell: 6, why: '注意海面風雲與崖緣安全線' }
    ]
  },
  vanguard: {
    name: '雷歐', role: '前進營書記官', look: 'knight', stationary: true, reason: 'no_skeleton',
    lookTargets: [
      { props: ['s_warpavilion', 'table_set'], pick: 0, dwell: 8, why: '緊盯 DKB 與 ALS 共用的戰術帳篷與地圖桌，免得兩邊吵起來' },
      { props: ['s_siegeram', 'stall_gear'], pick: 0, dwell: 7, why: '察看還缺一根車軸的攻城槌組裝進度' },
      { props: ['brazier', 'lamp_post'], pick: 0, dwell: 6, why: '巡視前哨中路火盆與兩會營帳交界' },
      { props: ['crate_stack', 'bench'], pick: 0, dwell: 6, why: '核對兩公會前線補給箱清冊' }
    ]
  },
  beaconhill: {
    name: '索菲', role: '烽火丘守望者', look: 'gateguard', stationary: true, reason: 'no_skeleton',
    lookTargets: [
      { props: ['s_beaconhill', 'brazier'], pick: 0, dwell: 9, why: '緊盯烽火台火籃，確認海霧裡依然保持乾燥可燃' },
      { props: ['stall_gear', 'log_stack'], pick: 0, dwell: 7, why: '檢查點火引柴與三分鐘傳訊沙漏' },
      { props: ['campfire', 'tent'], pick: 0, dwell: 6, why: '眺望北隘與東岸兩座對應烽火台方位' },
      { props: ['sack_wall', 'barrel_water'], pick: 0, dwell: 6, why: '確認備用水桶與警戒防線，絕不誤點火訊' }
    ]
  },
  eastrim: {
    name: '凱特琳', role: '東岸旗號手', look: 'ranger', stationary: true, reason: 'no_skeleton',
    lookTargets: [
      { props: ['standing_stone', 'stone_wall_broken'], pick: 0, dwell: 9, why: '站在崖邊俯瞰下方白殼階梯鹽場，準備隨時揮紅白旗號' },
      { props: ['notice_board', 'milestone'], pick: 0, dwell: 7, why: '核對低潮時段與撤離清點人數表' },
      { props: ['campfire', 'lamp_post'], pick: 0, dwell: 6, why: '留意東岸烽火備柴以應對三分鐘警報' },
      { props: ['tent', 'crate_stack'], pick: 0, dwell: 6, why: '清點旗號棚旁的備用紅白信號旗' }
    ]
  },

  // ======================== 41 NON-SCENE RIGGED NAMED RESIDENTS ========================
  whitefold: {
    name: '葛蕾塔', role: '白褶牧場主', look: 'matron', speed: 0.94, loop: true,
    stops: [
      { props: ['sheep'], pick: 0, standOff: 1.6, dwell: [9, 14], clip: 'Idle', why: '觀察羊群是否往石牆擠，比潮鐘更早預判漲潮' },
      { props: ['hay_stack'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '翻檢牧場草垛，拍去附在乾草上的海鹽霜' },
      { props: ['s_whitebarn', 'well', 'barrel_water'], pick: 0, standOff: 1.8, dwell: [8, 12], clip: 'Idle', why: '巡看牧棚與水槽，確認剪毛季前羊群健康' },
      { props: ['cart_sacks', 'wheelbarrow', 'bench'], pick: 0, standOff: 1.4, dwell: [9, 13], clip: 'Talk', why: '清點排到第八層商隊訂單的防潮羊毛袋' }
    ]
  },
  oatrow: {
    name: '漢諾', role: '燕麥丘老農', look: 'crowd_m1', speed: 0.90, loop: true,
    stops: [
      { props: ['sack_wall', 's_oatrick'], pick: 0, standOff: 1.6, dwell: [9, 14], clip: 'Idle', why: '檢查壓在麥垛上的舊漁網有沒有被海風吹鬆' },
      { props: ['cart_sacks', 'wheelbarrow'], pick: 0, standOff: 1.4, dwell: [8, 12], clip: 'Idle', why: '檢視今年因大風特別短的燕麥稈收成車' },
      { props: ['s_granary', 'well'], pick: 0, standOff: 1.8, dwell: [9, 13], clip: 'Idle', why: '繞到穀倉與井邊確認麥糧防潮狀況' },
      { props: ['bench', 'donkey', 'cart_empty'], pick: 0, standOff: 1.4, dwell: [8, 12], clip: 'Idle', why: '在田邊長椅歇腳趕走偷啄麥穗的海鳥' }
    ]
  },
  ebbchapel: {
    name: '阿洛伊斯', role: '退潮禮拜堂守燈人', look: 'elder', speed: 0.80, loop: true,
    stops: [
      { props: ['lamp_post', 'jar_group'], pick: 0, standOff: 1.3, dwell: [8, 12], clip: 'Idle', why: '檢視禮拜堂入口燈油，替沒回來的人把燈點穩' },
      { props: ['s_tidebasin', 'well'], pick: 0, standOff: 1.6, dwell: [9, 13], clip: 'Idle', why: '經過退潮水盆前聽候退潮時敲響的一聲孤鐘' },
      { props: ['gravestone'], pick: 0, standOff: 1.4, dwell: [10, 14], clip: 'Idle', why: '逐盞檢視石碑燈座，小心避開底下刻的名字不踩上去' },
      { props: ['gravestone'], pick: 1, standOff: 1.4, dwell: [14, 20], clip: 'Idle', why: '在刻著失蹤採鹽人名字的燈座前停久一點撥亮燈芯' },
      { special: 'home', dwell: [8, 12], clip: 'Idle', why: '回到禮拜堂門口守著退潮的路' }
    ]
  },
  charcoal: {
    name: '布魯諾', role: '燒炭人', look: 'crowd_m2', speed: 0.94, loop: true,
    stops: [
      { props: ['s_charcoalkiln'], pick: 0, standOff: 2.0, dwell: [10, 15], clip: 'Idle', why: '觀察一號土窯窯口煙色，冒白煙是水氣、冒青煙才算好' },
      { props: ['log_stack'], pick: 0, standOff: 1.6, dwell: [8, 12], clip: 'Idle', why: '挑選給克勞斯鍛造鹽浴回火用的硬木原材' },
      { props: ['s_charcoalkiln'], pick: 1, standOff: 2.0, dwell: [10, 15], clip: 'Idle', why: '巡檢二號土窯通風口，提醒自己急的火只會燒出灰' },
      { props: ['sack_pile', 'cart_empty'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '清點裝袋等著下山送往鍛造街的硬木炭' }
    ]
  },
  oldsluice: {
    name: '沃爾夫', role: '遺跡考察員', look: 'merchant', speed: 0.94, loop: true,
    stops: [
      { props: ['s_sluicegate', 's_oldsluice'], pick: 0, standOff: 2.0, dwell: [11, 16], clip: 'Idle', why: '端詳這座比港口更古老、齒輪卻奇異朝北咬合的水閘' },
      { props: ['ruin_arch', 'steel_pillar', 'rope_coil'], pick: 0, standOff: 1.5, dwell: [9, 13], clip: 'Idle', why: '對照齒輪卡死在十八公尺刻度的古潮線，不碰那支危險把手' },
      { props: ['chest', 'crate', 'barrel'], pick: 0, standOff: 1.4, dwell: [8, 12], clip: 'Idle', why: '翻看考察營地箱裡的齒輪拓片與測繪筆記' },
      { props: ['campfire', 'tent'], pick: 0, standOff: 1.6, dwell: [8, 12], clip: 'Talk', why: '回到營火帳篷旁整理當日遺址記錄' }
    ]
  },
  windrow: {
    name: '艾蜜莉', role: '風車坡磨坊主', look: 'crowd_f1', speed: 0.96, loop: true,
    stops: [
      { props: ['s_windrow', 'lamp_post'], pick: 0, standOff: 2.2, dwell: [9, 13], clip: 'Idle', why: '仰頭觀察沿坡風車轉速，估算今日漁船能否出海' },
      { props: ['sack_pile', 'sack_wall'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '檢驗剛磨出粉的麥袋，檢查磨盤紋路是否該重鑿' },
      { props: ['cart_sacks', 'wheelbarrow'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '核對裝上貨車待送港口的麵粉袋數' },
      { props: ['well', 'donkey', 'bench'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '在風葉影子掃過路面處低頭歇步看天色' }
    ]
  },
  bellstones: {
    name: '埃吉爾', role: '石陣守夜人', look: 'elder', speed: 0.80, loop: true,
    stops: [
      { props: ['standing_stone'], pick: 0, standOff: 1.5, dwell: [11, 16], clip: 'Idle', why: '把掌心貼在立石上感受冰冷石體傳來的海潮低震' },
      { props: ['s_bellstones', 'standing_stone'], pick: 1, standOff: 1.6, dwell: [12, 18], clip: 'Idle', why: '走到最矮卻共鳴最低的那塊石頭旁靜聽六十八赫茲尾音' },
      { props: ['notice_board', 'milestone', 'gravestone'], pick: 0, standOff: 1.4, dwell: [9, 13], clip: 'Idle', why: '把石陣提前四分鐘唱出的潮音記回觀測本' },
      { props: ['campfire', 'bench', 'jar_group'], pick: 0, standOff: 1.5, dwell: [9, 14], clip: 'Idle', why: '回火堆長椅旁準備聆聽石陣入夜後的哼唱' }
    ]
  },
  shepherd: {
    name: '老尤恩', role: '最高處的牧羊人', look: 'elder', speed: 0.78, loop: true,
    stops: [
      { props: ['campfire'], pick: 0, standOff: 1.6, dwell: [10, 15], clip: 'Idle', why: '照看高地上整夜不熄的指路爐火' },
      { props: ['sheep', 'goat'], pick: 0, standOff: 1.6, dwell: [10, 15], clip: 'Idle', why: '走向羊群傾聽能傳兩公里的羊鈴與腳下雲霧動靜' },
      { props: ['s_shepherdhut', 'bench'], pick: 0, standOff: 1.8, dwell: [9, 14], clip: 'Idle', why: '回小屋門前確認門不上鎖，讓迷路人隨時進來暖身' },
      { props: ['hay_stack', 'log_stack', 'donkey_plain'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '整理屋邊柴堆與給迷途小羊留的乾草' }
    ]
  },
  basaltpit: {
    name: '卡斯柏', role: '採石場工頭', look: 'crowd_m2', speed: 0.96, loop: true,
    stops: [
      { props: ['s_treadcrane'], pick: 0, standOff: 2.0, dwell: [10, 14], clip: 'Idle', why: '檢視要四個人齊步才能帶動的踏車吊機絞輪' },
      { props: ['s_basaltface', 'boulder_dark'], pick: 0, standOff: 1.8, dwell: [9, 13], clip: 'Idle', why: '察看自然裂成柱狀的玄武岩面，挑選海門防波堤石料' },
      { props: ['minecart', 'rail'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '查看載石礦車軌距與輪楔' },
      { props: ['winch', 'crate_stack', 'cart_empty'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '檢查絞盤與工具堆，數著已運往海門的三千根石柱' }
    ]
  },
  ropewalk: {
    name: '蘿莎', role: '製繩坊女工頭', look: 'crowd_f1', speed: 1.00, loop: true,
    stops: [
      { props: ['s_ropewalk', 'rope_coil'], pick: 0, standOff: 1.6, dwell: [9, 13], clip: 'Idle', why: '巡看兩百步製繩廊的麻芯絞線張力，容不得半點走神' },
      { props: ['rope_coil'], pick: 1, standOff: 1.4, dwell: [8, 12], clip: 'Idle', why: '量檢剛絞好的懸索麻芯捲，準備送去給瑪爾塔包鋼絲' },
      { props: ['s_tarhouse', 'kettle', 'barrel'], pick: 0, standOff: 1.6, dwell: [9, 14], clip: 'Idle', why: '進焦油鍋邊查看防腐松焦油火候與油桶餘量' },
      { props: ['bale', 'drying_rack', 'net_pile'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '檢視曬乾的麻捆與替風口磨坊雙層包邊的帆布' }
    ]
  },
  fenstilt: {
    name: '托爾本', role: '霧沼老船夫', look: 'fisher', speed: 0.90, loop: true,
    stops: [
      { props: ['cottage_plank', 'lamp_post'], pick: 0, standOff: 1.4, dwell: [10, 15], clip: 'Idle', why: '低頭檢視高腳屋門檻上一年比一年升高的潮位刻痕' },
      { props: ['basket_fish', 'fish_line'], pick: 0, standOff: 1.3, dwell: [9, 13], clip: 'Idle', why: '沿霧沼木棧巡看浸在水邊的漁簍與釣線' },
      { props: ['rope_coil', 'net_pile', 'barrel'], pick: 0, standOff: 1.3, dwell: [8, 12], clip: 'Idle', why: '盤理串門小舟的繫船纜繩與備用漁網' },
      { props: ['jetty_tall', 'pier_tall'], pick: 0, standOff: 1.3, dwell: [9, 14], clip: 'Wave', why: '走到高腳碼頭邊張望霧裡帶路的鴨群與新接的樁腳' }
    ]
  },
  reedhut: {
    name: '席爾維', role: '割蘆人', look: 'herbalist', speed: 0.94, loop: true,
    stops: [
      { props: ['drying_rack'], pick: 0, standOff: 1.5, dwell: [9, 14], clip: 'Idle', why: '翻曬開花前搶割回來的柔韌蘆葦束' },
      { props: ['hay_stack', 'basket'], pick: 0, standOff: 1.4, dwell: [9, 13], clip: 'Idle', why: '檢查能裝水的密編蘆葦籃與補屋頂用的蘆蓆' },
      { props: ['boat_row', 'fish_line'], pick: 0, standOff: 1.6, dwell: [8, 12], clip: 'Idle', why: '走到水邊檢查進蘆葦蕩割草的小划船' },
      { props: ['lamp_post', 's_reedhall', 'barrel'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '回小屋門前巡視屋簷是否需要再補一層新蘆葦' }
    ]
  },
  orchard: {
    name: '瑪蒂爾達', role: '鹽風果園主人', look: 'matron', speed: 0.92, loop: true,
    stops: [
      { props: ['s_appletree'], pick: 0, standOff: 1.6, dwell: [9, 14], clip: 'Idle', why: '察看果樹上帶著一絲海鹽味的蘋果熟度' },
      { props: ['basket_apple'], pick: 0, standOff: 1.4, dwell: [9, 13], clip: 'Idle', why: '檢查剛採下的蘋果籃，挑出等第一場霜後釀酒的果實' },
      { props: ['s_appletree_b'], pick: 0, standOff: 1.6, dwell: [9, 14], clip: 'Idle', why: '繞到擋風石牆背風角落，查看要借伊芙擺蜂箱的無鹽花地' },
      { props: ['lamp_post', 'sheep', 'bench'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '沿矮牆巡一圈擋風石砌有沒有鬆動' }
    ]
  },
  apiary: {
    name: '伊芙', role: '蜂箱坡養蜂人', look: 'herbalist', speed: 0.88, loop: true,
    stops: [
      { props: ['s_beewall', 'bee_skep'], pick: 0, standOff: 1.6, dwell: [10, 15], clip: 'Idle', why: '放輕腳步檢視面向東南的草編蜂箱，免得驚擾怕急的蜜蜂' },
      { props: ['jar_group'], pick: 0, standOff: 1.4, dwell: [9, 13], clip: 'Idle', why: '查驗深色石楠蜜陶罐封蠟，別讓人誤當成普通糖漿' },
      { props: ['s_honeyhouse', 'kettle', 'barrel'], pick: 0, standOff: 1.6, dwell: [9, 13], clip: 'Idle', why: '回蜜房外看顧過濾蜜脾的銅鍋與工具' },
      { props: ['bench', 'fence_wattle', 'lamp_post'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '停在石楠坡籬笆旁觀察鹽霧退了沒有、蜂群肯不肯出門' }
    ]
  },
  swbeacon: {
    name: '布蘭特', role: '西南岬守燈人', look: 'fisher', speed: 0.92, loop: true,
    stops: [
      { props: ['s_capelight', 'lamp_post'], pick: 0, standOff: 1.8, dwell: [10, 15], clip: 'Idle', why: '檢查西南岬小燈塔火口，望向東南大燈塔確認對成航道一線' },
      { props: ['drying_rack', 'net_pile'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '翻理岬角晾網並檢查防霧夜用的備油箱' },
      { props: ['crate_stack', 'log_stack'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '清點給霧夜敲鐘與點燈備用的油木箱' },
      { props: ['stone_wall', 'cottage_plank'], pick: 0, standOff: 1.6, dwell: [9, 14], clip: 'Idle', why: '靠海防石牆遠眺入海口來往船影' }
    ]
  },
  herring: {
    name: '英格博', role: '鯡魚灣的煙燻師傅', look: 'matron', speed: 0.95, loop: true,
    stops: [
      { props: ['drying_rack'], pick: 0, standOff: 1.5, dwell: [9, 14], clip: 'Idle', why: '閉著眼都數得出一百二十條的晾魚架，逐架點數今天又少幾條' },
      { props: ['fish_line'], pick: 0, standOff: 1.4, dwell: [9, 13], clip: 'Idle', why: '仔細檢查最靠海一排完好沒解開的麻繩結，懷疑到底是誰偷魚' },
      { props: ['barrel_salt'], pick: 0, standOff: 1.4, dwell: [8, 12], clip: 'Idle', why: '檢視醃魚粗鹽桶與煙燻屋必用的赤楊木燻料' },
      { props: ['fish_table', 'basket_fish', 'box_fish'], pick: 0, standOff: 1.5, dwell: [9, 13], clip: 'Talk', why: '回到剖魚案板與魚籃旁整理剛上岸的新鮮鯡魚' }
    ]
  },
  tidegraves: {
    name: '奧爾加', role: '潮亡者墓園看守', look: 'crowd_f2', speed: 0.86, loop: true,
    stops: [
      { props: ['gravestone'], pick: 0, standOff: 1.3, dwell: [10, 14], clip: 'Idle', why: '輕拭第一塊朝向石龕的墓碑，讓逝者記得漲潮該往哪跑' },
      { props: ['s_boatgrave'], pick: 0, standOff: 1.5, dwell: [9, 13], clip: 'Idle', why: '巡檢船塚旁的守夜油燈，替阿洛伊斯送來的燈油補滿' },
      { props: ['standing_stone', 'jar_group'], pick: 0, standOff: 1.4, dwell: [8, 12], clip: 'Idle', why: '在立石與油罐旁稍作停頓整理拭碑布' },
      { props: ['gravestone', 's_boatgrave'], pick: 1, standOff: 1.3, dwell: [15, 22], clip: 'Idle', why: '停在沒有名字的那塊墓碑前細細擦拭，陪無名者多待一會' },
      { props: ['bench', 'lamp_post'], pick: 0, standOff: 1.4, dwell: [8, 12], clip: 'Idle', why: '回墓園長椅旁靜看海風掠過碑林' }
    ]
  },
  rivetpost: {
    name: '迪特', role: '鉚釘哨所哨兵', look: 'spearman', speed: 1.00, loop: true,
    stops: [
      { props: ['s_rivetpost', 'sack_wall'], pick: 0, standOff: 1.7, dwell: [8, 12], clip: 'Idle', why: '巡檢 DKB 鐵板與 ALS 鉚釘接合處是否能擋住巨螯蝦' },
      { props: ['brazier'], pick: 0, standOff: 1.5, dwell: [7, 11], clip: 'Idle', why: '檢查哨所火盆與腳邊礫石，提防夜裡傳來的喀喀聲' },
      { props: ['tent', 'barrel', 'crate_stack'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '查看三天一班補給車的帳篷物資，盼著能寄出三封家書' },
      { props: ['stone_wall_broken', 'lamp_post'], pick: 0, standOff: 1.5, dwell: [9, 13], clip: 'Idle', why: '沿殘牆警戒哨線盯緊峽谷東側來路' }
    ]
  },
  selight: {
    name: '艾爾莎', role: '大燈塔鏡室管理人', look: 'crowd_f1', speed: 0.94, loop: true,
    stops: [
      { props: ['s_selight', 'lantern'], pick: 0, standOff: 2.2, dwell: [10, 15], clip: 'Idle', why: '巡檢大燈塔塔門與準備每日兩趟的兩百一十六階登梯工具' },
      { props: ['bell_post', 'well'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '檢查與西崖呼應的潮鐘柱與打水洗鏡用的清水井' },
      { props: ['crate', 'crate_stack'], pick: 0, standOff: 1.4, dwell: [9, 14], clip: 'Idle', why: '清點運來修補每年瘦一圈鹽晶透鏡的原料箱' },
      { props: ['stone_wall', 'bench'], pick: 0, standOff: 1.6, dwell: [9, 13], clip: 'Idle', why: '在岬角石牆邊確認燈束直照迷宮塔影的方向' }
    ]
  },
  pinevale: {
    name: '拉斯穆斯', role: '松林村長老', look: 'elder', speed: 0.80, loop: true,
    stops: [
      { props: ['notice_board', 'lamp_post'], pick: 0, standOff: 1.5, dwell: [9, 14], clip: 'Idle', why: '查看松林村告示牌與替出海遊子代收的家書' },
      { props: ['well'], pick: 0, standOff: 1.6, dwell: [9, 13], clip: 'Wave', why: '在村井邊向汲水村民問好，聊起不用一根鐵釘的木教堂' },
      { props: ['campfire', 'table_set'], pick: 0, standOff: 1.6, dwell: [10, 15], clip: 'Talk', why: '到村中火堆與木桌邊聞著松脂味與鄉親閒談' },
      { props: ['cart_sacks', 'stall_produce', 'log_stack'], pick: 0, standOff: 1.6, dwell: [8, 12], clip: 'Idle', why: '端詳做成船桅也做成搖籃的高地松木貨車' }
    ]
  },
  sawmill: {
    name: '尼爾斯', role: '鋸木場領班', look: 'crowd_m1', speed: 0.98, loop: true,
    stops: [
      { props: ['s_sawmill'], pick: 0, standOff: 2.0, dwell: [9, 13], clip: 'Idle', why: '聽水輪轉速判斷大鋸節奏，確認原木放得筆直' },
      { props: ['log_stack'], pick: 0, standOff: 1.6, dwell: [8, 12], clip: 'Idle', why: '清點順溪流漂抵鋸木場的新原木堆' },
      { props: ['cart_empty', 'wheelbarrow', 'crate_stack'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '檢查剛鋸成棧板的成材裝車區，留神腳下會滑的鋸屑' },
      { props: ['barrel_water', 'campfire'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '走到水桶火堆旁拍掉木屑歇息片刻' }
    ]
  },
  saltinn: {
    name: '貝緹娜', role: '鹽道驛站老闆娘', look: 'baker', speed: 0.96, loop: true,
    stops: [
      { props: ['s_coachinn', 'lamp_post'], pick: 0, standOff: 1.8, dwell: [8, 12], clip: 'Idle', why: '進驛站門廊照看偷偷加了一撮琥珀鹽的招牌濃湯' },
      { props: ['table_set'], pick: 0, standOff: 1.5, dwell: [9, 14], clip: 'Talk', why: '穿梭驛站露天餐桌招呼剛走完鹽道半程的旅人' },
      { props: ['donkey', 'cart_sacks', 'cart_empty'], pick: 0, standOff: 1.6, dwell: [8, 12], clip: 'Idle', why: '巡看樓下比打呼客人更安靜的歇腳運鹽驢群' },
      { props: ['notice_board', 'well', 'barrel'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '到驛站告示與井邊打水迎候往海門方向的商隊' }
    ]
  },
  terracefarm: {
    name: '約恩', role: '梯田農夫', look: 'crowd_m2', speed: 0.92, loop: true,
    stops: [
      { props: ['stone_wall', 'bale'], pick: 0, standOff: 1.5, dwell: [9, 14], clip: 'Idle', why: '巡看父子兩代砌出的二十一階石牆，留意別拔掉護牆縫的草' },
      { props: ['well'], pick: 0, standOff: 1.5, dwell: [9, 13], clip: 'Idle', why: '檢查從鋸木場那條溪分流過來的梯田引水道水勢' },
      { props: ['wheelbarrow', 'basket_apple'], pick: 0, standOff: 1.4, dwell: [8, 12], clip: 'Idle', why: '整理田埂推車與剛採收的蔬果籃' },
      { props: ['bench', 'lamp_post'], pick: 0, standOff: 1.4, dwell: [9, 13], clip: 'Idle', why: '停在石椅旁望向比梯田還高的山坡喘口氣' }
    ]
  },
  barrow: {
    name: '芬恩', role: '古塚丘的看火人', look: 'elder', speed: 0.78, loop: true,
    stops: [
      { props: ['campfire'], pick: 0, standOff: 1.6, dwell: [11, 16], clip: 'Idle', why: '添柴守護為第一批四十一位定居者燃起的夜火' },
      { props: ['s_barrowhall'], pick: 0, standOff: 2.0, dwell: [12, 18], clip: 'Idle', why: '停在一年只照得到一天日出的古塚石門前默數手牽手刻痕' },
      { props: ['standing_stone'], pick: 0, standOff: 1.6, dwell: [10, 14], clip: 'Idle', why: '沿草丘立石環慢步巡視整座峽谷視野' },
      { props: ['jar_group', 'gravestone', 'chest'], pick: 0, standOff: 1.5, dwell: [10, 15], clip: 'Idle', why: '檢視石門前盛裝麥穗的舊陶罐是否還乾淨' }
    ]
  },
  eastmill: {
    name: '古斯塔夫', role: '東風磨坊主', look: 'crowd_m1', speed: 0.92, loop: true,
    stops: [
      { props: ['s_eastmill'], pick: 0, standOff: 2.2, dwell: [10, 14], clip: 'Idle', why: '檢視磨坊軸承，嚴格分開磨麥與磨粗鹽兩組石磨' },
      { props: ['sack_pile', 'sack_wall'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '驗收準備供應半個東岸麵包坊的新鮮麵粉袋' },
      { props: ['cart_sacks', 'well'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '核對裝車鹽袋與磨坊儲水井' },
      { props: ['bench', 'scarecrow', 'lamp_post'], pick: 0, standOff: 1.5, dwell: [10, 15], clip: 'Idle', why: '趁東風轉弱時在門邊長椅小坐補覺' }
    ]
  },
  pineshrine: {
    name: '尤莉亞', role: '松影祠的打掃人', look: 'crowd_f2', speed: 0.88, loop: true,
    stops: [
      { props: ['s_pineshrine'], pick: 0, standOff: 1.8, dwell: [10, 15], clip: 'Idle', why: '清掃每年換新的松枝拱門下松針，靜聽西風起時的風鈴' },
      { props: ['standing_stone', 'boulder'], pick: 0, standOff: 1.5, dwell: [9, 13], clip: 'Idle', why: '細看立石上的青苔，小心拂去塵土絕不刮傷青苔' },
      { props: ['jar_group', 'well'], pick: 0, standOff: 1.4, dwell: [9, 14], clip: 'Idle', why: '替供著粗鹽的祠前陶罐與山井保持清淨' },
      { props: ['bench', 'campfire', 'cottage_plank'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '回長椅旁擱下掃帚傾聽林間西風' }
    ]
  },
  cliffwalk: {
    name: '馬克斯', role: '棧道檢查員', look: 'spearman', speed: 1.02, loop: true,
    stops: [
      { props: ['watchtower', 'banner_orange'], pick: 0, standOff: 1.7, dwell: [8, 12], clip: 'Idle', why: '守在斷崖棧道起點旗幟旁，沒檢完扣環繩結鞋底絕不放人往北' },
      { props: ['stall_gear', 'cart_empty'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Talk', why: '整理檢查台上的備用扣環與防滑麻繩' },
      { props: ['tent', 'campfire'], pick: 0, standOff: 1.6, dwell: [8, 12], clip: 'Idle', why: '回營帳提醒過客踩出嘎吱聲的木板才是安全的' },
      { props: ['sack_wall', 'bench', 'lamp_post'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '沿護牆往對面懸崖張望，切記別低頭往下看' }
    ]
  },
  saltmine: {
    name: '格蕾塔・霍爾姆', role: '鹽岩礦領班', look: 'crowd_f1', speed: 0.96, loop: true,
    stops: [
      { props: ['s_saltmine', 'saltstore'], pick: 0, standOff: 1.8, dwell: [9, 14], clip: 'Idle', why: '檢查礦口會自發微光的晶簇，叮囑礦工別亂敲發光那塊' },
      { props: ['minecart', 'rail'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '檢視直通礦坑的軌道與礦車插銷' },
      { props: ['salt_pile_big', 'sack_pile'], pick: 0, standOff: 1.6, dwell: [9, 13], clip: 'Idle', why: '核對剛運出的大型鹽岩堆與帶扁氣泡的白鹽晶' },
      { props: ['lamp_post', 'crate_stack', 'barrel'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '整理礦燈油料與出坑交班工具箱' }
    ]
  },
  lakewatch: {
    name: '約瑟夫', role: '迷宮湖觀測員', look: 'elder', speed: 0.80, loop: true,
    stops: [
      { props: ['s_lakewatch'], pick: 0, standOff: 1.8, dwell: [11, 16], clip: 'Idle', why: '望向無風也會起紋的迷宮湖面，測記閘塔提早九分十五秒的水位' },
      { props: ['table', 'chest'], pick: 0, standOff: 1.4, dwell: [10, 15], clip: 'Idle', why: '在觀測桌翻開已寫到第七冊的水位日誌補記數據' },
      { props: ['crate_stack', 'lamp_post'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '點驗湖岸水位測竿與夜班觀測燈' },
      { props: ['bench', 'campfire'], pick: 0, standOff: 1.5, dwell: [9, 14], clip: 'Idle', why: '在火堆旁歇腳，警戒閘塔裡愈來愈早甦醒的動靜' }
    ]
  },
  labferry: {
    name: '卡戎', role: '迷宮渡頭船夫', look: 'ferry', speed: 0.94, loop: true,
    stops: [
      { props: ['s_labferry', 'rope_coil'], pick: 0, standOff: 1.6, dwell: [9, 14], clip: 'Idle', why: '蹲檢渡頭木舟纜繩與船底不是石頭刮出來的深痕' },
      { props: ['banner_blue', 'lamp_post'], pick: 0, standOff: 1.5, dwell: [9, 13], clip: 'Wave', why: '站在渡頭藍旗下招攬只收去程錢、第二響鐘前末班的乘客' },
      { props: ['crate_stack', 'barrel'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '檢查每次限乘八人的渡船槳與壓艙桶' },
      { props: ['house_shingle', 'sack_wall'], pick: 0, standOff: 1.6, dwell: [8, 12], clip: 'Talk', why: '回渡頭屋前替歸來的人備好熱飲兌現回程請客承諾' }
    ]
  },
  eastfold: {
    name: '馬騰', role: '東崖牧場主', look: 'crowd_m2', speed: 0.96, loop: true,
    stops: [
      { props: ['sheep'], pick: 0, standOff: 1.6, dwell: [9, 13], clip: 'Idle', why: '安撫脾氣差但毛質最好的黑羊與東崖牧群' },
      { props: ['s_broch', 'house_long'], pick: 0, standOff: 2.0, dwell: [9, 13], clip: 'Idle', why: '巡看傳說防海盜用的圓石塔與挽馬棚' },
      { props: ['cart_empty', 'bale', 'wheelbarrow'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '檢修懸索停駛日就要靠挽馬出動的拖貨車與草捆' },
      { props: ['well', 'bench', 'campfire'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '回井邊替牲口添水、檢查營火暖意' }
    ]
  },
  tidegauge: {
    name: '維克托', role: '量潮站抄表員', look: 'elder', speed: 0.80, loop: true,
    stops: [
      { props: ['s_tidegauge'], pick: 0, standOff: 1.8, dwell: [11, 16], clip: 'Idle', why: '俯身讀寫去年多刻了三格的最老量潮站銅尺' },
      { props: ['table'], pick: 0, standOff: 1.4, dwell: [10, 15], clip: 'Idle', why: '在抄表桌與海因茨每日派人送來的對錶紀錄核對數字' },
      { props: ['stone_wall', 'lamp_post'], pick: 0, standOff: 1.5, dwell: [9, 13], clip: 'Idle', why: '巡看水面上給船看、水面下給自己看的分層木牌' },
      { props: ['bench', 'cottage_plank'], pick: 0, standOff: 1.5, dwell: [9, 14], clip: 'Idle', why: '坐回長椅翻檢三十年前師父抄下的舊冊' }
    ]
  },
  westlookout: {
    name: '漢斯', role: '西岸懸索塔操作員', look: 'porter', speed: 1.02, loop: true,
    stops: [
      { props: ['banner_teal', 'lamp_post'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '察看西岸懸索塔旗號與風向，紅旗一升誰的面子都不給' },
      { props: ['cart_sacks', 'crate'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '核量吊籠貨物重量，提醒超重的人自己去跟瑪爾塔說' },
      { props: ['table', 'table_set'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Talk', why: '在調度桌登記吊籠經過峽谷中央晃動時的主索張力' },
      { props: ['stone_wall', 'donkey', 'jar_group'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '巡視塔基石牆與等候過峽的運貨驢隊' }
    ]
  },
  southfarm: {
    name: '安妮卡', role: '南崖農莊主', look: 'crowd_f1', speed: 0.94, loop: true,
    stops: [
      { props: ['s_clifffarm', 'hay_stack'], pick: 0, standOff: 1.8, dwell: [9, 13], clip: 'Idle', why: '巡看種在背風牆後、連冬天都能收成的甘藍圃' },
      { props: ['wheelbarrow', 'cart_sacks'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '檢查農車並盯緊嘴饞想偷吃甘藍的羊群' },
      { props: ['well'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '在農莊水井旁提水灌溉背風菜畦' },
      { props: ['log_stack', 'cart_empty', 'lamp_post'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '清點柴堆與準備下崖送市集的菜車' }
    ]
  },
  cloudfarm: {
    name: '希爾妲', role: '雲腳農莊的收霧人', look: 'matron', speed: 0.92, loop: true,
    stops: [
      { props: ['s_cloudnets'], pick: 0, standOff: 1.8, dwell: [10, 15], clip: 'Idle', why: '去抖淨張在風裡的霧網，從最老實的雲井收兩桶水' },
      { props: ['barrel_water'], pick: 0, standOff: 1.4, dwell: [9, 13], clip: 'Idle', why: '量查大水桶裡今日清晨接滿的雲霧淡水' },
      { props: ['bucket', 'well'], pick: 0, standOff: 1.4, dwell: [8, 12], clip: 'Idle', why: '整理提水木桶並檢查最高農莊的蓄水井' },
      { props: ['bench', 'goat', 'hay_stack'], pick: 0, standOff: 1.5, dwell: [9, 14], clip: 'Idle', why: '在田埂旁向下觀望從腳底下升上來的天氣與雲層' }
    ]
  },
  driftcamp: {
    name: '約拿', role: '撿潮人', look: 'fisher', speed: 0.92, loop: true,
    stops: [
      { props: ['s_hullhouse'], pick: 0, standOff: 1.8, dwell: [9, 14], clip: 'Idle', why: '在翻過來當屋頂的舊船殼下擦拭那段磨亮的繩索' },
      { props: ['s_drifttotem'], pick: 0, standOff: 1.6, dwell: [10, 16], clip: 'Idle', why: '站在張張皆是撿來面孔的漂木圖騰柱前沉默片刻' },
      { props: ['net_pile', 'basket_fish'], pick: 0, standOff: 1.5, dwell: [9, 13], clip: 'Idle', why: '翻檢大海昨晚還回岸邊卻不言明主人的漁網與漁獲' },
      { props: ['tent', 'crate_stack', 'lamp_post'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '回營帳燈柱邊收好漂木雜貨，遠望北方禮拜堂方向' }
    ]
  },
  saltersrow: {
    name: '多蘿', role: '鹽工聚落的管事', look: 'crowd_f2', speed: 0.96, loop: true,
    stops: [
      { props: ['s_salterrow', 'sack_salt'], pick: 0, standOff: 1.6, dwell: [9, 13], clip: 'Idle', why: '巡數各戶門口堆的鹽包，一眼看穿今天哪家有沒有笑' },
      { props: ['barrel_salt', 'salt_pile_small'], pick: 0, standOff: 1.5, dwell: [9, 13], clip: 'Idle', why: '檢驗粗鹽邊角與牆角自然爬上去的白色鹽線' },
      { props: ['well', 'kettle'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '在聚落公井與灶鍋邊核對三十七戶的鹽錢帳目' },
      { props: ['lamp_post', 'crate', 'bucket'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '檢查孩子們用的短鹽耙與巷口燈火' }
    ]
  },
  rimfold: {
    name: '莉娜', role: '崖緣牧場的牧羊女', look: 'crowd_f1', speed: 0.98, loop: true,
    stops: [
      { props: ['sheep', 'goat'], pick: 0, standOff: 1.6, dwell: [10, 15], clip: 'Idle', why: '沿崖緣內側走走停停，面向羊群細聽每只羊鈴是否都在響' },
      { props: ['hay_stack'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '檢查草垛後方有沒有貪吃崖邊嫩草躲起來的小羊' },
      { props: ['wheelbarrow', 'barn'], pick: 0, standOff: 1.6, dwell: [8, 12], clip: 'Idle', why: '檢視牧場推車與羊舍，免得又有羊把頭卡進推車裡' },
      { props: ['bench', 'well', 'cart_sacks'], pick: 0, standOff: 1.5, dwell: [9, 14], clip: 'Idle', why: '停在內側安全處側耳分辨風裡傳來的低沉舊鈴聲' }
    ]
  },
  windgap: {
    name: '奧斯卡', role: '風口磨坊主', look: 'crowd_m1', speed: 0.96, loop: true,
    stops: [
      { props: ['s_windgap'], pick: 0, standOff: 2.2, dwell: [10, 14], clip: 'Idle', why: '檢查一年要換三次的新帆布與轉彎的風口怪風' },
      { props: ['sack_pile', 'sack_wall'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '靠近磨坊聽煞車木有沒有卡死或冒出焦味' },
      { props: ['cart_sacks', 'crate_stack'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '收拾拆下準備給前進營補帳篷的舊帆布與麥袋' },
      { props: ['donkey', 'well', 'lamp_post'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '到水井與運貨驢旁喘口氣，等製繩坊蘿莎送來新布' }
    ]
  },
  cragshrine: {
    name: '雅各', role: '懸崖小祠的修行者', look: 'elder', speed: 0.78, loop: true,
    stops: [
      { props: ['s_cragshrine'], pick: 0, standOff: 1.8, dwell: [11, 16], clip: 'Idle', why: '守在懸崖小祠前，默默記住每位出谷時回頭看一眼的臉' },
      { props: ['bell_post', 'lantern'], pick: 0, standOff: 1.5, dwell: [10, 15], clip: 'Idle', why: '輕扶會被整座峽谷放大回音的小銅鐘' },
      { props: ['standing_stone', 'milestone'], pick: 0, standOff: 1.5, dwell: [9, 13], clip: 'Idle', why: '巡看新換上的崖邊欄杆與盛著滿水映出峽谷的陶罐' },
      { props: ['bench', 'campfire'], pick: 0, standOff: 1.5, dwell: [9, 14], clip: 'Idle', why: '坐回火堆長椅靜候下一批走出峽谷的旅人' }
    ]
  },
  ambermine: {
    name: '多明尼克', role: '琥珀鹽坑的收鹽商', look: 'merchant', speed: 0.96, loop: true,
    stops: [
      { props: ['s_amberhead', 'boulder_dark'], pick: 0, standOff: 1.8, dwell: [10, 14], clip: 'Idle', why: '在琥珀鹽坑口對光審視克克抵銀的蜜色鹽晶與古老氣泡' },
      { props: ['minecart', 'rail'], pick: 0, standOff: 1.5, dwell: [9, 13], clip: 'Idle', why: '翻看剛拉出坑的礦車，挑留裡頭包著氣泡的珍稀鹽塊' },
      { props: ['chest', 'crate_stack', 'barrel'], pick: 0, standOff: 1.5, dwell: [9, 13], clip: 'Talk', why: '封箱盤點準備送往大燈塔鏡室的蜜鹽訂單' },
      { props: ['cart_empty', 'lamp_post', 'house_small'], pick: 0, standOff: 1.5, dwell: [8, 12], clip: 'Idle', why: '在裝貨點前叮囑搬運工過木橋絕不可三人並行' }
    ]
  }
});

/** Check straight segment between (ax, az) and (bx, bz) in 0.45m steps via isWalkable. */
export function isSegmentWalkable(ax, ay, az, bx, bz, r, isWalkable) {
  const dist = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(2, Math.ceil(dist / 0.45));
  let curY = ay;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = ax + (bx - ax) * t;
    const z = az + (bz - az) * t;
    const h = isWalkable(x, curY, z, r);
    if (h === null || h === false || !Number.isFinite(h)) return null;
    if (Math.abs(h - curY) > 0.50) return null;
    curY = h;
  }
  return curY;
}

/** Find a clean walkable standing spot adjacent to a target (tx, tz) within maxHomeDist of home. */
export function findStandingSpotNear(tx, tz, homeX, homeY, homeZ, standOff, maxHomeDist, r, isWalkable) {
  const baseAng = Math.atan2(homeX - tx, homeZ - tz);
  const radii = [standOff, standOff + 0.55, Math.max(0.85, standOff - 0.45), standOff + 1.15, standOff + 1.8];
  const angOffsets = [0, 0.5, -0.5, 1.05, -1.05, 1.65, -1.65, 2.3, -2.3, Math.PI];
  for (let ri = 0; ri < radii.length; ri++) {
    const rad = radii[ri];
    for (let ai = 0; ai < angOffsets.length; ai++) {
      const a = baseAng + angOffsets[ai];
      const x = tx + Math.sin(a) * rad;
      const z = tz + Math.cos(a) * rad;
      if (Math.hypot(x - homeX, z - homeZ) > maxHomeDist) continue;
      const h = isWalkable(x, homeY, z, r);
      if (h !== null && h !== false && Number.isFinite(h) && Math.abs(h - homeY) < 2.2) {
        return { x, y: h, z };
      }
    }
  }
  return null;
}

/** Try finding a 1-hop curved detour around an obstacle between two walkable points. */
function findDetourPoint(ax, ay, az, bx, bz, homeX, homeZ, maxHomeDist, r, isWalkable) {
  const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
  const dx = bx - ax, dz = bz - az;
  const len = Math.hypot(dx, dz) || 1;
  const px = -dz / len, pz = dx / len;
  for (const side of [1, -1]) {
    for (const off of [1.4, 2.4, 3.6, 5.0]) {
      const cx = mx + px * side * off;
      const cz = mz + pz * side * off;
      if (Math.hypot(cx - homeX, cz - homeZ) > maxHomeDist) continue;
      const midY = isSegmentWalkable(ax, ay, az, cx, cz, r, isWalkable);
      if (midY === null) continue;
      const endY = isSegmentWalkable(cx, midY, cz, bx, bz, r, isWalkable);
      if (endY !== null) return { x: cx, y: midY, z: cz };
    }
  }
  return null;
}

/**
 * Local 0.9m-grid BFS pathfinder around (homeX, homeZ) with line-of-sight string-pulling.
 * Connects two walkable spots cleanly around fences, walls, narrow timber docks, and crates.
 */
export function findLocalPath(ax, ay, az, bx, bz, homeX, homeY, homeZ, maxHomeDist, r, isWalkable) {
  const directY = isSegmentWalkable(ax, ay, az, bx, bz, r, isWalkable);
  if (directY !== null) return [{ x: bx, y: directY, z: bz }];
  const detour = findDetourPoint(ax, ay, az, bx, bz, homeX, homeZ, maxHomeDist, r, isWalkable);
  if (detour) {
    const endY = isSegmentWalkable(detour.x, detour.y, detour.z, bx, bz, r, isWalkable);
    if (endY !== null) return [detour, { x: bx, y: endY, z: bz }];
  }
  const CELL = 0.95;
  const HALF = 20; // 41x41 local grid (~19m radius)
  const W = HALF * 2 + 1;
  const toCell = (x, z) => [Math.round((x - homeX) / CELL) + HALF, Math.round((z - homeZ) / CELL) + HALF];
  const [sx, sz] = toCell(ax, az);
  const [gx, gz] = toCell(bx, bz);
  if (sx < 0 || sx >= W || sz < 0 || sz >= W || gx < 0 || gx >= W || gz < 0 || gz >= W) return null;

  const visited = new Uint8Array(W * W);
  const parent = new Int32Array(W * W).fill(-1);
  const ys = new Float32Array(W * W);
  const queue = new Int32Array(W * W);
  let qHead = 0, qTail = 0;
  const sIdx = sz * W + sx;
  visited[sIdx] = 1;
  ys[sIdx] = ay;
  queue[qTail++] = sIdx;

  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  let foundIdx = -1;
  const gIdx = gz * W + gx;

  while (qHead < qTail) {
    const cur = queue[qHead++];
    if (cur === gIdx) { foundIdx = cur; break; }
    const cx = cur % W, cz = (cur / W) | 0;
    const cy = ys[cur];
    const wx0 = homeX + (cx - HALF) * CELL, wz0 = homeZ + (cz - HALF) * CELL;
    if (Math.hypot(wx0 - bx, wz0 - bz) <= 1.25) {
      const finY = isSegmentWalkable(wx0, cy, wz0, bx, bz, r, isWalkable);
      if (finY !== null) { foundIdx = cur; break; }
    }
    for (let d = 0; d < 8; d++) {
      const nx = cx + dirs[d][0], nz = cz + dirs[d][1];
      if (nx < 0 || nx >= W || nz < 0 || nz >= W) continue;
      const nIdx = nz * W + nx;
      if (visited[nIdx]) continue;
      const wx = homeX + (nx - HALF) * CELL;
      const wz = homeZ + (nz - HALF) * CELL;
      if (Math.hypot(wx - homeX, wz - homeZ) > maxHomeDist) continue;
      const nh = isWalkable(wx, cy, wz, r);
      if (nh === null || nh === false || !Number.isFinite(nh) || Math.abs(nh - cy) > 0.50) continue;
      visited[nIdx] = 1;
      ys[nIdx] = nh;
      parent[nIdx] = cur;
      queue[qTail++] = nIdx;
    }
  }
  if (foundIdx < 0) return null;

  // Reconstruct cell path
  const raw = [];
  let cur = foundIdx;
  while (cur >= 0 && cur !== sIdx) {
    const cx = cur % W, cz = (cur / W) | 0;
    raw.push({ x: homeX + (cx - HALF) * CELL, y: ys[cur], z: homeZ + (cz - HALF) * CELL });
    cur = parent[cur];
  }
  raw.reverse();
  const lastRaw = raw.length ? raw[raw.length - 1] : { x: ax, y: ay, z: az };
  const endY = isSegmentWalkable(lastRaw.x, lastRaw.y, lastRaw.z, bx, bz, r, isWalkable);
  if (endY === null) return null;
  raw.push({ x: bx, y: endY, z: bz });

  // String-pull (greedy farthest visible point) so route stays smooth and minimal
  const pulled = [];
  let anchor = { x: ax, y: ay, z: az };
  let idx = 0;
  while (idx < raw.length) {
    let best = idx;
    for (let j = raw.length - 1; j > idx; j--) {
      if (isSegmentWalkable(anchor.x, anchor.y, anchor.z, raw[j].x, raw[j].z, r, isWalkable) !== null) {
        best = j;
        break;
      }
    }
    if (best === idx && isSegmentWalkable(anchor.x, anchor.y, anchor.z, raw[idx].x, raw[idx].z, r, isWalkable) === null) {
      return null;
    }
    pulled.push(raw[best]);
    anchor = raw[best];
    idx = best + 1;
  }
  return pulled;
}

/**
 * Resolve a hand-crafted NAMED_ROUTES entry into either:
 *  - { stationary: true, reason, lookTargets: [{ x, z, yaw, dwell, why }] } (for the 8 unrigged residents), OR
 *  - { stationary: false, route, waypoints, whyList } (for the 45 rigged residents, verified walkable <= 18m).
 *
 * `worldProps` is an array of { n, x, y, z } near the site (from place.json / scene_*.json).
 */
export function resolveNamedRoute(id, home, { worldProps = [], isWalkable = null, clips = null } = {}) {
  const spec = NAMED_ROUTES[id];
  if (!spec) return null;
  const hx = home.x, hy = home.y ?? home.y0 ?? 0, hz = home.z;
  const r = spec.look === 'child' ? 0.25 : spec.look === 'spearman' ? 0.44 : spec.look === 'porter' ? 0.42 : 0.35;
  const maxHomeDist = 17.8;
  const rng = createSeededRng(hashString(`named:${id}`));

  // Helper: find matching props within searchR sorted by distance from home (same elevation band)
  const findProps = (names, searchR = 24, usedSet = null) => {
    const set = new Set(names);
    const hits = [];
    for (let i = 0; i < worldProps.length; i++) {
      const p = worldProps[i];
      if (!set.has(p.n)) continue;
      const d = Math.hypot(p.x - hx, p.z - hz);
      if (d > searchR) continue;
      if (p.y !== undefined && Math.abs(p.y - hy) > 5.0) continue;
      hits.push({ ...p, d, idx: i });
    }
    hits.sort((a, b) => a.d - b.d);
    if (!usedSet) return hits;
    const unused = hits.filter((h) => !usedSet.has(h.idx));
    return unused.length ? unused : hits;
  };

  // 8 UNRIGGED NAMED RESIDENTS -> stationary + 2..4 real lookTargets
  if (spec.stationary || UNRIGGED_LOOKS.has(spec.look)) {
    const resolvedLooks = [];
    const used = new Set();
    const fallbackAngles = [0.2, 1.8, -1.4, 3.0];
    for (let i = 0; i < (spec.lookTargets || []).length; i++) {
      const lt = spec.lookTargets[i];
      const matches = findProps(lt.props || [], 42, used);
      const picked = matches[Math.min(lt.pick || 0, Math.max(0, matches.length - 1))];
      if (picked) {
        used.add(picked.idx);
        resolvedLooks.push({
          x: picked.x,
          z: picked.z,
          yaw: Math.atan2(picked.x - hx, picked.z - hz),
          dwell: lt.dwell ?? 7,
          dwellVar: 4,
          prop: picked.n,
          why: lt.why
        });
      } else {
        const a = (home.ry || 0) + fallbackAngles[i % fallbackAngles.length];
        resolvedLooks.push({
          yaw: a,
          dwell: lt.dwell ?? 7,
          dwellVar: 4,
          prop: 'landmark_dir',
          why: lt.why
        });
      }
    }
    return {
      id,
      name: spec.name,
      role: spec.role,
      look: spec.look,
      stationary: true,
      reason: spec.reason || 'no_skeleton',
      lookTargets: resolvedLooks,
      route: null
    };
  }

  // 45 RIGGED NAMED RESIDENTS -> resolve 3..6 stops against real props + walkability verification
  const rawStops = [];
  const usedProps = new Set();
  const check = isWalkable || ((x, y) => y);

  for (let i = 0; i < spec.stops.length; i++) {
    const st = spec.stops[i];
    const dMin = st.dwell?.[0] ?? 7;
    const dMax = st.dwell?.[1] ?? (dMin + 4);
    const clip = clips && st.clip && !clips[st.clip] ? 'Idle' : (st.clip || 'Idle');

    if (st.special === 'home') {
      const h = check(hx, hy, hz, r);
      const spot = h !== null && h !== false
        ? { x: hx, y: typeof h === 'number' ? h : hy, z: hz }
        : findStandingSpotNear(hx, hz, hx, hy, hz, 1.0, maxHomeDist, r, check);
      if (spot) {
        rawStops.push({ x: spot.x, y: spot.y, z: spot.z, dwell: dMin, dwellMax: dMax, look: home.ry ?? null, clip, why: st.why, prop: 'home' });
      }
      continue;
    }

    if (st.special === 'world') {
      if (Math.hypot(st.x - hx, st.z - hz) <= maxHomeDist) {
        const refY = Number.isFinite(st.y) ? st.y : hy;
        const h = check(st.x, refY, st.z, r);
        const spot = (h !== null && h !== false && Math.abs((typeof h === 'number' ? h : refY) - refY) < 1.6)
          ? { x: st.x, y: typeof h === 'number' ? h : refY, z: st.z }
          : findStandingSpotNear(st.x, st.z, hx, refY, hz, 0.8, maxHomeDist, r, check);
        if (spot) {
          rawStops.push({ x: spot.x, y: spot.y, z: spot.z, dwell: dMin, dwellMax: dMax, lookAt: st.lookAt || null, clip, why: st.why, prop: 'terrace_rim', explicitY: Number.isFinite(st.y) });
        }
      }
      continue;
    }

    if (st.special === 'ring') {
      const cx = st.center[0], cz = st.center[1];
      const tx = cx + Math.cos(st.angle) * st.radius;
      const tz = cz + Math.sin(st.angle) * st.radius;
      const spot = findStandingSpotNear(tx, tz, hx, hy, hz, 0.4, maxHomeDist, r, check)
        || findStandingSpotNear(tx, tz, hx, hy, hz, 1.1, maxHomeDist, r, check);
      if (spot) {
        rawStops.push({ x: spot.x, y: spot.y, z: spot.z, dwell: dMin, dwellMax: dMax, lookAt: [cx, cz], clip, why: st.why, prop: 'fountain_rim' });
      }
      continue;
    }

    // Real prop lookup within 18m of home (expand to 20m search because standing offset moves toward home)
    const matches = findProps(st.props || [], 20, usedProps);
    let chosen = null;
    const startIdx = Math.min(st.pick || 0, Math.max(0, matches.length - 1));
    for (let k = 0; k < matches.length; k++) {
      const cand = matches[(startIdx + k) % matches.length];
      // Avoid picking two stops practically on top of each other (< 2.2m apart)
      const spot = findStandingSpotNear(cand.x, cand.z, hx, hy, hz, st.standOff ?? 1.5, maxHomeDist, r, check);
      if (!spot) continue;
      const tooClose = rawStops.some((prev) => Math.hypot(prev.x - spot.x, prev.z - spot.z) < 2.0);
      if (tooClose && matches.length > 1 && k < matches.length - 1) continue;
      chosen = { cand, spot };
      break;
    }
    if (chosen) {
      usedProps.add(chosen.cand.idx);
      rawStops.push({
        x: chosen.spot.x,
        y: chosen.spot.y,
        z: chosen.spot.z,
        dwell: dMin,
        dwellMax: dMax,
        lookAt: [chosen.cand.x, chosen.cand.z],
        clip,
        why: st.why,
        prop: chosen.cand.n
      });
    }
  }

  // If fewer than 3 stops resolved from specific prop names (e.g. home placed slightly off-center),
  // anchor remaining stops to real nearby props at this site so EVERY rigged named NPC still has >= 3 real stops.
  if (rawStops.length < 3) {
    const anyNear = worldProps
      .map((p, idx) => ({ ...p, idx, d: Math.hypot(p.x - hx, p.z - hz) }))
      .filter((p) => p.d >= 2.2 && p.d <= 17.5 && (p.y === undefined || Math.abs(p.y - hy) < 4.5) && !usedProps.has(p.idx))
      .sort((a, b) => a.d - b.d);
    for (let i = 0; i < anyNear.length && rawStops.length < 3; i++) {
      const p = anyNear[i];
      const spot = findStandingSpotNear(p.x, p.z, hx, hy, hz, 1.5, maxHomeDist, r, check);
      if (!spot) continue;
      if (rawStops.some((prev) => Math.hypot(prev.x - spot.x, prev.z - spot.z) < 2.4)) continue;
      usedProps.add(p.idx);
      const fallbackWhy = spec.stops[rawStops.length % spec.stops.length]?.why || `巡看${spec.role}負責的物件`;
      rawStops.push({
        x: spot.x, y: spot.y, z: spot.z,
        dwell: 8, dwellMax: 12,
        lookAt: [p.x, p.z], clip: 'Idle', why: fallbackWhy, prop: p.n
      });
    }
  }

  // Also ensure home is reachable as an anchor if still < 3
  if (rawStops.length < 3) {
    const homeH = check(hx, hy, hz, r);
    const baseY = typeof homeH === 'number' ? homeH : hy;
    for (let k = 0; k < 12 && rawStops.length < 3; k++) {
      const ang = (home.ry || 0) + k * (Math.PI / 6) + rng() * 0.2;
      const dist = 3.5 + (k % 3) * 2.5;
      const tx = hx + Math.sin(ang) * dist;
      const tz = hz + Math.cos(ang) * dist;
      const h = check(tx, baseY, tz, r);
      if (h === null || h === false || Math.abs((typeof h === 'number' ? h : baseY) - baseY) > 1.2) continue;
      if (rawStops.some((prev) => Math.hypot(prev.x - tx, prev.z - tz) < 2.4)) continue;
      const why = spec.stops[rawStops.length % spec.stops.length]?.why || `沿聚落巡查環境`;
      rawStops.push({ x: tx, y: typeof h === 'number' ? h : baseY, z: tz, dwell: 8, dwellMax: 12, lookAt: [hx, hz], clip: 'Idle', why, prop: 'local_ground' });
    }
  }

  // Validate every consecutive segment using local BFS + string-pulling anchored from a reachable home spot!
  const hasExplicitDeck = rawStops.length > 0 && rawStops[0].explicitY;
  const homeH = check(hx, hy, hz, r);
  const anchorStart = hasExplicitDeck
    ? { x: rawStops[0].x, y: rawStops[0].y, z: rawStops[0].z }
    : (homeH !== null && homeH !== false && Number.isFinite(homeH))
      ? { x: hx, y: homeH, z: hz }
      : findStandingSpotNear(hx, hz, hx, hy, hz, 0.85, maxHomeDist, r, check);

  const verified = [];
  if (rawStops.length > 0) {
    // Pick first stop that is reachable from home (or home itself if none else)
    let firstStop = null;
    if (anchorStart) {
      for (let i = 0; i < rawStops.length; i++) {
        const p = findLocalPath(anchorStart.x, anchorStart.y, anchorStart.z, rawStops[i].x, rawStops[i].z, hx, anchorStart.y, hz, maxHomeDist, r, check);
        if (p) { firstStop = rawStops[i]; break; }
      }
    }
    if (!firstStop) firstStop = rawStops[0];
    verified.push(firstStop);

    for (let i = 0; i < rawStops.length; i++) {
      const cur = rawStops[i];
      if (cur === firstStop) continue;
      const prev = verified[verified.length - 1];
      const legPath = findLocalPath(prev.x, prev.y, prev.z, cur.x, cur.z, hx, prev.y, hz, maxHomeDist, r, check);
      if (legPath && legPath.length > 0) {
        for (let k = 0; k < legPath.length - 1; k++) {
          verified.push({ x: legPath[k].x, y: legPath[k].y, z: legPath[k].z, dwell: 0, dwellMax: 0, clip: 'Walk', why: '' });
        }
        const lastPt = legPath[legPath.length - 1];
        verified.push({ ...cur, x: lastPt.x, y: lastPt.y, z: lastPt.z });
      }
    }
  }

  // If fewer than 3 reachable stops survived (e.g. narrow pier or cliff), expand reachable spots around anchorStart!
  let realStopCount = verified.filter((w) => (w.dwell || 0) > 0).length;
  if (realStopCount < 3 && anchorStart) {
    if (verified.length === 0) {
      verified.push({ x: anchorStart.x, y: anchorStart.y, z: anchorStart.z, dwell: 8, dwellMax: 12, look: home.ry ?? null, clip: 'Idle', why: spec.stops[0]?.why || '守望原地', prop: 'home' });
    }
    const basePts = worldProps
      .map((p) => ({ ...p, d: Math.hypot(p.x - hx, p.z - hz) }))
      .filter((p) => p.d >= 2.0 && p.d <= 17.5 && (p.y === undefined || Math.abs(p.y - anchorStart.y) < 3.5))
      .sort((a, b) => a.d - b.d);
    for (let i = 0; i < basePts.length && realStopCount < 3; i++) {
      const p = basePts[i];
      const spot = findStandingSpotNear(p.x, p.z, hx, anchorStart.y, hz, 1.4, maxHomeDist, r, check);
      if (!spot) continue;
      if (verified.some((v) => (v.dwell || 0) > 0 && Math.hypot(v.x - spot.x, v.z - spot.z) < 2.2)) continue;
      const prev = verified[verified.length - 1];
      const legPath = findLocalPath(prev.x, prev.y, prev.z, spot.x, spot.z, hx, prev.y, hz, maxHomeDist, r, check);
      if (!legPath) continue;
      for (let k = 0; k < legPath.length - 1; k++) {
        verified.push({ x: legPath[k].x, y: legPath[k].y, z: legPath[k].z, dwell: 0, dwellMax: 0, clip: 'Walk', why: '' });
      }
      const lp = legPath[legPath.length - 1];
      const why = spec.stops[realStopCount % spec.stops.length]?.why || `巡視${spec.role}周圍物件`;
      verified.push({ x: lp.x, y: lp.y, z: lp.z, dwell: 8, dwellMax: 12, lookAt: [p.x, p.z], clip: 'Idle', why, prop: p.n });
      realStopCount++;
    }
    // Last resort: nearby open ground points on the same ledge/pier
    for (let k = 0; k < 16 && realStopCount < 3; k++) {
      const ang = (home.ry || 0) + (k * Math.PI) / 8;
      for (const dist of [4.0, 7.0, 10.0, 2.5]) {
        const tx = anchorStart.x + Math.sin(ang) * dist;
        const tz = anchorStart.z + Math.cos(ang) * dist;
        if (Math.hypot(tx - hx, tz - hz) > maxHomeDist) continue;
        const th = check(tx, anchorStart.y, tz, r);
        if (th === null || th === false || Math.abs(th - anchorStart.y) > 1.5) continue;
        if (verified.some((v) => (v.dwell || 0) > 0 && Math.hypot(v.x - tx, v.z - tz) < 2.2)) continue;
        const prev = verified[verified.length - 1];
        const legPath = findLocalPath(prev.x, prev.y, prev.z, tx, tz, hx, prev.y, hz, maxHomeDist, r, check);
        if (!legPath) continue;
        for (let m = 0; m < legPath.length - 1; m++) {
          verified.push({ x: legPath[m].x, y: legPath[m].y, z: legPath[m].z, dwell: 0, dwellMax: 0, clip: 'Walk', why: '' });
        }
        const lp = legPath[legPath.length - 1];
        const why = spec.stops[realStopCount % spec.stops.length]?.why || `沿聚落巡看環境`;
        verified.push({ x: lp.x, y: lp.y, z: lp.z, dwell: 8, dwellMax: 12, lookAt: [hx, hz], clip: 'Idle', why, prop: 'walk_ledge' });
        realStopCount++;
        break;
      }
    }
  }

  // Check loop closure from last stop back to first stop
  let canLoop = Boolean(spec.loop) && verified.length >= 3;
  if (canLoop) {
    const last = verified[verified.length - 1];
    const first = verified[0];
    const closePath = findLocalPath(last.x, last.y, last.z, first.x, first.z, hx, last.y, hz, maxHomeDist, r, check);
    if (closePath && closePath.length > 0) {
      for (let k = 0; k < closePath.length - 1; k++) {
        verified.push({ x: closePath[k].x, y: closePath[k].y, z: closePath[k].z, dwell: 0, dwellMax: 0, clip: 'Walk', why: '' });
      }
    } else {
      canLoop = false;
    }
  }

  realStopCount = verified.filter((w) => (w.dwell || 0) > 0).length;
  if (realStopCount < 2) {
    return {
      id, name: spec.name, role: spec.role, look: spec.look,
      stationary: true, reason: 'terrain_blocked',
      lookTargets: [{ yaw: home.ry || 0, dwell: 7, why: spec.stops[0]?.why || '原地巡望' }],
      route: null
    };
  }

  const route = buildRoute({
    id: `named:${id}`,
    waypoints: verified,
    loop: canLoop,
    speed: spec.speed ?? 0.95,
    cornerRadius: 1.2
  });

  // Tune dwell times slightly if total round-trip cycle falls outside [60s, 180s]
  const walkDist = canLoop ? route.length : route.length * 2;
  const walkSec = walkDist / (spec.speed ?? 0.95);
  let dwellSum = 0;
  for (const w of route.pts) dwellSum += ((w.dwell || 0) + (w.dwellMax || w.dwell || 0)) * 0.5;
  if (!canLoop) dwellSum *= 1.6;
  const totalSec = walkSec + dwellSum;
  if (totalSec < 62 && dwellSum > 1) {
    const mult = (68 - walkSec) / dwellSum;
    for (const w of route.pts) {
      if (w.dwell > 0) { w.dwell *= mult; w.dwellMax *= mult; }
    }
  } else if (totalSec > 175 && dwellSum > 1) {
    const mult = Math.max(0.35, (165 - walkSec) / dwellSum);
    for (const w of route.pts) {
      if (w.dwell > 0) { w.dwell *= mult; w.dwellMax *= mult; }
    }
  }

  return {
    id,
    name: spec.name,
    role: spec.role,
    look: spec.look,
    stationary: false,
    route,
    stops: verified.filter((w) => (w.dwell || 0) > 0)
  };
}
