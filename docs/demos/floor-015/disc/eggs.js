// ai_assisted: true · human_reviewed: false
// B5: 12 Floor-015 dialogue easter eggs (pure ES module, no Three.js).
// Zero Col/EXP/item rewards. Discovering all 12 awards title 「閒聊也是攻略」 / "Chatter Is Strategy Too".

export const EGG_TITLE_ZH = '閒聊也是攻略';
export const EGG_TITLE_EN = 'Chatter Is Strategy Too';

export const EASTER_EGGS = Object.freeze([
  {
    id: 'impatient',
    flag: 'flag_f015_egg_impatient',
    titleZh: '第六次就當沒看見',
    titleEn: 'Pretending You Are Not There',
    hintZh: '在街上纏著同一個路人一直聊，看他能忍到第幾次。',
    hintEn: 'Keep pestering the exact same passer-by on the street and see how long their patience lasts.'
  },
  {
    id: 'big_fish',
    flag: 'flag_f015_egg_big_fish',
    titleZh: '比克萊斯還大的魚',
    titleEn: 'Bigger Than Crassus',
    hintZh: '多問幾次漁夫「昨天差點釣到什麼魚」，聽它越長越大。',
    hintEn: 'Keep asking a fisher about the one that got away yesterday.'
  },
  {
    id: 'extra_guard',
    flag: 'flag_f015_egg_extra_guard',
    titleZh: '永遠多一個人的點名',
    titleEn: 'Always One Head Too Many',
    hintZh: '去北隘哨塔找衛兵幫忙清點人數。',
    hintEn: 'Ask a guard at North Pass to run the headcount.'
  },
  {
    id: 'bridge_origin',
    flag: 'flag_f015_egg_bridge_origin',
    titleZh: '懸索橋從哪邊蓋起',
    titleEn: 'Which End Built the Cableway',
    hintZh: '在布萊恩港聽完東派和西派行人吵懸索橋的來歷，再找第三個人問真相。',
    hintEn: 'Listen to Brinehold passers-by argue East vs. West on the cableway, then ask a third.'
  },
  {
    id: 'f008_air',
    flag: 'flag_f015_egg_f008_air',
    titleZh: '第八層的空氣（一珂爾）',
    titleEn: 'Floor 8 Air (1 Col)',
    hintZh: '向攤商買兩次那瓶只要一珂爾的怪商品。',
    hintEn: 'Buy that suspiciously cheap 1-Col novelty from a vendor twice.'
  },
  {
    id: 'full_hp_cook',
    flag: 'flag_f015_egg_full_hp_cook',
    titleZh: '滿血還來排湯鍋',
    titleEn: 'Full Health at the Soup Pot',
    hintZh: '體力全滿的時候跑去向廚娘點熱食。',
    hintEn: 'Try ordering hot food from a cook while already at full HP.'
  },
  {
    id: 'wrong_boss_tale',
    flag: 'flag_f015_egg_wrong_boss_tale',
    titleZh: '越傳越離譜的討伐戰',
    titleEn: 'The Wildly Wrong Boss Tale',
    hintZh: '打倒守層 Boss 之後，聽路人怎麼繪聲繪影地轉述那一戰。',
    hintEn: 'After clearing the Floor Boss, listen to a passer-by retell the battle.'
  },
  {
    id: 'night_bellstones',
    flag: 'flag_f015_egg_night_bellstones',
    titleZh: '深夜自鳴的立石',
    titleEn: 'Stones That Hum After Dark',
    hintZh: '晚上去潮鐘石陣附近找人聊聊石頭的聲音。',
    hintEn: 'Chat near the Bell Stones after nightfall.'
  },
  {
    id: 'salt_boots',
    flag: 'flag_f015_egg_salt_boots',
    titleZh: '自己站得直的鹽靴',
    titleEn: 'Boots That Stand on Their Own',
    hintZh: '在白殼鹽場或鹽工聚落問問採鹽人的靴子怎麼晾乾。',
    hintEn: 'Ask a salter at the Saltworks or Salters’ Row about their salt-caked boots.'
  },
  {
    id: 'fifth_pillar',
    flag: 'flag_f015_egg_fifth_pillar',
    titleZh: '第五根柱子的真相',
    titleEn: 'The Truth of the Fifth Pillar',
    hintZh: '在布萊恩港找老人或婦人追問酒館裡「第五根柱子」的傳聞。',
    hintEn: 'Press an elder or townswoman in Brinehold about the tavern’s fifth-pillar rumor.'
  },
  {
    id: 'herring_cats',
    flag: 'flag_f015_egg_herring_cats',
    titleZh: '鯡魚灣為什麼沒有貓',
    titleEn: 'Why Herring Bay Has No Cats',
    hintZh: '在鯡魚灣問問當地人，魚這麼多卻連一隻貓都看不見的原因。',
    hintEn: 'Ask around Herring Bay why a fishing village has not a single cat.'
  },
  {
    id: 'tide_watch',
    flag: 'flag_f015_egg_tide_watch',
    titleZh: '掉進海裡的九分十五秒',
    titleEn: 'Nine Minutes Fifteen Seconds in the Brine',
    hintZh: '在量潮站或迷宮湖觀測所問問信使對錶時出過的洋相。',
    hintEn: 'Ask at Tide Gauge or Lakewatch about the time the watch-runner blundered.'
  }
]);

