// ai_assisted: true · human_reviewed: true · MIT
// 雲崖花徑西側。+Z 為下坡，花團在鬆爪後只沿坡向推進。
import * as T from 'three'
import {L} from './hud.js'
import {createBeetle,createPetalBall} from './mill.js'

const mid=-7.3,home=-43.25,foot=-35.5,release=1.6,exposed=3.4,radius=.63
const cap=(x,a,b)=>Math.max(a,Math.min(b,x))
export const curbs=[-1,1].map(s=>({x:mid+s*1.52,z:-39.3,w:.68,d:.74,h:.81}))

export function petalHeight(x,z){
  const side=cap((3.05-Math.abs(x-mid))/1.35,0,1)
  return side*Math.max(0,Math.min((foot-z)*.11,(z+46.1)*.33,.86))
}

// Segment against the actual stone footprint. Expand by the radius for
// the rolling volume, but test the line of sight without that expansion.
function blocked(a,b,box,r=0){
  let near=0,far=1
  for(const axis of ['x','z']){
    const d=b[axis]-a[axis],w=(axis==='x'?box.w:box.d)/2+r,l=box[axis]-a[axis]
    if(!d){if(Math.abs(l)>w)return false;continue}
    const t0=(l-w)/d,t1=(l+w)/d
    near=Math.max(near,Math.min(t0,t1));far=Math.min(far,Math.max(t0,t1))
    if(near>far)return false
  }
  return true
}

export function petalRun(fx,solids=curbs){
  // Pillars outside this one patch, the distant gate and the main road
  // never participate in steering. A new prop on the slope still blocks hits.
  const walls=solids.filter(b=>Math.abs(b.x-mid)<3.2+b.w/2&&b.z<foot+b.d/2&&b.z>home-2-b.d/2)
  const m={hp:2250},bug={},ball={}
  const active=p=>Math.abs(p.x-mid)<2.6&&p.z<foot&&p.z>home-1.75
  const clear=(a,b)=>!walls.some(w=>blocked(a,b,w))
  function phase(state){m.state=state;m.age=0}
  function reset(dead=false){
    if(dead)m.hp=2250
    phase(m.hp>0?'idle':'down')
    Object.assign(m,{aimed:false,hit:0,progress:0,spent:false,sinceRelease:0})
    Object.assign(bug,{x:mid,z:home})
    Object.assign(ball,{x:mid,z:home+1.4})
  }
  function strike(p,power,heavy){
    if(m.hp<=0||!active(p)||Math.hypot(p.x-bug.x,p.z-bug.z)>3.1||!clear(p,bug))return
    if(m.state!=='open'){fx.block(bug);return}
    m.hp=Math.max(0,m.hp-power);m.hit=1
    fx.hit(bug,power,heavy,!m.hp)
    if(!m.hp)phase('down')
  }
  function update(p,dt){
    if(!m.hp)return
    if(!active(p)){if(m.state!=='idle')reset();return}
    if(m.state==='idle'){phase('push');fx.start()}
    m.hit=Math.max(0,m.hit-dt*4)
    m.age+=dt
    if(m.state==='roll'||m.state==='open')m.sinceRelease+=dt
    if(m.state==='push'){
      const f=m.progress=Math.min(1,(m.age+1e-9)/release)
      const shoulder=cap(p.x-mid,-1.13,1.13)
      ball.x+=cap(shoulder-ball.x+mid,-2.12*dt,2.12*dt)
      bug.x=mid+(ball.x-mid)*.78;bug.z=home+f*1.16
      ball.z=bug.z+1.4
      m.aimed=walls.some(w=>blocked(ball,{x:ball.x,z:foot},w,radius))
      if(f>=1){phase('roll');fx.release()}
    }else if(m.state==='roll'){
      const next={x:ball.x,z:ball.z+(3.15+5*m.age)*dt}
      if(walls.some(w=>blocked(ball,next,w,radius))){
        phase('open');fx.break(ball)
        return
      }
      // The ball cannot damage anything behind solid stone or above its
      // release point. Crossing a lane while the beetle pushes is safe.
      const z=cap(p.z,ball.z,next.z)
      if(!m.spent&&Math.hypot(p.x-ball.x,p.z-z)<radius+.31&&clear(ball,p)){
        m.spent=true;fx.hurt(950,'roll')
      }
      ball.z=next.z
      if(ball.z>=foot){ball.z=foot;phase('return')}
    }else if(m.state==='open'){
      if(m.age>=exposed)phase('return')
    }else if(m.state==='return'){
      const step=Math.min(1,m.age/1.3)
      bug.x=mid+(ball.x-mid)*.78*(1-step);bug.z=home+1.16*(1-step)
      if(step>=1)reset()
    }
  }
  reset()
  return {m,bug,ball,active,reset,strike,update}
}

