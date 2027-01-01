import * as T from '../floor-041/three.module.min.js';
export { T };
import { random, shared } from './chance.js';
export { random };
import { inFront } from './front.js';
export const pi = Math.PI,
  tau = pi * 2,
  sin = Math.sin,
  cos = Math.cos;
const rand = shared('kit', 43);
export function canvas(n, paint) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  // 配方要讀回像素。畫布放在記憶體裡，不必排隊等顯示卡。
  const ctx = c.getContext('2d', { willReadFrequently: true });
  paint(ctx, n);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}
// 實例集中到共用池子後座標是全場的。轉回所屬建築的方向，紋理排列才不變。
export const unframe = `{
        float turn=frame.w-1.,co=cos(turn),si=sin(turn);
        p-=frame.xyz;
        p.xz=vec2(co*p.x-si*p.z,si*p.x+co*p.z);
        n.xz=vec2(co*n.x-si*n.z,si*n.x+co*n.z);
      }`;
export function surface(type, size, metalness = 0, roughness = 0.82) {
  const map = canvas(512, (c, n) => {
    c.fillStyle = '#62574e';
    c.fillRect(0, 0, n, n);
    const h = type === 'wood' ? 64 : 32,
      w = type === 'tile' ? 32 : 64;
    for (let y = 0; y < n; y += h)
      for (let x = (((y / h) % 2) * w) / -2; x < n; x += w) {
        const light = 68 + rand() * 28;
        c.fillStyle = 'hsl(32,17%,' + light + '%)';
        c.fillRect(x, y, w - 1, h - 2);
        c.fillStyle = '#fff6';
        c.fillRect(x, y, w - 1, 2);
        if (type === 'tile') {
          c.fillStyle = '#3115';
          c.fillRect(x, y, 6, h);
        }
        if (type === 'wood')
          for (let j = 0; j < 40; j++) {
            c.fillStyle = '#3a201618';
            c.fillRect(x, y + h * rand(), w * rand(), rand() * 3);
          }
      }
    if (type === 'mosaic') {
      c.translate(256, 256);
      for (let i = 0; i < 10; i++) {
        c.rotate(tau / 10);
        c.beginPath();
        c.moveTo(0, 0);
        c.bezierCurveTo(-68, 88, -44, 174, 0, 202);
        c.bezierCurveTo(44, 174, 68, 88, 0, 0);
        c.lineWidth = 5;
        c.strokeStyle = '#895335';
        c.stroke();
        c.fillStyle = i % 2 ? '#9c5234aa' : '#50745faa';
        c.fill();
        c.beginPath();
        c.ellipse(0, 129, 10, 44, 0, 0, tau);
        c.fillStyle = '#eacc92';
        c.fill();
      }
      for (const r of [35, 45, 210, 217, 225]) {
        c.beginPath();
        c.arc(0, 0, r, 0, tau);
        c.stroke();
      }
    }
    const img = c.getImageData(0, 0, n, n);
    for (let j = 0; j < img.data.length; j += 4) {
      const d = rand() * 46 - 23;
      for (let k = 0; k < 3; k++) img.data[j + k] += d;
    }
    c.putImageData(img, 0, 0);
  });
  const mat = new T.MeshStandardMaterial({ map, metalness, roughness, bumpMap: map, bumpScale: 0.14 });
  // 實例縮放後仍用公尺計算磚縫。
  // 尺寸以參數傳入，各種表面共用一份著色器，不必逐種編譯。
  mat.onBeforeCompile = (s) => {
    s.uniforms.tileSpan = { value: size };
    s.vertexShader = 'uniform float tileSpan;attribute vec4 frame;\n' + s.vertexShader.replace(
      '#include <uv_vertex>',
      `
    #include <uv_vertex>
    vec3 p=position;
    vec3 n=normal;
    #ifdef USE_INSTANCING
      p=(instanceMatrix*vec4(p,1.)).xyz;
      n=mat3(instanceMatrix)*n;
      ${unframe}
    #endif
    vec2 uvM=abs(n.y)>max(abs(n.x),abs(n.z))?p.xz:abs(n.x)>abs(n.z)?p.zy:p.xy;
    vMapUv=vBumpMapUv=uvM/tileSpan;`,
    );
  };
  mat.customProgramCacheKey = () => 'floor43-surface';
  mat.userData.framed = true;
  return mat;
}
export const stone = surface('stone', 10),
  road = surface('street', 4),
  tile = surface('tile', 4),
  mosaic = surface('mosaic', 11),
  wood = surface('wood', 5);
export const matte = new T.MeshStandardMaterial(),
  metal = new T.MeshStandardMaterial({ metalness: 0.77, roughness: 0.34 });
export const lit = new T.MeshBasicMaterial(),
  gold = 0xdca55a,
  iron = 0x423839;
