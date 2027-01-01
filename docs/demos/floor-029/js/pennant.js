// 船殼下藏著七對折帆狀背鰭。每片繞根部轉動，前方先起，尾端被慣性帶開。
import * as T from 'three';
import {smooth} from './util.js';
export function pennant(b){
  const xyz=[],rgb=[],id=[],edge=[],col=new T.Color();
  for(const s of [-1,1])for(let j=0;j<7;j++){
    function v(x,y,z){return [s*(x+.0001),y,z];}
    function tri(a,c,d,tint,lit=0){
      xyz.push(...a,...c,...d);col.setHex(tint);
      for(let i=0;i<3;i++){id.push(j);rgb.push(col.r,col.g,col.b);edge.push(lit);}
    }
    const h=1.38+.94*Math.sin(.57*j+.38),w=.51+.15*Math.cos(.47*j);
    const foot=v(.02,.03,w),heel=v(0,0,-w*.52),tip=v(.78,h,-1.33),elbow=v(.53,h*.64,-.18);
    const rib=v(.49,h*.33,-.25),spine=v(.62,h*.72,-.71);
    tri(foot,heel,rib,0x15384e);tri(heel,tip,rib,0x1e6095);
    tri(foot,elbow,rib,0xc7efff);tri(elbow,tip,rib,0x65c1ee);
    tri(rib,tip,spine,0xe3fdff,.75);
    const a=v(.47,h*.31,-.09),d=v(.67,h*.7,-.51);
    tri(foot,a,elbow,0xe79d47);tri(a,elbow,d,0xffd479,.8);tri(d,elbow,tip,0xffedba,1);
    for(let k=0;k<4;k++){
      const t=k*.13+.14,p=v(.35+t*.48,h*t,-.66*t);
      tri(p,v(.56+.35*t,h*(t+.09),-.61*t-.12),v(.54+.36*t,h*t,-.68*t-.09),0xdef9ff,1);
    }
  }
  const geo=new T.BufferGeometry();
  for(const [key,arr,n] of [['position',xyz,3],['tone',rgb,3],['rib',id,1],['edge',edge,1]])
    geo.setAttribute(key,new T.Float32BufferAttribute(arr,n));
  const u={rise:{value:0},fire:{value:0},lean:{value:0},tm:{value:0},fade:{value:1}};
  const mesh=new T.Mesh(geo,new T.ShaderMaterial({side:T.DoubleSide,uniforms:u,
    vertexShader:`attribute vec3 tone;attribute float rib,edge;
      uniform float rise,fire,lean,tm,fade;varying vec3 rgb;
      void main(){
        float side=sign(position.x+.000001);
        float k=smoothstep(.09*rib,.09*rib+.39,rise);
        float flame=smoothstep(.09*rib,.09*rib+.39,fire);
        float a=(1.-k)*1.2+.1-flame*.02+.035*sin(tm*3.8-rib*.54)+lean*side*(1.-flame);
        vec3 v=position;float s=sin(a),c=cos(a);
        v.xz=vec2(v.x,v.z-.18*flame*v.y);
        vec3 q=vec3(c*v.x+s*side*v.y,c*v.y-s*side*v.x,v.z);
        q*=k*fade*mix(1.,.62,flame);q.x*=mix(1.,.42,flame);
        q+=vec3(side*(1.08+.2*sin(rib*.6))*mix(1.,.24,flame),1.16-.034*rib+.42*flame,1.15-rib*.59);
        float hot=smoothstep(.0,.44,fire-rib*.09);
        rgb=mix(tone,vec3(tone.b*1.3,tone.g*.28,tone.r*.09),hot);
        rgb*=.55+edge*(1.66+.72*sin(tm*5.-rib*.71))+2.5*k*(1.-k);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);
      }`,
    fragmentShader:`varying vec3 rgb;void main(){gl_FragColor=vec4(rgb,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}));
  mesh.frustumCulled=false;b.b.Chest.add(mesh);
  return {update(dt){
    const {st,phase,t}=b;
    const f=st==='shift'?smooth(.58,2.31,t):1;
    u.rise.value=phase===1?0:phase===2?f:1;
    u.fire.value=phase===3?f:0;
    u.tm.value+=dt;u.fade.value=st==='dead'?1-smooth(1.62,2.16,t):1;
    u.lean.value+=((b.rig.lag||0)*.52-u.lean.value)*(1-Math.exp(-6*dt));
    mesh.visible=u.rise.value>0&&u.fade.value>0;
  },dispose(){mesh.removeFromParent();geo.dispose();mesh.material.dispose();}};
}
