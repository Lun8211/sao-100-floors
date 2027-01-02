// MIT · ai_assisted: true · human_reviewed: true
// E 廚房單按加熱（?onepress=1）：同一串開關火時間，按住與單按逐步相同；每個意圖只消費一次；
// 離開 heat 一定關火；模式控制不進交易。另單獨驗 check-054-q2.mjs 第 94–102 行裡與檔頭無關的斷言。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {simmer} from '../../../docs/demos/floor-054/life-core.js';
import {stoveInput} from '../../../docs/demos/floor-054/stove-input.js';

const demo=new URL('../../../docs/demos/floor-054/',import.meta.url);
const DT=.02;
// 瀏覽器實際送來的順序。pointer：按下、放開、click。Enter：keydown 時就 click。Space：keyup 後 click。assist：只有 click。
// down 回傳這次按壓的編號；頁面在放開後的下一個工作才用同一個編號呼叫 idle。
const down=s=>{s.last=s.down()},idle=s=>s.idle(s.last);
const PRESS={
  pointer:s=>{down(s);s.up();s.click();idle(s)},
  enter:s=>{down(s);s.click();s.up();idle(s)},
  space:s=>{down(s);s.up();s.click();idle(s)},
  assist:s=>s.click()
};
const HOLD_ON={pointer:s=>down(s),enter:s=>{down(s);s.click()},space:s=>down(s)};
const HOLD_OFF={pointer:s=>{s.up();s.click();idle(s)},enter:s=>{s.up();idle(s)},space:s=>{s.up();s.click();idle(s)}};

// 計數包裝：每次真正送進模型的 press／release／choose 都記下來。
function counted(item){
  const w=simmer(item),n={press:0,release:0,choose:0};
  return {w,n,work:{get phase(){return w.phase},get done(){return w.done},
    press(){n.press++;return w.press()},release(){n.release++;return w.release()},
    choose(c){n.choose++;return w.choose(c)}}};
}
const snap=w=>{const s=w.state;return [s.phase,s.heat,s.doneness,s.burn,s.inBand,s.holding].join(' ')};

// timeline：{步數:[意圖…]}。on／off 是開關火意圖，chop／serve 是一次完整按壓，letgo 是按住模式手指最後離開（單按無此動作）。
function play(item,mode,device,timeline,steps){
  const {w,n,work}=counted(item),s=stoveInput(work),rows=[];
  s.mode(mode==='tap');
  for(let i=0;i<steps&&!w.done;i++){
    for(const what of timeline[i]||[]){
      if(what==='abort'){w.abort();s.cancel()}
      else if(what==='chop'||what==='serve')PRESS[device](s);
      else if(mode==='tap'){if(what!=='letgo')PRESS[device](s)}
      else if(what==='on')HOLD_ON[device](s);
      else HOLD_OFF[device](s);
    }
    if(w.done)break;
    w.step(DT);s.sync();
    rows.push(snap(w));
  }
  return {rows,result:w.result(),lit:s.lit,n};
}
// 對照：直接對共用模型 press／release，並在離開 heat 的那一步之後 release（E.md 的「先 release 再一步」）。
function reference(item,timeline,steps){
  const w=simmer(item),rows=[];
  let was=w.phase;
  for(let i=0;i<steps&&!w.done;i++){
    for(const what of timeline[i]||[]){
      if(what==='abort')w.abort();
      else if(what==='chop'){w.press();w.release()}
      else if(what==='serve')w.choose({serve:true});
      else if(what==='letgo')w.release();
      else{assert.equal(w.phase,'heat','開關火意圖只排在 heat');what==='on'?w.press():w.release()}
    }
    if(w.done)break;
    w.step(DT);
    if(was!==w.phase){was=w.phase;w.release()}
    rows.push(snap(w));
  }
  return {rows,result:w.result()};
}

