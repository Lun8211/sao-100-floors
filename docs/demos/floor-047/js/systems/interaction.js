/**
 * 第 47 層 回憶之丘與繁花之城 — 互動系統
 * 職責：互動點、護送任務、靈魂之花事件
 * 來源：原單檔 index.html 第 4514–4643 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：$, ExpansionLogic, FOUNTAIN, GATE, INN, SHRINE, Snd, anim, bouquetMesh, burst, cam, choiceEl, dlgState, flashZone, groundH, makeLabel, npcs, openChoices, openDialogue, pathX, pick, player, quest, rr, setQuest, toast, updateHUD, warpTo
 * 匯出（kernel 共享）：bellCd, bloomEvent, nearestInteract, showBubble, startBloomEvent, wishCd
 */

let kernel;


function nearestInteract(){
  if(kernel.dlgState||kernel.choiceEl||kernel.loreOpen||kernel.exploreOpen||kernel.sharedMenuOpen||kernel.uiPanelOpen||kernel.tradeOpen)return null; /* 交易/武器面板開啟時不顯示/觸發場景互動，防疊面板 */
  const p=kernel.player.pos;let best=null;
  // cand 第 6 參數 y＝互動點高度（室內/樓層點必傳）；未傳以該點地面高度計。
  // 垂直容差 |Δy|<1.8：旅館 2F 不再觸發 1F 門/櫃檯等跨樓層互動。
  function cand(x,z,r,label,fn,y){
    const ty=y===undefined?kernel.groundH(x,z):y;
    if(!kernel.ExpansionLogic.interactHeightOK(kernel.player.y,ty))return;
    const d=Math.hypot(p.x-x,p.z-z);
    if(d<=r&&(!best||d<best.d))best={d,label,fn};
  }
  if(kernel.player.sitting)return {d:0,label:"站起來",fn:()=>standUp()};
  if(kernel.player.lying)return {d:0,label:"起身",fn:()=>standUp()};
  for(const n of kernel.npcs){
    if(n.id==="rei"&&kernel.quest.stage===1&&Math.hypot(p.x-kernel.SHRINE.x,p.z-kernel.SHRINE.z)<9)continue;
    cand(n.pos.x,n.pos.z,2.7,"與 "+n.name+" 交談",()=>talkTo(n));
  }
  cand(-5.4,7.5,2.4,"買一束晨露波斯菊（120 Col）",buyFlower);
  cand(kernel.FOUNTAIN.x,kernel.FOUNTAIN.z+6.2,2.6,"對噴泉許願（10 Col）",wishFountain);
  cand(kernel.FOUNTAIN.x,kernel.FOUNTAIN.z-6.2,2.6,"對噴泉許願（10 Col）",wishFountain);
  cand(-21.6,-4,3.2,"敲響教堂鐘",ringBell);
  cand(kernel.GATE.x,kernel.GATE.z-4.6,3.4,"轉移門",openGate);
  cand(kernel.INN.x-4.6,kernel.INN.z,3,"在庭園旅館休息",restInn); // 旅館外移擴大後門口在 INN.x-4.75
  if(kernel.quest.stage!==2&&!kernel.bloomEvent) /* 綻放中隱藏花床提示，防重複觸發 */
    cand(kernel.SHRINE.x,kernel.SHRINE.z+3.4,3.4,kernel.quest.stage>=3?"凝望靈魂之花":"白石花床",pneumaInteract);
  for(const b of kernel.anim.benches){
    if(Math.hypot(b.x+6.8,b.z-13.4)<1)continue;
    cand(b.x,b.z,1.7,"坐在長椅上看風景",()=>sitBench(b));
  }
  if(kernel.bossInteract)kernel.bossInteract(cand);
  cand(30.5,-44.5,3,"池畔蓮花",()=>{
    kernel.openDialogue("花田池塘","",[
      "蓮花開得正好，水面倒映著整片花田和遠處的迷宮塔。",
      "奧托說，池裡的魚是某個玩家放的，現在已經變成弗洛莉亞的吉祥物了。",
    ]);
  });
  if(kernel.expansionInteract)kernel.expansionInteract(cand); /* 世界擴充：門/特色玩法/探索 */
  if(kernel.tradeInteract)kernel.tradeInteract(cand); /* 交易：攤位/倉庫場景點 */
  if(kernel.wildInteract)kernel.wildInteract(cand); /* 野外採集點 */
  return best;
}


