/**
 * The notice board in the hall of the Greystone Inn: a roofed board with a name plate and printed papers (quests/notices.js).
 * drawBoard() is part of the room; startBoard() makes the papers, each a mesh of its own, so that the one being read can come forward. ai_assisted: true
 */
import * as THREE from 'three';
import { SERIF } from '../assets/architecture/building-kit.js';
import { move } from '../assets/architecture/stonework.js';
import { makeCanvas, makeTexture } from '../assets/vegetation/forest.js';
import { BOARD_TITLE, NOTICES } from '../quests/notices.js';

/** On the right wall: its middle, and what a reader has to see of it, metres. */
export const BOARD = { wall: 5.2, y: 1.62, z: 3.5, w: 2.06, h: 1.84 };
const FIELD = { w: 1.62, h: 1.06 };
const DEEP = 0.13;               // from the wall to the face of the board
// x, y, height, turn; the width follows from the shape of the paper
const PINNED = [[-0.6, 0.235, 0.45, 0.025], [-0.2, 0.25, 0.48, -0.02], [0.21, 0.235, 0.42, 0.045], [0.605, 0.25, 0.46, -0.03], [-0.615, -0.265, 0.42, -0.045], [-0.21, -0.27, 0.44, 0.03], [0.2, -0.255, 0.47, -0.015], [0.61, -0.27, 0.42, 0.04]];
const SHAPE = 0.76;              // width of a paper by its height

export function drawBoard(kit) {
  kit.within(move(BOARD.wall, BOARD.y, BOARD.z, -Math.PI / 2), () => {
    const { w, h } = FIELD;
    for (let i = 0; i < 5; i++) kit.box('crate', [w, h / 5 - 0.008, 0.05], [0, -h / 2 + ((i + 0.5) * h) / 5, DEEP - 0.028], [0, 0, (kit.rng() - 0.5) * 0.004]);
    kit.box('soot', [w, h, 0.02], [0, 0, DEEP - 0.06]);
    for (const s of [-1, 1]) { kit.box('timber', [0.1, h + 0.5, 0.13], [s * (w / 2 + 0.05), 0.05, DEEP - 0.02]); kit.box('timber', [w + 0.2, 0.09, 0.12], [0, s * (h / 2 + 0.045), DEEP - 0.02]); for (const y of [-h / 2, h / 2]) kit.push('iron', new THREE.SphereGeometry(0.018, 8, 6), [s * (w / 2 + 0.05), y, DEEP + 0.05]); }
    // a small roof with shingles, and the name plate under it
    kit.box('plank', [w + 0.42, 0.035, 0.3], [0, h / 2 + 0.36, DEEP + 0.02], [0.5, 0, 0]); for (let i = 0; i < 11; i++) kit.box('timber', [0.18, 0.02, 0.17], [-w / 2 - 0.1 + (i * (w + 0.2)) / 10, h / 2 + 0.35 + (i % 2) * 0.006, DEEP + 0.1], [0.5, 0, 0]);
    kit.box('timber', [0.98, 0.21, 0.05], [0, h / 2 + 0.2, DEEP + 0.035]); for (const s of [-1, 1]) kit.beam([s * 0.4, h / 2 + 0.29, DEEP + 0.03], [s * 0.4, h / 2 + 0.38, DEEP], 0.015, 0.015, 'iron');
    // a ledge with what one needs to write
    kit.box('plank', [w + 0.2, 0.035, 0.17], [0, -h / 2 - 0.11, DEEP + 0.03]); kit.push('glass', new THREE.CylinderGeometry(0.025, 0.032, 0.05, 9), [0.58, -h / 2 - 0.068, DEEP + 0.05]); kit.beam([0.58, -h / 2 - 0.05, DEEP + 0.05], [0.64, -h / 2 + 0.1, DEEP + 0.03], 0.012, 0.004, 'canvas');
    for (const x of [-0.6, -0.5]) kit.push('canvas', new THREE.CylinderGeometry(0.018, 0.018, 0.2, 8).rotateZ(Math.PI / 2), [x, -h / 2 - 0.072, DEEP + 0.02 + (x + 0.6) * 0.5], [0, 0.2, 0]);
  });
}

