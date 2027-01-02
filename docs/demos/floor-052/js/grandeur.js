// 大秤房的巨物：環繞秤面的日麥大輪、四盞秤燈、四尊司秤人像，以及彩窗落在石面上的光斑。
// 秤面仍由原本的指針與綠區顯示輕重，這裡只換上看得更清楚的底盤。
// 全部自帶簡化打光，不增加場景燈數；同形狀的東西用實例化一次畫完。
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {rng,TAU,smooth} from './util.js';
import {mat4} from './build.js';
import {HELM} from './view.js';
const GOLD='#c9974f',PALE='#f0cf8e',DARK='#2a2433',STEEL='#55616f',STONE='#c2b295';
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
      vec3 cold=vec3(.44,.40,.38),warm=vec3(1.5,.84,.34);
      // 上方冷天光、下方冰面反光、四周燈火的暖光
      float up=.5+.5*n.y;vec3 lit=mix(vec3(.16,.13,.10),cold,up)*.62;
      vec3 hall=normalize(vec3(-vP.x,3.-vP.y,-vP.z));lit+=warm*max(0.,dot(n,hall))*(.42+.35*heat);
      float edge=pow(1.-abs(dot(n,v)),3.);lit+=mix(cold,warm,.25+.6*heat)*edge*.9;
      // 金屬：反射方向查一條假的大廳亮帶
      float band=exp(-pow((r.y-.18)*4.2,2.))+.55*exp(-pow((r.y+.55)*5.,2.));
      vec3 spec=mix(vec3(.55,.8,1.2),vec3(1.7,1.1,.55),.62)*band*vM*(.75+.5*heat);
      vec3 base=vC.rgb;
      if(vM<.3){ // 風化的石頭：直向水痕、裂縫、朝上的面積著薄霜
        float streak=n3(vec3(vP.x*3.6,vP.y*.35,vP.z*3.6)),crack=1.-smoothstep(.0,.05,abs(n3(vP*1.25+3.)-.5));
        base*=(.40+.95*wear)*(.62+.55*streak)*(1.-.62*crack);base=mix(base,vec3(.86,.76,.56),smoothstep(.45,.95,n.y)*.55*smoothstep(.35,.7,wear));
      }else base*=.62+.72*wear;
      vec3 c=base*lit*(1.-.35*vM)+base*spec*1.35;
      c=mix(c,vC.rgb*(2.2+2.6*power),vC.a);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`});
}
// 日麥大輪：外圈是日光、麥穗、天空與晚霞的彩窗，內圈是看得清楚的秤面
export function chart(low){
  const n=low?1024:2048,cv=document.createElement('canvas'),r=rng(5252);cv.width=cv.height=n;const c=cv.getContext('2d');c.scale(n/2048,n/2048);c.translate(1024,1024);
  const lead='#120a08',pick=a=>a[r()*a.length|0],shape=(p,f,w=7,e=lead)=>{c.beginPath();for(const q of p)c.lineTo(q[0],q[1]);c.closePath();c.fillStyle=f;c.fill();c.strokeStyle=e;c.lineWidth=w;c.lineJoin='round';c.stroke();},at=(d,a)=>[Math.sin(a)*d,-Math.cos(a)*d];
  c.fillStyle=lead;c.beginPath();c.arc(0,0,1024,0,TAU);c.fill();
  // 晚霞緣、天空格
  for(const [a,b,k,p] of [[955,1012,72,['#d8322c','#ff6a2c','#a81f46','#ffa63a']],[880,955,54,['#1f6f9e','#2c93b8','#1c4f86','#43b4c4']]])for(let i=0;i<k;i++){const t=i*TAU/k,d=TAU/k,e=[];for(let j=0;j<=3;j++)e.push(at(b,t+d*j/3));for(let j=3;j>=0;j--)e.push(at(a,t+d*j/3));shape(e,pick(p),6);}
  for(let i=0;i<54;i++){const t=i*TAU/54,d=TAU/54;shape([at(880,t),at(880,t+d),at(622,t+d),at(622,t)],pick(['#154a78','#1d668f','#123a66','#257f9c']),5);}
  // 九束麥穗，中間夾九枚砝碼印
  for(let i=0;i<9;i++){c.save();c.rotate(i*TAU/9);shape([[-7,-628],[7,-628],[4,-866],[-4,-866]],'#ffe6a0',4);
    for(let j=0;j<7;j++)for(const s of [-1,1]){const y=-668-j*28;shape([[0,y],[s*22,y-30],[s*62,y-54],[s*50,y-14],[s*10,y+14]],j%2?'#ffb52e':'#ffdc7c',4);}
    shape([[0,-905],[17,-868],[0,-838],[-17,-868]],'#fff3c0',4);
    for(const s of [-1,1])for(let j=0;j<3;j++)shape([[s*(70+j*16),-640],[s*(104+j*26),-740],[s*(80+j*22),-850],[s*(62+j*12),-740]],['#d9741c','#f09a2a','#b84f16'][j],5);c.restore();
    c.save();c.rotate((i+.5)*TAU/9);c.translate(0,-752);const g=c.createRadialGradient(0,-10,4,0,0,92);g.addColorStop(0,'#fff6cc');g.addColorStop(.5,i===8?'#ff7a3a':'#ffbf4a');g.addColorStop(1,'#a8401a');c.beginPath();c.arc(0,0,92,0,TAU);c.fillStyle=g;c.fill();c.strokeStyle=lead;c.lineWidth=11;c.stroke();
    shape([[-46,44],[46,44],[34,-18],[13,-26],[13,-44],[-13,-44],[-13,-26],[-34,-18]],'#3a1c12',5,'#ffe09a');c.fillStyle='#ffe09a';for(let j=0;j<=i%5;j++)c.fillRect(-20+j*9,8,5,24);if(i>4){c.fillRect(-22,-4,44,5);}c.restore();}
  // 內圈秤面：深色底、奶油色刻度帶（指針尖端走在上面）、正中綠區
  const f=c.createRadialGradient(0,0,20,0,0,566);f.addColorStop(0,'#5a2d16');f.addColorStop(.45,'#241531');f.addColorStop(1,'#160f22');c.beginPath();c.arc(0,0,574,0,TAU);c.fillStyle=f;c.fill();
  c.beginPath();c.arc(0,0,466,0,TAU);c.arc(0,0,392,0,TAU,true);c.fillStyle='#ffedc2';c.fill();c.lineWidth=5;c.strokeStyle='#8a4f1c';c.stroke();
  for(let i=0;i<24;i++){c.save();c.rotate(i*TAU/24);shape([[-20,-70],[0,i%2?-210:-300],[20,-70]],i%2?'#c8681e':'#f3b13c',4);c.restore();}
  for(let i=-36;i<=36;i++){const a=i/36*1.15,big=i%4===0;c.save();c.rotate(a);c.fillStyle=big?'#3a1710':'#9c6a3a';c.fillRect(big?-5:-2,-(big?540:520),big?10:4,big?64:34);if(big){c.fillStyle='#ffd98c';c.fillRect(-4,-548,8,70);}c.restore();}
  c.beginPath();c.arc(0,0,470,-Math.PI/2-.14,-Math.PI/2+.14);c.arc(0,0,330,-Math.PI/2+.14,-Math.PI/2-.14,true);c.closePath();c.fillStyle='#38d98c';c.fill();c.strokeStyle='#0d4a31';c.lineWidth=8;c.stroke();
  c.beginPath();c.arc(0,0,60,0,TAU);c.fillStyle='#fff2c4';c.fill();c.strokeStyle='#b9803a';c.lineWidth=12;c.stroke();
  c.globalCompositeOperation='overlay';for(let i=0;i<5200;i++){const a=r()*TAU,d=600+Math.sqrt(r())*410;c.fillStyle=r()>.5?'rgba(255,255,255,.10)':'rgba(20,0,0,.13)';c.fillRect(Math.sin(a)*d,Math.cos(a)*d,3+r()*20,2+r()*6);}
  const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;map.anisotropy=low?2:8;return map;
}
function gear(teeth,r){
  const p=new Parts(),w=TAU/teeth;
  p.ring(r,.13,GOLD,0,48).ring(r-.34,.07,PALE,.04,48);
  for(let i=0;i<teeth;i++)p.box(.62*r*w,.34,.30,mat4(Math.sin(i*w)*(r+.2),Math.cos(i*w)*(r+.2),0,0,0,-i*w),GOLD);
  // 彎成浪形的輪輻
  for(let i=0;i<6;i++){let q=null;for(let j=0;j<=5;j++){const k=j/5,a=i*TAU/6+.85*k*k,d=.36+(r-.42)*k,x=[Math.sin(a)*d,Math.cos(a)*d,0];if(q)p.rod(q,x,.085,GOLD);q=x;}}
  p.add(new T.SphereGeometry(.33,seg(9),seg(6)),mat4(0,0,.12),'#ffd9a0',{glow:.8});p.ring(.42,.07,PALE,.1,20);
  return p.done();
}
function wheelFrame(){
  const p=new Parts();for(const [r,t,c,z] of [[4.62,.16,GOLD,.42],[4.92,.07,PALE,.50],[7.02,.05,GOLD,.20],[8.12,.20,GOLD,.10],[7.90,.07,PALE,.28],[8.62,.10,GOLD,-.02]])p.ring(r,t,c,z);
  for(let i=0;i<48;i++){const a=i*TAU/48,s=Math.sin(a),c=Math.cos(a);p.box(.52,.46,.34,mat4(s*8.78,c*8.78,-.02,0,0,-a),i%4?GOLD:PALE);if(i%2===0)p.add(new T.SphereGeometry(.12,seg(7),seg(5)),mat4(s*8.38,c*8.38,.14),'#ffd28a',{glow:.85});}
  for(let i=0;i<9;i++){const a=(i+.5)*TAU/9,s=Math.sin(a),c=Math.cos(a);for(const q of [-.17,.17])p.rod([Math.sin(a+q)*4.75,Math.cos(a+q)*4.75,.30],[Math.sin(a+q)*8.0,Math.cos(a+q)*8.0,.22],.06,GOLD);}
  return p.done();
}
// 九枚砝碼印：繞著秤面走的銅砝碼，中間嵌一道光
function seal(){
  const p=new Parts();p.lathe([[.001,-.62],[.60,-.62],[.52,.22],[.22,.34],[.20,.52],[.30,.58],[.001,.62]],null,'#b9793a',{},16);p.add(new T.TorusGeometry(.20,.055,6,16),mat4(0,.82,0),PALE);
  for(const y of [-.50,.10])p.add(new T.TorusGeometry(y<0?.60:.545,.04,5,24),mat4(0,y,0,Math.PI/2),PALE);p.add(new T.CylinderGeometry(.575,.60,.10,18,1,true),mat4(0,-.20,0),'#ffb44a',{glow:1});return p.done();
}
export function lampship(){ // 秤燈：雙層燈環，下掛一枚燈心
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
function weigher(low){ // 司秤人像：兜帽長袍，雙手捧著一座秤，腰側提燈
  const p=new Parts(),o={metal:.05},prof=[[2.05,0],[1.95,.4],[1.62,2.2],[1.34,4.2],[1.18,5.6],[1.30,6.6],[1.42,7.25],[1.05,7.85],[.58,8.15]];
  const g=new T.LatheGeometry(prof.map(q=>new T.Vector2(...q)),low?22:44),v=g.attributes.position;
  for(let i=0;i<v.count;i++){const x=v.getX(i),y=v.getY(i),z=v.getZ(i),a=Math.atan2(x,z),k=1+.085*Math.sin(a*11+y*.35)*(1-smooth(5.2,7.4,y))+.03*Math.sin(a*23);v.setXYZ(i,x*k*1.08,y,z*k*.80);}
  p.add(g,null,STONE,o);p.box(4.7,.7,3.7,mat4(0,-.3,0),'#6f6557',o).box(4.2,.35,3.3,mat4(0,.12,0),'#867a69',o);
  // 披肩、兜帽與帽裡的黑暗
  p.lathe([[1.75,0],[1.62,.7],[1.2,1.35],[.62,1.75]],mat4(0,6.15,0,0,0,0,1.02,1,.82),'#a3967f',o,24);
  { // 兜帽：正面往內凹成一個深洞，帽尖向後垂，帽緣有一圈厚邊
    const h=new T.SphereGeometry(1,low?18:30,low?14:24),q=h.attributes.position;
    for(let i=0;i<q.count;i++){let x=q.getX(i),y=q.getY(i),z=q.getZ(i);const e=Math.hypot(x/.60,(y+.10)/.78),inside=z>0&&e<1;
      if(inside)z=-.10+.35*e*e;else if(z>0&&e<1.28)z+=.17*(1-(e-1)/.28);
      const back=Math.max(0,-z)*Math.max(0,y+.2);q.setXYZ(i,x*.94*(1-.16*Math.max(0,y)),y*1.22+back*.30,z*1.06-back*.75);}
    p.add(h,mat4(0,8.55,.02),'#a79a83',{metal:.05,shade:(x,y,z)=>{const e=Math.hypot(x/.52,(y-8.42)/.86);return z>-.25&&z<.75&&e<.98?.04+.5*Math.pow(e,6):1;}});
  }
  // 袖與手
  for(const s of [-1,1]){p.rod([s*1.35,7,.25],[s*.95,5.4,1.35],.40,'#9c8f7a',o).rod([s*.95,5.4,1.35],[s*.12,5.55+s*.35,1.72],.32,'#a3967f',o);p.add(new T.SphereGeometry(.27,seg(7),seg(6)),mat4(s*.10,5.58+s*.35,1.78),'#b8ab93',o);}
  p.rod([0,.2,1.8],[0,10.4,1.8],.11,GOLD);p.rod([-1.9,10.05,1.8],[1.9,10.55,1.8],.09,PALE);p.add(new T.SphereGeometry(.26,seg(9),seg(7)),mat4(0,10.6,1.8),PALE);
  for(const s of [-1,1]){const y=10.3+s*.25;for(const q of [-.55,.55])p.rod([s*1.9,y,1.8],[s*1.9+q,y-1.9,1.8],.022,GOLD);p.lathe([[.001,-.34],[.42,-.24],[.66,0],[.70,.03]],mat4(s*1.9,y-1.9,1.8),GOLD,{},14);if(s<0)p.add(new T.ConeGeometry(.5,.42,9),mat4(s*1.9,y-1.72,1.8),'#ffc85a',{glow:.8});else p.lathe([[.001,0],[.34,0],[.30,.34],[.14,.40],[.14,.52],[.001,.52]],mat4(s*1.9,y-1.95,1.8),'#5a4634',{},10);}
  p.rod([1.35,5.2,1.1],[1.35,4.1,1.1],.03,GOLD);p.add(new T.OctahedronGeometry(.36,0),mat4(1.35,3.7,1.1,0,0,0,1,1.45,1),'#ffd084',{glow:1});for(const y of [4.18,3.2])p.box(.5,.07,.5,mat4(1.35,y,1.1),GOLD);
  return p.done();
}
export function grandeur(H,low){
  const g=new T.Group();H.g.add(g);cut=low?.5:1;
  const u={heat:{value:0},power:{value:0}},mat=brass(u,low),mesh=(geo,parent=g)=>{const m=new T.Mesh(geo,mat);parent.add(m);return m;};
  const pivot=new T.Group();pivot.position.set(HELM.x,HELM.y,HELM.z);pivot.rotation.x=HELM.lean;g.add(pivot);
  const map=chart(low),gu={map:{value:map},heat:u.heat,power:u.power,clock:{value:0},dim:{value:1},turn:{value:0}};
  // 外圈慢慢轉，內圈的秤面不動
  const glass=new T.Mesh(new T.CircleGeometry(8.0,72),new T.ShaderMaterial({uniforms:gu,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform sampler2D map;uniform float heat,power,clock,dim,turn;varying vec2 v;
    void main(){vec2 q=v*2.-1.;float r=length(q),face=1.-step(.570,r),t=turn*(1.-face),a=atan(q.y,q.x);vec2 w=mat2(cos(t),sin(t),-sin(t),cos(t))*q;vec3 c=texture2D(map,w*.5+.5).rgb;float lum=max(c.r,max(c.g,c.b));
      float tide=.80+.20*sin(r*8.-clock*.9)+.14*sin(a*3.+clock*.2),thick=.76+.24*sin(w.x*71.+sin(w.y*53.)*2.)*sin(w.y*67.+sin(w.x*39.)*2.);
      vec3 rose=pow(c,vec3(1.25))*mix(vec3(1.),vec3(1.45,.66,.44),heat*.75)*tide*thick*(.85+2.2*lum*lum*lum)*(1.+1.6*power)*mix(1.5,.72,smoothstep(.58,1.,r))*dim;
      c=mix(rose,c*mix(vec3(1.05),vec3(1.2,.86,.72),heat*.6)*(1.+.5*power),face);gl_FragColor=vec4(c,1.);}`}));glass.position.z=.32;pivot.add(glass);
  const back=new T.Mesh(new T.CircleGeometry(8.4,48),new T.MeshBasicMaterial({color:'#0a0604'}));back.position.z=-.30;pivot.add(back);
  const frame=mesh(wheelFrame(),pivot),seals=new T.InstancedMesh(seal(),mat,9),o=new T.Object3D();seals.frustumCulled=false;pivot.add(seals);
  const cogs=[[-10.3,-4.6,1.9,-1],[-12.7,-1.9,1.6,1.19],[10.3,-4.6,1.9,-1],[12.7,-1.9,1.6,1.19],[-10.6,4.4,1.5,1.27],[10.6,4.4,1.5,1.27]],cog=new T.InstancedMesh(gear(18,1),mat,6);cog.frustumCulled=false;pivot.add(cog);
  const ru={heat:u.heat,power:u.power,clock:gu.clock},rays=new T.Mesh(new T.PlaneGeometry(30,30),new T.ShaderMaterial({uniforms:ru,transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexShader:'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v;uniform float heat,power,clock;void main(){float r=length(v),a=atan(v.y,v.x);float s=pow(.5+.5*sin(a*18.+clock*.12),5.)*.6+pow(.5+.5*sin(a*7.-clock*.2+1.),3.)*.5,k=smoothstep(1.,.25,r)*smoothstep(.18,.42,r);gl_FragColor=vec4(mix(vec3(.95,.62,.24),vec3(1.25,.40,.10),heat)*s*k*(.09+.75*power),1.);}`}));rays.position.z=1.4;rays.renderOrder=2;pivot.add(rays);
  const lamps=new T.InstancedMesh(lampship(),mat,4),men=new T.InstancedMesh(weigher(low),mat,4);lamps.frustumCulled=men.frustumCulled=false;
  // 人像立在壁柱前，跟壁柱一樣擋路
  const stand=[2,6,12,16].map(n=>{const a=(n+.5)*TAU/20,x=Math.sin(a)*23.4,z=Math.cos(a)*23.4;H.col.circle(x,z,2.1,9);return {x,y:.5,z,a};});
  // 人像傾倒：沿著牆歪過去，靠在隔壁的壁柱上。k 從 0 到 1；底座留在原地，擋路範圍不變
  const pose=(i,k)=>{const {x,y,z,a,s=1}=stand[i],e=k*k*(3-2*k),w=e*(i%2?-1:1)*.40+Math.sin(k*9.42)*.03*(1-k);o.position.set(x,y-.25*e,z);o.rotation.set(0,a+Math.PI,0);o.quaternion.multiply(lean.setFromAxisAngle(front,w));o.scale.setScalar(s);o.updateMatrix();men.setMatrixAt(i,o.matrix);};
  const lean=new T.Quaternion(),front=new T.Vector3(0,0,1);let fell=-1;const fall=k=>{if(k===fell)return;fell=k;for(let i=0;i<4;i++)pose(i,Math.min(1,Math.max(0,k*1.5-(i%3)*.25))*(i===0||i===3||k>1?1:0));men.instanceMatrix.needsUpdate=true;};

  const hang=[.95,2.05,4.23,5.33].map((a,i)=>({a,x:Math.sin(a)*13.5,z:Math.cos(a)*13.5,p:i*1.7,fall:i===0||i===2}));let sway=1;
  const lampPose=(clock,drop)=>{hang.forEach((q,i)=>{const w=sway*(.16*Math.sin(clock*1.05+q.p)),v=sway*(.12*Math.cos(clock*.93+q.p*2)),L=14;let y=16.2+L*(1-Math.cos(w)*Math.cos(v)),t=q.fall?Math.max(0,drop-i*.13):0,tilt=0;if(t>0){y=Math.max(.95,y-8.2*t*t);tilt=y>1?t*.35:.30;}
      o.position.set(q.x+Math.sin(w)*L*(t>0?.5:1),y,q.z+Math.sin(v)*L*(t>0?.5:1));o.rotation.set(-v+tilt,q.a,w+tilt*.6);o.scale.setScalar(1);o.updateMatrix();lamps.setMatrixAt(i,o.matrix);});lamps.instanceMatrix.needsUpdate=true;};g.add(lamps,men);
  // 石面光斑
  const pu={glass:{value:H.glassMap},rose:{value:map},heat:u.heat,power:u.power,clock:gu.clock,level:{value:1},turn:gu.turn};
  const pool=new T.Mesh(new T.CircleGeometry(25.6,64).rotateX(-Math.PI/2),new T.ShaderMaterial({uniforms:pu,transparent:true,depthWrite:false,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-2,vertexShader:'varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 w;uniform sampler2D glass,rose;uniform float heat,power,clock,level,turn;
    void main(){vec2 q=w.xz;float r=length(q),ang=atan(q.x,q.y),sec=.31415927,a=(fract(ang/sec+.5)-.5)*sec;vec2 uv=vec2(.5+tan(a)*r/4.6,(r-11.)/13.);
      float in1=step(abs(uv.x-.5),.46)*smoothstep(0.,.16,uv.y)*(1.-smoothstep(.82,1.,uv.y));vec3 c=pow(texture2D(glass,uv).rgb,vec3(1.4))*in1*.62;
      vec2 h=(q-vec2(0.,-6.5))/vec2(8.4,11.8);float d=length(h),in2=(1.-smoothstep(.94,1.,d))*smoothstep(.54,.60,d),s=sin(turn),k=cos(turn);vec2 hu=mat2(k,s,-s,k)*h;c=mix(c,pow(texture2D(rose,.5+hu*vec2(.5,-.5)).rgb,vec3(1.3)),in2);
      // 光裡有慢慢飄的粉塵影子
      c*=.62+.38*sin(q.x*.9+clock*.35+sin(q.y*.7-clock*.2)*2.)*sin(q.y*.8-clock*.3);c*=mix(vec3(1.),vec3(1.4,.66,.42),heat*.7);gl_FragColor=vec4(c*level*(1.+power)*(1.-smoothstep(23.,25.4,r)),1.);}`}));pool.position.y=.06;pool.renderOrder=1;g.add(pool);
  fall(0);lampPose(0,0);let spin=0,turn=0,rate=.05,hit=0;
  return H.grand={fall,u,pool,rays,men,lamps,mat,
    step(dt,b,play){const dead=b&&b.st==='dead',shift=b&&b.st==='shift',hot=b&&b.phase===3?(dead?1-smooth(1.8,3.6,b.t):shift?smooth(.4,2,b.t):1):0,surge=shift?Math.sin(Math.PI*smooth(.05,2.5,b.t)):dead?smooth(1.6,3.4,b.t)*.9:0;
      u.heat.value+=(hot-u.heat.value)*(1-Math.exp(-3*dt));u.power.value+=(surge-u.power.value)*(1-Math.exp(-5*dt));gu.clock.value+=dt;
      if(shift&&b.t>2.2)hit=Math.max(hit,1);if(b&&(b.st==='pin'||b.st==='stun')&&b.t<.1)hit=Math.max(hit,.8);if(dead&&b.t>2.1&&b.t<2.4)hit=1.3;hit*=Math.exp(-.42*dt);if(b)fall(b.phase===3?(shift?smooth(2.2,3.4,b.t):dead?1+smooth(2.1,3.4,b.t):Math.max(1,fell)):0);sway=.10+hit;lampPose(gu.clock.value,dead?b.t-2.5:0);
      rate+=((dead?.02:.05+.05*hot+surge*1.5)-rate)*(1-Math.exp(-3*dt));turn+=rate*dt;spin+=(.35+rate*4)*dt;gu.turn.value=turn;
      cogs.forEach(([x,y,s,v],i)=>{o.position.set(x,y,-.6);o.rotation.set(0,0,spin*v+(i%2)*.17);o.scale.setScalar(s);o.updateMatrix();cog.setMatrixAt(i,o.matrix);});cog.instanceMatrix.needsUpdate=true;
      for(let i=0;i<9;i++){const a=i*TAU/9-turn*1.6;const sy=Math.cos(a)*9.75+.10*Math.sin(gu.clock.value*1.4+i),q=dead?Math.max(0,b.t-2.3-i*.13):0,ly=Math.max(-15.05,sy-7.5*q*q),land=q>0?Math.min(1,q):0;o.position.set(Math.sin(a)*9.75,ly,.35+land*(1.6+(i%3)*1.5));o.rotation.set(land*(i%2?1.35:-.3),(land?i*1.7:gu.clock.value*.5)+i,.06*Math.sin(gu.clock.value+i));o.scale.setScalar(.86);o.updateMatrix();seals.setMatrixAt(i,o.matrix);}seals.instanceMatrix.needsUpdate=true;
      gu.dim.value+=((play?.50:shift?.34:.86)-gu.dim.value)*(1-Math.exp(-4*dt));pu.level.value+=((play?.18:.62)-pu.level.value)*(1-Math.exp(-6*dt));
    }};
}
