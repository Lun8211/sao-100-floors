// MIT · ai_assisted: true · human_reviewed: true
// 真正的 story 與 HUD，加一個只模擬焦點與按鍵的 DOM。旗標和存檔都是替身。
// 實際點擊位置、瀏覽器原生事件、重讀與金額另見 check-054-coat-confirm.py。
import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';

const three=new URL('../../../docs/demos/floor-041/three.module.min.js',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`
  export function resolve(name,ctx,next){
    return name==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(name,ctx);
  }
`));
globalThis.location=new URL('http://localhost/?practice=1');
const {createHud}=await import('../../../docs/demos/floor-054/hud.js');
const {story}=await import('../../../docs/demos/floor-054/story.js');

function fixture(){
  class Element {
    style={};children=[];attributes={};events={};isConnected=false;
    setAttribute(name,value){this.attributes[name]=value}
    getAttribute(name){return this.attributes[name]}
    addEventListener(type,fn){this.events[type]=fn}
    matches(){return false}
    getBoundingClientRect(){return {height:88}}
    append(...els){for(const el of els)if(typeof el!=='string'){el.isConnected=true;this.children.push(el)}}
    after(el){el.isConnected=true}
    remove(){this.isConnected=false}
    replaceChildren(){this.children.forEach(el=>el.remove());this.children=[]}
    get firstChild(){return this.children[0]}
    focus(){document.activeElement=this}
    showModal(){this.open=true}
    close(){this.open=false}
    click(){this.onclick({isTrusted:false,detail:0})}
    querySelectorAll(){return [...answers.children,get('#close')]}
  }
  const elements=new Map(),get=name=>{
    if(name==='#atlas')return null;
    if(!elements.has(name))elements.set(name,new Element());
    return elements.get(name);
  };
  const dialog=get('#dialog'),answers=get('#answers'),focused=()=>document.activeElement;
  globalThis.document={documentElement:{},querySelector:get,querySelectorAll:()=>[],createElement:()=>new Element()};
  const flags=new Set(['receipt','short','long']),writes=[];
  const journal={has:k=>flags.has(k),world:{},get coatComplete(){return flags.has('shared')||flags.has('split')}};
  const ui=createHud(journal,{play(){}},()=>{});
  const npcs=Object.fromEntries(['shuo','hemo','baicen','partner','zhou'].map(n=>[n,{root:{position:{x:0,z:0}}}]));
  const plot=story({zone:'outside',p:{x:0,z:0},npcs,rescue:{},site:{machines:{frames:[{z:-48}]}}},
    journal,ui,{},(key,patch,done)=>{writes.push([key,patch]);flags.add(key);done()});
  function press(code,repeat=false,shiftKey=false){
    const target=focused();
    let prevented=false;
    dialog.events.keydown({code,key:code,repeat,shiftKey,target,preventDefault(){prevented=true}});
    if(!prevented&&['Enter','Space'].includes(code))target.onclick?.({isTrusted:true,detail:0});
  }
  function choose(index,code){
    plot.points().find(p=>p.id==='shuo').use();
    if(index)press('ArrowRight');
    if(code==='pointer')focused().onclick({isTrusted:true,detail:1});
    else press(code);
    assert.equal(get('#eyebrow').textContent,'只能選一次');
    assert.deepEqual(answers.children.map(b=>b.textContent),['確定交票','擱下剪刀']);
    assert.equal(answers.children.includes(focused()),false);
    return answers.firstChild;
  }
  return {ui,writes,focused,choose,press,get};
}

for(const key of ['Enter','Space','KeyF','KeyE','pointer']){
  test('十七號衣票 · '+key+' 不會在下一頁連續觸發，取消後舊按鈕失效',()=>{
    const {ui,writes,focused,choose,press,get}=fixture();
    const old=choose(0,key);
    for(const code of new Set([key,'Enter','Space','KeyE'])){
      if(code==='pointer')continue;
      press(code,true);press(code);
    }
    if(!['Enter','Space'].includes(key))press('KeyF');
    assert.ok(ui.open);
    assert.deepEqual(writes,[]);
    press('ArrowRight');
    assert.equal(focused().textContent,'擱下剪刀');
    press('Enter');
    assert.equal(focused(),get('#world'));
    assert.ok(!ui.open);
    old.click();
    const next=choose(1,'KeyF');
    old.click();
    assert.deepEqual(writes,[]);
    press('Tab');
    assert.equal(focused(),next);
    press('Enter');
    next.click();
    assert.deepEqual(writes,[['split',{phase:'evening'}]]);
    assert.equal(focused().textContent,'繼續');
  });
}

test('十七號衣票 · Enter 選方案後，放開再按畫面標示的 F 只交一次',()=>{
  const {choose,focused,writes,press}=fixture();
  choose(0,'Enter');
  assert.match(focused().textContent,/F 確定交票/);
  press('Enter',true);press('KeyF',true);
  assert.deepEqual(writes,[]);
  press('KeyF');
  assert.deepEqual(writes,[['shared',{phase:'evening'}]]);
});

test('十七號衣票 · 取消後一般對話仍預設第一項，F 和 E 都可選擇',()=>{
  const {ui,choose,focused,press}=fixture();
  choose(0,'pointer');
  const note=focused();
  ui.close();
  assert.ok(!note.isConnected);
  let count=0;
  for(const key of ['KeyF','KeyE']){
    ui.say('一般對話','文字',[['繼續',()=>count++]]);
    assert.equal(focused().textContent,'繼續');
    press(key);
  }
  assert.equal(count,2);
});
