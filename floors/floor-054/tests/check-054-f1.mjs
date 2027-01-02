// MIT · ai_assisted: true · human_reviewed: true
// F1 雲崖花徑的岔路與地形線索。用記錄用 face 跑 cliff-signs.js 與 garden-verge.js，不啟動瀏覽器。
// 這裡只驗可計算的座標條件。線索是否讀得出來、有無穿模，見 results/F1 的前後圖。
import {register} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const demo=new URL('../../../docs/demos/floor-054/',import.meta.url);
const three=new URL('../floor-041/three.module.min.js',demo);
register('data:text/javascript,'+encodeURIComponent(`
  export function resolve(id,ctx,next){
    return id==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(id,ctx);
  }
`));
const noop=()=>{};
const canvas={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  createRadialGradient:()=>({addColorStop:noop}),putImageData:noop,fillRect:noop};
globalThis.document={createElement:()=>({getContext:()=>canvas})};
globalThis.location={search:''};
const load=file=>import(new URL(file,demo));
const read=file=>readFileSync(new URL(file,demo),'utf8');
const {cliffSigns,slopeFace,WARN,column,fork,clearing,vergeRoot}=await load('cliff-signs.js');
const {gardenVerge,archBeetle,bloomRadius,verge}=await load('garden-verge.js');
const {petalRun,petalHeight,curbs,flowerSlope}=await load('petal-run.js');
const {hamper,net}=await load('linen-rail.js');
const source=read('cliff-signs.js'), outside=read('outside.js');

const mid=-7.3;
function recorder(){
  const faces=[];
  let section='',touched=0;
  const other=()=>{touched++;return .5};
  const tools={
    part(name){section=name},
    rand:other,solid:other,groundShadow:other,box:other,drum:other,strut:other,jewel:other,flowers:other,
    face(type,color,points,uv=null,wind=null,shade=null){
      assert.ok([3,4].includes(points.length),'triangles and quads only');
      assert.ok(Number.isInteger(color)&&color>=0&&color<=0xffffff);
      assert.equal(wind,null,'static faces only');
      for(const p of points)assert.ok(p.length===3&&p.every(Number.isFinite),'finite vertex in '+section);
      for(const attr of [uv,shade])if(attr){assert.equal(attr.length,points.length);assert.ok(attr.flat().every(Number.isFinite))}
      faces.push({section,type,color,points:points.map(p=>[...p]),shade});
    }
  };
  return {tools,faces,get touched(){return touched}};
}
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const area=(a,b,c)=>{
  const [u,v]=[sub(b,a),sub(c,a)];
  return Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])/2;
};
// outside.js 的 face 把四邊形切成 0-1-2 與 2-3-0。
const triangles=f=>f.points.length===3?[f.points]:[[f.points[0],f.points[1],f.points[2]],[f.points[2],f.points[3],f.points[0]]];
const count=faces=>faces.reduce((n,f)=>n+f.points.length-2,0);
const box=faces=>{
  const b={x0:Infinity,x1:-Infinity,y0:Infinity,y1:-Infinity,z0:Infinity,z1:-Infinity};
  for(const f of faces)for(const [x,y,z] of f.points){
    b.x0=Math.min(b.x0,x);b.x1=Math.max(b.x1,x);b.y0=Math.min(b.y0,y);b.y1=Math.max(b.y1,y);b.z0=Math.min(b.z0,z);b.z1=Math.max(b.z1,z);
  }
  return b;
};
const centre=f=>f.points.reduce((s,p)=>s.map((v,i)=>v+p[i]/f.points.length),[0,0,0]);
const inside=(x,z,s,pad=0)=>Math.abs(x-s.x)<s.w/2+pad&&Math.abs(z-s.z)<s.d/2+pad;

const scene=recorder();
cliffSigns(scene.tools);
const of=name=>scene.faces.filter(f=>f.section===name);

// 花徑裡會擋路的既有足跡。殘柱、雙石、門柱、石凳與護網取自各模組，其餘距離很遠。
const slopeStones=[];
flowerSlope({face:noop,box:noop,drum:noop,solid:(x,z,w,d,h)=>slopeStones.push({x,z,w,d,h})});
const solids=[
  {id:'column',x:column.x,z:column.z,w:1.1,d:1.1},
  ...slopeStones.map((s,i)=>({id:'curb'+i,...s})),
  ...[-1,1].map(s=>({id:'gatepost'+s,x:s*4.13,z:-48,w:.51,d:.68})),
  {id:'bench',x:hamper.x,z:hamper.z,w:1.01,d:2.37},
  ...[-1,1].map(s=>({id:'railpost'+s,x:hamper.x+s*.72,z:hamper.z-.64,w:.16,d:.16})),
  {id:'net',x:net.x,z:net.z,w:.14,d:2.15}
];
// 實際畫出的地面高：flowerSlope 送出的坡面三角形。坡面以外是平地，同 petalHeight 取 0（草皮在 -.021）。
const slopeMesh=[];
flowerSlope({face(type,c,points){if(type==='moss')slopeMesh.push(...triangles({points}))},box:noop,drum:noop,solid:noop});
function drawn(x,z){
  for(const [a,b,c] of slopeMesh){
    const d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);
    const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d, v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d;
    if(u>=-1e-9&&v>=-1e-9&&u+v<=1+1e-9)return u*a[1]+v*b[1]+(1-u-v)*c[1];
  }
  return petalHeight(x,z);
}

