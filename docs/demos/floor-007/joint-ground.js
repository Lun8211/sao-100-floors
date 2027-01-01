// joint-ground.js — 地形接合處的共用上色：岸線、白崖、山腳、城區鋪面邊、草原與平地交界。
// 三張地面網格（主島、平原、山城）算完法線後都跑同一個函式，讀世界座標與真實坡度；
// 接縫兩側因此一定同色，不會一邊是草、一邊是岩。
import { eastRoadInfo, riverInfo, shoreDistance, LECTIO_CORE, SEA_Y } from './east-plain.js';
import { cliffInfo } from './white-cliffs.js';
import { brookInfo, inCove } from './map-sites.js';
import { HILL_TOWN, HILL_PATCH } from './second-city.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** 兩層正弦的平滑雜訊，0–1；交界線靠它彎曲，不會是一圈等距色帶。 */
export const wander = (x, z) => .5 + .27 * Math.sin(x * .11 + Math.sin(z * .083) * 2.1) + .23 * Math.sin(z * .19 + Math.sin(x * .143) * 1.7);
/** 離山城山體的水平距離（負＝在山上），用面片的內縮橢圓近似。 */
export function hillRim(x, z) {
  const cx = (HILL_PATCH.x0 + HILL_PATCH.x1) / 2 + HILL_TOWN.dx, cz = (HILL_PATCH.z0 + HILL_PATCH.z1) / 2 + HILL_TOWN.dz, hw = (HILL_PATCH.x1 - HILL_PATCH.x0) / 2, hd = (HILL_PATCH.z1 - HILL_PATCH.z0) / 2;
  return (Math.hypot((x - cx) / hw, (z - cz) / hd) - .92) * Math.min(hw, hd);
}

export function refineGround(THREE, geo, { dx = 0, dz = 0 } = {}) {
  const C = (h) => new THREE.Color(h), P = geo.attributes.position, N = geo.attributes.normal, K = geo.attributes.color, c = new THREE.Color();
  const turf = C(0x7f9f52), turfDry = C(0xa3ab68), chalk = C(0xeee8d8), chalkDim = C(0xd3cab4), shingle = C(0xc9bea3), wet = C(0x9a8763), drift = C(0xe9dcb6), talus = C(0xb0a78f), scree = C(0x9c927c), moss = C(0x6f8f4c), verge = C(0x93a35e), dust = C(0xd3c39a), clay = C(0xb99f70);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i) + dx, y = P.getY(i), z = P.getZ(i) + dz, steep = 1 - N.getY(i), w = wander(x, z), r = Math.hypot(x, z); c.setRGB(K.getX(i), K.getY(i), K.getZ(i));
    if (r > 440) continue; let k = 0;
    // 白崖：崖頂是草、陡處露白堊、溝口與崖腳是碎石
    if (x > -200 && x < -56 && z > 36 && z < 152) { const { s, t } = cliffInfo(x, z), on = smoothstep(0, .08, t) * smoothstep(1, .92, t) * smoothstep(-72, -48, s) * smoothstep(.3, 2, y);
      c.lerp(w > .5 ? turf : turfDry, on * (.72 + .2 * w)); c.lerp(chalk, on * smoothstep(.2, .38, steep + (w - .5) * .1) * .92); c.lerp(chalkDim, on * smoothstep(.13, .2, steep) * (1 - smoothstep(.2, .34, steep)) * .5);
      if (y < 1.6) c.lerp(shingle, smoothstep(-26, -8, s) * smoothstep(1.6, .4, y) * smoothstep(0, .08, t) * smoothstep(1, .92, t) * (.6 + .4 * w)); }
    // 岸線：浪舔到的一帶深、往上是乾砂堆、再往上才長草；水線用雜訊推前推後
    const shore = r > 66 && !inCove(x, z) && riverInfo(x, z).d > 13 && brookInfo(x, z).d > 6 && (shoreDistance(x, z) < 34 || z > 56 && r > 104);
    if (shore && y > SEA_Y - .6 && y < 3.2 && steep < .3) { const q = y - SEA_Y + (w - .5) * .35; c.lerp(drift, smoothstep(.35, .8, q) * (1 - smoothstep(1.2, 2.3, q)) * .55); c.lerp(wet, (1 - smoothstep(.12, .5, q)) * .62); }
    // 山腳：越陡越露岩、坡腳堆碎石、坡腳外一圈較濕的草
    if (x > 176 && z > -60) { const e = hillRim(x, z); k = smoothstep(26, 4, e) * smoothstep(-40, -6, e); c.lerp(moss, k * (1 - smoothstep(.06, .2, steep)) * .38 * (.4 + w)); c.lerp(talus, k * smoothstep(.1, .24, steep) * (1 - smoothstep(.4, .55, steep)) * (.4 + .5 * w)); if (e < 6) c.lerp(scree, smoothstep(.34, .56, steep) * .4 * (.5 + w)); }
    // 城區鋪面外緣：踩實的土往外散成草，不留一圈硬邊
    if (r > 96 && r < 126 && z < 74) c.lerp(dust, smoothstep(116 + 10 * w, 101, r) * .5).lerp(verge, smoothstep(104, 112, r + 6 * w) * smoothstep(126, 114, r) * .3 * (1 - smoothstep(.1, .3, steep)));
    { const l = Math.hypot(x - LECTIO_CORE.x, z - LECTIO_CORE.z); if (l > 50 && l < 84) c.lerp(dust, smoothstep(64 + 9 * w, 52, l) * .45).lerp(verge, smoothstep(58, 66, l + 5 * w) * smoothstep(84, 70, l) * .34); }
    // 道路兩側：車轍外的路肩、再外側較高的草
    if (r > 98) { const rd = eastRoadInfo(x, z).d; if (rd < 11) c.lerp(clay, smoothstep(6 + 2 * w, 3, rd) * .34).lerp(verge, smoothstep(4.5, 7, rd) * smoothstep(11, 7.5, rd) * .3); }
    K.setXYZ(i, c.r, c.g, c.b);
  }
  K.needsUpdate = true;
}
