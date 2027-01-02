import { T } from './kit.js';
import { gate } from './layout.js';

// 四圈陰影。每圈一張圖，由近而遠一圈比一圈寬，拼在同一張貼圖的四格裡。
// 範圍一律跟著鏡頭，走到哪裡都有影子，不看目前是哪個機位。
// 只有鏡頭離開中心夠遠、太陽轉向或街景改變的那一圈才重畫。
const RINGS = [
  // 半徑、鏡頭可離開中心多遠、往太陽方向退多遠（公尺）。
  { reach: 27, slack: 3, back: 420 },
  { reach: 92, slack: 11, back: 520 },
  { reach: 330, slack: 40, back: 900 },
  { reach: 1250, slack: 150, back: 2400 },
];
// 著色器共用這份陣列。內容改了，全部材質下一幀都讀到新值。
const matrices = new Float32Array(16 * RINGS.length),
  // 每圈一組：深度退讓、一格寬度換算成深度、是否畫過。
  traits = new Float32Array(4 * RINGS.length),
  grid = new Float32Array([2048, 0.5]),
  // 天上一道長而直的邊投下來的影子，例如破掉的底盤。只給一個平面，不必畫進陰影圖。
  // 平面的一側是暗處。jag 是沿著這道邊走多遠，用來讓邊參差。
  cut = new Float32Array([0, 0, 0, -1]),
  jag = new Float32Array(4);
export const umbraUniforms = {
  umbra: { value: matrices },
  umbraTrait: { value: traits },
  umbraGrid: { value: grid },
  umbraCut: { value: cut },
  umbraJag: { value: jag },
};
const nearest = new T.Matrix4(),
  cutter = { plane: new T.Vector4(0, 0, 0, -1), along: new T.Vector4(), used: false };
