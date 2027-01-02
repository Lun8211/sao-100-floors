import { reserved } from './outposts.js';
import { farGround } from './range.js';
// 第 29 層的地形、天穹、冰湖、森林與光
import * as THREE from 'three';
import { detail } from './build.js';
import { clamp, lerp, smooth, noise, fbm, rng, TAU, hash2, makeNoiseTex, Colliders } from './util.js';
import { IceField, iceMaterial, glacier } from './ice.js';
import { snowcap, pbr } from './fabric.js';
import { buildMountains } from './mount.js';
import { Forest } from './flora.js';
import { Props } from './props.js';
import { firmament } from './firmament.js';
import { AincradSky, loadSkyData } from '../../../shared/sky/sky-render.js';
export { loadSkyData };
export const TOWER = { x: 0, z: -150, r: 34 }, TOWN = { x: 0, z: 138 }, CAMP = { x: -262, z: -40 }, BAY = { x: 205, z: -30 }, COLUMN = { x: 70, z: -372 };
export const STAKES = [[16, 40], [46, 4], [16, -34], [-24, -64], [-6, -98]];
export const LC = { x: 0, z: -110 };
export const lakeR = a => { const c = Math.cos(a) / 215, s = Math.sin(a) / 198; return 1 / Math.hypot(c, s) * (1 + .07 * Math.sin(a * 3 + .6) + .045 * Math.sin(a * 5 + 2.1)); };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
export const lakeSD = (x, z) => { const dx = x - LC.x, dz = z - LC.z, r = Math.hypot(dx, dz), R = lakeR(Math.atan2(dz, dx)); return smin((r - R) * .93, Math.hypot(x - BAY.x, z - BAY.z) - 62, 30); };
export const PATHS = [[[0, 138], [-46, 142], [-120, 122], [-196, 66], [-246, 8], [-262, -40]], [[0, 138], [52, 142], [130, 108], [196, 58], [222, 36]], [[0, 168], [0, 138], [0, 98], [0, 88]]];
const segD = (x, z, a, b) => { const vx = b[0] - a[0], vz = b[1] - a[1], t = clamp(((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz)); return Math.hypot(x - a[0] - vx * t, z - a[1] - vz * t); };
export const pathD = (x, z) => { let d = 1e9; for (const p of PATHS) for (let i = 0; i < p.length - 1; i++) d = Math.min(d, segD(x, z, p[i], p[i + 1])); return d; };
function rawH(x, z) {
  const d = lakeSD(x, z); let h = d < 0 ? -3.2 * smooth(0, 9, -d) + .25 * smooth(-3, 0, d) : .25 + smooth(0, 14, d) * 1.5 + smooth(10, 150, d) * (6 + 24 * Math.pow(fbm(x * .0085 + 9, z * .0085 + 4, 4), 1.3)) + (noise(x * .09, z * .09) - .5) * 1.1 * smooth(3, 20, d);
  const edge = Math.hypot(x, (z + 60) * 1.0); h += smooth(352, 430, edge) * (16 + 22 * fbm(x * .012, z * .012, 4)); h -= smooth(436, 480, edge) * 70;
  const flat = (px, pz, r0, r1, y) => { h = lerp(h, y, 1 - smooth(r0, r1, Math.hypot(x - px, z - pz))); }; if (z > 84) flat(TOWN.x, TOWN.z, 60, 94, 1.9 + (noise(x * .05, z * .05) - .5) * .22); flat(CAMP.x, CAMP.z, 17, 40, 3.2); flat(COLUMN.x, COLUMN.z, 26, 60, 9);
  const pd = pathD(x, z); if (d > 0) h = lerp(h, lerp(h, 2.2 + smooth(0, 140, d) * 6, .55), (1 - smooth(3, 16, pd)) * smooth(50, 92, Math.hypot(x - TOWN.x, z - TOWN.z)));
  const td = Math.hypot(x - TOWER.x, z - TOWER.z); if (td < TOWER.r + 14) h = lerp(h, 1.6, 1 - smooth(TOWER.r - 3, TOWER.r + 7, td));
  // 鎮上整地會把岸抬到 1.9m，蓋過 1.33m 高的棧板。在橋下留出水道和岸坡。
  if(z>64 && z<=100 && Math.abs(x)<12){
    const head=smooth(78,100,z), width=1-smooth(4,12,Math.abs(x));
    h=lerp(h,Math.min(h,-.42+1.60*head),width);
  }
  return h;
}
const G = { x: -520, z: -580, n: 261, c: 4 };
// 一天的時刻表：[遊戲時刻, 時鐘小時]。日出日落那段走得慢一點
const HOURS = [[0, 1.5], [.20, 6.2], [.27, 7.35], [.36, 8.9], [.52, 11.9], [.68, 15.2], [.77, 16.55], [.84, 17.6], [1, 25.5]];
const DAY0 = Date.parse('2026-12-24T00:00:00+09:00'); // 接近滿月，夜裡看得到路
// 光影參數：改自第 1 層 town-light.js 的四種時段，雪地自己會反光，所以曝光壓低
const MOOD = {
  day: { key: 1.85, fill: .95, env: .60, exposure: .97, haze: .00150, air: [.36, .50, .70], glow: [1.30, 1.02, .70], clouds: .38, shafts: .28, lampLevel: .20, split: 1, bloom: .07 },
  low: { key: 2.95, fill: 2.6, env: .85, exposure: 1.12, haze: .0019, air: [.36, .27, .33], glow: [1.75, .80, .34], clouds: .12, shafts: .46, lampLevel: .75, split: .5, bloom: .20 },
  night: { key: 3.2, fill: 1.7, env: .55, exposure: 1.75, haze: .0021, air: [.022, .038, .080], glow: [.05, .08, .15], clouds: 0, shafts: 0, lampLevel: 1.15, split: 0, bloom: .16 } };
export const PRESET = { id: 'floor-029', floor: 29, name: { zh: '第 29 層・薄冰湖', en: 'Floor 29 · Thin Ice Lake' }, dome: { heightM: 380, seams: .16 }, atmosphere: { turbidity: 1.5, rayleigh: 1.05, exposure: 1.0 }, fog: { color: null, density: .0016, horizonHaze: .55 }, clouds: { coverage: .46, density: .95, speed: 1.2, altitudeM: 1300, windDeg: 290 }, stars: { brightness: 1.5, milkyWay: 1.4 }, specials: { aurora: { intensity: .85, colorA: '#3dffb0', colorB: '#5a7dff', speed: .8, nightOnly: true } } };
// 天氣輪流的順序，比例照 environment.yaml 的 weather_cycle
const WX = ['snow', 'clear', 'snow', 'mist', 'clear', 'snow', 'storm', 'clear', 'snow', 'snow', 'clear', 'snow'], WXK = ['snow', 'clear', 'mist', 'storm'];
export class World {
  constructor(scene, renderer, q, camera) {
    detail.k = q.low ? .6 : 1;
    this.scene = scene; this.r = renderer; this.cam = camera; this._c = new THREE.Color(); this._v = new THREE.Vector3(); this.q = q; this.g = new THREE.Group(); scene.add(this.g); this.col = new Colliders(8); this.col.ground = (x, z) => this.H ? Math.max(0, this.ground(x, z)) : 0; this.noise = makeNoiseTex(q.low ? 256 : 512); this.tod = .34; this.dayLen = 960; this.cine = null; this.meltT = 0; this.wxT = 0; this.wx = { snow: 1, clear: 0, mist: 0, storm: 0 }; try { this.wxF = new URLSearchParams(location.search).get('weather'); if (!WXK.includes(this.wxF)) this.wxF = null; } catch { }
  }
  *build() {
    this.hgt(); yield '地形'; this.terrain(); yield '薄冰湖'; this.lake(); yield '天穹'; this.lights(); this.sky(); this.g.add(buildMountains(this.noise, this.q.low)); yield '霜針林'; this.forest(); yield '雪與岩'; this.props();
  }
  hgt() { const n = G.n; this.H = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.H[j * n + i] = rawH(G.x + i * G.c, G.z + j * G.c); }
  ground(x, z) { const n = G.n, u = clamp((x - G.x) / G.c, 0, n - 1.001), v = clamp((z - G.z) / G.c, 0, n - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, H = this.H, k = j * n + i; const h00 = H[k], h10 = H[k + 1], h01 = H[k + n], h11 = H[k + n + 1]; return a + b <= 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b); }
  onIce(x, z) { return this.ground(x, z) < -.02; }
  // 站立高度：冰面為 0；碼頭等平台由 decks 提供
  floorY(x, z) { let h = Math.max(0, this.ground(x, z)); for (const d of this.decks || []) { const dx = x - d.x, dz = z - d.z, lx = dx * d.c - dz * d.s, lz = dx * d.s + dz * d.c; if (d.r ? Math.hypot(dx, dz) < d.r : Math.abs(lx) < d.w && Math.abs(lz) < d.d) h = Math.max(h, d.ramp ? lerp(d.y0, d.y1, clamp((lz / d.d + 1) / 2)) : d.y); } return h; }
  slope(x, z) { return Math.hypot(this.ground(x + 1, z) - this.ground(x - 1, z), this.ground(x, z + 1) - this.ground(x, z - 1)) / 2; }
  terrain() {
    const n = G.n, g = new THREE.BufferGeometry(), pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), idx = new Uint32Array((n - 1) * (n - 1) * 6);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, x = G.x + i * G.c, z = G.z + j * G.c; pos.set([x, this.H[k], z], k * 3); const td = Math.hypot(x - TOWN.x, z - TOWN.z); const trail = 1 - smooth(1.5, 5.5, pathD(x, z)); const cob = Math.max(1 - smooth(13, 19, td), 1 - smooth(3.0, 5.6, Math.max(Math.abs(x) + (noise(x * .3, z * .3) - .5) * 1.6, z < 90 || z > 172 ? 9 : 0)), .82 * (1 - smooth(3.2, 6.2, Math.abs(z - 141) + (noise(x * .3, z * .3) - .5) * 1.8)) * (1 - smooth(48, 58, Math.abs(x))), .8 * (1 - smooth(2, 3.8, Math.abs(z - 101.4) + (noise(x * .3, z * .3) - .5) * 1.4)) * (1 - smooth(38, 46, Math.abs(x)))) * (Math.hypot(x - TOWER.x, z - TOWER.z) > 60 ? 1 : 0); const rock = 1 - smooth(TOWER.r + 1, TOWER.r + 8, Math.hypot(x - TOWER.x, z - TOWER.z)); col.set([trail, rock, cob], k * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('splat', new THREE.BufferAttribute(col, 3)); g.setAttribute('shade',new THREE.BufferAttribute(new Float32Array(n*n),1)); { let o = 0; for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const k = j * n + i; idx[o++] = k; idx[o++] = k + n; idx[o++] = k + 1; idx[o++] = k + 1; idx[o++] = k + n; idx[o++] = k + n + 1; } } g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ roughness: .94, metalness: 0 }); const T = this.tex, lo = this.q.low; m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uN: { value: this.noise }, uCo: { value: T.cobble_d }, uCoN: { value: T.cobble_n }, uHw: { value: T.hewn } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float shade; varying float contactShade; attribute vec3 splat; varying vec3 vW,vS,vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\ncontactShade=shade; vW=position; vS=splat; vWn=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float contactShade; varying vec3 vW,vS,vWn; uniform sampler2D uN,uCo,uCoN,uHw; vec2 gN; float gR;
        float drift(vec2 w){ return texture2D(uN,w*vec2(.021,.034)).r*2.1+texture2D(uN,w*vec2(.085,.16)+.2).a*.42${lo ? '' : '+texture2D(uN,w*vec2(.41,.63)+.6).a*.075'}; }`)
        .replace('#include <map_fragment>', `vec2 w=vW.xz; vec4 n1=texture2D(uN,w*.017),n2=texture2D(uN,w*.13),n3=texture2D(uN,w*.9); vec3 N=normalize(vWn); float cd=distance(cameraPosition,vW);
        float h0=drift(w),e=.22; vec2 dg=vec2(h0-drift(w+vec2(e,0.)),h0-drift(w+vec2(0.,e)))/e*(1.-smoothstep(60.,170.,cd)*.7);
        vec3 snow=mix(vec3(.60,.70,.83),vec3(.83,.88,.94),smoothstep(.75,1.75,h0)); snow*=.95+.08*n2.r; { vec2 gq=w*31.; vec2 gi_=floor(gq); float gh=fract(sin(dot(gi_,vec2(41.3,289.1)))*43758.5),ga=fract(gh*57.3)*6.283; vec3 gn=normalize(vec3(cos(ga)*.55,1.,sin(ga)*.55)); float gs=pow(max(0.,dot(normalize(cameraPosition-vW+vec3(0.,.001,0.)),reflect(-normalize(vec3(.4,.6,.5)),gn))),60.); snow*=1.+9.*gs*step(.72,gh)*smoothstep(.45,.15,length(fract(gq)-.5))*(1.-smoothstep(8.,26.,cd)); }
        float st=1.-N.y; vec3 hw=texture2D(uHw,vec2(w.x+w.y,vW.y*1.15)*.11).rgb/vec3(.63,.58,.52); vec3 rock=mix(vec3(.050,.056,.072),vec3(.22,.23,.26),n2.r*.45+n1.a*.55)*pow(hw.g,1.3);
        float kr=smoothstep(.16,.42,st+(n2.a-.5)*.22+(n1.r-.5)*.22); kr=max(kr,vS.g*smoothstep(.40,.56,n2.r*.5+n1.a*.5+vS.g*.12));
        // 踩實的路：腳印與雪橇轍
        float pack=vS.r*smoothstep(.20,.55,n2.r+.35*vS.r); float foot=texture2D(uN,w*vec2(.72,.9)+.15).a; vec3 dirt=mix(vec3(.50,.54,.60),vec3(.70,.76,.84),smoothstep(.35,.7,foot)); 
        vec2 cu=w*.27; vec4 cb=texture2D(uCo,cu),cn=texture2D(uCoN,cu); float joint=dot(cb.rgb,vec3(.33)); float kc=smoothstep(.36,.62,vS.b*(.60+.80*n2.a))*(1.-smoothstep(.42,1.02,n1.r*vS.b*.95)); float dust=smoothstep(.42,.70,n2.a*.55+n3.a*.45-joint*.55+.10); 
        vec3 stone=pow(cb.rgb,vec3(1.05))*vec3(1.02,1.06,1.14)*(.85+.35*n1.a); 
        // 轉移門周圍的拼花石：外圈青石、內圈米色楔石、八道指針
        { vec2 pq=w-vec2(0.,140.); float pr=length(pq),pa=atan(pq.x,pq.y),fw=fwidth(pr)+.004; if(pr>5.0&&pr<11.6){ float ring=floor((pr-5.0)/1.32),nn=floor(18.+ring*7.),seg=pa/6.28318*nn+ring*.5; float jn=min(abs(fract(seg)-.5)*-1.+.5,.5)*6.28318*pr/nn; float jr=min(fract((pr-5.0)/1.32),1.-fract((pr-5.0)/1.32))*1.32; float gap=smoothstep(.018,.045+fw,min(jn,jr)); float id=fract(sin(dot(vec2(floor(seg),ring),vec2(12.99,78.23)))*4375.5); vec3 tile=mix(vec3(.40,.345,.265),vec3(.56,.50,.40),id)*(.80+.36*n2.a); float blue=step(6.32,pr)*step(pr,7.64)+step(10.28,pr); tile=mix(tile,mix(vec3(.085,.135,.19),vec3(.16,.23,.29),id)*(.8+.4*n2.a),clamp(blue,0.,1.)); float st8=abs(fract(pa/6.28318*8.+.5)-.5)/8.*6.28318*pr; float tip=(10.28-pr)*.16; tile=mix(tile,vec3(.30,.20,.075)*(.8+.5*id),smoothstep(.02+fw,0.,st8-tip)*step(7.64,pr)*step(pr,10.28)*.9); float in_=smoothstep(5.0,5.1,pr)*(1.-smoothstep(11.5,11.6,pr)); stone=mix(stone,tile*mix(.35,1.,gap),in_); kc=max(kc,in_*(1.-.55*smoothstep(.56,.74,n1.a*.6+n2.r*.4))); dust*=mix(1.,.45,in_); cn=mix(cn,vec4(.5,.5,.52+.2*id,1.),in_); } }
        stone=mix(stone,vec3(.66,.73,.82),dust*.62);
        vec3 col=mix(snow,dirt,pack*.85); col=mix(col,stone,kc); col=mix(col,rock,kr);
        float shore=(1.-smoothstep(.15,1.1,vW.y))*step(-.5,vW.y); col=mix(col,mix(vec3(.40,.47,.54),vec3(.62,.74,.84),n2.r),shore*.65);
        float sp=step(.985,n3.b)*step(.6,texture2D(uN,w*2.3).b); col+=sp*(1.-kr)*(1.-kc)*1.1*(1.-smoothstep(3.,26.,cd));
        gR=mix(mix(.90,cn.b*.95,kc*(1.-dust*.6)),.86,kr); gR=mix(gR,.62,pack*.35); gN=dg*.50+(vec2(n3.a,texture2D(uN,w*.9+.31).a)-.5)*.20; gN+=(vec2(foot,texture2D(uN,w*vec2(.72,.9)+.45).a)-.5)*pack*.9; gN=mix(gN,(cn.xy*2.-1.)*1.25,kc*(1.-dust*.45)); gN=mix(gN,(vec2(hw.r,hw.b)-1.)*.9,kr);
        diffuseColor.rgb=col*(1.-vec3(1.,.92,.78)*contactShade);`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4(gN.x,0.,gN.y,0.)).xyz*.8);');
    };
    // 切成 10×10 塊：共用同一份頂點，鏡頭外的整塊不畫
    this.terrainMesh = new THREE.Group(); const Tn = 10, st = Math.ceil((n - 1) / Tn); for (let a = 0; a < n - 1; a += st) for (let b = 0; b < n - 1; b += st) { const ix = [], bx = new THREE.Box3(), v = new THREE.Vector3(); for (let j = a; j < Math.min(n - 1, a + st); j++) for (let i = b; i < Math.min(n - 1, b + st); i++) { const k = j * n + i; ix.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); bx.expandByPoint(v.fromArray(pos, k * 3)); bx.expandByPoint(v.fromArray(pos, (k + n + 1) * 3)); } const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1)); q.boundingBox = bx; q.boundingSphere = bx.getBoundingSphere(new THREE.Sphere()); const me = new THREE.Mesh(q, m); me.receiveShadow = true; me.name = 'terrain'; me.userData.far = farGround(q,n,a,b,st); this.terrainMesh.add(me); } this.g.add(this.terrainMesh);
  }
  lake() {
    const old = [[0, 84], ...STAKES, [0, -116]];
    this.ice = new IceField({ ox: -290, oz: -330, size: 580, res: 512, fn: (x, z) => {
      const d = lakeSD(x, z); let t = .60 + (fbm(x * .017 + 5, z * .017 + 1, 4) - .5) * 1.25; const td = Math.hypot(x - TOWER.x, z - TOWER.z);
      let rd = 1e9, seg = 0; for (let i = 0; i < old.length - 1; i++) { const q = segD(x, z, old[i], old[i + 1]); if (q < rd) { rd = q; seg = i; } } const wob = (noise(x * .11, z * .11) - .5) * 5; t = lerp(t, seg < 3 ? .80 : .66, 1 - smooth(3, 10, rd + wob)); // 舊渡線：前三段是藍冰
      t = lerp(t, .20 + .16 * noise(x * .06, z * .06), (1 - smooth(48, 66, td + wob * 1.4)) * smooth(TOWER.r + 1, TOWER.r + 6, td)); // 塔外一圈灰冰
      if (seg >= 3 && rd < 9) t = Math.min(t, lerp(.50, .26, smooth(-62, -84, z)));
      t = lerp(t, .92, 1 - smooth(2, 13, -d)); if (z > 40 && Math.abs(x + 22) < 9 && z < 66) t = lerp(t, .24, 1 - smooth(4, 8, Math.hypot(x + 22, z - 53))); // 碼頭邊的練習灰冰
      const s = .12 + .9 * smooth(.45, .72, fbm(x * .012 + 40, z * .02 + 17, 4)) + .5 * (1 - smooth(1, 9, -d)); return [clamp(t), s];
    } });
    const g = new THREE.PlaneGeometry(600, 600, 1, 1).rotateX(-Math.PI / 2); this.iceMat = iceMaterial(this.ice, this.noise); this.iceMat.userData.noGI = true; const m = new THREE.Mesh(g, this.iceMat); m.position.set(0, 0, -60); m.receiveShadow = true; this.g.add(m); this.iceMesh = m;
  }
  // 天空：全塔共用天空（MIT）。時刻由遊戲內的一天換算成塔鐘
  sky() {
    this.su = { uT: { value: 0 }, uC: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uMelt: { value: 0 }, uSunC: { value: new THREE.Color() } }; const q = this.q.sky || (this.q.low ? 'mobile' : 'medium');
    this.skyO = new AincradSky({ renderer: this.r, scene: this.scene, camera: this.cam, preset: PRESET, quality: q, progressive: !this.q.sync, sleigh: false, fireworks: false, planets: !this.q.low }); this.skyT = -1; this.firm = firmament(this.g, { low: this.q.low, seed: 29, radius: 860 }); this.ceiling(); this.veilUp();
  }
  // 霧和暴風雪時蓋住天空的一層，顏色跟遠景的霧一樣，山和高塔才不會變成剪影
  veilUp() { this.veil = { uC: { value: new THREE.Color() }, uN: { value: this.noise }, uT: this.su.uT, uW: { value: 0 } }; const m = this.veilM = new THREE.Mesh(new THREE.SphereGeometry(900, 40, 18, 0, TAU, 0, Math.PI * .62), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, uniforms: this.veil, vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 p; uniform vec3 uC; uniform sampler2D uN; uniform float uT,uW; void main(){ float a=atan(p.z,p.x),n=texture2D(uN,vec2(a*1.6+uT*.002,p.y*.002)).r; gl_FragColor=vec4(uC*(.96+.10*n),uW);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); m.renderOrder = -5; m.frustumCulled = false; m.visible = false; this.g.add(m); }
  // 上一層的底盤：高塔和鋼柱頂到的那一圈鋼骨，往外沒入天幕
  ceiling() {
    const g = new THREE.CircleGeometry(330, 72).rotateX(Math.PI / 2), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uN: { value: this.noise }, uL: this.ceilL = { value: new THREE.Color() }, uMelt: this.su.uMelt }, vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec3 p; uniform sampler2D uN; uniform vec3 uL; uniform float uMelt;
      float ln(float x,float w){ float f=abs(fract(x)-.5),a=fwidth(x)*1.2; return smoothstep(w+a,w,.5-f)*clamp(w/(a+.0001),0.,1.); }
      void main(){ float r=length(p.xz),a=atan(p.z,p.x); float n=texture2D(uN,p.xz*.004).r; float ring=max(ln(r/42.,.05),ln(a*3.8197,.02+1.2/max(r,20.))),sm=max(ln(r/14.,.05),ln(a*15.279,.03+1.2/max(r,20.)))*.5; float plate=step(.40+.55*smoothstep(60.,300.,r),n+.18*texture2D(uN,p.xz*.021).a); vec3 c=uL*(.30+.35*n)*(.55+.45*plate); c=mix(c,uL*.10,clamp(ring+sm,0.,1.)*.85); float seam=ln(r/84.+.25,.012); c+=vec3(1.,.55,.22)*seam*uMelt*1.6; float al=max(plate*.86,clamp(ring*1.1+sm*.7,0.,1.))*(1.-smoothstep(70.,330.,r)); gl_FragColor=vec4(c,al); }` });
    for (const [x, z, k] of [[TOWER.x, TOWER.z, 1], [COLUMN.x, COLUMN.z, .55]]) { const d = new THREE.Mesh(g, m); d.position.set(x, 378 + k, z); d.scale.setScalar(k); d.renderOrder = 1; this.g.add(d); }
  }
  lights() {
    const s = this.sun = new THREE.DirectionalLight('#fff', 3); s.castShadow = true; const R = this.shR = this.q.low ? 32 : 46; s.shadow.mapSize.setScalar(this.q.low ? 1024 : this.q.high ? 4096 : 2048); Object.assign(s.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 300 }); s.shadow.bias = -.0004; s.shadow.normalBias = .045; this.scene.add(s, s.target);
    this.hemi = new THREE.HemisphereLight('#fff', '#888', 1); this.scene.add(this.hemi); this.scene.fog = new THREE.FogExp2('#fff', 0);
    this.lamps = []; this.pool = []; for (let i = 0; i < (this.q.low ? 1 : 3); i++) { const l = new THREE.PointLight('#ffb060', 0, 16, 1.7); this.scene.add(l); this.pool.push(l); } this.glow = { value: 1 };
  }
  bakeEnv() { /* 環境反射由共用天空即時拍攝；手機級別沒有，拍一張固定的 */ if (!this.q.low) return; const pm = new THREE.PMREMGenerator(this.r), s = new THREE.Scene(); const g = new THREE.SphereGeometry(500, 24, 16), p = g.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color('#97a4b4'), b = new THREE.Color('#cbd0d6'), d = new THREE.Color('#95989d'), o = new THREE.Color(); for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 500; o.copy(y > 0 ? b : d).lerp(y > 0 ? a : b, y > 0 ? Math.pow(y, .5) : Math.max(0, 1 + y * 6)); c.set([o.r, o.g, o.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }))); this.env = pm.fromScene(s, .02, 1, 1000); pm.dispose(); this.scene.environment = this.env.texture; }
  forest() {
    const r = rng(11), sp = [], add = (x, z) => { const d = lakeSD(x, z); if (reserved(x,z) || d < 9 || Math.hypot(x - TOWN.x, z - TOWN.z) < 58 || Math.hypot(x - CAMP.x, z - CAMP.z) < 19 || pathD(x, z) < 6 || Math.hypot(x - COLUMN.x, z - COLUMN.z) < 30 || Math.hypot(x, z + 60) > 440 || this.slope(x, z) > .95) return; if (x > -34 && x < 34 && z > 84 && z < 204) return; sp.push([x, z]); };
    const N = this.q.low ? 3600 : 6200; for (let i = 0; i < N; i++) { const x = -470 + r() * 940, z = -500 + r() * 900, den = fbm(x * .011 + 3, z * .011 + 8, 3) + (x < -190 ? .16 : 0) + smooth(330, 420, Math.hypot(x, z + 60)) * .16; if (r() < smooth(.34, .54, den)) add(x, z); }
    const H = [13.5, 10.5, 15.5, 14.5]; const L = sp.map(([x, z], i) => { const k = hash2(i, 7) < .2 ? 0 : hash2(i, 7) < .42 ? 1 : hash2(i, 7) < .72 ? 2 : 3, s = .55 + hash2(i, 3) * .75; return [x, this.ground(x, z) - .25, z, H[k] * s, hash2(i, 5), k]; });
    this.woods = new Forest(this.g, L, this.A.glb.winter.scene, this.tex, this.su.uT, { near: this.q.low ? 22 : this.q.high ? 100 : 64, full: this.q.low ? 4 : this.q.high ? 24 : 14 }); for (const [x, z] of sp) this.col.circle(x, z, .42).thin = true; this.trees = sp;
  }
  props() {
    const r = rng(23), o = new THREE.Object3D(); const rg = new THREE.IcosahedronGeometry(1, 2), p = rg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .72 + .55 * noise(x * 1.6 + 9, y * 1.6 + z * 2.1 + 4); p.setXYZ(i, x * k, y * k * .8, z * k); } rg.computeVertexNormals();
    const rm = snowcap(new THREE.MeshStandardMaterial({ map: this.tex.hewn, color: '#8790a0', roughness: .9 }), this.noise, 1); const L = []; for (let i = 0; i < 900 && L.length < 210; i++) { const x = -430 + r() * 860, z = -470 + r() * 880, d = lakeSD(x, z); if (d < -6 || pathD(x, z) < 5 || Math.hypot(x - TOWN.x, z - TOWN.z) < 52 || Math.hypot(x - CAMP.x, z - CAMP.z) < 14 || (d > 30 && r() > .4)) continue; const s = .35 + r() * r() * 2.6; if (reserved(x,z,s) || (d < 1 && s > 1)) continue; L.push([x, z, s]); }
    const RC = {}; for (const q of L) (RC[Math.floor(q[0] / 110) + ',' + Math.floor(q[1] / 110)] ||= []).push(q); const rg2 = this.q.low ? new THREE.IcosahedronGeometry(1, 1).scale(1, .8, 1) : rg; for (const C of Object.values(RC)) { const im = new THREE.InstancedMesh(rg2, rm, C.length); C.forEach(([x, z, s], i) => { o.position.set(x, Math.max(-.1, this.ground(x, z)) + s * .12, z); o.rotation.set(r() * .5, r() * TAU, r() * .5); o.scale.set(s, s * (.7 + r() * .5), s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); if (s > .8) this.col.circle(x, z, s * .85, s * .9, this.ground(x, z)); }); im.computeBoundingSphere(); im.castShadow = !this.q.low; im.receiveShadow = true; im.name = 'rock'; this.g.add(im); }
    // 枯蘆葦叢
    const bg = new THREE.BufferGeometry(), bp = [], bc = [], c0 = new THREE.Color('#6d5a3c'), c1 = new THREE.Color('#d9c59a'); for (let i = 0; i < 15; i++) { const a = r() * TAU, d = r() * .5, x = Math.cos(a) * d, z = Math.sin(a) * d, h = .6 + r() * .9, lx = (r() - .5) * .5, lz = (r() - .5) * .5, w = .018, t = r() * TAU, wx = Math.cos(t) * w, wz = Math.sin(t) * w; bp.push(x - wx, -.1, z - wz, x + wx, -.1, z + wz, x + lx, h, z + lz); bc.push(...c0.toArray(), ...c0.toArray(), ...c1.toArray()); } bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3)); bg.computeVertexNormals();
    const RL = []; for (let i = 0; i < 5000 && RL.length < (this.q.low ? 380 : 700); i++) { const a = r() * TAU, R = lakeR(a) + (r() - .5) * 12, x = LC.x + Math.cos(a) * R, z = LC.z + Math.sin(a) * R, d = lakeSD(x, z); if (d < -5 || d > 3 || noise(x * .05, z * .05) < .45 || (Math.abs(x) < 14 && z > 60)) continue; RL.push([x, z]); }
    const rm2 = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .9 }); rm2.onBeforeCompile = s => { s.uniforms.uT = this.su.uT; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph=instanceMatrix[3].x*.13+instanceMatrix[3].z*.17,k=position.y*position.y; transformed.x+=(sin(uT*1.7+ph)*.10+sin(uT*4.1+ph*2.)*.03)*k; transformed.z+=cos(uT*1.4+ph)*k*.07;'); }; const ri = new THREE.InstancedMesh(bg, rm2, RL.length); RL.forEach(([x, z], i) => { const s = .8 + r() * .7; o.position.set(x, Math.max(0, this.ground(x, z)), z); o.rotation.set(0, r() * TAU, 0); o.scale.setScalar(s); o.updateMatrix(); ri.setMatrixAt(i, o.matrix); }); ri.name = 'reeds'; this.g.add(ri);
    // 飄雪
    const N = this.q.low ? 500 : 1100, sg = new THREE.BufferGeometry(), sp = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) sp[i] = r(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); this.snowU = { uT: this.su.uT, uC: this.su.uC, uA: { value: .8 }, uP: { value: 1 }, uFall: { value: 1 } };
    const sm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.snowU, vertexShader: 'uniform float uT,uP,uFall; uniform vec3 uC; varying float vA; varying vec2 vDrift; void main(){ float spin=position.z*61.+uT*(.9+position.y);vDrift=vec2(sin(spin),cos(spin));vec3 B=vec3(46.,24.,46.); vec3 p=position*B; p.y-=uT*(1.1+position.x*.9)*uFall; p.x+=uT*1.5*uFall+sin(uT*.8+position.z*40.)*.6; p.z+=cos(uT*.7+position.x*50.)*.6; p.xz+=vDrift*.14; p=mod(p-uC,B)+uC-B*.5; vec4 v=viewMatrix*vec4(p,1.); float d=-v.z; vA=smoothstep(.6,2.5,d)*(1.-smoothstep(14.,23.,d))*(.78+.22*vDrift.y); gl_PointSize=min(10.,uP*(16.+18.*position.y)/max(d,.5)); gl_Position=projectionMatrix*v; }', fragmentShader: 'varying float vA; varying vec2 vDrift; uniform float uA; void main(){ vec2 p=gl_PointCoord-.5; float d=length(p+.46*vDrift*dot(p,vDrift)); gl_FragColor=vec4(.95,.98,1.,(1.-smoothstep(.12,.5,d))*vA*uA); }' });
    this.snow = new THREE.Points(sg, sm); this.snow.frustumCulled = false; this.scene.add(this.snow);
  }
  // 把遊戲時刻換成塔鐘
  hour() { const t = this.tod % 1, K = HOURS; let i = 0; while (i < K.length - 2 && K[i + 1][0] <= t) i++; return lerp(K[i][1], K[i + 1][1], (t - K[i][0]) / (K[i + 1][0] - K[i][0])); }
  setTime(dt = 0) {
    const S = this.skyO, ms = DAY0 + this.hour() * 36e5; S.update(ms, dt); if (this.skyT < 0 || Math.abs(ms - this.skyT) > 24e4) { S.refreshLighting(); this.skyT = ms; }
    S.applyLighting({ sun: this.sun, hemi: this.hemi, fog: this.scene.fog, scene: this.q.low ? undefined : this.scene, distance: 130 }); const L = S.lighting, el = S.state?.lit?.sun?.el ?? 30; this.night = L.night; const dn = this.night, low = (1 - smooth(9, 21, el)) * (1 - dn), D = MOOD.day, W_ = MOOD.low, N = MOOD.night, mx = k => lerp(lerp(D[k], W_[k], low), N[k], dn), C = k => this._c.fromArray([0, 1, 2].map(i => lerp(lerp(D[k][i], W_[k][i], low), N[k][i], dn))).clone();
    const wm = this.wx.mist, ws = this.wx.storm, thick = Math.max(wm, ws); if (S.uniforms?.uCloudCov) S.uniforms.uCloudCov.value = PRESET.clouds.coverage * .62 - .30 * this.wx.clear + .30 * thick;
    const u = this.su; u.uSun.value.copy(L.keyDir); u.uSunC.value.copy(this.sun.color); this.sun.intensity = Math.min(2.65, this.sun.intensity) * mx('key') * (1 - .55 * wm) * (1 - .68 * ws); this.hemi.intensity *= mx('fill') * (1 + .12 * thick); this.scene.environmentIntensity = this.q.low ? mx('env') * .66 * (1 - .75 * dn) : mx('env'); if (dn > .05) { const h = this.hemi.color, g = this.hemi.groundColor; h.r = Math.max(h.r, .10 * dn); h.g = Math.max(h.g, .14 * dn); h.b = Math.max(h.b, .25 * dn); g.r = Math.max(g.r, .05 * dn); g.g = Math.max(g.g, .07 * dn); g.b = Math.max(g.b, .12 * dn); }
    this.gi?.set({ sun: this.sun, day: (1 - low) * (1 - dn) + .45 * dn, low: low * (1 - dn), ground: lerp(lerp(.62, .36, low), .24, dn), bounce: lerp(lerp(3.6, 3.4, low), .9, dn), lamp: lerp(lerp(.16, 1.0, low), 1.0, dn) });
    this.gi?.form({ dir: L.keyDir, low, night: dn }); this.airO?.set({ sun: this.sun, amb: this.hemi.color, day: (1 - low) * (1 - dn), low: low * (1 - dn), night: dn }); this.airO?.sky(this.wx, dt);
    const air = C('air').lerp(this.scene.fog.color, .30 + .30 * Math.max(low, dn)); this.el = el; const tw = 1 - .74 * (1 - smooth(-3, 7, el)) * (1 - smooth(.6, 1, dn)); air.multiplyScalar(tw); if (thick > 0) air.lerp(this._c.setRGB(.46 - .20 * ws, .53 - .22 * ws, .62 - .24 * ws).multiplyScalar(lerp(lerp(1, .55, low), .07, dn)), .85 * thick); this.fogC = this.scene.fog.color.clone(); if (this.cine) { this.scene.fog.density = 0; this.cine.set({ exposure: mx('exposure'), haze: mx('haze') * (1 - .35 * this.wx.clear + 9 * wm + 6.5 * ws), hazeH: 95 - 45 * wm + 60 * ws, clouds: mx('clouds'), shafts: L.isMoon ? 0 : mx('shafts') * (1 - .8 * thick), lampLevel: mx('lampLevel'), vol: this.gi ? .014 * low + .0105 * dn : 0, split: mx('split'), bloom: mx('bloom'), lens: lerp(lerp(.34,.85,low),.70,dn), night: dn, danger: 0, indoor: 0, wet: 1, air, glow: C('glow').multiplyScalar(tw * tw), sun: L.keyDir }); } else this.scene.fog.density = .0016 * (1 + 8 * wm + 6 * ws); this.veil.uC.value.copy(air); this.veil.uW.value = .98 * thick; this.veilM.visible = thick > .01; if (this.veilM.visible) this.veilM.position.copy(this.cam.position); this.expo = lerp(.92, 1.15, dn); this.ceilL.value.copy(air).multiplyScalar(1.1); this.glow.value = lerp(.35, 2.6, Math.max(dn, low * .7));
    { const kc=(this._kc??=new THREE.Color()).copy(this.sun.color).multiplyScalar(lerp(lerp(1.05,1.25,low),.16,dn)),ac=(this._ac??=new THREE.Color()).copy(this.hemi.color).multiplyScalar(lerp(lerp(.62,.50,low),.16,dn)); this.firm.set({ cam: this.cam, sun: L.keyDir, key: kc, amb: ac, air, low, night: dn, veil: .95 * thick, moon: L.isMoon, dt }); if (L.isMoon) { glacier.uGlintD.value.copy(this.firm.u.luna.value); glacier.uGlintC.value.set(.50, .66, .98).multiplyScalar(dn * .85); } else { glacier.uGlintD.value.copy(L.keyDir).normalize(); glacier.uGlintC.value.set(kc.r, kc.g * lerp(1, .62, low), kc.b * lerp(1, .32, low)).multiplyScalar(lerp(.10, .55, low) * (1 - dn)); } }
  }
  // 一段 210 秒，前 20 秒慢慢換。網址加 ?weather=snow、clear、mist 或 storm 可以固定
  wxAt(i) { return WX[((i % WX.length) + WX.length) % WX.length]; }
  wxName() { return this.wxF || this.wxAt(Math.floor(this.wxT / 210)); }
  weather(dt) { this.wxT += dt; const i = Math.floor(this.wxT / 210), a = this.wxF || this.wxAt(i - (i ? 1 : 0)), b = this.wxF || this.wxAt(i), k = smooth(0, 20, this.wxT - i * 210); for (const n of WXK) this.wx[n] = lerp(+(a === n), +(b === n), k); }
  update(dt, cam, focus, inside) {
    this.su.uT.value += dt; this.tracks?.update(); this.su.uC.value.copy(cam.position); if (inside) { this.scenery?.(this.su.uT.value); return; } this.updateRange?.(cam.position);
    for(const rotor of this.rotors||[]){
      rotor.rotation.z-=dt*(.24+.065*Math.sin(this.su.uT.value*.43+rotor.parent.position.x));
    }
    this.boatStep?.(dt, focus); this.weather(dt); this.tod = (this.tod + dt / this.dayLen) % 1; this.windClock?.(); this.setTime(dt); if (this.iceMat.userData.t) this.iceMat.userData.t.value += dt;
    // 融刻：每 210 秒，天穹鋼縫透下熱光 45 秒，灰冰變寬
    this.meltT = (this.meltT + dt) % 210; const mt = this.meltT; this.ice.melt = smooth(160, 172, mt) * (1 - smooth(200, 210, mt)) * (this.meltK ?? 1); this.su.uMelt.value = this.ice.melt; this.ice.update(dt);
    const s = this.sun, d = this.su.uSun.value, tx = this.shR * 2 / s.shadow.mapSize.x; const f = (this._snap ||= new THREE.Vector3()).set(Math.round(focus.x / tx) * tx, focus.y, Math.round(focus.z / tx) * tx); s.target.position.copy(f); const k = Math.max(d.y, lerp(.10, .34, smooth(.10, .30, d.y))); s.position.copy(f).add(this._v.set(d.x, k, d.z).normalize().multiplyScalar(150)); this.woods.update(cam.position, false, cam, this.shR + 28);
    this.lampPool(focus);
  }
  indoor(S, snow = false) { const c = new THREE.Color(S.fog); this.showSky(false); this.scene.background = c.clone().multiplyScalar(.6); this.scene.fog.color.copy(c); this.scene.fog.density = this.cine ? 0 : S.fd; this.scene.environmentIntensity = .32; this.cine?.set({ exposure: S.expo * .98, haze: S.fd * .55, hazeH: 200, clouds: 0, shafts: 0, lampLevel: S.lamp ?? .8, vol: .006, split: .6, bloom: .16, night: 0, danger: 0, indoor: 1, lens: .55, wet: 1, air: c.clone().multiplyScalar(2.2), glow: c.clone().multiplyScalar(2.2), sun: this._v.set(.1, 1, .1).normalize() }); this.gi?.form({ dir: this._v, hall: true }); this.airO?.indoor(true, snow); if (this.cine) this.cine.lamps.forEach((v, i) => { const l = (S.pools || [])[i]; l ? v.set(l[0], l[1], l[2], l[3] ?? 1) : v.set(0, -999, 0, 0); }); }
  outdoor() { this.scene.background = null; this.showSky(true); this.airO?.indoor(false); }
  showSky(on) { this.skyO.group.visible = on; }
  lampPool(focus) { const L = this.lamps; if (!L.length) return; if (!this.nearest || this.nearest.length !== L.length || (focus.x-this.lampX)**2+(focus.z-this.lampZ)**2>.36) {
      this.lampX=focus.x; this.lampZ=focus.z;
      for(const l of L) l.d=(l.x-focus.x)**2+(l.z-focus.z)**2-(l.pri||0);
      this.nearest=[...L].sort((a,b)=>a.d-b.d);
    }
    const near=this.nearest, wob = i => .93 + .07 * Math.sin(this.su.uT.value * 9 + i * 1.7); this.pool.forEach((p, i) => { const l = near[i]; if (!l) return; p.position.set(l.x, l.y, l.z); p.color.set(l.c || '#ffb060'); p.intensity = (l.i || 14) * (.22 + .78 * Math.max(this.night, .1)) * wob(i) * (this.gi && !l.late ? .8 : 1); p.distance = l.r || 16; }); if (this.cine) this.cine.lamps.forEach((v, i) => { const l = near[i]; l ? v.set(l.x, l.y - .1, l.z, (l.i || 14) / 14 * wob(i) * (l.late ? -1 : 1)) : v.set(0, -999, 0, 0); }); }
}
