// zone-art.js — 戶外分區的藝術資料（floor-007）：色彩清單、材質、情緒詞、功能定位、判準。純資料，無 Three 依賴。
// 用法：新增的佈景（庭院、路牌、街道低模）只從這裡取色；既有建物不重畫，只換點綴。
// 飽和規則：環境色低飽和（ENV_MAX_SAT 以下），只有「情報物件」可以高飽和，玩家一眼先看到能讀的東西。
export const ENV_MAX_SAT = .46;

/** palette 依用量由多到少；info 為情報物件專用色；criteria 為看圖就能判斷的句子。 */
export const ZONE_ART = Object.freeze({
  volupta: { name: 'Volupta', role: '賭城門面：把人帶到賭場正門', mood: ['華貴', '克制', '微醺'], materials: ['拋光大理石', '黑石', '絨布', '古金'],
    palette: { ivory: 0xe9e3d6, black: 0x24232a, wine: 0x7a1f2b, gold: 0xc9a562 }, info: 0xf0b93a,
    criteria: ['建物維持白大理石，黑金酒紅只出現在地毯、旗、雨棚', '從出生街往北看，酒紅中軸一路指向賭場正門'] },
  southshore: { name: 'Volupta 南岸港區', role: '卸貨、魚市、工作的碼頭', mood: ['勞動', '日曬', '鹽味'], materials: ['砂岩', '帆布', '粗麻', '舊木'],
    palette: { sand: 0xd3bd8c, canvas: 0xcfa75a, pale: 0xece2c8, wood: 0x7a6248 }, info: 0xe8a21f,
    criteria: ['攤棚讀成帆布黃與米白相間，不再有鈷藍', '與城區的黑金酒紅分得開'] },
  lectio: { name: 'Lectio', role: '商業大都市與行政巨構', mood: ['明亮', '甜', '有秩序'], materials: ['粉彩灰泥', '珍珠白', '香檳金'],
    palette: { pearl: 0xe9e2d2, sand: 0xcdbf9f, slate: 0x6f7f92, brass: 0xb59a68 }, info: 0x2f7fd0,
    criteria: ['馬卡龍洛可可立面不改', '行政庭院用石色退後，不和粉彩搶'] },
  hilltown: { name: '港區山城', role: '要塞與軍港', mood: ['堅固', '警戒', '海風'], materials: ['馬爾他石', '鐵', '帆索'],
    palette: { stone: 0xc3beb0, base: 0x96938a, iron: 0x3b3f44, rope: 0xa08a62 }, info: 0xc22a36,
    criteria: ['石色為主，深紅只在旗與信號', '遠看是一座石頭要塞，不是彩色小鎮'] },
  verdian: { name: 'Verdian 驛站', role: '草原上的歇腳與補給', mood: ['開闊', '乾草香', '慢'], materials: ['乾砌石', '乾草', '橄欖木'],
    palette: { fieldstone: 0xb9b09a, straw: 0xc2ab74, olive: 0x7f8c62, wood: 0x7a6248 }, info: 0xd9892b,
    criteria: ['矮牆不擋草原視線', '一棵橄欖樹就是集合點'] },
  tribula: { name: 'Tribula', role: '非安全區的草藥村', mood: ['安靜', '潮濕', '不安'], materials: ['剝落灰泥', '藤蔓', '陶盆', '木架'],
    palette: { plaster: 0xcfc6b2, moss: 0x68785a, wood: 0x63503c, herb: 0x7d7690 }, info: 0xd8c23a,
    criteria: ['植物佔庭院視覺一半以上', '只有佈告牌是亮色'] },
  treepalace: { name: '樹宮', role: '未拍板', status: 'pending', mood: [], materials: [], palette: {}, info: null, criteria: ['只留地，不建'] },
});

/** sRGB 飽和度（HSV），測試用來把關環境色。 */
export function saturation(hex) { const c = [hex >> 16 & 255, hex >> 8 & 255, hex & 255], hi = Math.max(...c); return hi ? (hi - Math.min(...c)) / hi : 0; }
/** 點綴色：允許超過環境上限，但每區最多一種。 */
export const ACCENTS = Object.freeze({ volupta: 'wine', southshore: 'canvas' });
