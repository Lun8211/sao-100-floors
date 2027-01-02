// A small mark over the current goal: its name and the way left. Out of the picture it waits at the left or right edge and points
// to the side to turn to. It fades out near the goal and while `quiet`, and steps aside for whatever the floor lists in `avoid`
// (the hero, buttons, prompts). Units: CSS pixels and metres. No three.js; the caller projects the goal with its own camera.

export const RULE = {
  gone: 6,        // metres: nothing is shown from here on
  whole: 16,      // metres: fully shown beyond
  edge: 12,       // free space between the mark and the edge of the picture
  gap: 6,         // free space between the mark and what it steps aside for
  level: .36,     // height of the mark at the side, as a share of the picture
  above: 10,      // free space between the goal and the mark over it
  below: .3,      // how far under the goal the mark may wait when a panel covers it, as a share of the picture
  fade: 5         // opacity per second
};

const smooth = (v, a, b) => { const t = Math.min(1,Math.max(0,(v-a)/(b-a))); return t*t*(3-2*t); };

/** How strongly the mark is drawn, 0..1. `distance` in metres. */
export const markStrength = (distance, quiet = false, rule = RULE) => quiet || !Number.isFinite(distance) ? 0 : smooth(distance,rule.gone,rule.whole);

/** `460 m`, `1.2 km`. */
export const wayText = metres => metres >= 1000 ? (metres/1000).toFixed(1)+' km' : Math.round(metres)+' m';

const hits = (a, b, gap) => a.x < b.x+b.w+gap && a.x+a.w+gap > b.x && a.y < b.y+b.h+gap && a.y+a.h+gap > b.y;

// The free height nearest to `box.y`, for a box that keeps its x, or null.
function freeHeight(box, size, avoid, rule) {
  const top = rule.edge, bottom = size.h-rule.edge-box.h;
  if (bottom < top) return null;
  const start = Math.min(bottom,Math.max(top,box.y));
  const tries = [start,...avoid.flatMap(r => [r.y-rule.gap-box.h,r.y+r.h+rule.gap])].filter(y => y >= top && y <= bottom);
  tries.sort((a,b) => Math.abs(a-start)-Math.abs(b-start));
  return tries.find(y => !avoid.some(r => hits({...box,y},r,rule.gap-.01))) ?? null;
}

/**
 * Where the mark stands. `goal` is the projected point: {x, y} from -1 to 1 (y up) and `behind` when it lies behind the camera.
 * `size` is the picture and `box` the mark, both {w, h}; `avoid` is a list of {x, y, w, h}. Returns {x, y, side}: the upper left
 * corner of the mark and '' over the goal, 'up' under a panel that covers the goal, 'left' or 'right' at an edge. Null when there is no room.
 */
export function placeMark(goal, size, box, avoid = [], rule = RULE) {
  const half = box.w/2, px = (goal.x+1)/2*size.w, py = (1-goal.y)/2*size.h;
  const inside = !goal.behind && px >= rule.edge+half && px <= size.w-rule.edge-half && py > 0 && py < size.h;
  if (inside) {
    const x = px-half, y = freeHeight({x,y:py-box.h-rule.above,...box},size,avoid,rule);
    // Pushed far below the goal it would point at the wrong thing.
    if (y === null || y > py+rule.below*size.h) return null;
    return {x,y,side:y > py+rule.above ? 'up' : ''};
  }
  // Behind the camera the projection is mirrored.
  const left = goal.behind ? goal.x > 0 : px < size.w/2;
  const x = left ? rule.edge : size.w-rule.edge-box.w, y = freeHeight({x,y:size.h*rule.level,...box},size,avoid,rule);
  return y === null ? null : {x,y,side:left ? 'left' : 'right'};
}

const style = `.goal-mark{position:fixed;left:0;top:0;z-index:1;display:flex;align-items:center;gap:6px;padding:3px 9px 3px 7px;pointer-events:none;
white-space:nowrap;font:700 13px/1.25 sans-serif;color:#fff;background:#132933cc;border:1px solid #ffda92;border-radius:14px;will-change:transform,opacity}
.goal-mark[hidden]{display:none}.goal-mark i{width:9px;height:9px;flex:none;background:#ffda92;transform:rotate(45deg)}
.goal-mark b{color:#ffda92;font-variant-numeric:tabular-nums}
.goal-mark[data-side=left] i,.goal-mark[data-side=right] i{width:0;height:0;background:none;border:6px solid transparent;transform:none}
.goal-mark[data-side=left] i{border-right:9px solid #ffda92;border-left:0}.goal-mark[data-side=right] i{border-left:9px solid #ffda92;border-right:0}
.goal-mark[data-side=up] i{width:0;height:0;background:none;border:6px solid transparent;border-bottom:9px solid #ffda92;border-top:0;transform:none}
.goal-mark[data-side=right]{flex-direction:row-reverse;padding:3px 7px 3px 9px}`;

/**
 * The mark on the page. `avoid()` returns the rectangles to keep clear of ({x, y, w, h}); it is asked at most four times a second,
 * because reading boxes from the page is slow. What moves every frame, such as the hero, goes into `keep` of `update`.
 */
export function createGoalMark({doc = document, parent = doc.body, avoid = () => [], view = () => ({w:innerWidth,h:innerHeight}), rule = RULE} = {}) {
  const css = Object.assign(doc.createElement('style'),{textContent:style});
  const node = Object.assign(doc.createElement('div'),{className:'goal-mark',hidden:true});
  node.setAttribute('aria-hidden','true'); // The goal and its distance are in the quest box for readers.
  const icon = doc.createElement('i'), name = doc.createElement('span'), way = doc.createElement('b');
  node.append(icon,name,way);
  (doc.head ?? parent).append(css);
  parent.append(node);
  let shown = 0, age = 1, taken = [], box = null, words = '', last = null;
  const hide = () => { shown = 0; last = null; if (!node.hidden) node.hidden = true; };
  return {
    node,
    get strength() { return shown; },
    /** Every frame. `goal`: {x, y, behind, distance, name} or null; `quiet`: a fight, a panel, a scene; `keep`: boxes of this frame. */
    update(goal, dt, {quiet = false, keep = []} = {}) {
      const want = goal ? markStrength(goal.distance,quiet,rule) : 0;
      // Panels and fights begin at once, so the mark goes at once; it comes back gently.
      shown = quiet || !goal ? 0 : shown+Math.max(-rule.fade*dt,Math.min(rule.fade*dt,want-shown));
      if (shown < .01) return hide();
      age += dt;
      if (node.hidden) { node.hidden = false; box = null; age = 1; }
      const text = wayText(goal.distance), next = goal.name+'|'+text;
      if (next !== words) {
        if (next.length !== words.length || !words.startsWith(goal.name+'|')) box = null;
        words = next; name.textContent = goal.name; way.textContent = text;
      }
      if (age > .25) { age = 0; taken = avoid(); box = null; }
      box ??= {w:node.offsetWidth,h:node.offsetHeight};
      const at = placeMark(goal,view(),box,[...taken,...keep],rule);
      if (!at) return hide();
      if (node.dataset.side !== at.side) { node.dataset.side = at.side; last = null; box = null; }
      // At an edge it slides aside; over the goal it stays on it.
      const y = last === null || !at.side ? at.y : last+(at.y-last)*Math.min(1,10*dt);
      last = y;
      node.style.transform = `translate(${at.x.toFixed(1)}px,${y.toFixed(1)}px)`;
      node.style.opacity = shown.toFixed(2);
    },
    dispose() { node.remove(); css.remove(); }
  };
}
