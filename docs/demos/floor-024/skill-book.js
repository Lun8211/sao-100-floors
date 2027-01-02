// What the skill book shows and does. The interface draws view(), the game plays the skill that demo() names. No DOM here.
import { slots } from './combat-data.js';
import { begin, limbAt } from './moves.js';
import { notes, sources } from './skill-notes.js';

const calming = 480; // steps after the last blow
const kinds = {dash:'突進',main:'主力',guard:'防守',burst:'大招'};
const cooldowns = {dash:'6 秒',main:'4 秒',guard:'放下後 1 秒',burst:'集滿能量，施放前有招式特寫'};

// Why a hero cannot change skills: `since` steps after the last blow, or inside a match with this name.
export function refusal(since, match = '') {
  if (match) return match+'中不能更換';
  return since < calming ? '戰鬥剛結束，'+Math.ceil((calming-since)/60)+' 秒後才能更換' : '';
}
// How far in front of the start a skill still reaches, in metres.
export function reachOf(hero, skill) {
  if (skill.area) return (skill.dash ?? 0)+skill.area;
  const move = begin(skill,hero.ready);
  let far = 0;
  skill.hits.forEach(([from,to],i) => {
    const by = [skill.by].flat()[i] ?? [skill.by].flat()[0];
    for (let t = from; t <= to; t++) far = Math.max(far,limbAt(hero,move,t,by)[1][0]);
  });
  return far+Math.max(...skill.path.map(k => k.step ?? 0));
}

export function createBook({heroes, loadout, blocked, equip, room = () => 0, mastery = null}) {
  let open = false, slot = slots[0], chosen = null, played = 0, asked = false, said = '';
  const pick = (hero, id) => { said = ''; chosen = id; played++; asked = false; slot = heroes[hero].skills.find(s => s.id === id).slot; };
  const worn = (hero, s = slot) => loadout.kit(hero)[slots.indexOf(s)];
  const current = hero => heroes[hero].skills.find(s => s.id === chosen) ?? worn(hero);
  return {
    get open() { return open; },
    toggle(hero) { if (!open) pick(hero,worn(hero).id); open = !open; },
    close() { const was = open; open = false; return was; },
    // Another hero shows the same slot.
    slot(hero, to) { if (!slots.includes(to)) return false; pick(hero,worn(hero,to).id); },
    pick(hero, id) { if (!heroes[hero].skills.some(s => s.id === id)) return false; pick(hero,id); },
    // Puts the chosen skill in reserve (one of the extra slots) or takes it out of it again.
    keep(hero) { return loadout.keep(hero,current(hero).id,room()); },
    again() { played++; asked = true; },
    // The button for a skill that is not learned: reads the book, takes the trial or gives the loan back. Returns the words for the player.
    study(hero) { said = mastery?.study(hero,current(hero).id) ?? ''; return Boolean(said); },
    equip(hero) {
      if (mastery && !mastery.has(hero,current(hero).id)) return false;
      const skill = !blocked() && loadout.equip(hero,current(hero).id);
      if (!skill) return false;
      equip(skill,hero);
    },
    // The skill to play beside the page. turn grows whenever it is to start anew, asked says that the player pressed for it.
    demo:hero => open ? {skill:current(hero),turn:played,asked} : null,
    view(hero) {
      if (!open) return null;
      const skill = current(hero), [original,source,text] = notes[skill.id], refused = blocked();
      const reserve = loadout.reserve(hero,room()), stored = reserve.some(s => s.id === skill.id);
      return {slot,slots:slots.map(s => ({slot:s,kind:kinds[s],name:worn(hero,s).name})),
        reserve:{room:room(),list:Array.from({length:room()},(_,i) => reserve[i] ? {id:reserve[i].id,name:reserve[i].name,chosen:reserve[i].id === skill.id} : null)},
        list:heroes[hero].skills.filter(s => s.slot === slot).map(({id,name}) => ({id,name,original:notes[id][0],worn:worn(hero).id === id,chosen:id === skill.id,locked:mastery ? !mastery.has(hero,id) : false,unlock:mastery?.brief(hero,id) ?? ''})),
        skill:{id:skill.id,name:skill.name,original,source:sources[source],text,worn:worn(hero).id === skill.id,facts:[
          ['類別',kinds[skill.slot]],
          ...(skill.guard ? [['減傷',Math.round((1-skill.factor)*100)+'%'],['彈刀',(skill.parry/60).toFixed(2)+' 秒']]
            : [['擊數',String(skill.hits.length)],['距離',reachOf(heroes[hero],skill).toFixed(1)+' m']]),
          [skill.slot === 'burst' ? '條件' : '冷卻',cooldowns[skill.slot]]]},
        learn:mastery ? {...mastery.info(hero,skill.id),weapon:mastery.weapon(hero)} : null,
        keep:{stored,can:stored || ((!mastery || mastery.has(hero,skill.id)) && worn(hero,skill.slot).id !== skill.id && reserve.length < room()),room:room()},
        note:said,blocked:refused};
    }
  };
}
