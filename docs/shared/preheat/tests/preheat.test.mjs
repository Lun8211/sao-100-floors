import assert from 'node:assert/strict';
import test from 'node:test';
import { createPreheat } from '../preheat.js';

const tick = () => new Promise((r) => setImmediate(r));

test('duplicate ids are refused while queued, running, or ready', async () => {
  const p = createPreheat({ zones: [{ id: 'a' }], doc: null });
  let release;
  const gate = new Promise((r) => { release = r; });
  assert.equal(p.enqueue('a', () => gate), true);
  assert.equal(p.enqueue('a', async () => {}), false);
  release();
  await tick(); await tick();
  assert.equal(p.enqueue('a', async () => {}), false);
  assert.deepEqual(p.progress, { done: 1, failed: 0, total: 1 });
});

test('concurrency cap and priority order', async () => {
  const p = createPreheat({ doc: null, maxConcurrent: 1 });
  const order = [];
  let release;
  const gate = new Promise((r) => { release = r; });
  p.enqueue('first', async () => { await gate; order.push('first'); });
  p.enqueue('low', async () => { order.push('low'); }, 5);
  p.enqueue('high', async () => { order.push('high'); }, 1);
  release();
  await tick(); await tick(); await tick(); await tick();
  assert.deepEqual(order, ['first', 'high', 'low']);
});

test('progress denominator follows the want set', async () => {
  const p = createPreheat({
    zones: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], doc: null,
  });
  p.setWant(['a', 'b']);
  p.markReady('a');
  assert.deepEqual(p.progress, { done: 1, failed: 0, total: 2 });
});

test('failed task retries with backoff, then succeeds', async () => {
  let clock = 0;
  const timers = [];
  const p = createPreheat({
    zones: [{ id: 'a' }], doc: null,
    now: () => clock,
    setTimer: (fn, ms) => { timers.push({ fn, at: clock + ms }); return timers.length; },
    clearTimer: () => {},
  });
  let tries = 0;
  p.enqueue('a', async () => { if (++tries < 2) throw new Error('no'); });
  await tick(); await tick();
  assert.equal(tries, 1);
  clock += 1000; // first backoff is 500 * 2^1 = 1000ms
  for (const t of timers.splice(0)) if (t.at <= clock) t.fn();
  await tick(); await tick();
  assert.equal(tries, 2);
  assert.deepEqual(p.progress, { done: 1, failed: 0, total: 1 });
});

test('exhausted task counts as failed and reports onError', async () => {
  const errors = [];
  const p = createPreheat({
    zones: [{ id: 'a' }], doc: null, maxAttempts: 1,
    onError: (id) => errors.push(id),
  });
  p.enqueue('a', async () => { throw new Error('no'); });
  await tick(); await tick();
  assert.deepEqual(errors, ['a']);
  assert.deepEqual(p.progress, { done: 0, failed: 1, total: 1 });
});

test('skip and destroy are safe without a document', () => {
  const p = createPreheat({ zones: [{ id: 'a' }], doc: null });
  p.start();
  p.skip();
  assert.equal(p.done, true);
  p.destroy();
  assert.equal(p.enqueue('a', async () => {}), false);
});

// Fake clock + timer registry: active.size proves a single retry
// timer, and cleared timers can never fire.
function fakeClock() {
  let clock = 0;
  let nextId = 1;
  const active = new Map();
  return {
    now: () => clock,
    setTimer: (fn, ms) => {
      const id = nextId++;
      active.set(id, { fn, at: clock + ms });
      return id;
    },
    clearTimer: (id) => { active.delete(id); },
    advance(ms) {
      clock += ms;
      for (const [id, t] of [...active]) {
        if (t.at <= clock) { active.delete(id); t.fn(); }
      }
    },
    active,
  };
}

