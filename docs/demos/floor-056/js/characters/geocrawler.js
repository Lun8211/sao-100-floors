/**
 * 第 56 層 帕尼村與巨樹古道 — Geocrawler 模型
 * 職責：鐵甲大蛇野外 Boss 的建模
 * 來源：原單檔 index.html 第 2606–2691 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：CONE, P, RB, SPH, V3, clamp, fbm, flushBuckets, groundH, lathe, put, scene, steelC, tex, tube
 * 匯出（kernel 共享）：SNAKE_N, buildSnake, snake, snakeEyes, snakeJaw, snakePoint, snakeRadius, snakeWeak, updateSnake
 */

let kernel;
let snakeSegs, snakeJoints, snakePlates, snakeHead, snakeCurve, _sp, _sp2, _sp3, _sq, _sm, _sz, _sv, _sup;


function buildSnake(){
  const gy=(x,z)=>kernel.groundH(x,z);
  const pts=[[-126,18,1.0],[-116,9,1.3],[-108,17.5,1.6],[-100,19,1.8],[-95,11,1.9],
             [-97,2.5,2.0],[-91,-1.5,2.1],[-86,3.5,2.6],[-83.5,6.5,4.6],[-81,5.5,7.6],[-78.5,3.6,9.4]];
  snakeCurve=new kernel.THREE.CatmullRomCurve3(pts.map(p=>new kernel.V3(p[0],gy(p[0],p[1])+p[2],p[1])),false,"catmullrom",.42);
  // armoured segment: lathed ring with a raised keel band
  /* 2026-12-27 修復第 6 項：節段端部半徑 .62→.8，另加關節套筒
     （下）遮縫，彎曲時不再露空洞/破面 */
  /* 端部封口（2026-12-27 夜）：lathe 剖面兩端收至軸心，彎曲時不再看穿空心環露空洞 */
  const seg=kernel.lathe([[.02,-.6],[.58,-.54],[.88,-.42],[1.0,-.18],[1.05,.02],[.98,.2],[1.03,.34],[.92,.48],[.74,.56],[.02,.62]],18);
  seg.rotateX(Math.PI/2);
  const ironSnake=new kernel.THREE.MeshStandardMaterial({map:kernel.tex(kernel.steelC),roughness:.5,metalness:.55,
    color:0x99a5b1,bumpMap:kernel.tex(kernel.steelC),bumpScale:.4});
  snakeSegs=new kernel.THREE.InstancedMesh(seg,ironSnake,kernel.SNAKE_N);
  snakeSegs.castShadow=snakeSegs.receiveShadow=true;snakeSegs.frustumCulled=false;
  kernel.scene.add(snakeSegs);
  const C=new kernel.THREE.Color();
  for(let i=0;i<kernel.SNAKE_N;i++){C.setHSL(.58,.08,.52+kernel.fbm(i*.7,3)*.4);snakeSegs.setColorAt(i,C)}
  /* 關節連接體：暗色內襯球套筒，置於每節段中心、半徑略小於節段外徑，
     填滿節段間隙（1 個 InstancedMesh，+1 draw） */
  /* 球關節（2026-12-27 夜加強）：實心球置於相鄰節段中點、半徑近節段外徑，
     任意彎曲角度都填滿接縫（舊套筒置節段中心、彎曲外側仍露縫） */
  const jointGeo=new kernel.THREE.SphereGeometry(1,18,12);
  snakeJoints=new kernel.THREE.InstancedMesh(jointGeo,
    new kernel.THREE.MeshStandardMaterial({map:kernel.tex(kernel.steelC),
      roughness:.62,metalness:.45,color:0x5c666f}),kernel.SNAKE_N);
  snakeJoints.castShadow=snakeJoints.receiveShadow=true;
  snakeJoints.frustumCulled=false;
  snakeJoints.instanceMatrix.setUsage(kernel.THREE.DynamicDrawUsage);
  snakeSegs.instanceMatrix.setUsage(kernel.THREE.DynamicDrawUsage);
  kernel.scene.add(snakeJoints);
  // dorsal blade plates
  const fin=new kernel.THREE.Shape();
  fin.moveTo(-.55,0);fin.quadraticCurveTo(-.3,.85,.12,1.25);fin.quadraticCurveTo(.34,.6,.55,0);fin.closePath();
  const finG=new kernel.THREE.ExtrudeGeometry(fin,{depth:.09,bevelEnabled:true,bevelThickness:.03,bevelSize:.03,bevelSegments:1,curveSegments:8});
  finG.translate(0,0,-.045);finG.rotateY(Math.PI/2);
  snakePlates=new kernel.THREE.InstancedMesh(finG,new kernel.THREE.MeshStandardMaterial({
    map:kernel.tex(kernel.steelC),roughness:.44,metalness:.6,color:0xaab6c2,side:kernel.THREE.DoubleSide}),kernel.SNAKE_N);
  snakePlates.castShadow=true;snakePlates.frustumCulled=false;kernel.scene.add(snakePlates);
  /* head */
  snakeHead=new kernel.THREE.Group();
  kernel.put("iron",kernel.RB(1.5,1.15,2.2,.3),0,.12,-.3,{uv:1.6});                       // skull
  kernel.put("iron",kernel.RB(1.05,.72,1.7,.24),0,-.02,1.15,{uv:1.4});                    // snout
  kernel.put("steel",kernel.RB(1.7,.34,1.5,.12),0,.72,-.15,{rx:-.12,uv:1.4});             // brow plate
  kernel.put("steel",kernel.RB(.5,.2,1.9,.07),0,.52,1.05,{rx:.1,uv:1.2});                 // nasal ridge
  [-1,1].forEach(s=>{
    kernel.put("steel",kernel.RB(.62,.16,1.15,.06),s*.72,.55,.45,{rz:s*.3,rx:-.14,uv:1.1}); // brow blades
    kernel.put("iron",kernel.RB(.3,.62,1.3,.1),s*.82,-.12,-.2,{uv:1.2});                  // cheek armour
    // swept horns, two ranks
    kernel.put("bone",kernel.tube([[s*.62,.62,-.6],[s*1.15,1.05,-1.7],[s*1.3,1.25,-3.1],[s*1.12,1.05,-4.3]],.17,16,8),0,0,0);
    kernel.put("bone",kernel.tube([[s*.8,.2,-.8],[s*1.35,.35,-1.9],[s*1.5,.3,-3.0]],.11,12,7),0,0,0);
    kernel.put("dark",kernel.SPH(.3,12,9),s*.68,.28,.62,{sx:.55});                        // eye socket
    for(let i=0;i<6;i++)kernel.put("bone",kernel.CONE(.075,.42-(i%2)*.13,7),s*(.52-i*.03),-.52,1.75-i*.34,{rx:Math.PI});
    kernel.put("bone",kernel.CONE(.11,.78,8),s*.46,-.62,1.9,{rx:Math.PI-.14});            // fangs
    for(let i=0;i<4;i++)kernel.put("steel",kernel.RB(.1,.9-i*.1,.62,.04),s*(.85+i*.22),.28-i*.06,-1.15-i*.4,
      {rz:s*(.5+i*.16),rx:-.3,uv:1});                                        // frill blades
    kernel.put("dark",kernel.SPH(.11,8,6),s*.26,.22,1.96,{sz:.6});                        // nostrils
  });
  for(let i=0;i<5;i++)kernel.put("steel",kernel.CONE(.17,.85-i*.09,6),0,.95,-.5-i*.42,{rx:-.55,sx:.4});
  kernel.flushBuckets(snakeHead,true);
  const eyeMat=new kernel.THREE.MeshStandardMaterial({color:0x2a0e02,emissive:0xff7a1e,emissiveIntensity:2.6,roughness:.25});
  [-1,1].forEach(s=>{const e=new kernel.THREE.Mesh(kernel.SPH(.155,14,10),eyeMat);
    e.position.set(s*.76,.3,.66);e.scale.set(.6,1,1);snakeHead.add(e);kernel.snakeEyes.push(e)});
  kernel.snakeWeak=new kernel.THREE.Mesh(new kernel.THREE.OctahedronGeometry(.34,0),
    new kernel.THREE.MeshStandardMaterial({color:0x0d3a44,emissive:0x2fd8e8,emissiveIntensity:.7,
      roughness:.12,metalness:.15,flatShading:true}));
  kernel.snakeWeak.position.set(0,.98,.32);kernel.snakeWeak.scale.y=1.5;snakeHead.add(kernel.snakeWeak);
  kernel.snakeJaw=new kernel.THREE.Group();kernel.snakeJaw.position.set(0,-.34,-.5);
  kernel.put("iron",kernel.RB(.92,.3,2.5,.12),0,-.14,1.05,{uv:1.3});
  kernel.put("dark",kernel.RB(.74,.12,2.2,.05),0,.04,1.05);
  [-1,1].forEach(s=>{for(let i=0;i<7;i++)
    kernel.put("bone",kernel.CONE(.065,.36-(i%2)*.1,7),s*.4,.16,2.1-i*.32,{});
    kernel.put("bone",kernel.tube([[s*.4,-.2,-.1],[s*.7,-.5,-1.1],[s*.75,-.42,-2.0]],.08,10,6),0,0,0)});
  kernel.flushBuckets(kernel.snakeJaw,true);
  snakeHead.add(kernel.snakeJaw);
  kernel.scene.add(snakeHead);
}

