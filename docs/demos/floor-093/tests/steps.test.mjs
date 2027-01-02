// 吃重的工作切成小段（core/steps.mjs）：分段做和一口氣做，結果要一樣；分段時中間要讓得出畫面
import test from 'node:test';
import assert from 'node:assert/strict';
import { breathe, inSteps, within } from '../core/steps.mjs';

// 假的螢幕：時間只在工作做事、等下一格的時候往前走。beat 是一格幾毫秒；asleep 是分頁藏在背景，不給格子
async function on(beat, run, asleep = false) {
  const { performance: P, requestAnimationFrame: R, setTimeout: T } = globalThis;
  let clock = 1000;
  const frames = [];
  globalThis.performance = { now: () => clock };
  globalThis.requestAnimationFrame = go => {
    if (asleep) return;
    clock = Math.ceil((clock + 0.01) / beat) * beat;
    frames.push(clock);
    queueMicrotask(() => go(clock));
  };
  if (asleep) globalThis.setTimeout = (go, ms) => queueMicrotask(() => ((clock += ms), go()));
  try {
    return { value: await run(ms => (clock += ms)), frames, clock };
  } finally {
    Object.assign(globalThis, { performance: P, requestAnimationFrame: R, setTimeout: T });
  }
}
const inner = inSteps(function* (work, log, n) {
  for (let i = 0; i < n; i++) {
    work(5);
    log.push(i);
    yield;
  }
  return n;
});
const outer = inSteps(function* (work, log) {
  const a = yield* inner.steps(work, log, 20);
  yield;
  return a + (yield* within(inner, work, log, 10)) + (yield* within(() => 100));
});

test('一口氣做和分段做，先後與結果都一樣', async () => {
  const [whole, parts] = [[], []];
  const sum = outer(() => {}, whole);
  const { value } = await on(1000 / 60, work => breathe(outer.steps(work, parts), () => 12));
  assert.equal(sum, 130);
  assert.equal(value, 130);
  assert.deepEqual(parts, whole);
});

test('一格只做一點點，做滿了就等下一格', async () => {
  // 30 段、每段 5 毫秒，一格 12 毫秒：做三段就超過，要停
  const { frames } = await on(1000 / 60, work => breathe(outer.steps(work, []), () => 12));
  assert.ok(frames.length >= 10 && frames.length <= 12, `用了 ${frames.length} 格`);
});

test('手機省電時一格 33 毫秒：量得出來，可以多做一點', async () => {
  const seen = [];
  await on(1000 / 30, work => breathe(outer.steps(work, []), beat => (seen.push(beat), 12)));
  assert.ok(Math.abs(seen.at(-1) - 1000 / 30) < 0.1, `量到 ${seen.at(-1)}`);
});

test('分頁藏在背景時不會永遠等下去', async () => {
  const { value } = await on(16, work => breathe(outer.steps(work, []), () => 12), true);
  assert.equal(value, 130);
});

test('yield 一個 promise：分段時等它好了再往下，一口氣做時不等', async () => {
  const log = [],
    job = inSteps(function* () {
      yield Promise.resolve().then(() => log.push('好了'));
      log.push('接著做');
    });
  job();
  assert.deepEqual(log, ['接著做']);
  log.length = 0;
  await new Promise(r => setTimeout(r));
  log.length = 0;
  await on(16, () => breathe(job.steps(), () => 12));
  assert.deepEqual(log, ['好了', '接著做']);
});

test('做到一半出錯，外面接得到', async () => {
  const job = inSteps(function* () {
    yield;
    throw new Error('壞了');
  });
  assert.throws(() => job(), /壞了/);
  await on(16, () =>
    assert.rejects(
      breathe(job.steps(), () => 12),
      /壞了/,
    ),
  );
});
