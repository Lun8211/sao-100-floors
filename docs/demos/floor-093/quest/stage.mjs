// 主線的對話怎麼進行：誰說話、鏡頭在哪裡、什麼時候把操作還給玩家。各章的檔案（gate.mjs、street.mjs）只排順序。
// 一個地圖一份，掛在 zone.folk 上，外殼（game.mjs）只看 near、busy、talk()。
import { pose } from '../core/env.mjs';
import { sin, cos, atan2, hypot, clamp, wrap, max, PI } from '../core/math.mjs';

export const CUT = Symbol('對話被打斷');
const APART = 1.7, // 說話時兩人隔多遠
  NEAR = 2.7; // 走到幾公尺內可以交談
// 玩家聽人說話的站姿：劍收在背上，兩手垂著
const LISTEN = pose({
  hy: -0.02, lean: 0.02, lx: 0.26, ly: 0.83, lz: 0.03, rx: -0.27, ry: 0.84, rz: 0.04, dx: 0, dy: -0.1, dz: 1, nod: 0.06,
});

export function createStage({ zone, ctx }) {
  const { S } = zone,
    { talk: ui, camera } = ctx,
    H = (x, z) => zone.height(x, z);
  let run = 0, // 每一段對話一個編號，被打斷就換號，舊的那一段自己停下來
    busy = false,
    shots = null;
  const me = () => zone.game.player,
    // 站得到、可以互動的東西：{ at: { x, z }, near（幾公尺）, when(), text（提示寫什麼）, act() }
    spots = [];
  const alive = id => id === run && !zone.dead,
    // 等一件事做完；中途被打斷就不再往下走
    until = make => {
      const id = run;
      return new Promise((ok, no) => make(v => (alive(id) ? ok(v) : no(CUT))));
    },
    wait = sec => until(ok => setTimeout(ok, sec * 1000)),
    say = async (who, key, vars) => {
      T.onLine?.();
      if ((await ui.say(who, key, vars)) === null) throw CUT;
    },
    // 回傳選了哪一個（代號）
    ask = async (who, key, picks) => {
      T.onLine?.();
      const i = await ui.ask(who, key, picks);
      if (i === null) throw CUT;
      return picks[i]?.id ?? picks[i];
    };
  // 玩家走到 who 面前站好。鏡頭有兩個：both 從旁邊看兩個人，her 在他身旁看著對方；直式手機太窄，都用 her
  // cut：人直接站好、鏡頭直接換過去，不從背後推。base、spread：只站在對方面前這個方向的左右多少（弧度）
  // side：鏡頭在哪一側，不給就是靠路中央的那一側，才不會卡進牆裡。tall：對方多高（公尺）
  function meet(who, { cut = false, base = null, spread = 0.6, shot = 'her', side = who.at.x > 1 ? -1 : 1, high = 1.62 } = {}) {
    const p = me(),
      a0 = atan2(p.x - who.at.x, p.z - who.at.z),
      a = base === null ? a0 : base + clamp(wrap(a0 - base), -spread, spread),
      to = { x: who.at.x + sin(a) * APART, z: who.at.z + cos(a) * APART },
      walk = max(0.3, hypot(p.x - to.x, p.z - to.z) / 2.6),
      tall = camera.aspect < 1,
      y = H(who.at.x, who.at.z) + high - 1.62,
      // 從對方站的地方算：往他那邊幾公尺、往旁邊幾公尺、多高
      spot = (u, v, h) => [who.at.x + sin(a) * u + side * cos(a) * v, y + h, who.at.z + cos(a) * u - side * sin(a) * v],
      her = tall ? [spot(2.15, 0.5, 1.5), spot(0, 0, 0.98), 46] : [spot(1.95, 0.72, 1.46), spot(0, 0.05, 1.17), 37];
    shots = { her, both: tall ? her : [spot(1.15, 2.75, 1.42), spot(0.78, 0, 1.02), 40] };
    who.face(p, cut);
    zone.perform({
      ...(cut ? { from: to } : {}), to: { ...to, f: wrap(a + PI) }, walk: cut ? 0.01 : walk, dur: Infinity, bare: true, cut,
      pose: () => [LISTEN, 7], view: shots[shot], at: [],
    });
    return walk;
  }
  // 換成另一個鏡頭：her、both，或直接給 [鏡頭, 看向, 視角]
  const look = shot => {
    if (S.act) Object.assign(S.act, { view: typeof shot === 'string' ? shots?.[shot] : shot, cut: true });
  };
  // 鏡頭慢慢回到背後，把操作還給玩家
  const part = () => {
    ui.close();
    if (S.act && S.act.dur === Infinity) S.act.dur = S.act.t + 0.8;
  };
  // 一段戲從頭到尾。中途換地圖、重新開始，或任何一句出錯，都要把操作還回來
  async function play(f) {
    const id = ++run;
    busy = true;
    ui.quiet(true);
    try {
      await f();
    } catch (e) {
      if (e !== CUT) console.error(e);
    } finally {
      if (id === run) {
        busy = false;
        ui.quiet(false);
        part();
      }
    }
  }
  const free = () => S.on && !S.act && !busy && !ctx.world.cleared && me().state === 'free';
  const T = {
    // 每說一句話叫一次：趁畫面停著，先把之後要出場的人做好（street.mjs）
    onLine: null,
    say, ask, wait, until, meet, look, part, play, me, H, spots,
    get busy() {
      return busy;
    },
    close: () => ui.close(),
    // 現在站在哪一個旁邊：最近的那一個。比誓詞板遠就不算
    get near() {
      if (!free()) return null;
      const p = me();
      let best = null,
        far = zone.vow?.gap ?? Infinity;
      for (const s of spots) {
        const d = hypot(p.x - s.at.x, p.z - s.at.z);
        if (d < (s.near ?? NEAR) && d < far && s.when()) [best, far] = [s, d];
      }
      return best;
    },
    talk() {
      const s = T.near;
      if (s) play(s.act);
    },
    // 重新開始這張地圖、離開這張地圖
    reset() {
      run++;
      busy = false;
      ui.quiet(false);
      ui.close();
    },
  };
  return T;
}
