import * as T from '../floor-041/three.module.min.js';
import { random } from './chance.js';
import { markMoving } from './temporal.js';

// 廣場小動物的關節與習性。造型沿用原本的四種模型，只在顯示卡上轉動腿、頸、尾和翅膀。
// 步幅由實際走過的距離推動，腳掌落地時不滑動。所有動作只看時間和附近的人與動物，不影響玩法。
const { sin, cos, abs, min, max, PI: pi, hypot, atan2, floor } = Math,
  tau = pi * 2;
const clamp = (v, a, b) => min(b, max(a, v)),
  ease = (a, b, v) => {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

// 專用圖層。鏡頭不動時，只重畫這一層。
export const LAYER = 5;
const FAR = 18,
  SIGHT = 95;

// ---------------------------------------------------------------------------
// 關節。數字取自各模型自己的骨點，單位為公尺，模型面向 +Z。
// ---------------------------------------------------------------------------
const vec2 = (x, y) => new T.Vector2(x, y);
const bodies = {
  shibaDog: {
    front: vec2(0.292, 0.128),
    hind: vec2(0.288, -0.124),
    knee: vec2(0.165, 0.135),
    kneeZ: vec2(0.118, -0.165),
    neck: vec2(0.352, 0.135),
    root: vec2(0.345, -0.18),
    spine: vec2(0.27, -0.13),
    rig(x, y, z) {
      const leg = ease(0.285, 0.21, y) * ease(0.03, 0.055, abs(x) + max(0, 0.2 - y)) * ease(0.11, 0.07, abs(z - (z > -0.005 ? 0.128 : -0.13)));
      return [
        (z > -0.005 ? 0 : 2) + (x > 0 ? 0 : 1),
        z > 0.205 && y > 0.3 ? 0 : leg,
        ease(0, 0.085, (y - 0.345) * 0.75 + (z - 0.105) * 0.66),
        clamp((-0.186 - z) / 0.2, 0, 1) * ease(0.3, 0.34, y),
      ];
    },
  },
  tabbyCat: {
    front: vec2(0.198, 0.088),
    hind: vec2(0.194, -0.096),
    knee: vec2(0.108, 0.09),
    kneeZ: vec2(0.08, -0.122),
    neck: vec2(0.215, 0.098),
    root: vec2(0.228, -0.145),
    spine: vec2(0.185, -0.1),
    rig(x, y, z) {
      const leg = ease(0.192, 0.138, y) * ease(0.018, 0.034, abs(x) + max(0, 0.13 - y)) * ease(0.075, 0.046, abs(z - (z > -0.005 ? 0.09 : -0.106)));
      return [
        (z > -0.005 ? 0 : 2) + (x > 0 ? 0 : 1),
        z > 0.14 && y > 0.2 ? 0 : leg,
        ease(0, 0.06, (y - 0.212) * 0.72 + (z - 0.074) * 0.69),
        clamp((-0.148 - z) / 0.27, 0, 1) * ease(0.17, 0.2, y),
      ];
    },
  },
  // 松鼠平時直坐，兩隻前爪捧著橡實。只有後腳掌當作腿。
  redSquirrel: {
    front: vec2(0.14, 0.03),
    hind: vec2(0.026, -0.002),
    knee: vec2(-1, -1),
    kneeZ: vec2(0, 0),
    neck: vec2(0.165, 0.03),
    root: vec2(0.03, -0.034),
    spine: vec2(0.03, -0.004),
    rig(x, y, z, name) {
      const plume = /tail/.test(name);
      return [
        x > 0 ? 2 : 3,
        plume ? 0 : ease(0.03, 0.018, y) * ease(0.02, 0.03, abs(x)),
        plume ? 0 : ease(0.155, 0.188, y),
        plume ? 1 : 0,
      ];
    },
  },
  cityPigeon: {
    front: vec2(0.074, 0.004),
    hind: vec2(0.074, 0.004),
    knee: vec2(0.034, 0.034),
    kneeZ: vec2(-0.003, -0.003),
    neck: vec2(0.158, 0.045),
    root: vec2(0.156, 0.05),
    spine: vec2(0.1, 0),
    rig(x, y, z, name, box) {
      // 覆羽和飛羽各自成件，都在背側這個高度。尾羽較低。
      const wing = box.min.y > 0.1 && box.max.y < 0.2;
      return [
        x > 0 ? 0 : 1,
        wing ? 0 : ease(0.082, 0.064, y),
        wing ? 0 : ease(0.158, 0.2, y) * ease(0, 0.03, z),
        wing ? 1 : 0,
      ];
    },
  },
};
const joints = `
attribute vec4 rig,poseA,poseB,poseC,poseD;
uniform vec2 front,hind,knee,kneeZ,neck,root,spine;
uniform float winged;
void turn(inout vec2 p,inout vec2 n,vec2 pivot,float a){
  float c=cos(a),s=sin(a);
  p-=pivot;
  p=pivot+vec2(p.x*c+p.y*s,p.y*c-p.x*s);
  n=vec2(n.x*c+n.y*s,n.y*c-n.x*s);
}
void swivel(inout vec2 p,inout vec2 n,float pivot,float a){
  float c=cos(a),s=sin(a);
  p.y-=pivot;
  p=vec2(p.x*c+p.y*s,p.y*c-p.x*s);
  p.y+=pivot;
  n=vec2(n.x*c+n.y*s,n.y*c-n.x*s);
}
void critter(inout vec3 p,inout vec3 n){
  if(rig.y>0.){
    vec4 which=vec4(equal(floor(rig.xxxx+.5),vec4(0.,1.,2.,3.)));
    float fore=which.x+which.y,bend=dot(poseB,which);
    float height=mix(knee.y,knee.x,fore),depth=mix(kneeZ.y,kneeZ.x,fore);
    turn(p.yz,n.yz,vec2(height,depth),-bend*rig.y*smoothstep(.022,-.022,p.y-height));
    turn(p.yz,n.yz,mix(hind,front,fore),dot(poseA,which)*rig.y);
  }
  if(rig.w>0.&&winged<.5){
    turn(p.yz,n.yz,root,poseD.z*rig.w);
    swivel(p.xz,n.xz,root.y,poseC.w*rig.w);
  }
  if(rig.w>0.&&winged>.5&&poseD.z>0.){
    // 翅膀由貼身摺疊，向外攤平再拍動。
    float s=p.x>0.?1.:-1.;
    vec3 q=vec3(s*(root.y-p.z)*1.75,(abs(p.x)-.045)*.7,-(p.y-root.x)*1.5);
    vec3 m=vec3(-s*n.z,s*n.x,-n.y);
    float a=poseC.w*(.75+1.1*min(1.,abs(q.x)*3.)),c=cos(a),d=sin(a);
    q=vec3(q.x*c-s*q.y*d,q.y*c+abs(q.x)*d,q.z);
    m=vec3(m.x*c-s*m.y*d,m.y*c+s*m.x*d,m.z);
    p=mix(p,vec3(s*.03+q.x,root.x+q.y,root.y-.01+q.z),poseD.z);
    n=normalize(mix(n,m,poseD.z));
  }
  if(rig.z>0.){
    swivel(p.xz,n.xz,neck.y,poseC.y*rig.z);
    turn(p.yz,n.yz,neck,poseC.x*rig.z);
    p.z+=poseC.z*rig.z;
  }
  turn(p.yz,n.yz,spine,poseD.x);
  p.y=max(.002,p.y-poseD.y);
}`;
function limber(mat, joint) {
  const base = mat.onBeforeCompile,
    key = mat.customProgramCacheKey.call(mat);
  mat.onBeforeCompile = (s, renderer) => {
    base.call(mat, s, renderer);
    markMoving(s);
    Object.assign(s.uniforms, joint);
    s.vertexShader = s.vertexShader
      .replace('void main() {', joints + '\nvoid main() {\nvec3 posed=position,facing=normal;\ncritter(posed,facing);')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=facing;')
      .replace('#include <begin_vertex>', 'vec3 transformed=posed;');
  };
  mat.customProgramCacheKey = () => key + 'floor43-limber';
  return mat;
}

// 影子。把同一個姿勢沿陽光壓到地面。城內的陰影圖不必為了幾隻動物每幀重畫。
// 每個像素的深度由地平面直接算出，身體各部位重疊時只會暗一次。原本就在陰影裡的地方不再加深。
const sunlight = { value: new T.Vector3(0, 1, 0) },
  frameSize = { value: new T.Vector2() };
// 雙面的透明材質預設會正反各畫一遍，還每幀重新配對著色器。這裡用不到，只畫一遍。
function silhouette(joint) {
  const m = new T.ShadowMaterial({ color: 0x17161f, opacity: 0.62, transparent: true, depthWrite: true, depthFunc: T.LessDepth, side: T.DoubleSide, forceSinglePass: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, joint, { sunlight, frameSize });
    s.vertexShader = s.vertexShader
      .replace(
        'void main() {',
        joints +
          `
attribute float level;
uniform vec3 sunlight;
flat varying float flatY;
void main() {
vec3 posed=position,facing=normal;
critter(posed,facing);`,
      )
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,1.,0.);')
      .replace('#include <begin_vertex>', 'vec3 transformed=posed;')
      .replace(
        '#include <project_vertex>',
        `vec4 worldPosition=modelMatrix*instanceMatrix*vec4(transformed,1.);
flatY=level+.0055;
worldPosition.xyz-=sunlight*(worldPosition.y-flatY)/max(.26,sunlight.y);
worldPosition.y=flatY;
vec4 mvPosition=viewMatrix*worldPosition;
gl_Position=projectionMatrix*mvPosition;`,
      )
      .replace('#include <worldpos_vertex>', '// 取樣點往太陽挪一點，免得地面自己的陰影混進來。\nworldPosition.xyz+=sunlight*.14;');
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'uniform highp mat4 projectionMatrix;\nuniform vec2 frameSize;\nflat varying float flatY;\nvoid main() {')
      .replace('( 1.0 - getShadowMask() )', 'getShadowMask()')
      .replace(
        /\}\s*$/,
        `  vec2 at=gl_FragCoord.xy/frameSize*2.-1.;
  vec3 ray=vec3((at.x+projectionMatrix[2][0])/projectionMatrix[0][0],(at.y+projectionMatrix[2][1])/projectionMatrix[1][1],-1.);
  // 往鏡頭靠一點點，避免遠處和地面互相閃爍。近處腳掌仍在影子上面。
  float gone=.9985*(flatY-cameraPosition.y)/dot(vec3(viewMatrix[1]),ray);
  gl_FragDepth=.5+.5*(projectionMatrix[3][2]/gone-projectionMatrix[2][2]);
}`,
      );
  };
  m.customProgramCacheKey = () => 'floor43-silhouette';
  return m;
}

