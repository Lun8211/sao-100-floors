// 老傑夫的臨時攤位：棚子、櫃台、貨品自己做；人物與告示板用共用模型。
import * as THREE from 'three';
import { loadModelFromUrl } from '../../shared/models/rig-loader.js';
import { mulberry32 } from './warp.js';
import { STALL } from './forest.js';
import { ageJeff, stoop } from './jeff-look.js';

const SHARED = new URL('../../shared/models/', import.meta.url).href,
  TAU = Math.PI * 2;
function texture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const paper = (g, w, h, r) => {
  g.fillStyle = '#d9c59a';
  g.fillRect(0, 0, w, h);
  for (let k = 0; k < 260; k++) {
    g.fillStyle = `rgba(${110 + r() * 40},${80 + r() * 30},40,${r() * 0.07})`;
    g.beginPath();
    g.arc(r() * w, r() * h, 4 + r() * 34, 0, TAU);
    g.fill();
  }
};

export async function createStall({ scene, oak }) {
  const group = new THREE.Group(),
    r = mulberry32(35),
    mat = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o }),
    add = (g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      o.rotation.set(rx, ry, rz);
      o.castShadow = o.receiveShadow = true;
      group.add(o);
      return o;
    };
  const wood = mat({ map: oak.map, normalMap: oak.normalMap, color: new THREE.Color(1.55, 1.9, 1.75) }),
    dark = mat({ map: oak.map, normalMap: oak.normalMap, color: new THREE.Color(0.95, 1.2, 1.1) }),
    brass = mat({ color: '#c79a45', metalness: 0.75, roughness: 0.3 }),
    iron = mat({ color: '#34322f', metalness: 0.6, roughness: 0.5 });
  const pole = (a, b, w = 0.05) => {
    const p = new THREE.Vector3(...a),
      q = new THREE.Vector3(...b),
      mid = p
        .clone()
        .lerp(q, 0.5)
        .add(new THREE.Vector3((r() - 0.5) * 0.05, 0, (r() - 0.5) * 0.05));
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p, mid, q]), 10, w, 9), dark);
  };
  // 櫃台：一片一片的木板，下面有斜撐
  for (let k = 0; k < 4; k++)
    add(
      new THREE.BoxGeometry(2.7 + (r() - 0.5) * 0.08, 0.055, 0.185),
      wood,
      (r() - 0.5) * 0.03,
      0.98,
      -0.29 + k * 0.193,
      0,
      (r() - 0.5) * 0.008,
    );
  for (let k = 0; k < 11; k++)
    add(
      new THREE.BoxGeometry(0.225, 0.86 + (r() - 0.5) * 0.06, 0.035),
      k % 3 ? wood : dark,
      -1.2 + k * 0.24,
      0.5,
      0.27,
      0,
      0,
      (r() - 0.5) * 0.015,
    );
  for (const x of [-1.25, 1.25]) {
    add(new THREE.BoxGeometry(0.09, 1.3, 0.09), dark, x, 0.35, 0.2);
    add(new THREE.BoxGeometry(0.09, 1.3, 0.09), dark, x, 0.35, -0.3);
  }
  // 棚子：四根柱、前低後高，布會下垂
  const F = [1.6, 2.3, 0.75],
    B = [1.6, 2.85, -1.6];
  for (const s of [-1, 1]) {
    pole([s * F[0], -0.5, F[2]], [s * F[0], F[1], F[2]]);
    pole([s * B[0], -0.5, B[2]], [s * B[0], B[1], B[2]]);
    pole([s * F[0], F[1] - 0.14, F[2] + 0.12], [s * B[0], B[1] - 0.14, B[2] - 0.12], 0.04);
    pole([s * 1.6, 1.55, 0.72], [s * 1.6, 2.42, 0.1], 0.03);
  }
  pole([-1.75, F[1], F[2]], [1.75, F[1], F[2]], 0.042);
  pole([-1.75, B[1], B[2]], [1.75, B[1], B[2]], 0.042);
  const clothMap = texture(512, 512, (g, w, h) => {
    for (let k = 0; k < 8; k++) {
      g.fillStyle = k % 2 ? '#c9b98f' : '#4f6b4c';
      g.fillRect((k * w) / 8, 0, w / 8 + 1, h);
    }
    for (let k = 0; k < 9000; k++) {
      g.fillStyle = `rgba(20,16,8,${r() * 0.12})`;
      g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 5);
    }
  });
  const cloth = new THREE.PlaneGeometry(1, 1, 48, 26),
    p = cloth.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5,
      v = 0.5 - p.getY(i),
      over = Math.max(0, v - 0.86) / 0.14,
      t = Math.min(1, v / 0.86),
      wave = Math.abs(Math.sin(u * 8 * Math.PI));
    p.setXYZ(
      i,
      (u - 0.5) * 3.5,
      B[1] +
        (F[1] - B[1]) * t +
        0.06 -
        Math.sin(t * Math.PI) * (0.1 + 0.05 * Math.sin(u * Math.PI * 4)) -
        over * (0.16 + wave * 0.13),
      B[2] - 0.12 + (F[2] - B[2] + 0.22) * t + over * 0.05,
    );
  }
  cloth.computeVertexNormals();
  add(cloth, mat({ map: clothMap, side: THREE.DoubleSide, roughness: 0.95 }));
  // 攤開的地圖，和真的地圖一樣是 6×6 格
  const sheet = texture(512, 420, (g, w, h) => {
    paper(g, w, h, r);
    g.strokeStyle = '#5b4426';
    g.lineWidth = 3;
    g.font = '24px serif';
    g.textAlign = 'center';
    g.fillStyle = '#5b4426';
    for (let y = 0; y < 6; y++)
      for (let x = 0; x < 6; x++) {
        g.strokeRect(50 + x * 68, 24 + y * 62, 52, 46);
        if (y === 0 && x === 3) {
          g.save();
          g.fillStyle = '#365b33';
          g.beginPath();
          g.moveTo(280, 30);
          g.lineTo(300, 64);
          g.lineTo(260, 64);
          g.fill();
          g.restore();
        } else g.fillText('ABCDEF'[x] + (y + 1), 76 + x * 68, 55 + y * 62);
      }
  });
  const flat = new THREE.PlaneGeometry(0.78, 0.6, 16, 12).rotateX(-Math.PI / 2),
    fp = flat.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i) / 0.39;
    fp.setY(i, Math.max(0, Math.abs(x) - 0.8) ** 2 * 1.4 + 0.004);
  }
  flat.computeVertexNormals();
  add(flat, mat({ map: sheet, side: THREE.DoubleSide, roughness: 1 }), -0.1, 1.012, 0.02, 0, 0.12);
  const rollMap = texture(128, 128, (g, w, h) => paper(g, w, h, r)),
    rollMat = mat({ map: rollMap, roughness: 1, side: THREE.DoubleSide }),
    ribbon = [mat({ color: '#7d2a24' }), mat({ color: '#2d4b63' }), mat({ color: '#5e6b35' })];
  const scroll = (x, y, z, rx, ry, rz, l, k) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.set(rx, ry, rz);
    const pts = [];
    for (let q = 0; q <= 46; q++) {
      const a = (q / 46) * TAU * 2.4,
        d = 0.014 + (q / 46) * 0.021;
      pts.push([Math.cos(a) * d, Math.sin(a) * d]);
    }
    const pos = [],
      uv = [],
      idx = [];
    pts.forEach(([a, b], q) => {
      pos.push(a, -l / 2, b, a, l / 2, b);
      uv.push(q / 23, 0, q / 23, 1);
      if (q) {
        const n = q * 2;
        idx.push(n - 2, n, n - 1, n - 1, n, n + 1);
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const a = new THREE.Mesh(geo, rollMat),
      b = new THREE.Mesh(new THREE.TorusGeometry(0.037, 0.006, 6, 18).rotateX(Math.PI / 2), ribbon[k % 3]);
    a.castShadow = true;
    g.add(a, b);
    group.add(g);
  };
  for (let k = 0; k < 5; k++)
    scroll(
      -1.02 + (k % 3) * 0.085 + (k > 2 ? 0.04 : 0),
      1.05 + (k > 2 ? 0.062 : 0),
      0.02,
      Math.PI / 2,
      0,
      0.05 * (k - 2),
      0.42,
      k,
    );
  // 插滿地圖的籃子
  const basket = [];
  for (const [a, b] of [
    [0.17, 0],
    [0.2, 0.2],
    [0.22, 0.42],
    [0.235, 0.46],
    [0.215, 0.45],
    [0.19, 0.2],
    [0.16, 0.03],
    [0, 0.03],
  ])
    basket.push(new THREE.Vector2(a, b));
  const weave = texture(256, 128, (g, w, h) => {
    g.fillStyle = '#5a4022';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < 10; y++)
      for (let x = 0; x < 20; x++) {
        g.fillStyle = (x + y) % 2 ? '#a57b45' : '#87612f';
        g.fillRect(x * 12.8 + 1, y * 12.8 + 1, 11, 10);
      }
  });
  weave.wrapS = THREE.RepeatWrapping;
  weave.repeat.x = 2;
  add(new THREE.LatheGeometry(basket, 26), mat({ map: weave, side: THREE.DoubleSide }), -1.55, 0, 0.85);
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * TAU;
    scroll(
      -1.55 + Math.cos(a) * 0.1,
      0.42,
      0.85 + Math.sin(a) * 0.1,
      Math.sin(a) * 0.2,
      0,
      -Math.cos(a) * 0.2,
      0.6 + r() * 0.12,
      k,
    );
  }
  // 指南針：黃銅盒、刻度盤、紅白指針
  const dial = texture(256, 256, (g, w) => {
    g.fillStyle = '#efe4c4';
    g.fillRect(0, 0, w, w);
    g.translate(128, 128);
    g.fillStyle = g.strokeStyle = '#3c2c18';
    for (let k = 0; k < 32; k++) {
      g.save();
      g.rotate((k * TAU) / 32);
      g.fillRect(-1.5, -112, 3, k % 8 ? 12 : 24);
      g.restore();
    }
    g.font = 'bold 34px serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    [
      ['北', 0, -72],
      ['東', 72, 0],
      ['南', 0, 72],
      ['西', -72, 0],
    ].forEach((q) => g.fillText(...q));
  });
  const caseShape = [
      [0, 0],
      [0.075, 0],
      [0.083, 0.012],
      [0.083, 0.032],
      [0.074, 0.036],
      [0.071, 0.026],
    ].map((q) => new THREE.Vector2(...q)),
    needles = [];
  for (const [x, z, s] of [
    [0.52, 0.12, 1.25],
    [0.76, -0.02, 1],
    [0.7, 0.24, 0.9],
  ]) {
    const g = new THREE.Group();
    g.position.set(x, 1.01, z);
    g.scale.setScalar(s);
    g.add(new THREE.Mesh(new THREE.LatheGeometry(caseShape, 32), brass));
    const f = new THREE.Mesh(
      new THREE.CircleGeometry(0.072, 30).rotateX(-Math.PI / 2),
      mat({ map: dial, roughness: 0.7 }),
    );
    f.position.y = 0.024;
    g.add(f);
    const n = new THREE.Group();
    n.position.y = 0.031;
    for (const [c, k] of [
      ['#b3261e', -1],
      ['#f3efe2', 1],
    ]) {
      const t = new THREE.Mesh(
        new THREE.ConeGeometry(0.009, 0.052, 4).rotateX((k * Math.PI) / 2),
        mat({ color: c, roughness: 0.4 }),
      );
      t.scale.y = 0.35;
      t.position.z = k * 0.026;
      n.add(t);
    }
    g.add(n);
    needles.push(n);
    g.children.forEach((o) => {
      o.castShadow = true;
    });
    group.add(g);
  }
  // 藥水
  const bottle = [
      [0, 0],
      [0.038, 0],
      [0.045, 0.012],
      [0.045, 0.075],
      [0.02, 0.105],
      [0.016, 0.135],
      [0.021, 0.14],
    ].map((q) => new THREE.Vector2(...q)),
    glass = mat({
      color: '#c4323a',
      roughness: 0.08,
      transparent: true,
      opacity: 0.86,
      emissive: '#5c0b12',
      emissiveIntensity: 0.35,
    }),
    cork = mat({ color: '#a98356' });
  for (let k = 0; k < 6; k++) {
    const x = 0.98 + (k % 3) * 0.12,
      z = -0.16 + Math.floor(k / 3) * 0.13;
    add(new THREE.LatheGeometry(bottle, 18), glass, x, 1.01, z);
    add(new THREE.CylinderGeometry(0.017, 0.014, 0.035, 9), cork, x, 1.155, z);
  }
  // 掛燈
  const lamp = new THREE.MeshStandardMaterial({ color: '#ffd597', emissive: '#ff9d3c', emissiveIntensity: 1.6 });
  add(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 5), iron, 1.2, 2.12, 0.72);
  add(new THREE.SphereGeometry(0.062, 16, 12), lamp, 1.2, 1.86, 0.72);
  for (const [y, a, b, h] of [
    [1.965, 0.03, 0.1, 0.06],
    [1.77, 0.085, 0.095, 0.03],
  ])
    add(new THREE.CylinderGeometry(a, b, h, 12), iron, 1.2, y, 0.72);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU;
    add(
      new THREE.CylinderGeometry(0.005, 0.005, 0.18, 5),
      iron,
      1.2 + Math.cos(a) * 0.08,
      1.86,
      0.72 + Math.sin(a) * 0.08,
    );
  }

  const [jeff, board] = await Promise.all([
    loadModelFromUrl(`${SHARED}npcs/npc_town_gate_guard.glb`, { targetHeight: 1.74, role: 'npc_male' }),
    loadModelFromUrl(`${SHARED}props/prop_guild_quest_board.glb`, { targetHeight: 2.35, enableAutoRig: false }),
  ]);
  if (!jeff || !board) throw new Error('老傑夫或告示板的模型載入失敗'); // 不靜默降級
  jeff.group.position.set(0.1, 0, -0.85);
  board.group.position.set(3.15, 0.03, -0.55);
  board.group.rotation.y = -0.28;
  group.add(jeff.group, board.group);
  group.visible = false;
  scene.add(group);
  jeff.group.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  ageJeff(jeff);
  const spot = new THREE.Vector3(),
    head = new THREE.Vector3();
  let time = 0,
    turn = 0;
  return {
    group,
    jeff,
    place(area) {
      group.visible = area.stall === true;
      if (!group.visible) return;
      group.position.set(STALL.x, area.height(STALL.x, STALL.z), STALL.z);
      group.rotation.y = STALL.ry;
      group.updateMatrixWorld(true);
    },
    // 與櫃台前緣的距離
    distance(p) {
      if (!group.visible) return Infinity;
      group.worldToLocal(spot.copy(p));
      return Math.hypot(Math.max(0, Math.abs(spot.x) - 1.2), Math.max(0, Math.abs(spot.z - 0.1) - 0.4));
    },
    head(out) {
      jeff.group.getWorldPosition(head);
      return out.copy(head).setY(head.y + 3.0);
    },
    update(dt, p, talking) {
      if (!group.visible) return;
      time += dt;
      group.worldToLocal(spot.copy(p));
      const near = Math.hypot(spot.x, spot.z) < 7,
        want = near
          ? Math.max(-0.75, Math.min(0.75, Math.atan2(spot.x - 0.1, spot.z + 0.85)))
          : Math.sin(time * 0.23) * 0.3;
      turn += (want - turn) * Math.min(1, dt * 3);
      jeff.updatePose({ speed: 0, walkPhase: 0, time });
      stoop(jeff);
      jeff.group.rotation.y = turn * 0.6;
      if (jeff.bones) {
        jeff.bones.head.rotation.y += turn * 0.4;
        if (talking) {
          jeff.bones.head.rotation.x += Math.sin(time * 5) * 0.035;
          jeff.bones.rightForeArm.rotation.x -= 0.55 + Math.sin(time * 2.6) * 0.16;
        }
      }
      needles.forEach((n, i) => {
        n.rotation.y = -STALL.ry + Math.sin(time * 1.7 + i) * 0.05;
      }); // 指針真的指向北邊
    },
  };
}
