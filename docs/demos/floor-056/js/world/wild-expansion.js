/**
 * 第 56 層 帕尼村 — 野外擴充（2026-12-30）
 * 職責：南水車溪谷（溪流/梯田/大水車/採集點）、東北瞭望台、東南遺跡、
 *       西南獸穴、路標與區域距離剔除。土地真的擴大：玩家邊界 168→196m
 *       （movement.js），南半部與對角象限由空地變可探索區。
 * 地形壓平在 terrain-height.js（溪谷剖面＋對角平台），地面彩繪在
 * ground-paint.js（南路/溪流/梯田色塊），怪物在 creatures.js。
 * 效能：每區一個 Col 合併網格（頂點色）＋InstancedMesh 作物/松/岩，
 *       距離 >150m 整區隱藏；無新增點光源。授權：全程序化，無外部素材。
 * 依賴（kernel 共享）：THREE, scene, groundH, Col, RB, CYL, CONE, SPH, TOR,
 *   cnv, tex, mulberry, collide, addInteractPoint, addMaterial, toast, SFX,
 *   burst, V3, P, MAT
 * 匯出（kernel 共享）：updateWild, WILD_ZONES56, wildGatherState
 */

let kernel;
let zones = [];        // {name,x,z,group}
let gatherNodes = [];  // {id,x,z,y,material,mesh,respawnAt}
let streamTex = null, wheel = null;

export const WILD_ZONES56 = [
  { id:"south-valley", name:"水車溪谷", x:30, z:104 },
  { id:"ne-lookout", name:"東北瞭望台", x:96, z:-84 },
  { id:"se-ruin", name:"東南遺跡", x:104, z:86 },
  { id:"sw-den", name:"西南獸穴", x:-96, z:84 },
];
export const streamCenterX = z => 30 + 6 * Math.sin(z * 0.03);
export const valleyProfileY = z => {
  const t = Math.min(1, Math.max(0, (z - 40) / 120));
  return 0.5 - 3.0 * (t * t * (3 - 2 * t));
};

