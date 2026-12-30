// 外圈支線的執行端：指派有名字的居民、任務標記、互動點與對話選項。劇本文字在 story.js。
// ai_assisted: true
import { detail, questSound } from '../interaction-sounds.js';
import * as THREE from 'three';
import { payReward, persistState, WEATHERS } from '../world-data.js';
import { FOLK, DISC_QUESTS, DISC_QUEST_MAP, currentStep, advanceStep } from './story.js';
import { isEn, say, FOLK_EN, DISC_ROLE_EN, DISC_TIDE_LINES_EN, DISC_QUESTS_EN, OUTER_PLACE_NAMES_EN, OUTER_PLACE_NOTES_EN, TITLES_EN } from '../i18n-en.js';
import { personaForDiscNpc } from '../npc-persona.js';
import { stallForNpc } from '../floor-systems.js';
import { pickTalkLine, pickPlaceLine } from './talk.js';

const qEn = (q) => (isEn() ? DISC_QUESTS_EN[q?.id] : null);
const stepEn = (q, stepIdx) => qEn(q)?.steps?.[stepIdx] || null;
const placeName = (p) => (p ? (isEn() ? (OUTER_PLACE_NAMES_EN[p.id] || p.name) : p.name) : '');
const placeNote = (p) => (p ? (isEn() ? (OUTER_PLACE_NOTES_EN[p.id] || p.note) : p.note) : '');
const ROLE_ZH = { guard: '衛兵', merchant: '攤商', farmer: '農人', porter: '搬運工', elder: '老人', matron: '婦人', fisher: '漁夫', walk: '路人', buyer: '客人', crowd: '居民', kid: '孩子', cook: '廚娘', salter: '採鹽人' };
const LOW = 1.7, REACH = 3.1, ICON = { new: ['!', '#ffd24a'], turn: ['?', '#ffd24a'], goal: ['◆', '#7ceeff'] };
const TIDE_LINES = [(w) => w > 12, '鐘剛敲過，水正高。現在下去的，不是勇敢，是不會看表。', (w) => w < 1.7, '底谷露出來了。要去就趁現在，聽到第一響就回頭。'];
export class DiscStory {
  constructor(disc) { this.disc = disc; this.engine = disc.engine; this.named = new Map(); this.live = new Map(); this.targets = []; this.dirty = true; this._t = 0; this.group = new THREE.Group(); this.group.name = 'disc-quest-marks'; this.pool = []; this.tex = new Map(); this.spots = new Map(); this._turns = new Map(); this._askTurns = new Map(); }
  _talkContext() {
    const e = this.engine;
    const wObj = WEATHERS[e.weatherIdx] || {};
    return {
      waterY: e.waterY,
      weather: `${wObj.id || ''} ${wObj.name || ''} ${wObj.en || ''}`,
      hour: e.aincradClock?.time?.hours ?? 10,
      flags: e.state?.world_flags || {}
    };
  }
  get state() { return this.engine.state.quests; }

