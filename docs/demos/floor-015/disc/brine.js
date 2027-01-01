// ai_assisted: true · human_reviewed: false
// A single saltworks draw can contain a flume and several disconnected
// cataracts. Recover each ribbon once, before discarding the CPU buffers.
// Only the fall shader reads these four otherwise unused material bytes.
export function chartFlows(m,P,U,K,I,start,end,outlets) {
  const parent=new Map();
  function find(i) {
    if (!parent.has(i)) parent.set(i,i);
    while(parent.get(i)!==i) i=parent.get(i);
    return i;
  }
  for (let j=start;j<end;j+=3) {
    const root=find(I[j]);
    parent.set(find(I[j+1]),root);
    parent.set(find(I[j+2]),root);
  }
  const groups=new Map();
  for (const i of parent.keys()) {
    const root=find(i);
    if (!groups.has(root)) groups.set(root,[]);
    groups.get(root).push(i);
  }
  const coord=(i,axis)=>m.off[axis]+P[i*4+axis]*m.sc/65535;
  const along=i=>U[2*i+1]*64/65535-32;
  for (const ids of groups.values()) {
    if (ids.length<3) continue;
    const low=Math.min(...ids.map(along)), high=Math.max(...ids.map(along));
    const length=high-low;
    if(length<.02) continue;
    const dy=Math.max(...ids.map(i=>coord(i,1)))-Math.min(...ids.map(i=>coord(i,1)));
    const chute=dy/length<.27;
    // The two high timber spouts are above the stair headroom. Deflect
    // their jets towards the open receiver. Shift the two low stone
    // weirs as a whole, keeping the launch edge at the upper waterline.
    if (!chute) divertWeir(m,ids,P,coord,along,low,length);
    const width=Math.max(.1,...ids.map(i=>Math.abs(U[i*2]*64/65535-32)));
    for (const i of ids) {
      const t=(along(i)-low)/length;
      K[4*i]=Math.round(255*t);
      K[4*i+1]=Math.min(255,Math.round(length*4));
      K[4*i+2]=Math.min(255,Math.round(width*40));
      K[4*i+3]=chute?2:1;
    }
    if (chute || m.lod!==0) continue;
    const lip=ids.filter(i=>along(i)>high-.04);
    const centre=[0,1,2].map(k=>lip.reduce((a,i)=>a+coord(i,k),0)/lip.length);
    outlets.push({centre,width});
  }
}

// One bilinear lookup for spray, travel distance, impact height and
// turbulence. Map the actual outfalls, not the whole terrace to one plane.
export const atlasSize=256, span=160;
export function traceOutlets(data,outlets) {
  data.fill(0);
  const unit=span/atlasSize;
  for(const {centre:[x,y,z],width} of outlets) {
    const r=Math.min(7,2.9+width*1.2);
    const u=(x+span/2)/unit-.5,v=(z+span/2)/unit-.5;
    for(let j=Math.max(0,Math.floor(v-r/unit));j<=Math.min(atlasSize-1,v+r/unit);j++)
      for(let i=Math.max(0,Math.floor(u-r/unit));i<=Math.min(atlasSize-1,u+r/unit);i++) {
        const delta=Math.hypot(i-u,j-v)*unit;
        const k=4*(j*atlasSize+i), strength=Math.round(255*(1-delta/r));
        if(strength<=data[k]) continue;
        data[k]=strength;
        data[k+1]=Math.round(delta*32);
        data[k+2]=Math.round(Math.min(63.75,Math.max(0,y))*4);
        data[k+3]=Math.round(Math.min(1,width/3)*255);
      }
  }
}

// Reject mouths ending over a rock face or the sea. A fall may extend
// slightly into its receiver, so use the receiver's actual surface height.
export function poolContacts(outlets,models,P,I) {
  const pools=Object.entries(models).filter(([cls,m])=>/^water(?!fall)/.test(cls)&&m.lods[0]);
  const contacts=[];
  for(const {centre:[x,y,z],width} of outlets) {
    let best=Infinity;
    for(const [,m] of pools) {
      const [ox,oy,oz]=m.off;
      if (x<ox || x>ox+m.ext[0] || z<oz || z>oz+m.ext[2]) continue;
      const scale=m.sc/65535, u=(x-ox)/scale, v=(z-oz)/scale;
      const {start,count}=m.lods[0];
      for(let k=start/4;k<start/4+count;k+=3) {
        const a=4*I[k], b=4*I[k+1], c=4*I[k+2];
        const ax=P[a],az=P[a+2],bx=P[b]-ax,bz=P[b+2]-az,cx=P[c]-ax,cz=P[c+2]-az;
        const det=bx*cz-bz*cx;
        if (!det) continue;
        const s=((u-ax)*cz-(v-az)*cx)/det, t=((v-az)*bx-(u-ax)*bz)/det;
        if (s<0 || t<0 || s+t>1) continue;
        const h=oy+scale*((1-s-t)*P[a+1]+s*P[b+1]+t*P[c+1]);
        if(Math.abs(h-y)<Math.abs(best-y)) best=h;
      }
    }
    if (Math.abs(best-y)<1.2) contacts.push({centre:[x,best,z],width});
  }
  return contacts;
}

// Local saltworks coordinates. Select by the lip, not by vertex order:
// meshopt uses different indices and sampling for the distant ribbon.
function divertWeir(m,ids,P,coord,along,low,length) {
  const start=ids.filter(i=>along(i)<low+.05);
  const mean=k=>start.reduce((sum,i)=>sum+coord(i,k),0)/start.length;
  const x=mean(0),z=mean(2);
  const routes=[
    // crest x,z; deflection x,z; high spout
    [-28.6,-8.8,-2.65,0,true],
    [14.6,-21,-2.6,2.38,true],
    [-12.7,-33.15,0,-1.66,false],
    [1.34,4.12,2.65,0,false]
  ];
  const route=routes.find(([u,v])=>Math.hypot(x-u,z-v)<.95);
  if(!route) return;
  const [,,dx,dz,jet]=route;
  const moved=[];
  for (const i of ids) {
    const t=(along(i)-low)/length;
    const fraction=jet ? Math.sqrt(t)*(1.5-.5*t) : 1;
    const X=Math.round(P[4*i]+dx*fraction*65535/m.sc);
    const Z=Math.round(P[4*i+2]+dz*fraction*65535/m.sc);
    if(X<0 || X>65535 || Z<0 || Z>65535) return;
    moved.push([i,X,Z]);
  }
  for(const [i,X,Z] of moved) {
    P[4*i]=X;
    P[4*i+2]=Z;
    m.ext[0]=Math.max(m.ext[0],X);
    m.ext[2]=Math.max(m.ext[2],Z);
  }
}
