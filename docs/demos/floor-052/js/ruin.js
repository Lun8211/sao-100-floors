// 大秤房留下的破壞：換階段、鏈緊撞停和重踏會把地磚砸裂，石板翹起、碎磚四散；第三階段起彩窗整排爆開。
// 碎塊的飛行、落點都在著色器裡算，三次繪製；純畫面，不擋路、不影響判定。
import * as T from 'three';
import {rng,smooth,TAU} from './util.js';
const SLOTS=5,R=27;
export function ruin(H,low){
  const g=new T.Group();H.g.add(g);const r=rng(6117);
  // 五個落點：兩次換階段、撞停、輪流使用的兩次重踏。xyz＝位置與力道，age＝砸下後幾秒
  const u={at:{value:Array.from({length:SLOTS},()=>new T.Vector4(0,0,0,0))},age:{value:new Array(SLOTS).fill(99)},live:{value:0},heat:{value:0},clock:{value:0}},on=[0,0,0,0,0];
  const lit=`vec3 shade(vec3 n,vec3 base,float hot,vec3 w){vec3 l=vec3(.30,.25,.20)+vec3(1.05,.86,.60)*max(0.,dot(n,normalize(vec3(.25,.9,.35))))+mix(vec3(.34,.22,.10),vec3(1.3,.45,.12),heat)*max(0.,.35-n.y*.65);return base*l+mix(vec3(1.7,.85,.22),vec3(2.2,.62,.12),heat)*hot;}`;
  // ── 掀起的石板與碎塊：同一個不規則稜柱，大塊圍著坑翹起，小塊拋出去後停在地上 ──
  {const n=low?26:64,sides=6,xyz=[],idx=[];const ring=Array.from({length:sides},(_,i)=>[Math.cos(i*TAU/sides)*(.78+.22*Math.sin(i*2.3+1)),Math.sin(i*TAU/sides)*(.80+.20*Math.cos(i*3.1))]);
    const tri=(...p)=>p.forEach(q=>xyz.push(...q));for(let i=0;i<sides;i++){const [a,b]=ring[i],[c,d]=ring[(i+1)%sides];tri([0,.5,0],[c*.94,.5,d*.94],[a*.94,.5,b*.94]);tri([a*.94,.5,b*.94],[c*.94,.5,d*.94],[c,-.5,d]);tri([a*.94,.5,b*.94],[c,-.5,d],[a,-.5,b]);}
    const geo=new T.InstancedBufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));const A=[],B=[];
    for(let s=0;s<SLOTS;s++)for(let i=0;i<n;i++){const big=i<n*.24;A.push(s,big?1:0,big?(i/(n*.24)+(r()-.5)*.055)*TAU:r()*TAU,r());B.push(big?2.7+r()*r()*3.2:3.2+Math.pow(r(),1.4)*6.4,big?.42+r()*1.0:.13+r()*r()*.42,r(),r());}
    geo.setAttribute('a',new T.InstancedBufferAttribute(new Float32Array(A),4));geo.setAttribute('b',new T.InstancedBufferAttribute(new Float32Array(B),4));geo.instanceCount=n*SLOTS;
    const m=new T.Mesh(geo,new T.ShaderMaterial({uniforms:u,vertexShader:`attribute vec4 a,b;uniform vec4 at[${SLOTS}];uniform float age[${SLOTS}];uniform float live;varying vec3 vW,vO;varying float vT,vS;
      mat3 rot(vec3 k,float t){float c=cos(t),s=sin(t);return mat3(c+k.x*k.x*(1.-c),k.x*k.y*(1.-c)+k.z*s,k.x*k.z*(1.-c)-k.y*s,k.x*k.y*(1.-c)-k.z*s,c+k.y*k.y*(1.-c),k.y*k.z*(1.-c)+k.x*s,k.x*k.z*(1.-c)+k.y*s,k.y*k.z*(1.-c)-k.x*s,c+k.z*k.z*(1.-c));}
      void main(){int s=int(a.x+.5);vec4 e=at[s];float t=age[s]-b.x*.018,big=a.y,pw=e.z,stay=1.-e.w;vec2 d=vec2(sin(a.z),cos(a.z));vT=t;vS=big;
        float in_=smoothstep(0.,.06,t)*stay,size=b.y*mix(1.,mix(.62,.52,big),live)*pw;vec3 p=position;vO=p;vec3 c;
        if(big>.5){ // 石板：外緣翹起，過頭一點再落定。實戰翹得低，免得遮住地上的預警
          float k=1.-exp(-9.*max(t,0.))*cos(14.*max(t,0.)),tilt=(.22+.85*b.z*b.z)*mix(1.,.34,live)*k;p*=vec3(size*(1.+.9*b.w),.20+.14*b.w,size*(1.25-.5*b.w));p.xz+=vec2(.18*size*p.z,.12*p.x);p=rot(vec3(0.,1.,0.),a.z+(fract(b.w*7.3)-.5)*1.5)*(rot(vec3(1.,0.,0.),-tilt)*p);
          c=vec3(d.x*b.x*pw,(.10+.36*b.z)*mix(1.,.25,live)*k-.06,d.y*b.x*pw);
        }else{float T_=.55+.55*b.z,f=clamp(t/T_,0.,1.),bounce=t>T_?abs(sin((t-T_)*9.))*exp(-(t-T_)*5.)*.35:0.;float reach=mix(1.2,b.x*pw*(.75+.5*pw),f)+.35*(1.-exp(-3.*max(0.,t-T_)));
          p*=size*vec3(1.,.72+.5*b.w,.85);p=rot(normalize(vec3(b.z-.5,b.w,a.w-.5)+1e-3),(f+.15*(1.-exp(-3.*max(0.,t-T_))))*(4.+9.*a.w))*p;c=vec3(d.x*reach,size*.34+4.*f*(1.-f)*(1.6+3.4*a.w)*pw+bounce,d.y*reach);}
        vec2 q=e.xy+c.xz;float far=length(q);if(far>R0)q*=R0/far;vec4 w=modelMatrix*vec4(vec3(q.x,c.y,q.y)+p*in_,1.);vW=w.xyz;gl_Position=in_>0.?projectionMatrix*viewMatrix*w:vec4(2.,2.,2.,1.);}`.replaceAll('R0',(R-1.6).toFixed(1)),
      fragmentShader:`uniform float heat;varying vec3 vW,vO;varying float vT,vS;${lit}
      float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
      void main(){vec3 n=normalize(cross(dFdx(vW),dFdy(vW)));float grit=.78+.34*h(floor(vO*9.))*.6+.2*h(floor(vW*23.));vec3 c=mix(vec3(.20,.125,.075),vec3(.36,.31,.26),h(floor(vO*2.+vS*7.)))*grit;float rim=smoothstep(.40,.5,vO.y)*smoothstep(.62,.9,length(vO.xz));c+=vec3(.6,.42,.22)*rim*.4;
        c=shade(n,c,exp(-max(0.,vT)*1.3)*.5*step(vO.y,.1)+vS*.10*(.6+.4*sin(vT*1.7))*step(vO.y,-.2),vW);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}));m.frustumCulled=false;g.add(m);}
  // ── 裂痕：從落點往外竄的深溝，溝底透光 ──
  {const xy=[],sl=[];for(let s=0;s<SLOTS;s++)for(const [a,b] of [[-1,-1],[-1,1],[1,1],[-1,-1],[1,1],[1,-1]]){xy.push(a,0,b);sl.push(s);}
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(xy,3));geo.setAttribute('slot',new T.Float32BufferAttribute(sl,1));
    const m=new T.Mesh(geo,new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3,vertexShader:`attribute float slot;uniform vec4 at[${SLOTS}];uniform float age[${SLOTS}];varying vec2 q,w;varying float vA,vP,vG;void main(){int s=int(slot+.5);vec4 e=at[s];vA=age[s];vP=e.z;vG=e.w;float r=10.5*e.z;q=position.xz;w=e.xy+q*r;q*=10.5;gl_Position=e.z>0.&&vA<90.?projectionMatrix*viewMatrix*vec4(w.x,.055+slot*.002,w.y,1.):vec4(2.,2.,2.,1.);}`,
      fragmentShader:`uniform float live,heat,clock;varying vec2 q,w;varying float vA,vP,vG;
      vec2 h2(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
      vec2 who;float cell(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(float(x),float(y)),r=o+.1+.8*h2(i+o)-f;float d=dot(r,r);if(d<a){b=a;a=d;who=i+o;}else if(d<b)b=d;}return sqrt(b)-sqrt(a);}
      void main(){float r=length(q);if(r>10.4||length(w)>${(R-.9).toFixed(1)})discard;vec2 dir=q/max(r,.01);float a=atan(q.y,q.x);
        // 放射狀的主裂縫加上近處的龜裂
        float spoke=9.,wob=.34*sin(r*1.7+3.*vP)+.16*sin(r*4.3);float k=abs(fract((a+wob/max(1.,r*.55))*spoke/6.28318)-.5)*6.28318/spoke*r,main_=1.-smoothstep(.06,.46*(1.-r/11.)+.07,k*(.55+.45*sin(a*5.+vP*9.)*sin(a*5.+vP*9.)+.35));
        float net=1.-smoothstep(.035,.15,cell(w*.72)),grow=smoothstep(0.,1.,vA*22./(r+1.));net*=1.-smoothstep(3.6,7.8,r);float crack=max(main_*(1.-smoothstep(6.,10.4,r)),net)*smoothstep(r-.5,r+.5,vA*46.);
        float pit=1.-smoothstep(1.4,3.4,r+.5*sin(a*7.));float glow=(.45+2.6*exp(-vA*1.1)+.18*sin(clock*2.-r))*mix(1.,.45,live);
        vec3 c=mix(vec3(.012,.012,.016),mix(vec3(1.7,.85,.22),vec3(2.4,.60,.10),heat)*glow,crack*(1.-smoothstep(2.,10.,r))*.85);// 裂開的地面高低不平：每一格深淺不同
        float sag=(.10+.42*h2(who+5.).x)*(1.-smoothstep(4.5,8.5,r))*step(r,vA*46.);float al=max(crack*.96,max(pit*.62,sag))*mix(1.,.62,live)*(1.-vG);gl_FragColor=vec4(c,al);}`}));m.frustumCulled=false;m.renderOrder=1.5;g.add(m);}
  // ── 彩窗碎裂：玻片從窗框噴進來，落在牆邊。窗洞本身由 assay.js 的窗材質畫 ──
  const wu={age:{value:-1},heat:u.heat};
  {const n=low?240:760,geo=new T.InstancedBufferGeometry(),A=[],B=[],C=[];geo.setAttribute('position',new T.Float32BufferAttribute([-.5,-.6,0,.62,-.3,0,-.1,.7,0],3));
    const pal=['#ffbd3d','#fff5a8','#f49326','#ffe589','#28617b','#2f93a8','#cf5a31','#713626'].map(q=>new T.Color(q)),bays=[];for(let i=1;i<20;i++)if(i!==10)bays.push(i);
    for(let i=0;i<n;i++){const k=bays[i%bays.length],a=k*TAU/20,q=pal[Math.floor(r()*pal.length)];A.push(a,(r()-.5)*4.2,4.6+r()*11.4,k%2);B.push(r(),r(),r(),.16+r()*r()*.55);C.push(q.r,q.g,q.b);}
    for(const [k,v,s] of [['a',A,4],['b',B,4],['tone',C,3]])geo.setAttribute(k,new T.InstancedBufferAttribute(new Float32Array(v),s));geo.instanceCount=n;
    const m=new T.Mesh(geo,new T.ShaderMaterial({uniforms:wu,side:T.DoubleSide,vertexShader:`attribute vec4 a,b;attribute vec3 tone;uniform float age;varying vec3 vC;varying float vG;
      void main(){float t=age-(a.w>.5?0.:9.6)-b.x*.22;vec2 o=vec2(sin(a.x),cos(a.x)),s=vec2(o.y,-o.x);float vy=1.5*b.y,fall=(vy+sqrt(vy*vy+19.6*(a.z-.06)))/9.8,q=clamp(t,0.,fall);
        float r=25.5-(1.6+7.5*b.y*b.y)*q/fall*1.25-.5*q,y=max(.06,a.z+vy*q-4.9*q*q),spin=q*(5.+9.*b.z);float rest=step(fall,t);
        vec3 p=position*b.w;float c1=cos(spin),s1=sin(spin);p=vec3(p.x*c1-p.y*s1,p.x*s1+p.y*c1,0.);float tip=mix(spin*.8,1.5708,rest);p=vec3(p.x,p.y*cos(tip),p.y*sin(tip));
        vec3 w=vec3(o.x*r+s.x*(a.y+(b.x-.5)*2.*q),y+b.y*.03,o.y*r+s.y*(a.y+(b.x-.5)*2.*q))+vec3(s.x*p.x+o.x*p.z,p.y,s.y*p.x+o.y*p.z);
        vC=tone;vG=pow(abs(sin(spin*1.3+b.z*9.)),12.)*(1.-rest)+rest*.10;gl_Position=t>0.?projectionMatrix*viewMatrix*vec4(w,1.):vec4(2.,2.,2.,1.);}`,
      fragmentShader:`varying vec3 vC;varying float vG;uniform float heat;void main(){gl_FragColor=vec4(vC*(.75+heat*.25)+vG*vec3(2.4,1.9,1.2),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}));m.frustumCulled=false;g.add(m);var glass=m;}
  let turn=0,fade=[0,0,0,0,0],wasStomp=false;
  const hitAt=(s,x,z,p)=>{u.at.value[s].set(x,z,p,0);u.age.value[s]=0;on[s]=1;fade[s]=0;};
  const reset=()=>{for(let s=0;s<SLOTS;s++){u.at.value[s].set(0,0,0,0);u.age.value[s]=99;on[s]=0;fade[s]=0;}wasStomp=false;turn=0;g.visible=false;wu.age.value=-1;H.crackGlass?.(0,0);};
  // 開場預熱時留著，讓著色器先編好
  const out=H.ruin={g,u,reset,step(b,dt){const {st,t,phase}=b,play=b.G.mode==='play';u.clock.value+=dt;u.live.value=+play;u.heat.value+=((phase===3?1:0)-u.heat.value)*(1-Math.exp(-3*dt));
    const x=b.p.x,z=b.p.z,s=Math.sin(b.yaw),c=Math.cos(b.yaw);
    if(st==='shift'&&t>2.2&&t<2.6&&b.hit('ruin'))hitAt(phase===3?1:0,x,z,phase===3?1.12:.88);
    if(st==='pin'&&t<.3&&b.hit('ruin'))hitAt(2,x+s*4,z+c*4,.74);
    const stomp=st==='stm'&&!!b.once.h;if(stomp&&!wasStomp){hitAt(3+turn,x+s*3.6,z+c*3.6,.58);turn^=1;}wasStomp=stomp;
    // 重踏的碎塊九秒後沉回地面，換階段的留到戰鬥結束
    let any=false;for(let i=0;i<SLOTS;i++)if(on[i]){any=true;u.age.value[i]+=dt;if(i>1&&u.age.value[i]>9){fade[i]=Math.min(1,fade[i]+dt*.8);u.at.value[i].w=fade[i];if(fade[i]>=1){on[i]=0;u.at.value[i].z=0;}}}
    if(st==='shift'&&phase===3&&t>2.2&&wu.age.value<0)wu.age.value=0;if(wu.age.value>=0&&(wu.age.value<8||st==='dead'))wu.age.value+=dt;
    if(st==='dead'&&t>2.1&&wu.age.value>=0&&wu.age.value<9.6)wu.age.value=9.6;glass.visible=wu.age.value>=0;H.crackGlass?.(smooth(0,.25,wu.age.value),smooth(9.6,9.85,wu.age.value));
    g.visible=any||wu.age.value>=0;}};
  g.visible=true;return out;
}
