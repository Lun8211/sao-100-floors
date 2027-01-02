import { FLOOR, entryOf, needsLogin, readPrefs } from './passage.js';

const attempt = (fn) => {
  try {
    return fn();
  } catch {
    return null;
  }
};
// 瀏覽器封鎖儲存時，連取用 localStorage 都會丟例外。
export const store = attempt(() => localStorage);
export const prefs = readPrefs(store, matchMedia('(prefers-reduced-motion: reduce)').matches);
const entry = entryOf(location),
  known = attempt(() => store.getItem('sao_player_id')) || '';
export const arrival = { formal: entry.formal, pending: needsLogin(entry, prefs, known), playerId: known, done: null };

// 正式進場直接以角色站在轉移門前。就緒以前由載入畫面蓋住，不露出觀測鏡頭。
document.body.classList.toggle('landing', arrival.formal);

async function login() {
  // 登入期間底下的介面不收焦點和按鍵，場景照常在背景搭建。
  const page = [...document.body.children].filter((el) => !el.inert);
  for (const el of page) el.inert = true;
  try {
    const { launchLinkStartLogin } = await import('../../shared/link-start-login.js');
    const { playerId } = await launchLinkStartLogin({
      floorNumber: FLOOR,
      floorTitle: '星芒花海與孤塔',
      floorSubtitle: 'FLOOR 043 // STARBLOOM FIELDS AND THE LONE TOWER',
      allowCustomId: true,
      muted: true,
    });
    arrival.playerId = playerId;
  } catch (e) {
    // 登入模組打不開也要能看地圖。
    console.error('[floor-043] login', e);
    arrival.fault = true;
  } finally {
    for (const el of page) el.inert = false;
    arrival.pending = false;
    document.querySelector('canvas').focus({ preventScroll: true });
  }
}
arrival.done = arrival.pending ? login() : Promise.resolve();
