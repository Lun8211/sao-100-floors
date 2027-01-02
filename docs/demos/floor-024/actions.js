// Receives RFC-0004 actions from whichever interface is installed. No DOM here.
const released = ['stop','cancel'];
const phases = {'combat.attack':['start','stop','cancel','fire'],'combat.parry':['start','stop','cancel'],'move.sprint':['start','stop','cancel','fire']};
// How a held action ends when a panel opens or the window loses focus.
const ending = {'combat.attack':'cancel','combat.parry':'stop','move.sprint':'stop'};
const whilePaused = ['photo.open','ui.back','ui.map','ui.character','book.hero','book.slot','book.pick','book.equip','book.keep','book.study','book.play','sound.toggle','map.pan','map.zoom','map.pick','map.show','map.size','travel.to','story.next','story.skip','story.choose','story.dial','ui.menu','ui.inventory','menu.page','menu.tab','menu.sort','menu.filter','menu.select','menu.use','menu.drop','menu.slot','menu.guide','menu.gear','menu.setting','menu.export','menu.import','menu.reset'];

export function createActions(handlers, paused = () => false, after = () => {}, facing = 0, turn = () => 1) {
  const axes = {'move.forward':0,'move.left':0,'move.back':0,'move.right':0};
  const held = new Set();
  // `tilt` raises (+) or lowers (-) the camera around the hero, in radians; 0 is the old fixed view.
  let yaw = facing, tilt = 0, analog = false, holding = false;
  function reset() {
    for (const id in axes) axes[id] = 0;
    for (const id of held) {
      held.delete(id);
      handlers[id]({id,phase:ending[id]});
    }
  }
  function handle(event) {
    const {id, phase = 'fire'} = event;
    // A finger or button rests on the picture or has left it; heard also while a panel is open.
    if (id === 'camera.look' && event.hold !== undefined) { holding = Boolean(event.hold); return 'accepted'; }
    if (id in axes) {
      if (released.includes(phase)) { axes[id] = 0; return 'accepted'; }
      if (phase !== 'start') return 'unsupported';
      if (paused()) return 'rejected';
      analog = event.value !== undefined;
      axes[id] = Math.min(1,Math.max(0,event.value ?? 1));
      return 'accepted';
    }
    if (!(phases[id] ?? ['fire']).includes(phase)) return 'unsupported';
    const ends = released.includes(phase);
    if (paused() && !ends && !whilePaused.includes(id)) return 'rejected';
    if (id === 'camera.look') {
      if (!Number.isFinite(event.dx)) return 'rejected';
      yaw -= event.dx*.008*turn();
      if (Number.isFinite(event.dy)) tilt = Math.min(.9,Math.max(-.25,tilt+event.dy*.005*turn()));
      return 'accepted';
    }
    if (!handlers[id]) return 'unsupported';
    // Nothing to end when the start was refused or a reset came first.
    if (ends && !held.delete(id)) return 'rejected';
    if (handlers[id]({...event,phase}) === false) return 'rejected';
    if (phase === 'start') held.add(id);
    return 'accepted';
  }
  return {
    dispatch(event) {
      const result = handle(event);
      if (paused()) reset();
      after(event,result);
      return result;
    },
    reset,
    face(angle) { yaw = angle; },
    // Turned by the game itself, see foe-turn.js.
    turn(by) { yaw += by; },
    get forward() { return axes['move.forward']-axes['move.back']; },
    get right() { return axes['move.right']-axes['move.left']; },
    // A joystick reports how far it is pushed, a key does not.
    get analog() { return analog; },
    get yaw() { return yaw; },
    get tilt() { return tilt; },
    get holding() { return holding; }
  };
}
