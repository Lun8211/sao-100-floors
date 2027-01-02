// MIT · ai_assisted: true · human_reviewed: true
// Anatomical sections are in bind-pose millimetres. UV landmarks come from
// the approved 1536 × 1024 Zhou turnaround. Front faces +Z, her left is +X.
import * as T from 'three';
import {brocade} from './knight-brocade.js';

const {sin,cos,abs,PI}=Math;
const mix=(a,b,x)=>a+(b-a)*x;
const ease=(a,b,x)=>T.MathUtils.smoothstep(x,a,b);
const round=(x,p)=>Math.sign(x)*abs(x)**p;

export function limbs(add,atlas) {
  const embossed=new T.MeshBasicMaterial({map:brocade(),vertexColors:true,side:T.DoubleSide});
  const mat=new T.MeshBasicMaterial({map:atlas,vertexColors:true,side:T.DoubleSide});
  for (const s of [-1,1]){
    const side=s>0?'Left':'Right';
    const arm=side+'Arm',elbow=side+'ForeArm',hand=side+'Hand';
    const thigh=side+'UpLeg',leg=side+'Leg',foot=side+'Foot';

    // Each section is lofted from its proximal to its distal row. Partial
    // arcs leave the leather behind a plate visible at grazing angles.
    function shell(name,bone,n,rows,shape,a0=-PI,a1=PI,trim=false){
      const pos=[],idx=[],uv=[],rgb=[];
      for(let j=0;j<rows.length;j++)for(let i=0;i<=n;i++){
        const angle=mix(a0,a1,i/n),l=sin(angle),f=cos(angle);
        const [x,y,z,u,v,c=1]=shape(rows[j],l,f,j,angle,i/n);
        // Fit the cap and stepped lames about the arm, preserving thickness
        // on the inside of the shoulder where the strap passes underneath.
        const plate=name==='pauldron'||name.startsWith('shoulder lame');
        const sleeve=name==='indigo sleeve';
        const sx=plate?209+(x-209)*(x>209?.616:.83):sleeve?x-13*ease(1.1,1.29,y*.001):x;
        const breech=name==='breeches'?ease(.635,.858,y*.001):0;
        pos.push(s*(sx-(sx-60)*breech*.29)*.001,(y-(plate?21:0))*.001,
          z*(plate?.00094:.001)*(1-.32*breech));
        uv.push(u/(trim?2048:1536),1-v/1024);
        const light=c*(.88+.12*f+.07*l);
        if(plate&&j>=(name==='pauldron'?5:2)){
          // The worn gold keeps a narrow, pale ridge. Darken the turned
          // edge and leave isolated polished spots where the plates rub.
          const patina=.64+.23*cos(5*angle-.9)+.08*cos(11*angle);
          const gold=light*patina;
          rgb.push(gold*.94,gold*1.07,gold*1.22);
        }else if(name==='gilt wrist binding'){
          // Paint the rolled cuff continuously. The planar forearm UV
          // crosses the dark edge of the source drawing on the palm side.
          const tint=[0x5a3031,0xefbb6c,0xb17945,0xf2c882,0x936040,0x4e2726][j];
          const gleam=.70+.22*f+.30*Math.cos(3*angle+.4);
          rgb.push(...new T.Color(tint).multiplyScalar(gleam).toArray());
        }else rgb.push(light,light,light);
        if(i&&j){
          const k=j*(n+1)+i;
          const a=k-n-2,b=a+1,d=k-1;
          if(s>0)idx.push(a,d,b,d,k,b);
          else idx.push(a,b,d,d,b,k);
        }
      }
      // Close the last narrow strip across the sole, pairing points at
      // matching distances down the boot so the toe spring stays curved.
      if(name==='riding boot'||name==='stacked heel'){
        const start=(rows.length-1)*(n+1);
        for(let i=0;i<n/2;i++){
          const a=start+i,b=a+1,d=start+n-i,k=d-1;
          if(i>0)s>0?idx.push(a,d,b):idx.push(a,b,d);
          if(k!==b)s>0?idx.push(d,k,b):idx.push(d,b,k);
        }
      }
      const g=new T.BufferGeometry();
      g.setIndex(idx);
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
      g.computeVertexNormals();
      const finish=name==='gilt wrist binding'?
        new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}):trim?embossed:mat;
      add(g,finish,bone,side+' '+name);
    }
    // Axial cloth profiles. Compression folds are staggered around the joint.
    const cloth=([x,y,z,w,d,u,v,du,fold=0,occlusion=1],l,f,j,a)=>{
      const ripple=1+.034*sin(3*a+j*.77)+.024*cos(4*a-j*.53);
      return [x+w*l*ripple,y+fold*(.7*f+.32*sin(a*2+j)),z+d*f*ripple,u+du*l,v,occlusion];
    };
    const sleeve=(x,y)=>{
      if(y>1.19){
        const tuck=.84*ease(1.19,1.365,y);
        return {[side+'Shoulder']:tuck,[arm]:1-tuck};
      }
      const reach=ease(1.055,1.145,y);
      return {[arm]:reach,[elbow]:1-reach};
    };
    shell('indigo sleeve',sleeve,9,[
      [190,1401,0,25,26,333,334,12,0,.65],
      [209,1376,0,48,51,331,333,16,0,.78],
      [218,1314,0,46,52,332,328,17,0,.72],
      [220,1256,0,46,48,333,329,18,0,.8],
      [219,1242,0,40,51,335,330,19,5,.88],
      [223,1195,0,44,50,340,341,21,10],
      [226,1179,0,49,51,340,341,21,10],
      [230,1156,0,55,54,342,351,21,6],
      [233,1147,0,49,47,342,357,20,-1,.81],
      [234,1135,0,52,54,343,361,21,-4],
      [235,1126,-1,45,46,342,365,20,-6,.8],
      [237,1111,0,50,48,341,371,17,-8],
      [238,1096,1,43,43,343,375,16,-4],
      [239,1062,5,41,38,344,366,13,0,.72]
    ],cloth);

    // The wing turns sharply down at the front and back of the deltoid,
    // then arches back up over the outside of the arm. Keep the same break
    // on the smaller lames so the three gilt hems nest in one another.
    const scallop=(l,f)=>19*(1-l)-27*ease(.01,.43,l)+27*ease(.57,1,l)+3*f;
    for(let k=0;k<(s>0?2:1);k++){
      const h=1274-34*k,rad=80-9*k;
      shell('shoulder lame '+k,{[side+'Shoulder']:.37,[arm]:.63},18,[
        [68,-9,2,.42],[29,-2,72,.72],[12,1,96,.92],[9,4,104,1.12],[3,5,121,.92],[0,3,129,.49],[5,-17,139,.23]
      ],([dy,r,v,c],l,f,j,a,t)=>{
        const form=1-.28*Math.max(0,-l);
        return [218+3*k+(rad+r)*l*form,h+dy+.75*scallop(l,f),(rad+r-3)*f-4*k,
          12+1000*t,366+v,c];
      },-PI*.5,PI*1.5,true);
    }
    // Angular distance around the dome is laid flat so the outside
    // meridian has as much painted detail as the front of the plate.
    // Secure the upper cup to the shoulder strap while the lower rim
    // articulates over the sleeve. A cap rigidly on the arm exposes its
    // hollow underside as soon as the player waves.
    const strap=(x,y)=>{
      const follow=.51-.33*ease(1.30,1.45,y);
      return {[side+'Shoulder']:1-follow,[arm]:follow};
    };
    shell('pauldron',strap,24,[
      [1444,169,2,2,0,0,.83],[1435,185,39,44,0,52,.97],
      [1415,199,65,67,.08,101,1],[1388,205,80,80,.32,157,1.03],
      [1357,207,89,86,.69,218,1],[1324,208,93,88,1,271,.97],
      [1321,208,97,91,1,284,1.17],[1314,208,101,92,1,303,.95],
      [1311,208,98,89,1,313,.58],[1315,208,71,70,1,330,.24]
    ],([y,x,w,d,roll,v,c],l,f,j,a,t)=>{
      // Keep the leaf blades on a single, evenly scaled panel. The gold
      // binding leans towards the collar as it descends to the rolled hem.
      const q=Math.min(t,1-t),edge=.198-.052*ease(0,5,j);
      const ridge=ease(0,1,j)*(1-ease(0,.055,abs(q-edge)));
      const cut=q<edge?.09*q/edge:.09+.41*(q-edge)/(.5-edge);
      // Round the inside corner into the binding. The sprig has a little
      // air around it without shrinking the decorative edge or the rivets.
      const turn=ease(3,6,j)*(1-ease(.10,.19,q));
      const u=(t<.5?cut:1-cut)-(s>0?.046*ease(.18,.5,q):0);
      const dist=Math.min(u,1-u);
      const stamp=s>0?ease(.10,.205,dist)*(1-ease(.418,.5,dist)):0;
      const grain=u+(u<.5?1:-1)*stamp*.155*(dist-.332);
      const row=v+stamp*.20*(v-172)*ease(0,94,v)*(1-ease(218,264,v));
      return [x+(w+5)*l,y+roll*scallop(l,f)+ridge*(1-roll)*9+10*turn,
        (d+3+6*ridge-6*turn)*f,(s>0?12:1036)+grain*1000,12+row,c];
    },-PI*.5,PI*1.5,true);
    const guardSection=([x,y,z,w,d,u,v,du,shade=1],l,f)=>[x+w*l,y,z+d*f,u+du*l,v,shade];
    shell('bracer lining',elbow,6,[
      [237,1101,2,46,49,344,393,9,.63],
      [238,1082,4,50,52,343,402,10],
      [239,1070,7,54,54,343,409,8],
      [242,1040,10,50,49,350,428,10],
      [245,1028,12,46,45,352,435,8],
      [250,970,20,39,40,358,451,5],
      [256,897,31,29,34,363,466,4],
      [258,883,35,21,24,365,487,5]
    ],guardSection);
    // Brush-gold ridges on the outside of the forearm. Face of the plate
    // wraps over the arm and ends on the inner face above the glove.
    shell('vambrace',elbow,8,[
      [237,1103,2,57,55,583,375,19,.48,1.1],
      [238,1095,4,59,58,584,379,24,.4,1.22],
      [239,1085,5,58,57,584,384,25,.32,1],
      [240,1057,7,56,56,582,398,27,.20,1],
      [241,1051,9,59,58,582,403,27,.15,1.11],
      [242,1043,10,58,56,582,406,26,.13,.95],
      [244,1032,12,54,53,580,413,22,0,1],
      [249,980,21,48,47,576,433,18,0,1],
      [254,931,27,42,43,571,453,16,0,.98],
      [256,896,33,32,36,568,469,15,0,.98]
    ],([x,y,z,w,d,u,v,du,tilt,c],l,f,j,a,t)=>{
      const ridge=1+.09*(1-abs(2*t-1)),edge=abs(t-.5);
      const hi=j<7;
      return [x+l*w*ridge,y+tilt*53*l-5*edge,z+f*d*ridge,u-f*du,
        v+(hi?edge*6:0),c*(edge>.47?.82:1)];
    },.03,PI-.03);
    shell('gilt wrist binding',elbow,8,[
      [256,907,31,37,43,565,469,16,.9],
      [257,901,32,46,50,565,474,18,1.13],
      [258,889,33,45,49,565,478,18,1],
      [258,882,34,41,43,565,481,18,.85],
      [258,877,35,36,40,565,484,16,.62],
      [258,879,35,18,20,565,482,16,.24]
    ],guardSection);

    // A continuous pair of breeches crosses the knee pivot under the cuisse.
    const breeches=(x,y)=>{
      const reach=ease(.415,.55,y);
      if(y>.86){
        const seat=ease(.86,.96,y)*.6;
        return {Hips:seat,[thigh]:1-seat};
      }
      return {[thigh]:reach,[leg]:1-reach};
    };
    shell('breeches',breeches,8,[
      [88,933,0,69,72,311,635,21,0,.61],
      [92,886,0,83,90,309,636,27,0,.64],
      [93,676,7,74,78,309,634,26,-3,.74],
      [93,610,9,70,74,306,630,27,-7,.92],
      [95,582,12,71,70,307,647,34,9],
      [94,563,13,76,72,307,653,35,10,1.16],
      [92,545,13,68,69,306,656,32,6,.84],
      [93,528,15,61,66,296,655,20,3],
      [93,473,14,57,61,285,666,10,-3,.9],
      [93,437,13,66,69,284,666,10,1,1.05],
      [93,418,10,71,73,290,655,14,-6,1.13],
      [93,403,7,69,71,295,650,15,-4,.87],
      [93,371,3,54,61,295,645,20,0,.5]
    ],cloth);
    // The foot and the cuff share weights through the ankle. The shaft
    // tapers under the top strap so it never masks the little brass clasp.
    const bootBone=(x,y)=>{
      const a=ease(.105,.184,y);
      return {[foot]:1-a,[leg]:a};
    };
    shell('boot shaft',bootBone,10,[
      [93,397,5,68,73,981,762,18,.72],
      [93,382,5,72,75,980,765,22,.94],
      [93,363,3,70,71,979,776,23,.84],
      [93,320,-1,63,65,978,797,23],
      [93,255,-5,50,56,987,833,16],
      [93,219,-5,47,51,989,852,15,.9],
      [93,196,-3,48,52,989,867,15],
      [93,172,0,43,47,990,879,14,.86],
      [93,145,0,38,42,990,889,14,.55]
    ],guardSection);

    // Three overlapping shells let the knee bend while the shin stays rigid.
    shell('greave',leg,8,[
      [412,70,73,5,324,784,20,0],
      [366,74,77,4,324,784,23,0],
      [333,68,73,2,324,794,22,0],
      [282,57,65,-2,326,817,20,0],
      [227,52,58,-1,327,848,18,0],
      [218,52,59,0,327,857,18,1],
      [212,56,64,0,327,863,21,1],
      [204,55,63,0,327,868,20,1],
      [203,49,54,0,327,871,19,1]
    ],([y,w,d,z,u,v,du,j],l,f)=>{
      const k=abs(l),crest=1+.075*(1-k);
      return [93+w*l,y-14*k*j,z+d*f*crest,u+du*l,v+j*5*k];
    },-1.47,1.47);
    shell('lower poleyn',leg,8,[
      [467,57,73,319,739,17,.56],
      [449,63,79,319,741,22,.95],
      [418,72,83,319,746,26,1.1],
      [403,73,85,319,752,28,1.04],
      [394,72,83,319,754,28,.9],
      [391,67,79,319,757,27,.62],
      [397,57,67,319,757,24,.31]
    ],([y,w,d,u,v,du,c],l,f,j)=>{
      const crease=abs(l),top=ease(0,3,j),peak=(1-crease);
      return [93+l*w,y+top*(-30*peak+12*crease),12+d*f*(1+.09*peak),u+l*du*(1-.08*top),v+top*(15*peak-7*crease),c];
    },-1.35,1.35);
    shell('upper poleyn',breeches,8,[
      [558,57,71,663,24,1.12],
      [554,62,76,666,25,1.18],
      [539,62,78,673,26,1],
      [511,61,83,689,28,1.1],
      [485,57,80,702,24,1],
      [475,59,80,710,25,1.21],
      [467,58,77,714,26,.95],
      [465,56,73,718,26,.71],
      [473,49,63,717,20,.42]
    ],([y,w,d,v,du,c],l,f,j)=>{
      const k=abs(l),peak=1-k,tip=ease(2,5,j),top=1-ease(0,3,j);
      const goldRim=j===0?.8:1;
      return [93+l*w,y-(31*k*top+35*peak*tip),
        10+d*f*(1+.11*peak)*goldRim,Math.min(338,317+l*du+tip*5), v+19*peak*tip+15*k*top,c];
    },-1.43,1.43);
    // Rolled edges are separate geometry. A shallow, bevelled lip hides
    // the end of each curved steel plate when seen in profile.
    const band=(name,link,rows,a,shape)=>{
      shell(name,link,8,rows,([y,w,d,v,c],l,f,j)=>{
        const [dy,dz]=shape(l,f);
        return [93+w*l,y+dy,dz+d*f,353+8*l,v,c];
      },-a,a);
    };
    band('upper knee rim',breeches,[
      [562,60,73,273,.82],[555,64,80,270,1.24],[546,65,81,267,.83]
    ],1.33,l=>[-31*abs(l),11]);
    band('knee bevel',breeches,[
      [486,60,83,268,.78],[474,63,84,271,1.04],[467,58,77,275,.57]
    ],1.29,l=>[-35*(1-abs(l)),11+10*(1-abs(l))]);
    band('lower knee rim',leg,[
      [406,76,89,268,.88],[397,76,87,271,1.11],[391,70,83,275,.54]
    ],1.28,l=>[-30+42*abs(l),12+8*(1-abs(l))]);
    for(const end of [-1,1]){
      shell('greave welt',leg,4,[
        [405,68,5],[368,71,4],[333,66,2],[282,57,-2],[227,52,-1],[204,52,0]
      ],([y,w,z],l,f,j,a,t)=>{
        // Turn the edge inwards behind both the shaft and the steel.
        const rim=[-7,3,5,3,-8][Math.round(t*4)];
        return [93+(w+rim)*l,y-13*ease(4,5,j),z+(w+8)*f,352,267+8*t,.88];
      },end*1.4-.17,end*1.4+.17);
      shell('arm guard welt',elbow,2,[
        [1100,239,56,4],[1059,240,57,7],[1041,243,56,9],
        [1032,244,53,12],[980,249,47,21],[931,254,43,27],[898,256,33,33]
      ],([y,x,w,z],l,f,j,a,t)=>[
        x+l*w,y,z+(w+1)*f,351,267+8*t,.83
      ],PI*.5-end*1.46-.10,PI*.5-end*1.46+.10);
    }
    for(const [y,z,w,d,u,v] of [[492,14,61,65,979,700],[388,5,71,76,979,767],[201,-2,50,55,988,864]]){
      const link=y>450?breeches:leg;
      shell('leather fastening',link,8,[
        [16,-5,-8,.64],[14,2,-7,1.04],[-13,2,6,1],[-16,-4,7,.59]
      ],([dy,r,dv,c],l,f)=>[93+(w+r)*l,y+dy,z+(d+r)*f*(1-.28*ease(.18,.42,f)),u+12*l,v+dv,c]);
      // Brass clasp on the outside of the calf, modelled over the strap.
      shell('brass buckle',link,4,[
        [18,-2,-8,.65],[13,5,-6,1.14],[-11,5,6,1],[-16,-2,8,.65]
      ],([dy,r,dv,c],l,f)=>[93+l*(w+r),y+dy,z+f*(d+r),
        595-f*45,767+dv,c],1.32,1.73);
    }
    // The vamp is broad at the ball, then rounds inwards to meet the
    // toe spring. The foot stays flat at the ball and at the separate heel.
    shell('riding boot',bootBone,20,[
      [179,49,-56,56,885,566,615,.83,.7],
      [166,51,-55,58,887,602,615,.82,.65],
      [158,55,-60,62,892,602,616,.81,1.22],
      [142,55,-60,64,901,602,616,.82,.95],
      [136,50,-57,69,905,562,617,.88,.71],
      [119,52,-62,84,914,558,617,.81,1],
      [98,53,-64,103,925,551,617,.81,1],
      [83,54,-65,120,938,536,620,.78,1],
      [76.5,54,-65,130,941,531,620,.77,1],
      [71.5,54,-65,140,944,524,620,.76,1],
      // The toe crown flattens gradually out of the instep, then rolls
      // down to a nearly upright tangent before reaching the welt.
      [67.5,55,-65,151,947,516,620,.75,1],
      [64,55,-66,162,949,510,621,.74,1.03],
      [59.5,55,-66,170,951,505,621,.73,1.1],
      [53,56,-66,177,953,498,622,.72,1.16],
      [45,56,-66,182.5,955,497,622,.71,1.12],
      [36.5,56,-66,186,957,495,622,.70,1],
      [29,56,-65,188,959,494,623,.70,.85],
      [23,56,-65,189,961,494,623,.69,.65],
      [20,58,-67,192,965,489,625,.69,1.23],
      [18,59,-68,194,969,489,625,.69,.30],
      [15,60,-68,195,972,491,625,.69,1.21],
      [11,60,-68,195.5,973,491,625,.69,1.09],
      [6,59.5,-68,195,975,492,625,.69,.98],
      [2.5,58.5,-67,193.5,976,493,625,.69,.78],
      [0,56,-65,190,977,495,619,.69,.29],
      [0,1,-63,189,973,496,619,.69,.31]
    ],([y,w,heel,toe,v,u0,u1,p,c],l,f,j)=>{
      // Redistribute samples along the same superellipse, including the
      // ball and arch where power-of-sine spacing left a long straight cut.
      const scale=(abs(l)**(2/p)+abs(f)**(2/p))**(-p/2),sole=ease(4,9,j);
      const t=(mix(round(f,p),f*scale,sole)+1)*.5,z=mix(heel,toe,t);
      const lift=1-ease(2,93,z),curl=ease(123,202,z);
      // Finish shaping the arch before the tightly spaced toe seam rows.
      // Otherwise those rows overlap each other at the back of the heel.
      const bend=ease(4,7,j)*19*lift+ease(9,18,j)*12*curl;
      const crown=ease(6,10,j)*(1-ease(13,18,j))*ease(58,139,z);
      const footW=w*(1-.12*(1-ease(0,63,abs(z-30)))-.07*(1-t)-.067*ease(106,185,z));
      const seam=(j===8?-.56:j===9?.31:0)*ease(63,132,z);
      const wear=.98+.09*sin(z*.14+.9*l)+.05*cos(z*.25-l);
      const height=y+bend-12*crown*l*l;
      // Keep the cap seam continuous across the transition from the vamp
      // to the toe. The side drawing is in profile, independent of girth.
      const cap=ease(6,8,j)*ease(44,86,z);
      const u=j>=18?596+24*(1-t):mix(mix(u1,u0,t),594-.503*z,cap);
      // Leave a few source texels for the outline filter around the toe.
      const leather=982-.54*height+3*ease(126,161,z)*(1-ease(11,17,j));
      const row=j>=18?960+(j-18)*2.55:mix(v-6*lift*ease(11,17,j),leather,cap);
      // The actor's stance already splays the foot, keep the front of the
      // last just inside the line of the big toe.
      return [93-9*ease(20,190,z)+footW*mix(round(l,p),l*scale,sole),
        height,z,u,row,(c+seam)*wear];
    });
    // One brass frame on the outside of each ankle. The turned inner lip
    // catches light even in profile, and the stud passes through the strap.
    shell('boot clasp',bootBone,10,[
      [24,13,-6,.22],[24,13,2,.44],[22,11,5,1.32],[19,8,5,.96],[18,7,3,.36],[18,7,-5,.24]
    ],([w,h,d,c],l,f)=>[
      148+d-3*l*l,150+h*round(f,.48),2+w*round(l,.48),352,270-2*f,c
    ]);
    shell('boot rivet',bootBone,8,[
      [5,-3,.34],[5,2,.35],[3.5,5,1.4],[.25,6,1.2]
    ],([r,d,c],l,f)=>[148+d,150+r*f,12+r*l,352,270-2*f,c]);
    // The heel ends abruptly under the arch and lands flat on the floor.
    shell('stacked heel',foot,10,[
      [24,46,39,.50],[18,47,40,1],[3,46,39,.80],[0,44,37,.36],[0,1,1,.24]
    ],([y,w,d,c],l,f,j)=>[93+w*round(l,.51),y,-26+d*round(f,.50),
      609-14*f,965+3*j,c]);
  }
}
