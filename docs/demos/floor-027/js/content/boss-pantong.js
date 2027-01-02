/**
 * Floor 27 boss — 龍眠守望者・磐瞳 (Pantong, Watcher of the Dragon-Sleep).
 *
 * Faithful to floors/floor-027/boss.md:
 *  - 5 HP bars; demo-scaled HP 46,667 by default (official 420,000 via ctx.bossHp).
 *  - Phase 1 (100–70%) 守望試探: gaze / sweep / heat breath / lowered-head listening.
 *  - Phase 2 (70–40%) 熱氣與震動: stomp / valve burst / bell chaos / charge.
 *  - Phase 3 (40–0%) 驚擾邊緣: roar (1.2 s, interruptible) / triple stomp / hot-mist dive;
 *    breath cycle shortens to 180 s.
 *  - Switch windows: Hold listening seam, post-stomp calm (<40 vibration in Stir),
 *    stagger after missed charge, roar windup, parry.
 *  - 3 AI party members with roles, callouts, HP and contribution colour-coding.
 *  - `Switch!` handoff combo with slow-mo cue, swap-in strike, bonus multiplier, aggro handoff.
 *  - Shatter dissolution → CONGRATULATIONS settlement → ending giant shadow (≈5 s),
 *    strictly without spawning the dragon's body.
 *  - All damaging windups ≥ 0.8 s with S43 ground telegraphs.
 */

import { t } from "./i18n.js";
import { groundY, emitEvent, playSfx, readPosition } from "./breath-system.js";
import { createTelegraph, coversArea } from "./combat.js";

export const PARTY_COLORS = Object.freeze({ player: 0xffd27a, ai1: 0x4cc3ff, ai2: 0x2ee6a6, ai3: 0xc792ff });
export const PARTY_COLOR_HEX = Object.freeze({ player: "#ffd27a", ai1: "#4cc3ff", ai2: "#2ee6a6", ai3: "#c792ff" });

export const BOSS_SKILLS = Object.freeze({
  gaze: { id: "gaze", phase: 1, windup: 1.0, shape: "sector", radius: 18, halfAngle: 0.45, damage: 0, nameKey: "boss.skill.gaze" },
  sweep: { id: "sweep", phase: 1, windup: 0.9, shape: "sector", radius: 8, halfAngle: 1.2, damage: 0.24, nameKey: "boss.skill.sweep", recover: 2.0 },
  breath: { id: "breath", phase: 1, windup: 0.8, shape: "sector", radius: 13, halfAngle: 0.7, damage: 0.28, heat: 30, nameKey: "boss.skill.breath" },
  stomp: { id: "stomp", phase: 2, windup: 1.2, shape: "circle", radius: 23, damage: 0.2, vibration: 15, nameKey: "boss.skill.stomp" },
  valveBurst: { id: "valveBurst", phase: 2, windup: 1.0, shape: "sector", radius: 22, halfAngle: Math.PI / 4, damage: 0.32, heat: 40, nameKey: "boss.skill.valveBurst" },
  bellChaos: { id: "bellChaos", phase: 2, windup: 0.8, shape: "circle", radius: 23, damage: 0, nameKey: "boss.skill.bellChaos" },
  charge: { id: "charge", phase: 2, windup: 1.0, shape: "line", length: 20, width: 4.5, damage: 0.36, nameKey: "boss.skill.charge" },
  roar: { id: "roar", phase: 3, windup: 1.2, shape: "circle", radius: 23, damage: 0.18, nameKey: "boss.skill.roar" },
  tripleStomp: { id: "tripleStomp", phase: 3, windup: 0.8, shape: "circle", radius: 9, damage: 0.22, vibration: 8, nameKey: "boss.skill.tripleStomp" },
  dive: { id: "dive", phase: 3, windup: 1.1, shape: "sector", radius: 12, halfAngle: 0.6, damage: 0.4, nameKey: "boss.skill.dive" },
});

