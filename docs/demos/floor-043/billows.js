// 招式的塵土、火團、水花、氣浪和水冠。每一種都是一池用完再輪的實例，飛行全在著色器裡算。
import { T } from './kit.js';
import { onStage } from './foes.js';
import { DUST, dustUniforms } from './dust.js';

const { min, max, random, PI } = Math;
const grain = `float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.2)))*43758.5);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return n(p)*.55+n(p*2.1+7.)*.29+n(p*4.7-3.)*.16;}
`;
const over = { transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor };

// seat 位置和半徑，span 起點、長短、花紋、濃度，drift 初速和漲多大，tone 顏色和地面高度，heat 是火團的溫度。
const cloud = {
  vertexShader: `attribute vec4 seat,span,drift,tone;attribute float heat;uniform float now;uniform vec3 sun;varying vec2 at;varying vec3 c,l;varying vec2 rise;varying vec3 eye;varying float k,seed,hot,a,age;
void main(){float t=now-span.x;k=t/span.y;at=uv*2.-1.;seed=span.z;hot=heat;c=tone.rgb;age=t;
if(t<0.||k>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
float e=(1.-exp(-2.2*t))/2.2,r=min(2.6,seat.w+drift.w*(1.-exp(-2.2*t)));
vec3 p=seat.xyz+drift.xyz*e+vec3(0.,(heat>0.?1.7:.22)*t*t/(1.+t),0.);p.y=max(p.y,tone.w+r*.32);
vec4 v=viewMatrix*vec4(p,1.);v.xy+=at*r*(heat>0.?vec2(1.45,2.1):vec2(1.3));l=normalize((viewMatrix*vec4(sun,0.)).xyz);
// 碰到地面的那一側先淡掉，貼近鏡頭也淡掉，不擋住預警。
rise=vec2(p.y-tone.w+at.y*r*1.3*viewMatrix[1][1],.55*r+.12);a=span.w*smoothstep(1.4,4.6,-v.z);eye=v.xyz;gl_Position=projectionMatrix*v;}`,
  fragmentShader: `varying vec2 at;varying vec3 c,l;varying vec2 rise;varying vec3 eye;varying float k,seed,hot,a,age;uniform vec3 air;
${grain}${DUST}
void main(){float s=seed+k*.7*(fract(seed)>.5?1.:-1.);vec2 p=mat2(cos(s),-sin(s),sin(s),cos(s))*at;float d=length(at);if(d>1.)discard;
vec2 q=p*1.6+seed*7.;float w=fbm(q+vec2(0.,-k*.8)),u=fbm(q+vec2(.22,.0)),v=fbm(q+vec2(0.,.22));
// 火撕得比塵土碎。
float f=smoothstep(.98,.2,d+(w-.5)*(hot>0.?2.3:1.75))*smoothstep(1.,.72,d);f*=smoothstep(k*.8-.12,k*.8+.2,w+.28);if(f<.012)discard;
// 用雜訊的坡度當作鼓起來的法線，受光面亮、背光面暗，看起來是一團而不是一片。
vec3 m=normalize(vec3(at+(vec2(w-u,w-v)*mat2(cos(s),sin(s),-sin(s),cos(s)))*3.4,.35+sqrt(max(0.,1.-d*d))));
vec3 o=dusty(c,air,eye,m,l,f,w);
float z=f*a*smoothstep(.03,rise.y,rise.x)*smoothstep(0.,.07,k)*(1.-smoothstep(.55,1.,k))*clearing(eye,age);
if(hot<=0.){gl_FragColor=vec4(o*z,z);return;}
// 火：中心黃白，外圍橙紅，燒完剩黑煙。
float g=hot*(1.15-1.25*k)*(.35+.95*w)*(1.2-.7*d);
vec3 glow=vec3(1.9,.34,.04)*smoothstep(.16,.62,g)+vec3(.8,.85,.2)*smoothstep(.55,1.05,g);
vec3 ash=dusty(vec3(.07,.055,.05),air,eye,m,l,f,w);float b=smoothstep(.1,.5,g);gl_FragColor=vec4(mix(ash,glow,b)*z,z*mix(.8,.5,b));}`,
};
// 一圈被擠開的空氣。用雜訊扯斷，不是完整的圓圈。
const gust = {
  vertexShader: `attribute vec4 seat,span,drift,tone;uniform float now;varying vec2 at;varying vec3 c;varying float k,seed,a;
void main(){float t=now-span.x;k=t/span.y;at=uv*2.-1.;seed=span.z;c=tone.rgb;if(t<0.||k>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
vec3 n=normalize(drift.xyz),s=normalize(cross(abs(n.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.),n)),u=cross(n,s);
float g=1.-k;float r=seat.w*(.12+.88*(1.-g*g*g));vec4 v=viewMatrix*vec4(seat.xyz+(s*at.x+u*at.y)*r,1.);a=span.w*smoothstep(1.2,4.,-v.z);gl_Position=projectionMatrix*v;}`,
  fragmentShader: `varying vec2 at;varying vec3 c;varying float k,seed,a;uniform vec3 air;
${grain}
void main(){float d=length(at),t=atan(at.y,at.x);if(d>1.)discard;float w=fbm(vec2(t*2.2+seed*3.,d*5.-k*3.)),x=.9+.09*(w-.5);
float f=smoothstep(x-.26,x,d)*smoothstep(1.,x,d);f=f*f*smoothstep(.3,.72,w+.12)*(1.-k)*(1.-k)*a;gl_FragColor=vec4(mix(c,vec3(.9),.72)*air*f,f*.8);}`,
};
function pool(count, shader, uniforms, heated) {
  const quad = new T.PlaneGeometry(1, 1),
    g = new T.InstancedBufferGeometry(),
    make = (name, size) => g.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(T.DynamicDrawUsage)).attributes[name];
  g.index = quad.index;
  g.attributes.position = quad.attributes.position;
  g.attributes.uv = quad.attributes.uv;
  const [seat, span, drift, tone] = ['seat', 'span', 'drift', 'tone'].map((k) => make(k, 4)),
    heat = heated && make('heat', 1),
    all = [seat, span, drift, tone, heat].filter(Boolean);
  for (let i = 0; i < count; i++) span.setX(i, -99);
  g.instanceCount = count;
  const m = onStage(new T.Mesh(g, new T.ShaderMaterial({ ...shader, ...over, uniforms })));
  let next = 0,
    last = 0;
  return {
    m,
    put(now, p, r, life, dense, v, grow, c, floor, hot = 0) {
      seat.setXYZW(next, p.x, p.y, p.z, r);
      span.setXYZW(next, now, life, random() * 40, dense);
      drift.setXYZW(next, v.x, v.y, v.z, grow);
      tone.setXYZW(next, ...c, floor);
      heat?.setX(next, hot);
      next = (next + 1) % count;
      for (const o of all) o.needsUpdate = true;
      last = max(last, now + life);
    },
    tick: (now) => (m.visible = now < last),
    clear() {
      for (let i = 0; i < count; i++) span.setX(i, -99);
      span.needsUpdate = true;
      last = 0;
    },
  };
}
// 水冠：一圈水牆往外張開，頂端碎成一齒一齒。
const crown = {
  vertexShader: `uniform float k,wide,tall,seed;varying vec2 at;varying float deep;
void main(){at=uv;float g=uv.x*6.28318,v=uv.y,z=wide*(1.-pow(1.-min(1.,k/.75),3.)),h=tall*sin(3.14159*pow(clamp(k,0.,1.),.62));
float j=.62+.3*sin(g*17.+1.7*sin(g*3.+seed))*v+.34*sin(g*5.+seed)*sin(g*2.+.5)+.16*sin(g*31.)*v*v;
vec3 p=vec3(sin(g),0.,cos(g))*z*(.8+.16*v+.3*v*v)*(1.+.05*sin(g*7.+seed))+vec3(0.,h*v*max(.15,j),0.);
vec4 q=modelViewMatrix*vec4(p,1.);deep=-q.z;gl_Position=projectionMatrix*q;}`,
  fragmentShader: `uniform float k,seed;uniform vec3 air;varying vec2 at;varying float deep;
${grain}
void main(){float w=fbm(vec2(at.x*60.,at.y*4.-k*6.+seed)),o=smoothstep(.35,1.,at.y+.5*(w-.5))+.6*smoothstep(.6,.8,w)+.4*k;
float a=(.72-.25*at.y)*smoothstep(1.,.5,k)*smoothstep(0.,.08,k)*smoothstep(0.,.1,at.y)*smoothstep(.12,.42,w+.35-.3*k)*smoothstep(1.,3.6,deep);
gl_FragColor=vec4(mix(vec3(.07,.3,.42),vec3(.82,.94,1.),clamp(o,0.,1.))*air*a,a);}`,
};

