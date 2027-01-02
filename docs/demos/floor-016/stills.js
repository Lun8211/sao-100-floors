// 《守爐》：幫巴魯看三座蒸餾器一分鐘。火要剛好——太弱不出水，太旺鹹水會滾進罐子。
// 點一下丟一根柴，罐子滿了點一下換罐；湖風灌進哪一座，那一座的柴就燒得快。
// 難度與獎金未經真人測試。ai_assisted: true，human_reviewed: false。
import * as THREE from 'three';
import { draw, PAL } from './stage.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), rnd = (a, b) => a + Math.random() * (b - a);
/** sec 時間；band 出水的溫度範圍；boil 滾沸；log 每根柴的燃料；burn 每秒燒掉多少；jar 一罐要幾秒；gusts 為 [時刻, 第幾座] */
export const FIRE = { sec: 60, band: [.5, .8], boil: .89, log: .36, burn: .056, jar: 8, gust: 5.5, gusts: [[14, 2], [28, 0], [42, 1]], need: [14, 10, 6, 0], prize: [90, 60, 35, 15] };
export const heatOf = fuel => 1 - Math.exp(-2.1 * fuel);
const XS = [-2.95, -.35, 2.25], SC = [1, 1.12, .96], STAND = [-1.9, .42, 1.6], PILES = [-1.2, 1.02], SPOUT = i => [XS[i] + 1.4 * SC[i], -1.35 + .71 * SC[i]], MOUTH = i => -1.35 + .77 * SC[i]; // 三座大小不同，出水口與爐口跟著縮放

