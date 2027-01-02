// 臉：皮膚透光、會轉的眼睛、眨眼。臉部貼圖的 alpha 存眼睛開口（1 是皮膚，.1 到 .54 是眼白與上眼皮陰影），左下角放虹膜
import * as THREE from 'three';
export function setupFace(mesh) {
  if (mesh.userData.v === 2) return setupHead(mesh);
  const d = mesh.userData, m = mesh.material = mesh.material.clone(), U = { fGaze: { value: new THREE.Vector2() }, fBlink: { value: 0 } }; m.roughness = .62; m.metalness = 0; m.normalScale.set(1, 1); const f = v => (+v).toFixed(4), [ix, iy, is] = d.iris;
  m.customProgramCacheKey = () => 'face' + JSON.stringify(d); m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform vec2 fGaze; uniform float fBlink; float fEye=0.;
float lidT(float u){ return ${f(d.tilt)}*(u+1.)*.5+${f(d.ht)}*pow(max(0.,1.-u*u),.62)*(1.-.10*u); }
float lidB(float u){ return ${f(d.tilt)}*(u+1.)*.5-${f(d.hb)}*pow(max(0.,1.-u*u),.8)*(1.+.18*u); }
vec2 faceUv(vec2 c){ return vec2((c.x+${f(d.half)})/${f(d.half * 2)},(${f(d.cy + d.half)}-c.y)/${f(d.half * 2)}); }`)
      .replace('#include <map_fragment>', `vec4 skinT=texture2D(map,vMapUv); vec3 sk=skinT.rgb; { vec2 c=vec2(vMapUv.x*${f(d.half * 2)}-${f(d.half)}-(${f(d.x0)}),${f(d.cy + d.half - d.y)}-vMapUv.y*${f(d.half * 2)}); float sd=c.x<0.?-1.:1.; vec2 e=vec2(c.x*sd-${f(d.dx)},c.y); float u=clamp(e.x/${f(d.w)},-1.,1.);
        if(abs(e.x)<${f(d.w * 1.22)}&&abs(e.y)<1.6){ float m=1.-smoothstep(.60,.80,skinT.a); float top=lidT(u),bot=lidB(u);
          if(m>.001){ float shade=clamp((skinT.a-.10)/.44,0.,1.); vec2 ic=vec2(${f(d.look)}+fGaze.x*sd,${f(d.tilt * .5 + (d.ht - d.hb) * .5 - .02)}+fGaze.y); vec2 q=(e-ic)/${f(d.r)}; vec4 ir=vec4(0.); vec2 qi=clamp(vec2(q.x*sd,-q.y),-1.,1.)*.5+.5; ir=textureGrad(map,(vec2(${f(ix)},${f(iy)})+qi*${f(is)})/1024.,dFdx(vMapUv)*1.1,dFdy(vMapUv)*1.1); ir.a*=step(dot(q,q),1.);
            vec3 ey=mix(sk,ir.rgb*1.15,ir.a); ey*=mix(vec3(.36,.30,.30),vec3(1.),shade); vec2 h1=vec2(q.x*sd+.34,q.y-.36),h2=vec2(q.x*sd-.36,q.y+.40); ey+=vec3(1.)*((1.-smoothstep(.20,.30,length(h1*vec2(1.,1.15))))*.95+(1.-smoothstep(.08,.15,length(h2)))*.45)*ir.a; sk=mix(sk,ey,m); fEye=m; }
          if(fBlink>.01&&abs(e.x)<${f(d.w * 1.06)}){ float lid=mix(top,bot-.02,fBlink); vec3 cover=texture2D(map,faceUv(vec2(c.x+(${f(d.x0)}),${f(d.y)}+top+.44))).rgb; float on=smoothstep(lid-.03,lid+.03,e.y)*(1.-smoothstep(top+.26,top+.38,e.y))*(1.-smoothstep(.98,1.06,abs(e.x)/${f(d.w)})); sk=mix(sk,cover*mix(.86,1.,smoothstep(lid,lid+.5,e.y)),on); sk=mix(sk,vec3(.035,.015,.012),(1.-smoothstep(.05,.13,abs(e.y-lid-.03)))*(1.-smoothstep(.94,1.02,abs(e.x)/${f(d.w)}))*smoothstep(.0,.25,fBlink)); fEye*=1.-on; } } }
      diffuseColor.rgb*=sk; diffuseColor.a=1.;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.16,fEye);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { float wr=dot(normal,directionalLights[0].direction); reflectedLight.directDiffuse+=directionalLights[0].color*diffuseColor.rgb*RECIPROCAL_PI*vec3(.075,.030,.022)*smoothstep(-.5,.08,wr)*(1.-smoothstep(.05,.5,wr))*(1.-fEye); }
      #endif
      reflectedLight.indirectDiffuse*=mix(vec3(1.10,1.02,1.),vec3(1.5),fEye);`);
  }; mesh.name = 'Face';
  // 眨眼與眼神：look 是眼睛要看的方向（頭部座標，x 右 y 上，單位約等於弧度），沒給就偶爾飄一下
  let t = 1 + Math.random() * 3, b = 0, sx = 0, sy = 0, ts = 0; const g = U.fGaze.value;
  return { U, shut: 0, update(dt, look) { t -= dt; if (t < 0) { b = .17; t = Math.random() < .15 ? .28 : 1.8 + Math.random() * 3.6; } b = Math.max(0, b - dt); const k = Math.sin(Math.min(1, b / .17) * Math.PI); U.fBlink.value = Math.max(this.shut, k > .02 ? Math.min(1, k * 1.25) : 0); ts -= dt; if (ts < 0) { ts = .6 + Math.random() * 2.2; sx = (Math.random() - .5) * .16; sy = (Math.random() - .5) * .07; } const X = look ? Math.max(-.62, Math.min(.62, look.x * .9)) + sx * .35 : sx, Y = look ? Math.max(-.22, Math.min(.22, look.y * .7)) + sy * .35 : sy, q = 1 - Math.exp(-22 * dt); g.x += (X - g.x) * q; g.y += (Y - g.y) * q; } };
}
// 新版的頭（userData.v = 2）：臉、耳朵、脖子一整塊。眼睛和眼線用算的，近看不會糊；頂點 alpha 是睫毛跟著眨眼下降的量
function setupHead(mesh) {
  const d = mesh.userData, m = mesh.material = mesh.material.clone(), U = { fGaze: { value: new THREE.Vector2() }, fBlink: { value: 0 } }, f = v => (+v).toFixed(4), C = h => { const c = new THREE.Color(h); return `vec3(${f(c.r)},${f(c.g)},${f(c.b)})`; };
  let k = 1; if (mesh.skeleton) { const e = mesh.skeleton.boneInverses[0].elements; k = Math.hypot(e[0], e[1], e[2]); }
  m.roughness = .58; m.metalness = 0; m.vertexColors = true; m.side = THREE.DoubleSide; m.customProgramCacheKey = () => 'head4' + JSON.stringify(d) + f(k); m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = 'uniform float fBlink;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
if(color.a<.9) transformed.y-=color.a*fBlink*${(.04 / k).toExponential(6)};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform vec2 fGaze; uniform float fBlink; float fEye=0.,fSkin=1.; vec3 fGlow=vec3(0.);
float lidT(float u){ return ${f(d.tilt)}*(u+1.)*.5+${f(d.ht)}*pow(max(0.,1.-u*u),.62)*(1.-.10*u); }
float lidB(float u){ return ${f(d.tilt)}*(u+1.)*.5-${f(d.hb)}*pow(max(0.,1.-u*u),.8)*(1.+.18*u); }
float fN(float x){ float i=floor(x),t=x-i; t=t*t*(3.-2.*t); return mix(fract(sin(i*91.7)*437.58),fract(sin((i+1.)*91.7)*437.58),t); }`)
      .replace('#include <map_fragment>', `if(vColor.a>.9&&!gl_FrontFacing) discard; // 皮膚只畫正面，邊緣才不會冒出亮點
      vec3 sk=texture2D(map,vMapUv).rgb; { vec2 c=vec2((vMapUv.x-.5)*${f(d.hu * 2)},${f(d.cy + d.hv)}-vMapUv.y*${f(d.hv * 2)}); float sd=c.x<0.?-1.:1.; vec2 e=vec2(c.x*sd-${f(d.dx)},c.y-${f(d.y)}); float u=e.x/${f(d.w)};
        if(vColor.a<.9) fSkin=0.; else if(abs(u)<1.25&&abs(e.y)<2.2){ float uc=clamp(u,-1.,1.),aa=fwidth(e.y)*.7+.003,top0=lidT(uc)+max(0.,u-1.)*.55,bot=lidB(uc),top=mix(top0,bot+.03,fBlink); float in1=smoothstep(-.035,.035,1.-abs(u));
          // 閉眼時蓋下來的眼皮
          if(fBlink>.01){ vec3 cv=texture2D(map,vec2(vMapUv.x,(${f(d.cy + d.hv - d.y)}-top0-.26)/${f(d.hv * 2)})).rgb; sk=mix(sk,cv*mix(.88,1.,smoothstep(top,top+.7,e.y)),smoothstep(top-aa,top+aa,e.y)*(1.-smoothstep(top0+.20,top0+.30,e.y))*in1); }
          float m=smoothstep(-aa,aa,min(top-e.y,e.y-bot))*in1;
          if(m>.001){ vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition); vec2 s0=dFdx(c),s1=dFdy(c); vec3 n=normalize(cross(q0,q1)),a1=cross(q1,n),a0=cross(n,q0),tx=a1*s0.x+a0*s1.x,ty=a1*s0.y+a0*s1.y; vec3 vd=normalize(vViewPosition); vec2 pl=vec2(dot(normalize(tx),vd),dot(normalize(ty),vd))/max(.45,abs(dot(n,vd)))*smoothstep(0.,.16,min(top-e.y,e.y-bot));
            vec2 ic=vec2(${f(d.look)}+fGaze.x*sd,${f(d.tilt * .5 + (d.ht - d.hb) * .5 - .01 + (d.iy || 0))}+fGaze.y); vec2 q=(e-vec2(pl.x*sd,pl.y)*.10-ic)/vec2(${f(d.r)},${f(d.r * 1.10)}); float rr=length(q),ae=aa/${f(d.r)};
            vec2 h=vec2(q.x*sd,q.y); float an=atan(h.y,h.x+1e-5),fb=fN(an*9.+3.)*.6+fN(an*23.)*.4;
            vec3 ir=mix(${C(d.iris[1])},${C(d.iris[0])},smoothstep(.55,-.75,h.y)); ir*=.80+.42*fb*smoothstep(.30,.62,rr)*(1.-smoothstep(.78,.95,rr)); ir+=${C(d.iris[0])}*.42*smoothstep(.30,.0,abs(rr-.66))*smoothstep(.05,-.55,h.y); ir=mix(ir,${C(d.iris[2])},smoothstep(.66,.97,rr)*.88); ir=mix(ir,${C(d.iris[2])}*.55,smoothstep(.10,.95,h.y)*.72);
            ir=mix(ir,vec3(.006,.010,.012),1.-smoothstep(.36-ae,.41+ae,rr)); float ia=1.-smoothstep(.965-ae*1.5,.985+ae*1.5,rr);
            float lid=top-e.y; vec3 ey=sk*mix(vec3(1.),vec3(.86,.74,.72),pow(abs(uc),5.)); ey=mix(ey,ir,ia); ey*=mix(vec3(.34,.27,.29),vec3(1.),smoothstep(-.02,.46,lid))*mix(.86,1.,smoothstep(0.,.16,e.y-bot));
            float g1=1.-smoothstep(.80,1.12,length((h-vec2(-.33,.40))/vec2(.255,.215))),g2=1.-smoothstep(.75,1.2,length((h-vec2(.36,-.42))/vec2(.125,.11))); float gl=(g1*.95+g2*.5)*ia; ey=mix(ey,vec3(.96,.98,1.),gl); fGlow=vec3(.10,.11,.12)*gl*m+ir*ia*m*.05;
            sk=mix(sk,ey,m); fEye=m; }
          // 上眼線（外側粗、帶一點尾）和下眼線
          float th=mix(.040,.155,smoothstep(-1.,.5,u))*(1.-smoothstep(1.0,1.20,u)); float l1=smoothstep(-aa,aa,e.y-top+.045*smoothstep(-1.1,-.4,u))*smoothstep(-aa,aa,top+th-e.y)*smoothstep(-1.06,-.92,u);
          float t2=.012+.030*smoothstep(-.2,.75,u)*(1.-smoothstep(.95,1.1,u)); float l2=smoothstep(-aa,aa,t2-abs(e.y-bot+.01))*smoothstep(-.55,.35,u)*(1.-smoothstep(1.,1.08,u))*.78; float ln=max(l1*.97,l2); sk=mix(sk,mix(${C(d.lash)},${C(d.lash)}*2.6+vec3(.03,.01,.0),l2*(1.-l1)),ln); fEye*=1.-ln; fSkin=1.-max(ln,fEye); fGlow*=1.-ln; } }
      diffuseColor.rgb*=sk; diffuseColor.a=1.;`)
      .replace('#include <color_fragment>', mesh.userData.eyeTint ? 'if(vColor.a>.9) diffuseColor.rgb*=vColor.rgb;' : 'if(vColor.a>.9) diffuseColor.rgb*=mix(vColor.rgb,vec3(1.),fEye);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(.7,roughness,fSkin),.10,fEye);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=fGlow;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { float wr=dot(normal,directionalLights[0].direction); reflectedLight.directDiffuse+=directionalLights[0].color*diffuseColor.rgb*RECIPROCAL_PI*vec3(.085,.034,.024)*smoothstep(-.5,.08,wr)*(1.-smoothstep(.05,.5,wr))*fSkin; }
      #endif
      // 站在暖色燈火旁：皮膚留一點暖，不要整張臉變橘紅
      { vec3 ir=reflectedLight.directDiffuse/max(diffuseColor.rgb,vec3(.02)); float mx=max(ir.r,max(ir.g,ir.b)),st=mx>1e-4?1.-min(ir.r,min(ir.g,ir.b))/mx:0.,wk=smoothstep(.45,.90,st)*mix(.62,.75,fEye)*max(fSkin,fEye); reflectedLight.directSpecular=mix(reflectedLight.directSpecular,vec3(dot(reflectedLight.directSpecular,vec3(.36,.54,.10))),.7*fEye); reflectedLight.directDiffuse=mix(reflectedLight.directDiffuse,diffuseColor.rgb*dot(ir,vec3(.36,.54,.10))*vec3(1.10,.98,.86),wk); }
      reflectedLight.indirectDiffuse*=mix(vec3(1.),mix(vec3(1.35),vec3(1.10,1.02,1.),fSkin),max(fSkin,fEye));`);
  }; mesh.name = 'Face';
  // 眨眼與眼神：look 是眼睛要看的方向（頭部座標，x 右 y 上，單位約等於弧度），沒給就偶爾飄一下
  let t = 1 + Math.random() * 3, b = 0, sx = 0, sy = 0, ts = 0; const g = U.fGaze.value;
  return { U, shut: 0, update(dt, look) { t -= dt; if (t < 0) { b = .17; t = Math.random() < .15 ? .28 : 1.8 + Math.random() * 3.6; } b = Math.max(0, b - dt); const k = Math.sin(Math.min(1, b / .17) * Math.PI); U.fBlink.value = Math.max(this.shut, k > .02 ? Math.min(1, k * 1.25) : 0); ts -= dt; if (ts < 0) { ts = .6 + Math.random() * 2.2; sx = (Math.random() - .5) * .16; sy = (Math.random() - .5) * .07; } const X = look ? Math.max(-.62, Math.min(.62, look.x * .9)) + sx * .35 : sx, Y = look ? Math.max(-.22, Math.min(.22, look.y * .7)) + sy * .35 : sy, q = 1 - Math.exp(-22 * dt); g.x += (X - g.x) * q; g.y += (Y - g.y) * q; } };
}
