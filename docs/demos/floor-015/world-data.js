/**
 * SAO 100 Floors — Floor 015 Canonical World Data & State Persistence
 * Faithfully compiles every NPC, Quest (including @bruceko PR #46), Item, Monster,
 * Sub-zone, Tavern Rumor, and World Flag from floors/floor-015/*.
 * 100% Magic-Free Physical Spec (Act II · Lv. 26-30 · Steel Visibility 20%).
 */

export const SAVE_KEY = 'sao_save_state';

export const DEFAULT_WORLD_FLAGS = {
  flag_f015_salt_convoy_canyon_route: false,
  flag_f015_cableway_reinforced: false,
  flag_f015_resonance_pipes_calibrated: false,
  flag_f015_canyon_ladders_repaired: false,
  flag_f015_salt_bath_tempering_unlocked: false,
  flag_f015_f033_forgemaster_clue_intact: false,
  flag_f015_sluice_gate_balanced: false,
  flag_f015_boss_cleared: false,
  // @bruceko Tier 2 co-creation flags (PR #46: quest-tide-niche-keeper.md)
  flag_f015_tide_niches_inspected: false,
  flag_f015_central_niche_cleared_by_force: false,
  flag_f015_central_niche_nest_relocated: false,
  flag_f015_north_niche_prioritized: false,
  flag_f015_south_niche_prioritized: false
};

export const WEAPONS = {
  hammer: {
    id: 'hammer',
    name: '風蝕精鋼戰錘',
    en: 'Weathered Steel Warhammer',
    dmgType: 'blunt',
    dmgLabel: '打擊（破殼 ×1.45）',
    baseDmg: 96,
    skillDmg: 270,
    skillName: 'METEOR BREAK · 隕石碎殼擊',
    range: 4.0,
    cooldown: 0.56,
    antiRust: false,
    shellBonus: 1.45,
    trailHex: 0xf6c972,
    price: 0
  },
  sword: {
    id: 'sword',
    name: '防鏽單手直劍',
    en: 'Brine-Tempered Straight Sword',
    dmgType: 'slash',
    dmgLabel: '斬擊（均衡）',
    baseDmg: 86,
    skillDmg: 245,
    skillName: 'VERTICAL SQUARE · 垂直四方斬',
    range: 3.9,
    cooldown: 0.44,
    antiRust: false,
    shellBonus: 0.78,
    trailHex: 0x6ce8ff,
    price: 0
  },
  rapier: {
    id: 'rapier',
    name: '潮霧細劍',
    en: 'Tide-Mist Rapier',
    dmgType: 'pierce',
    dmgLabel: '突刺（靈巧連擊）',
    baseDmg: 78,
    skillDmg: 255,
    skillName: 'LINEAR FLURRY · 線性連刺',
    range: 4.2,
    cooldown: 0.34,
    antiRust: false,
    shellBonus: 0.92,
    trailHex: 0xffb8cc,
    price: 0
  },
  falchion: {
    id: 'falchion',
    itemId: 'item-f015-tide-cleaver-falchion',
    name: '碎潮曲刃（LA 獎勵）',
    en: 'Tide-Cleaver Falchion',
    dmgType: 'slash',
    dmgLabel: '重脊斬擊（免疫鹽蝕 · 破殼 +10%）',
    baseDmg: 112,
    skillDmg: 315,
    skillName: 'TIDE CLEAVER · 碎潮斷浪斬',
    range: 4.15,
    cooldown: 0.48,
    antiRust: true,
    shellBonus: 1.25,
    trailHex: 0x7dd3fc,
    price: 16500
  }
};

