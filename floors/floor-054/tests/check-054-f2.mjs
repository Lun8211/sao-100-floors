// AI-assisted · human_reviewed: true
// F2 王冠迴廊：門楣記號、地面踏片、捲軸指針、木擋桿、同伴轉身與花壇路標。
// 沿用 Demo 自己的 Three.js 與模組，不算圖。座標、時間與旗標都由測試直接給，
// 與瀏覽器實走驗收互相獨立。斷言只讀形狀與位置，不讀顏色。
import {register} from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const demo=new URL('../../../docs/demos/floor-054/',import.meta.url);
const three=new URL('../floor-041/three.module.min.js',demo);
register('data:text/javascript,'+encodeURIComponent(`
  export function resolve(id,ctx,next){
    return id==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(id,ctx);
  }
`));
const noop=()=>{};
const canvas={
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  createRadialGradient:()=>({addColorStop:noop}),putImageData:noop,fillRect:noop,
};
globalThis.document={createElement:()=>({getContext:()=>canvas})};
globalThis.location={search:''};
const T=await import('three');
const {machineRoom}=await import(new URL('machinery.js',demo));
const {galleryRelay}=await import(new URL('relay.js',demo));
const {story}=await import(new URL('story.js',demo));

const dt=1/60;
// Every instance of a group as {x,y,z,w,h,d,box,turn}. Sizes are the unrotated scale.
function parts(root,deep=true){
  const out=[],m=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3(),e=new T.Euler();
  const visit=o=>{
    if(!o.isInstancedMesh)return;
    for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,m);m.decompose(p,q,s);e.setFromQuaternion(q);
      out.push({x:p.x+o.parent.position.x,y:p.y+o.parent.position.y,z:p.z+o.parent.position.z,
        w:s.x,h:s.y,d:s.z,box:o.geometry.type==='BoxGeometry',turn:e.z,flat:Math.abs(e.x)>1});
    }
  };
  if(deep)root.traverse(visit);else root.children.forEach(visit);
  return out;
}
const tower=()=>{const group=new T.Group();return {group,rig:machineRoom(group,'tower')}};
const named=(group,name)=>{const o=group.getObjectByName(name);assert.ok(o,name);return o};

