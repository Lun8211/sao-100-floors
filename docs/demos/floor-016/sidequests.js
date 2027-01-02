// 第 16 層的支線任務內容。欄位寫法見 quests.js。
// 前四件依本層任務文件（floors/floor-016/quests/，初稿作者 @roblox01011）改寫成可玩的步驟，其餘為 AI 擴寫，待層主審閱。
// ai_assisted: true，human_reviewed: false。
import { CAMP, LOST } from './mazeplan.js';

const T = (zh, en) => ({ zh, en });
/** 任務會發的東西。本層尚無正式物品表，先用 item-f016- 開頭的代號 */
const items = {
  steel: { id: 'item-f016-weathered-steel', category: 'material', zh: '風蝕精鋼', en: 'Weathered Steel' }, sand: { id: 'item-f016-high-air-sand', category: 'material', zh: '高空水晶砂', en: 'High-Air Crystal Sand' }, leather: { id: 'item-f016-marsh-leather', category: 'material', zh: '沼澤韌革', en: 'Marsh Leather' },
  root: { id: 'item-f016-wetwood-hardroot', category: 'material', zh: '濕木硬根', en: 'Wetwood Hardroot' }, cloth: { id: 'item-f016-filter-cloth', category: 'material', zh: '濾布', en: 'Filter Cloth' }, shard: { id: 'item-f016-hermit-shell-shard', category: 'material', zh: '換殼隱者硬殼碎片', en: 'Strike Hermit Shell Shard' },
  skin: { id: 'item-f016-veinwell-waterskin', category: 'equipment', zh: '汲脈水囊', en: 'Veinwell Waterskin' }, veil: { id: 'item-f016-salt-veil', category: 'equipment', zh: '防鹽塵面巾', en: 'Salt-dust Veil' }, map: { id: 'item-f016-root-map', category: 'equipment', zh: '根脈地圖', en: 'Root Map' },
};
const places = {
  talia: T('塔莉亞・汲脈鎮廣場', 'Talia, Veinwell plaza'), baru: T('巴魯・東側蒸餾棚', 'Baru, the east stills'), oren: T('奧倫・廣場鹽攤', 'Oren, the salt stall'), sia: T('希婭・濕木哨站', 'Sia, Wetwood Watch'), luka: T('盧卡・東碼頭', 'Luka, the east landing'), uma: T('烏瑪・一鍋鮮', 'Uma, the stew stall'),
  hakan: T('哈坎・西棧橋', 'Hakan, the west pier'), petta: T('佩塔・補網臺', 'Petta, the net bench'), dongo: T('東戈・鹽屋', 'Dongo, the salt house'), board: T('廣場委託板', 'The plaza request board'), shell: T('換殼隱者的空殼', 'The Strike Hermit\'s empty shell'),
};
/** 沒有人站在那裡、但可以查看的地方 */
const BOARD = { x: -4.9, z: 85.3, ry: .4 };
const posts = {
  board: { x: BOARD.x, z: BOARD.z, y: 1.1, h: 2.8, r: 2.2, verb: T('看委託板', 'Read the request board'), line: T('木板上釘著幾張還沒有人撕下的委託。', 'A few requests are still pinned here, waiting for someone to take them down.'), none: T('委託都有人撕走了。剩下的是配水時刻和船位告示。', 'Every request has been taken. What is left is the ration times and the berth notice.') },
  shell: () => ({ x: CAMP.shell.x + 1.9, z: CAMP.shell.z - .9, h: 3.1, r: 2.3, verb: T('查看空殼', 'Look at the empty shell'), line: T('殼口有水滴的回音，像裡面還有人在呼吸。', 'Water drips somewhere inside. The echo sounds like breathing.'), none: T('殼已經量過了。', 'You have already measured it.') }),
};
/** 點在樹幹外側：樹的位置與半徑、從樹心往外的方向、離樹皮多遠 */
const bark = (x, z, r, a, y = 1.05, d = -.02) => ({ x: x + Math.sin(a) * (r + d), z: z + Math.cos(a) * (r + d), y, ry: a, rx: -.45 });

