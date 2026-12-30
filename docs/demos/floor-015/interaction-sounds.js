// ai_assisted: true · human_reviewed: false
import { locate } from './acoustics.js';

// @ marks the generated close contact. Other names address the floor's bank.
// Each layer is [sound, level, rate, delay, startPan, endPan, maximumSeconds].
export const DETAILS = {
  crate: [['@split',.88],['clop',.36,.71],['snap',.28,1.25,.023],['grit',.16,1.46,.18]],
  barrel: [['@stave',.9],['thud',.45,.72],['clop',.34,.77,.057],['chain',.19,1.23,.16]],
  spill: [['@splash',.78,1,.072],['puddle',.37,.95,.08],['foam',.17,1.68,.14]],
  scatter: [['@crackle',.7,1,.12],['grit',.29,1.12,.16],['chip',.2,1.66,.24]],
  tumble: [['@latch',.42,.69,.16],['hide',.24,1.32,.11],['clop',.23,1.49,.29]],
  plunge: [['@splash',.93],['thud',.31,.67],['puddle',.46,.89,.008],
    ['spray',.29,1.08,.049,-.41,.39],['foam',.27,1.34,.105],['drip',.13,1.55,.48]],
  soil: [['@crackle',.34,1.64],['thud',.26,1.24],['grit',.18,1.46]],
  rainStep: [['@wet',.22,1.8],['spray',.085,1.88,0,undefined,undefined,.14]],
  wade: [['@wet',.68],['puddle',.29,1.29],['spray',.12,1.57,.041]],
  swim: [['@wet',.6,.81],['suck',.21,1.69,0,undefined,undefined,.34],['puddle',.26,.87,.09]],
  lift: [['@wet',.38,1.5],['spray',.16,1.54],['drip',.16,1.2,.14]],
  ashore: [['@wet',.43,1.37],['drip',.22,1.48,.14],['drip',.1,1.91,.4]],
  fill: [['@pour',.81,1,.09],['puddle',.32,1.19],['suck',.19,1.39,.19],
    ['nick',.09,.81,.94],['drip',.18,1.49,1.04]],
  salvage: [['@wet',.74],['puddle',.27,1.38],['draw',.27,.86,.16],['drip',.25,1.25,.36]],
  fountain: [['@wet',.71],['puddle',.26,1.47],['nick',.36,1.48,.28],['drip',.18,1.6,.37]],
  valve: [['@latch',.96,.66],['steel',.33,.65],['rattle',.21,1.6,.06],
    ['rush',.41,.83,.17],['foam',.37,1.1,.29]],
  rescue: [['@wet',.6],['pull',.34,1.53],['chain',.21,.83,.17],['drip',.18,1.4,.38]],
  salt: [['@flint',.74,1,.061],['grit',.35,.82],['chip',.31,1.4,.09],['glass',.11,1.64,.17]],
  shell: [['@clink',.74,.81],['carapace',.29,1.48],['chip',.22,1.68,.17]],
  herb: [['@crackle',.73],['hide',.25,1.63],['snap',.12,1.87,.16],['grit',.17,1.74,.21]],
  rake: [['@scrape',.66,.94],['grit',.35,.74],['chip',.28,1.4,.34],['drip',.19,1.5,.46]],
  catch: [['@wet',.75],['puddle',.29,1.33],['hide',.26,1.6,.22],['clop',.19,1.15,.36]],
  eat: [['@crackle',.65,.92],['hide',.22,1.36],['bite',.16,1.22,.14],['grit',.11,1.41,.33]],
  oil: [['@wet',.5,1.61],['nick',.15,1.38],['drip',.19,1.55,.12],['draw',.21,.91,.28]],
  repair: [['@scrape',.72],['draw',.28,.83],['steel',.17,1.28,.4],['ring',.08,1.38,.45]],
  forge: [['@clink',.71,.73],['steel',.43,.81],['thud',.3,.84],['ring',.14,1.19,.13]],
  fracture: [['@flint',.76,.59],['steel',.29,.74],['snap',.25,.88,.11],['chip',.2,.78,.18]],
  fire: [['@ember',.66],['jab',.18,.87],['grit',.21,1.32,.13]],
  kindle: [['@ember',.82,.83],['wide',.29,.86],['grit',.19,1.12,.23]],
  weights: [['@clink',.63,.74],['steel',.2,.71],['nick',.18,.85,.17]],
  bell: [['@clink',.61],['ring',.15,1.57],['nick',.18,1.45,.17]],
  chains: [['@latch',.87],['chain',.29,.89],['clop',.28,.86,.26]],
  canvas: [['@cloth',.64,.73],['hide',.28,.72],['wide',.19,1.33,.17]],
  notes: [['@cloth',.6,1.33],['hide',.21,1.54],['grit',.12,1.51,.09]],
  rest: [['@cloth',.67,.82],['hide',.27,.84],['thud',.17,.84,.15],['chime',.09,1.19,.3]],
  shrine: [['@clink',.41],['chime',.21,.85],['ring',.08,1.28,.1]],
  door: [['@latch',.8,.8],['clop',.31,.71],['chain',.17,1.06,.06],['thud',.28,.85,.25]],
  buy: [['@clink',.6],['nick',.18,1.24,0,.27,0],['chip',.14,1.59,.092],['hide',.22,1.13,.19]],
  sell: [['@cloth',.55],['hide',.2,.93],['nick',.22,1.12,.14,-.21,0],['nick',.14,1.41,.21]],
  denied: [['@latch',.42,.77],['clop',.17,.86]],
  puzzle: [['@latch',.57],['chain',.16,1.36],['nick',.16,1.21,.145]]
};

