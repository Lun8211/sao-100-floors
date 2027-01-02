// MIT · ai_assisted: true · human_reviewed: true
// Rain • New portrait. Reference measurements use the chin as the origin.
// Impression of the artwork at scale; no art pixels are used as geometry.
// Eye and lip apertures have shared boundary loops. Lids and vermilion
// travel towards each other, the irises stay still behind the moving mesh.
import * as T from 'three';
import {gazeReach} from './actor-skin.js';
import {coiffure} from './rain-hair.js';
const {abs,cos,sin,exp,PI,max,min,pow}=Math, tau=PI*2;
const clip=x=>max(0,min(1,x)),bell=(x,w)=>exp(-(x*x)/(w*w));
const C=v=>v?.isColor?v:new T.Color(v);
const mix=(a,b,w)=>a*(1-w)+b*w;
const delta=(p,q)=>[q[0]-p[0],q[1]-p[1],q[2]-p[2]];
const blend=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
const arch=t=>sin(PI*clip(t));
let enamel;
function jewel(){
 if(enamel)return enamel;
 // Two eyes: different glints in a common light field, iris pigment fixed to the dome.
 const canvas=document.createElement('canvas');canvas.width=768;canvas.height=256;
 const pen=canvas.getContext('2d');
 function gradient(y,h,stops){
   const g=pen.createLinearGradient(0,y,0,y+h);
   for(const [p,color] of stops)g.addColorStop(p,color);
   return g;
 }
 function oval(x,y,w,h,color,turn=0){
   pen.beginPath();pen.ellipse(x,y,w,h,turn,0,tau);
   pen.fillStyle=color;pen.fill();
 }
 for(const s of [-1,1]){
   pen.save();pen.translate(s===1?576:192,128);pen.scale(6,6);
   pen.fillStyle=gradient(-14,26,[[0,'#673429'],[.26,'#9f7360'],[.49,'#f0cfb7'],[.7,'#fff0d9'],[1,'#fcc9a8']]);
   pen.fillRect(-32,-22,64,44);
   oval(0,-.6,12.76,13.37,'#2b1a13');
   oval(0,-.6,11.35,12.11,gradient(-12,23,[[0,'#191611'],[.26,'#17251b'],[.51,'#295239'],[.68,'#497447'],[.87,'#92b650'],[1,'#d4d37b']]));
   for(let i=0;i<25;i++){
     const a=(i-12)*.086,r=8.6+sin(i*2.41);
     oval(r*sin(a),r*cos(a)-.52,.29+(i%4)*.062,1.9+.72*cos(i*2.1),i%2?'#fff37559':'#34562877',-a);
     if(i%3===1)oval(10.4*sin(a),10.4*cos(a)-.52,.24,.45,'#fff79cba',-a);
   }
   oval(0,-1.23,5.47,6.61,'#17332a');
   oval(0,-1.25,4.7,5.79,'#0d1919');
   oval(-.7,3.81,2.1,.54,'#86a845',.06);
   // Cool window reflection above the pupil, sun glint and broken caustic below.
   oval(-5.56,-2.95,4.88,2.26,'#85c9b03e',-.57);
   oval(2.24,-3.8,2.78,2.92,'#caf3c52d',.29);
   oval(2.24,-3.8,2.07,2.14,'#ffffef',.29);
   oval(4.54,-1.52,.57,.74,'#fffbe8');
   oval(2.43,6.26,2.65,.87,'#f7ed856e',-.44);
   oval(-6.4,4.6,.94,.8,'#eaffb5');
   oval(-7.93,3.15,.47,.53,'#ffdd6d');
   pen.restore();
 }
 enamel=new T.CanvasTexture(canvas);enamel.colorSpace=T.SRGBColorSpace;
 enamel.anisotropy=4;enamel.name='RainFace';
 return enamel;
}

