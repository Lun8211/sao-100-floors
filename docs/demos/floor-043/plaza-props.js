import { tintedGlass } from './glass.js';
import { shine, spill } from './glow.js';
import { T, pi, tau, sin, cos, Batch, group, metal, stone, wood, matte } from './kit.js';
import { limestone, pavement, bronze, brass, azur } from './artisan.js';
import { step, point, gate } from './layout.js';
import { garden as ringTrees } from './town-plan.js';
import { plazaTrees, plazaBeds } from './plaza-trees.js';
import { menagerie } from './critters.js';

import { forged, animals, fixtures, dock, landed } from './crew.js';
import { lite } from './lite.js';
import { unfuse } from './fused.js';

// 中央鑲嵌花磚方盤範圍 |x|,|z|<=21.5 頂面為 y=0.092；其餘圓廣場 (r<=130) 頂面為 y=0.070。
function groundY(x, z) {
  return Math.abs(x) <= 21.5 && Math.abs(z) <= 21.5 ? 0.092 : 0.07;
}

function yawTo(x, z, tx, tz) {
  return Math.atan2(tx - x, tz - z);
}

// 任何一件透射材質都會讓渲染器把整座廣場多畫一遍。玻璃另行分步繪製，
// 花瓣只有微弱透光，近看也分不出差別，直接關閉。
function plainGlass(mat) {
  if (!(mat.transmission > 0)) return;
  if (mat.transmission > 0.3) mat.userData.glass ??= tintedGlass(mat);
  mat.transmission = 0;
  mat.thickness = 0;
}
// 同一批網格依序畫玻璃的三個步驟，只有第一步投影。
function glassLayers(im) {
  const steps = im.material.userData?.glass;
  if (!steps) return [im];
  return steps.map((mat, i) => {
    const layer = i ? new T.InstancedMesh(im.geometry, mat, im.count) : im;
    layer.material = mat;
    if (!i) return im;
    layer.instanceMatrix.copy(im.instanceMatrix);
    if (im.instanceColor) layer.instanceColor = im.instanceColor.clone();
    layer.receiveShadow = true;
    return layer;
  });
}

// 把背景做好的成品還原成網格材料。貼圖以像素送進顯示卡，不必再畫一次。
export async function restore(name, made) {
  const { parts, instanced, materials, textures, images } = made,
    faces = await lite(name);
  const maps = textures.map((q) => {
    if (!q) return null;
    const { bitmap, width, height, data } = images[q.image],
      t = bitmap ? new T.Texture(bitmap) : new T.DataTexture(data, width, height);
    t.flipY = false;
    Object.assign(t, q.values);
    for (const k of ['offset', 'repeat', 'center']) t[k].fromArray(q[k]);
    t.needsUpdate = true;
    return t;
  });
  // 立刻送進顯示卡，不等走近才傳。一次傳太久就讓出畫面。
  let since = performance.now();
  const send = async (t) => {
    dock.send?.(t);
    if (performance.now() - since > 12) {
      await new Promise((next) => setTimeout(next));
      since = performance.now();
    }
  };
  for (const t of maps) if (t) await send(t);
  landed(name);
  const { whole = [], hollow = [] } = made.sets ? await unfuse(made, faces, send) : {};
  const used = new Set([...parts, ...instanced].map((q) => q.mat));
  const mats = materials.map((q, i) => {
    if (!used.has(i)) return null;
    const m = new T[q.type]();
    m.name = q.name;
    Object.assign(m, q.values);
    for (const [k, v] of Object.entries(q.colors)) (m[k] ??= new T.Color()).fromArray(v);
    for (const [k, v] of Object.entries(q.vectors)) (m[k] ??= new T.Vector2()).fromArray(v);
    for (const [k, i] of Object.entries(q.maps)) m[k] = maps[i];
    plainGlass(m);
    return m;
  });
  const shape = (q) => {
    const geo = new T.BufferGeometry();
    for (const [name, a] of Object.entries(q.attributes))
      geo.setAttribute(name, new T.BufferAttribute(a.array, a.size, a.normalized));
    if (q.index) geo.setIndex(new T.BufferAttribute(q.index, 1));
    for (const g of q.groups) geo.addGroup(g.start, g.count, g.materialIndex);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  };
  // 遠處的輕量網格與原件共用頂點，只換掉面。
  const pair = (q, slot) => {
    const geo = shape(q),
      index = faces(slot, geo.attributes.position.count, geo.index?.count ?? 0);
    if (!index) return { geo };
    const far = new T.BufferGeometry();
    Object.assign(far.attributes, geo.attributes);
    far.setIndex(new T.BufferAttribute(index, 1));
    far.boundingBox = geo.boundingBox;
    far.boundingSphere = geo.boundingSphere;
    return { geo, far };
  };
  // 零件的編號沿用合併以前的，遠景面才對得上。
  return {
    whole,
    hollow,
    parts: parts.map((q, i) => ({ ...q, ...pair(q.geo, q.slot ?? i), mat: mats[q.mat] })),
    instanced: instanced.map((q, i) => ({
      ...q,
      ...pair(q.geo, q.slot ?? parts.length + i),
      mat: mats[q.mat],
      // 背景執行緒傳回的一般陣列會讓瀏覽器把全場矩陣改存成慢速格式，每幀多花約兩成。先轉成純數字陣列。
      rel: new T.Matrix4().fromArray(Float64Array.from(q.rel)),
    })),
  };
}

