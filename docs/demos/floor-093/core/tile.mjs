// 把載好的圖做成可以重複鋪的貼圖。圖在 stone.mjs 載入。
import * as THREE from 'three';
import { stones } from './stone.mjs';

const maps = {};
// sharp：斜著看時多取幾點才清楚。地面需要，直立的牆與樹幹不必
export function tiled(image, sharp = 8) {
  const t = new THREE.Texture(image);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = sharp;
  t.needsUpdate = true;
  return t;
}
// 依世界座標貼的圖，各地圖共用一張；沒有載到是 null，材質會改用素色
// 地面用的斜著看也要清楚；DATA 不是顏色，不做換算；其中只有明暗的（ONE）顯示卡只存一格，省四分之三
const FLAT = ['frost', 'petals', 'rime', 'slab'],
  DATA = ['rime', 'slab', 'cloud'],
  ONE = ['rime', 'slab'];
// Blender 算好的光（tools/lab/light/）。是數字不是顏色；不縮小、不重複
export const baked = name => {
  if (!stones()[name]) return null;
  return (maps[name] ??= Object.assign(new THREE.Texture(stones()[name]), {
    colorSpace: THREE.NoColorSpace, flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, needsUpdate: true,
  }));
};
export const tile = name => {
  if (!stones()[name]) return null;
  if (!maps[name]) {
    const t = (maps[name] = tiled(stones()[name], FLAT.includes(name) ? 8 : 3));
    if (DATA.includes(name)) t.colorSpace = THREE.NoColorSpace;
    if (ONE.includes(name)) t.format = THREE.RedFormat;
  }
  return maps[name];
};