const chops={0:['chop'],15:['chop'],30:['chop']};
const CASES={
  // E.md 的固定輸入：三刀，各隔 .3 秒；按住 60 步、放開 15 步、按住 7 步；進 serve 後等 40 步起鍋。
  normal:[{...chops,45:['on'],105:['off'],120:['on'],167:['serve']},400,'success'],
  // 一直開著火：指針衝出青色區，燒到失敗。
  overheat:[{...chops,45:['on']},900,'fail'],
  // 加熱途中放棄。
  abandon:[{...chops,45:['on'],80:['abort']},400,'aborted'],
  // 臨界長按：最後一次開火跨過 heat→serve 之後很久才放手，再過一會才起鍋。
  longPress:[{...chops,45:['on'],105:['off'],120:['on'],200:['letgo'],230:['serve']},400,'success'],
  // 交界前一小步關火：第 126 步原本會帶著火翻到 serve，這裡在同一步之前先關。
  beforeEdge:[{...chops,45:['on'],105:['off'],120:['on'],126:['off'],167:['serve']},400,'success']
};

test('E.md 固定輸入：進 serve 當下熱度 0.513；不關火再一步 0.522，先關火再一步 0.507',()=>{
  const run=manual=>{
    const w=simmer('stew');
    for(let i=0;i<3;i++){w.press();w.release();w.step(.3)}
    for(const [hold,n] of [[1,60],[0,15],[1,7]]){hold?w.press():w.release();for(let i=0;i<n;i++)w.step(DT)}
    const at=[w.phase,w.state.heat];
    if(manual)w.release();
    w.step(DT);
    return [...at,w.state.heat];
  };
  assert.deepEqual(run(false),['serve',.513,.522],'共用模型原樣：按住跨階段仍升溫');
  assert.deepEqual(run(true),['serve',.513,.507]);
});

for(const item of ['soup','stew'])for(const [name,[timeline,steps,status]] of Object.entries(CASES)){
  test(`${item} · ${name}：按住與單按、三種輸入，逐步與對照模型相同`,()=>{
    const ref=reference(item,timeline,steps),table=ref.rows.map((row,i)=>[i,(timeline[i]||[]).join('+'),...row.split(' ')]);
    assert.equal(ref.result.status,status);
    for(const mode of ['hold','tap'])for(const device of ['pointer','enter','space']){
      const got=play(item,mode,device,timeline,steps);
      table.forEach((line,i)=>line.push(got.rows[i]===ref.rows[i]?'same':got.rows[i]??'missing'));
      table.at(-1).result=(table.at(-1).result||[['reference',JSON.stringify(ref.result)]]).concat([[mode+'/'+device,JSON.stringify(got.result)]]);
      assert.deepEqual(got.rows,ref.rows,`${mode}/${device} 逐步的階段、熱度、熟度、焦度、區內秒數、是否加熱`);
      assert.deepEqual(got.result,ref.result,`${mode}/${device} 結果與評分`);
      assert.equal(got.lit,false,`${mode}/${device} 結束後火是關的`);
      assert.equal(got.n.choose,Object.values(timeline).flat().filter(x=>x==='serve').length,'起鍋只在明確的起鍋按壓發生');
    }
    // ONEPRESS_DUMP=資料夾：把逐步表寫成 CSV 交回，不影響斷言。
    if(process.env.ONEPRESS_DUMP)writeFileSync(new URL(`${item}-${name}.csv`,pathToFileURL(process.env.ONEPRESS_DUMP+'/')),
      'step,intent,phase,heat,doneness,burn,inBand,holding,hold/pointer,hold/enter,hold/space,tap/pointer,tap/enter,tap/space\n'+
      table.map(l=>l.join(',')).join('\n')+'\n\nwho,result\n'+table.at(-1).result.map(([who,r])=>who+',"'+r.replaceAll('"','""')+'"').join('\n')+'\n');
    if(name==='normal'){
      assert.equal(ref.rows[126].split(' ').slice(0,2).join(' '),'serve 0.513');
      assert.equal(ref.rows[127].split(' ')[1],'0.507','離開 heat 後先關火');
    }
  });
}

