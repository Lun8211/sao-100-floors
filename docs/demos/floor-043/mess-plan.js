// 一身狼狽：臉上的焦糖、滴著水的衣服、鞋底的鹽霜和酒氣。記多久、怎麼洗、走路怎麼晃。不存檔，不碰畫面。
const { max, sin } = Math;
export const kinds = {
  caramel: { seconds: 90, glyph: '糖', name: ['臉沾焦糖', 'Caramel Face'], text: ['找噴泉、香皂或一袋水洗掉', 'Wash it off at a fountain, or with soap or a water skin'] },
  wet: { seconds: 150, glyph: '濕', name: ['渾身濕透', 'Soaked'], text: ['露娜的薑茶或一條乾布最管用', 'Luna’s ginger tea or a dry towel will help'] },
  frost: { seconds: 240, glyph: '霜', name: ['鞋底鹽霜', 'Salty Boots'], text: ['進旅店前在刮泥銅板上跺兩下', 'Stamp them on the inn’s scraper before you go in'] },
  drunk: { seconds: 12, glyph: '醺', name: ['微醺', 'Tipsy'], text: ['腳步有點飄', 'You aren’t walking quite straight'] },
  breath: { seconds: 150, hidden: true, name: ['酒氣', 'Wine on your breath'] },
};
// 花露連猜錯幾次就上頭。
export const gulps = 2;
export function createMess() {
  const left = Object.fromEntries(Object.keys(kinds).map((k) => [k, 0]));
  let wrong = 0,
    swum = false;
  return {
    add: (k) => void (left[k] = kinds[k].seconds),
    clear: (...list) => list.filter((k) => left[k] > 0 && ((left[k] = 0), true)).length > 0,
    has: (k) => left[k] > 0,
    // 猜錯一次就灌下一杯。傳回這一杯有沒有上頭。
    gulp() {
      if (++wrong < gulps) return false;
      wrong = 0;
      left.drunk = kinds.drunk.seconds;
      left.breath = kinds.breath.seconds;
      return true;
    },
    sober: () => void (wrong = 0),
    // sea：'swim' 在水裡，'ice' 踩著冰。上岸才算。city：人在城裡。
    step(dt, sea, boots, city) {
      for (const k in left) if (k !== 'drunk' || city) left[k] = max(0, left[k] - dt);
      if (sea === 'swim') swum = 'swim';
      else if (sea === 'ice') swum ||= 'ice';
      else if (swum && city) {
        if (swum === 'swim') left.wet = kinds.wet.seconds;
        if (boots) left.frost = kinds.frost.seconds;
        swum = false;
      }
    },
    // 微醺時方向往兩邊飄，單位是弧度。
    sway: (t) => (left.drunk > 0 ? 0.55 * sin(t * 1.9) + 0.25 * sin(t * 3.1) : 0),
    get view() {
      return Object.entries(kinds).filter(([k, o]) => left[k] > 0 && !o.hidden).map(([id, o]) => ({ id, glyph: o.glyph, name: o.name, text: o.text, left: Math.ceil(left[id]), share: left[id] / o.seconds }));
    },
    get now() {
      return Object.fromEntries(Object.keys(left).map((k) => [k, left[k] > 0]));
    },
  };
}