function snakeRadius(t){
  const base=.34+Math.sin(Math.min(1,t*1.12)*Math.PI*.82)*1.5*(1-t*.22);
  /* 尾尖收細（原尾端半徑 .34  blunt 截面，接縫/斷口感明顯） */
  return t<.07?base*(.32+.68*(t/.07)):base;
}

function snakePoint(t,time,out){
  snakeCurve.getPoint(kernel.clamp(t,0,1),out);
  const awake=kernel.snake.awake;
  const sway=Math.sin(time*.85-t*9.5)*(.35+t*t*1.5)*awake;
  const breathe=Math.sin(time*(awake>.5?1.15:.5)-t*4)*.14;
  out.z+=sway;out.y+=breathe+Math.sin(time*.6-t*7)*.22*awake*t;
  if(t>.72){const k=(t-.72)/.28;                                     // head sinks as it sleeps
    out.y-=kernel.snake.sleepT*k*k*5.4;out.x-=kernel.snake.sleepT*k*1.6;
    out.z+=Math.sin(time*.5)*.5*awake*k;
    out.y+=kernel.snake.roarT*k*1.6;}
  if(kernel.snake.hitT>0&&t>.6)out.x-=kernel.snake.hitT*(t-.6)*3.2;               // recoil
  if(kernel.snake.headOffset&&t>.66){
    const k=Math.pow((t-.66)/.34,1.65);out.addScaledVector(kernel.snake.headOffset,k);
  }
  if(kernel.snake.tailOffset&&t<.27){
    const k=Math.pow(1-t/.27,1.5);out.addScaledVector(kernel.snake.tailOffset,k);
  }
  /* 整體移動偏移（擴大活動範圍，AI 驅動）：全長平移＋貼地修正 */
  if(kernel.snake.bodyOffset){
    out.x+=kernel.snake.bodyOffset.x;out.z+=kernel.snake.bodyOffset.z;
    out.y+=kernel.snake.bodyOffset.y||0;
  }
  return out;
}

