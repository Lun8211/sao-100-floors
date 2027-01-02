// 到達地點時浮現的大字地名：這裡決定「叫什麼、配哪一句、什麼時候顯示」，畫面在 world-ui.js 的 onPlaceTitle。
// 外圈地點的名稱與短句沿用 disc/places.js；這裡只補核心峽谷。版面參考第 68 層的地名效果。
// ai_assisted: true · human_reviewed: true

/** 核心峽谷：鍵是 getFloor15Surface 的 zoneZh 去掉括號後的文字。[中文名, 中文短句, 英文名, 英文短句] */
export const CORE_TITLES = {
  '主城：索橋鎮・布萊恩港': ['布萊恩港', '鐘聲比潮水早到的懸索之城', 'Brinehold', 'The cable town where the bell outruns the tide'],
  '東岸採鹽村・索爾特崖': ['索爾特崖', '整座村子都帶著鹽的顏色', 'Saltledge', 'A village the colour of its own salt'],
  '海門要塞・城牆步道': ['海門要塞', '潮水年年來敲這道牆', 'Seagate Fortress', 'Every year the tide knocks on this wall'],
  '東岸斷崖棧道與高架木橋': ['斷崖棧道', '風大的日子，先聽木板怎麼說', 'Cliffline Walk', 'On windy days, listen to the planks first'],
  '峽灣棧道與碼頭': ['峽灣碼頭', '船跟著潮水進出，人跟著船等', 'Fjord Landing', 'Boats wait for the tide, people wait for the boats'],
  '北岬避潮前哨・錨石站': ['錨石站', '滿潮之上，最後一個能點火的地方', 'Anchorpost', 'The last fire above high water'],
  '海風市集・南門市集街': ['海風市集', '叫賣聲順著海風傳過整座崖頂', 'Seawind Bazaar', 'The hawkers’ calls carry clear across the clifftop'],
  '布萊恩港・西岸街區': ['西岸街區', '炊煙一條條升起來，潮鐘還沒響', 'West Bank Ward', 'Smoke from every chimney, and the tide bell still silent'],
  '布萊恩港・東岸街區': ['東岸街區', '隔著峽灣，也聽得見對岸的叫賣', 'East Bank Ward', 'You can hear the hawkers from across the fjord'],
  '潮燈騎士團據點': ['潮燈騎士團據點', '燈不滅，出海的人就找得到路', 'Order of the Tidelamp', 'While the lamp burns, those at sea can find their way'],
  '西崖潮鐘禮拜堂': ['潮鐘禮拜堂', '每一聲鐘，都有人在數', 'Tidebell Chapel', 'Someone is counting every toll'],
  '西岬燈塔崖臺': ['西岬燈塔', '燈亮著，就還有船沒回來', 'West Cape Light', 'While the lamp burns, a ship is still out'],
  '松嶺木工聚落': ['松嶺聚落', '刨花和松脂的味道，下雨也散不掉', 'Pinecrest Hamlet', 'Shavings and resin, even in the rain'],
  '北西古閘遺跡群': ['古閘遺跡', '閘門停了，看守的東西還沒走', 'Old Sluice Ruins', 'The gates have stopped; their keepers have not'],
  '礁灣漁村碼頭': ['礁灣漁村', '魚還沒上岸，貓已經到齊', 'Reefcove Village', 'The cats arrive before the catch'],
  '東台風車鹽田鎮': ['風車鹽田鎮', '風車轉一圈，池子就白一分', 'Windmill Saltern', 'Each turn of the sails leaves the pans whiter'],
  '北東攻略組前進營': ['攻略組前進營', '地圖攤在桌上，誰都還沒睡', 'Vanguard Camp', 'Maps on the table, and nobody asleep'],
  '高地松林村': ['高地松林村', '松濤蓋過潮聲的地方', 'Highland Pinewood', 'Where the pines drown out the tide'],
  '南東岬角大燈塔': ['大燈塔', '站在這裡，看得見整片峽灣', 'The Great Lighthouse', 'From here you can see the whole fjord'],
  '南峽潮鐘環礁': ['潮鐘環礁', '退潮時才露面的石頭，會應和鐘聲', 'Tidebell Atoll', 'Stones that surface at ebb and answer the bell'],
  '東岸高崖獵場': ['高崖獵場', '影子從頭頂掠過時，別抬頭看太久', 'Highcliff Hunting Ground', 'When a shadow passes over, don’t look up for long'],
  '海霧鹽沼': ['海霧鹽沼', '白霧裡的水聲，不一定是水', 'Brine-Mist Fen', 'Not every splash in the mist is water'],
  '隱藏區域：沉鐵淬火室': ['沉鐵淬火室', '爐火熄了很久，鐵還記得溫度', 'The Quench-Vault', 'The forge went cold long ago; the iron remembers'],
  '迷宮區：沉潮海閘塔': ['沉潮海閘塔', '這裡的潮，比鎮上的鐘更早', 'Sunken Sluice Tower', 'Here the tide comes before the town bell'],
  '鋼柱潮穴': ['鋼柱潮穴', '把手貼在柱子上，能摸到潮水的聲音', 'Rivet-Pillar Hollow', 'Lay a hand on the steel and feel the tide hum'],
  '白殼鹽灘': ['白殼鹽灘', '潮水借給人走的一段路', 'White Crustflat', 'A road the tide only lends'],
  '白殼鹽灘・古石板路': ['白殼鹽灘', '潮水借給人走的一段路', 'White Crustflat', 'A road the tide only lends']
};

