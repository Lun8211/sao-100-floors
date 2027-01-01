// The shaders of boss-fx.js. Painted water: a deep body that lets a little through, thin light strokes that run with it, white only where it
// breaks. No glow. The pictures are grey; the colours are the floor's.
import { ROUND, STROKES, missing } from './boss-fx-core.js';

// A ring of water has no seam: `far` is farSide() of boss-fx-core.js in the vertex shader, and closes() is what each look-up makes up there.
export const far = 'float farSide(float turn) { float k=clamp((abs(turn)-1.)/2.14159265,0.,1.); return sign(turn)*k*k*(.75-.25*k); }';
export function closes(name) {
  const {long,flow:[x,y],web,slow,webs} = ROUND[name], {wide,thin,some} = STROKES, by = share => missing(share,long).toFixed(5), two = (a, b) => `vec2(${by(a)},${by(b)})*vFar`;
  return {strokes:[two(x*wide[0],y*wide[1]),two(x*thin[0],y*thin[1]),two(y*some[0],x*some[1])].join(','),web:two(web,0),slow:two(slow,0),webs:webs.map(n => two(web*n,0))};
}
const ends = closes('wave');
const paint = `
  uniform float uTime,uLight; uniform vec3 uDeep,uBody,uPale,uFoam; uniform sampler2D uNet;
  // The picture holds a net of foam in green and long strokes, that run along its first axis, in blue.
  float net(vec2 p) { return texture2D(uNet,p).g; }
  float runs(vec2 p) { return texture2D(uNet,p).b; }
  float cut(float edge, float v) { float w=max(fwidth(v),.004); return smoothstep(edge-w,edge+w,v); }
  float soft(float edge, float wide, float v) { return smoothstep(edge-wide,edge+wide,v); }
  // From deep to pale over soft steps, never past half of pale.
  vec3 water(float t) { return mix(mix(uDeep,uBody,soft(.36,.16,t)),uPale,.48*soft(.78,.14,t)); }
  // Strokes along p.x: few, of different width and length, most of the water has none.
  float strokes(vec2 p, vec2 a, vec2 b, vec2 c) {
    float wide=runs(p*vec2(.6,.42)+vec2(.13,.37)+a), thin=runs(p+b), some=runs(p.yx*vec2(.19,.23)+.61+c);
    return max(soft(.78,.07,thin)*soft(.5,.12,some),.75*soft(.74,.06,wide)*soft(.52,.1,1.-some));
  }
  float strokes(vec2 p) { return strokes(p,vec2(0.),vec2(0.),vec2(0.)); }
  void done(vec3 c, float a) { gl_FragColor=vec4(c*uLight,a); 
    #include <colorspace_fragment>
  }`;
// Water stays low beside the hero and on the line from the camera to him.
const space = `
  uniform float uTime,uCalm; uniform vec3 uHero,uEye; uniform vec4 uSlabs[4];
  float duck(vec2 p) {
    vec2 d=uEye.xz-uHero.xz; float t=clamp(dot(p-uHero.xz,d)/max(dot(d,d),.001),0.,1.);
    return smoothstep(.9,2.3,length(p-uHero.xz-d*t));
  }
  float held(float high, vec2 p) { return mix(min(high,.6),high,duck(p)); }
  // How high the crest stands along the wave, the same as crest() in boss-fx-core.js: uneven, and at two places broken down to a third.
  // Never broken near the hero: there he must see all of what strikes him.
  vec2 crest(float turn, float seed, vec2 at) {
    float n=sin(turn*1.5+seed*3.)*.42+sin(turn*3.5-seed*2.+uTime*1.3)*.34+sin(turn*8.5+seed*5.+uTime*2.6)*.24;
    float gap=smoothstep(.7,.95,sin(turn+seed*7.+.8*sin(turn*.5+seed*3.)))*smoothstep(4.,7.,length(at-uHero.xz));
    return vec2((.72+.34*n)*(1.-.7*gap),gap);
  }`;

