/**
 * 第 47 層 回憶之丘與繁花之城 — 守層 Boss 戰（原創劇情）
 * 職責：巨花競技場（花瓣看台/巨花柱陣/瀑布花簾/彩虹霧）、Boss 狀態機與招式、
 *       可控物件（花苞炸彈/花泉/花鈴/藤蔓柱）、玩家閃避 i-frame/格擋/彈反、
 *       Switch 支援、勝利結算（LA）與死亡重生、戰前後劇情。
 * 考據：原作未確認 47 層守層 Boss，「繁花女王・維奧拉」與本戰為原創，
 *       不冒充原作；劇情引用回憶之丘/靈魂之花/西莉卡與畢娜/泰坦之手等
 *       原作事件作背景（見考據面板分層標示）。
 * 依賴（kernel 共享）：BOSS, THREE, M, MM, SPH, CONE, CYL, TOR, TAU, tube, lathe,
 *       partMesh, cnv, tex, softC, signCanvas, scene, player, monsters, addMonster,
 *       groundH, colCircle, burst, shatterAt, spawnDmg, toast, flashZone, setQuest,
 *       openDialogue, openChoices, warpTo, damagePlayer, updateHUD, Snd, cam,
 *       clamp, lerp, rr, rng, pick, angDiff, buildBossFlora, poseBossFlora, quest
 * 匯出（kernel 共享）：bossState, updateBoss, bossSwordHit, bossDamageIntercept,
 *       bossInteract, bossEnter, bossRetreat
 */

let kernel;
const S = {
  active: false, state: "dormant", t: 0, hp: 0, phase: 1, enrage: 0,
  pos: null, yaw: 0, bloom: 0, coreOpen: 0, coreT: 0, hurtT: 0,
  atk: null, atkT: 0, atkDur: 0, cool: 0, decideT: 0, staggerT: 0,
  stunImmuneT: 0, switchCd: 0, fightT: 0, seen: {}, seal: 0, sealTarget: 0,
  summons: [], hazards: [], projectiles: [], shock: null, bind: null,
  carryBomb: false, bomb: null, poisonT: 0, unblockable: false,
  introDone: false, storySeen: false, rewarded: false, pose: {},
  whirl: null, whirlCd: 0, auraBurst: 0, introRepeat: false, introDur: 2.6,
};
let rig = null, arena = null, ui = null, records = { clears: 0, deaths: 0, best: 0 };
const A = () => kernel.BOSS.arena;
const P = () => kernel.player;
const distP = () => Math.hypot(P().pos.x - S.pos.x, P().pos.z - S.pos.z);
const angToP = () => Math.atan2(P().pos.x - S.pos.x, P().pos.z - S.pos.z);

function saveRecords() {
  try { localStorage.setItem("sao_f47_v2_save_boss", JSON.stringify(records)); } catch (e) {}
}
function loadRecords() {
  try { Object.assign(records, JSON.parse(localStorage.getItem("sao_f47_v2_save_boss") || localStorage.getItem("sao47-boss") || "{}")); } catch (e) {}
}

