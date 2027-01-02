// The main menu: pause and continue, the backpack, the quest log, the skills, the map and the settings. It owns the state of the pages and
// gives the HUD one plain view to draw; skills and the map are handed over to their own panels. No DOM and no Three.js here.
import { describe } from './item-info.js';
import { sorts, rows, quickSlots } from './settings.js';
import { stepAt, steps } from './guide-data.js';
import { byDevice } from '../../shared/status-hud/keys.js';
import { LOST_NOTICE } from '../../shared/aincrad-save/notices.js';
import { consumables } from './shop-data.js';
import { keepIds } from './winter-data.js';

const keyTab = 'key';
export const tabs = [['consumable','消耗品'],['material','素材'],[keyTab,'關鍵物品']];
const pages = [['bag','背包','消耗品、素材與關鍵物品'],['log','任務記錄','目標、每日委託與紀念物'],['gear','裝備','武器、衣甲與飾品的穿戴、耐久與負重'],['skills','技能','技能書與熟練度'],['map','地圖','全層地圖與傳送'],['guide','教學','移動、攻擊、技能、背包與地圖'],['save','存檔','保存時間、匯出入與重置本層進度'],['settings','設定','音量、畫質與操作']];
const keyNames = ['Z','X','V'];
const unreadable = '目前讀不到原本的進度，請重新整理頁面再試';
const heroNames = {kirito:'桐人',asuna:'亞絲娜'}, slotNames = {weapon:'武器',armor:'衣甲',trinket:'飾品'};

