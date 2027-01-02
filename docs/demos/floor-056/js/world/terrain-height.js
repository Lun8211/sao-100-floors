/**
 * 第 56 層 帕尼村與巨樹古道 — 地形高度
 * 職責：原始地形函數與高度格網，groundH(x,z) 是全場高度真相來源
 * 來源：原單檔 index.html 第 309–344 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：EXP56, FORT, HOUSES, TREE, clamp, fbm, lerp, sstep
 * 匯出（kernel 共享）：groundH
 */

let kernel;
let HGRID;


function rawGroundH(x,z){
  let h=0;
  const r=Math.hypot(x,z);
  // western canyon: channel along a gentle S, walls climb away from it
  const zc=4+7*Math.sin((x+40)*.018), dC=Math.abs(z-zc);
  const canyon=kernel.sstep(-34,-58,x);
  h+=canyon*(kernel.sstep(9,30,dC)*(13+9*kernel.fbm(x*.03+9,z*.03)) - kernel.sstep(-36,-70,x)*1.6);
  // eastern highland the fortress stands on
  h+=kernel.sstep(46,96,x)*(9.5+3*kernel.fbm(x*.02,z*.02+4))*(1-kernel.sstep(60,110,Math.abs(z+10))*.35);
  // northern rise toward the giant tree, southern crags
  h+=kernel.sstep(-52,-115,z)*(7+5*kernel.fbm(x*.025+3,z*.025));
  h+=kernel.sstep(48,115,z)*(9+6*kernel.fbm(x*.022,z*.022+8));
  // far rim
  h+=kernel.sstep(125,185,r)*(20+16*kernel.fbm(x*.012+20,z*.012));
  // rolling tundra detail
  h+=(kernel.fbm(x*.05+40,z*.05)-.5)*2.4+(kernel.fbm(x*.16,z*.16+7)-.5)*.55;
  // keep the village bowl, roads and tree terrace walkable
  const bowl=kernel.sstep(30,46,r);
  h*= (0.04+0.96*bowl);
  const treeFlat=kernel.sstep(26,10,Math.hypot(x-kernel.TREE.x,z-kernel.TREE.z));
  h=kernel.lerp(h,4.2,treeFlat*.92);
  const fortFlat=kernel.sstep(30,15,Math.hypot(x-kernel.FORT.x,z-kernel.FORT.z));
  h=kernel.lerp(h,10.5,fortFlat*.94);
  // canyon floor stays a road
  if(x<-34){const f=kernel.sstep(11,5,dC)*kernel.sstep(-34,-46,x);h=kernel.lerp(h,-1.4+ (kernel.fbm(x*.1,z*.1)-.5)*.5,f*.9)}
  /* 2026-12-30 野外擴充地形：南水車溪谷剖面＋梯田階＋對角平台壓平。
     溪谷中心線 x=30+6sin(z*.03)（與 wild-expansion.js streamCenterX 同式），
     谷底由 z40 的 +0.5 降至 z160 的 -2.5，兩側梯田每 9m 抬 .95m；
     東北瞭望/東南遺跡/西南獸穴平台半徑 34→18m 平滑壓平。 */
  if(z>26&&z<196){
    const cx=30+6*Math.sin(z*.03), dx=Math.abs(x-cx);
    const t=kernel.clamp((z-40)/120,0,1), prof=0.5-3.0*(t*t*(3-2*t));
    const terrace=dx>7?Math.min(3,Math.floor((dx-7)/9)+1)*.95:0;
    const w=(1-kernel.sstep(17,44,dx))*kernel.sstep(28,46,z)*(1-kernel.sstep(172,194,z));
    if(w>0)h=kernel.lerp(h,prof+terrace,w*.94);
  }
  for(const pl of [[96,-84,9.2],[104,86,5.2],[-96,84,4.4]]){
    const d=Math.hypot(x-pl[0],z-pl[1]);
    const w=1-kernel.sstep(17,36,d);
    if(w>0)h=kernel.lerp(h,pl[2]+(kernel.fbm(x*.06,z*.06)-.5)*.7,w*.92);
  }
  /* 2026-12-29b 建築地基壓平：岩屋室內再擴大（深14.2/內寬+1.2）後，
     後段地形最高 +0.54m 會穿進室內地板；footprint 內壓到地板下
     （岩鑿屋 -0.06、驛站 0.35），邊緣 1.8m 平滑過渡成裙座 apron，
     外部玩家站在壓平區、牆體碰撞在 interiors.js 全周封口。 */
  const flat=(bx,bz,ry,hw,front,back,target)=>{
    const dx=x-bx,dz=z-bz,c=Math.cos(ry),s=Math.sin(ry);
    const lx=dx*c-dz*s,lz=dx*s+dz*c;
    const ex=Math.max(Math.abs(lx)-hw,0);
    const ez=lz>front?lz-front:(lz<back?back-lz:0);
    const w=1-kernel.sstep(0,1.8,Math.hypot(ex,ez));
    if(w>0)h=kernel.lerp(h,target,w);
  };
  if(kernel.HOUSES)for(const hs of kernel.HOUSES)
    flat(hs[0],hs[1],hs[2],(hs[3]+1.05)/2+1.1,1.7,-15.3,-.06);
  if(kernel.EXP56){const sh=kernel.EXP56.stationHall;
    flat(sh.x,sh.z,sh.ry,sh.w/2+1.1,2.2,-sh.d-1.1,.35);}
  return h;
}

function groundH(x,z){
  const {g,N,EXT}=HGRID;
  const fx=kernel.clamp((x+EXT)/(EXT*2)*(N-1),0,N-1.001),fz=kernel.clamp((z+EXT)/(EXT*2)*(N-1),0,N-1.001);
  const i=fx|0,j=fz|0,u=fx-i,v=fz-j;
  return kernel.lerp(kernel.lerp(g[j*N+i],g[j*N+i+1],u),kernel.lerp(g[(j+1)*N+i],g[(j+1)*N+i+1],u),v);
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.groundH = groundH;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* height grid: raw noise evaluated once, everything else bilinear */
HGRID = (function(){
  const N=161,EXT=240,g=new Float32Array(N*N);
  for(let j=0;j<N;j++)for(let i=0;i<N;i++)
    g[j*N+i]=rawGroundH(-EXT+i/(N-1)*EXT*2,-EXT+j/(N-1)*EXT*2);
  return {g,N,EXT};
})();
}
