// 第 85 層主線「第四盞燈往哪走」：步驟、旗標、互動點與存檔（純邏輯，供測試）。
// 依 floors/floor-085/story.md；台詞為原創補完。
import { NODES } from './data.js';
import { defineQuests, createQuestLog } from '../../shared/quest-log/quest-log.js';

const node = (id) => NODES.find((n) => n.id === id);
const [lk, pa, g7, s8, h9] = ['lake', 'passage', 'grotto', 'sluice', 'hall'].map(node);

// 水流機關房：主槽橫在往圓廳的谷道上，石脊沿谷道方向
const L = Math.hypot(h9.x - s8.x, h9.y - s8.y);
export const SLUICE = {
  u: { x: (h9.x - s8.x) / L, y: (h9.y - s8.y) / L },
  c: { x: s8.x + ((h9.x - s8.x) / L) * 12, y: s8.y + ((h9.y - s8.y) / L) * 12 },
  halfLen: 14, halfW: 3, // 看得見的槽口（channel.js 照這個範圍裁開地面），也是擋路的範圍
};
SLUICE.p = { x: SLUICE.u.y, y: -SLUICE.u.x }; // 垂直谷道（主槽方向）
const at = (a, b) => ({ x: SLUICE.c.x + SLUICE.u.x * a + SLUICE.p.x * b, y: SLUICE.c.y + SLUICE.u.y * a + SLUICE.p.y * b });
export function onRidge(x, y) {
  const dx = x - SLUICE.c.x, dy = y - SLUICE.c.y;
  return Math.abs(dx * SLUICE.u.x + dy * SLUICE.u.y) < SLUICE.halfW + 0.6 && Math.abs(dx * SLUICE.p.x + dy * SLUICE.p.y) < 1.4;
}

export const NPCS = {
  heqing: { name: '禾青', title: '園丁', x: 5, y: 19, model: 'heqing' },
  cenzhou: { name: '岑舟', title: '巡路員', x: lk.x + 18, y: lk.y - 6, model: 'cenzhou' },
  shaoheng: { name: '邵衡', title: '石工', x: pa.x - 1.5, y: pa.y - 40, model: 'shaoheng' },
};

// 城鎮與湖畔的路人（第 85 層專屬模型，不可互動）；path 為繞圈行走的圓心與半徑
export const FOLK = [
  { id: 'vendor', name: '商販', model: 'vendor', x: -14, y: 20 },
  { id: 'fisher', name: '漁夫', model: 'fisher', x: -28, y: 44, places: { noon: { x: -19, y: -1 }, night: { x: 18, y: 13 } } },
  { id: 'child', name: '孩子', model: 'child', x: -6, y: 32, path: { r: 4, speed: 0.35 }, places: { night: { x: 2, y: -17.5, r: 2.2 } } },
];
/** 街坊在這個鐘點站的地方；places 沒寫的時段就是平常的位置 */
export const placeOf = (def, hour) => ({ x: def.x, y: def.y, r: def.path?.r, ...def.places?.[timeSlot(hour)] });

