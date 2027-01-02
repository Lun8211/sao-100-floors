// 木境的樹皮、林地和巨木的樹幹。圖由顯示卡進場時畫好，樹皮順著枝幹自己的方向貼，斜的、倒的木頭紋路都不會歪。
import { T } from './kit.js';
import { press } from './strata.js';
import { swiftNoise } from './sky.js';
import { random } from './chance.js';
import { ladders } from './sparse.js';

// 藍是深淺。樹皮的透明度是裂溝有多深，林地的透明度是落葉。
const RECIPES = {
  // 老樹皮：直向的裂溝互相交錯，圍出一塊塊長條的硬皮，皮上再有細紋。
  bark: `vec2 q=bend(p,vec2(4,3),3.,.045);float a=abs(fbm(q,vec2(8,2),1.)-.5),b=abs(fbm(bend(p,vec2(9,5),4.,.02),vec2(17,5),6.)-.5);
float fibre=fbm(p,vec2(64,7),2.),flat_=fbm(p,vec2(7,5),9.);
float deep=smoothstep(.075,.004,a),thin=smoothstep(.045,.003,b)*smoothstep(.36,.60,vn(p,vec2(6,4),12.));
vec4 c=cells(bend(p,vec2(8,8),5.,.03),vec2(11,7),8.);float snap=smoothstep(.07,.01,c.y)*step(.45,c.z)*(1.-deep);
o=vec3(.62*smoothstep(.0,.15,a)+.20*smoothstep(.0,.08,b)+.20*fibre+.10*flat_-.12*snap,clamp(.30+.62*(fibre-.5)+.55*(flat_-.5)+1.5*a+.8*b-.12*snap,0.,1.),clamp(max(deep,.62*thin),0.,1.));`,
  // 林地：一團團的苔，上面散著枯葉和小枝。
  litter: `vec2 q=bend(p,vec2(6),3.,.05);float big=fbm(p,vec2(5),1.),fine=fbm(p,vec2(56),2.);
vec3 tuft=dots(q,vec2(26),7.),moss=dots(p,vec2(74),8.);
float leaf=0.,hue=0.,lift=0.;
for(int k=0;k<3;k++){float s=30.+float(k)*7.;vec2 n=vec2(17.+3.*float(k)),g=p*n,i=floor(g);
for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o2=i+vec2(x,y),r=h2(o2,n,s),r2=h2(o2,n,s+3.);if(r2.x>.62)continue;
vec2 v=g-o2-.15-.7*r;float t=6.283*r2.y;v=mat2(cos(t),-sin(t),sin(t),cos(t))*v;float l=.24+.18*fract(r.x*7.1),h=v.x/l;
float w=.46*l*(1.-h*h)*(1.-.35*h),e=smoothstep(w,w-.035,abs(v.y))*step(abs(h),1.);
if(e>.0){leaf=max(leaf,e);hue=mix(hue,fract(r2.x*9.7+r.y*3.),e);lift=mix(lift,.55+.25*float(k)+.4*abs(v.y)/l-.3*smoothstep(.02,.0,abs(v.y)),e);}}}
leaf*=smoothstep(.40,.62,vn(p,vec2(7),19.)+.25*(big-.5));
o=vec3(mix(.30*big+.26*fine+.30*smoothstep(.62,.0,tuft.x)+.12*smoothstep(.6,.0,moss.x),.5*lift+.35,leaf*.8),clamp(mix(.5+1.0*(big-.5)+.8*(fine-.5)+.26*(smoothstep(.62,.05,tuft.x)-.5)+.2*(moss.y-.5),.2+.75*hue,leaf),0.,1.),leaf);`,
};
const blank = new T.DataTexture(new Uint8Array([128, 128, 128, 0]), 1, 1, T.RGBAFormat);
blank.needsUpdate = true;
const sheet = { bark: { value: blank }, litter: { value: blank } };
let baked = null;
export const bakeBark = (renderer) => (baked ??= press(renderer, RECIPES, { bark: 8, litter: 6 }, sheet));

