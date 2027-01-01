// MIT · ai_assisted: true · human_reviewed: true
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {innFront,innSign} from '../../../docs/demos/floor-054/inn-front.js';
import {innGlass,innSconce,southSash} from '../../../docs/demos/floor-054/inn-house.js';

const three=new URL('../../../docs/demos/floor-041/three.module.min.js',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`
  export async function resolve(name,ctx,next){
    return name==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(name,ctx);
  }
`));
const T=await import('three');
const {welcomeStreet}=await import('../../../docs/demos/floor-054/welcome.js');
globalThis.location={search:""};
const {innBounds}=await import('../../../docs/demos/floor-054/venues.js');
const close=(a,b)=>Math.abs(a-b)<1e-5;

function survey(){
  let part,triangles=0;
  const parts=[],lights=[],solids=[],panes=[],knees=[],cloth=[],green=[];
  const point=xyz=>assert.ok(xyz.every(Number.isFinite),part);
  innFront({
    part(name){part=name;parts.push(name)},lights,groundShadow(){},
    solid(...args){solids.push(args)},
    box(mat,col,x,y,z,w,h,d){
      point([x,y,z,w,h,d]);assert.ok(w>0&&h>0&&d>0);
      if(part==='windows'&&mat==='glow')panes.push([x,y,z,w,h,d]);
      triangles+=12;
    },
    drum(mat,col,x,y,z,w,h,style){
      point([x,y,z,w,h]);assert.ok(w>0&&h>0);
      triangles+=style==='cone'?24:40;
    },
    strut(mat,col,a,b,w){
      point(a);point(b);assert.notDeepEqual(a,b);
      if(part==='porch'&&mat==='wood'&&Math.abs(a[2]-7)>2.8)knees.push([a,b,w]);
      triangles+=12;
    },
    face(mat,col,pts,uv,wind){
      pts.forEach(point);
      if(wind)assert.equal(mat,'linen');
      if(part==='guests'&&mat==='leaf')green.push(...pts);
      if(part==='porch'&&mat==='linen'&&!wind)cloth.push(...pts);
      const vectors=pts.map(a=>new T.Vector3(...a));
      for(let j=2;j<pts.length;j++){
        assert.ok(new T.Triangle(vectors[0],vectors[j-1],vectors[j]).getArea()>1e-10,part+' degenerate face');
      }
      triangles+=pts.length-2;
    }
  });
  return {parts,lights,solids,panes,triangles,knees,cloth,green};
}
test('旅店九組構件、雙燈和行李讓開入口、回街與交床單的位置',t=>{
  const {parts,lights,solids,panes,triangles}=survey();
  assert.deepEqual(parts,['body','roof','windows','balcony','oriel','porch','sign','luggage','guests']);
  assert.ok(triangles<24000);
  t.diagnostic(triangles+' inn triangles, excluding street decals and moving panes');
  assert.equal(panes.length,36);
  assert.equal(lights.length,2);
  const [lx,ly,edge]=innSconce;
  for(const s of [-1,1])assert.ok(lights.some(([x,y,z])=>close(x,lx)&&close(y,ly)&&close(z,7+s*edge)));
  assert.ok(innSign.y-innSign.radius>2.2);
  const free=(x,z)=>solids.every(([u,v,w,d])=>Math.abs(x-u)>=w/2+.34||Math.abs(z-v)>=d/2+.34);
  for(let i=0;i<=80;i++)assert.ok(free(4.35+i*.05,7),'door runner');
  for(let i=0;i<=60;i++)assert.ok(free(4.7,4+i*.05),'laundry path');
  assert.ok(!free(6.8,9.04)&&!free(7.08,4.94),'travel gear has collision');
});

test('門棚支撐留在織物下方，垂葉讓開升降燈',()=>{
  const {knees,cloth,green}=survey();
  assert.ok(knees.length>=20&&cloth.length>100&&green.length>100);
  for(const [a,b,w] of knees){
    for(const [x,y] of [a,b]){
      const near=cloth.filter(p=>Math.abs(p[0]-x)<.56);
      assert.ok(near.length>0);
      assert.ok(y+.72*w<Math.min(...near.map(p=>p[1])),'awning support at '+[x,y]);
    }
  }
  for(const [x,y,z] of green)if(y>3.43&&y<5.42)assert.ok(Math.hypot(x-6.81,z-9.23)>.283);
});

test('點燈與散場沿用實體玻璃尺寸，南窗木栓不會取代其他窗格',()=>{
  const {panes}=survey(), group=new T.Group();
  const flags=new Set(),street=welcomeStreet(group,null,k=>flags.has(k));
  const mesh=group.getObjectByName('候鯨・窗燈和吊桿');
  try{
    for(const phase of ['preparation','welcome','home']){
      if(phase==='welcome')flags.add('folded');
      if(phase==='home')flags.add('sheet');
      street.begin(12,{x:4,z:7},phase,12,'spring');street.end();
      assert.ok(mesh.count<=mesh.instanceMatrix.count);
      let bright=0,leaf=0;
      const used=new Set();
      for(let i=0;i<mesh.count;i++){
        const m=new T.Matrix4(),pos=new T.Vector3(),size=new T.Vector3();
        mesh.getMatrixAt(i,m);m.decompose(pos,new T.Quaternion(),size);
        if(close(size.x,.031)&&close(size.y,.465))leaf++;
        if(pos.x<8.3||pos.x>8.74||size.x>.01||pos.z<3.4||pos.z>10.52)continue;
        const j=panes.findIndex(([x,y,z,w,h,d])=>close(x-pos.x,.016)&&close(y,pos.y)&&close(z,pos.z)&&
          close(size.y,h+.002)&&close(size.z,d+.002)&&x-w/2>pos.x+size.x/2);
        assert.ok(j>=0&&!used.has(j));used.add(j);
        const color=new T.Color();mesh.getColorAt(i,color);if(color.r>1)bright++;
      }
      assert.equal(used.size,innGlass.length);
      assert.equal(leaf,4);
      assert.equal(bright,phase==='welcome'?36:phase==='home'?9:18);
    }
  }finally{street.dispose()}
});

test('南窗床單先墊後開，室內與街景都留 0.217 m，碗前保留側移空間',()=>{
  function sash(folded,open){
    const rows=[];southSash((...a)=>rows.push(a),folded,open,true);return rows;
  }
  const closed=sash(false,false),pad=sash(true,false),open=sash(true,true);
  assert.equal(pad.length-closed.length,8);assert.deepEqual(pad.slice(0,closed.length),closed);
  assert.deepEqual(pad.slice(closed.length),open.slice(closed.length));
  for(let i=0;i<closed.length;i++){
    const dx=closed[i][1]-open[i][1],dz=closed[i][3]-open[i][3];
    assert.ok(close(dx,dz)&&dx>0&&close(Math.hypot(dx,dz),.217));
  }
  const max=innBounds[2];
  assert.ok(max<=5.3985-.49&&max>=4.85);
  assert.ok(Math.hypot(3.2-3.29,5.8-max)<2.2,'window prompt');
});
