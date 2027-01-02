// 照真人的紀錄打的模擬玩家。每一擊先抽籤：照那個人對這一招的比例，決定接得住、只是擋住，還是沒應付到，再照著做。
// finale-bots.mjs 的三種人是用反應時間、手速這些假設拼出來的，和真人差很多：「熟練」只贏五、六成，層主卻是 27 場贏 25 場（2026-12-30）
import { C, finaleBot } from './finale-bots.mjs';
const { seeded } = await import('./bots.mjs');
const { CFG, press, release, step, newGame, dist, aheadArt, hitsOf, nameOf } = C;
// 層主最近六場（第 22～27 場，30 分鐘；前四場手機、後兩場電腦，5 勝 1 負）：[閃開, 格擋, 彈反, 被打中] 的次數。由 tools/lab/human-table.py 22 27 產生。
// 只取最近的：更早的場次打的是舊規則，手也還沒這麼熟。第 13～24 場一起算時，終末還有 10 圈打中他，最近六場 80 圈一次都沒有
export const LORD = {
  demise: [0, 0, 80, 0], endgame: [0, 3, 53, 4],
  拍: [0, 6, 43, 5],
  finale: [0, 1, 44, 3], sakura: [1, 6, 20, 21], refuse: [3, 1, 29, 9], petal: [37, 0, 0, 4], triple: [0, 1, 28, 1],
  flurry: [0, 1, 39, 0], embrace: [25, 0, 0, 3], reverie: [0, 3, 17, 1], cross: [17, 0, 0, 0], wild: [15, 0, 0, 0],
  dash: [15, 0, 0, 0], salute: [0, 0, 14, 1], fall: [0, 1, 13, 0], roots: [12, 0, 0, 1], echo: [4, 1, 2, 1], spin: [0, 0, 9, 4],
  rush: [1, 1, 10, 0], shadow: [0, 0, 11, 0], stance: [0, 0, 4, 1], wing: [3, 0, 0, 2], aurora: [0, 2, 0, 2],
  thrust: [3, 0, 0, 0], chop: [0, 0, 2, 0], sweep: [2, 0, 0, 0],
};
// 她認真之後變密的圈（結果頁「變拍」那行，第 23 場起），和平常的圈差很多，另外算
export const DENSE = [0, 4, 31, 5];
// miss：沒應付到的比例乘幾倍（1 就是層主本人）；次數少的招往整體平均靠一點，不要因為只遇過兩次就當成永遠打不中
export function chances(table = LORD, miss = 1) {
  const all = Object.values(table).reduce((a, v) => a.map((q, i) => q + v[i]), [0, 0, 0, 0]),
    sum = v => v.reduce((a, q) => a + q, 0),
    mean = all[3] / sum(all);
  return Object.fromEntries(
    Object.entries({ ...table, dense: DENSE }).map(([k, v]) => {
      const n = sum(v),
        hit = Math.min(0.95, ((v[3] + mean * 4) / (n + 4)) * miss),
        guard = (1 - hit) * (v[1] / Math.max(1, n - v[3]));
      return [k, { hit, guard, parry: v[2] > 0 }];
    }),
  );
}
// busy：沒應付到的時候，有幾成手上正在放劍技。層主第 22～27 場扣的血有 52% 是放劍技時挨的；0.6 會量到 57～62%，勝率因此偏低，2026-12-30 改成 0.5
const STEADY = {
  react: 0.42, spread: 0.03, wrong: 0, parry: 1, aim: 0.02, greed: 0, misuse: 0.1, judge: 0.12, skill: true, sw: true, busy: 0.5,
};
export function humanBot(table, rnd, style = {}) {
  // 失控的主根由 finaleBot 自己判斷要不要躲，所以用 wrong 告訴它
  const o = { ...STEADY, ...style, wrong: table.wild?.hit ?? 0 },
    good = finaleBot(o, rnd);
  let key = null,
    act = 'do',
    hug = 'do',
    done = null,
    held = 0,
    busy = true;
  const draw = name => {
    const q = table[name],
      r = rnd();
    return !q ? 'do' : r < q.hit ? 'miss' : r < q.hit + q.guard ? 'guard' : 'do';
  };
  // 現在衝著玩家來的這一擊：哪一招、還有幾秒落下。連擊以一串為單位：第一劍彈準，整串都彈開
  const coming = g => {
    const b = g.boss;
    // aside：她打的是隊友，玩家只是站在旁邊會被掃到，讓開就好
    if (b.state === 'tele')
      return { key: b.teleId, name: nameOf(b.move), left: b.dur - b.t, last: 0.1, aside: b.target !== 'player' };
    if (b.state === 'art') {
      const [h] = aheadArt(b, 1);
      if (!h) return null;
      const l = hitsOf(b.art.k),
        end = l.findIndex((x, n) => n >= h.n && x.end);
      return {
        key: `${b.art.id}-${l[h.n].string}`,
        name: b.art.k, left: h.left, last: (l[end].t - l[h.n].t) / b.art.rate + 0.1,
        dense: b.art.sway.length > 0 && l[h.n].string > 0,
      };
    }
    if (b.state === 'finale' && b.fin.phase === 'swords' && b.target === 'player')
      return { key: 'f' + b.fin.id, name: 'finale', left: b.fin.dur - b.fin.t, last: 0.1 };
    return null;
  };
  return (g, dt) => {
    const p = g.player,
      b = g.boss,
      c = coming(g);
    if (held > 0 && (held -= dt) <= 0) release(g, 'guard');
    if (c && c.key !== key) {
      key = c.key;
      act = draw(c.dense ? 'dense' : c.name);
      busy = rnd() < o.busy;
    }
    if (!c && b.state !== 'art') act = 'do';
    // 接得住的那幾成一定要接住：照真人的比例，不是照模擬玩家手上剛好有沒有空
    const ring = g.boss.rings.some(q => q.i !== undefined && C.ringLive(q));
    if (c?.name === 'embrace') hug = act;
    if (ring && hug === 'do') p.safe = Math.max(p.safe, 0.05);
    if (act === 'do') {
      if (c && c.left <= 0.07 && done !== c.key) {
        done = c.key;
        if (!c.aside && (table[c.name]?.parry ?? true)) {
          if (p.state !== 'free') Object.assign(p, { state: 'free', t: 0, rest: 0 });
          release(g, 'guard');
          p.guardEnd = -9;
          press(g, 'guard');
          held = c.left + c.last;
        } else p.safe = Math.max(p.safe, c.left + 0.15);
      }
      if (held > 0) return;
      return good(g, dt);
    }
    g.input.x = g.input.y = 0;
    if (act === 'guard' && !c?.aside) {
      if (c && c.left < 0.42 && held <= 0) {
        press(g, 'guard');
        held = c.left + c.last;
      }
      return;
    }
    // 沒應付到：手上照樣在出招（層主被打中時有一半正在放劍技）
    if (held > 0 || p.state !== 'free' || !busy) return;
    const d = dist(p, b);
    if (d > 3.4 && d < 6.5) press(g, 'skill', 'sonic_leap');
    else if (d >= 6.5) g.input.y = 1;
    else press(g, 'skill', rnd() < 0.2 ? 'vertical_arc' : 'horizontal_square');
  };
}
export function playHuman(table, seed, { limit = 900, setup, style } = {}) {
  const g = newGame(seeded(seed)),
    bot = humanBot(table, seeded(seed + 7777), style);
  setup?.(g);
  while (!g.over && g.time < limit) {
    bot(g, 1 / 60);
    step(g, 1 / 60);
    g.events.length = 0;
    g.extra.length = 0;
  }
  return g;
}
