// 建場景的共用工具（層內共用）：合併形狀、樹枝、畫布貼圖、黑鋼與薄冰的材質、櫻樹、光幕、花燈與晶燈。
// 做法由櫻並木道的場景抽出來，外觀與它一致。所有亂數都由傳入的 rnd 產生，每次載入的場景相同。
import * as THREE from 'three';
import { sin, cos, PI, max, pow, hypot, clamp, mix, round, floor, smooth, hash } from './math.mjs';
import { GL, BLOOM, DUST } from './look.mjs';
import { stones } from './stone.mjs';
import { tile, tiled } from './tile.mjs';
import { NOISE, SKIN, uN2 } from './noise.mjs';
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const at = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) =>
  new THREE.Matrix4().compose(
    V(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    typeof s === 'number' ? V(s, s, s) : s,
  );

// 合併多個形狀成一個，只要一次繪製。list：[{ g, m?（位置矩陣）, c?（頂點色；沒給就用形狀自己的 color） }]
export function merge(list) {
  const P = [],
    N = [],
    T = [],
    C = [],
    I = [],
    tint = list.some(e => e.c || e.g.attributes.color),
    col = new THREE.Color();
  let o = 0;
  for (const { g, m, c } of list) {
    if (m) g.applyMatrix4(m);
    const p = g.attributes.position,
      n = g.attributes.normal,
      t = g.attributes.uv,
      own = c ? null : g.attributes.color;
    if (tint) col.set(c || '#ffffff');
    for (let i = 0; i < p.count; i++) {
      P.push(p.getX(i), p.getY(i), p.getZ(i));
      N.push(n.getX(i), n.getY(i), n.getZ(i));
      T.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0);
      if (own) C.push(own.getX(i), own.getY(i), own.getZ(i));
      else if (tint) C.push(col.r, col.g, col.b);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + o);
    else for (let i = 0; i < p.count; i++) I.push(i + o);
    o += p.count;
    g.dispose();
  }
  const g = new THREE.BufferGeometry(),
    f = (a, k) => new THREE.Float32BufferAttribute(a, k);
  g.setAttribute('position', f(P, 3));
  g.setAttribute('normal', f(N, 3));
  g.setAttribute('uv', f(T, 2));
  if (tint) g.setAttribute('color', f(C, 3));
  g.setIndex(I);
  return g;
}
// 收集方塊、圓柱、尖塔，最後一次合併。座標是底部中心
export function kit() {
  const list = [],
    add = (g, x, y, z, ry = 0, rz = 0, c) => {
      list.push({ g, m: at(x, y, z, 0, ry, rz), c });
      return k;
    };
  const k = {
    list,
    box: (w, h, d, x, y, z, ry = 0, rz = 0, c) => add(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), x, y, z, ry, rz, c),
    tube: (r0, r1, h, x, y, z, n = 8, c) =>
      add(new THREE.CylinderGeometry(r1, r0, h, n).translate(0, h / 2, 0), x, y, z, 0, 0, c),
    spire: (r, h, x, y, z, n = 4, c) =>
      add(new THREE.ConeGeometry(r, h, n).translate(0, h / 2, 0), x, y, z, n === 4 ? PI / 4 : 0, 0, c),
    // 尖拱：兩段弧在頂端相接，黑鋼大教堂的窗框、門框、拱廊都用它
    arch(w, h, t, d, x, y, z, ry = 0, c) {
      const s = new THREE.Shape(),
        a = w / 2,
        r = h - a * 1.5;
      s.moveTo(-a, 0);
      s.lineTo(-a, r);
      s.quadraticCurveTo(-a, r + a * 0.95, 0, h);
      s.quadraticCurveTo(a, r + a * 0.95, a, r);
      s.lineTo(a, 0);
      const b = a - t,
        i = new THREE.Path();
      i.moveTo(-b, 0);
      i.lineTo(-b, r);
      i.quadraticCurveTo(-b, r + b * 0.95, 0, h - t * 1.5);
      i.quadraticCurveTo(b, r + b * 0.95, b, r);
      i.lineTo(b, 0);
      s.lineTo(b, 0);
      s.lineTo(b, r);
      s.quadraticCurveTo(b, r + b * 0.95, 0, h - t * 1.5);
      s.quadraticCurveTo(-b, r + b * 0.95, -b, r);
      s.lineTo(-b, 0);
      return add(
        new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -d / 2),
        x,
        y,
        z,
        ry,
        0,
        c,
      );
    },
    mesh: (material, name) => {
      const o = new THREE.Mesh(merge(list), material);
      o.name = name || '';
      return o;
    },
  };
  return k;
}
export function limb(pts, r0, r1, seg, sides, seed) {
  // 樹幹與樹枝：沿曲線由粗變細，表面有瘤
  const c = new THREE.CatmullRomCurve3(pts),
    g = new THREE.TubeGeometry(c, seg, 1, sides, false),
    p = g.attributes.position;
  for (let i = 0, n = 0; i <= seg; i++) {
    const q = c.getPointAt(i / seg),
      r = mix(r0, r1, pow(i / seg, 0.7));
    for (let j = 0; j <= sides; j++, n++) {
      const a = (j / sides) * PI * 2,
        k = r * (1 + 0.14 * sin(a * 2 + i * 0.8 + seed) + 0.09 * sin(a * 3 - i + seed * 2));
      p.setXYZ(n, q.x + (p.getX(n) - q.x) * k, q.y + (p.getY(n) - q.y) * k, q.z + (p.getZ(n) - q.z) * k);
    }
  }
  g.computeVertexNormals();
  return g;
}
// 一朵五瓣櫻：每瓣兩個三角形，瓣尖往內收
export function flower(r) {
  const P = [0, 0, 0],
    N = [0, 0, 1],
    I = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2;
    for (const [b, k, z] of [
      [-0.52, 0.74, 0.2],
      [-0.16, 1, 0.34],
      [0, 0.88, 0.28],
      [0.16, 1, 0.34],
      [0.52, 0.74, 0.2],
    ]) {
      P.push(cos(a + b) * r * k, sin(a + b) * r * k, z * r);
      N.push(cos(a) * 0.3, sin(a) * 0.3, 0.95);
    }
    const o = 1 + i * 5;
    I.push(0, o, o + 1, 0, o + 1, o + 2, 0, o + 2, o + 3, 0, o + 3, o + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setIndex(I);
  return g;
}
export function canvas(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
export function instances(g, m, list, name) {
  const o = new THREE.InstancedMesh(g, m, list.length);
  list.forEach((x, i) => o.setMatrixAt(i, x));
  o.computeBoundingSphere();
  o.name = name || '';
  return o;
}

export { NOISE, uN2, tiled };

// 擋在鏡頭和主角中間的東西用細點透掉。在視角座標裡算，實例化的樹也適用。uFocus 是主角的位置，離地 1.05 公尺。
// 離地不到 60 公分的東西擋不到人，不透：轉移門台階上的小石齒原本會變成一塊網點
// limbs：離樹根多高以上算枝條。貼近鏡頭的花會淡掉（bloomMaterial，1.6～4.6 公尺），枝條沒有跟著淡的話，像憑空伸出來的鐵條
const seeThroughAt =
  uFocus =>
  (m, limbs = 0) => {
    const old = m.onBeforeCompile,
      key = m.customProgramCacheKey?.() ?? '';
    m.onBeforeCompile = (q, r) => {
      old?.call(m, q, r);
      q.uniforms.uFocus = uFocus;
      q.vertexShader = q.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vSee; ${limbs ? 'varying float vLimb;' : ''}`)
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>\nvSee = mvPosition.xyz; ${limbs ? `vLimb = smoothstep(${limbs.toFixed(2)}, ${(limbs + 0.5).toFixed(2)}, position.y);` : ''}`,
        );
      q.fragmentShader = q.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vSee; uniform vec3 uFocus; ${limbs ? 'varying float vLimb;' : ''}`,
        )
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
    ${limbs ? 'if (vLimb * smoothstep(5., 2.4, length(vSee)) > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard;' : ''}
    { vec3 f = (viewMatrix * vec4(uFocus, 1.)).xyz; float k = dot(vSee, f) / dot(f, f), d = length(vSee - f * k); if (k > 0. && k < .94 && dot(vSee - f, viewMatrix[1].xyz) > -.45 && smoothstep(1.5, .75, d / mix(.55, 1.15, k)) > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard; }`,
        );
    };
    m.customProgramCacheKey = () => key + 'see' + (limbs || '');
    return m;
  };

