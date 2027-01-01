// ai_assisted: true · human_reviewed: true
// English copy and lookup helpers for Floor 015 (Tidal Salt-Fjord & Cable Crossings).
// Proper nouns follow floors/floor-015/README.en.md and each quest file's title_en.
// Falls back to the original Chinese string whenever an English entry is missing.

/** True when the active document language is English. */
export const isEn = () => (globalThis.document?.documentElement?.lang || '').toLowerCase().startsWith('en');

/** Pick `en` when English mode is active and `en` is non-empty, otherwise return `zh`. */
export const say = (zh, en) => (isEn() && en ? en : zh);

/** Look up `id` in an English table; fall back to `zh` if missing. */
export const pick = (table, id, zh) => {
  if (!isEn() || !table || id == null || !Object.hasOwn(table, id)) return zh;
  const v = table[id];
  return typeof v === 'string' && v.length ? v : zh;
};

/* ---------------------------------------------------------------- names & short labels */

export const TABS_EN = {
  profile: ['Status', 'CHARACTER'],
  storage: ['Equipment', 'GEAR & BAG'],
  skills: ['Skills', 'SWORD SKILLS'],
  journal: ['Journal', 'QUESTS & FLAGS'],
  map: ['Map', 'FLOOR 15'],
  settings: ['Settings', 'SYSTEM']
};

export const EXTRAS_EN = {
  tools: ['Observatory', 'TIDE & SKY'],
  help: ['Controls', 'HOW TO PLAY'],
  rumors: ['Tidemark Rumors', 'TAVERN TALK'],
  npc: ['Dialogue', 'CONVERSATION'],
  item: ['Item Detail', 'SPECIFICATION']
};

export const TITLES_EN = {
  '攻略先遣劍士': 'Vanguard Swordsman',
  '退路守望者': 'Watcher of the Way Back',
  '雙岬聽濤者': 'Twin-Cape Tide Listener',
  '守燈人之友': 'Friend of the Lamp-Keeper',
  '風雨信使': 'Storm Courier',
  '看過古海的人': 'Witness to the Ancient Sea',
  '三分鐘的火': 'Three-Minute Flame',
  '繪圖的中立者': 'Neutral Cartographer',
  '第一響就走的人': 'Gone at First Bell',
  '帶著一枚硬幣的人': 'Keeper of the Bitten Coin',
  '走過三祠的人': 'Pilgrim of Three Shrines',
  '閒聊也是攻略': 'Chatter Is Strategy Too'
};
export const trTitle = (zh) => pick(TITLES_EN, zh, zh);

export const WEAPON_EN = {
  hammer: { name: 'Weathered Steel Warhammer', dmgLabel: 'Blunt (Shell Break ×1.45)', skillName: 'METEOR BREAK' },
  sword: { name: 'Brine-Tempered Straight Sword', dmgLabel: 'Slash (Balanced)', skillName: 'VERTICAL SQUARE' },
  rapier: { name: 'Tide-Mist Rapier', dmgLabel: 'Pierce (Agile Combo)', skillName: 'LINEAR FLURRY' },
  falchion: { name: 'Tide-Cleaver Falchion (LA)', dmgLabel: 'Heavy Slash (Rust-Proof · Shell Break +10%)', skillName: 'TIDE CLEAVER' }
};

export const MATERIAL_EN = {
  weathered_steel_ore: { name: 'Weathered Steel Ore', desc: 'Mined in Rivet-Pillar Hollow at low tide or dropped by Tide-Hollow Lobsters.' },
  salt_shell_shard: { name: 'Crystal Salt Shell', desc: 'Dropped by Brine-Crust Hermits on White Crustflat.' },
  fen_leather: { name: 'Fen Leather', desc: 'Dropped by Reef-Mist Monitors in Brine-Mist Fen; used for slicker coats.' },
  osprey_tendon: { name: 'High-Tensile Tendon', desc: 'Dropped by Cable-Ospreys on East Cliffline Walk; used for ladders and cables.' },
  sluice_gear_core: { name: 'Bronze Gear Core', desc: 'Dropped by Sluice Armored Guards inside Sunken Sluice Labyrinth.' },
  fjord_fish: { name: 'Fresh Fjord Fish', desc: 'Caught off the shore at Herring Bay; sell it or smoke it into fillets.' },
  salted_crab_bait: { name: 'Salted Crab Bait', desc: 'Lures the hermit crabs out of Central Shelter Niche peacefully (Lotti’s quest).' }
};

export const SHOP_ITEM_EN = {
  'item-f015-smoked-fjord-fillet': 'Smoked Fjord-Salt Fillet',
  'item-f015-salt-bath-oil': 'Salt-Bath Anti-Rust Oil',
  'item-f015-hemp-cleat-boots': 'Hemp-Cleat Salt Boots',
  'item-f015-brine-mist-coat': 'Brine-Mist Slicker Coat',
  'item-f015-tide-gauge-dial': 'Calibrated Tide-Gauge Dial',
  salted_crab_bait: 'Salted Crab Bait',
  weathered_steel_ore: 'Weathered Steel Ore',
  salt_shell_shard: 'Crystal Salt Shell',
  fen_leather: 'Fen Leather',
  osprey_tendon: 'High-Tensile Tendon',
  sluice_gear_core: 'Bronze Gear Core',
  fjord_fish: 'Fresh Fjord Fish'
};

export const SHOP_NAME_EN = {
  brinehold_bazaar: 'Sea-Breeze Bazaar · Felix’s Stall',
  saltledge_market: 'Saltledge Market · Tobias Caravan Depot',
  saltledge_caravan: 'Saltledge · Cloud-Sail Caravan Depot',
  smithy_exchange: 'Brine-Smithy Row · Anti-Rust Supply',
  wharf_fishmonger: 'Reef-Cove Wharf · Fresh Fjord Fish Stall',
  stall_general: 'Outer Rim General Stall',
  stall_fish: 'Fjord Fishmonger Stall',
  stall_ore: 'Ore & Crystal Salt Stall',
  stall_rope: 'Rope & Hide Gear Stall',
  stall_raid: 'Frontline Supply Stall'
};

export const WEATHER_EN = {
  crisp_fjord_sun: { name: 'Crisp Fjord Sun', note: 'Clear sightlines; dry salt crust glares bright white.' },
  squall_showers: { name: 'Squall Showers', note: 'Short salty rain melts the frost and leaves timber catwalks slick.' },
  brine_valley_fog: { name: 'Brine Valley Fog', note: 'Cold brine meets warm cliffs, blanketing the canyon floor and fen.' },
  gale_overcast: { name: 'Gale Overcast', note: 'Crosswinds over 14 m/s halt unreinforced cable-cages.' }
};

export const LIGHTING_EN = {
  afternoon: 'Nordic Daylight',
  dawn: 'Dawn Mist',
  dusk: 'Amber Dusk',
  night: 'Lantern Night',
  warning: 'Crimson Alert'
};

export const PHASE_EN = {
  low_tide: 'Low Tide',
  rising_surge: 'Rising Surge',
  high_tide: 'High Tide',
  ebbing_drain: 'Ebbing Tide'
};

export const LANDMARK_EN = {
  plaza: { name: 'Brinehold · Teleport Gate Plaza', note: '+32m safe-zone basalt wind-shielded arcade in western Brinehold.' },
  belltower: { name: 'Twin-Pendulum Tide Bell Tower & Tidemark Inn', note: 'E2 bronze bell tolls at 45/20/5m · Heinz and Lotti’s post.' },
  smithy: { name: 'Brine-Smithy Row · Klaus’s Forge', note: 'Weathered steel smithy, anti-rust oil, and dual-tank salt-bath tempering.' },
  cableway_w: { name: 'Main Triple Cableway (West)', note: 'Three forged steel cables spanning the fjord · Marta’s station (15 Col one-way).' },
  saltledge: { name: 'Saltledge (East Salt Village)', note: '+28m eastern cliff village · Tobias’s Cloud-Sail Caravan relay depot.' },
  crustflat: { name: 'White Crustflat (Low-Tide Causeway)', note: '0m valley floor · open at low tide only · moss stone friction 0.24.' },
  rivet_hollow: { name: 'Rivet-Pillar Hollow (6×8m Steel Pillars)', note: '20% steel visibility anchor · 68→132 Hz resonance & weathered steel veins.' },
  quench_vault: { name: 'Hidden: Submerged Quench-Vault', note: 'Exposed for 40m at lowest tide · Unnamed Forgemaster’s relic & F033 stele.' },
  fen: { name: 'Brine-Mist Fen (SW Wetlands)', note: 'Perpetual salty mist · Reef-Mist Monitor habitat & Fen Leather grounds.' },
  cliffline: { name: 'East Cliffline Walk & Suspension Bridges', note: 'High-tide bypass north · fierce crosswinds and Cable-Ospreys.' },
  anchorpost: { name: 'Anchorpost Vanguard Outpost', note: '+22m staging camp (4m above high tide) · DKB/ALS joint raid base.' },
  labyrinth: { name: 'Sunken Sluice Labyrinth (Entrance)', note: 'Floods 9m15s earlier than town charts · 3 bronze winches guard Crassus.' },
  west_bazaar: { name: 'Sea-Breeze Bazaar (South Gate Market Street)', note: 'Brinehold’s market street to the south gate · stalls and shops on both sides.' },
  nw_ruins: { name: 'NW Old Sluice Ruins & Pine Hamlet', note: 'Old pressure-sluice ruins · guarded by heavy sentinels and a lamp-array lock.' },
  reef_cove: { name: 'Reef-Cove Fishing Wharf (SW Bay)', note: 'Smoked fish stalls, moored fjord boats, and a smuggler’s cipher chest.' },
  windmill_town: { name: 'East Terrace Windmill Saltworks', note: 'Four brine-pumping windmills feeding terraced salt pans · Ingrid’s post.' },
  se_lighthouse: { name: 'SE Cape Great Lighthouse & Pine Village', note: 'Highest lookout on the disc · Twin-Beacon chime & 8.6 km fjord panorama.' },
  south_atolls: { name: 'South Tide-Bell Atolls', note: 'Low-tide stone causeway to the southern basalt reefs and cargo jetty.' },
  training_grounds: { name: 'Brinehold · Sword Skill Training Grounds', note: 'Three gilded training dummies inside the safe zone for combo & parry practice.' }
};

export const CORE_SHORT_EN = {
  plaza: 'Brinehold',
  training_grounds: 'Training Grounds',
  belltower: 'Tide Bell Tower',
  smithy: 'Smithy Row',
  cableway_w: 'Cableway',
  saltledge: 'Saltledge',
  crustflat: 'Crustflat',
  cliffline: 'East Cliffline',
  anchorpost: 'Anchorpost',
  west_bazaar: 'Sea-Breeze Bazaar',
  nw_ruins: 'NW Sluice Ruins',
  windmill_town: 'Windmill Town',
  se_lighthouse: 'SE Lighthouse',
  reef_cove: 'Reef Cove',
  rivet_hollow: 'Rivet Hollow',
  quench_vault: 'Quench-Vault',
  fen: 'Brine-Mist Fen',
  labyrinth: 'Sunken Sluice',
  south_atolls: 'South Atolls'
};

export const CORE_FAR_EN = {
  plaza: 'Brinehold',
  labyrinth: 'Sunken Sluice'
};

export const GORGE_LABEL_EN = {
  '北崖上城': 'North Cliff Ward', '東岸街區': 'East Bank Ward', '潮燈騎士團': 'Order of the Tidelamp',
  '布萊恩港': 'Brinehold',
  '鍛造街': 'Smithy Row',
  '潮鐘樓': 'Bell Tower',
  '西渡口': 'W. Cableway',
  '東渡口': 'E. Cableway',
  '索爾特崖採鹽村': 'Saltledge',
  '高架木橋': 'Timber Bridge',
  '錨石站': 'Anchorpost',
  '海門要塞': 'Seagate Fort',
  '沉潮海閘塔': 'Sunken Sluice',
  '鋼柱潮穴': 'Rivet Hollow',
  '淬火窖': 'Quench-Vault',
  '鹽沼': 'Brine Fen',
  '西崖棧道': 'W. Cliffwalk',
  '東崖棧道': 'E. Cliffwalk',
  '低潮堤道': 'Causeway'
};

/* ---------------------------------------------------------------- outer disc place names */

