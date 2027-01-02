// Ported from the Floor 041 vegetation set. Floor 001 loads Three from its import map.
import * as T from 'three'
import { skeleton } from './crowns.js'
import { leafMaterial } from './leaves.js'

const {sin, cos} = Math
const V = T.Vector3
export const forms = ['圓冠', '高挑', '迎風', '開展']
export const species = {
  oak: ['廣場橡樹', 'Plaza oak', [0x2a4a24, 0x5d8734, 0xb4bf55]],
  cypress: ['柏樹', 'Cypress', [0x123f37, 0x286340, 0x67a551]],
}

// Shrubs share the leaf cutout and the levels of the trees. They are modelled
// around the height of a crown, because the material shades from there.
export const shrubs = {
  shrub: [0x2c5f34, 0x5a9440, 0xa9c553],
  broom: [0x3d6b33, 0x7a9a3c, 0xb9c04a, 0xf3c93a],
}
export const shrubBase = 1.72
function shrubSkeleton(form) {
  const buds = []
  for (const [count, reach, y, size] of [[form ? 7 : 6, .95, 2.12, .66], [form ? 3 : 4, .5, 2.72, .62], [1, .06, 3.02 + .2 * form, .5]])
    for (let i = 0; i < count; i++) {
      const a = i * 6.283 / count + y * 2 + form
      const r = reach * (1 + .16 * sin(a * 3 + form))
      buds.push({q: new V(r * cos(a), y + .12 * sin(a * 2.3), r * sin(a)), a, size, height: size * .8})
    }
  return buds
}

