// MIT · ai_assisted: true · human_reviewed: true
// T4 雨後石溝與沉積的離線驗收。實際幾何取自 outside.js 的原始迴圈，不開瀏覽器、不載入整條街。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {register} from 'node:module';

const demo=new URL('../../../docs/demos/floor-054/',import.meta.url);
const three=new URL('../floor-041/three.module.min.js',demo);
register('data:text/javascript,'+encodeURIComponent(`
  export function resolve(k,c,r){return k==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:r(k,c)}
`));
const T=await import('three');
const {gutterHeight,clearOfPaths,mossGain,traceGeometry,rainTraces}=await import(new URL('rain-traces.js',demo));
const {streetCycle}=await import(new URL('street-cycle.js',demo));
const {forecast}=await import(new URL('weather.js',demo));
const read=name=>readFileSync(new URL(name,demo),'utf8');
const outside=read('outside.js');

// 兩側各 33 段石肩、平溝、每三段六根格條與 66 片嵌磚：直接執行 outside.js 的那一段。
const loop=outside.indexOf('for(let row=0;row<33;row++)');
const from=outside.lastIndexOf('for(const s of [-1,1])',loop),to=outside.indexOf('const garden=',loop);
assert.ok(loop>0&&from>0&&to>loop,'outside.js 的石溝迴圈已改寫，請重對 gutterHeight');
const boxes=[];
new Function('box','shaded','rand','cream','iron','dark',outside.slice(from,to))(
  (type,color,x,y,z,w,h,d,...turn)=>{assert.equal(turn.length,0);boxes.push({x,z,w,d,top:y+h/2})},()=>0,()=>0,0,0,0);
assert.equal(boxes.length,2*(33*2+11*6+66));
assert.ok(outside.includes("patch('street',0x998e82,s*6.17,-1,4.38,39,.004,3.14)"),'側街鋪面高度或範圍已改');
// 盒子依東西側與每公尺一格分桶，查詢只看所在的那一桶。
const bins=new Map(),bin=(x,z)=>(x<0?1000:0)+Math.floor(z+30);
for(const b of boxes)for(let k=bin(b.x,b.z-b.d/2);k<=bin(b.x,b.z+b.d/2);k++)bins.set(k,[...bins.get(k)??[],b]);
function real(x,z){
  let top=Math.abs(x)>=3.98&&Math.abs(x)<=8.36&&z>=-20.5&&z<=18.5?.004:0;
  for(const b of bins.get(bin(x,z))??[])if(Math.abs(x-b.x)<=b.w/2&&Math.abs(z-b.z)<=b.d/2)top=Math.max(top,b.top);
  return top;
}
// 盒頂是 y+h/2 的浮點和，與字面值比較時留 1e-9。
const on=(v,level)=>Math.abs(real(v[0],v[2])-level)<1e-9;
const full=traceGeometry();
const P=full.positions,vertex=i=>[P[3*i],P[3*i+1],P[3*i+2]];
const range=name=>{
  const k=full.marks.findIndex(m=>m[0]===name);
  return [full.marks[k][1],full.marks[k+1]?.[1]??P.length/3];
};
// 每片葉或瓣 12 個頂點：根、兩緣、葉脊、尖端。
const blades=full.blades.map(([start,petal,tag])=>({petal,tag,start,
  root:vertex(start),rims:[vertex(start+1),vertex(start+7)],spine:vertex(start+2),tip:vertex(start+5),
  all:Array.from({length:12},(_,k)=>vertex(start+k))}));
const fresh=b=>b.tag!=='drift';
// 取到下一片葉或下一塊沉積起點為止。形狀換版也要逐點檢查，不跨入鄰組。
const starts=[...full.sands,...blades.map(b=>b.start),P.length/3].sort((a,b)=>a-b);
const sandLength=s=>starts[starts.indexOf(s)+1]-s;
const freshVertices=[...blades.filter(fresh).flatMap(b=>b.all),
  ...full.sands.flatMap(s=>Array.from({length:sandLength(s)},(_,k)=>vertex(s+k)))];