test('F1.6 固定種子：重建兩次逐值相同，不取街景亂數，不加碰撞與陰影，只用既有批次',t=>{
  const again=recorder();
  cliffSigns(again.tools);
  assert.deepEqual(again.faces,scene.faces);
  assert.equal(scene.touched,0,'rand, solid, groundShadow, box, drum and strut stay untouched');
  assert.deepEqual([...new Set(scene.faces.map(f=>f.section))],['column','fork','slope','arch']);
  for(const type of new Set(scene.faces.map(f=>f.type)))assert.ok(['paint','stone','leaf'].includes(type),'batch '+type);
  // 只收 face 與 part。原始碼不出現亂數、時間、光源、發光批次或碰撞呼叫。
  assert.match(source,/export function cliffSigns\(\{face,part\}\)/);
  for(const word of ['Math.random','Date','performance','rand(','solid(','groundShadow','Light',"'glow'","'ao'",'fetch','import('])
    assert.ok(!source.includes(word),'cliff-signs.js must not use '+word);
  assert.deepEqual([...source.matchAll(/^import .*$/gm)].map(m=>m[0]),["import {curbs,petalHeight} from './petal-run.js';"]);
  assert.match(outside,/flowerSlope\(\{face,box,drum,solid\}\);/,'the wiring anchor is still in outside.js');
  const total=count(scene.faces);
  assert.ok(total<1200,total+' triangles');
  for(const name of ['column','fork','slope','arch'])t.diagnostic(name+' '+of(name).length+' faces '+count(of(name))+' triangles '+
    [...new Set(of(name).map(f=>f.type))].sort().join('/'));
  t.diagnostic(total+' triangles in total, no new draw call');
});

test('F1.6 座標取樣：沒有退化三角面、沒有越界，貼地裝飾不混進預警高度，不壓到既有碰撞足跡',()=>{
  for(const f of scene.faces){
    for(const tri of triangles(f))assert.ok(area(...tri)>2e-5,'degenerate triangle in '+f.section);
    if(f.points.length===4){
      // 四邊形兩半的法線同向，不會摺成蝴蝶結。
      const n=tri=>{const [u,v]=[sub(tri[1],tri[0]),sub(tri[2],tri[0])];return [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]};
      const [a,b]=triangles(f).map(n);
      assert.ok(a[0]*b[0]+a[1]*b[1]+a[2]*b[2]>0,'folded quad in '+f.section);
    }
    for(const [x,y,z] of f.points){
      // 室外可走範圍 |x| ≤ 11.7、z 由 -62.9 到 14。北門牆在 -21.8 以南。
      assert.ok(Math.abs(x)<11.7&&z< -21.8&&z> -62.9,'out of the garden at '+x+','+z);
      const rel=y-petalHeight(x,z);
      // 斷枝與殘石的根部埋進草皮最多 6 cm，其餘都在地面以上。
      assert.ok(rel>(f.section==='arch'||f.type==='stone'&&x< -3.5?-.06:0)&&rel<1.3,'height '+rel+' in '+f.section);
      const onColumn=inside(x,z,{x:column.x,z:column.z,w:2*column.half,d:2*column.half});
      // 第一隻直撲的紅框蓋得到整段南路。只有殘柱本身的足跡內可以高過預警。
      if(Math.abs(x)<3.5&&z> -37&&!onColumn)assert.ok(rel<WARN,'rush lane '+rel);
      // 第二、三隻展殼的紅圈。
      for(const b of [{x:2.6,z:-39},archBeetle])if(Math.hypot(x-b.x,z-b.z)<bloomRadius+.3)assert.ok(rel<WARN,'bloom ring '+rel);
      // 西坡的引球線畫在坡面上 .066。
      if(Math.abs(x-mid)<1.75&&z< -35.4&&z> -45)assert.ok(rel<.066,'aim line '+rel);
      // 花冠門的金圈、青箭頭與劍路。這一塊完全留白。
      assert.ok(!(Math.abs(x)<clearing.walk&&z<clearing.south&&z>clearing.z-.3),'sword lane at '+x+','+z);
      for(const s of solids)if(s.id!=='column')assert.ok(!inside(x,z,s),f.section+' overlaps '+s.id);
    }
    // 平貼地面的面片（厚度不到 3 cm）一律在預警之下，不會和 .107 的紅框搶同一層。
    const rel=f.points.map(([x,y,z])=>y-petalHeight(x,z));
    // 門柱外側的枯花冠在所有預警足跡之外（上面已逐點驗過），不在此列。
    if(f.section!=='arch'&&Math.max(...rel)-Math.min(...rel)<.03&&Math.min(...rel)<.09)assert.ok(Math.max(...rel)<WARN,'flat face at warning height');
    // 高過預警的只有殘柱擦痕、門柱外側的枯花冠與斷枝，以及西徑旁離南路 3.5 m 以外的兩片殘石。
    if(Math.max(...rel)>=WARN)assert.ok(['column','arch'].includes(f.section)||f.points.every(p=>p[0]< -3.5));
  }
  // 殘柱擦痕以外的面片都不過膝（靠門柱的枯花冠最高 .72 m），不會看起來像擋路的矮牆。
  for(const f of scene.faces){
    const [x,y,z]=centre(f);
    if(f.section==='column'&&y>.5)continue;
    assert.ok(y-petalHeight(x,z)<.72,'knee-high at most');
  }
});

