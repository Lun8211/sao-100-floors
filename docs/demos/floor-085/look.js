// 各畫質等級實際畫什麼。等級與降級規則在共用模組 docs/shared/dynres/quality.js，這裡只有本層的數字，由 world.js 套用。
import { trimOf } from '../../shared/dynres/quality.js';

/** low：載入的是手機版模型（之後降級不會換模型）；dpr：螢幕像素比；post：這台裝置原本就開泛光 */
export function lookOf(level, trim, { low, dpr, post }) {
  const cut = trimOf(trim), full = level === 'laptop', far = cut.near || level === 'low';
  return {
    ratio: Math.min(dpr, full ? 2 : low && level === 'phone' ? 1.5 : 1),
    post: post && (full || low),                      // 桌機降到手機等級時關泛光；手機的泛光只有網址指定才會開，照舊
    shadow: low || !full || !cut.cast ? 0 : 2048 * cut.shadow, // 陰影貼圖邊長，0 是不投影
    props: full ? (far ? 90 : 160) : far ? 60 : 90,   // 小道具、岩洞與草花的可見距離（公尺）
    tunnel: full && !far ? 110 : 70,
    grass: level !== 'low',
  };
}