// 街坊閒聊（原創）：每次一句，tone 為 smile／worry／none
export const LOCALS = {
 "fisher": [
  {
   "when": "morning",
   "tone": "smile",
   "text": "今早第一竿就沉得很，拉上來一瞧，半截樹根還掛著我昨天丟的鉤。"
  },
  {
   "when": "noon",
   "tone": "none",
   "text": "正午的魚都躲在岸邊那片樹影底下，我也想去擠個位子。"
  },
  {
   "when": "night",
   "tone": "worry",
   "text": "入夜收線得慢，岸上那排藍花一晃，我就分不清哪顆是浮子了。"
  },
  {
   "when": "ch1",
   "tone": "worry",
   "text": "岑舟那雙鞋擰出來的水，都夠我養半桶小魚了，他究竟走哪條路回來的？"
  },
  {
   "when": "ch2",
   "tone": "none",
   "text": "在湖邊看不準遠近，就往水裡彈顆小石子，等那圈波紋過去再瞧。"
  },
  {
   "when": "ch3",
   "tone": "smile",
   "text": "邵衡拿石釘看水流，我拿麵包屑，偶爾還能多帶條魚回來。"
  },
  {
   "when": "ch4",
   "tone": "worry",
   "text": "石窟裡聽見水聲突然小了，可別急著踩下去，石頭上的青苔還滑得很。"
  },
  {
   "when": "ch4",
   "tone": "none",
   "text": "我在洞口釣過魚，頭頂一掠過翅膀的影子，整窩魚就全鑽進石縫了。"
  },
  {
   "when": "after",
   "tone": "smile",
   "text": "聽說你們打贏了三頭漩渦，我這條最大的魚可得留給你們加菜。"
  },
  {
   "when": "after",
   "tone": "none",
   "text": "那兩個新手剛才跟我借了抄網，說要撈岑舟上回掉進湖裡的那支筆。"
  }
 ],
 "vendor": [
  {
   "when": "morning",
   "tone": "none",
   "text": "早上這批紙剛裁好，邊角留給禾青夾在巡路圖裡當路條。"
  },
  {
   "when": "noon",
   "tone": "smile",
   "text": "趁太陽還照得到我這半邊攤子，濕了的圖攤開來曬，算你免費。"
  },
  {
   "when": "night",
   "tone": "worry",
   "text": "燈下看兩捆繩都是灰的，勞駕替我摸摸哪捆打了雙結。"
  },
  {
   "when": "ch1",
   "tone": "smile",
   "text": "禾青買炭筆總挑最短的，說這樣彎腰剪花才不會戳著肚子。"
  },
  {
   "when": "ch2",
   "tone": "worry",
   "text": "岑舟託我留張大一點的紙，莫非那湖又比他畫的寬了？"
  },
  {
   "when": "ch3",
   "tone": "none",
   "text": "邵衡訂的炭筆得裹兩層蠟紙，光是送到迴廊，紙角就能擠出水來。"
  },
  {
   "when": "ch4",
   "tone": "smile",
   "text": "要進石窟的客人都愛買白粉筆，說是回頭找路時，黑石頭上那一撇特別好認。"
  },
  {
   "when": "ch4",
   "tone": "worry",
   "text": "有人把圓廳的圖攤反了，我趕緊在邊上補了兩個字，蛇右。"
  },
  {
   "when": "after",
   "tone": "smile",
   "text": "上行的路一開，頭一筆生意竟是兩塊洗鞋的皂，還得切得一樣重。"
  },
  {
   "when": "after",
   "tone": "none",
   "text": "往上走要帶張圖嗎，背面我留白了，回來時好添上你走過的路。"
  }
 ],
 "child": [
  {
   "when": "morning",
   "tone": "smile",
   "text": "你蹲下來看，花圃裡每一滴露水都裝得下一座倒過來的轉移門！"
  },
  {
   "when": "noon",
   "tone": "none",
   "text": "我在等石碑的影子碰到鞋尖，碰到了就輪我去顧攤。"
  },
  {
   "when": "night",
   "tone": "worry",
   "text": "天黑了你能陪我走到北門嗎，我認得路，可是那排桶會咚咚叫。"
  },
  {
   "when": "ch1",
   "tone": "none",
   "text": "禾青叫我壓住這張圖，我換隻手給你看，底下還有個濕腳印。"
  },
  {
   "when": "ch2",
   "tone": "smile",
   "text": "如果湖裡那盞燈也有根，魚游過去會不會被絆倒呀？"
  },
  {
   "when": "ch3",
   "tone": "worry",
   "text": "我放的兩片葉子只回來一片，另一片會不會順著石槽跑遠了？"
  },
  {
   "when": "ch4",
   "tone": "none",
   "text": "我拿兩條樹皮當水槽，娘一澆花，我就能試試看哪邊先乾。"
  },
  {
   "when": "ch4",
   "tone": "worry",
   "text": "那條蛇有三個頭，要是牠們一起打噴嚏，躲在石階上也會淋濕吧？"
  },
  {
   "when": "after",
   "tone": "smile",
   "text": "你們打贏那條蛇啦，那我畫它的時候，三張嘴都得嘟起來！"
  },
  {
   "when": "after",
   "tone": "smile",
   "text": "今天出門的兩個哥哥都把鞋底拍給我看，我是這場比賽的裁判喔！"
  }
 ],
 "heqing": [
  {
   "when": "ch1",
   "tone": "worry",
   "text": "我把那張濕圖翻了個面，墨還在往外滲，第四個點都快跟桶底的釘子一樣大了。"
  },
  {
   "when": "ch2",
   "tone": "none",
   "text": "我教孩子畫花，總得先畫出腳底下那塊土，省得一整排花懸在天上。"
  },
  {
   "when": "ch4",
   "tone": "smile",
   "text": "我把北門的桶挪開了，等你們從石窟回來，並肩走也過得去。"
  },
  {
   "when": "after",
   "tone": "smile",
   "text": "那兩個孩子回來就把腳往我跟前一伸，害我頭一回得替四隻鞋打分數。"
  }
 ],
 "cenzhou": [
  {
   "when": "ch1",
   "tone": "worry",
   "text": "鞋匠問我腳有多長，我說等襪子擰乾了再量，省得又借錯一雙。"
  },
  {
   "when": "ch3",
   "tone": "none",
   "text": "現在我畫完一條岸線，總要蹲下來，看看跟我差半個頭的人會把路看成什麼樣。"
  },
  {
   "when": "ch4",
   "tone": "worry",
   "text": "石窟那段圖我留了兩個空格，一格畫去路，一格等你平安回來再畫。"
  },
  {
   "when": "after",
   "tone": "smile",
   "text": "你看，這回我連上行出口都畫上了，紙還剩一角，夠我簽個名。"
  }
 ],
 "shaoheng": [
  {
   "when": "ch1",
   "tone": "none",
   "text": "我這截炭筆得藏在右袖裡，左手整天泡在水裡，寫兩筆就只剩一手黑。"
  },
  {
   "when": "ch3",
   "tone": "worry",
   "text": "你瞧那枚石釘，水都磨掉它半邊了，再晚些來，連泡沫也沒個地方打轉。"
  },
  {
   "when": "ch4",
   "tone": "none",
   "text": "拉回程桿時用掌心試試，卡榫落到底，隔著手套都能覺出那一下。"
  },
  {
   "when": "after",
   "tone": "smile",
   "text": "往上走的人多了，我得把回程那支箭頭再刻深些，免得讓鞋底磨平了。"
  }
 ]
};
// 進度階段：由上往下取第一個符合；第四章至守層戰前沿用第三章
export function localStage(flag) {
  if (flag('flag_f085_trihead_defeated')) return 'after';
  if (flag('flag_f085_ridge_open') || flag('flag_f085_flow_traced')) return 'ch4';
  if (flag('flag_f085_lights_read')) return 'ch3';
  if (flag('flag_f085_route_taken')) return 'ch2';
  return 'ch1';
}
export function timeSlot(hour) { return hour >= 5 && hour < 10 ? 'morning' : hour >= 10 && hour < 17 ? 'noon' : 'night'; }
// 任務人物閒聊：取不晚於目前階段的最後一章（未列的章節沿用前一章）
const STAGES = ['ch1', 'ch2', 'ch3', 'ch4', 'after'];
export function chatterLine(id, stage) {
  const k = STAGES.indexOf(stage);
  for (let i = k; i >= 0; i--) { const l = LOCALS[id]?.find((x) => x.when === STAGES[i]); if (l) return l; }
  return null;
}
// 首次碰面或階段改變先說劇情句，之後時段句與劇情句交替；通關後兩句劇情句輪流
export function pickLocal(memo, id, stage, hour) {
  let c = memo[id];
  if (!c || c.stage !== stage) c = memo[id] = { stage, n: 0 };
  const lines = LOCALS[id], story = lines.filter((l) => l.when === stage), slot = lines.find((l) => l.when === timeSlot(hour));
  const l = c.n % 2 === 0 ? story[(c.n / 2) % story.length] : slot;
  c.n++;
  return l;
}

