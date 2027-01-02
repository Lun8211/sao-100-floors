import { town, index as addresses, townView, uses, wards, shops as parcels } from './town-plan.js';
let address = null,
  angleMode = 'street';
// 蓋了房子的門牌。其餘是花海裡的空地，只留編號給任務和檢查對照。
const standing = town.filter((q) => !q.ghost);
function visit(id, view = 'street') {
  const q = addresses.get(id);
  if (!q || q.ghost || !['street', 'back', 'roof'].includes(view)) return false;
  if (q.type === 0 && q.store >= 0 && view === 'street') {
    inspect(q.store);
    return true;
  }
  go('M02', -1, q, view);
  return true;
}
import { biomes, habitatIds, state, habitats } from './habitats.js';
import { shopLots, streets, closestShop } from './districts.js';
import { clock, weather, tick, gust } from './field-events.js';
import { locate } from './field-plan.js';
import { flow } from './petal-drift.js';
import { realmScenes, floorAt as footing } from './realm.js';
import { worlds } from './realm-plan.js';
import { cadence, performanceMeter, screenBudget, shareGovernor } from './viewer-performance.js';
import { meadows, fields } from './bloom.js';
import { phases, createCrater } from './crater-scene.js';
import { eggDuration, shellState, stages } from './hatch.js';
import { LEVEL as hallFloor } from './crater-plan.js';
import { waterfront } from './harbor.js';
import { overhead } from './spire.js';
import { inHall, indoors, state as gateway, stops as portals } from './spire-plan.js';
import { blankOutfit, dress, setIds } from './carry-plan.js';
import { openWater } from './horizon.js';
import { wheelYard } from './sheds.js';
import { reliefs, relieve, dock } from './crew.js';
import { painted, apartFrom } from './artisan.js';
import { resume } from './chance.js';
import { studio } from './studio.js';
import { bakeCrag } from './crag.js';
import { bakeBark } from './bark.js';
import { bakeMagma } from './magma.js';
import { instanceCulling, scenery } from './cull.js';
import { signs } from './plaque.js';
import { sample } from './town-mesh.js';
import { front } from './front.js';
import { umbra } from './umbra.js';
import { whereabouts } from './whereabouts.js';
import { LAYER } from './critters.js';
import { T, pi, cos, sin } from './kit.js';
import { step, point, center, tower } from './layout.js';
import { climate, time } from './sky.js';
import { buildTower } from './tower.js';
import { early } from './heaven.js';
import { createTownAnimals } from './town-animals.js';
import { wild, swatches } from './wild.js';
import { hide } from './beacon.js';
import { pebbly } from './whitestone.js';
import { views } from './views.js';
import { blossom } from './nectar.js';
import { arrival, prefs, store } from './entry.js';
import { LINGER, credits } from './score-plan.js';
import { actionAdapter, grades, pastAct1, writePrefs } from './passage.js';
import { people } from './story.js';
import { setOut, zoneOf } from './walk.js';
import { ailments } from './duel-plan.js';
import { arms } from './arms-plan.js';
import { rainfall } from './rain.js';
import { blankLife } from './life-plan.js';
// 鏡頭此刻所在的地方。選單的機位是 current，走開以後兩者可以不同。
const place = whereabouts();
let macro = null;
// 步行模式。第一次按下才載入。
let trek = null,
  // 互動、對話和任務，與角色一起載入。
  meet = null,
  // 戰鬥的規則和畫面，以及介面。
  clash = null,
  gauge = null,
  // 店鋪的視窗，以及軸木林裡能做的事。
  counter = null,
  satchel = null,
  bench = null,
  dulled = 0,
  deeds = null,
  // 關古窯銅閥的小視窗。
  valve = null,
  // 小地圖。
  survey = null,
  // 支線，以及支線留在世界裡的東西。
  errands = null,
  leftovers = null,
  carillon = null;
const afoot = () => !!trek?.on;
function closely() {
  if (afoot()) halt();
  const i = fields.indexOf(place.id);
  if (i < 0) return false;
  if (macro) {
    camera.position.copy(macro.eye);
    camera.rotation.copy(macro.angles);
    camera.zoom = macro.zoom;
    pivot.copy(macro.pivot);
    macro = null;
  } else {
    const [x, r] = locate(i, camera.position);
    const q = blossom(i, x, r + 1.3, 2.35);
    if (!q) return false;
    macro = {
      eye: camera.position.clone(),
      angles: camera.rotation.clone(),
      zoom: camera.zoom,
      pivot: pivot.clone(),
    };
    const a = (i + 0.5) * step;
    pivot.fromArray(point(a, q.r, q.x + 0.095, q.y + (i === 1 ? -0.16 : 0.018)));
    camera.position.fromArray(point(a, q.r - 0.59, q.x + 0.058, q.y + (i === 1 ? 0.19 : 0.415)));
    camera.lookAt(pivot);
    camera.zoom = i === 1 ? 2.02 : 2.98;
  }
  camera.updateProjectionMatrix();
  modes();
  dirty = true;
  return true;
}
let shop = -1;
// 漫步時兩側的近景店面以前方一段為中心，走出一段路才更新。
let stroll = -1;
function strolling(p) {
  const i = Number(place.id[2]) - 1,
    a = i * step,
    ahead = camera.getWorldDirection(new T.Vector3()),
    r = p.x * sin(a) - p.z * cos(a),
    way = Math.sign(ahead.x * sin(a) - ahead.z * cos(a)) || 1;
  if (stroll < 0 || shopLots[stroll].i !== i || Math.abs(shopLots[stroll].r - (r + way * 20)) > 44) {
    let best = Infinity;
    shopLots.forEach((q, n) => {
      const d = Math.abs(q.r - (r + way * 20));
      if (q.i === i && d < best) [best, stroll] = [d, n];
    });
  }
  return stroll;
}
// 開著的店。有一個鋪位現在是花田，前後翻的時候跳過。
const trading = shopLots.map((_, n) => !parcels.find((s) => s.store === n).ghost);
function inspect(n, way = 1) {
  if (!Number.isInteger(n)) return;
  let idx = ((n % shopLots.length) + shopLots.length) % shopLots.length;
  while (!trading[idx]) idx = (idx + way + shopLots.length) % shopLots.length;
  go('M02', idx);
}
let quality = 'auto',
  budget = innerWidth < 790 ? 0.67 : 1;
// 五條大街的漫步機位。
const onAvenue = () => /^A0/.test(place.id) && !address && shop < 0;
const isGarden = (id) => worlds.includes(id) || fields.includes(id);
function sendGust() {
  if (!isGarden(place.id)) return false;
  gust();
  if (!motion) advance(2.3);
  dirty = true;
  return true;
}
function advance(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > 90) return false;
  flow.value += seconds * weather(clock.value + seconds * 0.5);
  tick(seconds);
  time.value += seconds;
  dirty = true;
  return true;
}
let phase = 0,
  hall,
  elapsedEgg = 0,
  previewEgg = false;
const inEgg = () => current.id === 'T02' && eggDuration(phase) > 0;
function toggleEgg() {
  previewEgg = !previewEgg;
  last = 0;
  dirty = true;
  modes();
}
function advanceEgg(dt) {
  if (!inEgg() || !previewEgg) return;
  elapsedEgg = Math.min(eggDuration(phase), elapsedEgg + dt);
  const state = shellState(phase, elapsedEgg);
  if (!state.remaining) {
    showPhase(state.next);
    return;
  }
  dirty = true;
}
function showEggTime() {
  const node = by('eggClock');
  if (!node) return;
  const t = Math.ceil(eggDuration(phase) - elapsedEgg);
  const label = t + (en ? ' s' : ' 秒');
  if (node.textContent !== label) node.textContent = label;
}
const topView = (id) => id === 'T02' || id === 'T03';
function modes() {
  // 走遠以後按所在的地區列出，不再留著進場那一處的按鈕。
  const id = place.roamed && (current.id !== place.id) && !atlas ? place.id : current.id,
    bar = by('modes');
  bar.replaceChildren();
  const option = ([zh, eng], active, fn) => {
    const btn = document.createElement('button');
    btn.textContent = en ? eng : zh;
    btn.setAttribute('aria-pressed', active);
    btn.onclick = () => {
      fn();
      if (!panel.open) canvas.focus();
    };
    bar.append(btn);
  };
  const index = habitatIds.indexOf(id);
  if (index >= 0) {
    const picker = document.createElement('select');
    picker.setAttribute('aria-label', en ? 'Realms' : '五境');
    for (const [i, row] of biomes.entries())
      picker.add(new Option(row[+en], worlds[i], false, i === index));
    picker.onchange = () => go(picker.value);
    bar.append(picker);
    option(['陣風 G', 'Gust G'], false, sendGust);
    option([motion ? '暫停 P' : '播放 P', motion ? 'Pause P' : 'Play P'], !motion, () => {
      motion = !motion;
      dirty = true;
      modes();
    });
    option(['花海', 'Meadow'], false, () => go(['F07', 'F01', 'F09', 'F08', 'F06'][index]));
    option(['五行地圖', 'Atlas'], false, () => go('M01'));
  } else if (id === 'M01') {
    biomes.forEach(([zh, eng], i) =>
      option([zh[0] + '境', eng.split(' ')[0]], false, () => go(habitatIds[i])),
    );
  } else if (['F02', 'M03', 'F03', 'F04', 'F05'].includes(id)) {
    option(['瀏覽五行世界', 'Explore realm'], false, () =>
      go(habitatIds[['F02', 'M03', 'F03', 'F04', 'F05'].indexOf(id)]),
    );
  }
  if (topView(id)) {
    for (const i of stages) option(phases[i], id === 'T02' && i === phase, () => showPhase(i));
    option(['上行門', 'Ascent'], id === 'T03', () => go('T03'));
    if (inEgg()) {
      const label = previewEgg
        ? ['暫停 P', 'Pause P']
        : elapsedEgg
          ? ['繼續 P', 'Resume P']
          : ['預覽孵化 P', 'Hatch P'];
      option(label, previewEgg, toggleEgg);
      const timer = document.createElement('span');
      timer.id = 'eggClock';
      bar.append(timer);
      showEggTime();
      if (elapsedEgg > 0 && !previewEgg)
        option(['重看', 'Restart'], false, () => {
          elapsedEgg = 0;
          toggleEgg();
        });
    }
  }
  if (fields.includes(id)) {
    option(['五行世界', 'Realms'], false, () => go(worlds[[1, 4, 0, 3, 2][fields.indexOf(id)]]));
    const colors = document.createElement('select');
    colors.setAttribute('aria-label', en ? 'Meadow' : '花海');
    for (const v of fields) {
      const item = views.find((q) => q.id === v);
      colors.add(new Option(name(item), v, false, id === v));
    }
    colors.onchange = () => go(colors.value);
    bar.append(colors);
    option(['陣風 G', 'Gust G'], false, sendGust);
    option([motion ? '暫停 P' : '播放 P', motion ? 'Pause P' : 'Play P'], !motion, () => {
      motion = !motion;
      dirty = true;
      modes();
    });
    option(macro ? ['返回 N', 'Back N'] : ['賞花 N', 'Close-up N'], !!macro, closely);
  }
  if (onAvenue()) {
    streets.forEach(([zh, english], i) => option([zh + '街', english], place.id === 'A0' + (i + 1), () => go('A0' + (i + 1))));
    option(['逛店鋪', 'Shops'], false, () => inspect(strolling(camera.position)));
    option(['清晨', 'Dawn'], dawn, () => turn(0));
    option(['正午', 'Noon'], noon, () => turn(0, false, true));
    option(['日暮', 'Dusk'], hour === 1, () => turn(hour === 1 ? 0 : 1));
    option(['夜晚', 'Night'], hour === 2, () => turn(hour === 2 ? 0 : 2));
    option([motion ? '暫停 P' : '播放 P', motion ? 'Pause P' : 'Play P'], !motion, () => {
      motion = !motion;
      dirty = true;
      modes();
    });
  }
  if (id === 'M02') {
    option(['門牌名錄', 'Town index'], !!address, () => directory());
    if (address) {
      option(['‹', '‹'], false, () => adjacent(-1));
      option(['正面', 'Front'], angleMode === 'street', () => visit(address.id));
      if (address.rear && !addresses.get(address.rear).ghost) option(['配套', 'Yard'], false, () => visit(address.rear));
      option(
        address.type === 4 ? ['另一側', 'Other side'] : ['背巷', 'Rear'],
        angleMode === 'back',
        () => visit(address.id, 'back'),
      );
      option(address.type === 4 ? ['樹冠', 'Canopy'] : ['屋頂', 'Above'], angleMode === 'roof', () =>
        visit(address.id, 'roof'),
      );
      const supplier = parcels.find((s) => s.rear === address.id && !s.ghost);
      if (supplier || address.owner)
        option(['前店', 'Shop'], false, () => visit(supplier?.id ?? address.owner));
      option(['›', '›'], false, () => adjacent(1));
      option(['俯瞰', 'City'], false, () => go('M02'));
    } else {
      const menu = document.createElement('select');
      menu.setAttribute('aria-label', en ? 'Shop directory' : '店鋪名錄');
      menu.add(new Option(en ? 'All shops' : '全部店鋪', '-1'));
      for (const [n, q] of shopLots.entries()) {
        if (trading[n]) menu.add(new Option(n + 1 + ' · ' + streets[q.i][+en] + ' / ' + q.title[+en], String(n)));
      }
      menu.value = String(shop);
      menu.onchange = () => {
        if (menu.value === '-1') go('M02');
        else inspect(Number(menu.value));
        canvas.focus();
      };
      bar.append(menu);
      if (shop >= 0) option(['‹', '‹'], false, () => inspect(shop - 1, -1));
      streets.forEach(([zh, english], i) =>
        option([zh + '街', english], shopLots[shop]?.i === i, () =>
          inspect(shopLots.findIndex((q, n) => q.i === i && trading[n])),
        ),
      );
      if (shop >= 0) {
        const q = parcels.find((v) => v.store === shop);
        option(['漫步', 'Stroll'], false, () => go('A0' + (shopLots[shop].i + 1)));
        option(['後門', 'Rear'], false, () => visit(q.id, 'back'));
        if (q.rear && !addresses.get(q.rear).ghost) option(['後街', 'Yard'], false, () => visit(q.rear));
        option(['›', '›'], false, () => inspect(shop + 1));
        option(['俯瞰', 'City'], false, () => go('M02'));
      }
    }
  }
  bar.hidden = !bar.childElementCount;
}
function showPhase(i) {
  const reset = current.id !== 'T02' || !!eggDuration(i) !== inEgg();
  phase = i;
  elapsedEgg = 0;
  previewEgg = false;
  if (reset) go('T02');
  else wording();
}
const canvas = document.querySelector('canvas');
const $ = (s) => document.querySelector(s),
  by = (id) => document.getElementById(id);
