// 以累計時間排程，避免 16.6 ms 被當作漏幀。落後一整幀就從當下重排。
export function cadence() {
  let next = 0, rate = 0;
  return (now, fps, forced = false) => {
    const step = 1000 / fps;
    if (forced || fps !== rate || now >= next + step) next = now;
    if (now + 0.4 < next) return false;
    next += step;
    rate = fps;
    return true;
  };
}

// 只調整 WebGL 畫布。文字、按鈕依舊使用 CSS 像素。
export function screenBudget(
  w,
  h,
  dpr,
  quality,
  budget,
  touch = matchMedia('(pointer: coarse)').matches,
) {
  const mobile = w < 800 || touch;
  const cap =
    quality === 'high'
      ? mobile
        ? 1800000
        : 4194304
      : quality === 'eco' || budget < 0.75
        ? 950000
        : mobile
          ? 950000
          : 2600000;
  return Math.min(dpr, mobile ? 1.25 : 1.55, Math.sqrt(cap / Math.max(1, w * h)));
}

// 依實際的每幀時間調整主畫面的解析度，走到哪裡都一樣。少掉的細節由前幾幀補回。
// 停下來一律回到完整解析度。使用者選了高畫質就不動。
export const SHARES = [1, 0.87, 0.75, 0.65];
export function shareGovernor() {
  let notch = 0,
    pressure = 0,
    patience = 90,
    // 每幀時間（秒）和程式運算（毫秒）的平滑值。螢幕同步會讓快慢幀交錯，只看單幀湊不滿次數。
    mean = 0.017,
    load = 0;
  // 降一檔以後量一段時間。快不到一成，表示卡的不是像素，就還原，過一陣子再試。
  // 剛好走進更重的畫面也會看似沒用，所以先等兩秒就再試，連續沒用才越等越久。hold 和 wait 以秒計。
  const trial = { left: 0, sum: 0, before: 0, hold: 0, wait: 2, step: 1 },
    // 變慢以後的實際平均，當作降檔前的基準。平滑值剛開始還沒跟上，會把有用的降檔誤判成沒用。
    slow = { sum: 0, count: 0 };
  return {
    // 換畫質、改視窗大小或切回分頁後重新累計。
    ease() {
      pressure = load = trial.hold = 0;
      if (trial.left) notch -= trial.step;
      trial.left = 0;
      trial.wait = 2;
      mean = 0.017;
      patience = 90;
    },
    // floor 是這個地方最低可以降到多少。花海滿是細碎的花瓣，降多了會糊成一片。
    // 城裡和野外到 0.75 為止，再降就看得出糊。只有王房要顧打鬥順暢，可以降到底。
    next(dt, labour, quality, floor = 0) {
      if (quality === 'high') return 1;
      const last = SHARES.findLastIndex((v) => v >= floor);
      if (notch > last) {
        notch = last;
        trial.left = 0;
      }
      // 太長的間隔多半是載入或剛切回分頁，不列入計算。
      if (!(dt > 0 && dt < 0.15)) return SHARES[notch];
      mean += (dt - mean) * 0.06;
      load += (labour - load) * 0.06;
      if (trial.left) {
        // 剛換尺寸的頭幾幀不準。
        if (--trial.left < 24) trial.sum += dt;
        if (!trial.left) {
          if (trial.sum / 24 > trial.before * 0.92) {
            notch -= trial.step;
            trial.hold = trial.wait;
            trial.wait = Math.min(30, trial.wait * 2);
          } else trial.wait = 2;
        }
        return SHARES[notch];
      }
      trial.hold = Math.max(0, trial.hold - dt);
      // 卡在程式運算時，降低解析度沒有幫助，只在顯示卡跟不上時調整。
      if (load > mean * 600) return SHARES[notch];
      if (mean > 0.020) {
        if (pressure <= 0) slow.sum = slow.count = 0;
        slow.sum += dt;
        slow.count++;
      }
      pressure = mean > 0.020 ? Math.max(0, pressure) + mean * 60 : mean < 0.0185 ? Math.min(0, pressure) - 1 : pressure * 0.9;
      if (pressure > 40 && notch < last && !trial.hold) {
        // 剛調高就又撐不住，下次等久一點再試。
        patience = Math.min(1800, patience * 2);
        pressure = 0;
        const before = slow.sum / slow.count,
          // 很慢時一次降兩檔。只降一檔省下的時間太少，會淹沒在平常的起伏裡。
          step = Math.min(before > 0.04 ? 2 : 1, last - notch);
        notch += step;
        Object.assign(trial, { left: 32, sum: 0, before, step });
      } else if (pressure < -patience && notch) {
        notch--;
        pressure = 0;
      }
      return SHARES[notch];
    },
  };
}

// 主場景含陰影。整幀另含平面倒影、後製。只在 ?perf=1 產生畫面文字。
export function performanceMeter(renderer) {
  const { info, domElement: canvas } = renderer;
  const enabled = new URLSearchParams(location.search).get('perf') === '1';
  const hud = enabled ? document.createElement('output') : null;
  if (hud) {
    hud.id = 'perf';
    document.body.append(hud);
  }
  let snapshot = {},
    updated = -Infinity;
  return {
    read: () => ({ ...snapshot }),
    record(view, quality, budget, main, share) {
      const { calls, triangles } = info.render;
      Object.assign(snapshot, {
        view,
        quality,
        budget,
        share,
        width: canvas.width,
        height: canvas.height,
        mainCalls: main?.calls ?? calls,
        mainTriangles: main?.triangles ?? triangles,
        calls,
        triangles,
        programs: info.programs.length,
        textures: info.memory.textures,
        geometries: info.memory.geometries,
      });
      if (!hud) return;
      const now = performance.now();
      if (now - updated < 400 && hud.dataset.view === view) return;
      updated = now;
      hud.dataset.view = view;
      hud.textContent = [
        view + '  ' + canvas.width + '×' + canvas.height + '  ' + quality + ' ×' + budget + '  Render ' + Math.round(share * 100) + '%',
        'Main ' + snapshot.mainCalls + ' / ' + snapshot.mainTriangles,
        'Total ' + calls + ' / ' + triangles,
        'Tex ' + snapshot.textures + '  Geo ' + snapshot.geometries + '  GL ' + snapshot.programs,
      ].join('\n');
    },
  };
}
