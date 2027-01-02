// ai_assisted: true · human_reviewed: false
// B4 Role-specific interactive dialogue helpers (pure ES module, no Three.js).
// Covers: guard (live tide/bell/safe zone), walk/townsfolk (nearest unvisited direction),
// elder/matron (place rumor), kid (8 original Floor-15 riddles, zero reward),
// farmer/salter/porter (place + clock + tide work status), buyer (per-stall opinion + occasional smack-talk).

import { pickPlaceLine } from './talk.js';

const DIRS_ZH = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];
const DIRS_EN = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];

export function compassBearing(dx, dz, lang = 'zh') {
  const a = Math.atan2(dx, -dz);
  const idx = (Math.round(a / (Math.PI / 4)) + 8) % 8;
  return lang === 'en' ? DIRS_EN[idx] : DIRS_ZH[idx];
}

export function formatDistance(dist, lang = 'zh') {
  if (!Number.isFinite(dist) || dist < 10) return lang === 'en' ? 'right nearby' : '就在旁邊';
  if (dist >= 1000) {
    const km = (dist / 1000).toFixed(1);
    return lang === 'en' ? `${km} km` : `${km} 公里`;
  }
  const m = Math.max(10, Math.round(dist / 5) * 5);
  return lang === 'en' ? `${m} m` : `${m} 公尺`;
}

/** 衛兵：即時潮位、下一次鐘聲倒數（45／20／5 分）、最近安全地點／高處石龕 */
export function guardTideReport({
  waterY = 1.2,
  tideHours = 1.2,
  tidePhase = { id: 'low_tide', zh: '最低潮期' },
  playerPos = { x: 0, y: 32, z: 0 },
  landmarks = [],
  places = [],
  lang = 'zh'
} = {}) {
  const en = lang === 'en';
  const phaseId = tidePhase?.id || 'low_tide';
  const phaseNamesEn = {
    low_tide: 'Low Tide',
    rising_surge: 'Rising Surge',
    high_tide: 'High Tide',
    ebbing: 'Ebbing Tide'
  };
  const phaseLabel = en ? (phaseNamesEn[phaseId] || 'Low Tide') : (tidePhase?.zh || '最低潮期');

  // Compute exact next bronze bell (45 / 20 / 5 min before surge at tideHours = 4.0)
  let bellLine = '';
  if (phaseId === 'low_tide') {
    const minsLeft = Math.max(0, Math.round((4.0 - tideHours) * 60));
    if (minsLeft > 45) {
      const toFirst = minsLeft - 45;
      bellLine = en
        ? `Next bell is the first warning (45 min before surge) in about ${toFirst} min.`
        : `距離第一響鐘（漲潮前 45 分）還有約 ${toFirst} 分鐘。`;
    } else if (minsLeft > 20) {
      const toSecond = minsLeft - 20;
      bellLine = en
        ? `First bell already rang—second bell (20 min warning) hits in about ${toSecond} min.`
        : `第一響鐘已經敲過，距離第二響鐘（漲潮前 20 分）還有約 ${toSecond} 分鐘。`;
    } else if (minsLeft > 5) {
      const toThird = minsLeft - 5;
      bellLine = en
        ? `Second bell is past—third bell (5 min final call) rings in about ${toThird} min!`
        : `第二響鐘已過，距離第三響鐘（最後 5 分）只剩約 ${toThird} 分鐘！`;
    } else {
      bellLine = en
        ? `Third bell is ringing right now—surge hits in ${minsLeft} min! Get off the basin!`
        : `第三響鐘剛過，大約 ${minsLeft} 分鐘內就會漲潮，別再待在底谷！`;
    }
  } else if (phaseId === 'rising_surge') {
    bellLine = en
      ? 'All three bells have sounded—the surge is flooding the gorge right now.'
      : '三響鐘都已經敲完，怒潮正在往峽谷裡灌。';
  } else if (phaseId === 'high_tide') {
    const minsToEbb = Math.max(1, Math.round((11.0 - tideHours) * 60));
    bellLine = en
      ? `Tide is at peak; water begins ebbing in roughly ${minsToEbb} min.`
      : `目前滿潮封谷，大約還得等 ${minsToEbb} 分鐘才會開始退潮。`;
  } else {
    const minsToLow = Math.max(1, Math.round((12.0 - tideHours) * 60));
    bellLine = en
      ? `Tide is ebbing—lowest dry window opens in about ${minsToLow} min.`
      : `潮水正在退，大約再 ${minsToLow} 分鐘底谷就會完全露出來。`;
  }

  // Nearest safe zone / high refuge (>= 18m elevation or safe: true)
  let best = null;
  let bestDist = Infinity;
  const check = (name, x, z, safe, elev) => {
    if (!safe && (elev == null || elev < 18)) return;
    const d = Math.hypot((x || 0) - (playerPos.x || 0), (z || 0) - (playerPos.z || 0));
    if (d < bestDist) {
      bestDist = d;
      best = { name, dx: (x || 0) - (playerPos.x || 0), dz: (z || 0) - (playerPos.z || 0), dist: d };
    }
  };
  for (const l of landmarks) check(l.name, l.x, l.z, l.safe, l.elev);
  for (const p of places) check(p.name, p.x ?? p.cx, p.z ?? p.cz, p.safe, p.y ?? p.elev);

  let safeLine = '';
  if (best) {
    if (best.dist < 25) {
      safeLine = en
        ? `You are already standing in safe ground near ${best.name}.`
        : `你現在腳下就是安全高地（${best.name}一帶）。`;
    } else {
      const dir = compassBearing(best.dx, best.dz, lang);
      const distTxt = formatDistance(best.dist, lang);
      safeLine = en
        ? `Nearest high ground is ${best.name}, ${distTxt} to the ${dir}.`
        : `最近的安全高處是${best.name}，往${dir}方走約 ${distTxt}。`;
    }
  }

  return en
    ? `“Water stands at ${waterY.toFixed(1)} m (${phaseLabel}). ${bellLine} ${safeLine}”`
    : `「目前水位 ${waterY.toFixed(1)} 公尺（${phaseLabel}）。${bellLine}${safeLine}」`;
}

