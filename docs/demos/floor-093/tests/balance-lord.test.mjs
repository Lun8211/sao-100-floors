// 難度：照層主真實紀錄打的模擬玩家（human-bot.mjs）打 60 場。要跑半分鐘左右，所以單獨一個檔案，和 balance.test.mjs 平行跑
import test from 'node:test';
import assert from 'node:assert/strict';
import { chances, LORD, playHuman } from './human-bot.mjs';
import { C } from './finale-bots.mjs';

// 模擬玩家一直比層主弱：層主 27 場贏 25 場。所以這個數字不是層主的勝率，只用來發現「改了規則，難度突然差很多」。
// GOAL 是最近六場的紀錄（human-bot.mjs 的 LORD）量出來的：640 場 39%。**換一份紀錄，這個值也要重量**，和規則壞掉是兩回事：
// 同一套規則，用第 13～24 場的紀錄打是 41%，用第 22～25 場的是 74%。加上「認真後，放劍技時被打中沒有上限」（CFG.player.bare）之後，74 → 44%。
// 2026-12-30 換成第 22～27 場的紀錄、busy 0.6 → 0.5，重量是 39%。規則沒有變，容許的範圍也沒有變
// 同一天最重 2.9 → 2.7 倍、貪刀 1.5 → 1.65 倍：39 → 41%（同一批種子各 640 場）
// 60 場的抽樣誤差約 6 個百分點，容許上下 17。要看準一點用 tools/lab/human-sim.mjs，而且要拿同一批種子比改前改後
const GAMES = 60,
  GOAL = 41,
  spread = q => ((Math.imul(q, 2654435761) >>> 0) % 2147483000) + 1;
test(`照層主紀錄打的玩家，通關率在 ${GOAL}% 上下`, () => {
  const was = C.CFG.raid.on,
    table = chances(LORD, 1);
  let n = 0;
  C.CFG.raid.on = true;
  try {
    for (let q = 1; q <= GAMES; q++) if (playHuman(table, spread(q)).over === 'win') n++;
  } finally {
    C.CFG.raid.on = was;
  }
  const rate = (n / GAMES) * 100;
  assert.ok(Math.abs(rate - GOAL) <= 17, `${rate.toFixed(0)}%`);
});
