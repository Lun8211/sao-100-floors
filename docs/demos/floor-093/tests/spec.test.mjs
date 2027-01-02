// 規格和遊戲的數字要一樣（層主 2026-12-24 要的）。同一個數字寫在兩個地方：floors/floor-093/ 的 boss.md、monsters.md，和這裡的規則。
// 改了一邊、忘了另一邊，就會在這裡報錯。寫著「約」的，四捨五入到規格的那一位再比。
// 「找不到這一句」代表規格改寫過：先看數字有沒有變，再把這裡的句子換成新的，不可以直接刪掉那一項。
// 規格在別的資料夾時用 SPEC 指定。規格還是舊版、沒有那幾節的時候略過，並寫明原因，不算過。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './three-stub.mjs';
import { MOVES, KIT } from '../road/moves.mjs';
import { FOES, RULE, TEMPER } from '../road/duel.mjs';
import { SHADE, SPOTS, MIMIC } from '../road/shade.mjs';
import { GOLEM, G_MOVES } from '../field/golem.mjs';
import { KINDS, LEAD, MOVES as BEASTS } from '../field/wild.mjs';
import { OATH } from '../core/oath.mjs';
import { specLines } from './spec-lines.mjs';
const { CFG, FINALE, SWORDS, hitsOf } = await import('../boss/rules/combat.mjs'),
  { GAZED } = await import('../boss/poses/last-arts-pose.mjs');

const DIR = process.env.SPEC
    ? new URL(`file://${process.env.SPEC.replace(/\/?$/, '/')}`)
    : new URL('../../../../floors/floor-093/', import.meta.url),
  read = f => {
    try {
      return readFileSync(new URL(f, DIR), 'utf8');
    } catch {
      return '';
    }
  },
  boss = read('boss.md'),
  wild = read('monsters.md'),
  opt = {
    skip:
      !(boss.includes('初雪') && wild.includes('## 4. 空甲')) && 'boss.md、monsters.md 還是舊版，沒有十三劍的新名字與空甲那一節',
  };
// 反英雄與四招連擊是後來才寫進規格的（層主 2026-12-25）。規格還沒有那一節時，只略過和它們有關的，其餘照比
const told = boss.includes('### 反英雄');

// 表格：{ 第一欄（拿掉括號）: 第二欄 }
const table = text =>
  Object.fromEntries(
    text
      .split('\n')
      .map(l => l.split('|').map(c => c.trim()))
      .filter(c => c.length > 4)
      .map(c => [c[1].replace(/（.*?）/g, ''), c[2]]),
  );
const sec = cell => Number(/([\d.]+) 秒/.exec(cell ?? '')?.[1]);
// 一句一句比：[規格裡的句子, 遊戲的值……]。句子裡的括號抓出數字，順序和後面的值一樣
function same(text, list) {
  const bad = [];
  for (const [re, ...game] of list) {
    const m = re.exec(text);
    if (!m) {
      bad.push(`找不到這一句：${re.source}`);
      continue;
    }
    game.forEach((v, i) => {
      const said = m[i + 1],
        digits = (said.split('.')[1] ?? '').length,
        near = /約/.test(m[0]);
      if (near ? Number(v.toFixed(digits)) !== Number(said) : Math.abs(v - Number(said)) > 1e-9)
        bad.push(`「${m[0]}」遊戲是 ${v}`);
    });
  }
  assert.deepEqual(bad, []);
}

test('團長每一招的前兆，和 boss.md 的表格一樣', opt, () => {
  const rows = table(boss),
    // 連斬的後幾劍、反斬、十三劍、失控的主根不在招式表，另外比
    alone = Object.entries(CFG.moves).filter(
      ([k, m]) => !m.of && (told || !m.art) && !['finale', 'wild', 'shadow'].includes(k) && !/\d$/.test(k),
    );
  assert.ok(alone.length >= 18, `只比到 ${alone.length} 招`);
  for (const [, m] of alone) assert.equal(sec(rows[m.name]), m.tele, m.name);
  const dark = sec(rows['無光之影']),
    wait = Number(/現身後再過 ([\d.]+) 秒才出劍/.exec(boss)?.[1]);
  assert.equal(Number((dark + wait).toFixed(2)), CFG.moves.shadow.tele, '無光之影：熄滅的時間加上現身後的時間');
});

