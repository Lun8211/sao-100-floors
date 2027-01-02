// What part of the floor the full map shows. A view is {x, y, span}: the map point in the middle and the metres across the width of
// the picture. `size` is {width, height} of the picture in CSS pixels. No DOM here.
export const nearest = 120, reach = 3850; // metres across at the closest zoom; the lake's edge from the middle of the floor
const least = .9;   // CSS pixels a metre needs before a house can be made out
const around = 320; // metres shown round the player across the shorter side
const room = 150;   // metres left round the player, and half of it round the goal
const rim = [56,64]; // CSS pixels left at the sides and at the top and foot of the whole floor, for names and the scale

const clamp = (v, low, high) => Math.min(high,Math.max(low,v));
const tall = ({width,height}) => height/width;

// Every place of the floor, with room for its name.
export function wholeView(places, size) {
  const xs = places.map(p => p.center[0]), ys = places.map(p => p.center[1]);
  const [x0,x1,y0,y1] = [Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)];
  const metre = Math.max((x1-x0)/(size.width-2*rim[0]),(y1-y0)/(size.height-2*rim[1]));
  return {x:(x0+x1)/2,y:(y0+y1)/2,span:metre*size.width};
}

// Round the player, close enough to make out streets and houses.
export const nearView = (point, size) => ({x:point[0],y:point[1],span:around*Math.max(1,1/tall(size))});

// How the map opens: the player and the goal together when houses can still be made out, else the player alone.
export function openingView(point, goal, size) {
  const close = nearView(point,size);
  if (!goal) return close;
  const [x0,x1,y0,y1] = [0,1].flatMap(k => [Math.min(point[k]-room,goal[k]-room/2),Math.max(point[k]+room,goal[k]+room/2)]);
  const span = Math.max(close.span,x1-x0,(y1-y0)/tall(size));
  return size.width/span < least ? close : {x:(x0+x1)/2,y:(y0+y1)/2,span};
}

// Keeps a view on the floor. `widest` is the span of the whole floor.
export function hold({x, y, span}, widest) {
  return {x:clamp(x,-reach,reach),y:clamp(y,-reach,reach),span:clamp(span,nearest,Math.max(widest*1.25,nearest))};
}

// Zooms so that the map point under (u, v), 0..1 across the picture, stays there.
export function zoomed(view, factor, u, v, size, widest) {
  const next = hold({...view,span:view.span/factor},widest), grown = view.span-next.span;
  return hold({x:view.x+(u-.5)*grown,y:view.y-(v-.5)*grown*tall(size),span:next.span},widest);
}

export const pointAt = (view, u, v, size) => [view.x+(u-.5)*view.span,view.y-(v-.5)*view.span*tall(size)];
export const placeOn = (view, [x,y], size) => [(x-view.x)/view.span+.5,(view.y-y)/view.span/tall(size)+.5];

// A point outside the picture as a mark `edge` CSS pixels inside its rim: {u, v, angle} with the angle clockwise from north, or null when it is in sight.
export function rimMark(view, point, size, edge = 30) {
  const [u,v] = placeOn(view,point,size), dx = (u-.5)*size.width, dy = (v-.5)*size.height;
  const hx = size.width/2-edge, hy = size.height/2-edge, over = Math.max(Math.abs(dx)/hx,Math.abs(dy)/hy);
  if (over <= 1) return null;
  return {u:dx/over/size.width+.5,v:dy/over/size.height+.5,angle:Math.atan2(dx,-dy)};
}