function signTexture(lines){
  const c = kernel.cnv(512, 256, (g, w, h) => {
    const R = kernel.mulberry(5617);
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, "#8a6a42"); gr.addColorStop(1, "#6e5232");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for(let i = 0; i < 70; i++){
      g.globalAlpha = .1 + R() * .25;
      g.strokeStyle = R() > .5 ? "#4a3018" : "#a87f52";
      g.lineWidth = 1 + R() * 2;
      const y = R() * h;
      g.beginPath(); g.moveTo(0, y);
      g.bezierCurveTo(w * .3, y + (R() - .5) * 9, w * .7, y + (R() - .5) * 9, w, y);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.strokeStyle = "#3c2612"; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = "#f2e7d5"; g.textAlign = "center";
    g.font = "900 54px 'Noto Serif TC',serif";
    g.fillText(lines[0], w / 2, 104);
    g.font = "600 34px 'Noto Sans TC',sans-serif";
    g.fillStyle = "#ffe9a8";
    g.fillText(lines[1] || "", w / 2, 168);
    g.font = "500 26px 'Noto Sans TC',sans-serif";
    g.fillStyle = "rgba(242,231,213,.85)";
    g.fillText(lines[2] || "", w / 2, 214);
  });
  const t = new kernel.THREE.CanvasTexture(c);
  t.colorSpace = kernel.THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function addSignpost(group, x, z, ry, lines){
  const y = kernel.groundH(x, z);
  const g = new kernel.THREE.Group();
  g.position.set(x, y, z); g.rotation.y = ry;
  const c = new kernel.Col();
  c.put(kernel.CYL(.09, .13, 2.7, 10), 0x5a4632, 0, 1.35, 0, {});
  c.put(kernel.RB(1.7, .78, .09, .03), 0x7a5c38, 0, 2.15, 0, {});
  c.put(kernel.RB(1.86, .12, .14, .03), 0x4a3826, 0, 2.6, 0, {});
  [-.72, .72].forEach(px =>
    c.put(kernel.SPH(.055, 10, 8), 0xb08a4a, px, 2.15, .06, {}));
  g.add(c.mesh());
  const face = new kernel.THREE.Mesh(
    new kernel.THREE.PlaneGeometry(1.62, .72),
    new kernel.THREE.MeshStandardMaterial({ map:signTexture(lines), roughness:.85 }));
  face.position.set(0, 2.15, .052);
  g.add(face);
  group.add(g);
  kernel.collide(x, z, .32, { y0:y - .2, y1:y + 2.7, kind:"signpost" });
}

function addGatherNode(group, id, x, z, material, color, kind){
  const y = kernel.groundH(x, z);
  const g = new kernel.THREE.Group();
  g.position.set(x, y, z);
  const c = new kernel.Col();
  if(kind === "herb"){
    for(let i = 0; i < 7; i++){
      const a = i / 7 * Math.PI * 2;
      c.put(kernel.CONE(.09, .62, 7), color,
        Math.cos(a) * .22, .3, Math.sin(a) * .22,
        { rx:Math.sin(a) * .5, rz:-Math.cos(a) * .5 });
    }
    c.put(kernel.SPH(.13, 12, 9), 0xffe9a8, 0, .52, 0, {});
  }else if(kind === "crystal"){
    [[0, .55, 0, .2, .95], [-.3, .34, .14, .13, .6], [.3, .3, -.1, .11, .5]]
      .forEach(p => c.put(new kernel.THREE.OctahedronGeometry(p[3], 0), color,
        p[0], p[1], p[2], { sy:p[4] / p[3] * .5, rz:.14 }));
    c.put(kernel.SPH(.42, 12, 8), 0x5d5546, 0, .05, 0, { sy:.4 });
  }else{ /* bone/gear 類 */
    c.put(kernel.CYL(.05, .05, .9, 8), color, 0, .3, 0, { rz:.9 });
    [[-.42, .18], [.42, .42]].forEach(p =>
      c.put(kernel.SPH(.14, 10, 8), color, p[0], p[1], 0, {}));
    c.put(kernel.SPH(.4, 12, 8), 0x6a5c48, 0, .04, 0, { sy:.35 });
  }
  const mesh = c.mesh(new kernel.THREE.MeshStandardMaterial({
    vertexColors:true, roughness:.55, emissive:color, emissiveIntensity:.16 }));
  g.add(mesh);
  group.add(g);
  const node = { id, x, z, y, material, mesh:g, respawnAt:0 };
  gatherNodes.push(node);
  if(kernel.addInteractPoint){
    kernel.addInteractPoint({
      id:"gather-" + id, x, y, z, r:3.1,
      when:() => node.respawnAt <= (kernel.perfTime || 0),
      label:() => "採集 · " + material,
      fn:() => {
        if(node.respawnAt > (kernel.perfTime || 0)) return;  // 防同幀/連點重複採集
        node.respawnAt = (kernel.perfTime || 0) + 90;
        g.visible = false;
        if(kernel.addMaterial) kernel.addMaterial(material, 1);
        /* 生活技能：採集經驗＋使魔額外收穫（ext-life） */
        if(kernel.lifeGain56) kernel.lifeGain56("gather", 12);
        if(kernel.familiarBonusChance56 &&
           Math.random() < kernel.familiarBonusChance56()){
          if(kernel.addMaterial) kernel.addMaterial(material, 1);
          setTimeout(() => kernel.toast("霧霧幫你多找到一份 " + material, 2.8), 500);
        }
        if(kernel.SFX) kernel.SFX.success();
        if(kernel.burst) kernel.burst(new kernel.V3(x, y + .8, z), 20,
          { cols:[color, 0xffe9a8, 0xffffff], s0:.8, s1:3.2, g:-1, life:.9 });
        kernel.toast("採集 " + material + " ×1（商人收購中）", 2.8);
      },
    });
  }
  return node;
}

function instanced(group, geo, mat, list){
  if(!list.length) return null;
  const m = new kernel.THREE.InstancedMesh(geo, mat, list.length);
  const M = new kernel.THREE.Matrix4(), Q = new kernel.THREE.Quaternion(),
    E = new kernel.THREE.Euler(), V = new kernel.THREE.Vector3(),
    S = new kernel.THREE.Vector3(), C = new kernel.THREE.Color();
  list.forEach((p, i) => {
    E.set(p.rx || 0, p.ry || 0, p.rz || 0); Q.setFromEuler(E);
    V.set(p.x, p.y, p.z); S.set(p.sx || p.s || 1, p.sy || p.s || 1, p.sz || p.s || 1);
    M.compose(V, Q, S);
    m.setMatrixAt(i, M);
    if(p.c != null) m.setColorAt(i, C.set(p.c));
  });
  m.castShadow = true; m.receiveShadow = true;
  m.instanceMatrix.needsUpdate = true;
  if(m.instanceColor) m.instanceColor.needsUpdate = true;
  group.add(m);
  return m;
}

/* ── 南水車溪谷 ── */
function buildSouthValley(){
  const group = new kernel.THREE.Group();
  const R = kernel.mulberry(56201);
  /* 溪流帶：沿中心線的緞帶網格，程序化水紋貼圖流動 */
  const streamCanvas = kernel.cnv(256, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, "#2e6a7a"); gr.addColorStop(.5, "#4a9ab0");
    gr.addColorStop(1, "#2e6a7a");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const RR = kernel.mulberry(56202);
    for(let i = 0; i < 130; i++){
      g.globalAlpha = .12 + RR() * .4;
      g.strokeStyle = RR() > .45 ? "#dff4fa" : "#1e4a58";
      g.lineWidth = 1 + RR() * 2.6;
      const x = RR() * w, y = RR() * h, len = 18 + RR() * 52;
      g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo(x + (RR() - .5) * 12, y + len / 2, x, y + len);
      g.stroke();
    }
    g.globalAlpha = 1;
  });
  streamTex = new kernel.THREE.CanvasTexture(streamCanvas);
  streamTex.wrapS = streamTex.wrapT = kernel.THREE.RepeatWrapping;
  streamTex.colorSpace = kernel.THREE.SRGBColorSpace;
  streamTex.anisotropy = 8;
  const pts = [];
  for(let z = 34; z <= 172; z += 6) pts.push(z);
  const pos = [], uv = [], idx = [];
  pts.forEach((z, i) => {
    const cx = streamCenterX(z), y = valleyProfileY(z) + .16;
    const dx = (streamCenterX(z + 3) - streamCenterX(z - 3)) / 6;
    const inv = 1 / Math.hypot(1, dx);
    const nx = inv, nz = -dx * inv, half = 3.1;
    pos.push(cx - nx * half, y, z - nz * half, cx + nx * half, y, z + nz * half);
    uv.push(0, z / 9, 1, z / 9);
    if(i > 0){
      const a = (i - 1) * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  const sg = new kernel.THREE.BufferGeometry();
  sg.setAttribute("position", new kernel.THREE.Float32BufferAttribute(pos, 3));
  sg.setAttribute("uv", new kernel.THREE.Float32BufferAttribute(uv, 2));
  sg.setIndex(idx);
  sg.computeVertexNormals();
  const stream = new kernel.THREE.Mesh(sg, new kernel.THREE.MeshStandardMaterial({
    map:streamTex, roughness:.16, metalness:.05, transparent:true, opacity:.92,
    emissive:0x1e4a58, emissiveIntensity:.35 }));
  stream.receiveShadow = true;
  group.add(stream);

  /* 梯田田埂＋作物（合批田埂、instanced 作物叢） */
  const c = new kernel.Col();
  const crops = [];
  for(let side = -1; side <= 1; side += 2){
    for(let step = 0; step < 3; step++){
      for(let z = 52; z <= 150; z += 13){
        const cx = streamCenterX(z) + side * (11 + step * 8.5);
        const y = valleyProfileY(z) + .45 + step * .95;
        c.put(kernel.RB(7.6, .55, 11.5, .12),
          step === 1 ? 0x7a8a52 : 0x6d7d4a, cx, y - .28, z + 5, { ry:side * .04 });
        c.put(kernel.RB(7.9, .3, .5, .08), 0x8a7a5c, cx, y + .05, z - .6, {});
        for(let k = 0; k < 14; k++){
          const px = cx + (R() - .5) * 6.4, pz = z + 1 + R() * 9;
          crops.push({ x:px, y:y + .32, z:pz, ry:R() * 3.2,
            s:.75 + R() * .65, c:step === 2 ? 0xd8b45e : 0x8fce7a });
        }
      }
    }
  }
  /* 溪畔卵石與倒木 */
  for(let i = 0; i < 46; i++){
    const z = 38 + R() * 128, side = R() > .5 ? 1 : -1;
    const x = streamCenterX(z) + side * (3.6 + R() * 2.4);
    c.put(kernel.SPH(.3 + R() * .55, 10, 8), 0x8d99a5,
      x, valleyProfileY(z) + .12, z, { sy:.55, ry:R() * 3 });
  }
  [[16, 70, .6], [46, 118, -.4], [20, 142, 1.1]].forEach(p => {
    const y = kernel.groundH(p[0], p[1]);
    c.put(kernel.CYL(.22, .3, 5.2, 10), 0x6a4e32, p[0], y + .3, p[1],
      { rz:Math.PI / 2, ry:p[2] });
    kernel.collide(p[0], p[1], 1.1, { y0:y - .2, y1:y + .8, kind:"log" });
  });
  group.add(c.mesh(new kernel.THREE.MeshStandardMaterial({vertexColors:true,roughness:.88,flatShading:true})));

  const cropGeo = new kernel.THREE.ConeGeometry(.3, .85, 7);
  cropGeo.translate(0, .42, 0);
  instanced(group, cropGeo, new kernel.THREE.MeshStandardMaterial({
    vertexColors:false, roughness:.9, flatShading:true }), crops);

  /* 大水車（溪谷地標，轉動）＋水槽 */
  wheel = new kernel.THREE.Group();
  const wx = streamCenterX(88) + 4.6, wz = 88, wy = valleyProfileY(88);
  wheel.position.set(wx, wy + 2.5, wz);
  const wc = new kernel.Col();
  [-0.55, 0.55].forEach(off => {
    wc.put(kernel.TOR(2.35, .13), 0x6a4e32, 0, 0, off, {});
    wc.put(kernel.TOR(1.5, .09), 0x7a5c38, 0, 0, off, {});
  });
  for(let i = 0; i < 12; i++){
    const a = i / 12 * Math.PI * 2;
    wc.put(kernel.RB(.62, .1, 1.25, .03), 0x8a6a42,
      Math.cos(a) * 2.35, Math.sin(a) * 2.35, 0, { rz:a + Math.PI / 2 });
    wc.put(kernel.CYL(.05, .05, 2.3, 7), 0x5a4632,
      Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0, { rz:a + Math.PI / 2 });
  }
  wc.put(kernel.CYL(.24, .24, 1.7, 12), 0x4a3826, 0, 0, 0, { rx:Math.PI / 2 });
  wheel.add(wc.mesh());
  group.add(wheel);
  const frame = new kernel.Col();
  [[-1.5, -1], [1.5, -1], [-1.5, 1], [1.5, 1]].forEach(p =>
    frame.put(kernel.CYL(.13, .17, 3.4, 9), 0x5a4632,
      wx + p[0] * .55, wy + 1.5, wz + p[1] * .85, { rz:p[0] * .16 }));
  frame.put(kernel.RB(4.6, .24, .5, .05), 0x7a5c38, wx - 2.4, wy + 3.1, wz, { rz:.1 });
  group.add(frame.mesh());
  kernel.collide(wx, wz, 1.5, { y0:wy - .2, y1:wy + 5, kind:"waterwheel" });

  /* 採集點：梯田藥草/溪谷苔晶/水車木齒 */
  addGatherNode(group, "herb-1", 14, 66, "梯田藥草", 0x6ab86a, "herb");
  addGatherNode(group, "herb-2", 50, 104, "梯田藥草", 0x6ab86a, "herb");
  addGatherNode(group, "herb-3", 12, 128, "梯田藥草", 0x7ac47a, "herb");
  addGatherNode(group, "moss-1", streamCenterX(58) - 4.6, 58, "溪谷苔晶", 0x4ac8a8, "crystal");
  addGatherNode(group, "moss-2", streamCenterX(122) + 4.8, 122, "溪谷苔晶", 0x4ac8a8, "crystal");
  addGatherNode(group, "gear-1", wx - 3.4, wz + 3.2, "水車木齒", 0xb08a5a, "bone");

  addSignpost(group, 22, 40, Math.PI, ["水車溪谷", "南 · 梯田與大水車", "野犬/苔背獸出沒"]);
  addSignpost(group, streamCenterX(150) + 6, 150, Math.PI * .9,
    ["溪谷深處", "鐵甲蛇母巢穴", "量力而行"]);
  return group;
}

/* ── 東北瞭望台 ── */
function buildNeLookout(){
  const group = new kernel.THREE.Group();
  const cx = 96, cz = -84, cy = kernel.groundH(cx, cz);
  const c = new kernel.Col();
  /* 石砌平台＋欄杆＋旗 */
  c.put(kernel.CYL(5.4, 6.4, 1.1, 18), 0x8d99a5, cx, cy + .4, cz, {});
  c.put(kernel.CYL(4.7, 5.2, .5, 18), 0xa8b4bc, cx, cy + 1.1, cz, {});
  for(let i = 0; i < 14; i++){
    const a = i / 14 * Math.PI * 2;
    if(Math.abs(((a + Math.PI) % (Math.PI * 2)) - Math.PI) < .34) continue; // 入口缺口朝西
    c.put(kernel.CYL(.06, .06, 1.05, 7), 0x5a4632,
      cx + Math.cos(a) * 4.5, cy + 1.85, cz + Math.sin(a) * 4.5, {});
  }
  c.put(kernel.TOR(4.5, .05), 0x7a5c38, cx, cy + 2.35, cz, { rx:Math.PI / 2 });
  c.put(kernel.CYL(.09, .13, 6.4, 10), 0x4a3826, cx + 2.6, cy + 4.2, cz - 2.2, {});
  c.put(kernel.RB(2.3, 1.25, .07, .02), 0x2b4d78, cx + 3.8, cy + 6.4, cz - 2.2, { ry:.25 });
  c.put(kernel.SPH(.16, 12, 9), 0xb08a4a, cx + 2.6, cy + 7.5, cz - 2.2, {});
  /* 望遠鏡座＋火盆 */
  c.put(kernel.CYL(.3, .42, 1.0, 10), 0x6a5c48, cx - 2.4, cy + 1.8, cz, {});
  c.put(kernel.CYL(.14, .2, 1.5, 10), 0xb08a4a, cx - 2.4, cy + 2.7, cz, { rz:1.05 });
  c.put(kernel.CYL(.55, .34, .5, 12), 0x3a3630, cx + 1.8, cy + 1.6, cz + 2.4, {});
  c.put(kernel.SPH(.4, 10, 8), 0xff8a3e, cx + 1.8, cy + 1.95, cz + 2.4, { sy:.55 });
  /* 斷柱群 */
  [[-9, -6, 3.6], [-12, 3, 2.2], [8, 7, 2.8], [11, -4, 1.4]].forEach(p => {
    const x = cx + p[0], z = cz + p[1], y = kernel.groundH(x, z);
    c.put(kernel.CYL(.62, .78, p[2], 12), 0x9fb0ba, x, y + p[2] / 2, z, { rz:.05 });
    c.put(kernel.RB(1.7, .42, 1.7, .06), 0x8d99a5, x, y + .2, z, { ry:.4 });
    kernel.collide(x, z, .85, { y0:y - .2, y1:y + p[2], kind:"pillar" });
  });
  group.add(c.mesh(new kernel.THREE.MeshStandardMaterial({vertexColors:true,roughness:.88,flatShading:true})));
  kernel.collide(cx + 2.6, cz - 2.2, .35, { y0:cy, y1:cy + 7, kind:"flagpole" });
  addGatherNode(group, "ruin-ne", cx - 8, cz + 8, "遺跡銅片", 0xb08a4a, "bone");
  addGatherNode(group, "moss-ne", cx + 9, cz + 9, "溪谷苔晶", 0x4ac8a8, "crystal");
  addSignpost(group, cx - 13, cz + 6, -Math.PI / 2.4,
    ["東北瞭望台", "要塞與迷宮塔盡收眼底", "哨兵巡邏路線"]);
  return group;
}

/* ── 東南遺跡 ── */
function buildSeRuin(){
  const group = new kernel.THREE.Group();
  const cx = 104, cz = 86;
  const c = new kernel.Col();
  const R = kernel.mulberry(56203);
  /* 環形石陣＋中央祭壇 */
  for(let i = 0; i < 9; i++){
    const a = i / 9 * Math.PI * 2 + .2;
    const x = cx + Math.cos(a) * 9.5, z = cz + Math.sin(a) * 9.5;
    const y = kernel.groundH(x, z), hgt = 2.4 + R() * 2.6;
    c.put(kernel.RB(1.15, hgt, .8, .09), i % 3 ? 0x8d99a5 : 0xa8a294,
      x, y + hgt / 2 - .2, z, { ry:-a, rz:(R() - .5) * .14 });
    kernel.collide(x, z, .8, { y0:y - .2, y1:y + hgt, kind:"ruin-stone" });
  }
  const cy = kernel.groundH(cx, cz);
  c.put(kernel.CYL(3.2, 3.9, .7, 16), 0x9fb0ba, cx, cy + .3, cz, {});
  c.put(kernel.RB(2.2, 1.0, 1.3, .08), 0xb4bcc4, cx, cy + 1.1, cz, { ry:.3 });
  c.put(new kernel.THREE.OctahedronGeometry(.42, 0), 0x7fd4e8, cx, cy + 2.15, cz, { sy:1.6 });
  kernel.collide(cx, cz, 2.2, { y0:cy - .2, y1:cy + 1.7, kind:"altar" });
  /* 倒塌拱門 */
  [[-14, -8], [-11.5, -8]].forEach(p => {
    const x = cx + p[0], z = cz + p[1], y = kernel.groundH(x, z);
    c.put(kernel.RB(1.0, 4.6, 1.0, .08), 0x8d99a5, x, y + 2.1, z, {});
    kernel.collide(x, z, .75, { y0:y - .2, y1:y + 4.4, kind:"arch" });
  });
  const ax = cx - 12.7, az = cz - 8;
  c.put(kernel.RB(4.4, .9, 1.05, .08), 0x9fb0ba, ax, kernel.groundH(ax, az) + 4.7, az, { rz:.06 });
  group.add(c.mesh(new kernel.THREE.MeshStandardMaterial({
    vertexColors:true, roughness:.8, emissive:0x7fd4e8, emissiveIntensity:.05 })));
  addGatherNode(group, "ruin-se-1", cx + 6, cz - 7, "遺跡銅片", 0xb08a4a, "bone");
  addGatherNode(group, "ruin-se-2", cx - 7, cz + 8, "遺跡銅片", 0xc49a5a, "bone");
  addGatherNode(group, "herb-se", cx + 12, cz + 6, "梯田藥草", 0x6ab86a, "herb");
  addSignpost(group, cx - 17, cz - 3, -Math.PI / 2,
    ["東南遺跡", "石陣與祭壇", "岩壁攀爬蜥棲息"]);
  return group;
}

/* ── 西南獸穴 ── */
function buildSwDen(){
  const group = new kernel.THREE.Group();
  const cx = -96, cz = 84;
  const c = new kernel.Col();
  const R = kernel.mulberry(56204);
  /* 岩洞拱口（兩側岩柱＋頂岩） */
  [[-3.4, 0, 4.8], [3.4, 0, 5.4]].forEach(p => {
    const x = cx + p[0], z = cz + p[1], y = kernel.groundH(x, z);
    c.put(new kernel.THREE.IcosahedronGeometry(2.3,1), 0x6e6252, x, y + p[2] / 2, z, { sy:p[2] / 4.4, sx:.85 });
    kernel.collide(x, z, 1.9, { y0:y - .2, y1:y + p[2], kind:"den-rock" });
  });
  const cy = kernel.groundH(cx, cz);
  c.put(new kernel.THREE.IcosahedronGeometry(3.6,1), 0x5f5546, cx, cy + 5.6, cz - .6, { sy:.62, sx:1.25 });
  c.put(kernel.SPH(2.6, 14, 10), 0x171310, cx, cy + 2.0, cz - 1.6, { sy:.95, sx:.8 });
  /* 獸骨與爪痕石 */
  for(let i = 0; i < 9; i++){
    const x = cx + (R() - .5) * 17, z = cz + 4 + R() * 11;
    const y = kernel.groundH(x, z);
    c.put(kernel.CYL(.06, .06, 1.1 + R() * .8, 7), 0xe2dccc, x, y + .22, z,
      { rz:Math.PI / 2.2, ry:R() * 3 });
    c.put(kernel.SPH(.17, 9, 7), 0xe2dccc, x + .5, y + .16, z + .2, {});
  }
  [[-8, 7], [8.5, 6], [-6, -6]].forEach(p => {
    const x = cx + p[0], z = cz + p[1], y = kernel.groundH(x, z);
    c.put(new kernel.THREE.IcosahedronGeometry(1.5,1), 0x7a6c58, x, y + .8, z, { sy:.85 });
    kernel.collide(x, z, 1.35, { y0:y - .2, y1:y + 2.2, kind:"den-rock" });
  });
  group.add(c.mesh(new kernel.THREE.MeshStandardMaterial({vertexColors:true,roughness:.88,flatShading:true})));
  addGatherNode(group, "bone-sw-1", cx - 5, cz + 9, "獸穴骨片", 0xe2dccc, "bone");
  addGatherNode(group, "bone-sw-2", cx + 6.5, cz + 11, "獸穴骨片", 0xd8cdb4, "bone");
  addGatherNode(group, "herb-sw", cx + 11, cz - 2, "梯田藥草", 0x6ab86a, "herb");
  addSignpost(group, cx + 14, cz + 2, Math.PI / 2,
    ["西南獸穴", "夜行蝠群與野犬", "入夜更危險"]);
  return group;
}

/* 對角區松林/岩石散佈（instanced，三區共用） */
function scatterDiagonal(group){
  const R = kernel.mulberry(56205);
  const pines = [], rocks = [];
  const centers = [[96, -84], [104, 86], [-96, 84], [30, 104]];
  for(const [cx, cz] of centers){
    for(let i = 0; i < 14; i++){
      const a = R() * Math.PI * 2, r = 21 + R() * 22;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if(Math.hypot(x, z) > 192) continue;
      if(cz === 104 && Math.abs(x - streamCenterX(z)) < 17) continue;
      pines.push({ x, y:kernel.groundH(x, z) - .25, z, ry:R() * 3.2,
        s:.8 + R() * .55, c:R() > .5 ? 0x3d6b35 : 0x4e8040 });
    }
    for(let i = 0; i < 14; i++){
      const a = R() * Math.PI * 2, r = 12 + R() * 30;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if(Math.hypot(x, z) > 194) continue;
      rocks.push({ x, y:kernel.groundH(x, z) + .1, z, ry:R() * 3.2,
        sx:.7 + R() * 1.5, sy:.55 + R() * .9, sz:.7 + R() * 1.3, c:0x8d99a5 });
    }
  }
  const pineGeo = (() => {
    const parts = [];
    const trunk = new kernel.THREE.CylinderGeometry(.14, .3, 2.6, 8);
    trunk.translate(0, 1.3, 0); parts.push(trunk);
    [[1.55, 2.2, 3.1], [1.2, 1.9, 4.5], [.8, 1.6, 5.8]].forEach(p => {
      const cone = new kernel.THREE.CylinderGeometry(.12, p[0], p[1], 9);
      cone.translate(0, p[2], 0); parts.push(cone);
    });
    return kernel.THREE.BufferGeometryUtils.mergeGeometries(
      parts.map(g => g.index ? g.toNonIndexed() : g), false);
  })();
  instanced(group, pineGeo, new kernel.THREE.MeshStandardMaterial({
    roughness:.9, flatShading:true }), pines);
  const rockGeo = new kernel.THREE.IcosahedronGeometry(1, 1);
  instanced(group, rockGeo, new kernel.THREE.MeshStandardMaterial({
    roughness:.92, flatShading:true }), rocks);
}

function buildWild(){
  const builders = {
    "south-valley":buildSouthValley, "ne-lookout":buildNeLookout,
    "se-ruin":buildSeRuin, "sw-den":buildSwDen,
  };
  for(const zone of WILD_ZONES56){
    const group = builders[zone.id]();
    kernel.scene.add(group);
    zones.push(Object.assign({}, zone, { group }));
  }
  const scatter = new kernel.THREE.Group();
  scatterDiagonal(scatter);
  kernel.scene.add(scatter);
  zones.push({ id:"scatter", name:"對角散佈", x:0, z:60, group:scatter, always:true });
}

function updateWild(dt, time){
  if(streamTex) streamTex.offset.y = -(time * .055 % 1);
  if(wheel) wheel.rotation.z = time * .55;
  const now = kernel.perfTime || 0;
  for(const node of gatherNodes){
    if(!node.mesh.visible && node.respawnAt <= now) node.mesh.visible = true;
    if(node.mesh.visible)
      node.mesh.position.y = node.y + Math.sin(time * 2.2 + node.x) * .045;
  }
  if(kernel.P){
    for(const zone of zones){
      if(zone.always) continue;
      const d = Math.hypot(kernel.P.pos.x - zone.x, kernel.P.pos.z - zone.z);
      zone.group.visible = d < 155;
    }
  }
}

export function register(context){
  kernel = context;
  kernel.updateWild = updateWild;
  kernel.WILD_ZONES56 = WILD_ZONES56;
  kernel.wildGatherState = () => gatherNodes.map(n => ({
    id:n.id, material:n.material, ready:n.respawnAt <= (kernel.perfTime || 0),
  }));
}

export async function init(context){
  kernel = context;
  buildWild();
}
