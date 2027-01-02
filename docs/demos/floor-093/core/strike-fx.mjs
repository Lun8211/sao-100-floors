// 揮劍與重擊的共用特效：弧光、突刺的光、地裂、煙塵、碎片、光幕。團長的招式與殘影都用這一套。
//
//   const fx = createStrikeFx({ root, phone });
//   fx.slash({ x, y, z, f, reach, half, tilt, color, ink });。一道弧光，f 是正面方向
//   fx.update(dt);
//
// 每一種都是固定數量的網格輪流用（池），開戰之後不再新增物件。動作全在著色器裡算，JS 只給起點、方向與時間。
// ink（0～1）是暗部的濃度：0 只會加亮，1 會先把背景壓暗再發光，刀光才有份量。
import * as THREE from 'three';
import { VEIL } from './aurora.mjs';
import { PETAL_EDGE } from './petal-shape.mjs';

const { PI, min, max, sin, cos, atan2, hypot } = Math;
const u = value => ({ value });

// 先壓暗再發光：顏色直接加上去，alpha 決定蓋掉多少背景
const INK = {
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
};

const NOISE = `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }`;

/* ---------- 弧光：u 沿著揮動的方向，v 由內往外 ---------- */
const SLASH = {
  life: 0.42,
  uniforms: () => ({
    uT: u(0), uR: u(3), uIn: u(0.34), uH: u(1), uDir: u(1), uTilt: u(0), uC: u(new THREE.Color()), uInk: u(0.7), uA: u(1),
    uCut: u(2),
  }),
  vertex: `
    uniform float uR, uIn, uH, uDir, uTilt; varying vec2 vQ;
    void main(){ vQ = position.xy; float a = mix(-uH, uH, position.x) * uDir, r = uR * mix(uIn, 1., position.y);
      vec3 p = vec3(sin(a) * r, 0., cos(a) * r); p.y = p.x * sin(uTilt); p.x *= cos(uTilt);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
  fragment: `
    uniform float uT, uInk, uA, uH, uCut; uniform vec3 uC; varying vec2 vQ; ${NOISE}
    void main(){ float s = vQ.x, v = vQ.y, go = min(1., uT / .13), head = 1.22 * (1. - (1. - go) * (1. - go)), fade = (1. - smoothstep(.13, .42, uT)) * smoothstep(uCut, uCut - .07, s);
      float front = smoothstep(head, head - .045, s), tail = smoothstep(head - mix(.95, .5, 1. - fade) - .1, head - .12, s), body = front * tail * smoothstep(0., .2, s) * smoothstep(1., .84, s);
      float brush = noise(vec2(v * 30., s * uH * 2.6 + uT * 5.)), edge = pow(v, 16.) * smoothstep(1., .99, v), flesh = pow(smoothstep(.05, .96, v), 2.2) * smoothstep(1., .985, v) * (.22 + 1.15 * brush * brush);
      float lead = smoothstep(.16, 0., head - s) * front * v; vec3 c = mix(uC, vec3(1.), min(.85, edge * .7 + lead * .35));
      gl_FragColor = vec4(c * body * (edge * 1.7 + flesh * .95 + lead * .7) * fade * uA, body * min(1., flesh * 1.3) * uInk * fade); }`,
};

/* ---------- 突刺的光：u 沿著劍尖的方向，v 是寬度（-1～1），永遠面向鏡頭 ---------- */
const LANCE = {
  life: 0.4,
  uniforms: () => ({ uT: u(0), uR: u(4), uW: u(0.5), uC: u(new THREE.Color()), uInk: u(0.7), uA: u(1), uCut: u(2) }),
  vertex: `
    uniform float uR, uW; varying vec2 vQ;
    void main(){ vQ = position.xy; float s = position.x; vec4 c = modelViewMatrix * vec4(0., 0., s * uR, 1.); vec3 ax = normalize((modelViewMatrix * vec4(0., 0., 1., 0.)).xyz), side = normalize(cross(ax, normalize(c.xyz)));
      c.xyz += side * position.y * uW * (.35 + .65 * sin(3.1416 * pow(s, 1.7))); gl_Position = projectionMatrix * c; }`,
  fragment: `
    uniform float uT, uInk, uA, uCut; uniform vec3 uC; varying vec2 vQ; ${NOISE}
    void main(){ float s = vQ.x, x = abs(vQ.y), head = 1.15 * (1. - pow(1. - min(1., uT / .1), 3.)), fade = (1. - smoothstep(.1, .4, uT)) * smoothstep(uCut, uCut - .06, s);
      float body = smoothstep(head, head - .05, s) * smoothstep(head - mix(1.2, .55, 1. - fade), head - .1, s) * smoothstep(0., .12, s), core = smoothstep(.2, 0., x), brush = noise(vec2(vQ.y * 9., s * 7. - uT * 26.)), flesh = smoothstep(1., .25, x) * (.35 + .75 * brush);
      gl_FragColor = vec4(mix(uC, vec3(1.), core * .8) * body * (core * 1.8 + flesh * .7) * fade * uA, body * flesh * uInk * fade); }`,
};

/* ---------- 地裂：從落點往外的裂紋，先亮後暗，最後留下暗痕再淡掉 ---------- */
const CRACK = {
  life: 2.6,
  uniforms: () => ({ uT: u(0), uR: u(2), uLong: u(1), uSeed: u(0), uC: u(new THREE.Color()), uA: u(1) }),
  vertex: `
    uniform float uR, uLong; varying vec2 vP;
    void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * uR, 0., (position.z + (uLong - 1.) * .5) * uR * uLong, 1.); }`,
  fragment: `
    uniform float uT, uSeed, uA; uniform vec3 uC; varying vec2 vP; ${NOISE}
    // 一條裂紋是一段段折線：每 1/8 半徑換一個方向，石頭才像裂開，不像長出樹根
    float web(vec2 p, float n, float seed, float from){ float r = length(p), a = atan(p.x, p.y) / 6.2832 + .5, home = floor(a * n), line = 0.;
      for (int j = -1; j <= 1; j++) { float lane = home + float(j), id = mod(lane, n), far = .42 + .56 * hash(vec2(id, seed)), k = r * 8., bend = mix(hash(vec2(id * 3.1 + floor(k), seed)), hash(vec2(id * 3.1 + floor(k) + 1., seed)), fract(k)) - .5;
        float c = (lane + .5 + (hash(vec2(id, seed + 2.)) - .5) * .55) / n, d = abs((a - c) * 6.2832 * r - bend * .17), w = .017 * (1.1 - r / far) + .004; line = max(line, smoothstep(w, w * .35, d) * step(r, far) * smoothstep(from, from + .06, r)); }
      return line; }
    // 種子是從頂點內插過來的，每一點會差一點點，亂數就整個不同、變成雜點：先收回小數一位
    void main(){ float r = length(vP); if (r > 1.) discard; float seed = floor(uSeed * 10. + .5) / 10., grow = 1. - pow(1. - min(1., uT / .13), 3.), on = smoothstep(grow, grow - .1, r), hot = exp(-uT * 4.6), left = 1. - smoothstep(1.5, 2.6, uT);
      float line = min(1., web(vP, 9., seed, .02) + web(vP, 17., seed + 4., .3) * .7), slab = step(.5, noise(floor(vP * 5.) + seed)) * smoothstep(.62, .2, r);
      float bruise = smoothstep(.8, .0, r) * (.26 + .2 * slab) * (.6 + .6 * noise(vP * 6. + seed)); gl_FragColor = vec4(mix(uC, vec3(1.), hot * .55) * line * (hot * 1.9 + .06) * on * uA + uC * smoothstep(.55, 0., r) * hot * .45 * uA, (line * .9 + bruise) * on * left); }`,
};

/* ---------- 煙塵：貼著地面往外滾的一圈霜塵 ---------- */
const DUST = {
  life: 1.15,
  count: phone => (phone ? 12 : 22),
  uniforms: () => ({ uT: u(0), uR: u(2.4), uC: u(new THREE.Color()), uA: u(1) }),
  vertex: `
    attribute vec4 aR; uniform float uT, uR; varying vec2 v; varying float vA, vS;
    void main(){ v = uv * 2. - 1.; vS = aR.w; float a = aR.x * 6.2832, k = uT / mix(.7, 1.15, aR.y), out_ = 1. - pow(1. - min(1., k), 3.), r = uR * (.18 + out_ * mix(.55, 1., aR.z));
      vec4 e = modelViewMatrix * vec4(sin(a) * r, .12 + aR.w * .3 + out_ * .28, cos(a) * r, 1.); e.xy += position.xy * uR * mix(.34, .62, aR.y) * (.45 + out_ * .8); vA = smoothstep(0., .08, k) * smoothstep(1., .25, k); gl_Position = projectionMatrix * e; if (vA < .01) gl_Position = vec4(2., 2., 2., 1.); }`,
  fragment: `
    uniform float uT, uA; uniform vec3 uC; varying vec2 v; varying float vA, vS; ${NOISE}
    void main(){ float d = length(v), n = noise(v * 2.2 + vS * 20. + uT * .6), a = smoothstep(1., .1, d + (n - .5) * .7) * vA * .3 * uA; gl_FragColor = vec4(uC * a * (.75 + .5 * n), a); }`,
};

/* ---------- 碎片：0 石屑、1 霜晶、2 夜色的花瓣（她翼上的）、3 花瓣 ---------- */
const CHIP = { stone: 0, frost: 1, dusk: 2, petal: 3 };
const CHIPS = {
  life: 1.7,
  count: phone => (phone ? 16 : 34),
  uniforms: () => ({ uT: u(0), uKind: u(0), uR: u(2), uH: u(PI), uUp: u(1), uC: u(new THREE.Color()), uA: u(1), uSome: u(1) }),
  vertex: `
    attribute vec4 aR; uniform float uT, uKind, uR, uH, uUp, uSome; varying vec2 v; varying float vA, vS;
    void main(){ v = uv * 2. - 1.; vS = aR.w; float light = step(1.5, uKind), a = mix(-uH, uH, aR.x), t = max(0., uT - aR.y * .07), go = 1. - exp(-t * mix(2.6, 3.6, light)), r = uR * (.22 + go * mix(.35, 1.05, aR.z)), fall = mix(8.5, 1.5, light);
      float y = .12 + aR.w * .35 * (1. + light) + uUp * mix(2., 4.2, aR.y) * (light > .5 ? go * .42 : t) - .5 * fall * t * t, land = max(.03, y); vec3 c = vec3(sin(a) * r, land, cos(a) * r); c.x += light * sin(t * 4. + aR.w * 9.) * .16;
      float flying = step(.031, y), w = aR.w * 40. + t * mix(16., 5., light) * (aR.x - .5) * 2. * mix(.15, 1., flying), size = mix(mix(.06, .15, aR.z * aR.z), mix(.07, .11, aR.z), light); vec2 p = vec2(position.x * (light < .5 ? .8 : uKind < 2.5 ? .8 : .5), position.y) * size * (uKind > 1.5 && uKind < 2.5 ? 1.25 : 1.) * (uKind > .5 && uKind < 1.5 ? vec2(.5, 2.1) : vec2(1.));
      p = vec2(p.x * cos(w) - p.y * sin(w), p.x * sin(w) + p.y * cos(w)); vec4 e = modelViewMatrix * vec4(c, 1.); e.xy += p * smoothstep(.5, 3.5, -e.z); vA = smoothstep(0., .03, t) * smoothstep(1.7, .9, uT + aR.z * .35) * step(fract(aR.x * 7.7 + aR.w * 3.1), uSome); gl_Position = projectionMatrix * e; if (vA < .01) gl_Position = vec4(2., 2., 2., 1.); }`,
  fragment: `
    uniform float uKind, uA; uniform vec3 uC; varying vec2 v; varying float vA, vS; ${PETAL_EDGE}
    void main(){ float a = vA * uA; if (uKind < .5) { if (abs(v.x) * (1.1 + vS) + abs(v.y) > 1.) discard; gl_FragColor = vec4(mix(vec3(.09, .11, .15), vec3(.42, .5, .6), step(v.x * .6 + .1, v.y)) * a, a); }
      else if (uKind < 1.5) { float d = abs(v.x) + abs(v.y); if (d > 1.) discard; gl_FragColor = vec4(mix(uC, vec3(1.), smoothstep(.55, 0., d)) * a * 1.2, a * .3); }
      else if (uKind < 2.5) { float e = petalEdge(vec2(v.x * .44, v.y * .51 + .51)); if (e > 0.) discard; float rim = smoothstep(-.6, 0., e); gl_FragColor = vec4((mix(vec3(.05, .03, .08), vec3(.4, .24, .34), rim * .7 + .2 * smoothstep(0., 1., v.y)) + uC * smoothstep(-.3, 0., e) * .45) * a, a * .92); }
      else { float x = abs(v.x) / max(.05, 1. - pow(abs(v.y), 1.6)); if (x > 1. || v.y > .86 + .1 * abs(v.x)) discard; gl_FragColor = vec4(uC * (.65 + .4 * vS) * a, a * .9); } }`,
};

/* ---------- 光幕：第三階段她把極光織進了雙翼，重劍掃過的地方會有一片極光立起來，再往上淡掉 ---------- */
const CURTAIN = phone => ({
  life: 1.25,
  uniforms: () => ({ uT: u(0), uR: u(4), uH: u(1), uTall: u(3), uSeed: u(0), uC: u(new THREE.Color()), uA: u(1) }),
  vertex: `
    uniform float uT, uR, uH, uTall; varying vec2 vQ; varying float vNear;
    void main(){ vQ = position.xy; float a = mix(-uH, uH, position.x), r = uR * (1. + .1 * uT) + sin(position.x * 9. + uT * 3.) * .12 * position.y; vec3 p = vec3(sin(a) * r, position.y * uTall * (.35 + .65 * min(1., uT / .16)), cos(a) * r); vec4 e = modelViewMatrix * vec4(p, 1.); vNear = smoothstep(1.2, 4., -e.z); gl_Position = projectionMatrix * e; }`,
  fragment: `
    uniform float uT, uR, uH, uSeed, uA; uniform vec3 uC; varying vec2 vQ; varying float vNear; ${VEIL(phone)}
    void main(){ float go = smoothstep(vQ.x - .12, vQ.x + .02, uT / .14), fade = 1. - smoothstep(.2, 1.25, uT); vec4 v = veil(vec2(vQ.x * uH * uR * .9 + uSeed, uSeed * .7), vQ.y * .9, uT * 2.4); gl_FragColor = vec4(mix(v.rgb, uC, .25) * (v.a + .1 * smoothstep(.35, 0., vQ.y)) * go * fade * vNear * smoothstep(0., .1, vQ.x) * smoothstep(1., .9, vQ.x) * uA * 1.8, 0.); }`,
});

/* ---------- 池 ---------- */
// 一種特效的池：fire() 拿最舊的那一個來用。
// 一個池不管同時有幾道，都只畫一次（2026-12-25：原本一道一個物件，一招四方斬光這裡就多畫二十幾次，手機每多畫一次都有固定的開銷）。
// 每一道的參數排進同一個陣列，著色器照編號拿；上面那些著色器不必改寫：uniform 換成同名的 varying，由頂點那邊填
function batch(kind, size) {
  const keys = Object.entries(kind.uniforms()).map(([k, q]) => [k, q.value?.isColor ? 3 : 1]),
    floats = keys.filter(k => k[1] === 1).map(k => k[0]),
    colors = keys.filter(k => k[1] === 3).map(k => k[0]),
    rows = 1 + Math.ceil(floats.length / 4) + colors.length,
    slot = new Map([
      ...floats.map((k, i) => [k, (1 + (i >> 2)) * 4 + (i & 3)]),
      ...colors.map((k, i) => [k, (1 + Math.ceil(floats.length / 4) + i) * 4]),
    ]),
    pass = [floats.length && `varying float ${floats.join(', ')};`, colors.length && `varying vec3 ${colors.join(', ')};`]
      .filter(Boolean)
      .join(' '),
    at = k => `uItem[id * ${rows} + ${slot.get(k) >> 2}]`,
    bare = code => code.replace(/uniform [^;]+;/g, ''),
    vertex = `attribute float aItem; uniform vec4 uItem[${size * rows}]; ${pass} mat4 itemView;
      void item(){ int id = int(aItem + .5); vec4 q = uItem[id * ${rows}]; float s = sin(q.w), c = cos(q.w); itemView = viewMatrix * modelMatrix * mat4(c, 0., -s, 0., 0., 1., 0., 0., s, 0., c, 0., q.xyz, 1.);
        ${floats.map(k => `${k} = ${at(k)}.${'xyzw'[slot.get(k) & 3]};`).join(' ')} ${colors.map(k => `${k} = ${at(k)}.xyz;`).join(' ')} }
      #define modelViewMatrix itemView
      ${bare(kind.vertex).replace('void main(){', 'void main(){ item();')}`;
  return { rows, slot, keys, vertex, fragment: `${pass} ${bare(kind.fragment)}`, data: new Float32Array(size * rows * 4) };
}
function pool({ root, name, kind, size, geometry, order = 3 }) {
  const { rows, slot, keys, vertex, fragment, data } = batch(kind, size),
    each = geometry.isInstancedBufferGeometry ? geometry.instanceCount : 1,
    g = new THREE.InstancedBufferGeometry(),
    ids = new Float32Array(size * each);
  g.index = geometry.index;
  g.attributes.position = geometry.attributes.position;
  if (geometry.attributes.uv) g.attributes.uv = geometry.attributes.uv;
  // 一堆小片的特效：每一道用同一組亂數，排成一長串
  if (each > 1) {
    const a = geometry.attributes.aR.array,
      all = new Float32Array(a.length * size);
    for (let i = 0; i < size; i++) all.set(a, i * a.length);
    g.setAttribute('aR', new THREE.InstancedBufferAttribute(all, 4));
  }
  for (let i = 0; i < ids.length; i++) ids[i] = Math.floor(i / each);
  g.setAttribute('aItem', new THREE.InstancedBufferAttribute(ids, 1));
  g.instanceCount = 0;
  // three.js 照這個球心排半透明的前後順序。放在特效真正的位置，不然在並木道會照四百公尺外的原點排
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 5);
  const material = new THREE.ShaderMaterial({
      ...INK,
      uniforms: { uItem: { value: data } }, vertexShader: vertex, fragmentShader: fragment,
    }),
    mesh = new THREE.Mesh(g, material),
    list = Array.from({ length: size }, () => ({
      t: 9, at: [0, 0, 0, 0],
      v: Object.fromEntries(Object.entries(kind.uniforms()).map(([k, q]) => [k, q.value])),
    }));
  Object.assign(mesh, { name, visible: false, frustumCulled: false, renderOrder: order });
  root.add(mesh);
  return {
    fire({ x, y = 0, z, f = 0, delay = 0, ...values }) {
      const s = list.reduce((old, q) => (q.t > old.t ? q : old));
      s.t = -delay;
      s.at = [x, y, z, f];
      for (const [key, value] of Object.entries(values)) {
        if (s.v[key]?.isColor) s.v[key].set(value).convertLinearToSRGB();
        else s.v[key] = value;
      }
    },
    update(dt) {
      let n = 0;
      for (const s of list) {
        s.t += dt;
        if (s.t < 0 || s.t >= kind.life) continue;
        if (!n) g.boundingSphere.center.fromArray(s.at);
        const o = n++ * rows * 4;
        data.set(s.at, o);
        s.v.uT = s.t;
        for (const [k, wide] of keys) {
          const v = s.v[k];
          if (wide === 1) data[o + slot.get(k)] = v;
          else v.toArray(data, o + slot.get(k));
        }
      }
      mesh.visible = n > 0;
      g.instanceCount = n * each;
    },
    clear() {
      for (const s of list) s.t = 9;
      mesh.visible = false;
      g.instanceCount = 0;
    },
    dispose() {
      mesh.removeFromParent();
      material.dispose();
      g.dispose();
      geometry.dispose();
    },
  };
}

// 格子：x 是 0～1，y 是 from～1
function grid(columns, from = 0) {
  const g = new THREE.PlaneGeometry(1, 1, columns, 1),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXY(i, p.getX(i) + 0.5, p.getY(i) > 0 ? 1 : from);
  return g;
}

// 一堆小片：每一片有四個亂數
function swarm(count) {
  const g = new THREE.InstancedBufferGeometry(),
    quad = new THREE.PlaneGeometry(1, 1);
  g.index = quad.index;
  g.setAttribute('position', quad.attributes.position);
  g.setAttribute('uv', quad.attributes.uv);
  g.setAttribute(
    'aR',
    new THREE.InstancedBufferAttribute(
      new Float32Array(count * 4).map((_, i) => (i % 4 ? Math.random() : (i / 4 + Math.random()) / count)),
      4,
    ),
  );
  g.instanceCount = count;
  return g;
}

// 由劍尖當下的位置與方向推出弧光的參數：弧光一定貼著劍真正走過的路。who：{ x, z, f }，tip、way 是世界座標
export function arcOf(who, tip, way) {
  const left = way.x * cos(who.f) - way.z * sin(who.f),
    angle = atan2(way.y, left),
    back = Math.abs(angle) > PI / 2,
    flat = max(0.3, hypot(tip.x - who.x, tip.z - who.z));
  return {
    x: who.x, z: who.z,
    f: atan2(tip.x - who.x, tip.z - who.z),
    y: tip.y, reach: flat + 0.12,
    tilt: back ? angle - Math.sign(angle) * PI : angle,
    dir: back ? -1 : 1,
  };
}

export function createStrikeFx({ root, phone = false, name = 'strike' }) {
  const make = (id, kind, size, geometry, order) => pool({ root, name: `${name}-${id}`, kind, size, geometry, order });
  const slashes = make('slash', SLASH, phone ? 7 : 9, grid(phone ? 26 : 44)),
    lances = make('lance', LANCE, 3, grid(16, -1));
  const cracks = make('crack', CRACK, 8, new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2), 0);
  const dusts = make('dust', DUST, phone ? 4 : 6, swarm(DUST.count(phone)), 2),
    chips = make('chips', CHIPS, phone ? 5 : 7, swarm(CHIPS.count(phone)));
  const curtains = make('curtain', CURTAIN(phone), 3, grid(phone ? 16 : 28));
  const all = [slashes, lances, cracks, dusts, chips, curtains];
  let seed = 0,
    soft = 1;
  return {
    // 有更重要的東西要看清楚時（花瓣讀劍的縫），之後的刀光都畫淡一點
    soften(k) {
      soft = k;
    },
    // cut：揮到哪裡就斷掉（0～1，劍被彈開時用），不給就揮完
    // half：弧的一半角度（弧度，PI 是整圈）；tilt：往一側傾斜；dir：1 由右往左、-1 反過來
    slash: ({
      reach = 3,
      half = 1.2,
      tilt = 0,
      dir = 1,
      inner = 0.34,
      color = '#7df0e0',
      ink = 0.7,
      power = 1,
      cut = 2,
      ...at
    }) =>
      slashes.fire({
        ...at, uCut: cut, uR: reach, uH: half, uTilt: tilt, uDir: dir, uIn: inner, uC: color, uInk: ink * soft, uA: power * soft,
      }),
    lance: ({ reach = 4, width = 0.5, color = '#7df0e0', ink = 0.7, power = 1, cut = 2, ...at }) =>
      lances.fire({ ...at, uCut: cut, uR: reach, uW: width, uC: color, uInk: ink, uA: power }),
    // long：往正面拉長幾倍（1 是圓的）
    crack: ({ size = 1.8, long = 1, color = '#6fe3d2', power = 1, ...at }) =>
      cracks.fire({
        y: 0.024 + (seed % 5) * 0.002,
        ...at,
        uR: size, uLong: long, uC: color, uA: power,
        uSeed: (++seed * 7.3) % 50,
      }),
    dust: ({ size = 2.4, color = '#9fb6c9', power = 1, ...at }) => dusts.fire({ ...at, uR: size, uC: color, uA: power }),
    // spread：往正面兩側散開多少（弧度，PI 是四面八方）；some：畫幾成
    chips: ({ kind = 'stone', size = 2, spread = PI, up = 1, color = '#cfe9f2', power = 1, some = 1, ...at }) =>
      chips.fire({ ...at, uKind: CHIP[kind], uR: size, uH: spread, uUp: up, uC: color, uA: min(1.4, power), uSome: some }),
    curtain: ({ reach = 4, half = 1, tall = 3, color = '#7df0e0', power = 1, ...at }) =>
      curtains.fire({ ...at, uR: reach, uH: half, uTall: tall, uC: color, uA: power, uSeed: (++seed * 3.7) % 40 }),
    update(dt) {
      for (const p of all) p.update(dt);
    },
    clear() {
      for (const p of all) p.clear();
    },
    dispose() {
      for (const p of all) p.dispose();
    },
  };
}
