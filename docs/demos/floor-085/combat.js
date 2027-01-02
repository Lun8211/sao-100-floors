// 第 85 層戰鬥規則（純邏輯，不依賴 three.js，供 scripts/test_floor_085.mjs 直接測試）。
// 數值為試玩用原創補完；Boss 規則依 floors/floor-085/boss.md。

import { ROLL, rollShare } from '../../shared/roll/roll.js';
import { createStatus } from '../../shared/status/status.js';

export { rollShare };

export const PLAYER = { hp: 1500, sp: 100, spRegen: 9, spOnHit: 3, atk: 40, reach: 3.2, frontArc: 1.25 };
// 等級與經驗值：公式同第 24 層 docs/demos/floor-024/growth-data.js（expToNext、monsterExp 的 1.6 倍、Boss 20 倍）。
// 等級取第八幕（76–85 層）Lv.94–108 的前段上緣，略低於 boss.md 建議的 Lv.105–108。
// HP 仍用本層試玩調好的 1500，敵方攻擊力以此為準；改用第 24 層 hpMax 需整組放大敵方傷害，另案處理。
export const PLAYER_LEVEL = 104;
export const expToNext = (level) => Math.round(120 * level ** 1.85);
const killUnit = (level) => Math.round(expToNext(level) / 100) * 1.6;
/** 擊倒一隻怪的經驗；FOE_STATS.exp 只當相對權重（45 為一般怪）。 */
export const foeExp = (kind, level = PLAYER_LEVEL) => Math.round(killUnit(level) * (FOE_STATS[kind]?.exp ?? 45) / 45);
export const bossExp = (level = PLAYER_LEVEL) => Math.round(killUnit(level) * 20);
/** 從起始等級累積 total 點經驗後的等級與條內進度。 */
export function growthAt(total, start = PLAYER_LEVEL) {
  let level = start, exp = Math.max(0, Math.floor(total));
  while (exp >= expToNext(level)) { exp -= expToNext(level); level++; }
  return { level, exp, need: expToNext(level) };
}
export const COMBO = [{ mult: 1, dur: 0.4 }, { mult: 1.1, dur: 0.4 }, { mult: 1.7, dur: 0.6 }];
export const COMBO_WINDOW = 0.55;
export const SKILLS = {
  arc: { name: '水平迴旋', sp: 25, cd: 3, hits: [1.4, 1.4], dur: 0.7, reach: 3.8, all: true },
  leap: { name: '音速衝擊', sp: 35, cd: 6, hits: [3.2], dur: 0.55, reach: 3.6, dash: 7 },
};
// 翻滾：數值與速度曲線取自共用模組（每秒 60 步換算成秒），全程無敵；結束後約 0.35 秒才能再滾
export const DODGE = { cd: ROLL.cooldown / 60, dur: ROLL.steps / 60, dist: ROLL.length };
// 格擋：正面左右各 110 度，起防 0.35 秒內為彈開；出刀彈開另計，維持較窄的 75 度與 0.2 秒
export const GUARD = { arc: (110 * Math.PI) / 180, chip: 0.3, parry: 0.35, attackArc: (75 * Math.PI) / 180, attackParry: 0.2 };
export const STATUS = {
  bleed: { name: '出血', dur: 6, dps: 14, glyph: '血', text: '每秒損失少量 HP' },
  stun: { name: '暈眩', dur: 1, glyph: '暈', text: '短時間不能行動' },
  slow: { name: '緩速', dur: 4, mul: 0.5, glyph: '緩', text: '移動速度減半，仍可翻滾' },
  poison: { name: '中毒', dur: 4, dps: 12, glyph: '毒', text: '每秒損失少量 HP' },
  spore: { name: '孢子', dur: 3, mul: 0.6, glyph: '孢', text: '移動速度降為六成' },
};
// 換成共用 docs/shared/status 的寫法。每秒扣一次；0.999 秒讓最後一次趕在結束之前，總扣血量是 dps × dur
const KINDS = Object.fromEntries(Object.entries(STATUS).map(([id, s]) => [id, { name: s.name, glyph: s.glyph, text: s.text, seconds: s.dur, ...(s.dps && { every: 0.999, percent: s.dps / PLAYER.hp }), ...(s.mul && { pace: s.mul }), ...(id === 'stun' && { lock: true }) }]));

