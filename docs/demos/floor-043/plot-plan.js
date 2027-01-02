// 五條後段支線的規則和對話：《被改寫的潮汐表》《沉湖的銀梭遺物箱》《平抑結晶潮》，還有打完守層戰才有的兩條。
// 不碰畫面，Node 可以直接測。劇情取自 story-and-quests.md 第二、四節。每句依序為中文、英文。
import { gate, step } from './layout.js';
import { pastAct1 } from './passage.js';
import { rooms } from './rooms-plan.js';
import { benches } from './wisteria-plan.js';
import { stairAt, threshold, TOP } from './spire-plan.js';

const { sin, cos, max } = Math;
export const FLOOR = 43;
export const TIDE = 'side-rewritten-tide',
  CHEST = 'side-silver-chest',
  FAIR = 'side-fair-price',
  CRATE = 'side-amber-crate',
  MORNING = 'side-fifth-morning';

// ---- 地點 ----
const along = (i, r, x) => ({ x: r * sin(i * step) + x * cos(i * step), z: x * sin(i * step) - r * cos(i * step) });
const blue = (x, r) => along(0.5, r, x);
const facing = (p, q) => Math.atan2(q.x - p.x, q.z - p.z);
const spot = (id, at, name, prompt, more) => ({ id, ...at, name, prompt, wide: 0.9, talk: true, ...more });
// 街上和城外走近就能查看的地方。zone 有寫的在城外。
export const places = [
  spot('mailbox', { x: 12.6, z: 0.9 }, ['銅綠郵筒', 'Verdigris Mailbox'], ['看看郵筒', 'Check the mailbox']),
  spot('paper', along(2, 150, 14.4), ['木街紙坊', 'Wood Avenue Paper Mill'], ['敲敲紙坊的櫃檯', 'Knock at the paper mill']),
  spot('watch', along(0, 194.6, 14.4), ['金街鐘錶鋪', 'Rivet Street Clock Shop'], ['敲敲鐘錶鋪的櫃檯', 'Knock at the clock shop']),
  spot('wreck', blue(33, 1172), ['擱淺的碎舟', 'Broken Boat'], ['翻看碎舟', 'Search the broken boat'], { zone: 'F01', wide: 1.8 }),
  spot('pier', along(1, gate - 6.4, -9.2), ['水門釣位', 'Water Gate Fishing Spot'], ['在湖邊下竿', 'Cast a line'], { wide: 1.2 }),
  spot('bench-plaza', along(2.5, 21, 3), ['日晷旁的長椅', 'Bench by the Sundial'], ['坐下等一等', 'Sit and wait']),
  spot('bench-pier', along(1, gate - 13, -8), ['曬索亭的長椅', 'Bench by the Winch Shed'], ['坐下等一等', 'Sit and wait']),
  // 紫藤城的樹根長椅和河邊長椅。站在椅子前面一公尺就能坐。
  ...(benches.filter((o) => o.sit).map((o) => spot('bench-' + o.id, { x: o.x + sin(o.yaw) * 1.05, z: o.z + cos(o.yaw) * 1.05 }, /^root/.test(o.id) ? ['樹根長椅', 'Bench among the Roots'] : ['花河長椅', 'Bench by the Flower Stream'], ['坐下等一等', 'Sit and wait']))),
];
export const placeOf = (id) => places.find((o) => o.id === id);
// 貨棧門外等人的地方。只在夜裡、只有還沒處置的時候才有人。
const depotDoor = rooms.depot.door,
  beside = 1 - 4.6 / Math.hypot(depotDoor.x, depotDoor.z);
// 站在門的旁邊，不能和門疊在一起，不然只推得到門。
export const runner = spot('runner', { x: depotDoor.x * beside, z: depotDoor.z * beside }, ['斷梭客的聯絡人', 'The Shuttlebreakers’ Runner'], ['攔住巷口的人', 'Stop the figure in the alley'], { wide: 1.4, yaw: Math.atan2(depotDoor.x, depotDoor.z), model: '../../shared/models/npcs/npc_intel_ranger.glb', height: 1.72, tune: 'npc_male', gone: true });
// 孤塔離地三十公尺的牆縫，和梯子頂端。梯子通到第一座橋的上方，換到另一道樓梯。
const crack = 142,
  ledge = 440;
const tread = (side, j, r) => {
  const { u, v, y } = stairAt(side, j, r);
  return { u, v, y };
};
export const ladder = { foot: tread(1, crack), top: tread(-1, ledge), rise: stairAt(-1, ledge).y - stairAt(1, crack).y };
export const doorsill = { id: 'doorsill', x: threshold.x, y: TOP, z: threshold.z };

