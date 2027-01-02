// 團長戰的第二批數值：極光斷，以及第四階段「歸誓」。都是試作值，出處 floors/floor-093/boss.md §6。
// 直接加進正式 Demo 的 CFG（同一份物件），手機、HUD 與這裡讀到的是同一套數字；正式檔案沒有改。
import { CFG } from '../../rules/config.mjs';
export * from '../../rules/config.mjs';
const B = CFG.boss,
  M = CFG.moves;

// 極光斷：大範圍、閃不過，只能站定格擋，或離開 reach。打完光環轉暗
M.aurora = {
  name: '極光斷', tele: 1.6, lock: 1.2, start: 6.5, reach: 11, half: 75, dmg: 52, guard: 0.35, knock: 3, recover: 0, dim: true,
  solid: true, how: '站定格擋，閃不過；或退到光的外面',
};
// 之後的對劍（第四階段）：前兆照規格 0.9／0.9／1.0 秒，中間空檔更短
M.chop = {
  name: '直劈', tele: 0.9, lock: 0.6, start: 3.6, reach: 4.6, width: 0.85, dmg: 25, guard: 0.4, knock: 1.4, recover: 0.8,
  parried: 1.8, how: '往旁邊移開，或彈反',
};
M.sweep = {
  name: '橫掃', tele: 0.9, lock: 0.7, start: 3.4, reach: 4.2, half: 105, dmg: 22, guard: 0.35, knock: 1.6, recover: 0.7,
  how: '往後退，或格擋',
};
M.thrust = {
  name: '直刺', tele: 1, lock: 0.7, start: 6.5, reach: 7.5, width: 0.8, dmg: 27, guard: 0.5, knock: 2, recover: 1.5,
  how: '往旁邊閃，收劍時有 1.5 秒破綻',
};
M.wild = { name: '失控的主根', tele: 2, reach: 1.7, dmg: 16, guard: 1, knock: 0, recover: 0, how: '離開隆起的石板' };
M.finale = {
  name: '花落之日', tele: 1.2, reach: 4.4, dmg: 26, guard: 0.35, knock: 0.5, recover: 0, parried: 1,
  how: '跟著亮圈一劍一劍格擋；空檔可以 Switch',
};
CFG.boss.power = [CFG.boss.power[0], CFG.boss.power[1], 1.28]; // 第三條血 1.35 → 1.28：彈反縮短、十三劍不停手之後，模擬裡新手的勝率掉了一半，多半敗在這一條。一般與熟練幾乎不受影響
M.finale4 = { ...M.finale, of: 'finale', dmg: 30, guard: 0.46, knock: 2.2 }; // 每組的第四劍：擋得住，但會被推開、扣得多；彈開才站得穩

// 最後一條血是十條中的一條，所以比前面短
B.hp.push(1100);
B.gap.push([0.45, 0.85]);
B.power.push(1.15);
B.combo.push(0.45);
B.pause.push(0);
B.pick[2].aurora = 3;
B.pick.push({ chop: 4, sweep: 3, thrust: 3 });
B.combos[2].push(['petal', 'aurora'], ['refuse', 'petal', 'aurora']); // 掠翼突刺會轉暗，只能放最後（boss.md §5）
B.combos.push([
  ['chop', 'sweep'],
  ['sweep', 'thrust'],
  ['chop', 'chop', 'thrust'],
  ['thrust', 'chop'],
]);
CFG.root.hp.push(1);

// 彈反時段縮短（層主 2026-12-23：快一拍、慢一拍都會成功）。原本命中前 .25 秒內按下都算，改成 .2；提示圈跟著晚一點縮到底，仍落在時段中間。每張地圖共用
// 手機另有一套（mobile/touch.js 的 HOLD.sure）：命中前 .28 秒內往上滑
Object.assign(CFG.guard, { parry: 0.2, cue: 0.11 });
M.salute.parry = 0.23;

