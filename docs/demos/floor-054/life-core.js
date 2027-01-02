// MIT · ai_assisted: true · human_reviewed: false
// A stall ticket is local festival scrip. It never touches the tower wallet.
import {createLifeSkills} from '../../shared/life-skills/life-skills.js';
import {createShop} from '../../shared/shop/shop.js';
import {createCooking} from '../../shared/minigames/cooking.js';
import {craftWithOutcome,GRADES,itemIdFor} from '../../shared/minigames/core.js';

const petals=['dawn','dusk'],dishes=['soup','stew'];
const fishTypes=['pearl','sun','veil','star','gold','red'];
const stock={dawn:{price:2,base:2},dusk:{price:2,base:2},fish:{price:3}};
const plants=petals.map(id=>({id,item:id,amount:2,durationMs:1250,respawnMs:8500}));
const crowns=petals.map(id=>({id,kind:'weave',inputs:{[id]:2},output:{item:'crown-'+id}}));

export function simmer(item){
  return createCooking({difficulty:'easy',dish:{id:item,item,vessel:'pot',steps:[
    {do:'chop',count:3},{do:'heat',band:'mid',secs:.8},{do:'serve',at:.14}
  ]}});
}

export async function openBasket(bag,now=Date.now){
  const saved=await bag.basket();
  const data=saved.life===undefined?{v:1,tickets:4,worn:''}:saved.life;
  if(data?.v!==1||!Number.isSafeInteger(data.tickets)||data.tickets<0||
    !['',...petals].includes(data.worn))throw Error('Invalid festival record');
  const inventory=saved.skills.inventory;
  // Never consume a rare or high-grade catch silently. Players select the
  // exact species and grade in the kitchen before committing.
  const fish=['fish',...GRADES.flatMap(q=>fishTypes.map(id=>itemIdFor('054_fish_'+id,q)))].filter(id=>inventory[id]);
  const recipes=[...crowns,{id:'soup',inputs:{dawn:1},output:{item:'soup'},kind:'cook'},
    ...fish.map(id=>({id,inputs:{[id]:1},output:{item:'stew'},kind:'cook'}))];
  const skill=createLifeSkills({nodes:plants,recipes,now,effects:{soup:{heal:true},stew:{heal:true}}});
  if(!skill.load(saved.skills))throw Error('Cannot load festival skills');
  const {inventory:inv,gather,proficiency}=skill;
  if(data.worn&&!inv.count('crown-'+data.worn))throw Error('Missing crown');
  const market=createShop({id:'054-moon-stall',inventory:inv,now,shelf:stock,
    wallet:{col:()=>data.tickets,add:n=>{data.tickets+=n}}});
  // Unlimited stock. No shop-specific state to reload. The persisted creel
  // revision is our transaction key for all stalls and all tabs.
  let committed=false;
  async function apply(job,{catchId,meal}={}){
    const [action,id]=job.split(':');
    if(committed)return false;
    const flower=petals.includes(id);
    let result;
    if(action==='pick'&&flower&&gather.active?.nodeId===id)result=gather.complete();
    if(action==='weave'&&flower&&!inv.count('crown-'+id)){
      result=skill.recipes.craft(id);
      if(result.ok)data.worn=id;
    }
    if(action==='wear'&&flower&&inv.count('crown-'+id)){
      data.worn=data.worn===id?'':id;
      result={ok:true};
    }
    if((action==='buy'&&(flower||id==='fish'))||(action==='sell'&&flower)){
      result=market[action](id,1,{txId:'stall-'+saved.rev});
    }
    if(action==='cook'&&dishes.includes(id)&&meal?.item===id&&GRADES.includes(meal.quality)){
      const recipe=id==='soup'?id:fish.includes(catchId)?catchId:null;
      result=craftWithOutcome(skill.recipes,recipes,recipe,{status:meal.status,quality:meal.quality});
    }
    if(action==='eat'&&dishes.includes(id))result=skill.use.use(id);
    if(!result?.ok||!Number.isSafeInteger(data.tickets))return false;
    committed=true;
    const updated=await bag.commitBasket({rev:saved.rev,skills:skill.toJSON(),life:data});
    return updated?result:false;
  }
  return {gather,apply,fish,count:inv.count,quote:market.quote,xp:proficiency.xp,
    worn:data.worn,tickets:data.tickets,readyAt:skill.gather.toJSON().readyAt};
}
