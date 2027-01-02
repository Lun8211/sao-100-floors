// 主角在水裡的動作：踩水、蛙泳、捷泳，還有從水裡撐上岸。共用動作庫沒有游泳片段，這裡在它更新完以後直接擺骨頭。
// 每段肢體只給一個方向，用身體自己的座標表示：左、頭頂、胸口。換成別的骨架長度也不會散掉。
import { T } from './kit.js';

const { sin, cos, min, max, PI } = Math;
const TAU = 2 * PI;
const clamp = (v) => min(1, max(0, v)),
  smooth = (v) => ((v = clamp(v)), v * v * (3 - 2 * v)),
  mix = (a, b, t) => a + (b - a) * t,
  blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
// 時間軸上的幾個姿勢，依序補間。每一格是 [時間, 值]。
function keyed(list, t) {
  let i = 1;
  while (i < list.length - 1 && list[i][0] < t) i++;
  const [a, u] = list[i - 1],
    [b, v] = list[i];
  return blend(u, v, smooth((t - a) / (b - a)));
}
// 一個姿勢的內容。lean 是往前趴多少，roll 是繞著身體長軸轉，twist 是轉頭換氣，look 是抬頭。
const LIMBS = ['armL', 'foreL', 'armR', 'foreR', 'thighL', 'calfL', 'thighR', 'calfR'];
const flip = ([x, y, z]) => [-x, y, z];
// 蛙泳：滑行、外划、內夾、前伸，腿在前伸時收起再蹬夾。
const pull = {
  arm: [[0, [0.12, 0.98, 0.1]], [0.26, [0.14, 0.98, 0.1]], [0.44, [0.86, 0.5, 0.3]], [0.58, [0.62, -0.3, 0.72]], [0.7, [0.32, -0.1, 0.94]], [0.86, [0.16, 0.9, 0.36]], [1, [0.12, 0.98, 0.1]]],
  fore: [[0, [0.02, 0.99, 0.08]], [0.26, [0.06, 0.99, 0.08]], [0.44, [0.6, 0.5, 0.6]], [0.58, [-0.35, 0.55, 0.75]], [0.7, [-0.4, 0.86, 0.3]], [0.86, [-0.04, 0.99, 0.12]], [1, [0.02, 0.99, 0.08]]],
  thigh: [[0, [0.1, -1, 0]], [0.52, [0.12, -0.99, 0.02]], [0.72, [0.42, -0.78, 0.42]], [0.84, [0.5, -0.84, 0.16]], [0.95, [0.16, -0.98, 0]], [1, [0.1, -1, 0]]],
  calf: [[0, [0.02, -1, -0.02]], [0.52, [0.02, -0.97, -0.2]], [0.72, [0.12, -0.3, -0.95]], [0.84, [0.62, -0.72, -0.32]], [0.95, [0.02, -1, -0.04]], [1, [0.02, -1, -0.02]]],
};
function breast(p) {
  const armL = keyed(pull.arm, p),
    foreL = keyed(pull.fore, p),
    thighL = keyed(pull.thigh, p),
    calfL = keyed(pull.calf, p),
    // 內夾時上身抬起來換氣。
    breath = Math.exp(-(((p - 0.6) / 0.13) ** 2));
  return { armL, foreL, armR: flip(armL), foreR: flip(foreL), thighL, calfL, thighR: flip(thighL), calfR: flip(calfL), lean: 1.36 - 0.42 * breath, roll: 0, twist: 0, look: 0.62 + 0.34 * breath, rise: 0.17 * breath };
}
// 捷泳：兩臂輪流划到大腿，再彎著肘從水面上提到前方。身體跟著左右轉，兩腿小幅打水。
const reach = {
  arm: [[0, [0.12, 0.98, 0.12]], [0.18, [0.16, 0.9, 0.4]], [0.34, [0.3, 0.1, 0.95]], [0.5, [0.24, -0.86, 0.42]], [0.62, [0.42, -0.78, -0.46]], [0.76, [0.56, 0.04, -0.98]], [0.9, [0.36, 0.86, -0.5]], [1, [0.12, 0.98, 0.12]]],
  fore: [[0, [0.02, 0.99, 0.1]], [0.18, [0.02, 0.72, 0.68]], [0.34, [-0.26, -0.36, 0.88]], [0.5, [0.04, -0.98, 0.14]], [0.62, [0.2, -0.95, -0.2]], [0.76, [0.3, 0.34, 0.42]], [0.9, [0.02, 0.94, 0.3]], [1, [0.02, 0.99, 0.1]]],
};
function crawl(p) {
  const q = (p + 0.5) % 1,
    side = (k, t) => ((sin(t * TAU * 3 + k) + 1) / 2) * 0.34 - 0.17,
    kl = side(0, p),
    kr = side(PI, p);
  return {
    armL: keyed(reach.arm, p), foreL: keyed(reach.fore, p), armR: flip(keyed(reach.arm, q)), foreR: flip(keyed(reach.fore, q)),
    thighL: [0.07, -1, kl], calfL: [0.04, -1, kl - 0.16], thighR: [-0.07, -1, kr], calfR: [-0.04, -1, kr - 0.16],
    lean: 1.42, roll: 0.5 * sin((p - 0.06) * TAU), twist: 0.9 * smooth((sin((p - 0.1) * TAU) - 0.2) / 0.7), look: 0.42, rise: 0.02 * sin(p * TAU * 2),
  };
}
// 踩水：上身直立，兩手在胸前劃八字，兩腿輪流畫圈。
function tread(t) {
  const s = sin(t * 2.6),
    c = cos(t * 2.6),
    a = t * 4.1;
  const arm = (k) => [k * (0.72 + 0.12 * s), -0.52, 0.46 + 0.1 * c],
    fore = (k) => [k * (0.34 + 0.42 * s), 0.06 + 0.12 * c, 0.86],
    thigh = (k, f) => [k * (0.34 + 0.14 * sin(f)), -0.8, 0.5 + 0.18 * cos(f)],
    calf = (k, f) => [k * (0.1 - 0.42 * sin(f)), -0.86, -0.34 * cos(f) - 0.16];
  return { armL: arm(1), foreL: fore(1), armR: arm(-1), foreR: fore(-1), thighL: thigh(1, a), calfL: calf(1, a), thighR: thigh(-1, a + PI), calfR: calf(-1, a + PI), lean: 0.2 + 0.03 * s, roll: 0.03 * c, twist: 0, look: 0.1, rise: 0.035 * sin(t * 2.05) };
}
// 撐上岸：兩手搭住岸邊，身體往上拔，一腳先踏上去。
function mount(k) {
  const u = smooth(k / 0.55),
    v = smooth((k - 0.45) / 0.4),
    w = smooth((k - 0.75) / 0.25),
    arm = (s) => blend(blend([s * 0.24, 0.86, 0.5], [s * 0.3, -0.72, 0.62], u), [s * 0.22, -0.97, 0.08], w),
    fore = (s) => blend(blend([s * 0.06, 0.5, 0.86], [s * 0.08, -0.96, 0.2], u), [s * 0.1, -0.98, 0.16], w);
  return {
    armL: arm(1), foreL: fore(1), armR: arm(-1), foreR: fore(-1),
    thighL: blend(blend([0.12, -0.98, 0.1], [0.3, -0.2, 0.95], v), [0.1, -1, 0.04], w), calfL: blend(blend([0.05, -0.94, -0.32], [0.05, -0.98, -0.12], v), [0.06, -1, -0.02], w),
    thighR: blend(blend([-0.12, -0.99, 0], [-0.14, -0.9, 0.42], v), [-0.1, -1, 0], w), calfR: blend(blend([-0.05, -0.92, -0.38], [-0.08, -0.8, -0.6], v), [-0.06, -1, -0.02], w),
    lean: mix(mix(0.12, 0.72, u), 0, max(v * 0.55, w)), roll: 0, twist: 0, look: 0.3 * (1 - w), rise: 0,
  };
}
// 掛在滑索的橫桿上：兩臂拉直，身子被風帶得往後飄，兩腿微微錯開。wind 是滑得多快，零到一。
function dangle(t, wind) {
  const s = sin(t * 2.2),
    c = cos(t * 1.7),
    back = 0.12 + 0.4 * wind,
    arm = (k) => [k * 0.2, 0.96, 0.1 + 0.3 * wind],
    leg = (k, f) => [k * 0.09, -1, -back + 0.06 * f],
    shin = (k, f) => [k * 0.04, -1, -back - 0.34 - 0.1 * f];
  return { armL: arm(1), foreL: [-0.02, 0.99, 0.08 + 0.3 * wind], armR: arm(-1), foreR: [0.02, 0.99, 0.08 + 0.3 * wind], thighL: leg(1, s), calfL: shin(1, s), thighR: leg(-1, c - 0.9), calfR: shin(-1, c), lean: 0.05 + 0.24 * wind, roll: 0.07 * s, twist: 0, look: 0.1 + 0.2 * wind, rise: 0 };
}
// 爬梯子：手腳交替，每爬兩格換一次。y 是離地多高。
function scale(y) {
  const s = sin((y / 1.28) * 2 * PI),
    arm = (k) => [k * 0.2, 0.42 + 0.5 * s * k, 0.62],
    leg = (k) => [k * 0.12, -0.8 + 0.42 * max(0, -s * k), 0.32 + 0.5 * max(0, -s * k)],
    shin = (k) => [k * 0.04, -1, -0.12 - 0.42 * max(0, -s * k)];
  return { armL: arm(1), foreL: [-0.05, 0.72, 0.6], armR: arm(-1), foreR: [0.05, 0.72, 0.6], thighL: leg(1), calfL: shin(1), thighR: leg(-1), calfR: shin(-1), lean: 0.06, roll: 0, twist: 0, look: 0.22, rise: 0 };
}
const NUMS = ['lean', 'roll', 'twist', 'look', 'rise'];
const mingle = (a, b, t) => (t <= 0 ? a : t >= 1 ? b : Object.fromEntries([...LIMBS.map((k) => [k, blend(a[k], b[k], t)]), ...NUMS.map((k) => [k, mix(a[k], b[k], t)])]));

