/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 世界擴充地點（2026-12-15）
 * 職責：瞭望塔（可登高）、釣魚池塘與水渠吊橋、雪原冰湖（滑行場）、
 *       篝火、廣場路燈組、東牆升降台、兵營機關門密室、前景框景與閃爍粒子。
 * 靜態幾何走既有 merged buckets（init 結尾 flushBuckets），動態物件登記到
 * kernel.xPlaces / kernel.xProps 交給 systems/expansion.js 驅動。
 * 依賴：box/cyl/cone/sph/put/solid/deck/flag/bannerPole/pine/crate/barrel/
 *       signTex/makeTex/std/MAT/scene/flushBuckets/texBannerKoB/texBannerRed
 */

let kernel;

function sign(x, y, z, ry, title, sub, w) {
  w = w || 3.6;
  const m = new kernel.THREE.Mesh(new kernel.THREE.PlaneGeometry(w, w * 0.31),
    kernel.std({ map: kernel.signTex(title, sub), roughness: .55 }));
  m.position.set(x, y, z); m.rotation.y = ry; kernel.scene.add(m);
  kernel.box("darkSteel", x - Math.sin(ry) * 0.09, y, z - Math.cos(ry) * 0.09, w + 0.18, w * 0.31 + 0.18, 0.09, { ry });
  return m;
}

/* 水面 shader：漣漪法線擾動 + Fresnel 天空反射感 + 閃爍高光（無外部素材） */
function waterMaterial(deep, shallow) {
  return new kernel.THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: new kernel.THREE.Color(deep) },
      uShallow: { value: new kernel.THREE.Color(shallow) },
      uSky: { value: new kernel.THREE.Color(0xcfe2f2) },
      uNight: { value: 0 },
    },
    vertexShader: `varying vec2 vUv; varying vec3 vWorld;
      void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.0); vWorld=wp.xyz;
        gl_Position=projectionMatrix*viewMatrix*wp; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vWorld;
      uniform float uTime; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSky; uniform float uNight;
      void main(){
        vec2 p=vWorld.xz;
        float w1=sin(p.x*2.1+uTime*1.7)*cos(p.y*1.8-uTime*1.3);
        float w2=sin((p.x+p.y)*3.7-uTime*2.6);
        float ripple=w1*0.5+w2*0.28;
        vec3 viewDir=normalize(cameraPosition-vWorld);
        float fres=pow(1.0-max(viewDir.y,0.0),2.0);
        float r=length(vUv-0.5)*2.0;
        vec3 col=mix(uShallow,uDeep,smoothstep(0.15,1.0,r));
        col=mix(col,uSky,clamp(fres*0.85+ripple*0.10,0.0,0.92));
        float sparkle=smoothstep(0.86,1.0,sin(p.x*14.0+uTime*3.0)*sin(p.y*12.0-uTime*2.4));
        col+=sparkle*0.35*(1.0-uNight*0.6);
        col*=1.0-uNight*0.55;
        gl_FragColor=vec4(col,0.93);
      }`,
  });
}

/* 冰面（Gemini 第二包規格）：底色 #9BD2EE、裂縫 #E6F7FF 線寬減半（0.8）、
   emissiveIntensity 0.05、roughness 0.14、metalness 0.12 的標準材質，
   吃環境光與霧，不再用自發光 shader 壓過雪原光感。 */
function iceMaterial() {
  const tex = kernel.makeTex(512, 512, (g, w, h) => {
    const grad = g.createRadialGradient(256, 256, 40, 256, 256, 300);
    grad.addColorStop(0, "#a8d8f0"); grad.addColorStop(0.7, "#9bd2ee"); grad.addColorStop(1, "#84bcd8");
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(230,247,255,.8)"; g.lineWidth = 0.8;   // #E6F7FF，寬半
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 46; i++) {
      let x = rnd() * w, y = rnd() * h, a = rnd() * 6.28;
      g.beginPath(); g.moveTo(x, y);
      for (let j = 0; j < 7; j++) { a += (rnd() - 0.5) * 1.1; x += Math.cos(a) * 26; y += Math.sin(a) * 26; g.lineTo(x, y); }
      g.stroke();
    }
    g.fillStyle = "rgba(234,242,248,.22)";
    for (let i = 0; i < 260; i++) g.fillRect(rnd() * w, rnd() * h, 3, 2);
  }, false);
  return kernel.std({
    map: tex, color: 0x9bd2ee, emissive: 0x9bd2ee, emissiveIntensity: 0.05,
    roughness: 0.14, metalness: 0.12, transparent: true, opacity: 0.97,
  });
}

