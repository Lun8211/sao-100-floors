// 第 85 層的介面：和第 24 層同一套共用外框（docs/shared/status-hud/frame.js、menu-frame.js）與狀態顯示層（status-hud.js）。
// 這裡只放本層的名稱、按鈕與按鍵字，並把外框的事件轉成本層的動作。本層原本的按鈕列、搖桿、動作鍵、標題框與任務追蹤
// 留在頁面上但隱藏，它們的程式（音樂、日夜、日誌、對話提示）照常運作，外框只是按它們、讀它們。
import * as T from '../floor-041/three.module.min.js';
import { createHudFrame } from '../../shared/status-hud/frame.js';
import { createStatusHud } from '../../shared/status-hud/status-hud.js';
import { createMenuFrame } from '../../shared/status-hud/menu-frame.js';
import { byDevice } from '../../shared/status-hud/keys.js';
import { ELITE, FIELD } from '../../shared/elite/elite.js';
import { statsOf } from './elites.js';
import { PLAYER, SKILLS, PLAYER_LEVEL, growthAt } from './combat.js';
import { POTIONS } from './potions.js';

// 技能鍵：K、L 兩個劍技，按住 Q 格擋；本層沒有突進鍵。
export const keys = { dash: '', main: 'K', guard: 'Q', burst: 'L' };
const icons = {
  sound: 'M3 9h4l5-4v14l-5-4H3z M16 8q5 4 0 8m3-11q8 7 0 14',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14m6-12v14',
  night: 'M20 15A8.5 8.5 0 0 1 9 4a8.5 8.5 0 1 0 11 11z',
  journal: 'M5 3h14v18H5zM9 3v18M12 8h4m-4 4h4',
  atlas: 'M12 2 7 7v14h10V7zM7 11h10M7 15h10M12 2v5',
  swap: '<circle cx="10" cy="8" r="3"/><path d="M3 20q0-10 13-6m1-11 4 4-4 4m-2-4h6"/>',
};
// 按鈕的名稱；有鍵盤時才附上按鍵
const named = (label, key) => byDevice(`${label}（${key}）`, label);
export const frame = {
  name: '85F', hero: '桐人', place: '尼德拉特', title: '85F　／　清流石窟', loading: '連線至第 85 層…',
  before: '#toast', keys, interactKey: 'E', guardZoom: true, minimapEvent: { id: 'ui.map', open: true },
  labels: { attack: '攻擊', dodge: '翻滾' },
  buttons: [
    { id: 'sound', label: '音樂', icon: icons.sound, toggle: ['音樂開', '音樂關'], event: { id: 'sound.toggle' } },
    { id: 'openMap', label: named('開啟全層地圖', 'M'), icon: icons.map, event: { id: 'ui.map' }, solo: true },
    { id: 'night', label: named('夜晚', 'N'), icon: icons.night, pressed: false, event: { id: 'world.night' } },
    { id: 'openJournal', label: named('任務日誌', 'O'), icon: icons.journal, event: { id: 'ui.journal' } },
    { id: 'atlas', label: '百層塔圖', icon: icons.atlas, href: '../../#atlas' },
    { id: 'switch', label: named('切換主角', 'Tab'), icon: icons.swap, party: true, solo: true },
  ],
};
const potionOf = (id) => Object.keys(POTIONS).find((k) => POTIONS[k].id === id);
const dirs = { 'move.forward': [0, 1], 'move.back': [0, -1], 'move.left': [-1, 0], 'move.right': [1, 0] };

/**
 * act：{ attack, skill(id), dodge, guard(on), use, select(slot), map, night, sound, journal, potion(kind) }
 * 讀：{ fight, story, hud, state, hero, journal, bag, potions, wallet, music }
 */
