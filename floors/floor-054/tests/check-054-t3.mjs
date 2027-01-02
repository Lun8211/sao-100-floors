// MIT · ai_assisted: true · human_reviewed: true
// T3 北門分件的離線驗收。以記錄用繪圖函式取樣，不開瀏覽器、不載入 outside.js。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../../../docs/demos/floor-041/three.module.min.js';
import {northGateDetails,northGate} from '../../../docs/demos/floor-054/north-gate.js';

const demo=new URL('../../../docs/demos/floor-054/',import.meta.url);
const source=readFileSync(new URL('north-gate.js',demo),'utf8');
const outside=readFileSync(new URL('outside.js',demo),'utf8');
const GATE=-19.8, {radius:R,spring:BASE,ribs,depth,tower:TX,shaft,wall}=northGate;
const facet=Math.PI/5, flat=shaft*Math.cos(facet/2), step=Math.PI/ribs;
const skin=a=>flat/Math.cos(((a%facet)+facet)%facet-facet/2);
const finite=(...n)=>assert.ok(n.flat(2).every(Number.isFinite),'non-finite '+n);

// 每個構件留下所屬分組、材質、顏色、三角面數和一組取樣點（含八角與內部格點）。
function collect(gate){
  const prims=[],parts=[],read=new Set();
  let section=null;
  const keep=(kind,type,color,pts,tris,more={})=>{
    assert.ok(section,'drawn before part()');
    finite(pts.map(p=>p.toArray()));
    prims.push({section,kind,type,color,pts,tris,bounds:new T.Box3().setFromPoints(pts),...more});
  };
  const grid=[0,.25,.5,.75,1].map(f=>f-.5);
  const api={
    gate,
    part(name){section=name;parts.push(name)},
    box(type,color,x,y,z,w,h,d,rx=0,ry=0,rz=0){
      finite(x,y,z,w,h,d,rx,ry,rz);assert.ok([w,h,d].every(n=>n>0),'box size '+[w,h,d]);
      const m=new T.Matrix4().compose(new T.Vector3(x,y,z),
        new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,'YXZ')),new T.Vector3(w,h,d));
      const pts=grid.flatMap(i=>grid.flatMap(j=>grid.map(k=>new T.Vector3(i,j,k).applyMatrix4(m))));
      keep('box',type,color,pts,12,{at:[x,y,z],size:[w,h,d],rot:[rx,ry,rz]});
    },
    drum(type,color,x,y,z,diam,h,style='round',rx=0){
      finite(x,y,z,diam,h,rx);assert.ok(diam>0&&h>0,'drum size');
      const n=style==='cone'?12:10, top=style==='cone'?0:style==='cap'?.33:.5;
      const m=new T.Matrix4().compose(new T.Vector3(x,y,z),
        new T.Quaternion().setFromEuler(new T.Euler(rx,0,0)),new T.Vector3(diam,h,diam));
      const pts=[];
      for(const [v,r] of [[-.5,.5],[0,(top+.5)/2],[.5,top]])for(let i=0;i<n;i++){
        const a=i*2*Math.PI/n;
        pts.push(new T.Vector3(r*Math.sin(a),v,r*Math.cos(a)).applyMatrix4(m));
      }
      keep('drum',type,color,pts,style==='cone'?24:40,{at:[x,y,z],size:[diam,h,diam],style,rot:[rx,0,0]});
    },
    strut(type,color,a,b,w,d=w){
      finite(a,b,w,d);assert.ok(w>0&&d>0);assert.equal(a.length,3);assert.equal(b.length,3);
      const p=new T.Vector3(...a),q=new T.Vector3(...b);
      assert.ok(p.distanceTo(q)>1e-3,'zero-length strut');
      const pts=[];
      for(const f of grid)for(const o of [[0,0,0],[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){
        pts.push(p.clone().lerp(q,f+.5).add(new T.Vector3(...o).multiplyScalar(Math.max(w,d)/2)));
      }
      keep('strut',type,color,pts,12,{a,b,size:[w,d]});
    },
    face(type,color,p,uv,wind,shade){
      assert.ok([3,4].includes(p.length));
      for(const attr of [uv,wind,shade])if(attr){assert.equal(attr.length,p.length);finite(attr)}
      const v=p.map(a=>{assert.equal(a.length,3);return new T.Vector3(...a)});
      for(let j=1;j<v.length-1;j++){
        assert.ok(new T.Triangle(v[0],v[j],v[j+1]).getArea()>1e-6,'zero area in '+section);
      }
      const mid=v.map((a,i)=>a.clone().lerp(v[(i+1)%v.length],.5));
      keep('face',type,color,[...v,...mid,v.reduce((s,a)=>s.add(a),new T.Vector3()).divideScalar(v.length)],p.length-2,{p});
    }
  };
  // 模組只能讀這六個鍵。亂數、燈表、碰撞、地面陰影一碰就失敗。
  northGateDetails(new Proxy(api,{get(target,key){
    assert.ok(key in target,'unexpected argument '+String(key));read.add(key);return target[key];
  }}));
  return {prims,parts,read};
}
const scene=collect(GATE), {prims}=scene;
const of=(...names)=>prims.filter(p=>names.includes(p.section));
const bounds=list=>list.reduce((b,p)=>b.union(p.bounds),new T.Box3());
const hex=c=>'#'+new T.Color(c).getHexString();
// 相對塔心的極座標，signed 為離十邊塔面的距離（正值在石面外）。
function polar(p,s,gate=GATE){
  const dx=p.x-s*TX,dz=p.z-gate,rho=Math.hypot(dx,dz);
  return {rho,signed:rho-skin(Math.atan2(dx,dz))};
}
const span=(p,s)=>{const d=p.pts.map(q=>polar(q,s).signed);return [Math.min(...d),Math.max(...d)]};
const inPassage=p=>p.y<=BASE?Math.abs(p.x)<R-1e-6:Math.hypot(p.x,p.y-BASE)<R-1e-6;
const sideOf=p=>Math.sign(p.bounds.getCenter(new T.Vector3()).x);

