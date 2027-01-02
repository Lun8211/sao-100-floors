// 北面大門前的畫面：六翼、箍成一把的巨劍、王座台，和坑心的劍塚。怎麼排、何時脫落看 seraph-plan.js。
// 劍全是同一種材質：平時只有刃口映著天光，雷打下來才沿著劍格、劍身和翼骨一路亮過去，一閃就過。
import { T, canvas, cos, group, random, sigils, sin, tau } from './kit.js';
import { center, step } from './layout.js';
import { TONES, column, pebble, rock } from './crater-rock.js';
import { SIZE, arm, cairn, field, columnAt, heightAt, plinth } from './crater-plan.js';
import { HUB, arms, draw, drawn, flight, landed, shed, spine, wings } from './seraph-plan.js';
import { STUFF, barbed, fair, great, hexa, limbs, mould, round, slab } from './smithy.js';

const { abs, exp, hypot, max, min, PI } = Math;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)),
  smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
const F = (x) => x.toFixed(4);

// ---- 刻紋 ----
// 四行古字，工匠刻在劍身中線上，嵌進舊金。字是照五行紋章拆出來的筆畫，讀不出意思。
const glyphs = () =>
  canvas(512, (c) => {
    const rand = random(4343);
    c.clearRect(0, 0, 512, 512);
    c.strokeStyle = c.fillStyle = '#fff';
    c.lineCap = 'square';
    for (let col = 0; col < 4; col++)
      for (let row = 0; row < 8; row++) {
        c.save();
        c.translate(64 + 128 * col, 32 + 64 * row);
        if ((row + col * 3) % 8 === 0) {
          c.scale(0.38, 0.38);
          c.fill(new Path2D(sigils[(col + row) % 5]), 'evenodd');
        } else {
          c.lineWidth = 5;
          const spot = () => [((rand() * 3) | 0) * 20 - 20, ((rand() * 3) | 0) * 17 - 17];
          c.beginPath();
          c.moveTo(0, -22);
          c.lineTo(0, 22);
          for (let k = 0; k < 4; k++) {
            const [x, y] = spot();
            c.moveTo(x, y);
            c.lineTo(rand() < 0.5 ? -x : x, rand() < 0.5 ? y : -y);
          }
          c.stroke();
        }
        c.restore();
      }
  });

