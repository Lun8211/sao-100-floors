// MIT · ai_assisted: true · human_reviewed: false
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {floristHouse,floristWindows} from '../../../docs/demos/floor-054/florist-house.js';
import {flowerSign} from '../../../docs/demos/floor-054/flower-cart.js';
import {southWings} from '../../../docs/demos/floor-054/south-wings.js';

const three=new URL('../../../docs/demos/floor-041/three.module.min.js',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`
  export async function resolve(name,ctx,next){
    return name==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(name,ctx);
  }
`));
const T=await import('three');
const {welcomeStreet}=await import('../../../docs/demos/floor-054/welcome.js');

function capture(build){
  const parts=new Set(),lights=[],solids=[],bounds=new T.Box3(),panes=[];
  let faces=0;
  const point=p=>{
    assert.ok(p.every(Number.isFinite));bounds.expandByPoint(new T.Vector3(...p));
  };
  const actions={
    part:n=>parts.add(n),lights,groundShadow(){},solid:(...a)=>solids.push(a),
    box(t,c,x,y,z,w,h,d,rx=0,ry=0,rz=0){
      const q=new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,'YXZ'));
      const box=new T.Box3().setFromCenterAndSize(new T.Vector3(),new T.Vector3(w,h,d));
      box.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(q)).translate(new T.Vector3(x,y,z));
      bounds.union(box);
      if(t==='glow'&&w>1&&d<.05)panes.push(box);
      faces+=12;
    },
    drum(t,c,x,y,z,w,h,style){point([x,y,z]);faces+=style==='cone'?24:40},
    strut(t,c,a,b){point(a);point(b);faces+=12},
    face(t,c,vertices){vertices.forEach(point);faces+=vertices.length-2}
  };
  build(actions,flowerSign);
  return {parts,lights,solids,bounds,panes,faces};
}
test('花冠鋪八組共用主街碰撞，雙燈與綠門前的南北花箱不封住入口',t=>{
  const {parts,lights,solids,faces}=capture(floristHouse);
  assert.deepEqual([...parts],['wall','timber','roof','windows','shop','awning','garden','sign']);
  assert.equal(lights.length,2);
  assert.deepEqual(solids,[[-10.3,4,5.88,7.22,6.22],[-6.4,1.85,.5,1.54,.91],[-6.4,6.15,.5,1.54,.91]]);
  assert.ok(faces<28000);t.diagnostic(faces+' shop triangles');
});
test('南門琥珀廊保留通行街道，所有屋簷在 z=14 以外',t=>{
  const {bounds,solids,faces}=capture(southWings);
  assert.ok(bounds.min.z>14);
  assert.equal(solids.length,0);
  assert.ok(faces<6500);t.diagnostic(faces+' wing triangles, excluding street shadows');
});
test('迎鯨前露出原玻璃，迎鯨和散場只在真實窗框內替換燈色',()=>{
  const scene=new T.Group(),festival=welcomeStreet(scene);
  const mesh=scene.getObjectByName('候鯨・窗燈和吊桿');
  const {panes}=capture(floristHouse);
  assert.equal(panes.length,15);assert.equal(floristWindows.length,5);
  try{
    for(const phase of ['preparation','welcome','home']){
      festival.begin(12,{x:0,z:4},phase,12,'spring');festival.end();
      const used=new Set();let bright=0;
      assert.ok(mesh.count<=mesh.instanceMatrix.count);
      for(let i=0;i<mesh.count;i++){
        const mat=new T.Matrix4(),pos=new T.Vector3(),dim=new T.Vector3(),c=new T.Color();
        mesh.getMatrixAt(i,mat);mat.decompose(pos,new T.Quaternion(),dim);
        if(pos.x< -7.36||pos.x> -6.4||Math.abs(pos.z-4)>3.5||dim.x>.012)continue;
        mesh.getColorAt(i,c);if(c.r>1)bright++;
        const j=panes.findIndex(b=>Math.abs(b.max.y-pos.y-dim.y/2)<1e-5&&
          Math.abs(b.min.y-pos.y+dim.y/2)<1e-5&&Math.abs(b.max.z-pos.z-dim.z/2)<1e-5&&
          Math.abs(b.min.z-pos.z+dim.z/2)<1e-5&&pos.x-dim.x/2>b.max.x&&pos.x+dim.x/2-b.max.x<.01);
        assert.ok(j>=0&&!used.has(j),'pane outside glass or duplicate at '+pos.toArray());used.add(j);
      }
      assert.equal(used.size,phase==='preparation'?0:15);
      assert.equal(bright,phase==='welcome'?15:phase==='home'?3:0);
    }
  }finally{festival.dispose()}
});