/* 起身還原（2026-12-29 修復 1）：優先回互動前站位；被佔/不自由時在家具周圍
 * 環狀搜尋最近可站點（isFreeSpot 驗證），速度歸零，不再卡進家具/地形碰撞。 */
function standUp(){
  const p=kernel.player, cur=p.sitting||p.lying;
  if(!cur)return false;
  const ret=cur.returnPos, fy=cur.y!==undefined?cur.y:p.y;
  p.sitting=null;p.lying=null;p.vel.set(0,0,0);p.vy=0;p.grounded=true;
  const free=(x,z)=>!kernel.isFreeSpot||kernel.isFreeSpot(x,z,.38,fy);
  if(ret&&Math.hypot(ret.x-cur.x,ret.z-cur.z)<3.2&&free(ret.x,ret.z)){
    p.pos.set(ret.x,0,ret.z);p.y=fy;if(ret.yaw!==undefined)p.yaw=ret.yaw;
  }else{
    let placed=false;
    for(const r of [.85,1.15,1.5,1.9])for(let i=0;i<12&&!placed;i++){
      const a=(cur.ry||0)+i/12*Math.PI*2;
      const x=cur.x+Math.sin(a)*r,z=cur.z+Math.cos(a)*r;
      if(free(x,z)){p.pos.set(x,0,z);p.y=fy;placed=true}
    }
    if(!placed){p.pos.set(cur.x+Math.cos(cur.ry||0)*1.2,0,cur.z-Math.sin(cur.ry||0)*1.2);p.y=fy;
      kernel.resolveCollisions(p.pos,.38,null,fy);}
  }
  kernel.Snd.ui();
  return true;
}
/* 花束手持（2026-12-29b Jimmy 改版）：取消 90 秒自動收起，一直拿在手上；
 * 畫面左上花束 chip 有「收起/拿出」選項按鈕（也可按 H），玩家主動決定；
 * 拿著花靠近 NPC 交談可選擇把花轉交給 NPC（專屬台詞見 FLOWER_GIFT_LINES）。 */
