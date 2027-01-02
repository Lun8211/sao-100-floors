// Switch「接力」的規則（boss/rules/relay.mjs）：交棒、頂著、接棒、連攜。層主 2026-12-28 選的做法。
import test from 'node:test';
import assert from 'node:assert/strict';
const C = await import('../boss/rules/combat.mjs'),
  { CFG, press, release, step, newGame, canSwitch, cueing, dist } = C,
  T = 1 / 60,
  R = CFG.relay;
const lehmer = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
// 她正對著玩家出一招；bar 是第幾條血（0 起算）
function cast(move, { bar = 1, seed = 7, d = 2.6 } = {}) {
  const g = newGame(lehmer(seed));
  Object.assign(g.boss, { bar, hp: 9e5, max: 9e5, state: 'move', t: 0, gap: 0, x: 0, z: 0, f: 0, next: move, forced: move, opening: false, then: null });
  Object.assign(g.player, { x: 0, z: d, f: Math.PI });
  Object.assign(g.ally, { x: 4.5, z: 3.5 });
  Object.assign(g.ally2, { x: -5, z: 4 });
  g.duelled = [1, 2];
  g.arts = Object.fromEntries(CFG.due.map(q => [q.bar + q.k, 2]));
  for (let i = 0; i < 200 && g.boss.state !== 'tele'; i++) step(g, T);
  return g;
}
const run = (g, sec, each) => {
  for (let i = 0; i < Math.round(sec / T) && !g.over; i++) if (each?.(g) === 'stop') return;
    else step(g, T);
};
const seen = (g, type) => g.extra.filter(e => e.type === type);
// 彈開她這一劍
function parry(g) {
  const b = g.boss;
  while (b.state === 'tele' && b.dur - b.t > 0.1) step(g, T);
  press(g, 'guard');
  while (b.state === 'tele') step(g, T);
  release(g, 'guard');
}
// 交棒之後，等到隊友彈開她
function toCue(g) {
  run(g, 9, g => (cueing(g) ? 'stop' : null));
  assert.ok(cueing(g), '隊友沒有彈開她');
}

