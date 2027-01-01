import { cityPasses } from './city-passes.js';
import { probes, probeShader } from './radiance.js';
import { optics, glaze } from './optics.js';
import { T } from './kit.js';
import { dusk, moonlit } from './sky.js';
import { shaderWarmup } from './warm.js';
import { aerial } from './aerial.js';
import { LAYER } from './critters.js';
import { swift, temporal } from './temporal.js';
// 深度兩側成對取樣，降低平坦路面誤判的遮蔽。僅在指定近景啟用。
// 讀取畫面與深度。最後合成、半解析度遮蔽和輝光共用。
const reading = `
 // 驅動在極薄的掠射面上可能寫入無效的半浮點取樣。
 bool invalidSample(vec3 c){
  return any(isnan(c)) || any(isinf(c)) || max(c.r,max(c.g,c.b))>48. || min(c.r,min(c.g,c.b))<-.1;
 }
 vec3 readLight(vec2 uv){
   vec3 color=texture2D(beauty,uv).rgb;
   if(invalidSample(color)){
     vec3 a=texture2D(beauty,uv+vec2(0.,pixel.y*2.)).rgb;
     vec3 b=texture2D(beauty,uv-vec2(0.,pixel.y*2.)).rgb;
     return .5*(a+b);
   }
   return color;
 }
 // 軟體光柵器的掠射誤差會向光暈及間接光擴散，在取樣源排除孤立亮點。
 vec3 radiance(vec2 uv){
   vec3 c=readLight(uv);
   float dy=(uv.y-horizonY)/pixel.y;
   if(streetPass>.5 && abs(dy)<7.){
     vec2 v=vec2(uv.x,horizonY);
     vec2 delta=vec2(0.,pixel.y*8.);
     vec3 a=readLight(v-delta),b=readLight(v+delta);
     vec3 pred=mix(a,b,clamp(.5+dy/16.,0.,1.));
     vec3 low=min(a,b),high=max(a,b);
     if(length(c-clamp(c,low,high))>.068) c=pred;
   }
   return c;
 }
 float surfaceZ(vec2 uv){
   float z=texture2D(surface,uv).r;
   if(!(z>=0. && z<=1.))z=texture2D(surface,uv+vec2(0.,pixel.y*2.)).r;
   return z;
 }
 float eyeDepth(float z){return clip.x/(1.-z*(1.-clip.x/clip.y));}
 float depth(vec2 uv){
   return eyeDepth(surfaceZ(uv));
 }`;
const full = `varying vec2 p;
 void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}`;