const quests = [
  // ── 本層任務文件的四件 ──
  {
    id: 'last-barrel', from: 'talia', when: c => c.save.step >= 1, zh: '最後一桶清水', en: 'The Last Clean Barrel',
    about: T('每天清晨配水都少一桶。塔莉亞想在下一次敲鑼前，弄清楚水去了哪裡。', 'Every morning the ration comes up one barrel short. Talia wants to know why before the gong sounds again.'),
    ask: [T('今天清晨又少一桶。孩子和病人的份我先拿自己的墊了，明天墊不出來。', 'One barrel short again this morning. I covered the children and the sick out of my own share. Tomorrow I cannot.'), T('水不會自己走掉。蒸餾棚、往哨站的根道、商隊的鹽屋，三個地方替我各看一眼。', 'Water does not walk off. Look at three places for me: the stills, the root channel toward the Watch, and the caravan\'s salt house.')],
    yes: T('看到什麼就說什麼，不用替誰遮。', 'Tell me what you see. Do not cover for anyone.'),
    steps: [
      { id: 'gaps', zh: '查出清水少在哪三個地方', en: 'Find the three places the water is lost', verb: T('查看', 'Inspect'), sec: 1.8, do: 'KneelInspect', at: [
        { x: 20.9, z: 107.1, zh: '蒸餾棚的冷凝管', en: 'The condenser pipe', say: T('冷凝管結滿鹽，蒸氣從接縫跑掉。照這樣漏，一天少兩罐。', 'Salt has choked the condenser and steam leaks from the joint. Two jars a day, gone.') },
        { x: 21, z: 13.2, zh: '塌掉的根道', en: 'The fallen root channel', say: T('根道塌了一截，露水全流進爛泥。斷口很新，是從底下頂破的。', 'The root channel has caved in and the dew runs off into mud. The break is fresh. Something pushed up from below.') },
        { x: -19.2, z: 104.6, zh: '鹽屋的後牆', en: 'The salt house wall', say: T('牆後有滴水聲。帳上寫空桶，敲起來卻是滿的。', 'Something drips behind the wall. The ledger calls these barrels empty. They do not sound empty.') }] },
      { id: 'report', to: 'talia', zh: '把三個缺口告訴塔莉亞', en: 'Tell Talia about the three leaks', ask: T('三個地方都看過了', 'I have seen all three'), lines: [T('鹽堵、塌方、囤水，三樣都是真的，加起來還是不夠一桶。大的那個缺口在取水口，被鹽和淤泥堵死了。', 'Salt, a cave-in, a hoard. All three are real, and together they still do not make a barrel. The big one is the intake. It is choked with salt and silt.'), T('人手只夠先做一樣。你親眼看過，你說。', 'I have hands for one job first. You saw it yourself. You choose.')], pick: {
        a: { ...T('我去挖開取水口', 'I will dig out the intake'), lines: [T('取水口在鎮北的淺灘。牠們在淤泥裡做窩，挖的時候別背對水。', 'The intake is on the shallows north of town. They nest in the silt. Do not turn your back on the water while you dig.')] },
        b: { ...T('先把囤水的事攤開', 'Bring the hoard into the open'), lines: [T('奧倫不是壞人，他只是先替自己算。拿得出帳，我就貼出來。', 'Oren is not a bad sort. He counts for himself first, that is all. Bring me figures and I will post them.')] },
        c: { ...T('幫蒸餾棚多出水', 'Help the stills make more'), lines: [T('那要鹽殼做濾芯，硬根搭架子，還要巴魯點頭。慢，可是水會一直在。', 'That takes salt crust for the filters, hardroot for the frames, and Baru\'s nod. Slow, but the water stays.')] } } },
      { id: 'mend', by: {
        a: [{ zh: '挖開鎮北的兩處取水口', en: 'Dig out the two intakes north of town', verb: T('挖開淤泥', 'Dig'), sec: 2.6, do: 'BlacksmithHammer', snd: 'wood', flag: 'flag_f016_labyrinth_sluice_open', at: [
          { x: 13.2, z: 26.4, prop: 'silt', zh: '東側取水口', en: 'East intake', foes: { kind: 'frog', n: 2, r: 6 }, warn: T('淤泥底下有東西在動！', 'Something moves under the silt!') }, { x: -13.5, z: 36.5, prop: 'silt', zh: '西側取水口', en: 'West intake', foes: { kind: 'croc', n: 2, r: 7 }, say: T('水衝開最後一塊鹽，往鎮上流去。', 'The water breaks the last of the salt and runs for the town.') }] }],
        b: [{ zh: '抄下鹽屋的進出帳', en: 'Copy the salt house ledger', verb: T('抄帳', 'Copy the figures'), sec: 2.4, do: 'BrowseNoticeBoard', snd: 'flap', at: [{ x: -21.4, z: 100.9, ry: 1.7, prop: 'ledger', keep: true, zh: '進出帳', en: 'The ledger', say: T('空桶進、空桶出，每天十一桶。扛的人卻說桶子很重。', 'Empty in, empty out, eleven barrels a day. Whoever carried them must have noticed the weight.') }] },
          { to: 'dongo', zh: '問東戈桶子到底重不重', en: 'Ask Dongo how heavy the barrels are', ask: T('那些空桶重不重？', 'Were those empty barrels heavy?'), lines: [T('空桶？空桶我一次扛三個。那幾桶，一個就夠我喘。', 'Empty? I carry three empties at a time. Those had me puffing with one.'), T('你要貼出去就寫我的名字。我扛的，我認。', 'If you post it, put my name on it. I carried them. I will say so.')] },
          { zh: '把帳貼上廣場委託板', en: 'Pin the figures to the request board', verb: T('貼上告示', 'Pin it up'), sec: 1.8, do: 'BrowseNoticeBoard', snd: 'wood', flag: 'flag_f016_private_cistern_exposed', at: [{ x: BOARD.x, z: BOARD.z, r: 2.2, zh: '廣場委託板', en: 'The request board', say: T('不到一刻鐘，鹽屋的後門就開了。水桶一個一個滾回廣場。', 'Within the quarter hour the salt house back door opens. Barrel after barrel rolls back to the plaza.') }] }],
        c: [{ zh: '採三塊乾淨的鹽殼', en: 'Cut three slabs of clean salt crust', verb: T('敲下鹽殼', 'Cut the salt crust'), sec: 1.6, do: 'BlacksmithHammer', snd: 'jar', at: [{ x: 4.5, z: -6.2, prop: 'saltcrust' }, { x: 9.8, z: -11.6, prop: 'saltcrust' }, { x: -1.6, z: -13.4, prop: 'saltcrust' }] },
          { zh: '撿兩根漂上岸的硬根', en: 'Gather two washed-up hardroots', verb: T('拖出硬根', 'Pull the hardroot free'), sec: 2, do: 'KneelInspect', snd: 'creak', at: [{ x: -26.5, z: 47.5, prop: 'hardroot', ry: .7 }, { x: -18.4, z: 27.4, prop: 'hardroot', ry: 2.1 }] },
          { to: 'baru', zh: '請巴魯加裝濾芯和集露布', en: 'Bring it all to Baru', ask: T('鹽殼和硬根都在這裡', 'Salt crust and hardroot, all here'), verb: T('扶著架子，讓巴魯敲', 'Hold the frame'), flag: 'flag_f016_distillery_expanded', lines: [T('濾芯卡得上。架子要一口氣敲緊，你扶，我喊你就壓。', 'The filters fit. The frame has to go tight in one go. You hold, and press when I call.')], riddle: { type: 'bar', rounds: 3, speed: .46, zone: .13, title: T('壓緊集露架', 'Set the Dew Frame'), lead: T('指針進到亮處時按下去，三次就穩了。', 'Press when the pointer reaches the bright band. Three good ones and it holds.'), win: T('架子穩了。集露布一張開就開始滴水。', 'The frame holds. The cloth starts dripping the moment it opens.') } }] } },
      { id: 'share', to: 'talia', as: 'b2', zh: '決定最後一桶清水給誰', en: 'Decide who gets the last barrel', ask: T('水回來了', 'The water is back'), lines: [T('多出來一桶。今天的份都配完了，這一桶沒有名字。', 'One barrel over. Today\'s shares are all drawn, and this one has no name on it.'), T('你找回來的水，你說給誰。', 'You found it. You say where it goes.')], pick: {
        front: { ...T('給要進迷根林的人', 'To those entering the Rootmaze'), flag: 'flag_f016_water_ration_reformed', lines: [T('那就送到拱根營地。進去的人，出來要有水喝。', 'Then it goes to the Arch-root Camp. Whoever goes in should have water when they come out.')] },
        homes: { ...T('留給鎮上的住戶', 'To the homes'), flag: 'flag_f016_water_ration_reformed', lines: [T('好。從今天起第三聲鑼可以敲兩輪，你也來領。', 'Good. From today the third gong can sound twice. Come and draw yours.')] },
        caravan: { ...T('讓商隊帶上路', 'To the caravan'), flag: 'flag_f016_water_ration_reformed', lines: [T('商隊記得誰給過水。他們收東西會多算你一點。', 'A caravan remembers who gave it water. They will pay you a little more for what you bring.')] } } }],
    reward: { col: 5200, items: [['steel', 4], ['sand', 4], ['skin', 1]], perk: ['barrel', c => c.b('last-barrel', 'b2')] },
    gain: c => ({ front: T('拱根營地多補一顆回復結晶', 'the camp tops you up to one extra crystal'), homes: T('每天可以領兩次水', 'you may draw water twice a day'), caravan: T('哈坎收魚多付一成', 'Hakan pays a tenth more for fish') }[c.b('last-barrel', 'b2')] || T('依最後的選擇而定', 'depends on your last choice')),
    end: T('鑼照敲。敲到最後一聲，桶子裡還有水。', 'The gong sounds as it always has. At the last stroke there is still water in the barrel.'),
  },
  {
    id: 'wetwood-rootmap', from: 'sia', when: c => c.save.step >= 2, zh: '濕木林的根脈地圖', en: 'Root Map of the Wetwood',
    about: T('哨站的凝露一天比一天少，根道到處塌。希婭聽出底下有東西在挖，想先畫出根脈，再決定拿牠怎麼辦。', 'The Watch collects less dew each day and the root channels keep falling in. Sia hears something digging below. She wants the roots mapped before anyone decides what to do about it.'),
    ask: [T('把手放在根上。有沒有？隔一陣子抖一下。那不是水。', 'Put your hand on the root. There. Every little while, a shiver. That is not water.'), T('幫我到三處根節敲一敲，記下回音。牠往哪裡挖，根會說。', 'Knock on three root knots for me and note what comes back. The roots will tell us where it digs.')],
    steps: [
      { id: 'listen', zh: '敲三處根節，聽底下的回音', en: 'Knock on three root knots and listen', verb: T('敲根節', 'Knock on the root knot'), sec: 2.4, do: 'KneelInspect', snd: 'wood2', at: [
        { x: 33.1, z: 9.6, zh: '大樹南側', en: 'South of the great tree', say: T('回音很空。底下有一條比人還寬的隧道。', 'The echo is hollow. There is a tunnel below, wider than a man.') }, { x: 22.6, z: 23.6, zh: '塌方旁邊', en: 'Beside the cave-in', say: T('敲一下，底下也敲一下。牠在學。', 'You knock once. Something below knocks back. It is learning.') }, { x: -4.4, z: 22.8, zh: '西邊的老根', en: 'The old western root', say: T('這裡的水是甜的。牠一路追著最甜的水脈挖。', 'The water here is sweet. It has been digging after the sweetest vein.') }] },
      { id: 'choose', to: 'sia', zh: '把三處回音告訴希婭', en: 'Tell Sia what you heard', ask: T('三處都聽過了', 'I have heard all three'), lines: [T('那就對了，是土蛟。牠不是亂挖，牠跟我們搶同一條水。', 'Then I know it. A burrowing wyrm. It is not wrecking the roots. It wants the same water we do.'), T('趕牠走、替牠改道，或是把根補起來讓牠住。三種我都做得到，你選。', 'We drive it off, we turn it aside, or we mend the roots and let it stay. I can work with any of them. You pick.')], pick: {
        a: { ...T('把牠趕回深處', 'Drive it back down'), lines: [T('塌方那裡最薄，用力踩牠就會上來。牠翻身的時候別站在牠旁邊。', 'The ground is thinnest at the cave-in. Stamp and it will come. Do not stand beside it when it rolls.')] },
        b: { ...T('替牠挖一條別的路', 'Dig it another way'), lines: [T('我跟你去，哪一條根能斷，只有我看得出來。', 'I will come with you. Only I can tell which roots may be cut.')] },
        c: { ...T('把根補好，讓牠住', 'Mend the roots, let it stay'), lines: [T('要硬根，還要鹽殼當楔子。慢，可是以後走這條路，腳下是實的。', 'We need hardroot, and salt crust for wedges. It is slow. But the path will be solid underfoot.')] } } },
      { id: 'settle', by: {
        a: [{ zh: '到塌方處迎戰土蛟・雷萊納', en: 'Face Dozuchi at the cave-in', flag: 'flag_f016_dozuchi_driven_off', elite: { kind: 'croc', x: 24.5, z: 14.5, tag: T('土蛟・雷萊納', 'Dozuchi the Burrower'), leash: 30, look: 3, def: { hp: 5600, lv: 32, size: 1.28 } } }],
        b: [{ escort: 'sia', zh: '護著希婭斷開三條根，把水引開', en: 'Guard Sia while she cuts three roots to turn the water', ask: T('走吧，去改水道', 'Let us turn the water'), lines: [T('我走你後面。我動刀的時候眼睛離不開根，後面交給你。', 'I will walk behind you. When I cut I cannot look up. My back is yours.')], hail: T('就是這條根，替我擋一下', 'This is the root. Cover me'), verb: T('希婭在斷根', 'Sia is cutting the root'), sec: 11, arms: 'wipe', pose: { top: .55 }, foes: { kind: 'frog', n: 2, r: 8, waves: [.08, .55] }, flag: 'flag_f016_root_channels_diverted', at: [
          { x: 49, z: -5.5, zh: '東邊的根', en: 'The eastern root' }, { x: 31, z: -1.5, zh: '中間的根', en: 'The middle root' }, { x: 13.5, z: 13, zh: '塌方的根', en: 'The fallen root', say: T('水聲轉了方向。腳底下那陣抖動慢慢遠了。', 'The sound of the water turns. The shiver underfoot moves away.') }] }],
        c: [{ zh: '找三根夠硬的根', en: 'Find three hardroots', verb: T('拖出硬根', 'Pull the hardroot free'), sec: 2, do: 'KneelInspect', snd: 'creak', at: [{ x: 52, z: -11.5, prop: 'hardroot', ry: 1.3 }, { x: 68.5, z: -13.5, prop: 'hardroot', ry: .2 }, { x: 43.8, z: -6.4, prop: 'hardroot', ry: 2.4 }] },
          { zh: '用硬根和鹽楔補好三處根道', en: 'Wedge the three channels shut', verb: T('打進鹽楔', 'Drive in the wedge'), sec: 2.6, do: 'BlacksmithHammer', snd: 'wood2', flag: 'flag_f016_wetwood_roots_repaired', at: [{ x: 33.1, z: 9.6, ry: 1.2 }, { x: 22.6, z: 23.6, ry: 2.6 }, { x: 21, z: 13.2, prop: 'silt', say: T('踩上去是實的。底下的東西停了一下，換了個方向，走得很輕。', 'It is solid underfoot. The thing below pauses, turns, and goes on softly.') }] }] } },
      { id: 'carve', to: 'sia', zh: '回哨站看希婭把地圖刻上木牌', en: 'Watch Sia carve the map at the post', ask: T('根的事辦完了', 'The roots are settled'), lines: [T('這條是牠的，這條是我們的。刻在同一塊板子上，走的人就不會踩錯。', 'This line is its. This one is ours. Carved on one board, nobody need step wrong.'), T('抄一份給你。看著它走，草裡有什麼動靜會早一點知道。', 'Here is your copy. Walk by it and you will know a little sooner what stirs in the reeds.')] }],
    reward: { col: 4600, items: [['root', 6], ['sand', 3], ['map', 1]], perk: ['map', true] }, gain: T('小地圖邊緣會標出更遠的敵人', 'the minimap edge now shows enemies farther off'),
    end: T('哨站的木牌多了兩條線。新來的人總是先問：哪一條是牠的？', 'The board at the Watch has two new lines. Newcomers always ask the same thing first. Which one is its?'),
  },
  {
    id: 'false-spring', from: 'oren', when: c => c.save.step >= 1, zh: '鹽殼下的假泉', en: 'The False Spring',
    about: T('有人在賣一張便宜的水脈圖，標著「鹽殼下的清泉」。奧倫懷疑是假的，卻不敢自己說破，他也賣圖。', 'Someone is selling a cheap water chart that marks a sweet spring under the salt. Oren thinks it is false, but does not dare say so himself. He sells charts too.'),
    ask: [T('兩張圖，你看。這張貴，寫著誤差三十步。這張便宜，準到一步不差。', 'Two charts. Look. The dear one says thirty paces either way. The cheap one is exact to the pace.'), T('測過水的人不會畫那麼準。去西邊那座小島替我看一眼，我付錢。', 'Nobody who has truly sounded water draws that neatly. Look at the little western isle for me. I pay.')],
    steps: [
      { id: 'look', zh: '到西邊小島查看圖上的清泉', en: 'Check the marked spring on the western isle', verb: T('查看', 'Inspect'), sec: 2, do: 'KneelInspect', at: [
        { x: -48.6, z: 4.2, prop: 'saltcrust', zh: '泉眼', en: 'The spring', foes: { kind: 'croc', n: 1, r: 7 }, say: T('撬開鹽殼，底下是鹹水。有人把鹽殼一片一片排好，蓋在上面。', 'You pry up the crust. Brine. Someone laid the salt over it, slab by slab.') }, { x: -43.2, z: -4.6, prop: 'lostpack', keep: true, zh: '丟下的行囊', en: 'A dropped pack', say: T('水囊是空的，圖還捏在提把上。這個人走到這裡才知道。', 'The waterskin is empty. The chart is still wound round the strap. Whoever it was only found out here.') }] },
      { id: 'choose', to: 'oren', zh: '把假泉的事告訴奧倫', en: 'Tell Oren about the spring', ask: T('那口泉是假的', 'The spring is false'), lines: [T('我就知道。可是我一開口，明天就沒人敢買我的圖。', 'I knew it. But the moment I say so, nobody buys a chart from me either.'), T('你替我想想，這件事要怎麼收。', 'Tell me how you would end this.')], pick: {
        a: { ...T('把島清乾淨，立牌子', 'Clear the isle and post a warning'), lines: [T('也行。至少走錯的人能走回來。', 'That will do. At least the ones who go wrong can walk back.')] },
        b: { ...T('找出證據，公開說', 'Find proof and say it openly'), lines: [T('連我一起被罵，你知道吧？去吧。我撐得住。', 'They will curse me along with him, you know that? Go on. I can take it.')] },
        c: { ...T('划一趟真的，重畫一張', 'Row the true route and redraw it'), lines: [T('船去東碼頭借。照我這張走，四個浮標，水深多少就寫多少。', 'Borrow a boat at the east landing. Follow my chart, four floats. Write down whatever depth you find.')] } } },
      { id: 'settle', by: {
        a: [{ zh: '清掉島上的兩個窩，立起警告牌', en: 'Clear both nests and raise the warning posts', verb: T('立牌子', 'Raise the post'), sec: 2.2, do: 'BlacksmithHammer', snd: 'wood', at: [{ x: -50.4, z: -2.2, prop: 'warnpost', put: true, foes: { kind: 'croc', n: 2, r: 6 }, zh: '西窩', en: 'West nest' }, { x: -41.6, z: 3.4, prop: 'warnpost', put: true, foes: { kind: 'frog', n: 3, r: 6 }, zh: '東窩', en: 'East nest' }] }],
        b: [{ zh: '蒐集賣圖人的證據', en: 'Gather proof against the chart seller', verb: T('收起證物', 'Take the evidence'), sec: 1.8, do: 'KneelInspect', snd: 'flap', at: [{ x: -20, z: 90.7, prop: 'mapsheets', zh: '小棧牆邊的廢圖', en: 'Spoiled sheets by the inn wall', say: T('十幾張同一塊板子印的圖，日期全空著。', 'A dozen prints from one block, every date left blank.') }, { x: -36.6, z: 97.8, prop: 'mapsheets', zh: '棧橋底下的印版', en: 'A printing block under the pier', say: T('印版泡在水裡。泉的位置是後來才刻上去的，刀痕還新。', 'The block has been dropped in the water. The spring was cut in later. The marks are fresh.') }] },
          { to: 'hakan', zh: '問哈坎那天晚上看到什麼', en: 'Ask Hakan what they saw that night', ask: T('你看過賣圖的人嗎？', 'Did you see the chart seller?'), lines: [T('看過。半夜划船去西邊，船上不裝水桶，裝鹽殼。', 'I did. Rowed west at midnight. No barrels aboard. Salt slabs.'), T('我以為是偷鹽的。原來是賣水的。', 'I took it for a salt thief. Turns out it was a water seller.')] },
          { zh: '把證據貼上廣場委託板', en: 'Post the proof on the request board', verb: T('貼上告示', 'Pin it up'), sec: 1.8, do: 'BrowseNoticeBoard', snd: 'wood', flag: ['flag_f016_false_spring_exposed', 'flag_f016_salt_scale_trust'], at: [{ x: BOARD.x, z: BOARD.z, r: 2.2, zh: '廣場委託板', en: 'The request board', say: T('底下很快多了一行字，是奧倫的筆跡：「我的圖也請大家查。」', 'A line soon appears beneath it in Oren\'s hand: "Check my charts too."') }] }],
        c: [{ boat: true, zh: '划船測過四處水深', en: 'Sound the four floats by boat', verb: T('測水深', 'Sound the depth'), snd: 'plop', flag: 'flag_f016_caravan_water_route', at: [{ x: 55, z: 84, y: 0, prop: 'netfloat', float: 1, zh: '第一標', en: 'First float' }, { x: 73, z: 64, y: 0, prop: 'netfloat', float: 1, zh: '第二標', en: 'Second float' }, { x: 87, z: 43, y: 0, prop: 'netfloat', float: 1, zh: '第三標', en: 'Third float' }, { x: 86, z: 21, y: 0, prop: 'netfloat', float: 1, zh: '第四標', en: 'Fourth float', say: T('四處都夠深，沒有一處和圖上一樣。你把真的數字寫在旁邊。', 'All four are deep enough. Not one matches the chart. You write the true figures beside them.') }] }] } },
      { id: 'price', to: 'oren', zh: '看奧倫替新地圖定價', en: 'See what Oren charges for the new chart', ask: T('事情辦好了', 'It is done'), lines: [T('新的這張，我把誤差寫得比標題還大。便宜賣，錯了包退。', 'On the new one I have written the error larger than the title. Cheap, and your money back if it is wrong.'), T('情報的價值不是它多準，是它錯的時候誰渴死。', 'What a chart is worth is not how exact it is. It is who dies of thirst when it is wrong.')] }],
    reward: { col: 4200, items: [['steel', 3], ['cloth', 4], ['veil', 1]] }, end: T('西邊小島的鹽殼被掀開了，誰都看得見底下是什麼水。', 'The salt on the western isle has been lifted. Anyone can see what water lies under it.'),
  },
  {
    id: 'empty-shell', from: 'shell', when: c => c.save.step >= 4, zh: '換殼者留下的空殼', en: 'The Shell It Left Behind',
    about: T('拱根營地旁半埋著一具空殼，是另一種怪物換下來的。巴魯想拆，塔莉亞想拿去裝水，你也可以自己留著。', 'A great empty shell lies half buried by the Arch-root Camp, cast off by some other beast. Baru would take it apart. Talia would fill it with water. Or you could keep it.'),
    ask: [T('殼面一邊結鹽，一邊長著濕木的根索。邊緣有一道深深的夾痕。先量清楚，再想要交給誰。', 'Salt on one side of the shell, wetwood rootlets on the other. A deep pinch mark runs along the rim. Measure it first. Then decide who should have it.')],
    steps: [
      { id: 'measure', zh: '量殼縫、根索結和夾痕', en: 'Measure the seam, the root knot and the pinch mark', verb: T('量', 'Measure'), sec: 2, do: 'KneelInspect', flag: 'flag_f016_hermit_shell_intel', at: () => { const { x, z } = CAMP.shell; return [{ x: x + 2.1, z: z - .4, y: 0, r: 1.4, zh: '殼縫', en: 'The seam', say: T('殼縫比殼面軟。會換殼的東西，換殼前後要打的地方不一樣。', 'The seam is softer than the plate. A beast that changes shells changes its weak spot too.') }, { x: x - .4, z: z + 2.1, y: 0, r: 1.4, zh: '根索結', en: 'The root knot', say: T('根索是活的，還在往殼裡長。', 'The rootlets are alive and still growing inward.') }, { x: x + .3, z: z - 2.2, y: 0, r: 1.4, zh: '夾痕', en: 'The pinch mark', say: T('兩排齒痕。夾它的不是同類，是鱷魚，很大的那一隻。', 'Two rows of teeth. Not its own kind. A crocodile did this. The big one.') }]; } },
      { id: 'owner', to: 'shell', zh: '決定空殼要交給誰', en: 'Decide who should have the shell', ask: T('決定怎麼處理', 'Decide what to do with it'), lines: [T('只有這一具。拆了就不能裝水，裝水就不能擋牙。', 'There is only one. Take it apart and it holds no water. Fill it and it stops no teeth.')], pick: { a: T('拆一片給巴魯研究', 'Cut a piece for Baru to study'), b: T('請塔莉亞派人來搬', 'Have Talia send for it'), c: T('自己做成盾面', 'Make it into a shield plate') } },
      { id: 'deliver', by: {
        a: [{ to: 'baru', zh: '把殼片交給巴魯', en: 'Take the shell piece to Baru', ask: T('這片殼給你', 'This piece is for you'), lines: [T('鹽蝕不進去？拿來。我爐子上那些銅，沒幾天就爛掉一片。', 'Salt cannot eat it? Hand it over. The copper on those stills rots through every few days.'), T('磨成粉抹在你劍上，刃口會咬得深一點。', 'Ground fine and rubbed on your blade, it will bite a little deeper.')], flag: 'flag_f016_shell_to_smith' }],
        b: [{ to: 'talia', zh: '請塔莉亞派人搬空殼', en: 'Ask Talia to send for the shell', ask: T('有個東西能裝水', 'I found something that holds water'), lines: [T('這麼大？能裝三十桶。我叫人今晚就去搬。', 'That big? It would take thirty barrels. I will send people tonight.'), T('先擺在營地用吧。從林子裡出來的人最渴。', 'Let it serve at the camp first. Nobody is thirstier than someone coming out of those trees.')], flag: 'flag_f016_shell_to_water_office' }],
        c: [{ zh: '在營火邊把殼片綁成盾面', en: 'Bind the plate by the campfire', verb: T('綁緊', 'Bind it'), sec: 3, do: 'BlacksmithHammer', snd: 'creak', flag: 'flag_f016_shell_kept_as_shield', at: () => [{ x: CAMP.x + 1.9, z: CAMP.z + 1.2, zh: '營火邊', en: 'By the fire', say: T('擋得住一口。大概也只有一口。', 'It will stop one bite. Probably just the one.') }] }] } }],
    reward: { col: 3800, items: [['shard', 2], ['root', 3]], perk: ['shell', c => c.b('empty-shell')] }, gain: c => ({ a: T('劍的傷害提高 5%', 'your blade deals 5% more damage'), b: T('拱根營地可以喝到熱水，回血加快', 'the camp now has hot water, and you recover faster'), c: T('替你擋下鱷魚王的一擊，之後碎裂', 'it blocks one blow from the crocodile king, then breaks') }[c.b('empty-shell')] || T('依交給誰而定', 'depends on who gets it')),
    end: T('隱者不要的殼，人類拿來活命。', 'The hermit was done with it. People are not.'),
  },

  // ── 鎮上的委託（AI 擴寫）──
  {
    id: 'salt-baskets', from: 'dongo', zh: '東戈的鹽簍', en: 'Dongo\'s Salt Baskets',
    about: T('鹽船早到了，三簍鹽得在晚飯前搬進長屋。東戈的肩膀今天只剩一邊能用。', 'The salt boat came early, and three baskets have to reach the longhouse before supper. Dongo has one good shoulder today.'),
    ask: [T('昨天扛太多，右邊肩膀舉不起來。你跑得快，幫我搬三簍？鹽怕潮，擱久了會化。', 'I carried too much yesterday. The right arm will not lift. You are quick. Three baskets for me? Salt hates the damp. Leave it out and it melts.')],
    steps: [
      { id: 'carry', zh: '把鹽簍從鹽屋扛到長屋', en: 'Carry the baskets from the salt house to the longhouse', haul: { n: 3, sec: 80, prop: 'basketSalt', from: { x: -20.7, z: 102.9, zh: '鹽屋門口', en: 'Salt house door', verb: T('扛起鹽簍', 'Shoulder a basket') }, to: { x: 0, z: 78.6, r: 2.4, zh: '長屋門口', en: 'Longhouse door', verb: T('放下鹽簍', 'Set it down') }, late: T('擱太久，鹽化了。再從鹽屋扛一次', 'Too slow. The salt has melted. Start again from the salt house'), wet: T('鹽簍泡水，全化了。再扛一次', 'The basket went under and the salt is gone. Try again') } },
      { id: 'tell', to: 'dongo', zh: '告訴東戈鹽都到了', en: 'Tell Dongo it is done', ask: T('三簍都搬完了', 'All three are in'), lines: [T('這麼快？我得去跟烏瑪說，今晚的湯可以鹹一點。', 'Already? I will tell Uma tonight\'s soup can be saltier.')] }],
    flag: 'flag_f016_salt_baskets_delivered', reward: { col: 450 }, end: T('那天晚上的湯，每個人都多喝了一碗水。', 'That night everyone needed a second cup of water with the soup.'),
  },
  {
    id: 'three-tastes', from: 'uma', zh: '一鍋鮮缺三味', en: 'Three Tastes Short',
    about: T('烏瑪的湯今天不對。缺一把野薑、一串水椒，還有刮下來的岩鹽。', 'Uma\'s stew is wrong today. It wants wild ginger, a string of water pepper, and rock salt scraped from the stone.'),
    ask: [T('你嚐。對吧，少了東西。野薑、水椒、岩鹽，三樣都用完了，我又走不開這鍋。', 'Taste it. You see? Something is missing. Wild ginger, water pepper, rock salt. All gone, and I cannot leave the pot.')],
    steps: [
      { id: 'gather', zh: '採野薑、水椒和岩鹽', en: 'Gather ginger, pepper and rock salt', verb: T('採', 'Gather'), sec: 1.5, do: 'KneelInspect', snd: 'flap', at: [{ x: -8.6, z: 41.2, prop: 'ginger', zh: '野薑', en: 'Wild ginger' }, { x: 27.8, z: 3.2, prop: 'pepper', zh: '水椒', en: 'Water pepper', foes: { kind: 'frog', n: 2, r: 6 }, warn: T('蛙兵也愛吃水椒！', 'The frogs like it too!') }, { x: -2.4, z: -6.4, prop: 'saltcrust', zh: '岩鹽', en: 'Rock salt' }] },
      { id: 'bring', to: 'uma', zh: '把三味拿給烏瑪', en: 'Bring them to Uma', ask: T('三樣都找到了', 'I found all three'), lines: [T('薑拍碎，椒整串，鹽最後放。好，現在才叫一鍋鮮。', 'Crush the ginger, leave the pepper whole, salt goes in last. There. Now it is a stew.'), T('以後你拿魚來，我給你多熬一會兒。', 'From now on, when you bring fish, I will simmer yours longer.')] }],
    flag: 'flag_f016_uma_stew_restored', reward: { col: 500, perk: ['stew', true] }, gain: T('一鍋鮮的效果延長到五分鐘', 'the stew now lasts five minutes'), end: T('烏瑪在鍋邊綁了三條繩子，用完一味就解一條。', 'Uma ties three cords to the pot and undoes one whenever a taste runs out.'),
  },
  {
    id: 'drifting-nets', from: 'petta', zh: '漂走的網', en: 'Nets Adrift',
    about: T('退水時纜繩斷了，四片補好的網順著水漂往東邊。網不收，船和烏龜都會被纏住。', 'A line parted when the water fell, and four mended nets floated off to the east. Left alone they will snare boats and turtles alike.'),
    ask: [T('我補了十一天的網，一個早上就漂走四片。你會划船吧？東碼頭往外找，看到浮球就靠過去撈。', 'Eleven days of mending, and four nets gone in a morning. You can row? Go out from the east landing. When you see the floats, pull alongside and haul them in.')],
    steps: [
      { id: 'haul', boat: true, zh: '划船撈回四片網', en: 'Haul in four nets by boat', verb: T('撈起漁網', 'Haul in the net'), snd: 'splash', at: [{ x: 52, z: 88, y: 0, prop: 'netfloat', float: 1 }, { x: 71, z: 87, y: 0, prop: 'netfloat', float: 1 }, { x: 60, z: 70, y: 0, prop: 'netfloat', float: 1 }, { x: 33, z: 74, y: 0, prop: 'netfloat', float: 1, say: T('網裡纏著一隻小烏龜。你解開三個結，牠頭也不回地游走了。', 'A small turtle is caught in this one. You undo three knots and it swims off without looking back.') }] },
      { id: 'return', to: 'petta', zh: '把網還給佩塔', en: 'Return the nets to Petta', ask: T('四片網都在這裡', 'Here are your nets'), lines: [T('少了三個結？是你解的？手法很醜，不過沒有割斷線。謝了。', 'Three knots missing. You undid them? Ugly work, but you never cut the line. Thank you.')] }],
    flag: 'flag_f016_petta_nets_recovered', reward: { col: 700, items: [['cloth', 2]] }, end: T('佩塔把那三個結留著沒補，說是烏龜的門。', 'Petta left those three knots undone and calls it the turtle\'s door.'),
  },
  {
    id: 'beat-dongo', from: 'luka', zh: '別輸給東戈', en: 'Do Not Lose to Dongo',
    about: T('東戈在直線上贏了盧卡整整一季。盧卡想看有人在鼓聲裡先過終點的旗。', 'Dongo has beaten Luka on the straights all season. Luka would like to see someone else reach the flags first.'),
    ask: [T('他每次贏了都不說話，只是笑。你去划一場，只要第一個過旗，我請你。', 'He never says a word when he wins. He just smiles. Row one race. Be first under the flags and I am buying.')],
    steps: [
      { id: 'win', on: 'race', test: r => (r.n === 1 ? 1 : 0), zh: '在穿根競舟拿下第一名', en: 'Finish first in the Root-Arch Regatta', hint: { x: 37, z: 96.2, h: 2.4, far: true, zh: '東碼頭', en: 'East landing' } },
      { id: 'tell', to: 'luka', zh: '去找盧卡', en: 'Go and see Luka', ask: T('我先過旗了', 'I was first under the flags'), lines: [T('我看到了！全鎮都看到了！你看他，他還在笑。', 'I saw! The whole town saw! Look at that. Dongo is still smiling.'), T('……算了，他是真的開心。', '...Never mind. That smile is real.')] }],
    flag: 'flag_f016_regatta_dongo_beaten', reward: { col: 800 }, end: T('東戈隔天送來一把自己削的短槳，沒有留話。', 'The next day Dongo left a short paddle he had carved. No note.'),
  },
  {
    id: 'old-rod', from: 'hakan', zh: '老銅鑼的竿子', en: 'The Rod Old Gong Took',
    about: T('哈坎年輕時釣到過老銅鑼，竿子被拖走了。有人說在東南那座泥島上看過一根插在泥裡的老竹竿。', 'Hakan once hooked Old Gong and lost the rod to it. Someone has seen an old bamboo rod standing in the mud on the south-eastern isle.'),
    ask: [T('二十六年了。竿尾刻著一個圓圈，像面鑼。你要是划船經過東南那座島，替我看一眼就好。', 'Twenty-six years. There is a ring cut into the butt, like a gong. If you ever row past the isle to the south-east, just take a look for me.')],
    steps: [
      { id: 'find', zh: '划船到東南泥島找老竿', en: 'Row to the south-eastern isle and find the rod', verb: T('拔出老竿', 'Pull out the old rod'), sec: 2.4, do: 'KneelInspect', snd: 'creak', at: [{ x: 61, z: 108.5, prop: 'oldrod', rx: .3, zh: '老竹竿', en: 'The old rod', foes: { kind: 'croc', n: 2, r: 8 }, warn: T('竿子旁邊的泥動了！', 'The mud beside the rod is moving!'), say: T('竿尾刻著一個圓圈。線早就爛了，竹子還是韌的。', 'A ring is cut into the butt. The line rotted long ago. The bamboo still bends.') }] },
      { id: 'fish', on: 'fish', test: r => (r.kg >= 2 ? 1 : 0), zh: '用老竿釣一尾兩公斤以上的魚', en: 'Land a fish of two kilos or more with the old rod', hint: { x: -41, z: 97, h: 2.4, far: true, zh: '西棧橋', en: 'West pier' } },
      { id: 'return', to: 'hakan', zh: '把竿子還給哈坎', en: 'Return the rod to Hakan', ask: T('這是你的竿子', 'This is your rod'), lines: [T('……變輕了。還是我老了。', '...It has got lighter. Or I have got old.'), T('你留著用。它認得大魚，比我還清楚。', 'Keep it. It knows a big fish better than I do.')] }],
    flag: 'flag_f016_hakan_rod_found', reward: { col: 900, perk: ['rod', true] }, gain: T('釣線能多承受一成五的拉力', 'your line takes fifteen percent more strain'), end: T('哈坎現在坐在西棧橋，手上空空的，只看浮標。', 'Hakan sits on the west pier with empty hands now, just watching the float.'),
  },
  {
    id: 'three-egrets', from: 'hakan', when: c => c.done('old-rod') || c.save.step >= 2, zh: '白鷺不怕誰', en: 'Whom the Egrets Trust',
    about: T('哈坎說白鷺肯停的水邊，底下沒有鱷魚。要靠近到看得清牠的眼睛，還不能把牠嚇跑。', 'Hakan says there are no crocodiles where an egret will stand. Get close enough to see its eye, and do not scare it off.'),
    ask: [T('鳥比人先知道。你去看三隻白鷺，站著別動，看牠先看哪邊。', 'Birds know before we do. Go and watch three egrets. Stand still and see which way each one looks first.')],
    steps: [
      { id: 'watch', watch: (C, got) => { let id = null, d0 = 11.5; (C.critters?.birds || []).forEach((b, i) => { if (!b.at || b.to || got.includes('b' + i)) return; const d = Math.hypot(b.pos.x - C.P.pos.x, b.pos.z - C.P.pos.z); if (d < d0) { d0 = d; id = 'b' + i; } }); return id; }, n: 3, sec: 3.4, verb: T('別動，看著牠', 'Hold still and watch'), zh: '慢慢靠近，站定看三隻白鷺', en: 'Approach slowly and stand still to watch three egrets', hint: C => null },
      { id: 'tell', to: 'hakan', zh: '告訴哈坎白鷺先看哪裡', en: 'Tell Hakan where the egrets looked', ask: T('牠們都先看水裡', 'They looked at the water first'), lines: [T('看魚。看完魚才看你。那就是說，你沒有魚重要。', 'At the fish. You came second. So you matter less than a fish.'), T('在這片沼澤，這是好事。', 'In this marsh, that is a good thing.')] }],
    flag: 'flag_f016_egret_signs_learned', reward: { col: 400 }, end: T('白鷺沒有飛走，只是把另一隻腳也放下來。', 'The egret did not fly. It only put its other foot down.'),
  },
  {
    id: 'dew-herbs', from: 'sia', when: c => c.save.step >= 2, zh: '止血草趁露水', en: 'Bloodwort Before the Dew Dries',
    about: T('被鱷魚咬過的傷口會流血不止。希婭的止血膏快用完了，要五株帶露水的止血草。', 'A crocodile bite bleeds and keeps bleeding. Sia is nearly out of salve and needs five stalks of bloodwort with the dew still on them.'),
    ask: [T('紅花，窄葉，長在根旁邊。五株就夠。別拔根，明年還要。', 'Red flowers, narrow leaves, close to the roots. Five will do. Leave the root in. We need them next year too.')],
    steps: [
      { id: 'pick', zh: '採五株止血草', en: 'Pick five stalks of bloodwort', verb: T('採止血草', 'Pick the bloodwort'), sec: 1.3, do: 'KneelInspect', snd: 'flap', at: [{ x: 52.6, z: .8, prop: 'bloodwort' }, { x: 45.5, z: 7.2, prop: 'bloodwort' }, { x: 64.8, z: -9.4, prop: 'bloodwort' }, { x: 73.6, z: -16.2, prop: 'bloodwort', foes: { kind: 'frog', n: 3, r: 7 }, warn: T('草叢裡蹲著蛙兵！', 'Frogs are crouching in the grass!') }, { x: 36.4, z: -4.6, prop: 'bloodwort' }] },
      { id: 'bring', to: 'sia', zh: '把止血草交給希婭', en: 'Bring the bloodwort to Sia', ask: T('五株，根都留著', 'Five, and the roots are still in'), lines: [T('露水也還在。這批膏會很好。你多帶兩盒走。', 'And the dew is still on. This will be a good batch. Take two extra tins.')] }],
    flag: 'flag_f016_bloodwort_stocked', reward: { col: 600, perk: ['salve', 5] }, gain: T('止血膏最多帶五盒', 'you can carry five tins of salve'), end: T('留在土裡的根，隔天早上又冒出兩片葉子。', 'By morning the roots left in the ground had put up two new leaves.'),
  },
  {
    id: 'leaky-still', from: 'baru', when: c => c.save.step >= 1, zh: '爐子漏氣', en: 'The Leaking Still',
    about: T('第三口銅鍋的接縫漏氣，巴魯用布塞了三天。要樹脂才封得住，趁熱敲才敲得緊。', 'The third copper still leaks at the seam. Baru has had a rag in it for three days. It needs resin to seal and a hot hammer to close.'),
    ask: [T('聽到沒有？嘶──那是水在跑。去刮三塊樹脂回來，要老樹的，新樹的太軟。', 'Hear that? Hsss. That is water getting away. Scrape me three lumps of resin. Old trees. The young ones run too soft.')],
    steps: [
      { id: 'resin', zh: '從老樹上刮三塊樹脂', en: 'Scrape three lumps of resin from old trees', verb: T('刮下樹脂', 'Scrape off the resin'), sec: 1.8, do: 'BrowseNoticeBoard', snd: 'wood', r: 2.4, at: () => RESIN },
      { id: 'forge', to: 'baru', zh: '趁熱幫巴魯封住接縫', en: 'Help Baru close the seam while it is hot', ask: T('樹脂拿來了', 'I have the resin'), verb: T('接過鎚子', 'Take the hammer'), lines: [T('好，夠老。我抹，你敲。火一亮就落鎚，慢了就硬了。', 'Good and old. I spread, you strike. When it glows, hit it. Wait and it sets.')], riddle: { type: 'bar', rounds: 4, speed: .52, zone: .12, title: T('封住銅鍋的接縫', 'Close the Seam'), lead: T('接縫亮起來的時候落鎚，四下敲緊。', 'Strike when the seam glows. Four good blows will close it.'), win: T('嘶聲停了。冷凝管開始一滴一滴往下掉。', 'The hiss stops. The condenser begins to drip.') } }],
    flag: 'flag_f016_third_still_sealed', reward: { col: 700, items: [['steel', 1]] }, end: T('第三口鍋現在最安靜。巴魯反而常常去聽它。', 'The third still is the quiet one now. Baru goes over to listen to it anyway.'),
  },
  {
    id: 'salt-chest', from: 'oren', when: c => c.done('false-spring') || c.save.step >= 2, zh: '鎖著的鹽箱', en: 'The Locked Salt Chest',
    about: T('前一任鹽商留下一口打不開的箱子，三個轉輪，每一輪的數字都不一樣。奧倫說，那個人只會用鎮上數得到的東西當密碼。', 'The last salt merchant left a chest nobody can open. Three wheels, no digit used twice. Oren says that merchant only ever used things you could count around town.'),
    ask: [T('我老師的箱子。鎖上那天她說：「在鎮上住久了就會開。」我把帳本翻爛了也沒算出來。', 'My teacher\'s chest. The day she locked it she said, "Live here long enough and you will open it." I have worn the ledger thin and I am no closer.'), T('她常找佩塔、盧卡和哈坎聊天。你去問問看，她最喜歡數什麼。', 'She used to sit and talk with Petta, Luka and Hakan. Ask them what she liked to count.')],
    steps: [
      { id: 'petta', to: 'petta', zh: '問佩塔：她喜歡數什麼', en: 'Ask Petta what she liked to count', ask: T('奧倫的老師喜歡數什麼？', 'What did Oren\'s teacher like to count?'), lines: [T('鑼聲。她說第一件事是知道什麼時候輪到外人喝水。第一輪一定是那個。', 'Gong strokes. She said the first thing to learn is when outsiders may drink. That will be the first wheel.')] },
      { id: 'luka', to: 'luka', zh: '問盧卡：她喜歡數什麼', en: 'Ask Luka what she liked to count', ask: T('奧倫的老師喜歡數什麼？', 'What did Oren\'s teacher like to count?'), lines: [T('競舟的船！每場一起出發幾艘，她在岸上數得比我還大聲。那是第二輪吧。', 'Regatta boats! How many go off the line together. She counted louder than I did. The second wheel, I would say.')] },
      { id: 'hakan', to: 'hakan', zh: '問哈坎：她喜歡數什麼', en: 'Ask Hakan what she liked to count', ask: T('奧倫的老師喜歡數什麼？', 'What did Oren\'s teacher like to count?'), lines: [T('我那尾魚。掛在秤魚板最上面的，她每天來唸一次幾公斤，零頭不算。最後一輪。', 'My fish. The one at the top of the board. She came by every day to read out the kilos, never the odd bit. The last wheel.')] },
      { id: 'open', zh: '打開鹽屋旁的鹽箱', en: 'Open the chest beside the salt house', verb: T('轉動鎖輪', 'Turn the wheels'), at: [{ x: -17.6, z: 107.2, zh: '鹽箱', en: 'The salt chest' }], riddle: { type: 'cows', n: 3, code: '349', title: T('鎖著的鹽箱', 'The Locked Salt Chest'), lead: T('三個轉輪，數字都不一樣。想好了再扳；扳不開也會告訴你對了幾個。', 'Three wheels, no digit twice. Think, then pull. Even a wrong try tells you how many are right.'), win: T('鎖舌退開。箱子裡只有一把舊秤和一張字條。', 'The bolt slides back. Inside there is only an old scale and a note.') } },
      { id: 'tell', to: 'oren', zh: '把字條拿給奧倫', en: 'Take the note to Oren', ask: T('箱子打開了', 'The chest is open'), lines: [T('「你終於肯出門跟人說話了。」……她連這個都算好了。', '"So you finally went out and talked to people." ...She even counted on that.'), T('秤我留著。錢你拿，照她的秤，沒有少。', 'I will keep the scale. The money is yours. By her weights, nothing short.')] }],
    flag: 'flag_f016_salt_teacher_note_found', reward: { col: 1000, items: [['sand', 1]] }, end: T('奧倫開始在傍晚收攤，去長屋坐一會兒。', 'Oren has begun closing the stall at dusk to sit in the longhouse for a while.'),
  },
  {
    id: 'road-clear', from: 'board', when: c => c.save.step >= 1, zh: '倒木清路單', en: 'Clearing the Log Roads',
    about: T('水務處張貼：倒木路上野怪太多，取水的人不敢出門。清出六隻的路就付錢。', 'Posted by the water office: too many beasts on the log roads, and the water carriers will not go out. Paid for six.'),
    ask: [T('「倒木路清路單。鱷魚、蛙兵、鱷魚侍衛都算，六隻為一單。回來找塔莉亞蓋章。」', '"Log road clearance. Crocodiles, frog soldiers and crocodile guards all count. Six to a slip. See Talia for the stamp."')],
    steps: [{ id: 'clear', kill: ['croc', 'frog', 'guard'], n: 6, zh: '在野外打倒六隻野怪', en: 'Defeat six beasts in the wild' }, { id: 'stamp', to: 'talia', zh: '找塔莉亞蓋章', en: 'Have Talia stamp the slip', ask: T('清路單做完了', 'The slip is done'), lines: [T('六隻，我記上了。今天有兩個人肯往北走，那是你的功勞。', 'Six. Entered. Two people were willing to walk north today. That is your doing.')] }],
    flag: 'flag_f016_log_roads_cleared', reward: { col: 800, items: [['leather', 1]] }, end: T('委託板上換了新的一張，底下畫著一雙腳印。', 'A fresh slip has gone up. Someone has drawn a pair of footprints at the bottom.'),
  },
  {
    id: 'snaggletooth', from: 'board', when: c => c.save.step >= 2, zh: '懸賞：老斷牙', en: 'Bounty: Old Snaggletooth',
    about: T('東邊長岬上有一隻缺了半排牙的老鱷，咬沉過兩艘獨木舟。盧卡和佩塔湊了一筆賞金。', 'An old crocodile with half its teeth gone keeps the long eastern spit. It has sunk two canoes. Luka and Petta have pooled a bounty.'),
    ask: [T('「老斷牙。左邊的牙全斷了，所以牠一定往右咬。在東邊長岬。賞金合出：盧卡、佩塔。」', '"Old Snaggletooth. No teeth left on the left side, so it always bites right. Long spit, east. Bounty paid by Luka and Petta."')],
    steps: [{ id: 'hunt', zh: '到東邊長岬打倒老斷牙', en: 'Bring down Old Snaggletooth on the eastern spit', elite: { kind: 'croc', x: 71.5, z: -15.5, tag: T('老斷牙', 'Old Snaggletooth'), leash: 26, look: 4, def: { hp: 4600, lv: 31, size: 1.22 } } }, { id: 'claim', to: 'luka', zh: '找盧卡領賞', en: 'Collect the bounty from Luka', ask: T('老斷牙不會再咬船了', 'Snaggletooth is done biting boats'), lines: [T('真的？我爸那艘就是牠咬的。……我得去跟佩塔說。', 'Truly? It took my father\'s boat. ...I have to go and tell Petta.')] }],
    flag: 'flag_f016_snaggletooth_slain', reward: { col: 1500, items: [['leather', 2], ['steel', 1]] }, end: T('碼頭多了一塊木板，刻著兩艘船的名字。', 'There is a new plank at the landing with two boats\' names on it.'),
  },
  {
    id: 'lost-surveyors', from: 'talia', when: c => c.save.step >= 4, zh: '失蹤的測繪隊', en: 'The Missing Survey Party',
    about: T('四個人的測繪隊進了迷根林，只有繩子回來。塔莉亞想把他們的名牌帶回來給家人。', 'A survey party of four went into the Rootmaze. Only the rope came back. Talia wants their name tags brought home to the families.'),
    ask: [T('四個人，帶著尺和繩子進去。繩子自己漂回來了，頭是咬斷的。', 'Four of them, with rules and rope. The rope floated back by itself. The end was bitten through.'), T('你進去找王的時候，如果看到他們的行李，把名牌拿回來。人不用找了。', 'When you go in after the king, if you come on their packs, bring back the tags. You need not look for the people.')],
    steps: [
      { id: 'tags', seek: 24, zh: '在迷根林的死路找回四塊名牌', en: 'Recover four name tags from the dead ends of the Rootmaze', verb: T('取下名牌', 'Take the tag'), sec: 1.8, do: 'KneelInspect', at: () => LOST.map((c, i) => ({ x: c.x + Math.cos(i * 2 + 1) * .95, z: c.z + Math.sin(i * 2 + 1) * .95, prop: 'nametag', ry: i * 1.7, ...TAGS[i] })), fx: (C, p) => C.reveal?.(p.x, p.z, 26) },
      { id: 'home', to: 'talia', zh: '把名牌交給塔莉亞', en: 'Give the tags to Talia', ask: T('四塊名牌都在', 'All four tags are here'), lines: [T('……謝謝。我來敲門就好，這種事不該由旅人去說。', '...Thank you. I will knock on the doors. A traveller should not have to say it.'), T('他們的圖你留著。畫到一半，可是畫過的地方都是對的。', 'Keep their chart. It is only half drawn. But every part they drew is right.')] }],
    flag: 'flag_f016_surveyor_tags_returned', reward: { col: 1200, items: [['root', 1]] }, gain: T('測繪隊畫過的地方會補進迷根林地圖', 'the parts they surveyed appear on your Rootmaze chart'), end: T('那天傍晚的鑼多敲了四聲。沒有人排隊。', 'At dusk the gong sounded four more times. Nobody queued.'),
  },
];
const TAGS = [
  { zh: '名牌：柯瑞', en: 'Tag: Corin', say: T('背面用小字寫著：「第三個岔口，往有風的那邊。」', 'On the back, in small letters: "Third fork, take the side with the wind."') }, { zh: '名牌：米菈', en: 'Tag: Mira', say: T('尺折成兩截。她把最後一個數字量完才放手。', 'The rule is snapped in two. She finished the last figure before she let go.') },
  { zh: '名牌：歐奇', en: 'Tag: Oki', say: T('行囊裡還有半塊餅，包得很整齊，留給第二天。', 'Half a flatbread is still in the pack, wrapped neatly for the next day.') }, { zh: '名牌：賽倫', en: 'Tag: Seren', say: T('圖紙翻過來寫著四個人的名字，最後一個寫到一半。', 'The chart is turned over. Four names are written there. The last is half finished.') },
];
const RESIN = [{ ...bark(-9.4, 47.6, 1.42, 2.2, 1.56), prop: 'resin', zh: '取水口的老樹', en: 'The old tree at the intake' }, { ...bark(-5.48, 19.48, 1.21, .45, 1.51), prop: 'resin', zh: '島中央的老樹', en: 'The old tree mid-isle' }, { ...bark(14.07, 21.49, 1.81, -.64, 1.53), prop: 'resin', zh: '倒木路旁的老樹', en: 'The old tree by the log road' }];

