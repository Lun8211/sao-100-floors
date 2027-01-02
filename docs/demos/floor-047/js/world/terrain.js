/**
 * 第 47 層 回憶之丘與繁花之城 — 地形與道路
 * 職責：地形網格、道路與廣場
 * 來源：原單檔 index.html 第 773–860 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：CHAPEL, FIELD_COL, HILL, INN, M, MAT, POND, RBOX, TAU, _mark, clamp, colCircle, fbm, fieldAt, grassC, groundH, lerp, pathX, put, ribbonGeo, scaleUV, scene, sstep, tex, waterC
 * 匯出（kernel 共享）：flatDisc
 */

let kernel;


/* ---------- 道路與廣場 ---------- */
function flatDisc(x,z,r,mat,uvs,y){
  const g=new kernel.THREE.CircleGeometry(r,48);g.rotateX(-Math.PI/2);
  const p=g.attributes.position,u=g.attributes.uv;
  for(let i=0;i<p.count;i++)u.setXY(i,(p.getX(i)+x)*uvs,(p.getZ(i)+z)*uvs);
  kernel.put(mat,g,kernel.M(x,y===undefined?.03:y,z),0xffffff);
}

function flatRect(x,z,w,d,ry,mat,uvs,y){
  const g=new kernel.THREE.PlaneGeometry(w,d,Math.max(1,w/4|0),Math.max(1,d/4|0));g.rotateX(-Math.PI/2);
  // 世界座標 UV（與 flatDisc 同尺度，交界紋理不跳變；2026-12-27 修復 5）
  const p=g.attributes.position,u=g.attributes.uv,cs=Math.cos(ry||0),sn=Math.sin(ry||0);
  for(let i=0;i<p.count;i++){const lx=p.getX(i),lz=p.getZ(i);
    u.setXY(i,(x+lx*cs+lz*sn)*uvs,(z-lx*sn+lz*cs)*uvs)}
  kernel.put(mat,g,kernel.M(x,y===undefined?.08:y,z,ry||0),0xffffff);
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.flatDisc = flatDisc;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;

/* ---------- 地形 ---------- */
{
  const SIZE=560,SEG=168;
  const g=new kernel.THREE.PlaneGeometry(SIZE,SIZE,SEG,SEG);g.rotateX(-Math.PI/2);
  const p=g.attributes.position,col=new Float32Array(p.count*3),c=new kernel.THREE.Color(),c2=new kernel.THREE.Color();
  const uv=g.attributes.uv;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i)-20; p.setZ(i,z);
    const h=kernel.groundH(x,z); p.setY(i,h);
    uv.setXY(i,x*.14,z*.14);
    const n=kernel.fbm(x*.035+4,z*.035), n2=kernel.fbm(x*.16,z*.16+8);
    c.set(0x3b7a4a).lerp(c2.set(0x66b84c),.25+n*.75).lerp(c2.set(0x3b7a4a),kernel.clamp((n2-.55)*1.6,0,.6)); // 草暗部 #3B7A4A／受光 #66B84C
    c.lerp(c2.set(0xa8b06a),kernel.sstep(.62,.8,kernel.fbm(x*.02+21,z*.02))*.22); // 乾草斑（克制）
    const f=kernel.fieldAt(x,z);
    if(f)c.lerp(c2.set(kernel.FIELD_COL[f[4]]),.40+kernel.fbm(x*.2,z*.2)*.18);
    else if(z<-16||Math.abs(x)>44){const b=kernel.flowerBand(x,z); // 田外色帶地色（邊界漸變）
      c.lerp(c2.set(kernel.FIELD_COL[b.t]),.16);c.lerp(c2.set(kernel.FIELD_COL[b.t2]),b.w*.3);}
    const dh=Math.hypot(x-kernel.HILL.x,z-kernel.HILL.z);
    if(dh<kernel.HILL.r)c.lerp(c2.set(0xff6b9d),kernel.sstep(kernel.HILL.r,14,dh)*.28); // 回憶之丘珊瑚粉花毯底
    const town=(1-kernel.sstep(38,50,Math.abs(x)))*(1-kernel.sstep(28,42,-z))*(1-kernel.sstep(46,60,z));
    c.lerp(c2.set(0x66b84c),kernel.clamp(town,0,1)*.35);
    const r=Math.hypot(x,z+20);
    c.lerp(c2.set(0x6d7d84),kernel.sstep(165,240,r)*.75); // 遠山岩色
    c.lerp(c2.set(0xe8e2d4),kernel.sstep(26,46,h)*.5);
    const dp=Math.hypot(x-kernel.POND.x,z-kernel.POND.z);
    c.lerp(c2.set(0x8a7a5c),kernel.sstep(kernel.POND.r+4,kernel.POND.r-1,dp)*.8);
    col[i*3]=c.r;col[i*3+1]=c.g;col[i*3+2]=c.b;
  }
  g.setAttribute("color",new kernel.THREE.BufferAttribute(col,3));
  g.computeVertexNormals();
  const terr=new kernel.THREE.Mesh(g,new kernel.THREE.MeshStandardMaterial({map:kernel.tex(kernel.grassC),vertexColors:true,roughness:.96}));
  terr.receiveShadow=true;kernel.scene.add(terr);
  // 池塘水面
  const pond=new kernel.THREE.Mesh(new kernel.THREE.CircleGeometry(kernel.POND.r-.4,40),
    new kernel.THREE.MeshPhysicalMaterial({map:kernel.tex(kernel.waterC),roughness:.08,metalness:0,transparent:true,opacity:.92,color:0xbfd9e2,envMapIntensity:1.4}));
  pond.material.map.repeat.set(3,3);
  pond.rotation.x=-Math.PI/2;pond.position.set(kernel.POND.x,-.42,kernel.POND.z);pond.receiveShadow=true;
  kernel.scene.add(pond); window.__pond=pond;
  kernel.colCircle(kernel.POND.x,kernel.POND.z,kernel.POND.r-1.2);
}


