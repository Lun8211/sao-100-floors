// 第 85 層戰鬥：玩家連擊／劍技／翻滾／格擋、野外魔物追擊與預兆攻擊、三頭漩渦 Boss 戰與結算。
// 規則與數值在 combat.js（純邏輯），這裡負責畫面、動作與輸入。
import * as T from '../floor-041/three.module.min.js';
import { BOSS_COL } from './drops.js';
import { EarlyTap, PlayerCombat, PLAYER, STATUS, FOE_STATS, foeDamageMul, dealDamage, Trihead, TRIHEAD, angDiff , FOE_BODY, foeExp, bossExp, rollShare } from './combat.js';
import { rollWay } from '../../shared/roll/roll.js';
import { createHitFlash } from '../../shared/feel/hit-flash.js';
import { barView, createBossBar } from '../../shared/status-hud/boss-bar.js';
import { HALL, groundAt, markAt } from './ground.js';
import { createMark, foeArea } from './ground-mark.js';
import { ELITE } from '../../shared/elite/elite.js';
import { createEliteLook } from '../../shared/elite/elite-look.js';
import { createOutline } from '../../shared/outline/outline.js';
import { statsOf } from './elites.js';
import { LIFT, hallDisc, onFloor } from './kit.js';
import { floatOpacity } from '../../shared/status-hud/status-hud.js';
import { NODES, heightAt, walkable , WATER_LEVEL } from './data.js';

const IMPACT = 0.5; // 攻擊動作片段中的命中點比例
const BITE_CLIP = { L: 'BiteLeft', M: 'Bite', R: 'BiteRight' };
const HEAD_COL = { L: '#ff5a3a', M: '#ffb02e', R: '#4fb6ff' };
const hall = NODES.find((n) => n.id === 'hall');
const $ = (id) => document.getElementById(id);
const dirTo = (ax, ay, bx, by) => Math.atan2(bx - ax, by - ay); // 與玩家 yaw 同慣例
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function ring(r0, r1, color) {
  const m = new T.Mesh(new T.RingGeometry(r0, r1, 40), onFloor(new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, side: T.DoubleSide })));
  m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 4;
  return m;
}

export class Fight {
  constructor({ scene, camera, foes, boss, player, state, hud, music, quest, lowSpec, tryMove, heading, onRespawn, onBossDefeated }) {
    Object.assign(this, { scene, camera, foes, boss, player, state, hud, music, quest, lowSpec, tryMove, heading, onRespawn, onBossDefeated });
    this.pc = new PlayerCombat(); this.early = new EarlyTap(this.pc);
    this.tri = new Trihead();
    this.swing = null; this.dash = null; this.roll = null; this.deadT = 0; this.entrance = null; // 進場特寫（entrance.js）
    this.kills = 0; this.parries = 0; this.exp = 0; this.expFrom = 0;
    this.pivot = player.userData.pivot; this.rig = player.userData.rig;
    this.edges = createOutline(T, { level: lowSpec ? 'phone' : 'desktop', maxMeshes: 1 }); // 菁英的描邊
    // 魔物戰鬥欄位
    for (const f of foes.list) {
      Object.assign(f, { st: 'idle', tt: 0, cd: 0, hitT: 0 }); this.dress(f);
      if (f.acts.Death) f.acts.Death.clampWhenFinished = true;
    }
    // 預兆（ground-mark.js）：魔物的不夠用時再加一個，每一擊都看得到；三個頭各一個圓
    this.mark = (color) => createMark({ scene, ground: markAt, color, calm: matchMedia('(prefers-reduced-motion: reduce)').matches });
    this.foeRings = [];
    this.biteRings = Object.fromEntries(['L', 'M', 'R'].map((k) => [k, this.mark(HEAD_COL[k])]));
    const hh = heightAt(hall.x, hall.y);
    this.waveG = new T.Group();
    this.waveWater = new T.Mesh(hallDisc(27.5), onFloor(new T.MeshBasicMaterial({ color: '#3aa8d8', transparent: true, opacity: 0 })));
    this.waveRings = [0, 1, 2].map(() => { const r = ring(0.97, 1, '#bff2ff'); r.visible = true; return r; });
    this.safeRing = ring(28, 32, '#9dff9a'); this.safeRing.visible = true; this.safeRing.position.y = HALL.outer + LIFT;
    this.waveG.add(this.waveWater, ...this.waveRings, this.safeRing);
    this.waveG.position.set(hall.x, hh, -hall.y); this.waveG.visible = false; scene.add(this.waveG);
    // 孢子煙
    this.puffs = [];
    for (let i = 0; i < 3; i++) { const m = new T.Mesh(new T.SphereGeometry(1, 10, 6), new T.MeshBasicMaterial({ color: '#c890ff', transparent: true, opacity: 0, depthWrite: false })); m.visible = false; scene.add(m); this.puffs.push({ m, t: 9 }); }
    // 碎片
    this.shardN = 180;
    this.shards = new T.InstancedMesh(new T.TetrahedronGeometry(0.35), new T.MeshBasicMaterial({ color: '#c8f4ff', transparent: true, opacity: 0.9 }), this.shardN);
    this.shards.visible = false; this.shards.frustumCulled = false; scene.add(this.shards);
    this.shardV = [];
    this.ui();
  }

