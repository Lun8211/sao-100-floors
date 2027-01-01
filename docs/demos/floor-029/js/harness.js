import {pennant} from './pennant.js';
import {regalia} from './regalia.js';
import {chased} from './chased.js';
import {figurehead,pilotLight} from './figurehead.js';
// 船首護面與兩側壓艙甲。局部座標固定在頭骨和胸骨，角刃尾跡取樣世界矩陣。
import * as T from 'three';
import {smooth} from './util.js';
const brass=0xbd8b48,rim=0xe1bd80,enamel=0x395979,dark=0x213445;
function smith(parent,u){
  const xyz=[],rgb=[],bar=[],c=new T.Color();
  function tri(a,b,d,col){xyz.push(...a,...b,...d);c.setHex(col);for(let i=0;i<3;i++){rgb.push(c.r,c.g,c.b);bar.push(+(i===0),+(i===1),+(i===2));}}
  function gem(p,q,col){
    for(let i=0;i<p.length;i++)tri(p[i],p[(i+1)%p.length],q,i%2?col:col===brass?rim:dark);
  }
  function mesh(){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));geo.setAttribute('bar',new T.Float32BufferAttribute(bar,3));geo.computeVertexNormals();
    const m=new T.Mesh(geo,chased(new T.MeshStandardMaterial({vertexColors:true,metalness:.46,roughness:.31,side:T.DoubleSide}),u));
    parent.add(m);return m;
  }
  return {gem,mesh,tri};
}
function guard(b,u){
  const k=smith(b.b.Head,u);figurehead(k);
  for(const s of [-1,1]){
    k.gem([[0,.65,.65],[s*.6,.47,.62],[s*.69,.15,.94],[s*.32,.05,1.32],[0,-.14,1.52]],[s*.27,.28,1.29],brass);
    k.gem([[0,.61,.72],[s*.52,.44,.78],[s*.62,.17,1.01],[s*.31,.1,1.35],[0,-.08,1.55]],[s*.29,.34,1.33],enamel);
    k.gem([[s*.3,.1,1.34],[s*.62,.17,1.03],[s*.99,.47,.47],[s*.63,.26,.98]],[s*.55,.22,1.2],brass);
    k.gem([[s*.28,.12,1.4],[s*.48,-.35,1.52],[s*.15,-.61,1.82],[0,-.42,1.77]],[s*.18,-.26,1.77],dark);
  }
  k.gem([[0,.54,1.13],[.19,.14,1.51],[0,-.53,1.88],[-.19,.14,1.51]],[0,.07,1.73],brass);
  k.gem([[0,.37,1.44],[.126,.14,1.64],[0,-.22,1.87],[-.126,.14,1.64]],[0,.08,1.86],enamel);
  for(const s of [-1,1])for(let i=0;i<3;i++){
    const x=s*(.17+i*.127),y=.25+i*.03,z=1.449-i*.105;
    k.gem([[x-.034,y,z],[x,y+.055,z],[x+.034,y,z],[x,y-.055,z]],[x,y,z+.042],rim);
  }
  // 角套與護面合批。每個斷面以角的局部切線為軸，雙金邊中間鑲青琺瑯。
  for(const side of [-1,1]){
    for(const [x,y,z,r,dx,dy,dz] of [
      [.85,.30,.561,.34,.68,-.72,0],
      [1.25,-.124,.624,.28,.74,-.54,.39],
      [1.61,-.293,1.05,.203,.42,.11,.93],
      [1.74,-.06,1.47,.147,.05,.73,.71]
    ]){
      const axis=new T.Vector3(dx*side,dy,dz).normalize();
      const u=new T.Vector3(0,1,0).cross(axis).normalize(),v=axis.clone().cross(u);
      let prev;
      for(const [t,w,col] of [[-.39,.94,brass],[-.3,1.08,rim],[-.21,1.07,brass],[-.18,1,dark],[.17,.96,enamel],[.21,1.04,rim],[.3,1.03,brass],[.38,.83,rim]]){
        const next=[];
        for(let j=0;j<16;j++){
          const a=j*Math.PI/8;
          next.push(new T.Vector3(x*side,y,z).addScaledVector(axis,t*r)
            .addScaledVector(u,r*w*Math.cos(a)).addScaledVector(v,r*w*Math.sin(a)).toArray());
        }
        if(prev)for(let j=0;j<16;j++){
          const i=(j+1)%16;
          k.tri(prev[j],prev[i],next[i],col);k.tri(prev[j],next[i],next[j],col);
        }
        prev=next;
      }
    }
  }
  return k.mesh();
}
function mantle(b,u){
  const k=smith(b.b.Chest,u);
  for(const s of [-1,1])for(let j=0;j<5;j++){
    const z=1.35-j*.54,y=1.02-.072*j,x=1.53+.36*Math.sin(j*.81);
    for(const inset of [0,.066]){
      const p=(u,v,w)=>[s*(x+u+inset),y+v,z+w];
      k.gem([p(-.63,.82-inset,0),p(.06,.42-inset,.48-inset),p(.33,-.24,.37-inset),
        p(.16,-1.01+inset,-.12),p(-.08,-.46,-.43+inset),p(-.5,.53,-.57+inset)],
        p(.35,.07,.05),inset?enamel:brass);
    }
    for(let n=0;n<3;n++){
      const px=s*(x+.403-.025*n),py=y-.12-.19*n;
      k.gem([[px,py+.05,z+.22],[px,py,z+.32],[px,py-.05,z+.22],[px,py,z+.15]],[px+s*.045,py,z+.22],brass);
    }
    k.gem([[s*(x+.39),y+.04,z+.36],[s*(x+.54),y+.22,z-.24],
      [s*(x+.33),y+.73,z-.66],[s*(x+.14),y+.26,z-.25]],[s*(x+.43),y+.38,z-.34],0x87bfd3);
  }
  return k.mesh();
}
const count=14,point=new T.Vector3();
function ribbons(parent){
  const geometry=new T.BufferGeometry(),idx=[],uv=[];
  const pos=new T.BufferAttribute(new Float32Array(count*18),3);
  for(let j=0;j<3;j++)for(let i=0;i<count;i++){
    const p=(j*count+i)*2;
    if(i)idx.push(p-2,p-1,p,p-1,p+1,p);
    uv.push(i/(count-1),0,i/(count-1),1);
  }
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('position',pos);geometry.setIndex(idx);
  const hue={value:new T.Color()};
  const mat=new T.ShaderMaterial({side:T.DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{hue},
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v;uniform vec3 hue;void main(){
      vec2 q=clamp(v,0.,1.); float fade=(1.-q.x)*(1.-q.x);
      float edge=pow(q.y,4.)+.35*sin(q.y*3.14159);
      gl_FragColor=vec4(hue+.5*pow(q.y,15.),edge*fade*.83);
    }`});
  const m=new T.Mesh(geometry,mat);m.frustumCulled=false;m.renderOrder=5;parent.add(m);
  return {m,pos,hue};
}
export function harness(b){
  const sails=pennant(b),suit=regalia(b),face=guard(b,suit.u),lamp=pilotLight(b),shell=mantle(b,suit.u),{m,pos,hue}=ribbons(b.H.g);
  m.visible=false;let prev='',elapsed=0,breath=0;
  b.reflectionSkip.push(m);
  return {
    update(dt){
      sails.update(dt);suit.update(dt);const {st,t,phase}=b;
      const loss=st==='dead'?1-smooth(1.7,2.2,t):1;
      face.visible=loss>0;face.scale.setScalar(loss);
      lamp.visible=face.visible;lamp.scale.copy(face.scale);
      lamp.material.uniforms.tint.value.setHex(phase===3?0xff540c:0x23dfff)
        .multiplyScalar(st==='sleep'?.1:(1.9+.4*Math.sin(b.U.uT.value*3)+2.4*(b.U.uVein?.value||0))*loss);
      shell.visible=phase>1&&loss>0;
      if(shell.visible){
        const f=phase===2&&st==='shift'?smooth(.7,1.65,t):1;
        shell.scale.set(loss*(.55+.45*f),loss*(.97+.025*Math.sin(b.U.uT.value*4)),loss);
        shell.rotation.z=.022*Math.sin(b.U.uT.value*5)+b.rig.shk*.047;
        shell.material.emissive.setHex(phase===3?0x492209:0x04233d).multiplyScalar(.27+b.U.uVein.value*.36);
      }
      // 張口時從鼻端持續吐出霧，離開頭骨後保留噴出方向，逐漸上升。
      const clock=b.U.uT.value,force=Math.max(b.rig.s.jaw.x,Math.sin(clock*2.55)*.52);
      if(force>.1&&b.alive&&st!=='sleep'){
        breath+=dt;
        if(breath>=.055){
          breath%=.055;
          b.b.Head.updateWorldMatrix(true,false);
          for(const side of [-1,1]){
            const mat=b.b.Head.matrixWorld;
            point.set(side*.205,-.83,1.97).applyMatrix4(mat);
            const e=mat.elements,power=.62+force*2.2;
            b.G.fx.add(0,point.x,point.y,point.z,e[8]*power+side*.44,e[9]*power+.22,e[10]*power,
              .66,.38+force*.24,'#bbdff9',.32*force,-.4,1.1,2.4);
          }
        }
      }
      const chain=st==='chn'&&b.ch&&t>1.16&&t<2.38;
      const active=chain||st==='swp'&&t>.82/(phase===3?1.28:phase===2?1.08:1)-.07&&t<1.39||st==='chg'&&b.once.go;
      m.visible=!!active;
      if(!active){elapsed=0;prev='';return;}
      hue.value.setHex(chain?0xffb04b:phase===3?0xff7f2f:0x71e9ff);
      // 固定 60 Hz 取樣。兩格間補齊角尖與錨的位置，低幀率也維持同樣的尾跡長度。
      elapsed+=dt*60;
      const shift=Math.min(count-1,Math.floor(elapsed));
      elapsed-=Math.floor(elapsed);
      const start=chain?2:0;
      m.geometry.setDrawRange(start*6*(count-1),(chain?1:2)*6*(count-1));
      b.b.Head.updateWorldMatrix(true,false);
      for(let j=start;j<(chain?3:2);j++){
        const a=j*count*6;
        if(shift)pos.array.copyWithin(a+6*shift,a,a+6*(count-shift));
        for(let k=0;k<2;k++){
          if(chain)point.copy(b.anc.position).setY(b.anc.position.y+k*.9);
          else point.set((j?1:-1)*(1.37+.42*k),.1+.29*k,1.57+.18*k).applyMatrix4(b.b.Head.matrixWorld);
          pos.setXYZ(j*count*2+k,point.x,point.y,point.z);
        }
        for(let n=1;n<shift;n++)for(let i=0;i<6;i++){
          const x=pos.array[a+i];
          pos.array[a+n*6+i]=x+(pos.array[a+shift*6+i]-x)*n/shift;
        }
        if(prev!==st)for(let i=1;i<count;i++)pos.array.copyWithin(a+6*i,a,a+6);
      }
      prev=st;pos.needsUpdate=true;
    },
    detach(){m.removeFromParent();},
    dispose(){sails.dispose();suit.dispose();for(const o of [face,lamp,shell,m]){o.removeFromParent();o.geometry.dispose();o.material.dispose();}}
  };
}
