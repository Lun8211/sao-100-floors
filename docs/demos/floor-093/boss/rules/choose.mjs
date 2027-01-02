// 她怎麼決定下一招：現在能出哪些、連招與血到了就一定出的招、兩招之間停多久，以及步調的快慢。
import * as ART from './arts.mjs';
import { awake, crew, party } from './crew.mjs';
import { CFG } from './config.mjs';
import { say2 } from './finale.mjs';
import { tempo, set } from './base.mjs';
import { keeps, OATH } from '../../core/oath.mjs';
import { dueArt, heroGap } from './last-arts.mjs';

const { max, min } = Math;

// 這一招現在能不能出。單招、連招、固定招式都要過這一關
export function usable(g, k) {
  const b = g.boss;
  if (k === b.forced) return true; // 檢查用的強制出招：保留到真的出招
  if (k === 'embrace') return awake(g.player) && !!crew(g).some(awake) && !b.locked && !g.duel; // 沒有隊友醒著時不用，否則沒人能斬細根
  if (k === 'stance') return b.target === 'player' && b.bar < 2;
  if (CFG.moves[k].art) return b.target === 'player' && awake(g.player);
  if (k === 'aurora') return !b.locked && b.target === 'player' && crew(g).some(awake);
  if (['petal', 'shadow', 'echo'].includes(k)) return b.target === 'player' || (k === 'shadow' && b.opening); // 花瓣的縫只開給玩家看。第三條血開場的無光之影例外（FR-5）
  return true;
}

export function choose(g) {
  const b = g.boss,
    w = { ...CFG.boss.pick[b.bar] };
  for (const k in w) if (!usable(g, k)) delete w[k];
  if (b.last && (b.last !== 'petal' || b.repeat >= 2)) delete w[b.last];
  ART.lean(g, w);
  for (const k in w) if (!usable(g, k)) delete w[k];
  let r = g.rnd() * Object.values(w).reduce((x, y) => x + y, 0);
  for (const k in w) if ((r -= w[k]) <= 0) return k;
  return 'refuse';
}

export function read(g, r, k) {
  const H = CFG.boss.heat,
    m = CFG.moves[k];
  g.heat = max(0, min(1, g.heat + (H[r] || 0) * (r !== 'hit' && (m.then || m.of) ? H.chain : 1)));
  // 認真過一次就到底：步調之後還是會跟著對手起落，但大招不會再變回慢的
  if (!g.keen && g.heat >= H.keen) {
    g.keen = true;
    say2(g, 'keen');
  }
}

export function rest(g, chained) {
  const b = g.boss,
    [lo, hi] = CFG.boss.gap[b.bar];
  b.gap = chained
    ? 0
    : (lo + g.rnd() * (hi - lo)) * (b.target === 'player' ? tempo(g, 'gap') * heroGap(g) : 1) +
      (party(g).some(a => a.state === 'bound' && !a.sealed) ? CFG.bind.wait : 0);
  set(b, 'move', 0);
  b.next = chained ? b.queue.shift() : b.next || plan(g);
  if (chained) b.chain++;
}

function plan(g) {
  // 決定下一招，或一整段連招
  const b = g.boss,
    list = CFG.boss.combos[b.bar].filter(c => c.every(k => usable(g, k)));
  // 只有 ?dev=1 的檢查會設，用過就清掉
  if (g.forceNext) {
    const k = g.forceNext;
    g.forceNext = null;
    b.forced = k;
    b.queue = [];
    b.chain = 0;
    return k;
  }
  // 血到了就一定出的連擊：哪一條血、剩幾成時出哪一招寫在 CFG.due
  const must = dueArt(g);
  if (must) {
    b.queue = [];
    b.chain = 0;
    return must;
  }
  // 第三條血：無光之影之後一定出一次花眠之擁
  if (b.then && usable(g, b.then)) {
    const k = b.then;
    b.then = null;
    b.queue = [];
    b.chain = 0;
    return k;
  }
  if (b.target === 'player' && list.length && g.rnd() < CFG.boss.combo[b.bar]) {
    const c = list[Math.floor(g.rnd() * list.length)];
    b.queue = c.slice(1);
    b.chain = 1;
    g.stats.combos++;
    return c[0];
  }
  b.queue = [];
  b.chain = 0;
  return choose(g);
}
export const opened = (g, sec) => sec * (keeps(g, 'resolve') ? OATH.parried : 1); // 立誓：信念不可動搖，彈反後的破綻較長
