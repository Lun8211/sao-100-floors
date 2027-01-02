// 金境、土境和火境的岩石。一張事先畫好的岩面圖從三個方向各貼一次，陡坡不會再被拉成長條。
// 同一張圖用兩種大小疊起來：小的管腳邊的裂紋和砂粒，大的管整面山壁。岩層照高度一條條橫過去。
import { T } from './kit.js';
import { TOOLS, press } from './strata.js';
import { swiftNoise } from './sky.js';
import { random } from './chance.js';

// 藍是深淺，透明度是裂縫。
const RECIPES = {
  crag: `vec2 q=bend(p,vec2(4),3.,.10);float big=fbm(q,vec2(4),1.),fine=fbm(p,vec2(36),2.);
vec4 c=cells(q,vec2(4,5),7.),t=cells(bend(p,vec2(9),4.,.05),vec2(13,15),8.);
float keep=smoothstep(.46,.68,vn(p,vec2(5),11.)),keep2=smoothstep(.56,.74,vn(p,vec2(7),12.));
float crack=max(smoothstep(.050,.004,c.y)*keep,.75*smoothstep(.055,.006,t.y)*keep2);
vec3 b=dots(p,vec2(58,52),13.);vec3 g=dots(p,vec2(88,82),21.);float pebble=smoothstep(.42,.10,g.x)*step(.62,g.y)*smoothstep(.38,.62,vn(p,vec2(8),22.));float pit=smoothstep(.34,.12,b.x/(.4+b.y))*step(.72,b.z)*smoothstep(.42,.60,vn(p,vec2(6),15.));
o=vec3(.62*big+.20*fine+.16*c.z*smoothstep(0.,.22,c.y)+.07*t.z*smoothstep(0.,.2,t.y)-.24*crack-.10*pit+.09*pebble,clamp(.5+1.15*(big-.5)+.62*(fine-.5)+.20*(c.z-.5)+.16*(t.w-.5)-.16*pit+.20*pebble*(g.z-.35),0.,1.),crack);`,
};
// 岩塊：像被削過幾刀的石頭，每一面都平，稜角磨圓。一顆轉個方向、拉長壓扁，就看不出是同一顆。
export function cobble(seed, detail) {
  const ico = new T.IcosahedronGeometry(1, detail).attributes.position,
    rand = random(seed),
    cuts = Array.from({ length: 14 }, (_, k) => {
      const y = 1 - (2 * (k + 0.5)) / 14,
        a = k * 2.4 + rand() * 0.9,
        q = Math.sqrt(1 - y * y);
      return [new T.Vector3(q * Math.cos(a), y + (rand() - 0.5) * 0.3, q * Math.sin(a)).normalize(), 0.66 + 0.27 * rand()];
    }),
    seen = new Map(),
    at = [],
    index = [],
    p = new T.Vector3();
  for (let n = 0; n < ico.count; n++) {
    p.fromBufferAttribute(ico, n).normalize();
    const key = [p.x, p.y, p.z].map((v) => Math.round(v * 1e4)).join();
    if (!seen.has(key)) {
      let sum = 0;
      for (const [dir, d] of cuts) {
        const c = p.dot(dir);
        if (c > 0.08) sum += Math.exp((-34 * d) / c);
      }
      const r = Math.min(1.08, -Math.log(sum) / 34);
      seen.set(key, at.length / 3);
      at.push(p.x * r, p.y * r * 0.84, p.z * r);
    }
    index.push(seen.get(key));
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(at.filter((_, k) => k % 3 !== 1), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
const blank = new T.DataTexture(new Uint8Array([128, 128, 128, 0]), 1, 1, T.RGBAFormat);
blank.needsUpdate = true;
const sheet = { crag: { value: blank } };
export const crag = sheet.crag;
let baked = null;
export const bakeCrag = (renderer) => (baked ??= press(renderer, RECIPES, { crag: 9 }, sheet));

const LAY = `
uniform sampler2D cragT;uniform highp mat3 normalMatrix;varying vec3 strataPos,cragN;
// 只取朝向最接近的一兩面，權重小的不讀。g 是凹凸往哪邊斜。
vec4 lay(vec3 p,vec3 dx,vec3 dy,vec3 w,out vec3 g){
 vec4 s=vec4(0.),t;g=vec3(0.);
 if(w.x>.004){t=textureGrad(cragT,p.zy,dx.zy,dy.zy);s+=w.x*t;g+=w.x*vec3(0.,t.y-.5,t.x-.5);}
 if(w.y>.004){t=textureGrad(cragT,p.xz,dx.xz,dy.xz);s+=w.y*t;g+=w.y*vec3(t.x-.5,0.,t.y-.5);}
 if(w.z>.004){t=textureGrad(cragT,p.xy,dx.xy,dy.xy);s+=w.z*t;g+=w.z*vec3(t.xy-.5,0.);}
 return s;
}
`;
// 每境的深色、亮色、岩層的淺色帶、平地上的浮土，最後是褪成灰褐的比例。
const HUES = {
  0: ['.34,.31,.31', '1.22,1.17,1.10', '1.12,1.04,.92', '.88,.80,.70', '.62,.16'],
  3: ['.34,.31,.32', '1.50,1.30,1.22', '1.16,1.02,.96', '1.02,.90,.86', '0.,0.'],
  4: ['.36,.31,.31', '1.18,1.08,1.00', '1.28,1.10,.90', '1.02,.88,.74', '.42,.06'],
};
export function craggy(s, i, instanced) {
  const [dark, light, seam, silt, fade] = HUES[i];
  s.uniforms.cragT = sheet.crag;
  s.vertexShader =
    'varying vec3 strataPos,cragN;\n' +
    s.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
 vec4 rockCoord=vec4(position,1.);cragN=normal;
 #ifdef USE_INSTANCING
 rockCoord=instanceMatrix*rockCoord;
 // 各軸縮放不同，法線要除以縮放的平方。
 mat3 turnN=mat3(instanceMatrix);
 cragN=turnN*(normal/vec3(dot(turnN[0],turnN[0]),dot(turnN[1],turnN[1]),dot(turnN[2],turnN[2])));
 #endif
 strataPos=rockCoord.xyz;`,
    );
  s.fragmentShader =
    LAY +
    swiftNoise +
    s.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
 vec3 rockN=normalize(cragN),rockDx=dFdx(strataPos),rockDy=dFdy(strataPos),lean=vec3(0.),leanNear=vec3(0.);
 vec3 w=rockN*rockN;w*=w;w-=min(w.x,min(w.y,w.z));w=(w+1.e-5)/(w.x+w.y+w.z+3.e-5);
 float away2=length(vViewPosition),close=1.-smoothstep(26.,80.,away2),flat_=abs(rockN.y);
 // 整座山的明暗，隔得再遠也看得到。
 float vast=texture2D(cragT,(strataPos.xz+strataPos.y*vec2(.31,.67))/310.).b;
 vec4 wide=lay(strataPos/23.,rockDx/23.,rockDy/23.,w,lean),tight=vec4(.5,.5,.5,0.);
 if(close>0.)tight=mix(tight,lay(strataPos.yzx/3.7+.37,rockDx.yzx/3.7,rockDy.yzx/3.7,w.yzx,leanNear),close);
 leanNear=leanNear.zxy*close;
 // 岩層：同一個高度同一種顏色，邊緣被岩面的起伏打亂。
 float tier=strataPos.y+9.*(vast-.5)+2.6*(wide.b-.5)+.5*(tight.b-.5);
 float band=smoothstep(.40,.60,texture2D(cragT,vec2(tier/${i === 4 ? '74.' : '118.'},.37)).b),steep=1.-smoothstep(.70,.93,flat_);
 vec4 shelf=texture2D(cragT,vec2(tier/26.,.71));float ledge=shelf.b;
 // 硬的岩層凸出來，軟的凹進去。
 lean.y+=(shelf.r-.5)*1.5*steep;
 float flake=clamp(.5+1.25*(wide.b-.5)+.5*(vast-.5),0.,1.),grit=tight.b,vein=clamp(.5+1.4*(tight.b-.5)+.5*(wide.b-.5),0.,1.);
 float gap=max(wide.a*.85*(.35+.65*steep),tight.a*.7*close*(.25+.75*steep));
 float tone=smoothstep(.0,1.,clamp(.5+2.3*(wide.b-.5)+(1.2+.7*steep)*(tight.b-.5)+2.2*(vast-.5),0.,1.));
 ${i === 3 && !instanced ? 'diffuseColor.rgb=vec3(.080,.058,.050);' : ''}
 // 礦石的顏色只留在亮的地方，暗處是普通的灰褐色石頭。
 diffuseColor.rgb=mix(diffuseColor.rgb,dot(diffuseColor.rgb,vec3(.3,.6,.1))*vec3(1.16,.98,.80),mix(vec2(${fade}).x,vec2(${fade}).y,tone));
 vec3 stoneHue=mix(vec3(${dark}),vec3(${light}),tone);
 stoneHue=mix(stoneHue,stoneHue*mix(vec3(.60,.55,.54),vec3(${seam})*1.12,band),${i === 4 ? '.95' : '.75'}*steep);
 stoneHue*=1.-${i === 4 ? '.48' : '.38'}*steep*smoothstep(.52,.40,ledge);
 // 平坦的地方積著被風吹來的細土。
 float dusty=(1.-steep)*smoothstep(.30,.62,vast*.5+wide.b*.5+.25*(grit-.5));
 stoneHue=mix(stoneHue,vec3(${silt})*(.58+.84*grit),.62*dusty);
 diffuseColor.rgb*=stoneHue*(1.-.68*gap*(1.-.6*dusty));`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor+.34*(1.-vein)+.2*gap,0.,1.);')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
 // 凹凸貼著表面走，再轉到鏡頭的方向。
 vec3 rough_=(lean*1.05*(.4+.6*steep)+leanNear*.95)*(1.-.4*dusty);rough_-=rockN*dot(rough_,rockN);
 normal=normalize(normal-normalMatrix*rough_*1.7);`,
      );
}
