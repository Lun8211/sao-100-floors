/**
 * 第 56 層 帕尼村與巨樹古道 — 共用道具
 * 職責：燈籠、木桶、柵欄等可重用場景零件
 * 來源：原單檔 index.html 第 1211–1272 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：CONE, CYL, RB, SPH, TAU, TOR, V3, beam, bigGlowPts, collide, collideBox, collideRock, collideSeg, fireSrc, glowPts, groundH, lanternHeads, lathe, lerp, pop, push, put, rng, rockGeo, rr, supportBox, supportCircle, tube, worldPt
 * 匯出（kernel 共享）：barrel, brazier, crate, fenceRun, lanternHead, lanternPost, sack, standingStone, woodPile
 */

let kernel;


/* ══════════ shared props ══════════ */
function barrel(x,z,s,ry){s=s||1;const gy=kernel.groundH(x,z);kernel.push(x,gy,z,{ry:ry||kernel.rr(0,3),s:s});
  kernel.put("wood",kernel.lathe([[.30,0],[.37,.14],[.40,.45],[.37,.78],[.30,.92],[.29,.95]],16),0,0,0,{uvx:3,uvy:1,uv:1});
  kernel.put("woodDark",kernel.CYL(.29,.29,.05,16),0,.94,0);
  [.14,.48,.82].forEach(y=>kernel.put("iron",kernel.TOR(y===.48?.405:.375,.028),0,y,0,{rx:Math.PI/2}));
  kernel.pop();kernel.collide(x,z,.42*s,{y1:gy+.98*s,kind:"barrel"});kernel.supportCircle(x,z,.34*s,gy+.98*s)}

function crate(x,z,s,ry,y0){s=s||1;ry=ry==null?kernel.rr(0,3):ry;
  const gy=y0==null?kernel.groundH(x,z):y0;kernel.push(x,gy,z,{ry:ry,s:s});
  kernel.put("wood",kernel.RB(.86,.72,.86,.02),0,.36,0,{uv:1});
  [[0,.72,.44],[0,.05,.44],[0,.72,-.44],[0,.05,-.44]].forEach(p=>kernel.put("log",kernel.RB(.94,.1,.06,.015),p[0],p[1],p[2]));
  [[.44,.38],[ -.44,.38]].forEach(p=>{kernel.put("log",kernel.RB(.06,.78,.1,.015),p[0],p[1],.42);kernel.put("log",kernel.RB(.06,.78,.1,.015),p[0],p[1],-.42)});
  kernel.put("log",kernel.RB(.1,.86,.05,.015),0,.38,.45,{rz:.72});
  kernel.pop();kernel.collideBox(x,z,.47*s,.47*s,ry,{y0:gy-.05,y1:gy+.78*s,kind:"crate"});
  kernel.supportBox(x,z,.45*s,.45*s,ry,gy+.78*s)}

function sack(x,z,s){s=s||1;const y=kernel.groundH(x,z);
  kernel.put("rope",kernel.rockGeo(kernel.rr(0,9),12,.16,.55),x,y+.3*s,z,{sx:.42*s,sy:.4*s,sz:.4*s,ry:kernel.rr(0,3)});
  kernel.put("rope",kernel.CYL(.09*s,.15*s,.18*s,8),x,y+.72*s,z);
  kernel.collide(x,z,.38*s,{y1:y+.72*s,kind:"sack",los:false})}

function woodPile(x,z,ry,n){const gy=kernel.groundH(x,z);kernel.push(x,gy,z,{ry:ry||0});
  let i=0;for(let row=0;row<4;row++)for(let j=0;j<(n||6)-row;j++,i++){
    const lx=(j-((n||6)-row-1)/2)*.30,ly=.15+row*.26;
    kernel.put("log",kernel.CYL(.13,.145,1.5,9),lx,ly,(kernel.rng()-.5)*.1,{rx:Math.PI/2,uv:1});
    kernel.put("woodDark",kernel.CYL(.125,.125,.03,9),lx,ly,.76,{rx:Math.PI/2});}
  kernel.pop();kernel.collideBox(x,z,Math.max(.55,((n||6)*.15)),.78,ry||0,{y1:gy+1.08,kind:"woodpile"})}

function lanternPost(x,z,ry,h){h=h||3.4;const y=kernel.groundH(x,z);kernel.push(x,y,z,{ry:ry||0});
  kernel.put("stone",kernel.CYL(.34,.46,.5,10),0,.25,0,{uv:1.4});
  kernel.put("iron",kernel.CYL(.055,.085,h,9),0,h/2+.3,0);
  kernel.put("iron",kernel.TOR(.13,.035),0,1.1,0,{rx:Math.PI/2});
  kernel.put("iron",kernel.tube([[0,h+.28,0],[.3,h+.52,0],[.72,h+.5,0],[.92,h+.3,0]],.04,12,6),0,0,0);
  kernel.put("iron",kernel.tube([[0,h-.5,0],[.34,h-.06,0],[.66,h+.34,0]],.026,10,6),0,0,0);
  kernel.lanternHead(.92,h-.02,0,1);
  kernel.pop();kernel.collide(x,z,.36,{y1:y+h+.4,kind:"lantern",los:false})}