/** 路人／主城行人：問路 — 找出最近一個還沒去過的地點、方向與距離 */
export function nearestUnvisitedDirection({
  playerPos = { x: 0, z: 0 },
  landmarks = [],
  places = [],
  isVisited = () => false,
  lang = 'zh'
} = {}) {
  const en = lang === 'en';
  let best = null;
  let bestDist = Infinity;

  const consider = (id, name, x, z) => {
    if (!id || !name || isVisited(id)) return;
    const dx = (x || 0) - (playerPos.x || 0);
    const dz = (z || 0) - (playerPos.z || 0);
    const d = Math.hypot(dx, dz);
    if (d < 25) return; // already standing right there
    if (d < bestDist) {
      bestDist = d;
      best = { id, name, dx, dz, dist: d };
    }
  };

  for (const l of landmarks) consider(l.id, l.name, l.x, l.z);
  for (const p of places) consider(p.id, p.name, p.x ?? p.cx, p.z ?? p.cz);

  if (!best) {
    return en
      ? '“Honestly? Looks like you have walked every corner of this floor already—you know these roads better than I do.”'
      : '「說實話，這一層叫得出名字的地方你好像全走遍了，路比我還熟呢。」';
  }

  const dir = compassBearing(best.dx, best.dz, lang);
  const distTxt = formatDistance(best.dist, lang);
  return en
    ? `“Haven’t been to ${best.name} yet? Head ${dir} for about ${distTxt}—worth a look before the next bell.”`
    : `「還沒去過${best.name}吧？往${dir}方走大概${distTxt.replace(' ', '')}就到，趁鐘響前去逛逛不錯。」`;
}

const BRINEHOLD_RUMORS_ZH = [
  '聽老一輩說，布萊恩港剛建城時，第一口青銅鐘其實掛在懸索站旁邊，後來震得繩索太吵才搬上鐘樓。',
  '酒館裡常有人聊第五根柱子的傳聞，但真問起來，沒人說得清那是哪座石柱。',
  '海因茨年輕時靠聽浪聲就能算出退潮時間，誤差從沒超過半分鐘。',
  '懸索站每次吹超過 14 m/s 側風拉紅旗，瑪爾塔的臉色比紅旗還紅。',
  '老匠人說峽谷底下那些沉鐵柱比攻略組還老，沒有人知道當年是誰打進岩床裡的。',
  '天剛黑的時候站在北門橋頭，偶爾能聽見迷宮塔那頭傳來像鐵鏈拖地的低響。'
];

