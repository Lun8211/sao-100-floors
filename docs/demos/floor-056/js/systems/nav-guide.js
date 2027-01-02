/**
 * 第 56 層 帕尼村與巨樹古道 — 導航引導（2026-12-31）
 * 職責：
 *  1) 左鍵點擊移動引導線：地面虛線＋流動箭頭，玩家→（繞行點）→目標，
 *     即時跟隨玩家位置，到達／取消（WASD、Esc、受阻放棄）自動消失。
 *  2) 自動移動受阻改道：點擊當下直線被擋就先規劃 waypoint；
 *     移動中卡住（movement.js _cmStuck）先改道繞行，最多 6 次，
 *     找不到路才停止並提示（不原地磨牆）。
 *  3) 點擊任務追蹤條（#expTracker .expQuest）：解析目前任務目標座標，
 *     顯示淡金色引導線＋目標標記（光柱／菱形／地面環）＋方向距離標籤
 *     （>=1m 顯示 x.x m、<1m 顯示 xx cm；畫面外夾邊＋方向箭頭）；
 *     無固定座標（自由探索等）以提示說明，不假裝有目標。再點一次關閉。
 * 依賴（kernel 共享）：P, THREE, scene, camera, groundH, colliders,
 *   dynamicColliders, clickMove, expState, escortState, EXP56, buildings,
 *   npcs, explore, WELL, TREE, FORT, BOSS56, toast, SFX
 * 匯出（kernel 共享）：navGuide, updateNavGuide
 * 純函數（邏輯測試直驗）：pointBlocked, segmentBlocked, planDetour,
 *   compassLabel, formatDistance, edgeArrow, resolveQuestTarget
 * 可抽共用：createNavGuide({THREE,scene,groundH,camera,V3})（勿改 shared，先本層）
 */

let kernel;

/* ══════════ 純函數：碰撞近似與改道規劃 ══════════
   碰撞體形狀同 collision.js：circle{x,z,r} / radial{x,z,rmax} /
   box{x,z,hx,hz,ry} / segment{x1,z1,x2,z2,r}，可帶 y0/y1。
   小道具（桶、凳）滑移即可繞過，不觸發改道；低矮/高空碰撞體依玩家 y 過濾。 */
function colliderRelevant(c, y){
  if(!c || c.enabled === false) return false;
  if(y != null){
    if(c.y1 != null && c.y1 < y + .45) return false;   // 跨得過去的低矮物
    if(c.y0 != null && c.y0 > y + 1.7) return false;   // 頭頂上方
  }
  if(c.type === "circle") return (c.r || 0) >= .55;
  if(c.type === "radial") return (c.rmax || 0) >= .55;
  if(c.type === "box") return Math.max(c.hx || 0, c.hz || 0) >= .5;
  if(c.type === "segment") return (c.r || 0) >= .16;
  return false;
}
export function pointBlocked(x, z, colliders, margin, y){
  const m = margin == null ? .45 : margin;
  for(const c of colliders || []){
    if(!colliderRelevant(c, y)) continue;
    if(c.type === "circle" || c.type === "radial"){
      const r = (c.type === "circle" ? c.r : c.rmax) + m;
      if(Math.hypot(x - c.x, z - c.z) < r) return c;
    }else if(c.type === "box"){
      const dx = x - c.x, dz = z - c.z, ry = c.ry || 0;
      const lx = dx * Math.cos(ry) - dz * Math.sin(ry);
      const lz = dx * Math.sin(ry) + dz * Math.cos(ry);
      if(Math.abs(lx) < c.hx + m && Math.abs(lz) < c.hz + m) return c;
    }else if(c.type === "segment"){
      const vx = c.x2 - c.x1, vz = c.z2 - c.z1;
      const len2 = vx * vx + vz * vz || 1e-6;
      let t = ((x - c.x1) * vx + (z - c.z1) * vz) / len2;
      t = Math.max(0, Math.min(1, t));
      if(Math.hypot(x - (c.x1 + vx * t), z - (c.z1 + vz * t)) < c.r + m) return c;
    }
  }
  return null;
}
/* 線段是否被擋：每 .45m 取樣，跳過起訖 .6m（貼牆起步/目標貼牆不誤判） */
export function segmentBlocked(a, b, colliders, margin, y){
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  if(d < 1.2) return null;
  const steps = Math.ceil(d / .45);
  for(let i = 0; i <= steps; i++){
    const s = i / steps * d;
    if(s < .6 || s > d - .6) continue;
    const hit = pointBlocked(a.x + (b.x - a.x) * i / steps,
                             a.z + (b.z - a.z) * i / steps, colliders, margin, y);
    if(hit) return hit;
  }
  return null;
}
function colliderCenterRadius(c){
  if(c.type === "box") return {x:c.x, z:c.z, r:Math.hypot(c.hx, c.hz)};
  if(c.type === "segment")
    return {x:(c.x1 + c.x2) / 2, z:(c.z1 + c.z2) / 2,
            r:Math.hypot(c.x2 - c.x1, c.z2 - c.z1) / 2 + (c.r || 0)};
  return {x:c.x, z:c.z, r:(c.type === "circle" ? c.r : c.rmax) || 1};
}
/**
 * 規劃繞行 waypoint。直線通暢且未 force → null（不需改道）。
 * 候選：阻擋物外圈 16 方位、路線中點左右垂直偏移、玩家前方扇形偏移；
 * 評分：總路程最短優先，waypoint→目標仍被擋加重罰（之後可再改道）。
 * 找不到任何可達候選 → null（呼叫端停止並提示）。
 */
