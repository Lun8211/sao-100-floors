// 野外的大景：峽谷河水與瀑布、腳邊的草、遠處的農莊與麥堆、司秤塔正面的日麥大窗與塔頂燈火。
// 都不改地形和任務位置。農莊和麥堆擺在離路十六公尺以外的空地，有碰撞；草、水、燈純畫面。
import * as T from 'three';
import {hedgerow,drift} from './hedgerow.js';
import {festoon} from './lumen.js';
import {Kit,mat4,heapGeo} from './build.js';
import {rng,TAU,smooth,clamp} from './util.js';
import {TOWN,TOWER,FIELD,gz,gw,gorge,pathD} from './world.js';
import {reserved} from './freight.js';
import {house,silo,lantern,IR2,WD} from './city.js';
import {chart} from './grandeur.js';
const RIVER=-31;
// ── 河：沿峽谷彎曲的水面，照天色、太陽和崖壁的陰影上色 ──
function river(W){
  const n=150,P=[],Q=[],I=[];for(let i=0;i<=n;i++){const x=-420+840*i/n,c=gz(x),w=gw(x)*1.02+4;for(let j=0;j<=6;j++){const t=j/3-1;P.push(x,0,c+w*t);Q.push(t,x);}if(i)for(let j=0;j<6;j++){const a=(i-1)*7+j,b=a+7;I.push(a,a+1,b,b,a+1,b+1);}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('bank',new T.Float32BufferAttribute(Q,2));g.setIndex(I);const F=W.firm.u;
  const m=new T.Mesh(g,W.riverMat=new T.ShaderMaterial({uniforms:{uN:{value:W.noise},uT:W.su.uT,uO:W.landO,sun:F.sun,key:F.key,amb:F.amb,air:F.air,dusk:F.dusk,low:F.low,night:F.night},
    vertexShader:'attribute vec2 bank;varying vec3 w;varying vec2 b;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;b=bank;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader:`varying vec3 w;varying vec2 b;uniform sampler2D uN;uniform float uT,low,night;uniform vec3 sun,key,amb,air,dusk;
    float h(vec2 p){return texture2D(uN,p*vec2(.030,.055)+vec2(-uT*.020,uT*.003)).a*.5+texture2D(uN,p*vec2(.085,.13)+vec2(-uT*.045,-uT*.010)).r*.32+texture2D(uN,p*vec2(.31,.40)+vec2(-uT*.10,uT*.03)).a*.18;}
    void main(){float d=distance(cameraPosition,w),e=.35+d*.004;float c=h(w.xz);vec3 n=normalize(vec3((c-h(w.xz+vec2(e,0.)))*(2.6/e)*.35,1.,(c-h(w.xz+vec2(0.,e)))*(2.6/e)*.35));
      vec3 v=normalize(cameraPosition-w),r=reflect(-v,n);r.y=abs(r.y);float fr=.03+.97*pow(1.-max(0.,dot(n,v)),4.5);
      // 反射：越平越照到天邊，越陡越照到頭頂；靠岸的地方照到崖壁
      vec3 sky=mix(air*1.25+dusk*low*(1.-night)*.55*pow(max(0.,dot(normalize(vec3(r.x,0.,r.z)),normalize(vec3(sun.x,.001,sun.z)))),2.),amb*.85,smoothstep(.05,.7,r.y));
      float wall=smoothstep(.42,1.,abs(b.x)+.10*(c-.5));sky=mix(sky,vec3(.10,.085,.07)*(amb+key*.4),wall*.75);
      vec3 deep=mix(vec3(.018,.060,.070),vec3(.05,.13,.12),c)*(amb*1.2+key*.35);vec3 col=mix(deep,sky,clamp(fr*1.25,0.,1.));
      float gl=pow(max(0.,dot(r,normalize(sun+vec3(0.,.04,0.)))),160.)+.10*pow(max(0.,dot(r,sun)),14.);col+=mix(key,dusk*1.6,low)*gl*(1.-wall)*(3.2-2.6*night);
      // 水花：岸邊與急流的白線
      float foam=smoothstep(.60,.74,texture2D(uN,w.xz*vec2(.05,.16)+vec2(-uT*.055,0.)).a*.62+abs(b.x)*.26+c*.16);foam*=smoothstep(.30,.75,abs(b.x))*.8+.2;col=mix(col,(amb*.9+key*.55)*.6,foam*.45);
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}));m.position.y=RIVER;m.name='river';W.g.add(m);
  // 瀑布：從崖頂的石槽落進河裡，底部一團水霧
  const falls=[[-128,1,9],[58,-1,7],[182,1,8]].map(([x,s,w])=>({x,z:gz(x)+s*(gw(x)-3.2),s,w}));const fg=new T.PlaneGeometry(1,1,10,14),k=new Kit();
  const fm=new T.ShaderMaterial({uniforms:{uN:{value:W.noise},uT:W.su.uT,key:F.key,amb:F.amb,dusk:F.dusk,low:F.low},transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:'varying vec2 q;uniform float uT;void main(){q=uv;vec3 p=position;float f=1.-uv.y;p.z+=.055*f*f+.012*sin(uv.x*9.+uT*2.)*f;p.x*=1.+.35*f;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
    fragmentShader:`varying vec2 q;uniform sampler2D uN;uniform float uT,low;uniform vec3 key,amb,dusk;void main(){float f=1.-q.y;float a=texture2D(uN,vec2(q.x*.75,q.y*.30+uT*.40)).a,b=texture2D(uN,vec2(q.x*2.1+.3,q.y*.55+uT*.62)).r;float s=a*.6+b*.5;float side=smoothstep(0.,.14,q.x)*smoothstep(1.,.86,q.x);
      vec3 c=(amb*1.05+mix(key,dusk,low*.6)*.75)*(.55+.75*s);float al=side*smoothstep(.30,.72,s+.25*(1.-f))*(.92-.25*f)+.35*side*smoothstep(.80,1.,f)*a;gl_FragColor=vec4(c,al);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  const mg=new T.PlaneGeometry(1,1),mm=new T.ShaderMaterial({uniforms:fm.uniforms,transparent:true,depthWrite:false,vertexShader:'varying vec2 q;void main(){q=uv;vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);c.xy+=position.xy*vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));gl_Position=projectionMatrix*c;}',
    fragmentShader:`varying vec2 q;uniform sampler2D uN;uniform float uT,low;uniform vec3 key,amb,dusk;void main(){vec2 p=q-.5;float n=texture2D(uN,q*.22+vec2(uT*.006,-uT*.02)).a;float a=(1.-smoothstep(.10,.5,length(p*vec2(1.,1.25))+.22*(n-.5)))*.42;gl_FragColor=vec4((amb+mix(key,dusk,low*.7)*.55)*(.8+.4*n),a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  for(const q of falls){const top=Math.max(2,W.ground(q.x,q.z+q.s*5)-1.2),h=top-RIVER+1,a=q.s>0?Math.PI:0;const s=new T.Mesh(fg,fm);s.position.set(q.x,top-h/2,q.z);s.rotation.y=a;s.scale.set(q.w,h,h);s.renderOrder=3;W.g.add(s);
    const f=new T.Mesh(mg,mm);f.position.set(q.x,RIVER+5,q.z-q.s*4);f.scale.set(q.w*3.6,17,1);f.renderOrder=4;W.g.add(f);
    // 出水的石槽
    k.at(mat4(q.x,top,q.z+q.s*3.4,0,a),k=>{for(const s of [-1,1])k.box('stone',1.4,3.2,9,mat4(s*(q.w/2+.6),.2,-.6),'#8f867a');k.box('stone',q.w+3,1.2,9,mat4(0,-1.2,-.6),'#857c71');k.box('iron',q.w+3.2,.3,.5,mat4(0,1.9,3.2),IR2);for(let i=-2;i<=2;i++)k.box('iron',.16,3,.16,mat4(i*q.w/5,.6,3.2),IR2);});}
  W.g.add(k.build(W.mats,{still:true}));
}
// ── 腳邊的草：一塊跟著鏡頭走的草地，高度和疏密從地形圖查。一次繪製 ──
function meadow(W,low){
  const N=161,S=5.2,ox=-416,oz=-426,D=new Float32Array(N*N*4);for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=ox+i*S,z=oz+j*S,k=(j*N+i)*4,town=Math.hypot(x-TOWN.x,z-TOWN.z);
    const free=smooth(1.2,4.2,pathD(x,z))*smooth(1,5,gorge(x,z))*smooth(50,62,town)*smooth(36,46,Math.hypot(x-TOWER.x,z-TOWER.z))*(1-smooth(.5,.8,W.slope(x,z)))*(1-smooth(350,364,Math.hypot(x,z+10)))*(1-.75*W.ryeAt(x,z))*(z<-46&&z>-124?smooth(4.4,7,Math.abs(x)):1);
    D[k]=free;D[k+1]=[[0,0],[4,0],[-4,0],[0,4],[0,-4]].some(([a,b])=>W.onDeck(x+a,z+b))?0:1;D[k+2]=W.slope(x,z)>.6?0:W.ryeAt(x,z);}
  const H=new T.DataTexture(W.H,Math.sqrt(W.H.length),Math.sqrt(W.H.length),T.RedFormat,T.FloatType);H.minFilter=H.magFilter=T.NearestFilter;H.needsUpdate=true;const M=new T.DataTexture(D,N,N,T.RGBAFormat,T.FloatType);M.minFilter=M.magFilter=T.NearestFilter;M.needsUpdate=true;
  const r=rng(77),blades=low?4:7,P=[],C=[];for(let i=0;i<blades;i++){const a=r()*TAU,d=.05+r()*.20,x=Math.cos(a)*d,z=Math.sin(a)*d,t=r()*TAU,w=.030+r()*.020,h=.55+r()*.45,lx=(r()-.5)*.55,lz=(r()-.5)*.55,ux=Math.cos(t)*w,uz=Math.sin(t)*w;
    P.push(x-ux,0,z-uz,x+ux,0,z+uz,x+lx*.45+ux*.7,h*.6,z+lz*.45+uz*.7, x-ux,0,z-uz,x+lx*.45+ux*.7,h*.6,z+lz*.45+uz*.7,x+lx*.45-ux*.7,h*.6,z+lz*.45-uz*.7, x+lx*.45-ux*.7,h*.6,z+lz*.45-uz*.7,x+lx*.45+ux*.7,h*.6,z+lz*.45+uz*.7,x+lx,h,z+lz);const c=r();for(let j=0;j<9;j++)C.push(c);}
  const side=low?52:104,R=low?19:34,g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('tone',new T.Float32BufferAttribute(C,1));const A=[];for(let i=0;i<side*side;i++)A.push((i%side+r())/side,(Math.floor(i/side)+r())/side,r(),r());g.setAttribute('seat',new T.InstancedBufferAttribute(new Float32Array(A),4));g.instanceCount=side*side;
  const F=W.firm.u,n=Math.sqrt(W.H.length),u={H:{value:H},M:{value:M},uN:{value:W.noise},uT:W.su.uT,uG:W.wu.uG,eye:{value:new T.Vector3()},sun:F.sun,key:F.key,amb:F.amb,dusk:F.dusk,low:F.low,R:{value:R}};
  const m=new T.Mesh(g,new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,vertexShader:`attribute float tone;attribute vec4 seat;uniform highp sampler2D H,M;uniform sampler2D uN;uniform float uT,uG,R;uniform vec3 eye;varying vec3 vC;varying float vY;
    float hAt(vec2 p){vec2 q=clamp((p-vec2(-430.,-440.))/3.32,vec2(0.),vec2(${(n-1.001).toFixed(3)}));ivec2 i=ivec2(q);vec2 f=q-vec2(i);float a=texelFetch(H,i,0).r,b=texelFetch(H,i+ivec2(1,0),0).r,c=texelFetch(H,i+ivec2(0,1),0).r,d=texelFetch(H,i+ivec2(1,1),0).r;return f.x+f.y<=1.?a+(b-a)*f.x+(c-a)*f.y:d+(c-d)*(1.-f.x)+(b-d)*(1.-f.y);}
    vec2 mAt(vec2 p){vec2 q=(p-vec2(${ox}.,${oz}.))/${S};ivec2 i=ivec2(q);vec2 f=q-vec2(i);return mix(mix(texelFetch(M,i,0).rg,texelFetch(M,i+ivec2(1,0),0).rg,f.x),mix(texelFetch(M,i+ivec2(0,1),0).rg,texelFetch(M,i+ivec2(1,1),0).rg,f.x),f.y);}
    void main(){vec2 c=eye.xz+(fract(seat.xy-eye.xz/(2.*R))-.5)*2.*R;float d=distance(c,eye.xz);vec2 k=mAt(c);float patch_=textureLod(uN,c*.021,0.).r*.6+textureLod(uN,c*.11,0.).a*.4;float grow=k.x*k.y*smoothstep(.20,.50,patch_+.22*(seat.z-.5));float s=grow*(1.-smoothstep(R*.62,R*.97,d));
      if(s<.06){gl_Position=vec4(2.,2.,2.,1.);return;}
      float h=(.34+.52*seat.w)*mix(.55,1.5,patch_)*s,an=seat.z*6.283,ca=cos(an),sa=sin(an);vec3 p=vec3(position.x*ca-position.z*sa,position.y,position.x*sa+position.z*ca);float wv=sin(dot(c,vec2(.23,.41))-uT*(1.8+uG*2.4))*.5+.5,b=p.y*p.y*(.10+.16*wv+uG*.5);
      vec3 w=vec3(c.x+p.x*(.8+.6*seat.w)+b*.42*h*2.,hAt(c)-.03+p.y*h*(1.-.25*b),c.y+p.z*(.8+.6*seat.w)+b*.9*h*2.);
      vec3 dry=mix(vec3(.44,.33,.13),vec3(.78,.62,.28),tone),wet=mix(vec3(.20,.21,.075),vec3(.38,.37,.14),tone);vC=mix(wet,dry,smoothstep(.36,.68,textureLod(uN,c*.045+.3,0.).a+.18*(seat.w-.5)));vY=position.y;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader:`varying vec3 vC;varying float vY;uniform vec3 sun,key,amb,dusk;uniform float low;void main(){vec3 l=amb*(.55+.45*vY)+mix(key,dusk,low*.35)*(.30+.55*vY)*smoothstep(-.02,.25,sun.y);gl_FragColor=vec4(vC*l*(.42+.75*vY),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}));m.frustumCulled=false;m.name='meadow';W.g.add(m);W.anim.push(()=>{u.eye.value.copy(W.cam.position);const d=W.cam.getWorldDirection(W._v);u.eye.value.x+=d.x*R*.55;u.eye.value.z+=d.z*R*.55;});return m;
}
// ── 熟麥：麥田裡一株株帶穗的麥，跟著鏡頭走；遠處仍是原本的麥叢。穗尖迎光會亮 ──
function wheat(W,low){
  const src=W.g.children.find(o=>o.name==='meadow').material,r=rng(5252),P=[],C=[],quad=(x,z,ux,uz,y0,y1,w0,w1,lx,lz,c)=>{const a=y0*y0,b=y1*y1,A=[x+lx*a-ux*w0,y0,z+lz*a-uz*w0],B=[x+lx*a+ux*w0,y0,z+lz*a+uz*w0],D=[x+lx*b-ux*w1,y1,z+lz*b-uz*w1],E=[x+lx*b+ux*w1,y1,z+lz*b+uz*w1];P.push(...A,...B,...E,...A,...E,...D);for(let i=0;i<6;i++)C.push(c);};
  for(let i=0;i<(low?4:6);i++){const a=r()*TAU,d=.06+r()*.26,x=Math.cos(a)*d,z=Math.sin(a)*d,t=r()*TAU,ux=Math.cos(t),uz=Math.sin(t),h=.80+r()*.20,lx=(r()-.5)*.34,lz=(r()-.5)*.34;quad(x,z,ux,uz,0,h*.80,.014,.010,lx,lz,.25);quad(x,z,ux,uz,h*.78,h*.90,.016,.044,lx,lz,.9);quad(x,z,ux,uz,h*.90,h*1.08,.044,.006,lx,lz,1);quad(x,z,-uz,ux,h*.78,h*.90,.016,.040,lx,lz,.85);quad(x,z,-uz,ux,h*.90,h*1.08,.040,.006,lx,lz,1);if(r()<.7)quad(x,z,ux,uz,h*.28,h*.52,.030,.004,lx+ux*.9,lz+uz*.9,.1);}
  const side=low?52:104,R=low?15:26,g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('tone',new T.Float32BufferAttribute(C,1));const A=[];for(let i=0;i<side*side;i++)A.push((i%side+r())/side,(Math.floor(i/side)+r())/side,r(),r());g.setAttribute('seat',new T.InstancedBufferAttribute(new Float32Array(A),4));g.instanceCount=side*side;
  const u={...src.uniforms,eye:{value:new T.Vector3()},R:{value:R}},head=src.vertexShader.slice(0,src.vertexShader.indexOf('void main'));
  const m=new T.Mesh(g,new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,vertexShader:head.replace('.rg,texelFetch','.bg,texelFetch').replaceAll('.rg','.bg')+`varying vec3 vW;void main(){vec2 c=eye.xz+(fract(seat.xy-eye.xz/(2.*R))-.5)*2.*R;float d=distance(c,eye.xz);vec2 k=mAt(c);float s=smoothstep(.30,.72,k.x+.25*(seat.z-.5))*k.y*(1.-smoothstep(R*.70,R*.98,d));if(s<.10){gl_Position=vec4(2.,2.,2.,1.);return;}
      float h=(.92+.26*seat.w)*mix(.6,1.,s),an=seat.z*6.283,ca=cos(an),sa=sin(an);vec3 p=vec3(position.x*ca-position.z*sa,position.y,position.x*sa+position.z*ca);float wv=sin(dot(c,vec2(.16,.29))-uT*(1.5+uG*2.2)),b=p.y*p.y*(.10+.09*wv+uG*.45);
      vec3 w=vec3(c.x+p.x*1.1+b*.5,hAt(c)-.03+p.y*h*(1.-.22*b),c.y+p.z*1.1+b);vW=w;vec3 stalk=vec3(.46,.33,.11),ear=mix(vec3(.80,.53,.15),vec3(.98,.74,.30),seat.w);vC=mix(stalk,ear,smoothstep(.4,.85,tone))*(.88+.16*wv);vY=position.y;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader:`varying vec3 vC,vW;varying float vY;uniform vec3 sun,key,amb,dusk;uniform float low;void main(){vec3 v=normalize(vW-cameraPosition);float back=pow(max(0.,dot(v,sun)),4.)*smoothstep(.45,1.,vY);vec3 l=amb*(.45+.60*vY)+mix(key,dusk,low*.35)*(.22+.52*vY+1.5*back)*smoothstep(-.02,.20,sun.y);gl_FragColor=vec4(vC*l*(.30+.85*vY),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}));m.frustumCulled=false;m.name='wheat';W.g.add(m);W.anim.push(()=>{const e=W.cam.position;m.visible=[0,1,2,3,4,5,6,7,8].some(i=>{const a=i*TAU/8,d=i>7?0:R*.9;return W.ryeAt(e.x+Math.cos(a)*d,e.z+Math.sin(a)*d)>.1;})||[0,1,2,3].some(i=>W.ryeAt(e.x+(i-1.5)*R*.5,e.z+(i%2-.5)*R)>.1);if(!m.visible)return;u.eye.value.copy(W.cam.position);const d=W.cam.getWorldDirection(W._v);u.eye.value.x+=d.x*R*.55;u.eye.value.z+=d.z*R*.55;});
}
// ── 農莊、麥堆與石牆：填滿遠處的空地 ──
function farms(W,low){
  const r=rng(5281),spots=[],open=(x,z,m)=>gorge(x,z)>m+10&&pathD(x,z)>m+7&&Math.hypot(x,z+10)<322&&!W.busy(x,z,m+6)&&!reserved(x,z,m)&&W.slope(x,z)<.42&&Math.hypot(x-TOWN.x,z-TOWN.z)>84&&Math.hypot(x-TOWER.x,z-TOWER.z)>66&&Math.hypot(x-FIELD.x,z-FIELD.z)>78;
  for(let i=0;i<4000&&spots.length<(low?5:9);i++){const x=-310+r()*620,z=-310+r()*590;if(!open(x,z,13)||spots.some(s=>Math.hypot(s[0]-x,s[1]-z)<72))continue;spots.push([x,z,Math.atan2(TOWN.x-x,TOWN.z-z)+(r()-.5)*.8]);}
  const hue=['#a98a6a','#8f9aa0','#b59a72','#9a7f78'],near=(x,z)=>W.trees.length&&(W.trees=W.trees);
  const kits=[new Kit(),new Kit(),new Kit(),new Kit()];
  spots.forEach(([x,z,a],i)=>{const k=kits[(x>0?1:0)+(z>0?2:0)],y=W.ground(x,z),w=7+r()*2,d=9+r()*3,h=6.4+r()*2.4;k.smoke=null;k.at(mat4(x,y-.5,z,0,a),k=>{house(k,{w,d,h,seed:900+i,tone:hue[i%4],pitch:1.15,side:i%2?1:-1});});W.col.box(x,z,w+.8,d+.8,a,20);W.lamps.push({x:x+Math.sin(a)*(d/2+1),y:y+2.6,z:z+Math.cos(a)*(d/2+1),i:10,r:14});
    const p=(u,v)=>[x+u*Math.cos(a)+v*Math.sin(a),z-u*Math.sin(a)+v*Math.cos(a)];{const [sx,sz]=p(-w-3.4,-2),sy=W.ground(sx,sz);k.at(mat4(sx,sy-.4,sz,0,a,0,.72),k=>silo(k,{r:3.6,h:9+r()*4,seed:i}));W.col.circle(sx,sz,2.9,18);}
    // 圍牆：順著地面高低走
    for(const [u0,v0,u1,v1] of [[-13,11,-3,11],[3,11,12,11],[12,11,12,-10],[-13,11,-13,-10]]){const L=Math.hypot(u1-u0,v1-v0),n=Math.max(2,Math.round(L/2.2));for(let j=0;j<n;j++){const t=(j+.5)/n,[wx,wz]=p(u0+(u1-u0)*t,v0+(v1-v0)*t),wy=W.ground(wx,wz);k.box('stone',L/n+.12,1.25+.18*Math.sin(j*2.7+i),.55,mat4(wx,wy+.45,wz,0,a+Math.atan2(-(v1-v0),u1-u0),(r()-.5)*.05),'#8d8478');}const [cx,cz]=p((u0+u1)/2,(v0+v1)/2);W.col.box(cx,cz,Math.abs(u1-u0)+.5,Math.abs(v1-v0)+.5,a,1.4);}});
  for(const k of kits)if(Object.keys(k.b).length)W.g.add(k.build(W.mats,{still:true}));
  // 麥堆與草捆：同形狀一次畫完
  const stack=(()=>{const g=new T.LatheGeometry([[.001,3.05],[.22,2.95],[.62,2.62],[1.12,1.98],[1.46,1.24],[1.50,.62],[1.34,.05],[1.28,-.2]].map(q=>new T.Vector2(...q)),low?10:18),p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=1+.07*Math.sin(Math.atan2(x,z)*9+y*3);p.setXYZ(i,x*k,y,z*k);}g.computeVertexNormals();return g;})(),S=[];
  for(let i=0;i<9000&&S.length<(low?70:170);i++){const near_=spots[i%Math.max(1,spots.length)],a=r()*TAU,d=16+r()*46,x=near_[0]+Math.cos(a)*d,z=near_[1]+Math.sin(a)*d;if(!open(x,z,2)||S.some(s=>Math.hypot(s[0]-x,s[1]-z)<4.6)||spots.some(s=>Math.hypot(s[0]-x,s[1]-z)<16))continue;S.push([x,z,.8+r()*.55]);}
  const im=new T.InstancedMesh(stack,Object.assign(W.ryeMat?new T.MeshStandardMaterial({roughness:.95}):0,{}),S.length),o=new T.Object3D(),c=new T.Color();im.material.onBeforeCompile=s=>{s.uniforms.uN={value:W.noise};s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vS;').replace('#include <begin_vertex>','#include <begin_vertex>\nvS=position;');s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vS;uniform sampler2D uN;').replace('#include <color_fragment>','#include <color_fragment>\nfloat q_=texture2D(uN,vec2(atan(vS.x,vS.z)*2.2,vS.y*.12)).a;diffuseColor.rgb*=.45+1.05*q_;diffuseColor.rgb*=mix(.55,1.,smoothstep(-.1,1.,vS.y));');};
  S.forEach(([x,z,s],i)=>{o.position.set(x,W.ground(x,z)-.1,z);o.rotation.set(0,r()*TAU,(r()-.5)*.08);o.scale.set(s,s*(.9+r()*.25),s);o.updateMatrix();im.setMatrixAt(i,o.matrix);im.setColorAt(i,c.setHSL(.108+r()*.018,.46,.40+r()*.10));W.col.circle(x,z,1.25*s,2.4*s,W.ground(x,z));});im.castShadow=!low;im.receiveShadow=true;im.computeBoundingSphere();im.name='stacks';W.g.add(im);
}
// ── 司秤塔：正面一扇日麥大窗、塔身的石肋與塔頂燈火，入夜後遠遠看得到 ──
function crown(W,low){
  const y=9,R=24,F=W.firm.u,map=chart(low),u={map:{value:map},uT:W.su.uT,glow:W.glow,night:F.night,low:F.low,key:F.key,amb:F.amb},g=new T.Group();g.position.set(TOWER.x,y,TOWER.z);W.g.add(g);
  const mat=new T.ShaderMaterial({uniforms:u,transparent:true,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec2 v;uniform sampler2D map;uniform float uT,glow,night,low;uniform vec3 key,amb;void main(){vec2 q=v*2.-1.;float r=length(q);if(r>1.)discard;float t=uT*.02*step(.57,r);vec2 w=mat2(cos(t),sin(t),-sin(t),cos(t))*q;vec3 c=texture2D(map,w*.5+.5).rgb;float l=max(c.r,max(c.g,c.b));
    vec3 day=pow(c,vec3(1.15))*(amb*.75+key*.30),lamp=pow(c,vec3(1.3))*(1.1+2.4*l*l*l)*vec3(1.25,1.,.78);float k=clamp(max(night,low*.85),0.,1.);gl_FragColor=vec4(mix(day+lamp*.28,lamp*1.25,k),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`});
  const disc=new T.CircleGeometry(1,64);for(const [z,yy,s] of [[R+1.52,23.6,7.1],[R*.82+1.5,49.5,5.4]]){const m=new T.Mesh(disc,mat);m.scale.setScalar(s);m.position.set(0,yy,z);g.add(m);}
  const k=new Kit();k.push(mat4(TOWER.x,y,TOWER.z));
  const torus=(r,t)=>new T.TorusGeometry(r,t,low?6:10,low?36:72);for(const [z,yy,s] of [[R+1.5,23.6,7.1],[R*.82+1.5,49.5,5.4]]){k.add('stone',torus(s+.75,.72),mat4(0,yy,z),'#b9ad9c');k.add('brass',torus(s+.05,.20),mat4(0,yy,z+.22),'#c89a4c');for(let i=0;i<24;i++){const a=i/24*TAU;k.box('stone',1.05,.85,1.2,mat4(Math.sin(a)*(s+1.65),yy+Math.cos(a)*(s+1.65),z-.1,0,0,-a),i%2?'#a79b8b':'#c0b4a3');}for(let i=0;i<9;i++){const a=(i+.5)*TAU/9;k.beam('iron',[Math.sin(a)*s*.58,yy+Math.cos(a)*s*.58,z+.10],[Math.sin(a)*s,yy+Math.cos(a)*s,z+.10],.16,.16,IR2);}}
  // 門廊：三層退縮的尖拱與兩側石像座；塔身直肋、滴水線
  for(let i=0;i<8;i++){const a=i/8*TAU;for(const [y0,h,q] of [[1,32,1],[35,27,.82],[65,21,.66]]){const W2=2*R*Math.tan(Math.PI/8)*q;for(const s of [-.47,0,.47]){if(i===0&&s===0)continue;const z=R*q+1.45,x=s*W2;k.box('stone',.9,h,.9,mat4(Math.sin(a)*z+Math.cos(a)*x,y0+h/2,Math.cos(a)*z-Math.sin(a)*x,0,a),'#b0a494');}for(const v of [.34,.68,1])k.box('stone',W2*.98,.5,.8,mat4(Math.sin(a)*(R*q+1.35),y0+h*v,Math.cos(a)*(R*q+1.35),0,a),'#b7ab9a');}
    const b=a+Math.PI/8;for(const [yy,q] of [[64,.86],[88,.70]]){const rr=R*q/Math.cos(Math.PI/8);k.box('stone',2.2,7,2.2,mat4(Math.sin(b)*rr,yy+1.5,Math.cos(b)*rr,0,b),'#a89c8c');k.add('stone',new T.ConeGeometry(1.7,6.5,4).rotateY(Math.PI/4),mat4(Math.sin(b)*rr,yy+8,Math.cos(b)*rr,0,b),'#968b7c');k.add('glow',new T.SphereGeometry(.42,8,6),mat4(Math.sin(b)*rr*1.09,yy+3.6,Math.cos(b)*rr*1.09),'#ffbe62');}}
  for(const s of [-1,1])for(const [zz,h] of [[R+3.8,7],[R+7.6,5]]){k.box('stone',2.6,h,2.6,mat4(s*9.4,h/2,zz),'#9f9484');k.box('stone',3.2,.6,3.2,mat4(s*9.4,h+.2,zz),'#bcb09f');k.cyl('brass',1.25,.55,1.0,mat4(s*9.4,h+1,zz),'#b8843c',14);k.add('glow',new T.ConeGeometry(.8,2.1,8),mat4(s*9.4,h+2.4,zz),'#ff9c3c');W.halo.push([TOWER.x+s*9.4,y+h+2.3,TOWER.z+zz,2.6]);W.col.circle(TOWER.x+s*9.4,TOWER.z+zz,1.7,9);}
  // 塔基的欄杆、簷口與入夜後往上打的火光
  for(let i=0;i<8;i++){const a=i/8*TAU;for(const [yy,q] of [[34.2,1],[62.6,.82]]){const L=2*R*Math.tan(Math.PI/8)*q,z=R*q+1.7;k.box('stone',L+1.6,1.1,2.6,mat4(Math.sin(a)*z,yy,Math.cos(a)*z,0,a),'#c0b4a3');for(let j=0;j<11;j++){const x=((j+.5)/11-.5)*L;k.box('stone',.5,1.5,.5,mat4(Math.sin(a)*(z+.8)+Math.cos(a)*x,yy+1.2,Math.cos(a)*(z+.8)-Math.sin(a)*x,0,a),'#b0a494');}k.box('stone',L+1.4,.45,.8,mat4(Math.sin(a)*(z+.8),yy+2.1,Math.cos(a)*(z+.8),0,a),'#c8bcab');}}
  k.pop();W.g.add(k.build(W.mats,{still:true}));
  // 八面長旗：紅底金穗，風大會鼓起來
  const pg=new T.PlaneGeometry(1,1,6,18).translate(0,-.5,0),fl=[];for(const [i,s] of [[0,-1],[0,1],[1,0],[7,0],[2,0],[6,0],[3,0],[5,0]]){const a=i/8*TAU,L=2*R*Math.tan(Math.PI/8),z=R+2.35,x=s*L*.36;fl.push([Math.sin(a)*z+Math.cos(a)*x,32.6,Math.cos(a)*z-Math.sin(a)*x,a]);}
  const banner=new T.InstancedMesh(pg,new T.ShaderMaterial({side:T.DoubleSide,uniforms:{uT:W.su.uT,uG:W.wu.uG,sun:F.sun,key:F.key,amb:F.amb,night:F.night,low:F.low},vertexShader:`uniform float uT,uG;varying vec2 v;varying vec3 n;varying float yw;void main(){v=uv;vec3 p=position;float k=-p.y,ph=uT*1.5+instanceMatrix[3].x*.4;float b=sin(k*7.-ph)*.32*k*(1.+uG*1.6)+.25*k;p.z+=b/1.;p.x+=.02*sin(k*5.-ph)*k;float s=cos(k*7.-ph)*7.*.32*k/16.;n=normalize(mat3(instanceMatrix)*vec3(.25*sin(p.x*9.+ph),s,1.));vec4 w=modelMatrix*instanceMatrix*vec4(p,1.);yw=w.y;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:`varying vec2 v;varying vec3 n;varying float yw;uniform vec3 sun,key,amb;uniform float night,low;void main(){vec2 q=vec2(v.x-.5,1.-v.y);if(q.y>.965-.07*abs(cos(v.x*9.42)))discard;vec3 c=vec3(.42,.035,.035);vec2 g=vec2(q.x*3.4,q.y*17.);float edge=smoothstep(.43,.445,abs(q.x))-smoothstep(.475,.485,abs(q.x));
      // 麥穗與天平的紋樣
      float st=smoothstep(.05,.02,abs(g.x))*step(3.,g.y)*step(g.y,12.4);for(int i=0;i<6;i++){float y=4.+float(i)*.95;vec2 e=vec2(abs(g.x)-.42,g.y-y);e=mat2(.77,.64,-.64,.77)*e;st=max(st,smoothstep(1.05,.9,length(e/vec2(.42,.17))));}st=max(st,smoothstep(1.05,.9,length((g-vec2(0.,3.2))/vec2(.17,.45))));vec2 d=vec2(abs(g.x)-.95,g.y-13.6);st=max(st,step(abs(d.x+.45),.55)*step(abs(d.y+.5),.05)*step(0.,1.));st=max(st,step(length(d),.42)*step(0.,d.y));
      c=mix(c,vec3(.95,.62,.20),max(st,edge));vec3 N=normalize(n);if(!gl_FrontFacing)N=-N;vec3 l=amb*.9+key*(.75*max(0.,dot(N,sun))+.12);l+=vec3(1.3,.55,.18)*max(night,low*.6)*exp(-max(0.,yw-13.)*.10);gl_FragColor=vec4(c*l,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}),fl.length);fl.forEach(([x,yy,z,a],i)=>banner.setMatrixAt(i,mat4(TOWER.x+x,y+yy,TOWER.z+z,0,a,0,1).multiply(new T.Matrix4().makeScale(3.4,17,1))));banner.frustumCulled=false;banner.name='banners';W.g.add(banner);
}
// ── 塔前大道：從斷橋到塔門，兩側是頂著麥穗的石燈柱 ──
function avenue(W,low){
  const k=new Kit(),seat=[];for(let z=-52;z>-119;z-=8.4)for(const s of [-1,1]){const x=s*(z<-108?7.6:6.4);if(gorge(x,z)<6||W.busy(x,z,1.4)||pathD(x,z)<2.2||W.onDeck(x,z)||W.slope(x,z)>.5)continue;seat.push([x,z]);const y=W.ground(x,z);
    k.at(mat4(x,y,z),k=>{k.box('stone',1.5,.9,1.5,mat4(0,.2,0),'#a99d8c');k.box('stone',1.1,.35,1.1,mat4(0,.8,0),'#c3b7a5');k.cyl('stone',.34,.25,3.4,mat4(0,2.6,0),'#b7ab9a',8);k.box('stone',.9,.3,.9,mat4(0,4.4,0),'#c8bcab');k.box('glow',.44,.62,.44,mat4(0,4.9,0),'#ffc06a');for(const a of [-1,1])for(const b of [-1,1])k.box('brass',.08,.7,.08,mat4(a*.3,4.9,b*.3),'#b8843c');k.add('brass',new T.ConeGeometry(.55,.4,4).rotateY(Math.PI/4),mat4(0,5.42,0),'#b8843c');for(let i=0;i<7;i++){const a=i/7*TAU;k.beam('grain',[0,5.5,0],[Math.sin(a)*.42,6.5,Math.cos(a)*.42],.10,.10,'#d6a240');}});W.col.circle(x,z,.8,6);W.halo.push([x,y+4.9,z,1.7]);W.lamps.push({x,y:y+4.9,z,i:12});}
  if(seat.length)W.g.add(k.build(W.mats,{still:true}));W.avenue=seat;
}
export function vista(W){const low=W.q.low;river(W);farms(W,low);crown(W,low);avenue(W,low);hedgerow(W);drift(W);meadow(W,low);wheat(W,low);
  // 廣場上空的燈串：秤亭的屋簷拉到四周的屋牆
  const Y=6,f=[];for(let i=0;i<14;i++){const a=(i+.5)/14*TAU,sx=Math.sin(a),sz=Math.cos(a),d=Math.min(35/Math.max(.001,Math.abs(sx)),sz>0?40:27);f.push([[sx*12.6,Y+8.2,96+sz*12.6],[sx*d,Y+7.4+(i%3)*.5,96+sz*d],1.5]);}for(const z of [128,136,144,152,160])f.push([[-30,Y+8,z],[30,Y+8,z+(z%16?3:-3)],2.6]);festoon(W,f,{hue:[[3.2,1.35,.38],[3.4,1.7,.6],[2.9,.95,.22]]});}