const BRINEHOLD_RUMORS_EN = [
  'Old-timers say Brinehold’s first bronze bell hung right beside the cableway until its ringing shook the wires too hard.',
  'Tavern regulars whisper about a "fifth pillar" rumor, yet nobody can agree which pillar they mean.',
  'When Heinz was young, he timed dead ebb strictly by ear and never missed by more than half a minute.',
  'Whenever crosswinds top 14 m/s and the red flag rises, Marta’s temper runs hotter than the gale.',
  'Old smiths swear the sunken iron pillars below predate the raid guilds—nobody knows who drove them into the bedrock.',
  'Stand by the north bridge at dusk and you can sometimes hear a slow metallic drag echoing from the Labyrinth Tower.'
];

/** 老人／婦人：聽一則與當地有關的地方傳聞 */
export function elderLocalRumor({ site = '', idx = 0, turn = 0, lang = 'zh' } = {}) {
  const en = lang === 'en';
  if (site) {
    const line = pickPlaceLine(site, idx, turn, lang);
    if (line) return en ? `“${line}”` : `「${line}」`;
  }
  const arr = en ? BRINEHOLD_RUMORS_EN : BRINEHOLD_RUMORS_ZH;
  const line = arr[(Math.abs(idx | 0) + Math.max(0, turn | 0)) % arr.length];
  return en ? `“${line}”` : `「${line}」`;
}