test('F1.1 殘柱兩側的擦痕都由北寬到南細並下垂，碎石只在南面且近大遠小，北面飾件與碰撞不動',t=>{
  assert.match(outside,/const x=-1\.2,z=-24\.4;\s*solid\(x,z,1\.1,1\.1,1\.75\);/);
  assert.match(outside,/box\('iron',gilt,x-k\*\.084,\.961,z-\.483,\.22,\.12,\.11,0,0,k\*\.52\)/,'north fitting is still there');
  assert.match(read('charge.js'),/const x=-1\.2-from\.x,z=-24\.4-from\.z;/);
  assert.deepEqual([column.x,column.z,column.half],[-1.2,-24.4,.55]);
  const all=of('column'), marks=all.filter(f=>box([f]).y0>.5), rubble=all.filter(f=>box([f]).y1<.1);
  assert.ok(all.every(f=>f.type==='paint'));
  assert.equal(marks.length+rubble.length,all.length);
  // 擦痕：包在肋條外面（肋心在半徑 .425、肋半徑 .0585），離肋面不到 3 cm，不超出銅箍（.5155），上下不碰兩道銅箍。
  const ribs=Array.from({length:10},(_,j)=>[column.x+.425*Math.cos(j*Math.PI/5),column.z+.425*Math.sin(j*Math.PI/5)]);
  assert.match(outside,/const u=x\+\.425\*Math\.cos\(a\),v=z\+\.425\*Math\.sin\(a\),h=\.96\+\.3\*rand\(\);\s*drum\('stone',j%3\?cream:stone,u,\.59\+h\/2,v,\.117,h\);/);
  for(const f of marks)for(const [x,y,z] of f.points){
    const r=Math.hypot(x-column.x,z-column.z), gap=Math.min(...ribs.map(([u,v])=>Math.hypot(x-u,z-v)))-.0585;
    assert.ok(r<.5155,'radius '+r);
    assert.ok(gap>.002&&gap<.03,'neither inside the rib nor floating: '+gap);
    assert.ok(y>.58+.047&&y<1.29-.047,'between the bronze bands, y '+y);
    // 北面飾件佔 |dx| < .25。擦痕從 45 度以外開始。
    assert.ok(!(z<column.z&&Math.abs(x-column.x)<.3),'north fitting stays clear');
  }
  // 每一截：兩片深色磨痕包住肋條，各帶一片淺色崩口。
  const dark=marks.filter(f=>f.color===0x7d6a58), dashes=[];
  assert.equal(dark.length*2,marks.length,'every scrape has a chipped lip');
  for(let i=0;i<dark.length;i+=2)dashes.push({points:[...dark[i].points,...dark[i+1].points]});
  for(const side of [-1,1]){
    const flank=dashes.filter(f=>Math.sign(centre(f)[0]-column.x)===side);
    assert.equal(flank.length,10);
    // 依輸出順序分成三道。每一道由北往南：變細、變低。
    const gouges=[];
    for(const f of flank){
      const c=centre(f), b=box([f]);
      if(!gouges.length||c[2]<gouges.at(-1).at(-1).z)gouges.push([]);
      gouges.at(-1).push({z:c[2],y:c[1],tall:b.y1-b.y0});
    }
    assert.deepEqual(gouges.map(g=>g.length),[4,4,2]);
    for(const g of gouges)for(let i=1;i<g.length;i++){
      assert.ok(g[i].z>g[i-1].z&&g[i].tall<g[i-1].tall*.9&&g[i].y<g[i-1].y,'north to south taper');
    }
    // 兩道長的繞到南面，北門出來第一眼就看得到尾段。
    for(const g of gouges.slice(0,2))assert.ok(g.at(-1).z>column.z+.4&&g.at(-2).z>column.z+.2,'tails on the south face');
    assert.ok(gouges.every(g=>g[0].z<column.z-.2),'every gouge starts on the north half');
  }
  // 兩側鏡射。
  const key=f=>centre(f).map((v,i)=>(i?v:Math.abs(v-column.x)).toFixed(6)).join();
  assert.deepEqual(marks.filter(f=>centre(f)[0]<column.x).map(key).sort(),marks.filter(f=>centre(f)[0]>column.x).map(key).sort());

  // 碎石：全部在柱座南緣以南、石板路面內、北門牆以北，高度低於預警。
  const b=box(rubble);
  assert.ok(b.z0>column.z+column.half&&b.z1< -22.2,'south of the plinth only, z '+b.z0+' '+b.z1);
  assert.ok(b.x0> -fork.road&&b.x1<fork.road&&b.y1<WARN&&b.y0>0);
  const chips=[];
  for(let i=0;i<60;i+=3)chips.push(rubble.slice(i,i+3));
  assert.equal(rubble.length,60+12);
  const size=c=>{const s=box(c);return (s.x1-s.x0)*(s.z1-s.z0)};
  const far=c=>box(c).z0-column.z;
  const near=chips.filter(c=>far(c)<.9), away=chips.filter(c=>far(c)>=.9);
  assert.ok(near.length>=6&&away.length>=6);
  const mean=list=>list.reduce((s,c)=>s+size(c),0)/list.length;
  assert.ok(mean(near)>mean(away)*1.8,'large near the column, small away from it');
  // 散布向南張開：遠處比近處寬。
  const spread=list=>Math.max(...list.map(c=>Math.abs(centre(c[0])[0]-column.x)));
  assert.ok(spread(away)>spread(near));
  t.diagnostic('scrapes '+marks.length+' faces, rubble '+rubble.length+' faces, highest chip '+b.y1.toFixed(3)+' m');
});

