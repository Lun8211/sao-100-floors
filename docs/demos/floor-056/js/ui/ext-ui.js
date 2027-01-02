/**
 * 第 56 層 帕尼村 — 延伸面板 UI（2026-12-31）
 * 職責：今日（每日事件/特價牌/巡邏商隊）/ 生活技能（採集/釣魚/烹飪/使魔）/
 *       親密度支線 / NPC 日程 四分頁面板；S07 語言切換鈕（工具列）與
 *       HUD 工具列/樓層標題雙語套用。邏輯在 systems/ext-life.js。
 * 依賴（kernel）：expState, npcs, toast, extState, dailyInfo56, claimDaily56,
 *   cook56, useDish56, adoptFamiliar56, feedFamiliar56, turnInQuest56,
 *   nearCook56, tradeAffinityOf, lang56, setLang56, itemName56, npcName56
 * 匯出（kernel）：extUI {open, close, refresh, panelOpen}, openExt56
 */
import {
  t56, bi56, itemName56, npcName56, levelFromXp56, xpForNext56,
  RECIPES56, QUESTS56, questKey56, SCHEDULE56, MODE_LABEL56, SALE_LIMIT,
} from "../systems/ext-data.js";

let kernel;
let panelEl = null, langBtn = null, curTab = "daily";

function el(tag, cls, text){
  const e = document.createElement(tag);
  if(cls) e.className = cls;
  if(text != null) e.textContent = text;
  return e;
}
function btn(label, fn, cls){
  const b = el("button", "exBtn" + (cls ? " " + cls : ""), label);
  b.type = "button";
  b.addEventListener("click", ev => {
    ev.stopPropagation(); b.blur();
    if(kernel.SFX) kernel.SFX.ui();
    fn();
  });
  return b;
}
const lang = () => kernel.lang56 ? kernel.lang56() : "zh";
const T = key => t56(key, lang());
const BI = (zh, en) => bi56(zh, en, lang());

function panelOpen(){ return panelEl && panelEl.style.display === "block"; }
function close(){
  if(panelEl){ panelEl.style.display = "none"; panelEl.innerHTML = ""; }
  kernel.uiPanelOpen = false;
}
function open(tab){
  if(tab) curTab = tab;
  render();
  panelEl.style.display = "block";
  kernel.uiPanelOpen = true;
}
function refresh(){ if(panelOpen()) render(); applyHudLang(); }

function row(title, body, action){
  const r = el("div", "exRow");
  const info = el("div", "exRowInfo");
  info.appendChild(el("b", null, title));
  if(body) info.appendChild(el("span", null, body));
  r.appendChild(info);
  if(action) r.appendChild(action);
  return r;
}

function renderDaily(box){
  const s = kernel.expState, d = kernel.dailyInfo56(), ev = d.event;
  const prog = s.daily.progress || 0;
  box.appendChild(el("h3", "exH", T("dailyEvent") + " · " + BI(ev.zh, ev.en)));
  box.appendChild(el("p", "exP", BI(ev.dzh, ev.den)));
  const claimBtn = btn(s.daily.claimed ? T("claimed")
      : T("claim") + " · " + ev.reward + " " + T("coins"),
    () => { kernel.claimDaily56(); render(); }, "exMain");
  claimBtn.disabled = s.daily.claimed || prog < ev.target;
  box.appendChild(row(T("progress") + " " + Math.min(prog, ev.target) + "/" + ev.target +
      " · " + T("reward") + " " + ev.reward + " " + T("coins"),
    T("capNote") + " " + d.cap + " " + T("coins") + "（" +
      BI("已領", "earned") + " " + (s.daily.earned || 0) + "）", claimBtn));
  box.appendChild(el("h3", "exH", T("saleSign")));
  box.appendChild(row(
    itemName56(d.sale.goodsName, lang()) + " -20%",
    npcName56(d.sale.npc, lang()) + " · " + T("limitLeft") + " " +
      Math.max(0, SALE_LIMIT - (s.daily.saleBought || 0)) + "/" + SALE_LIMIT +
      " · " + BI("市集邊木牌可直達商店", "The market sign opens the shop"),
    btn(BI("去商店", "Open shop"), () => {
      close();
      if(kernel.openTradeByName) kernel.openTradeByName(d.sale.npc);
    })));
  box.appendChild(el("h3", "exH", T("caravan")));
  const cs = kernel.extState().caravan;
  box.appendChild(row(
    s.daily.caravanClaimed ? T("claimed")
      : BI("補給 ", "Supplies ") + d.caravanReward + " " + T("coins"),
    T("caravanHint") + (cs ? " · " + BI("目前位置", "Now at") +
      " (" + cs.x + ", " + cs.z + ")" + (cs.moving ? BI(" 移動中", " moving") : BI(" 停靠中", " stopped")) : ""),
    null));
}

