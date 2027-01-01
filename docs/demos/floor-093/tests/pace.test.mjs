// 動態解析度：忽快忽慢維持 100%，真的太重才降，順了調回
import test from 'node:test';
import assert from 'node:assert/strict';
const { createPace, createQueue } = await import('../core/pace.mjs');
const { seeded } = await import('./bots.mjs');

// cost(scale, 秒, 亂數) 回傳這一格的毫秒；回傳倍率的歷程與平均 FPS
function play(sec, cost, on = true, seed = 7) {
  const rnd = seeded(seed),
    log = [];
  let scale = 1,
    t = 0,
    n = 0,
    sum = 0;
  const p = createPace({
    on,
    now: 0,
    apply: k => {
      scale = k;
      log.push([t / 1000, k]);
    },
  });
  while (t < sec * 1000) {
    const ms = cost(scale, t / 1000, rnd);
    t += ms;
    n++;
    if (t > 20000) sum += ms;
    else n = 0;
    p.sample(t, ms);
  }
  return { scale, log, low: Math.min(1, ...log.map(x => x[1])), fps: (n / sum) * 1000, p };
}
const vsync = ms => Math.max(16.7, ms);

const jitter = p => (k, t, r) => (r() < p ? 33.4 : 16.7);
test('忽快忽慢（每秒約 3 到 5 格掉到 33 ms）：5 分鐘都維持 100%', () => {
  for (const p of [0.05, 0.1]) for (let s = 1; s <= 4; s++) assert.equal(play(300, jitter(p), true, s).low, 1, `${p} seed ${s}`);
});
test('降過之後，還有零星掉格也調得回來', () => {
  const j = jitter(0.05);
  assert.equal(play(200, (k, t, r) => (t < 20 ? 40 : j(k, t, r))).scale, 1);
});
test('穩定的 60 與 120 FPS 都不降', () => {
  for (const ms of [16.7, 8.3]) assert.equal(play(60, () => ms).low, 1);
});
test('全解析度要 26 ms（約 38 FPS）：會降，但不會一路降到底', t => {
  const r = play(300, k => vsync(4 + 22 * k * k));
  assert.ok(r.low < 1 && r.low >= 0.8, '最低 ' + r.low);
  assert.ok(r.fps > 45, 'FPS ' + r.fps);
  t.diagnostic(`最低倍率 ${r.low}、平均 ${r.fps.toFixed(0)} FPS、改了 ${r.log.length} 次`);
});
test('一次只降一級；負擔消失後調回 100%', () => {
  // 2026-12-25 改過情境：原本不管幾成都是 40 ms，那是「降了沒用」，現在會直接還原（見下面 30 FPS 那條）。改成降了會變快，斷言沒有動
  const r = play(150, (k, t) => (t < 20 ? 14 + 26 * k * k : 16.7));
  let was = 1;
  for (const [, k] of r.log) {
    assert.ok(Math.abs(k - was) < 0.101);
    was = k;
  }
  assert.equal(r.low, 0.6);
  assert.equal(r.scale, 1);
});
test('關閉時不動；reset 之後不拿舊的格子來算', () => {
  assert.equal(play(30, () => 40, false).log.length, 0);
  let n = 0;
  const p = createPace({ now: 0, apply: () => n++ });
  for (let i = 0; i < 80; i++) p.sample(i * 40, 40);
  p.reset(3200);
  for (let i = 1; i < 400; i++) p.sample(3200 + i * 16.7, 16.7);
  assert.equal(n, 0);
});
// iPhone 的低耗電模式把網頁鎖在每秒 30 格：顯示卡明明很閒，降解析度只會變糊
test('更新率被鎖在 30 FPS：發現降了沒用就還原，不會整場都糊', () => {
  let blur = 0,
    t = 0;
  const r = play(300, k => {
    if (k < 1) blur += 33.3;
    t += 33.3;
    return 33.3;
  });
  assert.equal(r.scale, 1);
  assert.ok(blur < 20000, `五分鐘裡有 ${(blur / 1000).toFixed(0)} 秒是糊的`);
});
test('降到底還是偏慢，但比原本快得多：留在最低，不還原', () => {
  const r = play(120, k => vsync(6 + 60 * k * k));
  assert.equal(r.scale, 0.6);
});

// 假的顯示卡：每一格要畫 draw 毫秒，一格畫完才畫下一格
function card(draw) {
  let t = 0,
    free = 0;
  const gl = {
    SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, SIGNALED: 3,
    draw,
    kept: 0, lost: false,
    fenceSync() {
      if (gl.lost) return null;
      gl.kept++;
      return { end: (free = Math.max(free, t) + gl.draw) };
    },
    deleteSync: () => gl.kept--,
    flush() {},
    getSyncParameter: f => (!gl.lost && t >= f.end ? 3 : 4),
  };
  const queue = createQueue(gl, { now: () => t });
  // 螢幕每 slot 毫秒更新一次，跑 n 次。回傳畫了幾格、最久的一格從開始到畫完幾毫秒
  const run = (n, slot = 1000 / 120) => {
    let drawn = 0,
      worst = 0;
    for (let i = 0; i < n; i++, t += slot) {
      if (queue.full()) continue;
      queue.sent();
      drawn++;
      worst = Math.max(worst, free - t);
    }
    return { drawn, worst };
  };
  return { gl, queue, run };
}

test('排隊：畫得完的時候一格都不少', () => {
  assert.equal(card(7).run(600).drawn, 600, '120 Hz 的電腦，一格 7 毫秒');
  assert.equal(card(12).run(600, 1000 / 60).drawn, 600, '60 Hz 的螢幕，一格 12 毫秒');
});

test('排隊：畫不完的時候最多排三格，顯示卡也沒有閒著', () => {
  const c = card(10),
    r = c.run(1200); // 十秒
  assert.ok(r.worst <= 30.1, `最久 ${r.worst.toFixed(1)} 毫秒`);
  assert.ok(r.drawn >= 980, `十秒畫了 ${r.drawn} 格，顯示卡最多 1000 格`);
  assert.ok(c.gl.kept <= 3, '記號有收掉');
});

test('排隊：顯示卡重設之後不會一直等，畫面會回來', () => {
  const c = card(10);
  c.run(60);
  c.gl.lost = true;
  assert.ok(c.run(60).drawn > 20, '半秒內就繼續畫');
  c.gl.lost = false;
  assert.ok(c.run(120).drawn > 90);
});
