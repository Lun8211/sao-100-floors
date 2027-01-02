// ai_assisted: true · human_reviewed: false
// Dialogue regression tests. Resolve the same Three.js file as the browser import map.
// Only scene geometry, dialog buttons and the transaction callback are test doubles.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';

const three=new URL('../../../docs/demos/floor-041/three.module.min.js',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`
  export async function resolve(name,ctx,next){
    return name==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(name,ctx);
  }
`));
globalThis.location = new URL('http://localhost/');
const {story} = await import('../../../docs/demos/floor-054/story.js');

function setup(...initial){
  const flags=new Set(initial), writes=[];
  const has=k=>flags.has(k);
  const journal={has,world:{},get complete(){return has('cleared')},get coatComplete(){return has('shared')||has('split')}};
  const npcs=Object.fromEntries(['shuo','hemo','baicen','partner','zhou'].map(k=>[k,{root:{position:{x:0,z:0}}}]));
  const g={zone:'outside',p:{x:0,z:0},npcs,rescue:{},site:{machines:{frames:[{z:-48}]}}};
  let dialog;
  const ui={say(name,text,choices=[]){dialog={name,text,choices}},note(){}};
  const save=(key,patch,cb)=>{writes.push(key);flags.add(key);Object.assign(journal.world,patch);cb?.()};
  const script=story(g,journal,ui,{},save,()=>assert.fail('Unexpected travel'));
  return {writes,script,g,get dialog(){return dialog},
    talk(id){dialog=null;script.points().find(p=>p.id===id).use()},
    select(pattern){
      const row=dialog.choices.find(([label])=>pattern.test(label));
      assert.ok(row,'Missing option '+pattern+' in '+dialog.choices.map(([k])=>k));
      dialog=null;row[1]?.();
    }};
}

for(const coatFirst of [false,true]){
  test('禾沫同時有木栓與試袖，關閉重談後可先做'+(coatFirst?'試袖':'木栓'),()=>{
    const a=setup('receipt','folded');
    a.talk('hemo');a.talk('hemo');assert.deepEqual(a.writes,[]);
    a.select(coatFirst?/試袖/:/木栓/);
    const fit=()=>{a.select(/向外/);a.select(/收衣/)};
    const sheet=()=>a.select(/交還木栓/);
    (coatFirst?fit:sheet)();
    assert.deepEqual(a.writes,[coatFirst?'short':'sheet']);
    a.talk('hemo');(coatFirst?sheet:fit)();
    assert.deepEqual(a.writes.sort(),['sheet','short']);
  });
  test('朔姨可先處理'+(coatFirst?'長衣':'樣片')+'，不代交另一件',()=>{
    const a=setup('receipt','long','short','lining');
    a.talk('shuo');a.talk('shuo');assert.deepEqual(a.writes,[]);
    a.select(coatFirst?/長衣/:/樣片/);
    const coat=()=>{a.select(/輪穿/);a.select(/確定交票/)};
    const pocket=()=>a.select(/分開找零/);
    (coatFirst?coat:pocket)();
    assert.deepEqual(a.writes,[coatFirst?'shared':'pocket']);
    a.talk('shuo');(coatFirst?pocket:coat)();
    assert.deepEqual(a.writes.sort(),['pocket','shared']);
  });
}
test('只交口袋可略過長衣，輪穿不能越過花冠門',()=>{
  const a=setup('lining');a.talk('shuo');a.select(/樣片/);a.select(/分開找零/);
  assert.deepEqual(a.writes,['pocket']);
  for(const keys of [[],['shared'],['sample'],['split','sample'],['shared','sample']]){
    const {script}=setup(...keys);
    assert.equal(script.points().some(p=>p.id==='shortcut'),keys.includes('shared')&&keys.includes('sample'));
  }
});
test('交衣的值班對白對應通關狀態，主線目標不受交衣結果影響',()=>{
  for(const clear of [true,false]){
    const a=setup('receipt','short','long',...(clear?['cleared']:[]));
    const q=a.script.objective();assert.equal(q.side.id,'shuo');
    a.talk('shuo');
    assert.match(a.dialog.text,clear?/等交班/:/看花攤/);
    a.select(/剪兩領/);a.select(/確定交票/);
    const after=a.script.objective();
    assert.equal(after.id,q.id);assert.equal(after.done,q.done);assert.equal(after.side,undefined);
  }
});

test('北門圈外保留目標，退回圈內才能接下邀請',()=>{
  const a=setup();
  const rain=()=>a.script.points().find(p=>p.id==='rain');
  Object.assign(a.g.npcs.partner.root.position,{x:2,z:-18});
  Object.assign(a.g.p,{x:2,z:-21.2});
  assert.ok(rain().distance<rain().range);
  assert.equal(rain().available,false);
  a.g.p.z=-21;
  assert.equal(rain().available,true);
  a.talk('rain');
  assert.match(a.dialog.text,/五個名字/);
  assert.deepEqual(a.writes,[]);
});

test('沒有出擊紀錄的舊通關玩家也能看到中性的回憶入口',()=>{
  const a=setup('cleared');
  a.talk('zhou');
  assert.match(a.dialog.text,/花冠/);
  assert.ok(a.dialog.choices.some(([label])=>label.includes('回憶候鯨舞會')));
  assert.deepEqual(a.writes,[]);
});
test('通關再做長衣，北門旁的教學不搶柏岑的試袖互動',async()=>{
  const {createInteractTargets}=await import('../../../docs/shared/interact/target.js');
  for(const route of ['raid','teach']){
    const {script,g}=setup('receipt','cleared','brief',route,'sample');
    const pick=createInteractTargets({margin:.22});
    for(const [k,x,z] of [['baicen',-3,-15],['zhou',-1.85,-18.28],['partner',1.28,-17.26]]){
      g.npcs[k].root.position={x,z};
    }
    for(const z of [-14.3,-15.2,-16.3]){
      g.p.z=z;
      assert.equal(pick.update(script.points()).id,'baicen');
    }
    g.p={x:1.22,z:-16.36};
    assert.equal(pick.update(script.points()).id,'rain');
  }
});

test('南窗只在木栓寫入後答覆。重讀進店不自動播放，重聽不再收錢',()=>{
  const a=setup('folded'),events=[];
  a.g.south=where=>events.push(where);
  a.g.zone='inn';a.talk('shutters');
  assert.match(a.dialog.text,/木框/);
  assert.deepEqual(events,[]);
  a.g.zone='outside';a.talk('hemo');
  assert.doesNotMatch(a.dialog.text,/敲|碗|收工了/);
  assert.deepEqual(events,[]);
  a.talk('hemo');a.select(/交還木栓/);
  a.g.zone='inn';a.script.points();
  assert.deepEqual(events,['outside']);
  a.talk('shutters');a.select(/再聽/);a.select(/離開/);
  assert.deepEqual(events,['outside','inn','inn']);
  assert.deepEqual(a.writes,['sheet']);
});

for(const ending of ['shared','split']){
  for(const flags of [[],['folded'],['folded','sheet']])test('南窗 '+flags.join('+')+' 不改變 '+ending+' 房價',()=>{
    const a=setup(ending,...flags);a.g.zone='inn';a.talk('rest');
    assert.match(a.dialog.text,ending==='split'?/2100 Col/:/2400 Col/);
  });
}