test('團長的規則：主根、反天使、單挑、不退、光環', opt, () => {
  same(boss, [
    [/同時她停下動作 (\d+) 秒/, CFG.root.time],
    [/(\d+) 秒後再次露出/, CFG.root.again],
    [/她的傷害與移動速度各提高 (\d+)%/, CFG.sleep.power * 100],
    [/隊友在 (\d+) 秒內斬斷樹根，就能救回/, CFG.sleep.time],
    [/她揮劍之後約 ([\d.]+) 秒，會再跟一道殘影/, CFG.ghost.delay],
    [/撐過 (\d+) 秒，根圈就沉回地下/, CFG.duel.time],
    [/也就是 (\d+) m 內沒有能接手 Switch 的隊友/, CFG.switch.range],
    [/光環會轉暗約 ([\d.]+) 秒/, CFG.boss.dim],
    [/把她限制在樹下 (\d+) m 內/, CFG.boss.leash.r],
    [/反斬前有 ([\d.]+) 秒前兆/, CFG.moves.riposte.tele],
    [/等她收劍，有 ([\d.]+) 秒破綻/, CFG.moves.stance.recover],
    [/衝過目標後停在約 ([\d.]+) m 外/, CFG.moves.dash.past],
    [/前兆的最後 ([\d.]+) 秒方向固定/, CFG.moves.dash.tele - CFG.moves.dash.lock],
    [/連續三圈，間隔 ([\d.]+) 秒/, CFG.moves.embrace.gap],
    [/由隊友在 (\d+) 秒內斬斷細根/, CFG.bind.time],
    [/她會多等 (\d+) 秒/, CFG.bind.wait],
    [/石板隆起 ([\d.]+) 秒後破土/, CFG.moves.wild.tele],
    [/收劍時有 ([\d.]+) 秒破綻/, CFG.moves.thrust.recover],
  ]);
  // 用字寫的數字
  assert.match(boss, /剩六成時發動/);
  assert.equal(Math.round(CFG.duel.at * 10), 6);
  assert.match(boss, /目標讓她停頓三次/);
  assert.equal(CFG.duel.need, 3);
  assert.match(boss, /力道約四分之一/);
  assert.equal(Math.round(CFG.ghost.dmg * 4), 1);
  assert.match(boss, /被擊退的距離加倍/);
  assert.equal(CFG.guard.lone, 2);
  assert.match(boss, /十二樁全亮/);
  assert.equal(CFG.arena.pillars, 12);
  assert.equal(CFG.moves.embrace.rings, 3);
});

test('十三劍：名字、順序、間隔與空檔，和 boss.md 一樣', opt, () => {
  const names = [...boss.matchAll(/^\*第 (\d+) 劍：([^，]+)，/gm)];
  assert.deepEqual(
    names.map(m => m[2]),
    SWORDS,
  );
  assert.deepEqual(
    names.map(m => Number(m[1])),
    SWORDS.map((_, i) => i + 1),
  );
  const beats = FINALE.beats.flat();
  same(boss, [
    [/全場的花瓣靜止 (\d+) 秒/, FINALE.still],
    [/每一劍隔 ([\d.]+)–([\d.]+) 秒/, Math.min(...beats), Math.max(...beats)],
    [/每一劍都至少提前 ([\d.]+) 秒看得到。間隔更短/, FINALE.seen],
    [/第一組格擋。之後她繞著目標換位 ([\d.]+) 秒/, FINALE.gap[0]],
    [/第二組格擋。之後她繞著目標換位 ([\d.]+) 秒/, FINALE.gap[1]],
    [/第三組格擋，結束後她停頓 (\d+) 秒/, FINALE.gap[2]],
    [/舉劍 ([\d.]+) 秒，花與極光都?收到劍/, FINALE.raise],
    [/由一人正面接下，換得 (\d+) 秒破綻/, FINALE.caught],
    [/落劍前約 ([\d.]+) 秒才定住方向/, FINALE.chase],
    [/裂口露出 (\d+) 秒/, FINALE.crack],
  ]);
  assert.match(boss, /最多快一成半/);
  assert.equal(FINALE.every[1], 0.85);
});