test('F1.2 鞋印由密到疏；主徑是三塊朝北缺角的寬石面，西徑是五塊朝西缺角的窄石，寬度相差四倍以上',t=>{
  const all=of('fork'), prints=all.filter(f=>f.type==='paint'), stones=all.filter(f=>f.type==='stone');
  // 每個鞋印三片：前掌、腳尖、鞋跟。
  assert.equal(prints.length%3,0);
  const feet=[];
  for(let i=0;i<prints.length;i+=3){
    const b=box(prints.slice(i,i+3)), c=centre(prints[i]);
    const toe=box([prints[i+1]]), ball=box([prints[i]]);
    assert.ok(Math.hypot(toe.x1-toe.x0,toe.z1-toe.z0)<Math.hypot(ball.x1-ball.x0,ball.z1-ball.z0),'the toe narrows');
    assert.ok(Math.hypot(b.x1-b.x0,b.z1-b.z0)<.42,'one shoe');
    feet.push({x:c[0],z:c[2],y:b.y1});
  }
  // 路面上的鞋印高 .022，窄石上的高 .014。都在石板或石面上，不浮在草上。
  const road=feet.filter(f=>f.y>.02), stepped=feet.filter(f=>f.y<.02);
  for(const f of road)assert.ok(Math.abs(f.x)<fork.road-.1,'on the paving, x '+f.x);
  assert.equal(stepped.length,3);
  const first=road.filter(f=>f.z> -29.5).length, last=road.filter(f=>f.z<= -33.5).length;
  assert.ok(road.every(f=>f.z< column.z-column.half-.3&&f.z> -37.7),'starts behind the column');
  assert.ok(first>=7&&last<=first/2&&last>=1,'dense '+first+' then sparse '+last);
  assert.ok(road.some(f=>f.x< -1.2&&f.z< -33),'a few turn west at the fork');

  const main=fork.main.map(zc=>stones.filter(f=>f.points.length===4&&Math.abs(centre(f)[2]-zc)<.8&&Math.abs(centre(f)[0])<1.6));
  const widths=main.map(s=>{const b=box(s);return b.x1-b.x0});
  main.forEach((s,k)=>{
    const b=box(s);
    assert.equal(s.length,5);
    assert.ok(Math.abs(b.x0+b.x1)<1e-9&&b.x1<fork.road,'centred on the road');
    assert.ok(b.y1===.012&&b.y0===.012);
    // 南緣一直線，北緣高低錯落。
    const south=s.flatMap(f=>f.points).filter(p=>Math.abs(p[2]-b.z1)<1e-9).length;
    const north=new Set(s.flatMap(f=>f.points).filter(p=>p[2]<fork.main[k]).map(p=>p[2].toFixed(3)));
    assert.equal(south,10);
    assert.ok(north.size>=5,'ragged north edge');
    const shards=stones.filter(f=>f.points.length===3&&Math.abs(centre(f)[0])<1.6&&centre(f)[2]<b.z0+.1&&centre(f)[2]>b.z0-.8);
    assert.equal(shards.length,2);
    for(const f of shards)assert.ok(box([f]).z1<b.z0+.26,'shards break off to the north');
  });
  assert.ok(widths[0]>widths[1]&&widths[1]>widths[2]&&widths[2]>2);
  assert.ok(fork.main[0]-fork.main[1]<fork.main[1]-fork.main[2],'slabs thin out towards the arch');
  assert.ok(fork.main[0]< -34.5,'north of the White-tail turning at z -33.5');

  const [[ax,az],[bx,bz]]=fork.west, span=Math.hypot(bx-ax,bz-az), u=[(bx-ax)/span,(bz-az)/span];
  const aside=stones.filter(f=>centre(f)[0]< -fork.road), stubs=aside.filter(f=>box([f]).y1>.1), west=aside.filter(f=>box([f]).y1<.1);
  assert.equal(west.length+stubs.length+main.flat().length+6,stones.length);
  const along=p=>(p[0]-ax)*u[0]+(p[2]-az)*u[1], across=p=>-(p[0]-ax)*u[1]+(p[2]-az)*u[0];
  const narrow=[];
  fork.steps.forEach((s,i)=>{
    const body=west.filter(f=>f.points.length===4&&Math.abs(along(centre(f))-s)<.35);
    const shard=west.filter(f=>f.points.length===3&&along(centre(f))>s&&along(centre(f))<s+.75);
    assert.equal(body.length,3);assert.equal(shard.length,1);
    const pts=body.flatMap(f=>f.points);
    narrow.push(Math.max(...pts.map(across))-Math.min(...pts.map(across)));
    // 東端一直線，西端參差，碎角再往西。
    assert.equal(new Set(pts.map(p=>along(p).toFixed(6))).size>=4,true);
    assert.ok(Math.min(...shard[0].points.map(along))>Math.max(...pts.map(along))-.2);
    assert.ok(along(centre(shard[0]))>Math.max(...pts.map(along)),'shard lies further west');
    if(i)assert.ok(s-fork.steps[i-1]>(i>1?fork.steps[i-1]-fork.steps[i-2]:0),'gaps grow');
  });
  const wb=box(west);
  // 整條窄徑在路緣石外、坡腳之前，全程平地，離石凳至少一個人寬。
  assert.ok(wb.x1< -2.305&&wb.z0> -35.5&&wb.x0> mid-2.6+1.2,'x '+wb.x0+' '+wb.x1+' z '+wb.z0);
  for(const f of west)for(const [x,,z] of f.points){
    assert.equal(petalHeight(x,z),0);
    for(const s of solids)assert.ok(!inside(x,z,s,.34),'narrow path keeps a body width from '+s.id);
  }
  assert.ok(Math.min(...widths)/Math.max(...narrow)>4,'wide '+widths.map(w=>w.toFixed(2))+' narrow '+narrow.map(w=>w.toFixed(2)));
  assert.ok(Math.abs(u[0])>.9&&u[0]<0&&u[1]<0,'heads west and a little north, towards the slope');
  // 兩片殘石立在第三、四塊窄石的北側，高不過 .3 m，朝西斜倒，離直撲的南路 3.5 m 以外。
  assert.equal(stubs.length,8);
  for(const group of [stubs.slice(0,4),stubs.slice(4)]){
    const b=box(group), pts=group.flatMap(f=>f.points), top=pts.filter(p=>p[1]>.1), foot=pts.filter(p=>p[1]<0);
    assert.ok(b.y1>.2&&b.y1<=.3&&b.x1< -3.5&&b.z0> -35.5,'stub '+b.y1+' at '+b.x1+','+b.z0);
    assert.ok(Math.max(...pts.map(across))<-.4&&Math.min(...pts.map(across))>-.6,'beside the path, not on it');
    const mean=list=>list.reduce((s,p)=>s+along(p),0)/list.length;
    assert.ok(mean(top)>mean(foot)+.08,'leans west');
    for(const [x,,z] of pts){assert.equal(petalHeight(x,z),0);for(const s of solids)assert.ok(!inside(x,z,s,.34))}
  }
  for(const f of all)if(!stubs.includes(f))assert.ok(box([f]).y1<.03);
  t.diagnostic(feet.length+' shoe prints ('+first+' before z -29.5, '+last+' beyond the fork), slabs '+
    widths.map(w=>w.toFixed(2)).join('/')+' m wide, stepping stones '+narrow.map(w=>w.toFixed(2)).join('/')+' m');
});

