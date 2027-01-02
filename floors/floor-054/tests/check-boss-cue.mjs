// MIT · ai_assisted: true · human_reviewed: true
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../../../docs/demos/floor-041/three.module.min.js';
import {sideOf,createFilter,createBossCue} from '../../../docs/demos/floor-054/boss-cue.js';

function lens(aspect=16/9,fov=51,eye=[0,0,0],aim=[0,0,-1]){
  const camera=new T.PerspectiveCamera(fov,aspect,.075,175);
  camera.position.set(...eye);camera.lookAt(...aim);camera.updateMatrixWorld();
  return camera;
}
const side=(camera,p,previous=null)=>sideOf(camera.matrixWorldInverse.elements,camera.projectionMatrix.elements,...p,previous);
// A point at a bearing around the eye. 0 is straight ahead, positive to the right.
const around=(deg,r=9,y=0)=>[r*Math.sin(deg*Math.PI/180),y,-r*Math.cos(deg*Math.PI/180)];

test('畫內無提示；前方出框依左、右、上、下',()=>{
  const c=lens();
  assert.equal(side(c,[0,0,-9]),null);
  assert.equal(side(c,[-20,0,-9]),'left');
  assert.equal(side(c,[20,0,-9]),'right');
  assert.equal(side(c,[0,9,-9]),'up');
  assert.equal(side(c,[0,-9,-9]),'down');
  // 斜向出框時左右優先：轉身是玩家找王的主要操作
  assert.equal(side(c,[20,9,-9]),'right');
});

test('相機後方不用透視除法：左後仍是左、右後仍是右、正後固定向下',()=>{
  const c=lens();
  assert.equal(side(c,[0,0,9]),'down');
  assert.equal(side(c,[0,3,9]),'down','正後方不看高低');
  assert.equal(side(c,[-9,0,2]),'left');
  assert.equal(side(c,[9,0,2]),'right');
  // 直接做透視除法的寫法在這兩點會左右顛倒
  const naive=p=>{const v=new T.Vector3(...p).project(c);return v.x<0?'left':'right'};
  assert.equal(naive([-9,0,2]),'right');assert.equal(naive([9,0,2]),'left');
});

test('繞一圈的順序是 無→右→下→左→無，左右不直接互跳，寬窄畫面相同',()=>{
  for(const [aspect,fov] of [[16/9,51],[865/495,51],[480/800,66]]){
    const c=lens(aspect,fov);
    let previous=null;const seen=[];
    for(let deg=0;deg<=360;deg+=.5){
      const now=side(c,around(deg),previous);
      if(now!==previous){
        assert.notDeepEqual([previous,now].sort(),['left','right'],'at '+deg);
        seen.push(now);
      }
      previous=now;
    }
    assert.deepEqual(seen,['right','down','left',null],String(aspect));
  }
});

test('邊線有 5% 回差，正後方有穩定區',()=>{
  const c=lens();
  const half=Math.tan(51/2*Math.PI/180)*16/9;          // NDC 1 的水平斜率
  const at=n=>[n*half*9,0,-9];
  assert.equal(side(c,at(.97)),null,'還在畫內');
  assert.equal(side(c,at(1.02)),'right');
  assert.equal(side(c,at(.97),'right'),'right','已顯示時要回到 95% 以內才收');
  assert.equal(side(c,at(.94),'right'),null);
  // 正後方左右小幅擺動不換邊
  let previous='down';
  for(let i=0;i<40;i++){previous=side(c,around(180+(i%2?28:-28)),previous);assert.equal(previous,'down')}
  assert.equal(side(c,around(180-60),'down'),'right');
  assert.equal(side(c,around(180+60),'down'),'left');
});

test('相機抬高斜看時與 Three 的投影一致',()=>{
  const c=lens(865/495,51,[4.4,6.6,18.2],[0,1.2,16.9]);   // 近似南門鏡位
  for(let x=-14;x<=14;x+=1.75)for(let z=-16;z<=17;z+=1.5){
    const p=[x,2.1,z],v=new T.Vector3(...p).applyMatrix4(c.matrixWorldInverse);
    const got=side(c,p);
    if(v.z>=0){assert.ok(['left','right','down'].includes(got));continue}
    const n=new T.Vector3(...p).project(c);
    const want=Math.abs(n.x)>1?(n.x<0?'left':'right'):Math.abs(n.y)>1?(n.y<0?'down':'up'):null;
    assert.equal(got,want,p.join(','));
  }
});