// Bake one indexed mesh per form and level, including the branches.
export function treeGeometry(kind, form, lod) {
  const conifer = kind === 'cypress'
  const shrub = shrubs[kind]
  const palette = (shrub ?? species[kind][2]).map(c => new T.Color(c))
  const greens = palette, shades = [palette[1], palette[3], palette[3]?.clone().lerp(new T.Color(0xffffff), .35)]
  const xyz = [], colors = [], uv = [], indices = []
  function vertex(p, color, u = 0.03, v = 0.97) {
    xyz.push(p.x,p.y,p.z)
    colors.push(color.r, color.g, color.b)
    uv.push(u, v)
  }
  function solid(geometry, matrix, color) {
    const start = xyz.length / 3
    const position = geometry.attributes.position
    for (let j=0; j<position.count; j++)
      vertex(new V().fromBufferAttribute(position,j).applyMatrix4(matrix),color)
    for (const index of geometry.index.array) indices.push(start+index)
  }
  const wood = new T.CylinderGeometry(0.55,1,1,lod>=2 ? 3 : lod ? 4 : 7,1,true)
  function branch(p,q,r) {
    const rot = new T.Quaternion().setFromUnitVectors(new V(0,1,0),q.clone().sub(p).normalize())
    const mat = new T.Matrix4().compose(p.clone().lerp(q,0.5),rot,new V(r,p.distanceTo(q)*1.04,r))
    if(lod!==0 || r<.05) return solid(wood,mat,new T.Color(0x684633))
    // Taper and flare each limb, twisting the grain around the centreline.
    const rings=r>.12?5:3, sides=r>.12?11:6
    const start=xyz.length/3
    for(let j=0;j<rings;j++){
      const f=j/(rings-1)
      const center=p.clone().lerp(q,f)
      center.x+=r*.42*sin(f*Math.PI)*cos(4*p.z)
      center.z+=r*.31*sin(f*Math.PI)*sin(3*p.x+1)
      for(let k=0;k<sides;k++){
        const a=2*Math.PI*k/sides+.21*f
        const radius=r*(1.13-.36*f+.09*sin(5*a)+.42*(p.y<.1?(1-f)**4:0))
        const v=new V(radius*cos(a),0,radius*sin(a)).applyQuaternion(rot).add(center)
        const c=new T.Color(0x654737).multiplyScalar(.8+.22*cos(5*a)+.12*sin(13*a+j))
        vertex(v,c,.01,.97)
        const n=start+j*sides+k, next=n+(k+1===sides?1-sides:1)
        if(j) indices.push(n-sides,n,next,next,next-sides,n-sides)
      }
    }
  }
  function spray(center, a, size, tall, tilt, light, bloom) {
    const palette = bloom ? shades : greens
    const i = xyz.length / 3
    if(lod===0){
      // A bent twig with two angled fans of leaves, curving away from the fork.
      const side=new V(cos(a),0,sin(a)), out=new V(-sin(a),0,cos(a))
      for(let j=0;j<=2;j++) for(let k=-1;k<=1;k++){
        const v=j*.5
        const depth=tall*(v-.28)*sin(tilt)+size*(.28-.32*k*k+.08*cos(4*a+j))
        const pos=center.clone().addScaledVector(out,depth).addScaledVector(side,k*size*(1+.1*sin(a+j)))
        pos.y+=tall*((2*v-1)*cos(tilt)-.22*k*k+.11*k*cos(a))
        const shade=palette[0].clone().lerp(palette[1],.3+.66*v).lerp(palette[2],light*v*.8)
        vertex(pos,shade,.063+.464*(k+1),.01+.98*v)
        const n=i+3*j+k+1
        if(j && k>-1) indices.push(n-4,n-3,n,n-4,n,n-1)
      }
      return
    }
    for (const y of [-1,1]) for (const x of [-1,1]) {
      const p = center.clone()
      p.x += size*x*cos(a) - tall*y*sin(a)*sin(tilt)
      p.z += size*x*sin(a) + tall*y*cos(a)*sin(tilt)
      p.y += tall*y*cos(tilt)
      const col = palette[y < 0 ? 0 : 1].clone().lerp(palette[y < 0 ? 1 : 2],light)
      vertex(p,col,x < 0 ? 0.063 : 0.99,y < 0 ? 0.01 : 0.99)
    }
    if (lod < 2) {
      const mid = center.clone().add(new V(-sin(a),0.25,cos(a)).multiplyScalar(size*0.36))
      vertex(mid,palette[1].clone().lerp(palette[2],light*0.35),0.53,0.5)
      indices.push(i,i+1,i+4,i+1,i+3,i+4,i+3,i+2,i+4,i+2,i,i+4)
    } else indices.push(i,i+1,i+2,i+2,i+1,i+3)
  }
  const buds = shrub ? shrubSkeleton(form%2) : skeleton(kind,form,lod,lod===3 ? ()=>{} : branch)
  if(lod===3 && !shrub) branch(new V(),new V(0,conifer?4:3,0),.20)
  for(const [i,{q,a,size,height}] of buds.entries()) {
    if(lod===3) continue
    const light=.13+.58*Math.min(1,(q.y-1)/4)
    const count=shrub ? [8,4,2][lod] : conifer ? [9,3,2][lod] : [19,7,2][lod]
    for(let j=0;j<count;j++) {
      const t=a+j*2.39996+i*.43
      const pos=q.clone()
      const v=1-2*(j+.5)/count
      const spread=Math.sqrt(1-v*v)*(lod===0?.54:lod===1?.45:.21)
      const radius=spread*size*(.92+.19*cos(i+t*4))
      pos.add(new V(-radius*sin(t),v*height*(lod===0?.49:.42),radius*cos(t)))
      const scale=shrub ? [.62,.8,1.15][lod]*(1+.19*sin(t*3.2)) : (lod===0?(conifer?.71:.49):lod===1?.78:1.2)*(1+.19*sin(t*3.2))
      const tilt=conifer?.31+.22*sin(t):.56*cos(t*4)+.24*v
      spray(pos,t,size*scale,height*scale*1.15,tilt,light+.21*v+.09*cos(t),shades[1] && v>-.3 && (i+j)%(lod===2?2:3)<1)
      if(!lod && !conifer && !shrub){
        // Folded leaves project past the textured interior, in all directions.
        const axis=new V(-sin(t),.42*v,cos(t)).normalize()
        const side=new V(cos(t),.3*sin(t),sin(t)).normalize()
        const tip=pos.clone().addScaledVector(axis,.055*size)
        for(const sign of [-1,1]){
          const n=xyz.length/3
          const end=tip.clone().addScaledVector(axis,.088).addScaledVector(side,sign*.075)
          end.y+=.08*sin(t*9)-.035
          const mid=tip.clone().lerp(end,.5)
          mid.y+=.027
          const tint=palette[1].clone().lerp(palette[2],.32+.29*v)
          vertex(tip,palette[0])
          vertex(mid.clone().addScaledVector(side,.036),tint)
          vertex(end,palette[2])
          vertex(mid.clone().addScaledVector(side,-.036),tint)
          indices.push(n,n+1,n+2,n,n+2,n+3)
        }
      }
    }
  }
  if(lod===3){
    // Reuse the same branch endpoints so the crown retains its spread.
    const tips=buds.filter(b=>!b.secondary)
    const last=shrub ? 6 : 17
    for(let i=0;i<last;i++){
      const {q,a,size,height}=tips[Math.floor(i*tips.length/last)]
      spray(q,a+i*2.4,size*1.48,height*1.44,.47*sin(i),.21+.12*q.y,shades[1] && i%3===1)
    }
  }
  const g = new T.BufferGeometry()
  for (const [key,data,stride] of [['position',xyz,3],['color',colors,3],['uv',uv,2]])
    g.setAttribute(key,new T.Float32BufferAttribute(data,stride))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

export function treeLibrary(snow) {
  const material = leafMaterial(snow), cache = new Map()
  const get = (kind, form, lod) => {
    const key = [kind,form,lod].join('/')
    if (!cache.has(key)) cache.set(key,treeGeometry(kind,form,lod))
    return {geometry:cache.get(key),material}
  }
  get.material = material
  return get
}

const edges = [30,80,160]
export function levelAt(distance, previous = -1) {
  // Avoid toggling at a boundary while walking.
  if (previous >= 0 && distance >= (edges[previous-1] ?? 0)-1 && distance < (edges[previous] ?? Infinity)+1)
    return previous
  return edges.filter(edge => distance >= edge).length
}
