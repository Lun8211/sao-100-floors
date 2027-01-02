import { biomes, habitatIds } from './habitats.js';
import { step, gate, tower, point } from './layout.js';
import { height } from './wild.js';
import { lane } from './city2-plan.js';
export const views = [];
function view(id, name_zh, name_en, a, d, x, y, l, z, h, fov, dusk = false) {
  views.push({ id, name_zh, name_en, eye: point(a, d, x, y), target: point(a, l, z, h), fov, dusk });
}
view('M01', '全層地圖', 'Floor atlas', 0, -1, 0, 8900, 0, 0, 0, 47);
view('M02', '五梭城', 'Five-Shuttle City', 0, -295, 0, 2680, 0, 0, 0, 48);
view('M03', '鏡堤與孤塔', 'Mirror Sea', step, 1570, 1400, 2230, 1565, 0, 0, 44);
view('C01', '轉移門廣場', 'Transfer Plaza', 0, -11.51, 0, 1.672, 0, 0, 0.575, 47.8);
view('C02', '木門製輪院', 'Wheelwright Yard', step * 2, gate - 32, 0, 1.83, gate, -0.41, 2.19, 60.4);
view('S01', '望塔街', 'Tower Avenue', step, 118.32, 0, 1.91, 1450, 0, 12, 70.2);
view('S02', '水門與曬索棚', 'Water Gate', step, gate + 2.555, 0, 1.52, tower, 0, 1.52, 97);
for (const [id, zh, en] of [
  ['S03', '五紋銅門', 'Five Seals'],
  ['S04', '暮色孤塔', 'Twilight Spire'],
  ['S05', '塔門開啟', 'Open Gate'],
]) {
  if (id === 'S04') view(id, zh, en, step, tower - 390, 0, 7.9, tower, 0, 7.9, 79.4, true);
  else view(id, zh, en, step, tower - 145, 0, 14.8, tower - 64, 0, 14.8, 51.4);
}
view(
  'S06',
  '暮色望塔街',
  'Avenue at dusk',
  step,
  gate - 7.3,
  0,
  9.47,
  gate - 82.3,
  0,
  -2.21,
  31.8,
  true,
);
function flowers(i, id, zh, en) {
  const x = [2.25, -1.77, 85 * Math.sin(1220 * 0.009) + 6.03, 3.99, 0.44][i],
    r = i === 2 ? 1220 : 1146;
  const y = height(i, true, x, r);
  view(
    id,
    zh,
    en,
    step * (i + 0.5),
    r,
    x,
    y + (i === 2 ? 1.67 : i === 1 ? 1.83 : i === 0 ? 2.02 : 1.83),
    r + 25,
    x + [0.85, -3.85, -6, 3.8, 5][i],
    y - (i === 2 ? 6.6 : i === 3 ? 5.63 : 4.92),
    i === 2 ? 66 : i === 4 ? 85 : i === 3 ? 82 : i === 0 ? 94 : 89,
  );
}
flowers(0, 'F01', '淺藍花海', 'Sky-blue meadow');
view('F02', '金 · 鳴鉚嶺', 'Rivet Ridge', 0, 962, 0, 89, 1280, -12, 39, 71);
view(
  'F03',
  '木 · 軸木林',
  'Axlewood',
  step * 2,
  949,
  19,
  height(2, false, 19, 949) + 2.1,
  974,
  25,
  16,
  74,
);
view('F04', '火 · 鳴汽谷', 'Steam Valley', step * 3, 1040, 13, 16, 1190, -11, -21, 72);
view('F05', '土 · 階硯臺', 'Inkstone Terraces', step * 4, 1075, 18, 109, 1340, -80, 32, 60);
flowers(1, 'F06', '淺紫花海', 'Lilac meadow');
flowers(2, 'F07', '淺白花谷', 'Ivory valley');
flowers(3, 'F08', '淺橙花海', 'Apricot meadow');
flowers(4, 'F09', '粉色花海', 'Rose meadow');
// 五條大街的漫步起點。望塔街前段屬於廣場機位，從第二段開始。
for (const [i, zh, en, r, x] of [
  [0, '金街 · 鎏金大道', 'Ore Street · Gilded Mile', 176, 6.4],
  [1, '水街 · 紫藤水渠', 'Sea Street · Wisteria Rill', 377, 6.2],
  [2, '木街 · 櫻與椴', 'Grove Street · Blossom Walk', 176, -6.4],
  [3, '火街 · 紅葉燈道', 'Forge Street · Lantern Row', 176, 6.4],
  [4, '土街 · 杏花陶坊', 'Earth Street · Apricot Kilns', 176, -6.4],
])
  view('A0' + (i + 1), zh, en, i * step, r, x, 2.25, r + 120, -x * 0.42, 6.4, 63);
view('T01', '雙梯與三橋', 'Twin helices', step, tower - 125, 0, 49.2, tower, 0, 49.2, 48.6);
view('T02', '塔頂圓廳', 'Crown Hall', step, tower - 34, -7, 290.4, tower + 14, 1.5, 292.6, 66);
view('T03', '通往第 44 層', 'Ascent to Floor 44', step, tower + 14, 6, 287.4, tower + 46, 0, 293, 62);
view('E01', '鋼構外緣', 'Outer trusses', step * 4.5, 2903.3, 0, 3.1, 2901, -23, -4.5, 64, true);
for (const [i, [zh, en, , , y]] of biomes.entries()) {
  const water = i === 1;
  view(
    habitatIds[i],
    zh,
    en,
    i * step,
    tower - (water ? 143 : i === 2 ? 16 : 19),
    water ? 14 : i === 2 ? 0 : 1.42,
    y + (water ? 8.3 : i === 2 ? 3.47 : 5.24),
    tower - (water ? 102 : 0),
    0,
    y + (water ? 1.8 : 0.72),
    water ? 56 : 68,
  );
}
// 街道是彎的，這幾個機位照街心線重新站。
for (const v of views) {
  const i = +v.id[2] - 1;
  if (v.id[0] === 'A') Object.assign(v, { eye: point(i * step, 92, lane(i, 92), 1.9), target: point(i * step, 190, lane(i, 190), 5.2) });
  // 木門旁的製輪院：大木輪、工棚，後面是紫藤。
  if (v.id === 'C02') Object.assign(v, { eye: [521, 2.3, 700], target: [496, 7, 696], fov: 58, dusk: false });
  // 從水門的城樓回頭看：花海、水街和整棵大樹。
  if (v.id === 'S06') Object.assign(v, { eye: point(step, 640, lane(1, 640), 8), target: point(step, 0, 0, 130), fov: 52, dusk: true });
  if (v.id === 'S01') Object.assign(v, { eye: point(step, 60, 0, 1.9), target: point(step, 1450, 0, 60), fov: 58, dusk: true });
  // 站在轉移門後二十四公尺，孤塔剛好嵌在門裡。日暮時花瓣透光，進場用這個時段。
  if (v.id === 'C01') Object.assign(v, { eye: point(step, -24, 0, 2), target: point(step, 60, 0, 15), fov: 64, dusk: true });
}