/* ══════════ 競技場建造（合併幾何壓 Draw Calls） ══════════ */
function carpetCanvas() {
  return kernel.cnv(1024, 1024, (g, w, h) => {
    const R = kernel.mulberry(47047), cx = 512, cy = 512;
    const base = g.createRadialGradient(cx, cy, 40, cx, cy, 512);
    base.addColorStop(0, "#7a2a52"); base.addColorStop(.45, "#5e2a4e");
    base.addColorStop(.78, "#3c4a34"); base.addColorStop(1, "#2e442c");
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const cols = ["#ff9ec6", "#ffc4dc", "#fff0f6", "#f27db4", "#ffd23e", "#c4a8f0", "#ffffff"];
    for (let ring = 0; ring < 9; ring++) { // 同心花瓣環
      const r = 52 + ring * 52, n = 14 + ring * 9;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + ring * .35;
        g.save(); g.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.rotate(a + Math.PI / 2);
        g.globalAlpha = .5 + R() * .5; g.fillStyle = cols[(R() * cols.length) | 0];
        g.beginPath(); g.ellipse(0, 0, 13 + R() * 9, 24 + R() * 15, 0, 0, 7); g.fill();
        g.restore();
      }
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 2600; i++) { // 散落花瓣
      const a = R() * 7, r = Math.sqrt(R()) * 500;
      g.save(); g.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.rotate(R() * 7);
      g.globalAlpha = .35 + R() * .6; g.fillStyle = cols[(R() * cols.length) | 0];
      g.beginPath(); g.ellipse(0, 0, 4 + R() * 7, 8 + R() * 11, 0, 0, 7); g.fill(); g.restore();
    }
    g.globalAlpha = .9; g.strokeStyle = "#ffd98a"; g.lineWidth = 5;
    g.beginPath(); g.arc(cx, cy, 118, 0, 7); g.stroke();
    g.lineWidth = 2.5; g.beginPath(); g.arc(cx, cy, 132, 0, 7); g.stroke();
    g.globalAlpha = 1;
  });
}
function fallsCanvas() {
  return kernel.cnv(256, 512, (g, w, h) => {
    const R = kernel.mulberry(4711);
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 130; i++) {
      const x = R() * w, len = 90 + R() * 300, y = R() * h;
      const gr = g.createLinearGradient(0, y, 0, y + len);
      const c = ["255,255,255", "168,232,248", "255,196,220", "255,233,168"][(R() * 4) | 0];
      gr.addColorStop(0, `rgba(${c},0)`); gr.addColorStop(.3, `rgba(${c},${.35 + R() * .5})`);
      gr.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = gr; g.fillRect(x, y, 1.5 + R() * 3.5, len);
    }
    for (let i = 0; i < 90; i++) { // 飄落花瓣混在水簾
      g.globalAlpha = .5 + R() * .5;
      g.fillStyle = ["#ff9ec6", "#fff0f6", "#ffd23e"][(R() * 3) | 0];
      g.beginPath(); g.ellipse(R() * w, R() * h, 3 + R() * 5, 6 + R() * 8, R() * 3, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  });
}
function rainbowCanvas() {
  return kernel.cnv(256, 256, (g) => {
    const cols = ["255,120,160", "255,190,90", "255,240,150", "150,240,170", "130,200,255", "190,150,255"];
    cols.forEach((c, i) => {
      const gr = g.createRadialGradient(128, 128, 10 + i * 16, 128, 128, 52 + i * 16);
      gr.addColorStop(0, `rgba(${c},0)`); gr.addColorStop(.75, `rgba(${c},.16)`);
      gr.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    });
  });
}

function buildArena() {
  const THREE = kernel.THREE, a = A(), Y = a.y;
  const grp = new THREE.Group(); kernel.scene.add(grp);
  const solid = kernel.MAT.solid;
  const petalMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .58, side: THREE.DoubleSide,
    emissive: 0xd84f8a, emissiveIntensity: .05,
  });

  /* 花瓣地毯 */
  const carpetMat = new THREE.MeshStandardMaterial({
    map: kernel.tex(carpetCanvas(), false), roughness: .82,
    emissive: 0x8a3a5e, emissiveIntensity: .12,
  });
  const carpet = new THREE.Mesh(new THREE.CircleGeometry(a.r + 2.2, 56), carpetMat);
  carpet.rotation.x = -Math.PI / 2; carpet.position.set(a.x, Y + .04, a.z);
  carpet.receiveShadow = true; grp.add(carpet);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(a.r + 2.2, .32, 10, 64),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7 }));
  rim.geometry = kernel.prepGeo(rim.geometry, null, 0x4a7d42);
  rim.rotation.x = Math.PI / 2; rim.position.set(a.x, Y + .1, a.z);
  rim.castShadow = rim.receiveShadow = true; grp.add(rim);

  /* 花瓣看台：三層階梯弧（南側留花門缺口）＋花瓣座 */
  const tierPts = [[27, -.4], [27.4, .55], [29.5, .55], [29.9, 1.2], [32.1, 1.2],
    [32.5, 1.95], [34.8, 1.95], [36, -.6]].map(p => new THREE.Vector2(p[0], p[1]));
  const tierGeo = new THREE.LatheGeometry(tierPts, 64, .62, kernel.TAU - 1.24);
  const tiers = kernel.partMesh([[tierGeo, kernel.M(a.x, Y, a.z), 0x8a5a72]], petalMat);
  grp.add(tiers);
  const seats = [];
  for (let tier = 0; tier < 3; tier++) {
    const r = 28.5 + tier * 2.6, y = Y + .62 + tier * .68;
    for (let i = 0; i < 44; i++) {
      const phi = .72 + (i / 43) * (kernel.TAU - 1.44);
      const x = a.x + Math.sin(phi) * r, z = a.z + Math.cos(phi) * r;
      seats.push([kernel.SPH(.5, 10, 8),
        kernel.M(x, y, z, phi, .5, 0, 1.5, .34, 1.05),
        [0xff9ec6, 0xffc4dc, 0xc4a8f0, 0xfff0f6, 0xffd9a8][(i + tier) % 5]]);
      seats.push([kernel.SPH(.17, 9, 7), kernel.M(x, y + .17, z), 0xffd23e]);
    }
  }
  grp.add(kernel.partMesh(seats, petalMat));

  /* 巨型花柱陣：10 柱（南側缺口兩柱作門柱） */
  const pillarItems = [], headItems = [];
  const pillarCols = [0xf27db4, 0x9a7fc9, 0xf2c94c, 0x6f9fd8, 0xff9a3c, 0xf4e3ea];
  for (let i = 0; i < 10; i++) {
    const phi = .58 + i / 9 * (kernel.TAU - 1.16);
    const x = a.x + Math.sin(phi) * (a.r + 1.6), z = a.z + Math.cos(phi) * (a.r + 1.6);
    const h = 9.5 + (i % 3) * 1.7, lean = Math.sin(i * 2.7) * .07;
    const base = kernel.M(x, Y - .4, z, phi, 0, lean);
    pillarItems.push([kernel.tube([[0, 0, 0], [lean * 22, h * .55, 0], [lean * 40, h, 0]], .42, 12), base, 0x3f6e3a]);
    for (let k = 0; k < 5; k++) {
      const t = .16 + k * .19, aa = k * 2.4 + i;
      pillarItems.push([kernel.SPH(1.7, 12, 8),
        kernel.MM(base, kernel.M(lean * 40 * t + Math.cos(aa) * 1.9, h * t, Math.sin(aa) * 1.9, -aa, 0, .55, 1.5, .15, .6)),
        k % 2 ? 0x4a8a4c : 0x3c7a42]);
    }
    const hx = lean * 40, col = pillarCols[i % pillarCols.length];
    for (let k = 0; k < 11; k++) {
      const aa = k / 11 * kernel.TAU;
      headItems.push([kernel.SPH(2.1, 14, 10),
        kernel.MM(base, kernel.M(hx + Math.cos(aa) * 2.1, h + .5, Math.sin(aa) * 2.1, -aa, 0, -.48, 1.35, .18, .62)), col]);
      headItems.push([kernel.SPH(1.5, 12, 9),
        kernel.MM(base, kernel.M(hx + Math.cos(aa + .28) * 1.35, h + .95, Math.sin(aa + .28) * 1.35, -aa, 0, -.25, 1.2, .16, .55)),
        0xfff0f6]);
    }
    headItems.push([kernel.SPH(1.25, 16, 12), kernel.MM(base, kernel.M(hx, h + .7, 0, 0, 0, 0, 1, .6, 1)), 0xe8a83c]);
    for (let k = 0; k < 14; k++) {
      const aa = kernel.rr(0, kernel.TAU), d = kernel.rr(0, .95);
      headItems.push([kernel.SPH(.19, 8, 6),
        kernel.MM(base, kernel.M(hx + Math.cos(aa) * d, h + 1.3 - d * .3, Math.sin(aa) * d)), 0x9a6a1c]);
    }
    kernel.colCircle(x, z, 1.25);
  }
  grp.add(kernel.partMesh(pillarItems, solid));
  const headMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .55, emissive: 0xff9ec6, emissiveIntensity: .16,
  });
  grp.add(kernel.partMesh(headItems, headMat));

  /* 瀑布花簾 ×3（北/西北/東北）＋水池 */
  const fallsTex = kernel.tex(fallsCanvas());
  fallsTex.wrapS = fallsTex.wrapT = THREE.RepeatWrapping;
  const fallsMat = new THREE.MeshBasicMaterial({
    map: fallsTex, transparent: true, opacity: .82, side: THREE.DoubleSide, depthWrite: false,
  });
  const falls = [];
  for (const phi of [Math.PI, Math.PI - .85, Math.PI + .85]) {
    const x = a.x + Math.sin(phi) * (a.r + 3.4), z = a.z + Math.cos(phi) * (a.r + 3.4);
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 11.5, 1, 6), fallsMat);
    fall.position.set(x, Y + 5.4, z); fall.rotation.y = phi + Math.PI;
    grp.add(fall); falls.push(fall);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(3.4, 26),
      new THREE.MeshStandardMaterial({ color: 0x5fc4d8, roughness: .15, metalness: .1,
        transparent: true, opacity: .8, emissive: 0x2e7a9e, emissiveIntensity: .35 }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(a.x + Math.sin(phi) * (a.r + 1.2), Y + .09, a.z + Math.cos(phi) * (a.r + 1.2));
    grp.add(pool);
  }

  /* 彩虹霧精靈 */
  const mistTex = kernel.tex(rainbowCanvas(), false);
  const mists = [];
  for (let i = 0; i < 5; i++) {
    const phi = Math.PI + (i - 2) * .62;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: mistTex, transparent: true, opacity: .5, depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    sp.position.set(a.x + Math.sin(phi) * 19, Y + 6.5 + (i % 2) * 2.4, a.z + Math.cos(phi) * 19);
    sp.scale.set(26, 15, 1); grp.add(sp); mists.push(sp);
  }

  /* 飄浮花粉光點 */
  const PN = 420, pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 3);
  const pDat = [], cTmp = new THREE.Color();
  for (let i = 0; i < PN; i++) {
    const phi = kernel.rr(0, kernel.TAU), r = Math.sqrt(kernel.rng()) * (a.r + 4);
    pDat.push({ x: a.x + Math.cos(phi) * r, y: Y + kernel.rr(.4, 9), z: a.z + Math.sin(phi) * r,
      ph: kernel.rr(0, 9), sp: kernel.rr(.25, .8) });
    cTmp.set(kernel.pick([0xffc4dc, 0xffe9a8, 0xc4f0e0, 0xe8d4ff, 0xffffff]));
    pCol.set([cTmp.r, cTmp.g, cTmp.b], i * 3);
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
  const pollen = new THREE.Points(pGeo, new THREE.PointsMaterial({
    size: .17, map: kernel.tex(kernel.softC, false), vertexColors: true,
    transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  pollen.frustumCulled = false; grp.add(pollen);

  /* 南花門：藤蔓拱門＋垂花＋招牌＋封門藤蔓（演出）＋前景框景拱 */
  const gateZ = a.z + a.r + .6, archItems = [];
  for (const s of [-1, 1]) {
    archItems.push([kernel.tube([[s * 3.4, 0, 0], [s * 3.7, 3.2, .2], [s * 3.1, 6.4, 0], [s * 1.6, 8.2, -.2]], .34, 14),
      kernel.M(0, Y, gateZ), 0x3f6e3a]);
    archItems.push([kernel.tube([[s * 3.9, 0, .5], [s * 3.3, 2.6, -.4], [s * 3.8, 5.4, .4], [s * 2.2, 7.8, .2]], .17, 12),
      kernel.M(0, Y, gateZ), 0x6d9a4c]);
    for (let k = 0; k < 7; k++) {
      const t = k / 6, aa = k * 2.3;
      archItems.push([kernel.SPH(.62, 11, 8),
        kernel.M(s * (3.45 + Math.sin(aa) * .4), Y + .7 + t * 6.8, gateZ + Math.cos(aa) * .45, -aa, 0, .6, 1.5, .17, .65),
        k % 2 ? 0x4a8a4c : 0x5d9a52]);
      archItems.push([kernel.SPH(.3, 12, 9),
        kernel.M(s * (3.2 + Math.cos(aa) * .55), Y + 1.2 + t * 6.4, gateZ + .55 + Math.sin(aa) * .3, 0, 0, 0, 1, .55, 1),
        [0xff9ec6, 0xfff0f6, 0xffd23e][k % 3]]);
    }
    kernel.colCircle(s * 3.45, gateZ, .85);
  }
  archItems.push([kernel.tube([[-2.4, 8.5, -.2], [0, 9.4, 0], [2.4, 8.5, -.2]], .3, 14),
    kernel.M(0, Y, gateZ), 0x4a7d42]);
  for (let i = 0; i < 13; i++) { // 拱頂花串
    const t = i / 12, x = kernel.lerp(-3.1, 3.1, t), y = Y + 8.55 + Math.sin(t * Math.PI) * .85;
    archItems.push([kernel.SPH(.36, 12, 9), kernel.M(x, y, gateZ + .25, 0, 0, 0, 1.25, .6, 1),
      [0xf27db4, 0xffc4dc, 0xffffff, 0xffd23e][i % 4]]);
    archItems.push([kernel.SPH(.15, 9, 7), kernel.M(x, y + .14, gateZ + .5), 0xffd23e]);
    if (i % 2 === 0) archItems.push([kernel.tube([[x, y - .2, gateZ + .2], [x + .15, y - 1.1, gateZ + .35]], .035, 6),
      kernel.M(), 0x557f42]);
  }
  grp.add(kernel.partMesh(archItems, petalMat));
  // 告示牌雙平面背對背（同 addSign），背面文字不鏡像（2026-12-27 修復 8）
  if (kernel.addSign) kernel.addSign(0, Y + 7.1, gateZ + .45, 0, 4.6, 1.72,
    "巨花競技場", "GIANT BLOOM ARENA", "#4a2a3e", "#ffe9c4");
  /* 封門藤蔓：scale.y 演出 */
  const sealItems = [];
  for (let i = 0; i < 9; i++) {
    const x = kernel.lerp(-3.1, 3.1, i / 8), sway = Math.sin(i * 2.1) * .5;
    sealItems.push([kernel.tube([[x, 0, 0], [x + sway, 2.6, .25], [x - sway, 5.2, -.15], [x + sway * .5, 7.6, .1]], .13, 12),
      kernel.M(), i % 2 ? 0x3c7a42 : 0x4a8a4c]);
    for (let k = 0; k < 4; k++)
      sealItems.push([kernel.SPH(.34, 10, 8),
        kernel.M(x + Math.sin(i * 3 + k * 2.4) * .42, 1 + k * 1.9, .3, k, 0, .7, 1.5, .16, .62),
        k % 2 ? 0x5d9a52 : 0xff9ec6]);
  }
  for (let k = 0; k < 3; k++)
    sealItems.push([kernel.tube([[-3.3, 1.6 + k * 2.3, .2], [0, 2.1 + k * 2.3, .5], [3.3, 1.6 + k * 2.3, .2]], .09, 12),
      kernel.M(), 0x6d9a4c]);
  const seal = kernel.partMesh(sealItems, petalMat);
  seal.position.set(0, Y, gateZ); seal.scale.y = .001; seal.visible = false;
  grp.add(seal);

  /* 前景框景：西南/東南藤蔓拱（進場鏡頭框景） */
  const frameItems = [];
  for (const s of [-1, 1]) {
    const bx = s * 15.5, bz = a.z + 17.5;
    frameItems.push([kernel.tube([[bx, Y, bz], [bx - s * .8, Y + 5.5, bz - 1], [bx - s * 3.4, Y + 8.6, bz - 2.6]], .3, 12),
      kernel.M(), 0x3f6e3a]);
    for (let k = 0; k < 9; k++) {
      const t = k / 8;
      frameItems.push([kernel.SPH(.85, 12, 9),
        kernel.M(bx - s * (0.4 + t * 3), Y + .8 + t * 7.6, bz - t * 2.4 + Math.sin(k * 2.6) * .6,
          k, 0, .6, 1.55, .18, .68), k % 3 ? 0x4a8a4c : 0xff9ec6]);
    }
    kernel.colCircle(bx, bz, .8);
  }
  grp.add(kernel.partMesh(frameItems, petalMat));

  /* 邊界花牆：環狀花籬（南門缺口）— 邊界可讀、擋視線不擋鏡 */
  const hedgeItems = [];
  for (let i = 0; i < 72; i++) {
    const phi = i / 72 * kernel.TAU;
    if (Math.min(phi, kernel.TAU - phi) < .3) continue;   // 南門缺口
    const r = a.r + .75, x = a.x + Math.sin(phi) * r, z = a.z + Math.cos(phi) * r;
    hedgeItems.push([kernel.SPH(1.05, 11, 8),
      kernel.M(x, Y + .85, z, phi, 0, 0, 1.35, .95, .8),
      i % 3 ? 0x3f7d42 : 0x4a8a4c]);
    hedgeItems.push([kernel.SPH(.34, 10, 8),
      kernel.M(x + Math.sin(phi + .5) * .7, Y + 1.55, z + Math.cos(phi + .5) * .7, 0, 0, 0, 1.2, .6, 1),
      [0xff9ec6, 0xfff0f6, 0xffd23e, 0xc4a8f0][i % 4]]);
  }
  grp.add(kernel.partMesh(hedgeItems, petalMat));

  /* 看台觀眾剪影＋旗幟（合併單 mesh，氛圍層次） */
  const crowdItems = [], crowdCols = [0x8a6a7a, 0x6a7a9a, 0x9a8a6a, 0x7a9a8a, 0xa87a8a, 0x8a9ab8];
  for (let tier = 0; tier < 3; tier++) {
    const r = 28.9 + tier * 2.6, y = Y + .72 + tier * .68;
    for (let i = 0; i < 40; i += 2) {
      if ((i * 7 + tier * 3) % 5 === 0) continue;         // 疏落感
      const phi = .78 + (i / 39) * (kernel.TAU - 1.56);
      const x = a.x + Math.sin(phi) * r, z = a.z + Math.cos(phi) * r;
      const c = crowdCols[(i + tier * 2) % crowdCols.length];
      crowdItems.push([kernel.SPH(.34, 9, 7), kernel.M(x, y + .42, z, phi, 0, 0, 1, 1.5, .8), c]);
      crowdItems.push([kernel.SPH(.21, 9, 7), kernel.M(x, y + 1.02, z), 0xe8c8a8]);
    }
  }
  for (let i = 0; i < 12; i++) {                          // 看台旗幟
    const phi = .7 + i / 11 * (kernel.TAU - 1.4);
    const r = 34.6, x = a.x + Math.sin(phi) * r, z = a.z + Math.cos(phi) * r;
    crowdItems.push([kernel.CYL(.05, .07, 4.6, 7), kernel.M(x, Y + 4.1, z), 0x6a4c2c]);
    crowdItems.push([kernel.SPH(.5, 10, 7),
      kernel.MM(kernel.M(x, Y + 5.9, z, phi + Math.PI / 2), kernel.M(.75, 0, 0, 0, 0, 0, 1.7, .62, .06)),
      [0xf27db4, 0xffd23e, 0x9a7fc9, 0x6f9fd8][i % 4]]);
  }
  grp.add(kernel.partMesh(crowdItems, petalMat));

  /* 前景框景花莖：南入口兩側高莖巨花（框住進場視線、不擋鏡） */
  const fgItems = [];
  for (const s of [-1, 1]) {
    const bx = s * 13.6, bz = a.z + 19;
    fgItems.push([kernel.tube([[bx, Y, bz], [bx - s * .6, Y + 3.4, bz - .4], [bx - s * 1.5, Y + 6.2, bz - .8]], .15, 10),
      kernel.M(), 0x3f6e3a]);
    for (let k = 0; k < 6; k++) {
      const t = k / 5;
      fgItems.push([kernel.SPH(.8, 11, 8),
        kernel.M(bx - s * (.3 + t * 1.1), Y + 1 + t * 4.6, bz - t * .7 + Math.sin(k * 2.4) * .5,
          k, 0, .6, 1.5, .17, .66), k % 3 ? 0x4a8a4c : 0xff9ec6]);
    }
    for (let k = 0; k < 9; k++) {
      const aa = k / 9 * kernel.TAU;
      fgItems.push([kernel.SPH(1.15, 12, 9),
        kernel.M(bx - s * 1.5 + Math.cos(aa) * 1.25, Y + 6.5, bz - .8 + Math.sin(aa) * 1.25,
          -aa, 0, -.5, 1.3, .18, .62), s < 0 ? 0xf27db4 : 0xc4a8f0]);
    }
    fgItems.push([kernel.SPH(.72, 13, 10), kernel.M(bx - s * 1.5, Y + 6.7, bz - .8, 0, 0, 0, 1, .62, 1), 0xffd23e]);
    kernel.colCircle(bx, bz, .7);
  }
  grp.add(kernel.partMesh(fgItems, petalMat));

  /* Boss 腳下花紋裂紋地貼（依階段加深，pose 震懾） */
  const crackTex = kernel.tex(kernel.cnv(512, 512, (g) => {
    const R = kernel.mulberry(4747), cx = 256, cy = 256;
    g.clearRect(0, 0, 512, 512);
    for (let ring = 0; ring < 3; ring++) {
      g.strokeStyle = `rgba(255,183,207,${.75 - ring * .18})`; g.lineWidth = 5 - ring;
      g.beginPath(); g.arc(cx, cy, 70 + ring * 62, 0, 7); g.stroke();
      for (let i = 0; i < 12 + ring * 4; i++) {
        const a = i / (12 + ring * 4) * Math.PI * 2 + ring * .3;
        g.save(); g.translate(cx + Math.cos(a) * (70 + ring * 62), cy + Math.sin(a) * (70 + ring * 62));
        g.rotate(a + Math.PI / 2); g.fillStyle = "rgba(255,196,220,.85)";
        g.beginPath(); g.ellipse(0, 0, 9, 20, 0, 0, 7); g.fill(); g.restore();
      }
    }
    g.strokeStyle = "rgba(40,10,28,.85)"; g.lineCap = "round";
    for (let i = 0; i < 26; i++) {                        // 放射裂紋
      let a = R() * Math.PI * 2, r = 26, x = cx, y = cy;
      g.lineWidth = 2 + R() * 3.4; g.beginPath(); g.moveTo(x, y);
      while (r < 238) {
        r += 18 + R() * 30; a += (R() - .5) * .5;
        x = cx + Math.cos(a) * r; y = cy + Math.sin(a) * r; g.lineTo(x, y);
      }
      g.stroke();
    }
  }), false);
  const crack = new THREE.Mesh(new THREE.PlaneGeometry(12.5, 12.5),
    new THREE.MeshBasicMaterial({ map: crackTex, transparent: true, opacity: .16,
      depthWrite: false, side: THREE.DoubleSide }));
  crack.rotation.x = -Math.PI / 2;
  crack.position.set(a.x, Y + .09, a.z - 4);
  grp.add(crack);

  arena = { grp, carpetMat, headMat, fallsTex, falls, mists, pollen, pDat, seal, gateZ,
    crack, buds: [], fountains: [], bells: [], pillars: [] };
  buildProps();
  buildPools();
}

/* 可控物件：花苞炸彈 / 花泉 / 花鈴 / 藤蔓柱 */
function statusRing(x, z, r) {
  const m = new kernel.THREE.Mesh(new kernel.THREE.RingGeometry(r * .86, r, 40),
    new kernel.THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: .5,
      depthWrite: false, side: kernel.THREE.DoubleSide, blending: kernel.THREE.AdditiveBlending }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, A().y + .13, z);
  arena.grp.add(m); return m;
}
function buildProps() {
  const THREE = kernel.THREE, a = A(), Y = a.y;
  const leaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .65, side: THREE.DoubleSide });
  const petal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55,
    side: THREE.DoubleSide, emissive: 0xd84f8a, emissiveIntensity: .1 });

  for (const [x, z] of [[-13, -137], [13, -137], [-13, -155], [13, -155]]) { // 花苞炸彈
    const items = [];
    for (let i = 0; i < 7; i++) {
      const aa = i / 7 * kernel.TAU;
      items.push([kernel.SPH(.55, 11, 8),
        kernel.M(Math.cos(aa) * .62, .16, Math.sin(aa) * .62, -aa, 0, .45, 1.55, .17, .66),
        i % 2 ? 0x4a8a4c : 0x3c7a42]);
    }
    items.push([kernel.tube([[0, 0, 0], [.08, .55, 0], [0, 1.0, 0]], .07, 8), kernel.M(), 0x557f42]);
    const plant = kernel.partMesh(items, leaf);
    plant.position.set(x, Y, z); arena.grp.add(plant);
    const budItems = [];
    for (let i = 0; i < 6; i++) {
      const aa = i / 6 * kernel.TAU;
      budItems.push([kernel.SPH(.5, 13, 10),
        kernel.MM(kernel.M(0, 0, 0, aa), kernel.M(0, .3, .17, 0, -.32, 0, .52, 1.05, .3)),
        i % 2 ? 0xf27db4 : 0xe85a9e]);
    }
    budItems.push([kernel.SPH(.2, 14, 11), kernel.M(0, .42, 0, 0, 0, 0, 1, 1.35, 1), 0xffc94d]);
    budItems.push([kernel.SPH(.1, 11, 9), kernel.M(0, .72, 0), 0xfff3c8]);
    const bud = kernel.partMesh(budItems, petal);
    bud.position.set(x, Y + .95, z); arena.grp.add(bud);
    arena.buds.push({ x, z, bud, ready: true, cd: 0, ph: kernel.rr(0, 9), ring: statusRing(x, z, 1.15) });
    kernel.colCircle(x, z, .55);
  }

  for (const s of [-1, 1]) { // 花泉
    const x = s * 17.5, z = a.z, items = [];
    items.push([kernel.lathe([[.2, 0], [1.55, .12], [1.75, .55], [1.5, .8], [1.15, .72]], 22),
      kernel.M(), 0xe8dcc8]);
    items.push([kernel.lathe([[.16, .7], [.3, 1.5], [.55, 1.95], [.8, 2.05]], 18), kernel.M(), 0xf2e6d4]);
    for (let i = 0; i < 8; i++) {
      const aa = i / 8 * kernel.TAU;
      items.push([kernel.SPH(.5, 12, 9),
        kernel.M(Math.cos(aa) * 1.62, .72, Math.sin(aa) * 1.62, -aa, 0, .5, 1.1, .22, .6),
        i % 2 ? 0xff9ec6 : 0xffc4dc]);
      items.push([kernel.SPH(.34, 11, 8),
        kernel.M(Math.cos(aa + .4) * .82, 2.02, Math.sin(aa + .4) * .82, -aa, 0, .4, 1.05, .2, .55),
        0xfff0f6]);
    }
    items.push([kernel.SPH(.3, 14, 11), kernel.M(0, 2.3, 0, 0, 0, 0, 1, 1.25, 1), 0xffd23e]);
    const mesh = kernel.partMesh(items, petal);
    mesh.position.set(x, Y, z); arena.grp.add(mesh);
    const water = new THREE.Mesh(new THREE.CircleGeometry(5.6, 36),
      new THREE.MeshBasicMaterial({ color: 0x8ae8f8, transparent: true, opacity: 0,
        depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    water.rotation.x = -Math.PI / 2; water.position.set(x, Y + .14, z);
    arena.grp.add(water);
    arena.fountains.push({ x, z, mesh, water, on: 0, cd: 0, ring: statusRing(x, z, 2.45) });
    kernel.colCircle(x, z, 1.7);
  }

  for (const s of [-1, 1]) { // 花鈴
    const x = s * 10.5, z = a.z - 16.5;
    const stem = kernel.partMesh([
      [kernel.tube([[0, 0, 0], [s * .3, 1.8, 0], [s * .15, 3.6, 0], [-s * .5, 4.6, 0]], .13, 12), kernel.M(), 0x4a7d42],
      [kernel.SPH(.8, 12, 9), kernel.M(s * .75, 1.4, 0, 0, 0, .6, 1.55, .16, .66), 0x4a8a4c],
      [kernel.SPH(.7, 12, 9), kernel.M(-s * .6, 2.7, .3, .6, 0, -.6, 1.55, .16, .66), 0x5d9a52],
    ], leaf);
    stem.position.set(x, Y, z); arena.grp.add(stem);
    const bellGrp = new THREE.Group(); bellGrp.position.set(x - s * .5, Y + 4.6, z);
    const bellItems = [
      [kernel.lathe([[.06, 0], [.34, -.25], [.52, -.85], [.78, -1.5], [.95, -1.85], [.88, -1.95]], 22),
        kernel.M(), 0xf2a8c8],
      [kernel.lathe([[.5, -.8], [.72, -1.45], [.86, -1.8]], 20), kernel.M(0, 0, .04), 0xffd9ec],
      [kernel.TOR(.9, .07), kernel.M(0, -1.92, 0, 0, Math.PI / 2), 0xffd23e],
      [kernel.SPH(.3, 14, 11), kernel.M(0, -2.15, 0, 0, 0, 0, 1, 1.3, 1), 0xffc94d],
      [kernel.SPH(.16, 11, 9), kernel.M(0, -2.42, 0), 0xfff3c8],
    ];
    for (let i = 0; i < 8; i++) {
      const aa = i / 8 * kernel.TAU;
      bellItems.push([kernel.SPH(.3, 11, 8),
        kernel.M(Math.cos(aa) * .8, -1.78, Math.sin(aa) * .8, -aa, 0, .55, 1.1, .3, .6),
        i % 2 ? 0xf27db4 : 0xffffff]);
    }
    bellGrp.add(kernel.partMesh(bellItems, petal));
    arena.grp.add(bellGrp);
    arena.bells.push({ x, z, grp: bellGrp, cd: 0, swing: 0, ring: statusRing(x, z, 1.45) });
    kernel.colCircle(x, z, .8);
  }

  for (const [x, z] of [[-7, -139], [7, -139], [-7, -153], [7, -153]]) { // 藤蔓柱（中環可引誘位）
    const items = [
      [kernel.tube([[0, 0, 0], [.25, 1.6, .15], [-.2, 3.2, -.1], [.1, 4.7, 0]], .42, 12), kernel.M(), 0x4a6e3c],
      [kernel.tube([[.5, 0, .3], [-.45, 1.5, -.3], [.5, 3.1, .35], [-.3, 4.6, -.2]], .15, 12), kernel.M(), 0x6d9a4c],
      [kernel.tube([[-.5, 0, -.25], [.45, 1.7, .3], [-.5, 3.4, -.3], [.25, 4.75, .15]], .13, 12), kernel.M(), 0x557f42],
    ];
    for (let i = 0; i < 12; i++) {
      const t = i / 11, aa = i * 2.35;
      items.push([kernel.SPH(.52, 11, 8),
        kernel.M(Math.cos(aa) * .58, .4 + t * 4.2, Math.sin(aa) * .58, -aa, 0, .6, 1.5, .16, .64),
        i % 3 ? 0x4a8a4c : 0xff9ec6]);
      if (i % 3 === 0) items.push([kernel.CONE(.07, .42, 7),
        kernel.M(Math.cos(aa) * .62, .7 + t * 4, Math.sin(aa) * .62, 0, 1.15, -aa), 0xe8e4c8]);
    }
    items.push([kernel.SPH(.62, 14, 11), kernel.M(.1, 5.05, 0, 0, 0, 0, 1.15, .62, 1.15), 0xf27db4]);
    items.push([kernel.SPH(.34, 12, 9), kernel.M(.1, 5.3, 0), 0xffd23e]);
    const mesh = kernel.partMesh(items, leaf);
    mesh.position.set(x, Y, z); arena.grp.add(mesh);
    const col = { x, z, r: .85 }; kernel.colliders.push(col);
    arena.pillars.push({ x, z, mesh, hp: 2, alive: true, regrow: 0, col, hurtT: 0, ring: statusRing(x, z, 1.55) });
  }
}

/* 預警/毒圈/花瓣彈/束縛藤/衝擊環池 */
function buildPools() {
  const THREE = kernel.THREE, a = A(), Y = a.y;
  arena.telegraphs = [];
  // 施法範圍高對比（2026-12-27 修復 9）：斜紋填充與花瓣地面區隔＋深色描邊＋亮色邊緣
  const hatchTex = kernel.tex(kernel.cnv(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128);
    g.fillStyle = "rgba(255,255,255,.34)"; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = "rgba(255,255,255,.95)"; g.lineWidth = 13;
    for (let i = -2; i < 5; i++) { g.beginPath(); g.moveTo(i * 42 - 20, 138); g.lineTo(i * 42 + 62, -10); g.stroke(); }
    g.strokeStyle = "rgba(20,2,16,.55)"; g.lineWidth = 4;
    for (let i = -2; i < 5; i++) { g.beginPath(); g.moveTo(i * 42 + 2, 138); g.lineTo(i * 42 + 84, -10); g.stroke(); }
  }));
  hatchTex.wrapS = hatchTex.wrapT = THREE.RepeatWrapping; hatchTex.repeat.set(5, 5);
  const teleMat = (color, opacity, map) => new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
    map: map || null, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  for (let i = 0; i < 8; i++) {
    const grp = new THREE.Group();
    const fill = new THREE.Mesh(new THREE.CircleGeometry(1, 40), teleMat(0xff4d5e, .62, hatchTex));
    const outline = new THREE.Mesh(new THREE.RingGeometry(.9, 1.03, 48), teleMat(0x16020e, .92));
    const edge = new THREE.Mesh(new THREE.RingGeometry(.955, 1, 48), teleMat(0xfff3c8, .98));
    const prog = new THREE.Mesh(new THREE.CircleGeometry(1, 40), teleMat(0xff2a3c, .5));
    const sector = new THREE.Mesh(new THREE.CircleGeometry(1, 30, Math.PI / 2 - 1.05, 2.1),
      teleMat(0xff4d5e, .62, hatchTex));
    const sectorOutline = new THREE.Mesh(
      new THREE.RingGeometry(.9, 1.03, 30, 1, Math.PI / 2 - 1.05, 2.1), teleMat(0x16020e, .92));
    const sectorProg = new THREE.Mesh(new THREE.CircleGeometry(1, 30, Math.PI / 2 - 1.05, 2.1),
      teleMat(0xff2a3c, .58));
    const sectorEdge = new THREE.Mesh(new THREE.RingGeometry(.955, 1, 30, 1, Math.PI / 2 - 1.05, 2.1),
      teleMat(0xfff3c8, .98));
    const inner = new THREE.Mesh(new THREE.RingGeometry(.5, .56, 48), teleMat(0xffffff, .9));
    for (const m of [fill, outline, edge, prog, sector, sectorOutline, sectorProg, sectorEdge, inner]) {
      m.rotation.x = -Math.PI / 2; m.renderOrder = 5; grp.add(m);
    }
    // 微浮高分層避 z-fighting：填充 .03 / 進度 .045 / 描邊 .06 / 亮邊 .075（相對 grp，grp 本身在地面+.1）
    fill.position.y = sector.position.y = .03;
    prog.position.y = sectorProg.position.y = .045;
    outline.position.y = sectorOutline.position.y = .06;
    edge.position.y = sectorEdge.position.y = .075; inner.position.y = .065;
    grp.visible = false; arena.grp.add(grp);
    arena.telegraphs.push({ grp, fill, outline, edge, prog, sector, sectorOutline,
      sectorProg, sectorEdge, inner, baseColor: 0xff4d5e });
  }
  arena.pools = [];
  for (let i = 0; i < 6; i++) {
    const grp = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 36),
      new THREE.MeshBasicMaterial({ color: 0x7ac43c, transparent: true, opacity: .42,
        depthWrite: false, side: THREE.DoubleSide }));
    const ring = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 40),
      new THREE.MeshBasicMaterial({ color: 0xc4f06a, transparent: true, opacity: .9,
        depthWrite: false, side: THREE.DoubleSide }));
    disc.rotation.x = ring.rotation.x = -Math.PI / 2; ring.position.y = .015;
    grp.add(disc, ring); grp.visible = false; arena.grp.add(grp);
    arena.pools.push({ grp, disc, ring });
  }
  arena.petals = [];
  const petalMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5,
    side: THREE.DoubleSide, emissive: 0xd84f8a, emissiveIntensity: .35 });
  for (let i = 0; i < 18; i++) {
    const mesh = kernel.partMesh([
      [kernel.SPH(.5, 13, 10), kernel.M(0, 0, 0, 0, 0, 0, .34, .62, .09), 0xf27db4],
      [kernel.SPH(.5, 11, 8), kernel.M(0, .05, .04, 0, 0, 0, .22, .44, .06), 0xffc4dc],
      [kernel.SPH(.09, 9, 7), kernel.M(0, -.26, 0), 0xffd23e],
    ], petalMat);
    mesh.visible = false; mesh.castShadow = false; arena.grp.add(mesh);
    arena.petals.push(mesh);
  }
  const bindItems = [];
  for (let i = 0; i < 7; i++) {
    const aa = i / 7 * kernel.TAU;
    bindItems.push([kernel.tube([[Math.cos(aa) * .75, 0, Math.sin(aa) * .75],
      [Math.cos(aa + .7) * .42, .8, Math.sin(aa + .7) * .42],
      [Math.cos(aa + 1.5) * .3, 1.55, Math.sin(aa + 1.5) * .3]], .075, 10), kernel.M(),
      i % 2 ? 0x3c7a42 : 0x557f42]);
    bindItems.push([kernel.SPH(.3, 10, 8),
      kernel.M(Math.cos(aa + 1) * .5, 1.05, Math.sin(aa + 1) * .5, -aa, 0, .7, 1.45, .16, .6), 0x4a8a4c]);
    bindItems.push([kernel.SPH(.15, 10, 8),
      kernel.M(Math.cos(aa + 1.6) * .34, 1.62, Math.sin(aa + 1.6) * .34), 0xff9ec6]);
  }
  arena.bindMesh = kernel.partMesh(bindItems,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .65, side: THREE.DoubleSide }));
  arena.bindMesh.visible = false; arena.grp.add(arena.bindMesh);
  arena.shockMesh = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 64),
    new THREE.MeshBasicMaterial({ color: 0xff8fc0, transparent: true, opacity: .9,
      depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  arena.shockMesh.rotation.x = -Math.PI / 2; arena.shockMesh.visible = false;
  arena.grp.add(arena.shockMesh);
  arena.bombMesh = kernel.partMesh([
    [kernel.SPH(.34, 15, 12), kernel.M(0, 0, 0, 0, 0, 0, 1, 1.3, 1), 0xf27db4],
    [kernel.SPH(.19, 12, 10), kernel.M(0, .3, 0), 0xffc94d],
    [kernel.SPH(.09, 10, 8), kernel.M(0, .52, 0), 0xfff3c8],
  ], petalMat);
  arena.bombMesh.visible = false; arena.grp.add(arena.bombMesh);

  /* P3 花瓣旋風：池化視覺（錐體＋三環＋螺旋花瓣點，一次建好重用） */
  const whirlGrp = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.ConeGeometry(2.35, 6.8, 26, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xff9ec6, transparent: true, opacity: .2,
      depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  cone.rotation.x = Math.PI; cone.position.y = 3.4; whirlGrp.add(cone);
  const whirlRings = [];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1 + i * .55, .09, 8, 36),
      new THREE.MeshBasicMaterial({ color: [0xffc4dc, 0xff8fc0, 0xffe9a8][i],
        transparent: true, opacity: .65, depthWrite: false, blending: THREE.AdditiveBlending }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 1 + i * 1.9;
    whirlGrp.add(ring); whirlRings.push(ring);
  }
  const WN = 260, wPos = new Float32Array(WN * 3), wCol = new Float32Array(WN * 3);
  const wDat = [], cT = new THREE.Color();
  for (let i = 0; i < WN; i++) {
    wDat.push({ h: kernel.rng(), a: kernel.rr(0, kernel.TAU), sp: kernel.rr(2.6, 4.6) });
    cT.set(kernel.pick([0xffc4dc, 0xff9ec6, 0xfff0f6, 0xffe9a8, 0xc4a8f0]));
    wCol.set([cT.r, cT.g, cT.b], i * 3);
  }
  const wGeo = new THREE.BufferGeometry();
  wGeo.setAttribute("position", new THREE.BufferAttribute(wPos, 3));
  wGeo.setAttribute("color", new THREE.BufferAttribute(wCol, 3));
  const whirlPts = new THREE.Points(wGeo, new THREE.PointsMaterial({
    size: .34, map: kernel.tex(kernel.softC, false), vertexColors: true,
    transparent: true, opacity: .95, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  whirlPts.frustumCulled = false; whirlGrp.add(whirlPts);
  whirlGrp.visible = false; arena.grp.add(whirlGrp);
  arena.whirlVis = { grp: whirlGrp, cone, rings: whirlRings, pts: whirlPts, dat: wDat };

  /* 旋風路徑預警帶：箭紋長帶＋進度填充（幾何平移，scale 由起點生長） */
  const stripTex = kernel.tex(kernel.cnv(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128);
    g.fillStyle = "rgba(255,40,80,.58)"; g.fillRect(0, 0, 128, 128);
    g.fillStyle = "rgba(255,210,62,.95)"; g.fillRect(0, 0, 7, 128); g.fillRect(121, 0, 7, 128);
    g.strokeStyle = "rgba(255,240,246,.9)"; g.lineWidth = 9; g.lineCap = "round";
    g.beginPath(); g.moveTo(34, 88); g.lineTo(64, 44); g.lineTo(94, 88); g.stroke();
  }));
  stripTex.wrapS = stripTex.wrapT = THREE.RepeatWrapping;
  const stripGeo = new THREE.PlaneGeometry(1, 1); stripGeo.translate(0, .5, 0);
  const whirlTeleGrp = new THREE.Group();
  const strip = new THREE.Mesh(stripGeo, new THREE.MeshBasicMaterial({
    map: stripTex, transparent: true, opacity: .9, depthWrite: false, side: THREE.DoubleSide }));
  strip.rotation.x = -Math.PI / 2; strip.material.depthTest = false; strip.renderOrder = 6;
  whirlTeleGrp.add(strip);
  const stripProg = new THREE.Mesh(stripGeo, new THREE.MeshBasicMaterial({
    color: 0xff8a5e, transparent: true, opacity: .52, depthWrite: false, side: THREE.DoubleSide }));
  stripProg.rotation.x = -Math.PI / 2; stripProg.position.y = .012;
  stripProg.material.depthTest = false; stripProg.renderOrder = 7;
  whirlTeleGrp.add(stripProg);
  whirlTeleGrp.visible = false; arena.grp.add(whirlTeleGrp);
  arena.whirlTele = { grp: whirlTeleGrp, strip, prog: stripProg, tex: stripTex };
}

/* ══════════ UI ══════════ */
function buildUI() {
  const el = document.createElement("div");
  el.id = "bossui";
  el.innerHTML = `
    <div id="bossbar">
      <div id="bossname"><b>${kernel.BOSS.name}</b><span>${kernel.BOSS.en} · 原創</span></div>
      <div id="bosssegs">${"<div class='seg'><u></u><i></i></div>".repeat(kernel.BOSS.bars)}</div>
      <div id="bossphase"></div>
    </div>
    <div id="bossintro"><small>FLOOR 47 · GUARDIAN（原創）</small>
      <h2>${kernel.BOSS.name}</h2><div class="en">${kernel.BOSS.en}</div>
      <p>巨大花森林的女王，在花瓣雨中綻放。</p></div>
    <div id="bosshints">F 格擋／彈反　K 閃避　R Switch　G 投擲花苞</div>
    <button id="bossswitch" type="button">SWITCH！<small>玲音的花粉閃光（R）</small></button>
    <button id="bossthrow" type="button">投擲花苞炸彈（G）</button>
    <div id="bossbind"><span>藤蔓束縛！連按攻擊／跳躍掙脫</span><div><i></i></div></div>
    <div id="bossfade"></div>
    <div id="bossresult">
      <small id="brsub">CONGRATULATIONS</small><h2 id="brtitle">討伐成功</h2>
      <div id="brla"></div><div id="brstats"></div>
      <div id="brbtns"><button id="brleave" type="button">離開競技場</button>
      <button id="brretry" type="button">再戰一次</button></div>
    </div>`;
  document.body.appendChild(el);
  ui = { el, bar: el.querySelector("#bossbar"),
    segs: [...el.querySelectorAll("#bosssegs i")],
    ghosts: [...el.querySelectorAll("#bosssegs u")],
    segsBox: el.querySelector("#bosssegs"),
    phase: el.querySelector("#bossphase"), intro: el.querySelector("#bossintro"),
    hints: el.querySelector("#bosshints"), sw: el.querySelector("#bossswitch"),
    thr: el.querySelector("#bossthrow"), bind: el.querySelector("#bossbind"),
    bindFill: el.querySelector("#bossbind i"), fade: el.querySelector("#bossfade"),
    result: el.querySelector("#bossresult"), brla: el.querySelector("#brla"),
    brstats: el.querySelector("#brstats") };
  ui.sw.addEventListener("pointerdown", e => { e.preventDefault(); doSwitch(); e.currentTarget.blur(); });
  ui.thr.addEventListener("pointerdown", e => { e.preventDefault(); throwBomb(); e.currentTarget.blur(); });
  el.querySelector("#brleave").addEventListener("click", e => { e.currentTarget.blur(); hideResult(); bossRetreat(true); });
  el.querySelector("#brretry").addEventListener("click", e => { e.currentTarget.blur(); hideResult(); startFight(); });
}
function updateBar(instant) {
  if (!ui) return;
  if (instant) ui.segsBox.classList.add("noanim");
  const per = kernel.BOSS.maxhp / kernel.BOSS.bars;
  ui.segs.forEach((seg, i) => {
    const f = kernel.clamp((S.hp - i * per) / per, 0, 1);
    seg.style.width = (f * 100) + "%";
    if (ui.ghosts[i]) ui.ghosts[i].style.width = (f * 100) + "%"; // 白條 CSS 延遲追趕
    seg.parentElement.classList.toggle("empty", f <= 0);
  });
  if (instant) requestAnimationFrame(() => ui.segsBox.classList.remove("noanim"));
  ui.bar.classList.toggle("enrage", S.phase >= 3);
  ui.phase.textContent = S.phase >= 3 ? "綻放狂暴" : S.phase === 2 ? "花粉亂舞" : "含苞待放";
}
function hideResult() { ui.result.classList.remove("on"); }
function showResult() {
  const t = S.fightT, mm = Math.floor(t / 60), ss = (t % 60).toFixed(1).padStart(4, "0");
  ui.brla.innerHTML = `<small>LAST ATTACK BONUS · 原創獎勵</small><b>「${kernel.BOSS.la}」</b>
    <span>EXP +${kernel.BOSS.exp.toLocaleString()}　Col +${kernel.BOSS.col.toLocaleString()}</span>`;
  ui.brstats.textContent = `討伐時間 ${mm}:${ss}　最佳 ${records.best ? Math.floor(records.best / 60) + ":" + (records.best % 60).toFixed(1).padStart(4, "0") : "—"}　累計討伐 ${records.clears} 次`;
  ui.result.classList.add("on");
}

/* ══════════ 劇情（原作背景＋原創事件，考據分層） ══════════ */
function reiLine(text, ms) { kernel.toast(text, "玲音 · 通訊", ms || 3400); }
function gateStory(onEnter) {
  const stage = kernel.quest.stage;
  const lines = [
    "等一下，先聽我說。北邊巨大花森林深處，最近花粉毒霧越來越濃——再這樣下去，連回憶之丘的花苞都要被毒霧悶住了。",
    "你知道回憶之丘的傳說吧？使魔離開三天之內、原飼主親自到丘頂，靈魂之花才會綻放。以前有個黑衣劍士陪著少女上丘，把她的羽龍帶了回來——這件事在馴獸師之間傳了很久。",
    "回程還被橘色公會「泰坦之手」的羅莎莉雅埋伏搶花呢。……不過那都是過去的事了。現在擋在花森林深處的，是另一回事。",
    stage >= 3
      ? "琉璃回來之後，我一直想為這座丘做點什麼。毒霧的源頭，是一朵巨大得不像話的花——馴獸師們私下叫她「繁花女王」。（原創傳聞）"
      : "琉璃的事還沒結束，我不能讓毒霧毀了回憶之丘。毒霧的源頭，是一朵巨大得不像話的花——馴獸師們私下叫她「繁花女王」。（原創傳聞）",
    "她不是原作記載的守層 Boss，這點我先說清楚。但她的花粉是真的、藤蔓也是真的。要進去的話，我在外面用通訊支援你——花蕊綻開的時候喊 Switch，我的花粉閃光會幫你爭取時間！",
  ];
  kernel.openDialogue("玲音", "使魔馴獸師 · 花門前", lines, () => {
    S.storySeen = true;
    kernel.openChoices("巨花競技場", [
      ["進入挑戰繁花女王", "BOSS", onEnter],
      ["先不進去", "LEAVE", () => {}],
    ]);
  }, kernel.anim.rei);
}
function victoryStory() {
  const lines = [
    "毒霧散了……你看，競技場的花全開了。花粉不再是毒，是光。",
    "回憶之丘的靈魂之花也保住了。失去的還能挽回——這句話，是這座城給所有人的承諾。不管是使魔，還是人。",
    "對了，弗洛莉亞是玩家口中的戀人聖地：花海、教堂、還有這片競技場。聽說在繁花女王的花瓣雨下許願的情侶，會一直走下去。（玩家文化 · 原創擴寫）",
    "「繁花女王之冠」就歸你了，Last Attack 的證明。下次來弗洛莉亞，花茶我請——這次是真的說好了喔。",
  ];
  kernel.openDialogue("玲音", "使魔馴獸師 · 討伐後", lines, () => showResult(), kernel.anim.rei);
}

/* ══════════ 進出 / 重置 / 勝敗 ══════════ */
function clearHazards() {
  for (const h of S.hazards) { h.tele.grp.visible = false; if (h.pool) h.pool.grp.visible = false; }
  S.hazards = [];
  for (const pr of S.projectiles) pr.mesh.visible = false;
  S.projectiles = []; S.shock = null; arena.shockMesh.visible = false;
  S.whirl = null;
  if (arena.whirlVis) arena.whirlVis.grp.visible = false;
  if (arena.whirlTele) arena.whirlTele.grp.visible = false;
  S.bind = null; arena.bindMesh.visible = false;
  if (P()) P().rooted = 0;
  if (S.bomb) { S.bomb = null; arena.bombMesh.visible = false; }
}
function clearSummons() {
  for (const m of S.summons) {
    const i = kernel.monsters.indexOf(m);
    if (i >= 0) kernel.monsters.splice(i, 1);
    kernel.scene.remove(m.root);
    if (m.label) m.label.remove();
  }
  S.summons = [];
}
function resetProps() {
  for (const b of arena.buds) { b.ready = true; b.cd = 0; b.bud.visible = true; b.bud.scale.setScalar(1); }
  for (const f of arena.fountains) { f.on = 0; f.cd = 0; f.water.material.opacity = 0; }
  for (const b of arena.bells) { b.cd = 0; b.swing = 0; }
  for (const p of arena.pillars) {
    p.hp = 2; p.alive = true; p.regrow = 0; p.mesh.visible = true;
    p.mesh.scale.setScalar(1); p.col.r = .85;
  }
  S.carryBomb = false; ui.thr.classList.remove("on");
}
function resetBoss(toBud) {
  clearHazards(); clearSummons(); resetProps();
  S.hp = kernel.BOSS.maxhp; S.phase = 1; S.enrage = 0; S.enrageTarget = 0; S.atk = null;
  S.cool = 1.4; S.staggerT = 0; S.coreT = 0; S.coreOpen = 0; S.hurtT = 0;
  S.pos.set(A().x, A().y, A().z - 4); S.yaw = 0;
  S.state = toBud ? "dormant" : S.state; S.bloom = toBud ? 0 : S.bloom;
  S.rewarded = false; S.fightT = 0; S.auraBurst = 0; S.whirlCd = 0;
  arena.carpetMat.emissive.setHex(0x8a3a5e); arena.carpetMat.emissiveIntensity = .12;
  arena.headMat.emissiveIntensity = .16;
  if (arena.crack) arena.crack.material.opacity = .16;
  updateBar(true);
}
function startFight() {
  const a = A();
  resetBoss(false);
  S.active = true; S.state = "intro"; S.t = 0; S.sealTarget = 1;
  // 重打不重播完整版：打過（勝/敗）或本場看過 → 縮短版運鏡
  S.introRepeat = S.introDone || records.clears + records.deaths > 0;
  S.introDur = S.introRepeat ? 1.9 : 5.4;
  P().iframes = Math.max(P().iframes || 0, S.introDur + .6);
  ui.bar.classList.remove("on"); ui.hints.classList.remove("on");
  kernel.flashZone("巨花競技場", "GIANT BLOOM ARENA");
  kernel.setQuest("守層 Boss（原創）", "討伐繁花女王・維奧拉，驅散花粉毒霧");
  kernel.Snd.bloom();
  kernel.burst(S.pos.x, A().y + 3.4, S.pos.z, 90, 0xffc4dc, 4.2, 2.2, .6, 2.6);
  kernel.burst(S.pos.x, A().y + 3.4, S.pos.z, 50, 0xffe6a8, 3, 2.6, .4, 3.2);
  updateBar(true);
  if (kernel.bossCine) {
    kernel.bossCine.startIntro({
      repeat: S.introRepeat,
      onReveal: () => { ui.bar.classList.add("on"); ui.hints.classList.add("on"); },
      onDone: () => {
        S.introDone = true;
        P().iframes = Math.min(P().iframes || 0, .6); // 跳過演出清剩餘無敵，只留開戰緩衝
        if (S.state === "intro") { S.state = "idle"; S.t = 0; S.cool = 1.1; }
      },
    });
  } else { ui.bar.classList.add("on"); ui.hints.classList.add("on"); }
}
function bossEnter() {
  const a = A();
  kernel.warpTo(0, a.z + a.r - 3.2, Math.PI);
  kernel.cam.pitch = .3; kernel.cam.dist = 11;
  startFight();
  setTimeout(() => reiLine("藤蔓封門了！別怕，花蕊綻開時就是弱點——我會喊 Switch！"),
    S.introRepeat ? 1200 : 4200);
}
function endFightUI() {
  S.active = false; S.sealTarget = 0;
  ui.bar.classList.remove("on"); ui.hints.classList.remove("on");
  ui.sw.classList.remove("on"); ui.bind.classList.remove("on");
}
function bossRetreat(silent) {
  if (S.state === "dying" || S.state === "intro") return; /* 已成立擊殺/進場演出不可被撤退打斷結算 */
  endFightUI(); resetBoss(true);
  kernel.warpTo(kernel.BOSS.gate.x, kernel.BOSS.gate.z + 3.4, 0);
  kernel.setQuest("花之庭園", "在噴泉廣場走走，聽聽人們的故事");
  if (!silent) reiLine("先撤退也沒關係。花還在這裡，我們也還在。");
}
function defeat() {
  if (S.state === "defeat") return;
  S.state = "defeat"; S.t = 0; records.deaths++; saveRecords();
  ui.fade.classList.add("on");
  kernel.Snd.hurt();
  setTimeout(() => {
    endFightUI(); resetBoss(true);
    P().hp = Math.round(P().maxhp * .55); P().rooted = 0; P().poisonT = 0;
    kernel.warpTo(0, 29, Math.PI); kernel.updateHUD();
    kernel.toast("在花香中醒來——被送回了弗洛莉亞廣場", "YOU ARE SAFE");
    reiLine("你沒事就好……花門我先替你看著，準備好再來。");
    setTimeout(() => ui.fade.classList.remove("on"), 500);
  }, 1500);
}
function victory() {
  S.state = "dying"; S.t = 0; S.atk = null;
  clearHazards(); clearTelegraphsOnly();
  for (const m of [...S.summons]) killSummon(m, true);
  kernel.Snd.shatter(); kernel.Snd.bloom();
  kernel.cam.shake = Math.min(.6, kernel.cam.shake + .35);
  // 擊殺演出：慢動作＋鏡頭拉近（boss-cinematic）＋花瓣粒子爆發
  if (kernel.bossCine) kernel.bossCine.startKill();
  kernel.burst(S.pos.x, A().y + 4.2, S.pos.z, 150, 0xffc4dc, 6.5, 2.2, -.4, 2.8);
  kernel.burst(S.pos.x, A().y + 4.2, S.pos.z, 90, 0xffe9a8, 5, 2.4, .2, 3.2);
  kernel.shatterAt(S.pos.x, A().y + 4.2, S.pos.z, 120,
    [0xffc4dc, 0xfff0f6, 0xff9ec6, 0xffe9a8, 0xc4a8f0], 8);
}
function finishVictory() {
  endFightUI(); S.state = "dead"; S.sealTarget = 0;
  if (!S.rewarded) {
    S.rewarded = true; records.clears++;
    if (!records.best || S.fightT < records.best) records.best = S.fightT;
    saveRecords();
    P().col += kernel.BOSS.col;
    if (kernel.weaponShop) kernel.weaponShop.grant('flora-crown'); // Boss 掉落：繁花女王之冠（也可商店購買）
    P().hp = Math.min(P().maxhp, P().hp + P().maxhp * .5);
    kernel.updateHUD();
  }
  kernel.setQuest("花之庭園", "毒霧已散——回弗洛莉亞聽聽人們的故事");
  petalRain(220);
  victoryStory();
}
function petalRain(n) {
  const a = A();
  for (let i = 0; i < n; i++) {
    const phi = kernel.rr(0, kernel.TAU), r = Math.sqrt(kernel.rng()) * a.r;
    kernel.burst(a.x + Math.cos(phi) * r, a.y + kernel.rr(5, 10), a.z + Math.sin(phi) * r,
      2, kernel.pick([0xffc4dc, 0xfff0f6, 0xffd23e, 0xc4a8f0]), 1.1, 2.6, -1.1, 0);
  }
  kernel.shatterAt(S.pos.x, a.y + 3.6, S.pos.z, 90,
    [0xffc4dc, 0xfff0f6, 0xff9ec6, 0xffe9a8, 0x9fe0ff], 6.5);
}
function killSummon(m, silent) {
  const gy = kernel.groundH(m.pos.x, m.pos.z);
  kernel.shatterAt(m.pos.x, gy + 1.6 * m.scale, m.pos.z, 60,
    [0x9fe0ff, 0xa8e8c8, 0xffc4dc, 0xffffff], 5);
  kernel.burst(m.pos.x, gy + 1.6, m.pos.z, 36, 0x9fe0ff, 4, 1.1, -1, 2);
  if (!silent) kernel.Snd.shatter();
  const i = kernel.monsters.indexOf(m);
  if (i >= 0) kernel.monsters.splice(i, 1);
  const j = S.summons.indexOf(m);
  if (j >= 0) S.summons.splice(j, 1);
  kernel.scene.remove(m.root);
  if (m.label) m.label.remove();
}

/* ══════════ 玩家戰鬥：閃避 i-frame / 格擋 / 彈反 / Switch ══════════ */
function tryDodge() {
  const p = P();
  if (!kernel.started || kernel.dlgState || kernel.choiceEl || kernel.loreOpen || p.sitting) return;
  if ((p.rooted || 0) > 0) { struggle(); return; }
  if ((p.dodgeCd || 0) > 0 || p.atk) return;
  if (p.stamina < 22) { kernel.toast("耐力不足", "STAMINA", 800); return; }
  p.stamina -= 22; p.dodgeCd = .85; p.iframes = Math.max(p.iframes || 0, .38);
  p.dashT = Math.max(p.dashT, .26); p.guarding = false;
  const sp = Math.hypot(p.vel.x, p.vel.z);
  const dx = sp > .6 ? p.vel.x / sp : Math.sin(p.yaw);
  const dz = sp > .6 ? p.vel.z / sp : Math.cos(p.yaw);
  p.vel.x = dx * 14.5; p.vel.z = dz * 14.5;
  p.yaw = Math.atan2(dx, dz);
  kernel.Snd.noise(.02, .26, .18, 700, 2600, 1.1);
  for (let i = 0; i < 12; i++)
    kernel.burst(p.pos.x, p.y + .5, p.pos.z, 1, i % 2 ? 0xffc4dc : 0x8ad4e8, .8, .6, -.6);
  kernel.updateHUD();
}
function setGuard(on) {
  const p = P();
  if (on && (!kernel.started || kernel.dlgState || p.atk || (p.rooted || 0) > 0)) return;
  if (on && !p.guarding) p.guardT = 0;
  p.guarding = !!on;
}
function struggle() {
  const p = P();
  if ((p.rooted || 0) <= 0) return;
  p.rooted = Math.max(0, p.rooted - .34);
  kernel.burst(p.pos.x, p.y + 1, p.pos.z, 8, 0xa8e8c8, 2, .5, -3);
  kernel.Snd.noise(.01, .1, .12, 900, 300, 1);
  if (p.rooted <= 0) { S.bind = null; arena.bindMesh.visible = false;
    kernel.toast("掙脫了藤蔓！", "ESCAPE", 1200); }
}
function doSwitch() {
  if (!S.active || S.switchCd > 0 || S.state === "dying" || S.state === "defeat") return;
  if (!(S.coreT > 0 || S.staggerT > 0)) {
    reiLine("還沒到時機——等她的花蕊綻開！", 1800); return;
  }
  S.switchCd = 40;
  S.staggerT = Math.max(S.staggerT, 2.6); S.coreT = Math.max(S.coreT, 3.2);
  S.atk = null; clearTelegraphsOnly();
  P().hp = Math.min(P().maxhp, P().hp + 700); kernel.updateHUD();
  kernel.hitstopT = Math.max(kernel.hitstopT || 0, .07);
  kernel.burst(S.pos.x, A().y + 3.8, S.pos.z, 70, 0xffe9a8, 4.6, 1.1, -1, 1.6);
  kernel.burst(P().pos.x, P().y + 1.6, P().pos.z, 34, 0xa8e8b8, 2.4, 1, .6, 1.8);
  kernel.Snd.bloom();
  reiLine("Switch！花粉閃光——現在，全力打花蕊！（HP 回復）");
  ui.sw.classList.remove("on");
}
function clearTelegraphsOnly() {
  for (const h of S.hazards) if (h.phase === "tele") { h.tele.grp.visible = false; h.dead = true; }
  S.hazards = S.hazards.filter(h => !h.dead);
  for (const tele of S.atkTele || []) if (tele) tele.grp.visible = false;
  S.atkTele = [];
  if (arena.whirlTele) arena.whirlTele.grp.visible = false;
  S.whirlPath = null;
}

/* 可控物件操作 */
function pickBud(b) {
  if (!b.ready || S.carryBomb) return;
  b.ready = false; b.cd = 18; b.bud.visible = false;
  S.carryBomb = true; ui.thr.classList.add("on");
  kernel.Snd.coin();
  kernel.toast("抱起「花苞炸彈」——按 G 朝女王投擲", "ITEM GET", 2400);
  if (!S.seen.bomb) { S.seen.bomb = 1; reiLine("花苞裡全是花粉火藥！她前搖時砸中，能打斷招式！"); }
}
function throwBomb() {
  if (!S.carryBomb || S.bomb) return;
  S.carryBomb = false; ui.thr.classList.remove("on");
  const p = P(), from = new kernel.V3(p.pos.x, p.y + 1.7, p.pos.z);
  const tgt = S.active ? new kernel.V3(S.pos.x, A().y + 3.2, S.pos.z)
    : new kernel.V3(p.pos.x + Math.sin(p.yaw) * 9, p.y + 1, p.pos.z + Math.cos(p.yaw) * 9);
  const flight = Math.max(.55, from.distanceTo(tgt) / 17);
  const vel = tgt.clone().sub(from).divideScalar(flight);
  vel.y += 4.9 * flight;
  arena.bombMesh.visible = true; arena.bombMesh.position.copy(from);
  S.bomb = { pos: from, vel, t: 0 };
  kernel.Snd.noise(.02, .3, .16, 600, 2400, 1);
}
function explodeBomb(at) {
  arena.bombMesh.visible = false; S.bomb = null;
  kernel.burst(at.x, at.y, at.z, 80, 0xffc94d, 6, 1, -3, 2.4);
  kernel.burst(at.x, at.y, at.z, 50, 0xff9ec6, 4.6, 1.2, -1, 2);
  kernel.shatterAt(at.x, at.y, at.z, 36, [0xffc4dc, 0xffe9a8, 0xffffff], 5);
  kernel.Snd.bite(); kernel.Snd.shatter();
  kernel.cam.shake = Math.min(.55, kernel.cam.shake + .3);
  if (S.active && S.state !== "dying" && Math.hypot(at.x - S.pos.x, at.z - S.pos.z) < 5.2) {
    const interrupt = S.state === "windup";
    damageBossRaw(interrupt ? 1150 : 900, interrupt ? "打斷！" : "花苞炸彈");
    if (interrupt) { S.atk = null; clearTelegraphsOnly(); staggerBoss(2.4, true);
      reiLine("打斷了！花蕊露出來了，快上！"); }
  }
}
function openFountain(f) {
  if (f.cd > 0) { kernel.toast("花泉還在蓄水…", "FOUNTAIN", 1300); return; }
  f.on = 8; f.cd = 30;
  kernel.Snd.bloom(); kernel.Snd.warp();
  kernel.burst(f.x, A().y + 2.6, f.z, 60, 0x8ae8f8, 3.4, 1.4, -2.5, 2.6);
  let cleansed = 0;
  for (const h of S.hazards)
    if (h.kind === "poison" && h.phase === "active" &&
        Math.hypot(h.x - f.x, h.z - f.z) < 9) { h.dead = true; h.pool.grp.visible = false; cleansed++; }
  S.hazards = S.hazards.filter(h => !h.dead);
  if (cleansed) kernel.toast("花泉洗掉了毒霧圈！", "CLEANSE", 2000);
  else kernel.toast("花泉開啟——泉水範圍內回復並淨化", "FOUNTAIN", 2000);
  if (!S.seen.fountain) { S.seen.fountain = 1; reiLine("花泉的水能洗掉花粉毒！中毒了就站進去！"); }
}
function ringBell(b) {
  if (b.cd > 0) { kernel.toast("花鈴還在迴響…", "BELL", 1200); return; }
  b.cd = 35; b.swing = 1;
  kernel.Snd.bell();
  kernel.burst(b.x, A().y + 3.2, b.z, 46, 0xffe9a8, 4.2, 1.1, -.5, 1);
  arena.shockMesh.visible = true;
  arena.shockMesh.position.set(b.x, A().y + .22, b.z);
  arena.shockMesh.scale.setScalar(1);
  S.bellRing = { x: b.x, z: b.z, r: 1 };
  if (S.active && S.state !== "dying") {
    if (S.stunImmuneT > 0) reiLine("她剛被鈴聲震過，有抗性了——等一會兒再搖！");
    else {
      S.stunImmuneT = 22; S.atk = null; clearTelegraphsOnly();
      staggerBoss(2.8, true);
      reiLine("花鈴的聲音讓她暈眩了！花蕊大開！");
    }
    for (const m of S.summons) { m.state = "alert"; m.alert = .3; m.timer = 2.2; }
  } else if (S.state === "dormant") {
    kernel.toast("鈴聲在花森林裡迴盪，花苞微微動了動…", "BELL", 2200);
  }
}
function breakPillar(pl) {
  pl.alive = false; pl.regrow = 42; pl.mesh.visible = false; pl.col.r = .01;
  kernel.shatterAt(pl.x, A().y + 2.6, pl.z, 70, [0xa8e8c8, 0xffc4dc, 0x9fe0ff, 0xffffff], 5.5);
  kernel.burst(pl.x, A().y + 2.4, pl.z, 44, 0xa8e8c8, 4, 1.1, -4, 1.6);
  kernel.Snd.shatter(); kernel.cam.shake = Math.min(.5, kernel.cam.shake + .24);
  if (S.active && Math.hypot(pl.x - S.pos.x, pl.z - S.pos.z) < 7) {
    damageBossRaw(1200, "藤蔓柱倒塌！");
    staggerBoss(1.8, true);
    reiLine("柱子砸中她了！就是現在！");
  } else kernel.toast("藤蔓柱碎裂了", "BREAK", 1400);
}
function staggerBoss(dur, expose) {
  if (S.state === "dying" || S.state === "defeat") return;
  S.state = "stagger"; S.t = 0; S.staggerT = Math.max(S.staggerT, dur);
  if (expose) S.coreT = Math.max(S.coreT, dur + .6);
}

/* ══════════ 傷害結算 ══════════ */
function damageBossRaw(dmg, label) {
  if (!S.active || S.state === "dying" || S.state === "defeat" || S.state === "intro") return 0;
  if (S.state === "phase") { // 階段轉換短暫無敵（演出停頓）
    kernel.spawnDmg(S.pos.x, A().y + 5.6, S.pos.z, "綻放中…", "");
    return 0;
  }
  S.hp = Math.max(0, S.hp - dmg); S.hurtT = .45;
  kernel.spawnDmg(S.pos.x, A().y + 5.6, S.pos.z,
    (label ? label + " " : "") + dmg, label ? "crit" : "");
  kernel.burst(S.pos.x, A().y + 3.6, S.pos.z, 26, 0xffc4dc, 4, .8, -3, 1.4);
  kernel.shatterAt(S.pos.x, A().y + 3.4, S.pos.z, 12, [0xffc4dc, 0xfff0f6, 0xffe9a8], 3.6);
  updateBar(); checkPhase();
  if (S.hp <= 0) victory();
  return dmg;
}
function checkPhase() {
  const f = S.hp / kernel.BOSS.maxhp;
  if (S.phase === 1 && f <= kernel.BOSS.phase2At && S.hp > 0) {
    S.phase = 2; S.atk = null; clearTelegraphsOnly();
    S.state = "phase"; S.t = 0; S.phaseDur = 2.4; S.auraBurst = 1;
    if (arena) { arena.carpetMat.emissive.setHex(0xa83a72); arena.carpetMat.emissiveIntensity = .22;
      arena.headMat.emissiveIntensity = .32; }
    if (kernel.bossCine) kernel.bossCine.phaseBanner("花粉亂舞", "PHASE 2");
    petalRain(120); kernel.Snd.bloom();
    kernel.toast("繁花女王進入「花粉亂舞」——花瓣彈幕來了！", "PHASE 2", 3000);
    reiLine("她開始撒花瓣了！看地面預警，閃避留給彈幕！");
    updateBar();
  } else if (S.phase === 2 && f <= kernel.BOSS.enrageAt && S.hp > 0) {
    S.phase = 3; S.atk = null; clearTelegraphsOnly();
    S.state = "phase"; S.t = 0; S.phaseDur = 2.8; S.enrageTarget = 1; S.auraBurst = 1.3;
    if (kernel.bossCine) kernel.bossCine.phaseBanner("綻放狂暴", "FINAL PHASE");
    if (arena) { arena.carpetMat.emissive.setHex(0xb81c4a); arena.carpetMat.emissiveIntensity = .34;
    arena.headMat.emissiveIntensity = .5; }
    petalRain(200); kernel.Snd.bloom(); kernel.Snd.shatter();
    kernel.cam.shake = Math.min(.6, kernel.cam.shake + .4);
    kernel.toast("綻放狂暴！全場花開變色——衝擊環要跳躍閃避！", "ENRAGE", 3400);
    reiLine("全開了……她生氣了！衝擊環貼地擴散，跳起來躲！");
    updateBar();
  }
}
function bossSwordHit(combo) {
  const p = P();
  if ((p.rooted || 0) > 0) { struggle(); return true; }
  let hit = false;
  // 藤蔓柱可擊碎（優先判定，站柱旁砍柱）
  for (const pl of arena ? arena.pillars : []) {
    if (!pl.alive) continue;
    const dx = pl.x - p.pos.x, dz = pl.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d > 3.1 || Math.abs(kernel.angDiff(p.yaw, Math.atan2(dx, dz))) > 1.2) continue;
    hit = true; pl.hp--; pl.hurtT = .4;
    kernel.spawnDmg(pl.x, A().y + 3.4, pl.z, pl.hp > 0 ? "裂痕！" : "碎裂！", "crit");
    kernel.burst(pl.x, A().y + 2.4, pl.z, 22, 0xa8e8c8, 3.6, .7, -4, 1);
    kernel.Snd.hit(false); kernel.hitstopT = Math.max(kernel.hitstopT || 0, .045);
    if (pl.hp <= 0) breakPillar(pl);
  }
  if (!S.active || S.state === "dying" || S.state === "intro") return hit;
  if (S.state === "phase") { // 轉階段無敵：砍中只回饋不扣血
    if (distP() < 5.0) {
      kernel.spawnDmg(S.pos.x, A().y + 5.4, S.pos.z, "綻放中…", "");
      kernel.burst(S.pos.x, A().y + 3.4, S.pos.z, 18, 0xffc4dc, 3.4, .7, -2, 1.2);
      kernel.Snd.hit(false);
      return true;
    }
    return hit;
  }
  const d = distP();
  const wm = kernel.weaponShop ? kernel.weaponShop.mods(combo) : { dmg: 1, range: 1, arc: 1.3 };
  if (d > 5.0 * wm.range) return hit;
  if (d > 3.0 * wm.range && Math.abs(kernel.angDiff(p.yaw, Math.atan2(S.pos.x - p.pos.x, S.pos.z - p.pos.z))) > wm.arc) return hit;
  const crit = Math.random() < .2;
  const core = S.coreT > 0;
  const base = [300, 350, 500][combo - 1] || 350;
  const dmg = Math.round(base * wm.dmg * (kernel.weaponShop ? kernel.weaponShop.bossMul() : 1) *
    kernel.rr(.88, 1.14) * (crit ? 1.65 : 1) *
    (p.buff > 0 ? 1.25 : 1) * (core ? kernel.BOSS.coreMul : 1));
  S.hp = Math.max(0, S.hp - dmg); S.hurtT = .5;
  kernel.spawnDmg(S.pos.x, A().y + 5.4, S.pos.z,
    (core ? "花蕊！ " : "") + dmg + (crit ? "!" : ""), core || crit ? "crit" : "");
  kernel.burst(S.pos.x - Math.sin(p.yaw) * 1.6, A().y + 3.2, S.pos.z - Math.cos(p.yaw) * 1.6,
    core ? 44 : 24, core ? 0xffd23e : 0xffc4dc, 4.6, .8, -4, 1.6);
  kernel.shatterAt(S.pos.x, A().y + 3.2, S.pos.z, core ? 18 : 9,
    [0xffc4dc, 0xfff0f6, 0xffe9a8], 3.8);
  kernel.Snd.hit(crit || core);
  kernel.hitstopT = Math.max(kernel.hitstopT || 0, core ? .075 : .052);
  kernel.cam.shake = Math.min(.5, kernel.cam.shake + (core ? .2 : .1));
  updateBar(); checkPhase();
  if (S.hp <= 0) victory();
  return true;
}
function applyPlayerDamage(dmg, from, opts) {
  opts = opts || {};
  const p = P();
  if (S.active && p.hp - dmg <= 0 && !opts.noDeath) {
    p.hp = 1; kernel.updateHUD(); defeat(); return true;
  }
  p.hp -= dmg; p.hurtT = .65;
  kernel.Snd.hurt(); kernel.updateHUD();
  kernel.spawnDmg(p.pos.x, p.y + 2.1, p.pos.z, "-" + Math.round(dmg), "hurt");
  kernel.burst(p.pos.x, p.y + 1.2, p.pos.z, 18, 0xff8a7a, 3, .6, -3);
  kernel.cam.shake = Math.min(.55, kernel.cam.shake + .28);
  if (from) {
    const dx = p.pos.x - from.x, dz = p.pos.z - from.z, l = Math.hypot(dx, dz) || 1;
    p.vel.x += dx / l * (opts.kb || 5); p.vel.z += dz / l * (opts.kb || 5);
  }
  if (p.hp <= 0 && !S.active) { // 競技場外沿用原死亡回城
    p.hp = Math.round(p.maxhp * .55);
    kernel.toast("在花香中醒來——被送回了弗洛莉亞廣場", "YOU ARE SAFE");
    kernel.warpTo(0, 29, Math.PI); kernel.updateHUD();
  }
  return true;
}
function bossDamageIntercept(dmg, from) {
  const p = P();
  if ((p.iframes || 0) > 0) {
    kernel.spawnDmg(p.pos.x, p.y + 2.2, p.pos.z, "MISS", "");
    kernel.burst(p.pos.x, p.y + 1.2, p.pos.z, 10, 0x8ad4e8, 2.2, .5, -1);
    return true;
  }
  if (p.guarding && !S.unblockable) {
    const parry = (p.guardT || 0) <= .2 && S.active && S.state !== "dying";
    if (parry) {
      kernel.hitstopT = Math.max(kernel.hitstopT || 0, .09);
      kernel.burst(p.pos.x + Math.sin(p.yaw) * .7, p.y + 1.5, p.pos.z + Math.cos(p.yaw) * .7,
        46, 0xffe9a8, 5, .7, -2, 1.4);
      kernel.shatterAt(p.pos.x, p.y + 1.5, p.pos.z, 16, [0xffe9a8, 0xffffff, 0xffc4dc], 4);
      kernel.Snd.hit(true); kernel.cam.shake = Math.min(.5, kernel.cam.shake + .16);
      kernel.spawnDmg(p.pos.x, p.y + 2.4, p.pos.z, "彈反！", "crit");
      if (S.state === "windup" || S.state === "attack" || S.state === "idle") {
        S.atk = null; clearTelegraphsOnly(); staggerBoss(2.6, true);
        reiLine("彈反成功！花蕊露出來了——Switch 時機！");
      }
      return true;
    }
    // 格擋：減傷 75%、耗耐力、小擊退
    p.stamina = Math.max(0, p.stamina - 18);
    kernel.burst(p.pos.x + Math.sin(p.yaw) * .6, p.y + 1.4, p.pos.z + Math.cos(p.yaw) * .6,
      20, 0xc4e8f8, 3.4, .55, -2);
    kernel.Snd.noise(.004, .12, .3, 2600, 900, .8);
    kernel.spawnDmg(p.pos.x, p.y + 2.3, p.pos.z, "格擋", "");
    applyPlayerDamage(Math.round(dmg * .25), from, { kb: 2.6 });
    return true;
  }
  if (S.active && p.hp - dmg <= 0) { p.hp = 1; kernel.updateHUD(); defeat(); return true; }
  return false;
}
function bossHitPlayer(dmg, from, opts) {
  opts = opts || {};
  if (opts.unblockable) S.unblockable = true;
  const p = P(), before = p.hp;
  kernel.damagePlayer(dmg, from);
  S.unblockable = false;
  return p.hp < before;
}

/* 互動點（interaction.nearestInteract 呼叫） */
function bossInteract(cand) {
  const a = A(), p = P();
  const inArena = Math.hypot(p.pos.x - a.x, p.pos.z - a.z) < a.r + 2;
  if (!S.active && !inArena)
    cand(kernel.BOSS.gate.x, kernel.BOSS.gate.z, 4.2, "巨花競技場・花門（守層 Boss・原創）", () => {
      if (!S.storySeen) gateStory(bossEnter);
      else kernel.openChoices("巨花競技場", [
        ["進入挑戰繁花女王", "BOSS", bossEnter],
        ["聽玲音再說一次", "STORY", () => gateStory(bossEnter)],
        ["先不進去", "LEAVE", () => {}],
      ]);
    });
  if (inArena && arena) {
    cand(0, a.z + a.r - 1.4, 3.6, S.active ? "撤退（離開競技場）" : "離開競技場",
      () => bossRetreat(false));
    for (const b of arena.buds)
      if (b.ready && !S.carryBomb) cand(b.x, b.z, 2.6, "採集花苞炸彈", () => pickBud(b));
    for (const f of arena.fountains)
      cand(f.x, f.z, 3.4, f.cd > 0 ? "花泉（蓄水中）" : "開啟花泉・洗掉毒霧", () => openFountain(f));
    for (const b of arena.bells)
      cand(b.x, b.z, 3.2, b.cd > 0 ? "花鈴（迴響中）" : "搖動花鈴・暈眩女王", () => ringBell(b));
  }
}

/* ══════════ Boss 招式（前搖 ≥0.75s＋地面預警） ══════════ */
function getTele() { return arena.telegraphs.find(x => !x.grp.visible); }
function showTele(x, z, r, color, sectorYaw, opts) {
  const tele = getTele(); if (!tele) return null;
  opts = opts || {};
  tele.grp.visible = true;
  tele.grp.position.set(x, A().y + .1, z);
  tele.grp.scale.setScalar(r);
  tele.grp.rotation.y = sectorYaw !== undefined ? sectorYaw + Math.PI : 0;
  tele.baseColor = color;
  tele.fill.material.color.setHex(color);
  tele.fill.material.opacity = opts.fillOpacity ?? .62;
  tele.sector.material.opacity = opts.fillOpacity ?? .62;
  tele.prog.material.opacity = opts.progOpacity ?? .5;
  tele.sectorProg.material.opacity = .58;
  tele.edge.material.color.setHex(0xfff3c8);
  tele.sectorEdge.material.color.setHex(0xfff3c8);
  tele.edge.material.opacity = .98; tele.sectorEdge.material.opacity = .98;
  tele.outline.material.opacity = .92; tele.sectorOutline.material.opacity = .92;
  tele.inner.visible = !!opts.innerRing;   // 雙圈：內圈標示衝擊波前段到達區
  if (sectorYaw !== undefined) {
    tele.sector.visible = true; tele.sectorProg.visible = true; tele.sectorEdge.visible = true;
    tele.sectorOutline.visible = true;
    tele.sector.material.color.setHex(color);
    tele.sectorProg.scale.setScalar(.01);  // 扇形進度填充（半徑生長）
    tele.fill.visible = false; tele.prog.visible = false; tele.edge.visible = false;
    tele.outline.visible = false;
  } else {
    tele.sector.visible = false; tele.sectorProg.visible = false; tele.sectorEdge.visible = false;
    tele.sectorOutline.visible = false;
    tele.fill.visible = true; tele.prog.visible = true; tele.edge.visible = true;
    tele.outline.visible = true;
    tele.prog.scale.setScalar(.01);
  }
  return tele;
}
/* 施法範圍脈動：邊緣呼吸、爆發前（進度>75%）轉紅並加速脈動（修復 9） */
const _teleRed = () => new kernel.THREE.Color(0xff1020);
function updateTelegraphs(t) {
  if (!arena || !arena.telegraphs) return;
  for (const tele of arena.telegraphs) {
    if (!tele.grp.visible) continue;
    const k = tele.prog.visible ? tele.prog.scale.x : tele.sectorProg.scale.x;
    const urgent = k > .75;
    const pulse = .72 + Math.sin(t * (urgent ? 22 : 9)) * .28;
    tele.edge.material.opacity = pulse; tele.sectorEdge.material.opacity = pulse;
    tele.outline.material.opacity = .75 + pulse * .25;
    tele.sectorOutline.material.opacity = .75 + pulse * .25;
    const edgeCol = urgent ? 0xff2038 : 0xfff3c8;
    tele.edge.material.color.setHex(edgeCol); tele.sectorEdge.material.color.setHex(edgeCol);
    if (urgent) {
      tele.fill.material.color.copy(_teleRed());
      tele.sector.material.color.copy(_teleRed());
    } else {
      tele.fill.material.color.setHex(tele.baseColor);
      tele.sector.material.color.setHex(tele.baseColor);
    }
  }
}
function hintOnce(key, text) {
  if (S.seen[key]) return; S.seen[key] = 1; reiLine(text);
}
const ATK = {
  sweep:   { wind: .85, rec: 1.7 },
  poison:  { wind: .95, rec: 1.9 },
  bind:    { wind: .85, rec: 1.8 },
  summon:  { wind: 1.05, rec: 2.1 },
  barrage: { wind: .95, rec: 2.0 },
  shock:   { wind: 1.15, rec: 2.3 },
  whirl:   { wind: 1.05, rec: 2.2 },
};
function startAttack(kind) {
  const def = ATK[kind], p = P();
  S.atk = kind; S.state = "windup"; S.t = 0;
  S.atkDur = Math.max(kernel.BOSS.windupMin, def.wind * (S.phase >= 3 ? .86 : 1));
  S.atkTele = [];
  if (kind === "sweep") {
    S.atkTele.push(showTele(S.pos.x, S.pos.z, 7.6, 0xff4d5e, S.yaw));
    hintOnce("sweep", "藤蔓橫掃要來了——扇形預警外，或 F 彈反她！");
  } else if (kind === "poison") {
    const n = S.phase >= 3 ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const x = i === 0 ? p.pos.x : p.pos.x + kernel.rr(-7, 7);
      const z = i === 0 ? p.pos.z : p.pos.z + kernel.rr(-7, 7);
      const cx = A().x + kernel.clamp(x - A().x, -20, 20);
      const cz = A().z + kernel.clamp(z - A().z, -20, 20);
      const tele = showTele(cx, cz, 3.6, 0x7ac43c);
      if (tele) S.hazards.push({ kind: "poison", phase: "tele", t: 0, dur: S.atkDur,
        x: cx, z: cz, r: 3.6, tele, pool: null, tick: 0 });
    }
    hintOnce("poison", "花粉毒霧！綠色圈圈別站，花泉能洗掉它！");
  } else if (kind === "bind") {
    const x = p.pos.x + p.vel.x * .45, z = p.pos.z + p.vel.z * .45;
    const tele = showTele(x, z, 2.35, 0xb45fd8);
    if (tele) S.hazards.push({ kind: "bind", phase: "tele", t: 0, dur: S.atkDur,
      x, z, r: 2.35, tele, pool: null });
    hintOnce("bind", "地面紫圈是藤蔓束縛——格擋沒用，K 閃避離開！");
  } else if (kind === "summon") {
    // 召喚圈預警：先定落點畫圈，出招時照圈生成
    const cap = kernel.BOSS.summonCap[S.phase - 1];
    const n = Math.max(0, Math.min(cap - S.summons.length, S.phase >= 2 ? 2 : 1));
    S.summonSpots = [];
    for (let i = 0; i < n; i++) {
      const phi = kernel.rr(0, kernel.TAU);
      const x = A().x + Math.cos(phi) * 11, z = A().z + Math.sin(phi) * 11;
      S.summonSpots.push({ x, z });
      S.atkTele.push(showTele(x, z, 2.3, 0x9ae86a));
    }
    hintOnce("summon", "她在召喚捕蠅草！綠圈是落點——先清小怪，或用花鈴暈她！");
  } else if (kind === "barrage") {
    // 落點圈預警：瞄準彈落點先畫圈，出招照圈發射
    S.barrageTargets = [];
    for (let i = 0; i < 3; i++) {
      const x = p.pos.x + p.vel.x * .4 + kernel.rr(-2.4, 2.4);
      const z = p.pos.z + p.vel.z * .4 + kernel.rr(-2.4, 2.4);
      const cx = A().x + kernel.clamp(x - A().x, -21, 21);
      const cz = A().z + kernel.clamp(z - A().z, -21, 21);
      S.barrageTargets.push({ x: cx, z: cz });
      S.atkTele.push(showTele(cx, cz, 1.8, 0xf27db4));
    }
    hintOnce("barrage", "花瓣彈幕！粉圈是落點——離開圈圈，橫向移動或閃避！");
  } else if (kind === "shock") {
    // 雙圈對齊實際判定：外圈 r27=衝擊波最大範圍，內圈+進度=擴散時序
    S.atkTele.push(showTele(S.pos.x, S.pos.z, 27, 0xff5a7a, undefined,
      { fillOpacity: .14, progOpacity: .3, innerRing: true }));
    hintOnce("shock", "綻放衝擊環貼地擴散到外圈——跳起來躲，或閃避 i-frame！");
  } else if (kind === "whirl") {
    // P3 花瓣旋風：路徑地面預警（直線帶，穿過玩家站位）
    S.whirlCd = 16;
    const dx = p.pos.x - S.pos.x, dz = p.pos.z - S.pos.z;
    const dl = Math.hypot(dx, dz) || 1;
    const dir = { x: dx / dl, z: dz / dl };
    let len = 34;
    // 終點夾在競技場內（r-3）
    for (let L = 34; L > 8; L -= 2) {
      const ex = S.pos.x + dir.x * L, ez = S.pos.z + dir.z * L;
      if (Math.hypot(ex - A().x, ez - A().z) < A().r - 2.5) { len = L; break; }
      len = L;
    }
    S.whirlPath = { x: S.pos.x, z: S.pos.z, dx: dir.x, dz: dir.z, len };
    const wt = arena.whirlTele;
    wt.grp.visible = true;
    wt.grp.position.set(S.pos.x, A().y + .11, S.pos.z);
    wt.grp.rotation.y = Math.atan2(-dir.x, -dir.z);
    wt.strip.scale.set(4.6, len, 1);
    wt.prog.scale.set(4.6, .01, 1);
    wt.tex.repeat.set(1, Math.max(2, len / 4.2));
    hintOnce("whirl", "花瓣旋風要沿箭頭路徑衝過來——離開預警帶走位！");
  }
  // 專屬前搖音效（既有 Snd 介面）
  if (kind === "sweep") kernel.Snd.noise(.02, .3, .2, 420, 1500, 1.1);
  else if (kind === "poison") kernel.Snd.pollen();
  else if (kind === "bind") kernel.Snd.bite();
  else if (kind === "summon") kernel.Snd.bloom();
  else if (kind === "barrage") kernel.Snd.coin();
  else if (kind === "shock") { kernel.Snd.bite(); kernel.Snd.pollen(); }
  else if (kind === "whirl") kernel.Snd.noise(.05, .9, .22, 500, 2800, .9);
}
function executeAttack() {
  const kind = S.atk, p = P(), a = A();
  for (const tele of S.atkTele || []) if (tele) tele.grp.visible = false;
  S.atkTele = [];
  S.state = "attack"; S.t = 0; S.atkDur = .45;
  if (kind === "sweep") {
    kernel.Snd.noise(.02, .34, .34, 500, 2400, 1.2);
    kernel.burst(S.pos.x + Math.sin(S.yaw) * 4.5, a.y + 1.6, S.pos.z + Math.cos(S.yaw) * 4.5,
      40, 0xa8e8c8, 5, .8, -3, 1);
    const d = distP();
    if (d < 7.6 && Math.abs(kernel.angDiff(S.yaw, angToP())) < 1.08)
      bossHitPlayer(kernel.BOSS.dmg.sweep, S.pos);
  } else if (kind === "poison") {
    kernel.Snd.pollen();
    for (const h of S.hazards) if (h.kind === "poison" && h.phase === "tele") {
      h.phase = "active"; h.t = 0; h.dur = 6; h.tele.grp.visible = false;
      h.pool = arena.pools.find(x => !x.grp.visible);
      if (h.pool) {
        h.pool.grp.visible = true;
        h.pool.grp.position.set(h.x, a.y + .12, h.z);
        h.pool.grp.scale.setScalar(h.r);
      }
      kernel.burst(h.x, a.y + .8, h.z, 34, 0x9ae86a, 3, 1.1, 1.5, 2);
    }
  } else if (kind === "bind") {
    for (const h of S.hazards) if (h.kind === "bind" && h.phase === "tele") {
      h.dead = true; h.tele.grp.visible = false;
      arena.bindMesh.visible = true;
      arena.bindMesh.position.set(h.x, a.y, h.z);
      arena.bindMesh.scale.setScalar(.2);
      kernel.burst(h.x, a.y + .7, h.z, 30, 0xc4a8e8, 3, .8, -2, 1.6);
      kernel.Snd.bite();
      const inside = Math.hypot(p.pos.x - h.x, p.pos.z - h.z) < h.r;
      const grounded = p.y - kernel.groundH(p.pos.x, p.pos.z) < .85;
      if (inside && grounded && (p.iframes || 0) <= 0) {
        p.rooted = 2.4; p.vel.x = p.vel.z = 0; p.hurtT = 0;
        S.bind = { x: h.x, z: h.z };
        bossHitPlayer(kernel.BOSS.dmg.bind, S.pos, { unblockable: true });
        reiLine("被纏住了！連按攻擊或跳躍掙脫！", 2200);
      } else {
        setTimeout(() => { if (!S.bind) arena.bindMesh.visible = false; }, 900);
        if (inside) kernel.toast("閃避成功！", "DODGE", 1100);
      }
    }
    S.hazards = S.hazards.filter(h => !h.dead);
  } else if (kind === "summon") {
    const spots = S.summonSpots && S.summonSpots.length ? S.summonSpots
      : [{ x: a.x + 11, z: a.z }];
    for (const spot of spots) {
      const x = spot.x, z = spot.z;
      const m = kernel.addMonster("flytrap", x, z, 48);
      m.hp = m.maxhp = 720; m.bossSummon = true;
      m.state = "chase"; m.alert = 1;
      S.summons.push(m);
      kernel.burst(x, a.y + 1.6, z, 44, 0xa8e8c8, 3.6, 1.1, -1, 2.2);
    }
    kernel.Snd.bloom();
  } else if (kind === "barrage") {
    launchBarrage(S.phase >= 3 ? 16 : 11);
  } else if (kind === "whirl") {
    arena.whirlTele.grp.visible = false;
    const wp = S.whirlPath;
    S.whirl = { x: wp.x, z: wp.z, dx: wp.dx, dz: wp.dz, speed: 7.2,
      t: 0, dur: wp.len / 7.2, hitCd: 0 };
    arena.whirlVis.grp.visible = true;
    arena.whirlVis.grp.position.set(wp.x, a.y, wp.z);
    kernel.Snd.noise(.03, 1.1, .3, 600, 3200, .8);
    kernel.cam.shake = Math.min(.5, kernel.cam.shake + .18);
  } else if (kind === "shock") {
    S.shock = { r: 1.2, speed: 10.5, hitDone: false };
    arena.shockMesh.visible = true;
    arena.shockMesh.position.set(S.pos.x, a.y + .24, S.pos.z);
    kernel.Snd.bite(); kernel.Snd.bloom();
    kernel.cam.shake = Math.min(.6, kernel.cam.shake + .32);
    petalRain(40);
  }
}
function launchBarrage(n) {
  const a = A(), p = P();
  kernel.Snd.pollen();
  for (let i = 0; i < n; i++) {
    const mesh = arena.petals.find(x => !x.visible);
    if (!mesh) break;
    const aimed = i % 3 !== 2;
    const from = new kernel.V3(S.pos.x, a.y + 4.6, S.pos.z);
    let vel;
    if (aimed) {
      const spot = S.barrageTargets && S.barrageTargets.length
        ? S.barrageTargets[i % S.barrageTargets.length] : null;
      const tgt = spot
        ? new kernel.V3(spot.x + kernel.rr(-.7, .7), p.y + 1.2, spot.z + kernel.rr(-.7, .7))
        : new kernel.V3(p.pos.x + p.vel.x * .4 + kernel.rr(-1.6, 1.6),
            p.y + 1.2, p.pos.z + p.vel.z * .4 + kernel.rr(-1.6, 1.6));
      vel = tgt.sub(from).normalize().multiplyScalar(13.5);
      vel.y += 1.6;
    } else {
      const phi = i / n * kernel.TAU + kernel.rr(-.2, .2);
      vel = new kernel.V3(Math.cos(phi) * 10.5, 2.2, Math.sin(phi) * 10.5);
    }
    mesh.visible = true; mesh.position.copy(from);
    S.projectiles.push({ mesh, pos: from, vel, t: 0, dmg: kernel.BOSS.dmg.petal });
  }
}
function chooseAttack() {
  const d = distP(), cap = kernel.BOSS.summonCap[S.phase - 1];
  const pool = [];
  const add = (k, w) => { for (let i = 0; i < w; i++) pool.push(k); };
  if (d < 7.8) { add("sweep", 5); add("bind", 3); add("poison", 3); }
  else { add("poison", 4); add("bind", 3); if (S.phase >= 2) add("barrage", 4); }
  if (S.summons.length < cap && S.fightT > 14) add("summon", 3);
  if (S.phase >= 3) add("shock", 3);
  if (S.phase >= 3 && S.whirlCd <= 0 && !S.whirl) add("whirl", 4); // P3 新招走位考驗
  if (S.phase >= 2 && d >= 7.8) add("barrage", 2);
  let kind = kernel.pick(pool);
  if (kind === S.lastAtk && pool.length > 2) kind = kernel.pick(pool);
  S.lastAtk = kind;
  startAttack(kind);
}

