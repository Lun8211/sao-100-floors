// ai_assisted: true · human_reviewed: true
// 054 王街槍騎・阿斯特。腳底原點，+Z 向前，單位 m。所有幾何為本層原創。
// 由戰鬥端提供動作與進度，本模組不控制傷害、位移及開門判定。
import * as T from 'three'

const {sin,cos,PI}=Math, clamp=t=>Math.min(1,Math.max(0,t))
const steel=0x47617d, ink=0x142034, black=0x080d19, silver=0xa8c5d3, ice=0xe3f6ff
const gold=0xf4ad3c, brass=0xa05a22, light=0xffe995, ruby=0xe33128, wine=0x671525
const ember=0xff731a
const up=new T.Vector3(0,1,0)
const point=(x,y,z)=>new T.Vector3(x,y,z)
const octa=new T.OctahedronGeometry()
const palette=new Map()

// Bake the ridges, inlay and trim into a single coloured mesh per joint.
class Plate {
  pos=[]
  col=[]
  tri(c,a,b,d){
    if(!palette.has(c))palette.set(c,new T.Color(c))
    const {r,g,b:blue}=palette.get(c)
    this.pos.push(...a,...b,...d)
    for(let i=0;i<3;i++)this.col.push(r,g,blue)
  }
  quad(c,a,b,d,e){this.tri(c,a,b,d);this.tri(c,a,d,e)}
  // Elliptic sections: y, half width, half depth, forward offset, lateral offset.
  // from/to limit the wall to an arc of the ring, counted from the front.
  shell(c,rows,n=12,from=0,to=n){
    let prev
    for(const [y,w,d=w,z=0,x=0] of rows){
      const ring=Array.from({length:n},(_,i)=>[x+w*sin(2*PI*i/n),y,z+d*cos(2*PI*i/n)])
      if(prev)for(let k=from;k<to;k++){
        const i=k%n,j=(k+1)%n
        this.quad(c,prev[i],prev[j],ring[j],ring[i])
      }
      prev=ring
    }
  }
  gem(c,x,y,z,w,h,d,tilt=0){
    const p=octa.attributes.position
    const at=i=>[x+p.getX(i)*w*cos(tilt)+p.getY(i)*h*sin(tilt),
      y+p.getY(i)*h*cos(tilt)-p.getX(i)*w*sin(tilt),z+d*p.getZ(i)]
    for(let i=0;i<p.count;i+=3)this.tri(c,at(i),at(i+1),at(i+2))
  }
  // Raised, bevelled relief. Also used to give both edges of the hook a visible profile.
  relief(c,edge,z,depth,outline){
    for(let i=0;i<outline.length;i++){
      const a=outline[i],b=outline[(i+1)%outline.length]
      this.quad(edge,[...a,z-depth],[...b,z-depth],[...b,z+depth],[...a,z+depth])
    }
    for(const ids of T.ShapeUtils.triangulateShape(outline.map(a=>new T.Vector2(...a)),[])){
      for(const side of [-1,1])this.tri(c,...ids.map(i=>[...outline[i],z+side*depth]))
    }
  }
  attach(parent,material,x=0,y=0,z=0){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.pos,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(this.col,3))
    geo.computeVertexNormals()
    const mesh=new T.Mesh(geo,material)
    mesh.position.set(x,y,z)
    mesh.castShadow=true
    parent.add(mesh)
    return mesh
  }
}

// Four finger lames closed round the shaft at the grip. They ride with the
// weapon, so the hand holds it whichever way the forearm turns.
function fist(p){
  for(let i=0;i<4;i++){
    const y=-.176+i*.09
    p.shell(i%2?steel:ink,[[y,.1],[y+.02,.172],[y+.064,.172],[y+.084,.1]],8)
  }
}

