/**
 * 第 56 層 帕尼村與巨樹古道 — 世界擴充介面
 * 職責：任務/金幣/收集追蹤條、地圖標記與收集進度、石碑圖鑑、商隊買賣、
 *       節奏小遊戲條、敲鐘選單。樣式在 css/expansion.css。
 * 依賴（kernel 共享）：EXP56, P, buildings, explore, expState, buyItem, sellItem,
 *   startEscort, ringBell, rhythmHit, cancelMinigame, toast, SFX
 * 匯出（kernel 共享）：expUI, uiPanelOpen
 *
 * 面板開啟時 uiPanelOpen=true，combat.js 以此鎖移動/跳躍/攻擊；
 * 所有按鈕點擊後 blur，避免 Space 焦點殘留重觸按鈕（行為不退步）。
 */

let kernel;
let root, trackerEl, panelEl, rhythmEl, rhythmMarker, rhythmJudge, rhythmTitle, rhythmSub;

function el(tag, cls, text){
  const e = document.createElement(tag);
  if(cls) e.className = cls;
  if(text != null) e.textContent = text;
  return e;
}
function btn(label, fn, cls){
  const b = el("button", "expBtn"+(cls?" "+cls:""), label);
  b.type = "button";
  b.addEventListener("click", e=>{ e.stopPropagation(); b.blur(); if(kernel.SFX) kernel.SFX.ui(); fn(); });
  return b;
}
function closePanel(){
  panelEl.style.display = "none";
  panelEl.innerHTML = "";
  kernel.uiPanelOpen = false;
}
function openPanel(title, build){
  panelEl.innerHTML = "";
  const head = el("div", "expHead");
  head.appendChild(el("h2", null, title));
  head.appendChild(btn("×", closePanel, "expClose"));
  panelEl.appendChild(head);
  const body = el("div", "expBody");
  panelEl.appendChild(body);
  build(body);
  panelEl.style.display = "block";
  kernel.uiPanelOpen = true;
}
function progressRow(body, label, done, total){
  const row = el("div", "expProg");
  row.appendChild(el("span", "expProgLab", label+" "+done+" / "+total));
  const bar = el("div", "expBar"), fill = el("i");
  fill.style.width = (total?done/total*100:0)+"%";
  bar.appendChild(fill); row.appendChild(bar);
  body.appendChild(row);
}
function counts(){
  const st = kernel.expState, ex = kernel.explore;
  return {
    chests: ex ? ex.chests.filter(c=>c.opened).length : 0, chestsTotal: ex ? ex.chests.length : 0,
    stelae: ex ? ex.stelae.filter(s=>s.done).length : 0, stelaeTotal: ex ? ex.stelae.length : 0,
    views: ex ? ex.viewpoints.filter(v=>v.done).length : 0, viewsTotal: ex ? ex.viewpoints.length : 0,
    coins: st ? st.coins : 0,
  };
}

function refreshTracker(){
  if(!trackerEl || !kernel.expState) return;
  const st = kernel.expState, c = counts();
  const quest = st.questText || "自由探索帕尼村（M 開地圖）";
  trackerEl.innerHTML = "";
  trackerEl.appendChild(el("div", "expCoins", "珂爾 "+c.coins));
  const questEl = el("div", "expQuest", quest);
  questEl.appendChild(el("span", "expQuestHint", "（點我引導）"));
  trackerEl.appendChild(questEl);
  trackerEl.appendChild(el("div", "expCollect",
    "寶箱 "+c.chests+"/"+c.chestsTotal+" · 石碑 "+c.stelae+"/"+c.stelaeTotal+" · 觀景 "+c.views+"/"+c.viewsTotal));
  trackerEl.style.opacity = kernel.P && kernel.P.started ? "1" : "0";
}

/* Gemini 二包：地圖標籤斥力避讓——標籤盒互斥迭代推開（南側 3 標籤疊字解），
   圓點留真實位置、標籤偏移過大時畫引線；hover 標籤展開全名+座標並置頂。
   純函數 mapLabelLayout 供邏輯探針驗證不重疊。 */
