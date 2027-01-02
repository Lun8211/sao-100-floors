import { guardian as spec } from './combat-data.js';
import { floor, toMap } from './chamber-plan.js';

// How far ahead of the middle of its body the charge can strike a hero `gap` metres away: the run, the last step of it, and the front of the body.
export function chargeLength(gap, m = spec.moves.charge) {
  return Math.min(m.most,gap+m.past)+m.speed/60+m.body[1][2]+m.reach;
}

const [cx,cy] = toMap([0,0]), cz = -cy;

export function drawBossEffects({boss,rules,strikers,areas,fx,time}) {
  const [ring,wall] = strikers.slice(-2), {moves} = spec;
  const mDrift = moves.drift;
  if (boss.state === 'drift' && boss.t > 0 && boss.t < mDrift.warn && boss.driftStart) {
    const [x,z,yaw] = boss.driftStart;
    areas.lane?.(x,floor,z,yaw,2*mDrift.span,mDrift.width,boss.t/mDrift.warn,time);
  } else if (boss.state === 'charge') {
    const m = moves.charge;
    const length = chargeLength(Math.hypot(rules.player.x-boss.x,rules.player.z-boss.z));
    areas.lane?.(boss.x,floor,boss.z,boss.yaw,length,2*m.reach,boss.t/m.warn,time);
  } else areas.lane?.(0,0,0,0,0,0,0,time);

  if (boss.state === 'strike' || boss.state === 'sweep') {
    const m = moves[boss.state];
    const k = boss.t > 0 && boss.t < m.warn ? boss.t/m.warn : 0;
    const sign = strikers[0].sign;
    const size = m.reach ?? moves.strike.reach;
    if (sign && k > 0) areas.edge?.(sign[0],sign[1],sign[2],size,k,time);
    else areas.edge?.(0,0,0,size,0,time);
  } else areas.edge?.(0,0,0,0,0,time);

  if (ring.live) areas.ring(ring.cx,floor,ring.cz,ring.radius,moves.ring.thick,1,time);
  else if (boss.state === 'ring' && boss.t < moves.ring.warn) areas.ring(boss.x,floor,boss.z,(boss.t/60*5)%5,.35,.5*boss.t/moves.ring.warn,time);
  else areas.ring(0,0,0,0,0,0,time);

  const flow = moves.flow, [su,sv] = boss.side ?? [0,0], across = su ? 2*flow.edges[1] : 2*flow.edges[0];
  const way = Math.atan2(-su,sv), place = at => su ? [at,cz] : [0,cz-at];
  const currentDepth = su ? 2*flow.edges[0] : 2*flow.edges[1];
  if (wall.live) areas.current?.(cx,boss.water,cz,way,across,currentDepth,1,time);
  else if (boss.state === 'flow' && boss.t < flow.warn) areas.current?.(cx,boss.water,cz,way,across,currentDepth,boss.t/flow.warn,time);
  else areas.current?.(cx,boss.water,cz,way,across,currentDepth,0,time);
  if (wall.live) areas.wall(...place(wall.at).flatMap((v,i) => i ? [boss.water,v] : [v]),way,across,flow.high,1,time);
  else if (boss.state === 'flow' && boss.t < flow.warn) {
    const k = boss.t/flow.warn;
    areas.wall(...place(su ? su*flow.edges[0] : sv*flow.edges[1]).flatMap((v,i) => i ? [boss.water,v] : [v]),way,across,flow.high*k*.5,.35+.4*k,time);
  } else areas.wall(0,0,0,0,1,1,0,time);

  const rushing = boss.state === 'charge';
  fx.wake(rushing ? {x:boss.x,z:boss.z,yaw:boss.yaw,ground:Math.max(floor,boss.water)} : null,rushing ? boss.t/spec.moves.charge.warn : null);
}