const late = { skip: opt.skip || (!told && 'boss.md 還沒有反英雄與四招連擊') };
test('反英雄與四招連擊，和 boss.md 一樣', late, () => {
  const H = CFG.hero,
    // 第幾條血（從 0 算）的哪一招
    due = (bar, k) => CFG.due.find(d => d.bar === bar && d.k === k),
    M = CFG.moves,
    keys = ['reverie', 'endgame', 'sakura', 'demise'],
    t = k => hitsOf(k).map(h => h.t),
    range = f => [Math.min(...keys.map(f)), Math.max(...keys.map(f))],
    gaps = keys.flatMap(k => M[k].strings.filter(q => q[1] > 1).map(q => q[2]));
  same(boss, [
    [/她盯著同一個對手，每滿 (\d+) 秒多一層/, H.every],
    [
      /傷害與移動速度各多 (\d+)%，招式之間的空檔縮短 (\d+)%，連擊與「花落之日」的節奏快 (\d+)%/,
      H.dmg * 100,
      H.gap * 100,
      H.rate * 100,
    ],
    [/每劍只隔約 ([\d.]+)–([\d.]+) 秒/, Math.min(...gaps), Math.max(...gaps)],
    [/\| 斷想 \| 三劍 .*第二階段的血量剩 (\d+)% 時，一定出一次/, due(1, 'reverie').at * 100],
    [/\| 終局 \| 五劍 .*第三階段的血量剩 (\d+)% 時，一定出一次。第四階段對劍的第一招一定是它/, due(2, 'endgame').at * 100],
    [/\| 櫻滅 \| 八劍 .*第四階段的血量剩 (\d+)% 時出/, due(3, 'sakura').at * 100],
    [/\| 終末 \| 十六劍 .*第四階段的血量剩 (\d+)% 時出/, due(3, 'demise').at * 100],
    [
      /第二階段停在 (\d+)%（斷想），第三階段停在 (\d+)%（終局），第四階段依序停在 (\d+)%（終局）、(\d+)%（櫻滅）與 (\d+)%（終末）/,
      ...[
        [1, 'reverie'],
        [2, 'endgame'],
        [3, 'endgame'],
        [3, 'sakura'],
        [3, 'demise'],
      ].map(q => due(...q).hold * 100),
    ],
    [/整套只有全速的 (\d+)%，每一劍的力道也只有 (\d+)%/, CFG.bound.endgame.rate * 100, CFG.bound.endgame.dmg * 100],
    [/整個人壓低約 ([\d.]+) 秒 \| 斬擊五連/, M.endgame.tele / CFG.bound.endgame.rate],
    [/還站著的人各回復 (\d+)% 的血量/, FINALE.breath * 100],
    [/打完要 ([\d.]+)–([\d.]+) 秒才收得回劍/, ...range(k => M[k].recover)],
    [/彈開最後一劍，破綻有 ([\d.]+)–([\d.]+) 秒/, ...range(k => M[k].parried)],
    [
      /前兩劍隔 ([\d.]+) 秒，掃過她前方 (\d+) 度、(\d+) m 內/,
      t('reverie')[1] - t('reverie')[0],
      M.reverie.half * 2,
      M.reverie.reach,
    ],
    [/([\d.]+) 秒後轉一整圈揮出第三劍，四周 (\d+) m 都掃得到/, t('reverie')[2] - t('reverie')[1], M.reverie.last.reach],
    [/停約 ([\d.]+) 秒，她把劍舉到最高，第五劍/, t('endgame')[4] - t('endgame')[3]],
    [/被挑離地面，最高 ([\d.]+) m/, M.sakura.lift.top],
    [/踏地後 ([\d.]+) 秒，她斜衝/, t('sakura').at(-1) - M.sakura.stomp],
    [/蹬地躍到那個人頭頂約 ([\d.]+) m 高的半空/, M.demise.high],
    [/她垂下劍，低著頭，什麼都不做。(\d+) 秒後抬眼/, GAZED],
    [/左右各掃到 (\d+) m 外/, M.endgame.reach],
    [/往前 (\d+) m 的石板跟著裂開/, M.endgame.last.reach],
    [/一路往上挑，掃過她前方 (\d+) 度、(\d+) m 內/, M.sakura.half * 2, M.sakura.reach],
    [/在半空中拔刀斬，四周 (\d+) m 都掃得到/, M.sakura.last.reach],
    [/地上出現半徑約 (\d+) m 的圓/, M.demise.last.reach],
    [/在她落地前 ([\d.]+) 秒停住/, t('demise').at(-1) - M.demise.lock],
    [/從蹬地到落地有 ([\d.]+) 秒/, t('demise').at(-1) - M.demise.rise],
    [/往外滾到 (\d+) m，舉著劍就擋得住/, M.demise.shock.r],
    [/劍卡在石板裡，([\d.]+) 秒後才拔得出來/, M.demise.recover],
  ]);
  // 每一招幾劍、怎麼分串
  const word = { 3: '三', 5: '五', 8: '八', 16: '十六' };
  for (const k of keys)
    assert.ok(
      boss.includes(`| ${M[k].name} | ${word[hitsOf(k).length]}劍 | ${M[k].strings.map(q => q[1]).join('、')} |`),
      `${M[k].name} 的劍數或分串`,
    );
  // 用字寫的數字
  assert.match(boss, /每滿 \d+ 秒多一層，最多五層/);
  assert.equal(H.most, 5);
  assert.match(boss, /傷害與移動速度多兩成，空檔縮短三成半，節奏快一成/);
  assert.deepEqual(
    [H.dmg, H.gap, H.rate].map(v => Number((v * H.most).toFixed(3))),
    [0.2, 0.35, 0.1],
  );
  // 一定會出的五次，一次不多、一次不少；第四階段的終局十三劍一打完就出
  assert.match(boss, /一定會出的那五次/);
  assert.equal(CFG.due.length, 5);
  assert.equal(due(3, 'endgame').at, 1);
});

