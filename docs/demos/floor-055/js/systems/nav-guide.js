/**
 * 第 55 層 格朗札姆 — 導航引導（nav-guide）
 * 職責：
 *  1) 左鍵點擊移動的地面引導線（流動虛線緞帶＋箭頭錐），玩家→目標即時更新，
 *     到達／取消（手動移動、跳躍、對話、面板）即消失。既有 clickTargetMarker 圓環保留。
 *  2) 自動移動被地形擋住時以 A* 繞行 waypoint；卡住先重規劃（把卡點當臨時障礙
 *     逼出改道），重規劃仍失敗就停止並提示，不原地硬擠。
 *  3) 點擊任務追蹤 UI（#objective）顯示目標標記＋引導線＋方向／距離文字；
 *     距離尺標：標記小字距離、畫面外邊緣方向箭頭＋距離（>=1m x.x m、<1m xx cm），引導線淡。
 *     目前委託無單一座標時明說原因，不假造標記。再點一次取消引導。
 * 純邏輯（planPath / directionLabel / resolveQuestTarget）無 DOM/THREE 依賴，Node 可測。
 * 可抽共用介面（比照 ground-warn 形式，docs/shared 查無現成模組故本層自製、未改 shared）：
 *   const guide = createNavGuide({ THREE, scene, colliders, getPosition, groundAt, camera });
 *   guide.plan(goal) / guide.setRoute('click'|'quest', points) /
 *   guide.setTarget({x,z,name,kind,dist}) / guide.update(dt,t) / guide.dispose()
 * 距離一律公尺（與 interact 距離概念對齊），顯示格式 formatDistance。
 * 依賴（kernel）：THREE, scene, player, colliders, groundAt, npcs, quest, toast,
 *   setClickTarget（input.js，本模組在 init 包裝它做規劃）、$（可選）
 * 匯出（kernel）：navGuide { steer, remaining, replan, update, toggleQuestGuide,
 *   questGuide, clickPath, planTo }
 */

let kernel;

/* ================= 純邏輯 ================= */

const WORLD = { x1: -128, x2: 112, z1: -140, z2: 150 }; // 與 loop.js 玩家夾取一致

/** 點是否落在碰撞體內（膨脹 r）。y 語意與 collision.js collide 相同。 */
export function pointBlocked(colliders, x, z, y, r) {
  const py = y || 0, pr = r === undefined ? 0.5 : r;
  for (let i = 0; i < (colliders || []).length; i++) {
    const c = colliders[i];
    if (c.off) continue;
    if (py >= (c.y1 === undefined ? 30 : c.y1) - 0.35 || py + 1.7 <= (c.y0 || 0)) continue;
    if (x < c.x1 - pr || x > c.x2 + pr || z < c.z1 - pr || z > c.z2 + pr) continue;
    if (c.ry) {
      const ox = x - c.cx, oz = z - c.cz;
      const lx = ox * c.co - oz * c.si, lz = ox * c.si + oz * c.co;
      const qx = Math.max(-c.hw, Math.min(c.hw, lx));
      const qz = Math.max(-c.hd, Math.min(c.hd, lz));
      if ((lx - qx) * (lx - qx) + (lz - qz) * (lz - qz) < pr * pr) return true;
    } else {
      const qx = Math.max(c.x1, Math.min(c.x2, x));
      const qz = Math.max(c.z1, Math.min(c.z2, z));
      if ((x - qx) * (x - qx) + (z - qz) * (z - qz) < pr * pr) return true;
    }
  }
  return false;
}

/** 線段是否暢通（沿線取樣，供路徑平滑；取樣間距 0.35m）。 */
export function segmentClear(colliders, ax, az, bx, bz, y, r, extraBlocked) {
  const d = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(1, Math.ceil(d / 0.35));
  for (let i = 1; i < steps; i++) {
    const t = i / steps, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    if (pointBlocked(colliders, x, z, y, r)) return false;
    if (extraBlocked) for (const e of extraBlocked)
      if (Math.hypot(x - e.x, z - e.z) < e.r) return false;
  }
  return true;
}

/**
 * A* 規劃步行路徑（8 向、禁切角）。回傳 { points, goal, length, straight, detour }
 * 或 null（目標被圍死／不在可步行範圍）。points 不含起點、含終點（已平滑）。
 * 目標落在障礙內時吸附到 4m 內最近可走點（goalAdjusted=true）；吸附不到回 null。
 */
