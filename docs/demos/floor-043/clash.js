// 戰鬥的畫面和聲音。規則一格一格算在 duel.js，這裡把每件事變成動作、劍光、頓幀和音效，血條交給 gauge.js。
import { after, heart } from './crown-plan.js';
import { gazeAt, glance } from './seraph-plan.js';
import { createSharedSfx } from '../../shared/audio/sfx-player.js';
import { browserVibrate, createFeel, hitStop } from '../../shared/feel/feel.js';
import { createSwordTrail } from '../../shared/sword-trail/sword-trail.js';
import { T } from './kit.js';
import { createDuel, wrap } from './duel.js';
import { mend, skillOf, wilds } from './duel-plan.js';
import { herds } from './spread-plan.js';
import { createRumble } from './rumble.js';
import { createFoes, onStage } from './foes.js';
import { createCrownCues } from './crown-cues.js';
import { golden, inCamp, inHall, indoors, spireAt } from './spire-plan.js';
import { zoneOf } from './walk.js';
import { nut, slots } from './carry-plan.js';
import { contact } from './interaction.js';
import { hush } from './bloom.js';
import { plate } from './rail-plan.js';
import { inRing } from './rail-plan.js';
import { LEVEL, buoys, inSea, sea } from './tide-plan.js';

const { sin, cos, min, max, hypot, atan2, PI } = Math;
// 各色劍光。普通攻擊只有淡淡一道白，劍技才有顏色。
const looks = {
  plain: { color: '#dfeaf5', inner: 0.62 },
  silver: { color: '#bfe2ff', inner: 0.3 },
  cyan: { color: '#35e3ff', inner: 0.26 },
  blue: { color: '#3d86ff', inner: 0.22 },
  red: { color: '#ff3b34', inner: 0.3 },
  oil: { color: '#e8a24a', inner: 0.4 },
};
// 劍技每一擊用的動作。主角的揮砍都在全長四成處掃過正前方，照這個比例對齊判定。
const strokes = {
  slant: ['SkillSlant'],
  rage_spike: ['SkillThrust'],
  horizontal: ['SkillHorizontal'],
  vertical_arc: ['SkillVertical', 'Slash3'],
  horizontal_square: ['SkillHorizontal', 'Slash2', 'SkillHorizontal', 'SkillSlant'],
};
const STROKE = 0.46,
  CONTACT = 0.4;
const sounds = {
  draw: { file: 'combat-slash-steel.ogg', gain: 0.4, pitch: 1.35 },
  swing: { file: 'combat-slash-steel.ogg', gain: 0.5 },
  thrust: { file: 'combat-thrust-rapier.ogg', gain: 0.8 },
  charge: { file: 'combat-skill-charge.ogg', gain: 0.7 },
  hit: { file: 'combat-hit.ogg', gain: 0.75 },
  tell: { file: 'combat-attack-tell.ogg', gain: 0.5 },
  parry: { file: 'combat-parry-clang.ogg', gain: 1 },
  guard: { file: 'combat-impact-blunt.ogg', gain: 0.8 },
  broken: { file: 'combat-guard-break.ogg', gain: 0.9 },
  dodge: { file: 'combat-dodge.ogg', gain: 0.6 },
  shatter: { file: 'sys-polygon-shatter.ogg', gain: 0.9 },
  crystal: { file: 'item-crystal-shatter.ogg', gain: 0.9 },
  pick: { file: 'item-pickup.ogg', gain: 0.6 },
  warn: { file: 'ui-hp-warning.ogg', gain: 0.45 },
  level: { file: 'sys-level-up.ogg', gain: 0.8 },
  denied: { file: 'ui-action-denied.ogg', gain: 0.4 },
  confirm: { file: 'ui-confirm.ogg', gain: 0.5 },
  // 木頭開裂和瓷器碎裂，沿用鈍擊和破防，放慢一倍。
  crack: { file: 'combat-guard-break.ogg', gain: 0.9, pitch: 0.55 },
  thud: { file: 'combat-impact-blunt.ogg', gain: 1, pitch: 0.5 },
  // 金境的鐘聲：彈反的那一聲放慢，越慢鐘越大。
  bell: { file: 'combat-parry-clang.ogg', gain: 1, pitch: 0.5 },
};

