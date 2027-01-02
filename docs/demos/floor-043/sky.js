import { open } from './rain-plan.js';
import { heaven } from './heaven.js';
import { LAYER } from './critters.js';
import { tideMesh, swell, impact } from './surf.js';
import { T, pi, tau, sin, cos, canvas, random, mesh, group } from './kit.js';
import { apron, tideDrop, step, gate, span, tower, H, R } from './layout.js';
export const noise = `
float hash(vec2 p){
 vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));a+=dot(a,a.yzx+33.33);
 return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 v){
 float f=0.,w=.5;
 // 次數不寫成常數，編譯器就不會把迴圈逐層展開。結果相同，編譯快兩到五倍。
 int octaves=v.x>-1.e9?5:0;
 for(int i=0;i<octaves;i++){f+=w*noise(v);v=mat2(1.68,1.24,-1.24,1.68)*v;w*=.5;}
 return f;
}
`;
// 展開版。編譯慢，但每個像素少算幾步，只給佔滿畫面的地面和海面使用。
export const swiftNoise = noise.replace('i<octaves', 'i<5');
export const dusk = { value: 0 },
  moonlit = { value: 0 },
  time = { value: 0 },
  // 天上太陽的方向，海面的反光要對準它。
  sunAt = { value: new T.Vector3(0, 1, 0) };
