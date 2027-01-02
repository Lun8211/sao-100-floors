// 火境的地面和石頭：冷掉的黑色玄武岩，和在裡面慢慢流的熔岩。岩石用 crag.js 那張圖，熔岩多一張結殼的圖。
// 熔岩在哪裡全看 lava-plan.js 的表，步行也照同一張表擋人。
import { T } from './kit.js';
import { RECIPES, press } from './strata.js';
import { FAR, LEFT, NEAR, NR, NX, CELL, table } from './lava-plan.js';
import { clock } from './field-events.js';
import { step } from './layout.js';

const flat = (bytes) => {
  const t = new T.DataTexture(new Uint8Array(bytes), 1, 1, T.RGBAFormat);
  t.needsUpdate = true;
  return { value: t };
};
const sheet = { lava: flat([128, 128, 60, 40]) },
  banks = flat([255, 255, 255, 255]),
  still = { value: 1 };
let baked = null;
export const bakeMagma = (renderer) => (baked ??= press(renderer, { lava: RECIPES.lava }, { lava: 9 }, sheet));
// 地形搭好時才算這張表，城裡的人不必等。
export function pourLava() {
  if (banks.value.image.width > 1) return;
  const t = new T.DataTexture(table(), NX, NR, T.RedFormat);
  t.minFilter = t.magFilter = T.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  banks.value = t;
}
const f = (n) => n.toFixed(5),
  a = 3 * step;
const BANK = `
uniform sampler2D bankT;
// 離岸幾公尺，熔岩裡是負的。q 是 (x, r)。
float bank(vec2 q){return (texture2D(bankT,(q-vec2(${f(LEFT - CELL / 2)},${f(NEAR - CELL / 2)}))/vec2(${f(NX * CELL)},${f(NR * CELL)})).r-.5)*${f(2 * FAR)};}
`;
export function magma(s, instanced) {
  Object.assign(s.uniforms, { bankT: banks, lavaT: sheet.lava, lavaClock: clock, lavaPace: still });
  if (instanced) {
    s.vertexShader = 'varying vec2 bankAt;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
 {vec4 q=modelMatrix*rockCoord;bankAt=vec2(q.x*${f(Math.cos(a))}+q.z*${f(Math.sin(a))},q.x*${f(Math.sin(a))}-q.z*${f(Math.cos(a))});}`);
    // 靠近熔岩的石頭，朝下和側面被映紅。
    s.fragmentShader = BANK + 'varying vec2 bankAt;\n' + s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
 {float off=max(0.,bank(bankAt));totalEmissiveRadiance+=vec3(1.,.21,.03)*(.05+.75*grit)*exp(-off*.55)*clamp(.62-.6*rockN.y,0.,1.)*.85;}`,
    );
    return;
  }
  s.fragmentShader = BANK + 'uniform sampler2D lavaT;uniform float lavaClock,lavaPace;\n' + s.fragmentShader
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
 vec3 eye_=vec3(cameraPosition.x*${f(Math.cos(a))}+cameraPosition.z*${f(Math.sin(a))},cameraPosition.y,cameraPosition.z*${f(Math.cos(a))}-cameraPosition.x*${f(Math.sin(a))}),ray=strataPos-eye_;
 float high=smoothstep(420.,1500.,cameraPosition.y);
 vec2 here=vec2(strataPos.x,-strataPos.z),slant=vec2(ray.x,-ray.z)/max(-ray.y,.2*length(ray));
 // 岸邊坑坑巴巴，不是一條平滑的線。
 float ragged=.75*(wide.b-.5)+.42*(tight.b-.5)*close,off=bank(here)-2.5*high;
 vec3 fire=vec3(0.);float melt=0.,wall=0.;vec2 ripple=vec2(0.);
 // 底下還熱著的地方，大裂縫裡透出暗紅。
 float ember=smoothstep(.44,.60,vast+.16*(wide.b-.5))*(1.-high);
 float crack=max(.5*wide.a*wide.a*wide.a*(1.-close),.85*smoothstep(.42,.96,tight.a)*close);
 fire+=vec3(.92,.125,.009)*crack*ember*(.75+.25*sin(lavaClock*.5+vast*40.));
 if(off<9.){
  float rim=off+ragged;
  if(rim<0.){
   // 熔岩面比地面低半公尺，斜著看過去，對岸露出一截岸壁。
   vec2 deep=here+slant*.55;float inner=bank(deep)-2.5*high+ragged;
   wall=smoothstep(-.10,.06,inner);melt=1.-wall;
   float t=lavaClock*lavaPace;
   vec2 drift=vec2(.25*sin(deep.y*.021),1.);
   vec4 A=texture2D(lavaT,deep/8.3+drift*t*.011),B=texture2D(lavaT,deep/23.+drift*t*.0065+.31);
   // 岸邊先結殼，河心還是亮的，一塊塊黑殼浮在上面。
   float core=smoothstep(-.3,-4.2,inner),raft=smoothstep(.30,.62,B.b*.75+A.b*.45-.34*core+.10);
   float seam=A.a*A.a*(.55+1.1*B.a)+.5*B.a*B.a*B.a;
   float heat=mix(.62+.5*B.a+.25*core-.35*A.b,seam,raft);
   heat+=.55*smoothstep(-.55,-.05,inner)*(1.-smoothstep(-.05,.1,inner));
   heat*=.93+.07*sin(t*.8+B.b*17.);
   heat=clamp(heat,0.,1.35);
   ripple=(A.rg-.5)*raft;
   fire=(vec3(.95,.085,.006)*smoothstep(.04,.5,heat)+vec3(1.0,.50,.07)*smoothstep(.38,1.15,heat))*1.35;
   fire=mix(fire,vec3(.95,.17,.02)*(.25+.75*smoothstep(.5,-.06,inner))*(.45+.8*grit),wall);
   diffuseColor.rgb=mix(vec3(.030,.022,.021)*(.5+1.1*A.b),diffuseColor.rgb*.5,wall);
   roughnessFactor=mix(.55,.95,wall);
  }
  // 岸上被烤紅的一圈，紅光從裂縫裡透出來。
  float warm=exp(-max(rim,0.)*.62);
  fire+=(1.-melt)*(1.-wall)*(vec3(1.,.20,.025)*warm*warm*(.05+.30*grit)+vec3(1.4,.30,.03)*tight.a*close*warm*1.1);
  diffuseColor.rgb*=1.-.45*(1.-melt)*smoothstep(1.6,.1,rim);
  // 從高空看，整條河縮成幾個像素，壓暗一些才看得出是熔岩。
  fire*=mix(vec3(1.),vec3(.42,.30,.22),high);
 }`,
    )
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=fire;')
    .replace(
      // 岸邊微微隆起，朝外斜。
      'normal=normalize(normal-normalMatrix*rough_*1.7);',
      `if(off<3.&&off>-1.){vec2 up=vec2(bank(here+vec2(.7,0.))-bank(here-vec2(.7,0.)),bank(here+vec2(0.,.7))-bank(here-vec2(0.,.7)));float lip=smoothstep(3.,1.2,off)*smoothstep(-.4,.6,off);rough_-=vec3(up.x,0.,-up.y)*lip*.16;}
 normal=normalize(normal-normalMatrix*mix(rough_*1.7,vec3(ripple.x,0.,-ripple.y)*1.3,melt));`,
    );
}
