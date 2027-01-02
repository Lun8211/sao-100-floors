// 擋在鏡頭與主角之間的東西變透：用共用模組 docs/shared/camera/see-through.js，這裡只有本層選用的範圍。
import { createSeeThrough } from '../../shared/camera/see-through.js';

// 柱、燈、攤位、近處樹木：和第 24 層相同的細視線
const props = createSeeThrough();
// 石窟與石廳的牆：整片岩壁擋住時要開比較大的洞；地板和牆是同一個網格，所以只開高過腳底 0.4 公尺的部分
const walls = createSeeThrough({ tubeBase: 2.2, tubeGrow: 0, tubeSoft: 0.05, squashY: 1, alongEnd: 0.9, above: 0.4 });

// 圓廳的水晶、柱子與旗幟：除了主角，也讓出看出手的頭的視線（fight-view.js）
const hall = createSeeThrough({ tubeBase: 0.4, tubeGrow: 0.7, second: true, secondBase: 0.5, secondGrow: 4.2 });

// 流水迴廊的拱柱與矮欄：主角常貼著它站，洞開到他身邊；腳底 0.4 公尺以下（橋面與欄腳）照留
const arches = createSeeThrough({ above: 0.4, alongEnd: 0.985 });

export const thinArch = (material) => arches.patch(material);
export const thinHall = (material) => hall.patch(material);
export const thinProp = (material) => props.patch(material);
export const thinWall = (material) => walls.patch(material);
/** feet：主角腳底的世界座標；indoors：在岩洞、機關房或石廳；on：合照時關閉；foe：首領戰要看見的頭 */
export function updateSight(feet, dt, { indoors, on = true, foe = null }) { props.update(feet, dt, on); arches.update(feet, dt, on); walls.update(feet, dt, on && indoors); if (indoors) hall.update(feet, dt, on, foe); }