/* ---------- 瞭望塔（西南角，登高望遠） ---------- */
function buildWatchtower(P) {
  const cx = -44.5, cz = 29, W = 6.8, H = 11.3; /* fix29 移位擴大：原與雪原裝備店 footprint 重疊穿插 */
  if (kernel.setBucketSuffix) kernel.setBucketSuffix("瞭望塔");
  const fz = cz - W / 2 + 0.25, bz = cz + W / 2 - 0.25, lx = cx - W / 2 + 0.25, rx = cx + W / 2 - 0.25;
  // walls (door gap in north wall fz, x -43.8..-42.2)
  const segs = [
    [(lx + cx - 0.8) / 2, fz, (cx - 0.8) - lx, true], [(cx + 0.8 + rx) / 2, fz, rx - (cx + 0.8), true],
    [cx, bz, W, true], [lx, cz, W - 0.5, false], [rx, cz, W - 0.5, false]];
  segs.forEach(sg => {
    kernel.box("stone", sg[0], 2.2, sg[1], sg[3] ? sg[2] : 0.5, 4.4, sg[3] ? 0.5 : sg[2]);
    kernel.box("steel", sg[0], 7.85, sg[1], sg[3] ? sg[2] : 0.5, 6.9, sg[3] ? 0.5 : sg[2]);
    kernel.solid(sg[0], sg[1], sg[3] ? sg[2] : 0.6, sg[3] ? 0.6 : sg[2], 0, H);
  });
  kernel.box("steel", cx, 7.15, fz, 1.6, 8.3, 0.5);           // lintel over door
  kernel.solid(cx, fz, 1.6, 0.6, 3.0, H);
  kernel.box("darkSteel", cx, 4.55, cz, W + 0.35, 0.34, W + 0.35); // steel band
  if (kernel.setBucketSuffix) kernel.setBucketSuffix(null);
  kernel.box("wood", cx, 0.07, cz, W - 0.6, 0.14, W - 0.6);
  kernel.deck(cx, cz, W - 0.6, W - 0.6, 0.14);
  // corner turrets + caps
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(s => {
    const tx = cx + s[0] * (W / 2 - 0.1), tz = cz + s[1] * (W / 2 - 0.1);
    kernel.cyl("stone", tx, H / 2, tz, 0.62, 0.78, H, 12);
    kernel.cone("roof", tx, H + 0.85, tz, 0.95, 1.7, 12);
    kernel.sph("brass", tx, H + 1.85, tz, 0.13);
  });
  // slit windows (glow at dusk via lampGlow / dark glass)
  [[cx - 1.9, 6.2, fz - 0.28, 0], [cx + 1.9, 8.6, fz - 0.28, 0], [lx - 0.28, 7.4, cz, 1], [rx + 0.28, 5.6, cz + 1.4, 1]]
    .forEach((w, i) => kernel.box(i % 5 < 3 ? "winLit" : "glass", w[0], w[1], w[2], /* 60% 夜間亮燈 */
      w[3] ? 0.1 : 0.55, 1.5, w[3] ? 0.55 : 0.1, { nouv: 1 }));
  // switchback stairs: 3 flights, rise 3.4 each, top platform y=10.2
  const flights = [
    { z: cz + 2.55, x0: cx - 2.75, x1: cx + 2.75, y0: 0.14, y1: 3.54 },
    { z: cz - 2.55, x0: cx + 2.75, x1: cx - 2.75, y0: 3.54, y1: 6.94 },
    { z: cz + 2.55, x0: cx - 2.75, x1: cx + 2.75, y0: 6.94, y1: 10.34 },
  ];
  flights.forEach((f, fi) => {
    const steps = 13;
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const sx = f.x0 + (f.x1 - f.x0) * t, sy = f.y0 + (f.y1 - f.y0) * t;
      kernel.box(fi % 2 ? "darkWood" : "wood", sx, sy - 0.09, f.z, 0.52, 0.18, 1.15);
    }
    kernel.surfaces.push({
      x1: Math.min(f.x0, f.x1) - 0.3, x2: Math.max(f.x0, f.x1) + 0.3,
      z1: f.z - 0.58, z2: f.z + 0.58, axis: "x",
      h0: f.x0 < f.x1 ? f.y0 : f.y1, h1: f.x0 < f.x1 ? f.y1 : f.y0,
    });
    // railing on open side
    const rz = f.z + (fi % 2 ? 0.7 : -0.7);
    kernel.cyl("darkSteel", cx, (f.y0 + f.y1) / 2 + 0.95, rz, 0.045, 0.045, 5.6, 8,
      { rz: Math.PI / 2 - Math.atan2(f.y1 - f.y0, Math.abs(f.x1 - f.x0)) * (f.x0 < f.x1 ? 1 : -1) });
    kernel.solid(cx + (fi % 2 ? -0.2 : 0.2), rz, 3.0, 0.14, f.y0 + 0.2, f.y1 + 1.0); /* 兩端平台通道留缺口 */
  });
  // landings (east y3.54 / west y6.94) + top platform
  kernel.box("wood", rx - 0.55, 3.45, cz, 1.1, 0.18, W - 0.7);
  kernel.deck(rx - 0.55, cz, 1.15, W - 0.7, 3.54);
  kernel.box("wood", lx + 0.55, 6.85, cz, 1.1, 0.18, W - 0.7);
  kernel.deck(lx + 0.55, cz, 1.15, W - 0.7, 6.94);
  kernel.box("wood", cx, 10.25, cz - 0.85, W - 0.6, 0.18, W - 2.3);
  kernel.deck(cx, cz - 0.85, W - 0.6, W - 2.3, 10.34);
  kernel.box("wood", rx - 0.55, 10.25, cz + 2.0, 1.1, 0.18, 1.9);
  kernel.deck(rx - 0.55, cz + 2.0, 1.15, 1.9, 10.34);
  // parapet trim + roof on posts (open viewing deck)
  kernel.box("darkSteel", cx, H + 0.08, cz, W + 0.5, 0.22, W + 0.5);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(s =>
    kernel.cyl("darkWood", cx + s[0] * 2.55, 12.6, cz + s[1] * 2.55, 0.11, 0.14, 2.7, 8));
  kernel.cone("roof", cx, 14.9, cz, 4.6, 2.6, 4, { ry: Math.PI / 4 });
  kernel.cyl("darkSteel", cx, 16.7, cz, 0.05, 0.05, 1.6, 8);
  kernel.sph("brass", cx, 17.6, cz, 0.17);
  kernel.flag(cx, 17.45, cz, 0.5, kernel.texBannerKoB, 1.5, 2.1, 0.8);
  kernel.bannerPole(cx - 2.2, 10.6, fz - 0.55, Math.PI, kernel.texBannerKoB, 0.95);
  kernel.bannerPole(cx + 2.2, 10.6, fz - 0.55, Math.PI, kernel.texBannerRed, 0.95);
  // telescope + brazier + map table on platform
  const tel = new kernel.THREE.Group(); tel.position.set(cx - 1.7, 10.34, cz - 1.9); kernel.scene.add(tel);
  const tube = new kernel.THREE.Mesh(new kernel.THREE.CylinderGeometry(0.13, 0.19, 1.7, 12), kernel.MAT.brass);
  tube.rotation.z = 1.15; tube.rotation.y = -0.5; tube.position.y = 1.25; tube.castShadow = true; tel.add(tube);
  for (let i = 0; i < 3; i++) {
    const leg = new kernel.THREE.Mesh(new kernel.THREE.CylinderGeometry(0.035, 0.035, 1.35, 6), kernel.MAT.darkWood);
    const a = i / 3 * 6.283; leg.position.set(Math.cos(a) * 0.34, 0.6, Math.sin(a) * 0.34);
    leg.rotation.z = Math.cos(a) * 0.42; leg.rotation.x = -Math.sin(a) * 0.42; tel.add(leg);
  }
  kernel.solid(cx - 1.7, cz - 1.9, 0.9, 0.9, 10.3, 12.2);
  kernel.lathe("darkSteel", cx + 1.9, 10.34, cz - 1.8, [[0.34, 0], [0.14, 0.2], [0.1, 0.72], [0.42, 0.92], [0.47, 1.05]], 12);
  if (kernel.registerFlame) kernel.registerFlame(cx + 1.9, 11.35, cz - 1.8, 0.8); /* fix29 火盆火焰 */
  kernel.solid(cx + 1.9, cz - 1.8, 0.85, 0.85, 10.3, 11.8);
  kernel.box("wood", cx + 0.4, 11.05, cz + 0.6, 2.2, 0.12, 1.15);
  kernel.box("cream", cx + 0.4, 11.15, cz + 0.6, 1.85, 0.04, 0.9, { nouv: 1 });
  kernel.solid(cx + 0.4, cz + 0.6, 2.3, 1.25, 10.3, 11.2);
  if (kernel.addFurniture) {
    kernel.addFurniture("item", cx + 0.4, 10.34, cz + 0.6, 0, "瞭望塔地圖桌物品",
      { desc: "地圖上標著雪原、峽谷與巡邏路線，墨跡未乾。" });
    kernel.addFurniture("item", cx - 1.7, 10.34, cz - 1.9, 0, "望遠鏡",
      { desc: "從望遠鏡看出去，西山水晶柱在冷光裡發亮。" });
    kernel.addFurniture("chair", cx + 1.6, 10.34, cz + 1.8, Math.PI, "瞭望塔椅子", { seatY: 0.5 });
    kernel.addFurniture("cabinet", cx - 2.55, 0, cz, Math.PI / 2, "塔底儲藏箱",
      { desc: "箱裡是備用油燈、繩索與乾糧。" });
  }
  kernel.box("wood", cx + 1.6, 10.8, cz + 1.8, 0.52, 0.09, 0.52);
  kernel.box("darkWood", cx + 1.6, 10.56, cz + 1.8, 0.12, 0.44, 0.12);
  // ground floor storage + door
  kernel.crate(cx + 2.35, cz - 0.2, 0.95, 0.2); kernel.barrel(cx - 2.45, cz - 2.35);
  kernel.box("cabinetWood", cx - 2.75, 1.05, cz, 0.5, 2.1, 1.9);
  kernel.solid(cx - 2.75, cz, 0.62, 2.0, 0, 2.15);
  kernel.box("wood", cx + 2.55, 3.54 + 0.46, cz + 1.6, 0.52, 0.09, 0.52); /* 東平台椅 */
  kernel.box("darkWood", cx + 2.55, 3.54 + 0.22, cz + 1.6, 0.12, 0.44, 0.12);
  if (kernel.addFurniture) {
    kernel.addFurniture("chair", cx + 2.55, 3.54, cz + 1.6, -Math.PI / 2, "塔層平台椅", { seatY: 0.5 });
    kernel.addFurniture("item", cx - 2.55, 6.94, cz - 1.6, Math.PI / 2, "塔層油燈架",
      { desc: "油燈架上是備用燈油與火石，夜裡巡塔要用。" });
  }
  kernel.box("darkWood", cx - 2.8, 6.94 + 0.55, cz - 1.6, 0.45, 1.1, 1.4);
  kernel.solid(cx - 2.8, cz - 1.6, 0.55, 1.5, 6.94, 8.1);
  const hinge = new kernel.THREE.Group(); hinge.position.set(cx - 0.78, 0, fz); kernel.scene.add(hinge);
  const leaf = new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(1.56, 2.95, 0.13),
    kernel.std({ map: kernel.texDoor, roughness: .65, metalness: .25 }));
  leaf.position.set(0.78, 1.55, 0); leaf.castShadow = true; hinge.add(leaf);
  const dcol = kernel.solid(cx, fz, 1.66, 0.5, 0, 3.0);
  kernel.xDoors.push({ kind: "swing", pivot: hinge, baseRy: 0, x: cx, z: fz, y: 0, open: 0, target: 0, col: dcol, name: "瞭望塔", swing: -2.75 });
  kernel.xInteriors.push({ name: "瞭望塔", x: cx, z: cz, w: W - 0.6, d: W - 0.6, h: H, doorX: cx, doorZ: fz, floors: 4, loftY: 10.34 });
  sign(cx, 3.9, fz - 0.42, Math.PI, "瞭望塔", "登高望遠 · 標記探索點", 3.4);
  P.tower = { x: cx, z: cz, topY: 10.34, vista: { x: cx - 0.6, y: 10.34, z: cz - 1.4 } };
}

