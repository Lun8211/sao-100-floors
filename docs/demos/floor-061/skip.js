// skip.js — 影片和石灯教学：放了 5 秒以后才能跳过，右下角一直倒数
//   用法：const SK = buildSkip({ lang, touch })；每一格 SK.step(已经放了几秒，没在放给 -1)；按空白键、点画面的时候 if (SK.ok()) 才真的跳
//   样子：一个金色小圆圈，圈跟着时间少掉、里面写 5 4 3 2 1，旁边「秒跳過」＝「5 秒跳過」（层主定的字）；到了换成「按空白鍵跳過」。太早按：圆圈闪一下、抖一下
export const WAIT = 5;

export function buildSkip({ lang = 'zh', touch = false } = {}) {
  const T = (a, b) => (lang === 'en' ? b : a), D = document, el = D.createElement('div'), css = D.createElement('style'), C = 2 * Math.PI * 15.5; let t = -1, hit = 0, n0 = -1, on = false;
  css.textContent = `#skipHint { position: fixed; right: max(1.6rem, env(safe-area-inset-right)); bottom: 0; height: 9vh; min-height: 3.2rem; z-index: 6; display: flex; align-items: center; gap: .6em; pointer-events: none; font: 600 clamp(1.1rem, 2.5vh, 1.65rem) var(--zh, serif); letter-spacing: .14em; color: #F6F1E2; text-shadow: 0 1px 6px rgba(0, 0, 0, .8); opacity: 0; transition: opacity .45s; } #skipHint.on { opacity: .86; }
#skipHint i { position: relative; flex: none; width: 2.15em; height: 2.15em; font-style: normal; } #skipHint svg { position: absolute; inset: 0; width: 100%; height: 100%; transform: rotate(-90deg); filter: drop-shadow(0 0 4px rgba(0, 0, 0, .7)); } #skipHint circle { fill: rgba(8, 14, 32, .55); stroke: rgba(246, 241, 226, .22); stroke-width: 2.4; } #skipHint circle + circle { fill: none; stroke: #E9C77B; stroke-linecap: round; }
#skipHint b { position: absolute; inset: 0; display: grid; place-items: center; font: 700 1.15em/1 Georgia, 'Times New Roman', serif; letter-spacing: 0; font-variant-numeric: lining-nums; } #skipHint.go i { display: none; } #skipHint.no i { animation: skipNo .34s; } @keyframes skipNo { 0%, 100% { transform: none; } 25% { transform: translateX(-.28em) scale(1.12); } 60% { transform: translateX(.22em) scale(1.08); } }`;
  D.head.appendChild(css); el.id = 'skipHint'; el.setAttribute('aria-hidden', 'true'); el.innerHTML = '<i><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.5"/><circle cx="18" cy="18" r="15.5"/></svg><b></b></i><span></span>'; D.body.appendChild(el);
  const num = el.querySelector('b'), txt = el.querySelector('span'), arc = el.querySelectorAll('circle')[1], wait = () => (globalThis.__skip0 ? 0 : WAIT), left = () => Math.max(0, wait() - t); arc.style.strokeDasharray = C.toFixed(2);   // __skip0：检查程式用的，不用每次等五秒
  return {
    el, get left() { return t < 0 ? 0 : left(); },
    step(sec, dt = 0.016) {
      t = sec; if (on !== t >= 0) { on = t >= 0; el.classList.toggle('on', on); n0 = -1; } if (!on) return; const l = left(), n = Math.ceil(l); if (hit > 0) { hit -= dt; if (hit <= 0) el.classList.remove('no'); }
      if (n !== n0) { n0 = n; el.classList.toggle('go', n === 0); if (n) num.textContent = n; txt.textContent = n ? T('秒跳過', 's to skip') : T(touch ? '點一下跳過' : '按空白鍵跳過', touch ? 'Tap to skip' : 'Press Space to skip'); }
      if (n) arc.style.strokeDashoffset = (C * (1 - l / WAIT)).toFixed(2);
    },
    // 有人按了跳过：可以跳吗？还不行就让圆圈抖一下
    ok() { if (t < 0) return false; if (left() <= 0) return true; hit = 0.36; el.classList.remove('no'); void el.offsetWidth; el.classList.add('no'); return false; },
  };
}
