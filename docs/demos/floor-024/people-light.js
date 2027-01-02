// Moved to the shared anime module; this path stays for whoever still imports it.
import { lightPeople } from '../../shared/anime/people-light.js';
import { createSeeThrough } from '../../shared/camera/see-through.js';

export { setPeopleLight, compile, lightBeast, lightPeople } from '../../shared/anime/people-light.js';

// For people who walk past the camera: the whole figure thins out within two metres of it.
export const seeThroughFigure = createSeeThrough().patchFigure;

// Everybody but the heroes: lit like them, and thinning out when the camera comes within two metres.
export function lightTownsfolk(root) {
  lightPeople(root);
  const done = new Set();
  root.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial && !done.has(o.material)) { done.add(o.material); seeThroughFigure(o.material); } });
}
