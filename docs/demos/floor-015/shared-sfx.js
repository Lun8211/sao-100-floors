// ai_assisted: true · human_reviewed: false
// S09 shared sound files for both entry pages. `play` answers false while a file is missing, still loading or switched
// off (?sfx=local); the caller then keeps its own synthesised sound, so nothing ever goes silent.
import { createSharedSfx } from '../../shared/audio/sfx-player.js';

const steps = (name) => [1, 2, 3].map((n) => `footstep-${name}-0${n}.ogg`);
const MAP = {
  slash: { file: 'combat-slash-steel.ogg', gain: 0.5 },
  skill: { files: ['../skill_slash_1.ogg', '../skill_slash_2.ogg', '../skill_slash_3.ogg'], gain: 0.6 },
  hit: { file: 'combat-hit.ogg', gain: 0.65 },
  blunt: { file: 'combat-impact-blunt.ogg', gain: 0.7 },
  parry: { file: 'combat-parry-clang.ogg', gain: 0.65 },
  switch: { file: 'combat-switch-dash.ogg', gain: 0.6 },
  dodge: { file: 'combat-dodge.ogg', gain: 0.5 },
  shatter: { file: 'sys-polygon-shatter.ogg', gain: 0.6 },
  safe: { file: 'sys-safe-zone-block.ogg', gain: 0.55 },
  quest: { file: 'quest-update.ogg', gain: 0.6 },
  anvil: { file: 'craft-anvil-strike.ogg', gain: 0.6 },
  heal: { file: 'item-crystal-shatter.ogg', gain: 0.6 },
  gate: { file: 'sys-teleport-gate.ogg', gain: 0.5 },
  step_stone: { files: steps('stone'), gain: 0.34 },
  step_wood: { files: steps('wood'), gain: 0.34 },
  step_water: { files: steps('shallow-water'), gain: 0.34 },
  step_salt: { files: steps('snow-ice'), gain: 0.32 },
  step_mud: { files: steps('mud-leaf'), gain: 0.34 },
  step_grass: { files: steps('grass'), gain: 0.32 }
};

/** `engine` is a floor audio engine with `ctx` and `sfxBus`; its bus already carries volume and mute. */
export function connectSharedSfx(engine) {
  const sfx = createSharedSfx({ map: MAP, getContext: () => engine.ctx, getDestination: () => engine.sfxBus });
  let asked = false;
  return (name, options) => {
    if (!engine.ctx) return false;
    if (!asked) { asked = true; sfx.preload(); }
    return sfx.play(name, options);
  };
}
