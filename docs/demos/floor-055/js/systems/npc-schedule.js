/**
 * 第 55 層 鋼鐵要塞格朗札姆 — NPC 進建築作息（擴充 2026-12-15）
 * 職責：作息 NPC 依時段（expansion-logic SCHEDULES）在建築之間移動：
 *       開門進出（門由 expansion.js 依 NPC 距離自動開）、室內活動、
 *       夜間回兵營。街道移動走節點圖 Dijkstra，避免穿牆/穿建築。
 *       玩家跟進室內仍可對話（對話時交回原 updateNPC）。
 * 依賴：npcs / collide / groundAt / animateChar / placeLabel / say / dlgNPC
 */
import { scheduleDest } from "./expansion-logic.js";

/* 街道節點圖（避開建築/池塘/訓練場圍欄的通路） */
export const NODES = {
  plazaS: [0, 17], gateE: [7, 4], northPlaza: [0, -10], caravan: [-10.5, 15.5],
  westAve: [-20.5, 11], eastAve: [22, 17.5], eastRoad: [24, 4],
  forgeSt: [-31, 7.6], dinerSt: [-2.88, 21.5], innSt: [10.86, 21.8],
  supplySt: [33.5, 7.6], trainingSt: [30.5, -2], barracksCorr: [30, -24], /* fix29b 建築擴大後街道錨點外移 */
  barracksSt: [29.5, -30.1], towerSt: [-44.5, 22.8], westLane: [-42, 14],
  westGate: [-40, 6], bathSt: [-30, -4], eastGate: [42, 6],
};
export const EDGES = [
  ["plazaS", "westAve"], ["plazaS", "eastAve"], ["plazaS", "dinerSt"], ["plazaS", "innSt"],
  ["plazaS", "caravan"], ["plazaS", "gateE"], ["gateE", "northPlaza"], ["gateE", "eastRoad"],
  ["eastRoad", "eastAve"], ["eastRoad", "trainingSt"], ["eastRoad", "eastGate"],
  ["trainingSt", "barracksCorr"], ["barracksCorr", "barracksSt"],
  ["westAve", "forgeSt"], ["westAve", "dinerSt"], ["forgeSt", "westGate"], /* fix29b 鐵匠前擴，原直線穿建築改經西大道 */
  ["westGate", "westLane"], ["westLane", "towerSt"], ["towerSt", "dinerSt"],
  ["bathSt", "westLane"], ["bathSt", "northPlaza"], ["northPlaza", "eastRoad"],
  ["eastRoad", "supplySt"], ["eastAve", "innSt"], ["caravan", "westAve"], /* fix29b 倉庫前擴，改經東路 */
  ["dinerSt", "innSt"], ["supplySt", "trainingSt"],
];

export function streetPath(from, to) {
  if (from === to) return [];
  const adj = {};
  EDGES.forEach(([a, b]) => {
    const d = Math.hypot(NODES[a][0] - NODES[b][0], NODES[a][1] - NODES[b][1]);
    (adj[a] = adj[a] || []).push([b, d]);
    (adj[b] = adj[b] || []).push([a, d]);
  });
  const dist = { [from]: 0 }, prev = {}, seen = new Set();
  while (true) {
    let cur = null, best = Infinity;
    for (const k of Object.keys(dist)) if (!seen.has(k) && dist[k] < best) { best = dist[k]; cur = k; }
    if (cur === null || cur === to) break;
    seen.add(cur);
    for (const [nb, d] of adj[cur] || []) {
      if (dist[nb] === undefined || dist[cur] + d < dist[nb]) { dist[nb] = dist[cur] + d; prev[nb] = cur; }
    }
  }
  if (dist[to] === undefined) return [];
  const path = [];
  let cur = to;
  while (cur !== from) { path.unshift(NODES[cur]); cur = prev[cur]; }
  return path;
}