function syncFlowerChip(){
  const p=kernel.player,chip=kernel.$("flowerchip"),nm=kernel.$("flowername"),btn=kernel.$("flowerput");
  if(chip)chip.style.display=p.hasFlower?"flex":"none";
  if(nm)nm.textContent=p.hasFlower?(p.hasFlower+(p.flowerHeld?"":"（已收起）")):"花束";
  if(btn){btn.textContent=p.flowerHeld?"收起":"拿出";
    btn.title=p.flowerHeld?"收起花束（H）":"拿出花束（H）";}
  if(kernel.bouquetMesh)kernel.bouquetMesh.visible=!!(p.hasFlower&&p.flowerHeld);
}
function giveFlower(name){
  const p=kernel.player;
  p.hasFlower=name;p.flowerHeld=true;p.flowerT=0;
  syncFlowerChip();
}
function setFlowerHeld(held,announce){
  const p=kernel.player;
  if(!p.hasFlower)return false;
  p.flowerHeld=!!held;
  syncFlowerChip();
  if(announce)kernel.toast(held?"拿出「"+p.hasFlower+"」——靠近 NPC 可送花":"已收起「"+p.hasFlower+"」（按 H 或點「拿出」再拿出來）","ITEM",2000);
  return true;
}
/* 送花專屬台詞（依 NPC 個性）；{f}=花束名。重複送花用 again 句。 */
const FLOWER_GIFT_LINES={
  rei:["……給我的？{f}。琉璃以前最喜歡蹭這種花了。","謝謝你。等琉璃回來，我第一件事就是把這束花給她聞。"],
  flora:["哎呀，這配色——是{f}呢！你眼光越來越好了。","我把最漂亮的那枝插回櫃台，讓今天進店的人都看見你的心意。"],
  otto:["哼，{f}。年輕人送花給老園丁，倒是頭一遭。","花莖切得不錯。我拿去溫室水養，能多開三天。"],
  yuma:["欸、給我？{f}……小葵在旁邊看著呢，你這傢伙。","好啦收下。回頭我請你喝花茶，別跟小葵說我臉紅。"],
  aoi:["哇——{f}！悠真你看，人家送花比你浪漫多了。","謝謝！我要別在頭髮上，今天整天都香香的。"],
  marian:["{f}，正好配旅館大廳的花瓶。客人一進門就會看見。","謝謝你，親愛的。今晚的房間我幫你多放一壺花茶。"],
  silas:["{f}……教堂的花瓶正空著，這是很好的安排。","願這束花的香氣，也替你把願望帶到祭壇前。"],
  bride:["{f}！天啊，顏色跟我的捧花好像……","謝謝你。婚禮那天，我想把其中一枝別在拓海的胸口。"],
  groom:["給、給我？{f}……雪乃說我緊張的時候手會抖，你看。","謝了。我會好好拿著，不會讓它掉進噴泉的。"],
  pico:["花花！{f}！可以給蜜蜂聞嗎？","謝謝哥哥/姐姐！我要拿去給池塘的魚看，牠們一定沒看過。"],
  baba:["{f}啊……年輕時，他每週都送我一束。","好孩子。坐下陪婆婆看一會兒噴泉，花放中間。"],
  bard:["{f}——這旋律我記下了，下一首歌就叫這個名字。","謝謝。今晚在茶館，我把這束花放在琴邊唱。"],
  mitsu:["{f}！蜜蜂們已經在繞著它轉了，你看！","謝謝你，花房今天的蜂蜜一定特別甜。"],
  sora:["{f}？送我這個……好吧，我不客氣了。","謝啦。等我練好劍技，換我罩你。"],
  ren:["{f}的光影真好，借我畫三分鐘——不，送我了對吧？","謝謝。這幅畫完成後，第一個給你看。"],
  towa:["{f}……巡禮的路上收到花，是很好的徵兆。","我會把它帶上回憶之丘，放在石床邊。謝謝你。"],
  gaku:["{f}？旅人收到花，行囊都變輕了。","謝了。北邊花田的捕蠅草，記得繞著走。"],
};
function giftFlowerTo(n){
  const p=kernel.player;
  if(!p.hasFlower)return false;
  const name=p.hasFlower;
  p.hasFlower=null;p.flowerHeld=false;p.flowerT=0;
  p.flowerGifts=(p.flowerGifts||0)+1;
  n.flowerGifts=(n.flowerGifts||0)+1;
  syncFlowerChip();
  n.talking=true;
  n.yaw=Math.atan2(p.pos.x-n.pos.x,p.pos.z-n.pos.z);
  const tpl=FLOWER_GIFT_LINES[n.id]||["{f}……是送給我的嗎？謝謝你。","這座城的花果然要送出去，才開得最漂亮。"];
  const lines=tpl.map(t=>t.replaceAll("{f}",name));
  if(n.flowerGifts>1)lines[0]="又一束"+name+"？"+lines[0];
  kernel.burst(n.pos.x,(n.y||p.y)+1.7,n.pos.z,34,0xffb7cf,2.0,1.2,-.8,1.9);
  kernel.Snd.ui();
  kernel.openDialogue(n.name,n.title,lines,()=>{n.talking=false;
    kernel.toast("把「"+name+"」送給了"+n.name,"FLOWER GIFT",2200);},n);
  return true;
}

