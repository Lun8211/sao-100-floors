// Every word on the page, in both languages.
const WORDS = {
  title: ['Floor 26: The Great Tree and Bellwether', '第 26 層：大樹之丘與領頭羊鎮'],
  floor: ['Floor 26', '第 26 層'],
  name: ['The Great Tree and Bellwether', '大樹之丘與領頭羊鎮'],
  building: ['Early build: the hill, the Great Tree, the flock and the hollow ground so far.', '製作中：目前做好了山丘、大樹、羊群和空洞的草皮。'],
  loading: ['Getting the hill ready…', '山丘準備中……'],
  move: ['Walk', '走路'], moveKeys: ['W A S D or arrow keys', 'W A S D 或方向鍵'],
  run: ['Run', '跑步'], runKeys: ['Hold Shift', '按住 Shift'],
  look: ['Look around', '看四周'], lookKeys: ['Drag the view', '拖曳畫面'],
  zoom: ['Closer or farther', '拉近拉遠'], zoomKeys: ['Mouse wheel', '滑鼠滾輪'],
  moveTouch: ['Drag on the left side', '拖曳畫面左側'], runTouch: ['Drag farther', '拖遠一點'], lookTouch: ['Drag on the right side', '拖曳畫面右側'], restTouch: ['Tap the button by the trunk', '靠近樹幹時點按鈕'],
  rest: ['Sit under the tree', '坐在樹下'], restKeys: ['E, close to the trunk', '靠近樹幹時按 E'],
  mute: ['Sound on or off', '開關聲音'], muteKeys: ['M', 'M'], soundOn: ['Sound: on', '聲音：開'], soundOff: ['Sound: off', '聲音：關'],
  noSound: ['Some sounds couldn’t be loaded, so it may be quiet here.', '有些聲音載入失敗，這裡可能會很安靜。'],
  calm: ['Less flicker', '減少閃爍'], on: ['On', '開'], off: ['Off', '關'], calmed: ['Stars and lamps hold steady, the wind is gentler, and the picture won’t shake.', '星光和燈火不再閃爍，風會小一些，畫面也不會搖晃。'],
  climb: ['Climb out', '爬出去'], fell: ['The ground gave way. Look for a dead root to climb.', '腳下的地塌了。找找看有沒有枯根可以爬。'],
  sit: ['Sit down', '坐下'], stand: ['Stand up', '站起來'],
  language: ['中文', 'English'], languageLabel: ['Switch to Chinese', '切換成英文'],
  help: ['Controls', '操作'],
  south: ['South path', '南坡步道'], top: ['The hilltop', '山頂'], slope: ['Hillside', '山坡'],
  edge: ['The way down to Bellwether isn’t open yet.', '往領頭羊鎮的路還沒開。'],
  edgeHill: ['This side of the hill isn’t open yet.', '山丘這一側還沒開。'],
  noWebgl: ['This page needs WebGL 2, and this browser doesn’t offer it. A recent Chrome, Edge, Firefox or Safari should work.', '這一頁需要 WebGL 2，但這個瀏覽器不支援。請改用新版的 Chrome、Edge、Firefox 或 Safari。'],
  failed: ['The hill couldn’t be loaded. Check your connection, then reload the page.', '山丘載入失敗。請檢查網路，再重新整理。'],
  lost: ['The picture stopped. Reload the page to go on.', '畫面中斷了。請重新整理頁面。'],
  plain: ['Your character’s model couldn’t be loaded, so a simpler one is standing in.', '角色模型載入失敗，先用簡單的模型代替。'],
};
const KEY = 'f026.language';
const asked = new URLSearchParams(location.search).get('lang');
let saved = null;
try { saved = localStorage.getItem(KEY); } catch { /* private window */ }
let language = [asked, saved].find(l => l === 'en' || l === 'zh') ?? (navigator.language?.startsWith('zh') ? 'zh' : 'en');
export const say = key => WORDS[key][language === 'en' ? 0 : 1];
export const getLanguage = () => language;
export function setLanguage(next) {
  language = next;
  try { localStorage.setItem(KEY, next); } catch { /* the choice just won't be remembered */ }
  write();
}
export function write(root = document) {
  document.documentElement.lang = language === 'en' ? 'en' : 'zh-Hant';
  document.title = say('title') + ' | SAO 100 Floors';
  for (const n of root.querySelectorAll('[data-say]')) n.textContent = say(n.dataset.say);
  for (const n of root.querySelectorAll('[data-label]')) n.setAttribute('aria-label', say(n.dataset.label));
}
