// 火、蒸汽和刀光。火苗和汽團各是一池面向鏡頭的薄片，何時亮起、何時散去都在著色器裡算，用完的位置輪流再用。
import { T } from './kit.js';
import { onStage } from './foes.js';
import { DUST, dustUniforms, ward } from './dust.js';

const { sin, cos, min, max, hypot, PI, random } = Math;
const grain = `float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.2)))*43758.5);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
`;
// seat 是位置和大小，span 是點燃時刻、長短、花紋、冷熱，drift 是漂往哪裡、漲多大。
const fire = {
  vertexShader: `attribute vec4 seat,span,drift;uniform float now;varying vec2 at;varying float k,turn,heat,near;
void main(){k=(now-span.x)/span.y;turn=span.z;heat=span.w;at=uv;
if(k<0.||k>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
float grow=smoothstep(0.,.1,k)*(1.-smoothstep(.72,1.,k)*.75),age=k*span.y;
vec3 p=seat.xyz+drift.xyz*age;float s=seat.w*(1.+drift.w*k);
vec3 side=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));
p+=side*s*position.x*(.92+.1*sin(now*8.+turn))+vec3(0.,s*(position.y+.5)*2.1*grow*(1.+.12*sin(now*11.+turn*2.)),0.);
vec4 v=viewMatrix*vec4(p,1.);near=smoothstep(1.2,4.6,-v.z);gl_Position=projectionMatrix*v;}`,
  // 疊在一起也守住橘紅色，不會加到全白。貼近鏡頭的火淡掉，看得見後面的人。
  fragmentShader: `varying vec2 at;varying float k,turn,heat,near;uniform float now;
${grain}
void main(){vec2 p=vec2(at.x*2.-1.,at.y);float w=n(vec2(p.x*2.6+turn,p.y*3.-now*3.4+turn))*.65+n(vec2(p.x*6.+turn,p.y*7.-now*5.6))*.35;
p.x+=(w-.5)*(.35+1.1*p.y);float body=1.-abs(p.x)/max(.02,.74*(1.-p.y)*(.12+1.7*pow(p.y+.02,.5)));
float f=smoothstep(0.,.5,body)*(1.-smoothstep(.45,1.12,p.y+w*.42))*smoothstep(0.,.3,at.y+.12*w);
// 火舌往上走會被扯斷，不是一整根。
float rip=n(vec2(p.x*4.4-turn,p.y*4.2-now*6.4));f*=smoothstep(-.12,.3,rip+.62-p.y*1.05);if(f<.01)discard;
f*=1.-smoothstep(.8,1.,k);
vec3 rim=vec3(1.45,.2,.02),core=mix(vec3(1.8,.62,.08),vec3(2.2,1.1,.26),heat);f*=near;
gl_FragColor=vec4(mix(rim,core,smoothstep(.3,1.05,f*(1.25-p.y)*(.45+1.1*w)))*f,f*.8);}`,
};
const steam = {
  vertexShader: `attribute vec4 seat,span,drift;uniform float now;uniform vec3 sun;varying vec2 at;varying vec3 eye,l;varying float k,turn,ash,near,low,since;
void main(){k=(now-span.x)/span.y;turn=span.z;ash=span.w;at=uv*2.-1.;
if(k<0.||k>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
float age=k*span.y;since=age;vec3 p=seat.xyz+drift.xyz*age*(1.-.25*k);float s=seat.w*(.35+drift.w*sqrt(k));l=normalize((viewMatrix*vec4(sun,0.)).xyz);
vec4 v=viewMatrix*vec4(p,1.);v.xy+=(uv-.5)*s;low=(uv.y-.5)*s*viewMatrix[1][1];
// 沙塵貼著地面散開，團塊大，要照離地多高來淡，不然會切出一道平邊。
low=ash<-.5?smoothstep(-.2,1.,low+drift.y*age*(1.-.25*k)):smoothstep(-1.15,.15,low);near=smoothstep(.7,3.4,-v.z);eye=v.xyz;gl_Position=projectionMatrix*v;}`,
  fragmentShader: `// 圓到邊上一定要淡完，貼地的那一側也先淡掉，不露出薄片的直邊。
varying vec2 at;varying vec3 eye,l;varying float k,turn,ash,near,low,since;uniform float now,thin;uniform vec3 air;
${grain}${DUST}
void main(){float a=turn+k*.8*(fract(turn)>.5?1.:-1.);vec2 p=mat2(cos(a),-sin(a),sin(a),cos(a))*at;float d=length(p);
float w=n(p*1.7+turn*7.)*.6+n(p*4.1-turn*3.+k)*.4;float f=smoothstep(1.,.15,d+(w-.5)*.9)*smoothstep(1.,.6,d)*low;if(f<.01)discard;
float o=f*smoothstep(0.,.12,k)*(1.-smoothstep(.45,1.,k))*near*thin*mix(.42,.6,clamp(ash,0.,1.))*clearing(eye,since);
// 一點五以上是藥罐蟲的琥珀毒霧。
vec3 tone=(ash>1.5?vec3(1.,.6,.16):ash<-.5?vec3(.8,.53,.33):mix(vec3(.93,.9,.86),vec3(.2,.17,.15),ash));
// 和招式的塵土一樣用雜訊的坡度當法線，看起來是一團，不是一片灰。
vec2 e=vec2(.24,0.),g=p*1.7+turn*7.;vec2 b=vec2(w-n(g+e)*.6-n(p*4.1-turn*3.+k+e*2.4)*.4,w-n(g+e.yx)*.6-n(p*4.1-turn*3.+k+e.yx*2.4)*.4)*mat2(cos(a),sin(a),-sin(a),cos(a));
vec3 m=normalize(vec3(at+b*2.6,.4+sqrt(max(0.,1.-d*d))));
gl_FragColor=vec4(dusty(tone,air,eye,m,l,f,w)*.92,o);}`,
};
function pool(count, shader, blending, more = {}) {
  const quad = new T.PlaneGeometry(1, 1),
    g = new T.InstancedBufferGeometry();
  g.index = quad.index;
  g.attributes.position = quad.attributes.position;
  g.attributes.uv = quad.attributes.uv;
  const make = (name) => g.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage)).attributes[name],
    seat = make('seat'),
    span = make('span'),
    drift = make('drift');
  for (let i = 0; i < count; i++) span.setXYZW(i, -99, 1, 0, 0);
  g.instanceCount = count;
  const m = onStage(new T.Mesh(g, new T.ShaderMaterial({ ...shader, uniforms: { now: { value: 0 }, ...more }, transparent: true, depthWrite: false, side: T.DoubleSide, blending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, toneMapped: false })));
  let next = 0,
    last = 0;
  return {
    m,
    // 傳回還有沒有東西亮著。
    tick: (now) => ((m.material.uniforms.now.value = now), (m.visible = now < last)),
    put(now, x, y, z, size, life, { delay = 0, tone = 0, vx = 0, vy = 0, vz = 0, grow = 0 } = {}) {
      const i = next;
      next = (next + 1) % count;
      seat.setXYZW(i, x, y, z, size);
      span.setXYZW(i, now + delay, life, random() * 40, tone);
      drift.setXYZW(i, vx, vy, vz, grow);
      seat.needsUpdate = span.needsUpdate = drift.needsUpdate = true;
      last = max(last, now + delay + life);
    },
    clear() {
      for (let i = 0; i < count; i++) span.setX(i, -99);
      span.needsUpdate = true;
      last = 0;
    },
  };
}
// 貼著地形起伏的一條帶子。u 橫、v 縱。
const band = {
  vertexShader: 'varying vec2 at;void main(){at=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 at;uniform float now,power,reach;uniform vec3 tint;
${grain}
void main(){float x=abs(at.x*2.-1.),w=n(vec2(at.y*reach*1.6-now*2.2,at.x*3.))*.6+n(vec2(at.y*reach*5.,now*3.))*.4;
float core=smoothstep(.34,0.,x-.12*w),halo=pow(max(0.,1.-x),2.4)*(.35+.65*w);
float ends=smoothstep(0.,.03,at.y)*smoothstep(1.,.97,at.y);
gl_FragColor=vec4((tint*halo+mix(tint,vec3(1.),.6)*core*1.5)*power*ends,1.);}`,
};
// 地上的星盤：三圈刻度各轉各的，往裡縮。
const dial = {
  vertexShader: 'varying vec2 at;void main(){at=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 at;uniform float now,power,k;
float ringAt(float d,float r,float w){return smoothstep(w,0.,abs(d-r));}
void main(){float d=length(at),a=atan(at.x,at.y);if(d>1.)discard;
float t=ringAt(d,.985,.014)+.7*ringAt(d,.7,.01)+.6*ringAt(d,.36,.01);
t+=step(.93,cos((a+now*.5)*36.))*step(.9,d)*.9+step(.95,cos((a-now*1.1)*24.))*step(.62,d)*step(d,.7)+step(.93,cos((a+now*2.)*12.))*step(.28,d)*step(d,.36);
float arm=smoothstep(.022,0.,abs(sin(a-now*1.7))*d)*step(d,.7);
float suck=pow(.5+.5*sin(d*26.+now*13.+a*3.),4.)*.22*d;
float fill=smoothstep(k-.02,k,1.-d)*.0+.12*k;
gl_FragColor=vec4((vec3(.62,.8,1.15)*(t+arm*.8+suck)+vec3(1.2,.85,.4)*fill)*power,1.);}`,
};
// 斬擊飛出去的弧光。
const crescent = (() => {
  const p = [],
    uv = [],
    id = [],
    many = 28;
  for (let i = 0; i <= many; i++) {
    const a = (i / many - 0.5) * 2.5,
      thick = 0.3 * cos((i / many - 0.5) * PI) ** 0.7;
    for (const [r, v] of [[1, 1], [1 - thick, 0]]) (p.push(sin(a) * r, 0, cos(a) * r - 0.6), uv.push(i / many, v));
    if (i) id.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(id);
  return g;
})();
const blade = {
  vertexShader: 'varying vec2 at;void main(){at=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 at;uniform float power;uniform vec3 tint;void main(){float e=pow(at.y,2.2),s=smoothstep(0.,.16,at.x)*smoothstep(1.,.84,at.x);gl_FragColor=vec4((tint*e*1.6+vec3(1.4,1.25,1.)*pow(at.y,9.)*1.6)*s*power,1.);}`,
};
// 每種光各留一份一直不丟。全部用完就丟的話，著色器會跟著刪掉，下次出招又要停下來重編。
const uniformsOf = { now: 0, power: 0, reach: 1, k: 0 };
const keepers = () => [band, dial, blade].map((shader) => new T.Mesh(new T.PlaneGeometry(0.01, 0.01), glow(shader, { ...Object.fromEntries(Object.entries(uniformsOf).map(([k, value]) => [k, { value }])), tint: { value: new T.Color(0) } })));
const glow = (shader, uniforms) => new T.ShaderMaterial({ ...shader, uniforms, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3 });
const SCARLET = new T.Color(1.7, 0.16, 0.05),
  WHITE = new T.Color(2.4, 1.7, 0.9);

export function createEmbers({ scene, heightAt, admit }) {
  const root = new T.Group();
  root.name = 'floor43_embers';
  scene.add(root);
  const flames = pool(520, fire, T.CustomBlending),
    clouds = pool(460, steam, T.NormalBlending, { air: { value: new T.Color(1, 1, 1) }, thin: { value: 1 }, sun: ward.sun, ...dustUniforms });
  clouds.m.renderOrder = 3;
  flames.m.renderOrder = 4;
  root.add(flames.m, clouds.m);
  const kept = new T.Group();
  kept.add(...keepers());
  root.add(onStage(kept));
  // 開打以前就編好。編完只留著，不畫。
  admit?.(root, () => (kept.visible = false));
  let now = 0;
  const live = new Set(),
    up = (x, z) => heightAt({ x, z });
  // 每樣東西自己管亮度，step(t) 傳回 false 就收掉。
  function hold(m, step) {
    onStage(m).renderOrder = 2;
    root.add(m);
    const o = { m, t: 0, step };
    live.add(o);
    o.step(0, 0);
    return o;
  }
  function drop(o) {
    live.delete(o);
    o.m.removeFromParent();
    if (o.m.geometry !== crescent) o.m.geometry.dispose();
    o.m.material.dispose();
  }
  function ribbon({ x, z, facing, length, width }, lift, tint) {
    const many = max(6, Math.round(length / 1.1)),
      p = [],
      uv = [],
      id = [],
      s = sin(facing),
      c = cos(facing);
    for (let i = 0; i <= many; i++)
      for (const k of [0, 1]) {
        const d = (i / many) * length,
          o = (k - 0.5) * width,
          px = x + s * d + c * o,
          pz = z + c * d - s * o;
        p.push(px, up(px, pz) + lift, pz);
        uv.push(k, i / many);
        if (i && k) id.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(id);
    return new T.Mesh(g, glow(band, { now: { value: 0 }, power: { value: 0 }, reach: { value: length }, tint: { value: tint.clone() } }));
  }
  const along = ({ x, z, facing, length, width }, d, side) => [x + sin(facing) * d + cos(facing) * side * width, z + cos(facing) * d - sin(facing) * side * width];
  const api = {
    root,
    get now() {
      return now;
    },
    flame: (x, y, z, size, life, o) => flames.put(now, x, y, z, size, life, o),
    puff: (x, y, z, size, life, o) => clouds.put(now, x, y, z, size, life, o),
    // 沿著一條範圍燒起來。many 是每公尺幾簇。
    burn(area, { life, size = 1.2, many = 2.2, heat = 0.4, sweep = 0 }) {
      const n = Math.ceil(area.length * many);
      for (let i = 0; i < n; i++) {
        const d = ((i + 0.5) / n) * area.length,
          [x, z] = along(area, d, (random() - 0.5) * 0.7);
        flames.put(now, x, up(x, z) - 0.12, z, size * (0.7 + 0.6 * random()), life * (0.86 + 0.2 * random()), { delay: (sweep * d) / area.length + random() * 0.05, tone: heat });
      }
    },
    // 地上的線。power(t) 決定亮度，傳回負數就收。
    line(area, power, { lift = 0.16, tint = SCARLET } = {}) {
      const m = ribbon(area, lift, tint),
        u = m.material.uniforms;
      return hold(m, (t) => ((u.now.value = now), (u.power.value = max(0, power(t))), power(t) >= 0));
    },
    // 弧光從 from 飛到 to，tilt 是立起來多少。
    fly(from, to, facing, { size = 2.4, time = 0.25, tilt = 0, tint = WHITE } = {}) {
      const m = new T.Mesh(crescent, glow(blade, { power: { value: 0 }, tint: { value: tint.clone() } }));
      m.rotation.set(0, facing, tilt, 'YXZ');
      return hold(m, (t) => {
        const k = min(1, t / time);
        m.position.lerpVectors(from, to, k);
        m.scale.setScalar(size * (0.55 + 0.6 * k));
        m.material.uniforms.power.value = min(1, t * 30) * (1 - max(0, t - time) / 0.12);
        return t < time + 0.12;
      });
    },
    // 光束：兩片交叉的帶子，中心白。
    ray(from, facing, length) {
      const g = new T.BufferGeometry(),
        p = [],
        uv = [],
        id = [];
      for (const [a, b] of [[1, 0], [0, 1]]) {
        const o = p.length / 3;
        for (const [d, k] of [[0, -1], [0, 1], [length, -1], [length, 1]]) (p.push(a * k * 0.55, b * k * 0.55, d), uv.push((k + 1) / 2, d / length));
        id.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
      }
      g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(id);
      const m = new T.Mesh(g, glow(band, { now: { value: 0 }, power: { value: 0 }, reach: { value: length }, tint: { value: new T.Color(0.9, 1.25, 1.9) } }));
      m.position.copy(from);
      m.rotation.y = facing;
      return hold(m, (t) => {
        const k = 1 - t / 0.42;
        m.scale.set(0.4 + 1.1 * k, 0.4 + 1.1 * k, 1);
        m.material.uniforms.now.value = now;
        m.material.uniforms.power.value = 2 * max(0, k) ** 1.5;
        return t < 0.42;
      });
    },
    dial({ x, z, r, life }) {
      const g = new T.PlaneGeometry(2, 2, 16, 16).rotateX(-PI / 2),
        q = g.attributes.position,
        y = up(x, z),
        m = new T.Mesh(g, glow(dial, { now: { value: 0 }, power: { value: 0 }, k: { value: 0 } }));
      for (let i = 0; i < q.count; i++) q.setY(i, up(x + q.getX(i) * r, z + q.getZ(i) * r) - y + 0.22);
      m.position.set(x, y, z);
      m.scale.set(r, 1, r);
      return hold(m, (t) => {
        const u = m.material.uniforms;
        u.now.value = t * (1 + t);
        u.k.value = t / life;
        u.power.value = min(1, t * 5) * (0.75 + 0.35 * (t / life)) * (1 - max(0, t - life) / 0.18);
        return t < life + 0.18;
      });
    },
    drop: (o) => live.has(o) && drop(o),
    // 腳下炸開一圈塵土和火星。
    slam(x, z, size, hot = true, tone = hot ? 0.55 : 0.2) {
      const y = up(x, z);
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * 2 * PI + random() * 0.2,
          v = size * (1.3 + random());
        clouds.put(now, x + sin(a) * 0.6, y + 0.25, z + cos(a) * 0.6, 1.1 + random() * size * 0.4, 0.8 + random() * 0.6, { vx: sin(a) * v, vz: cos(a) * v, vy: 0.4 + random() * 0.7, grow: 1.5, tone });
        if (hot && i % 2) flames.put(now, x + sin(a) * size * 0.5, y - 0.1, z + cos(a) * size * 0.5, 0.8 + random() * 0.7, 0.35 + random() * 0.3, { tone: 0.8 });
      }
    },
    // air 是現在的天光，thin 是護目鏡讓蒸汽變薄多少。
    update(dt, air, thin = 1) {
      now += dt;
      clouds.m.material.uniforms.air.value.copy(air);
      clouds.m.material.uniforms.thin.value = thin;
      for (const o of live) if (!o.step((o.t += dt), dt)) drop(o);
      const a = flames.tick(now),
        b = clouds.tick(now);
      return a || b || live.size > 0;
    },
    clear() {
      for (const o of [...live]) drop(o);
      flames.clear();
      clouds.clear();
    },
    far: (p, eye) => hypot(p.x - eye.x, p.z - eye.z),
    dispose() {
      api.clear();
      for (const o of [flames, clouds]) (o.m.geometry.dispose(), o.m.material.dispose());
      root.removeFromParent();
    },
  };
  return api;
}
export { SCARLET, WHITE };
