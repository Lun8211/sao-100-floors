// 48 人攻略組的畫面：規則只說「哪一組在做什麼」（rules/raid.mjs），這裡決定每個人站在哪裡、怎麼跑、什麼時候出劍。
//   站位：六組圍著她，玩家背後那一側留空，鏡頭才不會被擋住。玩家繞過去，擋到的那一組就沿著外圈跑到空的地方。
//   前排的盾衛站在玩家旁邊，排成一列；支援組散在外圈。
//   倒下的人跪著睡著，樹根從地上拱起來；救人的跑過去蹲下來割。
// 只讀規則，不改規則。畫的部分在 crowd.mjs。
import * as THREE from 'three';
import { CFG, FINALE } from '../rules/config.mjs';
import { rootAt, PILLARS } from '../rules/base.mjs';
import { createCrowd } from './crowd.mjs';
import { HEADS } from '../../models/raiders.mjs';
import { HIT } from '../../models/raid-moves.mjs';
import { createBeds } from './raid-beds.mjs';
import { createRaidSparks } from './raid-sparks.mjs';
import { sin, cos, PI, abs, atan2, hypot, max, min, clamp, ease, lehmer, wrap } from '../../core/math.mjs';

// 小隊的顏色：都偏暗、偏暖或偏灰，和她的青綠與花瓣的粉分得開
const DYE = {
  own: '#454a57', shield1: '#3b4b6b', shield2: '#6e393d', shield3: '#3d5a50', slash1: '#7b6240', slash2: '#525777', thrust: '#5d5169',
  aid: '#5f6550',
};
const HAIR = ['#2f2622', '#8a6b43', '#4a4e5c', '#6b3a28', '#b79a6b', '#3b3430', '#7c7f8a'];
// 圍著她分成九格，一格四十度；玩家背後那幾格不站人
const CELLS = 9,
  CELL = (PI * 2) / CELLS,
  FREE = 0.92, // 玩家方向左右各留多少弧度
  FAR = { shield: 9.6, slash: 10.8, thrust: 11.4 },
  RUN = 6.4,
  STEP = 1.9,
  ROUND = 7; // 換位子時整組沿著圈外跑，每秒幾公尺
// 一組六個人在自己那一塊怎麼排：[往旁邊, 往後]
const BLOCK = [
  [-1.15, 0],
  [0.05, -0.12],
  [1.2, 0.04],
  [-0.62, 1.3],
  [0.6, 1.38],
  [1.72, 1.2],
];
const LINE = [-0.46, 0.46, -1.38, 1.38, -2.3, 2.3];

