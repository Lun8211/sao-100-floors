// ai_assisted: true · human_reviewed: false
// Shaped hardware in source mesh coordinates. Preserve packing & culling bounds.
import { KIT_INDEX as K } from './kit-layers.js';

const add = (p,d,k)=>p.map((x,i)=>x+d[i]*k);
const diff = (a,b)=>a.map((x,i)=>x-b[i]);
const cross = ([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
const unit = d=>d.map(x=>x/Math.hypot(...d));

// Draw along the grain. Hexagonal rods are used for shafts and cable ferrules.
export function rod(mesh,layer,a,b,r,ends=6,r2=r) {
  const axis = unit(diff(b,a));
  const u = unit(cross(axis,Math.abs(axis[1])>.9 ? [1,0,0] : [0,1,0]));
  const v = cross(axis,u);
  function at(p,k,s) {
    const t = Math.PI*2*(k+.5)/ends;
    return add(add(p,u,s*Math.cos(t)),v,s*Math.sin(t));
  }
  for (let j=0;j<ends;j++) {
    mesh.face(layer,at(a,j+1,r),at(b,j+1,r2),at(b,j,r2),at(a,j,r));
    if (j && j<ends-1) {
      mesh.face(layer,at(a,0,r),at(a,j+1,r),at(a,j,r));
      mesh.face(layer,at(b,0,r2),at(b,j,r2),at(b,j+1,r2));
    }
  }
}

// Extract long exposed edges of pitched roofs, rejecting internal triangulation.
// The ridgeline gets a folded cap, with narrow binding straps on long runs.
export function roofCaps(m,[P,N,,,L,I],mesh) {
  const edges = new Map(), scale = m.sc/65535;
  const top = m.off.map((x,i)=>x+m.ext[i]*scale);
  const point = i=>m.off.map((v,k)=>v+P[4*i+k]*scale);
  function safe(p,r) {
    return p.every((x,i)=>x>=m.off[i]+r && x<=top[i]-r);
  }
  // The exporter tessellates even flat roof panels. Collect both sides
  // of every horizontal edge before joining adjacent collinear intervals.
  for (let k=m.i0; k<m.i0+m.ni; k+=3) {
    const i = I[k]+m.v0, layer = L[4*i];
    if (layer!==K.roof_slate && layer!==K.roof_shingle && layer!==K.thatch) continue;
    if (N[4*i+1]<36) continue;
    const tri = [i,I[k+1]+m.v0,I[k+2]+m.v0];
    for (let j=0; j<3; j++) {
      const a = tri[j], b = tri[(j+1)%3], c = tri[(j+2)%3];
      if (Math.abs(P[a*4+1]-P[b*4+1])*scale>.008) continue;
      const rise = (P[a*4+1]-P[c*4+1])*scale;
      if (Math.abs(rise)<.04) continue;
      let p=point(a), q=point(b);
      const along = Math.abs(p[0]-q[0])<.008 ? 2 : 0;
      if (Math.abs(p[2-along]-q[2-along])>.008 || Math.abs(p[along]-q[along])<.16) continue;
      if (p[along]>q[along]) [p,q]=[q,p];
      const key = [along,P[a*4+1],P[a*4+2-along]].join('/');
      let group=edges.get(key);
      if (!group) { group=new Map(); edges.set(key,group); }
      const id = [p[along],q[along]].join('/');
      const entry = group.get(id);
      if (entry) {
        if ((rise>0)!==(entry.rise>0)) entry.shared=true;
      } else group.set(id,{p,q,along,rise,layer});
    }
  }
  const spans=[];
  for (const group of edges.values()) {
    let last;
    const byStart = (a,b)=>a.p[a.along]-b.p[b.along];
    for (const e of [...group.values()].filter(e=>!e.shared).sort(byStart)) {
      if (last && Math.abs(last.q[e.along]-e.p[e.along])<.025 && last.rise*e.rise>0) last.q=e.q;
      else { last=e; spans.push(e); }
    }
  }
  let used = 0;
  for (const {p,q,layer,rise} of spans) {
    const len = Math.hypot(...diff(q,p));
    if (len<2.35 || len>32 || used>=12) continue;
    const axis = unit(diff(q,p)), r = rise<0 ? .064 : layer===K.thatch ? .147 : .106;
    // Inset ends, avoid decorative fittings wrapping across the codec bounds.
    const a = add(p,axis,.19), b = add(q,axis,-.19);
    a[1] = b[1] = Math.min(p[1],top[1]-r-.021);
    if (p[1]-a[1]>.075 || !safe(a,r+.018) || !safe(b,r+.018)) continue;
    used++;
    rod(mesh,layer===K.roof_slate ? K.lead_sheet : K.timber_dark,a,b,r);
    const count = Math.max(1,Math.floor(len/2.35));
    for (let i=0;i<=count;i++) {
      const t = .13+(len-.64)*i/count;
      rod(mesh,i===0 || i===count ? K.bronze : K.iron_forged,add(a,axis,t-.052),add(a,axis,t+.052),r+.014);
    }
  }
}

export function fittingsByTrade(name,mesh) {
  const iron = K.iron_forged, brass = K.bronze, oak = K.timber_dark;
  // A pin has a recessed base and a smaller polished face. Keep every
  // fitting inside the source bounds so that LOD and culling stay valid.
  const pin=(x,y,z,r,h,layer=brass)=>rod(mesh,layer,[x,y,z],[x,y,z+h],r,6,r*.63);
  if (name==='s_barrowhall') {
    // Inlay the tide compass in the paving around the crystal's stone foot.
    const at=(i,r,h=.11)=>[r*Math.cos(i*Math.PI/16),h,-1+r*Math.sin(i*Math.PI/16)];
    for (let i=0;i<32;i++) {
      for (const r of [.72,1.02,1.7]) {
        const layer=r===1.02 ? iron : brass;
        mesh.face(layer,at(i,r),at(i+1,r),at(i+1,r+.035),at(i,r+.035));
      }
      if (i%4===0) {
        const end=i%8===0 ? 1.66 : 1.5;
        mesh.face(brass,at(i,.78,.115),at(i+.68,1.17,.115),at(i,end,.115),at(i-.68,1.17,.115));
        rod(mesh,iron,at(i,1.17,.109),at(i,1.17,.135),.047,6,.031);
      } else {
        mesh.face(brass,at(i+.16,1.65),at(i-.16,1.65),at(i,i%2 ? 1.55 : 1.38));
      }
    }
  }
  if (name==='notice_board') {
    // Ship's wheel on the empty pediment, clear of the paper notices.
    const at=(i,r,z)=>[r*Math.cos(i*Math.PI/4),2.49+r*Math.sin(i*Math.PI/4),z];
    for(let i=0;i<8;i++) {
      rod(mesh,brass,at(i,.237,.095),at(i+1,.237,.095),.021);
      rod(mesh,iron,at(i,.04,.078),at(i,.319,.078),.017);
      pin(...at(i,.236,.101),.024,.03);
    }
    pin(0,2.49,.031,.098,.083,iron);
    pin(0,2.49,.111,.063,.042);
    for (const side of [-1,1]) {
      const x=side*1.133;
      for (const y of [.94,2.03]) {
        mesh.face(iron,[x-.077,y-.055,.089],[x+.077,y-.055,.089],
          [x+.077,y+.055,.089],[x-.077,y+.055,.089]);
        pin(x,y,.079,.034,.035);
      }
      rod(mesh,brass,[side*.32,2.49,.057],[side*.85,2.49,.057],.016,5,.004);
    }
  }
  if (name==='bench') {
    for (const side of [-1,1]) {
      rod(mesh,oak,[side*.59,.23,0],[side*.36,.414,0],.038,4);
      for(const y of [.235,.355]) pin(side*.645,y,.11,.022,.026,iron);
    }
  }
  if (name==='chest') {
    // Domed brass lockplate and four broad strap rivets.
    for(const x of [-.292,.292]) for(const y of [.066,.344]) pin(x,y,.255,.018,.018);
    pin(0,.286,.244,.055,.021);
    pin(0,.298,.264,.013,.007,iron);
    mesh.face(iron,[-.01,.26,.269],[.01,.26,.269],[.004,.295,.269],[-.004,.295,.269]);
    for(const s of [-1,1]) rod(mesh,iron,[s*.055,.285,.259],[s*.267,.285,.259],.014,4,.005);
  }
  if (name==='crate') {
    for(const x of [-.343,.343]) for(const y of [.059,.56]) {
      const u=x>0 ? -1 : 1, v=y>.3 ? -1 : 1;
      const a=[x-.044*u,y-.043*v,.313], b=[x+.122*u,a[1],.313], c=[a[0],y+.12*v,.313];
      mesh.face(iron,a,...(u*v>0?[b,c]:[c,b]));
      pin(x,y,.307,.016,.009);
    }
  }
  if (name==='s_hullhouse') {
    // Lash each pair of recovered boat ribs to a single longitudinal spar.
    rod(mesh,oak,[0,4.72,7.26],[0,4.72,11.51],.136,9);
    for(const z of [8.5,9.9,11.3]) {
      for (const side of [-1,1]) {
        rod(mesh,oak,[side*.48,4.63,z],[0,4.81,z],.085);
        for(let k=0;k<3;k++) {
          const x=.22+.049*k;
          rod(mesh,K.rope,[side*x,4.83-x*.36,z],[side*(x+.046),4.814-x*.36,z],.114,9);
        }
      }
      rod(mesh,iron,[0,4.72,z-.063],[0,4.72,z+.063],.152,9);
    }
    // Strap hinges, clench nails and a pull ring on the plank door.
    for (const y of [.84,2.18]) {
      rod(mesh,iron,[-.71,y,7.469],[-.08,y,7.469],.039,4,.013);
      pin(-.53,y,7.456,.027,.058);
    }
    pin(.4,1.45,7.438,.062,.073,iron);
    const at=i=>[.4+.079*Math.cos(i*Math.PI/4),1.38+.079*Math.sin(i*Math.PI/4),7.512];
    for(let i=0;i<8;i++)rod(mesh,brass,at(i),at(i+1),.012,5);
  }
  if (name==='well') {
    // Winch drum, cranked axle, wound line and the bucket suspended below.
    const shaft = (x,y,r,l)=>rod(mesh,l,[x,1.98,0],[y,1.98,0],r,10);
    shaft(-1.04,1.13,.057,iron);
    shaft(-.38,.38,.112,oak);
    for (const side of [-1,1]) {
      shaft(side*.32,side*.37,.156,brass);
      shaft(side*.82,side*1.01,.098,iron);
    }
    for (let i=0;i<11;i++) shaft(-.286+i*.05,-.238+i*.05,.132,K.rope);
    rod(mesh,iron,[1.09,1.98,0],[1.09,1.73,.13],.039);
    rod(mesh,oak,[1.08,1.73,.13],[1.28,1.73,.13],.052);
    rod(mesh,K.rope,[0,1.99,.112],[0,1.21,.112],.018);
    for (const side of [-1,1]) rod(mesh,iron,[0,1.24,.112],[side*.177,1.06,.112],.014);
    const tub = (y,h,r,s,l)=>rod(mesh,l,[0,y,.112],[0,y+h,.112],r,12,s);
    tub(.76,.30,.145,.19,K.wood_weathered);
    tub(.78,.032,.155,.159,iron);
    tub(1.025,.041,.194,.196,brass);
  }
  if (name==='lamp_post' || name==='lantern') {
    const x = name==='lamp_post' ? .52 : 0, y = x ? 2.19 : 0;
    for (let j=0;j<6;j++) {
      const at = (i,h,r)=>[x+Math.cos(i*Math.PI/3)*r,y+h,Math.sin(i*Math.PI/3)*r];
      // An open lattice protects the panes without covering the flame.
      rod(mesh,brass,at(j,.035,.094),at(j+.5,.115,.09),.006,4);
      rod(mesh,brass,at(j+.5,.115,.09),at(j+1,.2,.094),.006,4);
      rod(mesh,brass,at(j,.021,.101),at(j+1,.021,.101),.012,4);
    }
  }
  if (name==='brazier') {
    for (let j=0;j<10;j++) {
      const at = (i,h,r)=>[Math.cos(i*Math.PI/5)*r,h,Math.sin(i*Math.PI/5)*r];
      rod(mesh,brass,at(j,.61,.286),at(j+1,.61,.286),.023,5);
      rod(mesh,iron,at(j,.52,.21),at(j,.735,.289),.026,5,.014);
    }
  }
  if (name==='s_rimbarn') {
    // The loading deck projects out over a hillside. The cut backs of the
    // braces were visible from the road below. Seat them in a timber sill.
    for (const x of [-6,-3,0,3,6,7.6]) {
      rod(mesh,oak,[x,-5.22,6.38],[x,.66,6.38],.19,6);
      rod(mesh,iron,[x,.06,6.38],[x,.23,6.38],.205,6);
      if (x<6) rod(mesh,oak,[x,.24,6.32],[x+3,-2.96,6.32],.135,4);
    }
    rod(mesh,oak,[-8,.43,6.38],[8,.43,6.38],.244,4);
    rod(mesh,oak,[-8,.43,4.18],[8,.43,4.18],.244,4);
  }
  if (name==='s_rivetpost') {
    const at = (i,y,r)=>[Math.sin(i*Math.PI/4)*r,y,Math.cos(i*Math.PI/4)*r];
    for (let j=0;j<8;j++) {
      rod(mesh,iron,at(j,10.43,2.07),at(j,13.25,2.07),.109,6);
      rod(mesh,brass,at(j,12.41,2.07),at(j,12.59,2.07),.14,6);
      rod(mesh,iron,at(j,11.97,2.07),at(j+.48,12.79,2.07),.07,4);
      rod(mesh,iron,at(j,12.78,2.07),at(j+1,12.78,2.07),.09,4);
    }
  }
  if (name==='s_rotor' || name==='s_wheel' || name==='s_sails_mid' || name==='s_sails_big') {
    const mill = name==='s_wheel', z = mill ? .86 : name==='s_rotor' ? .52 : .86;
    const r = mill ? .37 : .535;
    rod(mesh,brass,[0,0,z-.09],[0,0,z+.054],r,12,r*.81);
    for (let i=0;i<8;i++) {
      const x = r*.66*Math.sin(i*Math.PI/4), y = r*.66*Math.cos(i*Math.PI/4);
      rod(mesh,iron,[x,y,z+.05],[x,y,z+.078],.046,6,.035);
    }
  }
  if (name==='s_windgap') {
    // Bronze index marks around the stone aperture; keep the rotor clear.
    for (let i=0;i<48;i++) {
      const a = Math.PI*i/24, x = Math.sin(a)*6.94, y = 9.4+Math.cos(a)*6.94;
      rod(mesh,i%4===0 ? brass : iron,[x,y,2.68],[x,y,3.14],i%4===0 ? .148 : .075,6,.04);
    }
  }
  if (name==='s_eastmill') {
    // Carry the elevated mill house on a central trestle with two pairs of knees.
    for (const s of [-1,1]) {
      rod(mesh,oak,[s*.33,2.72,0],[s*2.12,4.94,0],.18,4);
      rod(mesh,oak,[0,2.72,s*.33],[0,4.94,s*2.64],.18,4);
    }
    rod(mesh,oak,[0,2.38,0],[0,5.12,0],.46,10);
    for (const h of [2.68,3.33,4.55]) rod(mesh,iron,[0,h,0],[0,h+.16,0],.49,10);
  }
}