// 一張地圖一份：共用的時間與亮度，加上各種材質
export function materials({ env }) {
  const uT = { value: 0 },
    uDim = { value: 1 },
    uFocus = { value: V(0, 1, 0) };
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...o });
  // 實例化的東西也要算進位置，所以世界座標在這裡自己乘
  const world = q => {
    q.uniforms.uT = uT;
    q.uniforms.uN2 = uN2;
    q.uniforms.uDim = uDim;
    q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
    #ifdef USE_INSTANCING
      vW = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz;
    #else
      vW = (modelMatrix * vec4(position, 1.)).xyz;
    #endif`,
    );
    q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDim; ' + NOISE);
  };
  // skin：依世界座標貼的圖（stone.mjs 的名字）。code 裡用 skin(座標 ÷ 公尺, 法線) 取色
  const emit = (m, code, tag, skin = null) => {
    m.onBeforeCompile = q => {
      world(q);
      if (skin) {
        q.uniforms.uSkin = { value: skin };
        q.fragmentShader = q.fragmentShader.replace(
          '#include <normal_pars_fragment>',
          '#include <normal_pars_fragment>\n' + SKIN,
        );
      }
      q.fragmentShader = q.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + code);
    };
    m.customProgramCacheKey = () => tag;
    return m;
  };
  const seeThrough = seeThroughAt(uFocus);
  // 黑鋼：霧黑；上緣積霜，側緣映著極光
  // skin：換成有鉚釘的鋼板（或別的圖），size 是一張圖幾公尺
  const black = ({ skin = null, size = 6, light = 0.62, ...o } = {}) => {
    const map = skin && tile(skin),
      dress = map
        ? `vec3 sk = skin(vW / ${size.toFixed(1)}, wn); diffuseColor.rgb = sk * ${light.toFixed(2)}; normal = dent(normal, dot(sk, vec3(.4)), .16); wn = inverseTransformDirection(normal, viewMatrix);`
        : '';
    return emit(
      std(map ? '#ffffff' : '#262b35', { roughness: 0.78, metalness: 0.55, envMap: env, envMapIntensity: 1, ...o }),
      `{ vec3 wn = inverseTransformDirection(normal, viewMatrix), v = normalize(cameraPosition - vW); ${dress} float rim = pow(1. - abs(dot(wn, v)), 2.5), up = smoothstep(.6, 1., wn.y), fr = n2(vW.xz * 3. + vW.y * 2.) * .6 + n2(vW.xz * 9. + vW.y * 7.) * .4;
    diffuseColor.rgb = mix(diffuseColor.rgb, ${GL.frost} * .72, smoothstep(.3, .62, fr) * (up * .72 + .03)); totalEmissiveRadiance += mix(${GL.rimA}, ${GL.rimB}, n2(vW.xz * .13 + uT * .05)) * (rim * .42 + abs(wn.x) * .05 + up * .06); }`,
      'w-black' + (map ? skin + size + light : ''),
      map,
    );
  };
  // 泥土與岩面：遠近兩種大小疊起來，看不出重複；大塊的明暗由雜訊給
  // first：最前面先跑的一段，挖洞用（要另外給 tag）
  // glow：Blender 算好的燈光照在地上的樣子 { map, box: [x0, z0, 寬, 長], k: 天光・冷光・花燈各乘多少, cold: 冷光的顏色 }。只有北大街那一段有，路面和路邊的地都用
  const LAMPS = ({ cold }, shift = '') =>
    `{ vec2 q = (vW.xz ${shift} - uRoadBox.xy) / uRoadBox.zw; if (q.x > 0. && q.y > 0. && q.x < 1. && q.y < 1.) { vec3 li = textureLod(uRoadLit, q, 0.).rgb; li *= li; vec3 c = diffuseColor.rgb; diffuseColor.rgb *= mix(1., li.r * uRoad.x, smoothstep(0., .04, min(q.y, 1. - q.y))); totalEmissiveRadiance += c * (${cold} * li.g * 2. * uRoad.y + vec3(1.25, .36, .66) * li.b * uRoad.z); } }`;
  const lamplit = (m, { map, box, k }) => {
    const old = m.onBeforeCompile;
    m.onBeforeCompile = (q, r) => {
      old.call(m, q, r);
      Object.assign(q.uniforms, { uRoadLit: { value: map }, uRoadBox: { value: new THREE.Vector4(...box) }, uRoad: k });
      q.fragmentShader = q.fragmentShader.replace(
        '#include <common>',
        '#include <common>\nuniform sampler2D uRoadLit; uniform vec4 uRoadBox, uRoad;',
      );
    };
    return m;
  };
  // 街上的擺設：顏色在頂點上（或給 map），和腳下的地面吃同一份光圖
  // snow：藍色 2 的頂點是地上的雪、3 是架高的雪（scene/street-props.mjs 的 heap），顏色照地上的霜，邊緣散開
  // 椅子這類東西會擋住自己腳下的光，連同上面的雪都往街心挪半公尺去取；燈在上面，朝上的面亮、側面暗
  const prop = ({ glow = null, map = null, snow = false, code = '', tag = '', ...o } = {}) => {
    const m = emit(
      std('#ffffff', { vertexColors: !map, map, ...o }),
      `${
        snow
          ? `if (vColor.b > 1.5) { vec2 p = vW.xz * 5. + vW.y * 3., e = vec2(.1, 0.); float h0 = n2(p) + .5 * n2(p * 2.7), grain = n2(vW.xz * 11.) * .6 + n2(vW.xz * 31.) * .4;
if (vColor.r < .05 + .3 * grain + .7 * max(0., n2(vW.xz * 2.9) - .4)) discard;
vec2 g = vec2(n2(p + e) + .5 * n2((p + e) * 2.7), n2(p + e.yx) + .5 * n2((p + e.yx) * 2.7)) - h0; normal = normalize(normal - mat3(viewMatrix) * vec3(g.x, 0., g.y) * 1.6);
diffuseColor.rgb = ${GL.frost} * mix(.2, .5, smoothstep(.1, .8, vColor.r)) * mix(.78, 1.12, grain); }`
          : ''
      } ${code} ${glow ? LAMPS(glow, snow ? '- vec2(sign(vW.x) * .55 * step(.6, abs(vColor.b - 2.)), 0.)' : '') : ''} ${snow ? 'if (vColor.b < 1.5) totalEmissiveRadiance *= mix(.16, .62, clamp(inverseTransformDirection(normal, viewMatrix).y, 0., 1.));' : ''}`,
      'w-prop' + (snow ? 'S' : '') + tag + (glow ? 'G' + glow.cold : ''),
    );
    return glow ? lamplit(m, glow) : m;
  };
  const soil = (skin, { color = '#141a30', size = 7, light = 0.22, first = '', tag = '', glow = null, ...o } = {}) => {
    const map = tile(skin);
    if (!map) return emit(std(color, { roughness: 1, ...o }), first, 'w-soil' + tag);
    const m = emit(
      std('#ffffff', { roughness: 1, ...o }),
      `${first} { vec3 wn = inverseTransformDirection(normal, viewMatrix), a = skin(vW / ${size.toFixed(1)}, wn), b = skin(vW / ${(size * 4.3).toFixed(1)} + .37, wn); float far = smoothstep(18., 80., length(cameraPosition - vW)), lay = n2(vW.xz * .045) * .6 + n2(vW.xz * .19 + 7.) * .4;
      diffuseColor.rgb = mix(a, b, .25 + .6 * far) * mix(.42, 1.25, smoothstep(.28, .72, lay)) * ${light.toFixed(3)}; normal = dent(normal, dot(a, vec3(.4)) * (1. - far), .05); } ${glow ? LAMPS(glow) : ''}`,
      'w-soil' + skin + size + light + tag + (glow ? 'G' + glow.cold : ''),
      map,
    );
    return glow ? lamplit(m, glow) : m;
  };
  // 路面的薄冰映出往北流的極光。細的亮線（1.1）與整體（.42）是層主 2026-12-25 選的：原本 2.6 與 .55，有人實玩說眩光、看不清路
  // 霜：大片大片的由雜訊決定，邊緣照霜花的圖散成羽毛（沒有載到圖就是原本模糊的一片）
  const ice = (map, { glow = null, ...o } = {}) => {
    const rime = tile('rime');
    const m = emit(
      std('#ffffff', { map, roughness: 0.82, metalness: 0.15, envMap: env, envMapIntensity: 0.3, ...o }),
      `{ diffuseColor.rgb *= mix(.66, 1.2, n2(vW.xz * .13)); ${
        rime
          ? `float lay = smoothstep(.4, .82, n2(vW.xz * .42) * .6 + n2(vW.xz * 1.7) * .4), fern = texture2D(uSkin, vW.xz / .82).r, fr = smoothstep(.2, .86, lay + (fern - .5) * .62 * lay); diffuseColor.rgb = mix(diffuseColor.rgb, ${GL.frost} * mix(.3, .52, fern), fr * .62);`
          : `diffuseColor.rgb = mix(diffuseColor.rgb, ${GL.frost} * .5, smoothstep(.56, .78, n2(vW.xz * .42) * .6 + n2(vW.xz * 1.7) * .4) * .55);`
      } }
    ${glow ? LAMPS(glow) : ''}
    { float a = smoothstep(.4, .62, n2(vW.xz * vec2(.5, .3)) * .55 + n2(vW.xz * 1.9) * .3 + n2(vW.xz * 6.) * .15), q0 = vW.x + sin(vW.z * .08 + uT * .12) * .7, s = pow(n2(vec2(q0 * 1.3, vW.z * .045 - uT * .05)), 2.) * .9 + pow(n2(vec2(q0 * 7., vW.z * .06 + uT * .07)), 4.) * 1.1;
    vec3 v = normalize(cameraPosition - vW); float f = pow(1. - clamp(v.y, 0., 1.), 2.2); totalEmissiveRadiance += mix(${GL.cool}, ${GL.deep}, n2(vW.xz * vec2(.2, .03) + uT * .03)) * a * s * (.12 + f * .8) * .42 * uDim; }`,
      'w-ice' + (rime ? 'R' : '') + (glow ? 'G' + glow.cold : ''),
      rime,
    );
    return glow ? lamplit(m, glow) : m;
  };
  return { uT, uDim, uFocus, std, world, emit, seeThrough, black, soil, ice, prop };
}

