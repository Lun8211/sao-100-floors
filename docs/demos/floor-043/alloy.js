// 金境的招式畫面：從地裡冒出來的礦刺、釘在地上的鋼釘、罡風、震波、熔金重力場，還有藥罐蟲的毒霧和藥液。
// 規則在 warden.js 和 duel.js，這裡只照事件把東西擺出來。
import { T } from './kit.js';
import { onStage } from './foes.js';
import { WHITE } from './embers.js';
import { doorway, spotOf } from './rail-plan.js';
import { grown } from './strikes-plan.js';

const { sin, cos, min, max, PI, random, exp } = Math;
const F = (n) => n / 60,
  clamp = (v) => min(1, max(0, v)),
  smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t)),
  UP = new T.Vector3(0, 1, 0),
  GOLD = new T.Color(2.1, 1.25, 0.28),
  filings = [[2.6, 1.7, 0.5], [2.2, 1.1, 0.2], [1.5, 1.45, 1.35]],
  amber = [[1.9, 0.95, 0.18], [1.3, 0.55, 0.08], [2.2, 1.4, 0.5]];

// 庚鈞睡在閘樓裡。撞開以後站起來，踏兩步，張翅躍過軌道，落在台地正中。
const LAIR = { ...spotOf(doorway.x + 4.6, doorway.r) },
  RUN = [1.05, 1.5],
  LEAP = [1.5, 2.55];
export function soaring(q, spot) {
  const t = q.t;
  if (q.kind === 'gengjun') {
    if (q.state === 'bound') return (spot.set(LAIR.x, 0, LAIR.z), 0);
    if (q.state === 'rise') {
      const out = 5 * smooth((t - RUN[0]) / (RUN[1] - RUN[0])),
        k = clamp((t - LEAP[0]) / (LEAP[1] - LEAP[0])),
        from = LAIR.x - out;
      spot.x = from + (q.x - from) * k;
      spot.z = LAIR.z + (q.z - LAIR.z) * k;
      return 7.5 * 4 * k * (1 - k);
    }
    if (q.state === 'attack' && q.move?.plan.id === 'verdict') return t < F(41) ? 0 : t < F(85) ? 42 * clamp((t - F(41)) / F(37)) ** 1.5 : 46 * (1 - clamp((t - F(85)) / F(30)) ** 1.9);
  }
  return 0;
}

const flat = 'varying vec2 at;void main(){at=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const grain = `float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.2)))*43758.5);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
`;
// 重力場：地面浮起一層會流動的熔金，細紋往中心收。
const mirror = {
  vertexShader: 'varying vec2 at;varying vec3 seen;void main(){at=position.xz;vec4 p=modelViewMatrix*vec4(position,1.);seen=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
  fragmentShader: `varying vec2 at;varying vec3 seen;uniform float now,power;
${grain}
void main(){float d=length(at),a=atan(at.x,at.y);if(d>1.)discard;
vec2 q=at*13.;float w=n(q+vec2(now*.5,-now*.3))*.6+n(q*2.3-vec2(now*.7,now*.4))*.4;
float vein=smoothstep(.09,.0,abs(w-.5));
float pull=pow(.5+.5*sin(d*46.+now*5.+w*5.),10.)*(1.-d*.6);
float rim=smoothstep(.05,0.,abs(d-.985))+.5*smoothstep(.02,0.,abs(d-.94));
float shine=pow(clamp(w*1.2,0.,1.),8.);
vec3 c=vec3(.42,.2,.02)*(.5+.6*w)+vec3(1.05,.56,.1)*(vein*.5+pull*.42+rim)+vec3(1.35,.98,.4)*shine;
float o=(.42+.4*vein+.3*pull+rim*.5)*smoothstep(1.,.93,d)*power;gl_FragColor=vec4(c,min(.86,o));}`,
};
// 震波：一道往外推的金色簾幕。
const curtain = {
  vertexShader: flat,
  fragmentShader: `varying vec2 at;uniform float now,power;
