// 載入畫面：說出正在做哪一步、這一步完成幾個。數字都是真的數出來的，不用估的百分比；做完一項才加一。不依賴 three.js，供測試直接使用。
export const STEPS = { files: '下載模型', build: '搭建場景', paint: '送出貼圖', draw: '準備畫面' };
const ORDER = Object.keys(STEPS);

/** el：#loading；wait：讓瀏覽器把字畫出來再往下做（分頁在背景時不畫，0.1 秒後照樣繼續） */
export function createLoading(el, { wait = () => new Promise((go) => { const t = setTimeout(go, 100); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); go(); })); }) } = {}) {
  let step = null, done = 0, total = 0, note = '', stuck = 0, got = 0, busy = false, quiet = false, timer = 0;
  const paint = () => {
    const n = ORDER.indexOf(step) + 1, bar = el.querySelector('progress'), count = total ? `　${done}/${total}` : '';
    el.querySelector('b').textContent = STEPS[step] + count;
    const more = [note, (step === 'files' || busy) && got >= 1e5 && `已收到 ${(got / 1e6).toFixed(1)} MB`, quiet && '網路比較慢，還在等資料'].filter(Boolean).join('，');
    el.querySelector('small').textContent = stuck ? `有 ${stuck} 個檔案沒有下載完，請檢查網路後再試一次。遊戲進度不受影響。` : `第 ${n} 步，共 ${ORDER.length} 步${more ? `：${more}` : ''}`;
    const again = el.querySelector('button'); if (again && again.hidden !== !stuck) { again.hidden = !stuck; if (stuck) again.focus(); }
    if (total) { bar.max = total; bar.value = done; } else bar.removeAttribute('value');
  };
  return {
    get now() { return { step, done, total, note }; },
    begin(name, count = 0, text = '') { step = name; done = 0; total = count; note = text; paint(); return wait(); },
    /** 這一步已經完成幾個（只往前，不倒退） */
    at(n) { done = Math.max(done, Math.min(n, total)); paint(); },
    one() { this.at(done + 1); },
    count(n, all) { total = all; done = n; paint(); },
    /** 接下來要做的一項；前一項到這裡算完成 */
    async next(text) { if (note) this.one(); note = text; paint(); await wait(); },
    /** 有 n 個必要的檔案下載不到，等玩家按「再試一次」；0 是又開始下載了 */
    stuck(n) { stuck = n; quiet = false; if (step) paint(); },
    /** 收到的位元組與還在下載的檔案數。slow 毫秒沒有新資料就說網路慢 */
    bytes(sum, active, slow = 8000) {
      const was = [quiet, (got / 1e6).toFixed(1)].join(); got = sum; busy = active > 0; quiet = false; clearTimeout(timer);
      if (busy) timer = setTimeout(() => { quiet = true; if (step) paint(); }, slow);
      if (step && [quiet, (got / 1e6).toFixed(1)].join() !== was) paint();
    },
    /** 少一個要等的（可以沒有的檔案沒有下載到） */
    less() { total--; paint(); },
    say(text) { note = text; paint(); return wait(); },
    end() { clearTimeout(timer); step = null; el.remove(); },
  };
}

/**
 * 進場前先把看得到的東西的著色器編好，不等到第一個畫面才一次編完（那時畫面會停住不動）。
 * compile(o)：開始編 o 的著色器（顯示卡在背景做）；programs()：目前全部的著色器程式；at(幾個好了, 共幾個)。limit 毫秒還沒好就不等了
 */
export async function warmShaders({ list, compile, programs, at, sleep = (ms) => new Promise((go) => setTimeout(go, ms)), now = () => performance.now(), limit = 180000 }) {
  const seen = new Set(), t0 = now();
  for (const o of list) for (const m of [o.material].flat()) {
    const key = [m.uuid, o.isInstancedMesh, !!o.instanceColor, o.isSkinnedMesh, !!o.morphTargetInfluences, o.receiveShadow, !!o.geometry?.attributes.color, !!o.geometry?.attributes.tangent].join();
    if (!seen.has(key)) { seen.add(key); compile(o); }
  }
  for (;;) {
    const all = programs(), ready = all.filter((p) => p.isReady()).length;
    at(ready, all.length);
    if (ready === all.length || now() - t0 > limit) return ready === all.length;
    await sleep(50);
  }
}

/** 看得到的東西用到的貼圖，一張一張先送進顯示卡：第一個畫面才一次送完的話會停住。每 40 毫秒讓載入畫面更新一次 */
export async function sendTextures({ list, send, at, wait, now = () => performance.now() }) {
  const all = new Set();
  for (const o of list) for (const m of [o.material].flat()) for (const v of [...Object.values(m), ...Object.values(m.uniforms ?? {}).map((u) => u?.value)]) if (v?.isTexture && !v.isRenderTargetTexture && v.image) all.add(v);
  let n = 0, t = now(); at(0, all.size);
  for (const x of all) { send(x); n++; if (now() - t > 40) { at(n, all.size); await wait(); t = now(); } }
  at(n, all.size); return n;
}
