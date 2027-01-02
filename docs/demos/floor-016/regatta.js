// 《穿根競舟》：從東碼頭穿過四座樹根橋，划到西棧橋。四艘船、一面鼓；踩著鼓點下槳最快，按住不放則是穩穩地划。
// 船身物理和自由划船共用 boat.js。難度與獎金未經真人測試。ai_assisted: true，human_reviewed: false。
import * as THREE from 'three';
import { REGATTA } from './data.js';
import { createHull, apart, aground } from './boat.js';
import { overhead } from './terrain.js';
import { draw, PAL } from './stage.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), rnd = (a, b) => a + Math.random() * (b - a);
/** 鼓點間隔（秒）、最後一段的間隔、完美與不錯的容許誤差，各種下槳的推力，以及對手領先（落後）時力道的下限與上限：領先會放慢等人，落後只多出一點力 */
export const RACE = { beat: .74, last: .67, perfect: .08, good: .17, push: { perfect: 1.32, good: 1.13, hold: .97, off: .62 }, prize: [150, 90, 50, 20], wait: [.8, 1.05] };

// ── 航道 ──
const LEN = [0]; for (let i = 1; i < REGATTA.length; i++) LEN.push(LEN[i - 1] + Math.hypot(REGATTA[i][0] - REGATTA[i - 1][0], REGATTA[i][1] - REGATTA[i - 1][1]));
export const TOTAL = LEN.at(-1);
/** 航道上 s 公尺處的位置與方向；兩段之間用 Catmull–Rom 接順 */
export function course(s) {
  let i = 1; const u = clamp(s, 0, TOTAL); while (i < LEN.length - 1 && LEN[i] < u) i++; const t = (u - LEN[i - 1]) / (LEN[i] - LEN[i - 1]), P = k => REGATTA[clamp(k, 0, REGATTA.length - 1)], a = P(i - 2), b = P(i - 1), c = P(i), d = P(i + 1);
  const f = n => .5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3), g = n => .5 * ((c[n] - a[n]) + 2 * (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t + 3 * (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t);
  const dx = g(0), dz = g(1), l = Math.hypot(dx, dz) || 1, over = s - u; return { x: f(0) + dx / l * over, z: f(1) + dz / l * over, dx: dx / l, dz: dz / l, yaw: Math.atan2(dx, dz) };
}
/** 船在航道上的進度：只往前後十幾公尺找，抄近路不算 */
export function progress(x, z, s) { let best = s, d0 = 1e9; for (let q = s - 5; q <= s + 14; q += .5) { const c = course(q), d = Math.hypot(x - c.x, z - c.z); if (d < d0) { d0 = d; best = q; } } return [best, d0]; }
/** 轉彎的程度：前方十二公尺內方向改變多少 */
const bend = s => Math.abs(wrap(course(s + 12).yaw - course(s + 2).yaw));

export const RIVAL = { luka: { zh: '盧卡', en: 'Luka', c: '#7fc0e0', pow: 1.07, bend: 1.02, lane: .4 }, petta: { zh: '佩塔', en: 'Petta', c: '#f0a45a', pow: 1.03, bend: 1.15, lane: -.7 }, dongo: { zh: '東戈', en: 'Dongo', c: '#b9d98c', pow: 1.16, bend: .86, lane: .9 } };
const time = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

export function createRace(C) {
  const { L, stage, world, scene, P, sound, vfx, life, record } = C, view = { p: v3(), l: v3(), fov: 56, ease: 4.2 }, buoys = [], all = []; let phase = 'talk', t = 0, clock = 0, beat = 0, B = RACE.beat, me, flash = null, combo = 0, bestCombo = 0, hits = 0, perfects = 0, strokes = 0, last = -9, steerKey = 0, keys = {}, place = 4, cam = 0, shown = 9, orbit = 0, warn = 0;
  const row = (i, k) => { const q = course(-1.5 - k * 5.6), s = i ? 1 : -1; return [q.x + q.dz * s * 1.15, q.z - q.dx * s * 1.15, q.yaw]; };
  function enter(kind, id) { const h = createHull(C, kind); h.id = id; h.s = 0; h.lag = 0; h.done = 0; h.seed = Math.random() * 9; all.push(h); if (id) { h.seatFolk(life.hold(id)); h.quiet = true; h.rest = 0; } return h; }
  function reset() {
    phase = 'count'; t = clock = beat = combo = bestCombo = hits = perfects = strokes = 0; B = RACE.beat; last = -9; shown = 9; orbit = 1; all.forEach((h, i) => { const [x, z, yaw] = row(i % 2, i >> 1); h.set(x, z, yaw); h.s = -1.5 - (i >> 1) * 5.6; h.done = 0; h.rest = 0; h.idle = 0; h.lead = rnd(-.05, .05); if (h.rider) h.rider.joy = 0; }); P.dead = false; look(0, true); C.snap(); show();
    stage.tip(C.touch ? L('鼓聲響起時點一下，按住就是穩穩地划。點左半邊往左轉，點右半邊往右轉', 'Tap on the drum. Hold to paddle steadily. Tap the left half to turn left, the right half to turn right') : L('鼓聲落下時按空白鍵或左鍵，按住就是穩穩地划。A／D 或滑鼠左右轉向', 'Press Space or click on the drum. Hold to paddle steadily. A/D or mouse to steer'));
  }
  function look(dt, now) {
    const h = me, f = Math.sin(h.yaw), g = Math.cos(h.yaw), low = Math.min(overhead(h.x - f * 3, h.z - g * 3, .2), overhead(h.x + f, h.z + g, .2)) < 4, k = now ? 1 : 1 - Math.exp(-dt * 2.2); orbit += ((phase === 'count' ? 1 : 0) - orbit) * (now ? 1 : 1 - Math.exp(-dt * 1.8)); cam += ((low ? 1 : 0) - cam) * k;
    if (phase === 'end') { view.p.set(h.x + g * 4.4 + f * 2.4, 1.7, h.z - f * 4.4 + g * 2.4); view.l.set(h.x, .75, h.z); view.fov = 44; return; }
    const back = lerp(6.4, 5.2, cam), up = lerp(2.75, 1.35, cam), a = h.yaw + Math.PI + orbit * 2.35 * (1 - clamp(t / 3.4, 0, 1)); let d = back; for (; d > 2; d -= .5) if (!world.blocks(h.x + Math.sin(a) * d, up, h.z + Math.cos(a) * d)) break;
    view.p.set(h.x + Math.sin(a) * d, up, h.z + Math.cos(a) * d); view.l.set(h.x + f * 4.5 * (1 - orbit * .8), .75, h.z + g * 4.5 * (1 - orbit * .8)); view.fov = 56 + clamp(h.u - 4, 0, 2) * 3;
  }
  const show = () => stage.score(`${L('第', '')} <b>${place}</b>${L(' 名', ' / 4')}<br>${time(clock)}`);
  /** 這一槳離最近的鼓點差多少 */
  const off = () => { const m = beat % B; return Math.min(m, B - m); };
  function stroke(kind) { const q = RACE.push[kind] * (kind === 'perfect' ? 1 + Math.min(6, combo) * .022 : 1), st = me.steer, side = Math.abs(st) > .25 ? -Math.sign(st) : me.count >= 3 ? -me.side : me.side; if (!me.stroke(q, side, 1, .68)) return false; last = clock; strokes++; return true; }
  function finish() {
    phase = 'done'; const left = h => (h.done || clock + (TOTAL - h.s) / Math.max(3.4, h.s / clock)), rank = all.map(h => ({ h, t: left(h) })).sort((a, b) => a.t - b.t || (a.h === me ? -1 : b.h === me ? 1 : 0)), n = rank.findIndex(r => r.h === me), info = record('race', +me.done.toFixed(1), RACE.prize[n], true); C.boards?.(); C.emit?.('race', { n: n + 1, sec: me.done });
    stage.card({ title: n === 0 ? L('先過旗的是你！', 'First under the flags!') : L(`第 ${n + 1} 名靠岸`, `You finish ${['', 'second', 'third', 'fourth'][n]}`), medal: time(me.done), rows: rank.map((r, i) => [i + 1, r.h === me ? C.playerId() : L(RIVAL[r.h.id].zh, RIVAL[r.h.id].en), time(r.t), r.h === me]), note: `${L(`踩中鼓點 ${perfects}／${strokes} 槳，最長連續 ${bestCombo}`, `On the drum: ${perfects} of ${strokes} strokes, longest run ${bestCombo}`)}　${info.best ? L('個人新紀錄！', 'New personal best! ') : L(`個人紀錄 ${time(info.top)}　`, `Best ${time(info.top)}　`)}${info.prize}`,
      buttons: [[L('再划一趟', 'Race again'), () => stage.cut(reset)], [L('上岸', 'Go ashore'), () => C.quit()]] });
  }
  function pilot(h, dt) { // 對手：看著前方的航道轉向，直線與彎道各有擅長
    const R = RIVAL[h.id], ahead = course(h.s + 4.2 + h.u * 1.05), lane = R.lane + Math.sin(clock * .23 + h.seed) * .5, tx = ahead.x + ahead.dz * lane, tz = ahead.z - ahead.dx * lane, e = wrap(Math.atan2(tx - h.x, tz - h.z) - h.yaw), b = bend(h.s); h.steer = clamp(e * 2.3, -1, 1); const gap = h.s - me.s, rub = clamp(1 - gap * .009, ...RACE.wait);
    if (h.k >= .97 && (h.lead -= dt) <= 0) { h.lead = rnd(.0, .09); h.stroke(R.pow * (b > .35 ? R.bend : 1) * rub, Math.abs(h.steer) > .3 ? -Math.sign(h.steer) : h.count >= 3 ? -h.side : h.side, 1, .7); }
    if (h.hit > .5) h.stuck = (h.stuck || 0) + .4; else h.stuck = Math.max(0, (h.stuck || 0) - dt * .3); if (h.stuck > 2 && h.u < .8) { const q = course(h.s + 2); h.x += (q.x - h.x) * dt; h.z += (q.z - h.z) * dt; }
  }
  return {
    id: 'race', view, mood: 'race', stow: true, get me() { return me; }, get all() { return all; }, get phase() { return phase; }, get clock() { return clock; }, get beat() { return beat % B; }, get place() { return place; }, get stats() { return { perfects, strokes, hits, bestCombo }; },
    begin() {
      stage.open(this, L('穿根競舟', 'Root-Arch Regatta')); C.boats.drop(); C.avatar.setEmote?.('SitGround', { fadeIn: .05 }); me = enter(0, null); enter(1, 'petta'); enter(2, 'luka'); enter(3, 'dongo'); all.push(all.shift()); // 玩家排在後排，追得到人
      for (let s = 18; s < TOTAL - 8; s += 21) { const q = course(s); for (const [k, n] of [[1, 'buoyL'], [-1, 'buoyR']]) { let w = 2.9; for (; w > 1.7 && aground(q.x + q.dz * k * w, q.z - q.dx * k * w); w -= .3); const o = new THREE.Object3D(); o.position.set(q.x + q.dz * k * w, 0, q.z - q.dx * k * w); o.rotation.y = q.yaw + (k > 0 ? 0 : Math.PI); scene.add(o); buoys.push({ o, s, seed: Math.random() * 9, off: world.attach(world.kit[n], o, { near: 16, max: 95, shadow: false }) }); } }
      sound.play('gong'); reset();
    },
    update(dt) {
      if (phase === 'done' && stage.carded) { for (const h of all) { h.steer = 0; h.step(dt, clock + t); h.holdFolk?.(); } me.seatPlayer(P, C.reach, dt); look(dt); return; } t += dt;
      if (phase === 'count') { const n = 3 - Math.floor(t / .85); if (n < shown) { shown = n; if (n > 0) { stage.big(String(n), n === 3 ? L('聽鼓聲', 'Listen to the drum') : '', .7); sound.play('drum'); } else { phase = 'go'; t = 0; stage.big(L('出發！', 'Go!'), '', .9, 'cue'); sound.play('gong'); beat = 0; } } }
      if (phase === 'go' || phase === 'end') {
        const b0 = Math.floor(beat / B); clock += dt; beat += dt; if (phase === 'go') { if (Math.floor(beat / B) !== b0) { sound.play('drum', .8); if (stage.held && !this.tapped) stroke('hold'); } else if (Math.floor(beat / B + .5) !== Math.floor((beat - dt) / B + .5)) { sound.play('drum2'); } this.tapped = false; }
        if (B === RACE.beat && me.s > TOTAL - 90) { B = RACE.last; beat = 0; stage.big(L('最後衝刺', 'Final stretch'), L('鼓聲變快了', 'The drum picks up'), 1.3); }
        const p = steerKey || (stage.touch ? (stage.held ? (Math.abs(stage.x) > .12 ? -Math.sign(stage.x) : 0) : 0) : Math.abs(stage.x) > .1 ? clamp(-stage.x * 1.5, -1, 1) : 0); me.steer += (p - me.steer) * Math.min(1, dt * 9);
        for (const h of all) { if (h !== me) { if (!h.done) pilot(h, dt); else h.steer = 0; } h.step(dt, clock); }
        for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const v = apart(all[i], all[j]); if (v > .6 && (all[i] === me || all[j] === me) && clock - warn > .8) { warn = clock; sound.play('wood'); C.shake(.1); vfx.splash((all[i].x + all[j].x) / 2, (all[i].z + all[j].z) / 2, .5); } }
        for (const m of C.mobs) { if (m.dead || m.kind !== 'croc') continue; for (const h of all) { const dx = h.x - m.pos.x, dz = h.z - m.pos.z, d = Math.hypot(dx, dz); if (d < 2 && !(m.shy > 0)) { C.scare(m, -dx / d, -dz / d); if (h === me) { h.vx *= .55; h.vz *= .55; h.knock(1.6); hits++; combo = 0; sound.play('thud'); C.shake(.25); stage.big(L('撞上鱷魚！', 'You hit a croc!'), '', .8, 'bad'); } } } }
        for (const h of all) { if (h.done) continue; const [s, d] = progress(h.x, h.z, h.s); if (d < 9) h.s = Math.max(h.s, s); h.far = d; if (h.s >= TOTAL - .6) { h.done = clock; if (h !== me) h.rider.joy = 1; } }
        if (me.hit > .9 && clock - warn > .6) { warn = clock; hits++; combo = 0; sound.play('thud'); C.shake(.18); flash = { s: L('撞上了', 'Bump'), c: PAL.red, t: 0 }; }
        if (phase === 'go') { place = 1 + all.filter(h => h !== me && (h.done ? h.done < clock : h.s > me.s)).length; show(); stage.tip(me.far > 7 ? L('偏離水道了，跟著紅旗與金旗中間走', 'Off course. Steer between the red and gold flags') : clock < 9 ? L('紅旗在左、金旗在右，從中間過', 'Red flags on your left, gold on your right') : ''); if (me.done) { phase = 'end'; t = 0; C.snap(); sound.play('cheer'); sound.play('win2'); life.cheer(5, place === 1, P.pos, 60); stage.tip(''); stage.big(L(`第 ${place} 名`, ['1st', '2nd', '3rd', '4th'][place - 1]), time(me.done), 2, place < 3 ? 'good' : ''); C.avatar.setEmote?.('SitGround'); } } else if (t > 3) finish();
      } else { beat += 0; for (const h of all) { h.steer = 0; h.step(dt, t); } }
      for (const h of all) h.holdFolk(); for (const b of buoys) { const q = clock + t + b.seed; b.o.position.y = Math.sin(q * 1.6) * .03; b.o.rotation.x = Math.sin(q * 1.1) * .07; b.o.rotation.z = Math.cos(q * .9) * .07; }
      me.seatPlayer(P, C.reach, dt); look(dt); if (flash && (flash.t += dt) > .7) flash = null;
    },
    press() {
      if (phase !== 'go') return; const d = off(), k = d < RACE.perfect ? 'perfect' : d < RACE.good ? 'good' : 'off'; if (!stroke(k)) return; this.tapped = true; if (k === 'perfect') { combo++; perfects++; bestCombo = Math.max(bestCombo, combo); sound.play('tick'); } else if (k === 'off') combo = 0; flash = { s: k === 'perfect' ? L(combo > 2 ? `合拍 ×${combo}` : '合拍', combo > 2 ? `On the drum ×${combo}` : 'On the drum') : k === 'good' ? L('不錯', 'Good') : beat % B < B / 2 ? L('慢了', 'Late') : L('太急', 'Early'), c: k === 'perfect' ? PAL.gold : k === 'good' ? PAL.ivory : PAL.red, t: 0 };
    },
    key(c, down) { if (!['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(c)) return; keys[c] = down; steerKey = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0); },
    hud(g, w, h) {
      if (phase === 'end') return; const cx = w / 2, cy = h - (stage.touch ? 150 : 128), r = 30, m = beat % B, k = phase === 'go' ? 1 - m / B : 1, hot = phase === 'go' && Math.min(m, B - m) < RACE.perfect; // 圈縮到底就是鼓點
      draw.disc(g, cx, cy, r + 5, 'rgba(8,9,13,.42)'); draw.ring(g, cx, cy, r, 0, 7, hot ? PAL.gold : PAL.dim, hot ? 5 : 2.5); if (phase === 'go') { g.globalAlpha = .35 + .65 * (1 - k); draw.ring(g, cx, cy, r + k * 46, 0, 7, PAL.cyan, 2.5); g.globalAlpha = 1; } draw.text(g, L('槳', 'DIP'), cx, cy + 1, L('槳', 'D').length > 1 ? 13 : 18, hot ? PAL.gold : PAL.ivory); if (flash) { g.globalAlpha = 1 - Math.max(0, flash.t - .35) / .35; draw.text(g, flash.s, cx, cy - 66 - flash.t * 16, 21, flash.c, 'center', 900); g.globalAlpha = 1; }
      const bw = Math.min(520, w * .62), x0 = cx - bw / 2, y = 34; draw.line(g, x0, y, x0 + bw, y, 'rgba(8,9,13,.6)', 6); draw.line(g, x0, y, x0 + bw, y, PAL.dim, 2); for (const q of arches()) draw.ring(g, x0 + bw * q, y, 6, Math.PI, Math.PI * 2, PAL.ivory, 2); draw.line(g, x0 + bw, y - 9, x0 + bw, y + 5, PAL.gold, 2); g.fillStyle = PAL.gold; g.beginPath(); g.moveTo(x0 + bw, y - 10); g.lineTo(x0 + bw + 11, y - 6); g.lineTo(x0 + bw, y - 2); g.fill();
      for (const b of [...all].reverse()) { const x = x0 + bw * clamp(b.s / TOTAL, 0, 1), mine = b === me; draw.disc(g, x, y, mine ? 7.5 : 5.5, 'rgba(8,9,13,.8)'); draw.disc(g, x, y, mine ? 6 : 4.2, mine ? PAL.gold : RIVAL[b.id].c); }
      for (const b of all) { if (b === me || Math.abs(b.s - me.s) > 26) continue; const q = C.project(v3(b.x, 0, b.z), 1.75); if (q) draw.text(g, L(RIVAL[b.id].zh, RIVAL[b.id].en), q[0], q[1], 14, RIVAL[b.id].c); }
      const nx = buoys.find(b => b.s > me.s + 1.5); if (nx && phase === 'go') { const c = course(nx.s), q = C.project(v3(c.x, 0, c.z), 2.3); if (q) { const b = Math.sin(clock * 6) * 3; g.strokeStyle = PAL.gold; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(q[0] - 9, q[1] - 7 + b); g.lineTo(q[0], q[1] + b); g.lineTo(q[0] + 9, q[1] - 7 + b); g.stroke(); } }
    },
    leave() { C.quit(); },
    end() { for (const id of Object.keys(RIVAL)) life.free(id); buoys.forEach(b => { b.off(); b.o.removeFromParent(); }); all.forEach(h => h.dispose()); C.reach.free(); C.avatar.setEmote?.(null, { fadeIn: .05 }); const e = phase === 'end' || phase === 'done'; if (e) { P.pos.set(-43.6, .62, 97); P.yaw = Math.PI / 2; } else { P.pos.set(41.6, .62, 97); P.yaw = -Math.PI / 2; } },
  };
}
/** 樹根橋在航道上的位置（比例），畫在進度條上。橋面要等場景蓋好才查得到，所以第一次用到時才算 */
let spans = null; const arches = () => spans ||= (() => { const out = []; let was = false; for (let s = 4; s < TOTAL - 4; s += 1) { const c = course(s), o = overhead(c.x, c.z, .2) < 9; if (o && !was) out.push(s / TOTAL); was = o; } return out; })();