export const ITEMS = {
  'item-f015-hemp-cleat-boots': {
    id: 'item-f015-hemp-cleat-boots',
    name: '粗麻防滑縛鞋',
    en: 'Hemp-Cleat Salt Boots',
    category: 'gear',
    rarity: 'Uncommon',
    basePrice: 1450,
    desc: '鞋底綁松脂粗麻網與 4mm 防滑鋼釘，在濕鹽泥（0.34）與鹽苔石道（0.24）強制維持抓地 ≥ 0.56。'
  },
  'item-f015-brine-mist-coat': {
    id: 'item-f015-brine-mist-coat',
    name: '礁霧韌革防潮大衣',
    en: 'Brine-Mist Slicker Coat',
    category: 'gear',
    rarity: 'Rare',
    basePrice: 4800,
    desc: '松脂鞣製沼澤韌革戰衣：齊膝海水移速懲罰由 -25% 壓低至 -6%，並緩解海霧鹽沼能見度干擾。'
  },
  'item-f015-salt-bath-oil': {
    id: 'item-f015-salt-bath-oil',
    name: '鹽浴回火防鏽油',
    en: 'Salt-Bath Anti-Rust Oil',
    category: 'consumable',
    rarity: 'Uncommon',
    basePrice: 320,
    desc: '塗抹於武器抵消第 15 層 1.20× 鹽霧腐蝕損耗（標準 6h；解鎖鹽浴回火後延長至 24h）。'
  },
  'item-f015-smoked-fjord-fillet': {
    id: 'item-f015-smoked-fjord-fillet',
    name: '索爾特崖煙燻峽鹽厚切魚排',
    en: 'Smoked Fjord-Salt Fillet',
    category: 'consumable',
    rarity: 'Uncommon',
    basePrice: 180,
    desc: '回復 380 HP 並賦予「驅寒穩息」（水中與雨霧環境體力回復 +12%）。'
  },
  'item-f015-tide-gauge-dial': {
    id: 'item-f015-tide-gauge-dial',
    name: '校準懷錶型潮汐刻度尺',
    en: 'Calibrated Tide-Gauge Pocket Dial',
    category: 'tool',
    rarity: 'Rare',
    basePrice: 2400,
    desc: '雙圈純機械潮汐懷錶：同步顯示布萊恩港標準水位與沉潮海閘塔提前 9 分 15 秒湧潮倒數。'
  },
  'item-f015-tide-cleaver-falchion': {
    id: 'item-f015-tide-cleaver-falchion',
    name: '碎潮曲刃',
    en: 'Tide-Cleaver Falchion',
    category: 'weapon',
    rarity: 'LastAttackBonus',
    basePrice: 16500,
    desc: '守層 Boss 克萊斯 LA 專屬獎勵：天然青灰抗鹽氧化膜（免疫鹽蝕）＋重脊破殼 +10%。'
  }
};

export const MATERIALS = {
  weathered_steel_ore: { name: '風蝕精鋼碎塊', desc: '鋼柱潮穴低潮期富礦脈與巨螯蝦掉落' },
  salt_shell_shard: { name: '結晶鹽甲片', desc: '白殼鹽灘鹽殼寄居蟹掉落' },
  fen_leather: { name: '沼澤韌革', desc: '海霧鹽沼礁霧蜥掉落，鞣製防潮大衣主材' },
  osprey_tendon: { name: '高韌腱索', desc: '東岸斷崖索翼鶚掉落，用於繩梯與纜索' },
  sluice_gear_core: { name: '青銅齒輪軸芯', desc: '沉潮海閘重裝蟹衛菁英掉落' },
  salted_crab_bait: { name: '鹽漬魚餌筐', desc: '用於誘遷中央避潮石龕的鹽殼寄居蟹群（洛緹支線）' }
};

