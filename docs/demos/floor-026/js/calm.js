// "Less flicker": one switch for players whom flashing or movement can make unwell. Until it is
// pressed, it follows the computer's own setting for less movement.
const KEY = 'f026.calm', system = matchMedia('(prefers-reduced-motion: reduce)');
let chosen = null, apply = () => {};
try { chosen = localStorage.getItem(KEY); } catch { /* private window */ }

export const calm = { get matches() { return chosen ? chosen === 'on' : system.matches; } };
function tell() { document.body.classList.toggle('still', calm.matches); apply(calm.matches); }
/** Calls then(on) now, and again each time it changes. */
export function onCalm(then) { apply = then; tell(); }
export function setCalm(on) {
  chosen = on ? 'on' : 'off';
  try { localStorage.setItem(KEY, chosen); } catch { /* it just won't be remembered */ }
  tell();
}
system.addEventListener('change', tell); tell();