// 街石：用圖的話一塊大約半公尺；沒有載到就用下面程式畫的黑鋼石板。UV 一格寬 11、長 14 公尺（各場景的 quad 照這個算）
export function paving(rnd) {
  const { street } = stones();
  if (!street) return slabMap(rnd);
  const t = new THREE.Texture(street);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(11 / 3.7, 14 / 3.7);
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
// 黑鋼石板路：接縫、鉚釘、刮痕、縫裡積的花瓣
const slabMap = rnd =>
  canvas(512, 1024, (g, w, h) => {
    const rr = (a, b) => a + rnd() * (b - a);
    g.fillStyle = '#05070b';
    g.fillRect(0, 0, w, h);
    for (let y = 0, n = 0; y < h; y += 128, n++)
      for (let x = n % 2 ? -128 : 0; x < w; x += 256) {
        const v = rr(20, 31) | 0;
        g.fillStyle = `rgb(${v},${v + 3},${v + 8})`;
        g.fillRect(x + 3, y + 3, 250, 122);
        g.strokeStyle = 'rgba(120,140,165,.28)';
        g.lineWidth = 2;
        g.strokeRect(x + 6, y + 6, 244, 116);
        g.fillStyle = 'rgba(130,150,175,.5)';
        for (const [a, b] of [
          [16, 16],
          [240, 16],
          [16, 112],
          [240, 112],
          [128, 16],
          [128, 112],
        ]) {
          g.beginPath();
          g.arc(x + a, y + b, 3.6, 0, 7);
          g.fill();
        }
      }
    for (let i = 0; i < 420; i++) {
      g.strokeStyle = `rgba(150,170,195,${rr(0.04, 0.16)})`;
      g.lineWidth = 1;
      const x = rr(0, w),
        y = rr(0, h);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + rr(-14, 14), y + rr(-40, 40));
      g.stroke();
    }
    for (let i = 0; i < 900; i++) {
      const e = pow(rnd(), 2.4) * 0.5,
        x = (rnd() < 0.5 ? e : 1 - e) * w;
      g.fillStyle = rnd() < 0.6 ? `rgba(196,158,174,${rr(0.2, 0.6)})` : `rgba(206,218,230,${rr(0.12, 0.4)})`;
      g.beginPath();
      g.ellipse(x, rr(0, h), rr(1.5, 4.5), rr(1, 2.6), rr(0, 3), 0, 7);
      g.fill();
    }
  });

