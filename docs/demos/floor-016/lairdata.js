// 第 16 層找王要用的配置與文字：巡邏隊的編制、五處水潭的線索、營地與鐵閘。版面在 mazeplan.js，流程在 lair.js。
// ai_assisted: true，human_reviewed: false。
import { maze, DENS, PATROLS, CURTAINS, CAMP, CACHES } from './mazeplan.js';
import { ARENA } from './data.js';

const at = id => maze.room(id), POSTS = {
  p1: [{ zh: '前哨', en: 'Front Post' }, { zh: '三指', en: 'Threefinger' }], p2: [{ zh: '東哨', en: 'East Post' }, { zh: '缺齒', en: 'Gaptooth' }], p3: [{ zh: '西哨', en: 'West Post' }, { zh: '灰尾', en: 'Greytail' }],
  p4: [{ zh: '中哨', en: 'Middle Post' }, { zh: '啞喉', en: 'Hushthroat' }], p5: [{ zh: '北哨', en: 'North Post' }, { zh: '斷角', en: 'Brokehorn' }],
};
/** 每隊一名隊長帶兩名手下：[種類, 距離營火的位置]，第一個是隊長 */
const SQUADS = {
  p1: [['frog', 0, -3.6], ['frog', -4.4, 2.2], ['croc', 4.6, 2.4]], p2: [['guard', -3.4, -2], ['frog', 4, 2.6], ['frog', 1, 5]], p3: [['guard', 3.4, -2.4], ['croc', -4.6, 2.8], ['frog', -1, 5]],
  p4: [['frog', 3.2, 2], ['guard', -4.2, -2], ['frog', -2, 4.6]], p5: [['guard', -3, 2.6], ['guard', 4.4, -2.2], ['frog', 3.6, 3.8]],
};
/** 落單的：守在岔路口 */
const LONERS = [['croc', 'd'], ['frog', 'e'], ['croc', 'g'], ['croc', 'l'], ['frog', 'm'], ['croc', 'o'], ['frog', 'q']];