/* ---------- 釣魚池塘 + 水渠吊橋 ---------- */
function buildPond(P) {
  const cx = -26, cz = -13, R = 5.2;
  const bed = new kernel.THREE.Mesh(new kernel.THREE.CircleGeometry(R + 0.5, 36),
    kernel.std({ color: 0x2c3e3a, roughness: 1 }));
  bed.rotation.x = -Math.PI / 2; bed.position.set(cx, 0.04, cz); bed.receiveShadow = true; kernel.scene.add(bed);
  const water = new kernel.THREE.Mesh(new kernel.THREE.CircleGeometry(R, 40), waterMaterial(0x1d4a5e, 0x4d8aa8));
  water.rotation.x = -Math.PI / 2; water.position.set(cx, 0.22, cz); kernel.scene.add(water);
  // stone rim (gap at east deck)
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * 6.283;
    if (Math.abs(kernel.angDiff(a, 0)) < 0.42) continue;
    const rx = cx + Math.cos(a) * (R + 0.35), rz = cz + Math.sin(a) * (R + 0.35);
    kernel.sph(i % 3 ? "stone" : "rock", rx, 0.22, rz, kernel.rr(0.42, 0.66), { sy: 0.62, seg: 10 });
    if (i % 2 === 0) kernel.solid(rx, rz, 1.15, 1.15, 0, 0.75);
  }
  // reeds + lily pads
  for (let i = 0; i < 42; i++) {
    const a = kernel.rnd() * 6.283, rr = R - kernel.rr(0.1, 0.85);
    if (Math.abs(kernel.angDiff(a, 0)) < 0.5) continue;
    const rx = cx + Math.cos(a) * rr, rz = cz + Math.sin(a) * rr, hh = kernel.rr(1.0, 1.7);
    kernel.cyl("pine", rx, hh / 2, rz, 0.022, 0.035, hh, 5);
    if (i % 3 === 0) kernel.cyl("trunk", rx, hh + 0.14, rz, 0.055, 0.055, 0.3, 6);
  }
  for (let i = 0; i < 9; i++) {
    const a = kernel.rnd() * 6.283, rr = kernel.rr(1.2, R - 1.1);
    kernel.cyl("pine", cx + Math.cos(a) * rr, 0.25, cz + Math.sin(a) * rr, kernel.rr(0.3, 0.55), kernel.rr(0.3, 0.55), 0.045, 12);
    if (i % 3 === 0) kernel.sph("red", cx + Math.cos(a) * rr + 0.2, 0.38, cz + Math.sin(a) * rr, 0.11, { sy: 0.8 });
  }
  // fishing deck (east)
  for (let i = 0; i < 7; i++)
    kernel.box("wood", -20.55, 0.34, cz - 1.8 + i * 0.6, 2.5, 0.14, 0.52);
  [[-21.6, cz - 1.9], [-21.6, cz + 1.9], [-19.5, cz - 1.9], [-19.5, cz + 1.9]].forEach(p =>
    kernel.cyl("darkWood", p[0], 0.2, p[1], 0.09, 0.11, 0.75, 8));
  kernel.deck(-20.55, cz, 2.5, 4.1, 0.42);
  kernel.cyl("darkWood", -21.65, 0.95, cz - 1.95, 0.05, 0.06, 1.1, 8);
  kernel.cyl("darkWood", -21.65, 0.95, cz + 1.95, 0.05, 0.06, 1.1, 8);
  kernel.cyl("darkWood", -21.65, 1.48, cz, 0.04, 0.04, 3.95, 8, { rx: Math.PI / 2 });
  kernel.solid(-21.65, cz, 0.3, 4.0, 0.4, 1.6); /* 欄杆在水側，東側入口暢通 */
  kernel.barrel(-19.7, cz + 2.7); kernel.crate(-19.6, cz - 2.8, 0.9, 0.3);
  sign(-19.2, 2.5, cz + 3.1, -0.5, "格朗札姆釣魚池", "拋竿 · 等魚訊 · 收竿", 3.8);
  kernel.cyl("darkWood", -19.2, 1.1, cz + 3.1, 0.07, 0.09, 2.2, 8);
  // koi silhouettes
  const fish = [];
  const fishCols = [0xe8763a, 0xf2e8d8, 0xc23a2e, 0xe8a83e, 0xd8d2c4];
  for (let i = 0; i < 5; i++) {
    const g = new kernel.THREE.Group();
    const body = new kernel.THREE.Mesh(new kernel.THREE.CapsuleGeometry(0.13, 0.42, 4, 10),
      kernel.std({ color: fishCols[i], roughness: .45 }));
    body.rotation.z = Math.PI / 2; body.scale.set(1, 1, 0.55); g.add(body);
    const tail = new kernel.THREE.Mesh(new kernel.THREE.ConeGeometry(0.16, 0.34, 8),
      kernel.std({ color: fishCols[i], roughness: .5, transparent: true, opacity: .85 }));
    tail.rotation.z = Math.PI / 2; tail.scale.z = 0.3; tail.position.x = -0.48; g.add(tail);
    g.position.y = 0.13; kernel.scene.add(g);
    fish.push({ g, tail, r: kernel.rr(1.6, 3.9), sp: kernel.rr(0.14, 0.3) * (i % 2 ? 1 : -1), ph: kernel.rnd() * 6.28 });
  }
  // outflow channel south + drawbridge
  const chWater = new kernel.THREE.Mesh(new kernel.THREE.PlaneGeometry(2.3, 7.2), waterMaterial(0x1d4a5e, 0x4d8aa8));
  chWater.rotation.x = -Math.PI / 2; chWater.position.set(cx, 0.16, -4.6); kernel.scene.add(chWater);
  [-1.35, 1.35].forEach(o => {
    kernel.box("stone", cx + o, 0.3, -4.6, 0.55, 0.62, 7.4);
    kernel.solid(cx + o, -4.6, 0.65, 7.4, 0, 0.7);
  });
  kernel.solid(cx, -6.9, 2.2, 2.6, 0, 0.55);   // ditch blockers (bridge span exempt)
  kernel.solid(cx, -2.3, 2.2, 2.4, 0, 0.55);
  const bridgePivot = new kernel.THREE.Group();
  bridgePivot.position.set(cx - 1.45, 0.55, -4.6); kernel.scene.add(bridgePivot);
  for (let i = 0; i < 5; i++) {
    const plank = new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(2.9, 0.13, 0.42), kernel.MAT.wood);
    plank.position.set(1.45, 0, -0.95 + i * 0.48); plank.castShadow = true; plank.receiveShadow = true;
    bridgePivot.add(plank);
  }
  [-1.05, 1.05].forEach(zo => {
    const rail = new kernel.THREE.Mesh(new kernel.THREE.CylinderGeometry(0.04, 0.04, 2.9, 8), kernel.MAT.darkSteel);
    rail.rotation.z = Math.PI / 2; rail.position.set(1.45, 0.62, zo); bridgePivot.add(rail);
  });
  const bridgeDeck = { x1: cx - 1.5, x2: cx + 1.5, z1: -5.75, z2: -3.45, h: 0.62 };
  kernel.surfaces.push(bridgeDeck);
  // lever post
  kernel.box("stone", cx + 2.3, 0.45, -3.2, 0.8, 0.9, 0.8);
  const leverArm = new kernel.THREE.Mesh(new kernel.THREE.CylinderGeometry(0.045, 0.045, 1.15, 8), kernel.MAT.darkSteel);
  leverArm.position.set(cx + 2.3, 1.25, -3.2); leverArm.rotation.z = -0.6; kernel.scene.add(leverArm);
  kernel.sph("red", cx + 2.62, 1.72, -3.2, 0.11);
  kernel.solid(cx + 2.3, -3.2, 0.9, 0.9, 0, 1.1);
  // foreground framing: pines + steel arch + banner
  kernel.pine(-32.5, -19.5, 1.85, true); kernel.pine(-19.8, -19.8, 1.5, false);
  kernel.pine(-33, -6.5, 1.35, false);
  [-2.1, 2.1].forEach(o => {
    kernel.cyl("darkSteel", -18.6, 2.4, cz + o, 0.11, 0.15, 4.8, 10);
    kernel.sph("brass", -18.6, 4.95, cz + o, 0.17);
    kernel.solid(-18.6, cz + o, 0.5, 0.5, 0, 4.8);
  });
  kernel.cyl("darkSteel", -18.6, 4.72, cz, 0.09, 0.09, 4.5, 10, { rx: Math.PI / 2 });
  kernel.flag(-18.6, 4.66, cz - 1.15, Math.PI / 2, kernel.texBannerRed, 1.15, 1.7, 1.4);
  kernel.flag(-18.6, 4.66, cz + 1.15, Math.PI / 2, kernel.texBannerKoB, 1.15, 1.7, 2.6);
  P.pond = { x: cx, z: cz, r: R, water, fish, spot: { x: -20.7, y: 0.42, z: cz } };
  P.drawbridge = { pivot: bridgePivot, deck: bridgeDeck, lever: { x: cx + 2.3, z: -3.2 }, open: 1, target: 1 };
}