function mapLabelLayout(items, W, H){
  const boxes = items.map(it=>({x:it.x+7, y:it.y-7, w:it.w, h:14, it:it}));
  for(let iter=0; iter<90; iter++){
    let moved=false;
    for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
      const a=boxes[i], b=boxes[j];
      const ox=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x);
      const oy=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);
      if(ox<=0||oy<=0)continue;
      moved=true;
      // 沿重疊較小軸推開，y 軸優先（標籤橫排，上下錯開最易讀）
      if(oy<=ox+6){
        const push=(oy+2)/2, dir=(a.y+a.h/2)<(b.y+b.h/2)?-1:1;
        a.y+=dir*push; b.y-=dir*push;
      }else{
        const push=(ox+2)/2, dir=(a.x+a.w/2)<(b.x+b.w/2)?-1:1;
        a.x+=dir*push; b.x-=dir*push;
      }
    }
    for(const b of boxes){
      b.x=Math.max(2,Math.min(W-b.w-2,b.x));
      b.y=Math.max(2,Math.min(H-b.h-16,b.y));
    }
    if(!moved)break;
  }
  return boxes;
}
function drawMap(canvas, hover){
  const g = canvas.getContext("2d"), W = canvas.width, H = canvas.height;
  const X = x => (x+150)/300*W, Z = z => (z+140)/330*H; /* 2026-12-30 野外擴充地圖範圍 */
  g.fillStyle = "#0d1a24"; g.fillRect(0,0,W,H);
  g.strokeStyle = "rgba(127,212,232,.16)";
  for(let i=0;i<9;i++){ g.beginPath(); g.moveTo(W*i/8,0); g.lineTo(W*i/8,H); g.stroke();
    g.beginPath(); g.moveTo(0,H*i/8); g.lineTo(W,H*i/8); g.stroke(); }
  g.strokeStyle = "rgba(216,164,92,.75)"; g.lineWidth = 2.4;
  g.beginPath(); g.arc(X(0), Z(0), 36/300*W, 0, Math.PI*2); g.stroke();
  g.strokeStyle = "rgba(216,201,164,.4)"; g.lineWidth = 3;
  g.beginPath(); g.moveTo(X(-95),Z(4)); g.lineTo(X(105),Z(-12)); g.stroke();
  g.beginPath(); g.moveTo(X(-10),Z(0)); g.lineTo(X(-28),Z(-118)); g.stroke();
  const items=[];
  const dot = (x,z,col,r,label)=>{
    g.fillStyle = col; g.beginPath(); g.arc(X(x),Z(z),r||4,0,Math.PI*2); g.fill();
    if(label)items.push({x:X(x),y:Z(z),wx:x,wz:z,label:label});
  };
  (kernel.buildings||[]).forEach(b=>dot(b.x,b.z,"#e8c98a",4.4,b.name));
  dot(kernel.WELL.x,kernel.WELL.z,"#7fd4e8",5,"夜井");
  dot(-36,0,"#f2e7d5",5,"西門"); dot(-24,-80,"#8fce7a",6,"巨樹");
  dot(100,-16,"#9fb4d8",6,"聖龍要塞"); dot(-30,-130,"#c8b8d8",5,"迷宮塔");
  dot(30,104,"#7fd4a8",6,"水車溪谷"); dot(96,-84,"#b8d8e8",5,"東北瞭望台");
  dot(104,86,"#d8c9a4",5,"東南遺跡"); dot(-96,84,"#e8a88a",5,"西南獸穴");
  const ex = kernel.explore;
  if(ex){
    ex.chests.forEach(c=>dot(c.x,c.z,c.opened?"#5d7a52":"#ffd75e",c.opened?3:4.6,c.opened?"":"？"));
    ex.stelae.forEach(s=>dot(s.x,s.z,s.done?"#4a7a8a":"#7fd4e8",4,s.done?"":"碑"));
    ex.viewpoints.forEach(v=>dot(v.x,v.z,v.done?"#5d7a52":"#bdf0fa",4.4,v.done?"":"景"));
  }
  g.font = "11px sans-serif";
  items.forEach(it=>{ it.w = g.measureText(it.label).width+4; });
  const boxes = mapLabelLayout(items, W, H);
  canvas._mapBoxes = boxes;
  boxes.forEach(b=>{
    if(b===hover)return;
    const dx=b.x-(b.it.x+7), dy=b.y-(b.it.y-7);
    if(Math.hypot(dx,dy)>11){ // 引線回真實圓點
      g.strokeStyle="rgba(232,242,248,.35)"; g.lineWidth=1;
      g.beginPath(); g.moveTo(b.it.x,b.it.y); g.lineTo(b.x+2,b.y+7); g.stroke();
    }
    g.fillStyle = "rgba(232,242,248,.92)";
    g.fillText(b.it.label, b.x+2, b.y+11);
  });
  if(hover){ // hover 展開：全名＋座標，底框置頂
    const txt = hover.it.label+"（"+Math.round(hover.it.wx)+", "+Math.round(hover.it.wz)+"）";
    g.font = "bold 13px sans-serif";
    const w = g.measureText(txt).width+14;
    const bx = Math.max(2,Math.min(W-w-2,hover.x-4)), by = Math.max(2,hover.y-8);
    g.fillStyle="rgba(13,26,36,.92)"; g.fillRect(bx,by,w,22);
    g.strokeStyle="rgba(255,185,90,.9)"; g.lineWidth=1.2; g.strokeRect(bx,by,w,22);
    g.fillStyle="#ffe9c8"; g.fillText(txt, bx+7, by+15);
    g.font = "11px sans-serif";
  }
  if(kernel.P){
    const px = X(kernel.P.pos.x), pz = Z(kernel.P.pos.z), yaw = kernel.P.yaw;
    g.save(); g.translate(px,pz); g.rotate(Math.atan2(Math.sin(yaw),Math.cos(yaw))+Math.PI);
    g.fillStyle = "#fff"; g.beginPath();
    g.moveTo(0,-9); g.lineTo(6,7); g.lineTo(0,3); g.lineTo(-6,7); g.closePath(); g.fill();
    g.restore();
  }
  g.fillStyle = "rgba(159,195,210,.9)"; g.font = "12px sans-serif";
  g.fillText("北 ↑  巨樹古道", 12, 20);
  g.fillText("黃？=寶箱 · 碑=石碑拓印 · 景=觀景點（滑過標籤展開）", 12, H-12);
}

