// MIT · ai_assisted: true · human_reviewed: true
import {creel} from './angling.js';
import {openBasket,simmer} from './life-core.js';
import {stoveControls} from './stove-input.js';
import {plate} from './life-art.js';
import {innMenu,pickCatch,pot,missing} from './inn-menu.js';
import {L} from './hud.js';

const names={
  dawn:['朝霞桂','Dawn laurel'], dusk:['暮星蘭','Dusk orchid'],
  fish:['鮮魚','Fresh fish'],soup:['朝霞花羹','Dawn nectar'],stew:['星降湖魚湯','Starfall chowder'],
  pearl:['珠鱗鯽','Pearl dace'],sun:['向陽鰷','Sunlit minnow'],veil:['紗鯉','Veil carp'],
  star:['星斑鱒','Star trout'],gold:['金花鱸','Golden perch'],red:['赤穗鯛','Redfin bream'],
  poor:['粗製','Rough'],normal:['普通','Regular'],good:['上等','Fine'],perfect:['極品','Perfect']
};
const name=id=>L(...names[id]);
const catchName=id=>{
  const [species,q='normal']=id.replace('054_fish_','').split('@');
  return species==='fish'?name('fish'):name(species)+' · '+name(q);
};
const titles={
  garden:['月桂花事','Wildflowers'],shop:['花冠鋪','Crown atelier'],
  market:['桂花攤','Laurel market'],inn:['餘溫旅店','Afterglow inn']
};
const caption=mode=>({
  garden:L('只摘盛開的兩枝，留住明天的花。','Take two open blooms. Leave the buds for tomorrow.'),
  shop:L('「花戴在左邊，換手的時候就不怕被劍擦到。」　朔姨','“Wear the flowers on your left, away from your sword.” — Shuo'),
  market:L('禾沫收新鮮花枝，花票只在這攤流通。','Hemo trades fresh flowers for tickets. Spend them here only.'),
  inn:L('親手下廚或請店家代煮，享用一碗可回滿 HP 和體力。','Cook or ask the innkeeper. Each bowl restores HP and stamina.')
})[mode];
const button=(job,text,disabled=false,cls='')=>`<button type="button" class="${cls}" data-job="${job}" ${disabled?'disabled':''}>${text}</button>`;