export const OUTER_PLACE_NAMES_EN = {
  market: 'Saltledge Outer Wharf Market',
  plaza: 'Brinehold Fountain Square',
  saltworks: 'White-Crust Terraced Saltworks',
  cave: 'Anchorpost Amber Salt Cavern',
  whitefold: 'Whitefold Pasture',
  oatrow: 'Oatrow Farm',
  ebbchapel: 'Ebbtide Chapel',
  charcoal: 'Charcoal Burners’ Camp',
  oldsluice: 'Outer Old Sluice Ruins',
  windrow: 'Windrow Mills',
  bellstones: 'Tide-Bell Standing Stones',
  northpass: 'North Pass Watchtower',
  shepherd: 'High Shepherd’s Hut',
  basaltpit: 'Basalt Quarry',
  ropewalk: 'The Ropewalk',
  fenstilt: 'Fenstilt Village',
  reedhut: 'Reed-Cutter’s Hut',
  quenchyard: 'Sunken-Iron Forge',
  orchard: 'Salt-Wind Orchard',
  apiary: 'Heather Apiary Slope',
  swbeacon: 'SW Cape Beacon',
  herring: 'Herring Bay',
  tidegraves: 'Tide-Claimed Graveyard',
  rivetpost: 'Rivet Post',
  southgate: 'South Seagate Fortress',
  selight: 'SE Great Lighthouse',
  pinevale: 'Pinevale Hamlet',
  sawmill: 'Waterwheel Sawmill',
  hunters: 'Hunters’ Camp',
  saltinn: 'Salt-Road Coaching Inn',
  terracefarm: 'Terraced Farmstead',
  barrow: 'First Settlers’ Barrow',
  gullcliff: 'Seabird Cliff',
  eastmill: 'Eastwind Mill',
  pineshrine: 'Pine-Shadow Shrine',
  cliffwalk: 'Cliffline Trailhead',
  saltmine: 'Luminous Salt Mine',
  vanguard: 'Raid Vanguard Camp',
  lakewatch: 'Labyrinth Lake Watch',
  labferry: 'Labyrinth Ferry Landing',
  eastfold: 'Eastcliff Pasture',
  beaconhill: 'Beacon Hill',
  tidegauge: 'Old Tide-Gauge Station',
  westlookout: 'West Cable Tower',
  southfarm: 'Southcliff Farm',
  cloudfarm: 'Cloudfoot Farm',
  driftcamp: 'Driftwood Camp',
  saltersrow: 'Salters’ Row',
  rimfold: 'Rimfold Pasture',
  windgap: 'Windgap Mill',
  cragshrine: 'Cragside Shrine',
  eastrim: 'East Rim Lookout',
  ambermine: 'Amber Salt Pit'
};

export const trOuterPlaceName = (id, zh) => pick(OUTER_PLACE_NAMES_EN, id, zh);

/* ---------------------------------------------------------------- crafts & minigames */

export const CRAFT_FISH_EN = {
  'f015-herring': 'Fjord Herring',
  'f015-cod': 'Tidemark Cod',
  'f015-bass': 'Pillar Bass',
  'f015-eel': 'Mist-Fen Silver Eel',
  'f015-wolffish': 'Deep-Sluice Wolffish'
};

export const CRAFT_JOB_EN = {
  ore: { title: 'Mine Weathered Steel Vein', itemName: 'Weathered Steel' },
  fish: { title: 'Herring Bay · Shore Fishing' },
  smoke: { title: 'Smokehouse · Smoke Fjord Fillet', itemName: 'Smoked Fjord-Salt Fillet' },
  anvil: { title: 'Klaus’s Forge · Hand-Temper Steel', itemName: 'Weapon Temper', glow: 'Orange-Red', spots: ['Edge', 'Spine'] }
};

/* ---------------------------------------------------------------- frozen-file text translator */

