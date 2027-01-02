// 花海的天氣：晴、薄雲、細雨。不碰畫面，Node 可以直接測。
// 全塔的天氣排程（docs/shared/almanac）還是草案，規定樓層先不要直接引用。等它掛上正式服務，只換 kindAt 這一個函式。
import { hash01 } from '../../shared/sky/sky-core.js';

// 比例照 floors/floor-043/environment.yaml 的 weather_cycle。
export const odds = [
  ['clear', 0.65],
  ['clouds', 0.2],
  ['shower', 0.15],
];
// 一段天氣多長（毫秒），雲從無到滿要幾秒。
export const spell = 20 * 60000,
  gather = 26;
const SEED = 43;
// 同一時刻每個人看到的都一樣。
export function kindAt(ms) {
  let r = hash01(Math.floor(ms / spell), SEED);
  for (const [kind, share] of odds) if ((r -= share) < 0) return kind;
  return odds.at(-1)[0];
}
// 每一種天氣要多少雲。
export const cover = { clear: 0, clouds: 0.45, shower: 1 };
// 雲夠厚才下雨。雲散之前雨先停。
export const wetOf = (cloud) => {
  const k = Math.min(1, Math.max(0, (cloud - 0.66) / 0.34));
  return k * k * (3 - 2 * k);
};
// 地面乾得比雨停得慢。
export const drying = 90;
export function step(now, kind, dt) {
  const to = cover[kind],
    move = dt / gather,
    cloud = now.cloud + Math.max(-move, Math.min(move, to - now.cloud)),
    rain = wetOf(cloud);
  return { cloud, rain, soak: rain >= now.soak ? Math.min(rain, now.soak + dt / 14) : Math.max(rain, now.soak - dt / drying) };
}
export const settled = (kind) => ({ cloud: cover[kind], rain: wetOf(cover[kind]), soak: wetOf(cover[kind]) });
// 哪些地方淋得到雨。塔裡和圓廳有頂；火境的煙、土境的沙和塔外的邊緣各有自己的天。
export const open = (id) => /^[CSAFW]0/.test(id) && !/^[FW]0[45]$/.test(id);
// 哪些地方有石板路，濕了會映出燈火。
export const paved = (id) => id === 'shop' || id === 'C01' || id === 'S01';
