// 五境各有一座遠遠就能認出方向的地標。都立在世界遠側，不圍場地，也不佔用平地。
import { T, Batch, random, sin, cos, pi, tau, mesh, metal, matte, round, leaf, ball, box, cone } from './kit.js';
import { stand } from './realm-plan.js';
import { drape, fork, occupy } from './footprint.js';
import { bronze } from './artisan.js';
import { clock } from './field-events.js';
import { tower } from './layout.js';
import { noise, underMoon } from './sky.js';
import { realmFloor } from './wild.js';
import { strata } from './frontier.js';
import { spreadRoots, limb } from './understory.js';
import { massif, peak, whitestone } from './whitestone.js';

// 放一塊會擋路的石頭。
function solid(b, i, geo, mat, color, ...at) {
  b.add(geo, mat, color, ...at);
  return occupy(i, geo, (x, r) => realmFloor(i, x, r), ...at);
}

// 地標比近景高大得多。霧只按部分距離計算，輪廓才不會整個被吞掉。
function clear(mat, key, thin, glow = '') {
  const base = mat.onBeforeCompile;
  mat.userData.layered = false;
  mat.customProgramCacheKey = () => 'beacon' + key;
  mat.onBeforeCompile = (s, r) => {
    base(s, r);
    s.uniforms.beat = clock;
    s.vertexShader = s.vertexShader.replace(
      '#include <fog_vertex>',
      `#include <fog_vertex>
 #ifdef USE_FOG
 vFogDepth*=${thin.toFixed(2)};
 #endif`,
    );
    s.fragmentShader =
      'uniform float beat;\n' +
      s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + glow);
  };
  return mat;
}
// 白石、水境岩脈、神木和天門的表皮最費時編譯，又要等地形算好才能搭。先備好表皮，開場就送去編譯。
const hides = {
  0: () => whitestone(),
  1: () => clear(strata(1, true), 'dyke', 0.8),
  2: () =>
    clear(
      strata(2, true),
      'elder',
      0.3,
      // 樹脈透出的微光沿樹身緩慢上升。
      `vec2 rise=vec2(strataPos.x*1.05+strataPos.z*.85,strataPos.y*.128);
 float sap=abs(.66*noise(rise)+.34*noise(rise*2.7+4.)-.5);
 totalEmissiveRadiance+=vec3(.42,1.25,.52)*(1.-smoothstep(.006,.05,sap))*(.42+.4*sin(strataPos.y*.21-beat*.9));`,
    ),
  4: () => clear(strata(4, true), 'arch', 0.42),
};
const tanned = new Map();
export function hide(i) {
  if (!tanned.has(i) && hides[i]) tanned.set(i, hides[i]());
  return tanned.get(i);
}
const lamp = new T.MeshBasicMaterial({ color: new T.Color(2.1, 1.35, 0.72) });
// 始終朝向鏡頭的直立面片，用於煙柱與水龍捲。
function column(parent, x, y, z, w, h, body, uniforms = {}) {
  const geo = new T.PlaneGeometry(1, 1, 1, 24);
  geo.translate(0, 0.5, 0);
  const m = mesh(
    parent,
    geo,
    underMoon({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: { t: clock, size: { value: new T.Vector2(w, h) }, ...uniforms },
      vertexShader: `varying vec2 v;uniform vec2 size;uniform float t;
 void main(){
 v=uv;
 vec3 c=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;
 vec2 to=normalize(cameraPosition.xz-c.xz);
 vec3 p=c+vec3(to.y,0.,-to.x)*position.x*size.x+vec3(0.,position.y*size.y,0.);
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,
      fragmentShader: `varying vec2 v;uniform float t;
 ${noise}
 float soft(vec2 q){return .54*noise(q)+.27*noise(q*2.09+3.1)+.16*noise(q*4.31+7.7);}
 void main(){${body}}`,
    }),
    x,
    y,
    z,
  );
  m.frustumCulled = false;
  return m;
}
// 金：裂開的白石大山，和橫跨礦谷的鉚接高架。
function whitePeak(root) {
  const b = new Batch(),
    rng = random(4301),
    ore = hide(0),
    x0 = peak.x,
    r0 = tower + peak.r,
    ground = (dx, dr) => realmFloor(0, x0 + dx, r0 + dr);
  massif((geo, color, dx, dr, y, wide, ...rest) => {
    const at = [x0 + dx, y, -(r0 + dr), wide, ...rest];
    if (wide < 14) return solid(b, 0, geo, ore, color, ...at);
    b.add(geo, ore, color, ...at);
    drape(0, geo, (x, r) => realmFloor(0, x, r), 12, ...at);
  }, ground);
  // 礦車高架：兩端插進谷壁，谷底只落細腳架，人可以從下面穿過。
  const r = tower + 98,
    deck = realmFloor(0, 0, r) + 27,
    steel = 0x5d4638,
    rust = 0x8d5a37;
  for (let k = -11; k <= 11; k++) {
    const x = k * 7.4,
      floor = realmFloor(0, x, r);
    if (k % 2 === 0 && floor < deck - 3)
      for (const s of [-1, 1]) {
        b.beam(metal, steel, [x, floor - 1, -r + s * 4.4], [x, deck, -r + s * 1.7], 0.62);
        stand(0, x, r - s * 4.25, 0.42, deck);
        for (let y = floor + 6; y < deck - 2; y += 7) {
          const w = T.MathUtils.lerp(4.4, 1.7, (y - floor) / (deck - floor));
          b.beam(metal, rust, [x, y, -r - w], [x, Math.min(deck, y + 6), -r + w * 0.8], 0.24);
        }
      }
    if (k === 11) continue;
    for (const s of [-1, 1]) {
      b.beam(metal, steel, [x, deck, -r + s * 1.7], [x + 7.4, deck, -r + s * 1.7], 0.52);
      b.beam(metal, steel, [x, deck - 4, -r + s * 1.7], [x + 7.4, deck - 4, -r + s * 1.7], 0.4);
      b.beam(metal, rust, [x, deck - 4, -r + s * 1.7], [x + 3.7, deck, -r + s * 1.7], 0.26);
      b.beam(metal, rust, [x + 3.7, deck, -r + s * 1.7], [x + 7.4, deck - 4, -r + s * 1.7], 0.26);
      b.beam(metal, 0xa8917a, [x, deck + 0.52, -r + s * 0.72], [x + 7.4, deck + 0.52, -r + s * 0.72], 0.13);
      for (let n = 0; n < 4; n++)
        b.add(ball, bronze, 0xb98a56, x + n * 1.85, deck, -r + s * 1.99, 0.13, 0.13, 0.1);
    }
    for (let n = 0; n < 6; n++)
      b.b(matte, 0x4c3626, x + n * 1.23, deck + 0.34, -r, 0.34, 0.2, 3.1);
  }
  for (const x of [-31, -26.6, -22.2]) {
    b.b(metal, 0x6d4a35, x, deck + 1.72, -r, 3.4, 1.5, 1.9);
    b.b(metal, 0x4a382f, x, deck + 2.5, -r, 3.7, 0.18, 2.2);
    for (let n = 0; n < 9; n++)
      b.add(leaf, ore, 0xffffff, x + rng() * 2.6 - 1.3, deck + 2.6, -r + rng() * 1.3 - 0.65, 0.6, 0.45, 0.5, n);
    for (const s of [-1, 1])
      for (const q of [-1, 1])
        b.add(round, metal, 0x3a302c, x + q * 1.05, deck + 0.86, -r + s * 0.72, 0.36, 0.14, 0.36, 0, pi / 2);
  }
  b.finish(root, false);
}
// 水：殘破的鏡堤一路伸向遠海，盡頭是兩道緩慢扭動的水龍捲。
function waterspouts(root) {
  const body = `
 float h=v.y;
 float sway=.13*sin(h*4.2-t*.33)+.05*sin(h*11.+t*.7);
 float wide=.05+.4*pow(h,2.6)+.14*exp(-h*30.);
 float d=(v.x-.5-sway*h)/wide;
 if(abs(d)>1.7||(abs(d)>1.&&h>.2)||h>.995)discard;
 float shell=1.-smoothstep(.55,1.,abs(d));
 float twist=soft(vec2(d*1.7+t*1.1,h*13.-t*.8+d*2.));
 float a=shell*(.42+.6*twist)*(1.-smoothstep(.74,1.,h));
 float foam=exp(-h*34.)*smoothstep(1.7,.2,abs(d))*(.5+.8*noise(vec2(d*6.+t*2.,h*70.-t*3.)));
 vec3 c=mix(vec3(.10,.17,.25),vec3(.60,.74,.82),clamp(.5-.42*d+.4*(twist-.5),0.,1.));
 gl_FragColor=vec4(mix(c,vec3(.95,.99,1.),clamp(foam,0.,1.)),clamp(a*1.05+foam,0.,.95));`;
  column(root, -337, -2.4, -(tower + 184), 150, 196, body);
  column(root, -292, -2.4, -(tower + 268), 118, 214, body);
  const b = new Batch(),
    rng = random(4302),
    granite = hide(1);
  const from = new T.Vector2(-70, 34),
    dir = new T.Vector2(-1, -0.2).normalize(),
    turn = Math.atan2(-dir.y, dir.x),
    side = new T.Vector2(-dir.y, dir.x),
    pitch = 15;
  // 沿堤的局部座標：前進 a，橫向 c。
  const put = (geo, mat, color, a, c, y, w, h, d, lean = 0) =>
    b.add(geo, mat, color, from.x + dir.x * a + side.x * c, y, -tower + from.y + dir.y * a + side.y * c, w, h, d, turn, 0, lean);
  const half = new T.TorusGeometry(1, 0.19, 5, 14, pi);
  half.scale(1, 1, 6.4);
  for (let k = 0; k < 17; k++) {
    const a = k * pitch,
      gone = k === 4 || k === 9 || k === 10 || k === 15;
    put(box, granite, 0x9fa8a6, a, 0, 1.4, 3.4, 9.2, 7.6, 0.02 * (rng() - 0.5));
    put(box, granite, 0x87928f, a, 0, -1.5, 4.7, 1.9, 9);
    for (const c of [-1, 1]) put(box, granite, 0xb3bab4, a, c * 3.55, 8.1, 1.15, 3.1 + rng(), 1.15, 0.06 * (rng() - 0.5));
    if (k % 3 === 0)
      for (const c of [-1, 1]) {
        put(ball, lamp, 0xffc873, a, c * 3.55, 10.5, 0.52, 0.62, 0.52);
        put(cone, bronze, 0x7d5c3f, a, c * 3.55, 11.35, 0.86, 0.6, 0.86);
      }
    if (gone) {
      // 斷口只剩半截橋面斜插水中。
      put(box, granite, 0x8d9894, a + 5.2, 0, 1.2, 9, 0.9, 6.6, -0.62);
      continue;
    }
    put(half, granite, 0x98a29f, a + pitch / 2, 0, 0.1, 5.6, 5.2, 3.1);
    put(box, granite, 0xa9b1ab, a + pitch / 2, 0, 6.2, pitch, 0.86, 7.3);
    for (const c of [-1, 1]) put(box, granite, 0xbac0ba, a + pitch / 2, c * 3.55, 7.15, pitch - 1, 0.86, 0.6);
  }
  b.finish(root, false);
}
// 木：一棵撐開林冠的神木，發光菌沿樹身盤旋而上。
function elderTree(root) {
  const b = new Batch(),
    rng = random(4303),
    bark = hide(2);
  const x = 1.5,
    r = tower + 47,
    y = realmFloor(2, x, r),
    h = 104,
    wide = 9.6;
  const g = new T.CylinderGeometry(0.62, 1, 1, 56, 34),
    p = g.attributes.position;
  const girth = (a, t) =>
    (1 + 0.1 * sin(a * 7 + t * 5) + 0.06 * cos(a * 11 - t * 7) + 0.85 * (1 - t) ** 9) * (1 - 0.38 * t);
  for (let k = 0; k < p.count; k++) {
    const t = p.getY(k) + 0.5,
      a = Math.atan2(p.getX(k), p.getZ(k)),
      s = Math.hypot(p.getX(k), p.getZ(k)) > 0.01 ? girth(a, t) : 0;
    p.setXYZ(k, s * sin(a) + 0.16 * sin(t * 3.4), t, s * cos(a));
  }
  g.computeVertexNormals();
  solid(b, 2, g, bark, 0x8d6242, x, y - 2, -r, wide, h, wide);
  spreadRoots(b, bark, x, y - 0.4, -r, 5.6, 5, (geo, ...at) => occupy(2, geo, y, ...at));
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4,
      t = 0.3 + k * 0.045,
      from = [x + sin(a) * wide * 0.7, y + h * t, -r + cos(a) * wide * 0.7],
      to = [x + sin(a) * 31, y + h * t + 13, -r + cos(a) * 31];
    limb(b, bark, 0x6f4d35, from, to, 2.3);
  }
  const shelf = new T.SphereGeometry(1, 12, 6),
    shine = clear(
      new T.MeshStandardMaterial({ roughness: 0.6 }),
      'fungus',
      0.2,
      'totalEmissiveRadiance+=diffuseColor.rgb*(1.15+.35*sin(beat*.8+vViewPosition.z*.7));',
    );
  for (let k = 0; k < 92; k++) {
    const t = 0.02 + (k / 92) * 0.52,
      a = k * 0.27 + 0.16 * rng(),
      d = wide * girth(a, t) * 1.01,
      s = 0.6 + rng() * 1.3;
    b.add(
      shelf,
      shine,
      [0x8dffd0, 0xffe08a, 0x6fe6ff][k % 3],
      x + wide * 0.16 * sin(t * 3.4) + sin(a) * d,
      y - 2 + h * t,
      -r + cos(a) * d,
      s,
      s * 0.22,
      s * 0.8,
      a,
    );
  }
  b.finish(root, false);
}
// 火：遠側的活火山。岩漿順溝流下，煙柱從火口升起。
function volcano(root) {
  const x = -46,
    r = tower + 720,
    h = 158,
    wide = 270;
  const g = new T.CylinderGeometry(1, 1, 1, 144, 60, true),
    p = g.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const t = p.getY(k) + 0.5,
      a = Math.atan2(p.getX(k), p.getZ(k));
    const gully = Math.abs(sin(a * 9 + 1.7 * sin(a * 3 + t * 2))) * 0.055 + 0.03 * sin(a * 23 + t * 9);
    const rad = (0.13 + 0.87 * (1 - t) ** 1.75) * (1 + gully * (1.3 - t)),
      rim = t > 0.96 ? 0.03 * sin(a * 5 + 1) + 0.02 * sin(a * 13) : 0;
    p.setXYZ(k, rad * sin(a), t + rim, rad * cos(a));
  }
  g.computeVertexNormals();
  const cone = mesh(
    root,
    g,
    new T.ShaderMaterial({
      uniforms: { t: clock },
      vertexShader: `varying vec3 q,n;varying float far;
 void main(){q=position;n=normalize(mat3(modelMatrix)*(normal/vec3(${wide}.,${h}.,${wide}.)));vec4 w=modelMatrix*vec4(position,1.);far=distance(w.xyz,cameraPosition);gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `varying vec3 q,n;varying float far;uniform float t;
 ${noise}
 void main(){
 float a=atan(q.x,q.z),h=q.y;
 float rough=fbm(vec2(a*21.,h*17.)),fine=fbm(vec2(a*90.,h*60.)+rough*2.);
 vec3 c=mix(vec3(.05,.028,.027),vec3(.235,.118,.086),rough*.75+fine*.35);
 c*=.5+.75*clamp(dot(normalize(n),normalize(vec3(.35,.72,.6)))*.5+.5,0.,1.);
 // 岩漿河越往下越散，表面結殼後只在裂口透光。
 float bend=a+.13*sin(h*9.+a*4.)+.1*(rough-.5);
 float lane=abs(fract(bend*1.115+.19)-.5);
 float width=.028+.075*(1.-h)*noise(vec2(a*4.,h*3.+3.));
 float river=(1.-smoothstep(width*.35,width,lane))*smoothstep(.07,.3,h);
 float crust=river>0.?fbm(vec2(a*42.,h*30.+t*.05)):0.;
 float heat=river*(.35+.9*smoothstep(.3,.62,crust));
 heat+=smoothstep(.93,1.01,h)*(.7+.5*fine);
 float veins=(1.-smoothstep(.0,.035,abs(fine-.5)))*.24*smoothstep(.4,.95,h);
 c+=vec3(2.5,.52,.06)*(heat+veins)*(.88+.12*sin(t*.9+h*12.));
 c+=vec3(1.1,.75,.24)*smoothstep(.8,1.25,heat);
 float air=1.-exp(-far*.00105);
 c=mix(c,vec3(.36,.115,.066),air*.86*(1.-.55*min(heat,1.)));
 gl_FragColor=vec4(c,1.);
 }`,
    }),
    x,
    -9,
    -r,
  );
  cone.scale.set(wide, h, wide);
  stand(3, x, r, wide * 0.9, h);
  column(
    root,
    x,
    h - 24,
    -r,
    300,
    300,
    `
 float h=v.y;
 float lean=.2*h*h+.03*sin(h*7.-t*.2);
 float wide=.075+.33*pow(h,.8);
 float d=(v.x-.42-lean)/wide;
 if(abs(d)>1.39)discard;
 vec2 q=vec2(d*1.4,h*4.6/(.45+h)-t*.085);
 float n=soft(q*2.1+noise(q*1.3+t*.02)*1.5);
 float body=smoothstep(1.05,.3,abs(d)+.75*(n-.45));
 if(abs(d)+.75*(n-.45)>1.05)discard;
 float light=soft(q*2.1+vec2(.22,.16));
 vec3 c=mix(vec3(.075,.052,.056),vec3(.36,.235,.21),clamp(.5+2.3*(n-light)+.35*n,0.,1.));
 c+=vec3(1.9,.42,.05)*exp(-h*8.5)*(.35+n);
 c+=vec3(.5,.1,.02)*exp(-h*2.6)*smoothstep(.5,.75,n);
 float strike=fract(t*.071);
 float flash=exp(-strike*26.)*(.6+.4*sin(strike*190.));
 c+=vec3(.95,.62,.72)*flash*exp(-9.*length(vec2(d*.42,h-.3-.2*hash(vec2(floor(t*.071),3.)))))*smoothstep(.35,.62,n);
 gl_FragColor=vec4(c,body*.93*smoothstep(0.,.035,h)*(1.-smoothstep(.62,1.,h)));`,
  );
}
// 土：風沙啃出的層岩天門。
function skyArch(root) {
  const clay = hide(4),
    b = new Batch(),
    rng = random(4305);
  const r = tower + 236,
    x0 = 6,
    left = realmFloor(4, x0 - 58, r),
    right = realmFloor(4, x0 + 60, r);
  const path = new T.CatmullRomCurve3(
    [
      [-66, left - 14, 4],
      [-59, left + 14, 2],
      [-45, left + 40, 0],
      [-18, left + 57, -2],
      [14, left + 59, -1],
      [40, left + 47, 1],
      [55, right + 18, 3],
      [62, right - 14, 5],
    ].map(([x, y, z]) => new T.Vector3(x0 + x, y, -r + z)),
  );
  const g = new T.TubeGeometry(path, 120, 1, 40, false),
    p = g.attributes.position,
    uv = g.attributes.uv,
    c = new T.Vector3(),
    v = new T.Vector3();
  for (let k = 0; k < p.count; k++) {
    const f = uv.getX(k);
    path.getPointAt(f, c);
    v.fromBufferAttribute(p, k).sub(c);
    const y = c.y + v.y * 12,
      a = uv.getY(k) * tau;
    // 硬岩層凸出、軟岩層凹入，按高度分層。
    const ledge = 0.1 * Math.sign(sin(y * 0.62)) * Math.abs(sin(y * 0.62)) ** 0.45 + 0.05 * sin(y * 1.9);
    const body = 9.2 + 11 * (2 * f - 1) ** 4 + 1.5 * sin(f * 21) + 1.1 * sin(a * 3 + f * 13);
    v.multiplyScalar(body * (1 + ledge + 0.05 * sin(a * 7 + f * 40)));
    p.setXYZ(k, c.x + v.x, c.y + v.y * 0.9, c.z + v.z);
  }
  const rough = g.toNonIndexed();
  rough.computeVertexNormals();
  b.add(rough, clay, 0xc47a48, 0, 0, 0, 1, 1, 1);
  // 兩腳各算各的，中間走得過去。
  for (const [s, y] of [[-1, left], [1, right]]) fork(4, rough, y, (x) => (x < x0 ? -1 : 1) === s, false, 0, 0, 0, 1, 1, 1);
  // 崩落的岩板散在門腳。
  for (let k = 0; k < 64; k++) {
    const s = k % 2 ? 1 : -1,
      x = x0 + s * (44 + rng() * 34),
      z = r - 22 + rng() * 34,
      w = 1.2 + rng() ** 2 * 6;
    solid(
      b,
      4,
      ball,
      clay,
      [0xd6874c, 0x995532, 0xb15d32][k % 3],
      x,
      realmFloor(4, x, z) + w * 0.12,
      -z,
      w,
      w * 0.34,
      w * 0.8,
      rng() * 6,
      rng() * 0.3,
      rng() * 0.3,
    );
  }
  b.finish(root, false);
}
export function beacon(root, i) {
  [whitePeak, waterspouts, elderTree, volcano, skyArch][i](root);
}
