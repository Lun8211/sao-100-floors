// MIT · ai_assisted: true · human_reviewed: true
// 一命挑戰（試驗，只在 ?onelife=1）的帳本規則。純函式，不碰 DOM、儲存或共用存檔。
// 一趟屬於送出 start 的那個頁面。重讀後的頁面只能放棄它，不能接著玩。
export const DB='laurel-054-one-life-v1',STORE='night',KEY='ledger';
const STAGES=['idle','live','retired','defeated','cleared','abandoned'];
const ENDS={defeat:'defeated',abandon:'abandoned',retire:'retired',clear:'cleared'};
export const TROPHIES=['pressed-petal','moon-clasp','post-pin'];
// 三件收藏與本趟見證的名稱。門前摘要與結算用同一組字。
export const ITEMS={'pressed-petal':['桂花壓片','Pressed osmanthus'],'moon-clasp':['月痕鱗扣','Moon-scale clasp'],'post-pin':['折槍柱針','Broken-spear pin']};
export const FINDS={beetle:['花庭甲殼間的桂花','the osmanthus from a beetle’s shell'],elite:['月痕鱗','a moon scale'],hook:['柱角崩下的槍尖','the spear chip from the post']};
// 一趟裡見證的三件事：識破直撲並擊破花庭甲、擊破月痕甲、誘鉤入柱。
const EVENTS=['beetle','elite','hook'],PLACES={retire:['gate','doors'],clear:['boss']};
const count=n=>Number.isSafeInteger(n)&&n>=0;

export const initial=()=>({schema:1,serial:0,rev:0,stage:'idle',shards:0,trophies:[],first:{}});

// 看不懂的帳本（壞檔、較新的格式）一律拒絕，絕不覆寫。
const record=v=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype;
function validFirst(a){
  if(!('first' in a))return true; // Earlier schema 1 records did not keep the first location.
  return record(a.first)&&Object.entries(a.first).every(([id,v])=>
    a.trophies.includes(id)&&record(v)&&count(v.serial)&&v.serial>0&&v.serial<=a.serial&&
    (v.at==='boss'||id!=='post-pin'&&PLACES.retire.includes(v.at)));
}
export function check(a){
  if(!record(a)||a.schema!==1||!count(a.rev)||!count(a.serial)||!STAGES.includes(a.stage)||
    (a.stage==='idle')!==(a.serial===0)||!count(a.shards)||a.shards>3||!Array.isArray(a.trophies)||
    a.trophies.length>TROPHIES.length||[...a.trophies].some((t,i)=>!TROPHIES.includes(t)||a.trophies.indexOf(t)!==i)||
    a.trophies.includes('moon-clasp')&&a.shards||
    'direct' in a&&(a.stage!=='live'||typeof a.direct!=='boolean')||
    !validFirst(a))throw Error('unknown-or-corrupt');
  return a;
}

// 每個指令帶著送出者看到的 rev 與 serial。帳本已被別的頁面推進就拒絕（stale）。
export function step(old,cmd){
  check(old);
  if(old.rev!==cmd.rev||old.serial!==cmd.serial)throw Error('stale');
  // Reserve room for the terminal write before accepting a new run.
  if(!count(old.rev+1)||cmd.type==='start'&&(!count(old.serial+1)||!count(old.rev+2)))throw Error('unknown-or-corrupt');
  const a=structuredClone(old);
  a.rev++;a.first??={};
  if(cmd.type==='start'){
    if(a.stage==='live')throw Error('busy');
    // 月痕鱗扣的成品機率在出發時就定下來。重讀、雙頁或重試都不會再抽，想重抽只能另開一趟。
    if(typeof cmd.roll!=='number'||!(cmd.roll>=0&&cmd.roll<1))throw Error('bad-roll');
    a.serial++;a.stage='live';a.direct=cmd.roll<.1;
    return a;
  }
  if(a.stage!=='live')throw Error('closed');
  if(!Object.hasOwn(ENDS,cmd.type))throw Error('unknown-event');
  a.stage=ENDS[cmd.type];
  const direct=a.direct;delete a.direct;
  const places=PLACES[cmd.type];
  // 倒下與放棄：收藏與鱗片進度不加也不扣。
  if(!places)return a;
  const found=cmd.found;
  if(!Array.isArray(found)||found.some((e,i)=>!EVENTS.includes(e)||found.indexOf(e)!==i))throw Error('bad-events');
  if(!places.includes(cmd.at))throw Error('bad-place');
  // 同一件只留一件，並記下第一次帶回的趟次與地點。
  const award=id=>{if(!a.trophies.includes(id)){a.trophies.push(id);a.first[id]={serial:a.serial,at:cmd.at}}};
  if(found.includes('beetle'))award('pressed-petal');
  if(found.includes('elite')&&!a.trophies.includes('moon-clasp')){
    // 一成直接成品。沒中留一片，已有三片時這一次必成。成品之後不再堆片。
    if(direct||a.shards===3){award('moon-clasp');a.shards=0}else a.shards++;
  }
  // 柱針要這一趟真的誘鉤入柱，而且擊倒阿斯特。撤退帶不走它。
  if(cmd.type==='clear'&&found.includes('hook'))award('post-pin');
  return a;
}

