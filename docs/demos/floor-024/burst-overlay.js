// The screen side of a burst and of a chief's close-up (see burst-cinema.js). The bars, the name on the lower bar, the lines and flashes, and the
// HUD that fades and cannot be pressed meanwhile are docs/shared/burst/burst-overlay.js; here is only what this floor adds for a chief.
// Plain DOM over the canvas, under the HUD, so it adds no draw call.
import { createBurstOverlay as createShared } from '../../shared/burst/burst-overlay.js';

const css = `
#burst-cinema.chief .lines{display:none}
#burst-cinema.chief .flash{background:var(--c)}
#burst-cinema .hint{display:none}
#burst-cinema.chief .hint{display:block;position:absolute;z-index:1;top:calc(12px + env(safe-area-inset-top,0px));right:calc(16px + env(safe-area-inset-right,0px));font-size:13px;color:#cfdde0;opacity:.75;animation:chief-hint .2s .2s ease-out backwards}
@keyframes chief-hint{from{opacity:0}}
`;

// `press(on)` hears of every finger and button that goes down or up: during the close-up of a chief it ends it.
export function createBurstOverlay(doc = document, press = null) {
  if (press) for (const [type,on] of [['pointerdown',true],['pointerup',false],['pointercancel',false]]) doc.addEventListener(type,() => press(on),true);
  const shared = createShared({doc,zIndex:0,foot:true,hide:'body>:not(canvas):not(#burst-cinema)'}), {root} = shared;
  const style = doc.createElement('style'), hint = doc.createElement('div');
  style.textContent = css;
  doc.head.append(style);
  hint.className = 'hint';
  hint.textContent = '點擊跳過';
  root.append(hint);
  // First in the body, like the skill tint: over the canvas, under every positioned piece of the HUD, so that during the blows the HUD
  // keeps its brightness and its buttons stay live.
  doc.body.prepend(root);
  const flash = root.querySelector('.flash');
  return {
    // view is fight.cinema, or null to hide everything.
    render(view) {
      shared.render(view);
      root.classList.toggle('chief',Boolean(view?.foe));
      // Before a chief only a dim tint, so that the room stays in sight.
      if (view?.foe && !view.calm) flash.style.opacity = String(Math.max(0,1-view.share/.06)*.22+Math.max(0,(view.share-.95)/.05)*.22);
    }
  };
}