// ---------------------------------------------------------------------------
// 每種動物一批網格，遠近各一份，姿勢共用。
// ---------------------------------------------------------------------------
function troupe(parent, name, proto, count) {
  const body = bodies[name],
    joint = { winged: { value: +(name === 'cityPigeon') } };
  for (const k of ['front', 'hind', 'knee', 'kneeZ', 'neck', 'root', 'spine']) joint[k] = { value: body[k] };
  const crews = [0, 1].map(() => {
    const own = (size) => {
      const a = new T.InstancedBufferAttribute(new Float32Array(count * size), size);
      a.setUsage(T.DynamicDrawUsage);
      return a;
    };
    return { matrix: own(16), pose: [own(4), own(4), own(4), own(4)], level: own(1), meshes: [], count: 0 };
  });
  const fit = (source, crew, part, shadow) => {
    const geo = new T.BufferGeometry();
    geo.index = source.index;
    Object.assign(geo.attributes, source.attributes);
    // 遠近兩份共用頂點，關節資料也共用。
    const { position } = source.attributes;
    if (!position.rig) {
      const data = new Float32Array(position.count * 4);
      for (let i = 0; i < position.count; i++)
        data.set(body.rig(position.getX(i), position.getY(i), position.getZ(i), part.mat.name, part.geo.boundingBox), i * 4);
      position.rig = new T.BufferAttribute(data, 4);
    }
    geo.setAttribute('rig', position.rig);
    'ABCD'.split('').forEach((k, i) => geo.setAttribute('pose' + k, crew.pose[i]));
    if (shadow) geo.setAttribute('level', crew.level);
    geo.boundingSphere = new T.Sphere(new T.Vector3(), 1e4);
    return geo;
  };
  const staff = (crew, geo, mat) => {
    const mesh = new T.InstancedMesh(geo, mat, count);
    mesh.instanceMatrix = crew.matrix;
    mesh.boundingSphere = geo.boundingSphere;
    mesh.receiveShadow = true;
    mesh.layers.set(LAYER);
    Object.assign(mesh.userData, { live: true, lively: true });
    crew.meshes.push(mesh);
    parent.add(mesh);
    return mesh;
  };
  const dark = silhouette(joint);
  for (const part of proto.parts) {
    // 眼珠外的透明罩映著天光，整顆眼睛會發灰。拿掉它，讓眼珠自己反光。
    if (part.mat.transparent) continue;
    if (/iris/.test(part.mat.name)) part.mat.roughness = 0.12;
    const steps = part.mat.userData.glass ?? [part.mat];
    for (const mat of steps) limber(mat, joint);
    crews.forEach((crew, away) => {
      const shape = (away && part.far) || part.geo;
      steps.forEach((mat) => staff(crew, fit(shape, crew, part), mat));
      // 影子只看輪廓，一律用輕量網格。眼睛和爪尖太小，不必算。
      const size = part.geo.boundingBox.getSize(new T.Vector3());
      if (max(size.x, size.y, size.z) > 0.09) staff(crew, fit(part.far || part.geo, crew, part, true), dark).renderOrder = -1;
    });
  }
  return crews;
}