export const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

export class PlayerCombat {
  constructor() {
    const pc = this;
    // 異常狀態：計時、扣血與降速都在共用模組。持續傷害可以打倒主角，暈眩之後沒有免疫時間，和原本一樣
    this.fx = createStatus({ kinds: KINDS, grace: 0, spareLastPoint: false, vitals: { max: PLAYER.hp, get now() { return pc.hp; }, hurt(n) { pc.dot += n; pc.hurt(n); } } });
    this.reset();
  }
  /** 目前的異常 { 代號: 剩餘秒數（進位） } */
  get status() { return Object.fromEntries(this.fx.view().map((s) => [s.id, s.left])); }
  reset() {
    this.hp = PLAYER.hp; this.sp = PLAYER.sp; this.fx.clear(); this.dot = 0; this.t = 0;
    this.guardSince = -9; this.guarding = false; this.attackSince = -9; this.iframe = 0;
    this.combo = 0; this.comboT = 0; this.busy = 0; this.cd = { arc: 0, leap: 0, dodge: 0 }; this.dead = false;
  }
  // 推進時間；回傳本幀持續傷害
  tick(dt) {
    this.t += dt;
    if (this.dead) return 0;
    this.sp = Math.min(PLAYER.sp, this.sp + PLAYER.spRegen * dt);
    for (const k in this.cd) this.cd[k] = Math.max(0, this.cd[k] - dt);
    this.busy = Math.max(0, this.busy - dt); this.iframe = Math.max(0, this.iframe - dt);
    this.comboT = Math.max(0, this.comboT - dt);
    this.dot = 0; this.fx.step(dt);
    return this.dot;
  }
  hurt(d) { this.hp = Math.max(0, this.hp - d); if (this.hp <= 0) this.dead = true; }
  canAct() { return !this.dead && !this.fx.stunned && this.busy <= 0; }
  speedMul() { return this.fx.pace * (this.guarding ? 0.4 : 1); }
  attack() {
    if (!this.canAct()) return null;
    this.combo = this.comboT > 0 && this.combo < COMBO.length ? this.combo + 1 : 1;
    const c = COMBO[this.combo - 1];
    this.busy = c.dur; this.comboT = c.dur + COMBO_WINDOW; this.attackSince = this.t;
    if (this.combo === COMBO.length) this.comboT = 0;
    return { step: this.combo, hits: [c.mult], dur: c.dur, reach: PLAYER.reach };
  }
  skill(id) {
    const s = SKILLS[id];
    if (!s || !this.canAct() || this.cd[id] > 0 || this.sp < s.sp) return null;
    this.sp -= s.sp; this.cd[id] = s.cd; this.busy = s.dur; this.attackSince = this.t; this.combo = 0;
    return { id, ...s };
  }
  dodge() {
    if (this.dead || this.fx.stunned || this.cd.dodge > 0) return null;
    this.cd.dodge = DODGE.cd; this.iframe = DODGE.dur; this.busy = DODGE.dur; this.guarding = false;
    return DODGE;
  }
  guard(on) {
    if (on && !this.guarding) this.guardSince = this.t;
    this.guarding = on && !this.dead;
  }
  gainSp(n = PLAYER.spOnHit) { this.sp = Math.min(PLAYER.sp, this.sp + n); }
  // 受擊判定。facingDiff：玩家朝向與來源方向夾角
  incoming({ dmg, status = null, facingDiff = 0, parryable = true, guardable = true }) {
    if (this.dead) return { dmg: 0, ignored: true };
    if (this.iframe > 0) return { dmg: 0, dodged: true };
    const guardOk = guardable && facingDiff <= GUARD.arc && this.guarding;
    const parryByGuard = guardOk && this.t - this.guardSince <= GUARD.parry;
    const parryByAttack = parryable && facingDiff <= GUARD.attackArc && this.t - this.attackSince <= GUARD.attackParry;
    if (parryable && (parryByGuard || parryByAttack)) return { dmg: 0, parried: true };
    if (guardOk) { const d = Math.round(dmg * GUARD.chip); this.hurt(d); return { dmg: d, guarded: true }; }
    this.hurt(dmg);
    if (status) this.fx.apply(status);
    return { dmg, status };
  }
}

