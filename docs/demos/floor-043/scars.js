// 天坑地上留得住的痕跡：劈開的裂紋、拖出來的刮痕、燒黑的地方。
// 全畫在一張從正上方往下看的圖裡，地面讀一次就好，留多少道都不會變重。
// 圖上一格五公分，細處的毛邊由岩石自己的紋理補出來。x 是刻進去多深，y 是燒得多黑。
import { T } from './kit.js';
import { center } from './layout.js';
import { aside } from './strata.js';

const WIDE = 98,
  { sin, cos, hypot, atan2 } = Math;
export const scarMap = { value: null },
  // 還沒有痕跡時地面連圖都不讀。
  scarred = { value: 0 };
export const SCAR_AT = `((vW.xz-vec2(${center[0].toFixed(4)},${center[2].toFixed(4)}))/${WIDE.toFixed(1)}+.5)`;

export const grain = `float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.2)))*43758.5);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
`;
// 裂紋的形狀。當下噴著火光的那一道和留在地上的那一道用同一段，才會剛好疊在一起。o 是縫，g 是縫邊的光，thin 是縫有多細，fine 是最細不能細過多少。
export const crackShape = `if(line>.5){float y=at.y*.5+.5,x=abs(at.x+(n(vec2(y*14.,seed))-.5)*.7+(n(vec2(y*46.,seed))-.5)*.25),on=smoothstep(grow*1.05,grow*1.05-.06,y)*smoothstep(0.,.04,y);
o=smoothstep(.17*thin,.06*thin,x)*on;g=smoothstep(.4,0.,x)*on;
}else{float d=length(at),a=atan(at.x,at.y);if(d>1.)discard;
for(int i=0;i<3;i++){float k=float(i),c=7.+k*4.,b=a+(n(vec2(d*5.+k*3.,seed+k))-.5)*(.35+d*.45)+(n(vec2(d*17.+k*5.,seed+k*2.))-.5)*.30+(n(vec2(d*43.,seed+k))-.5)*.10+k*.7,s=b/(6.28318/c),q=abs(fract(s)-.5)*6.28318/c*d;
float r=grow*(.95-.22*k),on=step(.3,h(vec2(floor(s),seed+k)))*smoothstep(r,r-.35,d),w=max((.03*(1.-d)+.004)*thin,fine);o=max(o,on*smoothstep(w*1.8,w*.7,q));g=max(g,on*smoothstep(w*4.,0.,q));}
o=max(o,smoothstep(.3,.08,d+.12*n(at*9.+seed))*.5);}`;

const waiting = [];
let blank = false,
  tired = 0;
// 和 strikes.js 的 open 同樣的寫法。
export function gash({ x, z, facing = 0, wide, long, line, heat = 0, seed = 0 }) {
  const ahead = line ? long / 2 : 0;
  waiting.push({ x: x + sin(facing) * ahead, z: z + cos(facing) * ahead, facing, wide, long, line: +!!line, heat, seed });
}
// 刀尖從 a 拖到 b。
export function scrape(a, b, half) {
  const long = hypot(b.x - a.x, b.z - a.z);
  if (long < 0.02) return;
  waiting.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, facing: atan2(b.x - a.x, b.z - a.z), wide: half * 2, long: long + half, line: 2, heat: 0.25, seed: 0 });
}
export function wipe() {
  waiting.length = 0;
  blank = scarred.value > 0;
  scarred.value = 0;
}

let target = null,
  scene,
  sheet,
  stamp,
  fade;
export function openScars(renderer) {
  if (target) return;
  const n = matchMedia('(pointer: coarse)').matches ? 1024 : 2048;
  target = new T.WebGLRenderTarget(n, n, { format: T.RGFormat, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
  target.texture.name = 'f043-scars';
  scarMap.value = target.texture;
  const flat = { depthTest: false, depthWrite: false, transparent: true, toneMapped: false };
  stamp = new T.ShaderMaterial({
    ...flat,
    blending: T.CustomBlending,
    blendEquation: T.MaxEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    uniforms: { spot: { value: new T.Vector4() }, turn: { value: 0 }, line: { value: 0 }, heat: { value: 0 }, seed: { value: 0 } },
    vertexShader: `uniform vec4 spot;uniform float turn;varying vec2 at;void main(){at=position.xy;float s=sin(turn),c=cos(turn);vec2 q=at*spot.zw;gl_Position=vec4((spot.xy+vec2(s*q.y+c*q.x,c*q.y-s*q.x))*${(2 / WIDE).toFixed(6)},0.,1.);}`,
    fragmentShader: `varying vec2 at;uniform vec4 spot;uniform float line,heat,seed;
${grain}
void main(){float o=0.,g=0.,grow=1.,burn=0.,thin=.55,fine=.042/spot.z;
// 一道深的刮口，旁邊跟著兩道斷斷續續的淺痕。
// 橫向用公尺算，最細的線也比圖上一格寬，拖出來才不會斷成一截一截。
if(line>1.5){float m=at.x*spot.z,h=spot.z;o=max(smoothstep(.12,.01,abs(m)),.50*max(smoothstep(.10,.0,abs(m+.62*h)),.8*smoothstep(.10,.0,abs(m-.7*h))));burn=smoothstep(1.,.2,abs(at.x))*heat;}
else{${crackShape}
float far=line>.5?abs(at.x):length(at);burn=heat*smoothstep(1.,.15,far+.35*(n(at*5.+seed)-.5));if(line>.5)burn*=smoothstep(1.,.75,abs(at.y));}
gl_FragColor=vec4(max(o,.30*g),burn,0.,1.);}`,
  });
  // 打得越久，早先的痕跡越淡，地面不會整片都是裂紋。
  fade = new T.ShaderMaterial({ ...flat, blending: T.CustomBlending, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor, uniforms: { k: { value: 0.86 } }, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform float k;void main(){gl_FragColor=vec4(k);}' });
  scene = new T.Scene();
  sheet = new T.Mesh(new T.PlaneGeometry(2, 2), stamp);
  sheet.frustumCulled = false;
  scene.add(sheet);
  scene.matrixWorldAutoUpdate = false;
  blank = true;
  renderer.domElement.addEventListener('webglcontextrestored', wipe);
}
// 每一幀畫面之前呼叫。沒有新的痕跡就什麼也不做。
export function flushScars(renderer) {
  if (!target || !(waiting.length || blank)) return;
  if (blank) {
    // 用一片全黑蓋掉，不靠清除色，免得動到主畫面的設定。
    fade.uniforms.k.value = 0;
    sheet.material = fade;
    aside(renderer, target, scene, false);
    fade.uniforms.k.value = 0.86;
    blank = false;
  }
  for (const o of waiting.splice(0, 12)) {
    tired += o.line === 2 ? 0.06 : 1;
    if (tired > 6) {
      tired = 0;
      sheet.material = fade;
      aside(renderer, target, scene, false);
    }
    const u = stamp.uniforms;
    u.spot.value.set(o.x - center[0], o.z - center[2], o.wide / 2, o.long / 2);
    u.turn.value = o.facing;
    u.line.value = o.line;
    u.heat.value = o.heat;
    u.seed.value = o.seed;
    sheet.material = stamp;
    aside(renderer, target, scene, false);
    scarred.value = 1;
  }
}
