/**
 * Floor 27 NPCs & quests — 6 NPCs placed in free-roam 3D zones, 1 main quest
 * 《沉睡與守望》 + 4 side quests 《夜裡的守望鈴》《沒有寄出的信》《溪水為什麼變燙》
 * 《銀沙與黑岩》, rumor board, and Gold Rule 7 persistent scene-state changes.
 *
 * Interaction model (driven by the controller / core):
 *   interact()            – talk to nearest NPC / use nearest world object
 *   choose(optionId)      – pick a dialogue option (accept, branch, forecast…)
 *   notify(kind, data)    – world events: kill, bossDefeated, disturbance, watchFail
 */

import { t, getLang, onLangChange } from "./i18n.js";
import { groundY, emitEvent, playSfx, readPosition, PHASE_IDS } from "./breath-system.js";

export const NPC_DEFS = Object.freeze([
  { id: "shen", zone: "town", spot: "watchtower", x: -24, z: 52, color: 0x3f6b8a, accent: 0xd8b25e, height: 1.74, model: "npc_swordsman_corin" },
  { id: "awu", zone: "town", spot: "thermo", x: 22, z: 56, color: 0x7a5a8a, accent: 0xffb3d9, height: 1.66, model: "npc_intel_ranger" },
  { id: "tao", zone: "town", spot: "forge", x: -34, z: 84, color: 0x8a4a2e, accent: 0xc9a24d, height: 1.64, model: "npc_blacksmith_marla" },
  { id: "bai", zone: "town", spot: "inn", x: 30, z: 86, color: 0xe8e0cc, accent: 0xb84a2e, height: 1.66, model: "npc_potion_crystal_merchant" },
  { id: "lu", zone: "town", spot: "guild", x: 8, z: 100, color: 0x3f7a5a, accent: 0x9fd8c8, height: 1.58, model: "npc_intel_ranger" },
  { id: "gu", zone: "town", spot: "guild", x: -6, z: 104, color: 0x3a3f5a, accent: 0xc7b3ff, height: 1.74, model: "npc_swordsman_corin" },
]);

/** Optional shared NPC models (manifest floors_usable checked at runtime by the loader if provided). */
export const NPC_MODEL_PATHS = Object.freeze({
  npc_swordsman_corin: "../../shared/models/npcs/npc_swordsman_corin.glb",
  npc_blacksmith_marla: "../../shared/models/npcs/npc_blacksmith_marla.glb",
  npc_town_gate_guard: "../../shared/models/npcs/npc_town_gate_guard.glb",
  npc_intel_ranger: "../../shared/models/npcs/npc_intel_ranger.glb",
  npc_female_blacksmith_classic: "../../shared/models/npcs/npc_female_blacksmith_classic.glb",
  npc_potion_crystal_merchant: "../../shared/models/npcs/npc_potion_crystal_merchant.glb",
  npc_kob_shield_guard: "../../shared/models/npcs/npc_kob_shield_guard.glb",
});

export const QUEST_DEFS = Object.freeze({
  main: { id: "main", questId: "quest-f027-main-sleep-and-vigil", titleKey: "quest.main.title", type: "main", giver: "shen", reward: { exp: 13000, col: 3500 } },
  vigil: { id: "vigil", questId: "quest-f027-vigil-bell", titleKey: "quest.vigil.title", type: "side", giver: "shen", reward: { exp: 14500, col: 2800 } },
  letter: { id: "letter", questId: "quest-f027-unsent-letter", titleKey: "quest.letter.title", type: "side", giver: "bai", reward: { exp: 17500, col: 4200, item: "item.letter" } },
  hot: { id: "hot", questId: "quest-f027-hot-creek", titleKey: "quest.hot.title", type: "side", giver: "awu", reward: { exp: 15500, col: 3200 } },
  silver: { id: "silver", questId: "quest-f027-silver-sand", titleKey: "quest.silver.title", type: "side", giver: "tao", reward: { exp: 16500, col: 3800 } },
});

export const RUMOR_KEYS = Object.freeze(["rumor.hiddenBoss", "rumor.covenantCanon", "rumor.bossDragon", "rumor.exhaleSafe", "rumor.silverMass"]);

