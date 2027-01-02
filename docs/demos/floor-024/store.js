// Everything this floor keeps in the browser goes through here. Names and formats stay, so that nobody loses progress.
// Contract and the way to the shared save: floors/floor-024/system-modules.md.
import { openSave } from './save-adapter.js';
export const keys = {bells:'floor-024.bells',route:'floor-024.bells.map',hero:'floor-024:hero',
  map:'floor-024:map',learned:'floor-024:skills',loadout:'floor-024:loadout',flags:'floor-024:flags',story:'floor-024:story',growth:'floor-024:growth',bag:'floor-024:bag',board:'floor-024:board',wallet:'floor-024:wallet',shop:'floor-024:shop',settings:'floor-024:settings',mastery:'floor-024:mastery',winter:'floor-024:winter',gear:'floor-024:gear',herbs:'floor-024:herbs',chests:'floor-024:chests',ruler:'floor-024:ruler',pets:'floor-024:pets',stops:'floor-024:stops',fishing:'floor-024:fishing',mining:'floor-024:mining',life:'floor-024:life',questLog:'floor-024:quest-log',stall:'floor-024:stall'};

// The adapter moves the old floor save into S06 and falls back to local storage if S06 is unavailable.
export const openLocalStore = () => openSave({floor:24, on:true});
