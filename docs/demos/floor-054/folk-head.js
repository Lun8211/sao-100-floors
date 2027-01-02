// MIT · ai_assisted: true · human_reviewed: true
// Bare heads for the residents. Each face sheet stretches one table of sparse
// cross sections, then lids, irises, brows and lips are laid on the curved
// surface so they close and slide along it. Workshop units are mm above the
// chin of a 232 mm head, front of the skull towards +Z.
import {part,lit,tint,clip,mix,ease,bell,at,refine,TAU} from './folk-form.js';
const {sin,cos,sqrt,PI,abs,max,pow,hypot,log}=Math;

// height, half width, front on the centre line, side plane, back.
const SKULL=[[0,5,66,64,60],[5,13,71,58,46],[12,22,75,47,28],[22,34,78,32,8],[34,46,79.5,20,-10],
  [46,56,80.5,12,-28],[58,63.5,81.5,8,-48],[70,69,82.5,6,-66],[84,73.5,83.5,4,-82],[100,76.5,84,2,-94],
  [118,78,85,1,-101],[136,78.5,87,0,-105],[154,78,88,0,-106],[172,75,85,0,-103],[190,69,77,0,-96],
  [206,59,64,0,-84],[219,43,46,0,-63],[228,24,25,0,-36],[232,.01,2,0,-4]];

// The measured head of one face sheet. `depth` is the skin, `surf` a point
// `lift` mm off the bare skull at a heading, for hair and headwear.
export function skullOf(f){
  const unit=f.height/232,E=f.eye,M=f.mouth,N=f.nose;
  const rows=refine(SKULL.map(([y,w,a,s,b])=>{
    const jaw=1-ease(46,92,y),tip=1-ease(4,26,y),top=ease(150,205,y);
    const wide=w*(f.wide??1)*(1+((f.jaw??1)-1)*jaw*(1-tip)+((f.chinWide??1)-1)*tip)*(1+((f.dome??1)-1)*top);
    return [y,max(.01,wide),a*(f.deep??1)+(f.chinOut??0)*tip,s,b*(f.deep??1)];
  }),2);
  const row=y=>at(rows,y);
  const base=(x,y)=>{const r=row(y),c=sqrt(max(0,1-(x/r[1])**2));return r[3]+(r[2]-r[3])*pow(c,f.flat??.72)};
  function relief(x,y){
    const ax=abs(x),up=clip((N.root-y)/(N.root-N.tip));
    const ridge=y>=N.tip?N.out*pow(up,N.curve??1.25):N.out*ease(N.tip-(N.drop??8),N.tip,y);
    return ridge*bell(x,mix(N.bridge??4.6,N.wide??7.5,up*up))
      +(N.wing??1.3)*bell(ax-(N.wide??7.5)*.95,3.4)*bell(y-(N.tip-3.5),3.4)
      -(f.socket??2.2)*bell(ax-E.x,17)*bell(y-E.y,11)
      +(f.ridge??.5)*bell(ax-E.x,24)*bell(y-(E.y+E.up+9),5.5)
      +(f.cheek??2.4)*bell(ax-45,22)*bell(y-74,16)
      +(f.lips??1.8)*bell(x,15)*bell(y-M.y,6.5)
      -1.1*bell(x,11)*bell(y-(M.y-10),4)
      +(f.chinBall??2)*bell(x,19)*bell(y-17,11);
  }
  const depth=(x,y)=>base(x,y)+relief(x,y);
  const P=(x,y,z)=>[x*unit,f.chin+y*unit,z*unit];
  // Below `floor` the section stays that of `floor`, so a lock hangs straight.
  function surf(a,y,lift=0,floor=0){
    const r=row(max(y,floor)),k=cos(a),x=r[1]*sin(a);
    const z=k>0?r[3]+(r[2]-r[3])*pow(k,f.flat??.72):r[3]+(r[3]-r[4])*k;
    const dx=x,dy=max(y,floor)-128,dz=z+8,l=hypot(dx,dy,dz)||1;
    return P(x+lift*dx/l,y+lift*dy/l,z+lift*dz/l);
  }
  // A point on the skin raised by `raise` mm, and the way from there to a neighbour.
  const on=(x,y,raise=0)=>P(x,y,depth(x,y)+raise);
  const move=(x,y,raise,dx,dy)=>{const a=on(x,y,raise),b=on(x+dx,y+dy,raise);return [b[0]-a[0],b[1]-a[1],b[2]-a[2]]};
  return {f,unit,rows,row,depth,P,surf,on,move};
}
// Where the scalp begins at heading `a`, unless the sheet draws its own line.
const hairline=a=>{const t=abs(a)/PI;return t<.42?mix(176,150,ease(.16,.42,t)):mix(150,52,ease(.42,.62,t))};

