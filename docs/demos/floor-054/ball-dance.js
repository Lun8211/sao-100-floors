// ai_assisted: true · human_reviewed: true · MIT
import {articulate} from './knight-hands.js';
import {createGuestHead} from './ball-hero.js';
import {styleRain,enabledRain} from './rain.js';
import {styleZhou} from './zhou.js';
// Floor 054. Formal wear for the three local player roles from actors.js.
// Metres, +Z forward. The ballroom uses the same named joints and sockets,
// with separate cloth bones for a waltz rather than the game's attack poses.
import * as THREE from 'three';
import {createExpression} from '../../shared/avatar/expression.js';

const {sin, cos, PI, hypot, max, min, abs} = Math;
const turn = 2 * PI;
const {lerp, smoothstep: ease, clamp} = THREE.MathUtils;
const point = (x, y, z) => new THREE.Vector3(x, y, z);
const gold = '#ffc36a', light = '#fff4d5', ink = '#2a1928', sea = '#4de5d2';
const palette = {
  rain: ['#26ad9c', '#124b67', '#b75d41', '#f6ab68', '#ffdaba', '#218577'],
  boat: ['#a02c35', '#28213c', '#402037', '#8a5150', '#bf714b', '#ac6127'],
  squire: ['#efb642','#214375','#633027','#cd7d43','#f4c091','#7a4523'],
  guest: ['#4763b1', '#202244', '#33304a', '#73546a', '#f5caba', '#39748b'],
};