test('交棒：玩家往斜後方滑開，隊友從身邊衝到她面前，落劍時她還沒站穩', () => {
  const g = cast('salute');
  parry(g);
  const from = { x: g.player.x, z: g.player.z },
    r0 = dist(g.player, g.boss),
    hp = g.boss.hp;
  press(g, 'switch');
  assert.equal(g.boss.target, 'ally');
  let near = 9,
    at = null;
  run(g, R.out.hit + 0.05, g => {
    near = Math.min(near, Math.hypot(g.ally.x - from.x, g.ally.z - from.z));
    if (at === null && seen(g, 'relayHit').length) at = g.boss.state;
  });
  assert.ok(near < 1.6, `隊友離玩家原本的位置 ${near.toFixed(1)} 公尺`);
  assert.ok(dist(g.ally, g.boss) < 2.4, `隊友離她 ${dist(g.ally, g.boss).toFixed(1)} 公尺`);
  assert.equal(seen(g, 'relayHit').length, 1);
  assert.equal(at ?? g.boss.state, 'stagger');
  assert.ok(g.boss.hp < hp - R.out.dmg, '那一劍要打進破綻');
  run(g, 0.2);
  assert.ok(dist(g.player, g.boss) > r0 + 2, `玩家退到 ${dist(g.player, g.boss).toFixed(1)} 公尺`);
  // 往旁邊讓開，不是筆直往後
  const turn = Math.abs(Math.atan2(g.player.x - g.boss.x, g.player.z - g.boss.z) - Math.atan2(from.x - g.boss.x, from.z - g.boss.z));
  assert.ok(turn > 0.12, `只偏了 ${turn.toFixed(2)}`);
});
test('交棒：剛彈開就按，隊友那一劍比較重', () => {
  const dealt = wait => {
    const g = cast('salute');
    parry(g);
    run(g, wait);
    press(g, 'switch');
    run(g, R.out.hit + 0.05);
    return seen(g, 'relayHit')[0].dmg;
  };
  assert.ok(dealt(0.05) > dealt(0.7) * 1.2);
});
test('接棒：隊友彈開她時亮圈；按 Switch 衝回她面前，整招劍技都打進破綻', () => {
  for (const id of Object.keys(CFG.skills)) {
    const g = cast('salute');
    g.lastSkill = id;
    parry(g);
    press(g, 'switch');
    toCue(g);
    assert.ok(canSwitch(g));
    // 站到很遠的地方也接得回來
    Object.assign(g.player, { x: g.boss.x + 9, z: g.boss.z + 3 });
    const hits = CFG.skills[id].hits.length,
      was = g.stats.skills[id].hit;
    press(g, 'switch');
    assert.equal(g.boss.target, 'player');
    assert.equal(g.player.state, 'skill');
    let first = null;
    run(g, CFG.skills[id].t + 0.5, g => {
      if (first === null && g.player.hitN) first = [dist(g.player, g.boss), g.boss.state];
    });
    assert.ok(first[0] < 2.6 && first[1] === 'stagger', `${id}：第一劍落下時離她 ${first[0].toFixed(1)} 公尺，她在 ${first[1]}`);
    assert.equal(g.stats.skills[id].hit - was, hits, `${id} 要每一劍都打中`);
    assert.ok(!g.ally.tank);
  }
});
// 層主 2026-12-28：「目前切換是強制使用四方水平斬是否有辦法自己選擇使用的劍技？」原本只有離她 3.4 公尺以上按才算，改成遠近都算
test('接棒：亮圈時按哪一招劍技，就用那一招衝回去，遠近都一樣；只按 Switch 沿用上一招', () => {
  for (const id of Object.keys(CFG.skills))
    for (const away of [1.9, 9]) {
      const g = cast('salute');
      g.lastSkill = id === 'horizontal_square' ? 'slant' : 'horizontal_square';
      parry(g);
      press(g, 'switch');
      toCue(g);
      Object.assign(g.player, { x: g.boss.x + away, z: g.boss.z, state: 'free' });
      const was = g.stats.skills[id].hit;
      press(g, 'skill', id);
      assert.equal(g.player.skill, id);
      assert.equal(g.boss.target, 'player');
      assert.ok(!g.ally.tank);
      assert.equal(g.lastSkill, id, '下一次只按 Switch，就沿用這一招');
      run(g, CFG.skills[id].t + 0.5);
      assert.equal(g.stats.skills[id].hit - was, CFG.skills[id].hits.length, `${id}（離 ${away} 公尺）要每一劍都打中`);
    }
  // 沒有亮圈的時候，劍技照常出，她還是對著隊友
  const n = cast('salute');
  parry(n);
  press(n, 'switch');
  run(n, R.out.hit + 0.1);
  assert.equal(cueing(n), false);
  Object.assign(n.player, { x: n.boss.x + 2, z: n.boss.z, state: 'free' });
  press(n, 'skill', 'slant');
  step(n, T);
  assert.equal(n.boss.target, 'ally', '她還是對著隊友');
});
// 層主 2026-12-28 同意：短招一下重、打完早一點能動，長招總傷害最高。四招都值得選
test('接棒的四招：越長的打越多，但不超過短招的兩倍；她站不穩的時間一樣長，短招打完還有空檔', () => {
  const S = Object.entries(CFG.skills).map(([id, k]) => {
    const g = cast('salute');
    parry(g);
    press(g, 'switch');
    toCue(g);
    const was = g.stats.skills[id].dealt;
    press(g, 'skill', id);
    const open = g.boss.dur - g.boss.t;
    let t = 0;
    while (g.player.state === 'skill') {
      step(g, T);
      t += T;
    }
    return { id, len: k.t, open, dealt: g.stats.skills[id].dealt - was, left: g.boss.state === 'stagger' ? g.boss.dur - g.boss.t : 0 };
  }).sort((a, b) => a.len - b.len);
  const [short] = S,
    long = S.at(-1);
  assert.equal(long.id, 'horizontal_square');
  assert.ok(long.dealt > S.at(-2).dealt && long.dealt < short.dealt * 2, S.map(q => `${q.id} ${q.dealt.toFixed(0)}`).join('、'));
  for (const q of S) assert.ok(Math.abs(q.open - R.in.open) < 0.05, `${q.id} 她站不穩 ${q.open.toFixed(2)} 秒`);
  assert.ok(short.left > 0.5, `斜斬打完，她還站不穩 ${short.left.toFixed(2)} 秒`);
});
test('連攜：四次之後兩個人一起斬，接著要隔一陣子；沒接到就重算', () => {
  const g = cast('salute');
  parry(g);
  press(g, 'switch');
  assert.equal(g.relay.n, 1);
  toCue(g);
  press(g, 'switch');
  assert.equal(g.relay.n, 2);
  // 劍技打完的硬直：馬上又可以交棒，換另一位隊友
  run(g, 3, g => (canSwitch(g) ? 'stop' : null));
  assert.ok(C.skillDone(g.player));
  press(g, 'switch');
  assert.equal(g.relay.n, 3);
  assert.equal(g.boss.target, 'ally2', '兩名隊友輪流');
  toCue(g);
  const hp = g.boss.hp;
  press(g, 'switch');
  const [e] = seen(g, 'relayIn').slice(-1);
  assert.ok(e.both);
  run(g, 2.4);
  assert.ok(seen(g, 'relayHit').some(q => q.both && q.hit), '隊友也要打中');
  assert.ok(hp - g.boss.hp > 60);
  assert.ok(g.cooldown > R.rest - 3.5);
  g.switchT = 1;
  assert.equal(canSwitch(g), false, '剛一起斬完');
  // 沒接到
  const m = cast('salute');
  parry(m);
  press(m, 'switch');
  toCue(m);
  run(m, R.cue + 0.1);
  assert.equal(cueing(m), false);
  assert.equal(m.relay.n, 0);
  assert.equal(seen(m, 'relayMiss').length, 1);
});
test('每一條血、她出的每一招之後交棒，隊友都接得到第一劍，不會憑空少一招', () => {
  for (const bar of [0, 1, 2])
    for (let s = 1; s <= 12; s++) {
      const g = cast('salute', { bar, seed: s });
      parry(g);
      press(g, 'switch');
      toCue(g);
      assert.ok(g.time < 12);
    }
});
test('單挑、十三劍、主根浮起時照原本的做法，不會衝過去', () => {
  const g = cast('salute');
  Object.assign(g.boss, { state: 'root', t: 0, dur: 12, locked: true, rootHp: 99, rootMax: 99 });
  press(g, 'switch');
  assert.ok(g.ally.tank && !g.ally.dash);
  assert.equal(g.relay.n, 0);
  assert.equal(g.boss.state, 'root');
});
test('衝到一半有人睡著：停下來，不會睡著還往前滑', () => {
  const g = cast('salute');
  parry(g);
  press(g, 'switch');
  run(g, 0.1);
  g.ally.state = 'sleep';
  const at = { x: g.ally.x, z: g.ally.z };
  g.ally.sleepT = 20;
  run(g, 0.4);
  assert.ok(Math.hypot(g.ally.x - at.x, g.ally.z - at.z) < 0.01);
});
