// MIT · ai_assisted: true · human_reviewed: true
// 一命挑戰（試驗，只在 ?onelife=1）。入口、單一持有者鎖與結算。
// 這個檔案不匯入也不開啟共用存檔。挑戰檔是獨立的 IndexedDB，鎖不可用就關閉入口。
import {L,$} from './hud.js';
import {DB,STORE,KEY,TROPHIES,initial,check,step,arbitrate} from './one-life-core.js';

const LOCK=DB+':live';
// 三件收藏的圖示。原創向量圖，直接寫在程式裡，不載入外部素材。
const petals=[0,72,144,216,288].map(a=>`<ellipse cx="32" cy="24.5" rx="5.2" ry="8.6" transform="rotate(${a} 32 34)"/>`).join('');
const ICONS={
  'pressed-petal':`<path d="M32 15c-9-13 9-13 1-2" fill="none" stroke="#c0483c" stroke-width="2.6"/><path d="M32 14 50 24v20L32 54 14 44V24Z" fill="#dff1f4" fill-opacity=".28" stroke="#e6f2f4" stroke-width="2.4"/><g fill="#ef6b3c">${petals}</g><circle cx="32" cy="34" r="3.2" fill="#f6c750"/>`,
  'moon-clasp':`<defs><linearGradient id="f054moon" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3e58c8"/><stop offset=".55" stop-color="#27b7c4"/><stop offset="1" stop-color="#5fd487"/></linearGradient></defs><path d="M46 37H60" stroke="#b9a77a" stroke-width="2.4"/><path d="M36 8A25 25 0 1 0 54 47 19 19 0 1 1 36 8Z" fill="url(#f054moon)" stroke="#d5dde2" stroke-width="2.2"/><path d="M34 44C39 38 41 31 40 23" fill="none" stroke="#d9b45c" stroke-width="1.8"/><g fill="#e6c670"><ellipse cx="42.5" cy="27" rx="2.4" ry="4.6" transform="rotate(38 42.5 27)"/><ellipse cx="37" cy="32" rx="2.4" ry="4.6" transform="rotate(-42 37 32)"/><ellipse cx="41.5" cy="36.5" rx="2.4" ry="4.6" transform="rotate(48 41.5 36.5)"/></g>`,
  'post-pin':`<path d="M18 52H58" stroke="#b9a77a" stroke-width="2.4"/><path d="M10 26 24 20 32 50 18 56Z" fill="#efe6d2" stroke="#c9bfa6" stroke-width="1.6"/><path d="M15 27 22 53M21 24 28 51" stroke="#c9bfa6" stroke-width="1.2"/><path d="M27 50 49 14 56 6 53 20 45 22 35 52Z" fill="#56627c" stroke="#aeb8cc" stroke-width="1.6"/><path d="M12 42C22 36 30 40 36 44M14 46C22 41 29 44 34 48" fill="none" stroke="#c0483c" stroke-width="2.6"/>`
};
const ITEMS={'pressed-petal':['桂花壓片','Pressed osmanthus'],'moon-clasp':['月痕鱗扣','Moon-scale clasp'],'post-pin':['折槍柱針','Broken-spear pin']};
const FINDS={beetle:['花庭甲殼間的桂花','the osmanthus from a beetle’s shell'],elite:['月痕鱗','a moon scale'],hook:['柱角崩下的槍尖','the spear chip from the post']};
const PLACE={gate:['北門內','inside the north gate'],doors:['王房門前','at the boss doors'],boss:['擊倒阿斯特之後','after defeating Aster']};
const HOW={
  'pressed-petal':['在花徑看穿花庭甲的直撲，擊破牠，再帶回。','Read a garden beetle’s charge on the cliff walk, defeat it, and bring it back.'],
  'moon-clasp':['擊破東側帶月痕的展殼甲，帶回一次算一份。一成機率直接成品，沒中留一片鱗，已有三片時下一次必成。','Defeat the moon-scaled beetle on the east side and bring it back. One return in ten yields the clasp. Otherwise you keep a scale, and with three scales the next return is certain.'],
  'post-pin':['同一趟裡把阿斯特的鉤誘進柱角，並擊倒牠。','In one run, lure Aster’s hook into a post and defeat him.']
};
const list=names=>names.map(n=>L(...n)).join(L('、',', '));
const tag=s=>'ONE LIFE   /   '+s;

