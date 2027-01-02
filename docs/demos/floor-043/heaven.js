import { T } from './kit.js';
import { R } from './layout.js';
import { AincradClock, jstToMs } from '../../shared/sky/sky-core.js';
import { AincradSky, loadSkyData } from '../../shared/sky/sky-render.js';

// 全塔共用天空的接線。日月星辰、雲和流星都由 docs/shared/sky 提供，這裡只寫本層的色調與預覽時刻。
// 天幕只蓋到外緣的話，平視遠方時地平線一帶是塔外的主雲層，第 43 層在雲下，總是一片灰。
// 城裡和花田讓天幕一路垂到天邊，落日和星星才看得到。站在外緣仍看塔外真實的天空。
const dome = (radiusM) => ({ heightM: 380, lightingFrom: 'dome', areas: [{ shape: 'disk', center: [0, 0], radiusM, show: 'projection' }] });
const clear = {
  id: 'floor-043',
  floor: 43,
  name: { zh: '第 43 層・星芒花海', en: 'Floor 43 · Starbloom Sea' },
  dome: dome(500000),
  atmosphere: { turbidity: 0.8, rayleigh: 1.1, exposure: 1.05 },
  fog: { density: 0.00039, horizonHaze: 0.3 },
  clouds: { coverage: 0.38, density: 0.9, speed: 1, altitudeM: 1600, windDeg: 67 },
  stars: { brightness: 1.5, milkyWay: 1.8 },
  sun: { intensity: 0.45 },
};
const tinted = (day, dusk, night, mix, clouds, haze) => ({
  ...clear,
  atmosphere: { ...clear.atmosphere, turbidity: 3, gradient: { mix, ...(dusk ? { day, dusk, night } : { night: day }) } },
  clouds: { ...clear.clouds, ...clouds },
  fog: { ...clear.fog, horizonHaze: haze },
});
const pair = (zenith, horizon) => ({ zenith, horizon });
// 日暮把霞光加濃，太陽也亮一些。
const glowing = {
  ...clear,
  atmosphere: { ...clear.atmosphere, turbidity: 1.6, gradient: { mix: 0.42, dusk: pair('#39477f', '#f0874c') } },
  clouds: { ...clear.clouds, coverage: 0.42 },
  sun: { intensity: 0.62 },
};
// 夜空偏藍，星河比真實的亮一些。城裡燈火多，照實畫會看不見。
const starry = {
  ...tinted(pair('#0d1c4a', '#33508c'), null, null, 0.62, { coverage: 0.24, density: 0.7 }, 0.3),
  stars: { brightness: 3.4, milkyWay: 4 },
  moon: { glow: 1.6 },
};
// 火境的天壓著煙，土境的天染上沙色。
const smoke = tinted(pair('#4a2723', '#a8482a'), pair('#35191b', '#a03a1e'), pair('#12080b', '#4a1710'), 0.95, { coverage: 0.62, density: 1.1, color: '#6e3a30' }, 0.6);
const sand = tinted(pair('#a98a68', '#e2ae72'), pair('#6d4a45', '#d98a4c'), pair('#17120f', '#4c3420'), 0.72, { coverage: 0.42, density: 0.8, color: '#f0cfa4' }, 0.7);
const [rim, rimNight] = [clear, starry].map((p) => ({ ...p, dome: dome(R) }));
export const presets = { clear, glowing, starry, smoke, sand, rim, rimNight };
const presetOf = (id, hour) => (/^[FW]04$/.test(id) ? smoke : /^[FW]05$/.test(id) ? sand : id === 'E01' ? (hour === 2 ? rimNight : rim) : [clear, glowing, starry][hour]);

// 起雲下雨時的同一片天。k 從零到一，雲越厚天越灰，日月和星星跟著淡。煙、沙和塔外的天不變。
const gray = { day: pair('#7d8b9b', '#b4bfc9'), dusk: pair('#4a5068', '#a08f92'), night: pair('#10182e', '#2c3a58') },
  mixed = (a, b, k) => '#' + new T.Color(a).lerp(new T.Color(b), k).getHexString();
export function overcast(p, k) {
  if (!k || ![clear, glowing, starry].includes(p)) return p;
  const lerp = (a, b) => a + (b - a) * k,
    kept = p.atmosphere.gradient,
    gradient = { mix: lerp(kept?.mix ?? 0, 0.78) };
  for (const part in gray)
    if (kept ? kept[part] : true) gradient[part] = kept ? pair(mixed(kept[part].zenith, gray[part].zenith, k), mixed(kept[part].horizon, gray[part].horizon, k)) : gray[part];
  return {
    ...p,
    atmosphere: { ...p.atmosphere, gradient },
    clouds: { ...p.clouds, coverage: lerp(p.clouds.coverage, 1), density: lerp(p.clouds.density, 1), color: mixed(p.clouds.color ?? '#ffffff', '#aeb8c3', k) },
    stars: { brightness: lerp(p.stars.brightness, 0.2), milkyWay: lerp(p.stars.milkyWay, 0) },
  };
}

