// 新被動「反英雄」與四招連擊：終局、斷想、櫻滅、終末（層主 2026-12-25）
import test from 'node:test';
import assert from 'node:assert/strict';
import './three-stub.mjs';
const { C } = await import('./finale-bots.mjs'),
  { CFG, FINALE, newGame, nextBar, step, press, release, aheadArt, hitsOf, lengthOf, canSwitch, dueArt } = C;
const { abs } = Math,
  T = 1 / 60,
  ARTS = ['endgame', 'reverie', 'sakura', 'demise'];
// 直接跳到第四階段的對劍（或第三條血），她站在玩家面前
const ready = (bar = 3) => {
  const g = newGame(() => 0.5);
  for (let i = 0; i < Math.min(bar, 2); i++) nextBar(g);
  if (bar === 3) {
    Object.assign(g.boss, {
      bar: 3, hp: CFG.boss.hp[3], max: CFG.boss.hp[3], locked: false, fin: { phase: 'done', n: 13, t: 0 },
    });
    g.path = [];
  }
  Object.assign(g.boss, {
    state: 'move', x: 0, z: 0, f: 0, gap: 0, target: 'player', queue: [], chain: 0,
    next: bar === 3 ? 'chop' : 'refuse',
    then: null, opening: false,
  });
  Object.assign(g.player, { x: 0, z: 2.6, f: Math.PI });
  for (const a of [g.ally, g.ally2]) Object.assign(a, { x: 12, z: -10 });
  g.log = [];
  return g;
};
const tick = (g, each) => {
  each?.(g);
  step(g, T);
  g.events.length = 0;
  g.log.push(...g.extra);
  g.extra.length = 0;
};
const barOf = k => (k === 'reverie' ? 2 : 3);
// 出這一招，從頭打到她收招
const use = (k, each, sec = 12) => {
  const g = ready(barOf(k));
  g.boss.next = g.boss.forced = k;
  for (let i = 0; i < 60 && g.boss.state !== 'art'; i++) tick(g);
  assert.equal(g.boss.art?.k, k);
  for (let i = 0; i < sec * 60 && !g.over && g.boss.state === 'art'; i++) tick(g, each);
  return g;
};
const cuts = g => g.log.filter(e => e.type === 'cut4');
// 每個亮圈貼上的時候按格擋；keep：按住不放
const parry = (g, only = () => true) => {
  const [h] = aheadArt(g.boss, 1);
  if (h && h.left < 0.1 && h.left > 0.1 - T * 1.5 && only(h)) {
    release(g, 'guard');
    Object.assign(g.player, { state: 'free' });
    g.player.guardEnd = -9;
    press(g, 'guard');
  } else if (g.player.state === 'guard' && g.player.t > 0.12) release(g, 'guard');
};

