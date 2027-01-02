// ai_assisted: true · human_reviewed: false
// Listening study B. Fields after the delay specify a pan sweep and an
// optional audible duration in seconds (independent of playback rate).
export const ACTIONS = {
  evade: [
    ['spray',.22,1.08,0,.25,-.3], ['arc',.51,1.43,0,.92,-.91],
    ['thud',.29,.68,.096], ['jab',.37,1.65,.105,.78,-.91], ['chime',.13,1.24,.19], ['grit',.13,1.72,.01]
  ],
  block: [
    ['dent',.48,.96], ['thud',.47,.72,.012], ['steel',.31,.89,.015],
    ['ring',.135,.52,.01,0,0,.31], ['hide',.18,.81,.146]
  ],
  wetRoll: [
    ['spray',.24,1.34], ['puddle',.52,1.28,.016,-.35,.13], ['thud',.34,.91,.122],
    ['wide',.28,1.6,0,-.4,.45], ['foam',.2,1.88,.114,-.28,.43,.34],
    ['puddle',.31,1.67,.326,.19,.37], ['hide',.26,1.33,.346]
  ],
  spring: [['jab',.18,.85,.015], ['thud',.16,1.37,.01]],
  land: [['thud',.44,.77,.01], ['nick',.12,1.24,.07], ['hide',.18,1.16,.123]],
  ladder: [
    ['clop',.32,1.18,0,-.18,-.16], ['grit',.23,1.3], ['chain',.22,1.26,.045,.12,.18],
    ['hide',.29,1.18,.21], ['clop',.25,1.4,.265,.21,.11], ['thud',.43,.91,.396],
    ['steel',.17,.61,.423], ['ring',.08,.38,.43,0,0,.48]
  ],
  rungs: [
    ['steel',.25,1.16,0,-.17,-.11], ['chain',.19,1.18,.05], ['hide',.27,.92,.16],
    ['steel',.31,.95,.24,.13,.11], ['thud',.33,.83,.42], ['ring',.07,.52,.43,0,0,.45]
  ],
  sword: [
    ['hide',.21,1.26], ['nick',.34,.85], ['draw',.42,1.07,.024,-.38,.42],
    ['ring',.082,1.02,.277,.33,.15], ['jab',.18,1.44,.255,-.22,.44]
  ],
  rapier: [['nick',.2,1.22], ['draw',.33,1.52,.02,-.4,.51], ['ring',.055,1.65,.2]],
  hammer: [['clop',.31,.8], ['chain',.21,.78,.03], ['thud',.26,.9,.24]],
  falchion: [['hide',.22,.78], ['draw',.4,.85,.04,-.35,.34], ['ring',.1,.77,.33]],
  mine: [
    ['arc',.2,1.6,.01], ['steel',.48,.74,.183], ['rock',.42,1.36,.19],
    ['ring',.13,.61,.19], ['chip',.19,1.21,.348,-.33,-.46],
    ['nick',.11,1.41,.531,.4,.56], ['chip',.11,1.54,.704,.1,-.27]
  ],
  unlock: [
    ['nick',.35,1.15], ['steel',.18,1.33,.1], ['rattle',.17,.82,.147,-.2,.25,.384],
    ['clop',.21,.77,.326], ['thud',.27,.84,.48]
  ],
  coins: [['nick',.22,1.39,.536,.2,.28], ['chime',.16,.92,.56], ['chip',.127,1.43,.651,-.23,.2]]
};

export function contact(surface, wet) {
  if (wet || surface === 'water') return 'step_water';
  return ({wood:'step_wood', grass:'step_grass', salt_crust:'step_salt',
    salt_mud:'step_mud', slime:'step_mud'})[surface] || 'step_stone';
}

export function jumpContact(engine, landing, surface, wet) {
  const mix = engine.mix;
  if (!mix || engine.closed) return;
  const step = contact(surface,wet);
  const played = engine.shared.contact(step, {pitch:landing ? .87 : 1.27, gain:landing ? 1.15 : .71});
  if (!played) {
    if (mix.bank) mix.foot(step,landing ? .87 : 1.27);
    else if (engine.playFootstep) engine.playFootstep(wet ? 'water' : surface);
    else engine.playStep(wet);
  }
  mix.cue(landing ? 'land' : 'spring');
  if (landing) mix.nextFoot = engine.ctx.currentTime + .145;
}
