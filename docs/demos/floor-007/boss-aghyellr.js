// 原作者：kttcat。程式碼 MIT、造型設計 CC BY-SA 4.0，零外部模型貼圖；歡迎跨層使用，請標示來源（見 CREDITS.md）。
// boss-aghyellr.js — 第四階段：火龍阿吉埃拉 Boss 戰（機制原型，本地大修包）
// 規格對齊 floors/floor-007/boss.md：4 條血、前腳破勢低頭 6 秒 1.75x、
// 威壓視線 2 秒、飛行影子判落點、55ms 頓幀、多邊形碎片消散＋LA。
// 程序化精雕龍身（暗紅熔岩鱗、翼膜、角、爪、尾棘），零外部模型、無霓虹；
// 場地維持希臘愛琴海風（白牆石柱由主場景提供），火光只用暖橙 emissive。
// 事件經 onEvent 回報主程式（龍吼 HRTF 座標、階段籠門、玩家受擊判定等）。

export function createAghyellrBoss(THREE, scene, { onEvent = () => {}, eco = false } = {}) {
  const MAX_HP = 4000; // 4 條血 × 1000（boss.md hp_bars: 4）
  const state = {
    active: false, fsm: 'HIDDEN', timer: 0, hp: MAX_HP, phase: 1,
    forelegHp: 450, forelegMax: 450, staggerCount: 0, hitstop: 0, gazeLeft: 0, postDelay: 0,
    diveLeft: 0, breathTick: 0, sweepDone: 0, pendingPhase: 0, dead: false
  };
  // root 群組承載整場 Boss（龍身／影環／衝擊環／碎片）：setArena 平移 root
  // 即可在城中鬥技場（原點、半徑 17）與塔頂（-150,43,-30、半徑 15.2）間搬家，
  // 內部座標全為 arena 本地座標，預設行為與搬家前一致。
  const root = new THREE.Group();
  scene.add(root);
  let arenaR = 17;
  const group = new THREE.Group();
  group.visible = false;
  root.add(group);

  const scaleMat = new THREE.MeshStandardMaterial({ color: 0x4a1f1c, roughness: .48, metalness: .28 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x241417, roughness: .55, metalness: .2 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0x9a6a4a, roughness: .8 });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0xd8c9a8, roughness: .6 });
  const membraneMat = new THREE.MeshStandardMaterial({ color: 0x6e2a20, roughness: .75, side: THREE.DoubleSide, transparent: true, opacity: .92 });
  const lavaMat = new THREE.MeshStandardMaterial({ color: 0xff5a1e, emissive: 0xff4400, emissiveIntensity: .55, roughness: .4 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffcc33, emissive: 0xffaa00, emissiveIntensity: .4 });

  function part(geo, mat, x, y, z, parent = group) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
    parent.add(m); return m;
  }

  // ---- 程序化精雕龍身：全長約 10m、頭高約 4m（boss.md §1）----
  const torso = part(new THREE.SphereGeometry(1.9, 20, 14), scaleMat, 0, 2.5, -0.6);
  torso.scale.set(.92, .88, 1.85);
  const belly = part(new THREE.SphereGeometry(1.55, 16, 12), bellyMat, 0, 1.95, -0.2);
  belly.scale.set(.8, .72, 1.7);
  // 熔岩鱗縫：沿脊背的發光裂紋（Phase 3 透光更強）
  const lavaSeams = [];
  for (let i = 0; i < 9; i++) {
    const s = part(new THREE.BoxGeometry(.16, .1, .62), lavaMat, (i % 2 ? .34 : -.34), 3.95 - Math.abs(i - 4) * .09, 1.9 - i * .72);
    s.rotation.y = (i % 2 ? .5 : -.5); lavaSeams.push(s);
  }
  // 背棘
  for (let i = 0; i < 8; i++) {
    const spike = part(new THREE.ConeGeometry(.22, .85, 5), darkMat, 0, 4.25 - Math.abs(i - 3) * .12, 2.1 - i * .78);
    spike.rotation.x = -.35;
  }
  // 頸＋頭（headGroup 供低頭／凝視／吐息動畫）
  const headGroup = new THREE.Group(); headGroup.position.set(0, 3.5, 2.6); group.add(headGroup);
  for (let i = 0; i < 3; i++) {
    const seg = part(new THREE.SphereGeometry(.78 - i * .12, 14, 10), scaleMat, 0, -.25 + i * .34, -.75 + i * .55, headGroup);
    seg.scale.set(.9, .9, 1.15);
  }
  const skull = part(new THREE.BoxGeometry(1.25, 1.0, 1.7), scaleMat, 0, .55, .75, headGroup);
  skull.rotation.x = .08;
  const snout = part(new THREE.ConeGeometry(.52, 1.5, 6), darkMat, 0, .32, 1.95, headGroup);
  snout.rotation.x = Math.PI / 2 + .12; snout.scale.set(1.15, 1, .72);
  const jaw = part(new THREE.BoxGeometry(.92, .3, 1.45), bellyMat, 0, -.08, 1.35, headGroup);
  for (const sx of [-1, 1]) {
    const horn = part(new THREE.ConeGeometry(.17, 1.5, 6), hornMat, sx * .48, 1.25, .05, headGroup);
    horn.rotation.set(-.85, 0, sx * -.28);
    const eye = part(new THREE.SphereGeometry(.13, 10, 8), eyeMat, sx * .56, .72, 1.28, headGroup);
    eye.castShadow = false;
    for (let f = 0; f < 4; f++) { // 獠牙
      const fang = part(new THREE.ConeGeometry(.06, .34, 5), hornMat, sx * (.2 + f * .13), -.02, 1.25 + f * .3, headGroup);
      fang.rotation.x = Math.PI;
    }
  }
  const chestGlow = part(new THREE.SphereGeometry(.85, 14, 10),
    new THREE.MeshStandardMaterial({ color: 0xff6a22, emissive: 0xff4400, emissiveIntensity: 0, transparent: true, opacity: .85 }),
    0, 2.6, 2.35);
  chestGlow.scale.set(.9, 1.05, .7); chestGlow.castShadow = false;

  // 四肢＋爪（前腳是破勢弱點，位置供命中判定）
  const forelegs = [], hindlegs = [];
  function leg(x, z, front) {
    const g = new THREE.Group(); g.position.set(x, 0, z); group.add(g);
    const upper = part(new THREE.CylinderGeometry(.42, .3, 1.7, 8), scaleMat, 0, 1.55, 0, g);
    upper.rotation.z = x > 0 ? -.16 : .16;
    part(new THREE.CylinderGeometry(.27, .2, 1.15, 8), darkMat, x > 0 ? .16 : -.16, .62, .1, g);
    for (let c = -1; c <= 1; c++) {
      const claw = part(new THREE.ConeGeometry(.11, .62, 5), hornMat, (x > 0 ? .16 : -.16) + c * .3, .16, .62, g);
      claw.rotation.x = Math.PI / 2.25;
    }
    (front ? forelegs : hindlegs).push(g); return g;
  }
  leg(-1.35, 1.9, true); leg(1.35, 1.9, true); leg(-1.5, -2.7, false); leg(1.5, -2.7, false);

  // 雙翼：骨架圓柱＋翼膜三角網格（共用頂點連續面，非方塊拼貼）
  const wings = [];
  function wing(side) {
    const g = new THREE.Group(); g.position.set(side * 1.1, 3.9, .4); group.add(g);
    const pts = [[0, 0, .6], [side * 3.4, .9, .9], [side * 6.4, 1.5, -.4], [side * 5.6, .2, -2.2], [side * 3.2, -.5, -2.6], [side * 1.2, -.7, -1.8]];
    const pos = [], idx = [];
    pts.forEach(p => pos.push(...p));
    for (let i = 1; i < pts.length - 1; i++) idx.push(0, i, i + 1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const membrane = new THREE.Mesh(geo, membraneMat); membrane.castShadow = true; g.add(membrane);
    for (const [tx, ty, tz] of [pts[1], pts[2], pts[3]]) {
      const len = Math.hypot(tx, ty, tz);
      const bone = new THREE.Mesh(new THREE.CylinderGeometry(.09, .05, len, 6), darkMat);
      bone.position.set(tx / 2, ty / 2, tz / 2);
      bone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(tx, ty, tz).normalize());
      bone.castShadow = true; g.add(bone);
    }
    wings.push({ g, side }); return g;
  }
  wing(-1); wing(1);

  // 長尾：漸細節段＋尾棘（掃尾判定看尾段位置）
  const tailSegs = [];
  for (let i = 0; i < 7; i++) {
    const r = .62 - i * .075;
    const seg = part(new THREE.SphereGeometry(r, 12, 9), i % 2 ? darkMat : scaleMat, 0, 2.3 - i * .26, -3.6 - i * .95);
    seg.scale.set(.9, .85, 1.35); tailSegs.push(seg);
    if (i > 1) { const sp = part(new THREE.ConeGeometry(.13, .5, 5), darkMat, 0, 2.3 - i * .26 + r + .18, -3.6 - i * .95); sp.rotation.x = -.4; }
  }

  // 吐息扇形火焰（錐體＋粒子，暖橙非霓虹）
  const breath = new THREE.Mesh(new THREE.ConeGeometry(3.4, 15, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xff7a26, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  breath.rotation.x = -Math.PI / 2 - .1; breath.position.set(0, 3.4, 9.5); breath.visible = false; group.add(breath);
  const emberCount = eco ? 120 : 320;
  const emberPos = new Float32Array(emberCount * 3);
  const embers = new THREE.Points(new THREE.BufferGeometry(),
    new THREE.PointsMaterial({ color: 0xffa03c, size: .22, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending }));
  embers.geometry.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  embers.visible = false; embers.frustumCulled = false; group.add(embers);

  // 飛行影子判落點（地面影環隨俯衝放大）
  const shadowRing = new THREE.Mesh(new THREE.RingGeometry(1.6, 4.4, 36),
    new THREE.MeshBasicMaterial({ color: 0x140a08, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  shadowRing.rotation.x = -Math.PI / 2; shadowRing.position.y = .07; root.add(shadowRing);
  const shockRing = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.1, 40),
    new THREE.MeshBasicMaterial({ color: 0xe8dcc0, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  shockRing.rotation.x = -Math.PI / 2; shockRing.position.y = .09; root.add(shockRing);
  let shockT = 99;
  // 弱點視覺提示：低頭金環＋前腳快破勢橘環（純提示，不改判定）
  const headWeakRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, .08, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: .92, depthWrite: false }));
  headWeakRing.position.set(0, .55, .95); headWeakRing.visible = false; headGroup.add(headWeakRing);
  const legWarnMat = new THREE.MeshBasicMaterial({ color: 0xff5a1e, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  forelegs.forEach(lg => {
    const r = new THREE.Mesh(new THREE.RingGeometry(.48, .78, 24), legWarnMat);
    r.rotation.x = -Math.PI / 2; r.position.set(0, .09, .15); r.visible = true; lg.add(r);
  });

  const shards = [];
  // 碎片幾何／材質與部位座標全複用，避免重打 Boss 時 GPU 資源與 GC 累積。
  const shardGeo = new THREE.TetrahedronGeometry(.42);
  const shardMat = new THREE.MeshStandardMaterial({ color: 0xff7a2a, emissive: 0xff4400, emissiveIntensity: 1.6, roughness: .35 });
  const _headV = new THREE.Vector3(), _bodyV = new THREE.Vector3(), _tmpV = new THREE.Vector3();
  const _forelegVs = forelegs.map(() => new THREE.Vector3());
  const headWorld = () => headGroup.getWorldPosition(_headV).add(_tmpV.set(0, .4, .8));
  const emit = (type, data = {}) => { try { onEvent(type, { pos: headWorld().toArray(), ...data }); } catch { /* 事件層降級 */ } };

  function setFsm(fsm, timer) { state.fsm = fsm; state.timer = timer; }
  function roar(kind = 'roar') { emit(kind, { phase: state.phase }); }

  function start() {
    state.active = true; state.dead = false; state.hp = MAX_HP; state.phase = 1;
    state.forelegHp = 450; state.forelegMax = 450; state.staggerCount = 0; state.pendingPhase = 0; state.gazeLeft = 0; state.postDelay = 0; state.hitstop = 0;
    group.visible = true; group.position.set(0, 24, -34); group.rotation.set(.5, 0, 0);
    lavaMat.emissiveIntensity = .55; eyeMat.emissiveIntensity = .4;
    shards.forEach(s => root.remove(s)); shards.length = 0;
    setFsm('ENTER', 2.2); roar('roar');
  }
  function stop() {
    state.active = false; group.visible = false; breath.visible = false; embers.visible = false; headWeakRing.visible = false; legWarnMat.opacity = 0;
    shadowRing.material.opacity = 0; setFsm('HIDDEN', 0);
  }

  function shatter() {
    group.visible = false; breath.visible = false; embers.visible = false; shadowRing.material.opacity = 0;
    const n = eco ? 40 : 72;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(shardGeo, shardMat);
      m.position.copy(group.position).add(new THREE.Vector3((Math.random() - .5) * 4.5, Math.random() * 4.2, (Math.random() - .5) * 7));
      m.userData.vel = new THREE.Vector3((Math.random() - .5) * 9, 2.5 + Math.random() * 6.5, (Math.random() - .5) * 9);
      m.userData.spin = new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      root.add(m); shards.push(m);
    }
    emit('congratulations', { la: '火龍的逆鱗' });
  }

  // 玩家揮劍命中：part = 'forelegs' | 'head' | 'body'
  function applyPlayerHit(baseDamage, partName = 'body', isSkill = false) {
    if (!state.active || state.dead || state.fsm === 'AIRBORNE' || state.fsm === 'ENTER') return null;
    if (state.postDelay > 0) return { blocked: 'postDelay', left: state.postDelay, dmg: 0, hp: state.hp };
    if (isSkill) state.postDelay = .65; // 劍技收招硬直，Switch 可取消
    const mult = (state.fsm === 'HEAD_DOWN' && partName === 'head' ? 1.75 : 1) * (isSkill ? 1.6 : 1);
    const dmg = Math.round(baseDamage * mult);
    state.hp = Math.max(0, state.hp - dmg);
    state.hitstop = isSkill ? .065 : .055; // 劍技頓幀加重，仍在 45–65ms 區間
    let stagger = null;
    if (partName === 'forelegs' && state.fsm !== 'HEAD_DOWN' && state.fsm !== 'FRENZY_TAIL') {
      state.forelegHp -= isSkill ? dmg * 2 : dmg; // 劍技雙倍破勢
      if (state.forelegHp <= 0) {
        state.staggerCount += 1;
        state.forelegHp = 450 + state.staggerCount * 250; state.forelegMax = state.forelegHp; // 破勢門檻遞增（boss.md）
        if (state.staggerCount >= 3) {
          // 第三次斷腳不再低頭，改狂暴掃尾反制集火前腳（boss.md Phase 3）
          stagger = 'frenzy'; state.sweepDone = 0; setFsm('FRENZY_TAIL', 2.4); roar('roar');
          emit('frenzyTail', {});
        } else {
          stagger = 'headDown'; setFsm('HEAD_DOWN', 6); emit('headDown', { seconds: 6 });
        }
      }
    }
    const pct = state.hp / MAX_HP;
    const nextPhase = pct <= .25 ? 3 : pct <= .6 ? 2 : 1;
    if (nextPhase > state.phase && state.hp > 0) state.pendingPhase = nextPhase;
    if (state.hp <= 0) { state.dead = true; setFsm('DEAD', 0); shatter(); }
    emit('hit', { dmg, part: partName, mult, skill: !!isSkill, hp: state.hp });
    return { dmg, part: partName, mult, skill: !!isSkill, stagger, hp: state.hp };
  }

  // 完美彈反：打斷爪擊／掃尾前搖，短暫僵直並給前腳破勢進度
  function applyParry(staggerBonus = 1) {
    if (!state.active || state.dead) return false;
    // 精準彈反：只在前搖末段有效（爪 1.0s 末 .35s、尾 .8s 末 .30s；狂暴掃尾全程可彈，provisional 待實機手感）
    const inWindow = (state.fsm === 'CLAW_PREP' && state.timer <= .35)
      || (state.fsm === 'TAIL_PREP' && state.timer <= .30)
      || state.fsm === 'FRENZY_TAIL';
    if (inWindow) {
      state.forelegHp -= Math.round(120 * staggerBonus); state.hitstop = .055; // 完美彈反破勢加成 provisional
      if (state.forelegHp <= 0 && state.fsm !== 'FRENZY_TAIL') {
        state.staggerCount += 1;
        state.forelegHp = 450 + state.staggerCount * 250; state.forelegMax = state.forelegHp;
        if (state.staggerCount >= 3) { state.sweepDone = 0; setFsm('FRENZY_TAIL', 2.4); roar('roar'); emit('frenzyTail', {}); }
        else { setFsm('HEAD_DOWN', 6); emit('headDown', { seconds: 6 }); }
      } else setFsm('IDLE', 1.6);
      emit('parried', { staggerBonus });
      return true;
    }
    return false;
  }
  // Switch：隊友輪換打斷凝視、拉走仇恨（主程式給傷害與冷卻）
  function applySwitch() {
    if (!state.active || state.dead) return false;
    const canceledDelay = state.postDelay > 0;
    state.postDelay = 0; // 隊友接手，解除劍技收招硬直
    const interrupted = state.fsm === 'GAZE_CAST';
    if (interrupted) { eyeMat.emissiveIntensity = .4; setFsm('IDLE', 1.8); }
    emit('switch', { interrupted, canceledDelay });
    return interrupted;
  }

  function playerHitCheck(px, pz, range, arcCos, behind = false) {
    // px/pz 為 arena 本地座標（update 已扣 root 平移），與 group.position 同座標系。
    const dx = px - group.position.x, dz = pz - group.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist > range) return false;
    const fx = Math.sin(group.rotation.y), fz = Math.cos(group.rotation.y);
    const dot = dist ? (dx * fx + dz * fz) / dist : 1;
    return behind ? dot < -arcCos : dot > arcCos;
  }

  function update(dt, t, info = {}) {
    // info.pos 為世界座標，轉 arena 本地座標再跑全部判定（城中 root 在原點時不變）。
    // info.pos 為世界座標；本地座標直接算進 px/pz，不展開複製 info（熱路徑零分配）。
    if (state.postDelay > 0) state.postDelay = Math.max(0, state.postDelay - dt);
    // 碎片消散永遠跑（頓幀不凍結消散）
    if (shards.length) {
      for (const s of shards) {
        s.position.addScaledVector(s.userData.vel, dt);
        s.userData.vel.y -= 3.2 * dt;
        s.rotation.x += s.userData.spin.x * dt; s.rotation.y += s.userData.spin.y * dt;
        s.scale.multiplyScalar(Math.max(0, 1 - dt * .55));
      }
    }
    if (shockT < 1) {
      shockT += dt * 1.6;
      shockRing.scale.setScalar(1 + shockT * 2.6);
      shockRing.material.opacity = Math.max(0, .55 * (1 - shockT));
    }
    if (!state.active || state.dead) return;
    if (state.hitstop > 0) { state.hitstop -= dt; return; } // 頓幀凍結 Boss 動作演算

    const px = info.pos ? info.pos.x - root.position.x : 0, pz = info.pos ? info.pos.z - root.position.z : 18;
    state.timer -= dt;

    // 待機動畫：翼扇、尾擺、呼吸（飛行時翼扇加快）
    const flying = state.fsm === 'AIRBORNE' || state.fsm === 'ENTER' || state.fsm === 'DIVE';
    const flap = Math.sin(t * (flying ? 5.2 : 1.4)) * (flying ? .55 : .14);
    wings.forEach(w => { w.g.rotation.z = w.side * flap; });
    tailSegs.forEach((s, i) => { s.position.x = Math.sin(t * 1.7 - i * .55) * .16 * i; });
    headGroup.position.y = state.fsm === 'HEAD_DOWN' ? 1.15 : 3.5 + Math.sin(t * 1.3) * .09;
    headGroup.rotation.x = state.fsm === 'HEAD_DOWN' ? .55 : state.fsm === 'BREATH_PREP' ? -.3 : 0;
    jaw.position.y = state.fsm === 'BREATH_FIRE' ? -.42 : -.08;
    headWeakRing.visible = state.fsm === 'HEAD_DOWN';
    if (headWeakRing.visible) {
      headWeakRing.rotation.z = t * 3.2;
      headWeakRing.scale.setScalar(1 + Math.sin(t * 10) * .08);
    }
    const legLow = state.forelegHp < state.forelegMax * .4 && state.forelegHp > 0 && state.fsm !== 'HEAD_DOWN' && state.fsm !== 'FRENZY_TAIL';
    legWarnMat.opacity = legLow ? .5 + Math.sin(t * 14) * .32 : 0;

    const facePlayer = (rate) => {
      const want = Math.atan2(px - group.position.x, pz - group.position.z);
      let d = want - group.rotation.y;
      while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      group.rotation.y += d * Math.min(1, rate * dt);
    };

    switch (state.fsm) {
      case 'ENTER': {
        const k = Math.max(0, state.timer / 2.2);
        group.position.set(0, 24 * k * k, -34 + 30 * (1 - k));
        group.rotation.x = .5 * k;
        shadowRing.position.set(group.position.x, .07, group.position.z);
        shadowRing.scale.setScalar(1 + (1 - k) * 1.3);
        shadowRing.material.opacity = .4 * (1 - k);
        if (state.timer <= 0) {
          group.position.set(0, 0, -4); group.rotation.x = 0; shadowRing.material.opacity = 0;
          shockRing.position.set(0, .09, -4); shockT = 0; roar('roar'); emit('land', {});
          setFsm('IDLE', 1.4);
        }
        break;
      }
      case 'IDLE': {
        facePlayer(1.1);
        if (state.pendingPhase) {
          state.phase = state.pendingPhase; state.pendingPhase = 0;
          lavaMat.emissiveIntensity = state.phase === 3 ? 1.5 : 1.0;
          roar('roar'); emit('phase', { phase: state.phase }); emit('gate', { phase: state.phase });
          if (state.phase >= 2) { state.diveLeft = state.phase === 3 ? 2 : 1; setFsm('AIRBORNE', 8); emit('airborne', {}); break; }
        }
        if (state.timer <= 0) {
          const dist = Math.hypot(px - group.position.x, pz - group.position.z);
          const roll = Math.random();
          if (state.phase >= 2 && roll < (state.phase === 3 ? .3 : .22)) {
            state.diveLeft = state.phase === 3 ? 2 : 1; setFsm('AIRBORNE', 8); emit('airborne', {});
          } else if (dist < 6.5 && roll < .62) { setFsm('CLAW_PREP', 1.0); emit('clawPrep', {}); }
          else if (playerHitCheck(info, 11, .2, true) && roll < .8) { setFsm('TAIL_PREP', .8); emit('tailPrep', {}); }
          else if (roll < .68) {
            setFsm('BREATH_PREP', 1.5); chestGlow.material.emissiveIntensity = 2.2; emit('breathPrep', {});
          } else {
            state.gazeLeft = state.phase === 3 ? 2 : 1; // Phase 3 連續點名兩人（單人 Demo 以兩段凝視呈現）
            setFsm('GAZE_CAST', 2); eyeMat.emissiveIntensity = 3; emit('gaze', {});
          }
        }
        break;
      }
      case 'BREATH_PREP':
        facePlayer(.8);
        chestGlow.material.emissiveIntensity = 2.2 + Math.sin(t * 22) * .8;
        if (state.timer <= 0) {
          setFsm('BREATH_FIRE', 3); state.breathTick = 0;
          breath.visible = true; embers.visible = true; emit('breathFire', {});
        }
        break;
      case 'BREATH_FIRE': {
        facePlayer(.32); // 緩慢轉頭掃射（boss.md）
        breath.material.opacity = .34 + Math.sin(t * 26) * .08;
        for (let i = 0; i < emberCount; i++) {
          const d = Math.random() * 14, spread = d * .24;
          emberPos[i * 3] = (Math.random() - .5) * spread * 2;
          emberPos[i * 3 + 1] = 3.3 - d * .1 + (Math.random() - .5) * spread;
          emberPos[i * 3 + 2] = 3.6 + d;
        }
        embers.geometry.attributes.position.needsUpdate = true;
        state.breathTick -= dt;
        if (state.breathTick <= 0) {
          state.breathTick = .5;
          if (playerHitCheck(px, pz, 17, .82) && !info.behindPillar && !info.inMist)
            emit('playerDamage', { amount: 85, kind: 'breath' });
        }
        if (state.timer <= 0) {
          breath.visible = false; embers.visible = false; chestGlow.material.emissiveIntensity = 0;
          setFsm('BREATH_RECOVERY', 4); emit('breathRecovery', { window: 4 }); // 集火前腳窗口
        }
        break;
      }
      case 'BREATH_RECOVERY': case 'LAND_RECOVERY': case 'HEAD_DOWN':
        if (state.timer <= 0) setFsm('IDLE', state.phase === 3 ? .9 : 1.7);
        break;
      case 'GAZE_CAST': {
        facePlayer(2.2);
        if (state.timer <= 0) {
          eyeMat.emissiveIntensity = .4;
          const toBoss = v3.set(group.position.x - px, 0, group.position.z - pz).normalize();
          const facing = info.forward ? info.forward.x * toBoss.x + info.forward.z * toBoss.z > .6 : false;
          if ((info.level ?? 15) < 20 && facing && !info.behindPillar && !info.inMist)
            emit('gazeStun', { seconds: 3 });
          else if (facing && !info.behindPillar) emit('gazeSlow', { seconds: 2 });
          else emit('gazeEvaded', {});
          state.gazeLeft -= 1;
          if (state.gazeLeft > 0) { setFsm('GAZE_CAST', 2); eyeMat.emissiveIntensity = 3; emit('gaze', {}); }
          else setFsm('IDLE', 1.6);
        }
        break;
      }
      case 'CLAW_PREP':
        forelegs[1].rotation.x = -Math.min(1, 1 - state.timer) * .9;
        if (state.timer <= 0) {
          forelegs[1].rotation.x = .5; emit('claw', {});
          if (playerHitCheck(info, 7.5, .25)) emit('playerDamage', { amount: 160, kind: 'claw' });
          setFsm('IDLE', 1.5);
        }
        break;
      case 'TAIL_PREP':
        if (state.timer <= 0) {
          emit('tail', {});
          if (playerHitCheck(info, 11, .1, true)) emit('playerDamage', { amount: 190, kind: 'tail' });
          setFsm('IDLE', 1.6);
        }
        break;
      case 'FRENZY_TAIL': {
        group.rotation.y += dt * 5.2; // 狂暴旋身掃尾三圈，靠閃避 i-frames 穿過
        const sweep = Math.floor((2.4 - state.timer) / .8);
        if (sweep > state.sweepDone) {
          state.sweepDone = sweep; emit('tail', { frenzy: true });
          if (playerHitCheck(info, 10.5, -1)) emit('playerDamage', { amount: 210, kind: 'frenzyTail' });
        }
        if (state.timer <= 0) setFsm('IDLE', 1.8);
        break;
      }
      case 'AIRBORNE': {
        const a = t * .55;
        group.position.set(Math.cos(a) * 25, 13 + Math.sin(t * 1.4) * 1.6, Math.sin(a) * 25 - 4);
        group.rotation.y = -a; group.rotation.z = .32;
        // 影子判落點：影環鎖玩家位置、隨俯衝倒數放大（boss.md 天空是第二戰場）
        shadowRing.position.set(px, .07, pz);
        shadowRing.scale.setScalar(1 + (1 - Math.max(0, state.timer) / 8) * 1.5);
        shadowRing.material.opacity = .42;
        if (state.timer <= 0) {
          state.diveTarget = { x: px, z: pz };
          setFsm('DIVE', .85); emit('dive', {});
        }
        break;
      }
      case 'DIVE': {
        const k = Math.max(0, state.timer / .85);
        group.position.x += (state.diveTarget.x - group.position.x) * dt * 4.2;
        group.position.z += (state.diveTarget.z - group.position.z) * dt * 4.2;
        group.position.y = 13 * k * k;
        shadowRing.position.set(state.diveTarget.x, .07, state.diveTarget.z);
        shadowRing.scale.setScalar(2.5 - k);
        if (state.timer <= 0) {
          group.position.set(state.diveTarget.x, 0, state.diveTarget.z);
          group.rotation.z = 0; shadowRing.material.opacity = 0;
          shockRing.position.set(group.position.x, .09, group.position.z); shockT = 0;
          roar('roar'); emit('land', { dive: true });
          if (Math.hypot(px - group.position.x, pz - group.position.z) < 7.5)
            emit('playerDamage', { amount: 230, kind: 'dive' });
          state.diveLeft -= 1;
          if (state.diveLeft > 0) setFsm('AIRBORNE', 5); // Phase 3 兩段俯衝
          else setFsm('LAND_RECOVERY', 5); // 落地 5 秒喘息空檔（第二輪破勢窗口）
        }
        break;
      }
      default: break;
    }
    // 龍身不離開鬥技場戰鬥面（Ø42m 內留邊）
    const rr = Math.hypot(group.position.x, group.position.z);
    if (rr > arenaR && state.fsm !== 'AIRBORNE' && state.fsm !== 'ENTER') {
      group.position.x *= arenaR / rr; group.position.z *= arenaR / rr;
    }
  }

  return {
    group, root, state, start, stop, update, applyPlayerHit, applyParry, applySwitch,
    // 搬家：center 為世界座標戰鬥面中心，r 為龍身活動半徑。
    setArena(center, r = 17) { root.position.set(center.x, center.y, center.z); arenaR = r; },
    arenaCenter: () => root.position,
    arenaRadius: () => arenaR,
    worldPos: (out = new THREE.Vector3()) => out.copy(group.position).add(root.position),
    // 回傳複用座標，呼叫端須即時讀取、不可保留參照。
    parts: () => ({
      head: headWorld(),
      forelegs: forelegs.map((g, i) => g.getWorldPosition(_forelegVs[i]).add(_tmpV.set(0, 1, .4))),
      body: _bodyV.copy(group.position).add(root.position).add(_tmpV.set(0, 2.5, 0))
    }),
    hud: () => ({
      hp: state.hp, maxHp: MAX_HP, bars: 4, phase: state.phase, fsm: state.fsm,
      forelegHp: Math.max(0, state.forelegHp), staggerCount: state.staggerCount
    })
  };
}

// 迷宮塔遠景規格（boss.md 塔頂 Ø38m＋四石柱＋滾燙淺水溝、
// environment.yaml 外緣鋼鐵護欄、map.yaml top_z 48）：
// 塔頂戰鬥面邏輯在 tower-arena.js；Boss 經 setArena 搬家，塔身模型不重複建。
export const TOWER_SPEC = {
  x: -150, z: -30, arenaDiameterM: 38, arenaFloorY: 43, pillarTopY: 48,
};

// 遠景地標（world-map 輕量整合）：六地標中鬥技場／沃爾普塔已在主場景，
// 補迷宮塔（西）、哈林樹宮（北）、特里布拉村（西北）、萊克西奧圓形主街區（東北）
// 與草原丘陵遠景（驛站已轉生活功能區，見 waystation.js）。地標基座落地靠 terrain.js
// LANDMARK_PADS 台地；遠景道路分段讀 heightAt 貼地，不再是 y≈0 平面被山埋住。
export function buildAegeanBackdrop(THREE, scene, { eco = false, heightAt = null } = {}) {
  const g = new THREE.Group(); scene.add(g);
  const white = new THREE.MeshStandardMaterial({ color: 0xf6f1e2, roughness: .9 });
  const cobalt = new THREE.MeshStandardMaterial({ color: 0x2456a6, roughness: .5 });
  const stone = new THREE.MeshStandardMaterial({ color: 0xd9d2bd, roughness: .95 });
  const green = new THREE.MeshStandardMaterial({ color: 0x6f9a5e, roughness: 1 });
  const trunk = new THREE.MeshStandardMaterial({ color: 0x6e5138, roughness: 1 });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const dummy = new THREE.Object3D();
  const instanced = (geo, mat, spots) => {
    const im = new THREE.InstancedMesh(geo, mat, spots.length);
    spots.forEach((s, i) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(s.rx || 0, s.ry || 0, s.rz || 0);
      dummy.scale.set(s.sx || 1, s.sy || 1, s.sz || 1);
      dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
    });
    g.add(im); return im;
  };
  // 西端迷宮塔（遠景版）：收分塔身＋外擴冠部＋Ø38 塔頂面、四石柱至 48m、
  // 滾燙淺水溝環、鋼鐵護欄；扶壁／窗縫／護欄柱全 InstancedMesh，eco 減窗縫層與欄柱。
  {
    const { x: tx, z: tz, arenaFloorY } = TOWER_SPEC;
    const steel = new THREE.MeshStandardMaterial({ color: 0x39404a, roughness: .45, metalness: .7 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x222b36, roughness: .4 });
    const seg = eco ? 18 : 28;
    add(new THREE.CylinderGeometry(11.8, 15.5, 37, seg), stone, tx, 18.5, tz); // 塔身 0–37
    add(new THREE.CylinderGeometry(18.6, 11.8, 4.8, seg), stone, tx, 39.4, tz); // 冠部外擴 37–41.8
    add(new THREE.CylinderGeometry(19, 19, 1.2, seg), stone, tx, arenaFloorY - .6, tz); // 塔頂面 Ø38，頂 43
    const shaftR = (y) => 15.5 - 3.7 * y / 37;
    instanced(new THREE.BoxGeometry(2.4, 30, 3.4), stone,
      Array.from({ length: 8 }, (_, i) => {
        const a = i / 8 * Math.PI * 2 + Math.PI / 8;
        return { x: tx + Math.cos(a) * 14.6, y: 15, z: tz + Math.sin(a) * 14.6, ry: Math.PI / 2 - a };
      })); // 八道扶壁
    const tiers = eco ? 3 : 5, per = 10, slits = [];
    for (let t = 0; t < tiers; t++) {
      const y = 8 + t * 6.5;
      for (let i = 0; i < per; i++) {
        const a = (i + (t % 2) * .5) / per * Math.PI * 2, r = shaftR(y) + .05;
        slits.push({ x: tx + Math.cos(a) * r, y, z: tz + Math.sin(a) * r, ry: Math.PI / 2 - a });
      }
    }
    instanced(new THREE.BoxGeometry(.85, 2.3, .45), dark, slits); // 窗縫
    add(new THREE.BoxGeometry(.8, 6.4, 4.6), dark, tx + shaftR(3.2) - .1, 3.2, tz); // 東向塔門（朝鬥技場）
    instanced(new THREE.CylinderGeometry(.85, 1, 5, 10), stone,
      Array.from({ length: 4 }, (_, k) => {
        const a = Math.PI / 4 + k * Math.PI / 2;
        return { x: tx + Math.cos(a) * 10.5, y: arenaFloorY + 2.5, z: tz + Math.sin(a) * 10.5 };
      })); // 四石柱 43–48（top_z）
    const moat = add(new THREE.RingGeometry(16.2, 18.1, seg + 12),
      new THREE.MeshStandardMaterial({ color: 0x9fc6c9, roughness: .18, transparent: true, opacity: .8 }),
      tx, arenaFloorY + .04, tz);
    moat.rotation.x = -Math.PI / 2; // 滾燙淺水溝環（遠景只作水面環）
    const railN = eco ? 24 : 40;
    instanced(new THREE.CylinderGeometry(.07, .07, 1.15, 5), steel,
      Array.from({ length: railN }, (_, i) => {
        const a = i / railN * Math.PI * 2;
        return { x: tx + Math.cos(a) * 18.55, y: arenaFloorY + .58, z: tz + Math.sin(a) * 18.55 };
      })); // 護欄柱
    add(new THREE.TorusGeometry(18.55, .07, 5, seg + 16), steel, tx, arenaFloorY + 1.15, tz)
      .rotation.x = Math.PI / 2; // 護欄頂環
  }
  // 骸骨草原的獸骨移到 map-landmarks.js：對齊規劃圖位置，逆風路從肋骨之間穿過
  // 哈林樹宮：巨樹＋藍頂亭
  add(new THREE.CylinderGeometry(2.2, 3.6, 22, 8), trunk, -60, 11, -150);
  { // 樹冠分成七團、各自起伏：遠看是一棵巨樹，近看有前後層次
    const leaf = [green, new THREE.MeshStandardMaterial({ color: 0x86ad6c, roughness: 1 }), new THREE.MeshStandardMaterial({ color: 0x5f8a54, roughness: 1 })];
    [[0, 33, 0, 11, 1], [9, 29, 3, 7.6, 0], [-9, 28.5, 2, 7.8, 0], [2, 28, 9.5, 7.2, 1], [-2, 28.5, -9.5, 7.4, 2], [7.5, 25.5, -7, 5.6, 2], [-7.5, 25.2, 8, 5.4, 0]].forEach(([dx, y, dz, r, m], k) => {
      const g = new THREE.IcosahedronGeometry(r, eco ? 2 : 4), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i) / r, v = p.getY(i) / r, z = p.getZ(i) / r, n = 1 + .11 * Math.sin(x * 6 + k) * Math.sin(z * 6.5 + v * 4) + .06 * Math.sin(v * 11 + x * 5 + k * 2); p.setXYZ(i, x * n * r, v * n * r * .74, z * n * r); }
      g.computeVertexNormals(); add(g, leaf[m], -60 + dx, y, -150 + dz);
    });
  }
  add(new THREE.ConeGeometry(6, 5, 8), cobalt, -60, 24, -138);
  // 特里布拉村已由 tribula.js 實體村落取代（教堂/主巷/傳聞事件），
  // 舊格狀白屋＋全藍頂遠景群移除，避免與真村重疊。
  // 東北舊遠景聚落（中央藍圓頂＋14 棟藍頂白屋）已轉化為山路驛站
  // 生活功能區（waystation.js：主屋休息／水井／補給棚／路牌／探索），
  // 背景圓屋全數移除、改非建築景觀，此處不再建遠景屋群。
  // 舊「草原丘陵」四顆壓扁球體因球心算錯，頂面一直低於地面，從未出現在畫面；
  // 地貌改由 distant.js 裙邊與山脊負責，此處移除。
  // 往迷宮塔與萊克西奧的道路已由 east-plain.js 道路表實體化，此處不再鋪遠景薄板
  dummy.rotation.order = 'XYZ';
  return g;
}
