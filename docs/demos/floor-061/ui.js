// 第 61 层的界面（2026-12-25 改成网游的排版）
//   左上＝人物（现在这一位＋另外两位，点一下换人）；右上＝小地图（点一下打开大地图；左边三颗宝石＝白天、黃昏、夜晚）；
//   下面中间＝技能栏；右下＝地點、圖鑑、選單；选单是右下角一块小面板。金属框是雕好的图。
//   这一支只管「样子」和开关小窗；真正的功能（走路、飞行、地图、图鉴、时间……）照旧在 map.js，用同样的 id。
//   跟 map.js 的约定：f61time（换了时间）、f61go（去了某个地点）、f61map（大地图动了）三个通知；window.__ui（人在哪、朝哪、地图上的位置、下一个取景点……）；
//   window.__uiBoxes()（地名牌要让开的地方）、window.__gde（图鉴的英文说明）。
(() => {
'use strict';
const D = document, B = D.body, Q = new URLSearchParams(location.search), EN = Q.get('lang') === 'en', $ = (s, r = D) => r.querySelector(s), $$ = (s, r = D) => [...r.querySelectorAll(s)];
const T = (zh, en, tag = 'span', a = '') => `<${tag}${a} data-en="${en.replace(/"/g, '&quot;')}">${EN ? en : zh}</${tag}>`;   // 每一处给人看的字都带英文
const label = (el, zh, en) => { el.setAttribute('aria-label', EN ? en : zh); el.dataset.enLabel = en; };
if (EN) { D.documentElement.lang = 'en'; D.title = 'Floor 061 · Selmburg, the Lake Castle (work in progress) | SAO 100 Floors'; }
const art = (n) => (window.__art ? window.__art(n) : `data-pic="${n}"`), ui = $('#ui'), K = (t) => `<kbd>${t}</kbd>`;

// ───────── 形状：尖拱、三叶、都铎拱 ─────────
const f1 = (v) => +v.toFixed(2), rise = (w, k = 1) => Math.sqrt((k * w) ** 2 - (k * w - w / 2) ** 2);
function lancet(x, y, w, h, k = 1) { const r = f1(k * w), e = rise(w, k); return `M${f1(x)} ${f1(y + h)}V${f1(y + e)}A${r} ${r} 0 0 1 ${f1(x + w / 2)} ${f1(y)}A${r} ${r} 0 0 1 ${f1(x + w)} ${f1(y + e)}V${f1(y + h)}Z`; }
function tudor(x, y, w, h, e) { const p = (u, v) => `${f1(x + w * u)} ${f1(y + e * v)}`; return `M${f1(x)} ${f1(y + h)}V${f1(y + e)}C${p(0, 0.45)} ${p(0.25, 0.22)} ${p(0.5, 0)}C${p(0.75, 0.22)} ${p(1, 0.45)} ${p(1, 1)}V${f1(y + h)}Z`; }

// ───────── 城徽（椭圆里三片帆、下面三道水波，照城门旗子上那个）─────────
const wave = (y) => `M9 ${y}` + Array.from({ length: 6 }, (_, i) => `q3.500 ${i % 2 ? 3.6 : -3.6} 7 0`).join('');
const CRESTG = `<g fill="none" stroke="url(#gold)" stroke-width="2.4" stroke-linecap="round"><ellipse cx="30" cy="28" rx="25.5" ry="26.5"/><path d="${wave(62)}${wave(69)}${wave(76)}" stroke-width="2"/></g><g fill="url(#gold)"><path d="M30 6.5C32 17 36.5 24 36.3 40.5H23.7C23.5 24 28 17 30 6.5Z"/><path d="M16 21.5C17.6 28 20.8 32 20.6 40.5H11.4C11.2 32 14.4 28 16 21.5Z"/><path d="M44 21.5C45.6 28 48.8 32 48.6 40.5H39.4C39.2 32 42.4 28 44 21.5Z"/><path d="M8.6 42.8H51.4L48.6 46.6H11.4Z"/></g>`, CREST = `<svg viewBox="0 0 60 80" aria-hidden="true">${CRESTG}</svg>`;

// ───────── 图标（线条，24×24，全部自己画）─────────
const IC = {
  walk: '<circle cx="13.4" cy="4" r="2"/><path d="M12.8 7.6 10.6 14l3.2 2.6 1 5M10.6 14l-1.2 3.6-3.2 3.6M12.6 8.2 8.4 10l-1 3.4M13.4 8.8l1.8 3 3.2.8"/>',
  fly: '<path d="M2.5 7.5c4.2-.2 7 1.2 9.5 4.6 2.5-3.4 5.3-4.8 9.5-4.6-1 1.6-2 2.4-3.6 2.8.4 1.4-1 2.7-2.6 2.6-.1 1.4-1.4 2.2-3.3 2.4-1.9-.2-3.2-1-3.3-2.4-1.6.1-3-1.2-2.6-2.6C4.5 9.9 3.5 9.1 2.5 7.5ZM12 15.3v4.2"/>',
  map: '<path d="M3 5.5 9 3.5l6 2 6-2v15l-6 2-6-2-6 2ZM9 3.5v15M15 5.5v15"/>', sign: '<path d="M12 2v20M9 22h6M12 4.5h7l2.5 2.2L19 9h-7M12 10.5H5l-2.5 2.2L5 15h7"/>',
  book: '<path d="M12 6c-2.2-1.7-5-2.2-9-2v14c4-.2 6.8.3 9 2 2.2-1.7 5-2.2 9-2V4c-4-.2-6.8.3-9 2ZM12 6v14M5.8 8c1.4 0 2.5.2 3.6.7M5.8 11.5c1.4 0 2.5.2 3.6.7M18.2 8c-1.4 0-2.5.2-3.6.7M18.2 11.5c-1.4 0-2.5.2-3.6.7"/>',
  clean: '<path d="M2 12c2.7-4.2 6-6.3 10-6.3s7.3 2.1 10 6.3c-2.7 4.2-6 6.3-10 6.3S4.7 16.2 2 12Z"/><circle cx="12" cy="12" r="3.2"/>', about: '<path d="M7 2.5h10v18l-5-3.2-5 3.2ZM5 2.5h14M12 6v1M12 9.2v4.3"/>',
  x: '<path d="M5 5l14 14M19 5 5 19M3.5 6.5l3-3M20.5 6.5l-3-3M3.5 17.5l3 3M20.5 17.5l-3 3"/>', find: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.4 15.4 6 6"/>',
  loc: '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><path d="M12 1.5v6M12 16.5v6M1.5 12h6M16.5 12h6"/>', fit: '<path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5M8 12h8M12 8v8"/>',
  plus: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v9M7.5 12h9"/>', minus: '<circle cx="12" cy="12" r="9"/><path d="M7.5 12h9"/>', photo: '<rect x="2.500" y="6" width="19" height="14" rx="1.500"/><path d="M8 6l1.500-2.500h5L16 6"/><circle cx="12" cy="13" r="4"/>',
  prev: '<path d="M20 12H4M10 5.5 3.5 12l6.5 6.5"/>', next: '<path d="M4 12h16M14 5.5l6.5 6.5-6.5 6.5"/>', up: '<path d="M12 20V4M5.5 10.5 12 4l6.5 6.5"/>', down: '<path d="M12 4v16M5.5 13.5 12 20l6.5-6.5"/>', arrow: '<path d="M12 2 19 21l-7-4.5L5 21Z" fill="currentColor"/>',
  all: '<path d="M4 20V9.500L8 4l4 5.500V20ZM12 20V9.500L16 4l4 5.500V20ZM4 12.500h16"/>', build: '<path d="M3 21h18M5 21V10l7-6 7 6v11M10 21v-5.5a2 2 0 0 1 4 0V21M8.500 12h1M14.500 12h1M16 7.3V4h2v5"/>', part: '<path d="M6 21V9.5C6 6 8.500 3.800 12 2.500c3.500 1.300 6 3.500 6 7V21ZM12 2.500V21M6 10h12M6 15.500h12M4 21h16"/>',
  street: '<path d="M12 22V11M9 22h6M9 11h6l1.500-5h-9ZM12 6V2.500M10 6l.7-2h2.600L14 6"/>', tree: '<path d="M12 22v-9M12 17l3.500-3M12 15 9 12.500M7 15.500a4.500 4.500 0 0 1-1.500-8 6.500 6.500 0 0 1 13 0 4.500 4.500 0 0 1-1.500 8c-1.500.4-2.500 0-3-.5M7 15.500c1.200.3 2.300.1 3-.5"/>',
  boat: '<path d="M3 16.500h18l-2.500 4.500h-13ZM11.500 14.500V2.500C16 5.500 18.500 9.500 19 14.500ZM9.500 6 5 14.500h4.500Z"/>', people: '<circle cx="9" cy="6" r="3"/><path d="M3.500 21v-4.500c0-3 2.200-5 5.500-5s5.500 2 5.500 5V21M15 4a2.700 2.700 0 0 1 0 5.200M17 12c2.200.6 3.500 2.300 3.500 4.500V21"/>',
  room: '<path d="M5 12V6.500C5 4.500 6.500 3 8.500 3h7C17.500 3 19 4.500 19 6.500V12M3 11.500c2 0 3 1 3 3V16h12v-1.500c0-2 1-3 3-3V20H3ZM5.500 20v2M18.500 20v2"/>', cloud: '<path d="M7 18.500a4.500 4.500 0 0 1-.4-9A6 6 0 0 1 18 10.500a4 4 0 0 1 0 8Z"/>',
  sun: '<circle cx="12" cy="12" r="4.500"/><path d="M12 1.500v3M12 19.500v3M1.500 12h3M19.500 12h3M4.600 4.600l2.100 2.100M17.300 17.300l2.100 2.100M4.600 19.400l2.100-2.100M17.300 6.700l2.100-2.100"/>', dusk: '<path d="M1.500 17h21M5 20.500h14M7 17a5 5 0 0 1 10 0M12 5v3.500M4.200 9.200l2.300 2.200M19.800 9.200l-2.300 2.200"/>', moon: '<path d="M19.500 14.500A8.500 8.500 0 1 1 10 3.200a7 7 0 0 0 9.500 11.300Z"/><path d="m17.500 3 .8 2.200 2.200.8-2.200.8-.8 2.200-.8-2.200-2.200-.8 2.200-.8Z" fill="currentColor" stroke-width=".6"/>',
  sound: '<path d="M3.500 9.300v5.400h3.700L12 19V5L7.200 9.300ZM15.300 9a4.300 4.300 0 0 1 0 6M18 6.300a8 8 0 0 1 0 11.400"/>', mute: '<path d="M3.500 9.300v5.400h3.700L12 19V5L7.200 9.300ZM16 9.500l5 5M21 9.500l-5 5"/>', note: '<path d="M9 17.800V5.500l10-2v12.300"/><circle cx="6.600" cy="17.800" r="2.400"/><circle cx="16.600" cy="15.800" r="2.400"/>',
  wave: '<path d="M2 8.500c2.500-2.600 4.900-2.600 7.400 0s4.900 2.600 7.400 0c1.800-1.900 3.400-2.100 5.200-1M2 15.500c2.500-2.600 4.900-2.600 7.400 0s4.900 2.600 7.400 0c1.800-1.900 3.400-2.100 5.200-1"/>', feet: '<path d="M7 3.500c1.900 0 2.900 1.900 2.900 4.200 0 1.900-.500 3.200-.900 4.700H5.400C5 10.900 4.100 9.600 4.100 7.700 4.100 5.400 5.100 3.500 7 3.500ZM5.700 14.600h3c0 2-.5 3-1.600 3s-1.500-1-1.400-3ZM17 6.500c1.900 0 2.900 1.900 2.900 4.200 0 1.900-.900 3.200-1.300 4.700H15c-.4-1.500-.9-2.800-.9-4.700 0-2.300 1-4.200 2.900-4.200ZM15.300 17.600h3c.1 2-.3 3-1.400 3s-1.600-1-1.600-3Z"/>',
  land: '<path d="M12 2.500v11.800M6.800 9.300l5.200 5.200 5.200-5.200M3.500 20.500h17"/>', view: '<path d="M1.800 19.500 8.500 8l4.200 6.800 2.600-3.900 6.900 8.600Z"/><circle cx="17.300" cy="5.800" r="2.200"/>', menu: '<path d="M4 4h6.300v6.300H4ZM13.700 4H20v6.300h-6.300ZM4 13.700h6.300V20H4ZM13.700 13.700H20V20h-6.300Z"/>',
  help: '<circle cx="12" cy="12" r="9.200"/><path d="M9.200 9.400a2.900 2.900 0 1 1 4.300 2.500c-1 .6-1.500 1.200-1.500 2.300M12 17.200v.3"/>', add: '<path d="M12 5v14M5 12h14"/>', sub: '<path d="M5 12h14"/>',
  lang: '<circle cx="12" cy="12" r="9.500"/><path d="M2.500 12h19M12 2.500c3.500 3 4.500 6 4.500 9.500s-1 6.500-4.500 9.500c-3.500-3-4.500-6-4.500-9.500s1-6.500 4.500-9.500Z"/>',
};
const ic = (n, w = 1.6) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${IC[n]}</svg>`, icB = (n, w) => `<span class="ic">${ic(n, w)}</span>`;

// ───────── 资料：名字照 map.js；一句话介绍 ─────────
const PLACES = [   // id、一句话、种类（红＝本城、蓝＝別的島、绿＝補充提案）
  ['plaza', '剛到這一層的地方', 'Where you arrive', 'isl'], ['pier', '在這裡坐渡船', 'Take the ferry here', 'isl'], ['water-gate', '坐船進城的門', 'Enter the city by boat'], ['lakeside', '沿著湖慢慢走', 'A walk along the lake'], ['avenue', '從水門一路到城門', 'From water gate to upper gate'], ['gate', '往城堡的大樓梯', 'The great stair to the castle'],
  ['castle', '城裡最高的地方', 'The top of the city'], ['asuna', '可以走進去看', 'You can go inside'], ['peak', '全島最高的山', 'The highest point'], ['labyrinth', '通到上一層的大柱子', 'The pillar to the next floor', 'isl'], ['beach', '從石頭拱門看夕陽', 'Sunset through the arch', 'new'], ['conifer', '月牙灣、瀑布和湖邊大木屋', 'Bay, waterfall and log lodge', 'new'],
];
const PZ = [[-2166.6, -720], [-2087, -720], [0, -302], [498, -585], [-15, -451], [-30, -601], [-47, -762], [133, -647], [-60, -890], [1797.4, -570.1], [-1662, 2], [900, -240]];   // 在哪里（米，照 layout.js）
const VISTAS = [[0, 'walk', '碼頭看城堡', 'Castle from the Pier'], [2, 'walk', '主街看城堡', 'Castle from Main St'], [3, 'walk', '城門下', 'Under the Gate'], [4, 'fly', '城門上空', 'Above the Gate'], [5, 'fly', '亞絲娜家陽台', "Asuna's balcony"], [7, 'fly', '湖上看城', 'City from the lake'], [8, 'fly', '岩峰上看湖', 'From the Peak'], [9, 'fly', '往迷宮區', 'To the Labyrinth'], [11, 'fly', '往下看主街', 'Main St from above'], [10, 'walk', '沙灘岩拱', 'Beach arch']];
const VPSAY = [['隔著湖看整座城', 'The whole city across the lake'], ['剛到這一層的地方', 'Where you arrive'], ['從水門一路到城門', 'From water gate to upper gate'], ['抬頭看大拱門', 'Look up at the arch'], ['飛著看城堡', 'Fly up to the castle'], ['從湖那邊看過去', 'Seen from the lake side'], ['沿著湖慢慢走', 'A walk along the lake'], ['貼著水面看', 'Low over the water'], ['往下看城和湖', 'Down to city and lake'], ['飛向那根大柱子', 'Fly to the great pillar'], ['從石頭拱門看夕陽', 'Sunset through the arch'], ['看見滿街屋頂', 'Over the rooftops']];
const TIMES = { day: ['白天', 'Day', 'sun'], dusk: ['黃昏', 'Dusk', 'dusk'], night: ['夜晚', 'Night', 'moon'] }, TK = Object.keys(TIMES);
const CATS = [['', 'all', '全部', 'All'], ['建築', 'build', '建築', 'Houses'], ['零件', 'part', '零件', 'Details'], ['街上', 'street', '街上', 'Street'], ['自然', 'tree', '自然', 'Nature'], ['湖上', 'boat', '湖上', 'Lake'], ['人', 'people', '人', 'People'], ['室內', 'room', '室內', 'Rooms'], ['天空', 'cloud', '天空', 'Sky']];
// 图鉴缩略图在 ui_thumbs.webp 里的顺序（7 格一排）；英文说明
const THUMB = 'house asuna castle gate watergate wall plaza pier labyrinth window archwin balcony stairs dormer lamps st_lamp st_bench st_pots st_trough st_barrels st_cafe tree conifer arch peak islet sail ferry rowboat people living window2 kitchen bedroom clouds'.split(' ');
const GDE = ['White walls and hipped roofs, three to six floors; every height and roof colour differs.', 'A balcony on the lake side, second floor. You can walk in.', 'At the very top of the island, up the grand stair from the upper gate.', 'The gate at the end of Main Street; the grand stair starts behind it.', 'The lakeside gate below Main Street, where the ferry lands.', 'A ring of white stone along the shore, with a round tower every sixty metres or so.', 'A round plaza on the lake, with the teleport gate in the middle.', 'A long pier reaching out from the plaza; the ferry docks at its end.', 'The labyrinth tower on the eastern isle, rising to the next floor. Two stone giants guard its gate; a grand stair climbs up from the pier.', 'Shutters folded back against the wall, one colour per house.', 'A wedge-shaped stone sits at the top of each arch.', 'Stone floors and iron railings, on the upper storeys.', 'Where a door sits above the sloping street, a few stone steps lead up.', 'Small windows set into the roof.', 'By night the lamps along Main Street cast rings of light on the ground.', 'An eight-sided foot and a small gold crown on the lantern; a blue banner on one side, a flower basket on the other.', 'A curved back of wooden slats and scrolled iron arms.', 'White stone boxes set with blue panels and gold diamonds.', 'A long white stone trough filled with flowers.', 'Barrels bound in iron, crates full of apples.', 'A marble table under a blue and white parasol, with tea and strawberry cake.', 'The big street trees; their leaves sway in the wind.', 'Tall, slender and dark green.', 'A natural stone arch on the western beach.', 'The mountain behind the castle, highest point of the island.', 'Eight islets on the lake, no two alike, each named for its shape. This is Arch Isle, reaching out in a natural stone arch.', 'The city crest is stitched on the sail; each boat has its own colour.', 'A striped awning and soft seats, going back and forth between pier and gate.', 'A little rowing boat that can take you to Conifer Isle.', 'People strolling through the streets; fewer at night.', 'A fireplace, white armchairs and a green rug.', 'White curtains drawn aside, and the lake beyond.', 'A black iron stove, dark green cupboards and white tiles.', 'A four-poster bed under wooden beams.', 'Layers of slow cloud, turned orange by the setting sun.', 'A thousand tiny lights, more than two hundred baubles and a star on top; there are three in the city.', 'With a hat and a red scarf; look for them on the plaza and by the water gate.'];
window.__gde = Object.fromEntries(THUMB.map((k, i) => [k, GDE[i]]));

// ───────── 共用的渐层、花样 ─────────
const lg = (id, st, a = 'x1="0" y1="0" x2="0" y2="1"') => `<linearGradient id="${id}" ${a}>${st.map(([o, c, p]) => `<stop offset="${o}" stop-color="${c}"${p === undefined ? '' : ` stop-opacity="${p}"`}/>`).join('')}</linearGradient>`;
ui.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${lg('gold', [[0, '#FBE9B8'], [.45, '#D8B566'], [.75, '#A97C33'], [1, '#EBCB82']], 'x1="0" y1="0" x2="1" y2="1"')}${lg('clothB', [[0, '#0A1735'], [.12, '#152A58'], [.26, '#0F2047'], [.5, '#142955'], [.74, '#0E1E44'], [.88, '#162C5B'], [1, '#0A1735']], 'x1="0" y1="0" x2="1" y2="0"')}
${lg('glow', [[0, '#FFE3A3'], [.6, '#FFB24D'], [1, '#D67F2A']])}${lg('wood', [[0, '#8A5A30'], [1, '#5A3518']])}${lg('sideG', [[0, '#1A2F62'], [.25, '#101F45'], [1, '#0A142E']])}${lg('rim', [[0, '#8697B8'], [.35, '#5D6C8E'], [1, '#34415F']])}
<pattern id="lead2" width="46" height="66" patternUnits="userSpaceOnUse"><path d="M0 0 46 66M46 0 0 66" stroke="#9DB6EC" stroke-opacity=".055" stroke-width="1.2" fill="none"/></pattern>
<clipPath id="gtile"><path d="M2 74V30C2 14 26 5 50 2 74 5 98 14 98 30V74Z"/></clipPath><clipPath id="fc"><path d="${lancet(22, 28, 180, 236, .95)}"/></clipPath></defs></svg>`);
const uri = (s) => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
{ const bd = (c) => uri(`<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"><defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="#17305F"/><stop offset="1" stop-color="#0A1631"/></linearGradient></defs><path d="M12 1H48A11 11 0 0 0 59 12V48A11 11 0 0 0 48 59H12A11 11 0 0 0 1 48V12A11 11 0 0 0 12 1Z" fill="url(#a)" fill-opacity=".96" stroke="#050B1C" stroke-width="2"/><path d="M14 3.5H46A11 11 0 0 0 56.5 14V46A11 11 0 0 0 46 56.5H14A11 11 0 0 0 3.5 46V14A11 11 0 0 0 14 3.5Z" fill="none" stroke="${c}" stroke-width="1.6"/></svg>`), R = D.documentElement.style;
  R.setProperty('--bd', bd('#D8B566')); R.setProperty('--bdI', bd('#9CC4F2')); R.setProperty('--bdN', bd('#7FDDB4'));
  const me = (a) => uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-44 -44 88 88">${a}<circle r="11.500" fill="#fff"/><circle r="8.500" fill="#D93A2B"/></svg>`); R.setProperty('--meA', me('')); R.setProperty('--meB', me('<path d="M0 0L-25-37A45 45 0 0 1 25-37z" fill="#FF6B52" fill-opacity=".5"/><path d="M0-24l8 11H-8z" fill="#D93A2B" stroke="#fff" stroke-width="1.500"/>')); }

// ───────── 火漆印（地图、地点列表的号码）：酒红＝本城、湖蓝＝別的島、绿＝補充提案 ─────────
const WAX = { city: ['#C04A42', '#7E2024', '#5A1417'], isl: ['#3C8FA0', '#1C5667', '#0F3A47'], new: ['#4E9A6B', '#266143', '#15422C'] };
const seal = (txt, k = 'city') => { let d = ''; const s = String(txt), p = (s.charCodeAt(0) || 53) + s.length * 3 + (s.charCodeAt(1) || 0); for (let i = 0; i < 40; i++) { const q = i / 40 * 6.2832, r = 17.6 + 1.15 * Math.sin(3 * q + p) + .8 * Math.sin(5 * q + p * 2.3); d += (i ? 'L' : 'M') + (20 + Math.cos(q) * r).toFixed(1) + ' ' + (20 + Math.sin(q) * r).toFixed(1); } const [c1, c2, c3] = WAX[k || 'city'];
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="${d}z" fill="#050C1A" opacity=".4" transform="translate(0 1.5)"/><path d="${d}z" fill="${c2}"/><path d="${d}z" fill="${c1}" transform="translate(1.3 .8) scale(.92)" opacity=".85"/><circle cx="20" cy="20" r="13.4" fill="${c2}"/><path d="M8.5 27A13.4 13.4 0 0 1 27 8.5" fill="none" stroke="${c3}" stroke-width="1.5"/><path d="M31.5 13A13.4 13.4 0 0 1 13 31.5" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="1.3"/><text x="20" y="25.8" text-anchor="middle" font-family="Palatino Linotype, Georgia, serif" font-size="17" font-weight="700" fill="#FFF1DF">${s}</text></svg>`; };
const KEYS = () => `<div class="key"><span>${seal('', 'city')}${T('城裡', 'In the city')}</span><span>${seal('', 'isl')}${T('別的島', 'Other isles')}</span><span>${seal('', 'new')}${T('補充的（原作沒有）', 'Added by us')}</span></div>`;

// ───────── 画面大小 ─────────
let W, H, U, M, P; const S = { open: '', time: Q.get('time') || 'night', place: '', mode: '' };
function size() { W = innerWidth; H = innerHeight; P = W <= 760 && H > W; M = W <= 760 || H <= 500; U = M ? (P ? 16 : 13.5) : Math.max(14, Math.min(30, 16 * Math.min(W / 1920, H / 1080))); D.documentElement.style.fontSize = U + 'px'; B.classList.toggle('m', M); }
size();

// ───────── 石墙：一张先打好光的图，挖出窗洞，窗边一层一层的石线脚 ─────────
let uid = 0;
function wall(holes, o = {}) {
  const id = 'w' + uid++, all = holes.join(''), q = (U / 16) * (o.k || 1), ring = (o.rims || holes).join('');
  let k = '';
  for (const [w, a] of [[62, .13], [52, .16], [43, .2]]) k += `<path d="${ring}" fill="none" stroke="#02050F" stroke-width="${f1(w * q)}" opacity="${a}" stroke-linejoin="round"/>`;
  for (const [w, c] of [[34, '#0A1020'], [31, 'url(#rim)'], [22, '#0B1224'], [18.5, 'url(#rim)'], [10, '#0A1020'], [2.4, 'url(#gold)']]) k += `<path d="${ring}" fill="none" stroke="${c}" stroke-width="${f1(w * q)}" stroke-linejoin="round"/>`;
  return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><clipPath id="${id}"><path clip-rule="evenodd" d="M0 0H${W}V${H}H0Z${all}"/></clipPath></defs><g clip-path="url(#${id})"><path d="M0 0H${W}V${H}H0Z" fill="#141B2E"/><image ${art('ui_wall_dark')} width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"/></g>${k}${o.more || ''}</svg>`;
}
// ───────── 小地图边上的宝石（时间、放大缩小）─────────
const timeBtns = (cls, wd) => TK.map((t) => `<button type="button" class="${cls}" data-time="${t}" title="${EN ? TIMES[t][1] : TIMES[t][0]}" aria-label="${EN ? 'Switch to ' + TIMES[t][1] : '換成' + TIMES[t][0]}">${icB(TIMES[t][2], 1.9)}${wd ? T(TIMES[t][0], TIMES[t][1]) : ''}</button>`).join('');
// ───────── 门、旗子形状、牌子 ─────────
const DOOR = `<svg viewBox="0 0 96 122" aria-hidden="true"><path d="${lancet(4, 3, 88, 113, .92)}" fill="#050B1D" opacity=".75"/><path d="${lancet(6, 5, 84, 109, .92)}" fill="#14295A" stroke="url(#gold)" stroke-width="2"/><path d="${lancet(12, 13, 72, 101, .92)}" fill="#0A1530" stroke="#D8B566" stroke-opacity=".6"/><path d="${lancet(17, 20, 62, 94, .92)}" fill="url(#glow)"/><path d="M40 114 46.5 70h3L56 114Z" fill="#FFF6DC" opacity=".8"/>
<g class="leafL" style="transform-origin:17px 0"><path d="M17 114V73.5C17.5 52 25 33 37 26.5V114Z" fill="url(#wood)" stroke="#2A1608"/><path d="M24 114V50M30.5 114V36" stroke="#2A1608" stroke-width="1.2" fill="none"/><path d="M17 62H32M17 96H32" stroke="#11182C" stroke-width="3.6" stroke-linecap="round"/><circle cx="33.5" cy="80" r="2.2" fill="#FFE1A0"/></g><g class="leafR" style="transform-origin:79px 0"><path d="M79 114V73.5C78.5 52 71 33 59 26.5V114Z" fill="url(#wood)" stroke="#2A1608"/><path d="M72 114V50M65.5 114V36" stroke="#2A1608" stroke-width="1.2" fill="none"/><path d="M79 62H64M79 96H64" stroke="#11182C" stroke-width="3.6" stroke-linecap="round"/><circle cx="62.5" cy="80" r="2.2" fill="#FFE1A0"/></g><path d="M2 114h92v6H2Z" fill="url(#gold)"/></svg>`;
const flagPath = (w, h, y, t) => `M0 ${f1(y)}H${f1(w)}V${f1(h)}L${f1(w / 2)} ${f1(h - t)}L0 ${f1(h)}Z`, flagIn = (w, h, y, t, i) => `M${f1(i)} ${f1(y)}V${f1(h - i * 1.7)}L${f1(w / 2)} ${f1(h - t - i * 1.05)}L${f1(w - i)} ${f1(h - i * 1.7)}V${f1(y)}`;
const SHIELD = `<svg viewBox="0 0 92 92" preserveAspectRatio="none" aria-hidden="true"><path class="fr" d="${tudor(1.5, 1.5, 89, 89, 20)}" stroke-width="1.6"/></svg>`;
const closeX = (zh, en, esc = true) => `${ic('x', 1.5)}${T(zh, en)}${esc ? K('Esc') : ''}`;

const slotB = (a, i, zh, en, k) => `<button type="button" class="slot" ${a} title="${EN ? en : zh}"><span class="art">${ic(i, 1.7)}</span>${k ? K(k) : ''}<span class="cap">${T(zh, en)}</span></button>`;
const cellB = (a, i, zh, en, k) => `<button type="button" class="niche" ${a}>${icB(i, 1.5)}<span class="cap">${T(zh, en)}</span>${k ? K(k) : ''}</button>`;
function buildStatic() {
  // 右上：小地图
  label($('#miniMap'), '打開地圖', 'Open the map'); $('#miniMap').title = EN ? 'Open the map (M)' : '打開地圖（M）'; $('#miniMap .n').innerHTML = T('北', 'N');
  $('#clock').innerHTML = `${timeBtns('lobe gem')}<button type="button" class="one gem" data-do="next"></button><button type="button" class="gem z" data-mz="1">${ic('add', 2.4)}</button><button type="button" class="gem z" data-mz="-1">${ic('sub', 2.4)}</button>`; label($('#clock'), '現在的時間', 'Time of day'); label($('#clock .one'), '換時間', 'Change the time'); $$('#clock .z').forEach((b, i) => label(b, i ? '小地圖看遠一點' : '小地圖看近一點', i ? 'Minimap: wider' : 'Minimap: closer'));
  // 下面中间：技能栏；右下：三颗常用的
  $('#bar').innerHTML = slotB('id="flyBtn"', 'fly', '飛行', 'Fly', 'F') + slotB('data-do="vista"', 'view', '看風景', 'Views', 'V') + slotB('data-do="photo"', 'photo', '拍照', 'Photo', 'C') + slotB('data-do="clean"', 'clean', '淨景', 'Hide UI', 'H'); label($('#bar'), '技能欄', 'Action bar');
  $('#dock').innerHTML = slotB('data-open="places"', 'sign', '地點', 'Places', 'P') + slotB('data-do="gal"', 'book', '圖鑑', 'Gallery', 'G') + slotB('data-open="menu"', 'menu', '選單', 'Menu', 'Esc');
  // 选单：一块小面板
  $('#menu').innerHTML = `<div class="frame"></div>${T('選單', 'Menu', 'h2')}<button type="button" class="x cx" data-close>${ic('x', 1.8)}</button><div class="seg" role="group">${timeBtns('tm', 1)}</div><button type="button" class="niche wide" data-do="photo">${icB('photo', 1.5)}<span class="cap">${T('拍照', 'Photo mode')}</span>${K('C')}</button><div id="niches">${cellB('id="mapBtn"', 'map', '地圖', 'Map', 'M')}${cellB('id="placesBtn" data-open="places"', 'sign', '地點', 'Places', 'P')}${cellB('id="galBtn"', 'book', '圖鑑', 'Gallery', 'G')}${cellB('data-do="vista"', 'view', '看風景', 'Views', 'V')}${cellB('id="cleanBtn"', 'clean', '淨景', 'Hide UI', 'H')}${cellB('id="soundBtn" data-open="sound"', 'sound', '聲音', 'Sound')}${cellB('id="helpBtn" data-open="help"', 'help', '怎麼操作', 'How to', '?')}${cellB('id="aboutBtn" data-open="about"', 'about', '關於', 'About')}<button type="button" class="niche" data-do="lang" lang="${EN ? 'zh-Hant' : 'en'}">${icB('lang', 1.5)}<span class="cap">${EN ? '中文' : 'English'}</span></button></div>`;
  label($('#menu'), '選單', 'Menu'); label($('#menu .cx'), '關上', 'Close'); label($('#menu .seg'), '換時間', 'Time of day');
  $('#joy').insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 136 136" aria-hidden="true"><circle cx="68" cy="68" r="53" fill="none" stroke="#081028" stroke-opacity=".32" stroke-width="27"/><g fill="rgba(243,208,138,.14)" stroke="#F3D08A" stroke-width="1.300">${Array.from({ length: 12 }, (_, i) => `<path d="M68 26c-6-5-8-9-8-14 3-3 5-5 8-7 3 2 5 4 8 7 0 5-2 9-8 14Z" transform="rotate(${i * 30} 68 68)"/>`).join('')}<circle cx="68" cy="68" r="66" fill="none"/><circle cx="68" cy="68" r="39" fill="none"/></g></svg>`); label($('#joy'), '圓盤：推著走', 'Joystick');
  $$('#vert button').forEach((b, i) => { b.innerHTML = ic(i ? 'down' : 'up', 2.2); label(b, i ? '下降' : '上升', i ? 'Down' : 'Up'); });
  $('#hint').innerHTML = `${K('H')} ${T('點一下畫面，或按 H，字就會回來', 'Click the picture or press H to bring everything back')}`;
  // 地点长窗
  $('#placesBox .hd').innerHTML = T('去哪裡？', 'Where to?', 'h2') + T('點一個名字，馬上就到', 'Pick a name and you are there', 'p'); label($('#placesBox'), '去哪裡', 'Where to');
  $('#placesBox .g1').innerHTML = `${T('地點', 'Places')}<span>${K('4')} – ${K('0')}</span>`; $('#placesBox .g2').innerHTML = `${T('好看的角度', 'Best views')}<span>${K('V')} ${T('下一個', 'next')}</span>`;
  $('#vistas').innerHTML = VISTAS.map((v) => `<button type="button" data-vista="${v[0]}">${ic(v[1])}${T(v[2], v[3])}</button>`).join(''); $('#placesBox .ft').innerHTML = `${KEYS()}<button type="button" class="x" data-close>${closeX('關上', 'Close', false)}</button>`;
  // 图鉴
  $('#galPane .hd').innerHTML = T('圖鑑', 'Gallery', 'h2') + T('點一件，鏡頭會繞著它轉', 'Pick one and the camera circles it', 'p'); $('.find').insertAdjacentHTML('afterbegin', ic('find')); label($('#galSearch'), '找東西', 'Search');
  $('#cats').innerHTML = CATS.map((c, i) => `<button type="button" data-cat="${c[0]}" class="${i ? '' : 'on'}" aria-pressed="${!i}">${ic(c[1])}${T(c[2], c[3])}</button>`).join(''); $('#galClose').innerHTML = closeX('關上', 'Close', false); $('#galInfo .pn').innerHTML = `<button type="button" data-step="-1">${ic('prev')}${T('上一件', 'Previous')}${K('[')}</button><button type="button" data-step="1">${T('下一件', 'Next')}${ic('next')}${K(']')}</button>`;
  $('#galPane .cnt').insertAdjacentHTML('afterbegin', EN ? '' : '一共 '); $('#galPane .cnt').append(EN ? ' things in all' : ' 件');
  // 大地图右上角那排按钮
  const tl = (el, i, zh, en) => { el.innerHTML = `${SHIELD}${icB(i)}${T(zh, en)}`; label(el, zh, en); }; tl($('#mapLocate'), 'loc', '找到我', 'Find me'); tl($('#mapFit'), 'fit', '全圖', 'Whole'); tl($('#mapBar [data-z="1.5"]'), 'plus', '放大', 'Closer'); tl($('#mapBar [data-z="0.67"]'), 'minus', '縮小', 'Farther'); tl($('#mapClose'), 'x', '關上', 'Close');
  $('#mapHead').innerHTML = T('第 061 層', 'Floor 061', 'small') + T('賽爾姆堡', 'Selmburg', 'h2') + T('點地圖上任何地方，就會到那裡', 'Click anywhere on the map to go there', 'p'); $('#mapKey').innerHTML = `<div class="sc"><i class="bar"></i><div class="nn"><span>0</span><span class="mm"></span></div></div>${KEYS()}`; $('#mapMeTx').innerHTML = T('你在這裡', 'You are here');
}
// 技能栏第一格：走路时＝飛行、飞着时＝降落；换的时候下面中间那排操作说明也跟着换
function paintBar() {
  const m = B.classList.contains('walking') ? (B.classList.contains('flying') ? 'fly' : 'walk') : 'look'; if (S.mode === m) return false; S.mode = m;
  const f = $('#flyBtn'), fly = m === 'fly'; $('.art', f).innerHTML = ic(fly ? 'land' : 'fly', 1.7); $('.cap', f).innerHTML = fly ? T('降落', 'Land') : T('飛行', 'Fly'); f.title = EN ? (fly ? 'Land' : 'Fly') : fly ? '降落' : '飛行';
  const h = (k, zh, en) => `<span class="hk">${k}${T(zh, en)}</span>`, wasd = K('W') + K('A') + K('S') + K('D'), tch = B.classList.contains('touch');
  if (m !== 'look') $('#help').innerHTML = tch ? (fly ? h('', '左邊圓盤：飛', 'Left ring: fly') + h('', '右邊箭頭：上升、下降', 'Arrows: up, down') : h('', '左邊圓盤：走路', 'Left ring: walk')) + h('', '滑動畫面：轉頭', 'Swipe: look around')
    : fly ? h(wasd, '飛', 'Fly') + h(K(EN ? 'Space' : '空白鍵'), '上升', 'Up') + h(K('Q'), '下降', 'Down') + h(K('Shift'), '飛快一點', 'Faster') + h(K('F'), '降落', 'Land') + h(K('M'), '地圖', 'Map') : h(wasd, '走路', 'Walk') + h(K(EN ? 'Click' : '左鍵'), '點地面走過去', 'Walk there') + h(K(EN ? 'Wheel' : '滾輪'), '拉近拉遠', 'Zoom') + h(K(EN ? 'Drag' : '拖動'), '轉頭', 'Look') + h(K('Shift'), '跑', 'Run') + h(K('M'), '地圖', 'Map');
  return true;
}
function buildHelpAll() {
  const fly = S.mode === 'fly', tch = B.classList.contains('touch'), h = (k, zh, en) => `<span class="hk">${k}${T(zh, en)}</span>`, wasd = K('W') + K('A') + K('S') + K('D');
  const list = tch ? [h('', '・左下圓盤：推著走（飛）', '· Left ring: walk (or fly)'), h('', '・滑動畫面：轉頭', '· Swipe the picture: look around'), h('', '・點人物的臉：換人', '· Tap the face: switch character'), h('', '・點小地圖：打開大地圖', '· Tap the minimap: open the map'), h('', '・小地圖旁邊的寶石：換時間', '· The gem beside it: change the time'), h('', '・選單裡的「拍照」：拍下來存到手機', '· Photo mode is in the menu')]
    : [h(wasd, fly ? '往看的方向飛' : '走路（方向鍵也可以）', fly ? 'Fly where you look' : 'Walk (arrows work too)'), h(K('Shift'), fly ? '飛快一點' : '跑', fly ? 'Faster' : 'Run'), ...(fly ? [h(K(EN ? 'Wheel' : '滾輪'), '往前、往後飛一段', 'Move closer or back')] : [h(K(EN ? 'Click' : '左鍵'), '點地面：自己走過去', 'the ground: walk there'), h(K(EN ? 'Wheel' : '滾輪'), '拉近、拉遠', 'Zoom in or out')]), h(K(EN ? 'Drag' : '拖動'), '轉頭', 'Look around'), h(K(EN ? 'Right click' : '右鍵'), '點一下：鎖住滑鼠來轉頭', 'Lock the mouse to look'), ...(fly ? [h(K(EN ? 'Space' : '空白鍵') + K('E'), '上升', 'Up'), h(K('Q'), '下降', 'Down'), h(K('F'), '降落', 'Land')] : [h(K('F'), '飛起來', 'Take off'), h(K('1') + '–' + K('3'), '換人', 'Switch hero'), h(K('4') + '–' + K('0'), '去地點', 'Go to places')]), h(K('M'), '地圖', 'Map'), h(K('P'), '地點', 'Places'), h(K('V'), '好看的角度', 'Best views'), h(K('G'), '圖鑑', 'Gallery'), h(K('C'), '拍照', 'Photo mode'), h(K('H'), '淨景', 'Hide UI'), h(K('N'), '聲音開關', 'Sound on or off'), h(K('Esc'), '選單', 'Menu')];
  $('#helpAll').innerHTML = `<div class="frame"></div>${fly ? T('飛行的方法', 'How to fly', 'h2') : T('走路的方法', 'How to walk', 'h2')}<div class="ks">${list.join('')}</div>${tch ? '' : T('滑鼠鎖住以後：先按一次 Esc 放開滑鼠，再按一次 Esc 才是選單。', 'While the mouse is locked, press Esc once to free it, and again for the menu.', 'p')}<button type="button" class="x" data-close style="margin:.2rem auto 0">${closeX('知道了', 'Got it', false)}</button>`; label($('#helpAll'), '怎麼操作', 'How to play'); sideFrame($('#helpAll'), 60);
}
// 聲音：三条音量＋开关。真正出声的是 sound.js（开好网页以后才载），设定也是它在记
function buildSound() {
  const el = $('#soundBox'), c = window.__snd ? window.__snd.cfg : { on: 1, m: 70, e: 70, s: 70 }, ios = /iPhone|iPad/.test(navigator.userAgent), row = (k, i, zh, en) => `<label class="vol">${ic(i, 1.5)}${T(zh, en, 'span')}<input type="range" min="0" max="100" step="5" value="${c[k]}" data-vol="${k}" style="--v:${c[k]}%"><output>${c[k]}</output></label>`;
  el.innerHTML = `<div class="frame"></div>${T('聲音', 'Sound', 'h2')}<div class="vols">${row('m', 'note', '音樂', 'Music')}${row('e', 'wave', '湖水和風', 'Lake, wind')}${row('s', 'feet', '按鍵、腳步', 'Taps, steps')}</div>${ios ? T('iPhone 開著靜音模式的話，這裡也不會有聲音。', 'No sound here while the iPhone is in Silent Mode.', 'p') : ''}<div class="ft"><button type="button" class="x" data-do="mute"></button><button type="button" class="x" data-close>${closeX('好了', 'Done', false)}</button></div>`; label(el, '聲音', 'Sound'); paintSound(); sideFrame(el, 60);
}
function paintSound() { const c = window.__snd ? window.__snd.cfg : null, b = $('#soundBox [data-do=mute]'), i = $('#soundBtn .ic'), on = !c || !!c.on; $('#soundBox').classList.toggle('off', !on); if (b) { b.innerHTML = `${ic(on ? 'sound' : 'mute', 1.5)}${on ? T('聲音開著', 'Sound is on') : T('聲音關了', 'Sound is off')}${K('N')}`; b.setAttribute('aria-pressed', on); } if (i) i.innerHTML = ic(on ? 'sound' : 'mute'); }
D.addEventListener('input', (e) => { const k = e.target.dataset && e.target.dataset.vol; if (!k) return; const v = +e.target.value; e.target.style.setProperty('--v', v + '%'); e.target.nextElementSibling.textContent = v; if (window.__snd) { window.__snd.set({ [k]: v, on: 1 }); window.__snd.cue(k === 's' ? 'select' : 'slide_tick', 8); } });
// 都铎拱的长窗框
function sideFrame(el, ee) {
  const f = $('.frame', el); if (!f) return; const w = el.offsetWidth, h = el.offsetHeight, q = U / 16, e = (ee || (M ? 74 : 96)) * q, a = M ? 7 : 9 * q, cy = (M ? 44 : 55) * q, r = (M ? 21 : 26) * q; if (!w) return;
  f.innerHTML = `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${tudor(1, 1, w - 2, h - 2, e)}" fill="url(#sideG)" fill-opacity=".955" stroke="#050A18" stroke-width="6"/><path d="${tudor(1, 1, w - 2, h - 2, e)}" fill="none" stroke="url(#gold)" stroke-width="2.2"/><path d="${tudor(a, a * 1.15, w - 2 * a, h - 2.15 * a, e)}" fill="url(#lead2)" stroke="#D8B566" stroke-opacity=".5"/>
  <g fill="none" stroke="#D8B566" stroke-opacity=".55"><path d="M${f1(w / 2 - r)} ${f1(cy)}C${f1(w * .33)} ${f1(cy)} ${f1(w * .18)} ${f1(cy + e * .22)} ${f1(a)} ${f1(e * 1.16)}M${f1(w / 2 + r)} ${f1(cy)}C${f1(w * .67)} ${f1(cy)} ${f1(w * .82)} ${f1(cy + e * .22)} ${f1(w - a)} ${f1(e * 1.16)}"/></g><circle cx="${w / 2}" cy="${f1(cy)}" r="${f1(r)}" fill="#0B1836" stroke="url(#gold)" stroke-width="1.8"/><g transform="translate(${f1(w / 2 - r * .6)} ${f1(cy - r * .8)}) scale(${f1(r * .02)})">${CRESTG}</g></svg>`;
}

// ───────── 關於 ─────────
function buildAbout() {
  const g = window.__geo ? window.__geo.num : {}, st = window.__mapStats || {}, n = (v) => (v ? v.toLocaleString('en') : '…');
  $('#about .top').innerHTML = `<div style="display:flex;flex-direction:column;align-items:center"><span class="crest">${CREST}</span>${T('第 061 層', 'Floor 061', 'div', ' class="no"')}${T('賽爾姆堡', 'Selmburg', 'h2')}<p class="txt">${T('刀劍神域第 61 層的湖心城堡。<br>照著原作的動畫和設定集，重新蓋出來的。', 'The lake castle on Floor 61 of Sword Art Online,<br>rebuilt from the anime and the art books.')}<br><b>${T('還沒做完，會一直更新。', 'Not finished yet; more is on the way.')}</b><br><span class="gr">${T('綠色的牌子', 'Green signs')}</span>${T('是我們補上去的，原作沒有。', ' are our own additions, not in the original.')}</p>
  <div class="grp">${T('這座城有多大', 'How big is it')}</div><dl>${[[n(st.houses || g.houses), '棟房子', 'houses'], [n(st.trees || g.trees), '棵樹', 'trees'], [n(g.towers), '座塔', 'towers'], [n(g.roads), '條街道', 'streets'], [n(g.peak), '公尺高的山', 'm peak']].map((d) => `<div>${T(d[1], d[2], 'dt')}<dd>${d[0]}</dd></div>`).join('')}</dl>
  <div class="grp kh">${T('鍵盤', 'Keys')}</div><div class="keys">${[['Esc', '選單', 'Menu'], ['F', '飛行', 'Fly'], ['M', '地圖', 'Map'], ['P', '地點', 'Places'], ['G', '圖鑑', 'Gallery'], ['V', '好看的角度', 'Best views'], ['C', '拍照', 'Photo'], ['H', '淨景', 'Hide UI'], ['N', '聲音開關', 'Sound']].map((k) => `<span class="hk">${K(k[0])}${T(k[1], k[2])}</span>`).join('')}</div>
  <div class="grp">${T('謝謝這些作品', 'Credits')}</div><p class="cr">${T('《刀劍神域》是川原礫老師的作品；這裡是愛好者做的，不是官方網站。', 'Sword Art Online is by Reki Kawahara; this is a fan project, not an official site.')}<br>${T('人物模型、迷宮青銅大門的原型：SAO 100 Floors 共用（CC BY-SA 4.0）', 'Character models and the original bronze gate: SAO 100 Floors (CC BY-SA 4.0)')}<br>${T('石頭、木頭、天空的照片：Poly Haven（CC0）', 'Stone, wood and sky photos: Poly Haven (CC0)')}<br>${T('音樂：Scott Buckley（CC BY 4.0，www.scottbuckley.com.au）', 'Music: Scott Buckley (CC BY 4.0, www.scottbuckley.com.au)')}<br>${T('守層王的音樂：Matthew Pablo（CC BY 3.0，www.matthewpablo.com）、Juhani Junkala（CC0）', 'Floor boss music: Matthew Pablo (CC BY 3.0, www.matthewpablo.com), Juhani Junkala (CC0)')}<br>${T('音效：freesound.org 的真錄音（CC0、CC BY）、Kenney（CC0）、SAO 100 Floors 共用（CC BY-SA 4.0）', 'Sound effects: real recordings from freesound.org (CC0, CC BY), Kenney (CC0), SAO 100 Floors shared sounds (CC BY-SA 4.0)')}<br>${T('星星：Yale Bright Star Catalogue（公有領域）', 'Stars: Yale Bright Star Catalogue (public domain)')}<br>${T('3D 引擎：three.js（MIT）', '3D engine: three.js (MIT)')}</p></div>`;
  $('#about summary').innerHTML = T('更多出處、電腦畫了多少', 'More credits, and how much is drawn'); $('#crMore').innerHTML = T('音樂都是現成的曲子：各區的背景音樂是 Scott Buckley 寫的（CC BY 4.0），剪短、接成可以一直循環；打守層王是 Matthew Pablo 的 Colossal Boss Battle Theme（CC BY 3.0）和 Juhani Junkala 的 Boss Battle Music（CC0）。音效是網路上現成的真錄音，剪過、疊過。每一個的名稱、作者、授權都寫在 audio/CREDITS.json。沒有用原作動畫、遊戲的音樂或音效。迷宮區的青銅大門改自本計畫共用資源「守層 Boss 房青銅雙開巨門」（landmark_boss_room_bronze_doors，CC BY-SA 4.0，有改作）；招式名用的毛筆字是莫大毛筆（SIL OFL 1.1）。', 'The music is existing work: the area themes are by Scott Buckley (CC BY 4.0), shortened and looped; the floor boss has Colossal Boss Battle Theme by Matthew Pablo (CC BY 3.0) and Boss Battle Music by Juhani Junkala (CC0). The sound effects are real recordings, cut and layered. Every name, author and licence is listed in audio/CREDITS.json. Nothing is taken from the anime or the games. The bronze gate is adapted from this project\'s shared asset landmark_boss_room_bronze_doors (CC BY-SA 4.0, modified). The brush lettering is Bakudai (SIL OFL 1.1).'); $('#about .row').innerHTML = `<button type="button" data-do="lang" lang="${EN ? 'zh-Hant' : 'en'}">${ic('lang', 1.5)}${EN ? '中文' : 'English'}</button><button type="button" data-close>${ic('x', 1.5)}${T('收起來', 'Close')}${K('Esc')}</button>`; label($('#about'), '關於這一層', 'About'); drawAbout();
}
function drawAbout() { const el = $('#about'), w = el.offsetWidth, h = el.offsetHeight, q = U / 16, tl = (M ? 40 : 62) * q; if (w) $('.frame', el).innerHTML = `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${flagPath(w, h, 0, tl)}" fill="#050B1D" opacity=".4" transform="translate(6 8)"/><path d="${flagPath(w, h, 0, tl)}" fill="url(#clothB)"/><path d="${flagIn(w, h, 0, tl, 9 * q)}" fill="none" stroke="url(#gold)" stroke-width="${f1(2.6 * q)}"/><path d="${flagIn(w, h, 0, tl, 17 * q)}" fill="none" stroke="#D8B566" stroke-opacity=".55"/><path d="M0 ${f1(26 * q)}H${w}" stroke="#1D2433" stroke-width="${f1(11 * q)}"/><path d="M0 ${f1(23 * q)}H${w}" stroke="#8391AE" stroke-opacity=".6" stroke-width="${f1(1.5 * q)}"/><g fill="url(#gold)"><circle cx="0" cy="${f1(26 * q)}" r="${f1(11 * q)}"/><circle cx="${w}" cy="${f1(26 * q)}" r="${f1(11 * q)}"/></g></svg>`; }
$('#about details').addEventListener('toggle', drawAbout);

// ───────── 时间 ─────────
function setTime(t) {
  S.time = t; const v = TIMES[t]; if (!v) return; $$('[data-time]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.time === t)); $('#clock .one').innerHTML = icB(v[2], 1.9); D.documentElement.dataset.time = t;
}
let tT = 0; window.addEventListener('f61time', (e) => { S.next = e.detail; clearTimeout(tT); tT = setTimeout(() => setTime(S.next), 0); });   // 地图拍照时会来回换两次，只看最后一次

// ───────── 到了一个地方：左下角打出大大的地名 ─────────
let nameT = 0;
// 名字太长（夕暮沙灘・岩拱、英文）就缩小一点：不超出画面，电脑上也不压到下面中间的技能栏（走路时左边会多冒出一格，先替它留位置）
function fitName(e) {
  const h = $('h2', e), top = B.classList.contains('m') || (B.classList.contains('touch') && B.classList.contains('walking')), vt = $('#vert').getBoundingClientRect(), bl = $('#bar').getBoundingClientRect().left - 5.7 * U, room = (top ? (vt.width && vt.left) || innerWidth : bl) - e.offsetLeft - 16, g = D.createRange(); g.selectNodeContents(h);
  const w = g.getBoundingClientRect().width; if (w > room && room > 80) h.style.fontSize = `${((parseFloat(getComputedStyle(h).fontSize) * room) / w).toFixed(1)}px`;
}
window.addEventListener('f61warp', () => { const e = $('#bigname'); if (e.className !== 'in') return; clearTimeout(nameT); e.className = 'out'; nameT = setTimeout(() => { e.className = ''; B.classList.remove('naming'); }, 850); });   // 传送一开始：旧的先淡掉
let PEND = null; window.addEventListener('f61reveal', () => { const a = PEND; PEND = null; if (a) setTimeout(() => bigName(...a), 160); });   // 传送的转场还盖着：等新画面出来再打（warp.js）
function bigName(k, name, say, hold = 2600, by = '', kind = '') {   // by＝walk：自己走到的（声音小一点）；kind＝new：我们补上去的地方（绿字）
  if (Q.get('nolabels') || !name) return; if (B.classList.contains('warping')) { PEND = [k, name, say, hold, by, kind]; return; } const e = $('#bigname'); clearTimeout(nameT); e.dataset.by = by; e.dataset.kind = kind;
  e.innerHTML = `<div class="k">${k}</div><h2>${name}</h2><p>${say || ''}</p>`; e.className = ''; fitName(e); void e.offsetWidth; e.className = 'in'; B.classList.add('naming');
  nameT = setTimeout(() => { e.className = 'out'; nameT = setTimeout(() => { e.className = ''; B.classList.remove('naming'); }, 850); }, hold);
}
const placeName = (i) => { const b = $$('#places button')[i], s = b && $('span', b); return s ? s.textContent : ''; };
const OUTER = /^(labyrinth|beach|conifer)$/;   // 不在賽爾姆堡的地方
function here(id) {   // 现在在这里：地点清单标起来、换小地图底下那块牌子（#where）
  const i = PLACES.findIndex((p) => p[0] === id), m = MORE[id]; S.place = i < 0 ? '' : id; $$('#places button').forEach((b, k) => b.classList.toggle('on', k === i));
  const w = $('#where'), n = Q.get('nolabels') ? '' : i >= 0 ? placeName(i) : m ? m[EN ? 1 : 0] : ''; if (n && w.dataset.n !== n) { w.dataset.n = n; w.classList.toggle('new', i >= 0 && PLACES[i][3] === 'new'); w.innerHTML = `<b>${n}</b>`; } return i;
}
function arrive(id, by = '') { const i = here(id); if (i < 0) return; if (!by) { AREA.hush = performance.now() + 2500; AREA.cur = null; AREA.said[id] = AREA.tpT = performance.now(); AREA.tp = id; } bigName((EN ? 'Place ' : '') + String(i + 1).padStart(2, '0') + (EN ? '' : OUTER.test(id) ? '　第 061 層' : '　賽爾姆堡'), placeName(i), PLACES[i][EN ? 2 : 1], 2600, by, PLACES[i][3] === 'new' ? 'new' : ''); }
window.addEventListener('f61go', (e) => arrive(e.detail));

// ───────── 自己走到哪一区，也打出那里的名字（2026-12-25）。范围在 area.js ─────────
//   每次换区都打（2026-12-25）：站稳半秒就打；上一个大字放了 1.2 秒以上就直接换成新的；
//   在边界上来回踩：同一个地方 6 秒内不重复，过了还站在那里就补打。传送、按 V 已经有大标题：落地那一区当作说过了（hush）
const MORE = { city: ['賽爾姆堡', 'Selmburg', '湖中央的城堡城市', 'The castle city on the lake'], lake: ['巨湖', 'The Great Lake', '這一層大半都是水', 'Most of this floor is water'] };   // 12 个地点以外的（名字照设定稿）；八座小岛的名字在 area.js 的 ISLE，开好以后并进来
const AREA = { cur: null, at: '', cand: '', t: 0, hush: 0, said: {}, last: -1e9, tp: '', tpT: 0 };   // at＝小地图底下牌子写的那一区（马上换）；cur＝大字打过的那一区（前一个大字还在就先等）；hush＝到什么时候为止算「已经有大标题」
const busy = () => S.open || dlg.open || D.hidden || ['naming', 'clean', 'gallery', 'booting', 'warping', 'photo'].some((c) => B.classList.contains(c) && !(c === 'naming' && $('#bigname').dataset.by === 'walk' && performance.now() - AREA.last > 1200));   // 正在打别的大标题、正在演出、开着窗、淨景：先等一下
function areaTick() {
  const U = window.__ui; if (!U || !U.area) return; if (U.isles && !MORE['rock-a']) Object.assign(MORE, U.isles); if (!B.classList.contains('walking')) { AREA.cur = null; AREA.at = AREA.cand = ''; AREA.hush = 0; return; }
  const now = performance.now(), id = U.area(); if (!id) { AREA.cand = ''; return; } if (id !== AREA.cand) { AREA.cand = id; AREA.t = now; if (AREA.at) return; }
  if (AREA.at && now - AREA.t < 480) return; if (id !== AREA.at) { AREA.at = id; here(id); } if (id === AREA.cur || (busy() && AREA.hush < now)) return;
  if (AREA.hush > now) { AREA.hush = 0; AREA.cur = id; AREA.said[id] = now; return; }
  if (id === AREA.tp && now - AREA.tpT < 15000) { AREA.cur = id; AREA.tp = ''; return; }   // 传送到这里、刚打过大标题，走几步才真的踩进来：不重复
  if (now - (AREA.said[id] ?? -1e9) < 6000) return; AREA.cur = id; AREA.tp = ''; AREA.said[id] = AREA.last = now;   // 刚说过：先不记成「打过了」，过了 6 秒还在这里就会补打
  const m = MORE[id]; if (m) bigName(EN ? 'Floor 061' : '第 061 層', m[EN ? 1 : 0], m[EN ? 3 : 2], 2600, 'walk'); else arrive(id, 'walk');
}
setInterval(areaTick, 250); window.__area = () => ({ ...AREA, hush: AREA.hush > performance.now(), now: window.__ui && window.__ui.area ? window.__ui.area() : '' });   // 检查用
{ const el = $('#toast'); new MutationObserver(() => {   // 🔴 有 big 才拿掉：没有也去拿，浏览器照样算「class 变了」又叫一次这里，没完没了、整页卡死。 map.js 的 V 键提示「3 / 12　名字」→ 改用大标题；别的提示照旧小小一行
  const on = el.classList.contains('show'), m = on && /^(\d+) \/ (\d+)[\s　]+(.+)$/.exec(el.textContent); if (on && m && el.dataset.k !== el.textContent) { el.dataset.k = el.textContent; el.classList.add('big'); const s = VPSAY[+m[1] - 1] || ['', '']; AREA.hush = performance.now() + 2500; AREA.cur = null; bigName(`${EN ? 'Best view' : '好看的角度'}　${m[1]} / ${m[2]}`, m[3], s[EN ? 1 : 0]); } else if (on && !m && el.classList.contains('big')) el.classList.remove('big'); if (!on) delete el.dataset.k;
}).observe(el, { attributes: true, attributeFilter: ['class'], childList: true }); }

// ───────── 开关大窗 ─────────
const BOX = { menu: '#menu', places: '#placesBox', about: '#about', help: '#helpAll', sound: '#soundBox' }, FRAME = { menu: 58, help: 60, sound: 60, places: 0 }, dlg = $('#mapDlg'), gal = $('#gallery'); let viaKey = false, back = null;
function open(n) {
  if (S.open === n) return close(); if (S.open) $(BOX[S.open]).classList.add('gone'); if (dlg.open) $('#mapClose').click(); if (!gal.hidden) $('#galClose').click(); if (B.classList.contains('clean')) B.classList.remove('clean'); if (D.pointerLockElement) D.exitPointerLock();
  if (!S.open) back = D.activeElement; S.open = n; B.dataset.open = n; const el = $(BOX[n]);
  if (n === 'about') buildAbout(); if (n === 'help') buildHelpAll(); if (n === 'sound') buildSound(); if (n === 'places') far(); if (n in FRAME) sideFrame(el, FRAME[n]); void el.offsetWidth; el.classList.remove('gone'); wake();
  if (viaKey) { const f = $({ menu: '.niche', places: '#places .on' }[n] || 'x-none', el) || $({ menu: '.niche', places: '#places button', about: '[data-close]', help: '[data-close]', sound: '[data-vol]' }[n], el); const o = n === 'about' || n === 'help' ? { preventScroll: true } : undefined;   /* 長的說明：焦點在最下面的「收起來」，內容留在開頭 */ if (f) { f.focus(o); if (D.activeElement !== f) setTimeout(() => { if (S.open === n) f.focus(o); }, 60); } }
}
function close(keep) { if (!S.open) return; $(BOX[S.open]).classList.add('gone'); S.open = ''; delete B.dataset.open; wake(); if (viaKey && !keep && back && back.isConnected) back.focus(); else if (D.activeElement && D.activeElement !== B) D.activeElement.blur(); }
// 每个地点离你多远、在哪个方向
function far() {
  const p = window.__ui && window.__ui.pose(); if (!p) return;
  $$('#places button').forEach((b, i) => { const [x, z] = PZ[i], d = Math.hypot(x - p.x, z - p.z), a = Math.atan2(x - p.x, -(z - p.z)) + p.yaw, r = Math.max(10, Math.round(d / 10) * 10), e = $('em', b); if (e) e.innerHTML = `${T(d < 995 ? r + ' 公尺' : (d / 1000).toFixed(1) + ' 公里', d < 995 ? r + ' m' : (d / 1000).toFixed(1) + ' km')}<svg viewBox="0 0 24 24" style="transform:rotate(${(a * 180 / Math.PI).toFixed(0)}deg)" aria-hidden="true">${IC.arrow}</svg>`; });
}
// 按了拍照却还不能拍（刚开网页、细节还在补；或正在转场）：好了就自己打开；中间去开别的窗、走进地图就算了（2026-12-25 先开门后补货）
let soonT = 0;
const photoOK = () => window.__mapReady && !(window.__warp && window.__warp().phase);
function soon() {
  const t0 = performance.now(), tell = (zh, en) => { const el = $('#toast'); if (!el) return; el.textContent = EN ? en : zh; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 3200); };
  if (!window.__mapReady) tell('城裡的細節還在補，好了就自動打開拍照模式', 'Still adding detail. Photo mode will open in a moment.');
  clearInterval(soonT); soonT = setInterval(() => {
    if (S.open || dlg.open || !gal.hidden || B.classList.contains('mapping') || B.classList.contains('photo')) return clearInterval(soonT);
    if (photoOK()) { clearInterval(soonT); return DO.photo(); }
    if (performance.now() - t0 > 90000) { clearInterval(soonT); tell('還沒補完，等一下再按一次「拍照」', 'Still busy. Please press the photo button again in a moment.'); }
  }, 120);
}
const DO = {
  map() { close(true); $('#mapBtn').click(); }, gal() { close(true); $('#galBtn').click(); }, clean() { close(true); $('#cleanBtn').click(); }, vista() { close(true); if (window.__ui) window.__ui.nextVista(); }, next() { if (window.__ui) window.__ui.setTime(TK[(TK.indexOf(S.time) + 1) % TK.length]); },
  photo() { close(true); if (dlg.open || !gal.hidden || B.classList.contains('photo') || !window.__ui || !window.__ui.photo) return; if (!photoOK()) return soon(); B.classList.remove('clean'); window.__ui.photo().catch((e) => console.warn('拍照模式没载到', e)); },
  lang() { Q.set('lang', EN ? 'zh' : 'en'); location.search = Q; }, mute() { if (window.__snd) window.__snd.toggle(); },
};
D.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('button'); viaKey = e.detail === 0; if (!b) { if (S.open && e.target.id === 'view') close(); return; } const d = b.dataset; if (!viaKey && !b.closest('#galSearch')) setTimeout(() => { if (D.activeElement === b) b.blur(); }, 0);
  if (d.open) return open(d.open); if ('close' in d) return close(); if (d.do) return DO[d.do](); if (d.mz) return MINI.zoom(+d.mz);
  if (d.time) return window.__ui && window.__ui.setTime(d.time); if (d.vista) { close(true); return window.__ui && window.__ui.vista(+d.vista); }
  if (b.closest('#places')) return close(true);   // map.js 已经把人带过去了（f61go 会打出大大的地名）
  if (/^(flyBtn|mapBtn|galBtn|cleanBtn)$/.test(b.id)) return close(true);
  if (d.cat !== undefined) return setCat(d.cat); if (d.step) return stepGal(+d.step); if (b.closest('#galList')) return paintInfo();
});
// 键盘：Esc（或 O）选单、P 地点、? 怎么操作；小窗开着时先关窗，走路的键照走（跟网游一样），别的键照旧交给 map.js（打字找东西时不理）
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || B.classList.contains('booting') || B.classList.contains('photo')) return; const t = e.target, k = e.key.toLowerCase(), typing = t.closest && t.closest('input:not([type=range]), select, textarea'); wake();
  if (typing) { if (k === 'escape') { e.stopImmediatePropagation(); if (t.value) { t.value = ''; t.dispatchEvent(new Event('input')); } else t.blur(); } return; } if (dlg.open || B.classList.contains('lairmap')) return; if (e.repeat && /^(escape|[nop?])$/.test(k)) { e.preventDefault(); e.stopImmediatePropagation(); return; } viaKey = true;   // 按住不放：開關只認第一下
  if (k === 'n') { e.preventDefault(); return DO.mute(); } if (B.classList.contains('fighting') || (B.classList.contains('denfilm') && !S.open)) return;   /* 石灯、出场影片：Esc 是「跳過」，不要連選單一起打開 */ if (k === 'c' && !e.repeat && gal.hidden) { e.preventDefault(); e.stopImmediatePropagation(); return DO.photo(); }
  if (S.open && k === 'escape') { e.stopImmediatePropagation(); e.preventDefault(); return close(); }
  if (k === 'escape') { const L = window.__mouseLock; if (!gal.hidden || (L && (L.locked() || L.justReleased()))) return; e.preventDefault(); if (B.classList.contains('clean')) return B.classList.remove('clean'); return open('menu'); }   // 图鉴开着、滑鼠锁着：那边自己处理
  if (k === 'o' || k === 'p' || e.key === '?') { e.preventDefault(); e.stopImmediatePropagation(); return open(k === 'o' ? 'menu' : k === 'p' ? 'places' : 'help'); }
  if (S.open) { if (/^arrow/.test(k)) { e.stopImmediatePropagation(); if (t.type === 'range') return; e.preventDefault(); if (S.open === 'menu') { const L = $$('#menu .tm, #menu .wide, #niches button'), i = L.indexOf(D.activeElement), st = { arrowright: 1, arrowleft: -1, arrowdown: 3, arrowup: -3 }[k]; L[i < 0 ? 0 : (i + st + L.length) % L.length].focus(); } } else if (/^[0-9fmghv]$/.test(k)) close(true); }
}, true);