const args = new URLSearchParams(location.search);
const powerPreference = args.get('quality') === 'high' ? 'high-performance' : 'default';
if (!canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference })) {
  by('loading').textContent = '需要啟用 WebGL 2 · Please enable WebGL 2';
  throw Error('WebGL 2 unavailable');
}
const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference });
renderer.info.autoReset = false;
dock.send = (texture) => renderer.initTexture(texture);
bakeCrag(renderer);
bakeBark(renderer);
bakeMagma(renderer);
const meter = performanceMeter(renderer);
renderer.setSize(innerWidth, innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(52, innerWidth / innerHeight, 0.22, 18000);
const flowers = meadows(scene),
  landforms = habitats(scene);
const realms = realmScenes(scene, landforms);
const light = climate(scene, renderer, camera);
const crowd = instanceCulling(scene, true);
const shades = umbra(renderer, scene, light.sun, [crowd]);
scene.matrixWorldAutoUpdate = false;
const finish = studio(renderer, scene, (p) => footing(place.id, p) ?? 0, crowd);
// 天氣照塔的時刻排，看得到雨的地方才畫。
const rain = rainfall({ renderer, scene, camera, sky: light.sky });
let rained = 0,
  drops = 0;
finish.veil = (depth) => {
  const now = performance.now();
  rain.draw(motion && drops ? Math.min(0.1, (now - drops) / 1000) : 0, depth);
  drops = now;
};
finish.onlight = signs.written = () => (dirty = true);
if (!/^#[MTX]/.test(location.hash)) {
  const opening = location.hash.slice(1);
  light.set(0, false);
  finish.prime(scene, camera, [light.sea, ...swatches(opening, hide(worlds.indexOf(opening)))], opening);
}
const spire = buildTower(scene);
const background = new T.Group();
scene.add(background);
let city;
// 五梭城和紫藤。進城的機位才搭。
const fresh = await Promise.all([import('./city2-scene.js'), import('./wisteria.js'), import('./breath.js')]);
// 紫藤。strain 是最近每幀的毫秒數，跟不上時放慢飄動。
// 每開一片響一聲，照五行的順序。還沒有聲音的時候就安靜地開。
const chime = (k) => clash?.rumble?.flute?.([293.66, 329.63, 440, 369.99, 587.33][k], 2.4, 0.5);
// 打通的五境。網址的 marks=0 到 5 只改畫面，方便看圖，不碰存檔。
const marksNow = () => (args.has('marks') ? fresh[2].realmOrder.slice(0, +args.get('marks') || 0) : (shared?.lit ?? []));
let flower = null,
  strain = 20,
  weak = false,
  petalTick = 0;
const fill = scene.children.find((o) => o.isHemisphereLight);
// 紫藤底下：太陽被花擋掉一大半，留下柔柔的紫色天光。出了城牆就還原。
const peach = new T.Color(0xf3cdb4);
function grove() {
  const p = camera.position;
  if (Math.hypot(p.x, p.z) > 960 || p.y > 140) return;
  light.sun.intensity *= hour === 2 ? 0.6 : 0.58;
  if (dawn) {
    light.sun.color.set(0xffcf96);
    fill.color.set(0xf3dfe6);
    fill.intensity = 0.92;
    if (scene.fog) scene.fog.color.lerp(peach, 0.6);
    return;
  }
  fill.color.set(hour === 2 ? 0x5a5aa8 : hour === 1 ? 0xf0c0ae : 0xe4e0f2);
  fill.intensity = hour === 2 ? 0.34 : 1.05;
  // 正午的日頭最大，花底下反而要收一點，石頭才不會白成一片。
  if (noon) {
    light.sun.intensity *= 0.56;
    fill.intensity = 0.8;
  }
}
// 地形還在背景計算，先搭不相干的部分。
// 製輪院、水門和塔橋各有專屬機位，去到才搭。其他機位不必等它們。
const annex = () => {
  const g = new T.Group();
  g.visible = false;
  scene.add(g);
  return g;
};
const yard = annex(),
  harbor = annex(),
  deck = annex(),
  ocean = openWater(scene);
// 各區開始取亂數的位置。固定下來，先搭後搭都是同一批花木、瓦片和紋理。
const spots = {
  harbor: { artisan: 309497898 },
  deck: { artisan: 3428516225 },
  city: { artisan: 4200587633 },
};
function erect(id) {
  if (id === 'C02' && !yard.children.length) wheelYard(yard);
  if (id === 'S02' && !harbor.children.length) apartFrom(spots.harbor, () => waterfront(harbor));
  if ((id === 'S02' || id === 'S04') && !deck.children.length) apartFrom(spots.deck, () => overhead(deck));
}
erect(location.hash.slice(1));
resume(spots.city);
const breath = () => new Promise((next) => setTimeout(next));
const land = new T.Group();
scene.add(land);
let landscape = null,
  raising = null;
const raise = () =>
  (raising ??= reliefs()
    .then((shapes) => wild(land, shapes))
    .then((update) => (landscape = update)));
await raise();
const third = ['S05', 'S06', 'T01'];
const sites = ['C02', 'S02', 'S04'];

const text = {
  title: ['星芒花海與孤塔', 'Starbloom Fields and the Lone Tower'],
  home: ['全層地圖', 'Floor atlas'],
  sun: ['白天、日暮、夜晚', 'Day / dusk / night'],
  clock: ['跟隨塔鐘（日本時間）', 'Follow the tower clock (JST)'],
  weather: ['天氣：自動、下雨、放晴', 'Weather: automatic / rain / clear'],
  names: ['地圖標記', 'Map labels'],
  walk: ['從這裡步行（V）', 'Walk from here (V)'],
  help: ['操作說明', 'Controls'],
  system: ['系統選單', 'System menu'],
  plus: ['放大', 'Zoom in'],
  minus: ['縮小', 'Zoom out'],
  reset: ['重設視角', 'Reset view'],
  close: ['關閉', 'Close'],
  next: ['下一機位', 'Next view'],
  back: ['上一機位', 'Previous view'],
  pick: ['選擇機位', 'Choose view'],
  map: ['直徑 5.80 km　／　11 區', '5.80 km　/　11 zones'],
  inspect: ['自由鏡頭　·　拖曳環視', 'Free camera　·　Drag to look'],
  afoot: ['步行', 'Walking'],
  instructions: [
    'Esc 開系統選單，J 看任務，I 開隨身小包。\nWASD 走動，Shift 疾跑，拖曳轉鏡頭，滾輪調整遠近，R 回到起點。走近人或物件按 F 互動。對話時 F 或 Enter 繼續，上下鍵或數字鍵選回答，Esc 離開。\n\n戰鬥在淺紫花海。左鍵攻擊，E 劍技，Q 水平四方斬，Space 跳躍（拔劍後是閃避），按住右鍵或 C 格擋，Tab 鎖定，Z 藥水，X 結晶。按 E 時的方向鍵決定用哪一招。刀落下前一瞬格擋就是彈反。\n城裡、五境和五片花海都走得進去，五境打通以後孤塔也會打開。過橋先等鋼桿掃完。圓廳裡按 1 換手，2 代釘銅楔，3 全員總攻或敲音叉，G 潑水皮囊。\n下海沒有踏潮靴就只能游泳，拔不了劍。穿上靴子可以踏冰，B 裝冷鹽，G 急排。\n\n觀測模式在設定頁開關，用自由鏡頭看全層。選擇下方地名切換機位，五梭城可查門牌、商店、後巷及樹木。拖曳環視，滾輪或雙指縮放，全景可右鍵拖移。WASD 移動，Q / E 升降，Shift 加速。花海按 N 賞花，花海和五境按 G 喚起陣風，P 暫停或播放環境動畫。方向鍵左右切換機位，R 重設鏡頭，H 隱藏介面。按 V 或上方的人形按鈕從眼前的地方走起。\n塔頂圓廳可選黑蛋與黑白蛋，按 P 預覽孵化或暫停。\n自由鏡頭沒有碰撞限制。',
    'Esc opens the system menu, J the quests and I the satchel.\nWASD moves, Shift sprints, drag turns the camera, scroll changes its distance and R returns to the start. Press F near people or objects. In a talk, F or Enter goes on, the arrows or digits pick an answer and Esc leaves.\n\nFight in the lilac meadow. Click to attack, E for a sword skill, Q for Horizontal Square, Space to dodge, hold the right button or C to guard, Tab to lock on, Z for a potion and X for a crystal. The direction held when you press E picks the skill. Guard the instant a blow lands to parry.\nThe city, all five realms and five meadows are walkable. The Lone Tower opens once all five realms are clear. Wait for the steel bar before crossing a bridge. In the Crown Hall, 1 calls a switch, 2 sends someone to drive a wedge, 3 calls an all-out attack or strikes the fork, and G splashes a water skin.\nWithout tide boots you can only swim, and a blade cannot be drawn in the water. With them you walk on ice: B loads cold salt, G vents.\n\nObserver mode is a switch on the settings page: a free camera over the whole floor. Choose a view below, or open the city to inspect shops, back lanes and trees. Drag to look, pinch or scroll to zoom, right-drag to pan the atlas. Move with WASD, Q / E for height, Shift for speed. N is a meadow close-up, G brings wind, P pauses motion. Arrows change views, R resets and H hides controls. Press V or the figure button to walk from where you are looking.\nIn the Crown Hall select an egg and press P to preview or pause hatching.\nFree camera without collision.',
  ],
};
let en = new URLSearchParams(location.search).get('lang') === 'en',
  current = views[0],
  atlas = true,
  evening = false,
  // 0 白天，1 日暮，2 夜晚。
  hour = 0,
  labels = true,
  dirty = true;
const t = (k) => text[k][+en],
  name = (v) => (en ? v.name_en : v.name_zh);
const panel = by('panel'),
  pins = [],
  keys = new Set(),
  pointers = new Map(),
  pivot = new T.Vector3();
const marker = (id, a, r, color) => {
  const el = document.createElement('button'),
    v = views.find((s) => s.id === id);
  el.style.setProperty('--t', color);
  by('pins').append(el);
  el.onclick = () => go(v.id);
  pins.push([el, v, new T.Vector3(...point(a, r))]);
};
marker('M02', 0, 0, '#ffe2a1');
['F02', 'M03', 'F03', 'F04', 'F05'].forEach((id, i) =>
  marker(
    id,
    step * i,
    i === 1 ? 1935 : 1710,
    ['#ffce55', '#73d9ff', '#99db71', '#ff7c41', '#f4b783'][i],
  ),
);
['F01', 'F06', 'F07', 'F08', 'F09'].forEach((id, i) =>
  marker(id, step * (i + 0.5), 2180, ['#a5cfff', '#c8a3ff', '#fff9df', '#ffbc77', '#ffa5bc'][i]),
);
function wording() {
  modes();
  document.documentElement.lang = en ? 'en' : 'zh-Hant';
  document.title = '043 · ' + t('title') + (landing || afoot() ? '' : en ? ' · Observer mode' : ' · 觀測模式');
  by('kind').textContent = en ? 'OBSERVER' : '觀測模式';
  $('h1').textContent = t('title');
  by('lang').textContent = en ? '繁' : 'EN';
  for (const el of document.querySelectorAll('[data-i]')) {
    el.title = t(el.dataset.i);
    el.setAttribute('aria-label', el.title);
  }
  for (const [el, v] of pins)
    el.textContent = v.id === 'M03' ? (en ? 'Mirror Sea' : '水 · 鏡堤') : name(v);
  $('#pick b').textContent = current.id;
  $('#pick span').textContent = name(current);
  if (shop >= 0)
    $('#pick span').textContent =
      shopLots[shop].title[+en] + '  ' + (shop + 1) + ' / ' + shopLots.length;
  if (address) $('#pick span').textContent = address.id + ' · ' + address.name + ' · ' + address.form;
  by('pick').title = t('pick');
  by('info').textContent = atlas ? t('map') : t('inspect');
  if (inEgg())
    by('info').textContent = en ? 'Shell study · P to play or pause' : '孵化預覽 · P 播放或暫停';
  if (sites.includes(current.id))
    by('info').textContent = en ? '4 YARD　5 QUAY　6 SPIRE' : '4 製輪院　5 水門　6 暮塔';
  if (['C01', 'S01', 'S03'].includes(current.id))
    by('info').textContent = en ? '1 PLAZA　2 AVENUE　3 GATE' : '1 廣場　2 望塔街　3 五紋銅門';
  if (third.includes(current.id))
    by('info').textContent = en ? '7 GATE　8 DUSK　9 STAIRS' : '7 開門　8 暮街　9 雙梯';
  if (onAvenue()) by('info').textContent = en ? 'WASD · Stroll　P · Pause' : 'WASD · 漫步　P · 暫停';
  if (fields.includes(place.id))
    by('info').textContent = en ? 'N · Close-up　G · Gust' : 'N · 賞花　G · 陣風';
  if (afoot()) by('info').textContent = t('afoot');
  by('walk').setAttribute('aria-pressed', afoot());
  by('pins').hidden = !labels || current.id !== 'M01';
  by('names').hidden = current.id !== 'M01';
  by('names').setAttribute('aria-pressed', labels);
  by('sun').setAttribute('aria-pressed', evening);
  by('clock').setAttribute('aria-pressed', light.sky.live);
  by('weather').setAttribute('aria-pressed', !!rain.forced);
  dirty = true;
}
// 俯瞰直接畫到螢幕，其餘都走同一套後製。
const closeView = () => !atlas;
function resize() {
  governor.ease();
  if (quality === 'auto') budget = innerWidth < 790 ? 0.67 : 1;
  const a = innerWidth / innerHeight;
  const ratio = screenBudget(innerWidth, innerHeight, devicePixelRatio, quality, budget);
  if (
    renderer.getPixelRatio() !== ratio ||
    canvas.width !== Math.floor(innerWidth * ratio) ||
    canvas.height !== Math.floor(innerHeight * ratio)
  )
    renderer.setDrawingBufferSize(innerWidth, innerHeight, ratio);
  camera.aspect = a;
  camera.fov =
    (2 *
      Math.atan(
        Math.tan(((afoot() ? 58 : address ? (angleMode === 'roof' ? 56 : 81) : current.fov) * pi) / 360) /
          Math.min(
            1,
            atlas ? a * 1.12 : Math.max(0.65, ['S04', 'T01'].includes(current.id) ? a / 0.8 : a),
          ),
      ) *
      180) /
    pi;
  camera.clearViewOffset();
  if (current.id === 'S02' || current.id === 'S04') {
    const offset =
      (current.id === 'S02' ? 0.142 : -0.282) *
      Math.min(1, Math.tan((current.fov * pi) / 360) / Math.tan((camera.fov * pi) / 360));
    camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * offset, innerWidth, innerHeight);
  }
  if (['S03', 'S05'].includes(current.id)) {
    const offset = (0.5 * (6.74 / 81)) / Math.tan((camera.fov * pi) / 360);
    camera.setViewOffset(innerWidth, innerHeight, 0, -innerHeight * offset, innerWidth, innerHeight);
  }
  camera.updateProjectionMatrix();
  dirty = true;
}
function release() {
  keys.clear();
  pointers.clear();
  if (afoot()) clash?.command('guard-off');
  if (document.pointerLockElement) document.exitPointerLock();
}
function go(id, storeIndex = -1, site = null, angle = 'street') {
  if (afoot()) halt();
  cold = true;
  macro = null;
  previewEgg = false;
  elapsedEgg = 0;
  last = 0;
  address = site;
  angleMode = angle;
  shop = storeIndex;
  const v = views.find((s) => s.id === id) || views[0];
  current = v;
  id = v.id;
  document.body.classList.toggle('atlas', id === 'M01');
  atlas = id.startsWith('M') && shop < 0 && !site;
  // 逛到別處時，夜晚和塔鐘保持不變。
  hour = light.sky.live ? light.sky.hour : hour === 2 ? 2 : +v.dusk;
  evening = hour > 0;
  if (evening) noon = dawn = early.on = false;
  release();
  const view = site ? townView(site, angle) : shop >= 0 ? townView(parcels.find((q) => q.store === shop)) : v;
  place.enter(id, view.eye);
  finish.renew();
  camera.position.fromArray(view.eye);
  pivot.fromArray(view.target);
  if (inEgg()) {
    camera.position.fromArray(point(step, tower - 10.6, 0, hallFloor + 4.18));
    pivot.fromArray(point(step, tower, 0, hallFloor + 2.48));
  }
  camera.rotation.order = 'YXZ';
  camera.lookAt(pivot);
  camera.near = atlas ? 5 : address || shop >= 0 ? 0.32 : 0.16;
  camera.zoom = 1;
  spire.open(+(id === 'S05' || id === 'T01'));
  spire.upper(+(id === 'T03'));
  stroll = -1;
  light.set(hour, atlas, noon);
  canvas.focus({ preventScroll: true });
  wording();
  resize();
  shared?.moved(id);
}
const projected = new T.Vector3();
// 共用選單與存檔，第一幕出現以後才載入。
let shared = null;
let cold = true,
  warming = false,
  gathering = false,
  pending = false,
  arriving = false,
  later = null,
  visits = 0;