// 骨頭的位置離地多高時，水面剛好到哪裡。
export const float = { tread: -1.33, breast: -1.06, crawl: -1.03, pivot: 0.98 };

export function createSwimmer(avatar) {
  const { bones } = avatar,
    find = (name) => bones[name] ?? avatar.group.getObjectByName(name),
    b = Object.fromEntries(['Pelvis', 'Spine', 'Chest', 'Neck', 'Head', 'ArmL', 'ForearmL', 'HandL', 'ArmR', 'ForearmR', 'HandR', 'ThighL', 'CalfL', 'FootL', 'ToeL', 'ThighR', 'CalfR', 'FootR', 'ToeR'].map((k) => [k, find(k)])),
    ok = Object.values(b).every(Boolean),
    chains = { armL: ['ArmL', 'ForearmL'], foreL: ['ForearmL', 'HandL'], armR: ['ArmR', 'ForearmR'], foreR: ['ForearmR', 'HandR'], thighL: ['ThighL', 'CalfL'], calfL: ['CalfL', 'FootL'], thighR: ['ThighR', 'CalfR'], calfR: ['CalfR', 'FootR'] };
  const base = new T.Quaternion(),
    turn = new T.Quaternion(),
    own = new T.Quaternion(),
    up = new T.Quaternion(),
    from = new T.Vector3(),
    to = new T.Vector3(),
    side = new T.Vector3(1, 0, 0),
    axis = new T.Vector3(),
    lift = new T.Vector3();
  // 動畫播到不動的骨頭不會每幀重寫，要自己把上次的姿勢還原，免得一直疊上去。
  const kept = Object.values(b).filter(Boolean).map((bone) => ({ bone, source: new T.Quaternion(), wrote: new T.Quaternion(0, 0, 0, 0) }));
  const restore = () => kept.forEach((o) => (o.bone.quaternion.equals(o.wrote) ? o.bone.quaternion.copy(o.source) : o.source.copy(o.bone.quaternion)));
  let clock = 0,
    stroke = 0,
    // 三種泳姿各佔多少，平滑過去。
    go = 0,
    fast = 0,
    // 整套水中姿勢蓋過原本動作的比重。
    weight = 0,
    climb = null,
    // 掛在滑索上時滑得多快，沒掛著就是 null。
    hung = null,
    // 雙手抱著東西的比重。
    load = 0,
    pose = null;
  let last = 0,
    held = false;
  // 在世界座標裡再轉一個 q，換算回骨頭自己的旋轉。
  function spin(bone, q, w = 1) {
    bone.getWorldQuaternion(own);
    bone.parent.getWorldQuaternion(up);
    own.premultiply(q);
    own.premultiply(up.invert());
    bone.quaternion.slerp(own, w);
    bone.updateMatrixWorld(true);
  }
  function point(name, dir, w) {
    const [a, c] = chains[name].map((k) => b[k]);
    a.getWorldPosition(from);
    c.getWorldPosition(to);
    to.sub(from).normalize();
    from.set(...dir).normalize().applyQuaternion(base);
    spin(a, turn.setFromUnitVectors(to, from), w);
  }
  function lay(p, w) {
    const { group } = avatar;
    restore();
    group.updateMatrixWorld(true);
    group.getWorldQuaternion(base);
    const root = base.clone();
    // 先把軀幹擺平：原本站直的骨盆往前趴，再繞長軸轉。
    base.multiply(turn.setFromAxisAngle(side, p.lean));
    base.multiply(turn.setFromAxisAngle(axis.set(0, 1, 0), p.roll));
    const whole = base.clone().multiply(root.clone().invert());
    // 繞著腰轉，不是繞著腳底。
    spin(b.Pelvis, whole, w);
    // 胸口微微抬起，頭往前看。
    const across = axis.set(1, 0, 0).applyQuaternion(base).clone();
    const arch = p.lean / 1.4;
    for (const [bone, a] of [[b.Spine, -0.1 * arch], [b.Chest, -0.12 * arch], [b.Neck, -p.look * 0.45], [b.Head, -p.look * 0.55]]) spin(bone, turn.setFromAxisAngle(across, a), w);
    if (p.twist) {
      axis.set(0, 1, 0).applyQuaternion(base);
      spin(b.Neck, turn.setFromAxisAngle(axis, p.twist * 0.4), w);
      spin(b.Head, turn.setFromAxisAngle(axis, p.twist * 0.6), w);
    }
    for (const k of LIMBS) point(k, p[k], w);
    // 腳背打直。
    for (const s of ['L', 'R']) {
      const foot = b['Foot' + s],
        toe = b['Toe' + s];
      foot.getWorldPosition(from);
      toe.getWorldPosition(to);
      to.sub(from).normalize();
      const knee = p['calf' + s];
      from.set(knee[0] * 0.4, knee[1], knee[2] + 0.55 * (1 - arch * 0.8)).normalize().applyQuaternion(base);
      spin(foot, turn.setFromUnitVectors(to, from), w * 0.85);
    }
    for (const o of kept) o.wrote.copy(o.bone.quaternion);
  }
  // 抱著石料：腿照常走，上身往後仰一點，兩臂托在身前。
  function cradle(w) {
    restore();
    avatar.group.updateMatrixWorld(true);
    avatar.group.getWorldQuaternion(base);
    const across = axis.set(1, 0, 0).applyQuaternion(base).clone();
    for (const [bone, a] of [[b.Spine, -0.07], [b.Chest, -0.09], [b.Head, 0.14]]) spin(bone, turn.setFromAxisAngle(across, a * w));
    for (const [s, k] of [['L', 1], ['R', -1]]) {
      point('arm' + s, [k * 0.26, -0.86, 0.44], w);
      point('fore' + s, [k * -0.06, -0.16, 0.98], w);
    }
    for (const o of kept) o.wrote.copy(o.bone.quaternion);
  }
  return {
    ok,
    get busy() {
      return weight > 0.01 || !!climb;
    },
    get climbing() {
      return !!climb;
    },
    // 這一刻該浮多深。rise 是一起一伏。
    get sink() {
      const a = mix(float.tread, mix(float.breast, float.crawl, fast), go);
      return a + (pose?.rise ?? 0);
    },
    // 划手入水的那一下，水花跟著它走。
    get stroke() {
      return { phase: stroke % 1, go, fast };
    },
    hang(wind) {
      hung = wind;
    },
    climb(sec) {
      climb = { t: 0, sec };
    },
    // 抱起或放下。在 update 之後呼叫，在水裡不管用。
    bear(dt, on) {
      if (!ok) return;
      load += ((on ? 1 : 0) - load) * (1 - Math.exp(-9 * dt));
      if (weight > 0.01) return void (load = 0);
      if (load > 0.01) cradle(load);
      else if (load) ((load = 0), restore());
    },
    // mode 是現在的狀態，speed 是實際游多快。在 avatar.update 之後呼叫。
    update(dt, { swimming, speed }) {
      clock += dt;
      if (!ok) return;
      const rate = 1 - Math.exp(-4.5 * dt);
      go += ((speed > 0.35 ? 1 : 0) - go) * rate;
      fast += ((speed > 2.25 ? 1 : 0) - fast) * rate;
      stroke += dt * mix(0.72, 1.02, fast) * (speed > 0.35 ? 1 : 0.5);
      if (climb && (climb.t += dt) >= climb.sec) climb = null;
      const want = swimming || climb || hung !== null ? 1 : 0;
      // 剛鬆手的時候還是掛著的樣子，慢慢放下來，不能閃出一格泳姿。
      held = hung !== null || (held && !swimming && !climb && weight > 0.02);
      weight += (want - weight) * (1 - Math.exp(-(want ? 9 : 11) * dt));
      if (weight < 0.01) {
        if (pose) restore();
        return void (pose = null);
      }
      const p = stroke % 1;
      if (hung !== null) last = hung;
      pose = hung !== null || held ? (last?.rung === undefined ? dangle(clock, last) : scale(last.rung)) : climb ? mount(climb.t / climb.sec) : mingle(tread(clock), mingle(breast(p), crawl(p), fast), go);
      lay(pose, weight);
    },
    reset() {
      // 人被換了位置，姿勢也要跟著還原，不然會一直趴著。
      if (pose || load) restore();
      load = 0;
      weight = go = fast = 0;
      climb = pose = hung = null;
      held = false;
    },
    // 雙手的位置，濺水花用。
    hand: (s, out = lift) => b['Hand' + s].getWorldPosition(out),
    // 測試用：直接擺某個姿勢。
    show(kind, k) {
      pose = { breast, crawl, tread, mount, dangle: (u) => dangle(u * 3, u) }[kind](k);
      lay(pose, 1);
      return pose;
    },
  };
}