test('backing-off task does not block ready lower-priority task', async () => {
  const fc = fakeClock();
  const p = createPreheat({
    zones: [{ id: 'a' }, { id: 'b' }], doc: null, maxConcurrent: 1,
    now: fc.now, setTimer: fc.setTimer, clearTimer: fc.clearTimer,
  });
  let tries = 0;
  const order = [];
  p.enqueue('a', async () => {
    order.push('a' + (++tries));
    if (tries < 2) throw new Error('no');
  }, 0);
  await tick(); await tick();
  assert.deepEqual(order, ['a1']);
  assert.equal(fc.active.size, 1); // single retry timer for a
  // b is lower priority but ready now: it must not wait for a.
  p.enqueue('b', async () => { order.push('b'); }, 5);
  await tick(); await tick();
  assert.deepEqual(order, ['a1', 'b']);
  assert.equal(fc.active.size, 1); // re-aimed at a, not duplicated
  fc.advance(1000);
  await tick(); await tick();
  assert.deepEqual(order, ['a1', 'b', 'a2']);
  assert.deepEqual(p.progress, { done: 2, failed: 0, total: 2 });
});

test('markReady removes queued and backing-off tasks', async () => {
  const fc = fakeClock();
  const p = createPreheat({
    zones: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], doc: null,
    maxConcurrent: 1,
    now: fc.now, setTimer: fc.setTimer, clearTimer: fc.clearTimer,
  });
  let release;
  const gate = new Promise((r) => { release = r; });
  let queuedRuns = 0;
  p.enqueue('a', () => gate);
  p.enqueue('b', async () => { queuedRuns++; });
  p.markReady('b');
  release();
  await tick(); await tick();
  assert.equal(queuedRuns, 0);
  assert.deepEqual(p.progress, { done: 2, failed: 0, total: 3 });

  let tries = 0;
  p.enqueue('c', async () => { tries++; throw new Error('no'); });
  await tick(); await tick();
  assert.equal(tries, 1);
  assert.equal(fc.active.size, 1);
  p.markReady('c'); // cancels the pending retry too
  // Only the panel hide timer remains; advancing past the old
  // retry time must not run c again.
  assert.equal(fc.active.size, 1);
  fc.advance(10000);
  await tick(); await tick();
  assert.equal(tries, 1);
  assert.deepEqual(p.progress, { done: 3, failed: 0, total: 3 });
});

test('destroy and markReady guard a running task failure', async () => {
  const fc = fakeClock();
  const errors = [];
  const p = createPreheat({
    zones: [{ id: 'a' }, { id: 'b' }], doc: null,
    now: fc.now, setTimer: fc.setTimer, clearTimer: fc.clearTimer,
    onError: (id) => errors.push(id),
  });
  let rejectA;
  let rejectB;
  p.enqueue('a', () => new Promise((_, rej) => { rejectA = rej; }));
  p.enqueue('b', () => new Promise((_, rej) => { rejectB = rej; }));
  await tick();
  p.markReady('a'); // a fails afterwards: no requeue, no onError
  rejectA(new Error('late'));
  await tick(); await tick();
  assert.deepEqual(errors, []);
  assert.equal(fc.active.size, 0);
  p.destroy(); // b fails afterwards: same guard, no timer leak
  rejectB(new Error('late'));
  await tick(); await tick();
  assert.deepEqual(errors, []);
  assert.equal(fc.active.size, 0);
});

test('destroy cancels the pending retry timer', async () => {
  const fc = fakeClock();
  const p = createPreheat({
    zones: [{ id: 'a' }], doc: null,
    now: fc.now, setTimer: fc.setTimer, clearTimer: fc.clearTimer,
  });
  let tries = 0;
  p.enqueue('a', async () => { tries++; throw new Error('no'); });
  await tick(); await tick();
  assert.equal(fc.active.size, 1);
  p.destroy();
  assert.equal(fc.active.size, 0);
  fc.advance(10000);
  await tick(); await tick();
  assert.equal(tries, 1);
});

test('fade follows current want, old background warmup not cancelled', async () => {
  const p = createPreheat({
    zones: [{ id: 'old' }, { id: 'new' }], doc: null,
    maxConcurrent: 2, fadeDelayMs: 1,
  });
  let release;
  const gate = new Promise((r) => { release = r; });
  let oldRan = false;
  p.setWant(['old']);
  p.enqueue('old', async () => { await gate; oldRan = true; });
  await tick();
  p.setWant(['new']); // player moved on before old settled
  p.markReady('new');
  await new Promise((r) => setTimeout(r, 25));
  assert.deepEqual(p.progress, { done: 1, failed: 0, total: 1 });
  assert.equal(p.done, true); // panel faded on the current want set
  assert.equal(oldRan, false); // old warmup still running, not cancelled
  release();
  await tick(); await tick();
  assert.equal(oldRan, true); // background warmup ran to completion
});

