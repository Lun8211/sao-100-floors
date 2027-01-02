// MIT · ai_assisted: true · human_reviewed: true
// D2　舞廳宴桌、燭影與窗邊遠景。只建場景資料，不開瀏覽器；畫面與顯示卡記憶體另由 results/D2 的拍攝腳本驗。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const three=new URL('../../../docs/demos/floor-041/three.module.min.js',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`
  export async function resolve(name,ctx,next){
    return name==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(name,ctx);
  }
`));
const T=await import('three');
// The marble and halo textures only need a canvas to exist here.
const pen=new Proxy({},{get:(_,k)=>/Gradient$/.test(String(k))?()=>({addColorStop(){}}):()=>{},set:()=>true});
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>pen})};
let reduced=false;
globalThis.matchMedia=()=>({get matches(){return reduced}});
const demo=new URL('../../../docs/demos/floor-054/',import.meta.url);
const {createHall}=await import(new URL('ball-hall.js',demo));
const {stageLight}=await import(new URL('ball-light.js',demo));
const props=name=>readFileSync(new URL('ball-props/'+name,demo));
const plan=JSON.parse(props('scene.json'));
const [west,east]=plan.supports;

const open=()=>createHall(new T.Scene(),plan);
const hall=open();
const batches=hall.root.children.filter(o=>o.isMesh&&!o.isInstancedMesh&&o.geometry.attributes.color);
const tint=hex=>new T.Color(hex).toArray();
// Every vertex of the merged hall as {x,y,z,batch,rgb}.
const points=batches.flatMap((mesh,batch)=>{
  const p=mesh.geometry.attributes.position,c=mesh.geometry.attributes.color;
  return Array.from({length:p.count},(_,i)=>({x:p.getX(i),y:p.getY(i),z:p.getZ(i),batch,rgb:[c.getX(i),c.getY(i),c.getZ(i)]}));
});
const is=hex=>{const t=tint(hex);return v=>v.rgb.every((n,i)=>Math.abs(n-t[i])<1e-4)};
const on=table=>v=>Math.hypot(v.x-table.x,v.z-table.z)<table.radius+.08;
const flames=(()=>{
  const halo=hall.root.children.find(o=>o.isPoints&&o.material.size>1).geometry.attributes.position;
  return Array.from({length:halo.count},(_,i)=>({x:halo.getX(i),y:halo.getY(i),z:halo.getZ(i)}));
})();
const linen=0xfff1dc,leaf=0x63884b,skirt=0x7c2646,cake=0xfda954,china=0xf4ead8;

test('桌位、碰撞與兩件授權道具原樣',()=>{
  const sha=name=>createHash('sha256').update(props(name)).digest('hex');
  assert.equal(sha('scene.json'),'f1124c646468ba366c7120caa7e4d3102cfd06a7fb46dd49e3ea761144279c0c');
  assert.equal(sha('dishware_glass_wine_a01.glb'),plan.assets.dishware_glass_wine_a01.sha256);
  assert.equal(sha('decor_vase_a01.glb'),plan.assets.decor_vase_a01.sha256);
  assert.equal(sha('CREDITS.md'),'8c78e33ce0e22102ef3dbcb63c2121151cd89a40cf2c623b6b111213ffa7c27c');
  assert.equal(sha('LICENSE.txt'),plan.licenseSha256);
  assert.deepEqual(hall.obstacles.slice(0,2),plan.supports);
  assert.equal(hall.obstacles.length,14,'two tables and twelve columns, nothing new to walk into');
  assert.equal(hall.tables,plan.supports);
});

test('一桌剛入席，一桌有人離開，各有對桌沒有的線索',()=>{
  const above=(table,hex,lo,hi)=>points.filter(v=>on(table)(v)&&is(hex)(v)&&v.y>table.top+lo&&v.y<table.top+hi).length;
  // Standing napkins and name cards only where nobody has touched the table yet.
  assert.ok(above(west,linen,.1,.12)>0,'west napkins stand');
  assert.equal(above(east,linen,.06,.12),0,'east napkin is no longer standing');
  assert.ok(above(east,linen,0,.06)>0,'east napkin lies crumpled');
  // The crown taken off before the dance lies on the cloth, below the bouquet's stems.
  assert.ok(above(east,leaf,0,.03)>0,'east crown');
  assert.equal(above(west,leaf,0,.03),0);
  // Three crescents wait on the west platter. The east has one left and a bitten one on a plate.
  assert.ok(above(west,cake,.02,.08)>above(east,cake,.02,.08)*1.5);
  assert.ok(above(east,cake,0,.02)>0,'crumbs');
  assert.equal(above(west,cake,0,.02),0);
  // Burnt-down candles on the east table.
  const tallest=table=>Math.max(...flames.filter(on(table)).map(f=>f.y));
  assert.equal(flames.filter(on(west)).length,3);
  assert.equal(flames.filter(on(east)).length,3);
  assert.ok(tallest(west)-tallest(east)>.1);
});

test('杯腳與瓶腳四周淨空，小物貼著布面',()=>{
  for(const item of plan.instances){
    const [x,y,z]=item.position;
    const crowd=points.filter(v=>Math.hypot(v.x-x,v.z-z)<item.radius&&v.y>y+.006&&v.y<y+.09);
    assert.equal(crowd.length,0,item.id+' shares its footprint with hall geometry');
  }
  for(const table of plan.supports){
    const lowest=hex=>Math.min(...points.filter(v=>on(table)(v)&&is(hex)(v)&&v.y>table.top-.02&&v.y<table.top+.05).map(v=>v.y))-table.top;
    assert.ok(Math.abs(lowest(china))<.001,'plate on the cloth');
    assert.ok(lowest(cake)>.0105&&lowest(cake)<.03,'cakes rest on a plate or platter, not in the cloth');
    // Nothing added on top sinks through the cloth inside the rim.
    const sunk=points.filter(v=>Math.hypot(v.x-table.x,v.z-table.z)<table.radius-.1&&v.y<table.top-.004&&v.y>table.top-.035);
    assert.equal(sunk.length,0);
  }
  const crown=Math.min(...points.filter(v=>on(east)(v)&&is(leaf)(v)&&v.y<east.top+.03).map(v=>v.y))-east.top;
  assert.ok(Math.abs(crown)<.001,'crown on the cloth');
});

test('桌巾垂過桌緣，下襬有起伏與收邊，不碰鼓身菱飾',()=>{
  for(const table of plan.supports){
    const cloth=points.filter(v=>on(table)(v)&&is(skirt)(v)).map(v=>({...v,r:Math.hypot(v.x-table.x,v.z-table.z),a:Math.atan2(v.z-table.z,v.x-table.x)}));
    assert.ok(cloth.length>3000);
    const hang=cloth.filter(v=>v.y<table.top-.01);
    assert.ok(hang.every(v=>v.r>table.radius+.005),'the fall stays outside the drum and the top slab');
    assert.ok(cloth.some(v=>v.r<table.radius&&v.y>table.top),'it starts on the table top');
    // Hem per direction: the lowest cloth vertex in each of 176 slices.
    const hem=new Map();
    for(const v of hang){
      const k=Math.round(v.a/(2*Math.PI)*176+176)%176;
      hem.set(k,Math.min(hem.get(k)??9,v.y));
    }
    assert.equal(hem.size,176);
    const depth=[...hem.values()].map(y=>table.top-y);
    assert.ok(Math.min(...depth)>.12&&Math.max(...depth)<.24);
    assert.ok(Math.max(...depth)-Math.min(...depth)>.07,'scalloped, not a straight band');
    // Over each of the 22 lozenges the hem is at its shortest and ends above the part that sticks out.
    for(let i=0;i<22;i++)assert.ok(hem.get(i*8)>.79&&table.top-hem.get(i*8)<Math.min(...depth)+.002,'lozenge '+i);
    // A cord follows the hem.
    const cord=points.filter(v=>on(table)(v)&&v.batch===1&&v.y<table.top-.12&&v.y>table.top-.24&&Math.hypot(v.x-table.x,v.z-table.z)>table.radius+.003);
    assert.ok(cord.length>1000);
  }
});

test('牆邊蠟燭有托架，燭焰有疏有密，觀鯨正前方留空',()=>{
  const wall=flames.filter(f=>Math.abs(f.x)>8.7&&f.y>.8);
  assert.equal(wall.length,32);
  const shelf=points.filter(v=>v.batch===1&&Math.abs(v.y-.66)<.001&&Math.abs(v.x)>8.6);
  for(const f of wall){
    const under=shelf.filter(v=>Math.abs(v.z-f.z)<.6&&Math.sign(v.x)===Math.sign(f.x));
    const xs=under.map(v=>Math.abs(v.x)),zs=under.map(v=>v.z);
    assert.ok(Math.min(...xs)<Math.abs(f.x)-.06&&Math.max(...xs)>Math.abs(f.x)+.06,'shelf under the candle');
    assert.ok(Math.min(...zs)<f.z-.063&&Math.max(...zs)>f.z+.063,'the whole dish stands on the shelf');
  }
  // Bays alternate between three candles and one.
  const bays=new Map();
  for(const f of wall.filter(f=>f.x>0)){const k=Math.round((f.z+6.2)/1.98);bays.set(k,(bays.get(k)??0)+1)}
  assert.deepEqual([...bays.entries()].sort((a,b)=>a[0]-b[0]).map(e=>e[1]),[3,1,3,1,3,1,3,1]);
  const rail=flames.filter(f=>Math.abs(f.z+7.36)<.01).map(f=>f.x).sort((a,b)=>a-b);
  assert.ok(rail.length>=12);
  assert.ok(rail.every(x=>Math.abs(x)>1.5),'no flame straight ahead of the whale watcher');
  const gaps=new Set(rail.slice(1).map((x,i)=>Math.round((x-rail[i])*10)));
  assert.ok(gaps.size>=3,'uneven spacing');
});

test('花瓣成簇，並在觀鯨欄邊與入口側固定留空，減少動態時放慢',()=>{
  const petals=hall.root.children.find(o=>o.isInstancedMesh),m=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3();
  const read=()=>Array.from({length:petals.count},(_,i)=>{petals.getMatrixAt(i,m);m.decompose(p,q,s);return {x:p.x,y:p.y,z:p.z,size:s.x}});
  let seen=0,ratio=0;
  for(let t=0;t<180;t+=.37){
    hall.update(t,t*2.1,0);
    const now=read(),shown=now.filter(v=>v.size>.004);
    seen+=shown.length;
    for(const v of now){
      const rail=Math.hypot(v.x/2.4,(v.z+6.6)/1.9)<.8;
      const entry=Math.hypot(v.x,v.z)>3&&Math.abs(Math.atan2(v.x,v.z))<.7;
      if(rail||entry)assert.ok(v.size<1e-9,'petal in still air at t='+t);
    }
    const sectors=Array(8).fill(0);
    for(const v of now)sectors[Math.floor((Math.atan2(v.z+.85,v.x)+Math.PI)/(2*Math.PI)*8)%8]++;
    ratio+=Math.max(...sectors)/Math.max(1,Math.min(...sectors));
  }
  const frames=Math.ceil(180/.37);
  assert.ok(seen/frames>40,'the hall still has petals: '+seen/frames);
  assert.ok(ratio/frames>2.5,'thick and thin air: '+ratio/frames);
  // The still zones belong to the hall, not to a camera: update() takes no camera at all.
  assert.equal(hall.update.length,3);
  hall.update(3,0,0);
  const normal=read();
  reduced=true;
  hall.update(10,0,0);
  const calm=read();
  reduced=false;
  calm.forEach((v,i)=>assert.ok(Math.abs(v.x-normal[i].x)+Math.abs(v.y-normal[i].y)+Math.abs(v.z-normal[i].z)<1e-6));
});

const fakeRenderer=()=>{
  const passes=[];
  return {passes,info:{autoReset:true,reset(){}},shadowMap:{},getDrawingBufferSize:v=>v.set(1280,720),
    getClearColor(){},setClearColor(){},setRenderTarget(){},render(scene,camera){passes.push(camera)}};
};

test('地面分區只看舞廳座標，低畫質不多畫鏡射',()=>{
  for(const low of [false,true]){
    const room=open(),renderer=fakeRenderer(),scene=new T.Scene();
    const light=stageLight(renderer,scene,room,new T.Group(),low);
    const shader={uniforms:{},fragmentShader:'#include <opaque_fragment>'};
    room.floor.material.onBeforeCompile(shader);
    const zone=shader.fragmentShader.slice(shader.fragmentShader.indexOf('// Zoning in hall coordinates'),shader.fragmentShader.indexOf('outgoingLight*=mix(.72,1.,bevel)'));
    assert.ok(zone.length>400);
    assert.doesNotMatch(zone,/gl_FragCoord|vViewPosition|cameraPosition|uScreen|uMirror|uReflection|\buv\b/);
    assert.match(zone,/aisle/);assert.match(zone,/dusk/);assert.match(zone,/uTables/);
    assert.deepEqual(shader.uniforms.uTables.value.map(v=>v.toArray()),plan.supports.map(t=>[t.x,t.z,t.radius]));
    const camera=new T.PerspectiveCamera();
    for(const mode of ['idle','table','sky','rain']){
      renderer.passes.length=0;
      light.render(camera,0,0,mode);
      assert.equal(renderer.passes.length,!low&&(mode==='idle'||mode==='rain')?2:1,(low?'low ':'high ')+mode);
      assert.equal(shader.uniforms.uReflection.value,renderer.passes.length-1);
    }
    let lights=0;
    room.root.traverse(o=>{if(o.isLight)lights++});
    assert.equal(lights,5,'no light added for the zoning');
    light.dispose();room.dispose();
  }
});

test('進出三次，每次建立的幾何、材質與貼圖都釋放，數量不累積',()=>{
  const counts=[];
  for(let visit=0;visit<3;visit++){
    const room=visit?open():hall,owned=new Set(),freed=new Set();
    room.root.traverse(o=>{
      if(o.geometry)owned.add(o.geometry);
      for(const material of [o.material].flat().filter(Boolean)){
        owned.add(material);
        for(const value of Object.values(material))if(value?.isTexture)owned.add(value);
      }
    });
    for(const item of owned)item.addEventListener('dispose',()=>freed.add(item));
    const kinds=[...owned].reduce((n,o)=>{const k=o.isBufferGeometry?'geometries':o.isTexture?'textures':'materials';n[k]=(n[k]??0)+1;return n},{});
    counts.push(kinds);
    assert.ok(room.root.parent);
    room.dispose();
    assert.equal(room.root.parent,null,'the hall leaves the scene');
    assert.equal(freed.size,owned.size,'visit '+(visit+1)+' leaves '+(owned.size-freed.size)+' resources');
  }
  assert.deepEqual(counts[1],counts[0]);
  assert.deepEqual(counts[2],counts[0]);
  assert.deepEqual(counts[0],{geometries:8,materials:8,textures:2});
});

test('D2.5 減少動態時邀舞兩人分立，握手點不被前排背影擋住',async t=>{
  const {createDance}=await import(new URL('ball-dance.js',demo));
  const camera=new T.PerspectiveCamera(47,16/9,.016,220);
  camera.position.set(0,1.27,3.8);camera.lookAt(0,.74,-.13);camera.updateMatrixWorld();
  for(const mode of ['rain','boat']){
    const scene=new T.Scene(),dance=createDance(scene);
    const pair=(mode==='rain'?['rain','guest']:['guest','boat']).map(k=>scene.getObjectByName('ball-'+k));
    const palm=(i,side)=>pair[i].getObjectByName(side+'Hand').localToWorld(new T.Vector3(0,-.097,0));
    let samples=0,gap=Infinity;
    for(let i=4*16;i<=52*16;i++){
      dance.update(i/16*60/130,mode,0,i/16,true);scene.updateMatrixWorld(true);
      const a=palm(0,'Right'),b=palm(1,'Left');
      if(a.distanceTo(b)>.08)continue;
      const grip=a.lerp(b,.5).project(camera);
      const [left,right]=pair.map(o=>o.getObjectByName('Chest').getWorldPosition(new T.Vector3()).project(camera));
      gap=Math.min(gap,grip.x-left.x,right.x-grip.x);
      assert.ok(Math.abs(grip.y)<.58&&Math.abs(grip.x)<.7);
      samples++;
    }
    t.diagnostic(`${mode} 握手 ${samples} 幀，手至較近胸口中心的水平距離至少 ${(640*gap).toFixed(1)} px @1280`);
    assert.ok(samples>400&&gap>.06,'hands framed between partners');
    dance.dispose();
  }
});