/* ---------- 雪原冰湖（滑行 + 冰晶） ---------- */
function buildIceLake(P) {
  const cx = -68, cz = 27, rx = 15, rz = 9;
  /* 不規則湖緣：外圈頂點依角度確定性噪聲縮放，打破正圓/正橢圓 */
  const iceGeo = new kernel.THREE.CircleGeometry(1, 72);
  {
    const pos = iceGeo.attributes.position;
    for (let i = 1; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), a = Math.atan2(y, x);
      const k = 1 + Math.sin(a * 3 + 1.3) * 0.055 + Math.sin(a * 7 + 4.1) * 0.04 + Math.sin(a * 13) * 0.022;
      pos.setXY(i, x * k, y * k);
    }
    iceGeo.computeVertexNormals();
  }
  const ice = new kernel.THREE.Mesh(iceGeo, iceMaterial());
  ice.rotation.x = -Math.PI / 2; ice.scale.set(rx, rz, 1); ice.position.set(cx, 0.14, cz);
  ice.receiveShadow = true; kernel.scene.add(ice);
  // 邊緣不規則積雪 #EAF2F8 rough .90：大小/角度抖動、部分壓上冰面破圓
  for (let i = 0; i < 42; i++) {
    const a = i / 42 * 6.283 + Math.sin(i * 12.9898) * 0.09;
    const edge = 1 + Math.sin(a * 3 + 1.3) * 0.055 + Math.sin(a * 7 + 4.1) * 0.04;
    const px = cx + Math.cos(a) * (rx * edge + kernel.rr(-0.7, 1.7));
    const pz = cz + Math.sin(a) * (rz * edge + kernel.rr(-0.6, 1.5));
    kernel.sph("snowEdge", px, -kernel.rr(0.45, 1.15), pz, kernel.rr(1.3, 3.4), { sy: kernel.rr(0.22, 0.38), seg: 12 });
  }
  [[-55.5, 33.5, 1.5], [-80, 17.5, 1.9], [-58, 18.5, 1.1]].forEach(p => kernel.crystalCluster(p[0], p[1], p[2], 6));
  kernel.pine(-54.5, 20.5, 1.7, true); kernel.pine(-82, 35, 1.9, true); kernel.pine(-60, 38.5, 1.45, true);
  sign(-52.6, 2.6, 23.4, -1.05, "凍結之湖", "冰面滑行 · 收集冰晶", 3.8);
  kernel.cyl("darkWood", -52.6, 1.15, 23.4, 0.08, 0.1, 2.3, 8);
  kernel.flag(-53.6, 4.3, 22.2, -0.8, kernel.texBannerKoB, 1.2, 1.8, 0.4);
  kernel.cyl("darkSteel", -53.6, 2.15, 22.2, 0.06, 0.09, 4.3, 8);
  kernel.solid(-53.6, 22.2, 0.45, 0.45, 0, 4.3);
  P.lake = { x: cx, z: cz, rx, rz, ice, sign: { x: -52.6, z: 23.4 } };
}