const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class NpcQuestSystem {
  constructor(ctx = {}, breath, hooks = {}) {
    this.ctx = ctx;
    this.breath = breath;
    this.hooks = hooks; // { combat, boss, getPlayer }
    this.THREE = ctx.THREE || null;
    this.scene = ctx.scene || null;
    this.root = null;
    this.interactRadius = Number(ctx.interactRadius) || 3.6;

    const overrides = ctx.npcPositions || {};
    this.npcs = NPC_DEFS.map((d) => {
      const o = overrides[d.id] || {};
      const home = { x: o.x ?? d.x, y: o.y ?? 0, z: o.z ?? d.z };
      return Object.assign({}, d, { home, pos: Object.assign({}, home), facing: 0, group: null, marker: null, label: null, visible: true, phaseOff: Math.random() * 6 });
    });

    this.objects = [];
    this.flags = {};
    this.sceneState = {};
    this.sceneChanges = [];
    this.inventory = {};
    this.wallet = { exp: 0, col: 0 };
    this.dialogue = null;
    this.events = [];
    this.nightForced = null;

    const q = (id) => ({ id, status: "available", step: "S0", branch: null, data: {} });
    this.quests = { main: q("main"), vigil: q("vigil"), letter: q("letter"), hot: q("hot"), silver: q("silver") };
    this.quests.main.step = "S0_arrival";
    this.quests.main.data = { phaseSeen: {}, vibPeak: 0, vibDecayed: false, heatPeak: 0, heatCooled: false, survey: {}, records: {}, measured: {}, corridorBell: false, corridorVent: false, disputeOpened: false };
    this.quests.vigil.step = "S0_available";
    this.quests.vigil.data = { watch: 0, watchActive: false, heard: false };
    this.quests.letter.step = "S0_available";
    this.quests.letter.data = { understood: null, heard: false };
    this.quests.hot.step = "S0_available";
    this.quests.hot.data = { method: null, heard: false, measureT: 0 };
    this.quests.silver.step = "S0_available";
    this.quests.silver.data = { sand: 0, rock: 0, sandT: 0, rockT: 0, heard: false };

    this._unsubLang = onLangChange(() => this._refreshLabels());
  }

  // ---------------------------------------------------------------- init
  async init() {
    this._defineObjects();
    if (this.THREE && this.scene) {
      this.root = new this.THREE.Group();
      this.root.name = "floor27-content-npcs-quests";
      this.scene.add(this.root);
      for (const n of this.npcs) this._buildNpc(n);
      for (const o of this.objects) this._buildObject(o);
    }
    await Promise.all(this.npcs.map((n) => this._placeModel(n)));
    this.breath.anomaly = 4; // creek runs 3–5°C hot until 《溪水為什麼變燙》 is resolved
    return this;
  }

  _defineObjects() {
    const add = (o) => { this.objects.push(Object.assign({ r: 3.2, kind: "inspect", visible: true }, o)); };
    add({ id: "bulletin", x: 4, z: 64, kind: "rumors", color: 0xb08a4a });
    add({ id: "record_chart", x: 24, z: 53, color: 0xd8c8a0, r: 2.6 });
    add({ id: "record_log", x: -27, z: 50, color: 0xd8c8a0, r: 2.6 });
    add({ id: "record_ledger", x: 33, z: 84, color: 0xd8c8a0, r: 2.6 });
    add({ id: "letter_wall", x: 31, z: 88, color: 0xe8dcc0, r: 2.8 });
    add({ id: "shoal_survey", x: 0, z: -8, color: 0x7fd4ff });
    add({ id: "pine_watch", x: -62, z: -60, color: 0x9fd8c8, r: 6 });
    add({ id: "silver_sand", x: 58, z: -72, kind: "collect", color: 0xdfe8f0, r: 7 });
    add({ id: "blackrock_ore", x: -28, z: -142, kind: "collect", color: 0x3a3f48, r: 8 });
    add({ id: "measure_pine", x: -56, z: -70, color: 0xc792ff });
    add({ id: "creek_measure", x: 30, z: -40, color: 0x7fd4ff, r: 4 });
    add({ id: "hot_pipe", x: -8, z: -160, color: 0xff7a3c });
    add({ id: "hot_pool", x: 4, z: -166, color: 0xff9a5a, r: 4 });
    add({ id: "mist_wall", x: 0, z: -200, color: 0x6a7078, r: 5 });
    add({ id: "hunter_hut", x: 104, z: -104, color: 0x8a6b4a, r: 4 });
    add({ id: "corridor_bell", x: 0, z: -240, color: 0xd8b25e, r: 4 });
    add({ id: "corridor_vent", x: 0, z: -264, color: 0xff7a3c, r: 4 });
    add({ id: "boss_gate", x: 0, z: -296, color: 0x8a6a3a, r: 5 });
    const zmap = this.ctx.objectPositions || {};
    for (const o of this.objects) if (zmap[o.id]) Object.assign(o, zmap[o.id]);
  }

  _mat(color, opts = {}) {
    const T = this.THREE;
    return new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.8, metalness: 0.05 }, opts));
  }

  _buildNpc(n) {
    const T = this.THREE;
    const g = new T.Group();
    g.name = "npc-" + n.id;
    const body = new T.Group();
    body.name = "fallback-body";
    const h = n.height;
    const torso = new T.Mesh(new T.CapsuleGeometry(0.24, h * 0.42, 4, 10), this._mat(n.color));
    torso.position.y = h * 0.55;
    const head = new T.Mesh(new T.SphereGeometry(h * 0.075, 14, 10), this._mat(0xe8c8a8));
    head.position.y = h * 0.93;
    const legs = new T.Mesh(new T.CylinderGeometry(0.17, 0.2, h * 0.42, 8), this._mat(0x2a2f36));
    legs.position.y = h * 0.21;
    const sash = new T.Mesh(new T.TorusGeometry(0.25, 0.035, 6, 16), this._mat(n.accent, { metalness: 0.4 }));
    sash.rotation.x = Math.PI / 2;
    sash.position.y = h * 0.5;
    body.add(torso, head, legs, sash);
    body.traverse((m) => { if (m.isMesh) { m.castShadow = true; } });
    g.add(body);
    n.body = body;

    const marker = new T.Mesh(new T.OctahedronGeometry(0.16), new T.MeshBasicMaterial({ color: 0xffd27a }));
    marker.position.y = h + 0.55;
    marker.name = "quest-marker";
    g.add(marker);
    n.marker = marker;

    const label = this._makeLabel(() => t("npc." + n.id + ".name") + "・" + t("npc." + n.id + ".role"));
    if (label) { label.position.y = h + 0.36; g.add(label); n.label = label; }

    const ring = new T.Mesh(new T.RingGeometry(0.55, 0.68, 24), new T.MeshBasicMaterial({ color: n.accent, transparent: true, opacity: 0.55, side: T.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    g.add(ring);

    g.position.set(n.pos.x, groundY(this.ctx, n.pos.x, n.pos.z), n.pos.z);
    this.root.add(g);
    n.group = g;
  }

  _makeLabel(textFn) {
    const T = this.THREE;
    if (typeof this.ctx.createLabel === "function") {
      try { const l = this.ctx.createLabel(textFn()); if (l) { l.userData.f27Text = textFn; return l; } } catch (e) { console.error("[floor027] createLabel failed", e); }
    }
    if (typeof document === "undefined" || !T.Sprite || !T.CanvasTexture) return null;
    try {
      const c = document.createElement("canvas");
      c.width = 256; c.height = 64;
      const tex = new T.CanvasTexture(c);
      const spr = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      spr.scale.set(1.8, 0.45, 1);
      spr.userData.f27Text = textFn;
      spr.userData.f27Canvas = c;
      this._paintLabel(spr);
      return spr;
    } catch (e) { console.error("[floor027] NPC label sprite failed", e); return null; }
  }

  _paintLabel(spr) {
    const c = spr.userData.f27Canvas;
    if (!c) return;
    const g = c.getContext("2d");
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = "rgba(10,20,26,0.55)";
    g.fillRect(8, 10, 240, 44);
    g.fillStyle = "#ffe6b0";
    g.font = "22px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(spr.userData.f27Text(), 128, 33);
    if (spr.material.map) spr.material.map.needsUpdate = true;
  }

  _refreshLabels() {
    const all = this.npcs.map((n) => n.label).concat(this.objects.map((o) => o.label)).filter(Boolean);
    for (const l of all) {
      if (l.userData && l.userData.f27Canvas) this._paintLabel(l);
      else if (typeof this.ctx.updateLabel === "function" && l.userData?.f27Text) this.ctx.updateLabel(l, l.userData.f27Text());
    }
  }

  _groundNpcModel(obj, n) {
    const T = this.THREE;
    if (!T || !obj) return;
    obj.updateWorldMatrix(true, true);
    const box = new T.Box3().setFromObject(obj);
    if (box.isEmpty()) return;
    const height = Math.max(0.001, box.max.y - box.min.y);
    const want = n.height || 1.7;
    if (Math.abs(height - want) > 0.04) obj.scale.multiplyScalar(want / height);
    obj.updateWorldMatrix(true, true);
    box.setFromObject(obj);
    obj.position.y -= box.min.y;
    obj.updateWorldMatrix(true, true);
  }

  async _placeModel(n) {
    const loader = this.ctx.loadModel || this.ctx.modelLoader?.load || this.ctx.loadGLB;
    if (typeof loader !== "function" || !n.group) return;
    const path = NPC_MODEL_PATHS[n.model];
    if (!path) {
      console.error("[floor027] missing NPC model path", n.id, n.model);
      return;
    }
    try {
      const res = await loader.call(this.ctx.modelLoader || this.ctx, n.model, path, n.id);
      const obj = res && (res.scene || res.object || res);
      if (obj && obj.isObject3D) {
        if (n.body) {
          n.body.visible = false;
          n.body.traverse((m) => { m.visible = false; });
        }
        obj.name = "model-" + n.model;
        this._groundNpcModel(obj, n);
        n.group.add(obj);
        n.modelLoaded = n.model;
        n.group.userData.npcModel = n.model;
        // Bind skeletal AnimationMixer for animated shared NPCs (Idle / Talk / Walk / Wave)
        const clips = Array.isArray(res?.animations) ? res.animations : [];
        if (clips.length && this.THREE?.AnimationMixer) {
          const mixer = new this.THREE.AnimationMixer(obj);
          const actions = {};
          for (const clip of clips) {
            const key = String(clip.name || "").trim().toLowerCase();
            if (!key) continue;
            const act = mixer.clipAction(clip);
            if (key === "wave") {
              act.setLoop(this.THREE.LoopOnce, 1);
              act.clampWhenFinished = true;
            }
            actions[key] = act;
          }
          n.mixer = mixer;
          n.actions = actions;
          n.activeAnim = null;
          n.waveCooldown = 0;
          n.wavePlayed = false;
          n.waveElapsed = 0;
          n.waveDuration = actions.wave ? Math.max(0.8, actions.wave.getClip().duration || 1.6) : 1.6;
          mixer.addEventListener("finished", (ev) => {
            if (actions.wave && ev.action === actions.wave && n.activeAnim === "wave") {
              n.wavePlayed = true;
              n.waveCooldown = 14.0;
              this._transitionNpcAnim(n, "idle", 0.3);
            }
          });
          n.group.userData.npcAnimations = Object.keys(actions);
          if (actions.idle) {
            actions.idle.play();
            mixer.update(Math.random() * 1.5);
            n.activeAnim = "idle";
            n.group.userData.npcActiveAnim = "idle";
          }
        }
      } else {
        console.error("[floor027] NPC model returned empty", n.id, n.model, path);
      }
    } catch (e) {
      console.error("[floor027] NPC model load failed", n.id, n.model, path, e);
    }
  }

  _buildObject(o) {
    const T = this.THREE;
    const g = new T.Group();
    g.name = "obj-" + o.id;
    let mesh;
    if (o.id === "bulletin") mesh = new T.Mesh(new T.BoxGeometry(2.2, 1.5, 0.12), this._mat(o.color));
    else if (o.id === "letter_wall") mesh = new T.Mesh(new T.BoxGeometry(2.6, 1.8, 0.1), this._mat(0x6b4a32));
    else if (o.kind === "collect") mesh = new T.Mesh(new T.DodecahedronGeometry(0.45), this._mat(o.color, { metalness: 0.3, roughness: 0.5 }));
    else if (o.id === "hunter_hut") mesh = new T.Mesh(new T.ConeGeometry(2.4, 3, 4), this._mat(o.color));
    else if (o.id === "boss_gate") {
      // Orient double iron-bound stone gate perpendicular to the X-axis Dragon Corridor.
      const gateGrp = new T.Group();
      const slab = new T.Mesh(new T.BoxGeometry(0.85, 7.6, 8.2), this._mat(0x4b5c6e, { metalness: 0.42, roughness: 0.62 }));
      const seam = new T.Mesh(new T.BoxGeometry(0.95, 7.4, 0.22), this._mat(0x283440, { metalness: 0.68, roughness: 0.42 }));
      const seal = new T.Mesh(new T.BoxGeometry(0.98, 0.35, 3.6), this._mat(0x7fd4ff, { emissive: 0x3b8ec4, emissiveIntensity: 0.9, roughness: 0.25 }));
      seal.position.y = 0.6;
      gateGrp.add(slab, seam, seal);
      mesh = gateGrp;
    } else if (o.id === "shoal_survey") {
      mesh = new T.Mesh(new T.OctahedronGeometry(0.32, 0), this._mat(0x8be2ff, { emissive: 0x388ac2, emissiveIntensity: 0.75, roughness: 0.22, metalness: 0.15 }));
    } else mesh = new T.Mesh(new T.CylinderGeometry(0.35, 0.45, 1.1, 8), this._mat(o.color));
    mesh.position.y = o.id === "bulletin" ? 1.4 : o.id === "letter_wall" ? 1.6 : o.id === "boss_gate" ? 3.8 : o.id === "hunter_hut" ? 1.5 : o.id === "shoal_survey" ? 0.75 : 0.55;
    mesh.castShadow = true;
    g.add(mesh);
    o.mesh = mesh;
    const glow = new T.Mesh(new T.RingGeometry(0.7, 0.85, 20), new T.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.0, side: T.DoubleSide }));
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.04;
    g.add(glow);
    o.glow = glow;
    g.position.set(o.x, groundY(this.ctx, o.x, o.z), o.z);
    this.root.add(g);
    o.group = g;
  }

  // ---------------------------------------------------------------- helpers
  playerPos() {
    const p = (this.hooks.getPlayer && this.hooks.getPlayer()) || this.ctx.player;
    return readPosition(p) || this.breath.playerPos;
  }

  npc(id) { return this.npcs.find((n) => n.id === id); }
  obj(id) { return this.objects.find((o) => o.id === id); }

  _push(type, payload) {
    const e = Object.assign({ type }, payload || {});
    this.events.push(e);
    emitEvent(this.ctx, "quest:" + type, e);
  }

  setFlag(flag, v = true) {
    if (this.flags[flag] === !!v) return;
    this.flags[flag] = !!v;
    this.breath.setFlag(flag, v);
    this._push("flag", { flag, value: !!v });
  }

  /** Gold Rule 7: record a persistent scene change and notify core. */
  sceneChange(id, patch, textKey) {
    Object.assign(this.sceneState, patch || {});
    const change = { id, patch: Object.assign({}, patch), text: textKey ? t(textKey) : id, textKey: textKey || null };
    this.sceneChanges.push(change);
    this._applySceneVisuals();
    this._push("sceneStateChange", change);
    try { if (typeof this.ctx.onSceneStateChange === "function") this.ctx.onSceneStateChange(Object.assign({}, this.sceneState), change); } catch (e) { console.error("[floor027] onSceneStateChange failed", e); }
    return change;
  }


  /**
   * Map a point authored in the default layout into the active layout.
   * Each default point is expressed relative to its nearest default anchor
   * (NPC home or quest object); the offset is re-applied to that anchor's
   * actual position (which core may override via ctx.npcPositions / ctx.objectPositions).
   */
  _anchorTable() {
    if (this._anchors) return this._anchors;
    const list = [];
    for (const d of NPC_DEFS) {
      const n = this.npc(d.id);
      list.push({ dx: d.x, dz: d.z, ax: n ? n.home.x : d.x, az: n ? n.home.z : d.z });
    }
    const defaults = {
      bulletin: [4, 64], record_chart: [24, 53], record_log: [-27, 50], record_ledger: [33, 84], letter_wall: [31, 88],
      shoal_survey: [0, -8], pine_watch: [-62, -60], silver_sand: [58, -72], blackrock_ore: [-28, -142],
      measure_pine: [-56, -70], creek_measure: [30, -40], hot_pipe: [-8, -160], hot_pool: [4, -166], mist_wall: [0, -200],
      hunter_hut: [104, -104], corridor_bell: [0, -240], corridor_vent: [0, -264], boss_gate: [0, -296],
    };
    for (const [id, [dx, dz]] of Object.entries(defaults)) {
      const o = this.obj(id);
      list.push({ dx, dz, ax: o ? o.x : dx, az: o ? o.z : dz });
    }
    // arena centre anchor (boss position depends on zone layout)
    const arena = this.breath.getZone("arena");
    if (arena) list.push({ dx: 0, dz: -322, ax: arena.x, az: arena.z });
    this._anchors = list;
    return list;
  }

  remap(x, z) {
    let best = null, bd = Infinity;
    for (const a of this._anchorTable()) {
      const d = Math.hypot(x - a.dx, z - a.dz);
      if (d < bd) { bd = d; best = a; }
    }
    if (!best) return { x, z };
    return { x: best.ax + (x - best.dx), z: best.az + (z - best.dz) };
  }

  _applySceneVisuals() {
    if (!this.THREE) return;
    const s = this.sceneState;
    const setColor = (id, hex, emissive) => {
      const o = this.obj(id);
      if (o && o.mesh && o.mesh.material && o.mesh.material.color) {
        o.mesh.material.color.setHex(hex);
        if (emissive != null && o.mesh.material.emissive) { o.mesh.material.emissive.setHex(emissive); o.mesh.material.emissiveIntensity = 0.8; }
      }
    };
    if (s.vigilBellsCalibrated) setColor("record_log", 0x4fd1c5, 0x1c6f68);
    if (s.bellArrayLit) setColor("corridor_bell", 0xffd27a, 0xaa7a20);
    if (s.hotPool === "removed") { const p = this.obj("hot_pool"); if (p && p.group) p.group.scale.set(1, 0.15, 1); setColor("hot_pipe", 0x555555); }
    if (s.hotPool === "regulated") setColor("hot_pipe", 0x7fd4ff, 0x225577);
    if (s.bossGateOpen) { const g = this.obj("boss_gate"); if (g && g.mesh) { g.mesh.rotation.y = Math.PI / 2; g.mesh.position.z = 4.2; } }
    if (s.letterWall === "gap") setColor("letter_wall", 0xc8b08a);
    if (s.letterWall === "sealed") setColor("letter_wall", 0x8a6a4a, 0x332211);
    if (s.hutLamp === false) setColor("hunter_hut", 0x3a3030);
  }

  _ensureProp(name, x, z, build) {
    if (!this.THREE || !this.root) return null;
    if (!this._worldCoords) ({ x, z } = this.remap(x, z));
    let g = this.root.getObjectByName(name);
    if (!g) {
      g = build(this.THREE);
      g.name = name;
      g.position.set(x, groundY(this.ctx, x, z), z);
      this.root.add(g);
    }
    return g;
  }

  _crates(name, x, z, color, count = 4) {
    return this._ensureProp(name, x, z, (T) => {
      const g = new T.Group();
      for (let i = 0; i < count; i++) {
        const m = new T.Mesh(new T.BoxGeometry(0.9, 0.7, 0.9), this._mat(color));
        m.position.set((i % 2) * 1.0, 0.35 + Math.floor(i / 2) * 0.0 + (i >= 2 ? 0.7 : 0), Math.floor((i % 4) / 2) * 0.0);
        m.castShadow = true;
        g.add(m);
      }
      return g;
    });
  }

  _lanterns(name, pts, color) {
    pts = pts.map(([x, z]) => { const p = this.remap(x, z); return [p.x, p.z]; });
    this._worldCoords = true;
    const g0 = this._ensureProp(name, 0, 0, (T) => {
      const g = new T.Group();
      for (const [x, z] of pts) {
        const post = new T.Mesh(new T.CylinderGeometry(0.06, 0.08, 1.8, 6), this._mat(0x3a2a20));
        post.position.set(x, groundY(this.ctx, x, z) + 0.9, z);
        const lamp = new T.Mesh(new T.SphereGeometry(0.18, 10, 8), new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.2 }));
        lamp.position.set(x, groundY(this.ctx, x, z) + 1.85, z);
        g.add(post, lamp);
      }
      return g;
    });
    this._worldCoords = false;
    return g0;
  }

  _sign(name, x, z, color) {
    return this._ensureProp(name, x, z, (T) => {
      const g = new T.Group();
      const post = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 1.6, 6), this._mat(0x4a3a2a));
      post.position.y = 0.8;
      const board = new T.Mesh(new T.BoxGeometry(1.1, 0.6, 0.08), this._mat(color));
      board.position.y = 1.5;
      g.add(post, board);
      return g;
    });
  }

  // ---------------------------------------------------------------- dialogue
  _say(speaker, lines, options = [], extra = {}) {
    const d = {
      speaker,
      speakerName: speaker && speaker !== "narrator" ? t("npc." + speaker + ".name") : "",
      lines: lines.filter(Boolean),
      options: options.concat([{ id: "close", label: t("ui.close") }]),
      lang: getLang(),
    };
    Object.assign(d, extra);
    this.dialogue = d;
    this._push("dialogue", { speaker, lines: d.lines });
    return { type: "dialogue", dialogue: d };
  }

  closeDialogue() { this.dialogue = null; return { type: "closed" }; }

  _npcAfterLines(id) {
    const f = this.flags;
    const out = [];
    if (id === "shen") {
      if (f.flag_f027_main_quiet_covenant) out.push(t("npc.shen.afterA"));
      if (f.flag_f027_main_forced_mining) out.push(t("npc.shen.afterC"));
      if (f.flag_f027_vigil_bell_ringer_caught) out.push(t("npc.shen.afterCaught"));
      if (f.flag_f027_vigil_bell_watch_kept) out.push(t("npc.shen.afterKept"));
      if (f.flag_f027_hot_creek_settled) out.push(t("npc.shen.afterSettled"));
      if (f.flag_f027_hot_creek_exposed) out.push(t("npc.shen.afterExposed"));
      if (f.flag_f027_vigil_handover) out.push(t("npc.shen.handover"));
      if (f.flag_f027_dragon_shadow_witnessed) out.push(t("npc.shen.shadow"));
      out.push(t("npc.shen.rumorWall"));
    } else if (id === "awu") {
      if (f.flag_f027_hot_creek_exposed) out.push(t("npc.awu.afterExposed"));
      if (f.flag_f027_hot_creek_settled) out.push(t("npc.awu.afterSettled"));
      if (f.flag_f027_main_surveyed_quota) out.push(t("npc.awu.afterB"));
      if (f.flag_f027_vigil_handover) out.push(t("npc.awu.chartMargin"));
      if (f.flag_f027_main_breath_learned) out.push(t("npc.awu.forecastOpen", { sec: Math.ceil(this.breath.timeToNextPhase()), phase: t("breath." + this.breath.nextPhase() + ".name") }));
    } else if (id === "tao") {
      if (f.flag_f027_silver_sand_guild_contract) out.push(t("npc.tao.afterContract"));
      if (f.flag_f027_silver_sand_open_market) out.push(t("npc.tao.afterOpen"));
      if (f.flag_f027_main_quiet_covenant) out.push(t("npc.tao.afterA"));
      if (f.flag_f027_main_forced_mining) out.push(t("npc.tao.afterC"));
      out.push(t("npc.tao.price", { price: this.priceInfo().weapon }));
    } else if (id === "bai") {
      if (f.flag_f027_letter_delivered) out.push(t("npc.bai.afterDelivered"));
      if (f.flag_f027_letter_sealed) out.push(t("npc.bai.afterSealed"));
      if (f.flag_f027_hot_creek_exposed) out.push(t("npc.bai.afterExposed"));
      if (f.flag_f027_silver_sand_guild_contract) out.push(t("npc.bai.afterContract"));
      if (f.flag_f027_vigil_bell_ringer_caught) out.push(t("npc.bai.letterClosed"));
      out.push(t("npc.bai.inn"));
    } else if (id === "lu") {
      if (f.flag_f027_vigil_bell_ringer_caught) out.push(t("npc.lu.afterCaught"));
      if (f.flag_f027_vigil_bell_watch_kept) out.push(t("npc.lu.afterKept"));
      if (f.flag_f027_letter_delivered) out.push(t("npc.lu.afterDelivered"));
      if (f.flag_f027_letter_sealed) out.push(t("npc.lu.afterSealed"));
    } else if (id === "gu") {
      if (f.flag_f027_main_quiet_covenant) out.push(t("npc.gu.afterA"));
      if (f.flag_f027_main_surveyed_quota) out.push(t("npc.gu.afterB"));
      if (f.flag_f027_main_forced_mining) out.push(t("npc.gu.afterC"));
      if (f.flag_f027_silver_sand_guild_contract) out.push(t("npc.gu.afterContract"));
      if (f.flag_f027_silver_sand_open_market) out.push(t("npc.gu.afterOpen"));
      if (f.flag_f027_hot_creek_settled) out.push(t("npc.gu.afterSettled"));
    }
    return out;
  }

  priceInfo() {
    const f = this.flags;
    let weapon = "7,000–13,000";
    if (f.flag_f027_main_quiet_covenant) weapon = "8,400–15,600";
    if (f.flag_f027_main_forced_mining) weapon = "5,950–11,050";
    if (f.flag_f027_silver_sand_guild_contract && !f.flag_f027_main_quiet_covenant) weapon = "↓ " + weapon;
    return { weapon, inn: "480／560" };
  }

  // ---------------------------------------------------------------- interaction
  nearestInteractable(pos = this.playerPos()) {
    let best = null, bd = Infinity;
    for (const n of this.npcs) {
      if (!n.visible) continue;
      const d = dist2(pos, n.pos);
      if (d <= this.interactRadius && d < bd) { bd = d; best = { type: "npc", id: n.id, ref: n, distance: d }; }
    }
    for (const o of this.objects) {
      if (!o.visible) continue;
      const d = dist2(pos, o);
      if (d <= (o.r || 3) && d < bd) { bd = d; best = { type: "object", id: o.id, ref: o, distance: d }; }
    }
    return best;
  }

  getPrompt(pos = this.playerPos()) {
    const n = this.nearestInteractable(pos);
    if (!n) return null;
    if (n.type === "npc") {
      const mk = this._markerFor(n.id);
      return { type: "npc", id: n.id, text: t("ui.talk") + "：" + t("npc." + n.id + ".name"), marker: mk, key: "F" };
    }
    const o = n.ref;
    const verb = o.kind === "collect" ? t("ui.collect") : t("ui.inspect");
    return { type: "object", id: o.id, text: verb, key: "F" };
  }

  interact(targetId) {
    let target = null;
    if (targetId) {
      const n = this.npc(targetId);
      const o = this.obj(targetId);
      if (n) target = { type: "npc", id: n.id, ref: n };
      else if (o) target = { type: "object", id: o.id, ref: o };
    } else target = this.nearestInteractable();
    if (!target) return { type: "none" };
    playSfx(this.ctx, "ui");
    if (target.type === "npc") return this.talkTo(target.id);
    return this.useObject(target.id);
  }

  talkTo(id) {
    const n = this.npc(id);
    if (!n) return { type: "none" };
    const lines = [t("npc." + id + ".greet")];
    const options = [];
    const Q = this.quests;
    const M = Q.main;

    // ---- main quest ----
    if (M.status !== "complete") {
      if (M.step === "S0_arrival" && (id === "shen" || id === "awu" || id === "gu")) {
        options.push({ id: "main:start", label: t("quest.main.title") + "：" + t("ui.accept") });
      }
      if (id === "shen" && M.status === "active" && !this.flags.flag_f027_main_breath_learned) lines.push(t("npc.shen.teachPhase"));
      if (id === "awu" && M.status === "active" && M.data.phaseDone && M.data.vibDecayed && !M.data.heatCooled) lines.push(t("npc.awu.teachHeat"));
      if (id === "awu" && M.status === "active" && M.data.heatCooled && !this.flags.flag_f027_main_breath_learned) {
        lines.push(t("npc.awu.forecastAsk"));
        const next = this.breath.nextPhase();
        for (const p of PHASE_IDS) options.push({ id: "main:forecast:" + p, label: t("quest.main.choice.forecast", { phase: t("breath." + p + ".name") }) });
        void next;
      }
      if ((id === "gu" || id === "shen") && M.status === "active" && !M.branch && this.flags.flag_f027_main_breath_learned !== undefined && M.step !== "S0_arrival") {
        if (this._mainTaught()) {
          lines.push(id === "gu" ? t("npc.gu.dispute") : t("npc.shen.mainOffer"));
          const d = M.data;
          const recN = Object.keys(d.records).length;
          const measN = Object.keys(d.measured).length;
          options.push({ id: "main:branch:A", label: t("quest.main.choice.A") + (recN < 3 ? "（" + recN + "/3）" : "") });
          options.push({ id: "main:branch:B", label: t("quest.main.choice.B") + (measN < 4 ? "（" + measN + "/4）" : "") });
          options.push({ id: "main:branch:C", label: t("quest.main.choice.C") });
        } else if (M.data.disputeOpened || id === "gu") {
          lines.push(t("npc.shen.blocked"));
        }
      }
      if (id === "gu" && M.step === "S0_arrival") { /* reverse trigger handled by start option */ }
    }

    // ---- side quests: offers ----
    if (Q.vigil.status === "available" && id === "shen") options.push({ id: "vigil:accept", label: t("quest.vigil.title") + "：" + t("ui.accept") });
    if (Q.letter.status === "available" && id === "bai") options.push({ id: "letter:accept", label: t("quest.letter.title") + "：" + t("ui.accept") });
    if (Q.hot.status === "available" && id === "awu") options.push({ id: "hot:accept", label: t("quest.hot.title") + "：" + t("ui.accept") });
    if (Q.silver.status === "available" && id === "tao") options.push({ id: "silver:accept", label: t("quest.silver.title") + "：" + t("ui.accept") });

    // reverse-order rumor hooks (hear about a quest elsewhere first)
    if (Q.vigil.status === "available" && (id === "bai" || id === "awu") && !Q.vigil.data.heard) { lines.push(t("npc.bai.vigilRumor")); Q.vigil.data.heard = true; }
    if (Q.letter.status === "available" && id === "lu" && !Q.letter.data.heard) { lines.push(t("npc.lu.route")); Q.letter.data.heard = true; }
    if (Q.hot.status === "available" && (id === "shen" || id === "gu") && !Q.hot.data.heard) { lines.push(id === "gu" ? t("npc.gu.hotRumor") : t("npc.gu.vigilRumor")); Q.hot.data.heard = true; }
    if (Q.silver.status === "available" && (id === "gu" || id === "bai" || id === "lu") && !Q.silver.data.heard) { lines.push(id === "gu" ? t("npc.gu.silverOffer") : id === "bai" ? t("npc.bai.silverRumor") : t("npc.lu.silverRumor")); Q.silver.data.heard = true; }

    // ---- side quest progress ----
    if (Q.vigil.status === "active") {
      if (id === "shen" && Q.vigil.step === "S1_night_watch") lines.push(t("npc.shen.vigilWatch"));
      if (id === "lu" && Q.vigil.step === "S2_ringer") {
        lines.push(t("npc.lu.found"));
        options.push({ id: "vigil:branch:A", label: t("quest.vigil.choice.A") });
        options.push({ id: "vigil:branch:B", label: t("quest.vigil.choice.B") });
      }
    }
    if (Q.letter.status === "active" && Q.letter.step === "S1_letter_wall") {
      if (id === "bai") { lines.push(t("npc.bai.letterRules"), t("npc.bai.repair")); options.push({ id: "letter:understand:life", label: t("npc.bai.repair") }); }
      if (id === "gu") { options.push({ id: "letter:understand:intel", label: t("npc.gu.letterIntel") }); }
      if (id === "lu") { lines.push(t("npc.lu.letterRoute")); options.push({ id: "letter:understand:emotion", label: t("npc.lu.letterRoute") }); }
    }
    if (Q.hot.status === "active" && Q.hot.step === "S1_investigate") {
      if (id === "lu") options.push({ id: "hot:investigate:intel", label: t("npc.lu.hotIntel") });
    }
    if (Q.silver.status === "active" && Q.silver.step === "S2_contract" && (id === "tao" || id === "gu")) {
      lines.push(id === "tao" ? t("npc.tao.contractTalk") : t("npc.gu.silverOffer"));
      options.push({ id: "silver:branch:A", label: t("quest.silver.choice.A") });
      options.push({ id: "silver:branch:B", label: t("quest.silver.choice.B") });
    }

    lines.push(...this._npcAfterLines(id));
    return this._say(id, lines, options, { npc: id });
  }

  _mainTaught() {
    return !!(this.flags.flag_f027_main_breath_learned && this.flags.flag_f027_main_creek_surveyed);
  }

  useObject(id) {
    const o = this.obj(id);
    if (!o) return { type: "none" };
    const Q = this.quests;
    const M = Q.main;
    const b = this.breath;
    const phase = b.phase;

    if (id === "bulletin") {
      const lines = RUMOR_KEYS.map((k) => t(k));
      if (this.flags.flag_f027_dragon_shadow_witnessed) lines.push(t("rumor.shadow"));
      return this._say("narrator", lines, [], { rumors: true });
    }

    if (id.startsWith("record_")) {
      if (M.status === "active" && !M.branch && this._mainTaught()) {
        M.data.records[id] = true;
        const n = Object.keys(M.data.records).length;
        this._push("objective", { quest: "main", records: n });
        return this._say("narrator", [t("quest.main.obj.records", { n })], [], { object: id });
      }
      return this._say("narrator", [t("ui.inspect")], [], { object: id });
    }

    if (id === "letter_wall") {
      if (Q.letter.status === "available") return this.choose("letter:accept");
      if (Q.letter.status === "active" && Q.letter.step === "S1_letter_wall") return this._say("bai", [t("npc.bai.letterRules")], [{ id: "letter:understand:life", label: t("npc.bai.repair") }]);
      return this._say("narrator", [t(this.flags.flag_f027_letter_delivered ? "quest.letter.scene.A" : this.flags.flag_f027_letter_sealed ? "quest.letter.scene.B" : "npc.bai.letterRules")]);
    }

    if (id === "shoal_survey") {
      if (M.status === "active") { M.data.survey.shoal = true; this._checkSurvey(); }
      return this._say("narrator", [t("zone.shoal"), t("breath." + phase + ".desc")]);
    }

    if (id === "pine_watch" || id === "measure_pine") {
      if (M.status === "active" && M.branch === "B" || (M.status === "active" && this._mainTaught() && !M.branch)) {
        M.data.measured[phase] = true;
      }
      if (id === "measure_pine" && M.status === "active") M.data.measured[phase] = true;
      const V = Q.vigil;
      if (V.status === "active" && V.step === "S1_night_watch" && !V.data.watchActive) {
        V.data.watchActive = true;
        V.data.watch = 0;
        b.setNight(true);
        this.nightForced = true;
        return this._say("narrator", [t("npc.shen.vigilWatch")]);
      }
      return this._say("narrator", [t("zone.pine"), t("meter.vibrationValue", { value: Math.round(b.vibration), threshold: b.bellThreshold() })]);
    }

    if (id === "silver_sand") {
      const notes = [];
      if (phase !== "inhale") notes.push(t("quest.silver.needInhale"));
      else {
        if (M.status === "active") { M.data.survey.silver = true; this._checkSurvey(); }
        const S = Q.silver;
        if (S.status === "active" && S.step === "S1_gather" && S.data.sand < 3) {
          S.data.sand++;
          this.inventory.silverSand = (this.inventory.silverSand || 0) + 1;
          notes.push(t("ui.itemGained", { item: t("item.silverSand") }) + " (" + S.data.sand + "/3)");
          this._checkSilverGather();
        }
      }
      b.addVibration(1.5, "run");
      return this._say("narrator", notes.length ? notes : [t("zone.silver")]);
    }

    if (id === "blackrock_ore") {
      const notes = [];
      if (M.status === "active") { M.data.survey.blackrock = true; this._checkSurvey(); }
      const S = Q.silver;
      if (S.status === "active" && S.step === "S1_gather") {
        if (phase !== "stir") notes.push(t("quest.silver.needStir"));
        else if (S.data.rock < 3) {
          S.data.rock++;
          this.inventory.blackrock = (this.inventory.blackrock || 0) + 1;
          notes.push(t("ui.itemGained", { item: t("item.blackrock") }) + " (" + S.data.rock + "/3)");
          this._checkSilverGather();
        }
      }
      if (M.status === "active" && M.branch === "C" && M.step === "S2_dispute_force") return this._resolveMainBranch("C");
      b.addVibration(6, "mining");
      return this._say("narrator", notes.length ? notes : [t("zone.blackrock")]);
    }

    if (id === "creek_measure") {
      const H = Q.hot;
      if (H.status === "active" && H.step === "S1_investigate") {
        H.data.method = "life";
        H.step = "S2_truth";
        this._push("objective", { quest: "hot" });
        return this._say("awu", [t("npc.awu.hotTruth")]);
      }
      return this._say("narrator", [t("breath.title") + "：" + (b.getState().creekTemp).toFixed(1) + "°C"]);
    }

    if (id === "hot_pipe" || id === "hot_pool") {
      const H = Q.hot;
      if (H.status === "active" && H.step === "S1_investigate") {
        if (phase === "exhale" && b.vibration < 70) {
          H.data.method = "stealth";
          H.step = "S2_truth";
          return this._say("narrator", [t("quest.hot.truth")]);
        }
        if (b.vibration >= 70 || phase !== "exhale") {
          H.data.stealthFailed = true;
          return this._say("narrator", [t("quest.hot.spotted")]);
        }
      }
      if (H.status === "active" && H.step === "S2_truth") {
        return this._say("narrator", [t("quest.hot.truth")], [
          { id: "hot:branch:A", label: t("quest.hot.choice.A") },
          { id: "hot:branch:B", label: t("quest.hot.choice.B") },
        ]);
      }
      return this._say("narrator", [t(H.status === "complete" ? "quest.hot.scene.fixed" : "zone.blackrock")]);
    }

    if (id === "mist_wall") {
      b.addVibration(8, "metal");
      return this._say("narrator", [t("combat.wall"), t("npc.shen.rumorWall")]);
    }

    if (id === "hunter_hut") {
      const L = Q.letter;
      if (L.status === "active" && L.step === "S2_hunter_hut") {
        return this._say("narrator", [t("quest.letter.hut")], [
          { id: "letter:branch:A", label: t("quest.letter.choice.A") },
          { id: "letter:branch:B", label: t("quest.letter.choice.B") },
        ]);
      }
      if (L.status === "active" && L.step === "S1_letter_wall" && L.data.understood) {
        if (phase !== "exhale") return this._say("narrator", [t("quest.letter.needExhale")]);
        L.step = "S2_hunter_hut";
        this.inventory.letter = 1;
        return this._say("narrator", [t("ui.itemGained", { item: t("item.letter") }), t("quest.letter.hut")], [
          { id: "letter:branch:A", label: t("quest.letter.choice.A") },
          { id: "letter:branch:B", label: t("quest.letter.choice.B") },
        ]);
      }
      return this._say("narrator", [t("zone.hut")]);
    }

    if (id === "corridor_bell") {
      if (M.branch && !M.data.corridorBell) {
        M.data.corridorBell = true;
        b.addVibration(phase === "exhale" ? 4 : 12, "metal");
        this._push("objective", { quest: "main" });
        return this._say("narrator", [t("quest.main.obj.corridorVent")]);
      }
      return this._say("narrator", [t("zone.corridor")]);
    }
    if (id === "corridor_vent") {
      if (M.branch && M.data.corridorBell && !M.data.corridorVent) {
        M.data.corridorVent = true;
        M.step = "S3_corridor_boss";
        b.ventOpen = false;
        this._push("objective", { quest: "main" });
        return this._say("narrator", [t("quest.main.obj.boss")]);
      }
      b.ventOpen = !b.ventOpen;
      return this._say("narrator", [t("zone.corridor")]);
    }
    if (id === "boss_gate") {
      if (this.flags.flag_f027_vigil_handover) return this._say("narrator", [t("quest.main.scene.handover")]);
      if (M.branch && M.data.corridorVent) {
        if (this.hooks.startBoss) this.hooks.startBoss();
        return { type: "bossStart" };
      }
      return this._say("narrator", [t("ui.locked")]);
    }
    return { type: "none" };
  }

  choose(optionId) {
    if (!optionId || optionId === "close") return this.closeDialogue();
    const [quest, action, arg] = String(optionId).split(":");
    const Q = this.quests;
    const M = Q.main;

    if (quest === "main") {
      if (action === "start") {
        if (M.step === "S0_arrival") {
          M.status = "active";
          M.step = "S1_breath";
          M.data.phaseSeen = {};
          this._push("accepted", { quest: "main", title: t("quest.main.title") });
        }
        return this._say("shen", [t("npc.shen.mainOffer"), t("npc.shen.teachPhase")]);
      }
      if (action === "forecast") {
        if (!(M.status === "active" && M.data.heatCooled && !this.flags.flag_f027_main_breath_learned)) return this._say("awu", [t("npc.awu.greet")]);
        if (arg === this.breath.nextPhase()) {
          this.setFlag("flag_f027_main_breath_learned");
          this.sceneChange("thermo_forecast", { phaseForecast: true }, "quest.main.scene.breath");
          this._sign("prop_forecast_board", 20, 58, 0x7fd4ff);
          this._checkSurvey();
          return this._say("awu", [t("npc.awu.forecastRight")]);
        }
        return this._say("awu", [t("npc.awu.forecastWrong", { temp: PHASE_TEMP(this.breath.phase) })]);
      }
      if (action === "branch") {
        if (M.branch) return this._say("gu", [t("ui.branchLocked")]);
        if (!this._mainTaught()) { M.data.disputeOpened = true; return this._say("shen", [t("quest.main.blocked")]); }
        if (arg === "A") {
          if (Object.keys(M.data.records).length < 3) return this._say("gu", [t("npc.gu.needRecords")]);
          return this._resolveMainBranch("A");
        }
        if (arg === "B") {
          if (Object.keys(M.data.measured).length < 4) return this._say("gu", [t("npc.gu.needSurvey")]);
          return this._resolveMainBranch("B");
        }
        if (arg === "C") {
          M.step = "S2_dispute_force";
          return this._say("gu", [t("quest.main.obj.force")]);
        }
      }
    }

    if (quest === "vigil") {
      const V = Q.vigil;
      if (action === "accept" && V.status === "available") {
        V.status = "active"; V.step = "S1_night_watch";
        this._push("accepted", { quest: "vigil", title: t("quest.vigil.title") });
        return this._say("shen", [t("npc.shen.vigilOffer"), t("npc.shen.vigilWatch")]);
      }
      if (action === "branch" && V.status === "active" && V.step === "S2_ringer") {
        if (arg === "B" && this.breath.phase !== "exhale") return this._say("lu", [t("quest.vigil.needExhale")]);
        return this._resolveVigil(arg);
      }
    }

    if (quest === "letter") {
      const L = Q.letter;
      if (action === "accept" && L.status === "available") {
        L.status = "active"; L.step = "S1_letter_wall";
        this._push("accepted", { quest: "letter", title: t("quest.letter.title") });
        return this._say("bai", [t("npc.bai.letterOffer"), t("npc.bai.letterRules")]);
      }
      if (action === "understand" && L.status === "active" && L.step === "S1_letter_wall") {
        L.data.understood = arg;
        L.step = "S1_letter_wall";
        L.data.readyToCross = true;
        this._push("objective", { quest: "letter" });
        return this._say(arg === "intel" ? "gu" : arg === "life" ? "bai" : "lu", [arg === "intel" ? t("npc.gu.letterIntel") : arg === "life" ? t("npc.bai.repaired") : t("npc.lu.letterRoute"), t("quest.letter.obj.cross")]);
      }
      if (action === "branch" && L.status === "active" && L.step === "S2_hunter_hut") return this._resolveLetter(arg);
    }

    if (quest === "hot") {
      const H = Q.hot;
      if (action === "accept" && H.status === "available") {
        H.status = "active"; H.step = "S1_investigate";
        this._push("accepted", { quest: "hot", title: t("quest.hot.title") });
        return this._say("awu", [t("npc.awu.hotOffer")]);
      }
      if (action === "investigate" && H.status === "active" && H.step === "S1_investigate" && arg === "intel") {
        H.data.method = "intel"; H.step = "S2_truth";
        this._push("objective", { quest: "hot" });
        return this._say("lu", [t("npc.lu.hotIntel"), t("npc.awu.hotTruth")]);
      }
      if (action === "branch" && H.status === "active" && H.step === "S2_truth") return this._resolveHot(arg);
    }

    if (quest === "silver") {
      const S = Q.silver;
      if (action === "accept" && S.status === "available") {
        S.status = "active"; S.step = "S1_gather";
        this._push("accepted", { quest: "silver", title: t("quest.silver.title") });
        return this._say("tao", [t("npc.tao.silverOffer")]);
      }
      if (action === "branch" && S.status === "active" && S.step === "S2_contract") return this._resolveSilver(arg);
    }
    return { type: "none" };
  }

  _checkSilverGather() {
    const S = this.quests.silver;
    if (S.data.sand >= 3 && S.data.rock >= 3) {
      S.step = "S2_contract";
      this._push("objective", { quest: "silver" });
    }
  }

  _checkSurvey() {
    const M = this.quests.main;
    const s = M.data.survey;
    if (M.status !== "active" || this.flags.flag_f027_main_creek_surveyed) return;
    if (s.shoal && s.pine && s.silver && s.blackrock) {
      this.setFlag("flag_f027_main_creek_surveyed");
      this.sceneChange("survey_routes", { surveyRoutesMarked: true, silverTimingSign: true }, "quest.main.scene.survey");
      this._sign("prop_silver_timing_sign", 52, -66, 0xdfe8f0);
      this._lanterns("prop_survey_markers", [[0, -20], [-40, -50], [40, -60], [-20, -120]], 0x7fd4ff);
    }
  }

  _complete(id, branchFlag) {
    const Q = this.quests[id];
    const def = QUEST_DEFS[id];
    Q.status = "complete";
    Q.branch = branchFlag || Q.branch;
    this.wallet.exp += def.reward.exp;
    this.wallet.col += def.reward.col;
    this._push("completed", { quest: id, title: t(def.titleKey), reward: def.reward, branch: Q.branch });
    playSfx(this.ctx, "ui");
  }

  _resolveMainBranch(arg) {
    const M = this.quests.main;
    M.branch = arg;
    M.step = arg === "A" ? "S2A_quiet_covenant" : arg === "B" ? "S2B_surveyed_quota" : "S2C_forced_mining";
    this.breath.setBranch(arg);
    if (arg === "A") {
      this.setFlag("flag_f027_main_quiet_covenant");
      this.sceneChange("main_branch_A", { vigilBellsCalibrated: true, bossWarnThreshold: 30, weaponPrice: "8,400–15,600" }, "quest.main.scene.A");
      this._lanterns("prop_calibrated_bells", [[-22, 48], [-26, 48], [-30, 48]], 0x4fd1c5);
    } else if (arg === "B") {
      this.setFlag("flag_f027_main_surveyed_quota");
      this.sceneChange("main_branch_B", { vibrationBudgetBoard: true, phaseForecastLead: 5 }, "quest.main.scene.B");
      this._sign("prop_vibration_budget", 26, 58, 0xc792ff);
    } else {
      this.setFlag("flag_f027_main_forced_mining");
      this.breath.disturbanceRate = 1.5;
      this.sceneChange("main_branch_C", { miningCartsActive: true, vigilServicesClosed: true, disturbanceRate: 1.5 }, "quest.main.scene.C");
      this._crates("prop_mining_carts", -22, -136, 0x3a3f48, 3);
    }
    this.sceneChange("mist_wall_side_door", { corridorOpen: true }, null);
    M.step = "S3_corridor_boss";
    return this._say(arg === "C" ? "gu" : "shen", [t("quest.main.scene." + arg), t("quest.main.obj.corridorBell")]);
  }

  _resolveVigil(arg) {
    const V = this.quests.vigil;
    const lu = this.npc("lu");
    if (arg === "A") {
      V.step = "S3A_caught";
      this.setFlag("flag_f027_vigil_bell_ringer_caught");
      lu.pos = Object.assign({ y: 0 }, this.remap(-20, 56)); // brought back to the Vigil Tower
      this.sceneChange("vigil_caught", { bellArrayLit: true, luNightRoute: "exposed", letterWallDeposits: false, luPosition: "watchtower" }, "quest.vigil.scene.A");
      this._complete("vigil", "A");
      return this._say("shen", [t("quest.vigil.complete.A"), t("quest.vigil.scene.A"), t("ui.rewardEach", { exp: 14500, col: 2800 })]);
    }
    V.step = "S3B_kept";
    this.setFlag("flag_f027_vigil_bell_watch_kept");
    this.sceneChange("vigil_kept", { nightRouteMarkers: true, luNightRoute: "official", nightBellThreshold: 50 }, "quest.vigil.scene.B");
    this._lanterns("prop_night_route", [[40, -30], [52, -50], [66, -70], [84, -88]], 0xffc36b);
    this._complete("vigil", "B");
    return this._say("lu", [t("quest.vigil.complete.B"), t("quest.vigil.scene.B"), t("ui.rewardEach", { exp: 14500, col: 2800 })]);
  }

  _resolveLetter(arg) {
    const L = this.quests.letter;
    if (arg === "A") {
      L.step = "S3A_delivered";
      this.setFlag("flag_f027_letter_delivered");
      this.sceneChange("letter_delivered", { letterWall: "gap", bellPaperweight: true, hutLamp: false, luNightRoute: "public" }, "quest.letter.scene.A");
      this._ensureProp("prop_bell_paperweight", 29, 87, (T) => new T.Mesh(new T.SphereGeometry(0.14, 10, 8), this._mat(0xd8b25e, { metalness: 0.6 })));
    } else {
      L.step = "S3B_sealed";
      this.setFlag("flag_f027_letter_sealed");
      this.sceneChange("letter_sealed", { letterWall: "sealed", extraPaperweight: true }, "quest.letter.scene.B");
      this._ensureProp("prop_extra_paperweight", 32, 87, (T) => new T.Mesh(new T.SphereGeometry(0.14, 10, 8), this._mat(0xc9a24d, { metalness: 0.6 })));
    }
    this.inventory.souvenir = t("quest.letter.souvenir");
    this._complete("letter", arg);
    return this._say("bai", [t(arg === "A" ? "quest.letter.complete.A" : "quest.letter.complete.B"), t("quest.letter.scene." + arg), t("ui.rewardEach", { exp: 17500, col: 4200 })]);
  }

  _resolveHot(arg) {
    const H = this.quests.hot;
    this.breath.anomaly = 0;
    if (arg === "A") {
      H.step = "S3A_exposed";
      this.setFlag("flag_f027_hot_creek_exposed");
      this.sceneChange("hot_exposed", { hotPool: "removed", tappedPipe: "removed", nightTempPatrol: true, creekAnomaly: false }, "quest.hot.scene.A");
      this._sign("prop_night_patrol_notice", 18, 58, 0xffd27a);
    } else {
      H.step = "S3B_settled";
      this.setFlag("flag_f027_hot_creek_settled");
      this.sceneChange("hot_settled", { hotPool: "regulated", tappedPipe: "compliant", heatApplicationSystem: true, creekAnomaly: false }, "quest.hot.scene.B");
      this._sign("prop_heat_application_notice", 6, -164, 0x7fd4ff);
    }
    this._complete("hot", arg);
    return this._say("awu", [t(arg === "A" ? "quest.hot.complete.A" : "quest.hot.complete.B"), t("quest.hot.scene.fixed"), t("ui.rewardEach", { exp: 15500, col: 3200 })]);
  }

  _resolveSilver(arg) {
    const S = this.quests.silver;
    if (arg === "A") {
      S.step = "S3A_contract";
      this.setFlag("flag_f027_silver_sand_guild_contract");
      this.breath.disturbanceRate = Math.max(this.breath.disturbanceRate, 1.4);
      this.sceneChange("silver_contract", { forgeCrates: "front", guildBanner: true, disturbanceRate: this.breath.disturbanceRate }, "quest.silver.scene.A");
      this._crates("prop_front_crates", -30, 82, 0x8a6b4a, 4);
    } else {
      S.step = "S3B_open";
      this.setFlag("flag_f027_silver_sand_open_market");
      this.sceneChange("silver_open", { openMarketStall: true, silverTimingSignLit: true }, "quest.silver.scene.B");
      this._crates("prop_market_stall", -38, 86, 0xd8c8a0, 2);
      this._sign("prop_silver_timing_sign", 52, -66, 0xfff4d0);
    }
    this._complete("silver", arg);
    return this._say("tao", [t(arg === "A" ? "quest.silver.complete.A" : "quest.silver.complete.B"), t("quest.silver.scene." + arg), t("ui.rewardEach", { exp: 16500, col: 3800 })]);
  }

  /** Boss defeated → main quest handover (called by controller). */
  onBossDefeated() {
    const M = this.quests.main;
    if (M.status === "complete") return;
    if (M.status !== "active") M.status = "active";
    M.step = "S4_handover";
    this.setFlag("flag_f027_vigil_handover");
    this.sceneChange("vigil_handover", { bossGateOpen: true, upperStairsVisible: true, ronbaruRole: "frontline_supply_and_vigil" }, "quest.main.scene.handover");
    this._ensureProp("prop_upper_stairs", 0, -340, (T) => {
      const g = new T.Group();
      for (let i = 0; i < 10; i++) {
        const s = new T.Mesh(new T.BoxGeometry(4, 0.3, 1), this._mat(0x8a8f96));
        s.position.set(0, i * 0.3 + 0.15, -i * 0.9);
        g.add(s);
      }
      return g;
    });
    this._complete("main", M.branch);
  }

  onShadowWitnessed() {
    this.setFlag("flag_f027_dragon_shadow_witnessed");
    this.sceneChange("dragon_shadow_witnessed", { dragonShadowWitnessed: true }, null);
  }

  notify(kind, data = {}) {
    const V = this.quests.vigil;
    if (kind === "disturbance" && this.quests.hot.status === "active" && this.quests.hot.step === "S1_investigate") {
      this.quests.hot.data.stealthFailed = true;
    }
    if (kind === "watchFail" && V.status === "active") V.data.watchActive = false;
    if (kind === "bossDefeated") this.onBossDefeated();
  }

  // ---------------------------------------------------------------- per frame
  update(dt, state = {}) {
    const b = this.breath;
    const pos = this.playerPos();
    const M = this.quests.main;
    const phase = b.phase;

    // reverse trigger: walking into the valley before talking starts the survey path
    if (M.step === "S0_arrival" && b.zone && !b.zone.safe && ["shoal", "pine", "silver", "blackrock"].includes(b.zoneId)) {
      M.status = "active";
      M.step = "S1_survey";
      M.data.reverse = true;
      this._push("accepted", { quest: "main", title: t("quest.main.title"), reverse: true });
    }

    if (M.status === "active") {
      const d = M.data;
      // act 1 part 1: witness all four phases near the watchtower (or anywhere once started)
      if (!d.phaseDone && M.step !== "S0_arrival") {
        d.phaseSeen[phase] = true;
        if (PHASE_IDS.every((p) => d.phaseSeen[p])) { d.phaseDone = true; this._push("objective", { quest: "main", part: "phase" }); }
      }
      // part 2: vibration practice on the pine slope
      if (d.phaseDone && !d.vibDecayed) {
        if (b.zoneId === "pine" || d.reverse) {
          // remember the peak, then count the lesson once the meter has fallen by
          // at least 8 points from it through natural decay (combat may re-raise it later)
          if (b.vibration > d.vibPeak) { d.vibPeak = b.vibration; d.vibLow = b.vibration; }
          d.vibLow = Math.min(d.vibLow ?? b.vibration, b.vibration);
          if (d.vibPeak >= 20 && d.vibLow <= d.vibPeak - 8) { d.vibDecayed = true; this._push("objective", { quest: "main", part: "vibration" }); }
        }
      }
      // part 3: heat practice on the shoals
      if (d.vibDecayed && !d.heatCooled) {
        d.heatPeak = Math.max(d.heatPeak, b.heat);
        if (d.heatPeak >= 25 && b.heat <= 5 && !b.isHot()) { d.heatCooled = true; this._push("objective", { quest: "main", part: "heat" }); }
      }
      // survey: pine slope crossed during exhale
      if (!this.flags.flag_f027_main_creek_surveyed && b.zoneId === "pine" && phase === "exhale") { d.survey.pine = true; this._checkSurvey(); }
      if (!this.flags.flag_f027_main_creek_surveyed && b.zoneId === "shoal") { d.survey.shoal = true; this._checkSurvey(); }
      // branch B measurement: record phases while in valley
      if (!M.branch && this._mainTaught() && b.zone && !b.zone.safe) d.measured[phase] = true;
    }

    // vigil bell night watch
    const V = this.quests.vigil;
    if (V.status === "active" && V.step === "S1_night_watch" && V.data.watchActive) {
      if (b.zoneId === "pine") V.data.watch += dt;
      if (b.vibration >= 70) {
        V.data.watchActive = false;
        V.data.watch = 0;
        V.data.failed = (V.data.failed || 0) + 1;
        this._push("watchFail", { quest: "vigil", text: t("quest.vigil.watchFail") });
        if (this.hooks.spawnAggro) this.hooks.spawnAggro("pine");
      } else if (V.data.watch >= b.effectivePeriod) {
        V.step = "S2_ringer";
        V.data.watchActive = false;
        this._push("objective", { quest: "vigil", text: t("quest.vigil.bellRings") });
        playSfx(this.ctx, "bell");
        const lu = this.npc("lu");
        lu.pos = Object.assign({ y: 0 }, this.remap(62, -78)); // found at the silver sand creek
        lu.zone = "silver";
      }
    }
    if (V.status === "complete" && this.nightForced) { this.nightForced = null; }

    // letter: crossing during exhale
    const L = this.quests.letter;
    if (L.status === "active" && L.step === "S1_letter_wall" && L.data.understood && b.zoneId === "hut" && phase === "exhale") {
      L.step = "S2_hunter_hut";
      this.inventory.letter = 1;
      this._push("objective", { quest: "letter" });
    }

    // hot creek: night stealth observation during exhale
    const H = this.quests.hot;
    if (H.status === "active" && H.step === "S1_investigate") {
      const pipe = this.obj("hot_pipe");
      if (pipe && dist2(pos, pipe) < 6 && phase === "exhale" && b.vibration < 40) {
        H.data.method = "stealth";
        H.step = "S2_truth";
        this._push("objective", { quest: "hot" });
      }
    }

    // silver sand: being in the creek during exhale ends the gathering window (progress kept)
    const S = this.quests.silver;
    if (S.status === "active" && b.zoneId === "silver" && phase === "exhale" && S.data.sand > 0 && S.data.sand < 3 && !S.data.sweptNoted) {
      S.data.sweptNoted = true;
    }
    if (phase !== "exhale") S.data.sweptNoted = false;

    this._updateVisuals(dt, pos);
  }

  _markerFor(npcId) {
    const Q = this.quests;
    if (Q.main.status !== "complete" && ["shen", "awu", "gu"].includes(npcId)) {
      if (Q.main.step === "S0_arrival") return "available";
      if (npcId === "awu" && Q.main.data.heatCooled && !this.flags.flag_f027_main_breath_learned) return "turnin";
      if ((npcId === "gu" || npcId === "shen") && this._mainTaught() && !Q.main.branch) return "turnin";
    }
    if (npcId === "shen" && Q.vigil.status === "available") return "available";
    if (npcId === "bai" && Q.letter.status === "available") return "available";
    if (npcId === "awu" && Q.hot.status === "available") return "available";
    if (npcId === "tao" && Q.silver.status === "available") return "available";
    if (npcId === "lu" && Q.vigil.status === "active" && Q.vigil.step === "S2_ringer") return "turnin";
    if ((npcId === "tao" || npcId === "gu") && Q.silver.status === "active" && Q.silver.step === "S2_contract") return "turnin";
    return null;
  }

  _transitionNpcAnim(n, wantKey, fade = 0.28) {
    if (!n || !n.mixer || !n.actions) return;
    const nextKey = n.actions[wantKey] ? wantKey : (n.actions.idle ? "idle" : null);
    if (!nextKey || nextKey === n.activeAnim) return;
    const prev = n.activeAnim ? n.actions[n.activeAnim] : null;
    const next = n.actions[nextKey];
    next.reset().setEffectiveWeight(1).fadeIn(fade).play();
    if (prev) prev.fadeOut(fade);
    n.activeAnim = nextKey;
    n.waveElapsed = nextKey === "wave" ? 0 : 0;
    if (n.group) n.group.userData.npcActiveAnim = nextKey;
  }

  _updateNpcAnimation(n, dt, d) {
    if (!n.mixer || !n.actions) return;
    if (n.waveCooldown > 0) n.waveCooldown = Math.max(0, n.waveCooldown - dt);
    if (d > 8.5) n.wavePlayed = false;

    const talking = !!(this.dialogue && this.dialogue.speaker === n.id);
    if (talking) {
      // Closing dialogue should return smoothly to Idle without immediately re-waving.
      n.wavePlayed = true;
      n.waveCooldown = Math.max(n.waveCooldown || 0, 6.0);
      this._transitionNpcAnim(n, "talk", 0.24);
    } else if (n.moving) {
      this._transitionNpcAnim(n, "walk", 0.24);
    } else if (d < 5.6 && !n.wavePlayed && (n.waveCooldown || 0) <= 0 && n.actions.wave) {
      this._transitionNpcAnim(n, "wave", 0.26);
    } else if (n.activeAnim === "wave") {
      n.waveElapsed = (n.waveElapsed || 0) + dt;
      if (n.waveElapsed >= (n.waveDuration || 1.6)) {
        n.wavePlayed = true;
        n.waveCooldown = 14.0;
        this._transitionNpcAnim(n, "idle", 0.3);
      }
    } else {
      this._transitionNpcAnim(n, "idle", 0.28);
    }
    if (n.group && n.group.visible) n.mixer.update(dt);
  }

  /** Lightweight update called while dialogue is open so Talk animations keep playing. */
  updateAnimations(dt, playerOrPos) {
    if (!this.THREE) return;
    const pos = readPosition(playerOrPos) || this.breath.playerPos;
    for (const n of this.npcs) {
      if (!n.group || !n.mixer) continue;
      n.group.visible = n.visible;
      const d = dist2(pos, n.pos);
      if (d < 9) {
        const want = Math.atan2(pos.x - n.pos.x, pos.z - n.pos.z);
        let diff = want - n.group.rotation.y;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        n.group.rotation.y += diff * Math.min(1, dt * 4);
      }
      this._updateNpcAnimation(n, dt, d);
    }
  }

  _updateVisuals(dt, pos) {
    if (!this.THREE) return;
    const time = this.breath.time;
    for (const n of this.npcs) {
      if (!n.group) continue;
      n.group.visible = n.visible;
      const gy = groundY(this.ctx, n.pos.x, n.pos.z);
      n.group.position.set(n.pos.x, gy, n.pos.z);
      const d = dist2(pos, n.pos);
      if (d < 9) {
        const want = Math.atan2(pos.x - n.pos.x, pos.z - n.pos.z);
        let diff = want - n.group.rotation.y;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        n.group.rotation.y += diff * Math.min(1, dt * 4);
      }
      if (n.mixer && n.actions) {
        this._updateNpcAnimation(n, dt, d);
      } else if (n.body) {
        n.body.position.y = Math.sin(time * 1.6 + n.phaseOff) * 0.015; // breathing idle
      }
      if (n.marker) {
        const mk = this._markerFor(n.id);
        n.marker.visible = !!mk;
        n.marker.material.color.setHex(mk === "turnin" ? 0x7fd4ff : 0xffd27a);
        n.marker.rotation.y += dt * 1.5;
        n.marker.position.y = n.height + 0.55 + Math.sin(time * 2.5) * 0.06;
      }
    }
    const near = this.nearestInteractable(pos);
    for (const o of this.objects) {
      if (!o.group) continue;
      o.group.visible = o.visible;
      if (o.glow) o.glow.material.opacity = near && near.id === o.id ? 0.7 : 0.0;
      if (o.kind === "collect" && o.mesh) o.mesh.rotation.y += dt * 0.6;
    }
  }

  // ---------------------------------------------------------------- state
  _objectiveFor(id) {
    const Q = this.quests[id];
    const b = this.breath;
    if (id === "main") {
      const M = Q, d = M.data;
      if (M.status === "complete") return t("quest.main.obj.done");
      if (M.step === "S0_arrival") return t("quest.main.obj.start");
      if (!this.flags.flag_f027_main_breath_learned) {
        if (!d.phaseDone) return t("quest.main.obj.phase");
        if (!d.vibDecayed) return t("quest.main.obj.vibration");
        if (!d.heatCooled) return t("quest.main.obj.heat");
        return t("quest.main.obj.forecast");
      }
      if (!this.flags.flag_f027_main_creek_surveyed) {
        const s = d.survey;
        if (!s.shoal) return t("quest.main.obj.surveyShoal");
        if (!s.pine) return t("quest.main.obj.surveyPine");
        if (!s.silver) return t("quest.main.obj.surveySilver");
        return t("quest.main.obj.surveyBlackrock");
      }
      if (!M.branch) {
        if (d.records && Object.keys(d.records).length) return t("quest.main.obj.records", { n: Object.keys(d.records).length });
        return t("quest.main.obj.dispute");
      }
      if (!d.corridorBell) return t("quest.main.obj.corridorBell");
      if (!d.corridorVent) return t("quest.main.obj.corridorVent");
      return t("quest.main.obj.boss");
    }
    if (Q.status === "available") return t("quest." + id + ".obj.accept");
    if (Q.status === "complete") return t("quest." + id + ".obj.done");
    if (id === "vigil") {
      if (Q.step === "S1_night_watch") return t("quest.vigil.obj.watch", { sec: Math.max(0, Math.ceil(b.effectivePeriod - Q.data.watch)) });
      if (Q.step === "S2_ringer") return t("quest.vigil.obj.track") + " / " + t("quest.vigil.obj.choose");
    }
    if (id === "letter") {
      if (Q.step === "S1_letter_wall") return Q.data.understood ? t("quest.letter.obj.cross") : t("quest.letter.obj.understand");
      if (Q.step === "S2_hunter_hut") return t("quest.letter.obj.choose");
    }
    if (id === "hot") {
      if (Q.step === "S1_investigate") return t("quest.hot.obj.investigate");
      if (Q.step === "S2_truth") return t("quest.hot.obj.truth") + " / " + t("quest.hot.obj.choose");
    }
    if (id === "silver") {
      if (Q.step === "S1_gather") return Q.data.sand < 3 ? t("quest.silver.obj.sand", { n: Q.data.sand, need: 3 }) : t("quest.silver.obj.rock", { n: Q.data.rock, need: 3 });
      if (Q.step === "S2_contract") return t("quest.silver.obj.choose");
    }
    return "";
  }

  getState() {
    const quests = {};
    for (const id of Object.keys(this.quests)) {
      const Q = this.quests[id];
      const def = QUEST_DEFS[id];
      quests[id] = {
        id, questId: def.questId, title: t(def.titleKey), type: def.type,
        status: Q.status, step: Q.step, branch: Q.branch,
        objective: this._objectiveFor(id),
        reward: def.reward,
        progress: Object.assign({}, Q.data),
      };
    }
    return {
      quests,
      flags: Object.assign({}, this.flags),
      sceneState: Object.assign({}, this.sceneState),
      sceneChanges: this.sceneChanges.map((c) => Object.assign({}, c, { text: c.textKey ? t(c.textKey) : c.id })),
      npcs: this.npcs.map((n) => ({ id: n.id, name: t("npc." + n.id + ".name"), role: t("npc." + n.id + ".role"), zone: n.zone, position: Object.assign({}, n.pos), marker: this._markerFor(n.id), model: n.modelLoaded || "procedural" })),
      dialogue: this.dialogue,
      inventory: Object.assign({}, this.inventory),
      wallet: Object.assign({}, this.wallet),
      prices: this.priceInfo(),
      rumors: RUMOR_KEYS.map((k) => t(k)).concat(this.flags.flag_f027_dragon_shadow_witnessed ? [t("rumor.shadow")] : []),
      prompt: this.getPrompt(),
    };
  }

  serialize() {
    return { quests: JSON.parse(JSON.stringify(this.quests)), flags: Object.assign({}, this.flags), sceneState: Object.assign({}, this.sceneState), inventory: Object.assign({}, this.inventory), wallet: Object.assign({}, this.wallet), npcPos: this.npcs.map((n) => ({ id: n.id, pos: n.pos })) };
  }

  restore(data) {
    if (!data || typeof data !== "object") return;
    const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
    if (isObj(data.quests)) for (const k of Object.keys(this.quests)) {
      const saved = data.quests[k];
      if (!isObj(saved)) continue;
      const current = this.quests[k];
      const merged = Object.assign({}, current, JSON.parse(JSON.stringify(saved)));
      merged.data = Object.assign({}, current.data, isObj(saved.data) ? JSON.parse(JSON.stringify(saved.data)) : {});
      this.quests[k] = merged;
    }
    Object.assign(this.flags, data.flags || {});
    for (const f of Object.keys(this.flags)) this.breath.setFlag(f, this.flags[f]);
    Object.assign(this.sceneState, data.sceneState || {});
    Object.assign(this.inventory, data.inventory || {});
    Object.assign(this.wallet, data.wallet || {});
    if (Array.isArray(data.npcPos)) for (const p of data.npcPos) { const n = this.npc(p.id); if (n && p.pos) n.pos = Object.assign({}, p.pos); }
    if (this.flags.flag_f027_hot_creek_exposed || this.flags.flag_f027_hot_creek_settled) this.breath.anomaly = 0;
    if (Number.isFinite(this.sceneState.disturbanceRate)) this.breath.disturbanceRate = this.sceneState.disturbanceRate;
    const mb = this.quests.main.branch;
    if (mb) this.breath.setBranch(mb);
    this._applySceneVisuals();
  }

  dispose() {
    if (this._unsubLang) this._unsubLang();
    if (this.root && this.scene) {
      this.scene.remove(this.root);
      this.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose && m.dispose()); });
    }
  }
}

function PHASE_TEMP(p) { return { inhale: 18, hold: 24, exhale: 34, stir: 26 }[p] || 24; }

export function createNpcQuestSystem(ctx, breath, hooks) { return new NpcQuestSystem(ctx, breath, hooks); }
export default NpcQuestSystem;