test('連續離畫 150 ms 才出現，回畫內 100 ms 才收，100 ms 內的晃動不閃',()=>{
  const f=createFilter(),tick=1/60;
  const run=(raw,seconds)=>{let out;for(let t=0;t<seconds-1e-9;t+=tick)out=f.step(raw,tick);return out};
  assert.equal(run('left',.14),null);
  assert.equal(run('left',.03),'left');
  assert.equal(run(null,.08),'left');
  assert.equal(run(null,.04),null);
  // 每 50 ms 進出一次，持續兩秒：顯示狀態一次都不變
  for(const start of [null,'right']){
    f.reset();if(start)run(start,.2);
    const seen=new Set();
    for(let i=0;i<40;i++)seen.add(run(i%2?'right':null,.05));
    assert.deepEqual([...seen],[start]);
  }
  // 換邊也要穩定 100 ms
  f.reset();run('left',.2);
  assert.equal(run('down',.08),'left');
  assert.equal(run('down',.04),'down');
  f.reset();
  assert.equal(f.step('left',1),null,'單一長幀不算連續離畫');
});

// Exercise projection + filter + the same DOM entry point as game.js without
// rendering. The camera sees the chest at y=2.1, and x is supplied in NDC.
function fixture(query='bosscue=1'){
  const camera=lens(16/9,51,[0,2.1,0],[0,2.1,-1]);
  const previous=globalThis.document;
  const hud={querySelector(){return hud},append(el){hud.el=el}};
  globalThis.document={createElement:()=>({dataset:{},setAttribute(){}})};
  let update;
  try{update=createBossCue(hud,new URLSearchParams(query))}
  finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous}
  return {hud,update,step(nx,dt=.01){
    update(dt,camera,nx===null?null:{x:nx*9/camera.projectionMatrix.elements[0],z:-9});
    return hud.el.hidden?null:hud.el.dataset.side;
  }};
}

test('明確 bosscue=1 才啟用，省略、空值、0 和 false 都不建元素',()=>{
  for(const query of ['bosscue=0','bosscue=false','bosscue','']){
    const {hud,update}=fixture(query);
    assert.equal(update,null,query);
    assert.equal(hud.el,undefined,query);
  }
  assert.equal(typeof fixture().update,'function');
});

test('離畫一格後停在畫內 97% 不啟動；已亮時回到 94% 一格再停到 97% 不熄滅',()=>{
  const {step}=fixture();
  for(const s of [-1,1]){
    assert.equal(step(s*1.01),null);
    for(let i=0;i<40;i++)assert.equal(step(s*.97),null,'尚未連續離畫');
    const side=s<0?'left':'right';
    assert.equal(step(s*1.01),null);
    assert.equal(step(s*1.01,.149),null);
    assert.equal(step(s*1.01,.001),side);
    assert.equal(step(s*.94),side);
    for(let i=0;i<40;i++)assert.equal(step(s*.97),side,'未持續回畫內 100 ms');
    assert.equal(step(s*.94),side);
    assert.equal(step(s*.94,.1),null);
  }
});

test('一直離畫時跨過方向交界不重算 150 ms；已顯示後換邊防抖仍生效',()=>{
  const f=createFilter();
  assert.equal(f.step('left',.01),null);
  assert.equal(f.step('left',.08),null);
  assert.equal(f.step('down',.06),null);
  assert.equal(f.step('down',.011),'down');
  for(let i=0;i<40;i++)assert.equal(f.step(i%2?'left':'down',.04),'down');
  assert.equal(f.step('left',.1),'left');
});

test('換邊時，仍在框內的 97% 水平投影不能蓋過真正出框的垂直方向',()=>{
  const c=lens();
  const x=.97*9/c.projectionMatrix.elements[0];
  assert.equal(side(c,[x,9,-9],'right'),'up');
  assert.equal(side(c,[-x,-9,-9],'left'),'down');
});

test('提示亮起時王消失要同格清除，重入重新等待 150 ms',()=>{
  const {step}=fixture();
  step(-2);
  assert.equal(step(-2,.15),'left');
  assert.equal(step(null,0),null);
  assert.equal(step(2,.15),null);
  assert.equal(step(2,.149),null);
  assert.equal(step(2,.001),'right');
});
