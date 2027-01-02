// 效能分級（floor-007）：純邏輯，不碰 DOM／WebGL，方便單元測試。
// 分級門檻與降檔級距全為 provisional，待實機 p95 量測後再校準。
//
// tier 三級：
// - eco：?eco=1 明示，或低階裝置（短邊 <480 且核心 <=4，沿用 lighting.js 既有判定）。
// - mobile：觸控裝置短邊 <820（手機與小平板），預設降像素比、陰影與後處理成本，
//   但保留共用天空／PBR／共用模型，畫面成立感優先於 eco 全關。
// - desktop：其餘維持現行畫質；?eco=0 明示覆寫，一律 desktop（沿用既有語意）。
export function detectPerfTier({
  search = '',
  width = 0,
  height = 0,
  coarsePointer = false,
  hardwareConcurrency = 8,
} = {}) {
  const params = new URLSearchParams(search), ecoParam = params.get('eco'), geo = params.get('geo');
  const cinema = params.get('cinema') === '1'; // 手機也開 4x MSAA 與 14 點接觸陰影，供實機比較
  const shortSide = Math.min(width, height);
  const lowEnd = shortSide < 480 && (hardwareConcurrency || 8) <= 4;
  let tier = 'desktop';
  if (ecoParam === '1' || (ecoParam !== '0' && lowEnd)) tier = 'eco';
  else if (ecoParam !== '0' && coarsePointer && shortSide < 820) tier = 'mobile';
  return {
    tier,
    eco: tier === 'eco',
    mobile: tier === 'mobile',
    // 幾何檔與畫質檔分開：手機與省電檔都用 lite（低面數戶外），桌機 full；?geo=full|lite 明示覆寫。
    geometry: geo === 'full' || geo === 'lite' ? geo : tier === 'desktop' ? 'full' : 'lite',
    // provisional：mobile 1.25、eco 沿用既有 1.25、desktop 沿用既有 1.55。
    pixelCap: tier === 'desktop' ? 1.55 : 1.25,
    // provisional：mobile 陰影 1024，其餘沿用既有 2048。
    shadowSize: tier === 'mobile' ? 1024 : 2048,
    // provisional：mobile 後處理 RT 不開 MSAA（samples 0），AO 8 點；
    // desktop 沿用既有 samples 4、AO 14 點（窄觸控視窗的既有降級在 lighting.js 保留）。
    coastSamples: tier === 'mobile' && !cinema ? 0 : 4,
    aoTaps: tier === 'mobile' && !cinema ? 8 : 14,
    provisional: true,
  };
}

// 像素預算（借 floor-001 frame-budget）：只縮 WebGL 畫布，DOM 文字與操作區維持原解析度。
// 桌機 200 萬（2026-12-17 實機：260 萬時 tris 約 197 萬、calls 830–935、會自動降檔，下修 provisional）、mobile／eco 95 萬像素（provisional，待實機 p95 校準）；
// 大螢幕不再被 pixelCap 1.55 放大成數百萬像素後處理，L3 再壓到 1。
export function pixelBudgetCap({ width = 0, height = 0, mobile = false, eco = false,
  level = 0, pixelCap = 1.55, devicePixelRatio = 1 } = {}) {
  const budget = (mobile || eco) ? 950000 : 2000000;
  const area = Math.max(1, width * height);
  const budgetLimit = Math.sqrt(budget / area);
  return Math.min(devicePixelRatio || 1, level >= 3 ? 1 : pixelCap, budgetLimit);
}

