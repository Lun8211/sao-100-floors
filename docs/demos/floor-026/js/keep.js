// What this floor remembers from one visit to the next: that you brought the lamb back, and what you called it.
// Nothing else, and nowhere but in this browser: it goes into the save that all floors share (docs/shared/aincrad-save).
import { openSave, getFlag } from '../../../shared/aincrad-save/save.js';
import { tidy } from './naming.js';

const BACK = 'flag_f026_lamb_returned', NAME = 'flag_f026_lamb_name', WAITS = 2500; // milliseconds for the browser to answer

/** readOnly: look, but write nothing. blind: don't even look, as if it were the first visit. onTrouble: it couldn't be written down. */
export function createKeep({ readOnly = false, blind = false, onTrouble } = {}) {
  let session = null, last = Promise.resolve(); const said = {};
  try { session = openSave({ floor: 26, onReplaced() {}, ...(readOnly ? { readOnly: true } : {}) }); } catch (error) { console.warn('Nothing can be remembered here', error); }
  async function write(state) {
    if (readOnly) return true; if (!session) return false;
    const put = w => { w.setFlag(BACK, true); if (state.name !== null) w.setFlag(NAME, state.name); };
    let done = await session.patch(put); if (!done.ok && done.status === 'replaced') { await session.load(); done = await session.patch(put); } // another tab has begun a new save
    return done.ok && done.persistent !== false;
  }
  return {
    /** { returned, name }: name is null while nobody has decided, and '' if it is to stay without one. Never fails. */
    async load() {
      const nothing = { returned: false, name: null }; if (!session || blind) return nothing;
      try {
        const found = await Promise.race([session.load(), new Promise(r => setTimeout(r, WAITS, null))]), doc = found?.doc; if (!doc || getFlag(doc, BACK) !== true) return nothing;
        const name = getFlag(doc, NAME); return { returned: true, name: typeof name === 'string' ? tidy(name) : null };
      } catch (error) { console.warn('The save could not be read', error); return nothing; }
    },
    /** Write it down. tell: say so if that fails; otherwise it is tried again with the name. */
    save(state, tell = true) {
      last = last.then(() => write(state)).catch(error => { console.warn('The save could not be written', error); return false; }).then(ok => { if (!ok && tell && !said.trouble) { said.trouble = true; onTrouble?.(); } return ok; }); return last;
    },
  };
}
