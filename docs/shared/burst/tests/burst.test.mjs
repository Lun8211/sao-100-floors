import test from 'node:test';
import assert from 'node:assert/strict';
import { createCinema, DEFAULTS, prefersReducedMotion } from '../burst-cinema.js';
import { createBurstOverlay } from '../burst-overlay.js';

const skill = { id: 'octave', name: '咆哮八度' };

test('cut-in holds the skill, names it, then hands it back; last blow flashes most', () => {
  const c = createCinema({ reading: s => s.id === 'octave' ? 'ハウリング・オクターブ' : '' });
  c.start(skill, '#5ab8ff');
  assert.equal(c.cutting, true);
  const v = c.view();
  assert.deepEqual([v.phase, v.name, v.reading], ['cut', '咆哮八度', 'ハウリング・オクターブ']);
  let got = null, n = 0;
  while (!got) { got = c.step(); n++; }
  assert.equal(got, skill);
  assert.equal(n, DEFAULTS.length);
  assert.equal(c.view().phase, 'burst');
  c.hit(false);
  assert.ok(c.view().flash > 0 && !c.view().last);
  c.hit(true);
  assert.equal(c.view().last, true);
  for (let i = 0; i < DEFAULTS.final; i++) c.step();
  assert.equal(c.view(), null);
  assert.equal(c.stop(9), Math.round(9 * DEFAULTS.stop));
});

test('reduced motion: short cut-in, no flash, no longer hit-stop', () => {
  const c = createCinema({ calm: true });
  c.start(skill, '#ffc8da');
  let n = 1;
  while (!c.step()) n++;
  assert.equal(n, DEFAULTS.calmLength);
  c.hit(true);
  assert.equal(c.view().flash, 0);
  assert.equal(c.stop(9), 9);
});

test('options override timings and display name', () => {
  const c = createCinema({ length: 5, stop: 2, name: s => s.id.toUpperCase() });
  c.start(skill, 'red');
  assert.equal(c.view().name, 'OCTAVE');
  assert.equal(c.view().reading, '');
  let n = 1;
  while (!c.step()) n++;
  assert.equal(n, 5);
  assert.equal(c.stop(3), 6);
  c.end();
  c.hit(true);
  assert.equal(c.view(), null);
});

test('prefersReducedMotion reads matchMedia and is false without a browser', () => {
  assert.equal(prefersReducedMotion({ matchMedia: () => ({ matches: true }) }), true);
  assert.equal(prefersReducedMotion({}), false);
});

// Minimal DOM stand-in, enough for the overlay.
function fakeDoc() {
  const make = tag => {
    const e = { tagName: tag, children: [], className: '', id: '', textContent: '', attrs: {}, parent: null,
      style: { props: {}, setProperty(k, v) { this.props[k] = v; } },
      setAttribute(k, v) { this.attrs[k] = v; },
      append(...c) { for (const x of c) { x.parent = this; this.children.push(x); } },
      remove() { if (this.parent) this.parent.children = this.parent.children.filter(x => x !== this); } };
    return e;
  };
  return { createElement: make, head: make('head'), body: make('body') };
}

test('overlay mounts in the container, shows phases, hides on null, and cleans up', () => {
  const doc = fakeDoc(), host = doc.createElement('div');
  const o = createBurstOverlay({ doc, container: host, id: 'x-burst', zIndex: 7 });
  assert.equal(host.children[0], o.root);
  assert.equal(o.root.id, 'x-burst');
  assert.match(doc.head.children[0].textContent, /#x-burst\{[^}]*z-index:7/);
  assert.match(doc.head.children[0].textContent, /prefers-reduced-motion/);
  const c = createCinema();
  c.start(skill, '#123456');
  o.render(c.view());
  assert.equal(o.root.style.display, 'block');
  assert.equal(o.root.className, 'cut');
  assert.equal(o.root.style.props['--c'], '#123456');
  const calm = createCinema({ calm: true });
  calm.start(skill, 'red');
  o.render(calm.view());
  assert.equal(o.root.className, 'cut calm');
  o.render(null);
  assert.equal(o.root.style.display, 'none');
  o.destroy();
  assert.equal(host.children.length, 0);
  assert.equal(doc.head.children.length, 0);
});

test('hide fades the HUD out during the cut-in only; foot puts the name at the bottom', () => {
  const doc = fakeDoc(), on = new Set();
  doc.documentElement = { classList: { toggle: (k, v) => v ? on.add(k) : on.delete(k), remove: k => on.delete(k) } };
  const o = createBurstOverlay({ doc, id: 'b', foot: true, hide: 'body>:not(#stage)' }), c = createCinema({ length: 2 });
  assert.match(doc.head.children[0].textContent, /\.b-shown :is\(body>:not\(#stage\)\)\{opacity:0!important;pointer-events:none!important/);
  assert.match(doc.head.children[0].textContent, /#b\.cut \.name\{top:auto;bottom:/);
  c.start(skill, 'red'); o.render(c.view());
  assert.ok(on.has('b-shown'));
  o.render(null); // paused: a dialog may be open
  assert.ok(!on.has('b-shown'));
  o.render(c.view()); c.step(); c.step(); o.render(c.view());
  assert.ok(!on.has('b-shown') && on.has('b-back'));
  o.destroy();
  assert.equal(on.size, 0);
});

test('with reduced motion the HUD goes and comes back without fading; a page without a class list is fine', () => {
  const doc = fakeDoc(), on = new Set();
  doc.documentElement = { classList: { toggle: (k, v) => v ? on.add(k) : on.delete(k), remove: k => on.delete(k) } };
  const o = createBurstOverlay({ doc, id: 'b', hide: '.hud' }), c = createCinema({ calm: true, calmLength: 2 });
  assert.match(doc.head.children[0].textContent, /\.b-calm :is\(\.hud\)\{transition:none!important/);
  assert.match(doc.head.children[0].textContent, /reduce\)\{[^@]*\.b-shown :is\(\.hud\)\{transition:none!important\}\.b-back :is\(\.hud\)\{animation:none!important\}/);
  c.start(skill, 'red'); o.render(c.view()); assert.ok(on.has('b-shown') && on.has('b-calm'));
  c.step(); c.step(); o.render(c.view()); assert.equal(on.size, 0);
  o.destroy();
  const bare = createBurstOverlay({ doc: fakeDoc(), hide: '.hud' }); c.start(skill, 'red'); bare.render(c.view()); bare.render(null); bare.destroy();
});

test('nothing of the name is left once the blows begin', () => {
  const o = createBurstOverlay({ doc: fakeDoc() }), c = createCinema({ length: 20 }), box = o.root.children.find(e => e.className === 'name');
  c.start(skill, 'red');
  for (let i = 0; i < 19; i++) { c.step(); o.render(c.view()); }
  assert.ok(Number(box.style.opacity) > 0);
  c.step(); o.render(c.view());
  assert.equal(o.root.className, 'burst');
  assert.equal(box.style.opacity, '0');
  c.start(skill, 'red'); c.step(); o.render(c.view());
  assert.ok(Number(box.style.opacity) > 0);
  o.destroy();
});
