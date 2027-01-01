// 布萊恩港主城：把 town-plan.js 的配置放進場景。模型來自外圈零件庫（core-swap），讀到之前先用同位置、同大小的素面量體頂著。
// ai_assisted: true · human_reviewed: true
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { coreSwap } from './disc/core-swap.js';
import { wardItems, wardHouses, wardLarge, BIG_PLAN, wardWalls, wardTowers, wardSolids } from './town-wards.js';
import { TOWN, HOUSES, houses, landmarks, gates, gardens, walls, towers, paving, stalls, furniture, townSolids } from './town-plan.js';

const at = (o) => ({ n: o.n, x: o.x, y: (o.y ?? TOWN.y + 0.015) + (o.dy || 0), z: o.z, ry: o.ry, s: o.s });
/** 素面量體：房屋、鐘樓門、公會大廳與城牆的外形，一次繪製 */
function massing() {
  const parts = [], m = new THREE.Matrix4(), t = new THREE.Matrix4(), wall = new THREE.Color(0x837b70), slate = new THREE.Color(0x4b535e);
  const add = (geo, o, x, y, z, color) => {
    const g = geo.index ? geo.toNonIndexed() : geo; g.deleteAttribute('uv');
    g.applyMatrix4(m.makeRotationY(o.ry).setPosition(o.x, (o.y ?? TOWN.y) - 0.6, o.z).multiply(t.makeTranslation(x, y, z)));
    const c = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) color.toArray(c, i); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); parts.push(g);
  };
  const block = (o, w, h, d, rise, x = 0, z = 0) => { add(new THREE.BoxGeometry(w, h, d), o, x, h / 2, z, wall); if (rise) add(new THREE.CylinderGeometry(0, Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).scale(w, rise, d), o, x, h + rise / 2, z, slate); };
  for (const h of [...houses, ...wardHouses]) block(h, HOUSES[h.n][0], 10.5, HOUSES[h.n][1], 5.5);
  for (const o of wardLarge) { const [hx, b, f] = BIG_PLAN[o.n]; block(o, hx * 2, 11, f - b, 6, 0, (b + f) / 2); }
  const [, clock, hall] = landmarks;
  for (const s of [-1, 1]) { block(clock, 11.8, 10, 9, 5, s * 9.1); block(hall, 10.4, 9, 11, 0, s * 11.7, 1); for (const g of gates) block(g, 6.4 * g.s, 14, 6.4 * g.s, 8, s * 6.6 * g.s); }
  add(new THREE.BoxGeometry(13, 14, 9.5), clock, 0, 17.4, 0, wall); add(new THREE.ConeGeometry(5, 26, 8), clock, 0, 37, 0, slate); block(hall, 13, 13.6, 17, 10);
  for (const w of [...walls, ...wardWalls]) block(w, w.half * 2, 10, 2, 0); for (const w of [...towers, ...wardTowers]) block(w, 6.4, 12, 6.4, 7);
  const mesh = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  mesh.geometry.computeVertexNormals(); mesh.name = 'f015_brinehold_massing'; mesh.castShadow = mesh.receiveShadow = true; for (const g of parts) g.dispose(); return mesh;
}
/** 轉移門拱內的光幕：往上流動的細光點與水紋，中央透明 */
function gateVeil(bloomLayer) {
  const s = new THREE.Shape(), w = 2.85, y0 = 0.56, ys = 5.1, top = 10.0;
  s.moveTo(-w, y0); s.lineTo(-w, ys); s.quadraticCurveTo(-w * 0.92, ys + 3.4, 0, top); s.quadraticCurveTo(w * 0.92, ys + 3.4, w, ys); s.lineTo(w, y0); s.closePath();
  const time = { value: 0 }, mesh = new THREE.Mesh(new THREE.ShapeGeometry(s, 14), new THREE.ShaderMaterial({
    uniforms: { uTime: time }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: /* glsl */ `
      uniform float uTime; varying vec2 vP;
      float h( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
      float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + 1.0 ), f.x ), f.y ); }
      void main() {
        float e = smoothstep( 1.1, 2.9, abs( vP.x ) + max( 0.0, vP.y - 5.0 ) * 0.52 ), t = uTime;
        float w = n( vec2( vP.x * 1.3 + n( vP * 0.8 + t * 0.12 ) * 1.6, vP.y * 0.55 - t * 0.35 ) );
        vec2 g = vec2( vP.x * 5.0, vP.y * 2.4 - t * 0.9 ), c = floor( g ); float mote = step( 0.93, h( c ) ) * smoothstep( 0.32, 0.0, length( ( fract( g ) - 0.5 ) * vec2( 1.0, 2.0 ) ) );
        float a = ( 0.05 + 0.42 * e * e ) * ( 0.45 + 0.8 * w ) + mote * 0.55 + 0.16 * smoothstep( 2.4, 0.5, vP.y );
        gl_FragColor = vec4( mix( vec3( 0.05, 0.36, 0.62 ), vec3( 0.42, 0.92, 1.0 ), w * 0.6 + mote ) * a, 1.0 );
        #include <colorspace_fragment>
      }`
  }));
  mesh.name = 'f015_gate_veil'; mesh.position.set(TOWN.x, TOWN.y, TOWN.z); mesh.rotation.y = Math.PI / 2; mesh.renderOrder = 4; if (bloomLayer !== undefined) mesh.layers.enable(bloomLayer);
  mesh.onBeforeRender = () => { time.value = performance.now() / 1000 % 3600; };
  return mesh;
}
export function buildBrinehold({ scene, addBoxCollider, addCircleCollider, bloomLayer }) {
  const { boxes, circles } = townSolids(), y = TOWN.y;
  for (const [x, z, hx, hz, ry, h] of boxes) addBoxCollider(x, z, hx, hz, ry, y - 3, y + h);
  for (const [x, z, r, h] of circles) addCircleCollider(x, z, r, y - 3, y + h);
  const ward = wardSolids();
  for (const [x, z, hx, hz, ry, lo, hi] of ward.boxes) addBoxCollider(x, z, hx, hz, ry, lo, hi);
  for (const [x, z, r, lo, hi] of ward.circles) addCircleCollider(x, z, r, lo, hi);
  const old = massing(); scene.add(old, gateVeil(bloomLayer));
  coreSwap({ items: [...paving, ...houses, ...landmarks, ...gardens, ...walls, ...towers, ...stalls, ...furniture, ...wardItems].map(at), old: [old] });
}
