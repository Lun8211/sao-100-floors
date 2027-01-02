// 天坑的材質和造型：一張可以無縫拼接的岩石紋理，加上黑岩、白晶、冰、金脈礦、枯木和鐵。
// 稜邊一律倒角，磨損、裂紋、濕痕都由紋理算出來，不靠純色。
import { T, random, tau } from './kit.js';
import { center, step } from './layout.js';
import { dusk } from './sky.js';
import { LEVEL } from './crater-plan.js';
import { strata } from './strata.js';

// 坑裡的幾盞燈直接寫在著色器裡，不用點光源：人和首領的著色器不必因為進了坑全部重編，也省下每個像素的運算。
// ice 是冰崖透出的冷光，hot 是熔開的金脈，bolt 是落雷，door 是門縫漏出來的暖光。w 是強弱。
export const lamps = { value: ['ice', 'hot', 'bolt', 'door'].map(() => new T.Vector4()) },
  tints = { value: [0xc4d6df, 0xff8a30, 0xbfd6ff, 0xffcc80].map((c) => new T.Color(c)) };
// 塔內座標 (u, v) 和離地多高，換成世界座標。
export function lampAt(i, u, y, v) {
  lamps.value[i].set(center[0] + u * Math.cos(step) - v * Math.sin(step), y, center[2] + u * Math.sin(step) + v * Math.cos(step), lamps.value[i].w);
}
// 映在岩面上的天有多亮、什麼顏色。
export const gaze = { value: new T.Color(1, 1, 1) };
// 首領身上的輪廓光，三個來源都在坑裡：low 是腳下岩縫的熔光，side 是冰崖，high 是風暴眼的天光。
// 首領一身黑甲，背後又是黑岩，沒有這圈光遠看會糊在一起。
export const rims = { low: { value: new T.Color(0, 0, 0) }, side: { value: new T.Color(0, 0, 0) }, high: { value: new T.Color(0, 0, 0) } };
// 首領落招前刀光一閃，只亮在輪廓上。整身加亮的話，在暗處會像一尊石膏。
export const wink = { value: 0 };
const { sin, cos, abs, floor, hypot, min, max, pow } = Math;
// 風暴眼的方向：天坑裡唯一的光從那裡來，濕岩、白晶和金屬都映著它。塔內座標。
const EYE = new T.Vector3(-60, 100, -92).normalize();
const eyeAt = EYE.clone().applyAxisAngle(new T.Vector3(0, 1, 0), -step),
  EYE_GL = `vec3(${eyeAt.toArray().map((x) => x.toFixed(4))})`;
export const TONES = { black: [0x222327, 0x2b2c31, 0x1b1c20, 0x323135], white: [0xb4b8b9, 0xc2c2be, 0xa2a9ae, 0xbcb7ad], stone: [0x8d8a84, 0x9a968f, 0x7e7b76] };

// ---- 紋理 ----
// 紅綠是凹凸的斜率，藍是高低，透明度是裂紋。
const N = 512;
function weave() {
  const hash = (x, y, s) => {
      const v = sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
      return v - floor(v);
    },
    layer = (freq, seed) => {
      const grid = new Float32Array(freq * freq);
      for (let i = 0; i < grid.length; i++) grid[i] = hash(i % freq, (i / freq) | 0, seed);
      return (x, y) => {
        const u = (x / N) * freq,
          v = (y / N) * freq,
          i = floor(u),
          j = floor(v),
          f = u - i,
          g = v - j,
          a = f * f * (3 - 2 * f),
          b = g * g * (3 - 2 * g),
          at = (p, q) => grid[(q % freq) * freq + (p % freq)];
        return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
      };
    },
    octaves = [4, 8, 16, 32, 64, 128].map((f, i) => [layer(f, i + 1), 0.5 ** (i * 0.86)]),
    whole = octaves.reduce((s, [, k]) => s + k, 0),
    cracks = [layer(5, 21), layer(11, 22), layer(23, 23)];
  const high = new Float32Array(N * N),
    data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let h = 0;
      for (const [fn, k] of octaves) h += fn(x, y) * k;
      high[y * N + x] = h / whole;
    }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x,
        h = high[i],
        dx = high[y * N + ((x + 1) % N)] - h,
        dy = high[((y + 1) % N) * N + x] - h,
        c = 1 - abs(2 * (cracks[0](x, y) * 0.5 + cracks[1](x, y) * 0.32 + cracks[2](x, y) * 0.18) - 1);
      data[i * 4] = max(0, min(255, 128 + dx * 2600));
      data[i * 4 + 1] = max(0, min(255, 128 + dy * 2600));
      data[i * 4 + 2] = max(0, min(255, (h - 0.5) * 420 + 128));
      data[i * 4 + 3] = 255 * pow(c, 3);
    }
  const tex = new T.DataTexture(data, N, N, T.RGBAFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}
