// MIT · ai_assisted: true · human_reviewed: true
// Rain's travel clothes. Hand-drafted laurel, enamel, tucks and leatherwork.
// All measurements here refer to flat pattern pieces, in atlas pixels.
import * as T from 'three';
export const panels={
  mantle:[10,10,1090,404],gilet:[1120,10,916,616],
  coat:[10,438,790,465],turn:[820,438,280,465],
  sleeves:[1120,650,484,534],bag:[1624,650,412,402],
  belt:[1624,1072,412,112],skirt:[10,926,1090,259],
  boot:[10,1208,675,828],bracer:[709,1208,510,444],shirt:[1240,1208,423,450],
  gorget:[1682,1208,354,448],shoe:[709,1676,740,360],hose:[1470,1676,566,360]
};
let atlas;
export function clothAtlas(){
 if(atlas)return atlas;
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=2048;
 const g=canvas.getContext('2d',{alpha:false});
 const tau=2*Math.PI, {sin,cos}=Math;
 const night='#16171c',dark='#4a2c24',honey='#edb455',wax='#ffe8a9',cream='#ffefdb';
 const jade=['#162f36','#22464a','#2d5759','#21474e','#1a3940','#254d51','#1c3c42'];
 const brown=['#381e19','#5d3426','#824e38','#613828','#a1613f','#4d2922','#381e19'];
 const silk=['#ae8576','#efd0b3','#fff1df','#f3d8bf','#fff9ed','#b58878'];
 const navy=['#191828','#303049','#413e51','#25253c','#171827','#33314b','#17182b'];
 function ramp(x,y,a,b,list){
   const r=g.createLinearGradient(x,y,a,b);list.forEach((c,i)=>r.addColorStop(i/(list.length-1),c));return r;
 }
 const sweep=(w,list)=>ramp(0,0,w,0,list);
 const down=(h,list)=>ramp(0,0,0,h,list);
 function line(d,c,n){g.strokeStyle=c;g.lineWidth=n;g.stroke(new Path2D(d))}
 function fill(d,c){g.fillStyle=c;g.fill(new Path2D(d))}
 function disk(x,y,w,h,c){g.beginPath();g.ellipse(x,y,w,h,0,0,tau);g.fillStyle=c;g.fill()}
 function local(x,y,rot,scale,fn){
   g.save();g.translate(x,y);g.rotate(rot);g.scale(scale,scale);fn();g.restore();
 }
 function panel(key,shade,fn){
   const [x,y,w,h]=panels[key];
   g.save();g.translate(x,y);
   g.beginPath();g.rect(-8,-8,w+16,h+16);g.clip();
   g.fillStyle=Array.isArray(shade)?sweep(w,shade):shade;g.fillRect(-8,-8,w+16,h+16);
   g.lineCap='round';g.lineJoin='round';fn(w,h);g.restore();
 }
 function gold(d,w=10){
   line(d,'#251a19',w+6);line(d,'#915124',w+2);line(d,honey,w);
   g.save();g.translate(-1,-1.5);line(d,wax,w*.32);g.restore();
 }
 function leaf(x,y,direction,size=1){
   local(x,y,direction,size,()=>{
     const shape='M0 1 Q-17 -26 -4 -42 Q0 -46 1 -54 C13 -34 23 -24 0 1Z';
     line(shape,dark,3.5);fill(shape,ramp(1,-52,0,0,['#fff3b5','#edb961','#b96627']));
     fill('M0 0 Q7 -28 1 -54 Q19 -20 0 0','#ffe6a0');
     line('M0 0 Q5 -20 2 -37','#a96a32',1.6);
   });
 }
 function daisy(x,y,r,rotation=0){
   local(x,y,rotation,r/40,()=>{
     disk(0,3,34,33,'#130d164d');
     for(let i=0;i<5;i++)local(0,0,i*tau/5,1+.053*sin(i*9),()=>{
       const petal='M0 -4 C-23 -15 -18 -43 -4 -39 Q0 -38 2 -41 C17 -43 21 -16 0 -4';
       line(petal,'#593628',3.7);fill(petal,down(-42,['#d6a96c','#fce8c9','#fffdf1']));
       line('M0 -7 Q-4 -12 -4 -24','#d7ab87',1.6);
       line('M3 -12 L5 -17','#e5bb83',1.4);
     });
     disk(0,0,10,10,dark);disk(0,0,8.6,8.6,'#e69628');disk(-2,-3,5,4,wax);
     for(let k=0;k<8;k++)disk(12*sin(k*tau/8),12*cos(k*tau/8),1.9,2.1,honey);
   });
 }
 function vine(x,y,angle,s=1,flower=true){
   local(x,y,angle,s,()=>{
     gold('M0 0 Q-20 -60 6 -112 Q19 -145 12 -184',4);
     leaf(-5,-29,-.98,.98);leaf(-5,-55,.69,.93);leaf(3,-102,-.5,.84);
     leaf(11,-127,.89,.93);leaf(15,-152,-.94,.79);leaf(13,-178,.08,.87);
     if(flower)daisy(-3,-74,35,.49);
   });
 }
 function button(x,y,w,h){
   disk(x+2,y+3,w+3,h+3,'#34191593');disk(x,y,w+1,h+1,dark);
   disk(x,y,w,h,'#a75622');disk(x-1,y-1,w*.81,h*.82,'#eba246');
   disk(x-2,y-3,w*.63,h*.43,wax);disk(x-3,y-4,w*.23,h*.14,'#fff');
 }
 function stitch(d,c='#e3ad79'){
   g.save();g.setLineDash([6,5]);line(d,c,1.6);g.restore();
 }
 function pleat(w,h,n,highlight,shade){
   const step=w/n;
   for(let i=0;i<n;i++){
     const x=(i+.3)*step,p=x+.27*step*Math.cos(4*i);
     fill('M'+x+' 0 Q'+p+' '+h*.63+' '+(x-step*.13)+' '+h+' L'+(x+step*.29)+' '+h+' Z',shade);
     fill('M'+x+' 0 Q'+p+' '+h*.66+' '+(x-step*.14)+' '+h+' L'+(x-step*.34)+' '+h+' Z',highlight);
   }
 }
 panel('mantle',jade,(w,h)=>{
   pleat(w,h,10,'#75d0b712','#08162536');
   gold('M10 -4 L10 393 L1110 393',20);
   vine(70,139,2.89,.76);vine(52,337,1.23,.86);vine(280,273,-1.38,.81);
   daisy(180,285,36);
   vine(296,345,.63,1.02);vine(303,338,1.27,.86);daisy(327,332,39,-.3);
   vine(835,361,-1.38,1.04);vine(833,358,-.66,.61);daisy(839,355,22);
   vine(1087,364,-.32,1.12,false);
   gold('M859 360 Q951 337 1089 367',3);
   leaf(915,348,-.96,.71);leaf(981,350,-1.04,.85);leaf(951,351,-2,.62);
 });
 panel('gilet',jade,(w,h)=>{
   pleat(w,h,13,'#66afab1c','#00000023');
   for(const s of [1,-1]){
     g.save();g.translate(w/2,0);g.scale(s,1);
     gold('M366 -8 Q341 244 387 628',7);
     gold('M185 -9 C180 242 128 245 109 640',6);
     gold('M35 639 Q58 465 120 383',4);
     vine(83,581,.32,.7);vine(66,466,.93,.52,false);
     daisy(117,438,25);
     g.restore();
   }
   button(w*.5,544,19,15);
 });
 panel('shirt',silk,(w,h)=>{
   for(const s of [1,-1]){
     g.save();g.translate(w*.5,0);g.scale(s,1);
     line('M19 -6 C16 155 22 275 18 453','#93644e',3);
     line('M13 -6 C11 155 15 275 12 453',cream,6);
     line('M72 0 Q52 243 58 451','#b9835f',1.5);
     vine(140,284,-.08,.71,false);
     gold('M150 473 Q208 119 198 -5',13);
     g.restore();
   }
   for(let i=0;i<4;i++)button(w*.5,80+91*i,11,11);
 });
 panel('gorget',silk,(w,h)=>{
   line('M175 0 V448','#764930',5);
   for(const s of [-1,1])vine(177+s*9,274,s*.25,.93,false);
   gold('M0 15 L354 15',4);
 });
 panel('coat',jade,(w,h)=>{
   pleat(w,h,8,'#79d5bf15','#010d1c36');
   gold('M11 -4 V454 H798',14);
   vine(74,428,.55,1);vine(135,404,.94,.81);
   daisy(183,345,24,.15);
   vine(710,423,-.71,1);vine(702,423,-1.28,.75);
   gold('M569 0 L671 461',7);daisy(594,278,31);
   gold('M596 280 Q537 330 545 400',3);leaf(549,348,-1.25,.83);leaf(558,326,.62,.62);
 });
 panel('turn',jade,(w,h)=>{
   gold('M10 -5 V453 H270 V-7',16);
   vine(75,417,.31,1.32);vine(116,408,1.07,.68,false);
 });
 panel('skirt',navy,(w,h)=>{
   for(let i=0;i<16;i++){
     const x=w*i/16;
     line('M'+x+' -1 v266','#110e21',3);
     g.fillStyle=down(h,['#060614b3','#0b081318']);g.fillRect(x,0,w/16,261);
   }
   gold('M-4 232 H1099',5);
 });
 panel('sleeves',silk,(w,h)=>{
   for(let i=0;i<10;i++){
     const x=(i+.3)*w/10;
     local(x,530,0,1,()=>{
       fill('M-8 0 Q-12 -73 22 -176 C5 -119 24 -67 5 0Z','#9254416e');
       fill('M8 -2 Q-8 -94 22 -176 Q3 -92 23 -53Z','#fff8e9a6');
       fill('M-17 -536 C-18 -426 26 -300 0 -201 Q21 -319 12 -536Z','#774a3659');
     });
   }
 });
 panel('bag',brown,(w,h)=>{
   const edge='M32 -4 L26 338 Q26 373 68 375 L354 375 Q390 367 388 344 L379 -3';
   line(edge,'#32150f',17);line(edge,'#9e5f39',6);stitch(edge);
   const flap='M23 -8 L31 155 Q36 173 63 187 Q206 239 353 187 Q378 179 379 158 L392 -8';
   line(flap,'#210f12',22);fill(flap,down(215,['#3b1e1a','#86513a','#673622']));
   line(flap,'#b07b51',7);stitch(flap);
   line('M205 142 L205 296','#341610',64);line('M205 142 L205 296','#865135',55);
   button(204,278,10,11);
 });
 panel('belt',down(106,brown),()=>{
   for(const y of [18,90])stitch('M0 '+y+' H410');
   for(let i=0;i<4;i++){disk(49+i*104,56,3.5,8,'#d39859');disk(49+i*104,54,3,8,'#2b1717')}
   for(const x of [168,249]){
     line('M'+x+' 0 V115','#39191a',14);
     line('M'+x+' 0 V115','#70402a',11);
     line('M'+(x-3)+' 2 V113','#ad7152',2);
     stitch('M'+(x+2)+' 0 V111');
   }
 });
 panel('bracer',navy,(w,h)=>{
   gold('M-6 26 H519 M-5 408 H521',31);
   for(const x of [63,220,387])vine(x,370,.125,1.24,false);
 });
 panel('boot',brown,(w,h)=>{
   g.fillStyle=sweep(w,jade);g.fillRect(-7,-7,w+15,164);
   gold('M-7 150 H683',12);
   vine(289,139,-.84,.82,false);vine(386,139,.84,.82,false);
   fill('M337 149 L374 200 L403 844 H269 L300 200Z','#361c19');
   gold('M337 123 L303 156 M337 123 L371 156',6);
   for(const s of [-1,1]){
     line('M'+(337+s*34)+' 159 L'+(337+s*62)+' 841','#281619',8);
     stitch('M'+(337+s*43)+' 159 L'+(337+s*74)+' 837');
   }
   for(let i=0;i<8;i++){
     const a=284+i*72,d=40+i*2.54;
     for(const s of [-1,1]){
       const x=337+s*d;
       button(x,a,11,11);disk(x,a,7,7,'#2a1112');
       if(i<7){
         const lace='M'+x+' '+a+' L'+(337-s*(d+2))+' '+(a+72);
         line(lace,'#201015',17);line(lace,'#be8145',9);line(lace,'#efb061',3);
       }
     }
   }
 });
 panel('shoe',brown,(w,h)=>{
   const toe='M214 156 Q370 225 526 156';
   line(toe,'#361719',7);stitch(toe);
   const gleam=g.createRadialGradient(352,228,1,352,228,74);
   gleam.addColorStop(0,'#fff6dbaa');gleam.addColorStop(.3,'#ffeabe66');gleam.addColorStop(1,'#fff0cc00');
   g.save();g.translate(0,143);g.scale(1,.38);disk(352,228,77,79,gleam);g.restore();
   stitch('M0 333 H741');
 });
 panel('hose',['#191621','#332838','#201824','#403042','#231926','#2c2332','#191621'],(w,h)=>{
   g.fillStyle=down(h,['#0c0717','#0e09103b','#af9baa17','#2e102236']);g.fillRect(0,0,w,h);
 });
 atlas=new T.CanvasTexture(canvas);
 atlas.name='Brocade';atlas.colorSpace=T.SRGBColorSpace;
 atlas.anisotropy=4;return atlas;
}
