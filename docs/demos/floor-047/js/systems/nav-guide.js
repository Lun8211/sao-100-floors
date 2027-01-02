/**
 * 第 47 層 回憶之丘與繁花之城 — 導航引導（2026-12-31 新增）
 * 職責：
 *  1) 左鍵點擊移動時，地面箭頭虛線顯示玩家→（繞行點）→目標路徑，
 *     移動中即時更新，到達／取消（鍵盤、搖桿、攻擊）即消失。
 *  2) 自動移動被地形／碰撞擋住（一段時間幾乎無進展）時，用 isFreeSpot
 *     左右探測選繞行 waypoint 自動改道；繞行次數用盡或找不到空位，
 *     直接停止並 toast 提示，不原地卡死。
 *  3) 點任務追蹤 UI（#quest）：顯示目標光柱＋引導線＋方向距離文字；
 *     任務無固定座標（questTarget() 為 null）時 toast 說明目前任務內容。
 *     再點一次任務取消引導；走到目標附近自動結束。
 *  距離尺標：>=1m 顯示 x.x m、<1m 顯示 xx cm；目標在畫面外時
 *  螢幕邊緣顯示方向箭頭＋距離，目標標記旁有小字距離，引導線刻意淡。
 * 接線方式：只觀察 kernel.moveTarget（input.js 設定、movement.js 驅動），
 * 不改既有移動邏輯；改道時把 moveTarget 換成繞行點、到點再換回終點。
 * 純邏輯（compassLabel / formatDist / findDetour / createNavController）可 node 直接測；
 * 介面為可抽共用的 createNavGuide({THREE, scene, ...}) 工廠（比照 ground-warn），
 * docs/shared 目前無引導線/任務標記/距離尺標模組，故本層自製、不改 shared。
 */

let kernel;

/* ---------- 純邏輯 ---------- */

const DIRS = ["北", "東北", "東", "東南", "南", "西南", "西", "西北"];

/** 世界座標方向標籤：北 = -Z、東 = +X（與 config 佈局一致）。 */
export function compassLabel(dx, dz) {
  if (!dx && !dz) return "原地";
  const deg = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
  return DIRS[Math.round(deg / 45) % 8];
}

/** 距離尺標：>=1m → x.x m；<1m → xx cm。 */
export function formatDist(d) {
  if (!(d >= 0)) return "0 cm";
  return d >= 1 ? d.toFixed(1) + " m" : Math.round(d * 100) + " cm";
}

/**
 * 左右探測繞行點：以朝目標方向為基準，依序試 ±50/±80/±115/±150 度、
 * 半徑 2.2/3.6/5.2m，候選點與中途點都要 isFreeSpot 可站；
 * 選「離目標近、繞行角度小」者。找不到回 null（呼叫端停止並提示）。
 */
export function findDetour(px, pz, tx, tz, isFree, refY) {
  const free = typeof isFree === "function" ? isFree : () => true;
  const base = Math.atan2(tx - px, tz - pz);
  let best = null, bestScore = Infinity;
  for (const deg of [50, -50, 80, -80, 115, -115, 150, -150]) {
    const a = base + (deg * Math.PI) / 180;
    for (const r of [2.2, 3.6, 5.2]) {
      const x = px + Math.sin(a) * r, z = pz + Math.cos(a) * r;
      if (!free(x, z, 0.38, refY)) continue;
      if (!free(px + Math.sin(a) * r * 0.5, pz + Math.cos(a) * r * 0.5, 0.38, refY)) continue;
      const score = Math.hypot(tx - x, tz - z) + Math.abs(deg) * 0.012 + r * 0.08;
      if (score < bestScore) { bestScore = score; best = { x, z }; }
    }
  }
  return best;
}

