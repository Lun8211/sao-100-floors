// MIT · ai_assisted: true · human_reviewed: true
// T1 餘溫旅店的窗景與行裝細修。只量幾何，不開瀏覽器。畫面證據另見工作包報告。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {innFront} from '../../../docs/demos/floor-054/inn-front.js';
import {southSash,sashPocket} from '../../../docs/demos/floor-054/inn-house.js';

const q=Math.SQRT1_2, near=(a,b,e=1e-6)=>Math.abs(a-b)<e;
function survey(){
  let part,triangles=0;
  const boxes=[],struts=[],faces=[],drums=[],solids=[],lights=[],parts=[];
  innFront({
    part(name){part=name;parts.push(name)},lights,groundShadow(){},
    solid(...a){solids.push(a)},
    box(mat,col,x,y,z,w,h,d,rx=0,ry=0,rz=0){boxes.push({part,mat,col,x,y,z,w,h,d,rx,ry,rz});triangles+=12},
    drum(mat,col,x,y,z,w,h,style){drums.push({part,mat,col,x,y,z,w,h});triangles+=style==='cone'?24:40},
    strut(mat,col,a,b,w){struts.push({part,mat,col,a,b,w});triangles+=12},
    face(mat,col,pts,uv,wind,shade){faces.push({part,mat,col,pts,wind,shade});triangles+=pts.length-2}
  });
  return {boxes,struts,faces,drums,solids,lights,parts,triangles};
}
const S=survey();
const of=(list,part,mat)=>list.filter(o=>o.part===part&&(!mat||o.mat===mat));
// 街風最大振幅見 flowers.js 的 windAt，位移方式見 outside.js 的 finish。
const gust=.58+.21+.11;
const blown=([x,y,z],w,sign)=>{const a=sign*gust*w;return [x+a*.23,y+Math.abs(a)*.1,z+a]};

test('T1 沒有增加碰撞、燈具或構件，靜態面數仍在預算內',()=>{
  assert.deepEqual(S.parts,['body','roof','windows','balcony','oriel','porch','sign','luggage','guests']);
  assert.ok(S.triangles<24000,String(S.triangles));
  assert.equal(S.solids.length,6);
  assert.equal(S.lights.length,2);
});

test('T1.1 山牆中柱和內側斜撐收在圓窗木框裡，窗芯前方沒有木料',()=>{
  const cy=8.449, rimIn=.852, rimOut=1.087, bezel=.817, glassX=9.1-.493;
  for(const b of of(S.boxes,'roof','wood')){
    if(b.rx||b.x-b.w/2>=glassX)continue;
    const dy=Math.max(Math.abs(b.y-cy)-b.h/2,0), dz=Math.max(Math.abs(b.z-7)-b.d/2,0);
    assert.ok(Math.hypot(dy,dz)>bezel,'timber over the rose glass at y '+b.y);
  }
  for(const {a,b,w} of of(S.struts,'roof','wood')){
    for(let i=0;i<=20;i++){
      const [x,y,z]=a.map((v,k)=>v+(b[k]-v)*i/20);
      if(x-w/2<glassX)assert.ok(Math.hypot(y-cy,z-7)-w*q>bezel,'brace over the rose glass');
    }
  }
  const post=of(S.boxes,'roof','wood').find(b=>near(b.z,7)&&near(b.w,.22)&&b.h>.9);
  assert.ok(post,'king post');
  assert.ok(near(post.y+post.h/2,10.49,1e-9),'the top of the post still meets the ridge');
  const foot=Math.hypot(post.y-post.h/2-cy,post.d/2);
  assert.ok(foot>rimIn+.05&&foot<rimOut-.05,'foot radius '+foot);
});

