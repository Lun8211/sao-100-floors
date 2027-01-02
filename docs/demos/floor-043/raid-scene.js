// 守層戰的畫面：攻略組和外圈的人、銅線上的楔子、翼片和碎渣，還有三個形態出招時的刀光、刃雨和羽幕。
// 規則在 crown.js、crown-plan.js 和 warden.js。火星、煙塵和弧光借用 embers.js。
import { getSmartGltfLoader } from '../../shared/models/rig-loader.js';
import { T, canvas } from './kit.js';
import { bindBand, poseBand } from './band-rig.js';
import { cordon, heaps, mounts, order, party, slots } from './crown-plan.js';
import { glance } from './seraph-plan.js';
import { createFigure } from './figure.js';
import { onStage } from './foes.js';
import { step } from './layout.js';
import { TOP, camp, inHall, inward } from './spire-plan.js';
import { heightAt as pitAt } from './crater-plan.js';
import { plain, rock } from './crater-rock.js';
import { carpet } from './drape.js';
import { grown } from './strikes-plan.js';
import { thin } from './thin.js';

const { sin, cos, min, max, abs, hypot, exp, PI, random } = Math;
const F = (n) => n / 60,
  clamp = (v) => min(1, max(0, v)),
  smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t)),
  UP = new T.Vector3(0, 1, 0);
const hues = { metal: [2.1, 1.35, 0.35], water: [0.3, 1.15, 2.2], wood: [0.35, 1.7, 0.6], fire: [2.5, 0.55, 0.12], earth: [1.5, 0.9, 0.42] };
const EMBER = [[2.6, 0.7, 0.15], [1.5, 0.3, 0.08], [0.5, 0.4, 0.38]],
  SILVER = [[1.7, 1.95, 2.3], [1.1, 1.4, 1.9], [2.2, 2.2, 2.2]],
  HOLY = [[2.4, 1.9, 0.7], [2.2, 2.1, 1.7], [1.5, 1, 0.3]],
  ABYSS = [[1.7, 0.05, 0.045], [0.5, 0.03, 0.04], [0.9, 0.14, 0.12]];
const tint = (c, k = 1) => new T.Color(c[0] * k, c[1] * k, c[2] * k);
const kin = (id) => ['gorgon', 'seraphina', 'azrael'].includes(id);

// 躍起多高。離地快、落下更快，中間在半空停著。
const leaps = {
  plunge: [F(36), F(56), F(112), F(121), 9],
  cage: [0, F(9), F(14), F(21), 4.4],
  verdict: [F(6), F(22), F(41), F(49), 8],
  myriad: [F(155), F(168), F(173), F(182), 10],
  chorale: [F(212), F(214), F(228), F(235), 9],
};
export function aloft(q) {
  const s = q.plan.crowned && q.state === 'attack' && leaps[q.move?.plan.id];
  if (!s || q.t < s[0] || q.t > s[3]) return q.plan.crowned && q.state === 'rise' && q.kind !== 'gorgon' ? 0.7 * smooth(q.t / 0.8) * (1 - smooth((q.t - 1.6) / 0.8)) : 0;
  return q.t < s[1] ? s[4] * (1 - (1 - (q.t - s[0]) / (s[1] - s[0])) ** 3) : q.t < s[2] ? s[4] : s[4] * (1 - ((q.t - s[2]) / (s[3] - s[2])) ** 1.8);
}
// 化成羽幕或隱進光裡的時候看不見身體。
export const veiled = (q) => {
  const g = q.move?.plan.gone;
  return !!g && q.plan.crowned && q.state === 'attack' && q.move.plan.id !== 'stigmata' && q.t > g[0] && q.t < g[1] - F(8);
};

const grain = `float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.2)))*43758.5);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
`;
const flat = 'varying vec2 at;varying vec3 seen;void main(){at=uv;vec4 p=modelViewMatrix*vec4(position,1.);seen=p.xyz;gl_Position=projectionMatrix*p;}';
// 往外推的一圈。底下亮、頂上散開。
const hoop = {
  vertexShader: flat,
  fragmentShader: `varying vec2 at;varying vec3 seen;uniform float now,power,five;uniform vec3 tint;uniform vec3 set[5];
${grain}
void main(){float w=n(vec2(at.x*90.,at.y*2.4-now*4.))*.6+n(vec2(at.x*240.,at.y*6.-now*7.))*.4;
float o=pow(1.-at.y,1.7)*(.45+.8*w)+smoothstep(.1,0.,at.y)*1.2;
vec3 c=tint;if(five>.5){float k=at.x*5.;int i=int(k);c=i==0?set[0]:i==1?set[1]:i==2?set[2]:i==3?set[3]:set[4];}
gl_FragColor=vec4(c*o*power*smoothstep(.6,3.,-seen.z),1.);}`,
};
// 貼著地面飛的劍氣：一道彎弧，後面拖著淡影。
const arc = {
  vertexShader: flat,
  fragmentShader: `varying vec2 at;varying vec3 seen;uniform float now,power,dark;uniform vec3 tint;
${grain}
void main(){float x=abs(at.x*2.-1.),w=n(vec2(at.x*9.,at.y*5.+now*6.));
// 上緣是一道彎月，兩端收尖。刃口最亮，往下拉成一絲一絲的尾巴。
float y=at.y/max(.02,sqrt(max(0.,1.-x*x))*(.84+.1*w)),s=n(vec2(at.x*34.,at.y*2.2+now*7.));
float body=pow(clamp(y,0.,1.),3.2)*smoothstep(.25,.95,s+.5*y)*.7,edge=smoothstep(.8,.97,y)*1.3,o=(body+edge)*smoothstep(1.06,.98,y)*smoothstep(.5,2.6,-seen.z);
vec3 c=mix(tint,tint*1.35+vec3(.05),edge*.6);
gl_FragColor=vec4(c*o*power,clamp(o*dark*power,0.,.85));}`,
};
// 地上的一條：濕痕、引線。
const strip = {
  vertexShader: flat,
  fragmentShader: `varying vec2 at;varying vec3 seen;uniform float now,power,heat;uniform vec3 tint;
${grain}
void main(){float x=abs(at.x*2.-1.),w=n(vec2(at.x*5.,at.y*26.-now*.6))*.6+n(vec2(at.x*16.,at.y*80.))*.4;
float o=smoothstep(1.,.55,x+.35*(w-.4))*smoothstep(0.,.04,at.y)*smoothstep(1.,.9,at.y);
float vein=pow(1.-abs(w-.5)*2.,7.)*heat*2.4;
gl_FragColor=vec4(tint*(.32+.5*w)*(1.+heat)+vec3(2.4,.8,.14)*vein,o*power);}`,
};
// 地面被一個音振動時，細沙沿著節線排成的圖形。
// 天坑裡每一處的地面高度。
const ground = (p) => TOP + pitAt(...inward(p));
const sand = {
  vertexShader: flat.replace('at=uv', 'at=position.xz*.5+.5'),
  fragmentShader: `varying vec2 at;varying vec3 seen;uniform float now,power;
${grain}
float mode(vec2 p,float a,float b){return cos(a*p.x)*cos(b*p.y)-cos(b*p.x)*cos(a*p.y);}
void main(){vec2 p=at*2.-1.;float d=length(p);if(d>1.)discard;float t=min(1.,now*1.4);
float a=atan(p.x,p.y),five=cos(a*5.)*.5+.5;
float f=mix(mode(p,6.2,12.6),mode(p,9.4,15.7)+.5*cos(d*24.)*five,smoothstep(.2,.9,t));
float line=smoothstep(.2,.0,abs(f)),dust=step(.35,n(at*260.))*line;
float open=smoothstep(t*1.15,t*1.15-.18,d),ring=smoothstep(.03,0.,abs(d-t*1.02))*step(t,.98);
gl_FragColor=vec4((vec3(1.35,1.02,.5)*(dust*.9+line*.25)+vec3(2.,1.7,1.)*ring)*open*power*smoothstep(1.,.9,d)+vec3(2.,1.7,1.)*ring*power*.6,1.);}`,
};
const glowing = (geo, shader, more, solid = false) =>
  new T.Mesh(geo, new T.ShaderMaterial({ ...shader, uniforms: { now: { value: 0 }, power: { value: 0 }, ...Object.fromEntries(Object.entries(more).map(([k, value]) => [k, { value }])) }, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, ...(solid ? { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor } : { blending: T.AdditiveBlending }) }));

