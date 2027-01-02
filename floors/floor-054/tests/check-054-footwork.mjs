// MIT · ai_assisted: true · human_reviewed: true
// node check-054-footwork.mjs [GAME_ROOT]
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {resolve} from 'node:path';
import test from 'node:test';
import {pathToFileURL} from 'node:url';

const root=process.argv[2]?pathToFileURL(resolve(process.argv[2])+'/'):new URL('../../../',import.meta.url);
const demo=new URL('docs/demos/floor-054/',root);
const three=new URL('../floor-041/three.module.min.js',demo);
register('data:text/javascript,'+encodeURIComponent(`
  export function resolve(name,ctx,next){
    return name==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(name,ctx);
  }
`));
// Keep the real GLB, mixer and CPU skinning. Stub canvas and image decoding.
const ink=new Proxy(function(){},{get:(_,k)=>k===Symbol.toPrimitive?()=>0:ink,apply:()=>ink,set:()=>true});
globalThis.Path2D=class{};
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ink})};
globalThis.self=globalThis;
globalThis.Image=class{height=1;set src(url){queueMicrotask(()=>this.onload())}};
const T=await import('three');
const {createActor}=await import(new URL('actors.js',demo));
const {prepareSwordsman,swordsmanSource}=await import(new URL('swordsman.js',demo));

function fixture(t,fps=60){
  const hero=createActor('hero'),{root}=hero;
  t.after(()=>hero.dispose());
  const mesh=root.getObjectByName('SwordsmanV4');
  assert.ok(mesh?.isSkinnedMesh&&mesh.visible);
  const boots={R:[],L:[]},point=new T.Vector3();
  let start=0,time=0;
  for(const [part,n] of swordsmanSource().parts){
    if(part==='boots')for(let i=start;i<start+n;i++){
      const side=mesh.geometry.attributes.position.getX(i)<0?'R':'L';
      boots[side].push(i);
    }
    start+=n;
  }
  assert.ok(boots.R.length&&boots.L.length);
  // The controller travels along +Z on y=0. All distances below are in mm.
  function sample(){
    root.updateMatrixWorld(true);
    const legs=['R','L'].map(side=>{
      let sole=Infinity;
      for(const i of boots[side]){
        mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
        sole=Math.min(sole,point.y*1000);
      }
      assert.ok(Number.isFinite(sole));
      const [hip,knee,ankle]=['Thigh','Calf','Foot'].map(name=>new T.Vector3()
        .setFromMatrixPosition(mesh.skeleton.getBoneByName(name+side).matrixWorld)
        .sub(root.position).multiplyScalar(1000));
      const bend=hip.sub(knee).angleTo(knee.clone().sub(ankle))*180/Math.PI;
      return {knee,ankle,bend,sole};
    });
    return {floor:Math.min(legs[0].sole,legs[1].sole),legs};
  }
  function tick(pose,distance=0,pause=false){
    const dt=1/fps;
    time+=dt;
    root.position.z+=distance;
    const position=root.position.clone();
    hero.update(time,dt,pose);
    assert.ok(root.position.equals(position),'animation moved the controller');
    const frame=sample();
    if(pause)for(let i=0;i<3;i++){
      hero.update(time,0,pose);
      const repeat=sample();
      for(const [j,leg] of frame.legs.entries()){
        assert.ok(Math.abs(leg.sole-repeat.legs[j].sole)<=.01,'sole drift on pause');
        for(const joint of ['knee','ankle'])
          assert.ok(leg[joint].distanceTo(repeat.legs[j][joint])<=.01,joint+' drift on pause');
      }
    }
    return frame;
  }
  return {idle:sample(),tick};
}

