// ai_assisted: true · human_reviewed: false
// 渡索人伊沃與潮鐘守妮莉絲的台詞（純資料，不依賴 three）。
// 兩人都是系統原住民：不知道自己在遊戲裡，把冒險者叫作「外鄉劍客」。

/** 每個話題的 lines 依序輪流說；live 代表台詞由當下的潮汐或風況組成。 */
export const TIDEFOLK_TALK = Object.freeze({
  ivo: [
    {
      key: 'wind', live: true,
      zh: '問渡口現在的風', en: 'Ask how the wind is on the ropes',
      subZh: '即時風速與停駛門檻', subEn: 'Live wind speed and the red-flag limit'
    },
    {
      key: 'hook',
      zh: '問他腰間那把刀', en: 'Ask about the blade on his belt',
      subZh: '退潮鉤的由來', subEn: 'The story of Ebbhook',
      lines: [
        ['「它叫退潮鉤。刀背這個缺口剛好卡得住副索，整個人掛上去就能滑到對岸。瑪爾塔說這叫違規，我說這叫備案。」',
          '“She’s called Ebbhook. That notch in the spine fits a side rope, so I can hang off it and slide to the far bank. Marta calls it a violation. I call it a backup plan.”'],
        ['「柄首那顆是真的滑輪，轉得動。第一年跑索的時候，主滑輪在半空卡死，我就是拆它下來換上去的。」',
          '“The pommel is a real pulley, and it still turns. My first year on the ropes the main sheave seized halfway across. I took this one off and swapped it in.”'],
        ['「克勞斯替我淬過兩次。第二次他說：下回再拿它撬箱子，就別進我的門。」',
          '“Klaus has quenched it for me twice. The second time he said: pry one more crate with it and don’t bother knocking.”']
      ]
    },
    {
      key: 'work',
      zh: '問他一趟都送些什麼', en: 'Ask what he hauls across',
      subZh: '渡索人的日常', subEn: 'A day on the ropes',
      lines: [
        ['「去程是麵粉、信件、燈油；回程是鹽，還有東岸婆婆們託我轉交的抱怨。抱怨最重。」',
          '“Going over: flour, letters, lamp oil. Coming back: salt, plus whatever the grandmothers of the east bank want to complain about. The complaints weigh the most.”'],
        ['「披風只遮右肩是有道理的。握索的手淋濕會打滑，另一隻手得空出來擋鬆脫的滑輪。」',
          '“There’s a reason the cape covers only one shoulder. A wet rope hand slips, and the other has to stay free to knock loose pulleys aside.”'],
        ['「有人卡在崖壁上，鐘又響了，那就是我上工的時候。繩子放下去先喊三聲，別讓人以為是海蛇。」',
          '“When someone’s stuck on the cliff and the bell is going, that’s my shift. Shout three times before you drop the rope, or they’ll take it for a sea snake.”']
      ]
    },
    {
      key: 'other',
      zh: '聊聊鐘樓的妮莉絲', en: 'Mention Nerys at the bell tower',
      subZh: '他好像有話想說', subEn: 'He seems to have something to say',
      lines: [
        ['「她聽得出我在哪一條索上。真的，光聽聲音。有一次我偷懶繞去買魚排，她隔天問我好不好吃。」',
          '“She can tell which rope I’m on just by the sound. Truly. Once I ducked out for a fish fillet, and the next day she asked me whether it was any good.”'],
        ['「你如果要過去，幫我說一聲：第二號副索的鈴我換好了，她不用再每晚豎著耳朵等。」',
          '“If you’re heading that way, tell her I replaced the bell on side rope two. She can stop lying awake listening for it.”']
      ]
    }
  ],
  nerys: [
    {
      key: 'tide', live: true,
      zh: '問下一次鐘聲', en: 'Ask when the next bell is',
      subZh: '即時水位、鐘聲倒數與最近的安全地點', subEn: 'Live water level, bell countdown and nearest safe ground'
    },
    {
      key: 'fork', sound: 68,
      zh: '請她敲一下「六八」', en: 'Ask her to strike Sixty-Eight',
      subZh: '聽聽鋼柱的音高', subEn: 'Hear the pitch of the steel pillars',
      lines: [
        ['（她用指節輕敲戟刃，低鳴沿著地板傳開）「六十八赫。谷底的鋼柱平安無事的時候，就是這個聲音。記住它。」',
          '(She raps a tine with one knuckle, and a low hum spreads through the floor.) “Sixty-eight. That is the sound the pillars make when all is well down there. Remember it.”'],
        ['「如果你在谷底聽見的比這個高，不要找原因，往上爬。原因可以等你活著再問。」',
          '“If what you hear on the canyon floor is higher than this, don’t look for the reason. Climb. You can ask about reasons once you’re alive.”'],
        ['「上面掛的小鐘不是裝飾。戟一偏，它就先響，值夜打瞌睡會被自己吵醒。」',
          '“The little bell up there isn’t decoration. If the shaft tilts, it rings first. Doze off on night watch and you wake yourself.”']
      ]
    },
    {
      key: 'work',
      zh: '問她怎麼成為潮鐘守', en: 'Ask how she came to keep the bell',
      subZh: '守鐘人的規矩', subEn: 'The rules of the bell-keepers',
      lines: [
        ['「上一任守鐘人耳朵不行了，問全鎮的孩子鐘聲停了沒有。大家都說停了，只有我說還沒。」',
          '“When the last keeper’s ears failed, he asked every child in town whether the bell had stopped. They all said yes. I said not yet.”'],
        ['「守則只有一條：寧可早敲，不可補敲。補敲的那一聲，是敲給沒回來的人聽的。」',
          '“There is only one rule: ring early, never late. A late bell only rings for the ones who didn’t come back.”'],
        ['「頭髮內層的顏色？潮霧染的。待得夠久，銅會變綠，人也差不多。」',
          '“The color under my hair? The tide-mist did that. Stay long enough and bronze turns green. People aren’t so different.”']
      ]
    },
    {
      key: 'other',
      zh: '聊聊渡口的伊沃', en: 'Mention Ivo at the ropeway',
      subZh: '她停頓了一下', subEn: 'She pauses for a moment',
      lines: [
        ['「他過索的時候會哼歌，走音走得很穩定，所以我總知道他到哪裡了。這件事請不要告訴他。」',
          '“He hums on the crossing. He’s reliably off-key, so I always know where he is. Please don’t tell him that.”'],
        ['「第二號副索的鈴換了？……我昨晚就聽出來了。不過，謝謝你跑這一趟。」',
          '“He replaced the bell on side rope two? ...I heard it last night. Still, thank you for coming all this way to say so.”']
      ]
    }
  ]
});