test('T4.1 兩側 33 段逐列比對：格條中心、格條間隔、石肩、路肩外，另含嵌磚、段縫與首末端',t=>{
  let worst=0,count=0;
  const same=(x,z,label)=>{
    const error=Math.abs(gutterHeight(x,z)-real(x,z));
    worst=Math.max(worst,error);count++;
    assert.ok(error<=.002,`${label} (${x},${z.toFixed(3)}) 誤差 ${(error*1000).toFixed(1)} mm`);
  };
  for(const s of [-1,1])for(let row=0;row<33;row++){
    const z=13.4-row*1.04,grate=row%3===1;
    same(s*3.88,z-.25,grate?'格條中心':'平溝');
    same(s*3.88,z-.2,grate?'格條間隔':'平溝');
    same(s*3.64,z,'石肩');
    same(s*3.64,z-.52,'石肩段縫');
    same(s*3.39,z,'嵌磚');
    same(s*3.45,z,'嵌磚外縫');
    same(s*3.965,z,'路肩外');
    same(s*4.05,z,'路肩外側街');
    assert.equal(gutterHeight(s*3.88,z-.25),grate?.021:.012);
    assert.equal(gutterHeight(s*3.64,z),.022);
  }
  for(const s of [-1,1])for(const x of [3.39,3.64,3.88,4.05])for(const z of [13.95,13.91,-20.39,-20.45,-20.6,18.6])same(s*x,z,'首末端');
  // 不對齊任何構件節距的密格，再掃一次整條溝。
  let scanned=0;
  for(const s of [-1,1])for(let x=3.3;x<4.12;x+=.00571)for(let z=-20.7;z<14.2;z+=.00733){
    const error=Math.abs(gutterHeight(s*x,z)-real(s*x,z));
    scanned++;
    if(error>.002)assert.fail(`密格 (${(s*x).toFixed(4)},${z.toFixed(4)}) 誤差 ${(error*1000).toFixed(1)} mm`);
  }
  t.diagnostic(`逐列 ${count} 點最大誤差 ${(worst*1000).toFixed(3)} mm，密格 ${scanned} 點全部在 2 mm 內`);
});

test('T4.1/T4.2 每片葉的根、葉脊、葉緣都貼著正下方的實際頂面，葉尖不低於它',t=>{
  let worst=0,onStone=0,inChannel=0,onBar=0;
  for(const b of blades){
    const lift=b.root[1]-real(b.root[0],b.root[2])-.003;
    assert.ok(lift>-1e-9&&lift<.00106,`葉根離支撐面 ${(lift*1000+3).toFixed(2)} mm`);
    const checks=[[b.spine,b.petal?.004:.012]];
    if(!b.petal)checks.push([b.rims[0],.005],[b.rims[1],.005]);
    for(const [v,offset] of checks){
      const error=Math.abs(v[1]-offset-lift-real(v[0],v[2]));
      worst=Math.max(worst,error);
      assert.ok(error<=.002,`支撐面誤差 ${(error*1000).toFixed(2)} mm @ ${v}`);
    }
    for(const v of [b.tip,...b.rims])assert.ok(v[1]-real(v[0],v[2])>=.005-1e-9,'尖端或葉緣低於石面');
    if(on(b.spine,.022))onStone++;else if(on(b.spine,.012))inChannel++;else if(on(b.spine,.021)&&Math.abs(b.spine[0])>3.8)onBar++;
  }
  assert.ok(worst<=.0015);
  assert.ok(onStone>=6&&inChannel>=12);
  t.diagnostic(`${blades.length} 片，支撐面最大誤差 ${(worst*1000).toFixed(3)} mm；石肩上 ${onStone}、平溝內 ${inChannel}、格條上 ${onBar}`);
});

