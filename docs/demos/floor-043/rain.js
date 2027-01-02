// 下雨的畫面。雨絲用全塔共用的近景天氣（docs/shared/near-weather），這裡只負責本層的排程、遮簷和收放。
import { T } from './kit.js';
import { createNearWeather } from '../../shared/near-weather/near-weather.mjs';
import { createSkySource } from '../../shared/near-weather/sky-source.mjs';
import { kindAt, open, settled, step } from './rain-plan.js';
import { LAYER } from './critters.js';

// 地面和石板的濕度，後製也讀這一份。cover 是頭頂遮蔽圖，看哪裡淋不到雨。
const SPAN = 56,
  HIGH = 60,
  SHEETS = 6;
export const wet = {
  soak: { value: 0 },
  cloud: { value: 0 },
  cover: { value: null },
  toCover: { value: new T.Matrix4() },
};
// 沒有屋頂的地方，查遮蔽圖一律落在圖外。
const nowhere = () => wet.toCover.value.makeScale(0, 0, 0).setPosition(9, 9, 9);
nowhere();
// 一點上方有沒有遮蔽。一是露天，零是淋不到。
export const openGLSL = `uniform sampler2D cover;uniform mat4 toCover;
 float openSky(vec3 at,float soft){
   vec3 q=(toCover*vec4(at,1.)).xyz;
   if(any(greaterThan(abs(q.xy-.5),vec2(.49))))return 1.;
   float sum=0.;
   for(int i=0;i<4;i++){
     vec2 o=(vec2(float(i&1),float(i>>1))-.5)*soft;
     sum+=step(q.z-.006,texture2D(cover,q.xy+o).r);
   }
   return sum*.25;
 }`;

// 雨點落地濺開的小水圈。落點直接從遮蔽圖查高度，打在石板、棚頂或水池邊上都貼著表面。
const RINGS = 620,
  REACH = 9;
function splashes(gate) {
  const g = new T.InstancedBufferGeometry(),
    seed = new Float32Array(RINGS * 4);
  g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  g.setAttribute('seed', new T.InstancedBufferAttribute(seed, 4));
  g.instanceCount = RINGS;
  const material = new T.ShaderMaterial({
    name: 'splash',
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    side: T.DoubleSide,
    uniforms: { ...gate, clock: { value: 0 }, eye: { value: new T.Vector3() }, amount: { value: 0 }, day: { value: 1 }, fromCover: { value: new T.Matrix4() } },
    vertexShader: `attribute vec4 seed;uniform float clock,amount;uniform vec3 eye;uniform mat4 fromCover;varying vec2 at;varying float age,fade;
 uniform sampler2D cover;uniform mat4 toCover;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 void main(){
   float t=clock*(1.7+seed.z)+seed.w*9.,n=floor(t);age=t-n;at=position.xz;
   vec2 cell=vec2(hash(seed.xy+n),hash(seed.yx+n*1.7)),span=vec2(${(2 * REACH).toFixed(1)});
   vec2 xz=eye.xz+(cell-.5)*span;
   vec3 q=(toCover*vec4(xz.x,eye.y,xz.y,1.)).xyz;
   q.z=textureLod(cover,q.xy,0.).r;
   float y=(fromCover*vec4(q,1.)).y;
   fade=(1.-smoothstep(.55,1.,length(cell-.5)*2.))*step(seed.x,amount)*step(q.z,.999);
   float r=mix(.01,.032+.036*seed.y,sqrt(age));
   gl_Position=fade>0.?projectionMatrix*viewMatrix*vec4(xz.x+position.x*r,y+.02,xz.y+position.z*r,1.):vec4(2.,2.,2.,1.);
 }`,
    fragmentShader: `uniform sampler2D surface;uniform vec2 screen,clip;uniform float deep,day;varying vec2 at;varying float age,fade;
 float away(float z){return clip.x/(1.-z*(1.-clip.x/clip.y));}
 void main(){
   // 亮的水稜裡面貼著一圈暗溝，淺色的石板上才看得見。剛落下的一瞬中央有一點水花。
   float d=length(at),ring=smoothstep(.6,.82,d)*(1.-smoothstep(.86,1.,d)),dip=smoothstep(.2,.5,d)*(1.-smoothstep(.55,.75,d)),heart=(1.-smoothstep(0.,.55,d))*(1.-smoothstep(0.,.35,age));
   float lit=ring+heart,a=(lit*.95+dip*.5)*(1.-age*age)*fade;
   if(a<.01)discard;
   float z=away(gl_FragCoord.z);
   if(deep>.5&&away(texture2D(surface,gl_FragCoord.xy/screen).r)<z*.985-.06)discard;
   gl_FragColor=vec4(mix(vec3(.02,.03,.04),mix(vec3(.34,.42,.56),vec3(.88,.93,.97),day),lit/(lit+dip+.001)),a*.62);
   #include <colorspace_fragment>
 }`,
  });
  const mesh = new T.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 19;
  return mesh;
}

