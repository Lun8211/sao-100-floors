// 金境的地標：一座裂開的白石大山，天然金沿著裂縫從峰頂流到山腳。路邊的小石簇是同一種石頭。
// 沒有發光，也沒有魔法：亮的只是金子反射的天光。
import { T, sin, cos, tau, random } from './kit.js';
import { strata } from './frontier.js';
import { cobble, crag } from './crag.js';

const { min, max, floor } = Math;
const smooth = (a, b, v) => ((v = min(1, max(0, (v - a) / (b - a)))), v * v * (3 - 2 * v));

// ---- 金脈圖 ----
// 橫向繞石柱一圈，縱向由山腳到峰頂。紅是金脈，綠是脈旁滲開的暈，藍是主脈壓出來的凹槽。
// 正面一條主脈，背面和側面各一條細的，石柱轉個方向就換一條朝外。
const SIZE = 1024;
export const trunks = [0.5, 0.86, 0.17];
function chart() {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d', { willReadFrequently: true }),
    rng = random(4311),
    lines = [];
  // 一段一段往下折，越往下越寬，沿路往兩旁分岔。
  function grow(x, y, end, wide, slope, depth) {
    const line = [[x, y, wide]];
    let drift = slope,
      next = 90 + 120 * rng(),
      side = rng() < 0.5 ? -1 : 1;
    while (y < end && wide > 0.8) {
      const step = 14 + 26 * rng();
      drift += (slope - drift) * 0.45 + (rng() - 0.5) * (depth ? 1.1 : 0.95);
      y += step;
      x += drift * step;
      wide *= depth ? 0.945 : 1.024;
      line.push([x, y, wide * (0.55 + 0.95 * rng() ** 1.3)]);
      next -= step;
      if (next < 0 && depth < 3) {
        grow(x, y, y + (depth ? 90 : 170) + 190 * rng(), wide * (depth ? 0.5 : 0.4 + 0.22 * rng()), side * (0.65 + 0.9 * rng()), depth + 1);
        side = -side;
        next = (depth ? 110 : 120) + 130 * rng();
      }
    }
    lines.push(Object.assign(line, { depth }));
  }
  grow(trunks[0] * SIZE - 26, -10, SIZE + 20, 25, 0.03, 0);
  grow(trunks[1] * SIZE, 120, SIZE + 20, 11, -0.02, 0);
  grow(trunks[2] * SIZE, 60, SIZE + 20, 12, 0.04, 0);
  g.fillStyle = '#000';
  g.fillRect(0, 0, SIZE, SIZE);
  g.globalCompositeOperation = 'lighter';
  g.lineCap = g.lineJoin = 'round';
  const draw = (extra, times, color, deepest = 9) => {
    g.strokeStyle = color;
    for (const line of lines)
      for (const off of line.depth > deepest ? [] : [-SIZE, 0, SIZE])
        for (let k = 1; k < line.length; k++) {
          const [a, b, w] = line[k - 1],
            [x, y, v] = line[k];
          g.lineWidth = ((w + v) / 2) * times + extra;
          g.beginPath();
          g.moveTo(a + off, b);
          g.lineTo(x + off, y);
          g.stroke();
        }
  };
  for (const [extra, times, color] of [[30, 1.6, '#000e00'], [18, 1.4, '#001c00'], [9, 1.2, '#003000'], [4, 1.05, '#004000'], [0, 1, '#ff0000']]) draw(extra, times, color);
  // 石柱的網格只有兩三公尺一格，凹槽要寬而緩，邊上才不會長出鋸齒。
  for (const extra of [64, 52, 41, 31, 22, 14]) draw(extra, 1, '#00002a', 0);
  return c;
}
let plate = null;
const veins = { value: null };
function engrave() {
  if (plate) return plate;
  const c = chart(),
    t = new T.CanvasTexture(c);
  t.wrapS = T.RepeatWrapping;
  t.wrapT = T.ClampToEdgeWrapping;
  t.anisotropy = 8;
  veins.value = t;
  const data = c.getContext('2d').getImageData(0, 0, SIZE, SIZE).data;
  // 石頭沿著裂縫凹進去多少。u、v 和貼圖一樣，v 由下往上。
  plate = (u, v) => data[4 * (min(SIZE - 1, floor((1 - v) * SIZE)) * SIZE + floor((((u % 1) + 1) % 1) * SIZE)) + 2] / 255;
  return plate;
}