export const EGG_FLAGS = Object.freeze(EASTER_EGGS.map((e) => e.flag));

/** Records an easter egg flag once; never grants Col, EXP, or items. Awards title at 12/12. */
export function recordEasterEgg(state, flag) {
  if (!state || !EGG_FLAGS.includes(flag)) {
    return { newlyFound: false, count: countEasterEggs(state).found, total: EASTER_EGGS.length, titleAwarded: false };
  }
  state.world_flags = state.world_flags || {};
  const newlyFound = !state.world_flags[flag];
  if (newlyFound) state.world_flags[flag] = true;
  const count = EGG_FLAGS.filter((f) => !!state.world_flags[f]).length;
  let titleAwarded = false;
  if (newlyFound && count >= EASTER_EGGS.length) { // only on the twelfth find, so a title chosen later is kept
    state.title = EGG_TITLE_ZH;
    titleAwarded = true;
  }
  return { newlyFound, count, total: EASTER_EGGS.length, titleAwarded };
}

export function countEasterEggs(state) {
  const wf = state?.world_flags || {};
  const list = EASTER_EGGS.map((e) => ({ ...e, found: !!wf[e.flag] }));
  return { found: list.filter((x) => x.found).length, total: EASTER_EGGS.length, list };
}

/* ============================================================================
 * Pure dialogue generators for the 12 Easter Eggs
 * ============================================================================ */

/** #1 Impatient passer-by (streak 1..6+; 6+ pretends not to see you) */
export function eggImpatientLine(streak, lang = 'zh') {
  const en = lang === 'en';
  if (streak === 4) {
    return {
      triggered: false,
      text: en
        ? '“Uh, we literally just talked a second ago. Nothing new happened on this street.”'
        : '「呃，我們剛剛才聊過吧？這條街三秒鐘內還來不及出什麼大事。」'
    };
  }
  if (streak === 5) {
    return {
      triggered: false,
      text: en
        ? '“Seriously? Again? Look, I have errands—well, standing here IS my errand, still!”'
        : '「又來？你真的很閒耶……好啦，我站在這裡發呆也是很忙的！」'
    };
  }
  if (streak >= 6) {
    return {
      triggered: true,
      flag: 'flag_f015_egg_impatient',
      text: en
        ? '*(They stare intently at a cloud overhead and hum loudly, pretending you have turned completely invisible.)*'
        : '（對方突然死盯著頭頂一片雲，大聲哼起走音的小調，假裝完全沒看見你。）'
    };
  }
  return { triggered: false, text: '' };
}

/** #2 Fisher's giant fish brag (step 1..4; 4+ bigger than Crassus) */
export function eggBigFishLine(step, lang = 'zh') {
  const en = lang === 'en';
  const zh = [
    '「昨天退潮前我差點拉起一條這麼長的銀背鱸——足足有我手臂長！」',
    '「我剛才說手臂長？不對不對，牠躍出水面那下，少說有半艘小船長！」',
    '「其實再仔細想想，那傢伙甩尾巴掀起的浪都快蓋過懸索塔底座了！」',
    '「說真的，北邊迷宮塔那頭斷潮重螯・克萊斯跟牠比起來，大概只夠當魚餌！……你笑什麼，我沒吹牛！」'
  ];
  const enL = [
    '“Almost landed a silverback at ebb yesterday—long as my whole forearm!”',
    '“Did I say forearm? No, no—when it breached, it was half a skiff long, easy!”',
    '“Come to think of it, its tail slap threw spray high enough to wet the cable tower!”',
    '“Honest truth, Crassus up in the Labyrinth Tower would only count as bait next to that monster! ...Hey, stop laughing!”'
  ];
  const i = Math.min(3, Math.max(0, (step | 0) - 1));
  return {
    triggered: step >= 4,
    flag: step >= 4 ? 'flag_f015_egg_big_fish' : null,
    text: en ? enL[i] : zh[i]
  };
}

