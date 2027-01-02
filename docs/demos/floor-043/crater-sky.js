// 天坑的天空：第 44 層的鋼鐵底盤壓在頭頂，塔側的鉚接鋼柱穿過雲層頂上去，風暴在底盤底下打轉。
// 底盤的標高、鋼樑間距和 spire.js 的外觀一致。岩漿的熱氣和冰崖的冷氣絞出這場風暴，沒有魔法。
// 座標以廳心為原點，x 向右，z 朝塔門，y 從坑底算起。
import { T, sin, cos, tau } from './kit.js';
import { H, center, step } from './layout.js';
import { pitDay, underMoon } from './sky.js';
import { plain, rock, rockTexture } from './crater-rock.js';
import { LEVEL } from './crater-plan.js';

const { min, max, exp, hypot, sqrt } = Math;
const UP = new T.Vector3(0, 1, 0);
const F = (x) => x.toFixed(4);
// 底盤離坑底多高。天光從西北斜照下來，底盤到那一側為止，EDGE 是邊緣離廳心多遠。
export const PLATE = H - LEVEL;
const SUN = new T.Vector3(-60, 100, -92).normalize(),
  flat = hypot(SUN.x, SUN.z),
  out = [SUN.x / flat, SUN.z / flat],
  EDGE = 84;
// 雷從哪裡劈下來：最靠近東南金脈的一根大樑。
export const spark = [26, PLATE - 8, 24.5];
// 風暴眼張開多少。戈爾貢時雲壓得最低，第三形態整個撕開。
export const rifts = { idle: 0.6, gorgon: 0.16, black: 0.1, seraphina: 0.42, pale: 0.34, azrael: 1, over: 1 };

// 鋼柱從哪裡插進岩壁：左右兩根主柱，和一圈較細的束帶。
export const footings = [[-28, 52], [28, 52], ...[3, 5, 7, 9, 11, 13].map((i) => [Math.sin((i * tau) / 16) * 58.6, Math.cos((i * tau) / 16) * 58.6])];