export function createSeraph({ root, heap, settle, cube, wallB, wallQ, relic, now }) {
  const rand = random(7177),
    rr = (a, b) => a + (b - a) * rand(),
    pick = (l) => l[(rand() * l.length) | 0],
    // 雷走到哪裡、多亮、翼身透出多少、背後的雲亮了多少。
    surge = { value: new T.Vector4(0, 0, 0, 0) },
    M4 = new T.Matrix4(),
    X = new T.Vector3(),
    Y = new T.Vector3(),
    Z = new T.Vector3();

  // ---- 材質 ----
  const EAST = `vec2(${F(cos(step))},${F(sin(step))})`,
    HEART = `vec2(${F(center[0])},${F(center[2])})`;
  const blade = rock({
    grain: 'quartz',
    tile: 3.2,
    rough: 0.17,
    bump: 0.26,
    wear: 0.35,
    wearC: 0xffffff,
    crack: 0.12,
    glow: 0.12,
    glowC: 0xbfd2de,
    quill: true,
    uniforms: { now, surge, glyphT: { value: glyphs() } },
    pars: 'uniform float now;uniform vec4 surge;uniform sampler2D glyphT;',
    more: `{float part=vB.w,dk=vQ.z,body=step(part,.5),bone=step(2.5,part)*step(part,3.5),big=vQ.w*body,far=smoothstep(40.,95.,away);
float sm=M.b-.5,hone=smoothstep(.22,.62,A.b*.55+M.b*.45),keen=smoothstep(mix(.76,.62,far),.88,vK.y)*max(body,bone*.4)*mix(1.,.25+.75*hone,.5+.5*dk);
// 黑的是摺疊鍛打的鋼，一層一層的流水紋。
float fold=.5+.5*sin(vU.x*13.+A.b*24.+M.b*6.+1.7*sin(vU.y*1.3+vK.x*40.));
vec3 steel=mix(vec3(.026,.028,.034),vec3(.112,.118,.134),mix(fold,.45,bone*.75)*(.65+.35*M.b))*(.6+.8*M.b);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.77,.79),.5*body*(1.-dk));
diffuseColor.rgb=mix(diffuseColor.rgb,steel,dk);
float metal=mix(.38*body,.9,dk);roughnessFactor=mix(roughnessFactor,.34+.22*sm-.07*fold,dk);
totalEmissiveRadiance*=(1.-.96*dk)*mix(1.,.38,body);
// 每片羽正中一道血槽，槽底壓暗，兩邊的稜見光。
if(vQ.w<.5){float gr=abs(vB.x),run=body*smoothstep(.05,.09,vB.y)*smoothstep(.84,.70,vB.y);
float cut=1.-.66*run*smoothstep(.085,.05,gr),slope=mix(1.,.80+.34*smoothstep(-.03,.03,vB.x),body*smoothstep(.98,.8,vB.y));diffuseColor.rgb*=cut*slope;totalEmissiveRadiance*=cut*cut*slope;diffuseColor.rgb+=vec3(.10,.115,.13)*run*smoothstep(.03,.0,abs(gr-.10))*(.4+dk);}
// 每片羽上刻著斜斜的羽枝，遠了自己淡掉，不會閃。
float barb=body*(1.-vQ.w)*(1.-far)*(1.-keen);
if(barb>.01){float q=(vU.y-abs(vU.x)*1.8)*2.3,f=fract(q)-.5,sx=smoothstep(.02,.10,abs(vB.x));
normal=normalize(normal-bv*f*.42*barb*sx);diffuseColor.rgb*=1.-.55*barb*sx*smoothstep(.30,.5,abs(f));}
// 巨劍中線上的刻紋，嵌著磨舊的金。
float ink=0.;
if(big>.5){float gx=vB.x/.17+.5;if(gx>0.&&gx<1.&&vB.y>.075&&vB.y<.86){float gy=vU.y*.42+vK.x*7.;
ink=texture2D(glyphT,vec2((floor(vK.x*3.99)+gx)*.25,fract(-gy*.25)),-.4).a*(1.-.6*far)*smoothstep(.86,.70,vB.y);}
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.40,.27,.115)*(.45+.9*M.b),ink);metal=mix(metal,.95,ink);roughnessFactor=mix(roughnessFactor,.30,ink);}
// 翼骨是一節節扣住的甲片。
diffuseColor.rgb*=1.-bone*.45*(1.-smoothstep(.0,.5,vK.y+.5*M.b));
float br=step(.5,part)*step(part,1.5),hd=step(1.5,part)*step(part,2.5),fe=step(3.5,part),fit=max(br,max(hd,fe));
if(fit>.5){float rub=smoothstep(.62,.98,vK.y+sm*1.3),grime=smoothstep(.3,.75,A.b*.6+M.b*.4);
vec3 c=br>.5?mix(vec3(.034,.027,.020),vec3(.098,.068,.034),grime):hd>.5?vec3(.030,.022,.018)*(.5+M.b):mix(vec3(.022,.022,.024),vec3(.078,.074,.072),grime);
diffuseColor.rgb=mix(c,br>.5?vec3(.50,.36,.18):vec3(.36,.36,.37),rub*(hd>.5?.12:br>.5?.62:.75));metal=hd>.5?0.:.9;roughnessFactor=hd>.5?.82:mix(.55,.27,rub);totalEmissiveRadiance*=0.;keen=0.;}
// 刃口磨到見光。一道寒光每隔一陣從左翼掃到右翼。
diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.78,.83,.88),vec3(.58,.64,.72),dk),keen*.9);metal=mix(metal,.92,keen);roughnessFactor=mix(roughnessFactor,.13,keen);
float sw=dot(vW.xz-${HEART},${EAST})*.022+(vW.y-${F(HUB.y + 284 + 20)})*.011,sweep=exp(-pow((sw-(fract(now/11.)*4.6-2.3))*5.,2.));
totalEmissiveRadiance+=vec3(.50,.66,.82)*gaze*keen*(.05+.15*far+sweep*(1.1+.5*dk))+vec3(.20,.27,.35)*gaze*sweep*body*(1.-dk)*.35;
metalnessFactor=metal;
// 雷：前緣是一道白光，掃過以後刃口、刻紋和劍身的裂縫還亮著，很快退掉。白的一側透光，黑的一側只亮刃口。
float zap=surge.y+surge.z+surge.w;
if(zap>.004){float d=vQ.x+(vQ.w<.5?.16*max(vB.y,0.)*body:0.),head=exp(-pow((d-surge.x)*8.,2.))*surge.y,wake=smoothstep(surge.x+.03,surge.x-.10,d);
float fl=.55+.45*sin(now*61.+vK.x*90.),vein=smoothstep(.35,.8,max(M.a,A.a)),line=max(keen,max(ink*1.2,vein*mix(.42,.16,dk)*body));
vec3 arc=vec3(.50,.72,1.08);
totalEmissiveRadiance+=arc*(head*(mix(1.7,.22,dk)+5.*line)+wake*surge.y*fl*(line*3.4+.10)+wake*surge.z*(line*1.5+(1.-dk)*body*.24*(.4+A.b)))*(1.-.8*fit);
totalEmissiveRadiance+=vec3(.52,.62,.78)*surge.w*body*((1.-dk)*(.10+.32*fr)+keen*.55);}
}`,
  });

  // ---- 六翼 ----
  // 位置、朝向、尺寸換成一個矩陣。
  const pose = (at, dir, face, w, long) => {
    Y.set(...dir).normalize();
    Z.set(...face);
    X.crossVectors(Y, Z).normalize();
    Z.crossVectors(X, Y);
    M4.makeBasis(X.multiplyScalar(w), Y.multiplyScalar(long), Z.multiplyScalar(w * 0.2));
    return M4.setPosition(...at);
  };
  // 由前往後畫，又搶在冰崖和岩壁之前：被擋住的地方就不必算了。
  const ahead = (m, cull = true) => ((m.renderOrder = -1), (m.frustumCulled = cull), m);
  const forge = (geo, list, parent) => {
    const m = new T.InstancedMesh(geo, blade, list.length),
      tone = new T.Color(),
      q = new Float32Array(list.length * 4);
    list.forEach((o, i) => {
      m.setMatrixAt(i, pose(o.at, o.dir, o.face, o.w, o.long));
      m.setColorAt(i, tone.set(o.tone ?? 0xffffff));
      q.set([o.path, o.shade, +o.dark, +!!o.big], i * 4);
    });
    m.geometry = geo.clone();
    m.geometry.setAttribute('quill', new T.InstancedBufferAttribute(q, 4));
    // 劍會飛到各處，不能照原來的位置判斷看不看得到。
    ahead(settle(m), parent !== root);
    parent.add(m);
    return m;
  };
  const LIGHT = [0xd8dcdd, 0xe6e4dd, 0xc4ccd1, 0xd9d2c4],
    shapes = [fair(), barbed(-1)];
  // 雷先走劍首、劍格，再往下和往兩翼。遠近都從劍首量起，一是翼尖。
  const REACH = (t) => 0.2 + 0.8 * t;
  const flock = wings.map((w) => {
    const g = group(root);
    g.position.set(...w.at);
    g.rotation.set(0, w.yaw, w.roll);
    forge(shapes[+w.dark], [...w.quills].sort((a, b) => b.at[2] - a.at[2]).map((q) => ({ ...q, path: REACH(q.path), dark: w.dark, tone: pick(LIGHT) })), g);
    const line = Array.from({ length: 76 }, (_, i) => {
        const [x, y, z] = spine(i / 75);
        return [w.side * x * w.k, y * w.k, z * w.k + 0.7];
      }),
      bone = limbs(line, w.k, w.dark, w.side),
      { quill } = bone.attributes;
    for (let i = 0; i < quill.count; i++) quill.setX(i, REACH(quill.getX(i)));
    g.add(ahead(settle(new T.Mesh(bone, blade))));
    return { g, w };
  });

  // ---- 巨劍 ----
  // blades 是所有的劍：巨劍的二十三把、護手和劍首的扇形、插在各處的斷劍。home 決定跟著誰動。
  const blades = [[], [], [], []],
    put = (o) => (blades[o.kind].push(o), o);
  const lift = group(root),
    base = group(root);
  for (const a of arms) put({ ...a, big: true, path: 0.3, home: a.layer === 3 ? 'lift' : 'layer', tone: pick(LIGHT) });
  const [gy, gz] = [HUB.y + 36.6, HUB.v + 2.3];
  // 護手：左右各五把橫著收攏的劍，像一對小翼。
  for (const s of [-1, 1])
    for (const [a, l, w, y, z] of [[1.5, 18, 1.9, 0, 0.6], [1.75, 14.5, 1.6, -1.2, 0.1], [1.25, 14.5, 1.6, 1.3, 0.1], [2, 11, 1.4, -2.1, -0.5], [1, 11, 1.4, 2.4, -0.5]])
      put({ kind: 3, dark: s > 0, at: [s * 0.8, gy + y, gz + z], dir: [s * sin(a), cos(a), 0], face: [s * 0.14, 0, 1], w, long: l, big: true, path: 0.2, shade: rand(), home: 'lift', tone: pick(LIGHT) });
  // 劍首：一把扇子似的短劍。
  for (let i = 0; i < 11; i++) {
    const q = -1 + i / 5,
      a = q * 1.35;
    put({ kind: 3, dark: q > 0, at: [sin(a) * 0.7, gy + 14.4 + cos(a) * 0.6, gz - 0.2 - abs(q) * 0.4 + 0.14 * (i % 2)], dir: [sin(a), cos(a), 0], face: [0, 0, 1], w: 1, long: 8.2 - 3 * q * q, big: true, path: 0.02, shade: rand(), home: 'lift', tone: pick(LIGHT) });
  }
  // 劍格的護盤、五個空榫、背後的齒輪和五股絞成的握把，熔成一塊。
  {
    const m = mould(),
      iron = { stuff: STUFF.iron },
      up = (l, y) => l.map(([p, q]) => [p, q + y]),
      fan = (a, r, y = gy) => [sin(a) * r, y + cos(a) * r];
    m.plate(hexa(3.3, PI / 6), { deep: 1.3, bevel: 0.32, z: gz + 2.1, at: [0, gy], holes: [hexa(1.35, PI / 6)], ...iron });
    m.plate(hexa(2.55, PI / 6), { deep: 0.3, bevel: 0.12, z: gz + 2.45, at: [0, gy], holes: [hexa(1.7, PI / 6)] });
    m.plate(hexa(1.7, PI / 6), { deep: 0.2, bevel: 0.05, z: gz + 1.2, at: [0, gy], ...iron });
    m.ring(1.02, slab(0.13, 0.3, 0.05), { at: [0, gy, gz + 1.9], n: 30, stuff: 1, edge: () => 0.8 });
    // 五道爪把中間的空榫扣住。原來鑲著什麼，已經沒有人知道。
    for (let i = 0; i < 6; i++) m.plate([[-0.3, 1.0], [-0.2, 2.2], [0, 2.75], [0.2, 2.2], [0.3, 1.0], [0, 0.72]], { deep: 0.35, bevel: 0.1, z: gz + 2.7, at: [0, gy], turn: (i * tau) / 6, ...iron });
    const R = 8.6;
    for (let i = 0; i < 5; i++) {
      const a = (i * tau) / 5,
        gap = 0.15,
        arc = (r, n = 22) => Array.from({ length: n + 1 }, (_, k) => fan(a + gap + ((tau / 5 - 2 * gap) * k) / n, r, 0));
      m.plate([...arc(R + 0.42), ...arc(R - 0.42).reverse()], { deep: 0.42, bevel: 0.1, z: gz - 0.7, at: [0, gy], ...iron });
      m.plate([...arc(R + 0.09), ...arc(R - 0.09).reverse()], { deep: 0.12, bevel: 0.04, z: gz - 0.5, at: [0, gy] });
      const [x, y] = fan(a, R);
      m.plate(hexa(1.4), { deep: 0.6, bevel: 0.13, z: gz - 0.35, at: [x, y], turn: -a, holes: [hexa(0.8)] });
      m.plate(hexa(0.85), { deep: 0.1, bevel: 0, z: gz - 0.8, at: [x, y], turn: -a, ...iron });
      for (let k = 0; k < 3; k++) m.plate([[-0.24, 1.1], [-0.15, 2], [0, 2.45], [0.15, 2], [0.24, 1.1], [0, 0.7]], { deep: 0.24, bevel: 0.07, z: gz - 0.15, at: [x, y], turn: -a - (k * tau) / 3, ...iron });
      const mid = a + PI / 5;
      m.plate([[-1.3, 0], [-0.5, 0.5], [0, 2.1], [0.5, 0.5], [1.3, 0], [0, -0.45]], { deep: 0.26, bevel: 0.07, z: gz - 0.8, at: fan(mid, R + 0.35), turn: -mid, ...iron });
    }
    for (let k = 0; k < 80; k++) m.plate([[-0.1, 0], [-0.07, k % 8 ? -0.42 : -0.8], [0.07, k % 8 ? -0.42 : -0.8], [0.1, 0]], { deep: 0.2, bevel: 0, z: gz - 0.75, at: fan((k * tau) / 80, R - 0.44), turn: (-k * tau) / 80, ...iron });
    // 握把：五股絞在一起，上下各一道箍。
    for (let i = 0; i < 5; i++)
      m.sweep(
        Array.from({ length: 31 }, (_, k) => {
          const b = (i * tau) / 5 + k * 0.255;
          return [0.86 * cos(b), gy + 2.6 + k * 0.375, gz + 0.5 + 0.86 * sin(b)];
        }),
        round(0.44, 7),
        { up: [0, 1, 0.01], stuff: i % 2 ? STUFF.iron : STUFF.bronze, edge: (q) => (q % 2 ? 0.75 : 0.35) },
      );
    for (const y of [3, 8.4, 13.6]) m.ring(1.42, slab(0.2, 0.42, 0.07), { at: [0, gy + y, gz + 0.5], flat: true, n: 24, stuff: 1, edge: () => 0.8 });
    lift.add(ahead(settle(new T.Mesh(m.seal('dark'), blade))));
    // 銅箍：前面一整片，兩邊折進去扣住。中央一塊刻著紋章的扣板。
    const hoop = mould(),
      wide = 5.6;
    hoop.sweep([[-wide, 0, -2.2], [-wide, 0, 0.5], [-wide + 0.7, 0, 1.15], [0, 0, 1.45], [wide - 0.7, 0, 1.15], [wide, 0, 0.5], [wide, 0, -2.2]], slab(0.17, 0.52, 0.07), { up: [0, 1, 0], edge: () => 0.7, stuff: 1, size: () => [1, 1] });
    hoop.plate(hexa(1.25), { deep: 0.4, bevel: 0.14, z: 2.05, holes: [hexa(0.7)] });
    hoop.plate(hexa(0.68), { deep: 0.2, bevel: 0.1, z: 1.95, ...iron });
    for (const x of [-4.2, -2.7, 2.7, 4.2]) hoop.plate(hexa(0.3), { deep: 0.2, bevel: 0.09, z: 1.72, at: [x, 0], ...iron });
    base.hoop = hoop.seal('dark');
  }
  const hoops = [[10.6, 0.98], [16.4, 0.93], [22.6, 0.86]].map(([y, k], i) => {
    const m = ahead(settle(new T.Mesh(base.hoop, blade)));
    m.position.set(0, HUB.y + y, HUB.v + [3.1, 2.3, 1.5][i] - 0.35);
    m.scale.set(k, 1, 1);
    m.userData.rest = m.position.clone();
    return m;
  });

  // ---- 王座台 ----
  // 一叢六角柱托著王座，黑白各半。打贏以後整叢沉進地裡。
  {
    const list = [[], []],
      DU = SIZE * Math.sqrt(3),
      DV = SIZE * 1.5;
    for (let j = -5; j <= 6; j++)
      for (let i = -5; i <= 5; i++) {
        const x = (i + (j & 1) * 0.5) * DU,
          z = j * DV,
          v = plinth.v + z;
        if (hypot(x, z > 0 ? z : z * 0.75) > plinth.r - 0.35 || v < HUB.v - 0.9) continue;
        const flat = abs(x) < 3.5 && z < 4.4,
          fall = flat ? 0 : max(0, abs(x) - 3.2) * 1.5 + max(0, z - 4) * 2.4,
          y = plinth.top - fall + rr(-0.12, 0.12) - (flat ? 0.1 : rr(0, 0.9)),
          side = +(x + 0.5 * sin(z * 1.3) > 0);
        list[side].push([pick(side ? TONES.white : TONES.black), [x, y, v], [1, 1, 1], 0, rr(-0.012, 0.012), rr(-0.012, 0.012)]);
        // 台階上插著斷劍，越往外越密。
        if (!flat && rand() < 0.62) put({ ...stuck(x + rr(-0.3, 0.3), y, v + rr(-0.3, 0.3), rr(2.2, 5.2), 0.3), dark: rand() < 0.5, home: 'base' });
      }
    const geo = column(SIZE * 0.985, 13, 0.085);
    heap(geo, wallB, list[0], true, base);
    heap(geo, wallQ, list[1], true, base);
  }
  // 一把插在 (u, v) 的劍，露出 long 公尺，歪一點。
  function stuck(u, y, v, long, lean = 0.4) {
    const [a, b] = [rr(-lean, lean), rr(-lean, lean)],
      deep = long * rr(0.12, 0.34),
      d = [a, -1, b],
      n = hypot(...d),
      t = rand() * tau;
    return { kind: (rand() * 3) | 0, at: [u - (a / n) * (long - deep), y + (long - deep) / n, v - (b / n) * (long - deep)], dir: d, face: [sin(t), 0, cos(t)], w: long / 14, long, big: true, path: 0.6, shade: rand(), tone: pick(LIGHT) };
  }
  // 王座：左黑右白，扶手是倒插的短劍，椅背是一排劍。
  {
    const at = [0, plinth.top, HUB.v + 5.3],
      K = 1.12,
      halves = [mould(), mould()],
      trim = mould();
    for (const s of [-1, 1]) {
      const m = halves[+(s > 0)],
        raise = (list, x = 0, z = 0) => m.skin(list.map(([w, d, y, b = 0.13]) => slab(w, d, b).map(([a, c]) => [at[0] + K * (s * x + a), at[1] + K * y, at[2] + K * (c + z)])), { stuff: 0, edge: (k, i) => (i === 0 ? 0.3 : 0.9) });
      raise([[1.8, 1.8, -0.4], [1.8, 1.8, 0.42], [1.7, 1.7, 0.5]], 1.8);
      raise([[1.55, 1.5, 0.5], [1.55, 1.5, 0.88], [1.46, 1.42, 0.95]], 1.55);
      raise([[0.95, 1.1, 0.9], [0.88, 1.02, 1.9], [0.88, 1.02, 2.02], [1, 1.14, 2.1], [1, 1.14, 2.38], [0.9, 1.05, 2.48]], 0.97, -0.1);
      raise([[0.34, 1.25, 0.9], [0.3, 1.18, 3.3], [0.3, 1.18, 3.42], [0.44, 1.42, 3.55], [0.44, 1.42, 3.85], [0.32, 1.3, 4]], 2.35);
      raise([[1.05, 0.34, 2.3], [1, 0.3, 5.4], [0.8, 0.26, 6.2]], 1.05, -1.25);
      trim.plate([[-0.36, 3.2], [-0.27, 1.3], [0, 0.45], [0.27, 1.3], [0.36, 3.2], [0, 3.6]].map(([x, y]) => [x * K, y * K]), { deep: 0.18, bevel: 0.06, z: at[2] + 1.72 * K, at: [s * 2.35 * K, at[1]], stuff: STUFF.iron });
      trim.ring(0.3, slab(0.08, 0.12, 0.03), { at: [s * 2.35 * K, at[1] + 3.72 * K, at[2] + 1.62 * K], n: 14, stuff: 1, edge: () => 0.8 });
    }
    trim.plate(hexa(0.62), { deep: 0.2, bevel: 0.08, z: at[2] - 0.86 * K, at: [0, at[1] + 5.1 * K], holes: [hexa(0.34)] });
    for (const [i, m] of halves.entries()) heap(m.seal(), i ? wallQ : wallB, [[i ? 0xc2c2be : 0x2b2c31, [0, 0, 0], 1]], true, base);
    base.add(settle(new T.Mesh(trim.seal('dark'), blade)));
    for (let i = 0; i < 9; i++) {
      const q = (i - 4) / 4,
        l = 5.6 - 2.1 * q * q;
      put({ kind: 3, dark: q > 0, at: [q * 1.9, at[1] + 5.2, at[2] - 1.62 - 0.1 * (i % 2)], dir: [q * 0.42, 1, -0.06], face: [0, 0, 1], w: 0.62, long: l, big: true, path: 0.4, shade: rand(), home: 'base', tone: pick(LIGHT) });
    }
  }

  // ---- 坑心的劍塚和散落的劍 ----
  const tomb = group(root),
    rubble = group(root);
  {
    const list = [];
    for (const [r, y, h, n] of [[2.05, 0.08, 0.6, 9], [1.35, 0.46, 0.62, 7], [0.55, 0.8, 0.66, 4]])
      for (let q = 0; q < n; q++) {
        const a = (q / n) * tau + r;
        list.push([pick(TONES.stone), [sin(a) * r, y + rr(-0.05, 0.05), cos(a) * r], [(tau * r) / n + 0.14, h, 1.3], a, rr(-0.07, 0.07), rr(-0.07, 0.07)]);
      }
    heap(cube, relic, list, true, tomb);
    // 中間一把最高，外面兩圈往外斜，像一朵沒開完的花。
    put({ ...stuck(0, 1, 0, 7.4, 0.03), kind: 0, dark: true, home: 'tomb' });
    for (const [n, r, l, out] of [[5, 0.8, 5, 0.2], [8, 1.9, 3.6, 0.42]])
      for (let i = 0; i < n; i++) {
        const a = (i / n) * tau + r,
          o = stuck(0, 0, 0, l * rr(0.8, 1.15), 0.04),
          d = [-sin(a) * out, -1, -cos(a) * out],
          k = o.long * 0.8;
        put({ ...o, at: [sin(a) * r - d[0] * k, 0.5 + k / hypot(...d), cos(a) * r - d[2] * k], dir: d, face: [sin(a), 0, cos(a)], dark: i % 2 === 0, home: 'tomb' });
      }
    heap(
      cube,
      relic,
      Array.from({ length: 26 }, () => {
        const a = rand() * tau,
          r = rr(0.2, cairn.r + 0.2),
          q = rr(0.14, 0.42);
        return [pick(TONES.stone), [sin(a) * r, q * 0.12, cos(a) * r], [q * 1.7, q, q * 1.3], rand() * 6, rr(-0.5, 0.5), rr(-0.5, 0.5)];
      }),
      true,
      rubble,
    );
    // 碎了以後，斷劍散在四周。
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * tau + rr(-0.2, 0.2),
        r = rr(1, 3);
      put({ kind: i % 3, dark: i % 2 === 0, at: [sin(a) * r, 0.16, cos(a) * r], dir: [sin(a + 0.5), rr(-0.03, 0.02), cos(a + 0.5)], face: [0, 1, 0.1], w: 0.26, long: rr(1.8, 3.4), big: true, path: 0.6, shade: rand(), home: 'rubble', tone: pick(LIGHT) });
    }
    for (let k = 0, made = 0; k < 80 && made < 18; k++) {
      const a = rand() * tau,
        r = rr(11, 38),
        [u, v] = [sin(a) * r, -cos(a) * r];
      if (field.stand[columnAt(u, v)] > 0 || hypot(u, v - plinth.v) < plinth.r + 1) continue;
      made++;
      put({ ...stuck(u, heightAt(u, v), v, rr(1.2, 2.1), 0.45), dark: arm(u, v) < 0, home: 'field' });
    }
  }
  for (const list of blades) list.sort((a, b) => b.at[2] - a.at[2]);
  const packs = blades.map((list, kind) => ({ list, m: forge(great(kind), list, root) }));

  // ---- 動作 ----
  const loose = packs.flatMap((p) => p.list.map((o, i) => ({ ...p, o, i }))),
    GONE = new T.Matrix4().makeScale(0, 0, 0);
  const seen = {};
  function write(test, fn) {
    for (const { m, o, i } of loose) if (test(o)) (m.setMatrixAt(i, fn(o)), (m.instanceMatrix.needsUpdate = true));
  }
  const still = (o) => pose(o.at, o.dir, o.face, o.w, o.long);
  const lifted = (dy) => (o) => pose([o.at[0], o.at[1] + dy, o.at[2]], o.dir, o.face, o.w, o.long);
  // 每一層從銅箍響了幾秒，負的是還沒響。打贏以後過了幾秒。
  const since = [-1, -1, -1];
  let won = -1,
    opened = 0,
    jolt = 0,
    primed = false;
  const seraph = {
    surge: surge.value,
    // 雷打在劍首上。power 是多強。
    strike(power = 1) {
      surge.value.set(0, max(surge.value.y, power), max(surge.value.z, power * 0.9), surge.value.w);
      jolt = max(jolt, power * 0.6);
    },
    crown: [0, gy + 21, gz],
    // drop 是該脫落幾層，over 是打贏了沒有，quick 是直接擺到位，cloud 是背後的雲亮了多少。傳回東西有沒有在動。
    update(dt, t, { drop, over, quick, cloud, form }) {
      let moving = false;
      if (quick || !primed) {
        for (let i = 0; i < 3; i++) since[i] = i < drop ? 99 : -1;
        won = over ? 99 : -1;
      } else {
        for (let i = 0; i < 3; i++) {
          if (i >= drop) since[i] = -1;
          else if (since[i] < 0) ((since[i] = 0), (jolt = 1.4));
          else since[i] = min(99, since[i] + dt);
        }
        won = over ? (won < 0 ? 0 : min(99, won + dt)) : -1;
      }
      // 脫落的三層。
      since.forEach((s, layer) => {
        const key = 'layer' + layer,
          mark = s < 0 ? -1 : min(s, landed(5) + 0.1);
        if (seen[key] === mark) return;
        seen[key] = mark;
        moving = true;
        write((o) => o.home === 'layer' && o.layer === layer, (o) => {
          const f = flight(o, s);
          return pose(f.at, f.dir, f.face, o.w, o.long);
        });
        // 銅箍：先繃一下，再斷開往前翻落。
        const h = hoops[layer],
          p = h.userData.rest,
          k = max(0, s - shed.crack);
        h.visible = s < shed.crack + 1.5;
        h.position.set(p.x + (layer - 1) * 2.4 * k, p.y + (s > 0 ? 0.05 * sin(s * 90) * (k <= 0) : 0) + 3 * k - 13 * k * k, p.z + 9 * k);
        h.rotation.set(4.4 * k, 0, (layer - 1 || 0.7) * 1.7 * k);
      });
      // 打贏以後：王座台沉下去，門閂往上抽。
      const up = won < 0 ? 0 : drawn(won);
      if (seen.up !== up) {
        seen.up = up;
        moving = true;
        lift.position.y = draw.high * up;
        base.position.y = -draw.sink * up + (up > 0 && up < 1 ? 0.03 * sin(t * 47) : 0);
        base.visible = up < 1;
        write((o) => o.home === 'lift', lifted(draw.high * up));
        write((o) => o.home === 'base', up < 1 ? lifted(-draw.sink * up) : () => GONE);
      }
      // 第三形態張開，打贏以後停在張開的樣子。被雷打到、被銅箍震到，翼身會抖一下。
      const want = over ? 1 : form >= 3 ? 1 : form === 2 ? 0.35 : 0;
      opened = quick || !primed ? want : opened + (want - opened) * (1 - exp(-dt * 1.4));
      jolt = quick ? 0 : max(0, jolt - dt * 1.1);
      const shake = jolt * jolt * 0.012;
      flock.forEach(({ g, w }, i) => {
        g.rotation.z = w.roll + w.open * opened + shake * sin(t * 31 + i * 1.7) + 0.0016 * sin(t * 0.55 + i);
      });
      if (abs((seen.open ?? 9) - opened) > 0.02) ((seen.open = opened), (moving = true));
      primed = true;
      const s = surge.value;
      s.x += dt * 4.6;
      s.y = max(0, s.y - dt * (s.x < 1.1 ? 0.6 : 5));
      s.z *= exp(-dt * 2.7);
      if (s.z < 0.004) s.z = 0;
      s.w = cloud;
      return moving;
    },
    // 插在地上的劍，貼到鏡頭前面時先不畫，免得一根黑桿子橫過整個畫面。eye 是鏡頭在廳裡的位置。
    clear(eye) {
      for (const { m, o, i } of loose) {
        if (o.home !== 'field') continue;
        const shut = hypot(o.at[0] - eye.x, o.at[2] - eye.z) < 2.6 && eye.y < o.at[1] + 3;
        if (shut === !!o.shut) continue;
        o.shut = shut;
        m.setMatrixAt(i, shut ? GONE : still(o));
        m.instanceMatrix.needsUpdate = true;
      }
    },
    // 劍塚還在不在。
    entomb(whole) {
      tomb.visible = whole;
      rubble.visible = !whole;
      write((o) => o.home === 'tomb', whole ? still : () => GONE);
      write((o) => o.home === 'rubble', whole ? () => GONE : still);
    },
  };
  return seraph;
}
