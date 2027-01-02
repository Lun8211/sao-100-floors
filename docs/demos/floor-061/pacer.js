// pacer.js — 画面的步调（2026-12-27）
//   显卡来不及的时候，浏览器会先收下好几格的活，再一次停很久：17、17、78 毫秒……平均不慢，看起来却一顿一顿的
//   这里每送出一格就放一个记号；显卡还欠着两格没画完，就先不送新的 → 每一格隔得差不多久
//   动作走多快也跟着抹平：一格 17、一格 33 交替时，人和王每格都走 25 毫秒的份，不会一快一慢（总时间不变）
//   用法：const P = buildPacer(renderer)；每次轮到画：if (!P.go(现在)) return; P.gap＝真的隔了几毫秒、P.dt＝动作走几秒；画完 P.done()；隔很久没画（看地图、换分页）P.reset()
export function buildPacer(r, { most = 2 } = {}) {
  const gl = r.getContext(), can = typeof gl.fenceSync === 'function', Q = []; let last = 0, sm = 0, debt = 0, skip = 0; const drop = () => { while (Q.length) gl.deleteSync(Q.shift()); };
  const P = {
    gap: 0, dt: 0, most, on: can,
    go(now) {
      if (P.on) { while (Q.length && gl.getSyncParameter(Q[0], gl.SYNC_STATUS) === gl.SIGNALED) gl.deleteSync(Q.shift()); if (Q.length >= P.most && skip < 5) { skip++; return false; } }   // 最多等五次（约八十毫秒）：记号一直不来也不会停住
      skip = 0; const g = last ? now - last : 16.7; last = now; P.gap = g;
      if (g > 120 || !sm) { sm = Math.min(g, 50); debt = 0; P.dt = sm / 1000; return true; }   // 停了很久：不补
      sm += (g - sm) * 0.18; debt += g - sm; const pay = debt * 0.12; debt -= pay; P.dt = Math.min(0.05, Math.max(0.002, (sm + pay) / 1000)); return true;
    },
    done() { if (!P.on) return; const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (s) Q.push(s); gl.flush(); },
    reset() { last = 0; sm = 0; debt = 0; skip = 0; drop(); },
    get owe() { return Q.length; },
  };
  return P;
}
