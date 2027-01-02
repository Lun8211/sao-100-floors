// 主角大招（L 鍵劍技）的特寫：停住戰鬥、鏡頭靠近臉、喊出招式名，結束後才出招，命中時閃光。
// 這招六秒就能再放，所以每場戰鬥每位主角只播一次；同一場再放就直接出招，不停住戰鬥也不動鏡頭，
// 只有主角旁原本就有的招式名小字（fight.js 的 pop）。不在戰鬥中時只有該主角第一次會播。
// 時間與畫面層是共用模組 docs/shared/burst；這裡只放本層的觸發條件、鏡頭與數字。
import { createCinema, prefersReducedMotion } from '../../shared/burst/burst-cinema.js';
import { createBurstOverlay } from '../../shared/burst/burst-overlay.js';
import { notes } from '../floor-024/skill-notes.js';
import { SKILLS } from './combat.js';

const KIND = 'leap', STEP = 1 / 60;
// 特寫 1.2 秒，同第 24 層；沒有敵人纏鬥滿 4 秒算這場戰鬥結束（單位：1/60 秒）
export const LENGTH = 72, PEACE = 240;
const BUSY = new Set(['chase', 'windup', 'recover', 'hit']);
// 光色同第 24 層 strike-fx.js 的 looks；最後一擊的閃光短而淡，同第 24 層的 softFinal
const COLOR = { kirito: '#5ab8ff', asuna: '#ffc8da', yuuki: '#b48cff' };
// 下巴離地的高度（公尺），量自各角色模型，同第 24 層 kirito.js、asuna.js 的 chin 與 yuuki.js 的 clearFace
const CHIN = { kirito: 1.45, asuna: 1.399, yuuki: 1.285 };
const FINAL = { length: LENGTH, final: 6, finalPeak: 0.35 };
// 鏡頭相對主角正面的角度，依序找沒有牆、也沒有魔物擋住的位置
export const TURNS = [0.6, -0.6, 1.1, -1.1, 0.2, 1.7, -1.7];

/** free(角度) 回傳該角度是否看得到臉；都不行時用第一個 */
export const pickTurn = (free) => TURNS.find(free) ?? TURNS[0];

/** 特寫與閃光的畫面層，疊在畫布上、介面下，和第 24 層相同；特寫期間收起介面 */
function createFloorOverlay(canvas) {
  const overlay = createBurstOverlay({ zIndex: 0, foot: true, hide: 'body>:not(#stage)' });
  canvas?.after(overlay.root);
  return overlay;
}

/** chief 是守層首領的進場特寫（entrance.js），和大招用同一個畫面層，兩者不會同時播 */
export function createHeroBurst({ fight, hero, foes, boss, state, collider, heightAt, canvas = null, chief = null, overlay = createFloorOverlay(canvas), calm = prefersReducedMotion() }) {
  const reading = (s) => { const [r] = notes[s.move] ?? []; return r && r !== '—' ? r : ''; };
  const cinema = createCinema({ calm, reading, ...FINAL }), ever = new Set(), seen = new Set();
  const own = { skill: fight.skill.bind(fight), swing: fight.resolveSwing.bind(fight) };
  let owed = 0, peace = PEACE, turn = 0, casting = false, who = null, first = false;
  const far = (share) => 1.5 - 0.35 * Math.min(1, share);
  const at = (a, d) => [state.x + Math.sin(state.yaw + a) * d, state.y + Math.cos(state.yaw + a) * d];
  function free(a) {
    for (const d of [0.7, 1.2, 1.9]) {
      const [x, y] = at(a, d);
      if (collider.blocked(x, y, 0.15)) return false;
      for (const f of foes.list) if (f.st !== 'dead' && f.g.visible && Math.hypot(f.x - x, f.y - y) < 1.3) return false;
      if (boss.g.visible && !boss.dead && Math.hypot(boss.x - x, boss.y - y) < 5) return false;
    }
    return true;
  }
  const fighting = () => (fight.tri.engaged && !fight.tri.dead) || foes.list.some((f) => BUSY.has(f.st));
  fight.skill = (id) => {
    if (cinema.cutting) return false;
    const pc = fight.pc;
    if (id !== KIND || !pc.canAct() || pc.cd[KIND] > 0 || pc.sp < SKILLS[KIND].sp) return own.skill(id);
    if ((peace < PEACE || fighting() ? seen : ever).has(hero.id)) return own.skill(id);
    const a = fight.softLock(); if (a !== null) state.yaw = a;
    turn = pickTurn(free); owed = 0; fight.early.drop();
    cinema.start({ name: hero.skillName(KIND), move: hero.skillMove(KIND) }, COLOR[hero.id]);
    who = hero.id; first = !ever.has(who); ever.add(who); seen.add(who); peace = 0;
    return true;
  };
  // 特寫期間不接受其他動作；放開格擋照常
  for (const k of ['attack', 'dodge']) { const run = fight[k].bind(fight); fight[k] = (...v) => (cinema.cutting ? false : run(...v)); }
  { const run = fight.guard.bind(fight); fight.guard = (on) => { if (!on || !cinema.cutting) run(on); }; }
  // 特寫中不換主角（鍵盤、按鈕、觸控、選單都經過這裡），結束後再按就能換
  for (const k of ['select', 'cycle']) { const run = hero[k]?.bind(hero); if (run) hero[k] = (...v) => (cinema.cutting ? Promise.resolve(hero.current) : run(...v)); }
  // 特寫前就按了換人、特寫中模型才載入完成：收掉特寫，不出招也不花 SP
  function left() { cinema.clear(); seen.delete(who); if (first) ever.delete(who); }
  // 大招命中時閃光（這招只有一擊，就是最後一擊）；hp 或 Boss 有變才算命中
  fight.resolveSwing = (...v) => {
    const mine = casting && fight.swing?.kind === KIND, sp = fight.pc.sp;
    own.swing(...v);
    if (mine && fight.pc.sp > sp) cinema.hit(true);
  };
  return {
    get cutting() { return cinema.cutting; },
    view: () => cinema.view(),
    /** 每幀；paused 時（開著視窗）停住 */
    update(dt, paused = false) {
      if (cinema.cutting && hero.id !== who) left();
      if (!paused) for (owed = Math.min(owed + dt, 0.1); owed >= STEP - 1e-9; owed -= STEP) {
        if (fighting()) peace = 0; else if (!cinema.cutting && ++peace === PEACE) seen.clear();
        if (cinema.step()) { casting = own.skill(KIND); if (!casting) cinema.end(); }
      }
      if (casting && fight.swing?.kind !== KIND) { casting = false; cinema.end(); }
    },
    /** 每幀畫面；paused 時收起 */
    draw(paused = false) { overlay.render(paused ? null : chief?.view() ?? cinema.view()); },
    /** 特寫鏡頭：站在主角正面偏一側，慢慢靠近；看的點比臉略低，臉在畫面中央偏上、招式名在下。feet 是腳底高度 */
    aim(camera, feet) {
      const chin = feet + CHIN[hero.id], [x, y] = at(turn, far(cinema.view()?.share ?? 0));
      camera.position.set(x, Math.max(chin + 0.05, heightAt(x, y) + 0.3), -y);
      camera.lookAt(state.x, chin - 0.12, -state.y);
    },
  };
}