window.floor43 = Object.freeze({
  get performance() {
    return meter.read();
  },
  // 進場後仍在背景準備鏡頭外的物件。
  get pending() {
    return pending || warming || arriving || !light.sky.whole;
  },
});
let lastGardenShadow = -1;
// 陰影以外的地方加進新東西時加一，四圈陰影一起重畫。
let swap = 0;
// 廣場的小動物。走遠以後停下，不佔資源。
let creatures = null,
  fauna = null,
  opened = false;
// 上次畫陰影時的時段，以及上一幀程式運算用掉的毫秒數。
let shaded = null,
  labour = 0;
const frameSize = new T.Vector2();
camera.layers.enable(LAYER);
let hudX, hudY, hudZ, bearing;
function render(waterOnly) {
  // 地形搭好了但還在預備著色器時，去到看得見它的地方就直接顯示。
  if (landscape) land.visible = true;
  if (cold && !landscape) {
    // 花草和鏡頭都貼著地形走。地形還沒搭好就換到別處時，先等它。
    by('loading').hidden = false;
    raise().then(() => {
      land.visible = true;
      dirty = true;
    });
    dirty = false;
    return;
  }
  renderer.info.reset();
  const p = camera.position;
  const was = place.id,
    here = place.at(p, atlas || !!address || shop >= 0);
  // 走進另一區，說明列和按鈕跟著換。
  if (here !== was) wording();
  const zone = habitatIds.indexOf(here);
  landforms(p, zone);
  // 步行進塔時，塔裡是另一套可以走的場景。
  const keep = clash?.foes.keep,
    aloft = !!keep?.shown && afoot(),
    sealed = here === 'T04' && p.y > 45;
  const inside = !aloft && Math.hypot(p.x - center[0], p.z - center[2]) < 65;
  spire.spray.visible = here === 'S03' || here === 'S05';
  spire.roof.visible = !atlas && p.y < 380 && !['C01', 'S03', 'S05'].includes(here) && !onAvenue();
  spire.stair.visible = inside || here === 'S05' || here === 'T01';
  spire.hall.visible = inside || here === 'S05';
  // 天坑有自己的風暴，外頭的天和城都看不到。
  light.dome.visible = current.id !== 'M01' && !topView(here);
  // 跟隨塔鐘時，日落月升會換上對應的街燈與配色。
  if (light.sky.live && light.sky.hour !== hour) turn(light.sky.hour, true);
  light.weather = rain.state;
  const easing = light.focus(p, /^(C0|S01|S06|A0)/.test(here) ? 'S01' : address || shop >= 0 ? 'shop' : onAvenue() ? 'avenue' : here, here, motion, place.roamed);
  grove();
  // 廣場的霧是替街景調的。人在樓上往窗外看時放淡，湖和孤塔才看得清楚。
  if (housing?.room && scene.fog) scene.fog.density = Math.min(scene.fog.density, 0.00039);
  erect(here);
  yard.visible = here === 'C02' && !afoot();
  harbor.visible = here === 'S02';
  deck.visible = harbor.visible || here === 'S04';
  spire.distant(deck.visible);
  spire.showInterior(here);
  ocean(here);
  if (sites.includes(here) || here === 'T01') spire.roof.visible = false;
  const top = topView(here);
  spire.root.visible = !top;
  // 爬到第三座橋以上就先在背景備好，推開大門時不必停下來等。
  if (!hall && aloft && p.y > 200 && !top) {
    hall = createCrater(scene, renderer);
    hall.root.visible = false;
    arrivals.push([hall.root, () => {}]);
    settle();
  }
  if (top) {
    hall ??= createCrater(scene, renderer);
    spire.roof.visible = false;
  }
  if (hall) {
    // 走進來打的時候，火光、蛋殼、銅線和出口照戰況走。
    const raid = aloft ? clash.duel.raid : null,
      at = raid ? { idle: 0, over: 0, fight: raid.form + 1, egg: raid.form + 4 }[raid.stage] : phase,
      egg = raid ? (raid.egg ? shellState(at, raid.egg.t) : null) : inEgg() ? { ...shellState(phase, elapsedEgg), still: !elapsedEgg } : null;
    if (egg && !raid) showEggTime();
    hall(
      top,
      raid || here === 'T02' ? (egg ? (egg.dual ? 3 : 1) : at) : 0,
      raid ? clash.finale.door : here === 'T03',
      p,
      egg,
      raid && (raid.form === 2 || raid.stage === 'over') ? raid.lines.map((l) => (raid.stage === 'over' ? 0.8 : l.left > 0 ? 0 : raid.window > 0 ? 1.5 : 0.42)) : null,
      raid?.crater ?? null,
    );
  }
  const inField = fields.includes(here);
  background.visible =
    !top &&
    ((!inField && zone < 0 && here !== 'T04') ||
      Math.hypot(p.x, p.z) < 1100 ||
      (p.y > 80 && here[0] !== 'T') ||
      p.x * sin(camera.rotation.y) + p.z * cos(camera.rotation.y) > 0);
  // 搭好就先送出它的著色器，顯示卡不必等其他東西搭完才開工。
  if (background.visible && !city) {
    city = fresh[0].buildCity2(background);
    flower = fresh[1].createWisteria({ parent: background, light });
    city.meshes.push(...flower.meshes);
    creatures = createTownAnimals(background, light.sun);
  }
  fauna = creatures?.(p, atlas, !!theatre?.herd) ?? null;
  fauna?.write(camera, renderer.getDrawingBufferSize(frameSize).multiplyScalar(closeView() ? finish.share : 1).round());
  flowers(p, here, budget, evening, camera);
  realms.update(zone, p, budget, camera);
  if (address || shop >= 0 || /^[FEW]/.test(here)) spire.roof.visible = false;
  // 從廣場向外看，視錐止於市區霧層內，天空同步縮入遠裁面。
  const localPlaza = here === 'C01' && p.length() < 126 && p.y < 30;
  const localTown = !!address || shop >= 0 || onAvenue();
  renderer.shadowMap.enabled = !atlas;
  camera.updateMatrixWorld();
  landscape?.(p, atlas, here, camera);
  // 廣場上看不到城外。地形遠在霧後，不必送去繪製。
  // 塔頂的天坑四面是坑壁，山下的地形同樣看不到。
  if (landscape && (localPlaza || sealed || top || (Math.hypot(p.x, p.z) < 700 && p.y < 26))) land.visible = false;
  scene.userData.lightRegion = address
    ? address.id + angleMode + hour
    : shop >= 0
      ? 'lot' + shop
      : onAvenue()
        ? 'avenue' + here
      : zone >= 0
        ? 'field' + zone + '-' + Math.round(state[zone].power * 2) + '-' + state[zone].revision
        : '';
  scene.userData.townInspection = !!address;
  scene.userData.flowerFocus = macro ? camera.position.distanceTo(pivot) : 0;
  scene.userData.roamed = place.roamed;
  scene.userData.townLight = scenery.revision + '/' + hour;
  scene.userData.meadowEco = (inField || zone >= 0) && budget < 0.75;
  // 花影隨風擺動，近處的陰影隔一小段時間重畫。
  if ((inField || zone >= 0) && clock.value - lastGardenShadow > (budget < 0.75 ? 0.4 : 0.18)) {
    lastGardenShadow = clock.value;
    waterOnly = false;
  }
  const mode = localTown || /^(C01|S01)/.test(here) ? 'shop' : here;
  // 位置一幀只算一次，主畫面、倒影和陰影共用。
  scenery.frame++;
  // 場景根矩陣固定為單位矩陣。未進入的店鋪和區域，重新顯示時才更新整棵樹。
  for (const branch of scene.children) if (branch.visible) branch.updateMatrixWorld(true);
  if (!warming && !cold) {
    const scenes = [hour, shop, address?.id, background.visible, land.visible, swap].join('/');
    shades.refresh(camera, scenes, lastGardenShadow, scenery.detail, place.roamed && hour === shaded, scenery.revision);
    shaded = hour;
    // 步行時鏡頭一直在動，細節以三分之一的高度換級，看不出差別，頂點少很多。
    crowd.update(camera, canvas.height * (afoot() ? 0.34 : 1), mode === 'C01' ? 0.642 : null, atlas, scenes);
  }
  front.on = mode[0] === 'W';
  if (cold) {
    // 著色器在背景編譯，介面照常回應，舊畫面保留到新場景可以完整繪製。
    cold = false;
    const visit = ++visits;
    by('loading').hidden = false;
    const alive = () => visit === visits;
    gathering = true;
    const together = async () => {
      // 街景搭好才收單，搭建途中用到的紋理也交給背景。
      const filled = painted().then(relieve);
      await filled;
      if (!alive()) return;
      gathering = false;
      const warmed = finish.warm(scene, camera, closeView(), mode, { alive, filled });
      // 材質清單已經列好。等編譯的空檔先清點街景。
      await crowd.ahead(alive);
      return warmed;
    };
    // 準備工作出錯也要進場，由渲染器在繪製時補編，不可停在載入畫面。
    const entered = together().catch((e) => {
      console.error('[floor-043] entry', e);
      gathering = false;
    });
    entered.then((rest) => {
      if (!alive()) return;
      warming = false;
      dirty = true;
      later = rest;
    });
    warming = true;
  }
  if (warming) return;
  if (!warming && !cold) rain.prepare(afoot() ? trek.eye : p, scenery.revision + '/' + swap);
  if (flower && background.visible) flower.reflect(camera, { dome: light.dome, mist: scene.fog?.color ?? new T.Color(0x9fb4cc), weak: weak || quality === 'eco' });
  finish.movers(afoot() ? trek.patches(camera) : [], afoot() && trek.brisk);
  finish(scene, camera, closeView(), mode, waterOnly);
  if (!opened) {
    opened = true;
    light.sky.show();
    crowd.refine();
    window.dispatchEvent(new CustomEvent('floor43-open'));
  }
  by('loading').hidden = !landing;
  if (!landing) document.body.classList.remove('landing');
  if (placing) placing--;
  if (later) {
    const rest = later;
    later = null;
    pending = true;
    const visit = visits;
    rest(() => {
      // 剛亮出來的物件還沒挑選過，下一幀一併檢查。
      scenery.revision++;
      dirty = true;
    }).finally(() => {
      if (visit === visits) pending = false;
    });
    settle().then(foresee);
  }
  meter.record(here, quality, budget, scene.userData.mainStats, closeView() ? finish.share : 1);
  const east = Math.round(p.x), north = Math.round(-p.z), height = Math.round(p.y);
  if (east !== hudX || north !== hudZ || height !== hudY) {
    hudX = east;
    hudZ = north;
    hudY = height;
    by('coord').textContent = 'E ' + east + '　N ' + north + '　↥ ' + height + ' m';
  }
  if (bearing !== camera.rotation.y) {
    bearing = camera.rotation.y;
    $('#compass svg').style.transform = 'rotate(' + bearing + 'rad)';
  }
  if (current.id === 'M01' && labels)
    for (const [el, v, pos] of pins) {
      const q = projected.copy(pos).project(camera);
      el.hidden =
        !labels || current.id !== 'M01' || Math.abs(q.x) > 0.94 || Math.abs(q.y) > 0.87 || q.z > 1;
      el.style.left = (q.x + 1) * 50 + '%';
      el.style.top = (1 - q.y) * 50 + '%';
    }
  dirty = easing || finish.restless || scenery.busy || shades.behind;
}
// ---- 步行 ----
let boarding = false,
  // 正式進場：登入後直接以角色站在中央轉移門前。角色就緒以前不露出觀測鏡頭的畫面。
  landing = arrival.formal,
  // 登入畫面底下還要畫幾幀，揭開時人已經站好。
  placing = 0,
  // 角色的著色器備妥、現身以後完成。
  embodied = null,
  // 進觀測模式以前角色站的地方。
  parted = null,
  journey = null,
  glide = null,
  stones = null,
  chimes = null,
  housing = null,
  pastime = null,
  daily = null,
  theatre = null,
  passers = null,
  nightfall = null,
  album = null,
  score = null,
  market = null,
  workshop = null,
  hud = null,
  // 上次記下的位置，以及站定的時刻。
  kept = null,
  stood = 0;
