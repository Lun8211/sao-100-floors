// MIT · ai_assisted: true · human_reviewed: true
// town 包：迎賓街五間鄰店的歇業線索（shut-fronts.js）與三座攤亭的棚架木構（stall-frame.js）。
// 用記錄用繪圖函式跑，不啟動瀏覽器。
// 只驗可計算的幾何條件：不加光源、發光面、碰撞、亂數與新材質批次；門閂、窗板、布捲都貼在立面上，
// 不伸出原本展開棚布的範圍。看起來像不像歇業，見交件資料夾的前後同機位圖。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {shutFront,shut,awningsOut} from '../../../docs/demos/floor-054/shut-fronts.js';
import {fronts,stalls,lanternSpots,counter} from '../../../docs/demos/floor-054/market-fronts.js';
import {stallTimber,stallFrame} from '../../../docs/demos/floor-054/stall-frame.js';

const outside=readFileSync(new URL('../../../docs/demos/floor-054/outside.js',import.meta.url),'utf8');
const dyes={'-1,11.24':0x105d70,'-1,-3.24':0x105d70,'-1,-10.48':0x8e2d47,'1,14.24':0x8e2d47,'1,-0.24':0x8e2d47};

// 每件記成街道局部座標的包圍盒：u 沿街、d 由牆面朝街心。
function record(c){
  const items=[];
  const local=([x,y,z])=>({u:z-c.z,y,d:c.line-c.side*x});
  const push=(kind,t,col,lo,hi,tris)=>{
    const a=local(lo),b=local(hi);
    items.push({kind,t,col,tris,u:[Math.min(a.u,b.u),Math.max(a.u,b.u)],y:[Math.min(a.y,b.y),Math.max(a.y,b.y)],d:[Math.min(a.d,b.d),Math.max(a.d,b.d)]});
  };
  const tools={
    box(t,col,x,y,z,w,h,dp,rx=0,ry=0,rz=0){
      assert.ok(!rx&&!ry&&!rz,'upright boxes only');
      assert.ok([w,h,dp].every(n=>n>0));
      push('box',t,col,[x-w/2,y-h/2,z-dp/2],[x+w/2,y+h/2,z+dp/2],12);
    },
    drum(t,col,x,y,z,diam,h,style='round',rx=0){
      assert.equal(style,'round');assert.equal(rx,Math.PI/2,'rolled along the street');
      push('drum',t,col,[x-diam/2,y-diam/2,z-h/2],[x+diam/2,y+diam/2,z+h/2],40);
    },
    strut(t,col,a,b,w){
      const lo=a.map((v,i)=>Math.min(v,b[i])-w/2),hi=a.map((v,i)=>Math.max(v,b[i])+w/2);
      push('strut',t,col,lo,hi,12);
    }
  };
  return {tools,items,furled:shutFront(tools,c.side,c.z,c.line,dyes[[c.side,c.z]])};
}
const shops=fronts.map(c=>({c,...record(c)}));
const span=(items,k)=>[Math.min(...items.map(i=>i[k][0])),Math.max(...items.map(i=>i[k][1]))];

test('town.1 五間鄰店都畫歇業線索，只用 wood、iron、linen，沒有發光面、光源、碰撞或亂數',t=>{
  assert.equal(shops.length,5);
  for(const {c,items,furled} of shops){
    assert.ok(items.length>0,c.id);
    assert.deepEqual([...new Set(items.map(i=>i.t))].sort(),furled?['iron','linen','wood']:['iron','wood'],c.id);
    assert.equal(furled,!awningsOut.some(([s,z])=>s===c.side&&z===c.z));
  }
  // 工具只拿 box、drum、strut：沒有 face、solid、lights、rand、groundShadow 可用。
  assert.match(outside,/const furled=shutFront\(\{box,drum,strut\},side,z,line,dye\);/);
  const total=shops.reduce((n,s)=>n+s.items.reduce((m,i)=>m+i.tris,0),0);
  assert.ok(total<6000,total+' triangles');
  t.diagnostic(total+' triangles on five fronts, all in existing batches');
});