/* ---------- 批次 3：第一、二階段的新劍技（層主 2026-12-23：第一階段太單調、招式之間空太久、整體偏簡單）。名稱與數值都是試作，還沒寫回規格 ---------- */
// shape：arc 扇形、line 直線、ring 圓。then：這一劍之後直接接哪一劍；of：這一劍屬於哪一招（統計與名稱都算在那一招）。step：這一劍最多往前踏幾公尺
// 連斬的整段劍路在第一劍的前兆就全部畫在地上，所以每一劍都至少提前 0.8 秒看得到。parried 有寫的才彈得開；連斬途中彈開不會打斷她，最後一劍彈開才有大破綻
Object.assign(M, {
  triple: {
    name: '霜華三疊', shape: 'arc', tele: 0.95, lock: 0.7, start: 3.5, reach: 4.3, half: 80, step: 1.4, dmg: 15, guard: 0.3,
    knock: 0.5, recover: 0, parried: 1, then: 'triple2', how: '前兩劍照亮圈彈開或擋住；第三劍停頓較久，彈開它有大破綻',
  },
  spin: {
    name: '回雪', shape: 'ring', tele: 0.9, lock: 0, start: 3.6, reach: 3.7, dmg: 22, guard: 0.35, knock: 2.6, recover: 0.8,
    parried: 1.5, step: 0, how: '繞到側面或貼太久就會用。退出圓圈，或格擋',
  },
  rush: {
    name: '踏雪', shape: 'line', tele: 0.9, lock: 0.62, start: 7.4, reach: 7.6, width: 0.85, step: 6.2, dmg: 26, guard: 0.5,
    knock: 2, recover: 0.8, parried: 2.2, how: '拉遠時的突進。往旁邊閃，或彈反',
  },
  stance: {
    name: '靜心', tele: 1.75, lock: 1.75, start: 4.4, ready: 0.35, reach: 0, dmg: 0, guard: 1, knock: 0, recover: 1.5, step: 0,
    how: '劍立在身前時別砍，砍了會被彈開反斬；等她收劍，破綻很大',
  },
  riposte: {
    of: 'stance', shape: 'arc', tele: 0.85, lock: 0.55, start: 9, reach: 4.6, half: 95, step: 1.6, dmg: 32, guard: 0.35,
    knock: 2.4, recover: 0.9, parried: 3,
  },
  flurry: {
    name: '散華', shape: 'arc', tele: 0.95, lock: 0.75, start: 3.7, reach: 4.2, half: 70, step: 1.2, dmg: 11, guard: 0.35,
    knock: 0.3, recover: 0, parried: 1, then: 'flurry2',
    how: '前四劍很快，擋住就好；第五劍停頓後才落下，擋不太住，要彈反或往旁邊閃',
  },
  fall: {
    name: '墜櫻', shape: 'ring', tele: 1.5, lock: 1.02, start: 8.5, reach: 3.2, chase: 5.2, up: 0.42, down: 0.2, high: 4.2,
    step: 0, dmg: 34, guard: 0.5, knock: 3, recover: 1.7, parried: 2, how: '地上的圓跟著你，停住的那一刻離開。她落地後拔劍很慢',
  },
  cross: {
    name: '十字霜', shape: 'line', tele: 1.15, lock: 0, start: 8.5, reach: 12, width: 0.95, from: 6.4, past: 5, angle: 35,
    step: 0, dmg: 24, guard: 0.5, knock: 1.6, recover: 0, then: 'cross2', how: '地上先畫出兩條交叉的線，站到線與線之間',
  },
});
for (const [k, o] of Object.entries({
  triple2: { of: 'triple', tele: 0.5, lock: 0.34, then: 'triple3' },
  triple3: {
    of: 'triple', shape: 'line', tele: 0.8, lock: 0.5, reach: 5.2, width: 0.95, step: 2, dmg: 27, guard: 0.45, knock: 2.2,
    recover: 1, parried: 2.6, then: null,
  },
  flurry2: { of: 'flurry', tele: 0.42, lock: 0.26, step: 0.9, then: 'flurry3' },
  flurry3: { of: 'flurry', tele: 0.42, lock: 0.26, step: 0.9, then: 'flurry4' },
  flurry4: { of: 'flurry', tele: 0.36, lock: 0.22, step: 0.9, then: 'flurry5' },
  flurry5: {
    of: 'flurry', shape: 'line', tele: 0.92, lock: 0.6, reach: 6.2, width: 1, step: 2.4, dmg: 32, guard: 0.8, knock: 3,
    recover: 1.3, parried: 3, then: null,
  },
  cross2: { of: 'cross', tele: 0.62, then: null, dim: true },
}))
  M[k] = { ...M[o.of], ...o };
M.riposte = { name: M.stance.name, how: M.stance.how, ...M.riposte };
// 一招從頭到尾有哪幾劍
export const chainOf = k => {
  const l = [k];
  while (CFG.moves[l.at(-1)].then) l.push(CFG.moves[l.at(-1)].then);
  return l;
};