export function planDetour(pos, target, colliders, opts){
  const o = opts || {}, margin = o.margin == null ? .3 : o.margin, y = o.y;
  const blocker = segmentBlocked(pos, target, colliders, margin, y);
  if(!blocker && !o.force) return null;
  const dx = target.x - pos.x, dz = target.z - pos.z;
  const dist = Math.hypot(dx, dz) || 1, ux = dx / dist, uz = dz / dist;
  const cands = [];
  if(blocker){
    const c = colliderCenterRadius(blocker), R = c.r + 1.5;
    for(let i = 0; i < 16; i++){
      const a = i / 16 * Math.PI * 2;
      cands.push({x:c.x + Math.cos(a) * R, z:c.z + Math.sin(a) * R});
    }
  }
  for(const side of [-1, 1]) for(const off of [2.2, 3.6, 5.2, 7.5]){
    cands.push({x:(pos.x + target.x) / 2 - uz * side * off,
                z:(pos.z + target.z) / 2 + ux * side * off});
    cands.push({x:pos.x + ux * 2.4 - uz * side * off,
                z:pos.z + uz * 2.4 + ux * side * off});
  }
  for(const deg of [-110, -70, -40, 40, 70, 110]) for(const len of [3, 5]){
    const a = Math.atan2(uz, ux) + deg * Math.PI / 180;
    cands.push({x:pos.x + Math.cos(a) * len, z:pos.z + Math.sin(a) * len});
  }
  /* 第二段通暢者絕對優先（先撞柵欄、屋在後面時，不選貼身小繞點）；
     全都不通暢才退回最佳努力點（clear=false，之後再改道/停止提示） */
  let best = null, bestScore = 1e9, bestClear = null, bestClearScore = 1e9;
  for(const w of cands){
    if(Math.hypot(w.x - pos.x, w.z - pos.z) < 1.2) continue;
    if(pointBlocked(w.x, w.z, colliders, .5, y)) continue;
    if(segmentBlocked(pos, w, colliders, margin, y)) continue;
    const leg2Blocked = segmentBlocked(w, target, colliders, margin, y);
    const score = Math.hypot(w.x - pos.x, w.z - pos.z) +
                  Math.hypot(target.x - w.x, target.z - w.z);
    if(!leg2Blocked && score < bestClearScore){
      bestClearScore = score; bestClear = {x:w.x, z:w.z, clear:true}; }
    /* 最佳努力點必須有進展（離目標更近），不選貼身/後退扇形點原地打轉 */
    if(leg2Blocked && Math.hypot(target.x - w.x, target.z - w.z) >= dist - .5) continue;
    /* 通暢看總路程；受阻看離目標多近（進展優先，貼身小步點不勝出） */
    const anyScore = leg2Blocked
      ? Math.hypot(target.x - w.x, target.z - w.z) +
        Math.hypot(w.x - pos.x, w.z - pos.z) * .35 + 26
      : score;
    if(anyScore < bestScore){
      bestScore = anyScore;
      best = {x:w.x, z:w.z, clear:!leg2Blocked}; }
  }
  return bestClear || best;
}
/* x 東、z 南 → 八方位（北 = -z） */
export function compassLabel(dx, dz){
  const names = ["北", "東北", "東", "東南", "南", "西南", "西", "西北"];
  const deg = Math.atan2(dx, -dz) * 180 / Math.PI;
  return names[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
}
/* 距離尺標：>=1m 顯示 x.x m，<1m 顯示 xx cm */
export function formatDistance(d){
  if(!(d >= 0)) return "—";
  return d >= 1 ? d.toFixed(1) + " m" : Math.round(d * 100) + " cm";
}
/* 螢幕邊緣方向箭頭（目標在畫面外時，依螢幕中心→目標方向八方位） */
export function edgeArrow(sx, sy, w, h){
  const dx = sx - w / 2, dy = sy - h / 2;
  if(Math.hypot(dx, dy) < 1) return "";
  const arrows = ["→", "↘", "↓", "↙", "←", "↖", "↑", "↗"];
  const deg = Math.atan2(dy, dx) * 180 / Math.PI;
  return arrows[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
}
/**
 * 由任務狀態解析目標。ctx 為純資料（runtime 由 kernel 組裝）：
 * {questText, escortStage, escortTo, carrying, crateActive, crateDelivery,
 *  buildings:[{id,name,x,z}], npcs:[{name,x,z}], explore:{chests,stelae,viewpoints},
 *  player:{x,z}, landmarks:{well,tree,fort,gate,station}}
 * 回 {x,z,name} 或 {none:true,hint}。
 */
export function resolveQuestTarget(ctx){
  const text = (ctx && ctx.questText) || "";
  const L = (ctx && ctx.landmarks) || {};
  if(ctx.escortStage === "follow" && ctx.escortTo)
    return {x:ctx.escortTo.x, z:ctx.escortTo.z, name:"要塞路口光柱（護送終點）"};
  if(ctx.carrying && ctx.crateDelivery)
    return {x:ctx.crateDelivery.x, z:ctx.crateDelivery.z, name:"糧倉門外貨車（送箱）"};
  if(ctx.crateActive || /搬箱|糧倉/.test(text)){
    const g = (ctx.buildings || []).find(b => b.id === "granary");
    if(g) return {x:g.x, z:g.z, name:"帕尼糧倉（搬箱）"};
  }
  if(/完成|自由探索/.test(text))
    return {none:true, hint:"目前是自由探索，沒有固定任務目標。按 M 開地圖挑地點，或左鍵點地面移動（會顯示引導線）。"};
  for(const n of ctx.npcs || [])
    if(n.name && text.includes(n.name)) return {x:n.x, z:n.z, name:n.name};
  const kw = [
    [/護送|要塞路口/, ctx.escortTo, "要塞路口光柱"],
    [/夜井|井邊|打水/, L.well, "夜井"],
    [/巨樹|古道|棧道/, L.tree, "巨樹古道"],
    [/迷宮塔|封印門|守門巨像/, L.gate, "迷宮塔南門封印門"],
    [/要塞/, L.fort, "聖龍聯合要塞"],
    [/驛站|商隊/, L.station, "雲帆商隊驛站大廳"],
    [/西門|木門/, {x:-36, z:0}, "西門"],
    [/市集/, {x:9, z:-15.5}, "市集"],
    [/廣場|營火/, {x:-15.5, z:3.2}, "帕尼村廣場"],
  ];
  for(const [re, p, name] of kw)
    if(re.test(text) && p) return {x:p.x, z:p.z, name};
  const ex = ctx.explore || {}, p = ctx.player || {x:0, z:0};
  const nearest = list => (list || []).filter(i => !i.done && !i.opened)
    .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  if(/寶箱/.test(text)){ const c = nearest(ex.chests);
    if(c) return {x:c.x, z:c.z, name:c.name || "未開寶箱"};
    return {none:true, hint:"寶箱已全開，沒有剩餘目標；按 M 開地圖看收集進度。"}; }
  if(/石碑|拓印/.test(text)){ const s = nearest(ex.stelae);
    if(s) return {x:s.x, z:s.z, name:s.name || "未拓印石碑"};
    return {none:true, hint:"石碑已全拓印；按 M 開地圖看圖鑑。"}; }
  if(/觀景/.test(text)){ const v = nearest(ex.viewpoints);
    if(v) return {x:v.x, z:v.z, name:v.name || "未到訪觀景點"};
    return {none:true, hint:"觀景點已全到訪；按 M 開地圖回顧。"}; }
  if(!text || /自由探索|完成/.test(text))
    return {none:true, hint:"目前是自由探索，沒有固定任務目標。按 M 開地圖挑地點，或左鍵點地面移動（會顯示引導線）。"};
  return {none:true, hint:"這個任務（「" + text + "」）沒有固定座標，無法畫引導線；按 M 開地圖對照地點，或靠近相關 NPC 查看。 "};
}

/* ══════════ 可抽共用視覺核心（比照 ground-warn 的 createX 形式）══════════
   docs/shared 目前無引導線/任務標記/距離尺標模組（quest-log 只記步驟無座標、
   exploration 記區域無標記繪製），先在本層自製，但介面設計成可直接抽共用：
     const view = createNavGuide({THREE, scene, groundH, camera, V3});
     view.draw([{x,z},...], {color, time, name});  // 淡虛線+流動箭頭+標記+距離標籤
     view.hide();
   距離一律公尺（>=1m x.x m、<1m xx cm），與 shared interact 距離概念對齊。
   camera 可傳物件或 () => camera；groundH(x,z) 回地面高度（公尺）。 */
const MAX_PTS = 320, MAX_CHEV = 30;
const COL_CLICK = 0x7fd4e8, COL_QUEST = 0xffd75e;
export function createNavGuide(deps){
  const THREE = deps.THREE, groundH = deps.groundH || (() => 0);
  const getCamera = typeof deps.camera === "function" ? deps.camera : () => deps.camera;
  const V3 = deps.V3 || THREE.Vector3;
  const group = new THREE.Group(); group.visible = false; group.renderOrder = 998;
  const linePos = new Float32Array(MAX_PTS * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(linePos, 3));
  const line = new THREE.Line(geo, new THREE.LineDashedMaterial({
    color:COL_CLICK, dashSize:.55, gapSize:.35, transparent:true, opacity:.5,
    depthTest:false}));
  line.frustumCulled = false; line.renderOrder = 998; group.add(line);
  const chevrons = [], chevGeo = new THREE.ConeGeometry(.34, .95, 4);
  chevGeo.rotateX(Math.PI / 2); chevGeo.scale(1, .18, 1); // 平貼地面、尖端朝 +z
  for(let i = 0; i < MAX_CHEV; i++){
    const m = new THREE.Mesh(chevGeo, new THREE.MeshBasicMaterial({
      color:COL_CLICK, transparent:true, opacity:.72, depthTest:false}));
    m.visible = false; m.renderOrder = 999; group.add(m); chevrons.push(m);
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(.72, .98, 36),
    new THREE.MeshBasicMaterial({color:COL_QUEST, transparent:true, opacity:.85,
      depthWrite:false, depthTest:false, side:THREE.DoubleSide}));
  ring.rotation.x = -Math.PI / 2; ring.renderOrder = 999; group.add(ring);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(.32, .55, 9, 14, 1, true),
    new THREE.MeshBasicMaterial({color:COL_QUEST, transparent:true, opacity:.13,
      depthWrite:false, depthTest:false, blending:THREE.AdditiveBlending,
      side:THREE.DoubleSide}));
  pillar.renderOrder = 997; group.add(pillar);
  const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(.38),
    new THREE.MeshBasicMaterial({color:COL_QUEST, transparent:true, opacity:.95,
      depthTest:false}));
  diamond.renderOrder = 999; group.add(diamond);
  deps.scene.add(group);
  const labelEl = document.createElement("div");
  labelEl.id = "navGuideLabel";
  labelEl.style.cssText = "position:fixed;left:0;top:0;z-index:14;pointer-events:none;" +
    "transform:translate(-50%,-130%);padding:5px 11px;border-radius:999px;display:none;" +
    "background:rgba(7,14,21,.82);border:1px solid rgba(255,215,94,.75);color:#ffe9c8;" +
    "font:600 13px/1.4 'Noto Sans TC',system-ui,sans-serif;letter-spacing:.06em;white-space:nowrap";
  (deps.labelParent || document.body).appendChild(labelEl);
  let shownRoute = null;
  function sampleRoute(pts){ /* 貼地形高度取樣折線 */
    const out = [];
    for(let s = 0; s < pts.length - 1; s++){
      const a = pts[s], b = pts[s + 1];
      const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(d / 1.1));
      for(let i = (s === 0 ? 0 : 1); i <= n && out.length < MAX_PTS; i++){
        const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n;
        out.push({x, y:groundH(x, z) + .14, z});
      }
    }
    return out;
  }
  function draw(pts, o){
    const color = (o && o.color) || COL_CLICK, time = (o && o.time) || 0;
    const targetName = (o && o.name) || "目標";
    const sampled = sampleRoute(pts);
    shownRoute = pts.map(p => ({x:p.x, z:p.z}));
    if(sampled.length < 2){ hide(); return; }
    group.visible = true;
    sampled.forEach((p, i) => { linePos[i * 3] = p.x; linePos[i * 3 + 1] = p.y; linePos[i * 3 + 2] = p.z; });
    line.geometry.setDrawRange(0, sampled.length);
    line.geometry.attributes.position.needsUpdate = true;
    line.computeLineDistances();
    line.material.color.setHex(color);
    let total = 0; const segs = [];
    for(let i = 1; i < sampled.length; i++){
      const d = Math.hypot(sampled[i].x - sampled[i - 1].x, sampled[i].z - sampled[i - 1].z);
      segs.push({a:sampled[i - 1], b:sampled[i], d, from:total}); total += d;
    }
    const spacing = 2.3, phase = (time * 1.6) % spacing;
    let ci = 0;
    for(let s = 1.1 + phase; s < total - .4 && ci < MAX_CHEV; s += spacing){
      const seg = segs.find(g => s >= g.from && s <= g.from + g.d);
      if(!seg || seg.d < .01) continue;
      const t = (s - seg.from) / seg.d, m = chevrons[ci++];
      m.position.set(seg.a.x + (seg.b.x - seg.a.x) * t,
                     seg.a.y + (seg.b.y - seg.a.y) * t + .05,
                     seg.a.z + (seg.b.z - seg.a.z) * t);
      m.rotation.y = Math.atan2(seg.b.x - seg.a.x, seg.b.z - seg.a.z);
      m.material.color.setHex(color); m.visible = true;
    }
    for(; ci < MAX_CHEV; ci++) chevrons[ci].visible = false;
    const tp = pts[pts.length - 1], gy = groundH(tp.x, tp.z);
    ring.position.set(tp.x, gy + .12, tp.z); ring.material.color.setHex(color);
    const pulse = 1 + Math.sin(time * 4) * .12; ring.scale.set(pulse, pulse, 1);
    pillar.position.set(tp.x, gy + 4.5, tp.z); pillar.material.color.setHex(color);
    diamond.position.set(tp.x, gy + 2.35 + Math.sin(time * 2.6) * .22, tp.z);
    diamond.rotation.y = time * 2.2; diamond.material.color.setHex(color);
    const from = pts[0], dx = tp.x - from.x, dz = tp.z - from.z;
    const distTxt = compassLabel(dx, dz) + "方 " + formatDistance(Math.hypot(dx, dz));
    labelEl.dataset.dist = distTxt;
    labelEl.style.borderColor = color === COL_QUEST ? "rgba(255,215,94,.75)" : "rgba(127,212,232,.75)";
    labelEl.style.color = color === COL_QUEST ? "#ffe9c8" : "#d8f4fc";
    const camera = getCamera();
    if(camera){
      const v = new V3(tp.x, gy + 3.1, tp.z).project(camera);
      let sx = (v.x * .5 + .5) * innerWidth, sy = (-v.y * .5 + .5) * innerHeight;
      const behind = v.z > 1;
      if(behind){ sx = innerWidth - sx; sy = innerHeight + 120; }
      const offScreen = behind || sx < 90 || sx > innerWidth - 90 ||
                        sy < 64 || sy > innerHeight - 80;
      /* 邊緣方向指示：畫面外夾邊＋箭頭；畫面內只剩小字距離，不礙眼 */
      const arrow = offScreen ? edgeArrow(sx, sy, innerWidth, innerHeight) : "";
      labelEl.innerHTML = (arrow ? arrow + " " : "") + "◆ " +
        targetName.replace(/[<>&]/g, "") +
        " <span style='font-size:11px;opacity:.85'>" + distTxt + "</span>";
      /* 依標籤實際寬度夾邊（translate -50%：半寬可能 >90px，固定值會裁切） */
      labelEl.style.display = "block";
      const halfW = Math.min(labelEl.offsetWidth / 2 + 8, innerWidth / 2);
      sx = Math.max(halfW, Math.min(innerWidth - halfW, sx));
      sy = Math.max(64, Math.min(innerHeight - 120, sy));
      labelEl.style.left = sx + "px"; labelEl.style.top = sy + "px";
      labelEl.style.opacity = offScreen ? "1" : ".92";
      labelEl.style.display = "block";
    }
  }
  function hide(){
    group.visible = false; labelEl.style.display = "none"; shownRoute = null;
  }
  return {draw, hide, group, labelEl,
    state: () => ({route:shownRoute, label:labelEl.textContent,
      labelShown:labelEl.style.display !== "none", visible:group.visible})};
}