function skillBar(skill){
  const s = kernel.expState;
  const xp = s.life.xp[skill] || 0;
  const lv = levelFromXp56(xp);
  const next = xpForNext56(lv);
  const wrap = el("div", "exSkill");
  wrap.appendChild(el("span", "exSkillName", T(skill)));
  wrap.appendChild(el("span", "exSkillLv", T("level") + lv));
  const bar = el("div", "exBar"), fill = el("i");
  const prev = 30 * (lv - 1) * (lv - 1);
  fill.style.width = next == null ? "100%"
    : Math.min(100, Math.max(3, (xp - prev) / (next - prev) * 100)) + "%";
  bar.appendChild(fill);
  wrap.appendChild(bar);
  wrap.appendChild(el("span", "exSkillXp",
    next == null ? "MAX" : xp + "/" + next + " XP"));
  return wrap;
}

function renderLife(box){
  const s = kernel.expState;
  for(const skill of ["gather", "fishing", "cooking", "familiar"])
    box.appendChild(skillBar(skill));
  box.appendChild(el("p", "exP", T("gatherHint")));
  box.appendChild(el("p", "exP", T("fishHint")));
  box.appendChild(el("h3", "exH", T("cooking") +
    (kernel.nearCook56() ? "" : " · " + T("nearFire"))));
  for(const r of RECIPES56){
    const needTxt = Object.entries(r.need).map(([name, n]) =>
      itemName56(name, lang()) + " ×" + n + "（" +
      ((s.materials[name] || 0) + (s.inventory[name] || 0)) + "）").join(" + ");
    const cookBtn = btn(T("cook"), () => { kernel.cook56(r.id); render(); }, "exMain");
    cookBtn.disabled = !kernel.nearCook56() ||
      Object.entries(r.need).some(([name, n]) =>
        (s.materials[name] || 0) + (s.inventory[name] || 0) < n);
    box.appendChild(row(itemName56(r.dish, lang()),
      needTxt + " → " + BI(r.dzh, r.den), cookBtn));
    const have = s.inventory[r.dish] || 0;
    if(have > 0)
      box.appendChild(row("　" + BI("持有", "Owned") + " ×" + have, null,
        btn(T("use"), () => { kernel.useDish56(r.dish); render(); })));
  }
  box.appendChild(el("h3", "exH", T("familiar")));
  if(!s.life.familiar.adopted){
    box.appendChild(row(T("adopt"), T("adoptHint"),
      btn(T("adopt"), () => { kernel.adoptFamiliar56(); render(); }, "exMain")));
  }else{
    const lv = levelFromXp56(s.life.xp.familiar || 0);
    box.appendChild(row(BI("霧霧", "Mumu") + " · " + T("bond") + " " + T("level") + lv,
      BI("採集額外收穫機率 ", "Bonus gather chance ") +
        Math.round(kernel.familiarBonusChance56() * 100) + "% · " +
        BI("耐力緩慢回復", "slow stamina regen"),
      btn(T("feed"), () => { kernel.feedFamiliar56(); render(); }, "exMain")));
  }
}

function renderQuests(box){
  const s = kernel.expState;
  for(const q of QUESTS56){
    const done = !!s.quests[questKey56(q)];
    const aff = kernel.tradeAffinityOf ? kernel.tradeAffinityOf(q.npc) : 0;
    const needTxt = Object.entries(q.need).map(([name, n]) =>
      itemName56(name, lang()) + " ×" + n + "（" +
      ((s.materials[name] || 0) + (s.inventory[name] || 0)) + "）").join(" + ");
    const turnBtn = btn(done ? T("done")
        : aff < q.aff ? T("locked")
        : T("turnIn") + " · +" + q.reward + " " + T("coins"),
      () => { kernel.turnInQuest56(q.npc, q.stage); render(); }, "exMain");
    turnBtn.disabled = done || aff < q.aff ||
      Object.entries(q.need).some(([name, n]) =>
        (s.materials[name] || 0) + (s.inventory[name] || 0) < n);
    box.appendChild(row(
      npcName56(q.npc, lang()) + " · " + BI(q.zh, q.en),
      T("questAff") + " " + aff + "/" + q.aff + " · " + T("questNeed") + " " + needTxt,
      turnBtn));
  }
}

