import * as T from '../floor-041/three.module.min.js';

// 五行世界的樹幹與岩石層層相疊，著色又重。先只寫深度，再畫顏色時
// 被擋住的像素直接略過。最後留下的仍是同一個表面，畫面不變。
export const front = { on: false };
const shells = new Map();
function shell(side) {
  if (!shells.has(side))
    shells.set(
      side,
      new T.ShaderMaterial({
        side,
        colorWrite: false,
        // 往後推一點，確保原物件自己能通過深度測試。
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 4,
        // 位置算法須與原材質相同，直接沿用渲染器的片段。
        vertexShader: `
#include <common>
void main(){
#include <begin_vertex>
#include <project_vertex>
}`,
        fragmentShader: 'void main(){gl_FragColor=vec4(0.);}',
      }),
    );
  return shells.get(side);
}
// 掛在原物件底下，矩陣、數量、外框和圖層都讀原物件的，不另存一份。
export class Front extends T.InstancedMesh {
  // always 給城裡的牆和地面用，走到哪裡都先寫深度。
  constructor(source, always = false) {
    super(source.geometry, shell(source.material.side), 0);
    this.source = source;
    this.always = always;
    this.instanceMatrix = source.instanceMatrix;
    this.layers = source.layers;
    this.renderOrder = -2;
    this.userData.live = true;
  }
  // 原材質還在背景編譯時也不可先寫深度，否則會留下空洞。
  get visible() {
    return (front.on || this.always) && this.source.visible && this.source.material.visible;
  }
  set visible(v) {}
  get count() {
    return this.source.count;
  }
  set count(v) {}
  get frustumCulled() {
    return this.source.frustumCulled;
  }
  set frustumCulled(v) {}
  get boundingSphere() {
    return this.source.boundingSphere;
  }
  set boundingSphere(v) {}
  computeBoundingSphere() {
    this.source.computeBoundingSphere();
  }
  raycast() {}
}
// 每多畫一批，處理器就多一次開銷。只挑擋得住大片畫面的大樹和岩壁，
// 零碎的樹根與碎石不值得。寬高相乘再累加，低於門檻的略過。
const WORTH = 1000;
export function inFront(source) {
  const { geometry, instanceMatrix, count } = source;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const size = geometry.boundingBox.getSize(new T.Vector3()).toArray();
  let area = 0;
  for (let i = 0; i < count; i++) {
    const m = instanceMatrix.array.subarray(i * 16, i * 16 + 12);
    const [, middle, long] = size
      .map((n, k) => n * Math.hypot(m[k * 4], m[k * 4 + 1], m[k * 4 + 2]))
      .sort((p, q) => p - q);
    area += middle * long;
  }
  if (area >= WORTH) source.add(new Front(source));
}