// 同一批擺設另備一份輕量網格，只在遠處代替原件。由 cull.js 逐個決定畫哪一份。
const FAR = 18;
function twin(im, geo) {
  if (!geo) return [];
  const light = new T.InstancedMesh(geo, im.material, im.count);
  light.instanceMatrix.copy(im.instanceMatrix);
  if (im.instanceColor) light.instanceColor = im.instanceColor.clone();
  light.receiveShadow = true;
  im.userData.span = { near: FAR };
  light.userData.span = { far: FAR, casts: im.castShadow };
  // 間接光只認原件。還沒挑選過的時候先不畫。
  light.userData.lively = true;
  light.layers.mask = 0;
  return [light];
}

function scatterPrototype(parent, proto, placements, label) {
  if (!placements.length) return;
  const g = new T.Group();
  g.name = label || 'prop_batch';
  const dummy = new T.Object3D();
  const baseMats = placements.map((pl) => {
    const x = pl.x;
    const z = pl.z;
    const y = pl.y !== undefined ? pl.y : groundY(x, z);
    dummy.position.set(x, y, z);
    dummy.rotation.set(pl.rx || 0, pl.ry || 0, pl.rz || 0, 'YXZ');
    const s = pl.s !== undefined ? pl.s : 1;
    dummy.scale.set(pl.sx ?? s, pl.sy ?? s, pl.sz ?? s);
    dummy.updateMatrix();
    return dummy.matrix.clone();
  });

  const tmp = new T.Matrix4();
  const tmpColor = new T.Color();

  for (const { geo, far, mat, castShadow } of proto.whole) {
    const im = new T.InstancedMesh(geo, mat, placements.length);
    baseMats.forEach((e, i) => im.setMatrixAt(i, e));
    im.castShadow = castShadow;
    im.receiveShadow = true;
    // 間接光改由下面的空殼代表。
    im.userData.lively = true;
    g.add(im, ...twin(im, far));
  }
  // 只給間接光取樣的空殼，不畫、不投影、不編譯。
  const shared = new Map();
  for (const { slot, geo, mat, arr, rel, count = 1, colorArr } of proto.hollow) {
    const im = new T.InstancedMesh(geo, mat, 0),
      step = arr && new T.Matrix4().fromArray(Float64Array.from(rel));
    const make = () => {
      const out = new Float32Array(placements.length * count * 16);
      baseMats.forEach((e, i) => {
        for (let k = 0; k < count; k++) {
          tmp.copy(e);
          if (arr) tmp.multiply(step).multiply(new T.Matrix4().fromArray(arr, k * 16));
          tmp.toArray(out, (i * count + k) * 16);
        }
      });
      return new T.InstancedBufferAttribute(out, 16);
    };
    if (!arr && !shared.has('one')) shared.set('one', make());
    im.instanceMatrix = arr ? make() : shared.get('one');
    im.count = placements.length * count;
    if (colorArr) for (let i = 0; i < im.count; i++) im.setColorAt(i, tmpColor.fromArray(colorArr, (i % count) * 3));
    im.layers.mask = 0;
    im.matrixAutoUpdate = false;
    im.userData.live = im.userData.ghost = true;
    im.userData.slot = slot;
    g.add(im);
  }
  for (const part of proto.parts) {
    const im = new T.InstancedMesh(part.geo, part.mat, placements.length);
    im.castShadow = part.castShadow;
    im.receiveShadow = true;
    for (let i = 0; i < placements.length; i++) im.setMatrixAt(i, baseMats[i]);
    im.instanceMatrix.needsUpdate = true;
    im.userData.slot = part.slot;
    const light = im.material.userData.glass ? [] : twin(im, part.far);
    g.add(...glassLayers(im), ...light);
  }
  for (const it of proto.instanced) {
    const total = placements.length * it.count;
    const im = new T.InstancedMesh(it.geo, it.mat, total);
    im.castShadow = it.castShadow && total <= 800;
    im.receiveShadow = true;
    const childM = new T.Matrix4();
    let idx = 0;
    for (let i = 0; i < placements.length; i++) {
      for (let k = 0; k < it.count; k++) {
        childM.fromArray(it.arr, k * 16);
        tmp.multiplyMatrices(baseMats[i], it.rel).multiply(childM);
        im.setMatrixAt(idx, tmp);
        if (it.colorArr) {
          tmpColor.fromArray(it.colorArr, k * 3);
          im.setColorAt(idx, tmpColor);
        }
        idx++;
      }
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.userData.slot = it.slot;
    const light = im.material.userData.glass ? [] : twin(im, it.far);
    g.add(...glassLayers(im), ...light);
  }
  // 間接光後取樣的蓋過先取樣的，照原來的零件次序排好。
  if (proto.hollow.length) g.children.sort((a, b) => (a.userData.slot ?? -1) - (b.userData.slot ?? -1));
  parent.add(g);
  return g;
}

// ---------------------------------------------------------------------------
// 1. 地面同心花磚導覽圈與放射銅條（地面與 M02 俯瞰共用，draw calls 極低）
// ---------------------------------------------------------------------------
function buildPlazaInlays(parent) {
  const b = new Batch();
  const y = 0.073;
  // 三圈石灰岩＋黃銅邊飾同心步道環（打破 11m 重複格子感）
  for (const [r, w, col, trim] of [
    [22.5, 1.35, 0xe8cfb0, brass],
    [46.0, 2.2, 0xe5cca8, brass],
    [82.0, 2.6, 0xe2c69f, brass],
    [108.5, 2.0, 0xdfc197, bronze],
  ]) {
    const ringGeo = new T.RingGeometry(r - w * 0.5, r + w * 0.5, 96);
    ringGeo.rotateX(-pi / 2);
    b.add(ringGeo, pavement, col, 0, y, 0, 1, 1, 1);
    for (const s of [-1, 1]) {
      const edgeGeo = new T.TorusGeometry(r + s * (w * 0.5 + 0.08), 0.09, 5, 96);
      edgeGeo.rotateX(pi / 2);
      b.add(edgeGeo, metal, trim === bronze ? 0xa37846 : brass, 0, y + 0.015, 0, 1, 1, 1);
    }
  }
  // 五條放射街道對應的同心鑲邊引導軸（與 0/72/144/216/288° 街口對齊）
  for (let i = 0; i < 5; i++) {
    const a = i * step;
    const [cx, , cz] = point(a, 78, 0, y);
    b.b(stone, 0xeed9bc, cx, y - 0.002, cz, 8.6, 0.016, 98, -a);
    for (const s of [-1, 1]) {
      const [bx, , bz] = point(a, 78, s * 4.42, y + 0.012);
      b.b(metal, brass, bx, y + 0.012, bz, 0.16, 0.02, 98, -a);
    }
  }
  // 圓廣場南/東南/西南三個地標點的八角基底鑲石（M02 俯瞰清楚辨識）
  const octGeo = new T.CylinderGeometry(1, 1, 0.03, 8);
  for (const [a, r, rad, col] of [
    [step * 2.5, 38, 6.2, 0xd9c2a2],
    [step * 1.5, 48, 6.2, 0xd9c2a2],
    [step * 2.5 - 0.24, 62, 6.4, 0xcab08d],
    [step * 3.5, 72, 6.4, 0xcab08d],
    [step * 3.5, 44, 3.8, 0xdac3a5],
    [step * 1.5, 80, 4.0, 0xdac3a5],
    [step * 4.5, 60, 4.2, 0xdac3a5],
  ]) {
    const [x, , z] = point(a, r);
    b.add(octGeo, pavement, col, x, y + 0.015, z, rad, 1, rad, pi / 8);
  }
  b.finish(parent, false);
}

// ---------------------------------------------------------------------------
// 2. M02 俯瞰專用的極輕量地標代理（避免載入高面數細部也能看見噴泉、涼亭與 20 樹池）
// ---------------------------------------------------------------------------
function buildAerialProxy(parent, spots) {
  const b = new Batch();
  const cyl = new T.CylinderGeometry(1, 1, 1, 12);
  const oct = new T.CylinderGeometry(1, 1, 1, 8);
  const dome = new T.SphereGeometry(1, 10, 6, 0, tau, 0, pi / 2);
  for (const p of spots.fountains) {
    b.add(oct, limestone, 0xead1ad, p.x, 0.45, p.z, 2.35, 0.9, 2.35);
    b.add(cyl, matte, 0x4b9e99, p.x, 0.85, p.z, 1.9, 0.14, 1.9);
    b.add(cyl, azur, 0x51afa1, p.x, 1.9, p.z, 0.55, 2.2, 0.55);
  }
  for (const p of spots.gazebos) {
    b.add(oct, limestone, 0xead1ad, p.x, 0.25, p.z, 3.6, 0.5, 3.6);
    b.add(dome, azur, 0x51afa1, p.x, 2.4, p.z, 3.4, 2.2, 3.4);
    b.add(cyl, metal, brass, p.x, 4.7, p.z, 0.18, 0.6, 0.18);
  }
  for (const p of spots.planterBenches) {
    b.add(oct, wood, 0x7a4a2b, p.x, 0.35, p.z, 1.65, 0.6, 1.65);
  }
  for (const p of spots.wells) {
    b.add(cyl, limestone, 0xead1ad, p.x, 0.55, p.z, 1.0, 1.0, 1.0);
    b.add(cyl, azur, 0x51afa1, p.x, 2.4, p.z, 1.25, 0.8, 1.25);
  }
  for (const p of spots.pushcarts) {
    b.b(matte, 0xf2e2be, p.x, 1.9, p.z, 2.2, 0.45, 1.2, p.ry);
  }
  for (const p of spots.bistros) {
    b.add(cyl, limestone, 0xf4e8d4, p.x, 0.55, p.z, 0.5, 0.8, 0.5);
  }
  b.finish(parent, false);
}

// ---------------------------------------------------------------------------
// 3. 精確且合理的全廣場座標規劃（嚴格避開望塔街 72° ±6m 視線軸與既有建築）
// ---------------------------------------------------------------------------
function makePlacements() {
  const at = (a, r, lat = 0, extra = {}) => {
    const [x, , z] = point(a, r, lat);
    return { x, z, ...extra };
  };

  // 兩座銅綠星芒噴泉：正南（#C01 回頭視覺主焦點）與東南東（望塔街右側）
  const fountains = [
    at(step * 2.5, 38, 0, { ry: 0 }),
    at(step * 1.5, 48, 0, { ry: 0.4 }),
  ];

  // 兩座八角銅頂鏤空涼亭：正南微偏西（避免被噴泉 #1 遮擋，兩者同框！）與西南西（#C01 左轉 90° 主焦點）
  const gazebos = [
    at(step * 2.5 - 0.24, 62, 0, { ry: pi / 8, s: 0.92 }),
    at(step * 3.5, 72, 0, { ry: pi / 8 + 0.25, s: 0.92 }),
  ];

  // 20 棵外環樹 + 廣場唯一兩棵孤立無盆大樹（10.8, 10.14 與 -13.54, 13.8）全數套上八角石砌樹池＋環形長椅
  const planterBenches = ringTrees.map((t, idx) => ({
    x: t.east,
    z: t.south,
    ry: (idx * 1.13) % tau,
  }));
  // 廣場內側裸樹：(10.8, 10.14) 與 (-13.54, 13.8) 周圍皆空曠可套樹池
  planterBenches.push({ x: 10.8, z: 10.14, ry: -0.6 });
  planterBenches.push({ x: -13.54, z: 13.8, ry: 2.3 });

  // 弧形長椅：環繞兩座噴泉（各 4 張面向噴泉）＋ 日晷旁 2 張 ＋ 轉移門斜角 2 張
  const benches = [];
  for (const f of fountains) {
    for (let k = 0; k < 4; k++) {
      const ang = (k * pi) / 2 + pi / 4;
      const bx = f.x + Math.sin(ang) * 5.2;
      const bz = f.z + Math.cos(ang) * 5.2;
      benches.push({ x: bx, z: bz, ry: yawTo(bx, bz, f.x, f.z) });
    }
  }
  const sundialPos = at(step * 3.5, 44, 0);
  for (const s of [-1, 1]) {
    const bx = sundialPos.x + s * 3.6;
    const bz = sundialPos.z + 1.4;
    benches.push({ x: bx, z: bz, ry: yawTo(bx, bz, sundialPos.x, sundialPos.z) });
  }
  // 轉移門斜側休憩長椅（面向轉移門，避開 #C01 出生點 (0, 11.51)）
  benches.push({ x: 9.2, z: 3.4, ry: yawTo(9.2, 3.4, 0, 0) });
  benches.push({ x: -9.8, z: 3.2, ry: yawTo(-9.8, 3.2, 0, 0) });

  // 雙頭銅製歐風路燈：5 條街口左右兩側（10 盞）＋ 南/西南/東南主步道（6 盞）
  const lamps = [];
  for (let i = 0; i < 5; i++) {
    const a = i * step;
    for (const s of [-1, 1]) {
      // 金街口的樓房貼著 13.8 公尺線，燈柱往外讓兩公尺。
      lamps.push(at(a, 114, s * (i ? 13.8 : 15.8), { ry: -a + (s > 0 ? pi / 2 : -pi / 2) }));
    }
  }
  for (const [a, r, lat] of [
    [step * 2.5, 29, -7.2],
    [step * 2.5, 29, 7.2],
    [step * 2.5, 56, -8.8],
    [step * 2.5, 56, 8.8],
    [step * 3.5, 58, -8.0],
    [step * 1.5, 62, 8.0],
  ]) {
    lamps.push(at(a, r, lat, { ry: -a }));
  }

  // 五紋矮石護柱 Bollard：5 條放射街口各 4 根（左右各 2，中間留足 20m 馬車道）
  const bollards = [];
  for (let i = 0; i < 5; i++) {
    const a = i * step;
    // 金街口讓開轉角樓房，望塔街口立在兩側店面前。
    const u = i ? 11.4 : 14.2;
    for (const lat of [-16.2, -u, u, 16.2]) {
      bollards.push(at(a, i === 1 ? 120.1 : 122.5, lat, { ry: -a }));
    }
  }

  // 五紋銅框攻略公告板（2 座：轉移門東南側出口＋東北金/水街轉角）
  const noticeBoards = [
    { x: 10.6, z: -2.2, ry: yawTo(10.6, -2.2, 0, 5) },
    at(step * 0.5, 58, -6, { ry: yawTo(point(step * 0.5, 58, -6)[0], point(step * 0.5, 58, -6)[2], 0, 0) }),
  ];

  // 五路方向銅質路標柱（2 座：轉移門左前迎接＋東北廣場）
  const signposts = [
    { x: -7.6, z: 7.4, ry: 0.45 },
    at(step * 1.5, 64, -7.5, { ry: -0.9 }),
  ];

  // 五梭城銅版地圖測繪台（2 座：轉移門右前＋望塔街口外側）
  const mapLecterns = [
    { x: 7.2, z: 8.2, ry: yawTo(7.2, 8.2, 0, 12) },
    at(step, 46, 11.2, { ry: yawTo(point(step, 46, 11.2)[0], point(step, 46, 11.2)[2], 0, 0) }),
  ];

  // 街坊木頂石井（2 座：東南與西北扇區生活角）
  const wells = [
    at(step * 1.5, 80, 0, { ry: 0.5 }),
    at(step * 4.5, 60, 0, { ry: -0.4 }),
  ];

  // 五紋黃銅渾天日晷（1 座：西南西扇區焦點）
  const sundials = [{ ...sundialPos, ry: 0.3 }];

  // 黃銅街景單筒望遠鏡（2 座：望塔街兩側，嚴格位於 ±10.5m，精準朝向孤塔 72°！）
  const towerTarget = point(step, gate + 120);
  const t1 = at(step, 34, 10.6);
  const t2 = at(step, 96, -11.4);
  const telescopes = [
    { ...t1, ry: yawTo(t1.x, t1.z, towerTarget[0], towerTarget[2]) },
    { ...t2, ry: yawTo(t2.x, t2.z, towerTarget[0], towerTarget[2]) },
  ];

  // 條紋布篷花藝／蜜餅小推車（5 台：望塔街兩側 3 台＋木/火街口各 1 台）
  const pushcarts = [
    at(step, 52, -12.4, { ry: -step + pi * 0.5 }),
    at(step, 74, 12.4, { ry: -step - pi * 0.5 }),
    at(step, 92, -12.8, { ry: -step + pi * 0.5 }),
    at(step * 2, 88, 12.8, { ry: -step * 2 - pi * 0.5 }),
    at(step * 3, 86, -12.8, { ry: -step * 3 + pi * 0.5 }),
  ];

  // 兩輪木製運貨手推車（4 台：呼應支線《空車下坡》，停靠街緣與水井旁）
  const handcarts = [
    at(step, 62, 13.6, { ry: -step + 0.3 }),
    at(step * 4.5, 66, 8.2, { ry: 0.9 }),
    at(step * 1.5, 84, -6.4, { ry: 2.2 }),
    at(step * 2, 102, -13.5, { ry: -step * 2 - 0.25 }),
  ];

  // 市集雜物組合包（6 組：靠水井、推車與街口）
  const marketProps = [
    at(step, 55, -13.2, { ry: 0.2 }),
    at(step, 77, 13.2, { ry: 2.1 }),
    at(step * 1.5, 76, 4.2, { ry: 1.1 }),
    at(step * 4.5, 57, -4.4, { ry: -0.7 }),
    at(step * 2, 91, 13.4, { ry: 0.4 }),
    at(step * 3, 89, -13.4, { ry: 1.8 }),
  ];

  // 露天茶座小圓桌＋雙人鑄鐵椅組（10 組：環繞兩座涼亭與噴泉外圍）
  const bistros = [];
  for (const gz of gazebos) {
    for (let k = 0; k < 3; k++) {
      const ang = (k * tau) / 3 + 0.5;
      bistros.push({ x: gz.x + Math.sin(ang) * 5.8, z: gz.z + Math.cos(ang) * 5.8, ry: ang + 0.4 });
    }
  }
  for (const [a, r, lat] of [
    [step * 2.5, 47, -8.5],
    [step * 2.5, 47, 8.5],
    [step * 4.5, 68, -6.0],
  ]) {
    bistros.push(at(a, r, lat, { ry: -a + 0.6 }));
  }
  bistros.push({ x: 30.41, z: -42.81, ry: -step * 0.5 + 0.6 });

  // 復古銅綠郵筒（3 座：公告板旁、涼亭步道口、望塔街口）
  const mailboxes = [
    { x: 12.6, z: -0.9, ry: yawTo(12.6, -0.9, 0, 10) },
    at(step * 3.5, 65, -4.2, { ry: -step * 3.5 }),
    at(step, 108, 12.2, { ry: -step - pi * 0.5 }),
  ];

  // 街頭樂器小角（2 組：涼亭內外各一組，呼應《少一拍的早市》）
  const m0x = gazebos[0].x + 0.6, m0z = gazebos[0].z - 0.5;
  const m1x = fountains[1].x + 6.4, m1z = fountains[1].z - 2.6;
  const musicians = [
    { x: m0x, z: m0z, ry: yawTo(m0x, m0z, 0, 0) },
    { x: m1x, z: m1z, ry: yawTo(m1x, m1z, fountains[1].x, fountains[1].z) },
  ];

  // 爬藤陶釉大花甕（12 只：轉移門斜角 4 只＋涼亭入口＋建築轉角收邊）
  const urns = [
    { x: 5.5, z: 5.5, ry: 0.4 },
    { x: -5.5, z: 5.5, ry: 1.9 },
    { x: 5.5, z: -5.5, ry: 3.1 },
    { x: -5.5, z: -5.5, ry: 4.5 },
    // 轉移門斜角 4 只＋涼亭入口＋建築/裸樹轉角收邊
    { x: -9.6, z: 8.6, ry: 0.8 },
    { x: -11.4, z: 12.2, ry: 1.5 },
    { x: 10.6, z: 7.4, ry: 2.2 },
    { x: gazebos[0].x - 3.6, z: gazebos[0].z - 2.5, ry: 0.3 },
    { x: gazebos[0].x + 3.6, z: gazebos[0].z - 2.5, ry: 1.7 },
    { x: gazebos[1].x - 3.5, z: gazebos[1].z + 2.8, ry: 0.9 },
    { x: gazebos[1].x + 3.5, z: gazebos[1].z - 2.6, ry: 2.5 },
    { x: 33.18, z: -19.42, ry: 0.5 },
    at(step, 114, -10.4, { ry: 1.2 }),
  ];

  // 小動物群：位置合理，體型照真實大小（柴犬 0.95、貓鴿松鼠 1）；望塔街 #S01 前景兩側亦點綴（絕不佔中央 ±2.5m 視線軸）
  // 望塔街口的幾隻只在兩旁活動，不走到街心擋住孤塔。
  const beside = (side) => (x, z) => {
    const r = x * sin(step) - z * cos(step),
      u = side * (x * cos(step) + z * sin(step));
    return r > 122.7 && r < 127.6 && u > 2.2 && u < 5.6;
  };
  const honeyStall = point(step, 121.35, -3.48);
  const d3 = at(step, 124.2, -3.8);
  // 轉移門正前方。剛到這一層的人一抬頭就看得到牠們。
  const stage = (x, z) => z > 1.5 && z < 10.2 && Math.abs(x) < (12 - z) * 0.92;
  const dogs = [
    // 轉移門旁迎接新旅人的小柴犬（#C01 可見！）
    { x: 4.9, z: 3.1, ry: yawTo(4.9, 3.1, 0, 11.5), s: 0.95, den: { x: 3.4, z: 7.2 }, roam: 4.6, tether: stage },
    // 兩座噴泉飲水缽邊的小狗
    { x: fountains[0].x + 2.65, z: fountains[0].z - 1.2, ry: yawTo(fountains[0].x + 2.65, fountains[0].z - 1.2, fountains[0].x, fountains[0].z), s: 0.95 },
    { x: fountains[1].x - 2.75, z: fountains[1].z + 0.8, ry: yawTo(fountains[1].x - 2.75, fountains[1].z + 0.8, fountains[1].x, fountains[1].z), s: 0.95 },
    // 望塔街口蜜餅攤旁（#S01 清晰可見！）等碎屑的小狗
    { ...d3, ry: yawTo(d3.x, d3.z, honeyStall[0], honeyStall[2]), s: 0.95, tether: beside(-1), roam: 4 },
  ];

  const fabricStall = point(step, 121.35, 3.48);
  const c4 = at(step, 123.6, 4.1);
  const cats = [
    // 轉移門左後方樹蔭石邊曬太陽的橘白貓
    { x: -8.3, z: 6.4, ry: 1.1, s: 1 },
    // 東南涼亭旁茶座邊
    { x: gazebos[0].x - 4.4, z: gazebos[0].z + 3.6, ry: 2.4, s: 1 },
    // 西南西涼亭茶座邊
    { x: gazebos[1].x + 3.9, z: gazebos[1].z + 3.4, ry: -0.9, s: 1 },
    // 東南石井緣旁
    { x: wells[0].x + 1.5, z: wells[0].z + 0.6, ry: -2.1, s: 1 },
    // 望塔街布攤旁曬太陽的橘白貓（#S01 清晰可見！）
    { ...c4, ry: yawTo(c4.x, c4.z, fabricStall[0], fabricStall[2]), s: 1, tether: beside(1), roam: 3.5 },
  ];

  // 廣場白鴿群（16 隻）：轉移門階緣＋兩座噴泉池邊＋望塔街口 #S01 兩側前景
  const pigeons = [
    { x: 2.9, z: 6.1, ry: 0.5, s: 1.06, tether: stage },
    { x: 3.4, z: 6.7, ry: -0.8, s: 1, tether: stage },
    { x: -3.2, z: 6.2, ry: 1.4, s: 1.04, tether: stage },
    { x: -2.4, z: 6.9, ry: 2.2, s: 0.98, tether: stage },
    { x: 4.1, z: -4.9, ry: -2.1, s: 1.03 },
    { x: -4.6, z: -4.2, ry: 0.9, s: 1.03 },
    { x: fountains[0].x - 2.9, z: fountains[0].z + 2.1, ry: 0.6, s: 1.06 },
    { x: fountains[0].x - 2.1, z: fountains[0].z + 2.8, ry: 1.9, s: 1 },
    { x: fountains[0].x + 3.2, z: fountains[0].z + 1.8, ry: -1.1, s: 1.03 },
    { x: fountains[1].x + 2.8, z: fountains[1].z - 2.4, ry: 2.6, s: 1.03 },
    { x: fountains[1].x + 1.9, z: fountains[1].z - 3.1, ry: 0.2, s: 1 },
    { x: fountains[1].x - 3.1, z: fountains[1].z - 1.9, ry: 1.2, s: 1.02 },
    at(step, 122.9, -2.5, { ry: 0.4, s: 1.06, tether: beside(-1) }),
    at(step, 123.8, -2.9, { ry: 2.1, s: 1.02, tether: beside(-1) }),
    at(step, 124.9, 2.7, { ry: -1.6, s: 1.04, tether: beside(1) }),
    at(step, 125.6, 3.3, { ry: -0.7, s: 1, tether: beside(1) }),
  ];

  // 松鼠群（8 隻）：坐在廣場與外環樹池旁
  const squirrels = planterBenches.filter((_, idx) => idx === 0 || idx === 3 || idx === 7 || idx === 10 || idx === 14 || idx === 18 || idx >= 20).map((pb, k) => ({
    x: pb.x + Math.cos(k * 1.4) * 1.32,
    z: pb.z + Math.sin(k * 1.4) * 1.32,
    y: 0.07 + 0.56,
    ry: k * 1.4 + pi * 0.5,
    s: 1,
    tree: pb,
  }));
  // 注意：兩個內環樹池（最後 2 個）座標若在 intarsia 範圍內需補正高度
  for (const sq of squirrels) sq.y = groundY(sq.x, sq.z) + 0.55;

  return {
    fountains,
    gazebos,
    planterBenches,
    benches,
    lamps,
    bollards,
    noticeBoards,
    signposts,
    mapLecterns,
    wells,
    sundials,
    telescopes,
    pushcarts,
    handcarts,
    marketProps,
    bistros,
    mailboxes,
    musicians,
    urns,
    dogs,
    cats,
    pigeons,
    squirrels,
  };
}

// 小動物走動時要繞開的東西。半徑按擺設實際佔地，不含留給人走的空間。
const girth = {
  fountains: 2.5, gazebos: 3.7, planterBenches: 1.75, benches: 1, lamps: 0.45, bollards: 0.35, noticeBoards: 1.35,
  signposts: 0.45, mapLecterns: 0.85, wells: 1.35, sundials: 1.15, telescopes: 0.6, pushcarts: 1.5, handcarts: 1.4,
  marketProps: 1.2, bistros: 1.25, mailboxes: 0.45, musicians: 1.2, urns: 0.55,
};
// 花圃、噴泉、涼亭和攤位的佔地，步行時也用這一份。花園做好以後才有內容。
export const plazaBlocks = [];
function terrain(spots, solid) {
  const blocks = [...solid];
  for (const [name, r] of Object.entries(girth)) for (const { x, z } of spots[name]) blocks.push({ x, z, r });
  plazaBlocks.push(...blocks);
  // 轉移門的台階、店前的花壇和幾棵沒有樹池的大樹。
  blocks.push(
    { x: 0, z: 0, r: 5.7 },
    ...plazaTrees.map(([x, z]) => ({ x, z, r: 0.75 })),
    ...plazaBeds.map(([x, z]) => ({ x, z, r: 1.75 })),
  );
  for (const s of [-1, 1]) {
    const [x, , z] = point(step, 121.35, s * 3.6);
    blocks.push({ x, z, r: 1.5 });
  }
  const around = (x, z, r) => blocks.filter((b) => Math.hypot(b.x - x, b.z - z) < b.r + r);
  // 松鼠的路線。沿樹池邊緣跳半圈，或跳下來在附近找吃的再回去。
  const rim = 1.32;
  function scamper(o, eye) {
    const { tree } = o,
      route = [];
    const edge = (a) => ({ x: tree.x + rim * sin(a), z: tree.z + rim * cos(a), y: groundY(tree.x, tree.z) + 0.55 });
    let a = Math.atan2(o.x - tree.x, o.z - tree.z);
    const along = (to) => {
      const n = Math.max(1, Math.round((Math.abs(to - a) * rim) / 0.3)),
        from = a;
      for (let i = 1; i <= n; i++) route.push(edge(from + ((to - from) * i) / n));
      a = to;
    };
    if (eye) {
      const away = Math.atan2(tree.x - eye.x, tree.z - eye.z);
      along(a + Math.atan2(sin(away - a), cos(away - a)));
      return route;
    }
    const side = o.rand() < 0.5 ? -1 : 1;
    if (o.rand() < 0.5) {
      along(a + side * o.between(0.7, 2.6));
      return route;
    }
    // 落地後最多離樹四米，一路避開花圃和人走的東西。
    const near = around(tree.x, tree.z, 6);
    const clear = (x, z) => !near.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + 0.12);
    const out = [];
    let r = 2.05,
      b = a;
    for (let i = 0; i < 40 && out.length < 9; i++) {
      const nr = i ? Math.min(4.6, Math.max(2.05, r + o.between(-0.3, 0.42))) : r,
        nb = i ? b + side * o.between(0.02, 0.13) : b,
        x = tree.x + nr * sin(nb),
        z = tree.z + nr * cos(nb);
      if (!clear(x, z)) {
        if (!i) break;
        continue;
      }
      out.push({ x, z, y: groundY(x, z) });
      r = nr;
      b = nb;
    }
    if (out.length < 3) {
      along(a + side * o.between(0.7, 2));
      return route;
    }
    route.push(...out, ...out.slice(0, -1).reverse(), edge(a));
    return route;
  }
  return { ground: groundY, around, scamper };
}