/** 孩子：8 題第十五層原創猜謎（零獎勵，答錯也有好笑回應） */
export const KID_RIDDLES = Object.freeze([
  {
    id: 'riddle_bells',
    qZh: '「我不會講話，卻讓全城的人聽話；一聲收東西，兩聲快點跑，三聲還不走就變落湯雞！我是什麼？」',
    qEn: '“I never speak, yet the whole port obeys me: once to pack, twice to run, thrice or get soaked! What am I?”',
    opts: [
      { zh: '潮汐青銅鐘', en: 'The Bronze Tide Bell', ok: true },
      { zh: '芙蕾雅的罵人聲', en: 'Freya yelling at salters', ok: false, wrongZh: '「哈哈哈！芙蕾雅一聲就夠可怕了，哪還等得到三聲！答案是潮汐青銅鐘啦！」', wrongEn: '“Hahaha! One yell from Freya is scary enough—nobody waits for three! It’s the Bronze Tide Bell!”' },
      { zh: '海鷗叫聲', en: 'Seagulls squawking', ok: false, wrongZh: '「海鷗只會偷麵包皮，才不管你會不會變落湯雞呢！答案是潮汐青銅鐘！」', wrongEn: '“Gulls only steal bread crusts, they don’t care if you soak! It’s the Bronze Tide Bell!”' }
    ],
    rightZh: '「答對了！你耳朵跟我一樣尖！不給獎勵喔，我口袋裡只有一顆超鹹的鹽晶！」',
    rightEn: '“Right! Your ears are sharp as mine! No prize though—all I have in my pocket is a super salty rock!”'
  },
  {
    id: 'riddle_salt',
    qZh: '「白白亮亮像糖塊，太陽一照會發光，但你要是舔一口，整張臉會皺成乾蘋果！是什麼？」',
    qEn: '“White and shiny like rock candy, sparkles in the sun, yet one lick wrinkles your whole face like a dried apple! What is it?”',
    opts: [
      { zh: '鹽結晶', en: 'A salt crystal', ok: true },
      { zh: '白羊的毛', en: 'White sheep wool', ok: false, wrongZh: '「你為什麼要去舔羊毛啦！太怪了吧！答案是鹽結晶！」', wrongEn: '“Why would you lick a sheep?! That’s weird! It’s a salt crystal!”' },
      { zh: '小皮普的硬幣', en: 'Little Pip’s coin', ok: false, wrongZh: '「硬幣咬了會崩牙才不是糖塊呢！答案是鹽結晶！」', wrongEn: '“Coins chip your teeth, not wrinkle your face! It’s a salt crystal!”' }
    ],
    rightZh: '「猜中了！你以前也偷舔過對不對？我才不承認我舔過兩次！」',
    rightEn: '“Got it! You secretly licked one too, didn’t you? I am NOT admitting I did it twice!”'
  },
  {
    id: 'riddle_cable',
    qZh: '「沒有腳卻能在百米峽谷上空跑來跑去，風一吹超過十四就生氣躲回站裡！是什麼？」',
    qEn: '“No legs, yet it runs back and forth high over the gorge—until wind tops fourteen and it sulks back inside! What is it?”',
    opts: [
      { zh: '高空懸索吊籠', en: 'The cableway cage', ok: true },
      { zh: '巨螯蝦', en: 'A giant lobster', ok: false, wrongZh: '「蝦子如果會在百米高空飛，我明天就搬回第一層！答案是懸索吊籠！」', wrongEn: '“If lobsters start flying a hundred meters up, I’m moving back to Floor 1! It’s the cableway cage!”' },
      { zh: '海風吹跑的帽子', en: 'A hat blown off by the wind', ok: false, wrongZh: '「帽子飛出去才不會乖乖回站裡呢！答案是懸索吊籠！」', wrongEn: '“A blown hat never comes neatly back to the station! It’s the cableway cage!”' }
    ],
    rightZh: '「答對了！長大後我要當操作員，每天搖鈴放行！」',
    rightEn: '“Correct! When I grow up I’m running the winch and ringing the departure bell!”'
  },
  {
    id: 'riddle_fognet',
    qZh: '「漁夫拿去抓魚，雲腳農莊的阿姨拿去抓雲，還能擠出兩桶淡水！是什麼？」',
    qEn: '“Fishers use it to catch fish, Cloudfoot aunties use it to catch clouds and wring out two buckets of fresh water! What is it?”',
    opts: [
      { zh: '捕霧網', en: 'A fog net', ok: true },
      { zh: '超大的湯勺', en: 'A giant soup ladle', ok: false, wrongZh: '「拿湯勺撈雲也太累了吧，撈一整天都喝不到一口水！是捕霧網啦！」', wrongEn: '“Scooping clouds with a soup ladle?! Your arms would fall off! It’s a fog net!”' },
      { zh: '破掉的斗篷', en: 'A torn cloak', ok: false, wrongZh: '「破斗篷只會把水滴到自己脖子上！答案是捕霧網！」', wrongEn: '“A torn cloak only drips cold water down your neck! It’s a fog net!”' }
    ],
    rightZh: '「答對！聽說霧水泡茶甜甜的，跟峽谷裡的鹹水完全不一樣！」',
    rightEn: '“Bingo! They say fog-water tea tastes sweet—nothing like canyon brine!”'
  },
  {
    id: 'riddle_oil',
    qZh: '「大哥哥大姊姊進迷宮前都要抹它，不抹的話，海風一天就能把寶劍啃成紅鐵條！是什麼？」',
    qEn: '“Every fighter rubs it on before the Labyrinth—skip it and sea spray chews a fine sword into a red iron bar in a day! What is it?”',
    opts: [
      { zh: '鹽浴防鏽油', en: 'Salt-Bath Anti-Rust Oil', ok: true },
      { zh: '煙燻魚排的油', en: 'Smoked fillet grease', ok: false, wrongZh: '「拿魚油抹劍的話，還沒碰到怪物就會先被海鷗追著跑吧！是防鏽油啦！」', wrongEn: '“Rub fish grease on your blade and gulls will chase you before monsters do! It’s Anti-Rust Oil!”' },
      { zh: '石楠蜂蜜', en: 'Heather honey', ok: false, wrongZh: '「抹蜂蜜會把劍黏在鞘裡拔不出來喔！答案是鹽浴防鏽油！」', wrongEn: '“Honey would glue your sword straight into the scabbard! It’s Salt-Bath Anti-Rust Oil!”' }
    ],
    rightZh: '「猜對了！鐵匠鋪門口整天都是那種油的味道！」',
    rightEn: '“Right! The whole street outside the smithy smells like it all day!”'
  },
  {
    id: 'riddle_lighthouse',
    qZh: '「長得比整座城還高，肚子裡有兩百一十六階樓梯，晚上眼睛一轉就能照到迷宮塔！是什麼？」',
    qEn: '“Taller than the whole town, holds two hundred sixteen stairs in its belly, and blinks a beam all the way to the Labyrinth at night! What is it?”',
    opts: [
      { zh: '南東大燈塔', en: 'The SE Great Lighthouse', ok: true },
      { zh: '老尤恩的牧羊杖', en: 'Old Ewan’s shepherd staff', ok: false, wrongZh: '「牧羊杖裡面怎麼塞得下兩百階樓梯啦！是南東大燈塔！」', wrongEn: '“How do you fit two hundred stairs inside a walking stick?! It’s the Great Lighthouse!”' },
      { zh: '風口磨坊', en: 'Wind Gap Mill', ok: false, wrongZh: '「磨坊只會轉帆布，眼睛可不會發光喔！答案是南東大燈塔！」', wrongEn: '“Mills spin canvas, they don’t blink beams across the bay! It’s the Great Lighthouse!”' }
    ],
    rightZh: '「答對了！我爬到一半就腿軟，艾爾莎姊姊竟然每天走兩趟！」',
    rightEn: '“You got it! My legs give out halfway up, and Elsa climbs it twice a day!”'
  },
  {
    id: 'riddle_sheep',
    qZh: '「身上掛著小鈴鐺，比大人還會看天氣；牠們一往矮石牆後面擠，你就該收衣服回家！是誰？」',
    qEn: '“Wears a tiny bell and reads weather better than grown-ups—when they crowd behind the low wall, run home! Who is it?”',
    opts: [
      { zh: '牧場的羊群', en: 'The pasture sheep', ok: true },
      { zh: '值班的衛兵', en: 'Guards on duty', ok: false, wrongZh: '「衛兵躲在矮牆後面偷懶會被隊長罵死吧！是牧場的羊群啦！」', wrongEn: '“If guards hid behind a low wall, the captain would chew them out! It’s the pasture sheep!”' },
      { zh: '外港的搬運工', en: 'Harbor porters', ok: false, wrongZh: '「搬運工才沒有脖子上掛小鈴鐺呢！答案是牧場的羊群！」', wrongEn: '“Porters don’t wear little bells around their necks! It’s the pasture sheep!”' }
    ],
    rightZh: '「答對！而且羊群過窄路還會排隊，比酒館門口散場時有禮貌多了！」',
    rightEn: '“Right! Plus they walk single-file on narrow paths—way politer than tavern crowds!”'
  },
  {
    id: 'riddle_fountain',
    qZh: '「整座峽谷都是鹹水，只有廣場中間這口池子一直是淡的，底下還躺著滿滿的願望！是什麼？」',
    qEn: '“The whole canyon is salty, yet this one basin in the square stays sweet—with wishes resting on its floor! What is it?”',
    opts: [
      { zh: '圓環噴泉', en: 'The Plaza Fountain', ok: true },
      { zh: '沉鐵淬火池', en: 'The Quenchyard pool', ok: false, wrongZh: '「往淬火池丟硬幣會被希爾德姊姊瞪吧！答案是圓環噴泉！」', wrongEn: '“Toss coins into the quench tank and Hilde will glare holes through you! It’s the Plaza Fountain!”' },
      { zh: '白殼鹽池', en: 'A White-Shell salt pan', ok: false, wrongZh: '「鹽池鹹得要命哪裡是淡的啦！是圓環噴泉！」', wrongEn: '“Salt pans are the saltiest puddles on the floor! It’s the Plaza Fountain!”' }
    ],
    rightZh: '「全對！你超會猜謎的！下次想到新題目再考你！」',
    rightEn: '“Spot on! You’re good at this! Catch me later when I think up a new one!”'
  }
]);

