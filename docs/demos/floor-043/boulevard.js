import { T, tau, sin, cos, pi, random, group, Batch } from './kit.js';
import { step, gate } from './layout.js';
import { dusk, time, noise, underMoon } from './sky.js';
import { blocked } from './lots.js';
import { shops } from './town-plan.js';
import { shine, spill } from './glow.js';
import { verdure, Fronds } from './verdure.js';
import { masonry, Mason } from './masonry.js';
import * as kit from './promenade.js';
import * as bower from './bower.js';
import { bowers } from './bower-plan.js';

// 五條大街的行道樹、花壇、燈柱、彩旗與路口地標。
// 每件擺設依遠近換網格，只送出鏡頭看得到的，五條街加起來仍是幾十次繪製。
const NEAR = 34,
  MIDDLE = 120,
  FAR = 820;
const START = 160,
  END = 836,
  // 望塔街靠廣場一段另有自己的行道樹和店面。漫步時才補上街心的擺設，望塔街的構圖不變。
  QUARTER = 364;

export function placements() {
  const list = [],
    r = random(4311);
  const put = (kind, i, d, x, yaw, size = 1, extra = {}) => {
    const a = i * step;
    list.push({
      kind,
      i,
      x: d * sin(a) + x * cos(a),
      z: -d * cos(a) + x * sin(a),
      yaw: yaw - a,
      size,
      ...extra,
    });
  };
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 32; j++) {
      const d = 161.15 + j * 22.3;
      const inner = i === 1 && d < QUARTER;
      if (d < (inner ? 200 : START) || d > END || Math.abs(d - 340) < 21 || Math.abs(d - 640) < 21) continue;
      for (const s of [-1, 1]) {
        // 樹、長椅和燈柱集中在兩戶之間，不擋店面。
        const face = (-s * pi) / 2,
          slot = (j + (s > 0 ? 1 : 0)) % 4;
        if (!inner) {
          put('tree' + ((j + (s > 0 ? 1 : 0)) % 2), i, d, s * 17.3, r() * tau, 0.92 + 0.17 * r());
          put('bed', i, d, s * 17.3, i === 4 ? 0 : -pi / 2);
        }
        put('bench', i, d + (slot % 2 ? 2.5 : -2.5), s * 17.6, face);
        // 內側再一排：燈柱與矮一號的行道樹相間，把寬闊的路面收成林蔭道。
        if (slot === 0 || slot === 2) put('lamp', i, d, s * 9.9, face);
        else {
          put('tree' + ((j + (s > 0 ? 0 : 1)) % 2), i, d, s * 9.9, r() * tau, 0.8 + 0.1 * r());
          put('bed', i, d, s * 9.9, i === 4 ? 0 : -pi / 2, 0.92);
          put('trade' + (slot === 1 ? 0 : 1), i, d + 0.4, s * 13.5, face);
        }
        if (slot === 3) put('cafe', i, d - 2.9, s * 13.7, r() * tau);
        if (slot === 0) put('cafe', i, d + 0.5, s * 13.6, r() * tau);
        if (d + 11.15 < END && !blocked(d + 11.15)) put('tub', i, d + 11.15, s * 9.6, 0);
        if (slot === 2) put('trade0', i, d + 3.1, s * 17.4, face, 0.92);
      }
      if (Math.abs(d - 340) > 24 && Math.abs(d - 640) > 24) put('median' + (j % 2), i, d, 0, 0);
      if (j % 2 === 0) put('festoon', i, d + 1.7, 0, 0);
    }
    for (const d of [340, 640]) put('landmark', i, d, 0, 0);
    // 路口轉角兩側的山牆。
    for (const q of shops) {
      if (q.i !== i) continue;
      for (const e of [-1, 1]) {
        const next = q.r + e * 22.3;
        if (!blocked(next) && next < 875 && next > (i === 1 ? 320 : 140)) continue;
        const wall = q.r + e * (q.width / 2 + 0.03),
          x = q.x;
        put('ivy' + ((q.j + (q.side > 0 ? 1 : 0)) % 2), i, wall, x, e > 0 ? pi : 0, [q.depth * 0.97, q.h * 0.98, 1]);
      }
    }
  }
  parkways(put);
  list.push(...bowers());
  for (const p of list) p.inner = p.i === 1 && Math.hypot(p.x, p.z) < QUARTER;
  return list;
}

