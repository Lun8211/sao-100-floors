// 先在顯示卡上準備好。東西第一次出現的那一格，形狀與貼圖才會送進顯示卡、畫法才會編好，畫面會頓一下。這裡提早把它們畫一次。
//   const undo = fill(root)：把「現在是空的」特效暫時放一個進去，暖機時才真的畫得到；畫完叫 undo()
//   const primer = createPrimer({ renderer, scene, camera })；primer.add(root)；每格叫 primer.step()：已經在玩的時候，一格準備一兩件
import { PerspectiveCamera } from 'three';

// 正在暖機：這段時間什麼都要畫到，core/one-pass.mjs 先不要把畫面外的角色拿掉（2026-12-25 漏了這個，十三劍打到一半才準備隊友的形狀）
export const warming = { on: 0 };

export function fill(root) {
  const undo = [];
  warming.on++;
  root.traverse(o => {
    const g = o.geometry;
    if (!g) return;
    if (o.isInstancedMesh) {
      if (!o.count) {
        o.count = 1;
        undo.push(() => (o.count = 0));
      }
    } else if (g.isInstancedBufferGeometry && !g.instanceCount) {
      g.instanceCount = 1;
      undo.push(() => (g.instanceCount = 0));
    }
    const { start, count } = g.drawRange;
    if (!count) {
      g.setDrawRange(0, 3);
      undo.push(() => g.setDrawRange(start, 0));
    }
  });
  return () => {
    warming.on--;
    for (const f of undo) f();
  };
}

// 這些東西用到的貼圖，每張一次。直接掛在材質上的，和自己加進著色器的都算（後者要先 renderer.compile 過才找得到）
export function pictures(renderer, list) {
  const out = new Set(),
    seen = new Set();
  for (const o of list)
    for (const m of [o.material].flat()) {
      if (!m || seen.has(m)) continue;
      seen.add(m);
      const own = Object.values(renderer.properties.get(m).uniforms ?? {}).flatMap(u => u?.value ?? []);
      for (const v of [...Object.values(m), ...own]) if (v?.isTexture && !v.isRenderTargetTexture) out.add(v);
    }
  return out;
}

const LAYER = 30,
  A_FRAME = 2; // 一格最多準備幾件

export function createPrimer({ renderer, scene, camera }) {
  const eye = new PerspectiveCamera();
  let queue = [];
  return {
    get left() {
      return queue.length;
    },
    add(root) {
      root.traverse(o => {
        if (o.isMesh || o.isPoints || o.isLine) queue.push(o);
      });
    },
    // 在這一格正式開畫之前叫：畫出來的東西馬上會被正式畫面蓋掉，看不到
    step(many = A_FRAME) {
      const now = [];
      while (queue.length && now.length < many) {
        const o = queue.shift();
        let top = o;
        while (top.parent) top = top.parent;
        if (top === scene) now.push(o); // 等的時候已經換地圖的就不管
      }
      if (!now.length) return;
      const undo = [],
        set = (o, k, v) => {
          const was = o[k];
          o[k] = v;
          undo.push(() => (o[k] = was));
        };
      for (const o of now) {
        undo.push(fill(o));
        set(o, 'frustumCulled', false);
        for (let q = o; q !== scene; q = q.parent) if (!q.visible) set(q, 'visible', true);
        set(o.layers, 'mask', 1 << LAYER);
      }
      // 燈要一起算進去，畫法才會和正式畫面同一套
      scene.traverse(o => {
        if (o.isLight) set(o.layers, 'mask', o.layers.mask | (1 << LAYER));
      });
      set(scene, 'onBeforeRender', () => {});
      set(scene, 'onAfterRender', () => {});
      eye.copy(camera, false);
      eye.layers.set(LAYER);
      try {
        renderer.render(scene, eye);
      } finally {
        for (const f of undo.reverse()) f();
      }
    },
    clear() {
      queue = [];
    },
  };
}
