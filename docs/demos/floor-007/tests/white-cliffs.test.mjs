// 西南岸白堊崖：崖頂可達、崖面陡到擋下攀爬、崖腳入海，且不影響鹽田與古堡的既有高度。
import { WHITE_CLIFFS, cliffInfo, cliffLand } from '../white-cliffs.js';
import { siteLand } from '../map-sites.js';

let failed = 0; const check = (n, ok, d = '') => { if (!ok) failed++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${n} ${d}`); };
const at = (x, z, base = 2) => cliffLand(x, z, base);

// 最高段（x=-132）：崖頂邊高、崖面 6m 內落差超過可走坡度上限（WALK.maxGrade=1.2）
check('崖頂邊高度', at(-132, 121) > 26, at(-132, 121).toFixed(1));
check('崖面陡到擋下', (at(-132, 121) - at(-132, 127)) / 6 > 1.2, ((at(-132, 121) - at(-132, 127)) / 6).toFixed(2));
check('崖腳近海平面', Math.abs(at(-132, 128) - WHITE_CLIFFS.shoreY) < 0.3, at(-132, 128).toFixed(2));
check('崖外海床', at(-132, 145) < -1.5, at(-132, 145).toFixed(2));
// 北坡可走上崖頂：平均坡度低於上限
check('北坡可走', (at(-132, 121) - at(-132, 70)) / 51 < 1.2, ((at(-132, 121) - at(-132, 70)) / 51).toFixed(2));
// 西溪缺口崖高明顯低於兩側
check('西溪缺口', cliffInfo(-110, 124).top < cliffInfo(-132, 122).top - 8, cliffInfo(-110, 124).top.toFixed(1));
// 燈塔站在崖頂草帽上（海側法線北側）
check('燈塔在崖頂側', cliffInfo(WHITE_CLIFFS.lighthouse.x, WHITE_CLIFFS.lighthouse.z).s < -4);
// 不影響既有地標：鹽田與古堡高度由 siteLand 原路徑決定，白崖不介入
check('鹽田不受影響', Math.abs(siteLand(-60, 104, 2) - 0.42) < 0.6, siteLand(-60, 104, 2).toFixed(2));
check('古堡不受影響', Math.abs(siteLand(0, 115.5, 2) - 1.7) < 0.6, siteLand(0, 115.5, 2).toFixed(2));
// 崖線全段在主島面片內（x≥-180），走路網格查得到
check('崖線在面片內', WHITE_CLIFFS.line.every(([x, z]) => x >= -180 && z <= 180));

console.log(failed ? `${failed} FAIL` : 'ALL OK');
process.exit(failed ? 1 : 0);