function createBossBody(){
  const p=new Plate()
  p.shell(ink,[[-.2,.4,.28],[0,.5,.3],[1.15,.76,.38],[1.67,.88,.41],[1.84,.31,.25]])
  for(let j=0;j<3;j++){
    const y=.18+j*.18, w=.646+j*.06
    p.shell(steel,[[y,w,.39],[y+.16,w+.05,.42],[y+.22,w,.4]])
    p.shell(silver,[[y,w,.395],[y+.04,w+.01,.405]])
  }
  p.shell(brass,[[-.04,.68,.48],[.17,.68,.48]])
  p.shell(wine,[[0,.69,.5],[.13,.69,.5]])
  p.shell(steel,[[.57,.55,.42],[1.09,.94,.59],[1.45,1,.55],[1.73,.54,.39]])
  p.shell(ink,[[1.53,.52,.45],[1.89,.66,.47],[1.9,.38,.34]])
  // One dark collar plate covers the seam where the cuirass and gorget cross.
  p.shell(ink,[[1.5,.97,.56],[1.6,.78,.5],[1.73,.63,.49]])
  p.shell(wine,[[1.64,.643,.417],[1.806,.661,.478]])
  p.shell(gold,[[1.8,.64,.47],[1.87,.67,.48]])
  // A gold laurel branch rises from the heart clasp on each side.
  for(const s of [-1,1]){
    for(let i=0;i<4;i++){
      p.gem(gold,s*(.23+.145*i),1.06+.1*i,.536-.048*i,.093,.235,.084,s*(.42+i*.1))
      p.gem(light,s*(.29+.15*i),1.01+.085*i,.531-.044*i,.049,.19,.078,s*1.47)
    }
    for(let i=0;i<3;i++){
      const y=-.07-i*.185
      p.shell(i===2?gold:steel,[[y-.21,.38,.43,0,s*(.47+i*.05)],[y,.34,.4,0,s*(.42+i*.05)]],8)
      p.shell(brass,[[y-.22,.39,.44,0,s*(.47+i*.05)],[y-.17,.39,.44,0,s*(.47+i*.05)]],8)
    }
  }
  p.gem(gold,0,1.22,.59,.225,.46,.121)
  p.gem(ruby,0,1.22,.675,.127,.257,.087)
  p.gem(light,0,.09,.5,.22,.25,.085)
  p.gem(brass,0,.09,.561,.116,.149,.05)
  for(const s of [-1,1]){
    p.gem(gold,s*.474,.41,.317,.04,.344,.055,s*.26)
    p.gem(gold,s*.453,-.317,.433,.031,.286,.031,s*.246)
    for(let i=0;i<3;i++)p.gem(light,s*(.36+.109*i),.084,.462-.076*i,.043,.041,.057)
  }
  p.gem(wine,0,-.369,.44,.38,.694,.12)
  p.gem(gold,0,-.468,.526,.125,.44,.034)
  return p
}

function helm(){
  const p=new Plate()
  p.shell(black,[[-.39,.26,.29],[0,.425,.45],[.29,.39,.42],[.45,.17,.22]])
  p.shell(steel,[[.065,.461,.49],[.31,.424,.451],[.48,.226,.275],[.535,0,0]])
  p.shell(gold,[[.068,.466,.495],[.13,.465,.495]])
  p.shell(steel,[[-.489,.094,.16,.24],[-.32,.32,.321,.105],[-.092,.43,.48]])
  // Cheek and nape plates close the dark band at the sides and back. The one
  // opening left is the visor, under a peaked brow with a dark underside.
  p.shell(steel,[[-.43,.3,.34],[-.17,.427,.462],[.067,.464,.494]],12,2,10)
  p.shell(silver,[[-.47,.305,.345],[-.415,.312,.353]],12,2,10)
  p.shell(steel,[[-.005,.478,.61],[.075,.466,.497]],12,10,14)
  p.shell(black,[[-.005,.478,.61],[0,.43,.455]],12,10,14)
  for(const s of [-1,1]){
    p.gem(ember,.193*s,-.023,.425,.045,.194,.067,s*1.32)
    p.gem(gold,s*.324,.037,.319,.097,.443,.113,s*.32)
    for(let i=0;i<4;i++){
      p.gem(gold,s*(.422+i*.049),.18+i*.085,.244-.119*i,.099,.262,.084,s*(.73-.105*i))
      p.gem(light,s*(.423+i*.049),.21+i*.085,.277-.119*i,.041,.177,.074,s*(.73-.105*i))
    }
    for(let i=0;i<3;i++)p.gem(ink,s*(.093+.055*i),-.217,.436-.013*i,.018,.093,.026,s*.18)
  }
  p.gem(light,0,.107,.468,.102,.386,.094)
  p.gem(ruby,0,.22,.53,.061,.11,.04)
  return p
}