function talkTo(n){
  const p=kernel.player;
  const shop=kernel.trade?kernel.trade.shopForNpc(n.id):null;
  if(kernel.openChoices&&(p.hasFlower||shop)){
    const opts=[["閒聊","TALK",()=>{kernel.trade?.onChat(n);talkToInner(n)}]];
    if(shop)opts.push(["看看商品・"+shop.name,"TRADE",()=>kernel.trade.openShop(shop,n)]);
    if(p.hasFlower){
      opts.push(["把「"+p.hasFlower+"」送給"+n.name,"GIVE FLOWER",
        ()=>{kernel.trade?.onGift(n);giftFlowerTo(n)}]);
      opts.push([p.flowerHeld?"先收起花束":"拿出花束","FLOWER",()=>setFlowerHeld(!p.flowerHeld,true)]);
    }
    kernel.openChoices("與 "+n.name+" 交談",opts);
    return;
  }
  kernel.trade?.onChat(n);
  talkToInner(n);
}
function talkToInner(n){
  n.talking=true;
  const lines=typeof n.lines==="function"?n.lines():n.lines;
  kernel.openDialogue(n.name,n.title,lines,()=>{
    n.talking=false;
    if(n.id==="rei"&&kernel.quest.stage===0){
      kernel.quest.stage=1;
      kernel.setQuest("靈魂之花","護送玲音前往北邊回憶之丘丘頂");
      kernel.toast("玲音加入了隊伍","PARTY");
      kernel.Snd.ui();
    }else if(kernel.quest.stage===0){
      /* 與岳等居民聊完也要推進目標文字（實玩回報：聊兩次目標不變），指向主線玲音 */
      kernel.setQuest("花之庭園","噴泉邊望著北邊的少女玲音，好像有話想說");
      if(!kernel._questHinted){kernel._questHinted=true;
        kernel.toast("主線目標更新：與玲音交談","QUEST");}
    }
  },n);
}

function buyFlower(){
  if(kernel.player.col<120){kernel.toast("Col 不足","");return}
  kernel.player.col-=120;giveFlower("晨露波斯菊");
  kernel.updateHUD();kernel.Snd.coin();
  kernel.burst(kernel.player.pos.x,kernel.player.y+1.4,kernel.player.pos.z,20,0xffb7cf,1.8,.9,-1,1);
  kernel.toast("獲得「晨露波斯菊」花束","ITEM GET");
}

function wishFountain(){
  if(kernel.wishCd>0){kernel.toast("願望已經收下了，明天再來吧","FOUNTAIN");return}
  if(kernel.player.col<10){kernel.toast("Col 不足","");return}
  kernel.player.col-=10;kernel.wishCd=45;kernel.player.buff=90;kernel.updateHUD();kernel.Snd.coin();
  kernel.burst(kernel.FOUNTAIN.x+kernel.rr(-1,1),1.6,kernel.FOUNTAIN.z+kernel.rr(-1,1),42,0xffe6a8,2.6,1.2,-1.5,2.4);
  kernel.player.hp=Math.min(kernel.player.maxhp,kernel.player.hp+900);kernel.updateHUD();
  kernel.toast("花神的祝福：HP 回復・劍技威力提升","BLESSING");
}

function ringBell(){
  if(kernel.bellCd>0)return;
  kernel.bellCd=3.2;kernel.anim.bellSwing=1;kernel.Snd.bell();
  setTimeout(()=>{kernel.Snd.bell();kernel.anim.bellSwing=1},1250);
  setTimeout(()=>{kernel.Snd.bell();kernel.anim.bellSwing=.9},2500);
  kernel.toast("鐘聲傳遍了整座繁花之城","CHAPEL BELL");
  kernel.anim.birdScatter=6;
  for(const n of kernel.npcs)if(Math.hypot(n.pos.x-kernel.player.pos.x,n.pos.z-kernel.player.pos.z)<26)
    kernel.showBubble(n,kernel.pick(["鐘聲……","今天的鐘聲真清亮。","有人敲鐘了呢。","花瓣都跟著震起來了。"]),2.6);
}

function openGate(){
  kernel.openChoices("弗洛莉亞轉移門",[
    ["回憶之丘・丘腳","HILL OF MEMORIES",()=>kernel.warpTo(kernel.pathX(-30),-28,Math.PI)],
    ["花田池塘","POND",()=>kernel.warpTo(29,-43,2.4)],
    ["巨大花森林・花門","BOSS GATE",()=>kernel.warpTo(0,-114,Math.PI)],
    ["婚禮教堂","CHAPEL",()=>kernel.warpTo(-20,-4,-Math.PI/2)],
    ["庭園旅館","GARDEN INN",()=>kernel.warpTo(20.5,-2,Math.PI/2)],
    ["第 55 層 格朗札姆","GRANZAM",()=>{location.href="../floor-055/"}],
    ["第 56 層 帕尼村","PANI",()=>{location.href="../floor-056/"}],
  ]);
}

