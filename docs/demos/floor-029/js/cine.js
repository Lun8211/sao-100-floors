// 電影光影：HDR 線性緩衝 → 接觸陰影、空氣透視、燈火光池、雲影、冰面反射、泛光、光束 → 調色
// 改自 SAO 100 Floors 第 1 層 town-light.js（MIT，SAO 100 Floors Contributors；其架構源自第 41 層）
// 路燈周圍的光霧學第 68 層的燈光體積（MIT），這裡改用沿視線積分的公式解，不逐步取樣；底片顆粒和冷暖分色調也參考第 68 層
// 本層新增：冰面螢幕反射、畫質分級、由樓層直接給參數、室內模式
import * as THREE from 'three';
export const LAMPS = 14;
const TIER = { high: { aa: 4, ao: 14, beam: 20, ssr: 26 }, mid: { aa: 2, ao: 9, beam: 12, ssr: 16 }, low: { aa: 0, ao: 6, beam: 0, ssr: 0 } };
export function createCine(renderer, camera, { tier = 'high', time = { value: 0 }, noise = null } = {}) {
  if (!renderer.capabilities.isWebGL2) return null;
  const Q = TIER[tier] || TIER.high, gl = renderer.getContext(), hdr = !!renderer.extensions.get('EXT_color_buffer_float') || !!renderer.extensions.get('EXT_color_buffer_half_float');
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType; let maxS = 0; try { maxS = hdr ? (gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)?.[0] ?? 0) : renderer.capabilities.maxSamples; } catch { }
  const surface = new THREE.WebGLRenderTarget(2, 2, { type, samples: Math.min(maxS, Q.aa) }); surface.depthTexture = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType);
  let sure = false; // 第一格確認這台裝置畫得出來，不行就丟錯讓 game.js 退回一般畫面
  const bright = new THREE.WebGLRenderTarget(2, 2, { type, depthBuffer: false }), glow = bright.clone(), veil = bright.clone();
  const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = (r = 0, g = 0, b = 0) => new THREE.Color(r, g, b);
  const u = {
    stage:{value:0}, lens:{value:0}, veil:{value:veil.texture}, wake29:{value:new THREE.Vector4(0,0,9,0)}, beacon: { value: new THREE.Vector4(0,0,0,-1) }, picture: { value: surface.texture }, depth: { value: surface.depthTexture }, bright: { value: bright.texture }, glow: { value: glow.texture }, texel: { value: new THREE.Vector2() }, stretch: { value: new THREE.Vector2() }, frustum: { value: new THREE.Vector2() }, eyeToWorld: { value: camera.matrixWorld }, worldToClip: { value: new THREE.Matrix4() },
    sun: { value: V3(0, 1, 0) }, sunSpot: { value: V3() }, air: { value: C(.4, .5, .6) }, airGlow: { value: C(1, .9, .7) }, exposure: { value: 1 }, haze: { value: .0016 }, hazeH: { value: 62 }, clouds: { value: 0 }, shafts: { value: 0 }, bloom: { value: .1 }, split: { value: 1 }, danger: { value: 0 }, night: { value: 0 }, lampLevel: { value: 0 }, indoor: { value: 0 }, wet: { value: 1 }, time, noiseT: { value: noise },
    lamps: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) }, lampTint: { value: C(1, .56, .22) }, vol: { value: 0 }, grain: { value: .012 }, contactOn: { value: 1 } };
  const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.PlaneGeometry(2, 2), mats = [];
  const pass = frag => { const m = new THREE.ShaderMaterial({ uniforms: u, defines: { ...(hdr ? { CINE_HDR: 1 } : {}), EDGE_FILTER: Q.aa ? 0 : 1, AO: Q.ao, BEAM: Q.beam, SSR: Q.ssr }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 coord;\n' + frag }); mats.push(m); const q = new THREE.Mesh(quad, m); q.frustumCulled = false; const s = new THREE.Scene(); s.add(q); return s; };
  const extract = pass(`uniform sampler2D picture,depth; uniform vec2 texel,frustum; uniform vec3 sunSpot;
    void main(){ vec3 light=vec3(0.); for(int i=0;i<4;i++){ vec3 c=texture2D(picture,coord+texel*(vec2(i%2,i/2)*2.-1.)).rgb; float l=dot(c,vec3(.32,.52,.16));
      #ifdef CINE_HDR
      light+=min(c,vec3(6.))*smoothstep(1.15,2.1,l);
      #else
      light+=c*smoothstep(.74,.99,l);
      #endif
      } float z=frustum.x*frustum.y/(frustum.y+texture2D(depth,coord).r*(frustum.x-frustum.y)); vec2 away=(coord-sunSpot.xy)*vec2(texel.y/texel.x,1.); gl_FragColor=vec4(light*.25,smoothstep(1120.,1260.,z)*exp(-dot(away,away)*5.)); }`);
  const blur = pass(`uniform sampler2D bright; uniform vec2 texel; uniform vec3 sunSpot; uniform float shafts;
    void main(){ vec3 light=texture2D(bright,coord).rgb*2.; for(int j=0;j<10;j++){ float a=float(j)*2.39996; light+=texture2D(bright,coord+vec2(cos(a),sin(a))*texel*(4.+float(j)*1.65)).rgb; }
      float beam=0.;
      #if BEAM > 0
      if(sunSpot.z*shafts>0.){ vec2 stride=(sunSpot.xy-coord)*.86/float(BEAM); vec2 at=coord+stride*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583)))); for(int j=0;j<BEAM;j++){ beam+=texture2D(bright,at).a*(1.-float(j)*.7/float(BEAM)); at+=stride; } beam/=float(BEAM); }
      #endif
      gl_FragColor=vec4(light/12.,beam*sunSpot.z); }`);
  // 觀賞用的鏡頭：把泛光再推遠一圈，亮點拉出橫向光痕。只有觀賞時才跑這一趟
  const lensing = pass(`uniform sampler2D glow; uniform vec2 texel;
    void main(){ vec3 wide=vec3(0.),line=vec3(0.); for(int j=0;j<18;j++){ float a=float(j)*2.39996,r=sqrt((float(j)+.5)/18.); wide+=texture2D(glow,coord+vec2(cos(a),sin(a))*texel*(24.+150.*r)).rgb; }
      float span=.30*texel.x*1080.; for(int j=-12;j<=12;j++){ float k=float(j)/12.; vec3 s=texture2D(glow,coord+vec2(k*abs(k)*.34,0.)).rgb; line+=max(vec3(0.),s-.9)*exp(-abs(k)*2.6); }
      gl_FragColor=vec4(wide/18.*.9+line/25.*vec3(.62,.86,1.25)*1.1,1.); }`);
  const develop = pass(`uniform float stage,lens; uniform sampler2D veil; uniform vec4 beacon,wake29; uniform sampler2D picture,depth,glow; uniform vec2 texel,stretch,frustum; uniform mat4 eyeToWorld,worldToClip; uniform vec3 sun,air,airGlow,lampTint; uniform float contactOn,vol,grain,exposure,haze,hazeH,clouds,shafts,bloom,split,danger,night,lampLevel,time,indoor,wet; uniform vec4 lamps[${LAMPS}];
    float zAt(vec2 uv){ return frustum.x*frustum.y/(frustum.y+textureLod(depth,uv,0.).r*(frustum.x-frustum.y)); }
    vec3 eyeAt(vec2 uv){ return vec3((uv-.5)*stretch,-1.)*zAt(uv); }
    vec3 slope(vec3 p,vec2 d){ vec3 a=eyeAt(coord+d)-p,b=p-eyeAt(coord-d); return abs(a.z)<abs(b.z)?a:b; }
    float dith(){ return fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583)))); }
    float contact(vec3 p){ const float reach=190.; if(-p.z>reach) return 1.; vec3 n=normalize(cross(slope(p,vec2(texel.x,0.)),slope(p,vec2(0.,texel.y)))); float r=clamp(-p.z*.079,.21,1.96)+smoothstep(35.,190.,-p.z)*3.; float o=0.,turn=dith()*6.283; vec2 dir=vec2(cos(turn),sin(turn));
      for(int i=0;i<AO;i++){ float s=(float(i)+1.)/float(AO); vec3 d=eyeAt(coord+dir*(.057+s*s*.943)*r/(-p.z*stretch))-p; float l=max(.00001,length(d)); o+=max(0.,dot(n,d)/l-.106)*(1.-smoothstep(0.,r,l)); dir=mat2(-.73739,.67549,-.67549,-.73739)*dir; }
      return 1.-min(.62,o*14./float(AO)*.17)*(1.-smoothstep(.47*reach,reach,-p.z)); }
    float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y); }
    // 眼睛到物體之間、越低越濃的空氣
    vec3 atmosphere(vec3 light,vec3 path,float altitude){ float D=max(length(path),.01),delta=path.y/hazeH; float density=exp(-max(altitude,0.)/hazeH)*(abs(delta)<.001?1.:(1.-exp(-delta))/delta); float down=smoothstep(.12,.85,-path.y/D); float range=max(0.,D-20.)*smoothstep(20.,90.,D); float fwd=pow(max(0.,dot(path/D,sun)),6.)*(1.-indoor); float o=haze*range*clamp(density,0.,1.35)*mix(1.,.24,down)*(1.+.65*fwd); return mix(light,mix(air,airGlow,fwd),1.-exp(-o)); }
    void main(){ vec4 pic=texture2D(picture,coord); vec3 c=pic.rgb;
      #if EDGE_FILTER > 0
      // 省電模式沒有多重取樣，沿明暗邊界做輕量抗鋸齒；不混合深度與反射遮罩。
      vec3 north=texture2D(picture,coord+vec2(0.,texel.y)).rgb;
      vec3 south=texture2D(picture,coord-vec2(0.,texel.y)).rgb;
      vec3 east=texture2D(picture,coord+vec2(texel.x,0.)).rgb;
      vec3 west=texture2D(picture,coord-vec2(texel.x,0.)).rgb;
      vec3 ycc=vec3(.25,.65,.10);
      vec2 edgeDiff=abs(vec2(dot(north+south-2.*c,ycc),dot(east+west-2.*c,ycc)));
      vec3 along=mix(.5*(north+south),.5*(east+west),smoothstep(-.04,.04,edgeDiff.x-edgeDiff.y));
      float contrast=dot(abs(c-along),ycc)/(.09+dot(c+along,ycc));
      c=mix(c,clamp(along,c*.36,c*1.75+.09),.45*smoothstep(.045,.48,contrast));
      #endif
      vec4 flare=texture2D(glow,coord); vec3 p=eyeAt(coord); vec3 camP=eyeToWorld[3].xyz;
      if(-p.z<1260.){ float ao=contactOn>.5?contact(p):1.; c*=mix(vec3(.90,.94,1.),vec3(1.),ao)*ao; vec3 world=(eyeToWorld*vec4(p,1.)).xyz; vec3 path=world-camP;
        #if SSR > 0
        float mirror=(1.-pic.a)*wet;
        if(mirror>.02){ vec3 vd=normalize(path); float cosT=max(-vd.y,0.); float F=.05+.95*pow(1.-cosT,4.2); vec3 R=normalize(vec3(vd.x,max(-vd.y,.004),vd.z)+(vec3(noise(world.xz*1.7),noise(world.xz*1.7+9.),noise(world.xz*1.7+23.))-.5)*vec3(.030,.02,.030)*(1.-.6*mirror));
          float t=.25+dith()*.03,last=0.; vec2 hit=vec2(-1.); float amt=0.;
          for(int i=0;i<SSR;i++){ vec3 q=world+R*t; vec4 s=worldToClip*vec4(q,1.); if(s.w<=.05) break; vec2 uv=s.xy/s.w*.5+.5; if(uv.x<0.||uv.x>1.||uv.y>1.||uv.y<0.) break; float z=zAt(uv),d=s.w-z; if(d>0.&&d<t*.55+.6){ float a=last,b=t; for(int k=0;k<6;k++){ float m=(a+b)*.5; vec4 e=worldToClip*vec4(world+R*m,1.); vec2 w=e.xy/e.w*.5+.5; if(e.w-zAt(w)>0.) b=m; else a=m; uv=w; } hit=uv; vec4 g=worldToClip*vec4(world+R*b,1.); amt=(1.-smoothstep(.012*b+.12,.03*b+.45,abs(g.w-zAt(g.xy/g.w*.5+.5))))*(1.-smoothstep(170.,280.,b)); break; } last=t; t*=SSR>20?1.34:1.52; t+=.12; }
          if(amt>0.){ vec3 rc=texture2D(picture,hit).rgb; vec3 rp=(eyeToWorld*vec4(eyeAt(hit),1.)).xyz-camP; if(zAt(hit)<1260.) rc=atmosphere(rc,rp,camP.y); vec2 e=smoothstep(vec2(0.),vec2(.07),hit)*smoothstep(vec2(0.),vec2(.07),1.-hit); c=mix(c,rc,clamp(F*mirror*1.15,0.,.94)*e.x*e.y*amt); } }
        #endif
        if(clouds>0.){ vec2 uv=(world.xz-world.y*sun.xz/max(sun.y,.12))/74.+vec2(time*.016,time*.007); float cover=smoothstep(.50,.72,noise(uv)*.68+noise(uv*2.3+7.)*.32); float lit=smoothstep(.018,.23,dot(c,vec3(.2126,.7152,.0722))); c*=1.-cover*clouds*lit*vec3(1.,.93,.82); }
        if(lampLevel>0.){ float L=0.; for(int i=0;i<${LAMPS};i++){ vec3 d=world-lamps[i].xyz; L+=max(0.,-lamps[i].w)/(1.+dot(d,d)*.16)*(1.-smoothstep(5.,13.,length(d))); } c+=(c+.004)*lampTint*L*lampLevel; }
        // 天窗斜光。把視線投到垂直光束的截面，只積分相機到深度緩衝之間的弦長。
        if(beacon.w>=0.){
          vec2 slopeSun=vec2(-.81,.46), uv=world.xz-world.y*slopeSun;
          vec2 origin=camP.xz-camP.y*slopeSun, ray=uv-origin;
          float len=max(.001,length(ray)), reach=length(path);
          ray/=len;
          float haze29=0., pool=0.;
          for(int i=0;i<5;i++){
            float k=float(i)-2.;
            vec2 center=vec2(2.+k*3.2,-7.+k*2.65);
            float radius=i==2?3.3:(i==1||i==4?1.48:.57);
            vec2 delta=center-origin;
            float along=dot(delta,ray);
            vec2 off=delta-ray*along;
            float chord=sqrt(max(0.,radius*radius-dot(off,off)));
            float extent=clamp(along+chord,0.,len)-clamp(along-chord,0.,len);
            float alt=camP.y+path.y*clamp(along/len,0.,1.);
            haze29+=extent*min(4.,reach/len)*smoothstep(0.,14.,alt);
            pool+=1.-smoothstep(.36*radius,1.54*radius,length(uv-center));
          }
          vec2 rel=world.xz-beacon.xy;
          float focus=1.-smoothstep(4.,12.,length(rel));
          float ice=1.-smoothstep(.12,.55,abs(world.y));
          float shadow=exp(-dot(rel,rel)*.117)*ice*beacon.z;
          vec3 shaft=mix(vec3(.38,.79,1.42),vec3(1.5,.75,.29),beacon.w);
          float detail=.68+.32*sin(dot(uv,vec2(.71,-.94))*8.);
          c*=mix(vec3(.5,.6,.74),vec3(1.07),focus)+pool*shaft*(.35+.42*detail);
          c*=1.-shadow*.81;
          // 由落蹄點向外推進的冰霧波前。依實際深度取樣，只折射冰面附近。
          if(wake29.z<1.15 && wake29.w>0. && world.y<2.4){
            vec2 delta=world.xz-wake29.xy;
            float d=length(delta),t=wake29.z;
            float edge=d-wake29.w*(.17+1.23*t);
            float fade=smoothstep(0.,.09,t)*(1.-smoothstep(.4,1.15,t));
            float plume=exp(-edge*edge*.56-max(world.y,0.)*1.85)*fade;
            if(plume>.005){
              vec2 axis=(worldToClip*vec4(delta.x,0.,delta.y,0.)).xy;
              vec2 offset=axis/max(length(axis),.01)*plume*.008;
              c=mix(c,texture2D(picture,clamp(coord+offset,.001,.999)).rgb,.46*plume);
              c+=vec3(.28,.76,1.18)*plume*(.32+1.38*exp(-edge*edge*15.));
            }
          }
          c+=shaft*(min(haze29*.026,.32)*(1.-.80*stage)+ice*pool*.068*detail*(1.-shadow));
          // 觀賞時壓住冰面大片積雪的死白，留給特效去亮
          if(stage>0.){ float white=smoothstep(.42,1.3,min(c.r,min(c.g,c.b)))*ice; c*=1.-.58*white*stage; }
          // 觀賞打光：離王越遠越暗，本來就亮的（彩窗、火光、特效）不壓
          if(stage>0.){
            float far=smoothstep(4.5,17.,length(rel)+.35*max(0.,world.y-5.));
            float keep=smoothstep(.34,1.25,max(c.r,max(c.g,c.b)));
            c*=mix(vec3(1.),vec3(.13,.17,.29),far*stage*(1.-keep));
          }
        }
        c=atmosphere(c,path,camP.y); }
      // 燈光體積：每盞燈在視線上的光霧 ∫1/(h²+t²)dt，再用高度噪聲讓霧有濃淡
      if(vol>0.){ vec3 rd=(eyeToWorld*vec4(p,0.)).xyz; float D=min(length(rd),160.); rd=normalize(rd); float V=0.; for(int i=0;i<${LAMPS};i++){ float w=abs(lamps[i].w); if(w<.001) continue; vec3 o=lamps[i].xyz-camP; float b=dot(o,rd),h=sqrt(max(.02,dot(o,o)-b*b)); if(h>9.) continue; float a=(atan((D-b)/(h+.18))+atan(b/(h+.18)))/(h+.18); V+=w*max(0.,a-.16)*(1.-smoothstep(3.,9.,h))/(1.+.0016*dot(o,o)); } c+=lampTint*V*vol*(.7+.6*noise(coord*vec2(5.,3.)+time*.05)); }
      c+=airGlow*flare.a*shafts; c*=exposure;
      if(stage+lens>0.){ vec3 far=texture2D(veil,coord).rgb; c+=far*.30*max(stage,lens); }
      #ifdef CINE_HDR
      c=max(vec3(0.),c+flare.rgb*bloom)*.80;
      #else
      c=c*.90+flare.rgb*bloom*1.5;
      #endif
      c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
      float luma=dot(c,vec3(.2126,.7152,.0722)); vec3 tint=mix(vec3(-.013,.002,.019),vec3(.024,.006,-.021),smoothstep(.08,.68,luma)); float mid=4.*luma*(1.-luma); c=clamp(c+split*mid*(.5*tint+.075*(c-vec3(luma))),0.,1.);
      c=pow(c,vec3(.45455)); c=mix(c,c*c*(3.-2.*c),.20); c+=mix(vec3(.010,.014,.024),vec3(.030,.004,.008),danger)*(1.-c);
      if(night>0.){ float seen=dot(c,vec3(.2126,.7152,.0722)); float warm=max(smoothstep(.24,.62,max(c.r,max(c.g,c.b))),smoothstep(.03,.13,c.r-c.b)); c=mix(c,seen*vec3(.72,1.,1.36),.52*night*(1.-warm)); }
      vec2 r=coord-.5; c*=1.03-mix(.34,.60,danger)*dot(r,r);
      // 底片感：暗部壓深、彩度略升、四角收暗
      if(stage>0.){ vec3 s=c*c*(3.-2.*c); c=mix(c,s,.38*stage); float y=dot(c,vec3(.2126,.7152,.0722)); c=clamp(mix(vec3(y),c,1.+.16*stage),0.,1.); c*=mix(1.,1.-smoothstep(.16,.62,dot(r,r)*1.25)*.62,stage); }
      // 戶外的底片感：暗部沉一點、彩度提一點、四角微暗
      if(lens>0.&&stage<=0.){ vec3 s=c*c*(3.-2.*c); c=mix(c,s,.30*lens); float y=dot(c,vec3(.2126,.7152,.0722)); c=clamp(mix(vec3(y),c,1.+.20*lens),0.,1.); /* 黃昏的暗部往上抬一點，地面才看得清 */ c=mix(c,pow(max(c,vec3(0.)),vec3(.85,.87,.89)),smoothstep(.72,.85,lens)); c*=1.-.30*lens*smoothstep(.18,.70,dot(r,r)*1.25); } c+=(dith()-.5)/255.; c+=(fract(sin(dot(gl_FragCoord.xy+fract(time*7.3)*vec2(61.7,31.1),vec2(12.9898,78.233)))*43758.5453)-.5)*grain*(1.-.6*dot(c,vec3(.33))); gl_FragColor=vec4(c,1.); }`);
  const size = new THREE.Vector2(), ahead = V3(); let vp = null;
  return {
    u, tier, surface, hdr, lamps: u.lamps.value,
    // 一次給一組參數：air、glow 是 THREE.Color（線性），其餘是數字
    set(o) { for (const k in o) { const t = u[k === 'glow' ? 'airGlow' : k]; if (!t) continue; if (t.value && t.value.copy) t.value.copy(o[k]); else t.value = o[k]; } return this; },
    render(scene) {
      renderer.getDrawingBufferSize(size); const w = size.x, h = size.y; if (surface.width !== w || surface.height !== h) { surface.setSize(w, h); bright.setSize(Math.ceil(w / 4), Math.ceil(h / 4)); glow.setSize(bright.width, bright.height); veil.setSize(Math.ceil(w / 10), Math.ceil(h / 10)); u.texel.value.set(1 / w, 1 / h); }
      camera.updateMatrixWorld(); u.frustum.value.set(camera.near, camera.far); const e = camera.projectionMatrix.elements; u.stretch.value.set(2 / e[0], 2 / e[5]); u.worldToClip.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const facing = camera.getWorldDirection(ahead).dot(u.sun.value); ahead.copy(u.sun.value).multiplyScalar(400).add(camera.position).project(camera); const edge = Math.max(Math.abs(ahead.x), Math.abs(ahead.y)); u.sunSpot.value.set(ahead.x * .5 + .5, ahead.y * .5 + .5, facing > 0 ? 1 - THREE.MathUtils.smoothstep(edge, 1, 1.7) : 0);
      const tone = renderer.toneMapping, info = renderer.info.autoReset; try { renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(surface); renderer.info.autoReset = false; renderer.info.reset(); renderer.render(scene, camera); if (!sure) { sure = true; const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (st && st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('cine framebuffer ' + st); } renderer.setRenderTarget(bright); renderer.render(extract, eye); renderer.setRenderTarget(glow); renderer.render(blur, eye); if (u.stage.value + u.lens.value > 0) { renderer.setRenderTarget(veil); renderer.render(lensing, eye); } renderer.setRenderTarget(null); renderer.render(develop, eye); } finally { renderer.setRenderTarget(null); renderer.toneMapping = tone; renderer.info.autoReset = info; }
    },
    dispose() { for (const t of [surface, bright, glow, veil]) t.dispose(); mats.forEach(m => m.dispose()); quad.dispose(); } };
}
