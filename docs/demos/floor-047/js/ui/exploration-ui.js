/**
 * 第 47 層 回憶之丘與繁花之城 — 探索手冊 UI（2026-12-15 世界擴充）
 * 職責：收集進度面板（寶箱/花種圖鑑/觀景點/池畔花瓣/造訪建築）、
 * 花種圖鑑列表、地圖標記說明。M 鍵或右上按鈕開關，Esc 關閉。
 * 依賴（kernel 共享）：$, ExpansionLogic, buildings, explore, expansionState, Snd
 * 匯出（kernel 共享）：exploreOpen, refreshExploreUI, toggleExplore
 */

let kernel;
let panel = null, timer = null;

function esc(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
function render() {
  if (!panel) return;
  const st = kernel.expansionState;
  const sum = kernel.ExpansionLogic.progressSummary(
    { ...st, buildings: kernel.buildings ? kernel.buildings.length : 0 });
  const bar = r => {
    const pct = r.total ? Math.round(r.got / r.total * 100) : 0;
    return `<div style="margin:7px 0">
      <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700">
        <span>${r.label}</span><span style="color:var(--us-mark-ink,#ffd9a0)">${r.got} / ${r.total}</span></div>
      <div style="height:7px;background:var(--us-inset,rgba(255,255,255,.14));border-radius:4px;margin-top:3px">
        <div style="height:100%;width:${pct}%;border-radius:4px;background:linear-gradient(90deg,var(--us-accent,#ff8fb8),var(--us-warn,#ffd23e))"></div>
      </div></div>`;
  };
  const seeds = (kernel.explore.seeds || []).map(s => {
    const got = st.seeds.includes(s.id);
    const col = '#' + s.col.toString(16).padStart(6, '0');
    return `<div style="display:flex;gap:9px;padding:7px 9px;border-radius:9px;
      background:${got ? 'var(--us-mark,rgba(255,183,207,.13))' : 'var(--us-inset,rgba(255,255,255,.05))'}">
      <span style="flex:none;width:17px;height:17px;border-radius:50%;margin-top:2px;
        background:${got ? col : 'var(--us-inset,rgba(255,255,255,.18))'};border:2px solid var(--us-rule,rgba(255,255,255,.5))"></span>
      <span><b style="font-size:13.5px">${got ? esc(s.name) : '？？？'}</b>
      <span style="display:block;font-size:12px;color:var(--us-ink-2,#cfe3f2);line-height:1.45">
        ${got ? esc(s.desc) : '尚未收集——留意發光的花叢。'}</span></span></div>`;
  }).join('');
  const featured = (kernel.buildings || []).filter(b => b.featured)
    .map(b => `<span style="display:inline-block;margin:2px 3px;padding:3px 9px;border-radius:20px;
      font-size:12px;font-weight:700;background:${st.visited.includes(b.id) ? 'var(--us-mark,rgba(125,224,138,.25))' : 'var(--us-inset,rgba(255,255,255,.1))'};
      border:1px solid var(--us-rule,rgba(255,255,255,.35))">${st.visited.includes(b.id) ? '✓ ' : ''}${esc(b.name)}</span>`).join('');
  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:flex-start">
      <div><div style="font-size:10px;font-weight:900;letter-spacing:.38em;color:var(--us-mark-ink,#f2b64d)">EXPLORATION</div>
      <div style="font-size:21px;font-weight:900;letter-spacing:.1em;margin:3px 0 2px">弗洛莉亞探索手冊</div>
      <div style="font-size:12.5px;color:var(--us-ink-2,#cfe3f2)">核心收集 ${sum.got} / ${sum.total}（${sum.pct}%）${sum.complete ? '・全部完成，太厲害了！' : ''}
        ・插花最佳 ${st.bouquetBest} 分・許願 ${st.wishes} 次・溫室催花 ${st.greenhouseBlooms} 次</div></div>
      <button id="exploreClose" aria-label="關閉" style="flex:none;width:34px;height:34px;border-radius:50%;
        border:1px solid var(--us-rule,rgba(255,255,255,.4));background:var(--us-inset,rgba(255,255,255,.08));color:var(--us-ink,#fff);
        font-size:17px;cursor:pointer">×</button>
    </div>
    <div style="margin-top:10px">${sum.rows.map(bar).join('')}</div>
    <div style="font-size:13px;font-weight:900;letter-spacing:.14em;margin:13px 0 6px;color:var(--us-mark-ink,#ffb7cf)">探索里程碑獎勵</div>
    <div>${(kernel.ExpansionLogic.MILESTONES || []).map(m => {
      const got = (st.milestones || []).includes(m.id);
      return `<span style="display:inline-block;margin:2px 3px;padding:3px 9px;border-radius:20px;font-size:12px;font-weight:700;
        background:${got ? 'var(--us-mark,rgba(255,210,62,.28))' : 'var(--us-inset,rgba(255,255,255,.08))'};border:1px solid var(--us-rule,rgba(255,255,255,.35))">
        ${got ? '✓ ' : ''}${m.pct}% ${esc(m.name)}</span>`;
    }).join('')}</div>
    <div style="font-size:12px;color:var(--us-ink-2,#cfe3f2);line-height:1.6;margin-top:5px">
      25% 花瓣拖尾・50% 花冠頭飾・100% 教堂敲鐘全城花瓣雨。溫室稀有花材 ${st.rareFlowers || 0} 株（串花冠工坊插花可提升評分上限至 110）。</div>
    <div style="font-size:13px;font-weight:900;letter-spacing:.14em;margin:13px 0 6px;color:var(--us-mark-ink,#ffb7cf)">特色建築（開門進入）</div>
    <div>${featured}</div>
    <div style="font-size:12px;color:var(--us-ink-2,#cfe3f2);line-height:1.6;margin-top:7px">
      全部建築都能開門進去。花店插花、茶屋品茶、旅店休息存檔、教堂許願敲鐘、溫室澆水催花；
      居民會依晝夜進出建築，夜裡回家——跟著他們走走看。</div>
    <div style="font-size:13px;font-weight:900;letter-spacing:.14em;margin:13px 0 6px;color:var(--us-mark-ink,#ffb7cf)">花種圖鑑</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px">${seeds}</div>
    <div style="font-size:12px;color:var(--us-ink-2,#cfe3f2);line-height:1.65;margin-top:11px">
      小地圖標記：<span style="color:#ffd23e">●</span> 寶箱　<span style="color:#ff8fb8">●</span> 花種　
      <span style="color:#8ad4f2">●</span> 觀景點　<span style="color:#fff">◆</span> 特色建築<br>
      池畔可餵魚、撈花瓣、投幣許願；風車、水車、路燈、篝火、機關花門都能操作。按 M 或 Esc 關閉。</div>`;
  const close = panel.querySelector('#exploreClose');
  if (close) close.onclick = () => { close.blur(); toggleExplore(false); };
}
function toggleExplore(force) {
  const open = force !== undefined ? force : !kernel.exploreOpen;
  if (open) { /* 單一選單狀態：開手冊先關共用選單/考據，不堆疊；對話中不開 */
    if (kernel.dlgState || kernel.choiceEl || kernel.tradeOpen) return;
    if (kernel.sharedMenuOpen && kernel.closeSharedMenu) kernel.closeSharedMenu();
    if (kernel.loreOpen && kernel.toggleLore) kernel.toggleLore(false);
  }
  kernel.exploreOpen = open;
  kernel.uiPanelOpen = open || !!kernel.sharedMenuOpen;
  if (!open && panel && panel.contains(document.activeElement)) document.activeElement.blur();
  if (panel) panel.style.display = open ? 'block' : 'none';
  if (kernel.syncAudioPanel) kernel.syncAudioPanel(); // 手冊開啟時隱藏 BGM/語音列
  if (open) {
    render();
    if (timer) clearInterval(timer);
    timer = setInterval(render, 900);
  } else if (timer) { clearInterval(timer); timer = null; }
  if (kernel.Snd) kernel.Snd.ui();
}

export function register(context) {
  kernel = context;
  kernel.toggleExplore = toggleExplore;
  kernel.refreshExploreUI = render;
}
export async function init(context) {
  kernel = context;
  kernel.exploreOpen = false;
  panel = document.createElement('div');
  panel.id = 'explorePanel';
  panel.dataset.scrollable = '1';
  panel.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:42;' +
    'display:none;width:min(620px,94vw);max-height:88vh;overflow:auto;padding:20px 22px;color:var(--us-ink,#fff);' +
    'background:var(--us-window,linear-gradient(160deg,rgba(24,32,46,.96),rgba(13,18,28,.97)));' +
    'border:1px solid var(--us-rule,rgba(255,183,207,.55));border-left:4px solid var(--us-accent,#ff8fb8);' +
    'box-shadow:0 24px 70px rgba(0,0,0,.65);font-family:inherit;' +
    'clip-path:polygon(0 0,calc(100% - 20px) 0,100% 20px,100% 100%,0 100%)';
  document.body.appendChild(panel);
  addEventListener('keydown', e => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (e.code === 'KeyM' && kernel.started && !e.repeat) toggleExplore();
    else if ((e.code === 'Escape' || e.key === 'Escape') && kernel.exploreOpen) toggleExplore(false);
  });
  const btn = kernel.$('btnExplore');
  if (btn) btn.addEventListener('click', e => { e.currentTarget.blur(); toggleExplore(); });
}
