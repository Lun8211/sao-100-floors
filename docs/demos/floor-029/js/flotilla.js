// 末渡的二十九艘燈船。船殼、曲帆與沿航線回望的兩道尾光共用一次繪製。
import * as T from 'three';
export function flotilla(parent,low){
  const geo=new T.InstancedBufferGeometry(),xyz=[],light=[],index=[];
  function vertex(x,y,z,r,g,b,lag=0){
    xyz.push(x,y,z);light.push(r,g,b,lag);return xyz.length/3-1;
  }
  function strip(n,pair){
    for(let i=0;i<=n;i++){
      pair(i/n);
      const a=xyz.length/3-4;
      if(i)index.push(a,a+1,a+2,a+2,a+1,a+3);
    }
  }
  for(const s of [-1,1]){
    strip(8,u=>{
      const z=2*u-1,k=1-z*z;
      vertex(0,-.21*k,z,.44,.19,.06);
      vertex(s*.34*k,.22-.19*k,z,2.4,1.17,.23);
    });
    strip(8,u=>{
      const z=2*u-1,k=1-z*z;
      vertex(s*.34*k,.22-.19*k,z,4,2,.36);
      vertex(s*.34*k,.26-.19*k,z,4,2,.36);
    });
    strip(low?10:20,u=>{
      const v=(1-u)**2;
      vertex(s*(.12+.32*u),0,-.46,1.42*v,.63*v,.14*v,u*.74);
      vertex(s*(.36+.52*u),0,-.46,0,0,0,u*.74);
    });
    // 雙帆兩面受光不同，沿桅杆收尖，前緣吃風。
    strip(9,u=>{
      const k=Math.sin(u*Math.PI),y=.18+u*(s>0?1.32:1.06);
      vertex(0,y,-.13,2.3,1.22,.47);
      vertex(.22*k,y,-.13+s*.82*(1-u)+.15*k,.34+k*.64,.9+k*.55,1.5+k*.85);
    });
  }
  strip(1,u=>{
    vertex(-.022,1.6*u,-.13,2.6,1.28,.29);
    vertex(.022,1.6*u,-.13,2.6,1.28,.29);
  });
  index.push(vertex(0,1.63,-.13,5,3,1),vertex(0,1.45,-.13,4,1,.2),vertex(.15,1.56,-.72,3,.35,.04));
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('radiance',new T.Float32BufferAttribute(light,4));
  geo.setIndex(index);geo.instanceCount=29;
  const u={age:{value:-1},port:{value:new T.Vector2()},calm:{value:0}};
  const m=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,
    side:T.DoubleSide,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec4 radiance;
      uniform float age,calm;uniform vec2 port;varying vec3 glow;
      void main(){
        float i=float(gl_InstanceID),seed=fract(i*.618034);
        float t=max(0.,age-.043*i-radiance.w);
        float life=smoothstep(.0,.48,t)*(1.-smoothstep(3.55,5.15,t));
        float rate=(1.-.42*calm)*(.42+seed*.39);
        float a=6.283185*seed+t*rate;
        vec2 side=vec2(cos(a),sin(a)),fwd=vec2(-side.y,side.x);
        float radius=1.25+(1.5+fract(i*.4142)*2.45)*t;
        vec2 center=port*(1.-.17*t)+side*radius;
        float h=.28+(.28+1.48*fract(i*.723))*t+.18*t*t+.12*sin(4.*t+i);
        float size=(.61+.43*seed)*life;
        vec3 p=position*size;
        p.y+=.16*p.x+.065*p.z;
        vec2 xz=center+side*p.x+fwd*p.z;
        glow=radiance.rgb*life*(.86+.14*cos(i+4.*t));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(xz.x,h+p.y,xz.y,1.);
      }`,
    fragmentShader:`varying vec3 glow; void main(){gl_FragColor=vec4(glow,1.);}`});
  m.forceSinglePass=true;
  const mesh=new T.Mesh(geo,m);mesh.frustumCulled=false;parent.add(mesh);
  mesh.visible=false;
  return {mesh,step(b){
    const t=b.st==='dead'?b.t-2.76:-1;
    mesh.visible=t>0&&t<6.36;
    u.age.value=t;u.port.value.set(b.p.x,b.p.z);u.calm.value=+!!b.G.ui.set.calm;
  },dispose(){mesh.removeFromParent();geo.dispose();m.dispose();}};
}