// 互動點（平面座標）
// 希爾文台詞（原創補完）
export const SYLVERN_LINES = {
  swoop: '一道翼影掃過腳邊，抬頭才見飛龍貼著石脊掠過。',
  perch: '石屑落水，叮咚兩響，岩台上的希爾文收攏雙翼，把頭偏向旁槽。',
  meet: [['系統', '旁槽的流水撞上導板，一聲長，兩聲短。'], ['希爾文', '咕嚕……咕、咕。', 'none'], ['系統', '水聲又響了一回，這次牠閉著嘴，琥珀色的眼睛直望著你。']],
  options: ['「咕嚕……咕、咕，這樣像嗎？」', '「這一回，咱們一起聽。」'],
  replies: [['希爾文', '嘎——', 'worry'], ['希爾文', '咕。', 'smile']],
  // 尼德拉特村民傳聞：首次目擊後，各人下一次交談說一句（之後回到一般閒聊）
  rumors: {
    fisher: ['漁夫', '我在石脊邊蹲了半天，總算看清了，先轉的是那片葉子似的尾巴，翅膀還平著呢。', 'none'],
    vendor: ['商販', '有個客人來買布，說要希爾文翅膀那種綠，挑到最後，竟把布都舉到窗前透著光看。', 'smile'],
    child: ['孩子', '我拿木匙敲水桶，一長兩短，娘在樓上也回了兩下，叫我快睡！', 'smile'],
  },
  leave: ['系統', '青綠的翼膜一展，希爾文乘風滑回高洞口，底下的水聲還是一長兩短。'],
};
export const SPOTS = {
  heqing: { ...NPCS.heqing, label: '和禾青說話', r: 3 },
  barrel: { x: -35, y: 50, label: '查看木桶上的巡路圖', r: 3 },
  cenzhou: { ...NPCS.cenzhou, label: '和岑舟說話', r: 3 },
  flowers: { x: lk.x + 12, y: lk.y + 14, label: '察看草坡上的三株藍花', r: 3.5 },
  stone: { x: lk.x + 30, y: lk.y + 4, label: '在扁石旁撥動淺水', r: 4.5 },
  slope: { x: lk.x + 20, y: lk.y + 46, label: '察看坡頂斜伸的花', r: 3.5 },
  shaoheng: { ...NPCS.shaoheng, label: '和邵衡說話', r: 3 },
  studL: { x: pa.x - 4.5, y: pa.y - 30, label: '查看左槽石釘', r: 4.8 },
  studR: { x: pa.x + 4.5, y: pa.y - 30, label: '查看右槽石釘', r: 4.8 },
  inlet: { x: g7.x + 6, y: g7.y - 4, label: '在上游導板處標記巡路圖', r: 4 },
  spyLever: { ...at(-5, -7), label: '從岸邊辨認對岸的回程拉桿', r: 3 },
  plate: { ...at(-5, 7), label: '轉動入口導板', r: 3 },
  lever: { ...at(5, -7), label: '拉下回程拉桿', r: 3 },
  inn: { x: 25.5, y: 18, label: '到旅店櫃台住宿', r: 3 }, // R24：旅店櫃台（門口外側，避開牆）
  sylvernPerch: { ...at(-3, -12), label: '抬頭看希爾文', r: 6 },
  exit: { x: h9.x, y: h9.y + 20, label: '走上行出口', r: 4 },
  vendor: { x: -14, y: 20, label: '和商販聊聊・交易', r: 3 },
  fisher: { x: -28, y: 44, label: '和漁夫聊聊', r: 3 },
  child: { x: -6, y: 32, label: '和孩子聊聊', r: 3 },
  // 支線（story.md「兩條選做支線」，台詞原創補完）
  prints: { x: lk.x + 10, y: lk.y - 4, label: '查看乾岸上的兩串鞋印', r: 3.5 },
  shoe: { x: lk.x + 26, y: lk.y + 30, label: '撥開草叢', r: 3.5 },
  cobbler: { x: -17, y: 14, label: '把左鞋交給整備鋪', r: 3.5 },
  mark1: { x: pa.x - 4, y: pa.y - 20, label: '查看被水沖淡的標記', r: 4.4 },
  mark2: { x: pa.x + 4, y: pa.y - 12, label: '查看被水沖淡的標記', r: 4.4 },
};