export function planPath(opts) {
  const colliders = opts.colliders || [];
  const start = opts.start, goalIn = opts.goal;
  const y = opts.y || 0, r = opts.r === undefined ? 0.5 : opts.r;
  const extra = opts.extraBlocked || null;
  const straight = Math.hypot(goalIn.x - start.x, goalIn.z - start.z);
  const cell = opts.cell || (straight > 70 ? 0.8 : 0.5);
  const pad = opts.pad === undefined ? 11 : opts.pad; // 繞大建築需超出起訖包絡盒
  const x1 = Math.max(WORLD.x1, Math.min(start.x, goalIn.x) - pad);
  const x2 = Math.min(WORLD.x2, Math.max(start.x, goalIn.x) + pad);
  const z1 = Math.max(WORLD.z1, Math.min(start.z, goalIn.z) - pad);
  const z2 = Math.min(WORLD.z2, Math.max(start.z, goalIn.z) + pad);
  const W = Math.max(2, Math.ceil((x2 - x1) / cell) + 1);
  const H = Math.max(2, Math.ceil((z2 - z1) / cell) + 1);
  if (W * H > 220000) return null; // 安全上限：異常遠距不硬算
  const gx = (i) => x1 + i * cell, gz = (j) => z1 + j * cell;
  // 空間分桶：全層碰撞體 1700+，逐格線性掃描太慢（實測 270-595ms）。
  // 先篩包絡盒內、y 重疊者，再以 4m 桶索引，逐格只查同桶。
  const relevant = colliders.filter((c) => !c.off &&
    !(y >= (c.y1 === undefined ? 30 : c.y1) - 0.35 || y + 1.7 <= (c.y0 || 0)) &&
    c.x2 >= x1 - r && c.x1 <= x2 + r && c.z2 >= z1 - r && c.z1 <= z2 + r);
  const BUCKET = 4, buckets = new Map();
  for (const c of relevant) {
    const bi1 = Math.floor((c.x1 - r - x1) / BUCKET), bi2 = Math.floor((c.x2 + r - x1) / BUCKET);
    const bj1 = Math.floor((c.z1 - r - z1) / BUCKET), bj2 = Math.floor((c.z2 + r - z1) / BUCKET);
    for (let bj = bj1; bj <= bj2; bj++) for (let bi = bi1; bi <= bi2; bi++) {
      const key = bi + "," + bj;
      let arr = buckets.get(key);
      if (!arr) buckets.set(key, arr = []);
      arr.push(c);
    }
  }
  const blockedAt = (x, z) => {
    const arr = buckets.get(Math.floor((x - x1) / BUCKET) + "," + Math.floor((z - z1) / BUCKET));
    return arr ? pointBlocked(arr, x, z, y, r) : false;
  };
  const blocked = new Uint8Array(W * H);
  const isBlocked = (i, j) => {
    const idx = j * W + i;
    if (blocked[idx] === 2) return true;
    if (blocked[idx] === 1) return false;
    const x = gx(i), z = gz(j);
    let b = blockedAt(x, z);
    if (!b && extra) for (const e of extra) if (Math.hypot(x - e.x, z - e.z) < e.r) { b = true; break; }
    blocked[idx] = b ? 2 : 1;
    return b;
  };
  const snap = (pt, maxR) => {
    const ci = Math.round((pt.x - x1) / cell), cj = Math.round((pt.z - z1) / cell);
    const rings = Math.ceil(maxR / cell);
    for (let ring = 0; ring <= rings; ring++) {
      let best = null, bestD = 1e9;
      for (let dj = -ring; dj <= ring; dj++) for (let di = -ring; di <= ring; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== ring) continue;
        const i = ci + di, j = cj + dj;
        if (i < 0 || j < 0 || i >= W || j >= H || isBlocked(i, j)) continue;
        const d = Math.hypot(gx(i) - pt.x, gz(j) - pt.z);
        if (d < bestD) { bestD = d; best = { i, j, d }; }
      }
      if (best) return best;
    }
    return null;
  };
  const s = snap(start, 2.5), g = snap(goalIn, 4);
  if (!s || !g) return null;
  const goal = { x: gx(g.i), z: gz(g.j) };
  const goalAdjusted = Math.hypot(goal.x - goalIn.x, goal.z - goalIn.z) > 0.35;
  if (s.i === g.i && s.j === g.j)
    return { points: [goal], goal, goalAdjusted, length: straight, straight, detour: false };

  const N = W * H;
  const gScore = new Float64Array(N).fill(Infinity);
  const came = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const sIdx = s.j * W + s.i, gIdx = g.j * W + g.i;
  const heur = (i, j) => {
    const dx = Math.abs(i - g.i), dz = Math.abs(j - g.j);
    return (Math.max(dx, dz) + 0.4142 * Math.min(dx, dz)) * cell;
  };
  // binary heap（f 值）
  const heap = [], heapF = [];
  const push = (idx, f) => {
    heap.push(idx); heapF.push(f);
    let c = heap.length - 1;
    while (c > 0) { const p = (c - 1) >> 1; if (heapF[p] <= heapF[c]) break;
      [heap[p], heap[c]] = [heap[c], heap[p]]; [heapF[p], heapF[c]] = [heapF[c], heapF[p]]; c = p; }
  };
  const pop = () => {
    const top = heap[0], li = heap.pop(), lf = heapF.pop();
    if (heap.length) {
      heap[0] = li; heapF[0] = lf;
      let c = 0;
      for (;;) { let m = c; const l = c * 2 + 1, rr = l + 1;
        if (l < heap.length && heapF[l] < heapF[m]) m = l;
        if (rr < heap.length && heapF[rr] < heapF[m]) m = rr;
        if (m === c) break;
        [heap[m], heap[c]] = [heap[c], heap[m]]; [heapF[m], heapF[c]] = [heapF[c], heapF[m]]; c = m; }
    }
    return top;
  };
  gScore[sIdx] = 0; push(sIdx, heur(s.i, s.j));
  const DIRS = [[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.4142],[1,-1,1.4142],[-1,1,1.4142],[-1,-1,1.4142]];
  let found = false;
  while (heap.length) {
    const cur = pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === gIdx) { found = true; break; }
    const ci = cur % W, cj = (cur / W) | 0;
    for (const [di, dj, cost] of DIRS) {
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= W || j >= H || isBlocked(i, j)) continue;
      if (di && dj && (isBlocked(ci + di, cj) || isBlocked(ci, cj + dj))) continue; // 禁切角
      const idx = j * W + i, ng = gScore[cur] + cost * cell;
      if (ng < gScore[idx] - 1e-9) {
        gScore[idx] = ng; came[idx] = cur;
        push(idx, ng + heur(i, j));
      }
    }
  }
  if (!found) return null;
  const raw = [];
  for (let cur = gIdx; cur !== -1; cur = came[cur]) raw.push({ x: gx(cur % W), z: gz((cur / W) | 0) });
  raw.reverse();
  // 平滑：從起點貪婪跳到最遠可直視點，waypoint 變少、走起來不抖
  const pts = [];
  let anchor = { x: start.x, z: start.z }, ai = -1;
  while (ai < raw.length - 1) {
    let next = ai + 1;
    for (let k = raw.length - 1; k > ai + 1; k--) {
      if (segmentClear(relevant, anchor.x, anchor.z, raw[k].x, raw[k].z, y, r * 0.92, extra)) { next = k; break; }
    }
    pts.push(raw[next]); anchor = raw[next]; ai = next;
  }
  let length = 0, prev = start;
  for (const p of pts) { length += Math.hypot(p.x - prev.x, p.z - prev.z); prev = p; }
  return { points: pts, goal, goalAdjusted, length, straight, detour: length > straight + 1.5 };
}