// ───────── 一阵子没动就淡掉；走路的说明 6 秒后收起来 ─────────
let idleT = 0, helpT = 0;
function wake() { B.classList.remove('idle', 'dim'); clearTimeout(idleT); if (Q.has('noidle')) return; const w = B.classList.contains('walking'); idleT = setTimeout(() => { if (dlg.open || !gal.hidden) return; if (S.open) return; const a = D.activeElement; if (a && a !== B && a.matches(':focus-visible')) return; B.classList.add(w ? 'idle' : 'dim'); }, w ? (B.classList.contains('mouselock') ? 2500 : 5000) : 6500); }
for (const t of ['pointermove', 'pointerdown', 'focusin']) window.addEventListener(t, () => { if (t !== 'pointermove' || !B.classList.contains('mouselock')) wake(); }, { passive: true });   // 滑鼠锁住时（移动＝转头）不算
function showHelp() { const h = $('#help'); h.classList.remove('off'); B.classList.add('help'); clearTimeout(helpT); if (!Q.has('noidle')) helpT = setTimeout(() => { h.classList.add('off'); B.classList.remove('help'); }, 6000); }
let was = '';
new MutationObserver(() => {
  const c = ['walking', 'flying', 'clean', 'gallery', 'mouselock', 'touch'].map((k) => (B.classList.contains(k) ? 1 : 0)).join(''); if (c === was) return; const pr = was; was = c;
  if (paintBar() || pr[5] !== c[5]) { if (S.mode === 'look') { B.classList.remove('help'); clearTimeout(helpT); } else showHelp(); } wake();
  if (c[2] === '1' && pr[2] !== '1') { const h = $('#hint'); close(true); h.classList.add('on'); setTimeout(() => h.classList.remove('on'), 3800); } if (c[3] === '1' && pr[3] !== '1') { close(true); sideFrame($('#galPane')); paintInfo(); }
}).observe(B, { attributes: true, attributeFilter: ['class'] });
$('#joy').addEventListener('pointerdown', () => $('#joy').classList.add('act')); for (const t of ['pointerup', 'pointercancel']) $('#joy').addEventListener(t, () => $('#joy').classList.remove('act'));

