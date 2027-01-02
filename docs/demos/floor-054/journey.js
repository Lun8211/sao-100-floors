// ai_assisted: true · human_reviewed: true
import { openSave, getFlag, idbAdapter, memoryAdapter, devFromURL, SLOT, SWAP_KEY } from '../../shared/aincrad-save/save.js';

const flag = key => 'flag_f054_' + key;
const guards = 'item-f054-hem-guards';
const fittings = ['receipt','short','long'];
const routes = ['raid','teach'];
const endings = ['shared','split'];
const needs = {
  cleared:['sample'],
  short:['receipt'], long:['receipt'], shared:fittings, split:fittings,
  pocket:['lining'], sheet:['folded'],
  sketch:['brief'], glint:['sketch'], moons:['glint']
};
const awards = {cleared:1200, shared:850, split:850, pocket:180, sheet:160};
// Older saves can already be in the party, inside the gallery or past the fight.
// Infer the briefing for those players without writing any missing flags.
const briefed = has => has('brief') || routes.some(has) || has('sample') || has('cleared');

// Never replace a damaged/newer save. Practice runs have no channel, legacy mirror or persistent adapter.
export async function journey(trial=false) {
  const options = {floor:54, handle:'Kirito', mirror:false, fallback:'readonly'};
  const temporary = () => openSave({...options,adapter:memoryAdapter(),channel:null,legacy:null,dev:false});
  // The one-life trial never connects to the shared save. Same isolation as practice.
  let practice = trial || devFromURL() || new URLSearchParams(location.search).has('practice');
  // Keep the screen's swap number across reconnects. Capture both keys in
  // the shared adapter's own transaction, without a separate preflight read.
  let screenSwap, transaction, retry, stale=false;
  function connect(){
    let store;
    try { store=idbAdapter(); } catch { store=idbAdapter({indexedDB:null}); }
    return openSave({...options,adapter:{
      ...store,
      async read(key,also){
        const pair=await store.read(key,also);
        if(key===SLOT && also===SWAP_KEY)screenSwap=pair[1];
        return pair;
      },
      update(fn,key,also){
        return store.update((raw,swap)=>{
          transaction={raw,swap};
          try { return fn(raw,swap); } finally { transaction=undefined; }
        },key,also);
      }
    }});
  }
  let slot = practice ? temporary() : connect();
  let loaded = await slot.load();
  if (!['empty','ok'].includes(loaded.status) || !loaded.persistent) {
    slot.close(); slot = temporary(); loaded = await slot.load(); practice = true;
  }
  let doc = loaded.doc;
  if (trial) {
    // Straight to the muster point: briefed, paired with Rain, arch and both gates open.
    const seeded = await slot.patch(w=>{
      for(const key of ['brief','raid','sample'])w.setFlag(flag(key),true);
      w.setWorld({scene:'town',checkpoint:'north',phase:'morning',raidSize:2,potions:4,
        welcomeSeen:true,invitation:true,firstDance:'rain',lift:true,brake:true});
      return true;
    });
    if(!seeded.ok)throw Error('trial: '+(seeded.reason||seeded.status));
    doc = seeded.doc;
  }
  // A save slot is shared, a fight belongs to this page. Only a committed
  // entry or a reload of that encounter can establish our party size.
  const initial=doc?.floor054_world;
  let fightingSize=initial?.scene==='boss'&&initial.checkpoint==='entry'
    ? initial.raidSize??2 : null;
  const cleared = data => data?.progression?.cleared_bosses?.includes(54) === true;
  const has = k => !!getFlag(doc,flag(k)) || (k==='cleared'&&cleared(doc));
  return {
    has, practice, trial,
    get cuffs(){return doc?.inventory?.items.find(x=>x.item_id===guards&&x.category==='equipment')},
    get equipped(){return doc?.inventory?.equipped?.accessory===guards},
    get accessory(){return doc?.inventory?.equipped?.accessory??null},
    get name(){return doc?.player?.handle || options.handle},
    get world(){return doc?.floor054_world || {}},
    get col(){return doc?.player?.col ?? 0},
    get briefed(){return briefed(has)},
    get complete(){return has('cleared')},
    get coatComplete(){return endings.some(has)},
    close(){slot.close()},
    async record(key, changes = {}) {
      if(trial&&(key!==null&&key!=='drink'||changes.raidSize!==undefined&&changes.raidSize!==2||
        Object.keys(changes).some(k=>!['visit','discovered','scene','checkpoint','raidSize'].includes(k))))return false;
      if(stale)throw Error('replaced');
      let attempted;
      const entering=key===null&&changes.scene==='boss'&&changes.checkpoint==='entry';
      const result = await slot.patch(w=>{
        const known = name=>!!w.flag(flag(name)) || (name==='cleared'&&cleared(w.get()));
        attempted=transaction;
        if(retry){
          // A byte-identical import still changes the swap number. On the
          // same save, never replay a failed action over newer progress.
          if(screenSwap===undefined || attempted.swap!==screenSwap)throw Error('replaced');
          if(attempted.raw!==retry.raw){
            const retreat=key===null&&changes.scene==='tower'&&changes.checkpoint==='door';
            if((entering||retreat)&&known('cleared'))return false; // #1097: sync the winner
            throw Error('replaced');
          }
        }
        // Test both decisions against the transaction's latest flags, including other tabs.
        if(key==='wear'||key==='remove'){
          // A second tab can change the slot while the inspection is open.
          const slot=w.get().inventory.equipped?.accessory??null;
          if(slot!==changes.expected||!known('cleared'))return false;
          if(key==='remove'&&slot!==guards)return false;
          return w.equip('accessory',key==='wear'?guards:null);
        }
        // A stale fighter may also attempt to consume a potion. Stop that
        // action before deducting inventory or marking anything as visited.
        if(fightingSize!==null&&!has('cleared')&&known('cleared'))return false;
        if (key && known(key)) return false;
        // Check the latest document on every attempt. The two combat-only
        // transitions (start and retreat) are invalid after any victory,
        // even if an unrelated autosave has already refreshed this page.
        if(key===null&&changes.scene&&known('cleared')){
          const retreat=changes.scene==='tower'&&changes.checkpoint==='door';
          if(entering||retreat||!has('cleared'))return false;
        }
        if (endings.includes(key) && endings.some(known)) return false;
        if (key==='brief' && briefed(known)) return false;
        // The partner is local to this outing. Never mint a second quest
        // flag or overwrite another tab's already committed first dance.
        const world=w.world()||{};
        if (key==='dance') {
          if(world.firstDance || routes.some(known) || known('cleared'))return false;
          if(!known('brief') || !world.invitation || !['rain','boat'].includes(changes.firstDance))
            throw Error('Missing invitation or partner');
          w.setWorld({...world,firstDance:changes.firstDance});
          return true;
        }
        if (Object.hasOwn(changes,'firstDance') || (key!=='brief'&&Object.hasOwn(changes,'invitation')))
          throw Error('Invalid dance state');
        if (['sketch','glint','moons'].includes(key) && !['rain','boat'].includes(world.firstDance))
          throw Error('Missing first dance');
        if (routes.includes(key)) {
          if(world.invitation&&!world.firstDance)throw Error('Attend the Starfin Ball first');
          if (routes.some(known) || known('cleared')) return false;
          if (!known('brief') && !known('sample')) throw Error('Missing prerequisite');
        }
        if (key && needs[key]?.some(k=>!known(k))) throw Error('Missing prerequisite');
        // The arch records a completed handoff. Neither worker's fitting is a prerequisite.
        if ((key==='sample' || key==='cleared') && routes.filter(known).length!==1) throw Error('Missing prerequisite');
        const state = {...w.world(), ...changes};
        if('raidSize' in changes&&(![2,6,36].includes(changes.raidSize)||!entering))throw Error('Invalid raid size');
        if('result' in changes&&key!=='cleared')throw Error('Unexpected battle result');
        if(key==='cleared'){
          const size=fightingSize??world.raidSize??2;
          if(![2,6,36].includes(size))throw Error('Invalid raid size');
          const result=changes.result??(size===2?{size,playerLast:true,playerDamage:25200,aiDamage:0}:null);
          if(!result||result.size!==size||typeof result.playerLast!=='boolean'||
            ![result.playerDamage,result.aiDamage].every(n=>Number.isSafeInteger(n)&&n>=0)||
            result.playerDamage+result.aiDamage!==25200||!(result.playerLast?result.playerDamage:result.aiDamage)||
            size===2&&result.aiDamage!==0)throw Error('Invalid contribution');
          const {playerLast,playerDamage,aiDamage}=result;
          const exp=Math.round(2000*playerDamage/25200*(playerLast?1.15:1));
          // Legacy duo saves without a contribution table also omit raidSize.
          if(fightingSize!==null && (changes.result || world.raidSize!==undefined))state.raidSize=size;
          state.result={size,playerLast,playerDamage,aiDamage,exp};
        }
        const {discovered=[]}=changes;
        delete state.discovered;
        if (changes.visit||discovered.length){
          const before=Array.isArray(world.visits)?world.visits:[];
          state.visits=[...new Set([...before,...discovered,changes.visit].filter(Boolean))];
          delete state.visit;
        }
        if (key === 'rest') {
          if (!w.addCol(known('split') ? -2100 : -2400)) throw Error('Insufficient Col');
        } else if (key === 'drink') {
          const {potions:count=4} = w.world() || {};
          if(!Number.isSafeInteger(count)||count>4||count<0) throw Error('Invalid potion count');
          if(count < 1) return false;
          state.potions = count-1;
        } else if(key) {
          w.setFlag(flag(key),true);
          if(awards[key]&&!w.addCol(awards[key])) throw Error('Col overflow');
          if(key==='cleared'){
            w.clearBoss();
            if(state.result.exp&&!w.addExp(state.result.exp)) throw Error('EXP overflow');
            if(state.result.playerLast&&w.addLastAttackBonus(guards)) w.addItem(guards,1,{category:'equipment',durability:360,durability_max:360,weight_kg:.48,slot:'accessory',modifiers:{carry_kg:2},
              name_zh:'月桂護腕',name_en:'Laurel Cuffs'});
          }
        }
        // Older paired completions did not have a contribution table.
        if(key==='cleared'&&!changes.result)delete state.result;
        w.setWorld(state);
        w.enterFloor({scene:state.scene || 'town',safePoint:state.checkpoint || 'washhouse'});
        return true;
      });
      if(!result.ok){
        if(result.reason==='replaced')stale=true;
        if(!practice && result.status==='readonly' && result.reason==='storage'){
          // Preserve the first failed transaction across repeated failures.
          // If it never reached our callback, use the last displayed save.
          retry??=attempted??{raw:doc?JSON.stringify(doc):null};
          slot.close();
          slot=connect();
        }
        throw Error(result.reason||result.status);
      }
      retry=null;
      doc = result.doc;
      if(has('cleared'))fightingSize=null;
      else if(result.value && changes.scene){
        fightingSize=entering ? doc.floor054_world.raidSize??2 : null;
      }
      return result.value;
    }
  };
}