// 空檔：招式之間縮短、連招更常接、破綻集中在轉暗、彈反與大招之後
B.gap[0] = [0.2, 0.5];
B.gap[1] = [0.15, 0.45];
B.gap[2] = [0.2, 0.55];
B.link = 0.14;
B.after = 1.4;
B.combo[0] = 0.4;
B.combo[1] = 0.5;
B.combo[2] = 0.55;
B.pace = 1.9; // pace：等下一招時繞著目標橫移的速度
for (const [k, v] of Object.entries({ refuse: 0.75, salute: 0.8, petal: 0.8, roots: 0.85, echo: 0.9 })) M[k].recover = v;
// 落櫻斬的前兆 0.9 → 1.1 秒（層主 2026-12-27）。它要先看方向、又不能彈反，前兆卻和最短的那幾招一樣：看到（約 0.65 秒）之後只剩 0.25 秒，
// 這時手上剛好放了一招就一定來不及。同類的掠翼突刺也是 1.1
Object.assign(M.petal, { tele: 1.1, lock: 1.1 });
Object.assign(B.pick[0], { refuse: 2.4, wing: 1.8, salute: 2.4, triple: 3, spin: 0.8, rush: 2, stance: 2.4 });
Object.assign(B.pick[1], {
  refuse: 1.2, wing: 1.2, salute: 1.4, petal: 4, dash: 2.4, roots: 2.4, echo: 2.8, flurry: 3.2, fall: 2.6, cross: 2.6, spin: 0.5,
  rush: 0.8, triple: 1,
});
Object.assign(B.pick[2], { flurry: 2, fall: 2, cross: 2 });
B.combos[0] = [
  ['refuse', 'salute'],
  ['refuse', 'wing'],
  ['salute', 'refuse'],
  ['rush', 'spin'],
  ['spin', 'rush'],
  ['refuse', 'rush'],
  ['rush', 'refuse', 'wing'],
  ['triple', 'wing'],
];
B.combos[1].push(
  ['rush', 'petal'],
  ['spin', 'petal'],
  ['fall', 'spin'],
  ['petal', 'cross'],
  ['flurry', 'wing'],
  ['rush', 'spin', 'dash'],
);
B.combos[2].push(['petal', 'cross'], ['fall', 'spin', 'petal'], ['flurry', 'dash']);
// 看玩家怎麼打來選招：sec 秒內的習慣。拉遠就突進，貼身太久或繞到側面就迴斬，一直舉劍就用翼壓推開，正面亂砍就等著反斬
B.read = {
  far: 5, close: 2.6, long: 2.2, flank: 65, sec: 3, held: 1.1, mash: 3,
  add: {
    far: { rush: 6, fall: 2 }, close: { spin: 5 }, flank: { spin: 6 }, guard: { wing: 4, flurry: 1.5 },
    mash: { stance: 5, salute: 1.5 },
  },
};
// 她的步調（0～1，從 start 起）：接得穩就往上，她壓得更緊、下手稍重；被打中就往下，她放慢。每一列是［最低、最高］時的倍率，start 時剛好是 1
// 只動招式之間的空檔、收招與傷害。前兆、彈反與轉暗的破綻都不變（前兆照 boss.md §6）
B.heat = {
  // guard 很小：只是擋住，幾乎不讓她變快；彈開才會。一般玩家擋的比彈的多，熟練的相反，這個數字能把兩種人分開（2026-12-28 由 0.04 改）
  start: 0.5, parry: 0.12, guard: 0.01, dodge: 0.08, avoid: 0.05, hit: -0.3, chain: 0.5, gap: [1.4, 0.35], recover: [1.15, 0.7],
  // 接得普通時幾乎不變，接得非常好才急著變重，最多 2.7 倍；一劍最多打掉幾成血見 CFG.player.most
  // 2026-12-30 最多那一頭 2.9 → 2.7，同時貪刀 1.5 → 1.65（CFG.player.greed）：熟練 53 → 60%，照層主紀錄打 39 → 41%，新手與一般幾乎不變（各 640 場）。
  // 只降這一個，層主也會跟著變輕鬆；他扣的血有五成多是放劍技時挨的，兩個一起動剛好抵掉
  // 最低那一頭管新手：一直接不住的人，她下手輕一點。2026-12-29 由 0.96 改成 0.91，把加難之後掉到 18% 的新手拉回 27%；一般與熟練不受影響
  dmg: [0.91, 2.7, 6],
  // 步調到 keen 她就認真起來，這一場不再放水：連擊接得密（sway.mjs），隊友頂著時玩家只補 rest 成的血。
  // 第 23 場以前步調掉下來就解除：層主一被打中，終末又變回慢的，整場只有 5 圈變密；受傷 629、補回 600，還是「很簡單」
  keen: 0.85, rest: 0.7,
};
CFG.path.by.push(
  'triple',
  'triple2',
  'triple3',
  'rush',
  'riposte',
  'flurry',
  'flurry2',
  'flurry3',
  'flurry4',
  'flurry5',
  'fall',
  'spin',
  'cross',
  'cross2',
);
Object.assign(CFG.ally.plan, {
  triple: { parry: 0.2, guard: 0.6 }, triple2: { parry: 0.2, guard: 0.65 }, triple3: { parry: 0.3, guard: 0.45 },
  spin: { guard: 0.5, dodge: 0.3 }, rush: { dodge: 0.5, guard: 0.3 }, riposte: { guard: 0.7 }, flurry: { guard: 0.85 },
  flurry2: { guard: 0.85 }, flurry3: { guard: 0.85 }, flurry4: { guard: 0.85 }, flurry5: { parry: 0.3, dodge: 0.4 },
  fall: { dodge: 0.8 }, cross: { dodge: 0.8 }, cross2: { dodge: 0.8 },
});