// 南窗滑扇所在的凸窗斜面。t 沿窗臺，d 向外。
const TD=(x,z)=>[((x-8.411)+(z-9.96))*q,((z-9.96)-(x-8.411))*q];
function sash(folded,open){
  const rows=[];
  southSash((c,x,y,z,th,h,w)=>{const [t,d]=TD(x,z);rows.push({c,t,d,y,h,w,th})},folded,open,true);
  return rows;
}
const states={closed:sash(false,false),pad:sash(true,false),open:sash(true,true)};
const bowl=of(S.faces,'oriel').flatMap(f=>f.pts).filter(([x,y,z])=>Math.hypot(x-8.129,z-10.057)<.21&&y>4.569&&y<4.77);
// 每一段碗壁分開內插再取最大值，避免把內釉的頂點誤作外壁半徑。
const wall=of(S.faces,'oriel').filter(f=>f.pts.every(([x,y,z])=>
  Math.hypot(x-8.129,z-10.057)<.21&&y>4.569&&y<4.77));
const ring=([x,y,z])=>[y,Math.hypot(x-8.129,z-10.057)];
const edges=wall.map(f=>f.pts.map(ring).sort((a,b)=>a[0]-b[0])).map(rs=>[rs[0],rs.at(-1)]);
const rings=bowl.map(ring);
function bowlRadius(y){
  let radius=0;
  for(const [[h,r],[H,R]] of edges)if(y>=h&&y<=H){
    radius=Math.max(radius,H===h?Math.max(r,R):r+(R-r)*(y-h)/(H-h));
  }
  return radius;
}

test('Q1.5 墊窗後街上能看到高過碗沿的折布與藍織邊，開窗時不消失',()=>{
  const rim=Math.max(...bowl.map(p=>p[1]));
  for(const state of [states.pad,states.open]){
    const cloth=state.slice(states.closed.length);
    const above=cloth.filter(p=>p.y+p.h/2>rim+.07);
    assert.ok(above.some(p=>p.w>.45),'a wide fold above the rim');
    assert.ok(above.filter(p=>p.c===0x184b5a&&p.w>=.025&&p.h>.18).length>=2,'paired woven stripes');
  }
});

test('T1.2 墊布、滑扇和拉手在三種狀態都不碰藍釉碗',()=>{
  assert.ok(bowl.length>300,'bowl vertices '+bowl.length);
  assert.equal(states.pad.length-states.closed.length,8);
  for(const [name,rows] of Object.entries(states))for(const r of rows){
    for(let i=0;i<=8;i++)for(let j=0;j<=8;j++)for(const k of [-1,1]){
      const t=r.t+(i/8-.5)*r.w, y=r.y+(j/8-.5)*r.h, d=r.d+k*r.th/2;
      const x=8.411+q*(t-d), z=9.96+q*(t+d);
      assert.ok(Math.hypot(x-8.129,z-10.057)>=bowlRadius(y),name+' piece at t '+r.t.toFixed(3)+' y '+r.y);
    }
  }
  const top=Math.max(...bowl.map(p=>p[1]));
  for(const rows of Object.values(states)){
    const handle=rows.find(r=>r.c===0xdca459);
    assert.ok(handle.y-handle.h/2-top>.15,'handle clears the bowl rim');
  }
});

test('T1.2 滑扇推開 0.217 m 後收進槽內，露出的窗洞有深度',()=>{
  const {closed,open}=states, half=.4229;
  for(let i=0;i<closed.length;i++)assert.ok(near(closed[i].t-open[i].t,.217,1e-6)&&near(closed[i].d,open[i].d,1e-9));
  const lead=Math.min(...open.slice(0,closed.length).map(r=>r.t-r.w/2));
  const front=Math.max(...open.slice(0,closed.length).filter(r=>r.t-r.w/2<sashPocket.mouth).map(r=>r.d+r.th/2));
  assert.ok(lead>=sashPocket.end,'the leaf stops inside the pocket');
  assert.ok(front<sashPocket.cover,'the cover board is in front of the parked leaf');
  const cover=of(S.boxes,'oriel','wood').find(b=>near(b.ry,Math.PI/4)&&b.h>1&&near(TD(b.x,b.z)[0],(sashPocket.end+sashPocket.mouth)/2,1e-6));
  assert.ok(cover&&near(cover.d,sashPocket.mouth-sashPocket.end,1e-9),'pocket cover board');
  assert.ok(Math.max(...closed.map(r=>r.t+r.w/2))<=half&&Math.min(...closed.map(r=>r.t-r.w/2))>sashPocket.mouth,'shut leaf is outside the pocket');
  // 暗部：深色背板退到斜面後方，開窗後露出的寬度。
  const back=of(S.faces,'oriel','paint').find(f=>f.col===0x291e26);
  const depth=back.pts.map(([x,,z])=>TD(x,z)[1]);
  assert.ok(Math.max(...depth)<=-.06,'recess depth '+depth);
  const gap=half-Math.max(...open.slice(0,closed.length).map(r=>r.t+r.w/2));
  assert.ok(gap>.2,'opening '+gap);
  assert.ok(Math.min(...closed.map(r=>r.d-r.th/2))-Math.max(...depth)>.07,'the leaf stands proud of the recess');
});

