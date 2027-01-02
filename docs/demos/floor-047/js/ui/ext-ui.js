/**
 * 第 47 層 — 延伸面板 UI（2026-12-31）：今日/生活技能/親密度支線/NPC 日程
 * ＋ S07 雙語切換（EN/中文即時切換面板與提示；NPC 長文維持中文分期）。
 * 開關：右上「今日」鈕或按鍵 Y；開面板鎖移動（uiPanelOpen）。
 */
import { DAILY_COIN_CAP, SALE_LIMIT, t47, bi47, itemName47, matName47,
  RECIPES47, FISH47, skillLevel, AFFINITY_QUESTS47, KEEPER_ZH47, NPC_EN47,
  SCHEDULE47 } from '../systems/ext-data.js';

let kernel, root = null, tab = 'daily', open = false;
const ext = () => kernel.ext47;
const lang = () => ext().lang();
const T = k => t47(k, lang());
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function render() {
  if (!root || !open) return;
  const e = ext(), s = e.state, ev = e.event(), L = lang();
  const tabs = [['daily', T('tabDaily')], ['life', T('tabLife')],
    ['quest', T('tabQuest')], ['sched', T('tabSched')]];
  let body = '';
  if (tab === 'daily') {
    const sale = e.salePrice();
    const done = e.eventDone(), claimed = s.claimedDay === s.day && s.pending <= 0;
    body = `
    <div class="card"><h3>${T('dailyEvent')}</h3>
      <p>${esc(bi47(ev.zh, ev.en, L))}</p>
      <div class="bar"><i style="width:${Math.min(100, s.progress / ev.target * 100)}%"></i></div>
      <p class="dim">${T('progress')} ${Math.min(s.progress, ev.target)}/${ev.target} · ${T('reward')} ${ev.reward} Col</p>
      <button data-act="claim" ${s.pending > 0 ? '' : 'disabled'}>${claimed ? T('claimed') : T('claim')}</button>
      <p class="dim">${T('pendingNote')}</p></div>
    <div class="card"><h3>${T('saleSign')} · ${T('off')} -20%</h3>
      <p>${esc(itemName47(sale.id, L))}　<s>${sale.base}</s> → <b>${sale.final}</b> Col</p>
      <p class="dim">${T('limitLeft')} ${Math.max(0, SALE_LIMIT - s.saleBought)}/${SALE_LIMIT}</p>
      <button data-act="sale" ${s.saleBought >= SALE_LIMIT ? 'disabled' : ''}>${T('buy')}</button></div>
    <div class="card"><h3>${T('caravan')}</h3><p class="dim">${T('caravanHint')}</p>
      <button data-act="caravan" ${s.caravanDay === s.day ? 'disabled' : ''}>${s.caravanDay === s.day ? T('claimed') : T('claim')}</button></div>
    <p class="dim">${T('capNote')} ${s.earned}/${DAILY_COIN_CAP} Col</p>`;
  } else if (tab === 'life') {
    const skill = (key) => `<div class="row"><span>${T(key)}</span><b>${T('level')}${skillLevel(s.xp[key])}</b>
      <span class="dim">XP ${s.xp[key]}</span></div>`;
    const fishRows = FISH47.map(f =>
      `<span class="chip">${esc(bi47(f.zh, f.en, L))} ×${s.fish[f.id] || 0}</span>`).join(' ');
    const recipes = RECIPES47.map(r => {
      const needs = Object.entries(r.needs).map(([id, n]) =>
        `${esc(matName47(id, L))} ${e.haveMat(id)}/${n}`).join('、');
      const can = Object.entries(r.needs).every(([id, n]) => e.haveMat(id) >= n);
      return `<div class="row wrap"><span><b>${esc(bi47(r.zh, r.en, L))}</b>
        <span class="dim">${esc(bi47(r.dzh, r.den, L))} · ${needs} · ×${s.dishes[r.id] || 0}</span></span>
        <span><button data-act="cook" data-id="${r.id}" ${can ? '' : 'disabled'}>${T('cook')}</button>
        <button data-act="eat" data-id="${r.id}" ${(s.dishes[r.id] || 0) > 0 ? '' : 'disabled'}>${T('use')}</button></span></div>`;
    }).join('');
    body = `<div class="card"><h3>${T('tabLife')}</h3>
      ${skill('gather')}${skill('fishing')}${skill('cooking')}
      <p class="dim">${T('gatherHint')}</p></div>
    <div class="card"><h3>${T('fishing')}</h3><p class="dim">${T('fishHint')}</p>
      <p>${fishRows}</p>
      <button data-act="fish">${e.fishState() === 'idle' ? T('cast') : T('reel')}</button></div>
    <div class="card"><h3>${T('cooking')}</h3>${recipes}</div>
    <div class="card"><h3>${T('familiar')}</h3>
      ${s.familiar.adopted
        ? `<p>${bi47('花丸', 'Hanamaru', L)} · ${T('bond')} ${s.familiar.bond}/100</p>
           <button data-act="feed" ${s.familiar.feedDay === s.day ? 'disabled' : ''}>${T('feed')}</button>`
        : `<p class="dim">${T('adoptHint')}</p><button data-act="adopt">${T('adopt')}</button>`}
    </div>`;
  } else if (tab === 'quest') {
    body = AFFINITY_QUESTS47.map(q => {
      const aff = kernel.trade?.affinityOf(q.npc) || 0;
      const doneQ = !!s.questsDone[q.id];
      const needs = Object.entries(q.needs).map(([id, n]) =>
        `${esc(matName47(id, L))} ${kernel.trade?.state.materials[id] || 0}/${n}`).join('、');
      const keeper = L === 'en' ? (NPC_EN47[q.npc] || q.npc) : (KEEPER_ZH47[q.npc] || q.npc);
      return `<div class="card"><h3>${esc(keeper)} · ${q.stage}</h3>
        <p>${esc(bi47(q.zh, q.en, L))}</p>
        <p class="dim">${T('questAff')} ${aff}/${q.aff} · ${needs} · ${T('reward')} ${q.reward} Col</p>
        <button data-act="quest" data-id="${q.id}" ${doneQ || aff < q.aff ? 'disabled' : ''}>
          ${doneQ ? T('done') : aff < q.aff ? T('locked') : T('turnIn')}</button></div>`;
    }).join('');
  } else {
    const night = (kernel.nightT ?? kernel.night ?? 0) > 0.5;
    body = SCHEDULE47.map(r => {
      const name = L === 'en' ? (NPC_EN47[r.npc] || r.npc) : (KEEPER_ZH47[r.npc] || r.npc);
      const now = night ? r.night : r.day;
      return `<div class="card"><h3>${esc(name)}</h3>
        <p>${T('nowAt')}：${esc(bi47(now[0], now[1], L))}</p>
        <p class="dim">${T('dayPlan')} ${esc(bi47(r.day[0], r.day[1], L))} · ${T('nightPlan')} ${esc(bi47(r.night[0], r.night[1], L))}</p></div>`;
    }).join('');
  }
  root.innerHTML = `<div class="panel" role="dialog" aria-label="${esc(T('extTitle'))}">
    <header><h2>${esc(T('extTitle'))}</h2>
      <span><button data-act="lang">${T('langBtn')}</button>
      <button data-act="close" aria-label="${T('close')}">×</button></span></header>
    <nav>${tabs.map(([id, label]) =>
      `<button data-tab="${id}" class="${tab === id ? 'on' : ''}">${esc(label)}</button>`).join('')}</nav>
    <main>${body}</main></div>`;
  root.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; render(); });
  root.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
    const act = b.dataset.act, id = b.dataset.id;
    if (act === 'close') toggle(false);
    else if (act === 'lang') { e.setLang(L === 'en' ? 'zh' : 'en'); syncLangBtn(); }
    else if (act === 'claim') e.claimDaily();
    else if (act === 'caravan') e.claimCaravan();
    else if (act === 'sale') e.buySale();
    else if (act === 'fish') { e.fishCast(); setTimeout(render, 1700); setTimeout(render, 4200); }
    else if (act === 'cook') e.cook(id);
    else if (act === 'eat') e.eatDish(id);
    else if (act === 'adopt') e.adopt();
    else if (act === 'feed') e.feed();
    else if (act === 'quest') {
      const r = e.turnInQuest(id);
      if (r === 'far') kernel.toast(T('nearNpc'), 'QUEST', 2400);
      else if (r === 'missing') kernel.toast(bi47('材料不足', 'Missing materials', L), 'QUEST', 2400);
    }
    render();
  });
}
function syncLangBtn() {
  const b = document.getElementById('btnExt47');
  if (b) b.textContent = lang() === 'en' ? 'Today' : '今日';
  document.documentElement.lang = lang() === 'en' ? 'en' : 'zh-Hant';
}
function toggle(force) {
  open = force !== undefined ? force : !open;
  if (root) root.style.display = open ? 'flex' : 'none';
  kernel.extOpen = open;
  kernel.uiPanelOpen = open || !!kernel.sharedMenuOpen || !!kernel.exploreOpen;
  if (open) render();
}
export function register(context) { kernel = context; }
export async function init(context) {
  kernel = context;
  const style = document.createElement('style');
  style.textContent = `
  #ext47{position:fixed;inset:0;z-index:40;display:none;align-items:center;justify-content:center;
    background:rgba(var(--us-scrim,24,16,28),.45);backdrop-filter:blur(3px)}
  #ext47 .panel{width:min(680px,94vw);max-height:88vh;display:flex;flex-direction:column;
    background:var(--us-window,linear-gradient(160deg,rgba(255,248,240,.97),rgba(255,233,240,.97)));
    border:1px solid var(--us-rule,#e8b8c8);border-radius:18px;box-shadow:0 18px 50px rgba(0,0,0,.35);
    color:var(--us-ink,#4a2c3a);font-family:inherit;overflow:hidden}
  #ext47 header{display:flex;justify-content:space-between;align-items:center;padding:14px 18px 6px}
  #ext47 h2{margin:0;font-size:19px} #ext47 h3{margin:0 0 6px;font-size:15px}
  #ext47 nav{display:flex;gap:6px;padding:6px 18px;flex-wrap:wrap}
  #ext47 nav button.on{background:var(--us-accent,#c44f5e);color:var(--us-on,#fff);border-color:var(--us-accent,#c44f5e)}
  #ext47 main{overflow-y:auto;padding:8px 18px 18px}
  #ext47 .card{background:var(--us-sheet,rgba(255,255,255,.65));border:1px solid var(--us-rule,#f0d4de);border-radius:12px;
    padding:12px 14px;margin:8px 0}
  #ext47 .row{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:4px 0}
  #ext47 .row.wrap{flex-wrap:wrap}
  #ext47 .dim{color:var(--us-ink-2,#8a6a76);font-size:12.5px}
  #ext47 .bar{height:8px;background:var(--us-inset,#f3dde4);border-radius:99px;overflow:hidden;margin:8px 0}
  #ext47 .bar i{display:block;height:100%;background:linear-gradient(90deg,var(--us-accent,#ff8fb8),var(--us-mark-ink,#c44f5e))}
  #ext47 button{border:1px solid var(--us-rule,#d89aac);background:var(--us-sheet,#fff);color:var(--us-ink,#7a3448);border-radius:999px;
    padding:6px 14px;cursor:pointer;font:inherit;font-size:13.5px;min-height:36px}
  #ext47 button:hover:not(:disabled){background:var(--us-mark,#ffe9f0);color:var(--us-mark-ink,#7a3448)}
  #ext47 button:disabled{opacity:.45;cursor:default}
  #ext47 .chip{background:var(--us-sheet,#fff);border:1px solid var(--us-rule,#f0d4de);color:var(--us-ink,inherit);border-radius:999px;padding:3px 10px;font-size:12.5px}
  #btnExt47{position:fixed;right:14px;top:118px;z-index:26;border:1px solid var(--us-edge,rgba(201,169,110,.55));
    background:var(--us-sheet,rgba(20,24,32,.78));color:var(--us-ink,#ffe3ec);border-radius:999px;padding:7px 14px;cursor:pointer;
    font:inherit;font-size:13px;backdrop-filter:blur(6px)}`;
  document.head.appendChild(style);
  root = document.createElement('div'); root.id = 'ext47';
  root.addEventListener('click', ev => { if (ev.target === root) toggle(false); });
  document.body.appendChild(root);
  const btn = document.createElement('button');
  btn.id = 'btnExt47'; btn.type = 'button'; btn.title = '今日與生活 (Y)';
  btn.onclick = () => toggle();
  document.body.appendChild(btn);
  syncLangBtn();
  addEventListener('keydown', ev => {
    if (ev.repeat || /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
    if (ev.key === 'y' || ev.key === 'Y') toggle();
    else if (ev.key === 'Escape' && open) toggle(false);
  });
  kernel.extUI = { toggle, refresh: render, isOpen: () => open,
    setTab(t) { tab = t; if (!open) toggle(true); else render(); } };
  kernel._mark?.('ext-ui47');
}
