// ai_assisted: true · human_reviewed: false · MIT
import * as T from 'three';
import {LAKE_TURN} from './lake-landmarks.js';

// 花冠鋪 keeps its wreath. The lake has a matching star and wave in the
// paving and on its lintel. Nothing stands on the compass or the NPC lane.

export function wayfinder(group){
  const plates=[];
  function enamel(x,y,z,w,h,wall,dir){
    const canvas=document.createElement('canvas');
    canvas.width=768;canvas.height=192;
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    const plate=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,toneMapped:false,alphaTest:.48}));
    plate.name='054-wayfinding-'+dir;
    if(wall)plate.rotation.y=-Math.PI/2;
    else plate.rotation.x=-Math.PI/2;
    plate.position.set(x,y,z);group.add(plate);
    plates.push(english=>{
      const c=canvas.getContext('2d');
      c.clearRect(0,0,768,192);
      c.lineJoin='round';c.lineCap='round';
      function border(d){
        c.beginPath();
        for(const [u,v] of [[d,96],[58+d,d],[710-d,d],[768-d,96],[710-d,192-d],[58+d,192-d]])c.lineTo(u,v);
        c.closePath();
      }
      border(6);
      const glaze=c.createLinearGradient(0,0,0,192);
      glaze.addColorStop(0,'#103950');glaze.addColorStop(.5,'#156078');glaze.addColorStop(1,'#092d4c');
      c.fillStyle=glaze;c.fill();c.lineWidth=11;c.strokeStyle='#b38740';c.stroke();
      border(17);c.lineWidth=4;c.strokeStyle='#ffdfa0';c.stroke();
      const star=(x,y,r)=>{
        c.beginPath();
        for(let i=0;i<8;i++){
          const a=i*Math.PI/4,d=i%2?r*.33:r;
          c.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d);
        }
        c.closePath();c.fill();
      };
      c.fillStyle='#ffe4a1';star(119,77,40);star(155,50,14);
      c.strokeStyle='#92ece6';c.lineWidth=9;
      for(const v of [117,137]){
        c.beginPath();c.moveTo(69,v);c.quadraticCurveTo(95,v-14,120,v);c.quadraticCurveTo(145,v+14,171,v);c.stroke();
      }
      c.font='bold '+(english?81:112)+'px "Noto Serif CJK TC",Georgia,serif';
      c.fillStyle='#fff0bf';c.textAlign='center';c.textBaseline='middle';
      c.fillText(english?'Starfall Lake':'星降湖',388,98,408);
      if(wall){star(650,96,34);star(686,64,12)}
      else{
        c.strokeStyle='#ffe6a3';c.lineWidth=17;
        c.beginPath();
        if(dir==='ahead'){c.moveTo(633,146);c.lineTo(633,94);c.quadraticCurveTo(633,66,664,66)}
        else c.moveTo(621,96);
        const cy=dir==='ahead'?66:96;
        c.lineTo(704,cy);c.moveTo(674,cy-30);c.lineTo(704,cy);c.lineTo(674,cy+30);c.stroke();
      }
      map.needsUpdate=true;
    });
    return plate;
  }
  // Foreshortening on the street needs a deeper tile than the upright plaque.
  const start=enamel(1.87,.047,-1.54,2.6,1.53,false,'ahead');
  const bend=enamel(1.77,.047,LAKE_TURN.z+2.57,2.38,1.57,false,'turn');
  enamel(7.43,LAKE_TURN.lintel,LAKE_TURN.z,3.33,.78,true,'arch');
  let locale,aspect;
  return (ratio=1)=>{
    if(aspect!==ratio){
      aspect=ratio;
      // Keep the turn arrow inside the portrait view. Only the enamel
      // changes size. The path, its bend and all collisions stay put.
      const t=T.MathUtils.smoothstep(ratio,.43,.77);
      start.position.x=1.31+.56*t;
      start.scale.x=.62+.38*t;
      bend.position.x=1.36+.41*t;
      bend.scale.x=.69+.31*t;
    }
    const en=document.documentElement.lang==='en';
    if(locale===en)return;
    locale=en;plates.forEach(draw=>draw(en));
  };
}