/** #3 North Pass guard headcount always +1 */
export function eggExtraGuardLine(lang = 'zh') {
  return {
    triggered: true,
    flag: 'flag_f015_egg_extra_guard',
    text: lang === 'en'
      ? '“Let’s see... one, two, three, four, plus you makes five—wait, why do I count six helmets?! Hold still, let me count again... six again! Somebody’s shadow is standing too straight!”'
      : '「我點一下喔……一、二、三、四，加上你剛好五個——等等，怎麼數出六頂頭盔？！別動我重數……還是六個！到底是誰的影子站那麼直啦！」'
  };
}

/** #4 Brinehold cableway origin debate (East / West / Third reveals truth) */
export function eggBridgeOriginLine(side, memory, lang = 'zh') {
  const en = lang === 'en';
  if (side === 'east') {
    memory.sawEast = true;
    return {
      triggered: false,
      text: en
        ? '“Every real local knows the cableway started from the East Rim! Saltledge built the anchor first, Brinehold just caught the rope!”'
        : '「老港口人都知道，懸索橋明明是從東邊索爾特崖先拉過來的！西邊只是順手接住繩子而已！」'
    };
  }
  if (side === 'west') {
    memory.sawWest = true;
    return {
      triggered: false,
      text: en
        ? '“Nonsense! The cableway was built from the West Cliff first! Where else would the iron winch have come from—the sheep?”'
        : '「胡說八道！懸索橋鐵定是從西岸布萊恩港蓋過去的！不然大絞盤難道是東岸的羊抬過去的嗎？」'
    };
  }
  if (memory.sawEast && memory.sawWest) {
    return {
      triggered: true,
      flag: 'flag_f015_egg_bridge_origin',
      text: en
        ? '“Oh, they’re still arguing East vs. West? Truth is, both crews shot pilot lines from opposite cliffs on the same morning, tangled them mid-gorge, and spent three days untying the knot before claiming it was the plan.”'
        : '「喔，那兩派還在吵東邊先蓋還是西邊先蓋？真相是兩邊工班同一天早上一起往對面射引繩，結果在峽谷正中央打成一個死結，解了三天才裝作本來就計畫好要這樣接起來。」'
    };
  }
  return {
    triggered: false,
    text: en
      ? '“If you hear folks in town arguing whether the cableway started from the East or the West, come back after you’ve heard both sides—I’ve got the real story.”'
      : '「你要是在城裡聽見有人爭懸索橋是從東邊蓋還是西邊蓋，兩邊都聽完再來找我，我告訴你真正的內幕。」'
  };
}

/** #5 Floor 8 Air (1 Col empty bottle; 2nd purchase triggers guilt + 1 Col refund) */
export function eggFloor8AirAction(state, memory, lang = 'zh') {
  const en = lang === 'en';
  const bought = memory.airBought || 0;
  if (bought === 0) {
    if ((state.col || 0) < 1) {
      return {
        triggered: false,
        text: en
          ? '“Not even 1 Col for genuine Floor 8 Air? Come back when you find a stray coin.”'
          : '「連一珂爾都掏不出來買正宗第八層的空氣？路上撿枚硬幣再來吧。」'
      };
    }
    state.col -= 1;
    memory.airBought = 1;
    return {
      triggered: false,
      text: en
        ? '“Sold! One corked bottle of authentic Floor 8 Air—1 Col! (You pop the cork. It smells suspiciously like Brinehold’s harbor.)”'
        : '「成交！正宗第八層的空氣一瓶，承惠 1 Col！（你拔開軟木塞聞了一下——這明明就是布萊恩港的鹹海風。）」'
    };
  }
  if (bought > 1) {
    // Refunded once already: no more coins either way, or repeated clicks would mint Col
    return {
      triggered: false,
      text: en
        ? '“No more bottles, friend. Breathe in—that one’s on the house.”'
        : '「不賣啦、不賣啦，深呼吸一口就有，算我請你的。」'
    };
  }
  // 2nd time: vendor feels guilty and refunds 1 Col!
  state.col = (state.col || 0) + 1;
  memory.airBought = bought + 1;
  return {
    triggered: true,
    flag: 'flag_f015_egg_f008_air',
    text: en
      ? '“Wait—you’re actually buying a SECOND bottle?! Ugh, I can’t take your coin with a straight face. Here’s your 1 Col back—I corked these behind the smokehouse this morning.”'
      : '「等等——你竟然真的要買第二瓶？！唉，我良心過不去啦，這 1 Col 退給你……瓶子其實是我今早在燻房後面隨手裝的。」'
  };
}

