import { T } from './kit.js';

// 時間抗鋸齒。每幀把取樣點挪動不到一個像素，再按鏡頭的移動把前幾幀對齊、疊起來。
// 主畫面因此不必每個像素取四次樣，省下的時間約佔整幀的一半。
// 鏡頭停下以後繼續疊，十幾幀後每個像素等於取了十幾次樣，比多重取樣更細。
// 主畫面以較低解析度繪製時，也由這裡補回完整的解析度。
const REST = 14,
  // 最多同時照顧幾個會動的人。
  MOST = 6;
const halton = (i, b) => {
  let f = 1,
    r = 0;
  for (; i > 0; i = Math.floor(i / b)) r += (f /= b) * (i % b);
  return r;
};
const offsets = Array.from({ length: 16 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);

// 花瓣、蝴蝶這類又小又快的東西，畫的時候把透明度寫成這個記號，疊合時就知道要用新的畫面。
// 直接畫上螢幕時沒有這道工序，要寫回一。
const MARK = 0.25;
// 疊合的畫面已經調好色，每色十位元就夠，讀寫量是半精度浮點的一半。
const TIGHT = { type: 'UNSIGNED_INT_2_10_10_10_REV', internalFormat: 'RGB10_A2' };
export const swift = { value: 1 };

// 沒有逐骨動態向量的實例，標出已換姿勢的像素。上一幀留下的輪廓也要排除。
export function markMoving(shader) {
  shader.uniforms.swift = swift;
  shader.fragmentShader = 'uniform float swift;\n' +
    shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a=swift;');
}

export function temporal(renderer) {
  const make = () =>
    new T.WebGLRenderTarget(1, 1, { ...TIGHT, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
  let [past, next] = [make(), make()];
  const stage = new T.Scene(),
    lens = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    uniforms = {
      fresh: { value: null },
      surface: { value: null },
      history: { value: null },
      grain: { value: new T.Vector2() },
      cell: { value: new T.Vector2() },
      taps: { value: 9 },
      nativeGrid: { value: false },
      filterX: { value: new T.Vector3() },
      filterY: { value: new T.Vector3() },
      nudge: { value: new T.Vector2() },
      rewind: { value: new T.Matrix4() },
      still: { value: 0 },
      blank: { value: 1 },
      // 畫面裡的人和怪物，各一塊範圍、一個圓柱（x、z、半徑平方、腳底高）和帶他們回到上一幀的矩陣。
      movers: { value: Array.from({ length: MOST }, () => new T.Vector4()) },
      bodies: { value: Array.from({ length: MOST }, () => new T.Vector4()) },
      heights: { value: new Float32Array(MOST) },
      carry: { value: Array.from({ length: MOST }, () => new T.Matrix4()) },
      moving: { value: 0 },
      brisk: { value: 0 },
      locate: { value: new T.Matrix4() },
    };
  const vertexShader = 'varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const resolve = new T.ShaderMaterial({
    name: 'temporal',
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader,
    fragmentShader: `uniform highp sampler2D fresh,surface,history;uniform vec2 grain,cell,nudge;uniform int taps;uniform mat4 rewind;uniform float still,blank,brisk;uniform vec4 movers[6],bodies[6];uniform float heights[6];uniform highp mat4 carry[6],locate;uniform int moving;
 varying vec2 p;
 // 正在動的東西在舊畫面裡是殘影，這些範圍少沿用舊畫面。
 float lively(vec2 q){
   float m=0.;
   for(int i=0;i<6;i++){
     if(i>=moving)break;
     vec2 a=smoothstep(vec2(0.),vec2(.012),q-movers[i].xy)*smoothstep(vec2(0.),vec2(.012),movers[i].zw-q);
     m=max(m,a.x*a.y);
   }
   return m;
 }
 vec3 toY(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)));}
 vec3 toRGB(vec3 c){float t=c.x-c.z;return vec3(t+c.y,c.x+c.z,t-c.y);}
 // 五次取樣的銳利內插。前一幀反覆搬移也不會越來越糊。
 vec3 recall(vec2 uv){
   vec2 at=uv/cell,mid=floor(at-.5)+.5,f=at-mid;
   vec2 a=f*(-.5+f*(1.-.5*f)),b=1.+f*f*(-2.5+1.5*f),c=f*(.5+f*(2.-1.5*f)),d=f*f*(-.5+.5*f),w=b+c;
   vec2 lo=(mid-1.)*cell,on=(mid+c/w)*cell,hi=(mid+2.)*cell;
   vec4 s=vec4(texture2D(history,vec2(on.x,lo.y)).rgb,1.)*w.x*a.y+vec4(texture2D(history,vec2(lo.x,on.y)).rgb,1.)*a.x*w.y
     +vec4(texture2D(history,on).rgb,1.)*w.x*w.y+vec4(texture2D(history,vec2(hi.x,on.y)).rgb,1.)*d.x*w.y+vec4(texture2D(history,vec2(on.x,hi.y)).rgb,1.)*w.x*d.y;
   return max(s.rgb/s.a,vec3(0.));
 }
 vec3 sum=vec3(0.),m1=vec3(0.),m2=vec3(0.);
 float total=0.,near=1.,peak=0.,mass=0.,hot=0.;
 ivec2 front,home,far;
 uniform bool nativeGrid;
 uniform vec3 filterX,filterY;
 vec3 wx,wy,vx,vy;
 void tap(int x,int y){
   ivec2 q=clamp(home+ivec2(x-1,y-1),ivec2(0),far);
   vec4 raw=texelFetch(fresh,q,0);vec3 c=toY(raw.rgb);
   float w=wx[x]*wy[y];
   sum+=c*w;total+=w;peak=max(peak,w);hot+=w*(1.-smoothstep(.01,.04,abs(raw.a-${MARK.toFixed(2)})));
   // 低解析度時按距離加權，避免同一格內的裁色範圍完全相同。
   float v=vx[x]*vy[y];
   m1+=c*v;m2+=c*c*v;mass+=v;
   // 輪廓跟著最靠前的表面移動，邊緣才不會拖尾。
   float z=texelFetch(surface,q,0).r;
   if(z<near){near=z;front=q;}
 }
 void main(){
   far=textureSize(fresh,0)-1;
   vx=vec3(1.);vy=vec3(1.);
   if(nativeGrid){
     home=ivec2(gl_FragCoord.xy);
     wx=filterX;wy=filterY;
   }else{
     vec2 at=p/grain+nudge;
     home=ivec2(floor(at));
     bool coarse=grain.x>cell.x*1.02;
     vec2 delta=vec2(home)+.5-at;
     vec3 dx=delta.x+vec3(-1.,0.,1.),dy=delta.y+vec3(-1.,0.,1.);
     float sharp=coarse?3.6:mix(2.8,2.3,still);
     wx=exp(-sharp*dx*dx);wy=exp(-sharp*dy*dy);
     if(coarse){vx=exp(-.9*dx*dx);vy=exp(-.9*dy*dy);}
   }
   front=home;
   // 展開固定的十字取樣，避免逐個像素動態查索引。原生解析度再補四角。
   tap(1,1);tap(1,0);tap(0,1);tap(2,1);tap(1,2);
   if(taps>5){tap(0,0);tap(2,0);tap(0,2);tap(2,2);}
   vec3 now=sum/total;
   hot=smoothstep(.02,.4,hot/total);
   if(blank>.5){gl_FragColor=vec4(toRGB(now),hot);return;}
   float box=lively(p);
   vec4 seen=vec4((vec2(front)+.5)*grain*2.-1.,near*2.-1.,1.),was=rewind*seen;
   // 落在某個人身上的點，跟著那個人退回上一幀，而不是當成不動的景物。
   float own=0.;
   if(box>0.){
     vec4 spot=locate*seen;spot/=spot.w;
     for(int i=0;i<6;i++){
       if(i>=moving)break;
       vec2 e=spot.xz-bodies[i].xy;float up=spot.y-bodies[i].w;
       if(dot(e,e)<bodies[i].z&&up>.06&&up<heights[i]){was=carry[i]*spot;own=1.;break;}
     }
   }
   vec4 here=vec4((vec2(front)+.5-nudge)*grain,0.,0.);
   vec2 shift=was.xy/was.w*.5+.5-here.xy,uv=p+shift;
   if(was.w<=0.||any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.)))){gl_FragColor=vec4(toRGB(now),hot);return;}
   m1/=mass;
   float live=box*brisk*(1.-own),calm=still*(1.-max(live,own));
   vec3 spread=sqrt(max(m2/mass-m1*m1,vec3(0.)))*mix(1.1,2.6,calm)*(1.-.25*live)+.002;
   vec3 old=toY(recall(uv)),off=old-m1;
   // 舊畫面偏離附近顏色太多，多半是被擋住或動過，拉回合理的範圍。
   vec3 unit=abs(off/spread);float over=max(unit.x,max(unit.y,unit.z));
   if(over>1.)old=m1+off/over;
   float rate=mix(.1,.065,calm)*clamp(peak*1.15,.25,1.);
   // 快速轉向時減少沿用舊顏色，靜止時維持原有的累積精度。
   vec2 travel=shift/cell;
   rate=max(rate,.22*(1.-calm)*smoothstep(1.,36.,dot(travel,travel)));
   rate=mix(rate,.24,smoothstep(1.2,4.,over)*(1.-calm*.7));
   // 手腳的擺動沒有逐點追蹤，人身上多用一點新的畫面。
   rate=max(rate,max(.42*live,mix(.12,.32,brisk)*own));
   // 花瓣和蝴蝶直接用新的畫面。它們剛離開的地方也要換掉，才不會留下淡淡的影子。
   float left=max(0.,texture2D(history,uv).a-hot);
   rate=max(rate,(1.-calm)*max(.92*hot,.8*left));
   // 按亮度加權，細小的反光點不會一閃一閃。
   float wn=rate/(1.+now.x),wo=(1.-rate)/(1.+old.x);
   vec3 col=toRGB((now*wn+old*wo)/(wn+wo));
   if(any(isnan(col)))col=toRGB(now);
   // 十位元存檔前加半級雜點，疊久了才不會卡在差一兩級的顏色。
   float dust=fract(52.9829189*fract(dot(gl_FragCoord.xy+nudge*97.,vec2(.06711056,.00583715))))-.5;
   gl_FragColor=vec4(col+dust/1023.,hot);
 }`,
  });
  const show = new T.ShaderMaterial({
    name: 'present',
    uniforms: { history: { value: null }, cell: uniforms.cell, crisp: { value: 0.16 }, lean: { value: 0 } },
    depthTest: false,
    depthWrite: false,
    vertexShader,
    // 疊過的畫面略軟，送上螢幕前補一點銳利度。
    fragmentShader: `uniform sampler2D history;uniform vec2 cell;uniform float crisp,lean;varying vec2 p;
 // 走動時主畫面較小，補得重一些。本來就分明的地方少補，雜訊和黑邊才不會跟著變重。
 void main(){
   vec3 c=texture2D(history,p).rgb,a=texture2D(history,p+vec2(cell.x,0.)).rgb,b=texture2D(history,p-vec2(cell.x,0.)).rgb,
     d=texture2D(history,p+vec2(0.,cell.y)).rgb,e=texture2D(history,p-vec2(0.,cell.y)).rgb;
   vec3 lo=min(c,min(min(a,b),min(d,e))),hi=max(c,max(max(a,b),max(d,e)));
   vec3 w=hi-lo;float busy=max(w.r,max(w.g,w.b));
   vec3 s=c+(4.*c-a-b-d-e)*crisp*mix(1.,.45,lean*smoothstep(.12,.6,busy));
   lo-=.12*lean*w;hi+=.12*lean*w;
   float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
   gl_FragColor=vec4(clamp(s,lo,hi)+n/255.,1.);
 }`,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), resolve);
  quad.frustumCulled = false;
  stage.add(quad);
  const before = new T.Matrix4(),
    steady = new T.Matrix4(),
    now = new T.Matrix4(),
    plain = new T.Matrix4(),
    undo = new T.Matrix4(),
    // 每個人上一幀的位置和朝向。
    trail = new WeakMap();
  let crew = [],
    turn = 0,
    calm = 0,
    known = false,
    shift = [0, 0];
  return {
    // 已經疊夠，可以停止重畫。
    get rested() {
      return calm >= REST;
    },
    get frames() {
      return calm;
    },
    // 場景換過，舊畫面不能再用。
    forget() {
      known = false;
      calm = 0;
    },
    // 畫面內容有變，重新開始疊。舊畫面仍可參考。
    wake() {
      calm = 0;
    },
    aim(camera, w, h, jitter = true) {
      plain.copy(camera.projectionMatrix);
      now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      shift = jitter ? offsets[turn++ % offsets.length] : [0, 0];
      camera.projectionMatrix.elements[8] -= (2 * shift[0]) / w;
      camera.projectionMatrix.elements[9] -= (2 * shift[1]) / h;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    },
    straighten(camera) {
      camera.projectionMatrix.copy(plain);
      camera.projectionMatrixInverse.copy(plain).invert();
    },
    // 每塊是 [左, 下, 右, 上]，畫面寬高都算一，附著 root、wide 和 tall。
    follow(list, brisk) {
      crew = list.slice(0, MOST);
      uniforms.brisk.value = brisk ? 1 : 0;
    },
    // 在 straighten 之前呼叫，這時鏡頭還帶著偏移。
    // lean 表示正在走動，用較省的做法。
    blend(camera, picture, depth, w, h, W, H, lean = false) {
      uniforms.taps.value = lean ? 5 : 9;
      show.uniforms.lean.value = +lean;
      show.uniforms.crisp.value = lean ? 0.45 : 0.16;
      if (next.width !== W || next.height !== H) {
        past.setSize(W, H);
        next.setSize(W, H);
        known = false;
      }
      calm = known && steady.equals(now) ? calm + 1 : 0;
      steady.copy(now);
      // 花海一直在動，每幀都會重新起算，第一幀還不能當作靜止。
      uniforms.still.value = calm > 1 ? 1 : 0;
      // 原生像素格的九點濾核只取決於這一幀的偏移，整幅畫面共用。
      uniforms.nativeGrid.value = w === W && h === H;
      if (uniforms.nativeGrid.value) {
        const sharp = calm > 1 ? 2.3 : 2.8;
        for (let i = 0; i < 3; i++) {
          uniforms.filterX.value.setComponent(i, Math.exp(-sharp * (i-1-shift[0]) ** 2));
          uniforms.filterY.value.setComponent(i, Math.exp(-sharp * (i-1-shift[1]) ** 2));
        }
      }
      uniforms.blank.value = known ? 0 : 1;
      uniforms.fresh.value = picture;
      uniforms.surface.value = depth;
      uniforms.history.value = past.texture;
      uniforms.grain.value.set(1 / w, 1 / h);
      uniforms.cell.value.set(1 / W, 1 / H);
      uniforms.nudge.value.fromArray(shift);
      uniforms.rewind.value.copy(before).multiply(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
      uniforms.locate.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
      uniforms.moving.value = crew.length;
      crew.forEach((b, i) => {
        const { root, wide, tall } = b,
          here = root.matrixWorld,
          e = here.elements,
          // 剛出現或瞬間換位置的，當作沒有動過。
          past = trail.get(root),
          near = past && Math.hypot(past.elements[12] - e[12], past.elements[14] - e[14]) < 1.5;
        uniforms.movers.value[i].fromArray(b);
        uniforms.bodies.value[i].set(e[12], e[14], wide * wide, e[13]);
        uniforms.heights.value[i] = tall * 1.1;
        uniforms.carry.value[i].copy(before);
        if (near) uniforms.carry.value[i].multiply(past).multiply(undo.copy(here).invert());
        if (past) past.copy(here);
        else trail.set(root, here.clone());
      });
      before.copy(now);
      known = true;
      quad.material = resolve;
      renderer.setRenderTarget(next);
      renderer.render(stage, lens);
      [past, next] = [next, past];
    },
    get texture() {
      return past.texture;
    },
    present() {
      show.uniforms.history.value = past.texture;
      quad.material = show;
      renderer.render(stage, lens);
    },
    each: (run) =>
      [resolve, show].map((m) => {
        quad.material = m;
        return run(stage, lens, m === show);
      }),
  };
}