// ---- 石柱 ----
// 一塊塊裂開的岩柱：高一，半徑約一，正面朝 +z。groove 是裂縫凹進去多深。
export function shard(seed, { sides = 6, rows = 40, cols = 40, taper = 0.4, steps = 3, deep = 0.34, peak = 0.34, groove = 0 } = {}) {
  const rng = random(seed),
    dent = groove ? engrave() : null,
    walls = Array.from({ length: sides }, (_, k) => {
      const cuts = Array.from({ length: steps }, () => rng()).sort((a, b) => a - b);
      return { a: ((k + 0.7 * rng()) / sides) * tau, d: 0.78 + 0.26 * rng(), cuts, in: cuts.map(() => deep * rng() ** 1.6) };
    }),
    caps = Array.from({ length: 4 }, (_, k) => ({ a: (k * tau) / 4 + rng() * 1.4, s: (k ? 0.7 + 0.8 * rng() : 0.25) * peak, h: 1 - (k ? 0.35 : 0) * peak * rng() })),
    lid = max(3, Math.round(rows * 0.09)),
    at = [],
    uv = [],
    index = [],
    n = cols + 1;
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const a = ((i % cols) / cols) * tau,
        u = i / cols + 0.5;
      let y = min(1, j / (rows - lid));
      const inner = j > rows - lid ? 1 - (j - rows + lid) / lid : 1;
      let sum = 0;
      for (const w of walls) {
        const c = cos(a - w.a);
        if (c < 0.1) continue;
        let d = w.d * (1 - taper * y);
        for (let k = 0; k < steps; k++) d *= 1 - w.in[k] * smooth(w.cuts[k] - 0.006, w.cuts[k] + 0.006, y);
        sum += Math.exp((-80 * d) / c);
      }
      let r = min(1.3, -Math.log(sum) / 80) * inner;
      if (dent) r *= 1 - groove * smooth(0, 1, dent(u, y));
      const x = r * sin(a),
        z = r * cos(a);
      for (const c of caps) y = min(y, c.h - c.s * max(0, x * sin(c.a) + z * cos(c.a) + 0.25));
      at.push(x, y, z);
      uv.push(u, y);
    }
  // 頂端削斜以後會矮一截，拉回剛好一，放的時候給多高就是多高。
  let crest = 0;
  for (let k = 1; k < at.length; k += 3) crest = max(crest, at[k]);
  for (let k = 1; k < at.length; k += 3) at[k] /= crest;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const p = j * n + i;
      index.push(p, p + 1, p + 1 + n, p, p + 1 + n, p + n);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  // 接縫兩邊的法線取平均，背面才不會有一條折痕。
  const q = g.attributes.normal,
    a = new T.Vector3(),
    b = new T.Vector3();
  for (let j = 0; j <= rows; j++) {
    a.fromBufferAttribute(q, j * n).add(b.fromBufferAttribute(q, j * n + cols)).normalize();
    q.setXYZ(j * n, a.x, a.y, a.z);
    q.setXYZ(j * n + cols, a.x, a.y, a.z);
  }
  return g;
}

