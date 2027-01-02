// MIT · ai_assisted: true · human_reviewed: true
import * as T from 'three';
import {gripSpecs} from './knight-hands.js';
// The hammered face and painted gilt are from the approved turnaround.
// Preserve the notch in the outline, the rim is a rolled metal section.
export function shield(add,atlas){
 const contour=[[1324,290],[1277,295],[1251,322],[1264,299],[1213,319],[1172,338],[1176,417],[1175,423],[1181,483],[1196,559],[1225,636],[1254,689],[1295,751],[1324,791],[1361,749],[1398,690],[1430,625],[1455,546],[1467,455],[1473,338],[1437,321],[1373,299]];
 const p=[],uv=[],c=[],idx=[];
 const N=contour.length;
 for(const [i,[r,d,b]] of [[.001,0,1],[.30,0,1],[.60,0,1],[.88,0,1],[.94,2,1],[.975,3,1],[.992,1,.82],[1,-2,.46],[1,-13,.38],[.994,-18,.3]].entries()){
  for(let j=0;j<N;j++){
   let [x,y]=contour[j];x=(x-1323)*r;y=(y-541)*r;
   p.push(.333+x*.00174,.822-y*.00174,.221+d*.00174-.052*(x/152)**2);
   uv.push((1323+x*.966)/1536,1-(541+y*.97)/1024);c.push(b,b,b);
   const a=N*i+j,k=N*i+(j+1)%N;
   if(i)idx.push(a-N,a,k,k,k-N,a-N);
  }
 }
 function layer(pp,cc,indices,tex){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pp,3));g.setAttribute('color',new T.Float32BufferAttribute(cc,3));g.setIndex(indices);
  if(tex)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  add(g,new T.MeshBasicMaterial({map:tex?atlas:null,side:T.DoubleSide,vertexColors:true}),'ShieldMount','Escutcheon');
 }
 layer(p,c,idx,true);
 const back=p.slice();for(let i=2;i<back.length;i+=3)back[i]-=i<7*N*3?.031:i<8*N*3?.026:i<9*N*3?.008:0;
 // Dark oxhide with radial tooling and a hammered band under the rolled rim.
 const inner=[], hide=[0x412323,0x633627,0x4a2625,0x754332,0x301622,
   0x9e6340,0xe0a557,0x875331,0x463030,0x291d22];
 for(let i=0;i<back.length/3;i++){
   const k=Math.floor(i/N),l=i%N;
   const colour=new T.Color(hide[k]).multiplyScalar(.88+.12*Math.cos(l*1.7)+.12*Math.sin(l*.88));
   inner.push(...colour.toArray());
 }
 layer(back,inner,idx.slice().reverse(),false);
 function block(geo,x,y,z,col,joint){
   geo.translate(x,y,z);
   add(geo,new T.MeshBasicMaterial({color:col}),joint,'Handle');
 }
 // The grip is fixed relative to the palm. The front socket swivels
 // independently, so aiming the shield cannot twist the bar through the hand.
 const {radius,half}=gripSpecs, bx=.258+gripSpecs.x, by=.868+gripSpecs.y;
 block(new T.CylinderGeometry(radius,radius,2*half,10,1,true).rotateX(Math.PI/2),bx,by,.035,0x56323a,'LeftHand');
 // Spun ferrules with recessed end caps, a short swivel and a broad
 // bolted foot. The foot sits against the concave side of the shield.
 const lathe=(r1,r2,z1,z2,color,joint='ShieldMount',n=12,cap=false)=>{
   const shaft=new T.CylinderGeometry(r2,r1,z2-z1,n,1,!cap);
   block(shaft.rotateX(Math.PI/2),bx,by,(z1+z2)/2,color,joint);
 };
 for(const z of [.035-half,.035+half]){
   lathe(.016,.018,z-.003,z+.005,0xc88b49,'LeftHand',12,true);
 }
 const end=.035-half;
 lathe(.010,.014,end-.008,end-.0028,0x744436,'LeftHand',12,true);
 lathe(.004,.007,end-.010,end-.0078,0xe6b563,'LeftHand',8,true);
 lathe(.020,.024,.098,.119,0x493133);
 lathe(.021,.024,.119,.159,0x865336);
 lathe(.026,.035,.159,.166,0xc28340);
 lathe(.035,.056,.166,.174,0x54403e);
 lathe(.056,.061,.174,.195,0x90613d);
 for(const [dx,dy] of [[.044,0],[-.044,0],[0,.044],[0,-.044]]){
   const screw=new T.CylinderGeometry(.006,.008,.008,5).rotateX(Math.PI/2);
   block(screw,bx+dx,by+dy,.168,0xe3ad63,'ShieldMount');
 }
 // Use the exact same UVs for the raised cabochon, so that its painted
 // specular, gold bezel and shadow continue seamlessly into the metal.
 const stone=new T.SphereGeometry(1,14,5,0,2*Math.PI,0,Math.PI*.5);
 stone.rotateX(Math.PI/2);
 stone.scale(.035,.035,.016);stone.translate(.333,.905,.221);
 const a=stone.attributes.position;
 for(let i=0;i<a.count;i++)stone.attributes.uv.setXY(i,
   (1323+(a.getX(i)-.333)*.966/.00174)/1536,1-(541-(a.getY(i)-.822)*.97/.00174)/1024);
 add(stone,new T.MeshBasicMaterial({map:atlas}),'ShieldMount','Turquoise');
}
