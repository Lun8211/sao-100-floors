// ai_assisted: true · human_reviewed: false · MIT
// A single bent counter rack. Pocket folds, lips and seams share a surface
// function so the rolled edge follows the same cut even while it swings.
import * as T from 'three';
const {sin,cos,PI,pow,abs}=Math;
const brass=0xd7882b,honey=0xffcc68,cream=0xffeac1,oak=0x945734,walnut=0x532a23,ink=0x301827;
const soft=(x,n)=>Math.sign(x)*pow(abs(x),n);

function disc(b,x,y,z,r,coin){
  const tint=coin?honey:0x6ac3bc;
  b.orb('mat',coin?brass:0x1f655e,x,y,z,r,r,r*.28);
  b.orb('glass',tint,x,y,z+r*.13,r*.9,r*.9,r*.155);
  b.ring('metal',coin?0xffdf78:cream,x,y,z+r*.205,r*.8);
  if(coin){
    b.block('mat',0xc16b14,x,y,z+r*.30,r*.78,r*.78,.01,[0,0,.785]);
    b.block('glass',0xffefab,x,y,z+r*.36,r*.49,r*.49,.01,[0,0,.785]);
    b.orb('glass',0xfff4c9,x-.46*r,y+.54*r,z+r*.29,r*.15,r*.098,.005,[0,0,.56]);
  }else{
    for(let i=0;i<4;i++){
      const a=i*PI/2+.12;
      b.orb('mat',ink,x+r*.32*cos(a),y+r*.32*sin(a),z+r*.29,r*.14,r*.14,.008);
    }
  }
}
function purse(group,b,cash,mats){
  const hue=cash?0xaf3040:0x187377,hem=cash?0xf38c42:0x6fcdc1;
  // Cross-sections go from the base to an open rim. A puckered drawstring
  // rounds off the money bag, while the seam samples need square corners.
  function at(a,v){
    const u=soft(sin(a),cash?.84:.54),w=soft(cos(a),cash?.93:.58);
    const waist=cash?.71+.33*sin(v*PI):.96+.04*sin(v*PI);
    const gather=.011*cos(7*a+v*.54)*(.25+.75*v);
    const x=.283*u*(waist+gather);
    return [x,-.54+v*.49+.11*u*v*(cash?1:0)+.053*u*u*(1-v)+.012*cos(4*a)*v,
       w*((cash?.155:.103)*(waist+.11*cos(3*a)*v)+gather)-.019*v];
  }
  const p=[],uv=[],indices=[],colour=[],N=40;
  for(let k=0;k<=12;k++)for(let i=0;i<=N;i++){
    const a=i*2*PI/N,v=k/12;
    p.push(...at(a,v));uv.push(i/N,v);
    const col=new T.Color(k>=11?hem:hue).multiplyScalar(.66+.34*v+.085*sin(7*a+2*v));
    colour.push(col.r,col.g,col.b);
    if(i<N&&k<12){
      const j=i+k*(N+1);
      indices.push(j,j+1,j+N+1,j+N+1,j+1,j+N+2);
    }
    if(!k&&i>=2)indices.push(0,i,i-1);
  }
  const geometry=new T.BufferGeometry();
  for(const [key,arr,n] of [['position',p,3],['uv',uv,2],['color',colour,3]])
    geometry.setAttribute(key,new T.Float32BufferAttribute(arr,n));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,mats.mat);
  group.add(mesh);
  const point=(a,v,d=.012)=>{const q=at(a,v);q[2]+=d;return q};
  for(let i=0;i<N;i++){
    const a=(i/N-.5)*2*PI,h=2*PI/N;
    b.bar('mat',cream,at(a,1),at(a+h,1),.02);
    if(Math.abs(a)<1.48)b.bar('mat',cream,point(a,.837),point(a+.082,.837),.009);
  }
  for(const s of [-1,1]){
    const corner=at(s*PI/2,1),eye=[.14*s,.225,-.14];
    b.bar('mat',hue,corner,eye,.052);
    b.orb('metal',honey,...eye,.038,.038,.069);
    b.ring('metal',honey,corner[0],corner[1],corner[2]+.015,.037);
  }
  if(cash){
    // Exposed seam running towards the thumb side.
    for(let i=0;i<15;i++){
      const v=i/15,a=1.05-.48*v;
      b.bar('mat',hem,point(a,v),point(a-.032,v+1/15),.037);
      b.bar('mat',cream,point(a,v,.034),point(a-.016,v+.034,.034),.011);
    }
    disc(b,-.111,-.094,.032,.082,true);
    disc(b,.055,.003,-.035,.095,true);
    disc(b,-.038,.006,.023,.108,true);
    disc(b,-.028,-.312,.179,.114,true);
  }else{
    for(let i=0;i<3;i++){
      b.block('mat',[0xeaa15b,cream,0x994c4a][i],-.146+.142*i,.006,.007,.115,.207,.037,[0,0,.19-i*.17]);
    }
    disc(b,0,-.3,.118,.093,false);
  }
  b.finish();
}

export function changeRack(room,mats,batch){
  const stand=new T.Group();stand.name='朔姨的找零架';
  stand.position.set(1.91,0,-3.18);stand.rotation.y=-.35;room.add(stand);
  const b=batch(stand,mats);
  for(const s of [-1,1]){
    const x=s*.57;
    b.pot('wood',walnut,x,.99,-.175,.048,1.98);
    for(const y of [.1,.85,1.89,2])b.pot('metal',brass,x,y,-.175,.058,.064);
    b.block('wood',oak,x,.063,-.033,.15,.118,.578);
    b.orb('metal',honey,x,2.058,-.175,.073,.092,.073);
  }
  for(const y of [.38,.89,1.742,1.97])b.block('wood',oak,0,y,-.183,1.19,.107,.076);
  b.block('wood',walnut,0,.93,.037,1.31,.115,.569);
  b.block('metal',brass,0,.965,.037,1.34,.018,.58);
  b.finish();
  const tray=new T.Group();tray.name='混放鈕扣與找零';stand.add(tray);
  const t=batch(tray,mats);
  t.block('wood',oak,0,1.125,.053,.984,.05,.46,[.53,0,0]);
  t.block('metal',brass,0,1.052,.249,1.03,.089,.043);
  t.block('mat',0x68303c,0,1.158,.062,.926,.017,.391,[.53,0,0]);
  for(let i=-2;i<=2;i++){
    if(i===-1||i===2)t.block('mat',cream,i*.172,1.209,.147,.134,.236,.025,[-.56,0,i*.17]);
    else disc(t,i*.175,1.196,.163,.092,i===1);
  }
  t.finish();
  const bags=[false,true].map(cash=>{
    const q=new T.Group();q.name=cash?'找零・斜口外縫':'樣片・正口';stand.add(q);
    q.position.set(cash?.298:-.298,cash?1.73:1.51,0);
    purse(q,batch(q,mats),cash,mats);return q;
  });
  let last=null,start=null;
  return (t,world,has)=>{
    const sorted=has('pocket');
    if(sorted&&last===false)start=t;
    last=sorted;
    tray.visible=!sorted;
    const age=start===null?Infinity:t-start;
    bags.forEach((q,i)=>{
      q.visible=sorted;
      q.rotation.z=age>=0&&age<2?.165*Math.exp(-2.5*age)*sin(14*age+i):0;
    });
  };
}
