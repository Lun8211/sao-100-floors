// AI-assisted（Claude Code）· 第 38 層 M13.5 全城試作：整合層（只在 ?view=walk&m13=city 時由 m13-walk 載入）。
// 介面：initCity(api, ex, { panel, bench }) → { build(street), update(), post(iv, d), drop(), refresh(o), ready(ok), hook }。
// 本檔不建模型：住宅／門面量體全由 m135-city.js 的 buildCity 產生；工坊街仍是 m13-street 的原物件。碰撞照舊（M10.SOL＋街景道具）。
// 清單來自 m8-explore 的 ex.m13.city：res＝本檔住宅（含工坊街 12 棟）、ex.m13.ids＝固定 12 棟、swap＝住宅＋門面聯集（只供拆白盒）。
// 同一地塊同時只有一種外觀：工坊街高細節（m13-near）開啟時 buildCity 不畫那 12 棟；關閉時由 buildCity 接手，原 m13-far 量體在全城模式一律停用。
const STREET0 = { on: 120, off: 140 }; // 全城版工坊街高細節的開／關距離（m，含遲滯）；獨立版 m13=1 仍用 m13-street 內的 170／190
const VPS_ART = [['g-stone', '石門'], ['w-mouth', '林口']], TOURS_ART = [['entry', '石門→林口→主城（全程約 1.5 km）'], ['approach', '林口→初見（下山道）']]; // 只在 &art=14｜15｜16 時加進操作列
const ART_W14 = [['0', '原樣'], ['color', '配色'], ['life', '生活'], ['both', '兩者'], ['dense', '加密']], ART_N15 = [['all', '全部'], ['rock', '只岩'], ['veg', '只植']];
const VPS = [['w-city', '初見'], ['c-gate', '城門'], ['c-main', '主街'], ['c-t1', '一階'], ['c-old', '老街'], ['c-top', '最高階地']];
const TOURS = [['entry', '林口→初見'], ['town-loop', '城鎮環線'], ['town-top', '上最高階地'], ['m13-street', '工坊街']];

