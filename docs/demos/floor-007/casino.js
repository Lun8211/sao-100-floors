// Floor 007 grand casino system (provisional values, maintainer ruling pending).
// Direction a: deterministic income covers ~74% of gear price; tables are judgement shortcuts.
//
// PR440 review fixes (2026-12-17):
// 1. Chip persistence has ONE entry point. Every casino-initiated balance change
//    goes through pay(), which calls host onChips(delta) and then synchronously
//    save()s the resulting balance. Host-side (external) chip changes must call
//    syncBalance() right after mutating chips; as a safety net, any drift between
//    getChips() and the last persisted balance is adopted (and saved) at the start
//    of the next casino operation, so a forgotten syncBalance() is only lost if
//    the page reloads before any casino interaction.
//    Restore never regresses an externally-restored balance: if the host balance
//    at construction differs from both the saved balance and `startingChips`
//    (the amount the host resets to on reload, 500 in floor-007 index.html), or
//    balanceAuthority:'host' is passed, the host balance is adopted and the save
//    overwritten instead of paying the stale difference back. Otherwise (host
//    reset to startingChips) the saved balance is reconciled via pay(), so
//    claimed income / losses cannot be farmed or erased by refreshing.
// 2. Blackjack deals first: dealBlackjack(bet) deducts, shows the player's cards
//    and the dealer's upcard, then actBlackjack('hit'|'stand') decides. The old
//    one-shot blackjack(bet, action) remains as a deprecated compat shim.
//    An in-progress hand is persisted, so reloading mid-hand does not eat the bet.
// 3. Dice anti-arbitrage (provisional): gold zone shrunk to 0.48-0.52 at x1.7,
//    near zone 0.42-0.58 at x1.05, plus uniform +/-0.10 stop jitter. Perfect-aim
//    expected return is ~0.97 (< 1), so rhythm skill alone cannot farm it.
// 4. Deterministic income is truly locked by default: every entry (tutorial
//    included) needs host wiring via canClaim(id) or unlockClaim(id).
// 5. infoLot is persisted (same local day only).
// 6. Daily reset uses the LOCAL timezone date and is re-checked on every
//    operation, so crossing midnight with the page open resets the caps.
// 7. The panel is a modal with a Tab focus trap, Escape to close, and focus
//    restored to the element that opened it.
export const LOTS=[{id:'ping',name:'平潮',p:.65,odds:1.4},{id:'zhang',name:'漲潮',p:.50,odds:1.9},{id:'an',name:'暗潮',p:.30,odds:3.2}];
export const GEAR=[{id:'cloak',name:'抗火披風',price:800},{id:'cloak_tribra',name:'耐熱披風・特里布拉製',price:0,hidden:true},{id:'sword',name:'破勢劍',price:1500},{id:'crystal',name:'回復水晶',price:300}];
export const DETERMINISTIC=[{id:'tutorial',name:'潮汐教學局',amount:100,hint:'可直接領取'},{id:'chamber',name:'密室查扣',amount:300,hint:'密室查扣籌碼箱後自動入帳'},{id:'arena_quest',name:'鬥技場委託',amount:400,hint:'委託尚未開放'},{id:'explore',name:'驛站探索',amount:300,hint:'探索山路驛站與骸骨草原共 6 處後可領'},{id:'life',name:'生活技能委託',amount:300,hint:'完成生活技能烹調後可領'},{id:'broker',name:'情報販子委託',amount:300,hint:'委託尚未開放'}]; // total 1700 / gear 2300 = 73.9%
export const INFO_COST=10, INFO_BONUS=.10, DAILY_INFO_CAP=10, DAILY_WAGER_CAP=2000;
export const TIDE_BET_CAP=100; // 潮汐三籤單注上限（經濟審查修復，不改賠率）
export const DAILY_LABOUR=300; // 非下注勞務小遊戲日上限（搬貨，完成即付）
export const SAVE_KEY='floor007-casino-v1';
// Provisional dice values (maintainer ruling pending): see header note 3.
export const DICE=Object.freeze({gold:[.48,.52],near:[.42,.58],goldOdds:1.7,nearOdds:1.05,jitter:.10});
export const BJ_PAYOUT_ODDS=1.9; // provisional; push refunds the bet
export function expected(lot,bonus=0){return (lot.p+bonus)*lot.odds}
// Expected gross return per unit bet when aiming dead-centre (0.50) with the
// uniform stop jitter: P(gold)=.04/.20=.20, P(near only)=.12/.20=.60,
// EV=.20*1.7+.60*1.05=.97 (before floor rounding, which only lowers it).
export function diceExpectedAtPerfectAim(){
  const span=2*DICE.jitter, goldW=DICE.gold[1]-DICE.gold[0], nearW=DICE.near[1]-DICE.near[0];
  return (goldW/span)*DICE.goldOdds+((nearW-goldW)/span)*DICE.nearOdds; }