// 步調、受到的傷害、Switch、變拍與四十八人的編制，是層主 2026-12-28 到 12-31 定的。規格還沒有那幾節時略過
const lately = { skip: opt.skip || (!boss.includes('### 變拍') && 'boss.md 還沒有 Switch、變拍與四十八人的編制') };
test('步調、受到的傷害、Switch、變拍與編制，和 boss.md 一樣', lately, () => {
  const H = CFG.boss.heat,
    R = CFG.relay,
    Q = CFG.raid,
    name = k => CFG.moves[k].name;
  same(boss, [
    [/傷害（約 ([\d.]+)–([\d.]+) 倍，接得普通時幾乎不變）/, H.dmg[0], H.dmg[1]],
    [/劍技收完之前被打中，那一下的傷害是 ([\d.]+) 倍/, CFG.player.greed],
    [/隊友彈開她的那一劍時，有 ([\d.]+) 秒可以接回來/, R.cue],
    [/第四次兩個人一起斬，之後隔 (\d+) 秒才能再來。沒接到，或隔超過 (\d+) 秒，次數就從頭算/, R.rest, R.keep],
    [/頂住一次就換下一組，換手約 ([\d.]+) 秒/, Q.shield.swap],
    [/重劍之前至少留 ([\d.]+) 秒/, CFG.sway.heavy],
  ]);
  // 用字寫的數字
  assert.match(boss, /從開場算，大約是連續彈開三招/);
  assert.equal(Math.ceil((H.keen - H.start) / H.parry), 3);
  assert.match(boss, /玩家的血只恢復平常的七成/);
  assert.equal(H.rest, 0.7);
  assert.match(boss, /一劍最多打掉八成血/);
  assert.deepEqual([CFG.player.most, CFG.player.bare], [0.8, 1]);
  assert.equal(R.most, 4);
  assert.match(boss, /第一階段是拒步，第二、第三階段是舉劍致意，第四階段是直劈/);
  assert.deepEqual(R.first.map(name), ['拒步', '舉劍致意', '舉劍致意', '直劈']);
  assert.match(boss, /四十八人，八組/);
  assert.deepEqual([Q.squads.length, Q.squads.reduce((n, s) => n + s.n, 3), Q.shield.holds], [8, 48, 1]);
  assert.match(boss, /三個人割一個/);
  assert.equal(Q.rescue.hands, 3);
  // 哪幾招接得住、哪幾招靠盾衛、哪幾招盾衛也擋不住
  const kind = f => Object.entries(Q.brunt).filter(([, q]) => f(q)).map(([k]) => name(k)).sort(),
    said = re => re.exec(boss)?.[1].split(/、|與/).sort();
  assert.deepEqual(said(/接住她的劍\*\*：(.+?)，目標格擋或彈開/), kind(q => !q.wide));
  assert.deepEqual(said(/身後的人就沒事。(.+?)照樣會掃到旁邊的人/), kind(q => q.wide && q.shield));
  assert.deepEqual(said(/靠前排的盾衛頂住。(.+?)，盾衛也擋不住/), kind(q => q.wide && !q.shield));
  // 變拍：圈與圈之間短了幾成（取到半成）、最密隔幾秒
  const cut = [];
  for (const [k, spans] of Object.entries(CFG.sway.art))
    CFG.moves[k].strings.slice(1).forEach(([t], i) => {
      const from = CFG.moves[k].strings[i][0],
        less = w => spans.reduce((n, q) => n + (Math.max(0, Math.min(t, q[1]) - Math.max(from, q[0])) / (q[1] - q[0])) * q[w], 0);
      for (const w of [2, 3]) cut.push([less(w) / (t - from), t - from - less(w)]);
    });
  assert.match(boss, /縮短約一成半到四成五，短多少每次不一樣，最密約 0\.6 秒/);
  const half = v => Math.round(v * 20) / 2;
  assert.deepEqual([half(Math.min(...cut.map(c => c[0]))), half(Math.max(...cut.map(c => c[0])))], [1.5, 4.5]);
  assert.equal(Math.min(...cut.map(c => c[1])).toFixed(1), '0.6');
});

