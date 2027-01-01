// MIT · ai_assisted: true · human_reviewed: true
// T2 迎賓街鄰店與攤亭。用記錄用繪圖函式跑 market-fronts.js，不啟動瀏覽器。
// 這裡只驗可計算的幾何條件。輪廓是否好認、是否遮擋，見 results/T2 的前後圖。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../../../docs/demos/floor-041/three.module.min.js';
import {marketFront,stallDisplay,fronts,stalls,counter,frontFrame,bouquetSpots,latticePanels,lanternSpots}
  from '../../../docs/demos/floor-054/market-fronts.js';

const outside=readFileSync(new URL('../../../docs/demos/floor-054/outside.js',import.meta.url),'utf8');
const batches=new Set(['wall','wood','roof','iron','stone','paint','linen','leaf','glow']);

function recorder(){
  const items=[],lights=[];
  let section='',samples=0,solids=0,shadows=0;
  const push=(kind,t,c,bounds,tris,more={})=>{
    assert.ok(batches.has(t),'new material batch '+t);
    assert.ok(Number.isFinite(c));
    for(const p of [bounds.min,bounds.max])assert.ok(p.toArray().every(Number.isFinite));
    items.push({section,kind,t,c,bounds,tris,...more});
  };
  function block(x,y,z,w,h,d,rx=0,ry=0,rz=0){
    assert.ok([x,y,z,rx,ry,rz].every(Number.isFinite));
    assert.ok([w,h,d].every(n=>n>0),'empty box in '+section);
    const shape=new T.Box3().setFromCenterAndSize(new T.Vector3(),new T.Vector3(w,h,d));
    shape.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')));
    return shape.translate(new T.Vector3(x,y,z));
  }
  const tools={
    lights,part(name){section=name},
    rand(){samples++;return .5},
    solid(){solids++},groundShadow(){shadows++},
    box(t,c,x,y,z,w,h,d,rx=0,ry=0,rz=0){push('box',t,c,block(x,y,z,w,h,d,rx,ry,rz),12,{at:[x,y,z],size:[w,h,d],turn:[rx,ry,rz]})},
    drum(t,c,x,y,z,w,h,style='round',rx=0){
      assert.ok(['round','cap','cone'].includes(style));
      push('drum',t,c,block(x,y,z,w,h,w,rx),style==='cone'?24:40,{at:[x,y,z],size:[w,h,w],style});
    },
    strut(t,c,a,b,w,d=w){
      assert.notDeepEqual(a,b);assert.ok(w>0&&d>0);
      const bounds=new T.Box3().setFromPoints([a,b].map(p=>new T.Vector3(...p))).expandByScalar(Math.max(w,d)/2);
      push('strut',t,c,bounds,12,{a,b,w,d});
    },
    face(t,c,p,uv,wind,shade){
      assert.ok([3,4].includes(p.length));
      assert.ok(!wind,'static street geometry only');
      for(const attr of [uv,shade])if(attr){assert.equal(attr.length,p.length);assert.ok(attr.flat().every(Number.isFinite))}
      const pts=p.map(v=>new T.Vector3(...v));
      for(let j=1;j<p.length-1;j++)assert.ok(new T.Triangle(pts[0],pts[j],pts[j+1]).getArea()>1e-6,'zero area in '+section);
      push('face',t,c,new T.Box3().setFromPoints(pts),p.length-2,{p});
    }
  };
  return {tools,items,lights,get samples(){return samples},get solids(){return solids},get shadows(){return shadows}};
}
const span=items=>items.reduce((b,i)=>b.union(i.bounds),new T.Box3());
const tris=items=>items.reduce((n,i)=>n+i.tris,0);

const scene=recorder(), hits=[];
for(const f of fronts)hits.push(marketFront(scene.tools,f.side,f.z));
for(const s of stalls)hits.push(stallDisplay(scene.tools,s.side,s.z));
const of=id=>scene.items.filter(i=>i.section===id);
const cfg=id=>fronts.find(f=>f.id===id)||stalls.find(s=>s.id===id);
// Local street coordinates of a front: u along the street, d from the wall towards the street.
const local=(c,[x,y,z])=>({u:z-c.z,y,d:c.line-c.side*x});

