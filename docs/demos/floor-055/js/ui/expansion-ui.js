/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 世界擴充 UI（2026-12-15）
 * 職責：Buff 列、收集進度、時機條小遊戲覆蓋層、軍需庫/食堂面板、
 *       探索地圖（Canvas 標記＋進度＋魚種圖鑑）。狀態由 systems/expansion.js
 *       持有，本檔只負責 DOM 建置與渲染，透過 kernel.xUI 暴露。
 * 依賴：$ / openPanel / closePanels（dialogue.js）
 */

let kernel;
let els = {};
let timingCb = null;
let timingReleaseCb = null;

function el(html) {
  const d = document.createElement("div");
  d.innerHTML = html;
  return d.firstElementChild;
}

function buildDOM() {
  els.buffs = el(`<div id="xBuffs"></div>`);
  els.progress = el(`<div id="xProgress"></div>`);
  els.timing = el(`<div id="xTiming"><div class="t"></div><div class="sub"></div>
    <div id="xTrack"><div id="xTimeFill"></div><div id="xMarker"></div></div>
    <div id="xMeter"><div id="xMeterFill"></div></div>
    <div class="pips"></div><div class="hint">E / 空白鍵 / 點擊　—　指針到中央綠區時敲下（Esc 取消）</div></div>`);
  els.timing.addEventListener("pointerdown", e => { e.preventDefault(); if (timingCb) timingCb(); });
  ["pointerup", "pointercancel", "pointerleave"].forEach(ev =>
    els.timing.addEventListener(ev, () => { if (timingReleaseCb) timingReleaseCb(); }));
  els.nav = el(`<div id="xNav"></div>`);
  document.body.append(els.buffs, els.progress, els.timing, els.nav);

  els.panelSupply = el(`<div class="panel" id="panelSupply">
    <header><b>軍需庫</b><span>QUARTERMASTER · GRANZAM</span>
    <button class="x" data-xclose aria-label="關閉">✕</button></header>
    <div class="body" id="xSupplyBody"></div></div>`);
  els.panelDiner = el(`<div class="panel" id="panelDiner">
    <header><b>鐵砧食堂</b><span>ANVIL DINER</span>
    <button class="x" data-xclose aria-label="關閉">✕</button></header>
    <div class="body" id="xDinerBody"></div></div>`);
  els.panelMap = el(`<div class="panel" id="panelMap" style="width:min(680px,95vw)">
    <header><b>探索地圖</b><span>FLOOR 55 · EXPLORATION</span>
    <button class="x" data-xclose aria-label="關閉">✕</button></header>
    <div class="body" id="xMapBody"></div></div>`);
  document.body.append(els.panelSupply, els.panelDiner, els.panelMap);
  document.querySelectorAll("[data-xclose]").forEach(b =>
    b.addEventListener("click", () => kernel.closePanels()));

  const btn = el(`<button class="tbtn" id="btnXMap">探索地圖</button>`);
  document.getElementById("topbtns").appendChild(btn);
  els.btnMap = btn;
}

/* ---------- HUD ---------- */
function setBuffs(active) {
  els.buffs.innerHTML = active.map(b =>
    `<span>${b.label}　${Math.floor(b.left / 60)}:${String(b.left % 60).padStart(2, "0")}</span>`).join("");
}
function setProgress(p) {
  els.progress.innerHTML =
    `<span class="mbadge">M</span>探索 <b>${p.all.got}/${p.all.total}</b>（${p.all.pct}%）　水晶 ${p.crystal.got}/${p.crystal.total}` +
    `　軍徽 ${p.badge.got}/${p.badge.total}　寶箱 ${p.chest.got}/${p.chest.total}　觀景 ${p.view.got}/${p.view.total}`;
}

function setNav(text) {
  if (!els.nav) return;
  els.nav.style.display = text ? "block" : "none";
  if (text) els.nav.textContent = text;
}

