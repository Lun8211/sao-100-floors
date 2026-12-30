/**
 * 第 47 層 回憶之丘與繁花之城 — 地標建築
 * 職責：噴泉、轉移門、教堂、旅館、回憶之丘花床
 * 來源：原單檔 index.html 第 1178–1609 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：BOX, CHAPEL, CONE, CYL, ExpansionLogic, FOUNTAIN, GATE, INN, M, MAT, MM, RBOX, SHRINE, SPH, STALL_GOODS, TAU, TOR, V3, addSign, bench, cnv, colBox, colCircle, crate, fenceRun, flatDisc, flowerBed, flowerBucket, gableGeo, groundH, hedgeGeo, house, lampPost, lanternPts, lathe, mulberry, partMesh, pick, put, rng, rr, scaleUV, scene, softC, stall, tex, tube, vineArch, waterC
 * 匯出（kernel 共享）：anim, buildShrine, buildTown
 */

let kernel;

 // 動畫物件登錄
function buildFountain(){
  const {x,z}=kernel.FOUNTAIN, base=kernel.M(x,0,z);
  kernel.put("stone",kernel.scaleUV(kernel.lathe([[5.3,0],[5.3,.22],[5.05,.3],[4.95,.95],[5.2,1.08],[5.24,1.22],[4.7,1.26],[4.55,1.05],[4.55,.5]],40),7,1),base,0xe6dcc4);
  for(let i=0;i<16;i++){const a=i/16*kernel.TAU; // 池沿雕花凸緣
    kernel.put("stone",kernel.SPH(.2,10,8),kernel.MM(base,kernel.M(Math.cos(a)*5.12,1.3,Math.sin(a)*5.12,0,0,0,1,.7,1)),0xf0e6d0);
    kernel.put("solid",kernel.SPH(.09,7,5),kernel.MM(base,kernel.M(Math.cos(a)*5.12,1.46,Math.sin(a)*5.12)),kernel.pick([0xff8fb8,0xf2a0c0,0xffffff]));}
  // 中央花神柱：三層水盤 + 綻放石花
  kernel.put("stone",kernel.lathe([[1.5,.3],[1.35,.6],[.8,.9],[.62,1.5],[.78,1.85],[.55,2.1]],26),base,0xece2cc);
  kernel.put("stone",kernel.lathe([[.2,2.02],[1.7,2.1],[2.05,2.34],[2.1,2.52],[1.9,2.56],[1.6,2.42],[.3,2.3]],30),base,0xf0e6d0);
  kernel.put("stone",kernel.lathe([[.42,2.3],[.34,3.1],[.5,3.4],[.36,3.62]],20),base,0xece2cc);
  kernel.put("stone",kernel.lathe([[.12,3.56],[1.0,3.62],[1.24,3.82],[1.26,3.96],[1.05,3.98],[.2,3.84]],26),base,0xf0e6d0);
  kernel.put("stone",kernel.lathe([[.26,3.8],[.2,4.5],[.3,4.72]],16),base,0xece2cc);
  for(let i=0;i<8;i++){const a=i/8*kernel.TAU; // 石花瓣
    const pg=kernel.SPH(.62,14,10);
    kernel.put("stone",pg,kernel.MM(base,kernel.M(Math.cos(a)*.62,5.02,Math.sin(a)*.62,-a,0,0),kernel.M(0,0,0,0,0,-.72),kernel.M(0,0,0,0,0,0,1.25,.24,.62)),0xf6ead8);
    kernel.put("solid",kernel.SPH(.09,8,6),kernel.MM(base,kernel.M(Math.cos(a)*1.18,5.34,Math.sin(a)*1.18)),0xffb7cf);}
  kernel.put("crystal",kernel.lathe([[.001,4.86],[.2,5.02],[.26,5.3],[.12,5.72],[.001,5.98]],12),base,0x9fd4f2);
  for(let i=0;i<8;i++){const a=i/8*kernel.TAU+.39; // 小天使魚嘴（簡化花苞噴口）
    kernel.put("stone",kernel.SPH(.24,10,8),kernel.MM(base,kernel.M(Math.cos(a)*1.05,1.72,Math.sin(a)*1.05,0,0,0,1,1.25,1)),0xece2cc);
    kernel.put("gold",kernel.CYL(.05,.075,.3,8),kernel.MM(base,kernel.M(Math.cos(a)*1.3,1.92,Math.sin(a)*1.3,-a+Math.PI/2,0,1.1)),0xc9a04d);}
  // 水面
  const wmat=new kernel.THREE.MeshPhysicalMaterial({map:kernel.tex(kernel.waterC),roughness:.06,transparent:true,opacity:.9,color:0xcfe6ee,envMapIntensity:1.6});
  wmat.map.repeat.set(4,4);
  const water=new kernel.THREE.Mesh(new kernel.THREE.CircleGeometry(4.62,40),wmat);
  water.rotation.x=-Math.PI/2;water.position.set(x,.94,z);kernel.scene.add(water);
  const w2=new kernel.THREE.Mesh(new kernel.THREE.CircleGeometry(1.86,28),wmat);
  w2.rotation.x=-Math.PI/2;w2.position.set(x,2.46,z);kernel.scene.add(w2);
  const w3=new kernel.THREE.Mesh(new kernel.THREE.CircleGeometry(1.08,24),wmat);
  w3.rotation.x=-Math.PI/2;w3.position.set(x,3.9,z);kernel.scene.add(w3);
  kernel.anim.fountainWater=wmat;
  // 水柱粒子（拋物線）
  const N=900,pos=new Float32Array(N*3),seeds=[];
  for(let i=0;i<N;i++){
    const kind=i%10;
    if(kind<3)seeds.push({o:[0,5.9,0],a:kernel.rr(0,kernel.TAU),sp:kernel.rr(.4,1.15),up:kernel.rr(2.6,3.4),t:kernel.rng()});
    else if(kind<6){const a=(i%8)/8*kernel.TAU+.39;seeds.push({o:[Math.cos(a)*1.32,2.02,Math.sin(a)*1.32],a,sp:kernel.rr(2.2,2.7),up:kernel.rr(2.2,2.7),t:kernel.rng()})}
    else if(kind<8){const a=kernel.rr(0,kernel.TAU);seeds.push({o:[Math.cos(a)*2.02,2.5,Math.sin(a)*2.02],a,sp:kernel.rr(.5,.9),up:kernel.rr(.2,.6),t:kernel.rng()})}
    else{const a=kernel.rr(0,kernel.TAU);seeds.push({o:[Math.cos(a)*1.2,3.94,Math.sin(a)*1.2],a,sp:kernel.rr(.4,.7),up:kernel.rr(.1,.4),t:kernel.rng()})}
  }
  const g=new kernel.THREE.BufferGeometry();
  g.setAttribute("position",new kernel.THREE.BufferAttribute(pos,3));
  const pts=new kernel.THREE.Points(g,new kernel.THREE.PointsMaterial({size:.11,map:kernel.tex(kernel.softC,false),transparent:true,opacity:.85,color:0xd8f0fa,depthWrite:false,blending:kernel.THREE.AdditiveBlending}));
  pts.position.set(x,0,z);pts.frustumCulled=false;kernel.scene.add(pts);
  kernel.anim.fountain={pts,seeds,pos};
  kernel.colCircle(x,z,5.45,-.1,1.25);
  if(kernel.addPlatform)kernel.addPlatform({x,z,r:5.3,rIn:4.5,top:1.26}); // 噴泉邊環可站（2026-12-27）
}

