// MIT · ai_assisted: true · human_reviewed: true
// Painted directly in pattern space, with a separate island for each metal,
// leather and cloth cut. The seed keeps scratches in place across reloads.
import * as T from 'three';

let pattern;
const tau=Math.PI*2;
export function brocade(){
  if(pattern)return pattern;
  const sheet=document.createElement('canvas');
  sheet.width=2048;sheet.height=1024;
  const g=sheet.getContext('2d',{alpha:false});
  let seed=54;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function gradient(x,y,X,Y,stops){
    const c=g.createLinearGradient(x,y,X,Y);
    stops.forEach((v,i)=>c.addColorStop(i/(stops.length-1),v));
    return c;
  }
  const down=(a,b,...s)=>gradient(0,a,0,b,s);
  function path(d,color,edge,size=1){
    const p=new Path2D(d);
    if(color){g.fillStyle=color;g.fill(p)}
    if(edge){g.strokeStyle=edge;g.lineWidth=size;g.stroke(p)}
  }
  function rect(x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h)}
  function panel(x,y,w,h,f){
    g.save();g.translate(x,y);g.beginPath();g.rect(-10,-10,w+20,h+20);g.clip();
    g.lineJoin='round';g.lineCap='round';f();g.restore();
  }
  function stud(x,y,r){
    g.beginPath();g.arc(x,y,r,0,tau);
    g.fillStyle=down(y-r,y+r,'#f9dfa3','#b07844','#56322b');g.fill();
    g.lineWidth=2;g.strokeStyle='#442631';g.stroke();
    path('M'+(x-r*.55)+' '+(y-r*.16)+'l'+r*.7+' '+(-r*.38),null,'#fff2bc',1.7);
  }
  function laurel(){
    g.save();g.translate(406,233);g.rotate(-2.54);
    path('M-10 1 Q110 -3 219 14 Q127 4 0 5Z','#f7bd59','#4d2a21',2.6);
    // Each leaf has a folded, two-colour blade and irregular fine edge.
    for(const s of [1,-1])for(let i=0;i<5;i++){
      g.save();
      g.translate(6+38*i+(s===1?10:0),3+.31*i*i);
      g.scale(1,s);g.rotate(.56-.039*i+s*.024*i);
      g.scale(1-.048*i,1-.09*i);
      const d='M-3 0 Q18 -24 75 1 Q32 27 -3 0';
      path(d,down(-12,12,'#fff4ae','#d59634','#874624'),'#49222a',3);
      path('M0 0 Q35 -1 70 1 Q27 -16 0 0',down(-9,1,'#fff2b6','#efa841'));
      path('M15 -3 Q28 -8 46 -4',null,'#fff0a7',2);
      path('M3 0 Q29 -1 57 1',null,'#995322',1.7);
      g.restore();
    }
    path('M185 10 Q219 -4 252 19 Q213 30 185 10',down(3,21,'#fee097','#da8733'),'#582d21',2.4);
    path('M189 11 L238 17',null,'#8b4f25',1.6);
    g.restore();
  }
  function bevel(y,h){
    rect(-12,y-5,1024,6,'#432430');
    rect(-12,y,1024,h,down(y,y+h,'#ffe9a5','#bf7539','#e2a052','#a85c2d','#4c2831'));
    rect(-12,y+2,1024,1.8,'#fff5c3');
    rect(-12,y+h-1,1024,5,'#311d25');
    for(let i=0;i<15;i++){
      const x=rand()*1000;
      path('M'+x+' '+y+'h'+(2+rand()*22)+'l-13 '+(h*.75)+'h-8Z','#ffeaa847');
    }
  }
  function silver(h){
    rect(-12,-12,1024,h+32,down(0,h,'#ccab8b','#e7cead','#b79b88','#a68371','#886955','#a98b6d'));
    const lights=['#271a2777','#5c414337','#ffefcb75','#fff5df54','#523a3900','#5e464728','#fff4d166','#68454c36','#271a2777'];
    rect(0,-8,1000,h+18,gradient(0,0,1000,0,lights));
    for(let i=0;i<460;i++){
      const x=rand()*1000,y=rand()*h,n=2+rand()*14;
      path('M'+x+' '+y+'l'+n+' '+(-n*.6)+'l-'+n*.43+' '+n*.75+'Z',rand()>.5?'#34192013':'#fff3cd22');
    }
    for(let i=0;i<98;i++){
      const x=80+rand()*840,y=rand()*h,n=1+rand()**4*31;
      path('M'+x+' '+y+'l'+n+' '+(-n*.68)+'l-'+n*.52+' '+(n*.5)+'Z','#55352a76');
      path('M'+x+' '+(y+2)+'l'+n+' '+(-n*.68),null,'#fff6d17a',.9);
    }
  }
  function plate(marked){
    silver(315);
    // The meridian on the outer arm carries a single tapered reflection.
    path('M449 26 L496 86 511 243 483 146 481 173Z','#fff4c750');
    path('M464 53 L479 15 524 119 486 86 505 151Z','#fff6d360');
    path('M231 63 Q299 100 399 72 L267 122 289 101 146 132Z','#fff8d953');
    path('M441 121 L459 177 397 141Z M547 199 L599 130 565 158 572 134Z','#ffedd333');
    path('M213 118 L361 106 252 135Z M322 78 L385 64 266 83Z','#fff9dc66');
    path('M435 145 L500 117 426 157 410 215Z M267 219 L319 180 229 252Z','#863c2317');
    path('M600 183 Q750 110 838 126 L759 124 776 113Z','#ffffd94a');
    for(const side of [1,-1]){
      g.save();if(side<0){g.translate(1000,0);g.scale(-1,1)}
      const seam='M115 32 Q113 147 105 243 Q112 255 144 255 L406 255 446 263 500 263';
      path(seam,null,'#613c32',4);
      g.translate(0,-2);path(seam,null,'#f5d099',1.7);
      path('M107 42 C84 129 99 199 86 277 H0 V0Z','#50332d88');
      path('M91 58 Q83 135 79 281',null,'#432830',22);
      path('M91 58 Q83 135 79 281',null,'#c88748',15);
      path('M97 58 Q89 135 85 281',null,'#ffe5a6',3);
      if(marked)laurel();
      else {
        path('M158 237 L296 237 Q335 233 374 157 L342 222 373 207 314 241 147 241Z','#5b3d35');
        path('M153 242 L314 242 347 225',null,'#ffdf9e',1.6);
        path('M256 235 L248 225 240 235 248 245Z','#edb65f','#6b422d',2);
      }
      stud(135,231,7.5);
      g.restore();
    }
    stud(500,244,6);
    bevel(275,34);
  }
  panel(12,12,1000,330,()=>plate(true));
  panel(1036,12,1000,330,()=>plate(false));
  panel(12,366,1000,140,()=>{
    silver(140);rect(-12,-12,1024,122,down(22,107,'#35202adc','#522e345f','#57343606'));
    rect(0,87,1000,2,'#563632');rect(0,89,1000,1.6,'#ffe9b2');
    for(const x of [166,499,832])stud(x,74,6);
    bevel(99,28);
  });
  // The chest strap uses a narrow lengthwise cut along the atlas.
  panel(1036,366,1000,140,()=>{
    rect(-12,-12,1024,164,down(0,140,'#2f1820','#90604a','#724533','#704633','#61392f','#734234','#281320'));
    for(const y of [8,132]){
      rect(-10,y-2,1020,4,'#382026');
      for(let k=4;k<=996;k+=14)path('M'+k+' '+y+'l8 -1.5',null,'#e4af76',1.6);
    }
    for(let k=173;k<997;k+=115){
      rect(k-4,64,11,12,'#381b20');rect(k-5,76,11,2,'#ca915a');
    }
    const buckle='M135 9 Q135 4 140 4 H271 Q276 4 276 9 V131 Q276 136 271 136 H140 Q135 136 135 131Z';
    g.save();g.translate(36,0);
    path(buckle,null,'#34171f',30);path(buckle,null,'#b06a36',20);
    path(buckle,null,down(0,140,'#ffeaa5','#d99a44','#ffe7a6'),10);
    path('M135 68H194',null,'#4d2e28',14);path('M135 68H194',null,'#edb258',8);g.restore();
  });
  function cowl(){
    rect(-12,-12,2024,486,down(0,460,'#6d361f','#efb354','#c98638','#e7a54b','#d3984c','#ebaf54'));
    for(let repeat=0;repeat<=2000;repeat+=1000){
      g.save();g.translate(repeat,0);
      // The cut follows the roll of the scarf. All three strokes continue
      // around the knot to keep the pattern closed at the nape.
      path('M-500 10 Q-288 -20 -22 102 Q118 24 500 10 L500 156 H-500Z',down(0,154,'#986432','#543324'));
      path('M-500 28 Q-300 -2 -24 97 L-110 121 Q-330 62 -500 39Z','#f8c477');
      path('M-500 137 Q-128 188 64 65 Q267 -6 500 137 L500 249 H-500Z',
        down(72,232,'#f4bf68','#d29443','#b16a2a'),'#6f381f',2);
      path('M-423 146 Q-130 216 82 68 Q-89 211 -423 146Z','#ffd789');
      path('M-438 202 Q-310 48 -121 101 Q-99 170 191 102 Q331 126 422 202 Q184 171 115 212 Q57 239 -27 287Z',
        down(84,258,'#e6a343','#be722f','#854524','#4f2a22'));
      path('M-222 116 Q-66 257 189 114 Q94 169 -48 220 Q-208 174 -222 116Z','#7a4225');
      path('M-500 185 Q-335 113 -255 147 C-191 172 -140 252 -60 265 Q89 264 238 120 Q373 151 500 185 V320 H-500Z',
        down(135,285,'#c4883b','#f1b666','#ad692e'),'#66361e',2.4);
      path('M-223 149 C-139 231 -64 236 171 160 Q59 212 -33 249 Q-146 239 -223 149Z','#e39d4d');
      path('M-234 145 Q-109 275 187 151 Q-102 296 -234 145Z','#ffe08a');
      path('M-167 216 Q-63 284 167 165 Q65 247 -40 268 Q-109 280 -167 216Z','#67341e');
      path('M-500 270 Q-381 240 -327 201 Q-250 187 -132 279 Q-24 357 144 224 L348 183 500 270 L500 397 H-500Z',
        down(214,354,'#eba94b','#b1672c','#65331e'));
      path('M-290 222 Q-236 228 -131 299 L-94 330 -176 304Z','#efb458');
      path('M-500 316 C-337 322 -289 216 -162 301 Q-45 368 117 251 L287 190 Q341 264 500 316 L500 480 H-500Z',
        down(228,442,'#c28130','#eeb158','#df9841','#ffcf77'),'#753824',2);
      path('M-182 300 Q-68 386 43 299 Q-72 374 -182 300Z','#935122');
      path('M-101 390 Q85 233 242 216 L183 246 209 221Z','#f9cf75');
      path('M-407 438 Q-261 359 -151 391 L-229 423 Q-243 388 -407 438Z','#a15b30');
      g.restore();
    }
    for(let i=0;i<50;i++){
      const x=rand()*2000;
      path('M'+x+' 355 l25 -29 27 -5Z','#f7d78330');
    }
    // Bias roll crossing from her left shoulder. Fine wear follows the edge.
    path('M727 110 Q851 236 1118 54 Q1091 88 963 177 Q816 189 727 110Z',
      down(75,171,'#f9c677','#e4a552','#ba793a'),'#83421d',1.9);
    path('M822 174 Q906 186 1021 119 L956 166 973 164 Q896 180 822 174Z','#935322');
    path('M730 260 Q827 335 956 308 Q1146 226 1186 140 L1246 195 Q1213 246 1100 275 L1046 313 Q829 385 730 260Z',
      down(147,343,'#a56429','#f1af54','#d88b36'),'#89431e',1.7);
    path('M914 333 Q1073 291 1179 163 L1112 254 1173 201 Q1085 275 914 333Z','#ffd77c');
    path('M886 320 Q1026 310 1092 257 Q1006 346 886 320Z','#efab56');
    path('M949 377 Q1086 303 1157 289 L1040 339 1070 320Z','#7e441d');
    // Stitch and fray the lower edge.
    rect(0,405,2000,1.8,'#784120');rect(0,407,2000,1.5,'#fce394');
    for(let k=0;k<2000;k+=11){
      path('M'+k+' 412l6 -6',null,'#824320',2.2);
      path('M'+k+' 411l6 -6',null,'#ffd587',1.2);
      const n=4+rand()*24;
      path('M'+k+' 462l2 -'+n+'l3 '+n+'Z','#88461c');
    }
  }
  panel(24,540,1460,472,()=>{
    g.scale(.73,1);cowl();rect(-10,460,2020,28,'#89512a');
  });
  // A clean quilt sits beneath the separate chest strap and scarf. No
  // duplicate hem or buckle is baked on the shirt beneath these moving cuts.
  panel(1514,540,514,462,()=>{
    const red=gradient(0,0,512,0,['#4b2023','#893530','#6d272b','#85302e','#4a1d20']);
    rect(-12,-12,540,490,red);
    for(let row=-1;row<=8;row++)for(let col=-4;col<=4;col++){
      const x=col*112+(row%2)*56+257, y=row*73;
      const fill=down(y-73,y+73,'#290d2199','#c45f4218','#45182942');
      const d='M'+x+' '+(y-73)+'l56 73 -56 73 -56 -73Z';
      path(d,fill,'#481c22',2.2);
      path('M'+(x-51)+' '+(y-2)+'l51 68 51 -68',null,'#f598641e',2);
    }
    rect(0,0,514,462,down(42,423,'#260d1988','#efd38809','#a1654905','#220c1852'));
    rect(251,-12,13,490,'#411a1e');rect(254,-12,6,490,'#c38a58');
    rect(255,-12,2,490,'#f6c88b');
  });
  // Broken dry-brush marks, longer on metal, finer in the linen nap.
  for(let i=0;i<12000;i++){
    const x=rand()*2048,y=rand()*1024;
    if(y>520||x>1024&&y>342)g.globalAlpha=.57;else g.globalAlpha=1;
    const d=y<520?1+rand()*9:1+rand()*6;
    g.fillStyle=rand()<.5?'#4b202421':'#ffeaad36';
    g.beginPath();g.moveTo(x,y);g.lineTo(x+d,y-d*.51);g.lineTo(x+d*.45,y+1);g.fill();
  }
  g.globalAlpha=1;
  const tex=new T.CanvasTexture(sheet);
  tex.name='Brocade';tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  pattern=tex;return tex;
}