// 櫻樹的樹皮。rnd 由地圖給，同一張地圖每次載入都長得一樣
// around、along：繞一圈、沿著長度各鋪幾次。圖和其他用樹皮的地方共用一份，顯示卡只存一次
export function barkMap(rnd, around = 1, along = 2) {
  const rr = (a, b) => a + rnd() * (b - a);
  // 圖載不到才用畫的；亂數照樣抽，樹的位置才不會變
  const bark = canvas(128, 256, (g, w, h) => {
    g.fillStyle = '#4a4650';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 300; i++) {
      const v = rr(34, 96) | 0;
      g.fillStyle = `rgba(${v},${v - 3},${v + 5},.5)`;
      g.fillRect(rr(0, w), rr(0, h), rr(6, 34), rr(1, 3));
    }
  });
  bark.repeat.set(2, 3);
  if (!stones().bark) return bark;
  bark.dispose();
  const t = tile('bark').clone();
  // 樹幹的 UV：橫的是沿著長度，直的是繞一圈
  t.rotation = PI / 2;
  t.repeat.set(around, along);
  return t;
}
// 一叢花：畫一次，樹上每一片都用它
// tone：花的配色，預設是全層的淡紫粉；庭門用結霜的藍白（scene/court-gate.mjs）
export function bloomMaterial(rnd, tone = BLOOM) {
  const rr = (a, b) => a + rnd() * (b - a),
    lump = Array.from({ length: 9 }, () => [rr(62, 194), rr(62, 194), rr(22, 50)]),
    // 有圖的時候用不到，但亂數照樣要用掉這麼多個：後面的樹與燈都接著同一串亂數擺，少用了，整張地圖都會移位
    dots = Array.from({ length: 230 }, (_, i) => {
      const l = lump[i % 9],
        a = rr(0, 6.3),
        r = pow(rnd(), 0.7) * l[2],
        t = clamp(rnd() * 0.7 + 0.3 - (l[1] - 128) / 300);
      return [l[0] + cos(a) * r, l[1] + sin(a) * r, rr(0, 6.3), t];
    }),
    painted = tile('blossom'),
    map =
      painted ??
      canvas(256, 256, g => {
        for (const [x, y, turn, t] of dots) {
          g.save();
          g.translate(x, y);
          g.rotate(turn);
          g.fillStyle = `rgb(${[0, 1, 2].map(k => mix(tone.low[k], tone.top[k], t) | 0)})`;
          for (let k = 0; k < 5; k++) {
            g.rotate((PI * 2) / 5);
            g.beginPath();
            g.ellipse(0, -4.6, 3, 5, 0, 0, 7);
            g.fill();
          }
          g.restore();
        }
      });
  const m = new THREE.MeshStandardMaterial({
      map,
      alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1, emissive: tone.glow, emissiveIntensity: 0.62,
    }),
    ink = c => ({ value: new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace) });
  // 圖是四格花團（tools/land-tex/bloom.py），一片花挑哪一格看它的位置，十字的兩面各用一格。
  // 顏色照 look.mjs 的深淺兩色重新上，只留一點圖自己的（花心的紅、花藥的黃）：粉的與結霜的才能共用一張圖。
  // 每一片花自己的深淺（shadeBlooms）連微光一起算，不然夜裡只剩一種粉。
  // 貼近鏡頭的花縮小到消失：一片有兩公尺大，擋在眼前只看得到一塊平板，也白畫很多像素
  m.onBeforeCompile = q => {
    Object.assign(q.uniforms, { uLow: ink(tone.low), uTop: ink(tone.top), uOwn: { value: tone.own ?? 0 } });
    q.vertexShader = q.vertexShader
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n#ifdef USE_INSTANCING\n transformed *= smoothstep(1.6, 4.6, distance(cameraPosition, (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz));\n#endif',
      )
      .replace(
        '#include <uv_vertex>',
        !painted
          ? '#include <uv_vertex>'
          : `#include <uv_vertex>
    #ifdef USE_INSTANCING
      { vec3 o = instanceMatrix[3].xyz; float pick = floor(fract(sin(dot(o, vec3(12.99, 3.71, 78.23))) * 43758.5) * 4.) + step(abs(position.x), .001); vMapUv = (uv + mod(floor(vec2(pick, pick * .5)), 2.)) * .5; }
    #endif`,
      );
    q.fragmentShader = q.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uLow, uTop; uniform float uOwn;')
      .replace(
        '#include <map_fragment>',
        painted
          ? `vec4 leaf = texture2D(map, vMapUv);
    // 縮小的時候，透明的邊會越平均越淡，遠處的花就變稀：照縮了幾階補回來
    { vec2 d = fwidth(vMapUv) * 1024.; leaf.a *= 1. + max(0., log2(max(d.x, d.y))) * .24; }
    // 幾乎側對著鏡頭的那一面只剩一條拉長的色塊，像木板：不畫。另一面和它垂直，剛好正對著
    { vec3 n = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); leaf.a *= smoothstep(.1, .46, abs(dot(n, normalize(vViewPosition)))); }
    leaf.rgb = mix(mix(uLow, uTop, smoothstep(.05, .72, dot(leaf.rgb, vec3(.3, .5, .2)))), leaf.rgb, uOwn); diffuseColor *= leaf;`
          : 'vec4 leaf = texture2D(map, vMapUv); diffuseColor *= leaf;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance *= leaf.rgb;\n#ifdef USE_INSTANCING_COLOR\n totalEmissiveRadiance *= vColor;\n#endif',
      );
  };
  m.customProgramCacheKey = () => 'bloom' + (painted ? 'P' : '');
  return m;
}
export function shadeBlooms(mesh, list, of, tone = BLOOM) {
  const c = new THREE.Color(),
    [a, b] = tone.shade;
  list.forEach((m, i) => {
    const t = clamp(of(m) + (hash(m.elements[12] * 3.1, m.elements[14] * 2.3) - 0.5) * 0.42),
      k = t * t * (3 - 2 * t);
    mesh.setColorAt(i, c.setRGB(mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)));
  });
  mesh.instanceColor.needsUpdate = true;
}
// 櫻樹的樹形（層主的參考圖）：主幹扭著往上長，枝條平平伸出去，花一層一層像雲。reach：往 +x 那一側多伸多遠，並木道用來遮住路
export function treeShapes({ rnd, kinds, reach = 0, low = false }) {
  // 手機：樹枝一圈少幾邊、少分幾段；位置與粗細都不變。far：遠看用的，只留主幹和大枝（core/cull.mjs 照距離換）
  let far = null;
  const rr = (a, b) => a + rnd() * (b - a),
    bough = (pts, r0, r1, seg, sides, seed) => {
      if (r0 > 0.1 && pts[0].y > -0.4 && !(r0 === 0.2 && r1 === 0.05))
        far.push({ g: limb(pts, r0, r1, r0 > 0.3 ? 5 : 3, r0 > 0.3 ? 4 : 3, seed) });
      return limb(pts, r0, r1, low ? max(2, round(seg * 0.65)) : seg, low ? max(3, round(sides * 0.62)) : sides, seed);
    };
  return Array.from({ length: kinds }, (_, n) => {
    far = [];
    const list = [],
      tips = [],
      // 並木道的枝條會伸到路中央，要抬高才看得到前面
      h = reach ? rr(3.7, 4.4) : rr(2.7, 3.4),
      lean = reach ? rr(0.5, 1.1) : rr(0.7, 1.3) * (n % 2 ? 1 : -1),
      top = V(lean, h, rr(-0.3, 0.3)),
      side = rr(-0.35, 0.35);
    list.push({
      g: bough(
        [
          V(0, -0.35, 0),
          V(-lean * 0.5, h * 0.26, side),
          V(-lean * 0.12, h * 0.52, -side),
          V(lean * 0.72, h * 0.8, side * 0.5),
          top,
        ],
        rr(0.5, 0.62),
        0.26,
        16,
        9,
        n,
      ),
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2 + n + rr(-0.25, 0.25);
      list.push({
        g: bough(
          [
            V(cos(a) * 0.18, 0.62, sin(a) * 0.18),
            V(cos(a) * 0.62, 0.2, sin(a) * 0.62),
            V(cos(a + 0.4) * 1.35, -0.14, sin(a + 0.4) * 1.35),
          ],
          0.2,
          0.05,
          5,
          5,
          i + n,
        ),
      });
    }
    // [幾枝、離分岔多高、伸多遠]
    let k = 0;
    for (const [many, up, far] of [
      [4, reach ? 0.9 : 0.35, 3.9],
      [3, 1.5, 3],
      [2, 2.6, 1.5],
    ])
      for (let i = 0; i < many; i++, k++) {
        const a = (i / many) * PI * 2 + up * 1.7 + n * 0.9 + rr(-0.3, 0.3),
          len = far * rr(0.88, 1.14) + max(0, cos(a)) * reach,
          y = h + up + rr(-0.15, 0.25),
          m = V(top.x + cos(a + 0.35) * len * 0.42, mix(h, y, 0.8) + 0.18, top.z + sin(a + 0.35) * len * 0.42),
          e = V(top.x + cos(a) * len, y + rr(-0.1, 0.3), top.z + sin(a) * len);
        list.push({
          g: bough([top, V(mix(top.x, m.x, 0.5), mix(h, m.y, 0.65), mix(top.z, m.z, 0.5)), m, e], 0.2, 0.012, 9, 5, k + n),
        });
        tips.push(m, e, m.clone().lerp(e, 0.5));
        for (let j = 0; j < 2; j++) {
          const b = a + (j ? 1 : -1) * rr(0.5, 1),
            l = rr(0.9, 1.7),
            f = m.clone().lerp(e, 0.35 + 0.3 * j),
            q = V(f.x + cos(b) * l, f.y + rr(0.1, 0.45), f.z + sin(b) * l),
            // 小枝先往外、再往上翹，不是一根直棍
            bend = V(f.x + cos(b + 0.5) * l * 0.55, f.y - 0.08, f.z + sin(b + 0.5) * l * 0.55);
          list.push({ g: bough([f, bend, q], 0.062, 0.008, 5, 4, j) });
          tips.push(q);
        }
      }
    return { g: merge(list), far: merge(far), tips, low: h + 0.1, high: h + 3.4 };
  });
}
// 兩片交叉的紙，法線朝上，整叢花受光才會一致
export function bloomCard() {
  const card = merge([{ g: new THREE.PlaneGeometry(1, 1) }, { g: new THREE.PlaneGeometry(1, 1).rotateY(PI / 2) }]),
    n = card.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 0.8, 0.6);
  return card;
}