export function createStills(C) {
  const { L, stage, world, scene, P, sound, vfx, record } = C, F = world.spots.still, FI = world.spots.fires, view = { p: v3(), l: v3(), fov: 60, ease: 5 }, at = (a, b, c) => v3(...F.at(a, b, c)), S = XS.map((x, i) => ({ x, i, fuel: .46, heat: .5, fill: 0, boil: 0, wind: 0, puff: 0, drip: 0 })), logs = [], jars = []; let phase = 'count', t = 0, clock = 0, sel = 1, act = null, queue = false, done = 0, spilt = 0, stream, shown = 9, keys = {}, pace = 0, carry = 1, flash = [0, 0, 0], card = false, note = '';
  const hand = new THREE.Object3D(), piles = [], v = v3(), LX = v3(), LZ = v3(), spot = i => at(STAND[i], 0, .16);
  const steamAt = (i, n = 1, hot = 0) => { const p = at(XS[i], 1.5, -.7); for (let k = 0; k < n; k++) vfx.dust(p.x + rnd(-.3, .3), p.y + rnd(-.2, .4), p.z + rnd(-.3, .3), .5 + hot * .5, 0xe6ece8); };
  function reset() { phase = 'count'; t = clock = done = spilt = 0; shown = 9; sel = 1; act = null; queue = false; card = false; for (const s of S) Object.assign(s, { fuel: .46, heat: .5, fill: 0, boil: 0, wind: 0 }); for (const j of jars) { j.off(); j.o.removeFromParent(); } jars.length = 0; P.pos.copy(spot(1)); P.yaw = F.ry + Math.PI; C.snap(); stage.tip(C.touch ? L('點蒸餾器：走過去丟一根柴；罐子滿了就換罐', 'Tap a still to walk over and add a log. When its jar is full, tap to swap it') : L('A／D 或滑鼠選爐子，空白鍵或左鍵丟一根柴；罐子滿了就換罐', 'A/D or mouse picks a still. Space or click adds a log, or swaps a full jar')); score(); }
  const score = () => stage.score(`<b>${done}</b> ${L('罐清水', 'jars')}<br>${Math.max(0, Math.ceil(FIRE.sec - clock))} ${L('秒', 's')}`);
  /** 丟柴或換罐；人還沒走到就先記著，到了再做 */
  function go() { const s = S[sel]; if (act) { queue = true; return; } if (P.pos.distanceTo(spot(sel)) > .25) { queue = true; return; } queue = false; if (s.fill >= 1) { act = { k: 'jar', t: 0, s }; } else act = { k: 'log', t: 0, s }; }
  function fly(s) { // 柴從手上飛進爐口
    const o = new THREE.Object3D(); hand.getWorldPosition(o.position); hand.getWorldQuaternion(o.quaternion); scene.add(o); logs.push({ o, s, t: 0, from: o.position.clone(), to: at(s.x, .22, MOUTH(s.i) + .06), off: world.attach(world.kit.stick, o, { near: 30, max: 60 }) }); sound.play('cast', .4); carry = 0; }
  function swap(s) { const o = new THREE.Object3D(), n = done++; o.position.copy(at(SPOUT(s.i)[0], 0, SPOUT(s.i)[1])); scene.add(o); jars.push({ o, t: 0, from: o.position.clone(), to: at(-2.3 + (n % 8) * .4, 0, 1.02 + (n / 8 | 0) * .34), off: world.attach(world.kit.jarT, o, { near: 30, max: 60 }) }); s.fill = 0; flash[s.i] = 1; sound.play('jar'); sound.play('good'); score(); }
  function finish() {
    phase = 'done'; const n = FIRE.need.findIndex(q => done >= q), info = record('still', done, FIRE.prize[n]); C.emit?.('still', { jars: done }); C.life.cheer(2.4, n === 0, P.pos, 14); sound.play(n < 2 ? 'win2' : 'good');
    stage.card({ title: [L('一滴都沒浪費', 'Not a drop wasted'), L('火顧得很穩', 'A steady fire'), L('夠鎮上喝到傍晚', 'Enough until dusk'), L('下次別急', 'Slower next time')][n], medal: L(`${done} 罐清水`, `${done} jars of clean water`), rows: [[L('滾進鹹水', 'Boiled over'), L(`${spilt} 次`, `${spilt}`)], [L('個人最佳', 'Personal best'), L(`${info.top} 罐`, `${info.top} jars`)]], note: `${info.best ? L('個人新紀錄！', 'New personal best! ') : ''}${info.prize}`, buttons: [[L('再守一輪', 'Again'), () => stage.cut(reset)], [L('交還爐子', 'Hand it back'), () => C.quit()]] });
  }
  function body(dt) { // 走位與手上的柴
    const to = spot(sel), d = v.subVectors(to, P.pos).setY(0).length(), go2 = d > .06 && !act; const want = go2 ? Math.min(4.6, d * 7 + .6) : 0; pace += (want - pace) * Math.min(1, dt * 12); if (go2) { v.normalize(); P.pos.addScaledVector(v, Math.min(d, pace * dt)); P.phase += pace * dt * 1.55; } const mouth = at(XS[sel], 0, MOUTH(sel)), face = go2 && d > .4 ? Math.atan2(v.x, v.z) : Math.atan2(mouth.x - P.pos.x, mouth.z - P.pos.z); P.yaw += wrap(face - P.yaw) * Math.min(1, dt * 12); if (queue && !act && d < .25) go();
    const y = P.yaw, fx = Math.sin(y), fz = Math.cos(y); LX.set(Math.cos(y), 0, -Math.sin(y)); LZ.set(fx, 0, fz); let up = .98, fw = .34, sw = 0; if (act?.k === 'log') { const k = act.t; if (k < .12) { up = 1; fw = .16; sw = -1; } else if (k < .26) { up = .82; fw = .56; sw = 1; } else { up = .7; fw = .3; } } else if (act?.k === 'jar') { up = .55; fw = .5; } hand.position.lerp(v.set(P.pos.x + LZ.x * fw, P.pos.y + up, P.pos.z + LZ.z * fw), Math.min(1, dt * 18)); hand.rotation.set(0, y, 0); hand.visible = carry > .5 && act?.k !== 'jar';
    for (const k of [1, -1]) C.reach.to(k, v3(hand.position.x + LX.x * k * .17, hand.position.y - .05, hand.position.z + LX.z * k * .17), v3(LZ.x * .8 - LX.x * k * .5, .15, LZ.z * .8 - LX.z * k * .5), v3(LX.x * k * .8, .45, LX.z * k * .8), v3(k * .7, -.8, -.3), .5); C.reach.look(act ? .3 : .16, 0, act?.k === 'jar' ? .42 : act?.k === 'log' ? .16 + sw * .1 : .04);
  }
  return {
    id: 'still', view, get mood() { return 'fishing'; }, get pace() { return pace / 5.2 * .72; }, get phase() { return phase; }, get clock() { return clock; }, S, get done() { return done; }, get spilt() { return spilt; }, get sel() { return sel; }, set sel(i) { sel = i; }, get act() { return act; }, get busy() { return queue || !!act; },
    begin() {
      stage.open(this, L('守爐', 'Keeping the Stills')); scene.add(hand); hand.position.copy(spot(1)).y += 1; world.attach(world.kit.stick, hand, { near: 30, max: 60 }); const g = new THREE.CylinderGeometry(.007, .005, 1, 6).translate(0, -.5, 0); stream = S.map(s => { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xcfe6e2, roughness: .08, transparent: true, opacity: .75 })); m.position.copy(at(SPOUT(s.i)[0], .46 * SC[s.i], SPOUT(s.i)[1] - .02)); m.scale.y = .16; scene.add(m); return m; });
      for (const x of PILES) { const o = new THREE.Object3D(); o.position.copy(at(x, 0, .1)); o.rotation.y = F.ry + 1.57; scene.add(o); piles.push({ o, off: world.attach(world.kit.firewood, o, { near: 30, max: 60 }) }); } view.p.copy(at(.1, 2.3, 2.95)); view.l.copy(at(.16, .74, -1.3)); reset();
    },
    update(dt) {
      t += dt; const T = performance.now() / 1e3; if (phase === 'count') { const n = 3 - Math.floor(t / .8); if (n < shown) { shown = n; if (n > 0) { stage.big(String(n), n === 3 ? L('巴魯：火要穩。', 'Baru: keep it steady.') : '', .7); sound.play('tick'); } else { phase = 'go'; t = 0; stage.big(L('開始', 'Go'), '', .8, 'cue'); sound.play('wood2'); } } }
      if (phase === 'go') {
        clock += dt; for (const [at0, i] of FIRE.gusts) if (clock >= at0 && clock - dt < at0) { S[i].wind = FIRE.gust; stage.big(L('湖風灌進來了', 'A gust off the water'), L(['左邊', '中間', '右邊'][i] + '那座燒得快', `The ${['left', 'middle', 'right'][i]} still burns fast`), 1.6, 'cue'); sound.play('creak'); }
        for (const s of S) {
          s.wind = Math.max(0, s.wind - dt); s.fuel = Math.max(0, s.fuel - FIRE.burn * (s.wind ? 2.3 : 1) * dt); s.heat += (heatOf(s.fuel) - s.heat) * Math.min(1, dt / .8); const ok = s.heat >= FIRE.band[0] && s.heat <= FIRE.band[1] + .04; s.ok = ok; if (ok && s.fill < 1) { s.fill = Math.min(1, s.fill + dt / FIRE.jar); if (s.fill >= 1) sound.play('jar', .7); if ((s.drip -= dt) < 0) { s.drip = .55; sound.play('pour', .25); } }
          if (s.heat > FIRE.boil) { s.boil += dt; if ((s.puff -= dt) < 0) { s.puff = .16; steamAt(s.i, 1, 1); } if (s.boil > 1.5) { s.boil = 0; s.fill = 0; s.fuel *= .5; s.heat = .62; spilt++; flash[s.i] = -1; sound.play('steam'); steamAt(s.i, 8, 1.4); C.shake(.12); stage.big(L('滾出來了，罐子裡全是鹹水', 'It boiled over. The jar is brine'), '', 1.3, 'bad'); } } else s.boil = Math.max(0, s.boil - dt * 1.6);
        }
        score(); if (clock >= FIRE.sec) { phase = 'end'; t = 0; stage.big(L('時間到', 'Time'), '', 1.2); sound.play('gong'); stage.tip(''); }
      } else if (phase === 'end' && t > 1.4 && !card) { card = true; finish(); }
      if (act) { act.t += dt; if (act.k === 'log') { if (act.t > .2 && !act.fired) { act.fired = true; fly(act.s); } if (act.t > .42) { act = null; carry = 1; if (queue) go(); } } else { if (act.t > .22 && !act.fired) { act.fired = true; if (phase === 'go') swap(act.s); } if (act.t > .46) { act = null; if (queue) go(); } } }
      for (let i = logs.length; i--;) { const q = logs[i]; q.t += dt * 3.6; const k = Math.min(1, q.t); q.o.position.lerpVectors(q.from, q.to, k); q.o.position.y += Math.sin(k * Math.PI) * .3; q.o.rotation.z += dt * 9; if (k >= 1) { q.off(); q.o.removeFromParent(); logs.splice(i, 1); q.s.fuel = Math.min(1.5, q.s.fuel + FIRE.log); q.s.flare = 1; sound.play('wood'); vfx.chips(q.to.x, q.to.y + .1, q.to.z, 6, 0xff8a30, .5); } }
      for (const j of jars) if (j.t < 1) { j.t = Math.min(1, j.t + dt * 1.9); const k = j.t * j.t * (3 - 2 * j.t); j.o.position.lerpVectors(j.from, j.to, k); j.o.position.y += Math.sin(k * Math.PI) * .75; if (j.t >= 1) sound.play('thud', .3); }
      S.forEach((s, i) => { s.flare = Math.max(0, (s.flare || 0) - dt * 1.6); world.air.heat(FI[i], clamp(s.heat * 1.25 + s.flare * .4 + (s.wind ? .25 : 0), 0, 1.7)); stream[i].visible = !!s.ok && phase === 'go'; stream[i].scale.x = stream[i].scale.z = s.fill >= 1 ? .4 : 1 + Math.sin(T * 20 + i) * .15; flash[i] *= Math.exp(-dt * 2.6); }); world.setKey(at(XS[sel], .3, MOUTH(sel) + .16), .16 + S[sel].heat * .3); body(dt);
    },
    move(x, y, type) { if (type === 'touch') return; let best = sel, d0 = 9; XS.forEach((q, i) => { const p = C.project(at(q + .5, 0, -.6), 1); if (p) { const d = Math.abs(p[0] / stage.w * 2 - 1 - x); if (d < d0) { d0 = d; best = i; } } }); if (best !== sel && Math.abs(x - (this.lx ?? 9)) > .01) sel = best; this.lx = x; },
    press(x, y, key) { if (phase !== 'go') return; if (C.touch && !key) { let d0 = 9; XS.forEach((q, i) => { const p = C.project(at(q + .5, 0, -.6), 1); if (p) { const d = Math.abs(p[0] / stage.w * 2 - 1 - x); if (d < d0) { d0 = d; sel = i; } } }); } go(); },
    key(c, down) { if (!down) return; if (c === 'KeyA' || c === 'ArrowLeft') sel = Math.max(0, sel - 1); if (c === 'KeyD' || c === 'ArrowRight') sel = Math.min(2, sel + 1); if (/^Digit[123]$/.test(c)) sel = +c[5] - 1; },
    hud(g, w, h) {
      if (phase === 'done') return; const [b0, b1] = FIRE.band, H = Math.min(120, h * .2); S.forEach((s, i) => {
        const p = C.project(at(s.x - .66 * SC[i], 0, -1.35), 1.95), q = C.project(at(SPOUT(i)[0], 0, SPOUT(i)[1]), .7), on = i === sel; if (!p || !q) return; const x = p[0], y = p[1], hot = s.heat > b1 + .04, cold = s.heat < b0;
        draw.plate(g, x - 13, y - H / 2 - 9, 26, H + 18, 6, on ? PAL.gold : 'rgba(243,235,218,.22)'); g.fillStyle = 'rgba(243,235,218,.14)'; g.fillRect(x - 5, y - H / 2, 10, H); g.fillStyle = 'rgba(120,196,140,.62)'; g.fillRect(x - 5, y + H / 2 - H * b1, 10, H * (b1 - b0)); g.fillStyle = 'rgba(224,96,74,.55)'; g.fillRect(x - 5, y - H / 2, 10, H * (1 - FIRE.boil)); const my = y + H / 2 - H * clamp(s.heat, 0, 1); draw.line(g, x - 11, my, x + 11, my, hot ? PAL.red : cold ? PAL.cyan : PAL.ivory, 3.5);
        if (hot || cold) draw.text(g, hot ? L('太旺', 'Hot') : L('加柴', 'Add'), x, y - H / 2 - 22, 14, hot ? PAL.red : PAL.cyan, 'center', 800); if (s.wind) draw.text(g, L('風', 'Wind'), x, y + H / 2 + 22, 13, PAL.gold, 'center', 800);
        const r = 19, full = s.fill >= 1; draw.disc(g, q[0], q[1], r + 3, 'rgba(8,9,13,.62)'); draw.ring(g, q[0], q[1], r, 0, 7, PAL.dim, 3); draw.ring(g, q[0], q[1], r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * s.fill, full ? PAL.gold : PAL.cyan, 4.5); draw.text(g, full ? L('換罐', 'Swap') : `${Math.round(s.fill * 100)}`, q[0], q[1] + 1, full ? 13 : 12, full ? PAL.gold : PAL.ivory); if (flash[i] > .05) { g.globalAlpha = Math.min(1, flash[i] * 1.5); draw.text(g, L('+1 罐', '+1 jar'), q[0], q[1] - 34 - (1 - flash[i]) * 22, 20, PAL.gold, 'center', 900); g.globalAlpha = 1; }
        if (on) { const m = C.project(spot(i), 2.02); if (m) { g.strokeStyle = PAL.gold; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(m[0] - 8, m[1] - 6); g.lineTo(m[0], m[1]); g.lineTo(m[0] + 8, m[1] - 6); g.stroke(); } }
      });
    },
    leave() { C.quit(); },
    end() { FI.forEach(i => world.air.heat(i, 1)); hand.removeFromParent(); stream[0].geometry.dispose(); stream.forEach(m => { m.removeFromParent(); m.material.dispose(); }); for (const q of [...piles, ...jars, ...logs]) { q.off(); q.o.removeFromParent(); } world.setKey(null); C.reach.free(); P.pos.copy(at(-.9, 0, 1.2)); P.yaw = F.ry; },
  };
}
