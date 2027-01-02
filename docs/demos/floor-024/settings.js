// The player's settings, kept in the browser: volumes, picture quality, camera sensitivity, the skip-story preset, and the choices of the
// backpack page (its sort and the quick bar). No DOM here. A record that cannot be read is kept as it is and the defaults play on.
import { keys } from './store.js';

export const quickSlots = 3;
export const defaults = {music:1,sfx:1,quality:'auto',sensitivity:1,skipStory:false,foeTurn:true,shake:true,buzz:true,sort:'name',guided:false,quick:['potion','crystal-heal','potion-rich']};
export const qualities = [['auto','自動'],['high','高（筆電）'],['mid','中（手機）'],['low','低']];
// What the page offers, in order. A range goes from `min` to `max` in steps of `step`.
export const rows = [
  {key:'music',label:'音樂音量',kind:'range',min:0,max:1,step:.1},
  {key:'sfx',label:'音效音量',kind:'range',min:0,max:1,step:.1},
  {key:'quality',label:'畫質檔位',kind:'choice',options:qualities},
  {key:'sensitivity',label:'鏡頭靈敏度',kind:'range',min:.5,max:2,step:.1},
  {key:'foeTurn',label:'被攻擊時鏡頭轉向敵人',kind:'toggle'},
  {key:'skipStory',label:'跳過劇情預設',kind:'toggle'},
  {key:'shake',label:'畫面震動',kind:'toggle'},
  {key:'buzz',label:'手機震動',kind:'toggle'}
];
export const sorts = [['name','名稱'],['count','數量'],['new','最近取得']];
// The picture level each quality gives; auto leaves it to the device and the frame time.
export const levels = {high:'laptop',mid:'phone',low:'low'};

const round = value => Math.round(value*100)/100;
function clean(key, value) {
  const row = rows.find(r => r.key === key);
  if (row?.kind === 'range') return Number.isFinite(value) ? round(Math.min(row.max,Math.max(row.min,value))) : defaults[key];
  if (row?.kind === 'choice') return row.options.some(([id]) => id === value) ? value : defaults[key];
  if (row?.kind === 'toggle') return typeof value === 'boolean' ? value : defaults[key];
  if (key === 'guided') return typeof value === 'boolean' ? value : defaults.guided;
  if (key === 'sort') return sorts.some(([id]) => id === value) ? value : defaults.sort;
  if (key === 'quick') return Array.isArray(value) && value.length === quickSlots && value.every(id => typeof id === 'string') ? [...value] : [...defaults.quick];
  return undefined;
}

export function createSettings(store) {
  const data = Object.fromEntries(Object.entries(defaults).map(([key,value]) => [key,Array.isArray(value) ? [...value] : value]));
  let locked = false, warning = '', listeners = [];
  try {
    const raw = store?.getItem(keys.settings) ?? null;
    if (raw !== null) {
      const read = JSON.parse(raw);
      if (read?.version !== 1 || typeof read.values !== 'object' || !read.values) throw Error();
      for (const key of Object.keys(defaults)) if (key in read.values) data[key] = clean(key,read.values[key]);
    }
  } catch { locked = true; warning = '設定紀錄無法讀取，已保留原資料，先用預設值'; }
  function save() {
    if (locked) return;
    try { store?.setItem(keys.settings,JSON.stringify({version:1,values:data})); warning = ''; } catch { warning = '本次設定未保存'; }
  }
  const tell = key => listeners.forEach(run => run(key));
  return {
    get warning() { return warning; },
    get:key => data[key],
    set(key, value) {
      const next = clean(key,value);
      if (next === undefined || JSON.stringify(next) === JSON.stringify(data[key])) return false;
      data[key] = next;
      save();
      tell(key);
      return true;
    },
    // One step of a row: a range moves by its step, a choice goes round, a toggle turns over. `dir` is 1 or -1.
    step(key, dir = 1) {
      const row = rows.find(r => r.key === key);
      if (!row) return false;
      if (row.kind === 'toggle') return this.set(key,!data[key]);
      if (row.kind === 'choice') {
        const at = row.options.findIndex(([id]) => id === data[key]);
        return this.set(key,row.options[(at+(dir < 0 ? -1 : 1)+row.options.length)%row.options.length][0]);
      }
      return this.set(key,data[key]+(dir < 0 ? -row.step : row.step));
    },
    subscribe(run) { listeners.push(run); return () => { listeners = listeners.filter(r => r !== run); }; }
  };
}
