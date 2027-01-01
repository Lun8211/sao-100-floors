// MIT · ai_assisted: true · human_reviewed: true
// Experiment, loaded only for ?wayhome=1. A pure planner over country.js. It reads
// the journal through exits() on every call and keeps no table, map copy or state.
import {links,exits} from './country.js';
// Fewest roads first. Then the unrounded metres, and within 1e-7 the lower road IDs from the front.
function better(a,b){
 if(a.roads.length!==b.roads.length)return a.roads.length<b.roads.length;
 if(Math.abs(a.d-b.d)>1e-7)return a.d<b.d;
 for(let i=0;i<a.roads.length;i++)if(a.roads[i]!==b.roads[i])return a.roads[i]<b.roads[i];
 return false;
}
// Road IDs from one place to another. [] when already there, null when no open road connects them.
export function route(from,to,journal,legOnly=false){
 let best=null;
 // shortcut: tries every simple path, fine for 8 places and 9 roads. Use a queue if the map grows.
 (function walk(at,roads,d,seen){
  if(at===to){if(!best||better({roads,d},best))best={roads,d};return}
  for(const q of exits(at,journal,legOnly))if(q.open&&!seen.includes(q.key))
   walk(q.key,[...roads,q.id],d+links[q.id].length,[...seen,q.key]);
 })(from,[],0,[from]);
 return best&&best.roads;
}
