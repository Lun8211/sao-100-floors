// ai_assisted: true · human_reviewed: true
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { computeBossCameraTarget, createBossCameraState, bossShellHeight } from './boss-camera.js';
import { BOSS_SIZE, BOSS_MOVES, GROWN, HALL } from './boss-moves.js';

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const norm = (v) => { const l = Math.hypot(v.x, v.y, v.z) || 1; return { x: v.x / l, y: v.y / l, z: v.z / l }; };

/** Projects world point `p` into camera NDC (matching PerspectiveCamera(52, 16/9)). */
function projectPoint(camPos, lookAt, p, fovDeg = 52, aspect = 16 / 9) {
  const fwd = norm(sub(lookAt, camPos));
  const right = norm(cross(fwd, { x: 0, y: 1, z: 0 }));
  const up = cross(right, fwd);
  const rel = sub(p, camPos);
  const z = dot(rel, fwd);
  const x = dot(rel, right);
  const y = dot(rel, up);
  const f = 1 / Math.tan((fovDeg * Math.PI) / 360);
  return {
    inFront: z > 0.1,
    ndcX: (x * (f / aspect)) / z,
    ndcY: (y * f) / z,
    depth: z
  };
}

// A second, coarser reading of the rebuilt Boss (2026-12-31) in 2 m squares of the running arena: yaw 0, stalking pose, x from -14 to 14, rows of z.
const MAP = { '-6': '. . . 11 11 11 14 14 15 15 14 14 . . .', '-4': '. 9 10 10 15 15 14 14 14 13 14 14 11 8 .', '-2': '. . 11 11 14 15 14 15 15 13 12 11 11 . .', 0: '. 8 11 11 13 13 14 15 16 16 13 11 10 8 .',
  2: '. 9 11 10 11 13 13 14 13 13 13 11 10 9 .', 4: '. . 10 11 11 12 13 13 13 12 11 11 10 . .', 6: '. . 9 9 10 10 12 12 11 12 10 10 9 . .', 8: '. . . 8 8 11 12 11 11 10 10 9 . . .', 10: '. . . 9 9 8 8 . 8 8 7 7 . . .', 12: '. . . . 8 7 7 . 8 7 6 . . . .' };
const MEASURED = Object.entries(MAP).flatMap(([z, row]) => row.split(' ').flatMap((h, i) => h === '.' ? [] : [[(i - 7) * 2 / BOSS_SIZE, z / BOSS_SIZE, h / BOSS_SIZE]]));

/** Checks whether the camera sits inside the measured body. */
const isInsideBossBody = (p, boss) => p.y < boss.y + bossShellHeight(boss, p.x, p.z) + 0.3 && bossShellHeight(boss, p.x, p.z) > 0;

test('the camera shell matches the real model within 0.9 m and never sits far below it', () => {
  for (const [x, z, h] of MEASURED) {
    const got = bossShellHeight({ x: 0, y: 0, z: 0, yaw: 0 }, x, z);
    assert.ok(got > h - 0.5 && got < h + 0.9, `at ${x},${z}: model ${h} m, camera assumes ${got.toFixed(2)} m`);
    // Turning the Boss turns the shell with it
    const turned = bossShellHeight({ x: 3, y: 0, z: -2, yaw: Math.PI / 2 }, 3 + z, -2 - x);
    assert.ok(Math.abs(turned - got) < 1e-6);
  }
});

test('the hero is drawn through a nearby Boss while unlocked', () => {
  const src = fs.readFileSync(new URL('./game.js', import.meta.url), 'utf8');
  assert.match(src, /_showHeroThrough\(!this\.lockOn && bossAlive && bossNear\)/);
  assert.match(src, /depthFunc: THREE\.GreaterDepth/);
});

/* The hall and the Boss as the fight uses them. */
const REAL = { arenaRadius: HALL.walk, maxCamY: 27, lockDist: 14.5, freeDist: 11.5, freePitch: 0.26 };

// Until 2026-12-31 the free camera climbed over the shell, which made a 30 m Boss look small from above. Now it stays low,
// and the shell dissolves where it hides the hero; the shader itself needs a real browser.
const PHASES = [{ name: 'hall', playerY: 0 }, { name: 'crater', playerY: -0.8 }, { name: 'rubble', playerY: 1.2 }];

test('unlocked camera stays low, south of the hero and keeps him in frame, wherever the Boss stands', () => {
  for (const ph of PHASES) for (let a = 0; a < 6.28; a += 0.785) for (const dist of [5, 10, 16, 28]) {
    const player = { x: Math.sin(a) * dist, y: ph.playerY, z: Math.cos(a) * dist }, boss = { x: 0, y: 0, z: 0, yaw: a, size: BOSS_SIZE };
    const cam = createBossCameraState(REAL), label = `${ph.name} ${a.toFixed(1)} @ ${dist}`;
    let st;
    for (let i = 0; i < 90; i++) st = cam.step({ player, boss, lockOn: false, bossAlive: true, playerVisualY: player.y }, 1 / 60);
    const proj = projectPoint(st.position, st.lookAt, { x: player.x, y: player.y + 1, z: player.z });
    assert.ok(proj.inFront && Math.abs(proj.ndcX) < 0.85 && Math.abs(proj.ndcY) < 0.85, `${label}: ${proj.ndcX.toFixed(2)}, ${proj.ndcY.toFixed(2)}`);
    assert.ok(st.position.z > player.z && Math.abs(st.position.x - player.x) < 1e-3, label);
    assert.ok(st.position.y - player.y < 6, `${label}: camera ${st.position.y.toFixed(1)} m up`);
  }
});