// ---- 任務 ----
export const plotQuests = [
  {
    id: TIDE,
    title: '被改寫的潮汐表',
    steps: [
      { id: 'gather-clues', text: '查清楚兩道傷、假潮汐表、墨和懷錶' },
      { id: 'ask-warrant', text: '把四條線索帶給柯林' },
      { id: 'sign-warrant', text: '請加雷斯簽下巡查令' },
      { id: 'search-depot', text: '入夜以後，搜查水門暗巷的貨棧' },
      { id: 'judge-shuttle', text: '決定怎麼處置斷梭客' },
    ],
    reward: { id: 'f043_side_tide', kind: 'service', col: 2600 },
  },
  {
    id: CHEST,
    title: '沉湖的銀梭遺物箱',
    steps: [
      { id: 'fish-chest', text: '白天或日暮，在水門湖邊釣起鐵箱' },
      { id: 'return-chest', text: '把遺物送到禮拜堂，或交給瓦爾' },
    ],
    reward: { id: 'gear_f043_lake_grip', kind: 'item', col: 1800 },
  },
  {
    id: FAIR,
    title: '平抑結晶潮',
    steps: [
      { id: 'fill-orders', text: '打鐵、調藥、料理，補齊公益攤的貨' },
      { id: 'report-prices', text: '回星芒旅店，向賽琳娜交差' },
    ],
    reward: { id: 'f043_side_fair', kind: 'service', col: 3000 },
  },
  {
    id: CRATE,
    title: '琥珀燈籍與無字銅別針',
    steps: [
      { id: 'seal-ash', text: '向瑪拉要一包冷卻窯灰' },
      { id: 'stamp-crate', text: '請阿爾登在貨箱上打鋼印' },
      { id: 'mark-bill', text: '請灰雀替貨票蓋上真戳' },
      { id: 'climb-threshold', text: '到孤塔頂上，和柯林站到第 44 層的門前' },
    ],
    reward: { id: 'key_f043_five_shuttle_pin', kind: 'key_item' },
  },
  {
    id: MORNING,
    title: '五聲齊鳴之晨',
    steps: [
      { id: 'sleep-loft', text: '到星芒旅店二樓的望塔客房睡一晚' },
      { id: 'open-window', text: '清晨六點，推開朝塔的窗' },
    ],
    reward: { id: 'key_f043_echo_of_five_shuttles', kind: 'key_item' },
  },
].map((q) => ({ floor: FLOOR, ...q }));
export const plotTitles = {
  [TIDE]: ['被改寫的潮汐表', 'The Rewritten Tide Table'],
  [CHEST]: ['沉湖的銀梭遺物箱', 'The Silver Shuttle Chest'],
  [FAIR]: ['平抑結晶潮', 'A Fair Price for Crystals'],
  [CRATE]: ['琥珀燈籍與無字銅別針', 'Amber Papers and a Blank Pin'],
  [MORNING]: ['五聲齊鳴之晨', 'The Morning of Five Notes'],
};
const goal = (quest, at, text, more) => ({ quest, at, text, ...more });
export const plotGoals = {
  'gather-clues': goal(TIDE, null, ['查清楚兩道傷、假潮汐表、墨和懷錶', 'Trace the two cuts, the forged chart, the ink and the watch']),
  'ask-warrant': goal(TIDE, 'corin', ['把四條線索帶給柯林', 'Take the four clues to Corin']),
  'sign-warrant': goal(TIDE, 'gareth', ['請加雷斯簽下巡查令', 'Have Gareth sign the search warrant']),
  'search-depot': goal(TIDE, null, ['入夜以後，搜查水門暗巷的貨棧', 'After dark, search the depot in the Water Gate alley']),
  'judge-shuttle': goal(TIDE, 'corin', ['把證據交給柯林，或入夜後獨自攔住貨棧門口的人', 'Give Corin the evidence, or wait for dark and stop the runner at the depot alone']),
  'fish-chest': goal(CHEST, null, ['白天或日暮，在水門湖邊釣起鐵箱', 'By day or at dusk, fish the iron chest out at the Water Gate']),
  'return-chest': goal(CHEST, null, ['把遺物送到禮拜堂，或交給瓦爾', 'Take the belongings to the chapel, or give them to Val'], { turnIn: true }),
  'fill-orders': goal(FAIR, null, ['打鐵、調藥、料理，補齊公益攤的貨', 'Forge, brew and cook to stock the fair-price stalls']),
  'report-prices': goal(FAIR, 'selena', ['回星芒旅店，向賽琳娜交差', 'Report to Selena at the Starbloom Inn'], { turnIn: true }),
  'seal-ash': goal(CRATE, 'marla', ['向瑪拉要一包冷卻窯灰', 'Ask Marla for a packet of cold kiln ash']),
  'stamp-crate': goal(CRATE, 'alden', ['請阿爾登在貨箱上打鋼印', 'Have Alden stamp the crate']),
  'mark-bill': goal(CRATE, 'wren', ['請灰雀替貨票蓋上真戳', 'Have Wren put the true seal on the bill']),
  'climb-threshold': goal(CRATE, null, ['到孤塔頂上，和柯林站到第 44 層的門前', 'Stand with Corin at the Floor 44 door on top of the tower'], { turnIn: true }),
  'sleep-loft': goal(MORNING, null, ['到星芒旅店二樓的望塔客房睡一晚', 'Sleep in the tower-view room at the Starbloom Inn']),
  'open-window': goal(MORNING, null, ['清晨六點，推開朝塔的窗', 'At six in the morning, open the tower window'], { turnIn: true }),
};
export const plotKeepsakes = {
  key_f043_forged_tide_chart: { name_zh: '被竄改的鏡堤潮汐表', name_en: 'Forged Mirror-Dike Tide Chart' },
  key_f043_tower_shortcut_map: { name_zh: '孤塔牆縫維修梯圖紙', name_en: 'Lone Tower Maintenance Shaft Map' },
  key_f043_rian_confession: { name_zh: '焦油封蠟的松煙絕筆', name_en: 'Tar-Sealed Pine-Soot Confession' },
  key_f043_five_shuttle_pin: { name_zh: '五梭銅別針', name_en: 'Five-Shuttle Bronze Lapel Pin' },
  key_f043_echo_of_five_shuttles: { name_zh: '五梭共鳴銅匣', name_en: 'Brass Keepsake & Five-Reed Box of the Fifth Echo' },
  gear_f043_lake_grip: { name_zh: '鏡湖防滑扣', name_en: 'Mirror Lake Grip Clasp', category: 'equipment' },
};

// ---- 進度 ----
export const clueIds = ['clinic', 'chart', 'ink', 'watch'],
  depotIds = ['sheets', 'seal', 'page'],
  crafts = ['smithing', 'alchemy', 'cooking'];
// 公益攤每一種貨要幾件。查封斷梭客的囤貨以後少三成。
export const quota = (side) => (side.choice === 'exposed' ? 2 : 3);
export const supplyIds = crafts.flatMap((k) => [1, 2, 3].map((n) => k + n));
export const stocked = (side, craft) => side.supplies.filter((id) => id.startsWith(craft)).length;
export const lists = { clues: clueIds, depot: depotIds, supplies: supplyIds };
export const choices = ['', 'exposed', 'blackmail', 'redeemed'],
  truths = ['', 'revealed', 'mercy_concealed'];
// warrant 巡查令簽了，picked 貨棧的鎖開了，letter 讀過灰雀的信，posted 圖紙投進郵筒，paid 付過撫卹金，
// avenged 三名逃犯倒了，box 釣起鐵箱，handed 遺物送到了，prosper 物價壓回來了，pin 別上銅別針，morning 看過那個清晨。
export const plotFlags = ['warrant', 'picked', 'letter', 'posted', 'paid', 'avenged', 'box', 'handed', 'prosper', 'pin', 'morning'];
export const blankPlot = () => ({ clues: [], depot: [], supplies: [], choice: '', truth: '', ...Object.fromEntries(plotFlags.map((k) => [k, false])) });
export function gatherPlot(k, now) {
  const out = {};
  for (const [key, all] of Object.entries(lists)) {
    const list = [...(Array.isArray(k[key]) ? k[key] : []), ...now[key]];
    out[key] = all.filter((id) => list.includes(id));
  }
  // 處置過就不能改，只有勒索以後補贖得回來。
  const kept = choices.includes(k.choice) ? k.choice : '',
    pair = [kept, now.choice];
  out.choice = pair.includes('redeemed') ? 'redeemed' : kept || now.choice;
  out.truth = (truths.includes(k.truth) ? k.truth : '') || now.truth;
  for (const id of plotFlags) out[id] = k[id] === true || now[id];
  return out;
}
// 旗標和東西一次寫完。past 是寫之前的樣子，give 只給第一次。
export function recordPlot(w, past, side, give) {
  const first = (test) => test(side) && !test({ ...blankPlot(), ...past });
  if (side.choice) w.setFlag('flag_f043_traitor_choice', side.choice);
  if (side.truth) w.setFlag('flag_f043_silver_shuttle_truth', side.truth);
  if (side.prosper) w.setFlag('flag_f043_town_prosperity', true);
  if (side.pin) w.setFlag('flag_f043_amber_crate_sealed', true);
  if (side.morning) w.setFlag('flag_f043_fifth_morning_seen', true);
  if (first((s) => s.clues.includes('chart'))) give('key_f043_forged_tide_chart');
  if (first((s) => s.choice === 'blackmail')) give('key_f043_tower_shortcut_map');
  if (first((s) => s.box)) give('key_f043_rian_confession');
  if (first((s) => s.handed)) give('gear_f043_lake_grip');
  if (first((s) => s.pin)) give('key_f043_five_shuttle_pin');
  if (first((s) => s.morning)) give('key_f043_echo_of_five_shuttles');
  const drop = (id, reason) => w.hasKeyItem(id) && w.removeKeyItem(id, { reason });
  if (first((s) => s.posted)) drop('key_f043_tower_shortcut_map', 'posted_to_the_guard');
  if (first((s) => s.truth === 'mercy_concealed')) drop('key_f043_rian_confession', 'burned_in_forge');
  if (first((s) => s.truth === 'revealed')) drop('key_f043_rian_confession', 'given_to_val');
}
// 世界裡已經做到的步驟。
export const settledPlot = (id, { side }) =>
  ({
    'gather-clues': () => side.clues.length === clueIds.length,
    'search-depot': () => side.depot.includes('sheets') && side.depot.includes('seal'),
    'judge-shuttle': () => !!side.choice,
    'fish-chest': () => side.box,
    'fill-orders': () => crafts.every((k) => stocked(side, k) >= quota(side)),
    'open-window': () => side.morning,
  })[id]?.() ?? false;