function lanternHead(x,y,z,s){s=s||1;kernel.push(x,y,z,{s:s});
  kernel.put("iron",kernel.CYL(.02,.02,.22,6),0,.34,0);
  kernel.put("iron",kernel.CONE(.3,.26,6),0,.3,0);
  kernel.put("brass",kernel.SPH(.05,8,6),0,.47,0);
  kernel.put("window",kernel.CYL(.155,.12,.34,6),0,.02,0);
  for(let i=0;i<6;i++){const a=i/6*kernel.TAU+.26;
    kernel.put("iron",kernel.RB(.035,.4,.035,.008),Math.cos(a)*.16,.02,Math.sin(a)*.16)}
  kernel.put("iron",kernel.CYL(.13,.07,.1,6),0,-.2,0);
  const p=kernel.worldPt(0,.02,0);kernel.glowPts.push(p);kernel.lanternHeads.push(p);
  kernel.pop()}

function brazier(x,y,z,s){s=s||1;kernel.push(x,y,z,{s:s});
  kernel.put("iron",kernel.lathe([[.06,0],[.3,.05],[.52,.2],[.6,.38],[.63,.46]],16),0,.55,0,{uv:2});
  kernel.put("iron",kernel.TOR(.62,.05),0,1.02,0,{rx:Math.PI/2});
  for(let i=0;i<3;i++){const a=i/3*kernel.TAU+.5;
    kernel.beam("iron",[Math.cos(a)*.2,.72,Math.sin(a)*.2],[Math.cos(a)*.52,0,Math.sin(a)*.52],.05);
    kernel.put("iron",kernel.SPH(.09,8,6),Math.cos(a)*.52,.05,Math.sin(a)*.52)}
  kernel.put("dark",kernel.CYL(.5,.42,.16,14),0,.98,0);
  for(let i=0;i<7;i++){const a=kernel.rr(0,kernel.TAU);
    kernel.put("log",kernel.CYL(.055,.07,.8,7),Math.cos(a)*.16,1.1,Math.sin(a)*.16,{rz:1.25+kernel.rr(-.2,.2),ry:a})}
  const p=kernel.worldPt(0,1.25,0);kernel.fireSrc.push({p:p,s:s});kernel.bigGlowPts.push(p);
  kernel.pop()}

function fenceRun(x0,z0,x1,z1){const d=Math.hypot(x1-x0,z1-z0),n=Math.max(2,Math.round(d/1.7));
  let prev=null;
  for(let i=0;i<=n;i++){const t=i/n,x=kernel.lerp(x0,x1,t),z=kernel.lerp(z0,z1,t),y=kernel.groundH(x,z);
    kernel.put("log",kernel.CYL(.07,.09,1.25,8),x,y+.6,z,{rz:(kernel.rng()-.5)*.07,rx:(kernel.rng()-.5)*.07});
    kernel.put("log",kernel.CONE(.085,.18,8),x,y+1.3,z);
    if(prev){[.55,.98].forEach(hh=>kernel.beam("log",[prev[0],prev[2]+hh,prev[1]],[x,y+hh+(kernel.rng()-.5)*.05,z],.05))}
    prev=[x,z,y]}
  kernel.collideSeg(x0,z0,x1,z1,.11,{y0:Math.min(kernel.groundH(x0,z0),kernel.groundH(x1,z1))-.2,
    y1:Math.max(kernel.groundH(x0,z0),kernel.groundH(x1,z1))+1.28,kind:"fence",los:false})}

function standingStone(x,z,h,ry,rune){const y=kernel.groundH(x,z);ry=ry==null?kernel.rr(0,3):ry;
  /* 落地公式：rockGeo flat=.4 扁底偏移 -.508sy；原中心 y+h*.42 使
     石底浮空 h*.125。改以石腳埋入地面 .3m、石頂 y+h 反推中心與 sy。 */
  const bf=.508,footY=y-.3,topY=y+h,sy=(topY-footY)/(1+bf),cy=footY+bf*sy;
  const g=kernel.rockGeo(kernel.rr(0,20),14,.3,.4),o={sx:.55,sy:sy,sz:.38,ry:ry,rz:(kernel.rng()-.5)*.09,uv:1.6};
  kernel.put("rock",g,x,cy,z,o);
  if(rune)kernel.glowPts.push(new kernel.V3(x,y+h*.62,z));
  kernel.collideRock(g,x,cy,z,o,{y1:y+h,kind:"stone"})}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.barrel = barrel;
  kernel.crate = crate;
  kernel.sack = sack;
  kernel.woodPile = woodPile;
  kernel.lanternPost = lanternPost;
  kernel.lanternHead = lanternHead;
  kernel.brazier = brazier;
  kernel.fenceRun = fenceRun;
  kernel.standingStone = standingStone;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;
}