// 兩圈環路。第一圈兩側房屋相距六十米，種成林蔭道；第二圈窄一些，只在路心和外側布置。
// 橫巷每 26 米穿過一條，擺設都放在兩巷之間，不擋路，也碰不到屋簷。
const RINGS = [
  { d: 340, near: 59.5, trees: [-11.6, 11.6], lamps: [-9.4, 9.4], grove: [-21, 17.5] },
  { d: 640, near: 59.5, trees: [9.4], lamps: [-7.2], grove: [] },
];
// 環路夾在房屋之間。人走到環路上才看得到遠處，其他地方只看得到路口附近。
const RING_REACH = 300,
  RING_CORNER = 110,
  RING_BAND = 45;
function parkways(put) {
  const r = random(4313);
  for (const { d, near, trees, lamps, grove } of RINGS)
    for (let i = 0; i < 5; i++)
      for (const s of [-1, 1])
        for (let k = 0; ; k++) {
          const x = near + k * 26;
          // 街區交界是斜的，最靠內的一排先碰到，留一棵樹的寬度。
          if (x + 11 > (d - 22) * Math.tan(step / 2)) break;
          const add = (kind, o, along, yaw, size) => put(kind, i, d + o, s * (x + along), yaw, size, { ring: d }),
            // 朝向路心。
            face = (o) => (o > 0 ? 0 : pi);
          add('median' + (k % 2), 0, 0, pi / 2);
          for (const o of trees)
            for (const e of [-1, 1]) {
              add('tree' + ((k + (e > 0 ? 1 : 0)) % 2), o, e * 6.3, r() * tau, 0.84 + 0.16 * r());
              add('bed', o, e * 6.3, i === 4 ? pi / 2 : 0, 0.95);
            }
          for (const o of lamps) {
            const u = (k + (o > 0 ? 1 : 0)) % 2;
            if (u) add('lamp', o, 0, face(o));
            else add('tub', o, 0, 0);
          }
          const back = trees[k % trees.length];
          add('bench', back + Math.sign(back) * 0.4, 0, face(back));
          for (const [n, o] of grove.entries()) {
            add('tree' + ((k + n) % 2), o, 0, r() * tau, 0.96 + 0.2 * r());
            add('bed', o, 0, i === 4 ? pi / 2 : 0);
            if ((k + n) % 3 === 1) add('cafe', o, 6.2, r() * tau);
            if ((k + n) % 3 === 2) add('trade' + (k % 2), o, -6, face(o), 0.95);
          }
        }
}

// 俯瞰全城時，街具不到半個像素，只送出看得出顏色的。
const broad = /^(tree|bed|median|landmark|arbor|basin)/;
const recipes = {
  tree0: [(s, f, l, i) => kit.tree(s, f, l, i, 0), 7.5],
  tree1: [(s, f, l, i) => kit.tree(s, f, l, i, 1), 7.5],
  bed: [kit.treeBed, 1.6],
  bench: [kit.bench, 1.3],
  lamp: [kit.lampPost, 5.5],
  cafe: [kit.cafe, 3.1],
  trade0: [(s, f, l, i) => kit.trade[i][0](s, f, l), 4.4],
  trade1: [(s, f, l, i) => kit.trade[i][1](s, f, l), 3.2],
  tub: [kit.tub, 1.9],
  median0: [(s, f, l, i) => kit.median(s, f, l, i, 0), 5.5],
  median1: [(s, f, l, i) => kit.median(s, f, l, i, 1), 5.5],
  festoon: [kit.festoon, 18],
  landmark: [kit.landmark, 13],
  ivy0: [(s, f, l, i) => kit.ivyWall(s, f, l, i, 0), 17],
  ivy1: [(s, f, l, i) => kit.ivyWall(s, f, l, i, 1), 17],
  ...Object.fromEntries([0, 1, 2, 3].map((n) => ['vine' + n, [(s, f, l, i) => bower.vine(s, f, l, i, n), 8]])),
  ...Object.fromEntries([0, 1].map((n) => ['swag' + n, [(s, f, l, i) => bower.swag(s, f, l, i, n), 6.5]])),
  arbor: [bower.arbor, 5.5],
  basin: [bower.basin, 3],
};
// 小件走遠後只剩一兩個像素，提早收起。
const reach = { bench: 210, cafe: 420, trade0: 380, trade1: 380, bed: 420, tub: 420 };