export const LAIR = {
  maze, line: -700, scout: 'guard', dens: DENS, curtains: CURTAINS, caches: CACHES, posts: PATROLS.map(p => ({ ...p, name: POSTS[p.id][0], captain: POSTS[p.id][1] })),
  squads: PATROLS.flatMap(p => SQUADS[p.id].map(([kind, x, z], i) => ({ kind, x: p.x + x, z: p.z + z, pack: p.id, captain: !i, leash: 17 }))),
  loners: [...LONERS.map(([kind, id]) => ({ kind, ...at(id), lone: true, leash: 14 })), ...DENS.map(d => ({ kind: 'croc', x: d.pool[0], z: d.pool[1], lone: true, leash: 13 }))],
  camp: { ...CAMP, spawn: [CAMP.x + .6, CAMP.z + 3.6, Math.PI], mouth: CAMP.z + 6.9, supply: [CAMP.x + 4, CAMP.z - 2], get board() { return CAMP.board; } },
  /** 鐵閘：從南邊走進來會進迷根林；從王沼往外走會回到水潭 */
  gate: { x: 0, half: 5.6, south: -164.3, north: -168.4, out: [0, -160.6, 0], side: [4.3, -161.4] }, arena: { x: ARENA.x, z: ARENA.z, r: ARENA.r, in: [0, -170.5, Math.PI] },
  /** 隊長的背旗插在哪 */
  flag(o, kind) { if (kind === 'frog') { o.position.set(0, .62, -.34); o.scale.setScalar(.8); } else o.position.set(0, 1.42, -.42); },
  /** 地圖上的水色 */
  chart: { wet: (x, z) => { for (const d of DENS) if (Math.hypot(x - d.pool[0], z - d.pool[1]) < 5.4) return [66, 122, 132]; return null; } },
  /** 潛錯水潭會被沖回這裡 */
  wash: { ...at('a'), yaw: Math.PI, kind: 'croc' }, step: 4,
  feats: [
    { name: { zh: '花', en: 'Flowers' }, yes: { zh: '開著蓮花', en: 'lotus in bloom' }, no: { zh: '沒有花', en: 'no flowers' }, clue: [{ zh: '符繩的結裡夾著一片乾掉的蓮瓣。王睡的那一潭，有花。', en: 'A dried lotus petal is knotted into the token cord. Flowers grow where the king sleeps.' }, { zh: '木符上刻著一朵花，花上劃了一道叉。王的潭邊沒有花。', en: 'A flower is carved on the token and struck through. No flowers grow by his pool.' }] },
    { name: { zh: '鐵', en: 'Iron' }, yes: { zh: '沉著舊鐵輪', en: 'old iron wheels underwater' }, no: { zh: '沒有鐵器', en: 'no iron' }, clue: [{ zh: '兵器的缺口卡著紅鏽，和舊水車是同一種鐵。王的潭裡沉著鐵。', en: 'Red rust fills the notches of the blade, the same iron as the old waterwheels. Iron lies in his pool.' }, { zh: '符上刻著：王潭無鐵，帶鐵進去的，罰。', en: 'The token reads: no iron in the king\'s pool. Bring any, and you pay.' }] },
    { name: { zh: '光', en: 'Glow' }, yes: { zh: '長著發光的菇', en: 'glowing caps' }, no: { zh: '沒有光', en: 'no glow' }, clue: [{ zh: '鱗片縫裡沾著會發亮的粉。王的潭邊有光。', en: 'Glowing dust sits between the scales. There is light by his pool.' }, { zh: '腰上掛著一盞油燈，燈罩燻得漆黑。王的潭邊沒有光，連牠們自己都得帶燈。', en: 'An oil lamp hangs at the belt, its glass burnt black. His pool has no light. Even they need a lamp there.' }] },
  ],
  text: {
    title: { zh: '迷根林', en: 'The Rootmaze' }, intel: { zh: '琦利克躲在哪一潭', en: 'Which pool hides Qilike?' },
    first: { zh: '鐵閘後面不是王沼，是一整片纏死的根。五處水潭底下都有獸道，只有一條通到琦利克那裡。哪一條，問牠的巡邏隊長。', en: 'Behind the gate lies a knot of roots, not the throne. Beast runs open under five pools, and only one leads to Qilike. His patrol captains know which.' },
    toGate: { zh: '鐵閘升起來了，往最北邊走', en: 'The iron gate is up. Head to the far north' }, toFind: { zh: '打倒巡邏隊長，問出琦利克躲在哪一潭', en: 'Beat patrol captains to learn which pool hides Qilike' }, left: { zh: n => `：還有 ${n} 處可能`, en: n => `: ${n} pools still fit` },
    toDive: { zh: d => `去${d}，潛進獸道`, en: d => `Reach the ${d} and dive into the beast run` }, toKill: { zh: '擊敗鱷魚王琦利克', en: 'Defeat Qilike, the Crocodile King' },
    clue: { zh: '巡邏隊長的情報', en: 'Intel from a captain' }, still: { zh: n => (n > 1 ? `還有 ${n} 處水潭對得上` : ''), en: n => (n > 1 ? `${n} pools still fit` : '') }, solved: { zh: '情報對上了', en: 'It all fits' }, solvedAt: { zh: d => `只剩${d}。泥裡有一道很寬的拖痕，螢火蟲都停在上面，順著走。`, en: d => `Only the ${d} is left. Something wide was dragged through the mud, and fireflies settle on the trail. Follow it.` },
    map: { zh: '根皮圖', en: 'Bark map' }, mapPost: { zh: p => `身上掉出一張根皮圖，標著${p}的營火`, en: p => `A bark map falls out. It marks the fire at the ${p}` }, mapDen: { zh: d => `身上掉出一張根皮圖，畫著${d}的位置`, en: d => `A bark map falls out. It shows the ${d}` },
    loot: { zh: '該問的都問到了，這名隊長身上只有錢', en: 'You already know enough. This captain only carried coin' }, found: { zh: d => `找到${d}`, en: d => `${d} found` }, fits: { zh: '和手上的情報對得上', en: 'This fits what you know' }, clash: { zh: '和手上的情報對不上', en: 'This does not fit what you know' },
    dive: { zh: '潛進獸道', en: 'Dive into the beast run' }, early: { zh: '底下好幾條水道，看不出哪一條通到王沼。先找巡邏隊長問清楚', en: 'Several runs open below, all alike. Ask the patrol captains first' }, wrong: { zh: '水底是死路，暗流把你沖回林子前段', en: 'A dead end. The undertow throws you back to the front of the maze' }, right: { zh: '獸道盡頭透著光', en: 'Light at the end of the run' },
    veil: { zh: '藤幕擋住了去路，揮劍砍開', en: 'A curtain of vines blocks the way. Cut it down' }, cut: { zh: '藤幕落進水裡，路通了', en: 'The curtain drops into the water. The way is open' },
    board: { zh: '看木牌', en: 'Read the board' }, boardName: { zh: '前一隊人留下的字', en: 'Words from the last party' }, boardText: { zh: '「隊長身上都帶著符，記著王睡的地方長什麼樣子。兩三塊湊起來就猜得到是哪一潭。別亂潛，潛錯了會被沖回來。」', en: '"Every captain carries a token that tells what the king\'s bed looks like. Two or three together give the pool away. Do not dive on a guess. The current throws you back."' },
    leave: { zh: '走出鐵閘', en: 'Leave through the gate' }, straight: { zh: '直接去王沼', en: 'Go straight to the throne' }, again: { zh: '走進迷根林', en: 'Enter the Rootmaze' }, supply: { zh: '補滿結晶與止血膏', en: 'Refill crystals and salve' }, supplied: { zh: '結晶與止血膏都補滿了', en: 'Crystals and salve refilled' }, box: { zh: '打開補給箱', en: 'Open the supply box' }, ferry: { zh: '送我去北邊的鐵閘', en: 'Take me to the iron gate' },
    down: { zh: '你會在拱根營地醒來。已經問到的情報、走過的路都還在。', en: 'You will wake at the Arch-root Camp. Everything you learned and every path you walked is kept.' }, wake: { zh: '回到營地', en: 'Return to camp' }, enter: { zh: '根從兩側合過來，留下一條縫', en: 'Roots close in from both sides, leaving one gap' },
    post: { zh: '巡邏隊', en: 'Patrols' }, den: { zh: '水潭', en: 'Pools' }, beaten: { zh: '已打倒', en: 'Beaten' }, marked: { zh: '地圖上有標', en: 'On the map' }, unknown: { zh: '還沒找到', en: 'Not found' }, unseen: { zh: '還沒去看過', en: 'Not visited' }, noClue: { zh: '打倒巡邏隊長，才會有情報', en: 'Beat a patrol captain to get intel' }, before: { zh: '轉開三座水閘，北邊的鐵閘才會升起來。水閘的侍衛身上可能帶著路線圖。', en: 'Open the three sluices to raise the iron gate. The guards there may carry route maps.' }, king: { zh: '王在這裡', en: 'The king is here' },
  },
};