// 三名逃犯什麼時候在花海：當眾圍捕以後來尋仇，補贖的時候要去討伐。
export const hunting = (side) => !side.avenged && (side.choice === 'exposed' || (side.choice === 'blackmail' && side.posted && side.paid));
// 瓦爾歸不歸隊。
export const joined = (side) => ['exposed', 'redeemed'].includes(side.choice);
// 任務目標在哪裡。mark 是房間裡的記號。
export function plotPlace(id, { side, hour }) {
  const mark = (room, key) => rooms[room].marks.find((m) => m.id === room + '-' + key);
  if (id === 'gather-clues') {
    const next = [['clinic', () => mark('herb', 'clinic')], ['chart', () => placeOf('wreck')], ['ink', () => placeOf('paper')], ['watch', () => placeOf('watch')]].find(([k]) => !side.clues.includes(k));
    return next?.[1]() ?? null;
  }
  if (id === 'search-depot') return hour === 2 ? { ...rooms.depot.door, room: 'depot', id: 'depot' } : placeOf('bench-pier');
  if (id === 'fish-chest') return hour === 2 ? placeOf('bench-pier') : placeOf('pier');
  if (id === 'return-chest') return mark('chapel', 'altar');
  if (id === 'fill-orders') return { smithing: mark('forge', 'anvil'), alchemy: mark('herb', 'still'), cooking: null }[crafts.find((k) => stocked(side, k) < quota(side))] ?? null;
  if (id === 'climb-threshold') return doorsill;
  if (id === 'sleep-loft') return mark('loft', 'bed');
  if (id === 'open-window') return mark('loft', 'window');
  return null;
}

