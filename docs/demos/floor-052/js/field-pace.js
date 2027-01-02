// 與第 29 層相同的慢幀保護。只計正在玩的時間，選單與切回頁面的間隔不列入。
export function fieldPace(base,on,apply){
 let restricted=false,slow=0,stable=0,recovered=Infinity,hold=0;
 function reset(t){slow=stable=0;base.reset(t)}
 return {reset,sample(t,ms){
  if(!on)return;
  if(!(ms>0&&ms<2000)){reset(t);return}
  if(!restricted){
   recovered+=ms;
   slow=ms>=100?slow+1:0;
   if(slow<5){base.sample(t,ms);return}
   restricted=true;stable=0;hold=recovered<15000?60000:0;
   apply(Math.min(.6,base.scale),3);
   return
  }
  hold=Math.max(0,hold-ms);
  stable=ms<34?stable+ms:0;
  if(hold===0&&stable>=3000){
   restricted=false;recovered=0;reset(t);apply(base.scale,base.level)
  }
 }}
}