async function openLedger(){
  if(!navigator.locks||!globalThis.indexedDB)throw Error('unavailable');
  const db=await new Promise((yes,no)=>{
    const r=indexedDB.open(DB,1);
    let blocked=false;
    r.onupgradeneeded=()=>r.result.createObjectStore(STORE);
    r.onsuccess=()=>blocked?r.result.close():yes(r.result);
    r.onerror=()=>no(r.error);
    r.onblocked=()=>{blocked=true;no(Error('blocked'))};
  });
  let owned=null,latch=null,release=null,expired=false,onLost;
  function unlock(){owned=null;release?.();release=null}
  function expire(){
    if(expired)return;
    expired=true;db.close();unlock();onLost?.();
  }
  db.onversionchange=db.onclose=expire;
  // A cached page must never resume the abandoned character or its old lock.
  window.addEventListener('pagehide',expire,{once:true});
  window.addEventListener('pageshow',e=>{if(e.persisted&&expired)location.reload()});
  // 一個指令一筆交易。規則拒絕或寫入失敗時整筆中止，帳本不變。
  function transact(cmd){
    return new Promise((yes,no)=>{
      if(expired)return no(Error('expired'));
      let a,problem;
      const tx=db.transaction(STORE,cmd?'readwrite':'readonly');
      tx.oncomplete=()=>yes(a);
      tx.onabort=()=>no(problem??tx.error??Error('aborted'));
      const bucket=tx.objectStore(STORE),get=bucket.get(KEY);
      get.onsuccess=()=>{
        try{
          a=check(get.result===undefined?initial():get.result);
          if(cmd)bucket.put(a=step(a,cmd),KEY);
        }catch(e){problem=e;tx.abort()}
      };
    });
  }
  // 拿得到鎖才寫。hold 時鎖留到本頁送出終局，或頁面消失由瀏覽器收回。
  function occupy(cmd,hold){
    return new Promise((yes,no)=>{
      navigator.locks.request(LOCK,{ifAvailable:true},async lock=>{
        if(!lock)return no(Error('busy'));
        try{
          const a=await transact(cmd);
          if(expired)throw Error('expired');
          if(!hold)return yes(a);
          owned=a.serial;latch=null;
          const held=new Promise(done=>{release=done});
          yes(a);
          await held;
        }catch(e){no(e)}
      }).catch(no);
    });
  }
  const stamp=(type,state)=>({type,rev:state.rev,serial:state.serial});
  return {
    expire,get expired(){return expired},
    listen(fn){onLost=fn;if(expired)fn()},
    read:()=>transact(),
    // 鎖目前有沒有被別的頁面握著。
    free:()=>navigator.locks.request(LOCK,{ifAvailable:true},async lock=>!!lock),
    start:state=>occupy({...stamp('start',state),roll:Math.random()},true),
    // 上一頁留下的未完一趟。拿得到鎖，才代表原頁面已經不在。
    discard:state=>occupy(stamp('abandon',state),false),
    async finish(state,type,extra){
      if(owned!==state.serial)throw Error('not-owner');
      // 終局一旦決定就鎖住。之後只能重試同一筆，或改成放棄。
      if(latch&&type!==latch&&type!=='abandon')throw Error('terminal-latched');
      latch??=type;
      const a=await transact({...stamp(type,state),...extra});
      unlock();
      return a;
    }
  };
}

const leave=()=>{
  const url=new URL(location.href);
  for(const key of ['onelife','guard','counter','rescue','practice','dev'])url.searchParams.delete(key);
  location.replace(url.href);
};
const lostTitle=()=>L('挑戰檔連線已中斷','Trial file disconnected');
const lostText=()=>L('請重讀挑戰檔確認結果。未完成的一趟不能接續。正式存檔沒有變動。',
  'Reload the trial file to check the result. Unfinished runs cannot resume. Your normal save is unchanged.');
