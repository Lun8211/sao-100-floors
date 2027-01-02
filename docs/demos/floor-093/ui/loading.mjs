// 標題畫面的載入進度：主按鈕寫「載入中 43%」，底下一行寫正在做什麼（james941022 2026-12-25 的回饋：一直停在「載入中」，不知道還要多久）。
// 幾成是真的算出來的：發布版的頁面列著要先抓的檔（#heavy 是二十幾個大檔的大小），抓完一個加一個，搭場景的幾步佔最後一成多。
// 平常開發的頁面沒有那張清單，就只寫正在做什麼
import { createI18n, pickLang } from './i18n.mjs';
import { loadPrefs } from './settings.mjs';
import './text.mjs';

const FILES = 0.86, // 下載佔幾成
  SMALL = 4, // 沒有列出大小的，當作幾 KB
  STEPS = { files: 0, build: 0.3, light: 0.8 }; // 下載之後的每一步，做到最後一成多裡的幾成
// 手機抓的是精簡版模型，檔名多一個 _low，算同一個
const same = url => url.split('?')[0].replace(/_low(?=\.\w+$)/, '');

function start() {
  const { t } = createI18n(pickLang(location.search, loadPrefs().lang)),
    go = document.querySelector('#go'),
    note = document.querySelector('#stage'),
    left = new Map();
  // 卡住時的那一行由 index.html 控制，這裡只管語言
  for (const e of document.querySelectorAll('#stuck [data-i18n], #fail [data-i18n]')) e.textContent = t(e.dataset.i18n);
  let all = 0,
    got = 0,
    step = 'files',
    most = 0,
    over = false;
  for (const [url, kb] of JSON.parse(document.querySelector('#heavy')?.textContent || '[]'))
    left.set(same(new URL(url, document.baseURI).href), kb);
  for (const l of document.querySelectorAll('link[rel="modulepreload"], link[rel="preload"]'))
    if (!left.has(same(l.href))) left.set(same(l.href), SMALL);
  for (const kb of left.values()) all += kb;
  const paint = () => {
    if (over) return;
    most = Math.max(most, all ? (FILES * got) / all + (1 - FILES) * STEPS[step] : 0);
    go.textContent = t('title.loading') + (all ? ` ${Math.min(99, Math.floor(most * 100))}%` : '');
    note.textContent = t('title.' + step);
  };
  const eye = globalThis.PerformanceObserver
    ? new PerformanceObserver(list => {
        for (const e of list.getEntries()) {
          const key = same(e.name);
          got += left.get(key) ?? 0;
          left.delete(key);
        }
        paint();
      })
    : null;
  try {
    eye?.observe({ type: 'resource', buffered: true });
  } catch {
    // 舊瀏覽器不支援：只寫正在做什麼
  }
  paint();
  return {
    step(name) {
      step = name;
      paint();
    },
    done() {
      over = true;
      eye?.disconnect();
      note.textContent = '';
    },
  };
}
export const loading = start();