function choices(mode,b,id,inn){
  const n=b.count(id);
  if(mode==='garden'){
    return `<p>${L('花籃','Basket')} × ${n}</p>${button('pick:'+id,L('採下兩枝','Pick two'))}`;
  }
  if(mode==='shop'){
    const owned=b.count('crown-'+id),worn=b.worn===id;
    return `<p>${owned?(worn?L('佩戴中','Worn'):L('已收藏','Collected')):name(id)+'　'+n+' / 2'}</p>`+
      (owned?button('wear:'+id,worn?L('摘下','Take off'):L('戴上','Put on')):
        button('weave:'+id,L('編織並戴上','Weave & wear'),n<2));
  }
  if(mode==='market'){
    const q=b.quote(id);
    return `<p>${L('持有','Owned')} × ${n}</p>`+button('buy:'+id,L('買入','Buy')+'　−'+q.buy,q.buy>b.tickets)+
      (id==='fish'?'':button('sell:'+id,L('賣出','Sell')+'　+'+q.sell,!n,'quiet'));
  }
  const soup=id==='soup',{menu,chosen}=inn,use=pot(menu,id,chosen);
  const ingredient=soup?name('dawn')+'　'+menu.dawn+' / 1':menu.usable.length?
    `<select aria-label="${L('選擇魚獲，消耗一尾','Choose one fish')}">${menu.usable.map(f=>`<option value="${f}"${f===chosen?' selected':''}>${catchName(f)} × ${b.count(f)}</option>`).join('')}</select>`+
    // Only a catch can be set aside. Stall fish is bought to be cooked.
    button('hold',L('先留著','Keep'),chosen==='fish','quiet'):
    L('鮮魚或湖魚　0 / 1','Fish　0 / 1');
  const line=use?potLine(use)+'　'+L('煮後剩 ','leaves ')+use.left:{
    flower:L('到花冠鋪前的花車採，或到桂花攤買。','Pick at the florist’s cart, or buy at the stall.'),
    fish:L('到桂花攤買鮮魚，或到星降湖釣台下竿。','Buy fish at the stall, or cast at the lake pier.'),
    held:L('湖魚都先留著了，取消保留才能下鍋。','Every catch is kept. Release one to cook.')
  }[missing(menu,id,chosen)];
  return `<p>${ingredient}</p><p class="inn-pot" data-pot="${id}">${line}</p>`+button('cook:'+id,L('下廚','Cook'),!use)+
    button('eat:'+id,L('享用','Eat')+' × '+n,!n,'quiet');
}
const potLine=use=>L('這一鍋用 ','Uses ')+(use.id==='dawn'?name('dawn'):catchName(use.id))+' × '+use.use;
function pantry(menu){
  const stack=f=>catchName(f.id)+' × '+f.count,row=(head,body)=>`<div><b>${head}</b>${body}</div>`;
  const lake=menu.fish.filter(f=>!f.bought),bought=menu.fish.find(f=>f.bought)?.count||0;
  return `<section class="inn-pantry" tabindex="-1" aria-label="${L('食材與成品','Pantry and dishes')}">`+
    row(L('食材','Pantry'),`<span>${name('dawn')} × ${menu.dawn}</span><span>${L('桂花攤鮮魚','Stall fish')} × ${bought}</span>`)+
    row(L('湖魚','Catch'),lake.map(f=>f.held?button('free:'+f.id,stack(f)+'　'+L('先留著 · 取消','kept · release'),false,'quiet'):
      `<span>${stack(f)}</span>`).join('')||L('魚簍裡還沒有釣獲','No catch in the creel yet'))+
    row(L('成品','Dishes'),`<span>${name('soup')} × ${menu.bowls.soup}</span><span>${name('stew')} × ${menu.bowls.stew}</span>${L('享用後才回復','Restores when eaten')}`)+
    '</section>';
}
// life.css is outside this work card. These few rules ride with the dialog.
const innStyle=`<style>
#laurel-life[data-place=inn] svg.life-plate{height:clamp(72px,12vh,128px)}
#laurel-life .inn-pot{margin:-10px 0 8px;line-height:20px;min-height:20px;font-size:13px;color:#ffdc95}
#laurel-life .life-plate+.inn-pot{margin:4px 0 0;font-size:15px}
#laurel-life .inn-pantry{margin-top:10px;padding:6px 12px;text-align:left;font-size:14px;line-height:25px;color:#c9edf0;border:1px solid #afd3d044}
#laurel-life .inn-pantry b{display:inline-block;min-width:4.2em;color:#ffdc95}
#laurel-life .inn-pantry span{display:inline-block;margin-right:16px}
#laurel-life .inn-pantry button,#laurel-life button[data-job=hold]{padding:2px 10px;min-width:0;margin:0 12px 0 0;font-size:13px}
#laurel-life button[data-job=hold]{margin:0 0 0 8px}
#laurel-life[data-place=inn] select{max-width:calc(100% - 84px)}
</style>`;

