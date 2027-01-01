// 衝撞掀起的麥粉浪：兩側各翻起一道粉牆。形狀由著色器計算，跟著鐵頷的位置與速度。
import * as T from 'three';
export function flourwave(H,low){
  const nu=low?26:52,nv=low?5:9,p=[],idx=[];
  for(const s of [-1,1]){const b=p.length/3;for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++)p.push(i/nu,j/nv,s);
    for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const a=b+i*(nv+1)+j,c=a+nv+1;idx.push(a,c,a+1,a+1,c,c+1);}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(idx);
  const u={power:{value:0},clock:{value:0},heat:{value:0}};
  const m=new T.Mesh(g,new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,transparent:true,depthWrite:false,vertexShader:`
    uniform float power,clock;varying vec3 q;varying vec3 vP;
    void main(){float a=position.x,h=position.y,s=position.z;q=vec3(a,h,s);
      // a 由船首往後，浪先立起再往外捲倒
      float crest=pow(sin(3.1416*pow(a,.55)),1.3)*(1.-.35*a);float rag=.82+.18*sin(a*41.-clock*17.)+.12*sin(a*23.+clock*11.+s);
      float y=h*3.9*crest*rag*power,curl=h*h*(.9+1.9*a)*power;
      vec3 v=vec3(s*(.7+a*4.6+curl),y+.05,3.4-a*9.5+h*.6*sin(a*9.-clock*8.));
      vec4 w=modelMatrix*vec4(v,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:`uniform float power,clock,heat;varying vec3 q,vP;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);}
    void main(){vec2 p=vec2(q.x*15.-clock*9.,q.y*4.5-clock*2.);float n=noise(p)*.6+noise(p*2.7+3.)*.3+noise(p*6.1)*.1;
      float body=smoothstep(.98,.35,q.y+(.5-n)*.75)*smoothstep(0.,.05,q.x)*smoothstep(1.,.55,q.x);
      float foam=smoothstep(.40,.72,n+q.y*.42);vec3 cold=mix(vec3(.20,.12,.05),vec3(1.05,.86,.55),foam),hot=mix(vec3(.30,.08,.05),vec3(1.35,.92,.62),foam);
      vec3 c=mix(cold,hot,heat*.55);c+=c*pow(1.-q.y,3.)*.4;gl_FragColor=vec4(c,body*(.38+.55*foam)*min(1.,power*1.4));}`}));
  m.frustumCulled=false;m.renderOrder=3;H.g.add(m);
  return {mesh:m,hide(){u.power.value=0;m.visible=false;},step(b,dt){const go=b.st==='chg'&&b.t>1.35/(b.phase===3?1.25:b.phase===2?1.08:1),k=go?1:0;u.power.value+=(k-u.power.value)*(1-Math.exp(-(go?9:3.4)*dt));u.clock.value+=dt;u.heat.value=+(b.phase===3);
    m.visible=u.power.value>.02;if(!m.visible)return;if(go){m.position.set(b.p.x,0,b.p.z);m.rotation.y=b.yaw;}}};
}