// 同一幀裡死亡與勝利都成立時先判死亡。其餘情況保留先到的那一個。
export const arbitrate=(held,next)=>!held||next.type==='defeat'&&held.type!=='defeat'?next:held;

// 門前、主動放棄、結算都只列「帶回後能改變帳本」的物件。重複品不是損失。
const reward={beetle:'pressed-petal',elite:'moon-clasp',hook:'post-pin'};
const atRisk=(a,found)=>found.filter(e=>!a.trophies.includes(reward[e]));
const names=(risk,i)=>risk.map(e=>FINDS[e][i]).join(i?', ':'、');
export function lossNotice(a,found,confirming){
  const risk=atRisk(a,found);
  if(!risk.length)return found.length?
    ['這趟撿到的都已收藏，不會增加收藏或鱗片。','You already own these keepsakes. These finds add no keepsakes or scales.']:
    confirming?['這一趟還沒有東西可失去。','You have nothing to lose from this run.']:
      ['這一趟空手，沒有失去任何收穫。','You carried nothing, so nothing was lost.'];
  return confirming?['會失去　'+names(risk,0),'You would lose: '+names(risk,1)]:
    ['失去　本趟撿到的'+names(risk,0),'Lost from this run: '+names(risk,1)];
}

// 唯讀摘要，選單（menu）、王房門前（doors）與撤退確認（retreat）共用。回傳逐行的 [中文, English]。
// 身上有什麼、現在帶回會變成什麼、推門後倒下會少什麼，和 step() 的入帳規則逐條對應。
// 只看出發前已入帳的收藏、鱗片數與本趟見證。出發時抽好的 a.direct 不讀也不顯示。
export function outlook(a,found,potions,at){
  const own=id=>a.trophies.includes(id),out=[],risk=atRisk(a,found);
  const carry=(e,zh,en)=>out.push(['・'+FINDS[e][0]+'　'+zh,'· '+FINDS[e][1]+' — '+en]);
  if(found.includes('beetle'))own('pressed-petal')?
    carry('beetle','桂花壓片已經有了，帶回也不會多一枚。','you already own the pressed osmanthus, so it adds nothing.'):
    carry('beetle','帶回就成為桂花壓片。','brought back, it becomes the pressed osmanthus.');
  if(found.includes('elite'))own('moon-clasp')?
    carry('elite','月痕鱗扣已經有了，帶回也不再累積。','you already own the clasp, so no more scales are kept.'):
    a.shards===3?carry('elite','已有三片鱗，這一片帶回必成月痕鱗扣。','you hold three scales, so bringing this one back is certain to make the clasp.'):
    carry('elite','帶回算一份：一成機率直接成扣，沒中留一片（現有 '+a.shards+'／3）。',
      'a return counts once: one in ten makes the clasp, otherwise you keep a scale (you hold '+a.shards+' of 3).');
  if(found.includes('hook'))own('post-pin')?
    carry('hook','折槍柱針已經有了，不會多一枚。','you already own the broken-spear pin, so it adds nothing.'):
    carry('hook','擊倒阿斯特才帶得走。','it leaves with you only if you defeat Aster.');
  out.unshift(out.length?['身上有（還沒帶回）','You carry (not yet brought back):']:['身上還沒有這一趟的收穫。','You carry nothing from this run yet.']);
  if(at==='retreat')return out;
  out.push(['藥水　剩 '+potions+' 瓶','Potions left: '+potions]);
  if(at!=='doors')return out;
  out.push(['推門後不能撤退，只能擊倒阿斯特、倒下或放棄。','Past these doors there is no retreat: defeat Aster, fall, or abandon.'],
    risk.length?['倒下或放棄會失去　'+names(risk,0)+'。撤退或擊倒阿斯特才帶得回。',
        'Falling or abandoning loses '+names(risk,1)+'. Retreat now or defeat Aster to keep what you carry.']:
      found.length?['身上的東西帶回也不會變成新收藏，倒下不會再少什麼。','Nothing you carry would become a new keepsake, so a fall costs nothing more.']:
      ['這一趟還沒有東西可失去。以前帶回的收藏不會因倒下減少。','This run has nothing to lose yet. Keepsakes already brought back are never removed by a fall.'],
    TROPHIES.every(own)?['三件收藏都已帶回，這一趟不會再多出新收藏。','All three keepsakes are already yours. This run cannot add a new one.']:
    own('post-pin')?['折槍柱針已經有了，擊倒阿斯特不會多一枚。','You already own the broken-spear pin. Defeating Aster adds no second one.']:
      ['折槍柱針只有門後拿得到：同一趟把阿斯特的鉤誘進柱角，再擊倒牠。','The broken-spear pin is only won beyond these doors: in one run, lure Aster’s hook into a post, then defeat him.']);
  return out;
}