function renderSched(box){
  const night = (kernel.night || 0) > .55;
  const hour = kernel.skyHour;
  box.appendChild(el("p", "exP",
    (hour != null ? BI("村裡時間 ", "Village time ") +
      String(Math.floor(hour)).padStart(2, "0") + ":" +
      String(Math.floor((hour % 1) * 60)).padStart(2, "0") + " · " : "") +
    (night ? BI("夜間作息", "Night schedule") : BI("白天作息", "Day schedule"))));
  const seen = new Set();
  for(const n of kernel.npcs || []){
    if(seen.has(n.name)) continue;
    seen.add(n.name);
    const plan = SCHEDULE56[n.name];
    if(!plan) continue;
    const mode = n.sched && MODE_LABEL56[n.sched.mode]
      ? BI(MODE_LABEL56[n.sched.mode][0], MODE_LABEL56[n.sched.mode][1]) : "";
    box.appendChild(row(npcName56(n.name, lang()),
      T("nowAt") + "：" + mode + " · " + T("dayPlan") + "：" + BI(plan.day[0], plan.day[1]) +
      " · " + T("nightPlan") + "：" + BI(plan.night[0], plan.night[1]), null));
  }
}

function render(){
  if(!panelEl) return;
  panelEl.innerHTML = "";
  const head = el("div", "exHead");
  head.appendChild(el("h2", null, T("extTitle")));
  const coins = el("div", "exCoins",
    T("coins") + " " + (kernel.expState.coins || 0));
  head.appendChild(coins);
  head.appendChild(btn("×", close, "exClose"));
  panelEl.appendChild(head);
  const tabs = el("div", "exTabs");
  for(const [id, key] of [["daily", "tabDaily"], ["life", "tabLife"],
                           ["quest", "tabQuest"], ["sched", "tabSched"]]){
    const b = btn(T(key), () => { curTab = id; render(); },
      "exTab" + (curTab === id ? " on" : ""));
    tabs.appendChild(b);
  }
  panelEl.appendChild(tabs);
  const box = el("div", "exBody");
  panelEl.appendChild(box);
  if(curTab === "daily") renderDaily(box);
  else if(curTab === "life") renderLife(box);
  else if(curTab === "quest") renderQuests(box);
  else renderSched(box);
  panelEl.appendChild(el("div", "exFoot",
    BI("Esc 關閉 · 語言切換在右上工具列", "Esc to close · language toggle in the top-right tools")));
}

/* S07：HUD 工具列/樓層標題雙語 */
function applyHudLang(){
  const en = lang() === "en";
  const set = (id, zh, enTxt) => {
    const e = document.getElementById(id);
    if(e) e.textContent = en ? enTxt : zh;
  };
  set("nightLab", "入夜", "Night");
  set("soundLab", "音效", "Sound");
  const tools = document.getElementById("tools");
  if(tools){
    const labels = tools.querySelectorAll(".tbtn span");
    /* bMap/bLore 無 id span，依序：入夜/音效/地圖/樓層誌/(ext) */
    if(labels[2]) labels[2].textContent = en ? "Map" : "地圖";
    if(labels[3]) labels[3].textContent = en ? "Lore" : "樓層誌";
  }
  const f2 = document.querySelector("#ftitle .f2");
  if(f2) f2.textContent = en ? "Pani Village & the Giant-Tree Road" : "帕尼村與巨樹古道";
  if(langBtn){
    const span = langBtn.querySelector("span");
    if(span) span.textContent = T("langBtn");
    langBtn.setAttribute("aria-label", en ? "切換中文" : "Switch to English");
  }
}

export function register(context){
  kernel = context;
  kernel.extUI = { open, close, refresh, panelOpen };
  kernel.openExt56 = open;
}

export async function init(context){
  kernel = context;
  panelEl = el("div");
  panelEl.id = "exPanel";
  panelEl.style.display = "none";
  document.body.appendChild(panelEl);
  const tools = document.getElementById("tools");
  if(tools){
    const openBtn = el("button", "tbtn");
    openBtn.id = "bExt";
    openBtn.setAttribute("aria-label", "今日與生活");
    openBtn.innerHTML =
      '<svg viewBox="0 0 24 24"><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/><circle cx="12" cy="12" r="3.2"/></svg><span>今日</span>';
    openBtn.addEventListener("click", () => {
      if(kernel.SFX) kernel.SFX.ui();
      panelOpen() ? close() : open("daily");
    });
    tools.appendChild(openBtn);
    langBtn = el("button", "tbtn");
    langBtn.id = "bLang";
    langBtn.innerHTML =
      '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3Z"/></svg><span>EN</span>';
    langBtn.addEventListener("click", () => {
      kernel.setLang56(lang() === "en" ? "zh" : "en");
      applyHudLang();
      const extSpan = document.querySelector("#bExt span");
      if(extSpan) extSpan.textContent = lang() === "en" ? "Today" : "今日";
      if(panelOpen()) render();
      kernel.toast(lang() === "en" ? "Language: English (S07 bilingual)"
        : "語言：繁體中文（S07 雙語）", 2.6);
    });
    tools.appendChild(langBtn);
  }
  addEventListener("keydown", e => {
    if(e.code === "Escape" && panelOpen()) close();
  });
  applyHudLang();
  const extSpan = document.querySelector("#bExt span");
  if(extSpan) extSpan.textContent = lang() === "en" ? "Today" : "今日";
}
