// 四件常駐裝備，舊存檔缺少的欄位視為未強化。
export const cap = 12;
export const level = n => Number.isInteger(n) ? Math.max(0, Math.min(n, cap)) : 0;
export const mean = p => (level(p.wlv)+level(p.coat)+level(p.cuff)+level(p.sole))/4;
export function readiness(p) {
  const avg=mean(p);
  return '裝備均值 +'+avg+'／+10　'+(avg>=10?'可擊穿霜甲':'還差 '+(40-4*avg)+' 級，強攻至少 60 分鐘');
}
export const cooldown = seconds => seconds * .7;

// 全部傷害來源共用。保留六秒供閃避及重擊，不能靠掛機累積整場傷害。
export class FrostArmor {
  constructor(p,max) {
    this.active=mean(p)<10;
    this.rate=max/3600;
    this.credit=0;
  }
  advance(dt) {
    if(this.active) this.credit=Math.min(this.rate*6,this.credit+dt*this.rate);
  }
  take(n) {
    if(!this.active) return n;
    const damage=Math.min(n,Math.floor(this.credit+1e-8));
    this.credit-=damage;
    return damage;
  }
}