export function pickKidRiddle(idx = 0, turn = 0) {
  return KID_RIDDLES[(Math.abs(idx | 0) + Math.max(0, turn | 0)) % KID_RIDDLES.length];
}

/** 選項順序依題目與小孩輪替，正解不會每題都在第一個 */
export function riddleOptions(riddle, idx = 0) {
  const n = riddle.opts.length, k = (Math.max(0, KID_RIDDLES.indexOf(riddle)) + Math.abs(idx | 0) + 1) % n;
  return [...riddle.opts.slice(k), ...riddle.opts.slice(0, k)];
}

/** 農人、採鹽人、搬運工：配合地點、時間與潮位回答目前在做什麼 */
export function workStatusReply({
  role = 'farmer',
  placeName = '',
  hour = 10,
  tidePhaseId = 'low_tide',
  waterY = 1.2,
  lang = 'zh'
} = {}) {
  const en = lang === 'en';
  const loc = placeName || (en ? 'this ridge' : '這片坡地');
  const tod = hour < 6 ? 'night' : hour < 11 ? 'morning' : hour < 17 ? 'afternoon' : hour < 20 ? 'dusk' : 'night';
  const todZh = { morning: '趁早上露水剛散', afternoon: '頂著下午海風', dusk: '趕在天黑前', night: '點著油燈加班' }[tod];
  const todEn = { morning: 'while the morning dew is lifting', afternoon: 'fighting the afternoon crosswind', dusk: 'before dusk settles in', night: 'working late by oil lamp' }[tod];

  if (role === 'salter') {
    if (tidePhaseId === 'low_tide') {
      return en
        ? `“Here at ${loc}, ${todEn}—dead ebb is open (${waterY.toFixed(1)} m), so I’m scraping salt crust before the first bell rings!”`
        : `「在${loc}這兒${todZh}，趁現在退潮（水位 ${waterY.toFixed(1)}m）趕著刮鹽殼，得趕在第一響鐘前清完！」`;
    }
    if (tidePhaseId === 'rising_surge' || tidePhaseId === 'high_tide') {
      return en
        ? `“Tide is up at ${waterY.toFixed(1)} m, so the pans at ${loc} are underwater—I’m repairing rake teeth and mending sacks uphill.”`
        : `「現在水位漲到 ${waterY.toFixed(1)}m，${loc}底下的鹽池全淹著呢，只好在高處修木耙、補鹽袋。」`;
    }
    return en
      ? `“Water is ebbing (${waterY.toFixed(1)} m) at ${loc}—I’m sharpening my rake ${todEn}, ready to drop into the pans the moment they clear.”`
      : `「${loc}的水正在退（${waterY.toFixed(1)}m），我${todZh}先把耙齒磨齊，一露底就下去刮新鹽。」`;
  }

  if (role === 'porter') {
    if (tidePhaseId === 'rising_surge' || tidePhaseId === 'high_tide') {
      return en
        ? `“With the tide high (${waterY.toFixed(1)} m), low roads near ${loc} are shut—I’m stacking oil crates on high pallets ${todEn}.”`
        : `「現在潮水高（${waterY.toFixed(1)}m），${loc}底下的便道走不了，我${todZh}先把防鏽油箱全碼到高台上。」`;
    }
    return en
      ? `“Hauling salt sacks and supply crates through ${loc} ${todEn}—low water (${waterY.toFixed(1)} m) means we can move double loads.”`
      : `「${todZh}在${loc}這段路扛鹽袋跟補給箱，趁現在水位低（${waterY.toFixed(1)}m）多跑兩趟，不然一漲潮運費就白等。」`;
  }

  // farmer
  if (tidePhaseId === 'high_tide' || tidePhaseId === 'rising_surge') {
    return en
      ? `“High tide (${waterY.toFixed(1)} m) kicks extra brine mist up onto ${loc}—I’m checking the leeward stone wall and weighting the oat stacks ${todEn}.”`
      : `「滿潮（${waterY.toFixed(1)}m）時鹹霧特別重，我${todZh}在${loc}巡背風石牆，順便把麥垛上的漁網壓緊。」`;
  }
  return en
    ? `“Tending the beds at ${loc} ${todEn}—while the tide sits low (${waterY.toFixed(1)} m) the wind carries less salt spray.”`
    : `「${todZh}在${loc}整理田埂跟石牆；現在水位低（${waterY.toFixed(1)}m），吹上來的鹽霧少一點，正好下田。」`;
}

