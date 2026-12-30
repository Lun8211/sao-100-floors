/**
 * 第 47 層 回憶之丘與繁花之城 — NPC 進建築作息（2026-12-15 世界擴充）
 * 職責：依晝夜階段（day/dusk/night）讓 NPC 開門進出建築、在室內活動、
 * 夜間回家；玩家跟進室內仍可對話。路徑以門口內外路點串接，不穿牆不卡門。
 * 作息表在 utils/expansion-logic.js（NPC_SCHEDULE），本檔負責座標與移動。
 * 依賴（kernel 共享）：ExpansionLogic, angDiff, angLerp, buildingAt, buildings,
 *   clamp, damp, doorOpenAmount, doorWorld, localToWorld, nightT, player
 * 匯出（kernel 共享）：npcLifeControl
 */

let kernel;
let homes = null;

function buildingBy(idOrType) {
  return kernel.buildings.find(b => b.id === idOrType || b.type === idOrType) || null;
}
function pickHomes() {
  if (homes) return homes;
  const houses = kernel.buildings.filter(b => b.type === 'house');
  const near = (x, z, used) => {
    let best = null, bd = 1e9;
    for (const b of houses) {
      if (used.has(b.id)) continue;
      const d = Math.hypot(b.x - x, b.z - z);
      if (d < bd) { bd = d; best = b; }
    }
    if (best) used.add(best.id);
    return best;
  };
  const used = new Set();
  homes = {
    'home-flora': near(-19, 26, used), 'home-silas': near(-23, 14, used),
    'home-otto': near(-16, 40, used), 'home-baba': near(19, 27, used),
    'home-pico': near(24, 15, used),
  };
  return homes;
}

/* 去處定義：indoor = 建築本地座標；outdoor = 世界座標；free = 交回原有 AI */
function resolveSpot(n, key) {
  const hw = b => b.w / 2 - 0.55, hd = b => b.d / 2 - 0.55;
  const indoor = (b, lx, lz, action, yawLocal = 0) =>
    b ? { kind: 'indoor', b, lx, lz, action, yawLocal } : null;
  switch (key) {
    case 'flowershop': { const b = buildingBy('flowershop'); return indoor(b, 0.3, b ? -hd(b) + 0.4 : 0, 'arrange'); }
    case 'teahouse': {
      const b = buildingBy('teahouse'); if (!b) return null;
      if (n.id === 'bard') return indoor(b, 2.6, -hd(b) + 2.2, 'talk', 0.5); // 說書角屏風前
      if (n.id === 'flora') return indoor(b, -0.9, hd(b) * 0.18 + 1.5, 'talk', Math.PI); // 低桌旁
      return indoor(b, 2.9 + (n.id === 'groom' ? 0.85 : -0.85), hd(b) * 0.42 + 1.35, 'talk', Math.PI); // 前區低桌旁
    }
    case 'inn': {
      const b = buildingBy('inn'); if (!b) return null;
      if (n.id === 'marian') return indoor(b, 0.2, -hd(b) + 0.45, 'carry');
      if (n.id === 'bride' || n.id === 'groom')
        return indoor(b, -1.6 + (n.id === 'groom' ? 0.95 : -0.95), 2.4, 'talk', n.id === 'groom' ? -1.4 : 1.4); // 餐桌旁
      return indoor(b, 2.6 + (n.id === 'aoi' ? 0.95 : -0.95), -0.9, 'talk', Math.PI); // 餐桌旁
    }
    case 'inn-night': { const b = buildingBy('inn'); return indoor(b, b ? hw(b) - 2.4 : 0, b ? -2.2 : 0, 'read', Math.PI); } // 壁爐沙發區
    case 'chapel': { const b = buildingBy('chapel'); return indoor(b, 2.2, b ? -hd(b) + 3.4 : 0, 'read', 0.3); }
    case 'greenhouse': { const b = buildingBy('greenhouse'); return indoor(b, 0, 0.7, 'arrange', Math.PI); }
    case 'inn-terrace':
      return { kind: 'outdoor', x: n.id === 'aoi' ? 17.8 : 16.6, z: n.id === 'aoi' ? 2.8 : 1.6, action: 'talk' }; // 露台隨旅館擴大外移
    case 'garden': return { kind: 'free', x: -6, z: 11 };
    case 'plaza': return { kind: 'free', x: 8.6, z: 16.8 };
    case 'bench': return { kind: 'free', x: -6.8, z: 13.4, bench: true };
    case 'field': return { kind: 'free', x: -8, z: -32 };
    case 'stroll': return { kind: 'free', x: 2, z: 24 };
    case 'chapel-garden':
      return { kind: 'free', x: n.id === 'bride' ? -16.2 : -15.1, z: n.id === 'bride' ? 5.2 : 4.4 };
    default: {
      if (key && key.startsWith('home-')) {
        const b = pickHomes()[key];
        return indoor(b, 0.6, -0.6, n.id === 'baba' || n.id === 'silas' ? 'read' : 'talk', 0.4);
      }
      return null;
    }
  }
}

