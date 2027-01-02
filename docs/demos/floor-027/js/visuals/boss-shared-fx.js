// 磐瞳 (Pantong) impact effects drawn with the shared guard-boss effects, docs/shared/boss-fx (S49).
// Only the physical parts are used: flying stone debris, ground cracks and hot steam / kicked-up snow dust.
// The water parts (ring and straight waves, water blades, columns, vortex, splashes, jets, floods, surges, water spouts)
// and sparks are not used: Floor 27 has no magic and no water in the boss arena, and 磐瞳 fights with stone, frost,
// heat breath and ground shaking.
import { createBossFx } from '../../../../shared/boss-fx/boss-fx.js';

const SNOW = { steam: '#e6eef4' };

// Phone texture budget is 128 MB and the floor already uses about 117 MB. The three boss-fx pictures are
// 512², 1024² and 1024²; on phones they are halved when decoded (about 3 MB instead of about 12 MB with mips).
function halfSizeLoader(THREE) {
  const loader = new THREE.TextureLoader();
  return {
    load(url) {
      const tex = new THREE.Texture();
      loader.load(url, (full) => {
        const img = full.image;
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width / 2));
        c.height = Math.max(1, Math.round(img.height / 2));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        tex.image = c;
        tex.needsUpdate = true;
        full.dispose();
      }, undefined, () => console.warn('[floor027] boss-fx picture failed to load', url));
      return tex;
    },
  };
}

export function createPantongFx(THREE, scene, { phone = false, calm = false } = {}) {
  const fx = createBossFx(THREE, scene, {
    level: phone ? 'phone' : 'laptop',
    calm,
    palette: { stone: '#5d666d', steam: SNOW.steam },
    ...(phone ? { loader: halfSizeLoader(THREE) } : {}),
  });
  let warmed = false;
  const hero = { x: 0, y: 0, z: 0 };

  function debris(count, x, y, z, o = {}) {
    fx.stones(count, x, y + 0.2, z, { tone: 'stone', ground: y, ...o });
  }
  function dust(x, y, z, size, tone, o = {}) {
    fx.steam(x, y + 0.3, z, size, { tone, life: 1.8, rise: 0.7, ...o });
  }

  /** One landed boss skill. area is the skill's hit area ({x, y, z, facing, radius|length}). */
  function land(skill, area, bossPos) {
    if (!area) return;
    const y = Number.isFinite(area.y) ? area.y : 0;
    const bx = bossPos?.x ?? area.x, bz = bossPos?.z ?? area.z;
    const by = Number.isFinite(bossPos?.y) ? bossPos.y : y;
    switch (skill) {
      case 'stomp': // 踏地震動: cracks spread from the arena centre, stone chips jump, snow dust lifts
        fx.ground('crack', area.x, y + 0.04, area.z, { wide: 9, life: 4 });
        debris(18, area.x, y, area.z, { out: 5, up: 4.5, size: 0.2 });
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; dust(area.x + Math.cos(a) * 5, y, area.z + Math.sin(a) * 5, 3.2, 1); }
        break;
      case 'tripleStomp': // each of the three stomps lands at the target
        fx.ground('crack', area.x, y + 0.04, area.z, { wide: 4.5, life: 3 });
        debris(10, area.x, y, area.z, { out: 3.6, up: 4, size: 0.16 });
        dust(area.x, y, area.z, 3, 1);
        break;
      case 'charge': { // 衝撞: stones thrown up along the charge lane, dust at the end
        const f = area.facing ?? 0, len = area.length ?? 20;
        for (let i = 1; i <= 4; i++) {
          const d = (len * i) / 4;
          debris(5, area.x + Math.sin(f) * d, y, area.z + Math.cos(f) * d, { out: 2.6, up: 3.2, wait: i * 0.05 });
        }
        dust(area.x + Math.sin(f) * len, y, area.z + Math.cos(f) * len, 3.4, 1);
        break;
      }
      case 'sweep': // 橫掃: chips knocked off the ground in front of the head
        debris(8, bx, by, bz, { out: 3, up: 2.6, size: 0.13 });
        break;
      case 'roar': // 咆哮: dust shaken loose around the arena
        debris(12, bx, by, bz, { out: 4.5, up: 3, size: 0.14 });
        for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.4; dust(bx + Math.cos(a) * 6, by, bz + Math.sin(a) * 6, 3.6, 0.9); }
        break;
      case 'breath': // 熱氣吐息: hot steam rolling out in front of the mouth
      case 'valveBurst':
      case 'dive': {
        const f = area.facing ?? 0, r = area.radius ?? 12;
        for (let i = 1; i <= 3; i++) {
          const d = (r * i) / 3.2;
          fx.steam(area.x + Math.sin(f) * d, y + 0.6, area.z + Math.cos(f) * d, 2.2 + i * 0.9, { tone: 1.05, life: 2.2, rise: 0.8, wait: i * 0.08 });
        }
        if (skill === 'dive') { fx.ground('crack', area.x + Math.sin(f) * r * 0.6, y + 0.04, area.z + Math.cos(f) * r * 0.6, { wide: 5, life: 3 }); debris(8, area.x + Math.sin(f) * r * 0.6, y, area.z + Math.cos(f) * r * 0.6, { out: 3, up: 3.5 }); }
        break;
      }
      default: // gaze, bellChaos: no impact on the ground
        break;
    }
  }

  /** Phase change (70% / 40%): stone scales and frost crack off the guardian, dust shakes off the ground. */
  function phase(bossPos) {
    if (!bossPos) return;
    const y = bossPos.y ?? 0;
    debris(14, bossPos.x, y + 1.2, bossPos.z, { out: 4, up: 5, size: 0.18 });
    fx.ground('crack', bossPos.x, y + 0.04, bossPos.z, { wide: 7, life: 4 });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; dust(bossPos.x + Math.cos(a) * 4, y, bossPos.z + Math.sin(a) * 4, 3, 0.95); }
  }

  return {
    fx,
    land,
    phase,
    warm(x, y, z) { if (!warmed) { warmed = true; fx.warm(x, y, z); } },
    update(dt, heroPos, cameraPos) {
      if (heroPos) { hero.x = heroPos.x; hero.y = heroPos.y; hero.z = heroPos.z; }
      fx.begin(dt, hero, cameraPos);
      fx.end();
    },
    dispose() { fx.dispose(); },
  };
}