/* ══════════ 每幀更新 ══════════ */
function updateBoss(t, dt) {
  if (!rig || !arena) return;
  const p = P(), a = A();
  const nearArena = Math.hypot(p.pos.x - a.x, p.pos.z - a.z) < 78;
  arena.pollen.visible = nearArena;
  for (const m of arena.mists) m.visible = nearArena;
  if (!nearArena && !S.active) return;

  /* 玩家戰鬥計時 */
  p.iframes = Math.max(0, (p.iframes || 0) - dt);
  p.dodgeCd = Math.max(0, (p.dodgeCd || 0) - dt);
  if (p.guarding) { p.guardT = (p.guardT || 0) + dt; p.slowT = Math.max(p.slowT || 0, .12); }
  S.switchCd = Math.max(0, S.switchCd - dt);
  S.stunImmuneT = Math.max(0, S.stunImmuneT - dt);
  S.hurtT = Math.max(0, S.hurtT - dt);
  S.whirlCd = Math.max(0, S.whirlCd - dt);
  S.auraBurst = Math.max(0, S.auraBurst - dt * .65);
  S.coreT = Math.max(0, S.coreT - dt);
  S.enrage += ((S.enrageTarget || 0) - S.enrage) * Math.min(1, dt * 1.6);

  /* 封門演出 */
  S.seal += (S.sealTarget - S.seal) * Math.min(1, dt * 2.2);
  arena.seal.visible = S.seal > .02;
  arena.seal.scale.y = Math.max(.001, S.seal);

  /* 環境動畫：花粉、花簾、彩虹霧 */
  arena.fallsTex.offset.y -= dt * .5;
  const pp = arena.pollen.geometry.attributes.position;
  arena.pDat.forEach((d, i) => {
    pp.setXYZ(i, d.x + Math.sin(t * d.sp + d.ph) * 1.3,
      d.y + Math.sin(t * d.sp * 1.4 + d.ph * 2) * .65,
      d.z + Math.cos(t * d.sp * .8 + d.ph) * 1.3);
  });
  pp.needsUpdate = true;
  arena.mists.forEach((m, i) => {
    m.material.opacity = .34 + Math.sin(t * .4 + i * 1.7) * .14 + S.enrage * .16;
    m.material.rotation = Math.sin(t * .07 + i) * .24;
    m.material.color.setHex(S.enrage > .5 ? 0xffb7c8 : 0xffffff);
  });
  updateProps(t, dt);
  updateHazards(t, dt);
  updateTelegraphs(t);

  if (S.active) {
    if (S.state !== "intro") S.fightT += dt;   // 進場演出不計時
    /* 競技場邊界＋Boss 碰撞（零穿模） */
    const dc = Math.hypot(p.pos.x - a.x, p.pos.z - a.z);
    if (dc > a.r - .6) {
      p.pos.x = a.x + (p.pos.x - a.x) / dc * (a.r - .6);
      p.pos.z = a.z + (p.pos.z - a.z) / dc * (a.r - .6);
    }
    const db = distP(); // 後備推擠（與 _dyn 碰撞圓 r1.9+玩家 .38 一致）
    if (db < 2.28 && db > 1e-4) {
      p.pos.x = S.pos.x + (p.pos.x - S.pos.x) / db * 2.28;
      p.pos.z = S.pos.z + (p.pos.z - S.pos.z) / db * 2.28;
    }
    if ((p.rooted || 0) > 0 && S.bind) {
      p.rooted -= dt; p.pos.x = S.bind.x; p.pos.z = S.bind.z; p.vel.x = p.vel.z = 0;
      arena.bindMesh.scale.setScalar(Math.min(1, arena.bindMesh.scale.x + dt * 3));
      ui.bind.classList.add("on");
      ui.bindFill.style.width = kernel.clamp(p.rooted / 2.4 * 100, 0, 100) + "%";
      if (p.rooted <= 0) { S.bind = null; arena.bindMesh.visible = false; ui.bind.classList.remove("on"); }
    } else ui.bind.classList.remove("on");
    ui.sw.classList.toggle("on", S.coreT > 0 && S.switchCd <= 0 &&
      S.state !== "dying" && S.state !== "defeat");
    if (p.hp < p.maxhp * .32 && !S.seen.lowhp) {
      S.seen.lowhp = 1; reiLine("血量危險！去花泉回復，或等 Switch 時機！");
    }
    /* 召喚物死亡清理（swordHit 已結算獎勵） */
    for (const m of [...S.summons]) if (m.dead > 0) {
      const i = kernel.monsters.indexOf(m);
      if (i >= 0) kernel.monsters.splice(i, 1);
      S.summons.splice(S.summons.indexOf(m), 1);
      if (m.label) m.label.remove();
    }
  }

  /* Boss 狀態機 */
  S.t += dt;
  const pose = { bloom: .55, coreOpen: S.coreT > 0 ? 1 : .15, enrage: S.enrage,
    phase: S.phase, auraBurst: S.auraBurst,
    hurt: S.hurtT > 0 ? S.hurtT * 1.6 : 0,
    // 臉露出（修復 7）：lookPitch 依玩家距離調整，近距離不過度低頭遮臉
    lookPitch: kernel.clamp(Math.atan2(3.6, Math.max(2.5, distP())) * .62, .06, .42) };
  let hoverY = a.y + .38 + Math.sin(t * 1.5) * .14;
  if (S.state === "dormant") {
    pose.bloom = .02 + Math.sin(t * .8) * .015; pose.coreOpen = 0;
    hoverY = a.y - .55 + Math.sin(t * .9) * .05;
    S.yaw += dt * .12;
  } else if (S.state === "intro") {
    const k = kernel.clamp(S.t / S.introDur, 0, 1), e = 1 - Math.pow(1 - k, 3);
    pose.bloom = e * .85; pose.coreOpen = e * .5;
    hoverY = kernel.lerp(a.y - .55, a.y + .38, e);
    S.yaw = kernel.angDiff(S.yaw, angToP()) * Math.min(1, dt * 2) + S.yaw;
    P().iframes = Math.max(P().iframes || 0, .4);   // 演出中玩家不受傷
    if (Math.random() < .5) kernel.burst(S.pos.x + kernel.rr(-2, 2), a.y + kernel.rr(1, 5),
      S.pos.z + kernel.rr(-2, 2), 2, 0xffc4dc, 1.2, 1.4, .4, 1);
    if (!kernel.bossCine && S.t >= S.introDur) { S.state = "idle"; S.t = 0; S.cool = 1.1; }
  } else if (S.state === "idle") {
    pose.bloom = .55 + Math.sin(t * 1.3) * .1;
    const d = distP(), keep = S.phase >= 3 ? 6.4 : 7.6;
    const toP = angToP();
    S.yaw += kernel.angDiff(S.yaw, toP) * Math.min(1, dt * 2.4);
    const sp = (S.phase >= 3 ? 2.1 : 1.5) * dt;
    if (d > keep + .6) { S.pos.x += Math.sin(toP) * sp; S.pos.z += Math.cos(toP) * sp; }
    else if (d < keep - 1.6) { S.pos.x -= Math.sin(toP) * sp * .7; S.pos.z -= Math.cos(toP) * sp * .7; }
    const dc = Math.hypot(S.pos.x - a.x, S.pos.z - a.z);
    if (dc > 14.5) { S.pos.x = a.x + (S.pos.x - a.x) / dc * 14.5; S.pos.z = a.z + (S.pos.z - a.z) / dc * 14.5; }
    S.cool -= dt;
    if (S.cool <= 0 && S.state === "idle") chooseAttack();
  } else if (S.state === "windup") {
    const k = kernel.clamp(S.t / S.atkDur, 0, 1);
    pose.bloom = .38 + k * .3; pose.lean = -.14 * k;
    if (S.atk === "sweep") {
      pose.armR = { sh: [-2.5 * k - .2, 0, 1.15], el: -.5 };
      pose.armL = { sh: [.4, 0, -.7], el: -.8 };
      S.yaw += kernel.angDiff(S.yaw, angToP()) * Math.min(1, dt * 1.5);
      if (S.atkTele[0]) {
        S.atkTele[0].grp.position.set(S.pos.x, a.y + .1, S.pos.z);
        S.atkTele[0].grp.rotation.y = S.yaw + Math.PI;
        S.atkTele[0].sectorEdge.material.opacity = .55 + Math.sin(t * 16) * .4;
        S.atkTele[0].sectorProg.scale.setScalar(Math.max(.01, k)); // 扇形進度填充
      }
    } else if (S.atk === "poison") {
      // 毒霧：雙臂低張如撒粉、身體後仰
      pose.armL = { sh: [-.55 * k, 0, -1.65 * k], el: -.25 };
      pose.armR = { sh: [-.55 * k, 0, 1.65 * k], el: -.25 };
      pose.bloom = .4 + k * .5; pose.lean = -.18 * k;
      if (Math.random() < .8) kernel.burst(S.pos.x, a.y + 4.6, S.pos.z, 3,
        0x9ae86a, 2.2, 1, .6, 1.4);
    } else if (S.atk === "barrage") {
      // 彈幕：雙臂高舉頭頂交叉聚瓣
      pose.armL = { sh: [-3.05 * k, 0, .35 * k], el: -.5 };
      pose.armR = { sh: [-3.05 * k, 0, -.35 * k], el: -.5 };
      pose.bloom = .45 + k * .55;
      if (Math.random() < .8) kernel.burst(S.pos.x, a.y + 6.2, S.pos.z, 3,
        0xffc4dc, 1.1, .9, -.4, 1);
    } else if (S.atk === "summon") {
      // 召喚：雙臂前伸下壓、俯身如按地喚芽
      pose.armL = { sh: [-1.25 * k, 0, -.3], el: -.1 };
      pose.armR = { sh: [-1.25 * k, 0, .3], el: -.1 };
      pose.bloom = .38 + k * .4; pose.lean = .34 * k;
      if (Math.random() < .7 && S.summonSpots)
        for (const sp of S.summonSpots)
          kernel.burst(sp.x, a.y + .4, sp.z, 2, 0xa8e8c8, .8, 1, 2.2, 1.2);
    } else if (S.atk === "whirl") {
      // 旋風：雙臂環繞攪動、裙瓣全開旋轉
      const sw = Math.sin(t * 9) * .5;
      pose.armL = { sh: [-1.9 * k + sw, 0, -1.1 * k], el: -.6 };
      pose.armR = { sh: [-1.9 * k - sw, 0, 1.1 * k], el: -.6 };
      pose.bloom = .5 + k * .5; pose.spin = t * 3.2 * k;
      if (arena.whirlTele.grp.visible)
        arena.whirlTele.prog.scale.y = Math.max(.01, S.whirlPath.len * k);
      if (Math.random() < .8) kernel.burst(S.pos.x + kernel.rr(-2, 2), a.y + kernel.rr(1, 5),
        S.pos.z + kernel.rr(-2, 2), 3, 0xff9ec6, 2, 1.1, .8, 1.2);
    } else if (S.atk === "bind") {
      pose.armL = { sh: [-1.5 * k, 0, -.35], el: -.15 };
      pose.armR = { sh: [.3, 0, .8], el: -.7 };
    } else if (S.atk === "shock") {
      pose.armL = { sh: [-.4, 0, -2.2 * k], el: -.2 };
      pose.armR = { sh: [-.4, 0, 2.2 * k], el: -.2 };
      pose.bloom = .45 + k * .55; pose.coreOpen = k;
      if (S.atkTele[0]) S.atkTele[0].prog.scale.setScalar(Math.max(.01, k));
    }
    for (const h of S.hazards) if (h.phase === "tele" && h.tele)
      h.tele.prog.scale.setScalar(Math.max(.01, kernel.clamp(h.t / h.dur, 0, 1)));
    for (const tele of S.atkTele || [])
      if (tele && tele.grp.visible && tele.prog.visible)
        tele.prog.scale.setScalar(Math.max(.01, k));
    if (S.t >= S.atkDur) executeAttack();
  } else if (S.state === "attack") {
    const k = kernel.clamp(S.t / S.atkDur, 0, 1);
    pose.bloom = .85;
    if (S.atk === "sweep") {
      pose.armR = { sh: [kernel.lerp(-2.7, -.5, k), 0, kernel.lerp(1.15, -1.5, k)], el: -.25 };
      pose.spin = Math.sin(k * Math.PI) * .85; pose.lean = .3 * Math.sin(k * Math.PI);
    } else if (S.atk === "poison") {
      pose.armL = { sh: [kernel.lerp(-.55, -1.5, k), 0, kernel.lerp(-1.65, -.4, k)], el: -.3 };
      pose.armR = { sh: [kernel.lerp(-.55, -1.5, k), 0, kernel.lerp(1.65, .4, k)], el: -.3 };
      pose.lean = .26 * Math.sin(k * Math.PI);
    } else if (S.atk === "barrage") {
      pose.armL = { sh: [kernel.lerp(-3.05, -.8, k), 0, -.7], el: -.4 };
      pose.armR = { sh: [kernel.lerp(-3.05, -.8, k), 0, .7], el: -.4 };
      pose.lean = .24 * Math.sin(k * Math.PI);
    } else if (S.atk === "summon") {
      pose.armL = { sh: [-1.5, 0, -.45], el: -.05 };
      pose.armR = { sh: [-1.5, 0, .45], el: -.05 };
      pose.lean = .38;
    } else if (S.atk === "whirl") {
      pose.armL = { sh: [-2.2, 0, -1.3], el: -.5 };
      pose.armR = { sh: [-2.2, 0, 1.3], el: -.5 };
      pose.spin = t * 5; pose.bloom = 1;
    } else if (S.atk === "bind") {
      pose.armL = { sh: [-1.9, 0, -.3], el: -.1 }; pose.lean = .3;
    } else if (S.atk === "shock") {
      pose.armL = { sh: [.5, 0, -1.7], el: -.4 };
      pose.armR = { sh: [.5, 0, 1.7], el: -.4 };
      pose.bloom = 1; pose.coreOpen = 1;
    }
    if (S.t >= S.atkDur) {
      S.state = "recover"; S.t = 0;
      S.atkDur = ATK[S.atk].rec * (S.phase >= 3 ? .82 : 1);
      S.coreT = Math.max(S.coreT, S.atkDur + .5); // 收招花蕊暴露（弱點窗口）
      if (!S.seen.core) { S.seen.core = 1; reiLine("收招了！花蕊綻開——傷害加倍，快打！"); }
    }
  } else if (S.state === "recover") {
    pose.bloom = .92; pose.coreOpen = 1; pose.lean = .12;
    if (S.atk === "whirl") { pose.spin = t * 2.4; pose.coreOpen = .55; } // 引導旋風中花蕊半露
    pose.armL = { sh: [.35, 0, -.55], el: -.9 };
    pose.armR = { sh: [.35, 0, .55], el: -.9 };
    if (S.t >= S.atkDur) {
      S.state = "idle"; S.t = 0; S.atk = null;
      S.cool = S.phase >= 3 ? 1.15 : S.phase === 2 ? 1.55 : 2.0;
    }
  } else if (S.state === "stagger") {
    pose.bloom = 1; pose.coreOpen = 1; pose.lean = -.3; pose.lookPitch = -.15;
    pose.armL = { sh: [.7, 0, -1.1], el: -.3 };
    pose.armR = { sh: [.7, 0, 1.1], el: -.3 };
    S.staggerT -= dt;
    if (Math.random() < .6) kernel.burst(S.pos.x + kernel.rr(-1.6, 1.6), a.y + kernel.rr(2.5, 5.5),
      S.pos.z + kernel.rr(-1.6, 1.6), 2, 0xffe9a8, 1.4, .9, -.5);
    if (S.staggerT <= 0) { S.state = "idle"; S.t = 0; S.cool = .9; }
  } else if (S.state === "phase") {
    const k = kernel.clamp(S.t / S.phaseDur, 0, 1);
    pose.bloom = .5 + k * .5; pose.coreOpen = k; pose.spin = S.t * 2.6;
    pose.armL = { sh: [-2.8, 0, -.9], el: -.3 };
    pose.armR = { sh: [-2.8, 0, .9], el: -.3 };
    hoverY += Math.sin(k * Math.PI) * 1.1;
    if (Math.random() < .8) kernel.burst(S.pos.x + kernel.rr(-3, 3), a.y + kernel.rr(1, 7),
      S.pos.z + kernel.rr(-3, 3), 3, S.phase >= 3 ? 0xff8fc0 : 0xffc4dc, 2, 1.6, .3, 1);
    if (S.t >= S.phaseDur) {
      S.state = "recover"; S.t = 0; S.atkDur = 2.6; S.coreT = 3.4;
      S.atk = S.phase >= 3 ? "shock" : "barrage";
      if (S.phase >= 3) { S.shock = { r: 1.2, speed: 10.5, hitDone: false };
        arena.shockMesh.visible = true;
        arena.shockMesh.position.set(S.pos.x, a.y + .24, S.pos.z); }
      else launchBarrage(12);
      reiLine("綻放後花蕊大開——這是最好的輸出窗口！");
    }
  } else if (S.state === "dying") {
    const k = kernel.clamp(S.t / 3.2, 0, 1);
    pose.bloom = 1 - k * .92; pose.coreOpen = 1 - k; pose.lean = -.35 * k;
    pose.spin = S.t * 1.4; hoverY = a.y + .38 - k * 1.15;
    pose.flap = 1 - k;
    if (Math.random() < .9) {
      kernel.shatterAt(S.pos.x + kernel.rr(-1.8, 1.8), a.y + kernel.rr(1.5, 6),
        S.pos.z + kernel.rr(-1.8, 1.8), 10, [0xffc4dc, 0xfff0f6, 0xffe9a8, 0x9fe0ff], 4.5);
      kernel.burst(S.pos.x, a.y + 3.6, S.pos.z, 14, 0xffc4dc, 3.6, 1.2, -.6, 1.6);
    }
    if (S.t >= 2.7) { petalRain(160); finishVictory(); }
  } else if (S.state === "dead") {
    pose.bloom = .06; pose.coreOpen = 0; hoverY = a.y - .55;
    rig.root.visible = false;
  } else if (S.state === "defeat") {
    pose.bloom = .7; pose.coreOpen = .3;
  }
  if (S.state !== "dead") rig.root.visible = true;
  if (arena.crack) {  // 地面花紋裂紋跟隨＋依階段加深
    arena.crack.position.x = S.pos.x; arena.crack.position.z = S.pos.z;
    arena.crack.rotation.z = t * .05;
    const target = S.state === "dormant" || S.state === "dead" ? .1
      : [.18, .42, .68][S.phase - 1] + S.auraBurst * .25;
    arena.crack.material.opacity += (target - arena.crack.material.opacity) * Math.min(1, dt * 2.5);
  }
  rig.root.position.set(S.pos.x, hoverY, S.pos.z);
  rig.root.rotation.y = S.yaw;
  kernel.poseBossFlora(rig, t, dt, pose);
  S.pose = pose;
}