// 櫻樹：n 種樹形、一片花、兩種材質。grow() 把一棵樹的位置加進清單，build() 一次建立
export function cherries({ mats, rnd, kinds = 3, low = false }) {
  const rr = (a, b) => a + rnd() * (b - a),
    bark = barkMap(rnd);
  const wood = mats.seeThrough(mats.std('#a39aa6', { map: bark, emissive: '#2b2a33', emissiveIntensity: 0.5 }), 2.6),
    shapes = treeShapes({ rnd, kinds, low }).map(e => ({ ...e, trees: [] }));
  const bloom = mats.seeThrough(bloomMaterial(rnd));
  const card = bloomCard();
  const blooms = [], // [矩陣, 在樹冠裡多高]
    q = V(0, 0, 0);
  let canopy = [];
  return {
    // keep = false：不種，但亂數照抽，其他的樹才會留在原位
    grow(x, z, size = 1, thick = 4.5, y = 0, keep = true) {
      const s = shapes[Math.floor(rnd() * kinds)],
        m = at(x, y, z, 0, rr(0, 6.3), 0, size);
      if (keep) s.trees.push(m);
      for (const t of s.tips)
        for (let i = 0; i < thick; i++) {
          const up = t.y + rr(-0.34, 0.5);
          q.set(t.x + rr(-1.1, 1.1), up, t.z + rr(-1.1, 1.1)).applyMatrix4(m);
          const card = at(q.x, q.y, q.z, rr(-0.35, 0.35), rr(0, 3), rr(0, 6.3), rr(0.95, 1.7) * size);
          if (keep) blooms.push([card, (up - s.low) / (s.high - s.low)]);
        }
    },
    // 遠處的山坡：只有一團花，沒有樹幹
    puff(x, y, z, s) {
      blooms.push([at(x, y, z, rr(-0.3, 0.3), rr(0, 3), rr(0, 6.3), s), rnd()]);
    },
    build(parent) {
      for (const s of shapes) {
        if (!s.trees.length) continue;
        const o = instances(s.g, wood, s.trees, 'trees');
        o.userData.far = s.far;
        parent.add(o);
      }
      blooms.sort(([a], [b]) => hash(a.elements[12], a.elements[14]) - hash(b.elements[12], b.elements[14]));
      const high = new Map(blooms),
        rank = new Map(blooms.map(([m], i) => [m, i])),
        parts = new Map(),
        wide = blooms.length > 8000 ? 130 : Infinity;
      for (const [m] of blooms) {
        const k = wide < Infinity ? floor(m.elements[12] / wide) + ',' + floor(m.elements[14] / wide) : '';
        (parts.get(k) ?? parts.set(k, []).get(k)).push(m);
      }
      for (const list of parts.values()) {
        const o = instances(card, bloom, list, 'blooms');
        shadeBlooms(o, list, m => high.get(m));
        parent.add(o);
        // 記下每一片花在整張地圖裡排第幾：密度調低時，少掉的和不分片時是同一批
        canopy.push([o, list.map(m => rank.get(m))]);
      }
    },
    setBloom(k) {
      const most = floor(blooms.length * { bare: 0, low: 0.5, mid: 0.85, high: 1 }[k]);
      for (const [o, ranks] of canopy) {
        const i = ranks.findIndex(r => r >= most);
        o.count = i < 0 ? ranks.length : i;
      }
    },
  };
}

