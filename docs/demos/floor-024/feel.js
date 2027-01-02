// How a blow feels: the hit-stop it holds, the shake of the camera and the buzz of the phone. All of it is the shared module
// (docs/shared/feel); this is the one instance that fight.js, boss-group.js and main.js use together, with its usual numbers.
import { browserVibrate, createFeel } from '../../shared/feel/feel.js';
export { hitStop } from '../../shared/feel/feel.js';

export const feel = createFeel({vibrate:browserVibrate()});