// 世界座標的平面換到第零圈的陰影座標。
function carve() {
  const back = nearest.clone().invert().transpose();
  cutter.plane.clone().applyMatrix4(back).toArray(cut);
  cutter.along.clone().applyMatrix4(back).toArray(jag);
}
// n 指向暗處，n·p + d 是離那道邊幾公尺。t 沿著邊走。給 null 就拿掉。
export function eclipse(n, d, t) {
  if (!n && !cutter.used) return;
  cutter.used = !!n;
  if (n) (cutter.plane.set(n.x, n.y, n.z, d), cutter.along.set(t.x, t.y, t.z, 0));
  else cutter.plane.set(0, 0, 0, -1);
  carve();
}
// q 是第零圈的陰影座標。任何一圈都由它換算，頂點著色器不必多傳資料。
export const umbraGLSL = `
uniform mat4 umbra[4];
uniform vec4 umbraTrait[4];
uniform vec2 umbraGrid;
uniform vec4 umbraCut,umbraJag;
// 斷口參差不齊，離地越遠越糊。
float umbraVeil(vec3 q){
  if(umbraCut.w==-1.)return 0.;
  float s=dot(umbraJag.xyz,q)+umbraJag.w,d=dot(umbraCut.xyz,q)+umbraCut.w;
  s=s*.13;float i=floor(s),f=s-i;
  vec2 h=fract(sin(vec2(i,i+1.)*91.7)*4375.85);
  return smoothstep(-.8,.8,d+2.6*(mix(h.x,h.y,smoothstep(.36,.64,f))-.5));
}
int umbraRing(vec3 q0,float spare,out vec3 q){
  // 第一圈已是輸入座標，免去單位矩陣相乘。
  q=q0;
  if(umbraTrait[0].z>.5&&max(abs(q.x-.5),abs(q.y-.5))<.5-spare&&q.z<1.)return 0;
  for(int k=1;k<4;k++){
    q=(umbra[k]*vec4(q0,1.)).xyz;
    if(umbraTrait[k].z>.5&&max(abs(q.x-.5),abs(q.y-.5))<.5-spare&&q.z<1.)return k;
  }
  return -1;
}
ivec2 umbraCorner(int k){return ivec2(k&1,k>>1)*int(umbraGrid.x);}`;
const receive = `
${umbraGLSL}
float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
  vec3 q0=shadowCoord.xyz/shadowCoord.w,q;
  vec3 gx=dFdx(q0),gy=dFdy(q0);
  // 兩圈相接處用雜點交錯，看不出一條界線。
  float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),lit=1.-umbraVeil(q0);
  if(lit<.004)return 1.-shadowIntensity;
  // 預留兩格覆蓋最外側取樣，整個濾核都落在同一圈，免逐點裁切。
  int k=umbraRing(q0,max(2./umbraGrid.x,.006+.05*grain),q);
  if(k<0)return mix(1.,lit,shadowIntensity);
  if(k>0){gx=mat3(umbra[k])*gx;gy=mat3(umbra[k])*gy;}
  // 順著受光面的斜率修正取樣深度，斜照的地面和牆不會出現條紋。
  float det=gx.x*gy.y-gx.y*gy.x;
  vec2 tilt=abs(det)>1.e-14?vec2(gy.y*gx.z-gx.y*gy.z,gx.x*gy.z-gy.x*gx.z)/det:vec2(0.);
  float cell=umbraTrait[k].y,n=umbraGrid.x;
  tilt=clamp(tilt/n,vec2(-3.*cell),vec2(3.*cell));
  vec2 at=q.xy*n-.5,f=fract(at);
  ivec2 base=ivec2(floor(at))+umbraCorner(k);
  float ref=q.z-umbraTrait[k].x;
  // 按行讀取，四個深度比較共用橫向斜率和權重。保留每一格的斜率修正。
  #ifdef USE_ALPHATEST
  vec4 texels=vec4(readUmbra(texelFetch(shadowMap,base,0)),
                   readUmbra(texelFetch(shadowMap,base+ivec2(1,0),0)),
                   readUmbra(texelFetch(shadowMap,base+ivec2(0,1),0)),
                   readUmbra(texelFetch(shadowMap,base+ivec2(1,1),0)));
  vec4 adjust=tilt.x*(vec4(0.,1.,0.,1.)-f.x)+tilt.y*(vec4(0.,0.,1.,1.)-f.y);
  vec4 test=step(ref+min(vec4(0.),adjust),texels);
  float shade=mix(mix(test.x,test.y,f.x),mix(test.z,test.w,f.x),f.y);
  #else
  vec4 offsets=vec4(-1.,0.,1.,2.);
  vec4 dx=tilt.x*(offsets-f.x),dy=tilt.y*(offsets-f.y);
  vec4 weights=vec4(1.-f.x,1.,1.,f.x),rows;
  for(int j=0;j<4;j++){
    ivec2 s=base+ivec2(0,j-1);
    vec4 texels=vec4(readUmbra(texelFetch(shadowMap,s-ivec2(1,0),0)),
                     readUmbra(texelFetch(shadowMap,s,0)),
                     readUmbra(texelFetch(shadowMap,s+ivec2(1,0),0)),
                     readUmbra(texelFetch(shadowMap,s+ivec2(2,0),0)));
    rows[j]=dot(weights,step(ref+min(vec4(0.),dx+dy[j]),texels));
  }
  float shade=dot(rows,vec4(1.-f.y,1.,1.,f.y))/9.;
  #endif
  // 最外圈的邊緣漸漸淡出。
  if(k==3){vec2 e=abs(q.xy-.5);shade=mix(shade,1.,smoothstep(.40,.45,max(e.x,e.y)));}
  return mix(1.,shade*lit,shadowIntensity);
}
`;
// 陰影附件可直接存 32 位元浮點深度時，不必在每個像素為每個取樣點拆解四個色頻。
// 同一套讀法也給光束使用，未支援浮點附件的裝置保留原編碼。
const depthSource = T.ShaderLib.depth.fragmentShader,
  shadowSource = T.ShaderChunk.shadowmap_pars_fragment;