// 頭頂的光幕：一道道往北流。bands：[x, 高度, 幕高, 亮度]
export function auroraRiver({ mats, from, to, squeeze = 0.22, bands }) {
  const { uT, uDim } = mats,
    m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT, uN2, uDim },
      vertexShader: `attribute vec2 aR; uniform float uT; varying vec2 vUv; varying vec2 vR; varying float vD;
    void main(){ vUv = uv; vR = aR; vec3 p = position; float k = smoothstep(0., .25, uv.x) * smoothstep(1., .7, uv.x); p.x += (sin(p.z * .021 + uT * .10 + aR.x * 17.) * 15. + sin(p.z * .057 - uT * .16 + aR.x * 5.) * 5.) * k; p.y += sin(p.z * .017 + uT * .07 + aR.x * 9.) * 5. * k; vD = length(p - cameraPosition); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader:
        NOISE.replace('varying vec3 vW;', '') +
        `uniform float uDim; varying vec2 vUv, vR; varying float vD; void main(){ float x = vUv.x * 620., y = vUv.y, fine = smoothstep(260., 60., vD);
      float fold = n2(vec2(x * .035 - uT * .09, vR.x * 40.)), ray = mix(.5, n2(vec2(x * .55 + uT * .12, vR.x * 70.)), .35 + .65 * fine), foot = .05 + .14 * n2(vec2(x * .09 + uT * .1, vR.x * 20.));
      float a = smoothstep(foot - .05, foot + .05, y) * (exp(-(y - foot) * 3.4) + .1) * smoothstep(1., .6, y) * (.22 + fold * fold * 1.7) * (.35 + ray * 1.1); a *= smoothstep(0., .05, vUv.x) * smoothstep(1., .93, vUv.x) * smoothstep(14., 45., vD);
      vec3 c = mix(${GL.veilA}, ${GL.veilB}, smoothstep(.12, .62, y + (fold - .5) * .3)); gl_FragColor = vec4(c * a * vR.y * mix(.45, 1., uDim), 1.); }`,
    });
  const g = [],
    R = [];
  bands.forEach(([x, y, h, power], i) => {
    const q = new THREE.PlaneGeometry(1, 1, 150, 1),
      p = q.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const u = p.getX(j) + 0.5;
      p.setXYZ(j, x * mix(1, squeeze, smooth(u)), y + (p.getY(j) + 0.5) * h, mix(from, to, u));
      R.push(hash(i, 77), power);
    }
    g.push({ g: q });
  });
  const G = merge(g);
  G.setAttribute('aR', new THREE.Float32BufferAttribute(R, 2));
  const o = new THREE.Mesh(G, m);
  o.name = 'aurora-river';
  o.frustumCulled = false;
  return o;
}

// 天幕下的星塵：魔櫻的細根爬滿天幕，外面裹著晶體薄殼（README「極光的真相」），遠看像一條藍紫色的星河。
// 固定在世界座標、掛在天幕（209 公尺）下面，是本層自己的東西，不碰共用天空。path(t) → [x, 高, z]，wide：散得多開
export function starDust({ mats, rnd, path, wide = 48, count = 5200, clouds = 13, power = 1 }) {
  const root = new THREE.Group(),
    P = [],
    C = [],
    S = [],
    col = new THREE.Color(),
    gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 0.86;
  root.name = 'star-dust';
  for (let i = 0; i < count; i++) {
    const t = rnd(),
      [x, y, z] = path(t),
      far = i % 4 === 0 ? 2.4 : 1, // 有一些散在外面，星河才沒有邊
      big = rnd() < 0.018;
    P.push(x + gauss() * wide * far, y + gauss() * 14, z + gauss() * wide * 0.5);
    col.set(DUST[big ? Math.floor(rnd() * 3) : Math.floor(pow(rnd(), 0.8) * 5)]);
    const k = big ? 1.5 : 0.35 + pow(rnd(), 3) * 1.1;
    C.push(col.r * k, col.g * k, col.b * k);
    S.push(big ? 9 + rnd() * 8 : 1.5 + pow(rnd(), 4) * 2.6, rnd() * 6.3);
  }
  const g = new THREE.BufferGeometry(),
    f = (a, n) => new THREE.Float32BufferAttribute(a, n);
  g.setAttribute('position', f(P, 3));
  g.setAttribute('aC', f(C, 3));
  g.setAttribute('aS', f(S, 2));
  const stars = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uT: mats.uT, uDim: mats.uDim, uPx: { value: 1 } },
      vertexShader:
        'attribute vec3 aC; attribute vec2 aS; uniform float uT, uPx; varying vec3 vC; varying float vBig; void main(){ vC = aC * (.72 + .28 * sin(uT * (1.1 + aS.y * .35) + aS.y * 9.)); vBig = step(6., aS.x); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = aS.x * uPx; }',
      // 大的那幾顆有四道細芒
      fragmentShader: `uniform float uDim; varying vec3 vC; varying float vBig; void main(){ vec2 p = gl_PointCoord * 2. - 1.; float r = length(p), a = mix(smoothstep(1., .1, r), exp(-r * 5.) + max(0., 1. - abs(p.x) * 13.) * max(0., 1. - abs(p.y)) * .8 + max(0., 1. - abs(p.y) * 13.) * max(0., 1. - abs(p.x)) * .8, vBig); gl_FragColor = vec4(vC * a * ${power.toFixed(2)} * mix(.45, 1., uDim), 1.); }`,
    }),
  );
  stars.name = 'dust-stars';
  stars.frustumCulled = false;
  // 點的大小跟著畫面高度，手機和 4K 看起來一樣
  stars.onBeforeRender = r => (stars.material.uniforms.uPx.value = r.domElement.height / 720);
  root.add(stars);
  const haze = halos({
    mats,
    name: 'dust-haze',
    list: Array.from({ length: clouds }, (_, i) => {
      const [x, y, z] = path((i + 0.5) / clouds);
      return [
        x + gauss() * wide * 0.6,
        y,
        z,
        wide * (1.3 + rnd() * 0.8),
        ['#3a4cff', '#7a3cff', '#c04cff', '#2f7bff'][i % 4],
        (0.17 + rnd() * 0.1) * power,
      ];
    }),
  });
  // 遠處也要看得到，所以不照距離淡掉
  haze.material.vertexShader = haze.material.vertexShader.replace('aC * smoothstep(190., 30., -v.z)', 'aC');
  haze.material.fragmentShader = haze.material.fragmentShader.replace(
    'float a = k * k * k * .55 + exp(-r * 11.) * .75;',
    'float a = k * k * (.35 + n2(vP * 2.6 + vW.xz) * .9);',
  );
  root.add(haze);
  return root;
}

// 晶燈裡的晶石：八個面各有深淺，中間透出光，邊緣偏藍。不吃燈光，夜裡才亮得起來。size：晶石的半徑幾公尺
export function gem(color, size = 0.16) {
  const m = new THREE.MeshBasicMaterial({ color });
  m.onBeforeCompile = q => {
    q.vertexShader = q.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vEye, vOwn;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvEye = mvPosition.xyz; vOwn = position;');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vEye, vOwn;').replace(
      '#include <opaque_fragment>',
      `{ vec3 n = normalize(cross(dFdx(vEye), dFdy(vEye))); float face = abs(dot(n, normalize(vEye))), heart = exp(-dot(vOwn, vOwn) * ${(2.6 / (size * size)).toFixed(1)});
      outgoingLight *= mix(vec3(.09, .27, .74), vec3(1.25, 1.3, 1.3), clamp(face * face * .85 + heart * .45, 0., 1.)); }
      #include <opaque_fragment>`,
    );
  };
  m.customProgramCacheKey = () => 'gem' + size;
  return m;
}
// 燈的光暈與地上的光池。不是真的燈，幾百盞也只多兩次繪製。list：[x, y, z, 半徑, 顏色, 亮度]；flat：平躺在地上
export function halos({ mats, list, flat = false, name = 'halos' }) {
  const g = new THREE.InstancedBufferGeometry(),
    q = new THREE.PlaneGeometry(2, 2),
    col = new THREE.Color();
  g.index = q.index;
  g.attributes.position = q.attributes.position;
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(([x, y, z, r]) => [x, y, z, r])), 4));
  g.setAttribute(
    'aC',
    new THREE.InstancedBufferAttribute(
      new Float32Array(
        list.flatMap(([, , , , c, k = 1]) => {
          col.set(c);
          return [col.r * k, col.g * k, col.b * k];
        }),
      ),
      3,
    ),
  );
  g.instanceCount = list.length;
  const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: mats.uT, uN2, uDim: mats.uDim },
      polygonOffset: flat, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: `attribute vec4 aP; attribute vec3 aC; varying vec3 vC; varying vec2 vP; varying vec3 vW; void main(){ vP = position.xy; ${
        flat
          ? 'vec4 w = vec4(aP.x + position.x * aP.w, aP.y, aP.z - position.y * aP.w, 1.); vW = w.xyz; vec4 v = viewMatrix * w;'
          : 'vW = aP.xyz; vec4 v = viewMatrix * vec4(aP.xyz, 1.); v.z += aP.w * .25; v.xy += position.xy * aP.w;'
      } vC = aC * smoothstep(190., 30., -v.z); gl_Position = projectionMatrix * v; }`,
      fragmentShader:
        NOISE.replace('varying vec3 vW;', '') +
        `uniform float uDim; varying vec3 vC, vW; varying vec2 vP; void main(){ float r = length(vP); if (r > 1.) discard; float k = 1. - r; ${
          flat
            ? 'float a = k * k * (.55 + .6 * n2(vW.xz * 2.3)) * (.7 + .5 * n2(vW.xz * 9.));'
            : 'float a = k * k * k * .55 + exp(-r * 11.) * .75;'
        } gl_FragColor = vec4(vC * a * mix(.35, 1., uDim), 1.); }`,
    }),
    o = new THREE.Mesh(g, m);
  o.name = name;
  o.frustumCulled = false;
  return o;
}