export function createSky({ root, heap, cube, settle, rand, now, mood }) {
  const rr = (a, b) => a + (b - a) * rand(),
    pick = (l) => l[(rand() * l.length) | 0];
  const calm = { value: 0 },
    burst = { value: 0 },
    zap = { value: new T.Vector2() },
    veil = { value: new T.Vector3(1, 1, 1) },
    rift = { value: rifts.idle },
    spin = { value: 0 },
    tolls = { value: new T.Vector4(99, 99, 99, 99) },
    tex = { value: rockTexture() };

  // ---- 鋼 ----
  // 底盤背著天，只吃坑裡反上來的光，和邊緣斜射進來的天光。
  const steel = rock({
    rough: 0.66,
    metal: 0.35,
    bump: 0.8,
    scale: 0.32,
    wear: 0.55,
    wearC: 0x6d4a34,
    wearR: 0.05,
    crack: 0.35,
    bevel: 0.05,
    uniforms: { mood, burst, calm, rift, zap },
    pars: `uniform vec2 mood,zap;uniform float burst,calm,rift;`,
    more: `{vec2 dw=vW.xz-vec2(${F(center[0])},${F(center[2])}),q=vec2(dw.x*${F(cos(step))}+dw.y*${F(sin(step))},-dw.x*${F(sin(step))}+dw.y*${F(cos(step))});
float up=vW.y-${F(LEVEL)},far=length(q),rim=${F(EDGE)}-dot(q,vec2(${F(out[0])},${F(out[1])}));
vec3 nw=normalize((vec4(normal,0.)*viewMatrix).xyz);float down=max(0.,-nw.y);
// 鏽水順著鋼面往下流。
float run=texture2D(rockT,vec2(vU.x*.11+vK.x,vU.y*.012)).b;diffuseColor.rgb*=.62+.7*run;
float near=exp(-far*far/7200.);
vec3 pit=vec3(.050,.058,.070)+mood.x*vec3(.21,.058,.014)+mood.y*vec3(.060,.088,.115);
// 樑的下緣吃到光，樑與樑之間的鋼板退在暗處。
float sunk=1.-.72*smoothstep(${F(PLATE)}-7.,${F(PLATE)}-1.,up);diffuseColor.rgb*=sunk;
totalEmissiveRadiance+=diffuseColor.rgb*pit*near*(.18+down)*1.7*smoothstep(-30.,60.,up);
// 天光貼著底盤的斷口斜射進來，樑的側面先亮。
vec3 sunW=${`vec3(${[SUN.clone().applyAxisAngle(UP, -step)].flatMap((v) => v.toArray()).map(F).join(',')})`};
float side=max(0.,dot(nw,normalize(vec3(sunW.x,.05,sunW.z))));
totalEmissiveRadiance+=diffuseColor.rgb*vec3(.80,.90,1.02)*(side*1.5+down*.35)*exp(-max(rim,0.)/(26.+40.*calm))*smoothstep(50.,88.,up)*max(.03,1.45*rift-.18);
totalEmissiveRadiance+=diffuseColor.rgb*vec3(.8,.95,1.35)*burst*2.4*exp(-length(q-zap)/46.);}`,
  });
  const dark = [0x3b2c22, 0x32251d, 0x443226, 0x2c2320],
    warm = [0x63442f, 0x573a29, 0x6d4d37];

  // ---- 第 44 層的底盤 ----
  // 兩個方向的工字樑，格距和塔外看到的一樣。每一塊鋼板在邊緣斷得長短不一。
  {
    const long = 480,
      start = (u) => (EDGE - out[0] * u) / out[1],
      list = [];
    for (let j = -37; j < 37; j++) {
      const u = (j + 0.5) * 13,
        v0 = max(-long, start(u) + rr(-3, 9));
      list.push([pick(dark), [u, PLATE + 0.6 + rr(0, 0.5), (v0 + long) / 2], [12.9, 1.2, long - v0], 0, 0, 0]);
    }
    const beam = (big, along, at, from, to) => {
      const l = to - from,
        mid = (from + to) / 2,
        put = (y, w, h) => list.push([pick(warm), along ? [at, PLATE + y, mid] : [mid, PLATE + y, at], along ? [w, h, l] : [l, h, w], 0, 0, 0]);
      const k = big ? 1 : 0.62;
      put(-3.4 * k, 1.5 * k, 6.8 * k);
      put(-6.8 * k, 5.1 * k, 0.9 * k);
      put(-0.4, 5.5 * k, 1);
    };
    for (let j = -18; j <= 18; j++) beam(j % 2 === 0, true, j * 26, max(-long, start(j * 26) - rr(1, 8)), long);
    for (let k = -8; k <= 19; k++) {
      const v = k * 24.5;
      beam(k % 2 === 0, false, v, max(-long, (EDGE - out[1] * v) / out[0] - rr(0, 7)), long);
    }
    // 樑和樑之間的斜撐，只做頭頂看得清楚的一圈。
    for (let j = -5; j < 5; j++)
      for (let k = -4; k < 5; k++) {
        const u = (j + 0.5) * 26,
          v = (k + 0.5) * 24.5;
        if (hypot(u, v) > 128 || out[0] * u + out[1] * v > EDGE - 16) continue;
        list.push([pick(warm), [u, PLATE - 2.6, v], [0.8, 1.3, 33], (j + k) % 2 ? 0.815 : -0.815, 0, 0]);
      }
    // 吊著的檢修管線。
    for (const [u, w] of [[-7, 1.5], [9, 1.1], [11.4, 0.7]]) list.push([0x4a3a30, [u, PLATE - 6.2, 115], [w, w, 330], 0, 0, 0]);
    heap(cube, steel, list, false).receiveShadow = false;
    // 樑交叉處的大鉚釘。
    const studs = [];
    for (let j = -5; j <= 5; j++)
      for (let k = -4; k <= 5; k++) {
        const u = j * 26,
          v = k * 24.5;
        if (hypot(u, v) > 120 || out[0] * u + out[1] * v > EDGE - 2) continue;
        for (const [a, b] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) studs.push([0x8a6546, [u + a, PLATE - (j % 2 ? 4.7 : 7.3), v + b], [0.62, 0.5, 0.62]]);
      }
    heap(plain(new T.IcosahedronGeometry(1, 1)), steel, studs, false).receiveShadow = false;
  }

  // ---- 塔側的鋼柱 ----
  // 大門兩側各一根主柱，從坑沿直抵底盤。外牆上較細的束帶也穿過塔頂，兩根在岩漿頂上來時折斷了。
  const posts = [];
  {
    const list = [],
      studs = [];
    const post = (u, v, w, d, lo, hi, tilt = 0) => {
      const a = Math.atan2(u, v),
        put = (y, sx, sy, sz, c = pick(warm), off = 0) => {
          const drop = tilt * (y - (tilt > 0 ? lo : hi));
          list.push([c, [u + sin(a) * (off + drop), y, v + cos(a) * (off + drop)], [sx, sy, sz], a, tilt * 0.9, 0]);
        };
      put((lo + hi) / 2, w * 0.62, hi - lo, d);
      for (const s of [-1, 1]) {
        const x = u + cos(a) * s * w * 0.42,
          z = v - sin(a) * s * w * 0.42,
          drop = tilt * ((lo + hi) / 2 - (tilt > 0 ? lo : hi));
        list.push([pick(warm), [x + sin(a) * drop, (lo + hi) / 2, z + cos(a) * drop], [w * 0.2, hi - lo, d * 1.35], a, tilt * 0.9, 0]);
      }
      for (let y = Math.ceil((lo + 3) / 7) * 7; y < hi - 2; y += 7) {
        put(y, w * 1.14, 1.5, d * 1.6, pick(dark));
        for (const s of [-1, 0, 1]) {
          const drop = tilt * (y - (tilt > 0 ? lo : hi)),
            r = -d * 0.82 + drop;
          studs.push([0x8a6546, [u + cos(a) * s * w * 0.4 + sin(a) * r, y, v - sin(a) * s * w * 0.4 + cos(a) * r], [0.3, 0.3, 0.3]]);
        }
      }
      // 頂在底盤上的承座：層層外擴，加兩根斜撐。
      if (hi > PLATE - 9)
        for (const [y, k, h] of [[PLATE - 13, 1.35, 3], [PLATE - 10.4, 1.8, 2.4], [PLATE - 7.6, 2.4, 3.4]]) put(y, w * k, h, d * (0.6 + k), pick(warm));
      if (hi > PLATE - 9)
        for (const s of [-1, 1]) list.push([pick(warm), [u + cos(a) * s * w * 1.9, PLATE - 13.5, v - sin(a) * s * w * 1.9], [w * 0.24, 15, d * 0.5], a, 0, s * 0.62]);
      posts.push([u - sin(a) * d * 0.8, v - cos(a) * d * 0.8, lo, hi]);
    };
    const top = PLATE - 6.5;
    for (const s of [-1, 1]) post(s * 28, 52, 5.6, 3.6, -6, top);
    for (const i of [3, 7, 9, 13]) {
      const a = (i * tau) / 16;
      post(sin(a) * 58.6, cos(a) * 58.6, 3, 2.1, -6, top);
    }
    for (const [i, stub, hang] of [[5, 47, 70], [11, 58, 63]]) {
      const a = (i * tau) / 16,
        u = sin(a) * 58.6,
        v = cos(a) * 58.6;
      post(u, v, 3, 2.1, -6, stub, 0.05);
      post(u, v, 3, 2.1, hang, top, -0.09);
    }
    heap(cube, steel, list).receiveShadow = true;
    heap(plain(new T.IcosahedronGeometry(1, 1)), steel, studs, false);
  }

  // ---- 垂下來的鐵鏈 ----
  // 從底盤一路垂到雲層底下，看得出底盤有多高。
  {
    const links = [];
    for (const [u, v, l, block] of [[-39, 12, 46, 1], [-13, 37, 38, 0], [39, -12, 50, 1], [13, -49, 34, 0], [52, 37, 42, 1], [-52, -12.2, 30, 0], [0, 61, 48, 1]]) {
      const n = Math.round(l / 1.7);
      for (let i = 0; i < n; i++) links.push([pick(dark), [u + 0.5 * sin(i * 0.11 + u), PLATE - 7 - i * 1.7, v + 0.5 * cos(i * 0.09 + v)], [0.62, 2.1, 0.2], (i % 2) * 1.57 + u, 0, 0.03 * sin(i)]);
      if (block) links.push([0x5b4030, [u + 0.5 * sin(n * 0.11 + u), PLATE - 8.6 - n * 1.7, v + 0.5 * cos(n * 0.09 + v)], [2.4, 3.6, 1.5], u, 0, 0.05]);
    }
    heap(cube, steel, links, false);
  }

  // ---- 遠處的天 ----
  const storm = new T.Mesh(
    new T.SphereGeometry(420, 48, 32),
    underMoon({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { spin, burst, veil, calm, haze: { value: pitDay.mist }, rockT: tex },
      vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform sampler2D rockT;uniform float spin,burst,calm;uniform vec3 veil,haze;varying vec3 p;
void main(){vec3 d=normalize(p),c0=normalize(vec3(-.44,.60,-.67)),X=normalize(cross(c0,vec3(0.,0.,1.))),Z=cross(X,c0);
float z=dot(d,c0);vec2 e=vec2(dot(d,X),dot(d,Z))/max(z+1.02,.03)*1.154;float r=length(e),a=atan(e.y,e.x),sw=a+2.6*log(r+.05)-spin*.4;
vec2 w=vec2(cos(sw),sin(sw))*r;
float k=texture2D(rockT,w*.42).b*.55+texture2D(rockT,w*1.3+.3).b*.3+texture2D(rockT,w*3.7+.7).b*.15,k2=texture2D(rockT,w*.42+vec2(.012,.006)).b*.55+texture2D(rockT,w*1.3+.3+vec2(.022,.012)).b*.3+texture2D(rockT,w*3.7+.7+vec2(.03,.02)).b*.15;
float band=.5+.5*sin(a*2.+5.2*log(r+.05)-spin*.8+k*3.);
// 眼的附近旋紋會拉成直邊，淡成一片光霧，細節交給前面的雲層。
float fine0=smoothstep(.16,.62,r);k=mix(.52,k,fine0);k2=mix(.47,k2,fine0);band=mix(.6,band,fine0);
float lit=clamp((k-k2)*5.+.5,0.,1.);
vec3 c=mix(vec3(.030,.038,.052),vec3(.33,.375,.43),smoothstep(.30,.78,k*.6+band*.36))*(.4+1.05*lit);
c*=mix(1.9,.42,smoothstep(.05,.75,r));
float eye=smoothstep(.34,.04,r);
c=mix(c,vec3(1.02,1.10,1.20),eye);c+=vec3(.72,.82,.95)*exp(-r*8.)*.3;
c+=vec3(.42,.40,.36)*exp(-abs(d.y)*7.)*.3;
float vein=pow(texture2D(rockT,w*.7+vec2(burst*.13,.2)).a,2.);c+=vec3(.7,.85,1.25)*burst*(.25+2.6*vein)*smoothstep(1.2,.2,r);
c*=veil;
// 地平線上只剩霧色，底盤的盡頭才會融進去。
c=mix(c,haze*(1.+.35*lit),smoothstep(.66,.22,d.y)*(1.-eye));
// 風暴散了以後的晴空：越靠近太陽越亮，高處留幾縷被吹散的卷雲。
float wisp=smoothstep(.52,.80,texture2D(rockT,vec2(a*.35+r*.6,r*.42)).b);
vec3 fine=mix(vec3(.060,.150,.330),vec3(.250,.320,.390),exp(-max(d.y,0.)*3.4))+vec3(.20,.21,.22)*wisp*.7+vec3(.42,.32,.19)*exp(-r*4.4)+vec3(1.3,1.1,.8)*smoothstep(.13,.02,r);
fine=mix(fine,vec3(.061,.084,.117),smoothstep(.34,.12,d.y)*smoothstep(.35,-.25,z));
gl_FragColor=vec4(mix(c,fine,calm),1.);}`,
    }),
  );
  // 排在不透明的東西後面畫，被擋住的地方就不用算。
  storm.renderOrder = 9;
  storm.frustumCulled = false;
  root.add(storm);

  // ---- 雲層 ----
  // 兩片雲夾在坑沿和底盤之間，繞著風暴眼轉。眼的位置正對天光斜射進來的方向，光柱才落得到坑底。
  const deck = (high, rise, seed, order) => {
    const at = [(-60 / 100) * high, (-92 / 100) * high],
      g = new T.RingGeometry(0.004, 1, 96, 26).rotateX(-Math.PI / 2),
      m = new T.Mesh(
        g,
        underMoon({
          side: T.DoubleSide,
          transparent: true,
          depthWrite: false,
          uniforms: { spin, burst, veil, calm, rift, mood, zap, rockT: tex },
          vertexShader: `uniform float rift;varying vec2 q;varying vec3 P;varying float R;void main(){float r=length(position.xz);R=mix(${F(high * 0.2)},${F(high * 1.3)},rift);
q=position.xz/max(r,1e-4)*pow(r,1.7)*340.;float d=length(q);
P=vec3(q.x+${F(at[0])},${F(high)}+${F(rise)}*exp(-pow(d/(R+16.),2.)),q.y+${F(at[1])});gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.);}`,
          fragmentShader: `uniform sampler2D rockT;uniform float spin,burst,calm,rift;uniform vec2 mood,zap;uniform vec3 veil;varying vec2 q;varying vec3 P;varying float R;
float fold(vec2 w){return texture2D(rockT,w*.0046+${F(seed)}).b*.50+texture2D(rockT,w*.0148+.3).b*.31+texture2D(rockT,w*.047+.7).b*.19;}
void main(){float d=length(q),turn=1.75*log(d+9.)-spin*${F(1.5 - seed)};
mat2 M=mat2(cos(turn),-sin(turn),sin(turn),cos(turn));vec2 w=M*q,n=M*(q/max(d,.01));
float k=fold(w),lit=clamp((fold(w-n*7.)-k)*3.4+.5,0.,1.);
// 眼的邊緣被扯成一縷一縷。
float torn=d+(k-.5)*(34.+.9*R)+(texture2D(rockT,vec2(turn*.31,d*.006)).b-.5)*R*.5;
float body=smoothstep(R*.72,R*1.16,torn),dens=smoothstep(.34,.58,k+.16*(1.-rift));
float o=body*mix(dens,1.,clamp(1.12-1.35*rift,0.,1.))*(1.-smoothstep(200.,325.,d))*(1.-.97*calm);
if(o<.004)discard;
float pit=dot(P.xz,P.xz),g=exp(-pit/7800.),low=1.-smoothstep(.36,.62,k);
vec3 c=mix(vec3(.010,.012,.016),vec3(.085,.098,.118),lit*(.35+.65*dens))*(.55+.6*rift);
// 眼的內緣吃滿天光。
c+=vec3(.74,.83,.94)*exp(-max(0.,torn-R*.8)/(7.+13.*rift))*(.25+.75*lit)*.62;
// 岩漿從底下映上來，只有垂得低的雲肚子才紅。
c+=mood.x*(1.-.62*rift)*vec3(.40,.070,.010)*g*(.05+.9*pow(lit,2.6)*dens);
c+=mood.y*(1.-.55*rift)*vec3(.17,.25,.33)*g*(.12+.88*lit*lit)*.6;
float vein=pow(texture2D(rockT,w*.011+burst*.05).a,2.);
c+=vec3(.70,.85,1.25)*burst*(.20+2.3*vein)*exp(-length(P.xz-zap)/70.);
gl_FragColor=vec4(c*veil,o);}`,
        }),
      );
    m.renderOrder = order;
    m.frustumCulled = false;
    root.add(m);
    return m;
  };
  const decks = [deck(84, 6, 0.41, 1), deck(63, 15, 0.13, 2)];

  // ---- 天光 ----
  // 順著風暴眼的方向斜照下來。
  const beam = new T.Mesh(
    new T.CylinderGeometry(20, 24, 130, 48, 1, true).translate(0, 65, 0),
    underMoon({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      uniforms: { now, power: { value: 1 }, tone: { value: new T.Color(0.74, 0.84, 0.95) }, rockT: tex },
      vertexShader: 'varying vec2 u;varying vec3 n,v;void main(){u=uv;n=normalMatrix*normal;vec4 q=modelViewMatrix*vec4(position,1.);v=-q.xyz;gl_Position=projectionMatrix*q;}',
      fragmentShader:
        'uniform float now,power;uniform vec3 tone;uniform sampler2D rockT;varying vec2 u;varying vec3 n,v;void main(){float f=pow(abs(dot(normalize(n),normalize(v))),2.4),s=texture2D(rockT,vec2(u.x*2.,u.y*.12-now*.006)).b;gl_FragColor=vec4(tone*f*(.3+1.1*s)*smoothstep(-.004,.2,u.y)*smoothstep(1.,.45,u.y)*.075*power,1.);}',
    }),
  );
  beam.quaternion.setFromUnitVectors(UP, SUN);
  beam.renderOrder = 4;
  beam.frustumCulled = false;
  root.add(beam);
  // 天空和冰崖都很亮，單靠疊加發亮看不出那道光。打贏以後換成有份量的一束，落在地上成一塊光。
  // 太陽在冰崖後面，光要落在離門二十來公尺的地上才越得過崖頂。
  const spot = [0, -25],
    // 光從哪根鐵柱旁邊擦過。
    graze = posts
      .filter((p) => p[3] > PLATE - 9)
      .map((p) => [Math.abs((p[0] - spot[0]) * SUN.z - (p[1] - spot[1]) * SUN.x), p])
      .filter(([, p]) => (p[0] - spot[0]) * SUN.x + (p[1] - spot[1]) * SUN.z > 0)
      .sort((a, b) => a[0] - b[0])[0][1];
  const shaft = new T.Mesh(
    new T.CylinderGeometry(6.2, 7, 150, 40, 1, true).translate(0, 75, 0).applyQuaternion(beam.quaternion).translate(spot[0], 0, spot[1]),
    underMoon({
      transparent: true,
      depthWrite: false,
      uniforms: { now, calm, rockT: tex },
      vertexShader: 'varying vec2 u;varying vec3 n,v,p;void main(){u=uv;p=position;n=normalMatrix*normal;vec4 q=modelViewMatrix*vec4(position,1.);v=-q.xyz;gl_Position=projectionMatrix*q;}',
      fragmentShader: `uniform float now,calm;uniform sampler2D rockT;varying vec2 u;varying vec3 n,v,p;
void main(){float f=abs(dot(normalize(n),normalize(v))),h=u.y*150.;
// 一縷一縷的光，裡面慢慢飄著塵。
float a=texture2D(rockT,vec2(u.x*3.+now*.0015,.37)).b,b=texture2D(rockT,vec2(u.x*9.-now*.001,.71)).b,s=texture2D(rockT,vec2(u.x*3.,h*.02-now*.004)).b;
float ray=.62+.75*smoothstep(.36,.66,a)*(.55+.45*smoothstep(.35,.65,b));
float o=smoothstep(.0,.42,f)*ray*(.8+.4*s)*smoothstep(0.,2.,h)*(1.-smoothstep(70.,142.,h))*calm*.62;
// 擦過鐵柱的地方淡掉，不留切痕。
o*=smoothstep(2.,11.,length(p.xz-vec2(${graze[0].toFixed(2)},${graze[1].toFixed(2)})));
gl_FragColor=vec4(vec3(1.08,.87,.60)*(1.05+.45*exp(-h/22.)),min(o,.86));}`,
    }),
  );
  shaft.renderOrder = 10;
  shaft.frustumCulled = false;
  root.add(shaft);
  const pool = new T.Mesh(
    new T.CircleGeometry(1, 48).rotateX(-Math.PI / 2),
    underMoon({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { calm, rockT: tex },
      vertexShader: 'varying vec2 q;void main(){q=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'uniform float calm;uniform sampler2D rockT;varying vec2 q;void main(){float d=length(q),s=texture2D(rockT,q*.35+.2).b;gl_FragColor=vec4(vec3(1.,.76,.46)*(smoothstep(1.,.78,d)*(.55+.7*s))*calm*.55,1.);}',
    }),
  );
  pool.position.set(spot[0], 0.17, spot[1]);
  pool.scale.set(8, 1, 9.4);
  pool.renderOrder = 5;
  root.add(pool);

  // ---- 飄下來的東西 ----
  // grit 是鐘聲震落的鐵鏽，順著鋼樑一排一排落；snow 是第二形態的冰屑。
  const fall = (list, vertex, color, uniforms) => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(Float32Array.from(list.flatMap((o) => o.slice(0, 3))), 3));
    g.setAttribute('kind', new T.BufferAttribute(Float32Array.from(list.flatMap((o) => o.slice(3, 5))), 2));
    const m = new T.Points(
      g,
      underMoon({
        transparent: true,
        depthWrite: false,
        uniforms,
        vertexShader: vertex,
        fragmentShader: `varying float k;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(${color},smoothstep(.5,.15,d)*k);}`,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 5;
    m.visible = false;
    root.add(m);
    return m;
  };
  const rust = [],
    pin = new T.Object3D();
  for (let n = 0; n < 4; n++)
    for (let i = 0; i < 620; i++) {
      // 每一聲鐘震落四道樑上的鏽：兩道縱的、兩道橫的。
      const line = i % 4,
        s = rr(-46, 46),
        off = ([-26, 26, 0, -13][n] + (line % 2 ? 26 : 0)) * 0.9 + rr(-0.5, 0.5);
      rust.push([line < 2 ? off : s, rr(0, 1), line < 2 ? s : off, n, rand()]);
    }
  const grit = fall(
    rust,
    `attribute vec2 kind;uniform vec4 tolls;varying float k;void main(){int i=int(kind.x+.5);float age=(i==0?tolls.x:i==1?tolls.y:i==2?tolls.z:tolls.w)-kind.y*.9;
vec3 p=position;float t=max(age,0.),h=t<1.3?4.6*t*t:7.77+(t-1.3)*(11.+5.*kind.y);p.y=${F(PLATE - 7)}-h;p.x+=sin(t*1.7+kind.y*40.)*.05*h*.2;p.z+=cos(t*1.3+kind.y*31.)*.05*h*.2;
vec4 q=modelViewMatrix*vec4(p,1.);k=step(.001,age)*smoothstep(-.2,1.5,p.y)*smoothstep(.6,2.5,-q.z)*.85;gl_PointSize=min(11.,(.12+.30*kind.y*kind.y)*900./-q.z);gl_Position=projectionMatrix*q;}`,
    'vec3(.30,.19,.12)',
    { tolls },
  );
  // 鏽塵細得看不出顆粒，一整片像簾子一樣從樑下垂落。
  const sheets = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).translate(0, -0.5, 0),
    underMoon({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: { tolls, rockT: tex },
      vertexShader: `uniform vec4 tolls;varying vec2 u;varying float age,s;void main(){int i=int(instanceColor.x+.5);age=i==0?tolls.x:i==1?tolls.y:i==2?tolls.z:tolls.w;s=instanceColor.y;u=vec2(position.x,-position.y);gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform sampler2D rockT;varying vec2 u;varying float age,s;void main(){float drop=u.y*${F(PLATE - 10)},head=age*(11.+4.*age),x=u.x*2.6+s;
float n=texture2D(rockT,vec2(x,drop*.006-age*.10+s)).b,thin=texture2D(rockT,vec2(x*3.1,drop*.012-age*.17+s)).b;
float strand=smoothstep(.47,.74,n*.6+thin*.4+.10*sin(x*9.)),front=smoothstep(head,head*.55,drop+14.*n),tail=smoothstep(age*14.-50.,age*14.-14.,drop+8.);
float a=strand*front*tail*smoothstep(.5,.36,abs(u.x))*smoothstep(1.,.55,u.y)*smoothstep(9.,4.5,age)*step(.01,age);if(a<.004)discard;
gl_FragColor=vec4(mix(vec3(.120,.074,.046),vec3(.215,.150,.105),thin),a*.55);}`,
    }),
    16,
  );
  for (let i = 0; i < 16; i++) {
    const n = i >> 2,
      line = i % 4,
      off = [-26, 26, 0, -52][n] + (line % 2 ? 24.5 : 0);
    pin.position.set(line < 2 ? off : 0, PLATE - 7.4, line < 2 ? 0 : off * 0.94);
    pin.rotation.set(0, line < 2 ? Math.PI / 2 : 0, 0);
    pin.scale.set(110, PLATE - 10, 1);
    pin.updateMatrix();
    sheets.setMatrixAt(i, pin.matrix);
    sheets.setColorAt(i, new T.Color(n, rand(), 0));
  }
  sheets.frustumCulled = sheets.visible = false;
  sheets.renderOrder = 3;
  root.add(sheets);
  const cold = { value: 0 },
    flakes = Array.from({ length: 900 }, () => {
      const a = rand() * tau,
        r = 46 * sqrt(rand());
      return [sin(a) * r, rr(0, 44), cos(a) * r, 0, rand()];
    }),
    snow = fall(
      flakes,
      `attribute vec2 kind;uniform float now,cold;varying float k;void main(){vec3 p=position;float s=kind.y;p.y=mod(p.y-now*(1.1+1.5*s),44.);float a=now*(.10+.12*s)+p.y*.05;p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;p.x+=.5*sin(now*.9+s*50.);
vec4 q=modelViewMatrix*vec4(p,1.);k=cold*smoothstep(0.,1.,p.y)*smoothstep(44.,34.,p.y)*smoothstep(.8,2.4,-q.z)*(.35+.6*s);gl_PointSize=min(7.,(.035+.05*s)*900./-q.z);gl_Position=projectionMatrix*q;}`,
      'vec3(.78,.86,.94)',
      { now, cold },
    );

  // ---- 閃電 ----
  // 一道一道的折線。strike 換上新的一組，亮多久由呼叫的人決定。
  const A = new T.Vector3(),
    B = new T.Vector3(),
    pen = new T.Object3D();
  function zigzag(list, from, to, n, wide, depth = 0, room = 90) {
    A.set(...from);
    const jag = hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / n;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      B.set(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t);
      if (i < n) B.add({ x: (Math.random() - 0.5) * jag * 1.5, y: (Math.random() - 0.5) * jag * 0.5, z: (Math.random() - 0.5) * jag * 1.5 });
      if (list.length < room) list.push([A.clone(), B.clone(), wide]);
      const next = B.clone();
      if (depth && Math.random() < 0.4) zigzag(list, B.toArray(), [B.x + (Math.random() - 0.5) * 16, B.y - 6 * Math.random() - 3, B.z + (Math.random() - 0.5) * 16], 5, wide * 0.42, 0, room);
      A.copy(next);
      B.copy(next);
    }
    return list;
  }
  function bolts(room) {
    const m = settle(new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: new T.Color(9, 11, 15), toneMapped: false }), room), false);
    m.receiveShadow = false;
    m.count = 0;
    return {
      m,
      strike(list) {
        list.forEach(([a, b, w], i) => {
          pen.position.copy(a).add(b).multiplyScalar(0.5);
          const v = b.clone().sub(a),
            l = v.length();
          pen.quaternion.setFromUnitVectors(UP, v.divideScalar(l || 1));
          pen.scale.set(w, l + w, w);
          pen.updateMatrix();
          m.setMatrixAt(i, pen.matrix);
        });
        m.count = list.length;
        m.instanceMatrix.needsUpdate = true;
      },
    };
  }
  // 天上的電：順著一根鋼柱爬，或從一根鋼柱跳到另一根。
  const crawl = bolts(60);
  let glow = 0,
    wait = 5;
  function leap() {
    const whole = posts.filter((p) => p[3] > PLATE - 9),
      a = pick(whole.map((p) => p)),
      b = whole[(Math.random() * whole.length) | 0],
      list = [];
    if (Math.random() < 0.55 || a === b) {
      const hi = PLATE - 14,
        lo = 46 + 16 * Math.random();
      zigzag(list, [a[0], hi, a[1]], [a[0], lo, a[1]], 14, 0.16, 1, 60);
    } else zigzag(list, [a[0], PLATE - 16, a[1]], [b[0], PLATE - 20 - 12 * Math.random(), b[1]], 22, 0.17, 1, 60);
    crawl.strike(list);
    glow = 1;
    zap.value.set(a[0], a[1]);
    burst.value = max(burst.value, 0.75);
  }

  let last = -1;
  return {
    calm,
    burst,
    zigzag,
    bolts,
    // 一聲鐘，n 是第幾聲。底盤跟著震，樑上的鐵鏽一排排落下來。
    toll(n) {
      const k = n % 4;
      tolls.value.setComponent(k, 0);
      zap.value.set(0, 0);
    },
    // 落雷：整片雲從劈中的地方亮起來。
    flare(u, v) {
      burst.value = 1;
      zap.value.set(u, v);
    },
    // state 是 rifts 的一格，beat 是蛋殼的心跳，flash 是坑裡的雷有多亮。
    update(dt, t, state, { beat = 0, flash = 0, quick = false } = {}) {
      const over = state === 'over',
        egg = state === 'black' || state === 'pale',
        ease = quick || last < 0 ? 1 : 1 - exp(-dt * (over ? 0.35 : state === 'azrael' ? 0.8 : 0.55));
      last = t;
      rift.value += (rifts[state] + 0.05 * beat - rift.value) * ease;
      // 打贏以後風暴在七秒的寂靜裡散開。
      calm.value += ((over ? 1 : 0) - calm.value) * (quick ? 1 : 1 - exp(-dt * (over ? 0.42 : 1.5)));
      // 蛋殼合攏時雲幾乎停住。
      spin.value += dt * (egg ? 0.004 : over ? 0.02 : state === 'azrael' ? 0.075 : 0.034);
      const m = mood.value,
        c = calm.value;
      // 風暴眼張得越小，四周越暗。
      const dim = 0.42 + 0.58 * min(1, rift.value / 0.6) + 0.5 * beat;
      veil.value.set(dim * (1 + 0.04 * m.x - 0.08 * m.y), dim * (1 - 0.04 * m.x), dim * (1 - 0.1 * m.x + 0.08 * m.y));
      for (let i = 0; i < 4; i++) tolls.value.setComponent(i, min(99, tolls.value.getComponent(i) + dt));
      sheets.visible = grit.visible = min(...tolls.value.toArray()) < 11;
      cold.value += ((state === 'seraphina' || state === 'pale' ? 1 : 0) - cold.value) * min(1, dt * 0.8);
      snow.visible = cold.value > 0.02;
      for (const o of decks) o.visible = c < 0.985;
      // 雲夠厚時寫進深度，環境遮蔽才不會把底盤的輪廓描在雲上。
      decks[1].material.depthWrite = rift.value < 0.5 && c < 0.1;
      beam.visible = c < 0.985;
      beam.material.uniforms.power.value = (0.55 + 0.75 * rift.value) * (1 - c);
      shaft.visible = pool.visible = c > 0.01;
      // 第三形態的電最密，其他時候偶爾一道，散了就沒有。
      if (!over && !egg && (wait -= dt) < 0) {
        wait = state === 'azrael' ? 2.2 + 3.5 * Math.random() : 8 + 9 * Math.random();
        leap();
      }
      glow = max(0, glow - dt * 2.6);
      crawl.m.visible = glow > 0.12 && sin(t * 70) > -0.5;
      burst.value = max(flash, burst.value - dt * 1.1);
    },
  };
}