/* ---------- 篝火（雪原路邊，可點燃/熄滅、回復） ---------- */
function buildCampfire(P) {
  const cx = -55, cz = 14.5;
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * 6.283;
    kernel.sph("stone", cx + Math.cos(a) * 0.85, 0.18, cz + Math.sin(a) * 0.85, 0.3, { sy: 0.7, seg: 9 });
  }
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * 6.283;
    kernel.cyl("trunk", cx + Math.cos(a) * 0.3, 0.22, cz + Math.sin(a) * 0.3, 0.09, 0.11, 1.05, 7,
      { rx: Math.PI / 2.4, ry: a });
  }
  kernel.solid(cx, cz, 1.7, 1.7, 0, 0.8);
  /* fix29 篝火改 shader 火焰+餘燼（原三黃錐）；flames 保留錨點相容 expansion 開關 */
  const flames = new kernel.THREE.Group(); flames.position.set(cx, 0.25, cz); kernel.scene.add(flames);
  const flameId = kernel.registerFlame ? kernel.registerFlame(cx, 0.3, cz, 1.45) : -1;
  flames.userData.flameId = flameId;
  const light = new kernel.THREE.PointLight(0xff8a30, 0, 17, 1.8);
  light.position.set(cx, 1.6, cz); kernel.scene.add(light);
  [[-1.7, 0.7, 0.5], [1.6, -0.8, -0.4], [0.3, 1.9, 1.57]].forEach(p => {
    kernel.cyl("trunk", cx + p[0], 0.3, cz + p[1], 0.26, 0.29, 2.1, 10, { rz: Math.PI / 2, ry: p[2] });
    kernel.solid(cx + p[0], cz + p[1], 1.9, 0.7, 0, 0.65);
  });
  kernel.crate(cx + 2.3, cz + 1.6, 0.95, 0.3); kernel.barrel(cx - 2.4, cz - 1.2);
  P.campfire = { x: cx, z: cz, flames, light, on: true };
}

