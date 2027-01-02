import * as T from '../floor-041/three.module.min.js';
import { weld } from './weld.js';
import { herd } from './herd.js';
import { mend } from './mend.js';

// 廣場擺設和小動物的製作。整件在背景執行緒完成，只送回頂點、貼圖像素和材質參數。
// 每個配方的參數和種子不變，成品與在主執行緒製作時相同。
// 各物件的程式用到才載入，每個執行緒不必把全部物件讀一遍。
const recipes = {
  telescope: async () => (await import('./props/telescope.js')).createLookoutTelescopeAsset({ detail: 'low', seed: 4315 }),
  ...herd,
};

// 將單一物件內共用相同材質的非實例化網格合併，大幅壓低 draw calls；
// 保留既有 InstancedMesh 子節點避免破壞色彩或動態屬性。
function optimizePrototype(root, castShadow = true) {
  root.updateMatrixWorld(true);
  const buckets = new Map();
  const keptInstanced = [];
  const rootInv = root.matrixWorld.clone().invert();
  const relMat = new T.Matrix4();

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry || !obj.geometry.attributes.position) return;
    if (obj.isInstancedMesh) {
      obj.matrixAutoUpdate = true;
      obj.updateMatrixWorld(true);
      relMat.multiplyMatrices(rootInv, obj.matrixWorld);
      keptInstanced.push({
        geo: weld(obj.geometry),
        mat: obj.material,
        count: obj.count,
        rel: relMat.clone(),
        arr: obj.instanceMatrix.array,
        colorArr: obj.instanceColor ? obj.instanceColor.array : null,
      });
      return;
    }
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!mat) return;
    const g = obj.geometry;
    const hasNorm = !!g.attributes.normal;
    const hasUv = !!g.attributes.uv;
    const hasCol = !!g.attributes.color;
    const key = `${mat.uuid}|${hasNorm ? 1 : 0}|${hasUv ? 1 : 0}|${hasCol ? 1 : 0}`;
    if (!buckets.has(key)) buckets.set(key, { mat, hasNorm, hasUv, hasCol, parts: [] });

    const src = g.index ? g.toNonIndexed() : g.clone();
    relMat.multiplyMatrices(rootInv, obj.matrixWorld);
    src.applyMatrix4(relMat);
    if (!src.attributes.normal && hasNorm) src.computeVertexNormals();
    buckets.get(key).parts.push(src);
  });

  const parts = [];
  for (const b of buckets.values()) {
    let totalVerts = 0;
    for (const p of b.parts) totalVerts += p.attributes.position.count;
    if (!totalVerts) continue;
    const pos = new Float32Array(totalVerts * 3);
    const nrm = b.hasNorm ? new Float32Array(totalVerts * 3) : null;
    const uv = b.hasUv ? new Float32Array(totalVerts * 2) : null;
    const col = b.hasCol ? new Float32Array(totalVerts * 3) : null;
    let off = 0;
    for (const p of b.parts) {
      const n = p.attributes.position.count;
      pos.set(p.attributes.position.array, off * 3);
      if (nrm && p.attributes.normal) nrm.set(p.attributes.normal.array, off * 3);
      if (uv && p.attributes.uv) uv.set(p.attributes.uv.array, off * 2);
      if (col && p.attributes.color) {
        const srcCol = p.attributes.color.array;
        if (p.attributes.color.itemSize === 3) col.set(srcCol, off * 3);
        else {
          for (let i = 0; i < n; i++) {
            col[(off + i) * 3] = srcCol[i * 4];
            col[(off + i) * 3 + 1] = srcCol[i * 4 + 1];
            col[(off + i) * 3 + 2] = srcCol[i * 4 + 2];
          }
        }
      }
      off += n;
      p.dispose();
    }
    const merged = new T.BufferGeometry();
    merged.setAttribute('position', new T.BufferAttribute(pos, 3));
    if (nrm) merged.setAttribute('normal', new T.BufferAttribute(nrm, 3));
    else merged.computeVertexNormals();
    if (uv) merged.setAttribute('uv', new T.BufferAttribute(uv, 2));
    if (col) merged.setAttribute('color', new T.BufferAttribute(col, 3));
    // Verify finite bounding box
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    const tris = totalVerts / 3;
    parts.push({ geo: weld(merged), mat: b.mat, castShadow: castShadow && tris <= 24000 });
  }

  // 把原有子 InstancedMesh 一併壓平或轉成可重複貼放清單
  const instanced = keptInstanced.map((it) => ({ ...it, castShadow }));
  return { parts, instanced };
}

