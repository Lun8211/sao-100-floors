// 每驛兩位居民的收攤工作。日夜沿用各人的故事對白，交班時間不變。
const shifts=[
 // 起點、日班、夜班、往攤位走的距離。左欄店員，右欄提籃人。
 [[26.4,'give','pull',1.55],[34.2,'give','yes',0]], // 挑穗、留種
 [[27.1,'pull','yes',1.23],[34.5,'wave','pull',0]], // 捲帆、關閘
 [[26.8,'yes','give',1.72],[34.1,'pull','give',0]], // 試輪、換軸
 [[27.4,'give','give',1.42],[34.7,'give','wave',0]], // 分餅、包餐
 [[26.2,'pull','pull',1.83],[34.3,'yes','pull',0]], // 收繩、巡夜
 [[27.3,'yes','wave',1.3],[34.6,'give','yes',0]], // 護卵、收燈
 [[26.6,'give','yes',1.64],[34.4,'yes','give',0]], // 淘砂、記帳
 [[27,'pull','give',1.49],[34.8,'yes','pull',0]] // 封蠟、核單
];
export function duty(i,j,t,night,out){
 const [start,day,dusk,length]=shifts[i][j],elapsed=t-start;
 if(!j&&t>23&&t<34){
  const u=Math.min(1,(t-23)/(start-23),(34-t)/(32-start));
  out.z+=length*u*u*(3-2*u);
  out.yaw=t<start-.2?0:t<start+1.7?-Math.PI/2:Math.PI
 }
 out.task=elapsed>=0&&elapsed<1.7?(night?dusk:day):null;
 return out
}
// 只有往對方靠近才讓路。交談與固定崗位優先，接著是提籃隊伍，再按差事編號通行。
export function yieldsTo(w,actor,x,z,carrier=false){
 const ahead=o=>{
  const dx=o.x-actor.x,dz=o.z-actor.z;
  return dx*dx+dz*dz<1.22**2&&dx*(x-actor.x)+dz*(z-actor.z)>1e-7
 };
 if(!carrier)for(const a of w.walkers||[])if(a.h.root.visible&&ahead(a))return true;
 for(const m of w.residents||[]){
  if(m===actor||!ahead(m))continue;
  if(!m.job||m.id===w.speaker||m.wait||(!carrier&&m.n<actor.n))return true
 }
 return false
}
