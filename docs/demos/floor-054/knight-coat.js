// MIT · ai_assisted: true · human_reviewed: true
// Zhou's travelling gambeson. Pattern coordinates reference the painted turnaround,
// with seams placed independently on the front, back and lining of each panel.
import * as T from 'three';
import {brocade} from './knight-brocade.js';

const {PI,sin,cos,abs,max,min,sqrt,exp}=Math;
const sat=v=>max(0,min(1,v));
const mix=(a,b,t)=>a+t*(b-a);
const fade=(a,b,t)=>{const u=sat((t-a)/(b-a));return u*u*(3-2*u)};
const ramp=(table,t)=>{
  let i=1;
  while(i<table.length-1&&table[i][0]<t)i++;
  const l=table[i-1],r=table[i],f=sat((t-l[0])/(r[0]-l[0]));
  return l.map((a,k)=>mix(a,r[k],f));
};
const py=p=>1.819-.0019*p;
const upperWeights=(x,y)=>{
  const chest=fade(1.068,1.251,y), hip=fade(1.08,.942,y);
  return {Chest:chest,Spine:1-hip-chest,Hips:hip};
};
const hemWeights=(x,y,z)=>{
  const leg=.984*fade(.995,.8,y)*fade(.0,.043,abs(x));
  return {Hips:1-leg,[x<0?'RightUpLeg':'LeftUpLeg']:leg};
};

// Pixel profile from shoulder to waist. Front and back depths intentionally
// differ; the yoke broadens above the armpit and tapers under the belt.
const jacket=[
 // sheet y, width radius, front, back, usable x on front & back.
 [197,.098,.067,.075,195,292,864,967],
 [206,.136,.072,.081,185,294,855,978],
 [214,.164,.079,.086,174,290,856,983],
 [236,.172,.088,.097,182,291,861,984],
 [254,.166,.108,.101,184,294,862,983],
 [268,.158,.124,.103,180,305,855,979],
 [286,.155,.130,.100,177,309,851,976],
 [299,.151,.122,.097,178,308,848,975],
 [314,.146,.105,.094,179,307,847,974],
 [336,.135,.092,.091,187,302,851,969],
 [355,.126,.084,.086,193,295,858,963],
 [365,.127,.085,.088,191,296,858,963],
 [373,.133,.090,.091,189,300,855,965],
 [380,.125,.082,.083,193,297,854,964],
 [392,.123,.080,.084,195,298,856,963],
 [411,.13,.081,.09,197,304,860,964]
];
function ground(p,t,side){
  const [,rx,f,b,ll,rr,lb,rb]=ramp(jacket,p);
  const d=t,u=sqrt(max(0,1-d*d));
  const fullness=exp(-(((p-284)/33)**2));
  let z=side*(side>0?f:b)*u;
  if(side>0) z+=fullness*(.007*sin(PI*abs(t))-.008*exp(-((t/.25)**2)))*u;
  const left=side>0?ll:lb,right=side>0?rr:rb;
  const cx=side>0?247.5:915.5;
  const tx=mix(cx,side*t<0?left:right,abs(t));
  return [rx*d,py(p),z,tx,p,.71+.29*u];
}

