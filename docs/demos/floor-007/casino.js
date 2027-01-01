// Floor 007 deterministic commissions, prediction lots and opponent tell hints.
// Original anchors are limited to eternal summer, Volupta, the arena and intel
// competition. Betting, payout, chip purchase, rake and winning-faction
// treasury mechanics are removed: prediction only records a judgement, and a
// tell hint only reveals an observation without changing win probability.
// Deterministic total is 1900; with the 500 starting balance this covers the
// 2300 fire-gear set with 100 left. A legacy in-progress blackjack hand is
// cleared on restore and its already-deducted stake refunded exactly once.
// Faction-ruling flags keep their old state; no replacement trigger is added.
export const PREDICTION_LOTS=[
  {id:'ping',name:'平潮籤',p:.65,tell:'巨蟹甲殼先沉後抬，鐵盤升起前會有短促敲擊聲。'},
  {id:'zhang',name:'漲潮籤',p:.45,tell:'鬣犬繞後前耳尖先抖，濕砂會讓牠的轉向慢半拍。'},
  {id:'an',name:'暗潮籤',p:.25,tell:'籠門鐵鏈聲先密後疏，混戰開局的先手藏在第二聲之後。'}];
export const LOTS=PREDICTION_LOTS; // read-only compatibility; no odds/payout fields
export const GEAR=[{id:'cloak',name:'抗火披風',price:800},{id:'cloak_tribra',name:'耐熱披風・特里布拉製',price:0,hidden:true},{id:'sword',name:'破勢劍',price:1500},{id:'crystal',name:'回復水晶',price:300}];
export const DETERMINISTIC=[
  {id:'tutorial',name:'潮汐教學委託',amount:100,hint:'可直接領取'},
  {id:'chamber',name:'密室查扣',amount:300,hint:'密室查扣積分箱後自動入帳'},
  {id:'arena_quest',name:'鬥技場委託',amount:400,hint:'首次完成預測三籤'},
  {id:'explore',name:'驛站探索',amount:300,hint:'探索山路驛站與骸骨草原共 6 處後可領'},
  {id:'life',name:'生活技能委託',amount:300,hint:'完成生活技能烹調後可領'},
  {id:'broker',name:'情報販子委託',amount:300,hint:'完成灰帽情報互動一次'},
  {id:'tribula',name:'特里布拉傳聞',amount:200,hint:'記錄五處傳聞（每處 40）'}]; // total 1900