test('T2.1 五間鄰店加三座攤亭恰好命中八處，其他座標不出幾何，不取亂數、不加光源與碰撞',t=>{
  assert.deepEqual(hits,Array(8).fill(true));
  assert.deepEqual([...new Set(scene.items.map(i=>i.section))],[...fronts,...stalls].map(c=>c.id));
  for(const c of [...fronts,...stalls])assert.ok(of(c.id).length>0,c.id);
  assert.equal(scene.samples,0,'the street seed must stay untouched');
  assert.equal(scene.lights.length,0);
  assert.equal(scene.solids,0);
  assert.equal(scene.shadows,0);

  // 花冠鋪在西側 z=4，旅店在東側 z=7。另試錯邊、未知座標與互換的函式。
  const miss=recorder();
  for(const [side,z] of [[-1,4],[1,7],[1,11.24],[-1,-.24],[1,99],[0,0],[-1,-.67],[-1,NaN]])
    assert.equal(marketFront(miss.tools,side,z),false);
  for(const [side,z] of [[-1,4],[1,7],[1,-.67],[-1,-3.03],[1,-15],[-1,11.24],[1,99]])
    assert.equal(stallDisplay(miss.tools,side,z),false);
  assert.equal(miss.items.length,0);
  assert.equal(miss.samples,0);

  // 配置要和 outside.js 目前的 house() 與攤位迴圈逐值相同，改主檔時這裡會先響。
  const east=Number(/const east=([\d.]+)/.exec(outside)[1]);
  const houses=[...outside.matchAll(/^\s*house\((-?1),(-?[\d.]+),([\w.]+),([\d.]+),(0x[0-9a-f]+),(\w+)\);/gm)]
    .map(m=>({side:+m[1],z:+m[2],line:m[3]==='east'?east:+m[3],h:+m[4],stucco:+m[5],slate:m[6]==='wine'?0x493c54:0x254c5a}));
  const key=c=>[c.side,c.z,c.line,c.h,c.stucco,c.slate].join();
  assert.equal(houses.length,5);
  assert.deepEqual(fronts.map(key).sort(),houses.map(key).sort());
  const loop=/for\(const \[side,z\] of (\[\[.*?\]\])\)\{\s*const x=side\*\(side===1\?([\d.]+):([\d.]+)\)/.exec(outside);
  assert.deepEqual(stalls.map(s=>[s.side,s.z,s.x]),
    JSON.parse(loop[1].replace(/(^|[^\d])\./g,'$10.')).map(([side,z])=>[side,z,side*(side===1?+loop[2]:+loop[3])]));

  for(const c of fronts){
    const f=frontFrame(c);
    assert.deepEqual(f.eave(0,0,0),[c.side*c.line,c.h,c.z]);
    assert.deepEqual(f.storey(1,0,.5),[c.side*(c.line-.5),4.7,c.z+1]);
    assert.ok(Math.abs(f.roof(0,0,0)[1]-(c.h+2.94))<1e-9);
    assert.ok(Math.abs(f.roof(-3.88,0,0)[1]-(c.h-.26))<1e-9,'same pitch as the slate boxes of house()');
  }
  const total=tris(scene.items);
  assert.ok(total<9000,total+' triangles');
  for(const c of [...fronts,...stalls])t.diagnostic(c.id+' '+tris(of(c.id))+' triangles '+
    [...new Set(of(c.id).map(i=>i.t))].sort().join('/'));
  t.diagnostic(total+' triangles in total, all in existing batches');
});

test('T2.2 南側兩屋的屋頂輪廓相反：西屋兩扇窄高老虎窗，東屋脊上一座寬矮的層疊瓦帽',()=>{
  const west=cfg('dormers'), east=cfg('louvre');
  const centre=u=>west.h+2.94-3.2/3.88*Math.abs(u);
  for(const s of [-1,1]){
    const one=of('dormers').filter(i=>(i.bounds.min.z+i.bounds.max.z)/2>west.z===s>0);
    const walls=one.filter(i=>i.t==='wall'), b=span(walls);
    assert.equal(walls.length,6,'front and back with their gablets, two cheeks');
    const outer=Math.max(Math.abs(b.min.z-west.z),Math.abs(b.max.z-west.z));
    const wide=b.max.z-b.min.z, tall=b.max.y-centre(outer);
    assert.ok(wide<1 && tall>1.6 && tall/wide>1.8,'narrow and tall');
    // 牆腳的每個頂點都落在主屋面瓦片的厚度中線上，上下各有 .136 的瓦遮住接縫。
    const eaves=west.h+2.94-.75;
    for(const w of walls)for(const [,y,z] of w.p)if(y<eaves-1e-9)assert.ok(Math.abs(y-centre(z-west.z))<1e-9,'the foot follows the slates');
    assert.ok(span(one).max.y<west.h+2.94+.2,'below the top of the ridge cap');
    const panes=one.filter(i=>i.t==='glow');
    assert.equal(panes.length,2);
    for(const g of panes){
      assert.ok(local(west,g.at).d>.9 && g.size[1]>g.size[2],'narrow panes face the street');
      assert.ok(g.bounds.min.y>centre(Math.abs(g.at[2]-west.z)-g.size[2]/2)+.136,'glass above the slates');
    }
    assert.equal(one.filter(i=>i.t==='roof').length,2);
  }
  const b=span(of('louvre')), wide=b.max.z-b.min.z, over=b.max.y-(east.h+2.94);
  assert.ok(wide>2 && over<1.25 && over/wide<.6,'low and wide');
  assert.ok(Math.abs((b.min.z+b.max.z)/2-east.z)<1e-6,'centred on the ridge');
  assert.equal(of('louvre').filter(i=>i.t==='roof').length,4,'two tiers of two slopes');
  const tiers=of('louvre').filter(i=>i.t==='roof').map(i=>i.at[1]).sort((a,b)=>a-b);
  assert.ok(tiers[2]-tiers[0]>.35,'the tiers are stacked, not coplanar');
  for(const i of of('louvre').filter(i=>i.t==='roof'))assert.ok(i.bounds.min.y<east.h+2.94+1 && i.bounds.min.y>east.h+2.94+.2);
  assert.ok(of('louvre').find(i=>i.size?.[1]===1.2).bounds.min.y<east.h+2.94-.6,'the vent body sinks into the roof');
  // 山牆面 d=.29 之外的屋面是底面露空的出挑。那裡的百葉任何一點都不得低於瓦片中線，否則會從屋簷底露出。
  for(const i of of('louvre')){
    assert.ok(['box','face'].includes(i.kind));
    const n=8, pts=[];
    if(i.kind==='face'){
      const [a,b,c,d=c]=i.p.map(v=>new T.Vector3(...v));
      for(let s=0;s<=n;s++)for(let k=0;k<=n;k++)pts.push(a.clone().lerp(b,s/n).lerp(d.clone().lerp(c,s/n),k/n));
    }else{
      const m=new T.Matrix4().compose(new T.Vector3(...i.at),new T.Quaternion().setFromEuler(new T.Euler(...i.turn,'YXZ')),new T.Vector3(...i.size));
      for(let a=0;a<=n;a++)for(let b=0;b<=n;b++)for(let c=0;c<=n;c++)pts.push(new T.Vector3(a/n-.5,b/n-.5,c/n-.5).applyMatrix4(m));
    }
    for(const p of pts){
      const {u,y,d}=local(east,p.toArray());
      if(d>.29+1e-6)assert.ok(y>=east.h+2.94-3.2/3.88*Math.abs(u)-1e-6,'nothing hangs below the open eaves at u='+u.toFixed(2)+' d='+d.toFixed(2));
    }
  }
  // 兩者都留在原有屋簷出挑以內，不向街心或南門多伸。
  for(const [c,id] of [[west,'dormers'],[east,'louvre']]){
    const s=span(of(id));
    assert.ok(Math.min(Math.abs(s.min.x),Math.abs(s.max.x))>c.line-1.035);
    assert.ok(s.max.z<c.z+3.88 && s.min.z>c.z-3.88 && s.max.z<18.39);
  }
});

test('T2.3 乾花束高於棚布最高點，吊點與花束一對一，窗心留空，不伸到桂花攤上方，讓開西側彩旗',t=>{
  const c=cfg('bouquets'), all=of('bouquets'), b=span(all);
  assert.ok(b.min.y>3.56+1,'canopy fastening line is at 3.56');
  const hung=all.filter(i=>i.kind==='drum'&&i.style==='cone');
  const hooks=all.filter(i=>i.kind==='box'&&i.size[0]===.14);
  const cords=all.filter(i=>i.t==='linen');
  assert.equal(hung.length,bouquetSpots.length);
  assert.equal(hooks.length,hung.length);
  assert.equal(cords.length,hung.length);
  assert.ok(new Set(hung.map(i=>i.bounds.min.y.toFixed(2))).size>=6,'staggered lower edges');
  for(const [n,h] of hung.entries()){
    assert.ok(Math.abs(hooks[n].at[2]-h.at[2])<1e-9 && cords[n].bounds.max.y>hooks[n].bounds.min.y);
    assert.ok(cords[n].bounds.min.y<h.bounds.max.y+.2);
    const u=h.at[2]-c.z;
    // 三扇窗的玻璃半寬 .61。每扇中段至少留 .8 寬。
    for(const w of [-2.22,0,2.22])assert.ok(Math.abs(u-w)-h.size[0]/2>.4,'glass stays clear at '+u);
    assert.ok(local(c,h.at).d-h.size[0]/2>1.07,'clear of the window boxes');
    // 窗台花箱的花最高約 4.45。
    assert.ok(h.bounds.min.y-.1>4.45);
  }
  const braces=all.filter(i=>i.kind==='strut'&&i.a[1]!==i.b[1]&&i.t==='wood');
  assert.equal(braces.length,3);
  for(const s of braces)assert.ok(Math.abs(s.a[2]-s.b[2])<1e-9 && Math.abs(s.a[0]-s.b[0])>.6);
  // 桂花攤檯面由 z=-2.105 起，花環在 z=.26。朔姨的花環招牌在 z=5.17。
  assert.ok(b.max.z<-.67-counter.reach);
  assert.ok(b.min.z>c.z-3.61);
  // outside.js 西側彩旗（s=-1，z 由 -3.74 起）從二樓斜向街心，在橫桿下方穿過。繩不動，旗尖帶風 .22，
  // windAt 最大 .9，位移為 (a*.23, |a|*.1, a)。每束連吊繩與碎邊，在整個擺幅內都要離繩與旗片至少 .1。
  assert.match(outside,/for\(const z of \[8\.61,-3\.74,-10\.76\]\)/);
  assert.match(outside,/return \[s\*\(7\.29-3\.42\*f\),5\.86-f\*1\.28-\.86\*Math\.sin\(Math\.PI\*f\),z-f\*4\.18\];/);
  assert.match(outside,/c\[1\]-=\.37\+i%3\*\.057;/);
  assert.match(outside,/face\('linen',[^;]*\[a,b,c\],null,\[0,0,\.22\]\);/);
  assert.match(outside,/pos\.array\[i\]=x\+a\*\.23;\s*pos\.array\[i\+1\]=y\+Math\.abs\(a\)\*\.1;\s*pos\.array\[i\+2\]=z\+a;/);
  const knot=i=>{const f=i/14;return [-(7.29-3.42*f),5.86-f*1.28-.86*Math.sin(Math.PI*f),-3.74-f*4.18]};
  const sway=.22*.9;
  let tightest=9;
  for(const h of hung){
    const y0=h.bounds.min.y, r=h.size[0]/2, profile=[];
    for(let y=y0-.1;y<=4.7+1.2;y+=.01)profile.push([y,y<y0+.02?r:Math.max(.05,r*(1-(y-y0)/h.size[1]))]);
    let near=9;
    for(let i=0;i<14;i++)for(const a of [-sway,-sway/2,0,sway/2,sway]){
      const m=knot(i+.5), tri=[knot(i),knot(i+1),[m[0]+a*.23,m[1]-.37-i%3*.057+Math.abs(a)*.1,m[2]+a]];
      for(let p=0;p<=20;p++)for(let q=0;q<=20-p;q++){
        const [x,y,z]=[0,1,2].map(k=>(tri[0][k]*(20-p-q)+tri[1][k]*p+tri[2][k]*q)/20);
        const out=Math.hypot(x-h.at[0],z-h.at[2]);
        if(out<1)for(const [py,pr] of profile)near=Math.min(near,Math.hypot(Math.max(0,out-pr),y-py));
      }
    }
    assert.ok(near>.1,'the bunting passes '+near.toFixed(3)+' from the bouquet at u='+(h.at[2]-c.z).toFixed(2));
    tightest=Math.min(tightest,near);
  }
  t.diagnostic('bunting keeps '+tightest.toFixed(3)+' from the nearest bouquet at full sway');
});

test('T2.4 日晷有十三道長短刻度與晷針，木格窗板只有直橫木條且上緣錯落，兩處都沒有金色、菱形、花環或床牌',()=>{
  const dial=of('sundial'), c=cfg('sundial');
  const ticks=dial.filter(i=>i.kind==='strut'&&i.t==='iron'&&i.w===.03);
  assert.equal(ticks.length,13);
  assert.equal(ticks.filter(i=>i.d===.05).length,5,'every third tick is long');
  const centre=frontFrame(c).eave(0,1.75,.585);
  const len=i=>Math.hypot(i.a[1]-i.b[1],i.a[2]-i.b[2]);
  for(const i of ticks){
    assert.ok(Math.abs(Math.hypot(i.b[1]-centre[1],i.b[2]-centre[2])-.93)<1e-9,'graduations end on one arc');
    assert.ok(i.a[1]<=centre[1]+1e-9,'lower half only');
    assert.ok(Math.abs(len(i)-(i.d===.05?.55:.21))<1e-9);
  }
  const gnomon=dial.find(i=>i.kind==='strut'&&i.w===.04);
  assert.ok(Math.abs(gnomon.a[0]-gnomon.b[0])>.4,'the gnomon leaves the wall');
  assert.ok(dial.filter(i=>i.kind==='face').every(i=>i.p.length===3),'no quads on the dial');
  const db=span(dial);
  // 山牆在 y=h 寬 ±3.6，到頂 h+2.94。盤面留在三角形內。
  for(const y of [db.min.y,db.max.y])assert.ok(Math.max(Math.abs(db.min.z-c.z),Math.abs(db.max.z-c.z))<3.6*(c.h+2.94-y)/2.94);
  assert.ok(db.min.y>c.h+.5);

  const grid=of('lattice'), e=cfg('lattice');
  assert.ok(grid.every(i=>i.kind==='box'&&i.turn.every(a=>a===0)),'upright and level slats only');
  const backs=grid.filter(i=>i.c===0x33282b);
  assert.equal(backs.length,latticePanels.length);
  assert.equal(new Set(backs.map(i=>i.bounds.max.y.toFixed(2))).size,4,'four different heads');
  // 原窗板在 u=±.886 於各窗兩側，寬 .29，高 3.93 到 5.47，最前緣 d=.745。
  for(const w of [-2.22,0,2.22])for(const k of [-1,1]){
    const u=w+k*.886;
    const cover=backs.find(i=>i.bounds.min.z<=e.z+u-.145&&i.bounds.max.z>=e.z+u+.145);
    assert.ok(cover&&cover.bounds.min.y<=3.93&&cover.bounds.max.y>=5.47,'old shutter at '+u+' is covered');
    assert.ok(e.line-cover.bounds.min.x>.745);
  }
  for(const [uc,w,y0,y1] of latticePanels){
    const bars=grid.filter(i=>Math.abs(i.at[2]-e.z-uc)<w/2&&i.size[0]<=.04&&i.c!==0x33282b);
    assert.ok(bars.filter(i=>i.size[1]>1).length>=2&&bars.filter(i=>i.size[2]>.3).length>=7,'a readable grid');
    assert.ok(y0>3.8825&&y1<e.h-.14,'between the sill and the eave beam');
  }
  const gold=[0xefbb66,0xffca55,0xffd689,0xdca258,0xffc553,0xe4a653,0xc59152];
  for(const i of [...dial,...grid]){
    assert.ok(!gold.includes(i.c),'no gilt on the two marks');
    assert.notEqual(i.t,'glow');
  }
});

test('T2.5 兩座低攤的花束與提籃都落在檯面內，避開五個花盆與花環',()=>{
  for(const id of ['sheaves','baskets']){
    const c=cfg(id), b=span(of(id));
    assert.ok(b.min.x>=c.x-counter.half-1e-9&&b.max.x<=c.x+counter.half+1e-9,id+' x '+b.min.x+' '+b.max.x);
    assert.ok(b.min.z>=c.z-counter.reach-1e-9&&b.max.z<=c.z+counter.reach+1e-9,id+' z '+b.min.z+' '+b.max.z);
    assert.ok(b.min.y>=counter.top-1e-9&&b.max.y<2.1,'stands on the counter, far below the beam');
    // 花盆在攤心線上，半徑 .21。攤柱在攤心線兩端，半徑 .0675。
    // 兩端花盆以外只需讓開攤柱。
    for(const i of of(id)){
      const near=Math.min(Math.abs(i.bounds.min.x-c.x),Math.abs(i.bounds.max.x-c.x));
      const end=Math.min(Math.abs(i.bounds.min.z-c.z),Math.abs(i.bounds.max.z-c.z))>.92+.21;
      assert.ok(Math.sign(i.bounds.min.x-c.x)===Math.sign(i.bounds.max.x-c.x)&&near>(end?.0675+.05:.21),'pots and posts stay clear');
    }
    assert.ok(of(id).every(i=>i.t!=='glow'));
  }
  // 花環掛在 z+.93，半徑 .6 加葉片，最低約 1.53。此範圍內的陳列要更低。
  const w=cfg('sheaves');
  for(const i of of('sheaves'))if(i.bounds.max.z>w.z+.2)assert.ok(i.bounds.max.y<1.2);
  assert.equal(of('sheaves').filter(i=>i.style==='cone').length,4);
  assert.equal(of('baskets').filter(i=>i.kind==='strut').length,16,'four handles');
  assert.equal(of('baskets').filter(i=>i.t==='paint'&&i.style==='round').length,10,'tiers of 2,3,3,2');
});

test('T2.6 掛燈亭沿用五個燈位，吊鉤接到橫木，護框互不相疊，檯面北半與燈上方留暗',()=>{
  const c=cfg('lanterns'), all=of('lanterns'), b=span(all);
  // outside.js 的迴圈：v=z+j*.46，y=2.12+(j%2)*.32，jewel 半徑 .32，高 ±.41。
  assert.match(outside,/const y=2\.12\+\(j%2\)\*\.32;/);
  assert.deepEqual(lanternSpots.map(([v,y])=>[+v.toFixed(2),+y.toFixed(2)]),[[-.92,2.12],[-.46,1.8],[0,2.12],[.46,2.44],[.92,2.12]]);
  const cages=lanternSpots.map(([v,y])=>{
    const bars=all.filter(i=>i.kind==='strut'&&i.w<=.02&&Math.abs((i.bounds.min.z+i.bounds.max.z)/2-c.z-v)<.2);
    assert.equal(bars.length,16);
    const ribs=bars.filter(i=>Math.abs(i.a[1]-y)<1e-9);
    assert.equal(ribs.length,8);
    assert.ok(bars.every(i=>i.w<=.009),'護框超過 9 mm');
    const cage=span(ribs);
    assert.ok(cage.min.y<y-.41&&cage.max.y>y+.41,'taller than the jewel');
    assert.ok(cage.max.x-cage.min.x>.42&&cage.max.z-cage.min.z>.37,'wider than the jewel');
    const hook=all.filter(i=>i.kind==='strut'&&i.w===.022&&Math.abs((i.bounds.min.z+i.bounds.max.z)/2-c.z-v)<.06);
    assert.equal(hook.length,3);
    // 吊鉤到護框頂之間是 outside.js 原有的吊桿（x 攤心、同一個 v，由 3.21 垂到燈心）。
    assert.ok(span(hook).max.y>counter.beam-.04,'hook starts at the beam');
    assert.ok(hook.some(i=>Math.abs(i.b[0]-c.x)<1e-9&&Math.abs(i.b[2]-c.z-v)<1e-9),'hook bowl sits on the old rod');
    const apex=bars.filter(i=>Math.abs(i.b[1]-y-.57)<1e-9);
    assert.equal(apex.length,4);
    for(const i of apex)assert.ok(Math.abs(i.b[0]-c.x)<1e-9&&Math.abs(i.b[2]-c.z-v)<1e-9&&i.b[1]<span(hook).min.y+.05,'frame closes on the old rod below the hook');
    return cage;
  });
  for(let i=1;i<cages.length;i++)assert.ok(cages[i].min.z-cages[i-1].max.z>.03,'frames keep a gap');
  assert.ok(all.every(i=>i.t!=='glow'),'no new glowing surface');
  assert.ok(b.min.x>=c.x-counter.half&&b.max.x<=c.x+counter.half&&b.min.z>=c.z-counter.reach&&b.max.z<=c.z+counter.reach);
  assert.ok(b.max.y<=counter.beam+.03);
  const shades=all.filter(i=>i.t==='linen');
  assert.equal(shades.length,8);
  for(const i of shades)assert.ok(i.bounds.min.y>=counter.top-1e-9&&i.bounds.max.y<counter.top+.2&&i.bounds.min.z>c.z+.35);
  // 檯面北半、以及護框頂到橫木之間，除了吊鉤與鉤座外沒有新物件。
  assert.ok(all.every(i=>i.bounds.min.y>1.3||i.bounds.min.z>c.z+.35));
  const lowestApex=Math.min(...lanternSpots.map(([,y])=>y))+.6;
  assert.ok(all.filter(i=>i.kind==='drum'&&i.t==='linen').every(i=>i.bounds.max.y<lowestApex-1));
});

test('T2.6 正面和側斜機位的每盞燈中心都不被鄰燈護框擋住',t=>{
  const c=cfg('lanterns'),lens=[[-3.9,1.9,-15],[-3.3,1.8,-12.4]];
  const bars=of('lanterns').filter(i=>i.kind==='strut'&&i.w<=.02);
  let closest=Infinity;
  for(const eye of lens)for(const [v,y] of lanternSpots){
    const from=new T.Vector3(...eye),centre=new T.Vector3(c.x,y,c.z+v);
    const ray=new T.Ray(from,centre.clone().sub(from).normalize());
    for(const b of bars){
      if(Math.abs((b.a[2]+b.b[2])/2-c.z-v)<.2)continue;
      const hit=new T.Vector3();
      const d=Math.sqrt(ray.distanceSqToSegment(new T.Vector3(...b.a),new T.Vector3(...b.b),hit));
      if(hit.distanceTo(from)<centre.distanceTo(from))closest=Math.min(closest,d-b.w*Math.SQRT1_2);
    }
  }
  t.diagnostic('鄰框至燈心視線最近 '+(1000*closest).toFixed(1)+' mm');
  assert.ok(Number.isFinite(closest)&&closest>.06);
});
