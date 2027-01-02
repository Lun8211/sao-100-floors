// MIT · ai_assisted: true · human_reviewed: true
// Fitted D palm. The same connected mesh flexes in town and at the dance.
import * as T from 'three';
import {leather,triangles} from './rain-palm.js';
const fingers=['Index','Middle','Ring','Little','Thumb'];
let kit;
function calfskin(){
  if(kit)return kit;
  const image=globalThis.document?.createElement?.('canvas');
  if(!image)return null;
  image.width=320;image.height=512;
  const ctx=image.getContext('2d');if(!ctx)return null;
  ctx.setTransform(3,0,0,3,160,30);
  const base=ctx.createLinearGradient(-44,0,44,0);
  for(const [t,c] of [[0,'#562b23'],[.26,'#884c35'],[.59,'#955139'],[.85,'#7f4133'],[1,'#612d22']])base.addColorStop(t,c);
  ctx.fillStyle=base;ctx.fillRect(-54,-10,108,172);
  const line=(points,width,c,dash=[])=>{
    ctx.beginPath();ctx.moveTo(...points[0]);
    for(const p of points.slice(1))ctx.lineTo(...p);
    ctx.strokeStyle=c;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();
  };
  ctx.lineJoin=ctx.lineCap='round';
  // Bound cuff and double saddle-stitched darts. Creases stay in bind space.
  const band=[[-50,8],[-24,9],[0,12],[24,9],[50,8]];
  line(band,8,'#54261c');line(band,5,'#88422b');line(band,.95,'#ffce81',[2,1.6]);
  for(const k of [1]){
    const seam=[[k*8,17],[k*13,36],[k*17,55]];
    line(seam,2,'#57231a9c');line(seam,.74,'#efa96f',[1.45,1.72]);
  }
  for(let i=0;i<2;i++){
    const z=[30,10,-10,-29][i];
    const y=[103,106,104,100][i];
    for(const [a,w] of [[y,6],[y+4,4],[y+20,3]]){
      line([[z-w,a],[z,a+1.4],[z+w,a-.6]],1.1,'#451f1999');
      line([[z-w,a+1.35],[z,a+2.5],[z+w,a+.75]],.67,'#eda46799');
    }
    line([[z-6,71],[z-5,y-4],[z-5,y+16],[z-3,y+28]],.64,'#f4b785ac',[1.7,1.3]);
  }
  kit=new T.CanvasTexture(image);kit.colorSpace=T.SRGBColorSpace;kit.name='Glove';
  return kit;
}
export function rainGloves(add,ball){
  const map=ball?null:calfskin(),uv=[];
  const pos=[],tint=[],weights=[],idx=[],colour=new T.Color();
  for(const s of [-1,1]){
    const side=s===1?'Left':'Right',hand=side+'Hand';
    const shift=pos.length/3,scale=ball?.91:1;
    for(let j=0;j<leather.length;j+=7){
      const x=leather[j]/100,y=leather[j+1]/100,z=leather[j+2]/100;
      const digit=leather[j+3],a=leather[j+4]/1000,b=leather[j+5]/1000;
      // Formal fingers shorten around the knuckle, not around the wrist.
      // The thumb pivot is 26 mm from the palm heel, versus 61–64 for fingers.
      const pivot=digit<0?26+36*T.MathUtils.smoothstep(y,41,60):[61,63,63,64,26][digit];
      pos.push(s*((ball?182:258)+x*scale)*.001,((ball?835:868)-y*scale-pivot*(1-scale))*.001,
        ((ball?0:35)+z*scale)*.001);
      if(map){
        // Fold a symmetric UV chart along the back of the glove. The palm
        // has no darts; keep the wrist band and finger creases continuous.
        const palm=(1-T.MathUtils.smoothstep(x,0,10))*(1-T.MathUtils.smoothstep(y,56,72));
        const u=T.MathUtils.lerp(Math.abs(z),49,palm);
        uv.push((160+3*u)/320,1-(30+3*y)/512);
      }
      colour.set(ball?0xf7b993:map?0xffffff:0x783c29).multiplyScalar(leather[j+6]/1000);
      tint.push(colour.r,colour.g,colour.b);
      const key=side+fingers[digit];
      weights.push(digit<0?hand:{[hand]:1-(a+b),[key+'1']:a,[key+'2']:b});
    }
    for(let j=0;j<triangles.length;j+=3){
      const a=triangles[j],b=triangles[j+1],c=triangles[j+2];
      idx.push(shift+a,shift+(s>0?b:c),shift+(s>0?c:b));
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(tint,3));g.setIndex(idx);
  if(map)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  add(g,new T.MeshBasicMaterial({map,side:T.DoubleSide,vertexColors:true}),(_x,_y,_z,i)=>weights[i],'RainGloves');
}

// The shared rig has two joints per finger. Bend the leather over the last
// knuckle as a corrective only while carrying the 24 mm hilt. Palm, seams,
// indices and weights stay fixed. Both arrays are computed in bind space.
export function fitHilt(g,from=0){
  // `from` is the first glove vertex in the stitched skin.
  const attr=g.attributes.position,rest=attr.array.slice(from*3,from*3+leather.length/7*3),wrap=rest.slice();
  const support=[[10,104,15,22],[11,106,15,22],[9,104,15,22],[6,100,15,20]];
  for(let i=0;i<leather.length/7;i++){
    const k=leather[i*7+3];
    // Cup the heel and the thenar pad toward the grip. Hold the wrist
    // edge still and keep the finger webs in contact with the palm.
    if(k===-1){
      const x=leather[i*7]/100,y=leather[i*7+1]/100;
      const pad=(1-T.MathUtils.smoothstep(x,-8,5))*T.MathUtils.smoothstep(y,41,57);
      wrap[i*3]+=.0041*pad;
      wrap[i*3+1]-=.0055*pad;
      continue;
    }
    if(k===4)continue;
    const [knuckle,joint,lead,r]=support[k];
    const s=leather[i*7+1]/100-joint-lead;
    if(s<=0)continue;
    const radius=r-knuckle+leather[i*7]/100;
    wrap[i*3]+=radius*(1-Math.cos(s/r))*.001;
    wrap[i*3+1]+=(s-radius*Math.sin(s/r))*.001;
  }
  // Right glove only. Recomputing the stitched body's normals on every
  // grip change would discard the custom normals on the face. Precompute
  // the two glove states, using the same mirrored winding as above.
  if(!g.attributes.normal)g.computeVertexNormals(); // Standalone, unstitched gloves.
  const normal=g.attributes.normal;
  const relaxed=normal.array.slice(from*3,from*3+rest.length);
  const hand=new T.BufferGeometry(),idx=[];
  for(let i=0;i<triangles.length;i+=3)idx.push(triangles[i],triangles[i+2],triangles[i+1]);
  hand.setIndex(idx);
  hand.setAttribute('position',new T.BufferAttribute(wrap,3));
  hand.computeVertexNormals();
  const curled=hand.attributes.normal.array;
  hand.dispose();
  let gripping=false;
  return active=>{
    if(gripping===active)return;
    gripping=active;
    attr.array.set(active?wrap:rest,from*3);
    attr.needsUpdate=true;
    normal.array.set(active?curled:relaxed,from*3);
    normal.needsUpdate=true;
  };
}
