// 屋裡每件東西看得到什麼、做得了什麼，還有會跟著進度換的擺設。支線的話題另外接上來，見 plot-plan.js。
import { arms } from './arms-plan.js';
import { blankLife, dyeHues } from './life-plan.js';
import { joined, runner } from './plot-plan.js';
import { rooms } from './rooms-plan.js';

const say = (...lines) => ({ start: { lines } }),
  ask = (lines, ...choices) => ({ start: { lines, choices: [...choices, { text: ['先這樣。', 'That’s all for now.'] }] } }),
  act = (zh, en, ...deeds) => ({ text: [zh, en], do: deeds });
const order = ['metal', 'water', 'wood', 'fire', 'earth'],
  realm = { metal: ['鳴鉚嶺', 'Rivet Ridge'], water: ['鏡堤', 'Mirror Levee'], wood: ['軸木林', 'the Axle Woods'], fire: ['鳴汽谷', 'Steam Canyon'], earth: ['階硯臺', 'Stair-Ink Terrace'] };
const foes = {
  wood: ['朽林武尊・蒼骨：先斷三處樹瘤，牠就補不了血。', 'Canggu: sever the three burls first and it can’t heal.'],
  fire: ['熾骸骨翼・凱爾薩斯：關上總減壓閥，牠才會俯衝下來。', 'Kael’thas: close the main relief valve to bring it down.'],
  earth: ['縛岩重刑官・塔爾貢：背上的楔子一響，立刻離開牠腳邊。', 'Targon: when the wedges in its back ring, get clear of its feet.'],
  metal: ['鎏金重鎧龍・庚鈞：先撞開巨閘，再繞著台地外緣打。', 'Geng Jun: ram the gate open, then fight along the terrace rim.'],
  water: ['潮汐裁決者・塞壬提斯：跑弧線，用粗冰絆倒牠。', 'Serentis: run in arcs and trip it on rough ice.'],
};
const joinList = (ids, i) => ids.map((k) => realm[k][i]).join(['、', ', '][i]);
// 等時辰的長椅。
const wait = ask([['不回血，也不修裝備，只是坐著等天色變。', 'It won’t heal you or mend your gear. You just sit and let the light change.']], act('等到清晨。', 'Wait for morning.', 'side:hour:0'), act('等到正午。', 'Wait for noon.', 'side:hour:noon'), act('等到日暮。', 'Wait for dusk.', 'side:hour:1'), act('等到夜裡。', 'Wait for night.', 'side:hour:2'));
const scripts = {
  'hq-sand': (c) => {
    const lit = order.filter((k) => c.lit.includes(k));
    return say(
      lit.length === 5 ? ['五境的銅燈全亮了。塔的模型底下插著一面小旗。', 'All five brass lamps are lit. A small flag stands at the foot of the model tower.'] : lit.length ? [`${joinList(lit, 0)}的銅燈亮著，還有 ${5 - lit.length} 盞是暗的。`, `The lamps for ${joinList(lit, 1)} are lit. ${5 - lit.length} still dark.`] : ['五塊小小的地形圍著城，五盞銅燈都是暗的。', 'Five small landscapes ring the city. All five brass lamps are dark.'],
      ['塔的位置在東偏北，隔著一整片用藍玻璃鋪成的湖。', 'The tower stands east by north, across a lake laid in blue glass.'],
    );
  },
  'hq-foes': (c) => say(['圖板上貼滿了素描，每一張旁邊都有人用不同的筆跡補註。', 'The board is covered in sketches, each annotated in several hands.'], ...order.filter((k) => !c.lit.includes(k)).slice(0, 3).map((k) => foes[k]), ...(c.lit.length === 5 ? [['五境的都劃掉了。剩下圓廳那一張，只畫了一顆蛋。', 'All five realms are crossed off. The one for the Crown Hall shows only an egg.']] : [])),
  'hq-roster': (c) =>
    say(
      joined(c.side) ? ['主坦：瓦爾。底下補了一行「銀梭留守，四名」。', 'Main tank: Val. A line below adds “Silver Shuttle, four”.'] : ['主坦：巴頓，代理。瓦爾那一格是空的。', 'Main tank: Barton, acting. The space beside Val’s name is blank.'],
      c.side.choice === 'exposed' ? ['通緝榜上蓋著紅印：斷梭客三名，拒捕轉橘，五門永不放行。', 'The wanted list is stamped in red: three Shuttlebreakers, turned orange resisting arrest, barred from all five gates.'] : c.side.choice === 'redeemed' ? ['通緝榜上的三個橘名已經劃掉了。告發的人那一欄寫著「不留名」。', 'Three orange names on the wanted list are crossed out. Under “reported by” it says “no name given”.'] : ['通緝榜是空的。安全區裡，沒有人的游標是橘色的。', 'The wanted list is empty. Nobody inside the safe zone has an orange cursor.'],
    ),
  'hq-evidence': (c) => say(c.side.choice === 'exposed' || c.side.choice === 'redeemed' ? ['假潮汐表、左彎的偽戳、半瓶松煙墨，都貼上了標籤。', 'Forged tide tables, the left-curving stamp and half a bottle of pine-soot ink, all labelled.'] : c.side.clues.length ? [`桌上擺著你查到的東西，一共 ${c.side.clues.length} 樣。`, `What you have found lies on the table. ${c.side.clues.length} so far.`] : ['桌面擦得很乾淨，只有一疊空白的標籤。', 'The table is wiped clean. There is only a stack of blank labels.']),
  'inn-ledger': (c) => say(c.side.prosper ? ['回復結晶那一欄的紅圈都劃掉了：2,800、2,800、2,800。', 'The red circles in the crystal column are all struck out: 2,800, 2,800, 2,800.'] : ['回復結晶那一欄畫滿紅圈，最近一筆是 7,000 柯爾。', 'The crystal column is full of red circles. The latest entry reads 7,000 Col.'], ['每一筆的買賣雙方都寫得清清楚楚，字很好看。', 'Buyer and seller are written out clearly on every line, in a handsome hand.']),
  'inn-keys': (c) =>
    c.cleared
      ? ask([['二樓朝塔的那一把鑰匙，底下繫著你的名牌。', 'The key to the tower room has your name tag on it.']], act('上樓。', 'Go upstairs.', 'room:go:loft'))
      : ask([['二樓的望塔客房一晚兩千二，睡醒以後武器全部整修好。樓下的通鋪九百，修三成。', 'The tower-view room is 2,200 a night, and your weapons are fully repaired by morning. A bunk downstairs is 900 and restores thirty percent.'], ['睡飽的人練起劍來也專心。接下來十五分鐘，經驗多一成五。', 'A rested swordsman learns faster. Experience is up fifteen percent for the next fifteen minutes.']], act('住望塔客房，2,200 柯爾。', 'Take the tower room. 2,200 Col.', 'room:rent:loft'), act('睡通鋪，900 柯爾。', 'Take a bunk. 900 Col.', 'room:rent:bunk')),
  'inn-up': (c) => (c.key ? ask([['樓梯扶手被摸得發亮。', 'The banister is worn to a shine.']], act('上樓。', 'Go upstairs.', 'room:go:loft')) : say(['樓上是客房。先到櫃檯拿鑰匙。', 'The guest rooms are upstairs. Get a key at the counter first.'])),
  'inn-hearth': () => say(['柴火燒得很穩。長桌上有人刻了一行小字：「活著回來的，請坐這裡。」', 'The fire burns steadily. Someone has carved a line into the long table: “If you came back alive, sit here.”']),
  'loft-bed': (c) => ask([['被子曬過，有木屑和太陽的味道。', 'The blanket has been aired. It smells of wood shavings and sun.']], act('躺下，睡到早上六點。', 'Lie down and sleep until six.', 'room:sleep:loft')),
  'loft-store': () => ask([['一只上了銅鎖的鐵箱，鑰匙在你手上。', 'An iron chest with a brass lock. You hold the key.']], act('打開來看看。', 'Open it.', 'room:pack')),
  'loft-window': (c) => say(c.lit.length === 5 ? ['湖對岸，孤塔的五枚刻紋全亮著，倒影一直鋪到水門。', 'Across the lake all five marks on the tower are lit. Their reflection reaches the Water Gate.'] : [`湖對岸的孤塔上，亮著 ${c.lit.length} 枚刻紋。`, `Across the lake, ${c.lit.length} of the tower’s marks ${c.lit.length === 1 ? 'is' : 'are'} lit.`], ['窗下就是廣場，榛婆的棚布從這裡看只有一片葉子大。', 'The plaza lies right below. From up here Granny Hazel’s awning is the size of a leaf.']),
  'loft-mirror': () => say(['鏡子裡的人比上樓以前鬆了一口氣。', 'The person in the mirror looks a little less tense than on the way up.']),
  'forge-blaze': (c) => say(c.lit.includes('fire') ? ['爐膛裡一片白亮，熱氣把磚牆烤得發燙。', 'The furnace burns white, and the brick wall is hot to the touch.'] : ['爐膛裡只剩暗紅的餘火。鳴汽谷的地熱還沒通過來。', 'Only a dull red glow is left inside. The heat from Steam Canyon hasn’t come through yet.']),
  'forge-anvil': () => ask([['鐵砧中央被敲得微微凹下去。旁邊有一塊練習用的鋼坯。', 'The centre of the anvil is hammered slightly hollow. A practice billet lies beside it.']], act('試著打一塊。', 'Try your hand at it.', 'room:play:smithing')),
  'forge-rack': (c) => ask([['牆上掛著四個位置，下面各釘一塊銅牌。', 'Four places on the wall, each with a brass plate below.'], ...Object.values(arms).map((a) => [`${a.name[0]}：${a.needs.every((k) => c.lit.includes(k) || (k === 'spire' && c.lit.length === 5)) ? '可以打造了' : '還打不了'}`, `${a.name[1]}: ${a.needs.every((k) => c.lit.includes(k) || (k === 'spire' && c.lit.length === 5)) ? 'can be forged' : 'not yet available'}`])], act('打造、強化、修理武器。', 'Forge, enhance or repair a weapon.', 'bench')),
  'herb-clinic': () => say(['每一頁的邊緣都沾著一點藥草的顏色。別人的傷，不該隨便翻。', 'Every page has a trace of herb stain at the edge. Other people’s wounds are not for idle reading.']),
  'herb-still': () => ask([['銅壺還溫著，旁邊擺好了三瓶基底。', 'The copper pot is still warm, with three bottles of base set out beside it.']], act('練習調一瓶。', 'Practise a brew.', 'room:play:alchemy')),
  'herb-crystals': (c) => say(['藍的是轉移，粉的是回復，綠的是解毒。每一格底下都寫著一個名字，是帶走它的人。', 'Blue for teleport, pink for healing, green for antidotes. Under each slot is a name: whoever took it.'], ...(c.lit.length >= 3 ? [['鹽晶罐裝得很滿。露娜說，會用到的人越來越多了。', 'The salt jars are full. Luna says more and more people will need them.']] : [])),
  'chapel-altar': (c) => ask(c.side.handed ? [[c.side.truth === 'revealed' ? '六支蠟燭排在石台上。第七支在下一級的陰影裡，稍微退了半步。' : '七支蠟燭並排亮著。', c.side.truth === 'revealed' ? 'Six candles stand on the altar. The seventh is one step down in the shadow, set back a little.' : 'Seven candles burn side by side.'], ['石碑上七個名字，都擦得很乾淨。', 'The seven names on the stone have been polished clean.']] : [['石碑上刻著七個名字。石台上有七個空的燭座。', 'Seven names are carved on the stone. Seven empty candle holders stand on the altar.']], act('默哀，讓身上的異常平復。', 'Stand in silence until your ailments pass.', 'room:pray')),
  'depot-sheets': () => say(['麻繩上夾著一排潮汐表，墨跡一滴一滴往下淌。', 'A row of tide tables hangs from the hemp line, ink running down in slow drops.']),
  'depot-seal': (c) => say(c.side.depot.includes('seal') ? ['桌上只剩墨瓶留下的一圈印子。', 'Only the ring left by the ink bottle remains on the table.'] : ['一枚鳥羽形的銅戳，壓在一疊還沒裁的紙上。', 'A feather-shaped brass stamp sits on a stack of uncut paper.']),
  'depot-page': (c) => say(c.side.depot.includes('page') ? ['地板還是濕的，沒有別的東西了。', 'The floor is still damp. There is nothing else here.'] : ['潮濕的木板上黏著半張紙。', 'Half a sheet of paper is stuck to the damp boards.']),
  'cabin-bed': () => ask([['自己的床。被子上沒有別人的味道。', 'Your own bed. The blanket smells of nobody else.']], act('躺下，睡到早上六點。', 'Lie down and sleep until six.', 'room:sleep:cabin')),
  'cabin-store': () => ask([['一只上了銅鎖的鐵箱。', 'An iron chest with a brass lock.']], act('打開來看看。', 'Open it.', 'room:pack')),
  'cabin-trophies': (c) => say(c.lit.length ? [`長台上有五格，${joinList(order.filter((k) => c.lit.includes(k)), 0)}的那幾格已經放了東西。`, `The shelf has five places. Those for ${joinList(order.filter((k) => c.lit.includes(k)), 1)} are filled.`] : ['長台上有五格，都是空的。', 'The shelf has five places, all empty.']),
  'cabin-cook': () => ask([['灶台不大，火倒是很好控制。', 'The stove is small, but the fire is easy to handle.']], act('做一份乾糧。', 'Cook a ration.', 'room:play:cooking')),
  'cabin-tea': () => say(['兩只杯子，一壺還溫著的茶。', 'Two cups and a pot of tea, still warm.']),
  'cabin-nest': () => say(['窩裡鋪了舊毛巾。現在還是空的。', 'The nest is lined with an old towel. It’s still empty.']),
  'cabin-photos': () => say(['軟木板還是空的。', 'The corkboard is still bare.']),
  'cabin-echo': (c) => say(c.side.morning ? ['《五梭共鳴銅匣》放在窗台正中間。打開來，是那個早上的五個音。', 'The Five-Reed Box sits in the middle of the sill. Open it, and it plays the five notes of that morning.'] : ['窗台上空出了一塊地方。', 'There is an empty space on the sill.']),
  mailbox: () => say(['銅綠色的郵筒，投信口被磨得發亮。現在沒有你的信。', 'A verdigris mailbox, its slot worn bright. There is nothing for you just now.']),
  paper: () => say(['紙坊的櫃檯後面晾著一整排棉紙。', 'Sheets of cotton paper hang drying behind the counter.']),
  watch: () => say(['幾十只鐘同時走著，沒有一只對得上另一只。', 'Dozens of clocks tick at once, and no two agree.']),
  wreck: () => say(['船身從中間斷開，斷口很齊。船頭的銀漆還看得出一枚梭子。', 'The hull is broken clean across the middle. A shuttle in silver paint still shows on the bow.']),
  pier: (c) => (c.hour === 2 ? say(['湖面黑得看不見浮標。白天或日暮再來。', 'The lake is too dark to see a float. Come back by day or at dusk.']) : ask([['水很清，看得見底下慢慢轉身的魚。', 'The water is clear enough to see fish turning slowly below.']], act('隨意下一竿。', 'Cast a line for fun.', 'room:play:fishing'))),
  'bench-plaza': () => wait,
  'bench-pier': () => wait,
  [runner.id]: () => say(['（巷口的人戴著兜帽，靠在貨棧的門邊。）……買紙的明天再來。', '(A hooded figure leans by the depot door.) …If it’s paper you want, come back tomorrow.']),
  doorsill: () => say(['兩扇門中間透出一絲冷風。', 'A thread of cold air comes through between the doors.']),
};
export const roomIds = Object.keys(scripts);
export const roomScript = (id, c) => (scripts[id] ?? (/^bench-/.test(id) ? () => wait : null))?.(c) ?? null;
// 每個記號都要有話說。
export const missing = () => Object.values(rooms).flatMap((r) => r.marks.map((m) => m.id)).filter((id) => !(id in scripts));