test('單按：每種輸入一次只切換一次，正常放開不關火',()=>{
  for(const device of ['pointer','enter','space','assist']){
    const {w,n,work}=counted('soup'),s=stoveInput(work);
    s.mode(true);
    for(let i=0;i<3;i++)PRESS[device](s);
    assert.equal(w.phase,'heat',device);
    assert.deepEqual([s.lit,w.state.holding],[false,false],device+' 切料最後一下的放開不會開火');
    w.step(DT);s.sync();   // 進 heat 的例行關火先算掉，之後只數按壓本身
    const before={...n};
    PRESS[device](s);
    assert.deepEqual([s.lit,w.state.holding,n.press-before.press,n.release-before.release],[true,true,1,0],device+' 開火');
    w.step(DT);s.sync();
    assert.equal(s.lit,true,device+' 放開後仍在加熱');
    PRESS[device](s);
    assert.deepEqual([s.lit,w.state.holding,n.press-before.press,n.release-before.release],[false,false,1,1],device+' 關火');
    assert.equal(n.choose,0);
  }
});

test('按住：按下加熱、放開冷卻；沒有指標的 click 在 heat 不做事',()=>{
  const {w,n,work}=counted('soup'),s=stoveInput(work);
  for(let i=0;i<3;i++)PRESS.pointer(s);
  down(s);assert.equal(w.state.holding,true);
  s.up();s.click();idle(s);assert.equal(w.state.holding,false);
  const press=n.press;
  s.click();
  assert.deepEqual([n.press,w.state.holding,s.lit],[press,false,false]);
});

test('取消類：滑出放開、pointercancel、失焦、切模式都關火，隨後的合成 click 不再動作',()=>{
  for(const end of ['slide','cancel','mode']){
    const {w,n,work}=counted('stew'),s=stoveInput(work);
    s.mode(true);
    for(let i=0;i<3;i++)PRESS.pointer(s);
    down(s);assert.equal(s.lit,true);
    if(end==='slide'){s.up(false);s.click();idle(s)}
    else if(end==='cancel')s.cancel();
    else s.mode(false);
    assert.deepEqual([s.lit,w.state.holding,n.choose],[false,false,0],end);
    if(end==='mode')assert.equal(s.tap,false);
    w.step(DT);s.sync();
    assert.equal(w.state.heat,0,end+' 之後不再升溫');
  }
});

test('熱度最後一下：按壓始於 heat，放開與 click 落在 serve 也不起鍋；之後獨立的一次按壓才起鍋',()=>{
  for(const mode of ['hold','tap'])for(const device of ['pointer','enter','space']){
    const {w,n,work}=counted('stew'),s=stoveInput(work);
    s.mode(mode==='tap');
    for(let i=0;i<3;i++){PRESS[device](s);for(let k=0;k<15;k++){w.step(DT);s.sync()}}
    const heat=steps=>{for(let k=0;k<steps;k++){w.step(DT);s.sync()}};
    if(mode==='hold'){HOLD_ON[device](s);heat(60);HOLD_OFF[device](s);heat(15)}
    else{PRESS[device](s);heat(60);PRESS[device](s);heat(15)}
    // 最後一次按下發生在 heat，階段在按著的時候翻到 serve。
    down(s);if(device==='enter')s.click();
    heat(7);
    assert.equal(w.phase,'serve',mode+'/'+device);
    assert.deepEqual([s.lit,w.state.holding],[false,false],'翻到 serve 就關火');
    s.up();if(device!=='enter')s.click();idle(s);
    assert.deepEqual([w.done,n.choose],[false,0],mode+'/'+device+' 放開沒有變成起鍋');
    heat(20);
    PRESS[device](s);
    assert.deepEqual([w.done,n.choose,w.result().status],[true,1,'success'],mode+'/'+device);
  }
});

