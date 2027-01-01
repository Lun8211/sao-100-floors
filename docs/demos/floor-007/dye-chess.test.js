const C = require('./dye-chess.js');
let fail = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + msg); if (!cond) fail++; };

// 1. 同 seed 重跑 10 次結果一致 (deterministic, 無隱藏隨機)
for (const seed of [1, 7, 42, 20261231]) {
  const runs = [];
  for (let i = 0; i < 10; i++) {
    let s = C.newGame(seed);
    const path = C.solve(seed) || [];
    for (const a of path) s = C.applyAction(s, a).state;
    runs.push(JSON.stringify(s));
  }
  ok(runs.every(r => r === runs[0]), `seed ${seed} x10 identical, final=${JSON.parse(runs[0]).status}`);
}
// 2. 不買情報可通關 (BFS, AP=16) — seeds 1..30
let solved = 0; const lens = [];
for (let seed = 1; seed <= 30; seed++) {
  const p = C.solve(seed);
  if (p) { solved++; lens.push(p.length); }
}
console.log(`solvable without intel: ${solved}/30, solution lengths ${Math.min(...lens)}-${Math.max(...lens)}`);
ok(solved >= 27, 'at least 27/30 seeds solvable without intel');
// 3. 買滿情報: intent 預測 == 實際行動 (wait 一回合後老手落點)
{
  let s = C.newGame(7);
  for (let i = 0; i < 3; i++) s = C.applyAction(s, { type: 'intel', enemy: i }).state;
  ok(s.ap === C.AP_MAX - 2, 'intel costs AP (情報即步數): ap=' + s.ap);
  let allMatch = true;
  for (let t = 0; t < 5 && s.status === 'playing'; t++) {
    const predicted = C.intents(s);
    const before = s.enemies.map(e => ({ pinned: e.pinned }));
    if (s.pendingAugment) s = C.applyAction(s, { type: 'augment', id: s.pendingAugment[0] }).state;
    s = C.applyAction(s, { type: 'wait' }).state;
    s.enemies.forEach((e, i) => {
      // pinned 敵人不動; 其餘應落在預測格 (除非前一位老手移動改變阻擋, 記錄之)
      if (!before[i].pinned && (e.x !== predicted[i].x || e.y !== predicted[i].y)) allMatch = false;
    });
  }
  ok(allMatch, 'full-intel intent prediction matches actual enemy moves (wait line)');
}
// 4. 情報買滿仍可通關 (AP 16-3=13)
{
  let n = 0;
  for (let seed = 1; seed <= 30; seed++) if (C.solve(seed, C.AP_MAX - 2)) n++;
  console.log(`solvable after buying all intel (AP 13): ${n}/30`);
  ok(n >= 20, 'buying all intel does not make game unwinnable (>=20/30)');
}
// 5. 非法行動拒絕
{
  const s = C.newGame(1);
  ok(!C.applyAction(s, { type: 'move', piece: 'client', x: 0, y: 0 }).ok, 'illegal move rejected');
  ok(!C.applyAction(s, { type: 'intel', enemy: 99 }).ok, 'bad intel target rejected');
}

// 6. 調易: AP20、首購免費、三選一
{
  const s0 = C.newGame(7);
  ok(C.AP_MAX === 20 && s0.ap === 20, 'AP 20');
  ok(C.intelPrice(s0) === 0, 'first intel free');
  let s = s0;
  for (let i = 0; i < 3 && s.status === 'playing' && !s.pendingAugment; i++) s = C.applyAction(s, { type: 'wait' }).state;
  ok(!!s.pendingAugment && s.pendingAugment.length === 3, 'augment 3-choice at turn 3: ' + s.pendingAugment);
  const r = C.applyAction(s, { type: 'augment', id: s.pendingAugment[0] });
  ok(r.ok && !r.state.pendingAugment, 'augment applied');
}
// 7. 支配種強化/主角潛行/身份
{
  let s = C.newGame(7);
  ok(s.enemies.every(e => e.hp === 3 && e.alive), 'guard hp3');
  ok(s.identity >= 0 && s.identity <= 2 && C.newGame(7).identity === s.identity, 'hidden identity deterministic seed');
  const g = s.guards[0];
  const far = C.legalActions(s).some(a => a.type === 'move' && a.piece === 'g0' && Math.abs(a.x-g.x)+Math.abs(a.y-g.y) === 2);
  ok(far, 'dominant species moves 2 cells');
  // place guard adjacent enemy and pin-attack
  s.guards[0].x = s.enemies[0].x; s.guards[0].y = Math.min(6, s.enemies[0].y + 1);
  if (s.guards[0].y === s.enemies[0].y) s.guards[0].y--;
  const r = C.applyAction(s, { type: 'pin', guard: 0, enemy: 0 });
  ok(r.ok && r.state.enemies[0].hp === 1 && r.state.chain === 1, 'dominant clash -2HP chain x1 hp=' + (r.state.enemies[0]||{}).hp);
  const st = C.applyAction(C.newGame(7), { type: 'stealth' });
  ok(st.ok && st.state.stealth === 1, 'protagonist stealth 2 turns ticking');
}

process.exit(fail ? 1 : 0);
