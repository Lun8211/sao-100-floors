import {openGuide} from './lang-guide.mjs';
// 起始畫面：版型和 LINK START 進場動畫是各樓層共用的一套（vendor/link-start/），這裡只填第 52 層的內容
import { startLang } from './lang.js';
import { mountStartScreen } from '../../floor-029/vendor/link-start/start-screen.js';
const $ = i => document.getElementById(i);
export const screen = mountStartScreen({
  floor: 52, title: '懸穀城', subtitle: 'THE HANGING GRANARIES', canvas: $('cv'),
  theme: { gold: '#f3d598', seal: '#a9752c', hover: '#ffe0a0', ink: '#1b2740', shade: '13,20,34' },
  corners: [{ id: 'help', label: '操作說明', side: 'left' }, { id: 'lang', icon: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M3 12h18M12 3c3.4 3.4 3.4 14.6 0 18M12 3c-3.4 3.4-3.4 14.6 0 18', label: 'English', side: 'left' }, { id: 'settings', label: '設定' }, { id: 'info', label: '版本與授權' }],
  note: '非官方同人作品，沒有取得《刀劍神域》原作權利人授權，不收費、不營利。',
  blocked: () => !$('panel').hidden, muted: () => screen.muted?.() ?? false, calm: () => !!screen.calm?.() || matchMedia('(prefers-reduced-motion: reduce)').matches,
});
// 語言鈕寫的是另一種語言的名字
const swap = [...(screen.el?.querySelectorAll?.('.ss-cor button') || [])].find(b => b.textContent === 'English');
export const flag = v => { const t = swap?.querySelector('span'); if (t) t.textContent = v === 'en' ? '中文' : 'English'; };
export const spoken = startLang().then(v => (flag(v), v));
// 詞典不需等待 3D 資源下載。
const guideButton=document.createElement('button');
guideButton.textContent='三語詞典';
guideButton.id='terms52';
guideButton.style.cssText='position:absolute;left:12px;top:max(12px,env(safe-area-inset-top));padding:10px 14px;border:1px solid #f3d59899;background:#10243bd9;border-radius:22px;color:#ffe0a0;font-size:14px';
guideButton.onclick=openGuide;
screen.el.append(guideButton);