// `ctx`: save (the store of save.js: info(), exportText(), importText(), reset(keep)), reload() and keep (keys a reset leaves alone), bag, items, settings, story (journal()), board (cards, describe()) or null, objective() -> text, sfx, go(target) for 'skills' and 'map'.
export function createMenu(ctx) {
  const {bag,items,settings} = ctx;
  let open = false, page = 'bag', tab = 'consumable', query = '', picked = null, note = '', confirm = null, sure = false, exported = '', lesson = 0;
  const play = id => ctx.sfx?.play(id);
  const journal = () => ctx.story?.journal() ?? [];
  // Keepsakes of the story and key pieces in the bag are the key items; both are only to be read.
  const listOf = section => section === 'key'
    ? [...journal().map(k => ({id:'story:'+k.id,name:k.title,count:1,keep:k})),...bag.items('key').map(i => ({id:i.id,name:i.name,count:i.count}))]
    : bag.items(section).map(i => ({...i}));
  function sorted(list) {
    const by = settings.get('sort');
    if (by === 'count') return [...list].sort((a,b) => b.count-a.count || a.name.localeCompare(b.name,'zh-Hant'));
    if (by === 'new') return [...list].reverse();
    return [...list].sort((a,b) => a.name.localeCompare(b.name,'zh-Hant'));
  }
  // The filter: part of a name, any case; it narrows the list of every tab and is not saved.
  const matches = i => !query || i.name.toLowerCase().includes(query.toLowerCase());
  const find = id => listOf(tab).find(i => i.id === id);
  const slotOf = id => settings.get('quick').indexOf(id);
  function bagView() {
    const list = sorted(listOf(tab).filter(matches));
    if (!list.some(i => i.id === picked)) picked = list[0]?.id ?? null;
    const item = list.find(i => i.id === picked), info = item && describe(item.id,item.keep);
    const quick = settings.get('quick');
    return {
      tab,query,tabs:tabs.map(([id,name]) => ({id,name,count:listOf(id).filter(matches).length})),
      sort:settings.get('sort'),sorts:sorts.map(([id,name]) => ({id,name})),
      list:list.map(i => ({id:i.id,name:i.name,count:i.count,slot:slotOf(i.id)+1 || 0,drag:tab === 'consumable'})),
      selected:item ? {id:item.id,name:info.name,count:item.count,text:info.text,facts:info.facts,
        use:tab === 'consumable',drop:tab !== keyTab,slotable:tab === 'consumable',
        confirm:confirm?.id === item.id ? (confirm.all ? '全部丟棄' : '丟棄 1 個') : null} : null,
      slots:quick.map((id,i) => ({n:i+1,key:byDevice(keyNames[i],''),id,name:consumables[id]?.name ?? id,count:bag.count(id)})),
      empty:query ? '沒有名稱含「'+query+'」的物品' : '這一類目前沒有物品'
    };
  }
  function logView() {
    const cards = ctx.board?.cards ?? [], keeps = journal();
    return {objective:ctx.objective?.() ?? '',sections:[
      {title:'每日委託',rows:cards.map(c => { const d = ctx.board.describe(c); return {title:d.title,mark:{open:'未接',taken:d.ready ? '可交件' : '進行中',done:'已交件'}[d.state],text:d.goal+'\n獎勵：'+d.reward}; })},
      {title:'劇情紀念物',rows:keeps.map(k => ({title:k.title,mark:'',text:k.text+(k.detail ? '\n'+k.detail : '')}))}
    ]};
  }
  function settingsView() {
    return {warning:settings.warning,rows:rows.map(row => {
      const value = settings.get(row.key);
      return {key:row.key,label:row.label,kind:row.kind,value,
        text:row.kind === 'range' ? Math.round(value*100)+'%' : row.kind === 'choice' ? row.options.find(([id]) => id === value)[1] : value ? '開' : '關'};
    })};
  }
  const stamp = at => {
    if (!at) return '尚未保存';
    const d = new Date(at), p = n => String(n).padStart(2,'0');
    return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes())+':'+p(d.getSeconds());
  };
  function saveView() {
    const info = ctx.save?.info() ?? {savedAt:null,damaged:'',keys:0,version:1};
    return {saved:stamp(info.savedAt),version:info.version,keys:info.keys,moved:info.moved ?? 0,
      warning:info.newer ? LOST_NOTICE.zh.newer : info.damaged ? '存檔毀損（'+info.damaged+'）：已保留原文不覆寫，本次進度不會保存。可匯入備份或重置。' : LOST_NOTICE.zh[info.lost] ?? '',
      exported,confirm:sure};
  }
  function gearView() {
    const gear = ctx.gear;
    if (!gear) return {heroes:[],pieces:[],warning:'裝備資料不可用'};
    const list = gear.pieces(), who = {};
    const heroes = ['kirito','asuna'].map(id => {
      const slots = Object.entries(gear.worn(id)).map(([slot,p]) => { if (p) who[p.uid] = id; return {slot,label:slotNames[slot],piece:p}; });
      return {id,name:heroNames[id],strength:gear.strength(id),agility:gear.agility?.(id),load:Math.round(gear.load(id)*100)/100,capacity:gear.capacity(id),heavy:gear.heavy(id),attack:Math.round(gear.attack(id)*100),defense:gear.defense(id),slots};
    });
    return {warning:gear.warning || '',heroes,pieces:list.map(p => ({...p,wornBy:who[p.uid] ?? null,can:Object.fromEntries(['kirito','asuna'].map(h => [h,who[p.uid] === h ? '已穿戴' : gear.why(h,p.uid)])) })),hint:'武器、衣甲與飾品由回鉚鐵鋪與折帆裁縫舖購買、修補與強化；戰鬥中不能換裝。'};
  }
  const titles = {gear:'裝備',bag:'背包',log:'任務記錄',guide:'教學',save:'存檔',settings:'設定'};
  const own = ['gear','bag','log','guide','save','settings'];
  return {
    get opened() { return open; },
    get page() { return page; },
    open(to = 'bag') {
      open = true;
      page = own.includes(to) ? to : 'bag';
      if (page === 'guide') settings.set('guided',true);
      note = '';
      confirm = null; sure = false; exported = '';
      play('quest-page');
      return true;
    },
    close() { if (!open) return false; open = false; note = ''; confirm = null; sure = false; exported = ''; return true; },
    // The menu key and Esc: the rail of the SAO menu is always at hand, so it opens on the backpack and closes in one step.
    toggle() { return open ? this.close() : this.open(); },
    // The inventory key: the backpack page, or away again when it is already on.
    bag() { return open && page === 'bag' ? this.close() : this.open('bag'); },
    show(to) {
      if (!open) return false;
      if (to === 'skills' || to === 'map') { this.close(); ctx.go?.(to); return true; }
      if (!own.includes(to)) return false;
      page = to; note = ''; confirm = null; sure = false; exported = '';
      if (page === 'guide') settings.set('guided',true);
      play('quest-page');
      return true;
    },
    tab(id) { if (!open || page !== 'bag' || !tabs.some(([t]) => t === id)) return false; tab = id; picked = null; confirm = null; note = ''; return true; },
    // The tutorial page: `to` is the step to show, counted from 0. Reading it once marks the tutorial as seen.
    guide(to) { if (!open || page !== 'guide') return false; lesson = stepAt(to).at; settings.set('guided',true); return true; },
    filter(text) { if (!open || page !== 'bag') return false; query = String(text ?? '').trim().slice(0,20); return true; },
    sort(id) { if (!open || page !== 'bag' || !sorts.some(([s]) => s === id)) return false; settings.set('sort',id); return true; },
    select(id) { if (!open || page !== 'bag' || !find(id)) return false; picked = id; confirm = null; note = ''; return true; },
    use(id) {
      if (!open || page !== 'bag' || tab !== 'consumable' || !bag.count(id)) return false;
      const done = items.use(id);
      note = done.text;
      return done.ok;
    },
    // The first call asks, the second one with the same piece does it. Key items are never dropped.
    drop(id, all = false) {
      if (!open || page !== 'bag') return false;
      const item = find(id);
      if (!item) return false;
      if (tab === 'key' || item.keep || keepIds.includes(item.id)) { note = '關鍵物品不能丟棄'; play('inventory-full'); return false; }
      if (confirm?.id !== id || confirm.all !== all) { confirm = {id,all}; note = ''; return true; }
      const n = all ? item.count : 1;
      bag.remove(id,n);
      confirm = null;
      note = '丟棄了 '+item.name+' ×'+n;
      return true;
    },
    // Puts a consumable on a quick bar slot (1 to 3). One already on the bar moves; the slot it leaves gets the piece that was there.
    assign(slot, id) {
      if (!open || page !== 'bag' || !Number.isInteger(slot) || slot < 1 || slot > quickSlots || !consumables[id] || !bag.count(id)) return false;
      const quick = [...settings.get('quick')], from = quick.indexOf(id);
      if (from >= 0) quick[from] = quick[slot-1];
      quick[slot-1] = id;
      settings.set('quick',quick);
      note = consumables[id].name+'已放到快捷 '+slot+byDevice('（'+keyNames[slot-1]+'）','');
      return true;
    },
    // The save page. Export shows the text to copy; import takes a text and reloads the page when it was a save; reset asks twice.
    export() {
      if (!open || page !== 'save' || !ctx.save) return false;
      exported = ctx.save.exportText();
      note = ctx.save.info().lost ? LOST_NOTICE.zh.exported : '已產生存檔文字，請複製保存';
      return true;
    },
    import(text) {
      if (!open || page !== 'save' || !ctx.save) return false;
      const done = ctx.save.importText(String(text ?? '').trim());
      note = done.ok ? '已匯入，正在重新載入' : '匯入失敗：'+(ctx.save.info().lost ? unreadable : done.reason);
      if (done.ok) ctx.reload?.();
      return done.ok;
    },
    reset(cancel = false) {
      if (!open || page !== 'save' || !ctx.save) return false;
      if (cancel) { sure = false; note = ''; return true; }
      // Nothing is written while the earlier progress cannot be read, so there is nothing to confirm either.
      if (ctx.save.info().lost) { note = '沒有重置：'+unreadable; return false; }
      if (!sure) { sure = true; note = (ctx.save.info().newer ? '存檔來自較新的版本，重新整理頁面就能接續；重置會蓋掉它。' : '')+'再按一次「確定重置」會清除本層全部進度（設定保留）'; return true; }
      try { ctx.save.reset(ctx.keep); } catch (error) { note = error?.code === 'unread' ? '沒有重置：'+unreadable : '重置失敗'; sure = false; return false; }
      sure = false;
      note = '本層進度已重置，正在重新載入';
      ctx.reload?.();
      return true;
    },
    // Wear or take off: `hero` is 'kirito' or 'asuna'; a piece goes on by `uid`, off by its `slot`.
    equip({hero, uid, slot}) {
      if (!open || page !== 'gear' || !ctx.gear) return false;
      const done = uid != null ? ctx.gear.equip(hero,uid) : ctx.gear.unequip(hero,slot);
      note = done.text ?? '';
      play(done.ok ? 'quest-page' : 'inventory-full');
      return Boolean(done.ok);
    },
    setting(key, dir = 1) { return open && page === 'settings' && settings.step(key,dir); },
    view() {
      if (!open) return null;
      return {page,title:titles[page],note,gear:page === 'gear' ? gearView() : null,
        pages:pages.map(([id,label,hint]) => ({page:id,label,hint})),
        bag:page === 'bag' ? bagView() : null,log:page === 'log' ? logView() : null,save:page === 'save' ? saveView() : null,guide:page === 'guide' ? {...stepAt(lesson),titles:steps.map(s => s.title)} : null,settings:page === 'settings' ? settingsView() : null};
    }
  };
}
