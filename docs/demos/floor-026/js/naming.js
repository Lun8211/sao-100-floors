// Whoever finds it, names it. A button by Halden or by the lamb, a small box to write in, and after that the name
// over the lamb whenever you stand close to it. Nobody has to: left alone, it stays "the little one".
// The name is only ever shown as plain text, and it never leaves this browser (keep.js).
import * as THREE from 'three';
import { say } from './text.js';

const LONGEST = 16, BY_HALDEN = 5.5, BY_LAMB = 3.2, LEAVES = 9, READS = 3.4, UNDER = 70; // letters; metres; metres from the trunk inside which nothing is shown
/** One line, without anything that can't be seen or that turns the letters round. */
export const tidy = text => [...String(text ?? '').normalize('NFC').replace(/[\p{Cc}\p{Zl}\p{Zp}\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu, ' ').replace(/\s+/gu, ' ').trim()].slice(0, LONGEST).join('').trim();

/** button: opens the box. form: the box itself, with #lambName in it. tag: the name over the lamb. */
export function createNaming({ quest, lamb, shepherd, player, rest, camera, speech, canvas, button, form, tag, hush }) { // hush(seconds): Halden keeps his other remarks for later
  const { lamb: L } = lamb, input = form.querySelector('input'), head = new THREE.Vector3(); let open = false, shown = null, fresh = 0; // fresh: seconds left in which the new name shows from farther off
  const far = () => Math.hypot(L.x - player.at.x, L.z - player.at.z), high = () => Math.hypot(player.at.x, player.at.z) > UNDER;
  const near = more => far() < BY_LAMB + more || (shepherd && shepherd.farFrom(player.at) < BY_HALDEN + more);
  const can = () => quest.offers && !open && high() && !player.hole && !player.falling && player.resting < 0 && !player.lifting && near(0);
  function show() { if (!can()) return false; open = true; player.stop(); look(); speech.clear(); button.hidden = true; input.value = ''; form.hidden = false; document.body.classList.add('naming'); input.focus({ preventScroll: true }); return true; }
  function close(back = true) { if (!open) return; open = false; input.blur(); form.hidden = true; document.body.classList.remove('naming'); if (back) canvas.focus({ preventScroll: true }); }
  const look = () => player.face(L.x, L.z, .36, shepherd?.halden);
  function decide(name) { quest.names(name); close(); fresh = 9; look(); } // and there it is, over the lamb
  button.addEventListener('click', show);
  form.addEventListener('submit', e => { e.preventDefault(); const name = tidy(input.value); if (!name) return input.focus({ preventScroll: true }); decide(name); });
  form.querySelector('[data-say=unnamed]').addEventListener('click', () => decide(''));
  form.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); close(); } e.stopPropagation(); }); // what you write is not walking about
  return {
    /** Is its button there, or the box? Then E belongs to it. */ get shown() { return open || !button.hidden; }, get open() { return open; }, close, key: code => code === 'KeyE' && show(),
    update(dt) {
      fresh = Math.max(0, fresh - dt); if (open && (!near(LEAVES - BY_HALDEN) || player.falling || player.hole)) close(form.contains(document.activeElement));
      if (quest.offers) hush(20); const on = can(); if (button.hidden === on) button.hidden = !on;
      // The name, over its head.
      const d = far(), text = quest.state === 'returned' && quest.name !== null && !L.hides && !L.riding && !open && high() && player.resting < 0 && !rest.quiet && d < READS + (shown ? .5 : 0) + (fresh ? 9 : 0) ? quest.name || say('littleOne') : null;
      if (text !== shown) { shown = text; if (text) tag.textContent = text; tag.classList.toggle('on', !!text); }
      if (!shown) return; head.set(L.x + Math.sin(L.facing) * .30 * (1 - L.lying * .3), (L.y ?? 0) + .86 - .30 * L.lying, L.z + Math.cos(L.facing) * .30).project(camera); if (head.z > 1) { tag.classList.remove('on'); shown = null; return; }
      tag.style.transform = `translate(-50%, -100%) translate(${((head.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - head.y) / 2 * innerHeight).toFixed(1)}px)`;
    },
  };
}