let sheet = null;
export const rockTexture = () => (sheet ??= weave());

// ---- 材質 ----
const VERT_PARS = `
attribute vec3 off;attribute float edge;
#ifdef CELLS
attribute vec4 cell;varying vec4 vCell;varying vec3 vSpot;
#endif
#ifdef LOOSE
attribute float cook;varying float vCook;
#endif
#ifdef QUILL
attribute vec4 quill;varying vec4 vQ,vB;uniform float now;
#endif
varying vec3 vT,vW;varying vec2 vU;varying vec4 vK;
`;
const VERT = (bevel) => `#include <begin_vertex>
{mat4 iM=mat4(1.);
#ifdef USE_INSTANCING
iM=instanceMatrix;
#endif
vec3 S=max(vec3(length(iM[0].xyz),length(iM[1].xyz),length(iM[2].xyz)),1e-4);
#ifdef LOOSE
// 飛到鏡頭前的縮掉，不擋視線。
transformed*=smoothstep(.9,3.4,-(modelViewMatrix*iM*vec4(0.,0.,0.,1.)).z);
float seed=fract(float(gl_InstanceID)*.618+.13);
vec3 P=transformed*S,nl=normal;
#else
#ifdef QUILL
// 劍羽和劍：紋理順著劍身走，不照世界的上下。風過的時候，羽尖微微地顫。
float seed=quill.y;vB=vec4(position,off.x);vQ=quill;
#ifdef USE_INSTANCING
if(quill.w<.5)transformed.z+=.09*position.y*position.y*sin(now*(1.1+quill.y)+quill.y*40.+quill.x*7.)/S.z;
#endif
#else
float seed=fract(sin(dot(iM[3].xz,vec2(12.9898,78.233)))*43758.5453);
#ifdef CHIPS
// 六角柱的角多半完好，偶爾崩掉一大塊。
transformed+=off*.36*pow(fract(seed*7.+position.x*3.1+position.z*5.7),7.)/S;
#else
transformed+=off*min(${bevel.toFixed(3)}*(.6+.8*fract(seed*7.+position.x*3.1)),.2*min(S.x,min(S.y,S.z)))/S;
#endif
#endif
#ifdef CELLS
// 埋在鄰柱後面的那一截不畫。
transformed.y=max(transformed.y,-cell.x);
#endif
vec3 P=(iM*vec4(transformed,1.)).xyz,nl=normalize(mat3(iM)*(normal/(S*S)));
#endif
bool lie=abs(nl.y)>.55;vec3 t=lie?vec3(1.,0.,0.):normalize(cross(vec3(0.,1.,0.),nl));
vU=lie?P.xz:vec2(dot(P,t),P.y);
#ifdef QUILL
#ifdef USE_INSTANCING
vU=position.xy*S.xy;vT=normalMatrix*(iM[0].xyz/S.x);
#else
vT=normalMatrix*t;
#endif
vK=vec4(seed,edge,0.,P.y);vW=(modelMatrix*vec4(P,1.)).xyz;
#elif defined(LOOSE)
vCook=cook;vT=normalMatrix*(mat3(iM)*t/S);vK=vec4(seed,edge,0.,P.y);vW=(modelMatrix*iM*vec4(transformed,1.)).xyz;
#else
vT=normalMatrix*t;vK=vec4(seed,edge,abs(nl.y),P.y-iM[3].y);vW=(modelMatrix*vec4(P,1.)).xyz;
#endif
#ifdef CELLS
vCell=cell;vSpot=P;
#endif
}`;
const col = (x) => {
  const c = new T.Color(x);
  return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`;
};
const F = (x) => x.toFixed(4);
// 背向太陽的面本來就照不到，不必再去查陰影圖。
const FACING = T.ShaderChunk.lights_fragment_begin.replaceAll('directLight.visible && receiveShadow', 'directLight.visible && receiveShadow && dot( geometryNormal, directLight.direction ) > 0.'),
  // 坑裡的環境光很弱，石頭又不是鏡子：用上下兩個顏色代替環境貼圖，看起來一樣，省下好幾次讀圖。
  FLAT_SKY = `#if defined(USE_ENVMAP)&&defined(RE_IndirectDiffuse)
{vec3 dome=mix(vec3(.30,.27,.25),vec3(.62,.72,.86),.5+.5*dot(normal,viewMatrix[1].xyz))*envMapIntensity;iblIrradiance+=PI*dome;radiance+=dome;}
#endif`;
// 一張岩石紋理取兩次。散落的石頭、門和坑外的東西用這一套。
const ROUGH = ({ scale, bump, crack, wear, wearC, wearR, joints, sink, wet, glow, glowC, ore }) => `vec2 uv=vU*${F(scale)}+vK.x*3.7;
vec4 A=texture2D(rockT,uv*.09),M=texture2D(rockT,uv*.41+.37);
vec3 tv=normalize(vT),bv=cross(normal,tv);
vec2 g=(A.xy-.5)*.9+(M.xy-.5)*1.5;
normal=normalize(normal+(tv*g.x+bv*g.y)*${F(bump)});
float h=A.b*.45+M.b*.55,flatTop=smoothstep(.55,.9,vK.z);
diffuseColor.rgb*=(.80+.40*vK.x)*(.52+.92*h);
float cr=smoothstep(.70,.93,M.a*.7+A.a*.3)*${F(crack)};
diffuseColor.rgb*=1.-.8*cr;
roughnessFactor*=.80+.42*M.b;
${joints ? `float jt=abs(fract(vU.y*${F(joints)}+vK.x*9.+.1*A.b)-.5);diffuseColor.rgb*=1.-.6*(1.-flatTop)*smoothstep(.045,.0,jt);` : ''}
float w=smoothstep(.35,.95,vK.y+(M.b-.5)*1.1)*${F(wear)};
diffuseColor.rgb=mix(diffuseColor.rgb,${col(wearC)}*(.7+.6*M.b),w);roughnessFactor+=w*${F(wearR)};
${sink ? `diffuseColor.rgb*=mix(1.,.16+.84*exp(min(vK.w,0.)*${F(sink)}),1.-flatTop);` : ''}
${wet ? `float we=smoothstep(.40,.60,A.b*.75+.25*M.b+${F(wet - 0.5)})*flatTop;diffuseColor.rgb*=1.-.42*we;roughnessFactor=mix(roughnessFactor,.13,we);sheen=mix(sheen,1.,we);` : ''}
${ore ? `vec4 Fi=texture2D(rockT,uv*.95+.11);float ov=max(smoothstep(.70,.90,M.a*.78+Fi.a*.22),.75*smoothstep(.82,.95,Fi.a)*smoothstep(.45,.7,A.b))*${F(ore)};diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.60,.36,.11),ov);metalnessFactor=mix(metalnessFactor,1.,ov);roughnessFactor=mix(roughnessFactor,.28,ov);` : ''}
${glow ? `vec3 vd=normalize(vViewPosition);vec4 Dp=texture2D(rockT,uv*.13+vd.xy*.09+.5);diffuseColor.rgb*=mix(vec3(.62,.68,.74),vec3(1.06,1.05,1.03),smoothstep(.15,.95,Dp.b*.75+M.b*.12+.35*vK.y));diffuseColor.rgb*=1.-.14*smoothstep(.72,.92,Dp.a);float fr=pow(1.-abs(dot(normal,vd)),2.);vec4 In=texture2D(rockT,uv*.23+vd.xy*.16);totalEmissiveRadiance+=${col(glowC)}*${F(glow)}*(.25+.9*fr+.9*smoothstep(.55,.9,In.a)+.35*In.b)*(1.-.85*min(1.,nightfall));` : ''}
`;
// 坑裡的岩石：M 是眼前的細節，A 是同一張圖放大七倍，看大片的深淺。圖都是先畫好的，這裡只讀兩三次。
const NORTH = `vec2(${F(Math.sin(step))},${F(-Math.cos(step))})`,
  HEART = `vec2(${F(center[0])},${F(center[2])})`;