function nearestNode(x, z) {
  let best = null, bd = Infinity;
  for (const k of Object.keys(NODES)) {
    const d = Math.hypot(NODES[k][0] - x, NODES[k][1] - z);
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}

/* 各地點：街道錨點、進門路徑（錨點→室內）、每位 NPC 的活動點 */
const PLACES = {
  forge: {
    anchor: "forgeSt",
    pathIn: [[-31, 9.0], [-31, 10.9], [-30.7, 12.4]], /* fix29b 鐵匠正門北移 */
    spots: { brock: { x: -30.2, z: 15.5, mode: "smith", yaw: 2.6 } },
  },
  diner: {
    anchor: "dinerSt",
    pathIn: [[-2.88, 23.2], [-2.88, 25.2], [-3.6, 26.8]],
    spots: {
      emma: { x: -7.7, z: 32.1, mode: "idle", yaw: Math.PI }, /* fix29 櫃台後移同步 */
      brock: { x: -2.4, z: 29.4, mode: "idle", yaw: 0.4 },
      rio: { x: -6.2, z: 28.7, mode: "idle", yaw: -0.6 },
      yuri: { x: -9.6, z: 27.6, mode: "idle", yaw: 0.9 },
    },
  },
  inn: {
    anchor: "innSt",
    pathIn: [[10.86, 23.6], [10.86, 25.8], [10.2, 27.6]],
    spots: {
      emma: { x: 10.4, z: 32.3, mode: "idle", yaw: Math.PI }, /* fix29 櫃台後移同步 */
      yuri: { x: 4.7, z: 30.5, mode: "idle", yaw: 2.8 },
      jialian: { x: 11.0, z: 29.3, mode: "read", yaw: -0.4 },
    },
  },
  supply: {
    anchor: "supplySt",
    pathIn: [[33.5, 9.2], [33.5, 11.4], [32.6, 13.2]], /* fix29b 倉庫大門北移 */
    spots: {
      odette: { x: 30.2, z: 18.35, mode: "read", yaw: Math.PI },
      milo: { x: 36.6, z: 19.6, mode: "carry", yaw: -1.2 },
      jialian: { x: 33.4, z: 19.4, mode: "read", yaw: 2.6 },
    },
  },
  caravan: {
    anchor: "caravan", pathIn: [],
    spots: {
      jialian: { x: -11.2, z: 11.8, mode: "idle", yaw: 0.9 },
      milo: { x: -13.2, z: 14.6, mode: "carry", yaw: -1.4 },
    },
  },
  training: {
    anchor: "trainingSt",
    pathIn: [[30.5, -4.2], [30.2, -7.5]],
    spots: {
      glen: { x: 26.2, z: -10.2, mode: "point", yaw: 0.8 },
      rio: { x: 27.6, z: -13, mode: "spar", yaw: 1.57 },
      fia: { x: 30.4, z: -13, mode: "block", yaw: -1.57 },
    },
  },
  barracks: {
    anchor: "barracksSt",
    pathIn: [[31.2, -30.1], [33, -30.1], [35, -30.1]],
    spots: {
      glen: { x: 37.6, z: -29.2, mode: "idle", yaw: -1.57 },
      rio: { x: 37.9, z: -27, mode: "idle", yaw: -1.57 },
      fia: { x: 37.9, z: -23.6, mode: "idle", yaw: -1.57 },
      odette: { x: 38.1, z: -25.2, mode: "read", yaw: -1.57 },
      milo: { x: 37.9, z: -28.2, mode: "idle", yaw: -1.57 },
      nia: { x: 38.1, z: -23.4, mode: "idle", yaw: -1.57 },   /* fix29b 兵營東擴，活動點東移避置物櫃 */
    },
  },
  eastgate: {
    anchor: "eastGate", pathIn: [],
    spots: { nia: { x: 43.5, z: 7.8, mode: "guard", yaw: 1.57 } },
  },
  westgate: {
    anchor: "westGate", pathIn: [],
    spots: { yuri: { x: -39.5, z: 8.5, mode: "shiver", yaw: 1.2 } },
  },
  bath: {
    anchor: "bathSt",
    pathIn: [[-29.6, -6.5], [-31.2, -6.8], [-33, -8]], /* fix29b 浴場東擴新門位 */
    spots: { yuri: { x: -32.8, z: -12.8, mode: "idle", yaw: 2.4 } },
  },
  tower: {
    anchor: "towerSt",
    /* fix29 瞭望塔移位擴大後的新門/樓梯路徑 */
    pathIn: [[-44.5, 23.9], [-44.5, 25.9], [-46.8, 28.8], [-47, 31.55], [-41.9, 31.55],
             [-41.7, 28.6], [-41.9, 26.45], [-47, 26.45], [-47.3, 29], [-47, 31.55],
             [-41.9, 31.55], [-42.7, 29.6]],
    spots: { yuri: { x: -42.7, z: 29.6, mode: "idle", yaw: -1.2 } },
  },
};

let kernel;
const state = new Map();   // npcId -> {place, path, idx, arrived, greetCd}

function spotOf(place, id) {
  const p = PLACES[place];
  return (p && p.spots[id]) || { x: NODES[p.anchor][0], z: NODES[p.anchor][1], mode: "idle", yaw: 0 };
}

function buildPath(n, fromPlace, toPlace) {
  const id = n.def.id;
  const pts = [];
  let startNode;
  if (fromPlace && PLACES[fromPlace] && state.get(id)?.arrived) {
    // 先退出目前建築（進門路徑反走回錨點）
    const rev = [...PLACES[fromPlace].pathIn].reverse();
    pts.push(...rev, NODES[PLACES[fromPlace].anchor]);
    startNode = PLACES[fromPlace].anchor;
  } else {
    startNode = nearestNode(n.x, n.z);
    pts.push(NODES[startNode]);
  }
  pts.push(...streetPath(startNode, PLACES[toPlace].anchor));
  pts.push(...PLACES[toPlace].pathIn);
  const spot = spotOf(toPlace, id);
  pts.push([spot.x, spot.z]);
  // 去掉過近的連續點
  return pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.35);
}

