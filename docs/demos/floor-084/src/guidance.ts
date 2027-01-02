// AI-assisted original floor implementation for @Angus20030.
// Wayfinding and the traveller's menu, added after the 2026-12-25 playtest:
//  - a floating diamond over the current objective with its name and distance,
//    pinned to the screen edge with an arrow when it is off screen;
//  - name plates over the three townsfolk when the player is near;
//  - menu tabs for quests, a route map, the bag and settings.
import * as THREE from 'three/webgpu';
import { CELL, SPOTS, ZONES } from './floor.config.js';
import type { Materials } from './environment.js';
import type { TimeMode, WeatherMode } from './sky-weather.js';

export interface Waypoint { x: number; z: number; y: number; name: string }

export interface Settings { flash: number; shake: boolean; look: number; time: TimeMode; weather: WeatherMode }
const TIMES: TimeMode[] = ['real', 'day', 'dusk', 'night'];
const WEATHERS: WeatherMode[] = ['auto', 'clear', 'cloudy', 'rain', 'snow'];
const SETTINGS_KEY = 'floor-084-settings';
export function loadSettings(): Settings {
  // players who ask their system for reduced motion start with flash and shake off
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fallback: Settings = { flash: calm ? 0 : .5, shake: !calm, look: 1, time: 'real', weather: 'auto' };
  try {
    const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<Settings>;
    return {
      flash: typeof stored.flash === 'number' ? Math.min(1, Math.max(0, stored.flash)) : fallback.flash,
      shake: typeof stored.shake === 'boolean' ? stored.shake : fallback.shake,
      look: typeof stored.look === 'number' ? Math.min(2, Math.max(.4, stored.look)) : fallback.look,
      time: TIMES.includes(stored.time as TimeMode) ? stored.time as TimeMode : fallback.time,
      weather: WEATHERS.includes(stored.weather as WeatherMode) ? stored.weather as WeatherMode : fallback.weather,
    };
  } catch { return fallback; }
}
function storeSettings(settings: Settings) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* private mode */ }
}

const projected = new THREE.Vector3();

export function createGuidance(scene: THREE.Scene, camera: THREE.PerspectiveCamera, materials: Materials) {
  const pin = document.getElementById('waypoint')!;
  const pinName = document.getElementById('waypoint-name')!;
  const pinDistance = document.getElementById('waypoint-distance')!;
  const plates = Array.from(document.querySelectorAll<HTMLElement>('.nameplate'));

  // a slowly turning glow diamond over the objective
  const gem = new THREE.Group();
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(.36, 0), materials.ember);
  crystal.scale.y = 1.6;
  const halo = new THREE.Mesh(new THREE.TorusGeometry(.62, .035, 6, 32), materials.ember);
  halo.rotation.x = Math.PI / 2;
  gem.add(crystal, halo);
  gem.visible = false;
  scene.add(gem);

  let lastText = '';
  function place(node: HTMLElement, x: number, y: number) {
    node.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
  }

  function update(target: Waypoint | null, player: THREE.Vector3, time: number, people: { x: number; y: number; z: number; name: string }[]) {
    const w = innerWidth, h = innerHeight;
    gem.visible = Boolean(target);
    pin.hidden = !target;
    if (target) {
      const distance = Math.hypot(target.x - player.x, target.z - player.z);
      gem.position.set(target.x, target.y + 2.9 + Math.sin(time * 2.2) * .12, target.z);
      gem.rotation.y = time * 1.4;
      // the diamond fades out once the player is standing at the objective
      gem.visible = distance > 2.2;
      projected.set(target.x, target.y + 3.4, target.z).project(camera);
      const behind = projected.z > 1;
      let sx = (projected.x + 1) / 2 * w, sy = (1 - projected.y) / 2 * h;
      const margin = 56;
      const inside = !behind && sx > margin && sx < w - margin && sy > margin && sy < h - margin;
      pin.classList.toggle('edge', !inside);
      if (!inside) {
        let dx = sx - w / 2, dy = sy - h / 2;
        if (behind) { dx = -dx; dy = -dy; if (Math.abs(dy) < 1) dy = h; }
        const scale = Math.min((w / 2 - margin) / Math.max(1, Math.abs(dx)), (h / 2 - margin) / Math.max(1, Math.abs(dy)));
        sx = w / 2 + dx * scale; sy = h / 2 + dy * scale;
        pin.style.setProperty('--arrow', `${Math.atan2(dy, dx)}rad`);
      }
      place(pin, sx, sy);
      const text = `${target.name}|${Math.round(distance)}`;
      if (text !== lastText) {
        lastText = text;
        pinName.textContent = target.name;
        pinDistance.textContent = `${Math.round(distance)} m`;
      }
    }
    for (let i = 0; i < plates.length; i++) {
      const person = people[i];
      const plate = plates[i];
      if (!person) { plate.hidden = true; continue; }
      const distance = Math.hypot(person.x - player.x, person.z - player.z);
      projected.set(person.x, person.y + 2.05, person.z).project(camera);
      // the objective's own label already names this person
      const named = Boolean(target && target.name.startsWith(person.name));
      const visible = !named && distance < 14 && projected.z < 1 && Math.abs(projected.x) < 1.05 && Math.abs(projected.y) < 1.05;
      plate.hidden = !visible;
      if (!visible) continue;
      if (plate.textContent !== person.name) plate.textContent = person.name;
      plate.style.opacity = String(Math.min(1, (14 - distance) / 4));
      place(plate, (projected.x + 1) / 2 * w, (1 - projected.y) / 2 * h);
    }
  }
  return { update };
}