  // ── UI ──
  ui() {
    this.bar = createBossBar({ ids: { bar: 'bossbar', count: 'bbars', parts: 'bheads', note: 'bseal' } }); // 位置由 hud-layout.js 決定
    this.el = {
      hp: $('hpfill'), hpT: $('hptext'), sp: $('spfill'), st: $('pstatus'),
      foe: $('foebar'), dmg: $('dmg'), tags: $('headtags'), dead: $('deadview'), result: $('result'), cds: { arc: $('cd-arc'), leap: $('cd-leap') },
    };
    this.pops = [];
    for (let i = 0; i < 14; i++) { const d = document.createElement('div'); d.className = 'pop'; this.el.dmg.appendChild(d); this.pops.push({ d, t: 9, p: new T.Vector3() }); }
    this.tagEls = {};
    for (const k of ['L', 'M', 'R']) { const d = document.createElement('div'); d.className = 'htag'; d.style.borderColor = HEAD_COL[k]; this.el.tags.appendChild(d); this.tagEls[k] = d; }
    $('result-close').onclick = () => this.el.result.classList.remove('on');
  }
  pop(text, wp, cls = '') {
    const p = this.pops.find((q) => q.t > 0.9) || this.pops[0];
    // 同一處剛跳過的數字還在：這個往上疊，才不會糊在一起
    const same = this.pops.filter((q) => q !== p && q.t < 0.35 && q.p.distanceToSquared(wp) < 1).length;
    p.t = 0; p.p.copy(wp); p.p.y += same * 0.5; p.d.textContent = text; p.d.className = `pop on ${cls}`;
  }
  screen(v, out) {
    const p = v.clone().project(this.camera);
    out.x = (p.x * 0.5 + 0.5) * innerWidth; out.y = (-p.y * 0.5 + 0.5) * innerHeight; out.ok = p.z < 1;
    return out;
  }

  // ── 輸入 ──
  get ph() { return this.player.position.y; }
  softLock() {
    const { x, y } = this.state;
    let best = null, bd = 6;
    for (const f of this.foes.list) { if (f.st === 'dead' || !f.g.visible) continue; const d = Math.hypot(f.x - x, f.y - y); if (d < bd) { bd = d; best = f; } }
    if (this.tri.engaged && !this.tri.dead && Math.hypot(hall.x - x, hall.y - y) < this.boss.radius + 6) return dirTo(x, y, hall.x, hall.y);
    return best ? dirTo(x, y, best.x, best.y) : null;
  }
  // 還不能出招：快好了就先記住，否則說明原因
  tooSoon(act, arg) {
    const why = this.early.press(act, () => this[act](act === 'dodge' ? this.heading() : arg)); // 補出的翻滾往當時推的方向
    if (why) this.hud.flash(why);
    return false;
  }
  attack() {
    const s = this.pc.attack(); if (!s) return this.tooSoon('attack');
    this.early.drop();
    const a = this.softLock(); if (a !== null) this.state.yaw = a;
    this.swing = { t: 0, dur: s.dur, kind: 'combo', step: s.step, reach: s.reach, all: false, hits: [{ at: s.dur * 0.45, mult: s.hits[0] }] };
    return true;
  }
  skill(id) {
    const s = this.pc.skill(id); if (!s) { if (!this.pc.canAct()) return this.tooSoon('skill', id); this.hud.flash(this.pc.cd[id] > 0 ? '劍技冷卻中' : 'SP 不足'); return false; }
    this.early.drop();
    const a = this.softLock(); if (a !== null) this.state.yaw = a;
    this.swing = { t: 0, dur: s.dur, kind: id, reach: s.reach, all: !!s.all, hits: s.hits.map((m, i) => ({ at: s.dur * (0.35 + 0.4 * i / Math.max(1, s.hits.length)), mult: m })) };
    if (s.dash) this.dash = { a: this.state.yaw, v: s.dash / 0.22, t: 0.22 };
    this.pop(s.name, this.player.position.clone().setY(this.ph + 2.6), 'skill');
    return true;
  }
  dodge(moveAngle) {
    const d = this.pc.dodge(); if (!d) return this.tooSoon('dodge');
    this.early.drop();
    this.swing = null;
    // 往推的方向滾；沒推方向時離開敵人（沒有敵人則往背後）。起身時面向敵人；沒有敵人時，後滾翻維持原來的面向，其餘面向滾的方向。
    const yaw = this.state.yaw, foe = this.softLock(), a = moveAngle ?? (foe ?? yaw) + Math.PI;
    const { back, turn } = rollWay(yaw - a), end = foe ?? (back ? yaw : a);
    // 身體先轉向滾的方向，滾動期間不變，起身時再轉完剩下的角度 rest
    const rest = wrap(turn - (yaw - end));
    this.sfx?.strike.roll(); this.dash = { a, dist: d.dist, dur: d.dur, t: d.dur, yaw, back, turn, by: rest - turn };
    return true;
  }
  // 翻滾中的一幀：位置、朝向，以及給 hero.js 的姿勢進度
  rollOn(d, dt) {
    const st = this.state, was = 1 - d.t / d.dur; d.t = d.t - dt < 1e-6 ? 0 : d.t - dt;
    const now = 1 - d.t / d.dur, far = d.dist * (rollShare(now) - rollShare(was)), k = Math.min(1, Math.max(0, (now - 0.2) / 0.52));
    this.tryMove(st.x + Math.sin(d.a) * far, st.y + Math.cos(d.a) * far);
    st.yaw = d.yaw + d.by * k;
    this.roll = { share: now, back: d.back, turn: d.turn + d.by * k };
    if (d.t <= 0) this.dash = null;
  }
  guard(on) { this.pc.guard(on); }
  get busy() { return this.pc.busy > 0 || this.pc.dead || this.pc.fx.stunned; }
  moveMul() { return this.pc.dead || this.pc.fx.stunned || this.dash ? 0 : this.pc.busy > 0 ? 0.25 : this.pc.speedMul(); }