/** 羅盤方位（北=-z、東=+x，與本層分區一致）。 */
export function directionLabel(dx, dz) {
  if (Math.hypot(dx, dz) < 0.01) return "就在這裡";
  const names = ["北", "東北", "東", "東南", "南", "西南", "西", "西北"];
  const deg = ((Math.atan2(dx, -dz) * 180 / Math.PI) + 360) % 360;
  return names[Math.round(deg / 45) % 8];
}

/** 距離尺標格式：>=1m 顯示 x.x m，<1m 顯示 xx cm。 */
export function formatDistance(d) {
  const v = Math.max(0, d || 0);
  if (v >= 1 || Math.round(v * 100) >= 100) return v.toFixed(1) + " m";
  return Math.round(v * 100) + " cm";
}

const GATE = { x: 0, z: 7.6, label: "轉移門（56F 帕尼村）" };
const BOARD = { x: 9, z: 11.5, label: "廣場公告欄" };

/**
 * 由任務狀態解析引導目標。npcs 為 kernel.npcs（可空，退回定點座標）。
 * 回傳 {x,z,label,npcId?} 或 {none:true, reason}（無單一座標，不假造標記）。
 */
export function resolveQuestTarget(quest, npcs, objText) {
  const npcAt = (id, name, fx, fz, label) => {
    const n = (npcs || []).find((v) => v && v.def && (v.def.id === id || v.def.name === name));
    return n ? { x: n.x, z: n.z, label, npcId: id } : { x: fx, z: fz, label, npcId: id };
  };
  const q = quest || {};
  if (q.stage === 0 || q.stage === undefined && !objText)
    return npcAt("jialian", "嘉蓮", -11.2, 11.8, "商隊領隊嘉蓮（接護衛委託）");
  if (q.stage === 1) {
    if (!q.supply) return npcAt("odette", "奧黛特", 31.5, 13.2, "軍需官奧黛特（領結晶）");
    if (!q.board) return { ...BOARD };
    return { ...GATE };
  }
  if (q.stage === 2) return { ...GATE };
  // stage>=3 或未知：看委託文字。自由探索二選一＝無單一座標，明說。
  const t = objText || "";
  if (t.includes("嘉蓮")) return npcAt("jialian", "嘉蓮", -11.2, 11.8, "商隊領隊嘉蓮");
  if (t.includes("奧黛特")) return npcAt("odette", "奧黛特", 31.5, 13.2, "軍需官奧黛特");
  if (t.includes("公告欄")) return { ...BOARD };
  if (t.includes("轉移門") && !t.includes("夜探") && !t.includes("峽谷看")) return { ...GATE };
  return { none: true, reason: "目前委託是自由探索（西山白龍／峽谷迷宮塔自行選擇），沒有單一目標座標，不顯示引導標記。" };
}