test('town.2 立面左右對稱，全部貼在牆前、留在原棚布的範圍內，不落地',()=>{
  for(const {c,items} of shops){
    const [u0,u1]=span(items,'u'),[d0,d1]=span(items,'d'),[y0,y1]=span(items,'y');
    assert.ok(Math.abs(u0+u1)<1e-9,c.id+' is symmetric about the door');
    assert.ok(u0>=-3.1&&u1<=3.1,'inside the old canopy width of ±3.01 plus the stay');
    // 原棚布由牆面伸到 d=1.88。門階銅板到 d=1.04。新物件最遠到布捲鐵托 d=.84，走路的範圍沒有變。
    assert.ok(d0>.2&&d1<.9,c.id+' d '+d0.toFixed(3)+' '+d1.toFixed(3));
    assert.ok(y0>=.69&&y1<3.56,'above the window sill, below the old canopy fastening line');
  }
});

test('town.3 門閂架在兩側門柱上，高過門把、低於門燈；窗板蓋住九格玻璃，只留一道中縫',()=>{
  for(const {items} of shops){
    const beam=items.find(i=>i.t==='wood'&&i.kind==='box'&&i.u[0]<0&&i.u[1]>0);
    // 門板半寬 .82，門柱在 u=±.93（寬 .21）。門把在 y .955–1.165，門燈底 1.8。
    assert.ok(beam.u[1]>=.93&&beam.u[1]<=1.035+.01,'ends on the pilasters');
    assert.ok(beam.y[0]>1.165&&beam.y[1]<1.8);
    assert.ok(beam.d[0]>.439,'in front of the door bands');
    const staples=items.filter(i=>i.t==='iron'&&i.u[0]*i.u[1]>0&&Math.abs(Math.abs((i.u[0]+i.u[1])/2)-.93)<1e-9);
    assert.equal(staples.length,2);
    for(const s of staples)assert.ok(s.d[0]<.47&&s.y[0]<beam.y[0]&&s.y[1]>beam.y[1],'staple grips the pilaster and wraps the bar');
    for(const w of [-1,1]){
      const leaves=items.filter(i=>i.t==='wood'&&i.kind==='box'&&(i.u[0]+i.u[1])/2*w>1.5);
      assert.equal(leaves.length,2);
      const [a,b]=leaves.sort((p,q)=>p.u[0]-q.u[0]);
      // 玻璃：u 由窗心 ±.592，y .742–2.198，前緣 d=.3975。窗台頂 .6525，窗楣底 2.31。
      assert.ok(a.u[0]<=w*shut.leaf.u-.592&&b.u[1]>=w*shut.leaf.u+.592,'covers the glass width');
      assert.ok(a.y[0]<=.742&&a.y[1]>=2.198&&a.y[0]>.6525&&a.y[1]<2.31,'between sill and head');
      const slit=b.u[0]-a.u[1];
      assert.ok(slit>.03&&slit<.08,'a narrow slit of lamplight, '+slit.toFixed(3));
      assert.ok(a.d[0]>.3975,'in front of the glass');
    }
  }
});

test('town.4 布捲保留十四條配色，擱在鐵托上、靠著牆梁，高過門燈與窗楣',()=>{
  for(const {c,items,furled} of shops){
    if(!furled)continue;
    const stripes=items.filter(i=>i.kind==='drum'&&i.u[1]-i.u[0]>.4);
    assert.equal(stripes.length,14);
    assert.deepEqual([...new Set(stripes.map(i=>i.col))].sort(),[dyes[[c.side,c.z]],0xf5d8a8].sort());
    const [u0,u1]=span(stripes,'u');
    assert.ok(Math.abs(u1-u0-14*.43)<1e-9&&Math.abs(u0+3.01)<1e-9,'same width as the open canopy');
    const [y0,y1]=span(stripes,'y'),[d0,d1]=span(stripes,'d');
    // 橡木牆梁 y 3.40–3.58、前緣 d=.5。門燈頂 2.53，樓下窗楣頂 2.45。
    assert.ok(d0>=.5&&y1<3.56&&y0>2.6,'in front of the wall beam, clear of lamp and lintel');
    const cradles=items.filter(i=>i.t==='iron'&&i.kind==='box'&&i.y[1]<=y0+1e-9&&i.y[0]>3);
    assert.equal(cradles.length,shut.roll.cradles.length);
    for(const k of cradles)assert.ok(k.d[0]<.29&&k.d[1]>d1&&Math.abs(k.y[1]-y0)<1e-9,'cradle runs from the wall beam to beyond the roll and carries it');
    assert.equal(items.filter(i=>i.kind==='drum'&&i.u[1]-i.u[0]<.1).length,shut.roll.ties.length);
    assert.equal(items.filter(i=>i.kind==='strut').length,2,'two folded stays');
  }
});