export const LANDMARKS = {
  plaza: {
    id: 'plaza',
    name: '布萊恩港・轉移門廣場',
    zone: 'brinehold',
    x: -108, z: 0, elev: 32,
    safe: true,
    note: '海拔 +32m 安全圈主城西側轉移門拱廊'
  },
  belltower: {
    id: 'belltower',
    name: '雙擺青銅潮鐘樓 & 潮痕亭',
    zone: 'brinehold',
    x: -82, z: 22, elev: 32,
    safe: true,
    note: 'E2 青銅大鐘報時 45/20/5m・海因茨與洛緹常駐區'
  },
  smithy: {
    id: 'smithy',
    name: '鹽崖鍛造街・克勞斯工坊',
    zone: 'brinehold',
    x: -94, z: -22, elev: 32,
    safe: true,
    note: '高碳精鋼鍛造、武器防鏽與雙槽鹽浴回火工坊'
  },
  cableway_w: {
    id: 'cableway_w',
    name: '主懸索渡口（西站）',
    zone: 'brinehold',
    x: -58, z: 0, elev: 32,
    safe: true,
    note: '三條鍛鋼主索橫跨峽灣・瑪爾塔鎮守（單程 15 Col）'
  },
  saltledge: {
    id: 'saltledge',
    name: '東岸採鹽村・索爾特崖',
    zone: 'saltledge',
    x: 68, z: 2, elev: 28,
    safe: true,
    note: '海拔 +28m 東岸鹽村・雲帆商隊鹽官托比亞斯中繼倉'
  },
  crustflat: {
    id: 'crustflat',
    name: '白殼鹽灘（低潮古道）',
    zone: 'crustflat',
    x: 0, z: 6, elev: 0.3,
    safe: false,
    note: '海拔 0m 底谷・僅低潮開放・濕鹽苔石道 friction 0.24'
  },
  rivet_hollow: {
    id: 'rivet_hollow',
    name: '鋼柱潮穴（6×8m 防鏽鋼柱）',
    zone: 'rivet_hollow',
    x: 0, z: 54, elev: 0.1,
    safe: false,
    note: '全塔 20% 鋼鐵視覺錨點・68Hz→132Hz 共鳴計與精鋼礦脈'
  },
  quench_vault: {
    id: 'quench_vault',
    name: '隱藏：沉鐵淬火室',
    zone: 'quench_vault',
    x: -44, z: 56, elev: 0.2,
    safe: false,
    note: '最低潮 40 分鐘露口・無名鍛造大師古爐與 F033 銘文石碑'
  },
  fen: {
    id: 'fen',
    name: '海霧鹽沼（西南濕地）',
    zone: 'fen',
    x: -96, z: 102, elev: 4.0,
    safe: false,
    note: '常年鹹濕白霧・礁霧蜥棲地與沼澤韌革產區'
  },
  cliffline: {
    id: 'cliffline',
    name: '東岸斷崖棧道與鐵索吊橋',
    zone: 'cliffline',
    x: 78, z: -64, elev: 25.5,
    safe: false,
    note: '滿潮期繞行北上險路・強側風與斷崖索翼鶚盤踞'
  },
  anchorpost: {
    id: 'anchorpost',
    name: '北岬避潮前哨・錨石站',
    zone: 'anchorpost',
    x: 44, z: -124, elev: 22,
    safe: true,
    note: '海拔 +22m 攻略前哨（高於滿潮 4m）・DKB/ALS 會師基地'
  },
  labyrinth: {
    id: 'labyrinth',
    name: '沉潮海閘塔（迷宮入口）',
    zone: 'labyrinth',
    x: 0, z: -152, elev: 0.6,
    safe: false,
    note: '北口較主城提早 9m15s 湧潮・三座青銅絞盤通往克萊斯 Boss 廳'
  }
};

export const TIDE_PHASES = [
  { id: 'low_tide',     zh: '低潮通行窗',   en: 'LOW TIDE',     hours: 4.0, color: '#34e0a1', desc: '白殼鹽灘、鋼柱潮穴與迷宮底門全面開放' },
  { id: 'rising_surge', zh: '急漲湧潮警戒', en: 'RISING SURGE', hours: 1.0, color: '#ff5268', desc: '1.2m 白浪牆湧入峽谷！請立刻登上 +20m 避潮石龕或回城' },
  { id: 'high_tide',    zh: '滿潮碧海期',   en: 'HIGH TIDE',    hours: 6.0, color: '#38bdf8', desc: '底谷全淹至 +18m，通行仰賴高空鐵索吊籠與東岸斷崖棧道' },
  { id: 'ebbing_drain', zh: '退水急洩期',   en: 'EBBING DRAIN', hours: 1.0, color: '#f5b041', desc: '海水急速退去，底谷殘留極滑濕鹽泥，潮鐘即將開啟下輪低潮' }
];

export const WEATHERS = [
  { id: 'crisp_fjord_sun', zh: '晴朗銳光', wind: 7.5,  fogMult: 0.72, rain: false, note: '視野極遠，退潮鹽殼反射刺眼白光' },
  { id: 'squall_showers',  zh: '峽灣驟雨', wind: 10.2, fogMult: 1.15, rain: true,  note: '短促鹹雨沖融鹽霜，木棧道轉為濕滑' },
  { id: 'brine_valley_fog',zh: '鹹濕谷霧', wind: 6.0,  fogMult: 2.15, rain: false, note: '冷海遇暖崖升起白霧，底谷與鹽沼能見度驟降' },
  { id: 'gale_overcast',   zh: '強風鉛雲', wind: 14.8, fogMult: 1.30, rain: false, note: '超過 14 m/s 側風！未強化的懸索渡口將掛紅旗停駛' }
];

