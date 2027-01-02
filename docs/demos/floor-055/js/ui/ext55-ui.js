/**
 * 第 55 層 格朗札姆 — 延伸面板 UI + S07 雙語套用（2026-12-31）
 * 面板三頁：今日（每日事件/特價牌/巡邏商隊/每日上限）、
 * 生活技能（等級/烹飪/料理/使魔）、NPC（日程位置/親密度支線/送禮）。
 * 雙語：切換按鈕（頂欄＋面板內）即時翻譯 HUD/按鈕/面板標題，
 * 交易面板物品名以 MutationObserver 就地翻譯；存 localStorage sao055-lang。
 * NPC 台詞與長文情報維持中文（分期，README 註明）。
 */
import { t55, itemName55, ITEM_EN55, NPC_EN55, PLACE_ZH55, PLACE_EN55 } from "../systems/i18n55.js";
import { SKILLS55, questStage55 } from "../systems/ext55-logic.js";
import { goodsById } from "../systems/economy-config.js";

let kernel, panelEl, curTab = "today";
const lang = () => kernel.ext55.getLang();
const T = k => t55(lang(), k);
const en = () => lang() === "en";
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function btn(label, fn, cls, disabled) {
  const b = el("button", "extBtn" + (cls ? " " + cls : ""), label);
  b.type = "button"; b.disabled = !!disabled;
  b.addEventListener("click", e => { e.stopPropagation(); b.blur(); fn(); render(); });
  return b;
}
function card(title) {
  const c = el("div", "extCard");
  if (title) c.appendChild(el("h4", null, title));
  return c;
}