test('T1.2 內槽不凸出相鄰玻璃，整段滑程避開端板、槽板與外牆，墊布離碗至少 3 mm',t=>{
  const {closed,pad,open}=states;
  assert.deepEqual(pad.slice(0,closed.length),closed);
  assert.deepEqual(pad.slice(closed.length),open.slice(closed.length));
  const planks=of(S.boxes,'oriel','wood').filter(b=>near(b.ry,Math.PI/4)&&b.h>1);
  const cover=planks.find(b=>near(b.d,sashPocket.mouth-sashPocket.end));
  const stop=planks.find(b=>near(TD(b.x,b.z)[0]+b.d/2,sashPocket.end));
  assert.ok(cover&&stop&&near(TD(cover.x,cover.z)[1]-cover.w/2,sashPocket.cover));
  for(const b of [cover,stop]){
    assert.ok(TD(b.x,b.z)[1]+b.w/2<0,'outside the south facet');
    assert.ok(b.x-q*(b.d+b.w)/2>8.71-.598*.985,'protrudes through the adjoining glass');
  }
  let sweep=Infinity,clearance=Infinity;
  const [bt,bd]=TD(8.129,10.057);
  for(const [i,r] of pad.entries()){
    const left=open[i].t-r.w/2,right=r.t+r.w/2;
    const rear=r.d-r.th/2,front=r.d+r.th/2;
    if(i<closed.length){
      for(const b of planks){
        const [u,v]=TD(b.x,b.z);
        sweep=Math.min(sweep,Math.max(u-b.d/2-right,left-u-b.d/2,v-b.w/2-front,rear-v-b.w/2));
      }
      const x=8.411+q*(right-rear),z=9.96+q*(right+front),z0=9.96+q*(left+rear);
      for(const b of of(S.boxes,'body','wall')){
        assert.ok(x<b.x-b.w/2||z<b.z-b.d/2||z0>b.z+b.d/2||Math.abs(r.y-b.y)>(r.h+b.h)/2,'wall through sash');
      }
    }
    // 與圓形外包絡比較，不只抽取九個點。折線最大半徑在區間端點或環高。
    const low=r.y-r.h/2,high=r.y+r.h/2;
    const radius=Math.max(...[low,high,...rings.map(([h])=>h)].filter(y=>y>=low&&y<=high).map(bowlRadius));
    if(radius)clearance=Math.min(clearance,Math.hypot(Math.max(0,left-bt,bt-right),Math.max(0,rear-bd,bd-front))-radius);
  }
  assert.ok(sweep>=.008&&clearance>=.003,[sweep,clearance].join());
  t.diagnostic('滑程側向最小淨距 '+(sweep*1000).toFixed(2)+' mm，碗外接圓最小淨距 '+(clearance*1000).toFixed(2)+' mm');
});

const curtains=of(S.faces,'oriel','linen');
const centre=[8.71,9.22], plan=[[8.71,8.181],[8.112,8.779],[8.112,9.661],[8.71,10.259]];
function outsideGlass([x,,z]){
  // 到三片玻璃（k=.985）的向外距離，取最大值。小於 0 表示進了玻璃後方。
  let best=-Infinity;
  for(let i=0;i<3;i++){
    const [ax,az]=plan[i].map((v,k)=>centre[k]+(v-centre[k])*.985),[bx,bz]=plan[i+1].map((v,k)=>centre[k]+(v-centre[k])*.985);
    const len=Math.hypot(bx-ax,bz-az);
    best=Math.max(best,((x-ax)*-(bz-az)+(z-az)*(bx-ax))/len);
  }
  return best;
}