const PHASE_ROTATION = {
  1: ["sweep", "gaze", "breath", "sweep"],
  2: ["stomp", "charge", "valveBurst", "bellChaos"],
  3: ["tripleStomp", "dive", "charge", "stomp"],
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class PantongBoss {
  constructor(ctx = {}, breath, combat, hooks = {}) {
    this.ctx = ctx;
    this.breath = breath;
    this.combat = combat;
    this.hooks = hooks;
    this.THREE = ctx.THREE || null;
    this.scene = ctx.scene || null;
    this.maxHp = Number(ctx.bossHp) > 0 ? Number(ctx.bossHp) : 46667;
    this.officialHp = 420000;
    this.arena = null;
    this.root = null;
    this.events = [];
    this.reset();
  }

  reset() {
    this.active = false;
    this.state = "idle"; // idle | intro | fight | stagger | listen | dying | shatter | settlement | shadow | done
    this.hp = this.maxHp;
    this.phase = 1;
    this.timer = 0;
    this.skillTimer = 3;
    this.rotationIdx = 0;
    this.current = null; // { skill, t, total, area, telegraph, hits, target }
    this.telegraphs = [];
    this.pos = { x: 0, y: 0, z: 0 };
    this.yaw = 0;
    this.staggerTimer = 0;
    this.listenTimer = 0;
    this.listenUsedInHold = false;
    this.seamExposed = false;
    this.roarAt20 = false;
    this.roarFromMeter = false;
    this.chargeMissed = false;
    this.stompCalmArmed = false;
    this.switchWindow = null; // { reason, timer, mult }
    this.switchCount = 0;
    this.switchBuff = 0;
    this.slowmo = 0;
    this.timeScale = 1;
    this.aggro = "player";
    this.aggroMeter = { player: 0, ai1: 0, ai2: 0, ai3: 0 };
    this.contrib = {
      player: { damage: 0, aggro: 0, support: 0 },
      ai1: { damage: 0, aggro: 0, support: 0 },
      ai2: { damage: 0, aggro: 0, support: 0 },
      ai3: { damage: 0, aggro: 0, support: 0 },
    };
    this.lastHitBy = null;
    this.battleTime = 0;
    this.gazeLock = 0;
    this.valves = [0, 1, 2, 3].map((i) => ({ id: i, cooldown: 0, closed: 0, angle: (i * Math.PI) / 2 + Math.PI / 4 }));
    this.branch = null;
    this.firstCycleVent = false;
    this.settlement = null;
    this.sequence = { shatter: 0, settlement: 0, shadow: 0 };
    this.shards = null;
    this.shadow = null;
    this.callouts = [];
    const oldParty = this.party;
    this.party = this._makeParty();
    if (oldParty) this.party.forEach((p, i) => { p.group = oldParty[i].group; p.hpBar = oldParty[i].hpBar; p.hpBg = oldParty[i].hpBg; });
    this.playerAttackCd = 0;
    this.playerSkillCd = 0;
    this.playerRecovery = 0;
    this.tripleLeft = 0;
    this.events.length = 0;
  }

  _makeParty() {
    return ["ai1", "ai2", "ai3"].map((id, i) => ({
      id, nameKey: "party." + id + ".name", roleKey: "party." + id + ".role",
      color: PARTY_COLORS[id], hp: 6200, maxHp: 6200, down: false,
      pos: { x: 0, y: 0, z: 0 }, attackCd: 1 + i * 0.4, healCd: 6, calloutCd: 4 + i * 2,
      group: null, state: "idle", swapFlash: 0,
    }));
  }

  async init() {
    const a = this.breath.getZone("arena") || { x: 0, z: -322, r: 23 };
    this.arena = { x: a.x, z: a.z, r: a.r || 23 };
    this.pos = { x: this.arena.x, y: 0, z: this.arena.z - this.arena.r * 0.45 };
    if (this.THREE && this.scene) this._build();
    return this;
  }

  _mat(color, opts = {}) {
    return new this.THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0.15 }, opts));
  }

  _build() {
    const T = this.THREE;
    this.root = new T.Group();
    this.root.name = "floor27-content-boss";
    this.scene.add(this.root);

    // Pantong: crouching stone-scale beast ~7 m, amber slit pupils, neck bells.
    const boss = new T.Group();
    boss.name = "pantong";
    const stone = this._mat(0x2f3338, { roughness: 0.9 });
    const body = new T.Mesh(new T.SphereGeometry(3.0, 18, 14), stone);
    body.scale.set(1.15, 1.0, 1.25); body.position.y = 3.0;
    const back = new T.Mesh(new T.SphereGeometry(2.6, 14, 10), this._mat(0x3a3f45));
    back.scale.set(1.1, 0.8, 1.0); back.position.set(0, 4.4, -0.8);
    const head = new T.Mesh(new T.SphereGeometry(1.5, 16, 12), stone);
    head.scale.set(1.0, 0.85, 1.2); head.position.set(0, 4.6, 2.4);
    const brow = new T.Mesh(new T.BoxGeometry(2.4, 0.35, 0.6), this._mat(0x26292d));
    brow.position.set(0, 5.3, 3.2);
    const eyeMat = new T.MeshStandardMaterial({ color: 0xffb347, emissive: 0xff9a2a, emissiveIntensity: 1.4 });
    const eyeL = new T.Mesh(new T.SphereGeometry(0.32, 10, 8), eyeMat); eyeL.scale.set(0.55, 1.2, 0.5); eyeL.position.set(-0.55, 4.8, 3.6);
    const eyeR = eyeL.clone(); eyeR.position.x = 0.55;
    const haloMat = new T.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.42, depthWrite: false, blending: T.AdditiveBlending });
    const halo = new T.Mesh(new T.SphereGeometry(0.92, 14, 12), haloMat);
    halo.position.set(0, 4.85, 3.72);
    halo.name = "pantong-amber-halo";
    this.halo = halo;
    this.haloMat = haloMat;
    const armL = new T.Mesh(new T.CapsuleGeometry(0.8, 2.2, 4, 8), stone); armL.position.set(-2.8, 1.8, 1.4); armL.rotation.x = 0.6;
    const armR = armL.clone(); armR.position.x = 2.8;
    const seam = new T.Mesh(new T.TorusGeometry(1.2, 0.08, 6, 20), new T.MeshStandardMaterial({ color: 0xdfe8f0, emissive: 0xbfd8ea, emissiveIntensity: 0.2 }));
    seam.position.set(0, 3.2, 2.6);
    const bells = new T.Group();
    for (let i = 0; i < 5; i++) {
      const bell = new T.Mesh(new T.ConeGeometry(0.18, 0.3, 8), this._mat(0xb08a3e, { metalness: 0.7, roughness: 0.35 }));
      bell.position.set(-0.8 + i * 0.4, 3.6 - Math.sin((i / 4) * Math.PI) * 0.3, 2.9);
      bells.add(bell);
    }
    boss.add(body, back, head, brow, eyeL, eyeR, halo, armL, armR, seam, bells);
    boss.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.boss = boss;
    this.eyes = [eyeL, eyeR];
    this.eyeMat = eyeMat;
    this.head = head;
    this.seam = seam;
    this.bells = bells;
    this.root.add(boss);

    // AI party members (procedural stylised figures)
    const partyColors = { ai1: 0x3d6f9e, ai2: 0x2f8f6a, ai3: 0x7a5fb0 };
    for (const p of this.party) {
      const g = new T.Group();
      g.name = "party-" + p.id;
      const body = new T.Group();
      body.name = "party-fallback";
      const torso = new T.Mesh(new T.CapsuleGeometry(0.26, 0.8, 4, 8), this._mat(partyColors[p.id]));
      torso.position.y = 1.05;
      const headM = new T.Mesh(new T.SphereGeometry(0.15, 10, 8), this._mat(0xe8c8a8));
      headM.position.y = 1.72;
      body.add(torso, headM);
      const ring = new T.Mesh(new T.RingGeometry(0.5, 0.62, 20), new T.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.8, side: T.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03;
      const hpBg = new T.Mesh(new T.PlaneGeometry(1.0, 0.08), new T.MeshBasicMaterial({ color: 0x111111, depthWrite: false }));
      const hp = new T.Mesh(new T.PlaneGeometry(0.96, 0.05), new T.MeshBasicMaterial({ color: p.color, depthWrite: false }));
      hp.position.z = 0.001; hpBg.add(hp); hpBg.position.y = 2.05;
      g.add(body, ring, hpBg);
      p.group = g; p.body = body; p.hpBar = hp; p.hpBg = hpBg;
      this.root.add(g);
    }

    // heat valves at four corners
    this.valveMeshes = this.valves.map((v) => {
      const x = this.arena.x + Math.cos(v.angle) * this.arena.r * 0.9;
      const z = this.arena.z + Math.sin(v.angle) * this.arena.r * 0.9;
      v.x = x; v.z = z;
      const m = new T.Mesh(new T.TorusGeometry(0.5, 0.1, 6, 16), this._mat(0x8a8f96, { metalness: 0.8, roughness: 0.3 }));
      m.position.set(x, groundY(this.ctx, x, z) + 1.0, z);
      this.root.add(m);
      return m;
    });

    // breath dials
    this.root.visible = true;
    this.boss.visible = false;
    for (const p of this.party) p.group.visible = false;
    this._loadPartyModels();
  }

  async _loadPartyModels() {
    const loader = this.ctx.loadModel || this.ctx.modelLoader?.load || this.ctx.loadGLB;
    if (typeof loader !== "function") return;
    const models = {
      ai1: ["npc_kob_shield_guard", "../../shared/models/npcs/npc_kob_shield_guard.glb"],
      ai2: ["npc_intel_ranger", "../../shared/models/npcs/npc_intel_ranger.glb"],
      ai3: ["npc_town_gate_guard", "../../shared/models/npcs/npc_town_gate_guard.glb"],
    };
    for (const p of this.party) {
      const spec = models[p.id];
      if (!spec || !p.group) continue;
      try {
        const res = await loader.call(this.ctx.modelLoader || this.ctx, spec[0], spec[1]);
        const obj = res && (res.scene || res.object || res);
        if (obj && obj.isObject3D) {
          if (p.body) {
            p.body.visible = false;
            p.body.traverse((m) => { m.visible = false; });
          }
          obj.name = "party-model-" + p.id;
          obj.updateWorldMatrix(true, true);
          const box = new this.THREE.Box3().setFromObject(obj);
          if (!box.isEmpty()) obj.position.y -= box.min.y;
          p.group.add(obj);
        } else {
          console.error("[floor027] party model empty", p.id, spec[0]);
        }
      } catch (e) {
        console.error("[floor027] party model load failed", p.id, spec[0], e);
      }
    }
  }

  _push(type, payload) {
    const e = Object.assign({ type }, payload || {});
    this.events.push(e);
    emitEvent(this.ctx, "boss:" + type, e);
  }

  _callout(key, vars) {
    const text = t(key, vars);
    this.callouts.push({ text, life: 3.5 });
    if (this.callouts.length > 4) this.callouts.shift();
    this._push("callout", { text });
  }

  playerPos() {
    const p = (this.hooks.getPlayer && this.hooks.getPlayer()) || this.ctx.player;
    return readPosition(p) || this.breath.playerPos;
  }

  // ------------------------------------------------------------------ start
  start(opts = {}) {
    if (this.active) return false;
    const keep = { settlement: null };
    void keep;
    this.reset();
    this.active = true;
    this.state = "intro";
    if (this.arena) this.pos = { x: this.arena.x, y: 0, z: this.arena.z - this.arena.r * 0.45 };
    this.timer = 3.0;
    this.branch = opts.branch || this.hooks.getBranch?.() || null;
    this.breath.setBranch(this.branch);
    this.breath.inBossRoom = true;
    this.breath.setCycleScale(1);
    if (this.branch === "C") { this.breath.vibration = 40; this.firstCycleVent = true; }
    this.breath.setPhase("hold", 0.5);
    const pp = this.playerPos();
    this.party.forEach((p, i) => {
      p.pos = { x: this.arena.x + (i - 1) * 3, y: 0, z: this.arena.z + this.arena.r * 0.7 };
    });
    void pp;
    if (this.boss) { this.boss.visible = true; this.boss.scale.setScalar(1); }
    for (const p of this.party) if (p.group) p.group.visible = true;
    if (this.combat) this.combat.player.down = false;
    this._push("start", { text: t("boss.entrance"), branch: this.branch, branchText: this.branch ? t("boss.branch." + this.branch) : null });
    playSfx(this.ctx, "boss");
    return true;
  }

  get hpRatio() { return this.hp / this.maxHp; }
  get barsLeft() { return Math.max(0, Math.ceil(this.hpRatio * 5)); }

  _phaseFor(ratio) { return ratio > 0.7 ? 1 : ratio > 0.4 ? 2 : 3; }

  // ------------------------------------------------------------------ damage
  _recordDamage(who, amount) {
    const dealt = Math.min(amount, this.hp);
    this.contrib[who].damage += dealt;
    this.hp = Math.max(0, this.hp - amount);
    this.lastHitBy = who;
    this.aggroMeter[who] += dealt * (who === "ai1" ? 2.2 : 1);
    if (this.hp <= 0) this._beginDefeat();
    return dealt;
  }

  _seamMultiplier(skill) {
    let m = 1;
    if (this.seamExposed || this.state === "stagger") m *= 1.75;
    if (skill && (this.seamExposed || this.state === "stagger")) m *= 1.15; // blunt/skill bonus on seams
    if (this.switchBuff > 0) m *= 1.0;
    return m;
  }

  _inRange(p, range = 9) {
    return Math.hypot(p.x - this.pos.x, p.z - this.pos.z) <= range;
  }

  playerAttack(opts = {}) {
    if (!this.active || this.state === "intro" || this._ending()) return { hit: false, reason: "inactive" };
    if (this.playerAttackCd > 0 || this.playerRecovery > 0) return { hit: false, reason: "cooldown" };
    const p = this.playerPos();
    if (!this._inRange(p, opts.range || 9.5)) return { hit: false, reason: "range" };
    this.playerAttackCd = 0.5;
    const base = Number(this.ctx.playerAttack) || 800;
    const dmg = Math.round(base * this._seamMultiplier(false) * (opts.mult || 1));
    this.breath.addVibration(6, "combat");
    playSfx(this.ctx, "swing");
    const dealt = this._recordDamage("player", dmg);
    this.combat && (this.combat.hitstop = 0.06, this.combat.hitstopCount++);
    playSfx(this.ctx, "hit");
    if (this.current && this.current.skill.id === "roar" && this.current.stage === "windup") this._interruptRoar(dealt, "player");
    this._push("hit", { by: "player", damage: dealt, seam: this.seamExposed });
    this._checkPhase();
    return { hit: true, damage: dealt, seam: this.seamExposed };
  }

  playerSkill(opts = {}) {
    if (!this.active || this.state === "intro" || this._ending()) return { hit: false };
    if (this.playerSkillCd > 0 || this.playerRecovery > 0) return { hit: false, reason: "cooldown" };
    const p = this.playerPos();
    if (!this._inRange(p, opts.range || 10)) return { hit: false, reason: "range" };
    this.playerSkillCd = 3;
    this.playerRecovery = Math.max(0.4, Number(opts.recovery) || 0.8);
    const base = Number(this.ctx.playerAttack) || 800;
    const dmg = Math.round(base * 1.75 * this._seamMultiplier(true));
    this.breath.addVibration(9, "combat");
    const dealt = this._recordDamage("player", dmg);
    if (this.combat) { this.combat.hitstop = 0.065; this.combat.hitstopCount++; }
    if (this.current && this.current.skill.id === "roar" && this.current.stage === "windup") this._interruptRoar(dealt * 1.5, "player");
    this._push("hit", { by: "player", damage: dealt, skill: true, seam: this.seamExposed });
    this._checkPhase();
    return { hit: true, damage: dealt };
  }

  playerParry() {
    if (!this.active || this._ending()) return false;
    if (this.current && this.current.stage === "windup" && this.current.t <= 0.25) {
      this._cancelCurrent();
      this._stagger(2.5, "parry");
      this.contrib.player.support += 200;
      playSfx(this.ctx, "parry");
      this._openSwitch("parry", 3.0, 1.5);
      return true;
    }
    return false;
  }

  _ending() { return ["dying", "shatter", "settlement", "shadow", "done"].includes(this.state); }

  _checkPhase() {
    if (this.hp <= 0) return;
    const np = this._phaseFor(this.hpRatio);
    if (np !== this.phase) {
      this.phase = np;
      this.rotationIdx = 0;
      this._push("phase", { phase: np, text: t("boss.phase" + np) });
      if (np === 3) {
        this.breath.setCycleScale(0.75);
        this._push("phase3Fast", { text: t("breath.phase3Fast") });
      }
    }
    if (this.phase === 3 && !this.roarAt20 && this.hpRatio <= 0.2) {
      this.roarAt20 = true;
      this._startSkill("roar");
    }
  }

  // ------------------------------------------------------------------ switch
  _openSwitch(reason, duration, mult = 1.6) {
    if (this._ending()) return;
    this.switchWindow = { reason, timer: duration, total: duration, mult };
    this._push("switchPrompt", { reason, text: t("switch.prompt"), hint: t("switch.hint"), reasonText: t("switch.reason." + reason) });
  }

  triggerSwitch() {
    if (!this.switchWindow || !this.active || this._ending()) return { ok: false, reason: t("switch.unavailable") };
    const w = this.switchWindow;
    this.switchWindow = null;
    const alive = this.party.filter((p) => !p.down);
    const mate = w.reason === "aggro" || w.reason === "roar"
      ? (alive.find((p) => p.id === "ai1") || alive[0])
      : (alive.find((p) => p.id === "ai2") || alive[0]);
    if (!mate) return { ok: false, reason: t("switch.unavailable") };
    const base = Number(this.ctx.playerAttack) || 800;
    const dmg = Math.round(base * 2.2 * w.mult * (this.seamExposed ? 1.3 : 1));
    const dealt = this._recordDamage(mate.id, dmg);
    this.contrib[mate.id].support += 150;
    this.contrib.player.support += 100;
    this.switchCount++;
    this.slowmo = 0.45;
    mate.swapFlash = 0.6;
    // aggro handoff: tank takes hate, player's aggro share drops
    const prev = this.aggro;
    this.aggro = mate.id === "ai1" ? "ai1" : (this.party[0].down ? mate.id : "ai1");
    this.aggroMeter[this.aggro] += 3000;
    this.aggroMeter.player *= 0.4;
    this.breath.addVibration(3, "combat", t(mate.nameKey));
    if (this.current && this.current.skill.id === "roar" && this.current.stage === "windup") this._interruptRoar(dealt, mate.id);
    this._callout("party." + mate.id + ".callout.switch");
    this._push("switch", { by: mate.id, name: t(mate.nameKey), damage: dealt, mult: w.mult, aggroFrom: prev, aggroTo: this.aggro, reason: w.reason, text: t("switch.success", { name: t(mate.nameKey), mult: w.mult.toFixed(2) }) });
    playSfx(this.ctx, "parry");
    this._checkPhase();
    return { ok: true, by: mate.id, damage: dealt, mult: w.mult, aggroTo: this.aggro };
  }

  _stagger(sec, reason) {
    this.state = "stagger";
    this.staggerTimer = sec;
    this.seamExposed = true;
    this._push("stagger", { duration: sec, reason, text: t("boss.weakSeam") });
    this._openSwitch("stagger", sec, 1.6);
  }

  // ------------------------------------------------------------------ skills
  _targetPos() {
    if (this.aggro !== "player") {
      const p = this.party.find((q) => q.id === this.aggro && !q.down);
      if (p) return p.pos;
    }
    return this.playerPos();
  }

  _pickSkill() {
    const b = this.breath;
    if (this.phase >= 2 && b.vibration >= 100) return null;
    const rot = PHASE_ROTATION[this.phase];
    for (let k = 0; k < rot.length; k++) {
      const id = rot[(this.rotationIdx + k) % rot.length];
      if (id === "gaze" && b.phase !== "inhale") continue;
      if (id === "breath" && b.phase !== "exhale") continue;
      if (id === "dive" && b.phase !== "exhale") continue;
      this.rotationIdx = (this.rotationIdx + k + 1) % rot.length;
      return id;
    }
    this.rotationIdx++;
    return this.phase === 1 ? "sweep" : "charge";
  }

  _areaFor(skill, target) {
    const y = groundY(this.ctx, this.pos.x, this.pos.z);
    const facing = Math.atan2(target.x - this.pos.x, target.z - this.pos.z);
    if (skill.shape === "line") return { x: this.pos.x, y, z: this.pos.z, facing, length: skill.length, width: skill.width };
    if (skill.id === "valveBurst") {
      const q = Math.round(facing / (Math.PI / 2)) * (Math.PI / 2);
      return { x: this.arena.x, y, z: this.arena.z, facing: q, radius: skill.radius, halfAngle: skill.halfAngle };
    }
    if (skill.id === "tripleStomp" || skill.id === "dive") return { x: target.x, y: groundY(this.ctx, target.x, target.z), z: target.z, facing, radius: skill.radius, halfAngle: skill.halfAngle };
    if (skill.shape === "sector") return { x: this.pos.x, y, z: this.pos.z, facing, radius: skill.radius, halfAngle: skill.halfAngle };
    return { x: skill.id === "stomp" || skill.id === "roar" || skill.id === "bellChaos" ? this.arena.x : this.pos.x, y, z: skill.id === "stomp" || skill.id === "roar" || skill.id === "bellChaos" ? this.arena.z : this.pos.z, radius: skill.radius };
  }

  _startSkill(id) {
    if (this.current) this._cancelCurrent();
    const skill = BOSS_SKILLS[id];
    const target = this._targetPos();
    this.yaw = Math.atan2(target.x - this.pos.x, target.z - this.pos.z);
    const area = this._areaFor(skill, target);
    const tele = createTelegraph(this.ctx, { color: skill.damage > 0 ? 0xff3b2f : 0xffb347 });
    tele.show(area);
    this.telegraphs.push(tele);
    const windup = Math.max(skill.damage > 0 || id === "roar" ? 0.8 : 0.6, skill.windup);
    this.current = { skill, t: windup, total: windup, area, telegraph: tele, stage: "windup", hits: 0, interrupt: 0, target: this.aggro };
    this.state = "fight";
    this._push("telegraph", { skill: id, name: t(skill.nameKey), windup, shape: skill.shape, area: Object.assign({}, area), text: t("boss.telegraph." + id), s43: tele.s43 });
    playSfx(this.ctx, id === "roar" ? "boss" : "bell");
    if (id === "roar") this._openSwitch("roar", windup, 1.8);
  }

  _cancelCurrent() {
    if (this.current && this.current.telegraph) this.current.telegraph.cancel();
    this.current = null;
  }

  _interruptRoar(amount, by) {
    const c = this.current;
    if (!c) return;
    c.interrupt += amount;
    if (c.interrupt >= this.maxHp * 0.012) {
      c.telegraph.cancel();
      this.current = null;
      this.switchWindow = null;
      this.contrib[by].support += 500;
      this._push("roarInterrupted", { by, text: t("boss.roarInterrupted") });
      this._stagger(4.0, "roarInterrupted");
    }
  }

  _resolveSkill() {
    const c = this.current;
    if (!c) return;
    const s = c.skill;
    const b = this.breath;
    c.telegraph.land();
    const pp = this.playerPos();
    const airborne = this.hooks.isAirborne ? !!this.hooks.isAirborne() : false;
    const playerHit = coversArea(c.area, pp.x, pp.z);
    const dmgBase = this.combat ? this.combat.player.maxHp : 7630;

    if (s.id === "gaze") {
      if (playerHit && b.phase !== "exhale") {
        b.gazeLocked = 10;
        this._push("gazeLocked", { text: t("boss.gazeLocked") });
        this._openSwitch("aggro", 3.0, 1.4);
      }
    } else if (s.id === "bellChaos") {
      b.bellChaos = 10;
      this._callout("party.ai3.callout.meter", { vib: Math.round(b.vibration) });
    } else if (s.id === "roar") {
      for (const q of this._allTargets()) {
        this._damageTarget(q, dmgBase * s.damage);
      }
      if (this.roarFromMeter) {
        this.hooks.spawnGuardians?.();
        this._push("roarLanded", { text: t("boss.roarLanded") });
        this.roarFromMeter = false;
        this._stagger(3.0, "roarExhausted");
      } else {
        this._stagger(3.0, "roarDone");
      }
    } else {
      let dmg = dmgBase * s.damage;
      if ((s.id === "stomp" || s.id === "tripleStomp") && airborne) dmg *= 0.3;
      if (playerHit) this._damageTarget("player", dmg);
      for (const p of this.party) {
        if (!p.down && coversArea(c.area, p.pos.x, p.pos.z) && Math.random() < 0.5) this._damageTarget(p.id, dmg * 0.6);
      }
      if (s.heat && playerHit) b.addHeat(s.heat);
      if (s.vibration) b.addVibration(s.vibration, "combat", t("boss.name"));
      if (s.id === "sweep" && !playerHit) { this.state = "recover"; this.timer = s.recover; }
      if (s.id === "charge") {
        if (!playerHit) { this.chargeMissed = true; this._stagger(2.5, "chargeMissed"); }
      }
      if (s.id === "stomp" && this.phase >= 2) this.stompCalmArmed = true;
      if (s.id === "tripleStomp") {
        c.hits++;
        if (c.hits < 3) {
          const target = this._targetPos();
          const area = this._areaFor(s, target);
          const tele = createTelegraph(this.ctx);
          tele.show(area);
          this.telegraphs.push(tele);
          this.current = { skill: s, t: s.windup, total: s.windup, area, telegraph: tele, stage: "windup", hits: c.hits, interrupt: 0 };
          this._push("land", { skill: s.id, area: Object.assign({}, c.area), pos: { x: this.pos.x, y: this.pos.y, z: this.pos.z } });
          return;
        }
        this.state = "recover"; this.timer = 3.0;
      }
      if (s.id === "dive") { this.state = "recover"; this.timer = 2.0; b.addHeat(10); }
      if (s.id === "valveBurst") {
        const v = this.valves[Math.floor(Math.random() * 4)];
        v.cooldown = 60; v.closed = 0;
      }
    }
    // Landed skill, for the visual layer (shared boss-fx impact effects). Gameplay is unchanged.
    this._push("land", { skill: s.id, area: Object.assign({}, c.area), pos: { x: this.pos.x, y: this.pos.y, z: this.pos.z } });
    this.current = null;
  }

  _allTargets() { return ["player"].concat(this.party.filter((p) => !p.down).map((p) => p.id)); }

  _damageTarget(who, dmg) {
    if (who === "player") {
      if (this.combat) this.combat.hurtPlayer(Math.round(dmg), { species: "pantong", uid: "boss" });
      else this._push("playerHurt", { damage: Math.round(dmg) });
      return;
    }
    const p = this.party.find((q) => q.id === who);
    if (!p || p.down) return;
    p.hp = Math.max(0, p.hp - dmg);
    if (p.hp <= 0) { p.down = true; this._push("partyDown", { id: p.id, text: t("party.down", { name: t(p.nameKey) }) }); }
  }

  // ------------------------------------------------------------------ valves
  operateValve(index) {
    const v = this.valves[index];
    if (!v || !this.active) return { ok: false };
    if (v.cooldown > 0) return { ok: false, reason: t("boss.valveCooldown") };
    v.cooldown = 60;
    if (this.breath.phase === "exhale") {
      this.breath.ventOpen = false;
      this._push("valve", { index, mode: "blowback" });
    } else {
      v.closed = this.breath.effectivePeriod;
      this._push("valve", { index, mode: "close", text: t("boss.valveClosed") });
    }
    this.contrib.player.support += 120;
    return { ok: true };
  }

  // ------------------------------------------------------------------ AI party
  _updateParty(dt) {
    const b = this.breath;
    for (const p of this.party) {
      if (p.down) { p.hp = Math.min(p.maxHp, p.hp + 0); continue; }
      p.attackCd -= dt;
      p.healCd -= dt;
      p.calloutCd -= dt;
      p.swapFlash = Math.max(0, p.swapFlash - dt);
      // positioning
      let tx, tz;
      const ax = this.arena.x, az = this.arena.z;
      if (p.id === "ai1") { tx = this.pos.x + 3.5; tz = this.pos.z + 4.5; }
      else if (p.id === "ai2") {
        const side = this.seamExposed || this.state === "stagger" ? 4.0 : 7.5;
        tx = this.pos.x - side; tz = this.pos.z + 3.0;
      } else {
        const pp = this.playerPos();
        tx = pp.x + 2.5; tz = pp.z + 2.0;
      }
      // keep inside arena
      const dx = tx - ax, dz = tz - az, d = Math.hypot(dx, dz);
      if (d > this.arena.r - 1.5) { tx = ax + (dx / d) * (this.arena.r - 1.5); tz = az + (dz / d) * (this.arena.r - 1.5); }
      const mx = tx - p.pos.x, mz = tz - p.pos.z, md = Math.hypot(mx, mz);
      if (md > 0.3) { const sp = 4.2; p.pos.x += (mx / md) * Math.min(md, sp * dt); p.pos.z += (mz / md) * Math.min(md, sp * dt); }

      // tank holds aggro when boss targets player and player's aggro is high
      if (p.id === "ai1" && p.attackCd <= 0) {
        p.attackCd = 2.4;
        const dmg = 260;
        this._recordDamage("ai1", dmg);
        this.contrib.ai1.aggro += 600;
        if (this.aggro === "player" && this.aggroMeter.player > 4000) { this.aggro = "ai1"; this._callout("party.ai1.callout.taunt"); }
        if (this.current && this.current.skill.id === "roar" && this.current.stage === "windup") this._interruptRoar(dmg, "ai1");
        this._checkPhase();
      }
      // damage dealer only commits inside windows or when vibration is low
      if (p.id === "ai2" && p.attackCd <= 0) {
        p.attackCd = 1.8;
        const windowOpen = this.seamExposed || this.state === "stagger" || !!this.switchWindow;
        if (windowOpen || b.vibration < 40) {
          const dmg = Math.round(520 * (windowOpen ? 1.75 : 1));
          this._recordDamage("ai2", dmg);
          if (windowOpen) b.addVibration(2, "combat", t(p.nameKey));
          if (this.current && this.current.skill.id === "roar" && this.current.stage === "windup") this._interruptRoar(dmg * 1.5, "ai2");
          this._checkPhase();
        }
      }
      // support heals and reports
      if (p.id === "ai3") {
        // support contribution: holding formation and reading meters for the party
        this.contrib.ai3.support += 12 * dt;
        if (p.healCd <= 0 && this.combat && this.combat.player.hp < this.combat.player.maxHp * 0.7) {
          p.healCd = 9;
          const heal = Math.round(this.combat.player.maxHp * 0.12 * b.healMultiplier);
          this.combat.player.hp = Math.min(this.combat.player.maxHp, this.combat.player.hp + heal);
          this.contrib.ai3.support += heal;
          this._callout("party.ai3.callout.heal");
        }
        for (const q of this.party) if (!q.down && q.hp < q.maxHp * 0.6 && p.healCd <= 0) { q.hp = Math.min(q.maxHp, q.hp + 500); this.contrib.ai3.support += 500; p.healCd = 9; }
        if (p.calloutCd <= 0) {
          p.calloutCd = 14;
          if (b.vibration >= 55) this._callout("party.ai3.callout.meter", { vib: Math.round(b.vibration) });
          else this._callout("party.ai3.callout.phase", { phase: t("breath." + b.nextPhase() + ".name") });
        }
      }
      if (p.id === "ai2" && p.calloutCd <= 0 && this.seamExposed) { p.calloutCd = 12; this._callout("party.ai2.callout.window"); }
      if (this.hp <= 0) break;
    }
  }

  // ------------------------------------------------------------------ defeat sequence
  _beginDefeat() {
    if (this._ending()) return;
    this.hp = 0;
    this._cancelCurrent();
    this.switchWindow = null;
    this.state = "dying";
    this.timer = 2.2;
    this._push("finalVigil", { text: t("boss.skill.finalVigil") + "：" + t("epilogue.finalVigil") });
    playSfx(this.ctx, "bell");
  }

  _buildShards() {
    if (!this.THREE || !this.root) return;
    const T = this.THREE;
    const count = 140;
    const mesh = new T.InstancedMesh(new T.TetrahedronGeometry(0.45), new T.MeshStandardMaterial({ color: 0xff8a3c, emissive: 0xff6a2a, emissiveIntensity: 0.8, transparent: true, opacity: 1, roughness: 0.6 }), count);
    mesh.name = "pantong-shards";
    const data = [];
    for (let i = 0; i < count; i++) {
      const a = i * 2.399963;
      const r = 0.6 + (i % 9) * 0.35;
      data.push({
        ox: Math.cos(a) * r * 0.8, oy: 0.6 + ((i * 37) % 50) / 10, oz: Math.sin(a) * r * 0.8,
        vx: Math.cos(a) * (3 + (i % 5)), vy: 2 + ((i * 13) % 30) / 10, vz: Math.sin(a) * (3 + (i % 5)),
        rot: (i % 7) * 0.4,
      });
    }
    this.shardData = data;
    this.shards = mesh;
    this.dummy = new T.Object3D();
    this.root.add(mesh);
    if (this.boss) this.boss.visible = false;
  }

  _updateShards(progress) {
    if (!this.shards) return;
    const T = this.THREE;
    const d = this.dummy;
    this.shardData.forEach((s, i) => {
      const tt = progress * 2.4;
      d.position.set(this.pos.x + s.ox + s.vx * tt, this.pos.y + s.oy + s.vy * tt - 3.5 * tt * tt, this.pos.z + s.oz + s.vz * tt);
      const sc = Math.max(0.001, 1 - progress);
      d.scale.setScalar(sc);
      d.rotation.set(s.rot + tt * 3, s.rot + tt * 2, 0);
      d.updateMatrix();
      this.shards.setMatrixAt(i, d.matrix);
    });
    this.shards.instanceMatrix.needsUpdate = true;
    if (this.shards.material) this.shards.material.opacity = Math.max(0, 1 - progress * 0.9);
    void T;
  }

  _buildSettlement() {
    const ids = ["player", "ai1", "ai2", "ai3"];
    const score = {};
    let total = 0;
    for (const id of ids) {
      const c = this.contrib[id];
      score[id] = c.damage + c.aggro * 0.25 + c.support * 0.5;
      total += score[id];
    }
    const name = (id) => (id === "player" ? t("party.player") : t("party." + id + ".name"));
    const mvp = ids.slice().sort((a, b) => score[b] - score[a])[0];
    const la = this.lastHitBy || "player";
    const partySize = Number(this.ctx.partySize) || 4;
    const expPool = 1440000, colPool = 198000;
    const members = ids.map((id) => {
      const pct = total > 0 ? score[id] / total : 0.25;
      let exp = Math.round(expPool * pct * (partySize / 36) * (36 / 4) / (partySize / 4) * 1);
      // demo party of 4 shares the pool proportionally to contribution
      exp = Math.round((expPool / partySize) * pct * ids.length);
      let col = Math.round((colPool / partySize) * pct * ids.length);
      if (id === la) exp = Math.round(exp * 1.15);
      return {
        id, name: name(id), color: PARTY_COLOR_HEX[id], colorHex: PARTY_COLORS[id],
        damage: Math.round(this.contrib[id].damage), aggro: Math.round(this.contrib[id].aggro), support: Math.round(this.contrib[id].support),
        score: Math.round(score[id]), pct: +(pct * 100).toFixed(1), exp, col,
        line: t("result.share", { name: name(id), exp, col, pct: (pct * 100).toFixed(1) }),
      };
    });
    const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    const drops = [
      { id: "blackrock", n: rnd(4, 6), key: "result.drop.blackrock" },
      { id: "silverSand", n: rnd(3, 5), key: "result.drop.silverSand" },
      { id: "scale", n: rnd(1, 2), key: "result.drop.scale" },
      { id: "hardwood", n: rnd(2, 4), key: "result.drop.hardwood" },
      { id: "bellShard", n: 1, key: "result.drop.bellShard" },
    ].map((d) => Object.assign(d, { text: t(d.key, { n: d.n }) }));
    this.settlement = {
      banner: "CONGRATULATIONS",
      bannerText: t("result.congratulations"),
      title: t("result.title"),
      boss: t("boss.name"),
      mvp: { id: mvp, name: name(mvp), color: PARTY_COLOR_HEX[mvp], text: t("result.mvp", { name: name(mvp) }) },
      lastAttack: { id: la, name: name(la), color: PARTY_COLOR_HEX[la], text: t("result.lastAttack", { name: name(la) }), bonus: t("result.laBonus"), drop: la === "player" || true ? t("result.laDrop") : null },
      members,
      contributionLabel: t("result.contribution"),
      drops,
      switchCount: this.switchCount,
      switchText: t("result.switchCount", { n: this.switchCount }),
      battleTime: +this.battleTime.toFixed(1),
      timeText: t("result.time", { sec: Math.round(this.battleTime) }),
      pools: { exp: expPool, col: colPool, officialBossHp: this.officialHp },
    };
    if (la === "player" && this.breath) this.breath.setGear({ laBell: true });
    return this.settlement;
  }

  _buildShadow() {
    if (!this.THREE || !this.root) return;
    const T = this.THREE;
    // A vast silhouette passing under the valley mist — a shadow only, never the dragon body.
    const geo = new T.PlaneGeometry(160, 46, 32, 4);
    const mat = new T.MeshBasicMaterial({ color: 0x05080c, transparent: true, opacity: 0, depthWrite: false });
    const mesh = new T.Mesh(geo, mat);
    mesh.name = "ending-giant-shadow";
    mesh.rotation.x = -Math.PI / 2;
    const z = this.arena.z - 10;
    mesh.position.set(this.arena.x - 120, groundY(this.ctx, this.arena.x, z) + 0.4, z);
    this.root.add(mesh);
    const glint = new T.Mesh(new T.SphereGeometry(1.2, 10, 8), new T.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0 }));
    glint.name = "ending-scale-glint";
    glint.position.set(this.arena.x, mesh.position.y + 0.3, z);
    this.root.add(glint);
    this.shadow = mesh;
    this.glint = glint;
  }

  _updateShadow(progress) {
    if (!this.shadow) return;
    const x = this.arena.x - 120 + progress * 240;
    this.shadow.position.x = x;
    const env = Math.sin(Math.PI * clamp(progress, 0, 1));
    this.shadow.material.opacity = 0.75 * env;
    // slow turning: the silhouette rolls, it never resolves into a body
    this.shadow.rotation.z = Math.sin(progress * Math.PI) * 0.08;
    if (this.glint) {
      this.glint.position.x = x + 20;
      const flash = Math.max(0, 1 - Math.abs(progress - 0.5) / 0.06);
      this.glint.material.opacity = flash;
    }
  }

  // ------------------------------------------------------------------ update
  update(dt, state = {}) {
    dt = clamp(Number(dt) || 0, 0, 0.1);
    for (const c of this.callouts) c.life -= dt;
    this.callouts = this.callouts.filter((c) => c.life > 0);
    for (const tele of this.telegraphs) tele.update(dt);
    this.telegraphs = this.telegraphs.filter((x) => x.state !== "hidden" || true).slice(-12);

    if (!this.active && this.state !== "done") { this._syncVisuals(dt); return; }

    // slow-mo cue during Switch
    if (this.slowmo > 0) { this.slowmo -= dt; this.timeScale = 0.35; } else this.timeScale = 1;
    const sdt = dt * this.timeScale;

    this.playerAttackCd = Math.max(0, this.playerAttackCd - dt);
    this.playerSkillCd = Math.max(0, this.playerSkillCd - dt);
    this.playerRecovery = Math.max(0, this.playerRecovery - dt);
    for (const v of this.valves) { v.cooldown = Math.max(0, v.cooldown - dt); v.closed = Math.max(0, v.closed - dt); }

    const b = this.breath;

    switch (this.state) {
      case "intro": {
        this.timer -= dt;
        if (this.timer <= 0) {
          this.state = "fight";
          b.setPhase("inhale", 0);
          this._push("fight", { text: t("boss.phase1") });
        }
        break;
      }
      case "fight":
      case "recover":
      case "listen":
      case "stagger": {
        this.battleTime += sdt;
        if (this.state === "recover") { this.timer -= sdt; if (this.timer <= 0) this.state = "fight"; }
        if (this.state === "stagger") {
          this.staggerTimer -= sdt;
          if (this.staggerTimer <= 0) { this.state = "fight"; this.seamExposed = false; }
        }
        if (this.state === "listen") {
          this.listenTimer -= sdt;
          if (this.listenTimer <= 0 || b.phase !== "hold") { this.state = "fight"; this.seamExposed = false; }
        }

        // phase-driven eye / seam behaviour
        if (b.phase !== "hold") this.listenUsedInHold = false;
        if (this.state === "fight" && b.phase === "hold" && !this.listenUsedInHold && !this.current) {
          this.listenUsedInHold = true;
          this.state = "listen";
          this.listenTimer = this.phase === 1 ? 6 : 5;
          this.seamExposed = true;
          this._push("listen", { text: t("boss.skill.listen") + "：" + t("boss.weakSeam") });
          this._openSwitch("seam", this.listenTimer, 1.75);
          playSfx(this.ctx, "lock");
        }
        // phase 2: calm after stomp if vibration pushed under 40 during Stir
        if (this.stompCalmArmed && b.phase === "stir" && b.vibration < 40 && this.state === "fight" && !this.current) {
          this.stompCalmArmed = false;
          this.state = "listen";
          this.listenTimer = 5;
          this.seamExposed = true;
          this._push("listen", { text: t("boss.weakSeam") });
          this._openSwitch("seam", 5, 1.75);
        }

        // vibration 100 → disturbance roar
        if (b.vibration >= 100 && !this._ending()) {
          b.triggerDisturbance();
          this.roarFromMeter = true;
          this._startSkill("roar");
        }

        // switch window timers & aggro threshold window
        if (this.switchWindow) {
          this.switchWindow.timer -= dt;
          if (this.switchWindow.timer <= 0) this.switchWindow = null;
        } else if (this.aggro === "player" && this.aggroMeter.player > 9000 && this.state === "fight") {
          this._openSwitch("aggro", 3.0, 1.4);
          this.aggroMeter.player = 3000;
        }
        for (const k of Object.keys(this.aggroMeter)) this.aggroMeter[k] = Math.max(0, this.aggroMeter[k] - 150 * sdt);

        // current skill
        if (this.current) {
          const c = this.current;
          c.t -= sdt;
          c.telegraph.progress(1 - Math.max(0, c.t) / c.total);
          if (c.skill.shape !== "circle" && c.skill.id !== "valveBurst" && c.t > c.total * 0.35) {
            const target = this._targetPos();
            const f = Math.atan2(target.x - this.pos.x, target.z - this.pos.z);
            c.area.facing = f;
            c.telegraph.follow({ facing: f });
            this.yaw = f;
          }
          if (c.t <= 0) this._resolveSkill();
        } else if (this.state === "fight") {
          this.skillTimer -= sdt;
          if (this.skillTimer <= 0) {
            const id = this._pickSkill();
            if (id) this._startSkill(id);
            this.skillTimer = this.phase === 1 ? 4.0 : this.phase === 2 ? 3.2 : 2.6;
          }
        }

        // vents: inner ring heat during exhale (branch C keeps them open the first cycle)
        const ventsClosed = this.valves.filter((v) => v.closed > 0).length >= 2;
        b.ventOpen = !ventsClosed && (b.phase === "exhale" || (this.firstCycleVent && this.battleTime < b.period));
        if (this.firstCycleVent && this.battleTime >= b.period) this.firstCycleVent = false;

        this._updateParty(sdt);

        if (this.combat && this.combat.player.down) {
          this._push("wipe", { text: t("combat.playerDown") });
          this.active = false;
          this.state = "idle";
          b.inBossRoom = false;
          this.hooks.onWipe?.();
        }
        break;
      }
      case "dying": {
        this.timer -= dt;
        if (this.boss) this.boss.rotation.x = Math.min(0.25, this.boss.rotation.x + dt * 0.1);
        if (this.timer <= 0) {
          this.state = "shatter";
          this.sequence.shatter = 2.4;
          this._buildShards();
          this._push("shatter", { duration: 2.4 });
          if (this.boss) this.boss.visible = false;
        }
        break;
      }
      case "shatter": {
        this.sequence.shatter -= dt;
        this._updateShards(1 - Math.max(0, this.sequence.shatter) / 2.4);
        if (this.sequence.shatter <= 0) {
          if (this.shards) this.shards.visible = false;
          this.state = "settlement";
          this.sequence.settlement = Number(this.ctx.settlementSeconds) || 6;
          this._buildSettlement();
          this._push("settlement", { settlement: this.settlement, text: "CONGRATULATIONS" });
          this.hooks.onDefeated?.();
          playSfx(this.ctx, "ui");
        }
        break;
      }
      case "settlement": {
        this.sequence.settlement -= dt;
        if (this.sequence.settlement <= 0 || state.skipSettlement) {
          this.state = "shadow";
          this.sequence.shadow = 5.0;
          this._buildShadow();
          this._push("shadow", { duration: 5, text: t("epilogue.shadow"), dragonBodySpawned: false });
          playSfx(this.ctx, "amb_stream");
        }
        break;
      }
      case "shadow": {
        this.sequence.shadow -= dt;
        const prog = 1 - Math.max(0, this.sequence.shadow) / 5;
        this._updateShadow(prog);
        if (this.ctx.camera && !this.ctx.reducedMotion) this.ctx.camera.position.y += Math.sin(prog * 40) * 0.02 * (1 - prog);
        if (this.sequence.shadow <= 0) {
          if (this.shadow) this.shadow.visible = false;
          if (this.glint) this.glint.visible = false;
          this.state = "done";
          this.active = false;
          b.inBossRoom = false;
          b.setCycleScale(1);
          b.ventOpen = false;
          this._push("shadowEnd", { text: t("epilogue.breathCalm") });
          this._push("complete", { text: t("epilogue.handover") });
          this.hooks.onShadowEnd?.();
          for (const p of this.party) if (p.group) p.group.visible = false;
        }
        break;
      }
      default: break;
    }
    this._syncVisuals(dt);
  }

  _syncVisuals(dt) {
    if (!this.THREE || !this.root) return;
    if (this.boss) {
      this.pos.y = groundY(this.ctx, this.pos.x, this.pos.z);
      this.boss.position.set(this.pos.x, this.pos.y, this.pos.z);
      this.boss.rotation.y = this.yaw;
      const ph = this.breath.phase;
      const open = ph === "inhale" ? 1.2 : ph === "hold" ? 0.45 : ph === "exhale" ? 0.15 : 0.8;
      for (const e of this.eyes) e.scale.y = open;
      const charging = !!(this.current && this.current.stage === "windup");
      this.eyeMat.emissiveIntensity = charging ? 3.6 + Math.sin(this.breath.time * 10) * 0.8 : (ph === "inhale" ? 2.4 : 0.9);
      if (this.haloMat) {
        this.haloMat.opacity = charging ? 0.72 + 0.22 * Math.sin(this.breath.time * 8) : (this.phase >= 3 ? 0.58 : this.phase >= 2 ? 0.46 : 0.34);
        if (this.halo) this.halo.scale.setScalar(charging ? 1.35 : 1.0 + this.phase * 0.08);
      }
      if (this.eyes[1]) this.eyes[1].visible = this.phase < 3;
      if (this.eyes[0]) this.eyes[0].scale.x = this.phase >= 2 ? 0.72 : 0.55;
      if (this.head) this.head.position.y = this.state === "listen" || this.state === "dying" ? 3.9 : 4.6;
      if (this.seam) this.seam.material.emissiveIntensity = this.seamExposed ? 1.8 : 0.2;
      if (this.bells) this.bells.rotation.z = Math.sin(this.breath.time * (this.current ? 9 : 2)) * (this.current ? 0.12 : 0.03);
      if (this.state === "dying") this.boss.scale.setScalar(1);
    }
    for (const p of this.party) {
      if (!p.group) continue;
      p.group.position.set(p.pos.x, groundY(this.ctx, p.pos.x, p.pos.z), p.pos.z);
      p.group.rotation.y = Math.atan2(this.pos.x - p.pos.x, this.pos.z - p.pos.z);
      const k = clamp(p.hp / p.maxHp, 0, 1);
      p.hpBar.scale.x = Math.max(0.001, k);
      p.hpBar.position.x = -(1 - k) * 0.48;
      if (this.ctx.camera) p.hpBg.quaternion.copy(this.ctx.camera.quaternion);
      if (p.swapFlash > 0) p.group.scale.setScalar(1 + p.swapFlash * 0.3); else p.group.scale.setScalar(1);
      p.group.visible = p.group.visible && !p.down;
    }
    if (this.valveMeshes) this.valveMeshes.forEach((m, i) => { m.rotation.z += dt * (this.valves[i].cooldown > 0 ? 0 : 0.5); });
  }

  contributionBars() {
    const ids = ["player", "ai1", "ai2", "ai3"];
    const total = ids.reduce((a, id) => a + this.contrib[id].damage, 0);
    return ids.map((id) => ({
      id, name: id === "player" ? t("party.player") : t("party." + id + ".name"),
      color: PARTY_COLOR_HEX[id], damage: Math.round(this.contrib[id].damage),
      share: total > 0 ? this.contrib[id].damage / total : 0,
    }));
  }

  getState() {
    return {
      active: this.active,
      state: this.state,
      name: t("boss.name"),
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      hpRatio: +this.hpRatio.toFixed(4),
      bars: this.barsLeft,
      barsText: t("boss.hpBars", { bar: this.barsLeft }),
      phase: this.phase,
      phaseName: t("boss.phase" + this.phase),
      branch: this.branch,
      seamExposed: this.seamExposed,
      eye: t(this.breath.phase === "inhale" ? "boss.eye.open" : this.breath.phase === "hold" ? "boss.eye.half" : this.breath.phase === "exhale" ? "boss.eye.veiled" : "boss.eye.half"),
      currentSkill: this.current ? { id: this.current.skill.id, name: t(this.current.skill.nameKey), telegraph: t("boss.telegraph." + this.current.skill.id), progress: +(1 - Math.max(0, this.current.t) / this.current.total).toFixed(3), area: Object.assign({}, this.current.area), shape: this.current.skill.shape } : null,
      aggro: this.aggro,
      switchWindow: this.switchWindow ? { open: true, reason: this.switchWindow.reason, reasonText: t("switch.reason." + this.switchWindow.reason), prompt: t("switch.prompt"), hint: t("switch.hint"), remaining: +this.switchWindow.timer.toFixed(2), mult: this.switchWindow.mult } : { open: false },
      switchCount: this.switchCount,
      slowmo: this.slowmo > 0,
      timeScale: this.timeScale,
      party: this.party.map((p) => ({ id: p.id, name: t(p.nameKey), role: t(p.roleKey), color: PARTY_COLOR_HEX[p.id], hp: Math.round(p.hp), maxHp: p.maxHp, down: p.down, position: Object.assign({}, p.pos) })),
      contribution: this.contributionBars(),
      contributionDetail: JSON.parse(JSON.stringify(this.contrib)),
      valves: this.valves.map((v) => ({ id: v.id, cooldown: +v.cooldown.toFixed(1), closed: v.closed > 0 })),
      sequence: { shatter: +Math.max(0, this.sequence.shatter).toFixed(2), settlement: +Math.max(0, this.sequence.settlement).toFixed(2), shadow: +Math.max(0, this.sequence.shadow).toFixed(2) },
      settlement: this.settlement,
      dragonBodySpawned: false,
      callouts: this.callouts.map((c) => c.text),
      battleTime: +this.battleTime.toFixed(1),
    };
  }

  dispose() {
    for (const tele of this.telegraphs) tele.dispose();
    if (this.root && this.scene) {
      this.scene.remove(this.root);
      this.root.traverse((o) => { o.geometry?.dispose?.(); if (o.material) o.material.dispose?.(); });
    }
  }
}

export function createPantongBoss(ctx, breath, combat, hooks) { return new PantongBoss(ctx, breath, combat, hooks); }
export default PantongBoss;