test('switching want to an unsettled set cancels the pending fade', async () => {
  const fc = fakeClock();
  const p = createPreheat({
    zones: [{ id: 'a' }, { id: 'b' }], doc: null, fadeDelayMs: 100,
    now: fc.now, setTimer: fc.setTimer, clearTimer: fc.clearTimer,
  });
  p.setWant(['a']);
  p.markReady('a'); // fade armed
  p.setWant(['b']); // b not settled: fade must not fire
  fc.advance(1000);
  assert.equal(p.done, false);
  p.markReady('b');
  fc.advance(100);
  assert.equal(p.done, true);
});

// Minimal DOM stub: enough for buildOverlay/update/destroy.
function fakeDoc() {
  const make = (tag) => ({
    tag,
    children: [],
    dataset: {},
    style: {},
    className: '',
    textContent: '',
    removed: false,
    classList: {
      added: [],
      add(c) { this.added.push(c); },
    },
    setAttribute() {},
    appendChild(child) { this.children.push(child); return child; },
    append(...kids) { this.children.push(...kids); },
    remove() { this.removed = true; },
    querySelectorAll(sel) {
      return sel === '.zone' ? this.children[1].children : [];
    },
    querySelector(sel) {
      if (sel === '#sao-preheat-bar') return this.children[2].children[0];
      if (sel === '#sao-preheat-ptext') return this.children[3];
      return null;
    },
  });
  return {
    head: make('head'),
    body: make('body'),
    createElement: make,
    defaultView: { matchMedia: () => ({ matches: false }) },
  };
}

test('DOM overlay renders zones, progress, skip and destroy', () => {
  const doc = fakeDoc();
  const p = createPreheat({
    zones: [{ id: 'town', label: '城鎮' }, { id: 'field', label: '野外' }],
    doc,
  });
  p.start();
  assert.equal(doc.head.children.length, 1); // style
  const overlay = doc.body.children[0];
  assert.equal(overlay.id, 'sao-preheat');
  const grid = overlay.children[1];
  assert.deepEqual(grid.children.map((c) => c.textContent), ['城鎮', '野外']);
  p.markReady('town');
  assert.equal(grid.children[0].className, 'zone on');
  assert.equal(grid.children[1].className, 'zone');
  assert.equal(overlay.children[3].textContent, '已預熱 1/2 區');
  assert.equal(overlay.children[2].children[0].style.width, '50%');
  const skip = overlay.children[0].children[0];
  assert.equal(skip.textContent, '跳過');
  skip.onclick();
  assert.equal(p.done, true);
  assert.deepEqual(overlay.classList.added, ['done']);
  p.destroy();
  assert.equal(overlay.removed, true);
  assert.equal(doc.head.children[0].removed, true);
});

test('invalid maxConcurrent/maxAttempts fall back instead of stalling', async () => {
  for (const bad of [0, -1, NaN, Infinity]) {
    const p = createPreheat({ zones: [{ id: 'a' }], doc: null, maxConcurrent: bad, maxAttempts: bad });
    let ran = 0;
    assert.equal(p.enqueue('a', async () => { ran++; }), true);
    await tick(); await tick();
    assert.equal(ran, 1);
    assert.deepEqual(p.progress, { done: 1, failed: 0, total: 1 });
  }
});

test('setWant ignores unknown ids instead of inflating denominator', () => {
  const p = createPreheat({ zones: [{ id: 'a' }, { id: 'b' }], doc: null });
  p.setWant(['a', 'typo-zone', 'b', 'also-unknown']);
  assert.deepEqual(p.progress, { done: 0, failed: 0, total: 2 });
  p.markReady('a'); p.markReady('b');
  assert.deepEqual(p.progress, { done: 2, failed: 0, total: 2 });
});

test('enqueue refuses missing id or non-function run', () => {
  const p = createPreheat({ zones: [{ id: 'a' }], doc: null });
  assert.equal(p.enqueue('', async () => {}), false);
  assert.equal(p.enqueue('a', null), false);
  assert.equal(p.enqueue('a', 'not-a-function'), false);
});
