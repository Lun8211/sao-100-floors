// MIT · ai_assisted: true · human_reviewed: true
// 月桂王街、月桂宮正殿、花庭甲。座標為公尺，生物面向 +Z。
import * as T from 'three'

const PI = Math.PI, TAU = 2 * PI, { sin, cos, max } = Math
const AZ = [PI/2, 0, 0]
const black = 0x181c37, slate = 0x46486b, blue = 0x2b5967, bronze = 0xb17848
const gold = 0xf4c878, jade = 0x137360, ember = 0xffb25b, cream = 0xffe49a
const vec = (x,y,z) => new T.Vector3(x,y,z)

function joint(parent, x=0, y=0, z=0) {
  const g = new T.Group()
  g.position.set(x,y,z)
  parent.add(g)
  return g
}

// One indexed buffer per rigid piece. Primitives never enter the scene individually.
// Reuse only CPU templates. Every renderable and texture belongs to the floor.
const cube = new T.BoxGeometry()
const round = new T.SphereGeometry(1,16,10)
const peg = new T.CylinderGeometry(1,1,1,8)
// A 64-triangle bead for studs a few centimetres wide.
const stud = new T.SphereGeometry(1,8,5)
const up = vec(0,1,0)
class Part {
  positions = []
  indices = []
  normals = []
  colors = []
  pose = new T.Matrix4()

  add(shape, color, x,y,z, w=1,h=1,d=1, rotation) {
    const world = new T.Matrix4().compose(vec(x,y,z),
      rotation?.isQuaternion ? rotation : new T.Quaternion().setFromEuler(new T.Euler(...(rotation || []))),
      vec(w,h,d)).premultiply(this.pose)
    const normals = new T.Matrix3().getNormalMatrix(world)
    const base = this.positions.length / 3
    const v = vec(), c = new T.Color(color)
    const attr = shape.attributes
    for (let i = 0; i < attr.position.count; ++i) {
      v.fromBufferAttribute(attr.position,i).applyMatrix4(world)
      this.positions.push(v.x,v.y,v.z)
      v.fromBufferAttribute(attr.normal,i).applyMatrix3(normals).normalize()
      this.normals.push(v.x,v.y,v.z)
      this.colors.push(c.r,c.g,c.b)
    }
    if (shape.index) {
      const ids = shape.index.array
      for (let i = 0; i < ids.length; ++i) this.indices.push(base + ids[i])
    } else {
      for (let i = 0; i < attr.position.count; ++i) this.indices.push(base + i)
    }
  }
  box(...args) { this.add(cube,...args) }
  oval(...args) { this.add(round,...args) }
  tube(color,x,y,z,r,h,rot,top=r,n=12) {
    if (top===r && n===8) this.add(peg,color,x,y,z,r,h,r,rot)
    else this.add(new T.CylinderGeometry(top,r,h,n),color,x,y,z,1,1,1,rot)
  }
  band(color,x,y,z,r,thick,rot,sides=24) {
    this.add(new T.TorusGeometry(r,thick,6,sides),color,x,y,z,1,1,1,rot)
  }
  bar(color,x,y,z,a,b,c,r,top=r) {
    const axis = vec(a-x,b-y,c-z), len=axis.length()
    this.tube(color,(x+a)/2,(y+b)/2,(z+c)/2,r,len,
      new T.Quaternion().setFromUnitVectors(up,axis.normalize()),top,8)
  }
  // Folded fabric and leaded panes are shallow quads, without boxed side walls.
  panel(color,a,b,c,d,tones=[1,1,1,1]){
    const base=this.positions.length/3, tint=new T.Color(color)
    const points=(d?[a,b,c,d]:[a,b,c]).map(v=>vec(...v).applyMatrix4(this.pose))
    const normal=vec().subVectors(points[1],points[0])
      .cross(vec().subVectors(points[2],points[0])).normalize()
    for(let i=0;i<points.length;i++){
      this.positions.push(...points[i].toArray())
      this.normals.push(normal.x,normal.y,normal.z)
      this.colors.push(tint.r*tones[i],tint.g*tones[i],tint.b*tones[i])
    }
    this.indices.push(base,base+1,base+2)
    if(d)this.indices.push(base,base+2,base+3)
  }
  // Cut plates in the local XY plane with a small highlight on the rim.
  plate(color,points,z,depth,edge=.025) {
    const path = new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))
    const geo = new T.ExtrudeGeometry(path, {depth,bevelEnabled:!!edge,bevelThickness:edge,bevelSize:edge,bevelSegments:1})
    this.add(geo,color,0,0,z)
  }
  bake(parent,material,casts=true) {
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    if (material.map) {
      const uv = new Float32Array(this.positions.length/3*2)
      for(let i=0,j=0;i<this.positions.length;i+=3){
        const x=this.positions[i], y=this.positions[i+1], z=this.positions[i+2]
        uv[j++]=(x+.71*z)/2.15
        uv[j++]=(y+.49*z)/2.15
      }
      g.setAttribute('uv',new T.BufferAttribute(uv,2))
    }
    g.setIndex(this.indices)
    g.computeBoundingSphere()
    const mesh = new T.Mesh(g,material)
    mesh.castShadow = casts
    mesh.receiveShadow = !material.isMeshBasicMaterial
    parent.add(mesh)
    return mesh
  }
}
function enamel(roughness=.46, metalness=.36, map=null) {
  return new T.MeshStandardMaterial({vertexColors:true,roughness,metalness,map})
}
function luminous() { return new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}) }
function pattern(width,height,draw) {
  const c=document.createElement('canvas')
  c.width=width; c.height=height
  draw(c.getContext('2d'),width,height)
  const texture=new T.CanvasTexture(c)
  texture.colorSpace=T.SRGBColorSpace
  return texture
}

// Veining on the palace marble. Each scene owns its texture.
function marble() {
  const texture=pattern(256,256,(c,w,h)=>{
    let seed=823
    const rand=()=>((seed=seed*16807%2147483647)/2147483647)
    const img=c.createImageData(w,h)
    for(let y=0,i=0;y<h;y++) for(let x=0;x<w;x++){
      const a=x/w*TAU,b=y/h*TAU
      const grain=238+8*sin(a*2+b*4)*cos(b*3)+5*cos(8*b+sin(4*a))+20*(rand()-.5)
      img.data[i++]=grain;img.data[i++]=grain;img.data[i++]=grain;img.data[i++]=255
    }
    c.putImageData(img,0,0)
    for(let i=0;i<380;i++) {
      c.fillStyle=i%2?'#60443754':'#ffffffcc'
      c.fillRect(rand()*w,rand()*h,rand()**5*34+1,.25+rand())
    }
  })
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  return texture
}

