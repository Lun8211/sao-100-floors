// Talking with Wren. The first time you come close they greet you by themselves. After that you can ask them
// things: one button opens a short list, and Wren turns every question into a joke. The lines are from
// floors/floor-026/npcs/npc-wren.md, section 5; those that belong to the quests are left out.
import { say } from './text.js';

const BESIDE = 5.2, LEAVES = 6.4; // metres: close enough to talk, and too far to go on

/** button: opens the list. list: holds the questions. */
export function createChat({ scout, player, canvas, speech, button, list }) {
  const QUESTIONS = [['askWay', 'wrenWay'], ['askAlong', 'wrenAlong'], ['askBoots', 'wrenBoots', () => scout.wren.mud > .5], ['askWhite', 'wrenWhite']]; // the boots are only worth asking about while they are muddy
  let open = false, shown = [], said = null, turned = false; const turn = () => player.face(scout.wren.x, scout.wren.z);
  function close(back = true) { if (!open) return; open = false; list.hidden = true; list.replaceChildren(); if (back) canvas.focus({ preventScroll: true }); }
  function ask(i) { const q = shown[i]; if (!q) return false; close(); scout.tell(q[1]); button.hidden = true; return true; }
  function show(byKey) {
    if (button.hidden || open) return false; open = true; speech.clear(); player.stop(); turn(); turned = true; shown = QUESTIONS.filter(([, , when]) => !when || when());
    list.replaceChildren(...shown.map(([key], i) => { const b = document.createElement('button'), k = document.createElement('kbd'), words = document.createElement('span'); b.type = 'button'; k.textContent = i + 1; k.setAttribute('aria-hidden', 'true'); words.dataset.say = key; words.textContent = say(key); b.setAttribute('aria-keyshortcuts', String(i + 1)); b.append(k, words); b.onclick = () => ask(i); return b; }));
    button.hidden = true; list.hidden = false; if (byKey) list.firstChild.focus({ preventScroll: true }); return true;
  }
  button.addEventListener('click', e => show(!e.detail)); // pressed by keyboard, the first question gets the focus
  list.addEventListener('keydown', e => { // up and down go through the list instead of walking
    const at = [...list.children].indexOf(document.activeElement), step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!step || at < 0) return; e.preventDefault(); e.stopPropagation(); list.children[(at + step + list.children.length) % list.children.length].focus({ preventScroll: true });
  });
  return {
    get open() { return open; }, ask, show,
    key(code) { if (open) { if (code === 'Escape' || code === 'KeyE') { close(); return true; } const n = /^(?:Digit|Numpad)([1-9])$/.exec(code); return n ? ask(n[1] - 1) : false; } return code === 'KeyE' && show(true); },
    update() {
      if (scout.says !== said) { said = scout.says; turned = false; } if (said && !turned && player.speed < .1) { turned = true; turn(); } // when they greet you, as soon as you stop to listen
      const far = scout.farFrom(player.at), can = scout.known && scout.free && player.resting < 0; if (open && (!can || far > LEAVES)) close(list.contains(document.activeElement));
      const on = can && !open && far < BESIDE; if (button.hidden === on) button.hidden = !on;
    },
  };
}