function updateSnake(time,dt){
  if(kernel.snake.dead>0){snakeSegs.visible=snakeJoints.visible=snakePlates.visible=snakeHead.visible=false;return}
  snakeSegs.visible=snakeJoints.visible=snakePlates.visible=snakeHead.visible=true;
  for(let i=0;i<kernel.SNAKE_N;i++){const t=i/(kernel.SNAKE_N-1)*.965;
    kernel.snakePoint(t,time,_sp);kernel.snakePoint(Math.min(1,t+.02),time,_sp2);
    const dir=_sp2.sub(_sp).normalize();
    _sq.setFromUnitVectors(_sz,dir);
    const r=kernel.snakeRadius(t)*(1+Math.sin(time*1.1-t*10)*.022);
    /* 尾巴接縫封縫：節段長度依實際節距縮放（尾段半徑小但節距不變，
       固定長度 2.2 在尾部/甩尾時拉開露縫）。長 = 節距×1.45 保證重疊。 */
    const tNext0=Math.min(.965,(i+1)/(kernel.SNAKE_N-1)*.965);
    kernel.snakePoint(tNext0,time,_sp3);
    const segDist=_sp.distanceTo(_sp3);
    const segLen=kernel.clamp(segDist*1.5/1.22,2.2,5.2);
    _sm.compose(_sp,_sq,_sv.set(r,r*.92,segLen));
    snakeSegs.setMatrixAt(i,_sm);
    // 球關節放在本節與下一節中點，朝向兩節連線
    _sup.copy(_sp).add(_sp3).multiplyScalar(.5);   // 中點（暫借 _sup，之後重設）
    const jr=r*.99;
    /* 關節球沿節距拉長，尾部小半徑也填滿接縫 */
    _sm.compose(_sup,_sq,_sv.set(jr,jr*.92,Math.max(jr*1.25,segDist*.62)));
    snakeJoints.setMatrixAt(i,_sm);
    _sup.set(0,1,0).applyQuaternion(_sq);
    _sm.compose(_sv.set(_sp.x+_sup.x*r*.86,_sp.y+_sup.y*r*.86,_sp.z+_sup.z*r*.86),_sq,
      _sup.set(1,kernel.clamp(r*.95,.25,1.5),1.15));
    snakePlates.setMatrixAt(i,_sm);}
  snakeSegs.instanceMatrix.needsUpdate=true;
  snakeJoints.instanceMatrix.needsUpdate=true;
  snakePlates.instanceMatrix.needsUpdate=true;
  kernel.snakePoint(.985,time,_sp);kernel.snakePoint(1,time,_sp2);
  snakeHead.position.copy(_sp2);
  const look=_sp2.clone().add(_sp2.clone().sub(_sp).normalize().multiplyScalar(6));
  look.y-=1.2+kernel.snake.sleepT*2;
  if(typeof kernel.P!=="undefined"&&kernel.P.started&&kernel.snake.alert>.14&&kernel.snake.sleepT<.4){
    const k=kernel.clamp((kernel.snake.alert-.14)/.55,0,1);
    look.lerp(kernel.P.pos.clone().add(new kernel.V3(0,1.25,0)),k);
  }
  snakeHead.lookAt(look);
  snakeHead.rotateZ(Math.sin(time*.7)*.05*kernel.snake.awake);
  kernel.snakeJaw.rotation.x=(0.06+Math.max(0,Math.sin(time*.9))*.1)*kernel.snake.awake
    +kernel.snake.roarT*.62+(kernel.snake.jawOpen||0);
  kernel.snakeEyes.forEach(e=>e.material.emissiveIntensity=.12+kernel.snake.awake*(2.2+(kernel.snake.alert||0)*1.5)+kernel.snake.roarT*2);
  kernel.snakeWeak.material.emissiveIntensity=.55+kernel.snake.sleepT*(1.9+Math.sin(time*3.2)*.8);
  kernel.snakeWeak.rotation.y=time*.7;
  kernel.snake.headPos.copy(_sp2);
  kernel.snake.weakPos.copy(_sp2).y+=1.0;
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.buildSnake = buildSnake;
  kernel.snakeRadius = snakeRadius;
  kernel.snakePoint = snakePoint;
  kernel.updateSnake = updateSnake;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ══════════ GEOCRAWLER — the iron serpent ══════════ */
kernel.snake = {hp:100,max:100,awake:1,sleepT:0,dead:0,hitT:0,roarT:0,headPos:new kernel.V3(),weakPos:new kernel.V3()};

kernel.snakeEyes = [];

kernel.SNAKE_N = 38;

_sp = new kernel.V3(); _sp3 = new kernel.V3();
_sp2 = new kernel.V3();
_sq = new kernel.THREE.Quaternion();
_sm = new kernel.THREE.Matrix4();
_sz = new kernel.V3(0,0,1);
_sv = new kernel.V3(); _sup = new kernel.V3(); // 每幀重用，零配置
}
