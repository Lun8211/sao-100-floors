// 支線：任務、對話、進度和旗標的規則。不碰畫面，Node 可以直接測。
// 主線照舊由 story.js 決定。這裡只在原本的對話裡多放幾個選項，主線的步驟不受影響。
// 劇情取自 story-and-quests.md 第四節和 floors/floor-043/npcs/。每句依序為中文、英文。
import { defineQuests } from '../../shared/quest-log/quest-log.js';
import { step } from './layout.js';
import { pastAct1 } from './passage.js';
import { PINK, spotOf } from './rail-plan.js';
import { blankPlot, gatherPlot, plotGoals, plotKeepsakes, plotQuests, plotTitles, plotTopics, recordPlot, settledPlot } from './plot-plan.js';

const { sin, cos, max } = Math;
export const FLOOR = 43;
export const RISE = 'side-one-notch-higher',
  SLOPE = 'side-empty-downhill',
  LOG = 'side-repair-log';

// ---- 地點 ----
// 礦軌底下鬆了的三處釘子，都在支架旁邊，走得到。
export const spikes = [
  { id: 'spike1', ...spotOf(-24.5, 975) },
  { id: 'spike2', ...spotOf(-44, 1266) },
  { id: 'spike3', ...spotOf(-40.5, 1500) },
];
// 早班貨送到淺粉花海另一頭的驛亭。
const pink = (x, r) => {
  const a = 4.5 * step;
  return { x: r * sin(a) + x * cos(a), z: x * sin(a) - r * cos(a) };
};
export const relay = { id: 'relay', ...pink(-8, 1284), zone: PINK };
// 早班的時限，從接下貨開始算。趕不上照樣收貨，只是沒有加急費。
export const rush = { seconds: 150, bonus: 2500 };
// 插了紅旗以後，台地外緣這一圈不落棘輪釘。單位是公尺，從台地邊往裡算。
export const lane = 4.5;

// ---- 任務 ----
export const sideQuests = defineQuests([
  {
    floor: FLOOR,
    id: RISE,
    title: '高一格',
    steps: [
      { id: 'ask-weaver', text: '到水街染坊，聽織工怎麼說' },
      { id: 'cut-spindle', text: '到製輪院，請阿爾登車一支分段短軸' },
      { id: 'pass-rule', text: '到望塔街口，請加雷斯量過尺寸並批條' },
      { id: 'raise-awning', text: '回蜜餅攤，替榛婆裝上新棚桿' },
    ],
    reward: { id: 'key_f043_honeycake_recipe', kind: 'key_item', col: 1800 },
  },
  {
    floor: FLOOR,
    id: SLOPE,
    title: '空車下坡',
    steps: [
      { id: 'walk-route', text: '照選好的路線走完這一趟' },
      { id: 'report-cart', text: '回金街口，向洛安交差' },
    ],
    reward: { id: 'f043_side_slope', kind: 'service', col: 1800 },
  },
  {
    floor: FLOOR,
    id: LOG,
    title: '失控機偶的維修日誌',
    steps: [
      { id: 'mend-three', text: '收著劍，修好三種花海機偶' },
      { id: 'report-log', text: '回製輪院，把聽到的話說給阿爾登' },
    ],
    reward: { id: 'coat_f043_five_shuttle_shawl', kind: 'item', col: 2400 },
  },
  ...plotQuests,
]);
export const sideTitles = {
  [RISE]: ['高一格', 'One Notch Higher'],
  [SLOPE]: ['空車下坡', 'Empty Downhill'],
  [LOG]: ['失控機偶的維修日誌', 'The Runaway Automata Log'],
  ...plotTitles,
};
// at 是要找的人，place 是城外的地點。text 可以看進度換說法。
export const sideGoals = {
  'ask-weaver': { quest: RISE, at: 'dyer', text: ['到水街染坊，聽織工怎麼說', 'Hear the weaver out at the dye shop on Tower Avenue'] },
  'cut-spindle': { quest: RISE, at: 'alden', text: ['到製輪院，請阿爾登車一支分段短軸', 'Ask Alden at the Wheelwright Yard to turn a sectioned spindle'] },
  'pass-rule': { quest: RISE, at: 'gareth', text: ['到望塔街口，請加雷斯量過尺寸並批條', 'Have Gareth measure it and sign the permit at the head of Tower Avenue'] },
  'raise-awning': { quest: RISE, at: 'hazel', turnIn: true, text: ['回蜜餅攤，替榛婆裝上新棚桿', 'Return to the stall and fit the new awning rod for Granny Hazel'] },
  'walk-route': { quest: SLOPE, text: ['照選好的路線走完這一趟', 'Finish the run along the route you chose'] },
  'report-cart': { quest: SLOPE, at: 'rowan', turnIn: true, text: ['回金街口，向洛安交差', 'Report back to Rowan by the Metal Gate'] },
  'mend-three': { quest: LOG, text: ['收著劍，修好三種花海機偶', 'Sword sheathed, mend three kinds of meadow automata'] },
  'report-log': { quest: LOG, at: 'alden', turnIn: true, text: ['回製輪院，把聽到的話說給阿爾登', 'Return to the Wheelwright Yard and tell Alden what you heard'] },
  ...plotGoals,
};
export const routes = {
  field: ['穿過淺粉花海，把早班貨送到驛亭', 'Cut through the pink meadow and deliver the early freight to the relay post'],
  ridge: ['沿鳴鉚嶺的礦軌走，在三處鬆釘旁插上紅旗', 'Follow the ridge railway and plant red flags by the three loose spikes'],
};
// 支線給的東西。放進共用存檔時照這裡的名稱。
export const keepsakes = {
  key_f043_honeycake_recipe: { name_zh: '焦糖蜜餅的配方', name_en: 'Caramel Honey Cake Recipe' },
  coat_f043_five_shuttle_shawl: { name_zh: '五梭繡紋披肩', name_en: 'Five-Shuttle Embroidered Shawl', category: 'equipment' },
  ...plotKeepsakes,
};