export function createLife({practice,onCrown=()=>{},onMeal=()=>{}}){
  const bag=creel(practice);
  let box,b,mode,close,raf,work,back,busy=false,writing=false,wear='',version=0;
  // Kitchen choices live for one visit only. Nothing here is saved.
  let chosen='';const held=new Set();
  // Experiment, only ?onepress=1. The chosen mode lasts for one visit, like the kept fish.
  const onePress=new URLSearchParams(globalThis.location?.search).get('onepress')==='1';
  let tap=false,stove=null;
  const q=s=>box.querySelector(s);
  function update(data){
    b=data;wear=b.worn;onCrown(wear);
  }
  openBasket(bag).then(data=>{if(!version)update(data)}).catch(()=>{ /* Report unavailable storage on interaction. */ });
  function cancel(){
    cancelAnimationFrame(raf);
    b?.gather.cancel();work?.abort();work=null;back=null;stove=null;
  }
  function leave(force=false){
    if(!box||writing&&!force)return;
    version++;cancel();
    window.removeEventListener('blur',pause);
    document.removeEventListener('visibilitychange',pause);
    box.close();box.remove();box=null;busy=false;held.clear();tap=false;
    const done=close;close=null;done?.();
  }
  function pause(){
    // A focus loss must not leave a held burner on, or harvest by waiting in the background.
    if(writing)return;
    work?.release();stove?.cancel();
    if(b?.gather.active)draw(L('採集已中斷，花還留在枝頭。','Interrupted. The flowers are still here.'));
  }
  function note(s){q('output').textContent=s}
  function draw(message='',focus=''){
    cancel();
    const items=mode==='inn'?['soup','stew']:mode==='market'?['dawn','dusk','fish']:['dawn','dusk'];
    const inn=mode==='inn'&&{menu:innMenu(b,held)};
    if(inn)chosen=inn.chosen=pickCatch(inn.menu,chosen);
    const count=mode==='market'?L('花票','Tickets')+' × '+b.tickets:
      L('採集','Gather')+' '+b.xp('gather')+'　'+L('編花','Weave')+' '+b.xp('weave')+'　'+L('料理','Cook')+' '+b.xp('cook');
    q('main').innerHTML=`<div class="life-row">${items.map(id=>{
      const label=mode==='shop'?L(id==='dawn'?'朝霞花冠':'暮星花冠',id==='dawn'?'Dawn crown':'Dusk crown'):name(id);
      return `<article>${plate(id,mode)}<h3>${label}</h3>${choices(mode,b,id,inn)}</article>`;
    }).join('')}</div>${inn?pantry(inn.menu):''}
    <div class="life-count">${count}</div>`;
    note(message||caption(mode));
    if(mode==='garden')cool();
    // focus may list fallbacks. 'pantry' is a neutral stop that activates nothing.
    const find=f=>f==='select'?q('select'):f==='pantry'?q('.inn-pantry'):f&&q('[data-job="'+f+'"]:enabled');
    const target=[].concat(focus).map(find).find(Boolean);
    (target||q('main button:enabled')||q('[data-job="exit"]')).focus({preventScroll:true});
  }
  function cool(){
    let more=false;
    for(const id of ['dawn','dusk']){
      const btn=q('[data-job="pick:'+id+'"]'),time=Math.ceil((b.readyAt[id]-Date.now())/1000);
      btn.disabled=time>0;
      const s=time>0?L('再等 ','Ready in ')+time+' s':L('採下兩枝','Pick two');
      if(btn.textContent!==s)btn.textContent=s;
      more||=time>0;
    }
    if(more)raf=requestAnimationFrame(cool);
  }
  function error(){
    cancel();
    q('main').innerHTML='';
    note(L('無法存取花籃。請檢查瀏覽器的本機儲存設定。','Basket unavailable. Check your local storage settings.'));
    q('[data-job="exit"]').focus();
  }
  async function settle(job,options={}){
    cancelAnimationFrame(raf);work=null;stove=null;writing=true;
    const stamp=version,[action,id]=job.split(':');
    try{
      const result=await b.apply(job,options);
      if(stamp!==version)return;
      if(result?.event?.effect?.heal)onMeal(id);
      const data=await openBasket(bag);
      if(stamp!==version)return;
      update(data);
      const {catchId,meal}=options,cooking=action==='cook';
      // Made and eaten are two different lines. Only a committed result may say either.
      const text=result&&{
        pick:name(id)+' × 2　'+L('已放進花籃','added to basket'),
        eat:L('窗外一聲鯨鳴。吃掉一碗','A whale calls. You finish a bowl of ')+name(id)+L('，還剩 ',', ')+b.count(id)+
          L(' 碗。HP 與體力已回滿。',' left. HP and stamina restored.'),
        cook:cooking&&(meal.status==='skipped'?L('店家代煮好了：','The cook made '):L('做好了：','You made '))+
          name(id)+' · '+name(result.quality)+' × '+result.amount+L(' 碗。',' bowl. ')+
          L('用掉 ','Used ')+(id==='soup'?name('dawn'):catchName(catchId))+L(' × 1。',' × 1.')+
          L('現有 ',' You hold ')+b.count(id)+L(' 碗，還沒吃。',', not eaten yet.'),
        weave:L('花冠戴好了，去湖邊拍張照吧。','Crown on. How about a lakeside portrait?'),
        wear:wear?L('已戴上花冠','Crown equipped'):L('已收好花冠','Crown stored'),
        buy:name(id)+' +1',sell:name(id)+' −1'
      }[action];
      const gone=cooking&&id==='stew'&&!data.fish.includes(catchId);
      const stale=L('花籃有變動。','Basket changed. ')+(action==='eat'?L('沒有吃到，HP 與體力沒有變。','Nothing was eaten. HP and stamina are unchanged.'):
        !cooking?L('已重新查看，請再試一次。','Please try again.'):
        gone?catchName(catchId)+L(' 已不在，這一鍋沒做，也沒換別尾。請重新選料。',' is gone. Nothing was cooked or swapped in. Choose again.'):
        L('這一鍋沒做，食材沒扣。請再試一次。','Nothing was cooked or used. Please try again.'));
      // After a pot the focus returns to the ingredient choice, never to Eat: a second
      // Enter must not finish the bowl just made, or start a pot with another fish.
      draw(result?text:stale,action==='weave'?'wear:'+id:
        cooking&&(result||gone)?[id==='stew'?'select':'cook:'+id,'pantry']:job);
    }catch{if(stamp===version)error()}
    finally{if(stamp===version)writing=false}
  }
  function pick(id){
    if(!b.gather.start(id).ok)return;
    cancelAnimationFrame(raf);
    note(L('避開花苞，輕輕折下花枝。','Gently cut the stems clear of the buds.'));
    q('main').innerHTML=`${plate(id,mode)}<progress aria-label="${L('採花','Pick')}" max="1" value="0"></progress>${button('back',L('取消採集','Cancel'))}`;
    q('main button').focus();
    function grow(){
      q('progress').value=b.gather.progress();
      if(b.gather.progress()>=1)settle('pick:'+id);
      else raf=requestAnimationFrame(grow);
    }
    grow();
  }
  function cook(id){
    // The pot keeps the exact stack chosen on the menu until it is served or dropped.
    const catchId=id==='stew'?chosen:undefined,use=pot(innMenu(b,held),id,catchId);
    if(!use)return draw();
    const using=(id==='stew'?catchName(catchId):name('dawn'))+' × '+use.use;
    work=simmer(id);
    back=()=>draw(L('已取消。','Cancelled. ')+using+L('　沒有下鍋，食材還在。',' did not go in. Nothing was used.'),'cook:'+id);
    q('main').innerHTML=`${plate(id,mode)}<p class="inn-pot">${potLine(use)}　·　${L('起鍋成功才扣料，煮後剩 ','Used only when served, leaving ')+use.left}</p>
      <div class="life-meter"><i></i><b></b></div>
      <div class="life-stove">${button('fire','')}${button('assist',L('請店家代煮','Ask the cook'),false,'quiet')}${button('back',L('取消','Cancel'),false,'quiet')}</div>`;
    const fire=q('[data-job="fire"]');
    let last=performance.now(),phase='',heated=false;
    function drawHeat(){
      if(!work||writing)return;
      const now=performance.now(),s=work.step(Math.min(.3,(now-last)/1000));last=now;
      if(work.done){
        const meal=work.result();
        if(meal.status==='fail')draw(L('火候過頭，這一鍋沒有做成。','Overcooked. No dish was made. ')+using+L('　沒有扣，還在。',' was not used.'),'cook:'+id);
        else settle('cook:'+id,{catchId,meal});
        return;
      }
      stove?.sync();
      const chop=s.phase==='chop',heat=s.phase==='heat',key=s.phase+(stove?.key||'');
      if(phase!==key){
        note(chop?L('均勻切三刀。','Make three even cuts.'):heat?stove?.note()||
          L('按住加火，放開降溫。指針留在青色區內 0.8 秒。','Hold to heat, release to cool. Stay in the mint zone for 0.8 s.'):
          L('趁熱盛起，指針越靠近青色區中央越好。','Serve hot. Aim for the middle of the mint zone.'));
        phase=key;
      }
      const txt=chop?L('切料','Chop')+'　'+s.chops+'/3':heat?stove?.text()||L('按住加火','Hold to heat'):L('起鍋','Serve');
      if(fire.textContent!==txt)fire.textContent=txt;
      q('.life-meter i').hidden=chop;
      q('.life-meter b').style.left=(chop?s.chops/3:heat?s.heat:Math.min(1,s.doneness/.28))*100+'%';
      raf=requestAnimationFrame(drawHeat);
    }
    fire.onpointerdown=e=>{
      heated=work?.phase==='heat';
      if(e.button!==0||!heated)return;
      fire.setPointerCapture(e.pointerId);work.press();
    };
    fire.onlostpointercapture=fire.onpointerup=()=>work?.release();
    fire.onkeydown=e=>{
      if(!['Space','Enter','NumpadEnter'].includes(e.code))return;
      if(e.repeat){e.preventDefault();return}
      if(work?.phase==='heat'){e.preventDefault();work.press()}
    };
    fire.onkeyup=fire.onblur=()=>work?.release();
    fire.onclick=e=>{
      if(e.detail&&heated)return;
      if(work?.phase==='chop'){work.press();work.release()}
      else if(work?.phase==='serve')work.choose({serve:true});
    };
    // Replaces the handlers above for both modes, so hold and one-press clean up alike.
    if(onePress)stove=stoveControls({work,fire,tap,L,remember:on=>{tap=on}});
    fire.focus();drawHeat();
  }
  function click(e){
    const job=e.target.closest('button')?.dataset.job;
    if(!job||writing||e.detail>1)return;
    const [action,id]=job.split(':');
    if(action==='exit')leave();
    else if(action==='back')(back||draw)();
    else if(action==='hold'){
      const kept=chosen;
      if(!kept||kept==='fish')return;
      held.add(kept);
      draw(catchName(kept)+L('　先留著，這次不會下鍋。離開廚房後恢復。',' is kept out of the pot for this visit.'),'free:'+kept);
    }else if(action==='free'){
      held.delete(id);
      draw(catchName(id)+L('　放回選料清單。',' is back on the list.'),'select');
    }
    else if(action==='assist')work?.autoComplete();
    else if(action==='cook')cook(id);
    else if(action==='pick')pick(id);
    else if(action!=='fire')settle(job);
  }
  async function open(place,done){
    if(busy)return;
    const stamp=++version;
    busy=true;mode=place;close=done;
    box=document.createElement('dialog');box.id='laurel-life';box.dataset.place=place;
    box.setAttribute('aria-labelledby','life-name');
    box.innerHTML=`<header><small>FLOOR 054　 /　 LAUREL CITY</small>
      <h2 id="life-name">${L(...titles[mode])}</h2>
      ${button('exit',L('離開　Esc','Leave　Esc'),'','quiet')}</header>
      <output aria-live="polite">…</output><main></main>${mode==='inn'?innStyle:''}
      <footer>${L('花車與星降湖採花　·　花冠鋪編花　·　桂花攤買賣　·　旅店料理','Pick at the cart or lake　·　Weave at the florist　·　Trade at the stall　·　Cook at the inn')}</footer>`;
    document.body.append(box);
    box.oncancel=e=>{e.preventDefault();leave()};
    box.onkeydown=e=>{
      if(e.repeat&&['Space','Enter','NumpadEnter'].includes(e.code))e.preventDefault();
      if(e.key!=='Tab')return;
      const nodes=[...box.querySelectorAll('button:enabled,select')];
      const first=nodes[0],last=nodes.at(-1);
      if(!nodes.includes(e.target)){e.preventDefault();(e.shiftKey?last:first).focus();return}
      if(e.shiftKey&&e.target===first){e.preventDefault();last.focus()}
      else if(!e.shiftKey&&e.target===last){e.preventDefault();first.focus()}
    };
    box.onclick=click;
    box.onchange=e=>{
      if(writing||mode!=='inn'||!e.target.matches('select'))return;
      chosen=e.target.value;draw('','select');
    };
    box.showModal();
    window.addEventListener('blur',pause);
    document.addEventListener('visibilitychange',pause);
    try{
      const data=await openBasket(bag);
      if(stamp===version){update(data);draw()}
    }catch{if(stamp===version)error()}
  }
  return {bag,open,get crown(){return wear},get busy(){return busy},destroy(){leave(true);version++}};
}