export let readUmbra = '#define readUmbra(v) unpackRGBAToDepth(v)\n';
function configureAtlas(renderer, shadow, size) {
  const { ShaderChunk: chunk, ShaderLib: lib } = T,
    pars = shadowSource,
    from = pars.indexOf('float getShadow('),
    next = pars.indexOf('vec2 cubeToUV', from);
  const packed = 'packDepthToRGBA( fragCoordZ )';
  const direct = renderer.extensions?.has('EXT_color_buffer_float') && depthSource.includes(packed);
  if (direct) {
    shadow.map = new T.WebGLRenderTarget(size * 2, size * 2, {
      type: T.FloatType, format: T.RedFormat, internalFormat: 'R32F',
      minFilter: T.NearestFilter, magFilter: T.NearestFilter,
    });
  }
  lib.depth.fragmentShader = direct ? depthSource.replace(packed, 'vec4(fragCoordZ,0.,0.,1.)') : depthSource;
  readUmbra = direct ? '#define readUmbra(v) (v).r\n' : '#define readUmbra(v) unpackRGBAToDepth(v)\n';
  // getShadow 整段換掉，點光源那一段照舊。
  chunk.shadowmap_pars_fragment = pars.slice(0, from) + '\n' + readUmbra + receive + '\n' + pars.slice(next);
  for (const name of ['physical', 'standard', 'lambert', 'phong', 'shadow', 'toon']) if (lib[name]) Object.assign(lib[name].uniforms, umbraUniforms);
}