// ---- 石面 ----
// 沙霧再濃也要看得見整座山，霧只算三成，再封頂。
export function whitestone() {
  const m = strata(4, true),
    base = m.onBeforeCompile;
  m.side = T.FrontSide;
  // 先寫深度反而慢一毫秒：省下的像素抵不過多畫一遍的三角形。
  m.userData.layered = false;
  m.customProgramCacheKey = () => 'whitestone';
  m.onBeforeCompile = (s, r) => {
    base(s, r);
    engrave();
    Object.assign(s.uniforms, { veins });
    s.vertexShader =
      'varying vec3 veinAt;\n' +
      s.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n veinAt=vec3(uv,position.y*length(instanceMatrix[1].xyz));')
        .replace('#include <fog_vertex>', '#include <fog_vertex>\n #ifdef USE_FOG\n vFogDepth=min(vFogDepth*.3,130.);\n #endif');
    s.fragmentShader =
      'varying vec3 veinAt;uniform sampler2D veins;\n' +
      s.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `float gilded,shine=0.;{
 vec4 mid_=texture2D(cragT,veinAt.xy*vec2(17.,13.));
 vec4 map_=texture2D(veins,veinAt.xy);
 // 圖放大以後邊緣是糊的，用石頭本身的紋路把它咬成參差的裂口。
 float raw_=map_.r+.95*(mid_.b-.5)*smoothstep(.02,.4,map_.r)*(1.-smoothstep(.8,1.,map_.r)*.6);
 float soft_=clamp(fwidth(map_.r)*1.2,.035,.5);
 float lode=smoothstep(.42-soft_,.42+soft_,raw_);
 // 主脈旁邊再裂出頭髮細的金線，離得遠了就不畫。
 float hair=smoothstep(.36,.62,mid_.a)*smoothstep(.10,.42,map_.g+.30*(vast-.5));
 float gild=max(lode,.85*hair);
 float streak=texture2D(cragT,vec2((strataPos.x+strataPos.z)/14.7,strataPos.y/126.)).b;
 // 岩面圖二十幾公尺就重複一次，整座山看過去會像織布。離遠了改看幾張大小不成比例的，凹凸也放輕。
 float yon=smoothstep(120.,380.,away2),side_=dot(strataPos.xz,vec2(.8,.6));
 float broad=.55*texture2D(cragT,vec2(side_,strataPos.y*1.3)/173.+.4).b+.45*texture2D(cragT,vec2(side_+strataPos.y*.7,strataPos.y-side_*.4)/71.).b;
 lean*=1.-.75*yon;
 float face_=mix(.45*tone+.3*vast+.35*wide.b,.10+.95*broad,yon);
 vec3 stone_=mix(vec3(.79,.755,.71),vec3(.985,.96,.91),smoothstep(.0,.8,face_));
 // 雨水沖下來的鏽痕，順著石面往下淌。
 stone_=mix(stone_,stone_*vec3(.80,.66,.50),.62*smoothstep(.50,.74,mix(streak,broad,.6*yon))*(1.-.5*tone*(1.-yon)));
 // 硬的岩層亮、軟的暗，整座山才有一層層的大塊面。
 stone_*=mix(1.,mix(.80,1.05,smoothstep(.30,.68,band)),.75*steep);
 stone_*=(1.-.10*gap*(1.-yon))*(.90+.20*grit);
 // 裂縫往裡凹，邊上先暗一圈，金才壓得住。
 stone_*=1.-.34*smoothstep(.18,.62,map_.g)*(1.-lode);
 // 山腳沾著谷裡的黃土。
 float soil_=smoothstep(40.,0.,veinAt.z+22.*(wide.b-.5));
 stone_=mix(stone_,vec3(.50,.345,.17)*(.55+.6*tone),.66*soil_);
 // 金子順著裂縫往下流，凝成一條條長筋。邊上薄，壓得深一些，中間厚而亮。
 float flow=texture2D(cragT,vec2(veinAt.x*7.+.35*map_.r,veinAt.y*.9)).b,nugget=texture2D(cragT,vec2(veinAt.x*2.3,veinAt.y*2.9)+.21).b;
 float thick=smoothstep(.30,.74,.6*flow+.4*nugget)*smoothstep(.40,1.,map_.r+.25*map_.g);
 vec3 gold_=mix(vec3(.76,.35,.045),vec3(1.08,.69,.18),.18+.9*thick)*(1.04+.36*grit);
 shine=thick;
 gild*=1.-.55*soil_;
 diffuseColor.rgb=mix(stone_*mix(vec3(1.),vec3(1.,.90,.74),.5*smoothstep(.02,.4,map_.g)),gold_,gild);gilded=gild;}
#include <roughnessmap_fragment>`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          '#include <metalnessmap_fragment>\n metalnessFactor=gilded*mix(.30,.62,shine);roughnessFactor=mix(.66+.26*(1.-tone),.40-.14*shine+.18*grit,gilded);',
        );
  };
  return m;
}