test('what hides the hero is dissolved while playing, and never in a planned shot', () => {
  const skin = fs.readFileSync(new URL('./crassus/skin.js', import.meta.url), 'utf8'), game = fs.readFileSync(new URL('./game.js', import.meta.url), 'utf8');
  assert.match(skin, /if \(uClear > 0\.\)[^\n]*discard/);
  assert.match(game, /uClear\.value = this\.state === 'playing' && !this\.cine \?/);
});

test('walking a full circle around Boss keeps per-frame camera movement <= 0.6 m at 60 fps', () => {
  const dt = 1 / 60;
  for (const ph of PHASES) {
    const boss = { x: 0, y: ph.bossY, z: 0, under: false };
    for (const r of [5.0, 9.0]) {
      const cam = createBossCameraState();
      const playerSpeed = 8.0;
      const totalSteps = Math.ceil((2 * Math.PI * r) / (playerSpeed * dt));
      let prev = null;
      let maxStep = 0;
      for (let i = 0; i <= totalSteps; i++) {
        const ang = (i / totalSteps) * Math.PI * 2;
        const player = { x: Math.sin(ang) * r, y: ph.playerY, z: Math.cos(ang) * r };
        const st = cam.step({ player, boss, lockOn: false, bossAlive: true, playerVisualY: player.y }, dt);
        if (prev) {
          const moved = Math.hypot(st.position.x - prev.x, st.position.y - prev.y, st.position.z - prev.z);
          if (moved > maxStep) maxStep = moved;
          assert.ok(moved <= 0.6, `${ph.name} r=${r} step ${i}: camera jumped ${moved.toFixed(3)}m > 0.6m`);
        }
        prev = st.position;
      }
      assert.ok(maxStep <= 0.6);
    }
  }
});

test('lock-on mode preserves existing framing', () => {
  const player = { x: 4, y: 0, z: 6 };
  const boss = { x: 0, y: 0, z: -2, under: false };
  const followPos = { x: 7.5, y: 4.1, z: 12.2 };
  const t = computeBossCameraTarget({ player, boss, lockOn: true, bossAlive: true, followPos, playerVisualY: 0 });
  assert.deepEqual(t.position, followPos);
  assert.ok(Math.abs(t.lookAt.x - (4 * 0.24)) < 1e-6);
  assert.ok(Math.abs(t.lookAt.y - 2.8) < 1e-6);
  assert.ok(Math.abs(t.lookAt.z - (6 * 0.24 + -2 * 0.76)) < 1e-6);
});

test('lock-on keeps the hero in frame with the Boss right in front of him and a wall behind', () => {
  for (const turn of [0, 1.1, 2.6, -2]) for (const [r, room] of [[4, 7.4], [12, 7.4], [19.2, 3.3], [21, 1.7]]) for (const gap of [2.4, 4, 8, 16]) {
    const at = (d) => ({ x: Math.sin(turn) * d, y: 0, z: Math.cos(turn) * d });
    const player = at(r), boss = { ...at(r - gap), yaw: turn, under: false }, followPos = { ...at(r + room), y: 3.8 };
    const st = createBossCameraState();
    let shown;
    for (let i = 0; i < 90; i++) shown = st.step({ player, boss, lockOn: true, bossAlive: true, followPos, playerVisualY: 0 }, 1 / 60);
    const c = projectPoint(shown.position, shown.lookAt, { x: player.x, y: 1.1, z: player.z });
    assert.ok(c.inFront && Math.abs(c.ndcX) < 0.05 && c.ndcY > -0.7 && c.ndcY < 0.5, `r ${r} gap ${gap}: chest at ${c.ndcY.toFixed(2)}`);
    assert.ok(!isInsideBossBody(shown.position, boss), `r ${r} gap ${gap}: camera inside the Boss`);
  }
});

test('the picture never loses the hero while a shell slide passes over him', () => {
  const st = createBossCameraState(), player = { x: 0, y: 0, z: 4 };
  for (let i = 0; i < 120; i++) {
    const boss = { x: 0, y: 0, z: -4.5 + Math.min(12, Math.max(0, i - 30) * 18.5 / 60), yaw: 0, under: false };
    player.z = Math.max(player.z, boss.z + 2.4 > player.z && boss.z < player.z ? boss.z + 2.4 : player.z);
    const { position, lookAt } = st.step({ player, boss, lockOn: true, bossAlive: true, followPos: { x: 0, y: 3.8, z: player.z + 7.4 }, playerVisualY: 0 }, 1 / 60);
    const c = projectPoint(position, lookAt, { x: 0, y: 1.1, z: player.z });
    assert.ok(c.inFront && Math.abs(c.ndcY) < 0.75, `frame ${i}: chest at ${c.ndcY.toFixed(2)}`);
  }
});

