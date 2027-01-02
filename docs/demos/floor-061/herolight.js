// herolight.js — 人物在王的房间里的三盏灯（2026-12-26 从 den.js 搬出来，试看页打王也要用同一份）
//   窗光（2026-12-27）：问他站的那一点现在被哪扇窗照到、什么颜色（lairsun.js 的 ask），那盏「阳光」就从那扇窗的方向、用那个颜色打过来：走过彩色光斑，身上跟着变色
//   人物是一般的材质，要有灯才看得到：高窗的阳光、墙上的灯、四面八方的微光。各多亮＝去问他站的那个地方（lair.at，事先追踪好的光）：走进光柱里会亮，走到柱子后面会暗。王和房间的着色器自己算光，不受影响
import * as THREE from 'three';

const { min, max } = Math;
export function buildHeroLight(R, me) {
  const rim = new THREE.DirectionalLight(0xffe9c8, 1), fill = new THREE.DirectionalLight(0x9fc4d2, 0.8), amb = new THREE.HemisphereLight(0x86aebb, 0x2a5f8c, 0.9), LT = [rim, fill, amb]; rim.position.copy(R.lair.U.uLK.value).multiplyScalar(-100); fill.position.set(-17, 26, 95); R.scene.add(...LT, rim.target, fill.target); R.same(LT);   // 其他画特效的地方也要有一样多盏灯
  const soft = (v, top) => top * (1 - Math.exp(-v / top));   // 再亮也只到 top：夜光藻全亮的时候，黑大衣不会被照成灰蓝色
  const put = (l, v, k, lo0, e, top) => { const m = max(v.x, v.y, v.z, 1e-3); l.color.setRGB(0.42 + 0.58 * v.x / m, 0.42 + 0.58 * v.y / m, 0.42 + 0.58 * v.z / m); l.intensity += (soft(max(lo0, m * k), top) - l.intensity) * e; }, va = new THREE.Vector3(), vb = new THREE.Vector3();
  const WL = R.lair.sun && R.lair.sun.ask ? R.lair.sun : null, at9 = new THREE.Vector3(), c9 = new THREE.Vector3(), d9 = new THREE.Vector3();
  return { LT, rim, hue(dt) {
    const [s, a, p] = R.lair.at(me.x, me.y + 1.1, me.z), e = min(1, dt * 7);
    if (WL) {   // 三道光里最亮的那道决定从哪边打过来，颜色三道加起来
      const L = WL.ask(at9.set(me.x, me.y + 1.2, me.z)), ty = R.lair.U.uLT.value.y; let best = 0, top = -1; c9.set(0, 0, 0); L.forEach((q, i) => { c9.addScaledVector(q.c, ty); const v = max(q.c.x, q.c.y, q.c.z); if (v > top) { top = v; best = i; } });
      if (top > 0.03) { d9.copy(WL.U.uSK.value[best]).multiplyScalar(-100); rim.position.lerp(d9, min(1, dt * 5)); } c9.addScaledVector(s, 0.6); put(rim, c9, 0.62, 0, min(1, dt * 9), 3.4);
    } else put(rim, s, 2.7, 0, e, 3.2);
    va.copy(a).addScaledVector(p, 0.6); put(amb, va, 3.2, 1.25, e, 2.0);   /* 新房间很暗：微光的底加到两倍多，黑大衣才看得出衣褶 */ vb.copy(p).multiplyScalar(1.6).addScaledVector(a, 0.8); put(fill, vb, 2.2, 1.10, e, 1.75); } };
}