/** 由目前位置沿 waypoint 剩餘距離。 */
export function remainingDistance(pos, points, wp) {
  if (!points || !points.length) return 0;
  let d = 0, prev = pos;
  for (let i = Math.min(wp || 0, points.length - 1); i < points.length; i++) {
    d += Math.hypot(points[i].x - prev.x, points[i].z - prev.z); prev = points[i];
  }
  return d;
}

/* ================= kernel 整合 ================= */

const state = {
  click: null,        // {points, wp, goal, replans, detour}
  quest: null,        // {x,z,label,npcId,points,lastPlan,lastPlayerX,lastPlayerZ}
  labelUntil: 0, labelText: "",
  origSetClickTarget: null,
  guide: null, labelEl: null, lastLabelAt: 0, elapsed: 0,
};

function planTo(goal, extraBlocked, cell) {
  if (state.guide) return state.guide.plan(goal, { extraBlocked, cell });
  const p = kernel.player.pos;
  return planPath({ colliders: kernel.colliders || [], start: { x: p.x, z: p.z },
    goal, y: p.y, extraBlocked, cell });
}

function toast(big, small, secs) { if (kernel.toast) kernel.toast(big, small, secs || 2.6); }

function setClickTargetWrapped(pt) {
  if (!pt) {
    state.click = null;
    if (state.origSetClickTarget) state.origSetClickTarget(null);
    return false;
  }
  const plan = planTo(pt);
  if (!plan) {
    state.click = null;
    if (state.origSetClickTarget) state.origSetClickTarget(null);
    toast("無法到達", "目標被地形或建築擋住、或不在可步行範圍，換個位置點點看。", 2.2);
    return false;
  }
  state.click = { points: plan.points, wp: 0, goal: plan.goal, replans: 0, detour: plan.detour };
  if (state.origSetClickTarget) state.origSetClickTarget({ x: plan.goal.x, z: plan.goal.z });
  return true;
}

/** loop 每幀問：目前該朝哪個 waypoint 走（自動推進已到達的中繼點）。 */
function steer() {
  const c = state.click;
  if (!c || !kernel.clickTarget) return null;
  const p = kernel.player.pos;
  while (c.wp < c.points.length - 1 &&
         Math.hypot(c.points[c.wp].x - p.x, c.points[c.wp].z - p.z) < 0.75) c.wp++;
  const pt = c.points[c.wp];
  return { x: pt.x, z: pt.z, final: c.wp >= c.points.length - 1 };
}

function remaining() {
  const c = state.click;
  if (!c) return null;
  return remainingDistance(kernel.player.pos, c.points, c.wp);
}

/** 卡住時重規劃：把前方卡點當臨時障礙逼出改道。成功回 true。 */
function replan() {
  const c = state.click;
  if (!c || c.replans >= 2) return false;
  const p = kernel.player.pos, wp = c.points[c.wp] || c.goal;
  const d = Math.hypot(wp.x - p.x, wp.z - p.z) || 1;
  const blocker = { x: p.x + (wp.x - p.x) / d * 1.3, z: p.z + (wp.z - p.z) / d * 1.3, r: 1.05 };
  const plan = planTo(c.goal, [blocker]);
  if (!plan) return false;
  c.points = plan.points; c.wp = 0; c.replans++; c.detour = true;
  toast("改道繞行", "前方被擋住，已換一條路繼續前往目標。", 1.8);
  return true;
}