// FPS 逐級升降檔狀態機：借 floor-001 frame-budget.js 的遲滯機制
// （連續 2 個慢視窗才降、連續 5 個快視窗才升，升降門檻拉開避免來回跳），
// 套到本層既有三級（L1 後處理、L2 陰影、L3 像素比）。只借機制，不搬該檔。
// 暖機幀不計（首幀建場景與 shader 編譯不代表穩態）；異常長幀（切分頁）忽略；
// 降檔後冷卻再量，升檔冷卻更長，恢復畫質慢於保護效能。門檻 provisional，待實機 p95 校準。
export function createFpsDowngrader({
  maxLevel = 3,
  warmupFrames = 45, // provisional：原 180 太慢，15fps 下首次降檔約 20 秒；45＋兩窗 30 約 7 秒
  windowFrames = 30,
  slowWindowsNeeded = 2,
  fastWindowsNeeded = 5,
  thresholdMs = 23, // provisional：中位幀時間 >23ms 視為慢（對齊 frame-budget 平均門檻）
  recoverThresholdMs = 17.6, // provisional：中位幀時間 <17.6ms 視為快（對齊 frame-budget）
  cooldownFrames = 120, // provisional：原 300 使逐級降檔拖太久
  upgradeCooldownFrames = 300, // 升檔冷卻仍長於降檔，避免來回跳
  ignoreAboveMs = 250,
} = {}) {
  let level = 0;
  let seen = 0;
  let cooldown = 0;
  let slowWindows = 0;
  let fastWindows = 0;
  let samples = [];
  let lastMedianMs = null;
  let longFrames = 0, longMaxMs = 0; // >ignoreAboveMs 不進中位數，但要留痕（進廳建構卡頓盲區）
  return {
    get level() { return level; },
    get medianMs() { return lastMedianMs; },
    get longFrames() { return longFrames; },
    get longMaxMs() { return longMaxMs; },
    // 寬限清窗：進/離廳轉場後丟棄累積樣本與慢/快窗計數，轉場幀不觸發降檔，
    // 也不留半窗污染轉場後的判定。level 本身不動。
    resetWindow() { samples = []; slowWindows = 0; fastWindows = 0; },
    // 回傳新 level（升檔或降檔，含回到 0）或 null（無變化）。呼叫端須用 !== null 判斷。
    feed(frameMs) {
      if (!Number.isFinite(frameMs) || frameMs <= 0) return null;
      if (frameMs > ignoreAboveMs) { longFrames += 1; longMaxMs = Math.max(longMaxMs, frameMs); return null; }
      seen += 1;
      if (seen <= warmupFrames) return null;
      if (cooldown > 0) { cooldown -= 1; return null; }
      samples.push(frameMs);
      if (samples.length < windowFrames) return null;
      const sorted = [...samples].sort((a, b) => a - b);
      lastMedianMs = sorted[Math.floor(sorted.length / 2)];
      samples = [];
      if (lastMedianMs > thresholdMs) { slowWindows += 1; fastWindows = 0; }
      else if (lastMedianMs < recoverThresholdMs) { fastWindows += 1; slowWindows = 0; }
      else { slowWindows = 0; fastWindows = 0; return null; }
      if (slowWindows >= slowWindowsNeeded && level < maxLevel) {
        slowWindows = 0; fastWindows = 0;
        cooldown = cooldownFrames;
        level += 1;
        return level;
      }
      if (fastWindows >= fastWindowsNeeded && level > 0) {
        slowWindows = 0; fastWindows = 0;
        cooldown = upgradeCooldownFrames;
        level -= 1;
        return level;
      }
      return null;
    },
  };
}

// 幀時間統計（效能檢查面板用，學 TST HUD 的 FPS＋三角面計數）：
// 近 windowFrames 幀（預設 300，對齊效能預算規格）算 FPS／median／p95／最差幀；
// 異常長幀（切分頁）忽略，避免一次切換污染 p95。純邏輯，不碰 DOM。
export function createFrameStats({ windowFrames = 300, ignoreAboveMs = 250 } = {}) {
  const samples = [];
  // 長幀（>ignoreAboveMs，如進廳同步建構 ~310ms）不進 FPS/p95，但獨立記錄
  // 次數/最長/總時長，量測才看得到卡頓，不被忽略門檻吞掉。
  let longCount = 0, longMaxMs = 0, longTotalMs = 0;
  const long = () => ({ longCount, longMaxMs: longCount ? longMaxMs : null, longTotalMs });
  return {
    feed(frameMs) {
      if (!Number.isFinite(frameMs) || frameMs <= 0) return;
      if (frameMs > ignoreAboveMs) { longCount += 1; longMaxMs = Math.max(longMaxMs, frameMs); longTotalMs += frameMs; return; }
      samples.push(frameMs);
      if (samples.length > windowFrames) samples.shift();
    },
    snapshot() {
      const n = samples.length;
      if (!n) return { frames: 0, fps: null, medianMs: null, p95Ms: null, worstMs: null, ...long() };
      const sorted = [...samples].sort((a, b) => a - b);
      const sum = samples.reduce((a, b) => a + b, 0);
      return {
        frames: n,
        fps: (n / sum) * 1000,
        medianMs: sorted[Math.floor(n / 2)],
        p95Ms: sorted[Math.min(n - 1, Math.ceil(n * 0.95) - 1)],
        worstMs: sorted[n - 1],
        ...long(),
      };
    },
  };
}