/** 目標點本身不可站（點到樹／家具／噴泉）時，找最近可站空位；找不到回原點。 */
export function nearestFree(px, pz, tx, tz, isFree, refY) {
  const free = typeof isFree === "function" ? isFree : () => true;
  if (free(tx, tz, 0.38, refY)) return { x: tx, z: tz, adjusted: false };
  let best = null, bd = Infinity;
  for (const r of [0.9, 1.5, 2.2, 3.0]) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const x = tx + Math.sin(a) * r, z = tz + Math.cos(a) * r;
      if (!free(x, z, 0.38, refY)) continue;
      const d = Math.hypot(x - px, z - pz);
      if (d < bd) { bd = d; best = { x, z, adjusted: true }; }
    }
    if (best) return best;
  }
  return { x: tx, z: tz, adjusted: false };
}

const MAX_DETOURS = 5;      /* 連續改道上限，用盡就停止提示 */
const BLOCK_WINDOW = 0.9;   /* 進展檢查窗（秒） */
const BLOCK_PROGRESS = 0.12;/* 窗內朝目標進展 < 此值（m）視為被擋 */

/**
 * 導航狀態機（與渲染分離，env 注入方便測試）：
 * env = { player(), moveTarget(), setMoveTarget(mt|null), isFree(x,z,r,y),
 *         toast(main,sub,ms), manualInput(), questTarget(), questText() }
 * update(dt) 回傳繪製狀態 { kind:'click'|'quest'|null, path:[{x,z}...],
 * label, dist, detouring }；path 第一個點是玩家位置。
 */
