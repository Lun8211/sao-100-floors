// 通天糧倉：大秤房往上沒有天花板，是一座中空的糧倉。六層拱窗一路收進粉塵裡，糧斗吊在半空。
// 井壁一次繪製，拱、窗、柱都在著色器裡算；簷口、壁柱與糧斗是實體，抬頭時才有前後層次。
import * as T from 'three';
import {rng,TAU} from './util.js';
import {mat4} from './build.js';
const BASE=25.0,STEP=12,TIERS=6,TOP=BASE+STEP*TIERS,R=27.2;
const GLSL=`
  vec3 haze(vec3 c,float y,float heat){float k=smoothstep(26.,92.,y);vec3 far=mix(vec3(.46,.33,.19),vec3(.50,.20,.10),heat*.6);return mix(c,far*(.35+.95*smoothstep(60.,95.,y)),k*.86);}`;
export function silo(H,low){
  const g=new T.Group(),u={heat:H.grand.u.heat,power:H.grand.u.power,clock:{value:0}};H.g.add(g);
  const wall=new T.Mesh(new T.CylinderGeometry(R,R,TOP-BASE,80,1,true),new T.ShaderMaterial({uniforms:u,side:T.BackSide,vertexShader:'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
    fragmentShader:`uniform float heat,power,clock;varying vec3 p;${GLSL}
    float h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
    float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.)),f.x),f.y);}
    void main(){float a=atan(p.x,p.z)/6.2831853*20.,bay=floor(a),x=(fract(a)-.5)*8.86,t=(p.y-${BASE.toFixed(1)})/${STEP.toFixed(1)},tier=floor(t),y=fract(t)*${STEP.toFixed(1)};
      // 石塊：錯縫、每塊深淺不同，直向有水痕
      vec2 b=vec2((x+.9*mod(floor(y/.85),2.))/1.8,y/.85);float joint=min(min(fract(b.x),1.-fract(b.x))*1.8,min(fract(b.y),1.-fract(b.y))*.85);
      vec3 c=vec3(.125,.098,.072)*(.55+.7*h(floor(b)+bay*7.))*(.55+.45*smoothstep(0.,.07,joint))*(.62+.55*n(vec2(x*2.3+bay*9.,p.y*.18)));
      // 尖拱：兩段圓弧相交
      float hw=2.75,spring=6.1,ax=abs(x),rim=y<spring?ax-hw:length(vec2(ax+1.6,y-spring))-(hw+1.6);float inside=-rim;
      float edge=1.-smoothstep(.0,.10,abs(rim-.22)),mould=1.-smoothstep(0.,.42,abs(rim-.55));c+=vec3(.17,.14,.10)*mould*.5;c=mix(c,mix(vec3(.62,.40,.16),vec3(1.1,.62,.22),heat),edge*.85*step(1.1,y));
      if(inside>0.&&y>1.1){vec2 q=vec2(x,y-1.1);vec2 d=vec2(q.x/1.05+q.y/1.5,q.x/1.05-q.y/1.5),id=floor(d);float lead=min(min(fract(d.x),1.-fract(d.x)),min(fract(d.y),1.-fract(d.y)));
        float r=length(vec2(x,y-6.3)),lit=.35+.65*step(.32,h(vec2(bay,tier)));float k=h(id+tier*3.);
        vec3 cold=k<.42?mix(vec3(.04,.22,.34),vec3(.10,.48,.60),k*2.4):mix(vec3(.62,.30,.06),vec3(1.25,.78,.24),k*1.7-.7),warm=mix(vec3(.55,.08,.04),vec3(1.35,.46,.10),k);vec3 glass=mix(cold,warm,heat*.75);
        glass+=mix(vec3(1.25,.92,.42),vec3(1.5,.62,.2),heat)*exp(-r*r*.9);glass*=smoothstep(.02,.07,lead)*smoothstep(.04,.14,min(abs(x),inside));
        glass*=1.+.18*sin(clock*.7+bay+tier*2.)+1.4*power;c=mix(vec3(.03,.02,.015),glass,smoothstep(.0,.12,inside))*lit;}
      c=haze(c,p.y,heat);gl_FragColor=vec4(c,1.);}`}));wall.position.y=(BASE+TOP)/2;g.add(wall);
  // 簷口、壁柱：低多邊形，靠前後遮擋做出深度
  const stone=new T.ShaderMaterial({uniforms:u,vertexShader:`varying vec3 p,nn;varying vec3 c;attribute vec3 tone;void main(){vec4 w=vec4(position,1.);vec3 q=normal;
      #ifdef USE_INSTANCING
      w=instanceMatrix*w;q=mat3(instanceMatrix)*q;
      #endif
      w=modelMatrix*w;p=w.xyz;nn=q;c=tone;gl_Position=projectionMatrix*viewMatrix*w;}`,fragmentShader:`uniform float heat,power;varying vec3 p,nn,c;${GLSL}
    void main(){vec3 n=normalize(nn)*(gl_FrontFacing?1.:-1.),v=normalize(cameraPosition-p);float up=max(0.,n.y),dn=max(0.,-n.y),f=pow(1.-abs(dot(n,v)),3.);
      vec3 l=vec3(.12,.10,.08)+vec3(.55,.42,.26)*up+mix(vec3(.30,.22,.13),vec3(1.0,.40,.12),.35+.5*heat)*dn*1.1+vec3(.42,.31,.18)*f;gl_FragColor=vec4(haze(c*l*2.1*(1.+power),p.y,heat),1.);}`});
  const tone=(geo,hex)=>{const q=new T.Color(hex),k=geo.attributes.position.count,a=new Float32Array(k*3);for(let i=0;i<k;i++)a.set([q.r,q.g,q.b],i*3);geo.setAttribute('tone',new T.BufferAttribute(a,3));return geo;};
  const inst=(geo,list)=>{const m=new T.InstancedMesh(geo,stone,list.length);list.forEach((q,i)=>m.setMatrixAt(i,q));m.frustumCulled=false;g.add(m);return m;};
  const ring=inst(tone(new T.LatheGeometry([[R+.2,-.5],[R-1.5,-.35],[R-1.9,.05],[R-1.6,.35],[R-1.9,.6],[R+.2,.75]].map(q=>new T.Vector2(...q)),low?40:80),'#a1917c'),Array.from({length:TIERS},(_,i)=>mat4(0,BASE+STEP*i+.4,0)));
  const pil=[];for(let i=0;i<TIERS;i++)for(let j=0;j<20;j++){const a=j*TAU/20;pil.push(mat4(Math.sin(a)*(R-.75),BASE+STEP*(i+.5)+.4,Math.cos(a)*(R-.75),0,a));}
  const posts=inst(tone(new T.BoxGeometry(1.15,STEP-1,1.5),'#8c7f6e'),pil);
  // 飛扶壁：每兩層有十道斜樑跨到井心附近的環
  const fly=[],o=new T.Object3D();for(let i=1;i<TIERS;i++)for(let j=0;j<10;j++){const a=(j+(i%2)*.5)*TAU/10,y=BASE+STEP*i;const A=new T.Vector3(Math.sin(a)*(R-1),y-1,Math.cos(a)*(R-1)),B=new T.Vector3(Math.sin(a)*15.5,y+5.4,Math.cos(a)*15.5);o.position.copy(A).add(B).multiplyScalar(.5);o.lookAt(B);o.scale.set(1,1,A.distanceTo(B));o.updateMatrix();fly.push(o.matrix.clone());}
  const beams=inst(tone(new T.BoxGeometry(.7,.95,1),'#77695a'),fly),hoops=inst(tone(new T.TorusGeometry(15.5,.38,6,low?40:64).rotateX(Math.PI/2),'#a07a45'),Array.from({length:TIERS-1},(_,i)=>mat4(0,BASE+STEP*(i+1)+5.4,0)));
  // 吊在井裡的糧斗，越高越小越淡
  const r=rng(2951),ships=[];for(let i=0;i<14;i++)ships.push({a:i*2.399+.4,d:9+r()*13,y:31+i*4.1,s:.75+r()*.7,p:r()*6,t:r()*.5-.25});
  const boats=inst(tone(new T.LatheGeometry([[.001,-2.6],[1.15,-2.6],[2.15,.05],[2.3,.05],[2.3,.35],[2.0,.35],[1.9,-.2],[.001,-.2]].map(q=>new T.Vector2(...q)),8),'#7a5c3c'),ships.map(()=>new T.Matrix4())),ropes=inst(tone(new T.BoxGeometry(.09,1,.09),'#5d6675'),ships.flatMap(()=>[new T.Matrix4(),new T.Matrix4()]));
  // 井口的天光
  const eye=new T.Mesh(new T.CircleGeometry(R,48).rotateX(Math.PI/2),new T.ShaderMaterial({uniforms:u,vertexShader:'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float heat;varying vec2 v;void main(){float r=length(v);vec3 c=mix(vec3(1.25,1.02,.70),vec3(1.3,.62,.28),heat*.6);gl_FragColor=vec4(c*(.45+1.6*exp(-r*r*3.)),1.);}'}));eye.position.y=TOP;g.add(eye);
  // 平視的時候看不到上面幾層：照鏡頭能看到的高度決定畫幾層。鏡頭位置是上一格的，所以多留六公尺
  const look=new T.Vector3(),trim=cam=>{const d=cam?cam.getWorldDirection(look):0,top=cam?cam.position.y+Math.tan(Math.min(1.45,Math.asin(d.y)+cam.fov*Math.PI/360))*(R*2)+6:TOP,k=Math.max(0,Math.min(TIERS,Math.ceil((top-BASE)/STEP)));g.visible=k>0;ring.count=k;posts.count=k*20;beams.count=Math.min(TIERS-1,k)*10;hoops.count=Math.min(TIERS-1,k);const n=ships.filter(q=>q.y-4<top).length;boats.count=n;ropes.count=n*2;};
  return H.silo={g,step(dt,shake,cam){u.clock.value+=dt;trim(cam);const c=u.clock.value;if(!g.visible)return;ships.forEach((q,i)=>{const w=Math.sin(c*.35+q.p)*(.05+shake*.16),x=Math.sin(q.a)*q.d,z=Math.cos(q.a)*q.d;o.position.set(x+w*4,q.y,z+w*2);o.rotation.set(.10+w,q.a+1.2+w*.6,q.t+w);o.scale.setScalar(q.s);o.updateMatrix();boats.setMatrixAt(i,o.matrix);
      for(const s of [0,1]){const e=q.y+16;o.position.set(x+w*2+Math.sin(q.a+1.2)*(s?2.6:-2.6)*q.s,(q.y+e)/2,z+w+Math.cos(q.a+1.2)*(s?2.6:-2.6)*q.s);o.rotation.set(0,0,w*.5);o.scale.set(1,e-q.y,1);o.updateMatrix();ropes.setMatrixAt(i*2+s,o.matrix);}});boats.instanceMatrix.needsUpdate=ropes.instanceMatrix.needsUpdate=true;}};
}
