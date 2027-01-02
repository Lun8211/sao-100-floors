// 外圈的人物與支線劇本（純資料，不依賴 three，任務日誌與測試也會讀）。
// 時間點沿用本層設定：2023 年春，DKB 與 ALS 聯合攻略；無魔法、無弓箭；鐘聲 45／20／5 分。
// ai_assisted: true；human_reviewed: false
/** 每個地點一位有名字的居民：[名字, 身分, 外觀, 開場白, 路人閒談 ×2] */
export const FOLK = {
  market: ['奧黛莉', '外港秤量官', 'matron', '「在這裡，秤比劍重要。劍砍錯一次，秤騙人一輩子。」', ['樁子上那條白線？去年滿潮的高度。今年已經蓋過去了。', '買鹽要看結晶邊角，圓的都是泡過水的。']],
  plaza: ['小皮普', '噴泉邊的孩子', 'child', '「噓——硬幣丟下去的時候不能說出來，說出來就不算了。」', ['四條路都從這裡出發，迷路了就聽水聲走回來。', '懸索站的旗子要是紅的，就先去喝一杯再說。']],
  saltworks: ['芙蕾雅', '白殼鹽場領班', 'crowd_f2', '「第一響收耙，第二響收鹽，第三響還在池子裡的，我會親自去罵他。」', ['鹽要在低潮的四小時裡刮完，手慢的人只能刮到海水。', '池埂別踩中間，中間是空的。']],
  cave: ['羅恩', '鹽晶窟掌燈人', 'elder', '「窟裡的晶柱會呼吸。亮一點是漲潮，暗一點是退潮，比鐘還早半刻。」', ['攻略組在這裡買的不是藥水，是回得去的把握。', '頂上那根最大的晶柱，沒有人敢敲。']],
  whitefold: ['葛蕾塔', '白褶牧場主', 'matron', '「羊比鐘還準。牠們一往石牆擠，你就該往崖上走。」', ['剪毛季要到了，大衣訂單排到第八層的商隊去了。', '白羊身上那層不是霜，是鹽。']],
  oatrow: ['漢諾', '燕麥丘老農', 'crowd_m1', '「麥子怕風、怕鹽、怕鳥。人比較麻煩，怕麥子不夠。」', ['麥垛上壓漁網，是我爺爺教的。', '今年的麥稈特別短，風太大了。']],
  ebbchapel: ['阿洛伊斯', '退潮禮拜堂守燈人', 'elder', '「我不替人禱告，我只替沒回來的人留燈。燈亮著，路就還在。」', ['退潮時這裡的鐘只敲一下。', '燈座底下刻的是名字，別踩上去。']],
  charcoal: ['布魯諾', '燒炭人', 'crowd_m2', '「火不能急。急的火燒出來的是灰，不是炭。」', ['克勞斯只收我家的炭，他說別家的炭會鬧脾氣。', '窯口冒白煙是水氣，冒青煙才算好。']],
  oldsluice: ['沃爾夫', '遺跡考察員', 'merchant', '「這道閘比港口還老。奇怪的是，它的齒輪是朝北咬的。」', ['齒輪停住的那一格，剛好是十八公尺。', '別轉那支把手，沒有人知道它還連著什麼。']],
  windrow: ['艾蜜莉', '風車坡磨坊主', 'crowd_f1', '「風車轉得慢，漁船就別出海；轉得快，更別出海。」', ['磨盤一年要重新鑿一次紋。', '風葉的影子掃過路面時，記得低頭。']],
  bellstones: ['埃吉爾', '石陣守夜人', 'elder', '「把手貼上去。冷的是石頭，抖的是海。」', ['最矮的那塊聲音最低，別小看它。', '晚上這裡會自己哼歌。']],
  northpass: ['希格', '北隘哨長', 'gateguard', '「從這裡看得見迷宮塔。看得見，不代表走得到。」', ['烽火盆每四小時添一次炭。', '往北的隊伍，出發前都要報人數。']],
  shepherd: ['老尤恩', '最高處的牧羊人', 'elder', '「爐火不熄，門不上鎖。山上只有這兩條規矩。」', ['雲從腳下過的時候，別急著下山。', '羊鈴的聲音能傳兩公里。']],
  basaltpit: ['卡斯柏', '採石場工頭', 'crowd_m2', '「玄武岩自己會裂成柱子，我們只是請它換個地方站。」', ['踏車吊機要四個人一起走，步伐錯了石頭會笑你。', '海門用了三千根，每一根我都記得。']],
  ropewalk: ['蘿莎', '製繩坊女工頭', 'crowd_f1', '「一根繩子兩百步。中間要是有人打噴嚏，就重來。」', ['懸索的麻芯是這裡絞的，鋼絲才是瑪爾塔的事。', '焦油味洗不掉，習慣就好。']],
  fenstilt: ['托爾本', '霧沼老船夫', 'fisher', '「門檻上的刻痕一年高過一年。沼澤不會說謊，它只是慢慢說。」', ['霧濃的時候跟著鴨子走。', '高腳是新接的，舊的那截在水底下。']],
  reedhut: ['席爾維', '割蘆人', 'herbalist', '「蘆葦割了會長，屋頂漏了會補。日子就是這樣。」', ['蘆葦要在開花前割。', '籃子編得密，可以拿來裝水。']],
  quenchyard: ['希爾德', '沉鐵匠舍的接手人', 'smith', '「池子裡還泡著別人的劍。我不敢撈，也不敢走。」', ['爐子是冷的，池子卻不結冰。', '沉鐵敲起來像鐘。']],
  orchard: ['瑪蒂爾達', '鹽風果園主人', 'matron', '「蘋果有一點鹹才好吃。甜的東西，太順了沒有意思。」', ['石牆不是防賊，是防風。', '蘋果酒要等第一場霜。']],
  apiary: ['伊芙', '蜂箱坡養蜂人', 'herbalist', '「蜜蜂不喜歡鹽，也不喜歡急的人。」', ['石楠蜜是深色的，別當成糖漿。', '草編蜂箱要面向東南。']],
  swbeacon: ['布蘭特', '西南岬守燈人', 'fisher', '「我這盞燈小，但它在對的位置。」', ['兩座燈對成一線，船就在航道上。', '霧夜要敲鐘，手會敲到麻。']],
  herring: ['英格博', '鯡魚灣的煙燻師傅', 'matron', '「一架一百二十條，我閉著眼睛都數得出來——最近老是少。」', ['煙燻要用赤楊木。', '貓？這裡沒有貓，這才奇怪。']],
  tidegraves: ['奧爾加', '潮亡者墓園看守', 'crowd_f2', '「墓碑都朝石龕。下次漲潮的時候，他們就知道該往哪跑。」', ['沒有名字的碑，我也擦。', '燈油是禮拜堂送來的。']],
  rivetpost: ['迪特', '鉚釘哨所哨兵', 'spearman', '「DKB 出鐵板，ALS 出鉚釘。敲在一起才擋得住蝦子。」', ['夜裡聽見喀喀聲，先看腳邊。', '補給車三天來一次。']],
  southgate: ['葛哈德', '南海門守備長', 'gateguard', '「鐵閘落下要九十秒。所以我們要提早九十秒害怕。」', ['閘上那兩座石像，左邊那個沒有名字。', '出海口的浪，聲音比峽谷裡重。']],
  selight: ['艾爾莎', '大燈塔鏡室管理人', 'crowd_f1', '「鏡片是整塊鹽晶磨的，每年要瘦一圈。」', ['兩百一十六階，我每天走兩趟。', '燈光能照到迷宮塔的影子。']],
  pinevale: ['拉斯穆斯', '松林村長老', 'elder', '「船桅和搖籃用同一種木頭。一個送人出去，一個等人回來。」', ['松脂的味道聞久了會想家。', '木教堂沒有用一根鐵釘。']],
  sawmill: ['尼爾斯', '鋸木場領班', 'crowd_m1', '「水有多急，鋸子就有多快。我們只負責把木頭放直。」', ['圓木順溪下來，比人走路快。', '小心鋸屑，會滑。']],
  hunters: ['薇拉', '獵人營隊長', 'ranger', '「索翼鶚撲下來之前會先安靜。安靜，就是牠的叫聲。」', ['飛羽可以拿來校準風向。', '皮要鞣三遍，少一遍就會臭。']],
  saltinn: ['貝緹娜', '鹽道驛站老闆娘', 'baker', '「樓下歇驢，樓上歇人。驢子不打呼，樓下比較安靜。」', ['從這裡到海門，一天半。', '濃湯加一撮琥珀鹽，別跟別人說。']],
  terracefarm: ['約恩', '梯田農夫', 'crowd_m2', '「我爸砌了十二階，我砌了九階。山還是比較高。」', ['引水道從鋸木場那條溪分過來的。', '石牆縫裡的草不能拔。']],
  barrow: ['芬恩', '古塚丘的看火人', 'elder', '「第一批來的人就躺在裡面。他們選這裡，因為看得見整座峽谷。」', ['石門一年只有一天照得到太陽。', '夜裡的火是給他們的。']],
  gullcliff: ['碧雅', '海鳥崖觀察員', 'ranger', '「鳥飛走之後，你還有四十五分鐘。」', ['別碰蛋。真的，別碰。', '崖上的白不是鹽，你懂的。']],
  eastmill: ['古斯塔夫', '東風磨坊主', 'crowd_m1', '「磨麥的石頭不能磨鹽，磨鹽的石頭也別想磨麥。」', ['半個東岸的麵包從這裡開始。', '風停的日子我補覺。']],
  pineshrine: ['尤莉亞', '松影祠的打掃人', 'crowd_f2', '「西風來，風鈴才響。其他的風，它不理。」', ['拱門的松枝每年換新。', '石頭上的青苔別刮掉。']],
  cliffwalk: ['馬克斯', '棧道檢查員', 'spearman', '「扣環、繩結、鞋底。三樣都看過，才准往北。」', ['木板嘎吱叫是好事，不叫的那塊才危險。', '別往下看，要看就看對面。']],
  saltmine: ['格蕾塔・霍爾姆', '鹽岩礦領班', 'crowd_f1', '「礦燈是為了找路，晶簇是為了忘記時間。」', ['發光的不要敲，敲了就不亮了。', '礦車的軌道是直的，彎的是山。']],
  vanguard: ['雷歐', '前進營書記官', 'knight', '「兩個公會、一張地圖、三種畫法。我負責別讓他們打起來。」', ['藍色帳篷是 DKB，綠色的是 ALS。', '攻城槌還差一根軸。']],
  lakewatch: ['約瑟夫', '迷宮湖觀測員', 'elder', '「閘塔的水位比峽谷早九分十五秒。這個數字，是用人命換來的。」', ['湖面沒有風也會起紋。', '記錄本寫到第七冊了。']],
  labferry: ['卡戎', '迷宮渡頭船夫', 'ferry', '「我只收去程的錢。回程？回得來的人，我請客。」', ['船底的刮痕，不是石頭刮的。', '最後一班在第二響鐘之前。']],
  eastfold: ['馬騰', '東崖牧場主', 'crowd_m2', '「懸索停駛的日子，就輪到我的馬上班。」', ['黑羊脾氣差，毛最好。', '圓石塔是以前躲海盜用的——如果真的有海盜。']],
  beaconhill: ['索菲', '烽火丘守望者', 'gateguard', '「火一亮，錨石站三分鐘關門。所以我從不玩火。」', ['火籃要保持乾的，這裡最難的就是這件事。', '從這裡看得到兩座烽火台。']],
  tidegauge: ['維克托', '量潮站抄表員', 'elder', '「銅尺一年往上多刻一格。去年，我刻了三格。」', ['水面上的木牌是給船看的，水面下的是給我看的。', '海因茨每天派人來對錶。']],
  westlookout: ['漢斯', '西岸懸索塔操作員', 'porter', '「吊籠過峽谷中央的時候會晃一下，那是主索在換氣。」', ['超重？你自己跟瑪爾塔說。', '紅旗一升，誰的面子都不給。']],
  southfarm: ['安妮卡', '南崖農莊主', 'crowd_f1', '「甘藍要長在背風牆後面。人也一樣。」', ['冬天也有收成，只有這裡。', '羊喜歡吃甘藍，羊不可以吃甘藍。']],
  cloudfarm: ['希爾妲', '雲腳農莊的收霧人', 'matron', '「網子張在風裡，一個早上能收兩桶水。雲是最老實的井。」', ['霧網要在日出前抖乾淨。', '在這裡，天氣是從下面來的。']],
  driftcamp: ['約拿', '撿潮人', 'fisher', '「海還東西的時候，從來不說是誰的。」', ['船殼翻過來就是屋頂，翻回去就是船。', '圖騰柱上的臉，每一張都是撿來的。']],
  saltersrow: ['多蘿', '鹽工聚落的管事', 'crowd_f2', '「門口堆幾包鹽，就知道那家今天有沒有笑。」', ['孩子們的第一把耙子都是短的。', '牆角那條白線不是漆。']],
  rimfold: ['莉娜', '崖緣牧場的牧羊女', 'crowd_f1', '「鈴聲斷了，就是有誰掉下去了。所以我一直在聽。」', ['羊會自己排隊過窄路，人不會。', '崖邊的草最嫩，這就是問題。']],
  windgap: ['奧斯卡', '風口磨坊主', 'crowd_m1', '「帆布一年換三次。舊的給人蓋帳篷，新的給風撕。」', ['風口的風會轉彎。', '煞車木又燒焦了，聞到沒？']],
  cragshrine: ['雅各', '懸崖小祠的修行者', 'elder', '「出谷的人都會在這裡回頭。我負責記得他們的臉。」', ['欄杆是新的，別問舊的去哪了。', '鐘不大，但峽谷會替它放大。']],
  eastrim: ['凱特琳', '東岸旗號手', 'ranger', '「兩面旗：白的是可以下去，紅的是該上來了。」', ['鹽場的人只看旗，不看天。', '手舉太久，會以為自己是旗杆。']],
  ambermine: ['多明尼克', '琥珀鹽坑的收鹽商', 'merchant', '「蜜色的鹽，一克抵一克銀。貴在哪？貴在沒有人說得出它為什麼是蜜色。」', ['挖到氣泡的鹽要留著，裡面的空氣比我們老。', '木橋別三個人一起過。']]
};