function crest(){
  const p=new Plate()
  // Swept amber crest with a darker underside.
  for(let j=0;j<4;j++){
    const d=j*.096
    p.shell([wine,ruby,ember,gold][j],[
      [.39,.06,.07,-.07],[.621+d,.188,.238,-.23],
      [.64+d,.148,.205,-.62],[.42+d,.104,.173,-1.02],[.04+d,0,0,-1.4]],8)
  }
  return p
}

function pauldron(s){
  const p=new Plate()
  p.shell(ink,[[-.91,.19],[-.65,.264],[.18,.343]])
  for(let i=0;i<3;i++){
    const y=i*.194-.466,w=.433+.067*i,x=s*i*.045
    p.shell(i===2?steel:ink,[[y,w,w,0,x],[y+.254,w*.87,w*.87,0,x],[y+.468,.14,.15,0,x],[y+.5,0,0,0,x]])
    // Each lame turns out into a rolled rim over a dark underside, so the
    // three plates read as steps instead of one dome.
    p.shell(i===2?gold:silver,[[y-.07,w+.05,w+.05,0,x],[y-.015,w+.056,w+.056,0,x],[y+.03,w+.004,w+.004,0,x]])
    p.shell(black,[[y-.07,w+.05,w+.05,0,x],[y-.058,w-.05,w-.05,0,x]])
  }
  for(let j=0;j<3;j++)p.gem(gold,s*(.31+j*.139),.274-.061*j,.16,.118,.34,.119,s*(.33+.26*j))
  p.gem(light,s*.079,.111,.508,.162,.245,.081)
  p.gem(wine,s*.079,.116,.55,.069,.15,.065)
  return p
}

function bracer(){
  const p=new Plate()
  p.shell(steel,[[0,.17],[.2,.272],[.759,.207],[.873,.183]])
  p.shell(gold,[[.118,.273],[.24,.285],[.263,.259]])
  p.shell(silver,[[.67,.23],[.729,.231]])
  p.shell(black,[[.709,.161],[.824,.22],[1.07,.188],[1.123,0]])
  for(let i=0;i<4;i++)p.shell(i===0?gold:steel,[[.831+i*.066,.208],[.855+i*.066,.234],[.886+i*.066,.206]],8)
  p.gem(silver,0,1.101,0,.164,.052,.164)
  return p
}

function glaive(){
  const p=new Plate()
  p.shell(ink,[[-1.93,0],[-1.714,.077],[3.14,.077]],8)
  for(const y of [-1.79,-1.536,-.38,.33,1.68,2.63,2.84]){
    p.shell(gold,[[y,.078],[y+.034,.103],[y+.107,.103],[y+.129,.079]],8)
  }
  p.gem(gold,0,3.154,0,.31,.57,.158)
  for(const s of [-1,1]){
    p.gem(gold,s*.245,3.117,0,.115,.435,.109,s*.61)
    p.gem(light,s*.44,3.325,0,.064,.25,.066,s*.18)
  }
  p.shell(silver,[[3.21,0],[3.81,.345,.164],[5.28,0]],4)
  p.gem(ice,0,4.07,.082,.107,1.078,.086)
  p.gem(ruby,0,3.27,.131,.103,.269,.088)
  fist(p)
  return p
}

