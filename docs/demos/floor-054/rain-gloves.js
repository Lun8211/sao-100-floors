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
  for(const [t,c] of [[0,'#41201c'],[.24,'#73402c'],[.44,'#91553c'],[.7,'#76412e'],[1,'#4b261f']])base.addColorStop(t,c);
  ctx.fillStyle=base;ctx.fillRect(-54,-10,108,182);
  const line=(points,width,c,dash=[])=>{
    ctx.beginPath();ctx.moveTo(...points[0]);
    for(const p of points.slice(1))ctx.lineTo(...p);
    ctx.strokeStyle=c;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();
  };
  ctx.lineJoin=ctx.lineCap='round';
  // The leather is cut from a single chart. Three darts lead from the
  // rolled wrist to the arc over the knuckles, as on the travel sheet.
  const band=[[-51,2],[-25,3],[0,5],[25,3],[51,2]];
  line(band,10,'#361a16');line(band,7,'#673625');line(band,1,'#c58154');
  const knuckles=[[-44,61],[-28,65],[-9,66],[10,64],[30,60],[45,58]];
  line(knuckles,2.5,'#48221b');line(knuckles,.93,'#f9c07f',[1.8,1.5]);
  for(const k of [-1,0,1]){
    const seam=[[k*12,14],[k*16,37],[k*20,63-k*2]];
    line(seam,2.4,'#582e22');line(seam,.93,'#e9b47d',[1.8,1.7]);
    line(seam.map(([x,y])=>[x+1.75,y]),1.3,'#eea56a44');
  }
  for(let i=0;i<4;i++){
    const z=[30,10,-10,-29][i],y=[103,106,104,100][i];
    // Shade both edges to separate relaxed fingers at play distance.
    line([[z-9,70],[z-9,y],[z-8,y+23],[z-6,y+40]],3.6,'#32151488');
    line([[z+9,70],[z+9,y],[z+8,y+23],[z+6,y+40]],2.8,'#32151477');
    line([[z-2,73],[z-2,y-4],[z-3,y+21]],3.6,'#efb37840');
    for(const [a,w] of [[y-1,6],[y+3,4],[y+20,3]]){
      line([[z-w,a],[z,a+1.4],[z+w,a-.6]],1.2,'#451f1999');
      line([[z-w,a+1.35],[z,a+2.5],[z+w,a+.75]],.77,'#eda46799');
    }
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
      if(ball){
        pos.push(s*(182+x*scale)*.001,(835-y*scale-pivot*(1-scale))*.001,z*scale*.001);
      }else{
        // Leave the cuff inside the sleeve as the wrist turns. Taper
        // the palm over the metacarpals, preserving the finger webs.
        const taper=T.MathUtils.smoothstep(y,0,50);
        let reach=y-.085*Math.max(0,y-36);
        let outward=x*(1-.15*taper);
        let along=z*(1-.145*taper);
        // Turn each relaxed fingertip towards the palm. Ramp in below the
        // webs, where the neighbouring fingers no longer share vertices.
        if(digit>=0){
          const thumb=digit===4;
          const free=T.MathUtils.smoothstep(y,thumb?44:70,thumb?85:104);
          const distal=Math.max(0,y-(thumb?56:92));
          const bend=[.0021,.0027,.0037,.0043,.0015][digit]*distal*distal*0.6;
          const centerX=[10,11,9,6,-12][digit],centerZ=[30,10,-10,-29,32][digit];
          outward-=bend+.11*free*(x-centerX);
          along-=.11*free*(z-centerZ);
          if(thumb){
            const pad=T.MathUtils.smoothstep(y,31,73);
            outward+=7*pad;
            along-=5*pad;
          }
          reach-=free*[5,-2,1.5,4,4][digit]+.23*bend;
        }
        pos.push(s*(258+outward)*.001,(868-reach)*.001,
          (35+along)*.001);
      }
      if(map){
        // Signed Z unfolds all four fingers. Keep the chart inside the
        // packed atlas even for the hidden, overlapping wrist vertices.
        uv.push((160+3*z)/320,1-(30+3*Math.max(-9,y))/512);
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
    // Re-seat the thumb pad and the curled fingertips about the unchanged
    // radial section of the hilt. Retain the slim width along its shaft.
    wrap[i*3]=-(258+leather[i*7]/100)*.001;
    wrap[i*3+1]=(868-leather[i*7+1]/100)*.001;
    // Preserve the checked hilt profile, including the shaft axis.
    const travelZ=leather[i*7+2]/100;
    wrap[i*3+2]=(35+travelZ*(k===4?1:1-.105*T.MathUtils.smoothstep(leather[i*7+1]/100,0,50)))*.001;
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