/** 一直擺在場上的東西，以及任務做到某一步之後留下的痕跡 */
const CHEST = { x: -17.6, z: 107.2, ry: 2.3 }, KNOTS = [[33.1, 9.6, 1.2], [22.6, 23.6, 2.6], [-4.4, 22.8, .4], [49, -5.5, .9], [31, -1.5, 3.1], [13.5, 13, 5]];
const pin = x => ({ x: BOARD.x + x * Math.cos(BOARD.ry) + .06 * Math.sin(BOARD.ry), y: 2.4, z: BOARD.z - x * Math.sin(BOARD.ry) + .06 * Math.cos(BOARD.ry), ry: BOARD.ry, prop: 'notice' });
const traces = c => [
  ...KNOTS.map(([x, z, ry]) => ({ x, z, ry, prop: 'rootknot' })), { ...CHEST, prop: 'saltchest' }, { ...BOARD, prop: 'bounty' },
  ...(c.b('last-barrel') === 'c' && c.did('last-barrel', 'mend') ? [{ x: 25.4, z: 100.2, ry: -1.9, prop: 'dewframe' }, { x: 24.4, z: 97.4, ry: -1.75, prop: 'dewframe' }] : []), ...(c.b('last-barrel') === 'b' && c.did('last-barrel', 'mend') ? [pin(.3)] : []),
  ...(c.b('false-spring') === 'a' && c.did('false-spring', 'settle') ? [{ x: -50.4, z: -2.2, prop: 'warnpost' }, { x: -41.6, z: 3.4, prop: 'warnpost' }] : []), ...(c.b('false-spring') === 'b' && c.did('false-spring', 'settle') ? [pin(.62)] : []),
];

/** 有碰撞的固定物 */
const solids = [{ ...BOARD, hx: .95, hz: .12, top: 3 }, { ...CHEST, hx: .5, hz: .32, top: .8 }];

export const SIDE = { floor: 16, quests, posts, items, places, traces, solids };
