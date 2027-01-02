// 支線任務：誰在發、走到哪一步、路上做什麼、領什麼。第 16、33 層共用同一份，內容寫在各層的 sidequests.js。
// 步驟順序與「獎勵只發一次」交給共用任務日誌（S15），機關用共用解謎（S18）；次數、分支與追蹤中的任務記在各層存檔的 save.side。
// ai_assisted: true，human_reviewed: false。
import * as THREE from 'three';
import { defineQuests, createQuestLog } from '../../shared/quest-log/quest-log.js';
import { createRiddle } from './riddle.js';

const hyp = Math.hypot, clamp = THREE.MathUtils.clamp, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const el = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.append(e); return e; };

/**
 * 步驟的寫法（每一步都要有 id、zh、en；zh／en 是「現在要做什麼」）：
 *   { to, ask, lines, pick }        找人說話；pick 為 { 代號: { zh, en, lines, flag } }，選了什麼記在 save.side.q[id].b（或 as 指定的欄位）
 *   { at: [{x, z, zh, en, say, foes, prop}], do, sec, verb }   走到每個地點動手；foes 會先跳出來，prop 是擺在那裡的東西；boat 為要在船上或水裡
 *   { kill: 種類, n, near }          打倒幾隻　　{ elite: {kind, x, z, tag, def} }   打倒有名字的一隻
 *   { on: 事件, test, n }            活動裡發生的事（fish、race、still、supper、ration…），test 回傳要加幾次
 *   at 裡加 need 為只要做對幾處；某一處的 bad 為做錯的地方：不算數，照樣用掉，fx 是當場的後果
 *   at 的每一處可加 keep（任務期間一直擺著）或 put（做完才擺上去）；預設是做完就收走
 *   { haul: {from, to, n, sec, prop, hold, turn} }  限時搬東西（hold 扛的位置、turn 轉幾度）　　{ escort: 誰, at, sec, foes }   帶人去每一處，守到對方做完；不會說話的（馬）用 take 寫牽走的提示
 *   seek 為靠近幾公尺才顯示位置（要自己找的東西）
 *   { watch: (C, 看過的) => 代號, n, sec }  站定觀察　　{ riddle: {type…}, at | to }     解開機關
 *   { by: { 代號: [步驟…] } }        依先前的選擇走不同的路
 *   任務本身的 flag 在全部做完時寫入；每一步、每個選擇也可以有自己的 flag
 * @param {object} C 主程式的接口（見 main.js 的 HOOK）；C.pay 收 { id, col, items, flags } 或一串，同一個 id 只能發一次
 * @param {object} D { floor, quests, posts, items, places, traces, solids, low 地面最低算到多高（有水的樓層為水面 0）, snd 有東西撲上來的聲音 }
 */
