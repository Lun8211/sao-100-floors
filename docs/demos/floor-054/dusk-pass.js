// MIT · ai_assisted: true · human_reviewed: true
// F054. All screen passes use the real camera depth and linear scene light.
// Dry scenes skip both the mirror pass and its animated actors.
import * as T from 'three';
import {innSconce} from './inn-house.js';
import {gateLamp} from './south-gate.js';
import {reflectedCast} from './reflected-cast.js';

const vert=`
varying vec2 vUv;
void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const common=`
varying vec2 vUv;
uniform sampler2D beauty, zMap, mirror, rock, relief, shafts, sm;
uniform mat4 invVP, reflectionVP, lightVP;
uniform vec2 texel;
uniform vec3 eye, lightDir;
uniform float wet, time, shadows, dusk, night, sunPower, still;
vec3 positionAt(vec2 uv,float d){
  vec4 v=invVP*vec4(uv*2.-1.,d*2.-1.,1.);
  return v.xyz/v.w;
}
float lum(vec3 c){return dot(c,vec3(.25,.65,.1));}
float hash(vec2 a){
 vec3 q=fract(a.xyx*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 a){
 vec2 i=floor(a),t=fract(a);t=t*t*(3.-2.*t);
 return mix(mix(hash(i),hash(i+vec2(1,0)),t.x),mix(hash(i+vec2(0,1)),hash(i+1.),t.x),t.y);
}
`;

// Half-light is integrated only as far as the first opaque surface. A blocked
// sun should not cast a halo over a foreground tower or across the entire screen.
const mist=common+`
#include <packing>
float visible(vec3 q){
 if(shadows<.5)return .64;
 if(min(min(q.x,q.y),q.z)<0.||max(max(q.x,q.y),q.z)>1.)return .5;
 return step(q.z-.00042,unpackRGBAToDepth(texture2D(sm,q.xy)));
}
void main(){
 vec2 uv=vUv;
 float z=texture2D(zMap,uv).r;
 vec3 ray=positionAt(uv,z)-eye;float dist=min(length(ray),36.);ray=normalize(ray);
 float ct=max(dot(ray,lightDir),0.);
 float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 vec3 ori=(lightVP*vec4(eye,1.)).xyz, slope=(lightVP*vec4(ray,0.)).xyz;
 float sum=0.;
 if(wet*sunPower>.01){
   for(int i=0;i<28;i++){
     float t=(float(i)+jitter)*(dist/28.);
     float h=eye.y+ray.y*t;
     sum+=visible(ori+t*slope)*exp(-.116*max(0.,h-1.))*exp(-t*.033);
   }
   sum*=dist/28.;
 }
 // Reserved channels carry a soft, thresholded small-scale glow.
 vec3 bright=vec3(0.);
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
   vec3 c=texture2D(beauty,uv+vec2(float(i),float(j))*texel*1.44).rgb;
   bright+=min(c,vec3(4.))*smoothstep(.52,1.6,lum(c));
 }
 float light=wet*sunPower*sum*(.003+.012*pow(ct,6.)+.064*pow(ct,44.)+.34*pow(ct,420.));
 gl_FragColor=vec4(bright/9.,light);
}`;

const composite=common+`
// 2 scales of low-frequency height variation break up the wet edge.
// Use the existing cobble pattern for both joints and local surface tilt.
vec3 wetRoad(vec3 col,vec3 p,vec3 view,float dist){
 vec2 q=p.xz;vec2 st=(q+vec2(14.,21.))/3.85;
 float crack=texture2D(rock,st).g;
 vec2 stones=texture2D(relief,st).rg*2.-1.;
 float grain=noise(q*9.)*.07+noise(q*22.)*.04;
 float r=noise(q*vec2(.34,.71)+5.)*.56+noise(q*vec2(.85,1.98))*.25+noise(q*4.)*.09+grain;
 // The crowned north walk drains faster. Break up its edge along individual
 // cobbles and preserve the raised inlaid star beneath the reflected sky.
 float dry=1.-smoothstep(-17.,-5.,q.y+2.2*(noise(q*.73)-.5));
 float trim=1.-smoothstep(1.65,2.55,length(q-vec2(0.,4.)));
 // Proud stone faces shed water first. Keep the compass readable and let
 // pooled water form in the lower joints, even at full saturation.
 float ridge=smoothstep(.22,.67,crack+.23*noise(q*3.3));
 r-=(1.-wet)*.24+dry*(.15+.16*crack+.105*noise(q*3.3))+.093*ridge+.072*trim;
 float basin=smoothstep(.47,.55,r+.1*(.32-crack));
 float water=smoothstep(.43,.62,r+.07*(.42-crack));
 float fresnel=pow(clamp(1.+view.y,0.,1.),3.);
 vec2 ripple=vec2(noise(q*vec2(3.,14.)+vec2(.18*time,0.)),
                  noise(q*vec2(2.,24.)+vec2(0.,.24*time)))-.5;
 vec4 projected=reflectionVP*vec4(p.x,0.,p.z,1.);
 vec2 uv=projected.xy/projected.w*.5+.5;
 vec2 offset=stones*mix(.041,.002,water)+ripple*vec2(.007,.020)*(1.-still);
 uv+=offset*min(1.,7./max(dist,.3));
 vec2 dd=texel*mix(3.8,.76,water);
 vec3 ref=texture2D(mirror,uv).rgb*.4;
 ref+=.15*(texture2D(mirror,uv+dd).rgb+texture2D(mirror,uv-dd).rgb+
           texture2D(mirror,uv+dd*vec2(-1.,1.)).rgb+texture2D(mirror,uv+dd*vec2(1.,-1.)).rgb);
 vec3 n=normalize(vec3(offset.x*1.65,1.,offset.y*2.05));
 float spec=pow(max(dot(reflect(view,n),lightDir),0.),mix(77.,620.,water));
 float strength=clamp(.057+.19*fresnel+basin*(.17+.45*fresnel),0.,.83);
 vec3 base=col*mix(vec3(.74,.73,.79),vec3(.29,.33,.45),basin);
 strength*=(1.-.51*trim)*(.65+.35*basin);
 vec3 lit=mix(base,ref*vec3(.93,.94,1.03),strength)+
   vec3(1.,.54,.21)*spec*sunPower*(.52+2.25*water)*smoothstep(.095,.68,lum(ref));
 float border=(1.-smoothstep(8.2,10.7,abs(q.x)))*(1.-smoothstep(16.,19.,abs(q.y)));
 return mix(col,lit,border*(1.-dry*.64)*(1.-.26*trim-.23*ridge*(1.-basin)));
}
float zDistance(float z){return 13.125/(175.-z*174.925);}
float contacts(vec2 uv,float d){
 float ao=0.;
 vec2 radius=texel*clamp(65./d,2.,11.);
 vec2 angle=vec2(.98,.18);
 for(int i=0;i<8;i++){
  float t=(float(i)+.5)/8.;
  float dz=d-zDistance(texture2D(zMap,uv+angle*radius*t).r);
  ao+=smoothstep(.025,.13,dz)*(1.-smoothstep(.19,.68,dz));
  angle=mat2(-.737,.676,-.676,-.737)*angle;
 }
 return 1.-ao*.087;
}
float lantern(vec3 v){
 float r=dot(v,v);
 return 1.-smoothstep(.1,1.,r*.061);
}
vec3 pools(vec3 p,vec3 base){
 float l=lantern(p-vec3(3.8,2.72,-.64))+lantern(p-vec3(-3.83,2.73,-12.27))+
         lantern(p-vec3(3.66,2.94,-15.47));
 vec3 d=vec3(abs(p.x)-6.27,p.y-1.77,p.z-4.);
 l+=1.18*lantern(d*vec3(1.,1.,.67));
 // Both porch lights and the shelf lamp share the existing depth pass.
 if(p.x>3.6 && p.z>2. && p.z<13. && p.y<9.){
   vec3 porch=vec3(p.x,p.y,abs(p.z-7.))-vec3(${innSconce.join(',')});
   l+=.59*lantern(porch*vec3(1.61,1.62,1.923));
   l+=.421*lantern((p-vec3(7.45,.69,8.606))*vec3(2.4,2.31,2.8));
   l+=.628*lantern((p-vec3(7.97,5.12,9.22))*vec3(1.56,1.63,1.36));
 }
 // The sconce glass, halo and pool share the same surveyed centre. Fold
 // the two jambs onto one axis. The depth pass already knows the surface.
 if(p.z>13. && p.y<8.){
   vec3 lamp=vec3(abs(p.x),p.y,p.z)-vec3(${gateLamp.join(',')});
   l+=1.28*lantern(lamp*vec3(.84,.85,.91));
   // The glass transom is a broad, dimmer source over the oak and bronze.
   vec3 spill=(p-vec3(0.,4.32,20.02))*vec3(.82,.91,1.68);
   l+=.58*lantern(spill);
 }
 return l*vec3(1.,.49,.16)*(.036+min(base*1.2,vec3(.39)));
}
vec3 film(vec3 c){
 // Preserve coloured highlights on brass and warm glass.
 c=max(vec3(0.),c);
 return clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
}
void main(){
 vec2 uv=vUv;
 float z=texture2D(zMap,uv).r;
 vec3 world=positionAt(uv,z), v=world-eye;
 float dist=length(v);v/=max(dist,.001);
 float ct=max(dot(v,lightDir),0.);
 vec3 c=texture2D(beauty,uv).rgb;
 bool sky=z>.999986;
 if(sky){
   float el=smoothstep(-.08,.87,v.y);
   float clouds=noise(v.xz*vec2(3.5,6.5)/(max(.08,v.y)+.28)+.004*time);
   vec3 cloud=mix(vec3(1.38,.62,.28),vec3(.255,.164,.28),el);
   c=mix(c,cloud*(.64+.37*clouds),.39*dusk);
   c+=sunPower*vec3(1.,.59,.24)*(.41*pow(ct,8.)+1.7*pow(ct,82.)+3.1*pow(ct,840.));
   c+=sunPower*vec3(12.,9.,5.)*smoothstep(.99968,.99983,ct);
   vec3 midnight=mix(vec3(.094,.115,.23),vec3(.009,.016,.071),smoothstep(.0,.53,v.y));
   c=mix(c,midnight*(.70+.40*clouds),night*.94);
 }else{
   // Resolved depth can belong to a subpixel MSAA sample. Account for
   // its footprint at grazing angles rather than clipping an entire scanline.
   float above=abs(world.y-.002);
   if(wet>.0 && above<.044 && abs(world.x)<10.7 && abs(world.z)<19. && eye.y>.08 && v.y<-.001){
     float edge=min(.044,.013+dist*texel.y*.84);
     float level=1.-smoothstep(.006,edge,above);
     vec3 plane=eye+v*(-eye.y/v.y);
     float range=1.-smoothstep(13.,25.,dist+1.4*(noise(plane.xz*.89)-.5));
     c=mix(c,wetRoad(c,plane,v,dist),level*range*wet);
   }
   c*=contacts(uv,zDistance(z));
   if(night>0.)c+=night*pools(world,c);
   float fog=1.-exp(-max(dist-1.,0.)*mix(.010,.013,wet));
   vec3 air=mix(vec3(.16,.223,.32),vec3(.138,.118,.22),dusk);
   air=mix(air,vec3(1.07,.52,.211),pow(ct,10.)*sunPower);
   air=mix(air,vec3(.055,.077,.166),night);
   c=mix(c,air,fog*.53);
   c+=vec3(.176,.069,.017)*sunPower*pow(ct,150.)*smoothstep(5.,27.,dist);
 }
 vec4 ls=texture2D(shafts,uv)*.19;
 vec2 dir=vec2(1.,0.);
 for(int i=0;i<12;i++){
   vec2 dv=dir*(.45+float(i)*.12)*texel;
   ls.rgb+=texture2D(shafts,uv+dv*11.).rgb*.0675;
   ls.a+=texture2D(shafts,uv+dv*3.8).a*.0675;
   dir=mat2(-.737,.676,-.676,-.737)*dir;
 }
 c+=ls.rgb*vec3(.27,.22,.166)*(1.+night*.46)*(1.-.45*still);
 c+=ls.a*vec3(.96,.511,.197);
 float border=dot(uv-.5,uv-.5);
 c*=1.045-.58*border;
 c=mix(vec3(lum(c)),c,.94);
 c+=vec3(.003,.002,.009)*exp(-lum(c)*4.);
 c=film(c*1.11);
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`;

// Keep a single, static copy of the above-ground silhouettes. The pavement is
// rough enough to suppress sub-pixel detail, loose petals and distant scenery.
function shopMirror(scene,group){
  const reflected=new T.Scene(),points=[],tints=[];
  reflected.background=new T.Color(0xedb09b);
  const sky=group.getObjectByName('天光・薄暮').clone();
  sky.onBeforeRender=()=>{};
  reflected.add(sky);
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  for(const o of group.children){
    if(!/^054-outside-(stone|wall|roof|wood|iron|paint|glow|linen|leaf|canopy|banner)$/.test(o.name))continue;
    const {position:xyz,color,normal}=o.geometry.attributes;
    const idx=o.geometry.index.array;
    const emissive=o.name.endsWith('glow');
    for(let i=0;i<idx.length;i+=3){
      const j=idx[i];
      a.fromBufferAttribute(xyz,j);
      if(Math.abs(a.x)>18||a.z< -23||a.z>25||a.y< -.03)continue;
      b.fromBufferAttribute(xyz,idx[i+1]);c.fromBufferAttribute(xyz,idx[i+2]);
      if(Math.max(a.y,b.y,c.y)<.075)continue;
      const area=b.sub(a).cross(c.sub(a)).lengthSq();
      if(area<(emissive?.000016:.00055))continue;
      const diffuse=.49+.28*normal.getY(j)+.17*normal.getZ(j);
      for(let k=i;k<i+3;k++){
        const u=idx[k];
        points.push(xyz.getX(u),xyz.getY(u),xyz.getZ(u));
        tints.push(color.getX(u)*(emissive?1.78:diffuse),color.getY(u)*(emissive?1.28:diffuse*.85),
                   color.getZ(u)*(emissive?.83:diffuse*.97));
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(tints,3));
  const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  reflected.add(new T.Mesh(geo,mat));
  // The actor batch uses the same animated bones as the live scene, including
  // residents just outside the camera. No screen samples or previous-frame data.
  const actors=reflectedCast(scene,group);
  reflected.add(actors.mesh);
  function update(night){
    mat.color.setRGB(1-.59*night,1-.47*night,1-.25*night);
    actors.update(night);
  }
  return {scene:reflected,update,get count(){return actors.mesh.geometry.drawRange.count/3},
    dispose(){actors.dispose();geo.dispose();mat.dispose()}};
}

export function lanternPass(renderer,scene,camera,group,sun){
  const half=renderer.extensions.has('EXT_color_buffer_float');
  const type=half?T.HalfFloatType:T.UnsignedByteType;
  const beauty=new T.WebGLRenderTarget(1,1,{type});
  beauty.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);
  const mistMap=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false});
  const reflection=new T.WebGLRenderTarget(1,1,{type});
  const mirrorCam=new T.PerspectiveCamera();
  let mirrored;
  const ground=group.getObjectByName('054-outside-street').material;
  const values={
    beauty:beauty.texture,zMap:beauty.depthTexture,mirror:reflection.texture,shafts:mistMap.texture,
    rock:ground.map,relief:ground.normalMap,texel:new T.Vector2(),
    invVP:new T.Matrix4(),lightVP:sun.shadow.matrix,reflectionVP:new T.Matrix4(),
    eye:camera.position,lightDir:new T.Vector3(),wet:0,time:0,shadows:0,sm:null,
    night:0,dusk:0,sunPower:0,still:0
  };
  const uniforms=Object.fromEntries(Object.entries(values).map(([k,value])=>[k,{value}]));
  const quad=new T.PlaneGeometry(2,2),ortho=new T.OrthographicCamera(-1,1,1,-1,0,2);
  function screen(fragmentShader){
    const shader=new T.ShaderMaterial({vertexShader:vert,fragmentShader,uniforms,depthWrite:false,depthTest:false,toneMapped:false});
    const mesh=new T.Mesh(quad,shader);mesh.frustumCulled=false;
    return mesh;
  }
  const haze=screen(mist),grade=screen(composite);
  const size=new T.Vector2(),target=new T.Vector3();
  function reflect(night){
    // Horizontally mirrored field of view. Projecting world position in the
    // reflected camera avoids screen-space swimming as the camera turns.
    camera.getWorldDirection(target).add(camera.position);target.y*=-1;
    mirrorCam.position.copy(camera.position);mirrorCam.position.y*=-1;
    mirrorCam.up.set(0,-1,0);mirrorCam.lookAt(target);
    mirrorCam.projectionMatrix.copy(camera.projectionMatrix);
    mirrorCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    mirrorCam.updateMatrixWorld();
    values.reflectionVP.multiplyMatrices(mirrorCam.projectionMatrix,mirrorCam.matrixWorldInverse);
    mirrored??=shopMirror(scene,group);
    mirrored.update(night);
    renderer.setRenderTarget(reflection);
    renderer.render(mirrored.scene,mirrorCam);
  }
  function render({wet,dusk,night,cloud},time,still){
    renderer.getDrawingBufferSize(size);
    const w=size.x,h=size.y;
    const msaa=renderer.shadowMap.enabled?Math.min(4,renderer.capabilities.maxSamples):0;
    if(beauty.samples!==msaa){beauty.dispose();beauty.samples=msaa}
    beauty.setSize(w,h);
    mistMap.setSize(Math.ceil(w/4),Math.ceil(h/4));
    if(wet)reflection.setSize(Math.ceil(w*.415),Math.ceil(h*.415));
    values.texel.set(1/w,1/h);
    camera.updateMatrixWorld();
    values.invVP.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
    values.lightDir.subVectors(sun.position,sun.target.position).normalize();
    uniforms.time.value=still?0:time;uniforms.still.value=Number(still);
    uniforms.wet.value=wet;uniforms.night.value=night;uniforms.dusk.value=dusk;
    uniforms.sunPower.value=(1-night)*(1-cloud)*dusk;
    const old=renderer.getRenderTarget();
    try{
      renderer.setRenderTarget(beauty);
      renderer.render(scene,camera);
      uniforms.sm.value=sun.shadow.map?.texture||null;
      uniforms.shadows.value=renderer.shadowMap.enabled&&uniforms.sm.value?1:0;
      if(wet)reflect(night);
      renderer.setRenderTarget(mistMap);
      renderer.render(haze,ortho);
      renderer.setRenderTarget(old);
      renderer.render(grade,ortho);
    }finally{renderer.setRenderTarget(old)}
  }
  function dispose(){
    mirrored?.dispose();
    for(const obj of [beauty,mistMap,reflection,haze.material,grade.material,quad])obj.dispose();
  }
  return {render,dispose,get castCount(){return mirrored?.count??0}};
}