const GRAINED = ({ grain, tile, bump, crack, wear, wearC, wearR, joints, sink, wet, glow, glowC, ore, deep, rain, rime }) => `vec2 uv=vU/${F(tile)}+vK.x*3.7;
vec3 tv=normalize(vT),bv=cross(normal,tv)*(vK.z>.55?-1.:1.),vd=normalize(vViewPosition),upV=viewMatrix[1].xyz;
float away=length(vViewPosition),flatTop=smoothstep(.55,.9,vK.z);
vec4 M=texture2D(grainT,uv);
${deep ? `// 順著視線往裡推一段再讀一次，走動時裡面的裂面和表面會錯開。
vec2 sl=vec2(dot(vd,tv),dot(vd,bv))/max(.30,dot(vd,normal));
vec4 In=texture2D(grainT,uv+.17-sl*${F(deep / tile)});` : ''}
vec4 A=texture2D(grainT,${grain === 'ice' ? `uv*.46+.6-sl*${F((deep * 1.6) / tile)}` : 'uv*.137+.31'});
// 遠處的凹凸比一個像素還小，留著只會閃爍，改成把反光鋪開一點。
float blur=smoothstep(7.,48.,away);vec2 g=(M.xy-.5)*2.*(1.-.65*blur);
normal=normalize(normal-(tv*g.x+bv*g.y)*${F(bump)});roughnessFactor+=.14*blur;
diffuseColor.rgb*=(.80+.40*vK.x)*${grain === 'basalt' ? '(.10+.78*smoothstep(.22,.80,A.b)+.62*M.b)' : '(.36+.50*A.b+.78*M.b)'};
roughnessFactor*=.84+.32*M.b;
${{
  basalt: `float cr=max(M.a,.55*smoothstep(.25,.8,A.a))*${F(crack)};diffuseColor.rgb*=1.-.8*cr;roughnessFactor+=.15*cr;`,
  quartz: `diffuseColor.rgb*=mix(vec3(.50,.53,.57),vec3(.88,.88,.87),smoothstep(.36,.66,A.b*.6+M.b*.4));diffuseColor.rgb*=1.-.22*A.a;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.89,.92),M.a*${F(crack)});roughnessFactor*=1.-.45*M.a;`,
  ore: `float ov=max(smoothstep(.10,.55,M.a),smoothstep(.16,.42,A.a)*smoothstep(.40,.56,M.b*.85+.30*vK.y))*${F(ore)};diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.50,.17)*(.8+.5*M.b),ov);metalnessFactor=mix(metalnessFactor,1.,ov);roughnessFactor=mix(roughnessFactor,.30,ov);`,
}[grain] ?? ''}
${joints ? `// 柱子一節一節冷下來，側面留著一道道橫紋，每隔一段才斷開。
float side=1.-flatTop,sy=vU.y*5.5+M.b*1.1+vK.x*20.,st=fract(sy)-.5,groove=side*(1.-smoothstep(16.,60.,away))*smoothstep(.34,.50,A.b);
normal=normalize(normal+bv*st*.34*groove);diffuseColor.rgb*=1.-.42*groove*smoothstep(.14,.0,.5-abs(st));
float jt=abs(fract(vU.y*${F(joints)}+vK.x*9.+.22*A.b)-.5);diffuseColor.rgb*=1.-.6*side*smoothstep(.032,.0,jt);` : ''}
float w=smoothstep(.40,.95,vK.y+(M.b-.5)*1.7+(A.b-.5)*1.1)*${F(wear)};
diffuseColor.rgb=mix(diffuseColor.rgb,${col(wearC)}*(.55+.9*M.b),w);roughnessFactor+=w*${F(wearR)}+.24*vK.y*(1.-flatTop);
${rain ? `// 雨水沿著柱面往下流：一道道深色的濕痕，越往下越淡。
{float rx=vU.x*3.4+vK.x*60.+.5*A.b,ri=floor(rx),rf=rx-ri;rf=rf*rf*(3.-2.*rf);vec2 rh=fract(sin(vec2(ri,ri+1.)*12.9898)*43758.5453);
float rn=smoothstep(.46,.74,mix(rh.x,rh.y,rf)+.45*(M.b-.5))*(1.-flatTop)*exp(min(vK.w,0.)*.075)*${F(rain)};
diffuseColor.rgb*=mix(vec3(1.),${grain === 'quartz' ? 'vec3(.60,.56,.50)' : 'vec3(.42,.43,.46)'},rn);roughnessFactor=mix(roughnessFactor,.34,rn*.7);}` : ''}
${sink ? `diffuseColor.rgb*=mix(1.,.16+.84*exp(min(vK.w,0.)*${F(sink)}),1.-flatTop);` : ''}
${wet ? `float we=smoothstep(.49,.63,A.b*.75+.25*M.b+${F(wet - 0.5)})*flatTop;diffuseColor.rgb*=1.-.42*we;roughnessFactor=mix(roughnessFactor,.13,we);normal=normalize(mix(normal,upV,.6*we));sheen=mix(sheen,1.,we);` : ''}
${rime ? `// 越靠近冰崖，朝上的面和稜邊結的霜越厚。
{float fz=smoothstep(27.,46.,dot(vW.xz-${HEART},${NORTH}))*${F(rime)};if(fz>.01){fz*=smoothstep(.35,1.10,(M.b-.5)*.9+(A.b-.5)*.7+.42*vK.y+.85*max(0.,dot(normal,upV)));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.81,.86),fz*.85);roughnessFactor=mix(roughnessFactor,.78,fz);}}` : ''}
${glow && grain !== 'ice' ? `float fr=pow(1.-abs(dot(normal,vd)),2.);diffuseColor.rgb*=mix(vec3(.80,.84,.88),vec3(1.05,1.05,1.04),smoothstep(.25,.70,${deep ? 'In.b' : 'A.b'}*.7+M.b*.2+.3*vK.y));${deep ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.97,.99),.30*In.a);' : ''}totalEmissiveRadiance+=${col(glowC)}*${F(glow)}*(.25+.9*fr+${deep ? '.8*In.a+.35*In.b' : '.35*A.b'})*(1.-.85*min(1.,nightfall));` : ''}
${grain === 'ice' ? `// 冰裡凍著黑石、氣泡和裂面。石頭在最深處，氣泡在中間。
float fr=pow(1.-abs(dot(normal,vd)),2.),stone=smoothstep(.15,.05,A.b),bead=smoothstep(.66,.95,In.b);
diffuseColor.rgb*=mix(vec3(.30,.44,.55),vec3(.92,.95,.97),smoothstep(.30,.72,A.b*.75+In.b*.25+.22*vK.y+.2*(M.b-.4)));
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.05,.055),stone*.85);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.97,1.),clamp(.55*In.a+.30*A.a+.45*bead,0.,.8));
float cap=smoothstep(.35,.85,dot(normal,upV)+(M.b-.4)*.6);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.91,.95),cap*.7);roughnessFactor=mix(roughnessFactor,.72,cap*.8);
totalEmissiveRadiance+=${col(glowC)}*${F(glow)}*(.25+.9*fr+.8*In.a+.5*bead+.35*A.b)*(1.-.8*stone)*(1.-.85*min(1.,nightfall));` : ''}
`;
// bevel 是倒角幾公尺，sheen 是乾的地方反多少光，quill 是大門前的劍羽和劍，著色寫在 seraph-scene.js。loose 是飛在空中的碎石：花紋跟著石頭轉，每塊各有餘溫。wet 是濕痕多寡，glow 是透光，ore 是金絲，more 是額外的著色碼。
// grain 是用 strata.js 的哪張圖，tile 是一張圖鋪幾公尺，deep 是看得進裡面，chips 是柱角會崩，rain 是雨水流下來的痕，rime 是靠近冰崖會結霜。
export function rock({ color = 0xffffff, rough = 0.8, metal = 0, bevel = 0.1, bump = 1, scale = 1, wear = 0.5, wearC = 0x9a9a9c, wearR = -0.1, crack = 0.5, wet = 0, glow = 0, glowC = 0xffffff, ore = 0, joints = 0, sink = 0, sheen = 1, cells = false, loose = false, quill = false, grain = '', tile = 3, deep = 0, chips = false, rain = 0, rime = 0, more = '', uniforms = {}, pars = '', ...rest }) {
  const m = new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...rest });
  if (cells) m.defines.CELLS = '';
  if (loose) m.defines.LOOSE = '';
  if (quill) m.defines.QUILL = '';
  if (chips) m.defines.CHIPS = '';
  m.customProgramCacheKey = () => 'crater' + JSON.stringify([rough, metal, bevel, bump, scale, wear, wearC, wearR, crack, wet, glow, glowC, ore, joints, sink, sheen, cells, loose, quill, grain, tile, deep, chips, rain, rime, more]);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, grain ? { grainT: strata[grain], lavaT: strata.lava } : { rockT: { value: rockTexture() } }, { lamps, tints, gaze, nightfall: dusk });
    s.vertexShader = VERT_PARS + s.vertexShader.replace('#include <begin_vertex>', VERT(bevel));
    s.fragmentShader =
      `${grain ? 'uniform sampler2D grainT,lavaT' : 'uniform sampler2D rockT'};uniform float nightfall;uniform vec3 gaze;uniform vec4 lamps[4];uniform vec3 tints[4];varying vec3 vT,vW;varying vec2 vU;varying vec4 vK;