// 照公尺鋪貼圖：看每個面朝哪一邊，選兩個方向當貼圖座標。合併好、位置定了之後再呼叫
export function metric(g, unit = 3.2) {
  const p = g.attributes.position,
    n = g.attributes.normal,
    u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    if (y > x && y > z) u.setXY(i, p.getX(i) / unit, p.getZ(i) / unit);
    else if (x > z) u.setXY(i, p.getZ(i) / unit, p.getY(i) / unit);
    else u.setXY(i, p.getX(i) / unit, p.getY(i) / unit);
  }
  return g;
}
// 砌石：越靠近地面越暗，朝上的面與稜線積霜。frost：0 到 1
export function masonry({ mats, env, map = null, frost = 0.6, tag = '', glow = 0.22, ...o }) {
  return mats.emit(
    mats.std(map ? '#ffffff' : '#333b52', {
      map, roughness: 0.86, metalness: 0.06, envMap: env, envMapIntensity: 0.5, side: THREE.DoubleSide, ...o,
    }),
    `{ vec3 wn = inverseTransformDirection(normal, viewMatrix); diffuseColor.rgb *= mix(.62, 1.1, smoothstep(0., 7., vW.y)); float up = smoothstep(.2, .7, abs(wn.y)), fr = n2(vW.xz * .9 + vW.y * .4) * .6 + n2(vW.xz * 4. + vW.y * 3.) * .4; diffuseColor.rgb = mix(diffuseColor.rgb, ${GL.frost}, smoothstep(.55, .95, up * .45 + fr * .5) * ${frost.toFixed(2)}); totalEmissiveRadiance += mix(${GL.rimA}, ${GL.rimB}, n2(vW.xz * .06 + uT * .05)) * pow(1. - abs(dot(wn, normalize(cameraPosition - vW))), 3.) * ${glow.toFixed(2)}; }`,
    'w-stone' + tag,
  );
}
// 街邊的矮叢：結霜的細枝上掛著光點。list：[x, y, z, 大小]
export function shrubs({ mats, rnd, list }) {
  const rr = (a, b) => a + rnd() * (b - a),
    dots = [],
    twigs = [];
  const grow = (x, y, a, l, w) => {
    const X = x + cos(a) * l,
      Y = y - sin(a) * l;
    twigs.push([x, y, X, Y, w]);
    if (w < 1.1 || l < 9) return void dots.push([X, Y]);
    for (let i = 0; i < (w > 3 ? 3 : 2); i++) grow(X, Y, a + rr(-0.62, 0.62), l * rr(0.68, 0.86), w * 0.66);
  };
  for (let i = 0; i < 6; i++) grow(128 + rr(-26, 26), 250, PI / 2 + (i / 5 - 0.5) * 1.9 + rr(-0.12, 0.12), rr(44, 60), 4.6);
  // 長到圖外面的整叢縮回來，不然枝子會被切成一條直線
  const kx = Math.min(1, 119 / Math.max(...twigs.map(t => Math.abs(t[2] - 128)))),
    ky = Math.min(1, 241 / Math.max(...twigs.map(t => 250 - t[3])));
  for (const t of [...twigs, ...dots])
    for (let i = 0; i < (t.length > 2 ? 4 : 2); i++) t[i] = i % 2 ? 250 - (250 - t[i]) * ky : 128 + (t[i] - 128) * kx;
  const draw = lit =>
      canvas(256, 256, g => {
        g.lineCap = 'round';
        if (lit) {
          g.fillStyle = '#000';
          g.fillRect(0, 0, 256, 256);
        } else
          for (const [x, y, X, Y, w] of twigs)
            for (const [c, k, d] of [
              ['#2a3150', 1, 0],
              ['#8c9fd0', 0.42, -0.7],
            ]) {
              g.strokeStyle = c;
              g.lineWidth = Math.max(0.9, w * k);
              g.beginPath();
              g.moveTo(x, y + d);
              g.lineTo(X, Y + d);
              g.stroke();
            }
        dots.forEach(([x, y], i) => {
          if (i % 3 === 0) return;
          const q = g.createRadialGradient(x, y, 0, x, y, i % 4 ? 4.4 : 6.4);
          q.addColorStop(0, '#ffffff');
          q.addColorStop(0.4, i % 5 ? '#b9d6ff' : '#ffb3d6');
          q.addColorStop(1, lit ? '#00000000' : '#7d8fc400');
          g.fillStyle = q;
          g.fillRect(x - 7, y - 7, 14, 14);
        });
      }),
    m = mats.std('#ffffff', {
      map: draw(false), emissiveMap: draw(true), emissive: '#ffffff', emissiveIntensity: 1.5, alphaTest: 0.32,
      side: THREE.DoubleSide, roughness: 1,
    }),
    card = bloomCard().translate(0, 0.5, 0);
  return instances(
    card,
    m,
    list.map(([x, y, z, s]) => at(x, y, z, 0, rnd() * 3, 0, V(s * 1.25, s, s * 1.25))),
    'shrubs',
  );
}