// Local-timezone calendar date (YYYY-MM-DD). toISOString() is UTC and would
// roll the daily caps over at 08:00 in UTC+8 instead of local midnight.
export function localDateStr(d=new Date()){
  const p=n=>String(n).padStart(2,'0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; }
// Pure focus-trap step: returns the element Tab/Shift+Tab should wrap to, or
// null to let the browser move focus naturally within the list.
export function trapTabTarget(focusables,active,shiftKey){
  if(!focusables||!focusables.length) return null;
  const i=focusables.indexOf(active);
  if(i===-1) return shiftKey?focusables[focusables.length-1]:focusables[0];
  if(shiftKey&&i===0) return focusables[focusables.length-1];
  if(!shiftKey&&i===focusables.length-1) return focusables[0];
  return null; }
function defaultStorage(){ try{ return typeof localStorage!=='undefined'?localStorage:null; }catch{ return null; } }
const RANKS=['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
export function createCasino({getChips,onChips,onStatus,grantGear,onBroker,rng=Math.random,canClaim,storage=defaultStorage(),now=()=>Date.now(),startingChips=500,balanceAuthority='casino'}={}){
 let infoLot=null,infoUsed=0,wagered=0,played=0,owned=new Set(),claimed=new Set(),unlocked=new Set(),bjHand=null,lastKnown=null,labourDate=null;
 const todayStr=()=>localDateStr(new Date(now()));
 let saveDate=todayStr();
 const chipsNow=()=>{ const c=typeof getChips==='function'?getChips():0; return Number.isFinite(c)?c:0; };
 function save(){ const balance=chipsNow(); lastKnown=balance; if(!storage)return;
   try{ storage.setItem(SAVE_KEY,JSON.stringify({date:saveDate,infoLot,infoUsed,wagered,played,owned:[...owned],claimed:[...claimed],unlocked:[...unlocked],bjHand,labourDate,balance,savedAt:now()})); }catch{} }
 // Single entry point for casino-initiated balance changes: host applies the
 // delta first, then the new balance (and the already-mutated state) persists.
 const pay=d=>{ if(onChips)onChips(d); save(); };
 // Host entry point after any external chip change (quest reward, shop, rescue
 // grant, other mini-game...). Returns the persisted balance.
 function syncBalance(){ checkDaily(); save(); return chipsNow(); }
 function checkDaily(){ const t=todayStr(); if(t===saveDate)return false;
   saveDate=t; infoUsed=0; wagered=0; played=0; infoLot=null; save(); return true; }
 // Adopt external drift the host forgot to syncBalance(), before it can be
 // overwritten by a later save or lost to a restore.
 function adoptExternal(){ if(lastKnown!==null&&chipsNow()!==lastKnown) save(); }
 function beginOp(){ checkDaily(); adoptExternal(); }
 function validHand(h){ return h&&Number.isFinite(h.bet)&&h.bet>0&&Array.isArray(h.player)&&Array.isArray(h.dealer)
   &&h.player.length>=2&&h.dealer.length>=2
   &&[...h.player,...h.dealer].every(c=>c&&RANKS.includes(c.r)&&Number.isFinite(c.v)); }
 function restore(){ let s=null;
   if(storage){ try{ s=JSON.parse(storage.getItem(SAVE_KEY)||'null'); }catch{} }
   if(!s){ save(); return; } // baseline: persist starting balance/state once
   owned=new Set((s.owned||[]).filter(id=>GEAR.some(g=>g.id===id)));
   claimed=new Set((s.claimed||[]).filter(id=>DETERMINISTIC.some(x=>x.id===id)));
   unlocked=new Set((s.unlocked||[]).filter(id=>DETERMINISTIC.some(x=>x.id===id)));
   if(s.date===saveDate){ // same local day: daily counters + held info survive
     infoUsed=s.infoUsed||0; wagered=s.wagered||0; played=s.played||0;
     infoLot=LOTS.some(l=>l.id===s.infoLot)?s.infoLot:null; }
   labourDate=typeof s.labourDate==='string'?s.labourDate:null;
   bjHand=validHand(s.bjHand)?s.bjHand:null; // mid-hand reload keeps the hand
   if(Number.isFinite(s.balance)){
     const hostBal=chipsNow();
     const hostRestored=balanceAuthority==='host'
       ||(Number.isFinite(startingChips)&&hostBal!==startingChips&&hostBal!==s.balance);
     if(hostRestored) save(); // external source wins: adopt, never regress it
     else if(hostBal!==s.balance) pay(s.balance-hostBal); // host reset: reconcile
     else save(); // persist daily rollover / migrated fields
   } else save();
   owned.forEach(id=>{ try{ grantGear&&grantGear(id); }catch{} }); }
 restore();
 function resetSave(){ infoLot=null;infoUsed=0;wagered=0;played=0;labourDate=null;owned=new Set();claimed=new Set();unlocked=new Set();bjHand=null;saveDate=todayStr();lastKnown=chipsNow();
   if(storage){ try{storage.removeItem(SAVE_KEY);}catch{} } }
 function unlockClaim(id){ beginOp(); if(!DETERMINISTIC.some(x=>x.id===id))return false;
   unlocked.add(id); save(); return true; }
 function claimUnlocked(id){
   if(unlocked.has(id)) return true;
   if(typeof canClaim==='function'){ try{ return Boolean(canClaim(id)); }catch{ return false; } }
   return false; } // truly locked by default; host must wire canClaim/unlockClaim
 function reachableDeterministic(){ return DETERMINISTIC.filter(x=>claimUnlocked(x.id)).reduce((a,x)=>a+x.amount,0); }
 function wagerGuard(bet){ if(!Number.isFinite(bet)||bet<=0) return '注碼無效。';
   if(wagered+bet>DAILY_WAGER_CAP) return '今日注碼到頂了。收手，潮明天還在。';
   if(chipsNow()<bet) return '籌碼不足，生活技能保底回桌。'; return null; }
 function buyInfo(){ beginOp();
   if(infoLot) return {ok:false,lot:infoLot,msg:`情報已在手：本局${LOTS.find(l=>l.id===infoLot).name}勝率 +10%，先用掉再買。`};
   if(infoUsed>=DAILY_INFO_CAP) return {ok:false,msg:'今日情報局數已達上限，明日再來。'};
   if(chipsNow()<INFO_COST) return {ok:false,msg:'籌碼不足買情報。'};
   infoUsed++; infoLot=LOTS[Math.min(2,Math.floor(rng()*3))].id; pay(-INFO_COST);
   return {ok:true,lot:infoLot,msg:`情報：本局${LOTS.find(l=>l.id===infoLot).name}勝率 +10%，改選它才有小幅正期望。`}; }
 function playTide(lotId,bet){ beginOp(); const lot=LOTS.find(l=>l.id===lotId); if(!lot) return {ok:false,msg:'選籤無效。'};
   if(Number.isFinite(bet)&&bet>TIDE_BET_CAP) return {ok:false,msg:`潮汐三籤單注上限 ${TIDE_BET_CAP} VC。`};
   const err=wagerGuard(bet); if(err) return {ok:false,msg:err};
   const bonus=infoLot===lotId?INFO_BONUS:0, win=rng()<Math.min(.95,lot.p+bonus);
   const payout=win?Math.floor(bet*lot.odds):0;
   wagered+=bet; played++; infoLot=null; pay(-bet); if(payout)pay(payout);
   return {ok:true,win,payout,msg:win?`${lot.name}中籤，回收 ${payout} VC。`:`${lot.name}落潮，損失 ${bet} VC。`+(played%10===0?' 休息一下。':'')}; }
 function dice(bet,stopAt){ beginOp(); // rhythm stop + provisional anti-arbitrage jitter
   const err=wagerGuard(bet); if(err) return {ok:false,msg:err};
   if(!Number.isFinite(stopAt)||stopAt<0||stopAt>1) return {ok:false,msg:'停點無效。'};
   const actualStop=Math.min(1,Math.max(0,stopAt+(rng()*2-1)*DICE.jitter));
   const gold=actualStop>=DICE.gold[0]&&actualStop<=DICE.gold[1];
   const near=actualStop>=DICE.near[0]&&actualStop<=DICE.near[1];
   const payout=gold?Math.floor(bet*DICE.goldOdds):near?Math.floor(bet*DICE.nearOdds):0;
   wagered+=bet; played++; pay(-bet); if(payout)pay(payout);
   return {ok:true,win:payout>bet,payout,stopAt,actualStop,
     msg:(gold?`骰子停金區（實際停點 ${actualStop.toFixed(2)}），回收 ${payout} VC。`
       :near?`骰子近金區（實際停點 ${actualStop.toFixed(2)}），回收 ${payout} VC。`
       :`骰子落偏（實際停點 ${actualStop.toFixed(2)}），損失 ${bet} VC。`)
       +'（金區 0.48–0.52 ×1.7、停點 ±0.10 滑移，provisional）'}; }
 function drawCard(){ const i=Math.min(12,Math.max(0,Math.floor(rng()*13)));
   return {r:RANKS[i],v:i===0?11:Math.min(i+1,10)}; }
 function handTotal(cards){ let t=cards.reduce((a,c)=>a+c.v,0),aces=cards.filter(c=>c.r==='A').length;
   while(t>21&&aces>0){ t-=10; aces--; } return t; }
 function publicHand(h,reveal=false){ if(!h)return null;
   return {bet:h.bet,playerCards:h.player.map(c=>c.r),playerTotal:handTotal(h.player),
     dealerUp:h.dealer[0].r,dealerCards:reveal?h.dealer.map(c=>c.r):[h.dealer[0].r,'?'],
     dealerTotal:reveal?handTotal(h.dealer):null}; }
 function settleBlackjack(outcome){ // outcome: 'win' | 'push' | 'lose'
   const h=bjHand,bet=h.bet,hand=publicHand(h,true); bjHand=null;
   const payout=outcome==='win'?Math.floor(bet*BJ_PAYOUT_ODDS):outcome==='push'?bet:0;
   if(payout)pay(payout); else save();
   return {ok:true,settled:true,win:outcome==='win',push:outcome==='push',payout,hand,
     player:hand.playerTotal,dealer:hand.dealerTotal,
     msg:`21點 你 ${hand.playerCards.join(' ')}（${hand.playerTotal}）莊 ${hand.dealerCards.join(' ')}（${hand.dealerTotal}），`
       +(outcome==='win'?`回收 ${payout} VC。`:outcome==='push'?`和局退注 ${payout} VC。`:`落敗，損失 ${bet} VC。`)}; }
 function standBlackjack(){ while(handTotal(bjHand.dealer)<17)bjHand.dealer.push(drawCard());
   const p=handTotal(bjHand.player),d=handTotal(bjHand.dealer);
   return settleBlackjack(d>21||p>d?'win':p===d?'push':'lose'); }
 function dealBlackjack(bet){ beginOp();
   if(bjHand) return {ok:false,settled:false,hand:publicHand(bjHand),msg:'21點已發牌，先看牌決定要牌或停牌。'};
   const err=wagerGuard(bet); if(err) return {ok:false,msg:err};
   wagered+=bet; played++;
   bjHand={bet,player:[],dealer:[]};
   bjHand.player.push(drawCard()); bjHand.dealer.push(drawCard());
   bjHand.player.push(drawCard()); bjHand.dealer.push(drawCard());
   pay(-bet); // persists balance + counters + the visible hand atomically
   const p=handTotal(bjHand.player),d=handTotal(bjHand.dealer);
   if(p===21&&d===21) return settleBlackjack('push');
   if(p===21) return settleBlackjack('win');
   if(d===21) return settleBlackjack('lose');
   const hand=publicHand(bjHand);
   return {ok:true,settled:false,hand,player:p,dealerUp:hand.dealerUp,
     msg:`21點已發牌：你 ${hand.playerCards.join(' ')}（${p}），莊家明牌 ${hand.dealerUp}。要牌還是停牌？`}; }
 function actBlackjack(action){ beginOp();
   if(!bjHand) return {ok:false,msg:'尚未發牌，先發牌看牌再決策。'};
   if(action!=='hit'&&action!=='stand') return {ok:false,hand:publicHand(bjHand),msg:'動作無效，請選要牌或停牌。'};
   if(action==='stand') return standBlackjack();
   bjHand.player.push(drawCard());
   const p=handTotal(bjHand.player);
   if(p>21) return settleBlackjack('lose');
   if(p===21) return standBlackjack();
   save(); // persist the drawn card; balance unchanged
   const hand=publicHand(bjHand);
   return {ok:true,settled:false,hand,player:p,dealerUp:hand.dealerUp,
     msg:`要牌後你 ${hand.playerCards.join(' ')}（${p}），莊家明牌 ${hand.dealerUp}。再要還是停牌？`}; }
 // Deprecated compat shim: old one-shot API decided blind. Prefer
 // dealBlackjack() -> inspect hand -> actBlackjack(). If a hand is already in
 // progress, `bet` is ignored and this acts on that hand.
 function blackjack(bet,action){ if(bjHand) return actBlackjack(action);
   const dealt=dealBlackjack(bet); if(!dealt.ok||dealt.settled) return dealt;
   return actBlackjack(action); }
 function claimDeterministic(id){ beginOp(); const s=DETERMINISTIC.find(x=>x.id===id);
   if(!s||claimed.has(id))return{ok:false,msg:'已領或不存在。'};
   if(!claimUnlocked(id))return{ok:false,locked:true,msg:`${s.name}尚未解鎖，先完成對應委託（主程式解鎖後才能領）。`};
   claimed.add(id); pay(s.amount); return {ok:true,amount:s.amount,msg:`${s.name} +${s.amount} VC（確定收入，目前可達 ${reachableDeterministic()}／總額 ${DETERMINISTIC.reduce((a,x)=>a+x.amount,0)}）。`}; }
 function buyGear(id){ beginOp(); const g=GEAR.find(x=>x.id===id); if(!g||g.hidden||owned.has(id))return{ok:false,msg:'已持有或不存在。'}; // hidden 商品不販售
   if(chipsNow()<g.price)return{ok:false,msg:`${g.name}需要 ${g.price} VC。`};
   owned.add(id); pay(-g.price); try{ grantGear&&grantGear(id); }catch{}
   return {ok:true,msg:`兌換${g.name}。`,bossReady:(owned.has('cloak')||owned.has('cloak_tribra'))&&owned.has('sword')}; }
 function claimLabour(){ beginOp();
   if(labourDate===saveDate) return {ok:false,msg:'今日搬貨勞務已領 300 VC，明日再來。'};
   labourDate=saveDate; pay(DAILY_LABOUR);
   return {ok:true,amount:DAILY_LABOUR,msg:`搬貨勞務完成 +${DAILY_LABOUR} VC（每日上限，明日再來）。`}; }
 let panel=null,backdrop=null,onKey=null,diceTimer=null,prevFocus=null;
 function closePanel(restoreFocus=true){ if(onKey&&typeof document!=='undefined'){document.removeEventListener('keydown',onKey,true);onKey=null;}
   if(diceTimer&&typeof cancelAnimationFrame!=='undefined')cancelAnimationFrame(diceTimer); diceTimer=null;
   backdrop?.remove(); backdrop=null; panel?.remove(); panel=null;
   if(restoreFocus){ if(prevFocus&&prevFocus.isConnected!==false){ try{ prevFocus.focus(); }catch{} }
     prevFocus=null; } }
 function isOpen(){ return Boolean(panel&&panel.isConnected!==false); }
 function togglePanel(){ if(isOpen())closePanel(); else openPanel(); }
 function openPanel(){ if(typeof document==='undefined')return;
   beginOp(); // daily rollover + adopt external drift before rendering balances
   document.exitPointerLock?.(); // 桌機步行鎖鼠時開面板先釋放游標，否則點不到按鈕
   const active=document.activeElement;
   if(active&&!(panel&&panel.contains(active))) prevFocus=active;
   closePanel(false); // reopening keeps the original opener as prevFocus
   document.querySelector('#casinoPanel')?.remove(); document.querySelector('#casinoBackdrop')?.remove();
   backdrop=document.createElement('div'); backdrop.id='casinoBackdrop';
   backdrop.style.cssText='position:fixed;inset:0;z-index:59;background:rgba(6,14,12,.18)'; // 輕遮罩：進廳面板不遮大廳
   backdrop.onclick=()=>closePanel(); document.body.append(backdrop);
   const p=document.createElement('section'); p.id='casinoPanel'; panel=p;
   p.setAttribute('role','dialog'); p.setAttribute('aria-modal','true'); p.setAttribute('aria-label','沃爾普塔賭場');
   p.style.cssText='position:fixed;top:calc(64px + env(safe-area-inset-top));right:12px;left:auto;bottom:auto;width:min(400px,calc(100vw - 24px));z-index:60;background:#10201cee;color:#f4f3d6;border-radius:16px;padding:0 16px 16px;max-height:calc(100dvh - 140px);overflow:auto;pointer-events:auto;touch-action:pan-y;overscroll-behavior:contain;-webkit-overflow-scrolling:touch';
   p.innerHTML=`<style>#casinoPanel button{min-height:44px;padding:8px 12px;margin:4px;touch-action:manipulation}#casinoPanel button[aria-pressed="true"]{outline:3px solid #ffd60a;font-weight:700}#casinoPanel button[data-info="1"]{box-shadow:inset 0 0 0 2px #7be0a3}#casinoPanel button:disabled{opacity:.45}#casinoPanel button:focus-visible{outline:3px solid #7be0a3;outline-offset:2px}</style><div style="position:sticky;top:0;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:12px;background:#10201c;padding:12px 0"><h2 style="margin:0">🏮 沃爾普塔賭場・莊家 Elias Vane（伊萊亞斯・韋恩）· 落潮先生</h2><button id="cCloseTop" type="button" aria-label="關閉賭場" style="flex:0 0 auto;font-weight:700">✕ 關閉</button></div><p>籌碼 <b id="cBal">${chipsNow()}</b> VC｜確定收入目前可達 ${reachableDeterministic()}（總額 ${DETERMINISTIC.reduce((a,x)=>a+x.amount,0)} 其餘未解鎖）／抗火套裝 2300（回復水晶另計 300）｜情報揭露 +10% 籤，改選才有正期望｜每日情報 ${DAILY_INFO_CAP} 局、注碼上限 ${DAILY_WAGER_CAP} VC（provisional）｜潮汐三籤莊家：Elias Vane（伊萊亞斯・韋恩）· 落潮先生</p>
   <div>${LOTS.map(l=>`<button data-lot="${l.id}" aria-pressed="false">${l.name} ${l.p*100}% ×${l.odds}</button>`).join('')}</div>
   <p>注碼 ${[20,50,100].map(v=>`<button data-bet="${v}" aria-pressed="${v===50}">${v}</button>`).join('')} <button id="cPlay" type="button">確認下注</button></p>
   <button id="cInfo">買情報 10 VC</button><button id="cDice">骰子節奏：開始</button><span id="cDicePos" aria-live="polite"></span><button id="cClose" type="button">收手（關閉）</button>
   <p>骰子（provisional 防套利）：金區 0.48–0.52 ×${DICE.goldOdds}、近區 0.42–0.58 ×${DICE.nearOdds}，停點另加 ±0.10 隨機滑移，完美停點期望約 ${diceExpectedAtPerfectAim().toFixed(2)}，節奏再準也刷不出正期望。</p>
   <p>21點：先發牌看自己的牌與莊家明牌，再決定要牌／停牌；派彩 ×${BJ_PAYOUT_ODDS}、和局退注（provisional）。<br><button id="cBjDeal" type="button">21點・發牌</button><button data-bj="hit" type="button">要牌</button><button data-bj="stand" type="button">停牌</button><span id="cBjHand" aria-live="polite"></span></p>
   <p id="cMsg">每局獨立，機率公開。先選籤與注碼，再按確認下注。</p>
   <h3>確定收入（目前可達${reachableDeterministic()} VC；其餘預設未解鎖，完成對應委託由主程式解鎖）</h3>${DETERMINISTIC.map(s=>`<button data-claim="${s.id}">${s.name} +${s.amount}</button>`).join('')}
   <h3>🕵️ 情報販子</h3><button id="cBroker" type="button">🕵️ 找情報販子</button><h3>兌換櫃</h3>${GEAR.filter(g=>!g.hidden).map(g=>`<button data-gear="${g.id}">${g.name} ${g.price}</button>`).join('')}<p id="cGate">${(owned.has('cloak')||owned.has('cloak_tribra'))&&owned.has('sword')?'✅ 抗火裝集齊，可挑戰火龍。':'未集齊抗火裝，Boss 打不贏。'}</p>`;
   document.body.append(p); let bet=50,selectedLot=null,dicePos=null,diceStart=0;
   const msg=t=>{p.querySelector('#cMsg').textContent=t;p.querySelector('#cBal').textContent=chipsNow();onStatus&&onStatus(t);refresh()};
   const refresh=()=>{ p.querySelector('#cBal').textContent=chipsNow();
     p.querySelectorAll('[data-lot]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.lot===selectedLot));b.dataset.info=infoLot===b.dataset.lot?'1':'';});
     p.querySelectorAll('[data-bet]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.bet===bet)));
     p.querySelectorAll('[data-claim]').forEach(b=>{const done=claimed.has(b.dataset.claim),locked=!done&&!claimUnlocked(b.dataset.claim);b.disabled=done||locked;b.textContent=`${DETERMINISTIC.find(s=>s.id===b.dataset.claim).name} +${DETERMINISTIC.find(s=>s.id===b.dataset.claim).amount}${done?'（已領）':locked?`（未解鎖：${DETERMINISTIC.find(s=>s.id===b.dataset.claim).hint}）`:''}`;});
     p.querySelectorAll('[data-gear]').forEach(b=>{b.disabled=owned.has(b.dataset.gear);});
     const hand=publicHand(bjHand);
     p.querySelector('#cBjDeal').disabled=Boolean(bjHand);
     p.querySelectorAll('[data-bj]').forEach(b=>{b.disabled=!bjHand;});
     p.querySelector('#cBjHand').textContent=hand?` 你 ${hand.playerCards.join(' ')}（${hand.playerTotal}）｜莊家明牌 ${hand.dealerUp}｜注 ${hand.bet} VC`:' 尚未發牌';
     const ae=document.activeElement;
     if(ae&&p.contains(ae)&&ae.disabled) p.querySelector('#cCloseTop')?.focus(); };
   p.querySelectorAll('[data-bet]').forEach(b=>b.onclick=()=>{bet=+b.dataset.bet;refresh();});
   p.querySelectorAll('[data-lot]').forEach(b=>b.onclick=()=>{selectedLot=b.dataset.lot;refresh();});
   p.querySelector('#cPlay').onclick=()=>{ if(!selectedLot){msg('先選一支籤，再確認下注。');return;} msg(playTide(selectedLot,bet).msg); };
   p.querySelector('#cInfo').onclick=()=>msg(buyInfo().msg);
   p.querySelector('#cDice').onclick=e=>{ const btn=e.currentTarget,pos=p.querySelector('#cDicePos');
     if(dicePos===null){ dicePos=0; diceStart=performance.now(); btn.textContent='骰子節奏：停！';
       const tick=t=>{ if(dicePos===null)return; dicePos=((t-diceStart)/900)%2; if(dicePos>1)dicePos=2-dicePos;
         pos.textContent=`指針 ${dicePos.toFixed(2)}（金區 0.48–0.52，停點 ±0.10 滑移）`; diceTimer=requestAnimationFrame(tick); };
       diceTimer=requestAnimationFrame(tick); }
     else{ const stopAt=dicePos; dicePos=null; if(diceTimer)cancelAnimationFrame(diceTimer); diceTimer=null;
       btn.textContent='骰子節奏：開始'; pos.textContent=''; msg(dice(bet,stopAt).msg); } };
   p.querySelector('#cBjDeal').onclick=()=>msg(dealBlackjack(bet).msg);
   p.querySelectorAll('[data-bj]').forEach(b=>b.onclick=()=>msg(actBlackjack(b.dataset.bj).msg));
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
 return {buyInfo,playTide,dice,blackjack,dealBlackjack,actBlackjack,claimDeterministic,unlockClaim,buyGear,claimLabour,syncBalance,openPanel,closePanel,togglePanel,isOpen,resetSave,
   getState:()=>{ checkDaily(); return {infoLot,infoUsed,wagered,played,owned:[...owned],claimed:[...claimed],unlocked:[...unlocked],
     locked:DETERMINISTIC.filter(s=>!claimed.has(s.id)&&!claimUnlocked(s.id)).map(s=>s.id),
     bjHand:publicHand(bjHand),balance:chipsNow(),date:saveDate,labourClaimedToday:labourDate===saveDate,reachableDeterministic:reachableDeterministic()}; }};
}
