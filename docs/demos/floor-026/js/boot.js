// The first thing to run. It needs nothing from other sites, so it can still speak up when something doesn't load.
import { write } from './text.js';

/** Say what went wrong, over everything else. The first message stays. */
export function fail(key, error) {
  if (error) console.error(error);
  const p = document.getElementById('loading'); if (p.classList.contains('failed')) return;
  p.hidden = false; p.dataset.say = key; p.classList.add('failed'); p.setAttribute('role', 'alert'); write();
  for (const other of document.body.children) if (other !== p) other.inert = true; // the start screen can't be used any more
}
export const failed = () => document.getElementById('loading').classList.contains('failed');

write();
import('./main.js').catch(error => fail('failed', error));