export function rainfall({ renderer, scene, camera, sky }) {
  const stage = new T.Scene(),
    read = createSkySource(sky.sky),
    size = new T.Vector2();
  let now = null,
    forced = null,
    sample = null,
    where = '',
    hidden = false,
    roofs = null,
    stamp = '',
    clock = 0;
  const spot = new T.Vector3(Infinity, 0, 0),
    above = new T.OrthographicCamera(-SPAN / 2, SPAN / 2, SPAN / 2, -SPAN / 2, 0.5, HIGH + 20),
    slab = new T.MeshBasicMaterial({ side: T.DoubleSide, colorWrite: false });
  above.up.set(0, 0, -1);
  const gate = {
    ...wet,
    surface: { value: null },
    screen: { value: size },
    clip: { value: new T.Vector2() },
    deep: { value: 0 },
    toEye: { value: new T.Matrix4() },
    toWorld: { value: new T.Matrix4() },
  };
  const rings = splashes(gate);
  stage.add(rings);
  // 共用雨絲的著色器補兩件事：被前面的牆擋住、頭上有屋簷就不畫。
  const patched = new WeakSet();
  function fit() {
    for (const { group } of layers) group.traverse(({ material: m }) => {
      if (!m || patched.has(m)) return;
      patched.add(m);
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, gate);
        s.fragmentShader = s.fragmentShader
          .replace('void main() {', `uniform sampler2D surface;uniform vec2 screen,clip;uniform float deep;uniform mat4 toEye,toWorld;
 ${openGLSL}
 float away(float z){return clip.x/(1.-z*(1.-clip.x/clip.y));}
 void main() {`)
          .replace('#include <colorspace_fragment>', `{
   vec2 at=gl_FragCoord.xy/screen;
   if(deep>.5&&away(texture2D(surface,at).r)<away(gl_FragCoord.z))discard;
   vec4 e=toEye*vec4(vec3(at,gl_FragCoord.z)*2.-1.,1.);
   gl_FragColor.a*=openSky((toWorld*vec4(e.xyz/e.w,1.)).xyz,.004);
 }
 #include <colorspace_fragment>`);
      };
      m.customProgramCacheKey = () => 'f043-rain';
      m.needsUpdate = true;
    });
  }
  // 從天上往下看，記下每一處最高的遮蔽。走出八公尺或街景換了才重畫。
  function survey(eye, key) {
    if (stamp === key && Math.hypot(eye.x - spot.x, eye.z - spot.z) < 8 && Math.abs(eye.y - spot.y) < 12) return;
    stamp = key;
    spot.copy(eye);
    if (!roofs) {
      roofs = new T.WebGLRenderTarget(512, 512, { minFilter: T.NearestFilter, magFilter: T.NearestFilter });
      roofs.depthTexture = new T.DepthTexture(512, 512, T.UnsignedIntType);
      wet.cover.value = roofs.depthTexture;
    }
    above.position.set(eye.x, eye.y + HIGH, eye.z);
    above.lookAt(eye.x, eye.y, eye.z);
    above.updateMatrixWorld();
    wet.toCover.value.makeTranslation(0.5, 0.5, 0.5).scale(new T.Vector3(0.5, 0.5, 0.5)).multiply(above.projectionMatrix).multiply(above.matrixWorldInverse);
    const was = renderer.getRenderTarget(),
      { autoUpdate, needsUpdate } = renderer.shadowMap,
      dome = sky.sky.group.visible,
      { overrideMaterial, background } = scene;
    renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false;
    sky.sky.group.visible = false;
    scene.overrideMaterial = slab;
    scene.background = null;
    try {
      renderer.setRenderTarget(roofs);
      renderer.clear();
      renderer.render(scene, above);
    } finally {
      renderer.setRenderTarget(was);
      Object.assign(renderer.shadowMap, { autoUpdate, needsUpdate });
      sky.sky.group.visible = dome;
      Object.assign(scene, { overrideMaterial, background });
    }
  }
  above.layers.set(0);
  above.layers.disable(LAYER);
  // 紫藤天幕的雨棚在第六層，只有這台相機看得到。
  above.layers.enable(6);
  // 風速照環境檔，東北東一點五到四點五公尺。共用的雨一層約六十絲，疊幾層才像一場雨。
  const layers = [],
    source = () => {
      if (sample) return sample;
      const s = read();
      return (sample = { ...s, type: 'rain', intensity: 0.3 + 0.5 * now.rain * now.rain, windSpeed: Math.min(4.5, Math.max(1.5, s.windSpeed ?? 2)) });
    };
  const kind = () => forced ?? kindAt(Date.now());
  now = settled(kind());
  return {
    get state() {
      return now;
    },
    get kind() {
      return kind();
    },
    // 自動、下雨、放晴。預覽時一按就變，不等雲慢慢聚起來。
    get forced() {
      return forced;
    },
    force(to) {
      forced = to;
      now = settled(kind());
    },
    // 這個地方淋得到雨，而且正在下。
    get falling() {
      return !hidden && now.rain > 0.02 && open(where);
    },
    layers,
    rings,
    // 聽得到多大的雨。屋裡也聽得到。
    get heard() {
      return open(where) ? now.rain : 0;
    },
    // 每一幀算一次。room 為真時人在屋裡，看得到陰天，淋不到雨。傳回天色還在不在變。
    advance(id, dt, room) {
      const before = now.cloud;
      where = id;
      hidden = room;
      now = step(now, kind(), dt);
      const out = open(id);
      wet.soak.value = out ? now.soak : 0;
      wet.cloud.value = out ? now.cloud : 0;
      return now.cloud !== before;
    },
    // 正式畫面之前：備好遮蔽圖。城外沒有屋頂，不必畫。
    prepare(eye, key) {
      if (!open(where) || now.soak < 0.02) return;
      if (/^[CSA]/.test(where)) survey(eye, key);
      else if (stamp) ((stamp = ''), spot.setX(Infinity), nowhere());
    },
    // 疊在完成的畫面上。depth 是主畫面的深度；沒有後製時用畫布自己的。
    draw(dt, depth) {
      if (!this.falling) return;
      if (!layers.length) for (let k = 0; k < SHEETS; k++) layers.push(createNearWeather({ scene: stage, camera, renderer, seed: 43 + k, source }));
      clock += dt;
      renderer.getDrawingBufferSize(size);
      gate.clip.value.set(camera.near, camera.far);
      gate.surface.value = depth;
      gate.deep.value = +!!depth;
      gate.toEye.value.copy(camera.projectionMatrixInverse);
      gate.toWorld.value.copy(camera.matrixWorld);
      sample = null;
      for (const o of layers) o.update(dt);
      const u = rings.material.uniforms;
      rings.visible = !!stamp && camera.position.y - spot.y < 14;
      if (rings.visible) {
        u.clock.value = clock;
        u.eye.value.copy(camera.position);
        u.amount.value = now.rain;
        u.day.value = layers[0].getState().brightness;
        u.fromCover.value.copy(wet.toCover.value).invert();
        rings.material.depthTest = !depth;
      }
      fit();
      for (const { group } of layers) for (const o of group.children) if (o.material) o.material.depthTest = !depth;
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(stage, camera);
      renderer.autoClear = auto;
    },
  };
}