export function coat(add,atlas){
 const woven=new T.MeshBasicMaterial({map:brocade(),vertexColors:true,side:T.DoubleSide});
 const painted=new T.MeshBasicMaterial({map:atlas,vertexColors:true,side:T.DoubleSide});
 const plain=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
 const hue=(hex,k=1)=>new T.Color(hex).multiplyScalar(k);
 // A panel returns position in bind space, two atlas coordinates, and
 // optional linear occlusion. Pure vertex colors use null UV coordinates.
 function cloth(name,bone,cols,rows,profile,flip=false,trim=false){
   const xyz=[],uv=[],color=[],indices=[];
   let map;
   for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
     const [x,y,z,tx,ty,c=1]=profile(i/cols,j/rows,i,j);
     map=tx!=null;
     // Grade the gambeson, crossbelt and pouches together at their seams.
     const scale=.935-.094*fade(1.12,1.33,y)+.159*fade(1.38,1.455,y);
     xyz.push(x*scale,y,z);uv.push((tx??0)/(trim?2048:1536),1-(ty??0)/1024);
     if(c?.isColor)color.push(c.r,c.g,c.b);else color.push(c,c,c);
     if(i&&j){
       const d=j*(cols+1)+i,c=d-1,b=c-cols,a=b-1;
       if(flip)indices.push(a,b,c,b,d,c);
       else indices.push(a,c,b,b,c,d);
     }
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
   g.setAttribute('color',new T.Float32BufferAttribute(color,3));
   g.setIndex(indices);g.computeVertexNormals();
   add(g,trim?woven:map?painted:plain,bone,name);
 }

 // The baldric crosses the same shoulder at front and rear. The leather
 // and its brass keeper stand proud of the quilted material beneath.
 for(const side of [1,-1]){
   cloth('Gambeson',upperWeights,10,jacket.length-1,(u,v,i,j)=>{
     const t=sin((u-.5)*PI);
     const top=(side>0?266:270)-45*abs(t);
     const row=jacket[j][0];
     const p=row<299?mix(top,299,(row-197)/102):row;
     const [x,y,z,,,shade]=ground(p,t,side);
     const shadePoint=1.296+.088*abs(t);
     const occlusion=.46+.54*fade(.002,.026,shadePoint-y);
     return [x,y,z,1771+250*t,540+456*(p-217)/194,shade*occlusion];
   },side<0,true);
   const strap=side>0?[
     [224,183,190],[225,178,199],[236,185,208],[251,193,221],
     [254,195,224],[269,197,235],[283,209,238],[296,220,245],
     [314,232,258],[336,248,273],[355,261,284],[373,272,293],[389,277,297]
   ]:[
     [226,958,974],[227,957,982],[236,951,981],[255,942,968],
     [268,933,957],[286,918,944],[299,909,935],[314,899,925],
     [336,883,909],[355,872,895],[373,865,886],[389,862,883]
   ];
   cloth('Crossbelt',upperWeights,4,strap.length-1,(u,v,i,j)=>{
     const [p,tx0,tx1]=strap[j],cx=side>0?247.5:915.5;
     const [,,,,ll,rr,lb,rb]=ramp(jacket,p);
     const x0=side>0?ll:lb,x1=side>0?rr:rb;
     const tx=max(x0,min(x1,mix(tx0,tx1,[0,.12,.5,.88,1][i])));
     const t=side*(tx-cx)/(tx<cx?cx-x0:x1-cx);
     const [x,y,z]=ground(p,t,side);
     const lift=[-.001,.005,.006,.005,-.001][i]+(j===5&&side>0?.003:0)
       +.008*fade(341,368,p)-.018*fade(374,389,p)-.021*fade(244,228,p);
     const width=[0,.12,.5,.88,1][i];
     const length=(p-224)/165;
     const skew=(width-.5)*98*fade(0,.18,length)*fade(1,.8,length);
     const along=side>0?1000*length+skew:320+680*length;
     return [x+t*lift,y,z+side*sqrt(max(0,1-t*t))*lift,1036+along,366+140*width,(i===0||i===4?.65:1)];
   },false,true);
 }
 // Neck, open standing collar and fine piping along its edges.
 const neck=[
  [1.543,.048,.05,-.002,.67],[1.476,.044,.048,-.002,.64],
  [1.448,.044,.046,-.002,.90],[1.416,.048,.049,-.003,.96],
  [1.393,.062,.056,-.005,.82],[1.368,.088,.065,-.005,.62]
 ];
 cloth('Neck',(x,y)=>{const h=fade(1.45,1.51,y);return {Head:h,Neck:1-h}},12,neck.length-1,(u,v,i,j)=>{
   const a=(u-.5)*2*PI,[y,w,d,z,k]=neck[j];
   return [w*sin(a),y,z+d*cos(a),null,null,hue(0xbf714b,k*(.94+.06*cos(a)))];
 });
 const collar=[
  [1.446,.056,.061,.25,0x35242c],[1.45,.059,.064,.26,0xe4a75a],
  [1.446,.061,.066,.26,0xd59b59],[1.442,.061,.065,.26,0x242235],
  [1.402,.057,.062,.13,0x262537],[1.369,.076,.08,.06,0x121425]
 ];
 cloth('Standing collar','Neck',14,collar.length-1,(u,v,i,j)=>{
   const [y,w,d,opening,h]=collar[j];
   const a=opening+(2*PI-2*opening)*u;
   return [sin(a)*w,y-.015*cos(a),cos(a)*d,null,null,hue(h,.83+.17*cos(a))];
 });
 for (const side of [1,-1]){
   cloth('Standing collar piping','Neck',1,collar.length-1,(u,v,i,j)=>{
     const [y,w,d,a]=collar[j];
     const angle=(a+.061*u)*side;
     return [sin(angle)*(w+.001),y-.015*cos(angle),cos(angle)*(d+.001),null,null,hue(0xd49353)];
   },side<0);
 }
 // Separate bias-cut scarf with layered rolls around the nape, and a
 // narrow v-shaped point at the front. Roll the UV seam behind the neck.
 const folds=[
  [.052,.059,1.406,1.414,1.415,0,.61],
  [.071,.080,1.409,1.428,1.42,.07,.98],
  [.092,.092,1.397,1.43,1.418,.22,1.03],
  [.096,.099,1.386,1.421,1.409,.32,.94],
  [.099,.097,1.383,1.418,1.404,.36,.73],
  [.109,.112,1.367,1.414,1.394,.48,1],
  [.117,.119,1.357,1.409,1.38,.57,.96],
  [.128,.123,1.347,1.415,1.371,.64,.84],
  [.14,.135,1.323,1.409,1.34,.85,1.02],
  [.157,.141,1.30,1.395,1.29,.99,.94],
  [.153,.139,1.299,1.39,1.288,1,.58],
  [.118,.094,1.299,1.367,1.287,1,.36]
 ];
 cloth('Saffron scarf','Chest',22,folds.length-1,(u,v,i,j)=>{
   const a=(u-.5)*2*PI,s=sin(a),c=cos(a);
   const [w,d,front,side,back,h,k]=folds[j];
   const t=abs(s),slope=fade(0,.8,h);
   const depth=c>0?d:(j===11?.086:mix(.068,.127,h));
   const x=w*s,z=c*depth*(1+.012*s*sin(h*PI));
   const y=mix(c>0?front:back,side,mix(t*t,t,.55*slope))
     +.012*s*c*sin(h*PI)+.007*s*c*slope+.004*sin(5*a+h*3)*slope;
   return [x,y,z,24+1460*u,540+(j===11?472:j===10?463:h*460),k*(.94+.06*c)];
 },false,true);
 // Keep the shoulder seams closed during a wave.
 cloth('Shoulder yoke','Chest',10,4,(u,v,i,j)=>{
   const a=u*PI*2;
   const [w,d,y]=[[.049,.05,1.399],[.099,.08,1.382],[.142,.083,1.387],[.17,.084,1.384],[.163,.084,1.335]][j];
   return [w*sin(a),y,d*cos(a),null,null,hue(0x582b2b)];
 });
 // Four separately cut tails. The inside edges open over the thighs.
 // The centre-back seam splits below the embroidered whale tail.
 for (const s of [-1,1])for(const front of [1,-1]){
   const rear=front===-1;
   const a1=[0,.063,.17,.29,.42,.555,.70,.852,1];
   const a2=[0,.132,.26,.396,.574,.788,.940,.985,1];
   function shape(i,j){
     const angle=a1[i]*PI/2;
     const t=sin(angle),v=a2[j];
     const w=ramp([[0,.13],[.235,.164],[.37,.178],[.54,.182],[1,.193]],v)[1];
     const d=ramp([[0,.087],[.235,.114],[.37,.121],[.54,.125],[1,.128]],v)[1];
     const inside=rear?.012*fade(.8,1,v):.047*v**1.3;
     const x=s*mix(inside,w,t),z=front*d*cos(angle)*(1+.07*sin(angle*5)*v) +
       (rear?-.025:.021)*sin(PI*t)**2*v;
     const low=mix(rear?.591:.624,.699,t);
     const y=mix(1.058,low,v);
     // Each side of the front slit follows the original gilt embroidery.
     const px=mix(rear?403:409,(rear?642:624)-(rear?42:29)*t,v);
     const edge=rear?max(0,px-600)*.16:(px-407)*.107;
     const half=rear?mix(58,80.5,v):mix(62,87.5,v);
     let tx=(rear?916.5:247)+front*s*mix(edge+1,half,t);
     let ty=px;
     if (t>.51 && px<476) {
       ty=476+(476-px)*(rear?.62:1.27);
       tx=(rear?916:247)+front*s*mix(0,70,t);
     }
     const ao=.94-.20*(1-cos(angle))-.18*(1-fade(.04,.32,v))*t;
     return [x,y,z,tx,ty,ao];
   }
   cloth('Riding skirt',hemWeights,a1.length-1,a2.length-1,
     (u,v,i,j)=>shape(i,j),s!==front);
   cloth('Lining',hemWeights,a1.length-1,5,(u,v,i,j)=>{
     const [x,y,z]=shape(i,[0,2,3,4,5,8][j]);
     return [x*.989,y+.0015,z*.968,null,null,hue(0x461c22,.58+.34*v)];
   },s===front);
   if(!rear){
     cloth('Side piping',hemWeights,5,a2.length-1,(u,v,i,j)=>{
       const [x,y]=shape(a1.length-1,j);
       const k=[-.010,-.007,-.005,.005,.007,.010][i];
       return [x+s*(abs(k)>.009?-.002:.001),y-.24*abs(k),k,null,null,
         hue([0x532326,0x844b2e,0xde9b4b,0xcc8437,0x74352a,0x471a20][i])];
     },s===1);
   }
   cloth('Leather lining',hemWeights,a1.length-1,1,(u,v,i,j)=>{
     const [x,y,z]=shape(i,a2.length-1);
     return [x*(1-.011*v),y+.0015*v,z*(1-.032*v),null,null,hue(0x402330)];
   },s===front);
 }

 const belt=[
  [379,.126,.087,.50],[382,.137,.095,.88],[386,.139,.097,.96],
  [403,.145,.099,1],[408,.146,.099,.85],[411,.133,.087,.40]
 ];
 for(const side of [1,-1]){
   cloth('Girdle',upperWeights,10,belt.length-1,(u,v,i,j)=>{
     const a=(u-.5)*PI,[p,w,d,shade]=belt[j];
     return [w*sin(a),py(p),side*d*cos(a),side>0?229-38*abs(sin(a)):911-54*sin(a),side>0?max(383,min(p,406)):p,shade];
   },side<0);
 }
 const clasp=[
  [378,.034,.09],[380,.041,.105],[384,.043,.109],[407,.043,.109],
  [411,.038,.105],[413,.033,.097]
 ];
 cloth('Brass buckle',upperWeights,6,clasp.length-1,(u,v,i,j)=>{
   const [p,w,z]=clasp[j];
   const s=[-1,-.92,-.74,0,.74,.92,1][i];
   return [s*w,py(p),z-.011*abs(s)**9,249+s*18.9,p,i===0||i===6?.66:1];
 });

 // Curved satchels set on the turns of the belt above the femurs.
 for(const s of [-1,1]){
   const ribs=[
    [404,.001,.001,.5],[407,.042,.022,.79],[411,.052,.032,.93],[415,.056,.035,1],
    [431,.058,.038,1],[439,.057,.036,.85],
    [454,.056,.034,.93],[462,.040,.021,.63],
    [462,.001,.001,.42]
   ];
   const keeper=[[376,.107,.078,.48],[381,.144,.101,.93],[391,.149,.104,.98],
      [405,.161,.131,.92],[414,.167,.139,.81],[420,.151,.121,.73]];
   cloth('Pouch strap',upperWeights,6,keeper.length-1,(u,v,i,j)=>{
     const [pyx,w,d,occ]=keeper[j];
     const a=.817+.252*[-.5,0,.5,.5,0,-.5,-.5][i];
     const depth=[0,0,0,.008,.008,.008,0][i];
     const x=s*(w-depth)*sin(a),z=(d-depth)*cos(a);
     return [x,py(pyx),z,296+58*(a-.817),min(407,max(384,pyx)),i>2?occ*.54:occ];
   },s<0);
   for(const outside of [1,-1]){
     cloth('Belt pouch',hemWeights,6,ribs.length-1,(u,v,i,j)=>{
       const [p,w,d,occl]=ribs[j],a=(u-.5)*PI;
       const center=mix(.110,.132,fade(0,.78,v)),side=w*sin(a),rise=d*cos(a)*outside;
       const x=s*(center+.69*side+.723*rise),z=mix(.081,.105,fade(0,.75,v))-.723*side+.69*rise;
       const tex=outside>0?188-21*sin(a):186+19*sin(a);
       return [x,py(p),z,tex,min(456,max(415,p)),occl*(.90+.10*cos(a))];
     },s!==outside);
   }
 }
}