export const FROZEN_EN = {
  // Zone names from world-gorge.js / world-engine.js / disc/index.js
  '主城：索橋鎮・布萊恩港（+32m 安全圈）': 'Main Town: Brinehold (+32m Safe Zone)',
  '布萊恩港・西岸街區（安全圈）': 'Brinehold: West Bank (Safe Zone)',
  '潮燈騎士團據點（安全圈）': 'Order of the Tidelamp Headquarters (Safe Zone)', '潮燈騎士團據點': 'Order of the Tidelamp Headquarters', '據點石砌台基': 'Headquarters stone terrace',
  '布萊恩港・東岸街區（安全圈）': 'Brinehold: East Bank (Safe Zone)',
  '玄武岩石板街': 'Basalt-paved street',
  '街區草地': 'Town green',
  '東岸採鹽村・索爾特崖（+28m 安全圈）': 'East Salt Village: Saltledge (+28m Safe Zone)',
  '北岬避潮前哨・錨石站（+22m 安全圈）': 'North Outpost: Anchorpost (+22m Safe Zone)',
  '白殼鹽灘（0m 底谷）': 'White Crustflat (0m Valley Floor)',
  '鋼柱潮穴（6×8m 鋼柱）': 'Rivet-Pillar Hollow (6×8m Steel Pillars)',
  '隱藏：沉鐵淬火室（低潮露口）': 'Hidden: Submerged Quench-Vault',
  '海霧鹽沼（西南濕地）': 'Brine-Mist Fen (SW Wetlands)',
  '東岸斷崖棧道（+25m）': 'East Cliffline Walk (+25m)',
  '沉潮海閘塔（迷宮入口）': 'Sunken Sluice Labyrinth',
  '海門要塞・城牆步道（+22m）': 'Seagate Fortress · Rampart Walk (+22m)',
  '海風市集・南門市集街（+32m 安全圈）': 'Sea-Breeze Bazaar (+32m Safe Zone)',
  '北西古閘遺跡群（+19m）': 'NW Old Sluice Ruins (+19m)',
  '礁灣漁村碼頭（+18m 安全圈）': 'Reef-Cove Wharf (+18m Safe Zone)',
  '東台風車鹽田鎮（+30m 安全圈）': 'Windmill Saltworks (+30m Safe Zone)',
  '南東岬角大燈塔（+38m）': 'SE Cape Great Lighthouse (+38m)',
  '南峽潮鐘環礁（+5m）': 'South Tide-Bell Atolls (+5m)',
  '南峽潮鐘環礁（+5m 潮間區）': 'South Tide-Bell Atolls (+5m Tidal Zone)',
  '東岸斷崖棧道與高架木橋': 'East Cliffline Walk & Timber Bridge',
  '峽灣棧道與碼頭': 'Fjord Catwalk & Jetty',
  '西崖潮鐘禮拜堂（+34m 安全圈）': 'West Cliff Tide-Bell Chapel (+34m Safe Zone)',
  '西岬燈塔崖臺（+34m 安全圈）': 'West Cape Lighthouse Terrace (+34m Safe Zone)',
  '松嶺木工聚落（+28m 安全圈）': 'Pine-Ridge Timber Hamlet (+28m Safe Zone)',
  '北西古閘遺跡群（+19m 危險區）': 'NW Old Sluice Ruins (+19m Field)',
  '北東攻略組前進營（+25m 安全圈）': 'NE Raid Vanguard Camp (+25m Safe Zone)',
  '高地松林村（+31m 安全圈）': 'Pinevale Hamlet (+31m Safe Zone)',
  '南東岬角大燈塔（+38m 危險區）': 'SE Cape Great Lighthouse (+38m Field)',
  '東岸高崖獵場（+48m）': 'East Cliff Hunting Ridge (+48m)',
  '隱藏區域：沉鐵淬火室': 'Hidden Zone: Submerged Quench-Vault',
  '迷宮區：沉潮海閘塔': 'Labyrinth: Sunken Sluice Tower',
  '鋼柱潮穴（6×8m 防鏽鋼桁架柱）': 'Rivet-Pillar Hollow (6×8m Steel Pillars)',
  '白殼鹽灘・古石板路': 'White Crustflat · Ancient Causeway',
  '白殼鹽灘（0m 潮汐底谷）': 'White Crustflat (0m Tidal Floor)',
  '潮汐鹽峽崖道': 'Tidal Fjord Cliff Trail',
  '白殼峽谷・退潮灘地': 'Crustflat Gorge · Tidal Flats',
  '西岸高地': 'West Highlands',
  '東岸高地': 'East Highlands',
  '避潮石龕': 'Shelter Niche',

  // Surfaces from world-gorge.js / world-assets.js / disc/index.js
  '防滑玄武岩板': 'Grippy Basalt',
  '松脂防潮木石路': 'Pine-Tar Timber & Stone',
  '城牆石板道': 'Rampart Flagstone',
  '松脂木棧板': 'Pine-Tar Catwalk',
  '岩窟石台': 'Rock-Shelter Stone',
  '玄武岩市集石板': 'Basalt Bazaar Flagstone',
  '防滑石磚': 'Grippy Stone Tile',
  '海崖石板': 'Sea-Cliff Flagstone',
  '苔濕古石磚': 'Moss-Wet Ancient Stone',
  '潮濕碼頭木板': 'Damp Wharf Planks',
  '鹽霜石板街': 'Salt-Frosted Flagstone',
  '營地碎石地': 'Camp Gravel',
  '松針木石路': 'Pine-Needle Timber Road',
  '強風海崖石板': 'Wind-Swept Cliff Stone',
  '濕滑玄武礁石': 'Slick Basalt Reef',
  '崖頂草皮與風化岩': 'Cliff Turf & Weathered Rock',
  '鹹濕沼澤泥地': 'Salty Fen Mud',
  '古鍛爐濕鹽石': 'Damp Forge Salt-Stone',
  '海閘濕石與銅標尺': 'Wet Sluice Stone & Brass Gauge',
  '潮穴濕鹽泥': 'Hollow Wet Salt Mud',
  '濕鹽苔古石道（極滑！）': 'Moss-Slick Causeway (Very Slippery!)',
  '底層濕鹽泥': 'Wet Canyon Salt Mud',
  '結晶鹽殼（踩踏喀滋）': 'Crisp Salt Crust (Audible Crunch)',
  '玄武岩坡道': 'Basalt Slope',
  '結晶鹽殼': 'Salt Crust',
  '濕黑鹽泥': 'Wet Salt Mud',
  '濕鹽苔古石道': 'Moss-Slick Causeway',
  '松脂木棧道': 'Pine-Tar Catwalk',
  '海霧鹽沼淺泥': 'Fen Silt',
  '防鏽鋼桁架台': 'Steel Truss Deck',
  '浸水鹽灘': 'Flooded Crustflat',
  '草地': 'Grassland',
  '木棧板': 'Timber Deck',
  '石板': 'Flagstone',
  '淺灘': 'Shallows',
  '退潮泥灘': 'Ebb Mudflat',
  '潮痕岩坡': 'Tidal Rock Slope',
  '夯土路': 'Packed Dirt Road',
  '田地': 'Farmland',
  '林地松針': 'Pine Needles',
  '岩坡': 'Rocky Slope',
  '礁霧蜥黏液地（friction 0.22！）': 'Monitor Slime (μ=0.22!)',

  // Niches from world-gorge.js
  '北避潮石龕（+20m）': 'North Shelter Niche (+20m)',
  '中央避潮石龕（+20m）': 'Central Shelter Niche (+20m)',
  '南避潮石龕（+20m）': 'South Shelter Niche (+20m)',
  '東4號避潮石龕（+20m）': 'East #4 Shelter Niche (+20m)',
  '北避潮石龕': 'North Shelter Niche',
  '中避潮石龕': 'Central Shelter Niche',
  '南避潮石龕': 'South Shelter Niche',
  '東4避潮石龕': 'East #4 Shelter Niche',

  // Stairs from world-gorge.js
  '[E] 走塔內旋梯下到海門拱道（低潮堤道）': '[E] Take tower spiral stairs down to Seagate Arch (Causeway)',
  '[E] 走塔內旋梯登上海門城牆步道（+22m）': '[E] Climb tower spiral stairs to Seagate Rampart (+22m)',
  '[E] 走岩中石階下到海門城牆步道（+22m）': '[E] Take rock-cut steps down to Seagate Rampart (+22m)',
  '[E] 走岩中石階登上西崖牧道（+46m）': '[E] Climb rock-cut steps up to West Cliff Pasture (+46m)',

  // Chests, nodes, shrines, stories, facilities, boards, dummies from frozen files
  '鹽市後巷補給箱': 'Salt Market Alley Supply Chest',
  '棧橋頭轉角鐵箱': 'Boardwalk Corner Iron Chest',
  '斷崖北端鹽蝕寶箱': 'North Cliff Salt-Worn Chest',
  '鹽沼岸邊遺箱': 'Fen-Edge Forgotten Chest',
  '舊潮閘殘跡暗箱': 'Old Sluice Hidden Chest',
  '海閘前哨補給箱': 'Sluice Outpost Supply Chest',
  '北西古閘殘骸鐵箱': 'NW Ruins Iron Chest',
  '風車鹽田儲藏箱': 'Windmill Saltworks Stash',
  '南東岬角守燈箱': 'SE Cape Keeper’s Chest',

  '潮蝕沉鐵（退潮露出）': 'Tide-Worn Sunken Iron (Low Tide)',
  '粗鹽結晶簇': 'Coarse Salt Crystal Cluster',
  '峽灣厚殼貝': 'Thick-Shelled Fjord Clam',
  '崖風鹽晶': 'Cliff-Wind Salt Crystal',
  '風蝕鐵礦晶': 'Weathered Iron Ore Vein',
  '高崖海貝堆': 'High-Cliff Shell Heap',
  '霜白鹽晶簇': 'Frost-White Salt Cluster',
  '石龕旁鐵鹽礦': 'Niche-Side Iron-Salt Ore',
  '南龕潮間貝群': 'South Niche Tidal Clams',
  '鹹霧驅寒藥草': 'Brine-Mist Warming Herb',
  '海沼苦鹽草': 'Marsh Bitter-Salt Herb',

  '荒廢舊潮閘': 'Abandoned Old Sluice',
  '生鏽的青銅閘門卡在岩縫中，上面刻著舊時代的水位警線——這裡比現在的峽灣高出足足三公尺。': 'A rusted bronze gate wedged into the rock, marked with an old tide line three full meters higher than today’s fjord.',
  '斷裂的舊吊籠': 'Shattered Old Cable-Cage',
  '第一代懸索測試的殘骸。斷口整齊得不像是生鏽斷裂，倒像是強風中急剎扯斷了主索。': 'Wreckage from the first cableway trials. Too clean a break for rust—looks like an emergency brake snapped the main strand in a gale.',
  '翻覆的運鹽車': 'Overturned Salt Cart',
  '輪軸還卡著白色結晶鹽塊，車板上留著匆忙逃避怒潮時抓出的指痕，旁邊散落幾隻空鹽袋。': 'Salt crust jams the axle. Scratched finger marks line the wagon bed where someone bolted ahead of the bore, leaving empty sacks behind.',
  '廢棄鹽工棚': 'Abandoned Salters’ Shed',
  '棚頂還掛著褪色的紅布條——當年鹽工在這裡避過驟雨，牆上炭筆寫著：「鐘響兩聲就別下鹽灘」。': 'Faded red cloth still hangs from the eaves. Charcoal scrawled on the wall reads: "Two bells means stay off the flats."',
  '沉船肋骨': 'Shipwreck Ribs',
  '扭曲的松木船骨半埋進鹹泥裡，船底沾滿早已乾裂的白殼鹽霜。沒有人記得哪條船曾駛進過這座內陸峽灣。': 'Twisted pine ribs half-buried in brine mud, crusted in cracked salt. Nobody remembers a ship ever sailing this inland fjord.',
  '南岬舊洩水閘': 'South Cape Old Spillway',
  '早已堵塞的副洩水閘，閘輪覆滿海苔與鹽晶，據老鹽婦說這是封測時期留下的舊排水道。': 'A silted-up spillway choked with moss and salt crust. Old salters swear it’s a leftover drain from the beta test.',

  '索爾特崖鹽市集': 'Saltledge Salt Market',
  '鹽工休息棚（回復/存檔）': 'Salters’ Rest Shelter (Heal / Save)',
  '修理補給台': 'Repair & Sharpening Bench',
  '東岸渡口候船棚': 'East Cableway Waiting Shed',
  '峽谷中段觀測樁': 'Mid-Canyon Tide Marker',
  '高架木橋頭觀景台': 'Timber Bridge Overlook',
  '海門要塞・城牆步道': 'Seagate Fortress · Rampart Walk',
  '克萊斯戰前觀測點': 'Crassus Pre-Raid Lookout',
  '方向里程碑': 'Road Signpost',

  '距西岸布萊恩港約 70m、距北端沉潮海閘塔約 84m。注意腳下濕鹽苔石道極滑，急漲前請向東西避潮石龕靠攏。': 'About 70m from Brinehold and 84m from Sunken Sluice. Watch your footing on the slick moss causeway, and move toward the cliff niches before the surge.',
  '由此向北可遠眺錨石站營火、海門要塞與後方的沉潮海閘塔。木橋跨過海蝕凹洞，受強側風影響，下方灘地只在低潮時露出通行窗。': 'Anchorpost’s campfires, Seagate Fortress, and Sunken Sluice lie ahead. Expect strong crosswinds across the timber bridge; the flats below open only at low tide.',
  '腳下就是海門拱道，低潮時堤道從這裡穿過去。往北看得到沉潮海閘塔，往南是整條鹽峽、兩岸棧道與懸索吊籠。東端直通錨石站，西端的岩中石階通往西崖牧道。': 'Seagate Arch runs directly below—the low-tide causeway cuts right through it. Sunken Sluice stands to the north; the whole fjord and cableway stretch south. East leads to Anchorpost, west steps climb to the pasture.',
  '【戰前情報】守層 Boss「斷潮重螯・克萊斯」會把整座石閘廳打垮。引牠撞上完好的石柱，牠會跌倒露出破綻；海閘決堤後躲在石柱背面避浪；地板塌進潮井後牠會蛻殼，動作更快，但也更怕痛！': '[Raid Brief] Crassus the Tide-Breaker will bring the whole sluice hall down. Lure it into a standing column and it falls open; once the sea gate bursts, shelter from the waves behind the stone; when the floor drops into the tidal well it sheds its shell, faster but softer!',

  '路標：往西為懸索渡口（跨度 116m）｜往北為高架木橋 38m｜往東為採鹽曬場': 'Sign: West to Cableway (116m span) | North 38m to Timber Bridge | East to Salt Pans',
  '方向牌：↖ 高架木橋 22m → 北岬錨石站 102m ｜ ↓ 索爾特崖採鹽村 24m': 'Sign: ↖ Timber Bridge 22m → Anchorpost 102m | ↓ Saltledge 24m',
  '方向牌：↑ 高架木橋往錨石站 88m / 海閘塔 130m ｜ ↓ 索爾特崖 36m（橋上注意強側風）': 'Sign: ↑ Timber Bridge to Anchorpost 88m / Sluice 130m | ↓ Saltledge 36m (mind crosswinds)',
  '方向牌：↑ 錨石站 11m ｜ ← 海門城牆步道（穿過兩座城樓往西崖牧道；塔內旋梯可下到低潮堤道）': 'Sign: ↑ Anchorpost 11m | ← Seagate Rampart (to West Cliff Pasture; spiral stairs down to Causeway)',
  '里程碑：白殼鹽灘中段｜↑ 沉潮海閘塔 120m ｜ ↓ 鋼柱潮穴 118m': 'Milestone: Mid Crustflat | ↑ Sunken Sluice 120m | ↓ Rivet-Pillar Hollow 118m',
  '方向牌：↓ 城南農莊與鹽沼觀景臺（由東北方斷崖階梯經白殼鹽灘可抵達鹽沼藥草區）': 'Sign: ↓ South farms and the fen lookout (to reach the fen, take NE cliff stairs across Crustflat to reach the fen)',
  '方向牌：↑ 穿過海門拱道往沉潮海閘塔前庭（Boss 巢穴警告：斷潮重螯・克萊斯）': 'Sign: ↑ Through Seagate Arch to Sunken Sluice Forecourt (Boss Warning: Crassus the Tide-Breaker)',

  '[E] 閱讀方向牌': '[E] Read Signpost',
  '[E] 檢視潮位刻度柱／校準潮鐘': '[E] Check Tide Gauge / Calibrate Bell',
  '[E] 逛「索爾特崖鹽市集」快速補給': '[E] Browse Saltledge Market Bundle',
  '[E] 在「鹽工休息棚」休息回血並存檔': '[E] Rest & Save at Salters’ Shelter',
  '[E] 修理補給台（免費磨刃回滿耐久）': '[E] Repair Bench (Free Sharpening to 100%)',
  '[E] 查看東岸渡口候船班次表': '[E] Check East Cableway Timetable',
  '[E] 觀測峽谷中段潮線指引': '[E] Read Mid-Canyon Tide Guide',
  '[E] 眺望鹽峽全景與指引': '[E] View Fjord Overlook Guide',
  '[E] 從城牆上眺望鹽峽': '[E] Survey Fjord from Rampart',
  '[E] 檢視克萊斯戰前情報': '[E] Read Crassus Raid Brief',

  '老鹽婦・瑪琳': 'Old Salter Marin',
  '「索爾特崖曬出的粗鹽比主城便宜三成。想買煙燻魚排或鹽漬餌筐，直接點市集攤位就行啦！」': '“Coarse salt dried here at Saltledge runs thirty percent cheaper than in town. Need smoked fillets or crab bait? Just check the market stall.”',
  '候船管理員・托倫': 'Ferry Master Torren',
  '「吊籠跨過眼前這 116 公尺峽口只要十幾秒，不過陣風超過 14 m/s 瑪爾塔那頭就會拉紅旗停駛。」': '“Takes barely fifteen seconds for the cage to cross this 116-meter gap—unless gusts top 14 m/s. Then Marta runs up the red flag and locks the brake.”',

  '布萊恩港・公會懸賞佈告欄': 'Brinehold · Guild Bounty Board',
  '海風市集・公會任務佈告欄': 'Sea-Breeze Bazaar · Quest Board',
  '索爾特崖・委託佈告欄': 'Saltledge · Notice Board',
  '錨石站・攻略組前線看板': 'Anchorpost · Frontline Raid Board',
  '訓練木人・甲': 'Training Dummy A',
  '訓練木人・乙（重裝）': 'Training Dummy B (Armored)',
  '訓練木人・丙': 'Training Dummy C'
};

/** Translate a string that may come from a frozen module (exact lookup or dynamic wrapper). */
export function trFrozen(zh) {
  if (!isEn() || typeof zh !== 'string' || !zh) return zh;
  if (Object.hasOwn(FROZEN_EN, zh)) return FROZEN_EN[zh];
  let m;
  if ((m = zh.match(/^\[E\] 採集「(.+)」$/))) return `[E] Gather ${trFrozen(m[1])}`;
  if ((m = zh.match(/^\[E\] 開啟寶箱「(.+)」$/))) return `[E] Open Chest: ${trFrozen(m[1])}`;
  if ((m = zh.match(/^\[E\] 靠泊「(.+)」避潮祈安$/))) return `[E] Shelter at ${trFrozen(m[1])}`;
  if ((m = zh.match(/^\[E\] 調查「(.+)」$/))) return `[E] Inspect ${trFrozen(m[1])}`;
  if ((m = zh.match(/^\[E\] 與「(.+)」交談$/))) return `[E] Talk to ${trFrozen(m[1])}`;
  if ((m = zh.match(/^\[E\] 瀏覽「(.+)」$/))) return `[E] Read ${trFrozen(m[1])}`;
  if ((m = zh.match(/^\[E\] 攀爬鐵梯登上 (.+)$/))) return `[E] Climb Ladder to ${trFrozen(m[1])}`;
  if ((m = zh.match(/^(.+)（海拔 (-?\d+) m(・安全圈)?）$/))) {
    const placeName = Object.values(OUTER_PLACE_NAMES_EN).includes(m[1]) ? m[1] : trFrozen(m[1]);
    return `${placeName} (Elev. ${m[2]}m${m[3] ? ' · Safe Zone' : ''})`;
  }
  return zh;
}

