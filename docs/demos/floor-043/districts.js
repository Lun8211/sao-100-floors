import { shops as parcels } from './town-plan.js';
import {
  T,
  pi,
  tau,
  cos,
  sin,
  Batch,
  box,
  wood,
  metal,
  matte,
  ring,
  ball,
  post,
  round,
  group,
  canvas,
  mesh,
  random,
  iron,
  gold,
  leaf,
} from './kit.js';
import { hall, lamp } from './market.js';
import { scenery } from './cull.js';
import { lupins } from './grove.js';
import { brass, bronze, pavement, limestone, shade } from './artisan.js';
import { gate, step, point } from './layout.js';

import { streets, shopLots, blocked, lot } from './lots.js';
import { board } from './plaque.js';
import { hollows } from './rooms-plan.js';
import { openFront, opened } from './porch.js';
export { streets, shopLots, blocked, lot };
// 只在已選擇店面的巡街模式中追蹤鋪位，靠近街心時保留原側。
export function closestShop(n, p) {
  const q = shopLots[n],
    a = q.i * step;
  const x = p.x * cos(a) + p.z * sin(a),
    r = p.x * sin(a) - p.z * cos(a);
  const s = Math.abs(x) < 2 ? q.s : Math.sign(x);
  if (Math.abs(x) > 41 || r < 132 || r > gate) return n;
  if (s === q.s && Math.abs(r - q.r) < 12) return n;
  let best = n,
    d = 33.5;
  for (let k = 0; k < shopLots.length; k++) {
    const item = shopLots[k];
    const delta = Math.abs(item.r - r);
    if (item.i === q.i && item.s === s && delta < d) {
      best = k;
      d = delta;
    }
  }
  return best;
}
export function shopCamera(n) {
  const { i, s, r } = shopLots[n];
  return { eye: point(i * step, r - s * 6.7, s * 7.9, 1.91), target: point(i * step, r, s * 21, 4.61) };
}
// 共用凹凸底圖。沿街座標分區換向、錯縫、轉色，街心與人行道分格不同。
const stoneTints = [0xf4dcab, 0xcfdfe2, 0xdde3c4, 0xf0c9b2, 0xecd0a6];
const variants = new Map();
export function streetStone(i) {
  if (variants.has(i)) return variants.get(i);
  const mat = pavement.clone();
  mat.color.set(stoneTints[i]);
  // 五條大街只差幾個數字，以參數傳入，共用一份著色器。
  mat.customProgramCacheKey = () => 'avenue';
  mat.onBeforeCompile = (shader) => {
    pavement.onBeforeCompile(shader);
    shader.uniforms.avenue = {
      value: new T.Vector4(31.711 * i, i * 14.87, 0.82 + i * 0.095, 1.18 - i * 0.071),
    };
    shader.vertexShader = 'uniform vec4 avenue;\n' + shader.vertexShader.replace(
      'vMapUv=vBumpMapUv=',
      `
 uvM+=vec2(0.,avenue.x);
 vMapUv=vBumpMapUv=`,
    );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
 vec2 coord=vMapUv;
 float margin=abs(coord.x*7.42);
 float sector=floor(coord.y*.41);
 float h=fract(sin(sector*45.47+avenue.y)*381.9);
 vec2 slab=coord*avenue.zw;
 if(margin>15.45)slab=vec2(-coord.y,coord.x)*vec2(1.67,1.49);
 else if(margin<2.25)slab=mat2(.707,.707,-.707,.707)*coord*1.12;
 else if(h>.5)slab=slab.yx;
 slab+=vec2(h,h*.53);
 vec3 dust=texture2D(map,coord*.217).rgb;
 diffuseColor.rgb*=mix(vec3(.8,.75,.66),vec3(1.17,1.14,1.12),dust.r)*(.91+.11*h);
 if(abs(margin-2.25)<.067||abs(margin-15.45)<.14)diffuseColor.rgb*=vec3(.52,.42,.33);
 #include <map_fragment>`.replace('#include <map_fragment>', 'diffuseColor*=texture2D(map,slab);'),
      )
      .replace('vec2(vMapUv.x,1.-vMapUv.y)', 'vec2(slab.x,1.-slab.y)')
      .replace('texture2D( roughnessMap, vRoughnessMapUv )', 'texture2D(roughnessMap,slab)');
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <bumpmap_pars_fragment>',
      T.ShaderChunk.bumpmap_pars_fragment.replaceAll('vBumpMapUv', 'streetUV'),
    );
    shader.fragmentShader =
      'vec2 streetUV;uniform vec4 avenue;\n' + shader.fragmentShader.replace('vec3 dust=', 'streetUV=slab;vec3 dust=');
  };
  variants.set(i, mat);
  return mat;
}
const boards = new Map();
function sign(g, q, dx) {
  if (!boards.has(q.kind)) {
    const tex = board({ kind: 'shop', text: [...q.title] });
    boards.set(q.kind, new T.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0x594c36 }));
  }
  const m = mesh(g, new T.PlaneGeometry(4.45, 1.41), boards.get(q.kind), dx, 5.42, 2.02);
  m.userData.privateGeo = true;
}
function banner(b, q) {
  const s = q.s,
    off = s * 8.73;
  b.b(metal, iron, off, 4.88, 1.97, 0.11, 0.11, 4.1);
  b.beam(metal, iron, [off, 5.79, 0], [off, 4.92, 3.87], 0.07);
  for (let k of [-1, 1]) b.b(bronze, brass, off, 4.42, 3.38 + k * 0.42, 0.052, 0.88, 0.049);
  b.b(wood, q.color, off, 3.61, 3.4, 0.13, 1.57, 1.31);
  for (let k of [-1, 1]) {
    b.b(bronze, brass, off, 3.61, 3.4 + 0.65 * k, 0.173, 1.62, 0.068);
    b.b(bronze, brass, off, 3.61 + 0.765 * k, 3.4, 0.173, 0.075, 1.34);
  }
  b.add(ring, bronze, brass, off, 3.63, 3.4, 0.53, 0.53, 0.53, pi / 2);
  const spokes = 3 + (q.kind % 5);
  for (let k = 0; k < spokes; k++) {
    const a = (k * tau) / spokes;
    b.b(bronze, brass, off, 3.63 + 0.255 * cos(a), 3.4 + 0.255 * sin(a), 0.169, 0.42, 0.064, 0, a, 0);
  }
  b.add(ball, bronze, brass, off, 3.63, 3.4, 0.173, 0.134, 0.134);
}
// 五種地區構造和行業道具分開配置，同一街段也能有不同屋簷與窗台。
function guild(b, q, wide) {
  const rand = random(19 + q.i * 2167 + q.j * 313 + q.s);
  const timber = [0x462719, 0x603821, 0x743e21, 0x532d1c][q.kind % 4];
  const s = q.s,
    k = q.kind % 5;
  const ax = (k % 2 ? 1 : -1) * 5.21;
  for (let j = 0; j < 33; j++) {
    const x = (rand() - 0.5) * 19.87;
    // 敞開的門口不留牆腳的碎石。亂數照樣取，兩頭的擺設不變。
    (wide && Math.abs(x) < 6.1 ? () => 0 : b.b)(
      limestone,
      j % 3 ? 0xb5a085 : 0x927d65,
      x,
      0.11,
      0.471 + rand() * 0.11,
      0.27 + rand() * 0.4,
      0.16 + rand() * 0.19,
      0.21,
      0.06 * rand(),
    );
  }
  if (q.i === 0) {
    // 鏤空銅花與帶有細齒的懸臂鐘。
    const y = 7.55;
    b.add(round, wood, 0x35251e, ax, y, 1.17, 1.39, 0.26, 1.39, 0, pi / 2);
    b.add(ring, bronze, brass, ax, y, 1.32, 1.37, 1.37, 1.37);
    for (let n = 0; n < 36; n++) {
      const a = (n * tau) / 36;
      b.b(
        bronze,
        brass,
        ax + 1.13 * sin(a),
        y + 1.13 * cos(a),
        1.34,
        0.065,
        n % 3 ? 0.133 : 0.36,
        0.079,
        0,
        0,
        -a,
      );
    }
    for (const a of [0.36 * k + 0.7, -1.13])
      b.b(bronze, 0xffcd68, ax + 0.43 * sin(a), y + 0.43 * cos(a), 1.43, 0.086, 0.98, 0.083, 0, 0, -a);
  } else if (q.i === 1) {
    // 索具挑梁、滑輪與褪色的懸掛布匹。
    for (let side of [-1, 1]) {
      const x = 7.91 * side;
      b.b(wood, timber, x, 8.24, 1.72, 0.21, 0.25, 3.88);
      b.beam(wood, 0x734126, [x, 6.47, 0.3], [x, 8.21, 3.24], 0.17);
      b.add(ring, bronze, brass, x, 7.91, 3.46, 0.26, 0.26, 0.26);
      for (let c = 0; c < 2; c++)
        b.add(post, matte, 0xae874e, x + (c - 0.5) * 0.36, 6.65, 3.48, 0.032, 2.66, 0.032);
      for (let j = 0; j < 6; j++)
        b.b(
          matte,
          j % 3 === 1 ? 0xe9cf98 : q.color,
          x + (j - 2.5) * 0.184,
          6.81,
          3.51 + 0.059 * sin(j * 2),
          0.189,
          2.27 + 0.19 * sin(j + side),
          0.047,
        );
    }
  } else if (q.i === 2) {
    // 凸出的木陽台、榫接斜撐、乾燥木料。
    b.b(wood, timber, ax, 5.8, 1.46, 6.88, 0.22, 2.62);
    for (let j = -9; j <= 9; j++)
      b.add(post, wood, j % 3 ? 0x784426 : 0xb37643, ax + j * 0.358, 6.34, 2.71, 0.062, 1.12, 0.062);
    for (let y of [6.02, 6.89]) b.b(wood, 0x965433, ax, y, 2.71, 6.84, 0.125, 0.15);
    for (let j of [-2.7, 2.7]) b.beam(wood, timber, [ax + j, 4.49, 0.22], [ax + j, 5.78, 2.7], 0.21);
    for (let j = 0; j < 11; j++)
      b.add(
        post,
        wood,
        j % 2 ? 0xc3935a : 0x8a5631,
        -ax * 0.55,
        0.17 + 0.23 * (j % 4),
        2.42 + Math.floor(j / 4) * 0.29,
        0.148,
        2.1,
        0.148,
        0,
        0,
        pi / 2,
      );
  } else if (q.i === 3) {
    // 煙燻灶口、鐵罩與外露箍帶。
    const x = 8.61 * s;
    b.b(limestone, 0x7a4634, x, 1.32, 2.09, 2.38, 2.34, 1.89);
    b.b(matte, 0x26120b, x, 1.48, 3.06, 1.53, 1.27, 0.19);
    b.b(metal, iron, x, 2.61, 2.02, 2.61, 0.27, 2.32);
    b.add(round, bronze, 0x6a483c, x, 5.74, 2.02, 0.408, 6.31, 0.409);
    for (let j = 0; j < 7; j++) b.add(round, metal, iron, x, 3.02 + j * 0.87, 2.02, 0.47, 0.122, 0.47);
    for (let j = 0; j < 14; j++)
      b.add(
        leaf,
        coal,
        0xff6627,
        x + rand() * 1.26 - 0.63,
        0.98 + rand() * 0.17,
        3.23,
        0.152,
        0.116,
        0.112,
      );
  } else {
    // 厚石側拱與雙層陶器壁龕。
    for (let side of [-1, 1]) {
      const x = 8.52 * side;
      for (let j = 0; j < 15; j++) {
        const a = (j * pi) / 14;
        b.b(
          limestone,
          j % 3 ? 0xd9af81 : 0xbc855e,
          x + 1.15 * cos(a),
          2.78 + 1.15 * sin(a),
          1.42,
          0.48,
          0.29,
          0.61,
          0,
          0,
          a,
        );
      }
      for (let k of [-1, 1]) b.b(limestone, 0xc29873, x + k * 1.16, 1.44, 1.41, 0.44, 2.87, 0.57);
      for (let y of [0.69, 1.67, 2.65]) {
        b.b(wood, timber, x, y, 1.53, 2.06, 0.13, 0.97);
        for (let k = -1; k <= 1; k++)
          b.add(
            vessel,
            matte,
            [0xb56634, 0x497478, 0xe2b58a][k + 1],
            x + k * 0.58,
            y + 0.074,
            1.64,
            0.94,
            0.85 + 0.26 * rand(),
            0.94,
          );
      }
    }
  }
}
const coal = new T.MeshBasicMaterial({ color: new T.Color(2.7, 0.74, 0.21) });
const vessel = new T.LatheGeometry(
  [
    [0, 0],
    [0.11, 0],
    [0.185, 0.099],
    [0.22, 0.24],
    [0.199, 0.36],
    [0.112, 0.445],
    [0.082, 0.5],
    [0.094, 0.554],
    [0.112, 0.567],
    [0.107, 0.591],
    [0.064, 0.586],
    [0.06, 0.443],
  ].map((p) => new T.Vector2(...p)),
  18,
);
// 不同鋪面各有檐口落水管、舊銅箍和零星補石，位置跟隨地塊種子。
function repairs(b, q) {
  const rng = random(q.j * 541 + q.kind * 283 + q.i * 73 + q.s + 84);
  const s = rng() > 0.5 ? 1 : -1,
    x = s * (8.56 + rng() * 0.59),
    z = 0.46;
  b.add(round, bronze, 0x795238, x, 4.77, z, 0.093, 8.63, 0.093);
  b.add(round, bronze, 0x776046, x, 0.36, z + 0.19, 0.102, 0.53, 0.102, 0, -0.86);
  for (let n = 0; n < 6; n++) {
    const y = 0.71 + 1.57 * n;
    b.add(round, metal, iron, x, y, z, 0.122, 0.12, 0.122);
    for (let k of [-1, 1]) {
      b.b(bronze, 0x684632, x + k * 0.126, y, 0.315, 0.182, 0.117, 0.17);
      b.add(ball, metal, 0xb29356, x + k * 0.173, y, 0.421, 0.032, 0.032, 0.031);
    }
  }
  for (let j = 0; j < 7; j++) {
    const u = s * (6.04 + 2.34 * rng()),
      h = 0.072 + rng() * 0.21;
    b.b(
      limestone,
      [0xa48159, 0xab9c7e, 0x80654a][j % 3],
      u,
      h,
      0.36 + rng() * 0.076,
      0.34 + rng() * 0.31,
      h * 1.86,
      0.175,
      0,
      0.015,
      rng() * 0.09,
    );
  }
}
function display(b, q) {
  const rng = random(506 + q.kind + q.j * 331);
  const t = q.kind;
  for (let s of [-1, 1]) {
    const x = 5.33 * s,
      z = 3.31;
    b.b(wood, 0x713721, x, 0.74, z, 3.55, 0.69, 1.23);
    for (let j = -6; j <= 6; j++)
      b.b(wood, j % 2 ? 0xac713d : 0x965325, x + j * 0.265, 0.73, z + 0.625, 0.24, 0.88, 0.075);
    for (let y of [0.2, 1.15]) b.b(bronze, brass, x, y, z + 0.661, 3.64, 0.127, 0.11);
    b.b(wood, 0xd39a5b, x, 1.18, z, 3.7, 0.15, 1.41);
    for (let j = 0; j < 6; j++) {
      const u = x + (j - 2.5) * 0.56 + 0.049 * (rng() - 0.5),
        h = 0.39 + rng() * 0.62;
      const hue = [q.color, 0xbd572c, 0xfaba55, 0x9ca651, 0x6ba1a1, 0xeacca0][j];
      if (t === 3) {
        if (j % 2) continue;
        const X = u + 0.28,
          R = 0.386 + 0.061 * sin(j + q.j),
          Y = 1.45 + R;
        b.b(wood, 0x563a24, X, 1.354, z, 0.91, 0.22, 0.61);
        b.add(round, bronze, brass, X, Y, z, R, 0.34, R, 0, pi / 2);
        b.add(round, matte, 0xe2c98e, X, Y, z + 0.181, R * 0.87, 0.046, R * 0.87, 0, pi / 2);
        for (let n = 0; n < 12; n++) {
          const a = (n * pi) / 6;
          b.b(
            metal,
            iron,
            X + R * 0.74 * sin(a),
            Y + R * 0.74 * cos(a),
            z + 0.218,
            0.021,
            0.061,
            0.025,
            0,
            0,
            -a,
          );
        }
        for (const a of [1.31 + j, 0.49 + j * 2])
          b.b(
            metal,
            iron,
            X + 0.118 * sin(a),
            Y + 0.118 * cos(a),
            z + 0.23,
            0.021,
            0.244,
            0.035,
            0,
            0,
            -a,
          );
      } else if ([7, 10].includes(t)) {
        if (j % 3 !== 0) continue;
        const w = u + 0.57;
        for (let k = 0; k < 3; k++)
          b.add(ring, wood, t === 7 ? 0xb68e5b : 0x874f2c, w, 1.94, z + k * 0.153, 0.69, 0.69, 0.69);
        if (t === 10)
          for (let k = 0; k < 7; k++)
            b.b(wood, 0xb07441, w, 1.94, z, 0.066, 1.34, 0.057, 0, 0, (k * pi) / 7);
        b.add(round, bronze, brass, w, 1.94, z + 0.28, 0.114, 0.34, 0.114, 0, pi / 2);
      } else if ([6, 9, 12, 14].includes(t)) {
        for (let k = 0; k < 1 + ((j + q.j) % 3); k++) {
          b.add(
            round,
            t === 12 ? wood : matte,
            t === 12 ? 0xad6c38 : hue,
            u,
            1.44 + k * 0.354,
            z,
            0.178,
            1.11,
            0.178,
            0,
            pi / 2,
          );
          b.add(round, wood, 0x59371e, u, 1.44 + k * 0.354, z + 0.57, 0.071, 0.055, 0.071, 0, pi / 2);
        }
      } else if ([0, 2, 4, 11, 13, 16, 17, 19, 20, 23].includes(t)) {
        const m = t < 5 || t === 17 || t === 19 ? bronze : matte,
          c = t === 0 ? 0xc9d0cf : t === 4 ? gold : t === 23 ? 0x345c36 : hue;
        b.add(vessel, m, c, u, 1.255, z + 0.19 * cos(j * 7), 0.8 + rng() * 0.33, 0.66 + h, 0.89, j);
        b.add(
          ring,
          bronze,
          brass,
          u,
          1.255 + 0.51 * (0.66 + h),
          z + 0.19 * cos(j * 7),
          0.098,
          0.098,
          0.098,
          0,
          pi / 2,
        );
        if (t === 11 || t === 13) lupins(b, u, 1.57 + h * 0.5, z, 0.54);
        if (t === 2 || t === 19) b.add(ring, metal, gold, u, 1.65 + h * 0.64, z, 0.19, 0.22, 0.21);
      } else if (t === 5 || t === 15) {
        b.b(metal, iron, u, 1.89, z, 0.08, 1.3, 0.11, 0, 0, 0.15);
        b.b(metal, 0xcbd0d5, u - 0.13, 2.73, z, t === 5 ? 0.035 : 0.17, 0.77, 0.066, 0, 0, 0.15);
        b.b(bronze, gold, u - 0.088, 2.39, z, 0.33, 0.099, 0.11);
      } else
        for (let k = 0; k < 12; k++) {
          b.add(
            t === 1 || t === 24 ? leaf : ball,
            t === 1 ? metal : matte,
            t === 18 ? 0xffba6b : t === 24 ? 0x988f82 : hue,
            u + (rng() - 0.5) * 0.34,
            1.34 + rng() * 0.31,
            z + rng() - 0.5,
            0.112,
            0.107,
            t === 18 ? 0.32 : 0.121,
            rng(),
          );
        }
    }
  }
}
// 整排店面寫進同一批，只差沿街的位移。逐戶送出時，繪製次數會多出好幾倍。
function shift(b, dx) {
  const add = (geo, mat, color, x, ...rest) => b.add(geo, mat, color, x + dx, ...rest);
  return {
    add,
    b: (...args) => add(box, ...args),
    beam: (mat, color, [x, y, z], [u, v, w], ...rest) => b.beam(mat, color, [x + dx, y, z], [u + dx, v, w], ...rest),
  };
}
export function retail(scene) {
  const axis = group(scene);
  let active = '';
  // both 為真時兩側都換成近景店面，供沿街漫步使用。
  return (n, both = false) => {
    const key = n + (both ? '*' + [...opened].join() : '');
    if (active === key) return;
    active = key;
    axis.visible = n >= 0;
    axis.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.userData.privateGeo) o.geometry.dispose();
      if (o.isMesh && !o.isInstancedMesh && o.material.transparent) {
        o.material.map?.dispose();
        o.material.dispose();
        o.geometry.dispose();
      }
    });
    axis.clear();
    scenery.revision++;
    scenery.veil = null;
    if (n < 0) return;
    const q = shopLots[n],
      { i, s, r } = q;
    axis.rotation.y = -i * step;
    scenery.veil = { a: i * step, side: both ? 0 : s, r };
    for (const side of both ? [s, -s] : [s]) {
      const g = group(axis, (-side * pi) / 2, side * 24, 0, -r),
        row = new Batch();
      for (const lot of shopLots) {
        if (lot.i !== i || Math.abs(lot.r - r) > 50 || lot.s !== side) continue;
        const dx = side * (r - lot.r),
          b = shift(row, dx);
        const house = parcels.find((v) => v.i === i && v.j === lot.j && v.side === side),
          code = house.seed % 379,
          wide = both && opened.has(hollows.get(house.id)?.room);
        hall(b, 0, 0, house.width, house.h, code, lot === q, {
          color: lot.color,
          roof: house.roof,
          plaster: house.wall,
          building: house,
          wide,
        });
        if (wide) openFront(b, house);
        banner(b, lot);
        if (lot === q || Math.abs(lot.r - r) < 26) {
          sign(g, lot, dx);
          repairs(b, lot);
          guild(b, lot, wide);
          // 敞開的店不在門口擺貨台，貨都在裡面。
          if (!wide) display(b, lot);
          lamp(b, -9.64, 0, 3.94, 0.96);
          for (let k of [-1, 1]) {
            b.b(wood, 0x513223, k * 2.1, 5.5, 1.04, 0.19, 0.18, 2.15);
            b.b(bronze, gold, 0, 5.42 + k * 0.75, 1.96, 4.7, 0.121, 0.14);
            shade(g, dx + k * 5.33, 0.061, 3.31, 4, 2.1);
          }
        }
      }
      row.finish(g);
    }
  };
}