/* ── 雙語套用 ── */
const HELP = {
  zh: "<b>W A S D / 左鍵點擊</b> 移動　<b>長按左鍵 / 右鍵拖曳</b> 視角　<b>Shift</b> 衝刺　<b>空白</b> 二段跳 · 空中再按衝刺<br><b>J / 點敵人</b> 劍技三連　<b>E</b> 互動對話　<b>Q</b> 回復結晶　<b>N</b> 晝夜　<b>M</b> 探索地圖　<b>Tab</b> 狀態<br><b>C</b> 閃避（無敵幀）　<b>V</b> 按住格擋（剛按下=彈反）　東峽谷迷宮塔門：出征登記後挑戰守層 Boss",
  en: "<b>W A S D / Click</b> Move　<b>Hold / Right-drag</b> Camera　<b>Shift</b> Sprint　<b>Space</b> Double jump<br><b>J / Click enemy</b> Sword skill　<b>E</b> Interact　<b>Q</b> Healing crystal　<b>N</b> Day/Night　<b>M</b> Map　<b>Tab</b> Status<br><b>C</b> Dodge (i-frames)　<b>V</b> Hold to block (tap = parry)　East canyon maze gate: register, then face the floor boss",
};
function applyLang() {
  const l = lang(), $ = id => document.getElementById(id);
  document.documentElement.lang = en() ? "en" : "zh-Hant";
  if ($("btnLang")) $("btnLang").textContent = T("langBtn");
  if ($("btnExt")) $("btnExt").textContent = T("extBtn");
  if ($("btnNight")) $("btnNight").textContent = kernel.nightTarget ? T("dawn") : T("night");
  if ($("btnMap")) $("btnMap").textContent = T("info");
  if ($("btnSound")) $("btnSound").textContent = kernel.soundOn === false ? T("soundOff") : T("soundOn");
  const loc = document.querySelector("#loc .n"); if (loc) loc.textContent = T("locName");
  if ($("locSub") && /鋼鐵之城|Steel City/.test($("locSub").textContent)) $("locSub").textContent = T("locSub");
  const objT = document.querySelector("#objective .t"); if (objT) objT.textContent = T("quest");
  if ($("promptText") && /^(互動|Interact)$/.test($("promptText").textContent)) $("promptText").textContent = T("interact");
  if ($("help")) $("help").innerHTML = HELP[l];
  if ($("inv")) {
    $("inv").innerHTML =
      `<span>${T("healCrystal")} <b id="invHeal">3</b>　${T("useQ")}</span>` +
      `<span>${T("ingot")} <b id="invIngot">0</b></span>` +
      `<span>${T("col")} <b id="invCol">0</b></span>`;
    kernel.refreshHUD?.();
  }
  const hp = $("hpname");
  if (hp) hp.innerHTML = `${T("traveler")} <span class="lv">Lv.74　${T("oneHand")}</span>`;
  const rep = $("rep");
  if (rep) rep.innerHTML =
    `<span><i class="dot" style="background:#d63a2e"></i>${T("kob")} <b id="repK">0</b></span>` +
    `<span><i class="dot" style="background:#3d6fb8"></i>${T("dda")} <b id="repD">0</b></span>`;
  kernel.refreshHUD?.();
  const act = { btnJump: "jump", btnAtk: "skill", btnRun: "sprint", btnDodge: "dodge", btnBlock: "block", btnAct: "interact" };
  for (const [id, key] of Object.entries(act)) {
    const b = $(id); if (!b) continue;
    b.setAttribute("aria-label", T(key));
    for (const n of b.childNodes) if (n.nodeType === 3) n.textContent = T(key);
  }
  const heads = { panelGate: "gate", panelBoard: "board", panelInfo: "floorInfo" };
  for (const [id, key] of Object.entries(heads)) {
    const h = document.querySelector(`#${id} header b`);
    if (h) h.textContent = T(key);
  }
  if ($("startBtn") && /進入|Enter|建造中/.test($("startBtn").textContent))
    $("startBtn").textContent = T("start");
  kernel.ext55.setLang(l);
  translateTradePanel();
}
function setLang(l) {
  try { localStorage.setItem("sao055-lang", l); } catch (e) { /* 忽略 */ }
  kernel.ext55.setLang(l);
  applyLang();
  if (panelEl && panelEl.style.display === "block") render();
}
/* 交易面板物品名就地翻譯（en 時把已知中文物品名換成英文） */
let translating = false;
function translateTradePanel() {
  if (!en() || translating) return;
  const root = document.getElementById("trPanel");
  if (!root) return;
  translating = true;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  const PHRASES = { "賣出素材": "Sell Materials", "持有物品": "Inventory", "買入": "Buy",
    "親密度": "Affinity", "折扣": "discount", "含殺價成功": "incl. haggle",
    "雜貨": "Goods", "防具 · 身體": "Armor · Body", "防具 · 頭部": "Armor · Head",
    "防具 · 腳部": "Armor · Feet", "素材": "Material", "武器": "Weapon",
    "持有": "Owned", "裝備中": "Equipped", "賣回價": "Sell-back",
    "目前防具總減傷": "Armor reduction", "固定": "flat", "重量": "weight",
    "減傷上限": "cap", "今日可重複收入": "Repeatable income today",
    "柯爾": "Col", "使用": "Use", "已持有": "Owned", "柯爾不夠": "Not enough Col",
    "裝備": "Equip", "賣回": "Sell back", "賣出": "Sell", "全部": "All" };
  for (const n of nodes) {
    let s = n.textContent;
    for (const [zh, enName] of Object.entries(PHRASES))
      if (s.includes(zh)) s = s.split(zh).join(enName);
    for (const [zh, enName] of Object.entries(ITEM_EN55))
      if (s.includes(zh)) s = s.split(zh).join(enName);
    if (s !== n.textContent) n.textContent = s;
  }
  translating = false;
}

