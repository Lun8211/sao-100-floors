// 對話框。外觀是共用的 us-talk（S54）：台詞像字幕寫在畫面下方，回答在右側排成一列。
// 這裡只管分句、選取和按鍵；說什麼、選了以後做什麼，由 encounter.js 決定。
const ends = /[。！？!?…]+[」』”’）)]*|\.+[”’)]*(?=\s|$)/g;

// 太長的一段在句尾切開，每一頁最多 limit 個字。沒有句尾可切時整段留著，由樣式捲動。
export function pagesOf(text, limit = 64) {
  if (text.length <= limit) return [text];
  const parts = [];
  let from = 0;
  for (const m of text.matchAll(ends)) {
    parts.push(text.slice(from, m.index + m[0].length));
    from = m.index + m[0].length;
  }
  if (from < text.length) parts.push(text.slice(from));
  const pages = [''];
  for (const part of parts) {
    if (pages.at(-1) && (pages.at(-1) + part).trim().length > limit) pages.push('');
    pages[pages.length - 1] += part;
  }
  return pages.map((p) => p.trim()).filter(Boolean);
}

// labels()：目前語言的 { next, leave }。onEnd：對話結束，不論是說完、選了離開還是按 Esc。
export function createTalkBox({ labels, onEnd }) {
  const root = Object.assign(document.createElement('section'), { id: 'talk', className: 'us-talk', hidden: true });
  root.innerHTML = '<p class="us-talk-line" aria-live="polite"><b></b><span></span></p><div class="us-talk-answers" role="group"></div>';
  document.body.append(root);
  const line = root.firstChild,
    side = root.lastChild;
  let open = false,
    held = false,
    pages = [],
    page = 0,
    answers = [],
    picked = 0,
    shown = 0,
    who = null;

  const last = () => page >= pages.length - 1;
  function mark(i) {
    const list = [...side.children];
    picked = (i + list.length) % list.length;
    list.forEach((b, n) => b.classList.toggle('on', n === picked));
    list[picked].focus({ preventScroll: true });
    list[picked].scrollIntoView({ block: 'nearest' });
  }
  function draw() {
    const name = line.querySelector('b'),
      role = document.createElement('small');
    role.textContent = page || !who.role ? '' : who.role;
    name.replaceChildren(who.name, role);
    line.querySelector('span').textContent = pages[page];
    line.classList.remove('in');
    void line.offsetWidth;
    line.classList.add('in');
    const text = labels(),
      list = !last() ? [{ text: text.next, quiet: true, act: turn }] : answers.length ? answers : [{ text: text.leave, quiet: true, act: close }];
    side.setAttribute('aria-label', text.answers);
    side.replaceChildren(
      ...list.map((o) => {
        const b = document.createElement('button'),
          words = document.createElement('span');
        b.type = 'button';
        b.className = 'us-answer' + (o.quiet ? ' quiet' : '');
        words.textContent = o.text;
        b.append(words);
        b.onclick = () => !held && o.act();
        return b;
      }),
    );
    shown = performance.now();
    mark(0);
  }
  function turn() {
    if (last()) return;
    page++;
    draw();
  }
  function close() {
    if (!open) return;
    open = held = false;
    root.hidden = true;
    root.classList.remove('talking');
    side.replaceChildren();
    onEnd();
  }
  // 點畫面空白處等於繼續。有回答要選時不動。
  root.addEventListener('click', (e) => !e.target.closest('button') && performance.now() - shown > 250 && turn());
  // 說話時鍵盤只歸對話。走動、出招和選單的按鍵都先停用。
  window.addEventListener(
    'keydown',
    (e) => {
      if (!open || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
      e.stopImmediatePropagation();
      const k = e.key.toLowerCase(),
        list = [...side.children];
      if (k === 'escape') close();
      else if (['f', 'e', 'enter', ' '].includes(k)) {
        // 連按翻頁的人還沒看到選項，剛換頁的瞬間不算選。
        // 開口的同一次按鍵也不算。
        if (!e.repeat && performance.now() - shown > (last() ? 400 : 120)) list[picked].click();
      } else if (k === 'arrowdown' || (k === 'tab' && !e.shiftKey)) mark(picked + 1);
      else if (k === 'arrowup' || k === 'tab') mark(picked - 1);
      else if (/^[1-9]$/.test(k) && last() && answers.length > 1) !e.repeat && list[k - 1]?.click();
      else return;
      e.preventDefault();
    },
    true,
  );
  return {
    get open() {
      return open;
    },
    // 等存檔寫完的時候不收第二次選擇。
    set held(on) {
      held = on;
    },
    // speaker：{ name, role }。lines 是這一段的每一句，choices 是 { text, quiet, act }。
    say(speaker, lines, choices, limit) {
      who = speaker;
      pages = lines.flatMap((t) => pagesOf(t, limit));
      page = 0;
      answers = choices;
      open = true;
      root.hidden = false;
      root.classList.add('talking');
      draw();
    },
    close,
  };
}