test('T4.2 葉面內部也不穿過石沿，兩側各有三段以上的高低交界旁有葉，重建兩次頂點一致',t=>{
  let lowest=9;
  const near={'-1':new Set(),'1':new Set()};
  for(const b of blades){
    for(let k=0;k<12;k+=3){
      const [a,c,d]=[0,1,2].map(i=>b.all[k+i]);
      for(let i=0;i<=6;i++)for(let j=0;j<=6-i;j++){
        const u=i/6,v=j/6,w=1-u-v,p=[0,1,2].map(n=>a[n]*u+c[n]*v+d[n]*w);
        lowest=Math.min(lowest,p[1]-real(p[0],p[2]));
      }
    }
    // 緊鄰石肩長邊（內緣 3.465、外緣 3.815）或平溝外緣 3.94 的葉。
    const d=Math.abs(b.spine[0]);
    const row=Math.round((13.4-b.spine[2])/1.04);
    if(row>=0&&row<33&&[3.465,3.815,3.94].some(edge=>Math.abs(d-edge)<.06))near[Math.sign(b.spine[0])].add(row);
  }
  assert.ok(lowest>=.002,`葉面最低處距實際頂面 ${(lowest*1000).toFixed(2)} mm`);
  assert.ok(near['-1'].size>=3&&near['1'].size>=3);
  const again=traceGeometry();
  assert.deepEqual(again.positions,P);
  assert.deepEqual(again.colors,full.colors);
  assert.deepEqual(again.blades,full.blades);
  t.diagnostic(`葉面取樣最低處高出頂面 ${(lowest*1000).toFixed(2)} mm；西側交界段 ${[...near['-1']].sort((a,b)=>a-b)}，東側 ${[...near['1']].sort((a,b)=>a-b)}`);
});

test('T4.3 花車散瓣引到 z=6.12 的西側格口：拖痕斷成數段、格口有瓣而開槽仍露，綠門前不成片',t=>{
  const led=blades.filter(b=>['skirt','trail','mouth','scrap'].includes(b.tag));
  assert.ok(led.every(b=>b.petal)&&led.length>=55);
  const count=tag=>led.filter(b=>b.tag===tag).length;
  // 拖痕沿流向排序後至少兩處空檔，空檔中點 6 公分內沒有任何葉瓣頂點。
  const trail=led.filter(b=>b.tag==='trail').map(b=>b.spine).sort((a,b)=>b[2]-a[2]);
  assert.ok(trail.length>=9);
  const gaps=[];
  for(let i=1;i<trail.length;i++){
    const length=Math.hypot(trail[i][0]-trail[i-1][0],trail[i][2]-trail[i-1][2]);
    if(length<.14)continue;
    const mid=[(trail[i][0]+trail[i-1][0])/2,(trail[i][2]+trail[i-1][2])/2];
    assert.ok(blades.every(b=>b.all.every(v=>Math.hypot(v[0]-mid[0],v[2]-mid[1])>.06)),'拖痕空檔被其他葉瓣蓋住');
    gaps.push(length);
  }
  assert.ok(gaps.length>=2,'拖痕沒有斷開');
  // 格口：兩端各有一堆，格條上只留碎瓣，五道開槽至少三道完全沒有東西。
  const grate={x:-3.88,z:6.12},mouth=led.filter(b=>b.tag==='mouth');
  const south=mouth.filter(b=>b.spine[2]>6.3925).length,north=mouth.length-south;
  assert.ok(south>=8&&north>=3);
  assert.ok(mouth.every(b=>Math.abs(b.spine[2]-grate.z)>.2725&&Math.abs(b.spine[2]-grate.z)<.8));
  const slots=new Set();
  for(const b of blades)for(const v of b.all){
    if(Math.abs(v[0]-grate.x)<.07&&Math.abs(v[2]-grate.z)<.2725&&on(v,.012))slots.add(Math.floor((v[2]-5.8925)/.1));
  }
  assert.ok(slots.size<=2,'開槽被蓋住 '+[...slots]);
  assert.ok(count('scrap')>=3&&led.filter(b=>b.tag==='scrap').every(b=>Math.hypot(b.tip[0]-b.root[0],b.tip[2]-b.root[2])<.05));
  // 花冠鋪綠門 (-7.36,4) 到主街的通道。新引的瓣一片不進，原有散瓣在 2 公尺寬主通道內至多三片。
  for(const b of blades.filter(fresh))for(const v of b.all)if(v[0]<0)assert.ok(Math.abs(v[2]-4)>=1.4,'新沉積進了綠門通道 '+v);
  const passage=blades.filter(b=>b.spine[0]<-3.36&&Math.abs(b.spine[2]-4)<1).length;
  assert.ok(passage<=3);
  t.diagnostic(`引導 ${led.length} 片：車旁 ${count('skirt')}、拖痕 ${count('trail')}（空檔 ${gaps.map(g=>(g*100).toFixed(0)+' cm')}）、格口南 ${south} 北 ${north}、格條碎瓣 ${count('scrap')}，有物的開槽 ${slots.size}/5；綠門主通道內原有葉瓣 ${passage} 片`);
});