test('town.5 攤亭木架：只進 wood 批次，收在棚頂範圍內，托住棚板，避開吊鉤、門燈燈面與花環',t=>{
  // outside.js 攤亭迴圈的尺寸：棚板底 counter.beam=3.165、頂 3.375、半寬 .875、半長 1.57；
  // 瓦面端部 v=±1.59、脊頂約 y 4.14；掛燈亭桿邊門燈的燈面 y 2.45–2.83；桂花攤花環葉尖最高 3.01。
  assert.match(outside,/stallDisplay\(\{box,drum,strut,face\},side,z\);\n    \/\/[^\n]*\n    stallTimber\(\{box\},x,z\);/);
  let total=0;
  for(const c of stalls){
    const items=[];
    stallTimber({box(type,col,x,y,z,w,h,d,rx=0,ry=0,rz=0){
      assert.ok(!rx&&!ry&&[w,h,d].every(n=>n>0));
      // 斜放的人字木用外接盒估範圍。
      const cs=Math.abs(Math.cos(rz)),sn=Math.abs(Math.sin(rz)),ex=(w*cs+h*sn)/2,ey=(w*sn+h*cs)/2;
      items.push({type,rz,a:[x-c.x-ex,x-c.x+ex],y:[y-ey,y+ey],v:[z-c.z-d/2,z-c.z+d/2]});
    }},c.x,c.z);
    total+=items.length*12;
    assert.equal(items.length,14,c.id);
    assert.ok(items.every(i=>i.type==='wood'));
    for(const i of items){
      assert.ok(i.a[0]>=-.96&&i.a[1]<=.96&&i.v[0]>=-1.59&&i.v[1]<=1.59,c.id+' inside the roof plan');
      assert.ok(i.y[0]>=2.9&&i.y[1]<4.14,c.id+' between the lamp glass and the ridge');
      assert.ok(Math.abs(i.a[0]+i.a[1])<1e-9||items.some(j=>j!==i&&Math.abs(j.a[0]+i.a[1])<1e-9&&Math.abs(j.v[0]-i.v[0])<1e-9),'mirrored east and west');
    }
    const flat=items.filter(i=>!i.rz&&i.y[1]<=counter.beam+1e-9);
    const joists=flat.filter(i=>i.v[1]-i.v[0]<.1&&Math.abs(i.y[1]-counter.beam)<1e-9);
    const plates=flat.filter(i=>i.v[1]-i.v[0]>3);
    const saddles=flat.filter(i=>i.a[1]-i.a[0]>1.4&&i.v[1]-i.v[0]<.2&&i.y[1]<counter.beam-.1);
    assert.deepEqual([joists.length,plates.length,saddles.length],[4,2,2]);
    for(const j of joists){
      for(const [v] of lanternSpots)assert.ok(Math.min(Math.abs(j.v[0]-v),Math.abs(j.v[1]-v))>.1+.05,'clear of the lantern hooks');
      assert.ok(j.v[1]<.87||j.v[0]>1.05||j.y[0]>3.01,'clear of the wreath at v=.93');
      assert.ok(plates.some(p=>Math.abs(p.a[0]-j.a[1])<1e-9),'lands on the inner face of the plate');
    }
    for(const p of plates){
      assert.ok(Math.abs(p.y[1]-counter.beam)<1e-9,'plate carries the roof board');
      assert.ok(p.y[0]>3.01,'above the wreath leaves');
      for(const s of saddles)assert.ok(Math.abs(s.y[1]-p.y[0])<1e-9&&s.a[1]>=p.a[1]-1e-9,'saddle carries the plate');
    }
    for(const s of saddles)assert.ok(Math.abs(Math.abs((s.v[0]+s.v[1])/2)-1.28)<1e-9&&s.y[0]>2.83,'on the post, above the lamp glass');
    const gable=items.filter(i=>i.y[0]>=3.16&&i.y[1]>counter.beam+.2);
    assert.equal(gable.length,6);
    assert.ok(gable.every(i=>Math.abs(i.v[0])>=1.48&&Math.abs(i.v[1])<=1.58),'gable members stand on the end of the roof board');
    assert.equal(gable.filter(i=>!i.rz&&Math.abs(i.y[0]-3.375)<1e-9).length,2,'king posts start on the board');
  }
  assert.equal(stallFrame.joists.length,4);
  t.diagnostic(total+' triangles on three stalls, wood batch only');
});