/** #6 Cook full-HP scolding */
export function eggFullHpCookLine(lang = 'zh') {
  return {
    triggered: true,
    flag: 'flag_f015_egg_full_hp_cook',
    text: lang === 'en'
      ? '“Not a scratch on you and still lining up at my soup pot? Go swing a sword or haul a crate first, then come back hungry!”'
      : '「氣色紅潤成這樣還跑來排我的湯鍋？先去砍兩隻螃蟹或扛趟貨，餓了再回來找我！」'
  };
}

/** #7 Ridiculously wrong post-Boss retelling */
export function eggWrongBossTaleLine(lang = 'zh') {
  return {
    triggered: true,
    flag: 'flag_f015_egg_wrong_boss_tale',
    text: lang === 'en'
      ? '“Did you hear how the Boss fell?! Word is a three-meter-tall bearded giant wrestled Crassus bare-handed using two salt sacks! ...What, you were there? Come on, you don’t even have a beard!”'
      : '「你聽說了嗎？聽說打倒克萊斯的是個身高三公尺的大鬍子壯漢，徒手拎兩袋粗鹽就把牠敲暈了！……啥，你說你在現場？少來了，你連鬍子都沒留呢！」'
  };
}

/** #8 Night-only Bell Stones line */
export function eggNightBellstonesLine(lang = 'zh') {
  return {
    triggered: true,
    flag: 'flag_f015_egg_night_bellstones',
    text: lang === 'en'
      ? '“Listen close—after dark the Bell Stones hum a fourth note nobody ever hears by day. Egil says that’s the sea clearing its throat before midnight.”'
      : '「你聽——入夜以後潮鐘立石會多哼出第四個低音，白天絕對聽不見。埃吉爾說那是大海半夜在清喉嚨。」'
  };
}

/** #9 Saltworks standing boots */
export function eggSaltBootsLine(lang = 'zh') {
  return {
    triggered: true,
    flag: 'flag_f015_egg_salt_boots',
    text: lang === 'en'
      ? '“Dry my boots? Never need a rack—after three tides in the salt pans, I step out of them and they stand upright by the door like a pair of tiny guards.”'
      : '「晾靴子？根本不用鞋架——在鹽池踩滿三趟潮水以後，我一脫下來，兩隻靴子自己就能在門口站得比衛兵還直。」'
  };
}

/** #10 Brinehold fifth pillar truth */
export function eggFifthPillarLine(lang = 'zh') {
  return {
    triggered: true,
    flag: 'flag_f015_egg_fifth_pillar',
    text: lang === 'en'
      ? '“Ah, the tavern’s mysterious ‘fifth pillar’? Truth is, a carpenter had three mugs of cider, counted four dock pillars twice, and swore one vanished at high tide. Nobody had the heart to correct him.”'
      : '「喔，你說酒館流傳的『第五根柱子』？其實只是去年有個木匠喝了三杯蘋果酒，把四根碼頭石柱數成五根，隔天醒來死咬著說漲潮吞掉一根，大家懶得拆穿他而已。」'
  };
}

/** #11 Why Herring Bay has no cats */
export function eggHerringCatsLine(lang = 'zh') {
  return {
    triggered: true,
    flag: 'flag_f015_egg_herring_cats',
    text: lang === 'en'
      ? '“Why no cats in Herring Bay? We had one bold ginger tom last autumn—until he saw a cable-wing osprey haul off half a drying rack in one swoop. Next morning he boarded the salt cart to Brinehold and never looked back.”'
      : '「鯡魚灣為什麼連一隻貓都沒有？去年秋天本來有隻很囂張的橘貓，直到牠親眼看見索翼鶚一口氣叼走半排晾魚架——隔天早上牠自己跳上運鹽車搬去布萊恩港，再也沒回來過。」'
  };
}

/** #12 Tide Gauge / Lakewatch watch-runner mishap */
export function eggTideWatchLine(lang = 'zh') {
  return {
    triggered: true,
    flag: 'flag_f015_egg_tide_watch',
    text: lang === 'en'
      ? '“Heinz’s famous 9m15s watch-sync? Don’t tell him, but last month the runner dropped his pocket watch straight into the brine and timed the surge by counting how many gulls flew past the pier. Somehow he was only two seconds off.”'
      : '「海因茨每天派人來對九分十五秒的錶？別跟他說，上個月信使不小心把懷錶掉進海裡，只好靠數碼頭飛過幾隻海鷗來估時間——結果回來對錶竟然只差兩秒。」'
  };
}