test('F2.1 門楣記號只在迴廊：手輪端缺一齒，連動門是一對上揚的葉；野外花冠門逐片不變',()=>{
  // 動工前由 results/_base/docs 量得：7 個批次、370 片、所有矩陣與色值絕對值總和。
  const outside=new T.Group();machineRoom(outside,'outside');
  let meshes=0,count=0,sum=0;
  outside.traverse(o=>{
    if(!o.isInstancedMesh)return;
    meshes++;count+=o.count;
    for(let i=0;i<o.count*16;i++)sum+=Math.abs(o.instanceMatrix.array[i]);
    for(let i=0;i<o.count*3;i++)sum+=o.instanceColor.array[i];
  });
  assert.deepEqual([meshes,count,sum.toFixed(3)],[7,370,'4045.433']);

  const {group}=tower();
  // Nothing else on a tower arch is centred this far off the gate plane.
  const sign=(x,z,w)=>{
    const top=4.9+(w/2+.13)*.55;
    const frame=group.children.filter(g=>g.position.x===x&&g.position.z===z);
    return frame.flatMap(g=>parts(g,false)).filter(a=>Math.abs(a.z-z)>.37).map(a=>({...a,x:a.x-x,y:a.y-top,z:a.z-z}));
  };
  const wheel=sign(-3.8,-21,5),linked=sign(2.75,-24,8.5);
  for(const s of [wheel,linked])for(const face of [-1,1])assert.ok(s.some(a=>a.z*face>0),'南北兩面都有');
  // Both hang under the keystone: below the ring, above head height, inside the opening.
  for(const [s,w] of [[wheel,5],[linked,8.5]])for(const a of s){
    const reach=Math.hypot(a.w,a.h)/2,top=4.9+(w/2+.13)*.55;
    assert.ok(a.y+reach<0&&top+a.y-reach>3.9&&Math.abs(a.x)+reach<w/2-.5);
  }
  // Wheel end: only boxes. Teeth hang radially in seven slots with exactly one empty, off-centre.
  assert.ok(wheel.length&&wheel.every(a=>a.box));
  const hub=-.85,teeth=wheel.filter(a=>a.z>0&&a.w<.3&&a.h>.4&&a.h<.5);
  const slots=teeth.map(a=>Math.round(Math.atan2(a.x,hub-a.y)/.42)).sort((a,b)=>a-b);
  assert.deepEqual(slots,[-3,-2,-1,0,2,3]);
  for(const a of teeth)assert.ok(Math.abs(Math.hypot(a.x,a.y-hub)-.8)<1e-6&&Math.abs(a.turn-Math.atan2(a.x,hub-a.y))<1e-6);
  const rim=wheel.filter(a=>a.z>0&&Math.abs(Math.hypot(a.x,a.y-hub)-.5)<1e-6);
  assert.equal(rim.length,7,'缺齒處輪緣仍連續，看得出是缺齒而不是斷環');
  // Linked gate: two mirrored leaves that open upward from one stem, with a bud between them.
  const leaves=linked.filter(a=>a.z>0&&!a.box&&a.h>1.2);
  assert.equal(leaves.length,2);
  assert.ok(Math.abs(leaves[0].x+leaves[1].x)<1e-6&&Math.abs(leaves[0].turn+leaves[1].turn)<1e-6);
  for(const a of leaves){
    assert.ok(a.h>a.w*2.5);
    assert.ok(-Math.sin(a.turn)*a.x>0,'葉尖向外向上');
  }
  assert.ok(linked.some(a=>!a.box&&a.x===0&&a.h<1&&a.y>leaves[0].y));
  assert.ok(!wheel.some(a=>!a.box));
  // Clear of the leaf that slides up between the two faces.
  // The leaf and its crest are at most .225 deep on either side of the gate plane.
  for(const a of [...wheel,...linked])assert.ok(Math.abs(a.z)-a.d/2>.25);
});

test('F2.1 兩門間往西看，兩側浮雕都朝向通道，六齒與雙葉在視線高度',()=>{
  const {group}=tower(),m=new T.Matrix4(),counts=[0,0];
  for(const mesh of group.children.filter(o=>o.isInstancedMesh))for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,m);
    const e=m.elements; // local depth points east (+X)
    if(e[8]<=0||Math.abs(e[10])>1e-6)continue;
    const y=e[13],z=e[14],h=Math.hypot(...e.slice(4,7));
    assert.ok(y>1.42&&y<2.62);
    if(Math.abs(z+21)<.56&&Math.abs(h-.44*.47)<1e-5)counts[0]++;
    if(Math.abs(z+24)<.56&&Math.abs(h-1.3*.47)<1e-5)counts[1]++;
  }
  assert.deepEqual(counts,[6,2]);
});

