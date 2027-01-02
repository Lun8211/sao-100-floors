// MIT · ai_assisted: true · human_reviewed: false
import {createFishing,eligibleFish} from '../../shared/minigames/fishing.js';
import {grantToInventory} from '../../shared/minigames/core.js';
import {creelTransaction} from './creel-store.js';
import {createLifeSkills} from '../../shared/life-skills/life-skills.js';

export function lakeFish({season,weather,hour},distance=20){
  const base={zones:['lake'],wait:[1.8,3.1],nibbles:[1,2],biteWindow:1.25,pattern:['swim','dart','rest','swim'],strength:.75,rarity:'uncommon'};
  const school=[
    ['pearl','珠鱗鯽','Pearl dace',[14,26],{rarity:'common'}],
    ['sun','向陽鰷','Sunlit minnow',[10,19],{weather:['clear'],hours:[6,18],strength:.55}],
    ['veil','紗鯉','Veil carp',[23,54],{weather:['rain','overcast'],minCast:8,strength:.94}],
    ['star','星斑鱒','Star trout',[29,52],{hours:[18,6],minCast:12,rarity:'rare',strength:1}],
    ['gold','金花鱸','Golden perch',[22,34],{seasons:['spring','summer'],minCast:season==='summer'?0:5}],
    ['red','赤穗鯛','Redfin bream',[25,44],{seasons:['autumn','winter'],minCast:9}]
  ].filter(f=>!f[4].seasons||f[4].seasons.includes(season))
   .map(([id,name,en,size,attrs])=>({...base,id,name,en,item:'054_fish_'+id,size,...attrs}));
  return eligibleFish(school,{zone:'lake',weather,hour,distance});
}
export function cast(c,seed){
  return createFishing({species:lakeFish(c),zone:'lake',weather:c.weather,hour:c.hour,rod:{reel:2.5},seed});
}

const book='laurel-054-creel-v1';
const slotCount=64,legacyLimit=256;
const tag='cast:';
const oldTicket=/^\d+-\d+-\d+-\d+$/;
const validId=id=>typeof id==='string'&&id.length>0&&id.length<=96;
const ids=(a,limit)=>Array.isArray(a)&&a.length<=limit&&a.every(validId)&&new Set(a).size===a.length;
const isCatch=r=>r&&['success','skipped'].includes(r.status)&&
  ['poor','normal','good','perfect'].includes(r.quality)&&
  ['pearl','sun','veil','star','gold','red'].includes(r.species)&&
  r.item==='054_fish_'+r.species&&(r.amount??1)===1;

// The tower save never owns the fishing side activity. A ticket can pay
// only while present in open. Removing the ticket and granting XP/items
// are one storage write. History can roll over without reopening a ticket.
export function creel(practice){
  let memory=null;
  function read(raw){
    const skills=createLifeSkills();
    if(raw==null)return {data:{v:2,rev:0,open:[],recent:[],legacy:[]},skills};
    const data=JSON.parse(raw);
    if(!data||!ids(data.recent,slotCount)||!skills.load(data.skills))throw Error('Invalid creel');
    if(data.v===undefined){
      // The original UI made four-word random IDs. All such IDs are
      // retired, including ones no longer visible in v1 history.
      data.v=2;data.rev=0;data.open=[];data.legacy=data.recent.filter(id=>!oldTicket.test(id));
    }
    if(data.v!==2||!Number.isSafeInteger(data.rev)||data.rev<0||!ids(data.legacy,legacyLimit)||!ids(data.open,slotCount)||
       data.open.some(id=>!id.startsWith(tag)||data.recent.includes(id))){
      throw Error('Invalid cast ledger');
    }
    return {data,skills};
  }
  const raw=()=>practice?memory:localStorage.getItem(book);
  function mirror(write){
    // A best-effort mirror for existing readers. Never overwrite a
    // corrupt/future save or a newer revision, even if a tab was asleep.
    try{
      const latest=read(raw()).data;
      if(latest.rev<JSON.parse(write).rev)localStorage.setItem(book,write);
    }catch{/* An unavailable mirror cannot undo a committed IDB transaction. */}
  }
  async function transaction(edit,readOnly=false){
    function change(text){
      const {data,skills}=read(text);
      if(!edit)return {value:skills.proficiency.xp('fishing')};
      const value=edit(data,skills);
      if(readOnly)return {value};
      if(!value)return {value:false};
      if(!Number.isSafeInteger(++data.rev))throw Error('Invalid revision');
      data.skills=skills.toJSON();
      return {value,write:JSON.stringify(data)};
    }
    if(!practice&&typeof window!=='undefined'){
      const {value,write}=await creelTransaction(book,change);
      if(write)mirror(write);
      return value;
    }
    // Single-process memory and command-line storage adapters.
    const {value,write}=change(raw());
    if(write){
      if(practice)memory=write;else localStorage.setItem(book,write);
    }
    return value;
  }
  return {
    total(){try{return read(raw()).skills.proficiency.xp('fishing')}catch{return '—'}},
    balance(){return transaction(null)},
    // Read and commit the garden, market and inn with the same atomic
    // transaction as the fish bag. A concurrent catch must not be lost.
    basket(){
      return transaction(({rev,life},skills)=>({rev,life,skills:skills.toJSON()}),true);
    },
    commitBasket(snapshot){
      return transaction((data,skills)=>{
        if(data.rev!==snapshot.rev||!skills.load(snapshot.skills))return false;
        data.life=snapshot.life;
        return true;
      });
    },
    issue(){
      return transaction(data=>{
        const id=tag+crypto.getRandomValues(new Uint32Array(4)).join('-');
        // Abandoned tabs cannot grow the list. Only concurrently open
        // tickets count towards the bound, not completed catches.
        data.open.push(id);
        if(data.open.length>slotCount)data.open.shift();
        return id;
      });
    },
    cancel(id){
      return transaction(data=>{
        const index=data.open.indexOf(id);
        if(index<0)return false;
        data.open.splice(index,1);
        return true;
      });
    },
    async land(id,result){
      if(!validId(id)||!isCatch(result))return false;
      const outcome={...result};
      return transaction((data,skills)=>{
        if(id.startsWith(tag)){
          const index=data.open.indexOf(id);
          if(index<0)return false;
          data.open.splice(index,1);
        }else{
          // Compatibility for callers of the original named-result API.
          // Never recycle these labels. New UI casts always use issue().
          if(oldTicket.test(id)||data.legacy.includes(id)||data.legacy.length>=legacyLimit)return false;
          data.legacy.push(id);
        }
        if(!Number.isSafeInteger(skills.proficiency.xp('fishing')+1))throw Error('Invalid skill level');
        if(!grantToInventory(skills.inventory,outcome,{proficiency:skills.proficiency,kind:'fishing'}).ok)return false;
        data.recent=[...data.recent.slice(1-slotCount),id];
        return true;
      });
    }
  };
}
