// LINK START 登入：開網頁第一個看到的畫面，播完才是標題畫面（層主 2026-12-24）。
// 用全塔共用的過場（接入索引 S01：docs/shared/link-start-login.js），只引用、不複製。
// 城在背後同時載入，玩家輸入名字的時間就是載入的時間。過場載不到（斷線、檔案不見）就直接露出標題，不擋玩家。
import { pickLang } from './i18n.mjs';
import { loadPrefs } from './settings.mjs';
import { context, playWhenSilent, unlockOnTap } from '../audio/context.mjs';
import { createLoginSound } from '../audio/login-sound.mjs';

const NAME = { 'zh-Hant': '未曉櫻庭與守誓騎士城', en: 'Undawned Sakura Court & Oathkeep' },
  root = document.documentElement,
  sleep = ms => new Promise(r => setTimeout(r, ms));

// 過場自己的聲音不吃遊戲的音量，照接入索引關掉，由我們配：畫面走到哪一步，就放哪一聲
const WHITE = 300, // 「歡迎」出現之後幾毫秒，整片都白了
  STEPS = [
    ['.sao-ls-login-status.ok', s => s.press()],
    ['.sao-ls-sense-row.locked', (s, e) => s.sense(+e.dataset.idx)],
    ['.sao-ls-banner.show', s => s.dive()],
    ['.sao-ls-welcome.show', s => s.welcome()],
  ];
function listen(overlay, sound, arrived) {
  const heard = new Set(),
    ears = new MutationObserver(list => {
      for (const { target: e } of list) {
        const step = !heard.has(e) && STEPS.find(([q]) => e.matches(q));
        if (!step) continue;
        heard.add(e);
        step[1](sound, e);
        if (step === STEPS.at(-1)) arrived();
      }
    });
  ears.observe(overlay, { subtree: true, attributes: true, attributeFilter: ['class'] });
  return ears;
}

// 要不要播，由 index.html 開頭那一小段決定（class="linking"）。回傳的物件：
//   on：還在播；covered：白畫面完全蓋住，不用畫遊戲；shown：過場已經出現在畫面上；done：播完或略過
//   room()：背後搭城時，一格可以佔住主程式幾毫秒。畫面在動就只給一點點；最後那片白，字不會動，可以多給
export function startLogin() {
  const login = {
    on: root.classList.contains('linking'),
    covered: false, still: false, shown: Promise.resolve(), done: Promise.resolve(),
    room: beat => (document.hidden ? Infinity : login.still ? 90 : login.on ? Math.max(12, beat * 0.7) : 40),
  };
  if (!login.on) return login;
  const finish = () => {
    login.on = login.covered = login.still = false;
    root.classList.remove('linking');
  };
  const start = import('../../../shared/link-start-login.js').then(m => {
    const prefs = loadPrefs(),
      sound = createLoginSound(prefs),
      done = m.launchLinkStartLogin({
        floorNumber: 93,
        floorTitle: NAME[pickLang(location.search, prefs.lang)],
        allowCustomId: true, // 會帶出上次的名字（sao_player_id，跨樓層通用）
        muted: true,
      }),
      overlay = [...document.querySelectorAll('.sao-ls-overlay')].at(-1),
      ears = overlay && listen(overlay, sound, () => setTimeout(() => (login.still = login.on), WHITE));
    // 手機只准在手指放開的當下打開聲音。登入那一下就先開好，過場和標題畫面才有聲音
    playWhenSilent();
    const quiet = unlockOnTap(() =>
      context()
        .resume?.()
        ?.catch?.(() => {}),
    );
    const skip = e => {
      if (e.code !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation(); // 不擋的話，同一下 Esc 會接著打開系統選單
      overlay?.querySelector('.sao-ls-skip')?.click();
    };
    addEventListener('keydown', skip, true);
    const cover = setTimeout(() => (login.covered = login.on), 480);
    done.then(r => r?.skipped && sound.hush());
    login.done = done.finally(() => {
      clearTimeout(cover);
      removeEventListener('keydown', skip, true);
      ears?.disconnect();
      quiet();
      finish();
    });
  });
  // 先讓過場淡入，再開始吃重的載入，開頭才不會卡
  login.shown = Promise.race([start.then(() => sleep(460)), sleep(4000)]).catch(() => {});
  start.catch(e => {
    console.warn('[floor-093] LINK START 過場沒有載到，直接顯示標題', e);
    finish();
  });
  login.done = start.then(
    () => login.done,
    () => {},
  );
  return login;
}