// 逐級縮小再逐級放大的輝光。燈火與高光向四周柔和化開，成本只有整張畫面的幾十分之一。
function afterglow(renderer, shared) {
  const LEVELS = 5,
    chain = Array.from({ length: LEVELS }, () => new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false })),
    stage = new T.Scene(),
    lens = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const pass = (name, body, extra = {}) =>
    new T.ShaderMaterial({
      name,
      depthTest: false,
      depthWrite: false,
      uniforms: { source: { value: null }, texel: { value: new T.Vector2() }, nightfall: shared.nightfall },
      vertexShader: full,
      fragmentShader: `uniform sampler2D source;uniform vec2 texel;uniform float nightfall;varying vec2 p;
 vec3 safe(vec2 uv){vec3 c=texture2D(source,uv).rgb;return any(isnan(c))||any(isinf(c))?vec3(0.):clamp(c,0.,9.);}
 void main(){${body}}`,
      ...extra,
    });
  const four = 'vec3 c=vec3(0.);for(int i=0;i<4;i++)c+=safe(p+(vec2(float(i&1),float(i>>1))*2.-1.)*texel);c*=.25;';
  const bright = pass('halo-bright', `${four}float m=max(c.r,max(c.g,c.b)),k=mix(.86,.62,nightfall);gl_FragColor=vec4(c*smoothstep(k,k+.75,m),1.);`),
    down = pass('halo-down', `${four}gl_FragColor=vec4(c,1.);`),
    up = pass(
      'halo-up',
      `vec2 x=vec2(texel.x,0.),y=vec2(0.,texel.y);
 vec3 c=safe(p)*4.+2.*(safe(p+x)+safe(p-x)+safe(p+y)+safe(p-y))+safe(p+x+y)+safe(p+x-y)+safe(p-x+y)+safe(p-x-y);
 gl_FragColor=vec4(c/16.,1.);`,
      { blending: T.AdditiveBlending, transparent: true },
    );
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), bright);
  stage.add(quad);
  const run = (material, source, to, w, h) => {
    quad.material = material;
    material.uniforms.source.value = source;
    material.uniforms.texel.value.set(1 / w, 1 / h);
    renderer.setRenderTarget(to);
    renderer.render(stage, lens);
  };
  return {
    texture: chain[0].texture,
    // 三道工序共用一片平面，先各送一次編譯。
    ready() {
      return Promise.all(
        [bright, down, up].map((m) => {
          quad.material = m;
          return renderer.compileAsync(stage, lens);
        }),
      );
    },
    resize(size) {
      chain.forEach((t, i) => t.setSize(Math.max(2, size.x >> (i + 2)), Math.max(2, size.y >> (i + 2))));
    },
    draw(beauty, size) {
      const clear = renderer.autoClear;
      renderer.autoClear = false;
      run(bright, beauty, chain[0], size.x, size.y);
      for (let i = 1; i < LEVELS; i++) run(down, chain[i - 1].texture, chain[i], chain[i - 1].width, chain[i - 1].height);
      for (let i = LEVELS - 1; i > 0; i--) run(up, chain[i].texture, chain[i - 1], chain[i].width, chain[i].height);
      renderer.autoClear = clear;
    },
  };
}
export function studio(renderer, world, footY, crowd) {
  const { project } = crowd, passes = cityPasses(renderer, world, crowd, LAYER);
  const gi = probes(world, footY);
  const mirror = optics(renderer, world, project, passes.draw);
  let target;
  const blendIn = temporal(renderer);
  // 螢幕的像素數，以及主畫面實際繪製的像素數。
  const frameSize = new T.Vector2();
  let share = 1;
  const size = new T.Vector2(),
    screen = new T.Scene(),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = {
    ...mirror.uniforms,
    ...gi.uniforms,
    viewSlope: { value: new T.Vector2() },
    beauty: { value: null },
    streetPass: { value: 0 },
    focusBloom: { value: 0 },
    horizonY: { value: 0 },
    surface: { value: null },
    pixel: { value: new T.Vector2() },
    clip: { value: new T.Vector2() },
    coarse: { value: new T.Vector2(1, 1) },
    ambient: { value: null },
    halo: { value: null },
    skyline: { value: 1 },
    haze: { value: 0 },
    // 停下時多做一次細部銳化。走動時省下來，最後一道會補。
    fine: { value: 1 },
    nightfall: dusk,
    // 光束與石面倒影。air 為零時整段略過。
    aether: { value: null },
    air: { value: 0 },
    sunward: { value: new T.Vector3() },
    sunTint: { value: new T.Color() },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 p;
 void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `
 ${glaze}
 uniform sampler2D beauty,surface;uniform float streetPass,horizonY,focusBloom;
 uniform vec2 pixel,clip,viewSlope,coarse;uniform sampler2D ambient,halo,aether;uniform float nightfall,air,haze,fine;uniform vec3 sunward,sunTint;
 ${probeShader}
 varying vec2 p;
 ${reading}
 vec3 srgb(vec3 c){return max(1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,vec3(0.));}

 // 半解析度算好的回光與遮蔽。四個鄰點各轉一個角度，按深度相近程度合併，邊緣不滲色。
 // 光束和石面倒影用同一套權重一起取，不必再走一輪。
 vec4 gathered(vec2 uv,float d,out vec4 drift){
   vec2 cell=1./coarse,at=uv*coarse-.5,base=floor(at),f=at-base;
   vec4 sum=vec4(0.);float total=0.;drift=vec4(0.);
   for(int i=0;i<4;i++){
     vec2 o=vec2(float(i&1),float(i>>1)),q=(base+o+.5)*cell;
     float w=(.12+mix(1.-f.x,f.x,o.x)*mix(1.-f.y,f.y,o.y))/(.015+abs(depth(q)-d)/d);
     sum+=w*texture2D(ambient,q);total+=w;
     if(air>0.)drift+=w*texture2D(aether,q);
   }
   drift/=total;
   return sum/total;
 }
 // 六點銳化只在地平線附近或讀到異常值時才走逐點修補。其餘位置一起取樣，避免串行等待。
 vec3 surround(vec2 uv){
   if(streetPass<.5 || abs(uv.y-horizonY)>9.*pixel.y){
     vec2 x=vec2(1.22*pixel.x,0.);
     vec2 a=vec2(x.x*.5,1.056551*pixel.y),b=vec2(-a.x,a.y);
     vec3 c0=texture2D(beauty,uv+x).rgb,c1=texture2D(beauty,uv+a).rgb,c2=texture2D(beauty,uv+b).rgb;
     vec3 c3=texture2D(beauty,uv-x).rgb,c4=texture2D(beauty,uv-a).rgb,c5=texture2D(beauty,uv-b).rgb;
     vec3 lo=min(min(min(c0,c1),min(c2,c3)),min(c4,c5)),hi=max(max(max(c0,c1),max(c2,c3)),max(c4,c5));
     vec3 sum=c0+c1+c2+c3+c4+c5;
     if(all(greaterThanEqual(lo,vec3(-.1)))&&all(lessThanEqual(hi,vec3(48.)))&&!any(isnan(sum)))return sum/6.;
   }
   vec3 sum=vec3(0.);
   for(int i=0;i<6;i++){
     float angle=float(i)*1.0472;
     sum+=radiance(uv+vec2(cos(angle),sin(angle))*pixel*1.22)/6.;
   }
   return sum;
 }
 void main(){
  float z=surfaceZ(p),d=eyeDepth(z);
  vec4 seat=worldInverse*vec4(p*2.-1.,z*2.-1.,1.);
  vec3 world=seat.xyz/seat.w;
  vec3 col=radiance(p);
  float jitter=fract(sin(dot(floor(p/pixel),vec2(17.31,1.733)))*153.127);
  vec4 drift,around=gathered(p,d,drift);
  float ao=around.a;
  // 沒入霧裡的表面只剩霧色，遮蔽和回光照同一條霧曲線淡出。
  float clear=exp(-haze*haze*d*d);
  col=mix(col,diffuseField(col,world),clear);
  col=reflectFloor(col,p,world);
  if(fine>.5){
    vec3 localMean=surround(p);
    col+=clamp((col-localMean)*.241,vec3(-.047),vec3(.13));
  }
  vec3 bounce=.36*clear*around.rgb;
  col+=bounce*(.12+sqrt(max(vec3(0.),col)))*vec3(1.07,.97,.86);
  col*=exp(-ao*.169*clear);
  if(air>0.){
    // 濕地扣掉的顏色會滲到前面深色的人身上，最多只讓它暗到三成多。
    col=max(col+drift.rgb,.36*col);
    // 向著太陽看時光束最亮，背光處只留一層薄霧。
    vec3 eyeRay=normalize(vec3((p*2.-1.)*viewSlope,-1.));
    float toward=.5+.5*dot(eyeRay,sunward);
    float scatter=.05+.5*pow(toward,4.)+1.15*pow(toward,22.);
    vec3 beam=sunTint*mix(vec3(.62,.66,.70),vec3(.95,.66,.47),nightfall);
    col=mix(col,beam*1.05,clamp(drift.a*scatter*air*mix(.17,.46,nightfall),0.,.82));
  }
  col+=texture2D(halo,p).rgb*mix(.05,.15,nightfall);
  // 賞花鏡只柔化焦平面後方，排除穿過前景花瓣的取樣。
  if(focusBloom>0.&&d>focusBloom+.09){
    float blur=smoothstep(.09,.64,d-focusBloom);
    vec3 total=col;
    float w=1.;
    vec2 arm=vec2(1.,0.);
    for(int j=0;j<14;j++){
       arm=mat2(-.7374,.6755,-.6755,-.7374)*arm;
       vec2 uv=p+arm*pixel*blur*(1.+.38*float(j))*min(1.6,.0016/pixel.y);
       float k=smoothstep(.04,.25,depth(uv)-focusBloom);
       total+=readLight(uv)*k;w+=k;
    }
    col=mix(col,total/w,blur*.96);
  }
  col=max(col,vec3(0.));
  col=mix(col*vec3(.995,1.045,1.10),col*vec3(1.054,1.02,.96),smoothstep(.12,.75,dot(col,vec3(.22,.7,.08))));
  col=col/(.96+col*.28);
  vec3 roll=max(vec3(0.),col-.67);
  col=min(col,vec3(.67))+.26*(1.-exp(-3.85*roll));
  col*=vec3(1.08,1.07,1.06);
  vec3 c=srgb(col);
  c=(c-.38)*1.121+.399;
  c=mix(vec3(dot(c,vec3(.21,.72,.07))),c,1.089);
  c*=1.-.247*dot(p-.5,p-.5);
  gl_FragColor=vec4(c+(jitter-.5)*.012,texture2D(beauty,p).a);
 }`,
  });
  // 遮蔽與近處回光變化平緩，用四分之一的像素計算，省下的時間留給輝光。
  const ambient = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter }),
    ambientScreen = new T.Scene();
  // 乾地單獨計算，濕地與光束共用深度、眼空間位置和表面法線。
  const indirectShader = `
 // 用相鄰可見表面估計一次漫反射回光。離屏區域由環境貼圖補光。
 vec3 eyePoint(vec2 uv,float dist){
    return vec3((uv*2.-1.)*viewSlope,-1.)*dist;
 }
 vec3 surfaceNormal(vec3 at){
    vec3 n=cross(dFdx(at),dFdy(at));
    return n*inversesqrt(max(dot(n,n),1.e-16));
 }
 vec3 indirect(float d,float jitter,vec3 center,vec3 n){
    if(d>230.)return vec3(0.);
    vec3 sum=vec3(0.);
    for(int i=0;i<8;i++){
       float a=float(i)*2.4+1.5708*jitter;
       float r=.012+.0054*float(i)+.005*jitter;
       vec2 q=p+vec2(cos(a),sin(a))*r/vec2(viewSlope.x/viewSlope.y,1.);
       vec3 ray=eyePoint(q,depth(q))-center;
       float l=max(.001,dot(ray,ray));
       float facing=max(0.,dot(n,ray)*inversesqrt(l)-.095);
       float attenuation=1./(1.+l/(.038*d*d+.19));
       vec3 flux=clamp(radiance(q),0.,2.);
       if(!any(isnan(flux)))sum+=flux*facing*attenuation;
    }
    return sum*.14;
 }

 vec4 indirectLight(float d,vec3 center,vec3 n){
  ivec2 spot=ivec2(gl_FragCoord.xy)&1;
  float jitter=.25*float(spot.x+2*spot.y)+.125;
  // 遠方天空的兩項權重均為零，略過 18 次深度讀取。導數仍在分支外計算。
  vec3 bounceLight=indirect(d,jitter,center,n);
  if(skyline==1. && d>=460.)return vec4(0.);
  float ao=0.;
  // 近處把取樣放寬到約半公尺，家具、花台與地面的接觸更扎實。
  float reach=clamp(.2/(d*viewSlope.y*pixel.y),13.97,30.);
  for(int i=0;i<9;i++){
    float a=float(i)*2.4+jitter*3.1416;
    float s=(float(i)+jitter)/9.;
    float r=1.7+s*mix(13.97,reach,s);
    vec2 off=vec2(cos(a),sin(a))*pixel*r;
    float k=max(d*pixel.y*r,.0001);
    float l=(d-depth(p+off))/k;
    float h=(d-depth(p-off))/k;
    ao+=max(0.,l*inversesqrt(1.+l*l)+h*inversesqrt(1.+h*h)-.08)*(1.-smoothstep(7.,30.,max(l,h)));
  }
  // 天際線不算遮蔽，否則遠山和高塔會多出一圈黑邊。頭上有鋼樑天頂的機位例外，樑間要靠它分出深淺。
  ao*=1.16*(1.-skyline*smoothstep(150.,460.,d));
  return vec4(bounceLight,ao);
 }`;
  const half = new T.ShaderMaterial({
    name: 'ambient',
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: full,
    fragmentShader: `uniform sampler2D beauty,surface;uniform float streetPass,horizonY,skyline;uniform vec2 pixel,clip,viewSlope;
 varying vec2 p;
 ${reading}
 ${indirectShader}
 void main(){
   float d=depth(p);
   vec3 at=eyePoint(p,d);
   gl_FragColor=indirectLight(d,at,surfaceNormal(at));
 }`,
  });
  ambientScreen.add(new T.Mesh(new T.PlaneGeometry(2, 2), half));
  const halo = afterglow(renderer, uniforms);
  const drift = aerial(renderer, world, uniforms, full, reading, indirectShader);
  let vantage = null;
  const gather = () => {
    const [camera, id] = vantage ?? [];
    uniforms.air.value = camera ? drift.draw(camera, id, ambient.width, ambient.height) : 0;
    if (!uniforms.air.value) {
      renderer.setRenderTarget(ambient);
      renderer.render(ambientScreen, ortho);
      uniforms.ambient.value = ambient.texture;
      return;
    }
    uniforms.ambient.value = drift.indirect;
    uniforms.aether.value = drift.texture;
    uniforms.sunward.value.copy(drift.sun).transformDirection(camera.matrixWorldInverse);
    uniforms.sunTint.value.copy(drift.tint).multiplyScalar(moonlit.value ? 0.16 : 1);
  };
  screen.add(new T.Mesh(new T.PlaneGeometry(2, 2), material));
  const warmup = shaderWarmup(renderer);
  // 後製先畫到中間畫布，最後一道才上螢幕。兩種輸出的著色器不同，要照實際的那種編譯。
  const offscreen = new T.WebGLRenderTarget(1, 1);
  const into = (run) => {
    const now = renderer.getRenderTarget();
    renderer.setRenderTarget(offscreen);
    try {
      return run();
    } finally {
      renderer.setRenderTarget(now);
    }
  };
  // send 是 compile 或 compileAsync。光束的著色器很大，這個機位用不到就留到進場以後再編，不耽誤開場。
  const finishing = (send, id) => [
    ...into(() => [send(screen, ortho), send(ambientScreen, ortho), halo.ready(), ...(drift.used(id) ? drift.each(send) : [])]),
    ...blendIn.each((s, c, last) => (last ? send(s, c) : into(() => send(s, c)))),
  ];
  const composed = (active) => {
    renderer.getDrawingBufferSize(frameSize);
    size.copy(frameSize).multiplyScalar(share).round();
    const on = active && frameSize.x * frameSize.y <= 4200000;
    // 沒有疊合這道工序時，花瓣要畫成完全不透明。
    swift.value = on ? 0.25 : 1;
    return on;
  };
  // 等候其他準備工作時先開始算間接光。
  const light = (camera, active, id) => (composed(active) ? gi.ahead(camera, id) : null);
  const reflecting = (id) => (id === 'C01' ? 0.642 : id === 'S03' || id === 'S05' ? 0.032 : null);
  const ahead = (scene, camera, active, id, alive) =>
    warmup.ahead(scene, camera, composed(active), reflecting(id), alive);
  const eager = (scene, camera, active, id) =>
    warmup.eager(scene, camera, composed(active), reflecting(id));
  const warm = async (scene, camera, active, id, options = {}) => {
    const post = composed(active),
      mirrorY = reflecting(id);
    // 間接光先取樣再送編譯，取樣時處理器還沒被編譯佔滿。
    const probes = options.root ? null : light(camera, active, id);
    const jobs = [warmup(scene, camera, post, { mirrorY, ...options }), probes];
    // 分批加入的擺設只帶來自己的材質，後製已在進場時準備過。
    if (post && !options.root) jobs.push(...finishing((s, c) => renderer.compileAsync(s, c), id));
    // 預先編譯只為避免停頓。失敗時照常進入，由渲染器在繪製時補編。
    try {
      return (await Promise.all(jobs))[0];
    } catch (e) {
      console.error('[floor-043] warm-up', e);
    }
  };
  // 天空、海面和後製的著色器最慢，開場就先送去編譯，與建模同時進行。
  const prime = (scene, camera, meshes, id) => {
    if (!composed(true)) return;
    warmup.prime(scene, camera, meshes);
    finishing((s, c) => void renderer.compile(s, c), id);
  };
  // 雨疊在完成的畫面上，不經過疊合，雨絲才不會被抹掉。
  let veil = null,
    soaking = null,
    fresh = false,
    restless = false,
    picture = null;
  // 後製成品。先留在這裡與前幾幀疊合，再送上螢幕。
  const plate = (w, h) => {
    picture ??= new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
    picture.setSize(w, h);
    return picture;
  };
  const canvasOf = (samples) =>
    new T.WebGLRenderTarget(size.x, size.y, {
      type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
      depthTexture: new T.DepthTexture(size.x, size.y),
      samples,
    });
  // 後製各道工序共用的鏡頭與尺寸。
  const measure = (scene, camera, id, source) => {
    uniforms.focusBloom.value = scene.userData.meadowEco ? 0 : scene.userData.flowerFocus || 0;
    uniforms.skyline.value = ['S01', 'S02', 'S04', 'S06'].includes(id) ? 0 : 1;
    uniforms.streetPass.value = id === 'shop' ? 1 : 0;
    uniforms.haze.value = scene.fog?.density ?? 0;
    const viewY = camera.matrixWorld.elements[9];
    uniforms.horizonY.value =
      0.5 +
      (0.5 * viewY * camera.projectionMatrix.elements[5]) /
        Math.sqrt(Math.max(0.00001, 1 - viewY * viewY));
    uniforms.beauty.value = source.texture;
    uniforms.surface.value = source.depthTexture;
    uniforms.pixel.value.set(1 / size.x, 1 / size.y);
    uniforms.viewSlope.value.set(
      1 / camera.projectionMatrix.elements[0],
      1 / camera.projectionMatrix.elements[5],
    );
    uniforms.clip.value.set(camera.near, camera.far);
    uniforms.fine.value = +(share === 1);
    // 遮蔽、回光、光束和石面倒影。走動時每幀都在換，少算一半的點也看不出來，停下再補細。
    const part = share < 1 ? 0.36 : 0.5,
      [w, h] = [Math.ceil(size.x * part), Math.ceil(size.y * part)];
    if (ambient.width !== w || ambient.height !== h) {
      ambient.setSize(w, h);
      halo.resize(size);
    }
    uniforms.coarse.value.set(w, h);
    uniforms.ambient.value = ambient.texture;
    uniforms.halo.value = halo.texture;
  };
  const draw = (scene, camera, active, id, waterOnly = false, keepCalm = false) => {
    passes.begin();
    fresh = false;
    tiles.length = 0;
    scene.userData.mainStats = null;
    if (!composed(active)) {
      if (target) {
        target.dispose();
        target = null;
      }
      blendIn.forget();
      project(camera);
      passes.draw(camera);
      veil?.(null);
      return;
    }
    target ??= canvasOf(0);
    target.setSize(size.x, size.y);
    camera.updateMatrixWorld();
    if (!keepCalm) blendIn.wake();
    blendIn.aim(camera, size.x, size.y);
    try {
      measure(scene, camera, id, target);
      project(camera);
      renderer.setRenderTarget(target);
      passes.draw(camera);
      const { calls, triangles } = renderer.info.render;
      scene.userData.mainStats = { calls, triangles };
      restless = gi.prepare(camera, id, !!scene.userData.roamed);
      if (!waterOnly) mirror.update(camera, id, size);
      vantage = [camera, id];
      gather();
      halo.draw(target.texture, size);
      renderer.setRenderTarget(plate(size.x, size.y));
      renderer.render(screen, ortho);
      blendIn.blend(camera, picture.texture, target.depthTexture, size.x, size.y, frameSize.x, frameSize.y, share < 1);
    } finally {
      blendIn.straighten(camera);
      renderer.setRenderTarget(null);
    }
    blendIn.present();
    veil?.(target.depthTexture);
  };
  // 鏡頭不動、只有小動物在動的時候，留住不含動物的畫面和深度，每次只把動物畫上去。
  // 沒有動物的底圖同時繼續疊合，疊夠就不再重畫。
  let still = null,
    model = null,
    finished = null,
    before = null;
  const keep = new T.Scene(),
    lay = new T.Scene(),
    flat = new T.PlaneGeometry(2, 2);
  const copy = (name, code) =>
    new T.ShaderMaterial({
      name,
      uniforms: { beauty: { value: null }, surface: { value: null } },
      depthFunc: T.AlwaysDepth,
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform highp sampler2D beauty,surface;
 void main(){ivec2 p=ivec2(gl_FragCoord.xy);gl_FragColor=texelFetch(beauty,p,0);gl_FragDepth=texelFetch(surface,p,0).r;}`,
    });
  const [store, recall] = [copy('store'), copy('recall')];
  keep.add(new T.Mesh(flat, store));
  lay.add(new T.Mesh(flat, recall));
  // 動物周圍重算後和底圖比較，只有真正變了的像素才蓋上去，其餘沿用疊好的畫面。
  const patch = new T.Scene(),
    differ = new T.ShaderMaterial({
      name: 'patch',
      uniforms: { now: { value: null }, base: { value: null } },
      depthTest: false,
      depthWrite: false,
      transparent: true,
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform highp sampler2D now,base;
 void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec3 a=texelFetch(now,p,0).rgb,b=abs(a-texelFetch(base,p,0).rgb);
 gl_FragColor=vec4(a,smoothstep(.006,.03,max(b.r,max(b.g,b.b))));}`,
    });
  patch.add(new T.Mesh(flat, differ));
  // 重疊區只合成一次，半透明邊緣不會因兩隻動物靠近而忽明忽暗。
  const tiles = [];
  function includeTile([x, y, w, h]) {
    if (w <= 0 || h <= 0) return;
    let right = x + w, top = y + h;
    for (let i = tiles.length - 1; i >= 0; i--) {
      const [a, b, c, d] = tiles[i];
      if (a >= right || b >= top || a + c <= x || b + d <= y) continue;
      x = Math.min(a, x);
      y = Math.min(b, y);
      right = Math.max(a + c, right);
      top = Math.max(b + d, top);
      tiles.splice(i, 1);
      i = tiles.length;
    }
    tiles.push([x, y, right - x, top - y]);
  }
  const stir = (scene, camera, active, id, patches) => {
    passes.begin();
    share = 1;
    if (!composed(active) || !target) return draw(scene, camera, active, id, true);
    const mask = camera.layers.mask,
      box = ([a, b, c, d], rim) => {
        const x = Math.max(0, Math.floor(a * size.x) - rim),
          y = Math.max(0, Math.floor(b * size.y) - rim);
        return [x, y, Math.min(size.x, Math.ceil(c * size.x) + rim) - x, Math.min(size.y, Math.ceil(d * size.y) + rim) - y];
      };
    tiles.length = 0;
    for (const p of patches) includeTile(box(p, 26));
    try {
      if (!fresh) {
        still ??= new T.WebGLRenderTarget(size.x, size.y, {
          type: target.texture.type,
          minFilter: T.NearestFilter,
          magFilter: T.NearestFilter,
          depthTexture: new T.DepthTexture(size.x, size.y),
        });
        still.setSize(size.x, size.y);
        target.setSize(size.x, size.y);
        // 從移動切入分層繪製時，前一幀還含有動物。用未偏移的乾淨底圖初始化歷史。
        blendIn.forget();
        blendIn.aim(camera, size.x, size.y, false);
        camera.layers.disable(LAYER);
        measure(scene, camera, id, target);
        renderer.setRenderTarget(target);
        passes.draw(camera);
        store.uniforms.beauty.value = target.texture;
        store.uniforms.surface.value = target.depthTexture;
        renderer.setRenderTarget(still);
        renderer.render(keep, ortho);
        finished ??= new T.WebGLRenderTarget(size.x, size.y, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
        finished.setSize(size.x, size.y);
        restless = gi.prepare(camera, id, !!scene.userData.roamed);
        vantage = [camera, id];
        gather();
        halo.draw(target.texture, size);
        renderer.setRenderTarget(finished);
        renderer.render(screen, ortho);
        blendIn.blend(camera, finished.texture, target.depthTexture, size.x, size.y, frameSize.x, frameSize.y);
        recall.uniforms.beauty.value = still.texture;
        recall.uniforms.surface.value = still.depthTexture;
        differ.uniforms.base.value = finished.texture;
        fresh = true;
        before = null;
      } else if (!blendIn.rested) {
        camera.layers.disable(LAYER);
        blendIn.aim(camera, size.x, size.y);
        try {
          measure(scene, camera, id, target);
          renderer.setRenderTarget(target);
          passes.draw(camera);
          restless = gi.prepare(camera, id, !!scene.userData.roamed);
          gather();
          halo.draw(target.texture, size);
          renderer.setRenderTarget(plate(size.x, size.y));
          renderer.render(screen, ortho);
          blendIn.blend(camera, picture.texture, target.depthTexture, size.x, size.y, frameSize.x, frameSize.y);
        } finally {
          blendIn.straighten(camera);
        }
      }
      if (patches.length) {
        // 底圖和動物只重畫這一次與上一次佔到的範圍。動物的毛邊和細腿仍用多重取樣。
        model ??= canvasOf(Math.min(4, renderer.capabilities.maxSamples));
        model.setSize(size.x, size.y);
        const now = patches.reduce(
            (r, p) => [Math.min(r[0], p[0]), Math.min(r[1], p[1]), Math.max(r[2], p[2]), Math.max(r[3], p[3])],
            [1, 1, 0, 0],
          ),
          both = before ? now.map((v, i) => (i < 2 ? Math.min(v, before[i]) : Math.max(v, before[i]))) : now,
          // 底圖鋪得比下面蓋上去的範圍再大一圈，寬過遮蔽取樣的半徑。沒鋪到的地方是舊的深度，邊上會多一條暗線。
          [x, y, w, h] = box(both, 64).map((v) => Math.max(0, v));
        before = now;
        model.scissor.set(x, y, w, h);
        model.scissorTest = true;
        renderer.setRenderTarget(model);
        renderer.render(lay, ortho);
        renderer.autoClear = false;
        camera.layers.set(LAYER);
        passes.draw(camera);
        renderer.autoClear = true;
        camera.layers.mask = mask;
        measure(scene, camera, id, model);
        restless = gi.prepare(camera, id, !!scene.userData.roamed);
        // 遮蔽也只重算這一塊，外圍多留一圈取樣半徑。
        ambient.scissor.set(Math.max(0, (x >> 1) - 24), Math.max(0, (y >> 1) - 24), (w >> 1) + 50, (h >> 1) + 50);
        ambient.scissorTest = true;
        gather();
        ambient.scissorTest = false;
        const sheet = plate(size.x, size.y);
        renderer.autoClear = false;
        sheet.scissorTest = true;
        for (const [a, b, c, d] of tiles) {
          sheet.scissor.set(a, b, c, d);
          renderer.setRenderTarget(sheet);
          renderer.render(screen, ortho);
        }
      }
    } finally {
      if (picture) picture.scissorTest = false;
      ambient.scissorTest = false;
      if (model) model.scissorTest = false;
      camera.layers.mask = mask;
      renderer.autoClear = true;
      renderer.setRenderTarget(null);
    }
    presentLayers();
  };
  const presentLayers = () => {
    blendIn.present();
    if (!tiles.length) return veil?.(target.depthTexture);
    differ.uniforms.now.value = picture.texture;
    const ratio = renderer.getPixelRatio();
    renderer.autoClear = false;
    renderer.setScissorTest(true);
    try {
      for (const [a, b, c, d] of tiles) {
        renderer.setScissor(a / ratio, b / ratio, c / ratio, d / ratio);
        renderer.render(patch, ortho);
      }
    } finally {
      renderer.setScissorTest(false);
      renderer.autoClear = true;
    }
    veil?.(target.depthTexture);
  };
  // 景物沒有動，只有雨在下：把疊好的畫面再送一次，換上新的雨絲，不重畫場景。
  const replay = () => {
    if (!target || !veil) return false;
    presentLayers();
    return true;
  };
  const baked = (active, id) => (composed(active) ? gi.baked(id) : Promise.resolve(false));
  // 鏡頭停下後補畫幾幀，把邊緣和細節疊細。補完回傳 false。
  const rest = (scene, camera, active, id) => {
    if (blendIn.rested || !target || !composed(active)) return false;
    share = 1;
    draw(scene, camera, active, id, true, true);
    return true;
  };
  // 有 get 和 set 的不能用 Object.assign 掛上，那只會留下當時的值。
  const extras = {
    stir,
    replay,
    // 下雨時石板要映水光，等不到平常的背景編譯，先把這道工序備好。
    soak() {
      soaking ??= Promise.all(into(() => drift.each((s, c) => renderer.compileAsync(s, c)))).then(drift.prepared, () => {});
    },
    set veil(fn) {
      veil = fn;
    },
    // 下一次整張重畫時，哪些範圍有人或怪物。brisk 表示正在交手，動作又快又大。
    movers: (list, brisk) => blendIn.follow(list, brisk),
    warm,
    ahead,
    prime,
    async afar(scene, camera, active, alive, calm, extras) {
      if (!composed(active)) return;
      for (const since = performance.now(); alive() && !calm() && performance.now() - since < 2000; ) await new Promise((next) => setTimeout(next, 250));
      await Promise.all(into(() => drift.each((s, c) => renderer.compileAsync(s, c))));
      drift.prepared();
      await warmup.afar(scene, camera, true, alive, calm, extras);
    },
    light,
    baked,
    eager,
    rest,
    get rested() {
      return blendIn.rested;
    },
    // 間接光還在漸變，要接著畫。
    get restless() {
      return restless;
    },
    // 換到另一個機位，前一處的畫面和間接光都不沿用。
    renew() {
      blendIn.forget();
      gi.reset();
      restless = false;
    },
    set onlight(fn) {
      gi.wake = fn;
    },
    // 主畫面以幾成的邊長繪製。
    set share(v) {
      share = v;
    },
    get share() {
      return share;
    },
  };
  return Object.defineProperties(draw, Object.getOwnPropertyDescriptors(extras));
}
