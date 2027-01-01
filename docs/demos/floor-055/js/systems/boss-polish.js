/**
 * 第 55 層 鋼鐵要塞格朗札姆 — Boss 演出與視覺打磨（2026-12-23）
 * 職責：進場運鏡（可跳過/重打縮短）、擊殺慢動作運鏡、死亡結算畫面、
 * 裝甲破損累積（掉甲片/裂紋熔光）、命中 flinch、階段氣場與地面熔裂、
 * 機關狀態光、競技場看台觀眾/旗幟/熔渣柱/鍛爐餘燼增益點、全場熔雨池。
 * 邊界：只做演出與視覺，戰鬥判定/數值在 systems/boss.js + config.js；
 * 音效只呼叫既有 kernel.sfx 介面，不改 audio.js。
 * 依賴（kernel 共享）：THREE, V3, scene, player, camera, std, Part, solid,
 *   mergeStatic, burst, sfx, clamp, lerp, rr, MAT
 * 匯出（kernel 共享）：bossPolish, bossTimeScale
 */
import { BOSS_CFG as C } from "../config.js";

let kernel;
const A = C.arena;
const S = {
  mode: null,            // intro | kill | null
  t: 0, dur: 0, repeat: false, boss: null, roared: false,
  camFrom: null, letterbox: null, skipHint: null, deathEl: null, deathTimer: null,
  rig: null, plates: [], cracks: [], flinchT: 0, flinchDir: 1, flinchAmt: 0,
  shards: [], aura: null, auraT: 0, groundCracks: [], crackStage: 0,
  audience: null, audienceHeads: null, audienceBase: [], cheerT: 0,
  slag: [], buff: null, rainPool: [], statusLights: [],
};
const clamp01 = v => Math.max(0, Math.min(1, v));
const smooth = v => { v = clamp01(v); return v * v * (3 - 2 * v); };
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/* ================= 演出 UI（黑邊/跳過提示/死亡結算） ================= */
function buildOverlay() {
  const root = document.createElement("div");
  root.id = "bossPolishUI";
  root.innerHTML = `
    <div class="bp-bar bp-top"></div><div class="bp-bar bp-bottom"></div>
    <div id="bpSkip">任意鍵 / 點擊　跳過演出</div>
    <div id="bossDeath">
      <div class="bd-big">死　亡</div>
      <div class="bd-rule"></div>
      <div class="bd-sub" id="bdSub">出征登記未銷名</div>
      <div class="bd-detail" id="bdDetail"></div>
      <div class="bd-hint">妮雅把你的名字圈了起來——帶齊回復結晶，再來銷名。</div>
    </div>`;
  document.body.appendChild(root);
  S.letterbox = root.querySelectorAll(".bp-bar");
  S.skipHint = root.querySelector("#bpSkip");
  S.deathEl = root.querySelector("#bossDeath");
}
function setLetterbox(on) {
  S.letterbox.forEach(el => el.classList.toggle("on", !!on));
  S.skipHint.classList.toggle("on", !!on);
}
function lockControl(on) {
  if (on) { if (!kernel.panelOpen) kernel.panelOpen = "bossCinematic"; }
  else if (kernel.panelOpen === "bossCinematic") kernel.panelOpen = null;
}
function releaseCamera() {
  if (kernel.xCamOverride && kernel.xCamOverride.bossPolish) kernel.xCamOverride = null;
  lockControl(false); setLetterbox(false);
}