// ---- 進度 ----
// 世界裡留下的痕跡。任務走到第幾步由任務日誌保存。
// rod 棚桿裝好了，route 選了哪條路，flags 插好的旗，seed 簽過聯運單，badge 領過校準師的稱號，veiled 替舊幼鹿蓋過帆布。
export const untouched = () => ({ rod: false, route: '', flags: [], seed: false, badge: false, veiled: false, ...blankPlot() });
const marks = ['rod', 'seed', 'badge', 'veiled'];
export function gather(kept, now) {
  const k = kept && typeof kept === 'object' ? kept : {},
    list = [...(Array.isArray(k.flags) ? k.flags : []), ...now.flags],
    out = { route: now.route || (k.route in routes ? k.route : ''), flags: spikes.map((o) => o.id).filter((id) => list.includes(id)) };
  for (const id of marks) out[id] = k[id] === true || now[id];
  return Object.assign(out, gatherPlot(k, now));
}
export function owesSide(doc, now) {
  const kept = doc?.floor043_world?.side,
    next = gather(kept, now),
    blank = gather(null, untouched());
  return !!doc && Object.keys(next).some((id) => JSON.stringify(next[id]) !== JSON.stringify((kept ?? blank)[id]));
}
// 在 patch 裡呼叫。旗標和東西一次寫完，寫過就不再給，之後劇情收走的也不會補回來。
export function recordSide(w, now) {
  const world = w.world() ?? {},
    past = world.side ?? {},
    side = gather(past, now);
  w.setWorld({ ...world, side });
  const give = (id) => !w.hasKeyItem(id) && w.addKeyItem({ item_id: id, ...keepsakes[id], ...(keepsakes[id].category ? { indestructible: true } : {}) });
  if (side.rod) w.setFlag('flag_f043_shutter_rod_built', true);
  if (side.rod && past.rod !== true) give('key_f043_honeycake_recipe');
  if (side.flags.length === spikes.length) w.setFlag('flag_f043_minecart_markers', true);
  if (side.seed) w.setFlag('flag_f043_caravan_seed_to_f048', true);
  if (side.badge && past.badge !== true) give('coat_f043_five_shuttle_shawl');
  recordPlot(w, past, side, give);
}
// 修好了幾種機偶。同一種修再多隻也算一種。
export const kindsOf = ({ grove, kiln, rail, tide, quarry }) => (grove.mended > 0) + (kiln.tuned > 0) + (rail.honeyed > 0) + (tide.settled > 0) + (quarry.glazed > 0);
// 一條支線走到哪裡：new 還沒接，步驟的代號，ready 走完未領，done 已領。
export function sideStage(log, id) {
  const state = log.state(FLOOR, id);
  return state === 'unknown' ? 'new' : state === 'active' ? log.next(FLOOR, id).id : state;
}
// 世界裡已經做到的步驟，不必再說話。c 見 topicsOf()。
export const settled = (id, c) => (id === 'mend-three' ? c.kinds >= 3 : id === 'walk-route' ? c.side.route === 'ridge' && c.side.flags.length === spikes.length : settledPlot(id, c));

