import { T, matte } from './kit.js';
import { dusk } from './sky.js';

// 黃昏的燈火。窗光寫進原有玻璃的著色器，不增加繪製。光暈和地面光斑只在黃昏送出，
// 白天整批略過。
const flat = new T.PlaneGeometry(2, 2);

// 同一扇窗的幾片玻璃落在同一格，一起亮或一起暗。每戶亮度和色溫略有不同。
export function lampLit(material, { strength = 1, steady = false } = {}) {
  // 原材質若已改過著色器，先照舊套用，再加窗光。
  const base = material.onBeforeCompile,
    key = material.customProgramCacheKey.call(material);
  material.onBeforeCompile = (s, renderer) => {
    base.call(material, s, renderer);
    s.uniforms.nightfall = dusk;
    s.uniforms.lampPower = { value: strength };
    s.vertexShader = s.vertexShader
      .replace('void main() {', 'varying vec3 hearth;\nvoid main() {')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        hearth=vec3(1.,.5,position.y);
        #if defined(USE_INSTANCING) && ${steady ? 0 : 1}
          vec3 sill=floor((modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz/vec3(3.7,3.3,3.7));
          float home=fract(sin(dot(sill,vec3(12.9898,78.233,37.719)))*43758.5453);
          hearth.xy=vec2(smoothstep(.27,.34,home)*(.42+.58*fract(home*31.)),fract(home*53.));
        #endif`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'uniform float nightfall,lampPower;varying vec3 hearth;\nvoid main() {')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if(nightfall>0.){
          // 有的人家點油燈，偏橙紅，有的點白蠟燭，偏淡金。
          vec3 flame=mix(vec3(1.,.19,.022),vec3(.96,.38,.09),hearth.y);
          float room=(.72-.46*hearth.z)*(.5+1.15*dot(diffuseColor.rgb,vec3(.3,.5,.2)));
          totalEmissiveRadiance+=nightfall*lampPower*hearth.x*room*flame;
        }`,
      );
  };
  material.customProgramCacheKey = () => key + 'floor43-lamplit' + steady;
  return material;
}

// 塔身長窗，黃昏時由塔內燈火照亮。
export const embrasure = lampLit(matte.clone(), { strength: 3.6, steady: true });

const light = (vertex, fragment, blending) => {
  const m = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    ...blending,
    uniforms: { dusk },
    vertexShader: `varying vec2 q;varying float near;
    void main(){
      mat4 m=modelMatrix;
      #ifdef USE_INSTANCING
        m=modelMatrix*instanceMatrix;
      #endif
      ${vertex}
    }`,
    fragmentShader: `uniform float dusk;varying vec2 q;varying float near;
    void main(){
      float d=dot(q,q);
      if(d>1.) discard;
      ${fragment}
    }`,
  });
  m.userData.glow = true;
  m.visible = false;
  return m;
};
// 乘上原有畫面，讓受光的牆面和石縫保有原來的紋理，不會蒙上一層白霧。
const lamplight = { blending: T.CustomBlending, blendSrc: T.DstColorFactor, blendDst: T.OneFactor };
// 燈周圍的牆面。面向鏡頭，略往前移，避免切進牆裡。
const halo = light(
  `q=position.xy;
  vec4 e=viewMatrix*vec4(m[3].xyz,1.);
  float r=length(m[0].xyz),far=length(e.xyz);
  e.xyz*=1.-min(r*.72,far*.4)/far;
  e.xy+=position.xy*r;
  near=1./(1.+far*far*.00006);
  gl_Position=projectionMatrix*e;`,
  `float g=(1.-d)*(1.-d);
  gl_FragColor=vec4(vec3(1.75,.74,.16)*dusk*near*g,1.);`,
  lamplight,
);
export const shine = (b, x, y, z, r = 1.5) => b.add(flat, halo, 0xffffff, x, y, z, r, r, r);

const flames = [];
// 燈罩本身在黃昏調亮，白天維持原值。
export const kindle = (material, evening) => flames.push([material, material.emissiveIntensity, evening]);