// ───────── 图鉴 ─────────
let cat = '';
function setCat(c) { cat = c; const s = $('#galSearch'); if (s.value) { s.value = ''; s.dispatchEvent(new Event('input')); } paintCat(); $('#galList').scrollTop = 0; }
function paintCat() { let on = true, any = 0; const sch = !!$('#galSearch').value.trim(); for (const el of $('#galList').children) { if (el.id === 'galNone') continue; if (el.tagName === 'H3') on = !cat || el.dataset.cat === cat; el.classList.toggle('off', !on); if (el.tagName === 'BUTTON' && !el.hidden) any++; } $('#galList').classList.toggle('sch', sch); $('#galList').classList.toggle('none', sch && !any); for (const b of $$('#cats button')) { const o = !sch && b.dataset.cat === cat; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); } }
// 说明那格：字一样就不写（一写就会再通知一次，不挡住会自己绕圈圈把网页卡死）
function put(el, t) { if (el.textContent !== t) el.textContent = t; }
function paintInfo() { const p = window.__galleryProbe && window.__galleryProbe(), i = p ? p.k : -1, el = $('#galInfo'); el.classList.toggle('idle', !(i >= 0)); if (!(i >= 0)) { put($('b', el), EN ? 'Pick one: the camera flies to it' : '點一件，鏡頭就飛過去'); put($('p', el), ''); return; } const b = $$('#galList > button')[i], c = CATS.find((x) => x[0] === (b && b.dataset.cat)) || CATS[0]; put($('.no', el), EN ? 'Gallery · ' + c[3] : '圖鑑・' + c[2]); }
function stepGal(n) { const p = window.__galleryProbe(), ids = window.__galleryIds(); window.__galleryShow(ids[(Math.max(p.k, n > 0 ? -1 : 0) + n + ids.length) % ids.length]); paintInfo(); }
$('#galSearch').addEventListener('input', () => setTimeout(paintCat, 0));
new MutationObserver(() => paintInfo()).observe($('#galInfo b'), { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['x'] });

