// ai_assisted: true · human_reviewed: false
// GLB sections are quantised independently. Join a boundary only when the
// other section has the complete edge in reverse winding. Never weld a nearby
// ledge to a stair, or two edges belonging to the same section.
const tolerance = .025;
const dist2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2;
const key=(x,y,z)=>x*2**34+y*2**17+z;

function boundary(part) {
  const p=part.attributes.position.array, index=part.index.array;
  const points=new Map(), refs=[], edges=new Map();
  for(let i=0;i<p.length;i+=3) {
    const x=p[i],y=p[i+1],z=p[i+2], id=x+','+y+','+z;
    let q=points.get(id);
    if(!q) {
      q={x,y,z,part,at:[],id:points.size};
      points.set(id,q);
    }
    q.at.push(i);
    refs.push(q);
  }
  const edge=(a,b)=>{
    if(a===b)return;
    const k=Math.min(a.id,b.id)*points.size+Math.max(a.id,b.id);
    edges.set(k,edges.has(k)?null:{a,b});
  };
  for(let i=0;i<index.length;i+=3){
    const a=refs[index[i]],b=refs[index[i+1]],c=refs[index[i+2]];
    edge(a,b);edge(b,c);edge(c,a);
  }
  return [...edges.values()].filter(Boolean);
}

export function stitchSections(parts) {
  const ends=new Map(), limit=tolerance*tolerance;
  let pairs=0;
  const cell=(v)=>Math.floor(v/tolerance);
  for(const part of parts) {
    const open=boundary(part);
    for(const e of open) {
      const {a,b}=e;
      let best, score=Infinity;
      const x=cell(a.x),y=cell(a.y),z=cell(a.z);
      for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++)for(let k=z-1;k<=z+1;k++){
        const list=ends.get(key(i,j,k));
        if(!list) continue;
        for(const other of list) {
          if(other.matched)continue;
          const u=other.b,v=other.a;
          if((a.peer && a.peer!==u)||(b.peer && b.peer!==v)||
             (u.peer && u.peer!==a)||(v.peer && v.peer!==b))continue;
          const d=dist2(a,u),f=dist2(b,v);
          if(d<=limit && f<=limit && d+f<score){score=d+f;best=other;}
        }
      }
      if(!best) continue;
      e.matched=best.matched=true;
      pairs++;
      for(const [v,u] of [[a,best.b],[b,best.a]]) {
        if(v.peer)continue;
        v.peer=u;u.peer=v;
        for(const q of [v,u]){
          const p=q.part.attributes.position.array;
          for(const at of q.at) {
            p[at]=(v.x+u.x)*.5;p[at+1]=(v.y+u.y)*.5;p[at+2]=(v.z+u.z)*.5;
          }
        }
      }
    }
    for(const e of open)if(!e.matched){
      const {x,y,z}=e.b,k=key(cell(x),cell(y),cell(z));
      let list=ends.get(k);
      if(!list)ends.set(k,list=[]);
      list.push(e);
    }
  }
  return pairs;
}
