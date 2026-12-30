// ai_assisted: true · human_reviewed: false
// House marks cut from brass. Coordinates are in the plane of the cloth,
// with the origin at the socket on the post. Each path is a continuous inlay.
import { KIT_INDEX as K } from './kit-layers.js';
import { rod } from './metalwork.js';

// Anchor the pennant to a real post after the settlement's placement pass.
const lamp = {name:'lamp_post', x:0, y:2.92, size:.88, limit:3};
const board = {name:'notice_board', x:-1.21, y:2.22, size:.78, limit:1};
const stone = {name:'milestone', x:0, y:.83, size:.49, limit:1};
const anchors = {hunters:board, oldsluice:board, bellstones:board, barrow:stone, beaconhill:stone};
export function mountFor(site,name,count) {
  const anchor = anchors[site] || lamp;
  return markOf[site] && name===anchor.name && count<anchor.limit ? anchor : null;
}

const districts = {
  grain: 'whitefold oatrow shepherd eastfold southfarm terracefarm rimfold',
  bell: 'ebbchapel bellstones tidegraves barrow pineshrine cragshrine',
  anvil: 'charcoal quenchyard rivetpost',
  lock: 'oldsluice tidegauge',
  vane: 'windrow eastmill windgap cloudfarm',
  keep: 'northpass southgate vanguard',
  peak: 'basaltpit saltmine ambermine',
  hull: 'ropewalk fenstilt reedhut herring labferry driftcamp market',
  bough: 'orchard pinevale hunters sawmill',
  comb: 'apiary',
  flame: 'swbeacon selight beaconhill',
  star: 'gullcliff cliffwalk lakewatch westlookout eastrim',
  cup: 'saltinn plaza',
  crystal: 'saltersrow saltworks cave'
};
export const markOf = Object.fromEntries(Object.entries(districts).flatMap(([mark,ids])=>
  ids.split(' ').map(id=>[id,mark])));

const lozenge = (x,y,r,h)=>[[x,y+h],[x+r,y],[x,y-h],[x-r,y],[x,y+h]];
const paths = {
  grain: [[[0,-6],[0,3]],lozenge(0,4,1.5,2),...[-1,1].flatMap(s=>[-3,0].map(y=>[[0,y],[3*s,y+1.5],[3*s,y+3],[0,y]]))],
  bell: [[[-4,-2],[-2.6,0],[-2,3],[0,4],[2,3],[2.6,0],[4,-2],[-4,-2]],lozenge(0,-4,1,1),[[0,4],[0,6]]],
  anvil: [[[-5,3],[5,3],[3,1],[1,1],[1,-1],[3,-3],[-3,-3],[-1,-1],[-1,1],[-3,1],[-5,3]]],
  lock: [lozenge(0,3,2.7,2.5),[[0,0],[0,-5],[3,-5],[3,-3],[0,-3]]],
  vane: [0,1,2,3].map(i=>[[0,0],[5,0],[5,2],[2,2],[0,0]].map(([x,y])=>[[x,y],[-y,x],[-x,-y],[y,-x]][i])),
  keep: [[[-4,-4],[-4,4],[-2,4],[-2,2],[2,2],[2,4],[4,4],[4,-4],[-4,-4]],[[0,-4],[0,0]]],
  peak: [[[-5,-3],[0,5],[5,-3],[-5,-3]],[[-2,1],[0,0],[2,1]],[[0,-3],[0,-5]]],
  hull: [[[-5,-1],[5,-1],[2,-4],[-2,-4],[-5,-1]],[[0,-1],[0,5],[4,1],[0,1]],[[-4,1],[-1,4]]],
  bough: [[[0,-5],[0,5]],...[-1,1].map(x=>[[0,5],[x*3,1],[x,1],[x*4,-2],[0,-2]])],
  comb: [[0,2],[-2,-1.5],[2,-1.5]].map(([x,y])=>[[0,2],[1.8,1],[1.8,-1],[0,-2],[-1.8,-1],[-1.8,1],[0,2]].map(([a,b])=>[x+a,y+b])),
  flame: [[[0,5],[1,2],[3,3],[3,0],[0,-2],[-3,0],[-2,3],[-1,1],[0,5]],[[-4,-3],[4,-3]],[[0,-3],[0,-6]]],
  star: [[[0,6],[1,1],[5,0],[1,-1],[0,-6],[-1,-1],[-5,0],[-1,1],[0,6]]],
  cup: [[[-4,4],[4,4],[3,0],[0,-2],[-3,0],[-4,4]],[[0,-2],[0,-5]],[[-3,-5],[3,-5]]],
  crystal: [lozenge(0,0,2,6),[[-2,0],[-4,2],[-4,-1],[0,-6],[4,-1],[4,2],[2,0]]]
};

// A zero-source pack lets the existing mesh builder quantise each design once.
// Recreated from the same paths on context restore, never fetched from a URL.
export function standardsPack() {
  const items = [];
  for (const name of Object.keys(paths)) for (const lod of [0,1]) {
    items.push({ label:'standard_'+name,cls:'standard',lod,off:[-1.25,-1.8,-.16],
      sc:2,ext:[49152,65535,10486],nv:0,ni:0,v0:0,i0:0 });
  }
  return {items,views:[new Uint16Array(),new Int8Array(),new Uint16Array(),
    new Uint8Array(),new Uint8Array(),new Uint32Array()]};
}

export function standard(mesh,name,lod) {
  const fine = lod===0;
  rod(mesh,K.timber_dark,[.04,0,0],[-1.1,0,0],.047,6);
  rod(mesh,K.iron_forged,[0,-.51,0],[-.46,0,0],.028,4);
  if (fine) {
    rod(mesh,K.bronze,[-1.06,0,0],[-1.17,0,0],.071,6,.009);
    for (const x of [-.32,-.98]) rod(mesh,K.bronze,[x-.045,0,0],[x+.045,0,0],.056,6);
  }
  // A shallow central fold with turned edges. Trace both sides for back views.
  const at = (x,y,d=0)=>[-.65+x*.054,-.69+y*.055,.032-.003*Math.abs(x)-y*.002+d];
  for (const side of [-1,1]) {
    const face = (layer,...points)=>mesh.face(layer,...(side>0?points:points.reverse()));
    const line = (a,b,w,d)=> {
      const x=b[0]-a[0], y=b[1]-a[1], f=w/Math.hypot(x,y);
      const p=(v,t)=>at(v[0]+y*f*t,v[1]-x*f*t,d*side);
      face(K.bronze,p(a,1),p(b,1),p(b,-1),p(a,-1));
    };
    for (const s of [-1,1]) {
      const fabric = [at(0,-15),at(s*7,-9),at(s*7,12),at(0,12)];
      face(K.canvas,...(s>0 ? fabric : fabric.reverse()));
      line([0,-14],[s*6.35,-8.5],.25,.005);
      line([s*6.35,-8.5],[s*6.35,11.6],.25,.005);
      if (fine) {
        line([0,-11],[s*5,-6.5],.16,.006);
        line([0,8.2],[s*6.3,8.2],.19,.006);
      }
    }
    for (const path of paths[name]) for (let i=1;i<path.length;i++) line(path[i-1],path[i],.34,.014);
  }
}