test('劍數照層主要的：五、三、八、十六連擊', () => {
  assert.deepEqual(
    ARTS.map(k => hitsOf(k).length),
    [5, 3, 8, 16],
  );
});
test('每一串的第一劍，亮圈都至少提早 0.8 秒看得到', () => {
  for (const k of ARTS)
    for (const h of hitsOf(k)) if (h.lead) assert.ok(h.t / (1 + CFG.hero.rate * CFG.hero.most) >= 0.8, `${k} ${h.t}`);
  // 終末墜落前，落點要先停住，留時間跑出去
  const m = CFG.moves.demise;
  assert.ok(hitsOf('demise').at(-1).t - m.rise >= 0.8 * 2);
  assert.ok(m.lock < hitsOf('demise').at(-1).t);
});
test('連擊很快：同一串裡每一劍隔不到 0.2 秒', () => {
  for (const k of ['endgame', 'sakura', 'demise'])
    for (const [, n, gap] of CFG.moves[k].strings) if (n > 1) assert.ok(gap < 0.2, k);
});
test('站著不動，每一串都會被打中，每一劍都扣血', () => {
  for (const k of ARTS) {
    const g = use(k, g => {
      g.player.hp = 100;
    });
    assert.ok(
      cuts(g).every(e => e.r === 'hit'),
      `${k} ${cuts(g).map(e => e.r)}`,
    );
    // 結果頁一劍算一劍（層主 2026-12-25：寫「終末 4 次」看起來像四連擊）
    assert.equal(g.stats.moves[k].hit, hitsOf(k).length, k);
    assert.equal(g.stats.moves[k].n, hitsOf(k).length, k);
  }
});
test('彈準每一串的第一劍，整招都不扣血；最後一擊彈開有大破綻', () => {
  for (const k of ARTS) {
    const g = use(k, parry);
    assert.ok(
      cuts(g).every(e => e.r === 'parry'),
      `${k} ${cuts(g).map(e => e.r)}`,
    );
    assert.equal(g.player.hp, 100, k);
    assert.equal(g.stats.moves[k].parry, hitsOf(k).length, `${k} 的彈反要算每一劍`);
    assert.equal(g.boss.state, 'stagger', k);
    assert.ok(g.boss.dur >= CFG.moves[k].parried - 1e-9);
  }
});
test('一直舉著劍擋得住，但會扣血，比被打中少很多', () => {
  for (const k of ARTS) {
    const g = use(k, g => {
        if (g.player.state === 'free') press(g, 'guard');
      }),
      s = g.stats.moves[k];
    assert.equal(s.hit, 0, k);
    assert.ok(s.guard >= 1, k);
    assert.ok(g.player.hp < 97 && g.player.hp > 25, `${k} 剩 ${g.player.hp.toFixed(0)}`);
  }
});
test('站在原地挨完一整招不會從滿血直接倒下，除非是終末', () => {
  for (const k of ['endgame', 'reverie', 'sakura']) assert.ok(use(k).player.hp > 0, k);
});
test('斷想：範圍巨大，退到八公尺外還是打得到', () => {
  const g = use('reverie', g => {
    g.player.hp = 100;
    Object.assign(g.player, { x: 0, z: 8 });
  });
  assert.ok(cuts(g).every(e => e.r === 'hit'));
});
test('櫻滅：越打越高，浮在半空時不能走也不能閃，只能舉劍；彈開就不會被打上天', () => {
  let top = 0,
    stuck = true,
    can = false;
  const g = use('sakura', g => {
    const p = g.player;
    p.hp = 100;
    top = Math.max(top, p.air ?? 0);
    if ((p.air ?? 0) > 0.5) {
      press(g, 'dodge', 'back');
      if (p.state === 'dodge') stuck = false;
      if (p.state === 'free') press(g, 'guard');
      // 只是舉著，不算彈反
      p.fresh = false;
      can ||= p.state === 'guard';
    }
  });
  assert.ok(top > 1.5, `最高 ${top.toFixed(2)}`);
  assert.ok(stuck, '浮空時閃得掉');
  assert.ok(can, '浮空時舉不了劍');
  // 打完會落回地面
  for (let i = 0; i < 90; i++) tick(g);
  assert.equal(g.player.air, 0);
  let low = 0;
  use('sakura', g => {
    parry(g);
    low = Math.max(low, g.player.air ?? 0);
  });
  assert.equal(low, 0);
});
// 層主 2026-12-29（第 24 場）：前七劍全中、被打上天，最後一刀卻還彈得開，等於前面白挨也沒關係
test('櫻滅：已經被打到空中，最後一刀按得再準也只算格擋；沒有離地、或彈開第二串落回地面，照樣彈得開', () => {
  const end = only => {
      const marks = [];
      let hurt = 0;
      const g = use('sakura', g => {
          // 上一步扣了多少，只看最後一刀
          if (g.boss.art.n >= hitsOf('sakura').length) hurt = Math.max(hurt, 100 - g.player.hp);
          g.player.hp = 100;
          const [h] = aheadArt(g.boss, 1);
          if (h?.last && h.left < 0.9) marks.push(h.shut);
          parry(g, only);
        }),
        L = cuts(g);
      return { r: L.at(-1).r, air: L.at(-1).air, state: g.boss.state, marks, hurt };
    },
    up = end(h => h.last),
    back = end(h => h.n > 0),
    clean = end(() => true);
  assert.ok(up.air > 1.2, `只有 ${up.air.toFixed(2)} 公尺高`);
  assert.equal(up.r, 'guard');
  assert.notEqual(up.state, 'stagger', '沒彈開，她卻露出破綻');
  assert.ok(up.hurt > 5, '擋住也要扣血');
  for (const o of [back, clean]) {
    assert.equal(o.r, 'parry');
    assert.equal(o.state, 'stagger');
    assert.ok(o.air < 0.18);
  }
  // 亮圈說的要和規則一樣：還看得到圈的這段時間，從頭到尾都標著彈不開（或從頭到尾都沒標）
  assert.ok(up.marks.length > 20 && up.marks.every(Boolean), '在空中，亮圈卻沒有標成彈不開');
  assert.ok(back.marks.length > 20 && !back.marks.some(Boolean) && !clean.marks.some(Boolean), '彈得開，亮圈卻標成彈不開');
});
test('櫻滅：最後一劍她真的衝到空中的人面前，之後落回地面', () => {
  let air = 0,
    near = 9;
  const g = use('sakura', g => {
    g.player.hp = 100;
    air = Math.max(air, g.boss.air);
    if (g.boss.art?.t > 4.28 && g.boss.art.t < 4.31) near = Math.hypot(g.boss.x - g.player.x, g.boss.z - g.player.z);
  });
  assert.ok(air > 1.2, `她最高 ${air.toFixed(2)}`);
  assert.ok(near < 2, `離人 ${near.toFixed(2)}`);
  assert.equal(g.boss.air, 0);
});
// 站到圈外 r 公尺：起飛前不扣血，鎖定之後才移過去；up 是一直舉著劍
const outside = (r, up = false) => {
  let lock = null;
  const g = use('demise', g => {
    const p = g.player,
      q = g.boss.art;
    if (q.t < CFG.moves.demise.rise) p.safe = 1;
    p.hp = Math.max(p.hp, q.t < CFG.moves.demise.lock + 0.3 ? 100 : 0);
    if (q.t > CFG.moves.demise.lock && q.mark) {
      lock ??= { ...q.mark };
      Object.assign(p, { x: lock.x + r, z: lock.z, state: up ? p.state : 'free' });
      if (up && p.state === 'free') press(g, 'guard');
    }
    if (q.t > CFG.moves.demise.rise + 0.6 && q.t < CFG.moves.demise.lock) assert.ok(C.aloft(g.boss), '在天上應該打不到');
  });
  // 震波還要滾一會
  for (let i = 0; i < 90; i++) tick(g);
  return g;
};
test('終末的最後一擊範圍巨大：跑出圈外也會被震波掃到，舉著劍就擋得住，二十公尺外才沒事', () => {
  const m = CFG.moves.demise;
  assert.ok(m.shock.r >= 18);
  const far = outside(12);
  assert.ok(far.player.hp < 100, '十二公尺外也掃得到');
  assert.ok(far.log.some(e => e.type === 'waved' && e.who === 'player' && e.r === 'hit'));
  assert.equal(outside(12, true).player.hp, 100, '舉著劍不扣血');
  assert.equal(outside(m.shock.r + 1).player.hp, 100);
  assert.ok(outside(0.5).player.hp < far.player.hp, '圈裡最痛');
  // 震波是往外滾的：離得越遠越晚到
  const when = r => {
    const g = outside(r);
    return g.log.findIndex(e => e.type === 'waved' && e.who === 'player');
  };
  assert.ok(when(6) > 0 && when(16) > 0);
});
// 層主 2026-12-25：這些招未來要面對 48 人的團，範圍至少要一次涵蓋兩組三人小隊或一組六人隊；終末的前 15 劍是對一個人，只有最後一擊範圍巨大
const FORMS = {
  // 她站在 (0, 0) 面向 +z，單位公尺
  一組六人: [
    [-2.5, 3],
    [0, 2.6],
    [2.5, 3],
    [-3.5, 6],
    [0, 6.5],
    [3.5, 6],
  ],
  兩組三人: [
    [-5, 2.5],
    [-6.5, 4.5],
    [-4, 5],
    [5, 2.5],
    [6.5, 4.5],
    [4, 5],
  ],
};
test('終局、斷想、櫻滅：每一劍都一次蓋住六個人的陣形', () => {
  for (const k of ['endgame', 'reverie', 'sakura'])
    for (const L of [CFG.moves[k], { ...CFG.moves[k], ...CFG.moves[k].last }])
      for (const [form, men] of Object.entries(FORMS))
        for (const [x, z] of men) {
          const far = Math.hypot(x, z),
            off = (Math.abs(Math.atan2(x, z)) * 180) / Math.PI;
          assert.ok(far <= L.reach && off <= L.half, `${k} 掃不到${form}的 (${x}, ${z})`);
        }
});
test('終末的前 15 劍只打一個人，其他三招會掃到站在範圍裡的隊友；隊友不會因此倒下', () => {
  for (const k of ARTS) {
    const low = { ally: 100, ally2: 100 },
      g = use(k, g => {
        g.player.hp = 100;
        // 隊友一左一右站在範圍裡
        [g.ally, g.ally2].forEach((a, i) => {
          Object.assign(a, {
            x: g.boss.x + Math.sin(g.boss.f + (i ? 0.9 : -0.9)) * 5,
            z: g.boss.z + Math.cos(g.boss.f + (i ? 0.9 : -0.9)) * 5,
          });
          low[a.who] = Math.min(low[a.who], a.hp);
        });
      }),
      swept = g.log.filter(e => e.type === 'swept'),
      n = hitsOf(k).length;
    if (k === 'demise')
      assert.ok(
        swept.every(e => e.last),
        '前 15 劍不該掃到隊友',
      );
    else assert.equal(swept.length, n * 2, `${k} 每一劍都掃到兩個人`);
    assert.ok(low.ally > 0 && low.ally2 > 0 && ![g.ally, g.ally2].some(a => a.dead || a.state === 'sleep'), k);
  }
});
test('前一串被打中，下一串來之前還來得及舉劍', () => {
  for (const k of ['sakura', 'demise', 'endgame']) {
    const g = use(k, g => {
        const p = g.player,
          first = hitsOf(k).findIndex(h => h.end);
        p.hp = 100;
        // 第一串打完才開始按住格擋
        g.input.guard = g.boss.art.n > first;
        p.fresh = false;
      }),
      L = cuts(g),
      second = hitsOf(k).findIndex((h, i) => i && h.lead);
    assert.equal(L[0].r, 'hit', k);
    assert.equal(L[second].r, 'guard', `${k} 的第二串：${L.map(e => e.r).join(' ')}`);
  }
});
test('四招的節奏：同一串裡連著來；終末十五劍之間沒有停頓', () => {
  const t = hitsOf('demise').map(h => h.t);
  for (let i = 1; i < 15; i++) assert.ok(t[i] - t[i - 1] <= 0.3, `第 ${i} 劍之後停了 ${(t[i] - t[i - 1]).toFixed(2)} 秒`);
  // 越來越快：後五劍的間隔比前五劍短
  assert.ok(t[14] - t[10] < t[4] - t[0]);
});
// 層主 2026-12-25：四招可以放兩招到前面的階段；終局保證出一次；終末必須是第四階段才會打出
test('四招分到各階段，越後面劍數越多；終末只有第四階段', () => {
  const at = k => CFG.due.filter(d => d.k === k).map(d => d.bar);
  assert.deepEqual([at('reverie'), at('endgame'), at('sakura'), at('demise')], [[1], [2, 3], [3], [3]]);
  for (const bar of [0, 1, 2]) assert.ok(!('demise' in CFG.boss.pick[bar]) && !CFG.boss.combos[bar].flat().includes('demise'));
  // 第一條血還在學基本的，不放
  assert.ok(!CFG.due.some(d => d.bar === 0));
  // 每個階段第一次遇到的連擊，劍數比前一個階段多
  const first = [1, 2, 3].map(bar => hitsOf(CFG.due.filter(d => d.bar === bar).at(-1).k).length);
  assert.ok(first[0] < first[1] && first[1] < first[2], String(first));
});
test('十三劍打完，對劍的第一招一定是終局；主根斷了之後比較快、比較重', () => {
  const g = ready(3);
  g.boss.hp = g.boss.max;
  assert.equal(dueArt(g), 'endgame');
  const cast = bar => {
    const g = ready(bar);
    g.boss.next = g.boss.forced = 'endgame';
    for (let i = 0; i < 90 && g.boss.state !== 'art'; i++) tick(g);
    return g.boss.art;
  };
  const [early, late] = [cast(2), cast(3)];
  assert.ok(early.rate < late.rate && early.dmg < late.dmg, JSON.stringify([early.rate, late.rate]));
});
test('血打到了就一定出；出完之前她的血不會再往下掉', () => {
  for (const { k, bar, at, hold } of CFG.due) {
    const g = ready(bar);
    g.duelled = [1, 2];
    for (const d of CFG.due) if (d.bar === bar && d.at > at) g.arts[bar + d.k] = 2;
    g.boss.hp = g.boss.max * at;
    assert.equal(dueArt(g), k);
    let used = false;
    for (let i = 0; i < 60 * 12 && !(used && g.boss.state !== 'art'); i++)
      tick(g, g => {
        Object.assign(g.player, { hp: 100, safe: 1 });
        g.boss.hp = Math.max(g.boss.max * hold, g.boss.hp - 40);
        used ||= g.boss.art?.k === k;
      });
    assert.ok(used, k + ' 沒有出');
    assert.equal(g.arts[bar + k], 2);
  }
});
// 2026-12-25 檢查抓到：後面幾劍會把睡著的人一次次再打倒，救他要砍的樹根從 50 變成 170
test('第二、三階段：連擊途中把人打倒，她就收劍，只算倒下一次', async () => {
  const { captainPose } = await import('../boss/poses/poses.mjs');
  for (const [bar, k] of [
    [1, 'reverie'],
    [2, 'reverie'],
    [2, 'endgame'],
  ]) {
    const g = ready(bar),
      p = g.player;
    g.duelled = [1, 2];
    p.hp = 3;
    g.boss.next = g.boss.forced = k;
    for (let i = 0; i < 400 && !(g.boss.art === null && g.arts[bar + k]); i++) tick(g);
    const name = `第 ${bar + 1} 條血的${CFG.moves[k].name}`;
    assert.equal(p.state, 'sleep', name);
    assert.equal(p.sleeps, 1, name);
    assert.equal(p.rootMax, CFG.sleep.rootHp, name);
    assert.ok(cuts(g).length < hitsOf(k).length, `${name}沒有揮完`);
    assert.equal(g.boss.state, 'recover', name);
    // 一定要出的那一次算出過了，血才不會永遠停在那裡
    assert.equal(g.arts[bar + k], 2, name);
    assert.ok(g.log.some(e => e.type === 'artEnd'));
    // 收劍時從手上這一劍直接站好，不會跳到揮完之後的姿勢
    const [o] = captainPose(g.boss);
    assert.ok(Object.values(o).every(v => typeof v !== 'number' || Number.isFinite(v)) && o.act === 1, name);
  }
});
// 2026-12-25 檢查抓到：第二次以後的終局又被當成「還沒出完」，血的下限變回六成，打中她反而把血加回去
test('終局出完之後再出：她的血不會往上跳，也不會被擋在六成', () => {
  const g = ready(3),
    b = g.boss;
  for (const d of CFG.due) g.arts[d.bar + d.k] = 2;
  b.next = b.forced = 'endgame';
  const safe = g => {
    g.player.safe = 9;
  };
  for (let i = 0; i < 200 && !(b.art?.n >= 1); i++) tick(g, safe);
  assert.equal(b.art?.k, 'endgame');
  const before = (b.hp = b.max * 0.12);
  press(g, 'attack');
  for (let i = 0; i < 40 && b.state === 'art'; i++) tick(g, safe);
  assert.ok(b.hp < before, `${before.toFixed(0)} → ${b.hp.toFixed(0)}`);
});
// 只有第三、四階段隨機出的那幾次會遇到：一定要出的還沒出完時，血不會見底
test('她的血在連擊途中見底：連擊當場收掉，不會把大字與劍氣留在過場裡', () => {
  for (const [bar, k, next] of [
    [2, 'reverie', 'cough'],
    [3, 'endgame', 'pull'],
  ]) {
    const g = ready(bar),
      b = g.boss;
    g.duelled = [1, 2];
    for (const d of CFG.due) g.arts[d.bar + d.k] = 2;
    b.next = b.forced = k;
    // 閃得過每一劍，才出得了手
    const safe = g => {
      g.player.safe = 9;
    };
    for (let i = 0; i < 200 && !(b.art?.n >= 1); i++) tick(g, safe);
    assert.equal(b.state, 'art');
    b.hp = 0.5;
    press(g, 'attack');
    for (let i = 0; i < 60 && b.state === 'art'; i++) tick(g, safe);
    assert.equal(b.state, next, CFG.moves[k].name);
    assert.equal(b.art, null);
    assert.equal(g.log.filter(e => e.type === 'artEnd').length, 1);
  }
});
test('連擊途中不能 Switch', () => {
  const g = ready();
  g.boss.next = 'endgame';
  Object.assign(g.ally, { x: 1.5, z: 2.6 });
  for (let i = 0; i < 60 && g.boss.state !== 'art'; i++) tick(g);
  g.switchT = 1;
  assert.equal(canSwitch(g), false);
});
// 層主 2026-12-25：反英雄要靠換人歸零，但連擊打完之後，整段破綻都按不了 Switch
const HOWS = { 彈開: parry, 擋住: g => g.player.state === 'free' && press(g, 'guard'), 被打中: g => (g.player.hp = 100) };
test('連擊打完之後，不管彈開、擋住還是被打中，整段破綻都可以 Switch', () => {
  for (const k of ARTS)
    for (const [how, f] of Object.entries(HOWS)) {
      const g = use(k, f),
        after = g.boss.state,
        dur = g.boss.dur;
      assert.equal(after, how === '彈開' ? 'stagger' : 'recover', `${k} ${how}`);
      release(g, 'guard');
      let shut = 0,
        last = 9;
      while (g.boss.state === after) {
        Object.assign(g.ally, { x: g.player.x + 2, z: g.player.z + 2 });
        if (!canSwitch(g)) shut++;
        // Switch 鈕上的條一路縮短
        assert.ok(g.switchT <= last && g.switchT <= CFG.switch.window, `${k} ${how} 的條`);
        last = g.switchT;
        tick(g);
      }
      assert.equal(shut, 0, `${k} ${how}：${shut} 格換不了`);
      assert.ok(dur >= CFG.moves[k].recover - 1e-9);
      // 她站穩之後就關上
      for (let i = 0; i < 6; i++) tick(g);
      if (g.player.state === 'free') assert.equal(canSwitch(g), false, `${k} ${how}：站穩了還能換`);
    }
});
// 按下 Switch 的那一瞬間，她不能從半跪直接彈起來：隊友衝到面前之前照樣在收招。隊友站得近或遠都一樣
test('連擊打完之後 Switch：隊友衝到面前之前，她的姿勢接著收招走，不會跳', async () => {
  const { captainPose } = await import('../boss/poses/poses.mjs'),
    KEYS = ['hy', 'hz', 'lean', 'ry', 'rz', 'dx', 'dy', 'dz'];
  for (const k of ARTS)
    for (const far of [1, 3]) {
      const g = use(k, HOWS.被打中);
      for (let i = 0; i < 12; i++) tick(g);
      const from = g.boss.t;
      Object.assign(g.ally, { x: g.player.x + far, z: g.player.z + far });
      press(g, 'switch');
      assert.equal(g.boss.state, 'stagger');
      let steps = 0;
      while (g.boss.relay.at === undefined) {
        tick(g);
        steps++;
        const now = captainPose(g.boss)[0],
          plain = captainPose({ ...g.boss, state: 'recover', relay: null, t: from + g.boss.t })[0];
        for (const q of KEYS)
          assert.ok(Math.abs(now[q] - plain[q]) < 1e-6, `${k} 第 ${steps} 格的 ${q}：${now[q]}，照收招走是 ${plain[q]}`);
      }
      const gap = Math.hypot(g.ally.x - g.boss.x, g.ally.z - g.boss.z);
      assert.ok(steps > 3 && gap < 2.7, `${k}：第 ${steps} 格，隊友離她 ${gap.toFixed(1)} 公尺`);
      assert.ok(g.boss.t <= 0.6, `${k}：隊友 ${g.boss.t.toFixed(2)} 秒才到`);
      // 到了之後就是被打得往後仰的姿勢
      for (let i = 0; i < 4; i++) tick(g);
      const hurt = captainPose(g.boss)[0],
        plain = captainPose({ ...g.boss, state: 'recover', relay: null, t: from + g.boss.t })[0];
      assert.ok(
        KEYS.some(q => Math.abs(hurt[q] - plain[q]) > 0.1),
        k,
      );
    }
  // 最後一擊被彈開的破綻不經過這裡
  const h = use('demise', parry);
  assert.ok(!h.boss.relay);
});
test('連擊打完之後 Switch：隊友接手、層數歸零，她不會因此提早站起來', () => {
  for (const k of ARTS)
    for (const [how, f] of Object.entries(HOWS)) {
      const g = use(k, f),
        rest = g.boss.dur - g.boss.t;
      g.hero.n = barOf(k) === 3 ? 4 : 0;
      Object.assign(g.ally, { x: g.player.x + 2, z: g.player.z + 2 });
      press(g, 'switch');
      assert.equal(g.boss.target, 'ally', `${k} ${how}`);
      assert.equal(g.boss.state, 'stagger');
      assert.ok(Math.abs(g.boss.dur - Math.max(rest, CFG.switch.stun)) < 1e-9, `${k} ${how}：剩 ${rest}，換人後 ${g.boss.dur}`);
      tick(g);
      assert.equal(g.hero.n, 0);
      assert.equal(canSwitch(g), false, '隊友正在擋，不能再換');
    }
});
// 維護者 HentaiP 2026-12-26 看出來的：走 answer 的那幾劍（每一串的第一劍、最後一擊）漏了加成
test('第二、三階段有人花眠時，連擊的每一劍都重 3%，頭尾也算；擋住也一樣', () => {
  const losses = (k, bar, n, guard) => {
    const g = ready(bar),
      out = [];
    for (const a of [g.ally, g.ally2].slice(0, n)) Object.assign(a, { state: 'sleep', sleepT: 99 });
    g.boss.next = g.boss.forced = k;
    for (let i = 0; i < 60 * 12 && !(out.length && g.boss.state !== 'art'); i++) {
      g.player.hp = 100;
      if (guard && g.player.state === 'free') press(g, 'guard');
      g.log = [];
      tick(g);
      if (cuts(g).length) out.push(100 - g.player.hp);
    }
    return out;
  };
  for (const [k, bar] of [
    ['reverie', 1],
    ['reverie', 2],
    ['endgame', 2],
  ])
    for (const guard of [false, true]) {
      const plain = losses(k, bar, 0, guard);
      assert.equal(plain.length, hitsOf(k).length);
      assert.ok(
        plain.every(v => v > 0),
        `${k} ${plain}`,
      );
      for (const n of [1, 2])
        losses(k, bar, n, guard).forEach((v, i) =>
          assert.ok(
            abs(v / plain[i] - (1 + CFG.sleep.power * n)) < 1e-9,
            `${k} 第 ${i + 1} 劍，${n} 人花眠：${(v / plain[i]).toFixed(3)} 倍`,
          ),
        );
    }
});
test('反英雄：獨自面對她越久層數越高，她越痛；Switch 換人就歸零，第四階段才有', () => {
  const g = ready();
  g.boss.gap = 99;
  const wait = sec => {
    for (let i = 0; i < sec * 60; i++)
      tick(g, g => {
        g.boss.gap = 9;
        g.wildT = 9;
      });
  };
  wait(CFG.hero.every + 0.1);
  assert.equal(g.hero.n, 1);
  wait(CFG.hero.every * 8);
  assert.equal(g.hero.n, CFG.hero.most);
  assert.ok(g.log.some(e => e.type === 'heroUp'));
  g.boss.target = 'ally';
  g.ally.tank = true;
  g.ally.tankT = 9;
  tick(g);
  assert.equal(g.hero.n, 0);
  const h = ready(2);
  h.boss.gap = 99;
  for (let i = 0; i < 60 * 20; i++) tick(h, h => (h.boss.gap = 9));
  assert.equal(h.hero.n, 0);
});
test('反英雄讓十三劍快一點，但每一劍的間隔仍不低於下限', () => {
  const most = 1 + CFG.hero.rate * CFG.hero.most;
  for (let n = 1; n <= 12; n++) assert.ok(C.beat13?.(1 / most, n) === undefined || C.beat13(1 / most, n) >= FINALE.least);
});
test('每一招的長度：最後一劍之後還留一點收勢', () => {
  for (const k of ARTS) assert.ok(lengthOf(k) > hitsOf(k).at(-1).t);
});
test('倒在連擊裡：招式收掉、兩個人都落回地上', () => {
  for (const k of ['endgame', 'sakura', 'demise'])
    for (let die = 0; die < hitsOf(k).length; die++) {
      const g = use(k, g => {
        g.ally.hp = g.ally2.hp = 1;
        g.player.hp = g.boss.art && g.boss.art.n >= die ? 1 : 100;
        g.player.safe = 0;
      });
      assert.equal(g.over, 'lose', `${k} 第 ${die + 1} 擊`);
      assert.equal(g.boss.art, null, `${k} 第 ${die + 1} 擊：招式沒有收掉`);
      assert.equal(g.log.filter(e => e.type === 'artEnd').length, 1, `${k} 第 ${die + 1} 擊`);
      for (let i = 0; i < 60; i++) tick(g);
      assert.ok(!g.player.air && !g.boss.air, `${k} 第 ${die + 1} 擊：還浮著 ${g.player.air}、${g.boss.air}`);
    }
});