// 懸空的劍影：刃雨、劍牢、地裡冒出來的劍脊，還有繞著人飛的羽刃。
const thorn = (() => {
  const P = [],
    ring = [[1, 0], [0, 0.3], [-1, 0], [0, -0.3]],
    rows = [[0, 0.1], [0.16, 1], [0.7, 0.8], [1, 0]];
  for (let r = 0; r < 3; r++)
    for (let i = 0; i < 4; i++) {
      const [a, b] = [ring[i], ring[(i + 1) % 4]],
        q = (p, [y, k]) => [p[0] * k, y, p[1] * k];
      P.push(...q(a, rows[r]), ...q(a, rows[r + 1]), ...q(b, rows[r]), ...q(b, rows[r]), ...q(a, rows[r + 1]), ...q(b, rows[r + 1]));
    }
  const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.computeVertexNormals();
  return g;
})();
function swarm(root, count) {
  const m = new T.InstancedMesh(
      thorn,
      new T.ShaderMaterial({
        vertexShader: 'varying vec3 n,v,c;varying float y,far;void main(){y=position.y;c=instanceColor;vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);n=normalize(normalMatrix*mat3(instanceMatrix)*normal);v=normalize(-p.xyz);far=-p.z;gl_Position=projectionMatrix*p;}',
        fragmentShader: 'varying vec3 n,v,c;varying float y,far;void main(){float f=1.-abs(dot(normalize(n),v));float l=max(c.r,max(c.g,c.b));vec3 k=c*(.34+1.1*f*f)+vec3(.3)*pow(f,3.)*min(1.,l);gl_FragColor=vec4(k,.82*min(1.,l*1.5)*smoothstep(1.6,5.,far));}',
        transparent: true, depthWrite: false, toneMapped: false, side: T.DoubleSide,
      }),
      count,
    ),
    bits = Array.from({ length: count }, () => ({ live: false })),
    pen = new T.Object3D(),
    hue = new T.Color(),
    aim = new T.Vector3();
  m.setColorAt(0, hue);
  m.count = 0;
  m.renderOrder = 3;
  root.add(m);
  let next = 0, active = false;
  return {
    m,
    // step(b, t) 擺位置，傳回 false 就收掉。b 有 p、dir、size、glow。
    put(color, step, more = {}) {
      active = true;
      const b = bits[next];
      next = (next + 1) % count;
      Object.assign(b, { live: true, t: 0, p: new T.Vector3(), dir: new T.Vector3(0, -1, 0), size: 1, wide: 0.075, glow: 1, color, step, spin: random() * 6 }, more);
      return b;
    },
    update(dt) {
      if (!active) return false;
      active = false;
      let n = 0;
      bits.forEach((b, k) => {
        if (b.live && b.step(b, (b.t += dt)) === false) b.live = false;
        // 延時出場或暫時暗掉的刀片仍要計時。
        if (b.live) active = true;
        const on = b.live && b.t >= 0 && b.glow > 0.01;
        if (on) {
          n = k + 1;
          pen.position.copy(b.p);
          pen.quaternion.setFromUnitVectors(UP, aim.copy(b.dir).normalize());
          pen.rotateY(b.spin);
          pen.scale.set(b.wide * b.size, 1.5 * b.size, b.wide * b.size);
          m.setColorAt(k, hue.setRGB(...b.color).multiplyScalar(b.glow));
        } else pen.scale.setScalar(0);
        pen.updateMatrix();
        m.setMatrixAt(k, pen.matrix);
      });
      m.count = n;
      m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
      return n > 0;
    },
    clear: () => bits.forEach((b) => (b.live = false)),
  };
}