test('F2.2 同伴橫越是成對短踏片，手輪方向是一條向左折的長踏片；陪跑時讓出通道，互不重疊',()=>{
  const {group,rig}=tower();
  rig.update(dt,{x:0,z:0});
  const guides=named(group,'王冠迴廊・地面足印'),bridge=named(group,'王冠迴廊・手輪踏片過道');
  const flat=parts(guides).filter(a=>a.box&&a.h<.05);
  const short=flat.filter(a=>a.w<.5&&a.d<.5),long=flat.filter(a=>a.w>1||a.d>1);
  assert.equal(short.length+long.length,flat.length);
  // Short treads: always two abreast, running east-west along the lane at z=-10.
  assert.equal(short.length%2,0);assert.ok(short.length>=14);
  for(const a of short){
    assert.ok(a.w>a.d*2&&Math.abs(Math.abs(a.z+10)-.21)<1e-6);
    assert.equal(short.filter(b=>b.x===a.x).length,2);
  }
  // Long tread: north along x=2.57, then one leg west to the wheel column.
  const run=long.filter(a=>a.d>1),bend=long.filter(a=>a.w>5);
  assert.ok(run.length>=2&&bend.length>=1&&run.length+bend.length===long.length);
  for(const a of run)assert.ok(Math.abs(a.x-2.57)<1e-6);
  for(const a of bend){
    assert.ok(a.z<-11.5&&a.x-a.w/2<-3.5&&a.x-a.w/2>-3.88,'向左折到手輪那一列，不壓到列首菱片');
    assert.ok(a.x+a.w/2<=2.635+1e-6&&a.x+a.w/2>2.57,'轉角與直段接合');
  }
  assert.ok(Math.min(...run.map(a=>a.z-a.d/2))<=Math.max(...bend.map(a=>a.z+a.d/2))+1e-6);
  // Nothing of the long tread lies between the lane rails (|z+10| < .672) ...
  for(const a of run)assert.ok(Math.abs(a.z+10)-a.d/2>=.7);
  // ... except the lift-out piece, which closes the strip when nobody is running.
  const span=parts(bridge);
  assert.ok(bridge.visible&&span.length&&span.every(a=>a.box&&Math.abs(a.x-2.57)<1e-6));
  const gold=span.reduce((a,b)=>a.d>b.d?a:b);
  assert.ok(Math.abs(gold.z+10)<1e-6&&gold.d/2>=.72&&gold.d/2<=.72+1e-6);
  rig.escort(true);rig.update(dt,{x:0,z:0});assert.equal(bridge.visible,false);
  rig.escort(false);rig.update(dt,{x:0,z:0});assert.equal(bridge.visible,true);
  // No two floor pieces share ground, apart from an inlay lying wholly on its own strip.
  const all=[...parts(guides),...span].filter(a=>a.h<.1);
  const rect=a=>a.box?[a.x-a.w/2,a.x+a.w/2,a.z-a.d/2,a.z+a.d/2]:null;
  for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
    const a=all[i],b=all[j],ra=rect(a),rb=rect(b);
    if(ra&&rb){
      const over=Math.min(ra[1],rb[1])-Math.max(ra[0],rb[0])>1e-6&&Math.min(ra[3],rb[3])-Math.max(ra[2],rb[2])>1e-6;
      const inside=(p,q)=>p[0]>=q[0]-1e-9&&p[1]<=q[1]+1e-9&&p[2]>=q[2]-1e-9&&p[3]<=q[3]+1e-9;
      assert.ok(!over||inside(ra,rb)||inside(rb,ra),'box '+i+' '+j);
    }else{
      // A flat gem is a rhombus. Test its four tips and centre against the other piece.
      const [g,o]=a.box?[b,a]:[a,b];
      // The two raised posts by the call ring stand over their own gem and the ring, as before.
      if(o.box&&o.h>.05)continue;
      const tips=[[0,0],[g.w/2,0],[-g.w/2,0],[0,g.d/2],[0,-g.d/2]];
      for(const [u,v] of tips){
        const x=g.x+u-o.x,z=g.z+v-o.z;
        const hit=o.box?Math.abs(x)<o.w/2-1e-6&&Math.abs(z)<o.d/2-1e-6:Math.abs(x)/(o.w/2)+Math.abs(z)/(o.d/2)<1-1e-6;
        assert.ok(!hit,'gem '+i+' '+j+' '+JSON.stringify([g,o]));
      }
    }
  }
  // After the right leaf is up the whole floor guide retires, bridge included.
  rig.frames[1].reset(true);rig.update(dt,{x:0,z:0});
  assert.equal(guides.visible,false);assert.equal(bridge.visible,false);
});