/* ══════════ 本層接線：點擊移動 / 改道 / 任務引導 ══════════ */
let view = null, quest = null;   // quest {x,z,name,wp,detours}
function allColliders(){
  return (kernel.colliders || []).concat(kernel.dynamicColliders || []);
}
function drawRoute(pts, color, time, name){ if(view) view.draw(pts, {color, time, name}); }
function hideGuide(){ if(view) view.hide(); }

/* 點擊當下直線被擋 → 先規劃繞行點（input.js setClickMove 後呼叫） */
function planForClickMove(cm){
  if(!cm) return false;
  const wp = planDetour(kernel.P.pos, cm, allColliders(), {y:kernel.P.pos.y});
  if(!wp) return false;
  cm.wp = {x:wp.x, z:wp.z}; cm.detours = (cm.detours || 0) + 1;
  if(kernel.toast) kernel.toast("直線受阻 · 已規劃繞行路線", 2);
  return true;
}
/* 移動中卡住（movement.js _cmStuck>1.2s）：先改道，失敗回 false 由呼叫端停止+提示 */
function onStuck(){
  const cm = kernel.clickMove;
  if(!cm || (cm.detours || 0) >= 6) return false;
  const wp = planDetour(kernel.P.pos, cm, allColliders(),
                        {y:kernel.P.pos.y, force:true});
  if(!wp) return false;
  cm.wp = {x:wp.x, z:wp.z}; cm.detours = (cm.detours || 0) + 1;
  cm.t = performance.now(); // 改道後重置 25s 逾時，不因繞路被砍
  if(kernel.toast) kernel.toast("前方受阻 · 已改道繞行（跟著引導線）", 2.2);
  return true;
}
function questContext(){
  const st = kernel.expState || {};
  return {
    questText: st.questText || "",
    escortStage: kernel.escortState && kernel.escortState.stage,
    escortTo: kernel.EXP56 && kernel.EXP56.escort && kernel.EXP56.escort.to,
    carrying: !!st.carrying, crateActive: !!st.crateActive,
    crateDelivery: st.crateDelivery,
    buildings: (kernel.buildings || []).map(b => ({id:b.id, name:b.name, x:b.x, z:b.z})),
    npcs: (kernel.npcs || []).map(n => ({name:n.name, x:n.pos.x, z:n.pos.z})),
    explore: kernel.explore, player: kernel.P.pos,
    landmarks: {well:kernel.WELL, tree:kernel.TREE, fort:kernel.FORT,
      gate:kernel.BOSS56 && kernel.BOSS56.gate,
      station:kernel.EXP56 && kernel.EXP56.stationHall},
  };
}
function guideTo(x, z, name){
  quest = {x, z, name:name || "任務目標", wp:null, detours:0};
  const wp = planDetour(kernel.P.pos, quest, allColliders(), {y:kernel.P.pos.y});
  if(wp){ quest.wp = {x:wp.x, z:wp.z}; quest.detours = 1; }
  return quest;
}
function toggleQuestGuide(){
  if(quest){ quest = null; hideGuide();
    if(kernel.toast) kernel.toast("任務引導已關閉", 1.8); return null; }
  const t = resolveQuestTarget(questContext());
  if(t.none){
    if(kernel.toast) kernel.toast(t.hint, 4.6);
    return t;
  }
  guideTo(t.x, t.z, t.name);
  const dx = t.x - kernel.P.pos.x, dz = t.z - kernel.P.pos.z;
  if(kernel.toast) kernel.toast("任務目標：" + t.name + " · " + compassLabel(dx, dz) +
    "方 " + formatDistance(Math.hypot(dx, dz)) + " · 跟著金色引導線走（再點任務關閉）", 3.6);
  if(kernel.SFX) kernel.SFX.ui();
  return t;
}
function clearQuest(){ quest = null; }