export const wave = {
  vertex:space+`
  attribute vec4 aAt,aRun,aLook; varying float vAlong,vUp,vHigh,vStrength,vGap,vTall,vFar;
  ${far}
  // Behind a slab the wave is broken: the same rule as sheltered() in boss-fx-core.js.
  float lee(vec2 p, vec2 from, vec2 way, float straight) {
    float open=1.;
    for (int i=0;i<4;i++) {
      vec4 s=uSlabs[i]; if (s.w<.5) continue;
      float along,across,wide=s.z,start=0.;
      if (straight>.5) { along=dot(p-s.xy,way); across=abs((p.x-s.x)*way.y-(p.y-s.y)*way.x); }
      else { vec2 d=s.xy-from; float far=length(d); if (far<.5) continue; d/=far; along=dot(p-from,d); across=abs((p.x-from.x)*d.y-(p.y-from.y)*d.x); start=far; wide*=along/far; }
      if (along>start && along<start+3.2) open=min(open,smoothstep(wide*.8,wide*1.15,across));
    }
    return mix(.14,1.,open);
  }
  // From the long back over the crest, which leans forward and hangs over, to the foot in front: ahead and up, in heights.
  vec2 shape(float v) {
    vec2 p[8]; p[0]=vec2(-2.,-.06); p[1]=vec2(-1.7,0.); p[2]=vec2(-.95,.3); p[3]=vec2(-.3,.82); p[4]=vec2(.1,1.); p[5]=vec2(.36,.74); p[6]=vec2(.08,0.); p[7]=vec2(.05,-.5);
    float at=clamp(v,0.,1.)*5.; int i=int(min(4.,floor(at))); float k=at-float(i); vec2 a=p[i],b=p[i+1],c=p[i+2],d=p[i+3];
    vec2 q=.5*((2.*b)+(c-a)*k+(2.*a-5.*b+4.*c-d)*k*k+(3.*b-a-3.*c+d)*k*k*k);
    q=vec2(min(q.x,.36),max(q.y,0.));
    if (uCalm>.5) q.x=min(q.x,(1.-q.y)*.3-.05);
    return q;
  }
  void main() {
    float straight=aAt.w, s=position.x, v=position.y, seed=aRun.w; vec2 way,at; float angle=0.; vFar=0.;
    if (straight>.5) { way=vec2(sin(aLook.x),cos(aLook.x)); at=aAt.xz+vec2(way.y,-way.x)*s*aRun.x; vAlong=s*aRun.x; }
    else {
      // Closer together where the hero is, so that a wide ring is still round before him.
      angle=3.14159265*sign(s)*pow(abs(s),1.35); vFar=farSide(angle); angle+=aLook.z; way=vec2(sin(angle),cos(angle)); at=aAt.xz+way*aRun.x; vAlong=angle*1.5915494*9.;
    }
    vec2 top=crest(straight>.5 ? vAlong*.32 : angle*2.,seed,at);
    float high=aRun.y*mix(max(.26,top.x),.85,uCalm)*mix(1.,.5,uCalm);
    high=held(high*lee(at,aAt.xz,way,straight),at);
    vec2 q=shape(v);
    // The front of the crest is where the blow ends: half its thickness before the middle of the ring.
    float ahead=(q.x-.36)*high+aRun.z*.5;
    vec2 p=straight>.5 ? at+way*ahead : aAt.xz+way*max(.02,aRun.x+ahead);
    vUp=v; vHigh=q.y; vStrength=aLook.y; vGap=top.y*(1.-uCalm); vTall=high;
    gl_Position=projectionMatrix*viewMatrix*vec4(p.x,aAt.y+q.y*high,p.y,1.);
  }`,
  fragment:paint+`
  varying float vAlong,vUp,vHigh,vStrength,vGap,vTall,vFar;
  void main() {
    // Up the back and over: the strokes climb aslant, as water does that is lifted from behind.
    vec2 flow=vec2(vUp*.34-uTime*.22+vAlong*.012,vAlong*.052+vUp*.3); vec2 web=vec2(vAlong*.19+.4,vUp*.6-uTime*.4); float fine=net(web+${ends.web})*.62+net(web*2.3+vec2(.3,-uTime*.2)+${ends.webs[0]})*.5, slow=net(vec2(vAlong*.045-uTime*.03,vUp*.22-uTime*.1)+${ends.slow});
    // Thin at its long back, torn at the front foot, in its gaps and where it fades.
    float back=smoothstep(0.,.42,vUp+.3*fine), low=vHigh+.5*fine;
    if (low<.1*step(.8,vUp)+.02) discard;
    if (fine*.7+slow*.5+(1.-vHigh)*.3<vGap*.62) discard;
    if (vStrength<1. && fine*.6+slow*.6+vHigh*.25<1.25*(1.-vStrength)) discard;
    // Light comes through the thin upper part; under the hanging crest and at the foot it is deep.
    float under=smoothstep(.8,.9,vUp), t=.12+.34*vHigh*(1.-under)+.34*slow+.08*fine;
    vec3 c=water(t);
    c=mix(c,mix(uBody,uPale,.75),strokes(flow,${ends.strokes})*.7*(1.-.6*under));
    // White: the lip, torn downwards into threads; a thin line where it meets the floor; and all of it where it has broken.
    float lip=1.-abs(vUp-.76)/.13, foot=1.-smoothstep(.0,.13,vHigh), broken=vGap*.22;
    float white=soft(.93,.09,fine*.76+max(0.,lip)*.4+broken), line=soft(.8,.1,fine*.7+foot*.38)*step(.8,vUp);
    white=max(max(white,line),.55*soft(.97,.09,fine)*smoothstep(.3,.7,vUp)*(1.-under));
    c=mix(c,mix(uPale,uFoam,soft(.5,.2,fine+.3*lip)),white);
    done(c,mix(.55+.35*back,1.,white)*back);
  }`
};

