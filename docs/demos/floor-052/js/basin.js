// 八區各自的地勢。高度公式單獨放這裡，整層的地、區內的地和測試都讀同一份
const ramp=n=>n<0?0:n>1?1:n;
// 第八區北邊是崖，其餘南北都有口
export const open=(i,z)=>z>=0||i<7;
export const gapAt=(i,x,z)=>open(i,z)?ramp((Math.abs(z)-183)/49)*ramp((39-Math.abs(x))/25):0;
export function terrain(i,x,z){
 const v=ramp((Math.hypot(x,z-122)-46)/50);
 const hills=Math.cos(z*.038+i)*Math.sin(x*.041-i)*3.4+Math.sin((z+x)*.027+i)*2.4;
 const cliff=ramp((Math.hypot(x,z)-226)/43);
 return (1-gapAt(i,x,z))*(v*v*(3-2*v)*((hills+(115-z)*[.008,.025,-.01,.01,.04,.002,-.038,.043][i])
  *Math.min(1,Math.hypot(x,z+48)/40,Math.hypot(x+88,z+181)/36))+cliff*cliff*23)
}
