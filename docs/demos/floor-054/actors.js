// ai_assisted: true · human_reviewed: true · MIT
import {articulate,shieldCentre,gripSpecs} from './knight-hands.js';
import {styleRain,enabledRain} from './rain.js';
import {styleZhou} from './zhou.js';
import {folkRole,enabledFolk,rigFolk,styleFolk} from './folk.js';
// Original F054 characters. Garment patterns and the skeleton share bind-space
// coordinates (metres, forward +Z). Bind-space grain follows the skin.
import * as T from 'three';
import {weave} from './actor-laurel.js';
import {wearSwordsman} from './swordsman.js';
import {features,gestures} from './actor-gesture.js';

const {sin, cos, PI, pow} = Math;
const TAU = 2 * PI;
const v = (x, y, z) => new T.Vector3(x, y, z);
const mix = T.MathUtils.lerp;
const smooth = T.MathUtils.smoothstep;
// Idle clock per role: [phase, tempo, weight shift in metres, shifts per second x TAU].
// Breathing, sway and glances drift apart instead of running in unison.
const tempo = {hero:[0,1,0,0], partner:[1.2,1.09,.022,1.27], zhou:[2.61,.93,.01,.79], oak:[4.4,.86,.018,.61],
  shuo:[.8,1.04,.007,.97], hemo:[1.6,.97,.009,1.13], baicen:[3.9,.9,.008,.71]};
// The player's rig, set by its own update. Residents look at it and need
// no extra argument from game.js. Photo doubles replace it while they pose.
let focus = null;
// One frame is one update of the player's rig, which game.js runs last.
let frame = 0;
const wrap = a => Math.atan2(sin(a),cos(a));
const colors = {
  hero:    ['#344581','#1d2543','#e33a29','#48344a','#f4bd74','#f2daca','#438185'],
  zhou:    ['#b93245','#392039','#e3aa47','#402037','#eead58','#e8b28c','#ac6127'],
  oak:     ['#394e79','#1a2938','#d48e41','#352a2c','#ebbc73','#dfb494','#437278'],
  partner: ['#26ad9c','#124b67','#ecc26b','#b75d41','#f0bb69','#ffdaba','#218577'],
  hemo:    ['#248782','#20495c','#c33a28','#733942','#e79b48','#f9d1ad','#753e29'],
  shuo:    ['#79365b','#48283f','#7d9572','#53414a','#f1bd6f','#d59672','#49444b'],
  baicen:  ['#5f7980','#38445d','#a84a31','#33293a','#bc7b36','#cc8865','#4f342a'],
};

// Small indexed lofts with vertex colours. The anchors of successive rings
// may differ (sleeve, trousers, apron) so the joint remains continuous.
function tailor(bones, surface) {
  const finishes = [];
  const positions = [], indices = [], hues = [], joints = [], weights = [];
  const tint = new T.Color();
  function point(p, color, bind, light = 1) {
    const [a, b, f] = Array.isArray(bind) ? bind : [bind, bind, 0];
    weights.push(1 - f, f, 0, 0);
    joints.push(bones.indexOf(a), bones.indexOf(b), 0, 0);
    if(surface) finishes.push(...surface(color));
    tint.set(color).multiplyScalar(light);
    hues.push(tint.r, tint.g, tint.b);
    positions.push(p.x, p.y, p.z);
  }
  function loft(n, rows, sample) {
    const start = positions.length / 3;
    for (let j = 0; j < rows; ++j) for (let i = 0; i < n; ++i) {
      sample(TAU * i / n, j, i);
      if (j) {
        const a = start + (j-1)*n + i, b = start + (j-1)*n + (i+1)%n;
        indices.push(a, b, a+n, b, b+n, a+n);
      }
    }
  }
  // Each row is [y, x radius, z radius, z, x, bone override].
  function dress(bone, color, rows, n = 16, drape) {
    loft(n,rows.length,(angle,j,i) => {
      const [y,rx,rz,z=0,x=0,bind=bone] = rows[j];
      const p = v(x+rx*sin(angle),y,z+rz*cos(angle));
      const brightness = drape?.(p,angle,j,i) ?? 1;
      point(p,p.tint??color,p.bind ?? bind,brightness);
    });
  }
  function oval(bone, color, x,y,z,w,h,d,n=9,r=5) {
    const rows = [];
    for (let i=0; i<=r; i++) {
      const a = PI*(i/r-.5);
      rows.push([y+h*sin(a), w*cos(a), d*cos(a), z,x]);
    }
    dress(bone,color,rows,n);
  }
  function ribbon(bone,color,path,n=7,normal=[0,0,1]) {
    const axis = v(...normal);
    const segs = path.map(([x,y,z])=>v(x,y,z));
    let side;
    for (let k=0; k<segs.length; ++k) {
      const dir = segs[Math.min(segs.length-1,k+1)].clone().sub(segs[Math.max(0,k-1)]).normalize();
      if (!side) {
        side = v().crossVectors(axis,dir);
        if (side.lengthSq() < .0001) side.crossVectors(v(1,0,0),dir);
      }
      const face = v().crossVectors(side,dir).normalize();
      side = v().crossVectors(dir,face).normalize();
      segs[k].u = side; segs[k].v = face;
    }
    loft(n,path.length,(angle,j) => {
      const [, , ,rx,rz=rx,bind=bone] = path[j], p = segs[j];
      point(p.clone().addScaledVector(p.u,sin(angle)*rx).addScaledVector(p.v,cos(angle)*rz),
        color,bind,.91+.09*cos(angle));
    });
  }
  function finish(skeleton, metallic) {
    const g = new T.BufferGeometry();
    if(surface) g.setAttribute('finish054',new T.Float32BufferAttribute(finishes,3));
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(hues,3));
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
    g.setIndex(indices);
    g.computeVertexNormals();
    const material = new T.MeshStandardMaterial({
      vertexColors:true, metalness:metallic ? .4 : .04,
      roughness:metallic ? .24 : .79, side:T.DoubleSide,
    });
    // The same soft edge light as the dance hall, cooler outdoors.
    if(!metallic){
      material.onBeforeCompile=shader=>{
        // A single draw per body, including the brass studs and toggled gear.
        // Bind coordinates keep the finer warp in place through a sword stroke.
        const varyings='varying vec3 fabric054; varying vec3 bind054;\n';
        shader.vertexShader='attribute vec3 finish054;\n'+varyings+shader.vertexShader.replace(
          '#include <begin_vertex>', `
          #include <begin_vertex>
          fabric054 = finish054;
          bind054 = position;
        `);
        shader.fragmentShader=varyings+shader.fragmentShader
          .replace('#include <roughnessmap_fragment>', `
          #include <roughnessmap_fragment>
          roughnessFactor = fabric054.x;
          vec2 thread054 = (bind054.xy + bind054.z * vec2(.71,-.55)) * vec2(1131.,898.);
          float fade054 = 1.0-smoothstep(1.,4.,max(fwidth(thread054.x),fwidth(thread054.y)));
          float grain054 = sin(thread054.x)*cos(thread054.y)*fade054*fabric054.z;
          diffuseColor.rgb *= 1.0 + .14*grain054;
          roughnessFactor += .08*grain054;
        `).replace('#include <metalnessmap_fragment>', `
          #include <metalnessmap_fragment>
          metalnessFactor = fabric054.y;
        `).replace('#include <opaque_fragment>', `
          float velvet=pow(clamp(1.0-abs(dot(normalize(vViewPosition),normal)),0.0,1.0),3.0);
          float crescent=smoothstep(-.54,.84,normal.y+.44*normal.x);
          outgoingLight+=mix(vec3(.055,.09,.16),vec3(.36,.23,.11),crescent)*velvet;
          #include <opaque_fragment>
        `);
      };
      material.customProgramCacheKey=()=>'054-traveller-weave';
    }
    const skin = new T.SkinnedMesh(g,material);
    skin.bind(skeleton,new T.Matrix4());
    skin.castShadow = true;
    skin.receiveShadow = true;
    // Bound includes the full blade and the scarf during a lunge.
    skin.boundingSphere = new T.Sphere(v(0,1,0),metallic ? 2.65 : 1.65);
    return skin;
  }
  return {dress,oval,ribbon,finish,vertexCount:()=>positions.length/3};
}

