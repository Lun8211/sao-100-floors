// 共用介面風格（S54）：白色浮列和全息投影兩款，玩家在設定頁切換。本層只帶自己的主色，取紫藤的藍紫。
import { createUiSkin } from '../../shared/ui-skin/skin.js';

export const ACCENT = '#8582f0';
export const skin = createUiSkin({ accent: ACCENT, floor: 43, panel: 'open', lang: new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'zh' });