export function createBillows({ root, sun, amount }) {
  const now = { value: 0 },
    air = { value: new T.Color(1, 1, 1) },
    beam = { value: new T.Vector3(0.3, 0.9, 0.2) },
    clouds = pool(Math.ceil(760 * amount), cloud, { now, air, sun: beam, ...dustUniforms }, true),
    gusts = pool(48, gust, { now, air }),
    crowns = Array.from({ length: 5 }, () => {
      const m = onStage(new T.Mesh(new T.PlaneGeometry(1, 1, 96, 8), new T.ShaderMaterial({ ...crown, ...over, uniforms: { k: { value: 1 }, wide: { value: 1 }, tall: { value: 1 }, seed: { value: 0 }, air } })));
      m.visible = false;
      m.life = 1;
      return m;
    });
  clouds.m.renderOrder = 3;
  gusts.m.renderOrder = 3;
  root.add(clouds.m, gusts.m, ...crowns);
  return {
    cloud: (...o) => clouds.put(now.value, ...o),
    gust: (p, axis, r, life, power, c) => gusts.put(now.value, p, r, life, power, axis, 0, c, 0),
    crown(p, wide, tall, life) {
      const m = crowns.reduce((a, b) => (b.material.uniforms.k.value > a.material.uniforms.k.value ? b : a)),
        u = m.material.uniforms;
      m.position.set(p.x, p.y, p.z);
      m.life = life;
      Object.assign(u.wide, { value: wide });
      u.tall.value = tall;
      u.seed.value = random() * 2 * PI;
      u.k.value = 0;
      m.visible = true;
    },
    update(t, dt, tint) {
      now.value = t;
      if (tint) air.value.copy(tint);
      if (sun?.target) beam.value.copy(sun.position).sub(sun.target.position).normalize();
      let astir = clouds.tick(t);
      astir = gusts.tick(t) || astir;
      for (const m of crowns) {
        const k = m.material.uniforms.k;
        k.value = min(1, k.value + dt / m.life);
        m.visible = k.value < 1;
        astir ||= m.visible;
      }
      return astir;
    },
    clear() {
      clouds.clear();
      gusts.clear();
      for (const m of crowns) ((m.material.uniforms.k.value = 1), (m.visible = false));
    },
  };
}