test('T3.1 分為西塔、東塔、拱腹、城內面、城外面五組，尺寸有限且為正，不取亂數、燈表與碰撞',t=>{
  assert.deepEqual(scene.parts,['westTower','eastTower','soffit','cityFace','fieldFace']);
  assert.deepEqual([...scene.read].sort(),['box','drum','face','gate','part','strut']);
  assert.deepEqual(new Set(prims.map(p=>p.type)),new Set(['stone','iron','roof','paint']));
  const range={
    westTower:[[-9.85,-.11,GATE-2.73],[-4.3,11.9,GATE+2.73]],
    eastTower:[[4.3,-.11,GATE-2.73],[9.85,11.9,GATE+2.73]],
    soffit:[[-5.45,2.5,GATE-1.56],[5.45,8.9,GATE+1.17]],
    cityFace:[[-8.2,2.8,GATE+1.1],[8.2,9,GATE+2.5]],
    fieldFace:[[-14.15,-.11,GATE-1.6],[14.15,8.25,GATE-.9]]
  };
  let total=0;
  for(const name of scene.parts){
    const list=of(name),b=bounds(list),tris=list.reduce((n,p)=>n+p.tris,0);
    total+=tris;
    assert.ok(list.length>0);
    assert.ok(new T.Box3(new T.Vector3(...range[name][0]),new T.Vector3(...range[name][1])).containsBox(b),
      name+' '+b.min.toArray()+' '+b.max.toArray());
    t.diagnostic(`${name}: ${list.length} 件 ${tris} 面 x ${b.min.x.toFixed(2)}..${b.max.x.toFixed(2)} `+
      `y ${b.min.y.toFixed(2)}..${b.max.y.toFixed(2)} z ${b.min.z.toFixed(2)}..${b.max.z.toFixed(2)}`);
  }
  assert.ok(total<5000,total+' triangles');
  t.diagnostic(total+' triangles in '+prims.length+' primitives');
  // 兩塔互為鏡像。
  const w=bounds(of('westTower')),e=bounds(of('eastTower'));
  assert.ok(Math.abs(w.min.x+e.max.x)<1e-9&&Math.abs(w.max.x+e.min.x)<1e-9&&Math.abs(w.max.y-e.max.y)<1e-9);
  // 不是第二座門：沒有錐頂、沒有塔身或城牆尺寸的量體。
  for(const p of prims){
    assert.notEqual(p.style,'cone');
    if(p.kind==='drum')assert.ok(p.size[1]<=1,'tall drum '+p.size);
    if(p.kind==='box')assert.ok(p.size[0]*p.size[1]*p.size[2]<2.1,'bulk '+p.size);
  }
  // 重跑結果相同，改 gate 只平移 z。
  const again=collect(GATE),moved=collect(GATE+5);
  assert.equal(again.prims.length,prims.length);
  prims.forEach((p,i)=>{
    assert.deepEqual(again.prims[i].pts,p.pts);
    const q=moved.prims[i].bounds;
    assert.ok(Math.abs(q.min.z-p.bounds.min.z-5)<1e-9&&Math.abs(q.max.x-p.bounds.max.x)<1e-9);
  });
});