// 幾何可以帶一項 grainway：x 說長邊是哪一軸（0 是 y、1 是 z、2 是 x），y 是貼近地面的程度，苔長在那裡，z 是凹得多深。
// 沒帶的讀到零，就是直立的圓柱。
export function barky(s) {
  s.uniforms.barkT = sheet.bark;
  s.vertexShader =
    'attribute vec3 grainway;varying vec3 strataPos,barkP,barkN,barkA,barkL;varying vec4 barkQ;\n' +
    s.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
 vec4 rockCoord=vec4(position,1.);mat3 pose=mat3(1.);vec3 stretch=vec3(1.),origin=vec3(0.);
 #ifdef USE_INSTANCING
 rockCoord=instanceMatrix*rockCoord;pose=mat3(instanceMatrix);origin=instanceMatrix[3].xyz;
 stretch=vec3(length(pose[0]),length(pose[1]),length(pose[2]));
 #endif
 strataPos=rockCoord.xyz;
 // 換成實際的公尺數。第三個分量順著木紋。
 vec3 lp=position*stretch,ln=normal/stretch;float broad;
 mat3 facing=mat3(pose[0]/stretch.x,pose[1]/stretch.y,pose[2]/stretch.z);
 float upward=normalize(facing*ln).y;
 facing=normalMatrix*facing;
 if(grainway.x>1.5){barkP=lp.zyx;barkN=ln.zyx;barkA=facing[2];barkL=facing[0];broad=1.;}
 else if(grainway.x>.5){barkP=lp.yxz;barkN=ln.yxz;barkA=facing[1];barkL=facing[2];broad=.5*min(stretch.x,stretch.y);}
 else {barkP=lp.xzy;barkN=ln.xzy;barkA=facing[0];barkL=facing[1];broad=min(stretch.x,stretch.z);}
 float seedAt=fract(dot(origin,vec3(.137,.071,.193)));
 // 粗的樹皮塊大，細枝的紋路跟著縮小。
 float tile=clamp(broad*1.05,.22,5.6);
 barkP=barkP/tile+seedAt*vec3(3.7,5.3,2.9);
 barkQ=vec4(tile,grainway.y,upward,grainway.z);`,
    );
  s.fragmentShader =
    `uniform sampler2D barkT;varying vec3 strataPos,barkP,barkN,barkA,barkL;varying vec4 barkQ;\n` +
    swiftNoise +
    s.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
 vec3 barkF=normalize(barkN),barkDx=dFdx(barkP),barkDy=dFdy(barkP);
 // 側面朝哪邊就從哪邊貼。交界很窄，權重小的不讀。
 vec2 w=barkF.yx*barkF.yx;w*=w;w*=w;w=(w+1.e-5)/(w.x+w.y+2.e-5);
 vec4 rind=vec4(0.),t;vec3 lean=vec3(0.);
 if(w.x>.02){t=textureGrad(barkT,barkP.xz,barkDx.xz,barkDy.xz);rind+=w.x*t;lean+=w.x*vec3(t.x-.5,0.,t.y-.5);}
 if(w.y>.02){t=textureGrad(barkT,barkP.yz,barkDx.yz,barkDy.yz);rind+=w.y*t;lean+=w.y*vec3(0.,t.x-.5,t.y-.5);}
 rind/=step(.02,w.x)*w.x+step(.02,w.y)*w.y;
 // 貼著樹看時再疊一層小尺寸的纖維，近處才不糊。
 float near_=1.-smoothstep(5.,17.,length(vViewPosition));
 if(near_>0.){
  vec2 q=(w.x>w.y?barkP.xz:barkP.yz)*vec2(4.7,4.1)+.37,qx=(w.x>w.y?barkDx.xz:barkDx.yz)*vec2(4.7,4.1),qy=(w.x>w.y?barkDy.xz:barkDy.yz)*vec2(4.7,4.1);
  t=textureGrad(barkT,q,qx,qy);
  rind.b+=near_*.75*(t.b-.5);rind.a=max(rind.a,near_*.55*t.a);
  lean+=near_*.7*(w.x>w.y?vec3(t.x-.5,0.,t.y-.5):vec3(0.,t.x-.5,t.y-.5));
 }
 // 整棵樹的明暗與苔斑，隔遠了還看得到。
 vec4 patch_=texture2D(barkT,(strataPos.xz*vec2(.8,1.1)+strataPos.y*vec2(.45,.31))/31.);
 float vein=clamp(rind.b*.8+.35*(patch_.b-.5)+.1,0.,1.),flake=patch_.b,grit=rind.b;
 float tone=smoothstep(.08,.92,vein);
 vec3 rindHue=mix(vec3(.38,.31,.27),vec3(1.34,1.27,1.16),tone)*(1.-.74*rind.a);
 // 乾燥的硬皮褪成灰褐色。
 diffuseColor.rgb=mix(diffuseColor.rgb,dot(diffuseColor.rgb,vec3(.3,.6,.1))*vec3(1.14,1.,.84),.25+.35*tone);
 diffuseColor.rgb*=rindHue*(1.-.55*barkQ.w);
 float mossy=smoothstep(.40,.72,.62*max(0.,barkQ.z)+.50*barkQ.y+1.15*(patch_.b-.46)+.34*(rind.b-.5)+.10*rind.a);
 vec3 mossHue=mix(vec3(.030,.058,.012),vec3(.150,.225,.040),smoothstep(.15,.85,rind.b*.7+patch_.r*.3));
 diffuseColor.rgb=mix(diffuseColor.rgb,mossHue*(1.-.5*barkQ.w)*(1.-.45*rind.a),.86*mossy);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor+.05*mossy,0.,1.);')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
 vec3 sideB=cross(barkA,barkL),bumpy=(barkA*lean.x+sideB*lean.y+barkL*lean.z)*(1.-.45*mossy);
 bumpy-=normal*dot(bumpy,normal);
 normal=normalize(normal-bumpy*2.1);`,
      );
}
// 林地：苔和落葉，從正上方貼。陡坡很少，稍微拉長看不出來。
export function mossy(s) {
  s.uniforms.litterT = sheet.litter;
  s.vertexShader = 'varying vec3 strataPos;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n strataPos=position;');
  s.fragmentShader =
    'uniform sampler2D litterT;uniform highp mat3 normalMatrix;varying vec3 strataPos;\n' +
    s.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
 float close=1.-smoothstep(24.,70.,length(vViewPosition));
 vec2 floor_=strataPos.xz;
 vec4 far_=texture2D(litterT,floor_/41.),wide=texture2D(litterT,floor_.yx/13.7+.31),tight=mix(vec4(.5,.5,.5,0.),texture2D(litterT,floor_/3.3),close);
 float vein=tight.b,grit=tight.b,flake=wide.b;
 float tone=clamp(.5+1.3*(tight.b-.5)*(1.-tight.a)+1.0*(wide.b-.5)*(1.-wide.a)+.9*(far_.b-.5),0.,1.);
 diffuseColor.rgb*=mix(vec3(.30,.33,.25),vec3(.98,1.02,.72),smoothstep(.05,.95,tone));
 // 落葉由褐到暗金，只在葉子堆著的地方。
 vec3 leafHue=mix(vec3(.050,.026,.012),vec3(.235,.135,.040),tight.b*tight.b);
 diffuseColor.rgb=mix(diffuseColor.rgb,leafHue,.82*tight.a);
 vec2 slope_=(tight.xy-.5)*1.15*close+(wide.yx-.5)*.5;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
 normal=normalize(normal-normalMatrix*vec3(slope_.x,0.,slope_.y));`,
      );
}

// 巨木：根部撐開成幾道板根，往上收細，樹身帶著淺淺的凹槽，微微扭轉。半徑和高都是一。
function colossus(seed) {
  const rand = random(seed),
    sides = 48,
    rows = 20,
    ribs = Array.from({ length: 5 }, (_, k) => [(k + 0.55 * (rand() - 0.5)) * ((2 * Math.PI) / 5), 0.75 + 0.65 * rand(), 8 + 7 * rand(), 15 + 12 * rand()]),
    g = new T.CylinderGeometry(1, 1, 1, sides, rows, true),
    p = g.attributes.position,
    way = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    // 貼近地面的圈數密一些。
    const t = (p.getY(i) + 0.5) ** 2.1,
      a0 = g.attributes.uv.getX(i) * 2 * Math.PI,
      a = a0 + 0.35 * t;
    let r = 0.88 - 0.3 * t + 0.1 * Math.exp(-t * 26),
      crest = 0;
    for (const [at, reach, fall, tight] of ribs) {
      const c = Math.max(0, Math.cos(a0 - at - 0.5 * t));
      r += reach * c ** tight * Math.exp(-t * fall) + 0.17 * c ** 7 * (1 - 0.7 * t);
      crest = Math.max(crest, c ** 9);
    }
    r += 0.028 * Math.sin(a0 * 9 + seed + t * 6);
    p.setXYZ(i, r * Math.sin(a) + 0.2 * Math.sin(t * 3 + seed) * t, t, r * Math.cos(a) + 0.16 * Math.sin(t * 4.1) * t);
    way[i * 3 + 1] = Math.exp(-t * 9);
    // 板根之間凹進去，照不到光。
    way[i * 3 + 2] = (1 - crest) * (0.45 + 0.55 * Math.exp(-t * 7));
  }
  g.setAttribute('grainway', new T.BufferAttribute(way, 3));
  g.computeVertexNormals();
  // 首尾兩排是同一條接縫，法線取平均，才看不到一條直線。
  const n = g.attributes.normal,
    v = new T.Vector3(),
    q = new T.Vector3();
  for (let k = 0; k <= rows; k++) {
    const i = k * (sides + 1),
      j = i + sides;
    v.fromBufferAttribute(n, i).add(q.fromBufferAttribute(n, j)).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    n.setXYZ(j, v.x, v.y, v.z);
  }
  // 五十公尺外隔兩排取一點，一百多公尺外再省一半，那裡已經在霧裡。
  const every = (u, v) => {
    const list = [];
    for (let y = 0; y < rows; y += v)
      for (let x = 0; x < sides; x += u) {
        const a = y * (sides + 1) + x,
          b = a + v * (sides + 1);
        list.push(a, b, a + u, b, b + u, a + u);
      }
    return Uint32Array.from(list);
  };
  ladders.set(p, [
    { index: every(4, 5), px: 1100 },
    { index: every(2, 2), px: 2300 },
  ]);
  return g;
}
export const colossi = [3, 11, 29].map(colossus);
// 替已有的幾何標出木紋沿哪一軸。
export function alongGrain(g, axis, low = 0) {
  const way = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < way.length; i += 3) (way[i] = axis), (way[i + 1] = low);
  g.setAttribute('grainway', new T.BufferAttribute(way, 3));
  return g;
}