#ifdef CELLS
varying vec4 vCell;varying vec3 vSpot;
#endif
#ifdef LOOSE
varying float vCook;
#endif
#ifdef QUILL
varying vec4 vQ,vB;
#endif
${pars}\n` +
      s.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
float sheen=${F(sheen)};
{${grain ? GRAINED({ grain, tile, bump, crack, wear, wearC, wearR, joints, sink, wet, glow, glowC, ore, deep, rain, rime }) : ROUGH({ scale, bump, crack, wear, wearC, wearR, joints, sink, wet, glow, glowC, ore })}${more}
roughnessFactor=clamp(roughnessFactor,.04,1.);
for(int i=0;i<4;i++){if(lamps[i].w<.5)continue;vec3 ld=lamps[i].xyz-vW;float l2=dot(ld,ld);
totalEmissiveRadiance+=diffuseColor.rgb*tints[i]*lamps[i].w*.318*(.15+.85*max(0.,dot(normal,normalize((viewMatrix*vec4(ld,0.)).xyz))))/(l2+3.)*smoothstep(1500.,500.,l2);}
// 映出來的天：四周暗，風暴眼那一塊亮。越粗糙越糊。
vec3 vq=normalize(vViewPosition),rq=normalize((vec4(reflect(-vq,normal),0.)*viewMatrix).xyz);
float gl=1.-roughnessFactor,near=dot(rq,${EYE_GL}),soft=mix(.42,.05,gl*gl),fe=pow(1.-clamp(dot(normal,vq),0.,1.),5.);
vec3 sk=vec3(.055,.068,.085)*(.5+.8*max(rq.y,0.))+vec3(.95,1.03,1.14)*smoothstep(.90-soft*1.6,.965,near)*1.15+vec3(.20,.24,.30)*smoothstep(.45,.95,near);
totalEmissiveRadiance+=sk*gaze*step(-.15,rq.y)*mix(vec3(.035+.75*fe),diffuseColor.rgb*1.2,metalnessFactor)*gl*gl*1.5;}`,
      )
        .replace('#include <lights_fragment_begin>', FACING)
        .replace('#include <lights_fragment_maps>', grain && metal < 0.1 ? FLAT_SKY : '#include <lights_fragment_maps>')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nreflectedLight.directSpecular*=sheen;${grain === 'quartz' || grain === 'ice' ? '\n// 風暴眼直射時，白色的石頭和冰壓住最亮的一段，紋理才不會被洗掉。\n{float hi=dot(reflectedLight.directDiffuse,vec3(.2126,.7152,.0722));reflectedLight.directDiffuse*=hi>.45?(.45+(hi-.45)/(1.+2.3*(hi-.45)))/hi:1.;}' : ''}`);
  };
  return m;
}

// 給首領的材質加上輪廓光。離得越遠，光邊佔身體的比例越寬，縮小以後仍看得到。
export function outline(m) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { rimLow: rims.low, rimSide: rims.side, rimHigh: rims.high, wink, lamps });
    s.fragmentShader =
      'uniform vec3 rimLow,rimSide,rimHigh;uniform float wink;uniform vec4 lamps[4];\n' +
      s.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
{vec3 V=normalize(vViewPosition),wp=cameraPosition-vViewPosition*mat3(viewMatrix),Nw=normalize(normal*mat3(viewMatrix));
float far=length(vViewPosition),edge=1.-clamp(dot(normal,V),0.,1.),f=pow(edge,mix(3.2,1.7,smoothstep(5.,34.,far)))+.9*smoothstep(mix(.74,.56,smoothstep(5.,34.,far)),.95,edge);
float tall=wp.y-${F(LEVEL)};
// 貼近輪廓的那一圈才亮。粗的地方亮得散，光滑的甲片亮得利。
float keen=.55+.9*(1.-material.roughness);
vec3 ice=normalize(lamps[0].xyz-wp);
vec3 rim=rimLow*smoothstep(-.35,.8,-Nw.y+.25*edge)*exp(-max(tall,0.)*.34)*(.05+f)
+rimSide*smoothstep(-.15,.75,dot(Nw,ice))*f
+rimHigh*smoothstep(-.1,.8,dot(Nw,${EYE_GL}))*f+vec3(3.,3.3,3.7)*wink*f;
reflectedLight.directSpecular+=rim*keen*(.35+diffuseColor.rgb*1.6);}`,
      );
  };
  m.customProgramCacheKey = () => 'crater-outline';
  return m;
}