test('T4.4 旅店側是貼著石肩的葉群和向風的砂痕，花冠鋪側是花瓣，紅毯、送件點與風燈下不堆',t=>{
  const inn=blades.filter(b=>b.tag==='inn'),petals=blades.filter(b=>b.tag==='petals');
  assert.ok(inn.length>=90&&inn.every(b=>!b.petal&&b.spine[0]>0));
  assert.ok(petals.length>=30&&petals.every(b=>b.petal&&b.spine[0]<0));
  // 葉群沿長邊：八成以上在石肩外腳 25 公分內，九成以上順著街向。
  const hugging=inn.filter(b=>b.spine[0]>=3.95&&b.spine[0]<4.2).length;
  const along=inn.filter(b=>Math.abs(b.tip[2]-b.root[2])>Math.abs(b.tip[0]-b.root[0])).length;
  assert.ok(hugging>=.8*inn.length&&along>=.9*inn.length);
  // 砂痕：頭在葉群東側或障礙物旁，尾朝東南上風處，全在側街鋪面上。
  const upwind=Math.atan2(.6,.68);
  assert.ok(read('flowers.js').includes('Math.sin(t*2.6+x*.68+z*.6)'),'街風方向已改');
  assert.ok(full.sands.length>=35);
  for(const s of full.sands){
    const head=vertex(s),tail=vertex(s+3);
    // 每條 8 顆獨立碎砂，餘下 8 面組成貼地的沉積帶。中心濃、兩側和尾端疏。
    assert.equal(sandLength(s),48);
    const tones=new Set();
    for(let k=s;k<s+48;k+=3){
      const pts=[vertex(k),vertex(k+1),vertex(k+2)];
      for(const [i,v] of pts.entries()){
        const p=pts[(i+1)%3];
        assert.ok(on(v,.004)&&v[1]>.004&&v[1]<.007&&v[1]===p[1]);
        if(k<s+24){
          assert.ok(Math.hypot(v[0]-p[0],v[2]-p[2])<.017,'砂粒過大');
          assert.ok(v[1]>vertex(s+24)[1]);
        }else{
          assert.ok(v[1]===vertex(s+24)[1]&&v[1]<.0056,'砂帶高離鋪面或翹起');
        }
        tones.add(full.colors[3*(k+i)].toFixed(3));
      }
    }
    assert.ok(tones.size>16,'砂粒色差不足');
    const width=(u,v)=>Math.hypot(vertex(u)[0]-vertex(v)[0],vertex(u)[2]-vertex(v)[2]);
    assert.ok(width(s+24,s+31)>.08&&width(s+26,s+35)>.12&&width(s+38,s+47)>.07,'砂帶不可收成尖楔');
    if(head[0]<4.5&&head[2]>8.6)assert.ok(width(s,s+3)>.29,'向風砂帶太短');
    assert.ok(Math.abs(Math.atan2(tail[2]-head[2],tail[0]-head[0])-upwind)<.75,'砂尾不在上風側');
    assert.ok(head[0]>4.15&&on(head,.004)&&on(tail,.004));
    assert.ok(head[1]<=.0075&&vertex(s+2)[1]<=.011);
  }
  // 旅店紅毯 x 4.98–8.3、z 6.18–7.82（inn-house.js 的 runner），南窗交件點 (4.7,4)，兩盞風燈下的地面。
  assert.ok(read('inn-house.js').includes("slab('linen',0x923d39,0,.025,2.411,1.637,.018,3.205)"));
  assert.ok(read('story.js').includes("add('window',4.7,4,"));
  for(const [x,,z] of freshVertices){
    assert.ok(!(x>4.9&&x<8.4&&Math.abs(z-7)<.9),'紅毯上有新沉積');
    assert.ok(!(x>3.3&&Math.abs(z-7)<1.5),'旅店門前通道有新沉積');
    assert.ok(Math.hypot(x-4.7,z-4)>1.2,'送床單位置有新沉積');
    for(const lamp of [5.774,8.226])assert.ok(Math.hypot(x-7.73,z-lamp)>1.1,'風燈下有新沉積');
  }
  // 門口一帶 z 3–11：東側新舊合計以葉為主，西側以瓣為主。
  const door=b=>b.spine[2]>3&&b.spine[2]<11,tally=(side,petal)=>blades.filter(b=>door(b)&&Math.sign(b.spine[0])===side&&b.petal===petal).length;
  assert.ok(tally(1,true)===0&&tally(1,false)>=40);
  assert.ok(tally(-1,true)>1.5*tally(-1,false));
  t.diagnostic(`旅店側葉 ${inn.length}（貼肩 ${hugging}、順街 ${along}）、砂痕 ${full.sands.length}；門口帶 東 葉 ${tally(1,false)}／瓣 ${tally(1,true)}，西 瓣 ${tally(-1,true)}／葉 ${tally(-1,false)}`);
});