/**
 * 支線。steps 依序進行：
 *  use    在 at 地點的 f 物件旁操作 n 次（tide:'low'／'high' 要等潮位）
 *  puzzle 共用機關（kind 同 createFloor15Puzzle）
 *  talk   找 at 地點的居民，say 是對方說的話、act 是你的回應
 *  choice 最後的抉擇，opts 各自有後果；沒有 choice 的支線以最後一個 talk 結束
 */
export const DISC_QUESTS = [
  { id: 'disc_chapel_lamps', giver: 'ebbchapel', type: '人物支線', title: '沒有回來的人', en: 'The Lamp for Those Who Never Came Back',
    summary: '守燈人阿洛伊斯替三個沒從底谷回來的人各留了一盞燈。他想把名牌送到墓園，讓燈和名字待在一起。可是其中一塊名牌，對不上任何一具遺體。', ask: '「三塊名牌，三盞燈。我老了，走不到南邊的墓園。你願意替我去一趟嗎？」',
    steps: [
      { k: 'use', at: 'tidegraves', f: 'gravestone|standing_stone', n: 3, label: '放上名牌並點燈', obj: '到潮亡者墓園放上三塊名牌', say: ['「馬利・克里克。採鹽人。」燈點亮了。', '「彼得・克里克。採鹽人。」燈點亮了。', '「約拿・克里克。」這塊碑後面的土，沒有被翻動過。'] },
      { k: 'talk', at: 'tidegraves', obj: '向墓園看守奧爾加詢問第三塊碑', say: '「約拿那座是空的。繩子是從上面被割斷的，割得很整齊。……聽說南邊的漂木營地，有個撿潮人從來不肯說自己姓什麼。」', act: '去漂木營地看看' },
      { k: 'talk', at: 'driftcamp', obj: '到漂木營地找撿潮人約拿', say: '「……你帶著那塊牌子來了。繩子是我割的。三個人掛在一條繩上，它撐不住。馬利叫我割，我就割了。你要我怎麼回去見那盞燈？」', act: '收好名牌，回禮拜堂' },
      { k: 'choice', at: 'ebbchapel', obj: '回禮拜堂，決定要不要告訴阿洛伊斯', say: '「都點上了？……你的表情，像是還有話沒說。」', opts: [
        { t: '說出約拿還活著', sub: '第三盞燈熄滅，禮拜堂派人去南邊接他', flag: 'flag_f015_chapel_truth', toast: '阿洛伊斯沉默很久，親手吹熄了第三盞燈。「這是我今年最高興熄掉的一盞。」' },
        { t: '讓燈繼續亮著', sub: '替約拿守住祕密，他托你帶回一件謝禮', flag: 'flag_f015_chapel_silence', toast: '「那就讓它亮著吧。燈不在乎被等的人在哪裡。」漂木營地寄來一段磨得發亮的繩子。', mats: { osprey_tendon: 2 } }
      ] }
    ], reward: { col: 1100, exp: 260, title: '守燈人之友' } },

  { id: 'disc_lost_bells', giver: 'rimfold', type: '尋物支線', title: '崖緣的鈴聲', en: 'Three Bells Missing on the Rim',
    summary: '崖緣牧場少了三隻羊。莉娜分得出每一隻的鈴聲，只是風太大，她聽得見方向，卻不敢往崖邊再走一步。', ask: '「三個鈴聲，一個在草垛後面，一個在路邊，還有一個……很低，很遠。你幫我找好嗎？」',
    steps: [
      { k: 'use', at: 'rimfold', f: 'hay_stack|wheelbarrow|basket_apple|bucket', n: 3, label: '循著鈴聲查看', obj: '在崖緣牧場循鈴聲找到三隻羊', say: ['草垛後面探出一張嚼個不停的臉。第一隻。', '這隻把頭卡在推車裡，還一臉是你的錯。第二隻。', '第三個鈴鐺掛在石縫上，沒有羊。旁邊有一串往上走的蹄印。'] },
      { k: 'talk', at: 'shepherd', obj: '蹄印通往最高處，問問老尤恩', say: '「這小傢伙昨晚自己走進我屋裡，窩在爐邊不肯走。牠娘摔下去了吧？這隻才兩個月大。」', act: '回去告訴莉娜' },
      { k: 'choice', at: 'rimfold', obj: '回報莉娜，決定小羊的去處', say: '「牠自己爬了那麼遠的山……你覺得，牠應該回來嗎？」', opts: [
        { t: '帶小羊回牧場', sub: '莉娜替牠掛上母羊留下的鈴', flag: 'flag_f015_lamb_home', toast: '那只舊鈴聲音很低，在風裡傳得特別遠。', items: { 'item-f015-smoked-fjord-fillet': 2 } },
        { t: '讓牠留在山上', sub: '老尤恩的屋裡從此多了一個鈴聲', flag: 'flag_f015_lamb_mountain', toast: '「爐火不熄，門不上鎖。」老尤恩說，「多一隻也一樣。」', items: { 'item-f015-salt-bath-oil': 1 } }
      ] }
    ], reward: { col: 620, exp: 150 } },

  { id: 'disc_bellstones', giver: 'bellstones', type: '機關支線', title: '石頭先知道', en: 'The Stones Know First', flag: 'flag_f015_outer_bellstones_done',
    summary: '潮鐘石陣會隨潮聲共鳴。守夜人埃吉爾相信石頭比鐘樓更早知道潮水，只是沒有人願意把「石頭說的」寫進潮汐表。', ask: '「照順序敲給它聽，它就會把下一次漲潮的音高唱回來。記下來，拿去給量潮站那個頑固的老頭。」',
    steps: [
      { k: 'puzzle', at: 'bellstones', f: 'gravestone|milestone|bench', kind: 'twin_beacon', title: '潮鐘石陣（順序記憶）', label: '敲響石陣', obj: '在潮鐘石陣敲出正確的順序' },
      { k: 'use', at: 'bellstones', f: 'campfire|jar_group|notice_board', n: 1, label: '抄下石陣的共鳴音高', obj: '把共鳴的音高抄在記錄本上', say: ['六十八赫茲，尾音往上翹。和鋼柱潮穴的讀數分毫不差，而且早了整整四分鐘。'] },
      { k: 'talk', at: 'tidegauge', obj: '把記錄交給量潮站的維克托', say: '「石頭？……你等等。」老人翻出三十年前的舊冊子，手停在某一頁。「我師父也抄過同樣的數字。我一直以為是他抄錯。」', act: '請他把石陣寫進潮汐表' },
      { k: 'talk', at: 'bellstones', obj: '回石陣告訴埃吉爾', say: '「寫進去了？寫在哪一欄？……『經驗觀測』。哼。總比『傳說』好。」', act: '收下報酬', end: true }
    ], reward: { col: 900, exp: 220, mats: { sluice_gear_core: 1 } } },

  { id: 'disc_sailcloth', giver: 'windgap', type: '工坊支線', title: '風口的帆布', en: 'Canvas for the Wind Gap', flag: 'flag_f015_outer_sailcloth_done',
    summary: '風口磨坊的帆布昨晚又被撕了一片。新布在製繩坊，舊布前進營搶著要，煞車木偏偏這時候卡死。', ask: '「先幫我把風葉停住，不然誰爬上去誰倒楣。然後跑一趟製繩坊，蘿莎欠我一匹布。」',
    steps: [
      { k: 'puzzle', at: 'windgap', f: 'wheelbarrow|cart_sacks|bench', kind: 'windmill_sync', title: '風口磨坊的煞車木（時機條）', label: '扳動煞車木', obj: '看準時機扳下煞車木，停住風葉' },
      { k: 'talk', at: 'ropewalk', obj: '到製繩坊向蘿莎取帆布', say: '「奧斯卡還記得啊？布在這裡，邊我替他包了雙層。跟他說，下次別再拿『風太大』當理由，風口的風什麼時候小過？」', act: '扛起帆布' },
      { k: 'use', at: 'windgap', f: 's_windgap|cart_sacks|hay_stack', n: 1, label: '換上新帆布', obj: '回風口磨坊換上新帆布', say: ['新布吃滿風的那一刻，整座磨坊像深吸了一口氣。'] },
      { k: 'talk', at: 'vanguard', obj: '把拆下的舊帆布送到攻略組前進營', say: '「剛好補那頂漏水的帳篷。」雷歐把布翻過來，看見磨坊的記號。「DKB 和 ALS 為了這頂帳篷吵了兩天，結果是磨坊替他們解決的。」', act: '收下謝禮', end: true }
    ], reward: { col: 780, exp: 200, items: { 'item-f015-smoked-fjord-fillet': 2 } } },

  { id: 'disc_unclaimed_blade', giver: 'quenchyard', type: '鍛造支線', title: '沒有人來取的劍胚', en: 'The Blade Nobody Came For',
    summary: '沉鐵匠舍的淬火池裡泡著一把劍胚，前一位匠人留下字條：「等它的主人來。」主人沒有來，匠人也沒有再回來。希爾德接手之後，一直不敢動它。', ask: '「它泡了多久，我不敢算。要讓它醒過來，得用燒炭人的硬炭，還有最低潮時抽上來的冷鹽水。」',
    steps: [
      { k: 'talk', at: 'charcoal', obj: '向燒炭人布魯諾要一袋硬木炭', say: '「給沉鐵匠舍的？……那把劍還在？拿去，不用錢。上一位師傅最後一次來買炭，也是說要等一個人。」', act: '背起木炭' },
      { k: 'use', at: 'quenchyard', f: 'brazier|s_forge|campfire', n: 1, label: '升起爐火', obj: '用硬木炭升起匠舍的爐火', say: ['青煙散去，爐膛轉成均勻的橘色。希爾德小聲說：「它聽起來很高興。」'] },
      { k: 'use', at: 'quenchyard', f: 's_ironhulk|steel_pillar|rope_coil', n: 1, tide: 'low', label: '趁低潮撈起劍胚', obj: '等水位退到 1.7 m 以下，撈起池中的劍胚', say: ['劍胚沒有生鏽。靠近莖部的地方，刻著半個被磨掉的印記。'] },
      { k: 'choice', at: 'quenchyard', obj: '和希爾德決定劍胚的去處', say: '「主人不會來了，對吧。那……我們該拿它怎麼辦？」', opts: [
        { t: '打完它，交給攻略組', sub: '劍會走上前線，印記留在莖裡', flag: 'flag_f015_blade_forged', toast: '最後一錘落下，整間匠舍嗡嗡作響。有人會帶著它走到第十六層。', mats: { weathered_steel_ore: 3 } },
        { t: '掛回牆上，刻上「等」', sub: '希爾德決定繼續等，並把鹽浴配方抄給你', flag: 'flag_f015_blade_waiting', toast: '「等的人不來，不代表等這件事沒有意義。」希爾德把爐火留到了天亮。', items: { 'item-f015-salt-bath-oil': 3 } }
      ] }
    ], reward: { col: 1200, exp: 300 } },

  { id: 'disc_missing_herring', giver: 'herring', type: '調查支線', title: '晾架上少掉的魚', en: 'The Short Count on the Racks',
    summary: '英格博的晾架每天少七條魚。沒有腳印、沒有鱗片拖痕，連麻繩都原封不動地打著結。她懷疑學徒，學徒懷疑鬼。', ask: '「我不冤枉人。你眼睛好，去把少魚的那三架看一遍，回來告訴我到底是誰。」',
    steps: [
      { k: 'use', at: 'herring', f: 'fish_line|drying_rack', n: 3, label: '檢查晾魚架', obj: '檢查鯡魚灣的三座晾魚架', say: ['繩結完好，是從上面被抽走的。', '架頂卡著一根灰白色的長羽毛，沾著魚油。', '每一架都只少最靠海的那一排，而且只挑最肥的。'] },
      { k: 'talk', at: 'gullcliff', obj: '帶著羽毛去問海鳥崖的碧雅', say: '「這是索翼鶚的初級飛羽。……等等，一天七條？牠自己吃不了那麼多。崖上有巢，巢裡有五張嘴。」', act: '把真相帶回去' },
      { k: 'choice', at: 'herring', obj: '回報英格博，決定怎麼處理', say: '「老鷹？牠還會解繩結？……不對，牠根本沒解。這傢伙手藝比我的學徒好。」', opts: [
        { t: '每天留七條在最外面那架', sub: '鶚不再翻其他架子，還會趕走海鷗', flag: 'flag_f015_osprey_share', toast: '隔天起，海鷗再也不敢靠近鯡魚灣。英格博把七條魚記在帳上，名目是「保鏢」。', mats: { osprey_tendon: 1 } },
        { t: '替晾架加上蘆葦蓋', sub: '席爾維的蘆葦蓆正好派上用場，魚一條也不會少', flag: 'flag_f015_racks_covered', toast: '晾架蓋上了蘆葦蓆，煙燻味反而更濃。鶚改去追海裡的魚了。', items: { 'item-f015-smoked-fjord-fillet': 3 } }
      ] }
    ], reward: { col: 700, exp: 180 } },

  { id: 'disc_three_letters', giver: 'rivetpost', type: '送信支線', title: '哨所的三封家書', en: 'Three Letters from the Rivet Post', flag: 'flag_f015_outer_three_letters_done',
    summary: '迪特的哨所輪班延了三個星期。他寫好三封信，卻等不到送信的人。補給車只往北走，信要往東、往南。', ask: '「一封給我老師，一封給我姊，一封……給一個我欠她一頓飯的人。幫我送，好嗎？」',
    steps: [
      { k: 'talk', at: 'southgate', obj: '把第一封信交給南海門的葛哈德', say: '「『報告：學生還沒死。』……這小子，錯字還是一樣多。」守備長把信摺好，放進胸甲內側。', act: '前往下一站' },
      { k: 'talk', at: 'pinevale', obj: '把第二封信送到高地松林村', say: '「他姊姊上船去第十二層了。信我替她收著。」長老看著信封，「你跟他說，搖籃還留著，沒有賣。」', act: '前往下一站' },
      { k: 'talk', at: 'saltinn', obj: '把第三封信交給鹽道驛站的貝緹娜', say: '「一頓飯？他欠我四頓。」貝緹娜念完信，耳朵有點紅，轉身包了一大塊派。「拿去給他。跟他說這是第五頓。」', act: '帶著派回哨所' },
      { k: 'talk', at: 'rivetpost', obj: '回鉚釘哨所找迪特', say: '「她、她說什麼？……第五頓？」迪特抱著還溫熱的派，在崗位上站得比誰都直。', act: '收下謝禮', end: true }
    ], reward: { col: 850, exp: 200, items: { 'item-f015-smoked-fjord-fillet': 1 }, title: '風雨信使' } },

  { id: 'disc_ninety_seconds', giver: 'southgate', type: '機關支線', title: '鐵閘落下之前', en: 'Ninety Seconds Before the Gate', flag: 'flag_f015_outer_ninety_seconds_done',
    summary: '南海門的鐵閘落下需要九十秒，但昨天花了一百一十秒。葛哈德要在下一次大潮前找出多出來的二十秒。', ask: '「二十秒，夠一道浪走進來。閘道的配重燈號全亂了，你替我把它調回去。」',
    steps: [
      { k: 'use', at: 'southgate', f: 'stall_gear|curtain_link|bell_post', n: 3, label: '檢查閘鏈與信號', obj: '檢查南海門的三處閘鏈與信號', say: ['閘鏈第十七節被鹽粒咬死了。清掉，三秒。', '信號鐘的繩子被人打了蝴蝶結。解開，五秒。', '守備兵說，他們會先互相確認「真的要放嗎」。這個，十二秒。'] },
      { k: 'puzzle', at: 'southgate', f: 'notice_board|well|table_set', kind: 'ruin_valves', title: '鐵閘配重燈號（燈陣）', label: '校正配重燈號', obj: '校正鐵閘的配重燈號' },
      { k: 'talk', at: 'southgate', obj: '向葛哈德回報', say: '「九十秒整。」守備長收起沙漏，「剩下那十二秒，我自己處理。從今天起，信號一響就放，出錯算我的。」', act: '收下報酬', end: true }
    ], reward: { col: 1000, exp: 260, mats: { sluice_gear_core: 1 } } },

  { id: 'disc_amber_lens', giver: 'ambermine', type: '採集支線', title: '蜜色的海', en: 'A Sea the Colour of Honey', flag: 'flag_f015_outer_amber_lens_done',
    summary: '多明尼克收到一筆奇怪的訂單：三種不同深度的鹽晶，要能看見裡面的氣泡。下單的人，是南東大燈塔的鏡室管理人。', ask: '「坑裡的、礦口的、窟市的，各要一塊。別敲發光的那種。她說她要看的不是鹽，是裡面的空氣。」',
    steps: [
      { k: 'use', at: 'ambermine', f: 'minecart|wheelbarrow|chest', n: 1, label: '挑選琥珀鹽', obj: '在琥珀鹽坑挑一塊蜜色鹽晶', say: ['對著光看，裡面有一顆米粒大的氣泡，正慢慢往上爬。'] },
      { k: 'use', at: 'saltmine', f: 'salt_pile_big|salt_pile|wheelbarrow', n: 1, label: '挑選白鹽晶', obj: '在鹽岩礦口挑一塊帶氣泡的白鹽晶', say: ['這塊的氣泡是扁的，像被很重的東西壓過。'] },
      { k: 'talk', at: 'cave', obj: '向鹽晶窟市的羅恩要一塊窟頂落下的晶片', say: '「自己掉下來的，才可以給。」羅恩從燈座底下取出一片薄晶，「它亮了一輩子，現在輪到別人看它。」', act: '小心收好' },
      { k: 'talk', at: 'selight', obj: '把三塊鹽晶送到南東大燈塔', say: '「你看，深的氣泡小，淺的氣泡大。」艾爾莎把三片晶疊在鏡前，「這裡以前不是峽谷，是海底。整片海慢慢走掉的時候，留下了這些呼吸。」', act: '看她點亮燈室', end: true }
    ], reward: { col: 1050, exp: 260, title: '看過古海的人' } },

  { id: 'disc_beacon_chain', giver: 'beaconhill', type: '限時支線', title: '三分鐘的火', en: 'Three Minutes of Fire', flag: 'flag_f015_outer_beacon_chain_done',
    summary: '烽火一亮，錨石站必須在三分鐘內關門。索菲想知道訊號能不能真的在三分鐘內傳完三座烽火台，而不是只寫在手冊上。', ask: '「我點第一盆，你去點另外兩盆。可以用轉移點。計時從你離開這裡開始。別跟手冊客氣。」',
    steps: [
      { k: 'use', at: 'beaconhill', f: 'brazier|campfire', n: 1, label: '點燃第一盆烽火', obj: '點燃烽火丘的火籃（開始計時）', timer: true, say: ['火舌竄起，索菲翻過沙漏。「跑！」'] },
      { k: 'use', at: 'northpass', f: 'brazier', n: 1, label: '點燃第二盆烽火', obj: '點燃北隘瞭望塔的烽火', say: ['希格探頭出來：「演習？……你怎麼不早說，我已經把所有人叫起來了。」'] },
      { k: 'use', at: 'eastrim', f: 'campfire|stall_gear', n: 1, label: '點燃第三盆烽火', obj: '點燃東岸瞭望台的烽火', say: ['凱特琳升起紅旗，遠處的錨石站傳來關門的悶響。'] },
      { k: 'talk', at: 'beaconhill', obj: '回烽火丘找索菲核對時間', say: '「讓我看看沙漏……」', act: '核對時間', end: true, timed: 180 }
    ], reward: { col: 800, exp: 220 } },

  { id: 'disc_heather_honey', giver: 'apiary', type: '採集支線', title: '蜜蜂不喜歡鹽', en: 'Bees Do Not Care for Salt', flag: 'flag_f015_outer_heather_honey_done',
    summary: '鹽霧爬上了蜂箱坡，蜜蜂不肯出門。伊芙想在果園牆後面給牠們找一塊沒有鹽味的花地。', ask: '「帶三束石楠回來就好，要背風面的。還有，走路輕一點，牠們今天心情不好。」',
    steps: [
      { k: 'use', at: 'orchard', f: 'milestone|scarecrow|bench|well|bucket', n: 3, label: '採一束背風的石楠', obj: '在鹽風果園的石牆後採三束石楠', say: ['沒有鹽味，有一點蘋果味。', '花心裡已經睡著一隻熊蜂。留牠繼續睡。', '牆角的石楠最密，風繞過去了。'] },
      { k: 'talk', at: 'orchard', obj: '問瑪蒂爾達能不能借牆角放蜂箱', say: '「蜜蜂替我授粉，我替牠們擋風。這筆生意划算。」瑪蒂爾達已經開始搬木箱，「叫伊芙明天就來。」', act: '回去告訴伊芙' },
      { k: 'talk', at: 'apiary', obj: '回蜂箱坡找伊芙', say: '「牠們聞到了。」一隻蜜蜂停在你的袖口，繞了兩圈，朝果園的方向飛去。「你看，牠在帶路。」', act: '收下一罐石楠蜜', end: true }
    ], reward: { col: 560, exp: 140, items: { 'item-f015-smoked-fjord-fillet': 2 } } },

  { id: 'disc_doorsill_marks', giver: 'fenstilt', type: '調查支線', title: '門檻上的刻痕', en: 'Marks on the Doorsill', flag: 'flag_f015_outer_doorsill_marks_done',
    summary: '霧沼高腳村把每年最高的潮位刻在門檻上。托爾本發現，刻痕之間的距離正在變大，不是一家，是每一家。', ask: '「我怕是自己老眼昏花。你去把三家的刻痕量一遍，再拿去和量潮站的銅尺比一比。」',
    steps: [
      { k: 'use', at: 'fenstilt', f: 'drying_rack|fish_line|hay_stack', n: 3, label: '測量門檻刻痕', obj: '量下霧沼高腳村三戶的門檻刻痕', say: ['前年到去年：四公分。', '這一戶：十一公分。刻的人換了一把更長的刀。', '最新的一道刻痕，在門把的高度。'] },
      { k: 'talk', at: 'tidegauge', obj: '和量潮站的維克托核對銅尺', say: '「……一樣。連間距都一樣。」維克托把銅尺放下，「漲潮的時辰沒有變，海也沒有變大。是有東西把閘，一年比一年開得更早。」', act: '去問觀測迷宮湖的人' },
      { k: 'talk', at: 'lakewatch', obj: '把數字帶去迷宮湖觀測所', say: '「九分十五秒。」約瑟夫翻開第七冊，「我第一年記的，是兩分鐘。閘塔裡的東西，每年都多睡少一點。你們要打，就得趕在今年。」', act: '把結論帶回霧沼' },
      { k: 'talk', at: 'fenstilt', obj: '回霧沼告訴托爾本', say: '「所以不是我眼花。」老人摸了摸門檻，「那就再接一截高腳。人嘛，水漲多少，就長高多少。」', act: '收下謝禮', end: true }
    ], reward: { col: 1150, exp: 300, mats: { fen_leather: 2 } } },

  { id: 'disc_one_map', giver: 'vanguard', type: '攻略組支線', title: '同一張地圖', en: 'One Map, Two Guilds',
    summary: 'DKB 主張走石橋，ALS 主張走渡頭。書記官雷歐手上只有一張地圖和一瓶墨水。他想請一個不屬於任何公會的人，先去把兩條路走一遍。', ask: '「藍的說綠的膽小，綠的說藍的找死。你誰也不是，所以你說的話，兩邊都會聽。」',
    steps: [
      { k: 'talk', at: 'northpass', obj: '到北隘瞭望塔打聽石橋路線', say: '「石橋快，一刻鐘就到。但漲潮時橋面會濕，濕了就沒有退路。」希格指著塔下，「上週過去六個，回來五個。」', act: '記在地圖上' },
      { k: 'talk', at: 'labferry', obj: '到迷宮渡頭打聽水路', say: '「船慢，一次八個人。」卡戎擦著槳，「慢有慢的好處：後悔的人，還來得及開口。」', act: '記在地圖上' },
      { k: 'use', at: 'lakewatch', f: 'table|bench|chest', n: 1, label: '對照水位記錄', obj: '在迷宮湖觀測所對照兩條路的安全時段', say: ['石橋安全的時段，渡頭正好退潮擱淺；渡頭能開船的時候，石橋已經淹到腳踝。兩條路從來沒有同時安全過。'] },
      { k: 'choice', at: 'vanguard', obj: '回前進營，決定地圖怎麼畫', say: '「兩位會長都在等。你畫，我來念。」', opts: [
        { t: '主攻走石橋，渡頭負責接應', sub: '照 DKB 的速度，用 ALS 的退路', flag: 'flag_f015_map_bridge', toast: '藍色的線畫得很直，綠色的線繞在它旁邊。兩邊都覺得自己贏了。' },
        { t: '主攻走渡頭，石橋只留斥候', sub: '照 ALS 的穩，用 DKB 的眼睛', flag: 'flag_f015_map_ferry', toast: '出發時間延後了四十分鐘，名冊上的人數沒有變少。' },
        { t: '兩條都畫，依潮位輪替', sub: '雷歐得把整張潮汐表抄上去', flag: 'flag_f015_map_both', toast: '那天晚上，兩個公會第一次在同一頂帳篷裡吃飯，因為只有一張地圖。', items: { 'item-f015-salt-bath-oil': 1 } }
      ] }
    ], reward: { col: 1300, exp: 340, title: '繪圖的中立者' } },

  { id: 'disc_third_bell', giver: 'saltworks', type: '潮汐支線', title: '第三響鐘之後', en: 'After the Third Bell', flag: 'flag_f015_outer_third_bell_done',
    summary: '芙蕾雅的鹽場缺一雙手。低潮的四小時內要刮完三池鹽，再替最高的石龕補上繩梯。漲潮之後，誰都別想回頭拿耙子。', ask: '「水退到底才准下池。刮完就走，別貪。我這裡不缺鹽，缺的是會走的人。」',
    steps: [
      { k: 'use', at: 'saltworks', f: '@salter', n: 3, tide: 'low', label: '刮取鹽池的結晶', obj: '低潮時在白殼階梯鹽場刮取三池鹽', say: ['耙子劃過池底，鹽殼整片翹起來，像翻開一頁紙。', '第二池的鹽帶一點粉紅色，芙蕾雅說那是好兆頭。', '第三池刮到一半，遠處傳來第一響鐘。耙子放下，走。'] },
      { k: 'talk', at: 'eastrim', obj: '到東岸瞭望台確認撤離旗號', say: '「看到了，三池，人數一個不少。」凱特琳放下紅旗，「你知道嗎，每次升紅旗，我都在數人頭。今天數完，手沒有抖。」', act: '回報芙蕾雅' },
      { k: 'talk', at: 'saltersrow', obj: '把鹽送到鹽工聚落的多蘿那裡', say: '「邊角是尖的，好鹽。」多蘿在帳本上畫了一個圈，「芙蕾雅說你第一響就放下耙子？這才是老手。新來的都以為自己還有時間。」', act: '收下工錢', end: true }
    ], reward: { col: 950, exp: 240, mats: { salt_shell_shard: 4 }, title: '第一響就走的人' } },

  { id: 'disc_fountain_coins', giver: 'plaza', type: '日常支線', title: '噴泉底的硬幣', en: 'Coins at the Bottom of the Fountain', flag: 'flag_f015_outer_fountain_coins_done',
    summary: '小皮普把一枚很重要的硬幣丟進噴泉許願，結果後悔了。問題是，願望可不可以收回來？', ask: '「我許了一個很壞的願。我想在它實現之前把硬幣撿回來。你手比較長。」',
    steps: [
      { k: 'use', at: 'plaza', f: 'ring:6.4', n: 3, label: '在水邊找硬幣', obj: '在噴泉圓環找到皮普的硬幣', say: ['一枚 5 珂爾。上面刻著「讓船回來」。放回去。', '一枚 10 珂爾。上面什麼也沒刻，邊緣被摸得發亮。放回去。', '一枚被咬過的 1 珂爾。就是它。'] },
      { k: 'talk', at: 'market', obj: '皮普不敢說願望是什麼。去問外港市集的奧黛莉', say: '「那孩子的媽媽在外港秤鹽，就是我。」奧黛莉看著那枚有齒痕的硬幣，笑了出來。「他許願我丟掉工作，這樣就能天天回家。……今天我早點收攤。」', act: '回去告訴皮普' },
      { k: 'talk', at: 'plaza', obj: '回噴泉圓環找小皮普', say: '「她說今天要早回來？願望……實現了嗎？可是我把它撿回來了啊！」皮普想了很久，把硬幣塞進你手裡。「那這個給你，它很厲害。」', act: '收下有齒痕的硬幣', end: true }
    ], reward: { col: 301, exp: 120, title: '帶著一枚硬幣的人' } },

  { id: 'disc_light_weights', giver: 'market', type: '調查支線', title: '輕了半兩的砝碼', en: 'The Half-Ounce That Went Missing',
    summary: '外港有人用輕了半兩的砝碼收鹽。奧黛莉不想在市集上大吵，她要先看到證據。', ask: '「鹽工一包一包背上來，每包被吃掉半兩。我要那副假砝碼，不要流言。」',
    steps: [
      { k: 'use', at: 'market', f: '@merchant', n: 3, label: '比對攤位的砝碼', obj: '比對外港市集三個攤位的砝碼', say: ['一百克，九十九點八。海風磨的，正常。', '一百克，一百克整。老闆還請你吃了一片蘋果。', '一百克，八十四。底部有新鑿的洞，用蠟封住。'] },
      { k: 'puzzle', at: 'market', f: '@merchant', kind: 'smuggler_vault', title: '收鹽商的砝碼箱（1A2B 暗號）', label: '打開砝碼箱', obj: '打開收鹽商的砝碼箱' },
      { k: 'talk', at: 'saltersrow', obj: '拿砝碼去鹽工聚落，請多蘿核對帳本', say: '「難怪。」多蘿把帳本往前翻了十頁，「我一直以為是我們的鹽含水。……三十七戶，你要我現在就去跟他們說嗎？」', act: '先和奧黛莉商量' },
      { k: 'choice', at: 'market', obj: '和奧黛莉決定如何處置', say: '「證據有了。敲鐘公審，還是關起門來算帳？兩種都對，後果不一樣。」', opts: [
        { t: '敲鐘，在市集當眾公布', sub: '收鹽商離開外港，之後的秤都要驗章', flag: 'flag_f015_weights_public', toast: '那天之後，外港每個攤位都掛上了一枚銅章。奧黛莉自己刻的。' },
        { t: '關起門，要他加倍補還', sub: '三十七戶當週就拿到錢，名字不公開', flag: 'flag_f015_weights_private', toast: '每戶門口多了一袋鹽錢，沒有署名。多蘿說，這樣也好，孩子們還得在同一個港口長大。', items: { 'item-f015-smoked-fjord-fillet': 2 } }
      ] }
    ], reward: { col: 1000, exp: 260 } },

  { id: 'disc_first_settlers', giver: 'barrow', type: '巡禮支線', title: '第一批來的人', en: 'The First Who Came', flag: 'flag_f015_outer_first_settlers_done',
    summary: '古塚丘、松影祠、懸崖小祠，三處老地方各供著一只空陶罐。芬恩說，罐子不是空的，只是沒有人再去添水。', ask: '「他們帶來三樣東西：麥、鹽、水。順序不能錯。我腿不行了，你替我走一趟。」',
    steps: [
      { k: 'use', at: 'barrow', f: 'gravestone|jar_group|bench', n: 1, label: '在古塚前放下一把麥', obj: '在古塚丘的石門前放下麥穗', say: ['石門上的刻痕是一排人，手牽著手，最小的那個只到別人腰際。'] },
      { k: 'use', at: 'pineshrine', f: 'standing_stone|jar_group|bench', n: 1, label: '在松影祠放下一把鹽', obj: '在松影祠的石頭前放下一把鹽', say: ['沒有西風，風鈴卻響了一聲。尤莉亞停下掃帚，什麼也沒說。'] },
      { k: 'use', at: 'cragshrine', f: 'bell_post|standing_stone|jar_group', n: 1, label: '在懸崖小祠添滿水', obj: '在懸崖小祠把陶罐添滿水', say: ['水面映出整座峽谷。雅各說：「他們第一次看見這裡時，水是滿的。所以他們留了下來。」'] },
      { k: 'talk', at: 'barrow', obj: '回古塚丘告訴芬恩', say: '「麥、鹽、水。」芬恩朝火堆裡添了一根柴，「第一批人一共四十一個。你現在知道的，比刻在石頭上的還多。」', act: '在火邊坐一會兒', end: true }
    ], reward: { col: 880, exp: 240, title: '走過三祠的人' } }
];
export const DISC_QUEST_MAP = new Map(DISC_QUESTS.map((q) => [q.id, q]));
export const DISC_FLAGS = DISC_QUESTS.flatMap((q) => [
  ...(q.flag ? [q.flag] : []),
  ...q.steps.flatMap((s) => (s.opts || []).map((o) => o.flag)).filter(Boolean)
]);