// ---- 造型 ----
function seal(rows) {
  const g = new T.BufferGeometry(),
    out = { position: [], normal: [], off: [], edge: [] };
  for (const [p, n, o, e] of rows) {
    out.position.push(...p);
    out.normal.push(...n);
    out.off.push(...o);
    out.edge.push(e);
  }
  for (const k in out) g.setAttribute(k, new T.Float32BufferAttribute(out[k], k === 'edge' ? 1 : 3));
  return g;
}
const unit = (v) => {
  const l = hypot(...v) || 1;
  return v.map((x) => x / l);
};
const quad = (rows, a, b, c, d) => rows.push(a, b, c, a, c, d);
// 六角柱：頂面在 y = 0，往下長 long 公尺。倒角直接做在網格上。
export function column(r, long, b) {
  const rows = [],
    ring = (k, q) => [sin((k * tau) / 6) * q, cos((k * tau) / 6) * q],
    Y = [0, 1, 0],
    down = [0, -1, 0],
    zero = [0, 0, 0];
  for (let k = 0; k < 6; k++) {
    const [ax, az] = ring(k, r),
      [bx, bz] = ring(k + 1, r),
      [cx, cz] = ring(k, r - b),
      [dx, dz] = ring(k + 1, r - b),
      n = unit([ax + bx, 0, az + bz]),
      s = unit([n[0], 1, n[2]]),
      inA = [-ax / r, 0, -az / r],
      inB = [-bx / r, 0, -bz / r];
    rows.push([[0, 0, 0], Y, zero, 0], [[cx, 0, cz], Y, inA, 0.45], [[dx, 0, dz], Y, inB, 0.45]);
    // 內圈的角往裡縮，外圈的角往下掉，崩掉多少由頂點著色器決定。
    quad(rows, [[cx, 0, cz], s, inA, 1], [[ax, -b * 0.8, az], s, down, 1], [[bx, -b * 0.8, bz], s, down, 1], [[dx, 0, dz], s, inB, 1]);
    quad(rows, [[ax, -b * 0.8, az], n, down, 0.5], [[ax, -long, az], n, zero, 0], [[bx, -long, bz], n, zero, 0], [[bx, -b * 0.8, bz], n, down, 0.5]);
  }
  return seal(rows);
}
// 碎石：好幾個平面切出來的凸塊，每一面是新裂開的斷口，稜邊窄窄削掉一道。planes 是 [朝向, 離中心多遠]，b 是稜邊多寬。
export function chip(planes, b = 0.05) {
  const list = planes.map(([n, h]) => [unit(n), h]),
    dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2],
    cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]],
    zero = [0, 0, 0],
    rows = [];
  list.forEach(([n, h], i) => {
    const t = unit(cross(abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)),
      s = cross(n, t);
    let face = [[-4, -4], [4, -4], [4, 4], [-4, 4]].map(([x, y]) => n.map((v, k) => v * h + t[k] * x + s[k] * y));
    list.forEach(([m, far], j) => {
      if (j === i) return;
      face = face.flatMap((p, k) => {
        const q = face[(k + 1) % face.length],
          [d, e] = [dot(p, m) - far, dot(q, m) - far],
          cut = d * e < 0 ? [p.map((v, a) => v + ((q[a] - v) * d) / (d - e))] : [];
        return d <= 0 ? [p, ...cut] : cut;
      });
    });
    if (face.length < 3) return;
    const mid = [0, 1, 2].map((k) => face.reduce((a, p) => a + p[k], 0) / face.length),
      outer = face.map((p) => [p, unit(list.reduce((a, [m, far]) => (abs(dot(p, m) - far) < 1e-3 ? a.map((v, k) => v + m[k]) : a), n)), zero, 1]),
      inner = face.map((p) => {
        const far = hypot(...p.map((v, k) => mid[k] - v)),
          w = min(0.4, b / max(far, 1e-3));
        return [p.map((v, k) => v + (mid[k] - v) * w), n, zero, 0.25];
      });
    face.forEach((_, k) => {
      const q = (k + 1) % face.length;
      quad(rows, outer[k], outer[q], inner[q], inner[k]);
      rows.push([mid, n, zero, 0], inner[k], inner[q]);
    });
  });
  return seal(rows);
}
const chipped = random(7043),
  wild = (n, near, far, flat = 1) =>
    Array.from({ length: n }, (_, i) => {
      const y = 1 - (2 * (i + 0.5)) / n,
        a = i * 2.4 + chipped() * 0.9,
        r = Math.sqrt(1 - y * y);
      return [[r * sin(a), y + (chipped() - 0.5) * 0.4, r * cos(a)], (near + (far - near) * chipped()) * (abs(y) > 0.6 ? flat : 1)];
    });