// 淺渠與噴泉的水。倒映天光，流動的細紋只在播放環境動畫時前進。
function waterMaterial() {
  const m = new T.MeshStandardMaterial({ name: 'rill', color: 0x1d5a66, roughness: 0.09, metalness: 0.05 });
  m.onBeforeCompile = (s) => {
    s.uniforms.time = time;
    s.vertexShader = s.vertexShader
      .replace('void main() {', 'varying vec3 pool;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\npool=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', `uniform float time;varying vec3 pool;\n${noise}\nvoid main() {`)
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
        vec2 w=pool.xz*2.3;
        float ra=noise(w+vec2(time*.7,time*.31)),rb=noise(w*2.7-vec2(time*.9,time*.53));
        vec2 tilt=(vec2(ra,rb)-.5)*.32+(vec2(noise(w*6.+time),noise(w*6.3-time*1.1))-.5)*.12;
        normal=normalize(normal+(viewMatrix*vec4(tilt.x,0.,tilt.y,0.)).xyz);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float glint=smoothstep(.66,.9,ra*.55+rb*.5);
        totalEmissiveRadiance+=vec3(.55,.75,.8)*glint*.42+vec3(.02,.09,.1)*ra;`,
      );
  };
  m.customProgramCacheKey = () => 'floor43-rill';
  return m;
}
// 噴泉落下的水簾和水柱。
function sprayMaterial() {
  return underMoon({
    name: 'spout',
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { time, dusk },
    vertexShader: `varying vec2 q;varying float far;
    void main(){q=uv;vec4 e=viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);far=-e.z;gl_Position=projectionMatrix*e;}`,
    fragmentShader: `varying vec2 q;varying float far;uniform float time,dusk;
    ${noise}
    void main(){
      float lane=noise(vec2(q.x*46.,q.y*2.2+time*2.6)),drop=noise(vec2(q.x*110.,q.y*9.+time*6.5));
      float body=smoothstep(.36,.8,lane*.7+drop*.42);
      float a=(.2+.62*body)*smoothstep(0.,.06,q.y)*(1.-.35*q.y);
      gl_FragColor=vec4(mix(vec3(.74,.9,1.),vec3(1.05,.76,.6),dusk*.6)*(.72+.5*drop),a*smoothstep(520.,60.,far));
    }`,
  });
}
function waters(parent, list) {
  const pools = [],
    spouts = [];
  const at = (p, y, w, h, d) =>
    new T.Matrix4().compose(
      new T.Vector3(p.x, y, p.z),
      new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), p.yaw),
      new T.Vector3(w, h, d),
    );
  const discs = [];
  for (const p of list) {
    if (p.kind === 'basin') discs.push(at(p, bower.POOL.y, bower.POOL.r, 1, bower.POOL.r));
    if (p.i !== 1) continue;
    if (p.kind.startsWith('median')) pools.push(at(p, 0.25, 2.85, 1, kit.MEDIAN - 0.25));
    if (p.kind === 'landmark') {
      discs.push(at(p, 0.58, 4.4, 1, 4.4), at(p, 2.06, 2.16, 1, 2.16), at(p, 3.55, 1.2, 1, 1.2));
      spouts.push(at(p, 0.55, 2.4, 1.5, 2.4), at(p, 2.05, 1.32, 1.5, 1.32), at(p, 3.5, 0.5, 1.5, 0.5));
    }
  }
  const make = (geo, mat, rows) => {
    const m = new T.InstancedMesh(geo, mat, rows.length);
    rows.forEach((v, i) => m.setMatrixAt(i, v));
    m.receiveShadow = mat.isMeshStandardMaterial;
    m.userData.live = true;
    m.frustumCulled = true;
    parent.add(m);
    return m;
  };
  const water = waterMaterial();
  make(new T.PlaneGeometry(1, 1).rotateX(-pi / 2), water, pools);
  make(new T.CircleGeometry(1, 40).rotateX(-pi / 2), water, discs);
  const veil = new T.CylinderGeometry(0.98, 1.12, 1, 40, 4, true).translate(0, 0.5, 0);
  make(veil, sprayMaterial(), spouts).renderOrder = 4;
}
// 隨鏡頭繞行的落花。位置全在著色器裡算，沒有逐幀上傳。
function petals(parent) {
  const n = 420,
    geo = new T.InstancedBufferGeometry(),
    base = new T.PlaneGeometry(0.11, 0.08),
    seeds = new Float32Array(n * 4),
    r = random(7);
  geo.index = base.index;
  geo.attributes.position = base.attributes.position;
  geo.attributes.uv = base.attributes.uv;
  for (let i = 0; i < n * 4; i++) seeds[i] = r();
  geo.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4));
  geo.instanceCount = n;
  const uniforms = { time, dusk, tones: { value: [new T.Color(), new T.Color()] } };
  const mesh = new T.Mesh(
    geo,
    underMoon({
      name: 'petals',
      side: T.DoubleSide,
      uniforms,
      vertexShader: `attribute vec4 seed;uniform float time;uniform vec3 tones[2];varying vec3 tint;varying vec2 q;
      void main(){
        q=uv*2.-1.;
        vec3 span=vec3(34.,9.,34.);
        vec3 p=seed.xyz*span;
        p.y-=time*(.42+.35*seed.w);
        p.x+=time*.38+sin(time*.8+seed.w*40.)*.7;
        p.z+=time*.21+cos(time*.66+seed.w*31.)*.7;
        vec3 corner=vec3(cameraPosition.x-17.,0.,cameraPosition.z-17.);
        p=corner+mod(p-corner,span);
        p.y+=.1;
        float a=time*(1.4+seed.w*2.)+seed.x*6.283,b=time*(1.+seed.y)+seed.z*6.283;
        vec3 v=position;
        v=vec3(v.x*cos(a),v.y*sin(b)+v.x*sin(a)*.6,v.y*cos(b)+v.x*sin(a)*.5);
        tint=mix(tones[0],tones[1],seed.w)*(.8+.35*abs(sin(a+b)));
        float d=distance(p,cameraPosition);
        v*=smoothstep(.7,1.6,d)*(1.-smoothstep(12.,16.5,d));
        gl_Position=projectionMatrix*viewMatrix*vec4(p+v,1.);
      }`,
      fragmentShader: `varying vec3 tint;varying vec2 q;uniform float dusk;
      void main(){if(dot(q,q)>1.||q.y>.78-abs(q.x)*.1)discard;gl_FragColor=vec4(tint*mix(1.,.72,dusk),1.);}`,
    }),
  );
  mesh.frustumCulled = false;
  parent.add(mesh);
  const tones = [
    [0xffd34d, 0xf2a62a],
    [0xb7aaff, 0xe4deff],
    [0xffb6d0, 0xfff0f4],
    [0xf0602a, 0xffa04a],
    [0xffe8cc, 0xffc79a],
  ];
  return (i) => {
    mesh.visible = i >= 0;
    if (i >= 0) tones[i].forEach((c, k) => uniforms.tones.value[k].set(c));
  };
}

export function boulevards(scene) {
  const root = group(scene);
  root.name = 'floor43_boulevards';
  const list = placements(),
    kinds = new Map(),
    m = new T.Matrix4(),
    q = new T.Quaternion(),
    at = new T.Vector3(),
    size = new T.Vector3(),
    Y = new T.Vector3(0, 1, 0);
  for (const p of list) {
    const key = p.kind + '/' + p.i;
    if (!kinds.has(key)) kinds.set(key, { kind: p.kind, i: p.i, items: [], sheets: [null, null, null] });
    size.fromArray(Array.isArray(p.size) ? p.size : [p.size, p.size, p.size]);
    m.compose(at.set(p.x, 0, p.z), q.setFromAxisAngle(Y, p.yaw), size);
    kinds.get(key).items.push({ x: p.x, z: p.z, inner: p.inner, ring: p.ring ?? 0, cap: p.cap ?? Infinity, matrix: m.toArray() });
  }
  const quarter = group(root);
  waters(root, list.filter((p) => !p.inner));
  waters(quarter, list.filter((p) => p.inner));
  const blow = petals(root);
  // 夜間光暈。沿用全城的燈火材質，白天整批不送出。
  const glows = [new Batch(), new Batch()];
  for (const p of list) {
    const glow = glows[+p.inner];
    if (p.kind === 'lamp') {
      for (const k of kit.lampHeads) shine(glow, p.x + k * cos(p.yaw), 4.33, p.z - k * sin(p.yaw), 2.1);
      spill(glow, p.x, 0.1, p.z, 5.6);
    }
    if (p.kind === 'landmark') spill(glow, p.x, 0.12, p.z, 11);
  }
  glows[0].finish(root, false);
  glows[1].finish(quarter, false);
  root.traverse((o) => {
    if (o.isInstancedMesh) o.userData.live = true;
  });

  // 每條街只在走近時才製作網格。各街互不相干，不必一次備齊。
  function sheet(entry, lod) {
    if (entry.sheets[lod]) return entry.sheets[lod];
    const s = new Mason([1, 0.6, 0.4][lod]),
      f = new Fronds();
    recipes[entry.kind][0](s, f, lod, entry.i);
    const made = [];
    for (const [part, mat] of [
      [s, masonry],
      [f, verdure],
    ]) {
      if (part.empty) continue;
      const mesh = new T.InstancedMesh(part.build(), mat, entry.items.length);
      mesh.name = `${entry.kind}-${entry.i}-${lod}`;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.userData.live = true;
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.count = 0;
      mesh.layers.mask = 0;
      root.add(mesh);
      made.push(mesh);
    }
    return (entry.sheets[lod] = made);
  }
  const view = new T.Frustum(),
    vp = new T.Matrix4(),
    ball = new T.Sphere(),
    look = new T.Vector3(),
    way = new T.Vector3(),
    last = new T.Vector3(1e9, 0, 0),
    // 附近的擺設先挑出來，走出四十公尺才重挑。全城一萬多件，不必每次轉頭都看一遍。
    hub = new T.Vector3(1e9, 0, 0),
    STRIDE = 40,
    wide = new T.PerspectiveCamera();
  let lens = '',
    latest = null,
    street = -2;
  // 回傳是否換過網格，供陰影判斷要不要重畫。
  function update(camera, { show, above = false, only = -1, inner = true }) {
    root.visible = show;
    quarter.visible = inner;
    latest = show ? [camera, { show, above, only, inner }] : null;
    if (!show) return false;
    const p = camera.position;
    camera.getWorldDirection(look);
    const optic = [camera.fov, camera.aspect, camera.zoom, above, only, inner].join();
    const here = above ? -1 : wardAt(p);
    if (here !== street) blow((street = here));
    if (lens === optic && last.distanceTo(p) < 1.5 && way.dot(look) > 0.9976) return false;
    lens = optic;
    last.copy(p);
    way.copy(look);
    wide.copy(camera, false);
    wide.clearViewOffset();
    // 主鏡頭的遠裁面要稍後才換，這裡不看它，遠近另由 reach 決定。
    wide.far = 18000;
    wide.zoom = 1;
    wide.fov = Math.min(150, (2 * Math.atan(Math.tan((camera.fov * pi) / 360) / camera.zoom) * 180) / pi + 12);
    wide.updateProjectionMatrix();
    wide.updateMatrixWorld();
    view.setFromProjectionMatrix(vp.multiplyMatrices(wide.projectionMatrix, wide.matrixWorldInverse));
    const sharp = Math.min(2.2, camera.zoom);
    if (hub.y !== sharp || Math.hypot(p.x - hub.x, p.z - hub.z) > STRIDE) {
      hub.set(p.x, sharp, p.z);
      for (const entry of kinds.values()) {
        const far = (reach[entry.kind] ?? FAR) * sharp,
          r = recipes[entry.kind][1] + STRIDE;
        entry.around = entry.items.filter((o) => Math.hypot(o.x - p.x, o.z - p.z) < Math.min(far, o.cap * sharp) + r);
      }
    }
    // 鏡頭在各街區裡離廣場多遠。
    const out = [0, 1, 2, 3, 4].map((i) => p.x * sin(i * step) - p.z * cos(i * step));
    for (const entry of kinds.values()) {
      const rows = [[], [], []],
        // 側街的花牆和彩布收得早，用不到最遠一級，少分一批繪製。
        pair = /^(vine|swag|basin|arbor)/.test(entry.kind),
        r = recipes[entry.kind][1],
        limit = above ? (p.y < 420 || broad.test(entry.kind) ? Infinity : 0) : (reach[entry.kind] ?? FAR) * sharp;
      if (only < 0 || entry.i === only)
        for (const item of above ? entry.items : entry.around) {
          if (item.inner && !inner) continue;
          const d = Math.hypot(item.x - p.x, item.z - p.z, above ? p.y : 0);
          if (d - r > limit || (!above && d - r > item.cap * sharp)) continue;
          if (item.ring && !above && d - r > (Math.abs(out[entry.i] - item.ring) < RING_BAND ? RING_REACH * sharp : RING_CORNER)) continue;
          ball.center.set(item.x, r * 0.5, item.z);
          ball.radius = r + 1.5;
          if (!view.intersectsSphere(ball)) continue;
          rows[above ? 2 : d - r * 0.4 < NEAR * sharp ? 0 : d < MIDDLE * sharp || pair ? 1 : 2].push(item);
        }
      fill(entry, rows);
    }
    return true;
  }
  function fill(entry, rows) {
    rows.forEach((set, lod) => {
      if (!set.length && !entry.sheets[lod]) return;
      for (const mesh of sheet(entry, lod)) {
        mesh.count = set.length;
        mesh.layers.mask = set.length ? 1 : 0;
        if (!set.length) continue;
        set.forEach((item, n) => mesh.instanceMatrix.array.set(item.matrix, n * 16));
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, set.length * 16);
        mesh.instanceMatrix.needsUpdate = true;
      }
    });
  }
  // 畫某一圈陰影時換上照得到的擺設。最近一圈用精細網格，外圈依次換簡單的。
  function shade(frustum, ring) {
    if (!root.visible) return;
    for (const entry of kinds.values()) {
      const rows = [[], [], []],
        r = recipes[entry.kind][1];
      // 藤牆貼著牆面，外圈看不出它的影子。跨巷的布也只在近處投影。
      if (!(ring && /^(ivy|vine|swag)/.test(entry.kind)))
        for (const item of latest?.[1].above ? entry.items : (entry.around ?? entry.items)) {
          if (item.inner && !quarter.visible) continue;
          // 側街的矮花壇在遠處投不出看得見的影子，只留樹。
          if (ring > 1 && item.cap < Infinity && !entry.kind.startsWith('tree')) continue;
          ball.center.set(item.x, r * 0.5, item.z);
          ball.radius = r + 1.5;
          if (frustum.intersectsSphere(ball)) rows[Math.min(2, ring)].push(item);
        }
      fill(entry, rows);
    }
  }
  // 影子畫完，立刻換回鏡頭看得到的那一批。等到下一幀才換，走動時花牆和行道樹會閃一下。
  const lit = () => {
    lens = '';
    if (latest) update(...latest);
  };
  return { root, update, shade, lit };
}
// 落花飄哪一區的顏色。大街和兩圈環路都有行道樹。
function wardAt(p) {
  const on = streetAt(p);
  if (on >= 0 || p.y > 60) return on;
  const i = ((Math.round(Math.atan2(p.x, -p.z) / step) % 5) + 5) % 5,
    a = i * step,
    d = p.x * sin(a) - p.z * cos(a);
  return RINGS.some((ring) => Math.abs(d - ring.d) < 26) ? i : -1;
}
// 鏡頭在哪條大街上。不在街上時為 -1。
export function streetAt(p) {
  const d = Math.hypot(p.x, p.z);
  if (d < 130 || d > gate || p.y > 60) return -1;
  const i = ((Math.round(Math.atan2(p.x, -p.z) / step) % 5) + 5) % 5,
    a = i * step;
  return Math.abs(p.x * cos(a) + p.z * sin(a)) < 46 ? i : -1;
}
