/** The list of the last eight as a wooden board beside Lin Mo in the arena; it says the same as the list on the screen (tournament.js). ai_assisted: true */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bracket, nameOf } from './tournament.js';

export const LIST_BOARD = { x: 5.2, y: -1.4, z: 8.1, yaw: Math.PI + 0.57 };   // outside the ring, turned to its middle
const W = 768; const H = 480;
export function createListBoard() {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; const c = canvas.getContext('2d'); const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const group = new THREE.Group(); group.name = 'trial_list_board'; group.position.set(LIST_BOARD.x, LIST_BOARD.y, LIST_BOARD.z); group.rotation.y = LIST_BOARD.yaw;
  const box = (w, h, d, x, y, z, tilt = 0) => new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z);
  const wood = new THREE.Mesh(mergeGeometries([box(0.1, 2.25, 0.1, -1, 1.12, -0.06), box(0.1, 2.25, 0.1, 1, 1.12, -0.06), box(2.12, 1.34, 0.05, 0, 1.45, -0.03), box(2.3, 0.07, 0.26, 0, 2.27, 0), box(0.08, 1.35, 0.08, -1, 0.55, -0.36, 0.5), box(0.08, 1.35, 0.08, 1, 0.55, -0.36, 0.5)]), new THREE.MeshStandardMaterial({ color: '#4a3320', roughness: 0.9 }));
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.2).translate(0, 1.45, 0.002), new THREE.MeshStandardMaterial({ map, roughness: 0.95, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.22 })); // the paper stays readable at night
  wood.castShadow = wood.receiveShadow = paper.receiveShadow = true; group.add(wood, paper);
  let shown = '';
  return {
    group,
    /** Write the names again if something has changed. */
    show(round, champion, me) {
      const key = `${round} ${champion} ${me}`; if (key === shown) return; shown = key; const { quarter, semi, final } = bracket(round, champion);
      c.fillStyle = '#d9c8a2'; c.fillRect(0, 0, W, H); c.strokeStyle = '#6b4a24'; c.lineWidth = 6; c.strokeRect(12, 12, W - 24, H - 24);
      c.fillStyle = '#7a1f18'; c.font = '700 40px "Noto Serif TC", "Microsoft JhengHei", serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('一年一度試劍會', W / 2, 48);
      c.lineWidth = 3;
      const column = (bouts, x, first, step) => bouts.forEach((bout, i) => {
        const y = first + i * step; c.strokeStyle = '#8a6a3e'; c.strokeRect(x, y - 38, 196, 76); if (x > 40) { c.beginPath(); c.moveTo(x - 40, y); c.lineTo(x, y); c.stroke(); }
        [bout.a, bout.b].forEach((id, n) => { const line = y - 18 + n * 37; const lost = bout.won && bout.won !== id; c.textAlign = 'left'; c.font = `${bout.won === id ? 700 : 500} 27px "Microsoft JhengHei", "PingFang TC", sans-serif`; c.fillStyle = lost ? '#8d7a58' : id === 'me' ? '#1d3f7a' : '#2a1d10'; const words = nameOf(id, me); c.fillText(words, x + 12, line, 172); if (lost) { c.strokeStyle = '#7a1f18'; c.beginPath(); c.moveTo(x + 8, line); c.lineTo(x + 18 + Math.min(172, c.measureText(words).width), line); c.stroke(); } });
      });
      column(quarter, 34, 122, 92); column(semi, 286, 168, 184); column(final, 538, 260, 0);
      map.needsUpdate = true;
    },
  };
}