// ---------------------------------------------------------------------------
// 習性
// ---------------------------------------------------------------------------
const traits = {
  // 步長＝腿長，turn 為每秒最多轉多少弧度，room 為身體半徑。
  shibaDog: { leg: 0.288, turn: 3.4, room: 0.34, gap: 0.75 },
  tabbyCat: { leg: 0.193, turn: 2.8, room: 0.28, gap: 0.6 },
  redSquirrel: { leg: 0.05, turn: 11, room: 0.16, gap: 0.3 },
  cityPigeon: { leg: 0.074, turn: 5, room: 0.14, gap: 0.24 },
};
const near = (a, b, dt, rate) => a + (b - a) * (1 - Math.exp(-dt * rate)),
  wrap = (a) => a - tau * floor((a + pi) / tau);

class Animal {
  constructor(kind, spot, seed, land) {
    this.kind = kind;
    this.land = land;
    this.rand = random(seed);
    for (let i = 0; i < 5; i++) this.rand();
    Object.assign(this, traits[kind]);
    this.size = spot.s ?? 1;
    this.x = spot.x;
    this.z = spot.z;
    this.yaw = spot.ry;
    this.home = { x: spot.den?.x ?? spot.x, z: spot.den?.z ?? spot.z, r: spot.roam ?? 5 };
    this.tree = spot.tree;
    this.tether = spot.tether;
    this.y = this.base = spot.y ?? land.ground(spot.x, spot.z);
    this.speed = 0;
    this.phase = this.rand();
    this.clock = this.rand() * 40;
    this.goal = null;
    this.a = [0, 0, 0, 0];
    this.b = [0, 0, 0, 0];
    this.c = [0, 0, 0, 0];
    this.d = [0, 0, 0, 0];
    this.look = 0;
    this.nod = 0;
    this.settle = 0;
    this.curl = 0;
    this.glance = 0;
    this.blocks = land.around(this.home.x, this.home.z, this.home.r + 3);
    this.rest(1 + this.rand() * 5);
  }
  between(a, b) {
    return a + (b - a) * this.rand();
  }
  enter(state, time) {
    this.state = state;
    this.time = this.span = time;
  }
  rest(time) {
    this.goal = null;
    this.enter('idle', time);
  }
  open(x, z, pad = this.room) {
    if (this.tether && !this.tether(x, z)) return false;
    return !this.blocks.some((b) => hypot(b.x - x, b.z - z) < b.r + pad);
  }
  clear(x, z) {
    const dx = x - this.x,
      dz = z - this.z,
      l = dx * dx + dz * dz || 1e-6;
    return !this.blocks.some((b) => {
      const t = clamp(((b.x - this.x) * dx + (b.z - this.z) * dz) / l, 0, 1),
        gap = hypot(this.x + dx * t - b.x, this.z + dz * t - b.z);
      // 原本就緊貼著的，只要不往裡走就行。
      return gap < min(b.r + this.room, hypot(this.x - b.x, this.z - b.z) - 0.01);
    });
  }
  // 在自己的地盤裡挑一個走得到的地方。
  wander(low, high, from = this.home) {
    for (let k = 0; k < 14; k++) {
      const a = this.rand() * tau,
        d = this.between(low, high),
        x = this.x + d * sin(a),
        z = this.z + d * cos(a);
      if (hypot(x - from.x, z - from.z) > this.home.r || !this.open(x, z) || !this.clear(x, z)) continue;
      return { x, z };
    }
    return null;
  }
  go(goal, pace, state = 'walk') {
    if (!goal) return this.rest(this.between(1, 3));
    this.goal = goal;
    this.pace = pace;
    this.enter(state, 14);
  }
  // 朝目標走。先轉身再加速，快到時放慢。傳回是否已抵達。
  stride(dt, others) {
    const { goal } = this,
      dx = goal.x - this.x,
      dz = goal.z - this.z,
      left = hypot(dx, dz),
      off = wrap(atan2(dx, dz) - this.yaw),
      spin = clamp(off * 5, -this.turn, this.turn);
    this.yaw = wrap(this.yaw + spin * dt);
    let want = this.pace * max(0, cos(clamp(off, -1.5, 1.5))) ** 2 * clamp(left * 3.2, 0.25, 1);
    // 前面有同伴就讓一讓。
    for (const o of others) {
      if (o === this || o.air) continue;
      const u = o.x - this.x,
        v = o.z - this.z,
        d = hypot(u, v);
      if (d < this.gap + o.gap && (u * sin(this.yaw) + v * cos(this.yaw)) / (d || 1) > 0.35) {
        want = 0;
        this.stuck = (this.stuck ?? 0) + dt;
      }
    }
    if (this.stuck > 0.8) {
      this.stuck = 0;
      return true;
    }
    this.speed = near(this.speed, want, dt, 6);
    const step = min(left, this.speed * dt);
    this.x += sin(this.yaw) * step;
    this.z += cos(this.yaw) * step;
    this.paced = step + abs(spin) * dt * 0.05 * (this.speed < 0.1 ? 1 : 0);
    return left < 0.12 + 0.04 * this.pace;
  }
  halt(dt) {
    this.speed = near(this.speed, 0, dt, 9);
    this.paced = this.speed * dt;
    const x = this.x + sin(this.yaw) * this.paced,
      z = this.z + cos(this.yaw) * this.paced;
    if (this.open(x, z)) {
      this.x = x;
      this.z = z;
    } else this.paced = 0;
  }
  face(x, z, dt, reach = 1.15) {
    const off = wrap(atan2(x - this.x, z - this.z) - this.yaw);
    this.glance = clamp(off, -reach, reach);
    return off;
  }
}