test('T4.5 新痕跡不越過藍金引路磚、路心圓環與人物站位，北段不加，苔痕依遮蔽縮放',t=>{
  // signpost.js 的引路磚中線，半寬 0.224。
  const signpost=read('signpost.js');
  for(const line of ['curve([1.85,7.61],[2,7.45],[2.12,7.3],[2.22,7.12]);','curve([2.22,7.12],[3.24,5.21],[3.25,3.18],[2.45,1.55]);',
    'curve([2.45,1.55],[1.78,.01],[1.77,-1.18],[1.77,-4.75]);','curve([1.77,-4.75],[1.77,z],[3.39,z],[4.7,z]);','band(-.224,.224,'])assert.ok(signpost.includes(line),line);
  const path=new T.CurvePath(),V=(u,v)=>new T.Vector2(u,v),z=-7;
  for(const c of [[[1.85,7.61],[2,7.45],[2.12,7.3],[2.22,7.12]],[[2.22,7.12],[3.24,5.21],[3.25,3.18],[2.45,1.55]],
    [[2.45,1.55],[1.78,.01],[1.77,-1.18],[1.77,-4.75]],[[1.77,-4.75],[1.77,z],[3.39,z],[4.7,z]]])path.add(new T.CubicBezierCurve(...c.map(p=>V(...p))));
  path.add(new T.LineCurve(V(4.7,z),V(8.34,z)));
  const line=path.getSpacedPoints(600);
  const toTiles=(x,v)=>line.reduce((d,p)=>Math.min(d,Math.hypot(x-p.x,v-p.y)),9);
  assert.ok(outside.includes('for (const [z,r] of [[4,3.22],[-14.42,2.4]])'));
  assert.ok(read('game.js').includes("['hemo',3,-5],['baicen',-3,-15],['partner',2,-18],['zhou',3.45,-16.8]"));
  assert.ok(read('promenade.js').includes('florist=Object.freeze({x:-2,z:5.42})'));
  const people=[[-2,5.42],[3,-5],[-3,-15],[2,-18],[3.45,-16.8]];
  let tiles=9,north=9;
  for(const [x,,v] of freshVertices){
    tiles=Math.min(tiles,toTiles(x,v));north=Math.min(north,v);
    assert.ok(Math.hypot(x,v-4)>3.22&&Math.hypot(x,v+14.42)>2.4,'路心圓環上有新沉積');
    for(const [u,w] of people)assert.ok(Math.hypot(x-u,v-w)>.6,'人物腳下有新沉積');
  }
  assert.ok(tiles>.224+.2,'新沉積貼近引路磚 '+tiles);
  assert.ok(north>-2,'北段出現新沉積');
  // 整張網格（含原有植叢）都不進路中央，也不碰引路磚的金邊。
  let centre=9,all=9;
  for(let i=0;i<P.length;i+=3){
    centre=Math.min(centre,Math.abs(P[i]));
    // 引路磚只在 x<3.25 的路面與 z=-7 的東轉處，離得遠的頂點不必逐點量。
    if(P[i]>-.5&&(P[i]<3.6||Math.abs(P[i+2]-z)<1))all=Math.min(all,toTiles(P[i],P[i+2]));
  }
  assert.ok(centre>=3.2&&all>.224);
  // 新沉積的中心點全由同一個判定把關。
  assert.ok(blades.filter(fresh).every(b=>clearOfPaths(b.spine[0],b.spine[2])));
  assert.ok(!clearOfPaths(3.9,-7)&&!clearOfPaths(0,10)&&!clearOfPaths(-3.9,4)&&!clearOfPaths(4,7)&&clearOfPaths(4,10));
  // 苔痕：牆腳與植床邊最厚，空曠處薄，北段再減。23 處植叢的葉高不超過縮放後的上限。
  assert.ok(mossGain(-7.6,10)>mossGain(-5.6,12.5)&&mossGain(4.35,1.8)>mossGain(6.6,12.6));
  assert.equal(mossGain(-5.6,12.5),.72);
  assert.ok(Math.abs(mossGain(-5.6,-8)-.72*.55)<1e-12&&mossGain(-4.69,-5.98)<.62);
  const [first,last]=range('pockets');
  for(const [x,v,r,h] of [[-4.28,-4.18,.22,.17],[-4.69,-5.98,.26,.16],[6.54,4.3,.32,.16],[7.11,9.48,.33,.22]]){
    let tallest=0;
    for(let i=first;i<last;i++){const p=vertex(i);if(Math.hypot(p[0]-x,p[2]-v)<r+.12)tallest=Math.max(tallest,p[1])}
    assert.ok(tallest>0&&tallest<=1.51*h*mossGain(x,v)+.004,`(${x},${v}) 的苔草未依遮蔽縮放`);
  }
  t.diagnostic(`新沉積距引路磚中線最近 ${tiles.toFixed(3)} m、最北 z=${north.toFixed(2)}；整張網格 |x| 最小 ${centre.toFixed(3)}、路面一帶距引路磚中線最近 ${all.toFixed(3)} m；北段兩叢增益 ${mossGain(-4.28,-4.18).toFixed(2)}、${mossGain(-4.69,-5.98).toFixed(2)}`);
});

