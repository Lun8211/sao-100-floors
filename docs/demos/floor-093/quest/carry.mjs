// 主線裡玩家身上帶的東西：替露米娜揹的花瓣木箱、她給的隨身花燈、上山裝礦的簍子。走路的地圖都用這一份（core/walk-zone.mjs）。
import * as THREE from 'three';
import { fuse } from '../core/fuse.mjs';
import { buildLamp } from '../models/flower-lamp.mjs';
import { buildBasket } from './forge-props.mjs';
import { sin, clamp } from '../core/math.mjs';

// 木箱：六格，格子裡是會亮的花瓣。原點在背後那一面的中央
export function buildCrate() {
  const g = new THREE.Group(),
    wood = new THREE.MeshStandardMaterial({ color: '#4a3a2e', roughness: 0.9 }),
    iron = new THREE.MeshStandardMaterial({ color: '#3a3f4a', roughness: 0.6, metalness: 0.6 }),
    box = (m, w, h, d, x, y, z) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      o.position.set(x, y, z);
      g.add(o);
    };
  box(wood, 0.36, 0.2, 0.015, 0, 0, 0);
  box(wood, 0.36, 0.2, 0.015, 0, 0, -0.24);
  for (const s of [-1, 1]) box(wood, 0.015, 0.2, 0.24, s * 0.1725, 0, -0.12);
  box(wood, 0.35, 0.015, 0.23, 0, -0.092, -0.12);
  for (const x of [-0.06, 0.06]) box(wood, 0.008, 0.1, 0.225, x, 0.045, -0.12);
  box(wood, 0.345, 0.1, 0.008, 0, 0.045, -0.12);
  for (const x of [-0.13, 0.13]) for (const z of [0.009, -0.249]) box(iron, 0.022, 0.206, 0.004, x, 0, z);
  fuse(g);
  const cells = [];
  for (let i = 0; i < 6; i++) {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), new THREE.MeshBasicMaterial({ color: '#ff9fbf' }));
    o.rotation.x = -Math.PI / 2;
    o.position.set(-0.115 + (i % 3) * 0.115, 0.062, i < 3 ? -0.178 : -0.062);
    g.add(o);
    cells.push(o);
  }
  g.name = 'quest-crate';
  // 每一格還有沒有花瓣
  g.fill = list => list.forEach((on, i) => cells[i]?.material.color.set(on ? '#ff9fbf' : '#1c1410'));
  return g;
}

// me：玩家的人形（core/fighter.mjs）。箱子掛在左腰後面，燈掛在右腰前面
export function createCarry({ me, env }) {
  const bones = me.hero?.bones ?? me.bones,
    hips = bones.Hips ?? me.bones.Hips,
    chest = bones.Chest ?? bones.Spine2 ?? me.bones.Chest;
  let crate = null,
    lamp = null,
    basket = null;
  const hang = (o, x, y, z, s, bone = hips) => {
    // 新模型的骨架有自己的縮放，換算回公尺
    bone.updateWorldMatrix(true, false);
    const k = new THREE.Vector3().setFromMatrixScale(bone.matrixWorld).x || 1;
    o.scale.setScalar(s / k);
    o.position.set(x / k, y / k, z / k);
    bone.add(o);
  };
  return {
    box(on) {
      if (on && !crate) {
        crate = buildCrate();
        hang(crate, 0.2, 0.02, -0.06, 0.92);
        crate.rotation.y = 0.9;
      }
      if (crate) crate.visible = on;
    },
    fill: list => crate?.fill(list),
    lamp(on) {
      if (on && !lamp) {
        lamp = buildLamp({ env, n: 18, seed: 7 });
        hang(lamp.root, -0.17, -0.02, 0.1, 0.92);
      }
      if (lamp) lamp.root.visible = on;
    },
    // 礦簍揹在背上；ore 是採到幾塊
    basket(on) {
      if (on && !basket) {
        basket = buildBasket({ env });
        hang(basket.root, 0, 0.02, -0.13, 0.95, chest);
      }
      if (basket) basket.root.visible = on;
    },
    ore: n => basket?.root.fill(n),
    update(clock, v) {
      if (lamp?.root.visible) lamp.root.rotation.set(0.06 * sin(clock * 1.9) - 0.09 * clamp(v / 4, 0, 1.4), 0, 0.05 * sin(clock * 1.4));
    },
    dispose() {
      lamp?.dispose();
      basket?.dispose();
    },
  };
}
