// 四件常駐裝備與鐵頷的銅甲。規則比照第 29 層：均值 +10 才打得穿，未達標時所有傷害共用一份額度，至少要打 60 分鐘。
export const cap=12;
export const level=n=>Number.isInteger(n)?Math.max(0,Math.min(n,cap)):0;
export const mean=G=>(level(G.p.wlv)+level(G.book?.vest)+level(G.book?.boots)+level(G.book?.band))/4;
export function readiness(G){
  const avg=mean(G);
  return '裝備均值 +'+avg+'／+10　'+(avg>=10?'可擊穿銅甲':'還差 '+(40-4*avg)+' 級，強攻至少 60 分鐘');
}
export const cooldown=seconds=>seconds*.7;
// 靴子前三階每階省 8%，之後每階 4%。滿階仍要留意體力
export const stride=n=>1-.08*Math.min(level(n),3)-.04*Math.max(0,level(n)-3);
export class BronzeArmor{
  constructor(G,max){this.active=mean(G)<10;this.rate=max/3600;this.credit=0;}
  // 最多攢六秒，夠閃避後補一次重擊，不能靠掛機累積
  advance(dt){if(this.active)this.credit=Math.min(this.rate*6,this.credit+dt*this.rate);}
  take(n){if(!this.active)return n;const d=Math.min(n,Math.floor(this.credit+1e-8));this.credit-=d;return d;}
}