  /** 每個地點挑一個站位給有名字的居民；其餘路人補上所屬地點 */
  assign(npcs) {
    const D = this.disc, by = new Map(); npcs.forEach((q, i) => { q.idx = i; if (!D.places.has(q.site)) q.site = D.siteAt(q.x, q.z)?.id || q.site; if (!by.has(q.site)) by.set(q.site, []); by.get(q.site).push(q); });
    const want = { elder: 'elder', matron: 'matron', baker: 'cook', merchant: 'merchant', child: 'kid', fisher: 'fisher', gateguard: 'guard', spearman: 'guard', knight: 'guard', ranger: 'walk', smith: 'merchant', herbalist: 'farmer', ferry: 'fisher', porter: 'porter' };
    for (const [id, f] of Object.entries(FOLK)) {
      const p = D.places.get(id); if (!p) continue; let best = null, bs = 1e9; for (const q of by.get(id) || []) { const d = Math.hypot(q.x - p.x, q.z - p.z), s = Math.abs(d - 9) + (q.role === (want[f[2]] || 'farmer') ? 0 : 7) + (q.role === 'walk' ? 2 : 0) + Math.abs(q.y - p.y) * 2; if (s < bs) { bs = s; best = q; } }
      if (!best || Math.hypot(best.x - p.x, best.z - p.z) > 18 || Math.abs(best.y - p.y) > 3) { // 沒有合適的站位就站在抵達點前方迎人
        const a = p.yaw + Math.PI + 0.42, st = D._standing(p.x + Math.sin(a) * 7.5, p.z + Math.cos(a) * 7.5, p.y + 1.2); best = { role: 'crowd', x: st.x, y: st.y, z: st.z, ry: Math.atan2(p.x - st.x, p.z - st.z), site: id, idx: npcs.length }; npcs.push(best); }
      best.named = id; best.look = f[2]; this.named.set(id, best);
    }
    this.npcs = npcs; this.dirty = true;
  }

  /** 任務操作點：貼著指定物件、站得住的位置 */
  _spot(d, i) {
    const key = `${d.at}|${d.f}|${i}`; if (this.spots.has(key)) return this.spots.get(key); const D = this.disc, p = D.places.get(d.at), top = p.scene ? p.y + 1.2 : 200; let list = [];
    if (d.f?.startsWith('ring:')) { const r = +d.f.slice(5); for (let k = 0; k < 3; k++) { const a = 0.7 + k * 2.1; list.push([p.cx + Math.cos(a) * r, p.cz + Math.sin(a) * r]); } }
    else if (d.f?.startsWith('@')) list = this.npcs.filter((q) => q.site === d.at && q.role === d.f.slice(1) && !q.named).map((q) => [q.x + Math.sin(q.ry) * 2.2, q.z + Math.cos(q.ry) * 2.2, q.y + 1.2]);
    else { const P = D.placer.place, ok = new Set((d.f || '').split('|')), R = (p.r + 16) ** 2; for (const [k, x, y, z] of P.inst) if (ok.has(P.names[k]) && (x - p.cx) ** 2 + (z - p.cz) ** 2 < R) list.push([x, z, y + 1.2]); const same = list.filter((c) => Math.abs(c[2] - 1.2 - p.y) < 14); if (same.length) list = same; /* 崖下平台上的物件不算 */ }
    if (!d.f?.startsWith('@')) { const open = list.filter((c) => D.outdoors(c[0], c[1])); if (open.length) list = open; } if (!list.length) list = [[p.x, p.z]]; list.sort((a, b) => Math.hypot(a[0] - p.x, a[1] - p.z) - Math.hypot(b[0] - p.x, b[1] - p.z)); const pick = []; for (const c of list) if (pick.every((q) => Math.hypot(q[0] - c[0], q[1] - c[1]) > 7)) pick.push(c); for (const c of list) if (!pick.includes(c)) pick.push(c);
    const c = pick[i % pick.length], st = D._standing(c[0], c[1], c[2] ?? top); if (st.y < 19.2 && d.at !== 'saltworks') { st.x = p.x; st.y = p.y; st.z = p.z; } this.spots.set(key, st); return st;
  }
  _person(id) { const q = this.named.get(id); return q ? { x: q.wx ?? q.x, y: q.wy ?? q.y0 ?? q.y, z: q.wz ?? q.z, npc: q } : null; }

