// 塔頂的結晶天坑：三千多根六角柱、坑壁、冰崖和神木、金脈、頭頂的風暴眼。大門前的六翼和巨劍在 seraph-scene.js。
// 位置和高度讀 crater-plan.js 的陣列，怎麼變由 crater.js 決定，這裡只負責畫面。
import { T, canvas, group, mesh, sigils, random, sin, cos, tau } from './kit.js';
import { center, step, tower } from './layout.js';
import { pitDay, underMoon } from './sky.js';
import { eclipse } from './umbra.js';
import { scenery } from './cull.js';
import { makeShell } from './hatch-shell.js';
import { createSky, footings, spark } from './crater-sky.js';
import { doors } from './crown-door.js';
import { TONES, block, boulder, column, fuse, gaze, lampAt, lamps, limb, pebble, rims, rock, rockTexture, shard, tints } from './crater-rock.js';
import { glance } from './seraph-plan.js';
import { createSeraph } from './seraph-scene.js';
import { bakeStrata } from './strata.js';
import { SCAR_AT, flushScars, openScars, scarMap, scarred } from './scars.js';
import { COUNT, ICE, LEVEL, SIZE, TRUNK, arm, basin, bedrock, cliff, columnAt, crater, field, heightAt, lode, molten, noise, nuggets, pace, trunk } from './crater-plan.js';

const { hypot, abs, min, max, atan2, exp, sqrt, round, PI } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)),
  smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
const hues = [0xffc43b, 0x35bffc, 0x73da61, 0xff491e, 0xd48756];
const UP = new T.Vector3(0, 1, 0),
  WARM = new T.Color(0xffe2b0);
// 招式和奇觀的一次性畫面，由 crown-cues.js 送過來。場地沒搭好時不理會。
let stage = null;
export const phases = [
  ['圓廳', 'Hall'],
  ['Ⅰ 赤銅', 'Ⅰ Copper'],
  ['Ⅱ 霜銀', 'Ⅱ Silver'],
  ['Ⅲ 雙翼', 'Ⅲ Twin wings'],
  ['黑蛋', 'Black egg'],
  ['黑白蛋', 'Two-tone egg'],
];
export const cast = (type, e) => stage?.[type]?.(e);

