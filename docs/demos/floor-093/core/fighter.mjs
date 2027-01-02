// 人形的轉接層：和正式 Demo 的 models/fighter.mjs 同一個介面，多記下目前的玩家，讓劍光模組在任何地圖都找得到劍。
import * as THREE from 'three';
import { createFighter as make } from '../models/fighter.mjs';
import { enliven } from './motion.mjs';
import { wear } from './hero.mjs';
import { inSteps } from './steps.mjs';
export const current = { player: null, ally: null };

// 誓痕：左手背上的暗紅裂紋，外加一圈柔光，從背後也看得到。平常藏起來，違誓才顯示（game.mjs 每格更新）
const draw = f => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  f(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const CRACK = [
  [
    8,
    [
      [64, 6],
      [56, 38],
      [72, 64],
      [58, 92],
      [68, 124],
    ],
  ],
  [
    6,
    [
      [56, 38],
      [30, 52],
      [18, 80],
    ],
  ],
  [
    6,
    [
      [72, 64],
      [98, 56],
      [112, 30],
    ],
  ],
  [
    4,
    [
      [58, 92],
      [34, 106],
    ],
  ],
  [
    4,
    [
      [58, 92],
      [88, 100],
      [100, 118],
    ],
  ],
];
let art = null;
function addScar(f) {
  art ??= {
    crack: draw(g => {
      g.strokeStyle = '#fff';
      g.lineCap = g.lineJoin = 'round';
      for (const [w, p] of CRACK) {
        g.lineWidth = w;
        g.beginPath();
        p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.stroke();
      }
    }),
    glow: draw(g => {
      const q = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      q.addColorStop(0, 'rgba(255,255,255,.8)');
      q.addColorStop(0.4, 'rgba(255,255,255,.25)');
      q.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = q;
      g.fillRect(0, 0, 128, 128);
    }),
  };
  const o = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending },
    s = new THREE.Group(),
    mark = new THREE.Mesh(
      new THREE.PlaneGeometry(0.062, 0.092).rotateY(Math.PI / 2),
      new THREE.MeshBasicMaterial({ ...o, map: art.crack, color: '#ff6a55' }),
    ),
    glow = new THREE.Sprite(new THREE.SpriteMaterial({ ...o, map: art.glow, color: '#c01c22' }));
  mark.position.set(0.031, -0.03, 0);
  glow.position.set(0.02, -0.03, 0);
  glow.scale.setScalar(0.2);
  s.add(mark, glow);
  s.name = 'oath-scar';
  s.visible = false;
  (f.hero?.hold('L') ?? f.bones.LeftHand).add(s);
  f.scar = s;
}
// 動作骨架照舊，外表換成上游的角色（core/hero.mjs）；模型沒有載到時，退回原本的替身
export const createFighter = inSteps(function* (o) {
  const bare = enliven(make(o), o);
  yield;
  const f = wear(bare, o.role);
  if (o.role === 'player') {
    current.player = f;
    addScar(f);
  } else if (o.role === 'ally') current.ally = f;
  return f;
});