test('F2.3 捲軸指針只跟 trial.amount：左端隨左門降、右端隨右門升，等人時一起停，重讀直接到位',()=>{
  const {group,rig}=tower(),f=rig.frames[1],p={x:f.x,z:f.z+3};
  const needle=named(group,'王冠迴廊・捲軸指針');
  const wheel=group.children.find(g=>g.position.x===-5.72&&g.position.y===1.84);
  const tip=side=>needle.position.y+Math.sin(needle.rotation.z)*side*1.13;
  const read=()=>({amount:f.amount,needle:needle.rotation.z,wheel:wheel.rotation.z,left:f.lift.position.y,right:f.north.position.y,l:tip(-1),r:tip(1)});
  rig.update(dt,p);
  const start=read();
  assert.equal(start.amount,0);assert.ok(start.l>start.r,'開始：左高右低');
  assert.ok(f.start(true));
  const seen=[start];
  for(let i=0;i<48;i++){rig.update(dt,p);seen.push(read())}
  const mid=read();
  assert.ok(Math.abs(mid.amount-.5)<1e-6&&Math.abs(mid.needle)<1e-6,'中途：水平');
  // Someone steps under the leaf: wheel, needle and the right leaf freeze on the same frame.
  p.z=f.z;
  for(let i=0;i<30;i++){rig.update(dt,p);assert.ok(f.waiting);assert.deepEqual(read(),mid)}
  p.z=f.z+3;
  for(let i=0;i<60;i++){rig.update(dt,p);seen.push(read())}
  const end=read();
  assert.equal(end.amount,1);assert.equal(f.wet,true);assert.ok(end.l<end.r,'到位：左低右高');
  for(let i=1;i<seen.length;i++){
    const a=seen[i-1],b=seen[i],moved=b.amount!==a.amount;
    assert.ok(b.needle>=a.needle&&b.left<=a.left&&b.right>=a.right&&b.l<=a.l&&b.r>=a.r);
    for(const k of ['needle','wheel','left','right'])assert.equal(b[k]!==a[k],moved,k+' '+i);
    assert.ok(Math.abs(b.needle-(2*b.amount-1)*.42)<1e-12);
  }
  for(let i=0;i<20;i++){rig.update(dt,p);assert.deepEqual(read(),end)}
  // Fixed ticks: three on each end plate, the outer two at the tips' stops.
  const ticks=parts(group,false).filter(a=>a.box&&Math.abs(a.z+20.07)<1e-6&&a.h<.1);
  assert.equal(ticks.length,6);
  for(const side of [-1,1]){
    const ys=ticks.filter(a=>(a.x+3.61)*side>0).map(a=>+(a.y-4.19).toFixed(3)).sort((a,b)=>a-b);
    assert.deepEqual(ys,[-.46,0,.46]);
    assert.ok(Math.abs(Math.abs(start.l-4.19)-.46)<.01);
  }
  // A cleared save shows the finished reading on the first frame.
  const again=tower(),g=again.rig.frames[1],n=named(again.group,'王冠迴廊・捲軸指針');
  g.reset(true);again.rig.update(dt,p);
  assert.equal(n.rotation.z,end.needle);assert.equal(g.north.position.y,end.right);
});