export function createNavController(env) {
  const st = {
    final: null,        /* 點擊移動終點 {x,z} */
    waypoint: null,     /* 目前繞行點 */
    expected: null,     /* 我們認得的 moveTarget 物件參照 */
    detours: 0,
    questOn: false,
    questPos: null,     /* 本幀任務座標快取 */
    _winT: 0, _winDist: null, _grace: 0,
  };

  function clearClick() {
    st.final = null; st.waypoint = null; st.expected = null;
    st.detours = 0; st._winT = 0; st._winDist = null;
  }
  function setTarget(x, z) {
    const p = env.player();
    const d = Math.hypot(x - p.x, z - p.z);
    const mt = { x, z, t: Math.min(60, Math.max(14, d / 2.2 + 8)) };
    env.setMoveTarget(mt);
    st.expected = mt;
    st._winT = 0; st._winDist = null; st._grace = 0.55;
    return mt;
  }
  function failBlocked() {
    clearClick();
    env.setMoveTarget(null);
    env.toast("前方被擋住，無法自動繞行，已停止移動", "NAV", 2600);
  }

  /** 點任務追蹤 UI：切換任務引導。無座標 → toast 說明，不開引導。 */
  function toggleQuest() {
    if (st.questOn) {
      st.questOn = false; st.questPos = null;
      env.toast("已取消任務引導", "QUEST", 1400);
      return false;
    }
    const tgt = env.questTarget ? env.questTarget() : null;
    if (!tgt) {
      const q = env.questText ? env.questText() : null;
      env.toast(q ? "目前任務沒有固定座標：" + q : "目前任務沒有固定座標，先在附近探索看看",
        "QUEST", 3200);
      return false;
    }
    /* 引導線只畫一條：開任務引導先取消點擊自動移動，避免兩條線打架 */
    if (st.final) { clearClick(); env.setMoveTarget(null); }
    st.questOn = true;
    st.questPos = { x: tgt[0], z: tgt[1] };
    const p = env.player();
    const dx = tgt[0] - p.x, dz = tgt[1] - p.z;
    env.toast("任務目標在" + compassLabel(dx, dz) + "方 " + formatDist(Math.hypot(dx, dz)) +
      "，沿金色引導線前往（再點任務取消）", "QUEST", 3200);
    return true;
  }

  function update(dt) {
    const p = env.player();
    const mt = env.moveTarget();

    /* 新的點擊移動（input.js 設了我們不認得的 moveTarget）→ 認領為終點 */
    if (mt && mt !== st.expected) {
      const adj = nearestFree(p.x, p.z, mt.x, mt.z, env.isFree, p.y);
      st.final = { x: adj.x, z: adj.z };
      st.waypoint = null; st.detours = 0; st.questOn = false; st.questPos = null;
      if (adj.adjusted) {
        env.toast("目標點無法站立，改前往最近的空位", "NAV", 2200);
        setTarget(adj.x, adj.z);
      } else {
        st.expected = mt;
        mt.t = Math.max(mt.t || 14, Math.min(60, Math.hypot(mt.x - p.x, mt.z - p.z) / 2.2 + 8));
        st._winT = 0; st._winDist = null; st._grace = 0.55;
      }
    }

    if (st.final) {
      const goal = st.waypoint || st.final;
      const dGoal = Math.hypot(goal.x - p.x, goal.z - p.z);
      const dFinal = Math.hypot(st.final.x - p.x, st.final.z - p.z);

      if (env.manualInput && env.manualInput()) {
        clearClick(); /* 鍵盤／搖桿接管：movement 會清 moveTarget，引導同步消失 */
      } else if (!env.moveTarget()) {
        if (st.waypoint && dGoal < 0.75) {
          st.waypoint = null;              /* 繞行點到達 → 繼續往終點 */
          setTarget(st.final.x, st.final.z);
        } else if (dFinal < 0.8) {
          clearClick();                    /* 到達終點 */
        } else {
          clearClick();                    /* 被攻擊／對話／逾時等取消 */
        }
      } else if (dFinal < 0.42 && !st.waypoint) {
        env.setMoveTarget(null);           /* 已到終點（movement 門檻 .38 前先收） */
        clearClick();
      } else if (st.waypoint && dGoal < 0.5) {
        st.waypoint = null;
        setTarget(st.final.x, st.final.z);
      } else {
        /* 被擋偵測：窗內朝目前目標幾乎無進展 → 改道或停止 */
        if (st._grace > 0) st._grace -= dt;
        else if (dGoal > 1.2) {
          if (st._winDist === null) { st._winDist = dGoal; st._winT = 0; }
          st._winT += dt;
          if (st._winT >= BLOCK_WINDOW) {
            const progress = st._winDist - dGoal;
            st._winT = 0; st._winDist = dGoal;
            if (progress < BLOCK_PROGRESS) {
              st.detours++;
              const det = st.detours <= MAX_DETOURS
                ? findDetour(p.x, p.z, st.final.x, st.final.z, env.isFree, p.y)
                : null;
              if (!det) failBlocked();
              else {
                st.waypoint = det;
                setTarget(det.x, det.z);
                if (st.detours === 1)
                  env.toast("前方被擋住，自動繞行中", "NAV", 2000);
              }
            }
          }
        } else { st._winT = 0; st._winDist = null; }
      }
    }

    /* 任務引導：座標每幀刷新（目標 NPC 會移動），到附近自動結束 */
    if (st.questOn) {
      const tgt = env.questTarget ? env.questTarget() : null;
      if (!tgt) { st.questOn = false; st.questPos = null; }
      else {
        st.questPos = { x: tgt[0], z: tgt[1] };
        if (Math.hypot(tgt[0] - p.x, tgt[1] - p.z) < 3.5) {
          st.questOn = false; st.questPos = null;
          env.toast("已到達任務目標附近", "QUEST", 2200);
        }
      }
    }

    if (st.final) {
      const path = [{ x: p.x, z: p.z }];
      if (st.waypoint) path.push({ x: st.waypoint.x, z: st.waypoint.z });
      path.push({ x: st.final.x, z: st.final.z });
      const d = Math.hypot(st.final.x - p.x, st.final.z - p.z);
      return { kind: "click", path, dist: d, detouring: !!st.waypoint,
        label: (st.waypoint ? "繞行中 · " : "移動中 · ") +
          compassLabel(st.final.x - p.x, st.final.z - p.z) + "方 " + formatDist(d) };
    }
    if (st.questOn && st.questPos) {
      const dx = st.questPos.x - p.x, dz = st.questPos.z - p.z;
      const d = Math.hypot(dx, dz);
      return { kind: "quest", path: [{ x: p.x, z: p.z }, { x: st.questPos.x, z: st.questPos.z }],
        dist: d, detouring: false,
        label: "任務目標 · " + compassLabel(dx, dz) + "方 " + formatDist(d) };
    }
    return { kind: null, path: [], dist: 0, detouring: false, label: "" };
  }

  return { state: st, update, toggleQuest, clearClick };
}

