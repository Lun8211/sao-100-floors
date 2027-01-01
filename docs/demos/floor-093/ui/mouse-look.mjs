// 電腦：按住滑鼠右鍵拖曳轉視角。鎖定對手的時候右鍵是格擋，照舊；拖到一半被對手盯上，右鍵就變成格擋。
// 正式 Demo 的 ui/input.mjs 也聽滑鼠，這裡先攔下來，它才不會把轉視角的右鍵當成格擋。
export const TURN = 0.0048; // 每 px 幾弧度：轉一圈約 1300 px
export function createMouseLook({ canvas, can, fight, drag, guard }) {
  let on = false,
    x = 0,
    y = 0;
  const down = e => {
      if (e.button !== 2 || !can() || fight()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      on = true;
      x = e.clientX;
      y = e.clientY;
      document.body.classList.add('looking');
    },
    move = e => {
      if (!on) return;
      // 放開的時候滑鼠可能在視窗外，收不到 mouseup
      if (!(e.buttons & 2)) return stop();
      if (fight()) {
        stop();
        return guard();
      }
      drag((e.clientX - x) * TURN, (e.clientY - y) * TURN * 0.8);
      x = e.clientX;
      y = e.clientY;
    },
    stop = () => {
      on = false;
      document.body.classList.remove('looking');
    },
    up = e => e.button === 2 && on && stop();
  canvas.addEventListener('mousedown', down, true);
  addEventListener('mousemove', move);
  addEventListener('mouseup', up);
  addEventListener('blur', stop);
  return {
    get on() {
      return on;
    },
  };
}