// 三人小隊（層主 2026-12-23）：反天使要每場遇得到，所以隊友比較會倒，第二、三條血各有一段單挑。規則在 crew.mjs
Object.assign(CFG.ally, { regen: 2, slip: 0.08, rescue: 9, dive: 1 }); // slip：不是目標卻站在招式裡時，沒擋住的機率；rescue：隊友睡了幾秒才去救
for (const k in CFG.ally.plan) for (const r in CFG.ally.plan[k]) CFG.ally.plan[k][r] *= 0.92; // 她盯著隊友時，隊友多挨幾劍
// 第二名隊友：lunge 隔幾秒衝進去一次、risk 被反手一劍的機率
CFG.mate = {
  ...CFG.ally, hp: 85, dmg: 4, every: 0.9, regen: 1, hover: 6.4, side: 1.5, slip: 0.34, lunge: [3.5, 6.5], dive: 1.8, risk: 0.3,
  hurt: 28,
};
// 救人（層主 2026-12-24：專用一顆鍵，跑過去砍到醒）。near、leap：隊友在幾公尺內，一劍（或音速衝擊）就踏得到，再遠先跑過去；
// stop：停在他面前幾公尺；step：最後那一步最快每秒幾公尺；wait：早按幾秒也算；most：最多救幾秒。跑多快在 core/seek.mjs
CFG.aid = { near: 2.4, leap: 6.5, stop: 1.3, step: 14, wait: 1, most: 12 };
CFG.duel = { bars: [1, 2], at: 0.62, call: 2.1, take: 1.15, time: 20, need: 3 }; // 第二、三條血掉到 62% 時開始；打出 need 次破綻或撐過 time 秒，樹根的封才解開
CFG.boss.power[1] = 1.1;
CFG.boss.power[2] = 1.16; // 多了單挑與殘影，單下的力道降回來（原本 1.2、1.28）。模擬勝率維持在新手 25%、一般 60%、熟練 80% 上下
// 殘影：慢半拍、力道約四分之一、不會打死人
CFG.ghost = {
  delay: 0.52, half: 1.35, dmg: 0.26,
  by: ['refuse', 'salute', 'petal', 'dash', 'echo', 'shadow', 'triple3', 'rush', 'spin', 'riposte', 'flurry5', 'cross2'],
};
CFG.items = { potion: { n: 5, t: 1.05, at: 0.7, heal: 0.3, over: 8 }, crystal: { n: 1, t: 0.7, at: 0.45, heal: 0.5 } }; // 回復藥水慢慢回三成，回復結晶馬上回五成。數值由我們自訂，上游沒有統一