// 支線定義：交給共用任務日誌（docs/shared/quest-log）記錄進度與一次性獎勵
export const SIDE = [
  { floor: 85, id: 'two-left-shoes', title: '兩隻左腳鞋', giver: 'cenzhou', requires: ['flag_f085_lights_read'],
    steps: [
      { id: 'prints', text: '沿湖畔乾岸查看兩串鞋印', spot: 'prints' },
      { id: 'shoe', text: '在草坡找到岑舟晾在草叢裡的右鞋', spot: 'shoe' },
      { id: 'deliver', text: '把錯穿的左鞋送回尼德拉特西側整備鋪', spot: 'cobbler' },
    ],
    reward: { id: 'journal_f085_two_left_prints', kind: 'illustration', note: '日誌插畫「兩個左腳印」' } },
  { floor: 85, id: 'charcoal-arrows', title: '炭筆畫不住的箭頭', giver: 'shaoheng', requires: ['flag_f085_flow_traced'],
    steps: [
      { id: 'mark1', text: '替第一處沖淡的標記選一塊高於水痕的石面', spot: 'mark1' },
      { id: 'mark2', text: '替第二處沖淡的標記選一塊高於水痕的石面', spot: 'mark2' },
    ],
    reward: { id: 'map_f085_flow_arrows', kind: 'map', note: '巡路圖上的常駐流向箭頭' } },
  // 生活技能入門支線（floors/floor-085/quests/skill-quests.md）：首次教學對話後接取，步驟由小遊戲結果推進
  { floor: 85, id: 'one-white-stroke', title: '補一道白線', giver: 'heqing', requires: ['flag_f085_route_taken'],
    steps: [
      { id: 'herb', text: '到霧天之陰伏森道剪一株三筆霧莎（採藥，借用草剪）' },
      { id: 'brew', text: '在主城煉金台調出白樁描線膏（煉金）' },
      { id: 'deliver', text: '把白樁描線膏交給禾青', spot: 'heqing' },
    ],
    reward: { id: 'tool_f085_shears', kind: 'tool', note: '彎口草剪、插畫「三筆霧莎與白樁描線膏」' } },
  { floor: 85, id: 'across-the-petals', title: '浮標過花', giver: 'cenzhou', requires: ['flag_f085_lights_read'],
    steps: [
      { id: 'fish', text: '在幻燈湖畔釣起花影短鯽（釣魚）' },
      { id: 'deliver', text: '把花影短鯽交給岑舟量身', spot: 'cenzhou' },
    ],
    reward: { id: 'illust_f085_petal_bobber', kind: 'illustration', note: '短節練習竿、插畫「花影短鯽過花圖」' } },
  { floor: 85, id: 'under-the-seam', title: '石縫下的一盞燈', giver: 'shaoheng', requires: ['flag_f085_flow_traced'],
    steps: [
      { id: 'ore', text: '在清流石窟入口敲下一份淡燈晶砂（採礦，借用探礦鎬）' },
      { id: 'deliver', text: '把晶砂倒進邵衡的黑布盤', spot: 'shaoheng' },
    ],
    reward: { id: 'tool_f085_pick', kind: 'tool', note: '短柄探礦鎬、插畫「淡燈晶砂層縫圖」' } },
];
export const SIDE_KEY = 'f085.sidequests';
const SIDE_DEFS = defineQuests(SIDE);
const sideOf = (id) => SIDE.find((q) => q.id === id);

export const SIDE_LINES = {
  shoesOffer: [['岑舟', '鞋匠借我的那雙……你看，兩隻都是左腳。我的右鞋大概還晾在草坡上。'], ['岑舟', '乾岸上有兩串鞋印，一串是我的，一串是我往回找鞋時踩的。幫我順著看看？'], ['系統', '接取支線「兩隻左腳鞋」。']],
  shoesWait: [['岑舟', '我站低一點替你看著水，你往乾岸那邊找。']],
  shoesDone: [['岑舟', '（低頭看了看成對的鞋）走起來不拐了。圖也畫得直一點。', 'smile']],
  prints: [['系統', '兩串鞋印都是左腳。一串直直往水邊走，另一串繞上草坡又停住。']],
  shoe: [['系統', '草叢裡晾著一隻右鞋，鞋尖朝著太陽，裡頭塞了一團乾草。'], ['系統', '再把岑舟腳上錯穿的那隻左鞋帶回尼德拉特西側整備鋪。']],
  cobbler: [['整備鋪', '我就說少了一隻！借出去兩隻左腳，難怪他走路像在畫圓。'], ['整備鋪', '這張是他留下的鞋印拓本，你收著，算是謝禮。'], ['系統', '支線完成：獲得日誌插畫「兩個左腳印」。']],
  arrowsOffer: [['邵衡', '我畫的箭頭，漲一次水就淡一次。不是炭筆不好，是畫得太低。'], ['邵衡', '前面兩處標記，你替我挑塊石面壓上方向印。要高過水痕。'], ['系統', '接取支線「炭筆畫不住的箭頭」。']],
  arrowsWait: [['邵衡', '看石面上那道深色的線，水到過那裡。印要壓在上面。']],
  arrowsDone: [['邵衡', '圖上那兩枚箭頭，現在漲水也沖不掉了。', 'smile']],
  markLow: [['系統', '方向印壓在濕石面上，水一漫就糊成一團。再選一次。']],
  mark1: [['系統', '第一枚方向印落在乾石面上，箭頭朝向下游。']],
  mark2: [['系統', '第二枚方向印也壓好了。'], ['邵衡', '走到對岸回個頭，還看得見路，這才算修好。'], ['系統', '支線完成：巡路圖上解鎖常駐流向箭頭。']],
};