/* ---------- 廣場路燈組（可開關）+ 東牆升降台 + 兵營密室 ---------- */
function buildControllables(P) {
  const glowMat = kernel.std({ color: 0xffd9a0, emissive: 0xffa63e, emissiveIntensity: 2.2, roughness: .4 });
  const lamps = [];
  [[-16, 4], [16, 4], [-16, 17], [16, 17]].forEach(p => {
    /* fix29 與 lampPost 同一設計/高度（可開關版：燈罩獨立 mesh） */
    const h = 4.6;
    kernel.lathe("darkSteel", p[0], 0, p[1], [[0.34, 0], [0.3, 0.14], [0.13, 0.3], [0.1, 0.7], [0.16, 0.85], [0.09, 1.0]], 12);
    kernel.cyl("darkSteel", p[0], h / 2 + 0.4, p[1], 0.055, 0.085, h - 0.6, 10);
    kernel.torus("brass", p[0], h - 0.55, p[1], 0.16, 0.035, { rx: Math.PI / 2 });
    kernel.box("darkSteel", p[0], h + 0.32, p[1], 0.52, 0.08, 0.52);
    kernel.cone("darkSteel", p[0], h + 0.62, p[1], 0.46, 0.5, 4, { ry: Math.PI / 4 });
    kernel.sph("brass", p[0], h + 0.95, p[1], 0.08);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(sd =>
      kernel.box("darkSteel", p[0] + sd[0] * 0.21, h, p[1] + sd[1] * 0.21, 0.05, 0.66, 0.05));
    kernel.box("darkSteel", p[0], h - 0.34, p[1], 0.48, 0.07, 0.48);
    const bulb = new kernel.THREE.Mesh(new kernel.THREE.SphereGeometry(0.21, 12, 9), glowMat);
    bulb.position.set(p[0], h, p[1]); bulb.scale.y = 1.35; kernel.scene.add(bulb);
    kernel.solid(p[0], p[1], 0.55, 0.55, 0, 4);
    lamps.push(bulb);
  });
  const lampLight = new kernel.THREE.PointLight(0xffb45e, 0, 34, 1.7);
  lampLight.position.set(0, 5.4, 10.5); kernel.scene.add(lampLight);
  kernel.box("stone", 3.4, 0.45, 12.6, 0.8, 0.9, 0.8);
  kernel.sph("brass", 3.4, 1.28, 12.6, 0.16);
  kernel.solid(3.4, 12.6, 0.9, 0.9, 0, 1.2);
  sign(3.4, 2.15, 12.6, 0.35, "廣場路燈", "絞盤開關", 2.5);
  P.lamps = { bulbs: lamps, glowMat, light: lampLight, on: true, lever: { x: 3.4, z: 12.6 } };

  // lift at east wall inner face -> wall walk (y 6.6)
  const lx = 45.2, lz = -2;
  [-1.35, 1.35].forEach(o => {
    kernel.box("darkSteel", lx, 4.4, lz + o, 0.34, 8.8, 0.34);
    kernel.solid(lx, lz + o, 0.45, 0.45, 0, 8.8);
    kernel.sph("brass", lx, 8.95, lz + o, 0.17);
  });
  kernel.box("darkSteel", lx, 8.85, lz, 0.4, 0.36, 3.1);
  kernel.cyl("darkSteel", lx, 8.55, lz, 0.3, 0.3, 0.5, 12, { rx: Math.PI / 2 });
  const plat = new kernel.THREE.Group(); plat.position.set(lx, 0.12, lz); kernel.scene.add(plat);
  const deckMesh = new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(2.5, 0.22, 2.6), kernel.MAT.wood);
  deckMesh.castShadow = true; deckMesh.receiveShadow = true; plat.add(deckMesh);
  [-1.22, 1.22].forEach(zo => {
    const rail = new kernel.THREE.Mesh(new kernel.THREE.CylinderGeometry(0.04, 0.04, 2.5, 8), kernel.MAT.darkSteel);
    rail.rotation.z = Math.PI / 2; rail.position.set(0, 0.95, zo); plat.add(rail);
    [-1.15, 1.15].forEach(xo => {
      const post = new kernel.THREE.Mesh(new kernel.THREE.CylinderGeometry(0.04, 0.04, 0.95, 8), kernel.MAT.darkSteel);
      post.position.set(xo, 0.5, zo); plat.add(post);
    });
  });
  const liftDeck = { x1: lx - 1.3, x2: lx + 1.3, z1: lz - 1.35, z2: lz + 1.35, h: 0.24 };
  kernel.surfaces.push(liftDeck);
  sign(lx - 1.9, 2.5, lz + 2.2, -Math.PI / 2 + 0.4, "東牆升降台", "上城牆巡邏道", 3.2);
  kernel.cyl("darkWood", lx - 1.9, 1.1, lz + 2.2, 0.07, 0.09, 2.2, 8);
  /* 頂站落台：升降台原在城門缺口段，頂端無處可去；補 L 形落台接東牆巡邏道，
     台面與牆道同高 6.6（topY 6.36 + deck 0.24）。 */
  kernel.box("stone", 45.2, 6.42, -5.1, 2.6, 0.36, 4.6);
  kernel.deck(45.2, -5.1, 2.6, 4.6, 6.6);
  kernel.box("stone", 46.1, 6.42, -7.2, 4.4, 0.36, 2.4);
  kernel.deck(46.1, -7.2, 4.4, 2.4, 6.6);
  [[44.1,-6.9],[44.1,-3.4],[47.9,-8.0]].forEach(p => {
    kernel.box("stone", p[0], 2.9, p[1], 0.85, 5.8, 0.85);
    kernel.solid(p[0], p[1], 0.95, 0.95, 0, 5.8);});
  kernel.box("darkSteel", 44.05, 7.1, -5.1, 0.12, 0.1, 4.4); /* 落台西緣欄杆 */
  kernel.solid(44.05, -5.1, 0.3, 4.4, 6.6, 7.55);
  sign(lx - 1.9, 8.3, lz - 4.6, -Math.PI / 2 + 0.4, "東牆升降台", "頂站 · 城牆巡邏道", 3.2);
  P.lift = { x: lx, z: lz, plat, deck: liftDeck, y: 0.12, targetY: 0.12, topY: 6.36, moving: false };

  // barracks secret vault annex：兵營北牆與城牆內面（z=-34.4）之間只有 1.6m，
  // 原 2.9m 深密室大半埋進城牆碰撞體、寶箱拿不到；改寬 4.6m × 深 1.4m 的牆內密櫃。
  const vx = 38.45, vz = -33.55; /* fix29b 兵營東擴，密櫃對齊新機關門 */
  kernel.box("stone", vx - 2.3, 1.7, vz, 0.4, 3.4, 1.5);
  kernel.box("stone", vx + 2.3, 1.7, vz, 0.4, 3.4, 1.5);
  kernel.box("stone", vx, 1.7, vz - 0.7, 5.0, 3.4, 0.4);
  kernel.box("darkSteel", vx, 3.55, vz, 5.2, 0.32, 1.9);
  kernel.box("wood", vx, 0.07, vz, 4.5, 0.14, 1.4);
  kernel.deck(vx, vz, 4.5, 1.4, 0.14);
  kernel.solid(vx - 2.3, vz, 0.55, 1.6, 0, 3.7);
  kernel.solid(vx + 2.3, vz, 0.55, 1.6, 0, 3.7);
  kernel.solid(vx, vz - 0.7, 5.1, 0.55, 0, 3.7);
  kernel.sph("lampGlow", vx, 2.7, vz, 0.2, { sy: 1.25 });
  kernel.xInteriors.push({ name: "兵營密室", x: vx, z: vz, w: 4.5, d: 1.4, h: 3.4, doorX: 38.45, doorZ: -32.82, floors: 1 });
  P.vault = { x: vx, z: vz };
}

