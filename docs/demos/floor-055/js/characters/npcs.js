/**
 * 第 55 層 鋼鐵要塞格朗札姆 — NPC 群像與智能
 * 職責：作息、感知、對話、避讓
 * 來源：原單檔 index.html 第 3043–3243 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：Part, SKIN, angDiff, angLerp, animateChar, collide, dlgNPC, makeCharacter, makeLabel, makeShield, makeSpear, makeSword, placeLabel, player, rnd, rr, say, scene
 * 匯出（kernel 共享）：npcs, updateNPC
 */

let kernel;
let KOB, DDA, chatLines;


function mix(a,b){var o={};Object.keys(a).forEach(function(k){o[k]=a[k]});Object.keys(b||{}).forEach(function(k){o[k]=b[k]});return o}

function addNPC(def){
  var c=kernel.makeCharacter(def.look);
  c.g.position.set(def.x,def.y||0,def.z);c.yaw=def.yaw||0;c.mode=def.mode||"idle";
  kernel.scene.add(c.g);
  if(def.weapon==="sword"){
    var s=kernel.makeSword(0xc7d2dc,0xb08a3e,1.0);
    s.rotation.x=def.mode==="spar"?-0.4:2.6;s.position.set(0,0.02,0.02);
    c.armR.userData.hand.add(s);c.weaponMesh=s;
  }else if(def.weapon==="spear"){
    var sp=kernel.makeSpear();sp.position.set(0.05,-0.55,0.05);c.armR.userData.hand.add(sp);
  }else if(def.weapon==="hammer"){
    var p=new kernel.Part();p.cyl(0x4a3722,0,0.22,0,0.03,0.035,0.62);
    p.box(0x39434d,0,0.56,0,0.34,0.17,0.17);p.box(0x6a7682,0.18,0.56,0,0.06,0.19,0.19);
    var hm=p.mesh();hm.rotation.x=-0.3;c.armR.userData.hand.add(hm);
  }else if(def.weapon==="ledger"){
    var q=new kernel.Part();q.box(0x5a2e22,0,0.1,0.08,0.42,0.06,0.32,{rx:-0.5});
    q.box(0xe8dec6,0,0.14,0.08,0.38,0.03,0.28,{rx:-0.5});
    c.armL.userData.hand.add(q.mesh());
  }
  if(def.shield){
    var sh=kernel.makeShield(def.shield[0],def.shield[1]);
    sh.position.set(-0.1,-0.28,0.12);sh.rotation.y=-0.25;c.armL.userData.hand.add(sh);
  }
  if(def.carryCrate){
    var cp=new kernel.Part();cp.box(0x8a6a44,0,0,0,0.62,0.52,0.5);
    cp.box(0x4a3722,0,0.2,0,0.66,0.08,0.54);cp.box(0x4a3722,0,-0.2,0,0.66,0.08,0.54);
    cp.box(0xa51f1c,0,0,0.27,0.08,0.3,0.03);cp.box(0xa51f1c,0,0.05,0.27,0.24,0.08,0.03);
    var cm=cp.mesh();cm.position.set(0,0.18,0.44);c.hips.add(cm);c.crateMesh=cm;
  }
  var n={def:def,c:c,label:kernel.makeLabel(def.name,def.role,false),
    x:def.x,z:def.z,y:def.y||0,homeYaw:def.yaw||0,wp:0,wait:kernel.rr(0,3),
    greetCd:kernel.rr(2,9),chatCd:kernel.rr(6,20),state:"work",speedW:def.pace||1.55};
  kernel.npcs.push(n);return n;
}

