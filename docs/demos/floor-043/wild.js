import { verdure, crownClump } from './verdure.js';
import { fork, occupy, wedge } from './footprint.js';
import { clearway as railway } from './rail-plan.js';
import { clearing, floorOf, hollow, survey } from './quarry-plan.js';
import { quarryGround } from './quarry-scene.js';
import { terrainVisibility } from './terrain-visibility.js';
import { apart } from './apart.js';
import { fern } from './understory.js';
import { sandFront, basaltFall } from './landscape.js';
import { height, rockX, rockY, terrainBlocks } from './relief.js';
export { height };
import { colossi } from './bark.js';
import { shrubs } from './thicket.js';
import { cobble } from './crag.js';
import { pourLava } from './magma.js';
import { pools, rivers, shore } from './lava-plan.js';
import { tower } from './layout.js';
import { ancient, copperRim, strata } from './frontier.js';
import {
  T,
  pi,
  tau,
  sin,
  cos,
  random,
  canvas,
  mesh,
  group,
  Batch,
  post,
  round,
  ball,
  cone,
  matte,
  metal,
  wood,
  iron,
  lit,
} from './kit.js';
import { R, gate, corner, half, span, step, streets, point } from './layout.js';
import { noise, vertexShader, time, underMoon } from './sky.js';
export const tones = [0x81acf9, 0xb89adf, 0xfff9de, 0xffa25b, 0xeb95aa];
// 反解放射網格座標，按地表三角形插值，讓莖根貼地。
const surfaces = [],
  peaks = [];
export function soil(i, x, r) {
  const u = r - corner,
    c = R * R - corner * corner;
  const t = (Math.sqrt(R * R * u * u + c * x * x) + u * corner) / c;
  const k = (0.5 + Math.atan2(x, u + t * corner) / (2 * half)) * 228,
    j = t * 228;
  if (!surfaces[i] || k < 0 || k >= 228 || j < 0 || j >= 228) return height(i, true, x, r);
  const n = Math.floor(k) + 229 * Math.floor(j),
    y = surfaces[i].attributes.position;
  const a = k % 1,
    b = j % 1;
  if (a + b <= 1) return y.getY(n) * (1 - a - b) + a * y.getY(n + 1) + b * y.getY(n + 229);
  return y.getY(n + 230) * (a + b - 1) + (1 - b) * y.getY(n + 1) + (1 - a) * y.getY(n + 229);
}
import { flow, breeze, currentGLSL, swellGLSL, bands, gusts, vec } from './field-wind.js';
import { fields, tracks, species } from './field-plan.js';
export { trail } from './field-plan.js';
// 踩踏蒙版只覆蓋鏡頭附近，地表與植株共享同一組地圖座標。
const pixels = new Uint8Array(512 * 512);
const damageMap = new T.DataTexture(pixels, 512, 512, T.RedFormat);
damageMap.minFilter = damageMap.magFilter = T.LinearFilter;
damageMap.needsUpdate = true;
const patchOrigin = new T.Vector2(),
  fieldID = { value: -1 };