// 不規則的石塊、崩起來的石板、斷掉的一截六角柱。
export const pebble = () => chip(wild(8, 0.32, 0.52, 0.75), 0.05);
export const boulder = () => chip(wild(11, 0.34, 0.54, 0.8), 0.045);
export const flag = () => chip([[[0.04, 1, 0.02], 0.12], [[-0.1, -1, 0.12], 0.13], [[0.3, -1, -0.2], 0.17], ...[0, 1.1, 2.0, 3.2, 4.3, 5.2].map((a, i) => [[sin(a), i % 2 ? 0.35 : -0.25, cos(a)], 0.36 + 0.16 * ((i * 0.618) % 1)])], 0.035);
export const stump = () => chip([[[0, 1, 0], 0.5], [[0.45, -1, 0.15], 0.36], [[-0.5, -0.8, 0.3], 0.44], [[0.1, -0.9, -0.7], 0.47], ...Array.from({ length: 6 }, (_, k) => [[sin(((k + 0.5) * tau) / 6), 0, cos(((k + 0.5) * tau) / 6)], 0.33])], 0.045);

// 六角晶體：半徑一、高一，中心在原點，頂端收成歪斜的尖。兩條稜邊之間多一條中線，稜邊才亮得起來。
export function shard(tip = 0.24, lean = 0.3) {
  const rows = [],
    zero = [0, 0, 0],
    top = [lean * 0.5, 0.5, lean * 0.3];
  for (let k = 0; k < 6; k++) {
    const p = (q, y) => [sin((q * tau) / 6), y, cos((q * tau) / 6)],
      flat = (y) => {
        const a = p(k, y),
          b = p(k + 1, y);
        return [(a[0] + b[0]) / 2, y, (a[2] + b[2]) / 2];
      },
      n = unit([sin(((k + 0.5) * tau) / 6), 0, cos(((k + 0.5) * tau) / 6)]),
      hi = 0.5 - tip * (0.75 + 0.5 * abs(sin(k * 2.7))),
      hj = 0.5 - tip * (0.75 + 0.5 * abs(sin((k + 1) * 2.7))),
      a = p(k, hi),
      b = p(k + 1, hj),
      m = flat((hi + hj) / 2),
      s = unit([n[0] * tip, 0.8, n[2] * tip]);
    const [c, d, e] = [p(k, -0.5), p(k + 1, -0.5), flat(-0.5)];
    quad(rows, [a, n, zero, 1], [c, n, zero, 0.7], [e, n, zero, 0], [m, n, zero, 0.15]);
    quad(rows, [m, n, zero, 0.15], [e, n, zero, 0], [d, n, zero, 0.7], [b, n, zero, 1]);
    rows.push([top, s, zero, 0.8], [a, s, zero, 1], [m, s, zero, 0.4], [top, s, zero, 0.8], [m, s, zero, 0.4], [b, s, zero, 1]);
  }
  return seal(rows);
}
// 一立方單位的石塊，十二條稜邊和八個角都削掉一點。
export function block() {
  const rows = [],
    at = (d, s, a, b) => {
      // d 是朝哪一軸，a、b 是另外兩軸的正負。
      const p = [0, 0, 0],
        o = [0, 0, 0],
        [u, v] = [(d + 1) % 3, (d + 2) % 3];
      p[d] = s * 0.5;
      p[u] = a * 0.5;
      p[v] = b * 0.5;
      o[u] = -a;
      o[v] = -b;
      return [p, o];
    },
    put = (list, n, e) => {
      const v = list.map(([p, o]) => [p, n, o, e]),
        // 朝外的一面逆時針。
        real = list.map(([p, o]) => p.map((x, i) => x + o[i] * 0.01)),
        ab = real[1].map((x, i) => x - real[0][i]),
        ac = real[2].map((x, i) => x - real[0][i]),
        c = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]],
        out = c[0] * n[0] + c[1] * n[1] + c[2] * n[2] > 0;
      for (let i = 1; i < v.length - 1; i++) rows.push(...(out ? [v[0], v[i], v[i + 1]] : [v[0], v[i + 1], v[i]]));
    };
  for (let d = 0; d < 3; d++)
    for (const s of [-1, 1]) {
      const n = [0, 0, 0];
      n[d] = s;
      put([at(d, s, -1, -1), at(d, s, 1, -1), at(d, s, 1, 1), at(d, s, -1, 1)], n, 0.35);
      // 這一面和下一軸那一面之間的稜邊。
      for (const q of [-1, 1]) {
        const u = (d + 1) % 3,
          e = [0, 0, 0];
        e[d] = s;
        e[u] = q;
        put([at(d, s, q, -1), at(d, s, q, 1), at(u, q, 1, s), at(u, q, -1, s)], unit(e), 1);
      }
    }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) put([at(0, x, y, z), at(1, y, z, x), at(2, z, x, y)], unit([x, y, z]), 1);
  return seal(rows);
}
// 沿曲線長出來的樹幹和枝條。r0 到 r1 是粗細，ridge 是樹筋。
export function limb(points, r0, r1, { n = 40, k = 12, ridge = 0.16, knot = 0.1, twist = 5, seed = 0, flare = 0 } = {}) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
    frame = curve.computeFrenetFrames(n),
    pos = [],
    idx = [];
  for (let j = 0; j <= n; j++) {
    const t = j / n,
      c = curve.getPointAt(t),
      r = (r0 + (r1 - r0) * t ** 0.85) * (1 + flare * Math.exp(-t * 18));
    for (let i = 0; i <= k; i++) {
      const a = (i / k) * tau,
        w = a + t * twist + seed,
        q = r * (1 + ridge * sin(w * 3 + 1.7 * sin(t * 9 + seed)) + knot * sin(w * 5 + t * 31) * sin(t * 23 + seed)),
        x = frame.normals[j].clone().multiplyScalar(cos(a) * q).addScaledVector(frame.binormals[j], sin(a) * q).add(c);
      pos.push(x.x, x.y, x.z);
      if (j < n && i < k) idx.push(j * (k + 1) + i, (j + 1) * (k + 1) + i, j * (k + 1) + i + 1, j * (k + 1) + i + 1, (j + 1) * (k + 1) + i, (j + 1) * (k + 1) + i + 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return plain(g);
}
// 好幾個用同一種材質的網格併成一個，一次畫完。
export function fuse(list) {
  const flat = list.map((g) => plain(g.index ? g.toNonIndexed() : g)),
    out = new T.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['off', 3], ['edge', 1]]) {
    const all = new Float32Array(flat.reduce((n, g) => n + g.attributes.position.count, 0) * size);
    let i = 0;
    for (const g of flat) (all.set(g.attributes[name].array, i), (i += g.attributes[name].array.length));
    out.setAttribute(name, new T.BufferAttribute(all, size));
  }
  return out;
}
// 沒有倒角資料的網格補上空的，才能用同一套材質。
export function plain(g) {
  const n = g.attributes.position.count;
  if (!g.attributes.off) g.setAttribute('off', new T.BufferAttribute(new Float32Array(n * 3), 3));
  if (!g.attributes.edge) g.setAttribute('edge', new T.BufferAttribute(new Float32Array(n), 1));
  return g;
}