function questTargetNow() {
  const obj = typeof document !== "undefined" ? document.getElementById("objText") : null;
  return resolveQuestTarget(kernel.quest, kernel.npcs, obj ? obj.textContent : "");
}

function toggleQuestGuide() {
  if (state.quest) {
    state.quest = null;
    toast("任務引導", "已關閉引導標記。", 1.6);
    return null;
  }
  const t = questTargetNow();
  if (t.none) {
    state.labelText = t.reason;
    state.labelUntil = state.elapsed + 7;
    toast("任務引導", t.reason, 4);
    return t;
  }
  state.quest = { ...t, points: null, lastPlan: -9, lastPlayerX: 1e9, lastPlayerZ: 1e9 };
  refreshQuestPath(true);
  const p = kernel.player.pos;
  const d = Math.hypot(t.x - p.x, t.z - p.z);
  toast("任務引導", t.label + " · " + directionLabel(t.x - p.x, t.z - p.z) + "方 " +
    formatDistance(d) + "（再點任務取消）", 3);
  return state.quest;
}

function refreshQuestPath(force) {
  const q = state.quest;
  if (!q) return;
  // NPC 會作息移動：跟隨其即時位置
  if (q.npcId && kernel.npcs) {
    const n = kernel.npcs.find((v) => v && v.def && v.def.id === q.npcId);
    if (n) { q.x = n.x; q.z = n.z; }
  }
  const p = kernel.player.pos;
  const moved = Math.hypot(p.x - q.lastPlayerX, p.z - q.lastPlayerZ);
  if (!force && state.elapsed - q.lastPlan < 1.6 && moved < 4) return;
  q.lastPlan = state.elapsed; q.lastPlayerX = p.x; q.lastPlayerZ = p.z;
  const plan = planTo({ x: q.x, z: q.z }, null, 0.65);
  q.points = plan ? plan.points : [{ x: q.x, z: q.z }]; // 規劃不到仍畫直線方向，不假裝可走
  q.pathOk = !!plan;
}

/* ---- 視覺：地面流動虛線緞帶＋箭頭錐 ---- */

function makeGuideVisual(THREE, scene, color, opacity, name) {
  const MAX = 340;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX * 2 * 3), 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(MAX * 2 * 2), 2));
  const idx = [];
  for (let i = 0; i < MAX - 1; i++) {
    const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geo.setIndex(idx);
  geo.setDrawRange(0, 0);
  // 虛線＋箭頭紋理（程序化，沿 u 流動）
  const cv = document.createElement("canvas"); cv.width = 128; cv.height = 32;
  const g2 = cv.getContext("2d");
  g2.clearRect(0, 0, 128, 32);
  g2.fillStyle = "rgba(255,255,255,0.95)";
  g2.fillRect(0, 11, 62, 10);                       // 虛線段
  g2.beginPath();                                    // 箭頭
  g2.moveTo(70, 4); g2.lineTo(112, 16); g2.lineTo(70, 28); g2.lineTo(82, 16);
  g2.closePath(); g2.fill();
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  // 引導線淡、不礙眼（Jimmy 2026-12-31）：低不透明度，靠流動方向辨識
  const mat = new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity: opacity || 0.5,
    depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 40; mesh.frustumCulled = false; mesh.visible = false;
  mesh.name = name || "navGuideLine";
  scene.add(mesh);
  return { mesh, geo, tex, MAX };
}



/** 把折線（玩家→…→目標）重採樣後寫入緞帶；points 為空則隱藏。 */
function drawGuide(vis, points, playerPos, groundYFn) {
  if (!vis) return;
  if (!points || points.length < 1) { vis.mesh.visible = false; vis.geo.setDrawRange(0, 0); return; }
  const p = playerPos;
  const line = [{ x: p.x, z: p.z }, ...points];
  // 重採樣：每 ~1m 一點貼地形，保留轉折點
  const samples = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.max(1, Math.ceil(d / 1.0));
    for (let k = 1; k <= n; k++) samples.push({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n });
    if (samples.length > vis.MAX - 2) break;
  }
  const pos = vis.geo.attributes.position, uv = vis.geo.attributes.uv;
  const half = 0.17;
  let dist = 0, count = 0;
  for (let i = 0; i < samples.length && count < vis.MAX; i++) {
    const s = samples[i];
    const nxt = samples[Math.min(i + 1, samples.length - 1)];
    const prv = samples[Math.max(i - 1, 0)];
    let dx = nxt.x - prv.x, dz = nxt.z - prv.z;
    const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
    if (i > 0) dist += Math.hypot(s.x - samples[i - 1].x, s.z - samples[i - 1].z);
    const y = groundYFn(s.x, s.z);
    pos.setXYZ(count * 2, s.x - dz * half, y, s.z + dx * half);
    pos.setXYZ(count * 2 + 1, s.x + dz * half, y, s.z - dx * half);
    uv.setXY(count * 2, dist / 1.5, 0);
    uv.setXY(count * 2 + 1, dist / 1.5, 1);
    count++;
  }
  pos.needsUpdate = true; uv.needsUpdate = true;
  vis.geo.setDrawRange(0, Math.max(0, (count - 1) * 6));
  vis.mesh.visible = count > 1;
}

