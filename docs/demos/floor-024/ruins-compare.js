// Review only (?map=review&ruins=old or new): a button that changes between the old town as it was and as it is now, with the frame
// meter on, so that both can be judged on a phone in one visit. The meter starts anew with every change.
import { createFpsMeter } from '../../shared/fps-meter/fps-meter.js';
import { reviewButton } from './hud.js';

export function compareRuins({sunken, meter, getScale, search = location.search}) {
  const write = reviewButton(() => set(!sunken.before));
  meter ??= createFpsMeter({getScale,search:'?fps=1'});
  function set(before) {
    sunken.before = before;
    write(before ? '舊城：改之前' : '舊城：改之後');
    meter?.reset();
  }
  set(new URLSearchParams(search).get('ruins') === 'old');
  return meter;
}