/* ---------- 可抽共用工廠（比照 ground-warn 形式，勿改 shared） ---------- */

/**
 * createNavGuide({ THREE, scene, camera, host, groundY,
 *   player, moveTarget, setMoveTarget, isFree, toast,
 *   manualInput, questTarget, questText })
 * - THREE/scene 省略時只跑狀態機（node 測試）；camera 可傳物件或 () => camera。
 * - host：邊緣指示/距離標籤掛載的 DOM 元素（省略用 document.body）。
 * - groundY(x,z,refY)：貼地高度；距離一律公尺。
 * 回傳 { controller, state, toggleQuest, update(dt), view(), hide(), dispose() }。
 * 之後要抽到 docs/shared 只需搬本檔純邏輯＋本工廠，樓層改 import 即可。
 */
export function createNavGuide(opts = {}) {
  const ctrl = createNavController(opts);


  const MAX_CHEV = 90;
  let group = null, chev = null, line = null, ring = null, pillar = null;
  let chip = null, edgeEl = null, edgeArrow = null, edgeDist = null, tgtLabel = null;
  let elapsed = 0, lastKind = null, _pv = null, _dir = null;
  let _mat, _quat, _pos, _scl, _eul;
  const groundY = typeof opts.groundY === "function" ? opts.groundY : (x, z, refY) => refY || 0;
  const getCamera = () => (typeof opts.camera === "function" ? opts.camera() : opts.camera);
  const hostEl = () => opts.host || (typeof document !== "undefined" ? document.body : null);

  function buildVisuals() {
    const T = opts.THREE;
    group = new T.Group();
    group.visible = false;
    /* 地面箭頭：扁錐體 instanced，沿路徑流動 */
    const cg = new T.ConeGeometry(0.34, 0.95, 4);
    cg.rotateX(Math.PI / 2);           /* 錐尖朝 +Z，之後以 yaw 對齊路徑方向 */
    cg.scale(1, 0.32, 1);
    const cm = new T.MeshBasicMaterial({ color: 0x35b6e8, transparent: true, opacity: 0.78,
      depthWrite: false });
    chev = new T.InstancedMesh(cg, cm, MAX_CHEV);
    chev.instanceMatrix.setUsage(T.DynamicDrawUsage);
    chev.frustumCulled = false;
    chev.renderOrder = 6;
    group.add(chev);
    /* 貼地虛線（箭頭之間補連續感） */
    const lg = new T.BufferGeometry();
    lg.setAttribute("position", new T.BufferAttribute(new Float32Array(3 * 160), 3));
    line = new T.Line(lg, new T.LineDashedMaterial({ color: 0x6fd4e8, transparent: true,
      opacity: 0.55, dashSize: 0.7, gapSize: 0.45, depthWrite: false }));
    line.frustumCulled = false;
    line.renderOrder = 6;
    group.add(line);
    /* 目標光環＋光柱（光柱不吃深度，遠處也看得到任務目標） */
    ring = new T.Mesh(new T.RingGeometry(0.75, 1.0, 40),
      new T.MeshBasicMaterial({ color: 0xffd23e, transparent: true, opacity: 0.72,
        side: T.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.renderOrder = 6;
    group.add(ring);
    pillar = new T.Mesh(new T.CylinderGeometry(0.32, 0.55, 1, 20, 1, true),
      new T.MeshBasicMaterial({ color: 0xffd23e, transparent: true, opacity: 0.34,
        blending: T.AdditiveBlending, depthWrite: false, depthTest: false,
        side: T.DoubleSide }));
    pillar.renderOrder = 7;
    group.add(pillar);
    opts.scene.add(group);
    _mat = new T.Matrix4(); _quat = new T.Quaternion(); _pos = new T.Vector3();
    _scl = new T.Vector3(); _eul = new T.Euler();
  }

  function buildChip() {
    chip = document.createElement("div");
    chip.id = "navguide-chip";
    chip.style.cssText = "position:absolute;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));" +
      "transform:translateX(-50%);padding:6px 16px;border-radius:999px;pointer-events:none;" +
      "background:var(--us-sheet,rgba(10,16,24,.72));border:1px solid var(--us-accent,rgba(111,212,232,.55));color:var(--us-ink,#dff4ff);" +
      "font:700 13px/1.4 'Noto Sans TC',sans-serif;letter-spacing:.06em;white-space:nowrap;" +
      "opacity:0;transition:opacity .25s;z-index:30";
    hostEl().appendChild(chip);
  }

  /* 螢幕邊緣方向指示＋目標標記小字距離（常見 RPG 做法，不擋畫面中央） */
  function buildOverlays() {
    const host = hostEl();
    edgeEl = document.createElement("div");
    edgeEl.id = "navguide-edge";
    edgeEl.style.cssText = "position:absolute;left:0;top:0;width:52px;margin:-26px 0 0 -26px;" +
      "display:flex;flex-direction:column;align-items:center;gap:0;pointer-events:none;z-index:30;" +
      "opacity:0;transition:opacity .25s;text-shadow:0 1px 4px #000,0 0 8px rgba(0,0,0,.6)";
    edgeArrow = document.createElement("div");
    edgeArrow.textContent = "▲";
    edgeArrow.style.cssText = "font-size:19px;line-height:1;color:var(--us-accent,#ffd23e);text-shadow:0 1px 3px rgba(0,0,0,.6)";
    edgeDist = document.createElement("div");
    edgeDist.style.cssText = "font:700 11px/1.3 'Noto Sans TC',sans-serif;color:var(--us-ink,#fff);white-space:nowrap;" +
      "background:var(--us-sheet,rgba(10,16,24,.55));padding:0 7px;border-radius:999px";
    edgeEl.appendChild(edgeArrow); edgeEl.appendChild(edgeDist);
    host.appendChild(edgeEl);
    tgtLabel = document.createElement("div");
    tgtLabel.id = "navguide-target";
    tgtLabel.style.cssText = "position:absolute;left:0;top:0;transform:translate(-50%,-130%);" +
      "pointer-events:none;z-index:30;opacity:0;transition:opacity .25s;white-space:nowrap;" +
      "font:700 11.5px/1.3 'Noto Sans TC',sans-serif;color:var(--us-ink,#fff);" +
      "background:var(--us-sheet,rgba(10,16,24,.5));padding:1px 8px;border-radius:999px";
    host.appendChild(tgtLabel);
    _pv = new opts.THREE.Vector3(); _dir = new opts.THREE.Vector3();
  }

  function hideOverlays() {
    if (edgeEl) edgeEl.style.opacity = "0";
    if (tgtLabel) tgtLabel.style.opacity = "0";
  }

  function drawGuide(view, dt) {
    if (!group) return;
    if (!view.kind || view.path.length < 2) {
      group.visible = false;
      if (chip) chip.style.opacity = "0";
      hideOverlays();
      lastKind = null;
      return;
    }
    elapsed += dt;
    const quest = view.kind === "quest";
    const col = quest ? 0xf0a51e : 0x1f9fd6;
    if (lastKind !== view.kind) {
      chev.material.color.setHex(col);
      line.material.color.setHex(col);
      ring.material.color.setHex(col);
      pillar.material.color.setHex(col);
      lastKind = view.kind;
    }
    group.visible = true;
    const p = opts.player();
    const refY = p.y;

    /* 路徑總長與箭頭間距：近距離密、遠距離（任務）自動拉開，上限 MAX_CHEV */
    const pts = view.path;
    const segs = [];
    let total = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
      segs.push(len); total += len;
    }
    const spacing = Math.max(1.35, total / (MAX_CHEV - 2));
    const flow = (elapsed * 2.2) % spacing;
    let n = 0;
    for (let d = 1.1 + flow; d < total - 0.35 && n < MAX_CHEV; d += spacing) {
      let acc = 0, x = 0, z = 0, yaw = 0;
      for (let i = 0; i < segs.length; i++) {
        if (d <= acc + segs[i] || i === segs.length - 1) {
          const t = segs[i] > 0 ? Math.min(1, Math.max(0, (d - acc) / segs[i])) : 0;
          x = pts[i].x + (pts[i + 1].x - pts[i].x) * t;
          z = pts[i].z + (pts[i + 1].z - pts[i].z) * t;
          yaw = Math.atan2(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
          break;
        }
        acc += segs[i];
      }
      const pulse = 1.0 + Math.sin(elapsed * 5 - d * 0.9) * 0.12;
      _eul.set(0, yaw, 0); _quat.setFromEuler(_eul);
      _pos.set(x, groundY(x, z, refY) + 0.4, z);
      _scl.set(pulse, pulse, pulse);
      _mat.compose(_pos, _quat, _scl);
      chev.setMatrixAt(n++, _mat);
    }
    chev.count = n;
    chev.instanceMatrix.needsUpdate = true;

    /* 虛線：沿路徑每 ~1m 取一點貼地 */
    const attr = line.geometry.attributes.position;
    let ln = 0;
    const step = Math.max(1, total / 150);
    for (let d = 0; d <= total && ln < 160; d += step) {
      let acc = 0, x = pts[pts.length - 1].x, z = pts[pts.length - 1].z;
      for (let i = 0; i < segs.length; i++) {
        if (d <= acc + segs[i] || i === segs.length - 1) {
          const t = segs[i] > 0 ? Math.min(1, Math.max(0, (d - acc) / segs[i])) : 0;
          x = pts[i].x + (pts[i + 1].x - pts[i].x) * t;
          z = pts[i].z + (pts[i + 1].z - pts[i].z) * t;
          break;
        }
        acc += segs[i];
      }
      attr.setXYZ(ln++, x, groundY(x, z, refY) + 0.3, z);
    }
    line.geometry.setDrawRange(0, ln);
    attr.needsUpdate = true;
    line.computeLineDistances();

    /* 目標光環＋光柱 */
    const end = pts[pts.length - 1];
    const ey = groundY(end.x, end.z, refY);
    const rp = 1 + Math.sin(elapsed * 4) * 0.16;
    ring.position.set(end.x, ey + 0.14, end.z);
    ring.scale.set(rp, rp, 1);
    const h = quest ? 26 : 9;
    pillar.scale.set(1, h, 1);
    pillar.position.set(end.x, ey + h / 2, end.z);
    pillar.material.opacity = quest ? 0.26 : 0.15;

    /* 目標投影：畫面內→標記旁小字距離；畫面外/背後→邊緣箭頭＋距離 */
    const cam = getCamera();
    if (edgeEl && cam) {
      cam.getWorldDirection(_dir);
      const tx = end.x - cam.position.x,
            ty = ey + 2.4 - cam.position.y,
            tz = end.z - cam.position.z;
      const behind = tx * _dir.x + ty * _dir.y + tz * _dir.z < 0;
      _pv.set(end.x, ey + 2.4, end.z).project(cam);
      let sx = (_pv.x * 0.5 + 0.5) * innerWidth;
      let sy = (-_pv.y * 0.5 + 0.5) * innerHeight;
      if (behind) { sx = innerWidth - sx; sy = innerHeight - sy; }
      const mx = 58, myT = 96, myB = 118;
      const off = behind || sx < mx || sx > innerWidth - mx || sy < myT || sy > innerHeight - myB;
      const colCss = quest ? "var(--us-accent,#ffd23e)" : "var(--us-info,#6fd4e8)"; /* S54 語意色 */
      if (off) {
        const cx = Math.min(innerWidth - mx, Math.max(mx, sx));
        const cy = Math.min(innerHeight - myB, Math.max(myT, sy));
        edgeEl.style.transform = "translate(" + cx + "px," + cy + "px)";
        const ang = Math.atan2(sy - innerHeight / 2, sx - innerWidth / 2);
        edgeArrow.style.transform = "rotate(" + (ang * 180 / Math.PI + 90) + "deg)";
        edgeArrow.style.color = colCss;
        edgeDist.textContent = formatDist(view.dist);
        edgeEl.style.opacity = "1";
        tgtLabel.style.opacity = "0";
      } else {
        edgeEl.style.opacity = "0";
        tgtLabel.style.left = sx + "px";
        tgtLabel.style.top = sy + "px";
        tgtLabel.textContent = "◆ " + formatDist(view.dist);
        tgtLabel.style.color = "var(--us-mark-ink,#ffd23e)"; /* sheet 底上用 mark-ink 保對比 */
        tgtLabel.style.opacity = "1";
      }
    }

    if (chip) {
      chip.textContent = (quest ? "◆ " : "➤ ") + view.label;
      chip.style.borderColor = quest ? "var(--us-accent,rgba(255,210,62,.6))" : "var(--us-info,rgba(111,212,232,.55))";
      chip.style.opacity = "1";
    }
  }


  if (opts.THREE && opts.scene) buildVisuals();
  if (typeof document !== "undefined" && hostEl()) {
    buildChip();
    if (opts.THREE) buildOverlays();
  }
  return {
    controller: ctrl,
    state: ctrl.state,
    toggleQuest: () => ctrl.toggleQuest(),
    update: (dt) => { const v = ctrl.update(dt || 0.016); drawGuide(v, dt || 0.016); return v; },
    view: () => ctrl.update(0),
    hide: () => { if (group) group.visible = false;
      if (chip) chip.style.opacity = "0"; hideOverlays(); },
    group: () => group,
    dispose: () => {
      if (group && group.parent) group.parent.remove(group);
      for (const el of [chip, edgeEl, tgtLabel]) if (el) el.remove();
    },
  };
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;

  const api = createNavGuide({
    THREE: kernel.THREE,
    scene: kernel.scene,
    camera: () => kernel.camera,
    host: kernel.$("hud"),
    groundY: (x, z, refY) => {
      try {
        if (kernel.floorSupport) return kernel.floorSupport(x, z, refY);
        if (kernel.groundH) return kernel.groundH(x, z);
      } catch (_) { /* 地形未就緒時用玩家高度 */ }
      return refY || 0;
    },
    player: () => ({ x: kernel.player.pos.x, z: kernel.player.pos.z, y: kernel.player.y }),
    moveTarget: () => kernel.moveTarget || null,
    setMoveTarget: (mt) => { kernel.moveTarget = mt; },
    isFree: (x, z, r, y) => {
      try { return kernel.isFreeSpot ? kernel.isFreeSpot(x, z, r, y) : true; }
      catch (_) { return true; }
    },
    toast: (main, sub, ms) => { if (kernel.toast) kernel.toast(main, sub, ms); },
    manualInput: () => {
      const k = kernel.keys || {};
      return !!(k.KeyW || k.KeyA || k.KeyS || k.KeyD ||
        k.ArrowUp || k.ArrowDown || k.ArrowLeft || k.ArrowRight ||
        (kernel.joyVec && kernel.joyVec.m > 0.2));
    },
    questTarget: () => {
      try { return kernel.questTarget ? kernel.questTarget() : null; }
      catch (_) { return null; }
    },
    questText: () => {
      const t = kernel.$("questt"), d = kernel.$("questd");
      const s = [t && t.textContent, d && d.textContent].filter(Boolean).join(" — ");
      return s || null;
    },
  });
  kernel.navGuide = api;
  if (typeof window !== "undefined") window.__navGuide = api;

  /* 任務追蹤 UI 可點：切換任務引導 */
  const q = kernel.$("quest");
  if (q) {
    q.style.cursor = "pointer";
    q.style.pointerEvents = "auto"; /* .layer 是 pointer-events:none，不開點不到 */
    q.title = "點擊顯示任務目標引導（再點一次取消）";
    const small = q.querySelector("small");
    if (small && !/引導/.test(small.textContent)) small.textContent += " · 點我引導";
    q.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!kernel.started) return;
      api.toggleQuest();
    });
  }

  /* 自有 rAF 更新（不改 loop.js）：只讀 moveTarget／玩家位置畫引導 */
  let last = performance.now();
  const tick = () => {
    requestAnimationFrame(tick);
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    if (!kernel.player || !kernel.started) { api.hide(); return; }
    api.update(dt);
  };
  requestAnimationFrame(tick);
}
