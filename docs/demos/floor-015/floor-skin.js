// ai_assisted: true · human_reviewed: false
// This floor's colours for the shared interface skins (S54): the harbour lamps on white, the tide on the hologram.
import { createUiSkin } from '../../shared/ui-skin/skin.js';

export const ACCENT = { white: '#f7a51c', holo: '#4fd2f7' };
export const floorSkin = (options) => createUiSkin({ floor: 15, accent: ACCENT, panel: 'open', ...options });