function handle(){
  const p=new Plate()
  p.shell(brass,[[-.56,0],[-.392,.093],[.59,.093]])
  p.gem(gold,0,.405,0,.353,.121,.148)
  fist(p)
  return p
}
function sickle(){
  const p=new Plate()
  p.relief(silver,ice,0,.088,[[-.105,.42],[.195,.42],[.362,1.363],[.281,1.716],[-.108,1.947],[-.522,1.857],[-.872,1.404],[-.413,1.566],[-.198,1.506],[-.084,1.329]])
  p.relief(gold,brass,0,.106,[[.079,.44],[.239,.44],[.411,1.43],[.32,1.768],[-.107,2.002],[-.507,1.885],[-.093,1.807],[.152,1.659],[.224,1.349]])
  p.gem(gold,.038,.827,0,.117,.466,.153)
  p.relief(ice,silver,0,.094,[[-.084,.51],[.034,1.304],[-.076,1.561],[-.426,1.692],[-.737,1.487],[-.413,1.566],[-.198,1.506],[-.084,1.329]])
  p.gem(gold,.038,1.662,0,.118,.146,.16)
  p.gem(ruby,0,.458,.104,.117,.16,.071)
  return p
}

function leg(){
  const p=new Plate()
  p.shell(ink,[[-1,.183],[-.4,.324],[0,.314]])
  p.shell(steel,[[-.86,.216],[-.403,.324],[-.2,.293]])
  p.shell(silver,[[-.819,.241],[-.748,.265]])
  return p
}
function greave(){
  const p=new Plate()
  p.shell(steel,[[-.892,.166],[-.43,.228,.246],[-.183,.25,.263],[.072,.178,.164]])
  p.gem(gold,0,-.471,.19,.075,.459,.092)
  p.gem(silver,0,0,.167,.298,.349,.227)
  p.gem(ink,0,0,.248,.196,.224,.179)
  p.gem(gold,0,0,.364,.103,.16,.113)
  return p
}
function foot(){
  const p=new Plate()
  p.shell(ink,[[0,.253,.468,.172],[.111,.253,.468,.172],[.232,.235,.41,.143],[.346,.179,.24]])
  p.shell(gold,[[.083,.259,.479,.169],[.143,.256,.47,.169]])
  p.shell(steel,[[.128,.236,.293,.35],[.238,.204,.214,.291],[.318,.13,.131,.181]])
  return p
}

function cloak(){
  const p=new Plate()
  const at=(i,y)=>{
    const u=(i-16)/16
    return [u*(1.056+y*1.148),1.67-y*(3.306-.463*u*u),-.307-y*1.051+u*u*.272+(.052+y*.117)*cos(i*PI/2)]
  }
  for(let i=0;i<32;i++){
    let prev=0
    for(const y of [.24,.49,.72,.921,.948,1]){
      const c=i===0||i===31||y===.948?gold:(i%4===1?wine:ruby)
      p.quad(c,at(i,prev),at(i+1,prev),at(i+1,y),at(i,y))
      prev=y
    }
  }
  return p
}

const ease=t=>{const x=clamp(t);return x*x*(3-2*x)}
// Reach the centre on the damage frame. The brief stop keeps the contact
// visible even if a display samples just after 70% of the swing.
export const hookArc=p=>.5*ease((p-.59)/.11)+.5*ease((p-.71)/.10)
// Readable secondary motion, all pure curves of the move's own progress so
// 30, 60 and 120 Hz draw the same pose. None of it feeds the weapon chain.
const sweep=p=>hookArc(p)*(1-ease((p-.812)/.188))
const gather=p=>ease((p-.07)/.45)*(1-ease((p-.6)/.1))
const settle=(p,from)=>{const k=clamp((p-from)/(1-from));return sin(2*PI*k)*(1-k)}

const align=(joint,x,y,z)=>joint.quaternion.setFromUnitVectors(up,point(x,y,z).normalize())

