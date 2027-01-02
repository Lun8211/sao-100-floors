// 把背景執行緒做好的模型還原成網格和材質。街上的動物、望遠鏡都用它。
import { tintedGlass } from './glass.js';
import { T } from './kit.js';
import { dock, landed } from './crew.js';
import { lite } from './lite.js';
import { unfuse } from './fused.js';

// 任何一件透射材質都會讓渲染器把整座廣場多畫一遍。玻璃另行分步繪製，
// 花瓣只有微弱透光，近看也分不出差別，直接關閉。
function plainGlass(mat) {
  if (!(mat.transmission > 0)) return;
  if (mat.transmission > 0.3) mat.userData.glass ??= tintedGlass(mat);
  mat.transmission = 0;
  mat.thickness = 0;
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