const tell = (zh, eng) => {
  const el = by('notice');
  el.textContent = en ? eng : zh;
  el.hidden = false;
  clearTimeout(tell.fade);
  tell.fade = setTimeout(() => (el.hidden = true), 3600);
};
// 小劇場的字幕。第一句上面寫劇名，點一下跳到下一句。
const reel = Object.assign(document.createElement('button'), { id: 'reel', type: 'button', hidden: true });
reel.onclick = () => (theatre?.skip(), canvas.focus({ preventScroll: true }));
document.body.append(reel);
function subtitle(name, text) {
  reel.hidden = !text;
  if (!text) return;
  const line = document.createElement('span'),
    head = name && Object.assign(document.createElement('b'), { textContent: en ? name[1] : name[0] });
  line.textContent = en ? text[1] : text[0];
  line.setAttribute('role', 'status');
  reel.replaceChildren(...(head ? [head] : []), line);
}
async function board() {
  const [{ createTrek }, { createEncounter }, { createClash }, { createGauge }, { createCounter }, { createBench }, { createDeeds }, { createChart }, { createValve }, { createJourney }, { createCarillon }, { createGlide, dip }, { createStones }, { createChimes }, { createMarket }, { createSide }, { createSideProps, relaySolids }, { createHousing }, { createPastime }, { createRooms }, { rooms, within, overlook }, { roomScript, roomExtras }, rules, { createLife }, { lifeSolids, scope }, { createPassers }, { createScore }, { createSatchel }, , { createStage }, { buildProps }, { createNight }, { createAlbum }] = await Promise.all([
    import('./trek.js'),
    import('./encounter.js'),
    import('./clash.js'),
    import('./gauge.js'),
    import('./counter.js'),
    import('./bench.js'),
    import('./deeds.js'),
    import('./chart.js'),
    import('./valve.js'),
    import('./journey.js'),
    import('./carillon.js'),
    import('./glide.js'),
    import('./stones.js'),
    import('./chimes.js'),
    import('./market-tune.js'),
    import('./side-run.js'),
    import('./side-props.js'),
    import('./rooms-run.js'),
    import('./pastime.js'),
    import('./rooms.js'),
    import('./rooms-plan.js'),
    import('./rooms-words.js'),
    fetch(new URL('../../shared/stats/stats-rules.json', import.meta.url)).then((r) => r.json()),
    import('./life-run.js'),
    import('./life-plan.js'),
    import('./passers.js'),
    import('./score.js'),
    import('./satchel.js'),
    import('./life-props.js'),
    import('./scene-run.js'),
    import('./scene-props.js'),
    import('./night-run.js'),
    import('./album.js'),
  ]);
  // 走近才載入的人、物件和怪物，同樣先備妥著色器。
  const admit = (root, appear) => {
    // 現身的東西要重新挑選實例，否則鏡頭不動時只有影子。
    arrivals.push([root, () => ((dirty = true), scenery.revision++, appear())]);
    settle();
  };
  const made = await createTrek({ scene, camera, sun: light.sun, admit });
  made.ground.piles(realms.piles);
  const glowing = [0, 0, 0, 0, 0];
  carillon = createCarillon({
    strike: (i) => (glowing[i] = 1),
    bell: (hz) => clash.rumble.toll(hz),
    unbar: (k) => (spire.unbar(k), k >= 1 && (gateway.open = true)),
    creak: () => (clash.ring('crack', { pitch: 0.32, gain: 1 }), tell('五聲都響了。孤塔的門正在打開', 'All five bells have rung. The tower door is opening')),
    done: () => tell('塔門開了。回城找柯林', 'The tower stands open. Return to Corin in the city'),
  });
  warpHome = dip;
  deeds ??= createDeeds({ bells: { hold: () => carillon.hold(), play: (wait) => carillon.play(wait) }, shared: () => shared, clash: () => clash, stage: () => meet.stage, tell, pack: () => host.packed(), valve: (job) => (release(), valve.show(job)), formal: arrival.formal, ride: async () => (release(), !!(await journey?.board())), glide: (id, back) => (release(), !!glide?.ride(id, back)), folk: () => trek?.folk, stones: () => stones, pass: (spot, then) => (release(), dip(() => (trek.to(spot, spot.look), then?.()))) });
  // 城鎮日常：補給箱、屋門、街頭動物、二十五行和小屋。
  album ??= createAlbum();
  daily ??= createLife({
    live: async (deal) => (await systems).live(deal),
    life: () => shared?.life ?? blankLife(),
    view: () => errands.view(),
    has: (id) => shared?.has(id) ?? 0,
    gear() {
      const p = shared?.pack ?? {},
        { worn = null, owned = {} } = shared?.rack ?? {},
        { hero } = clash.duel;
      return { worn, top: Object.values(owned).some((o) => o.level >= 10), dull: !!worn && owned[worn].left < arms[worn].wear / 5, boots: !!p.boots, treads: !!p.treads, bracers: !!p.bracers, goggles: !!p.goggles, clasp: !!p.clasp, cloak: !!p.cloak, oil: hero.oil > 0 };
    },
    tell,
    ring: (name, o) => clash.ring(name, o),
    bell: (hz) => clash.rumble.toll(hz),
    flute: (hz, len) => clash.rumble.flute(hz, len, 1),
    play: (kind, song) => (release(), pastime.play(kind, song)),
    counter: (who) => (release(), counter.show(who)),
    eat: (big) => clash.duel.eat(big),
    // 手上的武器還剩幾成耐久。隨身佩劍不會磨損，傳回 null。
    wear() {
      const { worn = null, owned = {} } = shared?.rack ?? {};
      return worn ? owned[worn].left / arms[worn].wear : null;
    },
    restore: async (share) => (await systems).restore(share),
    warm: () => (clash.duel.hero.hp = clash.duel.hero.max),
    snap: (who, name, id) => snap(who, name, id),
    prints: album,
    sip: (long) => clash.duel.sip(long),
    pass: (spot) => dip(() => trek.to(spot, spot.look)),
    stuck: () => (clash.engaged ? ['附近還有敵人，車夫不肯走', 'The driver won’t leave with enemies nearby'] : null),
    yard: () => shared?.kiln.goggles || shared?.quarry.treads || shared?.tide.boots || !!shared?.flask || meet?.stage === 'ready',
    blink: (then) => dip(then),
    peer: (on) => trek.peer(on ? scope : null),
    climb: (o, up) => (release(), trek.rung(o, up), true),
    watch: (id) => theatre.play(id),
    watchmen: () => nightfall?.men ?? [],
    perch: (p, look) => trek.perch(p, look),
    animals: () => fauna?.animals ?? [],
    moved: () => housing.moved(),
    after: (s, fn) => setTimeout(() => afoot() && fn(), s * 1000),
    flash() {
      const el = Object.assign(document.createElement('div'), { id: 'shutter' });
      document.body.append(el);
      el.addEventListener('animationend', () => el.remove());
      setTimeout(() => el.remove(), 900);
    },
  });
  // 支線。留在世界裡的東西走近才搭。
  errands ??= createSide({ shared: () => shared, stage: () => meet.stage, tell, ring: (name, o) => clash.ring(name, o), now: () => performance.now(),
    hour: () => hour,
    turn: (next) => (next === 'noon' ? turn(0, false, true) : turn(+next)),
    noon: () => noon,
    play: (kind) => (release(), pastime.play(kind)),
    crafted: (kind, quality) => daily.crafted(kind, quality),
    duel: () => clash.duel,
    go: (id) => housing.go(id),
    blink: (then) => dip(then),
    pass: (spot) => dip(() => trek.to(spot, spot.look)),
    eat: () => clash.duel.eat(),
    mend(cure) {
      const { hero, ill } = clash.duel;
      hero.hp = hero.max;
      if (cure) for (const id of Object.keys(ailments)) ill.clear([id]);
      clash.supply();
    },
    menu: async () => (await systems).open('profile'),
    peer: (on) => trek.peer(on ? overlook : null),
    cabin: () => daily.cabin,
    caption: (zh, en) => (zh ? tell(zh, en) : null),
    bell: (hz) => clash.rumble.toll(hz),
    flute: (hz, len) => clash.rumble.flute(hz, len, 1),
    pay: async (n) => (await systems).spendCol(n),
    restore: async (share) => (await systems).restore(share),
  });
  made.ground.add([...relaySolids(), ...lifeSolids()]);
  const dwelling = () => ({ ...errands.view(), life: daily.life, prints: album });
  // 推得開門的八間屋子。
  const chambers = createRooms({ scene, admit, extras: roomExtras });
  housing ??= createHousing({
    trek: () => made,
    rooms: chambers,
    state: dwelling,
    cabin: () => daily.cabin,
    shut: (id) => (clash.engaged ? ['附近還有敵人，不能進屋', 'You can’t go in with enemies nearby'] : errands.shut(id)),
    tell,
    ring: (name, o) => clash.ring(name, o),
    scripts: (id) => roomScript(id, errands.view()),
    entered: (id) => (errands.entered(id), daily.entered(id)),
  });
  // 路人繞開站在街上的熟面孔。
  const standing = people.map((p) => ({ x: p.x, y: -p.z }));
  nightfall ??= createNight({
    folk: () => trek.folk,
    height: (p) => made.ground.heightAt(p),
    view: () => errands.view(),
    lurking: () => errands.lurking,
    forge: people.find((p) => p.id === 'marla'),
    ring: (name, o) => clash.ring(name, o),
    glimpsed: () => daily.act('life:glimpse'),
  });
  passers ??= createPassers({ scene, camera, height: made.ground.heightAt, small: matchMedia('(pointer: coarse)').matches, view: () => errands.view(), english: () => en });
  score ??= createScore(() => (prefs.muted ? 0 : prefs.music / 100));
  // 小劇場。人和動物走近才就位，字幕浮在畫面上方，不擋走路。
  theatre ??= createStage({
    view: () => daily.now,
    folk: () => trek.folk,
    zoo: () => fauna,
    ground: made.ground,
    eye: () => (!afoot() || housing.room || zoneOf(trek.at) !== 'city' ? null : trek.at),
    seen(p) {
      const { position: eye, rotation } = camera,
        x = p.x - eye.x,
        z = p.z - eye.z;
      return Math.hypot(x, z) < 55 && x * -Math.sin(rotation.y) + z * -Math.cos(rotation.y) > -1;
    },
    aim: () => meet.wanted,
    props(list, spot) {
      const body = buildProps(scene, list),
        key = JSON.stringify(list);
      body.spot = { x: spot.x, y: made.ground.heightAt(spot) ?? 0, z: spot.z, yaw: spot.yaw };
      body.root.name = 'floor43_scene_' + key.length;
      body.root.visible = false;
      body.plant(body.spot, spot.yaw, light.sun);
      body.root.updateMatrixWorld(true);
      admit(body.root, () => body.gone || trek.folk.prop(body, true));
      return body;
    },
    drop(body) {
      body.gone = true;
      trek.folk.prop(body, false);
      body.root.removeFromParent();
      body.dispose();
    },
    line: subtitle,
    done: (id) => daily.act('life:seen:' + id),
    busy: () => meet.open || trek.at.high || clash.engaged || pastime.open || counter.open || satchel.open || stones.moving || housing.moving,
    blink: (then) => dip(then),
    bell: (hz) => clash.rumble.toll(hz),
    ring: (name, o) => clash.ring(name, o),
    english: () => en,
  });
  const keepsakes = createSideProps({ scene, ground: made.ground, admit, side: errands, daily });
  leftovers = keepsakes;
  // 路石之間的傳送。黑幕和滑索共用一張。
  stones ??= createStones({
    at: () => trek.at,
    keep: () => shared?.spire ?? {},
    busy: () => (clash.dead ? 'down' : inHall(trek.at) ? 'boss' : clash.engaged ? 'combat' : ''),
    move: (spot) => trek.to(spot, spot.look),
    prepare: () => clash.foes.keep.ready(),
    search: location.search,
  });
  pastime ??= createPastime({
    get en() {
      return en;
    },
    sound: (name, o) => clash.ring(name, o),
    note: (hz) => clash.rumble.flute(hz, 0.34, 1),
    close: () => canvas.focus({ preventScroll: true }),
  });
  chimes ??= createChimes({
    get en() {
      return en;
    },
    bell: (hz) => clash.rumble.toll(hz),
    done: () => deeds.tuned(),
    close: () => canvas.focus({ preventScroll: true }),
  });
  valve ??= createValve({
    get en() {
      return en;
    },
    turn: (job, k, good) => (job === 'wedge' ? clash.heave(k, good) : clash.foes.kiln.turn(k / 3)),
    sound: (name, o) => clash.ring(name, o),
    done: (job) => (job === 'wedge' ? (clash.duel.pry(), deeds.done('wedge')) : (clash.duel.shut(), deeds.done('valve'))),
    close: () => canvas.focus({ preventScroll: true }),
  });
  counter ??= createCounter({
    get en() {
      return en;
    },
    pack: () => shared.pack,
    realms: () => shared.lit,
    side: () => shared.side,
    buy: async (who, id) => (await systems).buy(who, id),
    sell: async (who, id) => (await systems).sell(who, id),
    have: (id) => shared.has(id),
    rations: (id) => shared.life.rations[id] ?? 0,
    done: (id) => id === 'meal' && clash.duel.eat(),
    sound: (name) => clash.ring(name),
    close: () => canvas.focus({ preventScroll: true }),
  });
  satchel ??= createSatchel({
    get en() {
      return en;
    },
    pack: () => shared.pack,
    bag: () => shared.life.bag,
    outfit: () => shared.life.outfit,
    zone: () => zoneNow(),
    use: carryUse,
    outfitTo: rig,
    async refit(id, slot, have) {
      if (clash.engaged) return ['附近還有敵人，不能換裝', 'You can’t change with enemies nearby'];
      const ok = await daily.act(`life:refit:${id}:${slot}`, have);
      host.packed();
      return ok;
    },
    manual: async () => {
      const ok = await daily.act('life:manual');
      host.packed();
      return ok;
    },
    sound: (name) => clash.ring(name),
    close: () => canvas.focus({ preventScroll: true }),
  });
  bench ??= createBench({
    get en() {
      return en;
    },
    rack: () => shared.rack,
    col: () => shared.pack.col,
    has: (id) => shared.has(id),
    realms: () => shared.lit,
    smith: async (verb, key) => (await systems).smith(verb, key),
    sound: (name, o) => clash.ring(name, o),
    close: () => canvas.focus({ preventScroll: true }),
  });
  meet ??= createEncounter({
    side: errands,
    life: daily,
    get en() {
      return en;
    },
    release,
    focus: () => canvas.focus({ preventScroll: true }),
    journal: () => systems.then((s) => s.open('journal')).catch(() => {}),
    tell,
    pay: async (name) => (await systems).pay(name),
    check: async () => (await systems).check(),
    bounty: async () => (await systems).bounty(),
    counter: (who) => (release(), counter.show(who)),
    bench: () => (release(), bench.show()),
    gift: (what) => deeds.gift(what),
    lit: () => shared?.lit ?? [],
    board: () => deeds.board(),
    read: (what) => deeds.read(what),
    script: (id, stage) => deeds.script(id, stage) ?? housing.script(id),
    room: (deed) => errands.room(deed),
    route: (at, goal) => housing.route(at, goal) ?? deeds.route(at, goal),
    chimes: () => (release(), chimes.show()),
    warp(id) {
      release();
      const why = stones.request(id);
      if (why) tell(...why);
    },
    around: (at) => (at.high ? daily.around(at) : within(at) ? housing.around(at) : [...housing.around(at), ...errands.around(at), ...daily.around(at), ...deeds.around(at)]),
    place: (stage) => deeds.place(stage),
    tally: (stage) => deeds.tally(stage),
  });
  const rank = () => shared?.rank ?? { level: 56, exp: 0, name: 'PLAYER' };
  gauge = createGauge({
    get en() {
      return en;
    },
    get pad() {
      return hud;
    },
    name: () => rank().name,
    exp: () => rank().exp,
    marks: () => meet.marks,
    goggles: () => clash.duel.hero.goggles,
    watch: () => !!shared?.pack.watch,
    sights: () => deeds.sights(made.at, made.ground),
    mess: () => daily?.mess.view ?? [],
    flask: () => !!shared?.flask,
    haven: () => deeds.haven(made.at).name,
    press: fight,
    revive() {
      const spot = deeds.haven(trek.at);
      clash.revive();
      host.packed();
      trek.to(spot, spot.look);
      canvas.focus({ preventScroll: true });
    },
  });
  clash = createClash({
    scene,
    camera,
    sun: light.sun,
    trek: made,
    admit,
    rules,
    gauge,
    host: {
      level: () => rank().level,
      quiet: () => !motion,
      hitRealm: (i, hit) => realms.hit(i, hit, motion, false),
      sound: () => prefs,
      flask: () => !!shared?.flask,
      goggles: () => clash.duel.hero.goggles,
      spend: (id) => shared?.spend(id),
      deed: (what, id) => deeds.done(what, id),
      async earn(gain) {
        if (gain.exp) daily.felled();
        await shared?.earn(gain.exp && errands.zeal > 1 ? { ...gain, exp: Math.round(gain.exp * errands.zeal) } : gain);
        const lv = rank().level;
        if (lv <= clash.duel.hero.level) return;
        clash.raise(lv);
        gauge.rank(lv);
      },
    },
  });
  made.fight = clash;
  made.missed = (how) => how === 'slip' && (clash.ring('hit', { pitch: 0.5, gain: 0.5 }), tell('踩空了。順著瓦坡滑回街上', 'You miss the boards and slide down the tiles to the street'));
  journey = createJourney({
    trek: made,
    clash,
    gauge,
    host: {
      get en() {
        return en;
      },
      get pad() {
        return hud;
      },
      done: () => deeds.done('gate'),
    },
  });
  market = createMarket({ flute: (hz, len, k) => clash.rumble.flute(hz, len, k), whole: () => !!shared?.spire.cleared, quiet: () => meet.open || chimes.open || clash.engaged || !!carillon.pending });
  // 紫藤城各條街的工匠聲。戰鬥、對話、奏鐘時安靜。
  import('./craft-sounds.js').then(({ createCraftSounds }) => (workshop = createCraftSounds({ audio: () => clash.audio, volume: () => (prefs.muted ? 0 : prefs.effects / 100), quiet: () => !motion || meet.open || chimes.open || clash.engaged || !!carillon.pending })));
  glide = createGlide({ trek: made, clash, host: { wind: (v) => clash.rumble.rail(v * 0.45) } });
  const chart = createChart(gauge.root),
    // 四十五公尺內看得到的怪物。藤牆和管子是地形，不算。
    crowd = (at) => clash.duel.foes.filter((q) => !['dead', 'bound'].includes(q.state) && !['hedge', 'pipe', 'relief'].includes(q.kind) && Math.hypot(q.x - at.x, q.z - at.z) < 45).map((q) => ({ x: q.x, z: q.z, mended: q.mended, big: q.plan.boss }));
  // 配樂跟著人在哪裡、和誰打。
  const fluted = people.find((p) => p.id === 'hazel');
  let brawl = { size: '', until: 0 };
  const orchestra = (at) => {
    if (!clash.audio) return;
    score.begin(clash.audio);
    const { duel } = clash,
      lord = duel.foes.find((q) => q.plan.boss && !['bound', 'dead', 'return'].includes(q.state)),
      foot = housing.street ?? at,
      foes = duel.foes.filter((q) => !q.mended && !['idle', 'return', 'rooted', 'bound', 'dead', 'pop'].includes(q.state));
    if (foes.length) {
      // 精英加入以後換曲，打到這一場結束。
      const big = foes.some((q) => q.plan.named) || (performance.now() < brawl.until && brawl.size === 'big');
      brawl = { size: big ? 'big' : 'small', until: performance.now() + LINGER * 1000 };
    }
    score.update(
      {
        zone: zoneOf(foot), room: !!housing.room, indoors: indoors(at), dead: clash.dead, egg: duel.raid.stage === 'egg',
        // 小屋裡有銅匣，清晨的鐘、編鐘和小遊戲都要聽得清楚。
        quiet: housing.room === 'cabin' || errands.dawning || chimes.open || pastime.open || !!carillon.pending,
        boss: lord && { kind: lord.kind, share: lord.hp / lord.max, move: lord.move?.plan, t: lord.t },
        // 打完再留幾秒，怪物一隻接一隻時不會斷斷續續。
        fight: performance.now() < brawl.until ? brawl.size : '',
        // 早市的笛手在旁邊吹的時候讓他一些。
        hour, near: Math.hypot(fluted.x - foot.x, fluted.z - foot.z) < 30,
      },
    );
  };
  // 小地圖下面的地名。
  const whereNow = (at) => {
    const zone = indoors(at) ? 'tower' : zoneOf(at),
      place = views.find((o) => o.id === zone);
    if (zone === 'city') return { name: en ? 'City of Five Shuttles' : '五梭城', kind: '' };
    if (zone === 'tower') return { name: en ? 'The Lone Tower' : '孤塔', kind: 'danger' };
    return { name: place ? name(place) : en ? 'Inner Sea' : '內海', kind: place ? 'field' : 'danger' };
  };
  survey = (dt) => {
    const { at, facing } = made,
      { stage } = meet;
    // 領到五境工圖才有小地圖。直達網址不走劇情，直接給。
    chart.draw(dt, prefs.radar && !within(at) && (!arrival.formal || stage === 'ready' || pastAct1(stage)), at, facing, () => ({ ground: made.ground, folk: people, foes: crowd(at), place: whereNow(at), aim: meet.aim(at), errand: errands.goal(at)?.spot, pins: daily.flags, stashes: [...(errands.charted ? deeds.stashes() : []), ...daily.spots] }));
    errands.update(dt, at);
    trek.folk.appear('runner', errands.lurking);
    daily.update(dt, zoneOf(at) === 'city', housing.room ? null : at, zoneOf(at), ['swim', 'ice'].includes(clash.duel.tide.mode) ? clash.duel.tide.mode : null);
    trek.drift = daily.mess.sway(performance.now() / 1000);
    // 進了境域，換上那裡非穿不可的裝備。
    if (zoneNow() !== dressed) host.packed();
    {
      // 人在樓上時，窗外的街上照樣有人走。
      const foot = housing.street ?? at;
      passers.update(dt, zoneOf(foot) === 'city', foot, hour, standing, noon);
      nightfall.update(dt, zoneOf(foot) === 'city' && !housing.room ? foot : null);
    }
    clash.duel.hero.merry = daily.merry;
    clash.duel.rail.flagged = errands.lane;
    // 武器磨掉的耐久，打完這一場或攢到六十才寫一次。
    const nick = clash.chipped();
    dulled += nick;
    if (nick) shared?.blunt(nick);
    if (dulled && (dulled > 60 || !clash.engaged)) shared?.blunt((dulled = 0), true);
    if (keepsakes.advance(at)) dirty = true;
    theatre.update(dt);
    made.awake = !!shared?.lit.includes('wood');
    carillon.update(dt);
    for (const [i, k] of glowing.entries()) if (k) spire.pulse(i, (glowing[i] = k < 0.01 ? 0 : k * Math.exp(-1.5 * dt)));
    deeds.muster(at);
    deeds.rest(at);
    stones.step(dt);
    const shade = by('dip');
    housing.step(dt);
    if (chambers.update(dt, hour, dwelling())) dirty = true;
    const dark = stones.moving ? stones.dark : housing.dark;
    if (dark || shade.style.opacity) shade.style.opacity = dark || '';
    market.update(dt, at);
    workshop?.update(at, camera.rotation.y, hour === 2);
    orchestra(at);
  };
  // 先備妥著色器再現身，走動途中不會停住。
  embodied = new Promise((seen) => arrivals.push([made.root, () => ((dirty = true), made.appear(), seen())]));
  return made;
}
// 現在算哪一境。塔裡不自動換裝。
const zoneNow = () => (!trek || indoors(trek.at) || housing?.room ? 'city' : (zoneOf(trek.at) ?? 'city'));
// 換成第幾組。打鬥中不換。
async function rig(id) {
  if (clash.engaged) return ['附近還有敵人，不能換裝', 'You can’t change with enemies nearby'];
  const ok = await daily.act('life:outfit:' + id);
  if (ok) host.packed(true);
  return ok;
}
// 隨身包裡的東西用一次。傳回布林，或傳回不能用的原因。
async function carryUse(id) {
  if (id === 'tea' || id === 'brew') return daily.act('life:brew:' + id);
  if (id === 'cure') return fight0('cure') || ['身上沒有異常狀態', 'Nothing to cure right now'];
  if (id === 'nut') return satchel.shut(), fight('nut');
  const why = clash.dead || inHall(trek.at) ? ['圓廳裡用不了轉移', 'Teleports don’t work in the Crown Hall'] : clash.engaged ? ['附近還有敵人，不能傳送', 'You can’t travel with enemies nearby'] : zoneNow() === 'city' && !indoors(trek.at) ? ['你已經在城裡了', 'You are already in the city'] : null;
  if (why) return why;
  if (!shared.pack[id]) return false;
  satchel.shut();
  shared.spend(id);
  clash.ring('crystal');
  tell('轉移：五梭城', 'Teleport: City of Five Shuttles');
  const { spot } = portals.find((o) => o.id === 'plaza');
  warpHome(() => trek.to(spot, spot.look));
  return true;
}
const fight0 = (name) => clash.command(name);
let warpHome = (fn) => fn();
// 步行時的一個戰鬥動作。回傳有沒有做成。
function fight(name) {
  if (glide?.on) return false;
  if (journey?.on) return journey.press(name.replace('-off', ''), !name.endsWith('-off'));
  if (!afoot() || !clash || meet.open || counter.open || bench.open || satchel.open || valve.open || chimes.open || pastime.open || errands.dawning || stones.moving || housing.moving || housing.room || clash.dead) return false;
  // 附近沒有怪物時，滑鼠左鍵留給轉鏡頭。
  if (name === 'attack' && !hud && !clash.hot) return false;
  // 沒拔劍也沒有敵人時，閃避鍵用來跳。
  if (name === 'dodge' && !clash.hot && !clash.duel.hero.armed) return trek.hop();
  // 觸控沒有鎖定鍵，出手時自動鎖定最近的對手。
  if (hud && ['attack', 'skill', 'burst'].includes(name) && !clash.focus) clash.command('lock');
  return clash.command(name, trek.wayOf(keys));
}
// 由目前看的地方走起。spot 是存檔裡上次走到的位置。
async function walk(spot = null) {
  if (boarding || !opened) return;
  boarding = true;
  by('walk').disabled = true;
  if (!trek && !landing) tell('正在載入角色', 'Loading the character');
  try {
    trek ??= await board();
    const located = !!address || shop >= 0,
      // 走開過的鏡頭和指定的門牌就地走起，其餘從機位的起點出發。
      from = spot ?? (located || (place.roamed && !atlas) ? { ...camera.position } : null),
      look = spot?.yaw ?? camera.rotation.y,
      plan = setOut(current.id, from);
    if (atlas || located || current.id !== plan.id) go(plan.id);
    const p = plan.spot ?? { x: camera.position.x, y: 0, z: camera.position.z };
    if (gateway.open && indoors(p)) await clash.foes.keep.ready();
    if (!trek.begin(p, plan.here ? look : camera.rotation.y)) throw Error('no ground near ' + plan.id);
    // 觸控按鍵晚一步才到，互動先接上。
    meet.begin(trek, null);
    if (plan.afar) tell(...(gateway.open ? ['先從水門出發。踏冰渡海，塔門已經開了', 'Starting at the Water Gate. Cross the sea on ice. The tower door is open'] : ['先從水門出發。踏冰可以渡海，塔門要等五境打通才會開', 'Starting at the Water Gate. You can cross the sea on ice. The tower door opens once all five realms are clear']));
    else by('notice').hidden = true;
    document.body.classList.add('afoot');
    clash.level(shared?.rank.level ?? 56);
    host.packed();
    deeds.resume();
    errands.resume();
    gauge.root.classList.toggle('calm', !motion);
    if (landing) {
      // 載入畫面蓋到角色現身。最多多等十五秒，免得卡在門口。
      placing = Infinity;
      settle();
      await Promise.race([embodied, new Promise((next) => setTimeout(next, 15000))]);
      // 人站好以後再畫三幀，等登入畫面揭開才亮出血條和按鍵說明。
      landing = false;
      placing = 3;
      dirty = true;
      await arrival.done;
    }
    gauge.begin();
    document.body.classList.remove('clean');
    if (matchMedia('(pointer: coarse)').matches) {
      const { mountTouch } = await import('./trek.js');
      const mounted = await mountTouch(actionAdapter(host.controls), (dx, dy) => trek.turn(dx, dy)).catch((e) => console.error('[floor-043] touch', e));
      if (afoot()) hud = mounted;
      else mounted?.destroy();
    }
    document.body.classList.toggle('pad', !!hud);
    if (hud) {
      meet.begin(trek, hud);
      gauge.begin();
    }
    release();
    wording();
    resize();
    settle();
  } catch (e) {
    console.error('[floor-043] walk', e);
    if (afoot()) halt();
    tell('角色載入失敗，仍可瀏覽地圖', 'The character failed to load. The map still works');
  } finally {
    boarding = landing = false;
    if (placing === Infinity) placing = 0;
    by('walk').disabled = false;
    // 進場途中不畫幕後的畫面，由下一幀收起載入畫面。
    dirty = true;
  }
}
// 中央轉移門前的落腳處，離門二十一公尺，整座門和人都看得到。
const doorstep = () => ({ x: -20.07, y: 0, z: 6.51, yaw: Math.atan2(-20.07, 6.51) });
// 觀測模式由設定頁開關。收起時回到角色原本站的地方，沒走過就從轉移門出發。
const observe = (on) => (on ? afoot() && halt() : !afoot() && walk(parted ?? doorstep()));
// 換成觀測模式，鏡頭留在原地。
function halt() {
  journey?.quit();
  carillon?.finish();
  glide?.quit();
  counter.shut();
  bench.shut();
  shared?.blunt(0, true);
  valve.shut();
  chimes.shut();
  meet.leave();
  gauge.leave();
  if (document.pointerLockElement) document.exitPointerLock();
  parted = { ...(housing?.street ?? trek.at) };
  shared?.walked(parted);
  trek.end();
  leftovers?.hide();
  theatre?.dismiss(true);
  housing?.quit();
  errands?.quit();
  daily?.quit();
  passers?.hide();
  score?.quit();
  hud?.destroy();
  hud = null;
  document.body.classList.remove('afoot', 'pad');
  release();
  pivot.copy(camera.position).add(camera.getWorldDirection(new T.Vector3()));
  wording();
  resize();
}
function change(n) {
  go(views[(views.indexOf(current) + n + views.length) % views.length].id);
}
function zoom(f) {
  if (afoot()) return trek.zoom(1 / f);
  camera.zoom = T.MathUtils.clamp(camera.zoom * f, 0.68, atlas ? 12 : 5);
  camera.updateProjectionMatrix();
  dirty = true;
}
function grade(level) {
  quality = level;
  budget = quality === 'eco' || (quality === 'auto' && innerWidth < 790) ? 0.67 : 1;
  resize();
}
function show(help) {
  release();
  $('h2').textContent = t(help ? 'help' : 'pick');
  const list = $('section');
  list.replaceChildren();
  if (help) {
    const p = document.createElement('p');
    // 配樂是借來的，作者和授權寫在最後。
    p.textContent = t('instructions') + (en ? '\n\nMusic (looped, some trimmed):\n' : '\n\n配樂（接成循環，部分剪短）：\n') + credits().join('\n');
    const label = document.createElement('label');
    label.textContent = en ? 'Graphics　' : '畫質　';
    const qualityList = document.createElement('select');
    for (const [key, zh, english] of [
      ['auto', '自動', 'Auto'],
      ['high', '高畫質', 'High'],
      ['eco', '節能', 'Eco'],
    ])
      qualityList.add(new Option(en ? english : zh, key, false, quality === key));
    qualityList.onchange = () => {
      grade(qualityList.value);
      prefs.quality = Object.keys(grades).find((k) => grades[k] === quality);
      writePrefs(store, prefs);
    };
    label.append(qualityList);
    list.append(label);
    list.append(p);
  } else
    for (const v of views) {
      const btn = document.createElement('button'),
        num = document.createElement('b');
      num.textContent = v.id;
      btn.append(num, name(v));
      if (v === current) btn.className = 'current';
      btn.onclick = () => {
        panel.close();
        go(v.id);
      };
      list.append(btn);
    }
  canvas.focus();
  panel.showModal();
}
// 白天分成清晨和正午。跟著現在的時刻走時，十點到十七點算正午。
let noon = false,
  // 清晨：跟著時鐘走時是十點以前；不跟時鐘走時，要選了才算。
  dawn = false;
