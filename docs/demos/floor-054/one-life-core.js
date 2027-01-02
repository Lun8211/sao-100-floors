// MIT · ai_assisted: true · human_reviewed: true
// 一命挑戰（試驗，只在 ?onelife=1）的帳本規則。純函式，不碰 DOM、儲存或共用存檔。
// 一趟屬於送出 start 的那個頁面。重讀後的頁面只能放棄它，不能接著玩。
export const DB='laurel-054-one-life-v1',STORE='night',KEY='ledger';
const STAGES=['idle','live','retired','defeated','cleared','abandoned'];
const ENDS={defeat:'defeated',abandon:'abandoned',retire:'retired',clear:'cleared'};
export const TROPHIES=['pressed-petal','moon-clasp','post-pin'];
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
