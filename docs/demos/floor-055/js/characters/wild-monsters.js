/**
 * 第 55 層 — 野外新怪 rig（2026-12-31 交易/野外擴充）
 * 松林灰狼（wolf rig 換皮）/ 雪原冰元素（遠程）/ 峽谷禿鷹（飛行俯衝）/
 * 精英凍骨將軍（bone rig 放大＋甲片旗幟）。沿用 Part 合併、glowEyes。
 * 動畫由 animateWildMonster 驅動（monsters.js 對 wild- kind 委派）。
 */
let kernel;

function greyWolf() {
  const g = new kernel.THREE.Group(), body = new kernel.THREE.Group();
  body.position.y = 0.92; g.add(body);
  const F = 0x6a7078, W = 0xb8bcc0, D = 0x3c4046;
  const p = new kernel.Part();
  p.cap(F, 0, 0, -0.05, 0.34, 0.72, { rx: Math.PI / 2, sx: 0.88 });
  p.sph(W, 0, -0.1, 0.05, 0.32, { sx: 0.82, sy: 0.8, sz: 1.5 });
  p.sph(F, 0, 0.14, 0.42, 0.36, { sx: 0.95, sy: 0.95, sz: 0.9 });
  for (let i = 0; i < 9; i++) p.cone(D, kernel.rr(-.16, .16), 0.38, 0.5 - i * 0.13, 0.09, 0.3,
    { rx: -0.5, rz: kernel.rr(-.3, .3) });
  body.add(p.mesh(kernel.vcMatFlat));
  const head = new kernel.THREE.Group(); head.position.set(0, 0.22, 0.72); body.add(head);
  const hp = new kernel.Part();
  hp.sph(F, 0, 0.05, 0, 0.21, { sx: 0.85, sy: 0.9, sz: 1.0 });
  hp.box(W, 0, -0.03, 0.26, 0.2, 0.17, 0.34);
  hp.box(0x1c222a, 0, 0.03, 0.44, 0.11, 0.09, 0.08);
  [-1, 1].forEach(s => { hp.cone(F, s * 0.14, 0.3, -0.05, 0.09, 0.3, { rz: -s * 0.24 }); });
  head.add(hp.mesh(kernel.vcMatFlat));
  kernel.glowEyes(head, 0, 0.12, 0.18, 0.1, 0xffb43e, 0.038);
  const legs = [];
  [[-0.2, 0.42], [0.2, 0.42], [-0.2, -0.52], [0.2, -0.52]].forEach(q => {
    const grp = new kernel.THREE.Group(); grp.position.set(q[0], -0.12, q[1]); body.add(grp);
    const lp = new kernel.Part();
    lp.cap(F, 0, -0.22, 0, 0.105, 0.24); lp.cap(W, 0, -0.56, 0, 0.07, 0.24);
    lp.box(D, 0, -0.8, 0.06, 0.13, 0.09, 0.24);
    grp.add(lp.mesh(kernel.vcMatFlat)); legs.push(grp);
  });
  const tail = new kernel.THREE.Group(); tail.position.set(0, 0.16, -0.72); body.add(tail);
  const tp = new kernel.Part();
  tp.cap(F, 0, -0.08, -0.3, 0.1, 0.42, { rx: Math.PI / 2 + 0.5 });
  tail.add(tp.mesh(kernel.vcMatFlat));
  return { g, hips: body, head, legs, tail, kind: "wild-wolf" };
}

function iceElemental() {
  const g = new kernel.THREE.Group(), core = new kernel.THREE.Group();
  core.position.y = 1.7; g.add(core);
  const ICE = 0x9fd4f0, DEEP = 0x3a7ab8, W = 0xeaf6fc;
  const p = new kernel.Part();
  p.sph(DEEP, 0, 0, 0, 0.42, { sy: 1.15 });
  p.sph(W, 0, 0.1, 0.18, 0.3, { sy: 1.1 });
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2;
    p.cone(ICE, Math.cos(a) * 0.5, Math.sin(a * 2) * 0.3, Math.sin(a) * 0.5,
      0.11, 0.85, { rx: Math.sin(a) * 1.1, rz: -Math.cos(a) * 1.1 });
  }
  p.cone(ICE, 0, 0.85, 0, 0.16, 0.9, {});
  p.cone(ICE, 0, -0.8, 0, 0.13, 0.7, { rx: Math.PI });
  core.add(p.mesh());
  kernel.glowEyes(core, 0, 0.18, 0.4, 0.14, 0x6fd4ff, 0.05);
  const shards = [];
  for (let i = 0; i < 5; i++) {
    const s = new kernel.THREE.Mesh(new kernel.THREE.OctahedronGeometry(0.16, 0),
      kernel.std({ color: 0xbfe6fa, emissive: 0x2f7fa8, emissiveIntensity: 1.2, roughness: .1 }));
    s.scale.set(1, 1.8, 1); g.add(s); shards.push(s);
  }
  return { g, hips: core, head: core, legs: [], shards, kind: "wild-elemental" };
}