export const TAVERN_RUMORS = [
  {
    id: 'rumor_1',
    title: '異聞一：《每六十秒響一次的鋼柱心跳》',
    source: '獨行礦工 ＆ 海因茨私藏測音紀錄',
    body: '「當潮水退到 0.2m 以下、海風恰好止息的瞬間，把耳朵貼在鋼柱潮穴中央最粗的 8 公尺防鏽鋼桁架柱上——除了海浪遠去的回聲外，每隔整整 60 秒，地底深處會傳來一次沉重得像巨型齒輪咬合的規律低震。喝醉的情報商說：這座一百層的城飛在天上不掉下去，下面總得有東西一直在轉吧？」',
    hint: '💡 伏筆：連向 Act VIII 第 80 層以上裸露精密鋼構與齒輪風道。現在走到鋼柱潮穴靜聽，也能聽見 68 Hz 共鳴底下的低震。'
  },
  {
    id: 'rumor_2',
    title: '異聞二：《那位把試作刃插進鹽槽的無名客》',
    source: '鹽崖鍛造街老學徒 ＆ 第 14 層高崖老兵',
    body: '「封測尾聲，曾有一名戴焦黑皮手套、沒亮出角色游標的神秘鍛造師，在布萊恩港只住了一晚就提著高空水晶砂消失在白殼鹽灘深處。隔天退潮，鋼柱潮穴西壁裂縫裡就多出了那座歷經海水浸泡仍不鏽穿的『沉鐵淬火室』……」',
    hint: '💡 伏筆：長線一《無名鍛造大師的五把試作劍》（F014 風切 → F015 鹽浴回火 → F033 沉岩）。最低潮（水位 < 1.2m）時前往鋼柱潮穴西裂縫一探究竟！'
  },
  {
    id: 'rumor_3',
    title: '異聞三：《沉潮海閘塔原本有第五根鹽柱？》',
    source: '前封測開荒老兵',
    body: '「封測時頂層 Boss 廳中央原本還有一根最粗的第五根中心鹽柱，能把斷潮重螯・克萊斯死死卡在半場之外安全繞圈打；正式版開服後卻憑空消失，只剩廳底碎鹽基座與北壁斷裂青銅鎖鏈——沒人敢再拍胸脯保證封測打法正式版一定行。」',
    hint: '💡 實戰情報：正式版克萊斯在 Phase 3 滿潮（4.2m）會發動「斷柱撞擊」，刻意撞垮完整鹽柱，但右爪會卡柱硬直 3.2 秒（×1.95 Break）！'
  }
];

export const MONSTER_DEFS = {
  brine_hermit: {
    id: 'brine_hermit',
    name: '鹽殼寄居蟹',
    en: 'Brine-Crust Hermit',
    lv: 26,
    hpMax: 420,
    atk: 64,
    speed: 3.4,
    aggroRange: 14,
    attackRange: 2.8,
    armored: true,
    colReward: 135,
    expReward: 160,
    dropMat: 'salt_shell_shard',
    zone: 'crustflat',
    desc: '偽裝成結晶鹽塊伏擊；厚甲抗斬擊，弱點為戰錘打擊破殼！'
  },
  reef_monitor: {
    id: 'reef_monitor',
    name: '礁霧蜥',
    en: 'Reef-Mist Monitor',
    lv: 27,
    hpMax: 470,
    atk: 72,
    speed: 4.5,
    aggroRange: 15,
    attackRange: 3.2,
    armored: false,
    leavesSlime: true,
    colReward: 155,
    expReward: 185,
    dropMat: 'fen_leather',
    zone: 'fen',
    desc: '分泌鹹濕黏液將地面摩擦驟降至 0.22，甩尾濺泥干擾視線。'
  },
  cable_osprey: {
    id: 'cable_osprey',
    name: '斷崖索翼鶚',
    en: 'Cable-Osprey',
    lv: 28,
    hpMax: 390,
    atk: 78,
    speed: 6.2,
    aggroRange: 19,
    attackRange: 3.5,
    flying: true,
    armored: false,
    colReward: 170,
    expReward: 205,
    dropMat: 'osprey_tendon',
    zone: 'cliffline',
    desc: '盤踞東岸鐵索吊橋上空，藉側風俯衝拉扯肩甲與斗篷製造失衡。'
  },
  hollow_lobster: {
    id: 'hollow_lobster',
    name: '潮穴巨螯蝦',
    en: 'Tide-Hollow Lobster',
    lv: 29,
    hpMax: 610,
    atk: 92,
    speed: 3.8,
    aggroRange: 15,
    attackRange: 4.2,
    armored: true,
    waterJet: true,
    colReward: 230,
    expReward: 260,
    dropMat: 'weathered_steel_ore',
    zone: 'rivet_hollow',
    desc: '甲殼富含風蝕精鋼礦砂，會彈尾噴射直線高壓物理水柱！'
  },
  sluice_guard: {
    id: 'sluice_guard',
    name: '海閘重裝蟹衛（菁英）',
    en: 'Sluice Armored Guard',
    lv: 30,
    hpMax: 840,
    atk: 112,
    speed: 3.2,
    aggroRange: 16,
    attackRange: 4.0,
    armored: true,
    elite: true,
    shieldFront: true,
    colReward: 380,
    expReward: 420,
    dropMat: 'sluice_gear_core',
    zone: 'labyrinth',
    desc: '守衛海閘中層配重絞盤的菁英甲獸；正面雙螯格擋，繞側或用西側洩水閥沖離！'
  }
};