// 帶路人首次教學（life-gaps-spec 四）：播完（或跳過）即接取對應入門支線
export const TEACH = {
 "heqing": {
  "quest": "one-white-stroke",
  "requires": [
   "flag_f085_route_taken"
  ],
  "lines": [
   [
    "禾青",
    "這根樁子的白線淡得快看不見了，下一個走進霧裡的人會認錯路。",
    "none"
   ],
   [
    "禾青",
    "漆我自己調。霧林裡有種草，莖節底下長三道白線，剪下來和濕枯葉、晶砂一起熬。",
    "smile"
   ],
   [
    "禾青",
    "只是旁邊還長著白環莎，線繞成一整圈的那種，剪錯了膏就不白。",
    "worry"
   ],
   [
    "禾青",
    "草剪借你。剪對一株帶回來，我教你怎麼熬。",
    "smile"
   ],
   [
    "系統",
    "接取支線「補一道白線」。"
   ]
  ]
 },
 "cenzhou": {
  "quest": "across-the-petals",
  "requires": [
   "flag_f085_lights_read"
  ],
  "lines": [
   [
    "岑舟",
    "你看那片花影底下，浮標動了三次，我一次都沒釣到。",
    "worry"
   ],
   [
    "岑舟",
    "不是魚聰明，是我太急。牠啄的是花影的邊，還沒吞。",
    "none"
   ],
   [
    "岑舟",
    "竿子先借你，餌我出。等紅標整個滑出花影再提，比我手快就算你贏。",
    "smile"
   ],
   [
    "系統",
    "接取支線「浮標過花」。"
   ]
  ]
 },
 "shaoheng": {
  "quest": "under-the-seam",
  "requires": [
   "flag_f085_flow_traced"
  ],
  "lines": [
   [
    "邵衡",
    "洞口這塊灰綠砂岩我圈過了，別處的晶燈一盞都不能敲。",
    "none"
   ],
   [
    "邵衡",
    "層縫下緣那排淡綠的亮點，就是晶砂。鎬尖對著縫，不是對著亮點。",
    "none"
   ],
   [
    "邵衡",
    "敲太重，晶粒碎成粉，收回去也只能當砂賣。",
    "worry"
   ],
   [
    "邵衡",
    "鎬先借你。敲下一份完整的，倒在我的黑布盤上給我看。",
    "smile"
   ],
   [
    "系統",
    "接取支線「石縫下的一盞燈」。"
   ]
  ]
 }
};
// 入門支線各步：完成哪個小遊戲結果、交付時的台詞與獎勵
export const SKILL_STEPS = {
  'one-white-stroke': { herb: { kind: 'herbs', item: 'f085_herbs_01' }, brew: { kind: 'alchemy', item: 'f085_alchemy_01' }, give: ['wet_leaf', 'f085_ores_01'], deliverItem: 'f085_alchemy_01', tool: 'f085_vendor_shears',
    done: [['禾青', '從那棵樹回頭看，白線清清楚楚的，這把剪子就交給你啦。', 'smile'], ['系統', '支線完成：獲得彎口草剪、插畫「三筆霧莎與白樁描線膏」。']], wait: [['禾青', '先記住三筆白線，繞成一圈的白環莎可得留下。']] },
  'across-the-petals': { fish: { kind: 'fishing', item: 'f085_fish_01' }, give: ['f085_vendor_bran'], deliverItem: 'f085_fish_01', tool: 'f085_practice_rod',
    done: [['岑舟', '才兩指寬的嘴，倒挺會挑軟的地方下口。', 'smile'], ['岑舟', '竿子歸你啦，下回換我站在旁邊數你丟幾團餌。', 'smile'], ['系統', '支線完成：獲得短節練習竿、插畫「花影短鯽過花圖」。']], wait: [['岑舟', '這一下是牠在啄邊兒，手腕先別動。']] },
  'under-the-seam': { ore: { kind: 'mining', item: 'f085_ores_01' }, deliverItem: 'f085_ores_01', tool: 'f085_vendor_pick',
    done: [['邵衡', '攤開來看，六個角都在，這一鎬收得好。', 'smile'], ['邵衡', '圖上那道短線是你敲的，往後照這個角度就行。'], ['系統', '支線完成：獲得短柄探礦鎬、插畫「淡燈晶砂層縫圖」。']], wait: [['邵衡', '摸摸這道縫，指尖沾砂的地方才好下鎬。']] },
};
const TEACH_QUEST = Object.fromEntries(Object.entries(TEACH).map(([g, t]) => [g, t.quest]));

// 主線步驟：每步的目標、地點、提示（跳過對話時顯示）
export const STEPS = [
  { id: 'map', ch: 1, goal: '取下北門木桶上的巡路圖', where: '尼德拉特北街口', spot: 'barrel' },
  { id: 'toLake', ch: 1, goal: '循三道白漆木樁抵達幻燈湖畔', where: '霧林道→豐饒林道→迷樹三岔根下坡', node: 'lake' },
  { id: 'lights', ch: 2, goal: '察看三株花、扁石的倒影與坡頂斜花，在圖上改路', where: '幻燈湖畔西岸', spot: 'cenzhou' },
  { id: 'flow', ch: 3, goal: '查看兩槽石釘，逆著真正的水流找到石窟入口', where: '盈滿流水迴廊', spot: 'shaoheng' },
  { id: 'ridge', ch: 4, goal: '辨認回程拉桿、把導板轉向旁槽，過石脊後拉下拉桿', where: '清流石窟·刻紋石室', spot: 'spyLever' },
  { id: 'boss', ch: 5, goal: '擊敗三頭漩渦', where: '三頭漩渦·圓形石廳', node: 'hall' },
  { id: 'epilogue', ch: 5, goal: '（可稍後）回北門看木桶上的新圖', where: '尼德拉特北街口', spot: 'barrel' },
  { id: 'done', ch: 5, goal: '主線完成', where: '' },
];

export const DIALOGUE = {
  heqing: [
    ['禾青', '你從哪邊走來的？先在紙上點給我看。'],
    ['禾青', '他人回來了，鞋還在我窗邊滴水。明天輪到兩個新手帶隊，這張圖可不能照抄。'],
    ['禾青', '圖壓在北門的木桶上。拿去對一對，第四個點不對勁。'],
  ],
  barrel: [
    ['巡路圖', '紙上四個藍點連成一線，最後一點落在湖裡。旁邊有人添了一句：「走到第四盞，鞋裡全是水。」'],
    ['系統', '取得巡路圖。沿三道白漆木樁穿過霧林道與豐饒林道，在迷樹三岔根旁跟著浮葉下坡。'],
  ],
  cenzhou: [
    ['岑舟', '前三盞我都摸得到花梗。第四盞嘛……我往左挪，它也往左挪。'],
    ['岑舟', '你站到那塊扁石上替我看一眼。先看草坡那三株，再看水。'],
  ],
  flowers: [['系統', '三株藍花的花梗都扎在土裡，位置不會變。']],
  stone: [['系統', '撥動淺水，水裡的第四點碎成幾段。亮點對準的方向，是坡頂。']],
  slope: [['系統', '坡頂有一株花斜伸到水面，根旁露出半截白漆木樁。水裡那盞是它的倒影。']],
  choiceWrong: [['岑舟', '（用鞋尖攪散倒影）看，碎了吧。再選一次。']],
  lightsDone: [['岑舟', '我把那朵花畫了兩次。借我一支筆，這回我把根也畫上。'], ['系統', '巡路圖標出盈滿流水迴廊的入口。']],
  shaoheng: [['邵衡', '站在這兒，兩邊都像往外流。往前走兩步，看泡沫繞過石釘之後去哪裡。']],
  studL: [['系統', '左槽的泡沫繞過石釘，又轉回原處。']],
  studR: [['系統', '右槽的泡沫越過第二枚石釘，往湖面漂。逆著它走就是上游。']],
  wrongWay: [['系統', '沿左槽走了一圈，又回到岔口。石釘上的記號還在。']],
  inlet: [['系統', '在巡路圖上標記上游導板。清流石窟就在前面。']],
  spyLever: [['系統', '石槽邊有邵衡留的短句「先找回來的路」。對岸立著一根回程拉桿。']],
  plateWrong: [['系統', '導板朝向主槽，水位刻線沒變。提示：讓水走旁槽。']],
  plateOk: [['系統', '卡榫落下，水面箭頭改向。主槽水退，露出一條石脊。']],
  leverDone: [['系統', '拉下回程桿，導板固定。石脊雙向可通行。']],
  bossHint: [['系統', '門邊石粉上有三道拖痕，只有右側那道繞了整整一圈。破壞右頭可封住全身攻擊。']],
  epilogue: [
    ['系統', '木桶上多了一幅畫。三株花和坡頂那一株都畫上了根，水裡只留幾道波紋。'],
    ['禾青', '他倆打賭誰先回來。賭注是替對方洗鞋。'],
  ],
  exit: [['系統', '上行出口已開放。第 86 層尚未開放試玩，先回尼德拉特。']],
};