export function createActor(kind='hero',guest=null) {
  const hero = ['hero','partner','zhou','oak'].includes(kind);
  const shuo = kind==='shuo', hemo=kind==='hemo', porter=kind==='baicen';
  const rain=kind==='partner';
  const [cloth,dark,red,hair]=guest?.palette??colors[kind];
  const [,,,,brass,skin0,iris]=colors[kind];
  // Passers-by bring their own complexion, hem and headwear so no two lanes match.
  const skin=guest?.skin??skin0, garb=guest?.look??(porter?1:0);
  const leather='#633932', sole='#2c2330', ivory='#f4dfb3', gold='#f5bf62';
  const lead=kind==='hero', oak=kind==='oak'&&!guest;
  const enamel='#20b6ba',steel='#92a9c7',lapis='#24315a', piping='#94c3dd';
  const hair2=new T.Color(hair).multiplyScalar(1.36);
  const hair3=new T.Color(hair).multiplyScalar(1.93);
  const metals=new Set([brass,gold,steel,'#91a7bd','#a5dfe2']);
  const hides=new Set([sole,leather,'#8e5940','#463041','#895344','#774235','#9b5c40','#51303b']);
  function surface(c) {
    if(metals.has(c)) return [.26,.61,0];
    if(hides.has(c)) return [.51,.025,.48];
    if(c===hair || c===hair2 || c===hair3) return [.39,.04,0];
    if(c===enamel || c===iris || c==='#f7e9df') return [.19,.14,0];
    if(c===skin) return [.61,0,0];
    return [.83,0,1];
  }
  const root = new T.Group();
  root.name='f054-'+(guest?'guest':kind);
  const bones = [];
  const {dress,oval,ribbon,finish,vertexCount}=tailor(bones,surface);
  const rings=hero ? 20 : 12;
  // Axis-aligned block. The four loft corners of the two middle rows move onto its edges.
  const block=(joint,color,x,y,z,w,h,d)=>dress(joint,color,[[y-h,0,0,z,x],[y-h,1,1,z,x],[y+h,1,1,z,x],[y+h,0,0,z,x]],4,
    (p,a,j,i)=>{if(j===1||j===2){p.x=x+(i<2?w:-w);p.z=z+(i%3?-d:d);}});
  function bone(parent,name,x,y,z) {
    const b = new T.Bone();
    b.name = name;
    b.position.set(x,y,z);
    parent.add(b); bones.push(b);
    return b;
  }
  const hips = bone(root,'Hips',0,.90,0);
  const spine = bone(hips,'Spine',0,.13,0);
  const chest = bone(spine,'Chest',0,.215,0);
  const neck = bone(chest,'Neck',0,.20,0);
  const head = bone(neck,'Head',0,.092,0);
  const locks=rain?bone(head,'Ponytail',-.06,.117,-.157):null;
  // Styling joint only. `Ponytail` stays Rain's, where the dance tells the two apart.
  const tail=kind==='zhou'&&!guest?bone(head,'KnightTail',0,.12,-.085):null;
  const eyes = bone(head,'Eyes',0,.055,.128);
  const wink=bone(eyes,'Wink',-.045,0,0);
  const mouth = bone(head,'Mouth',0,-.007,.126);
  const brows=[-1,1].map(s=>bone(head,'Brow'+s,s*.047,.091,.121));
  const corners=[-1,1].map(s=>bone(mouth,'Lip'+s,s*.019,.003,0));
  const pupils=[bone(eyes,'PupilL',0,0,0),bone(wink,'PupilR',0,0,0)];
  const [phase,pace,shift,shiftRate]=guest&&!hero?[guest.phase??tempo[kind][0],1,0,0]:tempo[kind];
  const expression=features({eyes,wink,mouth,brows,corners,pupils,kind,seed:Object.keys(tempo).indexOf(kind)+phase+(guest?7.3:0)});
  const cape = bone(chest,'socket_cape_root',0,.125,-.1);
  const scarf = bone(cape,'Scarf',.045,.067,-.065);
  const tassel = bone(scarf,'Fringe',.077,-.23,-.135);
  const apron = bone(hips,'Hem',0,.15,.03);
  const sheath=bone(chest,'socket_back_sheath',0,.035,-.175);
  // Oak's grip rests at the throat of a scabbard worn across the back of the hips.
  const hilt=lead?bone(sheath,'SheathedGrip',-.269,.216,-.083):oak?bone(hips,'SheathedGrip',.2,.1,-.185):null;
  const shawl=(hemo||porter)&&!guest?bone(cape,'HalfShawl',0,.022,.093):null;
  const cuffs=[];
  bone(hips,'socket_hip_sheath',.18,.095,-.07);
  const limbs=[];
  let sword, base=null, tip=null;
  for (const s of [-1,1]) {
    const side=s<0?'Right':'Left';
    const thigh = bone(hips,side+'UpLeg',s*.093,0,0);
    const knee = bone(thigh,side+'Leg',0,-.409,.015);
    const foot = bone(knee,side+'Foot',0,-.388,-.015);
    const shoulder = bone(chest,side+'Shoulder',s*.107,.132,0);
    const arm = bone(shoulder,side+'Arm',s*.105,0,0);
    const elbow = bone(arm,side+'ForeArm',s*.025,-.273,0);
    const hand = bone(elbow,side+'Hand',s*.021,-.236,.035);
    elbow.rotation.order='YXZ';
    const grip = bone(hand,'socket_weapon_'+(s<0?'r':'l'),s*.003,-.061,.026);
    if (s<0 && hero) {
      sword = grip;
      base=bone(grip,'Edge',0,0,.15);
      tip=bone(grip,'Point',0,0,1.177);
    }
    limbs.push({s,thigh,knee,foot,shoulder,arm,elbow,hand});
  }

  // Riding boots, raised toe, strap, cuff and small brass heel plates.
  for (const {s,thigh,knee,foot,shoulder,arm,elbow,hand} of limbs) {
    const x=s*.093;
    dress(thigh,dark,[
      [.39,.063,.068,.004,x,knee],[.456,.069,.074,.01,x,knee],
      [.491,.075,.077,.016,x,[thigh,knee,.5]],[.56,.077,.084,.018,x],
      [.76,.089,.09,.003,x],[.9,.095,.098,0,x],[.96,.08,.08,0,x,hips]
    ],rings);
    dress(foot,sole,[[0,.061,.13,.045,x],[.008,.074,.146,.046,x],
      [.03,.076,.145,.046,x],[.036,.073,.141,.046,x]],14);
    dress(foot,leather,[[.028,.074,.143,.046,x],[.073,.071,.138,.047,x],
      [.09,.069,.123,.037,x],[.114,.061,.077,.01,x],[.14,.055,.058,0,x]],14);
    dress(knee,hero?'#463041':leather,[
      [.092,.062,.067,-.003,x,foot],[.119,.062,.069,.003,x,[knee,foot,.5]],
      [.15,.063,.066,0,x],[.229,.067,.068,-.008,x],[.34,.076,.081,-.006,x],
      [.402,.074,.078,.005,x]
    ],rings);
    dress(knee,leather,[[.338,.079,.084,-.004,x],[.39,.084,.086,.002,x],
      [.397,.081,.086,.004,x],[.401,.068,.073,.004,x]],rings);
    dress(knee,brass,[[.377,.084,.088,.003,x],[.385,.085,.089,.003,x]],rings);
    dress(knee,'#8e5940',[[.15,.067,.072,0,x],[.181,.071,.076,0,x]],rings,
      (p,a)=>{p.y+=.02*sin(a)*s;});
    oval(knee,brass,x+s*.068,.171,.018,.009,.011,.013,6,4);

    if(hero){
      dress(foot,'#895344',[[.032,.078,.15,.046,x],[.065,.077,.15,.044,x],
        [.083,.072,.141,.044,x]],14,(p,a,j)=>{p.y-=.009*(1-cos(a))*j;});
      for (let t=0;t<3;++t) {
        for(const d of [-1,1]) {
          ribbon(knee,leather,[[x+d*.046,.189+.043*t,.045,.006],
            [x,.211+.043*t,.068,.006],[x-d*.046,.232+.043*t,.047,.006]],5);
        }
      }
      // The buckle tightens the strap on the outside of each boot.
      const frame=[];
      for(let j=0;j<=14;j++){
        const t=TAU*j/14;
        frame.push([x+s*.081,.353+.021*sin(t),.029*cos(t),.004]);
      }
      ribbon(knee,brass,frame,5,[1,0,0]);
      ribbon(knee,brass,[[x,.347,-.086,.017,.006],[x,.334,-.084,.017,.006],
        [x,.309,-.086,.001,.001]],6);
    }

    if(lead){
      // Pointed boot tops, turned-down cuffs and side seams catch the sun.
      const cut=(p,a)=>{p.y+=.052*cos(a)+.022*sin(a)*s;};
      dress(knee,sole,[[.358,.084,.091,0,x],[.436,.085,.089,.008,x],
        [.449,.074,.082,.011,x]],18,cut);
      dress(knee,leather,[[.383,.087,.093,.007,x],[.429,.088,.092,.009,x]],18,cut);
      dress(knee,brass,[[.423,.089,.094,.009,x],[.43,.089,.094,.009,x]],18,cut);
      for(const d of [-1,1]){
        ribbon(knee,'#8e5940',[[x+d*.041,.168,-.059,.006],
          [x+d*.045,.26,-.065,.009],[x+d*.048,.345,-.071,.007]],5);
      }
      dress(foot,sole,[[.001,.057,.047,-.047,x],[.042,.067,.052,-.046,x]],12);
      ribbon(foot,brass,[[x-.044,.047,-.082,.004],[x,.047,-.103,.005],[x+.044,.047,-.082,.004]],6);
    }

    // Full sleeves, fitted vambraces and stitched mitts.
    const ax=s*.212, ex=s*.237, hx=s*.258;
    const sleeve = !hero && !porter ? ivory : cloth;
    dress(arm,sleeve,[[1.048,.058,.063,0,ex,elbow],[1.097,.069,.074,.007,ex,[arm,elbow,.5]],
      [1.177,.074,.081,0,ex],[1.23,.08,.083,0,ex],[1.307,.086,.094,0,ax],
      [1.369,.078,.093,0,ax],[1.407,.065,.073,0,ax-s*.02,shoulder],[1.432,0,0,0,ax-s*.038,shoulder]],rings);
    dress(elbow,hero?'#51303b':sleeve,[[.854,.042,.047,.036,hx],[.912,.044,.043,.03,hx],
      [1.024,.059,.059,.014,ex],[1.09,.063,.062,.003,ex]],12);
    const cuff = hero ? '#344263' : cloth;
    dress(elbow,cuff,[[.861,.049,.054,.032,hx],[.91,.055,.059,.03,hx],
      [1.007,.07,.072,.017,ex],[1.034,.07,.071,.012,ex],[1.042,.064,.067,.012,ex]],rings);
    for (const [y,r,z,mid] of [[.866,.053,.034,hx],[1.009,.072,.017,ex]]) {
      dress(elbow,hero?gold:brass,[[y,r,r+.003,z,mid],[y+.011,r+.002,r+.005,z,mid]],12);
    }
    if (hero) {
      oval(elbow,'#91a7bd',s*.298,.949,.024,.021,.075,.045,14,7);
      for(const y of [.917,.97]) oval(elbow,brass,s*.317,y,.024,.008,.013,.013,9,5);
    }
    if(lead){
      const laurel=bone(elbow,(s<0?'Right':'Left')+'LaurelCuff',s*.021,-.192,.03);
      cuffs.push(laurel);
      dress(laurel,enamel,[[.861,.055,.059,.033,hx],[.913,.061,.066,.029,hx]],16);
      for(const y of [.861,.908]){
        dress(laurel,gold,[[y,.062,.067,.032,hx],[y+.007,.062,.067,.032,hx]],16);
      }
      for(let j=0;j<10;j++){
        const a=TAU*j/10;
        ribbon(laurel,gold,[[hx+.064*sin(a),.874,.032+.068*cos(a),.001],
          [hx+.065*sin(a+.22),.888,.032+.069*cos(a+.22),.011,.004],
          [hx+.064*sin(a+.39),.905,.032+.068*cos(a+.39),.001]],5,[sin(a),0,cos(a)]);
      }
      // Independent overlapping shoulder scales flex with each humerus.
      for(let j=0;j<2;j++){
        const y=1.224+.062*j, r=.099+.008*j;
        const cut=(p,a)=>{p.y-=s*sin(a)*.034;};
        dress(arm,j?lapis:dark,[[y,r,r+.013,0,ax+s*.013],[y+.043,r-.003,r+.01,0,ax+s*.01],
          [y+.089,r-.019,r-.006,0,ax]],18,cut);
        dress(arm,j?brass:steel,[[y,r+.001,r+.014,0,ax+s*.013],
          [y+.009,r+.002,r+.015,0,ax+s*.013]],18,cut);
      }
    }
    if(hemo){
      for(const y of [1.016,1.058]){
        dress(elbow,ivory,[[y,.065,.074,.01,ex],[y+.011,.082,.082,.01,ex],
          [y+.041,.081,.082,.006,ex],[y+.045,.067,.074,.006,ex]],14);
        dress(elbow,red,[[y+.013,.084,.083,.011,ex],[y+.019,.085,.084,.01,ex]],14);
      }
    }
    const glove = hemo?'#b88960':hero?sole:skin;
    // Oak keeps the closed sword fist and opens the off hand.
    if(hero&&!(oak&&s>0)){
      dress(hand,glove,[[.742,0,0,.074,hx],[.744,.017,.028,.074,hx],[.757,.035,.046,.071,hx],
        [.797,.042,.052,.067,hx],[.821,.044,.049,.057,hx],[.852,.034,.039,.041,hx],
        [.878,.038,.041,.034,hx]],10);
      for(let k=0;k<4;k++) oval(hand,glove,hx-s*.022,.761+k*.017,.087-k*.006,.027,.013,.03,9,5);
      oval(hand,glove,hx-s*.025,.818,.091,.026,.039,.03,8,4);
      continue;
    }
    // Residents: a lining shows below the cuff and the palm leaves it on a narrow
    // wrist, facing the thigh. Four fingers curl towards the palm and the thumb
    // sits across from the index pad. Shuo's left hand closes on the loan book and
    // Baicen's right hooks the lantern ring.
    const hold=shuo&&!guest&&s>0, hook=hold||(porter&&!guest&&s<0), at=(d,...rest)=>[hx-s*d,...rest];
    if(!hero)dress(elbow,ivory,[[.851,.037,.042,.035,hx],[.866,.047,.052,.033,hx]],12);
    dress(hand,glove,[[.886,.026,.03,.033,hx],[.856,.023,.029,.038,hx],[.838,.02,.036,.046,hx-s*.002],
      [.815,.019,.043,.052,hx-s*.004],[.793,.018,.043,.054,hx-s*.005],[.782,.011,.035,.054,hx-s*.006],
      [.779,0,0,.054,hx-s*.006]],10);
    for(let k=0;k<4;k++){
      const z=.0865-.0215*k, L=[.074,.082,.076,.06][k], c=[.62,.5,.55,.7][k];
      ribbon(hand,glove,(hook?[[.004,.797,.0105],[.008,.766,.0102],[.02,.742,.0098],[.04,.737,.009],
        [.05,.752,.0085],[.051,.768,.003]]:[[.004,.797,.0105],[.006+.004*c,.797-.4*L,.0102],
        [.012+.02*c,.797-.72*L,.0095],[.02+.034*c,.797-.9*L+.012*c,.0085],[.024+.04*c,.797-.97*L+.03*c,.003]])
        .map(([d,y,r])=>at(d,y,z,r)),6);
    }
    ribbon(hand,hemo&&s>0?red:glove,(hold?[[.006,.842,.072,.0125],[.013,.832,.098,.012],[.014,.822,.122,.0105],
      [.015,.816,.138,.0035]]:[[.004,.842,.072,.0125],[.012,.822,.094,.012],[.024,.8,.102,.0105],
      [.036,.782,.098,.0035]]).map(([d,...p])=>at(d,...p)),6);
    if(hold){
      // Boards, page block and clasp of the loan book, then the wrist pincushion.
      for(const [d,w,tone] of [[.0255,.0012,'#774235'],[.0315,.0045,ivory],[.0375,.0012,'#774235']]){
        block(hand,tone,hx-s*d,.7975,.085,w,tone===ivory?.0445:.0475,tone===ivory?.062:.065);
      }
      oval(hand,brass,hx-s*.0235,.8,.128,.003,.008,.008,6,3);
      dress(elbow,leather,[[.874,.052,.057,.031,hx],[.894,.055,.06,.03,hx]],12);
      oval(elbow,'#c2473a',hx+s*.054,.884,.031,.017,.021,.024,8,5);
      for(const [y,z] of [[.892,.024],[.879,.04],[.886,.033]]) oval(elbow,gold,hx+s*.071,y,z,.0035,.0035,.0035,5,3);
    }
  }

  const ample=shuo?1.14:1;
  if(!hero) dress(hips,dark,[[.789,.17,.097],[.845,.184,.115],[.936,.179,.113],[1.032,.156,.11]],18);
  dress(chest,cloth,[
    [.93,.165,.12,0,0,hips],[1.056,.158,.121,0,0,spine],[1.134,.168,.128,0,0,spine],
    [1.239,.198,.136,.005,0,[chest,spine,.35]],[1.317,.209,.142,.004],
    [1.386,.218,.12],[1.416,.183,.096],[1.451,.084,.074],[1.459,.055,.053]
  ],hero?32:20,(p,a,j)=>{p.x*=ample; return .94+.06*sin(6*a+j*.2);});
  dress(neck,skin,[[1.392,.064,.06],[1.49,.049,.048],[1.537,.052,.051]],18);

  // The tabard narrows at the waist and flares into separate shirt tails.
  const hemY=(hero?.758:porter?.625:shuo?.286:guest?.36:.447)+(guest&&!hero?[0,0,-.065,.08,-.06,0,0,.065][garb]??0:0);
  const hemWidth=hero?.224:porter?.24:.303;
  function hem(p,a) {
    const f=(1.028-p.y)/(1.028-hemY);
    p.y+=f*(.04*cos(a)-.014*cos(4*a));
    p.z+=f*.012*cos(12*a);
    if(guest){
      // Leave room for the boot as the knee swings underneath.
      p.z*=1+(porter?.35:.61)*f;
    }
    if((hero || (guest && porter)) && p.y<.915) {
      const side=smooth(sin(a),-.46,.46);
      p.bind=f>.65 ? [limbs[0].thigh,limbs[1].thigh,side] : hips;
      if(hero)p.y+=.044*f*pow(cos(a),16);
    }
    p.x*=ample;
    return (.85+.15*sin(11*a))*(1-.15*f);
  }
  dress(apron,cloth,[[hemY,hemWidth,.179],[hemY+.063,hemWidth-.009,.167],
    [.888,.22,hero?.167:.151],[1.031,.172,.121,0,0,hips]],40,hem);
  dress(apron,brass,[[hemY+.012,hemWidth+.002,.181],[hemY+.028,hemWidth,.179]],40,hem);
  if(shawl) {
    // Baicen and Hemo each wear a half with the same broken star at its edge.
    const half=(p,a)=>{p.y-=.132*pow(Math.max(0,cos(a)),4)+.034*sin(7*a);};
    dress(shawl,'#743556',[[1.268,.331,.222],[1.358,.32,.207],[1.427,.213,.173],
      [1.474,.108,.106]],36,half);
    dress(shawl,gold,[[1.27,.334,.225],[1.282,.334,.225]],36,half);
    const d=porter?1:-1;
    for(const side of [-1,1]){
      ribbon(shawl,ivory,[[0,1.265,.228,.004],[.076*d,1.26+.065*side,.015+.199,.019,.007],
        [.14*d,1.274+.04*side,.2,.001]],7);
    }
    oval(shawl,gold,0,1.322,.212,.028,.034,.015,8,5);
  }
  if (guest) {
    // Gold chains, layered overskirt and a fluted, contrasting shoulder wrap.
    // The wrap rides on the upper arms so a swinging sleeve stays under it.
    const edge=(p,a,j)=>{
      const side=sin(a), ride=.9*smooth(Math.abs(side),.4,.8)*smooth(1.46-p.y,0,.1);
      if(ride)p.bind=[chest,limbs[side>0?1:0].arm,ride];
      p.y-=.079*Math.abs(cos(a))**4;p.z+=.009*cos(12*a);return .86+.14*cos(12*a+j*.04);
    };
    // Lanes 2 and 6 wear the wrap as a short capelet.
    const brief=garb===2||garb===6?.06:0;
    dress(chest,red,[[1.27+brief,.339-.6*brief,.209-.3*brief],[1.37+.4*brief,.309-.4*brief,.188-.2*brief],[1.448,.149,.135]],32,edge);
    dress(chest,gold,[[1.274+brief,.344-.6*brief,.215-.3*brief],[1.287+brief,.341-.6*brief,.214-.3*brief]],32,edge);
    dress(apron,dark,[[hemY+.137,hemWidth+.011,.194],[.888,.23,.163],[.989,.188,.144,0,0,hips]],40,hem);
    dress(apron,gold,[[hemY+.138,hemWidth+.015,.199],[hemY+.155,hemWidth+.012,.198]],40,hem);
    for(const s of [-1,1]){
      ribbon(chest,gold,[[.186*s,1.358,.16,.009],[s*.125,1.283,.208,.007],[0,1.245,.231,.006]],6);
    }
    oval(chest,gold,0,1.238,.231,.026,.037,.013,6,4);
    oval(chest,'#75e1de',0,1.238,.242,.018,.027,.012,6,4);
  } else if (!hero) {
    const apronColor=porter?'#96603c':shuo?'#bc8263':'#efd39a';
    dress(apron,apronColor,[
      [hemY+.073,hemWidth*.8,.094,.103],[.838,.177,.091,.086],
      [1.04,.156,.089,.057,0,spine],[1.216,.133,.086,.065,0,chest],
      [1.321,.121,.064,.095,0,chest],[1.328,.103,.049,.09,0,chest]
    ],20);
    for (const s of [-1,1]) {
      ribbon(chest,apronColor,[[s*.093,1.28,.13,.023,.009],[s*.13,1.399,.098,.021,.01],
        [s*.136,1.429,0,.022,.009],[s*.128,1.402,-.098,.024,.01],[s*.063,1.232,-.145,.022,.009]],6);
    }
    if(shuo) {
      // F054's seamstress carries a pair of brass shears in her front pocket.
      for (const s of [-1,1]) {
        const loop=[];
        for(let j=0;j<=16;j++) {
          const a=TAU*j/16;
          loop.push([-.045+s*.019+.016*sin(a),.956+.021*cos(a),.181,.0045]);
        }
        ribbon(apron,gold,loop,6);
        ribbon(apron,brass,[[-.045+s*.019,.94,.181,.005],
          [-.045-s*.018,.89,.179,.006]],6);
      }
    }
    dress(apron,shuo?dark:leather,[[.823,.108,.03,.158],[.918,.108,.038,.152],[.924,.097,.028,.152]],12);
    dress(apron,brass,[[.901,.111,.039,.153],[.911,.112,.039,.153]],12);
  }
  if(hero) for (const s of [-1,1]) {
    const strap=leather;
    ribbon(chest,strap,[[s*.138,1.401,.088,.032,.009],[s*.089,1.326,.149,.022,.011],
      [s*.044,1.209,.139,.021,.01],[s*.102,1.036,.096,.022,.01,spine]],6);
  }
  if(!hero && !guest) {
    const side=shuo?.1:-.09;
    for(let i=0;i<2;i++){
      const x=side+(i?-.04:0), y=hemY+.243-.05*i;
      const badge=i?red:cloth;
      ribbon(apron,badge,[[x,y,.193,.038,.006],[x+.008,y-.067,.195,.039,.006]],6);
      for(let j=0;j<3;j++) {
        ribbon(apron,ivory,[[x-.022+j*.018,y-.004,.2,.002],[x-.019+j*.018,y-.018,.201,.002]],4);
      }
    }
  }
  if(hemo&&!guest){
    // Osmanthus basket in the crook of the right elbow. It hangs from the upper arm and stays level.
    const {arm}=limbs[0], bx=-.335, bz=.05;
    dress(arm,'#b98a4e',[[.815,0,0,bz,bx],[.818,.062,.062,bz,bx],[.83,.082,.082,bz,bx],[.93,.098,.098,bz,bx],
      [.948,.102,.102,bz,bx],[.94,.088,.088,bz,bx]],12,(p,a,j)=>.84+.16*sin(7*a+j*2.1));
    dress(arm,leather,[[.944,.104,.104,bz,bx],[.954,.104,.104,bz,bx]],12);
    ribbon(arm,'#b98a4e',[[bx-.095,.945,bz,.012,.006],[bx-.07,1.06,bz-.01,.013,.006],[-.25,1.128,.012,.014,.006],
      [-.238,1.06,bz-.01,.013,.006],[bx+.095,.945,bz,.012,.006]],5);
    oval(arm,brass,bx,.9,bz+.1,.013,.013,.006,7,4);
    for(let j=0;j<6;j++){
      const a=TAU*j/6;
      oval(arm,j%3?'#f2b53a':'#f6d77a',bx+.05*sin(a),.948+.008*cos(2*a),bz+.05*cos(a),.034,.02,.034,6,3);
    }
    oval(arm,'#6f8f4f',bx+.01,.962,bz-.01,.03,.012,.03,6,3);
  }
  if(porter&&!guest){
    // Baicen's hand lantern hangs from the right hand, the side his shoulder has settled towards.
    const {hand}=limbs[0], lx=-.228, lz=.054, ring=[];
    for(let j=0;j<=10;j++){
      const a=TAU*j/10;
      ring.push([lx,.718+.032*cos(a),lz+.032*sin(a),.004]);
    }
    ribbon(hand,brass,ring,5,[1,0,0]);
    dress(hand,dark,[[.694,.008,.008,lz,lx],[.684,.03,.03,lz,lx],[.668,.05,.05,lz,lx],[.658,.053,.053,lz,lx]],8);
    dress(hand,'#f7e9df',[[.658,.04,.04,lz,lx],[.566,.04,.04,lz,lx]],8);
    dress(hand,dark,[[.568,.053,.053,lz,lx],[.552,.05,.05,lz,lx],[.544,.034,.034,lz,lx],[.542,0,0,lz,lx]],8);
    for(let j=0;j<4;j++){
      const a=TAU*(j+.5)/4;
      ribbon(hand,brass,[[lx+.044*sin(a),.66,lz+.044*cos(a),.004],[lx+.044*sin(a),.566,lz+.044*cos(a),.004]],4);
    }
  }
  dress(hips,sole,[[.964,.187,.14],[1.052,.176,.136]],20,
    (p,a)=>{p.y+=.019*sin(a); p.x*=ample;});
  dress(hips,leather,[[.976,.189,.141],[1.038,.178,.136]],20,
    (p,a)=>{p.y+=.019*sin(a); p.x*=ample;});
  for(const z of [-1,1]) {
    oval(hips,gold,0,1.011,z*.139,.05,.04,.014,8,4);
    oval(hips,sole,0,1.011,z*.149,.036,.025,.01,8,4);
    oval(hips,brass,0,1.011,z*.159,.018,.017,.01,5,3);
  }
  for(const s of [-1,1]) {
    const x=s*.147;
    dress(hips,'#774235',[[.857,.052,.029,-.103,x],[.872,.069,.041,-.1,x],
      [.988,.066,.043,-.1,x],[1.013,.058,.037,-.099,x],[1.02,0,0,-.1,x]],10);
    dress(hips,'#9b5c40',[[.923,.055,.027,-.127,x],[.945,.068,.032,-.119,x],[.995,.065,.03,-.114,x]],10);
    oval(hips,brass,x,.938,-.157,.011,.011,.005,7,4);
    if(hero) {
      for(const z of [1,-1]) {
        const side=x*.3;
        dress(hips,brass,[[.965,.015,.009,z*.14,side],[1.05,.014,.009,z*.138,side]],8);
      }
      for(let j=-2;j<3;j++){
        const z=-.149+.002*j*j, y=.939+.005*j*j;
        ribbon(hips,ivory,[[x+.019*j-.007,y,z,.0018],[x+.019*j+.003,y+.002*j,z,.0018]],4);
      }
    }
  }

  if(oak){
    // Scabbard from the left hip down to the right knee, flat against the coat. Two
    // hangers tie it to the belt. The sheathed grip folds away with its own joint.
    const along=(t,u=0)=>[.2-.62*t+.52*u,1-.38*t-.85*u,-.185-.065*t];
    const lay=(joint,color,rows,n=8)=>ribbon(joint,color,rows.map(([t,w,h=w,u])=>[...along(t,u),w,h]),n);
    lay(hips,sole,[[0,.034,.02],[.1,.036,.021],[.85,.028,.017],[.97,.02,.013],[1.03,.001,.001]]);
    lay(hips,cloth,[[.12,.031,.023],[.46,.029,.022],[.8,.024,.019]]);
    lay(hips,brass,[[-.008,.037,.023],[.05,.038,.024]]);
    lay(hips,steel,[[.9,.027,.02],[.98,.02,.016],[1.035,.004,.003]]);
    for(const t of [.16,.44]){
      lay(hips,gold,[[t,.034,.026],[t+.016,.034,.026]]);
      const [x,y,z]=along(t+.008);
      ribbon(hips,leather,[[x,y+.02,z+.012,.011,.005],[x*.86,(y+1.02)/2,-.168,.012,.005],[x*.78,1.018,-.143,.011,.005]],5);
    }
    lay(hilt,gold,[[-.004,.034,.022],[-.026,.05,.026],[-.046,.03,.02]]);
    for(const u of [-1,1])lay(hilt,gold,[[-.026,.022,.016,u*.04],[-.03,.016,.012,u*.085],[-.04,.002,.002,u*.118]],6);
    lay(hilt,sole,[[-.046,.02],[-.268,.018]],7);
    for(let j=0;j<4;j++)lay(hilt,j%2?leather:brass,[[-.075-.05*j,.021],[-.087-.05*j,.021]],7);
    lay(hilt,brass,[[-.262,.018],[-.284,.03],[-.31,.021],[-.322,.003]],7);
    oval(hilt,enamel,...along(-.026).slice(0,2),-.214,.014,.014,.008,7,4);
  }
  if (hero) {
    // The embroidered mantle dips to a point behind the buckle.
    const drape = (p,a,j)=>{
      const k=Math.min(1,(1.451-p.y)/.25);
      const back=Math.max(0,-cos(a)), front=Math.max(0,cos(a));
      if(oak){
        // Thrown back off the sword arm and long over the left elbow, which carries part of it.
        const side=sin(a);
        p.y+=k*(side<0?-.07*side:-.19*side*side);
        if(side>.3&&k>.6)p.bind=[cape,limbs[1].arm,.5*smooth(side,.3,.9)];
      }
      p.y+=k*(.116-.241*pow(back,3)-.053*front);
      p.z+=k*(.009*sin(14*a)-.015*back);
      return (.91+.09*cos(14*a+j*.025))*(1-.17*k);
    };
    dress(cape,cloth,[[1.188,.347,.198,-.012],[1.209,.339,.195,-.011],
      [1.26,.315,.182,-.011,0,[cape,chest,.18]],[1.325,.284,.178,0,0,[cape,chest,.62]],
      [1.404,.234,.14,0,0,chest],[1.46,.116,.107,0,0,chest]],56,drape);
    for (const [start,width,tone] of [[1.19,.016,gold],[1.215,.006,brass]]) {
      dress(cape,tone,[[start,.349,.204,-.012],[start+width,.345,.201,-.012]],56,drape);
    }
    for (const s of [-1,1]) {
      // Paired ears of wheat on a blue ground, split by the scarf.
      if(!oak)ribbon(cape,brass,[[s*.084,1.196,-.23,.002],[s*.052,1.227,-.221,.01,.003],
        [s*.051,1.274,-.208,.001]],7);
      if(!oak)ribbon(cape,gold,[[s*.008,1.123,-.245,.004],[s*.098,1.193,-.219,.007],
        [s*.162,1.287,-.193,.005],[s*.191,1.35,-.156,.002]],6);
      for(let i=0;i<(oak?0:3);i++) {
        const x=s*(.082+i*.033),y=1.184+.036*i,z=-.231+i*.012;
        ribbon(cape,gold,[[x,y,z,.003],[x+s*.026,y+.005,z+.004,.012,.003],
          [x+s*.067,y+.037,z+.018,.001]],5);
      }
      // Gold clasps and a braided closure at the collar.
      ribbon(cape,gold,[[s*.152,1.362,.157,.012],[s*.107,1.324,.193,.008],
        [s*.054,1.309,.202,.007],[0,1.303,.208,.007]],6);
      ribbon(cape,ivory,[[s*.135,1.363,.17,.001],[s*.071,1.342,.194,.004],
        [s*.045,1.341,.198,.004],[0,1.335,.201,.002]],6);
      ribbon(cape,brass,[[s*.078,1.315,.204,.002],[s*.05,1.294,.206,.009,.004],
        [s*.056,1.274,.212,.0001]],6);
      oval(cape,brass,s*.152,1.356,.157,.027,.027,.023,9,5);
      oval(cape,'#a5dfe2',s*.154,1.357,.174,.018,.018,.013,9,5);
    }
  }
  if(hero) {
    oval(cape,gold,0,1.3,.21,.024,.028,.01,8,4);
    oval(cape,enamel,0,1.3,.219,.016,.021,.008,8,4);
    ribbon(cape,brass,[[0,1.278,.212,.004],[0,1.246,.212,.013,.005],[0,1.208,.211,.0001]],6);
    // Split whale fluke over a falling star, stitched to the moving scarf.
    // Every stitch shares its support bone with the cloth underneath.
    for(const s of [-1,1]){
      if(!oak)ribbon(tassel,gold,[[.274,.993,-.371,.005],[.274+s*.024,.993+s*.016,-.372,.013,.003],
        [.264+s*.044,1.009+s*.027,-.371,.001]],6);
      ribbon(cape,ivory,[[s*.152,1.336,.178,.012],[s*.152,1.31,.188,.019,.005],
        [s*.152,1.277,.182,.001]],5);
    }
    if(!oak)ribbon(tassel,ivory,[[.279,.977,-.371,.004],[.274,.992,-.373,.008],[.259,1.014,-.372,.001]],6);
  }
  if(lead){
    // A broad baldric passes beneath the scabbard, then comes back over
    // the left shoulder. Keep the split tails off the moving knees.
    const strap=[[-.19,1.422,.036],[-.209,1.429,-.064],[-.195,1.384,-.149],
      [-.131,1.311,-.196],[.006,1.204,-.237],[.142,1.082,-.171],[.163,.999,-.11]];
    ribbon(chest,leather,strap.map(p=>[...p,.035,.012]),8);
    for(const s of [-1,1]){
      ribbon(chest,brass,strap.slice(2).map(([x,y,z])=>[x+.017*s,y+.021*s,z-.012,.0025]),5);
      const panel=bone(hips,s<0?'RightSkirt':'LeftSkirt',s*.12,.066,-.128);
      limbs[s<0?0:1].panel=panel;
      const path=[[s*.122,.986,-.092,.086,.018],[s*.119,.83,-.156,.107,.028],
        [s*.118,.714,-.182,.103,.026],[s*.153,.555,-.207,.089,.024],
        [s*.196,.456,-.22,.049,.012],[s*.223,.389,-.216,.001,.001]];
      ribbon(panel,lapis,path,14);
      for(const side of [-1,1]){
        ribbon(panel,side===s?gold:piping,path.map(([x,y,z,w])=>[x+side*w*.94,y,z-.009,.005]),6);
      }
      ribbon(panel,brass,[[s*.211,.436,-.238,.001],[s*.145,.62,-.235,.011,.004],
        [s*.117,.747,-.21,.002]],5);
      for(let j=0;j<3;j++){
        const x=s*(.179-.015*j), y=.53+.043*j;
        ribbon(panel,piping,[[x,y,-.236,.001],[x-s*.029,y+.012,-.236,.012,.003],
          [x-s*.052,y+.043,-.236,.001]],5);
      }
    }
    // The scabbard is shared by the sheathed and drawn poses. Its throat
    // and chape are separate from the hilt so the slot stays visible.
    const point=(t,x=0,z=0)=>[-.259+.469*t+.882*x,1.472-.882*t+.469*x,-.258-.042*t+z];
    const trim=(joint,color,rows,n=8)=>ribbon(joint,color,
      rows.map(([t,w,h=w])=>[...point(t),w,h]),n);
    for(const t of [.145,.365]){
      const [x,y,z]=point(t);
      ribbon(chest,leather,[[x,y,z+.006,.043],[x,y,z+.128,.046]],8,[1,0,0]);
      ribbon(chest,brass,[[x,y,z+.027,.047],[x,y,z+.04,.047]],8,[1,0,0]);
    }
    trim(sheath,sole,[[0,.06,.026],[.12,.063,.027],[.878,.044,.022],
      [.989,.036,.019],[1.039,.001,.001]]);
    trim(sheath,lapis,[[.074,.054,.03],[.42,.046,.029],[.95,.027,.024]]);
    trim(sheath,brass,[[-.007,.058,.029],[.005,.068,.034],[.031,.067,.033],[.046,.058,.028]]);
    trim(sheath,steel,[[.915,.041,.027],[.964,.04,.025],[1.042,.005,.004]]);
    for(const t of [.08,.119,.556,.877,.917]){
      const w=.068-.023*t;
      trim(sheath,gold,[[t,w,.032],[t+.013,w,.032]]);
    }
    for(const s of [-1,1]){
      ribbon(sheath,brass,[[...point(.034,s*.058,-.014),.003],
        [...point(.49,s*.046,-.018),.003],[...point(.95,s*.029,-.014),.002]],5);
      ribbon(hilt,gold,[[...point(-.04),.032,.021],[...point(-.054,s*.084),.026,.018],
        [...point(-.018,s*.131),.016,.011],[...point(.026,s*.166),.002,.001]],7);
    }
    trim(sheath,piping,[[.134,.001,.032],[.206,.009,.034],[.855,.001,.03]],4);
    trim(hilt,sole,[[-.338,.019],[-.045,.022]]);
    trim(hilt,brass,[[-.367,.003],[-.339,.034],[-.312,.024],[-.307,.018]]);
    trim(hilt,gold,[[-.087,.021],[-.053,.053,.031],[0,.042,.023]]);
    for(let j=0;j<7;j++){
      const t=-.286+.028*j;
      trim(hilt,j%3?leather:brass,[[t,.023],[t+.011,.024]],7);
    }
    for(const t of [-.052,-.34]){
      oval(hilt,enamel,...point(t,0,-.031),.018,.019,.011,9,5);
    }
    // A gold star and teal cabochon pin the loose knot to the mantle.
    for(const s of [-1,1]){
      ribbon(cape,gold,[[.048,1.412,-.22,.015],[.086*s+.048,1.412+s*.026,-.205,.001]],6);
      ribbon(cape,gold,[[.048,1.412,-.22,.017],[.048-s*.023,1.412+s*.068,-.218,.001]],6);
    }
    oval(cape,brass,.048,1.412,-.226,.035,.039,.012,10,5);
    oval(cape,'#42cccd',.048,1.412,-.234,.023,.028,.016,10,5);
  }
  if(kind==='zhou'){
    // A short crimson band just above the shield-side brow.
    const band=(p,a)=>{p.y+=.014*sin(a)-.012*cos(a)};
    dress(head,cloth,[[1.645,.18,.175],[1.684,.173,.176]],32,band);
    dress(head,gold,[[1.646,.182,.177],[1.652,.182,.177]],32,band);
    for(const s of [-1,1]){
      ribbon(head,gold,[[.127,1.658,.122,.002],[.134,1.677,.125,.012,.006],
        [.147+s*.018,1.702,.13,.001]],6);
    }
  }
  const neckwear = !hero && !porter ? cloth : red;
  dress(chest,neckwear,[[1.39,.142,.143],[1.415,.163,.161],[1.461,.14,.149],
    [1.49,.111,.112],[1.481,.068,.068]],24,
    (p,a,j)=>{p.y+=.016*sin(a*2+j*.3)-.031*Math.max(0,cos(a)); return .89+.105*cos(4*a+j);});
  if(hero){
    const fold=(p,a)=>{p.y-=.041*Math.max(cos(a),0)**3+.017*sin(a*2);};
    dress(chest,neckwear,[[1.408,.153,.182],[1.431,.168,.189],[1.466,.159,.157],
      [1.482,.143,.126],[1.485,.07,.075]],32,fold);
    dress(chest,lead?'#ae2331':leather,[[1.411,.154,.184],[1.42,.165,.189]],32,fold);
  }
  oval(chest,gold,.033,1.373,hero?.183:.156,.031,.038,.018,9,5);
  oval(chest,hero?'#2aacae':dark,.033,1.374,hero?.199:.168,.018,.023,.011,8,5);
  if(oak){
    // A neckerchief knotted over the right collarbone. Nothing trails behind the sword arm.
    oval(cape,red,-.07,1.405,.185,.034,.03,.028);
    ribbon(cape,red,[[-.07,1.4,.19,.03,.012],[-.1,1.33,.2,.034,.01],[-.125,1.26,.2,.02,.006],[-.13,1.235,.198,.002,.002]],7);
    ribbon(cape,'#be7232',[[-.066,1.398,.192,.026,.011],[-.05,1.335,.204,.03,.009],[-.04,1.285,.206,.003,.002]],7);
  }else if(hero){
    oval(cape,red,.047,1.422,-.15,.076,.056,.055);
    const scarfPath = [
      [.051,1.432,-.18,.036,.024,cape],[.103,1.374,-.219,.056,.027],
      [.141,1.295,-.252,.064,.016],[.125,1.208,-.301,.06,.016,[scarf,tassel,.35]],
      [.179,1.086,-.329,.054,.012,tassel],[.279,.977,-.358,.05,.011,tassel],
      [.329,.892,-.384,.061,.009,tassel],[.365,.801,-.392,.014,.007,tassel]
    ];
    ribbon(scarf,red,scarfPath,10);
    ribbon(scarf,kind==='hero'?'#b52129':'#be7232',[[.038,1.425,-.161,.034,.019],[.012,1.291,-.246,.043,.021],
      [.052,1.159,-.286,.044,.018,[scarf,tassel,.4]],[.081,1.017,-.341,.052,.012,tassel],
      [.059,.939,-.327,.004,.006,tassel]],8);
    // Inlaid twin seams follow the same weighted path as the trailing silk.
    for(const d of [-1,1]){
      ribbon(scarf,ivory,scarfPath.slice(1).map(([x,y,z,w,h,b])=>
        [x+d*w*.72,y,z-h*.89,.0035,.0025,b]),5);
    }
    ribbon(tassel,brass,[[.301,.942,-.37,.058,.014],[.313,.925,-.377,.059,.014]],10);
  }

  // Face, jaw and deliberately uneven locks. The skin shade is baked more
  // warmly into the tip of the nose, cheeks and ears.
  const flush=new T.Color(skin).lerp(new T.Color('#d84c48'),.37);
  // Oak's jaw is narrower at the chin and squarer at its angle.
  dress(head,skin,[[1.476,0,0,.047],...(oak?[[1.489,.04,.056,.052],[1.516,.079,.08,.039],[1.54,.101,.096,.03]]:
    [[1.489,.047,.059,.05],[1.516,.083,.081,.038],[1.54,.10,.096,.03]]),[1.555,.106,.103,.026],
    [1.57,.111,.108,.022],[1.596,.114,.112,.018],
    [1.627,.116,.117,.01],[1.684,.107,.108,.003],[1.725,.069,.08],[1.741,0,0]],hero?32:24,
    (p,a,j)=>{if(j===4&&Math.abs(sin(a))>.39&&cos(a)>.59)p.tint=flush; return .93+.07*cos(a);});
  ribbon(head,skin,[[0,1.599,.125,.004,.003],[0,1.566,.131,.007,.008],
    [0,1.551,.132,.009,.01],[0,1.547,.13,.006,.004]],8);
  const lash='#271a31', eyeY=1.592;
  for(const s of [-1,1]){
    oval(head,skin,s*.108,1.554,.007,.018,.033,.018);
    if(!porter)oval(head,brass,s*.116,1.516,.018,.008,.016,.009,7,4);
    const x=s*.045;
    const lid=s<0?wink:eyes;
    // Follow the convex cheek toward the temple; the pale lower iris and
    // matched catchlights remain visible under the warm hall lighting.
    dress(lid,'#fff4e6',[[1.572,.007,.003,.123,x],[1.577,.022,.006,.124,x],
      [1.592,.031,.008,.124,x],[1.606,.027,.007,.124,x],[1.611,0,0,.124,x]],12,
      p=>{p.z-=(p.x-x)*s*.33;});
    const ix=s*.043;
    // Iris, pupil and catchlights ride one bone inside each lid for the gaze.
    const ball=pupils[s<0?1:0];
    oval(ball,lash,ix,eyeY,.13,.019,.021,.005,12,6);
    oval(ball,iris,ix,eyeY-.002,.134,.016,.017,.004,12,6);
    oval(ball,lash,ix,eyeY+.005,.137,.010,.012,.003,9,5);
    oval(ball,hero&&kind==='zhou'?'#ffc453':'#8be1d6',ix,eyeY-.013,.137,.008,.003,.001,7,4);
    oval(ball,'#fffef6',ix-.007,eyeY+.008,.141,.005,.005,.002,7,4);
    oval(ball,ivory,ix+.008,eyeY-.007,.14,.0025,.0025,.001,6,3);
    ribbon(lid,lash,[[s*.015,1.598,.135,.001],[s*.031,1.61,.136,.003],
      [s*.05,1.612,.137,.004],[s*.069,1.606,.128,.004],[s*.084,1.613,.113,.0002]],6);
    ribbon(lid,lash,[[s*.055,1.576,.132,.001],[s*.065,1.578,.126,.0015],[s*.074,1.586,.117,.0003]],5);
    ribbon(brows[(s+1)/2],hair,[[s*.018,1.623,.131,.001],[s*.042,1.63,.128,.004],
      [s*.062,1.632,.117,.004],[s*.078,1.626,.102,.001]],6);
    if(shuo&&!guest) {
      // Her own round frames follow the cheek and a temple arm reaches each ear.
      const path=[], wrap=x=>.145-3.6*x*x;
      for(let j=0;j<=16;j++){
        const x=s*.048+.034*sin(TAU*j/16);
        path.push([x,1.588+.03*cos(TAU*j/16),wrap(x),.0032]);
      }
      ribbon(head,brass,path,5);
      ribbon(head,brass,[[s*.081,1.592,wrap(.081),.0028],[s*.104,1.594,.082,.0026],[s*.113,1.588,.02,.0024]],5);
    }
  }
  if(shuo&&!guest) ribbon(head,brass,[[-.015,1.59,.142,.0028],[0,1.596,.147,.0028],[.015,1.59,.142,.0028]],5);
  ribbon(mouth,'#823445',[[-.021,1.533,.126,.0008,.001,corners[0]],[-.011,1.53,.127,.002],
    [0,1.529,.128,.0027],[.011,1.53,.127,.002],[.021,1.533,.126,.0008,.001,corners[1]]],7);
  dress(head,hair,[[1.492,.089,.095,-.031],[1.574,.128,.133,-.015],
    [1.65,.139,.145,-.002],[1.714,.119,.121],[1.753,.079,.074],[1.769,0,0]],22,
    (p,a,j)=>{ p.y+=Math.max(0,cos(a))**2*Math.max(0,1-j/3)*.179;});
  const length=hemo?.193:shuo?.035:porter?.013:.101;
  for(let i=0;i<19;i++) {
    const a=.79+(TAU-1.58)*i/18;
    const a2=a+.18+.065*sin(i*17.3);
    const depth=length*(.65+.3*cos(i*9.1));
    const polar=(a,r,y,w,d)=>[sin(a)*r,y,cos(a)*r,w,d];
    ribbon(head,i%3===0?hair2:hair,[
      polar(a-.14,.061,1.753,.031,.017),
      polar(a,hero?.135:.119,1.685,.041,.024),
      polar(a+.09,.131,1.592,.031,.021),
      // Oak's crop ends at the ear instead of the jaw.
      ...(oak?[polar(a2,.127,1.556+.02*cos(i*9.1),.0008,.001)]:[polar(a2,.122,1.529-depth*.31,.019,.012),
        // Baicen's short locks end tucked in. The flared tip read as whiskers at this length.
        polar(a2-.047,porter?.116:.142-.021*sin(i),(porter?1.512:1.54)-depth,.0008,.001)])
    ],hero?10:7,[sin(a),0,cos(a)]);
    if(hero && i%2) ribbon(head,hair3,[polar(a,.155,1.694,.001,.002),
      polar(a+.036,.162,1.659,.004,.003),polar(a+.06,.157,1.627,.001,.001)],5,[sin(a),0,cos(a)]);
  }
  for(let i=-3;i<=3;i++) {
    const x=i*.034;
    const y0=1.632-.089*Math.pow(Math.abs(i)/3,4) + .014*sin(i*7);
    // Shuo's fringe stops above the frames. The two side locks fall outside them.
    const y=shuo&&!guest&&i*i<9?Math.max(y0,1.63):y0;
    ribbon(head,i%3===0?hair2:hair,[
      [x*.45+.026,1.735,.041,.031,.019],[x*.75+.014,1.699,.1,.033,.02],
      [x,1.654,(hero?.146:.131)-4*x*x,hero?.029:.022,.015],[x-.02+i*.01,y,.15-3*x*x,.001,.002]
    ],8);
  }
  if(lead){
    // The crown follows the sweep from the part into the longer fringe.
    for(let j=0;j<16;j++){
      const a=TAU*j/16;
      ribbon(head,j%3?hair:hair2,[[.016,1.766,.053,.008,.007],
        [.067*sin(a),1.756+.007*sin(7*j),.052*cos(a),.024,.019],
        [.123*sin(a+.174),1.725,.116*cos(a+.174),.021,.012],
        [.153*sin(a+.26),1.66+.02*sin(j),.139*cos(a+.26),.001,.001]],
        7,[sin(a),0,cos(a)]);
    }
    // Fine off-centre locks, alternating lifted tips and shaded roots.
    for(let j=0;j<29;j++){
      const a=.74+j*.169, k=sin(21.94*j);
      const polar=(b,r,y,w,d)=>[r*sin(b),y,r*cos(b),w,d];
      ribbon(head,j%4===0?hair3:j%3?hair2:hair,[
        polar(a-.29,.055,1.764,.001,.001),
        polar(a-.15,.136,1.71,.009,.004),
        polar(a+.02,.166,1.643+.016*k,.012,.006),
        polar(a+.157,.174,1.589+.026*k,.008,.005),
        polar(a+.286,.179+.021*k,1.531+.048*k,.0003,.0003)
      ],5,[sin(a),0,cos(a)]);
    }
  }
  if(guest) {
    if(porter){
      // Feathered brim, flat cap, plain brim or a bare head with a band.
      if(garb===2){
        dress(head,dark,[[1.655,.172,.183,.012],[1.7,.178,.189,.014],[1.75,.15,.158],[1.772,0,0]],20);
        dress(head,red,[[1.66,.175,.186,.012],[1.677,.178,.189,.013]],20);
      }else if(garb===7)dress(head,red,[[1.664,.151,.165],[1.691,.153,.17]],20);
      else{
        dress(head,dark,[[1.652,.218,.216],[1.677,.222,.22],[1.701,.163,.155],[1.794,.157,.152],[1.81,0,0]],20);
        dress(head,red,[[1.701,.17,.162],[1.739,.166,.159]],20);
      }
      if(garb===1)for(const s of [-1,1]){
        ribbon(head,s>0?ivory:red,[[.138,1.691,.11,.007],[.186,1.774,.078,.037,.014],
          [.182+s*.028,1.845-.045*s,.047,.029,.012],[.14+s*.056,1.921-.045*s,.031,.002]],6);
      }
    }else{
      // Pompom ring, kerchief, half ring or loose hair under the band.
      dress(head,cloth,[[1.664,.151,.165],[1.691,.153,.17]],20);
      if(garb!==6)oval(head,hair,.016,1.703,-.139,.109,.106,.098,10,6);
      if(garb===3)dress(head,red,[[1.665,.161,.173],[1.705,.165,.176],[1.765,.133,.147],[1.79,.068,.092],[1.798,0,0]],20);
      for(let j=0;j<(garb===3||garb===6?0:garb===4?4:8);j++){
        const a=TAU*j/8;
        oval(head,j%2?ivory:red,.151*sin(a),1.679+.013*cos(a*2),.171*cos(a),.036,.037,.033,6,4);
      }
    }
  } else if (shuo) {
    oval(head,hair,0,1.69,-.132,.112,.102,.093,12,8);
    dress(head,'#d9b58f',[[1.658,.163,.171],[1.709,.171,.179],[1.757,.145,.144],[1.792,.084,.09],[1.797,0,0]],20);
    dress(head,cloth,[[1.665,.168,.178],[1.682,.171,.181]],20);
    oval(head,red,.132,1.709,.114,.044,.031,.037,10,6);
    ribbon(head,brass,[[-.144,1.73,-.145,.005],[.153,1.683,-.145,.006]],6);
    oval(head,red,.157,1.683,-.145,.013,.013,.013);
  } else if(hemo) {
    dress(head,red,[[1.665,.161,.173],[1.705,.165,.176],[1.765,.133,.147],[1.79,.068,.092],[1.798,0,0]],20);
    for(const s of [-1,1]) {
      ribbon(head,red,[[s*.025,1.744,0,.012],[s*.067,1.8,.002,.038,.018],
        [s*.119,1.843,-.046,.003]],8);
    }
  } else if (porter) {
    dress(head,'#985333',[[1.641,.177,.187,.011],[1.663,.179,.193,.012],
      [1.693,.164,.178],[1.736,.172,.179,-.014],[1.795,.116,.119,-.031],
      [1.811,.039,.046,-.051],[1.814,0,0]],18);
    dress(head,dark,[[1.646,.179,.19,.012],[1.674,.181,.191,.012]],18);
    oval(head,brass,-.106,1.663,.165,.021,.021,.014,9,5);
    oval(head,hair,0,1.507,.071,.064,.046,.04,10,6);
  } else if(rain){
    // Same copper ponytail and ivory ties as her formal outfit, tied to
    // the left so they move separately from the scarf on her right.
    oval(head,hair,-.057,1.653,-.137,.08,.079,.07,12,7);
    for(let j=0;j<11;j++){
      const a=TAU*j/11,x=.065*sin(a)-.089,z=.043*cos(a);
      ribbon(locks,j%3?hair:'#f6ab68',[
        [-.064,1.644,-.163,.035,.021],[x,1.599,-.227+z,.041,.026],
        [x-.014,1.454,-.242+z,.038,.027],[x-.052,1.33,-.265+z,.026,.019],
        [x-.013,1.167+.044*cos(a),-.285+z,.001]
      ],7,[sin(a),0,cos(a)]);
    }
    for(const s of [-1,1]){
      ribbon(locks,dark,[[-.064,1.637,-.17,.025],[-.064+s*.107,1.662,-.187,.035,.017],
        [-.064+s*.118,1.62,-.188,.022,.013],[-.064,1.623,-.171,.006]]);
      ribbon(locks,ivory,[[-.064,1.635,-.184,.021],[-.083+s*.108,1.512,-.236,.02,.008],
        [-.125+s*.117,1.394,-.304,.022,.007],[-.12+s*.105,1.247,-.331,.004,.003]]);
    }
    oval(locks,gold,-.064,1.639,-.209,.036,.03,.026);
  } else {
    for(let i=0;i<12;i++) {
      const a=TAU*i/12;
      ribbon(head,i%3?hair2:hair,[[.029,1.751,0,.031,.024],
        [.079*sin(a),1.754,.08*cos(a),.036,.022],
        [.136*sin(a+.146),1.693,.141*cos(a+.146),.033,.019],
        [.174*sin(a+.32),1.64+.044*cos(i*13),.174*cos(a+.32),.001,.002]
      ],8,[sin(a),0,cos(a)]);
      if (i>1 && i<11) {
        ribbon(head,i%3?hair:hair2,[
          [.125*sin(a),1.699,.125*cos(a),.031,.023],
          [.151*sin(a),1.633,.153*cos(a),.038,.021],
          // Oak's sides are cropped above the ear lobe.
          [(oak?.166:.178)*sin(a+.205),(oak?1.585:1.524)+.037*sin(i*5),(oak?.174:.187)*cos(a+.205),.001,.001]
        ],7,[sin(a),0,cos(a)]);
      }
    }
  }

  // An asymmetric trail of light in the fringe, combed away from the eyes.
  if(hero){
    for(let j=-4;j<=4;j++) {
      const x=j*.024, side=j<0?-1:1, bend=rain?.032:kind==='oak'?-.067:.012;
      const tip=1.635-.019*cos(j*2.41)-.073*(Math.abs(j)/4)**5;
      ribbon(head,j%2?hair2:hair,[[x*.22+bend,1.757,.047,.013,.005],
        [x*.51+bend*.9,1.746,.094-2*x*x,.019,.008],
        [x*.69+bend*.73,1.718,.126-2*x*x,.023,.009],
        [x*.88+bend*.41,1.701,.15-3*x*x,.022,.008],
        [x,1.681,.163-3*x*x,.017,.007],
        [x-.014+side*.004,1.655,.165-3*x*x,.011,.005],
        [x-.022+side*.012,tip,.157-3*x*x,.0003,.001]],7);
      ribbon(head,hair3,[[x+.007,1.691,.171-3*x*x,.0001],
        [x+.002,1.677+.002*j,.174-3*x*x,.004],
        [x-.006,1.667,.173-3*x*x,.0001]],5);
    }
    if(rain||kind==='oak'){
      for(let i=0;i<5;i++){
        const a=i*TAU/5;
        const x=.128+.022*sin(a), y=1.645+.022*cos(a);
        ribbon(head,rain?(i%2?ivory:'#fbebd4'):brass,
          [[.128,1.645,.111,.005],[x,y,.118,.011,.006],
          [.128+.035*sin(a),1.645+.035*cos(a),.114,.001]],6);
      }
      oval(head,rain?gold:enamel,.128,1.645,.126,.012,.012,.008);
    }
    if(oak){
      // A short tail tied off-centre at the nape. It ends above the neckerchief.
      for(let j=0;j<5;j++){
        const a=TAU*j/5, x=-.018+.02*sin(a), z=.016*cos(a);
        ribbon(head,j%2?hair2:hair,[[-.012,1.612,-.118,.02,.016],[x,1.582,-.16+z,.026,.018],
          [x*1.3,1.54,-.19+z,.022,.015],[x*1.2-.01,1.5+.015*cos(a),-.215+z,.002,.002]],6,[sin(a),0,cos(a)]);
      }
      dress(head,red,[[1.574,.03,.028,-.157,-.016],[1.592,.031,.029,-.149,-.015]],8);
    }
  }
  const chooseCrown=lead?weave({band:bone(head,'FloralWreath',0,.147,0),
    dress,oval,ribbon,gold,ivory,vertexCount}):null;

  // Zhou's riveted heater shield. Bind the crest to the arm with the rim.
  if (kind==='zhou') {
    const anchor=limbs[1].hand;
    const shield=bone(anchor,'Shield',.075,-.03,.14);
    // The shared slot stays put. The knight's plate hangs from this mount at the grip bar.
    if(!guest)anchor.userData.mount=bone(shield,'ShieldMount',shieldCentre[0]-.075,shieldCentre[1]+.03,shieldCentre[2]-.14);
    const plate=(color,z,w,h)=>dress(shield,color,[
      [.83-h*.57,0,0,z,.333],[.83-h*.34,w*.33,.052,z,.333],
      [.83-h*.11,w*.48,.058,z,.333],[.83+h*.35,w*.5,.06,z,.333],
      [.83+h*.45,w*.37,.055,z,.333],[.83+h*.51,0,0,z,.333]
    ],12);
    if(guest?.trainee){
      plate('#532921',.15,.58,.79);
      plate('#da9056',.18,.52,.72);
      plate('#883532',.207,.44,.64);
      for(const y of [.72,.91])ribbon(shield,ivory,[[.19,y,.285,.017],[.333,y+.063,.285,.023],[.47,y,.285,.017]]);
    }else{
      plate('#472f35',.174,.82,1.14);
      plate(brass,.204,.79,1.11);
      plate('#21415a',.225,.69,1.01);
      for(const s of [-1,1]){
        ribbon(shield,gold,[[.333,.56,.29,.014],[.333+s*.2,.87,.29,.026],[.333,1.15,.29,.014]]);
        for(const y of [.8,1,1.2]) oval(shield,ivory,.333+s*.314,y,.255,.017,.017,.017);
      }
      oval(shield,'#e5a94a',.333,.87,.29,.094,.094,.05,12,8);
      oval(shield,'#9de9ea',.333,.87,.335,.048,.048,.022);
      // The crossguard left a pale gouge on the rolled brass rim.
      ribbon(shield,'#463a39',[[-.057,1.084,.29,.018],[.035,1.123,.314,.029],[.2,1.198,.317,.009]]);
      ribbon(shield,'#faf6df',[[-.057,1.097,.298,.009],[.035,1.14,.331,.013],[.2,1.207,.329,.004]]);
    }
    anchor.userData.shield=shield;
  }
  const metal=tailor(bones);
  if (sword) {
    const x=-.261, y=.807, z=.061;
    const grip=(color,rows,n=8)=>metal.ribbon(sword,color,rows.map(([d,w,h])=>[x,y,z+d,w,h??w]),n,[1,0,0]);
    // The right glove closes on the same 24 mm shaft as the shield hand.
    grip(sole,(rain||kind==='zhou')&&!guest?[[-.178,.017],[-.091,gripSpecs.radius],[.069,gripSpecs.radius],[.155,.019]]:[[-.178,.017],[.155,.019]]);
    for(let j=0;j<4;j++){
      const start=-.131+j*.017;
      grip(brass,[[start,.018],[start+.005,.02],[start+.009,.018]]);
    }
    grip(brass,[[-.213,.004],[-.184,.035],[-.156,.024],[-.144,.017]]);
    grip(gold,[[.079,.021],[.084,.037],[.116,.049],[.168,.036],[.193,.021]]);
    for(const s of [-1,1]) {
      metal.ribbon(sword,gold,[[x,y,.168,.042,.027],[x,y+s*.082,.162,.026,.019],
        [x,y+s*.138,.197,.015,.012],[x,y+s*.177,.251,.002,.001]],7,[1,0,0]);
      metal.oval(sword,'#0bbdb8',x+s*.043,y,.178,.012,.023,.026,8,4);
    }
    grip('#c3e3eb',[[.151,.041,.015],[.21,.059,.015],[.28,.046,.014],
      [.944,.037,.011],[1.177,.0006,.0005]],4);
    grip('#5684a9',[[.181,.026,.019],[.285,.025,.018],[.981,.008,.011],[1.079,.001,.007]],4);
    grip('#a4f5f4',[[.198,.007,.02],[.303,.008,.019],[.898,.005,.014]],4);
  }
  const newRain=rain&&!guest&&enabledRain();
  if(newRain)locks.position.set(-.083,-.012,-.098);
  // Residents with a pattern sheet get finger joints and their own hanging joints.
  const folk=enabledFolk()?folkRole(kind,guest):null;
  if(folk)rigFolk(folk,{bone,limbs,hips,chest});
  const controls=(kind==='zhou'&&!guest)||newRain||folk?articulate(limbs,bone,false,newRain):null;
  const fingers=newRain?(args={})=>{
    look?.carry?.(!!args.weapon);
    controls({...args,shield:false});
  }:controls;
  root.updateMatrixWorld(true);
  const skeleton = new T.Skeleton(bones);
  const body = finish(skeleton,false);
  root.add(body);
  const blade=sword?metal.finish(skeleton,true):null;
  if (blade) root.add(blade);
  const heightScale = guest?.height??(shuo?.91:hemo?.887:porter?1.065:rain?.96:1);
  // 1.537 m neck pivot, 0.293 m jaw to crown in the pattern, ~7.35 heads.
  head.scale.setScalar(hero?.8:.837);
  root.scale.set(heightScale*(shuo?1.09:1),heightScale,heightScale);

  const suit=lead&&!guest?wearSwordsman({root,body,blade,sword,head,chest,spine,hips,limbs,eyes,wink,mouth,pupils}):null;

  // The arm drives the sword, including anticipation, contact and recovery.
  // All animation lives below the root so physics never gains a second writer.
  const q = new T.Quaternion(), target = new T.Euler(0,0,0,'YXZ');
  const soleCenter = new T.Vector3(), normal = new T.Vector3();
  // Work in character space, before any parent translation or scale. Project
  // the elliptical sole onto the floor to prevent a crouch lifting both feet.
  function soleHeight(foot) {
    soleCenter.set(0,-.101,.046);
    q.identity();
    for (let b=foot;b!==root;b=b.parent) {
      soleCenter.applyQuaternion(b.quaternion).add(b.position);
      q.premultiply(b.quaternion);
    }
    normal.set(0,1,0).applyQuaternion(q.invert());
    return soleCenter.y-Math.hypot(.07*normal.x,.14*normal.z);
  }
  // Two-bone leg solve in root space. The planted ankle moves backwards by
  // exactly the distance the player moves forwards, including on a diagonal.
  // During a turn or a stop, ease the pelvis and coat back over the heels.
  const previous=v(0,0,0), targetFoot=v(0,0,0), pole=v(0,0,0), joint=v(0,0,0);
  const upper=new T.Quaternion(), lower=new T.Quaternion();
  const stepLength=1.08, support=.141;
  const legA=Math.hypot(.409,.015),legB=Math.hypot(.388,.015);
  const axisA=v(0,-.409,.015).normalize(),axisB=v(0,-.388,-.015).normalize();
  let contact=0,brake=0,yaw=0,lean=0;
  function plant({s,thigh,knee,foot}, amount) {
    const phase=(gait/TAU+(s<0?.5:0))%1-.5;
    let forward=-2*stepLength*phase, lift=0, pitch=0;
    if(Math.abs(phase)>support){
      const u=((phase<0?1+phase:phase)-support)/(1-2*support);
      forward=-2*support*stepLength*cos(PI*u)-.047*sin(TAU*u);
      lift=sin(PI*u)**2*(.087+.163*movement)*(1.39-.87*u);
      pitch=sin(PI*u)**2*(1.14-1.53*u);
    }
    joint.copy(thigh.position).applyQuaternion(hips.quaternion).add(hips.position);
    targetFoot.set(.115*s,.103+lift,forward).sub(joint);
    const reach=Math.min(legA+legB-.001,targetFoot.length());
    targetFoot.normalize();
    const along=(legA*legA-legB*legB+reach*reach)/(2*reach);
    pole.set(.116*s,0,1);
    pole.addScaledVector(targetFoot,-pole.dot(targetFoot)).normalize();
    joint.copy(targetFoot).multiplyScalar(along)
      .addScaledVector(pole,Math.sqrt(Math.max(0,legA*legA-along*along)));
    targetFoot.multiplyScalar(reach).sub(joint).normalize();
    upper.setFromUnitVectors(axisA,joint.normalize());
    lower.setFromUnitVectors(axisB,targetFoot);
    q.copy(hips.quaternion).invert().multiply(upper);
    thigh.quaternion.slerp(q,amount);
    knee.quaternion.slerp(q.copy(upper).invert().multiply(lower),amount);
    upper.setFromEuler(target.set(pitch,.071*s,0));
    foot.quaternion.slerp(q.copy(lower).invert().multiply(upper),amount);
  }
  const offset=new T.Vector3(shieldCentre[0]-.075,shieldCentre[1]+.03,shieldCentre[2]-.14);
  const mount=limbs[1].hand.userData.mount;
  mount?.scale.setScalar(.78);
  const social=hero?gestures({limbs,chest,head,kind}):null;
  const look=newRain?styleRain({root,head,eyes,mouth,body}):kind==='zhou'&&!guest?styleZhou({root,head,eyes,mouth,body}):
    folk?styleFolk({root,head,eyes,mouth,body,role:folk}):null;
  let gait=0, movement=0, wave=0, parry=0;
  // Attention. The root stays with its single writer: a turn commanded there
  // is replayed below it as eyes, head, chest, then hips. `turn` is the hips
  // yaw still owed, `home` the last heading set while the player was away.
  const crowd=!!guest&&!hero, crownBand=lead?head.getObjectByName('FloralWreath'):null;
  const swivel=new T.Quaternion(), upright=v(0,1,0), spot=v(0,0,0);
  let since=0, heading=NaN, home=0, turn=0, chase=0, away=9, stare=0, heed=0, mind=0, lookC=0, lookH=0, lookE=0, lookN=0;
  let seen=frame, live=false, kept=null;
  function attend(dt,talk,engaged,rest) {
    const yawNow=root.rotation.y;
    let dist=Infinity, bearing=0;
    if(!lead&&focus&&focus.visible&&focus.parent&&root.parent){
      const a=focus.matrixWorld.elements, b=root.matrixWorld.elements;
      dist=Math.hypot(a[12]-b[12],a[14]-b[14]);
      bearing=Math.atan2(a[12]-b[12],a[14]-b[14]);
    }
    // game.js turns a resident inside 3.8 m and during a reply (4.6 m).
    // Between 3.9 m and 4.9 m the body keeps what it last chose.
    const near=dist<4.9;
    if(yawNow!==heading&&!(near&&heading===heading))home=yawNow;
    const cut=!dt||heading!==heading||spot.distanceToSquared(root.position)>1;
    if(!cut&&engaged&&(!lead||talk)){turn=wrap(turn-(yawNow-heading));chase=wrap(chase-(yawNow-heading))}
    heading=yawNow;spot.copy(root.position);
    if(dist<3.9||talk)away=0;
    else if(!near)away+=dt;
    if(cut||!engaged){
      // A cut or a pause owes nothing to the last look. A walk, a drawn
      // sword or a guard sheds it within a few frames.
      const keep=cut?0:Math.exp(-dt*16);
      turn*=keep;chase*=keep;lookC*=keep;lookH*=keep;lookN*=keep;lookE*=keep;heed*=keep;mind=0;
      return turn*rest;
    }
    const ease=k=>1-Math.exp(-dt*k);
    const want=lead||away<.7?0:wrap(home-yawNow);
    chase+=wrap(want-chase)*ease(5.5);
    turn+=wrap(chase-turn)*ease(4.2);
    // Follow with the eyes inside a cone, let go behind the shoulder.
    const side=wrap(bearing-yawNow-turn);
    // Someone who lingers out of reach is watched for a few seconds, then let
    // go until they step closer or leave.
    if(dist<3.9||talk||dist>6.6)stare=0;else if(mind)stare+=dt;
    mind=dist<(mind?6.6:5.7)&&Math.abs(side)<(mind?1.95:1.5)&&stare<3.5?1:0;
    const aim=mind?side:0;
    heed+=(mind-heed)*ease(6);
    lookC+=(T.MathUtils.clamp(aim*.24,-.24,.24)-lookC)*ease(4.5);
    lookN+=(T.MathUtils.clamp(aim-lookC,-.8,.8)-lookN)*ease(11);
    lookH+=(lookN-lookH)*ease(9);
    lookE+=(T.MathUtils.clamp(aim-lookC-lookH,-.4,.4)-lookE)*ease(22);
    return turn*rest;
  }
  function update(t,dt,state={}) {
    const {speed=0,attack=0,heavy=false,dodge=0,guard=false,hit=0,talk=false}=state;
    if(hero){
      const stowed=!!state.sheathed && !attack && !guard;
      blade.visible=!stowed;
      if(hilt)hilt.scale.setScalar(stowed?1:.00001);
    }
    // Two writers in one frame (homecoming.stage, then a reply from game.js):
    // the later one decides, from the state the frame began with. Without it
    // the first resets `since` and cancels the turn every frame. `live` stays
    // false where no player rig ticks, so nothing is rolled back there.
    if(lead)frame++;
    const again=live&&frame===seen;
    live=frame!==seen;seen=frame;
    if(again)[wave,since,heading,home,turn,chase,away,stare,heed,mind,lookC,lookH,lookE,lookN]=kept;
    else kept=[wave,since,heading,home,turn,chase,away,stare,heed,mind,lookC,lookH,lookE,lookN];
    movement=mix(movement,speed,1-Math.exp(-dt*17));
    // A paused frame shows the state it asked for: no arm frozen mid-wave
    // behind a dialogue.
    wave=!dt?(talk?1:0):mix(wave,talk?1:0,1-Math.exp(-dt*10));
    since=talk?(dt?since+dt:.5):0;
    if(lead&&root.visible&&root.parent)focus=root;
    parry=mix(parry,guard?1:0,1-Math.exp(-dt*25));
    const clock=t+phase;
    t=t*pace+phase;
    if(lead){
      const travel=Math.hypot(root.position.x-previous.x,root.position.z-previous.z);
      const moving=dt>0&&speed>.001&&travel<2;
      if(moving) gait+=travel*PI/stepLength;
      previous.copy(root.position);
      const rotation=root.rotation.y-yaw;
      lean=mix(lean,moving?sin(rotation):0,1-Math.exp(-dt*14));
      yaw=root.rotation.y;
      contact=mix(contact,moving?1:0,1-Math.exp(-dt*(moving?31:17)));
      brake=mix(brake,!moving?movement:0,1-Math.exp(-dt*15));
    }else gait+=dt*(guest?4.47:7.2+movement*4.3);
    const breath=sin(t*3.2);
    const busy=Math.min(1,4*Math.max(parry,sin(PI*attack),sin(PI*dodge)));
    const walk=movement*(1-parry*.6)*(1-sin(PI*attack)*.8)*(1-sin(PI*dodge)*.8);
    const stride=sin(gait)*walk;
    const rest=(1-movement)*(1-parry)*(1-hit)*(1-sin(PI*dodge))*(1-sin(PI*attack));
    const plated=!!look&&root.userData.zhou==='knight';
    const travelling=!!look&&root.userData.rain==='laurel';
    const quiet=state.sheathed?rest:0;
    const twist=crowd?0:attend(dt,talk,!!state.sheathed&&speed<.05&&!attack&&!guard&&!dodge,rest);
    const sway=shift*rest*sin(t*shiftRate);
    const crowned=!!crownBand&&crownBand.scale.x>.5;
    const dip=sin(PI*dodge);
    const wind=smooth(attack,0,.23)-smooth(attack,.24,.48);
    const strike=smooth(attack,.255,.54)-smooth(attack,.56,.95);
    const lunge=sin(PI*smooth(attack,.205,.833));
    hips.position.y=.903;
    hips.position.x=sway;
    hips.rotation.set(.023*walk+.1*dip,.088*stride-.147*wind+.105*strike+twist,-.024*stride-1.2*sway);
    spine.rotation.set(.035+.139*walk+.59*dip+.199*lunge-.31*hit+.016*breath,
      -.07*stride-.256*wind+.29*strike,.11*hit-.085*dip+1.2*sway);
    chest.rotation.set(.023*breath,-.165*stride-.31*wind+.33*strike,.018*stride+(porter? .076:0));
    if (hero) chest.rotation.y+=rest*.157;
    // The wreath sits still: a crowned nod is slower and a third as deep.
    const nod=rest*wave*(crowned?.026*sin(t*3.5):.077*sin(t*7));
    head.rotation.set(-.083*walk+.11*hit-.032*breath+nod,.131*stride+.071*sin(t*1.1)+.48*wind-.59*strike,
      rest*wave*.074*sin(t*2.4));
    if(tail)tail.rotation.set(.043*cos(t*2.4)+.14*walk,.072*sin(t*2.58)-.18*stride,.055*sin(t*1.59)+.092*stride);
    if(locks) {
      locks.rotation.set(.088+.14*walk+.073*cos(t*3.2)+.23*strike,
        .11*sin(t*2.41)-.2*stride,.081*sin(t*1.73)+.115*stride-.14*strike);
    }
    // A brief look to a companion or stall, never during a sword swing.
    const glance=smooth(sin(t*.97),.45,.95)*rest*(1-heed);
    head.rotation.y+=glance*(rain?.34:kind==='zhou'?-.39:guest?.32:-.13);
    head.rotation.z+=(rain?.118:.053)*glance;
    chest.rotation.z+=.021*rest*sin(t*1.61);
    if(!crowd){
      chest.rotation.y+=lookC*rest;
      neck.rotation.y=.35*lookH*rest;
      head.rotation.y+=.65*lookH*rest;
      head.rotation.z-=.07*lookH*rest;
    }
    const faceWeights=expression.update(clock,{talk,hit,wave,look:lookE*rest/.4,busy});
    look?.refresh(faceWeights);
    if(hero){
      const settle=rest*sin(1.64*t);
      chest.rotation.y+=.043*settle;
      head.rotation.z+=.033*settle;
      head.rotation.x+=.038*rest*sin(t*2.86);
    }
    apron.rotation.x=(guest?.045:.18)*walk;
    if(guest)apron.rotation.z=.052*stride;
    cape.rotation.x=-.12*walk-.05*wind-.05*breath;
    cape.rotation.y=.06*sin(t*3)-.075*stride;
    scarf.rotation.x=.22+.12*cos(t*3.5)+.67*walk+.33*lunge;
    scarf.rotation.y=-.182+.34*sin(t*2.7)+.13*cos(t*6)-.32*strike;
    tassel.rotation.y=.48*sin(t*2.72-.8)+.39*lunge;
    tassel.rotation.x=.24*sin(t*4.2-1.4)+.08*cos(t*8);
    tassel.rotation.z=.08*cos(t*3.1-1);

    const planted=contact*(1-sin(PI*attack))*(1-dip)*(1-parry);
    if(lead) {
      // Centre of mass passes over the supporting foot before the next lift.
      hips.position.x=-.023*cos(gait)*planted;
      // Reach the end of a full step without clipping the last centimetre
      // of the ankle's horizontal travel when the knee straightens.
      hips.position.y-=planted*(.069-.043*cos(2*gait))+.058*brake;
      spine.rotation.x+=.17*brake;
      chest.rotation.z-=.25*lean;
      head.rotation.y+=.32*lean;
      sheath.rotation.x=.22*walk+.17*lunge;
      for(const {s,panel} of limbs){
        panel.rotation.set(.032+.13*walk+(s>0?.125:.218)*walk*(1+s*stride)+.11*lunge+.031*sin(t*3.4+s),
          .072*sin(t*3.2+s)+.113*stride,.035*s+.08*stride);
      }
    }
    for(const limb of limbs) {
      const {s,thigh,knee,foot,arm,elbow,hand}=limb;
      // Move the shoulder with its sockets. Keep the common bind transform
      // intact for fallback meshes and the independently rigged ball gowns.
      if(look){
        limb.shoulder.position.x=s*(.107-(plated?.048:travelling?.029:0));
        limb.shoulder.position.y=.132+(travelling?.031:0);
      }
      const phase=gait+(s===1?PI:0);
      const reach=s<0 ? lunge : .4*parry;
      const back=s>0 ? lunge : .3*parry;
      const kneeFlex=(.32+.73*Math.max(0,cos(phase)))*walk;
      thigh.rotation.set(
        -.066-.594*stride*s-kneeFlex*.51-.67*reach+.22*back-.64*dip-.26*parry,
        s*.053,s*(.069+.15*parry+.115*lunge+.19*dip+(plated?.016:travelling?-.022:0)*rest)+1.2*sway-sway/.797);
      knee.rotation.set(.134+kneeFlex+.71*reach+.13*back+1.23*dip+.45*parry,0,0);
      foot.rotation.x=-(thigh.rotation.x+knee.rotation.x)*(.97-.36*walk)+.12*back;
      foot.rotation.z=-thigh.rotation.z*.9;
      foot.rotation.y=s*(.129+(plated?.137:travelling?-.066:0)*rest);
      if(planted>.0001)plant(limb,planted);
      const right=s===-1;
      arm.rotation.set(.086+s*.52*stride+.02*breath-.21*parry,
        s*.097,s*(.127+.053*walk+.02*breath+.18*dip));
      elbow.rotation.x=-.21-.52*walk-.18*dip;
      hand.rotation.set(0,0,0);
      elbow.rotation.y=0;
      if(root.userData.rain)elbow.rotation.z=0;
      if(hero) {
        arm.rotation.z+=rest*(right?-.097:-.077);
        if(!right) elbow.rotation.x-=rest*(.31+.056*breath);
        if(plated||travelling){
          arm.rotation.z+=s*quiet*(plated?(right?-.166:.005):(right?-.157:.041));
          arm.rotation.x+=quiet*(plated?(right?.145:.063):(right?.186:-.064));
          if(!right)elbow.rotation.x+=quiet*.28;
        }
        // The shield is a child of the wrist. Flexing it inward pulls the
        // plate through the glove even though its heading is compensated.
        if(!right&&kind==='zhou'){
          const tilt=state.meeting ? .36*parry : 0;
          hand.rotation.x=(.16*rest+tilt)*(1-(state.pack||0));
        }
      } else if(guest){
        if(right){
          arm.rotation.x-=.56*wave;
          arm.rotation.z-=.57*wave;
          elbow.rotation.x-=wave*(1.47+.15*cos(t*4.3));
          hand.rotation.z=.45*wave*sin(t*7.7);
        }
        continue;
      } else {
        // Shuo counts with her right hand. Hemo demonstrates her patched
        // left glove. Baicen raises his left arm to spare his sore shoulder.
        const lead=shuo?right:!right;
        const gesture=wave*(lead?1:.19);
        const lift=hemo?.72:shuo?1.14:.28;
        // Under the half shawl the upper arm stays below the hem and the
        // forearm carries the hand up in front of it.
        const draped=shawl&&shawl.scale.x>.5?1:0;
        arm.rotation.x-=gesture*mix(porter?.56:.71,.34,draped);
        arm.rotation.z+=s*gesture*mix(porter?.46:.683,.2,draped);
        elbow.rotation.x-=gesture*(mix(1.59,2.02,draped)+.24*cos(t*6))+(1-gesture)*lift;
        // Shuo's right hand rests beside the loan book, not through the fingers that hold it.
        // Swing the book away from the hip as the stride lengthens.
        elbow.rotation.y-=s*(1-gesture)*(porter?.31:shuo?(right?.7:.81-.5*walk):.69);
        // Work habits at rest: Hemo's patched hand sorts blossom at her apron and
        // Baicen lifts the lantern now and then to check the flame.
        if(hemo&&!right)elbow.rotation.y+=(1-gesture)*.13*sin(t*2.1);
        if(porter&&!guest&&right){
          // Keep the lantern cap off the coat and swing clear of the forward knee.
          arm.rotation.z-=.06;
          elbow.rotation.y-=.31*(1-gesture)*walk;
          elbow.rotation.x-=(1-gesture)*.26*Math.max(0,sin(t*.8))**6;
        }
        hand.rotation.z=s*gesture*.4*sin(t*8.3);
        continue;
      }
      if(right) {
        arm.rotation.x+=-.17-(heavy?1.73:.448)*wind-1.11*strike-.51*parry;
        arm.rotation.z+=-(heavy?.46:.89)*wind+.205*strike+.17*parry;
        arm.rotation.y+=-.24*wind+.221*strike+.13*parry;
        elbow.rotation.x+=-.31*wind-.2*strike-.75*parry;
      } else {
        // At the gate Zhou braces at his side while speaking. Leave the
        // sword cue, combat guard and the shield attachment unchanged.
        const greeting=kind==='zhou'&&state.meeting;
        const brace=greeting ? .18*parry : parry;
        arm.rotation.x+=-.53*wind+.52*strike-.43*brace;
        arm.rotation.y-=brace*.61;
        arm.rotation.z+=s*(.23*lunge+.49*strike+.11*brace);
        arm.rotation.z-=.41*brace;
        elbow.rotation.x-=1.05*brace;
        if(greeting)arm.rotation.z+=.24*parry;
      }
    }
    if(hero&&wave>.001&&rest>.001&&state.sheathed) social.greet(limbs[0],t,rest*wave,since,crowned);
    const weight=wave*rest;
    if(look&&root.userData.zhou==='knight'){
      look.carry(true);
      const greet=state.sheathed?weight:0;
      fingers({time:t,open:greet,grip:blade.visible?1:.15*walk+.51*quiet*(1-greet),weapon:blade.visible});
      // Present the palm to the person being greeted.
      limbs[0].hand.rotation.y=1.22*greet+.87*quiet*(1-greet);
      // Let the gauntlet clear the cup on the armoured greeting.
      limbs[0].arm.rotation.z-=.38*greet;
      limbs[0].arm.rotation.x+=.22*greet;
      limbs[0].elbow.rotation.x-=.045*greet;
    }
    if(root.userData.rain==='laurel'){
      const reach=state.sheathed?weight:0;
      const easeOut=rest*(1-reach);
      limbs[0].arm.rotation.z-=.10*(easeOut-quiet*(1-reach));
      limbs[1].arm.rotation.z+=.14*(rest-quiet);
      fingers({time:t,left:{open:.48+.12*walk-.05*quiet,grip:0},right:{open:Math.max(.48*rest-.05*quiet,reach),grip:blade.visible?.81:.08*walk},weapon:blade.visible});
      // Turn the resting palms out from the skirt, retaining the original
      // raised hand, drawn blade and formal dance trajectories.
      const relax=quiet*(1-reach);
      limbs[0].arm.rotation.z+=0.09*relax;
      limbs[1].arm.rotation.z-=0.09*relax;
      limbs[0].elbow.rotation.z=-0.217*relax;
      limbs[1].elbow.rotation.z=0.217*relax;
      limbs[0].hand.rotation.y=1.15*reach+0.92*relax;
      limbs[1].hand.rotation.y=-quiet;
      limbs[0].hand.rotation.z-=0.203*relax;
      limbs[1].hand.rotation.z+=0.192*quiet;
      head.rotation.z+=.048*quiet*(1-reach);
      head.rotation.x-=0.131*quiet*(1-reach);
      limbs[0].arm.rotation.z-=.27*reach;
      limbs[0].arm.rotation.x+=.18*reach;
    }
    if(folk)look?.hands?.({fingers:controls,t,gesture:weight,walk,rest,state,limbs});
    const lowest=Math.min(soleHeight(limbs[0].foot),soleHeight(limbs[1].foot));
    hips.position.y+=.002-lowest+(lead?0:.03*walk*stride*stride);
    if(kind==='zhou'){
      const hand=limbs[1].hand;
      hand.userData.shield.scale.setScalar(1);
      q.identity();
      for(let b=hand;b!==root;b=b.parent)q.premultiply(b.quaternion);
      // The plate keeps its heading on the body while the hips finish a turn.
      hand.userData.shield.quaternion.setFromEuler(target.set(.08,-.28*parry+1.34*(state.pack||0),-.08*walk-.14*(state.pack||0)))
        .premultiply(swivel.setFromAxisAngle(upright,twist)).premultiply(q.invert());
      // Keep the bar centred when bracing or packing the shield: the mount
      // swivels about the grip, whatever the slot above it is doing.
      mount?.position.copy(offset).applyQuaternion(q.copy(hand.userData.shield.quaternion).invert());
    }
    if (sword) {
      // Align the wrist to a root-space swing arc, independent of locomotion
      // and torso twist. Both attacks pass the reticle at 42% of the clip.
      const swing=smooth(attack,.282,.548);
      const across=smooth(attack,0,.21)-smooth(attack,.583,.983);
      const restYaw=-1.96-.44*walk+.38*dip+2.94*parry;
      const restPitch=.616-.235*walk-.453*dip-1.51*parry;
      const yaw=heavy ? mix(-.88,.745,swing) : mix(-1.66,1.408,swing);
      const pitch=heavy ? mix(-1.21,.671,swing) : mix(-.425,.317,swing);
      target.set(mix(restPitch,pitch,across),mix(restYaw,yaw,across),
        .135-.37*parry+across*(heavy?.07:1.19));
      q.identity();
      for(let b=sword.parent;b!==root;b=b.parent) q.premultiply(b.quaternion);
      sword.quaternion.setFromEuler(target).premultiply(q.invert());
      // Keep the blade arc under the native controller. Rotate the grip hand
      // to the hilt axis, then cancel that wrist rotation on the socket.
      if(newRain||(kind==='zhou'&&!guest)){
        sword.position.set(-.003,-.061,.026);
        if((root.userData.rain==='laurel'||root.userData.zhou==='knight') && blade.visible){
          const dir=normal.set(0,0,1).applyQuaternion(sword.quaternion);
          const twist=q.setFromUnitVectors(soleCenter.set(0,0,1),dir);
          sword.parent.quaternion.multiply(twist);
          sword.quaternion.premultiply(twist.invert());
          sword.position.set(-gripSpecs.x,gripSpecs.y,0);
        }
      }
    }
    look?.sweep?.(limbs[0].arm.rotation.x);
    suit?.update(clock,dt,gait,walk,state,wave,faceWeights,lunge,parry,dip);
  }
  // Gear collapses at its own attachment in bind space. This does not
  // spawn another draw call or change bounds and quest state owns the flags.
  function equip({cuffs:laurel,shawl:half,crown}={}) {
    suit?.equip(laurel,crown);
    if(crown!==undefined)chooseCrown?.(crown,body.geometry.attributes.color);
    if(laurel!==undefined) for(const b of cuffs) b.scale.setScalar(laurel?1:.00001);
    if(half!==undefined && shawl) shawl.scale.setScalar(half?1:.00001);
  }
  equip({cuffs:false,shawl:false,crown:''});
  function dispose() {
    suit?.dispose();
    look?.dispose();
    for (const mesh of [body,blade]) if(mesh) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    skeleton.dispose();
    root.removeFromParent();
  }
  update(0,0);
  function pose(p,frame) {
    if(blade)blade.visible=false;
    limbs[1].hand.userData.shield?.scale.setScalar(.00001);
    limbs[1].hand.rotation.x=0;
    social?.pose(p,frame);
    suit?.pose();
    if(look&&(root.userData.zhou==='knight'||root.userData.rain==='laurel')){
      look.carry?.(false);
      const rising=smooth(frame.since,.0,.37),left=frame.slot==='right';
      const pose=p.id;
      const raised=pose==='wave'||pose==='salute';
      const main={open:(raised?1:pose==='heart'?.6:0)*rising,grip:pose==='cheer'?rising:0};
      const other={open:(pose==='heart'?.68:.13)*rising,grip:pose==='cheer'?.72*rising:0};
      if(pose==='wave'){
        const limb=limbs[left?1:0];
        limb.hand.rotation.y=-limb.s*rising*1.22;
        limb.arm.rotation.z+=limb.s*.38*rising;
        limb.arm.rotation.x+=.22*rising;
        limb.elbow.rotation.x-=.045*rising;
      }
      fingers({time:frame.time,shield:false,left:left?main:other,right:left?other:main});
    }
  }
  return {root,equip,update,blade,base,tip,dispose,pose,fingers,face:suit?(...args)=>suit.face(expression.face(...args)):look?((...args)=>look.refresh(expression.face(...args))):expression.face};
}