// 四條腿的步態。著地時腳掌沿直線往後，剛好抵消前進，離地時再收腿擺到前面。
function gait(o, dt, order, duty, reach, lift, blend) {
  const length = 2 * o.leg * o.size * sin(reach),
    cycle = length / duty;
  o.phase = (o.phase + o.paced / cycle) % 1;
  for (let i = 0; i < 4; i++) {
    const t = (o.phase + order[i]) % 1;
    let a, b;
    if (t < duty) {
      a = Math.asin(sin(reach) * (1 - (2 * t) / duty));
      b = 0;
    } else {
      const s = (t - duty) / (1 - duty);
      a = -reach + 2 * reach * (s * s * (3 - 2 * s));
      b = lift * sin(pi * s);
    }
    o.a[i] = near(o.a[i], a * blend, dt, 30);
    o.b[i] = near(o.b[i], b * blend, dt, 30);
  }
}
const amble = [0.25, 0.75, 0, 0.5],
  trot = [0, 0.5, 0.5, 0];

function quadruped(o, dt) {
  const dog = o.kind === 'shibaDog',
    fast = dog && o.speed > 1.15,
    moving = ease(0.02, 0.16, o.speed) || (o.paced > 0.0004 ? 0.35 : 0);
  gait(o, dt, fast ? trot : amble, fast ? 0.5 : 0.62, dog ? (fast ? 0.56 : 0.4) : 0.42, dog ? 0.95 : 0.8, moving);
  const bob = sin(o.phase * tau * 2) * moving;
  // 坐下：身體繞後腰抬起，前腿保持直立，後腿往前收。趴下：四條腿都收進身體下面。
  const s = o.settle,
    l = o.curl,
    tilt = s * (dog ? 0.62 : 0.72),
    drop = s * (dog ? 0.168 : 0.112) + l * (dog ? 0.19 : 0.122);
  for (let i = 0; i < 4; i++) {
    const fore = i < 2;
    o.pa[i] = o.a[i] * (1 - max(s, l)) + (fore ? -tilt + l * 1.36 : s * (1.36 - tilt) + l * 1.4);
    o.pb[i] = o.b[i] * (1 - max(s, l)) + (fore ? l * 2.3 : s * 0.2);
  }
  o.c[0] = o.nod - tilt * 0.75 - bob * 0.03;
  o.c[1] = o.look;
  o.c[2] = 0;
  o.d[0] = tilt + bob * 0.012;
  o.d[1] = drop - abs(bob) * 0.006;
}