function makeQuestMarker(THREE, scene, color) {
  const grp = new THREE.Group(); grp.name = "navQuestMarker"; grp.visible = false;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.78, 36),
    new THREE.MeshBasicMaterial({ color: color || 0xffb84d, transparent: true, opacity: 0.95,
      side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.16; ring.renderOrder = 41;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 7, 18, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffc46a, transparent: true, opacity: 0.32,
      side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  beam.position.y = 3.5; beam.renderOrder = 41;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.95, 20),
    new THREE.MeshBasicMaterial({ color: color || 0xffb84d, transparent: true, opacity: 0.98, depthWrite: false }));
  cone.rotation.x = Math.PI; cone.position.y = 2.6; cone.renderOrder = 41;
  grp.add(ring, beam, cone);
  grp.userData = { ring, cone };
  scene.add(grp);
  return grp;
}

function updateLabel() {
  const el = state.labelEl;
  if (!el) return;
  const p = kernel.player.pos;
  let text = "";
  if (state.quest) {
    const q = state.quest;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    text = "引導：" + q.label + " · " + directionLabel(q.x - p.x, q.z - p.z) + "方 " +
      formatDistance(d) + (q.pathOk === false ? "（直線方向，路徑被擋）" : "") + "（點任務取消）";
  } else if (state.click && kernel.clickTarget) {
    const rem = remaining();
    text = "移動中 · 剩餘 " + formatDistance(rem || 0) +
      (state.click.detour ? "（繞行中）" : "") + "（WASD 取消）";
  } else if (state.elapsed < state.labelUntil) {
    text = state.labelText;
  }
  if (el.textContent !== text) el.textContent = text;
  el.style.display = text ? "block" : "none";
}

/**
 * 可抽共用工廠（比照 ground-warn 形式）：不依賴本層 kernel，任何樓層傳入
 * { THREE, scene, colliders|()=>colliders, getPosition:()=>({x,y,z}),
 *   groundAt:(x,z,y)=>h, camera|camera:()=>cam, isActive:()=>bool,
 *   colors:{click,quest}, dom:true } 即可用。距離一律公尺。
 * 回傳 { plan(goal,opts), setRoute(kind,points), setTarget(t|null),
 *        update(dt,t), dispose(), formatDistance, directionLabel, visuals }
 * setTarget: {x,z,name,kind:'quest'|'click',dist?}（dist 省略以直線距離計）
 * 目標距離尺標：畫面內標記小字、畫面外邊緣方向箭頭＋距離，不礙眼。
 */