test('F2.4 門下有人時木擋桿伸出、門不降，離開後縮回並正常落門；contains 與碰撞照舊',()=>{
  for(const who of ['player','partner']){
    const {group,rig}=tower(),f=rig.frames[1],stay=named(group,'王冠迴廊・木擋桿');
    const away={x:f.x,z:f.z+3},under={x:f.x,z:f.z};
    const args=on=>who==='player'?[on?under:away,[]]:[away,on?[under]:[]];
    const blocked=boxes=>boxes.some(b=>b.x===f.x&&b.z===f.z&&b.d===.48);
    rig.update(dt,...args(false));
    const rest=stay.position.x;
    assert.ok(stay.visible&&Math.abs(rest+.87)<1e-9,'平時掛在右門柱南面');
    let done=0;
    assert.ok(f.start(true,()=>done++));
    for(let i=0;i<40;i++){
      const boxes=rig.update(dt,...args(true));
      assert.ok(f.waiting&&f.busy);assert.equal(f.lift.position.y,4.05);assert.equal(f.amount,0);
      // The occupant may walk out. Anyone else is kept from stepping under the held leaf.
      assert.equal(blocked(boxes),who==='partner');
      if(i)assert.ok(stay.position.x<rest,'抵桿可見');
    }
    assert.ok(Math.abs(stay.position.x-(rest-1.3))<1e-9,'伸到底');
    assert.ok(stay.position.x-.85>f.x-2.375&&stay.position.x+.85<=-1.32+1e-9,'桿頭在門洞內、桿尾仍在套筒裡');
    let previous=stay.position.x;
    for(let i=0;i<96;i++){
      rig.update(dt,...args(false));
      assert.ok(!f.waiting);assert.ok(stay.position.x>=previous);previous=stay.position.x;
    }
    assert.equal(done,1);assert.equal(f.wet,true);assert.equal(f.lift.position.y,0);
    assert.ok(Math.abs(stay.position.x-rest)<1e-9,'離開後縮回');
    assert.ok(blocked(rig.update(dt,...args(false))));
    // Same threshold as before the stay existed.
    assert.ok(f.contains({x:f.x,z:f.z+.689})&&!f.contains({x:f.x,z:f.z+.69}));
    assert.ok(f.contains({x:f.x+2.849,z:f.z})&&!f.contains({x:f.x+2.85,z:f.z}));
    assert.deepEqual(f.barrier,{x:-3.8,z:-21,w:5,d:.48,h:3.9});
  }
  // Re-entering under a leaf that is already coming down holds it where it is.
  const {group,rig}=tower(),f=rig.frames[1],stay=named(group,'王冠迴廊・木擋桿'),p={x:f.x,z:f.z+3};
  f.start(true);for(let i=0;i<19;i++)rig.update(dt,p);
  const high=f.lift.position.y;assert.ok(high>2.08&&high<4.05);
  p.z=f.z;for(let i=0;i<30;i++)rig.update(dt,p);
  assert.equal(f.lift.position.y,high);assert.ok(Math.abs(stay.position.x+2.17)<1e-9);
  f.reset(false);for(let i=0;i<30;i++)rig.update(dt,p);
  assert.ok(Math.abs(stay.position.x+.87)<1e-9,'重置後收回');
});

test('F2.4 真實同伴進入門洞、持桿、後退讓門，玩家能離開，離場不留占位',t=>{
  const game=readFileSync(new URL('game.js',demo),'utf8');
  assert.match(game,/main\.update\(dt\);\s*const blocks=g\.site\.machines\.update\(dt,p,main\.gateOccupants\)/);
  for(const route of ['raid','teach'])for(const hz of [30,60,120]){
    const {group,rig}=tower(),p=new T.Vector3(1.75,0,-9.1),gate=rig.frames[1];
    const bar=named(group,'王冠迴廊・木擋桿'),g={zone:'tower',site:{group,machines:rig},p};
    const journal={has:k=>k===route,world:{lift:true}};
    let saves=0,held=0,full=0,moved=false;
    const main=story(g,journal,{note:noop},{play:noop},(_,world,done)=>{
      assert.equal(gate.wet,true);assert.equal(gate.waiting,false);
      assert.deepEqual(world,{brake:true,bypass:true});saves++;Object.assign(journal.world,world);done();
    },noop);
    main.reset();main.points().find(o=>o.id==='relay').use();p.z=-8;
    const under=()=>main.gateOccupants.some(pos=>gate.contains(pos));
    for(let i=0;i<9*hz;i++){
      main.update(1/hz);
      const boxes=rig.update(1/hz,p,main.gateOccupants);
      if(gate.waiting){
        held++;
        assert.ok(gate.busy&&under()&&!gate.contains(p));
        assert.ok(group.children.some(o=>o.visible&&o.position===main.gateOccupants[0]));
        assert.equal(gate.amount,0);assert.equal(gate.lift.position.y,4.05);
        assert.ok(boxes.some(b=>b.x===-3.8&&b.z===-21&&b.d===.48));
        assert.ok(bar.visible&&bar.position.x<-.87);
        if(bar.position.x<=-2.169)full++;
      }
      if(gate.amount>0){assert.ok(held>0&&!under());moved=true}
    }
    assert.ok(held/hz>.39&&full/hz>.15&&moved);
    assert.equal(bar.position.x,-.87);assert.equal(saves,1);assert.ok(rig.bypassOpen);
    assert.deepEqual(main.gateOccupants,[]);
    g.zone='outside';assert.equal(main.gateOccupants,undefined);
    t.diagnostic(route+' '+hz+' Hz · waiting '+held+' frames, fully extended '+full);
    main.dispose();
  }
});

