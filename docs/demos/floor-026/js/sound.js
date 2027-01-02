// What you hear, following floors/floor-026/audio.md. The best sound on this floor is the air around
// you, so music gives way to it: there are tunes on the hillside and none at all under the tree.
// Every sound is its own file, so each can stop on its own.
import { BgmCrossfader } from '../../../shared/audio/bgm-player.js?v=1';
import { createSharedSfx } from '../../../shared/audio/sfx-player.js';
import { unlockOnTap, pauseInBackground } from '../../../shared/phone/sound.js?v=1';
import { clamp, mix, smooth, distanceTo, southPath, northPath } from './land.js';
import { TOWN, HOUSES, deck, toBox, toPaving } from './town-plan.js';
import { createClosing } from './windows.js';

// The files live with the rest of the floor, outside the part of the project that becomes the website.
// On the website they are read from the project's main branch, as Floor 3 does.
const HERE = new URL('../../../../floors/floor-026/audio/', import.meta.url).href;
const PROJECT = 'https://raw.githubusercontent.com/waterdolphinkiller/sao-100-floors/main/floors/floor-026/audio/';
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const TUNES = { town: '01-the-view-town', morning: '02-before-the-mist-lifts-morning', afternoon: '03-long-afternoon', sunset: '04-the-way-home-sunset', night: '05-one-lantern-night' };
const KEY = 'f026.sound', LIFT = 5, MUSIC = .56; // LIFT: decibels added to everything, as in the approved listening scene
const db = v => 10 ** (v / 20), pick = n => 1 + Math.floor(Math.random() * n);

// Single strikes inside the approved bell recordings: [file, second, how long it rings alone]. One bell
// for each goat, all from the same chord. The leader's is the lowest.
const STRIKES = [
  [['goat-bells-grazing', 29.87, 2.6]], [['goat-bells-few', 13.52, 2.6], ['goat-bells-few', 30.44, 2.6]], [['goat-bells-few', 4.37, 2.6], ['goat-bells-few', 19.37, 2.6]],
  [['goat-bells-few', 40.13, 2.6], ['goat-bells-few', 24.42, 2.6]], [['goat-bells-few', 46.01, 2.6]], [['goat-bells-few', 36.34, 2.6]],
];

const porches = HOUSES.map(deck).filter(b => b?.floor), inTown = (x, z) => Math.hypot(x - TOWN.x, z - TOWN.z), CHOPPING = [92, 1112]; // somebody splits wood behind the last houses in the south-east

