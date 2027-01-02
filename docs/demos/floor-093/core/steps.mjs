// 吃重的工作切成小段做，中間讓畫面動。搭一張地圖要佔住主程式一秒、手機三秒，LINK START 的動畫剛好在那時候播，
// 不切開就停在半路（層主 2026-12-31：「開頭動畫偶爾會卡住」）。
//   const build = inSteps(function* (o) { …; yield; …; return 成品; })
//   build(o)：一口氣做完。換地圖（畫面是黑的）與測試工具用這個
//   yield* within(build, o)：在另一份工作裡分段做；沒有分段的函式就直接叫
//   await breathe(job, room)：一格只做 room(beat) 毫秒，做滿了等下一格。beat 是這台裝置一格幾毫秒（手機省電時會變成 33）
// 工作裡寫 yield 是「這裡可以停」；yield 一個 promise 是「等它好了再往下」，一口氣做完的時候不等。
export const inSteps = job =>
  Object.assign(
    (...a) => {
      const run = job(...a);
      let s;
      do s = run.next();
      while (!s.done);
      return s.value;
    },
    { steps: job },
  );
export function* within(f, ...a) {
  return f.steps ? yield* f.steps(...a) : f(...a);
}

// 等下一格。分頁藏在背景時瀏覽器不給格子，改由計時器叫醒
const frame = () =>
  new Promise(next => {
    const late = setTimeout(() => next(performance.now()), 200);
    requestAnimationFrame(t => {
      clearTimeout(late);
      next(t);
    });
  });
export async function breathe(job, room) {
  let from = await frame(),
    beat = 34;
  const rest = async () => {
    const now = await frame();
    beat = Math.min(beat, now - from);
    from = now;
  };
  for (;;) {
    const { done, value } = job.next();
    if (done) return value;
    if (value) await value;
    if (value || performance.now() - from >= room(beat)) await rest();
  }
}
