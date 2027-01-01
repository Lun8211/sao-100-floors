// 對話框：說話的人、一句話、可以選的回答。開著時整個畫面都接得到點擊，遊戲本身收不到。
// say() 等玩家按下一步，ask() 等玩家選一個，都回傳 Promise；close() 之後還沒完成的一律回傳 null。
const KEYS = new Set(['KeyF', 'KeyJ', 'Enter', 'NumpadEnter', 'Space']);
// 沒有名字的居民：名稱就是身分，後面不用再寫一次
const NAMELESS = new Set(['host', 'mother', 'granny', 'porter']);
const HOLD = 0.28; // 剛出現的這幾秒不接受按鍵，免得一口氣按過頭

export function createTalk({ t }) {
  const box = document.createElement('div');
  box.id = 'talk';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.innerHTML = '<div class="box"><p class="who"><b></b><i></i></p><p class="line" aria-live="polite"></p><div class="picks"></div><span class="more" aria-hidden="true"></span></div>';
  document.body.append(box);
  const [who, role, line, picks, more] = ['.who b', '.who i', '.line', '.picks', '.more'].map(s => box.querySelector(s));
  let done = null,
    since = 0,
    list = [];
  const now = () => performance.now() / 1000,
    fresh = () => now() - since < HOLD;
  function finish(v) {
    const f = done;
    done = null;
    f?.(v);
  }
  // name：誰在說（文字的代號，例如 airi）；text：說什麼；options：可以選的回答，沒有就是按一下繼續
  function show(name, text, options, vars) {
    finish(null);
    box.hidden = false;
    document.body.classList.add('talking');
    who.textContent = t(name + '.name');
    box.setAttribute('aria-label', who.textContent);
    role.textContent = NAMELESS.has(name) ? '' : t(name + '.role');
    line.textContent = t(text, vars);
    list = options;
    picks.replaceChildren(
      ...options.map((k, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = t(k);
        b.onclick = e => {
          e.stopPropagation();
          if (!fresh()) finish(i);
        };
        return b;
      }),
    );
    more.hidden = options.length > 0;
    // 重新播一次浮現的動畫
    box.firstElementChild.style.animation = 'none';
    void box.offsetWidth;
    box.firstElementChild.style.animation = '';
    since = now();
    if (options.length) picks.firstElementChild.focus({ preventScroll: true });
    return new Promise(r => (done = r));
  }
  const go = () => {
    if (done && !list.length && !fresh()) finish(0);
  };
  box.addEventListener('click', go);
  for (const k of ['pointerdown', 'touchstart', 'mousedown']) box.addEventListener(k, e => e.stopPropagation(), { passive: true });
  const key = e => {
    if (box.hidden || document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return;
    const n = /^(Digit|Numpad)([1-9])$/.exec(e.code),
      way = { ArrowUp: -1, ArrowLeft: -1, KeyW: -1, KeyA: -1, ArrowDown: 1, ArrowRight: 1, KeyS: 1, KeyD: 1 }[e.code];
    if (!list.length) {
      if (!KEYS.has(e.code)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) go();
      return;
    }
    const b = [...picks.children],
      i = b.indexOf(document.activeElement);
    if (way) b[(i + way + b.length) % b.length].focus();
    else if (n && b[n[2] - 1]) !fresh() && finish(n[2] - 1);
    else if (KEYS.has(e.code)) !e.repeat && !fresh() && finish(Math.max(0, i));
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  addEventListener('keydown', key, true);
  return {
    get open() {
      return !box.hidden;
    },
    say: (name, text, vars) => show(name, text, [], vars),
    ask: (name, text, options) => show(name, text, options),
    // 演一段戲：從頭到尾收起血條、小地圖與按鍵。沒有人說話的安靜鏡頭也不會冒出來
    quiet: on => document.body.classList.toggle('staging', on),
    close() {
      box.hidden = true;
      document.body.classList.remove('talking');
      finish(null);
    },
    dispose() {
      removeEventListener('keydown', key, true);
      box.remove();
    },
  };
}
