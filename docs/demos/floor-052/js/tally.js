// 九批冬糧各一枚銅印。以實體圓柱、齒邊、雙圈和凸起的穗粒組成。
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {smooth,TAU} from './util.js';
export function tally(group,low){
  const pieces=[];
  function add(g,tint){
    if(g.index)g=g.toNonIndexed();
    const c=new T.Color(tint),a=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<a.length;i+=3)c.toArray(a,i);
    g.setAttribute('color',new T.BufferAttribute(a,3));pieces.push(g);
  }
  const n=low?24:48;
  add(new T.CylinderGeometry(1,1,.16,n).rotateX(Math.PI/2),0x743514);
  for(const r of [.94,.8])add(new T.TorusGeometry(r,.036,5,n).translate(0,0,.092),0xffc55a);
  for(let i=0;i<18;i++){
    const a=i*TAU/18;
    add(new T.BoxGeometry(.08,.15,.09).translate(0,.96,0).rotateZ(a),0xc87d24);
  }
  add(new T.BoxGeometry(.044,1.18,.07).translate(0,0,.13),0xffcf69);
  for(let j=0;j<5;j++)for(const s of [-1,1]){
    add(new T.OctahedronGeometry().scale(.102,.235,.083).rotateZ(-s*.78)
      .translate(.18*s,.41-j*.195,.18),0xffe095);
  }
  const geo=mergeGeometries(pieces);
  pieces.forEach(g=>g.dispose());
  const coins=new T.InstancedMesh(geo,new T.MeshStandardMaterial({vertexColors:true,metalness:.38,roughness:.34,
    emissive:0x9c4208,emissiveIntensity:.32}),9);
  coins.frustumCulled=false;group.add(coins);
  const temp=new T.Object3D();
  const ring=new T.Mesh(new T.PlaneGeometry(2,2).rotateX(-Math.PI/2),new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{age:{value:0},pin:{value:0}},
    vertexShader:`varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform float age,pin;
      void main(){
        float r=length(p),a=atan(p.y,p.x+.00001),d=r-.76;
        float teeth=step(.54,cos(48.*a));
        float line=exp(-abs(d)*115.)+.6*exp(-abs(d+.12)*160.);
        float mark=teeth*smoothstep(.63,.66,r)*(1.-smoothstep(.75,.76,r));
        float dust=exp(-abs(d)*14.)*(.28+.15*sin(a*17.+r*26.));
        gl_FragColor=vec4(mix(vec3(1.7,.73,.14),vec3(.38,1.22,1.9),pin),
          (line+mark*.64+dust)*(1.-smoothstep(.12,1.08,age)));
      }`
  }));
  group.add(ring);
  const reset=()=>{coins.visible=ring.visible=false;coins.count=0;};
  reset();
  return {coins,ring,reset,step(b,u){
    const age=u.age.value;
    ring.visible=age<1.08;
    if(ring.visible){
      const size=.35+(1-Math.exp(-age*3))*(b.G.mode==='play'?5.7:9);
      ring.position.copy(u.source.value);ring.position.y=.067;
      ring.scale.setScalar(size);
      ring.material.uniforms.age.value=age;
      ring.material.uniforms.pin.value=+(b.st==='pin');
    }
    arrange(b);
  },arrange};
  // 旋轉螢幕只重排銅印，不推進傷害、碎片或時間。
  function arrange(b){
    const quiet=b.G.ui.set.calm||b.G.ui.set.brief||!b.G.ui.set.shake;
    coins.visible=b.st==='dead'&&b.t>2.15;
    if(!coins.visible)return;
    coins.count=0;
    for(let i=0;i<9;i++){
      const t=b.t-2.15-i*.14;if(t<=0)break;
      const portrait=b.G.camera.aspect<1.2;
      const x=portrait?(i<5?i-2:i-6.5)*2.32:(i-4)*2.28;
      const y=portrait?(i<5?5.25:2.6):4.3-.024*x*x;
      const k=smooth(0,1.28,t),lift=quiet?0:Math.sin(Math.PI*k)*2.3;
      temp.position.set(b.p.x*(1-k)+x*k,
        .3+y*k+lift+.085*Math.sin(t*3),
        b.p.z*(1-k)-(4-.022*x*x)*k);
      temp.quaternion.copy(b.G.camera.quaternion);
      temp.rotateY(quiet?0:(1-k)*TAU+.19*Math.sin(t*2));
      temp.scale.setScalar(.91*smooth(0,.38,t));
      temp.updateMatrix();coins.setMatrixAt(coins.count++,temp.matrix);
    }
    coins.instanceMatrix.needsUpdate=true;
  }
}