export const NPC_DEFS = [
  {
    id: 'heinz',
    name: '測潮人・海因茨',
    en: 'Heinz the Tide-Listener',
    role: '層主 @Lun8211 代表角色 · 測繪公證人',
    x: -78, z: 18, elev: 32, rotY: 0.7,
    coatHex: 0x1d3557, trimHex: 0xd4a359, hairHex: 0x6b7280,
    catchphrase: '「別只盯著鐘樓指針，蹲下去聽鋼柱——海水從來不撒謊，它會先用音高警告你。」',
    questIds: ['before_the_bell', 'bell_listener']
  },
  {
    id: 'marta',
    name: '渡口鐵索匠・瑪爾塔',
    en: 'Marta the Cable-Master',
    role: '主懸索渡口總管（系統原住民）',
    x: -57, z: 5.5, elev: 32, rotY: -1.1,
    coatHex: 0x3b424c, trimHex: 0xc28135, hairHex: 0x8b3a2b,
    catchphrase: '「紅旗掛上去就是 14 公尺側風，你拿一百萬柯爾來我也不鬆煞車閘！」',
    questIds: ['salt_convoy']
  },
  {
    id: 'tobias',
    name: '雲帆商隊鹽官・托比亞斯',
    en: 'Tobias of the Cloud-Sail Caravan',
    role: '跨層商盟鹽官（F008 ↔ F015 ↔ F022）',
    x: 64, z: 6.5, elev: 28, rotY: -2.1,
    coatHex: 0x6b533b, trimHex: 0x60a5fa, hairHex: 0x3f2e21,
    catchphrase: '「別把生活玩家當成背景板——沒有我們的鹽和防鏽油，攻略組的劍撐不過三次退潮。」',
    questIds: ['salt_convoy']
  },
  {
    id: 'klaus',
    name: '防鏽鐵匠・克勞斯',
    en: 'Klaus the Brine-Smith',
    role: '鹽崖鍛造街首席鐵匠（系統原住民）',
    x: -95, z: -21, elev: 32, rotY: 0.4,
    coatHex: 0x2b2320, trimHex: 0xe07a3c, hairHex: 0x9ca3af,
    catchphrase: '「普通水淬出來的刀，在這裡吹兩天海風就開始生紅斑。想讓高碳鋼咬住鹽峽，得用鹽去馴服它。」',
    questIds: ['quench_seal']
  },
  {
    id: 'lotti',
    name: '避潮石龕巡查員・洛緹',
    en: 'Lotti the Tide-Niche Keeper',
    role: '崖壁石龕巡查員（Tier 2 社群共創 · @bruceko）',
    x: -74, z: 36, elev: 32, rotY: -0.6,
    coatHex: 0x2f4b4a, trimHex: 0xeab308, hairHex: 0x2a2420,
    catchphrase: '「攻略可以慢，退路不能斷。下去之前，先告訴我你打算從哪一座石龕退回來。」',
    questIds: ['tide_niche_keeper']
  }
];