  _rebuild() {
    this.dirty = false; const T = this.targets = [], st = this.state;
    for (const q of DISC_QUESTS) {
      const s = st[q.id]; if (!s) continue; if (s.status === 'available') { const p = this._person(q.giver); if (p) T.push({ ...p, id: `${q.id}:new`, kind: 'new', q }); continue; }
      const d = currentStep(st, q); if (!d) continue; if (d.k === 'talk' || d.k === 'choice') { const p = this._person(d.at); if (p) T.push({ ...p, id: `${q.id}:t${s.step}`, kind: 'turn', q, d }); } else { const p = this._spot(d, s.got || 0); T.push({ ...p, id: `${q.id}:${s.step}.${s.got || 0}`, kind: 'goal', q, d }); }
    }
  }
  _follow() { for (const t of this.targets) if (t.npc) { t.x = t.npc.wx ?? t.npc.x; t.y = t.npc.wy ?? t.npc.y0 ?? t.npc.y; t.z = t.npc.wz ?? t.npc.z; } }
  marks() { if (this.dirty) this._rebuild(); this._follow(); return this.targets.filter((t) => t.kind !== 'new' || Math.hypot(t.x - this.engine.playerPos.x, t.z - this.engine.playerPos.z) < 520); }

  _icon(kind) { const k = `i:${kind}`; if (this.tex.has(k)) return this.tex.get(k); const [t, c] = ICON[kind], v = document.createElement('canvas'); v.width = v.height = 96; const g = v.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = kind === 'goal' ? '700 64px sans-serif' : '900 84px Georgia, serif'; g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = 'rgba(18,14,8,.82)'; g.strokeText(t, 48, 52); g.fillStyle = c; g.fillText(t, 48, 52); const x = new THREE.CanvasTexture(v); x.colorSpace = THREE.SRGBColorSpace; this.tex.set(k, x); return x; }
  _name(id) { const en = isEn(), k = `n:${en ? 'en' : 'zh'}:${id}`; if (this.tex.has(k)) return this.tex.get(k); const [n, r] = (en && FOLK_EN[id]) ? FOLK_EN[id] : FOLK[id], v = document.createElement('canvas'); v.width = 384; v.height = 96; const g = v.getContext('2d'); g.textAlign = 'center'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(10,14,20,.86)'; g.lineWidth = 7; g.font = '700 38px "Noto Sans TC", sans-serif'; g.strokeText(n, 192, 40, 368); g.fillStyle = '#f7efdc'; g.fillText(n, 192, 40, 368); g.font = '500 25px "Noto Sans TC", sans-serif'; g.lineWidth = 5; g.strokeText(r, 192, 78, 368); g.fillStyle = '#d6bd86'; g.fillText(r, 192, 78, 368); const x = new THREE.CanvasTexture(v); x.colorSpace = THREE.SRGBColorSpace; this.tex.set(k, x); return x; }
  _sprite(i) { if (!this.pool[i]) { const m = new THREE.SpriteMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false }), s = new THREE.Sprite(m); s.renderOrder = 12; this.pool[i] = s; this.group.add(s); } return this.pool[i]; }

  update(dt, cam) {
    const e = this.engine, p = e.playerPos; this._t -= dt; if (this._t <= 0 || this.dirty) { this._t = 0.25; if (this.dirty) this._rebuild(); this._sync(p); }
    let n = 0; const show = e.started && e.isPlayCam?.() !== false; if (show) for (const t of this._near || []) {
      const px = t.npc ? t.npc.wx ?? t.x : t.x, pz = t.npc ? t.npc.wz ?? t.z : t.z, py = (t.npc ? t.npc.wy ?? t.y : t.y) + (t.npc ? (t.npc.look === 'child' ? 1.75 : 2.38) : 1.5), d = Math.hypot(px - cam.position.x, py - cam.position.y, pz - cam.position.z), k = Math.min(2.4, Math.max(0.42, d * 0.036));
      const s = this._sprite(n++), m = this._icon(t.kind); if (s.material.map !== m) { s.material.map = m; s.material.needsUpdate = true; } s.position.set(px, py + (t.npc ? 0.28 : 0) + k * 0.4 + Math.sin(e.elapsed * 2.2 + px) * 0.05, pz); s.scale.set(k, k, 1); s.material.opacity = Math.min(1, (150 - d) / 40); s.visible = true;
    }
    if (show) for (const q of this._folk || []) { const x = q.wx ?? q.x, y = (q.wy ?? q.y) + (q.look === 'child' ? 1.45 : 2.02), z = q.wz ?? q.z, d = Math.hypot(x - cam.position.x, z - cam.position.z), s = this._sprite(n++), m = this._name(q.named), k = Math.min(1.5, Math.max(0.72, d * 0.085)); if (s.material.map !== m) { s.material.map = m; s.material.needsUpdate = true; } s.position.set(x, y + k * 0.12, z); s.scale.set(k * 1.6, k * 0.4, 1); s.material.opacity = Math.min(1, (24 - d) / 6); s.visible = d < 24; }
    for (; n < this.pool.length; n++) this.pool[n].visible = false;
  }

  /** 每 0.25 秒整理附近的標記與互動點 */
  _sync(p) {
    this._follow();
    const e = this.engine, C = this.disc.crowd, near = []; for (const t of this.targets) { const d = Math.hypot(t.x - p.x, t.z - p.z); if (d < 150 && Math.abs(t.y - p.y) < 60) near.push([d, t]); } near.sort((a, b) => a[0] - b[0]); this._near = near.slice(0, 5).map((x) => x[1]);
    this._folk = []; const want = new Map(); if (C?.ready) {
      const R = []; for (const q of C.active) { const d = Math.hypot((q.wx ?? q.x) - p.x, (q.wz ?? q.z) - p.z); if (q.named && d < 26 && this._folk.length < 3) this._folk.push(q); if (d < REACH) R.push([d - (q.named ? 9 : 0), q]); }
      R.sort((a, b) => a[0] - b[0]); if (R[0]?.[1].named) R.length = 1; // 有名字的人在旁邊時，不讓路人搶走對話
      const busy = near.some(([d, t]) => d < (t.npc ? 4.2 : 3.6)); // 任務對象或任務物件就在手邊時，路人讓位
      for (const [, q] of R.slice(0, 2)) if (q.named || !busy) {
        const per = q.named ? null : personaForDiscNpc(q);
        const whoZh = q.named ? `${FOLK[q.named][1]}・${FOLK[q.named][0]}` : `${per.roleZh}・${per.nameZh}`;
        const whoEn = this._whoEn(q);
        want.set(`disc_npc_${q.idx}`, { type: 'npc', npcId: `disc:${q.idx}`, x: q.wx ?? q.x, y: q.wy ?? q.y, z: q.wz ?? q.z, radius: REACH, label: `[E] 與${whoZh}交談`, labelEn: `[E] Talk to ${whoEn}` });
      }
    }
    for (const [d, t] of near) if (!t.npc && d < 9) {
      const wait = t.d.tide === 'low' && e.waterY > LOW;
      const sIdx = this.state[t.q.id]?.step || 0;
      const dEn = DISC_QUESTS_EN[t.q.id]?.steps?.[sIdx];
      const lblEn = dEn?.label || t.d.label;
      want.set(`disc_q_${t.id}`, {
        type: 'disc', x: t.x, y: t.y, z: t.z, radius: 3.4, run: () => this._use(t),
        label: wait ? `[待退潮] ${t.d.label}（目前水位 ${e.waterY.toFixed(1)} m，需低於 ${LOW} m）` : `[E] ${t.d.label}${t.d.n > 1 ? `（${(this.state[t.q.id].got || 0) + 1}／${t.d.n}）` : ''}`,
        labelEn: wait ? `[Low Tide Only] ${lblEn} (Water ${e.waterY.toFixed(1)}m; needs < ${LOW}m)` : `[E] ${lblEn}${t.d.n > 1 ? ` (${(this.state[t.q.id].got || 0) + 1}/${t.d.n})` : ''}`
      });
    }
    const L = e.interactables; for (const [id, o] of this.live) if (!want.has(id)) { const i = L.indexOf(o); if (i >= 0) L.splice(i, 1); this.live.delete(id); }
    for (const [id, o] of want) { const c = this.live.get(id); if (c) Object.assign(c, o); else { o.id = id; this.live.set(id, o); L.push(o); } }
  }
  _whoEn(q) {
    if (q.named) { const f = FOLK_EN[q.named]; return f ? `${f[0]} (${f[1]})` : `${FOLK[q.named][1]}・${FOLK[q.named][0]}`; }
    const per = personaForDiscNpc(q);
    return `${per.nameEn} (${per.roleEn})`;
  }
  _who(q) {
    if (isEn()) return this._whoEn(q);
    if (q.named) return `${FOLK[q.named][1]}・${FOLK[q.named][0]}`;
    const per = personaForDiscNpc(q);
    return `${per.roleZh}・${per.nameZh}`;
  }

  /** 對話視窗用的人物定義 */
  def(id) {
    if (typeof id !== 'string' || !id.startsWith('disc:')) return null; const q = this.npcs?.[+id.slice(5)]; if (!q) return null; const p = this.disc.places.get(q.site), f = q.named && FOLK[q.named], fe = q.named && FOLK_EN[q.named];
    const per = q.named ? null : personaForDiscNpc(q);
    const pEn = p ? (OUTER_PLACE_NAMES_EN[p.id] || p.name) : 'Fjord';
    const namedRoleMap = { merchant: 'merchant', fisher: 'fisher', ferry: 'fisher', baker: 'cook', elder: 'elder', matron: 'matron', child: 'kid', gateguard: 'guard', spearman: 'guard', knight: 'guard', porter: 'porter' };
    const roleKey = per ? per.roleKey : (namedRoleMap[f?.[2]] || q.role || 'crowd');
    return {
      id,
      name: this._who(q),
      en: fe ? fe[0] : (per ? per.nameEn : this._whoEn(q)),
      role: isEn() ? (fe ? `${pEn} · ${fe[1]}` : `${pEn} · ${per.roleEn}`) : (f ? `${p?.name || ''}・${f[1]}` : `${p?.name || '鹽峽'}・${per.roleZh}`),
      roleEn: fe ? `${pEn} · ${fe[1]}` : `${pEn} · ${per.roleEn}`,
      roleKey,
      shopId: stallForNpc(roleKey, q.site),
      persona: per,
      catchphrase: '', questIds: [], q
    };
  }
  /** What a named resident says to someone passing by. */
  greeting(id) { const q = this.def(id)?.q; return !q?.named ? '' : (isEn() && FOLK_EN[q.named] ? FOLK_EN[q.named][2] : FOLK[q.named][3]); }
  quote(id) {
    const d = this.def(id); if (!d) return ''; const { q } = d, st = this.state, f = FOLK[q.site], fe = FOLK_EN[q.site], en = isEn();
    if (this._ask === id) {
      this._ask = null;
      const p = this.disc.places.get(q.site);
      const aTurn = this._askTurns.get(id) || 0;
      this._askTurns.set(id, aTurn + 1);
      const localLine = pickPlaceLine(q.site, q.idx, aTurn, en ? 'en' : 'zh');
      const note = en ? placeNote(p) : `${p.note}。`;
      if (localLine) {
        return en ? `“${localLine}”\n\n(${note})` : `「${localLine}」\n\n（${note}）`;
      }
      return en ? `“${note}”` : `「${note}」`;
    }
    if (q.named) {
      for (const x of DISC_QUESTS) {
        const c = currentStep(st, x);
        if (c && c.at === q.named && (c.k === 'talk' || c.k === 'choice')) {
          const se = stepEn(x, st[x.id].step);
          return this._timed(x, c, en && se?.say ? se.say : c.say);
        }
      }
      const n = DISC_QUESTS.find((x) => x.giver === q.named && st[x.id]?.status === 'available');
      const intro = en && fe ? fe[2] : f[3];
      if (!n) return intro;
      const ask = en && DISC_QUESTS_EN[n.id]?.ask ? DISC_QUESTS_EN[n.id].ask : n.ask;
      return `${intro}\n\n${ask}`;
    }
    const turn = this._turns.get(id) || 0;
    this._turns.set(id, turn + 1);
    const s = pickTalkLine({
      role: d.roleKey || q.role || 'crowd',
      site: q.site || '',
      idx: q.idx || 0,
      turn,
      context: this._talkContext(),
      lang: en ? 'en' : 'zh'
    });
    return en ? (s.startsWith('“') ? s : `“${s}”`) : (s.startsWith('「') ? s : `「${s}」`);
  }
  _timerSec(s) {
    if (!s?.t0) return -1;
    return s.t0 > 1e9 ? (Date.now() / 1000 - s.t0) : (this.engine.elapsed - s.t0);
  }
  _timed(x, c, sayTxt) {
    if (!c.timed) return sayTxt;
    const s = this._timerSec(this.state[x.id]);
    if (isEn()) {
      return s > 0 && s <= c.timed
        ? `${sayTxt}\n\n“${Math.round(s)} seconds! Faster than the manual.” Sophie presses the hourglass into your hand.`
        : `${sayTxt}\n\n“Over three minutes. ...Still, all three baskets lit. That already beats last year.”`;
    }
    return s > 0 && s <= c.timed ? `${sayTxt}\n\n「${Math.round(s)} 秒！比手冊還快。」索菲把沙漏塞進你手裡。` : `${sayTxt}\n\n「超過三分鐘了。……不過，三盆火都亮了。這已經比去年好。」`;
  }

  /** 對話選項。ctx：{ addAct(標題, 說明, 動作, 主要), close() } */
  actions(id, ctx) {
    const d = this.def(id); if (!d) return; const { q } = d, st = this.state, en = isEn(); const done = (fn) => () => { ctx.close(); fn(); return 'closed'; };
    if (q.named) {
      for (const x of DISC_QUESTS) {
        const c = currentStep(st, x); if (!c || c.at !== q.named) continue;
        const qe = qEn(x), se = stepEn(x, st[x.id].step), title = qe?.title || x.title;
        if (c.k === 'talk') ctx.addAct(en && se?.act ? se.act : c.act, en ? title : `《${x.title}》`, done(() => this._step(x)), true);
        else if (c.k === 'choice') c.opts.forEach((o, oi) => {
          const oe = se?.opts?.[oi];
          ctx.addAct(en && oe?.t ? oe.t : o.t, en && oe?.sub ? oe.sub : o.sub, done(() => this._step(x, o, '', oi)), true);
        });
      }
      for (const x of DISC_QUESTS) if (x.giver === q.named && st[x.id]?.status === 'available') {
        const qe = qEn(x);
        const rTitle = x.reward.title ? (en ? (qe?.rewardTitle || TITLES_EN[x.reward.title] || x.reward.title) : x.reward.title) : '';
        ctx.addAct(
          en ? `Accept Quest: ${qe?.title || x.en}` : `接取支線《${x.title}》`,
          en ? `${qe?.type || x.type} · ${x.reward.col.toLocaleString()} Col${rTitle ? ` · Title "${rTitle}"` : ''}` : `${x.type}・${x.reward.col.toLocaleString()} Col${x.reward.title ? `・稱號「${x.reward.title}」` : ''}`,
          done(() => this.accept(x)), true
        );
      }
    }
    const p = this.disc.places.get(q.site);
    if (!q.named) {
      ctx.addAct(en ? 'Keep chatting' : '多聊兩句', en ? 'Hear what else is on their mind' : '聽聽對方還想說什麼', () => {});
    }
    if (p) ctx.addAct(en ? `Ask about ${placeName(p)}` : `打聽${p.name}`, en ? 'Hear about this place' : '問問這裡的事', () => { this._ask = id; });
  }

  accept(x) {
    const s = this.state[x.id]; if (!s || s.status !== 'available') return; s.status = 'active'; s.step = 0; s.got = 0;
    this.engine.questLog?.accept?.(15, x.id); this.engine.audio.playUiPing?.(880);
    const qe = qEn(x);
    this.engine.cb.onToast?.(say(
      `📜 已接取《${x.title}》。${x.steps[0].obj}。`,
      `📜 Accepted "${qe?.title || x.en}". ${qe?.steps?.[0]?.obj || x.steps[0].obj}.`
    ), 'good');
    this._save();
  }
  _use(t) {
    const e = this.engine, s = this.state[t.q.id]; if (s?.status !== 'active' || currentStep(this.state, t.q) !== t.d) return;
    if (t.d.tide === 'low' && e.waterY > LOW) {
      detail(e.audio,'denied');
      e.cb.onToast?.(say(
        `🌊 水位 ${e.waterY.toFixed(1)} m，還太深。等退潮到 ${LOW} m 以下再來。`,
        `🌊 Water is ${e.waterY.toFixed(1)}m—too deep. Wait until the tide drops below ${LOW}m.`
      ), 'warn');
      return;
    }
    const se = stepEn(t.q, s.step);
    if (t.d.k === 'puzzle') {
      detail(e.audio,'puzzle');
      e.cb.onOpenPuzzle?.({ questId: t.q.id, kind: t.d.kind, title: isEn() && se?.title ? se.title : t.d.title, onSolved: () => { if (currentStep(this.state, t.q) === t.d) this._step(t.q); } });
      return;
    }
    if (t.d.timer) s.t0 = Date.now() / 1000;
    const gotIdx = s.got || 0;
    const line = (isEn() && Array.isArray(se?.say) && se.say[gotIdx]) ? se.say[gotIdx] : t.d.say?.[gotIdx];
    detail(e.audio,questSound(t.d)); this._step(t.q, null, line);
  }
  _step(x, opt = null, line = '', optIdx = -1) {
    const st = this.state, e = this.engine, c = currentStep(st, x); if (!c) return;
    const prevStep = st[x.id].step;
    const r = advanceStep(st, x); if (r === 'end') { this._finish(x, opt, c, prevStep, optIdx); return; }
    const n = currentStep(st, x); if (line) e.cb.onToast?.(line, 'info');
    if (r === 'next') {
      const qe = qEn(x), ne = stepEn(x, st[x.id].step);
      e.cb.onToast?.(say(`📜《${x.title}》${n.obj}`, `📜 "${qe?.title || x.en}": ${ne?.obj || n.obj}`), 'good');
    }
    this._save();
  }
  async _finish(x, opt, c, stepIdx = -1, optIdx = -1) {
    const e = this.engine, S = e.state, s = S.quests[x.id], L = e.questLog, add = (o, k) => { for (const i in k || {}) o[i] = (o[i] || 0) + k[i]; }; if (s.status === 'completed') return; s.status = 'completed'; s.choice = opt?.flag || null; this.dirty = true;
    let col = x.reward.col, title = x.reward.title; if (c.timed) { const t = this._timerSec(s); if (t > 0 && t <= c.timed) { col += 400; title = '三分鐘的火'; } }
    const paid = payReward(S, `quest.${x.id}`, () => { S.col += col; e.gainExp(x.reward.exp || 0); add(S.items, x.reward.items); add(S.materials, x.reward.mats); add(S.items, opt?.items); add(S.materials, opt?.mats); });
    if (title) S.title = title; if (x.flag) S.world_flags[x.flag] = true; if (opt?.flag) S.world_flags[opt.flag] = true;
    e.audio.playQuestComplete?.();
    const qe = qEn(x), oe = optIdx >= 0 ? stepEn(x, stepIdx)?.opts?.[optIdx] : null;
    if (opt?.toast) e.cb.onToast?.(isEn() && oe?.toast ? oe.toast : opt.toast, 'info');
    const titleEn = title ? (TITLES_EN[title] || qe?.rewardTitle || title) : '';
    if (paid) e.cb.onToast?.(say(
      `🎉《${x.title}》完成！獲得 ${col.toLocaleString()} Col${title ? `、稱號「${title}」` : ''}。`,
      `🎉 "${qe?.title || x.en}" Complete! Gained ${col.toLocaleString()} Col${title ? ` and Title "${titleEn}"` : ''}.`
    ), 'good');
    else e.cb.onRewardRepeat?.();
    this._save();
    try { await L?.accept?.(15, x.id); for (const k of ['accept', 'work', 'report']) await L?.advance?.(15, x.id, k); await L?.claim?.(15, x.id); } catch (err) { console.warn('[Floor015] quest log unavailable:', err); }
  }
  _save() { this.dirty = true; persistState(this.engine.state); this.engine._emitHud?.(); }

  /** 左上角的任務追蹤：離玩家最近的進行中目標 */
  tracked() {
    if (this.dirty) this._rebuild(); this._follow(); const p = this.engine.playerPos; let best = null, bd = 1e9, n = 0; for (const t of this.targets) if (t.kind !== 'new') { n++; const d = Math.hypot(t.x - p.x, t.z - p.z); if (d < bd) { bd = d; best = t; } } if (!best) return null;
    const en = isEn(), a = Math.atan2(best.x - p.x, -(best.z - p.z));
    const dir = (en ? ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] : ['北', '東北', '東', '東南', '南', '西南', '西', '西北'])[(Math.round(a / (Math.PI / 4)) + 8) % 8];
    const s = this.state[best.q.id], qe = qEn(best.q), se = stepEn(best.q, s.step);
    const objTxt = en && se?.obj ? se.obj : best.d.obj;
    const countTxt = best.d.k === 'use' && best.d.n > 1 ? (en ? ` (${s.got || 0}/${best.d.n})` : `（${s.got || 0}／${best.d.n}）`) : '';
    return {
      title: en ? (qe?.title || best.q.en) : best.q.title,
      more: n - 1,
      text: `${objTxt}${countTxt}`,
      where: bd < 6
        ? say('就在附近', 'Nearby')
        : (en ? `${dir} ${bd < 1000 ? `${Math.round(bd / 5) * 5}m` : `${(bd / 1000).toFixed(1)} km`}` : `${dir}方 ${bd < 1000 ? `${Math.round(bd / 5) * 5} 公尺` : `${(bd / 1000).toFixed(1)} 公里`}`)
    };
  }

  /** 任務頁顯示的目前進度；warp 供「前往」按鈕使用 */
  note(id) {
    const x = DISC_QUEST_MAP.get(id), s = x && this.state[id]; if (!s) return null; const en = isEn();
    if (s.status === 'available') {
      const p = this.disc.places.get(x.giver);
      return p ? { text: en ? `Giver at ${placeName(p)}` : `委託人在${p.name}`, warp: p.id, name: placeName(p) } : null;
    }
    const d = currentStep(this.state, x); if (!d) return null; const p = this.disc.places.get(d.at), se = stepEn(x, s.step);
    const objTxt = en && se?.obj ? se.obj : d.obj;
    const countTxt = d.k === 'use' && d.n > 1 ? (en ? ` (${s.got || 0}/${d.n})` : `（${s.got || 0}／${d.n}）`) : '';
    return {
      text: en ? `Current: ${objTxt}${countTxt}${d.tide === 'low' ? ' · Low Tide Only' : ''}` : `目前：${d.obj}${d.k === 'use' && d.n > 1 ? `（${s.got || 0}／${d.n}）` : ''}${d.tide === 'low' ? '・限低潮' : ''}`,
      warp: p?.id, name: placeName(p)
    };
  }
  dispose() { for (const o of this.live.values()) { const i = this.engine.interactables.indexOf(o); if (i >= 0) this.engine.interactables.splice(i, 1); } this.live.clear(); for (const s of this.pool) s.material.dispose(); for (const t of this.tex.values()) t.dispose(); this.group.removeFromParent(); }
}