// host 由 main.js 提供：level()、quiet()、sound() → { muted, effects }、earn(gain)、stand(at) 任務用。
export function createClash({ scene, camera, sun, trek, admit, rules, gauge, host }) {
  const { avatar } = trek,
    // 塔裡一百七十五公尺的營地也是安全區。
    safe = (p) => zoneOf(p) === 'city' || inCamp(p),
    duel = createDuel({ level: host.level(), rules, camp: wilds, herds, safe, solid: (p) => !trek.ground.free(p.x, p.z, 0.3) }),
    foes = createFoes({ scene, sun, ground: trek.ground, admit, calm: host.quiet(), noise: (kind, k) => rumble.water(kind, k), tread: (q, away) => stomp(q, away) }),
    before = new Set(scene.children),
    trail = createSwordTrail({ THREE: T, scene, camera, colors: looks, level: matchMedia('(pointer: coarse)').matches ? 'phone' : 'full' }),
    feel = createFeel({ vibrate: browserVibrate(), reducedMotion: host.quiet() });
  for (const o of scene.children) if (!before.has(o)) onStage(o).name = 'floor43_trail';

  // 起手時劍身泛光，一直亮到收招。
  const glow = onStage(
    new T.Mesh(
      new T.CylinderGeometry(0.032, 0.05, 1, 8, 1, true),
      new T.ShaderMaterial({
        uniforms: { tint: { value: new T.Color() }, power: { value: 0 } },
        vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
        fragmentShader: 'uniform vec3 tint;uniform float power;varying vec3 n,v;void main(){float f=pow(abs(dot(n,v)),1.6);gl_FragColor=vec4(mix(tint,vec3(1.),.35*f)*f*power*2.4,1.);}',
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        toneMapped: false,
      }),
    ),
  );
  glow.visible = false;
  glow.renderOrder = 4;
  scene.add(glow);

  // ---- 聲音 ----
  let context = null;
  const sfx = createSharedSfx({
    map: sounds,
    getContext: () => context,
    isEnabled: () => !host.sound().muted && host.sound().effects > 0,
    getVolume: () => host.sound().effects / 100,
  });
  // 瀏覽器要等玩家按過一次才准出聲。
  function wake() {
    if (context || host.sound().muted) return;
    try {
      context = new AudioContext();
      sfx.preload();
      rumble.start(context);
    } catch {
      context = null;
    }
  }
  const ring = (name, o) => sfx.play(name, o),
    rumble = createRumble(() => (host.sound().muted ? 0 : host.sound().effects / 100));

  // ---- 劍 ----
  const base = new T.Vector3(),
    tip = new T.Vector3(),
    old = new T.Vector3(),
    sweep = new T.Vector3(1, 0, 0),
    up = new T.Vector3(0, 1, 0);
  let look = 'plain',
    // 正在劃的一刀：還要劃多久。
    drawn = 0,
    shine = 0,
    want = 0,
    // 一招裡依序要揮的動作。
    script = [],
    clockIn = 0,
    // 頓幀還剩多久。
    pause = 0,
    beat = 0,
    fallen = 0,
    sunk = false,
    at = { x: 0, y: 0, z: 0 },
    said = [];
  function swordAt() {
    const s = avatar.getBladeWorldSegment('right', base, tip);
    return s && avatar.getState().rightInHand;
  }
  const here = () => new T.Vector3(at.x, at.y + 1.1, at.z);
  // 大個子的腳步：越近、越高，震得越重。
  function stomp(q, away) {
    const k = max(0, 1 - away / 26) * (q.plan.tall / 7);
    if (k < 0.08) return;
    feel.shake.add(0.34 * k);
    ring('thud', { pitch: 0.62, gain: 0.9 * k });
  }
  function halt(o) {
    const sec = hitStop(o) / 60;
    pause = max(pause, sec);
    avatar.triggerHitstop(sec);
  }
  // 花海留下打鬥的痕跡：腳印、劍掃過的一道、撞擊的一片。過一陣子會長回來。
  // 大片的衝擊不把花海剃出一個圓。
  const brush = (hit) => !host.quiet() && contact(host.hitRealm, hit.kind === 'blast' && hit.radius > 2 ? { ...hit, ragged: true } : hit);
  function mow(radius, span, reach) {
    const a = duel.hero.facing, dx = sin(a), dz = cos(a);
    const x = at.x + dx * reach, z = at.z + dz * reach;
    // 沿刀鋒掃過的短弧取一條弦，碎瓣由近到遠依次離開花莖。
    brush({ kind: 'slash', radius, x: x - dz * span, z: z + dx * span,
      toX: x + dz * span, toZ: z - dx * span });
  }
  let print = null;
  const tracks = new Map();
  let pressed = 0;
  function tread() {
    // 怪物走過的地方，花也會倒下一點。
    if (!host.quiet())
      for (const q of duel.foes) {
        const was = tracks.get(q.id);
        if (q.state === 'dead' || hypot(q.x - at.x, q.z - at.z) > 30 || (was && hypot(q.x - was.x, q.z - was.z) < 0.5)) continue;
        tracks.set(q.id, { x: q.x, z: q.z });
        brush({ x: q.x, z: q.z, kind: 'step', radius: 0.42 });
      }
    // 落在台地上的爐蓋一直壓著底下的花。
    if (!host.quiet() && foes.rail?.lidded && performance.now() - pressed > 2500 && hypot(plate.x - at.x, plate.z - at.z) < 40) {
      pressed = performance.now();
      brush({ x: plate.x, z: plate.z, kind: 'step', radius: 1.05 });
    }
    if (print && hypot(at.x - print.x, at.z - print.z) < 0.55) return;
    print = { x: at.x, z: at.z };
    if (host.quiet()) return;
    // 游泳的人把蓮葉推開，划過的地方留下一道水路。
    const wide = duel.tide.mode === 'swim';
    if (wide) for (const s of [-1, 0, 1]) brush({ x: print.x + cos(duel.hero.facing) * s * 0.75, z: print.z - sin(duel.hero.facing) * s * 0.75, kind: 'step', radius: 0.95 });
    else brush({ ...print, kind: 'step', radius: 0.42 });
  }
  const act = (name, o) => avatar.playAction(name, { fadeIn: 0.05, ...o });
  const foe = (id) => duel.foes.find((q) => q.id === id),
    // 出手的地方。荊棘和枯木沒有身體，就用腳邊的一點。
    source = (id) => foes.heart(id) ?? here().add({ x: 0, y: -0.6, z: 0.4 }),
    oily = [[1.9, 1.05, 0.3], [1.2, 0.62, 0.16], [2.3, 1.5, 0.6]],
    porcelain = [[1.7, 1.8, 1.9], [1.2, 1.3, 1.35], [0.5, 0.42, 0.34]],
    cinder = [[2.6, 0.9, 0.25], [1.6, 1.5, 1.4], [0.5, 0.2, 0.12]],
    brass = [[1.7, 1.25, 0.6], [0.9, 1.1, 1.5], [1.5, 1.5, 1.4]],
    red = [[2.6, 0.16, 0.12], [1.9, 0.3, 0.26]],
    // 砍到不同的身體崩下來的東西。
    filings = [[2.4, 1.6, 0.5], [1.5, 1.5, 1.45], [0.9, 0.6, 0.2]],
    nectar = [[2, 1.1, 0.25], [1.3, 0.6, 0.12], [2.3, 1.6, 0.7]],
    iron = [[0.9, 0.85, 0.8], [0.5, 0.48, 0.5], [2.2, 1.2, 0.4]],
    foam = [[1.5, 1.9, 2.2], [0.5, 1.2, 1.7], [2, 1.7, 0.8]],
    basalt = [[0.62, 0.52, 0.42], [0.36, 0.32, 0.28], [1.3, 1.2, 1]],
    glazed = [[1.7, 1.8, 1.9], [1.2, 1.3, 1.35], [0.5, 0.8, 1.6]],
    bonechips = [[1.5, 1.4, 1.2], [1, 0.92, 0.75], [0.6, 0.5, 0.4]],
    holy = [[2.2, 2, 1.4], [1.7, 0.16, 0.26], [1.4, 1.5, 1.7]],
    crumbs = (q) => ({ bulwark: iron, bonesword: bonechips, gargoyle: basalt, gorgon: iron, seraphina: porcelain, azrael: holy, serentis: foam, gallows: iron, chick: iron, canggu: porcelain, kael: cinder, stag: brass, fawn: brass, gengjun: filings, hornet: nectar, vialbug: nectar, hound: glazed, lancer: glazed, targon: basalt })[q.kind] ?? red;
  // 羽毛一根一根扎下來，只碰斷各自落點的花。
  function pluck(x, z, radius) {
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * 2 * Math.PI, d = radius * Math.sqrt(Math.random());
      brush({ kind: 'slash', x: x + sin(a) * d, z: z + cos(a) * d, radius: 0.5 });
    }
  }
  const erupt = (area) => (foes.grove.erupt(area), brush({ kind: 'blast', x: area.x, z: area.z, radius: area.radius * 0.8 }));

  // 凱爾薩斯和鹿神的每一擊。七連斬一刀高半音，第七刀和大招最重。
  function burnt(e) {
    foes.cast(e);
    if (e.tone !== undefined) return ring('swing', { pitch: 1.1 * 2 ** (e.tone / 12), gain: 0.9 });
    if (e.thread) return;
    if (e.key === 'core') {
      gauge.blink();
      gauge.gloom(false);
      ring('thud', { pitch: 0.7, gain: 1.6 });
      ring('crack', { pitch: 0.8 });
      return feel.emit('last');
    }
    if (e.key === 'ray') return ring('charge', { pitch: 1.7, gain: 1.2 });
    if (e.flame) return ring('shatter', { pitch: 0.6, gain: 0.8 }), feel.emit('hurt');
    ring('swing', { pitch: 0.7, gain: 1.2 });
    if (!['rise', 'cleave'].includes(e.key)) return;
    const { x, z, facing, length } = e.area;
    brush({ kind: 'blast', x: x + sin(facing) * length * 0.7, z: z + cos(facing) * length * 0.7, radius: 1.3 });
    ring('thud', { gain: 1.2 });
    feel.emit('slam');
  }

  // 庚鈞和督軍的每一擊。
  function forged(e) {
    foes.cast(e);
    const { x, z, radius } = e.area;
    if (e.key === 'paw') {
      brush({ kind: 'blast', x, z, radius });
      ring('thud', { gain: 1.6 });
      ring('bell', { pitch: 0.42, gain: 1.1 });
      halt({ heavy: true, base: 4 });
      return feel.emit('slam');
    }
    if (e.key === 'field') return ring('hit', { pitch: 1.5, gain: 1 }), ring('thrust', { pitch: 1.4 });
    if (e.key === 'quake') {
      ring('bell', { pitch: 0.34, gain: 1.5 });
      ring('thud', { gain: 1.4 });
      halt({ heavy: true, base: 3 });
      return feel.emit('slam');
    }
    if (e.key === 'tips') return ring('swing', { pitch: 0.6, gain: 1.2 });
    if (e.key === 'core') {
      gauge.gloom(false);
      brush({ kind: 'blast', x, z, radius: 6 });
      ring('bell', { pitch: 0.28, gain: 2 });
      ring('thud', { pitch: 0.7, gain: 1.8 });
      ring('crack', { pitch: 0.6, gain: 1.2 });
      return feel.emit('last');
    }
    if (e.key === 'tail') {
      ring('thud', { pitch: 0.9, gain: 1.2 });
      ring('thrust', { pitch: 0.6 });
      return feel.emit('hurt');
    }
    ring(e.key === 'dash' || e.key === 'cross' ? 'swing' : 'thrust', { pitch: 0.9 * 2 ** ((e.tone ?? 0) / 12), gain: 1 });
  }

  // 塞壬提斯和鴉羽的每一擊。腳下是海，不必壓花。
  const surge = (k = 1) => rumble.water('plunge', k);
  function tidal(e) {
    foes.cast(e);
    const { x, z, radius } = e.area,
      tone = 2 ** ((e.tone ?? 0) / 12);
    if (e.key === 'moon') {
      gauge.blink();
      gauge.gloom(false);
      surge(1.5);
      ring('thud', { pitch: 0.66, gain: 1.8 });
      ring('shatter', { pitch: 0.7, gain: 1.4 });
      ring('crack', { pitch: 0.9, gain: 1.1 });
      return feel.emit('last');
    }
    if (e.key === 'lift' || e.key === 'hook') {
      surge(1.1);
      ring('swing', { pitch: e.key === 'lift' ? 0.62 : 0.8, gain: 1.3 });
      return feel.emit(e.key === 'lift' ? 'slam' : 'hurt');
    }
    if (e.key === 'thrust') return ring('thrust', { pitch: 0.82, gain: 1.2 }), surge(0.7);
    if (e.key === 'one' || e.key === 'two') return ring('swing', { pitch: 1.05 * tone, gain: 1.05 }), surge(0.35);
    if (e.key === 'left' || e.key === 'right') return ring('swing', { pitch: 0.72 * tone, gain: 1.15 }), ring('guard', { pitch: 1.7, gain: 0.35 });
    if (e.key === 'rain') return ring('thrust', { pitch: 1.5 * tone, gain: 0.7 }), pluck(x, z, radius);
    brush({ kind: 'blast', x, z, radius: radius * 0.8 });
    ring('thud', { gain: 1.3 });
    ring('bell', { pitch: e.key === 'cage' ? 0.8 : 0.6, gain: 0.9 });
    halt({ heavy: true, base: 3 });
    feel.emit('slam');
  }
  // 塔爾貢和槍騎的每一擊。塔爾貢的斧頭是石頭砸石頭，槍騎的槍又輕又脆。
  function quaking(e) {
    foes.cast(e);
    const { x, z, facing } = e.area,
      tone = 2 ** ((e.tone ?? 0) / 12);
    if (e.key === 'grave') {
      gauge.blink();
      gauge.gloom(false);
      brush({ kind: 'blast', x, z, radius: 6 });
      ring('thud', { pitch: 0.55, gain: 2 });
      ring('crack', { pitch: 0.5, gain: 1.4 });
      halt({ heavy: true, base: 5 });
      return feel.emit('last');
    }
    if (e.key === 'axe' || e.key === 'ring') {
      brush({ kind: 'blast', x, z, radius: 3 });
      ring('thud', { pitch: e.key === 'axe' ? 0.7 : 0.85, gain: 1.7 });
      ring('bell', { pitch: e.key === 'axe' ? 0.3 : 0.5, gain: 1 });
      halt({ heavy: true, base: 4 });
      return feel.emit('slam');
    }
    if (e.key === 'reave') {
      ring('swing', { pitch: 0.5, gain: 1.6 });
      ring('thud', { pitch: 0.9, gain: 1.1 });
      return feel.emit('slam');
    }
    if (e.key === 'line') brush({ kind: 'slash', radius: 0.6, x, z, toX: x + sin(facing) * 9, toZ: z + cos(facing) * 9 });
    if (e.key === 'butt' || e.key === 'push') return ring('guard', { pitch: 0.75 * tone, gain: 1.3 }), feel.emit('hurt');
    ring(e.key === 'sweep' ? 'swing' : 'thrust', { pitch: 0.92 * tone, gain: 1.1 });
  }
  const keepers = ['bulwark', 'bonesword', 'gargoyle'],
    quakers = ['targon', 'lancer'];
  const tidalKinds = ['serentis', 'gallows', 'chick'],
    ofTide = (id) => tidalKinds.includes(foe(id)?.kind);

  // 每件事對應的畫面和聲音。
  const show = {
    draw() {
      avatar.setForm('combat');
      ring('draw');
    },
    sheathe: () => avatar.setForm('relaxed'),
    slash({ clip, dur }) {
      act(clip, { duration: dur });
      look = 'plain';
      drawn = dur * 0.62;
      ring('swing', { pitch: 0.94 + Math.random() * 0.14 });
    },
    stance({ skill }) {
      const s = skillOf(skill);
      look = s.look;
      want = 1;
      clockIn = 0;
      act('SkillCharge', { duration: 0.4, fadeIn: 0.06 });
      script = s.hits.map((h, i) => ({ t: max(i ? s.hits[i - 1].at : 0.05, h.at - STROKE * CONTACT), clip: strokes[s.id][i] }));
      ring('charge', { pitch: 1.1 });
      gauge.cry(s);
    },
    launch({ dur }) {
      drawn = dur + 0.12;
      feel.punch.add(1.2);
    },
    fizzle() {
      script = [];
      want = drawn = 0;
      avatar.setForm('combat', { animate: false });
      ring('denied');
    },
    cut({ skill, last, index }) {
      // 只留一道窄痕，花叢才不會越打越禿，看起來像替怪物清了一圈空地。
      skill ? mow(0.46, 0.85, 1.3) : mow(0.34, 0.6, 1.3);
      if (!skill) return;
      const s = skillOf(skill);
      if (s.thrust && swordAt()) trail.thrust(base, tip, s.look, true, 1.6);
      ring(s.thrust ? 'thrust' : 'swing', { pitch: 1 + index * 0.06, gain: last ? 1.3 : 1 });
    },
    hit({ id, heavy, skill, last, open, ping, oiled, dull }) {
      const q = duel.foes.find((f) => f.id === id),
        point = foes.heart(id),
        out = here().sub(point).setY(0).normalize();
      point.addScaledVector(out, q.plan.body * 0.7);
      trail.mark(point, sweep, heavy, ping ? 'plain' : skill ? look : 'plain', out);
      if (!ping) {
        foes.wound(id, sweep, at, heavy);
        // 蒼骨不流血，崩下來的是白瓷。樹瘤和藤蔓由場景自己噴木屑。
        if (!q.plan.inert) foes.shards.chips(point, out, heavy ? 12 : 6, crumbs(q), q.plan.boss ? 2.4 : 1.6);
        if (oiled) foes.shards.chips(point, out, 10, oily, 2.6);
      }
      halt({ heavy, skill: !!skill, last, crit: open && !!skill });
      feel.landed({ heavy: !!skill, crit: open && !!skill, last: last && !!skill });
      if (dull) gauge.hint('dull');
      ring(ping || dull ? 'guard' : 'hit', { pitch: heavy ? 0.88 : 1.06 + Math.random() * 0.08, gain: heavy ? 1.2 : 0.9 });
      gauge.struck(id);
    },
    recoil: () => act('ParryDeflect', { duration: 0.36 }),
    // 收招硬直：劍垂著，動不了，直到系統放手。
    stiff({ time }) {
      want = 0;
      script.push({ t: clockIn + min(0.22, time * 0.5), clip: 'SkillPostStiffness', dur: time });
      gauge.stiff(time);
    },
    dodge({ way, back }) {
      const side = wrap(way - duel.hero.facing);
      want = drawn = 0;
      script = [];
      act(back ? 'DodgeBackstep' : Math.abs(side) < 0.8 ? 'DodgeForward' : 'DodgeForward', { duration: 0.417 });
      ring('dodge');
    },
    bound: () => (ring('denied'), gauge.nudge('bound')),
    tired: () => (ring('denied'), gauge.nudge('tired')),
    raise: () => act('Parry', { loop: true, fadeIn: 0.05 }),
    // 彈反：兩件兵器撞開的火花、一聲清響，敵人整個被盪開。
    parry({ id, big, final }) {
      act('ParryDeflect', { duration: 0.4 });
      const p = source(id).lerp(here(), 0.55);
      trail.mark(p, new T.Vector3(1, 0.5, 0).normalize(), true, 'silver', here().sub(p).setY(0.3).normalize());
      trail.mark(p, new T.Vector3(-1, 0.6, 0).normalize(), true, 'plain', new T.Vector3(0, 1, 0));
      foes.land(id);
      halt({ heavy: true, base: final ? 12 : big ? 9 : 7 });
      feel.emit(big ? 'last' : 'heavy');
      ring('parry', { pitch: big ? 0.86 : 1 });
      if (big) foes.shards.chips(p, here().sub(p).setY(0.6).normalize(), final ? 60 : 26, porcelain, 3.4);
      gauge.word(final ? 'final' : 'parry');
    },
    guard({ id }) {
      const p = source(id).lerp(here(), 0.6);
      trail.mark(p, new T.Vector3(1, 0.3, 0).normalize(), false, 'plain', here().sub(p).normalize());
      feel.emit('guard');
      ring('guard');
    },
    crushed() {
      act('HitStagger', { duration: 1.1 });
      ring('broken');
      gauge.word('crushed');
    },
    doom: () => gauge.word('doom'),
    hurt({ from, heavy, big, fling }) {
      const s = duel.hero.act?.kind;
      if (s === 'hurt') {
        script = [];
        want = drawn = 0;
        act('HitStagger', { duration: fling ? 0.7 : 0.46, fadeIn: 0.03 });
      }
      const out = new T.Vector3(from.x - at.x, 0, from.z - at.z).normalize();
      foes.shards.chips(here().addScaledVector(out, 0.3), out, heavy ? 22 : 12, [[2.6, 0.16, 0.12], [1.9, 0.3, 0.26]], 2);
      feel.emit(heavy ? 'slam' : 'hurt');
      // 巨劍停八格，地刺停三格。
      halt(big ? { heavy: true, base: 8 } : { heavy });
      ring('hit', { pitch: 0.78 });
      gauge.pain(wrap(atan2(from.x - at.x, from.z - at.z) - trek.at.yaw), heavy);
    },
    evade: () => gauge.word('evade'),
    // ---- 油 ----
    coat() {
      act('DrinkPotion', { duration: 0.9 });
      ring('draw', { pitch: 0.7 });
    },
    coated() {
      avatar.setForm('combat', { animate: false });
      if (swordAt()) for (const k of [0.25, 0.5, 0.75, 1]) foes.shards.chips(base.clone().lerp(tip, k), up, 5, oily, 0.9);
      ring('confirm', { pitch: 0.8 });
      gauge.word('oiled');
      host.spend('oil');
    },
    // 油用完和踩回乾地在規則裡同名，後者帶著從哪裡上來。
    dry(e) {
      if ('from' in e) return;
      ring('denied');
      gauge.hint('dry');
    },
    freed: () => (ring('shatter', { pitch: 1.5, gain: 0.7 }), foes.shards.chips(here().setY(at.y + 0.4), up, 20, [[2.4, 0.2, 0.2], [1.6, 0.1, 0.14]], 2.4), gauge.word('freed')),
    snip: ({ trap }) => (ring('shatter', { pitch: 1.6, gain: 0.6 }), foes.shards.chips(new T.Vector3(trap.x, at.y + 0.3, trap.z), up, 18, [[2.4, 0.2, 0.2], [1.6, 0.1, 0.14]], 2)),
    spring: () => (ring('tell', { pitch: 1.6 }), gauge.hint('spring')),
    chop({ trap, through }) {
      foes.grove.chop(trap);
      halt({ heavy: through });
      ring(through ? 'crack' : 'guard', { pitch: through ? 0.8 : 0.7 });
    },
    // ---- 修木傀 ----
    mending() {
      act('UseCrystal', { duration: mend.dur });
      ring('pick', { pitch: 0.8 });
    },
    mended({ id, kind }) {
      const p = foes.heart(id);
      if (kind === 'vialbug') {
        foes.shards.chips(p, up, 30, nectar, 1.2);
        ring('confirm', { pitch: 1.1 });
        gauge.voice(['餵過蜂蜜的藥罐蟲', 'Honeyed Vialbug'], ['（噴管放氣噗聲）……焦糖蜜樣本甜度合規。請勿對登錄五門之城民與行旅噴灑除蟲苦液……警訊、頻率干擾……切勿傷人……（雜訊截斷）', '(the nozzle puffs) …Caramel honey sample: sweetness compliant. Do not spray bitter pesticide on registered townsfolk and travellers… Warning, signal interference… do no harm… (cut off by static)'], mend.voice + 2.4);
        return host.deed('honeyed', id);
      }
      if (kind === 'hound') {
        foes.shards.chips(p, up, 26, glazed, 1.2);
        ring('bell', { pitch: 2.9, gain: 0.55 });
        setTimeout(() => ring('bell', { pitch: 2.9, gain: 0.4 }), 220);
        gauge.voice(['補過釉的獵犬', 'Reglazed Hound'], ['（瓷鈴兩響）……階硯臺東段矮牆無鬆動。檢出迷途新客一名，已引導返回土門安全磚線內。巡檢正常……', '(two porcelain chimes) …Stair-Ink Terrace, east low wall: nothing loose. One stray newcomer found and led back inside the Earth Gate safe line. Patrol normal…'], 5.4);
        return host.deed('glazed', id);
      }
      if (kind === 'chick') {
        foes.shards.chips(p, up, 26, foam, 1.2);
        ring('bell', { pitch: 2.4, gain: 0.7 });
        setTimeout(() => ring('bell', { pitch: 2.4, gain: 0.4 }), 260);
        gauge.voice(['穩住的雛怪', 'Settled Chick'], ['（清脆船鐘一聲）……鏡堤三號航標平潮。五紋全亮，五路貨船准予入港，祝今日歸航平——（刺耳長音切斷）', '(one clear ship’s bell) …Mirror Levee buoy three, slack water. All five marks lit. Cargo ships from all five roads may enter harbour. Safe return to you all to— (cut off by a shrill tone)'], mend.voice + 2.8);
        return host.deed('settled', id);
      }
      if (kind === 'fawn') {
        foes.shards.chips(p, up, 26, brass, 1.4);
        ring('confirm', { pitch: 1.2 });
        gauge.voice(['校準好的幼鹿', 'Calibrated Fawn'], ['（喀嗒、沙沙）……木街氣壓穩定，今日無雨。提醒阿爾登師傅，軸木林北坡木屑受潮，推車請減速三成……', '(click, rustle) …Wood Street pressure steady, no rain today. Reminder to Master Alden: the shavings on the north slope of the Axle Woods are damp. Slow the cart by three tenths…'], mend.voice + 2.4);
        return host.deed('tuned', id);
      }
      foes.shards.chips(p, up, 26, oily, 1.4);
      ring('confirm');
      gauge.voice(['修好的木傀', 'Mended Puppet'], ['……望塔街染坊靛藍布匹檢核完畢。棚布高度距銅線餘兩公釐，合規。等待第五拍……等待第五拍……', '…Tower Avenue dye shop. Indigo bolts checked. Awning two millimetres clear of the copper line. Compliant. Waiting for the fifth beat… Waiting for the fifth beat…'], mend.voice + 2.4);
      host.deed('mended', id);
    },
    reel: () => gauge.voice(['修好的木傀', 'Mended Puppet'], ['收線程序，開始。', 'Reeling procedure. Begin.'], 2.4),
    reeled: ({ id }) => (ring('shatter', { pitch: 1.5 }), foes.shards.chips(foes.heart(id), up, 40, [[2.4, 0.2, 0.2], [1.6, 0.1, 0.14]], 2.2), gauge.word('reeled')),
    yank({ id }) {
      const p = foes.heart(id);
      foes.shards.chips(p, up, 40, [[2.4, 0.2, 0.2], [1.6, 0.1, 0.14]], 2.4);
      halt({ heavy: true, base: 7 });
      ring('broken', { pitch: 1.2 });
      gauge.word('yank');
    },
    // ---- 軸木林 ----
    sever({ id, kind }) {
      foes.sever(id);
      if (kind === 'relief') return halt({ heavy: true }), ring('crack', { pitch: 1.5 });
      halt({ heavy: true, base: 8 });
      feel.emit('slam');
      ring('crack', { pitch: kind === 'burl' ? 0.8 : 1 });
      setTimeout(() => ring('shatter', { pitch: 0.7, gain: 0.7 }), 160);
      gauge.word(kind);
      host.deed(kind, id);
    },
    silence: () => gauge.hint('silence'),
    fed: ({ id }) => fighter(id) && (foes.shards.chips(foes.heart(id), up, 14, [[0.35, 0.95, 0.62], [0.2, 0.6, 0.4]], 1.4), gauge.hint('fed')),
    ward: ({ id }) => {
      const p = source(id).lerp(here(), 0.4);
      trail.mark(p, sweep, false, 'plain', here().sub(p).normalize());
      ring('guard', { pitch: 1.2 });
    },
    rise({ id }) {
      if (foe(id).kind === 'gengjun') {
        const q = foe(id),
          later = (ms, fn) => setTimeout(() => !duel.hero.dead && q.state === 'rise' && fn(), ms);
        duel.hero.lock = id;
        ring('bell', { pitch: 0.36, gain: 1.2 });
        later(1100, () => (ring('thud', { gain: 1.1 }), feel.emit('hurt')));
        later(1480, () => ring('dodge', { pitch: 0.4, gain: 1.6 }));
        later(2540, () => (foes.embers.slam(q.x, q.z, 5, false, -1), ring('thud', { pitch: 0.7, gain: 1.7 }), feel.emit('last'), brush({ kind: 'blast', x: q.x, z: q.z, radius: 5 })));
        later(2980, () => (ring('crack', { pitch: 0.5, gain: 1.5 }), ring('bell', { pitch: 0.4 }), feel.emit('slam')));
        return gauge.lord(q);
      }
      if (foe(id).kind === 'targon') {
        const q = foe(id),
          later = (ms, fn) => setTimeout(() => !duel.hero.dead && q.state === 'rise' && fn(), ms);
        duel.hero.lock = id;
        foes.quarry.release();
        ring('crack', { pitch: 0.7, gain: 1.3 });
        // 鏈子一根一根斷，膝蓋離地，最後把斧頭拔起來。
        for (const ms of [420, 760, 1050]) later(ms, () => (ring('bell', { pitch: 0.9, gain: 0.8 }), ring('shatter', { pitch: 0.7, gain: 0.6 }), feel.emit('hurt')));
        later(1900, () => (ring('thud', { pitch: 0.6, gain: 1.5 }), foes.embers.slam(q.x, q.z, 3.4, false, -1), feel.emit('slam')));
        later(3300, () => (ring('bell', { pitch: 0.34, gain: 1.3 }), ring('draw', { pitch: 0.5, gain: 1.4 })));
        later(3900, () => (ring('thud', { pitch: 0.5, gain: 1.8 }), foes.embers.slam(q.x, q.z, 5, false, -1), feel.emit('last')));
        return gauge.lord(q);
      }
      if (foe(id).kind === 'serentis') {
        const q = foe(id),
          later = (ms, fn) => setTimeout(() => !duel.hero.dead && q.state === 'rise' && fn(), ms),
          swell = (k, high) => (foes.surf.splash(q.x, q.z, k), high && foes.surf.column(q.x, q.z, 1.8, high, 160));
        duel.hero.lock = id;
        ring('bell', { pitch: 0.5, gain: 0.8 });
        surge(0.8);
        swell(1);
        later(380, () => (swell(2.4, 7), surge(1.5), ring('dodge', { pitch: 0.45, gain: 1.4 }), feel.emit('slam')));
        later(1250, () => swell(1.2, 3.4));
        later(2100, () => ring('draw', { pitch: 0.7, gain: 1.6 }));
        later(3700, () => (swell(1.7), surge(1), ring('bell', { pitch: 0.42, gain: 1.4 }), ring('thud', { pitch: 0.8, gain: 1.3 }), feel.emit('last')));
        return gauge.lord(q);
      }
      if (foe(id).kind === 'kael') {
        ring('dodge', { pitch: 0.5, gain: 1.4 });
        const q = foe(id);
        setTimeout(() => (foes.embers.slam(q.x, q.z, 4), ring('thud', { pitch: 0.9, gain: 1.5 }), feel.emit('last')), 950);
        setTimeout(() => (ring('crack', { pitch: 1.3, gain: 1.2 }), feel.emit('slam')), 1750);
        // 關閥時背對著空地，鏡頭自己轉過去看他落下來。
        duel.hero.lock = id;
        return gauge.lord(q);
      }
      foes.grove.release();
      feel.emit('slam');
      ring('crack', { pitch: 0.8, gain: 1.3 });
      setTimeout(() => (ring('thud', { pitch: 0.8, gain: 1.4 }), feel.emit('last')), 1650);
      gauge.lord(foe(id));
    },
    roar: () => (feel.emit('slam'), ring('crack', { pitch: 0.7, gain: 1.3 })),
    begin({ id, name, last }) {
      if (last && ['kael', 'gengjun', 'serentis', 'targon'].includes(foe(id).kind)) gauge.gloom(true);
      ring('thud', { gain: last ? 1.2 : 0.6 });
      if (last) gauge.cry({ name, look: 'red' });
    },
    omen: (e) => foes.omen(e),
    shift: (e) => foes.shift(e),
    // 判定前十格，刀口閃一道冷光。
    glint: ({ id }) => (foes.glint(id), ring('tell', { pitch: 1.5, gain: 0.7 })),
    smash(e) {
      foes.smash(e);
      if (ofTide(e.id)) return tidal(e);
      if (quakers.includes(foe(e.id).kind)) return quaking(e);
      if (['gengjun', 'hornet', 'vialbug'].includes(foe(e.id).kind)) return forged(e);
      if (foe(e.id).kind !== 'canggu') return burnt(e);
      if (!e.blade) {
        erupt(e.area);
        ring('crack', { pitch: 1.2, gain: 0.8 });
        return feel.emit('hurt');
      }
      ring('swing', { pitch: 0.6, gain: 1.2 });
      if (e.move === 'cleave') {
        const { x, z, facing, length } = e.area,
          p = { x: x + sin(facing) * length * 0.8, z: z + cos(facing) * length * 0.8 };
        foes.shards.chips(new T.Vector3(p.x, at.y + 0.2, p.z), up, 30, porcelain, 3);
        brush({ kind: 'blast', ...p, radius: 1.4 });
        ring('thud', { gain: 1.2 });
        feel.emit('slam');
      }
    },
    // ---- 鳴鉚嶺 ----
    ringing: (e) => (foes.cast(e), ring('bell', { pitch: 0.62 })),
    // 礦刺一波比一波高半音。
    ore(e) {
      foes.cast(e);
      if (!e.tone) foes.smash(e);
      ring('thud', { pitch: 0.8 * 2 ** (e.tone / 12), gain: 1.2 });
      ring(e.look === 'rock' ? 'crack' : 'shatter', { pitch: 0.8 * 2 ** (e.tone / 12), gain: 0.5 });
      if (e.end) feel.emit('hurt');
    },
    charge: (e) => (foes.cast(e), ring('charge', { pitch: e.move === 'sting' ? 1.4 : 0.7 })),
    volley: (e) => (foes.cast(e), ring('swing', { pitch: 0.9, gain: 1.2 }), ring('shatter', { pitch: 1.3, gain: 0.5 })),
    gale(e) {
      foes.cast(e);
      const { x, z, facing, radius } = e.area;
      for (const k of [0.35, 0.7]) brush({ kind: 'blast', x: x + sin(facing) * radius * k, z: z + cos(facing) * radius * k, radius: 2 + 3 * k });
      ring('dodge', { pitch: 0.42, gain: 1.8 });
      ring('shatter', { pitch: 0.7, gain: 0.9 });
      feel.emit('slam');
    },
    shutter: (e) => (foes.cast(e), ring('bell', { pitch: 0.55, gain: 1.2 }), gauge.hint('shutter')),
    soar: (e) => (foes.cast(e), ring('dodge', { pitch: 0.4, gain: 1.7 }), feel.emit(e.id === 'serentis' ? 'last' : 'slam'), e.id === 'serentis' && surge(1.3), gauge.hint({ serentis: 'moonrise', gallows: 'dirge', targon: 'tomb' }[e.id] ?? 'soar')),
    meteor: (e) => (foes.cast(e), ring('charge', { pitch: 0.45, gain: 1.4 })),
    flash: () => gauge.blink(),
    hush5: () => rumble.duck(0.25),
    wave: ({ trap }) => (foes.trap(trap), trap.look === 'water' ? surge(1.2) : trap.look === 'sand' ? (ring('dodge', { pitch: 0.4, gain: 1.4 }), gauge.hint('sandwave')) : gauge.hint('wave')),
    gravity: ({ trap }) => (foes.trap(trap), ring('charge', { pitch: 0.35, gain: 1.4 }), gauge.hint(duel.hero.bracers ? 'gravityEased' : 'gravity')),
    clip: (e) => {
      const p = new T.Vector3(e.trap.x, at.y + 0.7, e.trap.z);
      foes.shards.chips(p, up, e.through ? 20 : 9, filings, 3);
      halt({ heavy: !!e.through });
      ring(e.through ? 'shatter' : 'guard', { pitch: e.through ? 1.2 : 1.4 });
    },
    hum: (e) => (ofTide(e.id) && foes.cast(e), ring('tell', { pitch: 0.55, gain: 1.2 })),
    infuse: (e) => (foes.cast(e), ring('shatter', { pitch: 0.9 }), ring('charge', { pitch: 0.8 }), feel.emit('slam'), gauge.hint('infuse')),
    sober: () => gauge.hint('sober'),
    uncork: (e) => (foes.cast(e), ring('shatter', { pitch: 1.3 }), halt({ heavy: true, base: 7 }), gauge.word('uncork')),
    haul: () => gauge.hint('haul'),
    drip: (e) => (foes.cast(e), ring('pick', { pitch: 0.6 })),
    dripped: (e) => (foes.cast(e), ring('charge', { pitch: 1.3, gain: 0.8 })),
    spilt: () => ring('shatter', { pitch: 1.4, gain: 0.7 }),
    spill: (e) => (foes.cast(e), ring('shatter', { pitch: 1, gain: 0.7 }), gauge.hint('spill')),
    clog({ id, by }) {
      foes.cast({ type: 'clog', id });
      ring('shatter', { pitch: 0.8 });
      ring('guard', { pitch: 0.6 });
      gauge.word('clog');
      gauge.voice(['餵過蜂蜜的藥罐蟲', 'Honeyed Vialbug'], ['……焦糖蜜樣本甜度合規，請勿傷及城民行旅——啵！', '…Caramel honey sample: sweetness compliant. Please do not harm townsfolk or travellers— Pop!'], 4.2);
      host.deed('clogged', by);
    },
    toll: () => (ring('tell', { pitch: 2, gain: 0.6 }), duel.hero.bracers || duel.hero.plugs > 0 || gauge.hint('toll')),
    resonate({ deaf }) {
      ring('bell', { pitch: 1.6, gain: deaf ? 0.25 : 1.2 });
      ring('shatter', { pitch: 1.9, gain: deaf ? 0.15 : 0.8 });
      if (deaf) return;
      want = drawn = 0;
      script = [];
      act('StatusParalysis', { duration: 1.5 });
      foes.shards.chips(here(), up, 22, filings, 2.4);
      feel.emit('slam');
      gauge.word('deafened');
    },
    plugs() {
      act('DrinkPotion', { duration: 0.7 });
      ring('pick', { pitch: 1.2 });
      host.spend('plugs');
      gauge.word('plugged');
    },
    // ---- 鏡堤 ----
    swim({ drawn: armed, from }) {
      if (armed) {
        script = [];
        want = drawn = 0;
        avatar.setForm('relaxed');
        ring('draw', { pitch: 0.8, gain: 0.6 });
      }
      if (from !== 'swim') gauge.hint(duel.tide.fallen ? (duel.hero.kit.salt || duel.hero.kit.straps ? 'overboard' : 'adrift') : 'swim');
    },
    ice: () => rumble.water('freeze', 1),
    floe({ floe, curved, still }) {
      foes.mirror.froze(floe, curved);
      // 冰結起來時把底下的蓮葉壓進水裡，冰化了再浮上來。
      brush({ x: floe.x + (floe.lead?.x ?? 0), z: floe.z + (floe.lead?.z ?? 0), kind: 'step', radius: 1.3 * floe.size });
      rumble.water('freeze', curved ? 1.6 : still ? 0.5 : 0.9);
      if (curved) ring('shatter', { pitch: 2.1, gain: 0.35 });
    },
    crackle({ floe }) {
      const far = hypot(floe.x - at.x, floe.z - at.z);
      if (far < 9) rumble.water('crackle', 1 - far / 10);
    },
    unstrapped: () => (ring('denied'), gauge.hint('unstrapped')),
    loaded: () => (ring('confirm', { pitch: 1.2 }), rumble.water('freeze', 1.4), gauge.word('loaded')),
    low: () => (ring('warn'), gauge.hint('reserve')),
    spent: ({ floes }) => (ring('broken', { pitch: 1.5, gain: 0.8 }), foes.mirror.shatter(floes)),
    soaked: () => (ring('denied'), gauge.hint('soaked')),
    wash({ to }) {
      script = [];
      want = drawn = 0;
      surge(1.2);
      gauge.hint('washed');
      api.wash?.(to);
    },
    hooked({ to }) {
      ring('swing', { pitch: 0.6, gain: 0.8 });
      gauge.word('hooked');
      api.wash?.(to);
    },
    salted({ how }) {
      host.spend(how === 'strap' ? 'straps' : 'salt');
      ring('shatter', { pitch: 1.7, gain: 0.7 });
      rumble.water('freeze', 1.8);
      foes.shards.chips(here().setY(LEVEL + 0.5), up, how === 'rescue' ? 46 : 16, foam, how === 'rescue' ? 4 : 1.6);
      if (how !== 'load') gauge.word(how === 'rescue' ? 'refrozen' : 'strapped');
      if (how === 'rescue') feel.emit('slam');
    },
    novent: ({ why }) => (ring('denied'), gauge.hint(why === 'low' ? 'ventLow' : 'ventNone')),
    frozen(e) {
      foes.cast(e);
      act('GroundSlam', { duration: 0.5 });
      ring('shatter', { pitch: 0.9, gain: 1.2 });
      rumble.water('freeze', 2.4);
      halt({ heavy: true, base: 5 });
      feel.emit('slam');
      gauge.word('pillar');
    },
    crest({ trap }) {
      foes.trap(trap);
      ring('swing', { pitch: (trap.look === 'probe' ? 1.3 : 0.9) * 2 ** ((trap.tone ?? 0) / 12), gain: trap.look === 'probe' ? 0.45 : 0.8 });
      if (trap.tall) surge(1.2);
      if (trap.look === 'probe') gauge.hint('probe');
    },
    skid(e) {
      foes.cast(e);
      ring('shatter', { pitch: 1.1, gain: 1.1 });
      ring('thud', { gain: 1.2 });
      surge(0.9);
      halt({ heavy: true, base: 7 });
      feel.emit('last');
      gauge.word('skid');
    },
    leap: (e) => (foes.cast(e), ring('dodge', { pitch: 0.8 }), surge(0.4)),
    chakram: (e) => (foes.cast(e), ring('swing', { pitch: 0.55, gain: 1.5 }), surge(0.8), gauge.hint(duel.tide.boots ? 'chakram' : 'chakramBare')),
    mirage: (e) => (foes.cast(e), surge(0.8)),
    appear: (e) => (foes.cast(e), surge(0.7), ring('tell', { pitch: 1.3, gain: 0.6 })),
    implode(e) {
      foes.cast(e);
      surge(1.5);
      ring('thud', { pitch: 0.8, gain: 1.5 });
      if (e.pillar) ring('shatter', { pitch: 0.75, gain: 1.3 });
      if (e.shield) gauge.word('sheltered');
      feel.emit(e.shield ? 'guard' : 'slam');
    },
    dive: (e) => (foes.cast(e), rumble.duck(0.3), ring('dodge', { pitch: 1.3, gain: 1.3 })),
    drizzle: (e) => foes.cast(e),
    shatter({ floes }) {
      foes.mirror.shatter(floes);
      if (floes.length) ring('shatter', { pitch: 1, gain: 1.1 });
    },
    plunged: () => (surge(1.4), feel.emit('slam')),
    orb: ({ trap }) => (foes.trap(trap), ring('tell', { pitch: trap.pure ? 1.9 : 1.5, gain: 0.7 }), trap.pure || gauge.hint(trap.lord ? 'orbDrawn' : 'orb')),
    rupture(e) {
      foes.cast(e);
      const { x, z } = e.trap;
      brush({ kind: 'blast', x, z, radius: 1.8 });
      ring('shatter', { pitch: 0.85, gain: 1.1 });
      rumble.water('freeze', 2);
      feel.emit('hurt');
    },
    overload: (e) => (foes.cast(e), ring('charge', { pitch: 0.5, gain: 1.4 }), feel.emit('slam'), gauge.hint('overload')),
    quench(e) {
      foes.cast(e);
      ring('shatter', { pitch: 0.7, gain: 1.2 });
      rumble.water('plunge', 0.9);
      halt({ heavy: true, base: 7 });
      gauge.word('quenched');
      gauge.voice(['穩住的雛怪', 'Settled Chick'], ['鏡堤三號航標平潮——', 'Mirror Levee buoy three, slack water—'], 2.8);
      host.deed('doused', e.by);
    },
    // ---- 階硯臺 ----
    // 斧刃刮地，音調一路往上爬。
    scrape(e) {
      foes.cast(e);
      for (let k = 0; k < 8; k++) setTimeout(() => foe(e.id)?.state === 'attack' && ring('guard', { pitch: 0.5 * 2 ** ((k - 4) / 12), gain: 0.35 + 0.07 * k }), k * 160);
      gauge.hint('scrape');
    },
    resound: (e) => (foes.cast(e), ring('tell', { pitch: 1.9, gain: 1.2 }), gauge.hint('resound')),
    sink: (e) => (foes.cast(e), ring('dodge', { pitch: 0.36, gain: 1.5 }), gauge.hint(duel.hero.treads ? 'sinkEased' : 'sink')),
    steam: (e) => (foes.cast(e), rumble.steam(0.5), ring('shatter', { pitch: 0.5, gain: 0.6 })),
    quaked({ braced }) {
      ring('crack', { pitch: 0.9 });
      feel.emit('slam');
      braced || gauge.word('quaked');
    },
    spared: () => gauge.word('spared'),
    rally: (e) => (foes.cast(e), ring('bell', { pitch: 1.7, gain: 0.9 }), e.pack.length && gauge.hint('rally')),
    trip(e) {
      foes.cast(e);
      halt({ heavy: true, base: 7 });
      ring('broken', { pitch: 1.3 });
      ring('bell', { pitch: 2.9, gain: 0.5 });
      gauge.word('tripped');
      gauge.voice(['補過釉的獵犬', 'Reglazed Hound'], ['已引導返回土門安全磚線內——', 'Led back inside the Earth Gate safe line—'], 2.8);
      host.deed('tripped', e.by);
    },
    stone(e) {
      foes.quarry.moved(e.id);
      if (e.how === 'lift' || e.how === 'take') {
        avatar.setForm('relaxed');
        want = drawn = 0;
        script = [];
        ring('pick', { pitch: 0.6, gain: 0.9 });
        if (e.how === 'lift') gauge.hint('carry');
      } else ring('thud', { pitch: e.how === 'load' ? 0.95 : 1.2, gain: e.how === 'load' ? 1.1 : 0.7 });
      if (e.how === 'drop') return foes.embers.slam(at.x + sin(duel.hero.facing), at.z + cos(duel.hero.facing), 0.7, false, -1), e.lost && gauge.hint('stoneLost');
      if (!e.bridge) return;
      // 籃子一沉，橋面就跟著動。
      ring('bell', { pitch: e.level ? 0.62 : 0.44, gain: 0.8 });
      setTimeout(() => (ring('thud', { pitch: 0.6, gain: 1.2 }), feel.emit('hurt')), 700);
      e.level ? gauge.word('level') : gauge.hint(e.load > e.need ? 'heavy' : e.load ? 'light' : 'bare');
    },
    laden: () => (ring('denied'), gauge.hint('laden')),
    pinned({ id, open }) {
      foes.quarry.pinned(id);
      act('GroundSlam', { duration: 0.6 });
      ring('guard', { pitch: 0.8, gain: 1.3 });
      ring('bell', { pitch: 0.7 + 0.12 * open, gain: 1 });
      halt({ heavy: true, base: 4 });
      gauge.word('pinned');
      host.deed('bridge', id);
    },
    pried: () => (foes.quarry.burst(), ring('crack', { pitch: 0.6, gain: 1.4 }), feel.emit('last')),
    pattens() {
      act('DrinkPotion', { duration: 0.7 });
      ring('pick', { pitch: 0.7 });
      host.spend('pattens');
      gauge.word('shod');
    },
    // ---- 古窯 ----
    sear: () => (ring('denied'), gauge.hint('sear')),
    hiss: () => (ring('tell', { pitch: 0.6, gain: 1.1 }), duel.kiln.shelter || gauge.hint('hiss')),
    vent: () => (ring('thud', { pitch: 1.2, gain: 0.9 }), feel.emit('hurt')),
    sealed: () => (ring('thud', { pitch: 0.7, gain: 1.4 }), feel.emit('last'), gauge.hint('sealed')),
    gush({ x, z, lord }) {
      foes.kiln.gush({ x, z });
      ring('shatter', { pitch: 0.6, gain: 0.8 });
      if (lord) feel.emit('slam');
    },
    salve() {
      act('DrinkPotion', { duration: 0.833 });
      ring('pick', { pitch: 0.8 });
      host.spend('salve');
      gauge.word('cooled');
    },
    slip: (e) => ofTide(e.id) ? (foes.cast(e), ring('thrust', { pitch: 0.6, gain: 1.4 }), surge(0.8), feel.punch.add(6)) : (foes.cast(e), ring('swing', { pitch: 1.7, gain: 1.4 }), feel.punch.add(7), setTimeout(() => ring('thud', { pitch: 0.8 }), 340)),
    flare: (e) => (foes.cast(e), ring('parry', { pitch: 1.5, gain: 0.8 })),
    fling: (e) => (foes.cast(e), ring('swing', { pitch: 0.75, gain: 1.2 })),
    vanish: (e) => (foes.cast(e), feel.punch.add(9), feel.emit('slam'), ring('thud', { pitch: 0.7, gain: 1.4 })),
    streak: (e) => (foes.cast(e), ring('swing', { pitch: 1.5, gain: 0.8 })),
    plunge: (e) => (foes.cast(e), rumble.duck(0.25)),
    threads: (e) => (foes.cast(e), ring('shatter', { pitch: 0.5, gain: 1.3 }), feel.emit('slam')),
    blaze: ({ trap }) => foes.trap(trap),
    well: ({ trap }) => (foes.trap(trap), ring('charge', { pitch: 0.6 }), gauge.hint('well')),
    collapse: (e) => (foes.cast(e), brush({ kind: 'blast', x: e.trap.x, z: e.trap.z, radius: e.trap.r * 0.8 }), ring('shatter', { pitch: 0.6, gain: 1.2 }), feel.emit('slam')),
    // 塞壬提斯刺完停的那一下只是倒鉤要往回帶，不會還擊。
    brace: (e) => (foes.cast(e), ring('guard', { pitch: 1.4 }), gauge.hint(e.id === 'serentis' ? 'hook' : 'brace')),
    riposte: (e) => (foes.cast(e), ring('parry', { pitch: 0.7 })),
    mirror({ id }) {
      foes.cast({ type: 'mirror', id, at });
      act('ParryDeflect', { duration: 0.4 });
      halt({ heavy: true, base: 8 });
      ring('parry', { pitch: 1.3 });
      gauge.word('mirror');
    },
    call: () => (ring('tell', { pitch: 1.8 }), gauge.hint('call')),
    called: ({ stag }) => stag && (ring('tell', { pitch: 0.7, gain: 1 }), gauge.hint('called')),
    hush: () => (ring('confirm', { pitch: 1.5 }), gauge.word('hush')),
    jam: () => gauge.voice(['校準好的幼鹿', 'Calibrated Fawn'], ['推車請減速三成——', 'Slow the cart by three tenths—'], 2.6),
    renew: ({ id }) => foes.kiln.heart(id) && ring('guard', { pitch: 1.6, gain: 0.3 }),
    seize(e) {
      if (e.id !== 'gallows') return ring('crack', { pitch: 1.4 }), gauge.word('seized');
      foes.cast(e);
      ring('broken', { pitch: 0.7, gain: 1.2 });
      gauge.word('caged');
    },
    thorns: ({ trap }) => (foes.trap(trap), ring('crack', { pitch: 1.3 })),
    pillar: ({ trap }) => foes.trap(trap),
    erupt: () => (feel.emit('slam'), ring('thud', { gain: 1.1 })),
    detonate({ count, x, z }) {
      if (!count) return;
      halt({ heavy: true, base: 6 });
      feel.emit('last');
      brush({ kind: 'blast', x, z, radius: 6 });
      ring('shatter', { pitch: 0.55, gain: 1.3 });
      ring('crack', { pitch: 0.7 });
    },
    death() {
      script = [];
      want = drawn = 0;
      fallen = 0.001;
      act('LowHpKneel', { duration: 1.2 });
      feel.emit('slam');
    },
    potion({ id }) {
      act('DrinkPotion', { duration: 0.833 });
      ring('pick');
      host.spend(id);
    },
    // 結晶：喊出「Heal」，晶體碎在手裡，血條一口氣補上。
    cured() {
      host.spend('cure');
      if (!duel.hero.act) act('UseCrystal', { duration: 0.75 });
      foes.shards.chips(here().add({ x: 0, y: 0.4, z: 0 }), up, 40, [[0.5, 1.6, 0.8], [1.2, 2.4, 1.4], [0.3, 1.1, 0.6]], 1.8);
      ring('crystal', { pitch: 1.25 });
      gauge.word('cured');
    },
    shrug: () => (ring('confirm', { pitch: 1.6, gain: 0.5 }), gauge.word('shrugged')),
    // 空心果落地，裡頭的鐵砂嘩啦響一陣。
    nut({ x, z, id }) {
      host.spend('nut');
      act('UseCrystal', { duration: 0.45 });
      for (let k = 0; k < nut.hold * 2; k++) setTimeout(() => ring('pick', { pitch: 1.5 + 0.25 * (k % 3), gain: 0.35 }), 420 + k * 480);
      foes.shards.chips(here().set(x, at.y + 0.15, z), up, 10, brass, 0.9);
      gauge.hint(id ? 'nutHeard' : 'nutLost');
    },
    // 寒氣噴上燒紅的甲片，一片一片裂開。
    shock({ id }) {
      act('GroundSlam', { duration: 1 });
      ring('shatter', { pitch: 0.8, gain: 1.3 });
      ring('thud', { gain: 1.2 });
      rumble.water('freeze', 2.4);
      foes.shards.chips(source(id), up, 60, [[1.1, 1.7, 2.1], [2.4, 1.6, 0.5], [1.8, 2.1, 2.3]], 4);
      halt({ heavy: true, base: 5 });
      feel.emit('slam');
      gauge.word('brittle');
    },
    gap({ x, z }) {
      act('GroundSlam', { duration: 0.5 });
      ring('shatter', { pitch: 1.2, gain: 1.1 });
      rumble.water('freeze', 2);
      foes.shards.chips(here().set(x, at.y + 0.4, z), up, 40, foam, 3);
      gauge.word('gapped');
    },
    stride: ({ on }) => on && gauge.hint('stride'),
    crystal({ id }) {
      host.spend(id);
      if (!duel.hero.act) act('UseCrystal', { duration: 0.75 });
      foes.shards.chips(here().add({ x: 0, y: 0.4, z: 0 }), up, 46, [[1.6, 0.5, 1.2], [2.4, 1.1, 1.9], [1.1, 0.3, 0.8]], 1.8);
      ring('crystal');
      gauge.word('heal');
    },
    lock: () => ring('confirm', { pitch: 1.3 }),
    alert: () => ring('tell', { pitch: 1.2, gain: 0.6 }),
    wind(e) {
      foes.wind(duel.foes.find((q) => q.id === e.id), e);
      ring('tell', { pitch: e.crush ? 0.8 : 1, gain: e.crush ? 1.3 : 0.8 });
    },
    blow({ id, move, last }) {
      const q = duel.foes.find((f) => f.id === id);
      foes.land(id);
      if (move === 'mist') return last ? undefined : (foes.cast({ type: 'mist', id, facing: q.facing }), ring('dodge', { pitch: 1.5, gain: 0.9 }));
      if (keepers.includes(q.kind)) {
        // 塔裡的守衛又重又硬，每一下銅橋都有回音。
        const heavy = ['cleave', 'bash', 'dive', 'pounce', 'slam'].includes(move);
        ring(heavy ? 'thud' : 'swing', { pitch: heavy ? 0.7 : 0.95, gain: 1.3 });
        if (heavy) (ring('bell', { pitch: 0.5, gain: 0.5 }), feel.emit('hurt'));
        return;
      }
      ring(q.kind === 'shears' ? 'swing' : 'thrust', { pitch: 0.8 });
    },
    drop: ({ id }) => (foes.drop(id), gauge.gloom(false)),
    stagger({ id, why }) {
      if (!['broken', 'jammed', 'blown', 'mirrored', 'crushed'].includes(why)) return;
      if (why !== 'mirrored') gauge.word(why === 'crushed' ? 'buried' : why);
      ring('broken', { pitch: 1.2 });
      foes.land(id);
    },
    escape: ({ trap }) => (foes.trap(trap), ring('dodge', { pitch: 0.8 })),
    net: ({ trap }) => foes.trap(trap),
    clear: ({ trap }) => foes.clear(trap),
    burst: ({ trap }) => (trap && brush({ kind: 'blast', x: trap.x, z: trap.z, radius: 2.6 }), feel.emit('slam'), ring('shatter', { pitch: 0.7 })),
    defuse: () => ring('shatter', { pitch: 1.2 }),
    snared: () => (ring('broken', { pitch: 1.4 }), gauge.nudge('bound')),
    kill(e) {
      const lost = foe(e.id);
      if (lost.plan.crowned) crownCues.finish(lost), host.deed('crown', e.id);
      else if (lost.plan.boss) {
        gauge.word('slain');
        for (const k of [0, 1, 2]) setTimeout(() => foes.shards.chips(here().add({ x: 0, y: 2 + k, z: 0 }), up, 40, crumbs(lost), 4), 200 + k * 160);
        host.deed(lost.kind, e.id);
      }
      setTimeout(() => ring('shatter'), 200);
      halt({ heavy: true, base: 7 });
      feel.emit('last');
      host.earn({ ...e, name: duel.foes.find((q) => q.id === e.id).plan.name, level: duel.foes.find((q) => q.id === e.id).level });
    },
  };

  // 通往下一層的門。
  const beyond = spireAt(0, -40);
  const crownCues = createCrownCues({ duel, foes, gauge, feel, ring, halt, rumble, act, at: () => at, deed: (kind, id) => host.deed(kind, id) });
  const fighter = (id) => !['bound', 'dead'].includes(foe(id).state);

  // 沿刀刃取樣，算出刀正往哪裡走。
  function trace(dt) {
    const held = swordAt(),
      // 塗著油的刀刃泛一層琥珀色，快用完時一明一滅。
      { oil } = duel.hero,
      wet = oil > 0 && !want ? (oil < 15 ? 0.16 + 0.12 * sin(oil * 7) : 0.3) : 0,
      aimAt = want || wet;
    if (wet && drawn <= 0 && shine < 0.4) look = 'oil';
    shine += (aimAt - shine) * (1 - Math.exp(-(want ? 14 : 6) * dt));
    glow.visible = !!held && shine > 0.02;
    if (!held) return trail.end();
    if (glow.visible) {
      const l = base.distanceTo(tip);
      glow.position.copy(base).lerp(tip, 0.5);
      glow.quaternion.setFromUnitVectors(up, tip.clone().sub(base).normalize());
      glow.scale.set(1, l * 1.04, 1);
      glow.material.uniforms.tint.value.set(looks[look].color);
      glow.material.uniforms.power.value = shine * (0.85 + 0.15 * sin(performance.now() / 45));
    }
    if (old.distanceToSquared(tip) > 1e-4) sweep.copy(tip).sub(old).normalize();
    old.copy(tip);
    if (drawn > 0) trail.sample(base, tip, look);
    else trail.end();
  }

  function supply() {
    duel.supply();
  }
  let warned = 0,
    zone = null,
    fought = 0;
  const api = {
    // 這一陣子磨掉的耐久，取走就歸零。
    chipped() {
      const n = duel.hero.chipped;
      duel.hero.chipped = 0;
      return n;
    },
    duel,
    foes,
    feel,
    rumble,
    // 坐在礦車上時由 journey.js 提供車的狀態。
    ride: null,
    // 被暗潮捲走時由 glide.js 送回去。
    wash: null,
    get dead() {
      return duel.hero.dead;
    },
    // 附近有怪物或已經拔劍：滑鼠左鍵是攻擊。
    get hot() {
      return duel.hero.armed || duel.engaged || (!safe(at) && duel.foes.some((q) => q.state !== 'dead' && hypot(q.x - at.x, q.z - at.z) < 18));
    },
    get audio() {
      return context;
    },
    get engaged() {
      return duel.engaged;
    },
    // 打完以後那幾秒的收場，以及通往下一層的門開了多少。
    get finale() {
      return crownCues;
    },
    // 鎖定的目標，鏡頭跟著它。
    get focus() {
      // 首領縮進蛋裡：鏡頭先看蛋合起來，再抬頭看巨劍的銅箍斷開、劍飛出去，最後低頭回到蛋上，交還給玩家。
      // 玩家已經動手處理蛋旁邊的東西，就不再佔著鏡頭。
      const { stage, egg } = duel.raid;
      if (stage === 'egg' && egg.t < glance.back) {
        if (egg.t > glance.from && ['tend', 'drink'].includes(duel.hero.act?.kind)) egg.busy = true;
        if (!egg.busy) {
          const up = !host.quiet() && egg.t > glance.from && egg.t < glance.to;
          return { ...(up ? beyond : { x: heart.x, z: heart.z }), wide: true, tall: 6.35, gaze: up ? gazeAt(hypot(beyond.x - at.x, beyond.z - at.z)) : 0, loft: true };
        }
      }
      // 打贏以後門一開，鏡頭轉過去看那道光落在門前，看完就交還給玩家。
      const { end } = crownCues;
      if (duel.raid.stage === 'over' && end && end.t > after.door && end.t < after.door + 5.6) return { ...beyond, wide: true, tall: 6.35, gaze: 0.13, loft: true };
      const q = duel.hero.lock && duel.foes.find((f) => f.id === duel.hero.lock);
      // 雙翼破殼的前兩秒打不到牠，牠也不會出手。鏡頭趁這時抬起來，看風暴撕開、底盤露出來。
      const gaze = duel.raid.form === 2 && q?.state === 'rise' && q.t > 0.25 && q.t < 2.5 ? 0.34 : 0;
      return q ? { x: q.x, z: q.z, wide: !!q.plan.boss, tall: q.plan.tall, gaze, loft: !!q.plan.crowned } : null;
    },
    wake,
    ring,
    // 玩家的動作。go 是方向鍵指的方向，沒有按時為 null。
    command(name, go = null) {
      wake();
      if (name === 'coat' && !safe(at) && !duel.hero.kit.oil) {
        gauge.hint(host.flask() ? 'empty' : 'flask');
        ring('denied');
        return false;
      }
      // 在海上，同一個鍵是裝冷鹽；沒有靴子就綁上綁帶。
      if (name === 'salve' && inSea(at)) {
        const { boots, strap } = duel.tide,
          { kit } = duel.hero;
        if (duel.do('salt')) return true;
        gauge.hint(boots ? (kit.salt ? 'saltFull' : 'saltNone') : strap > 0 ? 'strapOn' : 'strapNone');
        ring('denied');
        return false;
      }
      // 在階硯臺的沙地上，同一個鍵是綁木屐板。
      if (name === 'salve' && zoneOf(at) === 'W05') {
        if (duel.do('salve')) return true;
        gauge.hint(duel.hero.treads ? 'treadsOn' : duel.hero.pattens > 0 ? 'pattensOn' : 'pattens');
        ring('denied');
        return false;
      }
      // 圓廳裡：Switch、代釘、總攻或第五聲。
      if (['switch', 'wedge', 'rush', 'fifth'].includes(name)) return inHall(at) && duel.raid.stage !== 'idle' ? duel.order(name) : false;
      // 潑水結冰只在圓廳裡用得上。
      if (name === 'vent' && inHall(at)) return duel.do('vent');
      if (name === 'vent') return (inSea(at) || (['W01', 'W04'].includes(zoneOf(at)) && duel.engaged)) && !indoors(at) && duel.tide.boots ? (duel.do('vent'), true) : false;
      if (name === 'cure' || name === 'nut') {
        if (duel.do(name)) return true;
        const { kit, toss } = duel.hero;
        gauge.hint(name === 'cure' ? (kit.cure ? 'cureIdle' : 'cureNone') : !kit.nut ? 'nutNone' : toss > 0 ? 'nutWait' : 'nutHere');
        ring('denied');
        return false;
      }
      // 在鳴鉚嶺，同一個鍵是塞耳栓。
      if (name === 'salve' && inRing(at) ? !duel.hero.kit.plugs && !duel.hero.bracers : name === 'salve' && !duel.hero.kit.salve) return gauge.hint(inRing(at) ? 'plugs' : 'salve'), ring('denied'), false;
      if (safe(at) && !['potion', 'crystal'].includes(name)) {
        // 城裡是安全區，拔不了劍。
        if (['attack', 'skill', 'burst'].includes(name)) gauge.shield();
        return false;
      }
      if (name === 'skill') return duel.do('skill', go, duel.poseOf(go));
      if (name === 'burst') return duel.do('skill', go, 'horizontal_square');
      if (name === 'guard-off') {
        const on = duel.hero.guard;
        duel.do('guard', false);
        if (on && !duel.hero.act) avatar.setForm('combat', { animate: false });
        return true;
      }
      if (name === 'guard') return duel.do('guard', true);
      if (name === 'coat') return duel.do('coat');
      return duel.do(name, go);
    },
    // 走一格。回傳規則要主角怎麼動。
    step(dt, position, input) {
      at = { ...position };
      tread();
      const flow = pause > 0 ? 0 : dt;
      pause = max(0, pause - dt);
      const guarded = duel.hero.guard,
        wish = duel.step(flow, position, input);
      if (flow) {
        clockIn += flow;
        drawn = max(0, drawn - flow);
        while (script.length && clockIn >= script[0].t) {
          const s = script.shift();
          act(s.clip, { duration: s.dur ?? STROKE, fadeIn: 0.04 });
        }
      }
      if (guarded && !duel.hero.guard && !duel.hero.act) avatar.setForm('combat', { animate: false });
      for (const e of wish.events) {
        if (!crownCues.take(e)) show[e.type]?.(e);
        foes.strike(e, foe(e.id ?? e.trap?.from));
        if (e.type === 'called' && e.stag) foes.strike({ type: 'heard', id: e.stag }, foe(e.stag));
        gauge.on(e);
      }
      // 停格時人也不動。
      if (!flow) Object.assign(wish, { hold: true, push: null });
      return wish;
    },
    // 主角擺好姿勢、鏡頭就位以後呼叫。
    after(dt, lens) {
      // 頭一次陷進沙裡，說明一次怎麼對付。
      if (duel.hero.mired && !duel.hero.pattens && !sunk) ((sunk = true), gauge.hint('bogged'));
      hush.value += ((duel.hero.armed ? 1 : 0) - hush.value) * (1 - Math.exp(-3 * dt));
      trace(dt);
      trail.update(dt, camera);
      crownCues.update(pause > 0 ? 0 : dt);
      // 手搖絞盤，鐵閘跟著一截一截往上爬。
      const crank = duel.hero.act?.task?.kind === 'crank' ? duel.hero.act : null;
      foes.keep.wound = crank ? Math.floor((crank.t / crank.dur) * 6) / 6 : foes.keep.wound * Math.exp(-6 * dt);
      const astir = foes.update(pause > 0 ? 0 : dt, duel, at, duel.hero.level, camera, host.goggles(), api.ride?.(), trek.water),
        v = feel.step(dt, !!lens);
      if (!lens) {
        camera.position.add({ x: v.x, y: v.y, z: v.z });
        camera.rotateZ(v.roll);
        const f = (camera.fov * PI) / 360,
          z = (Math.tan(f) / Math.tan(f - (v.fov * PI) / 360)) * (camera.userData.breadth ?? 1);
        if (Math.abs(z - camera.zoom) > 1e-5) {
          camera.zoom = z;
          camera.updateProjectionMatrix();
        }
        camera.updateMatrixWorld();
      }
      // 血量見底時的心跳。
      const { hero } = duel,
        low = !hero.dead && hero.hp < hero.max * 0.2;
      if (low && (warned -= dt) <= 0) {
        warned = 1.6;
        ring('warn');
      } else if (!low) warned = 0;
      if (hero.dead && fallen) {
        fallen += dt;
        if (fallen > 1.25 && beat === 0) {
          beat = 1;
          const body = [];
          avatar.group.traverse((o) => o.isMesh && !o.material.isShadowMaterial && body.push(o));
          foes.shards.burst(body, here(), 240);
          ring('shatter', { pitch: 0.85 });
          trek.vanish(true);
          gauge.fall();
        }
      }
      // 進出安全區。
      // 塔裡的營地也打不起來，但不是城裡的圈內。進圓廳有自己的開場，不出橫幅。
      const place = inCamp(at) ? 'camp' : safe(at) ? 'safe' : inHall(at) ? (zone ?? 'tower') : indoors(at) ? 'tower' : 'field';
      if (zone !== place) {
        if (zone && ['camp', 'safe'].includes(place)) supply();
        gauge.zone(place, zoneOf(at), zone === null);
        zone = place;
      }
      // 地底的脈動：離樹瘤越近越響，三處都斷了就停。
      rumble.set(foes.grove.pulse(at));
      const k = duel.kiln;
      rumble.steam(!k.near ? 0 : k.phase === 'blow' ? (k.eased ? 0.7 : 1) : k.phase === 'warn' ? 0.35 : 0.05);
      const busy = duel.engaged;
      fought = busy ? 0 : fought + dt;
      gauge.frame(dt, { duel, foes, camera, at, quiet: host.quiet(), rest: fought, pose: duel.poseOf(said.go ?? null) });
      return astir || busy || !!hero.act || shine > 0.02 || hero.armed;
    },
    aimed: (go) => (said.go = go),
    // 在城門重新開始。
    revive() {
      duel.revive();
      supply();
      foes.grove.bind();
      foes.reset();
      crownCues.reset();
      // 沒打完的，圓廳的門重新關上。
      if (duel.raid.stage === 'idle') foes.keep.shut();
      trail.clear();
      gauge.gloom(false);
      fallen = beat = pause = 0;
      zone = null;
      avatar.setForm('relaxed', { animate: false });
      trek.vanish(false);
    },
    level(lv) {
      if (lv === duel.hero.level) return;
      duel.grow(lv);
    },
    // 升級把血補滿。
    raise(lv) {
      duel.grow(lv);
      duel.hero.hp = duel.hero.max;
      ring('level');
      foes.shards.chips(here(), up, 60, [[2.4, 1.7, 0.6], [2.6, 2.2, 1.3]], 2.4);
    },
    begin() {
      print = null;
      foes.show();
      zone = null;
    },
    leave() {
      hush.value = 0;
      rumble.set(Infinity);
      rumble.steam(0);
      gauge.gloom(false);
      foes.hide();
      trail.clear();
      glow.visible = false;
      feel.clear();
      camera.zoom = 1;
      camera.updateProjectionMatrix();
      if (duel.hero.dead) api.revive();
      duel.do('guard', false);
    },
    // 壺裡的油、買來的藥和上油用的東西，由存檔決定。
    // 傳回腳上和飾品換成了什麼，沒變就是 null。
    stock(bag) {
      const { hero, tide } = duel,
        look = () => [tide.boots ? 'cryo' : hero.treads ? 'treads' : null, hero.goggles ? 'goggles' : hero.bracers ? 'bracers' : hero.clasp ? 'clasp' : null],
        old = look();
      Object.assign(duel.hero.kit, { oil: bag.oil, high: bag.high, mid: bag.mid, gem: bag.gem, salve: bag.salve, plugs: bag.plugs, salt: bag.salt, straps: bag.straps, pattens: bag.pattens, cure: bag.cure, nut: bag.nut });
      hero.clasp = bag.clasp;
      Object.assign(duel.hero, { tender: bag.tender, cog: bag.cog, cloak: bag.cloak, honey: bag.honey, bracers: bag.bracers, bell: bag.bell, glaze: bag.glaze, treads: bag.treads, fork: bag.fork, goggles: bag.goggles });
      if (duel.raid.stage === 'idle') Object.assign(duel.hero.kit, { wedge: bag.wedge, water: bag.water });
      duel.tide.boots = !!bag.boots;
      if (bag.arm) duel.wield(bag.arm);
      const now = look(),
        names = now.map((k, i) => k !== old[i] && k && slots[i ? 'trinket' : 'feet'][k]).filter(Boolean);
      return names.length ? [names.map((n) => n[0]).join('、'), names.map((n) => n[1]).join(', ')] : null;
    },
    supply,
    // 彎腰採一束花，腳邊的花叢跟著少一塊。
    pluck() {
      act('UseCrystal', { duration: 0.8 });
      ring('pick', { pitch: 1.2 });
      mow(0.5, 0.35, 0.7);
    },
    // 接上存檔裡軸木林和古窯的進度。
    resume(past) {
      duel.clear(past);
      foes.grove.recall(past);
      foes.kiln.recall(past.kiln ?? {});
      foes.rail.recall(past.rail ?? {});
      foes.mirror.recall(past.tide ?? {});
      duel.quarry.recall(past.quarry?.bridges ?? 0);
      foes.quarry.bind(duel.quarry);
      foes.quarry.recall(past.quarry ?? {});
      foes.keep.recall(past.spire ?? {});
      duel.spire.settle({ gate: past.spire?.gate, chest: past.spire?.chests?.includes(golden.id) });
      for (const id of past.tide?.lit ?? []) if (buoys.some((o) => o.id === id)) sea.lit.add(id);
      duel.beacons.lit = sea.lit.size;
    },
    // 手上抱著哪一塊石料，以及抱在哪裡。
    get burden() {
      return duel.quarry.held;
    },
    bear: (p, yaw) => foes.quarry.hold(p, yaw),
    // 把崖邊的鬆石推下去。石頭落地那一刻才算數。
    shove() {
      act('GroundSlam', { duration: 0.6 });
      foes.quarry.push();
      ring('crack', { pitch: 0.8 });
      feel.emit('hurt');
      setTimeout(() => {
        duel.crush();
        foes.quarry.landed();
        ring('thud', { pitch: 0.6, gain: 1.8 });
        feel.emit('last');
      }, 1200);
    },
    // 撬楔子的每一下。
    heave(k, good) {
      foes.quarry.heave(k, good);
      act(good ? 'SkillVertical' : 'HitStagger', { duration: 0.5 });
      ring(good ? 'crack' : 'guard', { pitch: good ? 0.9 - 0.1 * k : 1.4, gain: good ? 1.3 : 0.6 });
      feel.emit(good ? 'slam' : 'hurt');
    },
    // 點亮一座航標。
    light(id) {
      sea.lit.add(id);
      duel.beacons.lit = sea.lit.size;
      foes.mirror.light(id);
      duel.tide.box(id);
      ring('bell', { pitch: 1.1 + 0.2 * sea.lit.size, gain: 0.9 });
      ring('confirm', { pitch: 1.2 });
      surge(1.2);
      feel.emit('slam');
    },
    drizzle: (k, inside) => rumble.rain(k, inside),
    patches: (view) => foes.patches(view),
    dispose() {
      rumble.stop();
      trail.dispose();
      foes.dispose();
      glow.removeFromParent();
    },
  };
  return api;
}
