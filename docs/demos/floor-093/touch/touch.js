// 觸控層：把手指翻成 Demo 認得的按鍵事件（ui/input.mjs 讀 event.code）。規則與判定完全不動。
// 團長戰與各張地圖共用這一份：團長戰由 mobile/index.html 掛上，地圖由自己的頁面掛上（見 README「新地圖怎麼接」）。
const { hypot, abs, atan2, sign, exp, PI, min, max, round } = Math;

/* ---------- 數值：移動與閃避 ---------- */
// 搖桿：半徑（px）；推不到兩成當作沒推；推到底開始跑
const R = 58,
  DEAD = 0.22,
  FULL = 0.95;
// 手指移動不到 12 px，仍算點一下
const SLOP = 12;
// 橫式滑動閃避：140 毫秒內移動超過 26 px。從按鍵上滑出要 38 px
const FLICK = 26,
  FLICK_KEY = 38,
  FLICK_MS = 140;
// 直式單手閃避：220 毫秒內滑超過 30 px 並放開才算。手指還按著一律是移動
const SOLO = 30,
  SOLO_MS = 220;
// 橫式轉鏡頭：右半邊拖曳，每 px 幾弧度；180 毫秒內滑一下就放開仍算閃避
const LOOK = 0.0065,
  NOD = 0.0052, // 上下拖曳每 px 幾弧度：抬頭、低頭
  LOOK_MS = 180;
// 直式轉鏡頭：搖桿往左右推時每秒最多轉幾弧度；偏不到 .38（人還是直走）就不轉。站著不動時用第二根手指拖，或按住「視角」鍵拖
const TURN = 1.3,
  LEAN = 0.38;

/* ---------- 要不要顯示觸控 ---------- */
// ?touch=1 一定顯示，?touch=0 一定不顯示
const ask = new URLSearchParams(location.search).get('touch');
// 手機專用的頁面：摸得到就顯示
export const touchable = ask !== null ? ask !== '0' : navigator.maxTouchPoints > 0;
// 電腦與手機共用的頁面：主要用手指操作就給手機版。不能看「有沒有精確指標」：三星等有觸控筆的安卓機會回報有，整個觸控層就不見、不能移動（層主 2026-12-23 回報）
const phone = navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
export const touchOnly =
  ask !== null ? ask !== '0' : navigator.maxTouchPoints > 0 && (phone || matchMedia('(pointer: coarse)').matches);
export const flickParry = new URLSearchParams(location.search).has('parry'); // ?parry=1：試玩手勢版（比照《記憶重組》）：沒有格擋鍵，手指停住＝格擋，金色圈縮到底時往上滑＝彈反
/* ---------- 數值：格擋與彈反（手勢版） ---------- */
// 改這裡之前先看 README「閃避與彈反的時機」。改完要用照真人滑法的 timing 檢查，不能只測筆直的快滑
const HOLD = {
  // 格擋：停住幾毫秒就舉劍、手指抖幾 px 仍算停住、離開幾 px 就放下
  ms: 200, still: 8, leave: 18,
  // 往上滑：剛碰到或正在走路時要滑幾 px、只看最近幾毫秒的移動、剛碰到畫面幾毫秒內算「一碰就滑」
  up: 24, keep: 250, quick: 300,
  // 往上滑可以斜到什麼程度（左右 ÷ 上下）。拇指繞著手掌轉，右手往上滑其實偏右上。
  // 時間對的時候 3.2（離水平 17 度以上都算），因為那時一定彈得開；還沒到時間的快滑 2；慢慢推著走 1.4（寫在 rises）
  fan: 3.2, fanEarly: 2,
  // 命中前幾秒內往上滑就是彈反。從看到圈縮到底到滑出 18 px 約要 .1 秒，前後各容許約 .14 秒
  sure: 0.28,
  // 圈在命中前幾秒縮到底、提早幾秒把提示換成「往上滑」、圈消失後幾毫秒內算「慢了」
  cue: 0.2, hint: 0.42, late: 250,
  // 命中前幾秒內點攻擊不算：最重的一下要揮 .24 秒，揮到一半不能舉劍
  calm: 0.6,
  // 揮劍途中要彈反，最多等幾秒；一碰就往上滑時，命中前幾秒內先舉劍擋著；打完後再舉著幾毫秒
  wait: 0.5, soon: 0.75, after: 260,
  // 劍再幾秒內就落下時，手指一滑就閃、不等放開；這麼多毫秒內滑超過幾 px 才算。
  // 其他時候要放開才算，才不會把「推出去走」當成閃避
  dart: 0.3, dartPx: 26, dartMs: 100,
};

