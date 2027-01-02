// MIT · ai_assisted: true · human_reviewed: true
// Five-fingered hands for the residents. One continuous surface per hand: the
// palm ends in four joined finger roots with a shared web, and the thumb grows
// from an opening on the palm side (the seam plan of knight-hands.js#gloves).
// Bind coordinates are mm from the wrist, +x towards the back of the left hand.
import {part,lit,tint,clip,mix} from './folk-form.js';
const {sin,cos,PI,floor,abs}=Math;
// Joint chart of knight-hands.js#articulate, which owns the finger bones:
// name, x, down, z, proximal, distal. The last column is this hand's own radius.
export const chart=[
  ['Index',  10,61, 30,43,43,8.1],
  ['Middle', 11,63, 10,43,46,8.3],
  ['Ring',    9,63,-10,41,43,7.8],
  ['Little',  6,64,-29,36,36,6.9],
  ['Thumb', -12,26, 32,36,34,9.6]
];
// y, centre x, thickness radius, width radius. Rows 5 to 7 frame the thumb.
const palm=[[-9,0,15.5,24.5],[0,0,14.5,25],[8,-.5,14,27],[13,-.5,14,29],[17,-.5,14.5,31],
  [21,-.5,15,33],[34,0,15.5,38.5],[46,.5,14.5,40.5],[51,.5,13.2,41],[55,.5,12,41],[59,1,10.8,40.5]];
const back=[1,.95,.81,.62,.33,0,-.33,-.62,-.81,-.95,-1];
const front=[1,.84,.52,.29,.14,0,-.24,-.48,-.71,-.91,-1];