export const SIDE_FLAGS = ['flag_f085_sylvern_seen', 'flag_f085_sylvern_met']; // 希爾文（非主線，不影響步驟）
export const FLAGS = ['flag_f085_route_taken', 'flag_f085_lights_read', 'flag_f085_flow_traced', 'flag_f085_ridge_open', 'flag_f085_trihead_defeated'];
// R25 小地圖標記：依目前可互動的點決定（沒解鎖的人物不先標出）
export function minimapPois(q) {
  const av = new Set(q.available()), out = [];
  for (const [id, ch, color] of [['heqing', '禾', '#c9a23a'], ['cenzhou', '岑', '#c9a23a'], ['shaoheng', '邵', '#c9a23a'], ['sylvernPerch', '希', '#5fbf8f'], ['vendor', '商', '#b0703b'], ['inn', '宿', '#3b6fb0']])
    if (av.has(id) && SPOTS[id]) out.push({ id, x: SPOTS[id].x, y: SPOTS[id].y, ch, color });
  return out;
}
export const SAVE_KEY = 'f085.quest';
export const INN_PRICE = 60; // R24：旅店一晚（起始 1620 Col）
export const SAVE_VERSION = 1;

export function freshState() {
  return { v: SAVE_VERSION, step: 0, flags: {}, seen: {}, lights: {}, studs: {}, sluice: { spied: false, plate: false }, codex: { monsters: {}, zones: {}, drops: {}, fish: {}, herbs: {}, ores: {}, alchemy: {}, goods: {} } };
}

// 讀檔：版本不符或內容損壞一律回到新進度
export function parseSave(text) {
  const s = freshState();
  if (!text) return s;
  let o;
  try { o = JSON.parse(text); } catch { return s; }
  if (!o || typeof o !== 'object' || o.v !== SAVE_VERSION) return s;
  if (Number.isInteger(o.step) && o.step >= 0 && o.step < STEPS.length) s.step = o.step;
  for (const k of ['flags', 'seen', 'lights', 'studs']) if (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) for (const [a, b] of Object.entries(o[k])) if (b === true) s[k][a] = true;
  for (const f of Object.keys(s.flags)) if (!FLAGS.includes(f) && !SIDE_FLAGS.includes(f)) delete s.flags[f];
  if (o.codex && typeof o.codex === 'object') for (const k of ['monsters', 'zones', 'drops', 'fish', 'herbs', 'ores', 'alchemy', 'goods']) { const c = o.codex[k]; if (c && typeof c === 'object' && !Array.isArray(c)) for (const [a, b] of Object.entries(c)) if (b === true && /^[a-z0-9_]+$/.test(a)) s.codex[k][a] = true; }
  if (o.sluice && typeof o.sluice === 'object') { s.sluice.spied = o.sluice.spied === true; s.sluice.plate = o.sluice.plate === true; }
  // 步驟不得超過旗標所證明的進度
  const need = [null, 'flag_f085_route_taken', 'flag_f085_route_taken', 'flag_f085_lights_read', 'flag_f085_flow_traced', 'flag_f085_ridge_open', 'flag_f085_trihead_defeated', 'flag_f085_trihead_defeated'];
  while (s.step > 0 && need[s.step] && !s.flags[need[s.step]]) s.step--;
  return s;
}