/* ── 面板渲染 ── */
function renderToday(body) {
  const s = kernel.ext55.state(), ev = s.event, sale = s.sale;
  const g = goodsById(sale.goodsId);
  const c1 = card(`${T("dailyEvent")} · ${en() ? ev.en : ev.zh}`);
  c1.appendChild(el("p", null, en() ? ev.descEn : ev.descZh));
  c1.appendChild(el("p", "extMeta",
    `${T("progress")} ${Math.min(s.eventProgress, ev.need)} / ${ev.need} · +${ev.rewardCol} ${T("col")}`));
  const row = el("div", "extRow");
  if (ev.counter === "deliver") row.appendChild(btn(T("deliver"), () => kernel.ext55.deliverMaterials(), "ghost"));
  row.appendChild(btn(s.eventClaimed ? T("claimed") : T("claim"),
    () => kernel.ext55.claimEvent(), "", s.eventClaimed || s.eventProgress < ev.need));
  c1.appendChild(row);
  c1.appendChild(el("p", "extMeta", T("capNote")));
  body.appendChild(c1);

  const c2 = card(`${T("saleSign")} · ${T("off20")}`);
  c2.appendChild(el("p", null,
    `${en() ? (NPC_EN55[sale.trader] || sale.trader) : sale.trader} · ${itemName55(g ? g.name : sale.goodsId, lang())}`));
  c2.appendChild(el("p", "extMeta", T("saleNote")));
  body.appendChild(c2);

  const c3 = card(T("caravan"));
  const stKey = s.caravan.state === "patrol" ? "caravanPatrol"
    : s.caravan.state === "parked" ? "caravanParked" : "caravanRest";
  c3.appendChild(el("p", null, T(stKey) +
    (s.caravan.x != null ? ` · (${s.caravan.x}, ${s.caravan.z})` : "")));
  if (s.daily) c3.appendChild(el("p", "extMeta",
    `${T("dailyCap")} ${s.daily.earned.toLocaleString("en-US")} / ${s.daily.cap.toLocaleString("en-US")} ${T("col")}`));
  body.appendChild(c3);
}
function renderLife(body) {
  const s = kernel.ext55.state();
  const c0 = card(en() ? "Life Skills" : "生活技能");
  for (const sk of SKILLS55) {
    const info = s.skills[sk.id];
    const row = el("div", "extRow");
    row.appendChild(el("span", null, `${en() ? sk.en : sk.zh} Lv.${info.level}`));
    const bar = el("div", "extBar");
    const fill = el("i");
    fill.style.width = (info.next ? Math.round(info.into / info.next * 100) : 100) + "%";
    bar.appendChild(fill); row.appendChild(bar);
    row.appendChild(el("span", "extMeta", info.next ? `${info.into}/${info.next} XP` : "MAX"));
    c0.appendChild(row);
  }
  body.appendChild(c0);

  const c1 = card(T("cooking"));
  const stockLine = (label, bag) => {
    const parts = Object.entries(bag).map(([n, c]) => `${itemName55(n, lang())}×${c}`);
    return `${label}: ${parts.length ? parts.join("、") : T("empty")}`;
  };
  c1.appendChild(el("p", "extMeta", stockLine(T("fishStock"), s.fishStock)));
  c1.appendChild(el("p", "extMeta", stockLine(T("dishes"), s.dishes)));
  for (const r of kernel.ext55.recipes) {
    const row = el("div", "extRow");
    row.appendChild(el("span", null,
      `${en() ? r.en : r.zh}（${r.inputs.map(i => `${itemName55(i.name, lang())}×${i.n}`).join(" + ")}）`));
    row.appendChild(el("span", "extMeta", `HP +${r.heal.toLocaleString("en-US")}`));
    row.appendChild(btn(T("cook"), () => kernel.ext55.cook(r.id), "ghost"));
    if ((s.dishes[r.zh] || 0) > 0)
      row.appendChild(btn(`${T("eat")} ×${s.dishes[r.zh]}`, () => kernel.ext55.eatDish(r.zh)));
    c1.appendChild(row);
  }
  body.appendChild(c1);

  const c2 = card(`${T("familiar")} · ${en() ? "Xiaogang the Ferret" : "雪貂小鋼"}`);
  c2.appendChild(el("p", "extMeta", en()
    ? "Follows you, slowly heals you; bond level raises healing and gathering luck."
    : "跟隨並緩慢回復 HP；羈絆等級提高回復量，採集也有加成機率。"));
  const row = el("div", "extRow");
  row.appendChild(btn(s.familiar.summoned ? T("dismiss") : T("summon"),
    () => kernel.ext55.toggleFamiliar(), "ghost"));
  row.appendChild(btn(T("feed"), () => kernel.ext55.feedFamiliar()));
  c2.appendChild(row);
  body.appendChild(c2);
}
function renderNpc(body) {
  const s = kernel.ext55.state();
  const c0 = card(en() ? "NPC Schedule (now)" : "NPC 日程（目前位置）");
  const managed = (kernel.npcs || []).filter(n => kernel.xSchedule?.managed.has(n.def.id));
  for (const n of managed) {
    const st = kernel.xSchedule.stateOf(n.def.id);
    const place = st?.place;
    const row = el("div", "extRow");
    row.appendChild(el("span", null, en() ? (NPC_EN55[n.def.name] || n.def.name) : n.def.name));
    row.appendChild(el("span", "extMeta",
      `${T("scheduleNow")}: ${place ? (en() ? (PLACE_EN55[place] || place) : (PLACE_ZH55[place] || place)) : "—"}` +
      (st && !st.arrived ? (en() ? " (walking)" : "（移動中）") : "")));
    c0.appendChild(row);
  }
  body.appendChild(c0);

  for (const q of kernel.ext55.quests) {
    const aff = kernel.tradeAffinityOf ? kernel.tradeAffinityOf(q.npc) : 0;
    const qs = questStage55(q.npc, aff, s.questStage[q.npc] || 0);
    const c = card(`${en() ? q.npcEn : q.npc} · ${T("affinity")} ${aff}`);
    if (!qs || qs.done) {
      c.appendChild(el("p", "extMeta", T("questDone")));
    } else {
      const st = qs.stage;
      c.appendChild(el("p", null, `${en() ? st.en : st.zh}（${qs.idx + 1}/${qs.total}）`));
      c.appendChild(el("p", "extMeta", en() ? st.descEn : st.descZh));
      c.appendChild(el("p", "extMeta",
        `${itemName55(st.give.name, lang())} ×${st.give.n} → +${st.rewardCol} ${T("col")}` +
        (st.rewardMat ? ` · ${itemName55(st.rewardMat, lang())}×1` : "") +
        (qs.unlocked ? "" : ` · ${T("questLocked")}（${T("affinity")} ${st.needAff}）`)));
      const row = el("div", "extRow");
      row.appendChild(btn(T("gift"), () => kernel.ext55.giftHerb(q.npc), "ghost"));
      row.appendChild(btn(T("questGive"), () => kernel.ext55.completeQuest(q.npc), "", !qs.unlocked));
      c.appendChild(row);
    }
    body.appendChild(c);
  }
}
function render() {
  if (!panelEl) return;
  panelEl.innerHTML = "";
  const head = el("header");
  head.appendChild(el("b", null, T("extBtn")));
  const tabs = el("div", "extTabs");
  for (const [id, key] of [["today", "tabToday"], ["life", "tabLife"], ["npc", "tabNpc"]]) {
    const b = el("button", "extTab" + (curTab === id ? " on" : ""), T(key));
    b.type = "button";
    b.addEventListener("click", () => { curTab = id; render(); });
    tabs.appendChild(b);
  }
  const lb = el("button", "extTab", T("langBtn"));
  lb.type = "button";
  lb.addEventListener("click", () => setLang(en() ? "zh" : "en"));
  tabs.appendChild(lb);
  head.appendChild(tabs);
  const x = el("button", "extClose", "✕");
  x.type = "button"; x.setAttribute("aria-label", T("close"));
  x.addEventListener("click", close);
  head.appendChild(x);
  panelEl.appendChild(head);
  const body = el("div", "extBody");
  if (curTab === "today") renderToday(body);
  else if (curTab === "life") renderLife(body);
  else renderNpc(body);
  panelEl.appendChild(body);
}
function open(tab) {
  if (tab) curTab = tab;
  panelEl.style.display = "block";
  kernel.panelOpen = "ext55";
  kernel.syncModalUI?.();
  kernel.sfx?.("chime");
  render();
  return true;
}
function close() {
  panelEl.style.display = "none";
  if (kernel.panelOpen === "ext55") kernel.panelOpen = null;
  kernel.syncModalUI?.();
}

export function register(context) { kernel = context; }
export async function init(context) {
  kernel = context;
  panelEl = el("div"); panelEl.id = "extPanel"; panelEl.style.display = "none";
  document.body.appendChild(panelEl);
  kernel.ext55UI = { open, close, setLang, applyLang,
    panelOpen: () => panelEl.style.display === "block" };
  const top = document.getElementById("topbtns");
  if (top) {
    const bExt = el("button", "tbtn", T("extBtn")); bExt.id = "btnExt"; bExt.type = "button";
    bExt.addEventListener("click", () => { kernel.initAudio?.(); open("today"); });
    const bLang = el("button", "tbtn", T("langBtn")); bLang.id = "btnLang"; bLang.type = "button";
    bLang.addEventListener("click", () => setLang(en() ? "zh" : "en"));
    top.appendChild(bExt); top.appendChild(bLang);
  }
  document.addEventListener("keydown", e => {
    if (e.code === "Escape" && panelEl.style.display === "block") close();
  });
  const tr = document.getElementById("trPanel");
  if (tr && typeof MutationObserver !== "undefined")
    new MutationObserver(() => translateTradePanel())
      .observe(tr, { childList: true, subtree: true, characterData: true });
  applyLang();
}
