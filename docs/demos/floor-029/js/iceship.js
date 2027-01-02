// 冰舟升殿：換階段時，散在冰面上的碎片飛起來，拼成一艘昂起船首的冰船；落蹄的瞬間整艘炸開。
// 每一片的起點、船上的位置、炸開的方向都存在幾何裡，由著色器按時間計算，一次繪製。
import * as T from 'three';
import {rng,TAU} from './util.js';
export const SLAM=2.2; // 和 boss.js 換階段的落蹄時間一致
export function iceship(H){
  const low=H.W.q.low,N=low?520:1500,r=rng(2941),geo=new T.InstancedBufferGeometry();
  // 一片冰：扁的六角稜片，邊緣較薄
  const xyz=[];for(let i=0;i<6;i++){const a=i*TAU/6,b=(i+1)*TAU/6,p=[Math.cos(a)*(i%2?.86:1),Math.sin(a)*(i%2?1.05:.8),0],q=[Math.cos(b)*(i%2?1:.86),Math.sin(b)*(i%2?.8:1.05),0];xyz.push(...p,...q,0,0,.24,...q,...p,0,0,-.24);}
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  const home=[],from=[],face=[],info=[],n=new T.Vector3(),A=new T.Vector3(),B=new T.Vector3();
  // 船殼：和廳裡殘舟同一種線型，放大後船首朝上
  const hull=(u,a,s)=>{const w=Math.pow(Math.sin(Math.PI*(.04+u*.93)),.62),t=a*Math.PI/2;return new T.Vector3(s*Math.sin(t)*2.7*w,-Math.cos(t)*2.9*(.70+.30*w)+Math.pow(Math.abs(u-.5)*2,2.6)*2.7,(u-.5)*17);};
  // 船首朝鏡頭左前方、微微昂起，斜側面才看得出船形
  const rise=new T.Matrix4().makeRotationY(-.86).multiply(new T.Matrix4().makeRotationX(-.24)),lift=new T.Vector3(.4,8.6,-6.2);
  const put=(p,nor,size,kind,tone)=>{p.applyMatrix4(rise).add(lift);nor.transformDirection(rise);home.push(p.x,p.y,p.z);face.push(nor.x,nor.y,nor.z);const a=r()*TAU,d=9+r()*14;from.push(Math.sin(a)*d,.1+r()*.2,Math.cos(a)*d);info.push(size,kind,tone,r());};
  const nh=Math.floor(N*.50);
  for(let i=0;i<nh;i++){const s=i%2?1:-1,u=r()*.98+.01,a=Math.round(r()*7)/7,p=hull(u,a,s);A.copy(hull(Math.min(1,u+.01),a,s)).sub(p);B.copy(hull(u,Math.min(1.02,a+.02),s)).sub(p);n.crossVectors(A,B).normalize();if(n.x*s<0)n.negate();put(p,n.clone(),.30+r()*.26,0,u);}
  // 船舷、龍骨、桅杆與帆桁用較小、較亮的碎片連成線
  const line=(p,q,k,tone)=>{for(let i=0;i<k;i++){const v=p.clone().lerp(q,(i+r()*.5)/k);v.x+=(r()-.5)*.12;put(v,new T.Vector3(r()-.5,r()-.5,1).normalize(),.17+r()*.08,2,tone);}};
  const nl=low?14:34;for(const s of [-1,1])for(let j=0;j<8;j++)line(hull(j/8*.96+.02,1,s),hull((j+1)/8*.96+.02,1,s),nl/6|0||1,.9);
  for(let j=0;j<8;j++)line(hull(j/8*.96+.02,0,1),hull((j+1)/8*.96+.02,0,1),nl/6|0||1,.2);
  line(new T.Vector3(0,-1,.6),new T.Vector3(0,10.6,.2),nl,1);line(new T.Vector3(0,-1,-4.6),new T.Vector3(0,7.6,-4.9),nl*.7|0,1);line(new T.Vector3(-3.9,8.9,.7),new T.Vector3(3.9,8.9,.7),nl*.7|0,1);line(new T.Vector3(0,2.6,8.2),new T.Vector3(0,5.0,12.6),nl/2|0,1);line(new T.Vector3(0,5.,12.4),new T.Vector3(0,10.4,.3),nl/2|0,1);
  // 兩面大帆，鼓起來的弧面
  const left=N-info.length/4;for(let i=0;i<left;i++){const u=r(),v=r(),pick=i%10;let p,nor;
    if(pick<5){ // 主帆：橫桁下鼓起的方帆，上窄下寬
      const x=(u*2-1)*(2.9+1.3*(1-v)),b=Math.sin(Math.PI*u)*Math.sin(Math.PI*(.12+.80*v));p=new T.Vector3(x,1.7+v*7.1,.9+b*2.1);nor=new T.Vector3(-x*.10,-.25*Math.cos(Math.PI*v),1);
    }else if(pick<8){ // 船首三角帆
      const a=new T.Vector3(0,5.0,12.0),b=new T.Vector3(0,10.0,.9),c=new T.Vector3(0,2.7,2.2);let k=u,q=v;if(k+q>1){k=1-k;q=1-q;}p=a.multiplyScalar(k).add(b.multiplyScalar(q)).add(c.multiplyScalar(1-k-q));p.x=.95*Math.sin(Math.PI*Math.min(1,k*1.6+q*.8));nor=new T.Vector3(1,.1,.25);
    }else{ // 後桅斜帆
      p=new T.Vector3(.6*Math.sin(Math.PI*v),1.9+v*5.2*(.45+.55*(1-u)),-5.1-u*4.0);nor=new T.Vector3(1,0,-.15);}
    put(p,nor.normalize(),.34+r()*.22,1,pick<5?u:pick<8?v*.8:.2+u*.6);}
  for(const [k,a,z] of [['home',home,3],['from',from,3],['face',face,3],['info',info,4]])geo.setAttribute(k,new T.InstancedBufferAttribute(new Float32Array(a),z));
  geo.instanceCount=info.length/4;
  const u={age:{value:-1},heat:{value:0},size:{value:1},slam:{value:SLAM},clock:{value:0}};
  const m=new T.Mesh(geo,new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,vertexShader:`
    attribute vec3 home,from,face;attribute vec4 info;uniform float age,size,slam,clock;varying vec3 vP;varying vec4 vI;varying float vK,vB;
    mat3 basis(vec3 n){vec3 a=normalize(cross(abs(n.y)<.95?vec3(0.,1.,0.):vec3(1.,0.,0.),n));return mat3(a,cross(n,a),n);}
    vec3 spin(vec3 p,float a,float b){p.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xz;p.yz=mat2(cos(b),sin(b),-sin(b),cos(b))*p.yz;return p;}
    void main(){float q=info.w,wait=.18+home.y*.048+q*.22;float k=smoothstep(wait,wait+.62,age);vec3 goal=home*size;
      // 起飛：先被吸向中央，再繞半圈貼上船身
      float sw=(1.-k)*(1.6+q);vec3 a=from;a.xz=mat2(cos(sw),sin(sw),-sin(sw),cos(sw))*a.xz*(1.-.35*sin(k*3.1416));
      vec3 p=mix(a,goal,k*k*(3.-2.*k));p.y+=sin(k*3.1416)*(1.2+2.4*q);
      vec3 s=position*info.x*(1.+.25*size)*smoothstep(0.,.10,age);
      vec3 flat_=basis(face)*s,loose=spin(s,q*19.+age*(3.+q*5.),q*31.+age*(2.+q*4.));vec3 o=mix(loose,flat_,smoothstep(.72,1.,k));
      float t=max(0.,age-slam-q*.05);vB=t;
      if(t>0.){vec3 d=normalize(goal-vec3(0.,1.4,.5)+vec3(q-.5,q*.6,fract(q*7.)-.5)*2.);float v=7.+13.*fract(q*13.);
        float drag=(1.-exp(-1.5*t))/1.5;p=goal+d*v*drag;p.y+=2.2*t-5.2*t*t;p.y=max(p.y,.09+.12*q);
        o=spin(flat_,t*(4.+9.*q),t*(3.+7.*fract(q*5.)))*(1.-smoothstep(1.05+q*.6,1.7+q*.7,t));}
      p+=o;vP=(modelMatrix*vec4(p,1.)).xyz;vI=info;vK=k;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`,
    fragmentShader:`uniform float heat,age,slam,clock;varying vec3 vP;varying vec4 vI;varying float vK,vB;
    vec3 stain(float k){vec3 a=vec3(1.,.62,.16),b=vec3(1.,.20,.22),c=vec3(.62,.16,.85),d=vec3(.10,.42,1.);return k<.33?mix(a,b,k*3.):k<.66?mix(b,c,k*3.-1.):mix(c,d,k*3.-2.);}
    void main(){float near=length(cameraPosition-vP);if(near<6.5&&fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))>smoothstep(2.4,6.5,near))discard; // 貼近鏡頭的碎片淡出
      vec3 n=normalize(cross(dFdx(vP),dFdy(vP))),v=normalize(cameraPosition-vP);float f=1.-abs(dot(n,v)),q=vI.w;
      // 冰：越正對越深越透，越側面越亮；冰裡有一條條白色裂紋。熱階段只在邊緣染上火光，身體保持冷色
      float facet=.5+.5*dot(n,normalize(vec3(-.4,.8,.45))),crack=pow(1.-abs(sin(dot(vP,vec3(1.9,2.7,1.3))+3.*sin(vP.y*1.7+q*6.))),22.);
      vec3 ice=mix(vec3(.010,.085,.24),vec3(.06,.42,.78),facet*facet)+vec3(.45,.85,1.1)*(f*f*f*.55+crack*.35);ice+=vec3(1.1,.42,.10)*heat*f*f*.45;
      vec3 sail=pow(stain(clamp(vI.z*.92+(q-.5)*.22,0.,.999)),vec3(1.7))*(.30+.55*q);
      // 第三階段整艘燒成琥珀色，不讓彩帆襯在背後像翅膀
      sail=mix(sail,mix(vec3(.62,.10,.02),vec3(1.05,.52,.10),q)*(.45+.4*facet),heat);
      vec3 c=vI.y>1.5?mix(vec3(.9,1.05,1.2),vec3(1.5,1.,.5),heat)*1.5:vI.y>.5?mix(ice*.9,sail,.86*vK):ice*(.75+.55*max(0.,n.y));
      vec3 r=reflect(-v,n);c+=vec3(1.,.93,.8)*pow(max(0.,dot(r,normalize(vec3(.1,.55,-.8)))),18.)*1.6;
      // 拼好後從內部亮起，炸開瞬間最亮
      float charge=smoothstep(slam-.75,slam,age)*(1.-smoothstep(0.,.55,vB));c*=1.+charge*(.85+.4*sin(clock*31.+q*20.));c+=c*exp(-vB*7.)*step(.0001,vB)*2.;
      gl_FragColor=vec4(c,1.);}`}));
  m.frustumCulled=false;m.visible=true;H.g.add(m);
  return {mesh:m,u,hide(){m.visible=false;u.age.value=-1;},step(b,dt){
    const on=b.st==='shift'&&b.t>.05;if(on&&!this.on){m.position.copy(b.p);if(b.phase===3)m.position.y+=2.4;m.rotation.y=b.yaw;u.size.value=b.phase===3?1:.74;}
    // 換階段的狀態比碎片落地早結束，自己把剩下的時間走完
    if(on)u.age.value=b.t;else if(this.on||u.age.value>0)u.age.value+=dt;this.on=on;if(u.age.value>SLAM+2.6)u.age.value=-1;
    if(!on&&u.age.value>0&&u.age.value<SLAM)u.age.value=-1;m.visible=u.age.value>0;u.heat.value=b.U.uHot.value;u.clock.value+=dt;
  }};
}