function updateManaged(n, t, dt, phase) {
  const id = n.def.id;
  let st = state.get(id);
  if (!st) { st = { place: null, path: [], idx: 0, arrived: false, greetCd: 4 }; state.set(id, st); }
  const dest = scheduleDest(id, phase);
  if (dest && dest !== st.place) {
    const spot = spotOf(dest, id);
    if (Math.hypot(spot.x - n.x, spot.z - n.z) < 3.2 && !st.place) {
      st.path = []; st.idx = 0; st.arrived = true; st.place = dest;
    } else {
      st.path = buildPath(n, st.place, dest);
      st.idx = 0; st.arrived = false; st.place = dest;
    }
  }
  const c = n.c;
  const dxP = kernel.player.pos.x - n.x, dzP = kernel.player.pos.z - n.z;
  const distP = Math.hypot(dxP, dzP);
  const sameLevel = Math.abs(kernel.player.pos.y - n.y) < 2.4;
  c.speed = 0;
  if (!st.arrived && st.idx < st.path.length) {
    const [tx, tz] = st.path[st.idx];
    const dx = tx - n.x, dz = tz - n.z, d = Math.hypot(dx, dz);
    /* 卡住偵測：被推車/燈柱/長椅擋住時插入垂直繞行點 */
    st.stuckT = (st.stuckT || 0) + dt;
    if (st.stuckT > 1.2) {
      const moved = Math.hypot(n.x - (st.lastX ?? n.x), n.z - (st.lastZ ?? n.z));
      if (moved < 0.6 && d > 1.1 && !(distP < 1.55 && sameLevel)) {
        /* fix29 脫困升級：繞行點先驗證不在碰撞內；次數上限→跳點；久卡且玩家遠→安全重定位到下一路徑點 */
        st.detourN = (st.detourN || 0) + 1;
        st.stuckTotal = (st.stuckTotal || 0) + 1.2;
        if (st.stuckTotal > 9 && distP > 18) {
          n.x = tx; n.z = tz; st.stuckTotal = 0; st.detourN = 0;
        } else if (st.detourN > 4) {
          st.detourN = 0; st.idx++;
          if (st.idx >= st.path.length) st.arrived = true;
        } else {
          st.detourSide = -(st.detourSide || 1);
          const px = -dz / d * st.detourSide, pz = dx / d * st.detourSide;
          let placed = false;
          for (const rr2 of [2.4, 3.4, 1.6]) {
            const cand = { x: n.x + px * rr2 + dx / d * 1.0, z: n.z + pz * rr2 + dz / d * 1.0 };
            const bx = cand.x, bz = cand.z;
            kernel.collide(cand, 0.42, n.y);
            if (Math.hypot(cand.x - bx, cand.z - bz) < 0.25) {
              st.path.splice(st.idx, 0, [cand.x, cand.z]); placed = true; break;
            }
          }
          if (!placed) { st.idx++; if (st.idx >= st.path.length) st.arrived = true; }
        }
      } else if (moved >= 0.6) st.stuckTotal = 0;
      st.stuckT = 0; st.lastX = n.x; st.lastZ = n.z;
    }
    if (d < (st.idx >= st.path.length - 1 ? 0.95 : 0.42)) { st.idx++; st.detourN = 0; if (st.idx >= st.path.length) st.arrived = true; }
    else if (!(distP < 1.55 && sameLevel)) {          // 玩家擋路就停下等
      const sp = id === "milo" ? 2.05 : 1.78;
      let vx = dx / d * sp, vz = dz / d * sp;
      for (const o of kernel.npcs) {                  // 避讓其他 NPC
        if (o === n) continue;
        const ox = n.x - o.x, oz = n.z - o.z, od = Math.hypot(ox, oz);
        if (od < 1.3 && od > 0.01 && Math.abs(o.y - n.y) < 2) { vx += ox / od * 1.1; vz += oz / od * 1.1; }
      }
      n.x += vx * dt; n.z += vz * dt;
      const p = { x: n.x, z: n.z };
      kernel.collide(p, 0.42, n.y);
      n.x = p.x; n.z = p.z;
      c.speed = Math.hypot(vx, vz);
      c.mode = n.def.mode === "carry" ? "carry" : "idle";
      c.yaw = kernel.angLerp(c.yaw, Math.atan2(vx, vz), 1 - Math.pow(0.002, dt));
    } else {
      c.mode = "idle";
      c.yaw = kernel.angLerp(c.yaw, Math.atan2(dxP, dzP), dt * 2.2);
    }
  } else {
    st.arrived = true;
    const spot = spotOf(st.place, id);
    c.mode = spot.mode;
    if (distP < 6.5 && sameLevel && (spot.mode === "idle" || spot.mode === "guard" || spot.mode === "read"))
      c.yaw = kernel.angLerp(c.yaw, Math.atan2(dxP, dzP), dt * 2.2);
    else c.yaw = kernel.angLerp(c.yaw, spot.yaw + Math.sin(t * 0.3 + n.z) * 0.22, dt * 0.9);
  }
  // 高度跟隨地面（瞭望塔樓梯/棧道）
  const g = kernel.groundAt(n.x, n.z, n.y + 0.4);
  n.y += (g - n.y) * Math.min(1, dt * 7);
  if (Math.abs(g - n.y) < 0.02) n.y = g;
  c.look = (distP < 8 && sameLevel) ? kernel.angDiff(c.yaw, Math.atan2(dxP, dzP))
    : Math.sin(t * 0.42 + n.x * 2.1) * 0.4;
  st.greetCd -= dt;
  if (distP < 4.6 && sameLevel && st.greetCd <= 0 && n.def.greet) {
    kernel.say(n.label, n.def.greet, 3.0);
    st.greetCd = kernel.rr(18, 32);
  }
  c.g.position.set(n.x, n.y, n.z);
  kernel.animateChar(c, t, dt);
  n.label.bubbleT -= dt;
  kernel.placeLabel(n.label, n.x, n.y + 2.10 * (n.def.look.scale || 1), n.z, 40);
}

export function register(context) {
  kernel = context;
  kernel.xSchedule = {
    managed: new Set(Object.keys({ brock: 1, emma: 1, odette: 1, milo: 1, glen: 1, rio: 1, fia: 1, nia: 1, yuri: 1, jialian: 1 })),
    update(n, t, dt, phase) { updateManaged(n, t, dt, phase); },
    stateOf(id) { const s = state.get(id); return s ? { place: s.place, arrived: s.arrived } : null; },
  };
}

export async function init(context) { kernel = context; }