function glints(parent,coords,color,size,opacity) {
  const map=pattern(96,96,c=>{
    const g=c.createRadialGradient(48,48,0,48,48,48)
    g.addColorStop(0,'#ffffffff');g.addColorStop(.18,'#ffffff89')
    g.addColorStop(.47,'#ffffff30');g.addColorStop(1,'#ffffff00')
    c.fillStyle=g;c.fillRect(0,0,96,96)
  })
  const effect=new T.Points(new T.BufferGeometry().setFromPoints(coords),
    new T.PointsMaterial({color,size,map,transparent:true,opacity,blending:T.AdditiveBlending,
      depthWrite:false,toneMapped:false,fog:false}))
  parent.add(effect)
  return effect
}

function footprint(parent,w,d) {
  const map=pattern(96,96,c=>{
    const g=c.createRadialGradient(48,48,0,48,48,48)
    g.addColorStop(0,'#0a0b10e6'); g.addColorStop(.56,'#110f15a0'); g.addColorStop(1,'#15151a00')
    c.fillStyle=g; c.fillRect(0,0,96,96)
  })
  const m=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({
    map, transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2
  }))
  m.rotation.x=-PI/2; m.position.y=.024
  parent.add(m)
  return m
}

// A folded elytron, from its dark hinge to its ivory tip. Both silhouettes
// reuse one indexed shape and one instanced draw, hidden between attacks.
function petalMesh(root,count){
  const g=new T.BufferGeometry(),points=[],colors=[],index=[]
  const rim=new T.Color(0xffecad),rose=new T.Color(0xe73d79),tip=new T.Color(0xffcedb)
  const ribs=[-1,-.87,-.08,0,.08,.87,1]
  for(let j=0;j<=10;j++){
    const v=j/10,w=.028+.285*sin(PI*v)**.7
    for(const [i,u] of ribs.entries()){
      const k=points.length/3
      points.push(u*w,.145*sin(PI*v)+.075*v**3-.27*w*Math.abs(u),v)
      const c=Math.abs(u)===1||!u?rim:rose.clone().lerp(tip,v*v)
      const light=(.45+.64*v)*(u<0?.85:1)
      colors.push(c.r*light,c.g*light,c.b*light)
      if(i&&j)index.push(k-8,k-1,k,k-8,k,k-7)
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(index);g.computeVertexNormals()
  const mat=enamel(.43,.16);mat.side=T.DoubleSide
  const petals=new T.InstancedMesh(g,mat,count)
  petals.frustumCulled=false;root.add(petals)
  return petals
}
function shellFan(root){
  const petals=petalMesh(root,8),arm=new T.Object3D()
  petals.visible=false
  return (bloom,impact,fold,lunge)=>{
    petals.visible=bloom>0||impact>0||fold>0
    if(!petals.visible)return
    petals.count=fold?4:8
    for(let i=0;i<petals.count;i++){
      const s=i%2?1:-1
      if(fold){
        const high=i<2
        arm.position.set(s*(high?.235:.34),high?.59:.45,-.51-.07*fold)
        arm.rotation.set(high?.045:-.028,s*(high?-.14:-.19),s*(high?.48:1.24),'YXZ')
        arm.scale.set(.91*fold,1,(high?1.56:1.38)*Math.sqrt(fold))
      }else{
        // Through the wind-up the eight petals gather into two wings that swing
        // out from the back, so the opening angle reads from the front without
        // colour. They spread back to the even ring while pressing down.
        const ring=i*TAU/8+PI/8,out=impact?1-impact:0
        const side=i<4?PI/2:3*PI/2,wing=PI+(side+(ring-side)*.55-PI)*bloom
        const a=wing+(ring-wing)*(impact?1:lunge)
        const radius=.19+(impact?out*1.61:0)
        // Odd petals form a longer, lower skirt. The inner tips dip first and
        // the skirt follows, so both rings are flat on the landing tick.
        const skirt=i%2*bloom,dip=impact?lunge:T.MathUtils.smoothstep(lunge,.36*(i%2),.64+.36*(i%2))
        arm.position.set(radius*sin(a),.6+(.13*bloom-.08*skirt)*(1-dip)+.44*sin(PI*out)-.39*out,radius*cos(a)-.10)
        arm.rotation.set((-.2-.39*bloom+.24*skirt)*(1-dip)*(1-out),a,s*(.13+out*.72),'YXZ')
        const size=impact?impact**1.55:Math.sqrt(bloom)
        arm.scale.set(1.13*size,size,(1.21+.16*dip+.13*skirt*(1-dip))*size)
      }
      arm.updateMatrix();petals.setMatrixAt(i,arm.matrix)
    }
    petals.instanceMatrix.needsUpdate=true
  }
}

// The same ribbed petals tile the bundle. Their centres spin one radian
// per radius travelled, then scatter from the point of contact.
export function createPetalBall(){
  const root=new T.Group(),core=new Part(),count=34
  core.oval(0xb42758,0,0,0,.51,.51,.51)
  const seed=core.bake(root,enamel(.71,.12)),petals=petalMesh(root,count)
  const arm=new T.Object3D(),axis=vec(1,0,0),turn=new T.Quaternion()
  const tiles=Array.from({length:count},(_,i)=>{
    const az=i*2.399963,lat=Math.acos(1-2*(i+.5)/count)
    const n=vec(sin(az)*sin(lat),cos(lat),cos(az)*sin(lat))
    arm.quaternion.setFromUnitVectors(up,n)
    arm.rotateY(az+.72);arm.rotateX(.31)
    const base=vec(0,0,-.27).applyQuaternion(arm.quaternion).addScaledVector(n,.53)
    return {az,base,q:arm.quaternion.clone()}
  })
  return {root,update(roll,scatter,size){
    root.visible=size>.01&&scatter<1
    if(!root.visible)return
    turn.setFromAxisAngle(axis,roll)
    root.scale.setScalar(size)
    seed.visible=scatter<.3
    seed.scale.setScalar(Math.max(.01,1-3*scatter))
    for(let i=0;i<count;i++){
      const {az,base,q}=tiles[i],d=scatter*(.73+.33*(i%4))
      arm.position.copy(base).applyQuaternion(turn)
      arm.quaternion.multiplyQuaternions(turn,q)
      if(scatter){
        arm.position.x+=sin(az)*d
        arm.position.y+=sin(scatter*PI)*(.53+.25*(i%4))-.65*scatter
        arm.position.z+=cos(az)*d
        arm.rotateZ(scatter*az*.22)
      }
      arm.scale.set(.92,.74,.62).multiplyScalar(1-scatter)
      arm.updateMatrix();petals.setMatrixAt(i,arm.matrix)
    }
    petals.instanceMatrix.needsUpdate=true
  }}
}

// The rushing beetle sets both front tarsi together. A pale lower blade
// traces the grass line even against the much darker body.
function diggingLegs(root,material){
  const pair=new Part()
  for(const s of [-1,1]){
    const hip=[s*.21,.31,.21],knee=[s*.59,.49,.55],ankle=[s*.74,.067,.86]
    pair.bar(black,...hip,...knee,.089,.067)
    pair.bar(blue,...knee,...ankle,.084,.047)
    pair.bar(gold,s*.59,.51,.607,s*.75,.083,.894,.054,.032)
    pair.bar(cream,...ankle,s*.62,.024,1.13,.066,.022)
    const tip=[s*.84,.28,.81],rim=[s*.66,.36,.754]
    pair.panel(0x328f85,knee,tip,ankle,rim)
    pair.panel(0x328f85,rim,ankle,tip,knee)
    pair.bar(gold,...knee,...tip,.032,.008)
  }
  const limbs=pair.bake(root,material)
  limbs.name='花庭甲 · 前足'
  return (charge,fold,speed,t)=>{
    const spread=T.MathUtils.smoothstep(charge,0,.31)
    const reach=spread*(1-.36*fold)
    limbs.scale.set(1+.35*reach,1+.34*spread-.64*fold,1+.15*reach-.31*fold)
    limbs.position.y=.125*sin(PI*spread)+speed*.06*max(0,sin(19*t))
    limbs.position.z=.081*reach-.11*fold+speed*.09*cos(19*t)
  }
}

// The gilded scoops are hinged at the thorax. They rise above the bundle
// before it rolls, then open outward and recoil when the claws let go.
function rollerShell(carapace,material){
  const shield=new Part(),belly=new Part()
  for(const s of [-1,1]){
    const a=[s*.27,0,0],b=[s*.69,.12,.54],c=[s*.87,.91,.62],d=[s*.38,.56,.13]
    const ridge=[s*.64,.42,.5]
    for(const [u,v,col] of [[a,b,0x195462],[b,c,0x379087],[c,d,0x87c7a3],[d,a,0x296878]]){
      shield.panel(col,u,v,ridge)
      shield.panel(col,v,u,ridge)
      shield.bar(gold,...u,...v,.033,.019)
    }
    shield.bar(cream,...a,...ridge,.022,.033)
    shield.bar(cream,...ridge,...c,.033,.011)
    shield.bar(jade,s*.34,.3,.07,s*.53,.92,.28,.084,.011)
    shield.bar(gold,s*.37,.3,.09,s*.53,.92,.28,.031,.014)
  }
  const scoops=shield.bake(carapace,material)
  scoops.name='捲瓣甲 · 抱爪'
  scoops.position.set(0,.31,.37)
  // Segmented pale ventral plates, only uncovered by a stone impact.
  for(let j=0;j<5;j++){
    const z=.27-.18*j,width=.385-.041*(j-2)**2
    belly.oval(j%2?0xffc76c:0xffeabc,0,.104,z,width,.148,.123)
    for(const s of [-1,1])belly.bar(bronze,0,-.032,z+.048,s*width,.08,z+.088,.013,.025)
  }
  const flank=belly.bake(carapace,enamel(.67,.04),false)
  flank.name='捲瓣甲 · 側腹'
  flank.visible=false
  // Two dark lips ride 2 cm proud of the three widest ventral plates, clear of
  // the ribs. They draw back to a rim at the flank with the roll and shut over
  // the pale plates before it rights itself.
  const sag=(x,width=.385)=>.104-.166*Math.sqrt(1-(x/width)**2)
  const lips=[-1,1].map(s=>{
    const lip=new Part()
    // Each half runs from the middle plate to the narrower one beside it.
    for(const end of [-1,1]) for(let i=0;i<5;i++){
      const x=.3-.055*i,z=-.09+.2*end
      const a=[-s*.055*i,sag(x),-.09],b=[a[0]-s*.055,sag(x-.055),-.09]
      const c=[b[0],sag(x-.055,.344),z],d=[a[0],sag(x,.344),z]
      lip.panel(0x195462,...(end*s<0?[a,b,c,d]:[d,c,b,a]))
    }
    lip.tube(gold,-s*.275,sag(.025)-.006,-.09,.016,.4,AZ,.016,4)
    const m=lip.bake(joint(carapace,s*.3,0,0),material,false)
    m.name='捲瓣甲 · 腹緣'
    return m
  })
  return (push,release,lean,gape)=>{
    scoops.rotation.x=.33-.46*push+.16*release
    scoops.scale.set(1+.41*release,1+.36*push-.42*lean,1+.29*push)
    scoops.position.z=.37+.19*release
    flank.visible=lean>0
    flank.scale.y=lean
    flank.material.emissive.setHex(0xffab34).multiplyScalar(.28*lean)
    for(const m of lips){
      m.visible=lean>0
      // Narrowing alone would stand the lip on edge. Lower it as well so the
      // gold edge stays on the curve, and flatten it together with the plates.
      m.parent.scale.set(1-.82*gape,lean*sag(.025+.2255*gape)/sag(.025),1)
    }
  }
}

export function createBeetle(pusher=false,charger=false) {
  const root=new T.Group(), carapace=joint(root), shell=new Part(), eyes=new Part()
  const coat=enamel(.3,.28), legMat=enamel(.45,.15), legs=[],fan=pusher?null:shellFan(root)
  const dig=charger?diggingLegs(root,legMat):null,feelers=[]
  const roll=pusher?rollerShell(carapace,coat):null
  footprint(root,1.85,1.96)
  shell.oval(black,0,.34,-.09,.45,.34,.59)
  shell.oval(blue,0,.38,.34,.37,.28,.3)
  for(const s of [-1,1]){
    if(pusher){
      shell.oval(0xffb547,s*.36,.51,-.2,.181,.286,.51,[.24,0,-s*.46])
      shell.oval(0x2f5657,s*.434,.61,-.24,.109,.158,.39,[.24,0,-s*.46])
      shell.bar(gold,s*.38,.67,-.16,s*.51,1.04,-.81,.082,.01)
    }
    shell.oval(0x218a84,.2*s,.43,-.16,.253,.31,.5,[0,0,-s*.12])
    for(let i=0;i<3;i++){
      shell.oval(i===1?cream:gold,.33*s,.662-.03*i,.06-i*.22,.055,.025,.07)
    }
    // The elytra open like petals, with a small primrose crest at the seam.
    for(let j=0;j<3;j++){
      shell.oval(j%2?0xd66b97:0xffacb5,s*(.15+.074*j),.675-j*.041,-.29+.12*j,
        .147,.065,.376,[.28,s*(j-1)*.51,-s*.42])
    }
    shell.bar(jade,.16*s,.39,.54,.24*s,.39,.73,.063,.047)
    shell.bar(gold,.24*s,.39,.73,.08*s,.47,.84,.048,.008)
    // The rushing beetle hinges both feelers at the brow. The other two
    // variants keep them fused to the shell.
    const stalk=charger?new Part():shell
    if(charger){
      stalk.pose.makeTranslation(-.2*s,-.49,-.45)
      stalk.bar(bronze,.2*s,.49,.45,.223*s,.527,.473,.056)
    }
    if(charger){
      // Each feeler is a tapering horn with a pale leading edge, so the open
      // pair and the closed arch read at a distance. The bead keeps its centre.
      const beam=[[.2,.49,.45],[.33,.6,.53],[.41,.73,.62],[.42,.84,.67]].map(([x,y,z])=>[x*s,y,z])
      const tone=[black,0x1a4355,bronze],girth=[.054,.043,.033,.021]
      for(let k=0;k<3;k++){
        stalk.bar(tone[k],...beam[k],...beam[k+1],girth[k],girth[k+1])
        const [a,b]=[beam[k],beam[k+1]].map(([x,y,z],j)=>[x+.01*s,y+.012,z+girth[k+j]*.82])
        stalk.bar(cream,...a,...b,.019,.015)
      }
      stalk.bar(gold,...beam[1],.42*s,.6,.43,.024,.004)
      stalk.bar(gold,.414*s,.79,.647,.419*s,.828,.665,.033)
      stalk.add(stud,ember,.42*s,.84,.67,.06,.06,.06)
    }else{
      stalk.bar(black,.2*s,.49,.45,.42*s,.84,.67,.016,.009)
      stalk.oval(ember,.42*s,.84,.67,.038,.038,.038)
    }
    if(charger){
      const feeler=stalk.bake(joint(carapace,.2*s,.49,.45),coat,false)
      feeler.name='花庭甲 · 觸鬚'
      feelers.push(feeler)
    }
    // A pale cutting edge on each mandible makes the direction of the wind-up visible.
    shell.bar(0x2a474d,.28*s,.35,.52,.34*s,.24,.74,.064,.044)
    shell.bar(gold,.34*s,.24,.74,.18*s,.24,.978,.044,.013)
    shell.bar(cream,.18*s,.24,.978,.1*s,.31,1.07,.013,.004)
    shell.oval(black,.218*s,.47,.57,.102,.067,.057)
    eyes.oval(cream,.218*s,.47,.58,.073,.053,.048)
    for(let j=0;j<4;j++){
      const z=.128-j*.17
      shell.bar(0x85d5ad,.415*s,.411,z,.364*s,.581,z-.079,.021,.008)
      shell.bar(0x1a4355,.425*s,.344,z,.352*s,.28,z-.068,.032,.015)
    }
  }
  for(let j=0;j<7;j++){
    const a=j*TAU/7
    shell.oval(0xffedcd,.126*sin(a),.762,-.13+.126*cos(a),.079,.062,.139,[.23,a,0])
  }
  shell.oval(gold,0,.82,-.13,.1,.07,.1)
  shell.oval(jade,0,.51,.24,.43,.217,.173,[-.4,0,0])
  shell.bake(carapace,coat)
  const gaze=eyes.bake(carapace,luminous(),false)
  // Alternate tripods, with knees clear of the shell.
  for(const group of [-1,1]){
    const limbs=new Part()
    for(let i=-1;i<=1;i++){
      if(charger&&i===1)continue
      const s=i===0?-group:group, z=i*.31-.05
      limbs.bar(black,.26*s,.29,z,.56*s,.38,z*1.35,.073,.049)
      limbs.bar(jade,.56*s,.38,z*1.35,.69*s,.05,z*1.6,.052,.023)
      // The roller braces on pale cleats: each planted foot, and the turn of
      // its stance behind the bundle, shows against the slope.
      if(pusher)limbs.bar(cream,.69*s,.05,z*1.6,.79*s,.024,z*1.8,.058,.032)
      else limbs.bar(black,.69*s,.05,z*1.6,.75*s,.022,z*1.76,.04,.012)
    }
    legs.push(limbs.bake(root,legMat))
  }
  return {root,update(t,dt,{speed=0,attack=0,impact=0,hit=0,charge=0,stun=0,push=0,release=0,tilt=0,gape=0}={}){
    const fold=T.MathUtils.smoothstep(charge,.14,.88)
    const bloom=T.MathUtils.smoothstep(attack,0,.61)
    const lunge=impact||T.MathUtils.smoothstep(attack,.72,1)
    fan?.(bloom,impact,fold,lunge)
    dig?.(charge,fold,speed,t)
    const stagger=Math.min(1,stun*3)
    // Only the rush can end against the column. Its two tripods buckle, then
    // push the shell up one after the other while the daze runs out.
    const slump=legs.map((_,i)=>dig?T.MathUtils.smoothstep(stun,.6-.3*i,.9-.3*i):0)
    const sunk=(slump[0]+slump[1])/2,sway=stagger*(dig?.35+.65*sunk:1)
    carapace.scale.y=1-.36*fold-.09*stagger-.15*lunge-.1*sunk
    carapace.rotation.x=.19*lunge-.28*hit+.18*fold-.12*stagger-.075*bloom*(1-lunge)
    carapace.rotation.z=.215*sway*sin(t*17)+.26*(slump[1]-slump[0])
    carapace.position.x=.06*sway*cos(t*17)
    carapace.position.y=.02*sin(5*t)+.05*lunge+.028*speed+.027*stagger+.073*fold+.084*bloom*(1-lunge)-.06*sunk
    carapace.position.z=.22*lunge-.17*fold-.055*stagger
    if(pusher){
      const lean=Math.abs(tilt)
      roll(push,release,lean,gape)
      carapace.rotation.x+=.32*push-.26*lean-.17*release
      carapace.rotation.z+=tilt*1.43
      carapace.position.x+=tilt*.38
      carapace.position.y+=.096*push+.52*lean+.093*release
      carapace.position.z+=push*(.088+.034*sin(t*18))
    }
    for(const [i,leg] of legs.entries()){
      // Pull the knees in first, then lock both tripods against the ground.
      const tuck=1-(1-charge)**3
      const down=slump[i],heave=sin(PI*down)
      leg.scale.set(1-.39*tuck+.16*stagger+.21*bloom+.15*down,1-.35*fold-.16*stagger-.28*down+.14*heave,1-.39*tuck)
      leg.rotation.y=.09*stagger*sin(t*13+i*PI)
      leg.position.z=speed*.12*cos(19*t+i*PI)-.092*fold
      leg.position.y=speed*.088*max(0,sin(19*t+i*PI))
    }
    // The edge of awareness never passes .268. The rush enters at .27 on
    // the tick that paints the red line, so the feelers snap shut only then.
    const perk=T.MathUtils.smoothstep(charge,0,.12)
    const lock=charge>.269?.25+.75*T.MathUtils.smoothstep(charge,.27,.4):0
    for(const [i,f] of feelers.entries()){
      const s=i?1:-1
      // Grow against the flattening shell so the closed tips stay above the brow.
      f.parent.scale.setScalar(1+.6*perk+.55*fold)
      f.parent.rotation.set(-.55*perk*(1-lock)-.1*lock+.5*stagger,0,
        s*(.56*perk*(1-lock)+(.87-.07*fold)*lock-.35*stagger)+.1*sway*sin(t*17+i*PI))
    }
    gaze.material.color.set(stun>0?0x87d9ff:charge>.5?0xff5624:0xffffff)
    coat.emissive.set(stun>0?0x49c4af:0xff8726)
      .multiplyScalar(.81*hit+.22*bloom+.28*lunge+(.18+.1*sin(t*26))*fold+.13*stagger)
  }}
}

// Star compass and the laurel mosaic use metres so the inlay meets the portal.
function palaceFloor(group,w,d,z,isBoss) {
  const scale=48
  const map=pattern(w*scale,d*scale,(c,W,H)=>{
    c.fillStyle='#2c3542'; c.fillRect(0,0,W,H)
    c.save()
    c.scale(scale,scale)
    let seed=54
    const rand=()=>((seed=seed*16807%2147483647)/2147483647)
    for(let y=0;y<d;y+=2) for(let x=0;x<w;x+=2) {
      c.fillStyle=['#687787','#657585','#66788b','#617182'][Math.floor(rand()*4)]
      c.fillRect(x+.018,y+.018,1.96,1.96)
      c.fillStyle='#9ca5b0'
      c.fillRect(x+.02,y+.02,1.94,.025)
      c.fillRect(x+.02,y+.02,.026,1.94)
      const g=c.createLinearGradient(x,y,x+2,y+2)
      g.addColorStop(0,'#62476142')
      g.addColorStop(.36,'#ffeab032')
      g.addColorStop(1,'#38527748')
      c.fillStyle=g; c.fillRect(x+.02,y+.02,1.96,1.96)
      for(const i of [.19,1.81])for(const j of [.19,1.81]){
        c.save();c.translate(x+i,y+j);c.rotate(PI/4)
        c.fillStyle=isBoss?'#998378':'#c4996a';c.fillRect(-.058,-.058,.116,.116);c.restore()
      }
    }
    function compass(x,y,r){
      c.save(); c.translate(x,y)
      c.lineWidth=.037
      function rosette(n,l,h,fill){
        c.beginPath()
        for(let i=0;i<2*n;i++){
          const a=PI*i/n,b=i%2?h:l
          c.lineTo(b*sin(a),b*cos(a))
        }
        c.closePath();c.fillStyle=fill;c.fill();c.stroke()
      }
      function circle(r,color){
        c.beginPath();c.arc(0,0,r,0,TAU); c.fillStyle=color;c.fill();c.stroke()
      }
      c.strokeStyle=isBoss?'#918373':'#f4cf8a'
      circle(r,'#0a23478c');circle(r-.17,'#2735608c');circle(.77*r,'#572e51a0')
      for(let i=0;i<40;i++){
        c.rotate(TAU/40);c.save();c.translate(0,r*.872)
        if(i%5===0)rosette(4,.113*r,.034*r,'#deb475')
        else circle(.047,'#bc9868')
        c.restore()
      }
      rosette(12,.76*r,.4*r,'#2e264c88')
      rosette(8,.74*r,.22*r,isBoss?'#5a4c61':'#ba835a')
      rosette(8,.67*r,.145*r,isBoss?'#162141':'#103353ba')
      circle(.195*r,'#144467')
      rosette(4,.15*r,.036*r,'#ffe1a4')
      c.restore()
    }
    const inlay=c.createLinearGradient(0,0,w,0)
    inlay.addColorStop(0,'#161c3eaa');inlay.addColorStop(.5,'#6c446767');inlay.addColorStop(1,'#161c3eaa')
    c.fillStyle=inlay;c.fillRect(0,0,w,d)
    if(isBoss){
      // One centre, aligned with the opening position of the lance knight.
      const cy=d/2-4
      compass(w/2,cy,9.1)
      for(const side of [-1,1])for(let i=0;i<24;i++){
        c.save(); c.translate(w/2,cy)
        c.rotate(side*(.24+i*.119))
        c.translate(0,9.98)
        for(const sign of [-1,1]){
          c.save();c.rotate(side*sign*.5)
          c.fillStyle=sign>0?'#8e7869':'#be9f68'
          c.beginPath();c.ellipse(side*.52,0,.66,.152,0,0,TAU);c.fill();c.restore()
        }
        c.restore()
      }
    }else{
      for(const y of [5,26,41])compass(w/2,y,3.97)
    }
    for(const s of [-1,1]){
      const x=w/2+s*(w/2-2.17)
      c.fillStyle='#13234b';c.fillRect(x-.31,0,.62,d)
      c.fillStyle='#f5bd75'
      for(const offset of [-.35,-.24,.24,.35])c.fillRect(x+offset,0,.041,d)
      for(let y=0;y<d;y++){
        c.save();c.translate(x,y);c.rotate(PI/4)
        c.fillRect(-.12,-.12,.24,.24);c.restore()
      }
    }
    // Contact shadows and low-contrast direction marks are part of the paving.
    // The brass petals lead around the beds without suggesting a second blocked door.
    if(!isBoss){
      for(const [x,y,b] of [[w/2-3,30,9],[w/2-4.5,12,6]]){
        c.save()
        c.translate(x,y)
        c.scale(1,b===6?.56:.44)
        const falloff=c.createRadialGradient(0,0,b*.31,0,0,b*.73)
        falloff.addColorStop(0,'#110e25b3');falloff.addColorStop(1,'#17253000')
        c.fillStyle=falloff;c.fillRect(-b,-b,2*b,2*b)
        c.restore()
      }
      for(const [x,y] of [[10.5,30],[3.5,22],[9.6,12]]){
        for(const sign of [-1,1])for(let i=0;i<4;i++){
          c.save()
          c.translate(x+sign*.86,y+1.6-i*.78)
          c.rotate(-sign*.58)
          c.fillStyle=i===3?'#ddba84':'#af926f'
          c.beginPath();c.ellipse(0,0,.079,.26,0,0,TAU);c.fill()
          c.restore()
        }
      }
    }else{
      for(const s of [-1,1]){
        const x=w/2+s*4.65,y=d/2-1.08
        const g=c.createRadialGradient(x,y,.37,x,y,1.48)
        g.addColorStop(0,'#090b20bb');g.addColorStop(1,'#0f142200')
        c.fillStyle=g;c.fillRect(x-1.5,y-1.5,3,3)
        c.lineWidth=.024;c.strokeStyle='#b39a75'
        c.strokeRect(x-.59,y-.59,1.18,1.18)
      }
    }
    // Soft wear and occlusion along the foot of the masonry.
    for(const [x1,y1,x2,y2] of [[0,0,2,0],[w,0,w-2,0],[0,0,0,2],[0,d,0,d-2]]){
      const g=c.createLinearGradient(x1,y1,x2,y2)
      g.addColorStop(0,'#09121bec');g.addColorStop(1,'#131b2900')
      c.fillStyle=g;c.fillRect(0,0,w,d)
    }
    for(let y=0;y<d;y+=8){
      c.save(); c.transform(1,.34,0,1,0,y)
      for(let i=0;i<4;i++){
        const g=c.createLinearGradient(0,0,15,0)
        g.addColorStop(0,'#b1ecff00');g.addColorStop(.3,'#b9ecff4a');g.addColorStop(1,'#b5f4ff00')
        c.fillStyle=g; c.fillRect(0,1.5+i*.94,15,.81)
      }
      c.restore()
      for(const x of [.62,w-.62]){
        const glow=c.createRadialGradient(x,y,0,x,y,2.34)
        glow.addColorStop(0,'#ffcb7ee6');glow.addColorStop(1,'#ff903700')
        c.fillStyle=glow; c.fillRect(x-2.36,y-2.36,4.72,4.72)
      }
    }
    c.restore()
    // Tile sub-pixel grit in the canvas. Reading a full 1600px floor back
    // from the GPU here would stall the zone transition on software WebGL.
    const tile=document.createElement('canvas')
    tile.width=tile.height=97
    const grain=tile.getContext('2d')
    const img=grain.createImageData(97,97), pixels=img.data
    for(let i=0;i<pixels.length;i+=4) {
      pixels[i]=pixels[i+1]=pixels[i+2]=rand()>.5?255:0
      pixels[i+3]=rand()*13
    }
    grain.putImageData(img,0,0)
    c.fillStyle=c.createPattern(tile,'repeat')
    c.fillRect(0,0,W,H)
  })
  map.anisotropy=4
  const plane=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshStandardMaterial({
    map,bumpMap:map,bumpScale:.045,roughness:.71,metalness:.115
  }))
  plane.name="王冠・石地"
  plane.receiveShadow=true
  plane.rotation.x=-PI/2
  plane.position.z=z
  group.add(plane)
}


// Gilded laurel medallion over each royal door. Render with the masonry.
function portal(p,lit) {
  p.box(black,0,3.5,.25,7.4,7,.58)
  for(const s of [-1,1]){
    p.box(0x164555,s*1.65,3.2,.56,3.24,6.4,.18)
    for(const x of [.1,2.98,3.48]){
      p.box(x===3.48?slate:bronze,s*x,3.34,.66,.18,6.7,.18)
      p.box(gold,s*x,3.34,.76,.044,6.7,.045)
    }
    for(const y of [.4,6.25]){
      p.box(gold,s*1.6,y,.74,3.13,.09,.13)
      for(let i=0;i<6;i++)star(lit,s*(.39+i*.454),y+(y<1?.37:-.37),.81,.096)
    }
    for(const v of [-1,1]){
      p.bar(gold,s*3,3.25+2.07*v,.88,s*1.75,3.25+1.14*v,.88,.061)
      star(lit,s*2.51,3.25+.74*v,.91,.16)
    }
    p.tube(bronze,s*2.62,3.25,.8,.143,.42,AZ)
    p.band(gold,s*2.62,3.04,1.01,.263,.067)
  }
  p.tube(black,0,3.25,.75,2,.29,AZ,2,36)
  p.band(gold,0,3.25,.92,1.99,.045,null,40)
  p.band(gold,0,3.25,.92,1.04,.045,null,40)
  p.tube(blue,0,3.25,.94,1,.18,AZ,1,24)
  lit.plate(cream,[[-.56,2.94],[-.75,3.57],[-.31,3.29],[0,3.98],[.31,3.29],[.75,3.57],[.56,2.94]],1.08,.04)
  for(const s of [-1,1]){
    for(let i=0;i<12;i++){
      const a=.13+i*.23
      const leaf=(r,da)=>[s*r*sin(a+da),3.25-r*cos(a+da)]
      for(const d of [-1,1]){
        p.plate(d===1?gold:jade,[leaf(1.47,0),leaf(1.45+d*.32,.11),leaf(1.45+d*.4,.34),leaf(1.46+d*.1,.22)],.95,.054,.01)
      }
    }
    for(const v of [-1,1])star(lit,s*.132,3.25+v*1.36,1.12,.13)
  }
}

function pillar(p,lit,x) {
  p.box(black,x,10,.12,.99,20,.45)
  p.box(slate,x,10,.33,.8,20,.46)
  for(const s of [-1,1])p.tube(bronze,x+s*.31,10,.54,.094,20,null,.094,8)
  for(const y of [.29,1.55,4.26,7.45,14.75,19.5]) {
    p.box(black,x,y,.27,1.16,.42,.74)
    p.box(bronze,x,y,.31,1.18,.19,.78)
    p.box(gold,x,y+.06,.32,1.21,.052,.81)
  }
  for(const y of [.93,4.92]){
    p.tube(black,x,y,.66,.31,1)
    lit.tube(y<2?cream:ember,x,y,.66,.337,.65,null,.337,8)
    for(const s of [-1,1]){
      p.tube(bronze,x,y+.4*s,.66,.37,.16,null,.35,8)
      p.box(black,x+.22*s,y,.9,.049,.74,.051)
    }
  }
}

// Amber lancets overlook the ridge. Two arcs of gold leaves frame each bay.
function bay(p,lit,x,portalBay,isBoss){
  const y=9.78
  for(const s of [-1,1]){
    p.box(slate,x+3.24*s,5,.11,.27,10,.33)
    for(const a of [3.04,3.41])p.box(gold,x+s*a,5,.27,.072,10,.072)
  }
  const dusk=Math.abs(x)%16===8
  const horizon=isBoss?(dusk?0x8b5d59:0xb97e61):(dusk?0xd89069:0xd9af79)
  const sky=isBoss?(dusk?0x23314f:0x383c69):(dusk?0x533b6a:0x6d5469)
  const panel=new T.PlaneGeometry(6.23,9.1)
  const start=lit.colors.length
  lit.add(panel,sky,x,5.34,.1)
  const tone=new T.Color(horizon)
  tone.toArray(lit.colors,start+6)
  tone.toArray(lit.colors,start+9)
  for(let j=-2;j<=2;j++){
    const a=x+j*1.03
    p.box(0x2c4055,a,4.9,.16,.06,9.8,.09)
    for(let i=1;i<6;i++){
      const h=i*1.31
      for(const s of [-1,1])p.box(bronze,a+s*.2575,h,.19,.045,1.46,.053,[0,0,s*.375])
      // Edges catch the dusk light while the glass itself stays behind the combat silhouette.
      const glass=isBoss?(i%2?0xa47c72:0x967179):(i%2?0xe1a576:0xcf9377)
      const k=.75+.145*sin(j*13+i*17)
      lit.panel(glass,[a-.22,h,.127],[a,h-.55,.127],[a+.22,h,.127],[a,h+.56,.127],
        [k*.54,k,k*.62,k*.41])
      lit.box(isBoss?0xce9e74:0xecc389,a,h-.64,.23,.125,.125,.032,[0,0,PI/4])
    }
  }
  lit.tube(dusk?0x1c2342:0x283a68,x,y,.1,3.23,.036,AZ,3.23,36)
  p.band(slate,x,y,.17,3.24,.17,null,36)
  for(const r of [3.39,3.06,2.85,1.07])p.band(gold,x,y,.33,r,.043,null,30)
  const n=portalBay?12:8
  for(let i=0;i<n;i++){
    const t=i*TAU/n,s=sin(t),v=cos(t)
    const pod=(r,l)=>[x+r*s+l*v,y+r*v-l*s]
    const col=portalBay?(i%2?0x88e7ff:0xad99db):(dusk?0x50537e:0x4f80a5)
    lit.plate(col,[pod(.61,0),pod(1.9,.36),pod(2.82,0),pod(1.9,-.36)],.21,.015,0)
    lit.box(cream,x+2.36*s,y+2.36*v,.29,.16,.16,.043,[0,0,PI/4-t])
    p.bar(gold,x+.65*s,y+.65*v,.28,x+1.87*s,y+1.87*v,.28,.032)
  }
  if(portalBay){
    lit.tube(0xffe7b1,x,y,.36,.93,.09,AZ,.93,32)
    lit.tube(0x395589,x+.29,y+.2,.43,.81,.09,AZ,.81,32)
    star(lit,x+.34,y+.26,.51,.42)
  }else{
    star(lit,x,y,.38,.35)
  }
  p.box(slate,x,.46,.15,7.98,.92,.29)
  p.box(bronze,x,.87,.31,7.98,.13,.36)
  p.box(gold,x,.96,.43,7.98,.042,.15)
  if(portalBay)return
  for(const s of [-1,1]){
    for(let j=0;j<16;j++){
      const corner=(i,d)=>[x+s*(3.04-.82*sin(i*PI/16)+d),1.02+.365*i]
      const [a,b]=corner(j,0),[e,f]=corner(j+1,0)
      p.bar(gold,a,b,.41,e,f,.41,.043)
      for(const sign of [-1,1]){
        const shape=[corner(j,0),corner(j+.4,sign*.27),corner(j+1.26,sign*.45),corner(j+.88,sign*.11)]
        p.plate(j%3===0?gold:jade,shape,.39,.046,0)
      }
      if(j%4===1)star(lit,a,b,.53,.1)
    }
  }
}

// Twin ribbons flank the royal doors. Stitching follows the folds, not an overlaid flat decal.
function royalDrape(p,x,boss) {
  const width=boss?1.5:1.15
  const top=boss?12.59:11.5
  const wave=u=>.091*sin(16.7*u)+.036*sin(39*u)
  const pos=(u,v)=>{
    const y=top*(1-v)+v*(5.88+.63*Math.abs(u*2-1))
    return [x+(u-.5)*width*(1+.15*v),y,.93+wave(u)+.094*v*v]
  }
  const trim=(f,c,k=.014)=>{
    for(let i=0;i<17;i++)p.bar(c,...pos(i/17,f),...pos((i+1)/17,f),k)
  }
  for(let i=0;i<17;i++){
    const a=i/17,b=(i+1)/17
    p.panel(i===0||i===16?bronze:boss?0x203a5e:0x1b585c,pos(a,1),pos(b,1),pos(b,0),pos(a,0),[1.15,.86,.77,.95])
  }
  for(const f of [.034,.914,.956])trim(f,gold)
  p.bar(bronze,x-width*.68,top,.93,x+width*.68,top,.93,.062)
  for(const s of [-1,1]){
    p.tube(bronze,x+width*.68*s,top,.93,.118,.16,null,.076,8)
    p.bar(gold,x,7.43,1.196,x+.416*s,8.18,1.196,.024)
    p.bar(gold,x+.416*s,8.18,1.196,x,8.91,1.196,.024)
  }
  p.plate(0xe2b570,[[x-.18,8.02],[x-.25,8.25],[x-.08,8.16],[x,8.41],
    [x+.08,8.16],[x+.25,8.25],[x+.18,8.02]],1.197,.01,0)
}

function star(p,x,y,z,r){
  const outline=[]
  for(let i=0;i<8;i++){
    const a=PI*i/4,b=i%2?r*.28:r
    outline.push([x+sin(a)*b,y+1.36*cos(a)*b])
  }
  p.plate(cream,outline,z,.035,0)
}

function galleryRibs(p,lit,half,apex,z,lights){
  for(const s of [-1,1]){
    const pos=t=>[half*s*cos(t*PI/2),6.9+(apex-6.9)*sin(t*PI/2),z]
    for(let i=0;i<10;i++){
      const a=pos(i/10),b=pos((i+1)/10)
      p.bar(slate,...a,...b,.24)
      for(const j of [-1,1])p.bar(gold,a[0],a[1]-.09,z+j*.226,b[0],b[1]-.09,z+j*.226,.049)
    }
    const x=s*half*.64,y=7.65
    const high=6.9+(apex-6.9)*Math.sqrt(1-.64**2)
    p.bar(bronze,x,high,z,x,y,z,.044)
    for(const h of [y+.67,y-.67])p.tube(gold,x,h,z,.35,.11,null,.36,8)
    for(const k of [-1,1]){
      const cap=y+.55*k
      lit.bar(cream,x,y,z,x,cap,z,.36,.19)
      p.bar(bronze,x,cap,z,x,cap+.44*k,z,.41,.054)
      for(let j=0;j<6;j++){
        const u=cos(j*PI/3),v=sin(j*PI/3)
        p.bar(gold,x+.36*u,y,z+.36*v,x+.2*u,cap,z+.2*v,.028)
      }
    }
    lights.push(vec(x,y,z))
  }
}

// Diagonal strips of filtered light at the west windows. The texture fades at
// the edges so the light doesn't form an opaque wall when seen up close.
function daylight(group,width,depth,north) {
  const xyz=[],uv=[],idx=[]
  for(let i=0;i<depth/8;i++) {
    const x=-width/2, z=north+4+8*i, j=xyz.length/3
    xyz.push(x,13,z-.7, x,7.4,z+.7, x+9,0,z+3.8, x+14,0,z+4.8)
    uv.push(0,1, 1,1, 1,0, 0,0)
    idx.push(j,j+1,j+2, j+2,j+3,j)
  }
  const buffer=new T.BufferGeometry()
  buffer.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  buffer.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  buffer.setIndex(idx)
  const map=pattern(256,64,(c,w,h)=>{
    const mask=c.createLinearGradient(0,0,w,0)
    for(const [x,a] of [[0,0],[.1,1],[.32,.84],[.35,.25],[.38,.85],[.69,.71],[.71,.3],[.73,.73],[.93,.63],[1,0]]){
      mask.addColorStop(x,'rgba(255,255,255,'+a+')')
    }
    c.fillStyle=mask;c.fillRect(0,0,w,h)
    c.globalCompositeOperation='destination-in'
    const fade=c.createLinearGradient(0,0,0,h)
    fade.addColorStop(0,'#ffffff00');fade.addColorStop(.18,'#ffffffff');fade.addColorStop(1,'#ffffff00')
    c.fillStyle=fade;c.fillRect(0,0,w,h)
  })
  group.add(new T.Mesh(buffer,new T.MeshBasicMaterial({
    color:0xffe3bd,map,transparent:true,opacity:.2,blending:T.AdditiveBlending,
    depthWrite:false,side:T.DoubleSide,fog:false
  })))
  const dust=[]
  for(let i=0;i<depth*9;i++) {
    dust.push(vec(6-width/2+5.8*sin(i*13.41),5.7+5.2*cos(i*7.67),north+depth*(i/depth/9)))
  }
  return glints(group,dust,0xffefca,.18,.64)
}

// The open corners face the knight. The projecting lip catches the hook at 1.40 m.
function brokenPost(p,lit,side){
  const x=side*4.65, z=-1.08, navy=0x1a3054
  p.box(black,x,.08,z,.9,.16,.9)
  p.box(gold,x,.188,z,.86,.056,.86)
  p.tube(navy,x,.77,z,.372,1.12,null,.327,12)
  for(const y of [.29,1.245])p.tube(bronze,x,y,z,.395,.114,null,.395,12)
  for(let i=0;i<8;i++){
    const a=TAU*i/8
    p.bar(gold,x+.365*sin(a),.32,z+.365*cos(a),x+.328*sin(a),1.22,z+.328*cos(a),.017)
  }
  // The pale crown is the catching surface. The shafts remain dark, like the gaps in the broken arch.
  for(const s of [-1,1]){
    const lip=x-side*.411
    p.box(0x47798b,x,.71,z+s*.35,.367,.367,.067,[0,0,PI/4])
    p.bar(bronze,lip,1.08,z+s*.262,lip,1.4,z+s*.433,.046)
    p.bar(gold,lip,1.4,z+s*.433,lip,1.49,z+s*.384,.046)
    lit.bar(0xf6bd6a,x-.32*side,1.269,z+s*.394,x+.32*side,1.269,z+s*.394,.025)
    for(let j=0;j<3;j++){
      const a=(s<0?1:0)*PI+j*1.34
      p.box(j%2?0x3a3e55:slate,x+.56*cos(a),.056,z+.611*sin(a),.13,.12,.21,[.18,s*a,.076])
    }
  }
  p.box(navy,x,1.34,z,.87,.12,.87)
  p.box(gold,x,1.4,z,.9,.084,.9)
  lit.box(ember,x-side*.37,1.4,z-.37,.165,.105,.165)
  // The outer stone retains the spring of the fallen arch.
  p.box(navy,x,1.505,z,.79,.13,.79)
  p.box(bronze,x,1.59,z,.74,.05,.74)
  const cut=[[-.33,1.59],[.33,1.59],[.31,1.96],[.075,1.865],[.035,1.72],[-.11,1.79],[-.32,1.68]]
  p.plate(slate,cut.map(([u,y])=>[x+side*u,y]),z-.29,.58,.012)
  for(let i=2;i<cut.length-1;i++){
    const [a,b]=cut[i], [c,d]=cut[i+1]
    p.bar(gold,x+side*a,b,z+.303,x+side*c,d,z+.303,.023)
  }
  for(const v of [-1,1]){
    p.box(gold,x,.81,z+v*.35,.274,.274,.054,[0,0,PI/4])
    lit.box(ember,x,.81,z+v*.386,.153,.153,.026,[0,0,PI/4])
  }
  return {x,z,w:.9,d:.9,h:1.96}
}

export function createInterior(group,zone) {
  const isBoss=zone==='boss', w=isBoss?40:14, d=isBoss?40:56
  const north=isBoss?-20:-36, center=north+d/2
  palaceFloor(group,w,d,center,isBoss)
  const p=new Part(), lit=new Part(), lights=[]
  const shell=enamel(.57,.15,marble()), lamp=luminous()
  // Rear wall of the passage allows space for a trailing third-person camera.
  for(const [x,z,yaw,len] of [[0,north,0,w],[0,north+d,PI,w],[-w/2,center,PI/2,d],[w/2,center,-PI/2,d]]){
    p.pose.makeRotationY(yaw).setPosition(x,0,z)
    lit.pose.copy(p.pose)
    p.box(0x293b50,0,10,-.46,len,20,.9)
    const count=x===0&&!isBoss?1:len/8
    for(let i=0;i<count;i++){
      const u=(i-(count-1)/2)*8
      bay(p,lit,u,x===0 && u===0,isBoss)
      if(i%2||isBoss||x===0)royalDrape(p,u-4,isBoss)
      if(i===count-1)royalDrape(p,u+4,isBoss)
      pillar(p,lit,u-4)
      for(const h of [.93,4.92]){
        lights.push(vec(u-4,h,1.12).applyMatrix4(p.pose))
        if(i===count-1)lights.push(vec(u+4,h,1.12).applyMatrix4(p.pose))
      }
      if(i===count-1)pillar(p,lit,u+4)
      if(x===0 && u===0) portal(p,lit)
    }
  }
  p.pose.identity()
  lit.pose.identity()
  const colliders=isBoss?[-1,1].map(side=>brokenPost(p,lit,side)):[]
  p.box(black,0,20.2,center,w,.4,d)
  for(let i=0;i<=d/8;i++){
    const z=north+8*i
    galleryRibs(p,lit,w/2-.33,isBoss?16.7:12.5,z,lights)
    for(const s of [-1,1]){
      const x=s*(w/2-.36)
      p.bar(slate,x,14,z,0,19,z,.4)
    }
    const beam=isBoss?17:12.66
    p.box(slate,0,beam,z,w,.37,.49)
    p.box(gold,0,beam-.18,z,w,.071,.52)
  }
  // Bake soft falloff into the architecture only. Preserve the warm hook lip and floor telegraphs.
  for(const part of [p,lit]){
    for(let i=0;i<part.positions.length;i+=3){
      const x=part.positions[i], y=part.positions[i+1], z=part.positions[i+2]-center
      const wall=Math.max(2*Math.abs(x)/w,2*Math.abs(z)/d)
      const edge=T.MathUtils.smoothstep(wall,.55,.95)
      const upper=T.MathUtils.smoothstep(y,.3,9)
      const shade=edge*(isBoss?.58:.32)*(1-.65*upper)
      part.colors[i]*=1-shade
      part.colors[i+1]*=1-.86*shade
      part.colors[i+2]*=1-.61*shade
    }
  }
  p.bake(group,shell,false)
  lit.bake(group,lamp,false)
  const glow=glints(group,lights,0xff9d38,isBoss?3.65:4.27,.34)
  const motes=daylight(group,w,d,north)
  return {colliders,update(t,dt){
    glow.material.opacity=(isBoss?.26:.36)+.022*sin(t*9)+.014*sin(t*4)
    motes.position.set(.27*sin(t*.27),.49*sin(t*.36),.64*cos(t*.45))
  }}
}