import { city23 } from './m23-flag.js';
export function initCity(api, ex, host) {
  const { M8, W2 } = api, STREET = api.M10.PLAN ? { on: 58, off: 70 } : STREET0, C = ex.m13, K = C.city, q = api.query, nRes = K.res.length, nSwap = K.swap.size;
  const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const btn = (text, title, fn) => { const b = el('button', { type: 'button', textContent: text, title }); b.onclick = () => { fn(); b.blur(); }; return b; };
  let S25 = null, H = null, dead = false, stOn = false, nearG = null, farG = null, state = 'loading', why = '', frameFn = null, uiTs = 0, last = { calls: 0, tris: 0 };
  const ivs = [], COLS = [[174, 189], [192, 207], [209, 222]]; let colOn = 0; // 工坊街三列住宅的 u 範圍（m13-street 的 a／b／c 分區）

  // ---------------------------------------------------------------- 建立（不掛入場景；由 m13-walk 在街景與全城都成功後一起掛）
  async function build(street) {
    const mats = {};
    street.group.traverse((o) => { for (const m of [].concat(o.material || [])) if (m && m.name && !mats[m.name]) mats[m.name] = m; }); // 沿用街景的具名材質，不重載貼圖
    const mod = await import('./m135-city.js');
    if (typeof mod.buildCity !== 'function') throw new Error('m135-city.js 沒有匯出 buildCity');
    const c = await mod.buildCity(api, { ids: K.res, m13: C.ids, mats, near: q.get('near'), art: host.art || 0, c23: city23(q) }); // c23：中景級用到整條進城路（m23-flag，city=0 關閉）。以下同前： // near 缺省（null）＝自動名額；art＝0 時量體與配色完全同 M13.5
    if (dead) throw new Error('全城量體建立完成前已退回白盒');
    if (!c || !c.group || !c.group.isObject3D || typeof c.update !== 'function' || !c.stats) throw new Error('buildCity 回傳值不符介面 { group, update, stats, label }');
    const fac = c.stats.shops + c.stats.named, ng = street.group.getObjectByName('m13-near'), fg = street.group.getObjectByName('m13-far');
    if (c.stats.res !== nRes) throw new Error(`住宅清單不一致：選定 ${nRes} 棟、實建 ${c.stats.res} 棟`);
    if (fac !== nSwap - nRes) throw new Error(`門面清單不一致：拆白盒 ${nSwap - nRes} 棟、實建 ${fac} 棟`);
    if (!C.swap) throw new Error('town.swap 不存在，無法切換白盒');
    if (!ng) throw new Error('街景缺少 m13-near 群組，無法判斷工坊街顯示狀態');
    if (api.L25) try { S25 = await (await import('./m25-street.js')).street25(api.THREE, ng); api.st25 = S25; } catch (e) { api.lodFail(e); await new Promise(() => {}); } // M25：工坊街不再整排換模型；失敗帶 lod=0 重載，不往下走（否則會被當成 M24 失敗）
    nearG = ng; farG = fg || null; H = c; state = 'ok';
    return c.group;
  }
  function drop() { // 任一失敗：移除全城量體（白盒與碰撞由 m13-walk 的 fail 恢復）
    dead = true; frameFn = null;
    if (H) H.group.removeFromParent();
    H = null; nearG = farG = null; stOn = false;
  }

  // ---------------------------------------------------------------- 每幀（畫之前）：用當幀位置與已更新的投影矩陣
  function update() {
    if (!H || !ex.active) return;
    const s = ex.st, fly = s.mode === 'fly', x = fly ? s.fx : s.x, n = fly ? s.fn : s.n, y = fly ? s.fy : s.eyeY + M8.WALK.eye, cam = api.camera, asp = innerWidth / innerHeight;
    if (Number.isFinite(asp) && asp > 0 && (cam.aspect !== asp || cam.fov !== M8.WALK.fov)) { cam.aspect = asp; cam.fov = M8.WALK.fov; cam.updateProjectionMatrix(); } // 與 ex.draw 相同的條件，避免首幀／改尺寸沿用舊投影
    const [u, v] = W2.toC(x, n), d = Math.hypot(Math.max(161 - u, 0, u - 232), Math.max(140 - v, 0, v - 232));
    stOn = stOn ? d < STREET.off : d < STREET.on;
    if (S25) { nearG.visible = true; if (farG) farG.visible = false; H.update(u, v, { x, n, y, yaw: s.yaw, pitch: s.pitch }, false, 7); S25.update(H.cam, H.fr, d); return; }
    let mask = stOn ? 7 : 0;
    if (stOn && api.M10.PLAN) { // M24：密集街區裡只在走進工坊街時三列全開；從旁邊的巷子經過時，只開鏡頭 14 m 內的那一列，其餘由全城量體接手（同一批房子的低一級外觀）
      const inSt = u > 158 && u < 235 && v > 167 && v < 200;
      colOn = inSt ? 7 : COLS.reduce((m, [a, b], i) => { const e = Math.hypot(Math.max(a - u, 0, u - b), Math.max(137 - v, 0, v - 230)); return e < ((colOn >> i) & 1 ? 20 : 14) ? m | (1 << i) : m; }, 0); mask = colOn;
      for (const m of nearG.children) { const t = /^m13-([abc])-/.exec(m.name); if (t) m.visible = !!((mask >> 'abc'.indexOf(t[1])) & 1); }
    }
    nearG.visible = stOn; // 覆寫 m13-street 的 170／190 判斷（它剛在同一幀更新過）
    if (farG) farG.visible = false; // 12 棟遠景改由 buildCity 的街廓負責，避免疊屋
    H.update(u, v, { x, n, y, yaw: s.yaw, pitch: s.pitch }, stOn, mask);
  }

  // ---------------------------------------------------------------- 操作列（全城模式唯一的一套；m13-walk 只給 #m13.city 空殼）
  // 標題列常駐（名稱、住宅＋門面數、導覽中的停止鈕、完整控制、展開／收起）；其餘可收合。手機、bench 預設收起，導覽開始時自動收起、結束後還原。
  document.head.append(el('style', { textContent: `
#m13.city { max-width: min(330px, calc(100vw - 20px)); }
#m13.city .t { flex-wrap: wrap; gap: 4px 6px; }
#m13.city .n { display: flex; flex-direction: column; margin-right: auto; line-height: 1.35; } #m13.city .n span { color: var(--dim); font-size: 11.5px; }
#m13.city.fold > #m135, #m13.city.fold > .s:not(.bad):not(.warn) { display: none; }
#m13.city button[aria-pressed="true"] { border-color: var(--gold); color: var(--gold); }
#m135 { margin-top: 5px; border-top: 1px solid var(--line); padding-top: 1px; max-height: 52vh; overflow: auto; }
#m135 .r > .h { margin-top: 0; align-self: center; min-width: 2.4em; }
#m135 summary { cursor: pointer; color: var(--dim); font-size: 11.5px; margin-top: 4px; }
#m135 select { height: 26px; flex: 1; min-width: 0; border: 1px solid var(--line); border-radius: 6px; background: rgba(20, 20, 20, 0.6); color: var(--ink); font: inherit; }
#m135 pre { margin: 3px 0 0; font: 11px/1.5 ui-monospace, Consolas, "Noto Sans TC", monospace; white-space: pre-wrap; color: var(--dim); -webkit-user-select: text; user-select: text; }
@media (pointer: coarse) { #m135 { max-height: 38vh; } #m135 select { height: 34px; } }` }));
  const P = host.panel, nFac = nSwap - nRes, nOwn = K.res.filter((id) => C.ids.includes(id)).length;
  let fold = false, autoFold = false, tourOn = false, warn = [];
  const reload = (n) => { const p = ex.urlParams(); p.set('m13', 'city'); p.set('count', n); p.delete('near'); location.search = `?${p}`; }; // 換規模＝帶目前位置重載
  const go = (id) => { if (M8.viewOf(id)) ex.goView(id); else ex.toast(`找不到視點 ${id}`, true); };
  const ART = host.art || 0, artInfo = () => (host.artInfo ? host.artInfo() : { at: null, note: '' });
  const reArt = (set) => { const p = ex.urlParams(); p.set('m13', 'city'); p.set('count', K.want); for (const [k, v] of Object.entries(set)) { if (v === null) p.delete(k); else p.set(k, v); } location.search = `?${p}`; }; // 換美術階段／對照變數＝帶目前位置重載
  const pressed = (b, on) => { b.setAttribute('aria-pressed', String(!!on)); return b; };
  const sel = el('select', { title: '城鎮導覽路線' });
  const VPS17 = ART >= 17 ? [['v17-a', '①遮蔽前'], ['v17-b', '②撥開中'], ['v17-c', '③開朗'], ['v17-d', '④山路']] : [], TOURS17 = ART >= 17 ? [['forest17', 'M17 石門→林口→出林 100 m（短導覽，結束後顯示量測）']] : []; // 只在 &art=17
  for (const [id, name] of ART ? [...TOURS17, ...TOURS_ART, ...TOURS.filter(([id2]) => id2 !== 'entry')] : TOURS) if (M8.tourOf(id)) sel.append(el('option', { value: id, textContent: name }));
  const startTour = (id) => ex.startTour(id, id.startsWith('m13') ? { speed: 4 } : {});
  const bTour = btn('▶ 導覽', '沿選定路線自動行走；WASD 隨時接管', () => { if (ex.tour()) ex.endTour('已停止導覽'); else if (sel.value) startTour(sel.value); });
  const sLine = el('div', { className: 's' }), adv = el('pre', { textContent: '—' }), advBox = el('details', {}, el('summary', { textContent: '進階數據' }), adv);
  const bStop = btn('■ 停止', '停止導覽（空白鍵）', () => ex.endTour('已停止導覽'));
  const syncTour = () => { bTour.textContent = tourOn ? '■ 停止導覽' : '▶ 導覽'; bStop.hidden = !(tourOn && fold); };
  const setFold = (f, auto) => { fold = !!f; autoFold = !!auto; P.classList.toggle('fold', fold); bFold.textContent = fold ? '展開' : '收起'; bFold.setAttribute('aria-expanded', String(!fold)); syncTour(); };
  const bFold = btn('收起', '展開／收起操作列', () => setFold(!fold));
  const bFull = btn('完整控制', '顯示／收起原本的開發控制列（全部視點、開發圖層、座標與狀態）', () => { const min = document.body.classList.toggle('m13-min'); bFull.textContent = min ? '完整控制' : '精簡'; bFull.setAttribute('aria-pressed', String(!min)); if (!min) setFold(true); });
  const row = (label, ...kids) => el('div', { className: 'r' }, ...(label ? [el('span', { className: 'h', textContent: label })] : []), ...kids);
  const box = el('div', { id: 'm135' },
    row('規模', ...[36, 72, 189].map((n) => { const b = btn(String(n), `重新載入為 ${n} 棟住宅（保留目前位置與模式）`, () => reload(n)); b.setAttribute('aria-pressed', String(n === K.want)); return b; })),
    ...(ART ? [
      row('美術', pressed(btn('原版', '重新載入為 M13.5 原版（不帶 art；保留目前位置）', () => reArt({ art: null, w14: null, n15: null })), false), ...[14, 15, 16, 17].map((n) => pressed(btn(`M${n}`, `重新載入為累積到 M${n} 的美術（保留目前位置）：14 主城、15 岩壁城牆水景、16 林口與下山道、17 石門→林口自然樣段`, () => reArt(n === 17 ? { art: n } : { art: n, q17: null, far17: null, mouth: null, ridge: null })), n === ART))),
      ...(ART >= 17 ? [row('樣段', ...[['high', '高'], ['mid', '中'], ['low', '低']].map(([k, name]) => pressed(btn(name, `M17 樣段品質 q17=${k}（植被密度與細枝；不改解析度與視距；重新載入）`, () => reArt({ q17: k === 'high' ? null : k })), (q.get('q17') || 'high') === k)), pressed(btn('雲影', '遠景雲影與空氣透視薄片 far17（重新載入切換）', () => reArt({ far17: q.get('far17') === '0' ? null : '0' })), q.get('far17') !== '0'), pressed(btn('M18 林口', 'M18 林口對照 B：Blender 岩石與植物＋掃描貼圖（mouth=1；重新載入切換，載入後用畫面上方的 A／B 鈕原地對比）', () => reArt(q.get('mouth') === '1' ? { mouth: null, ridge: null } : { mouth: '1' })), q.get('mouth') === '1'))] : []),
      row('工坊', ...ART_W14.map(([k, name]) => pressed(btn(name, `工坊街對照 w14=${k}（一次只改一個變數；重新載入）`, () => reArt({ w14: k === 'both' ? null : k })), (q.get('w14') || 'both') === k))),
      ...(ART >= 15 ? [row('自然', ...ART_N15.map(([k, name]) => pressed(btn(name, `M15 自然樣段 n15=${k}（岩與植被分開看負荷；重新載入）`, () => reArt({ n15: k === 'all' ? null : k })), (q.get('n15') || 'all') === k)))] : []),
    ] : []),
    row('視點', ...[...(ART ? VPS_ART : []), ...VPS17, ...VPS].filter(([id]) => M8.viewOf(id)).map(([id, name]) => btn(name, `跳到視點 ${id}`, () => go(id))), btn('工坊街', '到工坊街街口', () => C.home()), ...(host.goPlaza ? [btn('小廣場', '到工坊街小廣場入口', host.goPlaza)] : []), btn('重置', '回到目前的起點（R）', () => ex.reset())),
    row('導覽', sel, bTour),
    row('操作', btn('飛行⇄步行', '切換開發飛行／步行（F）；切回步行會落回最後安全路面', () => ex.toggleMode()), btn('返回地形圖', '回全層地形圖（Esc）；再進實景可回到原位', () => api.exitExplore())),
    el('div', { className: 'h', textContent: api.phone ? '左下搖桿行走・拖曳畫面轉頭・右下「跑步」切換・建物不可進入' : `${api.mobile ? '搖桿' : 'WASD'} 行走・拖曳轉頭・Shift 跑步・R 重置・建物不可進入` }),
    advBox);
  P.append(el('div', { className: 't' }, el('div', { className: 'n' }, el('b', { textContent: '科里基昂全城' }), el('span', { textContent: `住宅 ${nRes}＋門面 ${nFac} 試作${ART ? `＋M${ART} 美術` : ''}` })), bStop, bFull, bFold), sLine, box);
  setFold((api.mobile && !api.phone) || host.bench || q.has('bench')); // 手機與效能測試預設收起，不擋結果面板；手機版整塊已收在 ☰ 裡，打開就是展開的
  function refresh(o = {}) { // 載入／失敗／警告狀態（由 m13-walk 的 setStatus 呼叫）；失敗與警告在收起時仍顯示
    if (o.err) { state = 'fail'; why = o.err; } else if (o.loaded && H) state = 'ok';
    if (o.warn) warn = o.warn;
    const bad = K.raw !== null && String(K.want) !== K.raw ? `｜網址 count=${K.raw} 無效，改用 ${K.want}` : '', rest = K.houses - nRes;
    const ai = ART ? artInfo() : null, aBad = !!(ai && !ai.at && ai.note), aTxt = !ART ? '' : ai.at ? `｜M${ART} 美術已載入${ai.at.note.length ? `（${ai.at.note.join('；')}）` : ''}` : aBad ? `｜⚠ M${ART} 美術未啟用（保留 M13.5）：${ai.note}` : state === 'ok' ? '' : `｜M${ART} 美術待載入`;
    sLine.className = `s${state === 'fail' ? ' bad' : warn.length || aBad ? ' warn' : ''}`;
    sLine.textContent = state === 'fail' ? `全城試作失敗，已退回白盒（本次結果無效）：${why}`
      : `${state === 'ok' ? '已載入' : '載入中…（白盒可先走）'}｜替換白盒 ${nSwap} 棟＝住宅 ${nRes}（含工坊街 ${nOwn}）＋門面 ${nFac}${rest ? `｜其餘 ${rest} 棟住宅留白盒` : ''}${bad}${warn.length ? `｜⚠ 工坊街新增物件擋到淨空帶：${warn.join('、')}` : ''}${aTxt}`;
    document.body.dataset.m135 = state;
    if (ART) document.body.dataset.m14 = ai.at ? `art${ART}` : aBad ? 'fail' : 'loading';
  }
  refresh();

  // ---------------------------------------------------------------- 每幀（畫完）：進階數據與壓測掛接
  function post(iv, d) {
    last = d; ivs.push(iv); if (ivs.length > 120) ivs.shift();
    if (frameFn) try { frameFn(iv, d, H ? H.stats : null); } catch (e) { frameFn = null; console.warn('[M13.5] 壓測掛接例外，已卸除', e); }
    const now = performance.now(), on = !!ex.tour();
    if (on !== tourOn) { tourOn = on; if (on && !fold) setFold(true, true); else if (!on && autoFold) setFold(false); else syncTour(); } // 導覽時自動收短，結束後還原（手動收合過則不動）
    if (now - uiTs < 400) return;
    uiTs = now;
    if (!advBox.open || fold) return;
    const st = H && H.stats, so = [...ivs].sort((a, c) => a - c), k = so.length, avg = k ? so.reduce((a, c) => a + c, 0) / k : 0, p95 = k ? so[Math.max(0, Math.ceil(0.95 * k) - 1)] : 0;
    adv.textContent = [
      `全層住宅 ${K.houses} 棟${st ? `｜門面：舖面 ${st.shops}、指定 ${st.named}` : ''}`,
      st ? `工坊街高細節：${stOn ? `顯示（12 棟原 M13）` : '關閉（由全城量體接手）'}｜切換 ${STREET.on}／${STREET.off} m` : `全城量體：${state === 'fail' ? '未啟用（白盒）' : '載入中'}`,
      st ? `可見住宅：近景 GLB ${st.near}／名額 ${st.cap}｜中 ${st.mid}｜低 ${st.low}｜遠 ${st.far}` : '',
      st ? `可見門面：中 ${st.proxy[2]}｜低 ${st.proxy[1]}｜遠 ${st.proxy[0]}｜全城量體 ${(st.tris / 1e6).toFixed(3)} M 面（含陰影代理）` : '',
      st ? `常駐：近景可用 ${st.glbOK} 棟｜GLB 單棟 ${Math.round(st.glbTris)} 面` : '',
      ...(ART ? (() => { const a = artInfo().at; if (!a) return [`M${ART} 美術：未啟用${artInfo().note ? `（${artInfo().note}）` : '（載入中）'}`]; const v = a.stats.visible(); return [a.label, `美術目前提交：${v.meshes}/${a.stats.meshes} 網格｜${(v.tris / 1e3).toFixed(1)}k 面（投影桶 ${(a.stats.castTris / 1e3).toFixed(1)}k 面只在陰影重畫幀多畫一次）`]; })() : []),
      `全場 calls ${last.calls}｜${(last.tris / 1e6).toFixed(3)} M 面｜幀 平均 ${avg.toFixed(1)} ms、P95 ${p95.toFixed(1)} ms（近 ${k} 幀）`,
    ].filter(Boolean).join('\n');
  }

  // ---------------------------------------------------------------- 就緒後：網址導覽只消費一次；bench=city 接點
  // 壓測接點（下一段）：新增 m135-bench.js 並匯出 runCityBench(hook)。hook.onFrame(fn) 每幀畫完呼叫 fn(iv, {calls, tris, shadow}, cityStats)，
  // 與街景更新共用同一個渲染循環；hook.state()＝'ok'｜'fail'｜'loading'（非 'ok' 一律判無效）。也掛在 window.__m135 供主控台查看。
  const hook = { api, ex, K, ids: C.ids, STREET, state: () => state, why: () => why, stats: () => (H ? H.stats : null), label: () => (H ? H.label : ''), streetOn: () => stOn, onFrame: (fn) => { frameFn = typeof fn === 'function' ? fn : null; }, update, go, home: (quiet) => C.home(quiet), startTour };
  window.__m135 = hook;
  let used = false;
  async function ready(ok) {
    if (used) return;
    used = true;
    refresh();
    for (let i = 0; i < 240 && !ex.active; i++) await new Promise((r) => setTimeout(r, 250)); // 等進入實景（上限 60 秒）
    if (!ex.active) return;
    if (q.get('bench') === 'city') {
      document.body.dataset.m135Bench = 'todo';
      try { const m = await import('./m135-bench.js'); await m.runCityBench(hook, ok); }
      catch (e) { document.body.dataset.m135Bench = 'fail'; ex.toast(`bench=city 尚未接上或執行失敗（無結果，不算通過）：${e && e.message ? e.message : e}`, true); }
      return;
    }
    const id = q.get('tour');
    if (id && !ex.tour()) { if (M8.tourOf(id)) { if (sel.querySelector(`option[value="${id}"]`)) sel.value = id; startTour(id); } else ex.toast(`找不到導覽 ${id}`, true); }
  }
  return { build, update, post, drop, refresh, ready, hook };
}
