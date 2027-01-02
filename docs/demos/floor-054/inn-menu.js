// MIT · ai_assisted: true · human_reviewed: true
// Read-only pantry for the Afterglow kitchen. It reads the basket view that
// life-core.js opened and never writes: no storage, no DOM, no tickets.
// Names stay in life.js, so each row carries ids only.

const BOUGHT='fish',PREFIX='054_fish_';

// '054_fish_pearl@good' → {species:'pearl',quality:'good'}. The stall fish has neither.
export function catchParts(id){
  if(id===BOUGHT)return {bought:true};
  const [species,quality='normal']=id.slice(PREFIX.length).split('@');
  return {bought:false,species,quality};
}

// basket: {fish:[ids in stock],count(id)}. held: ids set aside for this visit.
export function innMenu(basket,held=new Set()){
  const fish=basket.fish.map(id=>({id,...catchParts(id),count:basket.count(id),held:held.has(id)}));
  return {
    dawn:basket.count('dawn'),
    fish,
    // Only these may go into the pot. A held stack is never a fallback.
    usable:fish.filter(f=>!f.held).map(f=>f.id),
    held:fish.filter(f=>f.held).map(f=>f.id),
    bowls:{soup:basket.count('soup'),stew:basket.count('stew')}
  };
}

// The stew keeps the player's choice while it is still usable. Otherwise the
// first stack in pantry order, which life-core lists from stall fish to perfect.
export const pickCatch=(menu,wanted)=>menu.usable.includes(wanted)?wanted:menu.usable[0]||'';

// What one pot takes and what is left afterwards. null when it cannot be cooked.
export function pot(menu,dish,catchId){
  const id=dish==='soup'?'dawn':catchId;
  const have=dish==='soup'?menu.dawn:menu.usable.includes(id)?menu.fish.find(f=>f.id===id).count:0;
  return have>0?{id,use:1,left:have-1}:null;
}

// Why a dish cannot be started. '' when it can.
export function missing(menu,dish,catchId){
  if(pot(menu,dish,catchId))return '';
  return dish==='soup'?'flower':menu.fish.length?'held':'fish';
}
