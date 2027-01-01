/**
 * 第 56 層 帕尼村與巨樹古道 — 地面彩繪
 * 職責：一張 2048 俯視圖畫完整層地面（含烘焙 AO）
 * 來源：原單檔 index.html 第 614–680 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：FORT, GATE_X, HOUSES, SNAKE, TAU, TREE, WALL_R, WELL, __yield, cnv, groundH, lerp, mulberry
 * 匯出（kernel 共享）：WORLD, groundC
 */

let kernel;


/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;

/* ── painted ground: one 2048 top-down canvas for the whole floor ── */
kernel.WORLD = 400;

kernel.groundC = kernel.cnv(2048,2048,(g,W,H)=>{const R=kernel.mulberry(5601);
  const S=W/kernel.WORLD, X=x=>(x+kernel.WORLD/2)*S, Y=z=>(z+kernel.WORLD/2)*S;
  g.fillStyle="#5c5a4e";g.fillRect(0,0,W,H);
  // large mottling by biome
  for(let i=0;i<3300;i++){const x=(R()-.5)*kernel.WORLD,z=(R()-.5)*kernel.WORLD,h=kernel.groundH(x,z);
    let cols;
    if(x<-38&&Math.abs(z-(4+7*Math.sin((x+40)*.018)))<26) cols=["#6e6252","#7a6c58","#5f5546","#83755e"];      // canyon gravel
    else if(h>13) cols=["#6a6a66","#767670","#5b5d5c","#8b8d88","#a9aeac"];                                    // crags + frost
    else if(h>6) cols=["#5f604e","#6a6854","#54563f","#71705c"];
    else cols=["#5a5c46","#646650","#4f5340","#6d6a52","#585a44"];                                              // tundra grass
    g.globalAlpha=.12+R()*.22;g.fillStyle=cols[(R()*cols.length)|0];
    const s=(2+R()*9)*S;g.beginPath();g.ellipse(X(x),Y(z),s,s*(.5+R()*.7),R()*3.2,0,7);g.fill()}
  g.globalAlpha=1;
  // village bowl: trodden earth
  let gr=g.createRadialGradient(X(0),Y(0),10,X(0),Y(0),42*S);
  gr.addColorStop(0,"rgba(122,104,80,.96)");gr.addColorStop(.72,"rgba(112,96,74,.9)");gr.addColorStop(1,"rgba(112,96,74,0)");
  g.fillStyle=gr;g.beginPath();g.arc(X(0),Y(0),42*S,0,7);g.fill();
  function road(pts,wd,col,a){g.globalAlpha=a;g.strokeStyle=col;g.lineWidth=wd*S;g.lineCap=g.lineJoin="round";
    g.beginPath();pts.forEach((p,i)=>i?g.lineTo(X(p[0]),Y(p[1])):g.moveTo(X(p[0]),Y(p[1])));g.stroke();g.globalAlpha=1}
  const WEST=[[40,2],[14,1],[-10,0],[-36,0],[-52,1],[-68,4],[-86,7],[-112,12],[-150,16]];
  const NORTH=[[-8,-3],[-10,-18],[-11,-35],[-15,-52],[-20,-66],[-24,-76]];
  const EAST=[[36,2],[52,1],[68,-3],[84,-9],[96,-13]];
  [WEST,NORTH,EAST].forEach(p=>{road(p,6.4,"#6d5f4a",.55);road(p,4.6,"#7d6d55",.9);road(p,3.2,"#8a7a60",.85)});
  /* 2026-12-30 野外擴充地面：南溪谷路/溪流帶/梯田色塊＋對角小徑 */
  const SOUTH=[[24,26],[22,44],[20,70],[18,100],[16,130],[14,158]];
  const NE=[[52,-8],[68,-34],[82,-58],[92,-76]];
  const SE=[[52,18],[70,42],[88,64],[98,78]];
  const SW=[[-30,22],[-52,44],[-72,62],[-88,76]];
  [SOUTH,NE,SE,SW].forEach(p=>{road(p,4.6,"#6d5f4a",.45);road(p,3.0,"#7d6d55",.8)});
  for(let z=36;z<170;z+=4){const cx=30+6*Math.sin(z*.03);
    g.globalAlpha=.75;g.fillStyle="#3d7d8f";
    g.beginPath();g.ellipse(X(cx),Y(z),3.4*S,2.6*S,0,0,7);g.fill();
    g.globalAlpha=.5;g.fillStyle="#5a6d42";
    [-1,1].forEach(sd=>{g.beginPath();
      g.ellipse(X(cx+sd*15),Y(z),8*S,2.4*S,0,0,7);g.fill()});
  }
  g.globalAlpha=1;
  // wheel ruts + stones along roads
  [WEST,NORTH,EAST].forEach(pts=>{for(let i=0;i<pts.length-1;i++){
    const[a,b]=[pts[i],pts[i+1]],n=Math.hypot(b[0]-a[0],b[1]-a[1])*7;
    for(let j=0;j<n;j++){const t=j/n,x=kernel.lerp(a[0],b[0],t)+(R()-.5)*3.6,z=kernel.lerp(a[1],b[1],t)+(R()-.5)*3.6;
      g.globalAlpha=.25+R()*.5;g.fillStyle=["#5d5040","#97876c","#6e6050","#a3947a"][(R()*4)|0];
      g.beginPath();g.ellipse(X(x),Y(z),(0.1+R()*.3)*S,(0.08+R()*.22)*S,R()*3,0,7);g.fill()}}});
  g.globalAlpha=1;
  // cobbled plaza
  g.save();g.beginPath();g.ellipse(X(-11),Y(1),16.5*S,12*S,-.06,0,7);g.clip();
  g.fillStyle="#635a4d";g.fillRect(X(-30),Y(-14),40*S,30*S);
  for(let ring=0;ring<15;ring++){const rad=1.2+ring*1.08,n=Math.max(6,rad*5.4);
    for(let i=0;i<n;i++){const a=i/n*kernel.TAU+ring*.37,x=-11+Math.cos(a)*rad*1.22,z=1+Math.sin(a)*rad*.9;
      const s=(.42+R()*.2)*S;
      g.fillStyle=["#756c5f","#6e6557","#7a7163","#696052","#72695b"][(R()*5)|0];
      g.beginPath();g.ellipse(X(x),Y(z),s,s*.78,a+Math.PI/2+(R()-.5)*.4,0,7);g.fill();
      g.globalAlpha=.22;g.fillStyle="#a29885";
      g.beginPath();g.ellipse(X(x)-s*.18,Y(z)-s*.24,s*.62,s*.4,a+Math.PI/2,0,7);g.fill();g.globalAlpha=1;}}
  // worn centre medallion
  g.strokeStyle="rgba(127,180,196,.28)";g.lineWidth=3;
  g.beginPath();g.ellipse(X(-11),Y(1),3.4*S,2.6*S,0,0,7);g.stroke();
  g.beginPath();g.ellipse(X(-11),Y(1),2.7*S,2.05*S,0,0,7);g.stroke();
  g.restore();
  // contact darkening under wall, houses, tree, gate (baked AO)
  g.strokeStyle="rgba(28,24,18,.5)";g.lineWidth=3.4*S;
  g.beginPath();g.arc(X(0),Y(0),kernel.WALL_R*S,0,7);g.stroke();
  function aoBlob(x,z,r,a){const q=g.createRadialGradient(X(x),Y(z),2,X(x),Y(z),r*S);
    q.addColorStop(0,"rgba(24,20,15,"+a+")");q.addColorStop(1,"rgba(24,20,15,0)");
    g.fillStyle=q;g.beginPath();g.arc(X(x),Y(z),r*S,0,7);g.fill()}
  kernel.HOUSES.forEach(hs=>aoBlob(hs[0],hs[1],8.5,.62));
  aoBlob(kernel.TREE.x,kernel.TREE.z,15,.66);aoBlob(kernel.GATE_X,0,10,.55);aoBlob(kernel.WELL.x,kernel.WELL.z,3.4,.5);
  aoBlob(kernel.FORT.x,kernel.FORT.z,20,.5);aoBlob(kernel.SNAKE.x,kernel.SNAKE.z,13,.45);
  // fine grain everywhere
  for(let i=0;i<10000;i++){const x=R()*W,y=R()*H;
    g.globalAlpha=.08+R()*.22;g.fillStyle=R()>.5?"#2e2a22":"#b3a88f";
    g.fillRect(x,y,1+R()*3,1+R()*2.4)}
  g.globalAlpha=1;
  for(let i=0;i<1500;i++){const x=(R()-.5)*kernel.WORLD,z=(R()-.5)*kernel.WORLD;      // grass flecks
    if(Math.hypot(x,z)<38||kernel.groundH(x,z)>12)continue;
    g.globalAlpha=.3+R()*.4;g.strokeStyle=["#46523a","#57663f","#3c4a32"][(R()*3)|0];g.lineWidth=1.4;
    g.beginPath();g.moveTo(X(x),Y(z));g.lineTo(X(x)+(R()-.5)*7,Y(z)-3-R()*6);g.stroke()}
  g.globalAlpha=1;});


await kernel.__yield();
}