${grain}
void main(){float w=n(vec2(at.x*90.,at.y*2.-now*5.))*.6+n(vec2(at.x*240.,at.y*5.-now*8.))*.4;
float f=pow(1.-at.y,1.5)*smoothstep(.12,.6,w*(1.25-at.y*.6))+pow(1.-at.y,9.)*.9;
gl_FragColor=vec4((vec3(1.7,.95,.2)*f+vec3(1.4,1.25,.9)*pow(1.-at.y,12.))*power,1.);}`,
};
// 合翼時擋在身前的六角金紋，一圈一圈往外盪。
const hex = {
  vertexShader: 'varying vec3 at,n,v;void main(){at=position;vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
  fragmentShader: `varying vec3 at,n,v;uniform float now,power;
float comb(vec2 p){p.x*=1.1547;p.y+=mod(floor(p.x),2.)*.5;p=abs(fract(p)-.5);return abs(max(p.x*1.5+p.y,p.y*2.)-1.);}
void main(){vec2 q=vec2(atan(at.x,at.z),asin(clamp(at.y,-1.,1.)))*4.6;float line=smoothstep(.13,.02,comb(q));
float d=length(vec2(at.x,at.y-.35)),wave=pow(.5+.5*sin(d*16.-now*15.),6.),rim=pow(1.-abs(dot(n,v)),2.2);
float edge=smoothstep(-.2,.35,at.z)*smoothstep(0.,.16,at.y);
gl_FragColor=vec4(vec3(1.7,1.02,.28)*(line*(.3+1.1*wave)+rim*.4+.05)*edge*power,1.);}`,
};
// 琥珀藥液：邊緣不規則的一灘，冒著小泡。
const pool = {
  vertexShader: 'varying vec2 at;void main(){at=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 at;uniform float now,power,seed;
${grain}
void main(){float d=length(at),a=atan(at.x,at.y);
float edge=.72+.24*n(vec2(cos(a),sin(a))*1.9+seed)+.05*sin(a*5.+seed);float k=smoothstep(edge,edge-.09,d);if(k<.01)discard;
vec2 q=at*7.;vec2 c=floor(q),f=fract(q)-.5;float t=fract(now*.55+h(c+seed)),b=smoothstep(.34*t,.34*t-.06,length(f-.22*vec2(h(c)-.5,h(c+3.)-.5)))*step(.62,h(c+7.))*(1.-t);
float w=n(at*3.+now*.12+seed),rim=smoothstep(edge-.2,edge-.03,d);
vec3 body=mix(vec3(.42,.17,.02),vec3(.95,.46,.07),w)+vec3(1.1,.62,.16)*rim*.8+vec3(1.6,1.05,.4)*b;
gl_FragColor=vec4(body,k*(.8+.15*b)*power);}`,
};
const make = (geo, shader, blending, uniforms = {}) => new T.Mesh(geo, new T.ShaderMaterial({ ...shader, uniforms: { now: { value: 0 }, power: { value: 0 }, ...uniforms }, transparent: true, depthWrite: false, side: T.DoubleSide, blending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3 }));
const disc = (() => {
  // 極座標的網格，頂點才跟得上地形。
  const p = [0, 0, 0],
    id = [],
    rings = 14,
    many = 48;
  for (let i = 1; i <= rings; i++) for (let k = 0; k < many; k++) p.push((sin((k / many) * 2 * PI) * i) / rings, 0, (cos((k / many) * 2 * PI) * i) / rings);
  for (let k = 0; k < many; k++) {
    const n = (k + 1) % many;
    id.push(0, 1 + k, 1 + n);
    for (let i = 0; i < rings - 1; i++) {
      const a = 1 + i * many;
      id.push(a + k, a + many + k, a + n, a + n, a + many + k, a + many + n);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setIndex(id);
  return g;
})();
// 棘輪釘：四方的釘身，一圈圈倒刺，頂上一顆鎏金的帽。
const tinted = (g, shade) => {
  const p = g.attributes.position,
    c = new Float32Array(p.count * 3),
    hue = new T.Color();
  for (let i = 0; i < p.count; i++) shade(hue, p.getX(i), p.getY(i)).toArray(c, i * 3);
  g.setAttribute('color', new T.BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
};
const nail = tinted(
  new T.LatheGeometry([[0, -0.5], [0.05, -0.2], [0.06, 0.1], [0.105, 0.14], [0.06, 0.2], [0.068, 0.42], [0.115, 0.46], [0.068, 0.52], [0.075, 0.74], [0.125, 0.78], [0.075, 0.84], [0.08, 1], [0.17, 1.02], [0.17, 1.13], [0.1, 1.18], [0, 1.18]].map(([x, y]) => new T.Vector2(x, y)), 6).toNonIndexed(),
  (c, x, y) => c.setHex(y > 0.99 ? 0xf0b040 : 0x4c505a),
);
// 礦刺：六角的晶柱，根部暗、尖端亮。
const spire = tinted(new T.LatheGeometry([[0.7, 0], [1, 0.2], [0.8, 0.72], [0, 1]].map(([x, y]) => new T.Vector2(x, y)), 6).toNonIndexed(), (c, x, y) => c.setHex(0x7a4a14).lerp(new T.Color(0xffd878), y ** 1.4));
const ORES = 72;

export function createAlloy({ scene, embers, shards, heightAt, admit, body }) {
  const root = new T.Group(),
    kept = new T.Group(),
    steel = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.36, metalness: 0.7, emissive: 0x000000 }),
    ore = new T.InstancedMesh(spire, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.45, flatShading: true, emissive: 0x3a1c02 }), ORES),
    bits = Array.from({ length: ORES }, () => ({ t: 9, delay: 0, p: new T.Vector3(), tall: 1, thick: 0.2, q: new T.Quaternion() })),
    pen = new T.Object3D();
  root.name = 'floor43_alloy';
  scene.add(root);
  kept.add(make(disc, mirror, T.NormalBlending), make(disc, curtain, T.AdditiveBlending), make(disc, pool, T.NormalBlending, { seed: { value: 0 } }), new T.Mesh(nail, steel));
  const ward = onStage(make(new T.SphereGeometry(1, 40, 20, 0, 2 * PI, 0, PI / 2), hex, T.AdditiveBlending));
  const girth = grown('gengjun');
  ward.scale.set(3.9 * girth, 4.6 * girth, 3.9 * girth);
  ward.renderOrder = 3;
  root.add(ward);
  kept.scale.setScalar(1e-3);
  root.add(ore, kept);
  onStage(root);
  admit?.(root, () => ((kept.visible = false), (ore.visible = false), (ward.visible = false)));
  let next = 0,
    now = 0;
  const live = new Set(),
    held = new Map(),
    ground = (x, z, up = 0) => new T.Vector3(x, heightAt({ x, z }) + up, z);
  function hold(m, step, more = {}) {
    onStage(m).renderOrder = 2;
    root.add(m);
    const o = { m, t: 0, step, ...more };
    live.add(o);
    step(0, 0);
    return o;
  }
  function drop(o) {
    live.delete(o);
    o.m.removeFromParent();
    if (o.m.material !== steel) o.m.material.dispose();
    if (o.m.geometry !== disc && o.m.geometry !== nail) o.m.geometry.dispose();
  }
  // 貼著地形鋪一塊圓。
  function sheet(shader, { x, z }, r, uniforms) {
    const g = disc.clone(),
      q = g.attributes.position,
      y = heightAt({ x, z });
    for (let i = 0; i < q.count; i++) q.setY(i, heightAt({ x: x + q.getX(i) * r, z: z + q.getZ(i) * r }) - y + 0.13);
    const m = make(g, shader, T.NormalBlending, uniforms);
    m.position.set(x, y, z);
    m.scale.set(r, 1, r);
    return m;
  }
  function sprout(x, z, tall, lean, way, delay) {
    const b = bits[next];
    next = (next + 1) % ORES;
    Object.assign(b, { t: -delay, tall, thick: 0.07 + 0.075 * tall * (0.7 + 0.5 * random()) });
    b.p.copy(ground(x, z, -0.15));
    pen.rotation.set(0, way, 0);
    pen.rotateX(lean);
    pen.rotateY(random() * 6);
    b.q.copy(pen.quaternion);
  }
  // 地上揚起一圈塵。
  const ringOut = (x, z, size, speed, tone = 0.25, many = 26) => {
    for (let i = 0; i < many; i++) {
      const a = (i / many) * 2 * PI + random() * 0.2,
        p = ground(x + sin(a) * size, z + cos(a) * size, 0.3);
      embers.puff(p.x, p.y, p.z, 1.2 + random() * 1.2, 0.7 + random() * 0.6, { vx: sin(a) * speed, vz: cos(a) * speed, vy: 0.4 + random() * 0.6, grow: 1.7, tone });
    }
  };
  const acts = {
    // ---- 庚鈞 ----
    ringing({ id }) {
      const p = body(id);
      shards.chips(p.clone().add({ x: 0, y: 1.3, z: 0 }), UP, 26, filings, 2.4);
    },
    ore({ area, near, far, tone }) {
      const { x, z, facing, halfAngle } = area,
        many = 20 + tone * 3;
      for (let k = 0; k < many; k++) {
        const a = facing + ((k + random()) / many - 0.5) * 2 * halfAngle,
          d = near + (far - near) * random();
        sprout(x + sin(a) * d, z + cos(a) * d, 0.8 + 1.3 * random() ** 1.6 + 0.2 * tone, 0.15 + 0.4 * random(), a + (random() - 0.5) * 1.2, 0.05 * random());
      }
      for (let k = 0; k < 9; k++) {
        const a = facing + (random() - 0.5) * 2 * halfAngle,
          d = near + (far - near) * random(),
          p = ground(x + sin(a) * d, z + cos(a) * d, 0.3);
        shards.chips(p, UP, 3, filings, 3.4);
        embers.puff(p.x, p.y, p.z, 1.1, 0.8, { vy: 1.2, grow: 1.8, tone: 0.3 });
      }
    },
    volley({ id, stakes, time }) {
      const from = body(id).add({ x: 0, y: 1.6, z: 0 });
      shards.chips(from, UP, 24, filings, 4);
      for (const t of stakes) {
        const m = new T.Mesh(nail, steel),
          to = ground(t.x, t.z, 0.12),
          slant = new T.Quaternion().setFromEuler(new T.Euler(0.14 + 0.2 * random(), t.turn, 0, 'YXZ')),
          way = new T.Vector3(),
          fly = new T.Quaternion(),
          land = max(time, t.wait),
          top = max(from.y, to.y) + 5;
        held.set(
          t.id,
          hold(m, (s) => {
            const k = clamp(s / land);
            m.position.lerpVectors(from, to, k);
            m.position.y += 4 * (top - max(from.y, to.y)) * k * (1 - k);
            if (k < 1) {
              way.copy(to).sub(from).setY(to.y - from.y + 4 * 5 * (1 - 2 * k)).normalize();
              m.quaternion.copy(fly.setFromUnitVectors(UP, way.negate()));
              m.scale.setScalar(0.95);
            } else {
              if (!m.userData.set) {
                m.userData.set = true;
                embers.puff(to.x, to.y + 0.2, to.z, 0.9, 0.6, { vy: 0.6, grow: 1.7, tone: 0.3 });
                shards.chips(to, UP, 4, filings, 2.6);
              }
              const shake = 0.12 * exp(-(s - land) * 9) * sin(s * 90);
              m.quaternion.copy(slant).multiply(fly.setFromAxisAngle(way.set(1, 0, 0), shake));
              m.scale.setScalar(1);
            }
            return true;
          }),
        );
      }
    },
    // 罡風：一片一片的弧光往前推，花瓣大小的金屑跟著飛，釘子一根根炸開。
    gale({ id, area, stakes }) {
      const from = body(id),
        { facing, halfAngle, radius } = area;
      for (let k = 0; k < 5; k++) {
        const a = facing + ((k - 2) / 2) * halfAngle * 0.8,
          to = ground(area.x + sin(a) * radius, area.z + cos(a) * radius, 1.2);
        embers.fly(from.clone().setY(heightAt(area) + 1.4), to, a, { size: 3.4, time: 0.3 + 0.03 * k, tilt: (k - 2) * 0.12, tint: k % 2 ? WHITE : GOLD });
      }
      for (let k = 0; k < 44; k++) {
        const a = facing + (random() - 0.5) * 2 * halfAngle,
          d = 2 + random() * 5,
          v = 17 + 9 * random(),
          p = ground(area.x + sin(a) * d, area.z + cos(a) * d, 0.4 + random() * 1.6);
        embers.puff(p.x, p.y, p.z, 1.3 + random(), 0.6 + random() * 0.4, { vx: sin(a) * v, vz: cos(a) * v, vy: 0.5, grow: 1.5, tone: 0.15 });
      }
      for (const t of stakes) {
        const p = ground(t.x, t.z, 0.6);
        shards.chips(p, UP, 12, filings, 5);
        embers.flame(p.x, p.y - 0.5, p.z, 1.3, 0.35, { tone: 1 });
      }
    },
    shutter({ id }) {
      const p = body(id);
      shards.chips(p, UP, 34, filings, 2.2);
      ringOut(p.x, p.z, 2.4, 3, 0.2, 16);
    },
    charge({ id, move }) {
      const p = body(id);
      shards.chips(p, UP, move === 'sting' ? 12 : 18, move === 'sting' ? amber : filings, 1.4);
    },
    smash({ id, move, key, area }) {
      const p = body(id);
      if (key === 'paw') {
        embers.slam(area.x, area.z, 4, false);
        shards.chips(ground(area.x, area.z, 0.4), UP, 46, filings, 5);
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * 2 * PI + random();
          sprout(area.x + sin(a) * 2.2, area.z + cos(a) * 2.2, 0.8 + random() * 0.6, 0.7, a, 0);
        }
        return true;
      }
      if (key === 'field') return true;
      if (key === 'quake') {
        ringOut(area.x, area.z, 2.6, 11, 0.2, 34);
        // 胸口的熔爐噴出一片紅火星。
        const fore = foresight(id);
        shards.chips(p.clone().add(fore), UP, 50, [[2.8, 0.8, 0.15], [2.6, 1.6, 0.4], [2, 0.3, 0.1]], 5);
        for (let k = 0; k < 14; k++) embers.flame(p.x + fore.x, p.y - 1 + random() * 0.8, p.z + fore.z, 0.42, 0.22 + 0.2 * random(), { vx: fore.x * (3 + 3 * random()) + 5 * (random() - 0.5), vz: fore.z * (3 + 3 * random()) + 5 * (random() - 0.5), vy: 1.5 * random(), tone: 0.6 });
        return true;
      }
      if (key === 'tips') {
        for (const s of [-1, 1]) embers.fly(p.clone().setY(p.y - 1.1), p.clone().setY(p.y - 1.2), facingOf(id) + s * 1.35, { size: 7, time: 0.12, tilt: s * 0.1, tint: GOLD });
        return true;
      }
      if (key === 'core') {
        embers.slam(area.x, area.z, 6.4);
        ringOut(area.x, area.z, 4, 15, 0.25, 44);
        for (let k = 0; k < 12; k++) shards.chips(ground(area.x + (random() - 0.5) * 8, area.z + (random() - 0.5) * 8, 0.5), UP, 9, filings, 7);
        return true;
      }
      // ---- 督軍 ----
      const away = new T.Vector3(sin(area.facing), 0, cos(area.facing));
      if (key === 'left' || key === 'right') return embers.fly(p.clone().addScaledVector(away, 1), p.clone().addScaledVector(away, 2.5), area.facing, { size: 0.45, time: 0.07, tilt: PI / 2, tint: GOLD }), shards.chips(p.clone().addScaledVector(away, 2.2), away, 9, filings, 4), true;
      if (key === 'cross') {
        for (const s of [-0.7, 0.7]) embers.fly(p.clone().addScaledVector(away, 0.4), p.clone().addScaledVector(away, 1), area.facing, { size: 1.7, time: 0.09, tilt: s, tint: GOLD });
        return true;
      }
      if (key === 'tail') {
        const q = ground(area.x + away.x * 4.6, area.z + away.z * 4.6, 0.3);
        shards.chips(q, UP, 28, amber, 4);
        for (let k = 0; k < 7; k++) embers.puff(q.x + random() - 0.5, q.y + 0.2, q.z + random() - 0.5, 0.7, 0.6, { vx: 2 * (random() - 0.5), vz: 2 * (random() - 0.5), vy: 1 + random(), grow: 1.3, tone: 0.35 });
        return true;
      }
      if (key === 'dash') return embers.fly(p, p.clone().addScaledVector(away, 1.2), area.facing, { size: 2.8, time: 0.12, tint: GOLD }), true;
      return false;
    },
    soar({ id }) {
      const p = body(id);
      ringOut(p.x, p.z, 2, 9, 0.2, 36);
      shards.chips(p, UP, 30, filings, 5);
    },
    // 熔金流星拖著火落下來。
    meteor({ id }) {
      const { x, z } = body(id),
        y = heightAt({ x, z });
      for (let k = 0; k < 34; k++) {
        const s = k / 34;
        embers.flame(x + (random() - 0.5) * 2, y + 44 * (1 - s ** 1.9) + 2, z + (random() - 0.5) * 2, 2.4, 0.5, { delay: s * 0.5, tone: 1, vy: 6 });
      }
    },
    wave({ trap: t }) {
      const g = new T.CylinderGeometry(1, 1, 1, 96, 1, true).translate(0, 0.5, 0),
        m = make(g, curtain, T.AdditiveBlending),
        y = heightAt(t) - 0.4;
      m.position.set(t.x, y, t.z);
      hold(m, (s) => {
        const k = s / t.life,
          r = t.near + (t.far - t.near) * k;
        m.scale.set(r, 2.6 - 0.9 * k, r);
        m.material.uniforms.now.value = now;
        m.material.uniforms.power.value = 1.2 * min(1, s * 20) * (1 - smooth((k - 0.86) / 0.16));
        return k < 1.02;
      });
    },
    gravity({ trap: t }) {
      const m = sheet(mirror, t, t.r);
      held.set(
        t.id,
        hold(m, (s) => {
          m.material.uniforms.now.value = s;
          m.material.uniforms.power.value = smooth(s / 0.5) * smooth((t.life - s) / 0.6);
          // 金屑沉沉地往下墜。
          if (s > 0.2 && s < t.life - 0.8 && random() < 0.5) {
            const a = random() * 2 * PI,
              d = Math.sqrt(random()) * t.r * 0.9,
              p = ground(t.x + sin(a) * d, t.z + cos(a) * d, 0.1);
            embers.flame(p.x, p.y, p.z, 0.32, 0.7, { tone: 1, vy: 0.5 });
          }
          return s < t.life;
        }),
      );
    },
    // ---- 督軍和藥罐蟲 ----
    slip({ x, z, facing, far, time }) {
      const p = ground(x, z, 1.2),
        q = ground(x + sin(facing) * far, z + cos(facing) * far, 1.2);
      embers.fly(p, q, facing, { size: 2.2, time, tint: GOLD });
      for (let k = 0; k < 16; k++) {
        const s = p.clone().lerp(q, k / 16);
        shards.chips(s, UP, 2, amber, 1.6);
      }
      return true;
    },
    infuse({ id, vials }) {
      const p = body(id);
      for (let k = 0; k < 16 * vials; k++) embers.puff(p.x + (random() - 0.5) * 0.9, p.y - 1 + random() * 1.4, p.z + (random() - 0.5) * 0.9, 0.7, 0.8 + 0.5 * random(), { delay: 0.3 * random(), vx: (random() - 0.5) * 3, vz: (random() - 0.5) * 3, vy: 0.2 + random(), grow: 1.5, tone: 2 });
      shards.chips(p, UP, 30 * vials, amber, 4);
    },
    uncork({ id }) {
      const p = body(id).add({ x: 0, y: 0.35, z: 0 });
      shards.chips(p, UP, 40, amber, 3.6);
      for (let k = 0; k < 10; k++) embers.puff(p.x, p.y, p.z, 0.8, 0.8, { vx: (random() - 0.5) * 4, vz: (random() - 0.5) * 4, vy: 1 + random(), grow: 1.8, tone: 2 });
    },
    clog: ({ id }) => shards.chips(body(id).add({ x: 0, y: 0.4, z: 0 }), UP, 46, amber, 2),
    mist({ id, facing, dur = 0.55 }) {
      const p = body(id).add({ x: sin(facing) * 0.4, y: 0.42, z: cos(facing) * 0.4 });
      for (let k = 0; k < 30; k++) {
        const s = k / 30,
          a = facing + (s - 0.5) * 0.7 + (random() - 0.5) * 0.35,
          v = 5 + 3.4 * random();
        embers.puff(p.x, p.y, p.z, 1 + random() * 0.7, 0.75 + random() * 0.5, { delay: s * dur, vx: sin(a) * v, vz: cos(a) * v, vy: -0.5 + random() * 0.9, grow: 2, tone: 2 });
      }
    },
    // 打針時一股一股往盔甲裡推。
    drip({ id, time }) {
      const p = body(id);
      for (let k = 0; k < 9; k++) embers.puff(p.x, p.y + 0.3, p.z, 0.5, 0.6, { delay: (k / 9) * time, vy: 1 + random(), vx: random() - 0.5, vz: random() - 0.5, grow: 1.8, tone: 2 });
    },
    dripped: ({ id }) => shards.chips(body(id), UP, 34, amber, 2.4),
    spill({ trap: t }) {
      const m = sheet(pool, t.area ?? t, (t.area ?? t).radius * 1.18, { seed: { value: random() * 9 } });
      held.set(
        t.id,
        hold(m, (s) => {
          const u = m.material.uniforms;
          u.now.value = s;
          u.power.value = min(1, s * 4) * smooth((t.life - s) / 1.2);
          const k = 0.35 + 0.65 * (1 - exp(-s * 7));
          m.scale.x = m.scale.z = (t.area ?? t).radius * 1.18 * k;
          return s < t.life;
        }),
      );
      shards.chips(ground(m.position.x, m.position.z, 0.4), UP, 34, amber, 3);
    },
  };
  // 首領正前方兩公尺半，胸口的位置。
  let facingOf = () => 0;
  const foresight = (id) => new T.Vector3(sin(facingOf(id)) * 2.4, 0.3, cos(facingOf(id)) * 2.4);
  return {
    look: (f) => (facingOf = f),
    cast: (e) => acts[e.type]?.(e) ?? false,
    // 哪些事歸這裡畫。凱爾薩斯和鹿神的留給 cinders.js。
    owns: (e) => !!acts[e.type] && !['kael', 'stag'].includes(e.id),
    takes: (t) => ['stake', 'wave', 'gravity'].includes(t.kind) || t.look === 'amber',
    trap(t) {
      if (t.kind === 'wave' || t.kind === 'gravity') acts[t.kind]({ trap: t });
    },
    clear(t) {
      const o = held.get(t.id);
      if (!o) return;
      held.delete(t.id);
      if (t.kind === 'stake') {
        if (!t.blown) shards.chips(ground(t.x, t.z, 0.6), UP, 16, filings, 2.6);
        drop(o);
      } else if (t.t < t.life && live.has(o)) drop(o);
    },
    // t 是合翼以後過了多久，沒有在合翼時是負的。
    shell({ x, y, z }, yaw, t) {
      const k = t < 0 ? 0 : smooth((t - F(12)) / 0.12) * (1 - smooth((t - F(41)) / 0.07));
      ward.visible = k > 0.01;
      if (!ward.visible) return;
      ward.position.set(x + sin(yaw) * 0.9 * girth, y - 0.2, z + cos(yaw) * 0.9 * girth);
      ward.rotation.y = yaw;
      ward.material.uniforms.now.value = now;
      ward.material.uniforms.power.value = k;
    },
    // 罡風要來時，還立著的釘子先燒紅。
    heat(k) {
      steel.emissive.setRGB(1.3 * k * k, 0.34 * k * k, 0.03 * k * k);
    },
    update(dt) {
      now += dt;
      for (const o of live) if (o.step((o.t += dt), dt) === false) drop(o);
      let n = 0;
      for (let k = 0; k < ORES; k++) {
        const b = bits[k];
        b.t += dt;
        const up = b.t < 0 ? 0 : (1 - (1 - clamp(b.t / 0.09)) ** 3) * (1 - smooth((b.t - 0.55) / 0.35));
        pen.position.copy(b.p);
        pen.quaternion.copy(b.q);
        pen.scale.set(b.thick, max(1e-4, b.tall * up), b.thick);
        if (up <= 0) pen.scale.setScalar(0);
        else n++;
        pen.updateMatrix();
        ore.setMatrixAt(k, pen.matrix);
      }
      ore.visible = n > 0;
      if (n) ore.instanceMatrix.needsUpdate = true;
      return n > 0 || live.size > 0;
    },
    reset() {
      for (const o of [...live]) drop(o);
      held.clear();
      for (const b of bits) b.t = 9;
      steel.emissive.setRGB(0, 0, 0);
      ward.visible = false;
    },
    dispose() {
      for (const o of [...live]) drop(o);
      root.removeFromParent();
    },
  };
}