/* ================= 進場 / 擊殺運鏡 ================= */
function introKeys(repeat, b) {
  /* 低角仰望：鏡頭貼近地面（+1.7~2.4m）看向胸口/頭部（+4.3m），
     全程在競技場內西南象限推進，避開西門柱體，Boss 佔畫面更大 */
  const look = [b.x, A.y + 4.3, b.z];
  const end = [b.x - 7.2, A.y + 1.7, b.z + 3.0];
  if (repeat) return {
    pos: [[A.x - 8, A.y + 2.4, A.z - 10], [b.x - 9.5, A.y + 1.9, b.z - 4.5], end],
    look: [look, look, [b.x, A.y + 4.0, b.z]],
  };
  return {
    pos: [[A.x - 13, A.y + 2.3, A.z - 12.5], [A.x - 3.5, A.y + 2.0, A.z - 10.5],
          [b.x - 9.5, A.y + 1.9, b.z - 4.5], end],
    look: [look, look, look, [b.x, A.y + 4.0, b.z]],
  };
}
function pathAt(keys, p) {
  const n = keys.length - 1, f = clamp01(p) * n, i = Math.min(n - 1, Math.floor(f));
  return lerp3(keys[i], keys[i + 1], smooth(f - i));
}
function startIntro(boss, repeat) {
  S.mode = "intro"; S.repeat = !!repeat; S.boss = boss; S.roared = false;
  S.dur = repeat ? C.presentation.introRepeat : C.presentation.introFirst;
  S.t = S.dur;
  lockControl(true); setLetterbox(true);
  return S.dur;
}
function startKill(boss) {
  S.mode = "kill"; S.boss = boss;
  S.dur = C.presentation.killCamTime; S.t = S.dur;
  const cp = kernel.camera.position;
  S.camFrom = [cp.x, cp.y, cp.z];
  if (Math.hypot(cp.x - boss.x, cp.y - A.y, cp.z - boss.z) > 28) {
    const pp = kernel.player.pos;   // 相機異常遠（傳送/截圖）時以玩家位置起鏡
    S.camFrom = [pp.x, A.y + 4.2, pp.z];
  }
  kernel.bossTimeScale = C.presentation.killSlowScale;
  lockControl(true); setLetterbox(true);
  /* 熔火粒子爆發（池化 burst） */
  for (let i = 0; i < 3; i++)
    kernel.burst(boss.x, A.y + 2.2 + i * 1.7, boss.z, 70, i ? 0xff8a30 : 0xffd24d, 8.5, 5);
}
function skipCinematic() {
  if (!S.mode) return false;
  S.t = Math.min(S.t, 0.3);
  return true;
}
function finishCinematic() {
  S.mode = null; S.t = 0;
  kernel.bossTimeScale = 1;
  releaseCamera();
}
function updateCinematic(rawDt) {
  if (!S.mode) return;
  if (!kernel.panelOpen) lockControl(true); // E/ESC 誤解鎖時重鎖，跳過走專屬輸入
  S.t -= rawDt;
  const p = clamp01(1 - Math.max(0, S.t) / S.dur);
  const b = S.boss;
  if (S.mode === "intro") {
    const keys = introKeys(S.repeat, b);
    kernel.xCamOverride = { pos: pathAt(keys.pos, smooth(p)), look: pathAt(keys.look, p), bossPolish: true };
    if (!S.roared && p > 0.62) { S.roared = true; kernel.sfx("roar"); kernel.shake = Math.max(kernel.shake, 0.55); }
  } else if (S.mode === "kill") {
    const end = [b.x - 7.6, A.y + 3.1, b.z + 5.2];
    kernel.xCamOverride = {
      pos: lerp3(S.camFrom, end, smooth(Math.min(1, p * 1.25))),
      look: [b.x, A.y + 3.4, b.z], bossPolish: true,
    };
    /* 慢動作回復：killSlowTime 後線性回到 1 */
    const elapsed = S.dur - Math.max(0, S.t);
    const k = clamp01((elapsed - C.presentation.killSlowTime) /
      Math.max(0.1, S.dur - C.presentation.killSlowTime));
    kernel.bossTimeScale = lerp(C.presentation.killSlowScale, 1, smooth(k));
  }
  if (S.t <= 0) finishCinematic();
}

/* ================= 死亡結算畫面 ================= */
function showDeath(barsRemaining) {
  const sub = S.deathEl.querySelector("#bdSub");
  const detail = S.deathEl.querySelector("#bdDetail");
  sub.textContent = "裂谷鑄鐵君主・巴爾幹　討伐失敗";
  detail.textContent = barsRemaining > 0
    ? `君主還剩 ${barsRemaining} 條血 · 出征登記未銷名` : "出征登記未銷名";
  S.deathEl.classList.add("on");
  clearTimeout(S.deathTimer);
  S.deathTimer = setTimeout(() => S.deathEl.classList.remove("on"), 3400);
}
function hideDeath() { S.deathEl.classList.remove("on"); clearTimeout(S.deathTimer); }