test('054 V4 出劍、格擋、前閃與收步',async t=>{
  const path=new URL('models/swordsman-v4.glb',demo);
  const bytes=await readFile(path);
  t.mock.method(globalThis,'fetch',async url=>{assert.equal(url.href,path.href);return new Response(bytes)});
  t.mock.method(T.TextureLoader.prototype,'load',(url,done)=>done(new T.Texture({width:1024,height:1024})));
  await prepareSwordsman();
  assert.ok(swordsmanSource(),'V4 unavailable');

  for(const heavy of [false,true])await t.test(heavy?'重斬跨步':'輕斬跨步',t=>{
    const {idle,tick}=fixture(t);
    // game.js resolves damage on the first frame crossing 42% of the swing.
    const duration=heavy?.85:.48;
    const impact=Math.ceil((.42-.001)*duration*60);
    let hit;
    for(let i=1;i<=impact;i++){
      const frame=tick({attack:.001+i/60/duration,heavy},0,i===impact);
      assert.ok(frame.floor>=-1,`swing frame ${i} sole ${frame.floor} mm`);
      hit=frame.legs;
    }
    const forward=Math.max(...hit.map(({ankle},i)=>ankle.z-idle.legs[i].ankle.z));
    const gap=Math.abs(hit[0].ankle.z-hit[1].ankle.z);
    assert.ok(forward>=120&&gap>=180,`forward ${forward} mm, separation ${gap} mm`);
  });

  await t.test('格擋雙膝彎曲',t=>{
    const {idle,tick}=fixture(t),delta=[0,0];
    for(let i=1;i<=60;i++){
      const {legs,floor}=tick({guard:true},0,i===30);
      assert.ok(floor>=-1,`guard frame ${i} sole ${floor} mm`);
      if(i>30)legs.forEach(({bend},j)=>delta[j]+=(bend-idle.legs[j].bend)/30);
    }
    assert.ok(delta.every(d=>d>=10),`extra bend R/L ${delta.join(' / ')} degrees`);
  });

  await t.test('移動格擋後收步不瞬移',t=>{
    const {tick,idle}=fixture(t);
    let frame;
    for(let i=0;i<30;i++)frame=tick({guard:true,speed:.35},1.75/60);
    // Check both ankles, including the first rendered frame after release.
    // At 60 Hz, a 12 cm change of stance should take more than one frame.
    for(let i=0;i<30;i++){
      const prior=frame;
      frame=tick({},0,i===3);
      for(const [j,leg] of frame.legs.entries()){
        const shift=leg.ankle.distanceTo(prior.legs[j].ankle);
        assert.ok(shift<30,'guard exit displaced ankle by '+shift+' mm');
        assert.ok(leg.sole>=-1,'guard exit sank below ground');
        if(i===29)assert.ok(leg.ankle.distanceTo(idle.legs[j].ankle)<1);
      }
    }
  });

  // Run one stride (2.16 m) plus different eighths before the dash.
  for(const [fps,metres] of [[60,0],[30,2.16],[60,2.97],[120,4.05]]){
    await t.test(`前閃及回復 ${fps} fps，助跑 ${metres} m`,t=>{
      const {tick,idle}=fixture(t,fps);
      const run=Math.ceil(metres/5*fps);
      for(let i=0;i<run;i++)tick({speed:metres*fps/run/5},metres/run);
      let air=0,lowest=Infinity,recovery=Infinity,dodge=.001,frame;
      for(let i=1,rest=0;rest<fps/2;i++){
        // game.js simulates up to 1/60 s at a time. The dash can end mid-frame.
        let distance=0,speed;
        for(let left=1/fps;left>1e-6;left-=1/60){
          const dt=Math.min(left,1/60);
          speed=dodge?1:0;
          distance+=speed*10*dt;
          if(dodge&&(dodge+=dt/.38)>=1)dodge=0;
        }
        if(!dodge)rest++;
        frame=tick({dodge,speed},distance,i===Math.round(.19*fps)||rest===1);
        const {floor}=frame;
        if(dodge)lowest=Math.min(lowest,floor);
        else recovery=Math.min(recovery,floor);
        air=floor>20?air+1:0;
        assert.ok(air<=fps*.1,`both feet airborne for ${air} frames`);
      }
      assert.ok(lowest>=-1&&recovery>=-1,`dash ${lowest} mm, recovery ${recovery} mm`);
      for(const [i,leg] of frame.legs.entries())
        assert.ok(leg.ankle.distanceTo(idle.legs[i].ankle)<=1,'ankle did not return to idle');
    });
  }
});