/* ---------- 時機條（主題化：forge 溫度條 / fishing 張力條） ---------- */
function showTiming(title, sub, cb, theme, releaseCb) {
  timingCb = cb;
  timingReleaseCb = releaseCb || null;
  els.timing.dataset.theme = theme || "";
  els.timing.querySelector(".t").textContent = title;
  els.timing.querySelector(".sub").textContent = sub || "";
  els.timing.querySelector(".pips").textContent = "";
  const meter = els.timing.querySelector("#xMeter");
  meter.style.display = "none";
  els.timing.querySelector("#xMeterFill").style.width = "0";
  els.timing.style.display = "block";
}
function setMeter(frac, danger) {
  const meter = els.timing.querySelector("#xMeter");
  const fill = els.timing.querySelector("#xMeterFill");
  meter.style.display = "block";
  fill.style.width = (Math.min(1, Math.max(0, frac)) * 100).toFixed(1) + "%";
  fill.className = danger ? "danger" : "";
  fill.id = "xMeterFill";
}
function updateTiming(pos, sub, pips) {
  const frac = Math.min(1, Math.max(0, pos));
  if (els.timing.dataset.theme === "time") {
    /* 剩餘時間條：單一漸變填充由滿到空（pos=剩餘比例），不用時機判定綠區 */
    els.timing.querySelector("#xTimeFill").style.width = (frac * 100).toFixed(1) + "%";
    els.timing.querySelector("#xTimeFill").classList.toggle("low", frac < 0.25);
  } else {
    els.timing.querySelector("#xMarker").style.left = (frac * 100).toFixed(1) + "%";
  }
  if (sub !== undefined) els.timing.querySelector(".sub").textContent = sub;
  if (pips !== undefined) els.timing.querySelector(".pips").textContent = pips;
}
function hideTiming() { els.timing.style.display = "none"; timingCb = null; timingReleaseCb = null; }

/* ---------- 軍需庫 / 食堂面板 ---------- */
function rowBtn(title, desc, tag, disabled, fn) {
  const b = el(`<button class="xrow" ${disabled ? "disabled" : ""}>
    <span><b>${title}</b><small>${desc}</small></span>
    ${tag ? `<span class="tag">${tag}</span>` : ""}</button>`);
  if (!disabled && fn) b.addEventListener("click", fn);
  return b;
}

function openSupply(view, cb) {
  const body = document.getElementById("xSupplyBody");
  body.innerHTML = `<p style="color:#5d7484;font-size:12px">奧黛特的帳本：領用要登記，同一天不可重複領。
    目前持有：回復結晶 <b>${view.heal}</b>　水晶錠 <b>${view.ingot}</b>　柯爾 <b>${view.col.toLocaleString("en-US")}</b></p>`;
  body.append(
    rowBtn("領取今日補給", "特級回復結晶（綁定）×2 ＋ 乾糧折現 1,500 柯爾（每日一次，綁定不可賣）",
      view.canClaim ? "可領取" : "已領取", !view.canClaim, cb.claim),
    rowBtn("整理裝備", view.gearDesc, view.forgeLabel || "", false, cb.gear),
    rowBtn("修理武器", "花 2,000 柯爾過火研磨，攻擊 +6%（150 秒）", "2,000 柯爾", view.col < 2000, cb.repair),
    rowBtn("查看探索地圖與魚種圖鑑", "收集進度、寶箱與觀景點標記", "M", false, cb.map),
  );
  kernel.openPanel("panelSupply");
}

function openDiner(view, cb) {
  const body = document.getElementById("xDinerBody");
  body.innerHTML = `<p style="color:#5d7484;font-size:12px">攻略組的早餐在這裡吃。餐點 Buff 限時生效，
    與鍛造強化可疊加。持有柯爾 <b>${view.col.toLocaleString("en-US")}</b>${view.cdLeft > 0 ? `　·　剛吃飽，${view.cdLeft} 秒後可再點` : ""}</p>`;
  view.meals.forEach(m => {
    body.append(rowBtn(m.name, m.desc, `${m.col.toLocaleString("en-US")} 柯爾`,
      view.col < m.col || view.cdLeft > 0, () => cb.eat(m)));
  });
  kernel.openPanel("panelDiner");
}

