// 千糧成衡：換階段時，散落的穀粒飛起來，拼成一座巨大的天平；落蹄的瞬間整座崩散。
// 每一粒的起點、天平上的位置、炸開的方向都存在幾何裡，由著色器按時間計算，一次繪製。
import * as T from 'three';
import {rng,TAU} from './util.js';
export const SLAM=2.2; // 和 boss.js 換階段的落蹄時間一致
export function balance(H,low){
  const r=rng(2941),geo=new T.InstancedBufferGeometry();
  // 一粒麥：兩頭尖、中間鼓的長粒
  const xyz=[];for(let i=0;i<6;i++){const a=i*TAU/6,b=(i+1)*TAU/6,p=[Math.cos(a)*.52,Math.sin(a)*1.0,0],q=[Math.cos(b)*.52,Math.sin(b)*1.0,0];xyz.push(...p,...q,0,0,.34,...q,...p,0,0,-.34);}
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  const home=[],from=[],face=[],info=[],V=(x,y,z)=>new T.Vector3(x,y,z);
  // 目標：一座八公尺寬的天平。左盤盛著日輪，右盤盛著第九枚砝碼；柱頂是一束麥穗
  const put=(p,nor,size,kind,tone)=>{home.push(p.x*1.12,p.y*1.12+1.0,p.z-6.4);face.push(nor.x,nor.y,nor.z);const a=r()*TAU,d=9+r()*14;from.push(Math.sin(a)*d,.1+r()*.2,Math.cos(a)*d);info.push(size,kind,tone,r());};
  const line=(p,q,k,w,kind,tone,s=.17)=>{for(let i=0;i<k;i++){const v=p.clone().lerp(q,(i+r())/k);v.x+=(r()-.5)*w;v.y+=(r()-.5)*w;v.z+=(r()-.5)*w;put(v,V(r()-.5,r()-.5,1).normalize(),s+r()*.09,kind,tone);}};
  const disc=(c,R,k,kind,tone,z=0)=>{for(let i=0;i<k;i++){const a=r()*TAU,d=Math.sqrt(r())*R;put(V(c.x+Math.cos(a)*d,c.y+Math.sin(a)*d,c.z+z),V((r()-.5)*.5,(r()-.5)*.5,1).normalize(),.20+r()*.14,kind,typeof tone==='function'?tone(d/R,a):tone);}};
  const m0=low?1:2.9,q=k=>Math.max(3,Math.round(k*m0)),tilt=.16,L=V(-6.1,11.4-6.1*tilt,0),Rr=V(6.1,11.4+6.1*tilt,0);
  line(V(0,0,0),V(0,12.2,0),q(62),.55,2,1,.22);for(const s of [-1,1]){line(V(s*2.6,.2,0),V(0,2.4,0),q(12),.3,2,.9);line(V(s*2.7,.1,0),V(0,.1,0),q(10),.3,0,.2);}
  line(L,V(0,11.7,0),q(34),.30,2,1,.2);line(V(0,11.7,0),Rr,q(34),.30,2,1,.2);
  for(const [e,s] of [[L,-1],[Rr,1]]){const y=e.y-6.2;for(const x of [-2.1,0,2.1])line(e,V(e.x+x,y,0),q(15),.08,0,.6,.13);
    for(let i=0;i<q(56);i++){const u=r()*2-1,b=(1-u*u)*1.15;put(V(e.x+u*2.35,y-r()*b,(r()-.5)*.8),V(u*.4,-.4,1).normalize(),.22+r()*.12,0,.3+.5*r());}
    if(s<0){disc(V(e.x,y+1.65,0),1.35,q(46),1,d=>.02+d*.30);for(let i=0;i<16;i++){const a=i*TAU/16;line(V(e.x+Math.cos(a)*1.5,y+1.65+Math.sin(a)*1.5,0),V(e.x+Math.cos(a)*(i%2?2.0:2.5),y+1.65+Math.sin(a)*(i%2?2.0:2.5),0),q(2.4),.06,1,.12,.16);}}
    else{for(let i=0;i<q(54);i++){const h=r(),w=1.02+.42*h;put(V(e.x+(r()*2-1)*w,y+.25+h*2.1,(r()-.5)*.7),V((r()-.5)*.4,0,1).normalize(),.24+r()*.12,1,.62+.30*h);}for(let i=0;i<q(12);i++){const a=r()*TAU;put(V(e.x+Math.cos(a)*.5,y+2.75+Math.sin(a)*.42,0),V(0,0,1),.16,2,1);}}}
  for(let j=0;j<7;j++){const a=(j-3)*.26,tip=V(Math.sin(a)*4.6,12.1+Math.cos(a)*4.4,0);line(V(0,12,0),tip,q(9),.06,2,1,.12);for(let k=0;k<q(8);k++){const u=.45+.55*r(),s=r()>.5?1:-1;put(V(tip.x*u+s*.32*Math.cos(a),12.1+(tip.y-12.1)*u-s*.32*Math.sin(a),(r()-.5)*.3),V(s*.5,.2,1).normalize(),.22+r()*.08,1,.08+.2*u);}}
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
    vec3 stain(float k){vec3 a=vec3(1.,.90,.52),b=vec3(1.,.56,.08),c=vec3(.95,.18,.06),d=vec3(.50,.03,.20);return k<.33?mix(a,b,k*3.):k<.66?mix(b,c,k*3.-1.):mix(c,d,k*3.-2.);}
    void main(){float near=length(cameraPosition-vP);if(near<6.5&&fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))>smoothstep(2.4,6.5,near))discard; // 貼近鏡頭的碎片淡出
      vec3 n=normalize(cross(dFdx(vP),dFdy(vP))),v=normalize(cameraPosition-vP);float f=1.-abs(dot(n,v)),q=vI.w;
      // 麥粒：正對處深、側緣亮，帶一道中縫
      float facet=.5+.5*dot(n,normalize(vec3(-.4,.8,.45))),crack=pow(1.-abs(sin(dot(vP,vec3(1.9,2.7,1.3))+3.*sin(vP.y*1.7+q*6.))),22.);
      vec3 ice=mix(vec3(.16,.075,.012),vec3(.86,.50,.11),facet*facet)+vec3(1.,.78,.40)*(f*f*f*.45+crack*.12);ice+=vec3(1.1,.28,.05)*heat*f*f*.45;
      vec3 sail=pow(stain(clamp(vI.z*.92+(q-.5)*.22,0.,.999)),vec3(1.7))*(.30+.55*q);
      vec3 c=vI.y>1.5?mix(vec3(1.35,1.0,.48),vec3(1.6,.86,.32),heat)*1.35:vI.y>.5?mix(ice*.9,sail,.86*vK):ice*(.75+.55*max(0.,n.y));
      vec3 r=reflect(-v,n);c+=vec3(1.,.93,.8)*pow(max(0.,dot(r,normalize(vec3(.1,.55,-.8)))),18.)*1.6;
      // 拼好後從內部亮起，炸開瞬間最亮
      float charge=smoothstep(slam-.75,slam,age)*(1.-smoothstep(0.,.55,vB));c*=1.+charge*(.85+.4*sin(clock*31.+q*20.));c+=c*exp(-vB*7.)*step(.0001,vB)*2.;
      gl_FragColor=vec4(c,1.);}`}));
  m.frustumCulled=false;m.visible=true;H.g.add(m);
  return {mesh:m,u,hide(){m.visible=false;u.age.value=-1;},step(b,dt){
    const on=b.st==='shift'&&b.t>.05;if(on&&!this.on){m.position.copy(b.p);m.rotation.y=b.yaw;u.size.value=b.phase===3?1:.78;}
    // 換階段的狀態比碎片落地早結束，自己把剩下的時間走完
    if(on)u.age.value=b.t;else if(this.on||u.age.value>0)u.age.value+=dt;this.on=on;if(u.age.value>SLAM+2.6)u.age.value=-1;
    if(!on&&u.age.value>0&&u.age.value<SLAM)u.age.value=-1;m.visible=u.age.value>0;u.heat.value=+(b.phase===3);u.clock.value+=dt;
  }};
}