// 早按一點的出招：前一招或閃避冷卻剩不到 EARLY 秒時先記住最後一次，能動就出；其餘情況回傳要告訴玩家的原因。
export const EARLY = 0.3;
export class EarlyTap {
  constructor(pc) { this.pc = pc; this.drop(); }
  drop() { this.act = this.run = null; }
  left(act) { return act === 'dodge' ? this.pc.cd.dodge : this.pc.busy; }
  // 被拒絕的按鍵。run：之後要補做的動作
  press(act, run) {
    this.drop();
    if (this.pc.dead) return '';
    if (this.pc.fx.stunned) return '暈眩中，無法行動';
    if (this.left(act) <= EARLY) { this.act = act; this.run = run; return ''; }
    return act === 'dodge' ? '閃避冷卻中' : ''; // 揮劍途中看得到動作，不另外提示
  }
  tick() {
    if (!this.act) return;
    if (this.pc.dead || this.pc.fx.stunned) return this.drop();
    if (this.left(this.act) > 0) return;
    const run = this.run; this.drop(); run();
  }
}

// 體力：普通攻擊約十下倒（test_floor_085_elite.mjs 打一場比對）；經驗與掉落跟著打的時間走。
// 魔物（依 floors/floor-085/ecology.md）。每種一個特色：樹人掃中會緩速、蕈菇的孢子、毒蟹的毒、鮮蟹只舉鉗格擋
export const FOE_STATS = {
  treefolk: { name: '樹人', hp: 480, atk: 170, tele: 1.15, reach: 3.4, aggro: 11, chase: 2.4, cd: 2.8, stagger: false, status: ['slow'], exp: 74 },
  mushroom: { name: '狂熱蕈菇', hp: 480, atk: 55, tele: 0.8, reach: 3.6, aggro: 9, chase: 3.4, cd: 3.2, stagger: true, aoe: true, status: ['poison', 'spore'], exp: 76 },
  crab: { name: '毒蟹', hp: 490, atk: 95, tele: 0.7, reach: 3.1, aggro: 8, chase: 3.0, cd: 2.2, stagger: true, block: true, status: ['poison'], exp: 74 },
  // R28 鮮蟹（湖畔，README／ecology.md）：沿用毒蟹模型，鉗擊無毒，略弱、較快
  freshcrab: { name: '鮮蟹', hp: 480, atk: 80, tele: 0.75, reach: 3.0, aggro: 7, chase: 3.1, cd: 2.4, stagger: true, block: true, exp: 74 },
};
// 受擊範圍（身體半徑）與頭頂高度；蟹的新模型高 2.23 公尺、雙鉗外張
export const FOE_BODY = {
  treefolk: { r: 1.1, top: 4.8 },
  mushroom: { r: 0.9, top: 2.4 },
  crab: { r: 1.25, top: 2.8 },
  freshcrab: { r: 1.25, top: 2.8 },
};

// 魔物受到的傷害倍率。rel：魔物朝向與「魔物→攻擊者」方向的夾角（0 = 正面）
export function foeDamageMul(kind, rel, attacking = false) {
  if (kind !== 'crab' && kind !== 'freshcrab') return 1;
  if (rel < Math.PI / 3) return attacking ? 1 : 0.15; // 正面螯擋
  return 1.5; // 側面、背後
}

export function dealDamage(base, mult, jitter = 0) { return Math.max(1, Math.round(base * mult * (1 + jitter))); }

// ── Boss：三頭漩渦 ──
export const TRIHEAD = {
  hpMax: 5400, bars: 9, headFrac: 0.03, slashMul: 1.2,
  regrow: { L: 18, M: 22, R: 26 }, tele: { L: 1.0, M: 1.4, R: 1.1 },
  status: { L: 'bleed', M: 'stun', R: 'slow' }, dmg: { L: 140, M: 180, R: 150 },
  name: { L: '左頭', M: '中頭', R: '右頭' },
  tiers: [
    { order: ['L', 'M', 'R'], gap: 2, waveEvery: 0 },
    { order: ['R', 'L', 'M'], gap: 1.6, waveEvery: 2 },
    { order: ['M', 'R', 'L'], gap: 1.3, waveEvery: 1 },
  ],
  waveCharge: 3, waveDmg: 700, expose: 1.6, parryDroop: 1, opening: 1.5,
};