// ---- 大山 ----
// 峰頂比第 44 層的底盤（380 公尺）低一點，是五境裡最高的一座，只輸給孤塔。
export const peak = { x: 14, r: 302, tall: 356 };
// 橫、縱（正的往外海）、高、寬、往右歪、往前傾、哪一條金脈朝塔。
const summits = [
  [0, 0, peak.tall, 82, -0.045, 0.015, 0],
  [84, 30, 262, 54, -0.11, 0, 2],
  [-80, 26, 226, 54, -0.02, 0, 1],
  [40, -54, 142, 36, -0.09, 0.05, 1],
  [-46, -48, 164, 38, -0.03, 0.05, 2],
  [122, 0, 150, 36, -0.16, 0.03, 0],
  [-122, 0, 128, 34, 0.02, 0.03, 0],
  [2, -78, 76, 24, -0.06, 0.09, 2],
  [80, -66, 70, 22, -0.13, 0.08, 0],
  [-88, -44, 84, 24, 0.03, 0.07, 1],
];
// put(geo, color, x, r, y, w, h, d, yaw, pitch, roll)：x、r 從山的中心量起，y 是底部的高度，不給就貼著地面。
export function massif(put, ground) {
  const rng = random(4301),
    main = shard(18, { sides: 5, rows: 116, cols: 104, taper: 0.52, steps: 4, deep: 0.26, peak: 0.5, groove: 0.075 }),
    forms = [
      shard(5, { rows: 60, cols: 56, taper: 0.46, peak: 0.44, groove: 0.075 }),
      shard(29, { sides: 7, rows: 60, cols: 56, taper: 0.52, peak: 0.5, groove: 0.075 }),
      shard(41, { sides: 5, rows: 60, cols: 56, taper: 0.4, peak: 0.6, groove: 0.075 }),
    ],
    slim = [shard(7, { sides: 5, rows: 16, cols: 15, peak: 0.5 }), shard(9, { rows: 16, cols: 15, taper: 0.5 }), shard(13, { sides: 5, rows: 16, cols: 15, taper: 0.3, peak: 0.6 })],
    // 中間幾座從谷底長上來。落在山脊上的就立在山脊上，不然會整座埋進土裡。
    low = ground(0, 0) - 16;
  summits.forEach(([dx, dr, h, w, roll, pitch, vein], n) => {
    const here = ground(dx, dr),
      top = here - low > 0.3 * h ? here + 0.8 * h : low + h;
    // 底部埋到四周最低的地面以下，陡坡那一側才不會懸空。
    let y = here - low > 0.3 * h ? here : min(low, here - 10);
    if (y === here) for (let k = 0; k < 16; k++) y = min(y, ground(dx + 1.1 * w * sin(k * 0.3927), dr + 1.1 * w * cos(k * 0.3927)) - 5);
    put(n ? forms[n % 3] : main, 0xffffff, dx, dr, y, w, top - y, w * 0.84, (trunks[vein] - 0.5) * -tau, pitch, roll);
  });
  // 礦脈往兩旁的山脊延伸，露頭越遠越矮。
  for (let k = 0; k < 44; k++) {
    const s = k % 2 ? 1 : -1,
      far = rng(),
      h = 9 + (1 - far) * 52 * (0.45 + 0.75 * rng()),
      dx = s * (100 + far * 130),
      dr = 90 * (rng() - 0.5) + far * 26;
    put(slim[k % 3], 0xffffff, dx, dr, ground(dx, dr) - 0.26 * h - 1.5, 2.4 + h * 0.2, h, 2.2 + h * 0.17, rng() * tau, 0.12 * (rng() - 0.5), -0.05 - 0.16 * rng());
  }
  // 山腳的落石。
  const block = cobble(61, 3);
  for (let k = 0; k < 96; k++) {
    const a = rng() * tau,
      d = 84 + rng() ** 1.5 * 70,
      w = 1.2 + rng() ** 3 * 11,
      dx = sin(a) * d * 1.25,
      dr = cos(a) * d;
    put(block, 0xffffff, dx, dr, ground(dx, dr) + 0.16 * w, w, w * 0.82, w, rng() * tau, rng(), rng());
  }
}

