// 看得見的天氣：釣魚用的時段天氣（life.js 的 weatherAt）畫成小雨與霧。鏡頭前的雨絲與霧片用共用 docs/shared/near-weather。
// 天空仍是原本的全景圖，只壓一點亮度；洞裡與圓廳沒有雨，霧林道平時就有一點近霧。
import { createNearWeather } from '../../shared/near-weather/near-weather.mjs';
import { weatherAt } from './life.js';

export const SPELL = 900000, FADE = 40000; // 每段天氣 15 分鐘（毫秒），頭尾各 40 秒漸入漸出
/** 這一刻的天氣與強度 0..1 */
export function spellAt(ms) {
  const t = ms % SPELL, type = weatherAt(ms);
  return { type, k: type === 'clear' ? 0 : Math.min(1, t / FADE, (SPELL - t) / FADE) };
}

/** want：網址 ?weather=clear|fog|rain 固定天氣 */
export function createWeather({ scene, camera, low, want = null }) {
  let layer = null, dry = 1; const last = camera.position.clone();
  const state = { type: 'clear', k: 0 };
  return {
    state, rain: 0, get layer() { return layer; }, // rain：現在淋得到的雨勢 0..1（雨聲用）
    /** covered：頭上有岩頂 0..1；mist：這一帶本來就有的近霧 0..1；light：{ fog, sun, hemi, sky, ridges } 這一幀已經算好的光與霧，就地調整 */
    update(dt, { hour, covered, mist, light, now = Date.now(), still = false }) {
      Object.assign(state, want ? { type: want, k: want === 'clear' ? 0 : 1 } : spellAt(now));
      dry += ((covered ? 1 : 0) - dry) * (last.distanceTo(camera.position) > 12 ? 1 : Math.min(1, dt * 3)); last.copy(camera.position); // 傳送時直接換
      const k = state.k * (1 - dry), rain = state.type === 'rain' ? k : 0, fog = state.type === 'fog' ? k : 0; this.rain = rain;
      // 雨天與霧天：霧近一些、日光弱一些、天空壓灰，遠山淡進霧裡；晴天完全是原本的畫面
      light.fog.far *= 1 - 0.38 * fog - 0.15 * rain; light.fog.near *= 1 - 0.8 * fog - 0.4 * rain;
      // 夜晚的光本來就只夠把黑衣襯出來，不再減弱
      const day = hour >= 5 && hour < 19 ? 1 : 0;
      light.sun.intensity *= 1 - (0.55 * rain + 0.4 * fog) * day; light.hemi.intensity *= 1 - 0.1 * rain * day;
      light.sky.r *= 1 - 0.36 * rain - 0.04 * fog; light.sky.g *= 1 - 0.3 * rain - 0.03 * fog; light.sky.b *= 1 - 0.22 * rain - 0.02 * fog;
      for (const m of light.ridges) m.material.opacity = 1 - 0.7 * fog - 0.35 * rain;
      // 手機只畫雨：大片半透明的近霧太吃填色
      const near = low ? 0 : Math.max(fog * 0.5, mist * 0.35 * (1 - dry)), type = rain > 0.01 ? 'rain' : near > 0.01 ? 'fog' : 'clear', amount = type === 'rain' ? rain : near;
      if (!layer && type === 'clear') return;
      layer ??= createNearWeather({ scene, camera, type: 'clear', intensity: 0, windDeg: 300, windSpeed: 1.4 });
      const s = layer.getState(), quality = low ? 'mobile' : 'high';
      if (s.type !== type || Math.abs(s.intensity - amount) > 0.01 || s.quality !== quality || Math.abs(s.hour - hour) > 0.05) layer.setOptions({ type, intensity: type === 'clear' ? 0 : amount, quality, hour, camera });
      layer.update(still ? 0 : dt); layer.group.visible = type !== 'clear';
    },
  };
}
