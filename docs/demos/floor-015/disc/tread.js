// 草被踩過的痕跡：人站的地方草往外倒、壓低，走過的路徑約一秒半內彈回。不做隨風搖擺。
// 全圖的草共用同一組位置；只改頂點，不新增繪製次數。
// ai_assisted: true · human_reviewed: true
import * as THREE from 'three';
export const BODIES = 4, TRAIL = 9, STEP = 0.2, NONE = -9; // 主角＋三個最近的路人；足跡點；每隔幾秒留一點；空位記號
export const treadUniforms = { uTread: { value: Array.from({ length: BODIES + TRAIL }, () => new THREE.Vector4(0, 0, 0, NONE)) } };
/** 壓下多久後剩多少：先慢慢起身，越過直立一點點再停住；最後一段收到零，拿掉舊足跡時才不會跳一下 */
export function recover(age) {
  if (age <= 0.1) return 1;
  const a = age - 0.1, end = Math.min(1, Math.max(0, (age - 1.05) / 0.5));
  return Math.exp(-1.5 * a) * Math.cos(2.2 * a) * (1 - end * end * (3 - 2 * end));
}
export class Tread {
  constructor(slots = treadUniforms.uTread.value) { this.slots = slots; this.marks = []; this.at = -1; }
  /** @param {{x:number,y:number,z:number}} hero @param {number} now 秒 @param {Array<{x:number,y:number,z:number}>} [others] 依距離排好的路人 */
  update(hero, now, others = []) {
    const S = this.slots, last = this.marks[0];
    // 傳送或重新開始：舊足跡作廢，不能在兩地之間拉出一條壓痕
    if (now < this.at || (last && Math.hypot(hero.x - this.hx, hero.z - this.hz) > 6)) this.marks.length = 0;
    this.at = now; this.hx = hero.x; this.hz = hero.z;
    const head = this.marks[0];
    if (!head || (now - head.t >= STEP && Math.hypot(hero.x - head.x, hero.z - head.z) > 0.25)) {
      const m = this.marks.length >= TRAIL - 1 ? this.marks.pop() : { x: 0, y: 0, z: 0, t: 0 };
      m.x = hero.x; m.y = hero.y; m.z = hero.z; m.t = now; this.marks.unshift(m);
    }
    S[0].set(hero.x, hero.y, hero.z, 1);
    for (let i = 1; i < BODIES; i++) { const o = others[i - 1]; if (o) S[i].set(o.x, o.y, o.z, 0.9); else S[i].w = NONE; }
    S[BODIES].set(hero.x, hero.y, hero.z, 1);
    for (let i = 1; i < TRAIL; i++) { const m = this.marks[i - 1], s = S[BODIES + i]; if (m) s.set(m.x, m.y, m.z, recover(now - m.t)); else s.w = NONE; }
  }
}
/** treadAt(草根位置)：xy 為推開方向與力道，z 為壓低程度（0～1） */
export const TREAD_GLSL = /* glsl */`
uniform vec4 uTread[${BODIES + TRAIL}];
vec3 treadAt(vec3 w) {
  vec2 push = vec2(0.0); float low = 0.0;
  for (int i = 0; i < ${BODIES}; i++) {
    vec4 t = uTread[i]; if (t.w < -5.0) continue;
    vec2 d = w.xz - t.xz; float f = t.w * (1.0 - smoothstep(0.10, 1.0, length(d))) * (1.0 - smoothstep(0.5, 1.4, abs(w.y - t.y)));
    push += normalize(d + 1e-4) * f; low = max(low, f);
  }
  for (int i = ${BODIES}; i < ${BODIES + TRAIL - 1}; i++) {
    vec4 a = uTread[i], b = uTread[i + 1]; if (min(a.w, b.w) < -5.0) continue;
    vec2 ab = b.xz - a.xz; float h = clamp(dot(w.xz - a.xz, ab) / max(1e-4, dot(ab, ab)), 0.0, 1.0); vec4 m = mix(a, b, h);
    vec2 d = w.xz - m.xz; float f = m.w * (1.0 - smoothstep(0.10, 0.85, length(d))) * (1.0 - smoothstep(0.5, 1.4, abs(w.y - m.y)));
    push += normalize(d + 1e-4) * f * 0.45; low = max(low, f);
  }
  return vec3(push / max(1.0, length(push)), low);
}
`;