const lostOptions=()=>[[L('重讀挑戰檔','Reload trial'),()=>location.reload()],[L('回到一般遊戲','Back to the normal game'),leave]];
const MOVES={
  thrust:['阿斯特的貫街直刺','Aster’s long thrust'],hook:['阿斯特的短鉤橫掃','Aster’s hook sweep'],
  charge:['花庭甲的直撲','a garden beetle’s charge'],bloom:['花庭甲的展殼','a garden beetle’s bloom'],
  roll:['捲瓣甲的滾撞','the petal roller'],wipe:['隊形潰散，沒有人能接應','the party broke with no relief left']
};

function controller(ledger,state,rules){
  let ui,reset,calm,intent=null,sealed=false,writing=false;
  // 本趟見證到的事只留在這一頁。帶回或擊倒時隨唯一的終局指令一起入帳。
  const found=new Set();
  ledger.listen(()=>{
    sealed=true;intent=null;
    if(ui){reset();ui.say(lostTitle(),lostText(),lostOptions(),tag(L('請重讀','RELOAD')),true)}
    else location.reload();
  });
  const carried=()=>[...found].filter(e=>e!=='hook').map(e=>FINDS[e]);
  async function finish(type,detail,at){
    // 一次只送一筆。連點或重複呼叫不會再寫，也不會蓋掉正在等的結果。
    if(writing||ledger.expired)return;
    writing=sealed=true;reset();
    const before=state,keeps=type==='retire'||type==='clear';
    try{state=await ledger.finish(state,type,keeps?{found:[...found],at:type==='clear'?'boss':at}:{})}
    catch(e){
      writing=false;
      if(ledger.expired)return;
      if(['stale','unknown-or-corrupt','not-owner'].includes(e.message)){
        ledger.expire();return;
      }
      // 寫不進去：這一趟仍然結束，鎖留著。只能重試同一筆，或明確放棄。
      return ui.say(L('結算尚未寫入','Result not saved'),
        L('這一趟已經結束，但結果還沒寫進挑戰檔。可以重試同一筆結算，或放棄這一趟。正式存檔沒有被動到。',
          'This run is over, but its result is not in the trial file yet. Retry the same result or abandon the run. Your normal save is untouched.')+'\n'+e.message,
        [[L('重試同一筆結算','Retry the same result'),()=>finish(type,detail,at)],
         [L('放棄這一趟（不帶回）','Abandon this run (keep nothing)'),()=>finish('abandon')]],tag(L('待寫入','PENDING')),true);
    }
    if(ledger.expired)return;
    ledger.listen(()=>{});
    const kept=L('以前帶回的收藏都還在。','Everything you brought back before is still yours.');
    // 寫入成功之後才算獲得。以帳本前後的差異為準，不看畫面上的暫存。
    const news=state.trophies.filter(t=>!before.trophies.includes(t)).map(t=>L('\n新收藏　','\nNew keepsake: ')+L(...ITEMS[t]));
    if(keeps&&found.has('elite')&&!news.some(s=>s.includes(L(...ITEMS['moon-clasp']))))news.push(before.trophies.includes('moon-clasp')?
      L('\n月痕鱗扣已經有了，不再累積鱗片。','\nYou already own the clasp. No more scales are kept.'):
      L('\n月痕鱗　多一片（'+state.shards+'／3'+(state.shards===3?'，下一次帶回必成扣飾':'')+'）','\nMoon scale +1 ('+state.shards+' of 3'+(state.shards===3?', the next return is certain':'')+')'));
    if(keeps&&found.has('beetle')&&before.trophies.includes('pressed-petal'))news.push(L('\n桂花壓片已經有了，不會多一枚。','\nYou already own the pressed osmanthus.'));
    const gain=keeps?news.join('')||L('\n這一趟沒有帶回新的收藏。','\nNo new keepsake from this run.'):
      found.size?L('\n失去　本趟撿到的','\nLost from this run: ')+list([...found].map(e=>FINDS[e])):'';
    const [title,text,kicker]=type==='defeat'?[L('倒下了　這一趟到此為止','Defeated. This run ends here'),
        L('最後一招　','Last hit: ')+L(...MOVES[detail?.move]??['不明','unknown'])+(detail?.damage?'　−'+detail.damage.toLocaleString('en'):'')+
        L('\n本趟還沒帶回的東西都失去了。','\nAnything not yet brought back is lost.')+gain+'\n'+kept,L('倒下','DEFEATED')]:
      type==='retire'?[L('安全撤退','Safe retreat'),L('你回到安全的地方，這一趟結束。','You are back in safety and the run is over.')+gain,L('已帶回','KEPT')]:
      type==='clear'?[L('王街槍騎・阿斯特　擊倒','Aster defeated'),L('這一趟走到了最後。','You saw this run through.')+gain+L('\n這是挑戰的紀錄，不會解鎖樓層，也不給 Col、EXP 或護腕。',
        '\nThis is a trial record. It unlocks no floor and gives no Col, EXP or cuffs.'),L('已帶回','KEPT')]:
      [L('已放棄這一趟','Run abandoned'),L('本趟的收穫沒有帶回。','Nothing from this run was kept.')+gain+'\n'+kept,L('未帶回','NOT KEPT')];
    ui.say(title,text,[[L('回挑戰整備','Back to the trial gate'),()=>location.reload()],
      [L('回到一般遊戲','Back to the normal game'),leave]],tag(kicker),true);
  }
  return {
    rules,
    get sealed(){return sealed},
    get finds(){return [...found]},
    attach(hooks){({ui,reset,calm}=hooks)},
    // 模擬中只記下終局意圖。等這一幀算完，才由 settle 送出唯一的一筆。
    propose(type,detail){if(!sealed)intent=arbitrate(intent,{type,detail})},
    settle(){if(intent&&!sealed)finish(intent.type,intent.detail)},
    // 遊戲回報本趟見證到的事。第一次才回傳 true，讓畫面提示一次。這裡還不算獲得。
    note(kind){if(sealed||found.has(kind)||!FINDS[kind])return false;found.add(kind);return true},
    retreat(at){
      if(sealed)return;
      if(!calm())return ui.note(L('戰鬥中不能撤退。先退回北門內或王房門前。','Not while fighting. Fall back inside the north gate or to the boss doors.'));
      ui.say(L('安全撤退　帶回本趟收穫','Retreat safely and keep your finds'),
        L('結束這一趟，並留下本趟到目前為止的收穫。這一趟不能再繼續。','End this run and keep what you found so far. This run cannot continue afterwards.')+
        (carried().length?L('\n身上有　','\nYou carry: ')+list(carried()):L('\n身上還沒有撿到東西。','\nYou carry nothing yet.')),
        [[L('再想想','Not yet')],[L('確認撤退，帶回','Retreat and keep'),()=>{if(calm())finish('retire',null,at)}]],tag(L('撤退','RETREAT')));
    },
    abandon(){
      if(sealed)return;
      ui.say(L('主動放棄　不帶回','Abandon and keep nothing'),
        L('結束這一趟，本趟的收穫全部不帶回。以前帶回的收藏不受影響。\n想留下本趟收穫，請改到北門內或王房門前安全撤退。',
          'End this run and keep nothing from it. Earlier finds are unaffected.\nTo keep this run’s finds, retreat at the north gate or the boss doors instead.')+
        (found.size?L('\n會失去　','\nYou would lose: ')+list([...found].map(e=>FINDS[e])):''),
        [[L('繼續挑戰','Keep going')],[L('確定放棄，不帶回','Abandon, keep nothing'),()=>finish('abandon')]],tag(L('放棄','ABANDON')));
    }
  };
}

