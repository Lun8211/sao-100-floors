// 載入貼圖與模型，回報真實位元組進度
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Motion, lib } from './motion.js';
import { setHewn } from './fabric.js';
import { loadSkyData } from './world.js';
import { wildModels } from './fauna.js';
import { adaptHero } from './hero.js';
// 共用目錄只讀，選定畫質後只載入一份。
const players = new URL('../../../shared/models/players/', import.meta.url);
const HERO = {
 high: ['hero_kirito.glb', 1522008, '0eb7b76022abbec4b5c36042936a95569e97eeb4484f2564be6bd975e3bf73b8'],
 low: ['hero_kirito_low.glb', 688512, 'f587952bb734883120861993f922f0b30631743bec550181612e30c8a662ca39']
};
const MOTION = 209; // 動作庫 KB
const TEX = { cobble_d: 139, cobble_n: 148, wood_d: 118, wood_n: 32, hewn: 379 }, FILE = { wood_d: 'oak_wood_d', wood_n: 'oak_wood_n' };
const LIGHT = { field: 200, under: 17, gallery: 15, king: 23 }; // 預先烘好的間接光
const GLB = { yandi: 479, osla: 405, sig: 438, marta: 449, nilo: 462, rat: 232, weevil: 136, guard: 483, boss: 385 };
export async function loadAssets(base, onP, low = false) {
  const [file, bytes, digest] = low ? HERO.low : HERO.high;
  const total = bytes / 1024 + [...Object.values(GLB), ...Object.values(TEX), ...Object.values(LIGHT)].reduce((a, b) => a + b) + MOTION; let got = 0; const tex = {}, glb = {}, light = {};
  const grab = async (url, kb) => { let err; for (let t = 0; t < 3; t++) { let n = 0; try { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); if (!r.body || !r.body.getReader) { const b = await r.arrayBuffer(); got += kb; onP(got / total); return b; } const rd = r.body.getReader(), parts = []; let len = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); len += value.length; const k = value.length / 1024; n += k; got += k; onP(Math.min(1, got / total)); } const o = new Uint8Array(len); let p = 0; for (const c of parts) { o.set(c, p); p += c.length; } return o.buffer; } catch (e) { got -= n; err = e; await new Promise(q => setTimeout(q, 600 * (t + 1))); } } throw err; };
  const L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); // 內嵌貼圖改用 <img> 解碼，避開部分環境不允許 fetch(blob:) 的限制
  if (typeof Image !== 'undefined') L.register(p => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: 'img' }; });
  const sky = loadSkyData().catch(() => { }); await Promise.all([sky, grab(new URL('../../floor-029/assets/motion.glb', import.meta.url).href, MOTION).then(b => { lib.m = new Motion(b); }), ...Object.keys({ ...TEX, ...LIGHT }).map(async n => {
    const b = await grab(base + (LIGHT[n] ? 'light/' + n : 'tex/' + (FILE[n] || n)) + '.webp', LIGHT[n] || TEX[n]); let im; const blob = new Blob([b], { type: 'image/webp' }); if (typeof createImageBitmap === 'function') im = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); else im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(blob); });
    const t = new THREE.Texture(im); t.flipY = !(typeof ImageBitmap !== 'undefined' && im instanceof ImageBitmap); t.premultiplyAlpha = false; if (LIGHT[n]) { light[n] = t; return; } t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = n.endsWith('_d') || n === 'hewn' || n === 'pines' ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; tex[n] = t;
  }), ...Object.keys(GLB).map(async n => { const b = await grab(base + n + '.glb', GLB[n]); glb[n] = await L.parseAsync(b, ''); }),
  grab(new URL(file, players).href, bytes / 1024).then(async b => {
    if (b.byteLength !== bytes) throw new Error('Invalid shared player size');
    if (globalThis.crypto?.subtle) {
      const hash = await crypto.subtle.digest('SHA-256', b);
      const hex = Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2,'0')).join('');
      if (hex !== digest) throw new Error('Shared player checksum mismatch');
    }
    glb.hero = adaptHero(await L.parseAsync(b, ''));
  })]);
  Object.assign(glb, wildModels()); /* 高原上的六種怪用程式做，不用下載 */ setHewn(tex.hewn); return { tex, glb, light };
}