export const QUEST_CATALOG = {
  before_the_bell: {
    id: 'before_the_bell',
    type: '主線戰役',
    title: '搶在鐘響之前',
    en: 'Before the Bronze Bell Tolls',
    giver: '海因茨 / 錨石站聯軍',
    summary: '在 2023 年春 DKB × ALS 聯合攻略期，驗證迷宮提前 9 分 15 秒湧潮，突破沉潮海閘塔中層三座配重絞盤，迎戰 5 血條守層 Boss 斷潮重螯・克萊斯！',
    objectives: [
      '與海因茨確認「18 分鐘相位差＋迷宮提早 9m15s 湧潮」',
      '低潮期深入北端「沉潮海閘塔」，操作 3 座青銅配重絞盤（或拉動西側洩水閥沖離蟹衛）',
      '推開頂層海閘巨門，擊敗斷潮重螯・克萊斯（點亮第 16 層轉移門）'
    ]
  },
  bell_listener: {
    id: 'bell_listener',
    type: '人物支線',
    title: '聽鐘的測潮人',
    en: 'The Bell-Listener of Brinehold',
    giver: '測潮人・海因茨',
    summary: '協助弱視測潮人海因茨在白殼鹽灘、鋼柱潮穴與迷宮北口打入三根青銅共鳴水位管，校準 9 分 15 秒潮差並獲得《校準懷錶型潮汐刻度尺》。',
    objectives: [
      '打入一號共鳴水位管（白殼鹽灘中段）',
      '打入二號共鳴水位管（鋼柱潮穴入口）',
      '打入三號共鳴水位管（沉潮海閘塔北口前）並決定是否順手修補 4 號石龕鏽斷鐵梯'
    ]
  },
  salt_convoy: {
    id: 'salt_convoy',
    type: '跨層支線',
    title: '鹽道渡口的第一班籠',
    en: 'First Cage Across the Salt Crossing',
    giver: '瑪爾塔 ＆ 托比亞斯',
    summary: '南號主鋼索斷了兩股，但雲帆商隊 20 桶峽鹽與鮮魚排迫在眉睫：你要趁低潮硬衝底谷搶交期（壓低油料價 15% 但底谷怪 +25%），還是與瑪爾塔重絞三條主鋼索（吊籠永久提速 25%＋免票＋抗風 16m/s）？',
    objectives: [
      '在西站或東岸索爾特崖了解瑪爾塔與托比亞斯的僵局',
      '分支 A（底谷搶運）：在低潮白殼鹽灘清除 3 隻攔路甲獸護送鹽車；或 分支 B（重絞主索）：收集風蝕精鋼碎塊 ×2 與沼澤韌革 ×2 交給瑪爾塔'
    ]
  },
  quench_seal: {
    id: 'quench_seal',
    type: '隱藏事件',
    title: '退潮底谷的鍛造鐵印',
    en: "The Forgemaster's Seal in the Low-Tide Vault",
    giver: '防鏽鐵匠・克勞斯',
    summary: '串聯 F014→F033《無名鍛造大師》長線！趁最低潮（水位 < 1.2m）潛入鋼柱潮穴西側「沉鐵淬火室」，選擇正面擊破巨螯蝦取礦，或敲碎入口鹽殼聲東擊西無傷拓印完整石碑銘文！',
    objectives: [
      '於最低潮（水位 < 1.2m）進入鋼柱潮穴西側裂縫「沉鐵淬火室」',
      '選擇「敲碎入口鹽殼聲東擊西拓印（保全 F033 完整線索）」或「正面擊殺洞內巨螯蝦取礦」',
      '將拓印回報給克勞斯，解鎖 24 小時鹽浴回火防鏽加工'
    ]
  },
  tide_niche_keeper: {
    id: 'tide_niche_keeper',
    type: '社群共創支線（@bruceko）',
    title: '鐘響之前，先把梯子修好',
    en: 'Before the Bell, Mend the Ladder',
    giver: '避潮石龕巡查員・洛緹',
    summary: '低潮窗開啟，北／中／南三座避潮石龕同時亮起紅記，但材料只夠修好兩座半。調查南龕箱蓋粉筆字「借繩固定傷者，北龕見，必還」，決定中央龕清窩方式與南北優先順序！',
    objectives: [
      '調查南避潮石龕空補給箱（閱讀粉筆字線索）',
      '解決中央避潮石龕寄居蟹佔窩（武力清窩 vs 以鹽漬魚餌誘遷）',
      '向洛緹回報並決定優先完整修復「北龕（攻略組）」或「南龕（採鹽人與商隊）」'
    ]
  }
};