/* 閃爍粒子（池塘/冰湖/塔頂光塵） */
function buildSparkles(P) {
  const N = 340, pos = new Float32Array(N * 3);
  const centers = [[-26, -13, 7], [-68, 27, 16], [-44.5, 29, 6.5]];
  for (let i = 0; i < N; i++) {
    const c = centers[i % 3], a = kernel.rnd() * 6.283, r = Math.sqrt(kernel.rnd()) * c[2];
    pos[i * 3] = c[0] + Math.cos(a) * r;
    pos[i * 3 + 1] = kernel.rr(0.4, i % 3 === 2 ? 13 : 3.2);
    pos[i * 3 + 2] = c[1] + Math.sin(a) * r * 0.75;
  }
  const geo = new kernel.THREE.BufferGeometry();
  geo.setAttribute("position", new kernel.THREE.BufferAttribute(pos, 3));
  const mat = new kernel.THREE.PointsMaterial({
    color: 0xbfe6fa, size: 0.14, transparent: true, opacity: 0.75,
    depthWrite: false, blending: kernel.THREE.AdditiveBlending, sizeAttenuation: true,
  });
  const pts = new kernel.THREE.Points(geo, mat);
  pts.frustumCulled = false; kernel.scene.add(pts);
  P.sparkles = { pts, mat };
}

export function register(context) {
  kernel = context;
  kernel.xDoors = kernel.xDoors || [];
  kernel.xInteriors = kernel.xInteriors || [];
  kernel.xPlaces = {};
  kernel.xProps = kernel.xProps || {};
}

export async function init(context) {
  kernel = context;
  const P = kernel.xPlaces;
  buildWatchtower(P);
  buildPond(P);
  buildIceLake(P);
  buildCampfire(P);
  buildControllables(P);
  buildSparkles(P);
  kernel.flushBuckets();   // 合併本模組靜態幾何（依材質，守 Draw Calls）
}