export function head(add,K){
  const f=K.f,E=f.eye,M=f.mouth,N=f.nose,line=f.hairline??hairline;
  const lash=f.lash??'#2b1a1c',shadow=f.shadow??tint(f.skin,'#7a3a3a',.42);
  // Rows at the table sections plus the heights where the profile turns.
  const ys=[...K.rows.map(r=>r[0]),N.tip,N.tip-3,N.tip-(N.drop??8),N.tip+7,M.y,M.y+5,M.y-5,E.y,E.y+E.up,E.y-E.down]
    .sort((a,b)=>a-b).filter((y,i,all)=>!i||y-all[i-1]>2.6);
  const F=part(add,'Face'),n=f.columns??40;
  const first=F.grid(n,ys.length-1,(u,v,i,j)=>{
    const t=2*u-1,a=PI*t*(.38+.62*t*t),y=ys[j],r=K.row(y),k=cos(a),x=r[1]*sin(a),ax=abs(x);
    const z=k>0?K.depth(x,y):r[3]+(r[3]-r[4])*k;
    let c=tint(f.skin,shadow,clip(.6*clip((.4-k)*2)+.55*clip((15-y)/15)*clip(1.1-k)));
    c=tint(c,f.blush,(f.rosy??.3)*bell(ax-46,16)*bell(y-76,10)*clip(3*k));
    c=tint(c,f.blush,.2*bell(x,7)*bell(y-N.tip-1,5));
    c=tint(c,shadow,.34*bell(x,8)*bell(y-(N.tip-(N.drop??8)+1),2.4));
    c=tint(c,shadow,.18*bell(ax-E.x,15)*bell(y-(E.y+E.up+2),5));
    if(f.paint)c=f.paint(c,x,y,k);
    if(y>line(a))c=f.scalp;
    const lift=k>0?bell(ax-43,22)*bell(y-80,13):0;
    return [K.P(x,y,z),c,'Head',null,lift>.02?[0,2.6*lift*K.unit,.5*lift*K.unit]:null];
  });
  F.cap(first,n+1,K.P(0,0,63),shadow,'Head');
  F.done();
  const m=f.detail??10,bend=(u,peak)=>sin(PI*pow(clip(u),log(.5)/log(peak)));
  const W=part(add,'Eyes'),L=part(add,'Lids'),I=part(add,'Lashes'),B=part(add,'Brows');
  for(const s of [-1,1]){
    const X=u=>s*(E.x+(2*u-1)*E.w),Y0=u=>E.y+(E.tilt??0)*(2*u-1)*E.w;
    const up=u=>Y0(u)+E.up*pow(bend(u,E.peak??.45),E.full??.8);
    const lo=u=>Y0(u)-E.down*bend(u,E.sag??.58);
    const shut=u=>mix(lo(u),up(u),E.rest??.14);
    const arc=u=>sin(PI*clip(u));
    const centre=[s*E.x,E.y+(E.up-E.down)/2];
    const out=(x,y,d)=>{const dx=x-centre[0],dy=y-centre[1],l=hypot(dx,dy)||1;return [x+dx/l*d,y+dy/l*d]};
    W.grid(m,2,(u,v)=>{const x=X(u),y=mix(lo(u),up(u),v);return [K.on(x,y,.5),tint(E.white??'#f7f0ea','#8b9db4',.45*v*v),'Head']});
    // The iris sits on the lower lid and the upper lid covers its top.
    const R=E.iris,cx=s*(E.x-(E.toe??0)),cy=lo(.5)+R*(E.sit??.9),travel=E.travel??3.4;
    const rings=[0,.4,.5,.84,1],dark=E.pupil??'#21151c';
    W.grid(12,4,(u,v,i,j)=>{
      const q=rings[j],a=TAU*u,x=cx+R*(E.oval??.88)*q*sin(a),y=cy+R*q*cos(a);
      const c=j<2?dark:j===4?tint(E.color,dark,.72):j===2?tint(E.color,dark,clip(.45+.5*cos(a))):tint(tint(E.color,dark,clip(.55*cos(a))),E.glow??'#ffe9b0',.42*clip(-cos(a)));
      return [K.on(x,y,.9),c,'Head',null,null,K.move(x,y,.9,travel,0)];
    },true);
    for(const [hx,hy,hr] of [[-.34,.42,.25],[.36,-.44,.12]]){
      const x0=cx+hx*R,y0=cy+hy*R,slide=K.move(x0,y0,1.2,travel,0);
      const c=W.vert(K.on(x0,y0,1.25),'#ffffff','Head',null,null,slide),ring=[];
      for(let i=0;i<6;i++)ring.push(W.vert(K.on(x0+hr*R*sin(TAU*i/6),y0+hr*R*cos(TAU*i/6),1.2),'#ffffff','Head',null,null,slide));
      for(let i=0;i<6;i++)W.tri(ring[i],ring[(i+1)%6],c);
    }
    // Both lids sweep to one closing line. The band fades into the socket.
    const drop=u=>shut(u)-up(u)-.5*arc(u),rise=u=>shut(u)-lo(u)+.5*arc(u);
    const squint=u=>(E.squint??1.3)*arc(u);
    L.grid(m,2,(u,v,i,j)=>{
      const [x,y]=out(X(u),up(u),[7.5,2.4,0][j]),raise=[.4,1.6,1.75][j],k=[0,.5,1][j];
      const c=tint(f.skin,shadow,[.1,.3,.2][j]);
      return [K.on(x,y,raise),c,'Head',k?K.move(x,y,raise,0,k*drop(u)):null,k?K.move(x,y,raise,0,-.45*k*squint(u)):null];
    });
    L.grid(m,1,(u,v,i,j)=>{
      const [x,y]=out(X(u),lo(u),j?0:5),raise=j?1.45:.4;
      return [K.on(x,y,raise),tint(f.skin,f.blush,j?.12:.05),'Head',j?K.move(x,y,raise,0,rise(u)):null,j?K.move(x,y,raise,0,squint(u)):null];
    });
    // Lash line with a wing past the outer corner.
    const wing=E.wing??.16,cols=m+(wing?2:0);
    I.grid(cols,1,(q,v,i,j)=>{
      const u=i/m,past=max(0,u-1),x=X(u),thick=past?(E.lash??1.6)*.55*(1-past/wing):(E.lash??1.6)*(.3+.7*sin(PI*pow(u,.7)));
      const y=(past?Y0(1)+(E.flick??.5)*past*E.w*2:up(u))+(j?max(.15,thick):-.35);
      const d=past?0:drop(u),sq=past?0:-.45*squint(u);
      return [K.on(x,y,1.95),lash,'Head',d?K.move(x,y,1.95,0,d):null,sq?K.move(x,y,1.95,0,sq):null];
    });
    if(E.under)I.grid(m>>1,1,(q,v,i,j)=>{
      const u=.42+.58*q,x=X(u),y=lo(u)-(j?E.under*sin(PI*q):0)+.2;
      return [K.on(x,y,1.6),tint(f.skin,lash,.6),'Head',K.move(x,y,1.6,0,rise(u)),K.move(x,y,1.6,0,squint(u))];
    });
    // Brow: inner end, arch, tail. Thickest a third of the way along.
    const b=f.brow,path=refine([[b.inner[0]-1,b.inner[1]-.5,0],[...b.inner,b.thick],[...b.arch,b.thick*.92],[...b.tail,b.thick*.3],[b.tail[0]+1,b.tail[1]-1,0]],2).slice(2,-2);
    B.grid(path.length-1,1,(u,v,i,j)=>{
      const [x0,y0,t]=path[i],x=s*x0,y=y0+(j?.5:-.5)*max(.25,t)*2,e=ease(0,.5,u);
      return [K.on(x,y,1.5),b.color,'Head',K.move(x,y,1.5,0,-.6),K.move(x,y,1.5,0,mix(.6,1.5,e))];
    });
  }
  W.done();L.done();I.done();B.done();
  // Mouth: teeth and tongue lie under two lip bands that part along one line.
  const O=part(add,'Mouth'),w=M.w,lipY=u=>M.y+(M.curl??.8)*(2*u-1)**2,mx=u=>(2*u-1)*w,mid=u=>sin(PI*u);
  const corner=u=>pow(abs(2*u-1),1.5),widen=u=>(2*u-1)*abs(2*u-1);
  const smileAt=(x,y,raise,u)=>K.move(x,y,raise,(M.stretch??1.6)*widen(u),(M.lift??2.3)*corner(u)-.3*mid(u));
  const mk=f.detail??10;
  const inside=[[1,'#f4ece2'],[-1.5,'#f4ece2'],[-1.8,'#5a1d25'],[-7,'#b34f52']];
  O.grid(mk,3,(u,v,i,j)=>{
    const [d,c]=inside[j],x=mx(u)*.86,y=lipY(u)+(j<3?d:d*mid(u)-1.8*(1-mid(u)));
    return [K.on(x,y,.3),c,'Head'];
  });
  const lip=tint(f.skin,M.color??'#c9605a',M.tone??.4);
  O.grid(mk,1,(u,v,i,j)=>{
    const x=mx(u)*(j?1:1.12),y=lipY(u)+(j?0:(M.upper??6)*(.35+.65*mid(u))),raise=j?1.35:.4;
    return [K.on(x,y,raise),j?lip:f.skin,'Head',null,j?smileAt(x,y,raise,u):null,null,j?K.move(x,y,raise,0,(M.show??1.1)*pow(mid(u),1.2)):null];
  });
  O.grid(mk,1,(u,v,i,j)=>{
    const x=mx(u)*(j?1:1.12),y=lipY(u)-(j?0:(M.lower??7.5)*(.3+.7*mid(u))),raise=j?1.2:.4;
    const open=-(M.open??5.2)*pow(mid(u),1.1);
    return [K.on(x,y,raise),j?tint(lip,f.skin,.25):f.skin,'Head',null,j?smileAt(x,y,raise,u):null,null,K.move(x,y,raise,0,j?open:.3*open)];
  });
  // The drawn lip line rides the upper lip.
  O.grid(mk,1,(u,v,i,j)=>{
    const x=mx(u)*1.04,t=(M.ink??.55)*(.55+.45*corner(u)),y=lipY(u)+(j?t:-t),raise=1.6;
    return [K.on(x,y,raise),M.line??tint(f.skin,'#5a2422',.8),'Head',null,smileAt(x,y,raise,u),null,K.move(x,y,raise,0,(M.show??1.1)*pow(mid(u),1.2))];
  });
  O.done();
  // Ears open forwards: deep concha, rolled helix, and a lobe that turns in.
  const A=part(add,'Ears'),ear=f.ear??{};
  const shell=[[0,2.5,.55],[.45,4.2,.7],[.85,8.5,1.04],[1,5,.9],[.92,.5,.62]];
  for(const s of [-1,1]){
    const y0=ear.y??88,z0=ear.z??-7,h=ear.tall??16.5,d=ear.deep??9.5,x0=K.row(y0)[1]-1.5;
    A.grid(10,4,(u,v,i,j)=>{
      const [q,o,glow]=shell[j],a=TAU*u,back=.5+.5*sin(a),up=cos(a);
      const y=y0+q*h*up*(up<0?.86:1),z=z0-q*d*sin(a)-.28*q*h*up;
      return [K.P(s*(x0+(ear.out??1)*o*(.25+.75*back)),y,z),lit(tint(f.skin,f.blush,.22*(1-q)),glow),'Head'];
    },true);
  }
  A.done();
}
// A round spot laid on the skin: freckles, moles, a patch of rouge.
export function dots(add,K,spots,color,name='Marks'){
  const S=part(add,name);
  for(const [x,y,r] of spots){
    const c=S.vert(K.on(x,y,.5),color,'Head'),ring=[];
    for(let i=0;i<5;i++)ring.push(S.vert(K.on(x+r*sin(TAU*i/5),y+r*cos(TAU*i/5),.45),color,'Head'));
    for(let i=0;i<5;i++)S.tri(ring[i],ring[(i+1)%5],c);
  }
  S.done();
}