export function attachFrame(act, { fight, story, hud, state, hero, journal, bag, potions, wallet, music, debug }) {
  const held = new Map();
  const ok = (v) => (v === false ? 'rejected' : 'accepted');
  function send(e) {
    const { id, phase } = e;
    if (dirs[id]) { if (phase === 'stop') held.delete(id); else held.set(id, e.value ?? 1); return 'accepted'; }
    if (id === 'combat.attack') return ok(act.attack());
    if (id === 'combat.skill') return ok(act.skill('arc'));
    if (id === 'combat.burst') return ok(act.skill('leap'));
    if (id === 'combat.parry') { act.guard(phase !== 'stop'); return 'accepted'; }
    if (id === 'move.sprint') return ok(act.dodge());
    if (id === 'world.interact') return ok(act.use());
    if (id === 'party.select') { act.select(e.slot); return 'accepted'; }
    if (id === 'ui.map') { act.map(e.open); return 'accepted'; }
    if (id === 'world.night') { act.night(); return 'accepted'; }
    if (id === 'sound.toggle') { act.sound(); return 'accepted'; }
    if (id === 'ui.journal' || id === 'ui.menu') { act.journal(); return 'accepted'; }
    if (id === 'ui.back') { if (journal.open) act.journal(false); return 'accepted'; }
    if (id === 'item.use') { const k = potionOf(e.item); if (k) act.potion(k); return 'accepted'; }
    return 'unsupported';
  }
  const ui = createHudFrame({ ...frame, send, icon: () => null });
  // 小地圖：本層的小地圖畫布放進外框的小地圖鈕
  const mini = document.getElementById('minimapCanvas');
  if (mini) ui.setMinimap(mini);
  const status = createStatusHud({ name: '85F', send, foldKey: debug ? '' : 'KeyH', nodes: ui.nodes.status });

  // 任務日誌放進共用的 SAO 選單視窗（和第 24 層的選單同一個外框）
  const dialog = document.getElementById('menu');
  const sheet = journal.el, home = sheet.parentElement;
  const win = createMenuFrame(dialog, { rail: [['log', '任務日誌', 'JOURNAL', 'journal'], ['map', '地圖', 'MAP', 'map']], floor: '85F',
    send, visit: (to) => { if (to === 'map') { act.journal(false); act.map(); } }, hosts: { home, log: sheet } });
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); act.journal(false); });
  dialog.addEventListener('close', () => { if (journal.open) act.journal(false); });
  function menu() {
    if (journal.open && !dialog.open) { win.show('log'); dialog.showModal(); }
    else if (!journal.open && dialog.open) { win.show(''); dialog.close(); home.append(sheet); }
  }

  const v = new T.Vector3(), out = {};
  const prompt = document.getElementById('prompt');
  const hints = (names) => [
    'WASD 或搖桿行走 · 按住 Shift 跑步 · 拖曳轉向 · Tab 切換主角 · E 互動 · 1、2 喝藥 · M 地圖 · O 日誌 · N 日夜 · H 說明',
    `J 攻擊 · K ${names.arc} · L ${names.leap} · 按住 Q 格擋 · Space 翻滾`,
  ];
  return {
    ui,
    /** 搖桿與鍵盤以外的移動量 [x, y] */
    vec() { let x = 0, y = 0; for (const [id, k] of held) { x += dirs[id][0] * k; y += dirs[id][1] * k; } return [x, y]; },
    drop() { ui.drop(); held.clear(); },
    update(dt) {
      const pc = fight.pc, step = story.quest?.step;
      const foes = [];
      let near = false;
      for (const f of fight.foes.list) {
        if (f.st === 'dead' || !f.g.visible) continue;
        const d = Math.hypot(f.x - state.x, f.y - state.y);
        if (f.st !== 'idle' || d < 9) near = near || d < 24;
        if (f.st === 'idle' && !(f.elite && d < FIELD.notice)) continue; // 菁英走近就看得到名牌
        fight.screen(v.copy(f.g.position).setY(f.g.position.y + 2.6 * f.size), out);
        if (!out.ok) continue;
        foes.push({ id: f.id ?? f.g.id, name: statsOf(f).name, level: PLAYER_LEVEL, share: f.hp / f.max, named: true, x: out.x / innerWidth, y: out.y / innerHeight });
      }
      const ready = near || (fight.tri.engaged && !fight.tri.dead);
      const names = { arc: hero?.skillName('arc') ?? SKILLS.arc.name, leap: hero?.skillName('leap') ?? SKILLS.leap.name };
      const cd = (k) => ({ left: Math.max(0, pc.cd[k]) / SKILLS[k].cd, seconds: Math.ceil(pc.cd[k]) });
      const party = hero ? hero.party().map(({ slot, id, name, active }) => ({ slot, id, name, active })) : [{ slot: 1, id: 'kirito', name: '桐人', active: true }];
      const words = prompt?.classList.contains('on') ? prompt.textContent.replace(/^E\s*/, '') : '';
      ui.render({ party, prompt: words ? { label: words } : null, minimap: true,
        combat: { ready, skills: [{ slot: 'main', name: names.arc, ...cd('arc') }, { slot: 'guard', name: '格擋', left: 0 }, { slot: 'burst', name: names.leap, ...cd('leap') }] } });
      ui.setToggle('sound', !music.muted, ['音樂開', '音樂關']);
      ui.setToggle('night', state.night);
      ui.setToggle('openJournal', journal.open);
      const quick = Object.entries(POTIONS).map(([k, p], i) => ({ id: p.id, name: p.name, count: bag.count(p.id), slot: String(i + 1), left: potions.cooldown > 0 ? Math.ceil(potions.cooldown) + 's' : '' }))
        .filter((q) => q.count > 0);
      status.tick(dt);
      status.render({
        place: hud.lastZone ?? '尼德拉特', objective: step?.goal, message: step?.where, ready: true, hints: hints(names),
        hp: { now: Math.max(0, Math.round(pc.hp)), max: PLAYER.hp },
        growth: growthAt(fight.exp), effects: pc.fx.view(),
        quick, wallet: wallet.col(),
        combat: { foes, ready },
      });
      for (const n of ui.nodes.status.foes.children) n.classList.toggle('elite', n.textContent.endsWith(ELITE.suffix)); // 菁英的名字用金色大字
      menu();
    },
  };
}