// ───────── 大地图：地点名字、「你在這裡」、比例尺（底下是 map.js 真的 3D 画面）─────────
const mapAt = (x, z) => window.__ui.mapAt(x, z); let mv = null;
const RANK = [7, 5, 8, 3, 9, 1, 10, 11, 12, 6, 4, 2];   // 挤在一起时谁的名字先摆
function layMap() {   // 名字放右边，撞到就放左边，再不行只留火漆印；整颗印叠在一起时先收起来（放大就出现）
  if (!mv || !dlg.open) return; const v = $('#mapView'), vr = v.getBoundingClientRect(), w = vr.width, h = vr.height, el = $$('#mapMarks .mk'), at = mapAt;
  const rc = (sel, g = 6) => { const e = $(sel); if (!e || !e.offsetWidth) return null; const r = e.getBoundingClientRect(); return [r.left - vr.left - g, r.top - vr.top - g, r.right - vr.left + g, r.bottom - vr.top + g]; }, used = ['#mapHead', '#mapBar', '#mapKey'].map((q) => rc(q)).filter(Boolean), hit = (b) => b[0] < 6 || b[2] > w - 6 || used.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
  const p = window.__ui && window.__ui.pose(), m = p && at(p.on ? p.x : p.tx, p.on ? p.z : p.tz), R = U * 1.08, mine = m && [m[0] - 20, m[1] - 24, m[0] + 20, m[1] + 24]; if (m) used.push(mine); const pt = PZ.map(([x, z]) => at(x, z)), seen = []; for (const q of pt) used.push([q[0] - R, q[1] - R, q[0] + R, q[1] + R]);
  for (const n of RANK) { const i = n - 1, e = el[i], [a, b] = pt[i]; if (!e) continue; if (!e.w || e.u !== U) { e.u = U; e.classList.remove('only', 'none', 'L'); e.w = $('span', e).offsetWidth; } e.className = 'mk'; if (seen.some((q) => Math.hypot(q[0] - a, q[1] - b) < R * 1.7)) { e.classList.add('none'); continue; } seen.push([a, b]);
    const hh = U * .95, off = U * .25, r1 = [a + R + 1, b - hh, a + off + e.w, b + hh], l1 = [a - off - e.w, b - hh, a - R - 1, b + hh]; if (!hit(r1)) used.push(r1); else if (!hit(l1)) { e.classList.add('L'); used.push(l1); } else e.classList.add('only'); }
  // 小岛的牌子：先摆岛的下面，撞到红点、别的字、别的岛就换右、左、上；岛大到超出画面时贴着画面边。真的没位置才收起来
  const over = (p, q) => p[0] < q[2] && p[2] > q[0] && p[1] < q[3] && p[3] > q[1], lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const isl = $$('#mapMarks .mi').map((e) => { const [x, z, r] = e.isl, a = at(x, z + r * 1.15), l = at(x - r * 1.15, z), t = at(x, z - r * 1.15), s = at(x + r * 1.15, z); return { e, a, W: e.offsetWidth, H: e.offsetHeight, my: (l[1] + s[1]) / 2, b: [l[0], t[1], s[0], a[1]] }; });
  for (const o of isl) { const { a, W, H, b, my } = o, X = lim(a[0], W / 2 + 10, w - W / 2 - 10), Y = lim(a[1] + H / 2 + 3, H / 2 + 10, h - H / 2 - 10), big = X > b[0] && X < b[2] && Y > b[1] && Y < b[3] + H, off = b[2] < 0 || b[0] > w || b[3] < 0 || b[1] > h;
    const go = [[a[0], a[1] + H / 2 + 3], [b[2] + W / 2 + 5, my], [b[0] - W / 2 - 5, my], [a[0], b[1] - H / 2 - 5], m && [a[0], Math.max(a[1], m[1] + 24) + H / 2 + 4], [a[0], a[1] + H * 1.5 + 8], [a[0], a[1] + H * 2.5 + 10], big && [X, Y]].find((c) => { if (!c || off) return false; const q = [c[0] - W / 2 - 2, c[1] - H / 2 - 2, c[0] + W / 2 + 2, c[1] + H / 2 + 2]; if (q[0] < 6 || q[2] > w - 6 || q[1] < 6 || q[3] > h - 6 || used.some((u) => over(q, u)) || isl.some((i) => i !== o && over(q, i.b))) return false; used.push(q); return true; });
    o.e.classList.toggle('none', !go); if (go) o.e.style.margin = `${f1(go[1] - a[1])}px 0 0 ${f1(go[0] - a[0])}px`; }
  const tg = $('#mapMeTx'); if (m) { const tw = tg.offsetWidth, th = tg.offsetHeight; let q = null; for (const [dx, dy] of [[22, -th / 2], [-22 - tw, -th / 2], [-tw / 2, 28], [-tw / 2, -30 - th]]) { const b = [m[0] + dx, m[1] + dy, m[0] + dx + tw, m[1] + dy + th]; if (b[0] > 6 && b[2] < w - 6 && b[1] > 6 && b[3] < h - 6 && !used.some((u) => u !== mine && b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1])) { q = b; break; } } tg.style.visibility = q ? '' : 'hidden'; if (q) tg.style.transform = `translate(${f1(q[0])}px, ${f1(q[1])}px)`; }
  const k = mv.ppm, nice = [20, 50, 100, 200, 500, 1000, 2000].find((x) => x * k > U * (M ? 4 : 7)) || 2000; $('#mapKey .sc').style.width = f1(nice * k) + 'px'; $('#mapKey .mm').innerHTML = T(nice < 1000 ? nice + ' 公尺' : nice / 1000 + ' 公里', nice < 1000 ? nice + ' m' : nice / 1000 + ' km');
}
window.addEventListener('f61map', (e) => { mv = e.detail; layMap(); });
function mapWall() { const r = $('#mapView').getBoundingClientRect(); if (r.width) $('#mapDlg > .wall').innerHTML = wall([tudor(r.left, r.top, r.width, r.height, (M ? 26 : 52) * U / 16)], { k: M ? .34 : .62 }); }
new MutationObserver(() => { if (dlg.open) { close(true); mapWall(); layMap(); $('#mapView').tabIndex = -1; if (!viaKey) $('#mapView').focus(); } }).observe(dlg, { attributes: true, attributeFilter: ['open'] });