export function createRaidScene({ scene, sun, embers, shards, heightAt, admit, body, rigOf }) {
  const root = new T.Group(),
    fx = new T.Group(),
    props = new T.Group();
  root.name = 'floor43_raid';
  root.add(fx, props);
  scene.add(root);
  const blades = swarm(fx, 260),
    live = new Set(),
    held = new Map();
  let now = 0;
  // 每種光各留一份，出招時才不必停下來重編。
  const kept = new T.Group(),
    dot = () => new T.PlaneGeometry(0.01, 0.01),
    set5 = order.map((k) => new T.Vector3(...hues[k]));
  kept.add(
    glowing(dot(), hoop, { tint: tint(EMBER[0]), five: 0, set: set5 }),
    glowing(dot(), arc, { tint: tint(EMBER[0]), dark: 0 }, true),
    glowing(dot(), strip, { tint: tint(EMBER[0]), heat: 0 }),
    glowing(dot(), sand, {}),
  );
  fx.add(kept);
  onStage(fx);
  admit?.(fx, () => (kept.visible = false));
  function hold(m, step) {
    onStage(m).renderOrder = 2;
    fx.add(m);
    const o = { m, t: 0, step };
    live.add(o);
    step(0);
    return o;
  }
  function drop(o) {
    if (!live.delete(o)) return;
    o.m.removeFromParent();
    o.m.geometry.dispose();
    o.m.material.dispose();
  }
  const y0 = (p) => heightAt(p),
    ahead = (p, a, d) => ({ x: p.x + sin(a) * d, z: p.z + cos(a) * d }),
    chips = (p, n, list, v, y = 0.4) => shards.chips(new T.Vector3(p.x, y0(p) + y, p.z), UP, n, list, v);
  // 招式本身已經有煙，這一圈只補貼地散開的塵。
  function billow(p, size, speed, many, { tone = 0.2, big = 1.3 } = {}) {
    many = Math.ceil(many * 0.55);
    for (let i = 0; i < many; i++) {
      const a = (i / many) * 2 * PI + random() * 0.25,
        q = ahead(p, a, size);
      embers.puff(q.x, y0(p) + 0.25, q.z, big * (0.5 + 0.5 * random()), 0.55 + 0.5 * random(), { vx: sin(a) * speed, vz: cos(a) * speed, vy: 0.3 + 0.5 * random(), grow: 1.5, tone });
    }
  }
  const sheet = (area, up = 0.05) => {
    const m = new T.PlaneGeometry(area.width, area.length).rotateX(-PI / 2).rotateY(PI).translate(0, 0, area.length / 2);
    return Object.assign(m, { place: (o) => (o.position.set(area.x, y0(area) + up, area.z), (o.rotation.y = area.facing), o) });
  };
  // 揮劍的弧光。reach 是劍尖掃到多遠。
  function sweep(q, area, reach, color, { tilt = 0, up = 1.4, time = 0.12, far = 0 } = {}) {
    const from = new T.Vector3(q.x, y0(q) + up, q.z),
      to = ahead(q, area.facing, far);
    embers.fly(from, new T.Vector3(to.x, y0(q) + up, to.z), area.facing, { size: reach, time, tilt, tint: tint(color) });
  }
  const seat = (id) => {
    const p = body(id);
    return { x: p.x, z: p.z };
  };
  let strain = null,
    trail = null,
    wheel = [],
    veil = null,
    bows = [];
  const acts = {
    strain: ({ id, time }) => void (strain = { id, left: time, next: 0 }),
    tremble: ({ id }) => billow(seat(id), 1.5, 3, 14, { tone: 0.3 }),
    charge: ({ id }) => billow(seat(id), 1.6, id === 'seraphina' ? 3.5 : 2.4, 16, { tone: id === 'gorgon' ? 0.5 : 0.05 }),
    smash({ id, key, area, tone = 0 }) {
      const p = { x: area.x, z: area.z, facing: area.facing };
      if (key === 'blade') {
        sweep(p, area, 5, EMBER[0], { tilt: PI / 2, up: 2.2 });
        const q = ahead(area, area.facing, 4.2);
        billow(q, 0.8, 7, 20, { tone: 0.5, big: 1.7 });
        for (let k = 0; k < 4; k++) chips(ahead(area, area.facing, 2 + k), 12, EMBER, 6);
        return;
      }
      if (key === 'crack' || key === 'rise') {
        if (key === 'crack') return embers.burn(area, { life: 0.6, size: 1.35, many: 5, heat: 0.3, sweep: 0.16 });
        sweep(p, area, 6.4, ABYSS[0], { tilt: 1.2, up: 2.4 });
        for (let k = 0; k < 26; k++) {
          const a = area.facing + (random() - 0.5) * 1.6,
            q = ahead(area, a, 1 + random() * 4);
          kindle(q, 1 + 0.7 * random(), 0.6 + 0.3 * random(), { tone: 0.1, vy: 1.4 });
        }
        return billow(p, 2, 9, 26, { tone: 0.8, big: 1.8 });
      }
      if (key === 'sweep') {
        for (const s of [0, 2.1, 4.2]) embers.fly(new T.Vector3(area.x, y0(area) + 0.9, area.z), new T.Vector3(area.x, y0(area) + 0.9, area.z), area.facing + s, { size: 5.6, time: 0.16, tilt: 0.04, tint: tint(EMBER[0]) });
        for (let k = 0; k < 20; k++) chips(ahead(area, (k / 20) * 2 * PI, 4.8), 3, EMBER, 4, 0.15);
        return;
      }
      if (['pit', 'core', 'cleave', 'spear'].includes(key)) {
        const [list, hot] = { pit: [EMBER, 0.55], core: [HOLY, 0.1], cleave: [HOLY, 0.4], spear: [SILVER, 0] }[key];
        billow(p, 1, key === 'spear' ? 7 : 11, key === 'spear' ? 18 : 32, { tone: hot, big: key === 'spear' ? 1.2 : 1.9 });
        for (let k = 0; k < 5; k++) chips(ahead(area, random() * 6, random() * 2.5), 14, list, 8);
        if (key === 'pit') for (let k = 0; k < 16; k++) {
          // 火往外圈竄，中間看得見人。
          const q = ahead(area, random() * 6.3, 2 + random() * 1.8);
          kindle(q, 0.6 + 0.6 * random(), 0.4 + random() * 0.5, { tone: 0.35 });
        }
        return;
      }
      if (key === 'melt') {
        for (let k = 0; k < 54; k++) {
          const q = ahead(area, random() * 6.3, 2.6 + random() * 4.4);
          kindle(q, 0.8 + random() * 0.7, 0.45 + random() * 0.4, { tone: 0.3, delay: random() * 0.06 });
        }
        return;
      }
      if (key === 'spines') {
        // 劍脊一圈一圈從地裡穿出來，白金和暗紅相間。
        for (let k = 0; k < 64; k++) {
          const d = 7.4 + (k % 4) * 2.1 + random(),
            a = (k / 64) * 2 * PI + random() * 0.08,
            q = ahead(area, a, d),
            lean = new T.Vector3(sin(a) * 0.45, 1, cos(a) * 0.45);
          blades.put(k % 2 ? HOLY[1] : ABYSS[0], (b, t) => ((b.p.set(q.x, y0(q) - 1.9 + 1.9 * (1 - (1 - clamp(t / 0.07)) ** 3), q.z), (b.glow = 1 - smooth((t - 0.45) / 0.3))), t < 0.78), { t: -0.02 * (k % 4), dir: lean, size: 1.2 + random() * 0.5, wide: 0.13 });
        }
        return;
      }
      if (key === 'lane') {
        const q = { x: area.x, z: area.z },
          s = tone % 2 ? 1 : -1;
        if (id === 'seraphina') embers.fly(new T.Vector3(q.x, y0(q) + 1.7 * grown(id), q.z), new T.Vector3(q.x + sin(area.facing) * 3, y0(q) + 1.7 * grown(id), q.z + cos(area.facing) * 3), area.facing + 0.05 * s, { size: 0.9, time: 0.07, tilt: PI / 2 + 0.5 * s, tint: tint(SILVER[0]) });
        return;
      }
      if (key === 'four') return sweep(p, area, 4, tone % 2 ? ABYSS[0] : HOLY[0], { tilt: tone % 2 ? 0.55 : -0.55, up: 1.7 });
      if (key === 'cross') {
        if (id === 'seraphina') {
          for (const s of [-1, 1]) sweep(p, area, 2.6, SILVER[0], { tilt: 0.8 * s, up: 0.8 });
          return billow(p, 0.6, 5, 14, { tone: 0.05 });
        }
        for (const [s, c] of [[1, HOLY[0]], [-1, ABYSS[0]]]) sweep(p, area, 5, c, { tilt: 0.8 * s, up: 1.6, time: 0.14, far: 1 });
        chips(ahead(area, area.facing, 2.6), 30, HOLY, 7);
        billow(ahead(area, area.facing, 2.4), 0.6, 6, 14);
      }
    },
    slice({ id, area, tone, side, flurry, facing }) {
      const p = new T.Vector3(area.x, y0(area) + (flurry ? 1 + 0.9 * random() : 1.3), area.z);
      if (flurry) {
        const a = tone * 2.4,
          from = p.clone().add({ x: sin(a) * 4.6, y: random(), z: cos(a) * 4.6 }),
          to = p.clone().add({ x: -sin(a) * 4.6, y: 0, z: -cos(a) * 4.6 });
        embers.fly(from, to, a + PI, { size: 1.9, time: 0.11, tilt: (random() - 0.5) * 2, tint: tint(SILVER[0]) });
        return;
      }
      const q = seat(id);
      p.set(q.x, y0(q) + 1.3, q.z);
      embers.fly(p, p.clone().add({ x: sin(facing), y: 0, z: cos(facing) }), side === null ? tone * 2.1 : facing, { size: side === null ? 2.1 : 1.5, time: 0.09, tilt: side === null ? 0.12 * (tone % 2 ? 1 : -1) : (side % 2 ? 1 : -1) * 0.9, tint: tint(SILVER[side === null ? 1 : 0]) });
    },
    glide: ({ id, time }) => void (trail = { id, left: time, next: 0 }),
    pivot: ({ id }) => chips(seat(id), 12, SILVER, 3, 0.1),
    grit({ x, z }) {
      chips({ x, z }, 34, EMBER, 4, 0.1);
      billow({ x, z }, 0.4, 3, 9, { tone: 0.8, big: 0.8 });
    },
    // 四個方位各亮起一對交叉的劍影，照東、西、南、北輪著熄掉。
    shades({ x, z, time }) {
      const y = y0({ x, z });
      [PI / 2, -PI / 2, 0, PI].forEach((a, k) => {
        for (const s of [-1, 1])
          blades.put(SILVER[1], (b, t) => ((b.p.set(x + sin(a) * 2.4 + cos(a) * 0.5 * s, y + 0.15, z + cos(a) * 2.4 - sin(a) * 0.5 * s), (b.glow = 0.9 * smooth(t / time) * (1 - smooth((t - time - k * F(7)) / 0.12)))), t < time + k * F(7) + 0.14), { dir: new T.Vector3(-cos(a) * 0.55 * s, 1, sin(a) * 0.55 * s), size: 1.5, wide: 0.05 });
      });
    },
    veil: ({ id }) => {
      veil = { id, r: 4.6 };
      const mine = veil;
      for (let k = 0; k < 90; k++) {
        const a = (k / 90) * 2 * PI,
          high = 0.3 + 4.2 * random() ** 1.3,
          pace = 1.6 + 0.9 * random(),
          far = 0.86 + 0.24 * random();
        blades.put(SILVER[k % 3 ? 1 : 0], (b, t) => {
          const w = a + t * pace,
            r = mine.r * far * (1 + 0.8 * exp(-t * 6));
          b.p.set(mine.x + sin(w) * r, mine.y + high + 0.3 * sin(t * 3 + a * 5), mine.z + cos(w) * r);
          b.dir.set(cos(w), 0.22 * sin(t * 2 + a), -sin(w));
          b.glow = 0.75 * smooth(t * 4) * (mine.end ? 1 - smooth((now - mine.end) / 0.4) : 1);
          return !mine.end || now - mine.end < 0.42;
        }, { size: 0.42 + 0.3 * random(), wide: 0.12, p: new T.Vector3(0, -99, 0) });
      }
    },
    // 五行輪上的徽記逐個亮起來，腳下同色的銅線跟著亮。釘住的那條只閃一下。
    hue({ id, line, n, cut }) {
      const i = order.indexOf(line),
        c = hues[line];
      wheel.push({ id, n, c, t: 0, k: cut ? 0.25 : 1 });
      const a = -step + PI - i * step,
        p = { x: slots[i].x, z: slots[i].z };
      lineGlow(i, cut ? 0.35 : 1.3, cut ? 0.4 : 1.6, a);
      chips(p, cut ? 6 : 14, [c, c, [2, 2, 2]], 2, 0.1);
    },
    // 四十柄劍影在牠背後張成一輪，白的在左，黑的在右。
    // 背後展開三圈劍輪：一半白、一半暗紅。先往外張，再一起掉頭指著人。
    array({ id, time }) {
      const big = grown(id);
      [[2.6, 10], [3.9, 15], [5.3, 21]].forEach(([wide, n], ring) => {
        for (let k = 0; k < n * 2; k++) {
          const s = k % 2 ? 1 : -1,
            row = (k >> 1) / (n - 1),
            size = (0.95 + 0.25 * ring) * Math.sqrt(big),
            late = row * 0.42 + ring * 0.09;
          blades.put(s < 0 ? HOLY[1] : ABYSS[0], (b, t) => {
            if (!rigOf(id)) return false;
            const q = seat(id),
              f = rigFace(id),
              a = s * (0.1 + row * 2.25) + 0.05 * sin(t * 0.9 + ring),
              open = smooth((t - late) / 0.28),
              r = big * wide * (0.72 + 0.28 * open),
              turn = smooth((t - time + 0.3 - row * 0.12) / 0.3),
              side = r * sin(a),
              back = big * (1.5 + ring * 0.35);
            b.p.set(q.x + cos(f) * side - sin(f) * back, max(y0(q) + 0.5, y0(q) + 3.1 * big + r * cos(a)), q.z - sin(f) * side - cos(f) * back);
            b.dir.set(cos(f) * sin(a) * (1 - turn) + sin(f) * turn, cos(a) * (1 - turn) - 0.3 * turn, -sin(f) * sin(a) * (1 - turn) + cos(f) * turn);
            b.glow = open * (1 - smooth((t - time - 0.5 - (1 - row) * 1.1 - (2 - ring) * 0.15) / 0.25));
            return t < time + 2.4;
          }, { size, wide: 0.085 });
        }
      });
    },
    // 一輪刃雨：先從高處對準，下一輪的時刻落地。
    bolts({ white, x, z }) {
      const y = y0({ x, z });
      for (let k = 0; k < 6; k++) {
        const a = random() * 6.3,
          d = random() * 1.05,
          px = x + sin(a) * d,
          pz = z + cos(a) * d,
          late = F(5) + k * 0.006;
        blades.put(white ? HOLY[1] : ABYSS[0], (b, t) => {
          const u = clamp(t / late);
          b.p.set(px + (1 - u) * 2, y + 1.3 + 11 * (1 - u * u), pz + (1 - u) * 1.2);
          b.glow = 1 - smooth((t - late - 0.16) / 0.18);
          if (u === 1 && !b.hit) ((b.hit = true), k % 3 === 0 && chips({ x: px, z: pz }, 3, white ? HOLY : ABYSS, 2.5, 0.1));
          return t < late + 0.36;
        }, { dir: new T.Vector3(-0.17, -1, -0.1), size: 0.95, wide: 0.06, hit: false });
      }
    },
    siphon: ({ id, at }) => at && stream(at, id, ABYSS[0], 8),
    brandburst: ({ x, z }) => chips({ x, z }, 40, HOLY, 5, 1),
    leap: ({ id }) => billow(seat(id), 0.5, 4, 10, { tone: 0.05, big: 0.9 }),
    scrape: ({ id, time }) => void (strain = { id, left: time, next: 0, blade: true }),
    steam({ id, time }) {
      for (let k = 0; k < 26; k++) {
        const p = body(id),
          a = random() * 6.3;
        embers.puff(p.x + sin(a) * 0.7, p.y + 0.3 + random(), p.z + cos(a) * 0.7, 0.6 + 0.5 * random(), 0.8, { delay: random() * time, vx: sin(a) * 1.6, vz: cos(a) * 1.6, vy: 1.8 + random(), grow: 1.8, tone: id === 'gorgon' ? 0.6 : 0 });
      }
    },
    soar({ id }) {
      const p = seat(id);
      billow(p, 1, 8, 22, { tone: id === 'gorgon' ? 0.5 : 0.05, big: 1.5 });
      chips(p, 22, id === 'gorgon' ? EMBER : id === 'azrael' ? HOLY : SILVER, 5);
    },
    dive({ id, x, z, time }) {
      if (veil && id === 'seraphina') veil.end = now;
      const y = y0({ x, z });
      for (let k = 0; k < 7; k++) blades.put((id === 'gorgon' ? EMBER : id === 'azrael' ? HOLY : SILVER)[0], (b, t) => ((b.p.set(x + 0.5 * sin(k * 2.2), y + 12 * (1 - clamp(t / time)) + 1 + k * 0.7, z + 0.5 * cos(k * 2.2)), (b.glow = 0.6 * (1 - smooth((t - time) / 0.1)))), t < time + 0.1), { size: 1.4, wide: 0.035 });
    },
    // 碎掉的甲冑往廳心聚攏，結成蛋殼。
    molt: ({ id }) => {
      const from = seat(id),
        y = y0(from);
      for (let k = 0; k < 40; k++) {
        const a = random() * 6.3,
          high = 0.4 + 3 * random();
        blades.put((id === 'gorgon' ? EMBER : SILVER)[k % 2], (b, t) => {
          const u = smooth(t / 0.9);
          b.p.set(from.x + (heartAt.x - from.x) * u + sin(a + u * 5) * 2.4 * (1 - u * 0.6), y + high + sin(u * PI), from.z + (heartAt.z - from.z) * u + cos(a + u * 5) * 2.4 * (1 - u * 0.6));
          b.dir.set(cos(a + u * 5), 0.4, -sin(a + u * 5));
          b.glow = smooth(t * 5) * (1 - smooth((t - 0.8) / 0.3));
          return t < 1.1;
        }, { t: -0.3 - k * 0.012, size: 0.5, wide: 0.12 });
      }
    },
    // ---- 隊友 ----
    assist({ id, foe }) {
      const a = band.get(id);
      if (a) Object.assign(a, { act: id === 'wren' ? 'throw' : id === 'corin' && random() < 0.4 ? 'thrust' : 'cuts', actT: 0 });
      const land = () => {
        const p = body(foe),
          me = a?.at ?? p,
          out = new T.Vector3(me.x - p.x, 0, me.z - p.z).normalize();
        shards.chips(p.addScaledVector(out, 0.9), out, 7, SILVER, 2);
      };
      if (id !== 'wren') return void bows.push({ t: 0.36, land });
      bows.push({ t: 0.36, land() {
        const p = body(foe),
          from = new T.Vector3(a.at.x, y0(a.at) + 1.4, a.at.z),
          way = p.clone().sub(from),
          far = way.length() / 34;
        blades.put(SILVER[0], (b, t) => (b.p.copy(from).addScaledVector(way, clamp(t / far)), t < far), { dir: way.clone(), size: 0.34, wide: 0.09 });
        bows.push({ t: far, land });
      } });
    },
    allyhurt({ id }) {
      const a = band.get(id);
      if (!a) return;
      // 一連串小傷只閃第一下。
      if (a.hurt > 0.9) a.flash = 0;
      a.hurt = 0;
      shards.chips(new T.Vector3(a.at.x, y0(a.at) + 1.1, a.at.z), UP, 10, [[2.6, 0.16, 0.12], [1.9, 0.3, 0.26]], 2);
    },
    retreat: ({ id }) => band.get(id) && (band.get(id).hurt = 0),
    fifth() {
      const m = glowing(new T.CircleGeometry(1, 80).rotateX(-PI / 2), sand, {});
      m.position.set(heartAt.x, TOP + 0.09, heartAt.z);
      m.scale.set(20, 1, 20);
      carpet(m, 20);
      hold(m, (t) => ((m.material.uniforms.now.value = t), (m.material.uniforms.power.value = min(1, t * 12) * (1 - smooth((t - 3) / 1.2))), t < 4.2));
    },
    shield({ x, z, left }) {
      chips({ x, z }, left ? 5 : 40, SILVER, left ? 2 : 4.5, 1.2);
    },
    wedged({ id }) {
      const o = slots.find((s) => s.id === id);
      chips(o, 26, [hues[id], [2, 1.6, 0.9], hues[id]], 3.4, 0.2);
      billow(o, 0.3, 2.4, 8, { tone: 0, big: 0.7 });
    },
    unwedged: ({ id }) => chips(slots.find((s) => s.id === id), 16, [hues[id], [0.8, 0.6, 0.3], hues[id]], 4, 0.2),
    caked: ({ id }) => chips(slots.find((s) => s.id === id), 20, EMBER, 3, 0.2),
    chore({ kind, id }) {
      const o = [...slots, ...mounts, ...heaps].find((s) => s.id === id);
      chips(o, kind === 'slag' ? 22 : 12, kind === 'slag' || kind === 'scour' ? EMBER : SILVER, 3, 0.2);
    },
  };
  function stream(from, id, c, many) {
    const y = y0(from) + 1.2;
    for (let k = 0; k < many; k++) blades.put(c, (b, t) => {
      const p = body(id),
        u = smooth(t / 0.5);
      b.dir.set(p.x - from.x, p.y - y, p.z - from.z);
      b.p.set(from.x + (p.x - from.x) * u, y + (p.y - y) * u + 0.8 * sin(u * PI) * (random() * 0.2 + 0.9), from.z + (p.z - from.z) * u);
      return t < 0.5;
    }, { t: -k * 0.03, size: 0.22, wide: 0.12 });
  }
  function lineGlow(i, power, life, a) {
    const c = hues[order[i]],
      p = { x: slots[i].x, z: slots[i].z },
      // 由廳心往外十六公尺。
      way = Math.atan2(p.x - heartAt.x, p.z - heartAt.z);
    embers.line({ x: heartAt.x + sin(way) * 1.4, z: heartAt.z + cos(way) * 1.4, facing: way, length: 15.6, width: 0.9 }, (t) => (t < life ? power * min(1, t * 10) * (1 - smooth((t - life + 0.4) / 0.4)) : -1), { lift: 0.09, tint: tint(c, 0.8) });
    return a;
  }
  const heartAt = (() => {
    // 五個插槽的中點就是廳心。
    const s = slots.reduce((u, o) => ({ x: u.x + o.x / 5, z: u.z + o.z / 5 }), { x: 0, z: 0 });
    return s;
  })();
  const rigFace = (id) => rigOf(id)?.root.parent?.rotation.y ?? 0;

  // ---- 留在場上的東西 ----
  // 一叢火：一根高的，旁邊幾根矮的，錯開燒。
  function kindle(q, size, life, opt = {}) {
    const y = y0(q) - 0.1;
    embers.flame(q.x, y, q.z, size, life, opt);
    for (let k = 0; k < 3; k++) embers.flame(q.x + (random() - 0.5) * size, y, q.z + (random() - 0.5) * size, size * (0.35 + 0.35 * random()), life * (0.7 + 0.5 * random()), { ...opt, delay: (opt.delay ?? 0) + random() * 0.08 });
  }
  const looks = {
    // 潑出去的水在冷石板上結成一片黑冰：邊緣不齊，中間透得見地面，結霜的邊和裂紋發白。
    blackice(t) {
      const rim = Array.from({ length: 64 }, (_, i) => {
          const a = (i / 64) * PI * 2;
          return t.r * (0.86 + 0.09 * sin(a * 3 + t.x) + 0.05 * sin(a * 7 + t.z * 3) + 0.03 * sin(a * 13));
        }),
        shape = new T.Shape(rim.map((r, i) => new T.Vector2(r * cos((i / 64) * PI * 2), r * sin((i / 64) * PI * 2)))),
        g = new T.ShapeGeometry(shape).rotateX(-PI / 2),
        map = canvas(256, (c) => {
          const at2 = (r, i) => [128 + (r / t.r) * 122 * cos((i / 64) * PI * 2), 128 + (r / t.r) * 122 * sin((i / 64) * PI * 2)];
          c.fillStyle = '#16232e9e';
          c.fillRect(0, 0, 256, 256);
          c.lineJoin = 'round';
          for (const [w, tone] of [[34, '#9fc4d818'], [20, '#b9d8e630'], [9, '#d6ecf560'], [3.5, '#f2fbffd0']]) {
            c.beginPath();
            rim.forEach((r, i) => c.lineTo(...at2(r, i)));
            c.closePath();
            c.strokeStyle = tone;
            c.lineWidth = w;
            c.stroke();
          }
          // 往外長的冰針。
          for (let k = 0; k < 54; k++) {
            let a = random() * PI * 2,
              x = 128 + 30 * random() * cos(a),
              y = 128 + 30 * random() * sin(a);
            c.beginPath();
            c.moveTo(x, y);
            for (let n = 0; n < 7; n++) c.lineTo((x += cos((a += (random() - 0.5) * 0.7)) * 15), (y += sin(a) * 15));
            c.strokeStyle = `rgba(214,238,248,${0.1 + 0.22 * random()})`;
            c.lineWidth = 0.6 + random();
            c.stroke();
          }
        }),
        uv = g.attributes.uv,
        p = g.attributes.position;
      for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + (p.getX(i) / t.r) * 0.4766, 0.5 - (p.getZ(i) / t.r) * 0.4766);
      const m = new T.Mesh(g, new T.MeshStandardMaterial({ map, roughness: 0.06, metalness: 0.25, envMapIntensity: 1.7, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      m.position.set(t.x, y0(t) + 0.03, t.z);
      m.receiveShadow = true;
      return { m, step() {
        const k = smooth(t.t / 0.45);
        m.scale.set(0.25 + 0.75 * k, 1, 0.25 + 0.75 * k);
        m.material.opacity = min(1, t.t * 6) * (1 - smooth((t.t - t.life + 1.6) / 1.6));
      }, end: () => m.material.map.dispose() };
    },
    wave(t) {
      const c = { ember: EMBER[0], silver: SILVER[1], five: HOLY[0] }[t.look],
        m = glowing(new T.CylinderGeometry(1, 0.96, 1, 96, 1, true).translate(0, 0.5, 0), hoop, { tint: tint(c), five: +(t.look === 'five'), set: set5 });
      m.position.set(t.x, y0(t), t.z);
      return { m, step() {
        const k = clamp(t.t / t.life),
          r = t.near + (t.far - t.near) * k;
        m.scale.set(r, { ember: 1.5, silver: 1.1, five: 2.6 }[t.look] * (1 - 0.35 * k), r);
        m.material.uniforms.now.value = now;
        m.material.uniforms.power.value = min(1, t.t * 20) * (1 - smooth((k - 0.85) / 0.15)) * 1.1;
      } };
    },
    crest(t) {
      const c = t.look === 'rend' ? hues[t.line] : t.look === 'abyss' ? ABYSS[0] : SILVER[0],
        tall = t.look === 'abyss' ? 3.4 : t.look === 'rend' ? 2.4 : 1.3,
        // 立著的彎弧：中間往前鼓，兩側往後收。
        g = new T.PlaneGeometry(1, 1, 18, 6),
        p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i) * 2,
          y = p.getY(i) + 0.5;
        p.setXYZ(i, x * t.wide, y * tall, (1 - x * x) * t.wide * 0.55 - 1.2 * (1 - y) ** 1.5 + 0.6 * y);
      }
      const m = glowing(g, arc, { tint: tint(c, t.weak ? 0.4 : 1), dark: t.look === 'abyss' ? 0.9 : t.line === 'metal' ? 0.2 : 0.1 }, true),
        low = glowing(new T.PlaneGeometry(t.wide * 2, 3).rotateX(-PI / 2).rotateY(PI), strip, { tint: tint(c, t.weak ? 0.2 : 0.6), heat: 0 });
      low.position.set(0, 0.06, -1.2);
      m.add(low);
      m.rotation.y = t.facing;
      let was = 0;
      return { m, step() {
        const d = t.near + (t.far - t.near) * clamp(t.t / t.life),
          q = ahead(t, t.facing, d),
          on = min(1, t.t * 24) * (1 - smooth((t.t - t.life + 0.12) / 0.12));
        m.position.set(q.x, y0(q), q.z);
        m.material.uniforms.now.value = low.material.uniforms.now.value = now;
        m.material.uniforms.power.value = on * (t.weak ? 0.6 : 1.25);
        low.material.uniforms.power.value = on * 0.7;
        if (d - was < 1.1) return;
        was = d;
        chips(q, t.weak ? 1 : 3, [c, c, [1.4, 1.4, 1.4]], 2.4, 0.15);
        if (t.line === 'fire' && !t.weak) embers.flame(q.x, y0(q) - 0.1, q.z, 1.5, 0.5, { tone: 0.4 });
      } };
    },
    blaze(t) {
      let next = 0;
      return { m: null, step(dt) {
        if ((next -= dt) > 0 || t.life - t.t < 0.3) return;
        next = 0.05;
        for (let k = 0; k < 7; k++) {
          const q = t.look === 'ring' ? ahead(t, random() * 6.3, t.inner + random() * (t.area.radius - t.inner)) : (() => {
            const d = random() * t.area.length,
              s = (random() - 0.5) * t.area.width * 0.8;
            return { x: t.area.x + sin(t.area.facing) * d + cos(t.area.facing) * s, z: t.area.z + cos(t.area.facing) * d - sin(t.area.facing) * s };
          })();
          embers.flame(q.x, y0(q) - 0.12, q.z, 0.3 + 0.75 * random() ** 2, 0.4 + 0.4 * random(), { tone: 0.2, vx: (random() - 0.5) * 0.6, vz: (random() - 0.5) * 0.6 });
        }
      } };
    },
    wet(t) {
      const g = sheet(t.area, 0.045),
        m = g.place(glowing(g, strip, { tint: new T.Color(0.05, 0.22, 0.36), heat: 0 }, true));
      return { m, step: () => ((m.material.uniforms.now.value = now), (m.material.uniforms.power.value = 0.75 * min(1, t.t * 6) * (1 - smooth((t.t - t.life + 0.8) / 0.8)))) };
    },
    fuseline(t) {
      const g = sheet(t.area, 0.05),
        m = g.place(glowing(g, strip, { tint: tint(hues.fire, 0.25), heat: 0 }));
      return { m, end: () => embers.burn(t.area, { life: 0.6, size: 2.4, many: 3.6, heat: 0.7 }), step() {
        const k = clamp((t.t + 0.4) / (t.fuse + 0.4));
        m.material.uniforms.now.value = now;
        m.material.uniforms.heat.value = k * k;
        m.material.uniforms.power.value = 0.25 + 0.9 * k;
      } };
    },
  };
  const takes = (t) => t.kind === 'blackice' || (kin(t.from) && !!looks[t.kind]);

  // ---- 場地上的東西 ----
  const bronze = new T.MeshStandardMaterial({ color: 0xc08a45, metalness: 0.85, roughness: 0.34, emissive: 0x000000 }),
    // 熔渣外面結了黑殼，裂縫裡還紅著。
    slag = rock({ color: 0x2a2624, rough: 0.82, bump: 1.6, scale: 1.3, wear: 0.3, wearC: 0x5a5552, crack: 0.7, bevel: 0, more: 'float hs=smoothstep(.76,.92,M.a*.7+A.a*.3);totalEmissiveRadiance+=vec3(1.5,.34,.05)*hs*.8;' }),
    porcelain = new T.MeshStandardMaterial({ color: 0xf3f5f8, metalness: 0.1, roughness: 0.18, side: T.DoubleSide });
  const lump = (n, r, tall) => {
    const g = new T.Group(),
      one = plain(new T.IcosahedronGeometry(1, 2)),
      at = one.attributes.position;
    // 敲出稜角，不要像一顆球。
    for (let i = 0; i < at.count; i++) {
      const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)],
        k = 0.86 + 0.16 * sin(x * 5.1 + y * 3.7) * cos(z * 4.3 - y * 2.9) + 0.07 * sin(x * 11 + z * 13);
      at.setXYZ(i, x * k, y * k, z * k);
    }
    one.computeVertexNormals();
    for (let i = 0; i < n; i++) {
      const a = i * 2.4,
        d = r * (i / n) ** 0.6,
        m = new T.Mesh(one, slag);
      m.position.set(sin(a) * d, tall * (1 - i / n) * 0.6, cos(a) * d);
      m.rotation.set(i, i * 2, i * 3);
      m.scale.set(0.26 + 0.12 * sin(i * 5), 0.16 + 0.1 * cos(i * 3), 0.24);
      g.add(m);
    }
    return g;
  };
  const feather = (() => {
      const s = new T.Shape();
      s.moveTo(-0.28, 0);
      s.bezierCurveTo(-0.75, 0.9, -0.62, 1.9, 0.1, 2.75);
      s.bezierCurveTo(0.5, 2.1, 0.72, 0.9, 0.3, 0);
      const g = new T.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 16 });
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - 0.35 * p.getX(i) ** 2 - 0.05 * p.getY(i) ** 2 * 0.4);
      g.computeVertexNormals();
      return g;
    })(),
    wedgeGeo = (() => {
      const g = new T.CylinderGeometry(0.17, 0.05, 0.62, 5, 1);
      g.translate(0, 0.22, 0);
      return g;
    })();
  const face = (o, p) => ((o.position.set(p.x, ground(p), p.z), (o.rotation.y = Math.atan2(heartAt.x - p.x, heartAt.z - p.z)), props.add(o)), o);
  const pins = slots.map((s) => {
      const g = new T.Group(),
        pin = new T.Mesh(wedgeGeo, bronze.clone()),
        band5 = new T.Mesh(new T.TorusGeometry(0.17, 0.024, 6, 20).rotateX(PI / 2).translate(0, 0.45, 0), new T.MeshStandardMaterial({ color: 0x3a2b1c, emissive: tint(hues[s.id], 0.5), metalness: 0.5, roughness: 0.4 })),
        cake = lump(9, 0.75, 0.3);
      pin.add(band5);
      g.add(pin, cake);
      return { g: face(g, s), pin, cake };
    }),
    panes = mounts.map((s) => {
      const g = new T.Group(),
        rim = lump(5, 0.5, 0.12);
      g.add(rim);
      const pane = new T.Mesh(feather, porcelain);
      g.add(pane);
      return { g: face(g, s), pane, rim, up: 0 };
    }),
    piles = heaps.map((s) => face(lump(13, 1.05, 0.5), s)),
    crumbs = lump(34, 5.4, 0.02);
  crumbs.children.forEach((m, i) => (m.scale.multiplyScalar(0.3), (m.position.y = 0.03), (m.rotation.y = i)));
  face(crumbs, heartAt);
  // 預熱時銅槽往外冒紅光。
  const heatRings = slots.map((s, i) => {
    const m = glowing(new T.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0), hoop, { tint: tint(hues[s.id]), five: 0, set: set5 });
    m.position.set(s.x, ground(s), s.z);
    m.scale.set(1.15, 1.1, 1.15);
    m.userData.i = i;
    props.add(m);
    return m;
  });
  onStage(props);
  props.traverse((m) => m.isMesh && m.material.isMeshStandardMaterial && (m.receiveShadow = true));
  props.visible = false;
  admit?.(props, () => (props.visible = false));

  // ---- 攻略組 ----
  const band = new Map(),
    models = { corin: 'npc_swordsman_corin', barton: 'npc_kob_shield_guard', wren: 'npc_intel_ranger', guard: 'npc_assault_light_knight' },
    crowd = new T.Group();
  crowd.name = 'floor43_cordon';
  root.add(crowd);
  let stage = 'away',
    tried = 0,
    ranks = [];
  // 亮色的布料會被頭燈打得過白，收一點。
  const cloth = (m) => {
    const c = m.clone();
    c.envMapIntensity = 0.9;
    return c;
  };
  async function muster() {
    stage = 'coming';
    tried = performance.now();
    try {
      const moulds = {};
      for (const [id, file] of Object.entries(models)) {
        const r = await fetch(new URL(`../../shared/models/npcs/${file}.glb`, import.meta.url));
        if (!r.ok) throw Error(r.status + ' ' + file);
        moulds[id] = bindBand(id, (await getSmartGltfLoader().parseAsync(await r.arrayBuffer(), '')).scene);
        // 一個一個來，中間讓畫面喘口氣。
        await new Promise((ok) => setTimeout(ok, 30));
      }
      for (const { id } of party) {
        const rig = moulds[id].raise({ corin: 1.68, barton: 1.84, wren: 1.7 }[id], cloth),
          group = new T.Group().add(rig.root),
          fig = createFigure(group, { wide: 1.4, tall: 2.6 });
        group.name = 'floor43_band_' + id;
        fig.dress();
        group.visible = false;
        root.add(group);
        group.updateMatrixWorld(true);
        const b = { id, rig, group, fig, ready: false, at: { x: 0, y: 0, z: 0 }, yaw: 0, phase: 0, age: random() * 9, act: null, actT: 0, hurt: 9 };
        band.set(id, b);
        admit(group, () => (b.ready = true));
      }
      // 外圈三十二人：同一套模型擺好姿勢凍起來，面數收到很少。
      for (const [k, id] of ['guard', 'barton', 'wren'].entries()) {
        const mine = cordon.filter((o) => [0, 1, 0, 2][o.rank % 4] === k),
          poses = ['idle', 'cheer'].map((name) => {
            const rig = moulds[id].raise(1, cloth);
            poseBand(rig, name === 'idle' ? { name, t: 1, age: 1, pace: 0 } : { name: 'attack', clip: 'cheer', t: 0.36, age: 1 });
            if (name === 'cheer') poseBand(rig, { name: 'attack', clip: 'cheer', t: 0.36, age: 2 });
            rig.root.updateMatrixWorld(true);
            return bake(rig);
          });
        for (const [n, list] of poses.entries())
          for (const { geo, mat } of list) {
            const m = new T.InstancedMesh(geo, mat, mine.length);
            m.receiveShadow = true;
            onStage(m);
            m.receiveShadow = true;
            crowd.add(m);
            ranks.push({ m, mine, cheer: !!n, tall: { guard: 1.76, barton: 1.84, wren: 1.7 }[id] });
          }
        await new Promise((ok) => setTimeout(ok, 30));
      }
      crowd.visible = false;
      admit(crowd, () => (stage = 'here'));
    } catch (e) {
      // 下載失敗時照樣打得完，只是看不見隊友。
      console.warn('[floor-043] raid', e);
      stage = 'missing';
    }
  }
  function bake(rig) {
    const v = new T.Vector3();
    return rig.skins.map((o) => {
      const g = o.geometry.index ? o.geometry.clone() : o.geometry.clone().setIndex([...Array(o.geometry.attributes.position.count).keys()]),
        n = g.attributes.position.count,
        p = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        if (o.isSkinnedMesh) o.getVertexPosition(i, v);
        else v.fromBufferAttribute(g.attributes.position, i);
        v.applyMatrix4(o.matrixWorld).toArray(p, i * 3);
      }
      g.setAttribute('position', new T.BufferAttribute(p, 3));
      for (const k of ['skinIndex', 'skinWeight']) g.deleteAttribute(k);
      g.computeVertexNormals();
      if (!g.attributes.uv) return { geo: g, mat: o.material };
      const small = thin(new T.Group().add(new T.Mesh(g, o.material)), 0.021);
      let geo = null;
      small.traverse((m) => m.isMesh && (geo = m.geometry));
      return { geo, mat: o.material };
    });
  }
  const pen = new T.Object3D();
  // 主角退到牆邊，站崗的人往兩旁讓開。鏡頭夾在人堆裡時，貼著鏡頭的不畫。
  const shy = cordon.map(() => 0);
  function giveWay(dt, who, camera) {
    cordon.forEach((s, k) => {
      const d = Math.min(hypot(s.x - who.x, s.z - who.z), hypot(s.x - camera.position.x, s.z - camera.position.z));
      shy[k] += ((d < 2.6 ? 1 : 0) - shy[k]) * (1 - exp(-(d < 2.6 ? 9 : 2) * dt));
    });
  }
  function standBy(cheer, lit, who, camera) {
    crowd.visible = lit;
    if (!lit) return;
    for (const o of ranks) {
      o.m.visible = o.cheer === cheer;
      if (!o.m.visible) continue;
      o.mine.forEach((s, k) => {
        // 每個人各自換氣，歡呼時各跳各的。
        const w = s.rank * 1.7,
          hop = cheer ? 0.09 * max(0, sin(now * 5 + w)) : 0;
        const c = cos(s.turn),
          q = -sin(s.turn),
          way = (who.x - s.x) * c + (who.z - s.z) * q > 0 ? -1 : 1,
          x = s.x + way * c * 1.5 * shy[s.rank],
          z = s.z + way * q * 1.5 * shy[s.rank],
          shut = hypot(x - camera.position.x, z - camera.position.z) < 1.5 && camera.position.y < TOP + 2.6;
        pen.position.set(x, ground({ x, z }) + hop, z);
        pen.rotation.set(0, s.turn - step + 0.05 * sin(now * 0.5 + w), 0);
        pen.scale.set(o.tall, o.tall * (1 + 0.006 * sin(now * 1.5 + w)), o.tall).multiplyScalar(shut ? 0.0001 : 1);
        pen.updateMatrix();
        o.m.setMatrixAt(k, pen.matrix);
      });
      o.m.instanceMatrix.needsUpdate = true;
    }
  }
  const posts = { corin: camp.corin, barton: camp.tank, wren: camp.wren };
  function people(dt, eye, raid, camera, guests) {
    const inside = raid.stage !== 'idle',
      near = inside ? inHall(eye) : abs(eye.y - camp.center.y) < 40 && guests,
      staged = raid.stage === 'egg' && raid.egg.t < glance.back && !raid.egg.busy;
    for (const b of band.values()) {
      const a = raid.allies.find((o) => o.id === b.id),
        post = posts[b.id];
      b.group.visible = b.ready && near;
      // 抬頭看劍脫落的那幾秒，走到鏡頭前的隊友先不畫，免得擋住畫面。
      if (staged && camera && hypot(a.x - camera.position.x, a.z - camera.position.z) < 4.5) b.group.visible = false;
      if (!b.group.visible) continue;
      b.age += dt;
      b.hurt += dt;
      let state;
      if (!inside) {
        const heed = b.heed ?? null,
          want = heed ? Math.atan2(heed.x - post.x, heed.z - post.z) : post.yaw;
        b.yaw += ((want - b.yaw + PI * 3) % (2 * PI) - PI) * (1 - exp(-6 * dt));
        Object.assign(b.at, { x: post.x, y: post.y, z: post.z });
        state = { name: 'idle', t: 1, calm: true };
      } else {
        Object.assign(b.at, { x: a.x, y: ground(a), z: a.z });
        b.yaw = a.facing;
        if (b.act && (b.actT += dt) > 1.1) b.act = null;
        state =
          raid.stage === 'over'
            ? raid.cheering ? { name: 'attack', clip: 'cheer', t: (b.cheer = (b.cheer ?? 0) + dt) } : { name: 'idle', t: 1, calm: true }
            : a.job && a.near ? { name: 'attack', clip: 'drive', t: a.t }
            : a.state === 'retreat' && !a.gait ? { name: 'bound', t: 1 }
            : a.dodge > 0 ? { name: 'chase', t: 1 }
            : b.hurt < 0.5 ? { name: 'stagger', t: b.hurt, hold: 0.55 }
            : raid.lure?.id === b.id && a.gait < 1 ? { name: 'attack', clip: 'brace', t: (b.brace = (b.brace ?? 0) + dt) }
            : b.act && a.gait < 3 ? { name: 'attack', clip: b.act, t: b.actT }
            : { name: a.gait > 0.4 ? 'chase' : 'idle', t: 1 };
        if (raid.lure?.id !== b.id) b.brace = 0;
        if (raid.stage !== 'over') b.cheer = 0;
      }
      const pace = inside ? a.gait : 0;
      b.phase += pace * dt * 1.55;
      poseBand(b.rig, { hold: 1, ...state, pace, phase: b.phase, age: b.age });
      b.flash = (b.flash ?? 9) + dt;
      const hot = b.flash < 0.2 ? 0.42 * (1 - b.flash * 5) : 0;
      for (const s of b.rig.skins) s.material.emissive?.setRGB(hot, hot * 0.2, hot * 0.2);
      b.group.position.set(b.at.x, b.at.y, b.at.z);
      b.fig.plant(b.at, b.yaw, sun, 0);
      b.fig.cast(true);
    }
    return near;
  }

  let seen = false;
  return {
    root,
    band,
    owns: (e) => (kin(e.id) || kin(e.foe) || ['shield', 'wedged', 'unwedged', 'caked', 'chore', 'fifth', 'allyhurt', 'retreat', 'brandburst'].includes(e.type)) && !!acts[e.type],
    cast: (e) => acts[e.type]?.(e),
    takes,
    trap(t) {
      const o = looks[t.kind](t);
      if (o.m) onStage(o.m), fx.add(o.m);
      held.set(t.id, { t, ...o });
    },
    clear(t) {
      const o = held.get(t.id);
      if (!o) return;
      held.delete(t.id);
      if (t.t >= (t.fuse ?? 1e9) || t.kind === 'blackice') o.end?.();
      // 被踩碎的黑冰。
      if (t.kind === 'blackice' && t.used) chips(t, 34, [[1.1, 1.7, 2.1], [0.5, 0.9, 1.2], [1.8, 2.1, 2.3]], 4, 0.12);
      if (!o.m) return;
      o.m.removeFromParent();
      o.m.traverse((m) => m.isMesh && (m.geometry.dispose(), m.material.dispose()));
    },
    // 提前把人和場地備妥。
    summon() {
      if (stage === 'away' || (stage === 'missing' && performance.now() - tried > 20000)) muster();
    },
    get here() {
      return stage === 'here' && [...band.values()].every((b) => b.ready);
    },
    // 頭頂的位置，名牌和血條用。
    top(id, out) {
      const b = band.get(id);
      return b?.group.visible ? out.set(b.at.x, b.at.y + 2.05, b.at.z) : null;
    },
    heed: (id, to) => band.get(id) && (band.get(id).heed = to),
    // guests 是營地裡有沒有人駐紮，goggles 讓銅線早一秒亮起來。
    update(dt, eye, raid, { camera, guests = true, goggles = false } = {}) {
      now += dt;
      const high = eye.y > TOP - 3 && inHall(eye);
      let astir = people(dt, eye, raid, camera, guests);
      const fight = high && raid.stage !== 'idle';
      props.visible = fight;
      if (fight) giveWay(dt, eye, camera);
      standBy(!!raid.cheering, high && stage === 'here' && raid.stage !== 'idle', eye, camera);
      if (fight) {
        const hot = raid.window > 0 ? 1 : goggles && raid.form === 2 && raid.clock < 1 ? 0.35 : 0;
        raid.lines.forEach((l, i) => {
          const p = pins[i],
            on = l.left > 0 || l.half;
          p.pin.visible = on;
          p.pin.position.y = l.left > 0 ? -0.14 : 0.2;
          p.pin.rotation.z = l.half ? 0.16 : 0;
          p.pin.material.emissive.copy(tint(hues[l.id], l.left > 0 ? 0.1 + 0.06 * sin(now * 5) : 0));
          p.cake.visible = l.caked;
          const u = heatRings[i].material.uniforms;
          heatRings[i].visible = hot > 0 && l.left <= 0;
          u.now.value = now;
          u.power.value = hot * (0.55 + 0.2 * sin(now * 9 + i));
        });
        raid.shards.forEach((s, i) => {
          const p = panes[i],
            on = s.wear > 0;
          p.up += ((on ? 1 : 0) - p.up) * (1 - exp(-9 * dt));
          p.pane.visible = p.up > 0.03;
          p.pane.position.y = -2.7 * (1 - p.up);
          p.pane.rotation.z = on ? 0.05 * (6 - s.wear) * (i % 2 ? 1 : -1) : 0;
          p.rim.visible = on || (raid.stage === 'egg' && raid.form === 1);
        });
        heaps.forEach((h, i) => (piles[i].visible = raid.stage === 'egg' && raid.form === 0 && !raid.kicked.has(h.id)));
        crumbs.visible = raid.grit > 0;
        crumbs.children.forEach((m, i) => (m.visible = i < raid.grit * 12));
        astir = true;
      }
      // 羽幕跟著牠走。
      if (veil && !veil.end) {
        const q = raid.lord?.();
        if (q?.id === veil.id && q.move?.plan.id === 'chorale') Object.assign(veil, { x: q.x, y: y0(q), z: q.z });
        else veil.end = now;
      }
      if (strain) {
        strain.left -= dt;
        if ((strain.next -= dt) <= 0) {
          strain.next = 0.06;
          const p = seat(strain.id),
            q = ahead(p, random() * 6.3, strain.blade ? 3.4 : 0.8 + random());
          chips(q, 2, EMBER, 2.4, strain.blade ? 0.1 : 1.6 + 2 * random());
          if (strain.blade) embers.puff(q.x, y0(q) + 0.2, q.z, 0.7, 0.6, { vy: 0.6, grow: 1.4, tone: 0.6 });
        }
        if (strain.left <= 0) strain = null;
      }
      if (trail) {
        trail.left -= dt;
        if ((trail.next -= dt) <= 0) {
          trail.next = 0.03;
          chips(seat(trail.id), 2, SILVER, 1.6, 0.9);
        }
        if (trail.left <= 0) trail = null;
      }
      for (const w of wheel) {
        w.t += dt;
        const rig = rigOf(w.id);
        if (!rig?.bone.wheel || w.t > 1.1) continue;
        // 徽記在輪上，五枚平分一圈。
        const a = (w.n / 5) * 2 * PI,
          p = rig.bone.wheel.localToWorld(new T.Vector3(sin(a) * 0.13, cos(a) * 0.13, 0.02));
        if (random() < 0.8 * w.k) shards.chips(p, UP, 1, [w.c], 0.8);
      }
      wheel = wheel.filter((w) => w.t < 1.1);
      for (const b of bows) if ((b.t -= dt) <= 0) b.land();
      bows = bows.filter((b) => b.t > 0);
      for (const o of [...live]) if (o.step((o.t += dt)) === false) drop(o);
      for (const o of held.values()) o.step(dt);
      seen = blades.update(dt) || live.size > 0 || held.size > 0;
      return astir || seen;
    },
    patches: (view) => [...band.values()].filter((b) => b.group.visible).map((b) => b.fig.patch(view)),
    reset() {
      for (const o of [...live]) drop(o);
      for (const { t } of [...held.values()]) this.clear({ ...t, fuse: 1e9 });
      blades.clear();
      strain = trail = veil = null;
      wheel = [];
      bows = [];
      for (const b of band.values()) Object.assign(b, { act: null, hurt: 9 });
    },
    hide() {
      this.reset();
      for (const b of band.values()) b.group.visible = false;
      props.visible = crowd.visible = false;
    },
    dispose() {
      this.reset();
      for (const b of band.values()) b.fig.dispose();
      root.removeFromParent();
    },
  };
}