export function createSound({ onChange, onFail }) {
  let ctx = null, out = null, meter = null, bgm = null, steps = null, base = LOCAL ? HERE : PROJECT, began = 0, on = true, wait = 0, failed = false, tune = null;
  let guitar = null, nextNote = 0, nextClink = 0, nextShutter = 0, flown = false, rung = 0;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch { /* private window */ }
  const files = new Map(), loops = {};

  async function load(name) {
    const get = async from => { const r = await fetch(from + name + '.ogg'); if (!r.ok) throw new Error(`${r.status} ${name}`); return ctx.decodeAudioData(await r.arrayBuffer()); };
    try { return await get(base); } catch (error) { if (base === PROJECT) throw error; base = PROJECT; return get(base); }
  }
  const closing = createClosing(); // shutters
  const file = name => { if (!files.has(name)) files.set(name, load(name).catch(error => { if (!failed) { failed = true; console.warn('A sound could not be loaded', error); onFail?.(); } files.delete(name); return null; })); return files.get(name); }; // one that failed is asked for again next time

  // A place around you. Only the direction is real; how loud it is, is decided below.
  function place() {
    const p = ctx.createPanner(); p.panningModel = 'equalpower'; p.rolloffFactor = 0; p.connect(out);
    return { node: p, set(x, y, z, atOnce = false) { if (p.positionX && atOnce) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else if (p.positionX) { const t = ctx.currentTime; p.positionX.setTargetAtTime(x, t, .08); p.positionY.setTargetAtTime(y, t, .08); p.positionZ.setTargetAtTime(z, t, .08); } else p.setPosition(x, y, z); } };
  }
  // A sound that goes round and round. It is fetched the first time it is needed, and joins in step with the rest.
  function loop(name, { placed = false, dull = 0 } = {}) {
    const gain = ctx.createGain(), spot = placed ? place() : null, soft = dull ? ctx.createBiquadFilter() : null; gain.gain.value = 0;
    if (soft) { soft.type = 'lowpass'; soft.frequency.value = dull; soft.Q.value = .4; }
    let started = false, level = 0;
    const last = soft ?? spot?.node ?? out; gain.connect(last); if (soft) soft.connect(spot?.node ?? out);
    return {
      spot, soft, get level() { return level; },
      to(target, speed = 1.2) {
        level = target;
        if (target > .0005 && !started) {
          started = true;
          file('sounds/' + name).then(buffer => { if (!buffer) return void setTimeout(() => { started = false; }, 15000); const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.connect(gain); s.start(0, (ctx.currentTime - began) % buffer.duration); });
        }
        gain.gain.setTargetAtTime(target, ctx.currentTime, speed);
      },
    };
  }
  async function once(name, level, at = null, dull = 0) { // dull: where its treble starts to go, in hertz, for one that is far away
    const buffer = await file('sounds/' + name); if (!buffer || !ctx) return null;
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buffer; g.gain.value = level; if (dull) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = dull; f.Q.value = .4; s.connect(f); f.connect(g); } else s.connect(g);
    if (at) { const p = place(); p.set(...at, true); g.connect(p.node); s.onended = () => p.node.disconnect(); } else g.connect(out);
    s.start(); return { stop(seconds = .6) { g.gain.setTargetAtTime(0, ctx.currentTime, seconds / 3); s.stop(ctx.currentTime + seconds * 2); } };
  }

  function strike(goat, level, at) { // one goat's bell
    const [name, from, long] = STRIKES[goat % STRIKES.length][Math.floor(Math.random() * STRIKES[goat % STRIKES.length].length)];
    file('sounds/' + name).then(buffer => {
      if (!buffer || !ctx) return; const s = ctx.createBufferSource(), g = ctx.createGain(), p = place(), t = ctx.currentTime; s.buffer = buffer; s.playbackRate.value = .995 + .01 * Math.random();
      g.gain.setValueAtTime(level, t); g.gain.setValueAtTime(level, t + long * .6); g.gain.linearRampToValueAtTime(0, t + long); s.connect(g); p.set(...at, true); g.connect(p.node); s.onended = () => p.node.disconnect(); s.start(t, Math.max(0, from - .012), long); rung++;
    });
  }

  function start() { // called once you have come in; browsers allow sound only after a click or a key
    if (ctx) return;
    const Context = window.AudioContext ?? window.webkitAudioContext; if (!Context) return onFail?.();
    ctx = new Context(); out = ctx.createGain(); out.gain.value = on ? db(LIFT) : 0;
    const guard = ctx.createDynamicsCompressor(); guard.threshold.value = -8; guard.ratio.value = 12; guard.attack.value = .004; guard.release.value = .2;
    meter = ctx.createAnalyser(); meter.fftSize = 2048; out.connect(guard); guard.connect(meter); meter.connect(ctx.destination);
    began = ctx.currentTime;
    Object.assign(loops, {
      wind: loop('hill-wind'), leaves: loop('tree-leaves'), near: loop('birds', { placed: true }), far: loop('birds', { placed: true, dull: 5000 }), sheep: loop('sheep', { placed: true, dull: 4200 }),
      grazing: loop('goat-bells-grazing', { placed: true, dull: 2600 }), walking: loop('goat-bells-walking', { placed: true, dull: 2600 }), wood: loop('wood-chopping', { placed: true }),
    });
    steps = createSharedSfx({ map: { grass: [1, 2, 3].map(n => `footstep-grass-0${n}.ogg`), path: { files: [1, 2, 3].map(n => `footstep-mud-leaf-0${n}.ogg`), pitch: 1.06 }, stone: [1, 2, 3].map(n => `footstep-stone-0${n}.ogg`), wood: [1, 2, 3].map(n => `footstep-wood-0${n}.ogg`) }, getContext: () => ctx, getDestination: () => out, isEnabled: () => on });
    steps.preload();
    for (const name of ['birds-fly-up', 'flock-running', 'roots-tearing', 'ground-falls', 'burr-whine-1', 'burr-whine-2', 'burr-whine-3', 'lamb-lost-1', 'lamb-lost-2', 'ewe-call-1', 'ewe-call-2']) file('sounds/' + name); // a warning can't wait for a download
    file('sounds/hill-wind').then(() => { // by now it is clear where the files are
      bgm = new BgmCrossfader({ tracks: Object.fromEntries(Object.entries(TUNES).map(([k, v]) => [k, base + v + '.ogg'])), defaultVolume: MUSIC, onFallback: () => {} }); bgm.setMuted(!on, 0);
    });
    unlockOnTap(() => { if (ctx.state !== 'running' && ctx.state !== 'closed' && !document.hidden) ctx.resume().catch(() => {}); if (bgm && !bgm.unlocked) bgm.unlock(); });
    pauseInBackground({ pause: () => ctx.suspend(), resume: () => ctx.resume(), close: () => { bgm?.destroy(); ctx.close(); } });
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function step(surface, running) { if (ctx?.state === 'running') steps?.play(surface, { gain: (running ? .30 : .17) * ({ path: 1.25, stone: .95, wood: .9 }[surface] ?? 1), pitch: .94 + .12 * Math.random() }); }

  const faces = { a: null };
  function update(dt, { camera, player, day, rest, lights, herd, hollows, shepherd, lamb }) {
    const heard = hollows.heard.splice(0), bleats = lamb.heard.splice(0), cries = shepherd ? shepherd.stubborn.heard.splice(0) : [];
    if (!ctx || ctx.state !== 'running') return;
    const eye = camera.position, L = ctx.listener, f = camera.getWorldDirection(faces.a ??= camera.position.clone()), t = ctx.currentTime;
    if (L.positionX) { L.positionX.value = eye.x; L.positionY.value = eye.y; L.positionZ.value = eye.z; L.forwardX.value = f.x; L.forwardY.value = f.y; L.forwardZ.value = f.z; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; } else { L.setPosition(eye.x, eye.y, eye.z); L.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
    // The ground giving way: each warning is its own sound, and the everyday ones stop one at a time.
    const trouble = hollows.active, soon = trouble?.t ?? -99, how = trouble ? Math.hypot(trouble.x - eye.x, trouble.z - eye.z) : 999, noticed = 1 - smooth(how, 150, 260);
    const birdsGone = trouble?.stop ? noticed * (soon < 42 ? 1 : 0) : 0, flockHush = trouble?.stop && soon > -12 && soon < 24 ? 1 : 0, noTune = noticed > .3 && (trouble.stop ? soon < 30 : soon < 14);
    for (const { name, at } of heard) {
      const p = at ?? herd.heart, dx = p.x - eye.x, dz = p.z - eye.z, d = Math.hypot(dx, dz) || 1, quiet = 1 - smooth(d, 180, 420); if (!quiet) continue;
      const level = { 'birds-fly-up': db(-9) * Math.min(1, (30 / d) ** .8), 'flock-running': db(-5) * Math.min(1, (34 / d) ** .75), 'roots-tearing': db(0) * Math.min(1, (22 / d) ** .8), 'ground-falls': db(-1) * Math.min(1, (30 / d) ** .6) }[name] * quiet;
      once(name, level, [eye.x + dx / d * Math.min(6, d), eye.y + (at?.floor && d < 20 ? -1.5 : 0), eye.z + dz / d * Math.min(6, d)]);
    }
    // Burr, at the edge of the hollow ground: a low whine you can still hear from some way ahead, and his claws in the turf when you pull.
    for (const { name, at } of cries) {
      const dx = at.x - eye.x, dy = (at.y ?? eye.y) + .3 - eye.y, dz = at.z - eye.z, d = Math.hypot(dx, dy, dz) || 1, near = Math.min(1, (5 / d) ** .75) * (1 - smooth(d, 42, 75)); if (!near) continue;
      if (name === 'scuffle') steps?.play('grass', { gain: .26 * near, pitch: .74 + .08 * Math.random() }); else once(name, db(-9) * near, [eye.x + dx / d * Math.min(6, d), eye.y + dy / d * Math.min(6, d), eye.z + dz / d * Math.min(6, d)]);
    }
    // The lamb calls to its mother, and she to it. When it is lost, you can hear it right across the hill, but not under the tree.
    for (const { name, at, loud, lost, far } of bleats) { if (!name) continue; const dx = at.x - eye.x, dy = (at.y ?? eye.y) + .4 - eye.y, dz = at.z - eye.z, d = Math.hypot(dx, dy, dz) || 1, near = lost ? Math.min(1, (30 / d) ** .38) * (1 - smooth(d, 400, 500)) * smooth(Math.hypot(player.at.x, player.at.z), 56, 72) : far ? Math.min(1, (14 / d) ** .5) * (1 - smooth(d, 210, 300)) : Math.min(1, (5 / d) ** .7) * (1 - smooth(d, 70, 130)); if (near) once(name, db(lost ? -1 : far ? -6 : -10) * loud * near, [eye.x + dx / d * Math.min(6, d), eye.y + dy / d * Math.min(6, d), eye.z + dz / d * Math.min(6, d)], lost || far ? mix(9000, 2800, smooth(d, 20, 300)) : 0); }
    // A bell close by rings when that goat moves its neck, not before and not after.
    for (let i = 0; i < 6; i++) {
      const b = herd.beasts[i]; if (!b.rang) continue; const loud = b.rang, d = Math.hypot(b.x - eye.x, b.z - eye.z, (b.y ?? eye.y) - eye.y); b.rang = 0;
      if (d < 55 && !herd.asleep) strike(i, db(-9) * loud ** .7 * Math.min(1, 4 / d) ** .85 * (1 - smooth(d, 40, 55)) * (rest.seconds > 0 && rest.seconds < 20 ? .6 : 1), [eye.x + (b.x - eye.x) / d * 6, eye.y + (b.y + .7 - eye.y) / d * 6, eye.z + (b.z - eye.z) / d * 6]);
    }
    if ((wait -= dt) > 0) return; wait = .15;
    const m = day.minute, r = Math.hypot(player.at.x, player.at.z), top = 1 - smooth(r, 46, 84), sat = rest.seconds, sitting = sat > 0;
    const toward = (x, z, y = 0) => { const dx = x - eye.x, dz = z - eye.z, d = Math.hypot(dx, dz) || 1; return [eye.x + dx / d * 6, eye.y + y, eye.z + dz / d * 6, d]; };
    const light = smooth(m, 3, 9) * (1 - smooth(m, 84, 91)), nightly = day.phase === 'night'; // when small birds sing

    // Air. A little stronger at the top; leaves only under the crown.
    loops.wind.to(db(-7) * mix(.85, 1, top)); loops.leaves.to(db(-1) * (1 - smooth(r, 40, 78)) * (nightly ? .7 : 1));

    // Birds keep their distance from someone at the tree, until you have sat still for a while.
    const home = sat > 90; loops.near.spot.set(eye.x - 4, eye.y + 5, eye.z - 1.5); loops.near.to(db(-11) * light * (home ? 1 : 0) * (1 - birdsGone), home ? .8 : 1.5);
    if (home && !flown && light > .3) { flown = true; once('birds-fly-up', db(-22), [eye.x - 4, eye.y + 4, eye.z]); } if (!sitting) flown = false;
    const lark = toward(260 * Math.cos(m), 260 * Math.sin(m), 3); loops.far.spot.set(...lark.slice(0, 3)); loops.far.to(db(-15) * light * mix(1, .42, top) * (1 - birdsGone), birdsGone ? .5 : 2);

    // Bells, sheep and the town reach you faintly at first; after twenty seconds of sitting you notice them.
    const flock = herd.asleep ? null : [herd.heart.x, herd.heart.z], faint = mix(1, sat > 20 ? 1 : .38, top), slow = sat > 20 && sat < 26 ? 1.8 : 1.2;
    if (flock) {
      const at = toward(...flock), near = clamp((420 / at[3]) ** .7, .22, 1.7), notice = mix(1, faint, smooth(at[3], 50, 150)), alone = mix(.5, 1, smooth(at[3], 18, 60)), going = herd.going, sheep = toward(flock[0] + 8, flock[1] + 6), clear = mix(2600, 9000, 1 - smooth(at[3], 40, 260));
      for (const [k, busy] of [['grazing', !going], ['walking', going]]) { loops[k].spot.set(...at.slice(0, 3)); loops[k].soft.frequency.setTargetAtTime(clear, t, .5); loops[k].to(busy && !flockHush ? db(k === 'walking' ? -13 : -10) * near * notice * alone : 0, flockHush ? .25 : slow); }
      loops.sheep.spot.set(...sheep.slice(0, 3)); loops.sheep.to(db(-9) * Math.min(near, 1.2) * notice * (1 - flockHush), flockHush ? .25 : slow);
    } else for (const k of ['grazing', 'walking', 'sheep']) loops[k].to(0);
    const town = toward(0, 1000), work = smooth(m, 12, 18) * (1 - smooth(m, 82, 88)), home2 = 1 - smooth(inTown(player.at.x, player.at.z), 110, 260), chop = toward(...CHOPPING), axe = home2 > .5 ? chop : town;
    // The recording is of an axe some way off, so in the town it stays quiet and never comes close.
    loops.wood.spot.set(...axe.slice(0, 3)); loops.wood.to(work * mix(mix(db(-3) * clamp(560 / town[3], .3, 1), db(-12) * clamp(70 / chop[3], .45, 1), home2), db(sat > 20 ? 0 : -13), top), slow);
    // Shutters. In the town you hear each one that closes near you; from the hill, now and then one of them.
    let clacks = 0; for (const w of closing(m + .005)) { // the recording claps shut after three tenths of a second
      const at = toward(w.x, w.z, clamp(w.y - eye.y, -1, 3)), near = Math.min(1, (7 / at[3]) ** .85) * (1 - smooth(at[3], 45, 90)); if (near > .01 && clacks++ < 3) once('shutter-' + pick(2), db(-5) * near, at.slice(0, 3)); }
    if (home2 < .3 && m > 86 && m < 101 && t > nextShutter) { if (nextShutter) once('shutter-' + pick(2), db(-3) * clamp(460 / town[3], .16, 1), town.slice(0, 3)); nextShutter = t + 4 + 8 * Math.random(); }

    // The handle of the scout's lantern taps against it, every second step.
    const L2 = lights.lantern, far = Math.hypot(L2.x - eye.x, L2.z - eye.z);
    if (nightly && lights.lit > .05 && far < 180 && t > nextClink) { nextClink = t + .82 * (.96 + .08 * Math.random()); once('lantern-clink-' + pick(3), db(-4 - 20 * smooth(far, 45, 180)) * lights.lit, toward(L2.x, L2.z).slice(0, 3)); }

    // After forty-five seconds: now and then one soft guitar note, never a tune. It stops when you stand up.
    if (sat > 45) { if (!nextNote) nextNote = t + 4 + 6 * Math.random(); if (t > nextNote) { nextNote = t + 40 + 20 * Math.random(); once('guitar-note-' + pick(5), db(-9)).then(n => { guitar = n; }); } }
    else { nextNote = 0; guitar?.stop(); guitar = null; }

    // Tunes, on the hillside only, one for each part of the day.
    if (bgm) {
      // In the town its own tune, until night falls; then the night's, as on the hill.
      const here = inTown(player.at.x, player.at.z) < (tune === 'town' ? 190 : 150) && day.phase !== 'night', want = r > (tune ? 74 : 94) && !noTune ? here ? 'town' : day.phase : null;
      if (want !== tune) { if (want) bgm.play(want, { fadeInMs: 6000, fadeOutMs: 5000, restart: true }); else bgm.stop({ fadeMs: 6000 }); tune = want; }
    }
  }
  return {
    start, step, update,
    get on() { return on; }, get context() { return ctx; }, get tune() { return tune; }, get player() { return bgm; }, get rung() { return rung; }, loops,
    /** Seconds into the wind's loop as you hear it now, or null when there is no sound. */
    get airTime() { return ctx?.state === 'running' && on ? ctx.currentTime - began - (ctx.outputLatency || ctx.baseLatency || 0) : null; },
    /** Loudness coming out right now (without the tunes), in decibels. For checking. */
    level() { if (!meter) return null; const a = new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(a); let s = 0, p = 0; for (const v of a) { s += v * v; p = Math.max(p, Math.abs(v)); } return { rms: 10 * Math.log10(s / a.length + 1e-12), peak: 20 * Math.log10(p + 1e-9) }; },
    set(value) { on = value; try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* it just won't be remembered */ } if (ctx) out.gain.setTargetAtTime(on ? db(LIFT) : 0, ctx.currentTime, .12); bgm?.setMuted(!on); onChange?.(on); },
    surface: (x, z) => inTown(x, z) < TOWN.wall + 3 && (porches.some(b => toBox(b, x, z) < .1) ? 'wood' : toPaving(x, z) < .1 ? 'stone' : null) || (distanceTo(southPath, x, z) < 1.15 || distanceTo(northPath, x, z) < 1.15 ? 'path' : 'grass'),
  };
}