// 材質只有數值、顏色和貼圖三種欄位，逐一記下即可在另一端重建。
const skipped = new Set(['uuid', 'id', 'version', 'userData', 'type', 'defines', 'name']);
// raw 為真時貼圖一律交出像素，供 fuse.js 疊成陣列。
function packer(raw) {
  const materials = [],
    textures = [],
    images = [],
    seen = new Map(),
    sides = new Map();
  const once = (list, o, make) => {
    if (!seen.has(o)) {
      seen.set(o, list.length);
      list.push(null);
      list[seen.get(o)] = make();
    }
    return seen.get(o);
  };
  // 畫布翻成貼圖的方向，在這裡送進顯示卡，再以點陣圖移交。主執行緒接手時不必再上傳。
  const bitmap = (img) => {
    const { width, height } = img,
      sheet = new OffscreenCanvas(width, height),
      g = sheet.getContext('2d', { willReadFrequently: false });
    g.globalCompositeOperation = 'copy';
    g.imageSmoothingEnabled = false;
    g.setTransform(1, 0, 0, -1, 0, height);
    g.drawImage(img, 0, 0);
    const out = { bitmap: sheet.transferToImageBitmap() };
    sheet.width = sheet.height = 0;
    return out;
  };
  const image = (img, flip) => {
    const key = flip ? 'flipped' : 'plain';
    if (!sides.has(img)) sides.set(img, {});
    return once(images, (sides.get(img)[key] ??= {}), () => {
      const { width, height } = img;
      if (!raw && !img.data && flip && typeof OffscreenCanvas !== 'undefined') return bitmap(img);
      const source = img.data ?? img.getContext('2d').getImageData(0, 0, width, height).data;
      if (!flip) return { width, height, data: source.slice() };
      const data = new source.constructor(source.length),
        row = source.length / height;
      for (let y = 0; y < height; y++) data.set(source.subarray(y * row, (y + 1) * row), (height - 1 - y) * row);
      return { width, height, data };
    });
  };
  const vector = (v) => v.toArray();
  const texture = (t) =>
    once(textures, t, () => {
      if (t.premultiplyAlpha) throw Error('premultiplied ' + t.name);
      const out = { image: image(t.image, t.flipY), values: {} };
      for (const k of ['offset', 'repeat', 'center']) out[k] = vector(t[k]);
      for (const k of [
        'mapping', 'channel', 'wrapS', 'wrapT', 'magFilter', 'minFilter', 'anisotropy', 'format', 'type',
        'rotation', 'generateMipmaps', 'unpackAlignment', 'colorSpace',
      ])
        out.values[k] = t[k];
      return out;
    });
  const material = (m) =>
    once(materials, m, () => {
      const plain = new T[m.type](),
        out = { type: m.type, name: m.name, values: {}, colors: {}, vectors: {}, maps: {} };
      for (const k of Object.keys(m)) {
        const v = m[k];
        if (skipped.has(k)) continue;
        if (v?.isTexture) out.maps[k] = texture(v);
        else if (v?.isColor) out.colors[k] = vector(v);
        else if (v?.isVector2) out.vectors[k] = vector(v);
        else if (v === null || ['number', 'boolean', 'string'].includes(typeof v)) {
          if (v !== plain[k]) out.values[k] = v;
        } else if (Array.isArray(v) && v.every((n) => typeof n === 'number')) out.values[k] = v;
        else if (v !== plain[k] && !v?.isEuler) throw Error(m.type + '.' + k);
      }
      return out;
    });
  const geometry = (g) => {
    const out = { attributes: {}, index: g.index ? g.index.array : null, groups: g.groups };
    for (const [name, a] of Object.entries(g.attributes))
      out.attributes[name] = { array: a.array, size: a.itemSize, normalized: a.normalized };
    return out;
  };
  // 畫布移交後立即清空，不等回收，免得同一張圖佔兩份顯示記憶體。
  const release = () => {
    for (const img of sides.keys()) if (img.getContext) img.width = img.height = 0;
  };
  return { materials, textures, images, material, geometry, release };
}
export const names = Object.keys(recipes);
export async function forge(name, raw = false) {
  const { parts, instanced } = optimizePrototype(await recipes[name](), true),
    p = packer(raw);
  if (name in herd) for (const q of parts) mend(q.geo);
  const out = {
    parts: parts.map((q) => ({ ...q, geo: p.geometry(q.geo), mat: p.material(q.mat) })),
    instanced: instanced.map((q) => ({
      ...q,
      geo: p.geometry(q.geo),
      mat: p.material(q.mat),
      rel: q.rel.elements,
    })),
    materials: p.materials,
    textures: p.textures,
    images: p.images,
  };
  p.release();
  return out;
}