function turn(next, live = false, high = live && new Date().getHours() >= 10) {
  if (!live && light.sky.live) light.sky.follow(false);
  hour = next;
  noon = next === 0 && high;
  evening = hour > 0;
  dawn = early.on = next === 0 && !high;
  light.set(hour, atlas, noon);
  wording();
}
// 合照：鏡頭繞到兩個人面前拍一張，貼成拍立得給你看幾秒。影像收進瀏覽器裡的相冊，存檔只記拍過哪一張。
function snap(who, name, id) {
  const p = trek.folk.spot(who),
    me = trek.at,
    to = p ?? { x: me.x + Math.sin(trek.facing), z: me.z + Math.cos(trek.facing) },
    mid = { x: (me.x + to.x) / 2, z: (me.z + to.z) / 2 },
    away = Math.atan2(to.x - me.x, to.z - me.z),
    apart = Math.hypot(to.x - me.x, to.z - me.z);
  // 站在兩人連線的側面，挑沒有牆的那一邊。
  const reach = Math.max(2.7, apart * 1.15),
    free = [away + Math.PI / 2, away - Math.PI / 2].find((a) => [1, 1.6, 2.2, reach].every((r) => trek.ground.free(mid.x + Math.sin(a) * r, mid.z + Math.cos(a) * r, 0.2))) ?? away + Math.PI / 2,
    spot = { x: mid.x + Math.sin(free) * reach, y: me.y + 1.55, z: mid.z + Math.cos(free) * reach };
  trek.faceTo(Math.atan2(spot.x - me.x, spot.z - me.z));
  if (p) trek.folk.attend(who, spot);
  trek.peer({ eye: spot, target: { x: mid.x, y: me.y + 1.05, z: mid.z }, zoom: 1, both: true });
  dirty = true;
  // 等人轉過來再按快門。
  setTimeout(() => {
    if (!afoot()) return;
    render(false);
    const print = document.createElement('figure'),
      sheet = document.createElement('canvas'),
      side = Math.min(canvas.width, canvas.height);
    print.id = 'print';
    sheet.width = sheet.height = 480;
    sheet.getContext('2d').drawImage(canvas, (canvas.width - side) / 2, (canvas.height - side) / 2, side, side, 0, 0, 480, 480);
    if (id) album.keep(id, sheet).then((ok) => ok || tell('瀏覽器不讓存照片，關掉頁面以後就看不到了', 'The browser won’t store photos, so this one is lost when you close the page'));
    print.append(sheet, Object.assign(document.createElement('figcaption'), { textContent: en ? name[1] : name[0] }));
    document.getElementById('print')?.remove();
    document.body.append(print);
    const flash = Object.assign(document.createElement('div'), { id: 'shutter' });
    document.body.append(flash);
    setTimeout(() => flash.remove(), 900);
    setTimeout(() => print.remove(), 5200);
    trek.peer(null);
    if (p) trek.folk.attend(who, null);
    dirty = true;
  }, 900);
}
const actions = {
  help: () => show(true),
  // 步行時這個鍵不作用。要看全景，從設定頁開觀測模式。
  walk: () => !afoot() && walk(),
  system: () => systems.then((s) => s.open()).catch(() => {}),
  pick: () => show(false),
  close: () => panel.close(),
  lang: () => {
    en = !en;
    wording();
  },
  names: () => {
    labels = !labels;
    wording();
  },
  sun: () => {
    // 紫藤城一天四個時段：清晨、正午、日暮、深夜。
    return hour === 2 ? turn(0) : hour ? turn(2) : noon ? turn(1) : turn(0, false, true);
  },
  // 自動、下雨、放晴輪流換。
  weather: () => {
    const next = { auto: 'shower', shower: 'clear', clear: null }[rain.forced ?? 'auto'];
    rain.force(next);
    tell(...{ shower: ['下雨', 'Rain'], clear: ['放晴', 'Clear skies'], auto: ['天氣自動變化', 'Weather changes on its own'] }[next ?? 'auto']);
    wording();
  },
  clock: () => {
    const on = !light.sky.live,
      now = light.sky.follow(on);
    if (on) turn(now, true);
    else turn(+current.dusk);
  },
  home: () => go('M01'),
  reset: () => (afoot() ? trek.home() : go(current.id, shop, address, angleMode)),
  next: () => change(1),
  back: () => change(-1),
  plus: () => zoom(1.28),
  minus: () => zoom(1 / 1.28),
};
for (const [id, fn] of Object.entries(actions))
  by(id).onclick = () => {
    fn();
    if (!panel.open) canvas.focus();
  };