function restInn(){
  kernel.player.hp=kernel.player.maxhp;kernel.updateHUD();kernel.Snd.ui();
  kernel.burst(kernel.player.pos.x,kernel.player.y+1.4,kernel.player.pos.z,34,0xa8e8b8,2,1.2,.8,1.4);
  kernel.openDialogue("庭園旅館","",[
    "花茶的香氣、溫室的暖意、遠處隱約的鐘聲。HP 完全回復了。",
    "瑪莉安在櫃檯後揮揮手：「路上小心，花田裡的捕蠅草可不認熟客。」",
  ],null,null,{autoClose:{x:kernel.player.pos.x,z:kernel.player.pos.z}});
}

function sitBench(b){
  kernel.player.sitting={...b,returnPos:{x:kernel.player.pos.x,z:kernel.player.pos.z,yaw:kernel.player.yaw}};
  kernel.player.pos.set(b.x+Math.sin(b.ry)*.05,0,b.z+Math.cos(b.ry)*.05);
  kernel.player.yaw=b.ry;kernel.player.y=kernel.groundH(b.x,b.z);kernel.player.vel.set(0,0,0);
  kernel.cam.yaw=b.ry+Math.PI+.5;kernel.cam.pitch=.14;kernel.cam.dist=6.4;
  kernel.Snd.ui();
  kernel.toast("花瓣落在肩膀上，時間慢了下來","",2200);
}

function pneumaInteract(){
  if(kernel.quest.stage===2||kernel.bloomEvent)return; /* 綻放進行中防重複觸發 */
  if(kernel.quest.stage>=3){
    kernel.openDialogue("靈魂之花","PNEUMA FLOWER",[
      "花還開著，淡淡地發著光。據說它會一直開到下一個主人帶著思念走上來為止。",
      "失去的還能挽回——在艾恩葛朗特，這是多麼奢侈的一句話。",
    ]);return;
  }
  if(kernel.quest.stage===0){
    kernel.openDialogue("白石花床","HILL OF MEMORIES",[
      "白色石床的凹槽裡，一株花苞靜靜睡著，怎麼碰都沒有反應。",
      "靈魂之花只為失去使魔的主人綻放——三天之內，而且主人必須親自在場。",
      "弗洛莉亞的噴泉廣場，好像有個一直望著這座丘的少女。",
    ]);return;
  }
  const rei=kernel.anim.rei;
  if(Math.hypot(rei.pos.x-kernel.SHRINE.x,rei.pos.z-kernel.SHRINE.z)>10){
    kernel.toast("等玲音跟上來——花只為主人綻放","PNEUMA FLOWER");return;
  }
  kernel.startBloomEvent();
}

function startBloomEvent(){
  if(kernel.bloomEvent||kernel.quest.stage>=3)return; /* 防重複觸發重置時間軸/任務倒退 */
  kernel.quest.stage=2;
  kernel.setQuest("靈魂之花","見證綻放");
  kernel.bloomEvent={t:0,phase:0};
  kernel.anim.pneuma.target=1;
  kernel.Snd.bloom();
  const y=kernel.anim.pneuma.y;
  kernel.burst(kernel.SHRINE.x,y+2.6,kernel.SHRINE.z,90,0xffc4dc,3.6,2.2,.6,2.6);
  kernel.burst(kernel.SHRINE.x,y+2.6,kernel.SHRINE.z,50,0xffe6a8,2.4,2.6,.4,3.2);
  kernel.flashZone("靈魂之花","PNEUMA FLOWER");
}

function showBubble(n,text,secs){
  if(!n.bubbleEl)n.bubbleEl=kernel.makeLabel("bubble");
  n.bubbleEl.textContent=text;n.bubbleT=secs||3;
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.nearestInteract = nearestInteract;
  kernel.standUp = standUp;
  kernel.giveFlower = giveFlower;
  kernel.setFlowerHeld = setFlowerHeld;
  kernel.giftFlowerTo = giftFlowerTo;
  kernel.syncFlowerChip = syncFlowerChip;
  kernel.startBloomEvent = startBloomEvent;
  kernel.showBubble = showBubble;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ---------- 互動 ---------- */
kernel.bellCd = 0;
kernel.wishCd = 0;

kernel.bloomEvent = null;
}