const minds = {
  shibaDog(o, dt, world) {
    const { eye } = world,
      away = hypot(eye.x - o.x, eye.z - o.z),
      friend = away < 7;
    o.warm = near(o.warm ?? 0, friend ? 1 : 0.25, dt, 1.5);
    let sit = 0,
      lie = 0,
      nod = 0.05 * sin(o.clock * 0.9),
      bow = 0,
      wag = o.warm;
    if (o.state === 'walk' || o.state === 'greet') {
      if (o.settle > 0.12) o.halt(dt);
      else if (o.stride(dt, world.all) || o.time < 0) {
        if (o.state === 'greet') o.enter('sit', o.between(5, 9));
        else o.enter(o.rand() < 0.62 ? 'sniff' : 'idle', o.between(1.6, 4));
      }
      o.glance = 0;
      if (o.speed > 1.15) nod -= 0.12;
    } else {
      o.halt(dt);
      if (o.state === 'sniff') {
        // 鼻子貼近地面，左右嗅聞。
        nod = -0.92 + 0.07 * sin(o.clock * 9);
        bow = 1;
        o.glance = 0.32 * sin(o.clock * 1.7);
      } else if (friend && away > 0.6) {
        const off = o.face(eye.x, eye.z, dt);
        if (abs(off) > 1.05) o.yaw = wrap(o.yaw + clamp(off, -1, 1) * dt * 2.2), (o.paced = dt * 0.12);
        nod = 0.16;
      } else if (o.clock % 5 < dt) o.glance = o.between(-0.9, 0.9);
      if (o.state === 'sit') sit = 1;
      if (o.state === 'lie') lie = 1;
      if (o.time < 0) {
        const r = o.rand();
        o.met = max(0, (o.met ?? 0) - 1);
        if (away < 11 && away > 2.6 && !o.met && r < 0.6) {
          // 走到人面前坐下。
          const k = 1.7 / away,
            goal = { x: eye.x + (o.x - eye.x) * k, z: eye.z + (o.z - eye.z) * k };
          o.met = 4;
          if (hypot(goal.x - o.home.x, goal.z - o.home.z) < o.home.r + 1 && o.open(goal.x, goal.z) && o.clear(goal.x, goal.z)) return o.go(goal, 1.5, 'greet');
        }
        if (r < 0.68) o.go(o.wander(2, 6), r < 0.25 ? 1.75 : 0.8);
        else if (r < 0.86) o.enter('sit', o.between(4, 9));
        else o.enter('lie', o.between(7, 14));
      }
    }
    o.settle = near(o.settle, sit, dt, 4.5);
    o.curl = near(o.curl, lie, dt, 3);
    o.nod = near(o.nod, nod, dt, o.state === 'sniff' ? 6 : 4);
    o.look = near(o.look, o.glance, dt, 5);
    o.bow = near(o.bow ?? 0, bow, dt, 5);
    quadruped(o, dt);
    // 前腿微彎，肩膀放低。
    o.d[0] -= 0.24 * o.bow;
    for (let i = 0; i < 4; i++) {
      o.pa[i] += o.bow * (i < 2 ? 0.68 : 0.24);
      if (i < 2) o.pb[i] += o.bow * 1.0;
    }
    o.c[3] = sin(o.clock * (6 + 9 * wag)) * (0.1 + 0.5 * wag) * (1 - 0.6 * o.curl);
    o.d[2] = 0.12 * wag + 0.45 * o.curl - 0.3 * o.settle;
  },
  tabbyCat(o, dt, world) {
    const { eye } = world,
      away = hypot(eye.x - o.x, eye.z - o.z),
      wary = away < 3.2;
    let sit = 0,
      lie = 0,
      nod = 0.04 * sin(o.clock * 0.6),
      paw = 0;
    if (o.state === 'walk') {
      if (max(o.settle, o.curl) > 0.12) o.halt(dt);
      else {
        // 走一段會停下來張望。
        const hold = o.pace < 0.8 && sin(o.clock * 0.7 + o.home.x) > 0.86;
        if (hold) o.halt(dt);
        else if (o.stride(dt, world.all) || o.time < 0) o.rest(o.between(1, 3));
        o.glance = hold ? 0.7 * sin(o.clock * 0.7) : 0;
        nod = -0.1;
      }
    } else {
      o.halt(dt);
      if (wary && o.state !== 'groom') {
        o.face(eye.x, eye.z, dt, 1.2);
        nod = 0.22;
      } else if (o.clock % 4.3 < dt) o.glance = o.between(-0.8, 0.8);
      if (o.state === 'sit') sit = 1;
      if (o.state === 'lie') lie = 1;
      if (o.state === 'groom') {
        // 坐著抬起一隻前爪，低頭舔幾下，停一停再舔。
        sit = 1;
        const lick = sin(o.clock * 7) * (sin(o.clock * 0.9) > -0.5 ? 1 : 0.1);
        paw = ease(0, 0.6, o.span - o.time) * ease(0, 0.6, o.time);
        nod = -0.62 * paw + 0.12 * lick * paw;
        o.glance = 0.3;
      }
      // 太靠近就悄悄走開。
      if (away < 1.5 && o.state !== 'idle') o.time = min(o.time, 0.4);
      if (o.time < 0) {
        const r = o.rand();
        if (away < 1.9) {
          const spot = Array.from({ length: 5 }, () => o.wander(1.5, 4)).filter(Boolean);
          spot.sort((p, q) => hypot(q.x - eye.x, q.z - eye.z) - hypot(p.x - eye.x, p.z - eye.z));
          o.go(spot[0], 0.95);
        } else if (r < 0.4) o.go(o.wander(1.2, 4), 0.5);
        else if (r < 0.62) o.enter('sit', o.between(5, 10));
        else if (r < 0.82) o.enter('groom', o.between(5, 9));
        else o.enter('lie', o.between(10, 20));
      }
    }
    o.settle = near(o.settle, sit, dt, 3.6);
    o.curl = near(o.curl, lie, dt, 2.4);
    o.nod = near(o.nod, nod, dt, 5);
    o.look = near(o.look, o.glance, dt, 3.5);
    quadruped(o, dt);
    o.pa[0] += paw * o.settle * 1.25;
    o.pb[0] -= paw * o.settle * 1.35;
    o.c[3] = 0.34 * sin(o.clock * 1.15) + 0.12 * sin(o.clock * 2.7 + 1);
    // 走路時尾巴翹高，坐下貼著地面。
    o.d[2] = 0.75 * ease(0.1, 0.4, o.speed) * -1 - 0.38 * o.settle + 0.62 * o.curl;
  },
  redSquirrel(o, dt, world) {
    const { eye } = world,
      away = hypot(eye.x - o.x, eye.z - o.z);
    let pitch = 0,
      nod = 0,
      chew = 0;
    if (o.hop) {
      // 一蹦一蹦前進。每一跳有起落，身體在空中伸展。
      const h = o.hop;
      h.t += dt / h.span;
      const t = min(1, h.t);
      o.x = h.x0 + (h.x1 - h.x0) * t;
      o.z = h.z0 + (h.z1 - h.z0) * t;
      o.base = t < 0.5 ? h.y0 : h.y1;
      o.y = h.y0 + (h.y1 - h.y0) * t + h.high * 4 * t * (1 - t);
      o.yaw = wrap(o.yaw + wrap(atan2(h.x1 - h.x0, h.z1 - h.z0) - o.yaw) * (1 - Math.exp(-dt * 26)));
      o.kick = cos(t * pi);
      if (h.t >= 1) o.hop = null;
      pitch = 1;
    } else {
      pitch = o.route?.length ? 1 : 0;
      o.kick = near(o.kick ?? 0, 0, dt, 12);
      if (o.route?.length && (o.wait = (o.wait ?? 0) - dt) < 0) {
        const p = o.route.shift();
        const d = hypot(p.x - o.x, p.z - o.z);
        o.hop = { x0: o.x, z0: o.z, y0: o.y, x1: p.x, z1: p.z, y1: p.y, t: 0, span: 0.15 + d * 0.24 + abs(p.y - o.y) * 0.2, high: 0.025 + d * 0.12 + max(0, p.y - o.y) * 0.35 };
        o.wait = o.route.length && o.rand() < 0.16 ? o.between(0.25, 0.8) : 0.02;
        if (!o.route.length) o.enter(o.rand() < 0.5 ? 'nibble' : 'alert', o.between(2, 6));
      }
      if (!o.route?.length && !o.hop) {
        if (o.state === 'nibble') {
          chew = 1;
          nod = -0.24 + 0.06 * sin(o.clock * 21);
        } else {
          nod = 0.12;
          if (o.clock % 1.6 < dt) o.glance = o.between(-1, 1);
        }
        const fright = !o.cue && away < 2.6 && o.state !== 'freeze';
        if (fright && !(o.shy > 0)) {
          // 先定住不動，再竄到樹的另一側。
          o.enter('freeze', 0.55);
          o.shy = 4;
        }
        if (o.time < 0) o.route = o.land.scamper(o, o.state === 'freeze' ? eye : null);
      }
    }
    o.shy = max(0, (o.shy ?? 0) - dt);
    o.lean = near(o.lean ?? 0, pitch, dt, 14);
    o.nod = near(o.nod, nod, dt, 12);
    o.look = near(o.look, pitch ? 0 : o.glance, dt, 9);
    const k = o.kick * o.lean;
    o.pa[0] = o.pa[1] = o.pb[0] = o.pb[1] = o.pb[2] = o.pb[3] = 0;
    o.pa[2] = o.pa[3] = o.lean * (0.9 - 0.75 * k);
    o.c[0] = o.nod + o.lean * 0.85;
    o.c[1] = o.look;
    o.c[2] = 0;
    o.c[3] = 0.1 * sin(o.clock * 2.1) + (o.state === 'freeze' || o.state === 'alert' ? 0.16 * sin(o.clock * 13) * (sin(o.clock * 1.3) > 0.4 ? 1 : 0) : 0);
    o.d[0] = -o.lean * (0.98 - 0.22 * k) + chew * 0.015 * sin(o.clock * 21);
    o.d[1] = -0.012 * o.lean;
    // 尾巴在奔跑時向後拖，並慢半拍起伏。
    o.d[2] = near(o.d[2], o.lean * (2.25 + 0.4 * k) + 0.05 * sin(o.clock * 1.4), dt, 13);
  },
  cityPigeon(o, dt, world) {
    const { eye } = world,
      away = hypot(eye.x - o.x, eye.z - o.z);
    let nod = 0,
      tip = 0;
    if (o.air) {
      const f = o.air;
      f.t += dt / f.span;
      const t = min(1, f.t),
        s = f.next ? t : t * t * (3 - 2 * t);
      o.x = f.x0 + (f.x1 - f.x0) * s;
      o.z = f.z0 + (f.z1 - f.z0) * s;
      o.base = o.land.ground(o.x, o.z);
      o.y = f.y0 + (f.y1 - f.y0) * s + f.high * sin(pi * t) ** 0.8;
      o.yaw = wrap(o.yaw + clamp(wrap(f.yaw - o.yaw), -7 * dt, 7 * dt));
      o.spread = near(o.spread ?? 0, t < 0.95 || f.next ? 1 : 0, dt, 16);
      o.beat = (o.beat ?? 0) + dt * (t < 0.3 ? 9.5 : t > 0.75 ? 8.5 : 6.5);
      // 起飛和降落時身體抬起，中途放平。
      tip = f.next ? 0 : -0.12 + 0.55 * ease(0.7, 0.92, t) + 0.4 * ease(0.2, 0, t);
      for (let i = 0; i < 2; i++) o.a[i] = near(o.a[i], t > 0.8 ? 0.35 : -1.1, dt, 8);
      if (f.t >= 1) {
        // 繞圈飛的時候一段接一段，不落地。
        const more = f.next?.();
        o.air = more ? { x0: o.x, z0: o.z, y0: o.y, t: 0, ...more } : null;
        if (!more) {
          o.y = o.base;
          o.rest(o.between(0.6, 2));
        }
      }
      o.look = near(o.look, 0, dt, 8);
    } else {
      o.spread = near(o.spread ?? 0, 0, dt, 9);
      if (o.spread < 0.02) o.spread = 0;
      const threat = !o.cue && world.threats.find((q) => q !== o && hypot(q.x - o.x, q.z - o.z) < q.scare);
      if (threat) {
        o.fly(threat, world);
      } else if (o.state === 'walk') {
        if (o.stride(dt, world.all) || o.time < 0) o.enter('peck', o.between(1.2, 4));
      } else {
        o.halt(dt);
        if (o.state === 'peck') {
          // 低頭啄兩三下，抬頭看看。
          const q = (o.clock * 1.9) % 1,
            on = sin(o.clock * 0.95 + o.home.z) > -0.35 ? 1 : 0;
          const dip = on * (ease(0, 0.22, q) - ease(0.42, 0.72, q));
          nod = -1.15 * dip;
          tip = -0.72 * dip;
        } else if (o.clock % 1.3 < dt) o.glance = o.between(-1.1, 1.1);
        if (o.time < 0) {
          const r = o.rand();
          if (away < 3 && r < 0.7) {
            const spots = Array.from({ length: 4 }, () => o.wander(0.6, 2.4)).filter(Boolean);
            spots.sort((p, q) => hypot(q.x - eye.x, q.z - eye.z) - hypot(p.x - eye.x, p.z - eye.z));
            o.go(spots[0], 0.42);
          } else if (r < 0.62) o.go(o.wander(0.4, 2.2), o.between(0.22, 0.34));
          else if (r < 0.9) o.enter('peck', o.between(1.5, 5));
          else o.rest(o.between(1, 3));
        }
      }
      const moving = ease(0.02, 0.1, o.speed);
      gait(o, dt, [0, 0.5, 0, 0.5], 0.58, 0.62, 1.05, moving);
      // 走路時頭先停在原處，等身體跟上，再往前一送。
      const beat = (o.phase * 2) % 1,
        hold = beat < 0.62 ? 0.5 - beat / 0.62 : -0.5 + ease(0.62, 1, beat);
      o.reach = near(o.reach ?? 0, hold * 0.034 * moving, dt, 40);
      o.look = near(o.look, moving > 0.3 || nod ? 0 : o.glance, dt, 14);
    }
    o.nod = near(o.nod, nod, dt, 26);
    o.tip = near(o.tip ?? 0, tip, dt, o.air ? 7 : 22);
    for (let i = 0; i < 4; i++) {
      o.pa[i] = i < 2 ? o.a[i] - o.tip : 0;
      o.pb[i] = i < 2 ? o.b[i] + (o.air ? 0.7 : 0) : 0;
    }
    o.c[0] = o.nod - o.tip * (o.air ? 0.8 : 0.1);
    o.c[1] = o.look;
    o.c[2] = o.air ? 0 : o.reach ?? 0;
    o.c[3] = 0.95 * sin((o.beat ?? 0) * tau) + 0.12;
    o.d[0] = o.tip;
    o.d[1] = 0;
    o.d[2] = o.spread;
  },
};
Animal.prototype.fly = function (threat, world) {
  // 往威脅的反方向找落腳處，留在自己的廣場角落。
  let best = null,
    score = -Infinity;
  for (let k = 0; k < 18; k++) {
    const a = this.rand() * tau,
      d = this.home.r * Math.sqrt(this.rand()),
      x = this.home.x + d * sin(a),
      z = this.home.z + d * cos(a);
    if (!this.open(x, z, 0.25)) continue;
    const s =
      min(6, ...world.threats.map((q) => hypot(q.x - x, q.z - z))) * 2 +
      min(5, hypot(x - this.x, z - this.z)) -
      (world.all.some((o) => o !== this && hypot(o.x - x, o.z - z) < 0.4) ? 6 : 0);
    if (s > score) {
      score = s;
      best = { x, z };
    }
  }
  if (!best) return this.go(this.wander(0.5, 2), 0.5);
  const d = hypot(best.x - this.x, best.z - this.z);
  this.speed = 0;
  this.paced = 0;
  this.state = 'fly';
  this.air = {
    x0: this.x, z0: this.z, y0: this.y, x1: best.x, z1: best.z, y1: this.land.ground(best.x, best.z),
    yaw: atan2(best.x - this.x, best.z - this.z), t: 0, span: 0.7 + d * 0.2, high: 0.5 + d * 0.24,
  };
};