test('T1.3 束簾在束帶以上不動，簾腳受風也不穿玻璃、窗臺和滑扇',()=>{
  assert.equal(curtains.length,240);
  const tie=4.65+.35*1.038, railTop=4.595+.073/2;
  let moving=0, pinned=0;
  for(const {pts,wind} of curtains)pts.forEach((p,i)=>{
    const w=wind?.[i]||0;
    assert.ok(w>=0&&w<=.03);
    if(w){moving++;assert.ok(p[1]<tie-1e-6,'cloth moves above the tie')}
    if(near(p[1],tie,1e-6)){pinned++;assert.equal(w,0)}
    for(const sign of [-1,0,1]){
      const b=blown(p,w,sign);
      assert.ok(outsideGlass(b)>.02,'curtain through the glass '+b);
      assert.ok(b[1]>railTop+.01,'curtain through the sill '+b);
    }
  });
  assert.ok(moving>200&&pinned>=80,moving+' moving, '+pinned+' pinned');
  const ties=of(S.struts,'oriel','iron').filter(s=>near(s.a[1],5.012)&&near(s.b[1],5.012));
  assert.equal(ties.length,4);
  assert.ok(Math.abs(5.012-tie)<.01,'the tie bar sits on the pinned row');
  // 中間斜面靠南的那幅簾子讓出滑扇的行程。
  const reach=Math.max(...curtains.flatMap(({pts,wind})=>pts.map((p,i)=>p[0]<8.09&&p[2]>9.3?blown(p,wind?.[i]||0,1)[2]:0)));
  const run=Math.min(...states.open.map(r=>9.96+q*(r.t-r.w/2+r.d-r.th/2)));
  // 內軌在玻璃後面，Z 區間可重疊。用整段行程在 X 或 Z 有分離軸判定。
  const sashX=Math.min(...states.open.slice(0,states.closed.length).map(r=>8.411+q*(r.t-r.w/2-r.d-r.th/2)));
  for(const {pts,wind} of curtains){
    const swept=pts.map((p,i)=>blown(p,wind?.[i]||0,1));
    assert.ok(Math.max(...swept.map(p=>p[2]))<run||Math.max(...swept.map(p=>p[0]))+.02<sashX,
      'curtain '+reach+' sash '+run);
  }
});

test('T1.3 拉手在關窗與開窗時都露在最外層，不被槽板或墊布擋住',()=>{
  for(const [name,rows] of Object.entries(states)){
    const handle=rows.find(r=>r.c===0xdca459);
    assert.ok(handle.t-handle.w/2>sashPocket.mouth+.2,name);
    for(const r of rows){
      if(r===handle||Math.abs(r.t-handle.t)>(r.w+handle.w)/2||Math.abs(r.y-handle.y)>(r.h+handle.h)/2)continue;
      assert.ok(r.d+r.th/2<handle.d+handle.th/2,name+' piece in front of the handle');
    }
  }
});