// 各機位的影子早已定好方向。從一年裡挑出太陽正好在那裡的時刻，天上和地上的光就對得起來。
// 數字是月、日、時、分（日本時間）。北面來光的機位沒有對應的時刻，取最接近的。
const day = {
  C01: [9, 13, 14, 20],
  C02: [5, 22, 15, 10],
  S01: [6, 22, 15, 10],
  S02: [11, 1, 12, 0],
  S03: [6, 22, 17, 10],
  F01: [5, 19, 6, 50],
  F02: [6, 22, 17, 10],
  F03: [6, 22, 15, 10],
  F04: [11, 22, 10, 20],
  F05: [10, 19, 14, 30],
  F07: [12, 4, 10, 0],
  F08: [2, 13, 15, 0],
  F09: [5, 7, 17, 0],
  T01: [6, 22, 16, 10],
  E01: [4, 25, 16, 0],
  W01: [6, 22, 7, 10],
  W02: [6, 22, 7, 30],
  W03: [4, 4, 12, 20],
  W04: [6, 19, 17, 40],
  W05: [11, 28, 15, 0],
};
Object.assign(day, { S04: day.S02, S05: day.S03, F06: day.F01, T02: day.T01, T03: day.T01 });
// 孤塔的暮色要有霞光落在塔後。塔在東邊，借用日出前後的天色。
const dusk = { S02: [6, 16, 5, 2], S04: [6, 16, 5, 2] };
// 正午不分機位，太陽都在最高的地方。
const zenith = [6, 22, 12, 10];
// 紫藤城的清晨：太陽剛離開地平線。只有 main.js 選了清晨才打開。
export const early = { on: false };
const moment = (id, hour, high) => {
  const at = early.on && !hour && !high ? [6, 16, 5, 20] : high ? zenith : hour === 2 ? [9, 22, 21, 0] : (hour ? dusk[id] : day[id]) ?? (hour ? [10, 28, 16, 36] : [9, 7, 14, 10]);
  return jstToMs(2026, ...at);
};

export function heaven(renderer, scene, camera) {
  loadSkyData();
  const eco = new URLSearchParams(location.search).get('quality') === 'eco';
  const sky = new AincradSky({ renderer, scene, camera, preset: clear, quality: eco && innerWidth >= 790 ? 'low' : 'auto', nightVision: false });
  // 天幕位於遠裁面、只讀深度。實景先寫入深度，屋頂與地面後方就不必重算兩層天空。
  sky.skyMesh.renderOrder = 100;
  sky.skyProjMesh.renderOrder = 101;
  // 水面倒影只看這一層。
  sky.group.traverse((o) => o !== sky.skyEnvMesh && o.layers.enable(2));
  // 給反光用的那一份本層沒有用到，不必編譯。
  sky.skyEnvMesh.userData.ghost = true;
  // 完整的天空要編好幾秒，還會佔滿編譯用的執行緒，街景跟著卡住。
  // 先以共用天空附的簡化版開場，開場以後才編完整的，編好再淡入。
  // 共用天空原本會自己提早開始編，這裡改由 show 決定時機。
  sky._compileKick = null;
  let dawn = 0;
  const { uIntro, uStarIntro } = sky.uniforms;
  const complete = async () => {
    // 俯瞰直接畫到螢幕，其他機位先畫進後製用的緩衝，兩者的著色器不同。
    const buffer = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType });
    await sky
      .precompile({ renderTarget: /^#M/.test(location.hash) ? null : buffer })
      .catch((e) => console.error('[floor-043] sky', e));
    buffer.dispose();
    // 簡化版留在上層漸漸隱去。
    sky.skyQuickMesh.visible = true;
    uIntro.value = uStarIntro.value = 0;
    dawn = performance.now();
  };
  const fade = () => {
    if (dawn <= 0) return;
    const k = Math.min(1, (performance.now() - dawn) / 1100);
    uIntro.value = k * k * (3 - 2 * k);
    uStarIntro.value = uIntro.value;
    if (k < 1) return;
    sky.skyQuickMesh.visible = false;
    dawn = -1;
  };
  const clock = new AincradClock();
  let live = false,
    stage = '',
    ms = 0,
    last = 0,
    worn = clear,
    shade = 0;
  const phase = (y) => (y > 0.24 ? 0 : y > -0.07 ? 1 : 2);
  return {
    sky,
    // 開場時呼叫。
    show() {
      complete();
    },
    // 正在淡入，畫面要一直更新。
    get dawning() {
      return dawn > 0;
    },
    get whole() {
      return dawn < 0;
    },
    get live() {
      return live;
    },
    // 跟隨塔鐘時，依太陽高低決定街燈和配色用哪一套。
    follow(on) {
      live = on;
      stage = '';
      if (live) this.advance('', 0, true);
      return live ? phase(sky.lighting.sunDir.y) : 0;
    },
    get hour() {
      return phase(sky.lighting.sunDir.y);
    },
    advance(id, hour, moving, high = false, cloud = 0) {
      const now = performance.now(),
        dt = moving && last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      // 雲量分四十級換，慢慢聚攏時看不出跳動，也不必每一幀重設。
      const veil = id ? Math.round(cloud * 40) / 40 : shade;
      if (id && (worn !== presetOf(id, hour) || veil !== shade)) sky.setPreset(overcast((worn = presetOf(id, hour)), (shade = veil)));
      const key = live ? 'live' : id + hour + (high ? 'noon' : early.on ? 'early' : '');
      if (live) ms = clock.tick(dt);
      else if (key !== stage) ms = moment(id, hour, high);
      else ms += dt * 1000;
      stage = key;
      // 預覽的不是現在，就不畫全塔同步的流星。
      sky.meteorRateScale = live ? 1 : 0;
      sky.update(ms, dt);
      fade();
      return sky.lighting;
    },
  };
}
