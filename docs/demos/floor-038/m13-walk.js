// AI-assisted（Claude Code）· 第 38 層 M13 工坊街試走：整合層（選用，由 m8-explore 在 ?view=walk&m13=1｜base 時才載入）。
// 同一個 M3／M8／M10 世界，不另建場景。本檔負責：精簡面板、載入街景美術（m13-street.js，另一位開發者）與失敗退回白盒、
// 美術就緒後隱藏被替換的白盒住宅（m10-town-swap）並重畫陰影、把新增物件碰撞接進 M8 的城區碰撞、街道導覽、A／B 效能量測（&bench=1）。
// M10.SOL 的碰撞一律保留；m13=base 不載入美術、不拆白盒，其餘流程（面板、每幀掛接、量測路線）與 m13=1 相同。
// &art=14｜15｜16（只在 m13=city）：全城量體建好後再載入 M14–M16 美術疊加（m14-art.js／m14-geo.js）；失敗只卸那一層。未帶 art 時不載入、流程與輸出不變。
// &bench=load：與 rAF 無關的同步繪製負載檢查（固定路線實走＋固定鏡位 18 張，只看 calls／面數與碰撞，不量幀時間、不算 FPS）。
import { city23 } from './m23-flag.js';
export async function initStreet(api, ex) {
  const { M8, M10, W2, renderer } = api, C = ex.m13, q = api.query, city = C.mode === 'city' && !!C.city, art = C.mode === '1' || city, bench = q.get('bench') === '1', load = q.get('bench') === 'load';
  const CM = city ? await import('./m135-walk.js') : null; // M13.5 全城試作：只在 m13=city 時載入
  const AL = city ? C.art || 0 : 0; // M14–M16 美術疊加（&art=14｜15｜16）：0＝未帶，以下 art 分支全不執行、m14-*.js 不載入
  let CT = null, AT = null, artNote = '';
  const { fromC, toC } = W2, [SU, SV] = C.start, END_U = 219, WALK = M8.WALK.walk;
  const $ = (id) => document.getElementById(id), msgOf = (e) => String(e && e.message ? e.message : e);
  const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const uvNow = () => { const s = ex.st, fly = s.mode === 'fly'; return toC(fly ? s.fx : s.x, fly ? s.fn : s.n); };
  const within = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`${what}逾時（${ms / 1000} 秒）`)), ms))]);

  // ---------------------------------------------------------------- 導覽路線（與手動相同的碰撞；以步行速度走）
  const uvs = (a) => a.map(([u, v]) => fromC(u, v));
  for (const t of [
    { id: 'm13-street', name: '工坊街：街口→小廣場→街尾', pts: uvs([[SU, SV], [198, SV], [198, 186], [198, SV], [END_U, SV]]) },
    { id: 'm13-bench', name: `工坊街效能路線（u ${SU}→${END_U}）`, pts: uvs([[SU, SV], [END_U, SV]]) },
  ]) if (!M8.EXTRA.tours.some((o) => o.id === t.id)) M8.EXTRA.tours.push(t);

  // ---------------------------------------------------------------- 面板（精簡時隱藏 M8 的大型開發列；可切回完整控制）
  document.head.append(el('style', { textContent: `
#m13 { position: fixed; left: 10px; top: 10px; z-index: 12; padding: 6px 9px; max-width: min(340px, calc(100vw - 20px)); font-size: 12px; line-height: 1.5; }
#m13 .t { display: flex; align-items: center; gap: 8px; } #m13 .t b { color: var(--gold); letter-spacing: 0.12em; font-size: 13px; margin-right: auto; }
#m13 .r { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
#m13 button, #m13 a { height: 26px; line-height: 24px; padding: 0 8px; border: 1px solid var(--line); border-radius: 6px; background: rgba(255, 255, 255, 0.06); cursor: pointer; font: inherit; color: var(--ink); text-decoration: none; white-space: nowrap; }
#m13 button:hover, #m13 a:hover, #m13 button:focus-visible { border-color: var(--gold); outline: none; }
#m13 .s, #m13 .h { color: var(--dim); font-size: 11.5px; margin-top: 3px; } #m13 .s.bad { color: #ff9c88; font-weight: 600; } #m13 .s.warn { color: #ffd596; }
body.m13-min #m8-bar, body.m13-min #m8-help, body.m13-min #m8-status { display: none; }
body.m13-min #m8-toast { top: auto; bottom: 18px; }
body:not(.m13-min) #m13 { left: auto; right: 10px; top: 50%; transform: translateY(-50%); } body:not(.m13-min) #m13:not(.city) > :not(.t) { display: none; }
#m13-bench { position: fixed; right: 10px; bottom: 56px; z-index: 13; width: min(470px, calc(100vw - 20px)); max-height: calc(100vh - 76px); overflow: auto; padding: 8px 10px; font: 11.5px/1.6 ui-monospace, Consolas, "Noto Sans TC", monospace; white-space: pre-wrap; -webkit-user-select: text; user-select: text; }
@media (pointer: coarse) { #m13 button, #m13 a { height: 34px; line-height: 32px; } }` }));
  const btn = (text, title, fn) => { const b = el('button', { type: 'button', textContent: text, title }); b.onclick = () => { fn(); b.blur(); }; return b; };
  const goPlaza = () => { const p = fromC(198, 177.5); ex.endTour(''); const ok = ex.placeWalk(p[0], p[1]); ex.setPose(W2.bearingTo(p, fromC(198, 186)), 0); ex.setMode('walk'); if (ok) ex.toast('小廣場入口：往前走進廣場'); };
  const guide = () => { if (ex.tour()) ex.endTour('已停止導覽'); else ex.startTour('m13-street', { speed: 4 }); };
  const bToggle = btn('完整控制', '顯示／收起原本的開發控制列（視點、飛行、開發圖層…）', () => { const min = document.body.classList.toggle('m13-min'); bToggle.textContent = min ? '完整控制' : '精簡'; });
  const bGuide = btn('▶ 導覽', '沿街自動慢走：街口→小廣場→街尾；按 WASD 隨時接管，Shift 加速', guide);
  const sLine = el('div', { className: 's' });
  const link = (text, mode) => el('a', { href: `?view=walk&m13=${mode}&bench=1`, textContent: text, title: '重新載入並自動量測同一條路線' });
  const panel = city ? el('section', { id: 'm13', className: 'glass city' }) : el('section', { id: 'm13', className: 'glass' }, // 全城模式只給空殼：整套操作列由 m135-walk 填入（不重複導覽、數字與 m13=1 連結）
    el('div', { className: 't' }, el('b', { textContent: '工坊街' }), bToggle),
    sLine,
    el('div', { className: 'r' }, btn('回街口', '回到街口起點（R）', () => ex.m13.home()), btn('小廣場', '跳到小廣場入口', goPlaza), bGuide, btn('返回地形圖', '回全層地形圖（Esc）；再按「步行探索」可回到原位', () => api.exitExplore())),
    el('div', { className: 'h', textContent: api.phone ? '左下搖桿行走・拖曳畫面轉頭・右下「跑步」切換・建物不可進入' : `${api.mobile ? '搖桿' : 'WASD'} 行走・拖曳轉頭・Shift 跑步・R 回街口・建物不可進入` }),
    el('div', { className: 'r' }, el('span', { className: 'h', textContent: '效能比較' }), link('含美術', '1'), link('白盒基準', 'base')));
  panel.setAttribute('aria-label', city ? '科里基昂全城試作操作列' : '工坊街試走');
  if (api.phone) api.phone.sheet.prepend(panel); else $('m8-hud').append(panel); // 手機：放進左上 ☰ 的面板
  document.body.classList.add('m13-min');

  // ---------------------------------------------------------------- 街景美術：載入、驗介面、替換白盒、追加碰撞；任何失敗都退回白盒
  const found = C.ids.filter((id) => M10.SOL.some((s) => s.id === id)), keepYard = M10.SOL.some((s) => s.id === 'h51y');
  let street = null, artErr = '', clearBad = [], hooked = false;
  const setStatus = () => {
    sLine.className = `s${artErr ? ' bad' : clearBad.length ? ' warn' : ''}`;
    sLine.textContent = !art ? '白盒基準（未載入街景美術）' : artErr ? `街景美術載入失敗，保留白盒：${artErr}` : !street ? '街景美術載入中…（白盒可先走）'
      : `街景已載入・替換白盒 ${found.length}/${C.ids.length} 棟${clearBad.length ? `｜⚠ 新增物件擋到淨空帶：${clearBad.join('、')}` : ''}`;
    if (CT) CT.refresh({ err: artErr, loaded: !!street, warn: clearBad });
  };
  function fail(e) { // 載入或執行期失敗：移除美術、還原白盒與陰影，移動不受影響
    if (artErr) return;
    artErr = msgOf(e) || '未知錯誤';
    if (AT) { try { AT.drop(); } catch (e2) { console.warn('[M14] 卸除美術疊加失敗', e2); } AT = null; artNote = '街景美術失敗，一併卸除'; } // 先卸美術疊加（含追加碰撞與工坊街換色），再拆街景
    if (street) street.group.removeFromParent();
    street = null;
    if (CT) CT.drop(); // 全城量體一併移除；town.swap（住宅＋門面的白盒）於下一行整組恢復
    if (C.swap) C.swap.visible = true;
    ex.forceShadow();
    console.warn('[M13] 街景美術失敗，退回白盒', e);
    ex.toast(`街景美術失敗，已退回白盒：${artErr}`, true);
    setStatus();
  }
  function artFail(e) { // M14–M16 美術疊加失敗：只卸這一層，M13.5 全城、街景與碰撞照常（本次 art 結果無效）
    artNote = msgOf(e) || '未知錯誤';
    if (AT) { try { AT.drop(); } catch (e2) { console.warn('[M14] 卸除美術疊加失敗', e2); } AT = null; ex.forceShadow(); }
    console.warn('[M14] 美術疊加失敗，保留 M13.5 全城', e);
    ex.toast(`M${AL} 美術疊加失敗，保留 M13.5 全城：${artNote}`, true);
    if (CT) CT.refresh({});
  }
  const extra = (x, n) => { // 新增物件碰撞（只在街區附近查；M10.SOL 碰撞照舊）
    if (!street) return false;
    const [u, v] = toC(x, n);
    if (u < 140 || u > 250 || v < 130 || v > 235) return false; // 涵蓋 h39–h62 全部街廓（v 130–235）
    try { return !!street.blocked(u, v); } catch (e) { fail(e); return false; }
  };
  async function loadArt() {
    try {
      const mod = await within(import('./m13-street.js'), 60000, '載入 m13-street.js');
      if (typeof mod.buildStreet !== 'function') throw new Error('m13-street.js 沒有匯出 buildStreet');
      const s = await within(mod.buildStreet(api.M10.base ? { ...api, M10: api.M10.base } : api), 90000, 'buildStreet'); // M24：工坊街依原配置的鄰棟與道路建，外觀與已認可的版本完全相同
      if (!s || !s.group || !s.group.isObject3D || typeof s.update !== 'function' || typeof s.blocked !== 'function') throw new Error('buildStreet 回傳值不符介面 { group, update, blocked }');
      s.update(...uvNow());
      for (const [line, pts] of [['主街', [172.5, SV, 178.5].flatMap((v) => Array.from({ length: 143 }, (_, i) => [161 + i * 0.5, v]))], ['岔路', [196.5, 198, 199.5].flatMap((u) => Array.from({ length: 43 }, (_, i) => [u, 175 + i * 0.5]))]]) {
        const hit = pts.find(([u, v]) => s.blocked(u, v));
        if (hit) clearBad.push(`${line} u ${hit[0]}、v ${hit[1]}`);
      }
      const cg = CT ? await within(CT.build(s), 150000, '建立全城量體') : null; // 全城：街景材質就緒後才建；核對地塊一致後才一起掛入
      let at = null;
      if (AL && cg && !artErr) { // M14–M16：全城量體建好後才建；失敗只影響這一層
        try { const mod = await within(import('./m14-art.js'), 60000, '載入 m14-art.js'); at = await within(mod.initArt(api, ex, { level: AL, street: s }), 90000, '建立 M14–M16 美術疊加'); }
        catch (e) { at = null; artFail(e); if (api.m24) { api.planFail(e); return false; } }
      }
      if (artErr) { if (at) at.drop(); return false; }
      ex.town.group.add(s.group); // 掛在 M10 城鎮群組下：只在實景顯示，進出實景時陰影圖各重畫一次
      if (cg) ex.town.group.add(cg);
      if (C.swap) C.swap.visible = false;
      street = s;
      if (CT) CT.update();
      if (!hooked) { hooked = true; const prev = M8.HOOK.city; M8.HOOK.city = (x, n) => prev(x, n) || extra(x, n); }
      if (at) { // 掛在街景碰撞之後（卸除時能原樣還原）；目前位置若被新物件占用，移到最近安全點
        try { ex.town.group.add(at.group); at.attach(); AT = at; if (api.m24) { const M = await import('./m24-build.js'); await M.dress(api, ex, { art: at, street: s }); window.__m24 = { ...window.__m24, state: 'art', ms: api.m24.ms, tris: api.m24.tris }; } preArt(); if (ex.st.mode === 'walk' && at.inside(ex.st.x, ex.st.n)) { ex.safe(); ex.toast('原位置被新增物件占用，已移到最近安全點', true); } }
        catch (e) { AT = at; artFail(e); if (api.m24) { api.planFail(e); return false; } }
        if (AT && cg && api.L25) import('./m25-lod.js').then((m) => m.init25(api, ex, { city: cg })).catch((e) => api.lodFail(e)); // M25 遠近不換模型（lod=0 關閉）
        if (AT && cg && api.M22) { // M22 城外規劃（out=0 關閉）：非同步接手；失敗時帶 out=0 重載回原樣
          window.__m22 = { ...window.__m22, state: 'loading' };
          import('./m22-build.js').then((m) => m.dressOut(api, ex, { art: at })).then((r) => { window.__m22 = r; if (q.get('qa') === '22') import('./m22-qa.js').then((m) => m.runQa22(api, ex)).then((s) => { window.__m22qa = s; }, (e) => { window.__m22qa = { error: String(e && e.stack ? e.stack : e) }; }); }).catch((e) => api.outFail(e));
        }
        if (AT && cg && city23(q)) { // M23 主城與山洞美術（city=0 關閉）：非同步接手，換好之前沿用 M14；失敗時維持 M14 的樣子
          window.__m23 = { state: 'loading' };
          import('./m23-city.js').then((m) => m.dressCity(api, ex, { art: at, city: cg, street: s })).then((r) => { window.__m23 = r; ex.forceShadow(); if (q.get('qa') === '24' && api.m24) import('./m24-qa.js').then((m) => m.runQa24(api, ex)).then((s) => { window.__m24qa = s; }, (e) => { window.__m24qa = { error: msgOf(e) }; }); }, (e) => { window.__m23 = { state: 'fail', error: msgOf(e) }; console.warn('[M23] 主城與山洞美術未啟用，維持 M14', e); });
        }
      }
      try { renderer.compile(api.scene, api.camera); } catch (e) { console.warn('[M13] 預編譯著色器失敗（不影響執行）', e); }
      ex.forceShadow();
      if (ex.st.mode === 'walk' && s.blocked(...uvNow())) { ex.m13.home(true); ex.toast('原位置被街景物件占用，已移回街口', true); }
      setStatus();
      return true;
    } catch (e) { fail(e); if (api.m24) api.planFail(e); return false; } // M24：街景、量體或美術任何一步失敗，都帶 plan=0 重載回舊配置
  }
  setStatus();

  // ---------------------------------------------------------------- 每幀掛接：LOD 更新（畫之前）、導覽鈕狀態與量測（畫完）
  let tourOn = false, B = null;
  const preArt = () => { if (!AT) return; try { const s = ex.st, fly = s.mode === 'fly'; if (api.m24) api.m24.update(fly ? s.fx : s.x, fly ? s.fy : s.eyeY + M8.WALK.eye, -(fly ? s.fn : s.n)); AT.update(fly ? s.fx : s.x, fly ? s.fy : s.eyeY + M8.WALK.eye, -(fly ? s.fn : s.n)); } catch (e) { artFail(e); } };
  const pre = () => { if (street) try { street.update(...uvNow()); if (CT) CT.update(); } catch (e) { fail(e); } preArt(); };
  if (CM) { CT = CM.initCity(api, ex, { panel, bench: bench || load, goPlaza, art: AL, artInfo: () => ({ at: AT, note: artNote }) }); setStatus(); }
  ex.setExt({
    pre,
    post(iv, d) {
      if (B) B(iv, d);
      if (CT) CT.post(iv, d);
      const on = !!ex.tour();
      if (on !== tourOn) { tourOn = on; bGuide.textContent = on ? '■ 停止導覽' : '▶ 導覽'; }
    },
  });
  const ready = art ? loadArt() : Promise.resolve(false);
  if (!bench && !load) { ready.then((ok) => { if (CT) CT.ready(ok); else if (q.get('tour') === 'm13-street' && ex.active) guide(); }); return; }

  // ---------------------------------------------------------------- A／B 效能量測（&bench=1）：暖機 → 暖身走一趟（不計）→ 同一路線以步行速度實走並量測
  const box = el('section', { id: 'm13-bench', className: 'glass' });
  box.setAttribute('role', 'status');
  document.body.append(box);
  const nU = city ? C.city.swap.size : 0; // 全城實際替換白盒的聯集（住宅＋門面）；C.ids 的 12 棟只是其中的工坊街
  const artLine = () => (AL ? [`美術疊加（&art=${AL}）：${AT ? `${AT.label}｜目前提交 ${AT.stats.visible().meshes} 網格／${(AT.stats.visible().tris / 1e3).toFixed(1)}k 面` : `✗ 未啟用（${artNote || '未載入'}）——本次數字不含 M${AL} 美術`}`] : []);
  const label = city ? `全城試作（m13=city${AL ? `&art=${AL}` : ''}）｜實際替換白盒聯集 ${nU} 棟＝住宅 ${C.city.res.length}＋門面 ${nU - C.city.res.length}，其中工坊街 ${C.ids.length} 棟｜沿用工坊街路線與預算` : art ? '含街景美術（m13=1）' : '白盒基準（m13=base）';
  const repl = (off) => (city ? `替換白盒聯集 ${off ? nU : 0}/${nU} 棟（其中工坊街 ${off ? found.length : 0}/${C.ids.length}）` : `替換白盒 ${off ? found.length : 0}/${C.ids.length}`);
  const say = (t) => { box.textContent = `${city ? 'M13.5 全城試作（工坊街路線）' : 'M13 工坊街'}${load ? '繪製負載檢查（同步、非 rAF）' : '效能量測'}｜${label}\n${t}`; };
  const done = (state, text, data) => { B = null; say(text); document.body.dataset.m13Bench = state; window.__m13Bench = { state, mode: C.mode, text, ...data }; };
  say(load ? '等待街景美術就緒…（就緒後同步檢查，分頁不必在前景）' : '等待街景美術就緒…（請保持分頁在前景、不要操作）');
  const okArt = await ready;
  if (art && !okArt) { done('fail', `結果：✗ 無效——街景美術未載入（${artErr}）；白盒與移動保留，未量測。`); return; }
  let bg = document.hidden;
  document.addEventListener('visibilitychange', () => { if (B) bg = true; });
  const atEnd = () => { const [u, v] = uvNow(); return u >= END_U - 1 && Math.abs(v - SV) < 1; };
  const whereNow = () => { const [u, v] = uvNow(); return `u ${u.toFixed(1)}、v ${v.toFixed(1)}`; };
  if (load) { // 等進入實景（有上限：30 秒），再同步跑一次；之後可在主控台以 __m13LoadRun() 重跑
    for (let i = 0; i < 120 && !ex.active; i++) await new Promise((r) => setTimeout(r, 250));
    window.__m13LoadRun = runLoad;
    runLoad();
    return;
  }
  const lap = (speed) => { ex.m13.home(true); return ex.startTour('m13-bench', { speed }); };
  const m = { iv: [], dist: 0, dev: 0, t0: 0, last: null, calls: 0, tris: 0, shN: 0, shCalls: 0, shTris: 0, builds0: 0 };
  let phase = 'settle', next = 'warm', still = 0, tPhase = performance.now();
  ex.m13.home(true);
  say('暖機：等待近景地表與陰影圖穩定…');
  B = (iv, d) => {
    if (document.hidden) bg = true;
    if (phase === 'settle') { // 近景地表建完、沒有陰影重畫，連續 60 幀
      still = ex.patch.job || !ex.patch.ok || d.shadow ? 0 : still + 1;
      if (performance.now() - tPhase > 45000) return done('fail', '結果：✗ 無效——暖機逾時（近景地表或陰影圖 45 秒內未穩定）。');
      if (still < 60) return;
      const run = next === 'run';
      if (!lap(run ? WALK : M8.WALK.run)) return done('fail', `結果：✗ 失敗——路線起點不可站立（${M8.lastWhy()}）。`);
      if (run) Object.assign(m, { t0: performance.now(), last: [ex.st.x, ex.st.n], builds0: ex.patch.builds });
      phase = next;
      say(run ? `量測中：以步行速度 ${WALK} m/s 實走 u ${SU}→${END_U}、v ${SV}…（請勿操作或切換分頁）` : '暖身：先走一趟同一路線（不計入）…');
    } else if (phase === 'warm') {
      if (ex.tour()) return;
      if (!atEnd()) return done('fail', `結果：✗ 失敗——暖身走未到終點，停在 ${whereNow()}（${M8.lastWhy() || '手動接管'}）。`);
      ex.m13.home(true); phase = 'settle'; next = 'run'; still = 0; tPhase = performance.now();
      say('暖機：回到起點，等待穩定…');
    } else if (phase === 'run') {
      const s = ex.st;
      m.iv.push(iv); m.dist += Math.hypot(s.x - m.last[0], s.n - m.last[1]); m.last = [s.x, s.n]; m.dev = Math.max(m.dev, Math.abs(uvNow()[1] - SV));
      if (d.shadow) { m.shN++; m.shCalls = Math.max(m.shCalls, d.calls); m.shTris = Math.max(m.shTris, d.tris); } else { m.calls = Math.max(m.calls, d.calls); m.tris = Math.max(m.tris, d.tris); }
      if (!ex.tour()) finish();
    }
  };
  function finish() {
    const secs = (performance.now() - m.t0) / 1000, sorted = [...m.iv].sort((a, c) => a - c), k = sorted.length, sum = sorted.reduce((a, c) => a + c, 0) || 1;
    const fin = atEnd(), speed = m.dist / Math.max(0.001, secs), slow = m.iv.filter((v) => v > 33).length, builds = ex.patch.builds - m.builds0, BG = api.BUDGET;
    const swapOff = !!(C.swap && !C.swap.visible), artOn = art && !!street && !artErr, within2 = m.calls <= BG.calls && m.tris <= BG.tris, bad = [], note = [];
    let meshes = 0;
    if (street) street.group.traverse((o) => { if (o.isMesh) meshes++; });
    if (!fin) bad.push(`未走完，停在 ${whereNow()}（${M8.lastWhy() || '手動接管或中斷'}）`);
    if (bg) bad.push('分頁曾在背景（rAF 被節流，幀時間不可信）');
    if (fin && (m.dist < END_U - SU - 1.5 || m.dist > END_U - SU + 1.5)) bad.push(`實走距離異常（預期約 ${END_U - SU} m）`);
    if (speed > WALK * 1.06) bad.push('平均速度高於步行（量測中按了 Shift 或手動介入）');
    if (k < 60) bad.push('樣本不足 60 幀');
    if (art && !artOn) bad.push(`街景美術未啟用（${artErr || '未載入'}）`);
    if (art && (found.length !== C.ids.length || !swapOff)) bad.push(`被替換的白盒未全數隱藏（${repl(swapOff)}）`);
    if (AL && !AT) bad.push(`網址帶 art=${AL} 但美術疊加未啟用（${artNote || '未載入'}）`);
    if (clearBad.length) note.push(`新增物件碰撞擋到淨空帶：${clearBad.join('、')}`);
    if (m.dev > 0.3) note.push(`路線被擠偏（最大橫偏 ${m.dev.toFixed(2)} m，曾沿邊滑動）`);
    if (m.shN) note.push(`量測中有 ${m.shN} 幀重畫陰影圖（已自穩態峰值排除，仍計入幀時間）`);
    if (builds) note.push(`量測中近景地表重建 ${builds} 次（分幀進行，計入幀時間）`);
    const verdict = bad.length ? `✗ 無效／失敗——${bad.join('；')}`
      : art ? (within2 ? `✓ 通過——量測有效，穩態未超過 ${BG.calls} calls／${BG.tris / 1e6} M 面` : `✗ 超出預算——量測有效，但穩態超過 ${BG.calls} calls／${BG.tris / 1e6} M 面`)
        : `● 基準量測有效（穩態${within2 ? '未超過' : ' ⚠ 已超過'} ${BG.calls} calls／${BG.tris / 1e6} M 面）`;
    const sf = ex.shadowFrame, cv = renderer.domElement, f1 = (v) => v.toFixed(1);
    const data = { valid: !bad.length, pass: !bad.length && within2, completed: fin, dist: m.dist, secs, frames: k, fpsAvg: (1000 * k) / sum, fpsMin: k ? 1000 / sorted[k - 1] : 0, median: k ? sorted[k >> 1] : 0, p95: k ? sorted[Math.max(0, Math.ceil(0.95 * k) - 1)] : 0, over33: slow,
      steady: { calls: m.calls, tris: m.tris }, shadowFrame: { calls: sf.calls, tris: sf.tris, n: sf.n, during: m.shN }, viewport: [innerWidth, innerHeight], dpr: renderer.getPixelRatio(), deviceDpr: devicePixelRatio, art: artOn, artLevel: AT ? AL : 0, replaced: swapOff ? found.length : 0, replacedUnion: city ? (swapOff ? nU : 0) : null, background: bg, bad, note };
    done(bad.length ? 'fail' : 'done', [
      `結果：${verdict}`,
      `路線：u ${SU}→${END_U}、v ${SV}（實際地面、既有碰撞、rAF 牆鐘）｜走完：${fin ? '是' : '否'}`,
      `實走 ${m.dist.toFixed(1)} m／${f1(secs)} 秒（${speed.toFixed(2)} m/s）｜最大橫偏 ${m.dev.toFixed(2)} m`,
      `FPS：平均 ${f1(data.fpsAvg)}｜最低 ${f1(data.fpsMin)}（最長幀 ${k ? f1(sorted[k - 1]) : '—'} ms）｜${k} 幀（FPS 無門檻，供 A／B 對照）`,
      `幀時間：中位 ${f1(data.median)} ms｜P95 ${f1(data.p95)} ms｜超過 33 ms：${slow} 幀`,
      `穩態峰值：calls ${m.calls}／${BG.calls}｜面 ${(m.tris / 1e6).toFixed(3)} M／${BG.tris / 1e6} M`,
      `陰影重畫幀（另計）：calls ${sf.calls}｜面 ${(sf.tris / 1e6).toFixed(3)} M（進場後共 ${sf.n} 次；量測中 ${m.shN} 幀）`,
      `視窗：${innerWidth}×${innerHeight}｜繪製 DPR ${renderer.getPixelRatio()}（裝置 ${devicePixelRatio}）｜畫布 ${cv.width}×${cv.height}`,
      art ? `美術：${artOn ? '已載入' : `未啟用（${artErr || '未載入'}）`}｜網格 ${meshes} 個｜${repl(swapOff)}（院落 h51y ${keepYard ? '保留' : '不存在'}）｜新增物件碰撞${hooked && street ? '啟用' : '未啟用'}｜M10 量體碰撞全數保留`
        : `美術：未載入（基準）｜白盒量體 ${found.length}/${C.ids.length} 棟照常顯示｜同一世界、同一路線與相機`,
      ...artLine(),
      `背景分頁：${bg ? '是' : '否'}${note.length ? `\n備註：${note.join('；')}` : ''}`,
      `對照：?view=walk&m13=${art ? 'base' : '1'}&bench=1（請用同一視窗大小）`,
    ].join('\n'), data);
  }

  // ---------------------------------------------------------------- 繪製負載檢查（&bench=load）：不依賴 rAF，同步實走＋固定鏡位取樣
  // 路線：u 171→219（v 175.5，每 8 m 一張、同方位、仰角 2°）→ 回 u 198 → 廣場 v 186、193 → 回街 → u 164；另加回望／側望 10 張與陰影重畫 1 張。
  // 每段的步數與張數都有固定上限，不會卡住；結束時一律回街口並還原視角。只記 renderer.info 的 calls／面數，不量時間。
  function runLoad() {
    const LB = { calls: 120, tris: 1.2e6 }, cv = renderer.domElement, gl = renderer.getContext(), s = ex.st, NEED = { straight: 7, look: 10, shadow: 1 };
    const mk = () => ({ n: 0, calls: 0, tris: 0, cAt: '', tAt: '' }), P = { straight: mk(), look: mk(), shadow: mk() };
    const bad = [], note = [], blocks = [], builds0 = ex.patch.builds, flush = () => { try { gl.finish(); } catch (e) { /* 僅為同步 GPU，失敗不影響計數 */ } };
    let dist = 0, want = 0;
    if (!ex.active) return done('fail', '結果：✗ 無效——尚未進入步行實景（30 秒內未就緒），未檢查。');
    if (gl.isContextLost()) return done('fail', '結果：✗ 無效——WebGL context 已遺失，未檢查。');
    if (!(cv.width > 1 && cv.height > 1 && innerWidth > 1 && innerHeight > 1)) return done('fail', `結果：✗ 無效——畫布或視窗大小為 0（畫布 ${cv.width}×${cv.height}、視窗 ${innerWidth}×${innerHeight}），視錐裁切不可信，未檢查。請還原視窗後重新載入。`);
    const shot = (kind, az, tag) => { // 固定鏡位畫一張：步行眼高、指定方位、仰角 2°
      s.eyeY = s.y; ex.setPose(az, 2); pre();
      const d = ex.draw(true), r = P[d.shadow ? 'shadow' : kind], at = `${whereNow()}・${tag}`;
      r.n++;
      if (d.calls > r.calls) { r.calls = d.calls; r.cAt = at; }
      if (d.tris > r.tris) { r.tris = d.tris; r.tAt = at; }
    };
    const go = (u, v, every, az) => { // 以 ≤ 0.4 m 小步實走到 (u, v)（與手動相同的碰撞）；every＞0 時每走 every 公尺取一張直線樣本
      const t = fromC(u, v), len = Math.hypot(t[0] - s.x, t[1] - s.n);
      let since = 0;
      want += len;
      for (let i = Math.ceil(len / 0.4) + 6; i > 0; i--) {
        const dx = t[0] - s.x, dn = t[1] - s.n, r = Math.hypot(dx, dn);
        if (r < 0.02) break;
        const stp = Math.min(0.4, r), mv = ex.moveWalk((dx / r) * stp, (dn / r) * stp);
        if (mv < 0.01) break;
        dist += mv; since += mv;
        if (every && since >= every - 0.05) { since = 0; shot('straight', az, '直線'); }
      }
      const dx = t[0] - s.x, dn = t[1] - s.n, r = Math.hypot(dx, dn);
      if (r <= 0.5) return;
      const [bu, bv] = toC(s.x + (dx / r) * 0.4, s.n + (dn / r) * 0.4);
      let prop = false;
      try { prop = !!(street && street.blocked(bu, bv)); } catch (e) { fail(e); }
      blocks.push(`${whereNow()} → 目標 u ${u}、v ${v}（還差 ${r.toFixed(1)} m）：${prop ? '新增街景物件碰撞' : `既有碰撞／地形（${M8.lastWhy() || '原因不明'}）`}`);
      if (!ex.placeWalk(t[0], t[1], null, true)) note.push(`受阻後無法直接放到 u ${u}、v ${v}，後續鏡位改在最近安全點`); // 受阻已判失敗；跳到該段終點讓其餘鏡位仍可對照
    };
    try {
      ex.stop(); ex.m13.home(true);
      const p0 = fromC(SU, SV), az = W2.bearingTo(p0, fromC(END_U, SV)), azP = W2.bearingTo(fromC(198, SV), fromC(198, 193));
      if (Math.hypot(s.x - p0[0], s.n - p0[1]) > 0.5) bad.push(`街口起點不可站立，落在 ${whereNow()}（${M8.lastWhy() || '原因不明'}）`);
      else {
        s.eyeY = s.y; ex.setPose(az, 2); pre(); ex.draw(true); flush(); // 暖機一張（不計）：編譯著色器、建好近景地表
        ex.forceShadow(); shot('shadow', az, '街口');
        shot('straight', az, '直線'); go(END_U, SV, 8, az);
        shot('look', az + 180, '街尾回望');
        go(208.5, SV); shot('look', az + 180, '回程');
        go(198, SV); shot('look', azP, '岔口望廣場');
        go(198, 186); shot('look', azP, '廣場前望'); shot('look', azP - 90, '廣場側望 −90°'); shot('look', azP + 90, '廣場側望 +90°');
        go(198, 193); shot('look', azP, '廣場底'); shot('look', azP + 180, '廣場底回望街道');
        go(198, SV); shot('look', az + 180, '岔口望街口');
        go(164, SV); shot('look', az, '街口外回望整條街');
        flush();
      }
    } catch (e) { bad.push(`檢查中發生例外：${msgOf(e)}`); console.warn('[M13] 繪製負載檢查例外', e); }
    try { ex.stop(); ex.m13.home(true); pre(); ex.draw(true); } catch (e) { note.push(`還原街口失敗：${msgOf(e)}`); } // 還原街口起點與視角；操作照常
    const swapOff = !!(C.swap && !C.swap.visible), artOn = art && !!street && !artErr, builds = ex.patch.builds - builds0;
    const calls = Math.max(P.straight.calls, P.look.calls), tris = Math.max(P.straight.tris, P.look.tris), inB = calls <= LB.calls && tris <= LB.tris;
    if (gl.isContextLost()) bad.push('WebGL context 在檢查中遺失');
    if (art && !artOn) bad.push(`街景美術未啟用（${artErr || '未載入'}）`);
    if (art && (found.length !== C.ids.length || !swapOff)) bad.push(`被替換的白盒未全數隱藏（${repl(swapOff)}）`);
    if (AL && !AT) bad.push(`網址帶 art=${AL} 但美術疊加未啟用（${artNote || '未載入'}）`);
    if (blocks.length) bad.push(`路線受阻 ${blocks.length} 處`);
    else if (!bad.length && Math.abs(dist - want) > 1.5) bad.push(`實走距離異常（${dist.toFixed(1)} m，預期 ${want.toFixed(1)} m）`);
    for (const k in NEED) if (!bad.length && P[k].n !== NEED[k]) bad.push(`${k} 取樣 ${P[k].n} 張，預期 ${NEED[k]} 張`);
    if (P.shadow.calls > LB.calls || P.shadow.tris > LB.tris) note.push('陰影重畫那一張超過穩態預算（另計，不列入判定）');
    if (builds) note.push(`檢查中近景地表同步重建 ${builds} 次`);
    const M = (v) => (v / 1e6).toFixed(3), row = (r, gate) => `${r.n} 張｜calls ${r.calls}${gate ? `／${LB.calls}` : ''}｜面 ${M(r.tris)} M${gate ? `／${LB.tris / 1e6} M` : ''}${r.n ? `\n    峰值位置：calls＠${r.cAt}；面＠${r.tAt}` : ''}`;
    const verdict = bad.length ? `✗ 無效／失敗——${bad.join('；')}` : inB ? `✓ 通過——${art ? '' : '（白盒基準）'}峰值 calls ${calls}／${LB.calls}、面 ${M(tris)} M／${LB.tris / 1e6} M` : `✗ 超出預算——${art ? '' : '（白盒基準）'}峰值 calls ${calls}／${LB.calls}、面 ${M(tris)} M／${LB.tris / 1e6} M`;
    done(bad.length ? 'fail' : 'done', [
      `結果：${verdict}`,
      `方式：同步 ex.draw(true) 實際繪製、renderer.info 計數；與 rAF 無關，不量幀時間、不代表 FPS（FPS 請用 &bench=1）`,
      `移動：實走 ${dist.toFixed(1)} m／預期 ${want.toFixed(1)} m（ex.moveWalk 小步、既有＋新增碰撞）｜受阻 ${blocks.length} 處${blocks.map((t) => `\n  ⛔ ${t}`).join('')}`,
      `直線（u ${SU}→${END_U} 每 8 m、同方位、仰角 2°）：${row(P.straight, true)}`,
      `回望／側望／廣場：${row(P.look, true)}`,
      `陰影重畫（另計）：${row(P.shadow, false)}`,
      `畫布 ${cv.width}×${cv.height}｜視窗 ${innerWidth}×${innerHeight}｜繪製 DPR ${renderer.getPixelRatio()}（裝置 ${devicePixelRatio}）｜分頁隱藏：${document.hidden ? '是' : '否'}（不影響本檢查）`,
      art ? `美術：${artOn ? '已載入' : `未啟用（${artErr || '未載入'}）`}｜${repl(swapOff)}｜淨空帶：${clearBad.length ? `⚠ 被新增物件擋到——${clearBad.join('、')}` : '無阻擋'}`
        : `美術：未載入（基準）｜白盒量體 ${found.length}/${C.ids.length} 棟照常顯示｜淨空帶：未檢查（無新增物件）`,
      ...artLine(),
      `${note.length ? `備註：${note.join('；')}\n` : ''}對照：?view=walk&m13=${art ? 'base' : '1'}&bench=load（請用同一視窗大小；重跑：主控台 __m13LoadRun()）`,
    ].join('\n'), { kind: 'load', valid: !bad.length, pass: !bad.length && inB, dist, want, blocks, peaks: P, steady: { calls, tris }, budget: LB, canvas: [cv.width, cv.height], viewport: [innerWidth, innerHeight], dpr: renderer.getPixelRatio(), art: artOn, artLevel: AT ? AL : 0, replaced: swapOff ? found.length : 0, replacedUnion: city ? (swapOff ? nU : 0) : null, clearBad: [...clearBad], hidden: document.hidden, bad, note });
  }
}