  // ── 命中 ──
  resolveSwing(mult, reach, all) {
    const { x, y, yaw } = this.state, wp = new T.Vector3();
    let any = false;
    for (const f of this.foes.list) {
      if (f.st === 'dead' || !f.g.visible) continue;
      const d = Math.hypot(f.x - x, f.y - y);
      if (d > reach + FOE_BODY[f.kind].r * f.size || (!all && angDiff(yaw, dirTo(x, y, f.x, f.y)) > PLAYER.frontArc)) continue;
      const facing = Math.PI - f.g.rotation.y;
      const rel = angDiff(facing, dirTo(f.x, f.y, x, y));
      const m = foeDamageMul(f.kind, rel, f.st === 'windup');
      const dmg = Math.max(1, Math.round(dealDamage(PLAYER.atk, mult, (Math.random() - 0.5) * 0.16) * m));
      f.hp -= dmg; any = true; this.lastFoe = f; this.lastFoeT = 3;
      wp.set(f.x, this.ph + 2.2, -f.y);
      this.pop(m < 1 ? `${dmg} 格擋` : m > 1 ? `${dmg}!` : `${dmg}`, wp, m < 1 ? 'block' : m > 1 ? 'crit' : '');
      if (m < 1 && (this.walled = (this.walled ?? 0) + 1) % 12 === 3) this.hud.flash('正面被蟹鉗擋住：繞到側面，或等牠舉鉗再出手');
      this.feedback(f, x, y, m); this.sfx?.hit(f.kind, m); this.cutAt(f.x, f.y, FOE_BODY[f.kind].r * f.size * 0.8, 1, m > 1);
      if (f.hp <= 0) this.killFoe(f);
      else { this.aggro(f); if (FOE_STATS[f.kind].stagger && m >= 1) { f.st = 'hit'; f.tt = 0.45; this.ringFor(f, false); this.foes.play(f, 'Hit', 0.08); } }
    }
    const t = this.tri;
    if (t.engaged && !t.dead && Math.hypot(hall.x - x, hall.y - y) < this.boss.radius + reach) {
      let part = 'body', bd = Infinity;
      for (const k of ['L', 'M', 'R']) {
        if (t.exposed[k] <= 0 || t.heads[k].broken) continue;
        this.boss.headWorld(k, wp); const d = Math.hypot(wp.x - x, -wp.z - y);
        if (d < bd) { bd = d; part = k; }
      }
      const r = t.damage(dealDamage(PLAYER.atk, mult, (Math.random() - 0.5) * 0.16), part, 'slash');
      any = true;
      if (part !== 'body') this.boss.headWorld(part, wp); else wp.set(hall.x, this.ph + 4, -hall.y);
      this.pop(part === 'body' ? `${r.dealt}` : `${TRIHEAD.name[part]} ${r.dealt}`, wp, part === 'body' ? '' : 'crit');
      this.bossResult(r); this.bossFlash = 0.12; this.sfx?.hit('boss', part === 'body' ? 1 : 1.5); // R26：Boss 命中白閃
      this.cutAt(hall.x, hall.y, this.boss.radius * 0.9, 1.5, part !== 'body');
    }
    if (any) this.pc.gainSp();
  }
  // 傷口的位置：敵人身上朝向主角的那一側；onCut 由 world.js 接到劍光
  cutAt(fx, fy, r, up, heavy) {
    const dx = this.state.x - fx, dy = this.state.y - fy, L = Math.hypot(dx, dy) || 1, k = Math.min(1, r / L);
    this.onCut?.({ x: fx + dx * k, y: this.ph + up, z: -(fy + dy * k) }, dx / L, -dy / L, heavy);
  }
  // 這一隻自己的一份材質：受擊白閃與菁英的顏色只改到牠。原本的夜間輪廓光照樣保留
  ownMats(f) { f.white ??= createHitFlash(f.g, { own: true }); }
  // 魔物出現時的體力、大小與顏色；elites（elites.js）決定這次是不是菁英
  dress(f) {
    f.elite = !!this.elites?.roll(f); f.size = f.elite ? ELITE.scale : 1; f.hp = f.max = statsOf(f).hp; f.g.scale.setScalar(f.size);
    if (f.elite && !f.look) { this.ownMats(f); f.look = createEliteLook(); for (const mt of f.white.materials) f.look.add(mt, { glow: true }); this.edges.add(f, f.g, ELITE.line); }
    if (f.look) { f.look.wear(...(f.elite ? [ELITE.hue, ELITE.shade] : [])); this.edges.show(f, f.elite); }
  }
  useElites(elites) { this.elites = elites; for (const f of this.foes.list) if (f.st === 'idle') this.dress(f); }
  // R26 打擊感：命中時魔物停頓（hit-stop）、白閃、擊退；樹人身重只退一點，被格擋時不退
  feedback(f, px, py, m) {
    f.hs = m > 1 ? 0.1 : 0.07; this.ownMats(f);
    f.flash = 0.14;
    const kb = m < 1 ? 0 : f.kind === 'treefolk' ? 0.12 : (f.kind === 'crab' || f.kind === 'freshcrab') ? 0 : m > 1 ? 0.6 : 0.38, d = Math.hypot(f.x - px, f.y - py) || 1;
    const nx = f.x + (f.x - px) / d * kb, ny = f.y + (f.y - py) / d * kb;
    if (kb && !f.trough && !this.foes.collider.blocked(nx, ny, 0.8) && walkable(nx, ny)) { f.x = nx; f.y = ny; } // 槽裡的蟹不擊出槽
  }
  aggro(f) { if (f.st === 'idle' || f.st === 'return') { f.st = 'chase'; } }
  killFoe(f) {
    f.st = 'dead'; f.tt = 0; f.hp = 0; this.kills++; const gain = foeExp(f.kind) * (f.elite ? ELITE.exp : 1); this.exp += gain;
    this.ringFor(f, false);
    this.foes.play(f, 'Death', 0.1); this.sfx?.fell();
    this.hud.flash(`擊倒 ${statsOf(f).name}　EXP +${gain.toLocaleString()}`);
    this.onDrop?.(f.kind, f.x, f.y, f.elite ? ELITE.drops : null); if (f.elite) { this.elites.fell(f); this.edges.show(f, false); } this.quest.unlock?.('monsters', f.kind);
  }
  // 魔物蓄力時的預兆；on 為 false 時收掉（被打斷、倒下或放棄）
  ringFor(f, on) {
    let r = this.foeRings.find((q) => q.used === f);
    if (!on) { if (r) { r.used = null; r.cancel(); } return null; }
    if (!r) { r = this.foeRings.find((q) => !q.used && !q.area); if (!r) this.foeRings.push(r = this.mark()); }
    r.used = f; r.show(foeArea(f.kind, f.x, f.y, f.yaw, f.size));
    return r;
  }
  hitPlayer(o, srcX, srcY, label) {
    const r = this.pc.incoming({ ...o, facingDiff: angDiff(this.state.yaw, dirTo(this.state.x, this.state.y, srcX, srcY)) });
    const wp = this.player.position.clone().setY(this.ph + 2.3);
    const say = r.parried ? 'parry' : r.guarded ? 'block' : r.dmg ? 'hurt' : ''; if (say) this.sfx?.strike[say]();
    if (r.dodged) this.pop('迴避', wp, 'ok');
    else if (r.parried) { this.parries++; this.pop('彈開！', wp, 'ok'); }
    else if (r.guarded) this.pop(`格擋 ${r.dmg}`, wp, 'block');
    else if (r.dmg) { this.pop(`-${r.dmg}`, wp, 'hurt'); if (r.status) this.hud.flash(`${label}：${STATUS[r.status].name}`); }
    return r;
  }

