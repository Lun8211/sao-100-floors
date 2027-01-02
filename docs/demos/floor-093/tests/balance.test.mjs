// 難度：模擬玩家各打 60 場，不等於真人。要跑一分鐘左右，所以單獨一個檔案，和其他規則測試平行跑
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
const { play, PEOPLE, C } = await import('./finale-bots.mjs');

// 層主 2026-12-28 定的通關率：新手 25%、一般 40%、熟練 60%（四十八人、照真人的限制量）。
// 之前的門檻（新手六分之一以上、熟練四分之三以上）是舊的難度，跟著換掉。
// 60 場的抽樣誤差約 6 個百分點，所以容許上下 17；要看準一點，用 tools/lab/tune.sh 每種打幾百場
const GAMES = 60,
  GOAL = { novice: 25, normal: 40, skilled: 60 },
  rate = {},
  was = C.CFG.raid.on;
C.CFG.raid.on = true;
after(() => (C.CFG.raid.on = was));
// 種子打散：亂數產生器遇到連號的種子，每場開頭會很像，一整批一起偏
const spread = q => ((Math.imul(q, 2654435761) >>> 0) % 2147483000) + 1;
for (const [who, goal] of Object.entries(GOAL))
  test(`${{ novice: '新手', normal: '一般', skilled: '熟練' }[who]}的通關率在 ${goal}% 上下`, () => {
    let n = 0;
    for (let q = 1; q <= GAMES; q++) if (play(PEOPLE[who], spread(q)).over === 'win') n++;
    rate[who] = (n / GAMES) * 100;
    assert.ok(Math.abs(rate[who] - goal) <= 17, `${rate[who].toFixed(0)}%`);
  });
test('越熟練贏得越多', () => {
  assert.ok(rate.skilled > rate.novice + 12, JSON.stringify(rate));
});
