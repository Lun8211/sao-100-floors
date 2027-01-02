// MIT · ai_assisted: true · human_reviewed: false
import {register} from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
const demo=new URL('../../../docs/demos/floor-054/',import.meta.url);
const three=new URL('../floor-041/three.module.min.js',demo);
register('data:text/javascript,'+encodeURIComponent(`
  export function resolve(id,ctx,next){
    return id==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(id,ctx);
  }
`));
const ctx=new Proxy({}, {get:()=>()=>{}});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
const T=await import('three');
const {moonlight,windowLift,BREAK,GLASS}=await import(new URL('moonlight.js',demo));

test('舞前只見魚線，舞後才有兩面窗與一次碎光；暫停、提早轉身、再看不累積',()=>{
  for(const dt of [1/60,1/20,.15]){
    const scene=new T.Group(),light=moonlight(scene);
    const shards=scene.children.find(x=>x.isInstancedMesh);
    const panes=scene.children.filter(x=>x.isGroup);
    assert.equal(panes.length,2);
    for(const [danced,duration,single] of [[false,7,false],[true,1,false],[true,7,true],[true,7,true]]){
      const chimes=[];let visible=false;
      for(let t=0;t<duration;t+=dt){
        if(t>GLASS)assert.equal(light.update(danced,7-t,0,t),false);
        if(light.update(danced,7-t,dt,t))chimes.push(t);
        assert.ok(panes.every(p=>p.visible===danced));
        if(!danced)assert.equal(light.clock.value,-1);
        if(shards.visible){
          assert.ok(t+dt>BREAK-.26&&t+dt<BREAK+3.36);
          assert.ok(shards.instanceMatrix.array.every(Number.isFinite));visible=true;
        }
      }
      assert.equal(visible,single);assert.equal(chimes.length,Number(single));
      if(single)assert.ok(chimes[0]+dt>=GLASS&&chimes[0]<GLASS);
      assert.equal(light.update(danced,0,dt,duration),false);assert.equal(shards.visible,false);
    }
  }
});

test('只有從釣台回頭才稍微抬眼，岸上、下望與看湖維持玩家鏡頭',()=>{
  const p={x:8.2,z:1};
  assert.equal(windowLift(p,-1.57,.15),0);
  assert.equal(windowLift(p,1.73,.67),0);
  assert.equal(windowLift({x:0,z:1},1.73,.15),0);
  assert.ok(windowLift(p,1.73,.15)>.2);
});

test('釣台兩端可原地向左右手動回頭或鎖定，離開、低頭與看向鯨群不算看見窗心',async()=>{
  const {seeingWindow,toWindow}=await import(new URL('moonlight.js',demo));
  for(const p of [{x:6.65,z:1},{x:9,z:2.9},{x:9,z:-1.1}]){
    const target=toWindow(p);
    assert.ok(seeingWindow(p,target,.14));
    assert.ok(!seeingWindow(p,target,.55));
    assert.ok(!seeingWindow(p,target+Math.PI,.14));
    for(const side of [-1,1]){
      for(const dt of [1/60,.042,.15]){
        let time=0,best=0;
        for(let yaw=-Math.PI/2;Math.abs(yaw+Math.PI/2)<5.1;yaw+=side*2*dt){
          time=seeingWindow(p,yaw,.14)?time+dt:0;
          best=Math.max(best,time);
        }
        assert.ok(best>=.24);
      }
    }
  }
  const shore={x:0,z:1};
  assert.ok(!seeingWindow(shore,toWindow(shore),.14));
});

test('未首舞只留取票，首舞後可以不接、讀取途中紀錄、看錯方向或回頭解題',async()=>{
  globalThis.location=new URL('http://localhost/');
  const {story}=await import(new URL('story.js',demo));
  const text={textContent:'',replaceChildren(){}};
  globalThis.document.querySelector=()=>text;
  globalThis.document.createElement=()=>({style:{},append(){},setAttribute(){},getContext:()=>ctx});
  for(const firstDance of ['rain','boat']){
    const flags=new Set(['brief']),writes=[];
    const journal={has:k=>flags.has(k),world:{invitation:true}};
    let dialog;
    const g={zone:'shop',p:{x:8.2,z:1},site:{site:{},machines:{frames:[]}},yaw:-1.57,pitch:.14,vista:0};
    const ui={say(title,body,choices=[]){dialog={title,body,choices}},note(){}};
    const save=(k,patch,done)=>{writes.push(k);flags.add(k);done?.()};
    const script=story(g,journal,ui,{},save);
    const use=id=>script.points().find(p=>p.id===id).use();
    use('wreath');assert.match(dialog.body,/右手/);assert.equal(dialog.choices.length,0);
    journal.world.firstDance=firstDance;
    use('wreath');assert.match(dialog.body,/腳印/);
    dialog.choices[0][1]();assert.match(dialog.body,/兩個月亮/);
    assert.equal(dialog.choices[1][1],undefined);assert.deepEqual(writes,[]);
    dialog.choices[0][1]();assert.deepEqual(writes,['sketch']);
    g.zone='lake';script.reset();
    use('line');assert.doesNotMatch(dialog.body,/舞廳/);
    g.yaw=1.73;script.update(.5);assert.deepEqual(writes,['sketch']);
    flags.add('glint');script.reset();
    g.vista=1;script.update(.5);g.vista=0;
    g.yaw=-1.57;script.update(12);assert.deepEqual(writes,['sketch']);
    g.yaw=1.73;script.update(.11);g.yaw=0;script.update(.2);g.yaw=1.73;script.update(.19);
    assert.deepEqual(writes,['sketch']);
    script.update(.08);script.update(.8);assert.deepEqual(writes,['sketch','moons']);
    assert.match(dialog.title,/腳印/);assert.match(dialog.body,/舞廳/);
    use('line');assert.match(dialog.body,/舞廳/);
    g.zone='shop';use('wreath');dialog.choices[0][1]();
    assert.match(dialog.title,/腳印/);assert.deepEqual(writes,['sketch','moons']);
  }
});

test('南階只在面北、未低頭時抬眼。窗光沿用實際花窗，首舞前和觀景時都關掉',()=>{
  const p={x:0,z:15};
  assert.ok(windowLift(p,0,.155)>.11);
  assert.equal(windowLift(p,Math.PI,.155),0);
  assert.equal(windowLift(p,0,.57),0);
  assert.equal(windowLift({x:0,z:8},0,.155),0);
  const group=new T.Group(),m=moonlight(group);
  const pane=group.children.find(o=>o.isGroup).children[0];
  assert.equal(m.guide.uRosette.value,pane.material.map);
  for(const [danced,vista,enabled] of [[false,0,0],[true,0,1],[true,6,0],[true,0,1]]){
    m.update(danced,vista,.1,100);
    assert.equal(m.guide.uTrail.value,enabled);
  }
});
