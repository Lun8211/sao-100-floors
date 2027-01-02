// ai_assisted: true · human_reviewed: false
import { levelView } from './status-hud.js';

export function mountFieldXp(root) {
  const level = root.querySelector('b');
  const track = root.querySelector('[role="progressbar"]');
  const fill = root.querySelector('i');
  const amount = root.querySelector('small');
  let last;
  return growth => {
    root.hidden = !growth;
    if (!growth) return;
    const view = levelView(growth);
    const key = [view.title, view.detail, view.share].join('|');
    if (key === last) return;
    last = key;
    level.textContent = view.title;
    amount.textContent = view.detail;
    fill.style.setProperty('--left', view.share);
    track?.setAttribute('aria-valuenow', String(Math.round(100 * view.share)));
    track?.setAttribute('aria-valuetext', view.detail);
  };
}

export function fieldRewardText(receipt, en = false) {
  if (!receipt.ok) return en ? 'Rewards could not be saved.' : '這次的戰利品未寫入。';
  if (receipt.status !== 'paid' && receipt.status !== 'collected') return '';
  const { growth, col, items, ground } = receipt;
  return [
    growth?.earned && `EXP +${growth.earned}`,
    col && `+${col} Col`,
    growth?.level > growth?.fromLevel && `Lv. ${growth.fromLevel} → ${growth.level}`,
    items.length && [ground?.length ? (en ? 'Dropped' : '掉落') : (en ? 'Received' : '取得'),
      items.map(item => `${en ? item.en || item.name : item.name} ×${item.qty}`).join(' · ')].join(' '),
    receipt.persistent === false && (en ? '(temporary save)' : '（臨時進度）'),
  ].filter(Boolean).join('　');
}