function canyonVulture() {
  const g = new kernel.THREE.Group(), body = new kernel.THREE.Group();
  body.position.y = 5.2; g.add(body);
  const F = 0x5a4a3a, W = 0xd8cbb8, D = 0x33291e;
  const p = new kernel.Part();
  p.cap(F, 0, 0, 0, 0.3, 0.62, { rx: Math.PI / 2, sx: 0.85 });
  p.sph(W, 0, -0.06, 0.3, 0.24, { sz: 1.2 });
  p.cone(D, 0, 0.02, -0.72, 0.3, 0.62, { rx: -Math.PI / 2 - 0.25, sx: 1.5, sz: 0.35 });
  body.add(p.mesh(kernel.vcMatFlat));
  const head = new kernel.THREE.Group(); head.position.set(0, 0.18, 0.62); body.add(head);
  const hp = new kernel.Part();
  hp.sph(0xc8a888, 0, 0, 0, 0.17, { sy: 0.95 });
  hp.cone(0xe8c268, 0, -0.05, 0.3, 0.09, 0.34, { rx: Math.PI / 2 + 0.35 });
  hp.sph(W, 0, 0.1, -0.06, 0.16, { sy: 0.7 });
  head.add(hp.mesh(kernel.vcMatFlat));
  kernel.glowEyes(head, 0, 0.05, 0.14, 0.09, 0xff5a2e, 0.035);
  const wings = [];
  [-1, 1].forEach(s => {
    const grp = new kernel.THREE.Group(); grp.position.set(s * 0.24, 0.14, 0.05); body.add(grp);
    const wp = new kernel.Part();
    wp.box(F, s * 0.75, 0, -0.05, 1.5, 0.07, 0.62, { ry: s * 0.12 });
    wp.box(D, s * 1.55, 0, -0.22, 0.85, 0.06, 0.5, { ry: s * 0.3 });
    for (let i = 0; i < 4; i++)
      wp.box(D, s * (1.85 + i * 0.1), 0, -0.42 - i * 0.09, 0.42, 0.045, 0.13, { ry: s * (0.5 + i * 0.16) });
    grp.add(wp.mesh(kernel.vcMatFlat)); wings.push(grp);
  });
  return { g, hips: body, head, legs: [], wings, kind: "wild-vulture" };
}

function frozenGeneral() {
  // bone rig 放大換皮：自建甲胄版（不依賴 monsters 內部函數）
  const g = new kernel.THREE.Group(), hips = new kernel.THREE.Group();
  hips.position.y = 1.35; g.add(hips);
  const B = 0xd4dde4, ICE = 0x8fc4de, IRON = 0x46586c, GOLD = 0xb08a3e;
  const t = new kernel.Part();
  t.cyl(B, 0, 0.22, 0, 0.06, 0.07, 0.7);
  for (let i = 0; i < 5; i++) {
    const y = 0.08 + i * 0.14, r = 0.3 - Math.abs(i - 2) * 0.04;
    t.add(new kernel.THREE.TorusGeometry(r, 0.035, 6, 18), B, 0, y, 0, { rx: Math.PI / 2 - 0.16 });
  }
  t.box(IRON, 0, 0.42, 0.16, 0.62, 0.62, 0.14, { rx: 0.08 });          // 胸甲
  t.box(GOLD, 0, 0.42, 0.24, 0.2, 0.2, 0.05, { rz: Math.PI / 4 });      // 徽記
  [-1, 1].forEach(s => {
    t.sph(IRON, s * 0.42, 0.68, 0, 0.24, { sy: 0.75 });                 // 肩甲
    t.cone(ICE, s * 0.42, 0.92, 0, 0.07, 0.42, { rz: -s * 0.35 });
  });
  t.box(0x24303c, 0, -0.2, -0.04, 0.52, 0.44, 0.3);                     // 裙甲
  hips.add(t.mesh());
  const head = new kernel.THREE.Group(); head.position.set(0, 0.82, 0); hips.add(head);
  const hp = new kernel.Part();
  hp.sph(B, 0, 0.2, 0, 0.19, { sx: 0.86, sy: 1.05, sz: 0.95 });
  hp.box(B, 0, 0.02, 0.06, 0.18, 0.12, 0.19);
  hp.sph(IRON, 0, 0.32, -0.03, 0.21, { sx: 0.95, sy: 0.8 });            // 將軍盔
  hp.cone(ICE, 0, 0.62, -0.05, 0.06, 0.5, { rx: -0.25 });
  [-1, 1].forEach(s => hp.cone(ICE, s * 0.18, 0.5, 0, 0.05, 0.4, { rz: -s * 0.5 }));
  head.add(hp.mesh());
  kernel.glowEyes(head, 0, 0.22, 0.17, 0.07, 0xff5a2e, 0.04);
  function limb(x, y, z, upper, lower, claw) {
    const grp = new kernel.THREE.Group(); grp.position.set(x, y, z); hips.add(grp);
    const p = new kernel.Part();
    p.cyl(B, 0, -upper / 2, 0, 0.045, 0.055, upper);
    p.sph(IRON, 0, -upper, 0, 0.09);
    p.cyl(B, 0, -upper - lower / 2 + 0.04, 0.05, 0.04, 0.045, lower, { rx: -0.18 });
    if (claw) for (let i = 0; i < 4; i++)
      p.cyl(B, -0.06 + i * 0.04, -upper - lower - 0.02, 0.16, 0.014, 0.018, 0.19, { rx: 0.5 });
    else p.box(IRON, 0, -upper - lower - 0.02, 0.09, 0.13, 0.08, 0.34);
    grp.add(p.mesh()); return grp;
  }
  const armL = limb(-0.36, 0.66, 0, 0.46, 0.44, true);
  const armR = limb(0.36, 0.66, 0, 0.46, 0.44, true);
  const legL = limb(-0.17, -0.05, 0, 0.58, 0.56, false);
  const legR = limb(0.17, -0.05, 0, 0.58, 0.56, false);
  const sword = kernel.makeSword(0x9fc4d8, 0x39434e, 1.5);
  sword.position.set(0, -0.92, 0.14); sword.rotation.x = 2.4; armR.add(sword);
  const sh = kernel.makeShield(0x39434e, 0xb08a3e);
  sh.position.set(-0.1, -0.8, 0.12); sh.rotation.y = -0.3; armL.add(sh);
  // 背旗
  const fp = new kernel.Part();
  fp.cyl(IRON, 0, 0.75, -0.3, 0.03, 0.03, 1.7);
  fp.box(0xb8252a, 0.34, 1.25, -0.3, 0.68, 0.52, 0.04);
  fp.box(0xf7fbff, 0.34, 1.25, -0.27, 0.16, 0.4, 0.02);
  hips.add(fp.mesh());
  return { g, hips, head, armL, armR, legL, legR, legs: [], kind: "wild-general" };
}

