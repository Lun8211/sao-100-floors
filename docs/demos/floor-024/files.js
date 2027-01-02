// Every model of the floor comes through here. The shared steady-load decides when to try again; this file says which file may keep the
// player waiting (`must`), which one the game starts without (`spare`), and what the start says meanwhile. No three.js in here.
import { AGAIN, WORDS, createDownloads, createRetry } from '../../shared/steady-load/steady-load.js';

const root = new URL('../../',import.meta.url).href, retry = createRetry();
let starting = true, loader = null, once = null, tell = () => {};
const onState = () => tell();
// Decoration gives up sooner, so that a file which hangs does not hold up the start.
const firm = createDownloads({root,onState}), light = createDownloads({root,stallMs:8000,onState}), soft = new Set();

/** From now on `models` (the shared glTF loader) gives up a download that hangs and tries a failed one once more. `limit()` caps the textures. */
export function install(models, limit) {
  loader = models;
  loader.loadAsync = async url => loader.parseAsync(await (soft.has(url) ? light : firm).bytes(url),'');
  limit();
  once = loader.loadAsync;
  loader.loadAsync = url => retry.twice(url,once);
}
/** A model the game cannot do without. While the game starts the player is asked and nothing fails; later it fails after two tries. */
export const must = url => starting ? retry.need(url,once) : loader.loadAsync(url);
export const mustJson = url => retry.need(url,firm.json);
/** A model the game does without: one try. */
export function spare(url) {
  soft.add(url);
  return once(url).finally(() => soft.delete(url));
}
export const spareBytes = url => light.bytes(url);
/** The files of a hero: he is needed, his stand-in for the shadows is not. */
export const heroFile = url => url.includes('_shade') ? spare(url) : must(url);
/** For whatever failed in the background: `run` clears the way for the next try, half a minute from now. */
export const later = run => setTimeout(run,AGAIN);

/** The words of the start: `panel` (load-panel.js) says how far it is and asks when files are missing. */
export function announce(panel) {
  tell = () => {
    if (!starting) return;
    const got = firm.state.got+light.state.got;
    panel.say(['正在載入湖岸…',got >= 1e6 && WORDS.got(got),(firm.state.quiet || light.state.quiet) && WORDS.slow].filter(Boolean).join('　'));
  };
  retry.onStuck = n => n ? panel.show({title:'下載沒有完成',text:WORDS.stuck(n),again:() => retry.retry()}) : panel.close();
}
/** The game can be played. */
export function started() { starting = false; }