test('T4.6 單一頂點色網格、各區獨立抽樣、五種天候依原街景顯隱且不重建，清除後無殘留',t=>{
  // 各區自己的種子：拿掉任一新區，其餘各區逐頂點相同。
  const [innStart]=range('inn'),[petalStart,petalEnd]=range('petals');
  const noInn=traceGeometry(['inn']),noPetals=traceGeometry(['petals']);
  assert.deepEqual(noInn.positions,P.slice(0,3*innStart));
  assert.deepEqual(noPetals.positions,[...P.slice(0,3*petalStart),...P.slice(3*petalEnd)]);
  assert.deepEqual(noPetals.colors,[...full.colors.slice(0,3*petalStart),...full.colors.slice(3*petalEnd)]);
  assert.equal(traceGeometry(['inn','petals']).positions.length,3*petalStart);
  assert.ok(P.length/9<=10500,'三角面 '+P.length/9);

  // light-study.js 的兩行接法照抄於此，天候由 street-cycle.js 與 weather.js 的原函式算。
  const study=read('light-study.js');
  assert.ok(study.includes('if(next.wet>0)traces??=rainTraces(group);')&&study.includes('traces?.setVisible(next.wet>0);')&&study.includes('traces?.dispose()'));
  const group=new T.Group(),sample=streetCycle();
  let traces,built=0;
  const climate=(minute,kind,season='spring')=>{
    const ms=Date.UTC(2026,2,20,3,minute),snapshot={floor:54,ms,weather:{kind,source:'schedule'},season};
    return forecast(ms,{almanac:{now:()=>snapshot}});
  };
  const step=(...args)=>{
    const next=sample(climate(...args),'auto',true);
    if(next.wet>0&&!traces){traces=rainTraces(group);built++}
    traces?.setVisible(next.wet>0);
    return next.wet;
  };
  const log=[];
  assert.equal(step(0,'clear'),0);
  assert.equal(group.children.length,0);
  log.push('乾地 無網格');
  assert.equal(step(1,'rain'),1);
  const mesh=group.children[0],geometry=mesh.geometry.uuid;
  assert.equal(group.children.length,1);
  assert.equal(mesh.name,'月桂城・雨後花痕');
  assert.ok(mesh.visible&&mesh.material.vertexColors&&mesh.receiveShadow&&!mesh.castShadow);
  assert.equal(mesh.geometry.attributes.position.count,P.length/3);
  assert.equal(mesh.geometry.attributes.color.count,P.length/3);
  assert.equal(mesh.geometry.index,null);
  const density=mesh.geometry.attributes.sandDensity;
  assert.ok(density.normalized&&density.count===P.length/3);
  assert.ok(mesh.material.transparent===false&&!mesh.material.map);
  assert.equal(density.array.filter(v=>v>0).length,24*full.sands.length);
  for(const s of full.sands){
    const head=density.getX(s+25),centre=density.getX(s+29),tail=density.getX(s+41);
    assert.ok(centre>head&&head>tail&&tail>density.getX(s+24));
  }
  const shader={...T.ShaderLib.standard};
  mesh.material.onBeforeCompile(shader);
  assert.ok(shader.vertexShader.includes('vSand=vec3(position.xz,sandDensity)'));
  assert.ok(shader.fragmentShader.includes('if(grain>amount)discard'));
  assert.ok(P.length/9<=10490,'細砂超過前版的面數');
  log.push('下雨 顯示');
  const residue=step(7,'clear');
  assert.ok(residue>0&&residue<1&&mesh.visible);
  log.push('雨停後 6 分 wet='+residue.toFixed(2)+' 顯示');
  assert.equal(step(14,'clear'),0);
  assert.equal(mesh.visible,false);
  log.push('乾燥完成 隱藏');
  assert.equal(step(15,'rain','winter'),0);
  assert.equal(mesh.visible,false);
  log.push('冬季降水 隱藏');
  for(let i=0;i<20;i++){
    assert.equal(step(16+2*i,'rain'),1);assert.ok(mesh.visible);
    assert.equal(step(17+2*i,'rain','winter'),0);assert.ok(!mesh.visible);
  }
  assert.equal(built,1);
  assert.equal(group.children.length,1);
  assert.equal(group.children[0],mesh);
  assert.equal(mesh.geometry.uuid,geometry);
  let freed=0;
  mesh.geometry.addEventListener('dispose',()=>freed++);
  mesh.material.addEventListener('dispose',()=>freed++);
  traces.dispose();
  assert.equal(group.children.length,0);
  assert.equal(mesh.parent,null);
  assert.equal(freed,2);
  t.diagnostic(`${P.length/9} 面一張網格；${log.join('、')}；反覆切換 40 次建立 ${built} 次，dispose 後群組 0 個子物件`);
});