for(const [route,name] of [['raid','小雨'],['teach','樫']]){
 test('F2.5 '+name+'：三秒內退讓、逾時、途中折返再叫；取消不拉閂，成功只提交一次，轉角不瞬移',()=>{
  const {rig}=tower(),group=new T.Group(),p=new T.Vector3(1.75,0,-9.2);
  rig.frames[0].reset(false);
  const g={p,site:{group,machines:rig}},notes=[];
  let commits=0,closed=0;
  const relay=galleryRelay(g,k=>k===route,{note:a=>notes.push(a)},{play:noop},done=>{
    commits++;
    return rig.frames[1].start(true,()=>{closed++;rig.openBypass(true);done()});
  });
  const helper=group.children[0],q=helper.position,turn=helper.rotation;
  const lane=named(group,'Gallery · partner lane'),bridge=named(rig.frames[1].lift.parent,'王冠迴廊・手輪踏片過道');
  const log=[];
  const step=(n=1)=>{for(let i=0;i<n;i++){
    relay.update(dt);rig.update(dt,p,[]);
    log.push({stage:relay.stage,x:q.x,z:q.z,yaw:turn.y,pitch:turn.x,roll:turn.z});
    assert.equal(bridge.visible,!lane.visible&&!rig.frames[1].wet,'過道片與同伴通道不同時出現，右門升起後整組收起');
  }};
  step(30);
  assert.equal(relay.stage,'idle');assert.ok(helper.visible&&bridge.visible);

  // 逾時：三秒沒退就取消，不拉閂。
  relay.start();step(1);assert.equal(relay.stage,'yield');assert.equal(bridge.visible,false);
  // Only one column of south arrows is on the floor while the partner waits.
  const south=[];
  group.traverse(o=>{if(o.isMesh&&o.visible&&o.parent.visible&&o!==lane&&!o.isSkinnedMesh&&o.geometry.type==='BufferGeometry'&&o.material.type==='MeshBasicMaterial'&&!helper.getObjectById(o.id))south.push(o)});
  assert.equal(south.length,1);
  const arrows=south[0].geometry,xs=[],zs=[];
  for(let i=0;i<arrows.drawRange.count;i++){xs.push(arrows.attributes.position.getX(i));zs.push(arrows.attributes.position.getZ(i))}
  assert.equal(arrows.drawRange.count,36);
  assert.ok(Math.max(...xs.map(Math.abs))<=.52+1e-6&&Math.min(...zs)>=0,'一條、朝南');
  step(181);
  assert.equal(relay.stage,'idle');assert.equal(commits,0);assert.equal(lane.visible,false);

  // 途中折返：同伴橫越時搶回通道，停步、不拉閂，可再叫。
  step(20);relay.start();step(1);p.z=-8.2;step(30);
  assert.equal(relay.stage,'cross');
  p.z=-9.7;p.x=q.x-1;step(1);
  assert.equal(relay.stage,'idle');assert.equal(commits,0);assert.equal(lane.userData.signal,'stop');
  step(60);assert.equal(lane.visible,false);assert.ok(bridge.visible);
  // 北跑途中擋在同伴前面也一樣。
  p.set(1.75,0,-9.2);relay.start();step(1);p.z=-8.2;
  while(relay.stage!=='run')step(1);
  step(20);p.set(q.x,0,q.z-.5);step(1);
  assert.equal(relay.stage,'idle');assert.equal(commits,0);assert.equal(rig.frames[1].busy,false);

  // 成功：三秒內退一步。跑速與觸發點照舊，轉身與重心連續。
  p.set(1.75,0,-9.2);step(50);
  relay.start();step(100);assert.equal(relay.stage,'yield');
  p.z=-8.2;
  const from=log.length;
  while(relay.stage!=='done'&&log.length<from+600)step(1);
  const done=log.slice(from),count=s=>done.filter(a=>a.stage===s).length;
  assert.equal(relay.stage,'done');assert.equal(commits,1);assert.equal(closed,1);
  // Same frame counts as the original: 8.58 m at 6.7 m/s, 12.39 m at 6.25 m/s, .49 s at the latch.
  // The cross count misses the frame on which the stage flips from yield.
  assert.deepEqual([count('cross'),count('run'),count('pull')],[76,119,30]);
  const cross=done.filter(a=>a.stage==='cross'),run=done.filter(a=>a.stage==='run'),pull=done.filter(a=>a.stage==='pull');
  for(let i=1;i<done.length;i++){
    const a=done[i-1],b=done[i];
    if(b.stage==='done')break;
    assert.ok(Math.hypot(b.x-a.x,b.z-a.z)<=6.7*dt+1e-9,'不瞬移 '+i);
    assert.ok(a.yaw-b.yaw>=-1e-9&&a.yaw-b.yaw<=9*dt+1e-9,'轉身連續且同向 '+i);
    assert.ok(Math.abs(b.pitch-a.pitch)<.06&&Math.abs(b.roll-a.roll)<.06,'重心連續 '+i);
  }
  for(let i=1;i<cross.length;i++)assert.ok(Math.abs(cross[i-1].x-cross[i].x-6.7*dt)<1e-9||cross[i].x===-3.8);
  for(let i=1;i<run.length;i++)assert.ok(Math.abs(run[i-1].z-run[i].z-6.25*dt)<1e-9||run[i].z===-22.39);
  assert.ok(Math.abs(run[0].x+3.8)<1e-9&&Math.abs(pull[0].z+22.39)<1e-9);
  // 起跑前傾，進轉角前已開始轉並向內壓，停步後仰，拉閂時已回身向門。
  assert.ok(Math.max(...cross.slice(0,12).map(a=>a.pitch))>.2);
  assert.ok(cross.at(-1).yaw<-Math.PI/2-.3&&cross.at(-1).roll>.08);
  assert.ok(Math.abs(cross[40].yaw+Math.PI/2)<.02&&Math.abs(cross[40].roll)<.01);
  assert.ok(Math.max(...run.slice(0,12).map(a=>a.roll))>.2);
  assert.ok(Math.abs(run[30].yaw+Math.PI)<.01&&Math.abs(run[60].roll)<.01);
  assert.ok(run.at(-1).pitch<run[60].pitch-.12&&Math.min(...pull.slice(0,8).map(a=>a.pitch))<-.1);
  assert.ok(Math.abs(pull.at(-1).yaw+2*Math.PI)<.06,'拉閂結束時已面向門');
  // The shortcut opens only after the left leaf is down.
  step(120);assert.ok(rig.bypassOpen);assert.equal(commits,1);assert.equal(helper.visible,false);
  relay.dispose();assert.equal(group.children.length,0);
 });
}

