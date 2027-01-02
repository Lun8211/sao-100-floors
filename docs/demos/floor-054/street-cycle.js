// MIT · ai_assisted: true · human_reviewed: false
// Read the floor's existing climate snapshot. Visual state never writes to the almanac or the save.
import {sunState} from '../../shared/sky/sky-core.js';

export const dryingTime=12*60000;
function smooth(a,b,x){
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

export function streetCycle(){
  let rainAt=-Infinity,previous=-Infinity,minute,solar;
  return function sample(c,mode,inTown){
    if(c.ms<previous)rainAt=-Infinity;
    previous=c.ms;
    // Only a shower witnessed by this session leaves a sheen. Winter precipitation
    // is already depicted as snow by seasons.js. No invented wet history after a reload.
    const rain=c.weather==='rain'&&c.season!=='winter';
    if(c.season==='winter')rainAt=-Infinity;
    if(rain)rainAt=c.ms;
    const residue=1-smooth(0,dryingTime,c.ms-rainAt);
    const step=Math.floor(c.ms/60000);
    if(minute!==step){minute=step;solar=sunState(step*60000+30000)}
    const enabled=inTown&&mode!=='A';
    const manual=enabled&&mode!=='auto';
    const {el,dir}=solar;
    // The same smooth horizon response applies to predawn light in the east.
    const night=enabled&&!manual?1-smooth(-9,1,el):0;
    const cloud=manual||!enabled?0:c.weather==='clear'?0:rain?1:.64;
    const dusk=!enabled?0:manual?1:(1-night)*(1-smooth(3,19,el))*(1-cloud*.74);
    const wet=!enabled?0:manual?Number(mode==='C'):residue;
    const active=enabled&&(manual||wet>0||night>0||dusk>0);
    return {mode,active,manual,wet,dusk,night,cloud,rain:rain&&!manual&&enabled,dir};
  };
}