export function createRaidView({ root, env, game, camera, phone = false, sfx }) {
  const rnd = lehmer(4807),
    R0 = CFG.raid.squads,
    men = [];
  for (const s of R0)
    for (let k = 0; k < s.n; k++) {
      const kind = Array.isArray(s.kind) ? s.kind[k] : s.kind;
      men.push({
        squad: s.id, k, kind,
        dye: DYE[s.id],
        hair: HAIR[Math.floor(rnd() * HAIR.length)],
        head: HEADS[kind][k % HEADS[kind].length],
        tall: 0.96 + rnd() * 0.12,
        // 每個人站的位置都偏一點，才不像複製出來的
        dx: (rnd() - 0.5) * 0.42,
        dz: (rnd() - 0.5) * 0.42,
        lag: rnd() * 0.3,
      });
    }
  const crowd = createCrowd({ root, env, men }),
    beds = createBeds({ root }),
    sparks = createRaidSparks({ root, phone }),
    squads = Object.fromEntries(R0.map(s => [s.id, { id: s.id, kind: s.kind, cell: -1, a: 0, out: 0, front: false }])),
    S = { cx: 0, cz: 0, fresh: true, look: 0, over: 0, wave: 0, time: 0 },
    v = new THREE.Vector3(),
    P = crowd.list.map((m, i) => ({
      ...men[i],
      m,
      // 要去哪裡、面向哪裡、現在的速度；pace 是最快跑多快；act 是正在做的動作、還有幾秒做完；push 是被震退幾公尺、往哪個方向
      gx: 0, gz: 0, vx: 0, vz: 0, pace: RUN, face: null, act: '', until: 0, push: 0, pf: 0, sink: 0, down: null,
    }));
  const teams = Object.fromEntries(R0.map(s => [s.id, P.filter(p => p.squad === s.id)]));

  /* ---------- 站位 ---------- */
  // 每一組佔一格。玩家背後的格子不能站，離現在最近的空格補上。前排的盾衛不佔格子：站在哪裡由規則決定（rules/raid.mjs 的 hover）
  function cells(g) {
    const ahead = atan2(g.player.x - S.cx, g.player.z - S.cz),
      wall = atan2(g.wall.x - S.cx, g.wall.z - S.cz),
      ok = c => abs(wrap(c * CELL - ahead)) > FREE;
    taken.fill(false);
    taken[((Math.round(wall / CELL) % CELLS) + CELLS) % CELLS] = true;
    for (const r of g.raid.squads) {
      const s = squads[r.id];
      if (!FAR[s.kind]) continue;
      s.front = r.job === 'front';
      if (s.front) {
        s.a = wall;
        s.cell = -1;
        continue;
      }
      if (s.cell < 0 || !ok(s.cell) || taken[s.cell]) {
        // 離現在站的地方越近越好；太靠近玩家的扣一點
        const cost = c => (S.fresh ? 0 : abs(wrap(c * CELL - s.a))) + (abs(wrap(c * CELL - ahead)) < 1.5 ? 0.5 : 0);
        let best = -1;
        for (let c = 0; c < CELLS; c++) if (ok(c) && !taken[c] && (best < 0 || cost(c) < cost(best))) best = c;
        if (best < 0) continue;
        s.cell = best;
      }
      taken[s.cell] = true;
    }
  }
  const taken = Array(CELLS).fill(false);
  // 換位子：整組沿著圈跑，不從她身上穿過去，也不從玩家與鏡頭中間過。已經擋到鏡頭的，走最近的那一邊離開
  function turnTo(q, ahead, dt) {
    const to = q.cell * CELL;
    // 開場：從玩家身後的兩側出發，沿著圈散開把她圍住
    if (S.fresh) {
      const off = wrap(to - ahead);
      q.a = wrap(ahead + (off < 0 ? -1 : 1) * (0.8 + 0.1 * abs(off)));
      q.out = 1;
      return;
    }
    const near = wrap(to - q.a),
      mid = wrap(ahead - q.a),
      inside = abs(mid) < FREE * 0.8,
      // 近的那一邊會經過玩家的方向，就改走遠的那一邊
      cross = !inside && near * mid > 0 && abs(mid) < abs(near),
      way = cross ? near - Math.sign(near) * PI * 2 : near,
      step = (ROUND / 11) * dt,
      far = abs(way) > 0.25;
    q.a = wrap(q.a + clamp(way, -step, step));
    q.out += ((far ? 1 : 0) - q.out) * ease(3, dt);
  }
  // 人在圈上的位置。離她的中心 r，角度 a；lateral、deep 是往旁邊、往外
  const spot = (a, r, lateral, deep) => {
    const R = r + deep,
      b = a + lateral / max(4, r);
    v.set(S.cx + sin(b) * R, 0, S.cz + cos(b) * R);
    // 不站到牆外，也不站進鋼樁裡
    const d = hypot(v.x, v.z),
      most = CFG.arena.r - 2.2;
    if (d > most) v.multiplyScalar(most / d);
    return v;
  };

  /* ---------- 每個人 ---------- */
  function go(p, x, z, pace = RUN, face = null) {
    p.gx = x;
    p.gz = z;
    p.pace = pace;
    p.face = face;
  }
  function swing(p, at = 0) {
    crowd.play(p.m, 'cut', { fade: 0.1, from: at, again: true });
    p.act = 'cut';
    p.until = 0.76 - at;
  }
  // 走到目標：遠就轉身跑，近就面向她橫著挪。腳步的快慢跟著真的速度
  function walk(p, dt, her) {
    const { m } = p,
      dx = p.gx - m.x,
      dz = p.gz - m.z,
      d = hypot(dx, dz),
      // 出劍：命中以前照樣往前衝，命中之後才站住
      busy = p.act === 'cut' && p.until > 0.3 && p.until < 0.76 - HIT,
      near = d < 1.3 && p.pace <= RUN && p.act !== 'cut',
      top = busy ? 0.6 : near ? STEP : p.pace,
      want = d < 0.08 ? 0 : min(top, d * (near ? 2.6 : 4));
    const k = ease(near ? 7 : 9, dt),
      wx = d > 1e-4 ? (dx / d) * want : 0,
      wz = d > 1e-4 ? (dz / d) * want : 0;
    p.vx += (wx - p.vx) * k;
    p.vz += (wz - p.vz) * k;
    if (p.push > 0.01) {
      const q = p.push * ease(6, dt);
      p.push -= q;
      m.x += sin(p.pf) * q;
      m.z += cos(p.pf) * q;
    }
    m.x += p.vx * dt;
    m.z += p.vz * dt;
    const v2 = hypot(p.vx, p.vz),
      running = v2 > 2.5 && p.act !== 'cut',
      look = p.face ?? atan2(her.x - m.x, her.z - m.z),
      f = running && !busy ? atan2(p.vx, p.vz) : look;
    m.f += wrap(f - m.f) * ease(running ? 11 : 7, dt);
    if ((p.until -= dt) > 0) return;
    p.act = '';
    if (running) crowd.play(m, 'run', { fade: 0.16 });
    else if (v2 > 0.35) crowd.play(m, cos(wrap(atan2(p.vx, p.vz) - m.f)) < -0.2 ? 'back' : 'walk', { fade: 0.22 });
    else crowd.play(m, p.brace ? 'brace' : S.over === 1 ? 'bow' : 'hold', { fade: p.brace ? 0.14 : 0.3 });
    const { pace } = crowd.moves[m.kind][m.clip];
    m.rate = pace ? max(0.35, v2 / pace) : 1;
  }
  // 離 q 至少 r 公尺
  function clear(a, q, r, dt) {
    const x = a.x - q.x,
      z = a.z - q.z,
      d = hypot(x, z);
    if (d >= r || d < 1e-4) return;
    const s = ((r - d) / d) * min(1, dt * 9);
    a.x += x * s;
    a.z += z * s;
  }
  // 不要疊在一起，也讓開她、玩家與兩名隊友
  function apart(g, dt) {
    for (let i = 0; i < P.length; i++) {
      const p = P[i],
        a = p.m;
      if (p.down) continue;
      for (let j = i + 1; j < P.length; j++) {
        const q = P[j],
          c = q.m,
          x = a.x - c.x,
          z = a.z - c.z,
          d2 = x * x + z * z;
        if (d2 > 0.64 || d2 < 1e-6) continue;
        const d = Math.sqrt(d2),
          s = ((0.8 - d) / d) * min(1, dt * 7) * 0.5;
        a.x += x * s;
        a.z += z * s;
        if (!q.down) {
          c.x -= x * s;
          c.z -= z * s;
        }
      }
      clear(a, g.boss, 1.55, dt);
      clear(a, g.player, 1.5, dt);
      clear(a, g.ally, 1.2, dt);
      clear(a, g.ally2, 1.2, dt);
      for (const q of PILLARS) {
        const x = a.x - q.x,
          z = a.z - q.z,
          d = hypot(x, z);
        if (d < 1.1 && d > 1e-4) {
          a.x += (x / d) * (1.1 - d);
          a.z += (z / d) * (1.1 - d);
        }
      }
    }
  }

  /* ---------- 每一組在做什麼 ---------- */
  const ours = [];
  function order(g, dt) {
    const R = g.raid,
      b = g.boss,
      ahead = atan2(g.player.x - S.cx, g.player.z - S.cz),
      tele = b.state === 'tele' || (b.state === 'art' && b.bar < 3);
    // 換格子一秒看十次就夠
    if (S.fresh || (S.look -= dt) <= 0) {
      S.look = 0.1;
      cells(g);
    }
    // 玩家這一隊有人睡著：支援組也過去割（一人三個）
    ours.length = 0;
    if (!g.duel) for (const a of [g.player, g.ally, g.ally2]) if (a.state === 'sleep' && !a.sealed) ours.push(a);
    const rush = R.squads.find(o => o.job === 'charge');
    for (const s of R.squads) {
      const q = squads[s.id],
        team = teams[s.id];
      if (FAR[q.kind] && !q.front) turnTo(q, ahead, dt);
      team.forEach((p, k) => {
        if (p.down) return;
        p.brace = false;
        if (s.job === 'charge') return charge(g, s, q, p, k);
        if (s.job === 'root') return gash(g, s, p, k);
        if (s.job === 'echo') return clone(s, p, k);
        if (s.job === 'rescue') return; // help() 會派
        if (s.job === 'watch') return watch(g, s, p, k);
        // 十三劍以前、單挑的時候：退到根圈外面等
        const wide = g.duel ? 3.4 : 0;
        if (s.id === 'own') {
          if (rush && rush.t < CFG.raid.charge.come + 0.62) return join(g, rush, p, k, ahead);
          // 玩家這一組的另外三個人：站在玩家兩側後面一點，不進鏡頭正中間
          const a = ahead + [1, -1, 1][k] * [0.62, 0.62, 0.95][k],
            r = max(7.4, hypot(g.player.x - S.cx, g.player.z - S.cz) + 2.6) + wide;
          spot(a, r, p.dx, p.dz);
          p.brace = p.kind === 'shield' && tele;
          return go(p, v.x, v.z);
        }
        if (s.id === 'aid') {
          const bed = ours[Math.floor(k / 3)];
          if (bed) return tend(p, k, bed, bed.t);
          // 外圈：兩兩一對，隔開站
          const a = ahead + PI + (Math.floor(k / 2) - 1) * 1.35 + (k % 2 ? 0.09 : -0.09);
          spot(a, 16.5, p.dx, p.dz);
          return go(p, v.x, v.z);
        }
        if (s.job === 'front') return line(g, p, k, tele);
        spot(q.a, FAR[q.kind] + wide + 1.6 * q.out, BLOCK[k][0] + p.dx, BLOCK[k][1] + p.dz);
        go(p, v.x, v.z, RUN + 1.4 * q.out);
      });
    }
    help(g);
  }
  // 圍著睡著的人蹲下來割。t 是他睡了幾秒
  function tend(p, k, bed, t) {
    const a = 0.7 + (k % 3) * ((PI * 2) / 3),
      x = bed.x + sin(a) * 1.1,
      z = bed.z + cos(a) * 1.1,
      d = hypot(x - p.m.x, z - p.m.z);
    go(p, x, z, clamp(d / max(0.3, CFG.raid.rescue.come - t), 4, 9), atan2(-sin(a), -cos(a)));
    if (d < 0.7 && p.act !== 'cut') swing(p, (k % 3) * 0.06);
  }
  // 前排：平常一列排開；接了 Switch 就三個在前、三個在後，整組頂到她面前
  function line(g, p, k, tele) {
    const w = g.wall,
      b = g.boss,
      f = atan2(b.x - w.x, b.z - w.z),
      on = w.tank || !!w.dash,
      side = on ? [0, -0.78, 0.78][k % 3] : LINE[k],
      deep = on ? (k < 3 ? 0 : 0.95) : 0.12 * abs(LINE[k]);
    p.brace = on || (tele && (CFG.raid.brunt[b.move]?.shield || b.state === 'art'));
    const x = w.x + cos(f) * side - sin(f) * deep,
      z = w.z - sin(f) * side - cos(f) * deep,
      left = w.dash ? max(0.12, w.dash.hit - w.dash.t) : 0.35;
    go(p, x, z, on ? clamp(hypot(x - p.m.x, z - p.m.z) / left, 5, 13) : RUN, f);
    // 規則裡揮了一劍：最中間那個人刺出去
    if (on && k === 0 && w.cuts !== p.cuts) {
      p.cuts = w.cuts;
      swing(p, HIT - 0.08);
    }
  }
  // 衝進去：圍著她站開，不擠到玩家那一側。一人一劍，砍完就退
  function charge(g, s, q, p, k) {
    const C = CFG.raid.charge,
      b = g.boss,
      n = C.come + k * C.gap,
      at = atan2(p.m.x - b.x, p.m.z - b.z),
      mine = atan2(g.player.x - b.x, g.player.z - b.z);
    if (s.t < 0.05) {
      let a = q.a + (k - 2.5) * 0.44;
      const off = wrap(a - mine);
      if (abs(off) < 0.75) a = mine + (off < 0 ? -1 : 1) * (0.75 + 0.2 * k);
      p.ca = a;
    }
    if (s.t < n + 0.34) {
      const r = 2.05 + (k % 2) * 0.35,
        a = p.ca ?? at,
        x = b.x + sin(a) * r,
        z = b.z + cos(a) * r,
        d = hypot(x - p.m.x, z - p.m.z);
      go(p, x, z, clamp(d / max(0.1, n - s.t), 5, 12));
      if (s.t >= n - HIT && p.act !== 'cut') swing(p);
      return;
    }
    spot(q.a, FAR[q.kind], BLOCK[k][0] + p.dx, BLOCK[k][1] + p.dz);
    go(p, v.x, v.z, 7);
  }
  // 玩家這一組的三個人跟著上：在玩家兩側各切一劍，不擋在他前面
  function join(g, s, p, k, ahead) {
    const b = g.boss,
      n = CFG.raid.charge.come + 0.1 + k * 0.12,
      a = ahead + [0.95, -0.95, 1.5][k],
      x = b.x + sin(a) * 2.2,
      z = b.z + cos(a) * 2.2,
      d = hypot(x - p.m.x, z - p.m.z);
    go(p, x, z, clamp(d / max(0.1, n - s.t), 4, 10));
    if (s.t >= n - HIT && p.joined !== s.id + nthRush(g)) {
      p.joined = s.id + nthRush(g);
      swing(p);
    }
  }
  const nthRush = g => g.raid.stats.charges;
  // 圍著主根砍，兩圈
  function gash(g, s, p, k) {
    const Q = CFG.raid.root,
      o = rootAt(g.boss),
      mine = atan2(g.player.x - o.x, g.player.z - o.z),
      nth = ['slash1', 'thrust', 'slash2'].indexOf(s.id) * 6 + k,
      // 玩家那一側留空，其餘平均分
      a = mine + 0.8 + ((PI * 2 - 1.6) * (nth + 0.5)) / 18,
      r = nth % 2 ? 2.7 : 1.75;
    go(p, o.x + sin(a) * r, o.z + cos(a) * r, 8.5, atan2(-sin(a), -cos(a)));
    const beat = (s.t - Q.come + HIT + (k % 3) * 0.08) / Q.every,
      n = Math.floor(beat);
    if (n >= 0 && n !== p.beat && hypot(p.gx - p.m.x, p.gz - p.m.z) < 1) {
      p.beat = n;
      swing(p);
    }
  }
  function clone(s, p, k) {
    if (s.x === undefined) return;
    const a = (k / 6) * PI * 2;
    go(p, s.x + sin(a) * 1.5, s.z + cos(a) * 1.5, 9);
    if (hypot(p.gx - p.m.x, p.gz - p.m.z) < 1.4 && p.act !== 'cut' && s.t < 0.9) swing(p, 0.05);
  }
  // 三個人圍一張床
  function help(g) {
    const R = g.raid,
      used = {};
    for (const m of R.men) {
      if (m.down !== 'sleep' || !m.by) continue;
      const bed = P[m.i].m,
        team = teams[m.by].filter(p => !p.down),
        from = used[m.by] ?? 0;
      used[m.by] = from + CFG.raid.rescue.hands;
      team.slice(from, from + CFG.raid.rescue.hands).forEach((p, k) => {
        const a = m.i * 1.7 + (k / 3) * PI * 2,
          x = bed.x + sin(a) * 1.05,
          z = bed.z + cos(a) * 1.05,
          left = max(0.2, -m.cut);
        go(p, x, z, clamp(hypot(x - p.m.x, z - p.m.z) / left, 4, 9), atan2(-sin(a), -cos(a)));
        if (m.cut > 0 && p.act !== 'cut' && hypot(x - p.m.x, z - p.m.z) < 0.7) swing(p, k * 0.06);
      });
    }
    for (const s of R.squads)
      if (s.job === 'rescue')
        teams[s.id]
          .filter(p => !p.down)
          .slice(used[s.id] ?? 0)
          .forEach(p => go(p, p.m.x, p.m.z));
  }
  // 她停下劍之後：全隊退到外圈，圍成一個開口的圓。十三劍的時候，三組盾衛輪流站到玩家兩側（boss.md：第 1–4、5–8、9–12 劍）
  function watch(g, s, p, k) {
    const b = g.boss,
      f = b.state === 'finale' ? b.fin : null,
      turn = f && f.n < 12 ? ['shield1', 'shield2', 'shield3'][Math.floor(f.n / 4)] : null;
    p.brace = false;
    if (turn && s.id === turn) {
      const q = g.player,
        a = atan2(q.x - b.x, q.z - b.z),
        side = (k % 2 ? 1 : -1) * (2.1 + Math.floor(k / 2) * 0.95),
        deep = 1.1 + Math.floor(k / 2) * 0.55;
      p.brace = true;
      return go(p, q.x + cos(a) * side + sin(a) * deep, q.z - sin(a) * side + cos(a) * deep, 8);
    }
    const o = FINALE.trunk ?? { x: 0, z: -30 },
      nth = g.raid.squads.indexOf(s),
      tree = atan2(o.x - S.cx, o.z - S.cz),
      // 一組站一段，組和組之間留一點空。樹那一側空著，她的背後不站人
      arc = (PI * 2 - 1.5) / g.raid.squads.length,
      at = tree + PI + (nth - (g.raid.squads.length - 1) / 2) * arc + (((k + 0.5) / s.men.length - 0.5) * arc * 0.66 + p.dx * 0.02),
      r = 15.6 + (k % 2) * 1.3 + p.dz;
    v.set(S.cx + sin(at) * r, 0, S.cz + cos(at) * r);
    const d = hypot(v.x, v.z),
      most = CFG.arena.r - 1.8;
    if (d > most) v.multiplyScalar(most / d);
    p.brace = p.kind === 'shield' && !!f;
    go(p, v.x, v.z);
  }

  /* ---------- 倒下、醒來 ---------- */
  function lie(p) {
    p.down = 'sleep';
    p.vx = p.vz = p.push = 0;
    p.until = 0;
    p.act = '';
    crowd.play(p.m, 'fall', { fade: 0.12, again: true });
    p.lie = 0;
  }
  function rise(p) {
    p.down = null;
    p.sink = 0;
    crowd.play(p.m, 'fall', { fade: 0.2, rate: -1.25, again: true });
    p.act = 'rise';
    p.until = 1.15;
  }
  function settle(g, dt) {
    for (const p of P) {
      const r = g.raid.men[p.m.i];
      if (r.down && !p.down) lie(p);
      if (!r.down && p.down && !S.over) rise(p);
      if (!p.down) {
        p.m.y += (0 - p.m.y) * ease(8, dt);
        continue;
      }
      p.lie += dt;
      if (p.m.clip === 'fall' && p.lie > 1.45) crowd.play(p.m, 'sleep', { fade: 0.4 });
      // 二十秒沒有人來：沉進地裡，樹根跟著收下去
      p.sink = r.down === 'gone' ? min(1, p.sink + dt / 1.8) : max(0, p.sink - dt);
      p.m.y = -1.5 * p.sink * p.sink;
    }
  }

  // 整組被震退，盾還舉著
  function shove(id, d) {
    const b = game().boss,
      team = teams[id].filter(p => !p.down);
    for (const p of team) {
      p.pf = atan2(p.m.x - b.x, p.m.z - b.z);
      p.push = d * (0.85 + 0.35 * rnd());
      crowd.play(p.m, 'brace', { fade: 0.06 });
      p.act = 'brace';
      p.until = 0.5;
    }
    return team;
  }
  // 一劍落在一整組的盾上：往後頂一點，前三個人的盾冒火花
  function clang(id, k = 1) {
    if (!id) return;
    for (const p of shove(id, 0.12 * k).slice(0, 3))
      sparks.fire('steel', { x: p.m.x - sin(p.pf) * 0.5, z: p.m.z - cos(p.pf) * 0.5, y: 1.1, f: p.pf + PI, spread: 1.3, up: 0.8 });
  }
  const api = {
    crowd,
    people: P,
    // 反天使要知道睡著的人在哪裡（fx/anti-angel.mjs）：who 是 'r' 加上第幾個人
    find: who => (who?.[0] === 'r' && P[+who.slice(1)]) || null,
    chest: (p, at) => crowd.chest(p.m, at),
    // 接了 Switch 的那一組：她的劍落在盾上（和其他人的 jolt 同一個用法，只看第一個數）
    line: { jolt: k => clang(game().raid?.front, k) },
    // 十三劍：站在玩家兩側的那一組也頂著這一劍
    brave() {
      const { state, fin } = game().boss;
      if (state === 'finale' && fin.n < 12) clang('shield' + (Math.floor(fin.n / 4) + 1), 1);
    },
    ON: {
      // 前排頂住了：盾上一片火花，整排往後滑
      raidBlock(e) {
        const team = shove(e.id, 0.9);
        for (const p of team) sparks.fire('steel', { x: p.m.x - sin(p.pf) * 0.5, z: p.m.z - cos(p.pf) * 0.5, y: 1.05, f: p.pf + PI, spread: 1.3, up: 0.7 });
        sfx('guard', { gain: 0.55, rate: 0.72 });
        sfx('guard', { gain: 0.35, rate: 0.9 });
      },
      raidCut(e) {
        const p = teams[e.id].filter(q => !q.down)[e.n],
          b = game().boss;
        if (!p) return;
        const f = atan2(b.x - p.m.x, b.z - p.m.z);
        sparks.fire('cut', { x: b.x - sin(f) * 0.35, z: b.z - cos(f) * 0.35, y: 1.15, f: f + PI, spread: 1, up: 0.5 });
        if (e.n % 2 === 0) sfx('swing', { gain: 0.3, rate: 0.9 + 0.06 * e.n });
      },
      raidGash(e) {
        const o = rootAt(game().boss);
        sparks.fire('bark', { x: o.x, z: o.z, y: 0.5, f: rnd() * 6, spread: PI, up: 1 });
        sfx('cut', { gain: 0.22, rate: 0.9 + 0.1 * (e.n % 3) });
      },
      raidSleep(e) {
        const { m } = P[e.i];
        sparks.fire('petal', { x: m.x, z: m.z, y: 1.1, f: m.f, spread: PI, up: 0.8 });
      },
      raidTwelve() {
        S.wave = 0.001;
      },
    },
    // 每一格：在她與玩家都擺好之後。照規則的時間走：慢動作的時候，他們也一起慢
    update(raw, g) {
      const R = g.raid;
      crowd.show(!!R);
      if (!R) return;
      const b = g.boss,
        dt = g.over ? raw : clamp(g.time - S.time, 0, 0.1);
      S.time = g.time;
      // 陣形的中心慢慢跟著她。她在附近走動時不跟，才不會整隊一直碎步
      if (S.fresh) {
        S.cx = b.x;
        S.cz = b.z;
      }
      const dx = b.x - S.cx,
        dz = b.z - S.cz,
        d = hypot(dx, dz);
      if (d > 2.6) {
        const k = ((d - 2.6) / d) * ease(2.6, dt);
        S.cx += dx * k;
        S.cz += dz * k;
      }
      S.over = b.state === 'freed' ? 1 : g.over === 'lose' ? 2 : 0;
      settle(g, dt);
      if (!S.over) order(g, dt);
      else if (S.over === 2 && b.bar < 3) {
        // 戰敗：剩下的人由近到遠一個個睡著
        S.wave += dt;
        for (const p of P) if (!p.down && S.wave > 0.5 + hypot(p.m.x - b.x, p.m.z - b.z) * 0.09 + p.lag) lie(p);
      }
      if (S.fresh) {
        // 登場演出還在播：先站在出發的位置，開打前兩秒才散開
        S.fresh = b.state === 'intro' && b.dur - b.t > 2.1;
        for (const p of P) Object.assign(p.m, { x: p.gx, z: p.gz, f: atan2(b.x - p.gx, b.z - p.gz) });
      }
      for (const p of P) if (!p.down) walk(p, dt, b);
      apart(g, dt);
      fade(g, raw);
      crowd.update(dt);
      beds.update(dt, P, g);
      sparks.update(dt);
    },
    clear() {
      Object.assign(S, { fresh: true, over: 0, wave: 0, time: 0 });
      for (const p of P) {
        Object.assign(p, { down: null, sink: 0, act: '', until: 0, push: 0, vx: 0, vz: 0, beat: -1, ca: undefined, cuts: undefined, joined: null });
        p.m.y = 0;
        crowd.play(p.m, 'hold', { fade: 0.01, again: true });
      }
      for (const id in squads) Object.assign(squads[id], { cell: -1, front: false, out: 0 });
      beds.clear();
      sparks.clear();
    },
    dispose() {
      crowd.dispose();
      beds.dispose();
      sparks.dispose();
    },
  };
  // 站在鏡頭與玩家之間、或貼著鏡頭的人淡掉
  function fade(g, dt) {
    const c = camera.position,
      q = g.player,
      x = q.x - c.x,
      z = q.z - c.z,
      l2 = x * x + z * z || 1;
    for (const p of P) {
      const { m } = p,
        k = clamp(((m.x - c.x) * x + (m.z - c.z) * z) / l2),
        off = hypot(m.x - c.x - x * k, m.z - c.z - z * k),
        near = hypot(m.x - c.x, m.z - c.z),
        hide = (k > 0 && k < 0.94 && off < 1.15) || near < 4.4;
      m.here += ((hide ? 0.14 : 1) - m.here) * ease(13, dt);
      if (m.here > 0.985) m.here = 1;
    }
  }
  return api;
}