export interface MenuState {
  story: number; records: number; shortcut: boolean; forged: number; coins: number; heals: number;
  bossCleared: boolean; completed: boolean; objective: string; player: THREE.Vector3; target: Waypoint | null;
}

const MAIN_STEPS = ['和鉚火工棚的陸鉚交談', '越過三衡風橋，校準子午巨鏡', '進入配重井，救出吊籠工人',
  '擊敗失控監工，拉下制動柄', '擊敗守層者・星穹鋼鐵帝王', '啟動第 085 層轉移門'];

export function createMenu(settings: Settings, onSettings: (settings: Settings) => void) {
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-tab]'));
  const panels = Array.from(document.querySelectorAll<HTMLElement>('[data-panel]'));
  const quests = document.getElementById('quest-list')!;
  const bag = document.getElementById('bag-list')!;
  const map = document.getElementById('menu-map') as HTMLCanvasElement;
  const flash = document.getElementById('set-flash') as HTMLInputElement;
  const shake = document.getElementById('set-shake') as HTMLInputElement;
  const look = document.getElementById('set-look') as HTMLInputElement;
  const timeSelect = document.getElementById('set-time') as HTMLSelectElement;
  const weatherSelect = document.getElementById('set-weather') as HTMLSelectElement;
  let last: MenuState | null = null;

  function show(name: string) {
    for (const tab of tabs) tab.setAttribute('aria-selected', String(tab.dataset.tab === name));
    for (const panel of panels) panel.hidden = panel.dataset.panel !== name;
    if (name === 'map' && last) drawMap(last);
  }
  for (const tab of tabs) tab.addEventListener('click', () => show(tab.dataset.tab!));

  flash.value = String(Math.round(settings.flash * 100));
  shake.checked = settings.shake;
  look.value = String(Math.round(settings.look * 100));
  timeSelect.value = settings.time;
  weatherSelect.value = settings.weather;
  const changed = () => {
    settings.flash = Number(flash.value) / 100;
    settings.shake = shake.checked;
    settings.look = Number(look.value) / 100;
    settings.time = timeSelect.value as TimeMode;
    settings.weather = weatherSelect.value as WeatherMode;
    storeSettings(settings);
    onSettings(settings);
  };
  for (const input of [flash, shake, look, timeSelect, weatherSelect]) input.addEventListener('input', changed);

  function row(list: HTMLElement, items: [string, string, string?][]) {
    list.replaceChildren(...items.map(([label, value, state]) => {
      const li = document.createElement('li');
      if (state) li.dataset.state = state;
      const name = document.createElement('span'); name.textContent = label;
      const detail = document.createElement('b'); detail.textContent = value;
      li.append(name, detail);
      return li;
    }));
  }

  function refresh(state: MenuState) {
    last = state;
    const done = [state.story >= 1, state.story >= 2, state.story >= 3, state.story >= 4, state.bossCleared, state.completed];
    const current = done.indexOf(false);
    const recordCount = [0, 1, 2].filter(i => state.records & (1 << i)).length;
    row(quests, [
      ...MAIN_STEPS.map((step, i): [string, string, string] =>
        [step, done[i] ? '完成' : i === current ? '進行中' : '', done[i] ? 'done' : i === current ? 'current' : 'todo']),
      ['支線〈星圖借據〉：帶回三張觀測記錄', `${recordCount}／3`, recordCount === 3 ? 'done' : 'side'],
      ['鋼刃強化（鉚火工棚鍛台）', `+${state.forged}／5`, state.forged >= 5 ? 'done' : 'side'],
      ['外殼檢修路捷徑', state.shortcut ? '已開通' : '未開通', state.shortcut ? 'done' : 'side'],
    ]);
    row(bag, [
      ['回復結晶（R 使用）', `× ${state.heals}`],
      ['Col', String(state.coins)],
      ['鋼刃', state.forged ? `強化 +${state.forged}` : '未強化'],
      ['觀測記錄', `${recordCount}／3`],
      ...(state.bossCleared ? [['歸零棘輪（LA 獎勵）', '已取得'] as [string, string]] : []),
    ]);
    if (!panels.find(panel => panel.dataset.panel === 'map')!.hidden) drawMap(state);
  }

  // A top-down strip of the playable route: zones, people, records, you and the goal.
  function drawMap(state: MenuState) {
    const ctx = map.getContext('2d');
    if (!ctx) return;
    const W = map.width, H = map.height;
    const sx = (W - 40) / 250, sz = (H - 70) / 76;
    const px = (x: number) => 20 + x * sx, pz = (z: number) => 34 + (z + 38) * sz;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0d1826'; ctx.fillRect(0, 0, W, H);
    const tints = ['#3a4a63', '#5b4434', '#3f5168', '#38506a', '#3d4656', '#4d3f40', '#3f4c5c'];
    ctx.font = '12px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
    ZONES.forEach((zone, i) => {
      const x0 = zone.from * CELL, x1 = (zone.to + 1) * CELL, half = zone.width * CELL + 4;
      ctx.fillStyle = tints[i % tints.length];
      ctx.fillRect(px(x0), pz(-half), (x1 - x0) * sx, half * 2 * sz);
      ctx.fillStyle = '#d8e4ea';
      ctx.fillText(zone.name, px((x0 + x1) / 2), i % 2 ? H - 12 : 20);
    });
    const dot = (x: number, z: number, colour: string, r = 4) => {
      ctx.fillStyle = colour; ctx.beginPath(); ctx.arc(px(x), pz(z), r, 0, Math.PI * 2); ctx.fill();
    };
    SPOTS.records.forEach(([x, z], i) => { if (!(state.records & (1 << i))) dot(x, z, '#81e6ec', 3); });
    dot(...SPOTS.artisan, '#e8be72'); dot(...SPOTS.mirror, '#e8be72'); dot(...SPOTS.worker, '#e8be72');
    if (state.target) {
      const tx = px(state.target.x), tz = pz(state.target.z);
      ctx.fillStyle = '#ffb35c';
      ctx.beginPath(); ctx.moveTo(tx, tz - 8); ctx.lineTo(tx + 6, tz); ctx.lineTo(tx, tz + 8); ctx.lineTo(tx - 6, tz); ctx.fill();
    }
    dot(state.player.x, state.player.z, '#ffffff', 5);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath();
    ctx.arc(px(state.player.x), pz(state.player.z), 9, 0, Math.PI * 2); ctx.stroke();
  }

  return { refresh, show };
}
