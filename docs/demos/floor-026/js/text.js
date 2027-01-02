// Every word on the page, in both languages.
const WORDS = {
  title: ['Floor 26: The Great Tree and Bellwether', '第 26 層：大樹之丘與領頭羊鎮'],
  floor: ['Floor 26', '第 26 層'],
  name: ['The Great Tree and Bellwether', '大樹之丘與領頭羊鎮'],
  building: ['Early build: the hill, the tree, the flock, and the town of Bellwether with a few of its people.', '製作中：目前做好了山丘、大樹、羊群、領頭羊鎮，還有幾位鎮民。'],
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
  pull: ['Pull Burr', '拉刺果'], burrStays: ['Burr won’t go any farther.', '刺果不肯再往前走。'],
  climb: ['Climb out', '爬出去'], climbDown: ['Climb down', '爬下去'], lift: ['Pick up the lamb', '抱起小羊'], give: ['Put the lamb down', '放下小羊'], fell: ['The ground gave way. Look for a dead root to climb.', '腳下的地塌了。找找看有沒有枯根可以爬。'],
  sit: ['Sit down', '坐下'], stand: ['Stand up', '站起來'],
  // What Halden says: floors/floor-026/npcs/npc-halden.md, section 6. The first is to you, the others are to his dog.
  halden: ['Halden', '霍登'], ask: ['Ask about the tree', '問大樹的事'],
  walkWhere: ['Walk where they walk.', '走牠們走的地方。'],
  bootsWet: ['Burr, tell them their boots are wet.', '刺果，跟人家說一聲，靴子都濕了。'],
  oneMissing: ['Burr, one’s missing.', '刺果，少了一隻。'],
  // The lost lamb's calls, for anyone who can't hear them.
  lambFarAhead: ['A lamb is calling, far off ahead of you.', '前方遠處有小羊在叫。'], lambFarLeft: ['A lamb is calling, far off to your left.', '左邊遠處有小羊在叫。'], lambFarRight: ['A lamb is calling, far off to your right.', '右邊遠處有小羊在叫。'], lambFarBehind: ['A lamb is calling, far off behind you.', '身後遠處有小羊在叫。'],
  lambNearAhead: ['A lamb is calling, not far ahead of you.', '前面不遠處有小羊在叫。'], lambNearLeft: ['A lamb is calling, close by on your left.', '左邊不遠處有小羊在叫。'], lambNearRight: ['A lamb is calling, close by on your right.', '右邊不遠處有小羊在叫。'], lambNearBehind: ['A lamb is calling, close behind you.', '身後不遠處有小羊在叫。'],
  lambHere: ['The lamb is calling for its mother.', '小羊在叫媽媽。'], lambBelow: ['The lamb is calling from the bottom of the hole.', '小羊在坑底叫。'],
  motherHears: ['Its mother has heard it.', '羊媽媽聽見了。'],
  littleBack: ['Burr, the little one’s back. I thought it was gone for good.', '刺果，小的回來了。我還以為找不回來了。'], whoFinds: ['Whoever finds it, names it.', '誰找回來的，誰取名。'],
  // Naming it.
  nameLamb: ['Name the lamb', '幫小羊取名'], nameIt: ['What will you call it?', '要叫牠什麼？'], nameDone: ['That’s its name', '就叫這個'], unnamed: ['Leave it unnamed', '不取名'], littleOne: ['The little one', '小的'], notKept: ['This browser can’t remember the lamb after you leave.', '這個瀏覽器記不住這隻小羊，離開後就會忘記。'],
  askingTree: ['Burr, they’re asking about the tree.', '刺果，有人問起那棵樹了。'],
  // What Wren says: floors/floor-026/npcs/npc-wren.md, section 5.
  wren: ['Wren', '芮恩'], talkWren: ['Talk to Wren', '跟芮恩說話'], askWren: ['What to say to Wren', '要跟芮恩說什麼'],
  askWay: ['Ask the way', '問路'], askAlong: ['Ask Wren to come along', '邀芮恩一起走'], askBoots: ['Ask about the muddy boots', '問靴子上的泥'], askWhite: ['Ask about the white fingers', '問手指上的白粉'],
  wrenHello: ['Welcome to Floor 26! The grass is soft, the soup’s still hot, and nobody died today.', '歡迎來到第 26 層！草很軟，湯還熱，今天沒有人死。'], wrenAlmost: ['…Oh, I left out a word. ‘Almost.’', '……啊，漏講兩個字。『幾乎』。'],
  wrenWay: ['Ask me? I’ve only led people the wrong way once in my life. Nobody’s signed up for the second time yet. Are you in?', '問我？我這輩子才帶錯一次路。第二次還沒人報名，你要不要？'],
  wrenAlong: ['Sure, I’ll go in front. Watch which way I walk, then go the other way. You can’t go wrong.', '好啊，我走前面。看我往哪走，你們就往反方向走，包準沒錯。'],
  wrenBoots: ['Sleepwalking. Funny thing, I do know the way when I’m asleep.', '夢遊啊。說也怪，我睡著了倒是認得路。'],
  wrenWhite: ['Flour. I help knead the dough. You’ve had some? How are your teeth?', '麵粉啊，我幫忙揉麵。你吃過啦？牙齒還好嗎？'],
  language: ['中文', 'English'], languageLabel: ['Switch to Chinese', '切換成英文'],
  help: ['Controls', '操作'],
  town: ['Bellwether', '領頭羊鎮'], south: ['South path', '南坡步道'], top: ['The hilltop', '山頂'], slope: ['Hillside', '山坡'],
  edge: ['The land beyond Bellwether isn’t open yet.', '領頭羊鎮外面還沒開放。'],
  edgeHill: ['This side of the hill isn’t open yet.', '山丘這一側還沒開。'],
  noWebgl: ['This page needs WebGL 2, and this browser doesn’t offer it. A recent Chrome, Edge, Firefox or Safari should work.', '這一頁需要 WebGL 2，但這個瀏覽器不支援。請改用新版的 Chrome、Edge、Firefox 或 Safari。'],
  failed: ['The hill couldn’t be loaded. Check your connection, then reload the page.', '山丘載入失敗。請檢查網路，再重新整理。'],
  lost: ['The picture stopped. Reload the page to go on.', '畫面中斷了。請重新整理頁面。'],
  noHalden: ['Halden couldn’t be loaded, so he isn’t on the hill this time.', '霍登載入失敗，這次山上見不到。'],
  noPeople: ['Halden and Wren couldn’t be loaded, so you won’t meet them this time.', '霍登和芮恩載入失敗，這次見不到他們。'],
  noWren: ['Wren couldn’t be loaded, so the bench by the inn is empty this time.', '芮恩載入失敗，這次旅店門口的長椅是空的。'],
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