// 手勢版要的規則：格擋可以隨時放下、馬上再舉（hold、rearm）；只有往上滑才算彈反，滑了之後落下的那一擊就是（parry）。只改這一頁記憶體裡的數值，規則檔沒動
// ring()：彈反圈的網格。圈的半徑和「離命中幾秒」是固定的比例（zones/court.mjs），所以讀圈就知道還有幾秒
// more()：金色圈以外也能彈反的一擊（整合版的殘影），回傳 { id, left 還有幾秒 }，沒有就回傳 null。from() 是現在最快落下的是哪一個（'ring' 或它的 id）
//   id 以 shut 開頭：這一擊彈不開（櫻滅打到空中之後的最後一刀）。往上滑只算舉劍擋著，不提示往上滑
// turn()：金色圈現在是第幾擊的。十三劍的圈一劍接一劍、中間不消失，要靠它分開，每一劍才會重新要求往上滑
export function swipeParry(CFG, ring, more = () => null, turn = () => 0) {
  const g = CFG.guard,
    own = Object.values(CFG.moves ?? {}).filter(m => m.parry !== undefined),
    arm = on => {
      for (const m of [g, ...own]) m.parry = on ? 99 : -1;
    };
  let shut = 0,
    from = 'ring'; // shut：圈縮到底的時間
  Object.assign(g, { hold: 0, rearm: -1, cue: HOLD.cue });
  arm(false);
  const gold = () => {
    const c = ring();
    if (!c?.visible) {
      shut = 0;
      return null;
    }
    const u = c.material.uniforms;
    if (!u.uHit.value) {
      shut = 0;
      return (u.uR.value - 0.26) / 1.8 + g.cue;
    }
    shut ||= performance.now();
    return max(0, g.cue - (performance.now() - shut) / 1000);
  };
  return {
    arm,
    turn,
    from: () => from,
    shut: () => from.startsWith('shut'),
    wait(press) {
      const P = CFG.player,
        b = P.buffer;
      P.buffer = HOLD.wait;
      press();
      P.buffer = b;
    },
    left() {
      // wait：按下格擋時人還在揮劍，就等這一下揮完馬上舉劍（原本只等 .22 秒）
      const a = gold(),
        b = more();
      from = b && (a === null || b.left < a) ? b.id : 'ring';
      return from === 'ring' ? a : b.left;
    },
  };
}
const grab = (el, id) => {
  try {
    el.setPointerCapture(id);
  } catch {
    /* 手指剛好離開畫面：照樣處理，不要讓整個手勢失效 */
  }
};
const send = (code, down) =>
  dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true }));
// [類別, 按鍵, 文字, 橫式 [x, y, 大小], 直式 [x, y, 大小]]；x、y 是中心離右下安全區的距離（直式換左手時左右相反，劍技除外：斜斬一律最左、四方最右）
const KEYS = [
  ['attack', 'KeyJ', '攻擊', [72, 70, 86], null],
  ['guard', 'KeyK', '格擋', [160, 50, 68], [58, 128, 88]],
  ['dodge', 'Space', '滑動閃避', [142, 126, 68], [170, 148, 84]],
  ['switch', 'KeyQ', 'Switch', [54, 158, 58], [48, 214, 62]],
  ['skill', 'Digit1', '斜斬', [236, 44, 56], [256, 42, 60]],
  ['skill', 'Digit2', '音速', [226, 112, 56], [186, 42, 60]],
  ['skill', 'Digit3', '垂直', [190, 172, 56], [116, 42, 60]],
  ['skill', 'Digit4', '四方', [126, 206, 56], [46, 42, 60]],
];

// 提到鍵盤的說明改成觸控的說法。語言檔是同一個模組實例，Demo 載入時就會用到
// more、moreEn：使用的頁面自己的說法，中文、英文各一份
export async function words(demo, more = {}, moreEn = {}) {
  const z = Object.values(await import(demo + 'i18n/zh-Hant.mjs'))[0],
    e = Object.values(await import(demo + 'i18n/en.mjs'))[0];
  Object.assign(
    z,
    {
      'title.start': '開始', 'help.moveKeys': '按住拖曳（橫式用左半邊），推到底跑步',
      'help.dodgeKeys': '往一個方向滑一下就放開（橫式用右半邊快滑）', 'help.attackKeys': '直式點一下畫面，橫式按「攻擊」',
      'help.guardKeys': '「格擋」，可以按住', 'help.switchKeys': '「Switch」亮起時可以按',
      'help.otherKeys': '☰ 選單（暫停、靜音、重新開始）；直式按 ⇄ 換左右手',
      'help.note': z['help.note'].replace('按 Q', '按「Switch」'),
      'result.again': '再來一場', 'menu.resume': '繼續戰鬥',
    },
    more,
  );
  Object.assign(
    e,
    {
      'title.start': 'Start', 'help.moveKeys': 'Hold and drag (left half in landscape), push far to run',
      'help.dodgeKeys': 'Flick in a direction (right half in landscape)',
      'help.attackKeys': 'Tap the screen in portrait, Attack button in landscape', 'help.guardKeys': 'Guard button, can be held',
      'help.switchKeys': 'Switch button when lit', 'help.otherKeys': '☰ menu; ⇄ swaps hands in portrait', 'result.again': 'Again',
      'menu.resume': 'Resume',
      'help.note': e['help.note'].replace('press Q', 'press Switch'),
    },
    moreEn,
  );
}