export { damageMap as soilMark, patchOrigin as scuffOrigin };
export function scuff(i, x, r, fallen, now = 0) {
  pixels.fill(0);
  patchOrigin.set(x, r);
  damageMap.needsUpdate = true;
  if (!fallen.size) {
    fieldID.value = -1;
    return;
  }
  fieldID.value = i;
  for (const cell of fallen.values()) {
    const weight =
      T.MathUtils.smoothstep(now - cell.start, 0, 0.24) *
      (1 - T.MathUtils.smoothstep((now - cell.start) / cell.life, cell.delay, 0.97));
    if (weight <= 0) continue;
    const u = 256 + Math.round((cell.x - x) * 8),
      v = 256 + Math.round((cell.r - r) * 8);
    if (u < 3 || u > 508 || v < 3 || v > 508) continue;
    for (let y = -2; y <= 2; y++)
      for (let k = -2; k <= 2; k++) {
        const id = (v + y) * 512 + u + k;
        pixels[id] = Math.max(pixels[id], weight * (255 - 46 * (y * y + k * k)));
      }
  }
  damageMap.needsUpdate = true;
}
function meadow(i) {
  const rand = random(i + 134),
    tone = '#' + tones[i].toString(16);
  const map = canvas(512, (c, n) => {
    c.fillStyle = '#647239';
    c.fillRect(0, 0, n, n);
    for (let k = 0; k < 8500; k++) {
      const x = rand() * n,
        y = rand() * n,
        w = 2 + rand() * 5;
      c.fillStyle = rand() < 0.22 ? '#aab660' : tone;
      c.globalAlpha = 0.42 + rand() * 0.58;
      c.beginPath();
      c.arc(x, y, w, 0, tau);
      c.fill();
      c.fillStyle = '#fff3bd';
      c.fillRect(x - 1, y - 1, 2, 2);
    }
  });
  const mat = new T.MeshStandardMaterial({ map, vertexColors: true, side: T.DoubleSide });
  mat.customProgramCacheKey = () => 'wild' + i;
  mat.onBeforeCompile = (s) => {
    s.uniforms.cloudWind = time;
    Object.assign(s.uniforms, { flow, breeze });
    s.uniforms.soilMark = { value: damageMap };
    s.uniforms.scuffOrigin = { value: patchOrigin };
    s.uniforms.scuffZone = fieldID;
    s.vertexShader =
      'varying vec3 vEarth;\n' +
      s.vertexShader.replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvEarth=(modelMatrix*vec4(position,1.)).xyz;',
      );
    s.fragmentShader =
      currentGLSL +
      swellGLSL +
      'uniform float cloudWind;uniform sampler2D soilMark;uniform vec2 scuffOrigin;uniform float scuffZone;varying vec3 vEarth;\n' +
      s.fragmentShader.replace('#include <common>', '#include <common>\\n' + noise).replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec2 soil=vMapUv*32.;
      vec2 warp=vec2(noise(soil*.12),noise(soil*.17+44.));
      float b=noise(vMapUv*8.);
      float track=abs(soil.x-${tracks[i].toFixed(1).replace('-', '(-') + (tracks[i] < 0 ? ')' : '')}-2.2-2.45*sin((soil.y-1146.)*.138)-4.35*sin((soil.y-1146.)*.041));
      float d=${i === 0 ? 'abs(track-.77)' : i === 2 || i === 4 ? '30.' : 'track'};
      float sand=1.-smoothstep(${i === 0 ? '.12,.33' : '.42,.86'},d+warp.y*.2-.1);
      float distanceToGround=length(cameraPosition-vEarth);
      // 三十多米外全由花色蓋住，底下的泥土和貼圖不必算。
      float cover=smoothstep(10.,38.,distanceToGround)*(1.-sand*.92);
      if(cover<1.){
      diffuseColor*=texture2D(map,vMapUv*1.52+warp*.035).rgba*1.46;
      float a=fbm(vMapUv*.77+warp*.13);
      diffuseColor.rgb*=.55+.68*a+.25*b;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.15,.20,.046),.42*smoothstep(.52,.76,a));
      if(sand>0.)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.44,.29,.14)*(.42+noise(soil*17.)*.69+.4*b),sand);
      // 葉叢下方是泥土、草屑和細礫。花色底圖只在中遠景顯現。
      float soilNear=1.-smoothstep(5.,22.,distanceToGround);
      if(soilNear>0.){
       float humus=noise(soil*4.73+warp*.46);
       float strawGrass=noise(soil*vec2(39.,15.)+humus*1.25);
       float stones=noise(soil*26.+strawGrass*.16);
       vec3 dirt=mix(vec3(.057,.035,.012),vec3(.102,.143,.023),humus*.8+strawGrass*.29);
       dirt=mix(dirt,vec3(.38,.218,.097)*(.44+stones*.95+.21*humus),sand);
       dirt+=vec3(.096,.079,.055)*smoothstep(.73,.89,stones);
       diffuseColor.rgb=mix(diffuseColor.rgb,dirt*(.58+.67*strawGrass),soilNear);
      }
      }
      float distant=smoothstep(520.,1490.,cameraPosition.y);
      float band=fbm(soil*vec2(.029,.057)+warp*.24);
      vec3 bloom=vec3(${new T.Color(tones[i]).toArray().join(',')});
      // 花點隨距離成倍放大，維持一兩個像素大小。遠山仍看得出花粒，走動時也不閃。
      vec2 across=dFdx(soil),along=dFdy(soil);
      float level=max(0.,log2(max(1e-4,sqrt(abs(across.x*along.y-across.y*along.x))*2.6)));
      float petals=.5;
      // 腳邊看到的是泥土，花點只算遠處那一段。
      if(distanceToGround>10.){
      float grain=3.4*exp2(-floor(level));
      petals=mix(noise(soil*grain+warp*2.3),noise(soil*grain*.5+warp*2.3),fract(level));
      petals=mix(petals,.5,.24*smoothstep(0.,2.5,level));
      float filaments=noise(soil*vec2(.29,.73)+warp*1.41);
 float tuft=clamp(band*1.35-.24+(petals-.5)*.74+.34*(filaments-.5),.04,.86);
      // 斜著看花海時，前排的花會遮住後面的草葉。視線越平，看到的花越多。
      float slant=clamp(abs(dot(normalize(vNormal),normalize(vViewPosition))),0.,1.);
      float seen=1.-pow(1.-tuft,1.+.62/(slant+.2));
      // 遠坡的色帶與近處的花同一套，走過去顏色不會變。
      float zone=tide(vec2(soil.x,-soil.y),${vec(bands[i])});
      vec3 blossom=mix(vec3(${new T.Color(species[i][3]).lerp(new T.Color(species[i][1]), i === 3 ? 0.75 : 0.5).toArray().join(',')}),vec3(${new T.Color(species[i][2]).lerp(new T.Color(species[i][1]), i === 3 ? 0.6 : 0).toArray().join(',')}),smoothstep(.36,.92,petals*.8+band*.55+.3*zone));
      blossom=mix(blossom,vec3(${new T.Color(species[i][3]).toArray().join(',')}),${i === 3 ? '.42' : '.6'}*max(0.,-zone));
      blossom=mix(bloom,blossom,.48+(zone<0.?-.3:.18)*zone)*(.82+.4*petals);
      vec3 mass=mix(vec3(.115,.185,.045),blossom,seen)*(.49+.41*noise(soil*.69+warp)+.33*b);
      diffuseColor.rgb=mix(diffuseColor.rgb,mass,cover);
      }
      if(distant>0.)diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.156,.169,.049),vec3(${new T.Color(tones[i]).toArray().join(',')}),smoothstep(.14,.67,band))*(.49+.57*b),distant);
      float shade=noise(soil*vec2(.011,.036)+warp*.28+vec2(-.063,.012)*cloudWind);
      if(distanceToGround>11.){
      float sweep=current(vec2(soil.x,-soil.y));
      diffuseColor.rgb*=1.+(.083*sweep+.34*(swell(vec2(soil.x,-soil.y),${vec(gusts[i])})-${(0.31 * gusts[i][2]).toFixed(3)}*min(1.5,breeze)))*smoothstep(11.,53.,distanceToGround);
      }
 diffuseColor.rgb*=mix(.43,1.06,smoothstep(1.,26.,distanceToGround))*(.71+.49*shade);
 diffuseColor.rgb+=vec3(.106,.097,.04)*smoothstep(.69,.89,petals)*smoothstep(25.,64.,distanceToGround);
      vec2 markUV=(soil-scuffOrigin)/64.+.5;
      if(scuffZone==${i}.0 && max(abs(markUV.x-.5),abs(markUV.y-.5))<.5){
        float weight=smoothstep(.11,.81,texture2D(soilMark,markUV).r);
        float fleck=noise(soil*90.)*.49+noise(soil*26.)*.29;
        float straw=noise(soil*vec2(114.,12.)+warp*8.);
        vec3 crushed=mix(vec3(.064,.042,.011),vec3(.169,.157,.033),straw)*(.48+fleck);
        float scatter=noise(soil*13.+warp*2.6);
        crushed=mix(crushed,bloom*(.58+.37*fleck),smoothstep(.82,.94,scatter)*smoothstep(.39,.64,fleck));
        diffuseColor.rgb=mix(diffuseColor.rgb,crushed,weight);
      }

    `,
      );
  };
  return mat;
}
// 花田從城角展向圓弧，星角從城邊收至星尖。共享邊高歸零。
// 遠景仍共用原有位置、法線、材質與所有邊界頂點，只精簡內部三角形。
function distantIndex(nx, ny) {
  const idx = [],
    stride = nx + 1;
  const ends = terrainBlocks(nx, ny, 2, (x, y) => {
    const before = idx.length;
    const a = y * stride + x,
      b = a + 2 * stride;
    if (x > 0 && y > 0 && x < nx - 2 && y < ny - 2) idx.push(a, a + 2, b, b, a + 2, b + 2);
    else {
      const loop = [a];
      if (!y) loop.push(a + 1);
      loop.push(a + 2);
      if (x === nx - 2) loop.push(a + 2 + stride);
      loop.push(b + 2);
      if (y === ny - 2) loop.push(b + 1);
      loop.push(b);
      if (!x) loop.push(a + stride);
      for (let k = 0; k < loop.length; k++)
        idx.push(a + stride + 1, loop[k], loop[(k + 1) % loop.length]);
    }
    return idx.length - before;
  });
  const proxy = new T.Uint32BufferAttribute(idx, 1);
  proxy.ends = ends;
  return proxy;
}
// 地面的材質不必等地形算好。先做出來，著色器才能提早送去編譯。
const covers = new Map();
function cover(i, field) {
  const key = (field ? 'F' : 'W') + i;
  if (!covers.has(key)) covers.set(key, field ? meadow(i) : strata(i));
  return covers.get(key);
}
// 各入口第一眼看得到的地面。F 是花海，W 是五行星角，S 是星角上成批的岩塊。
const underfoot = {
  F01: 'W0 F0 S0 S4 F1 F4',
  F06: 'F1 S2 S4 F0',
  F07: 'W2 F2 S2 F1',
  F08: 'W4 F3 S4 F4',
  F09: 'W0 F4 S0 S4 F0',
  W01: 'W0 S0 F0 F4',
  W02: 'S2 F0 F1',
  W03: 'W2 S2 F1 F2',
  W04: 'W3 S3 F2 F3',
  W05: 'W4 S4 F3 F4',
};
// 一小塊樣板地，只供編譯，頂點屬性和真正的地形相同。
export function swatches(id, hide) {
  if (!underfoot[id]) return [];
  const plain = new T.BufferGeometry(),
    stone = new T.BufferGeometry();
  for (const [name, n] of Object.entries({ position: 3, normal: 3, uv: 2, color: 3 })) {
    const three = new T.BufferAttribute(new Float32Array(3 * n), n);
    plain.setAttribute(name, three);
    if (name !== 'color') stone.setAttribute(name, three);
  }
  const codes = underfoot[id].split(' ');
  if (hide) codes.unshift('H');
  return codes.map((code) => {
    const i = Number(code[1]),
      o =
        code[0] === 'S' || code === 'H'
          ? new T.InstancedMesh(stone, code === 'H' ? hide : strata(i, true), 1)
          : new T.Mesh(plain, cover(i, code[0] === 'F'));
    o.receiveShadow = true;
    // 岩塊逐塊上色，少了這項會另編一份。
    if (o.isInstancedMesh) o.setColorAt(0, new T.Color());
    return o;
  });
}
// 讓開以前的高度。
let raw = null;
function ground(parent, i, field, { index, ends, position, normal, color, uv }) {
  // 採石場的石台、深坑和運石道另有自己的地面，這裡的網格先往下讓。
  if (i === 4 && !field) {
    raw = Float32Array.from({ length: position.length / 3 }, (_, k) => position[3 * k + 1]);
    survey((x, r) => slope(4, x, r, (n) => raw[n]));
    for (let k = 0; k < position.length; k += 3) {
      const low = hollow(position[k], -position[k + 2]);
      if (low !== null && low < position[k + 1]) position[k + 1] = low;
    }
  }
  const geo = new T.BufferGeometry();
  for (const [name, data, n] of [
    ['position', position, 3],
    ['uv', uv, 2],
    ['color', color, 3],
    ['normal', normal, 3],
  ])
    geo.setAttribute(name, new T.BufferAttribute(data, n));
  geo.setIndex(new T.BufferAttribute(index, 1));
  const mat = cover(i, field);
  const groundMesh = mesh(parent, geo, mat);
  geo.index.ends = ends;
  groundMesh.userData.full = geo.index;
  groundMesh.userData.thermal = !field && i === 3;
  if (field) surfaces[i] = geo;
  else peaks[i] = geo;
  if (field && i === 2) {
    const points = [],
      indices = [];
    for (let j = 0; j <= 350; j++) {
      const d = 1160 + j * 4.25,
        mid = 85 * sin(d * 0.009);
      for (let k of [-1, 1]) points.push(mid + k * (6.6 + 0.3 * sin(d * 0.06)), 2.25, -d);
      const p = j * 2;
      if (j) indices.push(p - 2, p - 1, p, p, p - 1, p + 1);
    }
    const bed = new T.BufferGeometry();
    bed.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    bed.setIndex(indices);
    bed.computeVertexNormals();
    mesh(
      parent,
      bed,
      underMoon({
        side: T.DoubleSide,
        uniforms: { time },
        vertexShader,
        fragmentShader: `
 varying vec3 world;uniform float time;
 ${noise}
 void main(){
 vec2 u=world.xz;
 float a=fbm(u*2.+vec2(time*.3,0.));
 float r=fbm(u*vec2(11.,23.)+a*5.+time*.38);
 vec3 c=mix(vec3(.053,.123,.104),vec3(.36,.45,.47),a*a+.19*r);
 float gravel=noise(u*23.+r*.45);
 vec3 pebbles=mix(vec3(.064,.047,.03),vec3(.41,.32,.19),smoothstep(.23,.89,gravel));
 c=mix(pebbles,c,.34+.41*a);
 c+=vec3(.63,.69,.75)*smoothstep(.68,.83,r+.048*a);
 gl_FragColor=vec4(c,1.);
 }`,
      }),
    );
  }
}
// 巨木只取貼近地面的幾圈，算擋路的範圍用不到整棵。
const stumps = new Map();
function footing(geo) {
  if (stumps.has(geo)) return stumps.get(geo);
  const { position } = geo.attributes,
    list = Array.from(geo.index.array),
    keep = [];
  for (let k = 0; k < list.length; k += 3) if (Math.min(position.getY(list[k]), position.getY(list[k + 1]), position.getY(list[k + 2])) < 0.1) keep.push(list[k], list[k + 1], list[k + 2]);
  const out = { attributes: geo.attributes, index: { array: keep } };
  stumps.set(geo, out);
  return out;
}
function forest(g) {
  const treeBark = strata(2, true),
    rand = random(90),
    b = new Batch();
  // 樹幹一棵疊一棵，先寫深度再上色，被擋住的就不必算。樹身是封閉的，也不用畫背面。
  treeBark.side = T.FrontSide;
  treeBark.userData.wide = true;
  for (let j = 0; j < 1020; j++) {
    const r = gate + 48 + rand() * 1780,
      x = (rand() * 2 - 1) * ((span * (R - r)) / (R - gate) - 36);
    if (Math.abs(x - 32 * sin((r - gate) * 0.012)) < 22) continue;
    if (Math.hypot(x, r - tower) < 52) continue;
    const y = height(2, false, x, r),
      h = 47 + rand() * 80;
    const at = [x, y - 4, -r, 6, h + 13, 6, j * 1.7];
    b.add(colossi[j % 3], treeBark, [0x86583b, 0x7a5a44, 0x8c6445][j % 3], ...at);
    // 板根之間的凹處走得進去。
    fork(2, footing(colossi[j % 3]), y, wedge(10), true, ...at);
    for (let j = 0; j < 4; j++) {
      const a = (j * pi) / 2 + rand();
      b.add(
        crownClump,
        verdure,
        [0x7fa84c, 0xa9cc62, 0x4c8a56, 0x68994c][j],
        x + sin(a) * 17,
        y + h - 0.085 * h * j,
        -r + cos(a) * 17,
        23 + 12 * rand(),
        19 + 12 * rand(),
        29,
        rand() * pi,
      );
    }
    // 樹腳的灌木，長在板根外側。
    for (let k = 0; k < 4; k++) {
      const a = rand() * 2 * pi,
        d = 8 + rand() * 5,
        u = x + d * sin(a),
        v = r - d * cos(a),
        s = 1.5 + rand() * 1.5;
      b.add(shrubs[k % 3], verdure, [0xffffff, 0xe2efd0, 0xd2e6d6, 0xfff0d8][k], u, height(2, false, u, v) - 0.1, -v, s, s * (0.8 + 0.4 * rand()), s, a);
    }
  }
  for (let j = 0; j < 1550; j++) {
    const x = rand() * 200 - 100,
      r = 925 + rand() * 320,
      y = height(2, false, x, r);
    if (Math.abs(x - 32 * sin((r - gate) * 0.012)) < 8) continue;
    if (j < 290) fern(b, x, y, -r, 1.5 + rand(), j);
    else b.add(shrubs[2], verdure, j % 2 ? 0xdcebc4 : 0xb9d6b4, x, y - 0.05, -r, 0.75, 0.42 + 0.3 * rand(), 0.75, j);
  }
  b.finish(g);
}
// 按侵蝕後的實際三角面反算高度，橫向擾動的格子也能貼地。
export function realmFloor(i, x, r) {
  if (i === 1) return -2;
  return i === 4 ? floorOf(x, r, () => slope(4, x, r)) : slope(i, x, r);
}
function slope(i, x, r, tall = (n) => peaks[i].attributes.position.getY(n)) {
  if (r <= gate || r >= R - 0.02 || Math.abs(x) >= ((R - r) * span) / (R - gate) || !peaks[i])
    return height(i, false, x, r);
  const v = ((r - gate) * rockY) / (R - gate),
    row = Math.floor(v),
    stride = rockX + 1;
  const plane = peaks[i].attributes.position;
  const point = (j, k) => j * stride + k;
  const b = v - row;
  const along = (k) => plane.getX(point(row, k)) * (1 - b) + plane.getX(point(row + 1, k)) * b;
  let k = Math.max(
    0,
    Math.min(rockX - 1, Math.floor(rockX * 0.5 * (1 + (x * (R - gate)) / (span * (R - r))))),
  );
  while (k && along(k) > x) k--;
  while (k < rockX - 1 && along(k + 1) < x) k++;
  const n = point(row, k),
    m = n + stride;
  const d = x - plane.getX(n + 1) * (1 - b) - plane.getX(m) * b;
  if (d < 0)
    return (
      (1 - b) * tall(n + 1) +
      b * tall(m) +
      (d * (tall(n + 1) - tall(n))) / (plane.getX(n + 1) - plane.getX(n))
    );
  return (
    (1 - b) * tall(n + 1) +
    b * tall(m) +
    (d * (tall(m + 1) - tall(m))) / Math.max(0.00001, plane.getX(m + 1) - plane.getX(m))
  );
}
function rockBase(i, x, r) {
  const j = ((r - gate) * rockY) / (R - gate),
    k = rockX * 0.5 * (1 + (x * (R - gate)) / (span * (R - r)));
  const n = Math.floor(j) * (rockX + 1) + Math.floor(k),
    y = peaks[i].attributes.position,
    a = k % 1,
    b = j % 1;
  return a + b < 1
    ? (1 - a - b) * y.getY(n) + a * y.getY(n + 1) + b * y.getY(n + rockX + 1)
    : (a + b - 1) * y.getY(n + rockX + 2) + (1 - a) * y.getY(n + rockX + 1) + (1 - b) * y.getY(n + 1);
}
function details(g, i) {
  const b = new Batch(),
    rock = strata(i, true),
    rand = random(777 + i);
  const flame = new T.PlaneGeometry(1, 1);
  const plume =
    i === 3
      ? new T.ShaderMaterial({
          side: T.DoubleSide,
          transparent: true,
          depthWrite: false,
          uniforms: { time },
          vertexShader: `varying vec2 coord;varying vec2 seed;
    void main(){
      coord=uv;seed=instanceMatrix[3].xz;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
    }`,
          fragmentShader: `varying vec2 coord;varying vec2 seed;uniform float time;
    ${noise}
    void main(){
      float y=coord.y;
      vec2 p=vec2(coord.x,y-time*.7)+seed;
      float warp=fbm(p*vec2(3.,4.));
      float q=abs(coord.x-.5+(warp-.41)*.68*y);
      float tongues=fbm(p*vec2(8.,3.)+vec2(warp*1.8,-time*.61));
      float heat=(1.-y)*.41-q+.59*(tongues-.48)-.21*y*y;
      if(heat<.02||coord.y>.97)discard;
      vec3 c=mix(vec3(1.,.086,.002),vec3(1.64,.75,.073),smoothstep(.0,.44,heat));
      float fade=smoothstep(.01,.216,heat)*smoothstep(.01,.17,y)*(1.-smoothstep(.49,.91,y));
      gl_FragColor=vec4(c,fade);
    }`,
        })
      : null;
  // 火只從熔岩裡冒出來，大多貼著河面燒，少數竄得高。
  if (i === 3) {
    const spots = [...rivers.flat().filter((_, k) => k % 6 === 2), ...pools.flatMap((p) => [[p.x, p.r], [p.x + 0.4 * p.size, p.r - 0.3 * p.size]])];
    for (const [x0, r0] of spots) {
      const x = x0 + 2 * rand() - 1,
        r = r0 + 2 * rand() - 1,
        tall = 1.5 + 4.6 * rand() ** 3;
      if (rand() < 0.35 || shore(x, r) > -1.6) continue;
      for (let k = 0; k < 2; k++) b.add(flame, plume, 0xffffff, x, rockBase(i, x, r) + tall * 0.44, -r, tall * 0.9, tall, 1, (k * pi) / 2 + rand());
    }
    b.finish(g, false);
    return;
  }
  const rockForm = cobble(31 + i, 4);
  for (let j = 0; j < 1150; j++) {
    const r = gate + 32 + rand() * 1860,
      x = (rand() * 2 - 1) * (((R - r) * span) / (R - gate) - 14);
    if (Math.hypot(x, r - tower) < 42) continue;
    const y = rockBase(i, x, r),
      h = 3 + rand() ** 3 * 25;
    if (i === 0 && railway(x, r, 1 + h * 0.4)) continue;
    // 採石場和運石道上不放岩塊。先抽掉它的三個轉角，後面的岩塊才留在原位。
    if (i === 4 && clearing(x, r, h * 0.7)) {
      for (let k = 0; k < 3; k++) rand();
      continue;
    }
    // 岩塊有一半埋在土裡，擋路的範圍照露出地面的部分算。
    const at = [x, y - h * 0.53, -r, h * 0.89, h, h * 0.74, rand(), rand(), rand()];
    b.add(rockForm, rock, i === 0 ? 0xffc84a : 0xc4834c, ...at);
    occupy(i, rockForm, (u, v) => realmFloor(i, u, v), ...at);
  }
  b.finish(g, false);
  if (i === 4) sandFront(g);
}
function rim(scene) {
  const b = new Batch(),
    n = 720,
    w = (tau * R) / n;
  const side = new T.CylinderGeometry(R, R, 65, n, 1, true);
  const hull = new T.MeshStandardMaterial({ color: 0x554744, side: T.DoubleSide });
  mesh(scene, side, hull, 0, -34.5, 0);
  for (let i = 0; i < n; i++) {
    const a = (i * tau) / n;
    b.b(metal, iron, ...point(a, R, 0, -1.6), w + 0.1, 3.2, 2, -a);
    b.b(metal, 0x946442, ...point(a, R, 0, 2), w + 0.1, 0.27, 0.35, -a);
    b.b(metal, iron, ...point(a, R, 0, 0.95), w + 0.1, 0.22, 0.31, -a);
    for (let j = -2; j <= 2; j++)
      b.add(post, metal, iron, ...point(a, R, (j * w) / 5, 1), 0.19, 2.5, 0.19);
    b.b(metal, 0x705545, ...point(a, R, 0, -31), 1.6, 64, 2, -a);
    b.b(metal, 0x986b48, ...point(a, R, 0, -28), 1.35, 59, 2, -a, 0, (i % 2 ? 1 : -1) * 0.45);
  }
  b.finish(scene, false);
}
export async function wild(scene, reliefs, breathe = () => {}) {
  const zones = [],
    terrain = [];
  const clip = terrainVisibility();
  let focus = -2;
  for (const [i, a] of streets.entries()) {
    await breathe();
    const f = group(scene, -a - half);
    ground(f, i, true, reliefs[i]);
    terrain.push([f.children[0], i, true]);
    if (i === 1) continue;
    await breathe();
    const g = group(scene, -a);
    ground(g, i, false, reliefs[5 + i]);
    terrain.push([g.children[0], i, false]);
    if (i === 4) quarryGround(g);
    await breathe();
    if (i === 3) pourLava();
    const props = group(g);
    if (i === 2) forest(props);
    else details(props, i);
    apart(props);
    zones.push([props, a]);
  }
  await breathe();
  rim(scene);
  await breathe();
  copperRim(scene);
  let oldGrowth, fall;
  // 兩岸用垂直側面封水線，水域不加陸地或跨海道路。
  const b = new Batch(),
    sea = group(scene, -step);
  for (const s of [-1, 1])
    b.b(
      matte,
      0x625647,
      (s * span) / 2,
      -1.1,
      -(gate + R) / 2,
      0.5,
      2.2,
      Math.hypot(span, R - gate),
      (s * pi) / 10,
    );
  b.finish(sea, false);

  return (p, atlas, id, camera) => {
    const w = /^W0[1-5]$/.test(id) ? Number(id[2]) - 1 : -1;
    const field = w >= 0 ? 5 + w : fields.indexOf(id);
    const replace = focus !== field;
    if (replace) {
      focus = field;
      for (const [o, k, meadow] of terrain) {
        const near =
          w >= 0 ? !meadow && w === k : field < 0 || k === field || (!meadow && k === (field + 1) % 5);
        if (!near) o.userData.proxy ??= distantIndex(meadow ? 228 : rockX, meadow ? 228 : rockY);
        o.userData.source = near ? o.userData.full : o.userData.proxy;
      }
    }
    clip(terrain,camera,replace);
    if (id === 'F04' && !fall) {
      fall = group(scene, -step * 3);
      basaltFall(fall, strata(3, true));
    }
    if (fall) fall.visible = id === 'F04';
    if (id === 'F03' && !oldGrowth) {
      oldGrowth = group(scene, -step * 2);
      ancient(oldGrowth, height);
    }
    if (oldGrowth) oldGrowth.visible = id === 'F03';
    for (const [g, a] of zones)
      g.visible =
        w >= 0
          ? Math.abs(a - w * step) < 0.01
          : atlas || ((id !== 'C02' || a !== step * 2) && p.x * sin(a) - p.z * cos(a) > -150);
  };
}
