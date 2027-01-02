/**
 * Floor 31 viewer metadata, its weather and what it adds to the shared sky.
 */

export const FLOOR_META = {
  floor: 31,
  nameZh: '第 31 層：灰石鎮與雙徽要塞',
  nameEn: 'Floor 31: Greystone Village & Twin-Crest Citadel',
  seed: 31001,
};

/**
 * `sky`: this floor's part of the shared sky (docs/shared/sky/sky-preset.schema.json): tint, clouds and fog of the artificial sky overhead.
 * The sky outside, past the pillars, is the same for the whole tower. `haze`: how far the steel fades, 0 to 1.
 */
export const WEATHER_PRESETS = {
  canopy_gloom: {
    label: '陰林 Canopy', haze: 0.26, mistOpacity: 0.56,
    sky: {
      atmosphere: { exposure: 0.86, gradient: { mix: 0.3, day: { zenith: '#4f7f9f', horizon: '#c3d4dc' }, dusk: { zenith: '#3f5078', horizon: '#e9a27c' }, night: { zenith: '#0b1730', horizon: '#2c4258' } } },
      fog: { density: 0.0024, horizonHaze: 0.4 }, clouds: { coverage: 0.6, density: 0.9, speed: 0.5, altitudeM: 1500, windDeg: 0 },
    },
  },
  clear_forest_light: {
    label: '晴光 Clear', haze: 0, mistOpacity: 0.24,
    sky: {
      atmosphere: { exposure: 1 },
      fog: { density: 0.0014, horizonHaze: 0.3 }, clouds: { coverage: 0.36, density: 0.85, speed: 0.4, altitudeM: 1600, windDeg: 0 },
    },
  },
  light_rain: {
    label: '小雨 Rain', haze: 0.45, mistOpacity: 0.6, rain: 0.7,      // rain: strength of the drops near the camera, see rain.js
    sky: {
      atmosphere: { exposure: 0.82, gradient: { mix: 0.72, day: { zenith: '#6b7f8c', horizon: '#aab8bf' }, dusk: { zenith: '#48506a', horizon: '#b8958a' }, night: { zenith: '#0c1523', horizon: '#25323f' } } },
      fog: { density: 0.003, horizonHaze: 0.6 }, clouds: { coverage: 0.97, density: 0.95, speed: 0.8, altitudeM: 1100, windDeg: 0 },
      weather: { type: 'rain', intensity: 0.6 },
    },
  },
  deep_mist: {
    label: '深霧 Mist', haze: 1, mistOpacity: 0.88,
    sky: {
      atmosphere: { exposure: 0.8, gradient: { mix: 0.5, day: { zenith: '#8b9ba4', horizon: '#b9c4c9' }, dusk: { zenith: '#5a5f72', horizon: '#c0a394' }, night: { zenith: '#111a26', horizon: '#2b3844' } } },
      fog: { density: 0.0052, horizonHaze: 0.8 }, clouds: { coverage: 0.85, density: 0.8, speed: 0.3, altitudeM: 1200, windDeg: 0 },
    },
  },
};

/** The preset of docs/shared/sky for one weather. The dome is as wide and high as the lid of steel-rim.js. */
export const skyPreset = (key) => ({
  id: 'floor-031', floor: 31, name: { zh: '第 31 層・灰石鎮與雙徽要塞', en: 'Floor 31 · Greystone Village & Twin-Crest Citadel' },
  dome: { heightM: 900, areas: [{ shape: 'disk', center: [0, 0], radiusM: 3500, show: 'projection' }] },
  ...WEATHER_PRESETS[key].sky,
});

/** Times of day one can look at from above. A player has the hour of the story, see sky.js. */
export const SKY_TIMES = { live: '塔鐘 Live', noon: '白天 Day', dusk: '暮色 Dusk', night: '夜晚 Night' };