export class Trihead {
  constructor(cfg = TRIHEAD) { this.cfg = cfg; this.reset(); }
  reset() {
    const c = this.cfg, hm = c.hpMax * c.headFrac;
    this.hp = c.hpMax; this.headMax = hm;
    this.heads = {}; for (const k of ['L', 'M', 'R']) this.heads[k] = { hp: hm, broken: false, t: 0, warned: false };
    this.exposed = { L: 0, M: 0, R: 0 };
    this.act = null; this.gap = c.opening; this.seq = []; this.roundOpen = false; this.rounds = 0;
    this.dead = false; this.engaged = false;
  }
  get barSize() { return this.cfg.hpMax / this.cfg.bars; }
  barsLeft() { return Math.ceil(this.hp / this.barSize - 1e-9); }
  tier() { const b = this.barsLeft(); return b >= 7 ? 0 : b >= 4 ? 1 : 2; }
  get sealed() { return this.heads.R.broken; }
  update(dt, target = () => null) {
    const ev = [];
    if (this.dead || !this.engaged) return ev;
    const c = this.cfg, T = c.tiers[this.tier()];
    for (const k of ['L', 'M', 'R']) {
      const h = this.heads[k];
      this.exposed[k] = Math.max(0, this.exposed[k] - dt);
      if (!h.broken) continue;
      h.t -= dt;
      if (h.t <= 3 && !h.warned) { h.warned = true; ev.push({ type: 'regrowWarn', head: k }); }
      if (h.t <= 0) { h.broken = false; h.hp = this.headMax; if (k === 'R') this.rounds = 0; ev.push({ type: 'regrow', head: k }); }
    }
    if (this.act) {
      this.act.t -= dt;
      if (this.act.t > 0) return ev;
      const a = this.act; this.act = null; this.gap = T.gap;
      if (a.type === 'bite') { this.exposed[a.head] = c.expose; ev.push({ type: 'impact', head: a.head, target: a.target }); }
      else ev.push({ type: 'wave' });
      return ev;
    }
    this.gap -= dt;
    if (this.gap > 0) return ev;
    if (!this.seq.length) {
      if (this.roundOpen) {
        this.roundOpen = false; this.rounds++;
        if (T.waveEvery && !this.heads.R.broken && this.rounds >= T.waveEvery) {
          this.rounds = 0; this.act = { type: 'wave', t: c.waveCharge }; ev.push({ type: 'waveCharge' });
          return ev;
        }
      }
      this.seq = T.order.filter((k) => !this.heads[k].broken);
      if (!this.seq.length) { this.gap = 1; return ev; }
      this.roundOpen = true;
    }
    const head = this.seq.shift();
    this.act = { type: 'bite', head, t: c.tele[head], tele: c.tele[head], target: target() };
    ev.push({ type: 'telegraph', head, target: this.act.target, tele: c.tele[head] });
    return ev;
  }
  // 彈開：該頭低垂（延長破綻）
  parry(head) { this.exposed[head] = this.cfg.expose + this.cfg.parryDroop; }
  // part：'body' 或 'L'/'M'/'R'；同一筆傷害同時扣部位耐久與本體
  damage(amount, part = 'body', kind = 'slash') {
    if (this.dead) return { dealt: 0 };
    const tier0 = this.tier();
    const amt = Math.round(amount * (kind === 'slash' ? this.cfg.slashMul : 1));
    this.hp = Math.max(0, this.hp - amt);
    const res = { dealt: amt, part };
    const h = this.heads[part];
    if (h && !h.broken) {
      h.hp -= amt;
      if (h.hp <= 0) {
        h.hp = 0; h.broken = true; h.t = this.cfg.regrow[part]; h.warned = false; res.broke = part;
        this.exposed[part] = 0;
        this.seq = this.seq.filter((k) => k !== part);
        if (this.act?.type === 'bite' && this.act.head === part) { this.act = null; this.gap = this.cfg.tiers[this.tier()].gap; res.cancel = part; }
        if (part === 'R') {
          this.rounds = 0;
          if (this.act?.type === 'wave') { this.act = null; this.gap = this.cfg.tiers[this.tier()].gap; res.waveCancelled = true; }
        }
      }
    } else res.part = 'body';
    if (this.hp <= 0) { this.dead = true; this.act = null; this.seq = []; res.death = true; }
    else if (this.tier() !== tier0) res.tier = this.tier();
    return res;
  }
}
