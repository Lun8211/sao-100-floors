/**
 * 第 47 層 回憶之丘與繁花之城 — 碰撞系統
 * 職責：全場碰撞與滑移解算
 * 來源：原單檔 index.html 第 674–705 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：_mark, clamp, colliderNear
 * 匯出（kernel 共享）：colBox, colCircle, colliders, resolveCollisions
 */

let kernel;

 // {x,z,r} 圓 | {x,z,hw,hd,ry} 旋轉盒
function colCircle(x,z,r,y0,y1){kernel.colliders.push({x,z,r,y0,y1})}

function colBox(x,z,hw,hd,ry,y0,y1){kernel.colliders.push({x,z,hw,hd,ry:ry||0,cos:Math.cos(ry||0),sin:Math.sin(ry||0),y0,y1})}

/* 戶外平台支撐清單（2026-12-27 修復 3/4/6）：圓台 {x,z,r,rIn?,top} / 方台 {x,z,hw,hd,ry,top}，
 * top 為絕對世界 Y。floorSupport 取「頂面 <= refY+0.62（一步可上）」的最高平台，
 * 轉移門階/白石花床階/石基頂/門口台階/噴泉邊/長椅/花壇/攤位櫃台共用。 */
function addPlatform(p){(kernel.platforms=kernel.platforms||[]).push(
  {x:p.x,z:p.z,r:p.r,rIn:p.rIn||0,hw:p.hw,hd:p.hd,ry:p.ry||0,
   cos:Math.cos(p.ry||0),sin:Math.sin(p.ry||0),top:p.top})}
function platformTop(x,z,refY){
  let best=-Infinity;
  for(const p of kernel.platforms||[]){
    if(p.top>refY+0.62||p.top<=best)continue;
    const dx=x-p.x,dz=z-p.z;
    if(Math.abs(dx)>8.5||Math.abs(dz)>8.5)continue;
    if(p.r!==undefined){const d=Math.hypot(dx,dz);if(d<=p.r&&d>=p.rIn)best=p.top}
    else{const lx=dx*p.cos-dz*p.sin,lz=dx*p.sin+dz*p.cos;
      if(Math.abs(lx)<=p.hw&&Math.abs(lz)<=p.hd)best=p.top}
  }
  return best;
}

/* 點是否可站（2026-12-29 修復 1）：圓半徑 rad 不與任何同高度碰撞體重疊。
 * 起身/脫困找空位用，避免還原到家具碰撞內被反覆推出卡死。 */
function isFreeSpot(x,z,rad,refY){
  for(const c of kernel.colliderNear(x,z)){
    if(refY!==undefined&&c.y0!==undefined&&(refY<c.y0-0.45||refY>c.y1))continue;
    const dx=x-c.x,dz=z-c.z;
    if(c.r!==undefined){const rr2=c.r+rad;if(dx*dx+dz*dz<rr2*rr2)return false}
    else{
      if(Math.abs(dx)>c.hw+c.hd+rad+1||Math.abs(dz)>c.hw+c.hd+rad+1)continue;
      const lx=dx*c.cos-dz*c.sin,lz=dx*c.sin+dz*c.cos;
      const qx=kernel.clamp(lx,-c.hw,c.hw),qz=kernel.clamp(lz,-c.hd,c.hd);
      const ox=lx-qx,oz=lz-qz;
      if(ox*ox+oz*oz<rad*rad)return false;
    }
  }
  if(kernel.dynamicColliders)for(const c of kernel.dynamicColliders){
    const dx=x-c.x,dz=z-c.z,rr2=c.r+rad;
    if(dx*dx+dz*dz<rr2*rr2)return false;
  }
  return true;
}

function resolveCollisions(p,rad,extra,refY){ /* refY: 角色腳底高度，樓上家具不擋樓下（y0/y1 範圍外略過） */
  for(let iter=0;iter<3;iter++){
    for(const c of kernel.colliderNear(p.x,p.z)){
      if(refY!==undefined&&c.y0!==undefined&&(refY<c.y0-0.45||refY>c.y1))continue;
      const dx=p.x-c.x,dz=p.z-c.z;
      if(c.r!==undefined){const d2=dx*dx+dz*dz,rr2=c.r+rad;
        if(d2<rr2*rr2&&d2>1e-6){const d=Math.sqrt(d2);p.x=c.x+dx/d*rr2;p.z=c.z+dz/d*rr2}
        else if(d2<=1e-6)p.x=c.x+rr2;
      }else{
        if(Math.abs(dx)>c.hw+c.hd+rad+1||Math.abs(dz)>c.hw+c.hd+rad+1)continue;
        const lx=dx*c.cos-dz*c.sin, lz=dx*c.sin+dz*c.cos;
        const qx=kernel.clamp(lx,-c.hw,c.hw), qz=kernel.clamp(lz,-c.hd,c.hd);
        let ox=lx-qx, oz=lz-qz; const d2=ox*ox+oz*oz;
        if(d2<rad*rad){
          let nx,nz;
          if(d2>1e-8){const d=Math.sqrt(d2);nx=qx+ox/d*rad;nz=qz+oz/d*rad}
          else{const px=c.hw-Math.abs(lx),pz=c.hd-Math.abs(lz);
            if(px<pz){nx=(lx>=0?1:-1)*(c.hw+rad);nz=lz}else{nx=lx;nz=(lz>=0?1:-1)*(c.hd+rad)}}
          p.x=c.x+nx*c.cos+nz*c.sin; p.z=c.z-nx*c.sin+nz*c.cos;
        }
      }
    }
    if(extra)for(const c of extra){const dx=p.x-c.x,dz=p.z-c.z,d2=dx*dx+dz*dz,rr2=c.r+rad;
      if(d2<rr2*rr2&&d2>1e-6){const d=Math.sqrt(d2);p.x=c.x+dx/d*rr2;p.z=c.z+dz/d*rr2}}
    if(kernel.dynamicColliders)for(const c of kernel.dynamicColliders){ /* 門/花門動態碰撞 */
      const dx=p.x-c.x,dz=p.z-c.z,d2=dx*dx+dz*dz,rr2=c.r+rad;
      if(d2<rr2*rr2&&d2>1e-6){const d=Math.sqrt(d2);p.x=c.x+dx/d*rr2;p.z=c.z+dz/d*rr2}}
  }
  const rr3=Math.hypot(p.x,p.z+10), rMax=(kernel.WILD_BOUNDARY_R||190)-2; /* 與野外花牆/movement 同界，舊 168 會擋住南區採集點 */
  if(rr3>rMax){p.x*=rMax/rr3;p.z=-10+(p.z+10)*rMax/rr3}
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.colCircle = colCircle;
  kernel.colBox = colBox;
  kernel.resolveCollisions = resolveCollisions;
  kernel.isFreeSpot = isFreeSpot;
  kernel.addPlatform = addPlatform;
  kernel.platformTop = platformTop;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ---------- 碰撞 ---------- */
kernel.colliders = [];
kernel.platforms = [];


kernel._mark("helpers");
}