function buildQueue(n, spot) {
  const q = [];
  const cur = kernel.buildingAt(n.pos.x, n.pos.z);
  const targetB = spot && spot.kind === 'indoor' ? spot.b : null;
  if (cur && cur !== targetB) {
    const d = kernel.doorWorld(cur);
    q.push({ x: d.inside.x, z: d.inside.z, doorB: cur });
    q.push({ x: d.out.x, z: d.out.z, doorB: cur });
  }
  if (targetB && cur !== targetB) {
    const d = kernel.doorWorld(targetB);
    q.push({ x: d.out.x, z: d.out.z, doorB: targetB });
    q.push({ x: d.inside.x, z: d.inside.z, doorB: targetB });
  }
  if (spot.kind === 'indoor') {
    const p = kernel.localToWorld(spot.b, spot.lx, spot.lz);
    q.push({ x: p.x, z: p.z, final: true });
  } else if (spot.x !== undefined) {
    q.push({ x: spot.x, z: spot.z, final: true });
  }
  return q;
}

function moveToward(n, tx, tz, speed, dt, stopD = 0.38) {
  const dx = tx - n.pos.x, dz = tz - n.pos.z, d = Math.hypot(dx, dz);
  if (d < stopD) { n.speed = kernel.damp(n.speed, 0, 8, dt); return true; }
  const desired = Math.atan2(dx, dz);
  // 避障轉向（2026-12-29 修復 3）：前方 0.9m 有碰撞體就往較空的一側偏轉，
  // 不再頂著家具/樹/牆同方向硬走。左右各探一點，選自由的一側。
  if(kernel.isFreeSpot&&d>1.0){
    const fx=Math.sin(desired),fz=Math.cos(desired);
    const py=n._supY!==undefined?n._supY:kernel.groundH(n.pos.x,n.pos.z);
    if(!kernel.isFreeSpot(n.pos.x+fx*.95,n.pos.z+fz*.95,.34,py)){
      const side=(n._escSide||1);
      const lx=n.pos.x+Math.cos(desired)*side*1.0+fx*.45;
      const lz=n.pos.z-Math.sin(desired)*side*1.0+fz*.45;
      const rx2=n.pos.x-Math.cos(desired)*side*1.0+fx*.45;
      const rz2=n.pos.z+Math.sin(desired)*side*1.0+fz*.45;
      const freeL=kernel.isFreeSpot(lx,lz,.34,py),freeR=kernel.isFreeSpot(rx2,rz2,.34,py);
      if(freeL||freeR){
        const tx2=freeL?lx:rx2,tz2=freeL?lz:rz2;
        n.yaw=kernel.angLerp(n.yaw,Math.atan2(tx2-n.pos.x,tz2-n.pos.z),1-Math.exp(-7*dt));
        n.speed=kernel.damp(n.speed,speed*.72,5,dt);
        n.pos.x+=Math.sin(n.yaw)*n.speed*dt;
        n.pos.z+=Math.cos(n.yaw)*n.speed*dt;
        return false;
      }
    }
  }

  n.yaw = kernel.angLerp(n.yaw, desired, 1 - Math.exp(-6 * dt));
  const align = kernel.clamp(1 - Math.abs(kernel.angDiff(n.yaw, desired)) / 1.4, 0.15, 1);
  n.speed = kernel.damp(n.speed, speed * align * kernel.clamp(d / 1.4, 0.35, 1), 5, dt);
  n.pos.x += Math.sin(n.yaw) * n.speed * dt;
  n.pos.z += Math.cos(n.yaw) * n.speed * dt;
  return false;
}