/* ================= 裝甲破損 / 裂紋 / flinch ================= */
function plateMesh(w, h, d, color) {
  const p = new kernel.Part();
  p.add(new kernel.THREE.RoundedBoxGeometry(w, h, d, 2, 0.07), color, 0, 0, 0);
  p.box(0xa8823e, 0, h * 0.32, d * 0.52, w * 0.92, 0.09, 0.05);
  p.box(0xa8823e, 0, -h * 0.32, d * 0.52, w * 0.92, 0.09, 0.05);
  const m = p.mesh(kernel.std({ vertexColors: true, roughness: 0.42, metalness: 0.85 }));
  return m;
}
function crackMesh(len, seed) {
  const p = new kernel.Part();
  let cx = 0, cy = 0;
  for (let i = 0; i < 6; i++) {
    const seg = len / 6, dx = Math.sin(seed + i * 2.3) * 0.14;
    p.box(0xff8a30, cx + dx / 2, cy - seg / 2, 0, 0.07, seg * 1.2, 0.04,
      { rz: Math.atan2(dx, seg) });
    if (i % 2 === 1) p.box(0xffb45e, cx + 0.16, cy - seg * 0.4, 0, 0.3, 0.045, 0.04, { rz: 0.7 });
    cx += dx; cy -= seg;
  }
  const m = p.mesh(kernel.std({ vertexColors: true, color: 0x2a1408,
    emissive: 0xff6a1e, emissiveIntensity: 2.4, roughness: 0.5 }));
  m.castShadow = false;
  return m;
}
function attachRig(rig) {
  S.rig = rig;
  /* 可掉落甲片：胸甲左右/肩甲/腿甲，破條依序脫落 */
  const defs = [
    { parent: rig.torso, pos: [-1.05, 1.15, 0.98], rot: [0.1, 0.35, 0.08], size: [0.95, 1.25, 0.18] },
    { parent: rig.torso, pos: [1.05, 1.15, 0.98], rot: [0.1, -0.35, -0.08], size: [0.95, 1.25, 0.18] },
    { parent: rig.armL.sh, pos: [-0.55, 0.55, 0.35], rot: [0, 0.4, 0.3], size: [0.8, 0.7, 0.16] },
    { parent: rig.armR.sh, pos: [0.55, 0.55, 0.35], rot: [0, -0.4, -0.3], size: [0.8, 0.7, 0.16] },
    { parent: rig.legL.hip, pos: [0, -0.55, 0.58], rot: [0.08, 0, 0], size: [0.72, 0.95, 0.16] },
    { parent: rig.legR.hip, pos: [0, -0.55, 0.58], rot: [0.08, 0, 0], size: [0.72, 0.95, 0.16] },
  ];
  S.plates = defs.map((d, i) => {
    const m = plateMesh(d.size[0], d.size[1], d.size[2], i % 2 ? 0x626a72 : 0x4c5258);
    m.position.set(...d.pos); m.rotation.set(...d.rot);
    d.parent.add(m);
    return { m, dropped: false };
  });
  /* 裂紋熔光層：破條逐段顯現、階段加深（emissive 強度） */
  const crackDefs = [
    { parent: rig.torso, pos: [-0.7, 2.2, 1.0], ry: 0.3, len: 1.5 },
    { parent: rig.torso, pos: [0.85, 1.9, 0.95], ry: -0.3, len: 1.3 },
    { parent: rig.torso, pos: [0, 0.75, 1.02], ry: 0, len: 0.9 },
    { parent: rig.armR.fore, pos: [0.3, -0.2, 0.58], ry: 0.4, len: 0.85 },
    { parent: rig.armL.fore, pos: [-0.3, -0.2, 0.58], ry: -0.4, len: 0.85 },
    { parent: rig.head, pos: [0.28, 0.75, 0.42], ry: 0.2, len: 0.55 },
  ];
  S.cracks = crackDefs.map((d, i) => {
    const m = crackMesh(d.len, 1.7 + i * 2.9);
    m.position.set(...d.pos); m.rotation.y = d.ry; m.visible = false;
    d.parent.add(m);
    return m;
  });
  /* 甲片碎片池（掉甲/破條時噴出，池化不新增） */
  const geo = new kernel.THREE.TetrahedronGeometry(0.22);
  const mat = kernel.std({ color: 0x626a72, roughness: 0.45, metalness: 0.85,
    emissive: 0xff6a1e, emissiveIntensity: 0.35 });
  for (let i = 0; i < 28; i++) {
    const m = new kernel.THREE.Mesh(geo, mat);
    m.visible = false; kernel.scene.add(m);
    S.shards.push({ m, v: new kernel.V3(), life: 0, spin: new kernel.V3() });
  }
  /* 階段氣場：加色圓柱殼，轉換時擴散淡出 */
  S.aura = new kernel.THREE.Mesh(
    new kernel.THREE.CylinderGeometry(1, 1.25, 7.5, 28, 1, true),
    new kernel.THREE.MeshBasicMaterial({ color: 0xff7a26, transparent: true, opacity: 0,
      blending: kernel.THREE.AdditiveBlending, depthWrite: false, side: kernel.THREE.DoubleSide }));
  S.aura.visible = false; kernel.scene.add(S.aura);
}
function spawnShards(x, y, z, n, color) {
  let done = 0;
  for (const s of S.shards) {
    if (s.life > 0) continue;
    s.life = kernel.rr(0.8, 1.5);
    s.m.visible = true;
    s.m.position.set(x + kernel.rr(-0.8, 0.8), y + kernel.rr(-0.8, 0.8), z + kernel.rr(-0.8, 0.8));
    const a = kernel.rr(0, Math.PI * 2), sp = kernel.rr(2.5, 6.5);
    s.v.set(Math.cos(a) * sp, kernel.rr(2, 5.5), Math.sin(a) * sp);
    s.spin.set(kernel.rr(-8, 8), kernel.rr(-8, 8), kernel.rr(-8, 8));
    s.m.scale.setScalar(kernel.rr(0.7, 1.8));
    if (++done >= n) break;
  }
  kernel.burst(x, y, z, 36, color || 0xffa63e, 6.5, 3.5);
}
function onHit(x, y, z, crit, fromYaw, bossYaw) {
  /* 命中點粒子（實際命中位置）+ 方向 flinch */
  kernel.burst(x, y, z, crit ? 30 : 16, crit ? 0xffd24d : 0xffa63e, 5.2, 2.6);
  spawnShards(x, y, z, crit ? 5 : 2);
  S.flinchT = 0.22;
  S.flinchAmt = crit ? 0.085 : 0.045;
  S.flinchDir = Math.sin((fromYaw || 0) - (bossYaw || 0)) >= 0 ? 1 : -1;
}
function onBarBroken(barsLeft, boss) {
  const broken = C.bars - barsLeft;              // 1..6
  const plate = S.plates[broken - 1];
  if (plate && !plate.dropped) {
    plate.dropped = true; plate.m.visible = false;
    const v = new kernel.V3(); plate.m.getWorldPosition(v);
    spawnShards(v.x, v.y, v.z, 12);
    kernel.sfx("shatter");
  }
  S.cracks.forEach((m, i) => { m.visible = i < broken; });
  S.cracks.forEach(m => { m.material.emissiveIntensity = 2.0 + broken * 0.45; });
  if (S.rig) S.rig.glowMat.emissiveIntensity = 1.25 + broken * 0.35;
  spawnShards(boss.x, A.y + 3.6, boss.z, 10);
  pulseAura(boss, 0.5);
}
function pulseAura(boss, strength) {
  if (!S.aura) return;
  S.aura.position.set(boss.x, A.y + 3.6, boss.z);
  S.aura.scale.set(2.6, 1, 2.6);
  S.aura.material.opacity = strength || 0.55;
  S.aura.visible = true; S.auraT = 1.15;
}
/* 地面熔裂：階段轉換時在 Boss 腳下留放射裂紋（池 3 組，依階段累積） */
function buildGroundCracks(group) {
  for (let sIdx = 0; sIdx < 3; sIdx++) {
    const p = new kernel.Part();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + sIdx * 0.7;
      let r = 1.2;
      for (let k = 0; k < 4; k++) {
        const len = 1.5 - k * 0.22, rr2 = r + len / 2;
        p.box(k % 2 ? 0xff7a26 : 0xffb45e, Math.sin(a) * rr2, 0, Math.cos(a) * rr2,
          0.13 - k * 0.02, 0.03, len, { ry: a });
        r += len * 0.92;
      }
    }
    const m = p.mesh(kernel.std({ vertexColors: true, color: 0x2a1408,
      emissive: 0xff6a1e, emissiveIntensity: 1.9, roughness: 0.6,
      transparent: true, opacity: 0.9 }));
    m.castShadow = false; m.visible = false;
    m.position.y = A.y + 0.13;
    group.add(m);
    S.groundCracks.push(m);
  }
}
function onPhase(phase, boss) {
  pulseAura(boss, phase >= 3 ? 0.8 : 0.6);
  S.crackStage = Math.max(S.crackStage, phase - 1);
  S.groundCracks.forEach((m, i) => {
    if (i < S.crackStage) {
      m.visible = true;
      m.position.x = boss.x; m.position.z = boss.z;
      m.rotation.y = i * 1.3;
    }
  });
  spawnShards(boss.x, A.y + 1, boss.z, 14);
  cheer();
}
function resetDamage() {
  S.plates.forEach(p => { p.dropped = false; p.m.visible = true; });
  S.cracks.forEach(m => { m.visible = false; });
  S.groundCracks.forEach(m => { m.visible = false; });
  S.crackStage = 0; S.flinchT = 0;
  if (S.aura) S.aura.visible = false;
  S.shards.forEach(s => { s.life = 0; s.m.visible = false; });
  S.slag.forEach(p => { p.alive = true; p.timer = 0; p.g.visible = true; if (p.col) p.col.off = false; });
  if (S.buff) { S.buff.cd = 0; }
}