kernel._mark("terrain");

{
  // 道路高度階梯（2026-12-27 修復 5）：每層至少差 0.03m，杜絕共面 z-fighting
  // 廣場 .03 < 支道 .05 < 主道 .08 < 教堂/旅館前庭 .11 < 花壇磚邊 .12 < 轉移門盤 .14 < 噴泉環 .16
  kernel.flatDisc(0,20,15.5,"cobble",.5,.03);              // 廣場
  kernel.flatDisc(0,20,6.4,"brick",.55,.16);               // 噴泉紅磚環
  flatRect(0,-2,10.5,44,0,"cobble",.5,.08);                // 花街主道
  flatRect(0,38,10.5,12,0,"cobble",.5,.08);
  flatRect(-17,-4,26,6.5,0,"cobble",.5,.05);               // 教堂道
  flatRect(17,-2,26,6.5,0,"cobble",.5,.05);                // 旅館道
  // 前庭盤不得伸進建築 footprint（2026-12-30 HD 截圖：旅館室內左半被 cobble 盤蓋住、教堂門內 cobble 斑）
  // 教堂門面 x=-21.5、旅館門面 x=23.1，盤緣止於門面外
  kernel.flatDisc(kernel.CHAPEL.x+13,kernel.CHAPEL.z,4.4,"cobble",.5,.11);
  kernel.flatDisc(kernel.INN.x-11,kernel.INN.z,5,"cobble",.5,.11);
  // 廣場放射花壇磚邊
  for(let i=0;i<8;i++){const a=i/8*kernel.TAU+.39;
    if(Math.abs(Math.sin(a))>.92)continue;
    flatRect(Math.cos(a)*11.6,20+Math.sin(a)*11.6,4.6,2.2,-a,"brick",.55,.12)}
  // 回憶之丘紅磚花道
  const pts=[];
  for(let z=-20;z>=-84;z-=2)pts.push([kernel.pathX(z),z]);
  pts.push([0,-86]);
  const path=new kernel.THREE.Mesh(kernel.ribbonGeo(pts,4.4,.09,.24),kernel.MAT.brick);
  path.geometry.setAttribute("color",new kernel.THREE.BufferAttribute(new Float32Array(path.geometry.attributes.position.count*3).fill(1),3));
  path.receiveShadow=true;kernel.scene.add(path);
  // 花道白石路緣
  for(const s of [-1,1]){
    const ep=[];
    for(let z=-21;z>=-83;z-=2.4){const x=kernel.pathX(z),x2=kernel.pathX(z-2);
      let dx=x2-x,dz=-2;const l=Math.hypot(dx,dz);dx/=l;dz/=l;
      ep.push([x-dz*2.35*s,z+dx*2.35*s])}
    for(let i=0;i<ep.length;i++){const [x,z]=ep[i];
      kernel.put("stone",kernel.RBOX(.62,.34,1.15,.09),kernel.M(x,kernel.groundH(x,z)+.13,z,Math.atan2((ep[Math.min(ep.length-1,i+1)][0]-x),(ep[Math.min(ep.length-1,i+1)][1]-z))),0xf2ecdf)}
  }
  // 支道：池塘、婚禮庭園
  const sp=[];for(let i=0;i<=14;i++){const t=i/14;sp.push([kernel.lerp(4,31,t)+Math.sin(t*5)*2.4,kernel.lerp(-30,-46,t)])}
  const s1=new kernel.THREE.Mesh(kernel.ribbonGeo(sp,2.4,.07,.3),kernel.MAT.cobble);
  s1.geometry.setAttribute("color",new kernel.THREE.BufferAttribute(new Float32Array(s1.geometry.attributes.position.count*3).fill(.94),3));
  s1.receiveShadow=true;kernel.scene.add(s1);
}


kernel._mark("roads");
}
