// 任務日誌面板：列出主線與已接支線（進行中在前、完成在後），每步標示完成與目前步驟。
import { itemIcon, iconAttrs, RARITY } from './drops.js';
import { codexHTML } from './codex.js';
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** extra(id) → 附加 HTML（工具耐久、藥水「使用」鈕） */
export function bagHTML(items, icon = () => '', extra = () => '') {
  if (!items.length) return '<h3>背包</h3><p class="rw">還沒有拾取任何物品。</p>';
  return '<h3>背包</h3><ul class="bag">' + items.map((it) => `<li data-item="${esc(it.id)}" data-rarity="${it.rarity}" title="${esc(it.desc)}"><img alt="" style="border-color:${RARITY[it.rarity]?.color}" ${iconAttrs(it.id)}><span>${esc(it.name)}${extra(it.id)}</span><b>×${it.n}</b></li>`).join('') + '</ul>';
}

export function journalHTML(list) {
  const sorted = [...list.filter((q) => q.state !== 'done'), ...list.filter((q) => q.state === 'done')];
  return sorted.map((q) => {
    const now = q.steps.findIndex((s) => !s.done);
    const items = q.steps.map((s, i) => `<li class="${s.done ? 'done' : i === now ? 'now' : ''}">${esc(s.text)}</li>`).join('');
    return `<section data-quest="${esc(q.id)}" data-state="${q.state}"><h3>${esc(q.title)}<small>${q.kind}・${q.state === 'done' ? '已完成' : '進行中'}</small></h3><ol>${items}</ol>${q.reward ? `<div class="rw">獎勵：${esc(q.reward)}</div>` : ''}</section>`;
  }).join('');
}

export class Journal {
  constructor(quest, sfx, bag = null, save = null) {
    this.save = save; this.quest = quest; this.sfx = sfx; this.bag = bag;
    this.el = document.getElementById('journal'); this.list = document.getElementById('jlist'); this.btn = document.getElementById('journalbtn');
    this.btn.addEventListener('click', () => this.toggle());
    document.getElementById('closejournal').addEventListener('click', () => this.toggle(false));
  }
  paint() {
    const tabs = `<div class="jtabs"><button data-tab="quests" aria-pressed="${!this.tab || this.tab === 'quests'}">任務・背包</button><button data-tab="codex" aria-pressed="${this.tab === 'codex'}">圖鑑</button>${this.save ? `<button data-tab="save" aria-pressed="${this.tab === 'save'}">存檔</button>` : ''}</div>`;
    this.list.innerHTML = tabs + (this.tab === 'save' ? this.save.html() : this.tab === 'codex' ? codexHTML((k, id) => this.quest.unlocked(k, id), iconAttrs, this.kind)
      : journalHTML(this.quest.journal()) + (this.bag ? bagHTML(this.bag.list(), itemIcon, this.extra || (() => '')) : ''));
    for (const b of this.list.querySelectorAll('.cxchips button')) b.onclick = () => { this.kind = b.dataset.jump; this.sfx?.play('click'); this.paint(); this.el.scrollTop = 0; };
    for (const b of this.list.querySelectorAll('[data-save]')) b.onclick = () => { this.save.act(b.dataset.save, this.list.querySelector('.save textarea').value); this.paint(); };
    for (const b of this.list.querySelectorAll('[data-use]')) b.onclick = () => { this.onUse?.(b.dataset.use); this.paint(); };
    for (const b of this.list.querySelectorAll('.jtabs button')) b.onclick = () => { this.tab = b.dataset.tab; this.sfx?.play('click'); this.paint(); };
  }
  get open() { return this.el.classList.contains('on'); }
  toggle(on = !this.open) {
    if (on) { this.save?.reset(); this.paint(); }
    this.el.classList.toggle('on', on); this.btn.setAttribute('aria-pressed', String(on));
    this.sfx?.play('click');
  }
}
