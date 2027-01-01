// ai_assisted: true · human_reviewed: true
// Conversations without a window: what people say is written over the scene like a film subtitle, answers are a short column
// of buttons on the right, and the world goes on meanwhile. Nothing here knows about quests or shops; world-ui.js does.

const ENDS = /[。！？!?…](?:[」』”’）)]*)|[.](?:[”’)]*)(?=\s|$)/g;

/** Cuts a speech into subtitles: paragraphs first, then whole sentences up to `max` characters. */
export function subtitles(text, max = 56) {
  const pages = [];
  for (const para of String(text || '').split(/\n+/).map((s) => s.trim()).filter(Boolean)) {
    if (para.length <= max) { pages.push(para); continue; }
    let from = 0, cut = 0;
    const parts = [];
    for (const m of para.matchAll(ENDS)) { cut = m.index + m[0].length; parts.push(para.slice(from, cut)); from = cut; }
    if (from < para.length) parts.push(para.slice(from));
    let line = '';
    for (const p of parts) {
      if (line && (line + p).trim().length > max) { pages.push(line.trim()); line = ''; }
      line += p;
    }
    if (line.trim()) pages.push(line.trim());
  }
  // A speech cut in the middle keeps its quotation marks on every page
  let within = '';
  return pages.map((p) => {
    let s = within + p;
    for (const [open, close] of [['「', '」'], ['“', '”']]) {
      if (within && within !== open) continue;
      const cut = s.lastIndexOf(open) > s.lastIndexOf(close);
      within = cut ? open : '';
      if (cut) { s += close; break; }
    }
    return s;
  });
}

/** How long a passing remark stays, in ms: time to notice it plus time to read it. */
export const readingTime = (text, en = false) => Math.min(8000, 1800 + String(text).length * (en ? 48 : 120));

/**
 * `root`: an empty element. `labels()` gives {next, leave} in the current language, `onEnd` is told when a talk is over.
 * Choices are {action, label, sub, primary, disabled}; their buttons carry data-action, like every other button of the page.
 */
export function createTalkView({ root, labels, onEnd = () => {} }) {
  root.classList.add('us-talk'); // the looks are the shared ones, docs/shared/ui-skin/talk.css
  root.innerHTML = '<p class="us-talk-line" aria-live="polite" hidden><b></b><span></span></p><div class="us-talk-answers" role="group"></div>';
  const line = root.querySelector('.us-talk-line'), who = line.querySelector('b'), words = line.querySelector('span'), side = root.querySelector('.us-talk-answers');
  let pages = [], at = 0, choices = [], open = false, picked = 0, shownAt = 0, barkTimer = 0, speaker = '', remarked = '';

  // A pressed button must not keep the focus, or the next Space (dodge) would press it again
  root.addEventListener('mousedown', (e) => e.preventDefault());

  const write = (name, text) => {
    who.textContent = `${name}${/^[\x20-\x7e’é]+$/.test(name) ? ': ' : '：'}`;
    words.textContent = text;
    line.hidden = false;
    line.classList.remove('in'); void line.offsetWidth; line.classList.add('in');
  };
  const button = ({ action, label, sub = '', primary, disabled }, cls = '') => {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.action = action; b.className = `us-answer ${cls}${primary ? ' primary' : ''}`; b.disabled = !!disabled;
    b.innerHTML = '<span></span>';
    b.firstChild.innerHTML = label; // labels come escaped from the page, as in its menu rows
    if (sub) { const s = document.createElement('small'); s.innerHTML = sub; b.append(s); }
    return b;
  };
  const mark = (i) => {
    const all = [...side.children].filter((b) => !b.disabled);
    if (!all.length) return;
    picked = (i + all.length) % all.length;
    all.forEach((b, n) => b.classList.toggle('on', n === picked));
    all[picked].scrollIntoView?.({ block: 'nearest' });
  };
  const atEnd = () => at >= pages.length - 1;
  function page() {
    write(speaker, pages[at] || '…');
    side.replaceChildren();
    const t = labels();
    if (!atEnd()) side.append(button({ action: 'talk-next', label: t.next }, 'quiet next'));
    else side.append(...choices.map((c) => button(c)), button({ action: 'talk-end', label: t.leave }, 'quiet leave'));
    side.classList.toggle('list', atEnd());
    shownAt = performance.now();
    const first = [...side.children].filter((b) => !b.disabled).findIndex((b) => b.classList.contains('primary'));
    mark(first < 0 && atEnd() ? -1 : Math.max(0, first)); // without an errand, E says goodbye
  }
  function stop() {
    clearTimeout(barkTimer);
    line.hidden = true; side.replaceChildren();
    root.classList.remove('talking');
    if (!open) return;
    open = false;
    onEnd();
  }

  return {
    get open() { return open; },
    get choosing() { return open && atEnd(); },
    /** Starts a talk, or goes on with it after an answer. `brief`: only its last line, he has said the rest before. */
    say(name, text, options = [], max = 56, brief = false) {
      clearTimeout(barkTimer);
      speaker = name; pages = subtitles(text, max); at = 0;
      if (pages.length > 1 && pages[0] === remarked) pages.shift(); // he said so a moment ago
      if (brief) pages = pages.slice(-1);
      remarked = '';
      choices = options; open = true;
      root.classList.add('talking');
      page();
    },
    next() { if (open && !atEnd()) { at++; page(); } },
    /** A remark in passing: no buttons, gone after a while. */
    bark(name, text, ms) {
      if (open) return;
      clearTimeout(barkTimer);
      write(name, text);
      remarked = text;
      barkTimer = setTimeout(() => { if (!open) line.hidden = true; }, ms);
    },
    hushBark() { if (!open) { clearTimeout(barkTimer); line.hidden = true; } },
    stop,
    /** Answers true when the key belonged to the talk. */
    key(code) {
      if (!open) return false;
      if (code === 'Escape') { stop(); return true; }
      if (code === 'KeyE' || code === 'Enter') {
        // Someone tapping E through the lines must not answer a question he has not seen yet
        if (!atEnd()) this.next();
        else if (performance.now() - shownAt > 450) [...side.children].filter((b) => !b.disabled)[picked]?.click();
        return true;
      }
      if (!atEnd()) return false;
      if (code === 'ArrowUp' || code === 'ArrowDown') { mark(picked + (code === 'ArrowUp' ? -1 : 1)); return true; }
      const n = /^Digit([1-9])$/.exec(code)?.[1];
      if (n) { side.children[n - 1]?.click(); return true; }
      return false;
    }
  };
}