  // ── 魔物 AI ──
  updateFoes(dt) {
    const { x: px, y: py } = this.state, cam = this.camera.position, near = this.lowSpec ? 45 : 130;
    const wp = new T.Vector3();
    for (const f of this.foes.list) {
      const S = statsOf(f);
      if (f.flash > 0 || f.flashOn) { f.flashOn = f.flash > 0; f.flash = Math.max(0, f.flash - dt); f.white.set((f.flash / 0.14) * 0.6); }
      if (f.hs > 0 && f.st !== 'dead') { f.hs -= dt; continue; } // hit-stop：這幾十毫秒不動也不計時
      const dp = Math.hypot(px - f.x, py - f.y), dh = Math.hypot(f.x - f.hx, f.y - f.hy);
      if (f.st === 'dead') {
        f.tt += dt;
        if (f.tt > 2.4) f.g.visible = false; else { f.g.visible = true; f.mixer.update(dt); }
        if (f.tt > 20 && Math.hypot(px - f.hx, py - f.hy) > 60) { f.st = 'idle'; this.dress(f); f.x = f.hx; f.y = f.hy; f.cur = null; this.foes.play(f, 'Idle'); f.wait = 2; }
        continue;
      }
      const vis = Math.hypot(f.x - cam.x, -f.y - cam.z) < near;
      f.g.visible = vis;
      if (!vis && f.st === 'idle') continue;
      const dead = this.pc.dead;
      f.cd = Math.max(0, f.cd - dt);
      const face = () => { f.yaw = Math.atan2(px - f.x, -(py - f.y)); };
      if (f.st === 'idle') {
        if (!dead && dp < S.aggro && dh < 30) { f.st = 'chase'; }
        else this.wander(f, dt);
      } else if (f.st === 'chase') {
        if (dead || dp > S.aggro * 2.4 || dh > 36) { f.st = 'return'; }
        else if (dp < S.reach * 0.85 && f.cd <= 0) {
          f.st = 'windup'; f.tt = S.tele; face();
          const a = f.acts.Attack, dur = a.getClip().duration;
          this.foes.play(f, 'Attack', 0.1); a.timeScale = (dur * IMPACT) / S.tele;
          this.ringFor(f, true);
        } else {
          face();
          let vx = px - f.x, vy = py - f.y; const L = Math.hypot(vx, vy) || 1; vx /= L; vy /= L;
          if (f.kind === 'crab' || f.kind === 'freshcrab') { const side = (f.hx > 0 ? 1 : -1) * 0.9; const tx = -vy * side, ty = vx * side; vx = vx * 0.6 + tx; vy = vy * 0.6 + ty; const L2 = Math.hypot(vx, vy); vx /= L2; vy /= L2; }
          if (dp > S.reach * 0.7) this.step(f, vx, vy, S.chase, dt); else this.foes.play(f, 'Idle');
        }
      } else if (f.st === 'windup') {
        f.tt -= dt;
        const r = this.foeRings.find((q) => q.used === f) || this.ringFor(f, true);
        r.follow(foeArea(f.kind, f.x, f.y, f.yaw, f.size)); r.progress(1 - f.tt / S.tele);
        if (f.tt <= 0) {
          r.used = null; r.land();
          f.acts.Attack.timeScale = 1;
          const hit = r.covers(px, py); // 判定就是地上畫的範圍
          if (S.aoe) this.puff(f);
          if (hit && !dead) {
            const res = this.hitPlayer({ dmg: S.atk, status: S.status ? S.status[0] : null, parryable: !S.aoe }, f.x, f.y, S.name);
            if (S.status && res.dmg && !res.guarded) for (const s of S.status) this.pc.fx.apply(s);
            if (res.parried) { f.st = 'hit'; f.tt = 1.0; this.foes.play(f, 'Hit', 0.08); f.cd = S.cd; continue; }
          }
          f.st = 'recover'; f.tt = 0.7; f.cd = S.cd;
        }
      } else if (f.st === 'recover' || f.st === 'hit') {
        f.tt -= dt;
        if (f.tt <= 0) { f.st = 'chase'; this.foes.play(f, 'Idle'); }
      } else if (f.st === 'return') {
        const dx = f.hx - f.x, dy = f.hy - f.y, L = Math.hypot(dx, dy);
        f.hp = Math.min(f.max, f.hp + f.max * 0.2 * dt);
        if (L < 1) { f.st = 'idle'; f.wait = 1; }
        else { f.yaw = Math.atan2(dx, -dy); this.step(f, dx / L, dy / L, S.chase * 1.2, dt, true); }
        if (!dead && dp < S.aggro * 0.6 && dh < 20) f.st = 'chase';
      }
      let dyaw = f.yaw - f.g.rotation.y; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
      f.g.rotation.y += dyaw * Math.min(1, dt * 6);
      f.g.position.set(f.x, f.trough ? heightAt(f.x, f.y) - 0.1 : groundAt(f.x, f.y), -f.y); // 淺灘涉水：不沉到湖底
      f.mixer.update(dt);
    }
    // 魔物血條（最近攻擊的目標）
    this.lastFoeT = (this.lastFoeT || 0) - dt;
    const lf = this.lastFoe;
    if (lf && this.lastFoeT > 0 && lf.st !== 'dead' && lf.g.visible) {
      wp.set(lf.x, groundAt(lf.x, lf.y) + FOE_BODY[lf.kind].top * lf.size, -lf.y);
      const s = this.screen(wp, {});
      this.el.foe.style.display = s.ok ? 'block' : 'none';
      this.el.foe.style.transform = `translate(${s.x - 50}px, ${s.y}px)`;
      this.el.foe.firstElementChild.style.width = `${(lf.hp / lf.max) * 100}%`;
      this.el.foe.dataset.name = statsOf(lf).name;
    } else this.el.foe.style.display = 'none';
  }
  step(f, vx, vy, sp, dt, free = false) {
    const nx = f.x + vx * sp * dt, ny = f.y + vy * sp * dt;
    if (free || f.trough || (!this.foes.collider.blocked(nx, ny, 0.8) && walkable(nx, ny))) { f.x = nx; f.y = ny; }
    this.foes.play(f, 'Walk');
  }
  wander(f, dt) {
    if (f.wait > 0) { f.wait -= dt; this.foes.play(f, 'Idle'); if (f.wait <= 0) this.foes.pick(f); return; }
    const dx = f.tx - f.x, dy = f.ty - f.y, L = Math.hypot(dx, dy);
    if (L < 0.3) { f.wait = 2 + Math.random() * 4; return; }
    const sp = f.speed * 1.4, nx = f.x + (dx / L) * sp * dt, ny = f.y + (dy / L) * sp * dt;
    if (!f.trough && (this.foes.collider.blocked(nx, ny, 0.8) || !walkable(nx, ny))) f.wait = 1;
    else { f.x = nx; f.y = ny; }
    f.yaw = Math.atan2(dx, -dy);
    this.foes.play(f, 'Walk');
  }
  puff(f) {
    const p = this.puffs.find((q) => q.t > 1) || this.puffs[0];
    p.t = 0; p.m.position.set(f.x, groundAt(f.x, f.y) + 1, -f.y); p.m.visible = true;
  }