/** Translate a shrine label or place name from world-fill / world-gorge. */
export function trShrineLabel(zh) {
  if (!isEn() || !zh) return zh;
  if (Object.hasOwn(FROZEN_EN, zh)) return FROZEN_EN[zh];
  return zh
    .replace('避潮小祠', 'Tide-Shelter Shrine')
    .replace('高崖避潮點', 'High-Cliff Refuge')
    .replace('東岸', 'East ')
    .replace('西岸', 'West ')
    .replace('北岬', 'North Cape ')
    .replace('南岬', 'South Cape ');
}

/* ---------------------------------------------------------------- core lore, items, skills, rumors, NPCs & quests */

export const CORE_ITEM_DESC_EN = {
  'item-f015-hemp-cleat-boots': 'Pine-tar hemp bindings with 4mm steel cleats. Holds traction at μ ≥ 0.56 on slick salt mud (0.34) and moss-slick stone (0.24).',
  'item-f015-brine-mist-coat': 'Resin-tanned fen-leather coat. Cuts knee-deep water drag from -25% down to -6% and clears vision in the salty fen mist.',
  'item-f015-salt-bath-oil': 'Coats steel against Floor 15’s 1.20× salt-spray corrosion (lasts 6h; extends to 24h once salt-bath tempering is unlocked).',
  'item-f015-smoked-fjord-fillet': 'Restores 380 HP and grants Warmth (+12% stamina recovery in water, rain, and mist).',
  'item-f015-tide-gauge-dial': 'Dual-ring mechanical tide pocket watch: tracks Brinehold water level alongside Sunken Sluice’s 9m 15s early surge.',
  'item-f015-tide-cleaver-falchion': 'Crassus Last Attack Bonus: natural blue-grey oxide finish (immune to salt rust) and +10% physical shell break.'
};

export const CORE_SKILL_DESC_EN = {
  sonic_leap: 'Low-stance leaping slash leaving a blue-white sonic wake.',
  rage_spike: 'Drop low and drive forward in a straight thrust that punches through shells.',
  vorpal_strike: 'Draw back at the shoulder, then unleash a long-reach crimson piercing thrust.',
  vertical_arc: 'Classic two-hit vertical cleave—downward chop followed by an upward rip.',
  horizontal_arc: 'Rapid left-right sweeping slashes covering a wide arc in front.',
  sharp_nail: 'Three feral claw-like fiery slashes in tight succession.',
  meteor_break: 'Body-check into a heavy overhead cleave with bonus damage against salt shells.',
  guard: 'Raise your blade for 70% damage reduction; blocking within 0.26s triggers Perfect Parry (zero damage + 30% Burst).',
  horizontal_square: 'Four rapid horizontal slashes tracing a glowing square before the final burst.',
  starburst_stream: 'A six-hit flurry of relentless slashes finishing in a five-pointed azure flare.'
};

export const CORE_RUMORS_EN = {
  rumor_1: {
    title: 'Rumor I: The Sixty-Second Heartbeat in the Steel Pillars',
    source: 'Solo Miners & Heinz’s Private Acoustic Notes',
    body: '“Wait until the tide drops below 0.2 meters and the wind dies flat. Press your ear to the thickest 8-meter riveted steel column in Rivet-Pillar Hollow. Beneath the retreating surf, once every sixty seconds on the dot, a deep thud shudders up through the iron—like colossal gears meshing underground. A drunk broker once muttered: a hundred-floor castle hanging in the sky has to have something turning underneath it, doesn’t it?”',
    hint: 'Tip: Foreshadows the exposed structural steelworks of Act VIII (Floor 80+). Stand quietly in Rivet-Pillar Hollow to hear the low pulse under the 68 Hz hum.'
  },
  rumor_2: {
    title: 'Rumor II: The Unnamed Smith Who Quenched a Blade in Brine',
    source: 'Brine-Smithy Row Apprentices & Floor 14 Veterans',
    body: '“Near the end of the beta, a blacksmith in scorched leather gloves—cursor hidden—stayed one night in Brinehold, then vanished onto White Crustflat carrying sky-crystal sand. At the next low tide, that sea-carved cleft on the west wall of Rivet-Pillar Hollow held a salt-bath forge that never rusted through a single high tide...”',
    hint: 'Tip: Part of Thread 1 (The Unnamed Forgemaster’s Five Prototype Blades: F014 → F015 → F033). Enter the west cleft of Rivet-Pillar Hollow at lowest tide (< 1.2m).'
  },
  rumor_3: {
    title: 'Rumor III: Wasn’t There a Fifth Salt Pillar in the Boss Room?',
    source: 'Former Beta Raiders',
    body: '“In the beta, a fifth, thicker salt pillar stood dead center in the Sunken Sluice Boss chamber. You could wedge Crassus behind it and circle safely all day. Come launch, it was gone—nothing left but shattered salt rubble and broken bronze chains on the north wall. Nobody brags about beta strats anymore.”',
    hint: 'Combat Note: Crassus charges in a straight line. Put a standing column behind you, step aside, and the crash leaves it open to a ×1.95 Break window!'
  }
};

export const CORE_NPC_EN = {
  ivo: {
    name: 'Ivo the Rope-Runner',
    role: 'Cable Courier & Cliff Rescuer (System Native)',
    catchphrase: '“The cage makes you wait. I don’t. If it’s urgent, catch me before I finish breakfast.”'
  },
  nerys: {
    name: 'Nerys the Bell-Keeper',
    role: 'Night Keeper of the Brinehold Tide Bell (System Native)',
    catchphrase: '“Before the bell, the water goes quiet. If you can’t hear that quiet, stay where I can hear you.”'
  },
  heinz: {
    name: 'Heinz the Tide-Listener',
    role: 'Floor Keeper @Lun8211 Avatar · Cartographer & Tide Notary',
    catchphrase: '“Stop staring at the tower hands and crouch by the steel pillars. The sea never lies—its pitch warns you first.”'
  },
  marta: {
    name: 'Marta the Cable-Master',
    role: 'West Cableway Chief Engineer (System Native)',
    catchphrase: '“Red flag means 14 m/s crosswinds. Offer me a million Col and I still won’t release that brake!”'
  },
  tobias: {
    name: 'Tobias the Salt Factor',
    role: 'Cloud-Sail Caravan Factor (F008 ↔ F015 ↔ F022)',
    catchphrase: '“Don’t treat life-skillers like scenery. Without our salt and anti-rust oil, the frontline’s blades wouldn’t last three tides.”'
  },
  klaus: {
    name: 'Klaus the Brine-Smith',
    role: 'Master Blacksmith of Brine-Smithy Row (System Native)',
    catchphrase: '“Plain water-quenched steel spots red after two days in this wind. To make high-carbon steel hold here, you tame it with salt.”'
  },
  lotti: {
    name: 'Lotti the Niche-Keeper',
    role: 'Shelter-Niche Inspector (Tier 2 Co-Creation · @bruceko)',
    catchphrase: '“Clearing can wait. Your way back can’t. Before you go down, tell me which niche you plan to climb out of.”'
  },
  felix: {
    name: 'Felix the Bazaar Merchant',
    role: 'Sea-Breeze Bazaar Overseer (S19 Shop)',
    catchphrase: '“Fresh stock every morning at Sea-Breeze Bazaar! Quick on your feet? I’ve got an urgent salt crate bound for Saltledge.”'
  },
  mina: {
    name: 'Mina the Apprentice Armorer',
    role: 'Sea-Breeze Bazaar Forge · Lighthouse Bell Request',
    catchphrase: '“They say the Great Lighthouse bell on the southeast cape harmonizes with the west cliff. Could you go ring it and test the resonance?”'
  },
  ingrid: {
    name: 'Ingrid the Millwright',
    role: 'Chief Engineer of Windmill Saltworks',
    catchphrase: '“All four brine-pumping mills have to match the fjord wind. Help me lock the governor valve right on the mark!”'
  },
  baron: {
    name: 'Captain Baron (DKB)',
    role: 'DKB Vanguard Shield Captain at Anchorpost',
    catchphrase: '“The old pressure valves in the NW ruins are haywire. Clear that heavy sentinel and reset the lamp-array lock!”'
  },
  otto: {
    name: 'Scout Otto',
    role: 'Brine-Mist Fen & Reef-Cove Scout',
    catchphrase: '“There’s a smuggler’s iron chest down at Reef-Cove Wharf. Crack its 1A2B lock and the salt stash is yours.”'
  },
  ren: {
    name: 'Vanguard Knight Ren (ALS)',
    role: 'ALS Northeast Raid Camp Commander',
    catchphrase: '“From this camp you can read the whole 8.6 km fjord. Whenever you’re ready, push west on the Sunken Sluice!”'
  }
};

export const CORE_QUEST_EN = {
  before_the_bell: {
    type: 'Main Arc',
    title: 'Before the Bronze Bell Tolls',
    giver: 'Heinz / Anchorpost Joint Raid',
    summary: 'During the Spring 2023 DKB × ALS joint raid era, verify the labyrinth’s 9m 15s early surge, balance the three mid-tower bronze winches, and defeat the 5-bar Floor Boss Crassus the Tide-Breaker.',
    objectives: [
      'Confirm the 18-minute release tide offset and 9m 15s early labyrinth surge with Heinz',
      'Enter Sunken Sluice Labyrinth at low tide and lock all 3 bronze winches (or pull the west pressure valve to flush the guard)',
      'Push open the upper bronze doors and defeat Crassus the Tide-Breaker to open Floor 16'
    ]
  },
  bell_listener: {
    type: 'Character Quest',
    title: 'The Bell-Listener of Brinehold',
    giver: 'Heinz the Tide-Listener',
    summary: 'Help blind ex-marine engineer Heinz drive three bronze resonance pipes across the fjord to lock down the 9m 15s early surge and earn the Calibrated Tide-Gauge Pocket Dial.',
    objectives: [
      'Drive Resonance Pipe #1 at mid White Crustflat',
      'Drive Resonance Pipe #2 at Rivet-Pillar Hollow entrance',
      'Drive Resonance Pipe #3 before Sunken Sluice North Gate (optionally mend East #4 Niche ladder)'
    ]
  },
  salt_convoy: {
    type: 'Cross-Floor Side',
    title: 'First Cage Across the Salt Crossing',
    giver: 'Marta & Tobias',
    summary: 'Two strands snapped on the south cable while 20 casks of fjord salt and smoked fillets risk spoiling. Escort Tobias’s convoy across low-tide flats (-15% permanent oil & food prices) or help Marta re-strand the cables (+25% speed, 16 m/s wind limit & lifetime free pass)?',
    objectives: [
      'Speak with Marta at the West Cableway or Tobias in Saltledge to learn about the standoff',
      'Branch A (Canyon Convoy): clear 3 crustaceans on White Crustflat; or Branch B (Re-Strand): bring Weathered Steel Ore ×2 & Fen Leather ×2 to Marta'
    ]
  },
  quench_seal: {
    type: 'Hidden Quest',
    title: 'The Forgemaster’s Seal in the Low-Tide Vault',
    giver: 'Klaus the Brine-Smith',
    summary: 'Connects the Floor 14 → 33 Unnamed Forgemaster thread. Gather 3 Tide-Worn Sunken Iron at low tide and slip into the Submerged Quench-Vault to rub the ancient stele and unlock 24h salt-bath tempering.',
    objectives: [
      'Gather 3 Tide-Worn Sunken Iron on White Crustflat at low tide (water ≤ 1.65m)',
      'Enter the Submerged Quench-Vault west of Rivet-Pillar Hollow at lowest tide (< 1.2m) to rub the stele (lure or slay the guardian)',
      'Return to Klaus on Brine-Smithy Row to unlock 24h Salt-Bath Tempering'
    ]
  },
  tide_niche_keeper: {
    type: 'Community Side (@bruceko)',
    title: 'Before the Bell, Mend the Ladder',
    giver: 'Lotti the Niche-Keeper',
    summary: 'All three +20m Shelter Niches flagged red at once, yet supplies only cover two and a half. Inspect South Niche’s chalk note, deal with Central Niche’s hermit crabs (by force or bait), and choose whether North or South Niche gets priority.',
    objectives: [
      'Inspect the empty supply crate in South Shelter Niche and read the chalk note',
      'Resolve the hermit crab nest in Central Shelter Niche (clear by force or relocate with Salted Crab Bait)',
      'Report to Lotti and choose full repair priority: North Niche (raiders) or South Niche (salters)'
    ]
  },
  bazaar_delivery: {
    type: 'Market Side',
    title: 'Express Salt Cargo from West Bazaar',
    giver: 'Felix the Bazaar Merchant',
    summary: 'Deliver Felix’s sealed crate of fine kiln-dried salt from Sea-Breeze Bazaar to Tobias in Saltledge for 650 Col and Anti-Rust Oil ×2.',
    objectives: [
      'Accept the express salt crate from Felix at Sea-Breeze Bazaar',
      'Deliver the crate to Tobias in Saltledge on the east cliff',
      'Report back to Felix to claim 650 Col and Salt-Bath Anti-Rust Oil ×2'
    ]
  },
  windmill_sync: {
    type: 'Mechanism Side',
    title: 'Windmill Brine-Pump Sync',
    giver: 'Ingrid the Millwright',
    summary: 'Head to East Terrace Windmill Saltworks and calibrate the brine-pump governor valve using the Timing Bar mechanism.',
    objectives: [
      'Speak with Ingrid at Windmill Saltworks',
      'Complete the Timing Bar calibration on the windmill governor valve',
      'Claim 800 Col, Smoked Fjord-Salt Fillet ×3, and Weathered Steel Ore ×3'
    ]
  },
  ruin_valves: {
    type: 'Ruins Side',
    title: 'NW Ruins Pressure-Valve Array',
    giver: 'Captain Baron (DKB)',
    summary: 'Deal with the heavy sentinel at NW Old Sluice Ruins and solve the 3×3 Lights Out pressure-valve lock.',
    objectives: [
      'Accept the mission from Captain Baron at Anchorpost',
      'Head to NW Old Sluice Ruins, bypass or defeat the sentinel, and solve the lamp array',
      'Claim 1,100 Col and Bronze Gear Core ×2'
    ]
  },
  smuggler_vault: {
    type: 'Puzzle Side',
    title: 'Smuggler Vault at Reef-Cove',
    giver: 'Scout Otto',
    summary: 'Track down the smuggler’s iron cipher chest at Reef-Cove Wharf and crack its 3-digit 1A2B lock.',
    objectives: [
      'Speak with Scout Otto near Brine-Mist Fen',
      'Crack the 1A2B cipher chest at Reef-Cove Wharf',
      'Claim 950 Col and Salt-Bath Anti-Rust Oil ×2'
    ]
  },
  twin_beacon: {
    type: 'Exploration Side',
    title: 'Harmonic Chime of the Twin Beacons',
    giver: 'Mina the Apprentice Armorer',
    summary: 'Climb to the SE Cape Great Lighthouse—the highest lookout on the disc—and ring the 4-tone Sequence bell chime.',
    objectives: [
      'Speak with Mina at Sea-Breeze Bazaar',
      'Climb the SE Cape Great Lighthouse and complete the 4-tone sequence chime',
      'Earn 1,200 Col and the title "Twin-Cape Tide Listener"'
    ]
  }
};

