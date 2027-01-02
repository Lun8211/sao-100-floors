// 主線裡有名字的人怎麼站、怎麼走、怎麼看人。樣子在 models/，說什麼在各章的檔案。
import { pose } from '../models/captain.mjs';
import { sin, cos, min, hypot, atan2, clamp, wrap, ease, abs } from '../core/math.mjs';

// f：人形（models/ 的 buildXxx）；stand(x, z)：地面多高；post：平常站的地方 { x, z, face }；idle：平常的姿勢
// near：幾公尺內才畫；pace：走路每秒幾公尺
export function createPerson({ f, scene, stand, post, idle, near = 55, pace = 1.9, name }) {
  const at = { x: post.x, z: post.z };
  f.root.name = name;
  scene.add(f.root, f.world);
  let look = 0,
    turn = post.face,
    want = idle,
    rate = 6,
    facing = null,
    way = [], // 要走過去的點，一個接一個
    speed = pace,
    halt = null, // 停下來等誰
    shown = true;
  const place = () => {
    f.root.position.set(at.x, stand(at.x, at.z), at.z);
    f.root.rotation.y = turn;
  };
  place();
  f.pose(pose(idle), 99, 1);
  const A = {
    root: f.root,
    at,
    figure: f,
    idle,
    get turn() {
      return turn;
    },
    get walking() {
      return way.length > 0;
    },
    // 平常站的地方可以換（下一段故事她改站別處）
    set post(p) {
      post = p;
    },
    get post() {
      return post;
    },
    // 藏起來：還沒出場、已經離開
    show(on) {
      shown = on;
      if (!on) f.root.visible = f.world.visible = false;
    },
    get shown() {
      return shown;
    },
    // 換姿勢；rate 是多快換過去
    act(p, k = 6) {
      want = p;
      rate = k;
    },
    // 整個人轉過去面對誰（一個有 x、z 的東西），null 是轉回原本的方向；now：馬上轉好，換鏡頭時用
    face(p, now = false) {
      facing = p;
      if (now) turn = p ? atan2(p.x - at.x, p.z - at.z) : post.face;
    },
    // 走過去：一個點，或一串點。快慢可以換
    go(to, v = pace) {
      way = [to].flat().filter(Boolean).map(({ x, z }) => ({ x, z }));
      speed = v;
      while (way.length && hypot(way[0].x - at.x, way[0].z - at.z) < 0.08) way.shift();
    },
    // 走到一半：改快慢、停下來看著誰
    pace(v) {
      speed = v;
    },
    pause(on, who = null) {
      halt = on ? who : null;
    },
    // 直接換位置
    put(p) {
      Object.assign(at, { x: p.x, z: p.z });
      if (p.face !== undefined) turn = p.face;
      way = [];
      halt = null;
      place();
    },
    // over：這一格由別人決定 { x, z, f, pose: [姿勢, 速度] }（練習中的艾芮）
    update(dt, clock, p, over = null) {
      const d = hypot(p.x - at.x, p.z - at.z),
        on = shown && d < near;
      f.root.visible = f.world.visible = on;
      if (!on && !way.length) return;
      if (over) {
        Object.assign(at, { x: over.x, z: over.z });
        turn = over.f;
        way = [];
      } else {
        const at0 = halt ?? facing;
        let aim = at0 ? atan2(at0.x - at.x, at0.z - at.z) : post.face,
          step = way.length && !halt ? speed * dt : 0;
        while (way.length && step > 0) {
          const to = way[0],
            left = hypot(to.x - at.x, to.z - at.z),
            go = min(left, step),
            a = atan2(to.x - at.x, to.z - at.z);
          at.x += sin(a) * go;
          at.z += cos(a) * go;
          step -= go;
          if (left > 0.25 || way.length > 1) aim = a;
          if (left - go < 0.01) way.shift();
          else break;
        }
        turn = wrap(turn + wrap(aim - turn) * ease(5, dt));
      }
      place();
      if (!on) return;
      // 有人靠近就看過去；太偏就不轉頭
      const a = wrap(atan2(p.x - at.x, p.z - at.z) - turn),
        see = d < 8 && abs(a) < 1.9 ? clamp(a, -0.95, 0.95) : 0;
      look += (see - look) * ease(4, dt);
      const breath = sin(clock * 1.25 + post.x) * 0.006,
        [q, k] = over?.pose ?? [want, rate];
      f.pose(pose({ ...q, hy: (q.hy ?? 0) + breath, look, nod: (q.nod ?? 0) - (d < 3 ? 0.04 : 0) }), k, dt);
      f.update(dt);
    },
    dispose: () => f.dispose?.(),
  };
  return A;
}