// 在讀取任何正式存檔之前顯示入口。玩家按下確認、帳本寫入成功後才回傳控制器。
export async function oneLife(){
  const dialog=$('#dialog'),answers=$('#answers'),stop=new AbortController();
  dialog.addEventListener('cancel',e=>e.preventDefault(),{signal:stop.signal});
  // 收藏箱只存在於挑戰入口。出發後移除，不留在一般對話框裡。
  const shelf=document.createElement('div'),body=document.createElement('div'),copy=$('#text');
  shelf.id='trophies';shelf.hidden=true;
  body.id='trial-body';body.setAttribute('role','region');body.setAttribute('aria-labelledby','speaker');
  dialog.insertBefore(body,copy);body.append(copy,shelf);dialog.classList.add('trial-gate');
  // 轉向、縮放或字型載入後，鍵盤也要能讀到新折行的說明。
  function scrollState(){
    const limit=body.scrollHeight-body.clientHeight;
    body.tabIndex=limit>1?0:-1;
    body.dataset.more=limit>body.scrollTop+1?'yes':'no';
  }
  const sizes=typeof ResizeObserver==='function'?new ResizeObserver(scrollState):null;
  for(const part of [body,copy,shelf])sizes?.observe(part);
  body.addEventListener('scroll',scrollState,{passive:true,signal:stop.signal});
  stop.signal.addEventListener('abort',()=>{
    sizes?.disconnect();
    dialog.insertBefore(copy,body);body.remove();dialog.classList.remove('trial-gate');
  });
  function show(title,text,choices,state){
    $('#eyebrow').textContent=tag(L('試驗','TRIAL'));
    $('#speaker').textContent=title;$('#text').textContent=text;
    $('#plan').hidden=$('#close').hidden=true;
    shelf.hidden=!state;
    if(state)shelf.replaceChildren(...TROPHIES.map(id=>{
      const f=document.createElement('figure'),own=state.trophies.includes(id),at=state.first?.[id];
      f.className=own?'owned':'locked';
      f.innerHTML='<svg viewBox="0 0 64 64" aria-hidden="true">'+ICONS[id]+'</svg><figcaption><b></b><small></small></figcaption>';
      f.querySelector('b').textContent=L(...ITEMS[id])+(own?L('　已帶回','  · Kept'):L('　未取得','  · Not yet'));
      f.querySelector('small').textContent=(own&&at?L('第 '+at.serial+' 趟，在'+L(...PLACE[at.at])+'帶回。','Run '+at.serial+', '+L(...PLACE[at.at])+'. '):'')+
        (id==='moon-clasp'&&!own?L('鱗片 '+state.shards+'／3。','Scales '+state.shards+' of 3. '):'')+L(...HOW[id]);
      return f;
    }));
    answers.replaceChildren(...choices.map(([name,fn])=>{
      const b=document.createElement('button');b.textContent=name;
      // 每個選項只收一次點按。連點不會送出第二筆。
      b.onclick=()=>{for(const other of answers.children)other.disabled=true;fn()};
      return b;
    }));
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=body.scrollTop=0;
    scrollState();
    // 預設停在「回到一般遊戲」，誤按 Enter 不會出發。
    answers.lastChild.focus({preventScroll:true});
  }
  const back=[L('回到一般遊戲','Back to the normal game'),leave];
  // 對照規則（試驗）。值要完全相符才開，其餘一律是原版。
  const q=new URLSearchParams(location.search);
  const rules={timed:q.get('guard')==='timed',short:q.get('counter')==='short',call:q.get('rescue')==='call'};
  const variant=[
    rules.timed&&L('甲　格擋時機：長按能擋直刺。長按硬接短鉤會「架勢不穩」，不穩時再硬接就破防。落點前一瞬才舉盾可以穩住。',
      'A. Guard timing: a held guard stops thrusts. Holding through a hook leaves you unsteady, and holding through the next one breaks your guard. Raising it just before impact steadies you.'),
    rules.short&&L('乙　破甲 3.2 秒（原 5.6 秒）。把鉤誘進柱角，下一次破甲多 2.4 秒。提示會寫出後續槍路。',
      'B. Break window 3.2 s (was 5.6 s). Luring the hook into a post adds 2.4 s to the next break. The cue names the moves that follow.'),
    rules.call&&L('救援對照　同伴不會自動救援。生命偏低時先退出紅區，再按 Q 求援。',
      'Rescue comparison: no automatic rescue. When low on health, step clear of the red zone, then press Q for help.')
  ].filter(Boolean).map(s=>L('對照規則　','Comparison rule: ')+s+'\n').join('');
  const closed=why=>new Promise(()=>show(L('一命挑戰　入口關閉','One-life trial unavailable'),
    why+L('\n一般遊戲不受影響。','\nThe normal game is unaffected.'),[back]));
  let ledger;
  try{ledger=await openLedger()}
  catch{
    return closed(L('這個瀏覽器無法鎖定或開啟挑戰檔，所以不開放一命挑戰。','This browser cannot lock or open the trial file, so the trial stays closed.'));
  }
  return new Promise(resolve=>{
    const lost=()=>show(lostTitle(),lostText(),lostOptions());
    ledger.listen(lost);
    async function gate(notice=''){
      let state,free;
      try{state=await ledger.read();free=await ledger.free();if(ledger.expired)return lost()}
      catch(e){
        if(ledger.expired)return lost();
        return show(L('一命挑戰　入口關閉','One-life trial unavailable'),
          L('挑戰檔讀不出來，或來自較新的版本。為了不弄壞它，這裡不會改動它。','The trial file is unreadable or from a newer version. It is left exactly as it is.')+'\n'+e.message,[back]);
      }
      const again=e=>gate(e.message==='stale'||e.message==='busy'?L('挑戰檔剛被另一個分頁更新，請再確認一次。\n\n','Another tab just updated the trial file. Please confirm again.\n\n'):
        L('寫入失敗，沒有出發。\n','Could not write. The run has not started.\n')+e.message+'\n\n');
      if(!free)return show(L('另一個分頁正在挑戰中','A run is live in another tab'),
        L('那一趟還在進行。這裡不能出發，也不會結束它。','That run is still in progress. You cannot start here, and this tab will not end it.'),
        [[L('重新檢查','Check again'),()=>gate()],back]);
      if(state.stage==='live')return show(L('上一趟沒有正常結束','The last run did not end properly'),
        notice+L('頁面在挑戰途中關閉或重讀了。那一趟不能接著玩。放棄它之後才能重新出發。那一趟的收穫不會帶回，以前帶回的收藏不受影響。',
          'The page closed or reloaded mid-run. That run cannot be resumed. Abandon it to start again. Nothing from it is kept, and earlier finds are unaffected.'),
        [[L('放棄未完的一趟（不帶回）','Abandon the unfinished run'),()=>ledger.discard(state).then(()=>gate(),again)],back]);
      const owned=TROPHIES.map(id=>L(...ITEMS[id])+(state.trophies.includes(id)?' ✓':id==='moon-clasp'?L('　鱗 ','  scales ')+state.shards+'／3':' —')).join(L('　　','   '));
      const depart=[L('確認出發','Confirm and set out'),()=>ledger.start(state).then(live=>{
          stop.abort();dialog.close();resolve(controller(ledger,live,rules));
        },again)];
      const box=()=>show(L('挑戰收藏箱','Trial keepsakes'),L('只有成功帶回的才會留在這裡。倒下或放棄不會減少它們。這些是紀念品，沒有能力加成，也不會變成正式存檔的物品。',
        'Only what you bring back stays here. Defeat or abandoning never removes it. These are mementos with no stat bonus, and they never become items in your normal save.'),
        [[L('回挑戰整備','Back to the trial gate'),()=>gate()]],state);
      show(L('一命挑戰','One-Life Trial'),notice+variant+(variant&&'\n')+L('收藏　','Keepsakes: ')+owned+'\n\n'+L(
        '從北門出發，沿花徑到王房。\n\n'+
        '帶著　Lv. 73　／　同伴小雨　／　藥水 4 瓶（每趟重新發）\n'+
        '倒下　這一趟立刻結束，不能從入口再戰。本趟還沒帶回的東西全部失去。\n'+
        '安全撤退　在北門內或王房門前，沒有敵人時可以撤退，帶回本趟收穫。進王房後不能撤退。\n'+
        '主動放棄　選單裡隨時可以放棄，但不帶回。\n\n'+
        '挑戰用獨立的挑戰檔。正式存檔不會被讀寫，這裡也不給 Col、EXP、首勝、樓層解鎖或護腕。',
        'Set out from the north gate, along the cliff walk to the boss room.\n\n'+
        'You carry: Lv. 73, Rain as partner, 4 potions (reissued each run).\n'+
        'Defeat: the run ends at once with no retry from the entrance. Anything not yet brought back is lost.\n'+
        'Safe retreat: inside the north gate or at the boss doors, with no enemy near, you may retreat and keep this run’s finds. No retreat inside the boss room.\n'+
        'Abandon: available in the menu at any time, but keeps nothing.\n\n'+
        'The trial uses its own file. Your normal save is never read or written, and no Col, EXP, first clear, floor unlock or cuffs are given here.'),
        [depart,[L('收藏箱','Keepsakes'),box],back]);
    }
    gate();
  });
}