// ───────── map.js、hero.js 做出来的按钮：全部盖好以后换上新样子（功能是原来的）─────────
function dress() {
  $$('#places button').forEach((b, i) => { const n = $('i', b), p = PLACES[i]; if (!p || $('svg', n)) return; n.innerHTML = seal(+n.textContent || i + 1, p[3]); b.insertAdjacentHTML('beforeend', `${T(p[1], p[2], 'small')}<em></em><svg class="sel" viewBox="0 0 300 46" preserveAspectRatio="none" aria-hidden="true"><path d="M20 1H298V45H20C12 38 5 31 1.500 23 5 15 12 8 20 1Z" fill="#D8B566" fill-opacity=".1" stroke="#F0D08A" stroke-width="1.500" vector-effect="non-scaling-stroke"/></svg>`); });
  $$('#mapMarks .mk').forEach((b, i) => { const n = $('i', b); if (!n) return; const t = b.textContent.slice(n.textContent.length); delete b.dataset.dy; b.type = 'button'; b.innerHTML = `${seal(+n.textContent, PLACES[i] && PLACES[i][3])}<span></span>`; $('span', b).textContent = t; });
  const ids = window.__galleryIds ? window.__galleryIds() : []; let c = ''; const L = $('#galList'), bs = $$('#galList > button'); for (const el of L.children) { if (el.tagName === 'H3') c = el.dataset.cat; else el.dataset.cat = c; }
  bs.forEach((b, i) => { if ($('svg', b)) return; const t = b.textContent, n = THUMB.indexOf(ids[i]), ci = CATS.find((x) => x[0] === b.dataset.cat) || CATS[0]; b.title = t; b.innerHTML = `<svg viewBox="0 0 100 76" aria-hidden="true"><g clip-path="url(#gtile)"><path d="M0 0H100V76H0Z" fill="#14295A"/>${n >= 0 ? `<image ${art('ui_thumbs')} x="${-100 * (n % 7)}" y="${-75 * Math.floor(n / 7)}" width="700" height="375" preserveAspectRatio="none"/>` : `<g transform="translate(32 24) scale(1.5)" fill="none" stroke="#D8B566" stroke-width="1.500">${IC[ci[1]]}</g>`}</g><path d="M2 74V30C2 14 26 5 50 2 74 5 98 14 98 30V74Z" fill="none" stroke="#050A18" stroke-width="4.500"/><path class="e" d="M2 74V30C2 14 26 5 50 2 74 5 98 14 98 30V74Z" fill="none" stroke="#D8B566" stroke-width="1.800"/></svg><span></span>`; $('span', b).textContent = t.split(/[：:]/)[0].replace('亞絲娜的家・', ''); });
  if (!$('#galNone')) L.insertAdjacentHTML('beforeend', T('找不到，換個字試試看', 'Nothing found — try another word', 'p', ' id="galNone"')); $('#galSearch').placeholder = EN ? 'Search: lamp, boat, window…' : '找東西：路燈、船、窗…';
  const bar = $('#heroBar'); if (bar && !bar.dataset.ok) { bar.dataset.ok = 1; const who = ['kirito', 'asuna', 'yuuki'];   // 左上：现在这一位（大头像、名字、血条）＋另外两位
    [...bar.children].forEach((b, i) => { const nm = b.getAttribute('aria-label') || ''; b.title = nm; b.innerHTML = `<span class="pic"><svg viewBox="0 0 224 292" aria-hidden="true"><g clip-path="url(#fc)"><path d="M0 0H224V292H0Z" fill="#1B3468"/><image ${art('ui_face_' + (who[i] || 'kirito'))} x="12" y="18" width="200" height="286" preserveAspectRatio="xMidYMid slice"/></g></svg></span><b class="nm">${nm}</b><span class="hp"><i></i></span>${K(i + 1)}`; });
    bar.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!M || !b) return; if (!bar.classList.contains('open')) { e.stopImmediatePropagation(); e.preventDefault(); bar.classList.add('open'); clearTimeout(bar.t); bar.t = setTimeout(() => bar.classList.remove('open'), 6000); } else bar.classList.remove('open'); }, true); }   // 手机：平常只有现在这一位，点了才摊开
}
// 「進入」「離開」：map.js 写字，这里加上门的图案（字不变）
{ const b = $('#homeBtn'), paint = () => { if ($('svg', b) || !b.textContent) return; const m = /^(.*?)([（(].*)$/.exec(b.textContent) || [0, b.textContent, '']; b.innerHTML = `${DOOR.replace(/ style="[^"]*"/g, '')}<span class="wd"></span><span class="pr"></span>`; $('.wd', b).textContent = m[1].trim() + (EN ? ' ' : ''); $('.pr', b).textContent = m[2]; }; new MutationObserver(paint).observe(b, { childList: true }); paint(); }

// ───────── 右上角的小地图 ─────────
//   底图先画好（整层一张粗的、城那一带一张细的；走近别的岛才画那座岛的细图），平常只是把图搬来搬去，很省。北边永远在上面
const MINI = (() => {
  const el = $('#mini'), cv = $('#miniMap canvas'), g = cv.getContext('2d'), base = new Map(), P2 = {}, seals = []; let G = null, R = 0, zf = 1, sig = '', tD = 0, tX = 0, want = '', names = [], font = ''; const side = {};
  try { zf = Math.max(.3, Math.min(4, +localStorage.getItem('f61mz') || 1)); } catch (e) { /* 无痕模式不给记就算了 */ }
  const path = (k, d) => P2[k] || (P2[k] = new Path2D(d));
  function sheet(x0, z0, size, n) {   // 从 (x0, z0) 起 size 米见方，画成 n 像素
    const c = D.createElement('canvas'), q = c.getContext('2d'), s = n / size, w = (v) => Math.max(v, 1.2 / s), ln = '#1B2A42', land = '#EADDBB'; c.width = c.height = n; q.fillStyle = '#163A6B'; q.fillRect(0, 0, n, n); q.scale(s, s); q.translate(-x0, -z0); q.lineJoin = q.lineCap = 'round';
    const F = (k, d, col) => { q.fillStyle = col; q.fill(path(k, d)); }, L = (k, d, col, wd, a = 1) => { q.globalAlpha = a; q.strokeStyle = col; q.lineWidth = wd; q.stroke(path(k, d)); q.globalAlpha = 1; }, dot = (x, z, r, col) => { q.fillStyle = col; q.beginPath(); q.arc(x, z, r, 0, 7); q.fill(); };
    q.lineWidth = 26; L('coast', G.coast, '#2A5C94', 60, .5); L('coast', G.coast, '#3E77AF', 26, .55); G.rings.forEach((r, i) => L('ring' + i, r, '#A9C3DE', w([3, 2.2, 1.7, 1.2][i]), [.7, .5, .34, .2][i])); G.isl.forEach((i) => { L('i' + i.id, i.p, '#3E77AF', 22, .5); i.r.forEach((r, k) => L('ir' + i.id + k, r, '#A9C3DE', w(2), [.6, .3][k])); });
    G.isl.forEach((i) => { F('i' + i.id, i.p, i.kind === 'sand' ? '#EFD9A2' : i.kind === 'forest' ? '#A9B07E' : land); L('ic' + i.id, i.c, ln, w(1.6), .4); L('i' + i.id, i.p, ln, w(3)); });
    G.isl.forEach((i) => { const a = i.lab; if (!a) return; const E = '#6B5A3C', W = '#FFF7E0', B = '#3E2D10', Q = '#C79A46', [x, z, r] = a.t, O = [a.c, ...a.o], C = Math.cos, S = Math.sin;   // 迷宮島：先描边、再填色；塔跟城堡一样用金色
      L('lv', a.v, '#1B2A42', w(a.vw + 3)); for (const o of a.u) dot(o[0], o[1], o[2] + 1.5, '#1B2A42'); L('lv', a.v, '#3E77AF', w(a.vw)); for (const o of a.u) dot(...o, '#3E77AF');   // 两条河和水潭
      L('lk', a.k, E, w(3)); F('lk', a.k, W); L('lh', a.h, E, w(5)); L('ld', a.d, E, w(a.w + 5)); for (const o of O) dot(o[0], o[1], o[2] + 2.5, E); F('lh', a.h, W); L('ld', a.d, W, w(a.w)); for (const o of O) { dot(...o, W); dot(o[0], o[1], o[2] * .62, '#CDBB90'); dot(o[0], o[1], o[2] * .55, W); }
      dot(x, z, r + 5, B); dot(x, z, r + 1, Q); dot(x, z, r - 20, B); dot(x, z, r - 23, '#EAD9AC'); q.lineWidth = w(2.5); q.strokeStyle = '#B08E4C'; for (let k = 0; k < 24; k++) { const b = a.a + (k + .5) * Math.PI / 12; q.beginPath(); q.moveTo(x + C(b) * 78, z + S(b) * 78); q.lineTo(x + C(b) * (r - 24), z + S(b) * (r - 24)); q.stroke(); dot(x + C(b) * (r - 9.5), z + S(b) * (r - 9.5), 5, B); }
      dot(x, z, 80, B); dot(x, z, 76, '#1F4B87'); q.beginPath(); for (let k = 0; k < 16; k++) { const b = a.a + k * Math.PI / 8, u = k & 1 ? 28 : 68; q.lineTo(x + C(b) * u, z + S(b) * u); } q.closePath(); q.fillStyle = '#E2B65A'; q.fill(); q.lineWidth = 3; q.strokeStyle = B; q.stroke(); dot(x + C(a.a) * r, z + S(a.a) * r, 11, B); dot(x + C(a.a) * r, z + S(a.a) * r, 7, '#FFE7A8'); });
    q.fillStyle = land; q.fillRect(G.pier.x0, G.pier.z - 8, G.pier.len, 16); dot(G.plaza.x, G.plaza.z, G.plaza.r + 5, ln); dot(G.plaza.x, G.plaza.z, G.plaza.r, '#FFF7E0'); q.fillStyle = '#7FB2CF'; for (let k = 0; k < 4; k++) { const b = k * Math.PI / 2, u = Math.asin(8 / 33), v = Math.asin(8 / 19.5); q.beginPath(); q.arc(G.plaza.x, G.plaza.z, 33, b + u, b + Math.PI / 2 - u); q.arc(G.plaza.x, G.plaza.z, 19.5, b + Math.PI / 2 - v, b + v, true); q.closePath(); q.fill(); } dot(G.plaza.x, G.plaza.z, 12, ln);
    F('coast', G.coast, land); for (const [x, z, r] of G.parks) dot(x, z, r, '#A9B07E'); L('cont', G.cont.join(''), '#6B5A3C', w(1), .5); for (const [x, z] of G.trees) dot(x, z, 3, 'rgba(118,132,80,.65)');
    L('st', G.road.st, '#FBF3DF', w(5)); L('av', G.road.av, '#6B5A3C', w(18)); L('av', G.road.av, '#FFF7E0', w(15)); F('houses', G.houses, '#5F6E86'); L('wall', G.wall, '#8C2A2E', w(4.5)); for (const [x, z] of G.towers) dot(x, z, 6.5, '#8C2A2E');
    { const [cx, cz, a] = G.castle, sn = Math.sin(a) * 1.3, cs = Math.cos(a) * 1.3; q.save(); q.transform(sn, -cs, cs, sn, cx, cz); F('abbey', G.abbey, '#C79A46'); L('abbey', G.abbey, '#3E2D10', 2); q.restore(); } L('coast', G.coast, ln, w(3));
    return { c, x0, z0, size };
  }
  function init() {
    G = window.__geo; if (!G || base.size) return; base.set('all', sheet(-2750, -3470, 5500, M ? 1024 : 1536)); base.set('city', sheet(-560, -1240, 1190, M ? 1000 : 1800));
    PZ.forEach((_, i) => { const im = new Image(); im.onload = () => { sig = ''; }; im.src = 'data:image/svg+xml,' + encodeURIComponent(seal(i + 1, PLACES[i][3]).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" ')); seals[i] = im; });
  }
  // 站在别的岛上（广场也算）：那座岛补一张细的；只留最近用的一张
  function fine(p) {
    const q = Math.hypot(p.x - G.plaza.x - 30, p.z - G.plaza.z) < 420 ? { id: 'plaza', x: G.plaza.x + 30, z: G.plaza.z, R: G.plaza.r + 70 } : G.isl.find((i) => Math.hypot(p.x - i.x, p.z - i.z) < i.R + 160), id = q ? q.id : ''; if (id === want) return; want = id;
    for (const k of base.keys()) if (k !== 'all' && k !== 'city' && k !== id) base.delete(k); if (!q || base.has(id)) return;
    setTimeout(() => { if (want === id) { const S2 = q.R * 2.7; base.set(id, sheet(q.x - S2 / 2, q.z - S2 / 2, S2, Math.min(M ? 700 : q.lab ? 2000 : 1300, Math.round(S2 * 1.6)))); sig = ''; } }, 60);
  }
  // 平常看多远：走路 125 米；飞着看高度和离岸多远（在湖上要看得到最近的岛）
  const auto = (p) => { if (!p.fly) return 125; let d = Math.hypot(p.x, p.z + 720) - 470; for (const i of G.isl) d = Math.min(d, Math.hypot(p.x - i.x, p.z - i.z) - i.R * .8); return Math.max(230, Math.min(1500, Math.max(150 + p.h * 2.4, d > 0 ? d * 1.12 + Math.min(460, d) : 0))); };
  // 小岛的名字：近的先写；写在岛的下面，撞到别的字、印章、自己的箭头就换上面、右、左；写不进圆圈里就不写。上次写在哪边先试哪边，才不会跳来跳去
  function name(p, X, Y, s, c, k, ban) {
    const U1 = window.__ui, A = U1 && U1.isles; names = []; if (!A) return; const px = Math.max(12.5 * k, 11 * c * 2 / (cv.clientWidth || 176)) * (EN ? .88 : 1), hh = px * .62; g.font = `700 ${px.toFixed(1)}px ${font || (font = getComputedStyle(B).fontFamily)}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const [i] of G.isl.filter((q) => A[q.id]).map((q) => [q, Math.hypot(q.x - p.x, q.z - p.z)]).filter((q) => (q[1] - q[0].R) * s < c).sort((a, b) => a[1] - b[1])) {
      for (const t of EN ? [A[i.id][1], A[i.id][1].replace(' Isle', '')] : [A[i.id][0]]) { const hw = g.measureText(t).width / 2 + 2 * k, x = X(i.x), y = Y(i.z), r = i.R * 1.12 * s, at = [[x, y + r + hh + 2 * k], [x, y - r - hh - 2 * k], [x + r + hw + 2 * k, y], [x - r - hw - 2 * k, y], [x, y + r * .55], [x, y - r * .55], [x, y + r + hh * 1.9 + 2 * k], [x, y - r - hh * 1.9 - 2 * k]];
      const n = [side[i.id] || 0, 0, 1, 6, 7, 2, 3, 4, 5].find((n) => { if ((n === 4 || n === 5) && r < hh * 3) return false; const v = at[n][1], m = Math.sqrt(Math.max(0, (c - 3 * k) ** 2 - (Math.abs(v - c) + hh) ** 2)) - hw, u = m > 0 ? Math.max(c - m, Math.min(c + m, at[n][0])) : at[n][0], b = [u - hw, v - hh, u + hw, v + hh]; if (Math.abs(u - at[n][0]) > (n === 2 || n === 3 ? k : r + hw * .8)) return false; at[n][0] = u; if (Math.hypot(Math.abs(u - c) + hw, Math.abs(v - c) + hh) > c - 2 * k || ban.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) return false; ban.push(b); return true; });
      if (n === undefined) continue; side[i.id] = n; g.lineWidth = px * .3; g.strokeStyle = 'rgba(8,18,44,.92)'; g.strokeText(t, ...at[n]); g.fillStyle = '#FFF3D0'; g.fillText(t, ...at[n]); names.push(t); break; }
    }
  }
  function draw(p, go) {
    const n = cv.width, c = n / 2, s = c / R, k = n / 176; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#163A6B'; g.fillRect(0, 0, n, n); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    for (const b of base.values()) { const x = c + (b.x0 - p.x) * s, y = c + (b.z0 - p.z) * s, w = b.size * s; if (x < n && y < n && x + w > 0 && y + w > 0) g.drawImage(b.c, x, y, w, w); }
    const X = (x) => c + (x - p.x) * s, Y = (z) => c + (z - p.z) * s;
    if (go) { g.lineJoin = g.lineCap = 'round'; for (const [col, w] of [['rgba(20,32,60,.75)', 5.4], ['#FFCF6B', 2.8]]) { g.strokeStyle = col; g.lineWidth = w * k; g.beginPath(); g.moveTo(c, c); for (const q of go) g.lineTo(X(q[0]), Y(q[1])); g.stroke(); } const e = go[go.length - 1]; g.save(); g.translate(X(e[0]), Y(e[1])); g.fillStyle = '#FFE7A8'; g.strokeStyle = '#3B2606'; g.lineWidth = 1.4 * k; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = (i % 2 ? 2.4 : 7) * k; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } g.closePath(); g.fill(); g.stroke(); g.restore(); }
    const r0 = 9.5 * k, ban = [[c - 13 * k, c - 13 * k, c + 13 * k, c + 13 * k], [c - 13 * k, 0, c + 13 * k, 24 * k]]; PZ.forEach(([x, z], i) => { const im = seals[i], a = X(x), b = Y(z); if (im && im.complete && im.naturalWidth && Math.hypot(a - c, b - c) < c - r0 * .9 && Math.hypot(a - c, b - 13 * k) > 17 * k) { g.drawImage(im, a - r0, b - r0, r0 * 2, r0 * 2); ban.push([a - r0, b - r0, a + r0, b + r0]); } });
    name(p, X, Y, s, c, k, ban);
    g.save(); g.translate(c, c); g.rotate(-p.yaw); const f = g.createRadialGradient(0, 0, 0, 0, 0, 46 * k); f.addColorStop(0, 'rgba(255,244,214,.62)'); f.addColorStop(1, 'rgba(255,244,214,0)'); g.fillStyle = f; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 46 * k, -Math.PI / 2 - .58, -Math.PI / 2 + .58); g.closePath(); g.fill();
    g.shadowColor = 'rgba(4,10,28,.8)'; g.shadowBlur = 5 * k; g.fillStyle = '#E2432F'; g.strokeStyle = '#FFF8E6'; g.lineWidth = 2 * k; g.lineJoin = 'round'; g.beginPath(); g.moveTo(0, -11 * k); g.lineTo(7.6 * k, 8.6 * k); g.lineTo(0, 4.6 * k); g.lineTo(-7.6 * k, 8.6 * k); g.closePath(); g.stroke(); g.shadowBlur = 0; g.fill(); g.restore();
  }
  function tick(t) {
    requestAnimationFrame(tick); const U0 = window.__ui; if (t - tD < 30 || !G || !U0 || D.hidden || dlg.open || ['clean', 'gallery', 'booting'].some((c) => B.classList.contains(c))) return; const dt = Math.min(.2, (t - tD) / 1000); tD = t;
    const p = U0.pose(); if (!p.on) { p.x = p.tx; p.z = p.tz; p.fly = true; p.h = 400; } const n = Math.round(cv.clientWidth * Math.min(3, devicePixelRatio || 1)); if (!n) return; if (cv.width !== n) { cv.width = cv.height = n; sig = ''; }
    const to = auto(p) * zf; R = R ? R + (to - R) * (1 - Math.exp(-dt * 3.2)) : to; if (Math.abs(to - R) < R * .002) R = to; fine(p);
    const q = window.__go && window.__go.on ? window.__go.probe() : null, go = q && q.left && q.left.length ? q.left : null, k = [p.x.toFixed(1), p.z.toFixed(1), p.yaw.toFixed(2), R.toFixed(1), go ? go.length : ''].join(); if (k !== sig) { sig = k; draw(p, go); }
    if (t - tX > 200) { tX = t; const e = $('#xy'), v = `${Math.round(p.x)}, ${Math.round(p.z)}`; if (e.textContent !== v) e.textContent = v; }
  }
  el.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); API.zoom(e.deltaY < 0 ? .5 : -.5); }, { passive: false });
  const API = { init, start() { init(); requestAnimationFrame(tick); }, zoom(d) { zf = Math.max(.3, Math.min(4, zf * Math.pow(1.5, -d))); try { localStorage.setItem('f61mz', zf.toFixed(2)); } catch (e) { /* 同上 */ } }, probe: () => ({ R: +R.toFixed(1), zf, sheets: [...base.keys()], n: cv.width, names: [...names] }) };
  return API;
})();
window.__mini = MINI.probe;   // 检查用

// ───────── 地名牌要让开的地方（只有 ?view= 指定的鸟瞰画面才有地名牌）─────────
let boxC = [], boxT = 0; window.__uiBoxes = () => { const n = performance.now(); if (n - boxT > 700) { boxT = n; boxC = ['#mini', '#bar', '#dock', '#heroBar', '#scale'].map((s) => $(s)).filter(Boolean).map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => ({ x0: r.left - 8, x1: r.right + 8, y0: r.top - 8, y1: r.bottom + 8 })); } return boxC.slice(); };

function rebuild() { size(); if (S.open in FRAME) sideFrame($(BOX[S.open]), FRAME[S.open]); if (S.open === 'about') drawAbout(); if (!gal.hidden) sideFrame($('#galPane')); if (dlg.open) { mapWall(); if (window.__ui) window.__ui.mapApply(); } boxT = 0; }
buildStatic(); paintBar(); setTime(S.time); addEventListener('resize', rebuild);
{ const pre = () => { import('./files.js').then((m) => m.skin.then(() => { new Image().src = m.pic('ui_thumbs'); })).catch(() => { }); };   // 开好以后再悄悄把图鉴的小图载回来，第一次开就不用等
  // 一打开＝在湖上飞（2026-12-25）：先打出这一层的名字，再出现怎么操作
  const hello = () => { if (!window.__ui.start || Q.get('nolabels')) return; AREA.hush = performance.now() + 6000; setTimeout(() => { if (busy() && S.open) return; bigName(T('第 061 層', 'Floor 061'), T('賽爾姆堡', 'Selmburg'), T('湖中央的城堡城市', 'The castle city on the lake'), 3600); setTimeout(showHelp, 3900); }, 700); };
  const ready = () => { B.classList.remove('booting'); dress(); far(); rebuild(); MINI.start(); wake(); hello(); setTimeout(pre, 1500); setTimeout(() => import('./sound.js').then(() => { if (window.__snd) { window.__snd.sub(paintSound); paintSound(); } }).catch((e) => console.warn('声音没载到（画面不受影响）', e)), 500); if (Q.get('nolabels')) $('#scrim').style.visibility = 'hidden'; };
  if ($('#boot') && !Q.has('shell')) { B.classList.add('booting'); window.addEventListener('f61ready', ready, { once: true }); } else window.addEventListener('f61ready', ready, { once: true }); addEventListener('load', () => setTimeout(MINI.init, 0), { once: true }); }
window.__uiKit = { T, K, EN, sideFrame, label };   // 拍照模式的面板用同一套
window.__uiTest = { open, close, S, bigName, wake };   // 检查用
})();
