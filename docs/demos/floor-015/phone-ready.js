// ai_assisted: true · human_reviewed: false
// S41 for both entry pages: turning the phone, stray zoom, iPhone sound and the background.
import { watchOrientation } from '../../shared/phone/orient.js';
import { stopZoom } from '../../shared/phone/zoom.js';
import { unlockOnTap, playWhenSilent, pauseInBackground } from '../../shared/phone/sound.js';

/** `audio()` gives the page's audio engine once it exists; it owns the AudioContext. */
export function phoneReady(audio) {
  const ctx = () => { try { return audio()?.ctx; } catch { return null; } };
  const wake = () => { if (!document.hidden && ctx()?.state !== 'running') ctx()?.resume?.()?.catch?.(() => {}); };
  watchOrientation();
  stopZoom();
  playWhenSilent();
  unlockOnTap(wake);
  pauseInBackground({ pause: () => ctx()?.suspend?.()?.catch?.(() => {}), resume: wake });
}