// Sew successive sections into one indexed skin. Rows are measured from
// the floor at bind time so a cuff can match both a sleeve and its piping.
function pattern(bones,compact) {
  const vertices = [], color = [], weights = [], indices = [], joints = [];
  const dye = new THREE.Color();
  function section(n, rows, sample) {
    // Preserve a silhouette for small detail while reducing secondary rings.
    if(compact) n=n>=40?Math.round(n*2/3):Math.max(4,Math.round(n*.77));
    const base = vertices.length / 3;
    for (let j = 0; j < rows; ++j) for (let i = 0; i < n; ++i) {
      const {p, shade, tone, bind} = sample(turn * i / n, j, i);
      const [b, c, w] = Array.isArray(bind) ? bind : [bind, bind, 0];
      joints.push(b.index, c.index, 0, 0);
      weights.push(1-w, w, 0, 0);
      vertices.push(p.x, p.y, p.z);
      dye.set(tone).multiplyScalar(shade);
      color.push(dye.r, dye.g, dye.b);
      if (j > 0) {
        const a = base + (j-1)*n + i, b = base + (j-1)*n + (i+1)%n;
        indices.push(a, b, a+n, b, b+n, a+n);
      }
    }
  }
  function cloth(anchor, tint, rows, n = 16, adjust) {
    section(n, rows.length, (a,j,i) => {
      const [y,w,d,z=0,x=0,bind=anchor] = rows[j];
      const p = point(x + w*sin(a), y, z + d*cos(a));
      const shade = adjust?.(p,a,j,i) ?? 1;
      return {p, shade, tone:p.tone ?? tint, bind:p.bind ?? bind};
    });
  }
  function gem(anchor,tint,x,y,z,w,h=w,d=w,n=8,m=4) {
    const rows = [];
    for (let i=0; i<=m; ++i) {
      const a = PI*(i/m-.5);
      rows.push([y+h*sin(a), w*cos(a), d*cos(a), z, x]);
    }
    cloth(anchor,tint,rows,n);
  }
  // Follow the seam with a moving frame. The final two numbers on each
  // sample give the half-width across and the thickness above the garment.
  function trim(anchor, tint, path, n=6, normal=[0,0,1]) {
    const axis = point(...normal);
    // Round the longer locks and braids without smoothing hard-edged seams.
    if (anchor.name==='Ponytail' || (anchor.name==='Head' && path.length>=4 && path[0][1]>1.64)) {
      const original=path;
      const curve=new THREE.CatmullRomCurve3(original.map(([x,y,z])=>point(x,y,z)));
      path=[];
      for (let i=0; i<original.length-1; ++i) {
        const [,,,w,d=w]=original[i], [,,,w2,d2=w2]=original[i+1];
        const mid=curve.getPoint((i+.5)/(original.length-1));
        path.push(original[i],[mid.x,mid.y,mid.z,(w+w2)/2,(d+d2)/2]);
      }
      path.push(original.at(-1));
    }
    const pts = path.map(([x,y,z]) => point(x,y,z));
    for (let j=0; j<pts.length; ++j) {
      const t = pts[min(pts.length-1,j+1)].clone().sub(pts[max(j-1,0)]).normalize();
      const u = axis.clone().cross(t);
      if (u.lengthSq()<.00001) u.crossVectors(point(1,0,0),t);
      pts[j].u = u.normalize();
      pts[j].v = t.cross(u);
      axis.copy(pts[j].v);
    }
    section(n,pts.length,(a,j) => {
      const [,,,w,d=w] = path[j], center=pts[j];
      const p = center.clone().addScaledVector(center.u,w*sin(a)).addScaledVector(center.v,d*cos(a));
      return {p, tone:tint, shade:.84+.16*cos(a), bind:anchor};
    });
  }
  function finish(root) {
    const geometry = new THREE.BufferGeometry();
    for (const [name,data] of [['position',vertices],['color',color],['skinWeight',weights]]) {
      geometry.setAttribute(name,new THREE.Float32BufferAttribute(data,name==='skinWeight' ? 4 : 3));
    }
    geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(joints,4));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({
      side:THREE.DoubleSide, vertexColors:true, roughness:.66, metalness:.035,
    });
    // Lining stays cool in shade. Warm edges pick up the light from the
    // balcony even on short flyaway hairs, without a screen-space outline.
    material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 gaze=normalize(vViewPosition);
        float velvet=pow(clamp(1.0-abs(dot(gaze,normal)),0.0,1.0),3.0);
        float crescent=smoothstep(-.54,.84,normal.y+.44*normal.x);
        outgoingLight+=mix(vec3(.073,.061,.107),vec3(.46,.27,.104),crescent)*velvet;
        #include <opaque_fragment>
      `);
    };
    material.customProgramCacheKey=()=>'054-formalwear';
    root.updateMatrixWorld(true);
    const mesh = new THREE.SkinnedMesh(geometry,material);
    mesh.bind(new THREE.Skeleton(bones),new THREE.Matrix4());
    mesh.boundingSphere = new THREE.Sphere(point(0,1,0),1.38);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  }
  return {cloth,gem,trim,finish};
}

// Six visiting households, each with a shared sash and jewel, individual
// hair, skin and evening dress. These roles only live inside this room.
const households=[
  // gown, jacket, lining, jewel, scales, swept up hair and short hair
  ['#824ac6','#42287e','#241d57','#f8d08f',.978,1.034,
   ['#f1c381','#fff0bf','#eeb297'],['#241c38','#594670','#9c5f47']],
  ['#f48669','#255d96','#43204a','#93d5fc',.92,1.013,
   ['#422737','#995251','#bc7e53'],['#edd6b4','#fff9d6','#f2cba0']],
  ['#455ec8','#71849e','#1b294b','#95e8ff',.956,.989,
   ['#dfded6','#fff4c5','#f8cfb6'],['#74261d','#c0753e','#b87553']],
  ['#ffbd65','#657947','#503240','#f8aa60',.992,1.024,
   ['#3c2530','#81413c','#f0be9e'],['#382322','#945842','#78432e']],
  ['#b82d61','#79394c','#4c2456','#ffc5b6',.952,1.056,
   ['#ab6252','#efb672','#dfa883'],['#4f5358','#bdc5d4','#e5b797']],
  ['#6bc8dd','#355462','#183755','#9be4fb',.975,.966,
   ['#362453','#9b629e','#854d35'],['#a87953','#fec68e','#f3ceba']],
];
function wardrobe(index,dress) {
  const [gown,jacket,lining,jewel,small,tall,long,short]=households[index];
  const coat=dress ? gown : jacket;
  return {index,colors:[coat,lining,...(dress ? long : short),jewel],jewel,
    scale:dress ? small : tall, piping:index===2||index===5?'#e6eefc':gold,
    scarf:index%2 ? gown : jewel};
}

// Custom silhouettes need to read from behind as well as across the floor.
// The same joints carry hair ribbons, braids and the plumes on formal caps.
function accessories(actor,kit) {
  const {head,chest,locks,rain,style,colors}=actor;
  const {cloth,trim,gem}=kit;
  const {index,jewel,scarf,piping}=style;
  const [silk,dark,hair,glint]=colors;
  const puff=(x,y,z,r)=>gem(head,hair,x,y,z,r,r*.87,r,12,6);
  const spray=(s,x,y,z)=>{
    for(let j=0;j<3;j++){
      const n=j-1;
      trim(head,j===1?piping:scarf,[[x,y,z,.01],[x+s*.057,y+.061,z-.034,.024,.01],
        [x+s*.092,y+.104+.036*n,z-.083+.032*n,.017,.01],
        [x+s*.101,y+.113+.061*n,z-.121+.046*n,.001]],6,[0,0,1]);
    }
    gem(head,jewel,x,y,z,.029,.036,.022,6,3);
  };
  const braid=(s)=>{
    // A loose lock fixed to the ponytail bone sways on each step.
    for(let j=0;j<9;j++) {
      const f=j/8, r=.039-.016*f;
      gem(locks,j%3===0 ? glint : hair,s*(.095+.015*sin(j*2.7)),1.555-.039*j,-.119-.066*f,r,r*1.45,r,8,4);
    }
    gem(locks,scarf,s*.095,1.219,-.185,.035,.013,.033);
    gem(locks,hair,s*.095,1.18,-.185,.033,.048,.031);
  };
  if(rain){
    if(index===0 || index===5){
      puff(0,1.746,-.081,.11);
      gem(head,piping,0,1.713,-.104,.116,.013,.11,16,4);
      for(let i=-3;i<=3;i++){
        const a=i*.28,y=1.68+.044*cos(a*5);
        trim(head,piping,[[.157*sin(a),1.683,.153*cos(a),.006],
          [.16*sin(a),y+.05,.151*cos(a),.012],[.16*sin(a),y+.078,.148*cos(a),.001]]);
        gem(head,jewel,.16*sin(a),y+.054,.154*cos(a),.011,.015,.011);
      }
    } else if(index===1){
      puff(.052,1.609,-.148,.092);spray(1,.13,1.65,-.026);
    } else if(index===2){
      for(let i=-4;i<=4;i++){
        const x=.031*i, z=abs(i)*.019;
        trim(locks,i%3 ? hair : glint,[[x,1.65,-.108,.038],[x,1.478,-.155+z,.037],
          [x*1.19,1.338,-.19+z,.042],[x*1.26,1.188,-.198+z,.03],[x,1.11+.056*sin(i),-.22+z,.001]]);
      }
    } else if(index===3){
      for(const s of [-1,1]){puff(.104*s,1.68,-.109,.079);braid(s)}
    } else {
      puff(.021,1.649,-.132,.076);
      braid(1);spray(-1,-.136,1.688,.058);
    }
  }else{
    if(index===0 || index===3){
      cloth(head,dark,[[1.659,.198,.19,-.013],[1.673,.206,.193,-.013],
        [1.69,.16,.16],[1.812,.142,.153,-.032],[1.828,.012,.01,-.019]],24,
        (p,a)=>{p.y+=.023*sin(a);return .89+.12*cos(a)});
      cloth(head,piping,[[1.684,.164,.168],[1.713,.163,.167]],24,
        (p,a)=>{p.y+=.023*sin(a)});
      spray(1,.161,1.728,.035);
    }
    if(index===2||index===4){
      // Low ponytail, satin clasp.
      trim(head,hair,[[0,1.588,-.063,.073],[.025,1.538,-.153,.059],
        [0,1.399,-.205,.049],[-.043,1.281,-.212,.004]],10);
      gem(head,piping,.019,1.515,-.171,.064,.014,.063);
    }
    // A short mantle attached at the clasp, striped across both shoulders.
    const mantle=(p,a)=>{
      const spread=max(0,(1.462-p.y)/.225);
      p.y+=spread*(.092*cos(a)+.032*sin(3*a));
      p.z-=.028*spread*max(-cos(a),0);
      return .95+.05*cos(9*a);
    };
    if(index%3!==1){
      cloth(chest,index===4?scarf:silk,[[1.224,.241,.177,-.02],[1.348,.221,.161,-.014],
        [1.407,.198,.129],[1.458,.063,.062]],24,mantle);
      cloth(chest,piping,[[1.222,.245,.182,-.02],[1.243,.241,.181,-.02]],24,mantle);
    }
    for(const s of [-1,1])trim(chest,scarf,[[0,1.397,.128,.025],
      [s*.071,1.416,.114,.034,.012],[s*.056,1.373,.143,.019],[0,1.393,.126,.007]]);
  }
  // Pearl and crystal circlets or a blossom tucked at one side.
  if (rain || index===5 || index===1) {
    for(let i=0;i<18;i++) {
      const a=turn*i/18;
      gem(head,i%3?piping:jewel,.155*sin(a),1.685+.017*sin(3*a),.153*cos(a)-.006,.013,.014,.013,6,3);
    }
    for(let i=0;i<6;i++)gem(head,i%2?piping:scarf,-.135,1.671+.035*cos(i*turn/6),
      .063+.032*sin(i*turn/6),.018,.026,.023,7,3);
    gem(head,jewel,-.152,1.671,.067,.02);
  }
}

const arc = (a,r,y,w,d=w) => [r*sin(a),y,r*cos(a),w,d];
function portrait(actor, kit) {
  const {rain, boat, colors, head, eyes, mouth, locks} = actor;
  const [, dark, hair, glint, skin, iris] = colors;
  const style=actor.style;
  const fringe=style ? [1,0,-1,-.5,.45,-.9][style.index] : 0;
  const {cloth,gem,trim} = kit;
  const jaw = boat ? .084 : .076;
  cloth(head,skin,[
    [1.486,.003,.003,.055],[1.494,.036,.046,.049],[1.516,jaw,.077,.036],
    [1.532,jaw+.014,.092,.028],[1.55,.101,.1,.025],[1.562,.108,.106,.019],
    [1.575,.113,.112,.013],[1.594,.116,.117,.007],[1.614,.118,.119,.004],
    [1.649,.116,.119],[1.697,.089,.087],[1.731,.01,.01]
  ],40,(p,a)=>{
    const cheek = Math.exp(-(((abs(p.x)-.066)/.028)**2+((p.y-1.552)/.018)**2));
    if (p.z>0) p.tone = new THREE.Color(skin).lerp(new THREE.Color('#f57e6e'),.72*cheek);
    return .99 + .09*cos(a);
  });
  gem(head,skin,0,1.554,.123,.008,.012,.009,9,5);
  trim(mouth,'#9b4050',[[-.019,1.533,.119,.0008],[-.008,1.53,.122,.0022],
    [.008,1.53,.122,.002],[.019,1.533+(rain ? .003 : 0),.119,.0006]]);
  for (const s of [-1,1]) {
    gem(head,skin,s*.108,1.559,-.003,.018,.031,.018);
    if (rain || (s<0 && !boat)) {
      gem(head,gold,s*.122,1.535,.014,.008);
      gem(head,sea,s*.124,1.516,.014,.01,.017,.01,6,3);
    }
    const x=.048*s, y=1.586, h=boat ? .016 : .019;
    // Slightly curved almond-shaped whites follow the actual surface of the cheek.
    const eyeDepth = x => .126-4.26*x*x;
    cloth(eyes,'#fff9ec',[
      [y-h,0,0,0,x],[y-h*.6,.022,.001,0,x],[y,.029,.002,0,x],
      [y+h*.69,.024,.001,0,x],[y+h,0,0,0,x]
    ],14,p=>{ p.z+=eyeDepth(p.x); });
    for (const [tint,w,d,z,dy] of [[ink,.0175,h,.002,0],[iris,.015,h*.84,.004,-.001],
        [ink,.008,h*.64,.006,.003],['#ffffff',.005,.005,.007,.007]]) {
      const cx = tint==='#ffffff' ? x-.006 : x;
      const rows = [];
      for (let i=0; i<=6; ++i) {
        const a=PI*(i/6-.5);
        rows.push([y+dy+d*sin(a),w*cos(a),.0014*cos(a),z,cx]);
      }
      cloth(eyes,tint,rows,12,p=>{ p.z+=eyeDepth(p.x); });
    }
    trim(eyes,ink,[[s*.019,y+.003,.126,.001],[s*.039,y+h,.125,.0038],
      [s*.057,y+h+.001,.117,.0047],[s*.072,y+h*.5,.108,.004],[s*.086,y+h*.86,.095,.0001]]);
    trim(head,hair,[[s*.021,1.618+(rain ? .007 : .005),.124,.002],
      [s*.054,1.628,.113,boat ? .005 : .0038],[s*.082,1.619,.092,.0007]]);
  }

  // Layered side-swept fringes, with short flyaways along the silhouette.
  cloth(head,hair,[[1.492,.072,.104,-.034],[1.55,.123,.135,-.014],
    [1.62,.139,.148,-.008],[1.68,.131,.134],[1.72,.114,.105],
    [1.745,.085,.079],[1.758,.045,.044],[1.762,.002,.002]],32,(p,a,j)=>{
    p.y+=max(0,cos(a))**2 * max(0,1-j/3)*.175;
    return .77+.26*sin(13*a+j*.38)+.09*j;
  });
  for (let i=0; i<21; ++i) {
    const a = .91+(turn-1.82)*i/20;
    const dir = a<PI ? 1 : -1;
    const h = 1.511+.029*sin(i*5.3) - (rain ? (style ? [.019,.068,.133,.018,.05,.009][style.index] : .11) : 0);
    const n = [sin(a),0,cos(a)];
    const r = rain ? .138 : .153;
    const b = a + dir*(rain ? .41 : .22);
    trim(head,i%4===1 ? glint : hair,[
      arc(a-.31,.05,1.745,.028,.017),arc(a,.129,1.68,.042,.021),
      arc(a+.07,.135,1.585,.032,.017),arc(b,.116,h+.056,.024,.015),
      arc(b+dir*.13,r,h,.001)
    ],8,n);
    if (i%3!==1) trim(head,glint,[
      arc(a-.3,.088,1.741,.001),arc(a-.057,.147,1.693,.006,.003),
      arc(a+.064,.158,1.616,.001)
    ],5,n);
    if (!rain) trim(head,hair,[
      arc(a+.32,.09,1.72,.035,.013),arc(a,.15,1.66,.034,.022),
      arc(a-.23,.161+.018*sin(i),1.56+.036*sin(i*4),.001)
    ],7,n);
  }
  for (let i=-4; i<=4; ++i) {
    const x = i*.0295;
    const depth = .143-3.2*x*x, offset = style ? .053*fringe : rain ? .047 : -.031;
    const tip = 1.629+.012*sin(i*5) - .093*(abs(i)/4)**4;
    trim(head,i===-3||i===3 ? glint : hair,[
      [x*.38+offset,1.734,.035,.033,.018],
      [x*.65+offset,1.699,.096,.032,.02],
      [x+.29*offset,1.667,depth,.026,.015],
      [x-offset*.34,tip,depth+.008,.001]
    ],8);
    if (!rain && i%2) trim(head,hair,[
      [x*.28,1.744,.04,.03,.022],[x*.93,1.705,.12-2*x*x,.032,.016],
      [x+.05,1.67+.03*sin(i),.154-3*x*x,.001]
    ],7);
  }
  if (style) {
    accessories(actor,kit);
    return;
  }
  if (rain) {
    // A tied ponytail and paired narrow streamers trail behind the turn.
    gem(head,hair,-.034,1.654,-.138,.077,.073,.065,14,8);
    for (let j=0; j<11; ++j) {
      const a = j*turn/11, x = .072*sin(a)-.047, z=.049*cos(a);
      trim(locks,j%3 ? hair : glint,[
        [-.044,1.644,-.165,.032,.022],[x,1.593,-.225+z,.041,.027],
        [x-.006,1.439,-.222+z,.038,.027],[x-.029,1.304,-.227+z,.03,.019],
        [x+.027,1.146+.046*cos(a),-.243+z,.001]
      ],7,[sin(a),0,cos(a)]);
    }
    for (const s of [-1,1]) {
      trim(locks,dark,[[-.045,1.637,-.171,.029],[-.045+s*.103,1.655,-.186,.034,.017],
        [-.045+s*.114,1.614,-.176,.021,.013],[-.045,1.624,-.178,.005]]);
      trim(locks,light,[[-.045,1.637,-.183,.024],[-.045+s*.114,1.512,-.222,.021,.008],
        [-.094+s*.121,1.395,-.282,.023,.007],[-.076+s*.1,1.251,-.307,.005,.003]]);
    }
    gem(locks,gold,-.045,1.638,-.203,.035,.028,.028);
  }
}

function weaveCirclet(crown, {cloth,trim,gem}) {
  // A circlet of laurel leaves and flowers passes from Rain to the guest.
  cloth(crown,'#4c824a',[[1.68,.155,.161],[1.699,.158,.16]],32);
  for (let j=0; j<16; ++j) {
    const a=j*turn/16;
    const y=1.694+.007*sin(3*a);
    trim(crown,j%2 ? '#85b959' : '#598e61',[
      arc(a-.32,.16,y-.013,.002),arc(a-.17,.163,y+.011,.016,.006),
      arc(a-.05,.159,y+.041,.001)
    ],5,[sin(a),0,cos(a)]);
    if (j%2===1) continue;
    const bloom = j%4===0 ? light : '#ffa58a';
    const x=.165*sin(a),z=.165*cos(a);
    for (let i=0; i<5; ++i) {
      const b=turn*i/5, r=.023*cos(b);
      gem(crown,bloom,x+cos(a)*r,y+.021*sin(b),z-sin(a)*r,.015,.016,.014,6,3);
    }
    gem(crown,gold,x+.014*sin(a),y,z+.014*cos(a),.014,.014,.014,6,3);
  }
}

function costume(actor, kit) {
  const {rain,boat,hips,spine,chest,neck,coat,limbs,colors} = actor;
  const [silk,dark,,,skin] = colors;
  const {cloth,trim,gem} = kit;
  const style=actor.style;
  const coatColor = rain ? dark : boat || actor.role==='squire' ? silk : '#e8ddd4';
  const shirt = style ? (rain ? silk : style.scarf) : rain ? '#ffedd4' : boat ? dark : silk;
  const cuff = style ? (rain ? style.scarf : style.colors[1]) : rain ? light : boat ? '#632336' : dark;
  const leather = rain ? '#5c3443' : '#382338';
  const boots = rain ? '#773d42' : '#4b3040';
  const band = style ? style.piping : rain ? '#ffad68' : gold;
  const zhou=boat&&!style;
  const chestWidth = rain ? .177 : zhou ? .17 : boat ? .217 : .202;
  const waist = rain ? .135 : .168;
  const waistZ = rain ? .097 : .123;
  const fold = (p,a,j)=>.96+.045*sin(12*a+.21*j);
  cloth(neck, skin,[[1.38,.066,.061],[1.485,.054,.054],[1.55,.061,.064]],16);
  cloth(chest,shirt,[
    [.925,waist+.01,.102,0,0,hips],[1.05,waist,waistZ,0,0,spine],
    [1.145,waist+.012,waistZ+.009,0,0,spine],[1.245,chestWidth-.014,.136,.006,0,[chest,spine,.3]],
    [1.301,chestWidth-.008,.145,.007],[1.36,chestWidth,.115],[1.394,chestWidth,.098],
    [1.423,.127,.079],[1.442,.063,.056]
  ],28,fold);
  // Pleats taper out at the sash. Hem decoration follows the same folds.
  if (rain) {
    const drape = (p,a)=>{
      const f = max(0,(1.045-p.y)/.83);
      const wave = sin(14*a+.62*f)+.31*cos(28*a);
      if(style){
        p.y+=f*(.024+.016*sin(style.index*1.6)+.024*cos(a*3+style.index));
        p.x*=1-f*.042*(style.index%3);
      }
      p.x *= 1+.061*wave*f;
      p.z *= 1+.073*wave*f;
      p.y += f*(.083*cos(a)+.014*wave);
      return (.986+.19*wave)*(1-.19*ease(p.y,.59,.76));
    };
    cloth(coat,'#f4f1d8',[
      [.206,.485,.407,-.05],[.254,.467,.413,-.05],[.32,.413,.36,-.035],
      [.535,.332,.251,-.024],[.815,.196,.161,-.01],[.979,.144,.105,0,0,hips]
    ],84,drape);
    cloth(coat,dark,[[.24,.48,.417,-.05],[.268,.472,.414,-.05]],84,drape);
    cloth(coat,silk,[
      [.285,.503,.437,-.049],[.368,.466,.406,-.045],[.571,.374,.327,-.035],
      [.701,.298,.231,-.013],[.815,.231,.177,-.008,0,[coat,hips,.35]],
      [.927,.177,.131,0,0,hips],[1.052,.134,.105,0,0,hips]
    ],84,(p,a)=>{
      p.tone=new THREE.Color(silk).lerp(new THREE.Color(dark),ease(p.y,.36,1)*.91);
      return drape(p,a);
    });
    for (const [y,r,d,tint,w] of [[.289,.505,.439,gold,.017],[.32,.49,.43,light,.009]]) {
      cloth(coat,tint,[[y,r,d,-.048],[y+w,r-.003,d-.002,-.048]],84,drape);
    }
    for (let i=0; i<14; ++i) {
      const a=(i+.25)*turn/14;
      // Match both vertices of each lozenge to their nearest pleat peak.
      const lozenge=point(.464*sin(a),.38,.406*cos(a)-.045);
      const bead=point(.436*sin(a),.441,.381*cos(a)-.042);
      drape(lozenge,a);
      drape(bead,a);
      gem(coat,gold,lozenge.x,lozenge.y,lozenge.z,.017,.034,.017,4,2);
      gem(coat,light,bead.x,bead.y,bead.z,.009,.009,.009,5,3);
    }
    const scallop = (p,a)=>{
      const count=style?[4,3,7,6,5,4][style.index]:6;
      p.y += max(0,(.951-p.y)/.31)*(.081*cos(a)-.078*cos(count*a));

      return .87+.14*cos(12*a);
    };
    cloth(coat,style && style.index%2===0 ? dark : silk,[
      [.648,.408,.365,-.027],[.764,.331,.268,-.014],
      [.876,.232,.184,0,0,[coat,hips,.55]],[.952,.175,.126,0,0,hips],[.996,.148,.101,0,0,hips]
    ],72,scallop);
    cloth(coat,light,[[.642,.416,.373,-.027],[.664,.404,.358,-.027]],72,scallop);
    cloth(coat,gold,[[.663,.409,.362,-.027],[.674,.401,.355,-.026]],72,scallop);
    // Two loops of the back bow, with ribbon tails following the bustle.
    for (const s of [-1,1]) {
      trim(hips,dark,[[0,1.015,-.147,.022],[s*.117,1.034,-.144,.056,.024],
        [s*.152,1.007,-.143,.046,.019],[s*.125,.984,-.156,.043,.024],[0,.998,-.156,.016]]);
      trim(coat,dark,[[0,1.018,-.15,.019],[s*.062,.926,-.186,.041,.01],
        [s*.104,.817,-.24,.046,.01],[s*.126,.69,-.344,.038,.009]]);
      trim(coat,gold,[[s*.048,.924,-.193,.004],[s*.086,.817,-.257,.005],
        [s*.109,.688,-.355,.004]],5);
    }
    gem(hips,dark,0,1.002,-.152,.054,.052,.044);
    gem(hips,gold,0,1.002,-.192,.023,.026,.013);
  } else {
    // A cutaway coat with a curved opening, bound with the owner's colours.
    const tails = (p,a,j)=>{
      const f = (.99-p.y)/.45;
      p.y += f*(.382*max(cos(a),0)**2-.05*max(-cos(a),0));
      p.z -= .073*f*max(cos(a),0)**2;
      p.z -= f*.107*max(-cos(a),0);
      if(style || actor.role==='squire')return fold(p,a,j);
      // Let the gold binding and the skirts lift with the leading thigh.
      // Separate left and right panels fade into a freely swinging back.
      const forward=cos(a), front=ease(forward,-.78,.04);
      const leg=limbs[p.x<0?0:1].thigh;
      const carry=front*ease(abs(p.x),.01,.097)*(1-ease(p.y,.864,.978));
      if(carry>0) p.bind=[coat,leg,carry];
      const flare=1-ease(p.y,.842,.982);
      p.x*=1+.102*ease(p.y,.46,.82)*flare;
      p.z+=front*(.032+.036*max(0,forward))*ease(p.y,.51,.81)*flare;
      return fold(p,a,j);
    };
    cloth(coat,coatColor,[[.541,.274,.207],[.677,.252,.19],[.842,.23,.17,0,0,[coat,hips,.6]],
      [.99,.193,.134,0,0,hips]],44,tails);
    cloth(coat,band,[[.546,.277,.21],[.562,.276,.206]],44,tails);
    cloth(chest,coatColor,[
      [1.014,.165,.109,-.003,0,spine],[1.152,.188,.14,-.013,0,spine],
      [1.25,chestWidth,.143,-.017],[1.326,chestWidth+.005,.145,-.017],
      [1.39,chestWidth+.013,.114,-.014],[1.431,.11,.088,-.009],[1.449,.066,.069]
    ],28,fold);
    for (let i=0; i<4; ++i) gem(chest,gold,0,1.172+.047*i,.147+.004*i,.008,.009,.006);
  }
  // The same star as the central tile, framed by two sprays of laurel.
  const starZ=rain ? -.14 : -.168;
  gem(chest,gold,0,1.3,starZ,.034,.05,.011,4,2);
  gem(chest,sea,0,1.3,starZ-.01,.016,.028,.006,4,2);
  // Matching chevrons at the back of each jacket.
  for (const s of [-1,1]) {
    const x=s*(rain ? .128 : .149);
    const front = [[x,1.412,.075,.046,.017],[x*.86,1.366,.112,.043,.015],
      [x*.51,1.31,.135,.04,.013],[s*.027,1.218,.145,.014,.01]];
    trim(chest,style ? (rain ? style.colors[1] : style.scarf) : rain ? silk : dark,front,8);
    trim(chest,band,front.map(([x,y,z,w])=>[x+s*w*.76,y,z+.008,.005]),5);
    const base=rain ? -.134 : -.158;
    trim(chest,band,[[x,1.399,rain ? -.065 : -.107,.006],
      [x*.91,1.293,base+.025,.006],[x*.35,1.239,base+.001,.006],[0,1.202,base,.002]],5);
    for (let i=0; i<3; ++i) {
      const x=s*(.032+i*.024),z=base-.004+i*.007;
      trim(chest,band,[[x,1.264+i*.033,z,.001],[x+s*.018,1.293+i*.036,z,.012,.005],
        [x+s*.007,1.326+i*.036,z+.007,.001]],5);
    }
    trim(chest,zhou ? 0xe3a34d : light,[[s*.059,1.427,.053,.023,.008],[s*.045,1.385,.113,.028,.01],
      [s*.023,1.343,.145,.034,.016],[0,1.275,.162,.006]],7);
  }
  // The clasp and leaves match the temple ornament, leaving both wrists free.
  if(zhou){
    for (const s of [-1,1]) {
      for(let j=0;j<4;j++){
        const x=s*(.045+j*.023),y=1.25+j*.034,z=.157-.006*j-.003*j*j;
        trim(chest,0xecac56,[[x,y,z,.0006],[x+s*.019,y+.012,z,.006,.002],[x+s*.028,y+.026,z-.005,.0004]],5);
        trim(chest,0xe6a452,[[x,y,z,.0007],[x-s*.003,y+.02,z+.004,.005,.002],[x-s*.001,y+.035,z,.0004]],5);
      }
      trim(chest,0xd1984a,[[0,1.377,.139,.016],[s*.017,1.34,.17,.027,.011],[s*.008,1.295,.177,.014,.005],[s*.017,1.255,.172,.0002]],7);
    }
  }
  cloth(neck,boat ? dark : rain ? silk : '#bb3142',[
    [1.391,.101,.104],[1.425,.096,.096],[1.46,.079,.074],[1.469,.071,.069]
  ],22,(p,a,j)=>{ p.y+=.009*sin(a*3+j*.5); });
  gem(chest,gold,0,1.382,.124,.031,.036,.019,8,3);
  gem(chest,sea,0,1.382,.139,.019,.024,.014,7,3);
  cloth(hips,dark,[[.952,waist+.046,waistZ+.043],[1.051,waist+.016,waistZ+.017],
    [1.073,waist+.016,waistZ+.016]],28);
  for (const [y,w,d] of [[.957,waist+.048,waistZ+.045],[1.053,waist+.018,waistZ+.019]]) {
    cloth(hips,gold,[[y,w,d],[y+.011,w,d]],28);
  }
  gem(hips,gold,0,1.016,waistZ+.03,.052,.053,.019,4,2);
  gem(hips,sea,0,1.016,waistZ+.044,.026,.033,.015,4,2);

  for (const {s,arm,elbow,hand,thigh,knee,foot} of limbs) {
    const x=s*.095;
    if (rain) {
      // Only the boot tops can be seen under this floor-length dress.
      cloth(knee,boots,[[.31,.063,.067,0,x],[.394,.07,.076,0,x],[.406,.005,.005,0,x]]);
    } else cloth(thigh,dark,[
      [.296,.057,.063,0,x,knee],[.42,.069,.073,0,x,knee],[.49,.07,.078,0,x,[thigh,knee,.5]],
      [.577,.076,.079,0,x],[.75,.09,.094,0,x],[.898,.096,.113,0,x],[.958,.09,.104,0,x,hips]
    ]);
    cloth(knee,boots,[
      [.083,.062,.067,0,x,foot],[.112,.057,.061,0,x,[foot,knee,.5]],[.16,.053,.055,0,x],
      [.266,.061,.064,0,x],[.355,.071,.079,0,x],[.411,.079,.083,0,x],[.415,.067,.074,0,x]
    ]);
    cloth(knee,band,[[.385,.078,.084,0,x],[.399,.081,.085,0,x]],14);
    cloth(foot,leather,[
      [0,.061,.121,.041,x],[.009,.068,.137,.045,x],[.033,.071,.135,.045,x],
      [.064,.067,.132,.043,x],[.093,.058,.104,.024,x],[.117,.057,.074,0,x]
    ]);
    cloth(foot,band,[[.021,.072,.14,.046,x],[.029,.073,.14,.046,x]],16);
    gem(foot,gold,x,.095,.112,.024,.01,.021,5,3);
    const ax=s*actor.shoulder;
    if (rain) {
      cloth(arm,style ? style.colors[1] : light,[[1.201,.061,.069,0,ax],[1.225,.093,.093,0,ax],[1.284,.101,.098,0,ax],
        [1.357,.092,.096,0,ax],[1.421,.066,.068,0,ax],[1.435,.006,.006,0,ax]],24,fold);
      cloth(arm,silk,[[1.199,.069,.075,0,ax],[1.229,.099,.099,0,ax]],24);
      cloth(arm,skin,[[1.114,.062,.065,0,ax,[arm,elbow,.5]],[1.15,.058,.059,0,ax,[arm,elbow,.16]],
        [1.21,.061,.067,0,ax],[1.249,.065,.068,0,ax]]);
    } else {
      cloth(arm,coatColor,[
        [1.114,.062,.065,0,ax,[arm,elbow,.5]],[1.145,.069,.072,0,ax,[arm,elbow,.15]],
        [1.177,.068,.073,0,ax],[1.297,.081,.088,0,ax],[1.359,.091,.097,0,ax],
        [1.407,.074,.084,0,ax],[1.43,.012,.021,0,ax]
      ],18,fold);
      cloth(arm,gold,[[1.332,.098,.103,0,ax],[1.37,.101,.106,0,ax],
        [1.419,.086,.089,0,ax],[1.44,.039,.048,0,ax]],18);
      cloth(arm,dark,[[1.347,.103,.106,0,ax],[1.374,.106,.11,0,ax],
        [1.42,.09,.092,0,ax],[1.447,.054,.06,0,ax],[1.456,.001,.001,0,ax]],18);
      for (let j=-2; j<=2; ++j) {
        const x=ax+s*.095*cos(j*.56),z=.104*sin(j*.56);
        trim(arm,gold,[[x,1.344,z,.009],[x+s*.003,1.287+.005*cos(j*3),z,.007]],5);
      }
    }
    cloth(elbow,cuff,[[.828,.046,.05,0,ax],[.917,.043,.046,0,ax],
      [1.02,.061,.062,0,ax],[1.068,.065,.068,0,ax,[arm,elbow,.76]],
      [1.114,.062,.065,0,ax,[arm,elbow,.5]]]);
    for (const [y,r] of [[.841,.05],[1.031,.064]]) {
      cloth(elbow,band,[[y,r,r,0,ax],[y+.013,r,r+.002,0,ax]],14);
    }
    // Zhou's glove is off. A small enamel heater shield remains on her cuff.
    if (!style && boat && s===1) {
      gem(elbow,gold,ax+.049,.957,0,.021,.067,.05,6,4);
      gem(elbow,'#204565',ax+.057,.957,0,.02,.055,.041,6,4);
      gem(elbow,sea,ax+.077,.957,0,.009,.021,.014,4,3);
    }
    const glove=rain ? light : skin;
    cloth(hand,glove,[[.739,.019,.027,0,ax],[.759,.023,.039,0,ax],
      [.799,.03,.042,0,ax],[.845,.032,.033,0,ax],[.873,.038,.039,0,ax]],12);
    for(let k=0;k<4;k++){
      const z=(k-1.5)*.019;
      trim(hand,glove,[[ax,.766,z,.013],[ax-s*.004,.731,z,.01],
        [ax-s*.016,.703+.007*abs(k-1),z,.008],[ax-s*.018,.7+.007*abs(k-1),z,.001]],7);
    }
    trim(hand,glove,[[ax,.81,.027,.019],[ax-s*.014,.784,.045,.016],
      [ax-s*.021,.757,.049,.012],[ax-s*.021,.753,.047,.001]],8);
  }
}

// The apprentice wears the same blue-and-gold crest as Zhou. The small
// practice shield stays on the outside arm, leaving a free hand to lead.
function trainingShield(actor,{cloth,gem,trim}){
  const {head,shield:anchor}=actor;
  const blue='#16467d',yellow='#ffc247';
  const plate=(color,z,k)=>cloth(anchor,color,[
    [.961-.301*k,.003,.005,z,-.225],[.961-.157*k,.174*k,.036,z,-.225],
    [.961+.092*k,.234*k,.048,z,-.225],[.961+.209*k,.214*k,.039,z,-.225],
    [.961+.249*k,.013,.006,z,-.225]
  ],16);
  plate('#503038',.085,1.05);
  plate(yellow,.107,1);
  plate(blue,.129,.9);
  for(const d of [-1,1]){
    trim(anchor,gold,[[-.225,.739,.155,.004],[-.225+d*.017,.96,.179,.019],
      [-.225+d*.136,1.083,.164,.008]],6);
    trim(anchor,light,[[-.225,.982,.181,.012],[-.225+d*.081,1.034,.185,.036,.01],
      [-.225+d*.154,1.026,.164,.001]],6);
  }
  gem(anchor,sea,-.225,.902,.181,.024,.031,.015);
  cloth(head,blue,[[1.64,.165,.169],[1.67,.175,.176],[1.684,.157,.162]],24);
  cloth(head,yellow,[[1.664,.177,.177],[1.673,.178,.179]],24);
  trim(head,light,[[-.146,1.649,.083,.008],[-.165,1.764,.04,.034,.014],
    [-.148,1.835,-.031,.021,.013],[-.177,1.872,-.09,.001]],7);
}

function dancer(role, scene, shadow, style=null) {
  const root=new THREE.Group();
  root.name=style ? (role==='rain'?'gown-':'coat-')+style.index : 'ball-'+role;
  const rain=role==='rain', boat=role==='boat';
  const bones=[];
  function joint(parent,name,x,y,z) {
    const b = new THREE.Bone();
    b.name = name;
    b.index = bones.length;
    b.position.set(x,y,z);
    bones.push(b);
    parent.add(b);
    return b;
  }
  const hips=joint(root,'Hips',0,.9,0);
  const spine=joint(hips,'Spine',0,.145,0);
  const chest=joint(spine,'Chest',0,.19,0);
  const neck=joint(chest,'Neck',0,.194,0);
  const head=joint(neck,'Head',0,.102,0);
  const eyes=joint(head,'Eyes',0,.055,.126);
  const mouth=joint(head,'Mouth',0,0,.122);
  const coat=joint(hips,'socket_cape_root',0,.11,0);
  joint(chest,'socket_back_sheath',0,.012,-.18);
  joint(hips,'socket_hip_sheath',.184,.063,-.082);
  const locks=rain && joint(head,'Ponytail',-.045,.1,-.17);
  if(boat&&!style)joint(head,'KnightTail',0,.12,-.085);
  const crown=!style && !boat && role!=='squire' && joint(head,'Laurel',0,.161,0);
  const shoulder=rain ? .182 : boat && !style ? .19 : boat ? .219 : .207;
  const limbs=[];
  for (const s of [-1,1]) {
    const side=s===-1 ? 'Right' : 'Left';
    const thigh=joint(hips,side+'UpLeg',s*.095,0,0);
    const knee=joint(thigh,side+'Leg',0,-.41,0);
    const foot=joint(knee,side+'Foot',0,-.39,0);
    const clavicle=joint(chest,side+'Shoulder',s*shoulder*.51,.141,0);
    const arm=joint(clavicle,side+'Arm',s*shoulder*.49,0,0);
    const elbow=joint(arm,side+'ForeArm',0,-.27,0);
    const hand=joint(elbow,side+'Hand',0,-.259,0);
    joint(hand,'socket_weapon_'+(s===-1?'r':'l'),0,-.087,0);
    limbs.push({s,thigh,knee,foot,arm,elbow,hand,shadow:shadow(root,.185,.264,.46)});
  }
  const actor={expression:createExpression(),root,role,rain,boat,limbs,hips,spine,chest,neck,head,eyes,mouth,
    locks,crown,coat,shoulder,style,colors:style?.colors??palette[role],scale:style?.scale??(rain ? .96 : boat ? 1.008 : role==='squire' ? .744 : 1)};
  const newRain=rain&&!style&&enabledRain();
  if(newRain)locks.position.set(-.083,-.012,-.098);
  if((boat&&!style)||newRain)actor.fingers=articulate(limbs,joint,true,newRain);
  const kit=pattern(bones,!!style);
  costume(actor,kit);
  if(role==='guest')actor.guestHead=createGuestHead(actor);
  if(!actor.guestHead)portrait(actor,kit);
  if(crown)weaveCirclet(crown,kit);
  if(role==='squire'){
    actor.shield=joint(limbs[0].elbow,'PracticeShield',-.018,-.145,0);
    trainingShield(actor,kit);
  }
  actor.mesh=kit.finish(root);
  if(actor.guestHead){
    actor.guestHead.bind(actor.mesh.skeleton,new THREE.Matrix4());
    root.add(actor.guestHead);
  }
  if(boat&&!style){
    // Tailor the formal trouser suit around its existing dance rig. Narrow
    // sleeve sections relative to the arm pivot, preserving all hand contacts.
    const g=actor.mesh.geometry, {position:p,skinIndex:b}=g.attributes;
    for(let i=0;i<p.count;i++){
      const link=bones[b.getX(i)].name,x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const s=Math.sign(x);
      if(/Arm$/.test(link)){
        const w=1-.25*ease(y,.89,1.3);
        p.setXYZ(i,s*shoulder+(x-s*shoulder)*w,y,z*w);
      }else if(/Leg$|Foot$/.test(link)){
        p.setXYZ(i,s*.095+(x-s*.095)*.79,y,z*.86);
      }else if(link==='Chest'||link==='Hips'||link==='Spine'||link==='socket_cape_root'){
        const waist=ease(y,.68,1.04)*(1-ease(y,1.055,1.29));
        const k=(.93-.12*waist),d=(.895-.062*waist+.12*ease(y,1.08,1.25)*(1-ease(y,1.29,1.4)));
        p.setXYZ(i,x*k,y,z*d);
      }
    }
    g.computeVertexNormals();
  }
  head.scale.setScalar(rain ? 1.055 : 1.03);
  if(newRain)actor.look=styleRain({root,head,eyes,mouth,body:actor.mesh,ball:true});
  if(boat&&!style)actor.look=styleZhou({root,head,eyes,mouth,body:actor.mesh,ball:true});
  root.scale.setScalar(actor.scale);
  shadow(root,rain ? .68 : .54,rain ? .63 : .48,.39);
  scene.add(root);
  return actor;
}

// All IK calculations use the actor's unscaled space. Bend toward the pole
// on the plane perpendicular to the goal, then convert back to joint space.
const down=point(0,-1,0), vertical=point(0,1,0);
const axis=point(), bend=point(), first=point(), last=point();
const rotation=new THREE.Quaternion(), inverse=new THREE.Quaternion();
function reach(a,b,offset,guide,upper,lower,parent) {
  const distance=clamp(offset.length(),abs(upper-lower)+.001,upper+lower-.0001);
  axis.copy(offset).normalize();
  bend.copy(guide).addScaledVector(axis,-axis.dot(guide)).normalize();
  const length=(upper*upper-lower*lower+distance*distance)/(2*distance);
  first.copy(axis).multiplyScalar(length).addScaledVector(bend,Math.sqrt(max(0,upper*upper-length*length)));
  last.copy(axis).multiplyScalar(distance).sub(first);
  rotation.setFromUnitVectors(down,first.normalize());
  a.quaternion.copy(rotation).premultiply(inverse.copy(parent).invert());
  b.quaternion.setFromUnitVectors(down,last.normalize()).premultiply(rotation.invert());
}

// Positive Z is the audience. Both dancers orbit a moving shared handhold.
// A measure has three 0.46 s steps. Pause for the missed step with Zhou,
// or open into a full solo turn with Rain, and resume the same footwork.
const beat=.46;
const takeCrown=.79, placeCrown=1.48, releaseCrown=1.94;
// The two principals occupy the centre. The surrounding
// waltzes share one three-step rise and keep their own turn direction and
// bars per revolution. On top of that each household dances one of three
// figures: 0 stays in the closed turn, 1 lifts the front hands for her
// underarm turn, 2 opens side by side with the inside hands joined.
export const figures=[0,1,2,0,1,2];
// World beats at which each couple's six-beat figure begins, every twelve.
// Two are always mid-figure and no two of a kind begin together.
const figureStart=[0,0,3,0,6,9], stagger=[0,3,9,6,15,12];
const reveal=bar=>ease(bar,0,1.5)-ease(bar,4.5,6);
function circle(actor,age) {
  const k=actor.style.index, side=actor.rain?-1:1;
  const steps=age/beat, score=steps-stagger[k]-24;
  const dir=k%2 ? -1 : 1;
  const phase=steps*PI/3;
  const rise=sin(phase*2-.8);
  const sway=sin(phase+.23*k);
  const kind=figures[k], bar=((score-figureStart[k])%12+12)%12;
  const open=kind ? reveal(bar) : 0;
  const flourish=(.5-.5*cos(phase/2))*(1-open);
  let angle=dir*(steps*turn/[24,30,36,24,36,30][k]+.157*sway+.193*sin(.5*phase+.71*k))+.93*k;
  const twirl=kind===1 ? ease(bar,1,5) : 0;
  const aside=kind===2 ? open : 0;
  // Step in a little for either figure. Never wider. Any closer and her
  // raised elbow meets his chest as she turns past him.
  const radius=.382+.024*rise+.017*flourish-.05*open;
  let midX=.062*sin(phase*.5), midZ=.061*sin(phase+.63*k)+.07*aside*sin(phase);
  const quarter=1.31+.057*rise+.067*flourish;
  const facing=a=>a-side*lerp(quarter,.36,aside)+(actor.rain ? -dir*turn*twirl : 0);
  // The raised hands meet in front of her right shoulder, outside her hair.
  // Her arm cannot follow a hand that stays put all the way round her own
  // head, so she lets go as she turns her back to it, keeps the hand up
  // beside her and takes his again as she comes round. His stays raised.
  const lady=households[k][4];
  const over=[.22*lady-radius,1.85*lady,.34];
  const apart=!actor.rain||kind!==1 ? 0 : dir<0 ? ease(bar,1.8,2.3)-ease(bar,4.5,5) : ease(bar,1.2,1.6)-ease(bar,4,4.5);
  let x=midX+side*radius*cos(angle), z=midZ-side*radius*sin(angle), yaw=facing(angle);
  if(actor.place){
    // The hall carries each pair around its own tile. Fold that drift in
    // here so a standing foot is planted on the floor, not on the group.
    const c=actor.place(score), cs=cos(c.yaw), sn=sin(c.yaw);
    [x,z]=[c.x+x*cs+z*sn,c.z-x*sn+z*cs];
    [midX,midZ]=[c.x+midX*cs+midZ*sn,c.z-midX*sn+midZ*cs];
    yaw+=c.yaw;angle+=c.yaw;
  }
  return {x,z,yaw,side,join:1,suspend:0,spin:actor.rain ? sin(PI*twirl) : 0,sway,waltz:1,phase,angle,midX,midZ,
    rest:false,trip:0,hesitate:0,accept:0,flourish,kind,open,twirl,
    // [front, back] hand holds. A released hand takes `free`, mirrored by
    // side, or `aloft` for the front hand she keeps up through her turn.
    hold:kind===1 ? [1-apart,1-open] : [1-aside,1],aloft:kind===1 ? [-.25,1.84,.27] : null,
    grip:kind===1 ? [over,null] : kind===2 ? [null,[0,1.04,.25]] : null,
    raise:kind===1 ? ease(bar,0,1)-ease(bar,5,6) : 0,
    free:kind===1 ? (actor.rain ? [.36,.93,.1] : [.285,1.0,.03]) : [.52,1.2+.03*rise,.1]};
}

// Twelve bars after the tower. Hold a wide lane downstage for each lead,
// then close for turns. The two figures run in opposite directions so a
// new leader changes the direction of the whole pair, including the feet.
export const encoreBeats=36;
// The change of lead in beats since entry: the hands part, the new leader
// steps out as the other gives way, turns alone, and both close again.
// secondDance reads these marks, so the table and the motion cannot drift.
export const handover={release:[11.6,13],step:[12,14],solo:[14,17.65],rejoin:[18,20]};
// The whole dance as consecutive [name, from, to) for checking.
export const encoreSegments=[
  ['lead',0,5],['close',5,9],['turn',9,handover.release[0]],
  ['release',handover.release[0],handover.step[1]],['solo',handover.solo[0],handover.rejoin[0]],
  ['rejoin',...handover.rejoin],['unwind',handover.rejoin[1],25],['part',25,28],['bow',28,32.5],['rest',32.5,encoreBeats]
];
function secondDance(mode,age,actor){
  const u=min(age/beat,encoreBeats), teach=mode==='teach';
  const {boat,rain}=actor;
  const side=boat?1:-1, phase=u*PI/3;
  const arc=(a,b,c,d)=>ease(u,a,b)-ease(u,c,d);
  if(teach&&rain){
    return {x:-1.34-.19*ease(u,2,5),z:-1.18,yaw:.58,side,phase,
      join:0,spin:0,sway:.15*sin(phase),waltz:0,rest:false,suspend:0,
      point:arc(0,1,3,4),clap:ease(u,3,5)*(.5+.5*cos(turn*u))};
  }
  const invitation=teach?arc(0,1,3,5):0;
  const first=teach?arc(2,5,7,9):arc(0,2,5,7);
  const answer=arc(...handover.step,...handover.rejoin);
  const finish=ease(u,25,28);
  const lead=(teach?!boat:boat)?first:0;
  const solo=lead+(!boat?answer:0);
  const yieldStep=first+answer-solo;
  const waltz=arc(teach?6:4,9,25,28);
  const sway=sin(phase)*waltz;
  const angle=.26*sway+turn*(ease(u,8,12)-ease(u,20,25));
  const join=arc(teach?7:5,9,...handover.release)+arc(...handover.rejoin,25,27);
  const open=1-join;
  const radius=(teach?.377:.43)+.024*sin(2*phase)*waltz;
  const midX=.179*sway,midZ=.107*sin(2*phase)*waltz;
  const soloX=side*(.628+.119*yieldStep-.468*solo);
  const soloZ=.66*solo-.44*yieldStep;
  const x=lerp(midX+side*radius*cos(angle),soloX,open);
  const z=lerp(midZ-side*radius*sin(angle),soloZ,open);
  const bow=boat?invitation+arc(28,29.5,30.5,32):arc(28.5,30,31,32.5);
  const spin=boat&&!teach?ease(u,1.6,4.75):!boat?ease(u,...handover.solo):0;
  const yaw=angle+side*turn*spin-side*lerp(1.33,
    .954+.033*yieldStep-.932*solo-.721*finish,open);
  return {x,z,yaw,side,phase,angle,midX,midZ,join,waltz,sway,solo,finish,
    suspend:open,spin:sin(PI*spin),rest:false,hesitate:bow,
    invite:invitation, present:yieldStep, teach};
}

// Stops inside the 24-step figure as [in from, in to, out from, out to].
// The eyes arrive before the feet stop and the weight settles after. On
// the way out the eyes lift first, the weight moves to the leaving foot,
// and only then do the feet travel.
export const pauses={
  boat:{gaze:[2.5,3.1,4.9,5.6],halt:[2.78,3.68,5.41,6.9],settle:[3.2,4,5.5,6.2]},
  rain:{gaze:[8.7,9.3,9.7,10.2],halt:[9,9.7,10,11],settle:[9.4,10,10.1,10.7]},
  // The guest steps aside and stands while Rain turns alone.
  aside:{halt:[4.52,5.6,10,11],settle:[4.9,5.7,10.1,10.7]},
};
function blocking(mode,age,actor) {
  if(mode==='teach'||mode==='raid')return secondDance(mode,age,actor);
  if(mode==='circle')return circle(actor,age);
  const {role,boat,rain}=actor;
  const ending=mode==='end';
  const partner=ending ? 'rain' : mode;
  const side=role==='guest' ? (partner==='rain' ? 1 : -1) : (rain ? -1 : 1);
  const idle=mode==='idle', waiting=!ending && role!==mode && role!=='guest';
  const enter=ease(age,0,1.51);
  const music=max(0,age-(ending ? 2.46 : 1.51));
  const phase=music*PI/(beat*3);
  const step=music/beat;
  const join=ending ? ease(age,2.03,2.56) : ease(age,1.07,1.6);
  if (idle || waiting) {
    const retire = idle ? 0 : ease(age,0,1.99);
    return {x:side*(1.65+1.68*retire), z:-1.15-.57*retire, yaw:-side*(.34+.76*retire),
      side, join:0, suspend:0, spin:0, sway:0, waltz:0, rest:true, phase:0};
  }
  const exchange=ending && rain ? ease(age,.64,2.08) : 0;
  const figure=step%24;
  const trip=mode==='boat' ? ease(figure,2.1,2.98)-ease(figure,3.34,4.71) : 0;
  const cue=mode==='boat' ? pauses.boat : mode!=='rain' ? null : role==='guest' ? pauses.aside : pauses.rain;
  const span=([a,b,c,d]=[0,1,0,1])=>ease(figure,a,b)-ease(figure,c,d);
  const halt=span(cue?.halt), gaze=span(cue?.gaze), settle=span(cue?.settle);
  const hesitate=mode==='boat' ? halt : 0;
  // With Rain the hands come back only after her stop, so she does not
  // drift towards the guest while she is meant to be standing.
  const solo=mode==='rain' || ending;
  const spin=solo ? ease(figure,5.4,9.44) : 0;
  const release=solo ? ease(figure,4.52,5.6)-(mode==='rain' ? ease(figure,10,11.2) : ease(figure,9.38,10.79)) : 0;
  const suspend=max(release,hesitate);
  const closed=ending ? ease(age,1.88,2.52) : join;
  // A halted dancer stands. Travel, sway and rise all wait for the restart.
  const moving=1-halt, waltz=closed*moving;
  const sway=sin(phase)*(1-trip)*waltz;
  const lead=mode==='boat' ? 1 : -1;
  // A fixed camera looks straight down the pair axis twice per turn.
  // In reduced motion keep the rocking step and solo, without orbiting
  // one dancer directly in front of the other during the invitation.
  const promenade=actor.steady&&!ending;
  const angle=(promenade ? .34 : 1)*lead*(.48*sway+.18*sin(phase*.5)*waltz+.11*closed)
    +(promenade ? 0 : PI*(ease(figure,12,17.5)+ease(figure,18.1,23.9)));
  const accept=mode==='rain' ? ease(age,.82,1.16)-ease(age,1.43,1.96) : 0;
  const radius=.435+.033*sin(phase*2)*moving-.045*trip+.154*release+.056*hesitate-.086*accept;
  const midX=.285*sway, midZ=.157*sin(2*phase)*waltz;
  const x=midX + side*radius*cos(angle), z=midZ - side*radius*sin(angle);
  const facing=angle-side*(1.19+.063*sin(2*phase)*moving-.32*release);
  const turnIn=rain ? turn*spin : 0;
  let startX=role==='guest' ? side*.88 : side*1.65;
  let startZ=role==='guest' ? 1.55 : -1.15;
  let yaw=role==='guest' ? -side*2.87 : -side*.34;
  if (ending) {
    // Zhou first steps off the crown tile. Rain passes through its centre
    // on the next beat. Once she lands, take the closed hold together.
    const give=ease(age,.2,.94), pass=ease(age,.63,1.72);
    startX=boat ? .118+.604*give : -.828+.946*pass;
    startZ=boat ? -.458*give : .172*sin(PI*pass);
    yaw=boat ? -1.31-.61*give : 1.31+turn*exchange+.21*pass;
  }
  const approach=ending ? ease(age,1.94,2.56) : mode==='rain' ? ease(age,0,1.18) : enter;
  const turnOffset=ending && rain ? turn : 0;
  return {x:lerp(startX,x,approach), z:lerp(startZ,z,approach),
    yaw:lerp(yaw,facing+turnOffset,approach)+turnIn,
    side,join:join*(1-suspend),suspend,spin:release+sin(exchange*PI),
    sway,waltz,phase,angle,trip,hesitate,accept,rest:false,halt,gaze,settle,
    midX:ending ? lerp(.42,midX,approach) : midX,
    midZ:ending ? lerp(-.229,midZ,approach) : midZ};
}

// A support interval alternates with one interval of transfer. The
// surrounding couples keep one full beat of support on each foot.
export function footfall(age,s,duration=beat) {
  const local=(age/duration+(s>0 ? 1 : 0))%2;
  return {planted:local<=1, transfer:ease(local,1,2), anchor:age+(.5-local)*duration};
}
// Main pairs take smaller steps through the fast runs. Each two-beat
// phrase has an even number of weight changes, so the right foot always
// starts the next one. The last transfer targets the next phrase's mark.
function cadence(mode,pairIndex) {
  if(pairIndex<0||mode==='circle'||mode==='idle')return 1;
  if(mode==='raid'||mode==='teach') {
    if(pairIndex===1||pairIndex===4||pairIndex===5||pairIndex===10||pairIndex===11)return 3;
    return pairIndex>=13||pairIndex===2 ? 1 : 2;
  }
  if(mode==='end'&&pairIndex<3)return pairIndex===1 ? 3 : 2;
  const phrase=(pairIndex-(mode==='end'?1:0))%12;
  return phrase===9||phrase===0||(mode==='end'&&phrase===6) ? 3 : 2;
}
function support(mode,age,s) {
  const pairIndex=Math.floor(age/(2*beat)), origin=pairIndex*2*beat;
  const count=cadence(mode,pairIndex), duration=beat/count;
  const {transfer,anchor}=footfall(age-origin,s,duration);
  const mark=offset=>{
    if(offset<0) {
      const step=beat/cadence(mode,pairIndex-1);
      return {time:origin-.5*step,step};
    }
    if(offset>2*beat) {
      const step=beat/cadence(mode,pairIndex+1);
      return {time:origin+2*beat+.5*step,step};
    }
    return {time:origin+offset,step:duration};
  };
  return {transfer,start:mark(anchor),end:mark(anchor+2*duration),duration};
}
// Where a foot stands for the interval centred on `when`, in the stage's metres.
function footMark(actor,mode,when,s,stance,duration) {
  const at=blocking(mode,max(0,when),actor);
  const before=blocking(mode,max(0,when-.5*duration),actor), after=blocking(mode,max(0,when+.5*duration),actor);
  const c=cos(at.yaw), n=sin(at.yaw);
  // A sideways step lands wider by half the travel, so the body can pass
  // over the standing foot instead of dragging it along.
  const across=abs((after.x-before.x)*c-(after.z-before.z)*n);
  const width=s*min(max(stance*actor.scale,.05*actor.scale+.5*across),.2*actor.scale);
  at.footX=at.x+width*c;at.footZ=at.z-width*n;
  return at;
}
function footTarget(actor,mode,age,s,pose) {
  const {scale}=actor;
  // The supporting foot keeps its previous world-space mark until the
  // weight shifts. Sample the next mark while the other heel is raised.
  const {transfer,start:a,end:b,duration}=support(mode,age,s);
  const lift=sin(PI*transfer);
  const waiting=(actor.rain || actor.boat) && mode!=='end' && !actor.style;
  const atEase=pose.rest ? 1 : waiting ? 1-ease(age,0,.89) : 0;
  const start=footMark(actor,mode,a.time,s,.101+.021*atEase,a.step);
  const end=footMark(actor,mode,b.time,s,.101+.021*atEase,b.step);
  const turnStep=Math.atan2(sin(end.yaw-start.yaw),cos(end.yaw-start.yaw));
  const x=lerp(start.footX,end.footX,transfer);
  const z=lerp(start.footZ,end.footZ,transfer);
  const target=point(x-pose.x,0,z-pose.z).applyAxisAngle(vertical,-pose.yaw).divideScalar(scale);
  const stepping=min(1,4.5*hypot(end.x-start.x,end.z-start.z)+abs(turnStep));
  const waltz=pose.waltz;
  // The bumped boots belong to the marks, so a standing foot is not
  // pushed along the floor while the stumble comes and goes.
  target.z+=s*(.023+.026*atEase)+.065*lerp(start.trip||0,end.trip||0,transfer);
  target.y=.102+lift*Math.sqrt(duration/beat)*(.05*stepping+.017*waltz);
  // Last resort for a fast solo turn or a long approach. Inside these
  // limits the standing foot stays on its mark.
  target.x=s*clamp(target.x*s,.045,actor.rain ? .33 : .36);
  target.z=clamp(target.z,-.227,actor.rain ? .15 : .24);
  // A gown hides the ankle, so her standing foot may stay behind through
  // most of a spin. His boot is in plain view and keeps the tighter limit.
  const twist=actor.rain ? 1.15 : .52;
  const yaw=clamp(Math.atan2(sin(start.yaw+turnStep*transfer-pose.yaw),cos(start.yaw+turnStep*transfer-pose.yaw)),-twist,twist)+s*.11;
  return {target,yaw};
}

// During Rain's invitation drive the circlet from her head to the bowed
// guest's head in world space. Both hand targets follow the same arc.
function garland(rain,guest,age) {
  const {head,crown,root}=rain;
  const f=ease(age,takeCrown,placeCrown);
  const from=crown.getWorldPosition(point());
  const to=guest.crown.getWorldPosition(point());
  const position=from.lerp(to,f);
  position.y+=.16*sin(PI*f);

  const aim=head.getWorldQuaternion(new THREE.Quaternion()).invert();
  const other=guest.head.getWorldQuaternion(new THREE.Quaternion());
  if (age<placeCrown) {
    crown.quaternion.slerp(other.premultiply(aim),f);
    crown.position.copy(head.worldToLocal(position.clone()));
    crown.scale.setScalar(lerp(rain.root.userData.rain==='laurel'?.675:1,guest.scale/rain.scale,f));
  }
  // The recipient is bowing. Place both palms on the *tilted* rim rather
  // than letting the far edge drift out of reach as the guest rises.
  const current=age<placeCrown ? crown : guest.crown;
  const orientation=current.getWorldQuaternion(new THREE.Quaternion())
    .premultiply(root.getWorldQuaternion(aim).invert());
  const normal=point(0,1,0).applyQuaternion(orientation);
  const across=point(1,0,0).addScaledVector(normal,-normal.x).normalize();
  const forward=point().crossVectors(across,normal);
  // Follow the change of radius between the two wearers, including the
  // transition frame when the circlet becomes a child of the guest.
  const radius=rain.root.userData.rain==='laurel'?lerp(.675,guest.scale/rain.scale,f):1;
  const center=root.worldToLocal(position).addScaledVector(forward,-.066*radius);
  // The five-finger gloves extend inwards past the palm targets. Start
  // on the outer petals, with extra clearance for Rain's right fringe,
  // then close onto the rim as soon as it clears her hair.
  const liftOff=root.userData.rain==='laurel' ? 1-ease(f,.02,.34) : 0;
  center.addScaledVector(normal,.028*liftOff);
  return s=>center.clone().addScaledVector(across,s*(.157*radius+(s<0 ? .05 : .034)*liftOff));
}

function poseDancer(actor,t,mode,age,guest) {
  const {root,role,rain,boat,limbs,scale,hips,chest,spine,neck,head,eyes,mouth,locks,crown,coat}=actor;
  const p=blocking(mode,age,actor);
  const {side,phase,sway,waltz,spin,suspend,join,rest}=p;
  const couple=!!actor.style, flourish=p.flourish||0;
  const lift=sin(2*phase-.88);
  const roll=sin(phase-.37);
  const inhale=sin(t*1.71+side*.49)+.27*sin(t*3.4+side*.17);
  const glancing=sin(t*.74+side*.9);
  // They can be waiting for a choice indefinitely. Shift weight off the
  // front foot, look at each other, then carry the pose into the first step.
  const waiting=(rain || boat) && mode!=='end' && !couple;
  const atEase=rest ? 1 : waiting ? 1-ease(age,0,.89) : 0;
  const regard=ease(.66*sin(.81*t+1.7*side)+.34*sin(.48*t-1.29*side),-.15,.55);
  const fidget=.46*sin(1.41*t-.73*side)+.54*sin(.63*t+1.08*side);
  if(actor.fingers){
    const invite=max(p.invite||0,p.present||0,suspend,flourish,1-atEase);
    const contact=ease(join,.12,.95);
    const cup=contact*(mode==='boat' ? .125+.034*roll : .34+.054*roll);
    actor.fingers({time:t,shield:false,
      left:{open:.22*atEase+.71*invite*(1-contact),grip:cup*.74},
      right:{open:.15*atEase+.91*invite*(1-contact),grip:cup}});
  }
  const weight=lerp(.026*roll*waltz,side*.042+.021*glancing,atEase);
  const bob=sin(t*2.61+side*.84);
  const bow=(p.hesitate||0)+(p.trip||0)*.53;
  const nod=role==='guest' ? (p.accept||0) : 0;
  // Knees soften on one. The ribcage follows the rise on two and
  // three, then the turn catches up to the planted foot.
  const glance=p.gaze ?? p.hesitate ?? 0, settle=p.settle||0;
  hips.position.x=weight+.034*side*settle;
  hips.position.z=-.03*settle;
  root.position.set(p.x,0,p.z);
  root.rotation.y=p.yaw;
  if (crown) {
    const wearing=mode==='rain' && age>=placeCrown;
    const fitted=root.userData.rain==='laurel';
    crown.position.set(0,fitted?.137:.161,0);
    crown.quaternion.identity();
    crown.scale.setScalar(rain!==wearing ? (fitted?.675:1) : .0001);
  }
  const feet=limbs.map(({s})=>footTarget(actor,mode,age,s,p));
  hips.position.y=.895+.003*inhale-.024*waltz*(1-.87*lift)-.029*bow-.009*spin-.038*nod-.012*settle;
  for (let j=0; j<2; ++j) {
    const target=feet[j].target;
    const lateral=target.x-limbs[j].s*.095-hips.position.x;
    hips.position.y=min(hips.position.y,target.y+Math.sqrt(.799**2-lateral*lateral-(target.z-hips.position.z)**2));
  }
  spine.rotation.set(.014+.012*inhale+.18*bow+.41*nod+.016*flourish*side,.083*roll*waltz+.027*glancing,.072*sway+.026*side*inhale+weight);
  chest.rotation.set(.008+.015*bob-.025*lift*waltz,-.095*side*join-.065*sin(phase-.63)*waltz,.038*roll*waltz);
  spine.rotation.z-=atEase*side*.119;
  chest.rotation.y+=atEase*.077*side*(1-2*regard);
  const interest=-p.yaw*.36-side*.78*regard+.076*glancing;
  const look=lerp(-side*(.164+.089*cos(phase+.32)),interest,atEase);
  neck.rotation.set(0,look*.32,0);
  head.rotation.set((rain ? -.061 : .035)+.052*bob+.197*(glance+.53*(p.trip||0))+.075*spin+.124*nod,
    look*.68+.072*sin(t*1.35+side)-.118*side*flourish+.51*glance,-.064*side-.076*sway);
  if(p.teach)head.rotation.x+=side*.235*(1-p.finish);
  if(p.finish)head.rotation.y+=side*.28*p.finish;
  head.rotation.x+=atEase*((boat ? .24 : .129)*(1-regard)-.023*regard);
  head.rotation.z+=atEase*(.079*fidget+.056*side);
  // Distinct glances on the same beat. A bow or the invitation ending
  // cues a smile once, without resetting the dancer's blink clock.
  const smile=join>.6 || mode==='end' || (mode===role&&age<1.5);
  if(smile&&!actor.smiling)actor.expression.smile();
  actor.smiling=smile;
  const face=actor.expression.weights(t);
  eyes.scale.y=1-.92*face.blink*(1-face.smile)-.22*face.smile;
  mouth.scale.y=1+join*(.51+.3*cos(2*phase))+.22*face.smile;
  mouth.scale.x=1+.119*join+.031*inhale+.33*face.smile;
  actor.look?.refresh();
  if(boat&&actor.look){
    const pony=actor.mesh.skeleton.getBoneByName('KnightTail');
    if(pony)pony.rotation.set(.047*cos(phase),.105*sin(phase),.12*sin(phase*.5));
  }

  coat.rotation.set(.024*inhale+.056*spin+.039*roll*waltz,
    .052*sin(t*2.4)-.213*sin(phase-.68)*waltz-.26*spin,.067*roll*waltz+.013*bob);
  if (rain) coat.scale.set(1+.06*spin+.019*lift*waltz,1,1+.044*spin-.014*lift*waltz);
  if (locks) locks.rotation.set(.19+.115*bob+.286*spin,.224*sin(t*2.64)+.91*spin,.096*sway);
  if(root.userData.rain==='laurel')locks.rotation.set(.1+.072*bob+.19*spin,.15*sin(t*2.64)+.24*spin,.077*sway);
  const chestQ=spine.quaternion.clone().multiply(chest.quaternion);
  const offerCrown=rain && mode==='rain' && age<releaseCrown;
  const passing=offerCrown ? ease(age,.14,takeCrown)-ease(age,placeCrown,releaseCrown) : 0;
  const circlet=passing>0 && garland(actor,guest,age);
  for (let j=0; j<2; ++j) {
    const {s,thigh,knee,foot,arm,elbow,hand,shadow}=limbs[j];
    const {target,yaw}=feet[j];
    shadow.position.set(target.x,.009,target.z+.037);
    shadow.rotation.z=yaw;
    const offset=target.sub(hips.position).sub(thigh.position);
    reach(thigh,knee,offset,point(s*.11,0,1),.41,.39,hips.quaternion);
    foot.quaternion.copy(knee.quaternion).invert().multiply(inverse.copy(thigh.quaternion).invert())
      .multiply(rotation.setFromAxisAngle(vertical,yaw));

    // The invitation leads into the waltz and the open turn.
    const offer=rain && s===1;
    const glove=boat && s===1;
    const palm=point(s*(rain ? .418 : .301),.851+.02*bob,.116);
    if (offer) palm.set(.426,1.063+.021*bob,.414);
    if (glove) palm.set(.042,1.172+.019*bob,.246);
    if(atEase>0){
      // Rain rests a hand over the laurel clasp. Zhou cups her exposed
      // hand over the other wrist, brushing the shield on its cuff.
      const quiet=rain ? (offer
        ? point(-.043+.035*fidget,1.315+.034*fidget,.199+.011*inhale)
        : point(-.32+.016*fidget,.791+.019*inhale,.121-.039*glancing))
        : point(.026+s*.011+.031*fidget,1.027+.033*inhale+.028*fidget-s*.018,.263-.015*s);
      // The long chest curl swings past the clasp before her first step.
      if(offer&&root.userData.rain==='laurel'){quiet.x+=.012;quiet.z+=.017}
      palm.lerp(quiet,atEase);
    }
    if (suspend>0) {
      const wide=rain && spin>0;
      palm.lerp(point(s*(wide ? .685 : .403),wide ? 1.287+s*.112 : 1.035+.015*bob,wide ? .067 : .264),suspend);
    }
    if(p.clap!==undefined){
      palm.set(s*(.193-.157*p.clap),1.268+.058*p.clap,.354);
      if(s===1)palm.lerp(point(.617,1.338,.392),p.point);
    }
    if(p.solo!==undefined){
      const outside=s===side;
      const raised=outside?p.solo:0;
      palm.set(s*.328,.82,.12);
      if(!outside)palm.lerp(point(s*.42,1.19,.54),max(p.present,p.invite));
      palm.lerp(point(s*.68,1.274+.107*sin(phase),.08),p.solo);
      if(outside)palm.lerp(point(s*.526,1.692,.184),raised);
      if(p.finish)palm.lerp(point(s*.385,.862,.135),p.finish);
      if(p.teach&&!boat&&outside)palm.lerp(point(-.46,1.58,.237),ease(p.finish,.6,1));
    }
    const front=s===side;
    const hold=join*(p.hold ? p.hold[front ? 0 : 1] : 1);
    if (p.hold && hold<1) palm.set(...(front&&p.aloft || [s*p.free[0],p.free[1]+.012*bob,p.free[2]]));
    if (hold>0) {
      const reachZ=front ? (couple ? .351+.028*sway:.387+.025*sin(phase)) : -.241;
      const height=(front ? 1.304+.072*lift+.065*sway+.119*flourish : 1.166+.036*cos(phase)+.04*flourish)
        -(p.teach?.202:0);
      // Palm to palm. Each centre stays on its own side of the shared
      // point, a hand's thickness apart, instead of inside the other hand.
      const spot=point(side*.019,height,reachZ), lifted=p.grip?.[front ? 0 : 1];
      if (lifted) spot.lerp(point(lifted[0]+side*.019,lifted[1],lifted[2]),front ? p.raise : p.open);
      const move=point(p.midX-p.x,0,p.midZ-p.z).add(spot.applyAxisAngle(vertical,p.angle))
        .applyAxisAngle(vertical,-p.yaw).divideScalar(scale);
      palm.lerp(move,hold);
    }
    if (circlet) {
      // Lift each hand around the outside of its own shoulder. The straight
      // line to the rim runs through the joint and folds the elbow over.
      const around=sin(PI*passing);
      palm.lerp(circlet(s),passing);
      palm.x+=.13*s*around;palm.z+=.17*around;
    }
    const shoulder=point(s*actor.shoulder,.141,0).applyQuaternion(chestQ)
      .add(chest.position.clone().applyQuaternion(spine.quaternion)).add(spine.position).add(hips.position);
    const pole=point(s*(.81-.63*atEase),-.86-.36*atEase,-.72+1.1*passing+.37*atEase+(front ? p.raise||0 : 0));
    hand.rotation.set((glove ? -.22+.25*join : .03)+.12*inhale*(1-join),
      s*(.17+.25*join+.13*roll),s*(.068+.085*inhale*(1-join)));
    hand.rotation.z+=s*atEase*(offer ? .33 : boat ? -.25 : -.147);
    // Bend the wrist first, then solve to the centre of the palm. Without
    // this correction the grip slips as the wrists turn in opposite ways.
    const span=point(0,-.097,0).applyQuaternion(hand.quaternion).add(hand.position);
    reach(arm,elbow,palm.sub(shoulder),pole,.27,span.length(),chestQ);
    elbow.quaternion.multiply(rotation.setFromUnitVectors(span.normalize(),down));
    if(mode==='boat' && join>0){
      // One palm supports the other. Both wrists follow the same moving
      // frame through the turn. Unwind to free elbows during the stumble.
      const clasp=join;
      const tilt=s===side ? .36 : -.145;
      const facing=point(0,cos(tilt),sin(tilt));
      const along=point(side,0,0);
      const basis=new THREE.Matrix4().makeBasis(facing,along,point().crossVectors(facing,along));
      const frame=new THREE.Quaternion().setFromAxisAngle(vertical,p.angle-p.yaw);
      const wrist=new THREE.Quaternion().setFromRotationMatrix(basis).premultiply(frame);
      const contact=point(-s*.016,-.091,0).applyQuaternion(wrist);
      const target=palm.clone().addScaledVector(point(side,0,0).applyQuaternion(frame),-.006/scale)
        .addScaledVector(facing.applyQuaternion(frame),s*.006/scale).sub(contact);
      const oldArm=arm.quaternion.clone(),oldElbow=elbow.quaternion.clone();
      reach(arm,elbow,target,pole,.27,.259,chestQ);
      // Pronation belongs to the forearm. Roll it around the line to the
      // wrist, leaving the bend at the wrist without changing the contact.
      const parent=chestQ.clone().multiply(arm.quaternion).multiply(elbow.quaternion);
      wrist.premultiply(parent.invert());
      const roll=new THREE.Quaternion(0,wrist.y,0,wrist.w).normalize();
      elbow.quaternion.multiply(roll);
      hand.quaternion.slerp(wrist.premultiply(roll.invert()),clasp);
      arm.quaternion.slerp(oldArm,1-clasp);
      elbow.quaternion.slerp(oldElbow,1-clasp);
    }
    if(actor.shield&&s<0){
      // Rotate the grip as the forearm rises so the crest faces out.
      rotation.copy(chestQ).multiply(arm.quaternion).multiply(elbow.quaternion).invert();
      actor.shield.quaternion.setFromAxisAngle(vertical,-.19-.78*join).premultiply(rotation);
    }
  }
  if(root.userData.rain==='laurel'){
    // Lift the hem over the leading knee while leaving room for the back
    // foot. Measure both in hip space, after the two foot IK solves.
    let lead=0,trail=0;
    for(const {thigh,knee,foot} of limbs){
      const leg=axis.copy(knee.position).applyQuaternion(thigh.quaternion);
      const shin=bend.copy(foot.position).applyQuaternion(knee.quaternion).applyQuaternion(thigh.quaternion);
      lead=max(lead,leg.z);
      trail=max(trail,-leg.z-shin.z);
    }
    coat.rotation.x=.4*coat.rotation.x-.82*max(0,lead-.031)+.77*max(0,trail-.12);
    coat.scale.z*=1.22;
  }

}

function contactShadows() {
  const n=48, pixels=new Uint8Array(n*n*4);
  for (let j=0; j<n; ++j) for (let i=0; i<n; ++i) {
    const d=hypot(i+.5-n/2,j+.5-n/2)*2/n;
    pixels[4*(j*n+i)+3]=255*(1-ease(d,0,1))**2;
  }
  const map=new THREE.DataTexture(pixels,n,n);
  map.magFilter=map.minFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  const plane=new THREE.PlaneGeometry(2,2);
  function add(root,w,d,opacity) {
    const m=new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity});
    const mesh=new THREE.Mesh(plane,m);
    mesh.scale.set(w,d,1);
    mesh.rotation.x=-PI/2;
    mesh.position.y=.009;
    root.add(mesh);
    return mesh;
  }
  return {add,map,plane};
}

function releaseDancer({root,mesh,look,guestHead}) {
  look?.dispose();
  root.removeFromParent();
  if(guestHead){
    guestHead.geometry.dispose();
    guestHead.material.map.dispose();
  }
  mesh.skeleton.dispose();
  mesh.geometry.dispose();
  root.traverse(child=>child.material?.dispose());
}

export function createDance(scene,encore=null) {
  const shadow=contactShadows();
  // Pose the guest first so Rain can follow the current head position.
  const roles=encore==='teach'?['squire','rain','boat']:encore==='raid'?['rain','boat']:['guest','rain','boat'];
  const cast=roles.map(role=>dancer(role,scene,shadow.add));
  function update(t,mode='idle',age=0,beatsSinceEntry,steady=false) {
    if (Number.isFinite(beatsSinceEntry)) age=beatsSinceEntry*beat;
    for (const actor of cast) {
      actor.steady=steady;
      actor.root.visible=actor.role!=='guest' || mode==='boat' || mode==='rain';
      if (actor.root.visible) poseDancer(actor,t,mode,max(0,age),cast[0]);
    }
  }
  function dispose() {
    for (const actor of cast) releaseDancer(actor);
    shadow.map.dispose();
    shadow.plane.dispose();
  }
  update(0);
  return {update,dispose};
}

// Group-local contact shadows share one instanced draw per pair. Parent
// transforms remain entirely under the hall's control.
function pairShadows(group) {
  const shared=contactShadows(), shadows=[];
  const batch=new THREE.InstancedMesh(shared.plane,new THREE.MeshBasicMaterial({
    map:shared.map,transparent:true,opacity:.43,depthWrite:false
  }),6);
  batch.frustumCulled=false;
  batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(batch);
  return {
    add(parent,w,d){
      const stamp=new THREE.Object3D();
      stamp.scale.set(w,d,1);
      stamp.rotation.x=-PI/2;
      stamp.position.y=.009;
      shadows.push({parent,stamp});
      return stamp;
    },
    update(){
      for(let i=0;i<shadows.length;i++){
        const {parent,stamp}=shadows[i];
        stamp.updateMatrix();
        parent.updateMatrix();
        stamp.matrix.premultiply(parent.matrix);
        batch.setMatrixAt(i,stamp.matrix);
      }
      batch.instanceMatrix.needsUpdate=true;
    },
    dispose(){
      batch.removeFromParent();
      batch.dispose();
      batch.material.dispose();
      shared.map.dispose();
      shared.plane.dispose();
    }
  };
}

// Time is in seconds for blinking and breathing. beatTime counts the
// unwrapped beats of the score (with fractions) for all paired movement.
// `place(beat)` returns the pair's {x,z,yaw} on the floor for that beat. With
// it the group itself stays still and every foot is planted in hall space.
export function createCouple(scene,index,place=null) {
  if(!households[index]) throw new RangeError('Unknown ballroom couple');
  const root=new THREE.Group();
  root.name='waltz-'+index;
  scene.add(root);
  const shadow=pairShadows(root);
  const cast=['rain','boat'].map(role=>dancer(role,root,shadow.add,wardrobe(index,role==='rain')));
  for(const actor of cast) actor.place=place;
  function update(t,beatTime=t/beat){
    const age=(beatTime+stagger[index]+24)*beat;
    for(const actor of cast) poseDancer(actor,t+.381*index,'circle',age);
    shadow.update();
  }
  function dispose(){
    root.removeFromParent();
    for(const actor of cast) releaseDancer(actor);
    shadow.dispose();
  }
  update(0,0);
  return {root,update,dispose};
}