function updateNPC(n,t,dt){
  var c=n.c,def=n.def;
  var dx=kernel.player.pos.x-n.x,dz=kernel.player.pos.z-n.z;
  var distP=Math.hypot(dx,dz),sameLevel=Math.abs(kernel.player.pos.y-n.y)<2.4;
  var talking=(kernel.dlgNPC===n);
  c.speed=0;
  if(talking){
    c.mode="talk";
    c.yaw=kernel.angLerp(c.yaw,Math.atan2(dx,dz),1-Math.pow(0.001,dt));
    c.look=0;
  }else if(def.route&&!(distP<2.6&&sameLevel)){
    var wp=def.route[n.wp%def.route.length];
    var wx=wp[0]-n.x,wz=wp[1]-n.z,wd=Math.hypot(wx,wz);
    if(n.wait>0){
      n.wait-=dt;c.mode=def.mode||"idle";
      if(distP<7&&sameLevel)c.yaw=kernel.angLerp(c.yaw,Math.atan2(dx,dz),dt*1.6);
      else if(def.route)c.yaw=kernel.angLerp(c.yaw,n.homeYaw+Math.sin(t*0.24+n.x)*0.7,dt*0.7);
    }else if(wd<0.45&&!n._detour){
      n.wait=wp[2]||2;n.wp++;n._stuckN=0;n._stuckT=0;
    }else{
      /* fix29 NPC 卡地形脫困：側步繞行(驗證不在碰撞內)→跳過路徑點 */
      if(n._detour){
        var ddx=n._detour.x-n.x,ddz=n._detour.z-n.z;
        if(Math.hypot(ddx,ddz)<0.4||(n._detour.t-=dt)<=0)n._detour=null;
        else{wx=ddx;wz=ddz;wd=Math.hypot(wx,wz);}
      }
      var sp=n.speedW*(distP<2.2&&sameLevel?0.35:1);
      var vx=wx/wd*sp,vz=wz/wd*sp;
      /* steer around the player and each other */
      if(distP<2.4&&sameLevel){vx+=-dx/distP*1.1;vz+=-dz/distP*1.1;}
      for(var i=0;i<kernel.npcs.length;i++){var o=kernel.npcs[i];if(o===n)continue;
        var ox=n.x-o.x,oz=n.z-o.z,od=Math.hypot(ox,oz);
        if(od<1.5&&od>0.01&&Math.abs(o.y-n.y)<2){vx+=ox/od*1.2;vz+=oz/od*1.2;}}
      var vl=Math.hypot(vx,vz);if(vl>sp*1.25){vx*=sp*1.25/vl;vz*=sp*1.25/vl;}
      var _ox=n.x,_oz=n.z;
      n.x+=vx*dt;n.z+=vz*dt;
      var p={x:n.x,z:n.z};
      if(!def.wall)kernel.collide(p,0.42,n.y);
      n.x=p.x;n.z=p.z;
      if(!def.wall&&wd>0.7&&distP>3.2){
        var moved=Math.hypot(n.x-_ox,n.z-_oz);
        if(moved<sp*dt*0.28){
          n._stuckT=(n._stuckT||0)+dt;
          if(n._stuckT>1.2){
            n._stuckT=0;n._stuckN=(n._stuckN||0)+1;
            if(n._stuckN>=3){n._stuckN=0;n._detour=null;n.wp++;n.wait=0.4;}
            else{
              var side=(n._stuckN%2?1:-1),px2=-wz/wd*side,pz2=wx/wd*side;
              for(var rr2=1.6;rr2<=3.4;rr2+=0.9){
                var cand={x:n.x+px2*rr2+wx/wd*0.8,z:n.z+pz2*rr2+wz/wd*0.8};
                var before={x:cand.x,z:cand.z};
                kernel.collide(cand,0.42,n.y);
                if(Math.hypot(cand.x-before.x,cand.z-before.z)<0.25){
                  n._detour={x:cand.x,z:cand.z,t:3};break;}
              }
              if(!n._detour){n.wp++;n.wait=0.4;}
            }
          }
        }else n._stuckT=0;
      }
      c.speed=Math.hypot(vx,vz);
      c.mode=def.mode==="carry"?"carry":"idle";
      c.yaw=kernel.angLerp(c.yaw,Math.atan2(vx,vz),1-Math.pow(0.002,dt));
    }
  }else{
    c.mode=def.mode||"idle";
    if(distP<6.5&&sameLevel&&(def.mode==="idle"||def.mode==="guard"||def.mode==="read"||def.mode==="shiver"))
      c.yaw=kernel.angLerp(c.yaw,Math.atan2(dx,dz),dt*2.2);
    else if(!def.route)c.yaw=kernel.angLerp(c.yaw,n.homeYaw+Math.sin(t*0.3+n.z)*0.25,dt*0.8);
  }
  /* eyes track the player when close */
  c.look=(distP<8&&sameLevel)?kernel.angDiff(c.yaw,Math.atan2(dx,dz)):Math.sin(t*0.42+n.x*2.1)*0.4;
  /* greeting */
  n.greetCd-=dt;
  if(distP<4.6&&sameLevel&&n.greetCd<=0&&!talking&&def.greet){
    kernel.say(n.label,def.greet,3.0);n.greetCd=kernel.rr(16,30);
    if(def.mode==="idle"&&!def.route){c.mode="wave";n.waveT=1.6;}
  }
  if(n.waveT>0){n.waveT-=dt;c.mode="wave";}
  /* NPC-to-NPC small talk */
  n.chatCd-=dt;
  if(n.chatCd<=0){
    n.chatCd=kernel.rr(14,34);
    for(var j=0;j<kernel.npcs.length;j++){var o2=kernel.npcs[j];
      if(o2===n||o2.c.speed>0.3||c.speed>0.3)continue;
      if(Math.hypot(o2.x-n.x,o2.z-n.z)<5.2&&Math.abs(o2.y-n.y)<2&&kernel.dlgNPC!==o2&&kernel.dlgNPC!==n){
        var pair=chatLines[Math.floor(kernel.rnd()*chatLines.length)];
        kernel.say(n.label,pair[0],3.4);
        (function(oo,txt){setTimeout(function(){if(kernel.dlgNPC!==oo)kernel.say(oo.label,txt,3.4)},1700)})(o2,pair[1]);
        o2.chatCd=kernel.rr(16,36);
        c.yaw=Math.atan2(o2.x-n.x,o2.z-n.z);
        o2.c.yaw=Math.atan2(n.x-o2.x,n.z-o2.z);
        break;
      }}
  }
  c.g.position.set(n.x,n.y,n.z);
  if(distP>55&&!talking){ /* 遠距降級：跳過骨骼動畫與名牌（剔除在 loop） */
    n.label.el.style.display="none";n.label.bubble.style.display="none";return;
  }
  kernel.animateChar(c,t,dt);
  n.label.bubbleT-=dt;
  kernel.placeLabel(n.label,n.x,n.y+2.10*(def.look.scale||1),n.z,34);
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.updateNPC = updateNPC;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ============ NPCs: schedules, senses, dialogue ============ */
KOB = {coat:0xe8e2d4,trim:0xa51f1c,armor:0xc2ccd6,cape:0x7e1713,emblem:"cross"};

DDA = {coat:0x2c4066,trim:0xc8d6ea,armor:0x8d9cae,cape:0x1c2a44,emblem:"dragon"};

kernel.npcs = [];


addNPC({id:"selin",name:"瑟琳",role:"血盟騎士團 · 總部副官",fac:"血盟騎士團",
  x:4.6,z:-16.6,yaw:2.7,mode:"idle",weapon:"sword",
  look:mix(KOB,{hair:0xd8c49a,longHair:true,skin:kernel.SKIN[3],scale:0.99,eyes:0x2e4f7e,seed:21}),
  route:[[4.6,-16.6,7],[-4.6,-16.2,5],[0,-13.4,4]],
  greet:"站住——啊，是攻略組的。請進。",
  lines:[
   "歡迎來到格朗札姆。血盟騎士團把總部從 39 層遷到這座鋼鐵塔之後，這裡的冷風就沒停過——但視野很好，好到看得見樓上。",
   "樓上是帕尼村，神聖龍聯合的總部。他們硬是選在比我們高一層的地方，這件事全艾恩葛朗特都知道，誰也不說破。",
   "團長與副團長不在城裡，前線的事我不能多談。你若要接委託，廣場公告欄和商隊領隊嘉蓮那裡都有；護送補給上帕尼的，價錢最好，也最容易被盤查。",
   "還有一句私下的：帕尼外圍那隻 Geocrawler 若真的南下，先遭殃的是兩層之間的商隊。公會可以較勁，補給線不能斷。"]});


addNPC({id:"barton",name:"巴頓",role:"西門守衛",fac:"血盟騎士團",
  x:-43.5,z:0.2,yaw:-1.57,mode:"guard",weapon:"spear",shield:[0xe8e2d4,0xa51f1c],
  look:mix(KOB,{helm:true,skin:kernel.SKIN[1],scale:1.05,hair:0x4a3420,eyes:0x4a3520,seed:31}),
  greet:"西門外是雪原，裝備帶齊了嗎？",
  lines:[
   "西門一開，雪原的風就整條大道灌進來。初夏也一樣——55 層的西邊不講季節。",
   "往西是水晶柱群和西山。白天白龍 X'rphan 睡在山頂深坑裡，你可以摸進去採水晶錠；夜裡牠就醒了，冰凍吐息加暴風雪，沒組隊別硬上。想見醒著的牠，按 N 切換夜晚，白龍才會甦醒——到時候別怪我沒提醒。",
   "喔，水晶錠的真相？鍛造師都裝不知道，你也別問我。反正值錢是真的，48 層琳達斯的大師級鍛造師搶著要。",
   "城門絞盤在我身後。要關門練手感可以，但別把商隊關在外面，嘉蓮會記仇一整季。"]});


addNPC({id:"nia",name:"妮雅",role:"東門守衛",fac:"血盟騎士團",
  x:43.5,z:7.8,yaw:1.57,mode:"guard",weapon:"spear",shield:[0xe8e2d4,0xa51f1c],
  look:mix(KOB,{hair:0x2a2e3a,ponytail:true,skin:kernel.SKIN[2],eyes:0x3a2a4e,seed:37}),
  greet:"東邊是峽谷，水袋比劍重要。",
  lines:[
   "東門外跟西門外是兩個世界：那邊結冰，這邊揚塵。乾旱峽谷一點植被都沒有，迷宮塔就立在裂谷盡頭。",
   "本層守層 Boss 的紀錄……老實說，攻略完成得太早，情報屋的檔案殘缺不全，連名字都沒留下。誰跟你講得繪聲繪影，誰就是在賣假情報。",
   "峽谷裡的鑄鐵蠍會埋在沙下聽腳步。衝刺跑過去等於敲鑼，慢慢走反而安全——這條情報免費，下次要收柯爾了。",
   "訓練場在東北邊。葛倫教官今天心情不錯，想捱揍學東西就去。"]});


addNPC({id:"toma",name:"托瑪",role:"城牆巡邏",fac:"血盟騎士團",
  x:-48,z:-20,y:6.6,yaw:0,mode:"idle",weapon:"sword",pace:1.35,wall:true,
  look:mix(KOB,{hair:0x5a4030,skin:kernel.SKIN[0],eyes:0x4e5a3a,seed:43}),
  route:[[-48,-30,4],[-48,-6,3],[-48,-18,6]],
  greet:"牆上風大，站穩點。",
  lines:[
   "從西牆上同時看得到雪山、水晶柱和總部的塔尖。這差事無聊，但風景是全層最好的。",
   "夜裡巡邏能聽見西山方向的龍吼。聽見就好，別好奇——好奇的人，名字都刻在黑鐵宮了。",
   "你從樓梯上來的？腿力不錯。帕尼那邊的哨兵老說他們的巨樹古道更險，我看是沒吹過格朗札姆的牆頭風。"]});


addNPC({id:"glen",name:"葛倫",role:"訓練教官",fac:"血盟騎士團",
  x:25.4,z:-8.6,yaw:0.8,mode:"point",weapon:"sword",
  look:mix(KOB,{hair:0x9a9da2,beard:0x83868c,skin:kernel.SKIN[1],scale:1.06,cape:0x333a44,eyes:0x4e5248,old:true,scar:true,hairStyle:"slick",seed:41}),
  route:[[25.4,-8.6,9],[33,-7.6,6],[29,-18.5,7]],
  greet:"腳步！先看腳步再看劍！",
  lines:[
   "里歐的劍太快，菲亞的盾太穩——兩個都不合格。真正的攻略組要的是：隊友倒下時，你還知道自己該站哪。",
   "假人隨便打，東邊那排。連續三段劍技接得順，假人會告訴你；接不順，你的手腕會告訴你。",
   "血盟的訓練不是表演。我們在這層的迷宮裡失去過人，不是死在怪物手上……這件事不該由我說。你只要記住：毒和背叛，比 Boss 更不講武德。",
   "練完去軍需倉庫領結晶。奧黛特嘴硬，但訓練場出來的人，她從不刁難。"]});


addNPC({id:"rio",name:"里歐",role:"前鋒隊 · 對練中",fac:"血盟騎士團",
  x:27.6,z:-13,yaw:1.57,mode:"spar",weapon:"sword",
  look:mix(KOB,{hair:0x24304a,skin:kernel.SKIN[0],cape:null,eyes:0x2e4a6e,seed:47}),
  greet:"呼……再一回合！",
  lines:[
   "別站太近，菲亞的盾擊不長眼睛。……好吧，是我的劍不長眼睛。",
   "我想進前線攻略組。教官說我還差兩年，副團長那種速度，我連影子都追不上。",
   "但商隊護衛我做得來。嘉蓮上帕尼那條線，我跟過三次——神聖龍的盤查哨每次都查我們，查到我都背得出他們的台詞了。"]});


addNPC({id:"fia",name:"菲亞",role:"盾衛 · 對練中",fac:"血盟騎士團",
  x:30.4,z:-13,yaw:-1.57,mode:"block",weapon:"sword",shield:[0xe8e2d4,0xa51f1c],
  look:mix(KOB,{hair:0xa84a2e,ponytail:true,skin:kernel.SKIN[3],cape:null,eyes:0x2e5a3e,freckles:true,seed:51}),
  greet:"盾還沒破，繼續。",
  lines:[
   "里歐快歸快，第三劍永遠同一個角度。怪物不會記，Boss 會。",
   "我是盾衛。攻略組的盾衛名額比劍士少一半，因為大家都想當帥的那個。活下來的通常是我們這種。",
   "聽說帕尼的 Geocrawler 甲殼厚到劍技彈開。真要打，得有人頂在前面——到時候記得叫我，別只叫劍士。"]});


addNPC({id:"odette",name:"奧黛特",role:"軍需官",fac:"血盟騎士團",
  x:31.5,z:13.2,yaw:3.14,mode:"read",weapon:"ledger",
  look:mix(KOB,{hair:0x3a2a4a,longHair:true,skin:kernel.SKIN[3],cape:null,gloves:0x333a44,eyes:0x4a2e5e,glasses:true,seed:61}),
  greet:"領用要登記，名字跟用途。",
  lines:[
   "回復結晶、解毒結晶、乾糧、修理素材——都在帳上。攻略組的人可以領，但每一顆都要有去向，這是總部的規矩。",
   "帕尼補給線的貨佔了倉庫三成。神聖龍聯合嘴上跟我們較勁，冬天照樣訂格朗札姆的重鍛鋼，訂單還加急。",
   "你旁邊那排結晶箱，登記過了，自己拿一份。別貪心，米洛搬一趟要走半座城。",
   "還有——水晶錠不收購。那東西進了軍需帳，我解釋不了來源。你拿去琳達斯。"],
  onEnd:"supply"});


addNPC({id:"milo",name:"米洛",role:"後勤 · 搬運中",fac:"血盟騎士團",
  x:24,z:12,yaw:-1.57,mode:"carry",carryCrate:true,pace:1.9,
  look:{coat:0x8a7a5e,trim:0xa51f1c,plate:false,hair:0x2e2014,skin:kernel.SKIN[2],cap:0x5a4a34,pants:0x4a4034,style:"porter",eyes:0x4a3520,seed:121},
  route:[[28.5,13.5,2.5],[14,13,0.5],[-8,14.5,0.5],[-12,16.5,3],[-8,14.5,0.5],[14,13,0.5]],
  greet:"借過借過——這箱是結晶！",
  lines:[
   "倉庫到商隊，商隊到倉庫，一天十幾趟。大家都說後勤輕鬆，你來抱抱看這箱重鍛鋼。",
   "嘉蓮的車裝滿就上帕尼。樓上那村子我去過一次，岩壁、木門、還有棵大到不像話的樹。村民不錯，就是神聖龍的人眼睛長在頭頂。",
   "欸，你要是接了護衛，幫我帶句話給帕尼的石匠：他訂的鑿子在第三箱，別再寫信催了。"]});


addNPC({id:"jialian",name:"嘉蓮",role:"商隊領隊 · 格朗札姆⇄帕尼",fac:"商隊",
  x:-11.2,z:11.8,yaw:0.9,mode:"idle",weapon:"ledger",
  look:{coat:0x6a3a2e,trim:0xd8a84e,plate:false,hair:0x1e1410,longHair:true,skin:kernel.SKIN[1],
    cape:0x4a2c20,sash:0xd8a84e,pants:0x3a2c22,scarf:0xd8a84e,style:"merchant",eyes:0x6a4a1e,seed:81},
  route:[[-11.2,11.8,8],[-15.5,15.5,4],[-9.5,13.5,4]],
  greet:"要上帕尼？先看路線圖。",
  lines:[
   "嘉蓮，跑格朗札姆到帕尼這條補給線的。重鍛鋼、結晶、乾糧上去，藥草、木材和帕尼的石材下來——兩大公會再怎麼較勁，貨還是要流動。",
   "路線圖在旁邊：轉移門出發，過神聖龍的盤查哨，再上 56 層。聽起來簡單？帕尼外圍那隻 Geocrawler 還在，夜裡的古道沒人敢獨行，我的護衛缺額就是這樣來的。",
   "委託是這樣：你先在城裡把補給確認好——軍需官奧黛特那裡領結晶、看一眼公告欄的前線情報——然後從轉移門跟車上帕尼。報酬到村裡結，神聖龍的人若刁難你，報我的名字。",
   "別小看盤查哨的凡斯。他查貨是假，查血盟最近的動向是真。你什麼都不知道，反而最安全。"],
  onEnd:"quest"});


addNPC({id:"vance",name:"凡斯",role:"神聖龍聯合 · 盤查官",fac:"神聖龍聯合",
  x:-14,z:-8.6,yaw:0,mode:"read",weapon:"ledger",
  look:mix(DDA,{hair:0x1c2230,skin:kernel.SKIN[3],scale:1.03,eyes:0x22345a,hairStyle:"slick",seed:71}),
  greet:"56 層的貨，都要過我的眼。",
  lines:[
   "神聖龍聯合駐格朗札姆盤查哨。所有上帕尼的貨物與人員，先登記，後放行——這是兩公會協議，血盟的副官也簽了字。",
   "總部設在高一層是戰略考量，跟面子無關。你笑什麼？……下一個問題。",
   "帕尼不是你們想的那種鄉下村子。岩村易守難攻，巨樹古道是整層的命脈，Geocrawler 的威脅我們自己會處理——不需要血盟的「好意」。",
   "不過……商隊護衛若是你，我可以少查兩箱。嘉蓮的人，手腳一向乾淨。這句話別寫進任何報告。"],
  onEnd:"dda"});


addNPC({id:"brock",name:"布洛克",role:"重鍛鋼鍛造師",fac:"鍛爐巷",
  x:-30.2,z:15.6,yaw:2.6,mode:"smith",weapon:"hammer",
  look:{coat:0x4a3a2c,trim:0x8c5a2e,plate:false,hair:0x2a1c10,beard:0x3a2a18,skin:kernel.SKIN[2],
    scale:1.08,pants:0x33291e,gloves:0x5a4030,coatSkirt:false,style:"smith",eyes:0x4a2e18,seed:91},
  greet:"火正旺，長話短說！",
  lines:[
   "格朗札姆重鍛鋼，全艾恩葛朗特最硬的量產鋼。血盟的制式劍、城牆的鋼帶、你腳下的排水溝蓋，都是這爐子出去的。",
   "水晶錠？哈。那是白龍肚子裡出來的寶貝，我這爐子燒不動它，燒得動也不敢——大師級鍛造師才配碰，48 層琳達斯去找。",
   "聽說有把白劍就是水晶錠打的，跟黑劍成對。傳聞歸傳聞，我只信我錘子底下的東西。",
   "劍鈍了就放著，我順手幫你過一下火。攻略組的不收錢，活著回來就是廣告。"],
  onEnd:"forge"});


addNPC({id:"emma",name:"艾瑪",role:"鋼鐵旅店 · 老闆娘",fac:"圈內生活區",
  x:6,z:20.5,yaw:-0.6,mode:"idle",
  look:{coat:0x7a4a5a,trim:0xe8dcc2,plate:false,hair:0x6a4030,longHair:true,skin:kernel.SKIN[3],
    pants:0x4a3440,sash:0xe8dcc2,style:"dress",hairStyle:"bun",eyes:0x5a4030,seed:101},
  route:[[6,20.5,6],[-4,18,4],[-8.5,7,3],[4,14.5,4],[12,19,5]],
  greet:"住店還是吃飯？都先進來暖暖。",
  lines:[
   "鋼鐵旅店，圈內生活區的老字號。攻略組清晨出征、深夜回來維護裝備，我的廚房就沒真正熄過火。",
   "生活玩家都說 55 層冷。冷是冷，但治安是全塔數一數二——血盟總部在這，誰敢鬧事？樓上帕尼的村民冬天還下來我這裡長租呢。",
   "小道消息免費送：副團長以前常在總部落地窗前開會到深夜，半圓桌、紅底聖十字旗——我送過宵夜，親眼見的。現在嘛……前線忙，窗都是暗的。",
   "要上帕尼的話，先在我這吃飽。嘉蓮的車不等人，但我的燉肉值得你早起。"]});


addNPC({id:"yuri",name:"悠里",role:"偵察兵 · 剛回城",fac:"攻略組",
  x:-39.5,z:8.5,yaw:1.2,mode:"shiver",weapon:"sword",
  look:{coat:0x3e4c58,trim:0x9fc4d8,armor:0x7d8b96,hair:0x24303c,ponytail:true,skin:kernel.SKIN[3],
    hood:0x3a4a58,cape:0x2a3640,pants:0x2c333c,style:"scout",eyes:0x2e5a6a,seed:111},
  route:[[-39.5,8.5,10],[-34,12,5],[-38,6,6]],
  greet:"冷、冷死了……西山不是人去的。",
  lines:[
   "剛從西山回來。水晶柱群漂亮是漂亮，凍骨（Frozen Bone）也是真的——牠們聽聲音，雪地裡衝刺等於自報家門。",
   "龍巢深坑有反水晶力場，轉移結晶在裡面不能用。掉下去就只能等白龍回來……這不是我編的，是前輩用一夜換來的情報。",
   "白天牠睡得很沉，採水晶錠要輕手輕腳。夜裡？夜裡那是牠的主場，冰凍吐息掃過來，盾都結霜。",
   "我先去浴場了。西北邊那間，雪原回來的人都去那報到。"]});


/* ---- 人口填充（2026-12-23）：巡邏隊/商隊搬運/路人，既有 figure 換裝 ---- */
addNPC({id:"patrol1",name:"巡邏兵・凱",role:"血盟騎士團 · 大道巡邏",fac:"血盟騎士團",
  x:-30,z:6,yaw:1.57,mode:"guard",weapon:"spear",shield:[0xe8e2d4,0xa51f1c],pace:1.7,
  look:mix(KOB,{helm:true,skin:kernel.SKIN[0],scale:1.03,hair:0x3a2c1c,eyes:0x3a2c1c,seed:201}),
  route:[[-34,6,2],[30,6,2],[30,9.5,1],[-34,9.5,2]],
  greet:"大道巡邏中，閒人靠邊。",
  lines:["巡邏路線從西門到東門，一天八趟。格朗札姆的治安，就是這樣走出來的。",
   "夜裡大道歸我們管。商隊敢走夜路去帕尼，一半是因為君主倒了，一半是因為我們在巡。"]});
addNPC({id:"patrol2",name:"巡邏兵・凜",role:"血盟騎士團 · 大道巡邏",fac:"血盟騎士團",
  x:26,z:9.5,yaw:-1.57,mode:"guard",weapon:"sword",pace:1.7,
  look:mix(KOB,{hair:0x24304a,ponytail:true,skin:kernel.SKIN[3],eyes:0x2e4a6e,seed:203}),
  route:[[30,9.5,2],[-34,9.5,2],[-34,6,1],[30,6,2]],
  greet:"巡邏中。有事找東門守衛妮雅。",
  lines:["跟凱錯開半條大道巡邏，這樣整條路隨時有人看著。",
   "訓練場的里歐說他想跟巡邏隊，教官說先把第三劍練好再說。"]});
addNPC({id:"porter1",name:"搬運工・阿石",role:"商隊 · 搬運",fac:"商隊",
  x:-16,z:13,yaw:1.57,mode:"carry",carryCrate:true,pace:1.85,
  look:{coat:0x7a6a4e,trim:0x2c4a7e,plate:false,hair:0x1e1410,skin:kernel.SKIN[1],cap:0x4a3a2c,pants:0x3e362a,style:"porter",eyes:0x3a2c1c,seed:211},
  route:[[-16,13,2],[8,12.5,1],[18,13.5,3],[8,12.5,1]],
  greet:"借過，這箱是上帕尼的貨。",
  lines:["嘉蓮的貨一箱接一箱，我們搬運的腿都快不是自己的了。",
   "重鍛鋼、乾糧、結晶——上帕尼的貨比下來的多，樓上那村子冬天難熬。"]});
addNPC({id:"porter2",name:"搬運工・小滿",role:"商隊 · 搬運",fac:"商隊",
  x:14,z:15,yaw:-1.57,mode:"carry",carryCrate:true,pace:1.8,
  look:{coat:0x8a5a3a,trim:0xd8a84e,plate:false,hair:0x4a2c1c,ponytail:true,skin:kernel.SKIN[3],pants:0x4a3a30,style:"porter",eyes:0x5a3a1e,seed:213},
  route:[[18,13.5,2],[-14,14,2],[-18,12,3],[-14,14,1]],
  greet:"小心腳下，箱子很重！",
  lines:["米洛一天搬十幾趟，我跟他比賽，輸的請食堂燉肉。",
   "等存夠柯爾，我想買把自己的劍，不用再搬箱子了。"]});
addNPC({id:"citizen1",name:"居民・老周",role:"圈內生活區 · 居民",fac:"居民",
  x:-6,z:22,yaw:0.6,mode:"idle",pace:1.25,
  look:{coat:0x5a6258,trim:0xc8b898,plate:false,hair:0x8a8d90,beard:0x7a7d80,old:true,skin:kernel.SKIN[1],pants:0x3c4038,style:"porter",eyes:0x4a4a42,seed:221},
  route:[[-6,22,9],[4,24,7],[-12,18,8],[0,16,6]],
  greet:"今天的風，帶著鍛爐味啊。",
  lines:["我在格朗札姆住了大半輩子——我是說，在這層待得夠久了。鋼鐵塔的影子，就是這座城的鐘。",
   "年輕人都想上前線。活著回來的人，都先去艾瑪那裡吃一碗燉肉。"]});
addNPC({id:"citizen2",name:"居民・芽衣",role:"圈內生活區 · 居民",fac:"居民",
  x:10,z:21,yaw:-0.8,mode:"idle",pace:1.4,
  look:{coat:0x7a5a6e,trim:0xe8dcc2,plate:false,hair:0x2a1c24,longHair:true,skin:kernel.SKIN[3],pants:0x46384a,sash:0xe8dcc2,style:"dress",eyes:0x4a2e4e,seed:223},
  route:[[10,21,7],[-2,23,6],[6,17,8],[14,19,5]],
  greet:"要去旅店嗎？艾瑪姐的燉肉快好了。",
  lines:["鋼鐵旅店幫工，順便在廣場買菜。格朗札姆的日常，就是鍛爐聲和巡邏隊的腳步聲。",
   "帕尼的村民冬天會下來長租，他們說樓上的風更冷。我是不信的。"]});
addNPC({id:"apprentice",name:"學徒・鐵生",role:"鍛爐巷 · 鍛造學徒",fac:"鍛爐巷",
  x:-27,z:17,yaw:2.2,mode:"carry",carryCrate:true,pace:1.6,
  look:{coat:0x4e3e30,trim:0x8c5a2e,plate:false,hair:0x1c120a,skin:kernel.SKIN[2],gloves:0x5a4030,pants:0x33291e,style:"smith",eyes:0x3a2412,seed:231},
  route:[[-27,17,3],[-33,13,2],[-24,12,4],[-30,16,2]],
  greet:"師傅說，搬鋼也是修行。",
  lines:["布洛克師傅的學徒。每天搬鋼、拉風箱、挨罵，偶爾能摸到錘子。",
   "重鍛鋼的火候看顏色，師傅說我還差三年。三年就三年，我等得起。"]});
addNPC({id:"dda_patrol",name:"盤查哨兵・洛",role:"神聖龍聯合 · 盤查哨",fac:"神聖龍聯合",
  x:-17,z:-6,yaw:0.4,mode:"guard",weapon:"spear",shield:[0x2c4066,0xc8d6ea],pace:1.5,
  look:mix(DDA,{helm:true,skin:kernel.SKIN[0],scale:1.04,hair:0x1c2230,eyes:0x22345a,seed:241}),
  route:[[-17,-6,6],[-11,-11,5],[-18,-12,6]],
  greet:"盤查哨。貨物登記，謝謝配合。",
  lines:["凡斯長官的副手。查貨是工作，查動向……那是長官的事，我只管箱子。",
   "血盟的巡邏隊跟我們錯開走，兩邊都省事。這叫默契，不叫交情。"]});

/* NPC brain */
chatLines = [
 ["聽說帕尼那隻 Geocrawler 又靠近古道了。","嘉蓮的車明天還照走？膽子真大。"],
 ["西牆的風昨晚把旗繩吹斷一條。","格朗札姆的冬天從不缺席。"],
 ["軍需帳又被奧黛特退回來了。","她連團長的簽名都敢退。"],
 ["神聖龍那個盤查官今天查了三遍。","查貨是假，探聽是真。"],
 ["訓練場的假人又少一顆頭。","里歐乾的吧，第三劍永遠同角度。"],
 ["峽谷的鑄鐵蠍越來越靠近東門了。","妮雅說慢慢走就沒事。"],
 ["水晶錠的行情又漲了。","琳達斯那邊搶瘋了。"],
 ["總部的窗昨晚亮了一盞。","前線有消息了？別亂猜。"]];
}