export function createCrater(scene, renderer) {
  bakeStrata(renderer);
  openScars(renderer);
  const axis = group(scene, -step),
    root = group(axis, 0, 0, LEVEL, -tower),
    rand = random(43284),
    rr = (a, b) => a + (b - a) * rand(),
    pick = (l) => l[(rand() * l.length) | 0],
    pen = new T.Object3D(),
    tint = new T.Color();
  axis.name = 'floor43_crater';
  pen.rotation.order = 'YXZ';
  const now = { value: 0 },
    flow = { value: [0, 0, 0, 0, 0] },
    heat = { value: 0 },
    mood = { value: new T.Vector2() },
    split = { value: 0 },
    // 冰崖透出多少光。
    glass = { value: 1 },
    charge = { value: 0 },
    shared = { now, flow, heat, mood, scarT: scarMap, scarred };

  // ---- 材質 ----
  // 金屬線是柱子裡的自然銅脈，沿五個方向裂過去；熔區按柱子一根一根燒紅。
  const CELL_PARS = 'uniform float now,heat,scarred;uniform float flow[5];uniform vec2 mood;uniform sampler2D scarT;';
  const CELL = (white) => `
{float R=length(vSpot.xz),lod=log2(1.+away*.36);
// 打鬥留下的裂紋、刮痕和焦黑。圖很粗，邊緣靠岩石自己的紋理咬出碎口。
if(scarred>.5){vec2 sc=texture2D(scarT,${SCAR_AT}).xy;float k=sc.x+(M.b-.45)*.7,cut=smoothstep(.50,.66,k)*step(.2,sc.x)*flatTop,lip=smoothstep(.16,.46,k)*step(.05,sc.x)*flatTop*(1.-cut);
float hx=dFdx(cut),hy=dFdy(cut);vec3 sx=-dFdx(vViewPosition),sy=-dFdy(vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);
normal=normalize(abs(dt)*normal+sign(dt)*.09*(hx*r1+hy*r2));
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(${white ? '.92,.92,.90' : '.34,.34,.35'}),.6*lip);diffuseColor.rgb*=1.-.88*cut;roughnessFactor=mix(roughnessFactor,.92,max(cut,.5*lip));
float soot=smoothstep(.12,.85,sc.y+(A.b-.5)*.6)*flatTop;diffuseColor.rgb*=1.-.74*soot;roughnessFactor=mix(roughnessFactor,.9,.6*soot);}
if(R<18.&&R>2.9){for(int i=0;i<5;i++){float a=float(i)*1.2566371;vec2 d=vec2(sin(a),-cos(a));float al=dot(vSpot.xz,d);if(al<0.)continue;
float ac=abs(d.x*vSpot.z-d.y*vSpot.x+(A.b-.5)*1.5+(M.b-.5)*.5);
float v=smoothstep(.25,.10,ac)*smoothstep(2.9,3.6,R)*smoothstep(17.6,16.2,R)*step(-.5,vK.w);
// 銅脈兩旁的岩石被燙得發黑。
diffuseColor.rgb*=1.-.55*smoothstep(1.25,.3,ac)*smoothstep(2.9,3.6,R)*smoothstep(17.6,15.,R)*flatTop*(.5+M.b);
float twig=smoothstep(.95,.35,ac)*smoothstep(.45,.80,M.a)*smoothstep(17.,14.,R)*step(-.5,vK.w);
v=max(v,twig*.8);
vec3 hue=i==0?vec3(1.,.66,.24):i==1?vec3(.34,.62,.86):i==2?vec3(.52,.70,.34):i==3?vec3(1.,.30,.10):vec3(.80,.47,.26);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.29,.13)*(.6+.8*M.b),v);metalnessFactor=mix(metalnessFactor,.92,v);roughnessFactor=mix(roughnessFactor,.34,v);
// 熱從脈心透出來，邊上仍是銅色。
totalEmissiveRadiance+=hue*v*(.25+.75*smoothstep(.2,.02,ac))*flow[i]*(1.+.35*sin(now*5.+al*1.4));}}
// 光從地底的縫裡來：貼近坑底的柱身才亮，站著的高柱只有腳下亮。
// 深淺從露出來那一段的腳下算起。旁邊的柱子沉下去時，露出的側面仍是黑岩，只有腳下和裂縫透紅。
float dig=vCell.x>15.?abs(vSpot.y+.08):max(0.,vCell.x-.4+vK.w),sd=exp(-dig*5.)*(1.-flatTop);
${white ? 'totalEmissiveRadiance+=vec3(.42,.62,.85)*sd*mood.y*.32*(.4+1.2*M.b);' : `float z=exp(-dig*2.2)*(1.-flatTop)*mood.x*smoothstep(1.3,.3,vSpot.y);
if(z>.02){// 越往下殼越薄。地底的熱一陣一陣，有的縫亮，有的已經冷了。
vec4 L=textureLod(lavaT,vU*.42+vK.x*3.,lod);float vein=.5+.5*sin(vSpot.x*.33+2.1*sin(vSpot.z*.21))*sin(vSpot.z*.39+1.7*sin(vSpot.x*.17+1.)),core=exp(-dig*6.);
vein=mix(.05,1.2,smoothstep(.38,.86,vein+(A.b-.5)*.5));
diffuseColor.rgb*=1.-.6*z*L.b;
totalEmissiveRadiance+=(vec3(1.5,.27,.03)*(core*(.05+.55*smoothstep(.62,.30,L.b)+.9*L.a)+z*L.a*.75)+vec3(1.7,.85,.2)*L.a*L.a*L.a*core)*mood.x*smoothstep(1.3,.3,vSpot.y)*vein*(.75+.25*sin(now*1.7+vK.x*20.));}`}
float hot=heat*vCell.y;
if(hot>.01){// 表面先結一層黑殼，殼裂開的地方露出底下的金漿。
vec2 go=vec2(now*.010,-now*.007);vec4 L=textureLod(lavaT,vSpot.xz*.19+go,lod);float n=textureLod(lavaT,vSpot.xz*.07-go*.6,lod).b;
float k=clamp(max(smoothstep(.22,.80,L.a),smoothstep(.62,.38,n)*smoothstep(.62,.30,L.b)),0.,1.)*hot;
diffuseColor.rgb*=1.-.95*hot;totalEmissiveRadiance*=1.-hot;roughnessFactor=mix(roughnessFactor,.66,hot);
totalEmissiveRadiance+=vec3(.07,.006,.0)*hot+vec3(1.5,.28,.03)*smoothstep(.0,.5,k)*hot+vec3(2.1,.95,.2)*k*k*k;}
float gd=vCell.z*smoothstep(.45,.7,M.b*.6+A.b*.4)*flatTop;
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.52,.33,.11),gd);metalnessFactor=mix(metalnessFactor,1.,gd);roughnessFactor=mix(roughnessFactor,.32,gd);
float dp=vCell.w*flatTop;diffuseColor.rgb*=1.-.45*dp;roughnessFactor=mix(roughnessFactor,.1,dp);}`;
  const basalt = rock({ grain: 'basalt', tile: 2.6, chips: true, rime: 1, sheen: 0.3, rough: 0.8, bump: 0.95, wear: 0.42, wearC: 0x66676b, crack: 0.85, wet: 0.56, joints: 0.9, sink: 0.7, cells: true, uniforms: shared, pars: CELL_PARS, more: CELL(false) }),
    quartz = rock({ grain: 'quartz', tile: 2.8, deep: 0.16, chips: true, rime: 0.9, rough: 0.27, bump: 0.6, wear: 0.55, wearC: 0xeef1f2, wearR: -0.08, crack: 0.35, glow: 0.09, glowC: 0xb9c2c6, sink: 0.55, cells: true, uniforms: shared, pars: CELL_PARS, more: CELL(true) }),
    wallB = rock({ grain: 'basalt', tile: 3.4, chips: true, rain: 0.9, rime: 1, sheen: 0.4, rough: 0.82, bump: 1.05, wear: 0.42, wearC: 0x707174, crack: 0.9, wet: 0.46, joints: 0.42, sink: 0.12 }),
    wallQ = rock({ grain: 'quartz', tile: 3.6, chips: true, rain: 0.8, rime: 0.9, rough: 0.33, bump: 0.65, wear: 0.55, wearC: 0xeaeef0, crack: 0.35, glow: 0.08, glowC: 0xb9c2c6, joints: 0.3, sink: 0.1 }),
    crystal = rock({ grain: 'quartz', tile: 1.7, deep: 0.14, rough: 0.16, bump: 0.25, wear: 0.5, wearC: 0xffffff, crack: 0.4, glow: 0.24, glowC: 0xb4c4d2, bevel: 0 }),
    CRACKED = 'float cs=smoothstep(.22,.70,max(M.a,A.a))*split;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.97,1.),cs);roughnessFactor=mix(roughnessFactor,.7,cs);totalEmissiveRadiance*=min(glass,1.);if(glass>1.)totalEmissiveRadiance+=vec3(.17,.31,.40)*(glass-1.)*(.12+.70*smoothstep(.25,.75,A.b)+.55*In.a+.4*bead)*(1.-.8*stone)*(.35+.65*fr)*smoothstep(-2.,22.,vW.y-LEVELF);'.replace('LEVELF', LEVEL.toFixed(1)),
    frost = rock({ grain: 'ice', tile: 5, deep: 0.55, color: 0xffffff, rough: 0.2, bump: 0.45, wear: 0.35, wearC: 0xf4fbff, crack: 0, glow: 0.2, glowC: 0x86a3b4, bevel: 0, uniforms: { split, glass }, pars: 'uniform float split,glass;', more: CRACKED }),
    glassy = rock({ grain: 'ice', tile: 5, deep: 0.55, color: 0xcfe2ec, rough: 0.09, bump: 0.35, wear: 0.35, wearC: 0xffffff, crack: 0, glow: 0.16, glowC: 0x9fb4bf, bevel: 0, transparent: true, opacity: 0.42, depthWrite: false, uniforms: { split, glass }, pars: 'uniform float split,glass;', more: CRACKED + 'diffuseColor.a=mix(diffuseColor.a,.95,max(cs,fr*.7));' }),
    floes = rock({ grain: 'ice', tile: 3, deep: 0.2, color: 0xb8d3df, rough: 0.12, bump: 0.3, wear: 0.7, wearC: 0xf4fbff, crack: 0, glow: 0.14, glowC: 0x9fb4bf, bevel: 0, transparent: true, opacity: 0.88, more: 'float fc=smoothstep(.2,.7,max(In.a,M.a*.8));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.98,1.),fc*.8);' }),
    ore = rock({ grain: 'ore', tile: 2.3, rough: 0.72, metal: 0.08, bump: 1, wear: 0.3, wearC: 0x8a6a38, wearR: -0.2, crack: 0.4, ore: 1, bevel: 0.12, envMapIntensity: 1.8, uniforms: { charge, now }, pars: 'uniform float charge,now;', more: 'float run=pow(.5+.5*sin(now*21.-vU.y*2.6+vK.x*30.),6.);totalEmissiveRadiance+=vec3(.75,.95,1.7)*ov*charge*(.10+1.5*run);' }),
    pale = rock({ color: 0xe4dccd, rough: 0.86, bump: 1.4, scale: 1.3, wear: 0, crack: 0.5, bevel: 0 }),
    relic = rock({ grain: 'basalt', tile: 2.2, rime: 0.8, rough: 0.84, bump: 1, wear: 0.5, wearC: 0xbdb8ae, crack: 0.75, joints: 0, bevel: 0.16 }),
    steel = rock({ rough: 0.48, metal: 0.8, bump: 0.5, scale: 3, wear: 0.6, wearC: 0xb9b2a6, crack: 0, bevel: 0.012, envMapIntensity: 1.5 });
  const cube = block(),
    spike = shard(),
    stout = shard(0.12, 0.16);
  // 這裡的東西都在眼前，不必交給遠近替換，也不必逐件剔除。
  const settle = (o, shadow = true) => {
    o.castShadow = shadow;
    o.receiveShadow = true;
    o.frustumCulled = false;
    o.userData.live = true;
    root.add(o);
    return o;
  };
  // 一批同樣造型的石頭。items 是 [顏色, 位置, 大小, 轉角]。
  function heap(geo, mat, items, shadow = true, parent = null) {
    const m = new T.InstancedMesh(geo, mat, items.length);
    items.forEach(([c, p, s, ry = 0, rx = 0, rz = 0], i) => {
      pen.position.set(...p);
      pen.rotation.set(rx, ry, rz);
      pen.scale.set(...(typeof s === 'number' ? [s, s, s] : s));
      pen.updateMatrix();
      m.setMatrixAt(i, pen.matrix);
      m.setColorAt(i, tint.set(c));
    });
    settle(m, shadow);
    if (parent) parent.add(m);
    return m;
  }

  // ---- 坑底的柱陣 ----
  // 柱子有十六公尺長，露出來的只有比鄰柱高的那一點。其餘的埋在裡面，畫了也看不到。
  const LONG = 16,
    beside = Array.from({ length: COUNT }, (_, k) =>
      Array.from({ length: 6 }, (_, q) => {
        const a = ((q + 0.5) * tau) / 6,
          u = field.u[k] + sin(a) * SIZE * sqrt(3),
          v = field.v[k] + cos(a) * SIZE * sqrt(3),
          n = columnAt(u, v);
        return n >= 0 && n !== k && hypot(field.u[n] - u, field.v[n] - v) < 0.3 ? n : -1;
      }),
    );
  const flocks = [0, 1].map((white) => {
    const list = [];
    for (let k = 0; k < COUNT; k++) if (field.white[k] === white) list.push(k);
    const geo = column(SIZE * 0.982, 16, white ? 0.075 : 0.09),
      cell = new Float32Array(list.length * 4),
      m = new T.InstancedMesh(geo, white ? quartz : basalt, list.length);
    list.forEach((k, i) => {
      cell.set([LONG, molten(field.u[k], field.v[k]) ? 1 : 0, 0, 0], i * 4);
      m.setColorAt(i, tint.set(pick(white ? TONES.white : TONES.black)));
    });
    geo.setAttribute('cell', new T.InstancedBufferAttribute(cell, 4));
    settle(m);
    return { m, list, cell: geo.attributes.cell, lean: list.map(() => [rr(-0.012, 0.012), rr(-0.012, 0.012), 0]) };
  });
  // 柱與柱之間的縫隙底下墊一片黑，免得從縫裡看見塔外的海。
  {
    const floor = new T.Mesh(new T.CircleGeometry(47, 40).rotateX(-Math.PI / 2).translate(0, -9, 0), new T.MeshBasicMaterial({ color: 0x060403, fog: false }));
    root.add(floor);
  }
  // 這一根看得到的頂面多高。
  const topOf = (k) => field.base[k] + field.rough[k] * 0.55 + field.lift[k] + (field.stand[k] || field.stub[k]);
  const shown = new Float32Array(COUNT).fill(1e9),
    // 站在柱子頂上的草、碎石和小晶簇，跟著一起升降。
    riders = [];
  function place(force = false) {
    let any = false;
    for (const f of flocks) {
      let touched = false;
      f.list.forEach((k, i) => {
        const y = topOf(k);
        if (!force && abs(y - shown[k]) < 1e-4) return;
        touched = any = true;
        const cutOff = field.stub[k] > 0 && field.stand[k] <= 0,
          [a, b] = cutOff ? [0.16 * sin(k * 2.1), 0.16 * cos(k * 3.7)] : f.lean[i];
        pen.position.set(field.u[k], y, field.v[k]);
        pen.rotation.set(a, 0, b);
        pen.scale.setScalar(1);
        pen.updateMatrix();
        f.m.setMatrixAt(i, pen.matrix);
      });
      if (touched) f.m.instanceMatrix.needsUpdate = true;
    }
    if (any || force)
      for (const r of riders) {
        let moved = false;
        r.under.forEach((k, i) => {
          const y = topOf(k);
          if (!force && abs(y - shown[k]) < 1e-4) return;
          r.m.instanceMatrix.array[i * 16 + 13] = r.rest[i] + y;
          moved = true;
        });
        if (moved) r.m.instanceMatrix.needsUpdate = true;
      }
    if (any || force) {
      for (let k = 0; k < COUNT; k++) shown[k] = topOf(k);
      for (const f of flocks) {
        f.list.forEach((k, i) => {
          let low = shown[k];
          for (const n of beside[k]) low = n < 0 ? -1e3 : min(low, shown[n]);
          f.cell.array[i * 4] = min(LONG, shown[k] - low + 0.4);
        });
        f.cell.needsUpdate = true;
      }
    }
    return any;
  }
  // 放在地上、會跟著柱子動的一批。items 的高度是離柱頂多高。
  function scatter(geo, mat, items, shadow = true) {
    const good = items.filter(([, p]) => columnAt(p[0], p[2]) >= 0 && field.stand[columnAt(p[0], p[2])] <= 0),
      m = heap(geo, mat, good, shadow);
    riders.push({ m, under: good.map(([, p]) => columnAt(p[0], p[2])), rest: good.map(([, p]) => p[1]) });
    return m;
  }
  const spotIn = (r0, r1) => {
    const a = rand() * tau,
      r = r0 + (r1 - r0) * sqrt(rand());
    return [sin(a) * r, -cos(a) * r];
  };
  const inCliff = (u, v, w = cliff.wide) => abs(atan2(u, -v)) < w,
    inLode = (u, v) => abs(((atan2(u, -v) - lode.turn + PI * 3) % tau) - PI) < lode.half,
    inGate = (u) => abs(u) < 6.2;

  // ---- 坑壁 ----
  // 外圈的柱子粗一倍，一階一階往上疊到坑沿。南北兩道門前留出缺口。
  const wallHigh = (u, v) => {
    const r = hypot(u, v),
      a = atan2(u, -v),
      t = clamp((r - 45.6) / 15.5),
      crest = 25 + 17 * noise(sin(a) * 3.1 + 7, cos(a) * 3.1 + 7, 3) + 7 * noise(sin(a) * 9 + 11, cos(a) * 9 + 11, 8);
    return 0.5 + crest * t ** 1.25 * (0.72 + 0.56 * noise(u * 0.55, v * 0.55, 6));
  };
  const walls = [[], []];
  {
    const Q = 1.72,
      du = Q * sqrt(3),
      dv = Q * 1.5;
    for (let j = -26; j <= 26; j++)
      for (let i = -23; i <= 23; i++) {
        const u = (i + (j & 1) * 0.5) * du,
          v = j * dv,
          r = hypot(u, v);
        if (r < 47.6 || r > 62) continue;
        if (abs(u) < (v < 0 ? 7.6 : 4.4 + (r - 47) * 0.12) && r < 61) continue;
        const white = arm(u, v) > 0.1,
          low = inCliff(u, v, cliff.wide + 0.02) ? 0.45 : inLode(u, v) ? 0.45 : 1,
          y = wallHigh(u, v) * low * (white ? 0.9 : 1.06);
        walls[+white].push([pick(white ? TONES.white : TONES.black), [u, y, v], [Q / SIZE, 3.4, Q / SIZE], 0, rr(-0.02, 0.02), rr(-0.02, 0.02)]);
      }
    // 鋼柱插進岩壁的地方，鏽水把周圍的石頭染成褐色。
    const rust = new T.Color(0x6a4028);
    for (const l of walls)
      for (const o of l) {
        const near = min(...footings.map(([a, b]) => hypot(o[1][0] - a, o[1][2] - b)));
        if (near < 5) o[0] = new T.Color(o[0]).lerp(rust, 0.62 * (1 - near / 5) ** 0.7);
      }
    // 由近到遠畫，站在坑裡時後排被擋住的部分不必再算。
    for (const l of walls) l.sort((a, b) => hypot(a[1][0], a[1][2]) - hypot(b[1][0], b[1][2]));
    const geo = column(SIZE * 0.985, 16, 0.085);
    heap(geo, wallB, walls[0]);
    heap(geo, wallQ, walls[1]);
  }
  // 坑沿外面的地：很暗，只在柱縫裡看得到。
  settle(mesh(root, new T.CylinderGeometry(63, 60, 30, 72, 1, true), new T.MeshStandardMaterial({ color: 0x1c1d20, roughness: 1, side: T.BackSide }), 0, -14, 0), false);

  // ---- 石英晶簇 ----
  const clump = (into, u, v, n, long, lean = 0.6, y = 0) => {
    for (let q = 0; q < n; q++) {
      const a = (q / n) * tau + rand() * 0.8,
        t = q ? rr(0.18, lean) : 0.08,
        l = long * (q ? rr(0.35, 0.85) : 1),
        w = l * rr(0.085, 0.13) + 0.08;
      into.push([pick([0xc6cdd2, 0xb2bcc4, 0xd4d5d0]), [u + sin(a) * sin(t) * l * 0.42, y + cos(t) * l * 0.42, v + cos(a) * sin(t) * l * 0.42], [w, l, w], a, t, 0]);
    }
  };
  {
    const big = [],
      small = [];
    for (let k = 0, made = 0; k < 900 && made < 30; k++) {
      const [u, v] = spotIn(43.6, 53);
      if (arm(u, v) < 0.3 || inCliff(u, v, 0.8) || inLode(u, v) || (abs(u) < 8 && v > 0)) continue;
      made++;
      clump(big, u, v, 9, rr(2.2, 7), 0.6, hypot(u, v) > 47.6 ? wallHigh(u, v) * 0.86 : heightAt(u, v));
    }
    for (let k = 0, made = 0; k < 700 && made < 74; k++) {
      const [u, v] = spotIn(9, 42);
      if (arm(u, v) < 0.42 || abs(u) < 3) continue;
      made++;
      const list = [];
      clump(list, 0, 0, 4, rr(0.22, 0.62), 0.9);
      for (const o of list) ((o[1][0] += u), (o[1][2] += v), small.push(o));
    }
    heap(spike, crystal, big);
    scatter(spike, crystal, small);
  }

  // ---- 六翼、巨劍、王座台、劍塚 ----
  const seraph = createSeraph({ root, heap, settle, cube, wallB, wallQ, relic, now });

  // ---- 冰崖和神木 ----
  const ice = { inner: [], outer: [] };
  for (let k = 0; k < 250; k++) {
    const a = rr(-cliff.wide, cliff.wide),
      d = rand(),
      r = 47.6 + d * 10,
      h = (32 + 16 * noise(a * 4 + 9, 2)) * (0.42 + 0.58 * d ** 0.6) * (1 - 0.4 * (abs(a) / cliff.wide) ** 3),
      u = sin(a) * r,
      v = -cos(a) * r;
    if (inGate(u)) {
      // 門楣上方的冰。門後的石階一路往上，不能讓冰柱插下來擋路。
      if (k % 2) ice.inner.push([pick([0xb9d0dc, 0xa3c0d0, 0xd3e2e8]), [u, 28 + rr(0, 4), -49.4 - rr(0, 3)], [rr(1.1, 2.4), rr(16, 26), rr(1, 1.9)], rand() * 3, rr(-0.06, 0.06), rr(-0.06, 0.06)]);
      continue;
    }
    ice.inner.push([pick([0xb9d0dc, 0xa3c0d0, 0xd3e2e8, 0x8fb1c4]), [u, h / 2 - 2, v], [rr(1.2, 2.9), h + 4, rr(1.1, 2.4)], rand() * 3, rr(-0.06, 0.06), rr(-0.06, 0.06)]);
  }
  for (let k = 0; k < 84; k++) {
    const a = rr(-cliff.wide + 0.04, cliff.wide - 0.04),
      r = rr(44.9, 47.4),
      h = rr(5, 25) * (1.1 - abs(a)),
      u = sin(a) * r;
    if (inGate(u * 0.92)) continue;
    ice.outer.push([0xffffff, [u, h / 2 - 1.6, -cos(a) * r], [rr(1, 2.4), h + 3.2, rr(0.8, 1.7)], rand() * 3, rr(-0.08, 0.08), rr(-0.08, 0.08)]);
  }
  // 門楣下倒掛的冰柱。
  for (let k = 0; k < 46; k++) {
    const u = rr(-6.4, 6.4),
      l = rr(0.8, 3.6) * (0.5 + abs(u) / 8);
    ice.inner.push([0xd3e2e8, [u, 17.4 - l * 0.4, -46 - rr(-0.2, 1.4)], [rr(0.1, 0.32), l, rr(0.1, 0.3)], rand() * 3, PI, 0]);
  }
  for (const l of [ice.inner, ice.outer]) l.sort((a, b) => hypot(a[1][0], a[1][2]) - hypot(b[1][0], b[1][2]));
  const bergs = [
    // 冰是透光的，不投影子，否則整座坑都罩在暗處。
    { m: heap(spike, frost, ice.inner, false), items: ice.inner },
    { m: heap(spike, glassy, ice.outer, false), items: ice.outer },
  ];
  bergs[1].m.renderOrder = 2;
  // 崩塌：每一塊各自延遲，往外傾、往下沉，最後剩一截殘根。
  const fallen = { value: -1 };
  function crumble(k) {
    if (fallen.value === k) return;
    fallen.value = k;
    for (const { m, items } of bergs) {
      items.forEach(([, p, s, ry, rx, rz], i) => {
        const wait = ((i * 0.618) % 1) * 0.45,
          t = smooth((k - wait) / 0.55),
          // 靠後的留得比較高。
          stay = clamp((hypot(p[0], p[2]) - 50) / 8) * 0.34;
        pen.position.set(p[0], p[1] - t * (s[1] * 0.5 + p[1]) * (1 - stay), p[2] + t * 1.6 * ((i % 3) - 0.6));
        pen.rotation.set(rx + t * 0.5 * ((i % 5) / 4 - 0.3), ry, rz + t * 0.7 * ((i % 7) / 6 - 0.5));
        pen.scale.set(...s);
        pen.updateMatrix();
        m.setMatrixAt(i, pen.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
    }
  }
  // 神木照倒下以後的樣子做，立著的時候整根轉起來。
  const root0 = new T.Vector3(-29.4, -0.4, -37),
    lying = trunk.map(([u, v, y]) => [u, y - TRUNK, v]),
    tail = [11, -1.4, -8.4],
    local = (p) => [p[0] - root0.x, p[1] - root0.y, p[2] - root0.z],
    tree = group(root),
    crown = group(tree);
  tree.position.copy(root0);
  // 枝幹先收著，長完再併成一個網格。
  const wood = new Map(),
    bark = (geo, parent, at = null) => {
      if (at) geo.translate(at.x, at.y, at.z);
      wood.set(parent, [...(wood.get(parent) ?? []), geo]);
    };
  const branch = (from, dir, long, r, depth, parent) => {
    const mid = from.map((x, i) => x + dir[i] * long * 0.5 + rr(-0.1, 0.1) * long),
      end = from.map((x, i) => x + dir[i] * long + rr(-0.14, 0.14) * long);
    bark(limb([from, mid, end], r, r * 0.16, { n: 9, k: 6, seed: rand() * 9 }), parent);
    if (!depth) return;
    for (let q = 0; q < 3; q++) branch(q ? mid : end, unit3([dir[0] + rr(-0.8, 0.8), dir[1] + rr(-0.8, 0.8), dir[2] + rr(-0.8, 0.8)]), long * rr(0.42, 0.62), r * 0.42, depth - 1, parent);
  };
  const unit3 = (v) => {
    const l = hypot(...v) || 1;
    return v.map((x) => x / l);
  };
  const way = new T.Vector3(lying.at(-1)[0] - root0.x, 0, lying.at(-1)[2] - root0.z).normalize(),
    hinge = new T.Vector3().crossVectors(way, UP),
    aside = new T.Vector3().crossVectors(UP, way);
  {
    const line = [[0, -0.2, 0], ...lying.map(local)];
    bark(limb(line, TRUNK * 1.3, TRUNK * 0.9, { n: 90, k: 24, ridge: 0.13, knot: 0.07, twist: 7, seed: 1, flare: 1.5 }), tree);
    // 纏在樹幹上的幾股老根，兩側各一股，頂面留平給人走。
    const trunkAt = new T.CatmullRomCurve3(line.map((p) => new T.Vector3(...p)));
    for (let q = 0; q < 5; q++) {
      const pts = Array.from({ length: 13 }, (_, i) => {
        const t = (i / 12) * (0.55 + 0.09 * q),
          p = trunkAt.getPointAt(t),
          a = q * 1.257 + t * 5.2,
          r = TRUNK * (1.12 + 1.5 * exp(-t * 14)) * (sin(a) > 0.5 ? 0.82 : 1);
        return [p.x + aside.x * cos(a) * r, p.y + sin(a) * r * 0.94, p.z + aside.z * cos(a) * r];
      });
      bark(limb(pts, 0.5, 0.1, { n: 54, k: 8, seed: 3 + q }), tree);
    }
    // 根盤：往四面抓進岩縫裡。
    for (let q = 0; q < 9; q++) {
      const a = q * 0.7 + 0.3,
        l = rr(3.4, 6.4),
        x = sin(a),
        z = cos(a);
      bark(limb([[x * 0.5, 1.9, z * 0.5], [x * 1.7, 0.9, z * 1.7], [x * l * 0.6 + rr(-0.4, 0.4), 0.7, z * l * 0.6], [x * l, -0.7, z * l]], 0.72, 0.16, { n: 20, k: 9, seed: q }), root, { x: root0.x, y: root0.y + 0.5, z: root0.z });
    }
    for (let q = 0; q < 9; q++) {
      const p = local(lying[1 + ((q * 0.4) | 0)] ?? lying[2]),
        s = q % 2 ? 1 : -1;
      branch([p[0] + way.x * q, p[1] - 0.2, p[2] + way.z * q], unit3([aside.x * s + way.x * 0.7, 0.15, aside.z * s + way.z * 0.7]), rr(3, 6.4), 0.34, 2, tree);
    }
    const end = local(lying.at(-1)),
      far = local(tail);
    bark(limb([end, end.map((x, i) => (x + far[i]) / 2 + 0.3), far], TRUNK * 0.94, 0.34, { n: 20, k: 12, seed: 5 }), crown);
    for (let q = 0; q < 9; q++) {
      const t = q / 8,
        a = q * 2.4,
        p = end.map((x, i) => x + (far[i] - x) * t);
      branch(p, unit3([way.x * 0.75 + aside.x * cos(a) , sin(a) * 0.9, way.z * 0.75 + aside.z * cos(a)]), 9 - 3.4 * t, 0.42 - 0.16 * t, 2, crown);
    }
  }
  // 崖裡還凍著另一棵，冰塌了它也不倒。
  {
    const twin = group(root, 0, sin(0.46) * 48.6, -1, -cos(0.46) * 48.6),
      line = [0, 0.25, 0.5, 0.75, 1].map((t) => [2.6 * sin(t * 3), 31 * t, 1.4 * t]);
    bark(limb(line, 1.5, 0.36, { n: 40, k: 14, seed: 2 }), twin);
    for (let q = 0; q < 8; q++) {
      const t = 0.42 + q * 0.07,
        a = q * 2.1;
      branch([2.6 * sin(t * 3), 31 * t, 1.4 * t], unit3([sin(a), 0.55, 0.35 + 0.5 * cos(a)]), 8.4 - 6 * (t - 0.42), 0.36, 2, twin);
    }
  }
  for (const [parent, list] of wood) parent.add(settle(new T.Mesh(fuse(list), pale)));
  // 立著的時候往後靠在冰上，不擋住黑翼。
  const tilt = (k) => tree.quaternion.setFromAxisAngle(hinge, 1.68 * (1 - k));

  // ---- 通往上一層的門 ----
  const openDoor = doors(root, -46.3);

  // ---- 南面進來的裂口 ----
  heap(cube, relic, [
    ...Array.from({ length: 9 }, (_, k) => [pick(TONES.stone), [rr(-0.1, 0.1), bedrock(0, 43) - 0.35 - 0.42 * k, 46.4 + k * 1.15], [7.4, 0.9, 1.3], rr(-0.02, 0.02), 0, 0]),
    ...[-1, 1].flatMap((s) => Array.from({ length: 5 }, (_, k) => [pick(TONES.stone), [s * 4.1, 1.1 + 2.1 * k, 47.8 + 0.2 * k], [1.7 - 0.1 * k, 2.15, 2.4], rr(-0.06, 0.06), 0, s * 0.03])),
    [0x8d8a84, [0, 11.6, 48.9], [11, 1.9, 2.8], 0.02, 0, 0.02],
  ]);
  settle(mesh(root, new T.PlaneGeometry(9, 16).rotateY(PI), new T.MeshBasicMaterial({ color: 0x050506 }), 0, 4, 55.6), false);

  // ---- 東南的金脈 ----
  {
    const list = [];
    for (let k = 0; k < 82; k++) {
      const a = lode.turn + rr(-lode.half, lode.half),
        r = rr(43.4, 57),
        k2 = 1 - abs(a - lode.turn) * 1.3,
        l = rr(4, 17) * k2 * (0.4 + (r - 42) / 15),
        t = rr(0, 0.5);
      list.push([pick([0x36302a, 0x433a30, 0x2c2825]), [sin(a) * (r - sin(t) * l * 0.4), l * 0.36 + (r > 47.6 ? (r - 47) * 0.7 : 0), -cos(a) * (r - sin(t) * l * 0.4)], [rr(0.8, 1.9), l + 2, rr(0.8, 1.7)], -a, t, rr(-0.14, 0.14)]);
    }
    heap(stout, ore, list);
    // 三根引雷碑：一節一節收細的方碑，頂上一根尖。
    const posts = [];
    for (const o of lode.spires) {
      let w = o.r * 1.62,
        y = -0.4;
      const turn = -atan2(o.u, -o.v) + 0.2 * sin(o.h);
      for (let q = 0; y < o.h * 0.82; q++) {
        const h = o.h * (0.25 - 0.02 * q);
        posts.push([pick([0x36302a, 0x3f372e]), [o.u, y + h / 2, o.v], [w, h - 0.06, w * 0.84], turn, 0, 0]);
        y += h;
        w *= 0.84;
      }
      o.y = y;
    }
    heap(cube, ore, posts);
    heap(spike, ore, lode.spires.map((o) => [0x46392a, [o.u, o.y + (o.h - o.y) * 0.3, o.v], [0.62, (o.h - o.y) * 1.5 + 1.4, 0.62], 0.4, 0, 0]));
  }
  // 冷卻以後的金渣。
  const lumps = nuggets.map((o) => {
    const g = group(root);
    heap(stout, rock({ color: 0xffffff, rough: 0.28, metal: 1, bump: 0.8, wear: 0.4, wearC: 0xf1c878, crack: 0.2, bevel: 0, envMapIntensity: 1.6 }), Array.from({ length: 7 }, (_, k) => [pick([0xc08a3c, 0xd6a24e, 0xa87430]), [sin(k * 0.9) * 0.22 * (k > 0), 0.1, cos(k * 0.9) * 0.22 * (k > 0)], [rr(0.14, 0.26), rr(0.4, 0.8), rr(0.14, 0.24)], k, rr(-0.7, 0.7), rr(-0.7, 0.7)]), true, g);
    g.position.set(o.u, 0, o.v);
    g.visible = false;
    return { g, ...o };
  });

  // ---- 五行紋章 ----
  const crests = [];
  {
    const plinths = [],
      basaltic = rock({ grain: 'basalt', tile: 2.2, rough: 0.62, bump: 0.8, wear: 0.7, wearC: 0x8a8b8e, crack: 0.35, bevel: 0 });
    for (let i = 0; i < 5; i++) {
      const a = step * i,
        x = sin(a) * 17.65,
        z = -cos(a) * 17.65,
        y = heightAt(x, z) + 0.1;
      plinths.push([0x2b2c2f, [x, y + 0.1, z], [1.7, 1, 1.7], 0, rr(-0.02, 0.02), rr(-0.02, 0.02)]);
      // 紋樣直接嵌在黑岩上：磨亮的自然銅，邊緣磨損，不上釉彩。線路接通時才透出五行的顏色。
      const tex = canvas(512, (c) => {
          c.translate(256, 256);
          c.strokeStyle = c.fillStyle = '#fff';
          c.lineWidth = 7;
          c.beginPath();
          for (let k = 0; k < 6; k++) c[k ? 'lineTo' : 'moveTo'](sin((k * tau) / 6) * 226, cos((k * tau) / 6) * 226);
          c.closePath();
          c.stroke();
          c.scale(2.35, 2.35);
          c.fill(new Path2D(sigils[i]), 'evenodd');
          c.globalCompositeOperation = 'destination-out';
          for (let k = 0; k < 420; k++) {
            c.globalAlpha = rand() * 0.75;
            c.beginPath();
            c.arc(rr(-100, 100), rr(-100, 100), rr(0.2, 2), 0, tau);
            c.fill();
          }
        }),
        crest = new T.MeshStandardMaterial({ map: tex, color: 0xa87c48, metalness: 0.9, roughness: 0.42, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, emissive: hues[i], emissiveMap: tex, envMapIntensity: 3 }),
        face = settle(new T.Mesh(new T.PlaneGeometry(3, 3).rotateX(-PI / 2), crest), false);
      face.position.set(x, y + 0.115, z);
      face.rotation.y = -a;
      crests.push(crest);
    }
    heap(column(1, 1.4, 0.07), basaltic, plinths);
  }

  // ---- 枯草和碎石 ----
  {
    const pos = [],
      nor = [];
    for (let k = 0; k < 16; k++) {
      const a = rand() * tau,
        r = rand() * 0.16,
        h = rr(0.14, 0.4),
        l = rr(0.08, 0.24),
        at = (t, s) => [sin(a) * (r + l * t * t) + cos(a) * s, h * t, cos(a) * (r + l * t * t) - sin(a) * s],
        w = 0.011;
      for (const p of [at(0, -w), at(0, w), at(0.55, w * 0.7), at(0, -w), at(0.55, w * 0.7), at(0.55, -w * 0.7), at(0.55, -w * 0.7), at(0.55, w * 0.7), at(1, 0)]) (pos.push(...p), nor.push(sin(a) * 0.4, 0.9, cos(a) * 0.4));
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    const tufts = [],
      stones = [[], []];
    for (let k = 0; k < 230; k++) {
      const [u, v] = spotIn(5, 44),
        w = arm(u, v) > 0;
      tufts.push([w ? pick([0xd8d2c0, 0xe6e2d6]) : pick([0x9c968a, 0xc9c2b0, 0x6f6b64]), [u, 0, v], rr(0.8, 1.9), rand() * 6]);
    }
    for (let k = 0; k < 420; k++) {
      const [u, v] = spotIn(5, 45),
        w = +(arm(u, v) > 0),
        q = rr(0.05, 0.26);
      stones[w].push([pick(w ? TONES.white : TONES.black), [u, q * 0.25, v], [q * 1.5, q, q * 1.1], rand() * 6, rr(-0.5, 0.5), rr(-0.5, 0.5)]);
    }
    scatter(g, new T.MeshStandardMaterial({ roughness: 0.9, side: T.DoubleSide }), tufts, false);
    // 牆腳堆著從壁上崩下來的碎石，越靠牆越大塊。冰崖底下是碎冰。
    const chips = [],
      heapUp = (into, tone, u, v, q) => into.push([pick(tone), [u, q * 0.2, v], [q * rr(1.1, 1.7), q * rr(0.7, 1.1), q * rr(0.9, 1.4)], rand() * 6, rr(-0.5, 0.5), rr(-0.5, 0.5)]);
    for (let k = 0; k < 420; k++) {
      const [u, v] = spotIn(42.6, 47.6);
      if (abs(u) < 5.6) continue;
      const q = 0.12 + 0.75 * rand() ** 2.6 * smooth((hypot(u, v) - 42) / 4.5);
      if (inCliff(u, v)) heapUp(chips, [0xb9d0dc, 0xd3e2e8, 0xa3c0d0], u, v, q * 1.2);
      else heapUp(stones[+(arm(u, v) > 0.1)], TONES[arm(u, v) > 0.1 ? 'white' : 'black'], u, v, q);
    }
    const grit = pebble();
    scatter(grit, wallB, stones[0], false);
    scatter(grit.clone(), wallQ, stones[1], false);
    scatter(boulder(), frost, chips, false);
  }
  place(true);

  // ---- 窪地裡的水和冰 ----
  const pool = new T.Mesh(
    new T.CircleGeometry(basin.r + 2, 48).rotateX(-PI / 2),
    underMoon({
      transparent: true,
      depthWrite: false,
      uniforms: { now, rockT: { value: rockTexture() }, full: { value: 0 } },
      vertexShader: 'varying vec3 w,e;varying vec2 q;void main(){q=position.xz;w=(modelMatrix*vec4(position,1.)).xyz;e=cameraPosition;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
      fragmentShader:
        'uniform float now,full;uniform sampler2D rockT;varying vec3 w,e;varying vec2 q;void main(){vec2 a=texture2D(rockT,q*.11+vec2(now*.03,now*.017)).xy-.5,b=texture2D(rockT,q*.27-vec2(now*.05,-now*.04)).xy-.5;vec3 n=normalize(vec3((a.x+b.x)*(.5+1.6*(1.-full)),1.,(a.y+b.y)*(.5+1.6*(1.-full))));vec3 v=normalize(e-w);float f=.05+.95*pow(1.-max(dot(n,v),0.),5.);vec3 r=reflect(-v,n);vec3 sky=mix(vec3(.20,.24,.29),vec3(.85,.93,1.02),smoothstep(.35,.95,r.y));float foam=smoothstep(.62,.8,texture2D(rockT,q*.2+vec2(now*.07,0.)).b)*(1.-full);gl_FragColor=vec4(mix(mix(vec3(.03,.055,.07),sky,f),vec3(.8,.88,.92),foam*.8),.62+.36*f);}',
    }),
  );
  pool.position.set(basin.u, -2, basin.v);
  pool.visible = false;
  pool.renderOrder = 1;
  pool.frustumCulled = false;
  root.add(pool);
  const plates = new T.InstancedMesh(column(SIZE * 0.95, 0.24, 0.05), floes, 190);
  settle(plates, false).renderOrder = 2;
  plates.count = 0;
  let laid = '';
  function lay() {
    const list = [];
    for (let k = 0; k < COUNT && list.length < 190; k++) if (field.wet[k] === 1) list.push(k);
    const key = list.length + '-' + (list[0] ?? 0) + '-' + round(crater.frost * 40);
    if (key === laid) return;
    laid = key;
    list.forEach((k, i) => {
      pen.position.set(field.u[k], ICE + 0.012 * sin(k) - 0.3 * (1 - crater.frost), field.v[k]);
      pen.rotation.set(0.008 * sin(k * 3), 0, 0.008 * cos(k * 5));
      pen.scale.setScalar(max(0.01, 0.6 + 0.4 * crater.frost));
      pen.updateMatrix();
      plates.setMatrixAt(i, pen.matrix);
      plates.setColorAt(i, tint.set([0xffffff, 0xdfeef4, 0xcfe4ee][k % 3]));
    });
    plates.count = list.length;
    plates.instanceMatrix.needsUpdate = true;
    if (plates.instanceColor) plates.instanceColor.needsUpdate = true;
  }

  // ---- 天空 ----
  const sky = createSky({ root, heap, cube, settle, rand: random(44044), now, mood }),
    { zigzag } = sky;
  // 被熱氣流捲上去的黑砂，和飄著的白屑。
  const dust = (n, size, color, high, fast) => {
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const [u, v] = spotIn(0, 45);
      p.set([u, rand() ** 1.5 * high, v], i * 3);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(p, 3));
    const m = new T.Points(
      g,
      underMoon({
        transparent: true,
        depthWrite: false,
        uniforms: { now, tall: { value: high } },
        vertexShader: `uniform float now,tall;varying float k;void main(){vec3 p=position;float s=fract(p.x*7.13+p.z*3.7);p.y=mod(p.y+now*${F2(fast)}*(.5+s),tall);float a=now*.05*(.4+s)+p.y*.035;p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz*(1.-.35*p.y/tall);p.x+=.3*sin(now*.7+s*40.);vec4 q=modelViewMatrix*vec4(p,1.);k=smoothstep(0.,1.5,p.y)*smoothstep(tall,tall*.7,p.y)*smoothstep(.6,2.,-q.z);gl_PointSize=min(7.,${F2(size)}*(.5+s)*900./-q.z);gl_Position=projectionMatrix*q;}`,
        fragmentShader: `varying float k;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(${color},smoothstep(.5,.2,d)*k*.85);}`,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 5;
    root.add(m);
  };
  const F2 = (x) => x.toFixed(4);
  dust(3000, 0.045, 'vec3(.012,.012,.015)', 36, 0.7);
  dust(520, 0.035, 'vec3(.62,.70,.78)', 24, 0.25);
  // 坑沿和冰崖腳下的冷霧。
  {
    const spots = [];
    for (let k = 0; k < 34; k++) {
      const north = k < 16,
        a = north ? rr(-0.8, 0.8) : rand() * tau,
        r = north ? rr(39, 46) : rr(40, 49);
      spots.push([sin(a) * r, rr(0.8, 2.6) + (north ? rr(0, 2) : 0), -cos(a) * r, rr(9, 17), north ? 0.3 : 0.17]);
    }
    const g = new T.InstancedBufferGeometry();
    g.index = new T.PlaneGeometry(1, 1).index;
    g.setAttribute('position', new T.PlaneGeometry(1, 1).attributes.position);
    g.setAttribute('at', new T.InstancedBufferAttribute(Float32Array.from(spots.flatMap((o) => o.slice(0, 4))), 4));
    g.setAttribute('thick', new T.InstancedBufferAttribute(Float32Array.from(spots.map((o) => o[4])), 1));
    g.instanceCount = spots.length;
    const m = new T.Mesh(
      g,
      underMoon({
        transparent: true,
        depthWrite: false,
        uniforms: { now, rockT: { value: rockTexture() } },
        vertexShader: 'attribute vec4 at;attribute float thick;uniform float now;varying vec2 u;varying float k,s;void main(){u=position.xy;s=fract(at.x*3.7);vec4 q=modelViewMatrix*vec4(at.xyz+vec3(sin(now*.05+s*9.),0.,cos(now*.04+s*7.)),1.);k=thick*smoothstep(3.,11.,-q.z);q.xy+=position.xy*vec2(at.w,at.w*.42);gl_Position=projectionMatrix*q;}',
        fragmentShader: 'uniform float now;uniform sampler2D rockT;varying vec2 u;varying float k,s;void main(){float n=texture2D(rockT,u*.32+s+vec2(now*.004,0.)).b,f=smoothstep(.5,.05,length(u))*smoothstep(.25,.75,n);gl_FragColor=vec4(.52,.59,.66,f*k);}',
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 6;
    root.add(m);
  }

  // ---- 燈 ----
  lampAt(0, 0, LEVEL + 13, -39);
  lampAt(1, lode.u * 0.82, LEVEL + 3.4, lode.v * 0.82);
  lampAt(2, 0, LEVEL + 30, 0);
  lampAt(3, 0, LEVEL + 6, -44.6);
  const lights = lamps.value;

  // ---- 雷 ----
  const { m: bolt, strike } = sky.bolts(90),
    A = new T.Vector3(),
    B = new T.Vector3();
  let flash = 0,
    arcs = 0;

  // ---- 斷柱 ----
  // 一整截往同一個方向倒，落地以前散成三節，再縮進塵土裡。
  const chunks = new T.InstancedMesh(column(SIZE * 0.96, 1, 0.07).translate(0, 0.5, 0), wallB, 96);
  settle(chunks);
  chunks.count = 0;
  let loose = [];
  function stepChunks(dt) {
    if (!loose.length) return;
    loose = loose.filter((o) => (o.t += dt) < pace.crumble + 0.5);
    loose.forEach((o, i) => {
      const slip = min(1, o.t / 0.25) * 0.5,
        lean = min(1.5, 1.9 * o.t ** 2.1),
        y = o.foot + o.high * cos(lean),
        out = slip + o.high * sin(lean),
        land = heightAt(o.u + sin(o.way) * out, o.v + cos(o.way) * out) + 0.55,
        hit = y < land;
      if (hit) o.rest ??= o.t;
      const gone = 1 - smooth((o.t - pace.crumble + 0.25) / 0.6);
      pen.position.set(o.u + sin(o.way) * out, max(y, land) - 1.2 * (1 - gone), o.v + cos(o.way) * out);
      pen.quaternion.setFromAxisAngle(B.set(cos(o.way), 0, -sin(o.way)), lean + (hit ? o.spin * min(0.5, o.t - o.rest) : 0));
      pen.scale.set(1, o.long, 1);
      pen.updateMatrix();
      chunks.setMatrixAt(i, pen.matrix);
    });
    chunks.count = loose.length;
    chunks.instanceMatrix.needsUpdate = true;
  }

  // ---- 冰崖裂縫噴出來的水 ----
  const jets = [-0.5, -0.24, 0.27, 0.5].map((a, i) => {
    const m = new T.Mesh(
      new T.PlaneGeometry(1.1, 9, 1, 14).translate(0, -4.5, 0),
      underMoon({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        uniforms: { now, rockT: { value: rockTexture() }, k: { value: 0 } },
        vertexShader: 'varying vec2 u;void main(){u=uv;vec3 p=position;float t=1.-uv.y;p.z+=3.6*sqrt(t);p.x*=1.+1.6*t;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
        fragmentShader: 'uniform float now,k;uniform sampler2D rockT;varying vec2 u;void main(){float n=texture2D(rockT,vec2(u.x*.35,u.y*.5+now*1.5)).b,f=smoothstep(.5,.1,abs(u.x-.5))*smoothstep(.35,.7,n);gl_FragColor=vec4(.8,.88,.94,f*k*.8*smoothstep(0.,.08,1.-u.y));}',
      }),
    );
    m.position.set(sin(a) * 45.4, 8.6 + i, -cos(a) * 45.4);
    m.rotation.y = -a;
    m.frustumCulled = false;
    m.renderOrder = 3;
    m.visible = false;
    root.add(m);
    return m;
  });

  let shell = null,
    last = 0,
    since = 9,
    whole = null,
    mien = 'idle',
    ebb = 0,
    moving = 0,
    form = null,
    next = 0;
  stage = {
    slide({ list, heights, way: w }) {
      list.forEach((k, i) => {
        const n = heights[i] > 5 ? 3 : heights[i] > 2.4 ? 2 : 1,
          long = heights[i] / n;
        for (let q = 0; q < n && loose.length < 96; q++) loose.push({ u: field.u[k], v: field.v[k], foot: field.base[k] + field.lift[k] + 0.6, high: long * (q + 0.5), long, way: w + 0.16 * sin(k * 7 + q), spin: 2 * sin(k + q), t: -0.05 * (i % 4) });
      });
    },
    thunder({ x, z }) {
      A.set(x, LEVEL, z);
      root.worldToLocal(A);
      const o = lode.spires.reduce((a, b) => (hypot(a.u - A.x, a.v - A.z) < hypot(b.u - A.x, b.v - A.z) ? a : b)),
        list = [];
      zigzag(list, [o.u, o.h, o.v], spark, 16, 0.3, 1);
      // 同一道電也劈在巨劍的劍首上，六翼跟著全亮。
      zigzag(list, [6, spark[1], -34], seraph.crown, 11, 0.34, 1);
      strike(list);
      seraph.strike();
      flash = 1;
      sky.flare(o.u * 0.8, o.v * 0.8);
      lampAt(2, o.u * 0.85, LEVEL + o.h + 4, o.v * 0.85);
      // 熔過的柱子冷卻以後，表面留著金絲。
      for (const f of flocks) for (let i = 0; i < f.list.length; i++) if (f.cell.array[i * 4 + 1]) f.cell.array[i * 4 + 2] = 1;
      for (const f of flocks) f.cell.needsUpdate = true;
    },
    toll: ({ n }) => (sky.toll(n), seraph.strike(0.35)),
  };
  // 第三形態降臨和風暴最密的時候，天上的電自己找上劍首。
  function smite() {
    const list = [];
    zigzag(list, [8 * (Math.random() - 0.5), spark[1], -36], seraph.crown, 11, 0.4, 1);
    for (let k = 0; k < 2; k++) zigzag(list, seraph.crown, [(k ? 1 : -1) * (14 + 8 * Math.random()), seraph.crown[1] - 6 - 10 * Math.random(), seraph.crown[2] + 2], 9, 0.12, 0);
    strike(list);
    seraph.strike();
    flash = 1;
    sky.flare(0, -40);
    lampAt(2, 0, LEVEL + 40, -28);
  }
  const damp = () => {
    // 水退不了，結冰以後周圍的柱子仍是濕的。
    for (const f of flocks) {
      f.list.forEach((k, i) => (f.cell.array[i * 4 + 3] = field.wet[k] ? 1 : 0));
      f.cell.needsUpdate = true;
    }
  };
  let soaked = -1;

  // 三個形態的光。power 到 dust 見 sky.js 的 pitDay，glass 是冰崖透出多少光，ice 是它照亮四周多遠，low、side、high 是首領的輪廓光，gaze 是岩面映出來的天。
  // edge 是底盤斷口的影子落在哪裡：離坑心幾公尺，正的朝冰崖那邊。日光照在影子和冰崖之間，數字越大照到的越少。沒寫就是整片天光。
  const day = (o) => ({ ...o, ...Object.fromEntries(['tone', 'over', 'under', 'mist', 'dust', 'belly', 'gaze', 'low', 'side', 'high'].map((k) => [k, Array.isArray(o[k]) ? new T.Color(...o[k]) : new T.Color(o[k])])) });
  const days = {
    idle: day({ power: 5.4, tone: 0xe3e8ee, over: 0xb6c0ca, under: 0x4a4540, fill: 0.3, env: 0.19, mist: 0x465260, thick: 0.0036, air: 0, dust: [0.36, 0.4, 0.47], belly: [0.03, 0.01, 0], gaze: [1, 1, 1], glass: 1, ice: 420, low: [0.3, 0.12, 0.05], side: [0.35, 0.48, 0.58], high: [0.6, 0.64, 0.7] }),
    // 風暴眼快闔上了，光從腳下來。
    gorgon: day({ power: 1.1, tone: 0xb9c6d8, over: 0x4b515c, under: 0xa83210, fill: 0.62, env: 0.1, mist: 0x2c1a17, thick: 0.0062, air: 0, dust: [0.27, 0.25, 0.26], belly: [0.75, 0.17, 0.03], gaze: [0.4, 0.35, 0.35], glass: 0.45, ice: 170, low: [3.2, 0.85, 0.16], side: [0.55, 0.8, 1], high: [0.8, 0.9, 1.05] }),
    // 雲薄了，整片冷白的天光，沒有明顯的影子。冰崖從裡面透亮。
    seraphina: day({ power: 4.2, tone: 0xd2e4f6, over: 0xc2d8ee, under: 0x6f8798, fill: 0.72, env: 0.24, mist: 0x7c95a8, thick: 0.0075, air: 0, dust: [0.5, 0.58, 0.66], belly: [0.05, 0.08, 0.1], gaze: [1.05, 1.15, 1.25], glass: 3.4, ice: 1500, low: [0.2, 0.28, 0.34], side: [1.1, 1.6, 1.95], high: [0.9, 1.05, 1.2] }),
    // 底盤裂開，日光斜切進來，一半亮一半暗。
    azrael: day({ power: 10.5, tone: 0xfff0d8, over: 0x7f8b9c, under: 0x4a2a1c, fill: 0.2, env: 0.12, mist: 0x3a4350, thick: 0.0042, air: 2.4, dust: [0.6, 0.56, 0.5], belly: [0.3, 0.07, 0.015], gaze: [1.2, 1.1, 0.96], glass: 1.5, ice: 420, low: [1.1, 0.3, 0.07], side: [0.9, 1.25, 1.5], high: [3, 2.6, 2], edge: -7 }),
    over: day({ power: 6.4, tone: 0xfff1da, over: 0xc6d4e2, under: 0x6a5c4c, fill: 0.5, env: 0.24, mist: 0x74838f, thick: 0.003, air: 0, dust: [0.55, 0.54, 0.52], belly: [0.02, 0.02, 0.02], gaze: [1.15, 1.1, 1.02], glass: 1.6, ice: 520, low: [0.3, 0.2, 0.12], side: [0.5, 0.62, 0.7], high: [1.4, 1.3, 1.1] }),
  };
  days.black = { ...days.gorgon, power: 0.7, fill: 0.4, glass: 0.3 };
  days.pale = { ...days.seraphina, power: 1.6, fill: 0.55, glass: 2.2, ice: 800, thick: 0.009 };
  const lamplit = { edge: 70, k: 0, glass: 1, ice: 420 },
    sunW = new T.Vector3(-60, 100, -92).applyAxisAngle(UP, -step),
    slope = hypot(sunW.x, sunW.z) / sunW.y,
    outW = new T.Vector3(sunW.x, 0, sunW.z).normalize(),
    alongW = new T.Vector3().crossVectors(UP, outW),
    dark = new T.Vector3(-outW.x, slope, -outW.z);
  function daylight(dt, t, quick) {
    const d = days[mien] ?? days.idle,
      // 第三形態的日光要像刀一樣劈進來，其餘慢慢換。
      k = quick ? 1 : 1 - exp(-dt * (mien === 'azrael' ? 1.5 : 0.7)),
      ease = (a, b) => a + (b - a) * k;
    for (const n of ['power', 'fill', 'env', 'thick']) pitDay[n] = ease(pitDay[n], d[n]);
    gaze.value.lerp(d.gaze, k);
    for (const n of ['tone', 'over', 'under', 'mist', 'dust', 'belly']) pitDay[n].lerp(d[n], k);
    pitDay.air[0] = ease(pitDay.air[0], d.air);
    if (pitDay.air[0] < 0.02) pitDay.air[0] = 0;
    for (const n in rims) rims[n].value.lerp(d[n], k);
    lamplit.ice = ease(lamplit.ice, d.ice);
    lights[0].w = lamplit.ice;
    glass.value = ease(glass.value, d.glass);
    // 斷口的影子從坑外掃進來，停在坑心附近，跟著風暴慢慢進退：亮的一半和暗的一半此消彼長。
    if (d.edge !== undefined) {
      if (!lamplit.k) lamplit.edge = quick ? d.edge : 58;
      lamplit.k = 1;
      lamplit.edge += (d.edge + 7 * sin(t * 0.09) - lamplit.edge) * (quick ? 1 : 1 - exp(-dt * 0.75));
    } else if (lamplit.k) {
      // 雲全散了，影子往外退出坑外。
      lamplit.edge -= dt * (quick ? 1e4 : 9 + abs(lamplit.edge));
      if (lamplit.edge < -110) lamplit.k = 0;
    }
    if (lamplit.k) eclipse(dark, lamplit.edge + outW.x * center[0] + outW.z * center[2] - slope * LEVEL, alongW);
    else eclipse(null);
  }

  // open 是出口的門開了多少，lines 是五條金屬線各有多亮，pit 是 crater.js 的進程，選單裡看時沒有。
  const show = (active, phase, open, p, egg, lines = null, pit = null) => {
    axis.visible = active;
    flushScars(renderer);
    if (!active) return eclipse(null);
    const t = performance.now() / 1000,
      dt = min(0.1, max(0, t - last));
    last = t;
    now.value = (now.value + dt) % 3600;
    since += dt;
    openDoor(+open);
    if (egg) shell ??= makeShell(root);
    if (shell) shell(egg);
    // 柱子在動的時候影子跟著重畫，一秒四次。
    if (place()) moving = 0.4;
    if ((moving > 0 || loose.length || (fallen.value > 0 && fallen.value < 1)) && since > 0.25) ((since = 0), scenery.revision++);
    moving = max(0, moving - dt);
    if (whole !== crater.cairn) {
      whole = crater.cairn;
      seraph.entomb(whole);
      scenery.revision++;
    }
    const { metal: lodeNow, wood, gilt = [] } = pit ?? {},
      over = phase === 0 && open > 0;
    // 金脈。
    const melted = lodeNow?.state === 'molten' ? min(1, lodeNow.t * 2.5) * (1 - smooth((lodeNow.t - pace.molten + 1.6) / 1.6)) : 0;
    heat.value += (melted - heat.value) * min(1, dt * 6);
    charge.value = lodeNow?.state === 'omen' ? 0.5 + 1.8 * (lodeNow.t / pace.omen) : max(0, charge.value - dt * 1.5);
    lights[1].w = heat.value * (300 + 40 * sin(t * 9));
    for (const o of lumps) {
      o.g.visible = gilt.some((n) => n.id === o.id);
      if (o.g.visible) o.g.position.y = heightAt(o.u, o.v);
    }
    // 引雷的前兆：三根碑之間跳電弧，越來越密。
    arcs -= dt;
    if (flash < 0.3 && lodeNow?.state === 'omen' && arcs <= 0) {
      arcs = 0.3 - 0.24 * (lodeNow.t / pace.omen);
      const [a, b] = [0, 1, 2].sort(() => Math.random() - 0.5).map((i) => lode.spires[i]),
        list = [];
      zigzag(list, [a.u, a.h, a.v], [b.u, b.h, b.v], 9, 0.09, 0);
      strike(list);
      flash = max(flash, 0.22);
    }
    flash = max(0, flash - dt * (flash > 0.3 ? 2.2 : 3));
    bolt.visible = flash > 0.05 && (flash < 0.3 || flash > 0.66 || sin(t * 90) > -0.4);
    // 打贏以後不再落雷，這盞燈改作光柱在門前照出來的那一圈暖光。
    const calm = sky.calm.value;
    lights[2].w = flash * flash * 9000 + 380 * calm;
    if (calm > 0.01) lampAt(2, 0, LEVEL + 11, -23);
    tints.value[2].setHex(0xbfd6ff).lerp(WARM, calm);
    // 冰崖。
    const crash = !wood || ['whole', 'cracked'].includes(wood.state) ? (crater.trunk ? 1 : 0) : wood.state === 'fall' ? smooth(wood.t / pace.split) * 0.12 : wood.state === 'flood' ? 0.12 + 0.88 * min(1, wood.t / 2) : 1,
      drop = !wood || ['whole', 'cracked'].includes(wood.state) ? (crater.trunk ? 1 : 0) : wood.state === 'fall' ? min(1, (wood.t / pace.split) ** 2.6) : 1;
    split.value = wood ? (wood.state === 'whole' ? 0 : min(1, split.value + dt * 1.2)) : 0;
    crumble(crash);
    tilt(drop);
    if (crown.visible !== drop < 0.98) ((crown.visible = drop < 0.98), scenery.revision++);
    if (drop > 0 && drop < 1) moving = 0.4;
    jets.forEach((m) => {
      const k = m.material.uniforms.k;
      k.value += ((['cracked', 'fall'].includes(wood?.state) ? 1 : 0) - k.value) * min(1, dt * 3);
      m.visible = k.value > 0.02;
    });
    pool.visible = crater.flood > 0;
    if (pool.visible) {
      pool.position.y = -1.75 + (ICE - 0.07 + 1.75) * smooth(crater.flood);
      pool.material.uniforms.full.value = crater.flood;
      const wet = field.wet.reduce((a, b) => a + (b > 0), 0);
      if (wet !== soaked) ((soaked = wet), damp());
    } else if (soaked > 0) ((soaked = 0), damp());
    lay();
    stepChunks(dt);
    if (!loose.length) chunks.count = 0;
    // 三個形態的底色：戈爾貢讓岩縫透出熔光，瑟拉菲娜讓白晶發冷，最終形態兩邊都亮。
    const want = [phase === 1 ? 1 : phase >= 3 ? 0.8 : 0, phase === 2 ? 1 : phase >= 3 ? 0.8 : 0];
    mood.value.x += (want[0] - mood.value.x) * min(1, dt * 0.9 + (pit ? 0 : 1));
    mood.value.y += (want[1] - mood.value.y) * min(1, dt * 0.9 + (pit ? 0 : 1));
    // 選單裡切換時直接到位，打鬥中慢慢變。
    const held = phase ? (egg ? (phase === 1 ? 'black' : 'pale') : [, 'gorgon', 'seraphina', 'azrael'][phase]) : over ? 'over' : 'idle';
    // 最後一擊到門開之間的兩三秒，風暴維持原狀，不會先縮回去。
    ebb = held === 'idle' && pit ? ebb + dt : 0;
    if (held !== 'idle') mien = held;
    else if (ebb > 4 || !pit) mien = 'idle';
    // 每打倒一個形態，巨劍脫落一層；全部打完，門閂抽上去。蛋殼先合起來，鏡頭抬頭以後箍才斷。
    const freed = over || (!!pit && crater.bar < Infinity),
      hoops = freed ? 3 : egg ? (phase === 1 ? 1 : 2) - (pit && egg.age < glance.snap ? 1 : 0) : min(2, max(0, phase - 1));
    // 剛走進來，或是已經打完、門早就開著，直接擺到位。
    const quick = !pit || form === null || (over && open >= 1 && form !== 'over');
    if (seraph.update(dt, t, { drop: hoops, over: freed, quick, cloud: 0.5 * sky.burst.value ** 2, form: phase })) moving = max(moving, 0.3);
    if (pit && mien === 'azrael' && phase === 3 && !egg) {
      if (form !== 'azrael') next = t + 1.5;
      if (t > next && lodeNow?.state === 'still') ((next = t + 15 + 9 * Math.random()), smite());
    }
    seraph.clear(root.worldToLocal(A.copy(p)));
    form = freed ? 'over' : mien;
    sky.update(dt, t, mien, { flash, quick: !pit, beat: egg ? max(0, sin(t * 3.4)) ** 6 : 0 });
    daylight(dt, t, !pit);
    lights[3].w = 16 + 60 * open + 210 * sky.calm.value;
    crests.forEach((m, i) => {
      flow.value[i] = lines ? lines[i] : phase ? 0.3 : 0.01;
      m.emissiveIntensity = lines ? 0.03 + 0.42 * lines[i] : phase ? 0.16 : 0.01;
    });
  };
  return Object.assign(show, { root: axis });
}
