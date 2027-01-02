// The main line, joined to the quest the way folk-talk.js and xi-place.js are: one current target, one dialogue box, one pause.
// The box is the one the HUD draws for `view().dialog`; skip, continue and choices are fields of that dialog. No DOM and no Three.js here.
import { createStory, createDirector } from './story.js';
import { ahead, spots, scenes, texts, hints } from './story-data.js';
import { flags, setFlag, readFlags } from './flags.js';

const harbor = ahead.home.at, isle = [400,700], hintSeconds = 12, epilogueRange = 40;
const near = (p, [x,y], reach) => Math.hypot(p.x-x,-p.z-y) <= reach;
const duelScenes = ['duel-open','duel-begin','duel-again'];
const names = {'dawn-harbor':'晨曦漁港','duel-island':'決鬥小島'};

// `ctx`: player (a position in scene metres), store, listed (?flag), ride(placeId), flagged(name) after a switch is written, idle(), stone() for a stone within reach.
export function talkStory(ctx, quest) {
  const {player,store} = ctx, story = ctx.story ?? createStory(store);
  let synced = false, trip = null, boarding = null, hint = null, left = 0;
  const on = () => readFlags(store,{listed:ctx.listed});
  const director = createDirector({story,apply(effect,skipped) {
    if (effect.route) quest.grantRoute?.();
    else if (effect.flag) { setFlag(store,effect.flag); ctx.flagged?.(effect.flag); }
    else if (effect.fight) { if (!skipped) ctx.duel?.(effect.fight); }
    else if (effect.ride) { ctx.ride(effect.ride.to); if (effect.ride.then) director.queue(effect.ride.then); }
    else if (effect.item === 'ticket') return boarding && boarding.from+' → '+boarding.to+'｜'+boarding.time+' 發船';
  }});
  // The board or a shop: whichever of them owns the dialogue box now.
  const extra = () => ctx.extras ?? [];
  const owner = () => [ctx.board,ctx.shop,ctx.winter,ctx.smithy,ctx.herbs,...extra()].find(screen => screen?.opened);
  const all = () => ({...spots,...Object.fromEntries([...(ctx.board?.spots() ?? []),...(ctx.shop?.spots() ?? []),...(ctx.winter?.spots() ?? []),...(ctx.smithy?.spots() ?? []),...(ctx.herbs?.spots() ?? []),...extra().flatMap(m => m.spots())].map(s => [s.name,s]))});
  const here = () => Object.entries(all()).map(([name,s]) => [name,Math.hypot(player.x-s.center[0],-player.z-s.center[1])-s.reach])
    .filter(([,gap]) => gap <= 0).sort((a,b) => a[1]-b[1])[0]?.[0] ?? null;
  function pick(name) {
    if (name === 'board') {
      const kept = story.journal();
      return {...scenes.board,steps:[...scenes.board.steps,...kept.map(i => ({who:'任務紀錄',text:i.title+(i.detail ? '\n'+i.detail : '')+'\n'+i.text}))]};
    }
    if (name === 'stairs') return on().has(flags.bellbackDefeated) ? scenes['stairs-up'] : texts.sealed;
    if (name === 'duel') return story.has('duel1') ? scenes['duel-again'] : scenes['duel-open'];
    if (name === 'console') {
      const clues = quest.clues?.() ?? {}, lacking = [!clues.logbook && '條紋棚下的航簿（晨曦漁港）',!clues.buoy && '南岸紅色浮標（晨曦漁港）',!clues.route && '水閘路線圖（決鬥小島裁判桌）'].filter(Boolean);
      if (on().has(flags.channelOpen)) return texts.done;
      return lacking.length ? texts.missing(lacking) : scenes['console-guide'];
    }
    const outward = name === 'ferry-harbor';
    if (trip?.reasons.length) return texts.halt(trip.reasons);
    boarding = {from:names[outward ? 'dawn-harbor' : 'duel-island'],to:names[outward ? 'duel-island' : 'dawn-harbor'],time:trip?.time ?? ''};
    if (!outward) return scenes['ferry-back'];
    if (story.has('ferry-asked')) return scenes['ferry-out'];
    const {steps:ask,effects:asked} = scenes['ferry-ask'], {steps,effects} = scenes['ferry-out'];
    return {steps:[...ask,...steps],effects:[...asked,...effects]};
  }
  // A clue of the main quest not yet found comes before a desk in the same place: the logbook lies on 澄's counter, where the
  // fishing-kit desk also is, and would otherwise never be offered while the kit is on sale.
  // Only the three clues count; the inner target may also be a townsperson or 汐, who give way to a spot as before.
  const unfound = () => {
    const clue = quest.target(), clues = quest.clues?.() ?? {}, key = clue === 'map' ? 'route' : clue;
    return clue && key in clues && !clues[key] ? clue : null;
  };
  const target = () => director.playing || owner() ? 'story' : unfound() ?? (here() ? 'story-'+here() : quest.target());
  // The step of the main quest once both clues and the route map are in hand; before that `quest` knows it.
  function step() {
    if (!quest.done?.() || !quest.done2?.()) return null;
    const live = on(), beaten = live.has(flags.bellbackDefeated);
    return ahead[beaten ? !story.has('stairs') ? 'stairs' : !story.has('epilogue') ? 'home' : 'over' : live.has(flags.channelOpen) ? 'chamber' : 'console'];
  }
  // The next tutorial step that fits where the player is and what is done, once each.
  function wanted() {
    const clues = quest.clues?.() ?? {}, any = clues.logbook || clues.buoy, both = clues.logbook && clues.buoy;
    return [['plaza',near(player,[0,0],25)],['stone',ctx.stone()],['desk',!any && Math.hypot(player.x+430,player.z+3) < 9],
      ['logbook',clues.logbook && !clues.buoy],['buoy',clues.buoy && !clues.logbook],['both',both],
      ['isle',both && !clues.route && near(player,isle,60)]].find(([key,fit]) => fit && !story.has('hint-'+key))?.[0];
  }
  function update(dt) {
    trip = quest.update(dt) ?? trip;
    // A win kept from before this switch existed still counts.
    if (!synced) { synced = true; if (ctx.beaten?.()) setFlag(store,flags.bellbackDefeated); }
    const busy = director.playing || quest.paused();
    if (!busy && ctx.idle()) {
      if (on().has(flags.bellbackDefeated) && !story.has('epilogue') && near(player,harbor,epilogueRange)) {
        director.queue(trip?.reasons.length ? {...scenes.epilogue,steps:[...scenes.epilogue.steps,...scenes['epilogue-halt'].steps]} : scenes.epilogue);
        story.mark('epilogue-queued');
      }
      director.start();
    }
    // The settings preset: every scene is skipped as it starts, the flags, items and records still land. The duel is the player's to accept and fight.
    if (director.playing && ctx.skipAll?.() && !duelScenes.includes(director.scene)) director.skip();
    if (hint) { left -= dt; if (left <= 0) hint = null; }
    else if (!busy) {
      const key = wanted();
      if (key) { story.mark('hint-'+key); hint = hints[key]; left = hintSeconds; }
    }
    return trip;
  }
  return {
    ...quest,target,update,
    // `far`: it is pointed at from everywhere, also across a wild ground, which the way to it leads through.
    goal() {
      const next = step();
      return next ? next.at && {x:next.at[0],z:-next.at[1],name:next.name,far:true} : quest.goal?.() ?? null;
    },
    inspect() {
      const name = unfound() ? null : here();
      if (director.playing || owner()) return false;
      if (!name) return quest.inspect();
      if (name.startsWith('shop:')) return ctx.shop.open(name.slice(5));
      if (name.startsWith('smith:')) return ctx.smithy.open(name.slice(6));
      if (name.startsWith('gather:') || name.startsWith('herb:')) return ctx.herbs.use(name);
      if (name.startsWith('chest:')) return extra()[0].use(name);
      if (name.startsWith('ruler:')) return extra()[1].use(name);
      if (name.startsWith('pet:')) return extra()[2].use(name);
      if (name.startsWith('life:')) return extra()[3].use(name);
      if (name.startsWith('winter:')) return ctx.winter.use(name);
      if (name.startsWith('search:')) return ctx.board.found(name);
      if (name.startsWith('deliver:')) return ctx.board.deliver(name);
      if (name === 'board' && ctx.board) return ctx.board.open();
      director.play(pick(name));
    },
    advance:() => owner() ? owner().advance() : director.advance(),
    choose(to) {
      if (!owner()) return director.playing ? director.choose(to) : (quest.choose?.(to) || director.choose(to));
      const result = owner().choose(to);
      if (result === 'main') director.play(pick('board'));
      else if (result === 'festival') ctx.winter.openPage();
    },
    skip:() => owner() ? owner().skip() : director.skip(),
    // The dial of a lock dragged on the screen.
    dial:angle => owner()?.dial?.(angle) ?? false,
    close() {
      if (owner()) return owner().skip();
      if (!director.playing) return quest.close();
      director.skip();
    },
    // The duel is over: the result scene plays.
    duelled(result) {
      if (director.playing) return;
      director.play(result === 'draw' ? 'duel-fight' : result === 'win' ? 'duel-win' : result === 'lose' ? 'duel-lose' : texts.noDuel);
    },
    // The boss is down: the switch goes on and the ending plays.
    won() {
      setFlag(store,flags.bellbackDefeated);
      if (!story.has('victory')) director.play('victory');
    },
    // One line on the small panel: the short tip.
    hint:() => hint ? '提示：'+(hint.short ?? hint.tip ?? hint.line) : '',
    story,
    paused:() => director.playing || Boolean(owner()) || quest.paused(),
    view() {
      const view = quest.view(), name = unfound() ? null : here();
      return {...view,objective:step()?.text ?? view.objective,prompt:view.prompt && !name ? view.prompt : name ? {target:'story',label:all()[name].label} : null,dialog:owner()?.view() ?? director.view() ?? view.dialog};
    }
  };
}
