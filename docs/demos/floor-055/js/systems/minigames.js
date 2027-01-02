/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 世界擴充小遊戲（2026-12-15）
 * 職責：鍛造打鐵節奏、訓練場 30 秒木樁連擊、冰晶挑戰、釣魚
 *       （拋竿/等待/收竿時機條/魚種結算）。由 expansion.js 以 env
 *       注入 kernel/Buff/存檔等依賴，本檔只管小遊戲狀態機。
 * 純計分邏輯在 expansion-logic.js。
 */
import {
  EXP_CFG, timingHit, forgeResult, forgeCombo, reelStep, trainingResult, rollFish,
} from "./expansion-logic.js";

export function createMinigames(env) {
  const kernel = env.kernel;
  let game = null;
  let bobber = null, fishLine = null, splashPool = [];

  /* ---------- 小遊戲共用 ---------- */
  function startTimingGame(g, title, sub, hint) {
    game = g;
    kernel.panelOpen = "xGame";           // 擋移動/攻擊（非 .panel，不會被 closePanels 誤關）
    if (kernel.syncModalUI) kernel.syncModalUI(); // modal-open：藏周邊操作列/鍵盤提示/觸控鈕
    document.querySelector("#xTiming .hint").textContent = hint ||
      "E / 空白鍵 / 點擊　—　指針到中央綠區時敲下（Esc 取消）";
    kernel.xUI.showTiming(title, sub, () => timingPress(), g.type, () => timingRelease());
  }
  function endGame() {
    game = null;
    kernel.xCamOverride = null;           // 還原自由相機
    if (kernel.panelOpen === "xGame") kernel.panelOpen = null;
    if (kernel.syncModalUI) kernel.syncModalUI();
    kernel.xUI.hideTiming();
  }
  function timingRelease() {
    if (game?.type === "fishing" && game.phase === "reel") game.holding = false;
  }
  function timingPress() {
    if (!game) return;
    if (game.type === "forge") forgeStrike();
    else if (game.type === "fishing") fishingPress();
  }

  function startForge() {
    /* 專屬固定特寫（2026-12-16 修右半被牆柱擋）：鍛造鋪開放正面朝 -z
       （前柱列/雙扇門 z=13.4、後牆 z=20.4、東牆 x=-24.8），規格相對鐵砧
       (-30.6,1.05,17.4) 的本地偏移 dx-1.6/dy+1.55/dz+2.1 依正面朝向
       旋轉 180° 換算世界座標為 dx+1.6/dz-2.1 → 機位 (-29.0,2.6,15.3)，
       位於開放正面內側（門柱列之後、東牆之前）；lookAt 鐵砧與熔爐口
       (-34.6,0.95,17.25) 中點 (-32.6,1.0,17.3)，兩者同入畫且射線
       不穿前柱（x=-33.2/-28.8,z=13.4）/東牆/武器架（tests-review2 射線檢查）。 */
    kernel.player.yaw = Math.atan2(-30.6 - kernel.player.pos.x, 17.4 - kernel.player.pos.z);
    kernel.xCamOverride = { pos: [-29.0, 2.6, 15.3], look: [-32.6, 1.0, 17.3] };
    startTimingGame({ type: "forge", scores: [], pos: 0, dir: 1, speed: 1.05 },
      "鍛造 · 溫度條打鐵", "爐火正旺——指針到白熱中心敲下，連續 3 擊好錘觸發連擊判定！",
      "E / 空白鍵 / 點擊　敲錘（Esc 取消）· 連擊越高，金屬音越高、火星越多");
    kernel.sfx("anvil", { pitch: 0.9 });
  }
  function forgeStrike() {
    const hit = timingHit(game.pos);
    game.scores.push(hit.score);
    const combo = forgeCombo(game.scores);
    const names = { perfect: "完美一錘！", good: "好錘", ok: "勉強", miss: "敲歪了" };
    /* 金屬音音高隨連擊上升；火星數量隨連擊與品質增加 */
    if (hit.grade === "miss") kernel.sfx("alert");
    else kernel.sfx("anvil", { pitch: 1 + combo.combo * 0.09 + (hit.grade === "perfect" ? 0.12 : 0) });
    const sparks = (hit.grade === "perfect" ? 34 : hit.grade === "good" ? 20 : hit.grade === "ok" ? 10 : 4)
      + combo.combo * 9;
    kernel.burst(-30.6, 1.25, 17.4, sparks, combo.combo >= 3 ? 0xffe9a8 : 0xffc46a, 3.4, 2.4);
    if (combo.combo === EXP_CFG.forge.comboNeed) {
      kernel.toast("連續 3 擊判定！", "節奏對了——火星四濺，結算加分。保持下去！", 2.2);
      kernel.sfx("crit");
    }
    kernel.shake = Math.max(kernel.shake, hit.grade === "perfect" ? 0.2 : 0.1);
    const pips = game.scores.map(s => s >= 100 ? "★" : s >= 65 ? "●" : s >= 30 ? "○" : "✕").join(" ");
    if (game.scores.length >= EXP_CFG.forge.strikes) {
      const r = forgeResult(game.scores);
      endGame();
      if (r.mul > 1) {
        env.addBuff("forge", `鍛造強化 攻擊+${Math.round((r.mul - 1) * 100)}%`, { atk: r.mul }, EXP_CFG.forge.buffSec);
        kernel.toast(`鍛造完成 · ${r.label}`, `總分 ${r.total}${r.comboTriggered ? "（含連擊判定加分）" : ""}　攻擊 +${Math.round((r.mul - 1) * 100)}%（${EXP_CFG.forge.buffSec} 秒）`, 4);
        kernel.sfx("chime");
      } else {
        kernel.toast("鍛造完成 · 火候不足", `總分 ${r.total}　再練練節奏，布洛克在旁邊搖頭。`, 3.6);
      }
      env.applyBuffs();
    } else {
      game.speed += 0.16;
      kernel.xUI.updateTiming(game.pos,
        `${names[hit.grade]}（+${hit.score}）${combo.combo > 1 ? `　連擊 ×${combo.combo}` : ""}　第 ${game.scores.length + 1} / ${EXP_CFG.forge.strikes} 錘`, pips);
    }
  }

  function startTraining() {
    if (game) return;
    game = { type: "training", left: EXP_CFG.training.sec, hits: 0, combo: 0, best: 0, lastHit: -9 };
    kernel.xUI.showTiming("訓練挑戰 · 木樁連擊", "剩餘時間 30.0 秒　命中 0　連段 0（最高 0）", () => {}, "time");
    document.querySelector("#xTiming .hint").textContent = "左鍵 / J 劍技打假人　·　Esc 放棄挑戰";
    kernel.sfx("chime");
    kernel.toast("訓練挑戰開始", "葛倫教官盯著你的腳步——30 秒！", 2.6);
  }
  function finishTraining(abandoned) {
    const r = trainingResult(game.hits, game.best);
    const hits = game.hits, best = game.best;
    game = null; kernel.xUI.hideTiming();
    if (abandoned) { kernel.toast("訓練挑戰中止", `命中 ${hits} 次。教官：收得回來才算你的。`, 3); return; }
    const granted = kernel.addCol ? kernel.addCol(r.col, { repeat: true }) : r.col;
    kernel.quest.trained = true;
    if (r.buff) env.addBuff("training", "訓練熱身 攻擊+10%", { atk: EXP_CFG.training.mul }, EXP_CFG.training.buffSec);
    kernel.toast(`訓練結算 · ${r.rank} 級`,
      `命中 ${hits} 次　最高連段 ${best}　得分 ${r.score}` +
      (granted ? `　獎勵 ${granted.toLocaleString("en-US")} 柯爾` : (r.col ? "　今日收入已達上限" : "")) +
      (r.buff ? "　攻擊 +10%（150 秒）" : ""), 4.4);
    kernel.sfx("chime"); kernel.refreshHUD(); env.applyBuffs();
  }

  function startIceChallenge() {
    if (game) return;
    env.resetIce();
    game = { type: "ice", left: 45 };
    kernel.xUI.showTiming("冰晶挑戰", "剩餘時間 45.0 秒　冰晶 0 / 10", () => {}, "time");
    document.querySelector("#xTiming .hint").textContent = "冰面低摩擦：提早轉向、善用滑行　·　Esc 放棄";
    kernel.toast("冰晶挑戰開始", "凍結之湖的冰晶在等你——滑起來！", 2.6);
    kernel.sfx("chime");
  }
  function finishIce(abandoned) {
    const got = env.iceSession().size;
    game = null; kernel.xUI.hideTiming();
    if (!abandoned && got >= 10) {
      const iceCol = kernel.addCol ? kernel.addCol(800, { repeat: true }) : 800;
      env.addBuff("ice", "冰湖疾風 移動+14%", { speed: 1.14 }, 180);
      kernel.toast("冰晶挑戰完成！", `10/10 全收集　獎勵 ${iceCol.toLocaleString("en-US")} 柯爾　移動 +14%（180 秒）`, 4.2);
      kernel.sfx("chime"); kernel.refreshHUD(); env.applyBuffs();
    } else {
      kernel.toast(abandoned ? "冰晶挑戰中止" : "時間到", `收集 ${got} / 10 顆冰晶。再試一次，記得提早煞車——雖然冰上煞不住。`, 3.6);
    }
  }

  /* ---------- 釣魚 ---------- */
  function startFishing() {
    const spot = kernel.xPlaces.pond.spot;
    kernel.player.yaw = Math.atan2(-26 - spot.x, -13 - spot.z);
    const a = kernel.rr(0, 6.283), r = kernel.rr(1.2, 3.6);
    /* 專屬固定特寫：棧道東南側看浮標，避開水側欄杆（x=-21.65）與招牌柱 */
    kernel.xCamOverride = { pos: [-18.6, 2.7, -16.6], look: [-26, 0.3, -13] };
    startTimingGame({
      type: "fishing", phase: "cast", t: 0,
      from: { x: spot.x, y: 1.7, z: spot.z },
      target: { x: -26 + Math.cos(a) * r, z: -13 + Math.sin(a) * r },
      biteAt: kernel.rr(EXP_CFG.fishing.biteMin, EXP_CFG.fishing.biteMax),
    }, "釣魚 · 張力條", "拋竿——等浮標下沉，反應越快魚越稀有！",
      "浮標下沉時按住 E / 空白鍵 / 畫面長按收線；張力進紅區就放開，滿格斷線（Esc 取消）");
    kernel.sfx("swing2");
    bobber.visible = true; fishLine.visible = true;
  }
  function fishingPress() {
    if (game.phase === "cast") return;
    if (game.phase === "wait") {
      kernel.toast("收竿太早", "魚被嚇跑了。等浮標下沉、畫面出現「就是現在」再按。", 3);
      kernel.sfx("alert"); endFishing(); return;
    }
    if (game.phase === "bite") {
      /* 反應判定後進入長按收線：按住進度↑張力↑，放開張力↓，滿格斷線 */
      const hit = timingHit(game.pos);
      game.phase = "reel"; game.t = 0; game.holding = true;
      game.reaction = hit.score;
      game.reel = { tension: 0.18, progress: 0 };
      game.peakTension = 0.18;
      kernel.sfx("reel");
      splash(game.target.x, game.target.z);
      kernel.xUI.updateTiming(0.5, "上鉤了！長按收線——張力進紅區就放開洩力！");
      return;
    }
    if (game.phase === "reel") game.holding = true;
  }
  function catchFish() {
    const control = Math.round(Math.max(0, 1 - Math.max(0, game.peakTension - 0.55)) * 30);
    const score = Math.min(100, Math.round(game.reaction * 0.7) + control);
    const night = kernel.nightT > 0.5;
    const fish = rollFish(score, night, Math.random());
    env.state().fish[fish.id] = (env.state().fish[fish.id] || 0) + 1;
    kernel.extFishCaught?.(fish); /* ext55：魚獲庫存/烹飪/每日計數 */
    const fishCol = kernel.addCol ? kernel.addCol(fish.col, { repeat: true }) : fish.col;
    const stars = "★".repeat(fish.rarity + 1);
    kernel.toast(`釣到了 · ${fish.name} ${stars}`,
      `${fish.desc}　反應 ${game.reaction} · 張力控制 +${control}　賣出 ${fishCol.toLocaleString("en-US")} 柯爾（圖鑑 ×${env.state().fish[fish.id]}）`, 4.6);
    kernel.sfx(fish.rarity >= 2 ? "crit" : "chime");
    kernel.burst(game.target.x, 0.7, game.target.z, 26, 0x9fd4f0, 2.6, 2.6);
    env.save(); kernel.refreshHUD();
    endFishing();
  }
  function endFishing() {
    bobber.visible = false; fishLine.visible = false;
    endGame();
  }
  function updateFishing(dt) {
    game.t += dt;
    const spot = kernel.xPlaces.pond.spot;
    if (game.phase === "cast") {
      const k = Math.min(1, game.t / 0.75);
      bobber.position.set(
        game.from.x + (game.target.x - game.from.x) * k,
        game.from.y + (0.24 - game.from.y) * k + Math.sin(k * Math.PI) * 1.7,
        game.from.z + (game.target.z - game.from.z) * k);
      kernel.xUI.updateTiming(k, "拋竿中……");
      if (k >= 1) {
        game.phase = "wait"; game.t = 0;
        splash(game.target.x, game.target.z);
        kernel.sfx("step");
      }
    } else if (game.phase === "wait") {
      bobber.position.set(game.target.x, 0.24 + Math.sin(env.now() * 2.6) * 0.05, game.target.z);
      kernel.xUI.updateTiming(0.5 + Math.sin(env.now() * 1.4) * 0.04, "等待魚訊……浮標在輕輕晃");
      if (game.t >= game.biteAt) {
        game.phase = "bite"; game.t = 0; game.pos = 0;
        kernel.sfx("alert"); splash(game.target.x, game.target.z);
        kernel.xUI.updateTiming(0, "就是現在！指針到中央時收竿！");
      }
    } else if (game.phase === "bite") {
      game.pos = game.t / EXP_CFG.fishing.biteWindow;
      /* 浮標明確下沉 + 抖動，反應窗看得見 */
      bobber.position.y = 0.24 - Math.min(1, game.t * 5) * 0.2 + Math.sin(env.now() * 22) * 0.035;
      kernel.xUI.updateTiming(Math.min(1, game.pos), "浮標下沉了！就是現在——按住收線！");
      if (game.pos >= 1) {
        kernel.toast("魚跑了", "反應慢了半拍，浮標重新浮起。月光鰻在水下笑你。", 3);
        kernel.sfx("alert"); endFishing(); return;
      }
    } else if (game.phase === "reel") {
      const pull = 0.5 + 0.5 * Math.sin(env.now() * 2.7 + game.target.x);
      game.reel = reelStep(game.reel, !!game.holding, dt, pull);
      game.peakTension = Math.max(game.peakTension, game.reel.tension);
      bobber.position.y = 0.08 + Math.sin(env.now() * 16) * 0.06;
      bobber.position.x = game.target.x + Math.sin(env.now() * 3.1) * 0.22 * (1 - game.reel.progress);
      bobber.position.z = game.target.z + Math.cos(env.now() * 2.6) * 0.22 * (1 - game.reel.progress);
      const danger = game.reel.tension >= EXP_CFG.fishing.tensionSafe;
      kernel.xUI.updateTiming(0.5 + (game.reel.tension - 0.5) * 0.9,
        danger ? "張力紅區！放開洩力，別斷線！" :
          `收線中…進度 ${Math.round(game.reel.progress * 100)}%${game.holding ? "" : "（按住繼續收）"}`);
      kernel.xUI.setMeter(game.reel.tension, danger);
      if (game.reel.broken) {
        kernel.toast("斷線了", "張力滿格，魚帶著鉤子跑了。下次紅區就放開。", 3.2);
        kernel.sfx("iceCrack"); endFishing(); return;
      }
      if (game.reel.done) { catchFish(); return; }
    }
    if (kernel.xCamOverride) kernel.xCamOverride.look = [bobber.position.x, 0.35, bobber.position.z];
    const pts = [new kernel.V3(spot.x, 1.75, spot.z), bobber.position.clone()];
    fishLine.geometry.setFromPoints(pts);
  }
  function splash(x, z) {
    const s = splashPool.find(p => p.t <= 0) || splashPool[0];
    s.t = 0.85; s.m.visible = true; s.m.position.set(x, 0.27, z); s.m.scale.setScalar(0.4);
  }

  function update(dt) {
    if (game?.type === "forge") {
      game.pos += game.dir * game.speed * dt;
      if (game.pos > 1) { game.pos = 1; game.dir = -1; }
      if (game.pos < 0) { game.pos = 0; game.dir = 1; }
      kernel.xUI.updateTiming(game.pos);
    } else if (game?.type === "fishing") {
      updateFishing(dt);
    } else if (game?.type === "training") {
      game.left -= dt;
      kernel.xUI.updateTiming(Math.max(0, game.left / EXP_CFG.training.sec),
        `剩餘時間 ${Math.max(0, game.left).toFixed(1)} 秒　命中 ${game.hits}　連段 ${game.combo}（最高 ${game.best}）`);
      if (game.left <= 0) finishTraining(false);
    } else if (game?.type === "ice") {
      game.left -= dt;
      kernel.xUI.updateTiming(Math.max(0, game.left / 45),
        `剩餘時間 ${Math.max(0, game.left).toFixed(1)} 秒　冰晶 ${env.iceSession().size} / 10`);
      if (game.left <= 0) finishIce(false);
    }
  }

  function initProps() {
    bobber = new kernel.THREE.Mesh(new kernel.THREE.SphereGeometry(0.13, 12, 10),
      kernel.std({ color: 0xd63a2e, emissive: 0x7a140e, emissiveIntensity: .7, roughness: .4 }));
    bobber.visible = false; kernel.scene.add(bobber);
    fishLine = new kernel.THREE.Line(
      new kernel.THREE.BufferGeometry(),
      new kernel.THREE.LineBasicMaterial({ color: 0xe8f2f8, transparent: true, opacity: .75 }));
    fishLine.visible = false; fishLine.frustumCulled = false; kernel.scene.add(fishLine);
    for (let i = 0; i < 4; i++) {
      const m = new kernel.THREE.Mesh(new kernel.THREE.RingGeometry(0.3, 0.42, 26),
        new kernel.THREE.MeshBasicMaterial({ color: 0xd8f0fc, transparent: true, opacity: 0, side: kernel.THREE.DoubleSide, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.visible = false; kernel.scene.add(m);
      splashPool.push({ m, t: 0 });
    }
  }

  function updateSplash(dt) {
    for (const s of splashPool) {
      if (s.t <= 0) continue;
      s.t -= dt;
      s.m.scale.setScalar(0.4 + (0.85 - s.t) * 2.6);
      s.m.material.opacity = Math.max(0, s.t);
      if (s.t <= 0) s.m.visible = false;
    }
  }

  return {
    initProps, update, updateSplash, timingPress, timingRelease,
    startForge, startTraining, startIceChallenge, startFishing,
    finishIce, finishTraining,
    type: () => game?.type || null,
    active: () => !!game,
    cancel() {
      if (!game) return;
      if (game.type === "fishing") endFishing();
      else if (game.type === "training") finishTraining(true);
      else if (game.type === "ice") finishIce(true);
      else endGame();
    },
    countDummy(before) {
      if (game?.type !== "training") return;
      const hitDummy = kernel.dummies.some((d, i) => d.wob >= 1 && before[i] < 1);
      if (hitDummy) {
        game.combo = (env.now() - game.lastHit < 1.7) ? game.combo + 1 : 1;
        game.lastHit = env.now();
        game.hits++; game.best = Math.max(game.best, game.combo);
      }
    },
  };
}
