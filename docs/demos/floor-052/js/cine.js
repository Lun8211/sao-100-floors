// 電影光影：HDR 線性緩衝 → 接觸陰影、空氣透視、燈火光池、雲影、冰面反射、泛光、光束 → 調色
// 改自 SAO 100 Floors 第 1 層 town-light.js（MIT，SAO 100 Floors Contributors；其架構源自第 41 層）
// 本層新增：冰面螢幕反射、畫質分級、由樓層直接給參數、室內模式
// 路燈周圍的光霧和底片顆粒參考第 68 層（MIT）
// 解析度做法學自第 61 層 res.js（MIT）：畫布和緩衝大小固定，忙的時候只畫左下角一塊再放大，換解析度不用重建緩衝，不會頓
// 接觸陰影改成半尺寸另外算，再照深度補回原尺寸（同一份第 61 層的安排：先降解析度，再關遮蔽，最後關倒影）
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
  const near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }, shade = new THREE.WebGLRenderTarget(2, 2, near), ldr = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false });
  const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = (r = 0, g = 0, b = 0) => new THREE.Color(r, g, b);
  const u = {
    stage: { value: 0 }, lens: { value: 0 }, king: { value: V3() }, veil: { value: veil.texture },
    picture: { value: surface.texture }, depth: { value: surface.depthTexture }, bright: { value: bright.texture }, glow: { value: glow.texture }, texel: { value: new THREE.Vector2() }, rs: { value: new THREE.Vector2(1, 1) }, rq: { value: new THREE.Vector2(1, 1) }, ra: { value: new THREE.Vector4(1, 1, 1, 1) }, aoT: { value: shade.texture }, pane: { value: ldr.texture }, aoOn: { value: 1 }, ssrOn: { value: 1 }, sharp: { value: .25 }, stretch: { value: new THREE.Vector2() }, frustum: { value: new THREE.Vector2() }, eyeToWorld: { value: camera.matrixWorld }, worldToClip: { value: new THREE.Matrix4() },
    sun: { value: V3(0, 1, 0) }, sunSpot: { value: V3() }, air: { value: C(.4, .5, .6) }, airGlow: { value: C(1, .9, .7) }, exposure: { value: 1 }, haze: { value: .0016 }, hazeH: { value: 62 }, clouds: { value: 0 }, shafts: { value: 0 }, bloom: { value: .1 }, split: { value: 1 }, danger: { value: 0 }, night: { value: 0 }, lampLevel: { value: 0 }, indoor: { value: 0 }, wet: { value: 1 }, time, noiseT: { value: noise },
    lamps: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) }, lampTint: { value: C(1, .56, .22) }, vol: { value: 0 }, grain: { value: .012 } };
  const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.PlaneGeometry(2, 2), mats = [];
  // coord 是畫面上的 0 到 1；AT 換成緩衝裡真正有畫的那一塊（主畫面、四分之一），並往內縮半格，不會沾到舊的內容
  const HEAD = `varying vec2 coord; uniform vec2 rs,rq,texel;
    vec2 AT(vec2 uv){ return clamp(uv,texel*.5,1.-texel*.5)*rs; }
    vec2 AQ(vec2 uv){ return clamp(uv,texel*2.,1.-texel*2.)*rq; }
`;
  const pass = frag => { const m = new THREE.ShaderMaterial({ uniforms: u, defines: { ...(hdr ? { CINE_HDR: 1 } : {}), EDGE_FILTER: Q.aa ? 0 : 1, AO: Q.ao, BEAM: Q.beam, SSR: Q.ssr }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: HEAD + frag }); mats.push(m); const q = new THREE.Mesh(quad, m); q.frustumCulled = false; const s = new THREE.Scene(); s.add(q); return s; };
  const extract = pass(`uniform sampler2D picture,depth; uniform vec2 frustum; uniform vec3 sunSpot;
    void main(){ vec3 light=vec3(0.); for(int i=0;i<4;i++){ vec3 c=texture2D(picture,AT(coord+texel*(vec2(i%2,i/2)*2.-1.))).rgb; float l=dot(c,vec3(.32,.52,.16));
      #ifdef CINE_HDR
      light+=min(c,vec3(6.))*smoothstep(1.15,2.1,l);
      #else
      light+=c*smoothstep(.74,.99,l);
      #endif
      } float z=frustum.x*frustum.y/(frustum.y+texture2D(depth,AT(coord)).r*(frustum.x-frustum.y)); vec2 away=(coord-sunSpot.xy)*vec2(texel.y/texel.x,1.); gl_FragColor=vec4(light*.25,smoothstep(700.,860.,z)*exp(-dot(away,away)*5.)); }`);
  const blur = pass(`uniform sampler2D bright; uniform vec3 sunSpot; uniform float shafts;
    void main(){ vec3 light=texture2D(bright,AQ(coord)).rgb*2.; for(int j=0;j<10;j++){ float a=float(j)*2.39996; light+=texture2D(bright,AQ(coord+vec2(cos(a),sin(a))*texel*(4.+float(j)*1.65))).rgb; }
      float beam=0.;
      #if BEAM > 0
      if(sunSpot.z*shafts>0.){ vec2 stride=(sunSpot.xy-coord)*.86/float(BEAM); vec2 at=coord+stride*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583)))); for(int j=0;j<BEAM;j++){ beam+=texture2D(bright,AQ(at)).a*(1.-float(j)*.7/float(BEAM)); at+=stride; } beam/=float(BEAM); }
      #endif
      gl_FragColor=vec4(light/12.,beam*sunSpot.z); }`);
  const EYE = `float zAt(vec2 uv){ return frustum.x*frustum.y/(frustum.y+textureLod(depth,AT(uv),0.).r*(frustum.x-frustum.y)); }
    vec3 eyeAt(vec2 uv){ return vec3((uv-.5)*stretch,-1.)*zAt(uv); }
    float dith(){ return fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583)))); }
`;
  // 接觸陰影：半尺寸，紅色存明暗，綠藍存深度
  const occlude = pass(`uniform sampler2D depth; uniform vec2 stretch,frustum;
    ${EYE}
    vec2 here; // 半尺寸的格子正好壓在四格深度的交界，移半格對準其中一格，平面上才不會出現條紋
    vec3 slope(vec3 p,vec2 d){ vec3 a=eyeAt(here+d)-p,b=p-eyeAt(here-d); return abs(a.z)<abs(b.z)?a:b; }
    float contact(vec3 p){ const float reach=190.; if(-p.z>reach) return 1.; vec3 n=normalize(cross(slope(p,vec2(texel.x,0.)),slope(p,vec2(0.,texel.y)))); float r=clamp(-p.z*.079,.21,1.96)+smoothstep(35.,190.,-p.z)*3.; float o=0.,turn=dith()*6.283; vec2 dir=vec2(cos(turn),sin(turn));
      for(int i=0;i<AO;i++){ float s=(float(i)+1.)/float(AO); vec3 d=eyeAt(here+dir*(.057+s*s*.943)*r/(-p.z*stretch))-p; float l=max(.00001,length(d)); o+=max(0.,dot(n,d)/l-.106)*(1.-smoothstep(0.,r,l)); dir=mat2(-.73739,.67549,-.67549,-.73739)*dir; }
      return 1.-min(.62,o*14./float(AO)*.17)*(1.-smoothstep(.47*reach,reach,-p.z)); }
    void main(){ here=coord-texel*.5; vec3 p=eyeAt(here); float z=clamp(-p.z/200.,0.,1.)*65535.,hi=floor(z/256.); gl_FragColor=vec4(contact(p),hi/255.,floor(z-hi*256.)/255.,1.); }`);
  // 解析度降下來的時候放大到畫布：四格平滑再補一點銳利，亮暗不超過周圍，不會出現白邊
  const enlarge = pass(`uniform sampler2D pane; uniform float sharp;
    vec3 T(vec2 o){ return texture2D(pane,AT(coord+o*texel)).rgb; }
    void main(){ vec3 c=T(vec2(0.)),n=T(vec2(0.,1.)),s=T(vec2(0.,-1.)),e=T(vec2(1.,0.)),w=T(vec2(-1.,0.)); vec3 lo=min(c,min(min(n,s),min(e,w))),hi=max(c,max(max(n,s),max(e,w))); gl_FragColor=vec4(clamp(c+(c*4.-n-s-e-w)*sharp,lo,hi),1.); }`);
  // 觀賞模式的鏡頭：大範圍光暈與橫向光條。只在 stage 大於 0 時多畫這一次
  const lensing = pass(`uniform sampler2D glow;
    void main(){ vec3 wide=vec3(0.),line=vec3(0.); for(int j=0;j<18;j++){ float a=float(j)*2.39996,r=sqrt((float(j)+.5)/18.); wide+=texture2D(glow,AQ(coord+vec2(cos(a),sin(a))*texel*(24.+150.*r))).rgb; }
      for(int j=-12;j<=12;j++){ float k=float(j)/12.; vec3 s=texture2D(glow,AQ(coord+vec2(k*abs(k)*.34,0.))).rgb; line+=max(vec3(0.),s-.9)*exp(-abs(k)*2.6); }
      gl_FragColor=vec4(wide/18.*.9+line/25.*vec3(1.2,.90,.62)*1.1,1.); }`);
  const develop = pass(`uniform float stage,lens; uniform vec3 king; uniform sampler2D veil; uniform sampler2D picture,depth,glow,aoT; uniform vec4 ra; uniform float aoOn,ssrOn; uniform vec2 stretch,frustum; uniform mat4 eyeToWorld,worldToClip; uniform vec3 sun,air,airGlow,lampTint; uniform float vol,grain,exposure,haze,hazeH,clouds,shafts,bloom,split,danger,night,lampLevel,time,indoor,wet; uniform vec4 lamps[${LAMPS}];
    ${EYE}
    // 半尺寸的遮蔽照深度補回來：深度差太多的那幾格不採用，邊緣才不會暈開
    float shadeAt(float z){ vec2 q=coord*ra.xy-.5,f=fract(q); vec2 b=floor(q)+.5; float s=0.,w=0.; for(int i=0;i<4;i++){ vec2 o=vec2(i%2,i/2); vec3 t=texture2D(aoT,min(b+o,ra.xy-.5)*ra.zw).rgb; float d=(t.g*65280.+t.b*255.)/65535.*200.; vec2 g=mix(1.-f,f,o); float k=(g.x*g.y+.02)/(.004+abs(d-z)/z); s+=t.r*k; w+=k; } return s/w; }
    float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y); }
    // 眼睛到物體之間、越低越濃的空氣
    vec3 atmosphere(vec3 light,vec3 path,float altitude){ float D=max(length(path),.01),delta=path.y/hazeH; float density=exp(-max(altitude,0.)/hazeH)*(abs(delta)<.001?1.:(1.-exp(-delta))/delta); float down=smoothstep(.12,.85,-path.y/D); float range=max(0.,D-20.)*smoothstep(20.,90.,D); float fwd=pow(max(0.,dot(path/D,sun)),6.)*(1.-indoor); float o=haze*range*clamp(density,0.,1.35)*mix(1.,.24,down)*(1.+.65*fwd); return mix(light,mix(air,airGlow,fwd),1.-exp(-o)); }
    void main(){ vec4 pic=texture2D(picture,AT(coord)); vec3 c=pic.rgb;
      #if EDGE_FILTER > 0
      // 省電模式沒有多重取樣，沿明暗邊界做輕量抗鋸齒；不混合深度與反射遮罩。（取自 Codex 版第 29 層）
      vec3 north=texture2D(picture,AT(coord+vec2(0.,texel.y))).rgb;
      vec3 south=texture2D(picture,AT(coord-vec2(0.,texel.y))).rgb;
      vec3 east=texture2D(picture,AT(coord+vec2(texel.x,0.))).rgb;
      vec3 west=texture2D(picture,AT(coord-vec2(texel.x,0.))).rgb;
      vec3 ycc=vec3(.25,.65,.10);
      vec2 edgeDiff=abs(vec2(dot(north+south-2.*c,ycc),dot(east+west-2.*c,ycc)));
      vec3 along=mix(.5*(north+south),.5*(east+west),smoothstep(-.04,.04,edgeDiff.x-edgeDiff.y));
      float contrast=dot(abs(c-along),ycc)/(.09+dot(c+along,ycc));
      c=mix(c,clamp(along,c*.36,c*1.75+.09),.45*smoothstep(.045,.48,contrast));
      #endif
      vec4 flare=texture2D(glow,AQ(coord)); vec3 p=eyeAt(coord); vec3 camP=eyeToWorld[3].xyz;
      if(-p.z<860.){ float ao=aoOn>.5?shadeAt(-p.z):1.; c*=mix(vec3(.90,.94,1.),vec3(1.),ao)*ao; vec3 world=(eyeToWorld*vec4(p,1.)).xyz; vec3 path=world-camP;
        #if SSR > 0
        float mirror=(1.-pic.a)*wet;
        if(mirror>.02&&ssrOn>.5){ vec3 vd=normalize(path); float cosT=max(-vd.y,0.); float F=.05+.95*pow(1.-cosT,4.2); vec3 R=normalize(vec3(vd.x,max(-vd.y,.004),vd.z)+(vec3(noise(world.xz*1.7),noise(world.xz*1.7+9.),noise(world.xz*1.7+23.))-.5)*vec3(.030,.02,.030)*(1.-.6*mirror));
          float t=.25+dith()*.35,last=0.; vec2 hit=vec2(-1.); float amt=0.;
          for(int i=0;i<SSR;i++){ vec3 q=world+R*t; vec4 s=worldToClip*vec4(q,1.); if(s.w<=.05) break; vec2 uv=s.xy/s.w*.5+.5; if(uv.x<0.||uv.x>1.||uv.y>1.||uv.y<0.) break; float z=zAt(uv),d=s.w-z; if(d>0.&&d<t*.55+.6){ float a=last,b=t; for(int k=0;k<4;k++){ float m=(a+b)*.5; vec4 e=worldToClip*vec4(world+R*m,1.); vec2 w=e.xy/e.w*.5+.5; if(e.w-zAt(w)>0.) b=m; else a=m; uv=w; } hit=uv; amt=1.; break; } last=t; t*=SSR>20?1.34:1.52; t+=.12; }
          if(amt>0.){ vec3 rc=texture2D(picture,AT(hit)).rgb; vec3 rp=(eyeToWorld*vec4(eyeAt(hit),1.)).xyz-camP; if(zAt(hit)<860.) rc=atmosphere(rc,rp,camP.y); vec2 e=smoothstep(vec2(0.),vec2(.07),hit)*smoothstep(vec2(0.),vec2(.07),1.-hit); c=mix(c,rc,clamp(F*mirror*1.15,0.,.94)*e.x*e.y); } }
        #endif
        if(clouds>0.){ vec2 uv=(world.xz-world.y*sun.xz/max(sun.y,.12))/74.+vec2(time*.016,time*.007); float cover=smoothstep(.50,.72,noise(uv)*.68+noise(uv*2.3+7.)*.32); float lit=smoothstep(.018,.23,dot(c,vec3(.2126,.7152,.0722))); c*=1.-cover*clouds*lit*vec3(1.,.93,.82); }
        if(lampLevel>0.){ float L=0.; for(int i=0;i<${LAMPS};i++){ vec3 d=world-lamps[i].xyz; L+=lamps[i].w/(1.+dot(d,d)*.16)*(1.-smoothstep(5.,13.,length(d))); } c+=(c+.004)*lampTint*L*lampLevel; }
        // 觀賞打光：離王越遠越暗，本來就亮的（彩窗、火光、特效）不壓
        if(stage>0.){ vec3 rel=world-king; float far=smoothstep(4.5,17.,length(rel)+.35*max(0.,world.y-5.)),keep=smoothstep(.34,1.25,max(c.r,max(c.g,c.b))); c*=mix(vec3(1.),vec3(.24,.17,.19),far*stage*(1.-keep)); }
        c=atmosphere(c,path,camP.y); }
      // 燈光體積：每盞燈在視線上的光霧 ∫1/(h²+t²)dt，再用雜訊讓霧有濃淡（氣氛學第 68 層的燈光體積，公式解取自本專案第 29 層）
      if(vol>0.){ vec3 rd=(eyeToWorld*vec4(p,0.)).xyz; float D=min(length(rd),160.); rd=normalize(rd); float V=0.; for(int i=0;i<${LAMPS};i++){ float w=lamps[i].w; if(w<.001) continue; vec3 o=lamps[i].xyz-camP; float b=dot(o,rd),h=sqrt(max(.02,dot(o,o)-b*b)); if(h>9.) continue; float a=(atan((D-b)/(h+.18))+atan(b/(h+.18)))/(h+.18); V+=w*max(0.,a-.16)*(1.-smoothstep(3.,9.,h))/(1.+.0016*dot(o,o)); } c+=lampTint*V*vol*(.7+.6*noise(coord*vec2(5.,3.)+time*.05)); }
      c+=airGlow*flare.a*shafts; c*=exposure;
      if(stage+lens>0.) c+=texture2D(veil,coord).rgb*.30*max(stage,lens);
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
      if(lens>0.&&stage<=0.){ vec3 s=c*c*(3.-2.*c); c=mix(c,s,.30*lens); float y=dot(c,vec3(.2126,.7152,.0722)); c=clamp(mix(vec3(y),c,1.+.20*lens),0.,1.); /* 黃昏的暗部往上抬一點，地面才看得清 */ c=mix(c,pow(max(c,vec3(0.)),vec3(.85,.87,.89)),smoothstep(.72,.85,lens)); c*=1.-.30*lens*smoothstep(.18,.70,dot(r,r)*1.25); }
      c+=(dith()-.5)/255.; c+=(fract(sin(dot(gl_FragCoord.xy+fract(time*7.3)*vec2(61.7,31.1),vec2(12.9898,78.233)))*43758.5453)-.5)*grain*(1.-.6*dot(c,vec3(.33))); gl_FragColor=vec4(c,1.); }`);
  const size = new THREE.Vector2(), ahead = V3(); let at = 0, scale = 1; const put = (s, t) => { renderer.setRenderTarget(t); renderer.render(s, eye); };
  return {
    u, tier, surface, hdr, lamps: u.lamps.value,
    // 忙的時候只畫緩衝的一部分（1 是全部），不重建任何緩衝
    get scale() { return scale; }, set scale(v) { scale = v; },
    // 一次給一組參數：air、glow 是 THREE.Color（線性），其餘是數字
    set(o) { for (const k in o) { const t = u[k === 'glow' ? 'airGlow' : k]; if (!t) continue; if (t.value && t.value.copy) t.value.copy(o[k]); else t.value = o[k]; } return this; },
    render(scene) {
      renderer.getDrawingBufferSize(size); const W = size.x, H = size.y; if (surface.width !== W || surface.height !== H) { surface.setSize(W, H); ldr.setSize(W, H); bright.setSize(Math.ceil(W / 4), Math.ceil(H / 4)); glow.setSize(bright.width, bright.height); veil.setSize(Math.ceil(W / 10), Math.ceil(H / 10)); shade.setSize(Math.ceil(W / 2), Math.ceil(H / 2)); at = 0; }
      if (at !== scale) { at = scale; const w = Math.max(2, Math.round(W * scale)), h = Math.max(2, Math.round(H * scale)), fit = (t, x, y) => { t.viewport.set(0, 0, x, y); t.scissor.set(0, 0, x, y); t.scissorTest = x < t.width || y < t.height; }, qw = Math.ceil(w / 4), qh = Math.ceil(h / 4), aw = Math.ceil(w / 2), ah = Math.ceil(h / 2); fit(surface, w, h); fit(ldr, w, h); fit(bright, qw, qh); fit(glow, qw, qh); fit(shade, aw, ah); u.texel.value.set(1 / w, 1 / h); u.rs.value.set(w / W, h / H); u.rq.value.set(qw / bright.width, qh / bright.height); u.ra.value.set(aw, ah, 1 / shade.width, 1 / shade.height); }
      camera.updateMatrixWorld(); u.frustum.value.set(camera.near, camera.far); const e = camera.projectionMatrix.elements; u.stretch.value.set(2 / e[0], 2 / e[5]); u.worldToClip.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const facing = camera.getWorldDirection(ahead).dot(u.sun.value); ahead.copy(u.sun.value).multiplyScalar(400).add(camera.position).project(camera); const edge = Math.max(Math.abs(ahead.x), Math.abs(ahead.y)); u.sunSpot.value.set(ahead.x * .5 + .5, ahead.y * .5 + .5, facing > 0 ? 1 - THREE.MathUtils.smoothstep(edge, 1, 1.7) : 0);
      const tone = renderer.toneMapping, info = renderer.info.autoReset; try { renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(surface); renderer.info.autoReset = false; renderer.info.reset(); renderer.render(scene, camera); if (!sure) { sure = true; const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (st && st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('cine framebuffer ' + st); } if (u.aoOn.value > .5) put(occlude, shade); put(extract, bright); put(blur, glow); if (u.stage.value + u.lens.value > 0) put(lensing, veil); if (at < 1) { put(develop, ldr); put(enlarge, null); } else put(develop, null); } finally { renderer.setRenderTarget(null); renderer.toneMapping = tone; renderer.info.autoReset = info; }
    },
    dispose() { for (const t of [surface, bright, glow, veil, shade, ldr]) t.dispose(); mats.forEach(m => m.dispose()); quad.dispose(); } };
}
