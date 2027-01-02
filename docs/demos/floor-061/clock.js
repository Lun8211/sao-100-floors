// clock.js — 世界的钟（2026-12-25，拍照模式要「定格」）
//   水、云、花瓣、灯火、旗子、路人、船、风都看这一支，不直接看 performance.now()。平常它就是真的时间；
//   拍照模式（photo.js）可以让它停住，或一小步一小步走（慢快門：一张照片里叠进两三秒的水流）。
//   换精细度的淡入淡出不看这支：定格的时候镜头照样能走，走近的东西照样要慢慢变清楚
let held = null, off = 0;   // held＝停在哪一刻（毫秒）；off＝一共停过多久，接着走的时候才不会跳一段
export const worldNow = () => (held === null ? performance.now() - off : held);
export const CLOCK = {
  get held() { return held !== null; },
  hold() { if (held === null) held = performance.now() - off; },
  step(ms) { if (held !== null) held += ms; },
  go() { if (held !== null) { off = performance.now() - held; held = null; } },
};
export const WIND_U = { value: 0 };   // 风的时钟（秒）：草、叶子、花的着色器共用这一个；dress.js 每一帧写