/** 客人：問這攤值不值得買（每種攤位說法不同，偶爾說壞話） */
const BUYER_OPINIONS_ZH = {
  stall_general: [
    '這家雜貨攤的魚排比前線便宜幾枚珂爾，順路補一兩份還算划算。',
    '老實說，他家防鏽油跟主城比貴了十珂爾，不過省得你再爬回懸索站。',
    '偷偷跟你說，上週我買他家餌筐，蓋子差點沒蓋緊，拿之前自己壓一壓。'
  ],
  stall_fish: [
    '這漁攤的燻魚排是整圈最便宜的幾家之一，香氣也足，值得買。',
    '他只收鮮魚不賣鮮魚，如果你剛釣完魚，拿來換珂爾比背回主城省事多了。',
    '說句公道話，魚排不錯，但老闆秤魚的時候手腳快得像在變戲法，自己盯著點。'
  ],
  stall_ore: [
    '急著找克勞斯強化武器的話，在這兒直接買精鋼礦省下不少敲石頭的功夫。',
    '礦材價錢不算便宜，但成色比路邊撿的碎渣乾淨，鍛刀比較不容易冷裂。',
    '講難聽點，這攤老闆把鹽殼碎片賣得像寶石一樣貴——不急的話自己去鹽場撿吧。'
  ],
  stall_rope: [
    '那雙防滑縛鞋雖然要一千四百五十珂爾，但走濕石道真能救命，值得存錢買。',
    '沼澤韌革跟肌腱品質夠硬，比自己跑去霧沼淋一身泥划算多了。',
    '我跟你說，他嘴上說每天限量，其實只是懶得多縫幾條皮帶而已。'
  ],
  stall_raid: [
    '前線補給攤每樣都貴了一點，但連青銅齒輪核都擺出來賣，急用時只能認了。',
    '進迷宮前忘記帶防鏽油的話，在這裡補一瓶總比劍斷在裡面好。',
    '老實講，這價錢簡直在趁火打劫——不過誰叫離迷宮塔最近的就是他呢。'
  ],
  default: [
    '這攤貨色中規中矩，缺補給的話直接買就行，不至於吃虧。',
    '價牌寫得清清楚楚，比有些看人喊價的商隊老實多了。',
    '偶爾貨架空得挺快，看中就先下手，別像我一樣繞三圈結果賣光了。'
  ]
};

