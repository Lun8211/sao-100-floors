// Part of the interface that works before hud.js: the one window for files that did not arrive, at the start and at a place (place-guard.js). It closes only when that is settled, so Esc
// does not. No three.js in here.
export function createLoadPanel(page = document) {
  const dialog = page.querySelector('#loadAsk'), line = page.querySelector('output');
  const [again,back] = ['again','back'].map(name => dialog.querySelector(`[data-load=${name}]`));
  let on = {}, last = '', wanted = false;
  again.addEventListener('click',() => on.again?.());
  back.addEventListener('click',() => on.back?.());
  dialog.addEventListener('cancel',event => event.preventDefault());
  // A browser may close it on a second Esc all the same.
  dialog.addEventListener('close',() => { if (wanted && !dialog.open) dialog.showModal(); });
  // The game listens to keys on the whole page; here they only serve the two buttons.
  dialog.addEventListener('keydown',event => { event.stopPropagation(); if (event.key === 'Escape') event.preventDefault(); });
  return {
    /** The line of the start, until the game is ready and writes its own there. */
    say(text) { if (line.textContent !== text) line.textContent = text; },
    /** `again` and `back` are what the buttons do; without one its button is away. */
    show({title, text, again:retry = null, back:leave = null}) {
      on = {again:retry,back:leave};
      wanted = true;
      const now = [title,text,!retry,!leave].join('|');
      if (dialog.open && now === last) return;
      last = now;
      dialog.querySelector('h2').textContent = title;
      dialog.querySelector('p').textContent = text;
      again.hidden = !retry; back.hidden = !leave;
      if (!dialog.open) dialog.showModal();
      (retry ? again : leave ? back : dialog).focus();
    },
    close() { on = {}; wanted = false; if (dialog.open) dialog.close(); }
  };
}
