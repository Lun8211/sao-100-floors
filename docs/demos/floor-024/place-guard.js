// A place far from the town has its ground in a file of its own. Whoever stands there while it is missing would see an empty room or walk
// on nothing, so the game stops, says so and offers another try and the way back to the town. No DOM and no Three.js here.
export const patience = 1; // seconds; a change of quality fetches a place anew, and that is no news

/** `places`: [{id, name, on(x, y), loaded(), load()}] with load() a promise or null; `panel` from load-panel.js; `home()` starts the journey back. */
export function createPlaceGuard({places, panel, home}) {
  let here = null, waited = 0, failed = false, ours = false;
  function ask(place) {
    failed = false;
    Promise.resolve().then(() => place.load()).catch(() => { if (here === place) failed = true; });
  }
  return {
    get open() { return ours; },
    /** x and y on the map. `idle` is false while the player is being carried somewhere. */
    update(dt, x, y, idle) {
      const place = idle ? places.find(p => !p.loaded() && p.on(x,y)) ?? null : null;
      if (place !== here) { here = place; waited = 0; failed = false; }
      if (!place) { if (ours) { ours = false; panel.close(); } return; }
      waited += dt;
      if (waited < patience) return;
      if (!ours) { ours = true; ask(place); }
      panel.show({title:place.name,text:failed ? '這裡的場景沒有下載完，請檢查網路後再試一次。遊戲進度不受影響。' : '這裡的場景還在下載，請稍等。',
        again:failed ? () => ask(place) : null,back:home});
    }
  };
}