export function createNavGuide(deps) {
  deps = deps || {};
  const THREE = deps.THREE, scene = deps.scene;
  const getPos = deps.getPosition || (() => ({ x: 0, y: 0, z: 0 }));
  const groundAtFn = deps.groundAt || null;
  const getCamera = typeof deps.camera === "function" ? deps.camera : () => deps.camera;
  const getColliders = typeof deps.colliders === "function" ? deps.colliders : () => deps.colliders || [];
  const isActive = deps.isActive || (() => true);
  const colors = Object.assign({ click: 0x6fe3ff, quest: 0xffb84d }, deps.colors || {});
  const visuals = (THREE && scene) ? {
    click: makeGuideVisual(THREE, scene, colors.click, deps.clickOpacity === undefined ? 0.48 : deps.clickOpacity, "navGuideLine"),
    quest: makeGuideVisual(THREE, scene, colors.quest, deps.questOpacity === undefined ? 0.55 : deps.questOpacity, "navGuideLineQuest"),
    marker: makeQuestMarker(THREE, scene, colors.quest),
  } : null;
  let edge = null, edgeArrow = null, edgeText = null, tag = null;
  if (deps.dom !== false && typeof document !== "undefined") {
    edge = document.createElement("div");
    if (deps.domIds !== false) edge.id = "navEdge";
    edge.className = "nav-edge quest"; edge.style.display = "none";
    edge.innerHTML = '<div class="nav-edge-arrow"></div><div class="nav-edge-dist"></div>';
    document.body.appendChild(edge);
    edgeArrow = edge.querySelector(".nav-edge-arrow");
    edgeText = edge.querySelector(".nav-edge-dist");
    tag = document.createElement("div");
    if (deps.domIds !== false) tag.id = "navMarkerLabel";
    tag.className = "nav-marker-label quest"; tag.style.display = "none";
    document.body.appendChild(tag);
  }
  const routes = { click: null, quest: null };
  let target = null, elapsed = 0;
  const tmp = THREE ? { v: new THREE.Vector3(), f: new THREE.Vector3(), r: new THREE.Vector3(),
    right: new THREE.Vector3(), up: new THREE.Vector3() } : null;
  const groundY = (x, z) => {
    const p = getPos();
    return (groundAtFn ? groundAtFn(x, z, p.y || 0) : (p.y || 0)) + 0.14;
  };
  function indicator() {
    if (!edge || !tag) return;
    const cam = getCamera();
    if (!target || !cam || !isActive()) { edge.style.display = "none"; tag.style.display = "none"; return; }
    const p = getPos();
    const dist = target.dist !== undefined ? target.dist : Math.hypot(target.x - p.x, target.z - p.z);
    const ty = groundY(target.x, target.z) + (target.kind === "quest" ? 2.2 : 0.5);
    tmp.v.set(target.x, ty, target.z);
    const rel = tmp.r.copy(tmp.v).sub(cam.position);
    cam.getWorldDirection(tmp.f);
    const fwd = rel.dot(tmp.f);
    const ndc = tmp.v.project(cam);
    const W = window.innerWidth, H = window.innerHeight;
    const sx = (ndc.x * 0.5 + 0.5) * W, sy = (-ndc.y * 0.5 + 0.5) * H;
    const distText = formatDistance(dist);
    if (fwd > 0 && Math.abs(ndc.x) < 0.94 && Math.abs(ndc.y) < 0.9) {
      edge.style.display = "none";
      tag.style.display = "block";
      tag.className = "nav-marker-label " + (target.kind || "quest");
      const text = (target.name || "目標") + " " + distText;
      if (tag.textContent !== text) tag.textContent = text;
      tag.style.left = sx + "px"; tag.style.top = sy + "px";
      return;
    }
    tag.style.display = "none";
    const right = tmp.right.setFromMatrixColumn(cam.matrixWorld, 0);
    const up = tmp.up.setFromMatrixColumn(cam.matrixWorld, 1);
    let dx = rel.dot(right), dy = -rel.dot(up);
    const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
    const margin = 54;
    const scale = Math.min((W / 2 - margin) / Math.max(Math.abs(dx), 0.001),
                           (H / 2 - margin) / Math.max(Math.abs(dy), 0.001));
    edge.style.display = "flex";
    edge.className = "nav-edge " + (target.kind || "quest");
    edge.style.left = (W / 2 + dx * scale) + "px";
    edge.style.top = (H / 2 + dy * scale) + "px";
    if (edgeArrow) edgeArrow.style.transform =
      "rotate(" + (Math.atan2(dy, dx) * 180 / Math.PI + 90) + "deg)";
    if (edgeText && edgeText.textContent !== distText) edgeText.textContent = distText;
  }
  return {
    visuals, formatDistance, directionLabel,
    plan(goal, opts) {
      opts = opts || {};
      const p = getPos();
      const base = { colliders: getColliders(), start: opts.start || { x: p.x, z: p.z },
        goal, y: opts.y === undefined ? (p.y || 0) : opts.y,
        extraBlocked: opts.extraBlocked, cell: opts.cell, r: opts.r, pad: opts.pad };
      const first = planPath(base);
      if (first || opts.pad !== undefined) return first;
      // 繞大建築可能超出預設包絡盒（如穿越總部）：失敗時擴大搜尋範圍重試一次
      return planPath(Object.assign({}, base, { pad: 24, cell: opts.cell || 0.65 }));
    },
    setRoute(kind, points) { routes[kind] = (points && points.length) ? points : null; },
    setTarget(t) { target = t || null; },
    get target() { return target; },
    update(dt, t) {
      elapsed += dt || 0;
      const now = t === undefined ? elapsed : t;
      if (visuals) {
        const p = getPos();
        drawGuide(visuals.click, routes.click, p, groundY);
        drawGuide(visuals.quest, routes.quest, p, groundY);
        if (visuals.click.mesh.visible) visuals.click.tex.offset.x = -((now * 0.85) % 1);
        if (visuals.quest.mesh.visible) visuals.quest.tex.offset.x = -((now * 0.85) % 1);
        if (target && target.kind === "quest") {
          visuals.marker.visible = true;
          visuals.marker.position.set(target.x, groundY(target.x, target.z) - 0.14, target.z);
          const pulse = 1 + Math.sin(now * 4) * 0.14;
          visuals.marker.userData.ring.scale.set(pulse, pulse, 1);
          visuals.marker.userData.cone.position.y = 2.6 + Math.sin(now * 3) * 0.22;
        } else visuals.marker.visible = false;
      }
      indicator();
    },
    dispose() {
      if (visuals && scene) {
        for (const k of ["click", "quest"]) {
          scene.remove(visuals[k].mesh);
          visuals[k].geo.dispose(); visuals[k].mesh.material.dispose(); visuals[k].tex.dispose();
        }
        scene.remove(visuals.marker);
      }
      if (edge) edge.remove();
      if (tag) tag.remove();
    },
  };
}

