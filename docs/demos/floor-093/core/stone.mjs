// 場景貼圖（AI 繪圖，提示詞自己寫，見 README「出處」）。進地圖前先抓好；抓不到就用程式畫的頂著，照樣能玩。
// 這裡只管載圖，不依賴 three（zones/index.mjs 在測試裡也會讀到）；做成貼圖在 tile.mjs。
const FILES = {
    wall: 'city/wall', street: 'city/street', roof: 'city/roof', glass: 'city/glass', frost: 'land/frost', plate: 'land/plate',
    rock: 'land/rock', bark: 'land/bark', blossom: 'land/blossom', petals: 'land/petals', rime: 'land/rime', slab: 'land/slab',
    cloud: 'land/cloud', light: 'city/light', lamplit: 'city/light-street', dawnlit: 'city/light-dawn',
  },
  // 每張地圖用到哪幾張。只等這張地圖要的：網路慢的時候，標題才不會被還用不到的圖擋住。
  // 其他地圖的，標題出來之後在背後抓（zones/index.mjs 的 warmUp）。少列一張，那張地圖就會用素色，瀏覽器檢查 draw 會抓到
  NEED = {
    castle: [
      'wall', 'street', 'roof', 'glass', 'frost', 'plate', 'bark', 'blossom', 'rime', 'cloud', 'light', 'lamplit', 'dawnlit',
    ],
    avenue: ['street', 'frost', 'plate', 'rock', 'bark', 'blossom', 'petals', 'rime'],
    mountain: ['cloud', 'frost', 'rock', 'bark', 'blossom', 'rime'],
    court: ['frost', 'plate', 'bark', 'blossom', 'slab', 'cloud'],
  },
  got = {},
  asked = {};
export { NEED };
export const stones = () => got;
const one = name =>
  (asked[name] ??= new Promise(done => {
    const im = new Image();
    im.onload = () => {
      got[name] = im;
      done();
    };
    im.onerror = () => {
      asked[name] = null; // 下次換地圖再試一次
      console.warn(`[floor-093] 貼圖沒有載到，改用程式畫的：${name}`);
      done();
    };
    im.src = new URL(`../textures/${FILES[name]}.webp`, import.meta.url).href;
  }));
export const loadStones = id => Promise.all(NEED[id].map(one));
