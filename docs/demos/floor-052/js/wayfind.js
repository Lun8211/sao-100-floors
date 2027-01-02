// 整層的指路：十六條路連成一張網，從目的地往回算一次距離，走到哪裡都知道下一段往哪走。不需要畫面，可以直接測（做法沿用第 29 層 v0.55）
import {roads,regions,stops,hamlets,sights,gates,edgeOf} from './land.js';
// 走路能去的地方：主城、八區、村子和路站
export const goals=()=>[
 {id:'town',kind:'city',x:0,z:172,zh:'懸穀城',en:'Hanging Granaries'},
 ...regions.map(q=>({id:'r'+q.i,kind:'region',sea:q.i,x:q.x,z:q.z})),
 ...hamlets.map(s=>({id:s.id,kind:'hamlet',x:s.x,z:s.z,zh:s.zh,en:s.en})),
 ...stops.map(s=>({id:s.id,kind:'stop',x:s.x,z:s.z,zh:s.zh,en:s.en})),
 ...sights.map(s=>({id:s.id,kind:'sight',x:s.x,z:s.z,zh:s.zh,en:s.en}))];
let N=null,E=null;
function net(){
 if(N)return;N=[];E=[];const at=new Map(),add=(x,z)=>{const k=Math.round(x/3)+','+Math.round(z/3);if(at.has(k))return at.get(k);const i=N.push([x,z])-1;E.push([]);at.set(k,i);return i},
  link=(a,b,w=1)=>{if(a===b)return;const d=Math.hypot(N[a][0]-N[b][0],N[a][1]-N[b][1])*w;E[a].push([b,d]);E[b].push([a,d])};
 // 直線那幾段也每 24 公尺放一點，走到一半才不會以為越走越遠
 const chain=(a,b,w=1)=>{const [p,q]=[N[a],N[b]],n=Math.max(1,Math.round(Math.hypot(p[0]-q[0],p[1]-q[1])/24));let k=a;for(let i=1;i<=n;i++){const m=i===n?b:add(p[0]+(q[0]-p[0])*i/n,p[1]+(q[1]-p[1])*i/n);link(k,m,w);k=m}};
 const starts=[];
 for(const {line,way} of roads()){let p=-1;line.forEach(([x,,z],i)=>{const k=add(x,z);if(p>=0)link(p,k);p=k;if(!i&&edgeOf(x,z)<330)starts.push([k,way.id])})}
 // 一區裡面走直線到中央再出去
 for(const q of regions){const c=add(q.x,q.z);for(const s of gates(q.i))chain(c,add(q.x,q.z+s*300))}
 // 主城裡面：南門、東倉、風篩場走街道；塔後那條要先過峽谷，繞斷橋過去
 const town=add(0,128);for(const [k,id] of starts)if(id==='south'){const a=add(7.5,150);chain(town,a);chain(a,k)}else if(id!=='north')chain(town,k,1.05);else{const a=add(-205,46),b=add(-205,-27),c=add(-66,-26),d=add(0,-112);chain(town,a,1.1);chain(a,b);chain(b,c);chain(c,d);link(d,k)}
}
const near=(x,z,want)=>{let b=-1,d=1e18;N.forEach(([a,c],i)=>{const e=(a-x)**2+(c-z)**2;if(e<d&&(!want||want(i))){d=e;b=i}});return [b,Math.sqrt(d)]};
export function plan(goal){
 net();const [root]=near(goal.x,goal.z),D=new Float64Array(N.length).fill(1e12),next=new Int32Array(N.length).fill(-1),Q=[[0,root]];D[root]=0;
 while(Q.length){let m=0;for(let i=1;i<Q.length;i++)if(Q[i][0]<Q[m][0])m=i;const [d,a]=Q.splice(m,1)[0];if(d>D[a])continue;for(const [b,w] of E[a])if(d+w<D[b]){D[b]=d+w;next[b]=a;Q.push([d+w,b])}}
 return {goal,D,next,
  // 從這裡出發：先回到路上，再沿路往前看 ahead 公尺。回傳那一點和全程剩多遠
  lead(x,z,ahead=70){
   let b=-1,s=1e18;N.forEach(([a,c],i)=>{const e=Math.hypot(a-x,c-z),q=(e<40?e:40+(e-40)*5)+D[i];if(e<1400&&q<s){s=q;b=i}});if(b<0)return null;
   let k=b,left=ahead-Math.hypot(N[b][0]-x,N[b][1]-z);while(left>0&&next[k]>=0){left-=Math.hypot(N[k][0]-N[next[k]][0],N[k][1]-N[next[k]][1]);k=next[k]}
   return {x:next[k]<0?goal.x:N[k][0],z:next[k]<0?goal.z:N[k][1],left:Math.hypot(N[b][0]-x,N[b][1]-z)+D[b]}
  }}
}
export const size=()=>{net();return {nodes:N.length,links:E.reduce((a,e)=>a+e.length,0)/2}};