  // ── Boss ──
  get defeated() { return this.quest.flag('flag_f085_trihead_defeated'); }
  // Boss 戰進行中（接戰到倒下，或到結算畫面為止）：期間不存檔
  get bossBusy() { return this.boss.dead ? this.deathT !== undefined && !this.defeatedShown : this.tri.engaged; }
  engage() {
    this.tri.reset(); this.tri.engaged = true; this.boss.quiet = true;
    this.boss.play('Roar', 0.2); this.boss.roars++;
    this.music?.play('boss1'); this.lines?.reset();
    if (!this.entrance?.begin()) return this.opening();
    this.swing = this.dash = this.roll = null; this.pc.busy = 0; this.guard(false); this.early.drop();
  }
  // 戰鬥開始的名號與開場台詞；有進場特寫時等特寫結束
  opening() {
    this.hud.flash('三頭漩渦　The Maelstrom Of Trihead');
    this.lines?.group('opening'); this.lines?.fire('combat_start');
  }
  disengage() {
    this.tri.reset(); this.boss.quiet = false;
    for (const k of ['L', 'M', 'R']) if (this.boss.hidden[k]) this.boss.setHead(k, true);
    this.bite = null; this.waveG.visible = false;
    for (const k in this.biteRings) this.biteRings[k].cancel();
    this.boss.play('Idle', 0.3);
  }
  bossResult(r) {
    const L = this.lines, bars = this.tri.barsLeft?.();
    if (L && bars !== undefined && !r.death) {
      if (bars <= 6) { L.fire('six_bars'); L.fire('sweep_hint'); }
      if (bars <= 3) L.fire('three_bars');
      if (r.broke && ['L', 'M', 'R'].every((k) => this.tri.heads[k].broken)) L.fire('all_heads_down');
    }
    if (r.waveCancelled) L?.fire('charge_broken');
    if (r.death) L?.fire('body_zero');
    if (r.broke) {
      this.boss.setHead(r.broke, false);
      if (this.bite?.head === r.broke) { this.biteRings[r.broke].cancel(); this.bite = null; this.boss.play('Idle', 0.2); }
      this.hud.flash(r.broke === 'R' ? '右頭破壞！環廳捲浪封印中' : `${TRIHEAD.name[r.broke]}破壞！`);
    }
    if (r.waveCancelled) { this.waveG.visible = false; this.boss.play('Idle', 0.2); this.hud.flash('右頭破壞，捲浪中斷，水沿槽退去'); }
    if (r.tier !== undefined) this.hud.flash(['', '水蛇加快了節奏', '三頭狂亂！每輪都會蓄力'][r.tier]);
    if (r.death) this.bossDeath();
  }
  bossEvent(e) {
    const wp = new T.Vector3();
    if (e.type === 'telegraph') {
      const a = this.boss.acts[BITE_CLIP[e.head]];
      this.boss.play(BITE_CLIP[e.head], 0.15, (a.getClip().duration * IMPACT) / e.tele);
      this.bite = { head: e.head, act: a };
      this.lines?.fire('first_windup'); if (e.head === 'L') this.lines?.fire('left_hiss');
      const rg = this.biteRings[e.head]; rg.show({ x: e.target.x, z: -e.target.y, radius: 3.5 }); rg.t = 0; rg.tele = e.tele;
    } else if (e.type === 'impact') {
      const rg = this.biteRings[e.head]; rg.land();
      if (this.bite?.head === e.head) this.bite.act.paused = true;
      if (!this.pc.dead && rg.covers(this.state.x, this.state.y)) {
        const r = this.hitPlayer({ dmg: TRIHEAD.dmg[e.head], status: TRIHEAD.status[e.head] }, hall.x, hall.y, TRIHEAD.name[e.head]);
        if (r.parried) { this.lines?.fire('parry'); this.tri.parry(e.head); this.hud.flash(`彈開${TRIHEAD.name[e.head]}！趁低垂攻擊`); }
      }
    } else if (e.type === 'waveCharge') {
      this.boss.play('Wave', 0.2, (6 * 0.55) / TRIHEAD.waveCharge);
      this.waveG.visible = true; this.waveT = 0;
      this.lines?.fire('right_charge'); this.lines?.fire('sweep_escape');
      this.hud.flash('環廳捲浪蓄力！退到外圈高階，或破壞右頭');
    } else if (e.type === 'wave') {
      this.waveG.visible = false;
      if (Math.hypot(this.state.x - hall.x, this.state.y - hall.y) < 27.5) this.hitPlayer({ dmg: TRIHEAD.waveDmg, guardable: false, parryable: false }, hall.x, hall.y, '環廳捲浪');
      else this.pop('躲過捲浪', this.player.position.clone().setY(this.ph + 2.3), 'ok');
    } else if (e.type === 'regrowWarn') {
      this.boss.neck[e.head].getWorldPosition(wp); this.lines?.fire('neck_bubbles');
    } else if (e.type === 'regrow') {
      this.boss.setHead(e.head, true);
      this.hud.flash(`${TRIHEAD.name[e.head]}重生${e.head === 'R' ? '，捲浪封印解除' : ''}`);
    }
  }
  bossDeath() {
    this.bite = null; this.waveG.visible = false;
    for (const k in this.biteRings) this.biteRings[k].cancel();
    this.boss.dead = true;
    this.boss.play('Death', 0.2);
    this.deathT = 0;
    this.hud.flash('三頭漩渦　擊破');
  }
  startShards() {
    const b = new T.Box3().setFromObject(this.boss.g), m = new T.Matrix4(), c = b.getCenter(new T.Vector3()), s = b.getSize(new T.Vector3());
    this.shardV = [];
    for (let i = 0; i < this.shardN; i++) {
      const p = new T.Vector3(c.x + (Math.random() - 0.5) * s.x * 0.8, b.min.y + Math.random() * s.y, c.z + (Math.random() - 0.5) * s.z * 0.8);
      const v = new T.Vector3(p.x - c.x, 2 + Math.random() * 4, p.z - c.z).normalize().multiplyScalar(4 + Math.random() * 6);
      this.shardV.push({ p, v, r: new T.Euler(Math.random() * 6, Math.random() * 6, 0) });
      m.makeTranslation(p.x, p.y, p.z); this.shards.setMatrixAt(i, m);
    }
    this.shards.visible = true; this.shards.material.opacity = 0.9; this.shardT = 0;
    this.boss.g.userData.gone = true;
    this.boss.col.off = true;
  }
  showResult() {
    const first = this.quest.bossDefeated(); this.quest.unlock?.('monsters', 'boss');
    this.onBossDefeated?.(first);
    this.exp += bossExp(); const exp = this.exp - this.expFrom; // 結算只列這次遊玩獲得的，不含存檔裡原有的
    const got = first ? (this.onBossDrop?.() || []) : [];
    this.lines?.fire('exit_open'); this.lines?.fire('map_closeup');
    $('result-body').innerHTML = `<p>獲得經驗值　<b>${exp.toLocaleString()}</b></p><p>獲得 Col　<b>${first ? BOSS_COL.toLocaleString() : '（已領取）'}</b></p>
      <p>掉落：${got.length ? got.map((d) => `${d.name} ×${d.n}`).join('、') : '（已領取）'}</p><p>Last Attack Bonus：待定</p>
      <p class="sub">彈開 ${this.parries} 次・擊倒野外魔物 ${this.kills} 隻。上行出口已開放（圓廳北側）。</p>`;
    this.el.result.classList.add('on');
  }
  // 讀檔時已擊敗：Boss 不再出現
  setDefeated() { this.boss.g.userData.gone = true; this.boss.dead = true; this.boss.col.off = true; }