test('F2.6 兩半紋章只在花壇降到底時接成路標：手輪路線不顯示，重讀立即接通，站在上面回升不夾人',()=>{
  const {group,rig}=tower(),seal=named(group,'王冠迴廊・近路路標'),deck=named(group,'王冠迴廊・連動花壇');
  const f=rig.frames[1],p={x:3.2,z:-10};
  const bed=boxes=>boxes.some(b=>b.x===3&&b.z===-14);
  const check=boxes=>{
    assert.equal(seal.visible,rig.bypassOpen);assert.equal(deck.visible,!rig.bypassOpen);
    assert.equal(bed(boxes),!rig.bypassOpen);
  };
  // 手動手輪路線：左門落定、右門升起，花壇不動，沒有通行記號。
  check(rig.update(dt,p));
  f.start(true);
  for(let i=0;i<130;i++){check(rig.update(dt,p));assert.equal(seal.visible,false)}
  assert.ok(f.wet&&!rig.bypassOpen&&deck.position.y===0);
  // 同伴路線：下沉途中仍擋路、不顯示，落底那一格才接通。
  rig.openBypass(true);
  let frames=0;
  while(!rig.bypassOpen&&frames<200){check(rig.update(dt,p));frames++}
  assert.ok(frames>=69&&frames<=71,'1.16 秒落底，實際 '+frames);
  assert.ok(seal.visible&&!deck.visible);
  // The halves: three stepped bars on each side of both seams, mirrored across the seam.
  const flat=a=>a.box&&a.h<.05&&Math.abs(a.x-3.2)<1e-6&&!a.flat;
  const inner=parts(seal).filter(flat),outer=parts(group,false).filter(flat);
  assert.equal(inner.length,6);assert.equal(outer.length,6);
  for(const side of [-1,1]){
    const seam=-14+side*1.184,key=a=>[a.w,+Math.abs(a.z-seam).toFixed(3)].join();
    const a=inner.filter(b=>(b.z-seam)*side<0&&Math.abs(b.z-seam)<.5).map(key).sort();
    const b=outer.filter(c=>(c.z-seam)*side>0&&Math.abs(c.z-seam)<.5).map(key).sort();
    assert.equal(a.length,3);assert.deepEqual(a,b);
  }
  for(const a of parts(seal))assert.ok(Math.abs(a.z+14)<1.184-.045&&a.y<.08,'內半與箭頭都在花壇原位、貼地');
  for(const a of outer)assert.ok(Math.abs(a.z+14)>1.184+.045,'外半在走道上');
  const arrows=parts(seal).filter(a=>a.flat);
  assert.equal(arrows.length,6);
  for(const a of arrows)assert.ok(Math.abs(Math.abs(a.turn)-Math.PI/4)<1e-6&&Math.sign(a.turn)===Math.sign(a.x-3.2),'箭頭尖端朝北');
  // 站在花壇原位時要求回升：不升、不擋、記號留著；走開後才升起。
  p.z=-14;rig.openBypass(false);
  for(let i=0;i<120;i++){const boxes=rig.update(dt,p);check(boxes);assert.ok(rig.bypassOpen&&!bed(boxes))}
  p.z=-10;
  const first=rig.update(dt,p);check(first);
  assert.ok(!rig.bypassOpen&&bed(first)&&!seal.visible);
  for(let i=0;i<80;i++)check(rig.update(dt,p));
  assert.ok(deck.position.y===0);
  // 同伴站在上面也一樣。
  rig.openBypass(true,true);check(rig.update(dt,p));assert.ok(rig.bypassOpen);
  rig.openBypass(false);
  for(let i=0;i<30;i++){const boxes=rig.update(dt,p,[{x:5,z:-14.5}]);assert.ok(rig.bypassOpen&&!bed(boxes)&&seal.visible)}
  // 重讀：捷徑存檔第一格就接通；手輪存檔第一格就沒有。
  const relay=tower();relay.rig.frames[1].reset(true);relay.rig.openBypass(true,true);
  assert.ok(relay.rig.bypassOpen&&named(relay.group,'王冠迴廊・近路路標').visible);
  assert.ok(!relay.rig.update(dt,{x:3.2,z:-14}).some(b=>b.x===3&&b.z===-14));
  const manual=tower();manual.rig.frames[1].reset(true);manual.rig.openBypass(false,true);
  manual.rig.update(dt,p);
  assert.ok(!manual.rig.bypassOpen&&!named(manual.group,'王冠迴廊・近路路標').visible);
});