// Cut stone and enamel share the street's existing material batches.
export function lakeApproach({box,drum,face,strut,solid}){
  const {z,halfWidth,lintel}=LAKE_TURN;
  const gold=0xf2c16a, blue=0x154365, jade=0x1c939d, ivory=0xffedc5;
  // The line follows the outer ring and makes its only east turn at the real stairs.
  const path=new T.CurvePath();
  const curve=(...p)=>path.add(new T.CubicBezierCurve(...p.map(([u,v])=>new T.Vector2(u,v))));
  curve([1.85,7.61],[2,7.45],[2.12,7.3],[2.22,7.12]);
  curve([2.22,7.12],[3.24,5.21],[3.25,3.18],[2.45,1.55]);
  curve([2.45,1.55],[1.78,.01],[1.77,-1.18],[1.77,-4.75]);
  curve([1.77,-4.75],[1.77,z],[3.39,z],[4.7,z]);
  path.add(new T.LineCurve(new T.Vector2(4.7,z),new T.Vector2(8.34,z)));
  const length=path.getLength(),segments=Math.round(length/.33);
  const edge=(s,d,y)=>{
    const t=s/segments,p=path.getPoint(t),v=path.getTangent(t);
    return [p.x-v.y*d,y,p.y+v.x*d];
  };
  for(let i=0;i<segments;i++){
    const band=(a,b,c,h,batch='paint')=>{
      const point=(s,d)=>edge(s,d,h);
      face(batch,c,[point(i,a),point(i,b),point(i+.982,b),point(i+.982,a)]);
    };
    band(-.224,.224,i%2?0x0b637e:0x186d89,.034);
    for(const s of [-1,1]){
      band(.179*s-.019,.179*s+.019,gold,.035);
      // Two thin enamel rails keep a soft turquoise floor of light at night.
      // Reuse the windows' unlit batch. The blue tile and brass still take shadows.
      band(.11*s-.028,.11*s+.028,i%3?0x45a9a7:0x87decf,.035,'glow');
    }
    if(i%3===1)face('paint',ivory,[edge(i+.04,0,.036),edge(i+.49,.085,.036),edge(i+.94,0,.036),edge(i+.49,-.085,.036)]);
  }
  // An open stone arch over the existing railings. No new barrier across the stair.
  for(const side of [-1,1]){
    const v=z+side*halfWidth;
    drum('stone',ivory,7.81,1.63,v,.62,3.26);
    for(const [y,w] of [[.35,.86],[.69,.74],[2.69,.69],[2.96,.84]]){
      drum('iron',gold,7.81,y,v,w,.082);
      drum('paint',blue,7.81,y+.101,v,w-.027,.123);
    }
    solid(7.81,v,.69,.69,3.26);
    box('stone',ivory,7.81,3.23,v,1,.28,.92);
    box('iron',gold,7.81,3.39,v,1.04,.072,.96);
    const a=z+side*1.24;
    strut('iron',gold,[7.66,lintel+.27,a],[7.66,5.36,a],.045);
    const lamp=z+side*2.04;
    box('iron',gold,7.46,3.41,lamp,.22,.12,.28);
    drum('glow',0xffe5a1,7.46,3.05,lamp,.27,.52);
    drum('iron',gold,7.46,2.74,lamp,.31,.12);
    drum('paint',jade,7.46,2.61,lamp,.17,.26,'cone',Math.PI);
  }
  for(let i=0;i<23;i++){
    const a=(i+.5)*Math.PI/23;
    for(const [r,d,h,mat,c] of [[2.65,.57,.64,'stone',i%2?0xcab399:ivory],[2.42,.73,.1,'iron',gold],[2.86,.78,.17,'paint',blue],[2.96,.82,.048,'iron',gold]]){
      box(mat,c,7.81,3.42+Math.sin(a)*r,z+Math.cos(a)*r,d,h,2*r*Math.tan(Math.PI/46),Math.PI/2-a);
    }
  }
  box('paint',blue,7.6,lintel,z,.32,.76,3.04);
  for(const a of [0,Math.PI/4])box('iron',gold,7.41,6.05,z,.18,.7,.7,a);
  box('paint',jade,7.285,6.05,z,.08,.51,.51,Math.PI/4);
  box('glow',ivory,7.23,6.05,z,.07,.23,.23,Math.PI/4);
}
