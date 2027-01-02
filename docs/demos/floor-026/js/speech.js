// What someone says: their name and their words, near the foot of the picture. It takes no clicks, no keys
// and no focus, so it never gets in the way, and it stays long enough to read twice. Screen readers read it out.
import { say, getLanguage } from './text.js';

export function createSpeech(box) {
  let left = 0, fades = 0, more = null;
  const part = (tag, key) => { const n = document.createElement(tag); n.dataset.say = key; n.textContent = say(key); return n; }; // data-say: it changes language with the rest of the page
  const colon = document.createElement('span'); colon.className = 'heard'; colon.textContent = ': '; // so that a screen reader pauses after the name
  return {
    get on() { return left > 0; },
    /** who and line are keys in text.js. then: { line, after }, a second line that joins the first after some seconds. */
    say(who, line, then = null) { more = then && { ...then }; const words = document.createElement('q'); words.append(part('span', line)); box.replaceChildren(part('b', who), colon, words); box.classList.add('on'); document.body.classList.add('talking'); left = 3.4 + words.textContent.length * (getLanguage() === 'zh' ? .24 : .085); fades = 0; },
    /** Take the words away at once, to make room for something else. */
    clear() { more = null; if (left > 0) left = 1e-6; },
    update(dt) {
      if (more && (more.after -= dt) <= 0) { const words = part('span', more.line); box.querySelector('q')?.append(getLanguage() === 'zh' ? '' : ' ', words); left = Math.max(left, 3.4 + words.textContent.length * (getLanguage() === 'zh' ? .24 : .085)); more = null; }
      if (left > 0 && (left -= dt) <= 0) { box.classList.remove('on'); fades = .6; }
      if (fades > 0 && (fades -= dt) <= 0) { box.replaceChildren(); document.body.classList.remove('talking'); } // empty again once it has faded, so nothing is left to read
    },
  };
}