/* ---------------------------------------------------------------- outer disc 53 place notes */

export const OUTER_PLACE_NOTES_EN = {
  market: 'Timber salt market bolted to the east cliff. Merchant boats work the tides, and every 18-meter watermark is notched into the pilings.',
  plaza: 'Stone roundabout at the foot of the cable tower where four highland roads meet around the fountain.',
  saltworks: 'Stepped brine pans along the canyon floor—every rake has to come up the cliff before the third bell.',
  cave: 'Amber salt cavern hollowed into the cliff where supply brokers and raid squads trade between glowing pillars.',
  whitefold: 'Sheep graze through salt frost here; their wool weaves the harbor’s storm coats.',
  oatrow: 'Wind-swept oat hill with old fishing nets weighted across the stacks so gales won’t lift them.',
  ebbchapel: 'A quiet chapel that tolls only at low tide, keeping a lamp lit for everyone who never climbed back up.',
  charcoal: 'Charcoal burners tend earthen kilns here, sending dense hardwood charcoal down to the cliff smithies.',
  oldsluice: 'An older sluice gate than the harbor itself, its iron gears frozen at one forgotten high-water notch.',
  windrow: 'A line of ridge mills whose turning sails tell the fishermen what the wind is really doing.',
  bellstones: 'Standing stones in a ring that hum with the surf—the deeper the tone, the closer the flood.',
  northpass: 'Watchtower on the northern pass with a clear sightline to the beacon atop the labyrinth.',
  shepherd: 'The highest shepherd’s hut on the disc; the hearth never goes out, guiding anyone lost in cloud.',
  basaltpit: 'Columnar basalt quarried straight from the ridge—every breakwater and seagate block came from here.',
  ropewalk: 'A two-hundred-pace rope gallery where the hemp cores for the fjord cables are laid and twisted.',
  fenstilt: 'Stilt village over the misty marsh; neighbors visit by skiff and notch each year’s peak tide on their doorsills.',
  reedhut: 'A reed-cutter’s cottage—roof, walls, and watertight baskets all woven from the same marsh bed.',
  quenchyard: 'An abandoned sunken-iron smithy where an unclaimed sword blank still rests in the quench trough.',
  orchard: 'Low stone walls shelter apple trees from the salt wind; the tart, slightly salty fruit makes Brinehold’s best pies.',
  apiary: 'Woven skeps along a heather slope, selling dark heather honey beside the smokehouse racks.',
  swbeacon: 'Southwest headland light; lined up with the Great Lighthouse, it marks the safe channel out.',
  herring: 'Drying racks run right down to the water, smokehouse chimneys never stop, and the shoreline is prime fishing.',
  tidegraves: 'Resting place for those who missed the third bell; every headstone faces the cliffside niches.',
  rivetpost: 'A forward watchpost bolted from DKB iron plates and ALS rivets, watching the canyon’s eastern approach.',
  southgate: 'Fortress guarding the fjord’s sea mouth; when the iron portcullis drops, the whole canyon hears it.',
  selight: 'Brightest lighthouse on Floor 15, its lantern lens ground from a single block of clear salt crystal.',
  pinevale: 'Highland timber village that turns straight pines into ship masts and babies’ cradles alike.',
  sawmill: 'Waterwheel-driven gang saws ripping floated logs into fresh catwalk planks.',
  hunters: 'Trappers’ camp with Cable-Osprey feathers drying beside the tanning racks.',
  saltinn: 'Mid-road coaching inn on the salt trail—mules sleep downstairs, travelers upstairs.',
  terracefarm: 'Stone-walled hillside terraces fed by water channels cut off the sawmill creek.',
  barrow: 'Grassy burial mound of the canyon’s first settlers, its stone door facing sunrise.',
  gullcliff: 'Tens of thousands of seabirds nest on these ledges—and lift off together before every surge.',
  eastmill: 'Eastwind Mill grinds wheat for half the eastern shore and coarse salt for the pans.',
  pineshrine: 'Small wayside shrine under a pine bough arch; its wind chime rings only for a west wind.',
  cliffwalk: 'Northern trailhead of the cliffside catwalk where travelers check buckles and safety lines.',
  saltmine: 'Crystalline veins glow faintly on their own here, letting miners work without burning lamp oil.',
  vanguard: 'Frontline raid camp split into blue DKB tents and green ALS tents around one shared map table.',
  lakewatch: 'Observatory above Labyrinth Lake logging the sluice tower’s water level every day.',
  labferry: 'Last boat landing before the labyrinth; the ferryman only ever charges for the trip out.',
  eastfold: 'Eastcliff pasture raising draft horses—when red flags stop the cages, they haul the freight.',
  beaconhill: 'When this fire basket lights, Anchorpost bars its gates within three minutes.',
  tidegauge: 'Oldest measuring station in the gorge, with a brass ruler gaining a higher notch every year.',
  westlookout: 'Western suspension tower—the first anchor carrying the cable-cages out over the drop.',
  southfarm: 'Cabbages thrive behind these windbreak walls even in the coldest month.',
  cloudfarm: 'Highest farm on the disc, where morning clouds settle right along the furrow ridges.',
  driftcamp: 'Beachcombers’ camp built from flipped hulls and salvaged timber.',
  saltersrow: 'Salt-workers’ cottages shoulder to shoulder, white sacks stacked beside every door.',
  rimfold: 'Pasture along the cliff rim where every sheep wears a bell—if one stops ringing, someone’s fallen.',
  windgap: 'Gale-battered mill that swaps its torn canvas sails three times a year and passes the scraps on for tents.',
  cragshrine: 'Tiny shrine perched over the drop where travelers leaving the valley look back one last time.',
  eastrim: 'Eastern rim lookout facing the salt pans, waving the white and red evacuation flags.',
  ambermine: 'Salt pit yielding honey-tinted crystals—rumored to hold the color of an ancient sea.'
};

/* ---------------------------------------------------------------- outer disc 53 folk & roles */

export const DISC_ROLE_EN = {
  guard: 'Guard',
  merchant: 'Merchant',
  farmer: 'Farmer',
  porter: 'Porter',
  elder: 'Elder',
  matron: 'Townswoman',
  fisher: 'Fisher',
  walk: 'Passerby',
  buyer: 'Customer',
  crowd: 'Local',
  kid: 'Child',
  cook: 'Cook',
  salter: 'Salter'
};

export const DISC_TIDE_LINES_EN = [
  'Bell just rang and the water’s up. Heading down now isn’t brave—it’s forgetting how to read a chart.',
  'Valley floor’s open. Go now if you’re going, and turn back at the first bell.'
];