// Reuse the garden's moss, stone and brass batches. Both shoulders taper
// back to the old meadow; only the two gold-capped stops are solid.
export function flowerSlope({face,box,drum,solid}){
  const pt=(x,z,y=0)=>[x,petalHeight(x,z)+y,z]
  const width=[-3.05,-1.7,0,1.7,3.05]
  const stations=[foot,-37.4,-39.3,-41.2,foot-.86/.11,-46.1+.86/.33,-44.7,-46.1]
  for(let i=1;i<stations.length;i++)for(let j=1;j<width.length;j++){
    const [a,b]=[width[j-1]+mid,width[j]+mid],z=stations[i-1],v=stations[i]
    const corners=[pt(a,z),pt(b,z),pt(b,v),pt(a,v)]
    face('moss',0xffe4b3,corners,corners.map(([x,y,z])=>[x/3.2,z/3.2]))
  }
  for(const {x,z,w,d,h} of curbs){
    const y=petalHeight(x,z)
    solid(x,z,w,d,y+h)
    box('stone',0x95857e,x,y+.32,z,w,.95,d)
    box('iron',0x206467,x,y+.55,z,w+.016,.32,d+.016)
    for(const a of [.37,.72])box('iron',0xfaba58,x,y+a,z,w+.058,.068,d+.058)
    drum('stone',0xffdfa0,x,y+.82,z,.68,.17,'cap')
    for(const s of [-1,1]){
      box('iron',0xebad4b,x,y+.54,z+s*.39,.23,.23,.051,0,0,.785)
      box('glow',0xffed94,x,y+.54,z+s*.42,.118,.118,.026,0,0,.785)
    }
    // A trail of fallen leaves points downhill through the two stops.
    for(let i=0;i<13;i++){
      const u=-43+i*.54,px=mid+(x-mid)*.63+.072*Math.sin(i*2.32)
      for(const s of [-1,1]){
        const k=s*.17
        face('paint',i%2?0xffe297:0xffacc0,[pt(px,u,.03),pt(px+k*.7,u-.04,.073),
          pt(px+k,u-.17,.035),pt(px+k*.45,u-.118,.069)])
      }
    }
  }
}

// One set of downhill chevrons sits on the same slope as the player.
// The red lane continues to the grass. An aimed lane keeps one gold chevron
// inside an open socket whose floor is the uphill face of the stone.
function runLine(parent){
  const points=[],g=new T.BufferGeometry()
  const face=curbs[0].z-curbs[0].d/2-.01
  for(const [a,b,u,v] of [[-.69,-.57,-1.02,0],[.57,.69,-1.02,0],[-.57,.57,-.12,0]]){
    for(const [x,z] of [[a,u],[b,u],[b,v],[a,u],[b,v],[a,v]])points.push(x,petalHeight(mid,face+z)+.066,face+z)
  }
  const socket=points.length/3
  for(let i=0;i<9;i++){
    const z=-40.20+i*.55
    for(const side of [-1,1]){
      for(const [dx,dz] of [[0,.16],[.48,-.12],[.48,.016],[0,.16],[.48,.016],[0,.29]]){
        points.push(dx*side,petalHeight(mid,z+dz)+.066,z+dz)
      }
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  const mesh=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide,toneMapped:false}))
  mesh.name='捲瓣甲 · 引球線'
  parent.add(mesh)
  return (show,x,aimed)=>{
    mesh.visible=show
    if(!show)return
    mesh.position.x=x
    mesh.material.color.set(aimed?0xffd85a:0xff4639)
    g.setDrawRange(aimed?0:socket,aimed?socket+12:points.length/3-socket)
  }
}