test('T3.1 模組常數與 outside.js 的北門本體一致，本體只有一座，兩側碰撞箱原樣',()=>{
  for(const line of ['const gate=-19.8;',`arch(gate,${R},${BASE},.88,${depth},'stone',stone);`,
    `buttress(${TX}*s,gate,10.75,${shaft},0x307782);`,'solid(9.28*s,gate,9.68,2.21,6.38);',
    `solid(${TX}*s,gate,4.42,4.4,10.75);`,'wreath(post,7,gate+2.36,1.08);','lamp(4.84*s,3.02,gate+1.52);',
    'const post=6.97*s;','box(\'stone\',stone,9.28*s,3.19,gate,9.68,6.38,2.21);']){
    assert.equal(outside.split(line).length,2,line);
  }
  assert.deepEqual([...northGate.wreath],[6.97,7,2.36,1.08]);
  assert.deepEqual([...northGate.lamp],[4.84,3.02,1.52]);
  assert.equal(wall,2.21/2);
  assert.match(source,/^\/\/ MIT · ai_assisted: true · human_reviewed: true\n/);
  assert.doesNotMatch(source,/\bimport\b|Math\.random|\bglow\b|\blights\b|\bsolid\b|colliders|fetch\(|PointLight|SpotLight/);
});

test('T3.2 錐頂下有承托石、狹縫暗帶、挑簷石與外翻瓦簷兩層，原塔尖不動，上空不合攏',t=>{
  for(const [name,s] of [['westTower',-1],['eastTower',1]]){
    const list=of(name);
    const corbels=list.filter(p=>p.kind==='box'&&p.at[1]>9.9&&p.at[1]<10.35);
    assert.equal(corbels.length,40);
    const upper=corbels.filter(p=>p.at[1]>10.1);
    // 二十塊承托石各自埋進塔面，石與石之間留空。
    const angles=upper.map(p=>Math.atan2(p.at[0]-s*TX,p.at[2]-GATE)).sort((a,b)=>a-b);
    angles.forEach((a,i)=>{if(i)assert.ok(Math.abs(a-angles[i-1]-facet/2)<1e-6)});
    for(const p of corbels){const [lo,hi]=span(p,s);assert.ok(lo<-.05&&hi>.15&&hi<.42,[lo,hi]+'')}
    const drums=list.filter(p=>p.kind==='drum');
    assert.deepEqual(drums.map(p=>p.type),['iron','stone','roof']);
    const [slot,course,skirt]=drums;
    // 狹縫暗帶略出塔面、退在承托石後。
    assert.ok(slot.size[0]/2>shaft+.03&&slot.size[0]/2<shaft+.1);
    assert.ok(Math.abs(slot.at[1]-slot.size[1]/2-9.89)<1e-9&&slot.at[1]+slot.size[1]/2<course.at[1]+course.size[1]/2);
    // 兩層簷：挑簷石頂 10.47，瓦簷底 10.83，中間只露出原有的乳白石圈。
    const courseTop=course.at[1]+course.size[1]/2, skirtBase=skirt.at[1]-skirt.size[1]/2;
    assert.ok(course.size[0]/2>2.505&&skirt.size[0]/2>course.size[0]/2);
    assert.ok(skirtBase-courseTop>.3,'tiers '+courseTop+' '+skirtBase);
    assert.equal(skirt.style,'cap');
    // 瓦簷上端收進原錐頂（底徑 5.01、底高 10.871、高 5.742），不另立塔頂。
    const top=skirt.at[1]+skirt.size[1]/2, cone=2.505*(1-(top-10.871)/5.742);
    assert.ok(skirt.size[0]*.33<cone-.2&&top<12);
    for(const p of list)for(const q of p.pts){
      const {rho}=polar(q,s);
      if(q.y>courseTop+.01&&q.y<skirtBase-.01)assert.ok(rho<2.4,'between tiers '+rho);
      assert.ok(rho<=2.72+1e-9);
    }
    assert.ok(bounds(list).max.y<11.9);
  }
  const inner=Math.min(...of('westTower','eastTower').flatMap(p=>p.pts.map(q=>Math.abs(q.x))));
  assert.ok(inner>=TX-2.72-1e-9);
  t.diagnostic(`兩塔新簷內緣相距 ${(2*inner).toFixed(2)} m，原錐頂底緣相距 ${(2*(TX-2.505)).toFixed(2)} m`);
  assert.ok(2*inner>.95*2*(TX-2.505));
});

test('T3.3 塔基立石落地、射窗石框都咬進十邊塔面，靠街與背光兩側用色和開窗不同，沒有發光面',()=>{
  for(const [name,s] of [['westTower',-1],['eastTower',1]]){
    const list=of(name).filter(p=>p.kind==='box'&&p.at[1]<9.85);
    for(const p of list){
      const [lo,hi]=span(p,s);
      assert.ok(lo<-.02&&hi>.02&&hi<.45,name+' floats or sinks '+p.at+' '+[lo,hi]);
    }
    const uprights=list.filter(p=>p.size[1]>1.2&&p.at[1]<1);
    const caps=list.filter(p=>p.size[1]===.12);
    assert.equal(uprights.length,8);assert.equal(caps.length,8);
    for(const p of uprights){
      assert.ok(p.bounds.min.y<=-.04&&p.bounds.min.y>=-.11,'plinth off the ground');
      assert.ok(Math.min(...p.pts.map(q=>Math.abs(q.x)))>R,'plinth in the passage');
      const cap=caps.find(c=>Math.hypot(c.at[0]-p.at[0],c.at[2]-p.at[2])<.1);
      assert.ok(cap&&cap.bounds.min.y<=p.bounds.max.y+1e-9&&cap.bounds.min.y>p.bounds.max.y-.02);
    }
    // 八面立石分成城內四面、城外四面，被城牆埋住的兩面不放。
    assert.equal(uprights.filter(p=>p.at[2]>GATE+wall).length,4);
    assert.equal(uprights.filter(p=>p.at[2]<GATE-wall).length,4);
    const frames=list.filter(p=>p.at[1]>7.8&&p.type==='stone');
    const street=frames.filter(p=>p.at[2]>GATE),lee=frames.filter(p=>p.at[2]<GATE);
    assert.equal(street.length,15);assert.equal(lee.length,12);
    const tones=l=>new Set(l.map(p=>hex(p.color)));
    assert.deepEqual(tones(street),new Set(['#e9d6b0','#d0c2ab']));
    assert.deepEqual(tones(lee),new Set(['#8d8b8e','#b6aca0']));
    // 原有三道射窗在 i*.785、半徑 2.2、高 8.0625 至 9.5675，石框各自環住。
    for(const i of [-1,0,1]){
      const a=i*.785,c=new T.Vector3(s*TX+shaft*Math.sin(a),8.815,GATE+shaft*Math.cos(a));
      const near=street.filter(p=>Math.hypot(p.at[0]-c.x,p.at[2]-c.z)<.3);
      assert.equal(near.length,i?6:3);
      const b=bounds(near);
      assert.ok(b.max.y>9.5675&&b.min.y<(i?8.0625:8.45));
      // 石框前緣比原暗面（外緣 2.275）更凸，暗面成為內縮。
      assert.ok(Math.max(...near.flatMap(p=>p.pts.map(q=>polar(q,s).rho)))>shaft+.075+.1);
    }
    const recess=list.filter(p=>p.type==='iron'&&p.at[2]<GATE);
    assert.equal(recess.length,2);
    for(const p of recess){
      const jambs=lee.filter(q=>Math.hypot(q.at[0]-p.at[0],q.at[2]-p.at[2])<.3&&q.size[0]===.16);
      assert.equal(jambs.length,4);
      for(const j of jambs)assert.ok(span(j,s)[1]-span(p,s)[1]>.1,'recess not set back');
    }
  }
});

test('T3.4 拱腹二十道接縫、拱心石側切面與兩端承座都在原內半徑 4.44、起拱高 2.85 之外',t=>{
  let nearest=Infinity;
  for(const p of prims)for(const q of p.pts){
    assert.ok(!inPassage(q),p.section+' enters the passage at '+q.toArray());
    if(Math.abs(q.z-GATE)<3)nearest=Math.min(nearest,q.y<=BASE?Math.abs(q.x)-R:Math.hypot(q.x,q.y-BASE)-R);
  }
  t.diagnostic('新增構件離原通道輪廓最近 '+(nearest*1000).toFixed(1)+' mm（不得為負）');
  const soffit=of('soffit');
  const joints=soffit.filter(p=>p.kind==='box'&&p.rot[2]!==0);
  assert.equal(joints.length,ribs-1);
  const vertex=R/Math.cos(step/2);
  joints.forEach((p,i)=>{
    const a=(i+1)*step, inner=Math.min(...p.pts.map(q=>Math.hypot(q.x,q.y-BASE)));
    assert.ok(Math.abs(Math.atan2(p.at[1]-BASE,p.at[0])-a)<1e-9);
    // 露在拱石稜線（4.4524）以內，又不低於拱石面心（4.44）。
    assert.ok(inner>=R&&inner<vertex-.005,'joint '+i+' '+inner);
    assert.ok(p.bounds.min.z<=GATE-depth/2&&p.bounds.max.z>=GATE+depth/2);
  });
  // 拱心石兩側的切面板穿過整個拱厚，比接縫寬且高出拱背。
  const cheeks=joints.filter(p=>p.size[1]>.5);
  assert.deepEqual(cheeks.map(p=>Math.sign(p.at[0])).sort(),[-1,1]);
  for(const p of cheeks)assert.ok(Math.max(...p.pts.map(q=>Math.hypot(q.x,q.y-BASE)))>R+.88);
  const cuts=soffit.filter(p=>p.kind==='face');
  assert.equal(cuts.length,5);
  for(const p of cuts){
    assert.ok(p.bounds.max.z<=GATE-depth/2+1e-9&&p.bounds.min.z>=GATE-depth/2-.21);
    assert.ok(Math.abs(p.bounds.min.x+p.bounds.max.x)<1e-9||cuts.some(q=>q!==p&&Math.abs(q.bounds.min.x+p.bounds.max.x)<1e-9));
  }
  // 沿石件相接處由地面追到兩端的拱墊。原起拱石底 2.68、頂 3.06。
  const seats=soffit.filter(p=>p.kind==='box'&&p.rot[2]===0&&Math.abs(p.at[0])>4);
  for(const s of [-1,1]){
    const side=seats.filter(p=>sideOf(p)===s);
    const pads=side.filter(p=>p.at[1]<BASE),feet=side.filter(p=>p.at[1]>BASE);
    assert.ok(pads.length&&feet.length);
    for(const p of side)assert.ok(p.bounds.min.z>=GATE-1.525&&Math.min(...p.pts.map(q=>Math.abs(q.x)))>R);
    const pier=of('fieldFace').filter(p=>p.type==='stone'&&p.kind==='box'&&Math.abs(p.at[0]-s*4.92)<.5&&p.at[1]<2.6);
    const reach=new Set(pier.filter(p=>p.bounds.min.y<=0));
    const touches=(p,q)=>p.bounds.clone().expandByScalar(1e-8).intersectsBox(q.bounds);
    for(let i=0;i<pier.length;i++)for(const p of pier)if([...reach].some(q=>touches(p,q)))reach.add(p);
    for(const pad of pads){
      assert.ok(pad.bounds.max.y>=2.68&&pad.bounds.max.y<2.7);
      assert.ok([...reach].some(q=>touches(pad,q)),'floating pad on side '+s);
    }
    feet.sort((a,b)=>a.at[1]-b.at[1]);
    assert.ok(feet[0].bounds.min.y<=3.06&&feet[0].bounds.min.y>3.04);
    for(let i=1;i<feet.length;i++)assert.ok(touches(feet[i-1],feet[i]));
    assert.ok(feet.at(-1).bounds.max.y>=3.55-1e-9&&feet.at(-1).bounds.min.z<GATE-depth/2);
    t.diagnostic((s<0?'西':'東')+'端落地，拱墊 '+pads.length+' 塊、拱腳 '+feet.length+' 塊');
  }
  const west=of('fieldFace').filter(p=>p.kind==='box'&&Math.abs(p.at[0]+4.92)<.4&&p.at[1]<2.6);
  assert.ok(west.length>=5&&bounds(west).min.y<=0&&bounds(west).max.y<=1.5+1e-9);
});

test('T3.5 花環有托座、銅鉤與繫到塔面的麻繩，門燈有鉸鏈；徽記留白，夜間無新光源，人物前方淨空',()=>{
  const city=of('cityFace');
  // 徽記在 (0,7.85)、銅盤半徑 0.7。城內面的新件與它保持 1.5 m 以上。
  for(const p of prims)for(const q of p.pts){
    if(q.z>GATE+depth/2+.03)assert.ok(Math.hypot(q.x,q.y-7.85)>1.5,'crowds the emblem '+q.toArray());
  }
  const [wx,wy,dz,wr]=northGate.wreath,[lx,ly,ld]=northGate.lamp;
  for(const s of [-1,1]){
    const ropes=city.filter(p=>p.kind==='strut'&&p.type==='paint'&&p.size[0]>.04&&Math.sign(p.a[0])===s);
    assert.equal(ropes.length,2);
    for(const {a,b} of ropes){
      // 一端在花環圈上。另一端接到金屬固定件，固定件埋進塔面或卡進射窗石框，中途不落空。
      assert.ok(Math.abs(Math.hypot(a[0]-s*wx,a[1]-wy)-wr)<.01&&Math.abs(a[2]-GATE-dz)<1e-9);
      // 固定件避開宮廊立面（|x| 7.5 以外）：內側繫繩栓在中央窗框內側，頂端橫栓在中央射窗上。
      assert.ok(Math.abs(b[0])<6.65||Math.abs(b[0]-s*TX)<.1,'fixing at x='+b[0]);
      const fixing=city.filter(p=>p.type==='iron'&&p.kind==='box'&&p.pts.some(q=>q.distanceTo(new T.Vector3(...b))<.08));
      const frames=of(s<0?'westTower':'eastTower').filter(p=>p.type==='stone'&&p.at[1]>8.5&&p.at[1]<9.3);
      assert.ok(fixing.length&&fixing.every(p=>span(p,s)[0]<0||frames.filter(q=>q.bounds.intersectsBox(p.bounds)).length===2),'loose fixing');
    }
    const console=city.filter(p=>p.type==='stone'&&p.kind==='box'&&p.rot[2]===0&&Math.sign(p.at[0])===s);
    assert.equal(console.length,2);
    const top=Math.max(...console.map(p=>p.bounds.max.y));
    assert.ok(top<=wy-wr-.05&&top>wy-wr-.1);
    for(const p of console){assert.ok(span(p,s)[0]<0&&Math.abs(p.at[0]-s*wx)<.02)}
    const hooks=city.filter(p=>p.kind==='strut'&&p.type==='iron'&&Math.abs(p.a[1]-(wy-wr-.09))<1e-9&&Math.sign(p.a[0])===s);
    assert.equal(hooks.length,4);
    assert.ok(hooks.some(p=>p.b[1]>wy-wr&&p.b[2]>GATE+dz+.05));
    // 門燈玻璃半徑 0.1325，鉸鏈在外側鐵條上，搭扣在內側，都不遮玻璃正面。
    const fittings=city.filter(p=>p.kind==='box'&&Math.hypot(p.at[0]-s*lx,p.at[1]-ly,p.at[2]-GATE-ld)<.25);
    const knuckles=fittings.filter(p=>s*p.at[0]>lx+.1);
    assert.equal(knuckles.length,2);
    assert.equal(fittings.filter(p=>s*p.at[0]<lx-.1).length,1);
    for(const p of fittings)assert.ok(Math.abs(p.at[1]-ly)>.15||Math.abs(s*p.at[0]-lx)>.11,'covers the glass');
    const hanger=city.filter(p=>p.kind==='strut'&&p.type==='iron'&&Math.abs(p.b[0]-s*lx)<1e-9&&p.a[1]>4);
    assert.ok(hanger.some(p=>p.a[2]<GATE+depth/2+.05)&&hanger.some(p=>Math.abs(p.b[1]-(ly+.4))<.02));
  }
  // 小雨 (2,-18)、舟 (3.45,-16.8)。新件不到他們身邊，窗楣以下也不超過花環前緣往街心伸。
  for(const p of prims)for(const q of p.pts){
    // 任務標記高 2.24 與 2.5 m。頭頂 3.2 m 以下、身邊 1.2 m 內沒有新件。
    if(q.y<3.2)for(const [x,z] of [[2,-18],[3.45,-16.8]])assert.ok(Math.hypot(q.x-x,q.z-z)>1.2,'beside an NPC');
    if(q.y<9.5)assert.ok(q.z<GATE+dz+.12);
  }
});

test('T3.6 城外面的石墩、收繩槽、拱緣與齒飾都貼著原牆厚，不進路面，斷拱側路與中央道路淨空',t=>{
  const field=of('fieldFace'),b=bounds(field),outer=GATE-wall;
  assert.ok(b.max.z<=outer+.2&&b.min.z>=GATE-1.525,'beyond the impost overhang '+b.min.z);
  t.diagnostic(`城外面最外緣 z=${b.min.z.toFixed(3)}，原起拱石外緣 z=${(GATE-1.525).toFixed(3)}，原塔身外緣 z=${(GATE-shaft).toFixed(1)}`);
  // 塔基立石貼著原塔身，簷口在九公尺以上。
  assert.ok(bounds(of('westTower','eastTower').filter(p=>p.bounds.max.y<9.8)).min.z>=GATE-shaft-.25);
  for(const s of [-1,1]){
    const pier=field.filter(p=>p.kind==='box'&&Math.abs(p.at[0]-s*4.92)<.4&&p.at[1]<2.6);
    const cheeks=pier.filter(p=>p.type==='stone'&&p.size[0]===.31),slot=pier.filter(p=>p.type==='iron'&&p.size[0]===.3);
    assert.equal(cheeks.length,2);assert.equal(slot.length,1);
    // 槽底暗面退在兩頰後 0.2 m 以上，槽寬容得下麻繩與繫繩栓。
    const gap=Math.abs(cheeks[0].at[0]-cheeks[1].at[0])-cheeks[0].size[0];
    assert.ok(gap>.2&&slot[0].bounds.min.z-cheeks[0].bounds.min.z>.2);
    const rope=field.filter(p=>p.kind==='strut'&&p.type==='paint'&&Math.sign(p.a[0])===s);
    assert.equal(rope.length,1);
    assert.ok(Math.abs(rope[0].a[0]-s*4.92)<gap/2&&rope[0].a[2]>cheeks[0].bounds.min.z&&rope[0].a[2]<slot[0].bounds.min.z);
    assert.ok(Math.min(...pier.map(p=>p.bounds.min.y))<=0);
    assert.equal(field.filter(p=>p.kind==='box'&&p.size[1]===.28&&Math.sign(p.at[0])===s).length,8);
  }
  // 城外拱緣落在原拱背 5.32 之內，由北望不加高拱頂。
  const rim=field.filter(p=>p.kind==='box'&&p.rot[2]!==0);
  assert.equal(rim.length,ribs-3);
  for(const p of rim)for(const q of p.pts){
    const r=Math.hypot(q.x,q.y-BASE);
    assert.ok(r>5&&r<5.32+.03&&q.z<GATE-depth/2+.02,'rim '+r);
  }
  // 斷拱側路觸發點 (-4.15,-18.6) 與中央道路在 |x|<4.44。新件沒有低於起拱線又落在路面上的。
  for(const p of prims)for(const q of p.pts){
    if(q.y<BASE)assert.ok(Math.abs(q.x)>=R-1e-6&&Math.hypot(q.x+4.15,q.z+18.6)>.29);
    // game.js 的 translate 讓玩家圓心離碰撞箱 0.34 m。腳邊新件凸出原城牆、原塔身碰撞箱不到這個距離。
    if(q.y<2.2){
      const s=Math.sign(q.x),reach=.34;
      assert.ok(Math.abs(q.x-s*9.28)<9.68/2+reach&&Math.abs(q.z-GATE)<wall+reach||
        Math.abs(q.x-s*TX)<4.42/2+reach&&Math.abs(q.z-GATE)<4.4/2+reach,p.section+' walkable into '+q.toArray());
    }
  }
});

test('T3.5 T3.6 西側兩幅原有亞麻旗的靜止位置與新件相隔 5 公分以上，旗不被石件吞沒',t=>{
  const linen=readFileSync(new URL('linen-rail.js',demo),'utf8');
  const cuts=[0,.73,.79,.86,.905,1];
  let nearest=Infinity;
  for(const z of [-18.46,-21.26]){
    assert.equal(linen.split(`pennon(b,-5.18,3.97,${z},.82,2.29,.59);`).length,2);
    // linen-rail.js 的 pennon：p(u,v)=[x+u*w-.32*v, y-v*h, z+.097*sin(6u+3v)+.15v]，列與列之間是平面。
    const at=(u,v)=>new T.Vector3(-5.18+u*.82-.32*v,3.97-v*2.29,z+.097*Math.sin(6*u+3*v)+.15*v);
    const cloth=[];
    for(let j=0;j<5;j++)for(let i=0;i<=10;i++)for(let k=0;k<=12;k++){
      cloth.push(at(i/10,cuts[j]).lerp(at(i/10,cuts[j+1]),k/12));
    }
    const reach=new T.Box3().setFromPoints(cloth).expandByScalar(.6);
    for(const p of prims)if(p.bounds.intersectsBox(reach))for(const q of p.pts)for(const c of cloth){
      nearest=Math.min(nearest,q.distanceTo(c));
    }
  }
  t.diagnostic('新件取樣點離旗面最近 '+nearest.toFixed(3)+' m');
  assert.ok(nearest>=.05);
});

test('T3.4 西端新增托臂、拱墊與拱腳避開亞麻旗完整風幅',t=>{
  const stones=of('fieldFace','soffit').filter(p=>p.kind==='box'&&p.type==='stone'&&
    p.at[0]<-4.44&&p.at[0]>-5.44&&p.at[1]>1.5&&p.at[1]<3.8&&!p.rot[2]);
  assert.ok(stones.length>=3);
  const z=-21.26,wind=.59*(.58+.21+.11);
  let gap=Infinity;
  for(const {bounds:b} of stones){
    // 每個旗頂點受風位移 (0.23a,0.1|a|,a)。X-0.23Z 抵消風量，保守估出兩條分離軸。
    const v=(3.97-b.max.y)/2.29;
    const dx=b.min.x-(-4.36-(.32-.23*wind)*v);
    const across=b.min.x-.23*(b.max.z-z)-(-4.36-(.32+.23*.15)*v+.23*.097);
    // 旗上段的三角形只跨相鄰兩欄。給每個頂點最大順風量，再在起算高度內插。
    const f=(3.97-b.min.y)/(2.29-wind*.1)/.73;
    let dz=-Infinity;
    if(f<=1){
      let limit=-Infinity;
      for(let i=0;i<=10;i++)for(let j=Math.max(0,i-1);j<=Math.min(10,i+1);j++){
        const top=.097*Math.sin(.6*i),lower=.097*Math.sin(.6*j+3*.73)+.73*(.15+wind);
        limit=Math.max(limit,z+top+(lower-top)*f);
      }
      dz=b.min.z-limit;
    }
    const separation=Math.max(dx,across/Math.hypot(1,.23),dz);
    assert.ok(separation>0,'旗面風幅可能碰到 '+b.min.toArray());
    gap=Math.min(gap,separation);
  }
  t.diagnostic('旗面風幅與新增石件沿分離軸最少留 '+(gap*1000).toFixed(2)+' mm');
});