test('serve 階段不能再加熱：兩種模式的按壓都只會起鍋一次',()=>{
  for(const mode of ['hold','tap']){
    const {w,n,work}=counted('soup'),s=stoveInput(work);
    s.mode(mode==='tap');
    for(let i=0;i<3;i++)PRESS.pointer(s);
    s.down();for(let k=0;k<200&&w.phase==='heat';k++){
      w.step(DT);s.sync();
      if(w.state.heat>.6&&s.lit){mode==='tap'?PRESS.pointer(s):HOLD_OFF.pointer(s)}
      else if(w.state.heat<.45&&!s.lit){mode==='tap'?PRESS.pointer(s):HOLD_ON.pointer(s)}
    }
    assert.equal(w.phase,'serve');
    const press=n.press;
    PRESS.pointer(s);PRESS.pointer(s);
    assert.deepEqual([n.press,n.choose,w.done],[press,1,true],'serve 的按壓不送 press；結束後的第二下不再送出');
  }
});

test('被 Q2.3／Q2.6 檔頭斷言擋住的功能斷言，單獨驗：廚房畫面不自行儲存，留魚隨離開清空',()=>{
  for(const file of ['inn-menu.js','life.js','stove-input.js']){
    const source=readFileSync(new URL(file,demo),'utf8');
    assert.doesNotMatch(source,/localStorage|sessionStorage|indexedDB|document\.cookie/,file);
  }
  const life=readFileSync(new URL('life.js',demo),'utf8');
  assert.match(life,/held\.clear\(\)/,'kept fish end with the visit');
});

