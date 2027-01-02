// 本層所有 glb 都從這裡載入，貼圖記憶體控制在 180 MB 內。縮圖做法在共用模組 docs/shared/models/texture-budget.js，這裡只有本層的檔案清單。
import { GLTFLoader } from '../floor-010/vendor/loaders/GLTFLoader.js';
import { limitTextures } from '../../shared/models/texture-budget.js';
import { bytes, need } from './files.js';

// 村民、路人、魔物、小道具與石窟門用 512；主角、Boss、希爾文、建築與岩壁維持原尺寸
const SMALLER = /(^|\/)(npc_|foe_|crowd_|grotto-gate-kit)|\/props\//;
// 花、石頭、導板與拉桿的貼圖一張管好幾件，桌機留 1024
const SHARED = /\/props\/(field-props|sluice-gear)/;
export const capOf = (url) => (SHARED.test(url) && !globalThis.__f085LowSpec ? 0 : SMALLER.test(url) ? 512 : 0);
const loader = new GLTFLoader();
loader.loadAsync = async (url) => loader.parseAsync(await bytes(url), '');
limitTextures(loader, capOf);

// 一進來就同時開始下載全部模型，不必等前一批用完才下載下一批。之後要同一個檔，第一次會拿到這裡先載好的那一份
const early = new Map(), load = loader.loadAsync;
const take = (url) => { const p = early.get(url); early.delete(url); return p; };
export const glb = {
  /** 必要的模型：下載不到時載入畫面會問玩家，不會失敗 */
  loadAsync: (url) => take(url) || need(url, load),
  /** 可以沒有的模型：只試一次，失敗就丟出錯誤，由使用的人放替代品 */
  once: (url) => take(url) || load(url),
};
/** 開始下載。needed 每好一個呼叫 one()；spare 好了也呼叫 one()，不行就呼叫 less()。全部有結果時完成 */
export function loadEarly({ needed, spare = [] }, one, less) {
  return Promise.all([...needed.map((url) => { const p = need(url, load); early.set(url, p); return p.then(one); }),
    ...spare.map((url) => { const p = load(url); early.set(url, p); return p.then(one, less); })]);
}