// y, temple radius, sagittal section, back, side, nose bridge
const profile=[
 [10.2,3.8,66.4,59,62,0],[12.2,9,71.2,44.3,53,0],[15.7,16.6,73.3,27.6,41,0],
 [21.6,27.6,73.65,8.8,27,0],[27.6,38.2,73.8,-7,16.3,0],[33.8,48.9,75.12,-19,9,0],
 [39.6,57.4,80.4,-30,8.8,0],[46,63.8,82.65,-43,8,0],[52,68.8,83.95,-59,8,0],
 [59.5,74.4,85.91,-71,7,1.92],[63.4,77.5,85.6,-84,6,5.28],[67.4,80.6,86.1,-91,5,11.97],
 [73.4,82.6,86.4,-96,4,16.9],[76.8,84,86.5,-99,3,16.24],[84,85.3,86.9,-101,3,8.23],
 [90,85.98,87,-103,3,5.3],[100,86.4,87.65,-105,2,2.6],[109,87,88.6,-106,2,1.82],
 [120,87.5,89.4,-107,1,1.1],[131,88,90,-107,0,.54],
 [143,88.5,91,-106,-1,.19],[158,89,90,-105,-2,0],[177,86,85,-102,-3,0],
 [195,79,74,-95,-5,0],[211,67,59,-80,-7,0],[226,44,38,-51,-8,0],[235,1,-5,-9,-7,0]
];
function shape(y){
 let i=1;while(i<profile.length-1&&profile[i][0]<y)i++;
 const a=profile[i-1],b=profile[i];return blend(a,b,clip((y-a[0])/(b[0]-a[0])));
}
function depth(x,y,r=shape(y)){
 const u=abs(x),side=max(0,1-(u/r[1])**2);
 // Carry the ridge between both eyes before it fans into the brow.
 // Blend the outer canthus back into the temple. Return to the
 // original ridge before reaching the ear or the centre of the face.
 const rim=(0.272*max(0,u-21)+0.3*clip((u-15)/21))*bell(y-109,19.8)*clip((85-u)/16);
 const smileArc=8.25*bell(y-48,15.75)*(1-bell(x,16.4))*bell(x,39);
 const lipLine=1.15*bell(y-46.7,6)*bell(x,14);
 const nasal=r[5]*bell(x,10.5+clip((y-72)/29)*5)+1.52*bell(u-8.6,4.6)*bell(y-65,4.2)
   +1.33*bell(x,6.5)*bell(y-110,15);
 return r[4]-rim-smileArc-lipLine+(r[2]-r[4])*side**.385+nasal+2.17*bell(x,21)*bell(y-46.4,7)+1.27*bell(x,15)*bell(y-41.7,3.32)+
    3.05*bell(u-46,24)*bell(y-82,16)-7.87*bell(u-40,29)*bell(y-108,16)+1.72*bell(u-43,19)*bell(y-126,10);
}
function skin(x,y){
 const u=abs(x);
 return C(0xffcba6).lerp(C(0xfa8965),.55*bell(u-48,27)*bell(y-85,15))
   .lerp(C(0xfda378),.20*bell(u-6,15)*bell(y-74,16))
   .lerp(C(0xe48a67),.52*bell(x+5,5)*bell(y-75,10))
   .lerp(C(0xffefce),.21*bell(x-4,5.2)*bell(y-73,12))
   .lerp(C(0xef9165),.26*bell(x,8.4)*bell(y-65,4))
   .lerp(C(0xbb5334),.69*bell(u-48,27)*bell(y-119,14))
   .lerp(C(0xc35b39),.29*clip((u-57)/31)+.28*clip((y-137)/39))
   .lerp(C(0xe78962),.33*bell(y-33,3.28)*bell(x,10.8));
}