/** 開場白之後補的一句，依當下潮況挑選。 */
export function tidefolkAside(id, { phase = 'low_tide', bossCleared = false, reinforced = false } = {}, en = false) {
  const say = (zh, e) => (en ? e : zh);
  if (id === 'ivo') {
    if (bossCleared) return say('「聽說閘塔那隻大螯倒了？今天的貨我少收你一成，明天恢復原價。」', '“I hear the big claw in the sluice tower is down? Ten percent off today. Tomorrow it’s full price again.”');
    if (phase === 'rising_surge') return say('「水上來了，別往下走。要過岸就走上面，跟著我的索。」', '“Water’s coming up, so don’t go down. If you’re crossing, cross up here along my rope.”');
    if (reinforced) return say('「主索重絞以後連晃都不晃，害我少了一半可以吹噓的故事。」', '“Since they restranded the main cable it doesn’t even sway. There goes half of my best stories.”');
    return say('「要過岸？吊籠穩，我快。趕時間的話，兩樣都比走谷底好。」', '“Crossing over? The cage is steady and I’m quick. If you’re in a hurry, either one beats the canyon floor.”');
  }
  if (id === 'nerys') {
    if (bossCleared) return say('「鋼柱今早的聲音比平常鬆。是你們做的吧。」', '“The pillars sound looser this morning. That was your doing, wasn’t it.”');
    if (phase === 'rising_surge') return say('「請安靜一下。……浪已經過了鹽灘。現在還在下面的人，只能往石龕跑。」', '“Quiet, please. ...The wave is past the crustflat. Anyone still below has only the niches left.”');
    if (phase === 'high_tide') return say('「滿潮的時候最安靜。水把所有聲音都壓住了，只剩鐘。」', '“High tide is the quietest hour. The water smothers everything but the bell.”');
    return say('「你走路很輕，但左腳的鞋釘鬆了一顆。下谷底之前先去修。」', '“You walk lightly, but there’s a loose cleat in your left boot. Have it mended before you go down.”');
  }
  return '';
}

/** 伊沃看風：風速以公尺每秒計，停駛門檻隨主索是否重絞而不同。 */
export function ivoWindReport(wind, limit, en = false) {
  const w = Number.isFinite(wind) ? wind : 0, v = w.toFixed(1);
  if (w > limit) return en
    ? `“${v} meters a second, and the limit is ${limit}. The red flag is up. Even I don’t go out in this, and I’ve done some stupid things.”`
    : `「現在 ${v} 公尺，停駛線是 ${limit}。紅旗掛著呢。這種風連我都不出去，而我可是做過不少蠢事的人。」`;
  if (w > limit * 0.7) return en
    ? `“${v} meters a second, against a limit of ${limit}. The cages still run. Hold the rail, and hold your hat harder.”`
    : `「${v} 公尺，離停駛線 ${limit} 還有一點。吊籠照開，欄杆抓好，帽子抓更緊。」`;
  return en
    ? `“${v} meters a second. For this canyon that’s a nap. Go now, while the ropes are being polite.”`
    : `「${v} 公尺。以這座峽谷來說算是在打盹。要過就趁現在，繩子難得這麼客氣。」`;
}