function updateHazards(t, dt) {
  const p = P(), a = A();
  for (const h of S.hazards) {
    h.t += dt;
    if (h.kind === "poison" && h.phase === "active") {
      if (h.pool) {
        h.pool.disc.material.opacity = .34 + Math.sin(t * 5 + h.x) * .1;
        if (Math.random() < .35) kernel.burst(h.x + kernel.rr(-2.4, 2.4), a.y + .5,
          h.z + kernel.rr(-2.4, 2.4), 2, 0x9ae86a, .9, 1.1, 1.8, 1.4);
      }
      const inside = Math.hypot(p.pos.x - h.x, p.pos.z - h.z) < h.r &&
        p.y - kernel.groundH(p.pos.x, p.pos.z) < 1.7;
      if (inside && S.active) {
        h.tick += dt; p.slowT = Math.max(p.slowT || 0, .3);
        if (h.tick >= .5) {
          h.tick = 0;
          const mit = kernel.trade?.mitigation ? kernel.trade.mitigation() : 0;
          const tick = Math.round(kernel.BOSS.dmg.poisonTick * (1 - mit)); /* 毒霧經防具減傷 */
          if (tick > 0) applyPlayerDamage(tick, null, {});
          hintOnce("poisonTick", "站在毒霧裡會持續掉血——離開綠圈或開花泉！");
        }
      }
      if (h.t >= h.dur) { h.dead = true; if (h.pool) h.pool.grp.visible = false; }
    }
  }
  S.hazards = S.hazards.filter(h => !h.dead);
  /* 花瓣彈 */
  for (const pr of S.projectiles) {
    pr.t += dt; pr.vel.y -= 3.4 * dt;
    pr.pos.addScaledVector(pr.vel, dt);
    pr.mesh.position.copy(pr.pos);
    pr.mesh.rotation.y += dt * 11; pr.mesh.rotation.x += dt * 8;
    if (Math.random() < .7) kernel.burst(pr.pos.x, pr.pos.y, pr.pos.z, 1, 0xffc4dc, .5, .55, 0);
    const d = Math.hypot(pr.pos.x - p.pos.x, pr.pos.z - p.pos.z);
    if (d < .85 && Math.abs(pr.pos.y - (p.y + 1.2)) < 1.25) {
      pr.dead = true; pr.mesh.visible = false;
      bossHitPlayer(pr.dmg, pr.pos);
      kernel.burst(pr.pos.x, pr.pos.y, pr.pos.z, 24, 0xffc4dc, 3.4, .8, -2);
    } else if (pr.t > 3.6 || pr.pos.y < a.y + .1) {
      pr.dead = true; pr.mesh.visible = false;
      kernel.burst(pr.pos.x, a.y + .4, pr.pos.z, 14, 0xffc4dc, 2.2, .7, -1.5);
    }
  }
  S.projectiles = S.projectiles.filter(x => !x.dead);
  /* 衝擊環 */
  if (S.shock) {
    S.shock.r += S.shock.speed * dt;
    arena.shockMesh.scale.setScalar(S.shock.r);
    arena.shockMesh.material.opacity = kernel.clamp(1.15 - S.shock.r / 26, 0, .95);
    for (let i = 0; i < 3; i++) {
      const phi = kernel.rr(0, kernel.TAU);
      kernel.burst(S.pos.x + Math.cos(phi) * S.shock.r, a.y + .5,
        S.pos.z + Math.sin(phi) * S.shock.r, 2, 0xff9ec6, 1.4, .8, 1.2, 1.6);
    }
    const d = distP(), height = p.y - kernel.groundH(p.pos.x, p.pos.z);
    if (!S.shock.hitDone && Math.abs(d - S.shock.r) < .95 && S.active) {
      if (height >= .85) { S.shock.hitDone = true; kernel.toast("跳躍閃避衝擊環！", "DODGE", 1200); }
      else if ((p.iframes || 0) > 0) { S.shock.hitDone = true; }
      else { S.shock.hitDone = true; bossHitPlayer(kernel.BOSS.dmg.shock, S.pos); }
    }
    if (S.shock.r > 27) { S.shock = null; arena.shockMesh.visible = false; }
  }
  if (S.bellRing) {
    S.bellRing.r += 13 * dt;
    arena.shockMesh.scale.setScalar(S.bellRing.r);
    arena.shockMesh.material.opacity = kernel.clamp(1 - S.bellRing.r / 22, 0, .8);
    if (S.bellRing.r > 22 && !S.shock) { S.bellRing = null; arena.shockMesh.visible = false; }
    else if (S.bellRing.r > 22) S.bellRing = null;
  }
  /* P3 花瓣旋風移動（池化視覺，路徑與預警帶一致） */
  if (S.whirl) {
    const w = S.whirl; w.t += dt; w.hitCd = Math.max(0, w.hitCd - dt);
    w.x += w.dx * w.speed * dt; w.z += w.dz * w.speed * dt;
    const vis = arena.whirlVis;
    vis.grp.position.set(w.x, a.y, w.z);
    vis.grp.rotation.y = t * 6.5;
    vis.cone.material.opacity = .16 + Math.sin(t * 11) * .05;
    vis.rings.forEach((ring, i) => {
      ring.rotation.z = t * (5 + i * 1.7);
      const s = 1 + Math.sin(t * 7 + i * 2) * .13;
      ring.scale.set(s, s, 1);
    });
    const pp = vis.pts.geometry.attributes.position;
    vis.dat.forEach((d, i) => {
      const h = (d.h + t * .55) % 1, ang = d.a + t * d.sp * 2.2;
      const r = .45 + h * 2.0;
      pp.setXYZ(i, Math.cos(ang) * r, .3 + h * 6.2, Math.sin(ang) * r);
    });
    pp.needsUpdate = true;
    if (Math.random() < .85)
      kernel.burst(w.x + kernel.rr(-2, 2), a.y + kernel.rr(.3, 2.4),
        w.z + kernel.rr(-2, 2), 3, 0xff9ec6, 1.6, .9, 2.4, 1.2);
    const dp = Math.hypot(p.pos.x - w.x, p.pos.z - w.z);
    const height = p.y - kernel.groundH(p.pos.x, p.pos.z);
    if (S.active && dp < 2.3 && height < 2.1 && w.hitCd <= 0) {
      w.hitCd = 1.25;   // 保守：同一趟最多約兩下
      if (bossHitPlayer(kernel.BOSS.dmg.whirl, { x: w.x, z: w.z }, { kb: 7 }))
        hintOnce("whirlHit", "被旋風捲到了！離開預警帶，或跳躍越過低空花瓣！");
    }
    if (w.t >= w.dur) {
      S.whirl = null; vis.grp.visible = false;
      kernel.burst(w.x, a.y + 2.6, w.z, 60, 0xffc4dc, 4.4, 1.2, -.5, 1.8);
      kernel.Snd.pollen();
    }
  }
  /* 花苞炸彈飛行 */
  if (S.bomb) {
    const b = S.bomb; b.t += dt; b.vel.y -= 9.8 * dt;
    b.pos.addScaledVector(b.vel, dt);
    arena.bombMesh.position.copy(b.pos);
    arena.bombMesh.rotation.x += dt * 7;
    kernel.burst(b.pos.x, b.pos.y, b.pos.z, 2, 0xffc94d, .7, .5, 0);
    const hitBoss = S.active && Math.hypot(b.pos.x - S.pos.x, b.pos.z - S.pos.z) < 2.9 &&
      b.pos.y < a.y + 6.4;
    if (hitBoss || b.pos.y <= a.y + .35 || b.t > 3) explodeBomb(b.pos);
  }
}