export const ribbon = {
  vertex:space+`
  uniform vec3 uA[12],uB[12]; uniform float uWide; varying float vS,vV,vLayer; varying float vLong;
  void main() {
    float s=position.x, v=position.y, layer=float(gl_InstanceID), at=clamp(s,0.,1.)*11.; int i=int(min(10.,floor(at))); float k=at-float(i);
    vec3 a=mix(uA[i],uA[i+1],k), b=mix(uB[i],uB[i+1],k);
    // A leaf: pointed where it began, full behind the blow, and drawn in at its very front.
    float leaf=smoothstep(0.,.5,s)*(1.-.75*smoothstep(.86,1.,s));
    a=mix(b,a,leaf*(1.-.3*layer));
    vec3 p=mix(a,b,v); p.y+=layer*(.14+.5*v*leaf)+.22*sin(v*3.1416)*leaf*uWide;
    float base=min(a.y,b.y); p.y=base+held(p.y-base,p.xz);
    vS=s; vV=v; vLayer=layer; vLong=s*distance(uB[0],uB[11]);
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
  fragment:paint+`
  uniform float uGone; varying float vS,vV,vLayer; varying float vLong;
  void main() {
    vec2 flow=vec2(vS*.45-uTime*.8,vV*.3+vLayer*.37); float run=runs(flow*vec2(1.,.6)), fine=net(vec2(vS*.8-uTime*1.1,vV*1.1+.2+vLayer*.5));
    float hole=run*.6+fine*.5;
    if (hole<uGone*1.15+.12*vLayer+.5*smoothstep(.75,1.,vV)*(1.-uGone)*.55) discard;
    if (vS<.25 && hole<.75-3.*vS) discard;
    vec3 c=water(.16+.42*run+.3*vV); c=mix(c,mix(uBody,uPale,.85),strokes(flow)*.75);
    // The edge that cuts is white, and tears into threads behind it.
    float edge=max(smoothstep(.7,.96,vV),smoothstep(.9,1.,vS)*.8), white=soft(.74,.09,fine*.6+edge*.62);
    c=mix(c,mix(uPale,uFoam,soft(.45,.2,fine+.4*edge)),white);
    done(c,mix(.72+.2*vV,1.,white));
  }`
};

export const column = {
  vertex:space+`
  attribute vec4 aAt,aRun; varying float vV,vTurn,vStrength,vSeed,vRim;
  void main() {
    float a=position.x*6.2831853, v=pow(position.y,1.7), seed=aRun.z;
    // On the ground as wide as it strikes, a low skirt; from there half as wide, and open again at the top, where it bursts.
    float r=aAt.w*(mix(1.,.44,smoothstep(0.,.11,v))-.08*smoothstep(.11,.45,v)+.46*pow(max(0.,v-.55)/.45,1.6));
    float jag=1.+(.1+.2*v)*sin(a*3.+seed*7.+uTime*3.+v*2.)*smoothstep(.03,.2,v)+.1*sin(a*5.-uTime*6.+v*9.)*smoothstep(.03,.2,v);
    float lean=.12*aAt.w*sin(seed*4.+v*2.6+uTime*1.7)*v;
    float high=held(aRun.x,aAt.xz)*(1.-.2*(1.+sin(a*4.+seed*3.+uTime*9.))*smoothstep(.8,1.,v));
    vec3 p=vec3(aAt.x+sin(a)*r*jag+lean,aAt.y+high*v,aAt.z+cos(a)*r*jag+lean*.6);
    // How much it is seen from the side: the rim lets less through and catches the light.
    vec2 to=normalize(uEye.xz-aAt.xz+vec2(1e-4)); vRim=1.-abs(dot(to,vec2(sin(a),cos(a))));
    vV=v; vTurn=position.x; vStrength=aRun.y; vSeed=seed;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
  fragment:paint+`
  varying float vV,vTurn,vStrength,vSeed,vRim;
  void main() {
    vec2 flow=vec2(vV*.5-uTime*1.05+vTurn*.4,vTurn*1.+vSeed*.31); float run=runs(flow), fine=net(vec2(vTurn*3.+vSeed*.3,vV*1.1-uTime*1.7)), slow=net(vec2(vTurn+vSeed*.2,vV*.35-uTime*.6));
    // It tears more and more upwards, and at its foot.
    float hole=run*.45+fine*.6+slow*.25, rush=soft(.7,.05,runs(vec2(vV*.3-uTime*1.3,vTurn*2.+vSeed)))*soft(.45,.12,slow+.2*run);
    if (hole<smoothstep(.38,1.02,vV)*.98+(1.-vStrength)*1.2 || hole+vV*9.<.42) discard;
    vec3 c=water(.14+.36*slow+.2*run+.2*vV+.16*vRim); c=mix(c,mix(uBody,uPale,.9),max(strokes(flow*vec2(.8,1.6)),rush)*.8);
    float top=smoothstep(.45,.95,vV), foot=1.-smoothstep(0.,.1,vV);
    float white=max(soft(.86,.1,fine*.62+top*.5),soft(.66,.12,fine*.55+foot*.55));
    c=mix(c,mix(uPale,uFoam,soft(.45,.2,fine+.35*top)),white);
    done(c,mix(.66+.26*vRim,1.,white));
  }`
};

// Three arms of water that wind into the middle. Between them the ground can be seen.
const spiral = 'float arm(float angle, float r) { return fract(angle/6.2831853*3.+log(r+1.4)*1.55+uSpin); }';
export const vortex = {
  vertex:space+`
  uniform vec4 uPlace; uniform float uSpin,uDepth; varying vec2 vAt; varying float vLift;
  ${spiral}
  void main() {
    float angle=position.x*6.2831853, r=uPlace.w*mix(.04,1.,position.y*position.y*.45+position.y*.55), b=arm(angle,r);
    float back=smoothstep(0.,.62,b)*(1.-smoothstep(.62,.9,b)), out_=r/uPlace.w;
    vec2 p=uPlace.xz+vec2(sin(angle),cos(angle))*r;
    vLift=back; vAt=p-uPlace.xz;
    float high=back*(.25+.85*sin(3.1416*min(1.,out_*1.05)))*uDepth;
    gl_Position=projectionMatrix*viewMatrix*vec4(p.x,uPlace.y+held(high,p)*mix(.4,1.,duck(p))+.04,p.y,1.);
  }`,
  fragment:paint+`
  uniform vec4 uPlace; uniform float uSpin,uStrength,uInner; varying vec2 vAt; varying float vLift;
  ${spiral}
  void main() {
    float r=length(vAt), angle=atan(vAt.x,vAt.y), b=arm(angle,r);
    float run=runs(vec2(angle*.4774648+log(r+1.4)*.9+uSpin*.9,r*.21)), fine=net(vec2(angle*.7957747+log(r+1.4)*1.3+uSpin*1.7,r*.3+.4));
    float thin=net(vec2(angle*1.4323945+log(r+1.4)*2.3+uSpin*2.4,r*.62));
    float inner=1.-smoothstep(uInner-.5,uInner+.25,r+.8*(run-.5));
    float body=smoothstep(.16,.3,b)*(1.-smoothstep(.8,.96,b)), rim=1.-smoothstep(uPlace.w*.78,uPlace.w,r);
    float there=max(body*rim,inner)*uStrength;
    if (there<.35+.45*(1.-fine)) discard;
    vec3 c=water(.12+.4*run+.3*vLift);
    c=mix(c,mix(uBody,uPale,.85),strokes(vec2(angle*.4774648+log(r+1.4)*.9+uSpin*.9,r*.13))*.75);
    float ridge=smoothstep(.52,.72,b)*(1.-smoothstep(.72,.88,b)), white=soft(.95,.1,fine*.5+thin*.42+ridge*.36);
    // In the middle, where it strikes, it boils.
    white=max(white,inner*soft(.6,.12,fine*.55+run*.5));
    c=mix(c,mix(uPale,uFoam,soft(.45,.2,fine+.3*inner)),white);
    done(c,mix(.8,1.,white)*mix(1.,smoothstep(0.,.3,rim),step(uInner,r)));
  }`
};

export const card = {
  vertex:space+`
  attribute vec4 aAt,aSize,aCell,aState; varying vec2 vUv,vIn,vCell; varying vec4 vState;
  void main() {
    vCell=aCell.xy; vec2 to=normalize(uEye.xz-aAt.xz+vec2(1e-4)); vec3 right=vec3(to.y,0.,-to.x);
    vec2 q=position.xy; float flip=aSize.z>.5 ? 1.-q.x : q.x;
    vUv=vec2(aCell.x+aCell.z*flip,1.-aCell.y-aCell.w*(1.-q.y)); vIn=q; vState=aState;
    vec3 p=aAt.xyz+right*(q.x-.5)*aSize.x+vec3(0.,q.y*aSize.y,0.);
    if (aSize.w!=0.) p+=right*(q.y-.5)*aSize.w*aSize.x;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
  // aState: how much has gone, how much shows, steam or water, brightness.
  fragment:paint+`
  uniform sampler2D uSplash,uGround; varying vec2 vUv,vIn,vCell; varying vec4 vState;
  void main() {
    // Right in front of the lens it would only be a white blot.
    float lens=smoothstep(.8,2.4,1./gl_FragCoord.w);
    if (lens<=0.) discard;
    if (vState.z>.5) {
      // Wisps that curl upwards: thin everywhere, nothing at the rim, torn more and more as it spreads. Two slow drifts bend the picture.
      vec2 q=vIn*2.-1., bend=vec2(runs(vIn*.21+vec2(vCell.x*3.1,-uTime*.07)),runs(vIn.yx*.17+vec2(uTime*.05,vCell.y*2.3)))-.5;
      vec4 t=texture2D(uGround,vUv+bend*.05); float round_=max(0.,1.-dot(q+bend*.5,q+bend*.5));
      float wisp=runs(vec2(vIn.y*.2-uTime*.09+vCell.x*5.,vIn.x*.42+bend.y*.3)), a=round_*round_*(.35+.65*t.a)*smoothstep(.1+.35*vState.x,.95,.35+wisp*.9)*vState.y*lens;
      if (a<.008) discard;
      done(mix(uPale*.7,uFoam,.25+.5*wisp)*vState.w,a); return;
    }
    vec4 t=texture2D(uSplash,vUv); float w=max(fwidth(t.a),.01), torn=net(vIn*vec2(.9,1.3)+vState.w*.7);
    float a=smoothstep(.42-w,.42+w,t.a);
    a*=1.-smoothstep(-.02,.1,vState.x*1.2-torn*.9-.12*(1.-vIn.y));
    a*=lens;
    if (a*vState.y<.02) discard;
    // The painted light sorts it: a dark heart, a body that lets light through, white only on the drops and the rims.
    vec3 c=mix(mix(uDeep,uBody,soft(.3,.14,t.g)),uPale,.85*soft(.6,.14,t.g)); c=mix(c,uFoam,soft(.86,.09,t.g+.12*(vIn.y-.4)));
    done(c,a*vState.y);
  }`
};

// Lies on the ground. Kinds: 0 wet, 1 net of foam, 2 crack, 3 lane of running water, 4 half round of a sweep, 5 lid of foam on standing water,
// 6 what a ring leaves behind it, 7 what a straight wave leaves.
export const lying = {
  vertex:`attribute vec4 aAt,aSize,aState; varying vec2 vIn,vWhere,vSize; varying vec4 vState; varying float vKind,vSeed;
  void main() {
    vec2 q=position.xy-.5; float s=sin(aAt.w),c=cos(aAt.w); vec2 m=q*aSize.xy, p=aAt.xz+vec2(c,-s)*m.x+vec2(s,c)*m.y;
    vIn=position.xy; vWhere=p; vSize=aSize.xy; vKind=aSize.z; vSeed=aSize.w; vState=aState;
    gl_Position=projectionMatrix*viewMatrix*vec4(p.x,aAt.y,p.y,1.);
  }`,
  // aState: grown (0 to 1), how much shows, then two numbers of the kind.
  fragment:paint+`
  uniform sampler2D uGround; varying vec2 vIn,vWhere,vSize; varying vec4 vState; varying float vKind,vSeed;
  // Foam on the ground is a thin lace: a line round each patch of the net, a faint veil of water within it. What fades breaks up into
  // smaller patches. x: the line, y: the veil.
  vec2 lace(float field, float level) { return vec2(1.-smoothstep(.0,.13,abs(field-level)),smoothstep(level-.16,level+.3,field)); }
  void lay(vec2 l, float show) {
    float a=(l.x*.40+l.y*.17)*show; if (a<.012) discard;
    done(mix(mix(uBody,uPale,.45+.4*l.x),uFoam*.62,.4*l.x*l.x),a);
  }
  void main() {
    vec2 q=vIn*2.-1.; float r=length(q), show=vState.y, grown=vState.x;
    float white=net(vWhere*.16+vSeed), small=net(vWhere*.37+vSeed*1.7);
    if (vKind<.5) {
      float t=texture2D(uGround,vec2(vIn.x*.5,.5-vIn.y*.5)).a, a=smoothstep(.02,.1,t-.75*(1.-grown));
      done(uDeep*.6,a*.62*show);
    } else if (vKind<1.5) {
      lay(lace(white*.75+small*.4,.60+.34*(1.-show)),show*(1.-smoothstep(.3*grown,grown,r)));
    } else if (vKind<2.5) {
      vec2 half_=vec2(.5*(vIn.x+step(.5,vSeed)),1.-.5*(1.-vIn.y)); vec4 t=texture2D(uGround,half_);
      float a=t.a*(1.-smoothstep(grown-.08,grown,r))*show; if (a<.02) discard;
      done(mix(vec3(.008,.012,.016),uPale*.8,t.g),a);
    } else if (vKind<3.5) {
      // Runs the way of the blow. Its rim is the rim of the blow.
      float side=(.5-abs(vIn.x-.5))*vSize.x, ends=min(vIn.y,1.-vIn.y)*vSize.y, along=vIn.y*vSize.y;
      float reached=vState.z>0. ? smoothstep(0.,1.5,vState.z*vSize.y-along) : 1.;
      // Long strokes that run with it, not a net: over the whole floor a net would hide the floor.
      vec2 f=vec2(along*.075-uTime*(.3+.45*grown)+vSeed,vIn.x*vSize.x*.115); float run=runs(f), line=net(vec2(vIn.x*vSize.x*.63,along*.25-uTime*.8));
      float rim=1.-smoothstep(.05,.2+.12*line,side);
      float a=.6*smoothstep(0.,.12,side)*smoothstep(0.,.5,ends);
      float foam_=max(rim*soft(.25,.1,line+.3),.85*soft(1.04-.3*grown,.09,run*.85+line*.25));
      done(mix(uDeep*.8,mix(mix(uBody,uPale,.8),uFoam*.95,max(rim*.7,soft(.62,.16,line+.25*run-.12))),foam_),max(a,foam_*.88)*show*reached*smoothstep(0.,.05,side));
    } else if (vKind<4.5) {
      // From the angle z over w radians, between the inner and the outer reach (inner as a share in seed).
      float angle=mod(atan(q.x,q.y)-vState.z,6.2831853), in_=step(vSeed,r)*step(r,1.)*step(angle,vState.w);
      if (in_<.5) discard;
      float rim=max(smoothstep(.965,.985,r),0.), wide=min(angle,vState.w-angle)*r;
      // The net closes from the rim inwards as the blow comes nearer.
      float foam_=max(rim,soft(1.04-.16*grown-.3*grown*smoothstep(.45,1.,r),.09,white*.6+small*.5));
      done(mix(uDeep*.8,mix(mix(uBody,uPale,.7),uFoam*.9,max(rim*.7,.55*soft(.66,.2,small))),foam_),max(.45,foam_*.8)*show*smoothstep(0.,.1,wide));
    } else {
      float field=white*.7+small*.45;
      if (vKind<5.5) {
        // It tells where a blow will land: dark water with a ragged rim of froth, over which the lace closes.
        vec2 l=lace(field,.92-.36*grown); float rim=smoothstep(.96-.5*small*small,1.,r)*soft(.42,.16,field), a=max(.5*smoothstep(0.,.3,grown),max(l.x*.6,rim*.6))*(1.-smoothstep(.93+.05*small,.95+.05*small,r))*show;
        if (a<.012) discard; done(mix(uDeep*.7,mix(uBody,uPale,.75),max(l.x,rim)),a); return;
      }
      // Behind a wave the foam it leaves, brightest right behind it and thinner the older it is: round, or behind a straight one.
      float age=vKind<6.5 ? (1.-r)/max(.02,1.-vSeed) : 1.-vIn.y, side=vKind<6.5 ? 1. : smoothstep(0.,.03,min(vIn.x,1.-vIn.x));
      if (age<0. || age>1.) discard;
      lay(lace(field,.56+.42*age),1.25*smoothstep(0.,.06,age)*(1.-age)*(1.-age)*show*side);
    }
  }`
};

export const stone = {
  vertex:`uniform float uTime; attribute vec4 aFrom,aGo,aLook; attribute vec3 aTone; varying vec3 vP,vTone;
  void main() {
    float t=max(0.,uTime-aLook.x), life=aLook.y, ground=aLook.z, g=9.8;
    // It flies, meets the ground and lies there until it shrinks away.
    float drop=(aGo.y+sqrt(max(0.,aGo.y*aGo.y+2.*g*max(0.,aFrom.y-ground))))/g, fly=min(t,drop);
    vec3 p=aFrom.xyz+vec3(aGo.x,aGo.y,aGo.z)*fly-vec3(0.,.5*g*fly*fly,0.); p.y=max(p.y,ground);
    float size=aFrom.w*(t<=0.||t>=life ? 0. : min(1.,(life-t)*2.)), a=aGo.w*fly+aLook.w, s=sin(a),c=cos(a);
    vec3 q=position*vec3(1.,.62+.3*sin(aLook.w*3.),.8+.3*cos(aLook.w*5.));
    q=vec3(q.x*c-q.y*s,q.x*s+q.y*c,q.z); q=vec3(q.x*c+q.z*s,q.y,q.z*c-q.x*s);
    p+=q*size; vP=p; vTone=aTone;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
  fragment:`uniform float uLight; varying vec3 vP,vTone;
  void main() {
    vec3 n=normalize(cross(dFdx(vP),dFdy(vP))); float l=dot(n,normalize(vec3(.4,1.,.3)));
    gl_FragColor=vec4(vTone*(l>.45 ? 1.25 : l>-.1 ? .72 : .36)*uLight,1.);
    #include <colorspace_fragment>
  }`
};

// A splinter of a shell: thick, bent and torn, each one another shape. Its outer face has the colour of the shell with old dark in the
// hollows, the inner one is dark, the broken edge bare metal. It catches the light as it turns over.
export const shard = {
  vertex:`uniform float uTime; attribute vec4 aFrom,aGo,aLook; attribute vec3 aTone; varying vec3 vP,vTone,vQ,vN;
  float part(float n) { return fract(sin(n*12.9898+aLook.w*78.233)*43758.5453); }
  void main() {
    float t=max(0.,uTime-aLook.x), life=aLook.y, ground=aLook.z, g=9.8;
    float drop=(aGo.y+sqrt(max(0.,aGo.y*aGo.y+2.*g*max(0.,aFrom.y-ground))))/g, fly=min(t,drop);
    vec3 p=aFrom.xyz+vec3(aGo.x,aGo.y,aGo.z)*fly-vec3(0.,.5*g*fly*fly,0.); p.y=max(p.y,ground);
    float size=aFrom.w*(t<=0.||t>=life ? 0. : min(1.,(life-t)*2.)), a=aGo.w*fly+aLook.w, s=sin(a),c=cos(a), b=a*.6, u=sin(b),w=cos(b);
    // Every corner of the outline is torn to another length; long pieces and broad ones.
    float corner=position.x*3.+position.z, torn=dot(position.xz,position.xz)>1.5 ? .45+.7*part(corner) : dot(position.xz,position.xz)>.1 ? .7+.5*part(corner) : 0., wide=.62+.5*part(9.);
    vec2 flat_=position.xz*torn*vec2(1.,wide)+.22*(vec2(part(corner+20.),part(corner+31.))-.5);
    float bend=(part(7.)<.25 ? -.4 : .5)*(.7+.6*part(8.));
    float twist=.3*(part(5.)-.5);
    vec3 q=vec3(flat_.x*(1.-.06*position.y),.12*position.y+bend*flat_.x*flat_.x+twist*flat_.x*flat_.y,flat_.y*(1.-.06*position.y)), n=normalize(vec3(-2.*bend*flat_.x-twist*flat_.y,1.,-twist*flat_.x))*position.y;
    vQ=vec3(flat_,position.y);
    mat3 turn=mat3(c,0.,-s,0.,1.,0.,s,0.,c)*mat3(1.,0.,0.,0.,w,u,0.,-u,w)*mat3(c,s,0.,-s,c,0.,0.,0.,1.);
    p+=turn*q*size; vN=turn*n; vP=p; vTone=aTone;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
  fragment:`uniform float uLight; uniform vec3 uEye; varying vec3 vP,vTone,vQ,vN;
  void main() {
    float side=vQ.z, edge=1.-smoothstep(.8,.9,abs(side));
    vec3 n=normalize(mix(normalize(vN),normalize(cross(dFdx(vP),dFdy(vP))),edge)), lamp=normalize(vec3(.4,1.,.3)), eye=normalize(uEye-vP); float l=dot(n,lamp);
    // Old dark creeps in from one end of the piece in long tongues, and a thin line or two runs down the casting as on the shell.
    float run=vQ.x*3.1+.25*sin(vQ.y*4.+vTone.r*90.)+vTone.g*50., tongue=.5*sin(vQ.x*13.+vTone.r*300.)+.3*sin(vQ.x*29.);
    float old=max(.8*smoothstep(.985,.998,abs(sin(run))),smoothstep(.38,.5,vQ.y+.22*tongue+.3*sin(vTone.g*200.)));
    vec3 bare=vTone*3.4+.9*dot(vTone,vec3(.3,.55,.15)), metal=mix(side>0. ? mix(bare*.62,vTone*vec3(.42,.60,.60),old*.85) : vTone*.5,bare,edge);
    float shine=pow(max(dot(reflect(-lamp,n),eye),0.),18.)+.5*pow(max(dot(reflect(-normalize(vec3(-.5,.3,-.8)),n),eye),0.),10.);
    gl_FragColor=vec4((metal*(.42+.85*smoothstep(-.35,.85,l))+(bare+.15)*smoothstep(.12,.5,shine)*.9*(side<-.5 ? .35 : 1.))*uLight,1.);
    #include <colorspace_fragment>
  }`
};

export const spark = {
  vertex:`uniform float uTime; uniform vec3 uEye; attribute vec4 aFrom,aGo,aLook; varying float vK; varying vec2 vQ;
  void main() {
    float t=max(0.,uTime-aLook.x), k=t/aLook.y; vec3 v=aGo.xyz-vec3(0.,7.*t,0.), p=aFrom.xyz+aGo.xyz*t-vec3(0.,3.5*t*t,0.);
    vec3 way=normalize(v), side=normalize(cross(way,uEye-p)); float on=t>0.&&k<1. ? 1. : 0.;
    p+=(way*position.y*length(v)*.055+side*position.x*aFrom.w*(1.-k))*on;
    vK=k; vQ=position.xy; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
  fragment:`uniform vec3 uHot,uEmber; varying float vK; varying vec2 vQ;
  void main() { float a=1.-abs(vQ.x)*1.8; gl_FragColor=vec4(mix(uHot,uEmber,vK)*a*1.6,a);
    #include <colorspace_fragment>
  }`
};