test('T1.4 披肩掛在兩個欄柱尖上，南角用繩繞欄綁住，下襬不等長，讓開升燈',()=>{
  const cloth=of(S.faces,'guests','linen'), cord=0xead9a8;
  const rings=of(S.drums,'guests','linen').filter(d=>d.col===cord);
  assert.deepEqual(rings.map(d=>d.z),[6.226,7]);
  for(const d of rings)assert.ok(near(d.x,9.1-1.923,1e-9),'cord ring on the finial axis');
  // 欄杆上橫木中心 x 7.178、y 4.527，銅壓條到 y 4.5905。
  const turns=of(S.boxes,'guests','linen').filter(b=>b.col===cord);
  assert.equal(turns.length,2);
  for(const b of turns){
    assert.ok(Math.abs(b.x-7.178)<b.w/2-.058&&b.y+b.h/2>4.5905&&b.y-b.h/2<4.482,'the cord goes round the rail');
    assert.ok(b.z>6.267+1.083,'beside the cloth, not through it');
  }
  const knots=of(S.boxes,'guests','linen').filter(b=>b.col===0xc9a86a);
  assert.equal(knots.length,2);
  assert.ok(knots.some(k=>k.x+k.w*q>7.104&&Math.abs(k.y-4.577)<.03),'a knot rests on the brass cap of the rail');
  // 織邊列仍在，下襬高低差超過 15 公分。
  const hem=cloth.filter(f=>f.pts.length===4&&near(f.wind?.[2],.057)).flatMap(f=>[f.pts[2][1],f.pts[3][1]]);
  assert.equal(hem.length,40);
  assert.ok(Math.max(...hem)-Math.min(...hem)>.15,'hem '+(Math.max(...hem)-Math.min(...hem)));
  assert.ok(cloth.filter(f=>f.wind&&f.col===0xffe8b6).length>=50&&cloth.some(f=>f.col===0xd48744),'woven border');
  // 中段蓋過欄柱尖（尖頂 y 4.8095）。北角掛在另一支柱尖旁，高過銅座（頂 y 4.658）並落在繩圈內。
  const top=z=>Math.max(...cloth.flatMap(f=>f.pts).filter(p=>Math.abs(p[2]-z)<.06).map(p=>p[1]));
  assert.ok(top(7)>4.8095,'cloth over the middle finial');
  assert.ok(top(6.226)>4.758&&6.267-6.226<rings[0].w/2,'north corner hooked on its finial');
  for(const f of [...cloth,...of(S.faces,'guests','leaf')])f.pts.forEach((p,i)=>{
    for(const sign of [-1,1]){
      const [x,y,z]=blown(p,f.wind?.[i]||0,sign);
      if(y>3.43&&y<5.42)assert.ok(Math.hypot(x-6.81,z-9.23)>.283,'in the path of the lantern');
    }
  });
  for(const b of [...of(S.boxes,'guests','linen'),...rings])assert.ok(Math.hypot(b.x-6.81,b.z-9.23)>1);
  // 披肩垂在陽台地板的街側。地板上層橡木板前緣（x 6.9755，頂面 y 3.84）是整個樓板最凸向街的一條線，
  // 布、織邊、流蘇與繩尾降到這個高度以下時（含風）都要在它前面至少 1 公分。
  const nosing=of(S.boxes,'balcony','wood').find(b=>near(b.y,3.822)&&near(b.h,.036));
  const edge=nosing.x-nosing.w/2, deckTop=nosing.y+nosing.h/2;
  assert.ok(near(edge,6.9755)&&near(deckTop,3.84),'balcony floor nosing');
  let clear=Infinity, low=0;
  for(const f of cloth){
    const P=f.pts, W=f.wind||[], n=10;
    const foot=Math.min(...P.map(p=>p[1]));
    if(foot>deckTop||foot<3)continue; // 3 以下是長凳上的草帽，不在陽台
    for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){
      const u=i/n, v=j/n;
      const k=P.length===4?[(1-u)*(1-v),u*(1-v),u*v,(1-u)*v]:[1-u*(1-v)-v,u*(1-v),v];
      const at=[0,0,0];let w=0;
      for(let m=0;m<k.length;m++){w+=k[m]*(W[m]||0);for(let c=0;c<3;c++)at[c]+=k[m]*P[m][c]}
      for(const sign of [-1,0,1]){
        const [x,y]=blown(at,w,sign);
        if(y<deckTop){low++;clear=Math.min(clear,edge-x)}
      }
    }
  }
  assert.ok(low>1000,'the long end of the shawl still hangs past the balcony floor, samples '+low);
  assert.ok(clear>.01,'shawl through the balcony floor nosing, clearance '+clear);
});

