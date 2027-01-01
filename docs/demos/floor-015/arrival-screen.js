// ai_assisted: true · human_reviewed: true
// A separate module so the cover can paint while Three and the engine load.
const hall = location.pathname.endsWith('/boss.html');
const param = new URLSearchParams(location.search).get('lang');
let english = param === 'en';
if (!param) {
  try { english = localStorage.getItem('sao_f015_lang') === 'en'; } catch {}
}
const t = (zh, en) => english ? en : zh;
const labels = {
  start: t('準備場景', 'Preparing the scene'),
  hero: t('冒險者與武器', 'Adventurers and weapons'),
  crab: t('克萊斯與石像守衛', 'Crassus and the stone wardens'),
  town: t('布萊恩港街區', 'Streets of Brinehold'),
  gorge: t('峽谷岩壁與懸索', 'Cliffs and cable crossings'),
  flora: t('林木與草地', 'Woodland and grass'),
  sky: t('天空與地表材質', 'Sky and ground textures'),
  light: t('光影與水面', 'Light and reflections'),
  disc: t('外圈地形與聚落', 'Outer terrain and settlements'),
  harbour: t('抵達區域', 'Arrival area'),
  people: t('城鎮居民與牲畜', 'Townsfolk and livestock'),
  frame: t('繪製場景', 'Drawing the scene'),
  ready: t('準備就緒', 'Ready')
};

const cover = document.createElement('dialog');
cover.id = 'arrival-screen';
cover.setAttribute('aria-labelledby', 'arrival-name');
cover.lang = english ? 'en' : 'zh-Hant';
cover.innerHTML = `
  <div class="arrival-sky" aria-hidden="true"></div>
  <div class="arrival-inscription">
    <div class="arrival-floor">FLOOR &nbsp; 015</div>
    <h1 id="arrival-name" tabindex="-1" autofocus>${hall ? t('沉潮海閘廳','The Drowned Sluice') : t('潮汐鹽峽與懸索渡口','Tidal Salt-Fjord & Cable Crossings')}</h1>
    <div class="arrival-rule" aria-hidden="true"><i></i></div>
  </div>
  <div class="arrival-foot">
    <div class="arrival-status"><span role="status"></span><output aria-hidden="true">0%</output></div>
    <progress value="0" max="100" aria-label="${t('場景載入進度','Scene loading progress')}"></progress>
    <div class="arrival-controls">
      <a href="${hall ? './index.html' : '../../'}">${hall ? t('返回第 15 層','Return to Floor 15') : t('返回觀測塔','Return to the tower')}</a>
      <button type="button" hidden data-retry>${t('重新載入','Reload')}</button>
      <button type="button" hidden data-limited>${t('使用備用場景','Use fallback scene')}</button>
    </div>
  </div>`;
document.body.append(cover);
const status = cover.querySelector('[role=status]');
const bar = cover.querySelector('progress');
const value = cover.querySelector('output');
const retry = cover.querySelector('[data-retry]');
const limited = cover.querySelector('[data-limited]');
const buttons = document.querySelectorAll('#btn-enter-world, #btn-enter-orbit, #btn-start');
for (const b of buttons) b.disabled = true;
cover.addEventListener('cancel', event => event.preventDefault());
cover.addEventListener('keydown', event => event.stopPropagation());
cover.showModal();
cover.querySelector('h1').focus({ preventScroll: true });
retry.onclick = () => location.reload();
// Slow networks get an escape route, never a fabricated ready state.
const slow = setTimeout(() => { retry.hidden = false; }, 45000);
let failed = false;
export function report(percent, phase) {
  if (failed) return;
  bar.value = Math.max(bar.value, Math.floor(percent));
  value.value = bar.value + '%';
  const next = phase==='ready' ? labels.ready : t('載入中　','Loading · ') + labels[phase];
  if (status.textContent !== next) status.textContent = next;
}
report(0,'start');

function reveal() {
  clearTimeout(slow);
  if (!cover.open || failed) return;
  for (const b of buttons) b.disabled = false;
  cover.close();
  cover.remove();
  const main = document.querySelector('#btn-enter-world, #btn-start');
  if (!document.querySelector('dialog[open]')) main?.focus({ preventScroll:true });
}
limited.onclick = reveal;
export function showFailure(error) {
  clearTimeout(slow);
  failed = true;
  console.warn('[Floor015] Entry unavailable', error);
  status.textContent = t('場景載入失敗，請重新載入。', 'Scene unavailable. Please reload.');
  retry.hidden = false;
  retry.focus();
}
export async function openWhenReady(engine) {
  try {
    const result = await engine.entryReady;
    if (!result || engine._disposed || !cover.open) return;
    if (result.limited) {
      clearTimeout(slow);
      status.textContent = t('部分場景無法載入。可重試或使用備用場景。','Some scenery is unavailable. Retry or use the fallback scene.');
      retry.hidden = limited.hidden = false;
      retry.focus();
      return;
    }
    report(100,'ready');
    requestAnimationFrame(reveal);
  } catch (err) { showFailure(err); }
}
