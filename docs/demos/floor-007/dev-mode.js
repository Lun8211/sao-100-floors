// dev-mode.js — 開發者模式（?dev=1 閘門，預設關）：座標/FPS/calls、傳送、飛行。純邏輯可測。
export const DEV_TELEPORTS = [
  { id:'spawn', label:'出生點', x:0, z:58 },
  { id:'viewpoint', label:'山城觀景點', x:292, z:-1 },
  { id:'intel', label:'巷尾情報點', x:283, z:33.3 },
  { id:'lectio', label:'萊克西奧', x:255, z:-141 },
  { id:'harbour-hill', label:'港區山城', x:297, z:125 },
  { id:'bridge', label:'平原路石橋', x:166, z:-90 },
  { id:'pavilion', label:'走廊涼亭', x:143, z:-7 },
  { id:'spring', label:'水口瀑布', x:234, z:-298 },
  { id:'fishmarket', label:'港區魚市', x:111, z:97 },
  { id:'saltpans', label:'鹽田', x:-60, z:104 },
  { id:'skeleton', label:'骸骨草原', x:-121, z:-20 },
  { id:'boulders', label:'搖晃巨岩', x:-89, z:-128 },
];
export function parseDevFlag(search){ try{ return new URLSearchParams(search).get('dev')==='1'; }catch{ return false; } }
export function flyVertical(keys){ return (keys.has('Space')?1:0) - ((keys.has('ControlLeft')||keys.has('KeyC'))?1:0); }
export function formatDevHud({x,y,z,fps,calls,fly}){ return `DEV x:${x.toFixed(1)} y:${y.toFixed(1)} z:${z.toFixed(1)} FPS:${Math.round(fps)} calls:${calls} fly:${fly?'ON (Space↑ C↓)':'OFF (F)'}`; }