// 演小劇場的時候由走位決定牠做什麼，自己不拿主意。cue：state 平時的姿勢，to、pace 要走去哪裡，y 踩在多高的東西上，
// leap 原地跳，nod 抬頭，paw 伸手，hidden 不畫。
function direct(o) {
  const q = o.cue;
  if (o.air || o.hop || o.route?.length) return;
  o.time = 9;
  if (q.to) {
    if (!q.off) {
      q.off = true;
      o.go(q.to, q.pace);
      o.time = 9;
    } else if (o.state !== 'walk') q.to = null;
  }
  if (!q.to && o.state !== q.state) o.enter(q.state, 9);
}
function flourish(o, dt) {
  const q = o.cue;
  if (o.kind === 'redSquirrel' || o.air) {
    if (!o.hop && !o.air && q.leap) o.y = o.base;
  } else o.base = q.y ?? o.base;
  o.lift = 0;
  if (q.leap) {
    q.leap.t = min(1, q.leap.t + dt / 0.55);
    o.lift = q.leap.high * 4 * q.leap.t * (1 - q.leap.t);
    if (o.kind === 'shibaDog') for (let i = 0; i < 4; i++) o.pa[i] += (i < 2 ? -0.7 : 0.6) * sin(pi * q.leap.t);
    if (q.leap.t === 1) q.leap = null;
  }
  if (q.look) {
    q.turn = near(q.turn ?? 0, clamp(wrap(atan2(q.look.x - o.x, q.look.z - o.z) - o.yaw), -1.1, 1.1), dt, 5);
    o.c[1] = q.turn;
  }
  // 抬頭長嚎、尾巴一抖、伸手一拍，各有自己的長度。
  for (const k of ['howl', 'twitch', 'tap']) {
    if (!(q[k] > 0)) continue;
    q[k] = max(0, q[k] - dt);
    if (k === 'howl') o.c[0] += 0.95 * ease(0, 0.5, q[k]) * ease(3.2, 2.7, q[k]);
    else if (k === 'twitch') ((o.d[2] += 0.5 * sin(q[k] * 17) * q[k]), (o.c[1] += 0.2 * sin(q[k] * 9) * q[k]));
    else {
      const p = sin(pi * (1 - q[k] / 0.7)) ** 2;
      o.pa[0] += 1.5 * p;
      o.pb[0] -= 0.8 * p;
      o.c[0] -= 0.22 * p;
    }
  }
}