export const FOLK_EN = {
  market: ['Audrey', 'Wharf Weighmaster', '“Out here, a scale matters more than a sword. A sword slips once; a crooked scale steals for life.”', ['That white line on the piling? Last year’s high tide. Water’s already passed it.', 'Check the crystal corners when buying salt—rounded edges mean it got soaked.']],
  plaza: ['Little Pip', 'Fountain Kid', '“Shhh—don’t say your wish out loud when you toss the coin, or it won’t count!”', ['All four roads start here. Get lost, just follow the sound of water back.', 'If the cableway flag’s red, grab a drink before you wait.']],
  saltworks: ['Freya', 'Saltworks Foreman', '“First bell, pack the rakes. Second bell, haul the salt. Still in the pans at the third bell? I’ll drag you out myself.”', ['You get four low-tide hours to scrape it clean. Slow hands only rake seawater.', 'Don’t step on the middle of the dike—it’s hollow underneath.']],
  cave: ['Rowan', 'Salt Cavern Lamp-Keeper', '“These crystal pillars breathe. Brighter means rising tide, dimmer means ebb—half a quarter-hour ahead of the bell.”', ['Raiders don’t buy potions down here. They buy the nerve to come back.', 'Nobody dares chip that biggest pillar near the roof.']],
  whitefold: ['Greta', 'Whitefold Shepherd', '“Sheep beat the bell every time. Moment they press against the stone wall, you head uphill.”', ['Shearing season’s coming—coat orders are already backed up to Floor 8’s caravans.', 'That white dust on the ewes isn’t frost. It’s salt.']],
  oatrow: ['Hanno', 'Oatrow Farmer', '“Oats worry about wind, salt, and birds. People are worse—we worry about running out of oats.”', ['Weighing stacks down with old nets? My granddad’s trick.', 'Short stalks this year. Wind’s been mean.']],
  ebbchapel: ['Alois', 'Ebbtide Lamp-Keeper', '“I don’t pray for folks. I just keep a lamp lit for the ones who never climbed back. As long as it burns, the road’s still open.”', ['This chapel only tolls once, right at low tide.', 'Watch your step—those are names carved under the lamp bases.']],
  charcoal: ['Bruno', 'Charcoal Burner', '“Never rush a fire. A hurried burn gives you ash, not charcoal.”', ['Klaus only buys my charcoal. Says anybody else’s throws sparks in his face.', 'White smoke from the kiln is steam. Blue smoke means it’s done right.']],
  oldsluice: ['Wolf', 'Ruins Surveyor', '“This sluice is older than Brinehold. Funny part? Its gear teeth bite north.”', ['The notch where the gear froze is eighteen meters on the dot.', 'Don’t pull that lever. Nobody knows what it’s still hooked to.']],
  windrow: ['Emilie', 'Windrow Miller', '“Sails turning slow? Boats stay in harbor. Turning fast? Definitely stay in harbor.”', ['Millstones need redressing once a year.', 'Duck when a sail shadow sweeps the road.']],
  bellstones: ['Egil', 'Stone-Ring Watcher', '“Put your palm on the stone. The cold is rock. The shiver is the sea.”', ['Shortest stone sings the lowest note. Don’t underestimate it.', 'At night this ring hums all by itself.']],
  northpass: ['Sigurd', 'North Pass Captain', '“You can see the labyrinth tower from here. Seeing it and reaching it are two different things.”', ['We top up the fire basket with charcoal every four hours.', 'Every squad heading north logs a headcount first.']],
  shepherd: ['Old Ewan', 'Highland Shepherd', '“Keep the hearth lit, leave the latch off. Only two rules up on this ridge.”', ['When clouds roll under your boots, wait before heading down.', 'A sheep bell carries two kilometers up here.']],
  basaltpit: ['Kaspar', 'Quarry Foreman', '“Basalt splits into columns all on its own. We just ask it to stand somewhere else.”', ['Treadwheel crane takes four men in step—miss a beat and the rock laughs at you.', 'Three thousand columns went into the Seagate. I remember every last one.']],
  ropewalk: ['Rosa', 'Ropewalk Forewoman', '“Two hundred paces to lay a rope. Somebody sneezes halfway, we start over.”', ['We twist the hemp core here; Marta handles the forged steel wire.', 'Pine tar never washes out. You stop smelling it eventually.']],
  fenstilt: ['Torben', 'Old Marsh Boatman', '“Notches on the doorsill climb higher every year. The marsh doesn’t lie—it just talks slow.”', ['Thick fog? Follow the ducks.', 'These stilts are spliced new. The old posts are still under the mud.']],
  reedhut: ['Sylvie', 'Reed-Cutter', '“Cut the reeds and they grow back; roof leaks and you patch it. That’s a life.”', ['Always cut before the reeds tassel out.', 'Weave a basket tight enough and it’ll hold drinking water.']],
  quenchyard: ['Hilde', 'Sunken-Iron Caretaker', '“Someone else’s blade is still steeping in that trough. I’m too scared to pull it out, and too stubborn to leave.”', ['The hearth’s stone cold, yet the quench trough never freezes.', 'Sunken iron rings like a bell when you tap it.']],
  orchard: ['Matilda', 'Salt-Wind Grower', '“Apples taste better with a pinch of salt in the skin. Plain sweet gets boring fast.”', ['Stone walls aren’t for thieves—they’re for the wind.', 'Cider waits for the first frost.']],
  apiary: ['Eve', 'Heather Beekeeper', '“Bees don’t care for salt, and they don’t care for people in a hurry.”', ['Heather honey runs dark. Don’t mistake it for syrup.', 'Always face straw skeps southeast.']],
  swbeacon: ['Brandt', 'SW Cape Keeper', '“My lamp’s small, sure—but it sits in the right spot.”', ['Line both lights up and you’re dead center in the channel.', 'Foggy nights mean ringing the bell till your wrists go numb.']],
  herring: ['Ingeborg', 'Herring Bay Smoker', '“One hundred twenty fish per rack. I can count ’em blindfolded—and lately I’m coming up short.”', ['Alder wood only for proper smoking.', 'Cats? There aren’t any cats out here. That’s what’s weird.']],
  tidegraves: ['Olga', 'Graveyard Keeper', '“Every stone faces the cliff niches. Next time the tide rolls in, they’ll know which way to run.”', ['I wipe down the nameless stones too.', 'Lamp oil comes down from Ebbtide Chapel.']],
  rivetpost: ['Dieter', 'Rivet Post Sentry', '“DKB brought the iron plates, ALS brought the rivets. Hammered together, they actually stop a lobster.”', ['Hear clicking in the dark? Check around your boots first.', 'Supply wagon rolls through every three days.']],
  southgate: ['Gerhard', 'South Seagate Commander', '“Takes ninety seconds to drop the iron gate. So we start worrying ninety seconds early.”', ['Those two statues over the arch—the left one has no name.', 'Waves hit heavier out at the sea mouth than inside the gorge.']],
  selight: ['Elsa', 'Lighthouse Lens-Keeper', '“Lens is ground from one solid crystal of salt. Thins down a ring every year.”', ['Two hundred sixteen steps. I climb them twice a day.', 'Our beam reaches all the way to the labyrinth’s shadow.']],
  pinevale: ['Rasmus', 'Pinevale Elder', '“Same pine builds masts and cradles. One sends folks out; the other waits for them home.”', ['Smell pitch long enough and you start missing home.', 'Not a single iron nail in that timber chapel.']],
  sawmill: ['Nils', 'Sawmill Foreman', '“Fast water means a fast saw. Our only job is keeping the log straight.”', ['Logs float down the creek faster than a man can walk.', 'Watch the sawdust—slicker than wet clay.']],
  hunters: ['Vera', 'Hunters’ Camp Captain', '“Cable-Ospreys go dead quiet right before they stoop. Silence is their war cry.”', ['A flight feather makes the best wind gauge you’ll ever own.', 'Tan a hide three times—skip one and it’ll reek forever.']],
  saltinn: ['Bettina', 'Salt-Road Innkeeper', '“Mules downstairs, guests upstairs. Mules don’t snore, so downstairs is quieter.”', ['Day and a half from here to the Seagate.', 'Pinch of amber salt in the stew—keep that to yourself.']],
  terracefarm: ['Jorn', 'Terrace Farmer', '“My dad built twelve walls, I built nine. Mountain’s still taller.”', ['Water channel splits off the sawmill creek.', 'Never pull grass out of the wall seams—it holds the stone.']],
  barrow: ['Finn', 'Barrow Fire-Keeper', '“The first settlers sleep under that turf. Picked this hill so they could watch the whole canyon.”', ['Sunlight only hits that stone door one day a year.', 'Night fire’s for them, not me.']],
  gullcliff: ['Bia', 'Seabird Spotter', '“Once the birds lift off, you’ve got forty-five minutes.”', ['Don’t touch the eggs. Seriously, don’t.', 'White streaks on the rock aren’t salt. You get the idea.']],
  eastmill: ['Gustav', 'Eastwind Miller', '“Wheat stones don’t touch salt, and salt stones never touch wheat.”', ['Half the east shore’s bread starts right here.', 'Dead calm day? That’s when I catch up on sleep.']],
  pineshrine: ['Julia', 'Pine-Shadow Sweeper', '“West wind makes the chime ring. Any other wind, it ignores.”', ['We swap in fresh pine boughs on the arch every year.', 'Leave the moss on the stones alone.']],
  cliffwalk: ['Max', 'Catwalk Inspector', '“Buckles, knots, boot soles. All three checked before you head north.”', ['Creaking planks are fine. It’s the silent one that snaps.', 'Don’t look down—look across at the far cliff.']],
  saltmine: ['Greta Holm', 'Salt-Mine Foreman', '“Lamps are for finding the tunnel. Glowing clusters are for losing track of time.”', ['Don’t chip the glowing ones—break ’em and they go dark.', 'Mine rails run straight; it’s the mountain that bends.']],
  vanguard: ['Leo', 'Vanguard Camp Scribe', '“Two guilds, one map, three ways to draw it. My job is keeping them from swinging at each other.”', ['Blue tents are DKB, green are ALS.', 'Battering ram’s still short one axle.']],
  lakewatch: ['Josef', 'Labyrinth Lake Watcher', '“The sluice floods nine minutes fifteen seconds early. People paid with their lives for that number.”', ['Lake ripples even when there isn’t a breath of wind.', 'We’re on volume seven of the tide ledger now.']],
  labferry: ['Charon', 'Labyrinth Ferryman', '“I only charge going over. Coming back? Make it out alive and you ride free.”', ['Those gouges in the hull aren’t from rocks.', 'Last boat shoves off before the second bell.']],
  eastfold: ['Marten', 'Eastcliff Rancher', '“Soon as the cableway stops, my draft horses clock in.”', ['Black sheep have awful tempers and the finest wool.', 'That round stone tower? Built for pirates—assuming there ever were any.']],
  beaconhill: ['Sophie', 'Beacon Hill Watcher', '“Light that basket and Anchorpost shuts in three minutes. That’s why I never play with fire.”', ['Hardest job up here is just keeping kindling dry.', 'You can spot two other beacons from this ridge.']],
  tidegauge: ['Viktor', 'Tide-Gauge Recorder', '“Brass ruler climbs another notch every year. Last year I carved three.”', ['Painted boards above water are for boats. The ones below are for me.', 'Heinz sends someone over to sync watches every morning.']],
  westlookout: ['Hans', 'West Cable Operator', '“Cage sways once over mid-canyon—that’s just the main cable catching its breath.”', ['Overweight? Take it up with Marta.', 'Red flag goes up, nobody rides. No exceptions.']],
  southfarm: ['Annika', 'Southcliff Grower', '“Cabbages grow best behind a windbreak wall. Same goes for people.”', ['Only farm up here that still harvests in winter.', 'Sheep love cabbage. Sheep are not allowed near the cabbage.']],
  cloudfarm: ['Hilda', 'Cloudfoot Mist-Harvester', '“Stretch a net in the wind and pull two buckets by dawn. Clouds are the honestest well around.”', ['Shake the mist nets clean before sunrise.', 'Up here, weather climbs from below.']],
  driftcamp: ['Jonah', 'Beachcomber', '“When the sea gives something back, it never tells you who owned it.”', ['Flip a hull over, it’s a roof. Flip it back, it’s a boat.', 'Every face on that totem pole washed ashore.']],
  saltersrow: ['Doro', 'Salters’ Row Steward', '“Count the salt sacks by a door and you’ll know if that house smiled today.”', ['Every kid’s first rake has a short handle.', 'That white stripe on the wall foundation isn’t paint.']],
  rimfold: ['Lina', 'Rimfold Shepherdess', '“When a bell stops ringing, someone went over the edge. So I never stop listening.”', ['Sheep queue up on narrow ledges by themselves. People don’t.', 'Sweetest grass grows right on the rim. That’s the whole problem.']],
  windgap: ['Oskar', 'Windgap Miller', '“Three sets of sailcloth a year. Old rags make tents; new canvas gets shredded by the gap.”', ['Wind twists sideways right through the pass.', 'Brake block’s smoking again—smell that?']],
  cragshrine: ['Jakob', 'Cragside Hermit', '“Everyone leaving the valley looks back here. My job is remembering their faces.”', ['Railings are new. Don’t ask what happened to the old ones.', 'Small bell, sure, but the gorge amplifies it.']],
  eastrim: ['Kaitlyn', 'East Rim Signal-Watcher', '“Two flags: white means clear to go down, red means climb now.”', ['Salt crews watch my flags, not the sky.', 'Hold a pole long enough and you start feeling like one.']],
  ambermine: ['Dominik', 'Amber Salt Broker', '“Honey-colored salt sells gram for gram with silver. Why? Because nobody can explain why it’s honey-colored.”', ['Keep any chunk with bubbles inside—that air’s older than all of us.', 'Never cross the wooden bridge three at a time.']]
};

/* ---------------------------------------------------------------- outer disc 17 quests */