panel.addEventListener('cancel', (e) => {
  e.preventDefault();
  panel.close();
  canvas.focus();
});
panel.addEventListener('close', () => canvas.focus());
panel.addEventListener('click', (e) => {
  if (e.target === panel) panel.close();
});
function pan(dx, dz, dy = 0) {
  const a = camera.rotation.y,
    delta = new T.Vector3(dx * cos(a) + dz * sin(a), dy, -dx * sin(a) + dz * cos(a));
  const y = footing(place.id, camera.position);
  if (!dy) {
    const next = footing(place.id, camera.position.clone().add(delta));
    // 貼著地面走。從城裡走進花海或山地時，自動站到地面上。
    if (next !== null) {
      if (y !== null && camera.position.y - y < 3.25 && camera.position.y > y + 0.4) delta.y = next - y;
      else if (camera.position.y < next + 0.4) delta.y = next + 1.72 - camera.position.y;
    }
  }
  camera.position.add(delta);
  pivot.add(delta);
  if (shop >= 0) {
    const next = closestShop(shop, camera.position);
    if (next !== shop) {
      shop = next;
      wording();
    }
  }
  dirty = true;
}
canvas.oncontextmenu = (e) => e.preventDefault();
canvas.onwheel = (e) => {
  e.preventDefault();
  zoom(Math.exp(-0.001 * e.deltaY));
};
canvas.onpointerdown = (e) => {
  canvas.focus();
  clash?.wake();
  if (afoot() && e.pointerType === 'mouse') {
    if (e.button === 2) fight('guard');
    // 進入戰鬥後滑鼠歸鏡頭管，移動就能轉，左鍵只管出劍。
    if (e.button === 0 && !controlled() && fight('attack') && !document.pointerLockElement) canvas.requestPointerLock?.()?.catch?.(() => {});
    if (document.pointerLockElement) return;
  }
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    // 滑鼠剛交給鏡頭鎖定時不能再抓指標，也不需要。
    return;
  }
  pointers.set(e.pointerId, e);
};
canvas.onpointerup =
  canvas.onpointercancel =
  canvas.onlostpointercapture =
    (e) => {
      pointers.delete(e.pointerId);
      if (afoot() && !(e.buttons & 2)) fight('guard-off');
    };