export function detail(audio,key,opts={}) {
  const mix=audio?.mix;
  if(!mix?.layers || !DETAILS[key] || audio.closed || audio.muted || audio.effectsLevel===0 || mix.closed ||
     mix.ctx.state!=='running' || globalThis.document?.hidden) return false;
  const now=mix.ctx.currentTime, id='detail:'+key;
  if(now-(mix.lastCue.get(id)??-1)<(key==='denied' ? .38 : .075)) return false;
  mix.lastCue.set(id,now);
  return mix.layers(DETAILS[key],{...opts,group:'detail'});
}

// One impact per swing, with a short tail for each distinct spilling material.
// A row of crates should never crowd out a boss warning.
export function breakSound(engine,hit,player) {
  let body, spill, scatter, tumble, nearest=Infinity;
  for(const o of hit) {
    const d=(o.x-player.x)**2+(o.z-player.z)**2;
    if(d<nearest) { nearest=d; body=o; }
    if(o.n==='barrel_water'||o.n==='box_fish') spill=o;
    else if(o.n==='barrel_salt'||o.n==='box_shell') scatter=o;
    else if(o.n.startsWith('box_')) tumble=o;
  }
  if(!body) return;
  const pos=o=>engine.camera?.matrixWorld ? locate(player,o,engine.camera) : {gain:1};
  const main=pos(body);
  main.pitch=body.h>1 ? .81:body.h<.5?1.19 : 1;
  main.gain*=Math.min(1.22,1+.07*(hit.length-1));
  detail(engine.audio,body.n.startsWith('barrel')?'barrel':'crate',main);
  if(spill) detail(engine.audio,'spill',pos(spill));
  if(scatter) detail(engine.audio,'scatter',pos(scatter));
  if(tumble) detail(engine.audio,'tumble',pos(tumble));
}

const atSite={
  tidegraves:'fire',rimfold:'bell',bellstones:'notes',windgap:'canvas',
  herring:'catch',southgate:'chains',ambermine:'salt',saltmine:'salt',
  beaconhill:'kindle',northpass:'kindle',eastrim:'kindle',orchard:'herb',
  fenstilt:'notes',lakewatch:'notes',saltworks:'rake',plaza:'fountain',
  market:'weights',barrow:'herb',pineshrine:'scatter',cragshrine:'fill'
};

export function questSound(step) {
  return step.at==='quenchyard' ? (step.tide==='low'?'salvage':'kindle') : atSite[step.at];
}
