// F007 染紋競技規則 core — deterministic core (browser + node)
// seed 只決定開局重排,
// 對局中守衛按習慣 deterministic 行動, 同局面必同結果。
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.ChessIntel = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var W = 6, H = 7, AP_MAX = 20;
  var HABITS = [
    { id: 'midline', name: '搶中線', text: '落後必搶中線: 先往中央兩欄靠, 到中線後直線逼近主角。' },
    { id: 'charger', name: '直線衝鋒', text: '與主角同欄時衝 2 格, 否則橫移 1 格對齊主角欄位。' },
    { id: 'hunter', name: '獵牽制者', text: '優先逼近最近的支配種; 每第 3 回合改斜線逼近主角(雙攻前搖)。' }
  ];
  function rng(seed) { // mulberry32, 只用於開局重排
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clone(s) { return JSON.parse(JSON.stringify(s)); }
  function key(x, y) { return x + ',' + y; }

  function newGame(seed) {
    var r = rng(seed);
    var cols = [0, 1, 2, 3, 4, 5];
    // Fisher-Yates with seeded rng: 重排守衛欄位與習慣配對
    for (var i = cols.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1)); var t = cols[i]; cols[i] = cols[j]; cols[j] = t;
    }
    var habits = [0, 1, 2];
    for (var k = habits.length - 1; k > 0; k--) {
      var m = Math.floor(r() * (k + 1)); var u = habits[k]; habits[k] = habits[m]; habits[m] = u;
    }
    var clientCol = 2 + Math.floor(r() * 2); // 2 or 3
    var wireCols = [0,1,2,3,4,5];
    for (var wi = wireCols.length - 1; wi > 0; wi--) { var wj = Math.floor(r() * (wi + 1)); var wt = wireCols[wi]; wireCols[wi] = wireCols[wj]; wireCols[wj] = wt; }
    var wires = wireCols.slice(0, 3).sort(function(a,b){return a-b;}).map(function (x) { return { x: x, y: 3, active: true }; }); // 感應絲線陣列: 中段走廊3格, seed決定位置
    return {
      seed: seed, turn: 0, ap: AP_MAX, status: 'playing', log: [], intelBought: 0, augments: [], pendingAugment: null, pinBonus: 0, shield: false, intelFree: false,
      identity: Math.floor(r() * 3), chain: 0, stealth: 0, scent: 0, alarms: 0, moveStreak: 0, wires: wires, gateLocked: 0, // 嗅覺震動警戒: scent=警戒值 alarms=全場警報次數 moveStreak=主角連續移動(速度)
      client: { x: clientCol, y: H - 1 },
      guards: [{ x: clientCol - 1, y: H - 1, alive: true }, { x: clientCol + 1, y: H - 1, alive: true }],
      dealer: { x: 5, y: 0 }, // 莊家子: 不攻擊, 支配種相鄰時情報免費
      enemies: [0, 1, 2].map(function (n) {
        return { x: cols[n * 2], y: 1 + (n % 2), habit: habits[n], pinned: 0, immune: false, revealed: false, hp: 3, alive: true };
      })
    };
  }
  function occupied(s, x, y, ignore) {
    if (s.client.x === x && s.client.y === y && ignore !== 'client') return 'client';
    for (var i = 0; i < s.guards.length; i++)
      if (s.guards[i].alive && s.guards[i].x === x && s.guards[i].y === y && ignore !== 'g' + i) return 'g' + i;
    for (var j = 0; j < s.enemies.length; j++)
      if (s.enemies[j].alive !== false && s.enemies[j].x === x && s.enemies[j].y === y && ignore !== 'e' + j) return 'e' + j;
    if (s.dealer.x === x && s.dealer.y === y) return 'dealer';
    return null;
  }
  function sign(n) { return n > 0 ? 1 : n < 0 ? -1 : 0; }

  // 守衛下一步(純函數): 回傳目標格, 不改 state。情報揭露與實際行動共用此函數,
  // 保證「買滿情報必能預測每一步」。
  function enemyIntent(s, idx, forTurn) {
    if (forTurn === undefined) forTurn = s.turn + 1;
    var e = s.enemies[idx];
    if (e.alive === false) return { x: e.x, y: e.y, pinned: true };
    if (e.pinned > 0) return { x: e.x, y: e.y, pinned: true };
    var c = s.client, nx = e.x, ny = e.y;
    if (e.habit === 0) { // 搶中線
      if (e.x < 2) nx = e.x + 1; else if (e.x > 3) nx = e.x - 1;
      else { ny = e.y + sign(c.y - e.y); nx = e.x + sign(c.x - e.x); if (Math.abs(c.x - e.x) > 0 && ny !== e.y) nx = e.x; }
    } else if (e.habit === 1) { // 直線衝鋒
      if (e.x === c.x) ny = e.y + 2 * sign(c.y - e.y);
      else nx = e.x + sign(c.x - e.x);
    } else { // 獵牽制者
      if (forTurn % 3 === 0) { nx = e.x + sign(c.x - e.x); ny = e.y + sign(c.y - e.y); }
      else {
        var best = null, bd = 99;
        s.guards.forEach(function (g) {
          if (!g.alive) return;
          var d = Math.abs(g.x - e.x) + Math.abs(g.y - e.y);
          if (d < bd) { bd = d; best = g; }
        });
        var tgt = best || c;
        if (Math.abs(tgt.x - e.x) >= Math.abs(tgt.y - e.y)) nx = e.x + sign(tgt.x - e.x);
        else ny = e.y + sign(tgt.y - e.y);
      }
    }
    nx = Math.max(0, Math.min(W - 1, nx)); ny = Math.max(0, Math.min(H - 1, ny));
    // 被其他守衛/莊家擋住則停留(deterministic)
    var occ = occupied(s, nx, ny, 'e' + idx);
    if (occ && occ !== 'client' && occ[0] !== 'g') { nx = e.x; ny = e.y; }
    return { x: nx, y: ny, pinned: false };
  }

  // 同時結算: 先由同一局面算出全部意圖, 撞格時序號小者先到、其餘停留。
  // UI 顯示的預測與實際行動共用此函數, 保證買滿情報可預測每一步。
  function intents(s, forTurn) {
    var claimed = {}, out = [];
    for (var i = 0; i < s.enemies.length; i++) {
      var it = enemyIntent(s, i, forTurn);
      var k = it.x + ',' + it.y;
      if (!it.pinned && claimed[k] && (it.x !== s.enemies[i].x || it.y !== s.enemies[i].y))
        it = { x: s.enemies[i].x, y: s.enemies[i].y, pinned: false, blocked: true };
      claimed[k] = true; out.push(it);
    }
    return out;
  }
  // 嗅覺與震動警戒(反隱身): 隱蔽擋視覺不擋嗅覺。主角移動後結算:
  // 距任一存活守衛 <=1 格=嗅覺命中警戒+2; 連續移動>=2回合(速度快/腳步震動)且距<=2 警戒+1。
  // 警戒>=2 觸發全場警報: 隱蔽解除、行動點-2、警戒清零; 第2次警報=被逮落敗。等待/隱蔽(放慢)警戒-1。
  function scentCheck(s, movedClient) {
    if (!movedClient) { s.moveStreak = 0; if (s.scent > 0) s.scent--; return; }
    s.moveStreak = (s.moveStreak || 0) + 1;
    var dmin = 99;
    s.enemies.forEach(function (e) { if (e.alive !== false) dmin = Math.min(dmin, Math.abs(e.x - s.client.x) + Math.abs(e.y - s.client.y)); });
    var gain = 0, why = '';
    if (dmin <= 1) { gain = 2; why = '嗅覺命中(距守衛' + dmin + '格)'; }
    else if (dmin <= 2 && s.moveStreak >= 2) { gain = 1; why = '腳步震動(連續移動' + s.moveStreak + '回合,距守衛' + dmin + '格)'; }
    if (!gain) return;
    s.scent = (s.scent || 0) + gain;
    s.log.push('👃 警戒+' + gain + ' ' + why + ' 警戒值' + s.scent + '/2');
    if (s.scent >= 2) {
      s.scent = 0; s.alarms = (s.alarms || 0) + 1; s.stealth = 0; s.ap -= 2; s.moveStreak = 0;
      s.log.push('🚨 全場警報x' + s.alarms + ': 隱蔽解除 行動點-2');
      if (s.alarms >= 2) { s.status = 'lost'; s.log.push('警報兩次,主角被守衛逮住'); }
    }
  }
  function enemyPhase(s) {
    var its = intents(s, s.turn); // turn 已遞增
    for (var i = 0; i < s.enemies.length; i++) {
      var e = s.enemies[i];
      if (e.alive === false) continue;
      if (e.pinned > 0) { e.pinned--; if (e.pinned === 0) e.immune = true; continue; }
      e.x = its[i].x; e.y = its[i].y; e.immune = false;
    }
    // 同時結算後才判逮住/棄子, 與 intents 預測一致
    s.enemies.forEach(function (e) { if (e.alive === false) return;
      s.guards.forEach(function (g) {
        if (g.alive && g.x === e.x && g.y === e.y) { g.alive = false; s.log.push('支配種棄子擋下守衛'); }
      });
      if (e.x === s.client.x && e.y === s.client.y) { if (s.stealth > 0) { s.log.push('主角潛行隱蔽，守衛擦身而過'); } else if (s.shield) { s.shield = false; e.y = Math.max(0, e.y - 2); s.log.push('提燈庇護抵擋一次'); } else { s.status = 'lost'; s.log.push('主角被守衛逮住'); } }
    });
  }

  // action: {type:'move',piece:'client'|'g0'|'g1',x,y} | {type:'pin',guard:0|1,enemy:n}
  //       | {type:'intel',enemy:n} | {type:'wait'}
  // 情報即步數: intel 耗 1 AP 且不觸發守衛行動(買情報是思考, 不是落子);
  // 但 AP 總量有限, 買越多能走的步越少。莊家子相鄰支配種時情報免費。
  var AUGMENTS = [
    { id: 'ap4', name: '潮汐步', text: '行動點 +4' },
    { id: 'pin1', name: '鐵索', text: '牽制持續 +1 回合' },
    { id: 'shield', name: '提燈庇護', text: '主角被逮住時抵擋一次' },
    { id: 'intel', name: '情報網', text: '情報全免費' },
    { id: 'revive', name: '喚回', text: '復活一隻支配種（無陣亡則 +2 行動點）' }
  ];
  function augmentChoices(s) {
    var r = rng(s.seed + s.turn * 7919), pool = AUGMENTS.slice(), out = [];
    for (var i = 0; i < 3; i++) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0].id);
    return out;
  }
  function intelPrice(s) {
    if (s.intelBought === 0 || s.intelFree) return 0; // 首購免費
    var near = s.guards.some(function (g) {
      return g.alive && Math.abs(g.x - s.dealer.x) + Math.abs(g.y - s.dealer.y) === 1;
    });
    return near ? 0 : 1;
  }
  function applyAction(s0, a) {
    var s = clone(s0);
    if (s.status !== 'playing') return { ok: false, reason: 'game-over', state: s0 };
    if (a.type === 'augment') {
      if (!s.pendingAugment || s.pendingAugment.indexOf(a.id) < 0) return { ok: false, reason: 'bad-augment', state: s0 };
      s.augments.push(a.id); s.pendingAugment = null;
      if (a.id === 'ap4') s.ap += 4;
      else if (a.id === 'pin1') s.pinBonus += 1;
      else if (a.id === 'shield') s.shield = true;
      else if (a.id === 'intel') s.intelFree = true;
      else if (a.id === 'revive') { var dead = s.guards.find(function (g) { return !g.alive; });
        if (dead) { dead.alive = true; dead.x = s.client.x; dead.y = Math.min(H - 1, s.client.y + 1); } else s.ap += 2; }
      s.log.push('強化: ' + a.id);
      return { ok: true, state: s };
    }
    if (s.pendingAugment) return { ok: false, reason: 'choose-augment', state: s0 };
    if (a.type === 'intel') {
      var e = s.enemies[a.enemy];
      if (!e || e.revealed) return { ok: false, reason: 'already-revealed', state: s0 };
      var price = intelPrice(s);
      if (s.ap < price) return { ok: false, reason: 'no-ap', state: s0 };
      s.ap -= price; s.intelBought++; e.revealed = true;
      s.log.push('情報: 守衛' + (a.enemy + 1) + ' 習慣「' + HABITS[e.habit].name + '」');
      if (s.ap <= 0) s.status = 'lost';
      return { ok: true, state: s };
    }
    if (s.ap < 1) return { ok: false, reason: 'no-ap', state: s0 };
    if (a.type === 'move') {
      var p = a.piece === 'client' ? s.client : s.guards[Number(a.piece[1])];
      if (!p || p.alive === false) return { ok: false, reason: 'dead', state: s0 };
      var dist = Math.abs(a.x - p.x) + Math.abs(a.y - p.y); var maxDist = a.piece === 'client' ? 1 : 2; // 支配種強化: 一步跨2格
      if (dist < 1 || dist > maxDist) return { ok: false, reason: 'not-adjacent', state: s0 };
      if (a.x < 0 || a.x >= W || a.y < 0 || a.y >= H) return { ok: false, reason: 'oob', state: s0 };
      if (occupied(s, a.x, a.y, a.piece)) return { ok: false, reason: 'occupied', state: s0 };
      if (a.piece === 'client' && a.y === 0 && (s.gateLocked || 0) > 0) return { ok: false, reason: 'gate-locked', state: s0 };
      p.x = a.x; p.y = a.y;
      if (a.piece === 'client') { var wr = (s.wires || []).find(function (w) { return w.active && w.x === a.x && w.y === a.y; });
        if (wr) { wr.active = false; s.gateLocked = 2; s.scent = (s.scent || 0) + 1;
          var pos0 = s.enemies.map(function (e) { return { x: e.x, y: e.y }; });
          s.enemies.forEach(function (e, i) { var q = pos0[(i + 1) % pos0.length]; e.x = q.x; e.y = q.y; }); // 換怪物: 守衛位置輪換
          s.log.push('🕸️ 碰觸感應絲線: 安全門鎖定2回合, 守衛換位, 警戒+1'); } }
    } else if (a.type === 'pin') {
      var g = s.guards[a.guard], en = s.enemies[a.enemy];
      if (!g || !g.alive || !en) return { ok: false, reason: 'bad-pin', state: s0 };
      if (Math.abs(g.x - en.x) + Math.abs(g.y - en.y) !== 1) return { ok: false, reason: 'not-adjacent', state: s0 };
      if (en.alive === false) return { ok: false, reason: 'dead', state: s0 };
      if (en.pinned > 0 || en.immune) return { ok: false, reason: 'pin-immune', state: s0 };
      // 支配種強化: 對撞傷害2(守衛HP3)、擊退1格、牽制3回合、連鎖計數、擊破固定返還1AP
      en.hp = (en.hp === undefined ? 3 : en.hp) - 2; s.chain = (s.chain || 0) + 1;
      var kx = en.x + sign(en.x - g.x), ky = en.y + sign(en.y - g.y);
      if (kx >= 0 && kx < W && ky >= 0 && ky < H && !occupied(s, kx, ky, 'e' + a.enemy)) { en.x = kx; en.y = ky; }
      if (en.hp <= 0) { en.alive = false; en.pinned = 0; s.ap += 1; s.log.push('支配種對撞擊破守衛' + (a.enemy + 1) + ' 連鎖x' + s.chain + ' AP+1'); }
      else { en.pinned = 3 + (s.pinBonus || 0); s.log.push('支配種對撞守衛' + (a.enemy + 1) + ' -2HP 擊退牽制3回合 連鎖x' + s.chain); }
    } else if (a.type === 'disarm') { var dw = (s.wires || []).find(function (w) { return w.active && w.x === a.x && w.y === a.y; });
      if (!dw) return { ok: false, reason: 'no-wire', state: s0 };
      var near = [s.client].concat(s.guards.filter(function (g) { return g.alive; })).some(function (p) { return Math.abs(p.x - dw.x) + Math.abs(p.y - dw.y) === 1; });
      if (!near) return { ok: false, reason: 'not-adjacent', state: s0 };
      dw.active = false; if (s.scent > 0) s.scent--; s.log.push('🔍 索敵偵察拆解絲線(' + dw.x + ',' + dw.y + '), 警戒-1');
    } else if (a.type === 'stealth') { if (s.stealth > 0) return { ok: false, reason: 'already-stealth', state: s0 }; s.stealth = 2; s.log.push('主角潛行隱蔽2回合'); }
    else if (a.type !== 'wait') return { ok: false, reason: 'unknown', state: s0 };
    s.ap -= 1; s.turn += 1;
    scentCheck(s, a.type === 'move' && a.piece === 'client');
    if (s.status === 'lost') return { ok: true, state: s };
    if (s.client.y === 0) { s.status = 'won'; s.log.push('護送主角到對岸'); return { ok: true, state: s }; }
    enemyPhase(s); if (s.stealth > 0) s.stealth--; if ((s.gateLocked || 0) > 0) s.gateLocked--;
    if (s.status === 'playing' && (s.turn === 3 || s.turn === 6)) s.pendingAugment = augmentChoices(s);
    if (s.status === 'playing' && s.ap <= 0) { s.status = 'lost'; s.log.push('行動點耗盡'); }
    return { ok: true, state: s };
  }

  function legalActions(s) {
    if (s.pendingAugment) return s.pendingAugment.map(function (id) { return { type: 'augment', id: id }; });
    var acts = [{ type: 'wait' }]; if (!s.stealth) acts.push({ type: 'stealth' });
    (s.wires || []).forEach(function (w) { if (w.active && [s.client].concat(s.guards.filter(function(g){return g.alive;})).some(function(p){return Math.abs(p.x-w.x)+Math.abs(p.y-w.y)===1;})) acts.push({ type: 'disarm', x: w.x, y: w.y }); });
    var pieces = ['client', 'g0', 'g1'];
    pieces.forEach(function (pid) {
      var p = pid === 'client' ? s.client : s.guards[Number(pid[1])];
      if (!p || p.alive === false) return;
      var dirs = pid === 'client' ? [[1,0],[-1,0],[0,1],[0,-1]] : [[1,0],[-1,0],[0,1],[0,-1],[2,0],[-2,0],[0,2],[0,-2],[1,1],[1,-1],[-1,1],[-1,-1]];
      dirs.forEach(function (d) {
        var x = p.x + d[0], y = p.y + d[1];
        if (x >= 0 && x < W && y >= 0 && y < H && !occupied(s, x, y, pid))
          acts.push({ type: 'move', piece: pid, x: x, y: y });
      });
    });
    s.guards.forEach(function (g, gi) {
      if (!g.alive) return;
      s.enemies.forEach(function (e, ei) {
        if (e.alive !== false && Math.abs(g.x - e.x) + Math.abs(g.y - e.y) === 1 && e.pinned === 0 && !e.immune)
          acts.push({ type: 'pin', guard: gi, enemy: ei });
      });
    });
    return acts;
  }
  function stateKey(s) {
    return [s.client.x, s.client.y,
      s.guards.map(function (g) { return g.alive ? g.x + ',' + g.y : 'x'; }).join(';'),
      s.enemies.map(function (e) { return e.x + ',' + e.y + ',' + e.pinned + ',' + (e.immune ? 1 : 0) + ',' + (e.hp === undefined ? 3 : e.hp); }).join(';') + '|' + (s.stealth || 0),
      s.turn % 3, s.ap, s.scent || 0, s.alarms || 0, s.gateLocked || 0, (s.wires||[]).map(function(w){return w.active?1:0;}).join(''), Math.min(2, s.moveStreak || 0), (s.pendingAugment||[]).join(','), s.pinBonus, s.shield?1:0].join('|');
  }
  // BFS 證明可通關(不買情報)。回傳最短行動序列或 null。
  function solve(seed, maxAp) {
    var start = newGame(seed); if (maxAp) start.ap = maxAp;
    var seen = {}; seen[stateKey(start)] = true;
    var queue = [{ s: start, path: [], score: start.client.y * 10 }];
    function pushHeap(item) { queue.push(item); var i = queue.length - 1;
      while (i > 0) { var par = (i - 1) >> 1; if (queue[par].score <= queue[i].score) break;
        var tmp = queue[par]; queue[par] = queue[i]; queue[i] = tmp; i = par; } }
    function popHeap() { var top = queue[0], last = queue.pop();
      if (queue.length) { queue[0] = last; var i = 0;
        for (;;) { var l = i * 2 + 1, r = l + 1, m = i;
          if (l < queue.length && queue[l].score < queue[m].score) m = l;
          if (r < queue.length && queue[r].score < queue[m].score) m = r;
          if (m === i) break; var tmp = queue[m]; queue[m] = queue[i]; queue[i] = tmp; i = m; } }
      return top; }
    var iter = 0;
    while (queue.length && iter++ < 200000) {
      var cur = popHeap();
      var acts = legalActions(cur.s);
      for (var i = 0; i < acts.length; i++) {
        var r = applyAction(cur.s, acts[i]);
        if (!r.ok) continue;
        var path = cur.path.concat([acts[i]]);
        if (r.state.status === 'won') return path;
        if (r.state.status !== 'playing') continue;
        var k = stateKey(r.state);
        if (!seen[k]) { seen[k] = true;
          pushHeap({ s: r.state, path: path, score: r.state.client.y * 20 + path.length + (r.state.scent||0) * 3 + (r.state.alarms||0) * 10 + r.state.enemies.reduce(function(a,e){return a+(e.alive?e.hp:0);},0) }); }
      }
    }
    return null;
  }
  return { W: W, H: H, AP_MAX: AP_MAX, HABITS: HABITS, newGame: newGame,
    applyAction: applyAction, enemyIntent: enemyIntent, intents: intents, intelPrice: intelPrice,
    legalActions: legalActions, solve: solve, clone: clone, AUGMENTS: AUGMENTS, augmentChoices: augmentChoices };
});