test('開關與範圍：只有 onepress 完全等於 1 才接上；模式不進存檔、不經交易',()=>{
  const life=readFileSync(new URL('life.js',demo),'utf8'),stove=readFileSync(new URL('stove-input.js',demo),'utf8');
  assert.match(life,/get\('onepress'\)==='1'/);
  assert.match(life,/tap=false/,'離開廚房清掉模式');
  assert.doesNotMatch(stove,/data-job|dataset\.job|settle|apply\(|commitBasket|\bimport\b|fetch\(/,'模式控制沒有 data-job，也碰不到花籃');
  assert.doesNotMatch(readFileSync(new URL('game.js',demo),'utf8'),/onepress/,'game.js 沒有為這項實驗改動');
});

// Q2 separately requires human sign-off. Keep explicit provenance before and after that review.
test('來源檔頭須明示 AI 協作與布林審校值，不遺漏、重複或寫成字串',()=>{
  const valid=/^\/\/ MIT · ai_assisted: true · human_reviewed: (true|false)$/;
  for(const file of ['life.js','stove-input.js']){
    const header=readFileSync(new URL(file,demo),'utf8').split(/\r?\n/)[0];
    assert.match(header,valid,file);
    const prefix=header.slice(0,header.lastIndexOf(' ')+1);
    for(const state of ['false','true'])assert.match(prefix+state,valid);
    for(const bad of [prefix,prefix+'yes',prefix+'"true"',header+' · human_reviewed: false',
      header.split(' · human_reviewed')[0],header.replace('ai_assisted: true · ',''),header.replace('ai_assisted: true','ai_assisted: false')])
      assert.doesNotMatch(bad,valid);
  }
});

// --- 按鈕接線。用最小的假元素餵瀏覽器會送的事件順序；真瀏覽器的順序由 check-054-onepress.py 實走。 ---
import {stoveControls} from '../../../docs/demos/floor-054/stove-input.js';
function bench(item,tap=false){
  const el=()=>({a:{},textContent:'',setAttribute(k,v){this.a[k]=String(v)},removeAttribute(k){delete this.a[k]},getAttribute(k){return this.a[k]??null}});
  const page={lang:'zh-Hant'},made=[],kept=[];
  const doc={documentElement:page,createElement:tag=>{const b={...el(),tag};made.push(b);return b}};
  const fire={...el(),ownerDocument:doc,parentElement:{append:x=>{x.placed=true}},captured:0,
    setPointerCapture(){this.captured++},getBoundingClientRect:()=>({left:0,right:100,top:0,bottom:40})};
  const {w,n,work}=counted(item),L=(a,b)=>page.lang==='en'?b:a;
  const stove=stoveControls({work,fire,tap,L,remember:on=>kept.push(on)});
  const key=(code,repeat=false)=>({code,repeat,prevented:false,preventDefault(){this.prevented=true}});
  const inside={clientX:50,clientY:20},outside={clientX:50,clientY:-90};
  const mouse=(at=inside)=>{fire.onpointerdown({button:0,pointerId:1});fire.onpointerup(at);fire.onlostpointercapture();fire.onclick({detail:1})};
  const tick=()=>new Promise(r=>setTimeout(r));
  return {w,n,fire,mode:made[0],made,kept,page,stove,key,mouse,inside,outside,tick};
}

test('接線：模式鈕沒有 job、預設按住；單按的火力鈕帶 aria-pressed 與文字形狀，離開 heat 就拿掉',async()=>{
  const t=bench('soup');
  assert.equal(t.made.length,1);
  assert.deepEqual([t.mode.tag,t.mode.type,t.mode.className,t.mode.placed,t.mode.dataset],['button','button','quiet',true,undefined]);
  assert.deepEqual([t.mode.a['aria-pressed'],t.mode.a['aria-label'],t.mode.textContent],['false','單按模式','單按模式　○ 關']);
  assert.deepEqual([t.stove.text(),t.stove.note()],['',''],'按住模式沿用原本的字');
  t.mode.onclick({detail:2});assert.deepEqual(t.kept,[],'連點第二下不算');
  t.mode.onclick({detail:1});
  assert.deepEqual([t.kept,t.mode.a['aria-pressed'],t.mode.textContent],[[true],'true','單按模式　● 開']);
  for(let i=0;i<3;i++)t.mouse();
  await t.tick();
  assert.equal(t.w.phase,'heat');
  assert.equal(t.fire.captured,0,'切料不抓指標');
  t.w.step(DT);t.stove.sync();
  assert.deepEqual([t.fire.a['aria-pressed'],t.fire.a['aria-label'],t.stove.text()],['false','爐火','爐火　○ 關']);
  t.mouse();await t.tick();
  assert.deepEqual([t.fire.a['aria-pressed'],t.stove.text(),t.w.state.holding,t.fire.captured],['true','爐火　● 開',true,1],'按下開火；正常放開連帶失去指標擷取，火還在');
  assert.match(t.stove.note(),/按一下開火，再按一下關火/);
  t.mouse();await t.tick();
  assert.deepEqual([t.fire.a['aria-pressed'],t.w.state.holding],['false',false]);
  // 開著火讓它自己翻到 serve。
  t.mouse();
  for(let i=0;i<400&&t.w.phase==='heat';i++){
    t.w.step(DT);t.stove.sync();
    if(t.w.state.heat>.6&&t.w.state.holding)t.mouse();
    else if(t.w.state.heat<.45&&!t.w.state.holding&&t.w.phase==='heat')t.mouse();
  }
  await t.tick();
  assert.equal(t.w.phase,'serve');
  assert.deepEqual([t.fire.a['aria-pressed'],t.fire.a['aria-label'],t.w.state.holding,t.n.choose],[undefined,undefined,false,0]);
  t.mouse();
  assert.deepEqual([t.w.done,t.n.choose],[true,1]);
});

test('接線：鍵盤長按的自動重複只算一次；右鍵不算；滑出放開、pointercancel、無放開就失去擷取、失焦、切語言都關火',async()=>{
  const t=bench('stew',true);
  for(let i=0;i<3;i++)t.mouse();
  await t.tick();
  const lit=()=>[t.fire.a['aria-pressed'],t.w.state.holding];
  // Space：keydown、重複十次、keyup、click。
  const first=t.key('Space');t.fire.onkeydown(first);
  const repeats=Array.from({length:10},()=>t.key('Space',true));repeats.forEach(e=>t.fire.onkeydown(e));
  assert.deepEqual([first.prevented,repeats.every(e=>e.prevented),...lit()],[false,true,'true',true]);
  t.fire.onkeyup(t.key('Space'));t.fire.onclick({detail:0});await t.tick();
  assert.deepEqual(lit(),['true',true],'放開後仍開著，隨後的 click 不再切換');
  assert.equal(t.n.press,4,'三刀加一次開火');
  // Enter：keydown 當下就有 click。
  t.fire.onkeydown(t.key('Enter'));t.fire.onclick({detail:0});t.fire.onkeyup(t.key('Enter'));await t.tick();
  assert.deepEqual(lit(),['false',false]);
  t.fire.onkeydown(t.key('KeyA'));t.fire.onkeyup(t.key('KeyA'));
  t.fire.onpointerdown({button:2,pointerId:1});
  assert.deepEqual(lit(),['false',false],'其他鍵與右鍵不動火');
  // 沒有指標也沒有按鍵的 click（輔助操作）：切一次。
  t.fire.onclick({detail:0});assert.deepEqual(lit(),['true',true]);
  t.fire.onclick({detail:0});assert.deepEqual(lit(),['false',false]);
  const ends={
    滑出放開:()=>{t.fire.onpointerup(t.outside);t.fire.onlostpointercapture();t.fire.onclick({detail:1})},
    pointercancel:()=>{t.fire.onpointercancel();t.fire.onlostpointercapture()},
    無放開就失去擷取:()=>t.fire.onlostpointercapture(),
    失焦:()=>t.fire.onblur(),
    視窗失焦:()=>t.stove.cancel(),
    切語言:()=>{t.page.lang='en';t.w.step(DT);t.stove.sync()}
  };
  for(const [name,end] of Object.entries(ends)){
    t.fire.onpointerdown({button:0,pointerId:1});
    assert.deepEqual(lit(),['true',true],name+' 前先開火');
    end();await t.tick();
    assert.deepEqual([...lit(),t.w.phase,t.n.choose],['false',false,'heat',0],name);
  }
  assert.deepEqual([t.stove.text(),t.mode.textContent,t.mode.a['aria-label'],t.fire.a['aria-label']],
    ['Burner　○ Off','One-press mode　● On','One-press mode','Burner'],'切語言後文字跟著換');
  assert.match(t.stove.key,/tap en$/);
});

// 實機抓到的競態（E\\tests\\dev\\d04-edges-zh.log）：上一次放開排的 idle 晚到，落在下一次按下之後。
test('晚到的 idle 不會忘掉更新的一次按壓：單按不被放開的 click 關掉，按住跨階段放開也不起鍋',()=>{
  for(const mode of ['hold','tap'])for(const device of ['pointer','space']){
    const {w,n,work}=counted('soup'),s=stoveInput(work);
    s.mode(mode==='tap');
    for(let i=0;i<2;i++)PRESS[device](s);
    const old=s.down();s.up();s.click();          // 第三刀，idle 還沒跑
    assert.equal(w.phase,'heat');
    const now=s.down();                           // 立刻又按下，這次在 heat
    s.idle(old);                                  // 上一次的 idle 這時才到
    assert.equal(s.lit,true,mode+'/'+device);
    if(mode==='tap'){
      s.up();s.click();s.idle(now);
      assert.deepEqual([s.lit,w.state.holding],[true,true],'單按：放開後火還開著');
      continue;
    }
    const run=test=>{for(let k=0;k<400&&test();k++){w.step(DT);s.sync()}};
    run(()=>w.state.heat<.5);s.up();s.click();s.idle(now);
    run(()=>w.state.heat>.42);
    const brief=s.down();s.up();s.click();        // 很短的一下，idle 還沒跑
    s.down();s.idle(brief);                       // 緊接著按住，上一次的 idle 這時才到
    run(()=>w.phase==='heat');
    assert.equal(w.phase,'serve');
    s.up();s.click();
    assert.deepEqual([w.done,n.choose],[false,0],'按住：跨階段放開沒有起鍋');
  }
});

test('接線：放開後排的 idle 用自己的編號，晚到也不影響下一次按下',async()=>{
  const t=bench('soup',true);
  for(let i=0;i<2;i++){t.mouse();await t.tick()}
  t.fire.onkeydown(t.key('Space'));t.fire.onkeyup(t.key('Space'));t.fire.onclick({detail:0});   // 第三刀
  assert.equal(t.w.phase,'heat');
  t.fire.onkeydown(t.key('Space'));                // 計時器還沒跑就又按下
  await t.tick();
  t.fire.onkeyup(t.key('Space'));t.fire.onclick({detail:0});
  await t.tick();
  assert.deepEqual([t.fire.a['aria-pressed'],t.w.state.holding],['true',true]);
});

function burnerReady(){
  const t=bench('stew',true);
  for(let i=0;i<3;i++)t.mouse();
  t.w.step(DT);t.stove.sync();
  assert.equal(t.w.phase,'heat');
  return t;
}

test('視窗失焦、切語言或失去擷取後，原指標放開與延遲 click 不得重新開火',async()=>{
  for(const reason of ['window','blur','language','capture','dragged','cancel']){
    const t=burnerReady();
    t.fire.onpointerdown({button:0,pointerId:3});
    assert.equal(t.w.state.holding,true,reason);
    if(reason==='window')t.stove.cancel();
    if(reason==='blur')t.fire.onblur();
    if(reason==='language'){t.page.lang='en';t.stove.sync()}
    if(reason==='capture')t.fire.onlostpointercapture({pointerId:3});
    if(reason==='cancel')t.fire.onpointercancel({pointerId:3});
    t.fire.onpointerup({...(reason==='dragged'?t.outside:t.inside),pointerId:3});
    t.fire.onlostpointercapture({pointerId:3});
    await t.tick();
    t.fire.onclick({detail:1,pointerId:3});
    assert.deepEqual([t.w.state.holding,t.fire.a['aria-pressed'],t.n.choose],[false,'false',0],reason);
    t.fire.onclick({detail:0});
    assert.equal(t.w.state.holding,true,'下一個獨立輔助按鍵仍能點火');
  }
});

test('heat 時按下，放開後的 click 比清理計時器晚到，不能誤盛一鍋',async()=>{
  const t=burnerReady(),advance=n=>{for(let k=0;k<n;k++){t.w.step(DT);t.stove.sync()}};
  t.mouse();advance(60);t.mouse();advance(15);
  t.fire.onpointerdown({button:0,pointerId:8});advance(7);
  assert.equal(t.w.phase,'serve');
  t.fire.onpointerup({...t.inside,pointerId:8});t.fire.onlostpointercapture({pointerId:8});
  await t.tick();
  t.fire.onclick({detail:1,pointerId:8});
  assert.deepEqual([t.w.done,t.n.choose],[false,0]);
  t.mouse();
  assert.deepEqual([t.w.done,t.n.choose],[true,1]);
});

test('Space 在頁面離開後才放開，不得重啟爐火；同時按 Enter 或第二個指標不搶走按壓',()=>{
  for(const e of ['window','blur','language']){
    const t=burnerReady();
    t.fire.onkeydown(t.key('Space'));
    if(e==='window')t.stove.cancel();
    if(e==='blur')t.fire.onblur();
    if(e==='language'){t.page.lang='en';t.stove.sync()}
    const up=t.key('Space');
    t.fire.onkeyup(up);
    if(!up.prevented)t.fire.onclick({detail:0});
    assert.deepEqual([t.w.state.holding,t.fire.a['aria-pressed']],[false,'false'],e);
  }
  const t=burnerReady();
  t.fire.onkeydown(t.key('Space'));
  const enter=t.key('Enter');
  t.fire.onkeydown(enter);if(!enter.prevented)t.fire.onclick({detail:0});
  t.fire.onkeyup(t.key('Enter'));
  t.fire.onpointerdown({button:0,pointerId:4});
  t.fire.onpointerup({...t.inside,pointerId:4});t.fire.onclick({detail:1,pointerId:4});
  t.fire.onkeyup(t.key('Space'));t.fire.onclick({detail:0});
  assert.deepEqual([t.w.state.holding,t.fire.a['aria-pressed'],t.n.press],[true,'true',4]);
});

test('切料與起鍋不抓指標，拖出在別處放開後下一次滑鼠／按鍵仍有效',()=>{
  for(const step of ['chop','serve'])for(const by of ['mouse','Enter']){
    const t=step==='chop'?bench('soup',true):burnerReady();
    if(step==='serve'){
      const advance=n=>{for(let k=0;k<n;k++){t.w.step(DT);t.stove.sync()}};
      t.mouse();advance(60);t.mouse();advance(15);t.mouse();advance(7);
    }
    assert.equal(t.w.phase,step);
    const old=t.n.press;
    t.fire.onpointerdown({button:0,pointerId:1});
    // The original button gets leave but not up, which belongs to the new target.
    t.fire.onpointerleave?.({pointerId:1});
    assert.deepEqual([t.n.press,t.n.choose],[old,0]);
    if(by==='mouse')t.mouse();
    else{
      const down=t.key('Enter');t.fire.onkeydown(down);
      if(!down.prevented)t.fire.onclick({detail:0});
      t.fire.onkeyup(t.key('Enter'));
    }
    assert.deepEqual([t.n.press-old,t.n.choose],step==='chop'?[1,0]:[0,1],step+'/'+by);
  }
});

test('長按第三刀進 heat，Enter／數字鍵 Enter 在按下時合成 click，Space 在放開時合成，皆不加熱',async()=>{
  for(const code of ['Enter','NumpadEnter','Space'])for(const tap of [true,false]){
    const t=bench('soup',tap);
    t.mouse();t.mouse();
    const key=t.key(code);t.fire.onkeydown(key);
    const click=()=>t.fire.onclick({detail:0,pointerType:'',pointerId:-1});
    if(code!=='Space'&&!key.prevented)click();
    for(let i=0;i<10;i++){
      const repeat=t.key(code,true);t.fire.onkeydown(repeat);
      assert.equal(repeat.prevented,true);
      t.w.step(DT);t.stove.sync();
    }
    const up=t.key(code);t.fire.onkeyup(up);
    if(code==='Space'&&!up.prevented)click();
    await t.tick();t.w.step(DT);t.stove.sync();
    assert.deepEqual([t.w.phase,t.w.state.heat,t.w.state.holding,t.n.press,t.n.choose],['heat',0,false,3,0],code);
  }
});

test('第三刀和下一次獨立操作在同一幀，輔助 click 和 Enter 都能持續加熱',()=>{
  for(const item of ['soup','stew'])for(const action of ['assist','Enter']){
    const t=bench(item,true);
    const activate=()=>{
      const click=()=>t.fire.onclick({detail:0,pointerType:'',pointerId:-1});
      if(action==='assist')return click();
      const down=t.key('Enter');t.fire.onkeydown(down);
      if(!down.prevented)click();
      t.fire.onkeyup(t.key('Enter'));
    };
    const tick=dt=>{t.w.step(dt);t.stove.sync()};
    for(let i=0;i<2;i++){activate();tick(.3)}
    activate();
    assert.deepEqual([t.w.phase,t.w.state.holding,t.n.press],['heat',false,3]);
    activate();tick(DT);tick(DT);
    assert.deepEqual([t.w.state.holding,t.w.state.heat,t.n.press],[true,.018,4],item+'/'+action);
    activate();tick(DT);
    assert.deepEqual([t.w.state.holding,t.w.state.heat,t.n.choose],[false,.012,0]);
  }
});
