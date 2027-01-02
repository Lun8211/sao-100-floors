// 鐵頷原模型的頭、胸、下顎各帶一組護甲。頸扣上方保持開放，讓玩家看見反擊時機。
import * as T from 'three';
import {smooth} from './util.js';
import {regalia} from './regalia.js';
import {chased,glaze,formU} from './glaze.js';
const brass=0xce8932,edge=0xffdb83,iron=0x223145,red=0x882d21;
function smith(parent,u){
  const xyz=[],rgb=[],bar=[],color=new T.Color();
  function tri(a,b,d,c){
    xyz.push(...a,...b,...d);color.setHex(c);
    for(let i=0;i<3;i++){rgb.push(color.r,color.g,color.b);bar.push(+(i===0),+(i===1),+(i===2));}
  }
  function panel(points,peak,fill=iron){
    const inset=points.map(p=>p.map((x,j)=>x*.82+.18*peak[j]));
    for(let j=0;j<points.length;j++){
      const k=(j+1)%points.length;
      tri(points[j],points[k],inset[j],brass);
      tri(points[k],inset[k],inset[j],edge);
      tri(inset[j],inset[k],peak,j%2?fill:0x39455b);
    }
  }
  function finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.setAttribute('bar',new T.Float32BufferAttribute(bar,3));g.computeVertexNormals();
    const m=new T.Mesh(g,chased(new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.35,metalness:.55}),u));
    parent.add(m);return m;
  }
  return {panel,finish};
}
export function warden(b){
  const suit=regalia(b),brow=smith(b.b.Head,suit.u),mantle=smith(b.b.Chest,suit.u),guard=smith(b.b.Jaw,suit.u);
  for(const s of [-1,1]){
    const p=(x,y,z)=>[s*x,y,z];
    brow.panel([p(0,.92,.13),p(.61,.67,.12),p(.81,.38,.41),p(.59,.21,.96),p(.22,.02,1.44),p(0,-.22,1.75)],p(.3,.47,1.11));
    brow.panel([p(.28,.16,1.31),p(.72,.17,.9),p(1.18,.7,-.08),p(.63,.52,.42)],p(.64,.432,.86),red);
    brow.panel([p(.49,-.15,1.14),p(.82,-.08,.45),p(.88,.28,.04),p(.8,-.66,-.06),p(.65,-.75,.77)],p(.88,-.28,.58));
    for(let i=0;i<3;i++){
      const z=.85-i*.23,x=.68+.08*i;
      brow.panel([p(x,-.22,z),p(x+.1,-.25,z-.15),p(x+.12,-.55,z-.17)],p(x+.12,-.34,z),edge);
    }
    // 七片穀穗向後展開，中央的秤砣扣不被覆蓋。
    for(let i=0;i<7;i++){
      const x=1.53+.39*Math.sin(i*.53),y=.88+.23*Math.cos(i*.76),z=.89-i*.55;
      const q=(dx,dy,dz)=>p(x+dx,y+dy,z+dz);
      mantle.panel([q(-.66,.93,.1),q(.1,.6,.38),q(.42,-.14,.25),q(.32,-.93,-.27),
        q(.12,-.22,-.6),q(-.34,.66,-.69)],q(.57,.17,-.12),i%3?iron:red);
      mantle.panel([q(.54,.17,.06),q(.52,.33,-.34),q(.41,.50,-.95),q(.37,.44,-.08)],q(.63,.5,-.33),brass);
    }
    guard.panel([p(.12,-.92,1.79),p(1.08,-.57,1.88),p(1.4,-.32,1.43),
      p(1.08,-.82,1.06),p(.25,-1.05,1.18)],p(.82,-.81,1.74));
  }
  brow.panel([[0,.92,.57],[.17,.49,1.21],[0,-.22,1.78],[-.17,.49,1.21]],[0,.53,1.43],brass);
  const head=brow.finish(),shell=mantle.finish(),jaw=guard.finish();
  const flame=new T.Mesh(new T.OctahedronGeometry(.163),new T.MeshBasicMaterial({color:0xffc34b}));
  flame.position.set(0,.51,1.421);flame.scale.set(.77,1.5,.74);b.b.Head.add(flame);
  const pieces=[head,shell,jaw,flame],form=formU();
  // 皮毛從頭燒到尾：範圍取自模型原本的長度
  if(b.mats&&b.m){let a=1e9,z=-1e9;b.m.traverse(o=>{if(!o.isMesh)return;o.geometry.boundingBox||o.geometry.computeBoundingBox();a=Math.min(a,o.geometry.boundingBox.min.z);z=Math.max(z,o.geometry.boundingBox.max.z);});b.mats.forEach(m=>glaze(m,form,a,z));}
  // 從下顎實際位置取樣，尾跡以秒為單位截斷，切招時不跨過整間房。
  const count=15,buffer=new T.BufferAttribute(new Float32Array(count*6),3);
  const mesh=new T.BufferGeometry(),uv=[],idx=[];
  for(let i=0;i<count;i++){
    const j=i*2;uv.push(i/14,0,i/14,1);
    if(i)idx.push(j-2,j-1,j,j,j-1,j+1);
  }
  mesh.setAttribute('position',buffer);mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2));mesh.setIndex(idx);
  const trail=new T.Mesh(mesh,new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,
    forceSinglePass:true,blending:T.AdditiveBlending,
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v;void main(){
      vec2 q=clamp(v,0.,1.);float edge=pow(q.y,7.)+.29*sin(q.y*3.14159);
      gl_FragColor=vec4(vec3(1.85,.89,.23)+pow(q.y,17.)*.7,edge*(1.-q.x)*(1.-q.x));}`}));
  trail.visible=false;trail.frustumCulled=false;trail.renderOrder=5;b.H.g.add(trail);
  const v=new T.Vector3();let prev='',age=0;
  return {
    update(dt){
      const {st,t,phase}=b;
      suit.update(dt);form.formT.value+=dt;form.form.value=phase===3?(st==='shift'?smooth(.85,2.15,t):st==='dead'?1-smooth(.8,2.1,t):1):0;
      const power=st==='shift'?Math.sin(Math.PI*smooth(0,2.5,t)):0;
      shell.scale.set(1+.022*Math.sin(b.clock*2)+b.load*.08,phase===3?.84:1,1);
      shell.rotation.z=.032*Math.sin(b.clock*3.2)+.11*b.q.roll;
      shell.material.emissive.setHex(phase===3?0x7d2407:0x261306).multiplyScalar(.18+power);
      flame.material.color.setHex(st==='pin'?0x3defff:phase===3?0xff3c09:0xffbc33)
        .multiplyScalar(1.4+power*3+Math.sin(b.clock*4)*.35);
      const active=st==='scp'&&t>.54&&t<1.32||st==='chn'&&b.spin>.75;
      trail.visible=active;
      if(!active){age=0;prev='';return;}
      age+=dt*60;
      const shift=Math.min(count-1,Math.floor(age));age%=1;
      const arr=buffer.array;
      if(shift)arr.copyWithin(shift*6,0,(count-shift)*6);
      for(let k=0;k<2;k++){
        if(st==='chn'){
          const a=b.yaw+.5,r=9.1+2.6*k;
          v.set(b.p.x+Math.sin(a)*r,.65+k*.53,b.p.z+Math.cos(a)*r);
        }else v.set(b.sg*(.8+.52*k),-.67+.38*k,1.68).applyMatrix4(b.b.Jaw.matrixWorld);
        buffer.setXYZ(k,v.x,v.y,v.z);
      }
      if(prev!==st){for(let i=1;i<count;i++)arr.copyWithin(6*i,0,6);}
      else for(let i=1;i<shift;i++)for(let j=0;j<6;j++)arr[6*i+j]=arr[j]+(arr[6*shift+j]-arr[j])*i/shift;
      prev=st;buffer.needsUpdate=true;
    },
    detach(){trail.removeFromParent();},
    dispose(){suit.dispose();for(const m of [...pieces,trail]){m.removeFromParent();m.geometry.dispose();m.material.dispose();}}
  };
}