/* ================= 機關狀態光 ================= */
function makeStatusLight(parent, x, y, z) {
  const T = kernel.THREE;
  const mat = kernel.std({ color: 0x9fe8b0, emissive: 0x3ec86a, emissiveIntensity: 2.2, roughness: 0.3 });
  const m = new T.Mesh(new T.SphereGeometry(0.21, 12, 10), mat);
  m.position.set(x, y, z); parent.add(m);
  const ring = new T.Mesh(new T.RingGeometry(0.85, 1.05, 26),
    new T.MeshBasicMaterial({ color: 0x3ec86a, transparent: true, opacity: 0.55,
      depthWrite: false, side: T.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, A.y + 0.14, z);
  parent.add(ring); // 跟競技場一起距離剔除
  const light = { m, mat, ring, ready: true };
  S.statusLights.push(light);
  return light;
}
function setStatus(light, ready, t, cdFrac) {
  if (!light) return;
  light.ready = ready;
  if (ready) {
    const pulse = 1.9 + Math.sin(t * 5) * 0.7;
    light.mat.emissive.set(0x3ec86a); light.mat.emissiveIntensity = pulse;
    light.mat.color.set(0x9fe8b0);
    light.ring.material.color.set(0x3ec86a);
    light.ring.material.opacity = 0.4 + Math.sin(t * 5) * 0.18;
    const s = 1 + Math.sin(t * 5) * 0.07; light.ring.scale.set(s, s, 1);
  } else {
    light.mat.emissive.set(0x2a2e33); light.mat.emissiveIntensity = 0.25;
    light.mat.color.set(0x565e66);
    light.ring.material.color.set(0x6a7682);
    light.ring.material.opacity = 0.22;
    const s = 0.45 + clamp01(cdFrac || 0) * 0.55;   // 冷卻進度：圈由小長回
    light.ring.scale.set(s, s, 1);
  }
}

/* ================= 競技場群眾 / 旗幟 / 互動件 ================= */
function buildAudience(group) {
  const T = kernel.THREE;
  const spots = [];
  for (let tier = 0; tier < 3; tier++) {
    const r = 32.3 + tier * 3.1, y = A.y + 8.5 + tier * 4.2;
    const n = 26 + tier * 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + tier * 0.23;
      if (Math.abs(Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2))) < 0.22 && tier === 0) continue;
      if ((i * 7 + tier * 3) % 5 === 0) continue;   // 疏密錯落
      spots.push({ x: A.x + Math.sin(a) * r, y: y + 0.95, z: A.z + Math.cos(a) * r, a,
        s: 0.92 + ((i * 37 + tier * 11) % 10) * 0.02, ph: i * 1.37 + tier });
    }
  }
  const bodyGeo = new T.CapsuleGeometry(0.34, 0.72, 3, 8);
  const headGeo = new T.SphereGeometry(0.24, 10, 8);
  const mat = kernel.std({ color: 0xffffff, roughness: 0.92 });
  const bodies = new T.InstancedMesh(bodyGeo, mat, spots.length);
  const heads = new T.InstancedMesh(headGeo, mat.clone(), spots.length);
  const palette = [0x3a4656, 0x6e2a2e, 0x2c4066, 0x5a4a34, 0x44586a, 0x7a3a4a, 0x8a94a2];
  const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(),
    v = new T.Vector3(), sc = new T.Vector3(), col = new T.Color();
  spots.forEach((sp, i) => {
    e.set(0, sp.a + Math.PI, 0); q.setFromEuler(e);
    v.set(sp.x, sp.y, sp.z); sc.setScalar(sp.s);
    m4.compose(v, q, sc); bodies.setMatrixAt(i, m4);
    v.y += 0.78 * sp.s; m4.compose(v, q, sc); heads.setMatrixAt(i, m4);
    col.set(palette[(i * 5 + 2) % palette.length]); bodies.setColorAt(i, col);
    col.set(0xd8b898); heads.setColorAt(i, col);
  });
  bodies.castShadow = heads.castShadow = false;
  bodies.receiveShadow = heads.receiveShadow = false;
  group.add(bodies); group.add(heads);
  S.audience = bodies; S.audienceHeads = heads; S.audienceBase = spots;
  /* 看台小旗（instanced，紅/藍交錯） */
  const flagGeo = new T.PlaneGeometry(0.95, 1.5);
  const flagMat = kernel.std({ color: 0xffffff, roughness: 0.9, side: T.DoubleSide });
  const flags = new T.InstancedMesh(flagGeo, flagMat, 36);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2 + 0.09, tier = i % 3;
    const r = 30.6 + tier * 3.1, y = A.y + 10.6 + tier * 4.2;
    e.set(0.12, a + Math.PI, Math.sin(i * 2.4) * 0.16); q.setFromEuler(e);
    v.set(A.x + Math.sin(a) * r, y, A.z + Math.cos(a) * r); sc.setScalar(1);
    m4.compose(v, q, sc); flags.setMatrixAt(i, m4);
    col.set(i % 2 ? 0xb8252a : 0x2c4a7e); flags.setColorAt(i, col);
  }
  flags.castShadow = false;
  group.add(flags);
}
function cheer() { S.cheerT = 2.2; }
function updateAudience(t, dt) {
  if (!S.audience) return;
  S.cheerT = Math.max(0, S.cheerT - dt);
  if (S.cheerT <= 0 && updateAudience.done) return;
  updateAudience.done = S.cheerT <= 0;
  const T = kernel.THREE;
  const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(),
    v = new T.Vector3(), sc = new T.Vector3();
  const amp = S.cheerT > 0 ? Math.min(1, S.cheerT) * 0.22 : 0;
  S.audienceBase.forEach((sp, i) => {
    const bob = amp ? Math.abs(Math.sin(t * 7 + sp.ph)) * amp : 0;
    e.set(0, sp.a + Math.PI, 0); q.setFromEuler(e);
    v.set(sp.x, sp.y + bob, sp.z); sc.setScalar(sp.s);
    m4.compose(v, q, sc); S.audience.setMatrixAt(i, m4);
    v.y += 0.78 * sp.s; m4.compose(v, q, sc); S.audienceHeads.setMatrixAt(i, m4);
  });
  S.audience.instanceMatrix.needsUpdate = true;
  S.audienceHeads.instanceMatrix.needsUpdate = true;
}
function buildArenaProps(group) {
  const T = kernel.THREE, MAT = kernel.MAT;
  /* 可破壞熔渣柱 ×4：擊碎降熱量+柯爾（判定在 boss.js） */
  S.slag = [];
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4 + 0.98;
    const px = A.x + Math.sin(a) * 17.5, pz = A.z + Math.cos(a) * 17.5;
    const g = new T.Group(); g.position.set(px, A.y, pz); g.rotation.y = a; group.add(g);
    const body = new T.Group(); g.add(body);
    const p = new kernel.Part();
    p.add(new T.CylinderGeometry(0.5, 1.05, 3.1, 7), 0x35302c, 0, 1.55, 0);
    p.add(new T.CylinderGeometry(0.3, 0.55, 1.1, 8), 0x4a3a30, 0.25, 3.4, 0.1, { rz: 0.24 });
    p.sph(0x571f08, 0, 2.5, 0.52, 0.3);
    p.sph(0x571f08, -0.42, 1.4, 0.3, 0.22);
    p.sph(0x571f08, 0.4, 0.8, -0.35, 0.26);
    for (let k = 0; k < 5; k++)
      p.cone(0x2e2a28, Math.sin(k * 2.5) * 0.75, 0.35, Math.cos(k * 2.5) * 0.75, 0.22, 0.8);
    body.add(p.mesh(kernel.std({ vertexColors: true, roughness: 0.9, metalness: 0.15,
      emissive: 0xff5a14, emissiveIntensity: 0.1 })));
    const col = kernel.solid(px, pz, 1.7, 1.7, A.y, A.y + 3.4);
    S.slag.push({ g, x: px, z: pz, alive: true, timer: 0, col });
  }
  /* 鍛爐餘燼增益點（北側外圈）：E 互動 +25% 傷害 20s（判定在 boss.js） */
  const bx = A.x, bz = A.z - 19.5;
  const g = new T.Group(); g.position.set(bx, A.y, bz); group.add(g);
  const base = new T.Mesh(new T.CylinderGeometry(1.5, 1.9, 0.55, 18), MAT.stone);
  base.position.y = 0.28; g.add(base);
  const bowl = new T.Mesh(new T.CylinderGeometry(1.15, 0.7, 0.6, 18), MAT.brass);
  bowl.position.y = 0.85; g.add(bowl);
  /* fix29 增益火盆改 flame-fx shader 火焰（原黃錐） */
  const flameId = kernel.registerFlame ? kernel.registerFlame(bx, A.y + 1.1, bz, 1.5) : -1;
  const ring = new T.Mesh(new T.RingGeometry(1.7, 1.95, 32),
    new T.MeshBasicMaterial({ color: 0xffc46a, transparent: true, opacity: 0.6,
      depthWrite: false, side: T.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.14; g.add(ring);
  kernel.solid(bx, bz, 2.6, 2.6, A.y, A.y + 1.4);
  S.buff = { g, flameId, ring, x: bx, z: bz, cd: 0 };
  return { slag: S.slag, buff: S.buff };
}

/* ================= 全場熔雨池 ================= */
function buildRainPool(group) {
  const T = kernel.THREE;
  S.rainPool = [];
  for (let i = 0; i < 16; i++) {
    const m = new T.Mesh(new T.SphereGeometry(0.42, 12, 10),
      kernel.std({ color: 0x571f08, emissive: 0xff6a1e, emissiveIntensity: 2.8, roughness: 0.4 }));
    m.visible = false; group.add(m);
    const disc = new T.Mesh(new T.CircleGeometry(1, 30),
      new T.MeshBasicMaterial({ color: 0xe83a1e, transparent: true, opacity: 0.3,
        depthWrite: false, side: T.DoubleSide }));
    disc.rotation.x = -Math.PI / 2; disc.visible = false; disc.renderOrder = 3; group.add(disc);
    const ring = new T.Mesh(new T.RingGeometry(0.88, 1, 30),
      new T.MeshBasicMaterial({ color: 0xff5a2e, transparent: true, opacity: 0.9,
        depthWrite: false, side: T.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.visible = false; ring.renderOrder = 3; group.add(ring);
    S.rainPool.push({ m, disc, ring, active: false, falling: false, t: 0, x: 0, z: 0 });
  }
  return S.rainPool;
}
function rainMark(drop, t) {
  const r = C.moves.moltenRain.blobR;
  drop.disc.visible = drop.ring.visible = true;
  drop.disc.position.set(drop.x, A.y + 0.15, drop.z);
  drop.ring.position.set(drop.x, A.y + 0.16, drop.z);
  const pulse = 0.92 + Math.sin(t * 13 + drop.x) * 0.08;
  drop.disc.scale.set(r * pulse, r * pulse, 1);
  drop.ring.scale.set(r, r, 1);
  drop.disc.material.opacity = 0.26 + Math.sin(t * 13 + drop.z) * 0.1;
}
function rainHide(drop) {
  drop.active = false; drop.falling = false;
  drop.m.visible = drop.disc.visible = drop.ring.visible = false;
}

/* ================= 主更新（boss.js 每幀呼叫，rawDt 為真實時間） ================= */
function update(t, dt) {
  const rawDt = kernel.rawDt || dt;
  updateCinematic(rawDt);
  updateAudience(t, rawDt);
  if (S.rig) {
    /* z 軸 pose 未歸零，必須賦值而非累加，否則越打越歪；flinch 結束回 0 */
    if (S.flinchT > 0) {
      S.flinchT -= rawDt;
      const k = Math.max(0, S.flinchT / 0.22);
      S.rig.torso.rotation.z = S.flinchDir * S.flinchAmt * k;
      S.rig.torso.rotation.x -= S.flinchAmt * 0.7 * k;
      S.rig.head.rotation.z = S.flinchDir * S.flinchAmt * 1.4 * k;
    } else {
      S.rig.torso.rotation.z = 0;
      S.rig.head.rotation.z = 0;
    }
  }
  for (const s of S.shards) {
    if (s.life <= 0) continue;
    s.life -= dt;
    if (s.life <= 0) { s.m.visible = false; continue; }
    s.v.y -= 9.5 * dt;
    s.m.position.addScaledVector(s.v, dt);
    if (s.m.position.y < A.y + 0.15) { s.m.position.y = A.y + 0.15; s.v.y *= -0.35; s.v.x *= 0.7; s.v.z *= 0.7; }
    s.m.rotation.x += s.spin.x * dt; s.m.rotation.y += s.spin.y * dt;
  }
  if (S.aura && S.aura.visible) {
    S.auraT -= rawDt;
    const k = clamp01(1 - S.auraT / 1.15);
    const r = 2.6 + k * 7.5;
    S.aura.scale.set(r, 1 + k * 0.25, r);
    S.aura.material.opacity = (1 - k) * 0.55;
    S.aura.rotation.y += rawDt * 1.6;
    if (S.auraT <= 0) S.aura.visible = false;
  }
  if (S.buff) {
    const ready = S.buff.cd <= 0;
    const fl = 1 + Math.sin(t * 11) * 0.13 + Math.sin(t * 23) * 0.07;
    if (kernel.flameSet) kernel.flameSet(S.buff.flameId, ready ? 1.5 * fl : 0.55, true);
    S.buff.ring.material.opacity = ready ? 0.45 + Math.sin(t * 5) * 0.2 : 0.18;
    if (ready && Math.random() < rawDt * 6)
      kernel.burst(S.buff.x, A.y + 2.4, S.buff.z, 3, 0xffb45e, 1.2, 2.4);
  }
}
function celebrate(boss) {
  cheer();
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    kernel.burst(boss.x + Math.sin(a) * 6, A.y + 5 + (i % 3), boss.z + Math.cos(a) * 6,
      46, [0xffd24d, 0xff8a30, 0x9fe8ff][i % 3], 6, 4);
  }
}

export function register(context) {
  kernel = context;
  kernel.bossTimeScale = 1;
  kernel.bossPolish = {
    startIntro, startKill, skipCinematic, finishCinematic, showDeath, hideDeath,
    attachRig, onHit, onBarBroken, onPhase, resetDamage, pulseAura, cheer, celebrate,
    makeStatusLight, setStatus, buildAudience, buildArenaProps, buildRainPool,
    buildGroundCracks, rainMark, rainHide, update,
    isCinematic: () => !!S.mode,
    get slag() { return S.slag; }, get buff() { return S.buff; },
    get rainPool() { return S.rainPool; },
    debug: () => ({ mode: S.mode, t: Math.round(S.t * 10) / 10, timeScale: kernel.bossTimeScale,
      platesDropped: S.plates.filter(p => p.dropped).length,
      cracksVisible: S.cracks.filter(m => m.visible).length,
      audience: S.audienceBase.length, slagAlive: S.slag.filter(p => p.alive).length }),
  };
}
export async function init(context) {
  kernel = context;
  buildOverlay();
}