/**
 * 回傳 undefined = 不接管（原有 AI）；回傳 action 字串/null = 本模組已移動 NPC。
 */
function npcLifeControl(n, t, dt) {
  const key = kernel.ExpansionLogic.scheduleSpot(n.id, kernel.nightT || 0);
  if (!key) return undefined;
  if (!kernel.buildings || !kernel.buildings.length) return undefined;
  if (!n.life) n.life = { key: null, queue: [], state: 'free', spot: null };
  const L = n.life;
  if (L.key !== key) {
    const spot = resolveSpot(n, key);
    if (!spot) return undefined;
    L.key = key; L.spot = spot;
    L.queue = buildQueue(n, spot);
    L.state = L.queue.length ? 'travel' : 'stay';
    if (n.sitting && !(spot.kind === 'free' && spot.bench)) n.sitting = false;
  }
  const spot = L.spot;
  if (L.state === 'free') return undefined;
  if (L.state === 'stay') {
    n.speed = kernel.damp(n.speed, 0, 8, dt);
    n.insideB = spot.kind === 'indoor' ? spot.b : null;
    if (spot.kind === 'indoor') {
      const wantYaw = spot.b.ry + (spot.yawLocal || 0);
      // 玩家靠近時轉向玩家（可對話感），否則朝工作方向
      const dp = Math.hypot(kernel.player.pos.x - n.pos.x, kernel.player.pos.z - n.pos.z);
      const ty = dp < 4.5
        ? Math.atan2(kernel.player.pos.x - n.pos.x, kernel.player.pos.z - n.pos.z) : wantYaw;
      n.yaw = kernel.angLerp(n.yaw, ty, 1 - Math.exp(-4 * dt));
    }
    return spot.action || null;
  }
  // travel
  const wp = L.queue[0];
  if (!wp) { L.state = spot.kind === 'free' ? 'free' : 'stay'; return spot.action || null; }
  // 門口等待：門還沒開夠、或玩家堵在門口時停下，不硬擠
  if (wp.doorB) {
    const at = kernel.doorWorld(wp.doorB).at;
    const dDoor = Math.hypot(n.pos.x - at.x, n.pos.z - at.z);
    const playerBlock = Math.hypot(kernel.player.pos.x - at.x, kernel.player.pos.z - at.z) < 1.05;
    if (dDoor < 2.7 && (kernel.doorOpenAmount(wp.doorB) < 0.85 || playerBlock)) {
      n.speed = kernel.damp(n.speed, 0, 9, dt);
      n.yaw = kernel.angLerp(n.yaw, Math.atan2(at.x - n.pos.x, at.z - n.pos.z), 1 - Math.exp(-5 * dt));
      return null;
    }
  }
  const speed = n.id === 'baba' ? 1.15 : n.id === 'pico' ? 3.0 : 2.05;
  if (moveToward(n, wp.x, wp.z, speed, dt, wp.final ? 0.32 : 0.42)) {
    L.queue.shift();
    if (!L.queue.length) {
      if (spot.kind === 'free') {
        L.state = 'free';
        if (spot.bench) { n.sitting = true; n.pos.x = spot.x; n.pos.z = spot.z; n.yaw = n.home.yaw; }
        return undefined;
      }
      L.state = 'stay';
      n.insideB = spot.kind === 'indoor' ? spot.b : null;
    }
  }
  return n.speed > 0.45 ? (n.id === 'marian' ? 'carry' : null) : null;
}

export function register(context) {
  kernel = context;
  kernel.npcLifeControl = npcLifeControl;
}
export async function init(context) {
  kernel = context;
  homes = null;
}
