/**
 * What hangs on the notice board of the Greystone Inn. No DOM and no three.js: rooms/notice-board.js prints the papers, index.html shows the one that is being read.
 * `clue`: the side of quests/night-visit.js that takes one more seriously when one has read this. `waits`: the quest is written (floors/floor-031/quests) but not
 * built on this page yet, and the board says so. Prices, prizes and names are those of the floor's story files. ai_assisted: true
 * The words are drafts: the floor keeper has the last word.
 */
export const BOARD_TITLE = ['灰石鎮佈告欄', 'Greystone Notice Board'];
export const NOTICES = [
  { id: 'watch', kind: '公告', from: '守秩軍　陸衡山', title: '北門夜哨換班表', icon: 'clock', clue: 'order',
    lines: ['夜哨的時間又改了，這是第三次更改。', '從今晚起，第二班提早一小時走，第三班晚一小時到。', '請值班的人照新的時間來。'], place: '北門' },
  { id: 'trial', kind: '公告', from: '灰石鎮試劍會', title: '一年一度試劍會', icon: 'sword',
    lines: ['為期一個月，這段時間隨時可以報名。', '大家都用一樣的木劍。血量降到三成，或踏出白線，就算輸。', '想參加的話，請到中央演武場找林默。'], place: '中央演武場', reward: '冠軍賞金 3,000 Col' },
  { id: 'amber', kind: '店家', from: '雙秤雜貨鋪', title: '古森琥珀缺貨', icon: 'scales', clue: 'merchants',
    lines: ['古森琥珀賣完了，什麼時候補貨還不知道。', '已經訂了的客人，請再等幾天。', '如果你手上有琥珀，我們高價收購。'], place: '雙秤雜貨鋪' },
  { id: 'escort', kind: '委託', from: '黑鐵鑄兵坊　程硯秋', title: '找人護送礦車', icon: 'cart', waits: true,
    lines: ['有一車礦石要從秘銀礦谷運回鎮上。', '前兩次都在黑霧深林被攔下來，這次想找會打的人一起走。', '願意幫忙的話，請到鑄兵坊找我。'], place: '黑鐵鑄兵坊', reward: '最高 6,000 Col' },
  { id: 'grate', kind: '公告', from: '守秩軍', title: '不要靠近排水鐵柵', icon: 'grate', clue: 'market',
    lines: ['請不要靠近貧民窟的排水鐵柵。', '晚上看到有人在那裡進出，請馬上告訴衛兵。'], place: '貧民窟' },
  { id: 'practice', kind: '委託', from: '周翊', title: '找人一起練劍', icon: 'swords',
    lines: ['我每天都在演武場練劍，想找人一起練。', '輸贏沒關係，我想知道自己哪裡不夠好。', '沒有錢可以給你，但是我會很認真。'], place: '中央演武場' },
  { id: 'inn', kind: '店家', from: '灰石旅宿　白小滿', title: '住宿和消息', icon: 'bed',
    lines: ['普通房，一晚 600 Col。', '打聽消息，一次 300 Col。', '今天的招牌是燉肉餐，睡前可以來一杯安神花草茶。'], place: '一樓櫃檯' },
  { id: 'view', kind: '留言', from: '林默', title: '找人一起看風景', icon: 'hills',
    lines: ['我想把這一層的風景都看一遍，一個人走有點無聊。', '下雨的時候，要塞吊橋那邊最好看。', '想一起去的話，到演武場找我。'], place: '中央演武場' },
];
/** From one paper to the next: `step` 1 or 4 (the row below); round at the ends. */
export const turnTo = (n, step) => (n + step + NOTICES.length * 2) % NOTICES.length;