export function buildPlazaProps(scene, sun) {
  const root = group(scene);
  root.name = 'floor43_plaza_props';
  const aerial = group(scene);
  aerial.name = 'floor43_plaza_aerial';
  const inlays = group(scene);
  inlays.name = 'floor43_plaza_inlays';
  // 城門附近演小劇場時，動物要離開廣場，所以不放在廣場那一組裡。
  const animalGroup = group(scene);
  animalGroup.name = 'floor43_plaza_animals';

  const spots = makePlacements();
  buildPlazaInlays(inlays);
  buildAerialProxy(aerial, spots);
  // 花園從高空也看得見，五片花瓣對著五片花海。
  const garden = group(scene);
  garden.name = 'floor43_plaza_garden';
  const beds = group(garden);
  let planting = null;
  const arrive = (set) => {
    set.visible = false;
    announce(set);
  };
  // 花園的程式也到用得著才載入，不佔用街景出現前的時間。傳回動物要繞開的花圃和攤位。
  const plant = () =>
    (planting ??= import('./plaza-garden.js').then(({ plantGarden }) => {
      const solid = plantGarden(beds, spots);
      arrive(beds);
      return solid;
    }));

  // 燈光先到，擺設做好後整批擺上。放在動物之後，沿用原本的先後次序。
  const still = group(root);
  let assembled = null;
  const layout = [
    ['fountain', spots.fountains],
    ['gazebo', spots.gazebos],
    ['planterBench', spots.planterBenches],
    ['parkBench', spots.benches],
    ['streetlamp', spots.lamps],
    ['handcart', spots.handcarts],
    ['pushcart', spots.pushcarts],
    ['noticeBoard', spots.noticeBoards],
    ['signpost', spots.signposts],
    ['marketProps', spots.marketProps],
    ['planterUrn', spots.urns],
    ['mapLectern', spots.mapLecterns],
    ['bistroSet', spots.bistros],
    ['bollard', spots.bollards],
    ['wishingWell', spots.wells],
    ['sundial', spots.sundials],
    ['telescope', spots.telescopes],
    ['mailbox', spots.mailboxes],
    ['musicianCorner', spots.musicians],
  ];
  const alive = new Set(['shibaDog', 'tabbyCat', 'cityPigeon', 'redSquirrel']);
  let zoo = null;
  const flock = [
    ['shibaDog', spots.dogs],
    ['tabbyCat', spots.cats],
    ['cityPigeon', spots.pigeons],
    ['redSquirrel', spots.squirrels],
  ];
  function streetlight() {
    const light = new Batch();
    for (const { x, z, ry } of spots.lamps) {
      const y = groundY(x, z);
      for (const s of [-1, 1]) shine(light, x + s * 0.78 * cos(ry), y + 3.1, z - s * 0.78 * sin(ry), 1.5);
      spill(light, x, y + 0.06, z, 4.6);
    }
    light.finish(still, false);
  }
  const announce = (detail) => window.dispatchEvent(new CustomEvent('floor43-props-built', { detail }));

  // 擺設和動物都由背景執行緒製作。主執行緒只還原、擺放，每件之間讓出畫面。
  // 街景先顯示時，做好一件送出一件。
  let piecemeal = false;
  function assemble() {
    const pause = () => new Promise((next) => setTimeout(next));
    streetlight();
    still.visible = piecemeal;
    // 先按固定次序留好位置。街景先顯示時各件同時等候，做好一件擺一件，不被最慢的擋住。
    const each = (rows, place) => {
      const slots = rows.map((row) => [...row, group(place)]);
      const put = async ([name, list, slot], done) => {
        try {
          const made = await restore(name, await forged(name)),
            set = alive.has(name) ? zoo.join(slot, name, made, list) : scatterPrototype(slot, made, list, 'plaza_' + name);
          if (set) done(set);
        } catch (err) {
          console.warn('[floor-043] failed to build plaza prop:', name, err);
          landed(name);
        }
        await pause();
      };
      return async (done) => {
        if (piecemeal) await Promise.all(slots.map((slot) => put(slot, done)));
        else for (const slot of slots) await put(slot, done);
      };
    };
    const furnish = async () => {
      await each(layout, still)(piecemeal ? arrive : () => {});
      if (!piecemeal) announce(still);
    };
    const populate = async () => {
      await each(flock, animalGroup)((herd) => {
        // 會動的角色不寫入靜態間接光。
        herd.traverse((o) => (o.userData.lively = true));
        arrive(herd);
      });
    };
    fixtures();
    animals();
    // 花園和其他擺設一樣，街景先顯示時稍後才放進來。動物要避開花圃，等花園定案才上場。
    const planted = piecemeal
      ? new Promise((open) => window.addEventListener('floor43-open', open, { once: true })).then(plant)
      : plant();
    const props = Promise.all([furnish(), planted]);
    const lively = () =>
      planted.then((solid) => {
        zoo = menagerie(sun, terrain(spots, solid));
        return populate();
      });
    return {
      get zoo() {
        return zoo;
      },
      props,
      all: piecemeal ? Promise.all([props, lively()]) : props.then(lively),
    };
  }

  let previous = Infinity;
  return (p, atlas, id, swift, touring = false) => {
    if (!assembled) piecemeal = swift;
    const isM02 = id === 'M02',
      distance = Math.hypot(p.x, p.z);
    const nearCity = !atlas && distance < 220;
    // 從花海走近時提早開工，走到看得見的地方已經擺好。
    const approaching = !atlas && distance < 420 && previous > distance && previous - distance < 30;
    previous = distance;
    inlays.visible = isM02 || (!atlas && Math.hypot(p.x, p.z) < 420);
    aerial.visible = isM02;
    const onTour = touring && !atlas && !nearCity;
    root.visible = nearCity;
    animalGroup.visible = nearCity || onTour;
    garden.visible = nearCity || isM02;
    if (isM02) plant();
    if (nearCity || approaching || onTour) assembled ??= assemble();
    return nearCity || onTour ? assembled : null;
  };
}
