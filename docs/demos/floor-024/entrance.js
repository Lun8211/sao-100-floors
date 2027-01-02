// The close-up of a chief as his fight begins. Which chief has one is data; ordinary monsters and [菁英] have none.
// The black bars and the called name are those of a burst (burst-cinema.js, burst-overlay.js). No DOM and no Three.js here.
//   length     steps of 1/60 s the first time; `short` on another try and with reduced motion
//   view       [share of the time, where the camera stands, what it looks at], both as [left, up, ahead] of the chief
export const short = 36;
export const entrances = {
  // From the great bell over it down to its head. It is low and wide, so the camera stays well ahead of it.
  bellback:{name:'撞鐘背甲',reading:'守層首領',color:'#58d6c4',length:144,view:[
    [0,[1.2,1.7,10],[0,7.6,0]],
    [.28,[1.2,1.7,9.6],[0,6.9,0]],
    [.62,[1,1.6,8],[0,1.6,1.4]],
    [1,[.7,1.5,6.4],[0,1.4,1.9]]]}
};

// Those whose name and health stand in the fixed bar at the top; on a phone the rest of the interface makes room for it.
export const chiefs = new Set(['bellback','guard','rival']);

// Who has been seen, and who beat the hero since.
export function createMeetings(table = entrances) {
  const seen = new Set(), again = new Set();
  return {
    // The steps of the close-up now, or 0: the whole of it once, a short one after a defeat, else none.
    ask(id, calm = false) {
      const row = table[id];
      if (!row || seen.has(id) && !again.has(id)) return 0;
      const length = seen.has(id) || calm ? short : row.length;
      seen.add(id);
      again.delete(id);
      return length;
    },
    lost(id) { if (seen.has(id)) again.add(id); }
  };
}

const ease = k => k*k*(3-2*k);
// Where the camera stands and looks at `share` of the close-up, for a chief at `foe` ({x, z, ground, yaw}). A narrow picture stands
// farther off; a short one shows only the last part.
export function viewOf(id, share, foe, {aspect = 16/9, brief = false} = {}) {
  const {view} = entrances[id], at = brief ? .72+.28*share : share, i = Math.max(1,view.findIndex(([s]) => s >= at)), [a,b] = [view[i-1],view[i]];
  const k = ease(Math.min(1,Math.max(0,(at-a[0])/(b[0]-a[0])))), wide = Math.min(1.7,Math.max(1,1.15/aspect)), sin = Math.sin(foe.yaw), cos = Math.cos(foe.yaw);
  const [eye,look] = [1,2].map(n => a[n].map((v,j) => v+(b[n][j]-v)*k));
  for (const j of [0,2]) eye[j] = look[j]+(eye[j]-look[j])*wide;
  return Object.fromEntries([['eye',eye],['look',look]].map(([name,[left,up,ahead]]) => [name,{x:foe.x+left*cos+ahead*sin,y:foe.ground+up,z:foe.z-left*sin+ahead*cos}]));
}
