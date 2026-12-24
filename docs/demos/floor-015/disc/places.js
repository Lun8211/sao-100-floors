// 外圈地點的地圖說明。座標與名稱來自 data/meta.json；這裡只放玩家會讀到的文字、安全圈與地圖色。
// ai_assisted: true
/** 四個主場景：arrive 是世界座標 [x, y, z, 面向的 x, 面向的 z] */
export const SCENE_PLACES = {
  market: { name: '索爾特崖外港市集', type: 'market', r: 78, arrive: [448, 22.5, -713.2, 440, -731], safe: true, note: '懸崖木棧上的鹽市，商船隨潮進出，十八公尺的潮痕全刻在樁上' },
  plaza: { name: '布萊恩港噴泉圓環', type: 'plaza', r: 60, arrive: [-387, 32, -694, -400, -705], safe: true, note: '懸索塔腳下的石造圓環，四方道路在噴泉邊交會' },
  saltworks: { name: '白殼階梯鹽場', type: 'salt', r: 92, arrive: [-347, 26.3, -1386, -372, -1404], safe: false, note: '峽谷底的階梯鹽池，滿潮前三響鐘必須收工上崖' },
  cave: { name: '錨石站鹽晶窟市', type: 'cave', r: 66, arrive: [586, 22, -2317.6, 584.6, -2292], safe: true, note: '崖內的琥珀色鹽窟，補給商與攻略組在岩柱間交易' }
};
export const PLACE_TEXT = {
  whitefold: [1, '白褶牧場的羊群踏著鹽霜吃草，羊毛專供港口織防潮大衣'],
  oatrow: [1, '迎風的燕麥丘，麥垛壓著舊漁網，免得被海風掀走'],
  ebbchapel: [1, '退潮時才敲鐘的禮拜堂，替沒回來的人留一盞燈'],
  charcoal: [0, '燒炭人守著土窯，回火用的硬木炭都從這裡下山'],
  oldsluice: [0, '比港口更古老的水閘，齒輪停在某一次漲潮的刻度上'],
  windrow: [1, '一排磨坊沿坡而立，風葉轉速是漁民看天氣的指標'],
  bellstones: [0, '環形巨石會隨潮聲共鳴，低音越沉，潮水越近'],
  northpass: [0, '北隘的瞭望塔，看得見迷宮塔頂的烽火'],
  shepherd: [1, '最高處的牧羊人小屋，爐火整夜不熄，給迷路的人指路'],
  basaltpit: [0, '玄武岩柱就地開採，海門與防波堤都用這裡的石頭'],
  ropewalk: [1, '兩百步長的製繩廊，懸索渡口的麻芯繩在此絞成'],
  fenstilt: [1, '霧沼上的高腳村，村民划船串門，門檻刻著歷年潮高'],
  reedhut: [1, '割蘆人的小屋，屋頂與籃子都用同一片蘆葦蕩'],
  quenchyard: [0, '廢棄的沉鐵匠舍，淬火池裡還泡著沒取走的劍胚'],
  orchard: [1, '矮牆擋風的果園，蘋果帶一點鹽味，是港口最好的餡料'],
  apiary: [1, '石楠坡上的草編蜂箱，蜂蜜和燻魚一起賣'],
  swbeacon: [1, '西南岬的燈火，與東南大燈塔對望，夾出入海航道'],
  herring: [1, '鯡魚灣的晾魚架排到水邊，煙燻屋日夜冒煙，岸邊可以垂釣'],
  tidegraves: [0, '來不及上崖的人葬在這裡，墓碑一律朝向石龕'],
  rivetpost: [0, '攻略組用鉚接鐵板搭起的哨所，盯著峽谷東側的路'],
  southgate: [0, '南海門要塞鎖住出海口，鐵閘落下時整座峽谷都聽得見'],
  selight: [1, '全層最亮的燈塔，鏡室用整塊鹽晶磨成'],
  pinevale: [1, '高地松林裡的聚落，做船桅也做搖籃'],
  sawmill: [1, '水輪帶動大鋸，圓木順溪而下，在這裡變成棧板'],
  hunters: [0, '獵人營地，鞣皮架旁掛著索翼鶚的飛羽'],
  saltinn: [1, '鹽道中點的驛站，樓下歇驢，樓上歇人'],
  terracefarm: [1, '石砌梯田把山坡切成一階一階，靠引水道灌溉'],
  barrow: [0, '第一批來峽谷定居的人長眠在草丘下，石門朝向日出'],
  gullcliff: [0, '海鳥崖上萬鳥築巢，漲潮前牠們會先飛走'],
  eastmill: [1, '東風磨坊替半個東岸磨麥，也替鹽工磨粗鹽'],
  pineshrine: [0, '松枝拱門下的小祠，風鈴只在西風起時作響'],
  cliffwalk: [0, '斷崖棧道的起點，往北的人在此檢查扣環與繩索'],
  saltmine: [0, '鹽岩礦口的晶簇會自己發光，礦工靠它省下燈油'],
  vanguard: [0, '攻略組的前進營，帳篷分成 DKB 與 ALS 兩邊，中間共用一張地圖'],
  lakewatch: [0, '迷宮湖的觀測所，每天記錄閘塔水位'],
  labferry: [0, '前往迷宮的最後一個渡頭，船夫只收去程的錢'],
  eastfold: [1, '東崖牧場養挽馬，懸索停運時全靠牠們拖貨'],
  beaconhill: [0, '烽火一燃，錨石站在三分鐘內就會關門'],
  tidegauge: [1, '峽谷裡最老的量潮站，銅尺每年都要往上多刻一格'],
  westlookout: [1, '西岸懸索塔，吊籠越過峽谷的第一個支點'],
  southfarm: [1, '南崖農莊的甘藍長在背風牆後，冬天也有收成'],
  cloudfarm: [1, '雲腳農莊海拔最高，清晨的雲就停在田埂上'],
  driftcamp: [0, '漂木搭的營地，撿潮人把船殼翻過來當屋頂'],
  saltersrow: [1, '鹽工一家一戶緊挨著蓋，門口堆的都是鹽包'],
  rimfold: [1, '崖緣牧場的羊繫著鈴，鈴聲斷了就是有人掉下去'],
  windgap: [1, '風口磨坊的帆布一年要換三次，舊帆改成帳篷'],
  cragshrine: [0, '懸在崖邊的小祠，出谷的人會在這裡回頭看一眼'],
  eastrim: [0, '東岸瞭望台正對鹽田，漲潮時負責打旗號'],
  ambermine: [0, '琥珀鹽坑挖出的鹽帶蜜色，傳說是古代海水的顏色']
};
/** 地圖圖例色 */
export const TYPE_COLOR = { farm: '#d9c27a', chapel: '#d6d3ea', charcoal: '#a59282', ruins: '#b9a5d8', windmill: '#f0dc9a', stones: '#b9a5d8', tower: '#e6b48a', shepherd: '#d9c27a', quarry: '#a9b0b8', workshop: '#e6b48a', stilts: '#8fd3c4', reedhut: '#8fd3c4', orchard: '#b9d98a', apiary: '#f0dc9a', lighthouse: '#ffd58a', fishing: '#8cc8ea', graves: '#c9c9d6', camp: '#e6b48a', fort: '#e58f7e', hamlet: '#f0dc9a', sawmill: '#e6b48a', inn: '#ffd58a', barrow: '#b9a5d8', lookout: '#8cc8ea', shrine: '#d6d3ea', mine: '#ffb978', warcamp: '#e58f7e', dock: '#8cc8ea', beacon: '#ffb978', tidestation: '#8cc8ea', cable: '#8cc8ea', market: '#ffd58a', plaza: '#ffd58a', salt: '#f4f1ea', cave: '#ffb978' };
/** 抵達時鏡頭要對準的專屬模型；沒列出的地點自動挑最大的一座 */
export const HERO = { southgate: 's_seagate', ambermine: 's_amberpit' };
/** 必須從正面看才認得出來的地點：正面朝向的加權 */
/** 主角建在平台上的地點：抵達點可以落在棧道上 */
export const DECKED = new Set(['fenstilt']);
export const FRONT = { southgate: 2.6, saltmine: 1.2, sawmill: 1.0, ebbchapel: 1.6, vanguard: 1.0 };