function showMap(){
  if(panelEl.style.display === "block" && panelEl.dataset.kind === "map"){ closePanel(); return; }
  panelEl.dataset.kind = "map";
  openPanel("帕尼村地圖 · 收集進度", body=>{
    const c = counts();
    progressRow(body, "隱藏寶箱", c.chests, c.chestsTotal);
    progressRow(body, "石碑拓印圖鑑", c.stelae, c.stelaeTotal);
    progressRow(body, "觀景點", c.views, c.viewsTotal);
    const canvas = el("canvas", "expMap");
    canvas.width = 560; canvas.height = 448;
    body.appendChild(canvas);
    drawMap(canvas);
    canvas.addEventListener("mousemove", e=>{
      const r = canvas.getBoundingClientRect();
      const mx = (e.clientX-r.left)*canvas.width/r.width;
      const my = (e.clientY-r.top)*canvas.height/r.height;
      const hit = (canvas._mapBoxes||[]).find(bx=>
        mx>=bx.x-3&&mx<=bx.x+bx.w+3&&my>=bx.y-3&&my<=bx.y+bx.h+3);
      if(hit!==canvas._mapHover){ canvas._mapHover=hit; drawMap(canvas, hit); }
    });
    const row = el("div", "expRow");
    row.appendChild(btn("石碑圖鑑", showCodex));
    row.appendChild(btn("關閉（M / Esc）", closePanel));
    body.appendChild(row);
  });
}
function showCodex(){
  panelEl.dataset.kind = "codex";
  openPanel("石碑拓印圖鑑", body=>{
    const ex = kernel.explore;
    if(!ex) return;
    ex.stelae.forEach(s=>{
      const item = el("div", "expItem"+(s.done?" done":""));
      item.appendChild(el("b", null, s.done ? s.name : "？？？（未拓印）"));
      item.appendChild(el("span", null, s.done ? s.text : "光柱標記處的石碑，靠近按 E 拓印。"));
      body.appendChild(item);
    });
    body.appendChild(el("h3", "expSub2", "觀景點"));
    ex.viewpoints.forEach(v=>{
      const item = el("div", "expItem"+(v.done?" done":""));
      item.appendChild(el("b", null, v.done ? v.name : "？？？（未到訪）"));
      item.appendChild(el("span", null, v.done ? v.text : "到光柱處按 E 眺望。"));
      body.appendChild(item);
    });
    const row = el("div", "expRow");
    row.appendChild(btn("回地圖", ()=>{ panelEl.dataset.kind=""; showMap(); }));
    row.appendChild(btn("關閉", closePanel));
    body.appendChild(row);
  });
}
function showShop(){
  /* 2026-12-30 交易擴充：舊商店入口改開領隊交易面板（預覽/防具/賣出閉環） */
  if(kernel.bossInArena || kernel.bossCombat){
    kernel.toast("Boss 戰中不可交易", 2.4); return;
  }
  if(kernel.openTradeByName && kernel.openTradeByName("雲帆商隊領隊")) return;
  panelEl.dataset.kind = "shop";
  openPanel("雲帆商隊 · 買賣", body=>{
    const st = kernel.expState;
    body.appendChild(el("div", "expCoins2", "持有珂爾："+st.coins));
    body.appendChild(el("h3", "expSub2", "買入"));
    kernel.EXP56.shop.forEach(item=>{
      const row = el("div", "expShopRow");
      const info = el("div", "expShopInfo");
      info.appendChild(el("b", null, item.name+"　"+item.price+" 珂爾"));
      info.appendChild(el("span", null, item.desc));
      row.appendChild(info);
      const b = btn("買", ()=>{ kernel.buyItem(item.id); showShop(); });
      if(st.coins < item.price) b.disabled = true;
      row.appendChild(b);
      body.appendChild(row);
    });
    if(kernel.weaponCatalog){
      body.appendChild(el("h3", "expSub2", "武器寄售（雲帆商隊）"));
      kernel.weaponCatalog().filter(w=>!w.starter).forEach(w=>{
        const row = el("div", "expShopRow");
        const info = el("div", "expShopInfo");
        const owned = kernel.weaponOwned(w.id);
        const equipped = kernel.currentWeapon().id === w.id;
        info.appendChild(el("b", null, w.name+" · "+w.category+"　"+(owned?"已持有":w.price+" 珂爾")));
        info.appendChild(el("span", null, w.desc+" "+w.feel));
        row.appendChild(info);
        const b = btn(equipped?"裝備中":owned?"裝備":"買", ()=>{
          if(owned) kernel.equipWeapon(w.id); else kernel.buyWeapon(w.id);
          showShop();
        });
        if(equipped || (!owned && st.coins < w.price)) b.disabled = true;
        b.style.minHeight = "44px"; b.style.minWidth = "64px";
        row.appendChild(b);
        body.appendChild(row);
      });
    }
    body.appendChild(el("h3", "expSub2", "賣出戰利品"));
    const loot = kernel.P.loot || {};
    const sellable = Object.keys(kernel.EXP56.sellPrices).filter(k=>(loot[k]||0)>0);
    if(!sellable.length) body.appendChild(el("div", "expHint", "目前沒有可賣的戰利品（討伐野外怪物取得）。"));
    sellable.forEach(name=>{
      const row = el("div", "expShopRow");
      const info = el("div", "expShopInfo");
      info.appendChild(el("b", null, name+" ×"+loot[name]));
      info.appendChild(el("span", null, "單價 "+kernel.EXP56.sellPrices[name]+" 珂爾"));
      row.appendChild(info);
      row.appendChild(btn("賣 1", ()=>{ kernel.sellItem(name); showShop(); }));
      body.appendChild(row);
    });
    if(Object.keys(st.inventory||{}).length){
      body.appendChild(el("h3", "expSub2", "持有物品"));
      body.appendChild(el("div", "expHint",
        Object.entries(st.inventory).map(([k,v])=>k+" ×"+v).join("　")));
    }
    const row = el("div", "expRow");
    const escortDone = st.escortDone;
    const eb = btn(escortDone ? "護送委託（已完成）" : "接護送委託：護送領隊到要塞路口",
      ()=>{ closePanel(); kernel.startEscort(); });
    if(escortDone || (kernel.escortState && kernel.escortState.stage==="follow")) eb.disabled = true;
    row.appendChild(eb);
    row.appendChild(btn("關閉", closePanel));
    body.appendChild(row);
  });
}
function showBell(){
  panelEl.dataset.kind = "bell";
  openPanel("瞭望台警鐘", body=>{
    body.appendChild(el("div", "expHint", "鐘聲傳遍帕尼村。召喚村民集合，或發出警報讓大家回家避難。"));
    const row = el("div", "expRow");
    row.appendChild(btn("敲鐘召喚村民", ()=>{ closePanel(); kernel.ringBell("gather"); }));
    row.appendChild(btn("警報演出", ()=>{ closePanel(); kernel.ringBell("alarm"); }, "expWarn"));
    row.appendChild(btn("取消", closePanel));
    body.appendChild(row);
  });
}

