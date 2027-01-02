// 守層首領的進場特寫：接戰那一刻停住戰鬥，鏡頭先看中間的頭，往下帶到三個頭一起吼叫；
// 吼完三個頭低下來看著鏡頭，這時才叫出名號。動作只用現有的吼叫與待機。
// 第一次播 2.4 秒；被打倒後再挑戰只播 0.6 秒；走出圓廳再進來不重播。點一下跳過，那一下不會變成攻擊。
// 時間、何時播、跳過與鏡頭算法是共用模組 docs/shared/burst/entrance.js；這裡只放本層的資料與接法。
import { createEntrance, listenForSkip } from '../../shared/burst/entrance.js';
import { prefersReducedMotion } from '../../shared/burst/burst-cinema.js';

// 吼叫從第幾秒開始、放多快，播到幾成時換回待機，換的時候用幾秒。短版從快吼完開始
const ROAR = { at: 0.1, speed: 1.5, end: 0.46, fade: 0.42 }, LATE = { at: 1.7, speed: 1, end: 0.08, fade: 0.35 };
// 待機從這一秒接起，接著的一秒多三個頭都側向鏡頭，看得到眼睛與下顎
const LOW = 3.3;
// 走出 AWAY 公尺外（被傳走）就不播了，同 fight.js 的離場距離
const STEP = 1 / 60, BOSS = 'trihead', AWAY = 62;
export const ENTRANCES = {
  trihead: { name: '三頭漩渦', reading: '守層首領', color: '#58c8ff', length: 144, wide: 2.5, from: 0.56, view: [
    [0, [-2, 7, 12.4], [-0.4, 13.6, 2]],
    [0.1, [-2, 6.9, 12.3], [-0.4, 13.4, 2]],
    [0.36, [-1.4, 4.8, 13.6], [0, 8.4, 2]],
    [0.46, [-1.4, 5, 13.6], [0, 8.4, 2]],
    [0.74, [-1.6, 9, 13.7], [0, 10.2, 2]],
    [1, [-1.6, 9, 13.3], [0, 10.2, 2]]] },
};

/** top(x, y) 是該點地面（含擋住鏡頭的岩壁）的高度；win 收按鍵與點擊，測試時可以不給 */
export function createBossEntrance({ fight, boss, state, top, win = null, calm = prefersReducedMotion() }) {
  const shot = createEntrance({ table: ENTRANCES, calm });
  let owed = 0, aim = 0, roar = null;
  if (win) listenForSkip(shot, { win });
  // 特寫期間與跳過的那一下不出招；放開格擋照常
  for (const k of ['attack', 'skill', 'dodge']) { const run = fight[k].bind(fight); fight[k] = (...v) => (shot.deaf ? false : run(...v)); }
  { const run = fight.guard.bind(fight); fight.guard = (on) => { if (!on || !shot.deaf) run(on); }; }
  return fight.entrance = {
    get entering() { return shot.entering; },
    view: () => shot.view(),
    /** 接戰。回傳是否播特寫；播的話主角面向首領、鏡頭在他背後，手上的動作取消 */
    begin() {
      if (!shot.begin(BOSS)) return false;
      owed = 0; aim = Math.atan2(boss.x - state.x, boss.y - state.y);
      roar = shot.view().brief ? LATE : ROAR;
      if (boss.cur) Object.assign(boss.cur, { time: roar.at, timeScale: roar.speed });
      return true;
    },
    /** 主角被打倒：下一次播短的 */
    lost: () => shot.lost(BOSS),
    skip: () => shot.skip(),
    /** 當作已看過，不播（測試用） */
    known() { shot.begin(BOSS); shot.clear(); },
    /** 每幀；結束時交還戰鬥 */
    update(dt) {
      if (shot.entering && Math.hypot(boss.x - state.x, boss.y - state.y) > AWAY) { shot.clear(); shot.lost(BOSS); }
      if (shot.entering) state.yaw = state.camYaw = aim;
      for (owed = Math.min(owed + dt, 0.1); owed >= STEP - 1e-9;) { owed -= STEP; if (shot.step()) { owed = 0; fight.opening(); } }
      // 吼完，三個頭低下來
      if (roar && shot.view()?.share >= roar.end) { const low = boss.play?.('Idle', roar.fade); if (low) low.time = LOW; roar = null; }
    },
    aim(camera) {
      const g = boss.g.position, { eye, look } = shot.camera({ x: g.x, z: g.z, ground: g.y, yaw: boss.g.rotation.y }, camera.aspect);
      camera.position.set(eye.x, Math.max(eye.y, top(eye.x, -eye.z) + 0.6), eye.z);
      camera.lookAt(look.x, look.y, look.z);
    },
  };
}
