// The save of this floor: one object with a version, under one key, in place of the keys that used to lie around.
// How it works is in docs/shared/aincrad-save/floor-save.js; the names and the stored format stay as they were.
// Its shape follows what #386 proposes for aincrad-save (openSave({floor}) gives an object the game reads and writes by key),
// so that the shared save can take this one's place: floors/floor-024/system-modules.md.
import { createFloorSave } from '../../shared/aincrad-save/floor-save.js';

export const { saveKey, format, version, problem, openSave } = createFloorSave({floor:24,prefix:'floor-024',keep:['floor-024:settings']});