export const DISC_QUESTS_EN = {
  disc_chapel_lamps: {
    type: 'Character Side',
    title: 'The Lamp for Those Who Never Came Back',
    summary: 'Lamp-Keeper Alois keeps three lamps lit for people who never returned from the canyon. He wants their nameplates carried to the graveyard—yet one plate matches no grave.',
    ask: '“Three nameplates, three lamps. My knees won’t make the walk south anymore. Would you carry them to the graveyard for me?”',
    rewardTitle: 'Friend of the Lamp-Keeper',
    steps: [
      { label: 'Place nameplate & light lamp', obj: 'Place all three nameplates at Tide-Claimed Graveyard', say: ['“Mali Creek. Salter.” The lamp catches flame.', '“Peter Creek. Salter.” The lamp catches flame.', '“Jonah Creek.” The earth behind this stone was never turned.'] },
      { obj: 'Ask Graveyard Keeper Olga about the third stone', say: '“Jonah’s grave is empty. That rope was cut clean from above. Word is there’s a beachcomber down at Driftwood Camp who never gives a last name.”', act: 'Check Driftwood Camp' },
      { obj: 'Find Beachcomber Jonah at Driftwood Camp', say: '“...So you brought the plate. I cut it. Three of us on one frayed line—it wouldn’t hold. Mali yelled at me to cut, so I did. How am I supposed to walk back and face that lamp?”', act: 'Pocket the plate and return to the chapel' },
      { obj: 'Return to Ebbtide Chapel and decide what to tell Alois', say: '“All three lit? ...You’ve got the look of someone holding something back.”', opts: [
        { t: 'Tell him Jonah is alive', sub: 'The third lamp goes out; the chapel sends someone south to bring him home', toast: 'Alois stands silent a long moment, then blows out the third lamp himself. “Best flame I’ve put out all year.”' },
        { t: 'Let the lamp keep burning', sub: 'Keep Jonah’s secret; he sends a gift of worn cord', toast: '“Then let it burn. A lamp doesn’t care where the one it waits for is.” A polished length of rope arrives from Driftwood Camp.' }
      ] }
    ]
  },
  disc_lost_bells: {
    type: 'Search Side',
    title: 'Three Bells Missing on the Rim',
    summary: 'Three sheep wandered off Rimfold Pasture. Lina knows every bell by ear, but the gale keeps her back from the cliff edge.',
    ask: '“Three bells—one behind the hay, one by the road, and one... faint and far. Could you track them down for me?”',
    steps: [
      { label: 'Follow the sheep bell', obj: 'Follow the bells to find all three sheep around Rimfold Pasture', say: ['A chewing muzzle pokes out behind the haystack. One.', 'This one jammed its head in a wheelbarrow and blames you. Two.', 'The third bell hangs caught in a rock crack—no sheep, just tiny hoofprints climbing uphill.'] },
      { obj: 'Follow the tracks up to Old Ewan’s hut', say: '“Little thing walked right through my door last night and curled by the hearth. Mother must’ve gone over the edge. Barely two months old.”', act: 'Tell Lina' },
      { obj: 'Return to Lina and decide where the lamb stays', say: '“Climbed all that way by itself... Should we bring it back down?”', opts: [
        { t: 'Bring the lamb home to Rimfold', sub: 'Lina ties its mother’s low-toned bell around its neck', toast: 'That old bell rings deep and carries a long way in the wind.' },
        { t: 'Let it stay up on the mountain', sub: 'Old Ewan’s quiet hut gains one soft sheep bell', toast: '“Hearth stays lit, latch stays off,” Old Ewan says. “One more doesn’t change a thing.”' }
      ] }
    ]
  },
  disc_bellstones: {
    type: 'Mechanism Side',
    title: 'The Stones Know First',
    summary: 'The standing stones hum ahead of every rising tide. Egil swears they beat the bell tower—if only someone would write what the stones say into the official charts.',
    ask: '“Tap them in order and they’ll sing back the pitch of the next flood. Write it down and take it to that stubborn old clerk at the tide-gauge station.”',
    steps: [
      { title: 'Tide-Bell Standing Stones (Sequence)', label: 'Strike the standing stones', obj: 'Strike the Tide-Bell Standing Stones in sequence' },
      { label: 'Log the resonant pitch', obj: 'Copy the stones’ resonant frequency into the logbook', say: ['Sixty-eight hertz, tail curling upward—dead match with Rivet-Pillar Hollow, and four full minutes earlier.'] },
      { obj: 'Bring the reading to Viktor at Old Tide-Gauge Station', say: '“Stones? ...Hold on.” The old man flips through a thirty-year-old ledger and freezes on one page. “My master logged the exact same numbers. I always thought he misread it.”', act: 'Ask him to add the stones to the tide chart' },
      { obj: 'Report back to Egil at the stone ring', say: '“They put it in? Under what column? ...‘Empirical Observations.’ Hmph. Beats ‘Folklore.’”', act: 'Collect reward' }
    ]
  },
  disc_sailcloth: {
    type: 'Workshop Side',
    title: 'Canvas for the Wind Gap',
    summary: 'Windgap Mill lost another sail to last night’s gust. Fresh canvas waits at the Ropewalk, the Raid Camp wants the torn scraps, and the wooden brake jammed solid.',
    ask: '“Lock those sails down first or whoever climbs up gets tossed. Then run to the Ropewalk—Rosa owes me a bolt of canvas.”',
    steps: [
      { title: 'Windgap Mill Brake (Timing Bar)', label: 'Throw the wooden brake', obj: 'Time the wooden brake to halt the mill sails' },
      { obj: 'Pick up fresh canvas from Rosa at the Ropewalk', say: '“Oskar remembered, did he? Here’s the cloth—double-hemmed the edges. Tell him to quit blaming ‘big wind.’ When is the Wind Gap ever calm?”', act: 'Shoulder the canvas' },
      { label: 'Fit the new sailcloth', obj: 'Return to Windgap Mill and rig the fresh canvas', say: ['The moment the fresh canvas catches the wind, the whole mill draws a deep breath.'] },
      { obj: 'Deliver the torn old canvas to Raid Vanguard Camp', say: '“Just in time for that leaking tent.” Leo flips the cloth and spots the mill stamp. “DKB and ALS argued over that roof for two days, and a miller settled it.”', act: 'Accept thanks' }
    ]
  },
  disc_unclaimed_blade: {
    type: 'Smithing Side',
    title: 'The Blade Nobody Came For',
    summary: 'An unfinished sword blank sits in Sunken-Iron Forge’s quench trough with an old note: “Wait for its owner.” Neither owner nor smith ever came back, and Hilde can’t bring herself to touch it.',
    ask: '“I stopped counting how long it’s soaked. To wake it up, we need Bruno’s hardwood charcoal and cold brine drawn at lowest tide.”',
    steps: [
      { obj: 'Ask Bruno at Charcoal Burners’ Camp for hardwood charcoal', say: '“For the old forge? ...That blade’s still in the trough? Take a sack—no charge. Last time the old smith bought charcoal here, he said he was waiting on somebody too.”', act: 'Carry the charcoal' },
      { label: 'Kindle the forge hearth', obj: 'Light the forge hearth with hardwood charcoal', say: ['Blue smoke clears and the hearth settles into an even orange glow. Hilde whispers, “It sounds happy.”'] },
      { label: 'Draw the blank at low tide', obj: 'Wait for tide under 1.7m and lift the sword blank from the trough', say: ['Not a speck of rust. Near the tang sits half of a worn-down maker’s mark.'] },
      { obj: 'Decide the blade’s fate with Hilde', say: '“The owner isn’t coming, are they? So... what do we do with it?”', opts: [
        { t: 'Finish it for the raid frontline', sub: 'The blade goes into battle, carrying its quiet stamp', toast: 'The final hammer blow sets the whole shop humming. Someone will carry this steel onto Floor 16.' },
        { t: 'Hang it on the wall, stamped “Wait”', sub: 'Hilde keeps waiting and copies the salt-bath recipe for you', toast: '“Just because they don’t come doesn’t mean the waiting meant nothing.” Hilde keeps the hearth burning till dawn.' }
      ] }
    ]
  },
  disc_missing_herring: {
    type: 'Investigation Side',
    title: 'The Short Count on the Racks',
    summary: 'Seven fish vanish off Ingeborg’s drying racks every day—no tracks, no dropped scales, knots untouched. She suspects her apprentice; he suspects ghosts.',
    ask: '“I don’t accuse without proof. You’ve got sharp eyes—check the three racks coming up short and tell me who’s behind it.”',
    steps: [
      { label: 'Inspect drying rack', obj: 'Check three drying racks along Herring Bay', say: ['Knots untouched—pulled straight out from above.', 'A long grey-white feather caught on the top beam, slick with fish oil.', 'Every rack is missing only the outermost row—and only the fattest fish.'] },
      { obj: 'Show the feather to Bia at Seabird Cliff', say: '“Cable-Osprey primary feather. ...Wait, seven fish a day? One bird can’t eat that much. There’s a nest on the ledge with five mouths waiting.”', act: 'Bring the truth back' },
      { obj: 'Report back to Ingeborg and decide what to do', say: '“A hawk? Untying my knots? ...No, didn’t even touch them. Better hands than my apprentice.”', opts: [
        { t: 'Leave seven fish on the outer rack daily', sub: 'The osprey leaves the rest alone—and chases off the gulls', toast: 'From the next morning on, no gull dares near Herring Bay. Ingeborg books seven fish a day under “Security.”' },
        { t: 'Cover the racks with reed mats', sub: 'Sylvie’s mats keep every fish safe', toast: 'The reed covers trap even richer smoke. The osprey goes back to hunting the surf.' }
      ] }
    ]
  },
  disc_three_letters: {
    type: 'Courier Side',
    title: 'Three Letters from the Rivet Post',
    summary: 'Dieter’s watch rotation slipped three weeks past due. His three letters need to head south and east, while the supply cart only runs north.',
    ask: '“One for my instructor, one for my sister, and one... for someone I owe a meal. Could you run them for me?”',
    steps: [
      { obj: 'Deliver the first letter to Gerhard at South Seagate Fortress', say: '“‘Report: pupil still alive.’ ...Kid still can’t spell.” The commander folds it neatly inside his breastplate.', act: 'Head to the next stop' },
      { obj: 'Deliver the second letter to Pinevale Hamlet', say: '“His sister sailed up to Floor 12. I’ll keep it safe for her.” The elder eyes the seal. “Tell him the cradle’s still here—never sold it.”', act: 'Head to the next stop' },
      { obj: 'Deliver the third letter to Bettina at Salt-Road Coaching Inn', say: '“One meal? He owes me four.” Bettina reads the note, ears turning pink, and wraps a huge meat pie. “Take him this. Tell him it makes five.”', act: 'Carry the pie back to Rivet Post' },
      { obj: 'Return to Dieter at Rivet Post', say: '“Sh-she said what? ...Number five?” Dieter hugs the still-warm pie and stands straighter at his post than anyone in the canyon.', act: 'Accept thanks' }
    ]
  },
  disc_ninety_seconds: {
    type: 'Mechanism Side',
    title: 'Ninety Seconds Before the Gate',
    summary: 'South Seagate’s iron portcullis should drop in ninety seconds flat—yesterday it took a hundred and ten. Gerhard wants those twenty seconds back before the next spring tide.',
    ask: '“Twenty seconds is enough for a whole wave to walk right in. The counterweight lamps are all out of whack—help me reset them.”',
    steps: [
      { label: 'Inspect gate chain & signals', obj: 'Inspect three gate mechanisms around South Seagate Fortress', say: ['Link seventeen jammed solid with salt crust. Cleared—three seconds saved.', 'Somebody tied a bow in the signal bell cord. Untied—five seconds saved.', 'The sentries admit they double-check “are we sure?” before pulling. There’s your twelve seconds.'] },
      { title: 'Portcullis Counterweight Lamps (Lights Out)', label: 'Calibrate counterweight lamps', obj: 'Recalibrate the gate’s counterweight lamp array' },
      { obj: 'Report back to Commander Gerhard', say: '“Ninety seconds flat.” Gerhard pockets his hourglass. “I’ll handle the last twelve myself. Starting today, the signal rings, the gate drops—any mistake is on me.”', act: 'Collect reward' }
    ]
  },
  disc_amber_lens: {
    type: 'Gathering Side',
    title: 'A Sea the Colour of Honey',
    summary: 'Dominik got a strange order from the Great Lighthouse: three salt crystals from three depths, each trapping visible air bubbles.',
    ask: '“One from the pit, one from the mine, one from the cavern. Don’t chip the glowing kind. She says she isn’t studying salt—she’s studying the air inside.”',
    rewardTitle: 'Witness to the Ancient Sea',
    steps: [
      { label: 'Pick an amber salt crystal', obj: 'Select a honey-tinted crystal at Amber Salt Pit', say: ['Hold it to the light—a rice-grain bubble sits frozen mid-rise inside.'] },
      { label: 'Pick a white salt crystal', obj: 'Select a bubble-trapped crystal at Luminous Salt Mine', say: ['This bubble is pressed flat, as if something immense once weighed on it.'] },
      { obj: 'Ask Rowan in Anchorpost Amber Salt Cavern for a fallen shard', say: '“Only the pieces that fall on their own may leave.” Rowan lifts a thin shard from under his lamp. “It glowed its whole life; time someone else saw it.”', act: 'Wrap it carefully' },
      { obj: 'Deliver all three crystals to Elsa at SE Great Lighthouse', say: '“Look—tiny bubbles deep down, wide ones near the top.” Elsa stacks all three before the lens. “This wasn’t always a canyon. It was a seabed. As the sea slowly drained away, it left these breaths behind.”', act: 'Watch her light the lantern' }
    ]
  },
  disc_beacon_chain: {
    type: 'Timed Side',
    title: 'Three Minutes of Fire',
    summary: 'The manual promises a beacon signal reaches Anchorpost in three minutes flat. Sophie wants to test it for real across all three fire baskets.',
    ask: '“I’ll light the first; you hit the other two. Fast travel’s fair game. Clock starts the moment you leave—don’t go easy on the manual.”',
    steps: [
      { label: 'Light the first beacon', obj: 'Ignite the fire basket on Beacon Hill (starts timer)', say: ['Flames leap up and Sophie flips the glass. “Run!”'] },
      { label: 'Light the second beacon', obj: 'Ignite the beacon at North Pass Watchtower', say: ['Sigurd leans out: “A drill?! ...Could’ve told me before I woke the whole garrison!”'] },
      { label: 'Light the third beacon', obj: 'Ignite the beacon at East Rim Lookout', say: ['Kaitlyn hoists the red flag; far across the gorge, Anchorpost’s heavy doors boom shut.'] },
      { obj: 'Return to Sophie on Beacon Hill to check the hourglass', say: '“Let’s see what the sand says...”', act: 'Check the time' }
    ]
  },
  disc_heather_honey: {
    type: 'Gathering Side',
    title: 'Bees Do Not Care for Salt',
    summary: 'Salt spray crept up Heather Apiary Slope, and Eve’s bees refuse to leave their skeps. She needs sheltered, salt-free blooms behind the orchard walls.',
    ask: '“Just bring three bunches of heather from the leeward side. And tread light—the girls are in a foul mood today.”',
    steps: [
      { label: 'Pick sheltered heather', obj: 'Gather three bunches of leeward heather at Salt-Wind Orchard', say: ['No salt at all—just a faint whiff of apples.', 'A bumblebee’s already curled asleep inside the blossom. Leave her be.', 'Thickest heather grows right in the wall corner where the wind skips past.'] },
      { obj: 'Ask Matilda for a sheltered corner for the hives', say: '“Bees pollinate my trees, my walls block their wind—best bargain in the fjord.” Matilda is already hauling crates. “Tell Eve to come tomorrow.”', act: 'Bring the news back to Eve' },
      { obj: 'Report back to Eve at Heather Apiary Slope', say: '“They smell it already.” A single bee circles your sleeve twice, then streaks toward the orchard. “Look—she’s showing the way.”', act: 'Accept a jar of heather honey' }
    ]
  },
  disc_doorsill_marks: {
    type: 'Investigation Side',
    title: 'Marks on the Doorsill',
    summary: 'Every house in Fenstilt Village carves each year’s highest water mark into its doorsill—and the gaps between notches are getting wider on every house.',
    ask: '“Tell me my eyes are just getting old. Measure three doorsills, then compare them against the brass ruler at the tide-gauge station.”',
    steps: [
      { label: 'Measure doorsill notches', obj: 'Measure the tide notches on three houses in Fenstilt Village', say: ['Two years ago to last year: four centimeters.', 'This house: eleven centimeters. Whoever carved it switched to a longer knife.', 'The newest notch sits level with the doorknob.'] },
      { obj: 'Compare numbers with Viktor at Old Tide-Gauge Station', say: '“...Exact match. Even the spacing.” Viktor sets his brass ruler down. “Tide schedule hasn’t shifted, and the sea hasn’t grown. Something’s opening the sluice earlier every single year.”', act: 'Check with Labyrinth Lake Watch' },
      { obj: 'Bring the numbers to Josef at Labyrinth Lake Watch', say: '“Nine minutes fifteen seconds.” Josef opens ledger seven. “My first year here, it was two minutes. Whatever sits inside that sluice tower sleeps a little less every year. If you’re going to clear it, do it this year.”', act: 'Carry the answer back to the marsh' },
      { obj: 'Report back to Torben at Fenstilt Village', say: '“So it wasn’t my eyes.” The old boatman runs a thumb along his sill. “Guess we splice the stilts taller again. Water climbs, people climb with it.”', act: 'Accept thanks' }
    ]
  },
  disc_one_map: {
    type: 'Raid Guild Side',
    title: 'One Map, Two Guilds',
    summary: 'DKB insists on the stone bridge; ALS insists on the ferry. Scribe Leo has one map, one ink bottle, and hopes an outsider can walk both routes and settle it.',
    ask: '“Blue calls green cowards; green calls blue reckless. You don’t wear either badge—so both sides will actually listen to you.”',
    rewardTitle: 'Neutral Cartographer',
    steps: [
      { obj: 'Ask Sigurd at North Pass Watchtower about the stone bridge', say: '“Bridge is fast—fifteen minutes. Tide comes up, stone gets slick, and there’s no turning back.” Sigurd nods below. “Six crossed last week. Five came back.”', act: 'Mark the map' },
      { obj: 'Ask Charon at Labyrinth Ferry Landing about the boats', say: '“Boat’s slow—eight at a time.” Charon wipes an oar. “Slow has its uses: anyone having second thoughts still has time to speak up.”', act: 'Mark the map' },
      { label: 'Cross-check tide tables', obj: 'Compare safe windows for both routes at Labyrinth Lake Watch', say: ['When the bridge is dry, the ferry grounds on mud. When the boats float, the bridge is ankle-deep. Neither route is ever safe at the same time.'] },
      { obj: 'Return to Raid Vanguard Camp and draw the plan', say: '“Both guild leaders are waiting. You draw it; I’ll read it out.”', opts: [
        { t: 'Main assault over the bridge, ferry as backup', sub: 'DKB’s speed backed by ALS’s safety net', toast: 'A crisp blue line runs straight ahead with a green line curving beside it. Both guilds leave convinced they won.' },
        { t: 'Main assault by ferry, scouts on the bridge', sub: 'ALS’s steadiness guided by DKB’s eyes', toast: 'Departure shifts forty minutes later, and not a single name comes off the roster.' },
        { t: 'Draw both and rotate with the tide', sub: 'Leo has to copy the entire tide table onto the map', toast: 'That night, both guilds eat under the same canvas for the first time—because there’s only one map.' }
      ] }
    ]
  },
  disc_third_bell: {
    type: 'Tide Side',
    title: 'After the Third Bell',
    summary: 'Freya’s salt pans are short a pair of hands. Three pans need scraping during the four-hour low tide—and nobody goes back for a dropped rake once the bell tolls.',
    ask: '“Don’t step down till the water’s clear. Scrape, haul, and get out—don’t get greedy. I’m not short on salt; I’m short on folks who know when to leave.”',
    rewardTitle: 'Gone at First Bell',
    steps: [
      { label: 'Scrape salt crystals', obj: 'Scrape three salt pans at White-Crust Terraced Saltworks during low tide', say: ['The rake lifts a clean sheet of crust like turning a crisp page.', 'Second pan’s salt blushes pale pink—Freya calls that a good sign.', 'Halfway through the third pan, the first bell booms across the gorge. Drop the rake and move.'] },
      { obj: 'Confirm evacuation flags with Kaitlyn at East Rim Lookout', say: '“Counted you—three pans, every head accounted for.” Kaitlyn lowers the red flag. “Every time I hoist that flag, I count heads. Today my hands didn’t shake once.”', act: 'Deliver the salt' },
      { obj: 'Deliver the salt to Doro at Salters’ Row', say: '“Sharp crystal corners—prime grade.” Doro circles a line in her ledger. “Freya says you dropped your rake at the first bell? Now that’s a veteran. Rookies always think they’ve got five more minutes.”', act: 'Collect wages' }
    ]
  },
  disc_fountain_coins: {
    type: 'Daily Side',
    title: 'Coins at the Bottom of the Fountain',
    summary: 'Little Pip tossed a very important coin into the fountain and made a wish—then immediately regretted it. Can you take a wish back?',
    ask: '“I made a really mean wish. I want my coin back before it comes true—your arms are longer than mine!”',
    rewardTitle: 'Keeper of the Bitten Coin',
    steps: [
      { label: 'Search the fountain basin', obj: 'Search Brinehold Fountain Square for Pip’s coin', say: ['A 5-Col piece scratched with “bring the boat home.” Leave it.', 'A 10-Col piece rubbed smooth at the rim. Leave it.', 'A 1-Col coin with bite marks on the edge. That’s the one.'] },
      { obj: 'Pip won’t say what he wished—ask Audrey at Saltledge Outer Wharf Market', say: '“That kid’s mother weighs salt out here—that’s me.” Audrey laughs when she sees the tooth marks. “He wished I’d lose my job so I’d be home every day. ...Guess I’m closing early tonight.”', act: 'Go tell Pip' },
      { obj: 'Return to Little Pip at Brinehold Fountain Square', say: '“She’s coming home early?! Wait—it worked?! Even though we fished it out?!” Pip thinks hard, then presses the coin into your palm. “Here, you keep it. This one’s strong.”', act: 'Accept the bitten coin' }
    ]
  },
  disc_light_weights: {
    type: 'Investigation Side',
    title: 'The Half-Ounce That Went Missing',
    summary: 'Someone at the outer wharf is buying salt with doctored weights half an ounce light. Audrey refuses to cause a scene without cold proof.',
    ask: '“Salters haul every sack up that cliff on their backs, losing half an ounce each time. Bring me the fake weights—not rumors.”',
    steps: [
      { label: 'Check stall weights', obj: 'Compare scale weights at three stalls in Saltledge Outer Wharf Market', say: ['100 grams—reads 99.8. Sea wind wear, honest enough.', '100 grams on the dot. The owner even hands you an apple slice.', '100 grams—reads 84. Fresh drill hole in the base, plugged with wax.'] },
      { title: 'Salt Broker’s Weight Box (1A2B Cipher)', label: 'Crack the weight box', obj: 'Unlock the salt broker’s iron weight box' },
      { obj: 'Bring the weights to Doro at Salters’ Row to check the books', say: '“No wonder.” Doro flips back ten pages. “I kept thinking our salt was damp. ...Thirty-seven households. Do I tell them now?”', act: 'Talk it over with Audrey first' },
      { obj: 'Decide with Audrey how to settle the score', say: '“We’ve got proof. Ring the bell and shame him in public, or settle it behind closed doors? Both are fair—different fallout.”', opts: [
        { t: 'Ring the bell and expose him publicly', sub: 'The broker leaves the wharf; every scale gets stamped from now on', toast: 'From that day on, every stall on the wharf hangs a bronze seal—stamped by Audrey herself.' },
        { t: 'Settle quietly for double restitution', sub: 'All thirty-seven families are paid within the week, names kept quiet', toast: 'An unmarked sack of coin appears on thirty-seven doorsteps. Doro says it’s better this way—their kids still have to grow up in the same harbor.' }
      ] }
    ]
  },
  disc_first_settlers: {
    type: 'Pilgrimage Side',
    title: 'The First Who Came',
    summary: 'Three old shrines—First Settlers’ Barrow, Pine-Shadow Shrine, and Cragside Shrine—each hold an empty clay jar. Finn says they aren’t abandoned; people just forgot to top them up.',
    ask: '“They brought three things: wheat, salt, and water. Don’t mix the order. My legs are done—walk the round for me.”',
    rewardTitle: 'Pilgrim of Three Shrines',
    steps: [
      { label: 'Leave wheat at the barrow', obj: 'Leave a sheaf of wheat before the stone door at First Settlers’ Barrow', say: ['Carved across the stone door is a line of figures holding hands—the smallest only waist-high.'] },
      { label: 'Leave salt at Pine-Shadow Shrine', obj: 'Leave a pinch of salt at Pine-Shadow Shrine', say: ['No west wind stirs, yet the chime rings once. Julia pauses her broom and says nothing.'] },
      { label: 'Fill the jar at Cragside Shrine', obj: 'Fill the clay jar with water at Cragside Shrine', say: ['The water mirrors the whole fjord. Jakob says, “When they first laid eyes on this place, the tide was full. That’s why they stayed.”'] },
      { obj: 'Return to Finn at First Settlers’ Barrow', say: '“Wheat, salt, water.” Finn lays another log on the fire. “Forty-one people in that first group. Now you know more than what’s carved in stone.”', act: 'Sit by the fire a moment' }
    ]
  }
};