// ---------------------------------------------------------------------------
// 整群。light 為太陽，land 提供地面高度、障礙和松鼠的路線。
// ---------------------------------------------------------------------------
export function menagerie(light, land) {
  const groups = [],
    all = [],
    view = new T.Frustum(),
    vp = new T.Matrix4(),
    ball = new T.Sphere(),
    M = new T.Matrix4(),
    Q = new T.Quaternion(),
    Y = new T.Vector3(0, 1, 0),
    P = new T.Vector3(),
    S = new T.Vector3(),
    last = new T.Vector3(1e9, 0, 0);
  let hurry = 0;
  // 每隻動物連同影子在畫面上佔的範圍，單位為畫面比例。後製只需重算這些地方。
  const patches = [];
  function patch(camera, o) {
    const wide = (o.air || o.spread ? 0.62 : o.kind === 'shibaDog' ? 0.44 : o.kind === 'tabbyCat' ? 0.42 : 0.3) * o.size,
      tall = (o.air || o.spread ? 0.62 : 0.6) * (o.kind === 'shibaDog' || o.kind === 'cityPigeon' ? 1 : 0.75) * o.size,
      low = min(o.base, o.y - 0.1),
      top = o.y + tall,
      s = sunlight.value,
      drift = (top - o.base) / max(0.26, s.y),
      box = [1, 1, 0, 0];
    for (let i = 0; i < 12; i++) {
      const dark = i > 7;
      P.set(
        o.x + (i & 1 ? wide : -wide) - (dark ? s.x * drift : 0),
        dark || i & 4 ? low : top,
        o.z + (i & 2 ? wide : -wide) - (dark ? s.z * drift : 0),
      ).applyMatrix4(camera.matrixWorldInverse);
      if (P.z > -0.2) return [0, 0, 1, 1];
      P.applyMatrix4(camera.projectionMatrix);
      const x = P.x / 2 + 0.5,
        y = P.y / 2 + 0.5;
      box[0] = min(box[0], x);
      box[1] = min(box[1], y);
      box[2] = max(box[2], x);
      box[3] = max(box[3], y);
    }
    return box.map((v) => clamp(v, 0, 1));
  }
  function join(parent, name, proto, spots) {
    const parcel = new T.Group();
    parcel.name = 'plaza_' + name;
    parent.add(parcel);
    const animals = spots.map((spot, i) => {
      const o = new Animal(name, spot, 7177 + i * 131 + name.length * 977, land);
      o.pa = [0, 0, 0, 0];
      o.pb = [0, 0, 0, 0];
      minds[name](o, 0.001, { eye: { x: 1e6, z: 1e6 }, all: [], threats: [] });
      return o;
    });
    const added = { name, animals, crews: troupe(parcel, name, proto, spots.length) };
    groups.push(added);
    all.push(...animals);
    // 分批進場只初始化新組，不能清掉已在畫面上的動物範圍，或重設牠們的遠近網格。
    write(null, null, [added]);
    return parcel;
  }
  // 只送出鏡頭看得到的，近的用原本的網格，遠的用輕量版。傳回每秒該畫幾張，看不到動物時為零。
  function write(camera, size, collection = groups) {
    if (camera) {
      camera.updateMatrixWorld();
      view.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      sunlight.value.copy(light.position).sub(light.target.position).normalize();
      if (size) frameSize.value.copy(size);
    }
    let shown = 0,
      closest = 1e9;
    if (camera) patches.length = 0;
    for (const { animals, crews } of collection) {
      for (const crew of crews) crew.count = 0;
      for (const o of animals) {
        if (o.cue?.hidden) continue;
        let crew = crews[0];
        if (camera) {
          const d = camera.position.distanceTo(P.set(o.x, o.y + 0.2, o.z));
          ball.center.copy(P);
          ball.radius = 1.1;
          if (d > SIGHT || !view.intersectsSphere(ball)) continue;
          // 邊界留一小段回差，鏡頭呼吸時不在兩副網格之間來回切換。
          o.distant = d > FAR + (o.distant ? 0 : 2);
          if (o.distant) crew = crews[1];
          shown++;
          closest = min(closest, d);
          patches.push(patch(camera, o));
        }
        const i = crew.count++;
        M.compose(P.set(o.x, o.y + (o.lift ?? 0) + 0.005, o.z), Q.setFromAxisAngle(Y, o.yaw), S.setScalar(o.size));
        M.toArray(crew.matrix.array, i * 16);
        [o.pa, o.pb, o.c, o.d].forEach((v, k) => crew.pose[k].array.set(v, i * 4));
        crew.level.array[i] = o.base;
      }
      for (const crew of crews) {
        for (const mesh of crew.meshes) {
          mesh.count = crew.count;
          mesh.visible = crew.count > 0;
        }
        for (const a of [crew.matrix, ...crew.pose, crew.level]) a.needsUpdate = true;
      }
    }
    // 都在遠處時每秒少畫幾張，肉眼看不出差別。
    return shown ? (closest < 26 ? 31 : 17) : 0;
  }
  function step(dt, eye) {
    if (!all.length) return;
    // 走近的人越快越嚇人。慢慢走，鴿子只會讓開。
    const pace = hypot(eye.x - last.x, eye.z - last.z) / max(dt, 0.001);
    last.copy(eye);
    hurry = pace > 40 ? 0 : near(hurry, pace, dt, 5);
    const person = { x: eye.x, z: eye.z, scare: eye.y > 6 ? 0 : 1.15 + min(1.9, hurry * 0.42) };
    const dogs = all.filter((o) => o.kind === 'shibaDog').map((o) => ({ x: o.x, z: o.z, scare: 0.75 + 0.5 * o.speed }));
    const world = { eye: eye.y > 8 ? { x: 1e6, z: 1e6 } : eye, all, threats: [person, ...dogs] };
    for (const o of all) {
      o.clock += dt;
      o.time -= dt;
      o.paced = 0;
      if (o.cue) direct(o);
      minds[o.kind](o, dt, world);
      if (!o.air && !o.hop && o.kind !== 'redSquirrel') {
        o.base = o.cue?.y ?? land.ground(o.x, o.z);
        o.y = near(o.y, o.base, dt, 14);
      }
      if (o.cue) flourish(o, dt);
    }
  }
  return {
    join,
    write,
    patches,
    animals: all,
    ground: land.ground,
    // 借一隻去演小劇場。seen 傳回那個地方現在看不看得到，看得到的不搬。
    borrow(kind, spot, seen) {
      const o = all.filter((q) => q.kind === kind && !q.cue && !q.air && !q.hop && !seen(q)).sort((a, b) => hypot(a.x - spot.x, a.z - spot.z) - hypot(b.x - spot.x, b.z - spot.z))[0];
      if (!o) return null;
      o.kept = { x: o.x, z: o.z, y: o.y, home: o.home, tree: o.tree, tether: o.tether };
      o.cue = { state: spot.state, y: spot.y };
      Object.assign(o, { x: spot.x, z: spot.z, yaw: spot.yaw, tether: null, home: { x: spot.x, z: spot.z, r: 12 }, blocks: [], route: null, goal: null, speed: 0 });
      o.y = o.base = spot.y ?? land.ground(o.x, o.z);
      o.enter(spot.state, 9);
      return o;
    },
    // 演完回到自己的地盤。
    give(o) {
      if (!o.kept) return;
      Object.assign(o, o.kept, { cue: null, kept: null, air: null, hop: null, route: null, lift: 0, spread: 0, speed: 0 });
      o.base = o.y;
      o.blocks = land.around(o.home.x, o.home.z, o.home.r + 3);
      o.rest(1 + o.rand() * 3);
    },
    // 掉幀時分成幾小步走，動作不會跳。
    advance(dt, eye) {
      const n = clamp(Math.ceil(dt / 0.034), 1, 6);
      for (let i = 0; i < n; i++) step(min(dt, 0.2) / n, eye);
    },
  };
}