test('T1.5 北凳的行裝都用葉扣，南凳和皮靴都用圓壓紋，紙牌和捲毯螺旋保留',()=>{
  const gear=[...S.faces.filter(f=>f.part==='luggage'||f.part==='guests')];
  const leaves=gear.filter(f=>f.mat==='linen'&&f.col===0x4a9a80&&f.pts.length===4);
  const studs=gear.filter(f=>f.mat==='iron'&&f.pts.length===3&&[0xf3c66b,0xd9a348].includes(f.col));
  // 兩口箱各兩扣、捲毯兩條束帶、草帽一對。
  assert.equal(leaves.length,2*(4+2+1));
  // 一口箱兩扣、前排捲毯兩條束帶、兩隻靴。
  assert.equal(studs.length,8*(2+2+2));
  for(const f of leaves)for(const p of f.pts)assert.ok(p[2]<6,'leaf mark on the south bench');
  for(const f of studs)for(const p of f.pts)assert.ok(p[2]>8,'boss mark on the north bench');
  // 形狀：葉扣是橫向張開的一對尖葉，壓紋是正圓。
  for(let i=0;i<leaves.length;i+=2){
    const pts=[...leaves[i].pts,...leaves[i+1].pts], span=k=>Math.max(...pts.map(p=>p[k]))-Math.min(...pts.map(p=>p[k]));
    assert.ok(span(2)/span(1)>2.2,'leaf pair is wide');
  }
  for(let i=0;i<studs.length;i+=8){
    const pts=studs.slice(i,i+8).flatMap(f=>f.pts.slice(0,2)), span=k=>Math.max(...pts.map(p=>p[k]))-Math.min(...pts.map(p=>p[k]));
    assert.ok(Math.abs(span(2)/span(1)-1)<.01&&span(1)>.04,'boss is round');
  }
  const tags=of(S.boxes,'luggage','linen').filter(b=>b.col===0xe8bd80);
  assert.equal(tags.length,3);
  for(const t of tags)assert.ok(near(t.rx,-.28)&&of(S.boxes,'luggage','paint').some(b=>near(b.d,.258)&&Math.abs(b.x-t.x)<.03&&Math.abs(b.z-t.z)<.13),'tag hangs from a handle');
  const spiral=of(S.faces,'luggage','linen').filter(f=>f.col===0xe4c69f);
  assert.equal(spiral.length,3*2*26*2);
  assert.ok(!of(S.boxes,'luggage').some(b=>b.col===0xe4c69f));
});

test('T1.6 磨亮帶、踩痕和擦痕貼在門檻與紅毯上，不佔通道',()=>{
  const wear=of(S.faces,'porch').filter(f=>(f.mat==='stone'||f.mat==='paint')&&f.shade&&f.pts.every(p=>p[1]<.4));
  const onStep=p=>p[0]>=7.72&&p[0]<=8.51&&Math.abs(p[2]-7)<=1.055;
  const polish=wear.filter(f=>f.mat==='stone'&&Math.max(...f.shade)>1);
  assert.equal(polish.length,4);
  for(const f of polish)for(const p of f.pts)assert.ok(onStep(p)&&Math.abs(p[2]-7)<=.64&&p[1]<=.08,'polish '+p);
  const treads=wear.filter(f=>f.mat==='paint');
  assert.equal(treads.length,2+7*14);
  for(const f of treads)for(const p of f.pts){
    assert.ok(p[1]>.034&&p[1]<.042&&Math.abs(p[2]-7)<.5&&p[0]>9.1-4.01&&p[0]<=9.1-1.377,'tread '+p);
  }
  // 風燈在南側長凳上，z 8.606。擦痕全在門中線以南。
  const scuffs=wear.filter(f=>f.mat==='stone'&&Math.max(...f.shade)<.7);
  assert.equal(scuffs.length,12);
  for(const f of scuffs)for(const p of f.pts)assert.ok(p[2]>7.3&&p[2]<8.09&&p[0]>7.72,'scuff '+p);
  // 門檻石頂面 y .076，紅毯頂面 y .034。貼片高出不到 5 公釐，不會絆腳也不另設碰撞。
  for(const f of wear)for(const p of f.pts)if(onStep(p)&&p[0]<8.45)assert.ok(p[1]<.081);
  const free=(x,z)=>S.solids.every(([u,v,w,d])=>Math.abs(x-u)>=w/2+.34||Math.abs(z-v)>=d/2+.34);
  for(let i=0;i<=80;i++)assert.ok(free(4.35+i*.05,7),'door runner');
});