const CELL = [512, 674];
const INK = '#33261a'; const RED = '#8c2a1f';
// One sign for each paper, so that they can be told apart from where the player stands; drawn round 0, 0, about 60 wide.
const ICONS = {
  clock(c) { c.beginPath(); c.arc(0, 0, 44, 0, 7); c.stroke(); c.beginPath(); c.moveTo(0, -28); c.lineTo(0, 0); c.lineTo(20, 12); c.stroke(); for (let i = 0; i < 12; i++) { const a = i * 0.5236; c.beginPath(); c.moveTo(Math.cos(a) * 38, Math.sin(a) * 38); c.lineTo(Math.cos(a) * 44, Math.sin(a) * 44); c.stroke(); } },
  sword(c, turn = 0.6) { c.save(); c.rotate(turn); c.beginPath(); c.moveTo(-7, 18); c.lineTo(-7, -42); c.lineTo(0, -56); c.lineTo(7, -42); c.lineTo(7, 18); c.closePath(); c.stroke(); c.beginPath(); c.moveTo(-22, 20); c.lineTo(22, 20); c.moveTo(0, 20); c.lineTo(0, 48); c.stroke(); c.restore(); },
  swords(c) { ICONS.sword(c, 0.75); ICONS.sword(c, -0.75); },
  scales(c) { c.beginPath(); c.moveTo(0, -48); c.lineTo(0, 44); c.moveTo(-24, 44); c.lineTo(24, 44); c.moveTo(-46, -34); c.lineTo(46, -34); c.stroke(); for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 46, -34); c.lineTo(s * 62, 8); c.moveTo(s * 46, -34); c.lineTo(s * 30, 8); c.stroke(); c.beginPath(); c.arc(s * 46, 8, 17, 0, Math.PI); c.closePath(); c.stroke(); } },
  cart(c) { c.beginPath(); c.moveTo(-52, -18); c.lineTo(46, -18); c.lineTo(34, 18); c.lineTo(-40, 18); c.closePath(); c.moveTo(46, -18); c.lineTo(66, -30); c.stroke(); for (const x of [-24, 20]) { c.beginPath(); c.arc(x, 32, 14, 0, 7); c.stroke(); } c.beginPath(); c.moveTo(-40, -18); c.lineTo(-26, -40); c.lineTo(-8, -24); c.lineTo(8, -46); c.lineTo(30, -18); c.stroke(); },
  grate(c) { c.beginPath(); c.moveTo(-44, 44); c.lineTo(-44, -6); c.arc(0, -6, 44, Math.PI, 0); c.lineTo(44, 44); c.closePath(); c.stroke(); for (const [x, y] of [[-22, -44], [0, -50], [22, -44]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, 44); c.stroke(); } c.beginPath(); c.moveTo(-44, 14); c.lineTo(44, 14); c.stroke(); },
  bed(c) { c.beginPath(); c.moveTo(-54, -26); c.lineTo(-54, 40); c.moveTo(-54, 24); c.lineTo(54, 24); c.moveTo(54, 40); c.lineTo(54, -2); c.lineTo(-14, -2); c.lineTo(-14, 24); c.stroke(); c.beginPath(); c.arc(-34, 8, 12, 0, 7); c.stroke(); c.beginPath(); c.arc(28, -34, 15, 0.6, 5); c.stroke(); },
  hills(c) { c.beginPath(); c.moveTo(-62, 38); c.lineTo(-22, -28); c.lineTo(4, 14); c.lineTo(22, -10); c.lineTo(60, 38); c.closePath(); c.moveTo(-34, -8); c.lineTo(-22, 0); c.lineTo(-10, -8); c.stroke(); c.beginPath(); c.arc(34, -38, 11, 0, 7); c.stroke(); },
};
/** Words into lines that fit; Chinese may break anywhere, but no line begins with a stop. */
function wrap(c, text, width) {
  const out = ['']; for (const sign of text) { if (c.measureText(out.at(-1) + sign).width > width && !'，。、！？'.includes(sign)) out.push(''); out[out.length - 1] += sign; } return out;
}

