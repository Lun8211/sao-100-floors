// What each hero has learned and how skilled they are, kept in the browser under floor-024:mastery. No DOM and no Three.js here.
// A skill that is not a starter is learned when its way (book, quest or guardian) has been walked and the proficiency in the weapon
// has reached the gate of that way. A save from before this record has every skill it could use kept, see `legacy`.
import { keys } from './store.js';
import { cap, need, weapon, sourceName, sourceOf, gainOf, bossFlag } from './mastery-data.js';

const olderKeys = ['learned','loadout','growth','flags','story','map'];

export function createMastery({heroes, store}) {
  const id = (hero, skill) => hero+':'+skill;
  // Read live: a hero may join the tables after this record (Yuuki is enlisted when the party is built).
  const starters = {has:key => { const [hero,skill] = key.split(':'); return Boolean(heroes[hero]?.skills.some((s,i) => s.id === skill && (i < 4 || s.starter))); }};
  const skillOf = (hero, skill) => heroes[hero]?.skills.find(s => s.id === skill);
  let record = null;
  try {
    const data = JSON.parse(store().getItem(keys.mastery));
    if (data?.version === 1 && data.prof && Array.isArray(data.read) && Array.isArray(data.qualified) && Array.isArray(data.learned)) record = data;
  } catch {}
  if (!record) {
    let old = false;
    try { old = olderKeys.some(k => store().getItem(keys[k]) !== null); } catch {}
    record = {version:1,legacy:old,prof:{},read:[],qualified:[],learned:[]};
    save();
  }
  function save() { try { store().setItem(keys.mastery,JSON.stringify(record)); } catch {} }
  let link = {flags:() => false,inYard:() => false,lend:() => {},tell:() => {}}, trial = null;
  const prof = hero => Math.min(cap,Math.max(0,Math.floor(record.prof[hero] ?? 0)));
  const has = (hero, skill) => starters.has(id(hero,skill)) || record.legacy || record.learned.includes(id(hero,skill));
  // Skills whose way is walked and whose proficiency is enough join the learned ones, once.
  function settle(hero) {
    const names = [];
    for (const key of record.qualified) {
      const [who,skill] = key.split(':');
      if (who !== hero || record.learned.includes(key)) continue;
      if (prof(hero) >= need[sourceOf(skill)]) { record.learned.push(key); names.push(skillOf(hero,skill).name); }
    }
    return names;
  }
  function done(hero, skill) {
    const key = id(hero,skill);
    if (!record.qualified.includes(key)) record.qualified.push(key);
    const names = settle(hero), notes = [];
    notes.push(has(hero,skill) ? '習得「'+skillOf(hero,skill).name+'」' : '已完成條件，熟練度達 '+need[sourceOf(skill)]+' 後習得「'+skillOf(hero,skill).name+'」');
    if (trial?.hero === hero && trial.id === skill) endTrial();
    save();
    return [...new Set([...notes,...names.filter(n => n !== skillOf(hero,skill).name).map(n => '習得「'+n+'」')])];
  }
  function endTrial() { if (trial) link.lend(trial.hero,null); trial = null; }
  function say(list) { list.forEach(link.tell); return list; }
  return {
    bind(more) { link = {...link,...more}; },
    get legacy() { return record.legacy; },
    has,
    proficiency:prof,
    weapon:hero => ({...weapon[hero],value:prof(hero),cap}),
    get trial() { return trial && {...trial}; },
    // What the book says about a skill: why it is open or shut, and what is the next thing to do.
    info(hero, skill) {
      const way = sourceOf(skill), key = id(hero,skill), name = sourceName[way], gate = need[way], value = prof(hero);
      if (starters.has(key)) return {state:'starter',way:'start',name:'初裝',gate:0,value,steps:[],action:null,learned:true};
      if (record.legacy || record.learned.includes(key)) return {state:'learned',way,name,gate,value,steps:[],action:null,learned:true,legacy:record.legacy};
      const walked = record.qualified.includes(key), read = record.read.includes(key), inYard = link.inYard(), beaten = link.flags(bossFlag);
      const steps = way === 'book' ? [['在帕納雷澤訓練場閱讀教材',read || walked],['在木人前用此招式完成一次教學預演',walked]]
        : way === 'quest' ? [['在訓練場向城鎮守衛接受試課，'+(skillOf(hero,skill).slot === 'guard' ? '成功彈刀一次' : '完成一次突進'),walked]]
        : [['擊敗撞鐘背甲',beaten],['回訓練場閱讀首領教材',walked]];
      steps.push(['熟練度達 '+gate+'（現在 '+value+'）',value >= gate && walked]);
      let action = null;
      if (!walked) {
        const label = way === 'book' ? (read ? '重做預演' : '閱讀教材') : way === 'quest' ? '接受試課' : '閱讀首領教材';
        const why = way === 'boss' && !beaten ? '尚未擊敗撞鐘背甲' : !inYard ? '要在帕納雷澤訓練場' : '';
        const mine = trial && trial.hero === hero && trial.id === skill;
        action = mine ? {label:'取消試用',can:true,cancel:true} : {label,can:!why,why};
      }
      return {state:walked ? 'waiting' : 'locked',way,name,gate,value,steps,action,learned:false,lent:Boolean(trial && trial.hero === hero && trial.id === skill)};
    },
    // The same in a few words for the list of the book: what is still missing, or '' when it is learned.
    brief(hero, skill) {
      if (has(hero,skill)) return '';
      const way = sourceOf(skill), gate = '熟練度 '+need[way];
      return record.qualified.includes(id(hero,skill)) ? gate+' 解鎖' : ({book:'讀教材',quest:'守衛試課',boss:'擊敗撞鐘背甲'})[way]+'＋'+gate;
    },
    // The button of the book for a skill that is not learned yet. Returns a text for the player, or '' when nothing happened.
    study(hero, skill) {
      const spec = skillOf(hero,skill), way = sourceOf(skill), key = id(hero,skill);
      if (!spec || has(hero,skill) || record.qualified.includes(key)) return '';
      if (trial?.hero === hero && trial.id === skill) { endTrial(); return '已取消試用'; }
      if (!link.inYard()) return '要在帕納雷澤訓練場';
      if (way === 'boss') {
        if (!link.flags(bossFlag)) return '尚未擊敗撞鐘背甲';
        return say(done(hero,skill))[0];
      }
      endTrial();
      if (way === 'book' && !record.read.includes(key)) { record.read.push(key); save(); }
      trial = {hero,id:skill,way};
      link.lend(hero,skill);
      return way === 'book' ? '已讀完教材。離開選單，在木人前用「'+spec.name+'」打中一次' : spec.slot === 'guard' ? '試課開始：用「'+spec.name+'」成功彈刀一次' : '試課開始：用「'+spec.name+'」完成一次突進';
    },
    // A cast of a skill that has come to its end: `foes` and `dummies` are the different hits it landed on each kind of target.
    cast({hero, skill, foes = 0, dummies = 0}) {
      const out = [], spec = skillOf(hero,skill);
      if (!spec) return out;
      if (foes > 0 && !(trial?.hero === hero && trial.id === skill)) {
        const before = prof(hero);
        record.prof[hero] = Math.min(cap,before+gainOf(foes));
        out.push(...settle(hero).map(n => '習得「'+n+'」'));
        save();
      }
      if (trial?.hero === hero && trial.id === skill) {
        if (trial.way === 'book' && dummies > 0) out.push(...done(hero,skill));
        else if (trial.way === 'quest' && spec.slot === 'dash') out.push(...done(hero,skill));
      }
      return say(out);
    },
    parried(hero) {
      if (trial?.hero === hero && trial.way === 'quest' && skillOf(hero,trial.id)?.slot === 'guard') return say(done(hero,trial.id));
      return [];
    },
    // Away from the yard the loan of a skill ends.
    check() { if (trial && !link.inYard()) { endTrial(); link.tell('離開訓練場，試用結束'); } },
    cancel() { endTrial(); }
  };
}