function buildUI(){
  root = el("div"); root.id = "expRoot";
  trackerEl = el("div"); trackerEl.id = "expTracker";
  panelEl = el("div"); panelEl.id = "expPanel"; panelEl.style.display = "none";
  rhythmEl = el("div"); rhythmEl.id = "expRhythm"; rhythmEl.style.display = "none";
  rhythmTitle = el("div", "expRhythmTitle", "");
  rhythmSub = el("div", "expRhythmSub", "指針進入金色區時按 E / Space / 點按鈕");
  const track = el("div", "expTrack");
  const zoneGood = el("div", "expZoneGood"), zonePerfect = el("div", "expZonePerfect");
  rhythmMarker = el("div", "expMarker");
  track.appendChild(zoneGood); track.appendChild(zonePerfect); track.appendChild(rhythmMarker);
  rhythmJudge = el("div", "expJudge", "");
  const hitBtn = btn("敲！", ()=>kernel.rhythmHit && kernel.rhythmHit(), "expHit");
  const cancelBtn = btn("放棄（Esc）", ()=>kernel.cancelMinigame && kernel.cancelMinigame());
  const row = el("div", "expRow"); row.appendChild(hitBtn); row.appendChild(cancelBtn);
  rhythmEl.appendChild(rhythmTitle); rhythmEl.appendChild(rhythmSub);
  rhythmEl.appendChild(track); rhythmEl.appendChild(rhythmJudge); rhythmEl.appendChild(row);
  root.appendChild(trackerEl); root.appendChild(panelEl); root.appendChild(rhythmEl);
  document.body.appendChild(root);
  kernel.expUI = {
    refresh: refreshTracker,
    showMap, showCodex, showShop, showBell, closePanel,
    panelOpen: ()=>panelEl.style.display === "block",
    rhythmShow(title, sub){
      rhythmTitle.textContent = title;
      if(sub) rhythmSub.textContent = sub;
      rhythmJudge.textContent = "";
      rhythmEl.style.display = "block";
      kernel.uiPanelOpen = true;
    },
    rhythmSet(pos01){ rhythmMarker.style.left = (pos01*100)+"%"; },
    rhythmFlash(text, cls){
      rhythmJudge.textContent = text;
      rhythmJudge.className = "expJudge "+(cls||"");
    },
    rhythmHide(){
      rhythmEl.style.display = "none";
      if(panelEl.style.display !== "block") kernel.uiPanelOpen = false;
    },
  };
}

export function register(context) {
  kernel = context;
  kernel.uiPanelOpen = false;
  kernel.mapLabelLayout = mapLabelLayout;
}

export async function init(context) {
  kernel = context;
  buildUI();
}