export function umbra(renderer, world, light, casters) {
  const { shadow } = light,
    size = Math.min(renderer.capabilities.maxTextureSize, 4096) / 2;
  shadow.mapSize.set(size, size);
  shadow._frameExtents.set(2, 2);
  configureAtlas(renderer, shadow, size);
  shadow.normalBias = 0.02;
  shadow.autoUpdate = false;
  grid[0] = size;
  const rings = RINGS.map((r, k) => {
    const camera = new T.OrthographicCamera(-r.reach, r.reach, r.reach, -r.reach, 0.5, r.back * 2);
    camera.updateProjectionMatrix();
    return { ...r, k, camera, at: new T.Vector3(1e9, 0, 0), sun: new T.Vector3(), key: '', view: new T.Matrix4(), frustum: new T.Frustum(), age: 0 };
  });
  const sun = new T.Vector3(),
    center = new T.Vector3(),
    snapped = new T.Vector3(),
    side = new T.Vector3(),
    up = new T.Vector3(),
    vp = new T.Matrix4(),
    inverse = new T.Matrix4(),
    toUnit = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  // 陰影單獨畫一輪。這時場景裡只列太陽，畫陰影圖時才換上整個世界，主畫面不受影響。
  const booth = new T.Scene(),
    blank = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  booth.matrixWorldAutoUpdate = false;
  let drawing = rings[1];
  shadow.updateMatrices = () => {
    shadow.camera = drawing.camera;
    shadow.getFrustum = () => drawing.frustum;
    shadow.matrix.copy(rings[0].view);
    booth.children = [world];
  };
  const aim = (ring) => {
    const { camera, reach, back } = ring;
    // 對齊到整格，鏡頭移動時影子邊緣不會抖動。
    camera.up.set(0, 1, 0);
    camera.position.copy(center).add(sun);
    camera.lookAt(center);
    side.setFromMatrixColumn(camera.matrix.compose(camera.position, camera.quaternion, camera.scale), 0);
    up.setFromMatrixColumn(camera.matrix, 1);
    const cell = (2 * reach) / size,
      snap = (v) => Math.round(snapped.dot(v) / cell) * cell - snapped.dot(v);
    snapped.copy(center);
    const [a, b] = [snap(side), snap(up)];
    snapped.addScaledVector(side, a).addScaledVector(up, b);
    camera.position.copy(snapped).addScaledVector(sun, back);
    camera.updateMatrixWorld();
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    ring.frustum.setFromProjectionMatrix(vp);
    ring.view.multiplyMatrices(toUnit, vp);
  };
  const publish = () => {
    inverse.copy(rings[0].view).invert();
    for (const ring of rings) {
      vp.multiplyMatrices(ring.view, inverse).toArray(matrices, ring.k * 16);
      const range = ring.back * 2,
        cell = (2 * ring.reach) / size;
      traits.set([(0.012 + cell * 0.55) / range, cell / range, +(ring.age > 0), 0], ring.k * 4);
    }
    shadow.matrix.copy(rings[0].view);
    nearest.copy(rings[0].view);
    if (cutter.used) carve();
  };
  function paint(ring) {
    drawing = ring;
    // 一格以下的東西投不出影子，遠圈因此只剩房屋、大樹和地形。
    casters.forEach((c) => c.shade(ring.frustum, ring.k, ((2 * ring.reach) / size) * 0.8));
    shadow._viewports[0].set(ring.k & 1, ring.k >> 1, 1, 1);
    const { map } = shadow;
    if (map) {
      map.scissor.set((ring.k & 1) * size, (ring.k >> 1) * size, size, size);
      map.scissorTest = true;
    }
    booth.children = [light];
    shadow.needsUpdate = true;
    renderer.setRenderTarget(blank);
    renderer.render(booth, eye);
    ring.age++;
  }
  let eye = null,
    lamp = false,
    behind = false,
    speed = 0,
    then = 0;
  const was = new T.Vector3(), travel = new T.Vector3();
  return {
    rings,
    // 還有幾圈等著補畫。
    get behind() {
      return behind;
    },
    // key 改變代表街景或光線換過，四圈都要重畫。pulse 改變時只重畫最近一圈，用在隨風擺動的花影。
    // 回傳這次畫了幾圈。
    refresh(camera, key, pulse = 0, detail = 0, calm = false, revision = 0) {
      if (!renderer.shadowMap.enabled) return 0;
      sun.copy(light.position).sub(light.target.position).normalize();
      center.copy(camera.position);
      // 從高處看城裡時，影子落在地上，中心也放在地面附近。
      if (Math.hypot(center.x, center.z) < gate + 20) center.y = Math.min(center.y, 6);
      // 走得越快，容許的位移越大，重畫的次數不會跟著速度暴增。停下來再補齊細節。
      const now = performance.now(),
        gap = (now - then) / 1000;
      speed = gap > 0 && gap < 0.6 ? speed * 0.8 + (0.2 * was.distanceTo(center)) / gap : 0;
      then = now;
      travel.subVectors(center, was);
      if (gap <= 0 || gap > 0.3 || travel.lengthSq() > 4) travel.set(0, 0, 0);
      else travel.y = 0;
      was.copy(center);
      const ease = 1 + Math.min(1.6, speed / 10);
      // 同一區的路人、攤位會接連載入。近圈立即跟上，遠圈合併這段期間的更新。
      const changed = (r) => r.revision !== revision;
      const due = rings.filter(
        (r) =>
          !r.age || r.key !== key || (changed(r) && now - r.painted >= 65 * r.k * r.k) ||
          (r.k < 3 && speed < 1 && r.detail !== detail) || r.sun.dot(sun) < 0.99999 ||
          r.at.distanceTo(center) > r.slack * ease || (!r.k && r.pulse !== pulse),
      );
      const stale = () => rings.some((r) => changed(r) || (r.k < 3 && r.detail !== detail));
      behind = stale();
      if (!due.length) return 0;
      // 換了場景一次畫齊。走動途中每幀最多一圈，近的優先。
      // calm 表示正在走動，遠處景物陸續出現也照這個規則。
      const all = due.some((r) => !r.age || (!calm && r.key !== key)),
        list = all ? due : due.slice(0, 1);
      eye = camera;
      const before = renderer.getRenderTarget(),
        auto = renderer.shadowMap.autoUpdate;
      if (!lamp) {
        // 渲染器畫陰影時沿用上一輪的燈光。先空畫一次登記太陽，第一圈才用得上預先編好的著色器。
        lamp = true;
        booth.children = [light];
        shadow.needsUpdate = false;
        renderer.setRenderTarget(blank);
        renderer.render(booth, camera);
      }
      renderer.shadowMap.autoUpdate = true;
      try {
        for (const ring of list) {
          ring.key = key;
          ring.painted = now;
          ring.revision = revision;
          ring.detail = detail;
          ring.pulse = pulse;
          ring.sun.copy(sun);
          // 連續走動時把近圈中心稍微移向前方。距離仍按實際陰影中心檢查，回頭也不會超出原來的容差。
          center.copy(was);
          if (calm && ring.k < 2 && speed > 1 && travel.lengthSq() > 0.0001) {
            center.addScaledVector(travel, (ring.slack * 0.65) / travel.length());
          }
          ring.at.copy(center);
          aim(ring);
          paint(ring);
        }
      } finally {
        shadow.needsUpdate = false;
        renderer.shadowMap.autoUpdate = auto;
        renderer.setRenderTarget(before);
        booth.children = [];
        casters.forEach((c) => c.lit());
      }
      publish();
      behind = due.length > list.length || stale();
      return list.length;
    },
  };
}