function updateProps(t, dt) {
  const p = P(), a = A();
  for (const b of arena.buds) {
    if (!b.ready) {
      b.cd -= dt;
      if (b.cd <= 0) { b.ready = true; b.bud.visible = true; b.bud.scale.setScalar(.01);
        kernel.burst(b.x, a.y + 1.4, b.z, 18, 0xffc4dc, 2, .8, -.5, 1.2); }
    } else {
      b.bud.scale.setScalar(Math.min(1, b.bud.scale.x + dt * 1.6) *
        (1 + Math.sin(t * 2.6 + b.ph) * .06));
      b.bud.rotation.y += dt * .7;
      if (Math.random() < .06) kernel.burst(b.x, a.y + 1.9, b.z, 1, 0xffe9a8, .5, .8, .6);
    }
  }
  for (const f of arena.fountains) {
    f.cd = Math.max(0, f.cd - dt);
    if (f.on > 0) {
      f.on -= dt;
      f.water.material.opacity = Math.min(.34, f.water.material.opacity + dt * .8) *
        (0.85 + Math.sin(t * 6) * .15);
      if (Math.random() < .8) {
        const phi = kernel.rr(0, kernel.TAU), r = Math.sqrt(kernel.rng()) * 5.2;
        kernel.burst(f.x + Math.cos(phi) * r, a.y + kernel.rr(1.5, 3.4),
          f.z + Math.sin(phi) * r, 2, 0x8ae8f8, .8, .9, -4.5, 0);
      }
      const inside = Math.hypot(p.pos.x - f.x, p.pos.z - f.z) < 5.6;
      if (inside && S.active) {
        p.hp = Math.min(p.maxhp, p.hp + 135 * dt);
        p.slowT = 0;
        if ((t * 2 | 0) !== ((t - dt) * 2 | 0)) kernel.updateHUD();
      }
    } else f.water.material.opacity = Math.max(0, f.water.material.opacity - dt * .6);
  }
  for (const b of arena.bells) {
    b.cd = Math.max(0, b.cd - dt);
    if (b.swing > 0) {
      b.swing = Math.max(0, b.swing - dt * .32);
      b.grp.rotation.z = Math.sin(t * 7.5) * .42 * b.swing;
      b.grp.rotation.x = Math.cos(t * 6.2) * .2 * b.swing;
    } else { b.grp.rotation.z = Math.sin(t * 1.1 + b.x) * .045; b.grp.rotation.x = 0; }
  }
  for (const pl of arena.pillars) {
    pl.hurtT = Math.max(0, pl.hurtT - dt);
    if (pl.alive) {
      pl.mesh.rotation.z = pl.hurtT > 0 ? Math.sin(t * 48) * .035 * pl.hurtT * 3 : 0;
      pl.mesh.scale.setScalar(Math.min(1, pl.mesh.scale.x + dt * .5));
      if (pl.mesh.scale.x >= 1) pl.col.r = .85;
    } else {
      pl.regrow -= dt;
      if (pl.regrow <= 0) {
        pl.alive = true; pl.hp = 2; pl.mesh.visible = true; pl.mesh.scale.setScalar(.05);
        kernel.burst(pl.x, a.y + 2, pl.z, 30, 0xa8e8c8, 2.6, 1, .5, 1.6);
      }
    }
  }
  /* 機關狀態光：就緒金光呼吸／冷卻灰暗／柱子引誘窗橘光快閃 */
  const pulse = .55 + Math.sin(t * 3.4) * .28;
  for (const b of arena.buds) if (b.ring) {
    b.ring.material.color.setHex(b.ready ? 0xffd98a : 0x5a5a6a);
    b.ring.material.opacity = b.ready ? pulse : .14;
  }
  for (const f of arena.fountains) if (f.ring) {
    f.ring.material.color.setHex(f.on > 0 ? 0x8ae8f8 : f.cd > 0 ? 0x5a5a6a : 0xa8e8c8);
    f.ring.material.opacity = f.on > 0 ? .85 : f.cd > 0 ? .14 : pulse;
  }
  for (const b of arena.bells) if (b.ring) {
    b.ring.material.color.setHex(b.cd > 0 ? 0x5a5a6a : 0xffe9a8);
    b.ring.material.opacity = b.cd > 0 ? .14 : pulse;
  }
  for (const pl of arena.pillars) if (pl.ring) {
    const lure = pl.alive && S.active &&
      Math.hypot(pl.x - S.pos.x, pl.z - S.pos.z) < 8.5;
    pl.ring.visible = pl.alive;
    pl.ring.material.color.setHex(lure ? 0xff8a3c : 0xa8e8c8);
    pl.ring.material.opacity = lure ? .7 + Math.sin(t * 9) * .3 : .38;
    const s = lure ? 1.12 + Math.sin(t * 9) * .07 : 1;
    pl.ring.scale.set(s, s, 1);
  }
}