/* ---------- 可走的範圍：形狀的聯集。在裡面就不動，走出去就推回最近的邊 ---------- */
// 形狀：{ x0, x1, z0, z1, y?(x,z) }、{ x, z, r, y? }，或一段弧 { x, z, r0, r1, half }（half：從正南往兩側各張開幾弧度）；障礙：[x, z, r]
export function walkable(shapes, blocks = [], pad = 0.35) {
  const near = (s, x, z, k) => {
    if (s.r1) {
      const dx = x - s.x,
        dz = z - s.z,
        r = clamp(hypot(dx, dz), s.r0 + k, s.r1 - k),
        a0 = s.half - k / s.r1,
        a = clamp(Math.atan2(dx, dz), -a0, a0),
        X = s.x + Math.sin(a) * r,
        Z = s.z + Math.cos(a) * r,
        d = hypot(X - x, Z - z);
      return d < 1e-9 ? [x, z, 0] : [X, Z, d];
    }
    if (s.r) {
      const dx = x - s.x,
        dz = z - s.z,
        d = hypot(dx, dz),
        r = s.r - k;
      return d <= r ? [x, z, 0] : [s.x + (dx / d) * r, s.z + (dz / d) * r, d - r];
    }
    const a = clamp(x, s.x0 + k, s.x1 - k),
      b = clamp(z, s.z0 + k, s.z1 - k);
    return [a, b, hypot(a - x, b - z)];
  };
  const push = p => {
    let hit = null;
    for (const s of shapes) {
      const n = near(s, p.x, p.z, pad);
      if (!hit || n[2] < hit[2]) hit = n;
      if (!hit[2]) break;
    }
    p.x = hit[0];
    p.z = hit[1];
  };
  const limit = p => {
    push(p);
    for (const [x, z, r] of blocks) {
      const R = r + 0.3;
      let dx = p.x - x,
        dz = p.z - z,
        d = hypot(dx, dz);
      if (d >= R) continue;
      const k = R / (d || 1);
      p.x = d ? x + dx * k : x + R;
      p.z = z + dz * k;
      const ox = p.x,
        oz = p.z;
      push(p);
      const ex = p.x - ox,
        ez = p.z - oz,
        e = hypot(ex, ez);
      if (e < 1e-6) continue; // 障礙緊貼邊界：兩邊互推會卡住，改沿著邊界滑出去
      dx = p.x - x;
      dz = p.z - z;
      let tx = -ez / e,
        tz = ex / e,
        c = dx * tx + dz * tz;
      if (c < 0) {
        tx = -tx;
        tz = -tz;
        c = -c;
      }
      d = dx * dx + dz * dz;
      if (d < R * R) {
        const s = -c + Math.sqrt(R * R - d + c * c);
        p.x += tx * s;
        p.z += tz * s;
      }
    }
    push(p);
    return p;
  };
  const inside = (x, z, k = 0) => shapes.some(s => near(s, x, z, k)[2] === 0),
    stand = (x, z) => {
      for (const s of shapes) if (s.y && near(s, x, z, 0)[2] === 0) return s.y(x, z);
      return 0;
    };
  // 鏡頭退到牆裡時往主角縮：沿著主角到鏡頭的線，找最遠還在範圍內的點
  const reach = (px, pz, ex, ez, spare = 1.2) => {
    let k = 1;
    for (; k > 0.3; k -= 0.05) {
      const x = px + (ex - px) * k,
        z = pz + (ez - pz) * k;
      if (shapes.some(s => near(s, x, z, -spare)[2] === 0)) break;
    }
    return k;
  };
  return { limit, inside, stand, reach, shapes };
}