function printPapers() {
  const canvas = makeCanvas(CELL[0] * 4); canvas.height = CELL[1] * 2; const c = canvas.getContext('2d'); const [w, h] = CELL;
  const noise = (i) => { const v = Math.sin(i * 127.1 + 31.7) * 43758.5453; return v - Math.floor(v); };
  NOTICES.forEach((notice, n) => {
    c.save(); c.translate((n % 4) * w, Math.floor(n / 4) * h); c.beginPath(); c.rect(0, 0, w, h); c.clip();
    // torn edges, the colour of old paper, stains and one fold
    const edge = (k) => 7 + noise(n * 97 + k) * 11; const rim = [];
    for (let i = 0; i < 12; i++) rim.push([(i / 12) * w, edge(i)]); for (let i = 0; i < 16; i++) rim.push([w - edge(20 + i), (i / 16) * h]); for (let i = 0; i < 12; i++) rim.push([w - (i / 12) * w, h - edge(40 + i)]); for (let i = 0; i < 16; i++) rim.push([edge(60 + i), h - (i / 16) * h]);
    rim[0] = [12, 12]; rim[12] = [w - 12, 12]; rim[28] = [w - 12, h - 12]; rim[40] = [12, h - 12];
    c.beginPath(); rim.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)); c.closePath(); c.fillStyle = ['#e6d7b4', '#efe3c6', '#dfcda4', '#e9dcbc'][(n * 3) % 4]; c.fill(); c.clip();
    const old = c.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.72); old.addColorStop(0, 'rgba(120,84,40,0)'); old.addColorStop(1, 'rgba(120,84,40,.34)'); c.fillStyle = old; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(96,66,34,${noise(i + n * 300) * 0.09})`; c.fillRect(noise(i * 3 + n) * w, noise(i * 5 + n * 7) * h, 2 + noise(i * 7) * 9, 1.5); }
    if (n % 3 === 0) { c.strokeStyle = 'rgba(110,72,34,.2)'; c.lineWidth = 7; c.beginPath(); c.arc(w * 0.76, h * 0.8, 58, 0.5, 6); c.stroke(); }
    c.strokeStyle = 'rgba(90,62,34,.22)'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, h * 0.52); c.lineTo(w, h * 0.515); c.stroke();
    // what it says
    c.textAlign = 'center'; c.fillStyle = RED; c.font = `600 34px ${SERIF}`; c.fillText(notice.kind, w / 2, 74);
    c.strokeStyle = INK; c.lineWidth = 5; c.lineJoin = c.lineCap = 'round'; c.save(); c.translate(w / 2, 152); ICONS[notice.icon](c); c.restore();
    c.fillStyle = INK; let size = 62; do { c.font = `700 ${size}px ${SERIF}`; size -= 2; } while (c.measureText(notice.title).width > w - 80); c.fillText(notice.title, w / 2, 278);
    c.lineWidth = 2; c.beginPath(); c.moveTo(70, 304); c.lineTo(w - 70, 304); c.stroke();
    c.textAlign = 'left'; c.font = `500 30px ${SERIF}`; let y = 350; for (const text of notice.lines) for (const part of wrap(c, text, w - 100)) { if (y < h - 104) c.fillText(part, 50, y); y += 40; }
    c.textAlign = 'right'; c.font = `600 30px ${SERIF}`; c.fillText(notice.from.split('　')[0], w - 52, h - 56);
    if (notice.kind === '公告') { c.fillStyle = RED; c.globalAlpha = 0.9; c.beginPath(); for (let i = 0; i <= 26; i++) { const a = (i / 26) * Math.PI * 2; const r = 33 + noise((i % 26) + n * 5) * 7; c.lineTo(86 + Math.cos(a) * r, h - 82 + Math.sin(a) * r); } c.fill(); c.strokeStyle = '#5c1a13'; c.lineWidth = 4; c.beginPath(); c.arc(86, h - 82, 22, 0, 7); c.moveTo(86, h - 100); c.lineTo(86, h - 64); c.moveTo(74, h - 92); c.lineTo(98, h - 92); c.stroke(); }
    c.restore();
  });
  return makeTexture(canvas, THREE.SRGBColorSpace);
}
function printPlate() {
  const canvas = makeCanvas(768); canvas.height = 160; const c = canvas.getContext('2d');
  c.fillStyle = '#4a3524'; c.fillRect(0, 0, 768, 160); c.strokeStyle = '#b08d55'; c.lineWidth = 5; c.strokeRect(10, 10, 748, 140);
  c.textAlign = 'center'; c.fillStyle = '#ecd6a4'; c.font = `700 70px ${SERIF}`; c.fillText(BOARD_TITLE[0], 384, 88); c.font = `600 27px ${SERIF}`; c.fillText(BOARD_TITLE[1].toUpperCase(), 384, 128);
  return makeTexture(canvas, THREE.SRGBColorSpace);
}

export function startBoard(scene) {
  const own = []; const keep = (thing) => { own.push(thing); return thing; };
  const group = new THREE.Group(); group.position.set(BOARD.wall, BOARD.y, BOARD.z); group.rotation.y = -Math.PI / 2; scene.add(group);
  const print = keep(printPapers()); print.anisotropy = 8; const plate = keep(printPlate());
  const sign = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.93, 0.18)), keep(new THREE.MeshStandardMaterial({ map: plate, roughness: 0.75 }))); sign.position.set(0, FIELD.h / 2 + 0.2, DEEP + 0.062); group.add(sign);
  const papers = NOTICES.map((notice, n) => {
    const [x, y, tall, turn] = PINNED[n]; const sheet = keep(new THREE.PlaneGeometry(tall * SHAPE, tall, 5, 7)); const { position: p, uv } = sheet.attributes;
    for (let i = 0; i < p.count; i++) { const u = uv.getX(i); const v = uv.getY(i); p.setZ(i, (1 - v) ** 2 * 0.022 + (1 - v) * Math.abs(u - 0.5) ** 2 * 0.05); uv.setXY(i, ((n % 4) + u) / 4, 1 - (Math.floor(n / 4) + 1 - v) / 2); }
    sheet.computeVertexNormals();
    const paper = new THREE.Mesh(sheet, keep(new THREE.MeshStandardMaterial({ map: print, emissiveMap: print, emissive: 0xffffff, emissiveIntensity: 0.1, roughness: 0.95, alphaTest: 0.5, side: THREE.DoubleSide })));
    paper.position.set(x, y, DEEP + 0.004); paper.rotation.z = turn; paper.castShadow = paper.receiveShadow = true; group.add(paper);
    return { paper, x, y, tall, turn, up: 0 };
  });
  const pins = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.0125, 10, 7)), keep(new THREE.MeshStandardMaterial({ color: 0xc79a4b, metalness: 0.8, roughness: 0.35 })), papers.length); group.add(pins);
  const at = new THREE.Matrix4(); const corner = new THREE.Vector3(); let picked = -1;
  const pose = () => { papers.forEach(({ paper, x, y, tall, turn, up }, n) => {
    paper.position.set(x, y, DEEP + 0.004 + up * 0.075); paper.rotation.z = turn * (1 - up); paper.scale.setScalar(1 + up * 0.1); paper.material.emissiveIntensity = 0.1 + up * 0.2; paper.material.color.setScalar(picked < 0 ? 1 : 0.72 + up * 0.28);
    pins.setMatrixAt(n, at.makeTranslation(x, y + tall * 0.46 * (1 + up * 0.1), DEEP + 0.018 + up * 0.075));
  }); pins.instanceMatrix.needsUpdate = true; }; pose();
  return {
    things: [], setIntel() {}, track: () => null,
    board: {
      /** The paper that is being read comes forward; -1 = none. */
      pick(n) { picked = n; },
      /** Where every paper is on a screen of `width` by `height`: [left, top, width, height]. */
      spots(camera, width, height) {
        group.updateWorldMatrix(true, false);
        return papers.map(({ x, y, tall }) => {
          const [a, b] = [[-1, 1], [1, -1]].map(([sx, sy]) => { corner.set(x + (sx * tall * SHAPE) / 2, y + (sy * tall) / 2, DEEP).applyMatrix4(group.matrixWorld).project(camera); return [((corner.x + 1) / 2) * width, ((1 - corner.y) / 2) * height]; });
          return [a[0], a[1], b[0] - a[0], b[1] - a[1]];
        });
      },
    },
    update(dt) { let moved = false; papers.forEach((one, n) => { const to = n === picked ? 1 : 0; if (Math.abs(one.up - to) > 1e-3) { one.up += (to - one.up) * Math.min(1, dt * 11); moved = true; } }); if (moved) pose(); },
    dispose() { pins.dispose(); for (const thing of own) thing.dispose(); },
  };
}