export function createDefaultState() {
  return {
    col: 2800,
    lv: 27,
    exp: 140,
    expNext: 600,
    hp: 1200,
    hpMax: 1200,
    durability: 100,
    oilTimerMin: 0,
    filletBuffMin: 0,
    weaponId: 'hammer',
    hasBoots: false,
    hasCoat: false,
    hasDial: false,
    hasFalchion: false,
    freeCablePass: false,
    title: '攻略先遣劍士',
    items: {
      'item-f015-salt-bath-oil': 2,
      'item-f015-smoked-fjord-fillet': 3
    },
    materials: {
      weathered_steel_ore: 0,
      salt_shell_shard: 0,
      fen_leather: 0,
      osprey_tendon: 0,
      sluice_gear_core: 0,
      salted_crab_bait: 0
    },
    quests: {
      before_the_bell: { status: 'active', step: 0, winches: [false, false, false], valvePulled: false },
      bell_listener:   { status: 'available', pipes: [false, false, false], ladderRepaired: false },
      salt_convoy:     { status: 'available', choice: null, canyonKills: 0 },
      quench_seal:     { status: 'available', choice: null, stealthLured: false, rubbed: false },
      tide_niche_keeper: {
        status: 'available',
        southInspected: false,
        northRopeFound: false,
        centralResolved: null, // 'force' | 'relocated'
        priority: null         // 'north' | 'south'
      }
    },
    world_flags: { ...DEFAULT_WORLD_FLAGS }
  };
}

export function loadPersistedState() {
  const st = createDefaultState();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return st;
    const save = JSON.parse(raw);
    if (save.world_flags) {
      Object.assign(st.world_flags, save.world_flags);
    }
    if (save.progression?.cleared_bosses?.includes(15)) {
      st.world_flags.flag_f015_boss_cleared = true;
    }
    if (save.progression?.last_attack_bonuses?.includes('item-f015-tide-cleaver-falchion')) {
      st.hasFalchion = true;
    }
    if (save.floor015_world) {
      const w = save.floor015_world;
      if (typeof w.col === 'number') st.col = w.col;
      if (typeof w.lv === 'number') st.lv = w.lv;
      if (typeof w.exp === 'number') st.exp = w.exp;
      if (typeof w.hp === 'number') st.hp = w.hp;
      if (typeof w.durability === 'number') st.durability = w.durability;
      if (typeof w.oilTimerMin === 'number') st.oilTimerMin = w.oilTimerMin;
      if (typeof w.filletBuffMin === 'number') st.filletBuffMin = w.filletBuffMin;
      if (w.weaponId && WEAPONS[w.weaponId]) st.weaponId = w.weaponId;
      if (typeof w.hasBoots === 'boolean') st.hasBoots = w.hasBoots;
      if (typeof w.hasCoat === 'boolean') st.hasCoat = w.hasCoat;
      if (typeof w.hasDial === 'boolean') st.hasDial = w.hasDial;
      if (typeof w.hasFalchion === 'boolean') st.hasFalchion = st.hasFalchion || w.hasFalchion;
      if (typeof w.freeCablePass === 'boolean') st.freeCablePass = w.freeCablePass;
      if (w.title) st.title = w.title;
      if (w.items) Object.assign(st.items, w.items);
      if (w.materials) Object.assign(st.materials, w.materials);
      if (w.quests) {
        for (const k of Object.keys(st.quests)) {
          if (w.quests[k]) Object.assign(st.quests[k], w.quests[k]);
        }
      }
    }
    if (st.world_flags.flag_f015_boss_cleared) {
      st.quests.before_the_bell.status = 'completed';
    }
    if (st.world_flags.flag_f015_resonance_pipes_calibrated) {
      st.quests.bell_listener.status = 'completed';
      st.hasDial = true;
    }
    if (st.world_flags.flag_f015_cableway_reinforced) {
      st.freeCablePass = true;
    }
    st.hpMax = st.hasCoat ? 1260 : 1200;
    st.hp = Math.min(st.hp, st.hpMax);
  } catch {}
  return st;
}