test('F1.3 花屑與壓痕只在雙石靠坡頂一面，貼著算繪坡面，低於引球線，中央空道與滾球不變',()=>{
  // 重建 flowerSlope 的坡面三角形，逐點比對實際算繪高度。
  const moss=[];
  flowerSlope({face(type,c,points){if(type==='moss')moss.push(...triangles({points}))},box:noop,drum:noop,solid:noop});
  function rendered(x,z){
    for(const [a,b,c] of moss){
      const d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);
      const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d, v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d;
      if(u>=-1e-9&&v>=-1e-9&&u+v<=1+1e-9)return u*a[1]+v*b[1]+(1-u-v)*c[1];
    }
    assert.fail('off the slope at '+x+','+z);
  }
  const all=of('slope');
  assert.ok(all.every(f=>f.type==='paint'));
  for(const c of curbs){
    const mine=all.filter(f=>Math.abs(centre(f)[0]-c.x)<1), b=box(mine), face=c.z-c.d/2;
    assert.equal(mine.length,5+16,'one pressed patch of five and sixteen petals');
    // 橫向只到石面兩側各 .1，並收在坡面平直處。靠坡頂（北）一側，最遠 1.3 m。
    assert.ok(b.x0>=c.x-c.w/2-.1-1e-9&&b.x1<=c.x+c.w/2+.1+1e-9,'x '+b.x0+' '+b.x1);
    assert.ok(b.z1<face&&b.z0>face-1.3,'uphill of the stone only, z '+b.z0+' '+b.z1);
    for(const f of mine)for(const [x,y,z] of f.points){
      assert.ok(Math.abs(x-mid)<=1.7+1e-9&&Math.abs(x-mid)>=1.08-1e-9,'clear of the middle lane');
      assert.ok(Math.abs(rendered(x,z)-petalHeight(x,z))<1e-9,'the sampled height is the drawn slope');
      const lift=y-rendered(x,z);
      assert.ok(lift>.01&&lift<.05,'neither buried nor floating: '+lift);
      assert.ok(!inside(x,z,{...c}),'outside the stone');
    }
    // 壓痕比花屑暗，貼在石腳。
    const patch=mine.slice(0,5), petals=mine.slice(5);
    assert.ok(box(patch).z1>face-.06&&box(patch).z0>face-.63,'against the stone, inside the ball radius');
    assert.ok(patch.every(f=>(f.color>>16)<0x80)&&petals.every(f=>(f.color>>16)>0xe0));
  }
  assert.equal(all.length,42);
  // 中線一球仍完整滾到坡腳，左右貼石仍各撞散一次。
  for(const side of [-1,0,1]){
    const events=[], run=petalRun(Object.fromEntries(['start','break','block','release','hit','hurt'].map(k=>[k,()=>events.push(k)])),curbs);
    const p={x:mid+side*1.48,z:-37.75};
    let foot=false;
    for(let i=0;i<60*2.65;i++){
      if(!side&&i/60>=1.67)p.x=-5.8;
      run.update(p,1/60);
      foot||=run.ball.z>=-35.5;
    }
    assert.deepEqual(events,side?['start','release','break']:['start','release']);
    assert.equal(foot,!side,'only the unblocked ball reaches the foot');
  }
});