  // ── 主更新 ──
  update(dt, t) {
    const pc = this.pc, st = this.state;
    const dot = pc.tick(dt); this.early.tick();
    if (dot) this.pop(`-${dot}`, this.player.position.clone().setY(this.ph + 2.1), 'dot'); // 中毒、出血每秒一次
    if (pc.guarding && !this.dash) { const a = this.tri.engaged ? dirTo(st.x, st.y, hall.x, hall.y) : this.softLock(); if (a !== null) st.yaw = a; }
    // 揮劍
    const sw = this.swing;
    if (sw) {
      sw.t += dt;
      for (const h of sw.hits) if (!h.done && sw.t >= h.at) { h.done = true; this.resolveSwing(h.mult, sw.reach, sw.all); }
      const k = Math.min(1, sw.t / sw.dur);
      if (sw.kind === 'arc') { this.rig.rotation.y = -k * Math.PI * 2; this.pivot.rotation.set(0, 0, -1.4); }
      else { const dir = sw.step === 2 ? -1 : 1; this.pivot.rotation.set(-1.8 + k * 3.2, 0, dir * (0.6 - k * 1.2)); }
      if (sw.t >= sw.dur) { this.swing = null; this.rig.rotation.y = 0; }
    } else if (pc.guarding) this.pivot.rotation.set(-1.2, 0, 1.4);
    else this.pivot.rotation.set(0.2, 0, 0.3);
    // 衝刺／翻滾
    this.roll = null;
    if (this.dash?.dur) this.rollOn(this.dash, dt);
    else if (this.dash) {
      const d = this.dash, s = Math.min(dt, d.t);
      this.tryMove(st.x + Math.sin(d.a) * d.v * s, st.y + Math.cos(d.a) * d.v * s);
      d.t -= dt; if (d.t <= 0) this.dash = null;
    }
    this.rig.rotation.x = this.roll ? this.roll.share * Math.PI * 2 * (this.roll.back ? 1 : -1) : 0;
    this.updateFoes(dt); this.edges.update(dt, this.camera, innerWidth, innerHeight);
    // Boss 接戰
    const dh = Math.hypot(st.x - hall.x, st.y - hall.y);
    if (!this.tri.engaged && !this.boss.dead && !this.defeated && !pc.dead && dh < 30 && this.swing?.kind !== 'leap') { this.engage(); if (this.entrance?.entering) return; } // 大招先打完，兩個特寫不重疊
    if (this.tri.engaged && !this.tri.dead && dh > 62) this.disengage();
    if (this.tri.engaged && !this.tri.dead) for (const e of this.tri.update(dt, () => this.biteTarget())) this.bossEvent(e);
    if (this.bite && this.bite.act.paused && this.tri.exposed[this.bite.head] <= 0) { this.bite.act.paused = false; this.bite = null; }
    if (this.bossFlash > 0 || this.bossFlashOn) { this.bossFlashOn = this.bossFlash > 0; this.bossFlash = Math.max(0, this.bossFlash - dt);
      this.bossWhite ??= createHitFlash(this.boss.g); this.bossWhite.set((this.bossFlash / 0.12) * 0.35); }
    for (const k in this.biteRings) { const r = this.biteRings[k]; if (r.active) r.progress((r.t += dt) / r.tele); r.update(dt); }
    for (const r of this.foeRings) r.update(dt);
    if (this.waveG.visible) {
      this.waveT += dt; const k = Math.min(1, this.waveT / TRIHEAD.waveCharge);
      this.waveWater.material.opacity = 0.15 + k * 0.35;
      this.waveRings.forEach((r, i) => { const s = 27.5 * (1 - ((k * 2 + i / 3) % 1)); r.scale.setScalar(Math.max(0.5, s)); r.position.y = (s < HALL.step ? HALL.inner : HALL.outer) + LIFT; });
      this.safeRing.material.opacity = 0.35 + Math.sin(t * 8) * 0.2;
    }
    // 擊破演出
    if (this.boss.dead && this.deathT !== undefined && !this.defeatedShown) {
      this.deathT += dt;
      if (this.deathT > 2.4 && !this.shards.visible && !this.boss.g.userData.gone) this.startShards();
      if (this.deathT > 5) { this.defeatedShown = true; this.showResult(); }
    }
    if (this.shards.visible) {
      this.shardT += dt; const m = new T.Matrix4(), q = new T.Quaternion(), sc = new T.Vector3();
      const k = Math.max(0, 1 - this.shardT / 2.6);
      this.shardV.forEach((s, i) => { s.v.y -= 2 * dt; s.p.addScaledVector(s.v, dt); s.r.x += dt * 3; m.compose(s.p, q.setFromEuler(s.r), sc.setScalar(k + 0.05)); this.shards.setMatrixAt(i, m); });
      this.shards.instanceMatrix.needsUpdate = true; this.shards.material.opacity = k * 0.9;
      if (k <= 0) this.shards.visible = false;
    }
    for (const p of this.puffs) if (p.t < 1) { p.t += dt; p.m.scale.setScalar(0.5 + p.t * 3.5); p.m.material.opacity = 0.5 * (1 - p.t); if (p.t >= 1) p.m.visible = false; }
    // 玩家死亡與重生
    if (pc.dead) {
      if (this.deadT === 0) { this.el.dead.classList.add('on'); this.swing = null; this.dash = null; pc.guard(false); if (this.tri.engaged && !this.tri.dead) { this.entrance?.lost(); this.disengage(); } }
      this.deadT += dt;
      if (this.deadT > 2.6) { this.deadT = 0; pc.reset(); this.early.drop(); this.el.dead.classList.remove('on'); this.onRespawn?.(); for (const f of this.foes.list) if (f.st !== 'dead' && f.st !== 'idle') { f.st = 'return'; this.ringFor(f, false); } }
    }
    if (this.tri.engaged && !this.tri.dead) this.music?.play(this.tri.tier() >= 1 ? 'boss2' : 'boss1');
    this.paint(dt);
  }
  biteTarget() {
    const { x, y } = this.state; let dx = x - hall.x, dy = y - hall.y; const L = Math.hypot(dx, dy) || 1, m = Math.min(L, 18);
    return { x: hall.x + (dx / L) * m, y: hall.y + (dy / L) * m };
  }
  paint(dt) {
    const pc = this.pc, e = this.el;
    e.hp.style.width = `${(pc.hp / PLAYER.hp) * 100}%`;
    e.hp.style.background = pc.hp / PLAYER.hp < 0.3 ? '#e0443a' : pc.hp / PLAYER.hp < 0.6 ? '#e8c440' : '#5bd06a';
    e.hpT.textContent = `${Math.ceil(pc.hp)} / ${PLAYER.hp}`;
    e.sp.style.width = `${(pc.sp / PLAYER.sp) * 100}%`;
    const sts = pc.fx.view().map((s) => `${s.name} ${s.left}`);
    if (pc.guarding) sts.unshift('格擋中');
    const sTxt = sts.join('・'); if (e.st.textContent !== sTxt) e.st.textContent = sTxt;
    for (const k of ['arc', 'leap']) if (e.cds[k]) e.cds[k].textContent = pc.cd[k] > 0 ? pc.cd[k].toFixed(1) : '';
    // Boss 血條
    const tri = this.tri, on = tri.engaged && !tri.dead;
    if (!on && !this.bossBusy) this.bar.render(null);
    else {
      const { share, left } = barView({ now: tri.hp, max: tri.cfg.hpMax, bars: tri.cfg.bars });
      this.bar.render({ name: '三頭漩渦', share, count: `×${left}`,
        parts: ['R', 'M', 'L'].map((k) => { const h = tri.heads[k]; return { id: k, color: HEAD_COL[k], off: h.broken, text: `${TRIHEAD.name[k]} ${h.broken ? `重生 ${Math.ceil(h.t)}s` : `${Math.ceil((h.hp / tri.headMax) * 100)}%`}` }; }),
        note: tri.sealed ? '右頭破壞中：全身攻擊封印' : tri.act?.type === 'wave' ? '蓄力中！破壞右頭可中斷' : '' });
    }
    // 頭部標籤：破綻中顯示部位名；重生前三秒在頸根冒泡
    const wp = new T.Vector3(), s = {};
    for (const k of ['L', 'M', 'R']) {
      const d = this.tagEls[k]; let txt = '';
      if (on && tri.exposed[k] > 0 && !tri.heads[k].broken) { this.boss.headWorld(k, wp); txt = `▼ ${TRIHEAD.name[k]}`; }
      else if (on && tri.heads[k].broken && tri.heads[k].t <= 3) { this.boss.neck[k].getWorldPosition(wp); wp.y += 2; txt = `◎ ${TRIHEAD.name[k]} ${Math.ceil(tri.heads[k].t)}`; }
      else if (on && this.bite?.head === k && !this.bite.act.paused) { this.boss.headWorld(k, wp); txt = `! ${TRIHEAD.name[k]}`; }
      if (txt) this.screen(wp, s);
      d.style.display = txt && s.ok ? 'block' : 'none';
      if (txt) { d.textContent = txt; d.style.transform = `translate(${s.x - 30}px, ${s.y - 30}px)`; }
    }
    // 傷害數字：字級、描邊與淡出同共用 status-hud（第 24 層）
    for (const p of this.pops) {
      if (p.t > 0.9) continue;
      p.t += dt;
      wp.copy(p.p); wp.y += p.t * 1.5; this.screen(wp, s);
      p.d.style.transform = `translate(${s.x}px, ${Math.max(40 - p.t * 30, s.y)}px) translate(-50%, -50%)`; // 鏡頭貼近時傷口在畫面上緣之外，數字留在畫面內
      p.d.style.opacity = s.ok ? floatOpacity(p.t / 0.9) : '0';
      if (p.t > 0.9) p.d.className = 'pop';
    }
  }
}