// ---- 話題 ----
// 寫法同 side-plan.js。do 多了幾種：
// side:clue:線索、side:take:證物、side:choose:處置、side:truth:真相、side:play:小遊戲、side:pick 撬鎖、side:pay:名目、side:dawn。
const bye = { text: ['先這樣。', 'That’s all for now.'] };
const early = (c) => pastAct1(c.stage);
export const plotTopics = [
  // ---- 被改寫的潮汐表 ----
  {
    id: 'letter', who: 'mailbox', mark: 'offer',
    when: (c) => early(c) && c.lit.length >= 2 && !c.side.letter,
    text: ['（拆開沒有署名的信。）', '(Open the unsigned letter.)'],
    nodes: {
      start: {
        lines: [
          ['「湖底的船不是自己翻的。去看看水門那面盾的背面，再問問露娜，她替那個人洗過什麼樣的傷口。」', '“That boat didn’t capsize on its own. Look at the back of the shield by the Water Gate. Then ask Luna what kind of wound she cleaned.”'],
          ['「情報免費，僅此一次。」信尾蓋著一枚向右彎的鳥羽銅戳。', '“This one is free. Only this one.” The letter ends with a brass feather stamp, curving to the right.'],
        ],
        choices: [{ text: ['把信收好。', 'Keep the letter.'], do: ['side:set:letter'] }],
      },
    },
  },
  {
    id: 'tide-ask', who: 'val', mark: 'offer',
    when: (c) => c.step(TIDE) === 'new' && early(c) && c.lit.length >= 1,
    text: ['盾背後那兩道痕，是劍刺的。', 'Those two marks on the back of your shield are from a sword.'],
    nodes: {
      start: {
        lines: [
          ['……你看出來了。塞壬提斯拿的是戟。這兩道，是細劍。', '…So you can tell. Serentis fights with a halberd. These came from a rapier.'],
          ['那天的潮汐表寫著，二十二點整才漲潮。我們按表出的船。可是水提早來了。', 'The tide table said high water at twenty-two hundred. We launched by it. The water came early.'],
          ['七個人。我不想再聽別人說，他們是自己找死。', 'Seven people. I’m tired of hearing they did it to themselves.'],
        ],
        choices: [{ text: ['我去查。', 'I’ll look into it.'], do: ['side:accept:' + TIDE], to: 'where' }, bye],
      },
      where: {
        lines: [
          ['露娜替我縫過傷，問診簿她收在櫃檯底下。船的碎片漂到淺藍花海去了，我一直沒敢去看。', 'Luna stitched me up. She keeps the clinic notes under her counter. The wreckage drifted to the pale blue meadow. I never had the nerve to go.'],
          ['找到什麼紙，拿去木街紙坊問。還有隊長那塊懷錶，撈起來以後送去了金街的鐘錶鋪。', 'If you find any paper, take it to the mill on Wood Avenue. And the captain’s pocket watch went to the clock shop on Rivet Street.'],
        ],
      },
    },
  },
  {
    id: 'clue-clinic', who: 'herb-clinic', mark: 'turn',
    when: (c) => c.step(TIDE) === 'gather-clues' && !c.side.clues.includes('clinic'),
    text: ['找瓦爾的那一頁。', 'Find Val’s page.'],
    nodes: {
      start: {
        lines: [
          ['「重盾先鋒，右肩後一處細創，深不及半指，創口平直。非戟傷，非齒傷。」', '“Shieldguard. One narrow wound behind the right shoulder, less than half a finger deep, edges straight. Not from a halberd. Not from teeth.”'],
          ['下一行的字寫得很輕：「盾背兩道凹痕，寬度與創口相同。他說是撞到礁石。我沒有追問。」', 'The next line is written very lightly: “Two grooves in the shield, the same width as the wound. He says he hit a rock. I did not press him.”'],
        ],
        choices: [{ text: ['抄下這一頁。', 'Copy the page.'], do: ['side:clue:clinic'] }],
      },
    },
  },
  {
    id: 'clue-chart', who: 'wreck', mark: 'turn',
    when: (c) => c.step(TIDE) === 'gather-clues' && !c.side.clues.includes('chart'),
    text: ['翻開船艙的夾板。', 'Pry up the cabin boards.'],
    nodes: {
      start: {
        lines: [
          ['夾板底下壓著一張泡皺的潮汐表。二十二點那一格的墨色，比別的格子都黑。', 'A water-wrinkled tide table is wedged under the boards. The ink in the twenty-two hundred box is blacker than the rest.'],
          ['對著光看，底下還有一個刮掉的數字。', 'Held up to the light, a scraped-off number shows beneath it.'],
        ],
        choices: [{ text: ['收下潮汐表。', 'Take the tide table.'], do: ['side:clue:chart'] }],
      },
    },
  },
  {
    id: 'clue-ink', who: 'paper', mark: 'turn',
    when: (c) => c.step(TIDE) === 'gather-clues' && !c.side.clues.includes('ink'),
    text: ['請看看這張紙上的墨。', 'Please look at the ink on this sheet.'],
    nodes: {
      start: (c) =>
        c.side.clues.includes('chart')
          ? {
              lines: [
                ['（老闆拿指甲刮了一點，聞了聞。）松煙墨，摻過桐油，報廢的那種。寫了會洇，我們去年就不賣了。', '(The owner scrapes a fleck with a fingernail and sniffs it.) Pine-soot ink cut with tung oil. Scrap stock. It bleeds, so we stopped selling it last year.'],
                ['最後那一整箱，水門暗巷有人買走了。你看這個羽毛戳，尾巴向左彎。灰雀的戳是向右彎的。', 'Somebody in the Water Gate alley bought the last crate. And see this feather stamp? The tail curves left. Wren’s curves right.'],
              ],
              choices: [{ text: ['記下來。', 'Note it down.'], do: ['side:clue:ink'] }],
            }
          : { lines: [['什麼紙？你手上是空的。要驗墨，總得帶張寫過字的來。', 'What sheet? Your hands are empty. If you want ink examined, bring me something with writing on it.']] },
    },
  },
  {
    id: 'clue-watch', who: 'watch', mark: 'turn',
    when: (c) => c.step(TIDE) === 'gather-clues' && !c.side.clues.includes('watch'),
    text: ['銀梭隊長的懷錶修好了嗎？', 'Is the Silver Shuttle captain’s watch repaired?'],
    nodes: {
      start: {
        lines: [
          ['機芯鏽死了，走不動。不過指針是進水那一刻卡住的，我沒有動它。', 'The movement is rusted solid. But the hands jammed the moment the water got in, and I left them alone.'],
          ['二十一點十七分。你要是拿著潮汐表，自己對一對。', 'Seventeen minutes past twenty-one hundred. If you have a tide table, compare them.'],
          ['比表上寫的漲潮，早了四十三分鐘。', 'Forty-three minutes before the high water on the table.'],
        ],
        choices: [{ text: ['記下 21:17。', 'Write down 21:17.'], do: ['side:clue:watch'] }],
      },
    },
  },
  {
    id: 'tide-angle', who: 'marla',
    when: (c) => c.side.clues.includes('clinic') && !c.side.truth,
    text: ['兩道細劍痕，都釘在盾心。', 'Two rapier marks, both dead centre on the shield.'],
    nodes: {
      start: {
        lines: [
          ['（她拿卡尺比了比你畫的圖。）落水的人背對著你，想殺他，挑肩甲底下三公分的縫就行。', '(She checks your sketch with her calipers.) A man in the water with his back to you? If you wanted him dead, there’s a gap three centimetres below the shoulder plate.'],
          ['這兩劍筆直釘在十二公釐厚的鐵心上，半分都沒滑。第二劍往上偏十五度，剛好削斷背帶。', 'These two went straight into twelve millimetres of steel core and didn’t slip at all. The second tilts up fifteen degrees, just enough to cut a pack strap.'],
          ['這不是殺人的刺法。這是推人的刺法。', 'You don’t thrust like that to kill someone. You thrust like that to push them.'],
        ],
      },
    },
  },
  {
    id: 'tide-warrant', who: 'corin', mark: 'turn',
    when: (c) => c.step(TIDE) === 'ask-warrant',
    text: ['銀梭的潮汐表是假的。', 'The Silver Shuttle’s tide table was forged.'],
    nodes: {
      start: {
        lines: [
          ['（柯林把四樣東西排在桌上，看了很久。）……所以他們不是貪功。是有人把時間賣給了他們。', '(Corin lays the four things out on the table and looks at them for a long time.) …So they weren’t chasing glory. Somebody sold them the wrong hour.'],
          ['我想現在就去抓人。可是安全區裡沒人看得見罪名，只看得見游標的顏色。他們一直是綠的。', 'I’d like to go and drag them out right now. But a safe zone doesn’t show guilt, only the colour of a cursor. Theirs has always been green.'],
          ['那間貨棧沒有登記屋主，進去查不算犯規。去請加雷斯簽一張巡查令，要人贓俱獲。', 'That depot has no registered owner, so searching it breaks no rule. Get Gareth to sign a warrant. We need them caught with the goods.'],
        ],
        choices: [{ text: ['我去找加雷斯。', 'I’ll see Gareth.'], do: ['side:step:ask-warrant'] }],
      },
    },
  },
  {
    id: 'tide-sign', who: 'gareth', mark: 'turn',
    when: (c) => c.step(TIDE) === 'sign-warrant',
    text: ['柯林請你簽一張巡查令。', 'Corin asks you to sign a search warrant.'],
    nodes: {
      start: {
        lines: [
          ['水門暗巷盡頭那一間？五年沒人繳過門牌稅，照規矩就是公家的房子。', 'The last one in the Water Gate alley? Nobody has paid the plate tax on it in five years. By the rules, that makes it public property.'],
          ['巡查令拿去。白天有人把風，入夜以後他們會出去接貨，那段時間屋裡是空的。', 'Here’s your warrant. They post a lookout by day. After dark they go out to collect, and the place stands empty.'],
          ['鎖你自己想辦法。這句話我沒說過。', 'The lock is your problem. And I never said that.'],
        ],
        choices: [{ text: ['收下巡查令。', 'Take the warrant.'], do: ['side:set:warrant', 'side:step:sign-warrant'] }],
      },
    },
  },
  {
    id: 'depot-sheets', who: 'depot-sheets', mark: 'turn',
    when: (c) => c.step(TIDE) !== 'new' && c.side.picked && !c.side.depot.includes('sheets'),
    text: ['取下一張收好。', 'Take one down as evidence.'],
    nodes: { start: { lines: [['墨還沒乾，指尖沾了一片黑。每一張都比真的潮汐表晚四十三分鐘。', 'The ink is still wet and blackens your fingertips. Every sheet runs forty-three minutes behind the real tide.']], choices: [{ text: ['收進包裡。', 'Pack it away.'], do: ['side:take:sheets'] }] } },
  },
  {
    id: 'depot-seal', who: 'depot-seal', mark: 'turn',
    when: (c) => c.step(TIDE) !== 'new' && c.side.picked && !c.side.depot.includes('seal'),
    text: ['拿走銅戳。', 'Take the stamp.'],
    nodes: { start: { lines: [['鳥羽的尾巴向左彎。旁邊的瓶子裡還有半瓶報廢的松煙墨。', 'The feather’s tail curves to the left. Beside it stands a half-empty bottle of scrap pine-soot ink.']], choices: [{ text: ['收下偽戳。', 'Take the false stamp.'], do: ['side:take:seal'] }] } },
  },
  {
    id: 'depot-page', who: 'depot-page',
    when: (c) => c.side.picked && !c.side.depot.includes('page'),
    text: ['撿起來看。', 'Pick it up.'],
    nodes: {
      start: {
        lines: [
          ['半頁抵押借據，有一行被炭筆劃掉了，還看得出字。', 'Half a page of pawn receipts. One line has been struck out in charcoal, but it can still be read.'],
          ['「R. ，銀梭副隊。抵債：第三十九層借的轉移結晶。以潮表抵帳，限今夜交貨。」', '“R., Silver Shuttle, second in command. Debt: teleport crystals borrowed on Floor 39. To be settled with the tide table. Delivery tonight.”'],
        ],
        choices: [{ text: ['把殘頁收好。', 'Keep the page.'], do: ['side:take:page'] }],
      },
    },
  },
  {
    id: 'evidence-page', who: 'hq-evidence',
    when: (c) => joined(c.side) && !c.side.depot.includes('page'),
    text: ['看看那張沾墨的殘頁。', 'Look at the ink-stained page.'],
    nodes: {
      start: {
        lines: [
          ['衛兵清點貨棧時從地板上撿到的。炭筆劃掉的那一行還看得出字。', 'The guards found it on the floor while clearing the depot. The line struck out in charcoal can still be read.'],
          ['「R. ，銀梭副隊。抵債：第三十九層借的轉移結晶。以潮表抵帳，限今夜交貨。」', '“R., Silver Shuttle, second in command. Debt: teleport crystals borrowed on Floor 39. To be settled with the tide table. Delivery tonight.”'],
        ],
        choices: [{ text: ['把殘頁收好。', 'Keep the page.'], do: ['side:take:page'] }],
      },
    },
  },
  {
    id: 'tide-expose', who: 'corin', mark: 'turn',
    when: (c) => c.step(TIDE) === 'judge-shuttle',
    text: ['貨棧裡的東西都在這裡。', 'Here is everything from the depot.'],
    nodes: {
      start: {
        lines: [
          ['假表、偽戳、還沒乾的墨。夠了。加雷斯的人已經守住五道門，灰雀也來了。', 'Forged tables, a false stamp, wet ink. That’s enough. Gareth’s people are on all five gates, and Wren is here too.'],
          ['我們當著全街的人去敲那扇門。你要一起來嗎？', 'We’ll knock on that door in front of the whole street. Are you coming?'],
        ],
        choices: [{ text: ['一起去，當眾圍捕。', 'Let’s take them in the open.'], do: ['side:choose:exposed'], to: 'caught' }, { text: ['再給我一點時間。', 'Give me a little more time.'] }],
      },
      caught: {
        lines: [
          ['（門一開，裡面的人拔劍就砍。劍鋒碰到衛兵的那一刻，三個綠色游標同時轉成了橘色。）', '(The door opens and the men inside come out swinging. The instant a blade touches a guard, three green cursors turn orange at once.)'],
          ['看見了嗎？不用我們定罪。……五道門從今天起不會再為他們打開。', 'Did you see that? We didn’t have to judge them. …From today, none of the five gates will open for them.'],
          ['他們翻牆逃進淺藍花海了，八成會找你報仇。出城小心。還有，去告訴瓦爾一聲。', 'They went over the wall into the pale blue meadow, and they’ll want revenge on you. Be careful out there. And go and tell Val.'],
        ],
      },
    },
  },
  {
    id: 'tide-blackmail', who: 'runner',
    when: (c) => c.step(TIDE) === 'judge-shuttle' && c.hour === 2,
    text: ['我知道船是怎麼翻的。', 'I know how that boat went down.'],
    nodes: {
      start: {
        lines: [
          ['（他看了一眼你手裡的偽戳，笑了。）你沒有帶衛兵來。所以你是來談價錢的。', '(He glances at the false stamp in your hand and smiles.) You didn’t bring the guards. So you came to talk about a price.'],
          ['孤塔牆縫裡有一架維修梯，圖紙在我身上，再加兩顆集體轉移結晶。換你今晚什麼都沒看見。', 'There’s a maintenance ladder in the tower wall. I have the drawing on me. Add two group teleport crystals, and you saw nothing tonight.'],
          ['瓦爾會一直守在那座亭子裡，不會知道是誰害了他的船。你想清楚。', 'Val will go on sitting in that shed, never knowing who sank his boat. Think it over.'],
        ],
        choices: [{ text: ['把圖紙交出來。', 'Hand over the drawing.'], do: ['side:choose:blackmail'], to: 'dealt' }, { text: ['不談了。', 'No deal.'] }],
      },
      dealt: { lines: [['聰明人。（他把圖紙塞進你手裡，松油的味道沾上了你的手套。）我們沒見過面。', 'Smart. (He presses the drawing into your hand. The smell of pine oil clings to your glove.) We never met.']] },
    },
  },
  {
    id: 'tide-val-exposed', who: 'val',
    when: (c) => c.side.choice === 'exposed' && !c.side.truth && !c.cleared,
    text: ['假潮汐表的事，查清楚了。', 'We got to the bottom of the forged table.'],
    nodes: {
      start: {
        lines: [
          ['（他把盾上的舊布條拆下來，露出銀梭的徽記。）柯林都告訴我了。', '(He unwinds the old cloth from his shield, and the silver shuttle shows.) Corin told me everything.'],
          ['城裡還有四個銀梭的人，我把他們叫回來了。這回不是為我自己舉盾，是替湖裡那七個傢伙，把孤塔的門頂開。', 'There are four of the Silver Shuttle left in the city. I’ve called them back. I’m not raising this shield for myself. It’s for the seven in the lake. We’ll hold that tower door open for them.'],
        ],
      },
    },
  },
  {
    id: 'tide-val-silent', who: 'val',
    when: (c) => c.side.choice === 'blackmail',
    text: ['查不出什麼了。', 'There was nothing more to find.'],
    nodes: { start: { lines: [['……是嗎。（他望著湖面，沒有回頭。）', '…I see. (He looks out over the lake and doesn’t turn around.)'], ['門開了我也幫不上什麼忙。我的盾，還是留著守這道濕階吧。', 'I wouldn’t be much use past that door anyway. My shield can stay here and guard the steps.']] } },
  },
  {
    id: 'redeem-post', who: 'mailbox', mark: 'offer',
    when: (c) => c.side.choice === 'blackmail' && !c.side.posted,
    text: ['把圖紙和偽戳投進去。', 'Post the drawing and the false stamp.'],
    nodes: {
      start: {
        lines: [
          ['信封上只寫了「五門巡邏隊」。圖紙一放手，就拿不回來了。', 'The envelope says only “Five Gates Patrol”. Once the drawing drops, you won’t get it back.'],
          ['禮拜堂的獻花石台收撫卹金。五千柯爾，不必留名。', 'The altar in the chapel takes gifts for the bereaved. Five thousand Col. No name needed.'],
        ],
        choices: [{ text: ['投進去。', 'Let it drop.'], do: ['side:set:posted'] }, { text: ['收回手。', 'Pull your hand back.'] }],
      },
    },
  },
  {
    id: 'redeem-pay', who: 'chapel-altar', mark: 'turn',
    when: (c) => c.side.choice === 'blackmail' && c.side.posted && !c.side.paid,
    text: ['留下 5,000 柯爾的撫卹金。', 'Leave 5,000 Col for the bereaved.'],
    nodes: { start: { lines: [['錢袋放在七支沒有點亮的蠟燭旁邊。', 'You set the purse beside seven unlit candles.']], choices: [{ text: ['放下。不留名字。', 'Set it down. Leave no name.'], do: ['side:pay:mercy'], to: 'left' }, bye] }, left: { lines: [['門外傳來巡邏隊的哨聲。貨棧那邊的三個人拔了劍，翻牆逃進淺藍花海。他們的游標已經是橘色的了。', 'A patrol whistle sounds outside. The three from the depot drew their swords and fled over the wall into the pale blue meadow. Their cursors are orange now.']] } },
  },
  {
    id: 'redeem-val', who: 'val',
    when: (c) => c.side.choice === 'redeemed' && !c.side.truth && !c.cleared,
    text: ['……', '…'],
    nodes: { start: { lines: [['欠禮拜堂的帳你算清了，孤塔這面盾我來舉。', 'You’ve settled what you owed the chapel. I’ll carry the shield in the tower.'], ['別指望我替你說好話。', 'Just don’t expect me to speak well of you.']] } },
  },

  // ---- 沉湖的銀梭遺物箱 ----
  {
    id: 'chest-ask', who: 'luna', mark: 'offer',
    when: (c) => c.step(CHEST) === 'new' && early(c) && c.lit.length >= 1,
    text: ['妳常常望著湖。', 'You often look at the lake.'],
    nodes: {
      start: {
        lines: [
          ['銀梭旅團的遺物箱還沉在水門外頭。箱子是防水的，裡面的東西應該還好好的。', 'The Silver Shuttle’s chest is still lying off the Water Gate. It’s watertight, so what’s inside should be unharmed.'],
          ['白天和日暮退潮的時候，它會跟著藍蓮漂到釣得到的地方。入夜就沉下去了。', 'By day and at dusk, when the water draws back, it drifts in with the blue lotus, close enough for a line. After dark it sinks again.'],
          ['時間不對的話，水門那張長椅坐一會兒就好。您願意替他們撈上來嗎？', 'If the hour is wrong, there’s a bench by the Water Gate where you can wait. Would you bring it up for them?'],
        ],
        choices: [{ text: ['我去撈。', 'I’ll bring it up.'], do: ['side:accept:' + CHEST] }, bye],
      },
    },
  },
  {
    id: 'chest-fish', who: 'pier', mark: 'turn',
    when: (c) => c.step(CHEST) === 'fish-chest' && c.hour !== 2,
    text: ['朝藍蓮漂著的地方下竿。', 'Cast toward the drifting lotus.'],
    nodes: { start: { lines: [['一叢藍蓮貼著水面打轉，底下有個方方的影子。', 'A patch of blue lotus turns slowly on the water. Something square hangs beneath it.']], choices: [{ text: ['下竿。', 'Cast.'], do: ['side:play:fishing'] }, bye] } },
  },
  {
    id: 'chest-altar', who: 'chapel-altar', mark: 'turn',
    when: (c) => c.step(CHEST) === 'return-chest',
    text: ['把遺物放上石台。', 'Lay the belongings on the altar.'],
    nodes: { start: { lines: [['六枚銀梭徽章，一支斷掉的笛子，一雙沒穿過的手套。你一件一件擺好。', 'Six silver shuttle badges, a broken flute, a pair of gloves never worn. You set them out one by one.'], ['最後點起蠟燭。七支。', 'Then you light the candles. Seven of them.']], choices: [{ text: ['默哀。', 'Bow your head.'], do: ['side:set:handed', 'side:step:return-chest'] }] } },
  },
  {
    id: 'chest-val', who: 'val', mark: 'turn',
    when: (c) => c.step(CHEST) === 'return-chest',
    text: ['我把你們的箱子撈上來了。', 'I brought up your chest.'],
    nodes: { start: { lines: [['（他接過去，用袖子把箱蓋上的水擦乾，擦了很久。）', '(He takes it and dries the lid with his sleeve. It takes him a long time.)'], ['……笛子是小隊裡最年輕的那個的。吹得很難聽。', '…The flute belonged to the youngest of us. It sounded awful.'], ['我替他們送去禮拜堂。謝謝你。', 'I’ll take them to the chapel. Thank you.']], choices: [{ text: ['把箱子交給他。', 'Give him the chest.'], do: ['side:set:handed', 'side:step:return-chest'] }] } },
  },
  {
    id: 'truth-val', who: 'val', mark: 'offer',
    when: (c) => c.side.box && c.side.depot.includes('page') && joined(c.side) && !c.side.truth && c.step(CHEST) === 'done',
    text: ['箱底有一封信，是萊恩寫的。', 'There was a letter at the bottom of the chest, from Rian.'],
    nodes: {
      start: {
        lines: [
          ['（封蠟是出船前就封好的。信紙還是乾的。）', '(The seal was set before the boat ever launched. The paper is still dry.)'],
          ['「潮表已經換掉了，我沒臉回頭。船要是翻了，別恨我退隊。我會用兩記《線性突刺》撞你的盾心，把你震回濕階。」', '“I’ve already switched the table, and I can’t face going back. If the boat goes over, don’t hate me for leaving the party. I’ll hit the centre of your shield twice with Linear and knock you back to the steps.”'],
          ['「要是有人問起你背上那兩道痕，替我說一句。我瞄的是盾心。」', '“If anyone asks about the marks on your back, say one thing for me. I was aiming at the shield.”'],
          ['把信交出去，瓦爾就會知道是誰換了潮表，也會知道是誰救了他。', 'If you give him the letter, Val will know who switched the table. He will also know who saved him.'],
        ],
        choices: [{ text: ['把信交給瓦爾。', 'Give Val the letter.'], do: ['side:truth:revealed'], to: 'read' }, { text: ['先收著。', 'Keep it for now.'] }],
      },
      read: {
        lines: [
          ['（他讀了兩遍，把信照原來的摺痕摺好。）帳是帳，命是命。', '(He reads it twice and folds it along the old creases.) A debt is a debt. A life is a life.'],
          ['他欠那六個人一條命，我欠他背後那兩劍。', 'He owes those six their lives. I owe him for those two thrusts.'],
          ['進孤塔以前，這面盾背面我就不磨平了。', 'I won’t be grinding the back of this shield smooth before the tower.'],
        ],
      },
    },
  },
  {
    id: 'truth-burn', who: 'forge-blaze', mark: 'offer',
    when: (c) => c.side.box && c.side.depot.includes('page') && !c.side.truth && c.step(CHEST) === 'done',
    text: ['拿出萊恩的信。', 'Take out Rian’s letter.'],
    nodes: {
      start: {
        lines: [
          ['「潮表已經換掉了，我沒臉回頭……我瞄的是盾心。」信紙邊緣沾著松煙墨的指印。', '“I’ve already switched the table, and I can’t face going back… I was aiming at the shield.” Pine-soot fingerprints smudge the edge of the page.'],
          ['燒掉它，七支蠟燭就會並排點著，沒有人會知道其中一支欠了另外六支什麼。', 'Burn it, and the seven candles will stand in one row. Nobody will know what one of them owed the other six.'],
        ],
        choices: [{ text: ['放進餘燼裡。', 'Lay it in the embers.'], do: ['side:truth:mercy_concealed'], to: 'ash' }, { text: ['收起來。', 'Put it away.'] }],
      },
      ash: { lines: [['焦油封蠟先化開，然後是字。火很快就平了。', 'The tar seal melts first, and then the words. The fire soon settles.']] },
    },
  },
  {
    id: 'truth-luna', who: 'luna',
    when: (c) => c.side.truth === 'mercy_concealed',
    text: ['我想買點藥。', 'I’d like some medicine.'],
    nodes: { start: { lines: [['（她聞到你手套上的焦油味，頓了一下，沒有問。藥包裡多了一片壓乾的藍蓮。）', '(She catches the smell of tar on your glove and pauses, but asks nothing. There is a pressed blue lotus petal in the packet.)'], ['有些藥救得了傷口。有些事，只能靠活著的人自己吞下去。', 'Some medicine can close a wound. Some things the living simply have to swallow.']] } },
  },

  // ---- 平抑結晶潮 ----
  {
    id: 'fair-ask', who: 'selena', mark: 'offer',
    when: (c) => c.step(FAIR) === 'new' && early(c) && c.lit.length >= 2 && !c.cleared,
    text: ['回復結晶怎麼漲成這樣？', 'Why have healing crystals gone up so much?'],
    nodes: {
      start: {
        lines: [
          ['門紋越亮，囤貨的人心就越黑。平價兩千八的回復結晶，黑市昨晚喊到七千。', 'The brighter the gate marks, the blacker their hearts. A healing crystal costs 2,800 at a fair price. Last night the black market asked 7,000.'],
          ['明早六點，我在拱廊開三座不收手續費的公益攤。缺的是貨。', 'At six tomorrow morning I’m opening three stalls in the arcade with no fees. What I lack is stock.'],
          ['打鐵、調藥、料理，您會哪一樣都好。願意一起把價錢壓回去嗎？', 'Smithing, brewing, cooking. Any of them will help. Will you help me push the price back down?'],
        ],
        choices: [{ text: ['算我一份。', 'Count me in.'], do: ['side:accept:' + FAIR], to: 'list' }, bye],
      },
      list: {
        lines: (c) => [
          c.side.choice === 'exposed' ? ['斷梭客囤的貨已經查封了，抵掉三成。砥石、解毒劑、行軍乾糧，各要兩份。', 'The Shuttlebreakers’ hoard has been seized, which covers three tenths of it. I need two batches each of whetstones, antidotes and field rations.'] : ['砥石、解毒劑、行軍乾糧，各要三份。', 'I need three batches each of whetstones, antidotes and field rations.'],
          ['打鐵用瑪拉工坊的鐵砧，調藥用露娜鋪裡的蒸餾桌，乾糧去榛婆的攤子上做。', 'Use the anvil in Marla’s forge, the still in Luna’s shop, and Hazel’s griddle for the rations.'],
        ],
      },
    },
  },
  ...[
    ['smithing', 'forge-anvil', ['替公益攤打砥石。', 'Forge whetstones for the stalls.']],
    ['alchemy', 'herb-still', ['替公益攤調解毒劑。', 'Brew antidotes for the stalls.']],
    ['cooking', 'hazel', ['借鐵板替公益攤做乾糧。', 'Use the griddle to cook rations for the stalls.']],
  ].map(([craft, who, text]) => ({
    id: 'fair-' + craft, who, mark: 'turn', text,
    when: (c) => c.step(FAIR) === 'fill-orders' && stocked(c.side, craft) < quota(c.side),
    nodes: { start: { lines: (c) => [[`已經備好 ${stocked(c.side, craft)} 份，要 ${quota(c.side)} 份。做得順手，一次就成一份。`, `${stocked(c.side, craft)} of ${quota(c.side)} batches are ready. One good attempt makes one batch.`]], choices: [{ text: ['動手。', 'Get to work.'], do: ['side:play:' + craft] }, bye] } },
  })),
  {
    id: 'fair-report', who: 'selena', mark: 'turn',
    when: (c) => c.step(FAIR) === 'report-prices',
    text: ['貨都備齊了。', 'The stock is ready.'],
    nodes: {
      start: {
        lines: [
          ['（帳本翻到最後一頁，紅圈一個一個劃掉。）七千……五千……兩千八。回來了。', '(She turns to the last page of the ledger and strikes out the red circles one by one.) Seven thousand… five thousand… twenty-eight hundred. We’re back.'],
          ['五大行會說好了，總攻以前替您免費修整裝備。阿爾登還多鍛了五枚銅楔，向柯林領取。', 'The five guilds have agreed: your gear will be repaired free before the assault. Alden forged five more wedges as well. Ask Corin for them.'],
          ['榛婆的鐵板還熱著，這一份是大家的心意。', 'Hazel’s griddle is still hot. This one is from all of us.'],
        ],
        choices: [{ text: ['收下。', 'Accept it.'], do: ['side:step:report-prices'] }],
      },
    },
  },

  // ---- 琥珀燈籍與無字銅別針 ----
  {
    id: 'crate-letter', who: 'mailbox', mark: 'offer',
    when: (c) => c.step(CRATE) === 'new' && c.cleared && c.side.seed,
    text: ['（打開貼著琥珀色郵籤的急件。）', '(Open the letter with the amber tag.)'],
    nodes: {
      start: {
        lines: [
          ['「《雲帆商隊》先遣車手急告：北段有一處暗谷，蠟封的甜味會引來蛾群，蛾群會引來蜘蛛。」', '“Urgent, from a Cloudsail Caravan outrider: there is a dark valley on the northern road. The sweet smell of sealing wax draws moths, and the moths draw spiders.”'],
          ['「出貨以前，請用冷卻窯灰調過的蠟重新封箱。貨票要琥珀色的，夜裡才認得出是自己人。」', '“Before shipping, please reseal the crate with wax cut with cold kiln ash. The bill should be amber, so our people can tell it at night.”'],
        ],
        choices: [{ text: ['我來辦。', 'I’ll see to it.'], do: ['side:accept:' + CRATE] }, bye],
      },
    },
  },
  {
    id: 'crate-ash', who: 'marla', mark: 'turn',
    when: (c) => c.step(CRATE) === 'seal-ash',
    text: ['給我一包冷卻的窯灰。', 'I need a packet of cold kiln ash.'],
    nodes: { start: { lines: [['窯灰？今早剛清出來的，還溫著。（她連灰帶勺倒進紙包。）', 'Ash? I cleared it out this morning. It’s still warm. (She tips it into a paper packet, scoop and all.)'], ['一兩蠟配兩錢灰，封口聞起來只剩石頭味。蟲子最討厭石頭。', 'One part ash to five of wax. The seal will smell of nothing but stone. Bugs hate stone.']], choices: [{ text: ['收下窯灰。', 'Take the ash.'], do: ['side:step:seal-ash'] }] } },
  },
  {
    id: 'crate-stamp', who: 'alden', mark: 'turn',
    when: (c) => c.step(CRATE) === 'stamp-crate',
    text: ['請在這箱疊鋼上打個鋼印。', 'Please stamp this crate of folded steel.'],
    nodes: { start: { lines: [['（鋼印一鎚落下，箱角多了五枚小小的梭子。）五梭城三十年沒往上面的樓層寄過東西了。', '(One blow, and five tiny shuttles appear on the corner of the crate.) Five-Shuttle City hasn’t shipped anything to a higher floor in thirty years.'], ['我這邊只管鋼，貨票得找灰雀。他的戳，上面的人才認。', 'I only answer for the steel. For the bill you want Wren. His is the seal they’ll trust up there.']], choices: [{ text: ['謝謝。', 'Thank you.'], do: ['side:step:stamp-crate'] }] } },
  },
  {
    id: 'crate-bill', who: 'wren', mark: 'turn',
    when: (c) => c.step(CRATE) === 'mark-bill',
    text: ['這張貨票要蓋你的戳。', 'This bill needs your seal.'],
    nodes: {
      start: {
        lines: (c) => [
          c.side.choice === 'blackmail' ? ['校印費五百。別人免費，你不免。', 'Five hundred for the seal. It’s free for everyone else. Not for you.'] : ['琥珀色的？內行。（他把貨票對著光看了看。）', 'Amber? Someone knows what they’re doing. (He holds the bill up to the light.)'],
          ['（銅戳落下。鳥羽的尾巴向右彎。）這枚是真的。上面的路還沒通，但票先開好。', '(The stamp comes down. The feather’s tail curves to the right.) This one is genuine. The road up there isn’t open yet, but the paperwork can wait for it.'],
          ['柯林在塔頂等你，第四十四層的門前。他好像有東西要給你。', 'Corin is waiting for you on top of the tower, by the door to Floor 44. I think he has something for you.'],
        ],
        choices: (c) => [{ text: ['收好貨票。', 'Take the bill.'], do: [...(c.side.choice === 'blackmail' ? ['side:pay:stamp'] : []), 'side:step:mark-bill'] }],
      },
    },
  },
  {
    id: 'crate-door', who: 'doorsill', mark: 'turn',
    when: (c) => c.step(CRATE) === 'climb-threshold',
    text: ['站到柯林旁邊。', 'Stand beside Corin.'],
    nodes: {
      start: {
        lines: [
          ['（門縫裡有風往下沉，帶著冷鐵和鏽的味道。）', '(A draught sinks through the gap in the doors, smelling of cold iron and rust.)'],
          ['下面四十二層，多半是靠劍硬開出來的。只有第四十三層，是整座城的鐵匠、藥師、送貨人，和賣蜜餅的老奶奶，把我們送上來的。', 'Most of the forty-two floors below were opened by the sword. Floor 43 is the only one where the smiths, the apothecary, the carter and an old lady who sells honey cakes carried us up here.'],
          ['別上這個吧。讓第四十四層知道，我們背後有一座聽得見五聲的城。', 'Wear this. Let Floor 44 know there’s a city behind us that can hear all five notes.'],
        ],
        choices: [{ text: ['別上銅別針。', 'Pin it on.'], do: ['side:set:pin', 'side:step:climb-threshold'] }],
      },
    },
  },

  // ---- 五聲齊鳴之晨 ----
  {
    id: 'morning-ask', who: 'selena', mark: 'offer',
    when: (c) => c.step(MORNING) === 'new' && c.cleared,
    text: ['今晚還有空房嗎？', 'Do you have a room tonight?'],
    nodes: {
      start: {
        lines: [
          ['替您留著呢。二樓朝塔的那一間，從今天起不收錢。', 'I’ve been keeping one for you. Upstairs, facing the tower. From today it’s free.'],
          ['早點睡。明早六點，記得把窗推開。', 'Go to bed early. And at six in the morning, do open the window.'],
        ],
        choices: [{ text: ['謝謝，我住下了。', 'Thank you. I’ll take it.'], do: ['side:accept:' + MORNING] }, bye],
      },
    },
  },
  {
    id: 'morning-window', who: 'loft-window', mark: 'turn',
    when: (c) => c.step(MORNING) === 'open-window',
    text: ['推開窗。', 'Open the window.'],
    nodes: { start: { lines: [['五點五十九分。城裡還很安靜，樓下的鐵板剛剛預熱。', 'One minute to six. The city is still quiet. Downstairs, the griddle has just begun to warm.']], choices: [{ text: ['推開窗。', 'Push it open.'], do: ['side:dawn'] }] } },
  },
];
// 那個清晨。每一段從第幾秒開始，字幕寫什麼。笛子吹四聲，塔上的鐘走七秒才到。
export const dawn = {
  bell: 7,
  strike: 4,
  length: 60,
  lines: (c) => [
    [0, ['廣場上的笛子響了。四聲，和每天早上一樣。', 'A flute starts up in the plaza. Four notes, as on every morning.']],
    [4, ['湖對岸，巨拱裡的鐘錘落了下來。光先到。', 'Across the lake, the hammer drops in the great arch. The light arrives first.']],
    [11, ['七秒以後，鐘聲過了湖。第五聲，正好落在它該在的那一拍。', 'Seven seconds later the sound crosses the lake. The fifth note lands exactly where it belongs.']],
    [21, c.side.rod ? ['樓下，榛婆把靠街那半截棚布捲到最高。靠裡的一截，露出四十年沒褪色的靛藍。', 'Below, Granny Hazel rolls the street half of her awning all the way up. On the inner half shows an indigo that hasn’t faded in forty years.'] : ['樓下，榛婆踮著腳，把棚布往上推了一點點。', 'Below, Granny Hazel stands on tiptoe and nudges her awning up a little.']],
    [32, c.kinds >= 3 ? ['木門外的花海邊，一隻星盤幼鹿停下來，朝城裡低了低頭。', 'By the meadow outside the Wood Gate, an astrolabe fawn stops and lowers its head toward the city.'] : ['五條街的窗一扇一扇推開。', 'Along the five avenues, windows open one after another.']],
    [43, joined(c.side) ? (c.side.truth === 'revealed' ? ['水門那座亭子裡，瓦爾舉起茶杯，朝湖心敬了七次。', 'In the shed by the Water Gate, Val raises his cup to the lake seven times.'] : ['水門那座亭子裡，瓦爾第一次沒有背對著街。', 'In the shed by the Water Gate, for the first time, Val isn’t sitting with his back to the street.']) : ['水門那座亭子還是背對著街。有人一直望著湖。', 'The shed by the Water Gate still faces away from the street. Someone there keeps watching the lake.']],
    [53, ['窗台上不知道什麼時候多了一只小銅匣。', 'At some point, a small brass box has appeared on the window sill.']],
  ],
};