export function createPetalRun(site,p,fx){
  const enemy=createBeetle(true),bundle=createPetalBall(),line=runLine(site.group)
  site.group.add(enemy.root,bundle.root)
  const pos=enemy.root.position
  const run=petalRun({
    start(){fx.play('tell');fx.note(L('牠抬爪了！躲到左邊或右邊的金紋石後。','Claws up! Lure it behind either gilded stone.'),release)},
    release(){fx.play('wood')},
    break(){fx.play('parry');fx.note(L('花團散了！繞過石緣，趁側腹露出時攻擊。','Petals scattered! Round the stone and strike its flank.'),2.2)},
    block(){fx.play('parry');fx.number(pos,L('硬殼','Armored'),'#b7e5ff')},
    hurt:fx.hurt,
    hit(point,power,heavy,last){fx.mark(pos,heavy,last);fx.number(pos,power);if(last)fx.play('shatter')}
  },site.solids)
  const {m,bug,ball}=run
  function visible(){
    return m.hp>0&&p.z< -27&&p.z> -56&&p.x<6
  }
  function draw(t,dt){
    const pushing=m.state==='push',open=m.state==='open',retreat=m.state==='return'
    line(pushing,ball.x,m.aimed)
    enemy.root.visible=visible()
    if(!enemy.root.visible){bundle.root.visible=false;return}
    pos.set(bug.x,petalHeight(bug.x,bug.z),bug.z)
    const lean=open?Math.min(1,m.age*6,(exposed-m.age)*3):0
    const tilt=lean*(bug.x<mid?-1:1)
    enemy.root.rotation.set(.105,(ball.x-bug.x)*(retreat?0:.68)-tilt*1.23,0,'YXZ')
    // At a stone the roll lasts just over a tenth of a second. Let the
    // claws follow through during the first petals of the impact.
    const slip=m.state==='roll'||open?Math.max(0,1-m.sinceRelease/.33):0
    // The belly lips open with the roll and take the last 1.1 s to shut.
    enemy.update(t,dt,{hit:m.hit,speed:pushing?.73:retreat?.5:0,
      push:pushing?T.MathUtils.smoothstep(m.progress,0,.6):slip*slip,
      release:Math.sin(Math.PI*slip),tilt,stun:lean*.19,
      gape:open?Math.min(1,m.age*6,(exposed-m.age)/1.1):0})
    // An unbroken bundle rolls out whole. Only contact with a solid
    // scatters the petals or exposes the pale underside.
    const scatter=open?Math.min(1,m.age/.54):retreat&&m.aimed?1:0
    const size=retreat?1-T.MathUtils.smoothstep(m.age,0,.32):.54+.46*m.progress
    bundle.root.position.set(ball.x,petalHeight(ball.x,ball.z)+radius*size,ball.z)
    bundle.update((ball.z-home-1.4)/radius,scatter,size)
  }
  function reset(dead){run.reset(dead);draw(0,0)}
  function points(){
    if(!visible()||p.x> -3.7)return []
    const cue=m.state==='open'?L('露腹 · 反擊','Flank · Strike'):
      m.state==='push'?m.aimed?L('對準石緣 · 穩住','Hold at the stone'):L('抬爪 · 引到石後','Lure to stone'):
      m.state==='roll'?L('鬆爪 · 避開','Released · Dodge'):L('捲瓣甲','Petal roller')
    return [{id:'roller',x:pos.x,z:pos.z,y:pos.y+1.92,rangeTag:9,style:'enemy',available:false,
      distance:Math.hypot(p.x-pos.x,p.z-pos.z),tag:cue+'　│ HP '+Math.ceil(m.hp/22.5)+'%'}]
  }
  reset(false)
  return {reset,points,
    update(t,dt){run.update(p,dt);draw(t,dt)},
    strike(power,heavy){run.strike(p,power,heavy);if(!m.hp)draw(0,0)},
    get target(){return m.hp>0&&run.active(p)?pos:null}
  }
}