test('六具空甲：招式的名字、順序與前兆，和 monsters.md 一樣', opt, () => {
  const parts = wild.split(/^### 第 (?=\d 具)/m).slice(1);
  assert.equal(parts.length, FOES.length);
  parts.forEach((p, i) => {
    const rows = [...p.split(/^##/m)[0].matchAll(/^\| ([^|]+?)(?:（[^|]*）)? \| ([^|]*秒[^|]*)\|/gm)].map(r => [r[1], sec(r[2])]);
    assert.deepEqual(
      rows,
      KIT[i].moves.map(k => [MOVES[k].move, MOVES[k].tele]),
      `第 ${i + 1} 具`,
    );
  });
  same(wild, [
    [/有人走近 (\d+) m 內，它先舉起武器行禮，約 ([\d.]+) 秒/, RULE.near, RULE.greet],
    [/玩家退到 (\d+) m 外，它就走回原位/, RULE.leash],
    [/第二招的前兆縮到 ([\d.]+) 秒/, TEMPER.link],
    [/玩家退開 (\d+) m，它就停在原地等/, OATH.hold.foe],
    [/被格擋後多露出 ([\d.]+) 秒破綻/, OATH.guard],
  ]);
  assert.match(wild, /蓄力偶爾拖長四成/);
  assert.equal(TEMPER.slowBy, 1.4);
  assert.match(wild, /正面連挨三下/);
  assert.equal(TEMPER.repel, 3);
  assert.match(wild, /受到的傷害多四分之一/);
  assert.equal(OATH.scar, 1.25);
});

test('花影與黑鋼騎士人偶，和 monsters.md 一樣', opt, () => {
  same(wild, [
    [/有人走近 (\d+) m 內，就聚成人形/, SHADE.near],
    [/它就學那一招，前兆約 ([\d.]+) 秒/, SHADE.tele],
  ]);
  assert.match(wild, /北段的樹間，共四具/);
  assert.equal(SPOTS.length, 4);
  const rows = table(wild);
  const own = Object.values(MIMIC).filter(m => m.own);
  assert.equal(own.length, 2);
  for (const m of [...own, ...Object.values(G_MOVES)]) assert.equal(sec(rows[m.move]), m.tele, m.move);
});

// 數值表的 combat 段落是照同一份排版從這裡的規則產生的，所以要一行不差。改了規則的數字，就重新產生那一段
const sheet = read('design-spec.yaml');
test('數值表 design-spec.yaml 的戰鬥數字，和遊戲一行不差', { skip: !sheet && '規格裡還沒有 design-spec.yaml' }, () => {
  const mine = specLines({
      CFG, FINALE, SWORDS, KIT, SHADE, MIMIC, KINDS, LEAD, BEASTS, GOLEM, BULWARK: G_MOVES,
      ARMOURS: { hp: FOES.map(f => f.hp), moves: MOVES },
    }),
    theirs = sheet.slice(sheet.search(/^combat:$/m)).trimEnd().split('\n'),
    off = mine.map((l, i) => (l === theirs[i] ? null : `遊戲：${l.trim()}\n數值表：${(theirs[i] ?? '（沒有這一行）').trim()}`)).filter(Boolean);
  assert.deepEqual(off.slice(0, 5), []);
  assert.equal(theirs.length, mine.length);
  assert.deepEqual([...sheet.matchAll(/^  - \{order: \d+, name_zh: "([^"]+)", from:/gm)].map(m => m[1]), SWORDS);
});
