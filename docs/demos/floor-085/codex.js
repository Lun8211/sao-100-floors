// 圖鑑（原創）：魔物首次擊倒、區域首次造訪、物品首次拾取時解鎖；未解鎖顯示 ???
import { CODEX_LIFE } from './codex-life.js';
import { SHOP_DATA } from './shop-data.js';
export const CODEX = {
 "monsters": [
  {
   "id": "treefolk",
   "name": "霧樹人",
   "description": "森道裡有些樹會把落葉收在根間，走一步就替自己鋪一層新土。等到風停了，別的樹梢都安靜下來，牠肩頭的枯枝仍在互相敲打，枝縫裡偶爾漏出一點藍花的幽光。",
   "habit": "常在霧裡久立，抬根時濕葉成片落下；被枝臂掃中，腳步會慢下來。",
   "weakness": "起手慢但不易打斷，先退出枝臂所及，等牠落空再貼近。"
  },
  {
   "id": "mushroom",
   "name": "狂熱蘑菇",
   "description": "林窗下的落葉堆常常一齊鼓起，露出幾頂橘紅的小傘。傘沿一圈細褶像摺扇般收攏，把金黃色的粉末擠進空氣裡，等粉塵落定，連附近的樹根也換了顏色。",
   "habit": "循著腳步追來，靠近後向四周噴出帶毒孢粉。",
   "weakness": "菌傘收緊時可搶先打斷，來不及就退到噴粉範圍外。"
  },
  {
   "id": "freshcrab",
   "name": "鮮蟹",
   "description": "湖岸泥地上兩行細點一路歪向水線，盡頭常有一面帶青綠光澤的甲殼。牠用細鉗把泡軟的葉片一張張翻過來，遇到靴影便將雙鉗並在眼前，只留一道能看清來路的窄縫。",
   "habit": "沿水線覓食，舉鉗防禦後會迅速反擊；鉗擊無毒。",
   "weakness": "鉗擊距離短，引牠出鉗落空，趁雙鉗分開時還擊。走乾草坡可以避開。"
  },
  {
   "id": "crab",
   "name": "毒蟹",
   "description": "石槽兩側的泡沫底下藏著青黑的甲殼，殼縫滲著暗紫的黏液。牠循著濕槽橫行，鉗尖總比身子先探過槽緣。",
   "habit": "只在濕槽裡移動，舉鉗防禦後反擊，鉗擊帶毒。",
   "weakness": "先看鉗尖再跨槽；從側面或背後出手，避開正面的雙鉗。"
  },
  {
   "id": "boss",
   "name": "三頭漩渦",
   "description": "圓廳裡的水先動，接著才是三道深灰色的長頸。藍紫鰭冠從白霧裡依次露出，紅色眼縫各自盯著不同方向。石槽邊緣磨得格外光滑，那是右頭反覆借力留下的痕跡。",
   "habit": "三頭輪番出擊，破壞後分別重生，頸根冒泡是回場前兆。",
   "weakness": "弱斬擊。迎頭格擋連擊，攻破蛇的右頭可中斷並暫封全身攻擊。"
  },
  {
   "id": "sylvern",
   "name": "希爾文",
   "description": "名號飛龍・非敵對｜清流石窟·水流機關房。岩藍的鱗片貼著翼根，收翼時幾乎與崖壁同色，只有象牙色的角片露在岩沿上。旁槽通水後，牠常沿主槽滑翔，轉彎前先扭動葉形尾鰭。若聽見兩聲短鳴，留心聽聽導板下的水。",
   "habit": "站在貼牆凹處能看清牠拉起時的翼面；留在石脊上也不會受傷。",
   "weakness": "無法鎖定或攻擊，無掉落物。",
   "icon": "./icons/codex/sylvern_icon.webp",
   "art": "./icons/codex/sylvern.webp"
  }
 ],
 "zones": [
  {
   "id": "nidrat",
   "name": "尼德拉特·轉移門廣場",
   "description": "白藍水晶柱的影子橫過花圃，石碑兩側各有一條小路。沿著倒扣木桶上的三道白漆，就能找到北門林口。"
  },
  {
   "id": "shroud",
   "name": "霧天之陰伏森道",
   "description": "筆直樹幹在藍灰霧裡排成一道道窄門。鞋底才剛陷進濕泥，前方木樁旁的藍花便從霧裡浮了出來。"
  },
  {
   "id": "bounty",
   "name": "喧響豐饒林道",
   "description": "日光從樹冠間漏下，把地上的金菇照得透亮。蟲鳴忽然歇下時，仔細聽得見菌傘撥動枯葉的沙沙聲。"
  },
  {
   "id": "maze",
   "name": "惑人彷徨迷樹",
   "description": "三岔樹根把林徑分成幾條相似的窄路。想走出這片林子，蹲下來看看淺水溝裡的落葉往哪一頭漂去。"
  },
  {
   "id": "lake",
   "name": "幻燈搖曳湖畔",
   "description": "青綠湖水把對岸的樹林倒掛在腳邊。西岸草坡上有一株花探出水面，起風時，湖裡便多了幾盞碎燈。"
  },
  {
   "id": "passage",
   "name": "盈滿流水迴廊",
   "description": "兩道石槽並肩穿過長廊，一團白沫在石釘旁兜圈，另一團已往湖邊漂遠。循著來水的方向便能找到石窟。"
  },
  {
   "id": "grotto",
   "name": "清流石窟·入口",
   "description": "外頭的風聲在洞口停住，淡綠晶燈照出石壁的古老凹紋。順著細紋滲下的水珠，在腳邊映出一線藍白。"
  },
  {
   "id": "sluice",
   "name": "清流石窟·水流機關房",
   "description": "導板轉向旁槽時，水位沿著刻線一格格下降。等最後一道白沫散去，對岸的拉桿便和石脊連成一線。"
  },
  {
   "id": "hall",
   "name": "三頭漩渦·圓形石廳",
   "description": "階狀石壁圍住一池暗水，同心刻紋從池邊延伸到腳下。站在高階往下看，幾道乾紋正好穿過整圈濕痕。"
  }
 ],
 "drops": [
  {
   "id": "wet_leaf",
   "name": "霧樹人的濕枯葉",
   "rarity": "common",
   "source": "treefolk",
   "description": "一掀開葉柄，水珠便沿著葉脈滾回掌心，裡頭還裹著幾粒黑泥。"
  },
  {
   "id": "moss_core",
   "name": "苔紋木芯",
   "rarity": "uncommon",
   "source": "treefolk",
   "description": "指甲順著年輪劃了一圈，在最窄的木縫裡勾出一條細綠絨線。"
  },
  {
   "id": "bluebell_knot",
   "name": "藍花根瘤",
   "rarity": "rare",
   "source": "treefolk",
   "description": "攤開纏成小結的根鬚，掌紋間便透出一抹冷藍。"
  },
  {
   "id": "frenzy_spore",
   "name": "狂熱孢粉",
   "rarity": "common",
   "source": "mushroom",
   "description": "剛收進袋裡就染黃了袋口，輕輕一捏，粉末又從針腳間鑽出來。"
  },
  {
   "id": "cap_shard",
   "name": "收縮菌傘片",
   "rarity": "uncommon",
   "source": "mushroom",
   "description": "放在攤平的紙上量了兩回，第二回竟比第一回短了半指。"
  },
  {
   "id": "glade_gold",
   "name": "林窗金菇",
   "rarity": "rare",
   "source": "mushroom",
   "description": "把傘面朝光一轉，薄薄的金邊底下透出一排乳白菌褶。"
  },
  {
   "id": "crab_pincer",
   "name": "鮮蟹細鉗",
   "rarity": "common",
   "source": "freshcrab",
   "description": "兩枚鉗尖合起來幾乎看不見縫，內側還夾著半片葉脈。"
  },
  {
   "id": "trough_shell",
   "name": "濕槽甲殼",
   "rarity": "uncommon",
   "source": "crab",
   "description": "青灰殼面一道深一道淺，倒過來看，活像石工畫在槽壁的水位線。"
  },
  {
   "id": "reflection_pearl",
   "name": "倒影珍珠",
   "rarity": "rare",
   "source": "freshcrab",
   "description": "珠面映著一小截顛倒的樹梢，轉動手腕，整片湖岸便繞了半圈。"
  },
  {
   "id": "trihead_scale",
   "name": "三頭漩渦之鱗",
   "rarity": "rare",
   "source": "boss",
   "description": "三片並排時，彎曲的鱗緣恰好接成一段弧，像圓廳地上的水紋。"
  },
  {
   "id": "clearflow_crystal",
   "name": "清流結晶",
   "rarity": "epic",
   "source": "boss",
   "description": "指尖貼住晶面，能感到細細的震動，鬆開手後那陣水聲才停。"
  },
  {
   "id": "seal_horn",
   "name": "右頭封印角",
   "rarity": "epic",
   "source": "boss",
   "description": "角尖留著石槽磨出的平面，斷口那一圈淡紫紋路正好在此收束。"
  }
 ]
};
// 商品來源的售價由 shop-data 帶入，改價不必改圖鑑文字
const PRICE = Object.fromEntries(SHOP_DATA.sell.map((e) => [e.id, e.price]));
Object.assign(CODEX, CODEX_LIFE, { goods: CODEX_LIFE.goods.map((e) => ({ ...e, source: `${e.source}（${PRICE[e.id]} Col）` })) });
export const CODEX_KINDS = ['monsters', 'zones', 'drops', 'fish', 'herbs', 'ores', 'alchemy', 'goods'];
const ITEM_KINDS = ['drops', 'fish', 'herbs', 'ores', 'alchemy', 'goods'];
const KIND_OF = Object.fromEntries(ITEM_KINDS.flatMap((k) => CODEX[k].map((e) => [e.id, k])));
/** 物品 ID → 圖鑑分類（drops／fish／herbs／ores／alchemy／goods）；不在圖鑑回傳 null */
export const codexKindOf = (id) => KIND_OF[id] || null;
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// 圖鑑頁面：unlocked(kind, id) 回傳是否已解鎖
/** 打開圖鑑時先看哪一類：want 是玩家選過的；沒選過就是第一個已經有發現的 */
export const codexKind = (unlocked, want) => (CODEX_KINDS.includes(want) ? want : CODEX_KINDS.find((k) => CODEX[k].some((e) => unlocked(k, e.id))) || CODEX_KINDS[0]);
export function codexHTML(unlocked, icon = () => '', want) {
  const sec = { monsters: '魔物', zones: '區域', drops: '物品', fish: '魚', herbs: '草藥', ores: '礦石', alchemy: '煉金', goods: '商品' };
  const k = codexKind(unlocked, want), openOf = (kind) => CODEX[kind].filter((e) => unlocked(kind, e.id));
  // 一次只看一類，手機上不必一路捲動；按鈕上的數字是已發現的
  const chips = '<div class="cxchips">' + CODEX_KINDS.map((c) => { const n = openOf(c).length; return `<button data-jump="${c}" aria-pressed="${c === k}">${sec[c]}${n ? ` ${n}` : ''}</button>`; }).join('') + '</div>';
  const list = CODEX[k], open = openOf(k), left = list.length - open.length;
  const rows = open.map((e) => {
    let extra = k === 'monsters' ? `<p class="rw">習性：${esc(e.habit)}</p><p class="rw">弱點：${esc(e.weakness)}</p>` : '';
    const img = ITEM_KINDS.includes(k) && icon(e.id) ? `<img alt="" ${icon(e.id)}>` : e.icon ? `<img alt="" src="${esc(e.icon)}">` : '';
    if (e.art) extra += `<img class="cxart" alt="${esc(e.name)}" loading="lazy" src="${esc(e.art)}">`; // 魔物圖鑑大圖（目前只有希爾文）
    if (e.source) extra += `<p class="rw">來源：${esc(CODEX.monsters.find((m) => m.id === e.source)?.name || e.source)}</p>`;
    return `<li data-codex="${k}:${esc(e.id)}">${img}<b>${esc(e.name)}</b><p>${esc(e.description)}</p>${extra}</li>`;
  });
  if (left) rows.push(`<li class="locked" data-left="${left}">尚未發現 ${left} 項</li>`);
  return `${chips}<h3 id="cx-${k}">${sec[k]}<small>${open.length} / ${list.length}</small></h3><ul class="codex">${rows.join('')}</ul>`;
}
