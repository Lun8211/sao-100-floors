/**
 * 第 56 層 帕尼村與巨樹古道 — 地形網格與天穹
 * 職責：地面網格、上層鋼鐵底盤與支柱
 * 來源：原單檔 index.html 第 1157–1209 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：CYL, RB, SOFTWARE, SPH, TAU, TOR, WORLD, __yield, cnv, collide, groundC, groundH, lerp, mulberry, put, scene, speckle, tex
 * 匯出（kernel 共享）：discMat, steelColumn
 */

let kernel;


function steelColumn(x,z,r,top,baseY){
  const y0=baseY==null?kernel.groundH(x,z)-2:baseY,h=top-y0;
  kernel.put("steel",kernel.CYL(r,r*1.12,h,20),x,y0+h/2,z,{uvx:6,uvy:Math.round(h/7),uv:1});
  for(let y=y0+6;y<top-2;y+=9){
    kernel.put("iron",kernel.TOR(r+.22,.3),x,y,z,{rx:Math.PI/2});
    for(let i=0;i<14;i++){const a=i/14*kernel.TAU;
      kernel.put("iron",kernel.SPH(.24,8,6),x+Math.cos(a)*(r+.42),y,z+Math.sin(a)*(r+.42))}}
  for(let i=0;i<6;i++){const a=i/6*kernel.TAU+.3;                              // buttress fins
    kernel.put("steel",kernel.RB(.5,13,r*1.5,.06),x+Math.cos(a)*r*1.35,y0+6,z+Math.sin(a)*r*1.35,{ry:-a+Math.PI/2,rz:0,rx:0,uv:1.4})}
  kernel.put("iron",kernel.CYL(r*1.7,r*2.1,2.4,20),x,y0+1.2,z,{uv:3});
  /* 碰撞涵蓋視覺全形（原只有 r*1.22，底座法蘭 r*2.1 與扶壁鰭可穿模）：
     主柱 + 低法蘭 + 六片扶壁鰭放射段 */
  kernel.collide(x,z,r*1.22,{y0:y0,y1:top,kind:"steelcolumn"});
  kernel.collide(x,z,r*2.02,{y0:y0-.5,y1:y0+2.5,kind:"steelcolumn"});
  for(let i=0;i<6;i++){const a=i/6*kernel.TAU+.3;
    kernel.collideSeg(x+Math.cos(a)*r*.7,z+Math.sin(a)*r*.7,
      x+Math.cos(a)*r*2.05,z+Math.sin(a)*r*2.05,.34,
      {y0:y0-.5,y1:y0+12.6,kind:"steelcolumn"});}
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.steelColumn = steelColumn;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ground */
(function(){
  const g=new kernel.THREE.PlaneGeometry(kernel.WORLD,kernel.WORLD,150,150);g.rotateX(-Math.PI/2);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,kernel.groundH(p.getX(i),p.getZ(i)));
  g.computeVertexNormals();
  const t=kernel.tex(kernel.groundC,false);t.anisotropy=4;
  // Gemini：地面 roughness .90（.88–.92 區間）＋降低 bump，消除燈籠圓點光斑
  const m=new kernel.THREE.Mesh(g,new kernel.THREE.MeshStandardMaterial({map:t,roughness:.90,metalness:0,bumpMap:kernel.SOFTWARE?null:t,bumpScale:.18}));
  m.receiveShadow=true;kernel.scene.add(m);
  const far=new kernel.THREE.Mesh(new kernel.THREE.CircleGeometry(640,48),
    new kernel.THREE.MeshStandardMaterial({color:0x565a52,roughness:.92}));
  far.rotation.x=-Math.PI/2;far.position.y=-3.2;kernel.scene.add(far);
})();


/* the floor above: riveted steel underside, rim lights, support columns */
kernel.discMat = (function(){
  const c=kernel.cnv(1024,1024,(g,w,h)=>{const R=kernel.mulberry(131);
    g.fillStyle="#39424c";g.fillRect(0,0,w,h);
    for(let ring=0;ring<15;ring++){const r0=ring*36,r1=r0+36,n=8+ring*4;
      for(let i=0;i<n;i++){const a0=i/n*kernel.TAU+ring*.13,a1=(i+1)/n*kernel.TAU+ring*.13;
        g.fillStyle=["#414b56","#38414b","#46505b","#333c45","#3d4650"][(R()*5)|0];
        g.beginPath();g.arc(512,512,r1-2,a0+.004,a1-.004);g.arc(512,512,r0+2,a1-.004,a0+.004,true);g.closePath();g.fill();
        g.strokeStyle="rgba(10,14,18,.85)";g.lineWidth=2.4;g.stroke();
        if(R()>.55){const am=(a0+a1)/2,rm=(r0+r1)/2;
          g.fillStyle="rgba(146,90,48,.30)";
          g.beginPath();g.ellipse(512+Math.cos(am)*rm,512+Math.sin(am)*rm,4+R()*16,3+R()*7,am,0,7);g.fill()}
        const nv=Math.max(3,(r1-r0)/7|0);
        for(let j=0;j<=nv;j++){const a=kernel.lerp(a0,a1,j/nv);
          [r0+7,r1-7].forEach(r=>{g.fillStyle="rgba(170,186,200,.34)";
            g.beginPath();g.arc(512+Math.cos(a)*r,512+Math.sin(a)*r,1.4,0,7);g.fill()})}}}
    for(let i=0;i<130;i++){const a=R()*kernel.TAU,r=60+R()*440;                 // service lights
      g.fillStyle=R()>.35?"rgba(255,196,120,.95)":"rgba(150,220,240,.95)";
      g.beginPath();g.arc(512+Math.cos(a)*r,512+Math.sin(a)*r,2.6,0,7);g.fill()}
    kernel.speckle(g,w,h,1600,["#2b333c","#525d68","#6e5638"],1,6,.3,R);});
  /* 天穹圓盤半透明（與 sky-preset steelCeiling=0.55 同步）：保留鋼鐵底盤感，
     同時讓共用天空的新雲/黃昏天色透出來，不再整片擋住 */
  const m=new kernel.THREE.MeshBasicMaterial({map:kernel.tex(c,false),fog:false,
    color:0x828f9c,side:kernel.THREE.DoubleSide,transparent:true,opacity:.55,depthWrite:false});
  const disc=new kernel.THREE.Mesh(new kernel.THREE.CircleGeometry(335,72),m);
  disc.rotation.x=Math.PI/2;disc.position.set(42,94,-32);disc.renderOrder=1;kernel.scene.add(disc);
  return m;
})();


await kernel.__yield();
}