// ---- 路邊的小石簇 ----
// 滿地都是，所以用輕得多的材質：石紋和金脈都照石頭自己的展開圖貼，不必從三個方向各貼一次。
const small = [shard(7, { rows: 15, cols: 10, sides: 5, taper: 0.35, peak: 0.5 }), shard(9, { rows: 15, cols: 10, sides: 6, taper: 0.45, peak: 0.4 }), shard(13, { rows: 13, cols: 10, sides: 5, taper: 0.3, peak: 0.6 })],
  boulder = cobble(47, 1);
let bit = null;
export function pebbly() {
  if (bit) return bit;
  bit = new T.MeshStandardMaterial({ roughness: 0.8 });
  bit.customProgramCacheKey = () => 'whitestone-bit';
  bit.onBeforeCompile = (s) => {
    engrave();
    Object.assign(s.uniforms, { veins, cragT: crag });
    s.vertexShader = 'varying vec2 veinAt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n veinAt=uv;');
    s.fragmentShader =
      'varying vec2 veinAt;uniform sampler2D veins,cragT;float gilded;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `vec4 rough_=texture2D(cragT,veinAt*vec2(2.,1.5)),map_=texture2D(veins,veinAt);
 // 墊在底下的石頭是土色，沒有金脈。
 float white_=step(.8,vColor.r),raw_=map_.r+.6*(rough_.b-.5)*smoothstep(.02,.4,map_.r);
 gilded=white_*smoothstep(.34,.50,raw_);
 vec3 stone_=mix(vec3(.70,.66,.61),vec3(.985,.96,.91),smoothstep(.15,.8,rough_.b))*(1.-.30*smoothstep(.2,.6,map_.g)*white_)*(1.-.45*rough_.a);
 stone_=mix(vec3(.55,.40,.21),stone_,mix(1.,smoothstep(.02,.24,veinAt.y+.12*(rough_.b-.5)),white_));
 diffuseColor.rgb=mix(stone_*vColor,mix(vec3(.76,.35,.045),vec3(1.08,.69,.18),smoothstep(.3,.7,rough_.b)),gilded);`,
        )
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor=.45*gilded;roughnessFactor=mix(.86,.36,gilded);');
  };
  return bit;
}
export function sprig(add, j, n, { x, y, r, px, pz, w, size, a, b, f }) {
  const h = w * (1 - f * 0.91);
  if (!j)
    for (let q = 0; q < 2; q++)
      add(boulder, pebbly(), [0x9c7a48, 0x84694a][q], x + 0.46 * size * sin(a + q * 2.6), y - 0.12, -r + 0.46 * size * cos(a + q * 2.6), (0.56 - 0.14 * q) * size, (0.42 - 0.08 * q) * size, (0.5 - 0.1 * q) * size, a + q, 0.3, 0.3);
  // 三條金脈輪流朝不同的方向，繞著看都看得到金。
  add(small[(n + j) % 3], pebbly(), 0xffffff, px, y - 0.15, pz, 0.34 * w, (j ? 1.3 : 2.2) * h + 0.15, 0.31 * w, a + j * 2.1, 0.16 * sin(b) + f, 0.14 * cos(b));
}