test('the hero stays in frame with his back to the south wall, on the floor and on the stairs', () => {
  const boss = { x: 0, y: 0, z: -6, yaw: 0, under: false };
  for (const y of [0, 2.8, 5.5]) for (let a = -1; a <= 1; a += 0.1) for (const r of [17, 19, 22]) {
    const player = { x: Math.sin(a) * r, y, z: Math.cos(a) * r };
    const { position: p, lookAt: l } = computeBossCameraTarget({ player, boss, lockOn: false, bossAlive: true, playerVisualY: y });
    const down = (q) => Math.atan2(p.y - q.y, Math.hypot(p.x - q.x, p.z - q.z));
    const off = (down({ x: player.x, y: y + 1.1, z: player.z }) - down(l)) * 180 / Math.PI;
    assert.ok(off < 24, `a ${a.toFixed(1)} r ${r} y ${y}: chest ${off.toFixed(1)} deg below centre, frame edge is 26`);
  }
});

test('an enlarged Boss has an enlarged shell', () => {
  for (const [x, z] of MEASURED) {
    const one = bossShellHeight({ x: 0, y: 0, z: 0, yaw: 0 }, x, z), big = bossShellHeight({ x: 0, y: 0, z: 0, yaw: 0, size: BOSS_SIZE }, x * BOSS_SIZE, z * BOSS_SIZE);
    assert.ok(Math.abs(big - one * BOSS_SIZE) < 1e-9);
  }
});

test('in the large hall the hero stays in frame and the camera out of the Boss, locked and unlocked', () => {
  for (const lockOn of [true, false]) for (let turn = -3; turn < 3.2; turn += 0.5) for (const r of [6, 14, 22, 30, 37]) for (const gap of [4.8, 9, 16, 26]) for (const y of [0, 1.2]) {
    const at = (d) => ({ x: Math.sin(turn) * d, z: Math.cos(turn) * d }), player = { ...at(r), y };
    const boss = { ...at(r - gap), y: 0, yaw: turn, size: BOSS_SIZE, under: false };
    if (Math.hypot(boss.x, boss.z) > HALL.bossOut) continue;
    const room = Math.max(1.2, Math.min(14, HALL.walk - 0.8 - r)), followPos = { ...at(r + room), y: y + 4 };
    const st = createBossCameraState(REAL);
    let shown;
    for (let i = 0; i < 90; i++) shown = st.step({ player, boss, lockOn, bossAlive: true, followPos, playerVisualY: y }, 1 / 60);
    const c = projectPoint(shown.position, shown.lookAt, { x: player.x, y: y + 1.1, z: player.z }), label = `${lockOn ? 'locked' : 'free'} turn ${turn} r ${r} gap ${gap} y ${y}`;
    assert.ok(c.inFront && Math.abs(c.ndcX) < 0.1 && Math.abs(c.ndcY) < 0.85, `${label}: chest at ${c.ndcY.toFixed(2)}`);
    if (lockOn) assert.ok(!isInsideBossBody(shown.position, boss), `${label}: camera inside the Boss`); // the free camera looks through him instead
    assert.ok(shown.position.y < HALL.height, `${label}: camera above the ceiling`);
  }
});

// The deck, the crouching under it and the old moves are gone since 2026-12-31. What still has to hold in the new hall:
test('Crassus can reach everybody, and fits the hall and the well', () => {
  const reach = Math.max(...['maul', 'scythe', 'shears'].map((id) => BOSS_MOVES[id].reach));
  assert.ok(HALL.bossOut + reach >= HALL.walk, 'the edge of the hall');
  assert.ok(HALL.bossWell + reach >= HALL.well, 'the edge of the well');
  assert.ok(bossShellHeight({ x: 0, y: 0, z: 0, yaw: 0, size: BOSS_SIZE }, 0, 0) < HALL.height - 15);
  assert.ok(HALL.ring < HALL.walk && HALL.walk < HALL.radius);
});

test('stepping clear of a blow is still possible at a walk', () => {
  // After 0.3 s to notice, in the heavy plate that is slowed most by knee-deep water. Blows round himself start from as near as he lets anybody stand.
  const near = { crash: 4.8, last_tide: 4.8, maul: 0, stab: 0, ambush: 0 };
  for (const [id, from] of Object.entries(near)) {
    const time = BOSS_MOVES[id].windup + BOSS_MOVES[id].strike * 0.38 - 0.3;
    assert.ok(from + 8.2 * 0.75 * time > BOSS_MOVES[id].r, id);
  }
});