// ---- 跟著進度換的擺設 ----
const GOLD = 0xd9a457;
const candle = (b, q, x, y, z, lit) => {
  b.add('round', q.matte, 0xf4ecd8, x, y + 0.09, z, 0.035, 0.18, 0.035);
  if (lit) b.add('ball', q.flame, 0xffc27a, x, y + 0.22, z, 0.022, 0.05, 0.022);
};
export const roomExtras = {
  hq: {
    key: (c) => [c.lit, c.side.choice, c.side.clues.length, c.side.avenged],
    build({ b, q, stars, state: c }) {
      for (const [i, x, z, y] of stars) {
        const on = c.lit.includes(order[i]);
        b.add('round', q.metal, GOLD, x, y, z, 0.05, 0.05, 0.05);
        b.add('ball', on ? q.flame : q.matte, on ? 0xffc27a : 0x5a4a3a, x, y + 0.06, z, 0.045, 0.055, 0.045);
      }
      // 證物桌上的東西和通緝榜的紅印。
      for (let k = 0; k < c.side.clues.length; k++) b.b(q.matte, 0xf0e4c4, -6.4 + 0.18 * (k % 2), 0.82, 1.2 + k * 0.32, 0.22, 0.012, 0.28, k * 0.4);
      if (joined(c.side)) {
        b.b(q.metal, GOLD, -6.55, 0.86, 2.5, 0.06, 0.1, 0.06);
        b.b(q.matte, 0xb02a20, 4.9, 1.6, -5.76, 0.5, 0.2, 0.01, 0, 0, 0.2);
      }
    },
  },
  chapel: {
    key: (c) => [c.side.handed, c.side.truth],
    build({ b, q, state: c }) {
      const apart = c.side.truth === 'revealed';
      for (let k = 0; k < 7; k++) {
        const last = k === 6 && apart,
          x = -1.2 + k * 0.4;
        b.add('round', q.metal, GOLD, last ? 1.9 : x, last ? 0.03 : 1, last ? -4.45 : -5.12, 0.07, 0.03, 0.07);
        candle(b, q, last ? 1.9 : x, last ? 0.04 : 1.01, last ? -4.45 : -5.12, c.side.handed);
      }
      for (let k = 0; k < 7; k++) b.b(q.matte, 0x5a5552, 0, 2.45 - k * 0.24, -6.44, 0.9 - 0.1 * (k % 3), 0.05, 0.012);
      if (c.side.handed) for (let k = 0; k < 6; k++) b.add('ball', q.metal, 0xc9d3da, -0.9 + k * 0.36, 1.02, -4.78, 0.05, 0.015, 0.03);
    },
  },
  depot: {
    key: (c) => [c.side.depot],
    build({ b, q, state: c }) {
      if (!c.side.depot.includes('seal')) {
        b.b(q.matte, 0xefe3c2, 2.6, 0.82, -2.1, 0.4, 0.05, 0.5, 0.1);
        b.add('round', q.metal, GOLD, 2.6, 0.89, -2.05, 0.05, 0.1, 0.05);
        b.add('round', q.matte, 0x18141a, 3.05, 0.88, -2.2, 0.06, 0.16, 0.06);
      }
      if (!c.side.depot.includes('page')) b.b(q.matte, 0xe5d6ae, 1, 0.012, 1.2, 0.3, 0.008, 0.22, 0.5);
    },
  },
  cabin: {
    key: (c) => [c.life?.player_house, c.life?.city_minigames, c.life?.found, c.side.morning, c.prints?.version],
    build({ b, q, state: c, root, tools: { T } }) {
      const { player_house: h, city_minigames: g, found } = c.life ?? blankLife(),
        hue = { metal: 0xe0b04a, water: 0x6fb4d6, wood: 0x7aa860, fire: 0xd9603a, earth: 0xb58a5a };
      h.trophies_placed.forEach((k) => {
        const i = order.indexOf(k),
          x = 0.78 + i * 0.66,
          y = 1.01,
          z = -3.15;
        // 風車、暖罩油燈、疊石磬、小礦車和天氣瓶。
        if (k === 'wood') {
          b.add('cone', q.wood, 0x8a6238, x, y + 0.12, z, 0.07, 0.24, 0.07);
          for (let n = 0; n < 4; n++) b.b(q.wood, 0xc09a63, x + 0.07 * Math.cos((n * Math.PI) / 2 + 0.4), y + 0.22 + 0.07 * Math.sin((n * Math.PI) / 2 + 0.4), z + 0.07, 0.14, 0.035, 0.008, 0, 0, (n * Math.PI) / 2 + 0.4);
        } else if (k === 'fire') (b.add('round', q.metal, GOLD, x, y + 0.03, z, 0.07, 0.06, 0.07), b.add('ball', q.flame, 0xffc27a, x, y + 0.15, z, 0.075, 0.095, 0.075));
        else if (k === 'earth') for (let n = 0; n < 3; n++) b.b(q.matte, [0x9a7550, 0xb58a5a, 0x82603f][n], x, y + 0.03 + n * 0.055, z, 0.2 - n * 0.05, 0.045, 0.14 - n * 0.03, n * 0.5);
        else if (k === 'metal') (b.b(q.metal, 0x5a5f66, x, y + 0.012, z, 0.5, 0.012, 0.08), b.b(q.metal, hue.metal, x - 0.1, y + 0.08, z, 0.16, 0.08, 0.1), b.add('ball', q.metal, GOLD, x + 0.22, y + 0.06, z, 0.035, 0.05, 0.035));
        else (b.add('round', q.metal, GOLD, x, y + 0.015, z, 0.06, 0.03, 0.06), b.add('ball', q.metal, hue.water, x, y + 0.13, z, 0.06, 0.11, 0.06));
      });
      // 小窩裡睡著的那一隻只看得到一團毛，牆上掛著拓印和全景卷。
      const fur = { pigeon: 0xe8e8ea, squirrel: 0xa5552c, shiba: 0xd39a55, cat: 0x7c6a58 }[h.resident_pet];
      if (fur) (b.add('ball', q.matte, fur, 3.4, 0.2, 2.7, 0.2, 0.12, 0.17), b.add('ball', q.matte, fur, 3.25, 0.26, 2.6, 0.09, 0.085, 0.09));
      if (found.includes('scroll')) (b.b(q.matte, 0xefe3c2, 2.1, 1.75, 3.44, 1.5, 0.5, 0.02), order.forEach((k, i) => b.b(q.metal, hue[k], 1.54 + i * 0.28, 1.75, 3.42, 0.17, 0.17, 0.012, 0, 0, Math.PI / 4)));
      // 松鼠給的花種種在窗台上：一株開五種顏色。
      if (found.includes('odd-seed')) {
        b.b(q.matte, found.includes('pot') ? 0x8fa9b8 : 0xb0603a, -1.3, 0.95, -3.36, 0.2, 0.17, 0.18);
        order.forEach((k, i) => {
          const x = -1.38 + i * 0.04,
            y = 1.15 + 0.05 * (i % 3);
          b.b(q.matte, 0x5d7f45, x, (y + 1.03) / 2, -3.36, 0.012, y - 1.03, 0.012, 0, 0, (2 - i) * 0.12);
          b.add('ball', q.matte, hue[k], x - (2 - i) * 0.02, y, -3.36 + 0.03 * (i % 2), 0.042, 0.032, 0.042);
        });
      }
      if (found.includes('panorama')) (b.b(q.wood, 0x5e4933, 3.94, 2.1, 1.7, 0.03, 0.66, 1.5), b.b(q.matte, 0xbfd2d8, 3.92, 2.22, 1.7, 0.03, 0.34, 1.4), b.b(q.matte, 0xc98f6a, 3.92, 1.93, 1.7, 0.03, 0.22, 1.4));
      // 軟木板上的照片，兩排三張，釘得有點歪。影像不在這台電腦上的，只剩一張褪色的底紙。
      h.wall_photos.slice(0, 6).forEach((id, i) => {
        const y = 1.945 - 0.39 * Math.floor(i / 3),
          z = -1.6 + (1 - (i % 3)) * 0.44,
          tilt = [0.05, -0.04, 0.03, -0.05, 0.04, -0.02][i],
          sheet = c.prints?.get(id);
        b.b(q.matte, 0xf6f1e4, -3.824, y, z, 0.008, 0.35, 0.3, 0, tilt);
        b.add('ball', q.metal, 0xb03a2e, -3.812, y + 0.155, z, 0.012, 0.012, 0.012);
        if (!sheet) return b.b(q.matte, 0xb9ab94, -3.8195, y + 0.025, z, 0.006, 0.255, 0.255, 0, tilt);
        const map = new T.CanvasTexture(sheet);
        map.colorSpace = T.SRGBColorSpace;
        map.anisotropy = 4;
        const m = new T.Mesh(new T.PlaneGeometry(0.255, 0.255), new T.MeshStandardMaterial({ map, roughness: 0.7 }));
        m.position.set(-3.8185, y + 0.025, z);
        m.rotation.set(0, Math.PI / 2, 0);
        m.rotateZ(-tilt);
        m.userData.dispose = () => (map.dispose(), m.material.dispose(), m.geometry.dispose());
        root.add(m);
      });
      // 最後染成的顏色做了窗簾。
      const last = g.dye_recipes_unlocked.at(-1);
      if (last) for (const x of [-2.36, 0.56]) for (let n = 0; n < 4; n++) b.b(q.matte, dyeHues[last], x + n * 0.07 * (x < -1 ? 1 : -1), 1.8, -3.36 + 0.02 * (n % 2), 0.075, 1.95, 0.03);
      if (c.side.morning) (b.b(q.metal, GOLD, -0.6, 0.93, -3.36, 0.3, 0.16, 0.2), b.b(q.metal, 0x9c6f35, -0.6, 1.02, -3.36, 0.32, 0.03, 0.22));
    },
  },
  loft: {
    key: (c) => [c.side.morning],
    build({ b, q, state: c }) {
      if (c.side.morning) b.b(q.metal, GOLD, 0.6, 0.93, -3.36, 0.3, 0.16, 0.2);
    },
  },
  forge: {
    key: (c) => [c.owned],
    build({ b, q, state: c }) {
      // 打好的那幾把還會在架上留一把樣品。
      Object.keys(arms).forEach((k, i) => {
        if (!c.owned.includes(k)) return;
        const x = 1 + i * 1.2,
          long = { great: 1.5, halberd: 1.7 }[k] ?? 1.2;
        b.b(q.metal, 0xc6ced6, x, 0.7 + long / 2, -4.62, k === 'great' ? 0.13 : 0.055, long, 0.02);
        b.b(q.metal, GOLD, x, 0.7, -4.62, 0.26, 0.05, 0.05);
      });
    },
  },
};
// 名稱換成形狀。
for (const o of Object.values(roomExtras)) {
  const make = o.build;
  o.build = (kit) => make({ ...kit, b: { b: (...a) => kit.b.b(...a), beam: (...a) => kit.b.beam(...a), add: (shape, ...a) => kit.b.add(kit.tools[shape], ...a) } });
}