/* ---------- 新被動與四招連擊（層主 2026-12-25：第四階段還是太簡單）。名稱是層主取的，數值都是試作 ---------- */
// 反英雄：獨自面對她每 every 秒多一層，最多 most 層。每一層：傷害 +dmg、招式之間的空檔 -gap、連擊與十三劍快 rate。Switch 就歸零
// Switch「接力」（relay.mjs）。試作值，2026-12-28 用自動對戰調（各 72 場）：整場時間和原本差不多（熟練 282 → 274 秒），
// 勝率 一般 63 → 69%、熟練 86 → 90%；新手 25 → 53%，因為自動對戰每次都按得到，真人不會這麼準
CFG.relay = {
  just: 0.35, // 彈開之後幾秒內按 Switch，隊友那一劍更重
  slip: 0.6, // 玩家往後滑開時，往旁邊的比例
  // hit 幾秒衝到、stop 停在她面前幾公尺、wide 從玩家身邊多遠過去、turn 停的位置偏多少
  out: { hit: 0.4, stop: 1.75, wide: 1, turn: 0.2, dmg: 12, just: 17, wall: 0.72 }, // wall：盾衛是一整組，衝過去要久一點
  cue: 1.2, // 隊友彈開她之後，幾秒內可以接回來
  // least、most 衝多久；gain 劍技的倍率，each 每多換一次再加；after 打完她還站不穩幾秒；back 隊友跳開多遠；
  // plain 還沒用過劍技時，只按 Switch 用哪一招；
  // heft 每一招的份量：招式越短，一下越重。open 她至少站不穩幾秒，四招一樣長：短招打完還能補一刀，或馬上再換手。
  // 層主 2026-12-28 同意。原本接棒一次斜斬 30、音速 31、垂直 63、四方 152，能選也只會選四方斬；現在 91、94、113、152
  in: {
    plain: 'sonic_leap', heft: { slant: 3, sonic_leap: 3, vertical_arc: 1.8, horizontal_square: 1 }, open: 1.29, least: 0.28,
    most: 0.36, stop: 1.7, wide: 0.9, gain: 1, each: 0.05, after: 0.35, long: 0.9, back: 2.8,
  },
  most: 4, // 連攜最多幾次
  both: 20, // 第四次，隊友那一劍
  rest: 14, // 一起斬完之後，隔多久才能再換
  keep: 6, // 兩次換手隔多久還算同一輪
  first: ['refuse', 'salute', 'salute', 'chop'], // 她面對新對手先出哪一招（四條血）
  eager: 0.15, // 那一招之前最多停幾秒
};
CFG.hero = { every: 5, most: 5, dmg: 0.04, gap: 0.07, rate: 0.02 };
// 第幾條血（從 0 算）打到剩 at 時一定要出這一招；出完之前血停在 hold。
// 照劍數由少到多分到各階段，邊打邊學（層主 2026-12-25：四招可以放兩招到前面的階段、終局保證出一次；終末只有第四階段）
CFG.due = [
  { k: 'reverie', bar: 1, at: 0.45, hold: 0.38 },
  { k: 'endgame', bar: 2, at: 0.45, hold: 0.38 },
  // 十三劍打完，對劍的第一招：主根斷了，同一招變快了
  { k: 'endgame', bar: 3, at: 1, hold: 0.6 },
  { k: 'sakura', bar: 3, at: 0.42, hold: 0.36 },
  { k: 'demise', bar: 3, at: 0.2, hold: 0.14 },
];
// 主根還拖著她的時候（前三條血），終局慢一點、輕一點
CFG.bound = { endgame: { rate: 0.86, dmg: 0.75 } };
// strings：[第一劍在起手後第幾秒, 幾劍, 隔幾秒]，一串一列。亮圈在每一串的第一劍，至少提早 0.8 秒看得到
// near、slide：邊打邊跟到離人幾公尺、最快每秒幾公尺；last：最後一擊改用的數值；knock 擊退幾公尺；parried：彈開最後一擊的破綻幾秒
// 範圍以 48 人團為準（層主 2026-12-25）：終局、斷想、櫻滅一次至少蓋住六個人的陣形（約 9 公尺深、左右各 9 公尺），隊友站在裡面也會被掃到；
// 終末的前 15 劍只打一個人（solo），只有最後一擊的範圍巨大
Object.assign(M, {
  // 超快的五連擊：四劍連著來，停一下，第五劍最重
  endgame: {
    name: '終局', art: true, tele: 1.05, start: 5, near: 2.3, slide: 8, reach: 9, half: 95, dmg: 4.6, guard: 0.32, knock: 0.3,
    recover: 1, parried: 2.4,
    strings: [
      [1.05, 4, 0.15],
      [2.35, 1, 0],
    ],
    last: { dmg: 22, guard: 0.5, knock: 2.8, reach: 12, half: 70 },
    how: '前四劍一口氣來：第一劍彈準，四劍都彈開。停一下之後的第五劍最重',
  },
  // 範圍巨大的三連擊：跑不出去，只能擋、彈、或在劍落下的瞬間閃
  reverie: {
    name: '斷想', art: true, tele: 1.3, start: 9, near: 3, slide: 2.4, reach: 14, half: 120, dmg: 14, guard: 0.45, knock: 2.2,
    recover: 1.4, parried: 2.6,
    strings: [
      [1.3, 1, 0],
      [2.3, 1, 0],
      [3.65, 1, 0],
    ],
    last: { dmg: 24, guard: 0.5, knock: 3.6, half: 180, reach: 18 }, how: '範圍太大，跑不出去。三劍各有亮圈，第三劍比較晚',
  },
  // 八連擊：前七劍把人越打越高，最後踏地，朝空中的人拔刀
  sakura: {
    name: '櫻滅', art: true, tele: 1.15, start: 5.5, near: 2.1, slide: 8.5, reach: 9, half: 110, dmg: 4, guard: 0.35, knock: 0.15,
    recover: 1.6, parried: 3, stomp: 3.3,
    strings: [
      [1.15, 3, 0.19],
      [1.95, 4, 0.18],
      [4.2, 1, 0],
    ],
    lift: { hit: 0.34, guard: 0.26, parry: -0.4, top: 2.4 }, last: { dmg: 34, guard: 0.5, knock: 4.5, reach: 12, half: 180 },
    how: '花瓣纏著劍，一串三劍、一串四劍。彈開就不會被打上天；浮在半空時只能舉劍，最後一刀彈不開',
  },
  // 十六連擊：三串各五劍，幾乎不停、越來越快；然後飛上天、從背後拔劍墜下來
  // solo：前面的劍只打一個人。rise 起飛、lock 落點鎖定（都是第幾秒）；drop 落下要幾秒；high、far 停在多高、離落點多遠（就在頭頂斜前方，手機直拿也看得清楚）
  // chase 落點每秒追幾公尺；shock 落地後往外滾的震波：滾到幾公尺、每秒幾公尺、多痛
  demise: {
    name: '終末', art: true, solo: true, tele: 1.6, start: 5.5, near: 2.2, slide: 9, reach: 4.8, half: 90, dmg: 3.5, guard: 0.36,
    knock: 0.2, recover: 2.2, parried: 3.6, rise: 4.15, lock: 5.85, drop: 0.6, high: 4.5, far: 2.3, chase: 5.4,
    shock: { r: 20, v: 24, dmg: 16 },
    strings: [
      [1.6, 5, 0.17],
      [2.55, 5, 0.14],
      [3.35, 5, 0.11],
      [6.6, 1, 0],
    ],
    last: { dmg: 46, guard: 0.42, knock: 4, reach: 4.2, half: 180 },
    how: '藍光纏著劍，十五劍幾乎不停，每五劍一個亮圈。她飛到頭頂之後，等她落地那一刻彈開；跑出圈外也要舉著劍，震波會掃過大半個庭院',
  },
});
B.pick[2].reverie = 0.8;
B.pick[3] = { chop: 3, sweep: 2.4, thrust: 2.6, endgame: 3.6 };
B.combos[3].push(['chop', 'endgame'], ['thrust', 'sweep', 'endgame']);