// `tone(side,digit,y,dorsal,across)` colours a vertex: digit −1 is the palm,
// dorsal runs from −1 (pad) to 1 (back), y is mm down the hand or the digit.
// `girth` thickens gloves; `slim` narrows a small hand around the same joints.
export function hands(add,{tone,girth=1,slim=1,name='Hands'}={}){
  const S=part(add,name);
  for(const s of [-1,1]){
    const side=s>0?'Left':'Right',wrist=side+'Hand';
    const emit=(x,y,z,c,t,w=wrist)=>S.vert([s*(x+258)*.001,(868-y)*.001,(35+z)*.001],lit(c,t),w);
    const face=(a,b,c)=>s===1?S.tri(a,b,c):S.tri(a,c,b);
    function join(from,to,thumbHole=false,webbing=false){
      for(let i=0;i<to.length;i++){
        if(thumbHole&&i>=18)continue;
        const j=(i+1)%to.length;
        if(webbing&&i%4===0){face(from[i],from[j],to[j]);face(from[i],to[j],to[i]);continue}
        face(from[i],from[j],to[i]);face(to[i],from[j],to[j]);
      }
    }
    const bands=[];
    for(const [j,[y,x,w,b]] of palm.entries()){
      const ring=[];
      for(let k=0;k<20;k++){
        if(j===6&&k===19){ring.push(null);continue} // Inside the thumb opening.
        const dorsal=k>0&&k<10,i=k<=10?k:20-k;
        const f=(dorsal?back:front)[i],l=Math.sqrt(1-f*f)*(dorsal?1:-1);
        const thenar=i<=2&&!dorsal&&j>=5&&j<=7,lift=thenar?[3,-4,-6][j-5]:0;
        // The heel of the thumb and the little-finger pad are fuller than the hollow between them.
        const pad=dorsal?0:1.6*Math.max(0,1-abs(y-30)/26)*(f>.2?1:f<-.5?.7:-.4);
        ring.push(emit((x+(w*girth+pad)*l)-(thenar&&j===7?3:0),y+lift,b*f*slim,tone(side,-1,y,l,f),.9+.1*l+.05*f));
      }
      if(j)join(bands[j-1],ring,j===6||j===7);
      bands.push(ring);
    }
    const thumbRoot=[bands[5][19],bands[5][0],bands[6][0],bands[7][0],bands[7][19],bands[7][18],bands[6][18],bands[5][18]];
    // The knuckle ridge. Each crest follows its own first phalanx a little.
    const edge=[],web=[];
    const stations=[39,38,0,20,0,0,0,-20,0,-36,-38];
    for(let k=0;k<20;k++){
      const i=k<=10?k:20-k,h=clip(floor((i-1)/2),0,3),d=chart[h];
      const peak=i%2===0&&i>0&&i<10;
      const z=peak?d[3]:stations[i];
      const rise=(i===0||i===10?0:peak?d[6]+1.2:i===1||i===9?5.4:d[6]-.6)*girth;
      const w=peak?{[wrist]:.64,[side+d[0]+'1']:.36}:wrist;
      edge.push(emit(d[1]+(k<10?rise:-rise),d[2]+(peak?4:5),z*slim,tone(side,-1,62,k<10?1:-1,z/40),k<10?1:.9,w));
    }
    join(bands[10],edge);
    // Web points sit midway between neighbouring roots, half a knuckle down.
    for(let i=1;i<=3;i++)web.push(emit((chart[i-1][1]+chart[i][1])/2,chart[i][2]+7,(chart[i-1][3]+chart[i][3])/2*slim,tone(side,-1,66,0,0),.78));
    web.unshift(edge[0]);web.push(edge[10]);
    for(const [i,[name,dx,dy,dz0,a,b,r0]] of chart.entries()){
      const id=side+name,thumb=i===4,k=2*i+2,r=r0*girth,dz=dz0*slim;
      let ring=thumb?thumbRoot:[web[i],edge[k-1],edge[k],edge[k+1],web[i+1],edge[19-k],edge[20-k],edge[21-k]];
      // Down the centre line: thickness, distal influence, brightness. The
      // knuckle is a little fuller on the back and the pad closes round.
      const rows=[[thumb?22:14,1,0,.95],[a-10,.9,0,1.02],[a-5,.93,.1,1.05],[a,1,.5,.93],[a+6,.93,.94,1.03],
        [a+.43*b,.86,1,.97],[a+.64*b,.85,1,1.02],[a+b-6,.78,1,1.04],[a+b-2,.55,1,.96]];
      for(const [y,q,v,light] of rows){
        const next=[],fold=clip((y-a-b*.29)/(.71*b)),bend=thumb?-.16:.47;
        for(let n=0;n<8;n++){
          const l=sin(n*PI/4),f=cos(n*PI/4),knuckle=Math.max(0,1-abs(y-a)/9);
          const height=r*q*(l+.24*knuckle*l*l);
          const x=dx+height*cos(fold*bend)-b*bend*.35*fold*fold;
          // Spread inner crease weights over both bones to avoid a folded seam.
          const w=mix(v,clip(.5+(y-a)/(r*3.6)),thumb?1:Math.max(0,-l));
          next.push(emit(x,dy+y+height*sin(fold*bend),dz+r*q*f*.968,tone(side,i,y/(a+b),l,f),
            light*(.8+.2*l*l+.1*l+.05*f),{[wrist]:0,[id+'1']:1-w,[id+'2']:w}));
        }
        join(ring,next,false,!thumb&&y===14);ring=next;
      }
      const tip=emit(dx-b*(thumb?-.16:.47)*.35,dy+a+b,dz,tone(side,i,1,0,0),.86,{[wrist]:0,[id+'1']:0,[id+'2']:1});
      for(let n=0;n<8;n++)face(ring[n],ring[(n+1)%8],tip);
    }
  }
  S.done();
}
// Bare skin: warmer knuckles, a paler palm and a nail on the back of each tip.
export const bare=(skin,flush='#c8584c',nail='#f3cfc4')=>(side,digit,y,dorsal)=>{
  if(digit>=0&&y>.8&&dorsal>.55)return tint(skin,nail,.75);
  const base=tint(skin,flush,dorsal>0?(digit>=0?.13*Math.max(0,1-abs(y-.5)/.12):.05):.1);
  return dorsal<-.2?tint(base,'#ffe9d8',.16):base;
};
// A stitched work glove. `patch` names the side whose thumb pad was mended.
export const glove=(leather,seam,patch=null,mend='#c33a28')=>(side,digit,y,dorsal,across)=>{
  if(patch===side&&digit===4&&y>.3&&y<.82&&dorsal<.35)return abs(y-.56)>.22||abs(across)>.9?tint(mend,'#f4dfb3',.8):mend;
  if(digit<0&&y<2)return seam;
  return tint(leather,seam,digit>=0&&abs(dorsal)<.16?.45:dorsal<-.3?.12:0);
};
