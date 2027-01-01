// 滿閘廳的巨物：北牆的大潮舵、四盞渡燈、四尊擺渡人像，以及彩窗落在冰面上的光斑。
// 舵輪隨王戰轉動：平時跟著潮水慢慢走，換階段時急轉，洛德倫倒下後停在歸航的刻度。
// 全部自帶簡化打光，不增加場景燈數；同形狀的東西用實例化一次畫完。
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {rng,TAU,smooth} from './util.js';
import {mat4} from './build.js';
import {HELM} from './stage.js';
const GOLD='#c9974f',PALE='#f0cf8e',DARK='#2a2433',STEEL='#55616f',STONE='#7d8592';
const tint=new T.Color();
let cut=1;const seg=n=>Math.max(5,Math.round(n*cut)); // 省電模式圓形分段打折
// 收集零件：每個頂點帶顏色（可超過 1，當作自己發光）和「金屬感」
class Parts{
  constructor(){this.l=[];}
  add(g,m,col,{metal=1,glow=0,shade=null}={}){
    g=g.index?g.toNonIndexed():g.clone();if(m)g.applyMatrix4(m);g.computeVertexNormals();
    const n=g.attributes.position.count,c=new Float32Array(n*4),k=new Float32Array(n);
    const raw=shade&&g.attributes.position;tint.set(col);for(let i=0;i<n;i++){if(shade)tint.set(col).multiplyScalar(shade(raw.getX(i),raw.getY(i),raw.getZ(i)));c[i*4]=tint.r;c[i*4+1]=tint.g;c[i*4+2]=tint.b;c[i*4+3]=glow;k[i]=metal;}
    for(const a of Object.keys(g.attributes))if(a!=='position'&&a!=='normal')g.deleteAttribute(a);
    g.setAttribute('paint',new T.BufferAttribute(c,4));g.setAttribute('metal',new T.BufferAttribute(k,1));this.l.push(g);return this;
  }
  box(w,h,d,m,col,o){return this.add(new T.BoxGeometry(w,h,d),m,col,o);}
  ring(r,t,col,z=0,n=84,o){return this.add(new T.TorusGeometry(r,t,seg(6),seg(n)),mat4(0,0,z),col,o);}
  rod(a,b,r,col,o){const A=new T.Vector3(...a),B=new T.Vector3(...b),q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),B.clone().sub(A).normalize());
    return this.add(new T.CylinderGeometry(r,r,A.distanceTo(B),seg(6),1,true),new T.Matrix4().compose(A.add(B).multiplyScalar(.5),q,new T.Vector3(1,1,1)),col,o);}
  lathe(p,m,col,o,n=12){return this.add(new T.LatheGeometry(p.map(q=>new T.Vector2(...q)),seg(n)),m,col,o);}
  done(){const g=mergeGeometries(this.l);this.l.forEach(x=>x.dispose());this.l=[];return g;}
}
export function brass(u,low){
  return new T.ShaderMaterial({uniforms:u,defines:low?{LITE:1}:{},vertexShader:`
    attribute vec4 paint;attribute float metal;varying vec4 vC;varying vec3 vN,vP;varying float vM;
    void main(){vec4 p=vec4(position,1.);vec3 n=normal;
      #ifdef USE_INSTANCING
      p=instanceMatrix*p;n=mat3(instanceMatrix)*n;
      #endif
      p=modelMatrix*p;vP=p.xyz;vN=mat3(modelMatrix)*n;vC=paint;vM=metal;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader:`varying vec4 vC;varying vec3 vN,vP;varying float vM;uniform float heat,power;
    float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
    float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 e=vec2(0.,1.);return mix(mix(mix(h3(i),h3(i+e.yxx),f.x),mix(h3(i+e.xyx),h3(i+e.yyx),f.x),f.y),mix(mix(h3(i+e.xxy),h3(i+e.yxy),f.x),mix(h3(i+e.xyy),h3(i+e.yyy),f.x),f.y),f.z);}
    void main(){vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.);
      #ifdef LITE
      float wear=n3(vP*vec3(2.6,1.6,2.6));
      #else
      float wear=n3(vP*vec3(2.1,1.3,2.1))*.55+n3(vP*6.3)*.3+n3(vP*17.)*.15;n=normalize(n+(vec3(n3(vP*5.),n3(vP*5.+9.),n3(vP*5.+23.))-.5)*mix(.62,.16,vM));
      #endif
      vec3 v=normalize(cameraPosition-vP),r=reflect(-v,n);
      vec3 cold=vec3(.20,.42,.74),warm=vec3(1.5,.86,.36);
      // 上方冷天光、下方冰面反光、四周燈火的暖光
      float up=.5+.5*n.y;vec3 lit=mix(vec3(.10,.17,.28),cold,up)*.62;
      vec3 hall=normalize(vec3(-vP.x,3.-vP.y,-vP.z));lit+=warm*max(0.,dot(n,hall))*(.42+.35*heat);
      float edge=pow(1.-abs(dot(n,v)),3.);lit+=mix(cold,warm,.25+.6*heat)*edge*.9;
      // 金屬：反射方向查一條假的大廳亮帶
      float band=exp(-pow((r.y-.18)*4.2,2.))+.55*exp(-pow((r.y+.55)*5.,2.));
      vec3 spec=mix(vec3(.55,.8,1.2),vec3(1.7,1.1,.55),.62)*band*vM*(.75+.5*heat);
      vec3 base=vC.rgb;
      if(vM<.3){ // 風化的石頭：直向水痕、裂縫、朝上的面積著薄霜
        float streak=n3(vec3(vP.x*3.6,vP.y*.35,vP.z*3.6)),crack=1.-smoothstep(.0,.05,abs(n3(vP*1.25+3.)-.5));
        base*=(.40+.95*wear)*(.62+.55*streak)*(1.-.62*crack);base=mix(base,vec3(.62,.74,.86),smoothstep(.45,.95,n.y)*.55*smoothstep(.35,.7,wear));
      }else base*=.62+.72*wear;
      vec3 c=base*lit*(1.-.35*vM)+base*spec*1.35;
      c=mix(c,vC.rgb*(2.2+2.6*power),vC.a);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`});
}
// 舵心的彩窗：羅盤星、二十個船席、浪紋與外圈的晚霞
export function chart(low){
  const n=low?1024:2048,cv=document.createElement('canvas'),r=rng(2933);cv.width=cv.height=n;const c=cv.getContext('2d');c.scale(n/2048,n/2048);c.translate(1024,1024);
  const lead='#05070f',pick=a=>a[r()*a.length|0],shape=(p,f,w=7)=>{c.beginPath();for(const q of p)c.lineTo(q[0],q[1]);c.closePath();c.fillStyle=f;c.fill();c.strokeStyle=lead;c.lineWidth=w;c.lineJoin='round';c.stroke();};
  const at=(rad,a)=>[Math.sin(a)*rad,-Math.cos(a)*rad];
  c.fillStyle=lead;c.beginPath();c.arc(0,0,1024,0,TAU);c.fill();
  // 由內到外：青→藍→紫→緋紅，像傍晚湖面的倒影
  const bands=[[190,330,20,['#bff6ff','#6fe6f5','#38bfe6']],[330,470,40,['#1f9fd8','#2a7fe0','#54c9ee']],[700,820,60,['#2a49d8','#4a3fd6','#1f6fe6']],[820,930,60,['#7a34cf','#a22fb8','#5b38d8']],[930,1010,80,['#e0325c','#ff5a4a','#c9268a','#ff8a3c']]];
  for(const [a,b,k,p] of bands)for(let i=0;i<k;i++){const t=i*TAU/k,d=TAU/k,m=(r()-.5)*.25*d,e=[];for(let j=0;j<=3;j++)e.push(at(b,t+d*j/3));for(let j=3;j>=0;j--)e.push(at(a,t+m*(j%3?1:0)+d*j/3));shape(e,pick(p));}
  // 二十個船席：圓窗裡各有一艘小船，三席是空的（沒有回來的船）
  for(let i=0;i<20;i++){c.save();c.rotate(i*TAU/20);c.translate(0,-585);
    const empty=i===3||i===11||i===16;c.beginPath();c.arc(0,0,84,0,TAU);const g=c.createRadialGradient(0,-10,6,0,0,84);g.addColorStop(0,empty?'#3b4d86':'#fff3c4');g.addColorStop(.55,empty?'#22316b':'#59d0f0');g.addColorStop(1,empty?'#121b46':'#1c55c4');c.fillStyle=g;c.fill();c.strokeStyle=lead;c.lineWidth=11;c.stroke();
    if(!empty){shape([[-44,22],[44,22],[28,48],[-28,48]],'#ffb648',5);shape([[-4,14],[-4,-54],[-40,14]],'#fff6dc',5);shape([[6,14],[6,-44],[36,14]],'#ff9a5a',5);}
    c.restore();c.save();c.rotate((i+.5)*TAU/20);shape([[0,-690],[30,-585],[0,-480],[-30,-585]],pick(['#2f6bf0','#7b48e0','#28b4e4']),8);c.restore();}
  for(let i=0;i<16;i++){c.save();c.rotate(i*TAU/16);const L=i%4===0?330:i%2?170:240;shape([[0,-L],[26,-70],[0,-30]],i%4===0?'#ffd98a':'#9beefc',5);shape([[0,-L],[-26,-70],[0,-30]],i%4===0?'#ff9b3f':'#2f9fe0',5);c.restore();}
  c.beginPath();c.arc(0,0,62,0,TAU);c.fillStyle='#fffbe6';c.fill();c.strokeStyle='#b9803a';c.lineWidth=14;c.stroke();
  // 玻璃裡的氣泡與刷痕，讓每片不是平塗
  c.globalCompositeOperation='overlay';for(let i=0;i<5200;i++){const a=r()*TAU,d=Math.sqrt(r())*1010,s=3+r()*20;c.fillStyle=r()>.5?'rgba(255,255,255,.10)':'rgba(0,0,30,.13)';c.fillRect(Math.sin(a)*d,Math.cos(a)*d,s,2+r()*6);}
  const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;map.anisotropy=low?2:8;return map;
}
export function gear(teeth,r){
  const p=new Parts(),w=TAU/teeth;
  p.ring(r,.13,GOLD,0,48).ring(r-.34,.07,PALE,.04,48);
  for(let i=0;i<teeth;i++)p.box(.62*r*w,.34,.30,mat4(Math.sin(i*w)*(r+.2),Math.cos(i*w)*(r+.2),0,0,0,-i*w),GOLD);
  // 彎成浪形的輪輻
  for(let i=0;i<6;i++){let q=null;for(let j=0;j<=5;j++){const k=j/5,a=i*TAU/6+.85*k*k,d=.36+(r-.42)*k,x=[Math.sin(a)*d,Math.cos(a)*d,0];if(q)p.rod(q,x,.085,GOLD);q=x;}}
  p.add(new T.SphereGeometry(.33,seg(9),seg(6)),mat4(0,0,.12),'#ffd9a0',{glow:.8});p.ring(.42,.07,PALE,.1,20);
  return p.done();
}
export function helm(){
  const R=HELM.r,p=new Parts();
  for(const [r,t,c,z] of [[7.02,.17,GOLD,.10],[7.30,.07,PALE,.24],[7.92,.09,PALE,.22],[8.18,.20,GOLD,.06],[8.60,.12,GOLD,-.05],[2.30,.07,PALE,.22],[4.86,.05,GOLD,.18]])p.ring(r,t,c,z);
  p.add(new T.RingGeometry(7.05,8.6,96,1),mat4(0,0,0),DARK,{metal:.35});
  for(let i=0;i<120;i++){const a=i*TAU/120,l=i%6?.18:.44;p.box(.055,l,.07,mat4(Math.sin(a)*(7.86-l/2),Math.cos(a)*(7.86-l/2),.13,0,0,-a),i%6?GOLD:PALE);}
  for(let i=0;i<20;i++){const a=i*TAU/20,s=Math.sin(a),c=Math.cos(a);
    p.rod([s*2.3,c*2.3,.17],[s*7.05,c*7.05,.17],i%5?.045:.10,i%5?GOLD:PALE);
    p.add(new T.SphereGeometry(i%5?.14:.24,seg(6),seg(5)),mat4(s*7.61,c*7.61,.2),i%5?'#bfe9ff':'#ffd28a',{glow:.85});
    // 舵柄
    p.lathe([[.001,0],[.16,.02],[.13,.3],[.22,.8],[.25,1.15],[.17,1.5],[.2,1.62],[.001,1.72]],mat4(s*8.5,c*8.5,-.04,0,0,-a),i%5?GOLD:PALE,{},9);
  }
  return p.done();
}
// 指針是一支錨：錨環在舵心，錨爪指向刻度；另一頭是帶星的配重
export function needle(){
  const p=new Parts();p.rod([0,-1.9,.42],[0,6.1,.42],.10,PALE).ring(.52,.10,PALE,.42,24);
  for(const s of [-1,1]){let q=[0,6.3,.42];for(let j=1;j<=6;j++){const k=j/6,x=[s*1.25*Math.sin(k*1.5),6.3-1.35*(1-Math.cos(k*1.5)),.42];p.rod(q,x,.11-.05*k,GOLD);q=x;}}
  p.box(1.5,.12,.12,mat4(0,1.15,.42),GOLD);for(let i=0;i<8;i++){const a=i*TAU/8;p.rod([0,-2.2,.42],[Math.sin(a)*(i%2?.32:.62),-2.2+Math.cos(a)*(i%2?.32:.62),.42],.05,'#fff0c4',{glow:.5});}
  p.add(new T.SphereGeometry(.36,seg(10),seg(7)),mat4(0,0,.5),'#fff3cf',{glow:.9});return p.done();
}
function orbit(){
  const p=new Parts();p.ring(5.9,.045,PALE,0,120);
  p.add(new T.SphereGeometry(.42,seg(12),seg(9)),mat4(5.9,0,0),'#ffe9b8',{glow:1});for(const r of [.6,.74])p.add(new T.TorusGeometry(r,.022,5,30),mat4(5.9,0,0),PALE);
  p.add(new T.SphereGeometry(.26,seg(10),seg(7)),mat4(-4.17,4.17,0),'#bfe6ff',{glow:.95});return p.done();
}
export function lampship(){ // 渡燈：雙層燈環，燈環是船舷的弧，下掛一枚燈心
  const p=new Parts();
  for(const [r,y,n] of [[2.35,0,20],[1.45,1.25,12]]){
    for(const [dy,t,c] of [[-.24,.06,GOLD],[.24,.075,PALE]])p.add(new T.TorusGeometry(r,t,seg(5),seg(40)),mat4(0,y+dy,0,Math.PI/2),c);
    for(let i=0;i<n;i++){const a=i*TAU/n,s=Math.sin(a),c=Math.cos(a),w=TAU*r/n*.78;
      p.box(w*.84,.38,.05,mat4(s*r,y,c*r,0,a),i%3?'#b4591a':'#8f3a1c',{glow:1});{const q=(i+.5)*TAU/n;p.box(.06,.52,.10,mat4(Math.sin(q)*r,y,Math.cos(q)*r,0,q),PALE);p.add(new T.OctahedronGeometry(.075,0),mat4(Math.sin(q)*r,y+.36,Math.cos(q)*r),PALE);}
      p.lathe([[.05,0],[.13,.05],[.06,.12],[.055,.46],[.001,.47]],mat4(s*r,y+.3,c*r),'#f7ead0',{metal:.1},7);
      p.add(new T.ConeGeometry(.07,.30,6),mat4(s*r,y+.92,c*r),'#ffcf7a',{glow:1});
      if(i%2===0)p.add(new T.ConeGeometry(.09,.42,5),mat4(s*r,y-.46,c*r,Math.PI),GOLD);}
  }
  for(let i=0;i<6;i++){const a=i*TAU/6,s=Math.sin(a),c=Math.cos(a);p.rod([s*2.35,.25,c*2.35],[s*1.45,1.05,c*1.45],.05,GOLD).rod([s*1.45,1.5,c*1.45],[0,3.3,0],.045,GOLD);}
  p.lathe([[.001,-1.25],[.12,-1.05],[.42,-.55],[.36,-.2],[.14,.05],[.1,3.3]],null,GOLD,{},10);p.add(new T.SphereGeometry(.34,seg(9),seg(6)),mat4(0,-.42,0),'#ffe2a6',{glow:1});
  p.rod([0,3.3,0],[0,14,0],.05,STEEL);return p.done();
}
function ferryman(low){ // 擺渡人像：兜帽長袍，雙手扶槳，腰側提燈
  const p=new Parts(),o={metal:.05},prof=[[2.05,0],[1.95,.4],[1.62,2.2],[1.34,4.2],[1.18,5.6],[1.30,6.6],[1.42,7.25],[1.05,7.85],[.58,8.15]];
  const g=new T.LatheGeometry(prof.map(q=>new T.Vector2(...q)),low?22:44),v=g.attributes.position;
  for(let i=0;i<v.count;i++){const x=v.getX(i),y=v.getY(i),z=v.getZ(i),a=Math.atan2(x,z),k=1+.085*Math.sin(a*11+y*.35)*(1-smooth(5.2,7.4,y))+.03*Math.sin(a*23);v.setXYZ(i,x*k*1.08,y,z*k*.80);}
  p.add(g,null,STONE,o);p.box(4.7,.7,3.7,mat4(0,-.3,0),'#5d6573',o).box(4.2,.35,3.3,mat4(0,.12,0),'#727b89',o);
  // 披肩、兜帽與帽裡的黑暗
  p.lathe([[1.75,0],[1.62,.7],[1.2,1.35],[.62,1.75]],mat4(0,6.15,0,0,0,0,1.02,1,.82),'#8b94a2',o,24);
  { // 兜帽：正面往內凹成一個深洞，帽尖向後垂，帽緣有一圈厚邊
    const h=new T.SphereGeometry(1,low?18:30,low?14:24),q=h.attributes.position;
    for(let i=0;i<q.count;i++){let x=q.getX(i),y=q.getY(i),z=q.getZ(i);const e=Math.hypot(x/.60,(y+.10)/.78),inside=z>0&&e<1;
      if(inside)z=-.10+.35*e*e;else if(z>0&&e<1.28)z+=.17*(1-(e-1)/.28);
      const back=Math.max(0,-z)*Math.max(0,y+.2);q.setXYZ(i,x*.94*(1-.16*Math.max(0,y)),y*1.22+back*.30,z*1.06-back*.75);}
    p.add(h,mat4(0,8.55,.02),'#8f98a6',{metal:.05,shade:(x,y,z)=>{const e=Math.hypot(x/.52,(y-8.42)/.86);return z>-.25&&z<.75&&e<.98?.04+.5*Math.pow(e,6):1;}});
  }
  // 袖與手
  for(const s of [-1,1]){p.rod([s*1.35,7,.25],[s*.95,5.4,1.35],.40,'#848d9b',o).rod([s*.95,5.4,1.35],[s*.12,5.55+s*.35,1.72],.32,'#8b94a2',o);p.add(new T.SphereGeometry(.27,seg(7),seg(6)),mat4(s*.10,5.58+s*.35,1.78),'#a3acb9',o);}
  p.rod([0,.2,1.8],[0,10.6,1.8],.115,'#6b5a4a',{metal:.1});p.add(new T.SphereGeometry(1,seg(9),seg(6)),mat4(0,10.9,1.8,0,0,0,.42,1.25,.10),'#77654f',{metal:.1});
  p.rod([1.35,5.2,1.1],[1.35,4.1,1.1],.03,GOLD);p.add(new T.OctahedronGeometry(.36,0),mat4(1.35,3.7,1.1,0,0,0,1,1.45,1),'#ffd084',{glow:1});for(const y of [4.18,3.2])p.box(.5,.07,.5,mat4(1.35,y,1.1),GOLD);
  return p.done();
}
export function grandeur(H){
  const low=H.W.q.low,g=new T.Group();H.g.add(g);cut=low?.62:1;
  const u={heat:{value:0},power:{value:0}},mat=brass(u,low),mesh=(geo,parent=g)=>{const m=new T.Mesh(geo,mat);parent.add(m);return m;};
  // 大潮舵：整座往前傾，讓抬頭的人看得到全貌
  const pivot=new T.Group();pivot.position.set(HELM.x,HELM.y,HELM.z);pivot.rotation.x=HELM.lean;g.add(pivot);
  const wheel=new T.Group();pivot.add(wheel);mesh(helm(),wheel);
  const map=chart(low),gu={map:{value:map},heat:u.heat,power:u.power,clock:{value:0},dim:{value:1}};
  const glass=new T.Mesh(new T.CircleGeometry(7.06,72),new T.ShaderMaterial({uniforms:gu,vertexShader:'varying vec2 v;varying vec3 e;void main(){v=uv;vec4 p=modelViewMatrix*vec4(position,1.);e=p.xyz;gl_Position=projectionMatrix*p;}',
    fragmentShader:`uniform sampler2D map;uniform float heat,power,clock,dim;varying vec2 v;varying vec3 e;
    void main(){vec3 c=texture2D(map,v).rgb;vec2 q=v*2.-1.;float r=length(q),a=atan(q.y,q.x);
      float lum=max(c.r,max(c.g,c.b));
      // 窗外的潮光：一圈圈往外推，間或有雲影經過
      float tide=.78+.22*sin(r*9.-clock*1.1)+.16*sin(a*3.+clock*.23)*sin(r*5.+clock*.31);
      vec3 warm=vec3(1.5,.86,.62);c*=mix(vec3(1.),warm,heat*.72);
      // 背後的光源在舵心偏上，邊緣沉下去；手工玻璃厚薄不一，部分玻片特別亮
      vec2 g=v*46.;vec2 id=floor(g);float h=fract(sin(dot(id,vec2(12.9898,78.233)))*43758.5453);
      float thick=.74+.26*sin(v.x*71.+sin(v.y*53.)*2.)*sin(v.y*67.+sin(v.x*39.)*2.);
      float light=mix(.34,1.95,exp(-pow(length(q-vec2(.05,.12))*1.18,2.)*1.5));
      c=pow(c,vec3(1.28));
      c*=tide*light*thick*(.78+2.6*lum*lum*lum+.9*step(.93,h)*lum+2.2*exp(-r*r*16.))*(1.+1.7*power)*dim;
      gl_FragColor=vec4(c,1.);}`}));glass.position.z=.02;wheel.add(glass);
  const back=new T.Mesh(new T.CircleGeometry(8.3,48),new T.MeshBasicMaterial({color:'#04060c'}));back.position.z=-.35;pivot.add(back);
  const hand=mesh(needle(),pivot),orbits=[mesh(orbit(),pivot),mesh(orbit(),pivot)];orbits[0].position.z=orbits[1].position.z=.7;orbits[1].scale.setScalar(.72);
  // 齒輪：互相咬合，轉向相反
  const cogs=[[-7.9,-5.6,1.75,-1],[-10.3,-3.0,1.55,1.13],[7.9,-5.6,1.75,-1],[10.3,-3.0,1.55,1.13],[-5.2,-8.4,1.2,1.46],[5.2,-8.4,1.2,1.46]];
  const cog=new T.InstancedMesh(gear(18,1),mat,cogs.length);cog.frustumCulled=false;pivot.add(cog);const o=new T.Object3D();
  // 窗心往廳裡灑的光芒
  const ru={heat:u.heat,power:u.power,clock:gu.clock};
  const rays=new T.Mesh(new T.PlaneGeometry(30,30),new T.ShaderMaterial({uniforms:ru,transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexShader:'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v;uniform float heat,power,clock;void main(){float r=length(v),a=atan(v.y,v.x);
      float s=pow(.5+.5*sin(a*20.+clock*.12),5.)*.6+pow(.5+.5*sin(a*7.-clock*.2+1.),3.)*.5;
      float k=smoothstep(1.,.25,r)*smoothstep(.18,.42,r);vec3 c=mix(vec3(.20,.46,.95),vec3(1.25,.55,.18),heat);
      gl_FragColor=vec4(c*s*k*(.10+.75*power),1.);}`}));rays.position.z=1.2;rays.renderOrder=2;pivot.add(rays);
  // 渡燈、擺渡人像
  const lamps=new T.InstancedMesh(lampship(),mat,4),men=new T.InstancedMesh(ferryman(low),mat,4);lamps.frustumCulled=men.frustumCulled=false;
  const hang=[.6,2.2,3.8,5.4].map((a,i)=>({a,x:Math.sin(a)*15,z:Math.cos(a)*15,p:i*1.7,fall:i===1||i===3}));let sway=1;
  // 掛點在燈的上方十四公尺，整盞繞著掛點擺；fall 是終場會掉下來的兩盞
  const lampPose=(clock,drop)=>{hang.forEach((q,i)=>{const w=sway*(.16*Math.sin(clock*1.05+q.p)),v=sway*(.12*Math.cos(clock*.93+q.p*2)),L=14;let y=12.4+L*(1-Math.cos(w)*Math.cos(v)),t=q.fall?Math.max(0,drop-i*.13):0,tilt=0;
      if(t>0){y=Math.max(.95,y-8.2*t*t);tilt=y>1?t*.35:.30;}o.position.set(q.x+Math.sin(w)*L*(t>0?.5:1),y,q.z+Math.sin(v)*L*(t>0?.5:1));o.rotation.set(-v+tilt,q.a,w+tilt*.6);o.scale.setScalar(1);o.updateMatrix();lamps.setMatrixAt(i,o.matrix);});lamps.instanceMatrix.needsUpdate=true;};
  const stand=[2,8,12,18].map(n=>{const a=n*TAU/20;return {x:Math.sin(a)*25.2,y:.55,z:Math.cos(a)*25.2,a,s:1.02};});
  // 人像傾倒：沿著牆歪過去，靠在隔壁的壁柱上。k 從 0 到 1；底座留在原地，擋路範圍不變
  const pose=(i,k)=>{const {x,y,z,a,s=1}=stand[i],e=k*k*(3-2*k),w=e*(i%2?-1:1)*.30+Math.sin(k*9.42)*.03*(1-k);o.position.set(x,y-.25*e,z);o.rotation.set(0,a+Math.PI,0);o.quaternion.multiply(lean.setFromAxisAngle(front,w));o.scale.setScalar(s);o.updateMatrix();men.setMatrixAt(i,o.matrix);};
  const lean=new T.Quaternion(),front=new T.Vector3(0,0,1);let fell=-1;const fall=k=>{if(k===fell)return;fell=k;for(let i=0;i<4;i++)pose(i,Math.min(1,Math.max(0,k*1.5-(i%3)*.25))*(i===0||i===3||k>1?1:0));men.instanceMatrix.needsUpdate=true;};
  fall(0);g.add(lamps,men);
  // 彩窗光斑：十面側窗加上大潮舵，落在冰面、隨水光晃動
  const pu={glass:{value:H.dawn.glass.map},rose:{value:map},heat:u.heat,power:u.power,clock:gu.clock,level:{value:1},turn:{value:0}};
  const pool=new T.Mesh(new T.CircleGeometry(26,64).rotateX(-Math.PI/2),new T.ShaderMaterial({uniforms:pu,transparent:true,depthWrite:false,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-2,vertexShader:'varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 w;uniform sampler2D glass,rose;uniform float heat,power,clock,level,turn;
    // 水面聚光的亮紋：三組互相推擠的正弦，只留下很窄的稜線
    float vein(vec2 p){float t=clock*.6;vec2 q=p;for(int n=0;n<3;n++){float k=float(n)*1.7;q+=.62*vec2(sin(q.y*1.35+t+k),cos(q.x*1.25-t*.8+k));}
      float a=1.-abs(sin(q.x*1.05+q.y*.35)),b=1.-abs(sin(q.y*1.12-q.x*.42+1.3));return pow(a,9.)+pow(b,9.);}
    void main(){vec2 p=w.xz;float r=length(p);vec2 wob=vec2(sin(p.y*1.1+clock*.8),cos(p.x*1.3-clock*.7))*.10;vec2 q=p+wob;
      float ang=atan(q.x,q.y),sec=.6283185,id=floor(ang/sec),a=(fract(ang/sec)-.5)*sec,rr=length(q);
      // 側窗的投影：貼著牆外大內小
      vec2 uv=vec2(.5+tan(a)*rr/(6.4),(rr-9.5)/15.);float in1=step(abs(uv.x-.5),.46)*smoothstep(0.,.16,uv.y)*(1.-smoothstep(.80,1.,uv.y));
      vec3 c=pow(texture2D(glass,uv).rgb,vec3(1.35))*in1*.95;
      // 大潮舵的投影：橢圓，正對廳心
      vec2 h=(q-vec2(0.,-7.5))/vec2(8.2,11.5);float d=length(h),s=sin(turn),k=cos(turn);vec2 hu=mat2(k,s,-s,k)*h;
      float in2=1.-smoothstep(.93,1.,d);vec3 big=pow(texture2D(rose,.5+hu*vec2(.5,-.5)).rgb,vec3(1.25));c=mix(c,big,in2);
      float cau=vein(q*1.15);c*=.42+1.15*min(cau,1.4);c*=mix(vec3(1.),vec3(1.5,.8,.5),heat*.7);
      gl_FragColor=vec4(c*level*(1.+power)*(1.-smoothstep(23.,26.,r)),1.);}`}));pool.position.y=.035;pool.renderOrder=1;g.add(pool);
  lampPose(0,0);let spin=0,turn=0,rate=.05,hit=0;
  return H.grand={fall,u,pool,rays,men,lamps,wheel,mat,
    // b 沒有王的時候也能慢慢轉
    step(dt,b,play){
      const dead=b&&b.st==='dead',shift=b&&b.st==='shift',hot=b?b.U.uHot.value*(dead?1-smooth(1.8,3.6,b.t):1):0;
      const surge=shift?Math.sin(Math.PI*smooth(.05,2.5,b.t)):dead?smooth(1.6,3.4,b.t)*.9:0;
      u.heat.value+=(hot-u.heat.value)*(1-Math.exp(-3*dt));u.power.value+=(surge-u.power.value)*(1-Math.exp(-5*dt));gu.clock.value+=dt;
      if(shift&&b.t>2.2)hit=Math.max(hit,1);if(b&&b.st==='stun'&&b.t<.1)hit=Math.max(hit,.8);if(dead&&b.t>2.1&&b.t<2.4)hit=1.3;hit*=Math.exp(-.42*dt);if(b)fall(b.phase===3?(shift?smooth(2.2,3.4,b.t):dead?1+smooth(2.1,3.4,b.t):Math.max(1,fell)):0);sway=.10+hit;lampPose(gu.clock.value,dead?b.t-2.5:0);
      rate+=((dead?.02:.05+.05*hot+surge*1.5)-rate)*(1-Math.exp(-3*dt));turn+=rate*dt;spin+=(.35+rate*4)*dt;
      wheel.rotation.z=-turn;hand.rotation.z=turn*2.6+.9;orbits[0].rotation.set(.62,.2,turn*1.7);orbits[1].rotation.set(-.5,-.35,-turn*2.3+2);pu.turn.value=turn;
      cogs.forEach(([x,y,s,v],i)=>{o.position.set(x,y,.1);o.rotation.set(0,0,spin*v+(i%2)*.17);o.scale.setScalar(s);o.updateMatrix();cog.setMatrixAt(i,o.matrix);});cog.instanceMatrix.needsUpdate=true;
      // 實戰壓低光斑，紅色預警要看得清楚
      gu.dim.value+=((play?.46:1)-gu.dim.value)*(1-Math.exp(-4*dt));const want=play?.20:.62;pu.level.value+=(want-pu.level.value)*(1-Math.exp(-6*dt));
    }};
}