export const FINALE = {
  // 撐過十三劍，每個人喘一口氣，回這麼多血。緊接著就是全速的終局，血少的人才有得打。
  // 2026-12-25 模擬各 216 場，和改之前比：新手 17% → 24%、一般 51% → 54%、熟練 79% → 81%。降第三條血的力道會讓每個人都變簡單，所以不用
  breath: 0.4, cough: 6.4,
  oath: 8.9, // 第三階段末的停頓、她斬斷主根並行禮
  // 斬斷主根（層主 2026-12-25：反手從腰後割斷）：左手抓住根（grab）、劍壓上去（lay）、割斷（cut）。也是 oath 開始後第幾秒。動作在 boss/poses/release.mjs
  release: { grab: 1, lay: 1.7, cut: 2.35 },
  // 斬斷主根之後回中央：花瓣聚到身上變成櫻花分身（cover）、散開消失（gone）、換位置（move）、在中央聚起來（form）、花瓣底下是她（back）、花瓣落盡（clear）。都是 oath 開始後第幾秒；room：離玩家至少多遠
  reform: { cover: 3.2, gone: 3.65, move: 4.2, form: 4.35, back: 5.45, clear: 6.2, room: 3.2 }, still: 2, near: 2.5,
  every: [1, 0.85],
  full: 24, // 花瓣靜止 2 秒；櫻之路從 0 道到 full 道，整套的間隔由 1 倍縮到 0.85 倍
  gap: [1.3, 1.3, 2], raise: 1.5, sheathe: 1.3, caught: 5, reach: 5.2,
  floor: 0.55, // floor：十三劍之間最多只能把血打到這個比例
  // 十三劍（層主 2026-12-23：閃遠了她就停手追人、擋幾劍她就僵住，沒有魄力）。第四劍是重劍
  // beats：每一劍隔幾秒，乘在 every 上，最短 least 秒。層主 2026-12-24：間隔太統一、又不夠快，太好彈反。所以三組各有各的拍子：
  // 先越來越快再拖長；兩快一停，重劍突然落下；三連之後重劍等最久。seen：亮圈至少提前幾秒出現（致命攻擊的前兆），間隔比它短時，後面幾劍的圈先畫出來
  // near：每一劍落下時離目標多遠；chase：落下前幾秒為止都跟著目標走；step：最後踏出的一步最快每秒幾公尺；round：換位時繞目標轉多少（弧度）、退到多遠；dash：換位時最快每秒幾公尺（換了對手，她用跑的過去，不瞬移）
  beats: [
    [1.1, 0.75, 0.6, 1.3],
    [0.8, 0.55, 1.15, 0.7],
    [0.7, 0.5, 0.5, 1.45],
  ],
  least: 0.5, seen: 0.8, nears: [2.9, 2.5, 3.1, 2.2, 2.3, 2.5, 2.2, 2.4, 2.8, 2.5, 2.3, 2.2, 2.5], chase: 0.22, step: 14,
  round: [1.2, 4], dash: 15, wild: { every: [5.5, 8], n: 3, spread: 4.5, after: 0.2 }, shield: 1.6, pull: 1.7, crack: 10,
  trunk: { x: 0, z: -35.6 },
  lane: 1.3, // 最後一擊：主根從樹幹（trunk）伸過來，路線左右 lane 公尺內的人往旁邊讓
};
// 名字由層主 2026-12-24 選定：前六劍是花眠的六人（也是空甲的起手式），後六劍是醒著的六人，最後一劍是她自己
export const SWORDS = ['初雪', '回眸', '流螢', '疊雪', '曉星', '空蟬', '燈花', '剪春', '長念', '浮名', '搖籃曲', '聽風', '雫'];