export function persistState(st) {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    const save = raw ? JSON.parse(raw) : {};
    const handle = localStorage.getItem('sao_player_id') || save.player?.handle || 'KIRITO';

    // Strict systems/save-schema.json v1.0 compliance
    save.schema_version = '1.0';
    save.saved_at_iso = new Date().toISOString();
    save.player = {
      ...(save.player || {}),
      handle,
      level: Math.max(1, Math.round(st.lv)),
      exp: Math.max(0, Math.round(st.exp)),
      hp: Math.max(0, Math.round(st.hp)),
      hp_max: Math.max(1, Math.round(st.hpMax)),
      col: Math.max(0, Math.round(st.col)),
      cursor_color: 'Green'
    };

    save.progression = save.progression || { current_floor: 15, unlocked_floors: [1, 15], cleared_bosses: [], last_attack_bonuses: [] };
    save.progression.current_floor = 15;
    save.progression.unlocked_floors = Array.isArray(save.progression.unlocked_floors) ? save.progression.unlocked_floors : [1, 15];
    save.progression.cleared_bosses = Array.isArray(save.progression.cleared_bosses) ? save.progression.cleared_bosses : [];
    save.progression.last_attack_bonuses = Array.isArray(save.progression.last_attack_bonuses) ? save.progression.last_attack_bonuses : [];
    if (!save.progression.unlocked_floors.includes(15)) save.progression.unlocked_floors.push(15);
    if (st.world_flags.flag_f015_boss_cleared) {
      if (!save.progression.cleared_bosses.includes(15)) save.progression.cleared_bosses.push(15);
      if (!save.progression.unlocked_floors.includes(16)) save.progression.unlocked_floors.push(16);
    }
    if (st.hasFalchion && !save.progression.last_attack_bonuses.includes('item-f015-tide-cleaver-falchion')) {
      save.progression.last_attack_bonuses.push('item-f015-tide-cleaver-falchion');
    }

    const invItems = [];
    for (const [item_id, qty] of Object.entries(st.items || {})) {
      if (qty > 0) invItems.push({ item_id, qty });
    }
    if (st.hasDial) invItems.push({ item_id: 'item-f015-tide-gauge-dial', qty: 1 });
    save.inventory = {
      equipped: {
        main_hand: st.weaponId === 'falchion' ? 'item-f015-tide-cleaver-falchion' : `f015-${st.weaponId}`,
        off_hand: null,
        coat_armor: st.hasCoat ? 'item-f015-brine-mist-coat' : null,
        boots: st.hasBoots ? 'item-f015-hemp-cleat-boots' : null,
        accessory: st.hasDial ? 'item-f015-tide-gauge-dial' : null
      },
      items: invItems,
      crystals: {
        healing: save.inventory?.crystals?.healing ?? 3,
        antidote: save.inventory?.crystals?.antidote ?? 1,
        teleport: save.inventory?.crystals?.teleport ?? 1,
        corridor: save.inventory?.crystals?.corridor ?? 0
      }
    };

    save.world_flags = { ...(save.world_flags || {}), ...st.world_flags };
    save.floor015_world = {
      col: st.col,
      lv: st.lv,
      exp: st.exp,
      hp: st.hp,
      durability: st.durability,
      oilTimerMin: st.oilTimerMin,
      filletBuffMin: st.filletBuffMin,
      weaponId: st.weaponId,
      hasBoots: st.hasBoots,
      hasCoat: st.hasCoat,
      hasDial: st.hasDial,
      hasFalchion: st.hasFalchion,
      freeCablePass: st.freeCablePass,
      title: st.title,
      items: st.items,
      materials: st.materials,
      quests: st.quests
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {}
}

export function getPrice(basePrice, category, flags) {
  let p = basePrice;
  if (flags.flag_f015_salt_convoy_canyon_route && (category === 'oil' || category === 'food')) {
    p = Math.round(p * 0.85);
  } else if (flags.flag_f015_cableway_reinforced && !flags.flag_f015_boss_cleared && category === 'food') {
    p = Math.round(p * 1.05);
  }
  if (flags.flag_f015_north_niche_prioritized && category === 'food') {
    p = Math.round(p * 1.10);
  }
  return p;
}