export function portrait(add,ball=false){
 const origin=ball?1.456:1.462,unit=.00094;
 function batch(name,morph=false,joint='Head',texture=null){
   const pos=[],rgb=[],uv=[],ib=[],closed=[],happy=[],slide=[];
   const painted=['Face','Nose','Mouth','Lip','Gloss','Smile','Freckles'].includes(name);
   const normals=[];
   function point([x,y,z,color,shut,smile],s=0,t=0,gaze=null){
     const index=pos.length/3;
     // The pigment and the face share the same light. Blend the rounded
     // bridge and lips into the planes of the cheeks and chin.
     if(painted&&abs(x)<41&&z>65&&y>20&&y<104){
       const bridge=bell(y-74,13);
       const nx=x*(.0104+.044*bridge*bell(x,9.8));
       const ny=-.023+.16*bridge*Math.tanh((y-74)/4.4)+.09*bell(y-44,7)*Math.tanh((y-45)/3);
       const weight=clip((41-abs(x))/22)*clip((y-20)/17)*clip((104-y)/15)*clip((z-65)/12);
       const dx=weight===1?nx:(depth(x-2,y)-depth(x+2,y))*.25;
       const dy=weight===1?ny:(depth(x,y-2)-depth(x,y+2))*.25;
       normals[index]=[mix(dx,nx,weight),mix(dy,ny,weight),1];
     }
     pos.push(unit*x,origin+unit*y,unit*z);
     rgb.push(...C(color).toArray());
     if(texture)uv.push(s,t);
     slide.push(...(gaze||[0,0,0]).map(a=>a*unit));
     if(morph)for(const [dst,v] of [[closed,shut],[happy,smile]])dst.push(...(v||[0,0,0]).map(a=>a*unit));
     return index;
   }
   function quad(a,b,c,d,reverse=false){
     if(reverse)[b,d]=[d,b];
     if(a!==b&&b!==c&&c!==a)ib.push(a,b,c);
     if(a!==c&&c!==d&&d!==a)ib.push(a,c,d);
   }
   function done(){
     const g=new T.BufferGeometry(),attr=(a,n=3)=>new T.Float32BufferAttribute(a,n);
     g.setAttribute('position',attr(pos));g.setAttribute('color',attr(rgb));
     if(texture)g.setAttribute('uv',attr(uv,2));
     if(slide.some(Boolean))g.setAttribute('gaze',attr(slide));
     if(morph){g.morphTargetsRelative=true;g.morphAttributes.position=[attr(closed),attr(happy)]}
     if(normals.length){
       const n=new Float32Array(pos.length);
       normals.forEach((v,i)=>n.set(v,3*i));
       g.setAttribute('portraitNormal',new T.BufferAttribute(n,3));
     }
     g.setIndex(ib);
     add(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,map:texture}),joint,name);
   }
   return {point,quad,done};
 }
 function grid(n,m,func,name='Face',morph=false,joint='Head',map=null,phase=0,times=null){
   const mesh=batch(name,morph,joint,map);
   for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
     const u=i/n,v=times?times[j]:j/m;
     const k=mesh.point(func(u,v,i,j),u,1-(.09+phase+v*.82));
     if(i&&j)mesh.quad(k-n-2,k-n-1,k,k-1);
   }
   mesh.done();
 }
 const face=batch('Face',true);
 const across=[0,.047,.102,.169,.232,.298,.362,.425,.49,.554,.613,.674,.737,.796,.84,.903,.95,.985,1];
 const X=across.length-1;
 // Apertures remove actual faces. The innermost edge loops share the same
 // control points at the corners, including after simultaneous smile/blink.
 const rows=[];
 for(let j=0;j<profile.length;j++){
   const r=profile[j],y=r[0],row={};rows.push(row);
   for(let i=-X;i<=X;i++){
     const x=r[1]*across[abs(i)]*Math.sign(i);
     if(j>15&&j<19&&abs(i)>2&&abs(i)<14)continue;
     if(j>5&&j<9&&abs(i)<8)continue;
     const contour=max(clip((across[abs(i)]-.969)*32)*clip((78-y)/24),.93*bell(y-profile[0][0],1.9));
     row[i]={x,y,id:face.point([x,y,depth(x,y,r),skin(x,y).lerp(C(0x8d3923),contour)])};
   }
   if(!j)continue;
   for(let i=-X;i<X;i++){
     if(j>15&&j<=19&&((i>=2&&i<14)||(i>=-14&&i< -2)))continue;
     if(j>5&&j<=9&&i>=-8&&i<8)continue;
     face.quad(rows[j-1][i].id,rows[j-1][i+1].id,row[i+1].id,row[i].id);
   }
 }
 // Share the temple vertices with the back of the skull so that there is
 // no unlit seam at the jaw, even when the head turns against the collar.
 const rearSteps=6;
 let previous;
 for(let j=0;j<profile.length;j++){
   const [y,w,,back,side]=profile[j],arc=[rows[j][X].id];
   for(let i=1;i<rearSteps;i++){
     const angle=PI*i/rearSteps;
     const shade=C(0xffbe95).lerp(C(0xcd6849),.72*sin(angle));
     arc.push(face.point([w*cos(angle),y,mix(side,back,sin(angle)),shade]));
   }
   arc.push(rows[j][-X].id);
   if(previous)for(let i=0;i<rearSteps;i++)face.quad(previous[i],previous[i+1],arc[i+1],arc[i]);
   if(!j||j===profile.length-1){
     const center=face.point([0,y+(j?.3:-.35),side,j?0xc8763c:0xfca477]);
     const rim=[...Array.from({length:2*X},(_,i)=>rows[j][i-X].id),...arc.slice(0,-1)];
     for(let i=0;i<rim.length;i++)face.quad(center,rim[i],rim[(i+1)%rim.length],center,!!j);
   }
   previous=arc;
 }
 // Profile controls for each orbit.
 // Inner to outer corner in head space. The relaxed lower rim stays almost
 // straight near the iris, then turns up where it meets the upswept lashes.
 const orbit=t=>20.05+t*45.53;
 const canthus=t=>103.07+4.43*t;
 const lid=(t,top)=>canthus(t)+(top?
   11.82*pow(arch(t),.79)*(1+.14*(t-.48)):
   -7.56*pow(arch(t),.82)*(1+.73*(t-.51)));
 const seam=t=>canthus(t)-3.6*arch(t);
 const lift=t=>2.72*arch(t)**.86;
 // Recess the inner canthus so the far lash does not cross the bridge in profile.
 const dome=x=>depth(x,109)+.31+.44*bell(abs(x)-41,17)-1.52*bell(abs(x)-19,6.6);
 const shell=(x,y)=>dome(x)-.0057*(y-108)**2;
 const edge=(t,y)=>shell(orbit(t),y)+1.54;
 const close=(t,y)=>[0,seam(t)-y,edge(t,seam(t))-edge(t,y)+.66];
 const joy=t=>[0,lift(t),.21*arch(t)];
 function bridge(side,top,i,last,mid,from){
   const y=mid+(top?1:-1)*(i<2?i:i>last-2?last-i:2);
   const x=from+min(last-4,max(i-2,0));
   return rows[y][x*side];
 }
 for(const s of [-1,1]){
   const eye=batch('Cornea',false,'Head',jewel());
   const line=[];
   for(let j=0;j<=5;j++)for(let i=0;i<=20;i++){
     const t=i/20,x=s*orbit(t),y=mix(lid(t,false)-.9*arch(t),lid(t,true)+4.17*arch(t),j/5);
     const u=(s>0?.75:.25)+(x-s*40.94)/128;
     // The rim stays under the lids while the iris follows the gaze.
     const d=gazeReach/unit*sin(PI*t)**.5;
     const k=eye.point([x,y,shell(x,y),0xffffff],u,.5+(y-106.19)*6/256,[d,0,(shell(x+d,y)-shell(x-d,y))/2]);
     if(i&&j)eye.quad(k-22,k-21,k,k-1,s===-1);
   }
   eye.done();
   for(const top of [false,true]){
     const sign=top?1:-1,ring=[];
     for(let j=0;j<=5;j++)for(let i=0;i<=16;i++){
       const outer=bridge(s,top,i,16,17,2);
       const t=i/16,x=s*orbit(t),y=lid(t,top),z=edge(t,y);
       let k;
       if(j===5)k=outer.id;
       else if((i===0||i===16)&&top)k=line[2*j+Number(i===16)];
       else{
         const f=[0,.105,.25,.5,.76][j],xx=mix(x,outer.x,f),yy=mix(y,outer.y,f);
         const protrude=[0,.38,.14,-.12,-.1][j];
         const zz=depth(xx,yy)+(1-f)*(z-depth(x,y))+protrude;
         const c=skin(xx,yy).lerp(C(top?0xa34c37:0xd76147),[.78,.36,.09,.014,0][j]*pow(arch(t),.4));
         const b=close(t,y).map((d,a)=>(1-f)*(d+(a===2?.53*arch(t):0)));
         k=face.point([xx,yy,zz,c,b,joy(t).map(d=>d*(1-f))]);
         if(i===0||i===16)line[2*j+Number(i===16)]=k;
       }
       ring.push(k);
       if(i&&j){const n=ring.length-1;face.quad(ring[n-18],ring[n-17],ring[n],ring[n-1],s*sign<0)}
     }
     // The eyeliner follows the moving aperture. Give it a bevel along the ink.
     grid(20,2,(t,v,i,j)=>{
       const x=s*orbit(t),y=lid(t,top);
       const sweep=pow(arch(t),.51);
       const taper=1-.86*clip((t-.86)/.14)**2;
       const w=top?(.6+8.06*t**.54)*(.74+.64*sweep)*taper:.24+1.89*t*sweep;
       const tint=top?[0x170e09,0x25120c,0x432015][j]:[0xb8644d,0x723423,0x91452a][j];
       const off=sign*(v-.21)*w;
       return [x,y+off,edge(t,y)+.49+.43*sin(v*PI),tint,[0,seam(t)-y-.38*off,edge(t,seam(t))-edge(t,y)+.78],joy(t)];
     },'Lashes',true);
   }
   // Swept tips. A long triangular wing with shorter split hairs along it.
   for(const [t,dx,dy,w,top] of [[.82,16.31,2.45,9.38,1],[.43,3.38,8.64,1.93,1],[.58,5.13,10.75,2.3,1],[.72,6.96,10.53,3.22,1],[.84,10.52,7.39,4.03,1],[.91,6.77,-1.56,1.77,0],[.85,4.96,-2.34,1.51,0],[.78,4.03,-3.48,1.5,0],[.71,3.2,-2.96,1.31,0],[.64,2.33,-2.27,.98,0],[.56,1.77,-1.8,.68,0]]){
     grid(5,1,(u,v)=>{
       const x=orbit(t)+dx*u;
       const shift=(1-u)*w*(v-.24),rise=dy*u*(.39+.61*u)+(top?1:-1)*shift;
       const y=lid(t,top)+rise,z=edge(t,lid(t,top))+1.2+(dome(x)-dome(orbit(t)))*.58;
       // Fold the triangular root into the upper lash when the eye closes.
       const shut=seam(t)-lid(t,top)-dy*u*.74-(top?.81:0)*shift;
       return [s*x,y,z,top?0x2c110e:0x672b20,[0,shut,1.05],joy(t)];
     },'Lashes',true);
   }
   // Crease and eyebrow, with the amber hairs turning finer past the arch.
   for(const brow of [false,true]){
     grid(19,2,(u,v,i,j)=>{
       // Start the crease on exposed lid skin. Continuing it down the
       // tear duct would leave a disconnected speck beside the bridge.
       const t=brow?u:.16+.84*u;
       const x=16+(brow?50:41)*t;
       const y=brow?125.18+7.08*arch(u)**.81+5.65*u+1.25*s*(1-u)+(v-.4)*(6.57-2.34*u)*pow(arch(u),.32):
         106.73+9.5*t+12.21*pow(arch(t),.8)+(v-.5)*1.28*pow(arch(u),.57);
       const z=brow?depth(x,y)+1.24-.96*bell(u,.22):max(depth(x,y)+1.15,dome(x)+2.54)-.84*bell(t,.17);
       return [s*x,y,z,brow?[0x512317,0x76361e,0xb95e2f][j]:0x9b4226,brow?null:[0,-5*arch(t),.6],[0,(brow?3.2:1.2)*arch(t),.06]];
     },'Ink',true);
   }
 }
 // Smiling lifts the corners and the lower lid together. The pink inner lip,
 // teeth, tongue, and shadows live within a continuous opening in the cheeks.
 const curve=(u,happy,upper)=>{
   const q=2*u-1,w=1-q*q,x=q*(happy?26.28:24.79)+.88;
   const turn=happy?6.32*q*q+1.62*q**6:2.55*q*q+1.91*q**6;
   const y=46.58+1.05*turn+.43*q+.26*sin(q*PI*1.88)-.63*bell(q,.149)+(upper?1:-1)*w**(happy?.83:1)*(happy?4.71:.25);
   return [x,y,depth(x,y)+1.24*w-.51*q*q];
 };
 // Neutral ink stays thin over the lip seam even at long viewing distances.
 for(const top of [0,1]){
   grid(20,1,(t,v)=>{
     const a=curve(t,false,top),b=curve(t,true,top);
     const tip=bell(abs(2*t-1)-.946,.077);
     a[1]+=(v-.54)*(top?.74:-.63)*(pow(arch(t),.42)+2.17*tip);
     b[1]+=v*(top?.42:-.35)*pow(arch(t),.42);
     a[2]+=1.1+.16*tip;b[2]+=.86;
     return [...a,C(top?0x632218:0x893621).lerp(C(0x3e1710),tip),null,delta(a,b)];
   },'Lip',true);
 }
 const outerLip=[];
 for(const top of [false,true]){
   const ring=[];
   for(let j=0;j<=5;j++)for(let i=0;i<=20;i++){
     const u=i/20,outer=bridge(1,top,i,20,7,-8),q=2*u-1;
     let k;
     if(j===5)k=outer.id;
     else if((i===0||i===20)&&top)k=outerLip[2*j+Number(i===20)];
     else{
       const f=(top?[0,.092,.158,.186,.56]:[0,.103,.274,.324,.59])[j];
       function corner(happy){
         const p=curve(u,happy,top),x=mix(p[0],outer.x,f);
         const y=mix(p[1],outer.y,f)+(top?1:-1)*[0,.87,2.18,2.12,.7][j]*(1-q*q)+(top?1.17:0)*bell(abs(q)-.23,.17)*bell(j-2,1.36);
         return [x,y,depth(x,y)+(top?[1.24,2.22,1.53,1.27,.12]:[1.24,2.29,2.07,1.71,.2])[j]*(1-q*q)];
       }
       const a=corner(false),b=corner(true);
       const dye=top?[0xc86443,0xef835e,0xffa27c,0xffb791,0xffcaa5]:[0xe46f52,0xfa8a66,0xff9b74,0xffbc95,0xffcaa5];
       const blush=C(dye[j]).lerp(skin(a[0],a[1]),j===0?0:clip((abs(q)-.36)*2.32));
       k=face.point([...a,blush,null,delta(a,b)]);
       if(i===0||i===20)outerLip[2*j+Number(i===20)]=k;
     }
     ring.push(k);
     if(i&&j){const n=ring.length-1;face.quad(ring[n-22],ring[n-21],ring[n],ring[n-1],!top)}
   }
 }
 grid(20,5,(u,v,i,j)=>{
   const field=[0,.26,.42,.62,.86,1][j];
   function inside(happy){
     const p=blend(curve(u,happy,false),curve(u,happy,true),field);
     p[2]-=3.1*arch(u)*arch(field)*(happy?1:.12);return p;
   }
   const p=inside(false);
   return [...p,C([0x88312a,0xef785a,0xd95748,0x9a251a,0x60231a,0x4d1911][j]),null,delta(p,inside(true))];
 },'Mouth',true);
 grid(20,1,(u,v)=>{
   const t=.163+.674*u;
   const a=curve(t,false,true);
   // Keep teeth behind the inner lip until the smile opens.
   a[2]-=1.56;
   const b=blend(curve(t,true,true),curve(t,true,false),.03+(1-v)*.247*clip(9*min(u,1-u)));
   b[2]-=.23;
   return [...a,C(v?0xf6c7ad:0xffead5).lerp(C(0x9e503c),1-clip(5*min(u,1-u))),null,delta(a,b)];
 },'Smile',true);
 face.done();

 // A pair of reflected flecks on the bottom lip.
 for(const side of [-1,1])grid(6,1,(t,v)=>{
   const q=.5+side*.059+.039*(2*t-1),w=(v-.43)*arch(t);
   const p=curve(q,false,false),b=curve(q,true,false);
   p[2]+=1.52;p[1]+=-3.46+.93*w;b[2]+=1.54;b[1]+=-2.3+.69*w;
   return [...p,0xfff3ce,null,delta(p,b)];
 },'Gloss',true);
 // Nose, sun freckles, ears and the chased gold frame around the drop.
 for(const s of [-1,1]){
   for(let i=0;i<17;i++){
     const x=s*(6+((i*14.39+19*(s+2))%50)),y=84.95+7.74*sin(i*6.89+i*i*2.6+s)-abs(x)*.021;
     const r=.38+.18*sin(i*1.98+s)+.082*(i%3);
     const spot=batch('Freckles');
     const mid=spot.point([x,y,depth(x,y)+.55,0xe27b54]);
     for(let j=0;j<6;j++){
       const a=tau*j/6,l=x+r*cos(a),b=y+r*1.27*sin(a);
       spot.point([l,b,depth(l,b)+.56,0xf4976c]);
     }
     for(let j=0;j<6;j++)spot.quad(mid,j+1,1+(j+1)%6,mid);
     spot.done();
   }
   // Fine, irregular hatching under the outer lashes.
   for(const [a,b] of [[32,87.49],[37,88.88],[43,88.82],[48,90.41],[53,89.71],[57,91.29]])grid(3,1,(t,v)=>{
     const x=s*(a+1.91*t),y=b-2.44*t+1.04*v*arch(t);
     return [x,y,depth(x,y)+.62,0xe98a66];
   },'Freckles');
   grid(6,1,(t,v)=>{
     const x=5.06+t*4.47,y=65.42+arch(t)*(.93+v*.76);
     return [s*x,y,depth(x,y)+.93,0xda845b];
   },'Nose');
   // The concha is pressed back into the helix, with a raised antihelix.
   grid(15,7,(t,v,i,j)=>{
     const angle=t*tau,a=cos(angle),b=sin(angle),w=[0,.43,.57,.71,.76,.87,1,1.04][j];
     // Open the helix towards the side of the head. The lower lobe curls
     // inwards to meet the pin rather than presenting a flat rear rim.
     const inner=j<4?1:0;
     const u=13.3*a*w*(1+.19*b)+2.2*b*w-inner*(1.9-3.2*b*w);
     const d=[4.6,5.4,7.95,5.95,8.9,9,5,-6][j]+(j===2?1.1*a-.7*b:0);
     const x=84+.32*u+.948*d;
     const z=17.4-.948*u+.32*d-3.7*b*w;
     const tint=C([0x8c3e25,0xb55437,0xfca976,0xcf6741,0xffac80,0xffcf99,0xe29066,0xac583b][j]);
     if(inner)tint.lerp(C(0xffbb83),clip(-.55*b*w-.68*a*w)*.88);
     return [s*x,96.8+23.6*b*w-1.6*a*w-inner*2.2,z,tint];
   },'Ear');
   grid(8,3,(t,v,i,j)=>{
     const r=[.06,2.8,3.48,3.1][j];
     const u=r*cos(t*tau),d=[4,3.55,2.05,-3][j];
     return [s*(89.5+.71*u+.70*d),76.9+r*sin(t*tau),23.6-.70*u+.71*d,[0xffffc0,0xffb531,0xa34a15,0x5d1d16][j]];
   },'Stud');
   grid(6,2,(t,v)=>[s*(89.4+v*1.1+1.24*cos(t*tau)),75.6-v*11,24.4+1.21*sin(t*tau),0xffb834],'Link');
   const stone=(t,v,i,j)=>{
     const r=[.14,3.3,6.53,5.45,3.78,.1][j],h=[66.3,61.4,50.1,44.6,42,38.7][j];
     const ang=t*tau,c=C([0x03282e,0x064749,0x027874,0x0ebea3,0x166b68,0x084141][j]);
     if(i===(s===1?3:2)&&j===2)c.set(0xfff9db);
     return [s*(90.5+r*cos(ang)),h,24+r*1.08*sin(ang),c];
   };
   grid(10,5,stone,'Gem');
   for(const e of [-1,1])grid(5,5,(t,v,i,j)=>{
     const [x,y]=stone(e===1?0:.5,v,i,j),a=t*tau;
     const radial=s*x-90.5+e*(.37+1.12*cos(a));
     return [s*(90.5+.80*radial),y+(1-2*v)*.85,24+1.22*sin(a)-.63*radial,C(0xf3a22c).lerp(C(0x752b0b),clip(-sin(a)+.2))];
   },'Bezel');
 }
 // Painted shadow and highlight stay on the nose profile as the viewer
 // rotates. A narrow band marks the shadow edge as in the design.
 grid(8,2,(t,v)=>{
   const y=63.32+24.26*t,x=2.38-5.24*t-arch(t)**.76*(1.13+v*(8.12-3.65*t));
   return [x,y,depth(x,y)+.94,C(0xdf805d).lerp(C(0xf3a97c),v)];
 },'Nose');
 grid(7,1,(t,v)=>{const x=2.91+3.21*t,y=76.3-3.53*t+v*3.03*arch(t);return [x,y,depth(x,y)+.95,0xffefc7]},'Nose');
 coiffure({grid,C,ball});
}