// ally：有沒有隊友，沒有就不放 Switch。給函式時每格問一次（整合版換地圖時會變）
// look()：現在可不可以轉鏡頭（沒有鎖定對手時）。有給才會多出轉鏡頭：橫式在右半邊拖曳；直式跟著搖桿左右轉，或用第二根手指拖曳
// extra：這張地圖多出來的按鍵 { cls, text, wide: [x, y, 大小], tall: [x, y, 大小], press(), show(), can(), look }；show 決定要不要出現，can 決定亮或暗；look 為真時，按住拖曳是轉鏡頭，點一下放開才算按
// words()：按鍵上的字（語言會變時才要給），回傳 { lang, attack, …, tip }；沒給就用中文
// parry：手勢版（試做）。{ ...swipeParry(CFG, ring), fight() }；fight() 是現在有沒有在打，沒在打時停住不會格擋。有給才會啟用，並拿掉格擋鍵
// danger()：眼前的攻擊再幾秒落下，沒有就回傳 null；stuck()：現在不能閃的原因（例如劍技收招中），可以閃就回傳空字串
// tell(字)：要告訴玩家的話（太早、慢了、收招中）交給畫面，寫在角色身上。手指旁邊不寫字（層主 2026-12-24）
export function mountTouch({
  ally = true,
  look = null,
  extra = [],
  parry = null,
  danger = null,
  stuck = null,
  words = null,
  tell = null,
} = {}) {
  const SAY = { attack: '攻擊', switch: 'Switch', dodge: '滑動閃避', hold: '按住格擋\n滑動閃避', early: '太早', late: '慢了' };
  let spoken = null;
  const keys = KEYS.filter(k => (ally || k[0] !== 'switch') && !(parry && k[0] === 'guard'));
  // 手機第一次開：花瓣預設「少」。玩家改過設定就照玩家的
  try {
    const K = 'f093.demo.prefs.v1';
    if (!localStorage.getItem(K)) localStorage.setItem(K, JSON.stringify({ density: 'low' }));
  } catch {
    /* 不能存就用 Demo 的預設 */
  }
  document.body.classList.add('touch');
  const pad = document.createElement('div');
  pad.id = 'pad';
  pad.hidden = true;
  pad.classList.toggle('look', !!look);
  pad.classList.toggle('hands', !!parry);
  pad.innerHTML =
    '<div class="zone"></div><div class="flick"></div><div class="stick"><i></i></div><p class="tip">點：攻擊　滑一下放開：閃避　按住拖：移動' +
    (parry ? '<br>停住不動：格擋　圈縮到底往上滑：彈反' : '') +
    '</p>' +
    keys
      .map(([c, code, t]) =>
        c === 'dodge'
          ? `<div class="dodge" data-code="${code}"><span>${t}</span></div>`
          : `<button type="button" class="${c}" data-code="${code}" aria-label="${t}"><span>${t}</span></button>`,
      )
      .join('') +
    extra.map(x => `<button type="button" class="${x.cls}" aria-label="${x.text}"><span>${x.text}</span></button>`).join('') +
    '<button type="button" class="menu" aria-label="選單"><span>☰</span></button><button type="button" class="hand" aria-label="換左右手"><span>⇄</span></button>';
  document.body.append(pad);
  const $ = s => pad.querySelector(s),
    zone = $('.zone'),
    stick = $('.stick'),
    knob = $('.stick i'),
    btns = keys.map(k => $(`[data-code=${k[1]}]`)),
    skills = btns.filter(b => b.matches('.skill')),
    swap = $('.switch'),
    plus = extra.map(x => $('.' + x.cls));

  /* ---------- 搖桿：按哪裡，圓心就在哪裡 ---------- */
  let sid = null,
    ox = 0,
    oy = 0,
    on = [],
    run = false,
    last = [0, 0],
    lock = 0,
    t0 = 0,
    moved = false,
    dx0 = 0,
    dy0 = 0;
  const solo = () => innerHeight > innerWidth,
    HAND = 'f093.proto.mobile.hand';
  let left = false;
  // solo：直式，單手
  try {
    left = localStorage.getItem(HAND) === 'left';
  } catch {
    /* 用右手 */
  }
  // 操作說明只給還不熟的人看：碰過十幾次畫面就收起來，下次開也不再出現（開始畫面上還查得到）
  const KNOWN = 'f093.proto.mobile.known';
  let touches = 0;
  try {
    pad.classList.toggle('known', localStorage.getItem(KNOWN) === '1');
  } catch {
    /* 每次都顯示 */
  }
  const learn = () => {
    if (++touches !== 14) return;
    pad.classList.add('known');
    try {
      localStorage.setItem(KNOWN, '1');
    } catch {
      /* 這次有效 */
    }
  };
  const rest = () => {
    const p = solo();
    stick.style.left = p ? (left ? '170px' : 'calc(100% - 170px)') : 'calc(var(--l) + 96px)';
    stick.style.top = `calc(100% - var(--b) - ${p ? 150 : 88}px)`;
    knob.style.transform = '';
  };
  const hold = want => {
    for (const k of on) if (!want.includes(k)) send(k, false);
    for (const k of want) if (!on.includes(k)) send(k, true);
    on = want;
  };
  const setRun = v => {
    if (v !== run) {
      run = v;
      send('ShiftLeft', v);
      stick.classList.toggle('run', v);
    }
  };
  function steer(x, y) {
    // 八方向；主要方向放最後，閃避會用最後按下的那個
    const d = hypot(x, y) / R,
      k = d > 1 ? 1 / d : 1;
    knob.style.transform = `translate(${x * k}px, ${y * k}px)`;
    last = [x, y];
    // 真的在走才看得到搖桿：停著、格擋、彈反時都不畫（層主 2026-12-24）
    const still = parked() || d < DEAD;
    stick.classList.toggle('walk', !still);
    if (performance.now() < lock || parked()) return; // 剛滑動閃避：搖桿先不改方向，否則會把閃避帶偏
    if (d < DEAD) {
      hold([]);
      return setRun(false);
    }
    const n = round(atan2(y, x) / (PI / 4)) & 7,
      h = [0, 1, 7].includes(n) ? 'KeyD' : [3, 4, 5].includes(n) ? 'KeyA' : null,
      v = [1, 2, 3].includes(n) ? 'KeyS' : [5, 6, 7].includes(n) ? 'KeyW' : null;
    const want = (abs(x) > abs(y) ? [v, h] : [h, v]).filter(Boolean);
    if (want.length === 2 && on.at(-1) !== want[1] && on.includes(want[1])) {
      send(want[1], false);
      on = on.filter(q => q !== want[1]);
    }
    hold(want);
    setRun(d >= FULL);
  }
  const drop = () => {
    lose(sid);
    sid = null;
    lock = 0;
    stick.classList.remove('on', 'walk');
    hold([]);
    setRun(false);
    rest();
  };
  zone.addEventListener('pointerdown', e => {
    if (sid !== null) {
      // 直式、沒在打：第二根手指轉鏡頭。開打時這根手指改成打鬥用（guardTick）
      if (solo() && look?.()) {
        e.preventDefault();
        grab(zone, e.pointerId);
        if (parry) meet(e, true);
        if (!eye) eye = gaze(e, true);
        return;
      }
      if (parry && solo()) {
        e.preventDefault();
        grab(zone, e.pointerId);
        meet(e, true);
      }
      return;
    }
    e.preventDefault();
    learn();
    sid = e.pointerId;
    t0 = e.timeStamp;
    moved = false;
    dx0 = e.clientX;
    dy0 = e.clientY;
    grab(zone, sid);
    ox = parry ? e.clientX : max(R + 4, e.clientX);
    oy = parry ? e.clientY : min(innerHeight - R - 4, e.clientY);
    stick.style.left = ox + 'px';
    stick.style.top = oy + 'px';
    stick.classList.add('on');
    if (parry) meet(e, solo());
    steer(e.clientX - ox, e.clientY - oy);
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId !== sid) {
      if (eye?.id === e.pointerId) watch(e);
      else if (parry && solo()) slide(e);
      return;
    }
    if (hypot(e.clientX - dx0, e.clientY - dy0) > SLOP) moved = true;
    if (parry && solo()) slide(e);
    steer(e.clientX - ox, e.clientY - oy);
  });
  zone.addEventListener('pointerup', e => {
    if (eye?.id === e.pointerId) return;
    if (parry && solo()) return lift(e);
    if (e.pointerId !== sid || !solo() || e.timeStamp - t0 >= SOLO_MS) return;
    const x = e.clientX - dx0,
      y = e.clientY - dy0;
    if (hypot(x, y) >= SOLO) aim(x, y, e);
    // 直式：滑一下放開是閃避，點一下是攻擊
    else if (!moved) {
      send('KeyJ', true);
      send('KeyJ', false);
    }
  });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'])
    zone.addEventListener(t, e => {
      if (e.pointerId === sid) drop();
      else lose(e.pointerId);
      if (eye?.id === e.pointerId) eye = null;
    });

  /* ---------- 滑動閃避：右半邊快速滑一下，朝滑的方向閃；一次觸碰只閃一次 ---------- */
  const ring = $('.dodge'),
    label = ring.firstElementChild,
    ARROW = { KeyA: '←', KeyD: '→', KeyW: '↑', KeyS: '↓' };
  let shown = 0;
  function dodge(code) {
    lower();
    if (seen) cur.away = true;
    const no = stuck?.() || '';
    const had = on.includes(code);
    if (had) send(code, false); // 重新按下，讓它成為「最後按下的方向」
    send(code, true);
    send('Space', true);
    send('Space', false);
    if (had) on = [...on.filter(k => k !== code), code];
    else send(code, false);
    lock = performance.now() + 130;
    setTimeout(() => {
      if (sid !== null) steer(...last);
    }, 140);
    if (no) say(no);
    flash(ARROW[code]);
  }
  const say = text => tell?.(text);
  // 橫式的提示圈閃一下。直式沒有固定的圈，手指旁邊什麼都不顯示
  const flash = (text, gold) => {
    if (solo()) return;
    label.textContent = text;
    ring.classList.add('hit');
    ring.classList.toggle('swat', !!gold);
    clearTimeout(shown);
    shown = setTimeout(
      () => {
        label.textContent = idle();
        ring.classList.remove('hit', 'swat');
      },
      gold ? 160 : 420,
    );
  };
  const idle = () => (parry ? SAY.hold : SAY.dodge);

  /* ---------- 手勢版（試做）：手指停住＝格擋，金色圈縮到底時往上滑＝彈反 ---------- */
  // 怎麼避免誤觸：停住變成格擋後，推出去就立刻放下劍、開始走路，手指還按著不會閃避；往上滑只有看得到圈時才算彈反
  const why = new Set(),
    fingers = new Map();
  let armed = false,
    seen = false,
    whose = 'ring',
    count = 0,
    gone = -9e9,
    lastUp = -9e9,
    ups = 0; // whose：現在這個圈是誰的；count：是第幾擊的；why：為什麼舉著劍（grip 手指停住、swipe 往上滑過）；armed：滑對時間了，等這一擊落下；gone：圈消失（這一擊落下）的時間
  const guard = (k, on) => {
    const had = why.size;
    if (on) why.add(k);
    else why.delete(k);
    if (!had !== !why.size) parry.wait(() => send('KeyK', why.size > 0));
  };
  const near = sec => {
      const left = parry?.left() ?? null;
      return left !== null && left <= sec;
    },
    busy = () => near(HOLD.calm) && (parry.from?.() ?? 'ring') === 'ring'; // near：看得到圈，而且再幾秒內就會命中。busy：這時點攻擊不算；殘影例外，不然彈開她之後整整半秒不能還手
  const disarm = () => {
      if (armed) {
        armed = false;
        parry.arm(false);
      }
    },
    lower = () => {
      disarm();
      guard('swipe', false);
    };
  // 舉著劍時搖桿不動
  const parked = () => {
    const f = fingers.get(sid);
    return !!parry && solo() && (armed || (!!f && (f.used || f.grip))) && (hold([]), setRun(false), true);
  };
  // f：t0 碰到的時間，x0 y0 碰到的位置，x y 現在；ax ay still 從什麼時候停在這裡；q 最近的移動；can 能不能往上滑，rest 停住算不算格擋；grip gx gy 停住的位置
  // 　 go 第一次動的時間，m0 離開停住位置的時間，far 離開過碰到的位置，used 這一下已經滑過，slow 這一下滑慢了
  const meet = (e, can, rest = can) => {
    const t = performance.now(),
      x = e.clientX,
      y = e.clientY;
    fingers.set(e.pointerId, {
      id: e.pointerId, t0: t, x0: x, y0: y, x, y, ax: x, ay: y, still: t, q: [[t, x, y]], can, rest, grip: false, gx: x, gy: y,
      go: 0, m0: 0, far: false, used: false, slow: false,
    });
  };
  const lose = id => {
    const f = fingers.get(id);
    if (!f) return;
    loosen(f);
    fingers.delete(id);
  };
  const loosen = f => {
    if (!f.grip) return;
    f.grip = false;
    f.m0 = performance.now();
    if (![...fingers.values()].some(o => o.grip)) guard('grip', false);
  };
  function plant(f) {
    // 從手指現在的位置重新算起；直式連搖桿的圓心也移過來
    Object.assign(f, { gx: f.x, gy: f.y, q: [[performance.now(), f.x, f.y]], used: false, slow: false });
    if (f.id !== sid) return void trail.set(f.id, [[performance.now(), f.x, f.y]]);
    if (solo()) {
      ox = f.x;
      oy = f.y;
      stick.style.left = ox + 'px';
      stick.style.top = oy + 'px';
      steer(0, 0);
    }
  }
  function track(f, e) {
    const t = performance.now();
    f.x = e.clientX;
    f.y = e.clientY;
    f.q.push([t, f.x, f.y]);
    while (f.q.length > 2 && t - f.q[1][0] > HOLD.keep) f.q.shift(); // 停著的手指沒有事件，所以留前一點
    if (hypot(f.x - f.ax, f.y - f.ay) > HOLD.still) {
      f.ax = f.x;
      f.ay = f.y;
      f.still = t;
    }
    const d = hypot(f.x - f.x0, f.y - f.y0);
    if (d > HOLD.still) f.go ||= t;
    if (d > SLOP) f.far = true;
    if (seen) cur.rose = max(cur.rose, low(f)[2] - f.y);
  }
  const low = f => (f.grip ? [0, f.gx, f.gy] : f.q.reduce((a, b) => (b[2] > a[2] ? b : a))); // 往上滑從哪裡算起：停住的位置，或最近的最低點
  // 最近 0.1 秒移動了多少
  const burst = f => {
    const t = performance.now(),
      q = f.q.findLast(q => q[0] <= t - HOLD.dartMs) ?? f.q[0];
    return [f.x - q[1], f.y - q[2]];
  };
  const rises = (x, y, left, quick) =>
    y < 0 && abs(x) <= -y * (!quick ? 1.4 : left !== null && left <= HOLD.sure ? HOLD.fan : HOLD.fanEarly);
  function tryUp(f) {
    // 滑的當下就認，不等手指放開。手指停住時看得到圈就算；一碰就滑看 soon；正在走路看 sure，才不會打斷移動
    const left = parry.left(),
      fresh = performance.now() - f.t0 < HOLD.quick;
    if (left === null || f.used || !f.can || !(f.grip || left <= (fresh ? HOLD.soon : HOLD.sure))) return false;
    const [, x, y] = low(f),
      dx = f.x - x,
      dy = f.y - y,
      quick = fresh || hypot(...burst(f)) >= HOLD.dartPx || (f.grip && left <= HOLD.sure);
    if ((quick ? hypot(dx, dy) : -dy) < (f.grip ? HOLD.leave : HOLD.up) || !rises(dx, dy, left, quick)) return false;
    swipe(left, f);
    return true;
  }
  function swipe(left, f) {
    lastUp = performance.now();
    ups++;
    if (f) f.used = true;
    const shut = !!parry.shut?.();
    if (left <= HOLD.sure && !armed && !shut) {
      armed = true;
      parry.arm(true);
    }
    guard('swipe', true);
    parked();
    stick.classList.remove('walk');
    if (shut) return;
    if (armed) flash('↑', true);
    else say(SAY.early);
    cur.up.push([armed ? 'ok' : 'early', left]);
  }
  const slow = () => {
      if (cur.up.some(u => u[0] === 'ok')) return;
      ups++;
      say(SAY.late);
      cur.up.push(['late', seen ? 0 : (gone - performance.now()) / 1000]);
    },
    behind = () => (seen || performance.now() - gone < HOLD.late) && !cur.away; // behind：圈剛消失，而且沒有閃過。已經彈開了還往上滑，就當作沒事，不要往前閃
  function upward(f) {
    // 滑完才認得的往上滑：有圈就舉劍；圈剛消失是慢了，不要往前閃、衝進攻擊裡；其他時候照舊往前閃
    if (!parry) return false;
    const left = parry.left();
    if (left !== null) {
      swipe(left, f);
      return true;
    }
    if (!behind()) return false;
    slow();
    return true;
  }
  function dart(f) {
    // 劍就要落下：不等手指放開就閃
    if (f.used || !solo() || !f.can || !parry.fight()) return false;
    const left = danger?.() ?? null;
    if (left === null || left > HOLD.dart) return false;
    const t = performance.now(),
      [x, y] = burst(f),
      ringed = parry.left();
    if (hypot(x, y) < HOLD.dartPx * (ringed !== null && y < 0 ? 1.4 : 1)) return false; // 看得到圈、又帶一點往上：多看幾 px，弧線可能才正要往上彎
    if (ringed !== null && rises(x, y, ringed, true)) return false; // 往上：那是彈反，交給 tryUp
    if (f.grip) loosen(f);
    f.used = true;
    lastUp = t;
    aim(x, y, { clientX: f.x, clientY: f.y, pointerId: f.id });
    return true;
  }
  function slide(e) {
    // 手指移動。回傳 true：這一下已經處理掉，不要再當成閃避
    const f = fingers.get(e.pointerId);
    if (!f) return false;
    track(f, e);
    if (tryUp(f) || dart(f) || f.used || armed) return true;
    if (f.grip) {
      if (hypot(f.x - f.gx, f.y - f.gy) <= HOLD.leave) return true;
      // 只提示，不擋移動
      if (f.gy - f.y > abs(f.x - f.gx) && parry.left() === null && behind()) {
        slow();
        f.slow = true;
      }
      loosen(f);
      trail.set(f.id, [[e.timeStamp, f.gx, f.gy]]);
      return f.slow;
    }
    if (f.id === sid && solo() && why.has('swipe') && hypot(f.x - ox, f.y - oy) >= SOLO) lower(); // 太早滑、舉著劍等的時候，推出去就改成走路
    return f.slow;
  }
  function lift(e) {
    // 直式放開手指：滑一下是閃避，點一下是攻擊
    const f = fingers.get(e.pointerId);
    if (!f) return;
    track(f, e);
    if (tryUp(f) || f.used || f.slow) return;
    const t = performance.now(),
      tap = t - f.t0 < SOLO_MS;
    if (f.grip && hypot(f.x - f.gx, f.y - f.gy) > HOLD.leave) loosen(f);
    const from = f.m0
      ? t - f.m0 < SOLO_MS && [f.gx, f.gy]
      : (tap || (parry.fight() && f.go && t - f.go < SOLO_MS)) && [f.x0, f.y0]; // 從停住的位置、或碰到的位置滑出去；打鬥時先停一下再滑也算
    if (from && hypot(f.x - from[0], f.y - from[1]) >= SOLO) aim(f.x - from[0], f.y - from[1], e);
    else if (tap && !f.far && !busy()) {
      lower();
      send('KeyJ', true);
      send('KeyJ', false);
    }
  }
  function guardTick() {
    // 每格：停住夠久就格擋；這一擊落下後放下劍；更新提示
    const t = performance.now(),
      left = parry.left(),
      see = left !== null,
      fight = parry.fight();
    const from = see ? (parry.from?.() ?? 'ring') : whose,
      turn = parry.turn?.() ?? 0,
      next = seen && see && (from !== whose || (from === 'ring' && turn !== count));
    if (seen && (!see || next)) {
      gone = t;
      if (!whose.startsWith('shut')) book.push(cur);
    }
    if (see && (!seen || next)) {
      cur = { up: [], rose: 0, from };
      if (next) disarm();
      else if (armed) lower();
    }
    seen = see;
    count = turn;
    whose = from; // 新的圈要重新滑，上一次的不能沿用；下一擊緊接著來時，劍先不放下
    if (!see && t - gone > 150) disarm();
    if ((!see || (!cur.up.length && !parry.shut?.())) && t - max(gone, lastUp) > HOLD.after) guard('swipe', false);
    // 走近敵人時，正在轉鏡頭的手指改成打鬥用。open()：對手不鎖定鏡頭，手指要留著轉鏡頭
    if (fight && eye && !parry.open?.()) {
      const f = fingers.get(eye.id);
      eye = null;
      if (f) plant(f);
    }
    for (const f of fingers.values()) {
      if (f.used && (t - f.still > 80 || t - lastUp > 300)) plant(f);
      if (f.grip) {
        if (!fight) loosen(f);
      } else if (fight && f.rest && !f.used && t - max(f.still, f.t0) >= HOLD.ms && (f.id !== sid || hypot(...last) < R * DEAD)) {
        plant(f);
        f.grip = true;
        guard('grip', true);
        parked();
      }
    }
    pad.classList.toggle('chance', near(HOLD.hint) && !armed && !parry.shut?.());
    pad.classList.toggle('brace', why.size > 0);
    if (!ring.matches('.hit') && label.textContent !== idle()) label.textContent = idle();
  }
  // 試玩紀錄：每個金色圈一筆。up：往上滑了什麼（ok 來得及、early 太早、late 慢了）和離命中幾秒；away：改用閃避；rose：手指往上動過幾 px，用來找「有滑但沒認出來」
  let book = [],
    cur = { up: [], rose: 0 };
  const clear = () => {
    book = [];
  };
  function tally() {
    if (!parry) return '';
    const all = book,
      sum = (book, name) => {
        const pick = k => book.flatMap(r => r.up.filter(u => u[0] === k).map(u => u[1].toFixed(2))),
          part = (n, k) => {
            const a = pick(k);
            return a.length ? `、${n} ${a.length}（${a.join(' ')}）` : '';
          },
          none = book.filter(r => !r.up.length && !r.away),
          away = book.filter(r => !r.up.length && r.away).length,
          odd = none.filter(r => r.rose >= 12);
        return `${name} ${book.length} 次${part('滑到', 'ok')}${part('太早', 'early')}${part('慢了', 'late')}${away ? `、改用閃避 ${away}` : ''}、沒滑 ${none.length}${odd.length ? `（其中往上動過但沒算 ${odd.length}：${odd.map(r => round(r.rose) + 'px').join(' ')}）` : ''}`;
      },
      gold = all.filter(r => (r.from ?? 'ring') === 'ring'),
      rest = all.filter(r => (r.from ?? 'ring') !== 'ring');
    return sum(gold, '金色圈') + (rest.length ? '。' + sum(rest, '殘影') : '');
  }
  const trail = new Map(),
    begin = e => trail.set(e.pointerId, [[e.timeStamp, e.clientX, e.clientY]]),
    forget = e => trail.delete(e.pointerId);
  function flick(e, need) {
    const q = trail.get(e.pointerId);
    if (!q) return;
    q.push([e.timeStamp, e.clientX, e.clientY]);
    while (q.length > 2 && e.timeStamp - q[1][0] > FLICK_MS) q.shift(); // 至少留前一點：掉格時一格就滑完也認得
    const x = e.clientX - q[0][1],
      y = e.clientY - q[0][2];
    if (hypot(x, y) < need) return;
    trail.delete(e.pointerId);
    aim(x, y, e);
  }
  function aim(x, y, e) {
    const k = abs(x) >= abs(y) ? (x < 0 ? 'KeyA' : 'KeyD') : y < 0 ? 'KeyW' : 'KeyS',
      up = k === 'KeyW' || (parry && (parry.left() !== null || behind()) && rises(x, y, parry.left(), true));
    if (!up || !upward(fingers.get(e.pointerId))) dodge(k);
  }
  // 沒有鎖定對手時，右半邊改成「拖曳轉鏡頭」：手指還按著一律是轉鏡頭，滑一下就放開才是閃避
  // eye：正在轉鏡頭的手指；drag、nod：還沒轉完的左右與上下。gaze 的 now：一動就轉，不用等 LOOK_MS（不會和閃避混在一起的地方）
  let eye = null,
    drag = 0,
    nod = 0;
  const area = $('.flick'),
    gaze = (e, now = false) => ({
      id: e.pointerId, t: e.timeStamp,
      from: now ? -9e9 : performance.now(),
      x0: e.clientX, y0: e.clientY, x: e.clientX, to: e.clientX, y: e.clientY, down: e.clientY,
    }),
    watch = e => {
      eye.to = e.clientX;
      eye.down = e.clientY;
    };
  area.addEventListener('pointerdown', e => {
    e.preventDefault();
    grab(area, e.pointerId);
    if (parry) meet(e, true);
    if (!look?.()) return begin(e);
    if (!eye) eye = gaze(e);
  });
  area.addEventListener('pointermove', e => {
    if (eye?.id === e.pointerId) {
      // 旁邊有不鎖定鏡頭的對手：停住是格擋、看得到亮圈時往上滑是彈反，其餘照樣轉鏡頭
      const f = parry && fingers.get(e.pointerId);
      let done = false;
      if (f && parry.fight() && (f.grip || parry.left() !== null)) done = slide(e);
      else if (parry) track(f, e);
      if (!done) watch(e);
    } else if (!parry || !slide(e)) flick(e, FLICK);
  });
  area.addEventListener('pointerup', e => {
    if (eye?.id !== e.pointerId) return;
    const x = e.clientX - eye.x0,
      y = e.clientY - eye.y0;
    if (e.timeStamp - eye.t < LOOK_MS && hypot(x, y) >= SOLO) aim(x, y, e);
  });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'])
    area.addEventListener(t, e => {
      forget(e);
      lose(e.pointerId);
      if (eye?.id === e.pointerId) eye = null;
    });
  function yaw(dt) {
    // 這一格鏡頭要轉多少（往左為正）；每格都要呼叫，鎖定時丟掉結果就好
    if (eye && performance.now() - eye.from >= LOOK_MS) {
      drag -= (eye.to - eye.x) * LOOK;
      nod += (eye.down - eye.y) * NOD;
      eye.x = eye.to;
      eye.y = eye.down;
    }
    const d = drag * (1 - exp(-dt * 25)),
      lean = sid !== null && solo() ? last[0] / R : 0;
    drag -= d;
    return d - sign(lean) * min(1, max(0, (abs(lean) - LEAN) / (1 - LEAN))) * TURN * dt;
  }

  // 這一格要低頭多少（負的是抬頭）。在 yaw 之後叫
  function tilt(dt) {
    const d = nod * (1 - exp(-dt * 25));
    nod -= d;
    return d;
  }

  /* ---------- 按鍵：按下就送出；滑出 12 px 或放開就結束 ---------- */
  const down = new Map(),
    end = id => {
      const b = down.get(id);
      if (!b) return;
      down.delete(id);
      b.classList.remove('down');
      send(b.dataset.code, false);
    };
  for (const b of btns) {
    if (b === ring) continue;
    // 拇指常停在這兩顆上，直接滑出去也能閃
    if (b.matches('.attack, .guard')) {
      b.addEventListener('pointerdown', e => {
        begin(e);
        if (parry) meet(e, true, false);
      });
      b.addEventListener('pointermove', e => {
        if (!parry || !slide(e)) flick(e, FLICK_KEY);
      });
      for (const t of ['pointerup', 'pointercancel'])
        b.addEventListener(t, e => {
          forget(e);
          lose(e.pointerId);
        });
    }
    b.addEventListener('pointerdown', e => {
      e.preventDefault();
      grab(b, e.pointerId);
      down.set(e.pointerId, b);
      b.classList.add('down');
      if (b.matches('.attack') && busy()) return;
      lower();
      send(b.dataset.code, true);
    });
    b.addEventListener('pointermove', e => {
      if (down.get(e.pointerId) !== b) return;
      const r = b.getBoundingClientRect();
      if (e.clientX < r.left - SLOP || e.clientX > r.right + SLOP || e.clientY < r.top - SLOP || e.clientY > r.bottom + SLOP)
        end(e.pointerId);
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, e => end(e.pointerId));
  }
  plus.forEach((b, i) => {
    // 按住拖曳是轉鏡頭的那一顆：放開時沒有拖過，才算按了一下
    let held = null;
    b.addEventListener('pointerdown', e => {
      e.preventDefault();
      grab(b, e.pointerId);
      b.classList.add('down');
      if (extra[i].look && look?.()) held = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
      else extra[i].press();
    });
    b.addEventListener('pointermove', e => {
      if (held?.id !== e.pointerId) return;
      if (!held.moved && !eye && hypot(e.clientX - held.x, e.clientY - held.y) > SLOP * 0.5) {
        held.moved = true;
        eye = gaze(e, true);
      }
      if (held.moved && eye?.id === e.pointerId) watch(e);
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'])
      b.addEventListener(t, e => {
        b.classList.remove('down');
        if (held?.id !== e.pointerId) return;
        if (!held.moved && t === 'pointerup') extra[i].press();
        held = null;
        if (eye?.id === e.pointerId) eye = null;
      });
  });
  const letGo = () => {
    for (const id of [...fingers.keys()]) lose(id);
    lower();
    trail.clear();
    eye = null;
    drag = nod = 0;
    for (const id of [...down.keys()]) end(id);
    drop();
  };
  $('.menu').addEventListener('click', () => {
    letGo();
    send('Escape', true);
    send('Escape', false);
  });

  $('.hand').addEventListener('click', () => {
    left = !left;
    try {
      localStorage.setItem(HAND, left ? 'left' : 'right');
    } catch {
      /* 這次有效 */
    }
    letGo();
    lay();
  });

  /* ---------- 版面、狀態、擋掉瀏覽器手勢 ---------- */
  const place = (b, k) => {
    b.hidden = !k;
    if (!k) return;
    const [x0, y, s] = k,
      x = solo() && left && b.matches('.skill') ? 302 - x0 : x0;
    b.style.setProperty('--x', x);
    b.style.setProperty('--y', y);
    b.style.setProperty('--s', s);
  };
  const lay = () => {
    const p = solo();
    pad.classList.toggle('solo', p);
    pad.classList.toggle('left', p && left);
    ring.style.left = ring.style.top = '';
    btns.forEach((b, i) => place(b, keys[i][p ? 4 : 3]));
    plus.forEach((b, i) => place(b, extra[i][p ? 'tall' : 'wide']));
    if (sid === null) rest();
  };
  const turn = () => {
    letGo();
    lay();
  };
  addEventListener('resize', turn);
  lay();
  // iOS 轉向時，第一次 resize 的尺寸可能還是舊的
  addEventListener('orientationchange', () => {
    for (const ms of [250, 700]) setTimeout(() => dispatchEvent(new Event('resize')), ms);
  });
  addEventListener('blur', letGo);
  document.addEventListener('visibilitychange', letGo);
  for (const el of [...btns, ...plus]) el.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); // 按下就跳出面板時，手指放開不能再算一次點擊，否則會誤選面板上剛好在手指下的那一項
  if (parry) for (const el of [zone, area]) el.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); // iOS：按著不動時不要跳出選取文字的放大鏡
  for (const t of ['gesturestart', 'dblclick', 'contextmenu'])
    document.addEventListener(t, e => e.preventDefault(), { passive: false });
  // 點畫面空白處不要變成滑鼠左鍵（攻擊）
  document.addEventListener(
    'touchstart',
    e => {
      if (e.target.tagName === 'CANVAS') e.preventDefault();
    },
    { passive: false },
  );
  document.addEventListener(
    'touchmove',
    e => {
      // 選單正在捲動時，瀏覽器不讓攔，攔了只會多一則警告
      if (e.cancelable && !e.target.closest?.('.sheet, dialog')) e.preventDefault();
    },
    { passive: false },
  );

  function tick() {
    // 按鍵的亮暗照 Demo 的 HUD 走
    requestAnimationFrame(tick);
    const show =
      document.body.classList.contains('play') &&
      document.querySelector('#start').hidden &&
      document.querySelector('#end').hidden;
    if (pad.hidden === show) {
      pad.hidden = !show;
      if (!show) letGo();
    }
    if (!show) return;
    const now = words?.();
    if (now && now.lang !== spoken) {
      spoken = now.lang;
      Object.assign(SAY, now);
      for (const b of [...btns, ...plus]) {
        const k = b.dataset.code ?? [...b.classList].find(c => now[c]),
          w = now[k];
        if (w) {
          b.querySelector('span').textContent = w;
          b.setAttribute('aria-label', w);
        }
      }
      if (now.tip) $('.tip').innerHTML = now.tip;
      label.textContent = idle();
    }
    if (parry) guardTick();
    swap?.classList.toggle('can', !document.querySelector('#sw').classList.contains('off'));
    if (typeof ally === 'function') swap?.classList.toggle('off', !ally()); // 整合版：同一頁有時有隊友、有時沒有
    plus.forEach((b, i) => {
      b.classList.toggle('off', !(extra[i].show?.() ?? true));
      b.classList.toggle('can', !!(extra[i].can?.() ?? true));
    });
    [...document.querySelectorAll('#skills > div')].forEach((s, i) => {
      const b = skills[i];
      if (!b) return;
      for (const c of ['on', 'lock', 'copied', 'again']) b.classList.toggle(c, s.classList.contains(c));
      // Switch 接棒：只點 Switch 會沿用這一招，把名字寫在 Switch 下面
      if (swap && s.classList.contains('again') && b.textContent !== swap._again)
        swap.style.setProperty('--again', JSON.stringify((swap._again = b.textContent)));
      const p = /scaleX\(([\d.]+)/.exec(s.firstElementChild.style.transform)?.[1] || 0;
      if (b._p !== p) {
        b._p = p;
        b.style.setProperty('--p', p);
      }
    });
  }
  return {
    yaw,
    tilt,
    get ups() {
      return ups;
    },
    get guarding() {
      return why.size > 0;
    },
    tally,
    clear,
    ready() {
      const no = document.querySelector('#touch');
      if (no) no.hidden = true;
      tick();
    },
  };
}
