// iPhone 的轉向、點兩下放大與聲音。做法都在共用模組 docs/shared/phone，這裡只接到本層的配樂與音效。
import { watchOrientation } from '../../shared/phone/orient.js';
import { stopZoom } from '../../shared/phone/zoom.js';
import { unlockOnTap, playWhenSilent, pauseInBackground } from '../../shared/phone/sound.js';

/** 在登入畫面之前就啟動，載入中轉手機也跟得上 */
export function startPhone() { stopZoom(); watchOrientation(); }

/** 點擊時啟用聲音，靜音鍵打開仍有聲音，切到背景暫停 */
export function startSound(...players) {
  const all = (name) => () => { for (const p of players) p[name]?.(); };
  playWhenSilent(); unlockOnTap(all('unlock'));
  pauseInBackground({ pause: all('pause'), resume: all('resume'), close: all('close') });
}
