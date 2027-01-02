// Posts, ropes, lamps and reed that come between the camera and the hero dissolve into a fine screen pattern.
// Thin wrapper over the shared module (docs/shared/camera/see-through.js): one sight for the whole floor,
// same defaults as before, so the floor keeps its old calls. No extra draw, no sorting.
import * as T from 'three';
import { createSeeThrough, markThin as sharedMarkThin } from '../../shared/camera/see-through.js';

const sight = createSeeThrough();

export const lookAtHero = hero => sight.update(hero, 0, true);

// With `marked`, only the parts whose attribute `thin` is set dissolve.
export const seeThrough = (material, marked = false) => sight.patch(material, marked);

// Everything of a model, each material once.
export function seeThroughAll(root) {
  const done = new Set();
  root.traverse(o => { for (const m of o.isMesh ? [o.material].flat() : []) if (!done.has(m)) { done.add(m); seeThrough(m); } });
}

// For batches, where every part needs the same attributes.
export const markThin = (geometry, thin) => sharedMarkThin(geometry, thin, T.BufferAttribute);