/** loop 每幀呼叫（本層 adapter）：同步工廠路線/目標、處理任務到達與文字。 */
function update(dt, t) {
  state.elapsed += dt || 0;
  if (!state.guide) return;
  if (state.click && !kernel.clickTarget) state.click = null; // 外部取消同步
  if (state.quest) {
    refreshQuestPath(false);
    const q = state.quest, p = kernel.player.pos;
    if (Math.hypot(q.x - p.x, q.z - p.z) < 2.6) {
      const label = q.label;
      state.quest = null;
      toast("任務引導", "已到達「" + label + "」附近。", 2.4);
    }
  }
  state.guide.setRoute("click", state.click ? state.click.points.slice(state.click.wp) : null);
  state.guide.setRoute("quest", state.quest ? state.quest.points : null);
  const p = kernel.player.pos;
  if (state.quest) state.guide.setTarget({ x: state.quest.x, z: state.quest.z, kind: "quest",
    name: state.quest.label.split("（")[0],
    dist: Math.hypot(state.quest.x - p.x, state.quest.z - p.z) });
  else if (state.click && kernel.clickTarget) state.guide.setTarget({
    x: state.click.goal.x, z: state.click.goal.z, kind: "click", name: "目標",
    dist: remaining() || 0 });
  else state.guide.setTarget(null);
  state.guide.update(dt, t);
  if (state.elapsed - state.lastLabelAt > 0.15) { state.lastLabelAt = state.elapsed; updateLabel(); }
}

export function register(context) {
  kernel = context;
  kernel.navGuide = {
    steer, remaining, replan, update, toggleQuestGuide, planTo, createNavGuide,
    get questGuide() { return state.quest; },
    get clickPath() { return state.click; },
  };
}

export async function init(context) {
  kernel = context;
  state.guide = createNavGuide({
    THREE: kernel.THREE, scene: kernel.scene,
    colliders: () => kernel.colliders || [],
    getPosition: () => kernel.player.pos,
    groundAt: (x, z, y) => kernel.groundAt ? kernel.groundAt(x, z, y) : y,
    camera: () => kernel.camera,
    isActive: () => !!kernel.started,
  });
  // 包裝 input.js 的 setClickTarget：規劃（含繞行）後才真正移動；失敗停止＋提示
  if (kernel.setClickTarget && !kernel.setClickTarget.__navGuide) {
    state.origSetClickTarget = kernel.setClickTarget;
    setClickTargetWrapped.__navGuide = true;
    kernel.setClickTarget = setClickTargetWrapped;
  }
  // 距離尺標 DOM（邊緣指示＋標記小字）由 createNavGuide 建立，樣式在 css/nav-guide.css
  // 任務追蹤 UI 可點：標記＋引導線＋方向距離；再點取消
  const obj = document.getElementById("objective");
  if (obj) {
    obj.classList.add("nav-clickable");
    obj.title = "點我顯示任務引導（目標標記＋路線＋方向距離），再點取消";
    obj.setAttribute("role", "button");
    obj.setAttribute("tabindex", "0");
    const hint = document.createElement("div");
    hint.className = "nav-hint";
    hint.textContent = "點任務看引導路線";
    obj.appendChild(hint);
    const label = document.createElement("div");
    label.id = "navGuideLabel";
    label.className = "nav-guide-label";
    label.style.display = "none";
    obj.appendChild(label);
    state.labelEl = label;
    obj.addEventListener("click", () => { if (kernel.started) toggleQuestGuide(); });
    obj.addEventListener("keydown", (e) => {
      if ((e.code === "Enter" || e.code === "Space") && kernel.started) {
        e.preventDefault(); toggleQuestGuide();
      }
    });
  }
}
