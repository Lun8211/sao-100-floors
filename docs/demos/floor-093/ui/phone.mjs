// 手機操作：整份沿用 mobile/touch.js 的第三版手勢（停住格擋、圈縮到底往上滑彈反），每張地圖都一樣
import { menace } from '../boss/rules/crew.mjs';
import { aheadArt } from '../boss/rules/last-arts.mjs';
const DEMO = new URL('../', import.meta.url).href;
// 眼前最快落下的那一擊還有幾秒：團長的前兆與殘影、十三劍的每一劍，或路上的空甲與野獸
export function danger(g) {
  if (!g) return null;
  const b = g.boss,
    f = b?.fin;
  if (b) {
    const own =
        b.state === 'art'
          ? (aheadArt(b, 1)[0]?.left ?? null)
          : b.state === 'tele'
            ? b.dur - b.t
            : b.state === 'finale' && ['swords', 'raise'].includes(f?.phase)
              ? f.dur - f.t
              : null,
      ghost = menace(g)?.left ?? null;
    return own === null ? ghost : ghost === null ? own : Math.min(own, ghost);
  }
  let left = null;
  for (const e of [...(g.foes ?? []), ...(g.wild?.beasts ?? []), g.shade, g.wild?.extra?.foe])
    if (e?.state === 'tele' && e.dur - e.t >= 0) left = Math.min(left ?? 9, e.dur - e.t);
  return left;
}
const next = g => (g.items.crystal > 0 && (g.player.hp < g.player.max * 0.35 || g.items.potion < 1) ? 'crystal' : 'potion');
// 殘影也能彈反（層主 2026-12-23：單挑時往上滑常變成閃避，因為手勢只認得金色圈）
const shade = g => {
  const m = g?.boss && menace(g);
  return m ? { id: 'ghost' + m.q.id, left: m.left } : null;
};
// 櫻滅打到空中之後，最後一刀彈不開。手勢還是要認得：照習慣往上滑，就算舉劍擋著，不能白挨一刀
const closed = g => {
  const [h] = g?.boss?.state === 'art' ? aheadArt(g.boss, 1) : [];
  return h?.shut ? { id: 'shut' + g.boss.art.id, left: h.left } : null;
};
// 按鍵上的字。鍵名是按鍵代碼或類別，其餘是手勢的提示
const WORDS = {
  'zh-Hant': {
    KeyJ: '攻擊', Digit1: '斜斬', Digit2: '音速', Digit3: '垂直', Digit4: '四方', north: '朝北', view: '視角', swear: '立誓',
    hold: '按住格擋\n滑動閃避', dodge: '滑動閃避', early: '太早', late: '慢了', potion: '藥水', crystal: '結晶', busy: '收招中',
    tip: '點：攻擊　滑一下放開：閃避　按住拖：移動<br>停住不動：格擋　圈縮到底往上滑：彈反',
  },
  en: {
    KeyJ: 'Attack', Digit1: 'Slant', Digit2: 'Leap', Digit3: 'Arc', Digit4: 'Square', north: 'North', view: 'View', swear: 'Vow',
    hold: 'Hold: guard\nFlick: dodge', dodge: 'Flick: dodge', early: 'Early', late: 'Late', potion: 'Potion', crystal: 'Crystal',
    busy: 'Recovering', tip: 'Tap: attack　Flick: dodge　Drag: move<br>Hold still: guard　Ring closed, swipe up: parry',
  },
};
export async function mountPhone() {
  const T = await import('../touch/touch.js');
  if (!T.touchOnly) return null;
  await import('./text.mjs');
  await T.words(
    DEMO,
    {
      'menu.resume': '繼續', 'help.guardKeys': '手指停住不動（橫式用右半邊）。金色圈縮到底時往上滑＝彈反',
      'how.salute': '亮圈縮到光環上、第三聲響起時，往上滑', 'num.guardEarly': '格擋・往上滑才是彈反',
      'help.attackKeys': '直式點一下畫面，橫式按「攻擊」。搆不到時會自己跑過去',
      'help.switchKeys': '「Switch」亮起時換隊友上前；亮圈時點一招劍技，用那一招換你回來',
      'help.otherKeys':
        '有人花眠時按「救人」；「藥水」在血很少時會換成回復結晶；走到人旁邊按「交談」，北城門旁按「立誓」；點小地圖打開地圖、主線與轉移；「視角」按住拖曳，看四周與頭頂；點一下「朝北」轉回前進方向（橫式拖右半邊、直式用第二根手指也可以）；☰ 選單（暫停、靜音、重新開始）；直式按 ⇄ 換左右手',
    },
    {
      'help.guardKeys': 'Keep a finger still (right half in landscape). Swipe up as the gold ring closes to parry',
      'how.salute': 'Swipe up as the ring closes onto her halo on the third beat', 'num.guardEarly': 'Guard - swipe up to parry',
      'result.again': 'Fight again',
      'help.attackKeys': 'Tap the screen in portrait, Attack button in landscape. Out of reach, you run up first',
      'help.switchKeys': 'Switch button when lit sends your ally in; while the ring is lit, tap a skill to rush back in with it',
      'help.otherKeys':
        'Free button when an ally sleeps; the potion button turns into a healing crystal when you are nearly down; Talk when you stand by someone, swear an oath beside the north gate; tap the small map for the map, the main quest and travel; View: hold and drag to look around and up, tap to face North again (or drag the right half in landscape, or a second finger in portrait); ☰ menu (pause, mute, restart); ⇄ swaps hands in portrait',
    },
  );
  const { CFG } = await import('../boss/rules/config.mjs');
  let api = null;
  const say = () => WORDS[api?.lang] ?? WORDS['zh-Hant']; // 先載入整合版的數值，再換成手勢版的：順序反過來，手機的設定會被蓋掉
  const touch = T.mountTouch({
    ally: () => !api?.walking,
    look: () => !!api?.walking && !api.fighting,
    extra: [
      {
        cls: 'north', text: '朝北', wide: [54, 158, 58], tall: [48, 214, 62],
        show: () => {
          const on = !!api?.walking && !api.fighting,
            s = document.querySelector('#pad .north span'),
            w = say()[on && api.zone.input.facing?.() ? 'north' : 'view'];
          if (on && s && s.textContent !== w) s.textContent = w;
          return on;
        },
        // 點一下轉回前進方向；按住拖曳是轉視角，單手也看得到四周與頭頂
        look: true,
        press: () => api.zone.input.north?.(),
      },
      { cls: 'swear', text: '立誓', wide: [330, 58, 66], tall: [48, 288, 66], show: () => !!api?.atVow, press: () => api.vow() },
      // 站在人或花燈旁邊：鍵上寫現在能做什麼
      {
        cls: 'talk', text: '交談', wide: [330, 58, 66], tall: [48, 288, 66],
        show: () => {
          const w = api?.atFolk ? api.prompt : '',
            s = document.querySelector('#pad .talk span');
          if (w && s && s.textContent !== w) s.textContent = w;
          return !!w;
        },
        press: () => api.talk(),
      },
      // 聖誕點燈：走到廣場的樹旁邊才出現（season/xmas.mjs）
      { cls: 'fete', text: '煙火', wide: [330, 58, 66], tall: [48, 288, 66], show: () => !!api?.atTree, press: () => api.fete() },
      // 有人花眠或被纏住、樹根斬得斷時才出現：按一下就自己跑過去砍到他醒（層主 2026-12-24）
      {
        cls: 'aid', text: '救人', wide: [306, 134, 78], tall: [54, 136, 80],
        show: () => {
          const w = api?.save,
            b = document.querySelector('#pad .aid'),
            s = b?.firstElementChild;
          if (w && s && s.textContent !== w) s.textContent = w;
          b?.classList.toggle('busy', !!api?.g?.player.save);
          return !!w;
        },
        press: () => api.zone.input.press('aid'),
      },
      // 一顆鍵：血很少時先用結晶，其餘喝藥水。鍵上寫現在會用哪一種、還剩幾個
      {
        cls: 'heal', text: '藥', wide: [330, 58, 62], tall: [48, 296, 58],
        show: () => {
          const g = api?.g,
            on = !!g?.items && !api.walking && (g.items.potion > 0 || g.items.crystal > 0),
            s = document.querySelector('#pad .heal span');
          if (on && s) {
            const w = say()[next(g)] + ' ' + g.items[next(g)];
            if (s.textContent !== w) s.textContent = w;
          }
          return on;
        },
        can: () => {
          const p = api?.g?.player;
          return !!p && p.hp < p.max - 0.5;
        },
        press: () => api.zone.input.press(next(api.g)),
      },
    ],
    parry: {
      ...T.swipeParry(
        CFG,
        () => api?.cue,
        () => shade(api?.g) ?? closed(api?.g),
        () => api?.g?.boss?.teleId ?? 0,
      ),
      // close：旁邊有不鎖定鏡頭的對手（黑鋼騎士人偶）。這時停住手指要能格擋；open：手指拖曳照樣轉鏡頭
      fight: () => !!api?.fighting || !!api?.close,
      open: () => !!api?.close && !api.fighting,
    },
    danger: () => danger(api?.g),
    stuck: () => (api?.g?.player.state === 'skill' ? say().busy : ''),
    tell: text => api?.tell(text),
    words: () => ({ lang: api?.lang ?? 'zh-Hant', ...say() }),
  });
  return {
    touch,
    bind(a) {
      api = a;
      touch.ready();
    },
  };
}