export const WILD_RIGS = {
  "wild-wolf": greyWolf, "wild-elemental": iceElemental,
  "wild-vulture": canyonVulture, "wild-general": frozenGeneral,
};

function animateWildMonster(m, t, dt) {
  const r = m.rig;
  m.phase += m.speed * dt * 3.2;
  const ph = m.phase, walk = kernel.clamp(m.speed / 4, 0, 1), atk = m.atkAnim || 0;
  if (r.kind === "wild-wolf") {
    r.hips.position.y = 0.92 + Math.abs(Math.sin(ph)) * 0.07 * walk;
    r.legs.forEach((l, i) => {
      l.rotation.x = Math.sin(ph + ((i === 0 || i === 3) ? 0 : Math.PI)) * 0.8 * walk; });
    r.head.rotation.x = m.state === "chase" ? 0.18 : 0;
    r.tail.rotation.y = Math.sin(t * 3 + m.x) * 0.25;
  } else if (r.kind === "wild-elemental") {
    r.hips.position.y = 1.7 + Math.sin(t * 1.8 + m.x) * 0.22;
    r.hips.rotation.y = t * 0.7 + m.x;
    (r.shards || []).forEach((s, i) => {
      const a = t * 1.6 + i / 5 * Math.PI * 2;
      s.position.set(m.x + Math.cos(a) * 1.05, 1.7 + Math.sin(t * 2.4 + i) * 0.35,
        m.z + Math.sin(a) * 1.05);
      s.rotation.y = a;
    });
  } else if (r.kind === "wild-vulture") {
    const dive = m.state === "chase" ? 2.6 : 0;
    r.hips.position.y = 5.2 - dive + Math.sin(t * 1.4 + m.z) * 0.4;
    r.hips.rotation.x = m.state === "chase" ? 0.45 : 0.08;
    (r.wings || []).forEach((w, i) => {
      w.rotation.z = (i ? -1 : 1) * (0.12 + Math.sin(t * (m.state === "chase" ? 9 : 4.5) + m.x) * 0.5);
    });
  } else if (r.kind === "wild-general") {
    r.hips.position.y = 1.35 + Math.abs(Math.cos(ph)) * 0.06 * walk;
    r.legL.rotation.x = Math.sin(ph) * 0.6 * walk;
    r.legR.rotation.x = Math.sin(ph + Math.PI) * 0.6 * walk;
    if (atk > 0) {
      const k = 1 - atk;
      r.armR.rotation.x = k < 0.45 ? kernel.lerp(-0.4, -2.7, kernel.smooth(k / 0.45))
        : kernel.lerp(-2.7, 0.8, Math.pow((k - 0.45) / 0.55, 1.6));
    } else r.armR.rotation.x = -0.35 + Math.sin(ph) * 0.3 * walk;
    r.armL.rotation.x = -0.5 + Math.sin(ph + Math.PI) * 0.3 * walk;
  }
  if (m.stagger > 0) r.hips.rotation.x -= m.stagger * 0.4;
  r.g.rotation.y = m.yaw;
}

export function register(context) {
  kernel = context;
  kernel.wildRigs = WILD_RIGS;
  kernel.animateWildMonster = animateWildMonster;
}
export async function init(context) { kernel = context; }