export class Quest {
  constructor(store = null) {
    this.store = store;
    let raw = null;
    try { raw = store?.getItem(SAVE_KEY); } catch {}
    this.s = parseSave(raw);
    this.chat = {};
    this.log = createQuestLog({ quests: SIDE_DEFS, flags: (f) => this.flag(f), storage: store || undefined, memoryOnly: !store, key: SIDE_KEY });
  }
  // 圖鑑：首次解鎖回傳 true 並存檔
  unlock(kind, id) { const c = this.s.codex[kind]; if (!c || c[id]) return false; c[id] = true; this.save(); return true; }
  unlocked(kind, id) { return !!this.s.codex[kind]?.[id]; }
  get shoesPaired() { const st = this.side('two-left-shoes'); return st === 'done' || st === 'ready'; }
  side(id) { return this.log.state(85, id); }
  sideNext(id) { return this.log.next(85, id); }
  // 支線：依序前進，最後一步完成時領獎（只領一次）
  sideStep(id, step) {
    this.log.advance(85, id, step);
    if (this.side(id) === 'ready') this.claimed = this.log.claim(85, id);
  }
  save() { try { this.store?.setItem(SAVE_KEY, JSON.stringify(this.s)); } catch {} }
  get step() { return STEPS[this.s.step]; }
  flag(f) { return !!this.s.flags[f]; }
  set(f) { this.s.flags[f] = true; }
  advance() { this.s.step = Math.min(STEPS.length - 1, this.s.step + 1); this.save(); }
  get ridgeOpen() { return this.flag('flag_f085_ridge_open') || this.s.sluice.plate; }
  // 依目前進度可用的互動點
  available() {
    const id = this.step.id, out = ['heqing', 'vendor', 'fisher', 'child', 'inn'];
    if (id === 'map' || id === 'epilogue') out.push('barrel');
    if (this.s.step >= 2) out.push('cenzhou');
    if (id === 'lights') out.push('flowers', 'stone', 'slope');
    if (this.s.step >= 3) out.push('shaoheng');
    if (id === 'flow') { out.push('studL', 'studR'); if (this.s.studs.L && this.s.studs.R) out.push('inlet'); }
    if (id === 'ridge') { out.push('spyLever'); if (this.s.sluice.spied) out.push('plate'); if (this.s.sluice.plate) out.push('lever'); }
    if (this.flag('flag_f085_trihead_defeated')) out.push('exit');
    if (this.ridgeOpen && this.flag('flag_f085_sylvern_seen') && !this.flag('flag_f085_sylvern_met') && !this.sylvernAway) out.push('sylvernPerch');
    for (const q of SIDE) { const n = this.sideNext(q.id); if (n?.spot && !out.includes(n.spot)) out.push(n.spot); }
    return out;
  }
  // 互動：回傳 { lines, choice?, travel? }
  interact(id) {
    const st = this.step.id, s = this.s;
    s.seen[id] = true;
    switch (id) {
      case 'inn': return { lines: [['旅店老闆', `歇一晚 ${INN_PRICE} Col，HP 回滿，醒來就從這裡出發。`]], choice: { id: 'inn', options: [`住一晚（${INN_PRICE} Col）`, '不用了'] } };
      case 'sylvernPerch': // 希爾文：一次對話；開口即寫 met（跳過也算），選項只改當下回應
        this.set('flag_f085_sylvern_met'); this.save();
        return { lines: SYLVERN_LINES.meet, choice: { id: 'sylvern', options: SYLVERN_LINES.options }, sylvern: 'met' };
      case 'vendor': case 'fisher': case 'child': {
        if (this.flag('flag_f085_sylvern_seen') && !s.seen[`rumor_${id}`]) { s.seen[`rumor_${id}`] = true; this.save(); return { lines: [SYLVERN_LINES.rumors[id]] }; }
        const l = pickLocal(this.chat, id, localStage((f) => this.flag(f)), this.hour ? this.hour() : new Date().getHours());
        return { lines: [[FOLK.find((f) => f.id === id).name, l.text, l.tone]] };
      }
      case 'heqing': return st === 'map' ? { lines: DIALOGUE.heqing } : this.skill('heqing') || this.chatter('heqing');
      case 'barrel':
        if (st === 'map') { this.set('flag_f085_route_taken'); this.advance(); return { lines: DIALOGUE.barrel, pickup: true }; }
        if (st === 'epilogue') { this.advance(); return { lines: DIALOGUE.epilogue }; }
        return { lines: [['巡路圖', '副本壓在木桶上，可隨時重讀。']] };
      case 'cenzhou': if (st !== 'lights' && this.flag('flag_f085_lights_read')) return this.side('two-left-shoes') === 'unknown' ? this.giver('two-left-shoes', 'shoes') : this.skill('cenzhou') || (this.side('two-left-shoes') === 'done' ? this.chatter('cenzhou') : this.giver('two-left-shoes', 'shoes'));
        return { lines: st === 'lights' ? DIALOGUE.cenzhou : [['岑舟', '這回我連根都畫上了。']], choice: this.mapChoice() };
      case 'flowers': case 'stone': case 'slope': s.lights[id] = true; this.save(); return { lines: DIALOGUE[id], choice: this.mapChoice() };
      case 'shaoheng': if (st !== 'flow' && this.flag('flag_f085_flow_traced')) return this.side('charcoal-arrows') === 'unknown' ? this.giver('charcoal-arrows', 'arrows') : this.skill('shaoheng') || (this.side('charcoal-arrows') === 'done' ? this.chatter('shaoheng') : this.giver('charcoal-arrows', 'arrows'));
        return { lines: DIALOGUE.shaoheng };
      case 'prints': case 'shoe': case 'cobbler': {
        const step = id === 'cobbler' ? 'deliver' : id;
        if (this.sideNext('two-left-shoes')?.id !== step) return { lines: [] };
        this.sideStep('two-left-shoes', step); return { lines: SIDE_LINES[id], pickup: id !== 'prints' };
      }
      case 'mark1': case 'mark2':
        if (this.sideNext('charcoal-arrows')?.id !== id) return { lines: [] };
        return { lines: [['系統', '石槽邊的箭頭被水沖得只剩一半。要把方向印壓在哪裡？']], choice: { id, options: ['貼近水面的濕石面', '高出水痕一掌的乾石面'] } };
      case 'studL': case 'studR': s.studs[id.slice(-1)] = true; this.save(); return { lines: DIALOGUE[id], choice: s.studs.L && s.studs.R && st === 'flow' ? this.followChoice() : null };
      case 'inlet': this.set('flag_f085_flow_traced'); this.advance(); return { lines: DIALOGUE.inlet };
      case 'spyLever': s.sluice.spied = true; this.save(); return { lines: DIALOGUE.spyLever };
      case 'plate': return { lines: [['系統', '入口導板可以轉向。要讓水走哪條槽？']], choice: { id: 'plate', options: ['主槽', '旁槽'] } };
      case 'lever':
        if (!s.sluice.plate) return { lines: DIALOGUE.plateWrong };
        this.set('flag_f085_ridge_open'); this.advance(); return { lines: DIALOGUE.leverDone };
      case 'exit': return { lines: DIALOGUE.exit, travel: 'nidrat' };
    }
    return { lines: [] };
  }
  // 入門支線：首次（條件滿足）播教學並接取；進行中給提示；到交付步驟時交付領獎。沒事回 null
  skill(giver) {
    const t = TEACH[giver], qid = t.quest, st = this.side(qid), cfg = SKILL_STEPS[qid];
    if (st === 'unknown') {
      if (!t.requires.every((f) => this.flag(f))) return null;
      this.log.accept(85, qid); return { lines: t.lines, accepted: qid, give: cfg.give || [] };
    }
    if (st === 'done' || st === 'ready') return null;
    const n = this.sideNext(qid);
    if (n?.id === 'deliver') { this.sideStep(qid, 'deliver'); return { lines: cfg.done, pickup: true, take: cfg.deliverItem, reward: cfg.tool || null }; }
    return { lines: cfg.wait };
  }
  /** 小遊戲結果推進入門支線；回傳推進的 [支線, 步驟] 或 null */
  lifeResult(kind, r) {
    if (!r || !(r.status === 'success' || r.status === 'skipped')) return null;
    for (const qid of Object.values(TEACH_QUEST)) {
      const n = this.sideNext(qid), want = n && SKILL_STEPS[qid][n.id];
      if (want && want.kind === kind && want.item === r.item) { this.sideStep(qid, n.id); return [qid, n.id]; }
    }
    return null;
  }
  /** 小遊戲的借用與指定：進行中的入門支線 */
  teachHints() {
    const nx = (q) => this.sideNext(q)?.id;
    return { herb: nx('one-white-stroke') === 'herb' ? 'f085_herbs_01' : null, shears: nx('one-white-stroke') === 'herb',
      fish: nx('across-the-petals') === 'fish' ? 'f085_fish_01' : null, pick: nx('under-the-seam') === 'ore' };
  }
  // 沒有進行中步驟時：依章節閒聊一句
  chatter(id) {
    const l = chatterLine(id, localStage((f) => this.flag(f)));
    return { lines: [[NPCS[id].name, l.text, l.tone]] };
  }
  // 支線給予者：未接則接取，進行中給提示，完成後重訪台詞
  giver(qid, k) {
    const st = this.side(qid);
    if (st === 'unknown') { this.log.accept(85, qid); return { lines: SIDE_LINES[k + 'Offer'] }; }
    return { lines: SIDE_LINES[k + (st === 'done' || st === 'ready' ? 'Done' : 'Wait')] };
  }
  // 任務日誌：主線與已接支線，含每步完成狀態
  journal() {
    const main = STEPS.filter((x) => x.id !== 'done');
    const out = [{ id: 'main', title: '第四盞燈往哪走', kind: '主線', state: this.step.id === 'done' ? 'done' : 'active',
      steps: main.map((x, i) => ({ text: x.goal, done: i < this.s.step })) }];
    for (const e of this.log.entries()) {
      const q = sideOf(e.id);
      out.push({ id: e.id, title: q.title, kind: '支線', state: e.state === 'active' ? 'active' : 'done', reward: q.reward.note,
        steps: q.steps.map((x, i) => ({ text: x.text, done: i < e.done })) });
    }
    return out;
  }
  mapChoice() {
    if (this.step.id !== 'lights') return null;
    const l = this.s.lights;
    return l.flowers && l.stone && l.slope ? { id: 'lights', options: ['往水裡走', '沿乾岸繞過草坡'] } : null;
  }
  followChoice() { return { id: 'follow', options: ['逆著左槽走', '逆著右槽走'] }; }
  // 選擇：回傳 { ok, lines }
  choose(id, i) {
    if (id === 'inn') {
      if (i !== 0) return { ok: true, lines: [['旅店老闆', '路上小心。累了再回來。']] };
      const r = this.innRest ? this.innRest() : 'ok';
      return { ok: r === 'ok', rest: r === 'ok', lines: [['旅店老闆', r === 'full' ? '你精神好得很，今晚不收錢。' : r === 'poor' ? `Col 不夠，住一晚要 ${INN_PRICE} Col。` : '睡了一晚，HP 回滿。之後倒下會從北門醒來。']] };
    }
    if (id === 'sylvern') return { ok: true, lines: [SYLVERN_LINES.replies[i] || SYLVERN_LINES.replies[0], SYLVERN_LINES.leave], sylvern: 'leave' };
    if (id === 'lights' && this.step.id === 'lights') {
      if (i !== 1) return { ok: false, lines: DIALOGUE.choiceWrong, retry: true };
      this.set('flag_f085_lights_read'); this.advance(); return { ok: true, lines: DIALOGUE.lightsDone };
    }
    if (id === 'follow' && this.step.id === 'flow') {
      if (i !== 1) return { ok: false, lines: DIALOGUE.wrongWay, retry: true };
      return { ok: true, lines: [['系統', '逆著右槽往上走，前方就是清流石窟入口。到入口標記上游導板。']] };
    }
    if ((id === 'mark1' || id === 'mark2') && this.sideNext('charcoal-arrows')?.id === id) {
      if (i !== 1) return { ok: false, lines: SIDE_LINES.markLow, retry: true };
      this.sideStep('charcoal-arrows', id); return { ok: true, lines: SIDE_LINES[id], pickup: id === 'mark2' };
    }
    if (id === 'plate' && this.step.id === 'ridge') {
      if (i !== 1) return { ok: false, lines: DIALOGUE.plateWrong, retry: true };
      this.s.sluice.plate = true; this.save(); return { ok: true, lines: DIALOGUE.plateOk };
    }
    return { ok: false, lines: [] };
  }
  // 固定前離開機關房：導板復位（人在石脊上時不復位）
  leaveSluice(x, y) {
    if (this.step.id !== 'ridge' || !this.s.sluice.plate || onRidge(x, y)) return false;
    this.s.sluice.plate = false; this.save(); return true;
  }
  reachNode(id) {
    const st = this.step;
    if (st.node === id && st.id === 'toLake') { this.advance(); return true; }
    return false;
  }
  bossDefeated() {
    if (this.flag('flag_f085_trihead_defeated')) return false;
    this.set('flag_f085_trihead_defeated');
    this.s.step = STEPS.findIndex((x) => x.id === 'epilogue'); this.save(); return true;
  }
}