/* ---------- 難度（層主 2026-12-28：新手、一般、熟練的通關率約 25%、40%、60%） ----------
   模擬玩家照真人的限制量，現在是 28／31／51%（2026-12-29，新手 880 場、一般 1,360 場、熟練 560 場）。改規則之後要重量，用 tools/lab/tune-fit.sh 找數字、tune.sh 驗證；一批種子會差到 10 個百分點，至少量四批。
   哪個數字管哪種人（5,670 場算出來的）：新手看前三條血的力道，也看步調最低時多輕（B.heat.dmg 的第一個）；一般看擋住會不會讓她變快（B.heat.guard）；熟練看步調最高時多重（B.heat.dmg） */
CFG.boss.power = [1.02, 1.12, 1.18, 1.02];
CFG.player.most = 0.8; // 一劍最多打掉幾成血：滿血不會被一劍打光
// 她認真起來（g.keen）之後，放劍技的途中被打中改用這個數字：滿血也會倒（層主 2026-12-29 第 25 場之後選的）。
// 第 22～25 場最重的一下都頂到八成，再加傷害倍率沒有用；圈接得再密層主也全部彈開，有用的只剩「失手一次賠多少」。
// 照層主那四場打 74 → 42%。新手、一般、熟練不變：一直出劍技、又接得很穩的人才遇得到
CFG.player.bare = 1;