/* ---------- 探索地圖 ---------- */
function drawMap(canvas, data) {
  const W = 640, H = 420;
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext("2d");
  const X = x => (x + 108) / 216 * W, Z = z => (z + 64) / 128 * H;
  // zones
  g.fillStyle = "#22384a"; g.fillRect(0, 0, X(-52), H);                    // snowfield
  g.fillStyle = "#4a3d2c"; g.fillRect(X(52), 0, W - X(52), H);            // canyon
  g.fillStyle = "#2e4638"; g.fillRect(X(-52), 0, X(52) - X(-52), H);      // city grass
  g.fillStyle = "#46545e"; g.fillRect(X(-48), Z(-36), X(48) - X(-48), Z(36) - Z(-36));
  /* 主要道路：東西大道（z=4）、南北軸（x=0）、南街（z=20）、西/東大道 */
  g.strokeStyle = "#9aa8a0"; g.lineCap = "round";
  const road = (x1, z1, x2, z2, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(X(x1), Z(z1)); g.lineTo(X(x2), Z(z2)); g.stroke(); };
  road(-104, 4, 104, 4, 7); road(0, -34, 0, 34, 6); road(-44, 20, 44, 20, 5);
  road(-31, 20, -31, -16, 4); road(31, 20, 31, -16, 4); road(-26, 20, -26, -8, 3.5);
  road(-48, 4, -68, 22, 4); road(48, 4, 92, 2, 4);           // 出城往冰湖/峽谷
  /* 城牆輪廓：雙線牆體 + 東西門缺口 + 塔樓圓點 */
  g.strokeStyle = "#d8e6f0"; g.lineWidth = 3;
  const wall = (x1, z1, x2, z2) => { g.beginPath(); g.moveTo(X(x1), Z(z1)); g.lineTo(X(x2), Z(z2)); g.stroke(); };
  wall(-48, -36, 48, -36); wall(-48, 36, 48, 36);
  wall(-48, -36, -48, -1); wall(-48, 9, -48, 36);           // 西門缺口 z -1..9
  wall(48, -36, 48, -1); wall(48, 9, 48, 36);               // 東門缺口
  g.strokeStyle = "rgba(216,230,240,.45)"; g.lineWidth = 1.2;
  g.strokeRect(X(-46.4), Z(-34.4), X(46.4) - X(-46.4), Z(34.4) - Z(-34.4));
  [[-48,-36],[48,-36],[-48,36],[48,36],[0,-36],[-24,36],[24,36],[-48,-1],[-48,9],[48,-1],[48,9]]
    .forEach(t => { g.fillStyle = "#e8f2f8"; g.beginPath(); g.arc(X(t[0]), Z(t[1]), 4, 0, 7); g.fill();
      g.strokeStyle = "#22303a"; g.lineWidth = 1.2; g.stroke(); });
  g.fillStyle = "#ffd24d"; g.font = "700 10px sans-serif";
  g.fillText("西門", X(-50), Z(13)); g.fillText("東門", X(45), Z(13));
  /* 可進入建築圖示：footprint + 屋頂三角 + 門點（點擊標記導航） */
  (data.buildings || []).forEach(b => {
    const hw = (b.hw || b.w || 6) / 2, hd = (b.hd || b.d || 6) / 2;
    g.save(); g.translate(X(b.x), Z(b.z)); g.rotate(-(b.ry || 0));
    const pw = hw * 2 / 216 * W, ph = hd * 2 / 128 * H;
    g.fillStyle = "rgba(232,220,196,.92)"; g.fillRect(-pw / 2, -ph / 2, pw, ph);
    g.strokeStyle = "#5a4632"; g.lineWidth = 1.4; g.strokeRect(-pw / 2, -ph / 2, pw, ph);
    g.fillStyle = "#8a4a3a"; g.beginPath();
    g.moveTo(-pw / 2, -ph / 2); g.lineTo(0, -ph / 2 - 4); g.lineTo(pw / 2, -ph / 2); g.closePath(); g.fill();
    g.fillStyle = "#22303a"; g.beginPath(); g.arc(0, ph / 2 - 1.5, 1.8, 0, 7); g.fill();
    g.restore();
  });
  g.fillStyle = "#8fc0dc";                                                 // pond + lake
  g.beginPath(); g.arc(X(-26), Z(-13), 5.2 / 216 * W, 0, 7); g.fill();
  g.beginPath(); g.ellipse(X(-68), Z(27), 15 / 216 * W, 9 / 128 * H, 0, 0, 7); g.fill();
  g.fillStyle = "#d8e6f0"; g.font = "700 13px sans-serif";
  g.fillText("西山雪原", X(-100), Z(-52)); g.fillText("格朗札姆", X(-8), Z(-40));
  g.fillText("乾旱峽谷", X(74), Z(-52)); g.fillText("白龍巢穴", X(-100), Z(-24));
  g.fillText("凍結之湖", X(-76), Z(40)); g.fillText("釣魚池", X(-31), Z(-21));
  g.fillText("瞭望塔", X(-47), Z(20)); g.fillText("軍需庫", X(29), Z(31));
  g.fillText("食堂", X(-10), Z(35)); g.fillText("訓練場", X(24), Z(-24));
  const marker = (x, z, draw) => { g.save(); g.translate(X(x), Z(z)); draw(); g.restore(); };
  // collectibles (only after vista reveal, or collected)
  data.dots.forEach(d => marker(d.x, d.z, () => {
    g.fillStyle = d.got ? "rgba(140,160,175,.5)" : d.color;
    g.beginPath(); g.arc(0, 0, d.got ? 2.5 : 3.6, 0, 7); g.fill();
  }));
  data.views.forEach(v => marker(v.x, v.z, () => {
    g.fillStyle = v.got ? "#8fe87a" : "#ffd24d";
    g.rotate(Math.PI / 4); g.fillRect(-4.5, -4.5, 9, 9);
    g.strokeStyle = "#22303a"; g.lineWidth = 1.4; g.strokeRect(-4.5, -4.5, 9, 9);
  }));
  data.chests.forEach(c => marker(c.x, c.z, () => {
    g.fillStyle = c.got ? "rgba(140,160,175,.6)" : "#ffb84d";
    g.fillRect(-5, -3.5, 10, 7); g.strokeStyle = "#22303a"; g.lineWidth = 1.4; g.strokeRect(-5, -3.5, 10, 7);
    g.fillStyle = "#22303a"; g.fillRect(-1, -3.5, 2, 7);
  }));
  if (data.nav) marker(data.nav.x, data.nav.z, () => {
    g.strokeStyle = "#ffd24d"; g.lineWidth = 2.2;
    g.beginPath(); g.arc(0, 0, 9, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(0, -13); g.lineTo(0, -5); g.moveTo(0, 5); g.lineTo(0, 13);
    g.moveTo(-13, 0); g.lineTo(-5, 0); g.moveTo(5, 0); g.lineTo(13, 0); g.stroke();
  });
  // player arrow
  marker(data.player.x, data.player.z, () => {
    g.rotate(-data.player.yaw + Math.PI);
    g.fillStyle = "#fff"; g.strokeStyle = "#22303a"; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(0, -8); g.lineTo(5.5, 6); g.lineTo(0, 3); g.lineTo(-5.5, 6); g.closePath();
    g.fill(); g.stroke();
  });
  g.fillStyle = "#d8e6f0"; g.font = "11px sans-serif";
  g.fillText("⌂ 可進入建築（點擊導航）　◆ 觀景點　■ 寶箱　● 收集品　▲ 你", 12, H - 10);
}

function openMap(data) {
  const body = document.getElementById("xMapBody");
  body.innerHTML = "";
  const canvas = el(`<canvas id="xMapCanvas"></canvas>`);
  body.appendChild(canvas);
  drawMap(canvas, data);
  body.insertAdjacentHTML("beforeend",
    `<p style="color:#5d7484;font-size:12px;margin:7px 0 0">點擊建築 / 觀景點 / 寶箱圖示，標記導航目標（畫面上方顯示方向與距離）。</p>`);
  if (data.onNavigate) canvas.addEventListener("click", e => {
    const r = canvas.getBoundingClientRect();
    const wx = (e.clientX - r.left) / r.width * 216 - 108;
    const wz = (e.clientY - r.top) / r.height * 128 - 64;
    const cands = [
      ...(data.buildings || []).map(b => ({ x: b.x, z: b.z, name: b.name, r: Math.max(b.hw || b.w || 6, b.hd || b.d || 6) / 2 + 2 })),
      ...data.views.map(v => ({ x: v.x, z: v.z, name: "觀景點 · " + v.name, r: 5 })),
      ...data.chests.filter(c => !c.got).map(c => ({ x: c.x, z: c.z, name: c.name, r: 5 })),
    ];
    let best = null, bd = Infinity;
    for (const c of cands) {
      const d = Math.hypot(c.x - wx, c.z - wz);
      if (d < c.r && d < bd) { bd = d; best = c; }
    }
    if (best) data.onNavigate(best);
  });
  const p = data.progress;
  const bar = (label, v) => `<div class="xprog">${label}　<b>${v.got} / ${v.total}</b>
    <div class="bar"><div class="fill" style="width:${v.total ? v.got / v.total * 100 : 0}%"></div></div></div>`;
  body.insertAdjacentHTML("beforeend",
    bar("水晶碎片", p.crystal) + bar("血盟軍徽", p.badge) + bar("冰晶", p.ice) +
    bar("隱藏寶箱", p.chest) + bar("觀景點", p.view) +
    `<h4>魚種圖鑑（釣魚池）</h4><div class="xfish">` +
    data.fish.map(f => f.count > 0
      ? `<div><span class="cnt">×${f.count}</span><b>${f.name}</b><small>${f.desc}（賣價 ${f.col.toLocaleString("en-US")} 柯爾）</small></div>`
      : `<div class="unknown"><b>？？？</b><small>尚未釣到。${f.rarity >= 2 ? "稀有魚需要收竿夠準。" : "在釣魚池試試手氣。"}</small></div>`
    ).join("") + `</div>`);
  kernel.openPanel("panelMap");
}

export function register(context) {
  kernel = context;
  kernel.xUI = { setBuffs, setProgress, setNav, showTiming, updateTiming, setMeter, hideTiming, openSupply, openDiner, openMap };
}

export async function init(context) {
  kernel = context;
  buildDOM();
  kernel.xUI.btnMap = els.btnMap;
  // closePanels 只認得原三個面板，擴充面板一併關閉
  const origClose = kernel.closePanels;
  kernel.closePanels = function () {
    origClose();
    ["panelSupply", "panelDiner", "panelMap"].forEach(id => {
      const n = document.getElementById(id); if (n) n.style.display = "none";
    });
  };
}
