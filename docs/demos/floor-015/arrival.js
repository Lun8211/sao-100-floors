// ai_assisted: true · human_reviewed: true
// This floor has one engine per document. Track only its model/texture jobs,
// not unrelated network requests, optional audio or future streaming.
const pending = new Set();
export function assetTicket() {
  let done;
  const task = new Promise(resolve => { done = resolve; });
  pending.add(task);
  return () => {
    pending.delete(task);
    done();
  };
}

export function trackAsset(promise) {
  return promise.finally(assetTicket());
}

export async function assetsIdle() {
  while (pending.size) await Promise.all([...pending]);
}

const nextTurn = () => new Promise(resolve => setTimeout(resolve, 20));
const frame = () => new Promise(resolve => requestAnimationFrame(resolve));

// Weights are milestones, independent of asset size or connection speed.
// Only the UI marks 100%, after a complete frame has been submitted.
export async function prepareWorld(e, startDisc, nextFrame = frame) {
  const progress = e.cb.onArrival ?? (() => {});
  let done = 0;
  let outer = 0;
  const advance = (n, name) => {
    done += n;
    progress(done + outer, name);
  };
  const stage = (promise, weight, name) => Promise.resolve(promise).then(result => {
    advance(weight, name);
    return result;
  });
  const core = [
    stage(e.heroReady, 10, 'hero'),
    stage(Promise.resolve(e.townReady).then(result => { e.expansion?.loadAll?.(); return result; }), 8, 'town'),
    stage(e.floraReady, 6, 'flora'),
    stage(e.gorgeScene.ready, 14, 'gorge'),
    stage(Promise.all([e._envReady, e.skyReady, e.mats.ground.ready]), 10, 'sky'),
    stage(e.programsReady, 6, 'light')
  ];
  const outskirts = (async () => {
    const disc = await startDisc(value => { outer = 24 * value; progress(done + outer, 'disc'); });
    outer = 0;
    if (!disc) return false;
    advance(24, 'disc');
    await Promise.all([
      stage(disc.arrivalScenes(), 8, 'harbour'),
      stage(disc.peopleReady, 6, 'people')
    ]);
    return true;
  })();
  const [full] = await Promise.all([outskirts, ...core]);
  if (e._disposed) return;
  // Include streamed batches, accessory requests spawned from a hero load,
  // and callbacks which install the final materials on the next turn.
  await assetsIdle();
  if (e._disposed) return;
  // Models that came in after the town was built still wait for their place: put them in now, not in the first seconds of play.
  // A finished download hands its model on a few turns later, so go on until three turns in a row bring nothing new.
  for (let still = 0, seen = -1; e.disc?.core && still < 3;) {
    await nextTurn();
    await assetsIdle();
    if (e._disposed) return;
    e.disc.core.tick(true);
    const placed = e.disc.core.done;
    still = placed === seen ? still + 1 : 0;
    seen = placed;
  }
  advance(4, 'frame');
  await e.buildShaders(!!e.useCinemaPipeline, null, { shownOnly: true });
  await nextFrame();
  await assetsIdle();
  if (e._disposed) return;
  if (e._contextLost) throw new Error('WebGL context lost');
  e.menuDirty = true;
  e._shadowDirty = true;
  e.startPreview();
  await nextFrame();
  if (e._disposed) return;
  return { limited: !full || !e.gorgeScene.status.layout || e.gorgeScene.status.failed.length > 0 ||
    (await e.mats.ground.ready) === false || !e.town.batch || !e.playerRig };
}

export async function prepareHall(game, boss, heroes, nextFrame = frame) {
  const mark = game.hud.onArrival ?? (() => {});
  let done = 0;
  await Promise.all([
    boss.then(() => mark(done += 58, 'crab')),
    heroes.then(() => mark(done += 32, 'hero'))
  ]);
  await assetsIdle();
  if (game._disposed) return;
  if (!game.fight) throw new Error('Crassus missing');
  mark(96, 'frame');
  game.stage.warm();
  await nextFrame();
  if (game._disposed) return;
  if (game._contextLost) throw new Error('WebGL context lost');
  game.startPreview();
  await nextFrame();
  return { limited: false };
}