export const INFO_COST=10, DAILY_INFO_CAP=10, DAILY_LABOUR=300;
export const SAVE_KEY='floor007-casino-v1';
export function predictionRating(lot){ return Math.round((lot?.p??0)*100); }
export function localDateStr(d=new Date()){
  const p=n=>String(n).padStart(2,'0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; }
export function trapTabTarget(focusables,active,shiftKey){
  if(!focusables||!focusables.length) return null;
  const i=focusables.indexOf(active);
  if(i===-1) return shiftKey?focusables[focusables.length-1]:focusables[0];
  if(shiftKey&&i===0) return focusables[focusables.length-1];
  if(!shiftKey&&i===focusables.length-1) return focusables[0];
  return null; }
function defaultStorage(){ try{ return typeof localStorage!=='undefined'?localStorage:null; }catch{ return null; } }
export function createCasino({getChips,onChips,onStatus,grantGear,onBroker,onPredictionComplete,canClaim,storage=defaultStorage(),now=()=>Date.now(),startingChips=500,balanceAuthority='casino'}={}){
 let tellHint=null,infoUsed=0,owned=new Set(),claimed=new Set(),unlocked=new Set(),lastKnown=null,labourDate=null;
 let predictionLot=null,predictionDate=null,predictionDone=false;
 const todayStr=()=>localDateStr(new Date(now()));
 let saveDate=todayStr();
 const chipsNow=()=>{ const c=typeof getChips==='function'?getChips():0; return Number.isFinite(c)?c:0; };
 function save(){ const balance=chipsNow(); lastKnown=balance; if(!storage)return;
   try{ storage.setItem(SAVE_KEY,JSON.stringify({date:saveDate,tellHint,infoUsed,owned:[...owned],claimed:[...claimed],unlocked:[...unlocked],labourDate,predictionLot,predictionDate,predictionDone,balance,savedAt:now()})); }catch{} }
 const pay=d=>{ if(onChips)onChips(d); save(); };
 function syncBalance(){ checkDaily(); save(); return chipsNow(); }
 function checkDaily(){ const t=todayStr(); if(t===saveDate)return false;
   saveDate=t; infoUsed=0; tellHint=null; save(); return true; }
 function adoptExternal(){ if(lastKnown!==null&&chipsNow()!==lastKnown) save(); }
 function beginOp(){ checkDaily(); adoptExternal(); }
 function restore(){ let s=null;
   if(storage){ try{ s=JSON.parse(storage.getItem(SAVE_KEY)||'null'); }catch{} }
   if(!s){ save(); return; }
   owned=new Set((s.owned||[]).filter(id=>GEAR.some(g=>g.id===id)));
   claimed=new Set((s.claimed||[]).filter(id=>DETERMINISTIC.some(x=>x.id===id)));
   unlocked=new Set((s.unlocked||[]).filter(id=>DETERMINISTIC.some(x=>x.id===id)));
   if(s.date===saveDate){ infoUsed=Math.max(0,Math.min(DAILY_INFO_CAP,Number.isFinite(s.infoUsed)?s.infoUsed:0));
     tellHint=typeof s.tellHint==='string'?s.tellHint:null; }
   labourDate=typeof s.labourDate==='string'?s.labourDate:null;
   predictionLot=PREDICTION_LOTS.some(l=>l.id===s.predictionLot)?s.predictionLot:null;
   predictionDate=typeof s.predictionDate==='string'?s.predictionDate:null;
   predictionDone=Boolean(s.predictionDone)||unlocked.has('arena_quest')||claimed.has('arena_quest');
   const legacyBet=s.bjHand&&Number.isFinite(s.bjHand.bet)?Math.max(0,Math.floor(s.bjHand.bet)):0;
   let hostRestored=false;
   if(Number.isFinite(s.balance)){
     const hostBal=chipsNow();
     hostRestored=balanceAuthority==='host'
       ||(Number.isFinite(startingChips)&&hostBal!==startingChips&&hostBal!==s.balance);
     if(hostRestored) save();
     else if(hostBal!==s.balance) pay(s.balance-hostBal);
     else save();
   } else save();
   // Host-authoritative balance is already reconciled by the host; refunding
   // the legacy stake again here would double-pay it.
   if(legacyBet>0&&!hostRestored) pay(legacyBet);
   owned.forEach(id=>{ try{ grantGear&&grantGear(id); }catch{} }); }
 restore();
 function resetSave(){ tellHint=null;infoUsed=0;labourDate=null;owned=new Set();claimed=new Set();unlocked=new Set();
   predictionLot=null;predictionDate=null;predictionDone=false;saveDate=todayStr();lastKnown=chipsNow();
   if(storage){ try{storage.removeItem(SAVE_KEY);}catch{} } }
 function unlockClaim(id){ beginOp(); if(!DETERMINISTIC.some(x=>x.id===id))return false;
   unlocked.add(id); save(); return true; }
 function claimUnlocked(id){
   if(unlocked.has(id)) return true;
   if(typeof canClaim==='function'){ try{ return Boolean(canClaim(id)); }catch{ return false; } }
   return false; }
 function reachableDeterministic(){ return DETERMINISTIC.filter(x=>claimUnlocked(x.id)).reduce((a,x)=>a+x.amount,0); }
 function buyTellHint(){ beginOp();
   if(infoUsed>=DAILY_INFO_CAP) return {ok:false,msg:'今日前搖提示已達上限，明日再來。'};
   if(chipsNow()<INFO_COST) return {ok:false,msg:'積分不足買前搖提示。'};
   const lot=PREDICTION_LOTS[infoUsed%PREDICTION_LOTS.length]; infoUsed++; tellHint=lot.tell; pay(-INFO_COST);
   return {ok:true,lot:lot.id,hint:tellHint,msg:`對手前搖提示：${tellHint}（不改勝率）`}; }
 function registerPrediction(lotId){ beginOp(); const lot=PREDICTION_LOTS.find(l=>l.id===lotId);
   if(!lot) return {ok:false,msg:'先選一支預測籤。'};
   if(predictionDate===saveDate) return {ok:false,already:true,lot:predictionLot,msg:'今日預測已登記；不扣資源，也不另發每日獎勵。'};
   predictionLot=lot.id; predictionDate=saveDate;
   const first=!predictionDone; predictionDone=true;
   if(first){ unlocked.add('arena_quest'); save(); try{ onPredictionComplete&&onPredictionComplete(lot.id); }catch{} }
   else save();
   return {ok:true,first,lot:lot.id,msg:first?`已登記${lot.name}；鬥技場委託 +400 已解鎖領取。`:`已登記${lot.name}；不扣資源、不派彩。`}; }
 function claimDeterministic(id){ beginOp(); const s=DETERMINISTIC.find(x=>x.id===id);
   if(!s||claimed.has(id))return{ok:false,msg:'已領或不存在。'};
   if(!claimUnlocked(id))return{ok:false,locked:true,msg:`${s.name}尚未解鎖，先完成對應委託。`};
   claimed.add(id); pay(s.amount);
   return {ok:true,amount:s.amount,msg:`${s.name} +${s.amount} VC（確定收入，目前可達 ${reachableDeterministic()}／總額 1900）。`}; }
 function buyGear(id){ beginOp(); const g=GEAR.find(x=>x.id===id);
   if(!g||g.hidden||owned.has(id))return{ok:false,msg:'已持有或不存在。'};
   if(chipsNow()<g.price)return{ok:false,msg:`${g.name}需要 ${g.price} VC。`};
   owned.add(id); pay(-g.price); try{ grantGear&&grantGear(id); }catch{}
   return {ok:true,msg:`兌換${g.name}。`,bossReady:(owned.has('cloak')||owned.has('cloak_tribra'))&&owned.has('sword')}; }
 function claimLabour(){ beginOp();
   if(labourDate===saveDate) return {ok:false,msg:'今日搬貨勞務已領 300 VC，明日再來。'};
   labourDate=saveDate; pay(DAILY_LABOUR);
   return {ok:true,amount:DAILY_LABOUR,msg:`搬貨勞務完成 +${DAILY_LABOUR} VC（每日上限，明日再來）。`}; }
 let panel=null,backdrop=null,onKey=null,prevFocus=null;
 function closePanel(restoreFocus=true){ if(onKey&&typeof document!=='undefined'){document.removeEventListener('keydown',onKey,true);onKey=null;}
   backdrop?.remove(); backdrop=null; panel?.remove(); panel=null;
   if(restoreFocus){ if(prevFocus&&prevFocus.isConnected!==false){ try{ prevFocus.focus(); }catch{} } prevFocus=null; } }
 function isOpen(){ return Boolean(panel&&panel.isConnected!==false); }
 function togglePanel(){ if(isOpen())closePanel(); else openPanel(); }
 function openPanel(){ if(typeof document==='undefined')return;
   beginOp(); document.exitPointerLock?.();
   const active=document.activeElement;
   if(active&&!(panel&&panel.contains(active))) prevFocus=active;
   closePanel(false);
   document.querySelector('#casinoPanel')?.remove(); document.querySelector('#casinoBackdrop')?.remove();
   backdrop=document.createElement('div'); backdrop.id='casinoBackdrop';
   backdrop.style.cssText='position:fixed;inset:0;z-index:59;background:rgba(6,14,12,.18)';
   backdrop.onclick=()=>closePanel(); document.body.append(backdrop);
   const p=document.createElement('section'); p.id='casinoPanel'; panel=p;
   p.setAttribute('role','dialog'); p.setAttribute('aria-modal','true'); p.setAttribute('aria-label','沃爾普塔委託與情報');
   p.style.cssText='position:fixed;top:calc(64px + env(safe-area-inset-top));right:12px;left:auto;bottom:auto;width:min(400px,calc(100vw - 24px));box-sizing:border-box;z-index:60;background:#10201cee;color:#f4f3d6;border-radius:16px;padding:0 16px 16px;max-height:calc(100dvh - 140px);overflow:auto;pointer-events:auto;touch-action:pan-y;overscroll-behavior:contain;-webkit-overflow-scrolling:touch';
   p.innerHTML=`<style>#casinoPanel button{min-height:44px;padding:8px 12px;margin:4px;touch-action:manipulation}#casinoPanel button[aria-pressed="true"]{outline:3px solid #ffd60a;font-weight:700}#casinoPanel button:disabled{opacity:.45}#casinoPanel button:focus-visible{outline:3px solid #7be0a3;outline-offset:2px}</style><div style="position:sticky;top:0;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:12px;background:#10201c;padding:12px 0"><h2 style="margin:0">🏮 沃爾普塔委託與情報</h2><button id="cCloseTop" type="button" aria-label="關閉面板" style="flex:0 0 auto;font-weight:700">✕ 關閉</button></div><p>競技積分 <b id="cBal">${chipsNow()}</b> VC｜確定收入目前可達 ${reachableDeterministic()}／總額 1900｜抗火套裝 2300（回復水晶另計 300）</p><p>預測三籤只登記判讀：不下注、不扣資源、不派彩。首次完成解鎖鬥技場委託 +400；每日登記不另發獎勵。遊戲幣僅供遊戲內使用，不可兌換現金或實體獎品。</p>
   <div>${PREDICTION_LOTS.map(l=>`<button data-lot="${l.id}" aria-pressed="false">${l.name}・判讀評級 ${predictionRating(l)}</button>`).join('')}</div>
   <p><button id="cPrediction" type="button">登記預測</button><button id="cTell" type="button">買前搖提示 ${INFO_COST} VC</button><button id="cClose" type="button">關閉</button></p>
   <p id="cMsg">先選一支預測籤，再登記；前搖提示只揭露觀察線索，不改勝率。</p>
   <h3>確定收入（目前可達 ${reachableDeterministic()} VC；完成對應委託後解鎖）</h3>${DETERMINISTIC.map(s=>`<button data-claim="${s.id}">${s.name} +${s.amount}</button>`).join('')}
   <h3>🕵️ 情報販子</h3><button id="cBroker" type="button">🕵️ 找情報販子</button><h3>🏆 競技積分櫃</h3>${GEAR.filter(g=>!g.hidden).map(g=>`<button data-gear="${g.id}">${g.name} ${g.price}</button>`).join('')}<p id="cGate">${(owned.has('cloak')||owned.has('cloak_tribra'))&&owned.has('sword')?'✅ 抗火裝集齊，可挑戰火龍。':'未集齊抗火裝，Boss 打不贏。'}</p>`;
   document.body.append(p); let selectedLot=null;
   const msg=t=>{p.querySelector('#cMsg').textContent=t;p.querySelector('#cBal').textContent=chipsNow();onStatus&&onStatus(t);refresh();};
   const refresh=()=>{ p.querySelector('#cBal').textContent=chipsNow();
     p.querySelectorAll('[data-lot]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lot===selectedLot)));
     p.querySelectorAll('[data-claim]').forEach(b=>{const item=DETERMINISTIC.find(s=>s.id===b.dataset.claim),done=claimed.has(item.id),locked=!done&&!claimUnlocked(item.id);b.disabled=done||locked;b.textContent=`${item.name} +${item.amount}${done?'（已領）':locked?`（未解鎖：${item.hint}）`:''}`;});
     p.querySelectorAll('[data-gear]').forEach(b=>{b.disabled=owned.has(b.dataset.gear);});
     const ae=document.activeElement;
     if(ae&&p.contains(ae)&&ae.disabled) p.querySelector('#cCloseTop')?.focus(); };
   p.querySelectorAll('[data-lot]').forEach(b=>b.onclick=()=>{selectedLot=b.dataset.lot;refresh();});
   p.querySelector('#cPrediction').onclick=()=>{ if(!selectedLot){msg('先選一支預測籤，再登記。');return;} msg(registerPrediction(selectedLot).msg); };
   p.querySelector('#cTell').onclick=()=>msg(buyTellHint().msg);
   p.querySelectorAll('[data-claim]').forEach(b=>b.onclick=()=>msg(claimDeterministic(b.dataset.claim).msg));
   p.querySelectorAll('[data-gear]').forEach(b=>b.onclick=()=>{const r=buyGear(b.dataset.gear);msg(r.msg);if(r.bossReady)p.querySelector('#cGate').textContent='✅ 抗火裝集齊，可挑戰火龍。';});
   p.querySelector('#cBroker').onclick=()=>{ closePanel(); onBroker&&onBroker(); };
   p.querySelector('#cClose').onclick=()=>closePanel();
   p.querySelector('#cCloseTop').onclick=()=>closePanel();
   const focusables=()=>[...p.querySelectorAll('button:not(:disabled),[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])')];
   onKey=e=>{ if(!isOpen())return;
     if(e.key==='Escape'){ e.preventDefault?.(); e.stopPropagation?.(); closePanel(); }
     else if(e.key==='Tab'){ const target=trapTabTarget(focusables(),document.activeElement,e.shiftKey);
       if(target){ e.preventDefault?.(); e.stopPropagation?.(); target.focus(); } } };
   document.addEventListener('keydown',onKey,true); refresh(); p.querySelector('#cCloseTop').focus(); }
 return {buyTellHint,registerPrediction,claimDeterministic,unlockClaim,buyGear,claimLabour,syncBalance,openPanel,closePanel,togglePanel,isOpen,resetSave,
   getState:()=>{ checkDaily(); return {tellHint,infoUsed,predictionLot,predictionDate,predictionDone,owned:[...owned],claimed:[...claimed],unlocked:[...unlocked],
     locked:DETERMINISTIC.filter(s=>!claimed.has(s.id)&&!claimUnlocked(s.id)).map(s=>s.id),
     balance:chipsNow(),date:saveDate,labourClaimedToday:labourDate===saveDate,reachableDeterministic:reachableDeterministic()}; }};
}