function buildGate(){
  const {x,z}=kernel.GATE, base=kernel.M(x,0,z);
  kernel.flatDisc(x,z,7.6,"stone",.45,.14); // 高度階梯 .14（主道 .08 差 .06）
  kernel.put("stone",kernel.CYL(6.4,6.8,.34,36),kernel.MM(base,kernel.M(0,.17,0)),0xd8cdb4);
  kernel.put("stone",kernel.CYL(5.2,5.5,.3,36),kernel.MM(base,kernel.M(0,.48,0)),0xe6dcc4);
  if(kernel.addPlatform){kernel.addPlatform({x,z,r:6.55,top:.34});
    kernel.addPlatform({x,z,r:5.35,top:.63});} // 轉移門兩階支撐（修復 3）
  // 符文環（發光）
  const runeC=kernel.cnv(1024,64,(g,w,h)=>{g.clearRect(0,0,w,h);const R=kernel.mulberry(7);
    g.strokeStyle="#9fe0ff";g.fillStyle="#9fe0ff";g.lineWidth=3;
    g.beginPath();g.moveTo(0,6);g.lineTo(w,6);g.moveTo(0,h-6);g.lineTo(w,h-6);g.stroke();
    for(let i=0;i<48;i++){const cx=(i+.5)*w/48;
      g.save();g.translate(cx,h/2);g.rotate((R()-.5)*.4);
      const k=(R()*4)|0;
      if(k===0){g.beginPath();g.arc(0,0,11,0,7);g.stroke();g.beginPath();g.arc(0,0,3.4,0,7);g.fill()}
      else if(k===1){g.beginPath();g.moveTo(0,-14);g.lineTo(11,10);g.lineTo(-11,10);g.closePath();g.stroke()}
      else if(k===2){g.beginPath();g.moveTo(-9,-13);g.lineTo(9,0);g.lineTo(-9,13);g.stroke()}
      else{g.strokeRect(-9,-12,18,24);g.beginPath();g.moveTo(-9,0);g.lineTo(9,0);g.stroke()}
      g.restore()}});
  const runeTex=kernel.tex(runeC);runeTex.repeat.set(2,1);
  const ring=new kernel.THREE.Mesh(new kernel.THREE.CylinderGeometry(4.55,4.55,.3,44,1,true),
    new kernel.THREE.MeshBasicMaterial({map:runeTex,transparent:true,side:kernel.THREE.DoubleSide,depthWrite:false,blending:kernel.THREE.AdditiveBlending}));
  ring.position.set(x,.78,z);kernel.scene.add(ring);kernel.anim.runeRing=ring;
  // 雙柱 + 拱 + 水晶
  for(const s of [-1,1]){
    const m=kernel.MM(base,kernel.M(s*4.4,0,0));
    kernel.put("stone",kernel.scaleUV(kernel.BOX(1.7,1.1,1.7),.6,.5),kernel.MM(m,kernel.M(0,.55,0)),0xcfc2a8);
    kernel.put("stone",kernel.lathe([[.62,1.0],[.7,1.3],[.52,1.7],[.46,6.4],[.54,6.9],[.72,7.3],[.78,7.7]],18),m,0xece2cc);
    for(let i=0;i<8;i++){const a=i/8*kernel.TAU; // 柱身凹槽飾條
      kernel.put("stone",kernel.CYL(.055,.055,4.7,6),kernel.MM(m,kernel.M(Math.cos(a)*.5,4.05,Math.sin(a)*.5)),0xd8cdb4);}
    kernel.put("gold",kernel.TOR(.56,.06),kernel.MM(m,kernel.M(0,6.86,0,0,Math.PI/2)),0xc9a04d);
    kernel.put("gold",kernel.TOR(.6,.05),kernel.MM(m,kernel.M(0,1.62,0,0,Math.PI/2)),0xc9a04d);
    // 花藤纏柱
    for(let i=0;i<24;i++){const t=i/24,a=t*14+s*2;
      kernel.put("canopy",kernel.SPH(kernel.rr(.16,.3),8,6),kernel.MM(m,kernel.M(Math.cos(a)*.58,1.2+t*5.6,Math.sin(a)*.58)),kernel.pick([0x4f7040,0x5d7d46]));
      if(kernel.rng()>.45)kernel.put("solid",kernel.SPH(.085,7,5),kernel.MM(m,kernel.M(Math.cos(a)*.74,1.3+t*5.6,Math.sin(a)*.74)),kernel.pick([0xff8fb8,0xffffff,0xf2a0c0]));}
    kernel.colCircle(x+s*4.4,z,1.0);
  }
  const pts=[];
  for(let i=0;i<=20;i++){const t=i/20,a=Math.PI*(1-t);
    pts.push([Math.cos(a)*4.4,7.7+Math.sin(a)*2.6,0])}
  kernel.put("stone",kernel.tube(pts,.34,36),base,0xece2cc);
  kernel.put("gold",kernel.tube(pts.map(p=>[p[0],p[1]+.4,p[2]]),.07,36),base,0xc9a04d);
  for(let i=1;i<10;i++){const t=i/10,a=Math.PI*(1-t);
    kernel.put("stone",kernel.SPH(.22,10,8),kernel.MM(base,kernel.M(Math.cos(a)*4.4,7.7+Math.sin(a)*2.6,.36)),0xf0e6d0);
    kernel.put("solid",kernel.SPH(.1,7,5),kernel.MM(base,kernel.M(Math.cos(a)*4.4,7.7+Math.sin(a)*2.6,.56)),0xff8fb8);}
  // 中央懸浮傳送水晶 + 光幕
  const cry=new kernel.THREE.Group();cry.position.set(x,7.6,z);kernel.scene.add(cry);
  const cm=kernel.partMesh([
    [kernel.lathe([[.001,-1.15],[.34,-.5],[.44,0],[.3,.62],[.001,1.25]],10),kernel.M(),0x7fc8f2],
    [kernel.TOR(.78,.045),kernel.M(0,0,0,0,Math.PI/2.4),0xc9a04d],
    [kernel.TOR(.95,.03),kernel.M(0,0,0,.7,Math.PI/1.7),0xe8b84d],
  ],kernel.MAT.crystal);
  cry.add(cm);kernel.anim.gateCrystal=cry;
  const curtain=new kernel.THREE.Mesh(new kernel.THREE.PlaneGeometry(7.6,7.2,1,1),new kernel.THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:kernel.THREE.DoubleSide,blending:kernel.THREE.AdditiveBlending,
    uniforms:{uTime:{value:0},uOn:{value:.5}},
    vertexShader:"varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:`varying vec2 v;uniform float uTime,uOn;
      void main(){float x=v.x-.5;float arch=1.-smoothstep(.30,.5,abs(x)+max(0.,v.y-.72)*.85);
        float flow=sin(v.y*26.-uTime*2.6+sin(v.x*14.)*1.6)*.5+.5;
        float streak=pow(sin(v.x*90.+sin(v.y*8.-uTime)*2.)*.5+.5,6.);
        vec3 c=mix(vec3(.16,.42,.78),vec3(.62,.86,1.),flow*.6+streak*.7);
        float a=arch*(.13+flow*.12+streak*.3)*uOn*2.*smoothstep(0.,.12,v.y);
        gl_FragColor=vec4(c,a);}`}));
  curtain.position.set(x,4.1,z);kernel.scene.add(curtain);kernel.anim.gateCurtain=curtain;
  // 兩側花壇與旗
  kernel.flowerBed(x-7.6,z+1,.3,4.6,1.8,0xff6b9d);
  kernel.flowerBed(x+7.6,z+1,-.3,4.6,1.8,0xa882f5);
}

function bannerPole(x,z,col,emblem){
  const y=kernel.groundH(x,z),base=kernel.M(x,y,z);
  kernel.put("beam",kernel.CYL(.05,.08,6.4,9),kernel.MM(base,kernel.M(0,3.2,0)),0x5a4630);
  kernel.put("gold",kernel.SPH(.12,10,8),kernel.MM(base,kernel.M(0,6.56,0)),0xe8b84d);
  kernel.put("metal",kernel.CYL(.025,.025,1.5,7),kernel.MM(base,kernel.M(.72,6.1,0,0,0,Math.PI/2)),0x8a7a4a);
  const bc=kernel.cnv(192,384,(g,w,h)=>{
    g.fillStyle=col;g.fillRect(0,0,w,h);
    const gr=g.createLinearGradient(0,0,w,0);
    gr.addColorStop(0,"rgba(0,0,0,.3)");gr.addColorStop(.5,"rgba(255,255,255,.12)");gr.addColorStop(1,"rgba(0,0,0,.3)");
    g.fillStyle=gr;g.fillRect(0,0,w,h);
    g.strokeStyle="#e8c98a";g.lineWidth=5;g.strokeRect(10,10,w-20,h-20);
    g.fillStyle="#e8c98a";g.beginPath();g.moveTo(0,h);g.lineTo(w/2,h-58);g.lineTo(w,h);g.lineTo(w,h-14);g.lineTo(w/2,h-72);g.lineTo(0,h-14);g.closePath();g.fill();
    const cx=w/2,cy=h*.36;
    g.strokeStyle="#e8c98a";g.lineWidth=4;g.beginPath();g.arc(cx,cy,62,0,7);g.stroke();
    for(let i=0;i<8;i++){const a=i/8*kernel.TAU;g.fillStyle=emblem||"#ffd9e6";g.beginPath();
      g.ellipse(cx+Math.cos(a)*30,cy+Math.sin(a)*30,24,12,a,0,7);g.fill()}
    g.fillStyle="#ffd23e";g.beginPath();g.arc(cx,cy,13,0,7);g.fill();
  });
  const g2=new kernel.THREE.PlaneGeometry(1.34,2.9,12,16);
  g2.translate(.72,-1.5,0);
  const m=new kernel.THREE.Mesh(g2,new kernel.THREE.MeshStandardMaterial({map:kernel.tex(bc,false),side:kernel.THREE.DoubleSide,roughness:.95}));
  m.position.set(x,y+6.06,z);m.castShadow=true;kernel.scene.add(m);
  (kernel.anim.banners=kernel.anim.banners||[]).push({m,base:g2.attributes.position.array.slice(),ph:kernel.rng()*9});
  kernel.colCircle(x,z,.24);
}

function buildChapel(){
  const x=kernel.CHAPEL.x-3.5, z=kernel.CHAPEL.z, ry=Math.PI/2; // 正面朝東（+X）；中心外移讓正面不擠店屋背牆
  const base=kernel.M(x,0,z,ry);
  const w=15,d=20,h=9.6; // 2026-12-29b 教堂再大幅擴大 15x20=300（前版 10.6x17=180，+67%）+挑高
  // 空心教堂（2026-12-15 世界擴充）：牆分段、正面留 2.4m 雙開門洞，室內可進。
  // 本地座標：正面 +Z（世界朝東），w=橫寬 9、d=縱深 15。
  kernel.put("stone",kernel.scaleUV(kernel.BOX(w+.66,1,.66),2,.5),kernel.MM(base,kernel.M(0,.4,-d/2-.18)),0xcfc2a8); // 石基台座凸出 .51 可站
  for(const sd of [-1,1]){
    kernel.put("stone",kernel.scaleUV(kernel.BOX(.66,1,d+.66),2,.5),kernel.MM(base,kernel.M(sd*(w/2+.18),.4,0)),0xcfc2a8);
    const fl=w/2-1.2;
    kernel.put("stone",kernel.scaleUV(kernel.BOX(fl,1,.66),1,.5),kernel.MM(base,kernel.M(sd*(1.2+fl/2),.4,d/2+.18)),0xcfc2a8);
    kernel.put("plasterShell",kernel.scaleUV(kernel.BOX(.36,h,d-.7),1.8,1.5),kernel.MM(base,kernel.M(sd*(w/2-.18),h/2+.7,0)),0xf2ede4);
    kernel.put("plasterShell",kernel.scaleUV(kernel.BOX(fl,h,.36),1,1.5),kernel.MM(base,kernel.M(sd*(1.2+fl/2),h/2+.7,d/2-.18)),0xf2ede4);
  }
  kernel.put("plasterShell",kernel.scaleUV(kernel.BOX(w,h,.36),1.8,1.5),kernel.MM(base,kernel.M(0,h/2+.7,-d/2+.18)),0xf2ede4);
  kernel.put("plasterShell",kernel.scaleUV(kernel.BOX(2.4,h-3.9,.36),.6,1),kernel.MM(base,kernel.M(0,.7+3.9+(h-3.9)/2,d/2-.18)),0xf2ede4);
  // 室內地板（紅毯走道 + 石地）與高天花
  kernel.put("stone",kernel.scaleUV(kernel.BOX(w-.5,.12,d-.5),2,3),kernel.MM(base,kernel.M(0,.06,0)),0xd8cdb4); // 地板 +0.04
  kernel.put("chapelRed",kernel.BOX(3.1,.04,d-3.4),kernel.MM(base,kernel.M(0,.17,.6)),0xa8324a); // 紅毯加寬，中央走道 3.2m // 紅毯底 .15（地板頂 .12 差 .03）
  kernel.put("chapelGold",kernel.BOX(2.34,.03,.3),kernel.MM(base,kernel.M(0,.145,d/2-1.4)),0xd4af5a); // 金飾門檻頂 .16（紅毯頂 .19 差 .03）
  kernel.put("stone",kernel.BOX(2.6,.09,.62),kernel.MM(base,kernel.M(0,.105,d/2-.2)),0xd8cdb4); // 門檻條頂 .15（地板頂 .12 差 .03）
  kernel.put("woodShell",kernel.scaleUV(kernel.BOX(w-.6,.16,d-.6),2,3),kernel.MM(base,kernel.M(0,9.05,0)),0x7a5a3c);
  for(let i=0;i<6;i++)kernel.put("beamShell",kernel.BOX(w-.7,.24,.26),kernel.MM(base,kernel.M(0,8.86,-d/2+2+i*(d-4)/5)),0x543c20);
  // 扶壁
  for(const s of [-1,1])for(let i=0;i<4;i++){const pz=-d/2+1.6+i*(d-3.2)/3;
    kernel.put("stone",kernel.scaleUV(kernel.BOX(.9,7.4,1.1),.4,1.4),kernel.MM(base,kernel.M(s*(w/2+.4),4.1,pz)),0xe2d8c2);
    kernel.put("stone",kernel.BOX(1.05,.5,1.3),kernel.MM(base,kernel.M(s*(w/2+.38),8.05,pz,0,0,s*.6)),0xece2cc);
    kernel.put("stone",kernel.CONE(.42,1.3,8),kernel.MM(base,kernel.M(s*(w/2+.4),8.95,pz)),0x5d6f8a);
    kernel.put("gold",kernel.SPH(.1,8,6),kernel.MM(base,kernel.M(s*(w/2+.4),9.71,pz)),0xe8b84d);
  }
  // 高聳屋頂
  kernel.put("plasterShell",kernel.gableGeo(w-.1,4.4,d-.1,.2),kernel.MM(base,kernel.M(0,h+.72,0)),0xf2ede4);
  kernel.put("roofShell",kernel.gableGeo(w+1.3,4.7,d+1.2,.36),kernel.MM(base,kernel.M(0,h+.82,0)),0x5d6f8a);
  for(let i=0;i<Math.floor((d+1)/.52);i++)
    kernel.put("roofShell",kernel.CYL(.18,.18,.5,9),kernel.MM(base,kernel.M(0,h+5.62,-(d+1)/2+.3+i*.52,0,Math.PI/2)),0x5d6f8a);
  // 彩繪尖拱窗
  function stainWin(m,s){
    kernel.put("stone",kernel.BOX(1.5*s,4.1*s,.18),kernel.MM(m,kernel.M(0,0,.02)),0xe2d8c2);
    kernel.put("stone",kernel.CYL(.75*s,.75*s,.18,18),kernel.MM(m,kernel.M(0,2.05*s,.02,0,Math.PI/2)),0xe2d8c2);
    const sh=new kernel.THREE.Shape();
    sh.moveTo(-.62*s,-1.95*s);sh.lineTo(.62*s,-1.95*s);sh.lineTo(.62*s,1.4*s);
    sh.quadraticCurveTo(.62*s,2.3*s,0,2.78*s);sh.quadraticCurveTo(-.62*s,2.3*s,-.62*s,1.4*s);sh.closePath();
    const g=new kernel.THREE.ShapeGeometry(sh,14);
    const uv=g.attributes.uv,p=g.attributes.position;
    for(let i=0;i<uv.count;i++)uv.setXY(i,(p.getX(i)/(1.24*s))+.5,(p.getY(i)/(4.73*s))+.41);
    kernel.put("stainShell",g,kernel.MM(m,kernel.M(0,0,.13)),0xffffff);
    kernel.put("stone",kernel.BOX(.12,4.4*s,.08),kernel.MM(m,kernel.M(0,.2,.17)),0xd8cdb4);
  }
  for(const s of [-1,1])for(let i=0;i<4;i++){
    const pz=-d/2+3.2+i*(d-6.4)/3;
    stainWin(kernel.MM(base,kernel.M(s*w/2,5.1,pz,s*Math.PI/2)),1.18);
  }
  // 正面：玫瑰窗 + 尖拱大門
  const fz=d/2;
  stainWin(kernel.MM(base,kernel.M(0,6.7,fz)),1.3);
  kernel.put("stone",kernel.TOR(1.32,.16),kernel.MM(base,kernel.M(0,11.9,fz+.1)),0xece2cc);
  {const roseC=kernel.cnv(256,256,(g,w2,h2)=>{g.fillStyle="#1c2438";g.beginPath();g.arc(128,128,128,0,7);g.fill();
     const cols=["#c44f7a","#3f7fc4","#e8a83c","#7a4fa3","#2e8a8a"];
     for(let ring=0;ring<3;ring++){const n=8+ring*4,rad=34+ring*34;
       for(let i=0;i<n;i++){const a=i/n*kernel.TAU+ring*.3;g.fillStyle=cols[(i+ring)%5];g.beginPath();
         g.ellipse(128+Math.cos(a)*rad,128+Math.sin(a)*rad,20-ring*2,11,a,0,7);g.fill();
         g.strokeStyle="rgba(16,20,32,.9)";g.lineWidth=3;g.stroke()}}
     g.fillStyle="#ffd23e";g.beginPath();g.arc(128,128,20,0,7);g.fill();
     for(let i=0;i<8;i++){const a=i/8*kernel.TAU;g.fillStyle="#fff";g.beginPath();
       g.ellipse(128+Math.cos(a)*13,128+Math.sin(a)*13,10,5,a,0,7);g.fill()}});
   const rose=new kernel.THREE.Mesh(new kernel.THREE.CircleGeometry(1.28,30),
     new kernel.THREE.MeshStandardMaterial({map:kernel.tex(roseC,false),emissiveMap:kernel.tex(roseC,false),emissive:0xffffff,emissiveIntensity:.4,roughness:.35}));
   const rp=new kernel.V3(0,11.9,fz+.12).applyMatrix4(base);
   rose.position.copy(rp);rose.rotation.y=ry;kernel.scene.add(rose);kernel.anim.rose=rose;}
  for(const s of [-1,1])kernel.put("stone",kernel.BOX(.42,4.6,.5),kernel.MM(base,kernel.M(s*1.41,2.9,fz+.12)),0xe2d8c2);
  kernel.put("stone",kernel.BOX(3.24,.5,.5),kernel.MM(base,kernel.M(0,4.95,fz+.12)),0xe2d8c2);
  kernel.put("stone",kernel.CYL(1.6,1.6,.5,22),kernel.MM(base,kernel.M(0,5.2,fz+.12,0,Math.PI/2)),0xe2d8c2);
  for(const s of [-1,1]){
    kernel.put("stone",kernel.lathe([[.2,0],[.24,.3],[.15,.7],[.13,3.6],[.2,4.0],[.24,4.3]],12),kernel.MM(base,kernel.M(s*1.85,.6,fz+.35)),0xece2cc);
  }
  for(const s of [-1,1])kernel.put("gold",kernel.SPH(.13,10,8),kernel.MM(base,kernel.M(s*1.41,2.5,fz+.42)),0xe8b84d); // 門框金飾（原浮在門洞中央擋路，2026-12-27 夜移至門框柱）
  for(let i=0;i<3;i++)kernel.put("stone",kernel.BOX(4.6-i*.5,.22,1.5-i*.36),kernel.MM(base,kernel.M(0,.12+i*.2,fz+.85-i*.18)),0xd8cdb4);
  // 鐘塔
  const tm=kernel.MM(base,kernel.M(-w/2-1.2,0,fz-1.6));
  kernel.put("stone",kernel.scaleUV(kernel.BOX(3.4,13.5,3.4),.9,3.2),kernel.MM(tm,kernel.M(0,6.75,0)),0xe6dcc4);
  for(let i=0;i<4;i++)kernel.put("stone",kernel.BOX(3.7,.34,3.7),kernel.MM(tm,kernel.M(0,3.2+i*3.3,0)),0xd0c2a4);
  for(const [px,pz] of [[-1.7,-1.7],[1.7,-1.7],[-1.7,1.7],[1.7,1.7]]){
    kernel.put("stone",kernel.CYL(.2,.26,13.5,9),kernel.MM(tm,kernel.M(px,6.75,pz)),0xd8cdb4);
    kernel.put("stone",kernel.CONE(.34,1.7,8),kernel.MM(tm,kernel.M(px,15.6,pz)),0x5d6f8a);
    kernel.put("gold",kernel.SPH(.11,8,6),kernel.MM(tm,kernel.M(px,16.58,pz)),0xe8b84d);
  }
  stainWin(kernel.MM(tm,kernel.M(0,5.4,1.72)),.72);
  stainWin(kernel.MM(tm,kernel.M(1.72,5.4,0,Math.PI/2)),.72);
  // 鐘室拱窗（深色洞口 + 鐘）
  for(let i=0;i<4;i++){const a=i*Math.PI/2;
    const m=kernel.MM(tm,kernel.M(Math.sin(a)*1.72,11.6,Math.cos(a)*1.72,a));
    kernel.put("solid",kernel.BOX(1.5,2.9,.14),kernel.MM(m,kernel.M(0,0,.02)),0x1e242e);
    kernel.put("solid",kernel.CYL(.75,.75,.14,16),kernel.MM(m,kernel.M(0,1.45,.02,0,Math.PI/2)),0x1e242e);
    kernel.put("stone",kernel.BOX(.14,3.1,.1),kernel.MM(m,kernel.M(0,0,.1)),0xd8cdb4);
  }
  kernel.put("stone",kernel.BOX(4.1,.5,4.1),kernel.MM(tm,kernel.M(0,13.75,0)),0xd0c2a4);
  kernel.put("roof",kernel.CONE(3.1,4.6,4),kernel.MM(tm,kernel.M(0,16.3,0,Math.PI/4)),0x5d6f8a);
  kernel.put("gold",kernel.CYL(.035,.035,1.7,7),kernel.MM(tm,kernel.M(0,19.3,0)),0xe8b84d);
  for(let i=0;i<8;i++){const a=i/8*kernel.TAU; // 塔尖金花
    kernel.put("gold",kernel.SPH(.3,10,8),kernel.MM(tm,kernel.M(Math.cos(a)*.42,19.9,Math.sin(a)*.42,0,0,0,1,.4,.6)),0xe8b84d);}
  kernel.put("gold",kernel.SPH(.2,12,9),kernel.MM(tm,kernel.M(0,19.98,0)),0xf2c96a);
  // 可敲的鐘（獨立樞紐）
  const bellPivot=new kernel.THREE.Group();
  const bp=new kernel.V3(0,12.9,0).applyMatrix4(tm);bellPivot.position.copy(bp);bellPivot.rotation.y=ry;
  const bell=kernel.partMesh([
    [kernel.BOX(1.7,.18,.22),kernel.M(0,-.05,0),0x5a4026],
    [kernel.lathe([[.06,-.14],[.3,-.3],[.42,-.72],[.46,-1.18],[.58,-1.5],[.66,-1.62],[.6,-1.72],[.44,-1.66]],22),kernel.M(),0xc9a04d],
    [kernel.TOR(.5,.045),kernel.M(0,-1.06,0,0,Math.PI/2),0xe8c96a],
    [kernel.TOR(.44,.035),kernel.M(0,-.62,0,0,Math.PI/2),0xa87e34],
    [kernel.SPH(.13,10,8),kernel.M(0,-1.78,0),0x6a5a34],
  ],kernel.MAT.gold);
  bellPivot.add(bell);kernel.scene.add(bellPivot);kernel.anim.bell=bellPivot;kernel.anim.bellSwing=0;
  { // 高窗暖金光束（半透明錐 opacity .08 #FFE8B3，頂點垂直漸層：頂亮→底全淡出）＋縮小吊燈
    const grp=new kernel.THREE.Group();grp.applyMatrix4(base);kernel.scene.add(grp);
    const shaftMat=new kernel.THREE.MeshBasicMaterial({color:0xffe8b3,transparent:true,
      opacity:kernel.ExpansionLogic.CHAPEL_SHAFT_OPACITY,vertexColors:true,
      depthWrite:false,side:kernel.THREE.DoubleSide,blending:kernel.THREE.AdditiveBlending});
    // 共用一份錐幾何（高度分段 12）：頂點色依本地 y 漸層，加色混合下底端色 0＝完全淡出
    const shaftGeo=new kernel.THREE.ConeGeometry(1.15,6.2,18,12,true);
    {const pos=shaftGeo.attributes.position,cols=new Float32Array(pos.count*3);
     for(let i=0;i<pos.count;i++){
       const f=kernel.ExpansionLogic.verticalFadeFactor((pos.getY(i)+3.1)/6.2);
       cols[i*3]=cols[i*3+1]=cols[i*3+2]=f;}
     shaftGeo.setAttribute("color",new kernel.THREE.BufferAttribute(cols,3));}
    for(const s of [-1,1])for(let i=0;i<4;i++){
      const pz=-d/2+3.2+i*(d-6.4)/3;
      const cone=new kernel.THREE.Mesh(shaftGeo,shaftMat);
      cone.position.set(s*(w/2-1.9),3.9,pz);cone.rotation.z=s*.62;grp.add(cone);
      const glow=new kernel.THREE.Mesh(new kernel.THREE.PlaneGeometry(1.3,4.4),
        new kernel.THREE.MeshBasicMaterial({color:0xbce6ff,transparent:true,opacity:.16,depthWrite:false,side:kernel.THREE.DoubleSide}));
      glow.position.set(s*(w/2-.42),5.1,pz);glow.rotation.y=s*Math.PI/2;grp.add(glow); // #BCE6FF 窗光
    }
    for(const cz of [-5.2,0,5.2]){ // 小吊燈：金環 r=.55 + 6 小燭球 r=.05（非巨球）
      const ring=new kernel.THREE.Mesh(kernel.TOR(.55,.035),
        new kernel.THREE.MeshStandardMaterial({color:0xd4af5a,roughness:.32,metalness:.75}));
      ring.position.set(0,6.5,cz);ring.rotation.x=Math.PI/2;grp.add(ring);
      const rod=new kernel.THREE.Mesh(kernel.CYL(.018,.018,2.5,6),
        new kernel.THREE.MeshStandardMaterial({color:0x5a4630,roughness:.8}));
      rod.position.set(0,7.8,cz);grp.add(rod);
      for(let i=0;i<6;i++){const a=i/6*kernel.TAU;
        const candle=new kernel.THREE.Mesh(kernel.SPH(.05,8,6),
          new kernel.THREE.MeshStandardMaterial({color:0xffe8b3,emissive:0xffc06a,emissiveIntensity:.7,roughness:.4}));
        candle.position.set(Math.cos(a)*.55,6.65,cz+Math.sin(a)*.55);grp.add(candle);}
    }
    kernel.anim.chapelShafts=grp;
  }
  { // 牆碰撞分段（門洞可通行）+ 建築登記
    const colLocal=(lx,lz,hw,hd,y0,y1)=>kernel.colBox(
      x+lx*Math.cos(ry)+lz*Math.sin(ry), z-lx*Math.sin(ry)+lz*Math.cos(ry), hw, hd, ry, y0, y1);
    const platLocal=(lx,lz,hw,hd,top)=>{if(kernel.addPlatform)kernel.addPlatform({
      x:x+lx*Math.cos(ry)+lz*Math.sin(ry),z:z-lx*Math.sin(ry)+lz*Math.cos(ry),hw,hd,ry,top})};
    // 牆碰撞上下段 y 範圍（下段石基頂 .9 站上不推出、上段貼牆全高）＋台座/門前三階平台
    colLocal(0,-d/2+.18,w/2+.15,.3,-.1,.89); colLocal(0,-d/2+.18,w/2+.05,.18,.89,10.4);
    platLocal(0,-d/2-.18,w/2+.33,.33,.9);
    for(const sd of [-1,1]){
      colLocal(sd*(w/2-.18),0,.3,d/2+.1,-.1,.89);
      colLocal(sd*(w/2-.18),0,.18,d/2-.05,.89,10.4);
      platLocal(sd*(w/2+.18),0,.33,d/2+.33,.9);
      const fl=w/2-1.2;
      colLocal(sd*(1.2+fl/2),d/2-.18,fl/2+.05,.3,-.1,.89);
      colLocal(sd*(1.2+fl/2),d/2-.18,fl/2,.18,.89,10.4);
      platLocal(sd*(1.2+fl/2),d/2+.18,fl/2,.33,.9);
    }
    for(let i=0;i<3;i++)platLocal(0,d/2+.85-i*.18,(4.6-i*.5)/2,(1.5-i*.36)/2,.23+i*.2); // 門前三階
    kernel.buildings.push({id:'chapel',x,z,ry,w,d,h,base,doorX:0,doorW:2.4,doorH:3.85,
      floors:1,gy:0,type:'chapel',name:'婚禮教堂',featured:true,ceilY:9.05});
  }
  const tw=new kernel.V3(-w/2-1.2,0,fz-1.6).applyMatrix4(base);
  kernel.colBox(tw.x,tw.z,1.85,1.85,ry);
  // 婚禮庭園：白拱、長椅排、花柱
  kernel.vineArch(x+14.5,z+9.5,-.5,4.4,3.6,{cols:[0xffffff,0xf2d3dc,0xffb7cf]});
  for(let r2=0;r2<3;r2++)for(const s of [-1,1])
    kernel.bench(x+14.5+s*2.2+Math.sin(-.5)*r2*1.7,z+13.4+r2*1.7,Math.PI-.5+ (s>0?0:0));
  kernel.flowerBed(x+14,z-8.5,.2,6,2,0xffffff);
  kernel.flowerBed(x+15,z+16.5,-.15,6,2,0xffb7cf);
  kernel.anim.chapelDoor=new kernel.V3(x+ (d/2+1.6),0,z);
}


function buildInn(){
  const x=kernel.INN.x+3.5, z=kernel.INN.z, ry=-Math.PI/2; // 正面朝西；中心外移讓正面/露台不擠店屋
  const main=kernel.house(x,z,ry,{w:21,d:14.5,floors:4,col:0xefe7d8,roof:0xc96f4b,rh:4.0,doorX:0,type:'inn',name:'庭園旅館',featured:true}); // 2026-12-29b 再大幅擴大 21x14.5=305（前版 16.4x11.8=194，+57%）、4樓探索層
  main.id='inn';
  const base=main.base;
  // 門廊：柱 + 斜棚 + 吊燈 + 招牌
  for(const s of [-1,1])for(let i=0;i<2;i++){
    const px=s*(1.9+i*3.1);
    kernel.put("beam",kernel.lathe([[.2,0],[.16,.3],[.11,.6],[.1,3.2],[.16,3.5]],12),kernel.MM(base,kernel.M(px,0,9.3)),0x6a4c2c);
    const wp=new kernel.V3(px,0,9.3).applyMatrix4(base);kernel.colCircle(wp.x,wp.z,.3);
  }
  const pg=new kernel.THREE.PlaneGeometry(13.2,3.6,16,4);
  {const p=pg.attributes.position;
   for(let i=0;i<p.count;i++){const py=p.getY(i);p.setZ(i,Math.sin((py/3.4+.5)*Math.PI)*.16)}
   pg.computeVertexNormals();}
  kernel.put("roof",kernel.scaleUV(pg,3.4,1.1),kernel.MM(base,kernel.M(0,3.95,8.35,0,-Math.PI/2+.34)),0xc96f4b);
  kernel.put("beam",kernel.BOX(13.2,.16,.14),kernel.MM(base,kernel.M(0,3.42,9.8)),0x543c20);
  for(let i=0;i<11;i++){const px=-5.75+i*1.15;
    kernel.put("canopy",kernel.SPH(kernel.rr(.24,.4),8,6),kernel.MM(base,kernel.M(px,3.62,9.75)),kernel.pick([0x4f7040,0x5d7d46]));
    kernel.put("solid",kernel.SPH(.1,7,5),kernel.MM(base,kernel.M(px+.2,3.5,10.0)),kernel.pick([0xff8fb8,0xffffff,0xe86a7a]));
    if(i%2===0){kernel.put("lamp",kernel.lathe([[.001,-.19],[.12,-.12],[.16,0],[.12,.12],[.001,.19]],11),kernel.MM(base,kernel.M(px,2.95,9.55)),0xffd9a0);
      kernel.put("solid",kernel.CYL(.012,.012,.34,5),kernel.MM(base,kernel.M(px,3.3,9.55)),0x4a3a28);
      kernel.lanternPts.push(new kernel.V3(px,2.95,9.55).applyMatrix4(base));}
  }
  const sp=new kernel.V3(0,4.9,7.7).applyMatrix4(base);
  kernel.addSign(sp.x,sp.y,sp.z,ry,5.2,1.7,"庭園旅館","FLORIA GARDEN INN");
  // 露台：圓桌、遮陽傘、茶具
  for(const [tx,tz,ua] of [[-7.6,12.2,0],[0,13.4,2],[7.6,12.2,4],[-4.2,16.2,5],[4.4,16.4,1]]){ // 露台隨旅館擴大外移
    const m=kernel.MM(base,kernel.M(tx,0,tz));
    kernel.put("metal",kernel.CYL(.05,.3,.08,12),kernel.MM(m,kernel.M(0,.04,0)),0x3a4448);
    kernel.put("metal",kernel.CYL(.035,.035,2.7,8),kernel.MM(m,kernel.M(0,1.35,0)),0x5a4630);
    const ug=new kernel.THREE.ConeGeometry(1.85,.72,14,3,true);
    {const p=ug.attributes.position;
     for(let i=0;i<p.count;i++){const px=p.getX(i),pz=p.getZ(i),a=Math.atan2(pz,px);
       if(Math.hypot(px,pz)>1.2)p.setY(i,p.getY(i)+Math.abs(Math.sin(a*7))*.16)}
     ug.computeVertexNormals();}
    kernel.put("awn"+ua,kernel.scaleUV(ug,3,1),kernel.MM(m,kernel.M(0,2.72,0)),0xffffff);
    kernel.put("gold",kernel.SPH(.07,8,6),kernel.MM(m,kernel.M(0,3.18,0)),0xe8b84d);
    kernel.put("stone",kernel.CYL(.78,.78,.07,20),kernel.MM(m,kernel.M(0,.78,0)),0xf4ecd8);
    kernel.put("cloth",kernel.lathe([[.82,.8],[.8,.62],[.86,.4]],20),m,0xf8f2e4);
    for(let i=0;i<3;i++){const a=i/3*kernel.TAU+tx;
      kernel.put("solid",kernel.CYL(.09,.07,.1,10),kernel.MM(m,kernel.M(Math.cos(a)*.46,.87,Math.sin(a)*.46)),0xffffff);
      kernel.put("solid",kernel.CYL(.075,.075,.02,10),kernel.MM(m,kernel.M(Math.cos(a)*.46,.93,Math.sin(a)*.46)),0x8a5a34);
      // 椅子
      const cm=kernel.MM(m,kernel.M(Math.cos(a)*1.25,0,Math.sin(a)*1.25,-a+Math.PI/2));
      kernel.put("wood",kernel.RBOX(.48,.07,.46,.03),kernel.MM(cm,kernel.M(0,.47,0)),0x9a7450);
      for(const sx of [-1,1])for(const sz of [-1,1])kernel.put("beam",kernel.CYL(.025,.03,.47,7),kernel.MM(cm,kernel.M(sx*.2,.23,sz*.19)),0x5a4026);
      kernel.put("wood",kernel.RBOX(.48,.55,.06,.03),kernel.MM(cm,kernel.M(0,.82,-.22,0,-.1)),0x9a7450);
    }
    kernel.put("solid",kernel.lathe([[.05,.82],[.09,.9],[.06,1.06],[.09,1.12]],10),m,0x7a9ab0);
    for(let i=0;i<5;i++){const a=i/5*kernel.TAU;
      kernel.put("solid",kernel.SPH(.07,7,5),kernel.MM(m,kernel.M(Math.cos(a)*.13,1.24,Math.sin(a)*.13)),kernel.pick([0xff8fb8,0xffd23e,0xffffff]));}
    const wp=new kernel.V3(tx,0,tz).applyMatrix4(base);kernel.colCircle(wp.x,wp.z,1.05);
    // 露台椅互動登記（坐；2026-12-27 家具互動）
    for(let i=0;i<3;i++){const a=i/3*kernel.TAU+tx;
      const cp=new kernel.V3(tx+Math.cos(a)*1.25,0,tz+Math.sin(a)*1.25).applyMatrix4(base);
      (kernel.furnitureSpots=kernel.furnitureSpots||[]).push({kind:'chair',x:cp.x,z:cp.z,y:0,
        ry:ry+(-a+Math.PI/2),label:'坐在露台椅上',bName:'庭園旅館露台'});}
  }
  // 溫室側翼（玻璃）
  const gm=kernel.MM(base,kernel.M(15.2,0,1.5));
  // 石基周邊（門口留缺口，室內地板與地面齊平）
  kernel.put("stone",kernel.BOX(5.7,.7,.6),kernel.MM(gm,kernel.M(0,.35,-3.68)),0xd8cdb4); // 石基台座凸出可站
  for(const sd of [-1,1]){
    kernel.put("stone",kernel.BOX(.6,.7,7.4),kernel.MM(gm,kernel.M(sd*2.68,.35,0)),0xd8cdb4);
    kernel.put("stone",kernel.BOX(1.9,.7,.6),kernel.MM(gm,kernel.M(sd*(0.65+0.95),.35,3.68)),0xd8cdb4);
  }
  kernel.put("stone",kernel.BOX(1.3,.14,.5),kernel.MM(gm,kernel.M(0,.07,3.55)),0xd8cdb4);
  const glass=new kernel.THREE.MeshPhysicalMaterial({color:0xbfe0d8,roughness:.08,metalness:0,transparent:true,opacity:.34,side:kernel.THREE.DoubleSide,envMapIntensity:1.3});
  const gh=new kernel.THREE.Group();gh.applyMatrix4(gm);kernel.scene.add(gh);
  // 玻璃牆分片（2026-12-15 世界擴充）：+Z 面中央留 1.3m 門洞可進溫室
  const pane=(w2,h2,px,py,pz,ry2)=>{const m2=new kernel.THREE.Mesh(new kernel.THREE.PlaneGeometry(w2,h2),glass);
    m2.position.set(px,py,pz);m2.rotation.y=ry2;gh.add(m2)};
  pane(5,2.6,0,2,-3.5,0);
  for(const sd of [-1,1]){
    pane(7,2.6,sd*2.5,2,0,Math.PI/2);
    pane(1.85,2.6,sd*(0.65+0.925),2,3.5,0);
  }
  pane(1.3,0.35,0,3.12,3.5,0);
  kernel.put("wood",kernel.scaleUV(kernel.BOX(4.7,.1,6.7),2,3),kernel.MM(gm,kernel.M(0,.06,0)),0x9a7450); // 地板 +0.04
  kernel.put("stone",kernel.BOX(1.54,.09,.62),kernel.MM(gm,kernel.M(0,.10,3.32)),0xd8cdb4); // 門檻條頂 .145（地板頂 .11 差 .035）
  const groof=new kernel.THREE.Mesh(kernel.gableGeo(5.3,1.9,7.3,.3),glass);groof.position.y=3.3;gh.add(groof);
  for(let i=0;i<=6;i++){const pz=-3.5+i*7/6;
    kernel.put("metal",kernel.BOX(5.1,.07,.07),kernel.MM(gm,kernel.M(0,3.3,pz)),0x3f5a54);
    kernel.put("metal",kernel.BOX(.07,2.7,.07),kernel.MM(gm,kernel.M(-2.52,2,pz)),0x3f5a54);
    kernel.put("metal",kernel.BOX(.07,2.7,.07),kernel.MM(gm,kernel.M(2.52,2,pz)),0x3f5a54);
    for(const s of [-1,1])kernel.put("metal",kernel.BOX(3.2,.07,.07),kernel.MM(gm,kernel.M(s*1.32,4.22,pz,0,0,s*.62)),0x3f5a54);
  }
  for(let i=0;i<26;i++){ // 溫室裡的花
    const px=kernel.rr(-2,2),pz=kernel.rr(-3,3);
    {const hr=kernel.rr(.3,.55);kernel.put("canopy",kernel.hedgeGeo(),kernel.MM(gm,kernel.M(px,kernel.rr(.9,1.5),pz,0,0,0,hr,hr*1.05,hr)),kernel.pick([0x4f7d42,0x5d8a4c,0x3f6e3a]));}
    for(let k=0;k<4;k++)kernel.put("solid",kernel.SPH(.09,7,5),kernel.MM(gm,kernel.M(px+kernel.rr(-.35,.35),kernel.rr(1.1,1.8),pz+kernel.rr(-.35,.35))),kernel.pick(kernel.STALL_GOODS));
  }
  const gwp=new kernel.V3(15.2,0,1.5).applyMatrix4(base);
  { // 溫室牆碰撞分段 + 登記（本地座標以旅館 base 為準，門在 +Z 面）
    const colLocal=(lx,lz,hw,hd,y0,y1)=>kernel.colBox(
      x+lx*Math.cos(ry)+lz*Math.sin(ry), z-lx*Math.sin(ry)+lz*Math.cos(ry), hw, hd, ry, y0, y1);
    const platLocal=(lx,lz,hw,hd,top)=>{if(kernel.addPlatform)kernel.addPlatform({
      x:x+lx*Math.cos(ry)+lz*Math.sin(ry),z:z-lx*Math.sin(ry)+lz*Math.cos(ry),hw,hd,ry,top})};
    platLocal(15.2,1.5+3.55,.65,.3,.14); // 溫室門檻台階
    colLocal(15.2,1.5-3.5,2.65,.24,-.1,.69); colLocal(15.2,1.5-3.5,2.55,.14,.69,3.4); platLocal(15.2,1.5-3.68,2.7,.3,.7);
    for(const sd of [-1,1]){
      colLocal(15.2+sd*2.5,1.5,.24,3.65,-.1,.69); colLocal(15.2+sd*2.5,1.5,.14,3.55,.69,3.4); platLocal(15.2+sd*2.68,1.5,.3,3.7,.7);
      colLocal(15.2+sd*(0.65+0.925),1.5+3.5,0.98,.24,-.1,.69); colLocal(15.2+sd*(0.65+0.925),1.5+3.5,0.95,.14,.69,3.4); platLocal(15.2+sd*(0.65+0.925),1.5+3.68,0.95,.3,.7);
    }
    kernel.buildings.push({id:'greenhouse',x:gwp.x,z:gwp.z,ry,w:5,d:7,h:3.3,base:gm,
      doorX:0,doorW:1.3,doorH:2.5,floors:1,gy:0,type:'greenhouse',name:'旅館溫室',
      featured:true,ceilY:3.3,localOrigin:{x:15.2,z:1.5},parentBase:base,parentX:x,parentZ:z});
  }
  kernel.flowerBed(x-13,z+19.5,.1,7,2,0xe86a7a); // 外移避溫室門口淨空（門外落點）
  kernel.anim.innDoor=new kernel.V3(x-8.9,0,z);
}

/* 街道家具門口淨空檢查（2026-12-27 修復 1）：家具中心落入任一建築門口淨空區
 * （門心前方 1.6m＋家具半徑、左右 1.1m＋半徑）時沿街 z 向試移，取第一個淨空位置。 */
function clearOfDoors(x,z,rad){
  const ok=(px,pz)=>{
    for(const b of kernel.buildings||[]){
      const dx=px-b.x,dz=pz-b.z;
      const lx=dx*Math.cos(b.ry)-dz*Math.sin(b.ry), lz=dx*Math.sin(b.ry)+dz*Math.cos(b.ry);
      if(Math.abs(lx-(b.doorX||0))<1.1+rad&&lz>b.d/2-rad&&lz<b.d/2+1.6+rad)return false;
    }
    return true;
  };
  for(const off of [0,3.4,-3.4,6.8,-6.8])if(ok(x,z+off))return [x,z+off];
  return [x,z];
}
/* 建築落位防重疊（2026-12-29）：候選 footprint 與既有建築 SAT 檢查（含 0.8m 間距），
 * 重疊就沿街/徑向試移，全部失敗就跳過該棟——擴大 footprint 不與鄰棟重疊。 */
function placeHouse(x,z,ry,o){
  const L=kernel.ExpansionLogic;
  const cand={x,z,ry,w:o.w||10,d:o.d||9.5};
  const tries=[[0,0],[0,2.6],[0,-2.6],[2.6,0],[-2.6,0],[0,5.2],[0,-5.2],[4.5,2.6],[-4.5,-2.6]];
  // 2026-12-29b：大幅加深後靠教堂/旅館的店屋先試移、再逐步縮深（保正面立面位置），
  // 特色店不因擴大被整棟跳過；縮深只發生在受地標擠壓的那幾棟。
  const nx=Math.sin(ry), nz=Math.cos(ry); // 正面法向（本地 +Z 的世界方向）
  for(const scale of [1,0.86,0.74,0.62].filter(sc=>sc>=(o.minScale||0.62))){ // 環繞屋 minScale .86：縮太深家具分區會擋門
    const dep=cand.d*scale, shift=(cand.d-dep)/2;
    for(const [ox,oz] of tries){
      cand.x=x+ox+nx*shift; cand.z=z+oz+nz*shift;
      const probe={x:cand.x,z:cand.z,ry,w:cand.w,d:dep};
      if(!L||!kernel.buildings.some(b=>b.type!=='greenhouse'&&L.buildingsOverlap(probe,b,0.8)))
        return kernel.house(cand.x,cand.z,ry,{...o,d:dep});
    }
  }
  return null;
}
function buildTown(){
  buildFountain();buildGate();buildChapel();buildInn();
  // 花街兩側店屋（正面朝街）
  const shopNames=[["花冠工坊","FLOWER CROWNS"],["蜜與香草","HONEY & HERB"],["種子行","SEEDS"],["花茶館","TEA HOUSE"],["染坊","DYE WORKS"],["使魔小舖","FAMILIAR GOODS"],["香水鋪","PERFUME"],["花材倉庫",""]];
  let ni=0;
  for(const s of [-1,1]){
    let z=17;
    while(z>-23){
      const w=kernel.rr(9.8,11.2); // 店屋再大幅擴大（2026-12-29b；街面長度有限，寬小增、深大增）
      if(Math.abs(z-w/2-(-3))<6.4&&s<0){z-=4;continue} // 教堂道缺口（隨 w 加大）
      if(Math.abs(z-w/2-(-1))<6.4&&s>0){z-=4;continue}
      // 先決定店名/類型：特色店（花冠工坊/花茶館）加 4 樓探索層，其餘至少兩層
      const namedRoll=kernel.rng();
      const named=ni<shopNames.length&&(namedRoll>.18||ni<6)?shopNames[ni++]:null; // 前六間特色店保證生成（含花茶館/使魔小舖，NPC 作息依賴）
      const type=named?({'花冠工坊':'flowershop','花茶館':'teahouse','蜜與香草':'honey',
        '種子行':'seeds','染坊':'dye','使魔小舖':'familiar','香水鋪':'perfume',
        '花材倉庫':'warehouse'}[named[0]]||'shop'):'shop';
      const featured=type==='flowershop'||type==='teahouse';
      const floorsRoll=kernel.rng()>.3?2:3;
      const dep=featured?kernel.rr(15.8,16.6):kernel.rr(14.6,15.6); // 深 9.4~10.8→14.6~16.6（面積約 +60%）
      const cz=z-w/2, cx=s*(10.1+dep/2+kernel.rr(0,.5)), ry=s<0?Math.PI/2:-Math.PI/2; // 正面維持街面 x≈±10.1、背面加深
      const hse=placeHouse(cx,cz,ry,{w,d:dep,
        floors:featured?4:floorsRoll,gableFront:kernel.rng()>.55,type,name:named?named[0]:'',featured});
      if(!hse){z-=w+kernel.rr(.9,1.6);continue}
      if(named){
        const [t,sub]=named;
        if(featured)hse.id=hse.type;
        const sp=new kernel.V3(0,3.6,hse.d/2+.55).applyMatrix4(hse.base);
        kernel.addSign(sp.x,sp.y,sp.z,ry,2.7,1.0,t,sub);
        // 店面遮陽棚
        const ag=new kernel.THREE.PlaneGeometry(w*.72,1.9,14,3);
        {const p=ag.attributes.position;
         for(let i=0;i<p.count;i++){const px=p.getX(i),py=p.getY(i);
           p.setZ(i,Math.sin(px*3.4)*.05*(1-py/2)+Math.sin((py/1.9+.5)*Math.PI)*.12)}
         ag.computeVertexNormals();}
        kernel.put("awn"+((kernel.rng()*6)|0),kernel.scaleUV(ag,2.2,.8),kernel.MM(hse.base,kernel.M(0,3.05,hse.d/2+.85,0,-Math.PI/2+.42)),0xffffff);
      }
      z-=w+kernel.rr(.9,1.6); // 棟距+placeHouse 防重疊
    }
  }
  // 廣場周邊與後巷房屋（圍合感）
  // 環繞房屋：擴大受限（w<=9.0/d<=8.6，避免相鄰重疊）＋一層升兩層（25% 三層）；
  // 四棟位置外移避開擴大後的店屋背牆/溫室/旅館（2026-12-27 註記）
  const ring=[[-23,29,.9],[-29,17,1.35],[23,30,-.9],[27,22,-1.3],[-19,44,.45],[20,45,-.5],
    [-31,38,.7],[32,39,-.7],[-31,-24,1.2] /* 外移避店屋背牆 */,[30,-23,-1.15] /* 外移避店屋背牆 */,[-44,13,1.57],[45,15,-1.57] /* 外移避溫室 */,
    [-45,-21,1.3],[46,-18,-1.4] /* 外移避旅館 */,[-16,55,.15],[17,57,-.1],[0,64,0],[-35,53,.5],[36,54,-.45]];
  for(const [x,z,ry] of ring)placeHouse(x,z,ry,{w:kernel.rr(11,12.6),d:kernel.rr(10.4,12),
    floors:kernel.rng()>.6?3:2,minScale:0.86}); // 2026-12-29b 環繞屋再大幅擴大（面積約 +55%）+外移+防重疊落位
  // 花攤
  kernel.anim.stalls=[
    [-6.9,7.5,Math.PI/2,0,"晨露花攤"],[6.9,3.5,-Math.PI/2,1,""],
    [-6.9,-9.5,Math.PI/2,3,"丘下花市"],[6.9,-13.5,-Math.PI/2,2,""],
    [-9.5,26.5,2.25,4,""],[9.8,27,-2.2,5,"蜜蜂花房"],
  ].map(([x,z,ry,awn,name])=>{const [cx,cz]=clearOfDoors(x,z,1.9);
    return kernel.stall(cx,cz,ry,awn,name)}); // 攤位內移＋門口淨空檢查
  // 藤蔓拱門：街口、北門
  kernel.vineArch(0,11.5,0,9.6,5.2,{});
  kernel.vineArch(0,-20.5,0,10.4,5.8,{sign:"回憶之丘",sub:"HILL OF MEMORIES",cols:[0xffffff,0xffb7cf,0xf2d3dc]});
  kernel.vineArch(0,33.5,0,9.6,5.0,{});
  // 路燈
  for(const [x,z] of [[-6,14],[6,14],[-6,2],[6,-2],[-6,-14],[6,-18],[-11,20],[11,20],
    [-13,-7.5],[13,1.8],[-20,3],[20,5],[-8,36],[8,36]]){
    const [cx,cz]=clearOfDoors(x,z,.4);kernel.lampPost(cx,cz);}
  // 廣場花壇 + 長椅
  for(let i=0;i<8;i++){const a=i/8*kernel.TAU+.39;
    if(Math.abs(Math.sin(a))>.92)continue;
    const [bx,bz]=clearOfDoors(Math.cos(a)*11.6,20+Math.sin(a)*11.6,2.3);
    kernel.flowerBed(bx,bz,-a+Math.PI/2,4.2,1.7,kernel.pick(kernel.STALL_GOODS));}
  kernel.anim.benches=[
    [-6.8,13.4,2.5],[6.8,13.4,-2.5],[-6.8,26.8,.65],[6.8,26.8,-.65],
    [30.5,-42.5,2.2],[-4.5,-34,.4],[6,-52,-.6],
  ].map(([x,z,ry])=>{const [cx,cz]=clearOfDoors(x,z,1.1);return kernel.bench(cx,cz,ry)});
  // 旗幟
  bannerPole(-6.5,34.5,"#7a2e44");bannerPole(6.5,34.5,"#2e5a66");
  bannerPole(-12.5,8,"#2e5a66");bannerPole(12.5,-7,"#7a2e44");
  bannerPole(-5.5,-19,"#4a3a6e");bannerPole(5.5,-19,"#4a3a6e");
  // 路標
  function signpost(x,z,items){
    const y=kernel.groundH(x,z),base=kernel.M(x,y,z);
    kernel.put("beam",kernel.lathe([[.3,0],[.14,.2],[.09,.6],[.08,3.4],[.13,3.7]],11),base,0x6a4c2c);
    kernel.put("gold",kernel.SPH(.13,10,8),kernel.MM(base,kernel.M(0,3.86,0)),0xe8b84d);
    items.forEach(([t,ry],i)=>{
      const m=kernel.MM(base,kernel.M(0,3.3-i*.52,0,ry));
      kernel.put("wood",kernel.BOX(1.9,.4,.07),kernel.MM(m,kernel.M(.85,0,0)),0x8a6844);
      kernel.put("wood",kernel.CONE(.28,.42,4),kernel.MM(m,kernel.M(2.0,0,0,0,0,-Math.PI/2)),0x8a6844);
      const sp=new kernel.V3(.85,0,.06).applyMatrix4(m);
      kernel.addSign(sp.x,sp.y,sp.z,ry,1.8,.38,t,"");
    });
    kernel.colCircle(x,z,.3);
  }
  signpost(4.6,10.5,[["回憶之丘 →",Math.PI],["婚禮教堂",Math.PI/2],["庭園旅館",-Math.PI/2]]);
  signpost(-3.4,-26.5,[["靈魂之花",Math.PI+.3],["巨大花森林",Math.PI-.6],["弗洛莉亞",.2]]);
  // 水井式花泉小品 + 推車 + 木桶
  for(const [x0,z0,ry] of [[-9,17,.6],[8.6,-4.2,-.4],[-15,30,1.2]]){const [x,z]=clearOfDoors(x0,z0,1.4); // 推車門口淨空規則化
    const base=kernel.M(x,kernel.groundH(x,z),z,ry);
    kernel.put("wood",kernel.scaleUV(kernel.BOX(2.1,.5,1.25),1,.5),kernel.MM(base,kernel.M(0,.82,0,0,0,.05)),0x9a7450);
    for(const s of [-1,1]){
      kernel.put("beam",kernel.TOR(.56,.06),kernel.MM(base,kernel.M(-.2,.56,s*.72)),0x5a4026);
      for(let i=0;i<8;i++){const a=i/8*kernel.TAU;
        kernel.put("beam",kernel.CYL(.028,.028,1.02,6),kernel.MM(base,kernel.M(-.2,.56,s*.72,0,0,a)) ,0x6a4c2c);}
      kernel.put("beam",kernel.tube([[.9,.85,s*.4],[1.7,.7,s*.44],[2.2,.42,s*.46]],.045,8),base,0x6a4c2c);
    }
    kernel.crate(base,-.55,1.08,0,.12,1.05,kernel.pick(kernel.STALL_GOODS));
    kernel.crate(base,.45,1.08,.1,-.18,.95,kernel.pick(kernel.STALL_GOODS));
    kernel.flowerBucket(base,.1,1.1,-.35,kernel.pick(kernel.STALL_GOODS),.9);
    kernel.colBox(x,z,1.3,.8,ry);
  }
  for(const [x0,z0] of [[-11,4],[11.5,9],[-11.5,-16],[15,22],[-16,-10]]){const [x,z]=clearOfDoors(x0,z0,1.0);
    const base=kernel.M(x,kernel.groundH(x,z),z,kernel.rr(0,3));
    for(let i=0;i<3;i++){
      const m=kernel.MM(base,kernel.M(i*.78-(i===2?.4:0),i===2?.92:0,(i%2)*.3));
      kernel.put("wood",kernel.lathe([[.3,0],[.38,.2],[.42,.48],[.38,.78],[.3,.95]],14),m,0xa87e52);
      for(const hh of [.14,.5,.86])kernel.put("metal",kernel.TOR(hh===.5?.435:.365,.022),kernel.MM(m,kernel.M(0,hh,0,0,Math.PI/2)),0x3a3230);
    }
    kernel.colCircle(x,z,.95);
  }
  // 庭園矮籬與鐵欄
  kernel.fenceRun(-20.6,7.5,-20.6,2.2,"iron"); kernel.fenceRun(22.5,6.0,22.5,2.5,"iron"); /* 教堂前庭/溫室門口留缺口 */
  kernel.fenceRun(-46.5,6,-46.5,-16,"iron"); kernel.fenceRun(-46.5,-16,-27,-16,"iron"); /* 避開擴大後教堂 */
}


/* ---------- 回憶之丘頂：白石花床與靈魂之花 ---------- */
function buildShrine(){
  const {x,z}=kernel.SHRINE, y=kernel.groundH(x,z), base=kernel.M(x,y,z);
  // 白石圓壇三階
  kernel.put("plaster",kernel.CYL(7.4,7.9,.4,40),kernel.MM(base,kernel.M(0,.1,0)),0xe2d8c2);
  kernel.put("plaster",kernel.CYL(5.9,6.3,.38,40),kernel.MM(base,kernel.M(0,.44,0)),0xece2cc);
  kernel.put("plaster",kernel.CYL(4.4,4.7,.36,36),kernel.MM(base,kernel.M(0,.76,0)),0xf4ecd8);
  for(let i=0;i<24;i++){const a=i/24*kernel.TAU;
    kernel.put("gold",kernel.BOX(.1,.06,.62),kernel.MM(base,kernel.M(Math.cos(a)*5.15,.615,Math.sin(a)*5.15,-a)),0xc9a04d);} // 刻度條沉入階面，站上不穿腳
  if(kernel.addPlatform){kernel.addPlatform({x,z,r:7.65,top:y+.30});
    kernel.addPlatform({x,z,r:6.1,top:y+.63});
    kernel.addPlatform({x,z,r:4.55,top:y+.94});} // 白石花床三階支撐（修復 6）
  // 中央白石凹槽花床（小說版）+ 小神龕拱（動畫版意象並置）
  kernel.put("stone",kernel.lathe([[2.2,.9],[2.15,1.24],[1.8,1.5],[1.5,1.62],[1.42,1.44],[.6,1.34],[.001,1.32]],32),base,0xf8f2e2);
  kernel.put("solid",kernel.CYL(1.4,1.4,.1,28),kernel.MM(base,kernel.M(0,1.36,0)),0x3d4a34);
  for(let i=0;i<40;i++){const a=kernel.rr(0,kernel.TAU),d=kernel.rr(.35,1.3);
    kernel.put("canopy",kernel.SPH(kernel.rr(.1,.19),8,6),kernel.MM(base,kernel.M(Math.cos(a)*d,1.46,Math.sin(a)*d,0,0,0,1.2,.6,1)),kernel.pick([0x4f7040,0x5d7d46,0x6d8f52]));
    if(kernel.rng()>.4)kernel.put("solid",kernel.SPH(.06,7,5),kernel.MM(base,kernel.M(Math.cos(a)*d,1.58,Math.sin(a)*d)),kernel.pick([0xffffff,0xffd9e6,0xcfe4ff]));}
  for(const s of [-1,1]){ // 神龕雙柱
    kernel.put("stone",kernel.lathe([[.3,.9],[.24,1.2],[.15,1.6],[.13,4.4],[.2,4.8],[.26,5.1]],14),kernel.MM(base,kernel.M(s*2.5,0,-1.4)),0xf0e6d0);
    kernel.put("gold",kernel.TOR(.19,.04),kernel.MM(base,kernel.M(s*2.5,4.55,-1.4,0,Math.PI/2)),0xc9a04d);
    kernel.colCircle(x+s*2.5,z-1.4,.42);
  }
  const pts=[];
  for(let i=0;i<=16;i++){const t=i/16,a=Math.PI*(1-t);
    pts.push([Math.cos(a)*2.5,5.1+Math.sin(a)*1.35,-1.4])}
  kernel.put("stone",kernel.tube(pts,.17,30),base,0xf0e6d0);
  for(let i=0;i<=12;i++){const t=i/12,a=Math.PI*(1-t);
    const px=Math.cos(a)*2.5,py=5.1+Math.sin(a)*1.35;
    kernel.put("canopy",kernel.SPH(kernel.rr(.2,.36),8,6),kernel.MM(base,kernel.M(px+kernel.rr(-.2,.2),py+kernel.rr(-.1,.22),-1.4+kernel.rr(-.2,.2))),kernel.pick([0x5d7d46,0x6d8f52]));
    kernel.put("solid",kernel.SPH(.09,7,5),kernel.MM(base,kernel.M(px+kernel.rr(-.3,.3),py+.15,-1.15)),kernel.pick([0xffffff,0xffb7cf,0xffd9e6]));}
  // 環繞石燈
  for(let i=0;i<8;i++){const a=i/8*kernel.TAU+.39,px=Math.cos(a)*6.6,pz=Math.sin(a)*6.6;
    const m=kernel.MM(base,kernel.M(px,0,pz));
    kernel.put("stone",kernel.lathe([[.34,0],[.2,.2],[.13,.5],[.12,1.15],[.24,1.3]],12),m,0xe2d8c2);
    kernel.put("lamp",kernel.BOX(.42,.44,.42),kernel.MM(m,kernel.M(0,1.56,0)),0xffe4b8);
    kernel.put("stone",kernel.CONE(.52,.42,4),kernel.MM(m,kernel.M(0,2.0,0,Math.PI/4)),0x5d6f8a);
    kernel.put("gold",kernel.SPH(.08,8,6),kernel.MM(m,kernel.M(0,2.3,0)),0xe8b84d);
    kernel.lanternPts.push(new kernel.V3(x+px,y+1.56,z+pz));
    kernel.colCircle(x+px,z+pz,.4);
  }
  // 使魔紀念小石碑群
  for(let i=0;i<14;i++){const a=kernel.rr(0,kernel.TAU),d=kernel.rr(9.5,14.5);
    if(Math.abs(Math.sin(a))<.25&&Math.cos(a)>0)continue;
    const px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d,py=kernel.groundH(px,pz);
    const m=kernel.M(px,py,pz,-a+Math.PI/2+kernel.rr(-.2,.2));
    kernel.put("stone",kernel.RBOX(.62,kernel.rr(.8,1.15),.16,.07),kernel.MM(m,kernel.M(0,.48,0,0,kernel.rr(-.06,.06))),0xe8e0cc);
    kernel.put("gold",kernel.SPH(.07,8,6),kernel.MM(m,kernel.M(0,.86,.1)),0xe8b84d);
    for(let k=0;k<5;k++)kernel.put("solid",kernel.SPH(.065,7,5),kernel.MM(m,kernel.M(kernel.rr(-.3,.3),.1,kernel.rr(.2,.45))),kernel.pick([0xff8fb8,0xffffff,0xffd23e,0x9a7fc9]));
    kernel.colCircle(px,pz,.4);
  }
  kernel.colCircle(x,z,2.35);
  // 靈魂之花（可綻放）：莖 + 兩層花瓣樞紐 + 花心光
  const flower=new kernel.THREE.Group();flower.position.set(x,y+1.4,z);kernel.scene.add(flower);
  const stem=kernel.partMesh([
    [kernel.tube([[0,0,0],[.06,.5,.02],[0,1.05,0]],.035,10),kernel.M(),0x3f6e3a],
    [kernel.SPH(.34,12,8),kernel.M(-.34,.3,0,0,0,.5,1.5,.22,.6),0x4a7538],
    [kernel.SPH(.3,12,8),kernel.M(.32,.48,.08,.6,0,-.45,1.5,.22,.6),0x557f42],
    [kernel.SPH(.13,10,8),kernel.M(0,1.08,0,0,0,0,1,1.2,1),0x5d8a4c],
  ]);
  flower.add(stem);
  const petals=[];
  const petalMat=new kernel.THREE.MeshStandardMaterial({vertexColors:true,roughness:.55,side:kernel.THREE.DoubleSide,
    emissive:0xffc4dc,emissiveIntensity:.12});
  for(let layer=0;layer<2;layer++){
    const n=layer?6:8, len=layer?.34:.46;
    for(let i=0;i<n;i++){
      const pivot=new kernel.THREE.Group();
      pivot.position.y=1.12+layer*.07; pivot.rotation.y=i/n*kernel.TAU+layer*.4;
      // 花瓣：拉長勺形（球體變形）
      const g=kernel.SPH(.5,16,12).clone(),p=g.attributes.position;
      for(let k=0;k<p.count;k++){let px=p.getX(k),py=p.getY(k),pz=p.getZ(k);
        const t=(py+.5);
        p.setXYZ(k,px*.52*(1-t*.35),py*len*2+len, pz*.13+Math.sin(t*Math.PI)*.1-Math.abs(px)*.22);}
      g.computeVertexNormals();
      const mesh=kernel.partMesh([[g,kernel.M(0,0,.06),layer?0xfff0f6:0xffd9e8]],petalMat);
      pivot.add(mesh);flower.add(pivot);
      petals.push({pivot,layer,ph:i*.35});
    }
  }
  const heart=new kernel.THREE.Mesh(kernel.SPH(.15,16,12),
    new kernel.THREE.MeshStandardMaterial({color:0xffe9a0,emissive:0xffc94d,emissiveIntensity:1.2,roughness:.3}));
  heart.position.y=1.2;flower.add(heart);
  const glow=new kernel.THREE.Sprite(new kernel.THREE.SpriteMaterial({map:kernel.tex(kernel.softC,false),color:0xffd9ec,transparent:true,opacity:.5,depthWrite:false,blending:kernel.THREE.AdditiveBlending}));
  glow.scale.set(2.6,2.6,1);glow.position.y=1.35;flower.add(glow);
  const light=new kernel.THREE.PointLight(0xffc4dc,6,16,1.8);light.position.set(x,y+3,z);kernel.scene.add(light);
  // 光柱
  const beam=new kernel.THREE.Mesh(new kernel.THREE.CylinderGeometry(1.1,2.0,26,24,1,true),new kernel.THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:kernel.THREE.DoubleSide,blending:kernel.THREE.AdditiveBlending,
    uniforms:{uTime:{value:0},uOn:{value:0}},
    vertexShader:"varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:`varying vec2 v;uniform float uTime,uOn;
      void main(){float a=pow(1.-v.y,1.6)*(.34+.14*sin(v.y*30.-uTime*3.2)+.1*sin(v.x*40.+uTime*1.4));
        gl_FragColor=vec4(vec3(1.,.82,.92),a*uOn);}`}));
  beam.position.set(x,y+14,z);kernel.scene.add(beam);
  kernel.anim.pneuma={flower,petals,heart,glow,light,beam,bloom:0,target:0,y};
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.buildTown = buildTown;
  kernel.buildShrine = buildShrine;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ---------- 地標：噴泉 / 轉移門 / 教堂 / 旅館 ---------- */
kernel.anim = {};
}