test('F1.2、F1.4 靜草、風花及冬季積雪都為西徑和兩列枯枝留空',async()=>{
  const {Group,Matrix4}=await import('three');
  const {meadow}=await load('flowers.js'),{seasons}=await load('seasons.js');
  const group=new Group();
  assert.equal(outside.match(/vergeRoot\(/g)?.length,2);
  for(const [x,z] of [[-1.2,-24.4],[1.8,-47],[-4,-39],[4,-56],[6,-44]]){
    assert.deepEqual(vergeRoot(x,z),[x,z]);
  }
  const exposed=(x,z)=>{
    assert.ok(!(Math.abs(x)>3.6&&Math.abs(x)<5.55&&z< -43.25&&z> -47.95));
    if(x< -2.1&&x> -7.25){
      const center=-33.72+Math.max(-1.38,Math.min(0,(x+2.7)*1.38/3.75));
      assert.ok(z<center-.92||z>center+2.72);
    }
  };
  for(let x=-8;x<=7;x+=.1)for(let z=-48;z<=-29;z+=.12)exposed(...vergeRoot(x,z));
  const breeze=meadow(group);
  breeze(.8,0,-27);
  const grass=group.children[0].geometry.attributes.position;
  for(let i=0;i<grass.count;i+=3){
    if(grass.getY(i)!==Math.fround(.042))continue;
    exposed((grass.getX(i)+grass.getX(i+1))/2,(grass.getZ(i)+grass.getZ(i+1))/2);
  }
  const snow=seasons(group,false),m=new Matrix4();
  snow(1,{x:0,z:-46},{season:'winter',weather:'clear'});
  const ice=group.children.find(o=>o.geometry.type==='IcosahedronGeometry');
  assert.ok(ice.visible);
  for(let i=0;i<ice.count;i++){
    ice.getMatrixAt(i,m);
    const x=m.elements[12],z=m.elements[14];
    if(z>-48.8&&z<-43.1)assert.ok(Math.abs(x)>6);
    if(x<0&&z<-32.3&&z>-36.2)assert.ok(x< -8);
  }
});

test('F1.4 枯花冠與斷枝排在門柱往南的兩條線上，行走區、劍路與門舌範圍內沒有任何面片',()=>{
  assert.match(read('machinery.js'),/const archGate=frame\(0,-48,8,false\);/);
  assert.match(read('machinery.js'),/latch\.position\.set\(s\*\.64,1\.22,\.37\);/);
  assert.match(read('rescue.js'),/export function crossing\(group,start=-47\.7,name='',west=false\)\{\s*const width=west\?\.62:1\.15;/);
  assert.match(read('story.js'),/add\('arch',0,-47,/);
  // 玩家在門前半徑 1.85 內起步，青箭頭最長 max(2.27,1.8-x·side)，向後 ×.84。同伴由 origin.z+1.86 起跑。
  let reach=0, back=-Infinity;
  for(let a=0;a<360;a+=5){
    const x=1.85*Math.cos(a*Math.PI/180), z=-47+1.85*Math.sin(a*Math.PI/180);
    for(const side of [-1,1]){
      const d=Math.max(2.27,1.8-x*side);
      reach=Math.max(reach,Math.abs(x+side*d));back=Math.max(back,z+d*.84,z+1.86);
    }
  }
  assert.ok(reach<clearing.walk&&back<clearing.south,'walk '+reach+' south '+back);
  const all=of('arch'), b=box(all);
  for(const side of [-1,1]){
    const mine=all.filter(f=>Math.sign(centre(f)[0])===side), s=box(mine);
    assert.equal(mine.length,all.length/2);
    assert.ok(Math.min(Math.abs(s.x0),Math.abs(s.x1))>clearing.walk,'outside the walking area: '+s.x0+' '+s.x1);
    assert.ok(Math.max(Math.abs(s.x0),Math.abs(s.x1))<clearing.walk+1,'a narrow line, not a hedge');
    // 由門柱南面排到 -43.9，再往南不設標記，同伴從南面進場。
    assert.ok(s.z0> -47.66&&s.z0< -47.4&&s.z1< -43.8&&s.z1> -44.6,'z '+s.z0+' '+s.z1);
    const wreaths=mine.filter(f=>f.type==='leaf'), sticks=mine.filter(f=>f.type==='paint');
    const ringFaces=12+8+12+4*6; // vine, folded leaves, twine, four five-petal flowers with a centre
    assert.equal(wreaths.length,2*ringFaces);assert.equal(sticks.length,3*(9+6+4));
    const ringsByFace=[wreaths.slice(0,ringFaces),wreaths.slice(ringFaces)];
    for(const ring of ringsByFace){
      assert.equal(ring.slice(0,20).filter(f=>[0x805236,0x97623c].includes(f.color)).length,12);
      assert.equal(ring.slice(0,20).filter(f=>[0xb58858,0x96804e].includes(f.color)).length,8);
      assert.equal(ring.filter(f=>f.color===0xc59569).length,12);
      assert.equal(ring.filter(f=>f.color===0x995a3b).length,4);
      for(const color of [0xd6ab79,0xc36a65,0xdcc196,0xac5851])assert.equal(ring.filter(f=>f.color===color).length,5);
    }
    for(let i=0;i<3;i++){
      const stem=sticks.slice(i*19,i*19+9),twigs=sticks.slice(i*19+9,i*19+15);
      for(const color of [0x79513a,0x996346,0x885c3f])assert.equal(stem.filter(f=>f.color===color).length,2);
      for(const color of [0x956949,0xb7845b])assert.equal(twigs.filter(f=>f.color===color).length,2);
      assert.equal(stem.filter(f=>f.color===0xb2855c).length,3);
      assert.equal(twigs.filter(f=>f.color===0xb2855c).length,2);
    }
    assert.equal(sticks.filter(f=>f.points.length===3).length,3*4);
    // 靠在門柱上的一圈立著，另一圈平放。斷枝都低於 .3 m。
    const rings=ringsByFace.map(box);
    assert.ok(rings[0].y1-rings[0].y0>.5&&rings[1].y1-rings[1].y0<.2);
    // 複查後修正：高度一律對實際畫出的地面量。原本拿 petalHeight 在 z=-45 一點當全列的地面，
    // 西側坡肩的面比它高，三根斷枝又各站在不同高度，量不到真正的離地高。門檻 .3 m 與 6 cm 不變。
    for(const f of sticks)for(const [x,y,z] of f.points)assert.ok(y-drawn(x,z)<.3,'low sticks '+(y-drawn(x,z)));
    for(const f of mine)for(const [x,y,z] of f.points){
      assert.ok(y-petalHeight(x,z)>-.06,'roots are buried by 6 cm at most');
      assert.ok(y-drawn(x,z)>-.06,'roots are buried by 6 cm at most under the drawn slope: '+(y-drawn(x,z)));
    }
    // 平放的一圈整圈躺在實際地面之上。西側跨在坡腳，面內也取樣（重心座標十等分），不讓坡面從面片中間穿出來。
    for(const f of ringsByFace[1])for(const [a,b,c] of triangles(f))for(let i=0;i<=10;i++)for(let j=0;j<=10-i;j++){
      const u=i/10, v=j/10, w=1-u-v, at=k=>u*a[k]+v*b[k]+w*c[k], lift=at(1)-drawn(at(0),at(2));
      assert.ok(lift>.005&&lift<.2,'the flat wreath lies on the drawn ground: '+lift);
    }
  }
  // 西側 x -5.6 到 -4.25 的坡肩：cliff-signs.js 取樣用的 slopeFace 就是 flowerSlope 實際畫出的面，
  // 而這裡 petalHeight 比畫出的面低，最多約 .12（只取 petalHeight 會把東西埋進坡裡）。
  let gap=0;
  for(let x=-10.6;x< -4;x+=.037)for(let z=-46.4;z< -35.2;z+=.041){
    assert.ok(Math.abs(slopeFace(x,z)-drawn(x,z))<1e-9,'slopeFace is the drawn slope at '+x+','+z);
    gap=Math.max(gap,drawn(x,z)-petalHeight(x,z));
  }
  assert.ok(gap>.1&&gap<.12,'the shoulder is drawn above petalHeight by '+gap);
  for(const [x,z] of [[4.69,-45.95],[-4.69,-47.4],[-4.1,-45],[0,-30],[-11,-40]])assert.equal(slopeFace(x,z),petalHeight(x,z));
  assert.ok(b.y1<.72,'nothing as tall as the latch tongues at 1.22');
  // 兩側佔地對稱（花冠的缺瓣各自不同，西側在坡肩上另取 slopeFace）。
  const [w,e]=[-1,1].map(side=>box(all.filter(f=>Math.sign(centre(f)[0])===side)));
  for(const [p,q] of [[-w.x1,e.x0],[-w.x0,e.x1],[w.z0,e.z0],[w.z1,e.z1]])assert.ok(Math.abs(p-q)<.08,'mirrored footprint '+p+' '+q);
  // 枯色：不用金圈、青箭頭或紅色預警的顏色。
  for(const f of all){
    const [r,g,bl]=[f.color>>16,f.color>>8&255,f.color&255];
    assert.ok(Math.max(r,g,bl)-Math.min(r,g,bl)<0x60&&r<0xe0,'muted colour '+f.color.toString(16));
  }
});

test('F1.5 東側花壇分三段高低，彎心摺葉朝塔口，嵌紋與既有限制不變',t=>{
  const faces=[];
  gardenVerge({face(type,color,points,uv,wind,shade){faces.push({type,color,points,shade,section:'verge'})}});
  // check-garden.mjs 的原條件。
  for(const {type,points} of faces)for(const [x,y,z] of points){
    assert.ok(z< -49&&z> -59&&Number.isFinite(x+y+z));
    if(type==='iron')assert.ok(y>0&&y<.096);
    if(type==='leaf')assert.ok(x>1.6);
    assert.ok(Math.hypot(x-archBeetle.x,z-archBeetle.z)>bloomRadius);
  }
  for(const f of faces)for(const tri of triangles(f))assert.ok(area(...tri)>2e-5);
  const iron=faces.filter(f=>f.type==='iron'), leaf=faces.filter(f=>f.type==='leaf');
  assert.equal(iron.length+leaf.length,faces.length);
  // 嵌紋：32 段，每段一條底帶、兩條銅邊、兩片摺葉。
  assert.equal(iron.length,32*5);
  assert.deepEqual([...new Set(iron.map(f=>f.color))].sort(),[0x285457,0xe4af63,0xeeb766,0xffedb4].sort());
  const ib=box(iron);
  assert.ok(ib.x1<1.64&&ib.y1<=.032+1e-9);

  // 三段：沿花壇長度 t。南段貼地、彎心最高、北段半高。
  const zOf=t=>archBeetle.z+5.16-7.78*t;
  // 各段取離交界一個站距以上的面片，交界兩站不計。
  const bands=[[-.1,.29],[.39,.65],[.75,1.1]].map(([a,b])=>leaf.filter(f=>{
    const z=centre(f)[2];return z<=zOf(a)&&z>zOf(b);
  }));
  const tops=bands.map(b=>box(b).y1);
  t.diagnostic('tier tops '+tops.map(v=>v.toFixed(2)).join(' / ')+' m, '+count(leaf)+' leaf triangles, '+count(iron)+' inlay triangles');
  assert.ok(tops[0]<.26&&tops[1]>.55&&tops[1]<.8&&tops[2]>.3&&tops[2]<.48,'low / tall / half');
  assert.ok(tops[1]>tops[2]*1.5&&tops[2]>tops[0]*1.3,'three distinct heights');
  assert.deepEqual([0,.2,.34,.5,.7,.9].map(verge.tier),[0,0,1,1,2,2]);
  // 最高點在彎心（花壇最寬處，t=.5）附近。
  const peak=leaf.flatMap(f=>f.points).reduce((a,p)=>p[1]>a[1]?p:a);
  assert.ok(Math.abs(peak[2]-zOf(.5))<.9&&peak[0]>2.4,'tallest at the bend: '+peak);

  // 摺葉：帶明暗的三角片。葉尖比折點低，水平方向對準塔口，只出現在彎心以北。
  const folds=leaf.filter(f=>f.points.length===3&&f.shade);
  assert.ok(folds.length>=40,folds.length+' folded blades');
  for(const f of folds){
    const [l,r,tip]=f.points, knee=[(l[0]+r[0])/2,(l[1]+r[1])/2,(l[2]+r[2])/2];
    const d=[tip[0]-knee[0],tip[2]-knee[2]], door=[verge.door[0]-knee[0],verge.door[1]-knee[2]];
    assert.ok(tip[1]<knee[1]*.7,'folds down');
    assert.ok((d[0]*door[0]+d[1]*door[1])/Math.hypot(...d)/Math.hypot(...door)>.995,'points at the tower door');
    assert.ok(knee[2]<zOf(.34)+.2,'none in the low tier by the arch');
    assert.ok(Math.hypot(...d)>=.15);
  }
  // 面數不比原版多（原版花壇 1,122 個三角面）。
  assert.ok(count(leaf)<=1122,count(leaf)+' triangles');
});