/* ══════════ 模組介面 ══════════ */
export function register(context) {
  kernel = context;
  kernel.bossState = S;
  kernel.bossDynCollider = () => (S.pos && S.state !== "dead" && S.state !== "dying")
    ? { x: S.pos.x, z: S.pos.z, r: 1.9 } : null; // _dyn 碰撞圓（movement 讀取）
  if (!S.pos && kernel.V3 && kernel.BOSS) S.pos = new kernel.V3(kernel.BOSS.arena.x, kernel.BOSS.arena.y, kernel.BOSS.arena.z - 4);
  kernel.updateBoss = updateBoss;
  kernel.bossSwordHit = bossSwordHit;
  kernel.bossDamageIntercept = bossDamageIntercept;
  kernel.bossInteract = bossInteract;
  kernel.bossEnter = bossEnter;
  kernel.bossRetreat = bossRetreat;
  kernel.bossTryDodge = tryDodge;
  kernel.bossSetGuard = setGuard;
}

export async function init(context) {
  kernel = context;
  loadRecords();
  S.pos = new kernel.V3(A().x, A().y, A().z - 4);
  S.hp = kernel.BOSS.maxhp;
  buildArena();
  buildUI();
  rig = kernel.buildBossFlora();
  kernel.scene.add(rig.root);
  rig.root.position.set(S.pos.x, A().y - .55, S.pos.z);
  resetBoss(true);

  addEventListener("keydown", e => {
    const tg = e.target;
    if (tg && (tg.tagName === "INPUT" || tg.tagName === "TEXTAREA" || tg.isContentEditable)) return;
    if (e.code === "KeyF" && !e.repeat) setGuard(true);
    if (e.code === "KeyK" && !e.repeat) tryDodge();
    if (e.code === "KeyR" && !e.repeat) doSwitch();
    if (e.code === "KeyG" && !e.repeat) throwBomb();
    if ((e.code === "KeyJ" || e.code === "Space") && (P().rooted || 0) > 0) struggle();
  });
  addEventListener("keyup", e => { if (e.code === "KeyF") setGuard(false); });
  addEventListener("blur", () => setGuard(false));
  const bindHold = (id, down, up) => {
    const b = kernel.$(id); if (!b) return;
    b.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); down(); b.blur(); });
    if (up) {
      b.addEventListener("pointerup", e => { e.preventDefault(); up(); });
      b.addEventListener("pointercancel", () => up());
      b.addEventListener("pointerleave", () => up());
    }
  };
  bindHold("btnDodge", tryDodge);
  bindHold("btnGuard", () => setGuard(true), () => setGuard(false));

  /* 驗收掛鉤 */
  window.__boss = {
    arenaGrp: arena.grp, rigRoot: rig.root,
    state: () => ({ active: S.active, state: S.state, hp: S.hp, phase: S.phase,
      atk: S.atk, coreT: +S.coreT.toFixed(2), summons: S.summons.length,
      hazards: S.hazards.length, carryBomb: S.carryBomb, records: { ...records },
      pos: [S.pos.x, S.pos.z], playerHp: Math.round(P().hp),
      cine: kernel.bossCine ? kernel.bossCine.mode() : null,
      whirl: !!S.whirl, introRepeat: S.introRepeat }),
    enter: () => bossEnter(),
    retreat: () => bossRetreat(true),
    damage: n => damageBossRaw(n, "TEST"),
    setHp: n => { S.hp = n; updateBar(); checkPhase(); },
    attack: k => { if (S.active) startAttack(k); },
    dodge: tryDodge, guard: setGuard, switch: doSwitch,
    pickBud: () => pickBud(arena.buds.find(b => b.ready) || arena.buds[0]),
    throwBomb, fountain: () => openFountain(arena.fountains[0]),
    bell: () => ringBell(arena.bells[0]),
    breakPillar: () => breakPillar(arena.pillars[0]),
    props: () => ({ buds: arena.buds.map(b => b.ready),
      fountains: arena.fountains.map(f => +f.on.toFixed(1)),
      bells: arena.bells.map(b => +b.cd.toFixed(1)),
      pillars: arena.pillars.map(p => p.alive ? p.hp : 0) }),
  };
}