function updateNavGuide(dt, time){
  if(!view || !kernel.P || !kernel.P.started){ hideGuide(); return; }
  const P = kernel.P, cm = kernel.clickMove;
  if(cm){ /* 點擊移動優先（青色）；到達/取消由 combat/input 清 clickMove 後自動消失 */
    /* waypoint 走完後直線又被擋（柵欄後還有屋）→ 節流重規劃，不等卡住 */
    if(!cm.wp && (cm.detours || 0) < 6 && time - (cm._navT || 0) > .5){
      cm._navT = time;
      const wp = planDetour(P.pos, cm, allColliders(), {y:P.pos.y});
      if(wp){ cm.wp = {x:wp.x, z:wp.z}; cm.detours = (cm.detours || 0) + 1; }
    }
    const pts = [{x:P.pos.x, z:P.pos.z}];
    if(cm.wp) pts.push(cm.wp);
    pts.push({x:cm.x, z:cm.z});
    drawRoute(pts, COL_CLICK, time, cm.wp ? "移動目標（繞行中）" : "移動目標");
    return;
  }
  if(quest){
    const d = Math.hypot(quest.x - P.pos.x, quest.z - P.pos.z);
    if(d < 3){
      const name = quest.name; quest = null; hideGuide();
      if(kernel.toast) kernel.toast("已到達任務目標附近：" + name, 3);
      if(kernel.SFX) kernel.SFX.success && kernel.SFX.success();
      return;
    }
    if(quest.wp && Math.hypot(quest.wp.x - P.pos.x, quest.wp.z - P.pos.z) < 1.6){
      quest.wp = null;
      if(quest.detours < 6){
        const wp = planDetour(P.pos, quest, allColliders(), {y:P.pos.y});
        if(wp){ quest.wp = {x:wp.x, z:wp.z}; quest.detours++; }
      }
    }
    const pts = [{x:P.pos.x, z:P.pos.z}];
    if(quest.wp) pts.push(quest.wp);
    pts.push({x:quest.x, z:quest.z});
    drawRoute(pts, COL_QUEST, time, quest.name);
    return;
  }
  hideGuide();
}

export function register(context){
  kernel = context;
  kernel.navGuide = {
    planForClickMove, onStuck, toggleQuestGuide, guideTo, clearQuest,
    resolveQuestTarget: () => resolveQuestTarget(questContext()),
    state: () => ({quest: quest && {...quest}, clickMove: kernel.clickMove || null,
                   ...(view ? view.state() : {route:null, label:null,
                     labelShown:false, visible:false})}),
  };
  kernel.updateNavGuide = updateNavGuide;
}

export async function init(context){
  kernel = context;
  if(kernel.scene && kernel.THREE)
    view = createNavGuide({THREE:kernel.THREE, scene:kernel.scene,
      groundH:(x, z) => kernel.groundH(x, z), camera:() => kernel.camera,
      V3:kernel.V3});
  /* 任務追蹤條點擊引導（expansion-ui 每幀重建內部 HTML，監聽掛在外框委派） */
  const tracker = document.getElementById("expTracker");
  if(tracker){
    tracker.title = "點擊任務文字：顯示目標引導線";
    tracker.addEventListener("click", e => {
      if(e.target.closest && e.target.closest(".expQuest")) toggleQuestGuide();
    });
  }
}