export function createLancer(){
  const root=new T.Group()
  root.name='Aster, Knight of the Laurel Gate'
  const armor=new T.MeshStandardMaterial({vertexColors:true,metalness:.36,roughness:.37,side:T.DoubleSide})
  const body=createBossBody().attach(root,armor)
  const head=helm().attach(body,armor,0,2.237,0)
  const trim=armor.clone(), blades=[armor.clone(),armor.clone()]
  const plume=crest().attach(head,trim)
  const velvet=armor.clone()
  velvet.metalness=.025;velvet.roughness=.89
  for(const steel of blades){steel.metalness=.42;steel.roughness=.275}
  const cape=cloak().attach(body,velvet)
  const cloth=cape.geometry.attributes.position,folds=cloth.array.slice()
  const limbs=[-1,1].map(s=>{
    const shoulder=pauldron(s).attach(body,armor,s*1.055,1.483)
    const arm=bracer().attach(body,armor)
    const weapon=(s<0?glaive():handle()).attach(body,blades[s<0?0:1])
    const thigh=leg().attach(root,armor), shin=greave().attach(root,armor), shoe=foot().attach(root,armor)
    shoe.rotation.y=s*.206
    return {s,shoulder,arm,weapon,thigh,shin,shoe}
  })
  limbs[0].weapon.name='lance'
  limbs[1].weapon.name='hook'
  limbs[1].weapon.scale.y=1.18
  const blade=sickle().attach(limbs[1].weapon,blades[1])
  blade.name='hook blade'
  // Keep the strike intact when the camera fades an intervening pauldron.
  for(const part of [limbs[0].weapon,limbs[1].weapon,blade])part.userData.weapon=true
  const fragments=new Plate(),centers=[]
  for(let i=0;i<120;i++){
    const a=i*2.4,r=1+(i%6)*.21
    const center=[sin(a)*r,sin(i*17)*1.77,cos(a)*r]
    centers.push(center)
    fragments.gem([gold,ice,ember][i%3],...center,.045,.152,.056,a)
  }
  const shards=fragments.attach(root,armor)
  const crystal=shards.geometry.attributes.position,shape=crystal.array.slice()
  shards.castShadow=false
  shards.frustumCulled=false

  function update(t,dt,{move='idle',phase=1,progress=0,hit=0,watch=0,tether=0}={}){
    const p=clamp(progress),rage=clamp((phase-1)*.5)
    const wind=ease(p/.57)*(1-ease((p-.82)/.18))
    const swing=ease((p-.61)/.09)*(1-ease((p-.768)/.232))
    const load=move==='thrust'?wind:0, stab=move==='thrust'?swing:0
    const draw=move==='hook'?wind:0, cut=move==='hook'?sweep(p):0
    // Thrust: the rear shoulder climbs before the lance leaves. Hook: the
    // near shoulder opens sideways. The cloak hem repeats both a beat later.
    const shrug=move==='thrust'?gather(p):0, spread=move==='hook'?gather(p):0
    const shrugHem=move==='thrust'?gather(p-.09):0
    // A pinned hook holds its progress still, so the hem settles instead of hanging mid-swing.
    const drag=move==='hook'?(sweep(p)-sweep(p-.09))*(1-tether):0
    const kick=move==='thrust'?settle(p,.7):0, snap=move==='hook'?settle(p,.812):0
    // Last stretch of the break: lance butt on the floor, shoulders climbing.
    // Driven by the window's relative progress, so 5.6 s and 6.6 s read alike.
    const rise=move==='stun'?ease((p-.72)/.16):0, plant=rise*(1-ease((p-.95)/.05))
    const dodge=move==='cross'?sin(p*PI):0
    const dead=move==='dead'?p:0
    const guard=move==='guard'||move==='stun'?1:0
    const kneel=move==='stun'?ease(p/.057)*(1-ease((p-.95)/.05)):move==='dead'?1:0
    const breath=sin(t*(2.2+rage))*.03
    const flash=clamp(Number(hit)||0)
    armor.emissive.setRGB(flash*.68+dead*dead,flash*.172+dead*dead*.55,.01+flash*.067)
    velvet.emissive.copy(armor.emissive)
    trim.emissive.copy(armor.emissive)
    trim.emissive.r+=rage*.693
    // Above a crowd only the helm shows. The thrust tucks the chin and lays
    // the crest flat; the hook cocks the head and stands the crest up.
    plume.scale.set(1+rage*.236,(1+rage*.254)*(1-.3*load+.36*draw),(1+rage*.278)*(1+.16*load))
    plume.rotation.y=.12*sin(2.1*t)-.13*cut
    const flare=(metal,cue)=>{
      metal.emissive.copy(armor.emissive)
      metal.emissive.r+=cue*1.53
      metal.emissive.g+=cue*.346
    }
    flare(blades[0],load)
    flare(blades[1],draw)
    const glint=draw*Math.pow(Math.max(0,1-Math.abs(p-.52)*7),2)
    blades[1].emissive.g+=.94*glint
    blades[1].emissive.b+=.59*glint
    // The post holds the hook while the knight strains backwards.
    const lunge=draw*sin(PI*cut)*(1-tether)
    // Broken, the weight settles back over the rear knee: hips sit back,
    // shoulders hang and the helm bows, until the lance is planted to rise.
    const slump=kneel*(1-rise)*(1-dead)
    const torsoY=2.09+breath-kneel*.875-.21*load-.14*draw-.19*dodge-.22*lunge+.15*rise*kneel
    body.position.set(.297*dodge,torsoY,.87*stab-.229*load+.232*cut+1.21*lunge-.24*slump)
    body.rotation.set(.063+(.43-.2*rise)*kneel+.24*stab+.18*dodge+.337*lunge-flash*.14-.169*tether,
      -.1-.28*load+.83*stab+.39*draw-1.17*cut,.072*dodge-.13*kneel,'YXZ')
    const passing=move==='stun'?1-ease(p/.225):guard
    const glance=Math.min(.69,Math.max(-.69,watch))
    head.rotation.set(.078+(.236-.26*rise)*kneel-.11*stab+.123*passing+.13*slump+.16*load,
      -body.rotation.y*.611+glance*passing,.041*sin(t)-.083*passing+.2*draw)
    // Anchor the fold at the shoulders. The hem, further back, follows a beat later.
    for(let i=0;i<folds.length;i+=3){
      const u=folds[i],h=(1.67-folds[i+1])/3.3
      const ripple=sin((2+rage)*t-h*4+u)
      // The lance-side shoulder carries its half of the cloak up; the hem trails.
      const hang=clamp(-u/1.1)*(1-h)*(shrug+(shrugHem-shrug)*h)
      cloth.array[i]=u+h*(.162*ripple+u*(.16*rage+.182*dodge+.13*spread)-1.5*drag*h)
      cloth.array[i+1]=folds[i+1]+h*(.66*kneel+.17*load+.16*rage+.12*ripple)+.3*hang
      cloth.array[i+2]=folds[i+2]+h*(.224*ripple-.689*stab-.541*dodge-.083*rage)
    }
    cloth.needsUpdate=true
    cape.geometry.computeVertexNormals()
    const local=body.quaternion.clone().invert()
    for(const {s,shoulder,arm,weapon,thigh,shin,shoe} of limbs){
      const right=s<0
      shoe.position.set(s*(.636+.175*dodge),0,s*.294+(right?-.77*kneel:.41*kneel+.389*stab+1.017*lunge))
      thigh.position.copy(body.position)
      thigh.position.x+=s*.412
      const ankle=shoe.position.clone().add(point(0,.231,0))
      const axis=ankle.clone().sub(thigh.position)
      const reach=axis.length()
      const bend=point(s*.17,0,1)
      axis.normalize()
      bend.addScaledVector(axis,-bend.dot(axis)).normalize()
      shin.position.lerpVectors(thigh.position,ankle,.527)
      shin.position.addScaledVector(bend,Math.sqrt(Math.max(.01,1-reach*reach*.277)))
      const seat=(part,target,len)=>{
        const v=part.position.clone().sub(target)
        part.scale.y=v.length()/len
        part.quaternion.setFromUnitVectors(up,v.normalize())
      }
      if(right)shin.position.y=Math.max(.488,shin.position.y)
      seat(thigh,shin.position,1)
      seat(shin,ankle,.892)

      const raise=right?load:draw
      const strike=right?stab:cut+.437*lunge
      const tuck=right?0:guard
      shoulder.rotation.set(-.14-.15*raise-.97*strike+.43*tuck,0,s*(.266+(right?.254:.724)*raise+.129*dodge-.077*tuck))
      shoulder.position.set(s*1.055,1.483,0)
      arm.scale.y=1
      arm.position.set(0,-.739,0).applyQuaternion(shoulder.quaternion).add(shoulder.position)
      const v=point(s*(.176-.049*rage)-.86*cut*(right?0:1)-.653*tuck,
        -.31+.184*rage+.3*raise-.213*tuck-.229*kneel-.363*cut,
        .838-.45*raise+.68*strike).normalize()
      align(arm,v.x,v.y,v.z)
      weapon.position.copy(arm.position).addScaledVector(v,.927)
      if(right){
        // Lock the knight's thrust to the centre of the 8 m lane even as his torso turns.
        const target=point(0,1.098,8).sub(body.position).applyQuaternion(local).sub(weapon.position).normalize()
        const pose=point(-.701+.166*dodge-.21*passing,.491-.324*kneel-rage*.049-.29*passing,-.126+.847*kneel)
        const axis=pose.normalize().lerp(target,load).normalize()
        if(plant){
          // Stand the shaft on its butt, 1.93 m below the grip, ahead of the hand.
          // The head leans out and back, clear of the helm.
          const hand=weapon.position.clone().applyQuaternion(body.quaternion).add(body.position)
          const drop=Math.min(hand.y,1.93), out=Math.sqrt(1.93*1.93-drop*drop)
          axis.lerp(point(-.12*out,drop,-.99*out).applyQuaternion(local).normalize(),plant).normalize()
        }
        align(weapon,axis.x,axis.y,axis.z)
      }else{
        // A lowered, backward hook frees the sword arm of the incoming partner.
        const axis=point(.591,.787-rage*.22,.229).normalize()
        if(tuck)axis.lerp(point(.675,-.835,.018),tuck)
        if(draw){
          const arc=1.445-cut*2.89
          const target=point(5.6*sin(arc),1.35,5.6*cos(arc)).sub(body.position)
          target.applyQuaternion(local).sub(weapon.position).normalize()
          axis.lerp(target,draw)
        }
        align(weapon,axis.x,axis.y,axis.z)
      }
      // The pauldron and upper arm move after the weapon is placed. The forearm
      // re-aims at the unchanged grip, so reach and contact frames stay exact.
      const lead=right?shrug:spread, rest=right?spread:shrug, jolt=right?kick:snap
      const lift=point(s*(right?.04:.2)*lead-s*.05*rest,(right?.26:.07)*lead-.07*rest+.07*jolt+.11*rise*kneel-.1*slump,-.12*lead)
      if(lift.lengthSq()){
        shoulder.position.add(lift)
        shoulder.rotation.z+=s*(.2*lead-.1*rest+.06*jolt)
        const grip=weapon.position.clone().sub(arm.position.add(lift))
        arm.scale.y=grip.length()/.927
        align(arm,grip.x,grip.y,grip.z)
      }
    }
    const burst=ease((dead-.192)/.795)
    shards.visible=burst>0&&burst<1
    shards.position.y=2+2.25*burst
    shards.rotation.y=burst
    if(shards.visible){
      // Scatter the golden leaves outward and let each one dwindle on its own path.
      const span=octa.attributes.position.count*3
      for(let j=0;j<centers.length;j++){
        const scale=ease(burst*8)*(1-ease((burst-.47+j%5*.044)/.53))
        for(let i=0;i<span;i++){
          const c=centers[j][i%3],k=j*span+i
          crystal.array[k]=c*(1+1.252*burst)+(shape[k]-c)*scale
        }
      }
      crystal.needsUpdate=true
    }
    for(const part of root.children){
      if(part===shards)continue
      part.visible=burst<.685
      const size=1-ease(burst/.685)
      part.scale.x=part.scale.z=size
      if(part===body||part===limbs[0].shoe||part===limbs[1].shoe)part.scale.y=size
      else part.scale.y*=size
    }
  }
  function dispose(){
    root.traverse(o=>o.geometry?.dispose())
    for(const m of [armor,velvet,trim,...blades])m.dispose()
    root.removeFromParent()
  }
  update(0,0)
  return {root,update,dispose,hook:limbs[1].weapon,blade}
}
