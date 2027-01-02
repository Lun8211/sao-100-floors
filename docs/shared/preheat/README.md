# 預熱面板與暖機佇列（S53）

大場景首幀慢、切區時著色器與貼圖第一次上傳會卡頓時，先在背景把附近分區暖好，玩家同時看得到進度。

- 分區格逐格亮起；進度分母是「目前想要的區」（玩家附近），不是全部區，站著不動不會誤判卡住。
- 面板不擋操作（只有「跳過」鈕可點）；第一批完成後淡出且不再出現，之後的暖機靜默進行。
- 佇列按優先序跑、並發有上限，切區不會全部齊發；失敗指數退避重試，退避中的任務不會擋住已就緒的低優先任務，用完次數計入失敗並回報 `onError`，面板不會永遠卡住。`markReady(id)` 會同時移除佇列中同 id 的任務；`destroy()` 會取消待觸發的重試計時器。
- 不依賴 three.js，不下載檔案（下載失敗處理是 S51 穩定載入），不讀寫存檔。

```js
import { createPreheat } from '../../shared/preheat/preheat.js';

const preheat = createPreheat({
  zones: [
    { id: 'town', label: '城鎮' },
    { id: 'field', label: '野外' },
  ],
  onError: (id, err) => console.warn('preheat failed', id, err),
});
preheat.start();
preheat.setWant(['town']); // 玩家附近的區，移動時更新
preheat.enqueue('town', async () => {
  renderer.compile(scene, camera); // 著色器預編譯、貼圖上傳、分區建置由樓層供應
}, 0); // 優先序：數字越小越先
// 已用其他方式暖好的區：preheat.markReady('field');
// 離場清理：preheat.destroy();
```

樓層負責：分區清單與標籤、每個暖機任務實際做什麼、玩家位置如何換算 `setWant`。本模組只管排程與面板。

目前尚無樓層接入（首個接入者待定）；接入時建議先以網址旗標（如 `?preheat=1`）試行，實機量首幀與切區幀時再決定預設開關。

測試：`node --test docs/shared/preheat/tests/*.test.mjs`