/* ---------- 貪刀與變拍（層主 2026-12-29：第 21 場贏了，「還是蠻簡單的」；提了三種加難的方向，選這兩種） ---------- */
// 放劍技的途中被打中（含收招的硬直），那一下痛幾倍
CFG.player.greed = 1.65;
// 變拍（sway.mjs）：她認真起來之後，連擊接得更密，十三劍換順序。
// 第 22 場以前是舉著劍忍一下才落：14 次一次都沒打中他，「時間點蠻長的更容易」。有亮圈可以看，停越久只是讓人準備得越好，所以改成壓短
CFG.sway = {
  // 四招連擊：一列是一小段 [從第幾秒, 到第幾秒, 最少壓短幾秒, 最多壓短幾秒]，秒數是那一招自己的時鐘。
  // 圈與圈壓到 0.6～0.95 秒（原本 0.8～1.35）。一串打完到下一串至少留 0.2 秒：前一串被打中，硬直 0.18 秒，下一串才來得及舉劍
  art: {
    endgame: [
      [1.05, 1.5, 0.1, 0.15],
      [1.56, 2.2, 0.34, 0.46],
    ],
    reverie: [
      [1.5, 2.14, 0.2, 0.32],
      [2.5, 3.39, 0.4, 0.6],
    ],
    sakura: [
      [1.15, 1.53, 0.08, 0.12],
      [1.59, 1.95, 0.06, 0.1],
      [1.95, 2.49, 0.08, 0.12],
      [2.6, 3.3, 0.2, 0.35],
      [3.42, 3.82, 0.08, 0.15],
    ],
    // 飛上天到落地壓到最短 1.6 秒：落點先停住，還跑得出去
    demise: [
      [1.6, 2.28, 0.24, 0.3],
      [2.34, 2.55, 0.02, 0.04],
      [2.55, 3.11, 0.15, 0.2],
      [3.35, 3.79, 0.03, 0.06],
      [4.3, 5.7, 0.5, 0.85],
    ],
  },
  quick: 0.76, // 圈與圈隔不到幾秒時，不必先放下劍，再按一次就能彈下一串（和十三劍、連斬同一條規則）
  odds: 0.8, // 十三劍每一組有幾成會換順序
  heavy: 0.7, // 換順序時，重劍之前至少幾秒
};

/* ---------- 48 人攻略組（raid.mjs；層主 2026-12-28 選「參戰版」）。編制照 boss.md §7 ----------
   數字是試作值，和上面的難度一起調的。一場約睡著 15～25 人次 */
CFG.raid = {
  on: false, // 由眠櫻庭打開（boss/court.mjs）。關著的時候和三個人完全一樣
  squads: [
    { id: 'own', kind: ['shield', 'slash', 'thrust'], n: 3 }, // 玩家這一組的另外三個人
    { id: 'shield1', kind: 'shield', n: 6 },
    { id: 'shield2', kind: 'shield', n: 6 },
    { id: 'shield3', kind: 'shield', n: 6 },
    { id: 'slash1', kind: 'slash', n: 6 },
    { id: 'slash2', kind: 'slash', n: 6 },
    { id: 'thrust', kind: 'thrust', n: 6 },
    { id: 'aid', kind: 'aid', n: 6 },
  ],
  least: 4, // 一組少於幾個人醒著，就不出任務
  tough: 1.1, // 她的血量變成幾倍
  // 頂幾次就換手、換手要幾秒、退下來休息幾秒。wear：頂一次，那一組有人倒下的機會（三條血）
  shield: { holds: 1, swap: 2.6, rest: 10, wear: [0.35, 0.55, 0.7] },
  // 前排那一組當成一個人：站在玩家旁邊，亞絲娜、Corin 之後輪到他們接 Switch。any：她的哪一招都擋
  wall: {
    hp: 130, speed: 5.4, dash: 10, dmg: 6, every: 0.9, regen: 7, hover: 7.6, side: 1.12, slip: 0, rescue: 99,
    plan: { any: { guard: 0.95 } },
  },
  charge: { come: 1.2, gap: 0.08, dmg: 2.4, out: 2.1, cool: 6, rest: 14 }, // 衝過去幾秒、一劍接一劍差幾秒、每劍多痛、幾秒後退開、兩組之間隔幾秒
  root: { tough: 1.6, come: 1.5, every: 0.76, dmg: 1.4 }, // 主根變成幾倍粗
  echo: { at: 0.8, rest: 8 },
  // 跑過去幾秒、割幾秒、同一個人每多睡一次再加幾秒、幾個人割一個；party：幫玩家這一隊割，每秒多少
  rescue: { come: 3.2, cut: 5.5, again: 1.5, hands: 3, party: 1.5 },
  sweep: 8, // 支援組每幾秒打散一道軌跡
  // 她的哪幾招會掃到其他人。n 睡著幾個；shield 盾衛頂得住；wide 目標接住了也會掃過去；first 第一次多倒下幾個
  brunt: {
    wing: { n: 1, shield: true, wide: true }, rush: { n: 1, shield: true, wide: true }, dash: { n: 1, shield: true, wide: true },
    cross: { n: 1, shield: true, wide: true }, fall: { n: 1, shield: true, wide: true }, roots: { n: 3, wide: true },
    shadow: { n: 1, wide: true }, // 光全部熄滅，盾衛也看不見她從哪裡來
    echo: { n: 5, first: 3 }, aurora: { n: 8, shield: true }, reverie: { n: 3, shield: true }, endgame: { n: 3, shield: true },
  },
};