export function createQuests(C, D) {
  const { L, tr, P, save, persist, sound, vfx, toast, world } = C, low = D.low ?? 0, startle = D.snd || 'splash', Q = D.quests, byId = Object.fromEntries(Q.map(q => [q.id, q])), S = () => (save.side ||= { on: '', q: {}, perk: {} }), st = q => S().q[q.id];
  const log = createQuestLog({ memoryOnly: C.dev, quests: defineQuests(Q.map(q => ({ floor: D.floor, id: q.id, title: q.zh, steps: q.steps.map(s => ({ id: s.id })), reward: { id: `reward-${q.id}` } }))) });
  const ctx = { save, spots: world.spots, done: id => !!S().q[id]?.end, did: (id, step) => { const s = S().q[id]; return !!s && (s.end || s.i > byId[id].steps.findIndex(a => a.id === step)); }, on: id => !!S().q[id], b: (id, k = 'b') => S().q[id]?.[k], perk: k => S().perk[k] }, val = v => (typeof v === 'function' ? v(ctx) : v), say = v => tr(val(v)), near = (p, r) => hyp(p.x - P.pos.x, p.z - P.pos.z) < r;
  const list = (q, s) => { const a = q.steps[s.i]; return !a ? [] : a.by ? a.by[s.b] || Object.values(a.by)[0] : [a]; }, cur = q => { const s = st(q); return s && !s.end ? list(q, s)[s.j] || null : null; }, stat = q => { const s = st(q); return s ? (s.end ? 'end' : 'on') : q.when && !q.when(ctx) ? 'shut' : 'open'; }, live = () => Q.filter(q => stat(q) === 'on');
  const spots = c => val(c.at) || [], total = c => c.n || (c.haul ? c.haul.n || 1 : c.riddle || !c.at ? 1 : c.need || spots(c).length), pos = p => (typeof p === 'function' ? p() : p);
  let work = null, haul = null, party = null, ring = null, slow = 0, T = 0, marksAt = [], lastLine = ''; const beasts = new Map(), props = new Map(), quiet = () => P.dead || C.busy();
  const riddle = createRiddle({ L, sound, onOpen: C.hold, onClose: C.unhold });

  // ── 進度 ──
  const task = q => { const c = cur(q), s = st(q); if (!c) return ''; const n = total(c), t = haul?.q === q ? L(`　剩 ${Math.ceil(haul.t)} 秒`, `  ${Math.ceil(haul.t)} s left`) : ''; return say(c.text || c) + (n > 1 ? `　${s.n}/${n}` : '') + t; };
  const bill = q => ({ id: q.id, col: q.reward.col || 0, items: (q.reward.items || []).map(([id, n]) => ({ id, n, ...D.items[id] })) }), flag = f => f && C.pay({ flags: [f].flat() });
  const prize = r => [r.col ? L(`${r.col.toLocaleString('en')} 珂爾`, `${r.col.toLocaleString('en')} Col`) : '', ...(r.items || []).map(([id, n]) => tr(D.items[id]) + (n > 1 ? ` ×${n}` : ''))].filter(Boolean).join(L('、', ', '));
  function accept(q) { S().q[q.id] = { i: 0, j: 0, n: 0, got: [] }; S().on = q.id; log.accept(D.floor, q.id); persist(); sound.play('good'); C.card(L('接下委託', 'New request'), tr(q), task(q), 5, 'side'); draw(); }
  function bump(q, k = 1) { const s = st(q), c = cur(q); if (!c) return; s.n += k; if (s.n >= total(c)) next(q); else { persist(); toast(`${tr(q)}　${s.n}/${total(c)}`); draw(); } }
  function next(q) {
    const s = st(q), a = q.steps[s.i]; flag(val(cur(q)?.flag)); s.n = 0; s.got = []; s.clear = []; s.j++; if (s.j >= list(q, s).length) { log.advance(D.floor, q.id, a.id); s.i++; s.j = 0; }
    if (party?.q === q) part(); if (s.i >= q.steps.length) { finish(q); return; } persist(); sound.play('ui'); C.card(tr(q), task(q), '', 5, 'side'); draw();
  }
  function finish(q) { const s = st(q); s.end = true; flag(q.flag); if (q.reward.perk) { const [k, v] = q.reward.perk; S().perk[k] = val(v) ?? true; } if (S().on === q.id) S().on = live()[0]?.id || ''; persist(); draw(); reward(q); }
  /** 領獎以共用日誌為準：領過、或存檔壞了，就只留紀錄不發東西 */
  async function reward(q) {
    const r = await log.claim(D.floor, q.id), got = [prize(q.reward), say(q.gain) || ''].filter(Boolean).join(L('；', '; ')); if (r) C.pay(bill(q)); sound.play('win2'); C.card(L('委託完成', 'Request complete'), tr(q), r ? got : log.state(D.floor, q.id) === 'done' ? L('這份委託以前領過獎了，只留紀錄', 'Already rewarded once. Recorded only') : L('存檔寫不進去，這次不發獎', 'The save cannot be written, so no reward this time'), 7, 'done'); C.drawQuest();
  }

  // ── 對話 ──
  const pages = (id, lines, last) => { const go = i => (i < lines.length - 1 ? C.speak(id, say(lines[i]), [[L('繼續', 'Go on'), () => go(i + 1)]], L('先這樣', 'Another time')) : last(say(lines[i]))); go(0); };
  const propose = q => pages(q.from, q.ask, t => C.speak(q.from, t, [[L('接下', 'Take it on'), () => { accept(q); if (q.yes) C.speak(q.from, say(q.yes)); }]], L('再想想', 'Let me think')));
  function answer(q, c, id) {
    if (c.escort) { pages(id, val(c.lines), t => C.speak(id, t, [[L('走吧', 'Let us go'), () => join(q, c)]], L('等一下', 'One moment'))); return; }
    pages(id, val(c.lines), t => {
      if (c.riddle) { C.speak(id, t, [[say(c.verb), () => solve(q, c)]], L('等一下', 'One moment')); return; } if (!c.pick) { C.speak(id, t); next(q); return; }
      C.speak(id, t, Object.entries(val(c.pick)).map(([k, o]) => [say(o), () => { const s = st(q); s[c.as || 'b'] = k; flag(o.flag); const w = val(o.lines); if (w) pages(id, w, u => C.speak(id, u)); next(q); }]), L('再想想', 'Let me think'));
    });
  }
  const wants = (q, id) => { const c = cur(q); return c && (c.to === id || (c.escort === id && !party)) ? c : null; };
  /** 和某人說話時多出來的選項：交代進度的排前面，新委託在後面 */
  const offers = id => [...live().filter(q => wants(q, id)).map(q => [`？ ${say(wants(q, id).ask || q)}`, () => answer(q, wants(q, id), id)]), ...Q.filter(q => q.from === id && stat(q) === 'open').map(q => [`！ ${tr(q)}`, () => propose(q)])];
  const mood = id => (live().some(q => wants(q, id)) ? 'back' : Q.some(q => q.from === id && stat(q) === 'open') ? 'new' : '');
  const solve = (q, c) => riddle.show({ ...c.riddle, title: say(c.riddle.title || q), lead: say(c.riddle.lead || ''), win: say(c.riddle.win), pads: c.riddle.pads?.map(p => ({ ...p, name: tr(p) })) }, () => { if (cur(q) === c) bump(q); });

  // ── 動手做：站定一段時間，挨打或閃開就中斷 ──
  const meter = el('div', '', document.querySelector('#hud')), meterText = el('span', '', meter), meterBar = el('i', '', el('div', 'bar', meter)); meter.id = 'work'; meter.hidden = true;
  const gauge = (text, k) => { meter.hidden = !text; if (text) { if (meterText.textContent !== text) meterText.textContent = text; meterBar.style.width = clamp(k, 0, 1) * 100 + '%'; } };
  function start(q, c, i, p) {
    const s = st(q); if (p.foes && !(s.clear ||= []).includes(i)) { if (!ring) ambush(q, i, p); else toast(L('先把牠們打退', 'Drive them off first')); return; }
    const sec = P.boat ? .8 : c.sec || 1.6; work = { q, c, i, p, t: 0, sec, text: say(p.verb || c.verb) }; sound.play(p.snd || c.snd || 'wood2'); if (P.boat) return;
    C.stop(); P.act = sec + .08; P.busy = 'work'; if (hyp(p.x - P.pos.x, p.z - P.pos.z) > .3) P.yaw = Math.atan2(p.x - P.pos.x, p.z - P.pos.z); if (!P.swim) { C.avatar.setForm?.('relaxed', { animate: false }); C.avatar.playAction(p.do || c.do || 'KneelInspect', { duration: sec, loop: false }); }
  }
  function toil(dt) {
    if (!work) return; const w = work; if (P.dead || (!P.boat && P.busy !== 'work') || cur(w.q) !== w.c || hyp(w.p.x - P.pos.x, w.p.z - P.pos.z) > 6) { work = null; gauge(); return; }
    w.t += dt; gauge(w.text, w.t / w.sec); if (w.t < w.sec) return; work = null; gauge(); const s = st(w.q); if (s.got.includes(w.i)) return; s.got.push(w.i); if (!P.boat && !P.swim) P.act = Math.min(P.act, .05); if (w.p.bad) { (w.p.fx || w.c.fx)?.(C, w.p, w.i); sound.play('thud'); toast(say(w.p.bad), 3.6); persist(); dress(); return; } vfx.ripple?.(w.p.x, w.p.z, .5, .5); sound.play('good'); w.c.fx?.(C, w.p, w.i); if (w.p.say) C.card(tr(w.p.zh ? w.p : w.q), say(w.p.say), '', 6, 'side'); bump(w.q); dress();
  }
  /** 有東西先撲上來：打倒了才能動手 */
  function ambush(q, i, p) { ring = { q, i, p, list: [] }; sound.play(startle); toast(p.warn ? say(p.warn) : L('有東西靠過來了！', 'Something is coming!')); pack(ring.list, p, p.foes); }
  function pack(out, p, { kind, n = 2, r = 6 }, from = Math.random() * 6) { for (let i = 0; i < n; i++) { const a = from + i / n * Math.PI * 2, m = C.spawnMob({ kind, x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r, summoned: true, temp: true }); m.aggro = true; m.state = 'rest'; m.t = 1.1; out.push(m); vfx.dust(m.pos.x, .3, m.pos.z, 1); } }
  const drop = l => { for (const m of l) if (C.mobs.includes(m) && !m.dead) C.removeMob(m); l.length = 0; };
  function fight() { if (!ring) return; if (ring.list.every(m => m.dead)) { const s = st(ring.q); (s.clear ||= []).push(ring.i); ring = null; persist(); toast(L('退走了，可以動手了', 'They are gone. You can get to work')); } else if (P.dead || !near(ring.p, 46)) { drop(ring.list); ring = null; } }

  // ── 有名字的怪 ──
  function hunt() {
    for (const [id, m] of beasts) { const q = byId[id], e = cur(q)?.elite; if (!C.mobs.includes(m)) beasts.delete(id); else if (m.dead ? m.t < -4 : !e || !near(m.home, 115)) { C.removeMob(m); beasts.delete(id); } }
    if (!P.dead) for (const q of live()) { const e = cur(q).elite; if (e && !beasts.has(q.id) && near(e, 78)) { const m = C.spawnMob({ kind: e.kind, x: e.x, z: e.z, elite: true, temp: true, quest: q.id, tag: tr(e.tag), def: e.def, look: e.look, leash: e.leash || 24 }); beasts.set(q.id, m); } }
  }
  function killed(m) { for (const q of live()) { const c = cur(q); if (c.elite && m.home.quest === q.id) { C.after(1.1, () => { if (cur(q) === c) next(q); }); } else if (c.kill && [c.kill].flat().includes(m.kind) && (!c.near || hyp(m.pos.x - c.near.x, m.pos.z - c.near.z) < c.near.r)) bump(q); } }
  /** 活動裡發生的事 */
  function emit(name, data) { for (const q of live()) { const c = cur(q); if (c.on !== name) continue; const k = c.test ? c.test(data, st(q), ctx) : 1; if (k) bump(q, +k); } }

  // ── 限時搬東西 ──
  const pack0 = new THREE.Object3D(), at = v3(), f1 = v3(), f2 = v3(), pole = v3(-.7, -.6, -.2), quat = new THREE.Quaternion();
  function lift(q, c) { const h = c.haul; if (!haul) haul = { q, c, t: h.sec, off: null }; haul.held = true; pack0.position.set(...(h.hold || [-.2, 1.42, -.12])); pack0.rotation.set(.1, h.turn || 0, .16); C.avatar.group.add(pack0); haul.off = world.attach(world.kit[h.prop], pack0, { near: 16, max: 60 }); P.load = 1; sound.play('creak'); draw(); }
  function letGo() { if (!haul?.held) return; haul.held = false; haul.off(); pack0.removeFromParent(); P.load = 0; C.reach?.free(-1); }
  function lose(why) { const q = haul.q; letGo(); haul = null; st(q).n = 0; persist(); sound.play('thud'); toast(why, 3.4); draw(); }
  function carry(dt) {
    if (!haul) return; const { q, c } = haul; if (cur(q) !== c) { letGo(); haul = null; return; } if (P.dead) { lose(''); return; } if ((haul.t -= dt) <= 0) { lose(say(c.haul.late)); return; } if (!haul.held) return; if (P.swim) { lose(say(c.haul.wet)); return; }
    C.avatar.group.updateWorldMatrix(true, false); C.avatar.group.getWorldQuaternion(quat); at.set(-.27, 1.56, .06).applyMatrix4(C.avatar.group.matrixWorld); f1.set(.5, .6, -.6).applyQuaternion(quat); f2.set(.3, .5, .8).applyQuaternion(quat); C.reach?.to(-1, at, f1, f2, pole, .9);
  }

  // ── 帶人去做事：對方照著主角走過的路跟上來，到了地方就動手，主角負責擋 ──
  const leaving = [], seat = id => C.whereIs(id) || leaving.find(q => q.id === id)?.home || null; // leaving：事情做完、揮手道別的人，等主角走遠才回到平常的位置
  function join(q, c) { if (party) return; const i = leaving.findIndex(l => l.id === c.escort); if (i >= 0) leaving.splice(i, 1)[0].free(); const f = C.borrow(c.escort); f.id = c.escort; party = { q, c, f, way: [], t: 0, at: -1, wave: 0, list: [], speed: 0, yaw: f.g.rotation.y, say: 0 }; draw(); }
  function part() { if (!party) return; drop(party.list); const f = party.f; party = null; gauge(); if (P.dead || !near(f.pos, 26)) f.free(); else { f.t = 0; leaving.push(f); } }
  function farewell(dt) { for (let i = leaving.length - 1; i >= 0; i--) { const f = leaving[i], g = f.p; f.t += dt; g.base = 'stand'; g.speed = 0; const a = f.t < 3.2 ? 'wave' : 'relax'; if (g.arms !== a) { g.arms = a; g.o = {}; } if (!near(f.pos, 26)) { leaving.splice(i, 1); f.free(); } } }
  function step(x, z, max, dt, ease = 3) { const p = party, f = p.f, dx = x - f.pos.x, dz = z - f.pos.z, d = hyp(dx, dz), e = wrap(Math.atan2(dx, dz) - p.yaw); if (d > .15) p.yaw += e * Math.min(1, dt * 7); p.speed += (Math.min(max, d * ease) * clamp(1.25 - Math.abs(e), .1, 1) - p.speed) * Math.min(1, dt * 6); f.pos.x += Math.sin(p.yaw) * p.speed * dt; f.pos.z += Math.cos(p.yaw) * p.speed * dt; return d; }
  function lead(dt) {
    if (!party) return; const p = party, { q, c, f } = p, s = st(q); if (cur(q) !== c) { part(); return; } if (P.dead) { const l = p.list; drop(l); part(); return; } const gap = hyp(f.pos.x - P.pos.x, f.pos.z - P.pos.z), l = p.way.at(-1); let still = false;
    if (!P.swim && !P.boat && P.air <= 0 && (!l || hyp(l[0] - P.pos.x, l[1] - P.pos.z) > .7)) p.way.push([P.pos.x, P.pos.z]); if (p.way.length > 70) { const [x, z] = p.way[p.way.length - 14]; p.way.splice(0, p.way.length - 14); if (gap > 30) f.pos.set(x, 0, z); }
    if (p.at < 0) { const i = spots(c).findIndex((o, k) => !s.got.includes(k) && near(o, 6) && hyp(o.x - f.pos.x, o.z - f.pos.z) < 7); if (i >= 0) { p.at = i; p.t = 0; p.wave = 0; toast(say(spots(c)[i].hail || c.hail)); } }
    if (p.at >= 0) {
      const o = spots(c)[p.at], d = hyp(o.x - f.pos.x, o.z - f.pos.z); if (d > .5 && p.t <= 0) step(o.x, o.z, 3.4, dt); else {
        still = true; const away = !near(o, 17); if (!away) p.t += dt; gauge(away ? L('走遠了，那邊停下來了', 'Too far. The work has stopped') : say(o.verb || c.verb), p.t / c.sec); const w = c.foes?.waves || [0, .5]; if (c.foes && p.wave < w.length && p.t / c.sec >= w[p.wave]) { p.wave++; sound.play(startle); pack(p.list, o, c.foes); }
        if (p.t >= c.sec) { s.got.push(p.at); gauge(); if (o.say) C.card(tr(o), say(o.say), '', 6, 'side'); p.at = -1; p.way = [[P.pos.x, P.pos.z]]; sound.play('good'); bump(q); if (!party) return; }
      }
    } else if (gap > 2.5 && p.way.length) { while (p.way.length > 1 && hyp(p.way[0][0] - f.pos.x, p.way[0][1] - f.pos.z) < .6) p.way.shift(); const [x, z] = p.way[0]; step(x, z, clamp(gap * .9, 1.4, gap > 8 ? 6.9 : 5.4), dt, p.way.length > 1 ? 99 : 3); } else still = true;
    if (still) p.speed *= Math.exp(-dt * 9); f.pos.y += (Math.max(low - .45, C.floorAt(f.pos.x, f.pos.z, f.pos.y + .5)) - f.pos.y) * Math.min(1, dt * 12); const g = f.p, busy = p.at >= 0 && still; g.base = p.speed > (g.base === 'run' ? 2.1 : 2.6) ? 'run' : p.speed > .15 ? 'walk' : 'stand'; g.speed = p.speed; const arms = busy ? c.arms || 'wipe' : 'relax'; if (g.arms !== arms) { g.arms = arms; g.o = { ...(busy ? c.pose || { top: .5 } : {}) }; } f.g.position.copy(f.pos); f.g.rotation.y = p.yaw; f.turn?.(p.yaw);
  }

  // ── 站定觀察 ──
  let gaze = null; function stare(dt) { const q = live().find(q => cur(q).watch), c = q && cur(q); if (!c || quiet() || work || P.boat || P.speed > .4) { if (gaze) { gaze = null; gauge(); } return; } const id = c.watch(C, st(q).got); if (!id) { if (gaze) { gaze = null; gauge(); } return; } if (gaze?.id !== id) gaze = { id, t: 0 }; gaze.t += dt; gauge(say(c.verb), gaze.t / c.sec); if (gaze.t < c.sec) return; gaze = null; gauge(); st(q).got.push(id); sound.play('good'); bump(q); }

  // ── 場上的東西與標記 ──
  /** 該出現在場上的東西：預設是「還沒做的那幾處」，keep 為任務期間一直在，put 為做完才擺上去；traces 是做完之後留下的痕跡 */
  function dress() {
    const want = new Map(), add = (k, p) => { if (near(p, 95)) want.set(k, p); }; for (const p of D.traces?.(ctx) || []) add(`+${p.prop}${p.x.toFixed(1)}/${p.z.toFixed(1)}`, p);
    for (const q of live()) { const s = st(q); q.steps.slice(0, s.i + 1).forEach((a, i) => { (a.by ? a.by[s.b] || [] : [a]).forEach((c, j) => { const now = i === s.i && j === s.j; if (!c.at || (i === s.i && j > s.j)) return; spots(c).forEach((p, n) => { if (!p.prop) return; const did = !now || s.got.includes(n); if (p.keep || (p.put ? did : !did)) add(`${q.id}/${i}/${j}/${n}`, p); }); }); }); }
    for (const [k, o] of props) if (!want.has(k)) { o.off(); o.n.removeFromParent(); props.delete(k); }
    for (const [k, p] of want) if (!props.has(k)) { const n = new THREE.Object3D(); n.position.set(p.x, p.y ?? C.floorAt(p.x, p.z), p.z); n.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0, 'YXZ'); n.scale.setScalar(p.s || 1); C.scene.add(n); props.set(k, { n, p, off: world.attach(world.kit[p.prop], n, { near: 18, max: 85 }) }); }
  }
  /** 每個進行中的步驟要指向哪裡 */
  function goals(q) {
    const seen = new Set(), c = cur(q), out = []; for (const g of c ? points(q, c, st(q)) : []) { if (c.seek && !near(g, c.seek)) continue; const v = C.via?.(g.z); if (!v) out.push(g); else if (!seen.has(v.z)) { seen.add(v.z); out.push({ ...v, h: 2.4, far: true, name: '' }); } } return out; // 在別的區域就先指向通往那裡的門
  }
  function points(q, c, s) {  if (c.elite) return [{ x: c.elite.x, z: c.elite.z, h: 3, far: true }]; if (c.haul) { const p = haul?.held ? c.haul.to : c.haul.from; return [{ ...p, name: tr(p) }]; } if (c.escort && !party) { const w = seat(c.escort); return w ? [{ ...w, who: c.escort }] : []; }
    if (c.at) return spots(c).map((p, i) => ({ ...p, i, name: p.zh ? tr(p) : '' })).filter(p => !s.got.includes(p.i)); if (c.to) { const w = seat(c.to) || pos(D.posts[c.to]); return w ? [{ x: w.x, y: w.y, z: w.z, who: c.to }] : []; } return c.near ? [{ x: c.near.x, z: c.near.z, far: true }] : val(c.hint) ? [val(c.hint)] : [];
  }
  const tags = Array.from({ length: 14 }, () => { const e = C.label('qm'); el('b', '', e); el('span', '', e); e.style.display = 'none'; return e; }), speakers = [...new Set([...Q.map(q => q.from), ...Q.flatMap(q => q.steps.flatMap(a => (a.by ? Object.values(a.by).flat() : [a]))).flatMap(c => [c.to, c.escort])])].filter(Boolean);
  function gather() {
    const out = []; for (const id of speakers) { const m = mood(id), w = m && (seat(id) || pos(D.posts[id])); if (w) out.push({ x: w.x, y: (w.y ?? C.floorAt(w.x, w.z)) + (w.h || 2.4), z: w.z, cls: m, s: m === 'new' ? '！' : '？', t: '', max: 46, side: w.side }); }
    for (const q of live()) { const on = S().on === q.id; for (const g of goals(q)) { if (g.who) continue; const d = hyp(g.x - P.pos.x, g.z - P.pos.z); if (!on && d > 18) continue; out.push({ x: g.x, y: (g.y ?? Math.max(low, C.floorAt(g.x, g.z))) + (g.h || 1.5), z: g.z, cls: on ? 'now' : 'also', s: '◆', t: d < 13 ? g.name || '' : L(`${Math.round(d)} 公尺`, `${Math.round(d)} m`), max: on ? 170 : 20, d }); } }
    marksAt = out.sort((a, b) => hyp(a.x - P.pos.x, a.z - P.pos.z) - hyp(b.x - P.pos.x, b.z - P.pos.z)).slice(0, tags.length);
  }
  function show() { const off = C.busy(); tags.forEach((e, i) => { const m = off ? null : marksAt[i]; if (!m) { e.style.display = 'none'; return; } if (!C.place(e, m.x, m.y + Math.sin(T * 2.4 + i) * .06, m.z, m.max)) return; const c = 'qm ' + m.cls; if (e.className !== c) e.className = c; if (e.firstChild.textContent !== m.s) e.firstChild.textContent = m.s; if (e.lastChild.textContent !== m.t) e.lastChild.textContent = m.t; }); }
  /** 小地圖用：draw(x, z, 種類)，種類為 new／back／now／also */
  function marks(draw) { for (const m of marksAt) draw(m.x, m.z, m.cls); const q = byId[S().on]; if (q && stat(q) === 'on') for (const g of goals(q)) if (g.who) draw(g.x, g.z, 'now'); }

  // ── 主角旁邊能做的事 ──
  function target() {
    if (work || quiet()) return null; let best = null, d0 = 1e9; const offer = (p, r, text, run, id) => { const d = hyp(p.x - P.pos.x, p.z - P.pos.z); if (d < r && d < d0 && Math.abs((p.y ?? P.pos.y) - P.pos.y) < 2.6) { d0 = d; best = { kind: 'quest', o: { id }, text, run }; } };
    for (const q of live()) { const c = cur(q), s = st(q); if (c.haul) { const p = haul?.held ? c.haul.to : c.haul.from; offer(p, p.r || 2.1, say(p.verb), () => { if (!haul?.held) lift(q, c); else { letGo(); C.avatar.playAction('HandoverItem', { duration: .7 }); sound.play('wood'); bump(q); } }, q.id); } else if (c.riddle) { if (c.at) for (const p of spots(c)) offer(p, p.r || 2, say(p.verb || c.verb), () => solve(q, c), q.id); }
      else if (c.take && !party) { const w = seat(c.escort); if (w) offer(w, 2.8, say(c.take), () => join(q, c), q.id); } else if (c.at && !c.escort) spots(c).forEach((p, i) => { if (s.got.includes(i) || (c.boat && !P.boat && !P.swim)) return; offer(p, P.boat ? 4.2 : p.r || c.r || 2, `${say(p.verb || c.verb)}${p.zh ? `${L('：', ': ')}${tr(p)}` : ''}`, () => start(q, c, i, p), `${q.id}-${i}`); }); }
    if (!P.boat) for (const [id, w] of Object.entries(D.posts)) { const p = pos(w); offer(p, p.r || 2.2, say(p.verb), () => post(id), 'post-' + id); }
    return best;
  }
  const post = id => { const p = pos(D.posts[id]), o = offers(id); C.speak(id, say(o.length ? p.line : p.none || p.line), o); };

  // ── 畫面：主線下方的追蹤與日誌頁 ──
  const box = el('div', '', null), boxT = el('b', '', box), boxP = el('p', '', box); box.id = 'q-side'; box.hidden = true; document.querySelector('#q-text').after(box);
  function draw() { const q = byId[S().on], on = q && stat(q) === 'on', s = on ? task(q) : ''; box.hidden = !on; if (!on || s === lastLine && boxT.textContent === tr(q)) return; lastLine = s; boxT.textContent = tr(q); boxP.textContent = s; }
  function detail(root, q) {
    const s = st(q); el('p', '', root, say(q.about)); const o = el('ol', '', root); q.steps.forEach((a, i) => { if (s && i > s.i) return; const l = a.by ? a.by[s?.b] || [] : [a]; l.forEach((c, j) => { if (!s || (i === s.i && j > s.j)) return; const did = s.end || i < s.i || j < s.j; el('li', did ? 'did' : '', o, did ? say(c.past || c.text || c) : task(q)); }); }); if (!s) o.remove();
    el('p', 'pay', root, `${L('報酬', 'Reward')}　${prize(q.reward)}${q.gain ? L('；', '; ') + say(q.gain) : ''}`);
  }
  function panel(root, again) {
    root.replaceChildren(); root.className = 'quests'; const card = (title, tag, cls, open) => { const d = el('details', cls, root), h = el('summary', '', d); d.open = open; el('b', '', h, title); el('span', '', h, tag); return el('div', '', d); }, group = (name, l, f) => { if (l.length) { el('h3', '', root, name); l.forEach(f); } }, [mt, mp] = C.story();
    el('p', '', card(mt, L('主線', 'Main story'), 'main', true), mp); const by = q => tr(D.places[q.from]), end = Q.filter(q => stat(q) === 'end'), shut = Q.filter(q => stat(q) === 'shut').length;
    group(L('進行中', 'Under way'), live(), q => { const on = S().on === q.id, b = card(tr(q), on ? L('追蹤中', 'Tracking') : by(q), on ? 'on' : '', on || live().length < 3), t = document.createElement('button'); detail(b, q); t.type = 'button'; t.className = on ? 'alt' : ''; t.textContent = on ? L('不追蹤', 'Stop tracking') : L('追蹤這一件', 'Track this'); t.onclick = () => { S().on = on ? '' : q.id; persist(); lastLine = ''; draw(); gather(); again(); }; b.append(t); });
    group(L('有人在找幫手', 'Looking for help'), Q.filter(q => stat(q) === 'open'), q => detail(card(tr(q), by(q), 'new', false), q)); group(L(`做完的 ${end.length}／${Q.length}`, `Finished ${end.length} of ${Q.length}`), end, q => { const b = card(tr(q), '✓', 'end', false); detail(b, q); if (q.end) el('p', 'dim', b, say(q.end)); });
    if (shut) el('p', 'dim', root, L(`還有 ${shut} 件事，沒有人跟你提過。跟著主線走，會有人開口。`, `${shut} more stories have not reached you yet. Follow the main story and someone will speak up.`)); if (log.warning) el('p', 'warn', root, log.warning);
  }

  /** 清掉場上所有暫時的東西；keep 為 false 時連進度一起清（重來本層） */
  function clear(keep = true) { work = null; gaze = null; gauge(); if (haul) { letGo(); haul = null; } if (ring) { drop(ring.list); ring = null; } if (party) { const f = party.f; drop(party.list); party = null; f.free(); } for (const f of leaving.splice(0)) f.free(); for (const m of beasts.values()) if (C.mobs.includes(m)) C.removeMob(m); beasts.clear(); if (!keep) save.side = null; dress(); gather(); lastLine = ''; draw(); }
  // 讀檔：共用日誌落後就補上；做完但還沒領到獎的補領；領了卻來不及寫進存檔的（剛做完就關掉頁面）補發；內容改版後對不上的步驟退回上一步
  const owed = [];
  for (const q of Q) { const s = st(q); if (!s) continue; log.accept(D.floor, q.id); if (!s.end && !cur(q)) { s.i = clamp(s.i, 0, q.steps.length - 1); s.j = 0; s.n = 0; s.got = []; } for (let i = 0; i < (s.end ? q.steps.length : s.i); i++) log.advance(D.floor, q.id, q.steps[i].id); if (s.end) { if (log.state(D.floor, q.id) === 'ready') reward(q); else owed.push(bill(q)); } }
  if (owed.length) C.pay(owed);
  for (const q of D.solids || []) world.solids.push(q);
  gather(); draw();
  return {
    log, riddle, offers, mood, target, killed, emit, marks, panel, draw, clear, ctx, stat: id => stat(byId[id]), step: id => cur(byId[id]), text: id => task(byId[id]), goals: id => goals(byId[id]), perk: k => S().perk[k], accept: id => accept(byId[id]), next: id => next(byId[id]), post: id => pos(D.posts[id]), track(id) { S().on = id; persist(); draw(); },
    get list() { return Q; }, get work() { return work; }, get haul() { return haul; }, get party() { return party; }, get ring() { return ring; }, get beasts() { return beasts; },
    /** 主角倒下重來：手上的事放下，有名字的怪回家補滿 */
    regroup() { clear(true); },
    update(dt, t) { T = t; toil(dt); carry(dt); lead(dt); farewell(dt); if (!quiet()) stare(dt); if ((slow -= dt) < 0) { slow = .25; if (!C.busy()) { fight(); hunt(); dress(); } gather(); draw(); } for (const { n, p } of props.values()) if (p.float) { n.position.y = (p.y ?? 0) + Math.sin(t * 1.3 + p.x) * .05; n.rotation.z = Math.sin(t * .9 + p.z) * .12; } show(); },
  };
}