export function group(parent, a = 0, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.rotation.y = a;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
export function mesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
export const box = new T.BoxGeometry(),
  round = new T.CylinderGeometry(1, 1, 1, 32),
  post = new T.CylinderGeometry(1, 1, 1, 9),
  leaf = new T.IcosahedronGeometry(1, 0),
  ball = new T.IcosahedronGeometry(1, 1),
  ring = new T.TorusGeometry(1, 0.056, 6, 36),
  cone = new T.ConeGeometry(1, 1, 8);
// 只佔幾個像素時改用的簡單形狀。px 是半徑小於多少像素才換，輪廓差不到半個像素。
export const thrift = new Map();
for (const [geo, plain, px] of [
  [round, new T.CylinderGeometry(1, 1, 1, 12), 11],
  [ring, new T.TorusGeometry(1, 0.056, 4, 16), 18],
  [ball, new T.IcosahedronGeometry(1, 0), 2.6],
]) {
  plain.computeBoundingSphere();
  thrift.set(geo.attributes.position, { geo: plain, px });
}
const dummy = new T.Object3D(),
  tmp = new T.Color();
// 很多批次共用同一個方塊或圓柱。共用幾何時，渲染器每畫一批都要重新設定全部頂點資料，
// 每幀多出數千道指令。各批改用自己的外殼，頂點仍是同一份，設定一次就能一直沿用。
export function alias(geo) {
  const own = new T.BufferGeometry();
  if (!geo.boundingBox) geo.computeBoundingBox();
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  Object.assign(own.attributes, geo.attributes);
  own.index = geo.index;
  own.groups = geo.groups;
  own.boundingBox = geo.boundingBox;
  own.boundingSphere = geo.boundingSphere;
  if (geo.userData.wide) own.userData.wide = true;
  return own;
}
dummy.rotation.order = 'YXZ';
// 一批構件的位置與顏色。全圖要登記二十多萬件，直接寫進連續的數字，不逐件建立物件。
// 算式與 Object3D.updateMatrix 逐項相同，結果一個位元都不差。
class Rows {
  length = 0;
  at = new Float64Array(16 * 8);
  colors = [];
  slot() {
    const from = this.length++ * 16;
    if (from === this.at.length) {
      const wider = new Float64Array(from * 2);
      wider.set(this.at);
      this.at = wider;
    }
    return from;
  }
  place(color, x, y, z, w, h, d, ry, rx, rz) {
    const i = this.slot(),
      e = this.at;
    this.colors.push(color);
    const c1 = Math.cos(rx / 2),
      c2 = Math.cos(ry / 2),
      c3 = Math.cos(rz / 2),
      s1 = Math.sin(rx / 2),
      s2 = Math.sin(ry / 2),
      s3 = Math.sin(rz / 2);
    const qx = s1 * c2 * c3 + c1 * s2 * s3,
      qy = c1 * s2 * c3 - s1 * c2 * s3,
      qz = c1 * c2 * s3 - s1 * s2 * c3,
      qw = c1 * c2 * c3 + s1 * s2 * s3;
    const x2 = qx + qx,
      y2 = qy + qy,
      z2 = qz + qz,
      xx = qx * x2,
      xy = qx * y2,
      xz = qx * z2,
      yy = qy * y2,
      yz = qy * z2,
      zz = qz * z2,
      wx = qw * x2,
      wy = qw * y2,
      wz = qw * z2;
    e[i] = (1 - (yy + zz)) * w;
    e[i + 1] = (xy + wz) * w;
    e[i + 2] = (xz - wy) * w;
    e[i + 4] = (xy - wz) * h;
    e[i + 5] = (1 - (xx + zz)) * h;
    e[i + 6] = (yz + wx) * h;
    e[i + 8] = (xz + wy) * d;
    e[i + 9] = (yz - wx) * d;
    e[i + 10] = (1 - (xx + yy)) * d;
    e[i + 12] = x;
    e[i + 13] = y;
    e[i + 14] = z;
    e[i + 15] = 1;
  }
  push([matrix, color]) {
    const from = this.slot();
    this.at.set(matrix.elements, from);
    this.colors.push(color);
  }
  tone(i) {
    return this.colors[i];
  }
  // 逐件取出的是副本，改了不影響這一批。
  *[Symbol.iterator]() {
    for (let i = 0; i < this.length; i++) yield [new T.Matrix4().fromArray(this.at, i * 16), this.colors[i]];
  }
}
// 同一個色號只換算一次。
const tones = new Map();
function toneOf(color) {
  if (typeof color !== 'number') return tmp.set(color).toArray();
  if (!tones.has(color)) tones.set(color, tmp.set(color).toArray());
  return tones.get(color);
}
export class Batch {
  data = new Map();
  rows(geo, mat) {
    const key = geo.id + '-' + mat.id;
    let set = this.data.get(key);
    if (!set) this.data.set(key, (set = { geo, mat, items: new Rows() }));
    return set.items;
  }
  add(geo, mat, color, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) {
    this.rows(geo, mat).place(color, x, y, z, w, h, d, ry, rx, rz);
  }
  b(mat, color, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) {
    this.rows(box, mat).place(color, x, y, z, w, h, d, ry, rx, rz);
  }
  beam(mat, color, p, q, w, d = w) {
    const a = new T.Vector3(...p),
      b = new T.Vector3(...q);
    dummy.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    const { x, y, z } = dummy.rotation;
    this.b(mat, color, ...a.clone().lerp(b, 0.5).toArray(), w, a.distanceTo(b), d, y, x, z);
  }
  finish(parent, shadow = true) {
    for (const { geo, mat, items } of this.data.values()) {
      const m = new T.InstancedMesh(alias(geo), mat, items.length),
        hues = new Float32Array(items.length * 3);
      m.instanceMatrix.array.set(items.at.subarray(0, items.length * 16));
      for (let i = 0; i < items.length; i++) hues.set(toneOf(items.colors[i]), i * 3);
      m.instanceColor = new T.InstancedBufferAttribute(hues, 3);
      m.receiveShadow = true;
      m.castShadow = shadow && mat !== lit && !mat.userData.glow;
      parent.add(m);
      if (mat.userData.layered) inFront(m);
    }
    this.data.clear();
  }
}
// 金、水、木、火、土的徽記，畫在 180 見方的範圍內。
export const sigils = [
  'M-31 8L-21-14 17-14 30 7 9 17-31 17Z',
  'M0-68 C-11-42-39-17-39 6C-39 42-3 54 21 38C56 14 33-15 16-40ZM-56 42 Q-40 30-21 45T20 46T56 39Q36 38 19 54T-22 54Q-40 43-56 49Z',
  'M-4 6L-18-13L-13 8L-41-9L-15 17Q-54 23-56-7Q-68-27-46-35Q-44-52-26-51Q-3-79 19-55Q36-58 43-37Q64-34 56-13Q67 12 38 17L15 17L41-11L11 10L20-18L5 4L0-35ZM-4 18L-28 0L-9 24L-14 43L-41 57L-10 52L0 61L10 52L40 57L13 42L9 24L30 0L4 18L0-7Z',
  'M-8-69C-1-29-37-24-31 7Q-44 1-43-19C-67 24-37 52-13 58Q-31 39-16 22Q-17 31-10 32Q5 19 6 0C36 31 24 48 13 58Q66 44 42-20Q42-7 29 0Q33-40-8-69Z',
  'M-65 13L-40-24L-28-10L-3-54L21-12L33-31L65 13ZM-26-2L-5-21L9-15L-3-42ZM19 1L33-12L44-4L33-21ZM-61 19L-10 19L-22 33L-43 33ZM-36 40L-13 40L1 22L6 19L61 19L45 33L28 33L17 53L-19 53Z',
];
export function emblem(parent, i, x, y, z, r, floor = false, patinated = false) {
  const tex = canvas(256, (c) => {
    c.translate(128, 128);
    c.scale(1.55, 1.55);
    c.fillStyle = ['#41250e', '#0e2436', '#102e1b', '#37160c', '#321e14'][i];
    c.fillRect(-90, -90, 180, 180);
    c.fillStyle = ['#ffcc56', '#58ccff', '#8bde62', '#ff6930', '#efb072'][i];
    if (!i) c.translate(0, patinated ? -8 : -18);
    if (patinated) {
      c.shadowColor = '#030200';
      c.shadowBlur = 6;
      c.shadowOffsetY = 3;
      if (!i) {
        c.save();
        c.translate(0, 8);
        c.fillStyle = '#ffe6a0';
        c.fill(
          new Path2D(
            'M32-62Q35-39 50-39Q35-36 32-19Q29-36 15-39Q29-42 32-62ZM-31-48Q-30-37-21-35Q-30-33-31-23Q-33-33-41-35Q-33-37-31-48',
          ),
        );
        c.restore();
      }
    }
    if (patinated) {
      const g = c.createLinearGradient(0, -55, 0, 55);
      g.addColorStop(0, ['#ffdc64', '#76e2ff', '#c1f28f', '#ffa448', '#ffd697'][i]);
      g.addColorStop(1, ['#b97922', '#128cd4', '#328441', '#ce3410', '#ab6038'][i]);
      c.fillStyle = g;
    }
    const path = new Path2D(sigils[i]);
    c.fill(path, 'evenodd');
    if (patinated) {
      c.lineWidth = 1.08;
      c.strokeStyle = '#ffdf9c9b';
      c.stroke(path);
      c.shadowColor = 'transparent';
    }
    if (!i) {
      c.translate(-32, 35);
      c.fill(path);
      c.translate(64, 0);
      c.fill(path);
    }
  });
  const g = group(parent, 0, x, y, z);
  if (floor) g.rotation.x = -pi / 2;
  const enamel = patinated
    ? new T.MeshStandardMaterial({
        map: tex,
        roughness: 0.3,
        metalness: 0.28,
        bumpMap: tex,
        bumpScale: 0.18,
      })
    : new T.MeshBasicMaterial({ map: tex });
  mesh(g, new T.CircleGeometry(r, 64), enamel);
  const b = new Batch();
  for (const f of [1, 1.14]) b.add(ring, metal, gold, 0, 0, 0, r * f, r * f, r * f);
  b.add(round, metal, iron, 0, 0, -0.12 * r, r * 1.17, 0.22 * r, r * 1.17, 0, pi / 2);
  b.finish(g, false);
  return enamel;
}