/** 舊存檔已完成的線性外圈支線，讀檔時補齊對應完成旗標，不重發獎勵 */
export function backfillOuterQuestFlags(st) {
  if (!st?.quests || !st?.world_flags) return;
  for (const q of DISC_QUESTS) {
    if (q.flag && st.quests[q.id]?.status === 'completed') {
      st.world_flags[q.flag] = true;
    }
  }
}

/** 給共用任務日誌（S15）的定義 */
export const discQuestDefs = () => DISC_QUESTS.map((q) => ({ floor: 15, id: q.id, title: q.title, steps: [{ id: 'accept' }, { id: 'work' }, { id: 'report' }], reward: { id: `reward_f015_${q.id}`, col: q.reward.col } }));
/** 給本層任務頁的目錄 */
export const discCatalog = () => Object.fromEntries(DISC_QUESTS.map((q) => [q.id, { id: q.id, type: `外圈・${q.type}`, title: q.title, en: q.en, giver: `${FOLK[q.giver][1]}・${FOLK[q.giver][0]}`, summary: q.summary, objectives: q.steps.map((s) => s.obj) }]));
export const discQuestState = () => Object.fromEntries(DISC_QUESTS.map((q) => [q.id, { status: 'available', step: 0, got: 0, t0: 0, choice: null }]));

/** 進度規則（純函式）：目前該做的事 */
export function currentStep(st, q) { const s = st?.[q.id]; return s?.status === 'active' ? q.steps[Math.min(s.step, q.steps.length - 1)] : null; }
/** 完成一次操作；回傳 'more'（同一步還有）、'next'（進入下一步）或 'end'（全部完成） */
export function advanceStep(st, q) { const s = st[q.id], d = q.steps[s.step]; s.got = (s.got || 0) + 1; if (d.k === 'use' && s.got < d.n) return 'more'; s.got = 0; if (s.step + 1 >= q.steps.length) return 'end'; s.step++; return 'next'; }