document.addEventListener('pointerlockchange', () => pointers.clear());
canvas.onpointermove = (e) => {
  if (document.pointerLockElement === canvas) {
    if (afoot()) trek.turn(e.movementX * 0.6, e.movementY * 0.6);
    return;
  }
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  pointers.set(e.pointerId, e);
  if (pointers.size > 1) {
    const other = [...pointers.values()].find((o) => o !== e),
      dist = (q) => Math.max(2, Math.hypot(q.clientX - other.clientX, q.clientY - other.clientY));
    zoom(dist(e) / dist(prev));
    return;
  }
  const dx = e.clientX - prev.clientX,
    dy = e.clientY - prev.clientY;
  if (afoot()) {
    trek.turn(dx, dy);
    return;
  }
  if (atlas) {
    if (e.buttons === 2) {
      const f = camera.position.distanceTo(pivot) / innerHeight / camera.zoom;
      pan(-dx * f, -dy * f);
    } else {
      const sph = new T.Spherical().setFromVector3(camera.position.clone().sub(pivot));
      sph.theta -= dx * 0.006;
      sph.phi = T.MathUtils.clamp(sph.phi - dy * 0.005, 0.0001, 1.48);
      camera.position.setFromSpherical(sph).add(pivot);
      camera.lookAt(pivot);
    }
  } else {
    camera.rotation.y -= (dx * 0.004) / camera.zoom;
    camera.rotation.x = T.MathUtils.clamp(camera.rotation.x - (dy * 0.004) / camera.zoom, -1.565, 1.565);
  }
  dirty = true;
};
// 試行共用鍵位時，滑鼠攻擊由共用模組送來。
const controlled = () => prefs.desk;
// 現在這身裝備是照哪一境換的。
let dressed = null;
// 步行時的戰鬥按鍵。
const moves = { e: 'skill', q: 'burst', ' ': 'dodge', c: 'guard', tab: 'lock', z: 'potion', x: 'crystal', t: 'coat', b: 'salve', y: 'cure', n: 'nut', 1: 'switch', 2: 'wedge', 3: 'rush' };
canvas.onkeydown = (e) => {
  if (
    panel.open ||
    e.isComposing ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    document.activeElement !== canvas
  )
    return;
  const k = e.key.toLowerCase();
  if (afoot() && journey?.on && k !== 'escape' && k !== 'v') {
    e.preventDefault();
    if (!e.repeat) journey.press(k);
    return;
  }
  // 在海上，G 是踏潮靴的急排，別處照舊起風。
  if (afoot() && k === 'g' && !e.repeat && clash?.command('vent')) return e.preventDefault();
  if (afoot() && moves[k]) {
    e.preventDefault();
    // 牠敲完四聲鐘的時候，第三個鍵換成敲校音叉。
    if (!e.repeat) fight(k === '3' ? gauge.call : moves[k]);
    return;
  }
  if (afoot() && ['4', '5', '6', 'i'].includes(k)) {
    e.preventDefault();
    if (e.repeat || !shared || clash.dead || housing.moving || stones.moving || journey?.on || glide?.on) return;
    if (k === 'i') return release(), satchel.show();
    rig(setIds[k - 4]).then((r) => Array.isArray(r) && tell(...r));
    return;
  }
  if (['w', 's', 'a', 'd', 'q', 'e', 'shift'].includes(k)) {
    keys.add(k);
    return;
  }
  if (e.repeat) return;
  if (k === 'escape') {
    // 不攔下的話，瀏覽器會用同一次 Esc 把剛開的選單關掉。
    e.preventDefault();
    actions.system();
  }
  if (k === 'v') actions.walk();
  if (k === 'j') systems.then((s) => s.open('journal')).catch(() => {});
  if (k === 'f' && afoot()) meet.use({ id: 'world.interact', target: meet.target });
  if (k === 'h') document.body.classList.toggle('clean');
  if (k === 'r') actions.reset();
  // 步行時不用單鍵換機位，免得走到一半被帶走。
  if (afoot() && k !== 'g' && k !== 'p') return;
  if (['1', '2', '3'].includes(k)) go(['C01', 'S01', 'S03'][Number(k) - 1]);
  if (['7', '8', '9'].includes(k)) go(third[Number(k) - 7]);
  if (['4', '5', '6'].includes(k)) go(sites[Number(k) - 4]);
  if (k === 'arrowright') change(1);
  if (k === 'arrowleft') change(-1);
  if (fields.includes(place.id) && k === 'n') closely();
  if (k === 'g') sendGust();
  if (k === 'p' && inEgg()) toggleEgg();
  if (
    k === 'p' &&
    (onAvenue() ||
      shop >= 0 ||
      ['C01', 'S01', 'S02', 'S04', 'S03', 'S05', 'F04', 'F05', 'E01', ...worlds, ...fields].includes(current.id))
  ) {
    motion = !motion;
    dirty = true;
  }
  if (k === 'p' && isGarden(place.id)) {
    modes();
  }
};
canvas.onkeyup = (e) => {
  const k = e.key.toLowerCase();
  keys.delete(k);
  if (k === 'c' && afoot()) fight('guard-off');
  if (k === ' ' && journey?.on) journey.press(k, false);
};
canvas.onblur = release;
window.addEventListener('blur', release);
document.addEventListener('visibilitychange', () => {
  release();
  last = 0;
  governor.ease();
});
window.addEventListener('resize', resize);
const governor = shareGovernor(),
  due = cadence(),
  animatedViews = new Set(['S02', 'S04', 'S03', 'S05', 'F04', 'E01', ...worlds, ...fields]);
let last = 0,
  lastWave = 0,
  moved = 0,
  motion = !prefs.quiet;