const BUYER_OPINIONS_EN = {
  stall_general: [
    'Fillets here beat frontline prices by a few Col—worth grabbing a couple while passing through.',
    'Honestly, their rust oil runs ten Col higher than Brinehold, though it beats hiking back to the cableway.',
    'Between us, the bait lid I bought last week was half-loose—press it shut before stowing it.'
  ],
  stall_fish: [
    'Best smoked-fillet price on the outer rim, and rich alder smoke too—definitely worth buying.',
    'They only buy fresh catch, never sell it. Beats hauling raw fish all the way back to port.',
    'Fair fillets, sure, though the vendor weighs fish suspiciously fast—keep an eye on the scale.'
  ],
  stall_ore: [
    'If you are rushing to enhance a blade with Klaus, buying ore here saves half an hour of swinging a pick.',
    'Not cheap, I grant you, but cleaner vein than random rubble—forges without cracking cold.',
    'Bluntly? They price salt-shell shards like gemstones—if you are not in a rush, scrape your own.'
  ],
  stall_rope: [
    'Those cleat boots sting at 1,450 Col, yet they will save your neck on wet cobbles. Worth every coin.',
    'Stout leather and tendon—beats slogging through Brine-Mist Fen up to your knees.',
    'Word to the wise: they claim "daily limited stock," really they just hate stitching extra straps.'
  ],
  stall_raid: [
    'Frontline markup stings, sure, yet they actually stock a bronze gear core—hard to argue when you need one.',
    'Forgot rust oil before the Labyrinth? Overpaying here beats watching your blade snap inside.',
    'Daylight robbery if you ask me—except nobody else sets up a stall this close to the tower.'
  ],
  default: [
    'Solid everyday stock—if you are low on supplies, you will not get burned here.',
    'Prices are posted plain on the board, fairer than half the roving caravans.',
    'Shelves empty fast; grab what you need instead of doing three laps like I did.'
  ]
};

export function buyerStallOpinion({ stallId = 'default', idx = 0, turn = 0, lang = 'zh' } = {}) {
  const en = lang === 'en';
  const table = en ? BUYER_OPINIONS_EN : BUYER_OPINIONS_ZH;
  const arr = table[stallId] || table.default;
  const line = arr[(Math.abs(idx | 0) + Math.max(0, turn | 0)) % arr.length];
  return en ? `“${line}”` : `「${line}」`;
}