// 水面、花瓣這類自己上色的材質不受燈光影響，入夜時在最後統一壓暗、轉冷。
export function underMoon(options) {
  const m = new T.ShaderMaterial(options),
    end = m.fragmentShader.lastIndexOf('}');
  m.uniforms.moonlit = moonlit;
  m.fragmentShader =
    'uniform float moonlit;\n' + m.fragmentShader.slice(0, end) + ' gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(gl_FragColor.rgb,vec3(dot(gl_FragColor.rgb,vec3(.25,.6,.15))),.7)*vec3(.15,.21,.36),moonlit);\n}';
  return m;
}
// 塔內的窗格畫的是窗外天光，入夜後只剩一層月色。
export function moonPane(m) {
  m.onBeforeCompile = (s) => {
    s.uniforms.moonlit = moonlit;
    s.fragmentShader =
      'uniform float moonlit;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        '#include <opaque_fragment>\n gl_FragColor.rgb=mix(gl_FragColor.rgb,dot(gl_FragColor.rgb,vec3(.333))*vec3(.07,.11,.21),moonlit);',
      );
  };
  return m;
}
// 塔頂天坑的光。三個形態各有一套，由 crater-scene.js 慢慢換過去，這裡存現在的樣子。
// power、tone 是風暴眼漏下來的天光，over、under、fill 是上下兩側的散光，air 是光束的濃度和可見距離，dust 是揚塵多亮，belly 是地面映上來的光。
export const pitDay = {
  power: 5.4,
  tone: new T.Color(0xe3e8ee),
  over: new T.Color(0xb6c0ca),
  under: new T.Color(0x4a4540),
  fill: 0.3,
  env: 0.19,
  mist: new T.Color(0x465260),
  thick: 0.0036,
  air: [0, 90, 0],
  dust: new T.Color(0.36, 0.4, 0.47),
  belly: new T.Color(0, 0, 0),
};
export const vertexShader = `varying vec3 world;
void main(){world=(modelMatrix*vec4(position,1.)).xyz;
gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`;
// 天有多陰，海面照著變灰。
export const gloom = { value: 0 };
export function climate(scene, renderer, camera) {
  const light = new T.DirectionalLight(),
    hemi = new T.HemisphereLight();
  scene.add(light, light.target, hemi);
  light.layers.enable(2);
  hemi.layers.enable(2);
  // 鏡頭不動時單獨重畫小動物，仍要照到同樣的光。
  light.layers.enable(LAYER);
  hemi.layers.enable(LAYER);
  light.castShadow = true;
  // 陰影的範圍和更新都由 umbra.js 管理，這裡只決定太陽的方向與顏色。
  // 有沒有霧會換一套著色器。先放上霧再建天空，免得最大的幾份編了兩遍。
  if (!/^#M/.test(location.hash)) scene.fog = new T.FogExp2(0xffffff, 0.00039);
  const sky = heaven(renderer, scene, camera);
  const tex = canvas(256, (c, n) => {
    const g = c.createLinearGradient(0, 0, 0, n);
    for (const [t, k] of [
      [0, '#458bcd'],
      [0.42, '#bddfff'],
      [0.49, '#fff8df'],
      [0.53, '#7c6a5d'],
      [1, '#483830'],
    ])
      g.addColorStop(t, k);
    c.fillStyle = g;
    c.fillRect(0, 0, n, n);
    c.fillStyle = '#fff';
    c.fillRect(80, 58, 32, 57);
    for (let i = 0; i < 48; i++) {
      const x = i * 5.33;
      c.fillStyle = i % 2 ? '#412319' : '#2c3338';
      c.fillRect(x, 114 + 5 * sin(i * 13), 2 + (i % 5), 21);
      c.fillStyle = i % 3 ? '#ffe0ac' : '#fef1d0';
      c.fillRect(x + 1, 121, 1.3, 5 + (i % 5));
    }
  });
  tex.mapping = T.EquirectangularReflectionMapping;
  const env = new T.PMREMGenerator(renderer);
  scene.environment = env.fromEquirectangular(tex).texture;
  env.dispose();
  tex.dispose();
  scene.environmentIntensity = 0.72;
  const water = group(scene, -step);
  const geo = new T.BufferGeometry();
  geo.setAttribute(
    'position',
    new T.Float32BufferAttribute([-span, -2, -gate, span, -2, -gate, 0, -2, -R], 3),
  );
  const swellGrid = tideMesh(),
    closeSea = { value: 0 };
  // 低潮時補齊退水後露出的兩岸，避免從塔前自由鏡頭看見地表下方。
  const skirt = group(water);
  const bank = new T.MeshStandardMaterial({ color: 0x705746, roughness: 0.93 });
  for (const k of [-1, 1]) {
    const coast = mesh(
      skirt,
      new T.BoxGeometry(0.56, tideDrop + 0.42, Math.hypot(span, R - gate)),
      bank,
      k * span * 0.5,
      -2 - tideDrop * 0.5,
      -(gate + R) * 0.5,
    );
    coast.rotation.y = (k * pi) / 10;
  }
  mesh(skirt, new T.BoxGeometry(span * 2, 2 + tideDrop, 0.5), bank, 0, -2, -gate);
  const sea = mesh(
    water,
    geo,
    underMoon({
      side: T.DoubleSide,
      uniforms: { time, dusk, closeSea, gloom },
      vertexShader: swell,
      fragmentShader: `varying vec3 world,oceanGradient;uniform float time,dusk,closeSea,gloom;
  ${impact}
  ${noise}
  void main(){
    vec2 p=world.xz;
    vec3 v=normalize(cameraPosition-world);
    float d=length(cameraPosition-world);
    vec2 q=vec2(dot(p,vec2(.309017,.951057)),dot(p,vec2(.951057,-.309017)));
    float coast=min(651.09-.32492*(q.y-896.149)-abs(q.x),q.y-896.149);
    float tower=length(q-vec2(0.,1564.1))-64.;
    float s=min(coast,tower);
    float field=fbm(p*.013);
    vec2 u=p*vec2(.28,.67)+time*.22;
    float a=fbm(u+field*4.);
    float b=fbm(u*2.7-time*.4+a*4.);
    float wave=a*.65+b*.35;
    vec3 col=mix(vec3(.018,.16,.27),vec3(.05,.49,.61),wave*.78+field*.25);
    col+=vec3(.04,.18,.14)*exp(-max(s,0.)*.022);
    col+=vec3(.34,.5,.61)*pow(1.-v.y,5.)*wave;
    col+=smoothstep(.65,.85,wave)*.45;
    col+=smoothstep(.76,.93,b)*.6;
    col=mix(col,vec3(.84,.96,1.),smoothstep(.55,.79,wave+exp(-abs(s)*.17)*.37)*.88);
    col=mix(col,mix(vec3(.015,.181,.325),vec3(.114,.403,.52),field)+.101*noise(p*vec2(.051,.167)+field*2.)+.68*exp(-abs(coast)*.035)*(.54+wave),smoothstep(360.,1850.,cameraPosition.y)*.95);
    if(closeSea<.5&&cameraPosition.y<490.){
      vec2 swellUV=vec2(q.x*.108+q.y*.032,q.y*.249+q.x*.037);
      float groundswell=sin(swellUV.y+.63*sin(swellUV.x)+time*1.31+1.83*field);
      float stall=sin(.87*max(coast,0.)+1.86*time+wave*3.4+field*3.);
      float beach=1.-smoothstep(1.,32.,coast);
      float foam=(.61+.36*noise(p*2.13+time*.37))*smoothstep(.51,.96,stall*.72+b*.6)*beach;
      float cap=smoothstep(.64,.87,wave*.63+groundswell*.28+.24*noise(p*.82-time*.37));
      vec3 deep=mix(vec3(.006,.049,.103),vec3(.016,.175,.287),wave+.24*groundswell);
      deep+=vec3(.055,.108,.135)*pow(1.-clamp(v.y,0.,1.),4.);
      deep+=vec3(.03,.12,.12)*beach;
      col=mix(deep,col,.22);
      col=mix(col,vec3(.72,.89,.97),clamp(cap*.83+foam,0.,1.));
      col+=vec3(.61,.84,1.)*smoothstep(.64,.82,b)*(.67+.31*groundswell);
      col=mix(col,vec3(.32,.49,.66),smoothstep(230.,1280.,d)*.49);
    }
    if(tower<176.){
      vec3 open=col;
      float apron=length(vec2(q.x/${(apron.radius + 0.43).toFixed(2)},(q.y-1504.1)/22.65));
      float surf=min(tower,(apron-1.)*21.);
      surf=min(surf,max(abs(q.x)-${apron.stair},1473.35-q.y));
      float shore=abs(surf)+6.2*(a-.5)+.63*(noise(p*3.)-.5);
      float foam=smoothstep(.42,.76,b+exp(-abs(shore)*.9)*.47+.23*(noise(p*6.)-.45));
      vec3 tide=mix(col*vec3(.073,.122,.228),vec3(.9,.97,1.),foam*exp(-abs(shore)*.49));
      vec2 ripple=vec2(noise(u*4.),noise(u*3.1+7.4));
      float shine=smoothstep(.6,.83,b+.25*(ripple.x-.5));
      tide=tide*(.69+.71*ripple.y)+shine*vec3(.18,.27,.34);
      col=mix(tide,col,smoothstep(40.,176.,tower));
      col+=vec3(1.,.78,.45)*smoothstep(.65,.83,b)*smoothstep(4.,24.,-q.x)*(1.-smoothstep(45.,124.,tower));
      // 俯瞰時改畫塔腳的淺灘和一圈白浪，不用近景的深色倒影。
      if(cameraPosition.y>430.){
        vec3 shoal=mix(open,vec3(.13,.55,.60),.62*exp(-max(tower,0.)*.021));
        shoal=mix(shoal,vec3(.86,.96,1.),.8*(1.-smoothstep(1.5,9.,abs(tower-5.-9.*(field-.4)))));
        col=mix(col,shoal,smoothstep(430.,560.,cameraPosition.y));
      }
    }
    if(closeSea>.5){
     vec2 loc=vec2(q.x,${tower.toFixed(3)}-q.y);
     vec2 drift=loc*vec2(.49,.85)+vec2(.15,.41)*time;
     float quayD=min(tower,shoreDistance(loc));
     float pulse=strike(loc,time),age=shoreAge(loc,time);
     float retreat=age*2.56-1.3;
     float ringWave=exp(-abs(quayD-retreat+(a-.48)*1.68)*1.79)*exp(-abs(quayD)*.32)*smoothstep(.04,.48,age)*(1.-smoothstep(1.96,2.565,age));
     float ridge=oceanGradient.z;
     float micro=noise(drift*7.8+wave)-.5;
     vec2 slope=oceanGradient.xy+.21*vec2(micro,noise(drift*11.+a)-.5);
     slope+=.074*vec2(sin(6.3*drift.x+3.*b),cos(12.*drift.y+4.*a));
     vec3 normal=normalize(vec3(-.309017*slope.x+.951057*slope.y,1.,-.951057*slope.x-.309017*slope.y));
     float angle=clamp(dot(normal,v),0.,1.);
     float fresnel=.026+.974*pow(1.-angle,5.);
     float farSea=smoothstep(106.,340.,d);
     float occlusion=1.-smoothstep(0.,32.,quayD);
     vec3 refl=reflect(-v,normal);
     float reflectedSky=smoothstep(-.08,.68,refl.y);
     vec3 skyColor=mix(vec3(.23,.35,.43),vec3(.095,.259,.505),reflectedSky);
     // 日暮的海面映出晚霞，不再維持白天的藍。
     skyColor=mix(skyColor,mix(vec3(.60,.29,.23),vec3(.105,.125,.27),smoothstep(-.2,.5,refl.y)),dusk);
     skyColor=mix(skyColor,vec3(.165,.087,.042),occlusion*smoothstep(.25,.67,b)*.72);
     vec3 deep=mix(vec3(.005,.029,.064),vec3(.013,.118,.156),smoothstep(.15,.82,wave+ridge*.32));
     deep=mix(deep,vec3(.012,.034,.082)+vec3(.03,.045,.07)*wave,dusk*.86);
     col=mix(deep,skyColor*(.5+.42*wave),.15+.85*fresnel);
     col*=.94-.36*occlusion;
     vec3 sun=normalize(vec3(.52,.29,-.82));
     vec3 halfDir=normalize(sun+v);
     float lobe=clamp(dot(halfDir,normal),0.,1.);
     float sparkle=pow(lobe,258.)*1.32+pow(lobe,39.)*.15;
     col+=sparkle*mix(vec3(1.27,.71,.32),vec3(1.62,.64,.27),dusk)*(.07+.93*smoothstep(4.,47.,-loc.x));
     float falloff=exp(-abs(quayD+.9*(a-.46))*.69);
     float bubbles=noise(drift*17.+micro*.31);
     float ribbons=abs(b-.46)*5.+.21*(bubbles-.5);
     float curl=smoothstep(.45,.89,falloff+.35*ridge+.55*(a-.37)+micro*.39);
     float lace=smoothstep(.23,.79,ribbons)*exp(-abs(quayD)*.44);
     float laceEdge=1.-smoothstep(.034,.117,abs(b-.46)+.08*(bubbles-.5));
     float foam=clamp(curl*(.54+.39*pulse)+lace*.27+smoothstep(.47,1.06,ridge)*.68+
                  ringWave*(.28+.74*laceEdge)*smoothstep(.08,.68,bubbles+.16),0.,1.);
     vec3 foamColor=mix(vec3(.39,.54,.63),vec3(.98,.99,1.),bubbles*.72+.19);
     foamColor*=mix(vec3(1.),vec3(1.1,.85,.76),dusk);
     float wake=exp(-abs(quayD-1.2-age*2.08)*.94)*exp(-age*.83);
     vec2 backwash=drift*vec2(2.43,1.8)+vec2(.67*a,age*3.);
     float filament=1.-smoothstep(.007,.106,abs(fbm(backwash+micro*.16)-.53));
     foam=clamp(foam*(.79+.26*bubbles)+wake*(.33+.66*filament)+.24*filament*exp(-abs(quayD)*.39),0.,1.);
     col=mix(col,foamColor,foam);
     // 遠處的海面隨視角映天，接近海平線時漸漸融進霧色。
     float graze=pow(1.-clamp(v.y,0.,1.),7.);
     float chop=smoothstep(.36,.72,wave)*(1.-smoothstep(260.,900.,d)*.7);
     vec3 offing=mix(vec3(.028,.118,.207),vec3(.32,.5,.66),graze*.62)+vec3(.07,.1,.13)*chop;
     vec3 ember=mix(vec3(.034,.048,.098),vec3(.56,.29,.23),graze*(.16+.6*smoothstep(240.,1500.,d)));
     ember+=vec3(.36,.14,.07)*chop*chop*(.3+.7*smoothstep(.45,.75,b));
     col=mix(col,mix(offing,ember,dusk),farSea);
    }
    col*=mix(vec3(1.),vec3(1.15,.68,.60),dusk*(1.-.8*closeSea));
    // 陰天的海是鉛灰色的，浪頭也不那麼白。
    if(gloom>0.)col=mix(col,mix(col,vec3(dot(col,vec3(.24,.66,.1)))*vec3(.82,.97,1.05),.62)*mix(.62,.8,dusk),gloom);
    gl_FragColor=vec4(col,1.);
  }`,
    }),
  );
  // 花海和五境的日照隨方位轉動。偏過兩度多才轉一次，其間影子可以一直沿用。
  let heading = null;
  function bearing(p) {
    const at = Math.atan2(p.x, -p.z);
    if (heading === null || Math.abs(Math.atan2(sin(at - heading), cos(at - heading))) > 0.04) heading = at;
    return heading;
  }
  // 走到另一區時，光、天色和霧從原來的樣子漸漸換過去，不在分界上跳一下。
  let worn = '',
    eased = 1,
    started = 0;
  const look = () => ({ color: new T.Color(), sky: new T.Color(), soil: new T.Color(), mist: new T.Color(), way: new T.Vector3(0, 1, 0), power: 1, fill: 1, env: 1, density: 0, fog: false });
  const from = look(),
    last = look(),
    toward = new T.Vector3();
  function remember() {
    last.color.copy(light.color);
    last.sky.copy(hemi.color);
    last.soil.copy(hemi.groundColor);
    last.way.copy(light.position).sub(light.target.position).normalize();
    Object.assign(last, { power: light.intensity, fill: hemi.intensity, env: scene.environmentIntensity, fog: !!scene.fog });
    if (scene.fog) {
      last.mist.copy(scene.fog.color);
      last.density = scene.fog.density;
    }
  }
  function blend(t) {
    eased = t;
    const k = t * t * (3 - 2 * t),
      mix = T.MathUtils.lerp;
    light.color.lerpColors(from.color, light.color, k);
    hemi.color.lerpColors(from.sky, hemi.color, k);
    hemi.groundColor.lerpColors(from.soil, hemi.groundColor, k);
    light.intensity = mix(from.power, light.intensity, k);
    hemi.intensity = mix(from.fill, hemi.intensity, k);
    scene.environmentIntensity = mix(from.env, scene.environmentIntensity, k);
    if (scene.fog) {
      scene.fog.color.lerpColors(from.mist, scene.fog.color, k);
      scene.fog.density = mix(from.density, scene.fog.density, k);
    }
    // 太陽方向分八步轉過去，每一步重畫一次陰影。
    toward.copy(light.position).sub(light.target.position).normalize();
    toward.lerpVectors(from.way, toward, Math.round(k * 8) / 8).normalize();
    light.position.copy(light.target.position).addScaledVector(toward, 200);
  }
  // 每個地方先回到這套底色，再各自調整。hour：0 白天，1 日暮，2 夜晚。
  let hour = 0,
    high = false;
  const mist = new T.Color();
  function base() {
    const evening = hour > 0;
    light.color.set(evening ? 0xffae68 : 0xffedd4);
    light.intensity = evening ? 2.6 : 2.35;
    hemi.color.set(evening ? 0xb0b8ea : 0xe5f3ff);
    hemi.groundColor.set(evening ? 0x845d69 : 0xc9a47d);
    hemi.intensity = evening ? 0.82 : 1.12;
    scene.environmentIntensity = evening ? 0.38 : 0.77;
    if (scene.fog) {
      scene.fog.color.copy(mist);
      scene.fog.density = 0.00039;
    }
  }
  function set(next, atlas, noon = false) {
    hour = Number(next);
    high = noon && hour === 0;
    dusk.value = +(hour > 0);
    moonlit.value = +(hour === 2);
    mist.set(hour ? 0xda957a : 0xcde0ed);
    scene.fog = atlas ? null : new T.FogExp2(mist, 0.00039);
    base();
  }
  const ray = new T.Vector3(),
    aimed = new T.Vector3(0, 1, 0);
  // 共用天空更新後，讓地面的光和霧跟上。
  const brim = mesh(
    scene,
    new T.RingGeometry(R - 60, 600000, 80).rotateX(-pi / 2),
    new T.MeshBasicMaterial({ fog: false }),
    0,
    -34,
  );
  // 外沿抬高約 0.1 度，蓋住天幕底緣和海平線之間的細縫。
  const edge = brim.geometry.attributes.position;
  for (let i = 0; i < edge.count; i++) if (Math.hypot(edge.getX(i), edge.getZ(i)) > R) edge.setY(i, 1000);
  brim.geometry.computeBoundingSphere();
  // 固定在最遠的深度，否則會被鏡頭的遠裁面切斷，在天邊留下一道黑帶。
  brim.material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n gl_Position.z=gl_Position.w*.99999;',
    );
  };
  // 木境霧濃，樹卻不是每個方向都有。樹幹之間補一圈霧，才不會露出一條條發亮的天空，往上漸漸淡掉。
  const drift = new T.CylinderGeometry(1, 1, 1.3, 32, 10, true).translate(0, 0.45, 0),
    rise = drift.attributes.position;
  drift.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: rise.count }, (_, i) => [1, 1, 1, 1 - T.MathUtils.smoothstep(rise.getY(i), 0.3, 1.1)]).flat(), 4));
  const veil = mesh(scene, drift, new T.MeshBasicMaterial({ fog: false, transparent: true, depthWrite: false, vertexColors: true, side: T.BackSide }));
  veil.frustumCulled = false;
  veil.renderOrder = -1;
  veil.visible = false;
  veil.material.onBeforeCompile = brim.material.onBeforeCompile;
  veil.onBeforeRender = () => {
    if (!scene.fog) return;
    veil.material.color.copy(scene.fog.color);
    veil.material.opacity = T.MathUtils.smoothstep(scene.fog.density, 0.004, 0.0095);
  };
  function follow(id, moving, eye) {
    const L = sky.advance(id, hour, moving, high, open(id) ? weather.cloud : 0);
    // 遠景要化進天邊。森林、火境和土境的霧是當地的，只略微偏向天色。
    // 天坑被風暴蓋住，霧色由 pitDay 決定，不摻外面的天色。
    if (scene.fog && !/^T0[23]$/.test(id)) scene.fog.color.lerp(L.fogColor, hour === 2 ? 0.92 : /^[FW]0[345]$|^T/.test(id) ? 0.2 : 0.7);
    sunAt.value.copy(L.sunDir);
    // 地形盡頭以下原本會露出塔外的天。人在內側時補一圈霧色的地，走近外緣就收起。
    brim.visible = id[0] !== 'M' && id !== 'E01' && Math.hypot(eye.x, eye.z) < R - 260;
    brim.material.color.copy(L.fogColor);
    if (scene.fog) brim.material.color.lerp(scene.fog.color, 0.6);
    const night = hour === 2;
    if (sky.live || night) {
      // 太陽緩緩移動。偏了四分之一度才更新，其間沿用同一張陰影圖。
      ray.copy(L.keyDir);
      if (night && !(L.isMoon && ray.y > 0.12)) ray.set(-0.5, 0.75, 0.4);
      ray.y = Math.max(ray.y, 0.15);
      ray.normalize();
      if (aimed.dot(ray) < 0.99999) aimed.copy(ray);
      const reach = light.position.distanceTo(light.target.position);
      light.position.copy(light.target.position).addScaledVector(aimed, reach);
    }
    if (!night) return;
    light.color.set(0x9fbaff);
    light.intensity *= 0.24 + 0.9 * (L.isMoon ? L.keyIntensity : 0);
    hemi.color.set(0x5d7cc4);
    hemi.groundColor.set(0x3a3f5c);
    hemi.intensity *= 0.62;
    scene.environmentIntensity *= 0.55;
  }
  // 起雲：直射的光變弱變冷，影子淡下去，天光補上來。下雨時遠處多一層水氣。
  let weather = { cloud: 0, rain: 0 };
  const dull = [0xd3dce6, 0xb9b3c4, 0x8ea4d6].map((c) => new T.Color(c)),
    damp = [0xa9b6c1, 0x7d7788, 0x1b2438].map((c) => new T.Color(c));
  function cloudy(id) {
    const { cloud: k, rain } = weather;
    gloom.value = open(id) ? k : 0;
    if (!gloom.value) return;
    light.color.lerp(dull[hour], 0.75 * k);
    light.intensity *= 1 - (hour === 2 ? 0.3 : 0.76) * k;
    hemi.color.lerp(dull[hour], 0.6 * k);
    hemi.groundColor.lerp(dull[hour], 0.35 * k);
    hemi.intensity *= 1 + (hour === 2 ? 0.18 : -0.08) * k;
    scene.environmentIntensity *= 1 - 0.24 * k;
    if (!scene.fog) return;
    scene.fog.color.lerp(damp[hour], 0.45 * k);
    scene.fog.density += 0.0024 * rain;
  }
  // 正午：太陽升到頭頂附近，影子縮短，光更白更亮，天光也跟著強。塔裡和有自己天色的木、火、土三境照舊。
  const white = new T.Color(0xfffcf4),
    zenith = new T.Vector3();
  function overhead(id) {
    if (!high || /^T|^[FW]0[345]$/.test(id)) return;
    zenith.copy(light.position).sub(light.target.position);
    const reach = zenith.length(),
      flat = Math.hypot(zenith.x, zenith.z) || 1,
      // 往正南的方向靠一點，仰角七十度。
      x = zenith.x / flat,
      z = zenith.z / flat + 0.9,
      k = 0.342 / Math.hypot(x, z);
    zenith.set(x * k, 0.94, z * k).multiplyScalar(reach);
    light.position.copy(light.target.position).add(zenith);
    light.color.lerp(white, 0.8);
    light.intensity *= 1.1;
    hemi.color.lerp(white, 0.35);
    hemi.intensity *= 1.12;
    scene.environmentIntensity *= 1.06;
    if (scene.fog) scene.fog.density *= 0.85;
  }
  function aim(p, id) {
      const habitat = id.startsWith('W');
      if (habitat) id = ['F02', 'F01', 'F03', 'F04', 'F05'][Number(id[2]) - 1];
      const dock = id === 'S03' || id === 'S05';
      closeSea.value = +dock;
      sea.visible = id !== 'S02' && id !== 'S04';
      sea.geometry = dock ? swellGrid : geo;
      skirt.visible = dock;
      const detail = ['C01', 'S01', 'S03', 'S05'].includes(id);
      if (/^[FE]/.test(id)) {
        const at = bearing(p),
          dir = new T.Vector3(-120, 84, -69).applyAxisAngle(new T.Vector3(0, 1, 0), -at);
        if (!habitat && ['F01', 'F06', 'F07', 'F08', 'F09'].includes(id))
          dir
            .set(id === 'F01' ? 100 : id === 'F09' ? -110 : -47, 56, -100)
            .applyAxisAngle(new T.Vector3(0, 1, 0), -at);
        if (id === 'F03') dir.set(-72, 142, -86);
        if (habitat)
          dir
            .fromArray(
              id === 'F02'
                ? [92, 69, -111]
                : id === 'F01'
                  ? [-119, 82, -86]
                  : id === 'F03'
                    ? [58, 151, -61]
                    : id === 'F04'
                      ? [104, 34, 42]
                      : [-131, 46, -73],
            )
            .applyAxisAngle(new T.Vector3(0, 1, 0), -at);
        light.target.position.copy(p);
        light.position.copy(p).add(dir);
        light.intensity = dusk.value ? 2.81 : id === 'F03' ? 4.12 : 3.35;
        hemi.intensity = id === 'F03' ? 0.93 : 0.94;
        scene.environmentIntensity = id === 'F03' ? 0.53 : 0.58;
        light.color.set(dusk.value ? 0xffb055 : id === 'F08' || id === 'F09' ? 0xffd7a2 : 0xffe7c9);
        if (scene.fog) {
          scene.fog.density =
            id === 'F03' ? (habitat ? 0.013 : 0.023) : id === 'F05' ? 0.00247 : 0.00145;
          scene.fog.color.set(
            id === 'F05' ? 0xab6842 : id === 'F03' ? 0x657e70 : id === 'F04' ? 0x653a2c : 0xc7deeb,
          );
        }
        if (habitat) {
          const n = ['F02', 'F01', 'F03', 'F04', 'F05'].indexOf(id);
          if (!dusk.value) {
            light.intensity = [4.43, 3.81, 4.72, 2.31, 3.65][n];
            light.color.set([0xffe1a6, 0xfff7da, 0xfff0b7, 0xff8744, 0xffbc7a][n]);
            hemi.color.set([0xc8dcff, 0xd8f6ff, 0xbadecd, 0xe7978b, 0xffe2b2][n]);
            hemi.groundColor.set([0xf9b653, 0x257088, 0x889852, 0xff390c, 0xdc8e53][n]);
            hemi.intensity = [0.97, 1.19, 1.13, 1.39, 1.02][n];
          }
          if (scene.fog) {
            scene.fog.density = [0.0023, 0.00162, 0.026, 0.0081, 0.0051][n];
            scene.fog.color.set([0xffdf9c, 0xaad9ee, 0x8fae9a, 0xa04225, 0xe89d60][n]);
          }
        }
        return;
      }
      if (id === 'shop' || id === 'avenue') {
        // 整座城共享日照方向，過街或反看後門時光源保持連續。
        const v = dusk.value ? new T.Vector3(-176, 56, 80) : new T.Vector3(-120, 165, 86);
        light.target.position.copy(p);
        light.position.copy(p).add(v);
        light.intensity = dusk.value ? 1.97 : 3.84;
        hemi.intensity = dusk.value ? 0.89 : 1.24;
        scene.environmentIntensity = dusk.value ? 0.44 : 0.71;
        return;
      }
      if (id === 'T02' || id === 'T03') {
        const up = new T.Vector3(0, 1, 0);
        // 風暴眼漏下來的天光，偏冷，從冰崖上方斜照進坑裡。
        const low = !!dusk.value;
        light.target.position.set(0, 284, -tower).applyAxisAngle(up, -step);
        light.position
          .copy(light.target.position)
          .add(new T.Vector3(-60, 100, -92).applyAxisAngle(up, -step));
        light.intensity = pitDay.power * (low ? 0.74 : 1);
        light.color.copy(pitDay.tone);
        hemi.color.copy(pitDay.over);
        // 日暮時天光偏暖。
        if (low) (light.color.lerp(mist.set(0xe9b48e), 0.4), hemi.color.lerp(mist.set(0x8d7f92), 0.5));
        hemi.groundColor.copy(pitDay.under);
        hemi.intensity = pitDay.fill;
        scene.environmentIntensity = pitDay.env;
        if (scene.fog) {
          scene.fog.color.copy(pitDay.mist);
          scene.fog.density = pitDay.thick;
        }
        return;
      }
      if (id === 'T04') {
        // 塔裡：高窗斜照下來的光，越往上越亮，底下靠壁燈。
        const high = Math.min(1, Math.max(0, p.y / 330)),
          low = dusk.value;
        light.target.position.copy(p);
        light.position.copy(p).add(new T.Vector3(-88, 170, 96).applyAxisAngle(new T.Vector3(0, 1, 0), -step));
        light.color.set(low ? 0xffa763 : 0xffd9a4);
        light.intensity = (low ? 1.7 : 2.5) + 0.7 * high;
        hemi.color.set(0x9fb2dd);
        hemi.groundColor.set(0x8a6748);
        hemi.intensity = 0.6 + 0.25 * high;
        scene.environmentIntensity = 0.34 + 0.14 * high;
        if (scene.fog) {
          scene.fog.color.set(0x4a3f3d).lerp(new T.Color(0x8d8078), high);
          scene.fog.density = 0.0052;
        }
        return;
      }
      if (id === 'T01' || id === 'S06') {
        const inner = id === 'T01',
          warm = !!dusk.value;
        const up = new T.Vector3(0, 1, 0);
        light.target.position
          .set(0, inner ? 45 : 4, inner ? -tower : -gate + 66)
          .applyAxisAngle(up, -step);
        const ray = inner ? new T.Vector3(-76, 135, 173) : new T.Vector3(67, 76, -211);
        light.position.copy(light.target.position).add(ray.applyAxisAngle(up, -step));
        light.color.set(inner ? 0xffcb89 : warm ? 0xffb567 : 0xffe4b7);
        light.intensity = inner ? 2.72 : warm ? 4.31 : 3.85;
        hemi.color.set(inner ? 0xa2b0d1 : warm ? 0xb5c1fe : 0xe1efff);
        hemi.groundColor.set(inner ? 0x806454 : warm ? 0xc09482 : 0xb79872);
        hemi.intensity = inner ? 0.67 : warm ? 0.98 : 1.3;
        scene.environmentIntensity = inner ? 0.32 : warm ? 0.54 : 0.76;
        if (scene.fog) {
          scene.fog.color.set(inner ? 0x302931 : warm ? 0xe3a493 : 0xcadfeb);
          scene.fog.density = inner ? 0.00195 : 0.00085;
        }
        return;
      }
      if (['C02', 'S02', 'S04'].includes(id)) {
        const timber = id === 'C02',
          far = id === 'S04',
          twilight = dusk.value > 0;
        const offset = timber ? step * 2 : step;
        if (scene.fog) scene.fog.density = timber ? 0.0043 : far ? 0.00095 : 0.00067;
        light.color.set(twilight ? 0xffb561 : 0xffe7c4);
        light.intensity = twilight ? 4.26 : timber ? 3.91 : 4.15;
        hemi.color.set(twilight ? 0xadc1fa : 0xd6e9ff);
        hemi.groundColor.set(twilight ? 0xa87466 : 0xd5b28d);
        hemi.intensity = twilight ? 0.83 : 1.29;
        scene.environmentIntensity = twilight ? 0.49 : 0.75;
        const at = far
          ? new T.Vector3(0, 171, -tower)
          : new T.Vector3(0, 0, timber ? -gate + 18 : -gate - 6);
        light.target.position.copy(at.applyAxisAngle(new T.Vector3(0, 1, 0), -offset));
        const dir = twilight
          ? new T.Vector3(-1, 0.21, 0.31)
          : new T.Vector3(timber ? 1.16 : 1, timber ? 1.38 : 0.92, timber ? 0.63 : 0.45);
        light.position.copy(light.target.position).add(
          dir
            .normalize()
            .multiplyScalar(far ? 780 : 165)
            .applyAxisAngle(new T.Vector3(0, 1, 0), -offset),
        );
        return;
      }
      if (scene.fog)
        scene.fog.density = /^F/.test(id)
          ? 0.0016
          : id === 'C01'
            ? 0.00324
            : id === 'S01'
              ? 0.000315
              : detail
                ? 0.00192
                : 0.00039;
      if (!dusk.value) {
        light.intensity = detail ? (id === 'S01' ? 4.27 : 4.08) : 2.35;
        hemi.intensity = id === 'S01' ? 1.28 : 1.16;
        scene.environmentIntensity = detail ? 0.72 : 0.77;
        light.color.set(detail ? 0xffdfae : 0xffedd4);
      }
      light.target.position.copy(p);
      if (detail && !dusk.value) {
        const a = id === 'C01' ? 0 : step;
        const aim = id === 'C01' ? 9 : id === 'S01' ? 36 : 77;
        light.target.position.add(
          new T.Vector3(sin(a) * aim, id === 'S03' || id === 'S05' ? 14 : 0, -cos(a) * aim),
        );
        const offset = new T.Vector3(
          id === 'S01' ? -97 : id === 'C01' ? -129 : -154,
          id === 'S03' || id === 'S05' ? 76 : id === 'C01' ? 157 : 197,
          id === 'S01' ? 118 : id === 'C01' ? 93 : 78,
        ).applyAxisAngle(new T.Vector3(0, 1, 0), -a);
        light.position.copy(light.target.position).add(offset);
        return;
      }
      light.position
        .copy(p)
        .add(dusk.value ? new T.Vector3(-176, 56, 80) : new T.Vector3(-120, 165, 86));
  }
  return {
    dome: sky.sky.group,
    sky,
    sea,
    set,
    // place 是鏡頭所在的地方。逛店和漫步時 id 只說明取景方式。
    // roamed 表示這個地方是自己走過來的，光和霧在途中漸漸換過去。還在換時回傳 true。
    focus(p, id, place = id, moving = false, roamed = false) {
      if (place !== worn) {
        eased = roamed && worn && last.fog === !!scene.fog ? 0 : 1;
        if (!roamed) heading = null;
        started = performance.now();
        Object.assign(from, last, { color: last.color.clone(), sky: last.sky.clone(), soil: last.soil.clone(), mist: last.mist.clone(), way: last.way.clone() });
        worn = place;
      }
      base();
      aim(p, id);
      overhead(place);
      follow(place, moving, p);
      cloudy(place);
      // 木境的濃霧是為林間入口調的。自己走過去時多半從林外看，照用會吞掉整片樹林。
      if (roamed && scene.fog) scene.fog.density = Math.min(scene.fog.density, 0.0105);
      veil.visible = !!scene.fog && /^[FW]03$/.test(place);
      veil.position.copy(p);
      veil.scale.setScalar(900);
      if (eased < 1) blend(Math.min(1, (performance.now() - started) / 1800));
      remember();
      return eased < 1;
    },
    sun: light,
    // 目前的雲量和雨勢，由 rain.js 給。
    set weather(v) {
      weather = v;
    },
  };
}
