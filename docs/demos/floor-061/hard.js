// hard.js — 難度：普通／困難（2026-12-27；伤害试过两倍，太难；快速模拟比过 1／1.15／1.3／1.5 倍）
//   困難：王从头到尾只放星空那几招（king.js 的 HARD）；换阶段提早 25%（剩 85%、50% 血；普通是 60%、25%，fight.js 的 RULE.STH），两招之间的停顿短 25%、跌倒趴着的时间减半（king.js 的 HGAP、HSTUN）；
//   打人更痛：普通的 1.3 倍（fight.js 的 RULE.HMUL，1＝一样）；王的血、人的血、回復結晶跟普通一样
//   选了记在浏览器里（f61hard），下一场开打才算数；大殿里、结算窗里各放一份开关，按哪一份另一份跟着变
const KEY = 'f61hard', subs = new Set(); let mem = null;
export const isHard = () => { if (mem === null) { try { mem = localStorage.getItem(KEY) === '1'; } catch { mem = false; } } return mem; };
export function setHard(v) { mem = !!v; try { localStorage.setItem(KEY, mem ? '1' : '0'); } catch { } for (const f of [...subs]) f(mem); }

export const HARD_CSS = `
.hdP { display: inline-flex; align-items: center; gap: .55em; font: 700 1em/1.2 var(--zh, "Noto Serif TC", "PMingLiU", serif); color: #C6CFE2; letter-spacing: .08em; white-space: nowrap; }
.hdP .hdB { display: inline-flex; padding: .16em; background: rgba(5, 12, 28, .78); box-shadow: inset 0 0 0 1px rgba(216, 181, 102, .7), 0 0 0 3px rgba(7, 15, 36, .6); }
.hdP button { appearance: none; position: relative; margin: 0; padding: .38em 1.05em; min-height: 0; border: 0; border-radius: 0; background: none; color: #B9C4DC; font: inherit; letter-spacing: .12em; cursor: pointer; pointer-events: auto; transition: background .16s, color .16s; }
.hdP button:hover { color: #FFF6DF; } .hdP button:focus-visible { outline: 2px solid #FFF1CC; outline-offset: 2px; }
.hdP button[aria-checked="true"] { color: #2A1704; background: linear-gradient(#F6D690, #CE9640); } .hdP button[data-v="1"][aria-checked="true"] { color: #FFF1E2; background: linear-gradient(#C8402E, #7C150F); box-shadow: 0 0 .7em rgba(230, 70, 44, .55); }
.hdP.en { font-family: "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif; letter-spacing: .04em; } .hdP.en button { letter-spacing: .05em; }
.hdP .hdS { font-weight: 500; font-size: .86em; letter-spacing: .04em; color: #F2C9B4; }
`;
// 开关：回那块元素；note＝旁边要不要写困难是什么意思
export function hardChip({ lang = 'zh', note = true } = {}) {
  const T = (a, b) => (lang === 'en' ? b : a), el = document.createElement('div'); el.className = lang === 'en' ? 'hdP en' : 'hdP'; el.setAttribute('role', 'radiogroup'); el.setAttribute('aria-label', T('難度', 'Difficulty'));
  if (!document.getElementById('hdCss')) { const c = document.createElement('style'); c.id = 'hdCss'; c.textContent = HARD_CSS; document.head.appendChild(c); }
  el.innerHTML = `<span>${T('難度', 'Difficulty')}</span><span class="hdB"><button type="button" role="radio" data-v="0">${T('普通', 'Normal')}</button><button type="button" role="radio" data-v="1">${T('困難', 'Hard')}</button></span>${note ? '<span class="hdS"></span>' : ''}`;
  const B = [...el.querySelectorAll('button')], S = el.querySelector('.hdS'), paint = (v) => { B.forEach((b, i) => { b.setAttribute('aria-checked', String(!!i === v)); b.tabIndex = !!i === v ? 0 : -1; }); if (S) S.textContent = v ? T('王只放星空招式，出招更密、打人更痛', 'Star moves only: faster, and they hit harder') : ''; };
  for (const b of B) { b.addEventListener('pointerdown', (e) => e.stopPropagation()); b.addEventListener('pointerup', (e) => e.stopPropagation()); b.addEventListener('click', (e) => { e.stopPropagation(); setHard(b.dataset.v === '1'); }); }
  el.addEventListener('keydown', (e) => { if (!/^Arrow/.test(e.key)) return; e.preventDefault(); e.stopPropagation(); setHard(!isHard()); B[isHard() ? 1 : 0].focus(); });
  paint(isHard()); subs.add(paint); el.off = () => subs.delete(paint); return el;
}