const sheet = by('window');
function frame(now) {
  const frameDt = last ? Math.max(0, (now - last) / 1000) : 0,
    dt = Math.min(0.05, frameDt);
  last = now;
  // 登入動畫還在播時，場景先搭好第一幕，然後停下讓路。
  if (panel.open || sheet.open || document.hidden || (arrival.pending && opened && !placing)) {
    last = 0;
    requestAnimationFrame(frame);
    return;
  }
  advanceEgg(Math.min(0.35, frameDt));
  if (afoot()) {
    // 換了地方還在準備時先站著等。
    if (!warming && !cold) {
      journey?.update(dt);
      glide?.update();
      if (trek.advance(dt, keys, motion)) dirty = true;
      meet.update(trek.at);
      survey?.(dt);
      // 打完一會兒就把滑鼠還給玩家。
      if (document.pointerLockElement && !clash.hot) document.exitPointerLock();
    }
    if (trek.speed) stood = now;
    else if (now - stood > 1500 && (!kept || Math.hypot(kept.x - trek.at.x, kept.z - trek.at.z) > 3)) {
      kept = trek.at;
      shared?.walked(housing?.street ?? kept);
    }
  } else if (keys.size) {
    const speed =
        (atlas
          ? 830
          : address || shop >= 0 || onAvenue()
            ? 4.3
            : fields.includes(current.id)
              ? 2.6
              : worlds.includes(current.id)
                ? 4.5
                : 18) *
        dt *
        (keys.has('shift') ? 5 : 1),
      down = (k) => (keys.has(k) ? speed : 0);
    pan(down('d') - down('a'), down('s') - down('w'), down('e') - down('q'));
  }
  const coast = onAvenue() || shop >= 0 || animatedViews.has(place.id);
  const playing = coast && motion && !document.hidden && !panel.open;
  if (playing) time.value += dt;
  if (motion && !document.hidden && !panel.open) {
    const elapsed = Math.min(0.35, frameDt);
    flow.value += weather() * elapsed;
    tick(elapsed);
  }
  // 雲在聚散、地面在變乾時，隔一小段時間換一次光。
  const { soak } = rain.state;
  if (rain.advance(place.id, motion ? Math.min(0.35, frameDt) : 0, !!housing?.room) || soak !== rain.state.soak) {
    if (now - rained > 240) (rained = now), (dirty = true);
  }
  if (soak > 0.01 && opened && !warming && !cold && !atlas) finish.soak();
  clash?.drizzle(rain.heard, !!housing?.room);
  let drawn = true;
  // 完整的天空編好了，正在淡入。
  if (light.sky.dawning) dirty = true;
  let astir = false,
    pace = 0;
  const company = fauna || afoot();
  if (company && motion && !warming && !cold) {
    // 步行時動物看的是人，不是鏡頭。
    fauna?.advance(frameDt, afoot() ? trek.eye : camera.position);
    // 鏡頭剛停下的片刻不接手，拖曳視角途中不必為此多畫一次街景。
    if (!dirty && !playing && now - moved > 120 && now - lastWave >= 1000 / 31) {
      pace = Math.max(fauna?.write(camera, renderer.getDrawingBufferSize(frameSize)) ?? 0, afoot() ? 31 : 0);
      astir = pace > 0 && now - lastWave >= 1000 / pace;
    }
  }
  if (flower && opened && !warming && !cold && !document.hidden && background.visible) {
    // 花開的時候每幀都畫，平時每秒三十格，電腦吃力時十五格。走遠了就不為它重畫。
    const d = Math.hypot(camera.position.x, camera.position.z),
      active = flower.bloom.restless;
    // 只看連續在畫的時候。選了高畫質就不降。
    if (now - petalTick < 1500) strain += (Math.min(frameDt, 0.25) * 1000 - strain) * 0.04;
    weak = quality !== 'high' && (weak ? strain > 30 : strain > 46);
    if (d < 4000 && !panel.open && (active || motion) && now - petalTick >= (d > 1000 ? 240 : weak ? 62 : active ? 12 : 31)) {
      const dt = Math.min(0.12, (now - petalTick) / 1000);
      petalTick = now;
      flower.update(motion ? dt : active ? dt : 0, { camera, hero: afoot() ? trek.at : null, hour, marks: marksNow(), ring: chime, visit: chime, height: canvas.height, order: fresh[2].realmOrder, dawn, cleared: args.has('marks') ? +args.get('marks') > 5 : !!shared?.spire?.cleared });
      dirty = true;
    }
  }
  if ((dirty || playing) && due(now, isGarden(place.id) ? 60 : 25, dirty)) {
    // 只採用連續繪製的樣本，靜止期間的限幀與休眠不是 GPU 壓力。
    const continuous = !warming && !cold && now - lastWave <= frameDt * 1000 + 0.5;
    finish.share = governor.next(continuous ? frameDt : 0, labour, quality, fields.includes(place.id) ? 0.87 : topView(place.id) ? 0 : 0.75);
    lastWave = moved = now;
    const start = performance.now();
    render(!dirty);
    labour = performance.now() - start;
  } else if (astir) {
    lastWave = now;
    finish.stir(scene, camera, closeView(), address || shop >= 0 ? 'shop' : place.id, [
      ...(fauna?.patches ?? []),
      ...(afoot() ? trek.patches(camera) : []),
    ]);
    // 間接光開始換新的一份，底圖也要跟著換，不能只換動物周圍。
    if (finish.restless) dirty = true;
  } else if (!pace && !(motion && (afoot() || fauna?.patches.length)) && opened && !warming && !cold && !playing && now - moved > (company && motion ? 160 : 0)) {
    // 停下來以後補畫十幾幀，把畫面疊細，然後完全停下，不佔用顯示卡。
    drawn = finish.rest(scene, camera, closeView(), address || shop >= 0 || onAvenue() ? 'shop' : place.id);
  } else drawn = false;
  if (!drawn && motion && rain.falling && opened && !warming && !cold && now - drops >= 1000 / 31) finish.replay();
  requestAnimationFrame(frame);
}
window.addEventListener('hashchange', () => go(location.hash.slice(1) || 'M01'));
// 街景顯示以後，依次把做好的擺設、動物和城外地形放進來。
const arrivals = [];
let settling = null;
const settle = () => (settling ??= arrange().finally(() => (settling = null)));
async function arrange() {
  while (arrivals.length && !warming && !cold) {
    // 同時到的一起送編譯，背景的執行緒可以同時處理。編好一件亮一件。
    const batch = arrivals.splice(0).map(([detail, appear]) => {
      // 地形先按目前位置決定哪些要顯示，再準備。
      if (detail === land) landscape(camera.position, atlas, place.id, camera);
      // 只為避免停頓。失敗也要出現，由渲染器在繪製時補編。
      return [Promise.resolve(finish.warm(scene, camera, closeView(), current.id, { root: detail })).catch(() => {}), appear];
    });
    for (const [ready, appear] of batch) {
      await ready;
      appear();
      await breath();
    }
  }
}
// 開場都到齊以後，把別區的著色器也備好。只做一次，換機位時讓路。
let foreseen = false;
// 遠處地標的表皮也是走近才用得到的。
const skins = () =>
  worlds.flatMap((id, i) =>
    (hide(i) ? [hide(i), ...(i ? [] : [pebbly()])].flatMap((skin) => swatches(id, skin).slice(0, 1)) : []).map((o) => {
      o.userData.where = { x: 895 * Math.sin(i * step), z: -895 * Math.cos(i * step) };
      return new T.Group().add(o);
    }),
  );
async function foresee() {
  if (foreseen || !land.visible || arriving) return;
  foreseen = true;
  await breath();
  await finish.afar(scene, camera, closeView(), () => !warming && !cold, () => !keys.size && !pointers.size && performance.now() - moved > 600, [...sample(), ...flowers.understudies(), ...realms.understudies(), ...skins()]).catch((e) => console.warn('[floor-043] afar', e));
}
// 晚到的小動物先隱藏，著色器備妥才出現，避免走動途中停頓。
window.addEventListener('floor43-props-built', ({ detail }) => {
  const appear = () => {
    detail.visible = true;
    // 逐件到齊，陰影分幾幀補上，不必每件都整張重畫。
    if (opened) scenery.detail++;
    else scenery.revision++;
    dirty = true;
    window.dispatchEvent(new CustomEvent('floor43-props-ready'));
  };
  if (gathering) appear();
  else {
    arrivals.push([detail, appear]);
    settle();
  }
});
const host = {
  canvas,
  views,
  name,
  go,
  release,
  help: () => show(true),
  focus: () => canvas.focus(),
  get en() {
    return en;
  },
  get current() {
    return current.id;
  },
  get busy() {
    return panel.open || arrival.pending || !!meet?.open || !!counter?.open || !!bench?.open || !!satchel?.open || !!valve?.open;
  },
  get target() {
    return afoot() ? meet.target : inEgg() ? 'egg' : undefined;
  },
  get quality() {
    return quality;
  },
  set quality(level) {
    grade(level);
  },
  get motion() {
    return motion;
  },
  set motion(on) {
    motion = on;
    dirty = true;
    gauge?.root.classList.toggle('calm', !on);
    modes();
  },
  get afoot() {
    return afoot();
  },
  walk,
  observe,
  bag: () => (release(), satchel?.show()),
  // 讀到存檔以後補上等級，打開聲音時順便解鎖音效。
  ranked: () => clash?.level(shared?.rank.level ?? 56),
  // 身上的東西或軸木林的進度變了。
  packed(aloud = false) {
    if (!shared || !clash) return;
    const zone = zoneNow(),
      moved = dressed !== null && dressed !== zone,
      pack = dress(shared.pack, shared.life?.outfit ?? blankOutfit(), zone),
      was = clash.stock(pack);
    dressed = zone;
    // 換上了什麼，說一聲。
    if (was && (aloud || moved)) tell(`換上${was[0]}`, `Now wearing: ${was[1]}`);
    trek?.wield(pack.arm.key);
  },
  fighting: () => afoot() && !!clash?.engaged,
  lit(list) {
    spire.marks(list);
    if (list.length === 5 && !carillon?.pending) (spire.unbar(1), (gateway.open = true));
    dirty = true;
    deeds?.resume();
    errands?.resume();
  },
  sounding: () => clash?.wake(),
  controls: {
    keys,
    fight,
    get afoot() {
      return afoot();
    },
    release,
    zoom,
    help: () => show(true),
    reset: () => actions.reset(),
    walk: () => actions.walk(),
    hatch: toggleEgg,
    interact: (e) => meet.use(e),
    pause: () => (host.motion = !motion, true),
    gust: sendGust,
  },
};
const systems = new Promise((ready) => window.addEventListener('floor43-open', ready, { once: true }))
  .then(() => import('./systems.js'))
  .then((m) => (shared = m.connect(host)));
systems.catch((e) => {
  // 共用模組打不開時地圖照常使用，把原因寫在按鈕上。
  console.error('[floor-043] systems', e);
  by('system').disabled = true;
  text.system = ['系統選單載入失敗，請重新整理', 'System menu failed to load. Please refresh'];
  wording();
});
if (!args.has('quality') && prefs.quality !== 'auto') {
  quality = grades[prefs.quality];
  budget = quality === 'eco' ? 0.67 : 1;
}
if (args.get('quality') === 'high') {
  quality = 'high';
  budget = 1;
}
if (args.get('quality') === 'eco') {
  budget = 0.67;
  quality = 'eco';
}
const entryField = fields.indexOf(location.hash.slice(1));
const phaseIndex = Number(args.get('phase'));
if (Number.isInteger(phaseIndex) && phaseIndex >= 0 && phaseIndex < phases.length) phase = phaseIndex;
const storeNumber = Number(args.get('shop'));
const located = args.has('lot') && visit(args.get('lot'), args.get('view') || 'street');
if (!located) {
  if (Number.isInteger(storeNumber) && storeNumber >= 1 && storeNumber <= shopLots.length)
    inspect(storeNumber - 1);
  else go(location.hash.slice(1) || 'C01');
}
if (entryField >= 0 && args.get('macro') === '1') closely();
if (args.get('time') === 'live') actions.clock();
if (['clear', 'clouds', 'shower'].includes(args.get('weather'))) rain.force(args.get('weather'));
if (args.get('time') === 'night') turn(2);
window.addEventListener('floor43-open', () => landing && walk(doorstep()), { once: true });
requestAnimationFrame(frame);
// 塔鐘走動時，靜止的畫面也定期更新天色。
setInterval(() => {
  if (light.sky.live) dirty = true;
}, 20000);
function adjacent(d) {
  const set = standing.filter((q) => q.type === address.type && q.i === address.i);
  visit(set[(set.indexOf(address) + d + set.length) % set.length].id, angleMode);
}
function directory() {
  release();
  const list = $('section');
  list.replaceChildren();
  $('h2').textContent = en ? 'Town index' : '五梭城門牌名錄';
  const row = document.createElement('div');
  row.className = 'filters';
  const selects = [wards, uses].map((items, j) => {
    const node = document.createElement('select');
    node.setAttribute('aria-label', en ? (j ? 'Use' : 'Ward') : j ? '用途' : '街區');
    node.add(new Option(en ? (j ? 'All uses' : 'All wards') : j ? '全部用途' : '五街', ''));
    items.forEach((item, i) => (!j || standing.some((q) => q.type === i)) && node.add(new Option(item, '' + i)));
    row.append(node);
    return node;
  });
  const input = document.createElement('input');
  input.placeholder = en ? 'Address or use' : '門牌或用途';
  input.type = 'search';
  const total = document.createElement('span');
  row.append(input, total);
  list.append(row);
  const draw = () => {
    while (list.lastChild !== row) list.lastChild.remove();
    const [i, type] = selects.map((el) => el.value);
    const result = standing.filter(
      (q) =>
        (i === '' || q.i === +i) &&
        (type === '' || q.type === +type) &&
        (q.id + q.name + q.form).includes(input.value.trim().toUpperCase()),
    );
    total.textContent = result.length + (en ? ' results' : ' 筆');
    let start = 0;
    const more = document.createElement('button');
    more.textContent = en ? 'More ↓' : '更多 ↓';
    function page() {
      more.remove();
      for (const q of result.slice(start, start + 54)) {
        const btn = document.createElement('button');
        btn.textContent = q.id + ' · ' + q.name + '  ' + q.form;
        btn.onclick = () => {
          panel.close();
          visit(q.id);
        };
        list.append(btn);
      }
      start += 54;
      if (start < result.length) list.append(more);
    }
    more.onclick = page;
    page();
  };
  input.oninput = draw;
  for (const node of selects) node.onchange = draw;
  draw();
  panel.showModal();
  input.focus();
}