/** 布萊恩港鎮內的地點，走到附近才算到達（代號與 LANDMARKS 相同） */
export const TOWN_TITLES = {
  belltower: ['青銅潮鐘樓', '全鎮的腳步都跟著它走', 'Tide Bell Tower', 'The whole town walks to its beat'],
  smithy: ['鹽崖鍛造街', '海風會咬鐵，所以爐火不能停', 'Brine-Smithy Row', 'Sea air bites iron, so the forge never rests'],
  cableway_w: ['懸索渡口', '三條鋼索，撐起兩岸的往來', 'The Cable Ferry', 'Three steel cables hold two shores together'],
  training_grounds: ['劍技訓練場', '木人不會還手，但會記得你的破綻', 'Training Grounds', 'The dummies never strike back, but they show every gap']
};
const TOWN_R = 10;

const bare = (zh) => String(zh || '').replace(/（.*$/, '');
const card = (key, [zh, line, en, enLine], isEn, parent = null) => ({ key, parent, title: isEn ? en : zh, line: isEn ? enLine : line });

/**
 * 目前站在哪個地點；荒野與通道回傳 null。
 * surf 是 getFloor15Surface 的結果，places 是外圈地點（DiscWorld.places），landmarks 是 LANDMARKS。
 */
export function placeAt(surf, x, z, { places, names = {}, landmarks = {}, isEn = false } = {}) {
  if (String(surf.zone).startsWith('disc_')) {
    const id = surf.zone.slice(5), p = places?.get(id);
    return p ? { key: surf.zone, parent: null, title: isEn ? names[id] || p.name : p.name, line: (isEn ? p.noteEn : p.note) || '' } : null;
  }
  if (surf.zone === 'brinehold') {
    for (const [id, text] of Object.entries(TOWN_TITLES)) {
      const l = landmarks[id];
      if (l && Math.hypot(l.x - x, l.z - z) < TOWN_R) return card(id, text, isEn, 'brinehold');
    }
  }
  const text = CORE_TITLES[bare(surf.zoneZh)];
  if (text && text[0] === '潮燈騎士團據點') return card('guildfort', text, isEn, 'brinehold');
  if (text && text[0].endsWith('街區')) return card(text[0], text, isEn, 'brinehold');
  // 同名的兩種地面算同一個地點
  return text ? card(surf.zone === 'brinehold' ? 'brinehold' : text[0], text, isEn) : null;
}

/** 決定要不要顯示：同一地點不連續顯示，剛顯示過的在 again 秒內不重複，從鎮內小地點走回大街也不再報一次 */
export class PlaceTitles {
  constructor({ again = 180 } = {}) { this.again = again; this.here = null; this.last = new Map(); this.forced = null; }
  /** 進場或傳送：下一次一定顯示。fallback 給沒有專屬地名的落點 */
  arrive(fallback = null) { this.forced = { fallback }; }
  /** 每次更新呼叫；需要顯示時回傳 { title, line }，否則 null */
  step(place, now) {
    const was = this.here, force = this.forced; this.here = place; this.forced = null;
    if (force) {
      const show = place || force.fallback;
      if (place) { this.last.set(place.key, now); if (place.parent) this.last.set(place.parent, now); }
      return show;
    }
    if (!place || place.key === was?.key || place.key === was?.parent) return null;
    if (now - (this.last.get(place.key) ?? -Infinity) < this.again) return null;
    this.last.set(place.key, now);
    return place;
  }
}