// ---- 話題 ----
// who 是跟誰說，when 看得到的條件，text 是選項的字，nodes 從 start 開始，寫法同 story.js。
// mark 是頭上的記號：offer 有新的支線，turn 等著交差。
// do 只有三種：side:accept:任務、side:step:步驟、side:set:做了什麼。
const bye = { text: ['先這樣。', 'That’s all for now.'] };
const reeds = [
  ['五座城門的拱梁裡各鑲著一根銅簧。依金、水、木、火、土排開，正好是早市那四個音，再加上土門最細最亮的那一聲。', 'Each of the five gate arches holds a brass reed. Metal, Water, Wood, Fire, Earth, in that order. That’s the four notes of the market tune, plus the thin bright one from the Earth Gate.'],
  ['去廣場噴泉邊的銅管架，照這五座門的順序敲敲看。', 'Go to the rack of chimes by the plaza fountain and strike them in the order of the gates.'],
];
export const topics = [
  // ---- 高一格 ----
  {
    id: 'rise-ask', who: 'hazel', mark: 'offer',
    when: (c) => c.step(RISE) === 'new' && pastAct1(c.stage),
    text: ['妳怎麼老踮著腳捲棚布？', 'Why are you always on tiptoe with that awning?'],
    nodes: {
      start: {
        lines: [
          ['別看我這棚布拉得憋屈，再高半指，加雷斯就要拿銅尺敲我啦！', 'It’s hung this low for a reason. Half a finger higher and Gareth comes after me with that brass ruler!'],
          ['可不拉高，又看不清湖對岸的門紋。拉高了，隔壁染坊的小夥子又要喊曬壞靛藍布。', 'But if I leave it down I can’t see the marks across the lake. And if I raise it, the young weaver next door cries that the sun is ruining the indigo.'],
          ['你腿腳快，幫我去問問那孩子，到底怕曬到哪裡？', 'You’ve got quick legs. Go and ask that weaver for me: which part is it that can’t take the sun?'],
        ],
        choices: [{ text: ['我去問問。', 'I’ll go and ask.'], do: ['side:accept:' + RISE] }, bye],
      },
    },
  },
  {
    id: 'rise-weaver', who: 'dyer', mark: 'turn',
    when: (c) => c.step(RISE) === 'ask-weaver',
    text: ['（問問裡面的織工。）', '(Call in to the weaver.)'],
    nodes: {
      start: {
        lines: [
          ['（布簾後面探出一雙染成藍色的手，接著是一張年輕的臉。）榛婆讓你來的？我就知道。', '(A pair of blue-stained hands parts the curtain, then a young face appears.) Granny Hazel sent you? I knew it.'],
          ['我不是跟長輩過不去。靛藍要陰乾三天，正午那一個時辰曬到就褪，一匹布就白染了。', 'I’m not trying to be difficult. Indigo has to dry three days in the shade. One hour of noon sun fades it, and the whole bolt is wasted.'],
          ['其實早上和傍晚拉高都沒關係，就怕中午。要是棚布能分成兩段，各捲各的就好了。', 'Mornings and evenings she can roll it as high as she likes. It’s only noon I’m afraid of. If the awning came in two sections, we could each roll our own.'],
        ],
        choices: [{ text: ['分成兩段。我去找阿爾登。', 'Two sections. I’ll find Alden.'], do: ['side:step:ask-weaver'] }],
      },
    },
  },
  {
    id: 'rise-spindle', who: 'alden', mark: 'turn',
    when: (c) => c.step(RISE) === 'cut-spindle',
    text: ['能車一支分段的棚桿嗎？', 'Can you turn an awning rod in two sections?'],
    nodes: {
      start: {
        lines: [
          ['榛婆的棚子？早該換了。她那根桿子是我學徒時車的，五十年了。', 'Hazel’s awning? Long overdue. I turned that rod as an apprentice. Fifty years ago.'],
          ['短軸兩支，中間一個黃銅卡榫。卡上是一根，鬆開各轉各的。吃刀淺一點，風大也不會自己鬆。', 'Two short spindles with a brass catch between. Locked, it’s one rod. Unlocked, each half turns alone. I’ll take a light cut so the wind can’t work it loose.'],
          ['（車床響了一陣。）好了。公差半根頭髮。先別急著裝，拿去給加雷斯量，免得他又來敲我的門。', '(The lathe runs for a while.) Done. Half a hair out, no more. Don’t fit it yet. Let Gareth measure it first, or he’ll be knocking on my door.'],
        ],
        choices: [{ text: ['收下短軸。', 'Take the spindle.'], do: ['side:step:cut-spindle'] }],
      },
    },
  },
  {
    id: 'rise-permit', who: 'gareth', mark: 'turn',
    when: (c) => c.step(RISE) === 'pass-rule',
    text: ['請幫我量量這支棚桿。', 'Would you measure this awning rod?'],
    nodes: {
      start: {
        lines: [
          ['（伸縮銅尺啪地拉開，沿著短軸量了兩遍。）捲到最高，離窗框銅線還有兩公釐。合規。', '(The brass ruler snaps open and runs along the spindle twice.) Rolled all the way up, it clears the copper line by two millimetres. Compliant.'],
          ['規矩不是為了刁難她。棚布一過線，從廣場就看不見孤塔還缺哪枚刻紋，整條街都看不見。', 'The rule was never meant to trouble her. One awning over the line and nobody on this street can see which marks the tower is missing.'],
          ['能兩邊都顧到，我求之不得。批條拿去。', 'If it can suit both of them, nothing would please me more. Here’s the permit.'],
        ],
        choices: [{ text: ['收下批條。', 'Take the permit.'], do: ['side:step:pass-rule'] }],
      },
    },
  },
  {
    id: 'rise-fit', who: 'hazel', mark: 'turn',
    when: (c) => c.step(RISE) === 'raise-awning',
    text: ['新棚桿來了，我幫妳裝上。', 'The new rod is here. Let me fit it.'],
    nodes: {
      start: {
        lines: [
          ['（卡榫喀的一聲咬住，靠街的那一半棚布慢慢捲了上去。）', '(The catch clicks home, and the half of the awning on the street side rolls slowly up.)'],
          ['哎呀，看見了，看見了！不用踮腳也看得見！隔壁那半邊還好好垂著，布一點都沒曬到。', 'Oh, I can see it! I can see it without standing on my toes! And the other half is still hanging, so not a thread of that indigo gets the sun.'],
          ['這張紙你收著，我老伴留下的蜜餅方子。以後你自己烤，不用跟我買。', 'Keep this paper. It’s my late husband’s honey-cake recipe. Bake your own from now on and save your money.'],
          ['還有，去謝謝加雷斯。他守著五道門，門裡的銅簧怎麼響，他最清楚。', 'And go and thank Gareth. He looks after the five gates, and nobody knows better how their reeds sound.'],
        ],
        choices: [{ text: ['收下配方。', 'Take the recipe.'], do: ['side:step:raise-awning'] }],
      },
    },
  },
  {
    id: 'rise-reeds', who: 'gareth',
    when: (c) => c.side.rod && !c.fork,
    text: ['榛婆說，你知道銅簧怎麼響。', 'Hazel says you know how the reeds sound.'],
    nodes: { start: { lines: [['新棚桿我早上量過了，一公釐都沒超線，手藝漂亮！', 'I measured the new rod this morning. Not a millimetre over. Fine work!'], ...reeds] } },
  },
  {
    id: 'rise-indigo', who: 'hazel',
    when: (c) => c.side.rod && c.open,
    text: ['陪妳坐一會兒。', 'Let me sit with you a while.'],
    nodes: {
      start: {
        lines: [
          ['來，坐下歇歇腿。你看靠裡頭這截棚布，還留著四十年前沒曬褪的舊靛藍呢。', 'Come, rest your legs. See the inner end of this awning? It still has the old indigo from forty years back, never faded.'],
          ['從前捲不到這麼高，我都忘了它本來是什麼顏色。', 'It never rolled up this far before. I’d forgotten what colour it used to be.'],
        ],
      },
    },
  },

  // ---- 空車下坡 ----
  {
    id: 'slope-ask', who: 'rowan', mark: 'offer',
    when: (c) => c.step(SLOPE) === 'new' && pastAct1(c.stage) && c.lit.includes('fire') && !c.hauling,
    text: ['車空著，不出門？', 'Your cart’s empty. Not going out?'],
    nodes: {
      start: {
        lines: [
          ['嘿，搭把手？這趟有兩條走法。', 'Hey, lend a hand? There are two ways to do this run.'],
          ['一條穿過淺粉花海搶早班。一百五十秒內送到對面的驛亭，多給兩千五百柯爾加急費。', 'One cuts through the pink meadow for the early shift. Reach the relay post on the far side inside a hundred and fifty seconds and there’s 2,500 Col extra for the rush.'],
          ['另一條不趕時間。沿著鳴鉚嶺的礦軌慢慢走，聽到哪顆釘子鬆了，就在旁邊插一面紅旗。沒有加急費，可是旗子會一直留在那裡。', 'The other’s in no hurry. Walk the ridge railway slowly, and wherever a spike sounds loose, plant a red flag beside it. No rush money, but the flags stay there for good.'],
          ['只能選一條。滿車只聽得見重，空車才聽得見哪裡要命。', 'You only get one. A full cart just sounds heavy. It’s the empty one that tells you what’ll kill you.'],
        ],
        choices: [
          { text: ['走花海，搶早班。', 'The meadow. Let’s make the early shift.'], do: ['side:set:field', 'side:accept:' + SLOPE], to: 'field' },
          { text: ['慢慢走，把旗插好。', 'The slow way. Let’s get the flags in.'], do: ['side:set:ridge', 'side:accept:' + SLOPE], to: 'ridge' },
          bye,
        ],
      },
      field: { lines: [['痛快！出金門往左那片粉的，一直走到底，看到掛燈的亭子就是。藥罐蟲別理牠，跑就對了。', 'That’s the spirit! Out of the Metal Gate, left into the pink, straight on to the end. Look for the shelter with the lantern. Ignore the vialbugs and run.'], ['開始計時了，走！', 'Clock’s running. Go!']] },
      ridge: { lines: [['好，我喜歡你。三面旗拿著，出金門沿著軌道底下走。', 'Good, I like you. Take these three flags and follow the track from below, out of the Metal Gate.'], ['鬆掉的那幾顆，風一吹就叮叮響，走近就聽得出來。', 'The loose ones ring whenever the wind blows. You’ll hear them once you’re close.']] },
    },
  },
  {
    id: 'slope-report', who: 'rowan', mark: 'turn',
    when: (c) => c.step(SLOPE) === 'report-cart',
    text: ['這一趟跑完了。', 'The run is done.'],
    nodes: {
      start: (c) =>
        c.side.route === 'ridge'
          ? {
              lines: [
                ['三面都插好了？我剛才推空車滾了一趟，叮叮聲全在旗子旁邊，一顆沒漏。', 'All three planted? I just rolled an empty cart down there. Every rattle was right beside a flag. You didn’t miss one.'],
                ['我在上頭的台地邊上也照著插了一圈。以後跟那頭老龍打，貼著紅旗外緣繞，棘輪釘刮不著你腳後跟。', 'I’ve flagged the rim of the upper terrace to match. When you fight that old dragon, keep to the outside of the flags and the ratchet spikes won’t touch your heels.'],
              ],
              choices: [{ text: ['收下工錢。', 'Take the pay.'], do: ['side:step:report-cart'] }],
            }
          : {
              lines: [
                ['驛亭的燈亮了，我在這頭都看得見！', 'The relay lantern’s lit. I could see it from here!'],
                ['嶺上那幾顆鬆釘我改天自己去標。你跑得這麼快，不去送貨可惜了。', 'I’ll mark those loose spikes on the ridge myself some other day. You’re wasted on anything but deliveries with legs like that.'],
              ],
              choices: [{ text: ['收下工錢。', 'Take the pay.'], do: ['side:step:report-cart'] }],
            },
    },
  },
  {
    id: 'slope-seed', who: 'rowan', mark: 'offer',
    when: (c) => c.step(SLOPE) === 'done' && c.lit.includes('metal') && !c.side.seed && !c.hauling,
    text: ['那三張空白聯運單呢？', 'What about those three blank waybills?'],
    nodes: {
      start: {
        lines: [
          ['就等你開口！《雲帆商隊》的北段貨單，要一位走過這條路的人核章。', 'I was waiting for you to ask! The Cloudsail Caravan’s northern waybills need the mark of someone who has walked the road.'],
          ['五梭的疊鋼樣品先寄到第四十八層。中間隔著好幾層還沒打通，所以急不得，但單子得先開。', 'Samples of Five-Shuttle steel, bound for Floor 48. There are floors in between that nobody has cleared, so there’s no rush. But the paper has to come first.'],
        ],
        choices: [{ text: ['在聯運單上簽名。', 'Sign the waybills.'], do: ['side:set:seed'], to: 'signed' }, bye],
      },
      signed: { lines: [['（小銅槌往天上一拋，反手接住。）成了！等上面的路通了，頭一車就算你的功勞。', '(The little copper hammer spins into the air and lands back in hand.) Done! When the road up there opens, the first load goes to your credit.']] },
    },
  },
  {
    id: 'slope-flags', who: 'rowan',
    when: (c) => c.step(SLOPE) === 'done' && c.side.route === 'ridge' && c.lit.includes('metal') && c.side.seed,
    text: ['紅旗派上用場了。', 'The flags came in handy.'],
    nodes: { start: { lines: [['慢走那一段值回票價了吧？釘子一根都刮不著你腳後跟！', 'Worth the slow walk, wasn’t it? Not one spike near your heels!']] } },
  },

  // ---- 失控機偶的維修日誌 ----
  {
    id: 'log-ask', who: 'alden', mark: 'offer',
    when: (c) => c.step(LOG) === 'new' && c.lit.includes('wood'),
    text: ['修好的木傀會說話。', 'The puppet spoke after I mended it.'],
    nodes: {
      start: {
        lines: [
          ['你聽見了？……那是發條留聲銅簧。齒輪歸零那一刻，會把停擺前最後一句工務廣播刮出來。', 'You heard it? …That’s the clockwork reed. When the gears run back to zero, it scrapes out the last work report from before they stopped.'],
          ['花海裡那十種東西，有一半的傳動軸是我當年帶著五家行會校準下線的。我不想看牠們全被當成經驗值砍碎。', 'Ten kinds of machine out in those meadows, and half of their drive shafts left my bench. I’d rather not see every one of them cut to pieces for experience.'],
          ['替我修三種。劍收著，帶對東西，聽牠們說完。五種都聽得到，那更好。', 'Mend three kinds for me. Sword sheathed, the right part in hand, and hear them out. If you get to all five, better still.'],
        ],
        choices: [{ text: ['我替你去聽。', 'I’ll listen for you.'], do: ['side:accept:' + LOG], to: 'what' }, bye],
      },
      what: {
        lines: [
          ['木傀要紅絲潤軸桐油，染坊有。幼鹿要校準微齒輪，我這裡有。藥罐蟲愛吃蜂蜜，去找榛婆。', 'Puppets take silk spindle oil, from the dye shop. Fawns take a calibration cog, which I sell. Vialbugs love honey. See Hazel.'],
          ['雛怪聽小鈴，漁具鋪掛著一排。獵犬裂了要補釉，金街銀器店。', 'Chicks settle to a silver bell, and the tackle shop has a row of them. A cracked hound needs glaze, from the silver shop on Rivet Street.'],
        ],
      },
    },
  },
  {
    id: 'log-report', who: 'alden', mark: 'turn',
    when: (c) => c.step(LOG) === 'report-log',
    text: ['我聽到牠們說的話了。', 'I heard what they had to say.'],
    nodes: {
      start: {
        lines: [
          ['（他翻開一本邊角磨圓的手札，一句一句記下來。）……推車減速三成。棚布離銅線兩公釐。對，這是牠們的口氣。', '(He opens a logbook with rounded corners and writes it down line by line.) …Slow the cart by three tenths. Awning two millimetres clear. Yes. That’s how they talked.'],
          ['花海裡還有幾只舊鐵箱，是當年放備料的。位置我替你標在圖上。', 'There are a few old iron chests out there where we kept spare parts. I’ll mark them on your map.'],
          ['這件披肩也拿去。針腳是木傀的雙絞鎖邊，三十年沒人縫得這麼規整了。', 'Take this shawl too. That’s a puppet’s double-twist hem. Nobody has sewn one this even in thirty years.'],
          ['外頭那些年輕人要是問你是誰，就說是星芒校準師。這個名號，我批准的。', 'If the young ones ask who you are, tell them you’re a Starbloom Calibrator. I’m the one who grants that name.'],
        ],
        choices: [{ text: ['收下披肩。', 'Take the shawl.'], do: ['side:step:report-log'] }],
      },
    },
  },
  {
    id: 'log-canvas', who: 'alden', mark: 'turn',
    when: (c) => c.step(LOG) === 'done' && c.kinds === 5 && !c.side.veiled,
    text: ['五種都修好了，也都聽完了。', 'I’ve mended all five and heard every one.'],
    nodes: {
      start: {
        lines: [
          ['五種都……', 'All five…'],
          ['（他摘下黃銅放大鏡，用沾滿木屑的手背抹過眼角，走到桌角那具拆了一半的舊幼鹿旁邊。）', '(He takes off the brass loupe, wipes his eye with the back of a sawdusty hand, and walks over to the half-dismantled fawn at the corner of the bench.)'],
          ['原來那群老夥計，到卡死前一秒，還在替城裡報天氣啊。', 'So the old crew were still giving the city its weather report, right up to the second they seized.'],
          ['（他把帆布拉起來，輕輕蓋上。）謝了，孩子。這把老骨頭，總算沒白造牠們一場。', '(He draws the canvas up and lays it gently over.) Thank you, child. Then I didn’t build them for nothing after all.'],
        ],
        choices: [{ text: ['陪他站一會兒。', 'Stand with him a while.'], do: ['side:set:veiled'] }],
      },
    },
  },
];
topics.push(...plotTopics);
// 此刻和這個人有哪些話可說。c：stage 主線走到哪、lit 亮了哪幾境、side 進度、step(任務) 走到哪、
// kinds 修過幾種機偶、fork 音叉拿了沒有、open 塔門開了沒有、hauling 洛安正忙著主線的事、
// cleared 守層戰打完沒有、hour 白天零、日暮一、夜晚二。
export const topicsOf = (who, c) => topics.filter((t) => t.who === who && t.when(c));
// 段落、台詞和選項都可以看進度換說法。
export function resolve(made, c) {
  const node = typeof made === 'function' ? made(c) : made,
    of = (v) => (typeof v === 'function' ? v(c) : v);
  return typeof node.lines === 'function' || typeof node.choices === 'function' ? { ...node, lines: of(node.lines), ...(node.choices ? { choices: of(node.choices) } : {}) } : node;
}
// 把話題接進原本的對話。原本的段落一字不改，只在開頭那段多出選項。
export function weave(script, list, c) {
  if (!list.length || script.start.view) return script;
  const out = { ...script },
    own = script.start.choices ?? [],
    last = own.length && !own.at(-1).do && !own.at(-1).to ? own.at(-1) : null,
    added = [];
  for (const t of list) {
    const name = (id) => `${t.id}.${id}`;
    added.push({ text: t.text, to: name('start') });
    for (const [id, made] of Object.entries(t.nodes)) {
      const node = resolve(made, c);
      out[name(id)] = node.choices ? { ...node, choices: node.choices.map((o) => (o.to ? { ...o, to: name(o.to) } : o)) } : node;
    }
  }
  out.start = { ...script.start, choices: [...own.filter((o) => o !== last), ...added, last ?? bye] };
  return out;
}
// 倒數還剩幾秒。沒有在趕路就是 null。
export const leftOf = (since, now) => (since === null ? null : max(0, rush.seconds - (now - since) / 1000));
export const inLane = (t, home, radius) => Math.hypot(t.x - home.x, t.z - home.z) > radius - lane;
