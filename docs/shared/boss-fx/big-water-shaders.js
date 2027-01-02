// The shaders of big-water.js: water that fills a room. The same painted water as shaders.js: a deep body, thin light strokes, white only where
// it breaks. uSwallow turns it into water that takes the light in: black in the body, with only its torn edges to be seen.
import { LEE } from './boss-fx-core.js';
import { foot } from './big-water-core.js';
import { closes, far } from './shaders.js';

const f = v => Number(v).toFixed(4), ends = closes('surge');
const paint = `
  uniform float uTime,uLight,uBright,uSwallow; uniform vec3 uDeep,uBody,uPale,uFoam,uVoid,uRim; uniform sampler2D uNet;
  float net(vec2 p) { return texture2D(uNet,p).g; }
  float runs(vec2 p) { return texture2D(uNet,p).b; }
  float soft(float edge, float w, float v) { w=max(w,fwidth(v)); return smoothstep(edge-w,edge+w,v); }
  vec3 water(float t) { return mix(mix(uDeep,uBody,soft(.36,.16,t)),uPale,.48*soft(.78,.14,t)); }
  float strokes(vec2 p, vec2 a, vec2 b, vec2 c) {
    float wide=runs(p*vec2(.6,.42)+vec2(.13,.37)+a), thin=runs(p+b), some=runs(p.yx*vec2(.19,.23)+.61+c);
    return max(soft(.78,.07,thin)*soft(.5,.12,some),.75*soft(.74,.06,wide)*soft(.52,.1,1.-some));
  }
  // Two nets over each other leave only broken fine foam, never a white sheet.
  float lace(vec2 p, float t) { return net(p+vec2(t*.013,t*.005))*net(p*1.73+vec2(.37-t*.007,t*.016)); }
  // The one place where a colour leaves: white is how much of it is foam.
  void done(vec3 c, float a, float white) {
    c=mix(c,mix(uVoid,uRim,clamp(white,0.,1.)),uSwallow); a=mix(a,max(a,min(1.,a*1.5)),uSwallow);
    gl_FragColor=vec4(c*uLight*uBright,a);
    #include <colorspace_fragment>
  }`;
// Water stays low beside the hero and on the line from the camera to him, as in shaders.js.
const low = `
  uniform float uTime,uCalm; uniform vec3 uHero,uEye;
  float held(float high, vec2 p) {
    vec2 d=uEye.xz-uHero.xz; float t=clamp(dot(p-uHero.xz,d)/max(dot(d,d),.001),0.,1.);
    return mix(min(high,.6),high,smoothstep(.9,2.3,length(p-uHero.xz-d*t))*smoothstep(3.,9.,length(p-uEye.xz)));
  }`;

// The floor of the room under flowing water. During a warning the ground that will be struck boils and is bright, up to a ragged white line;
// what is safe lies dark and still: beyond the reach, behind a standing slab, and where the wave has already been.
export const floor = {
  vertex:`
  uniform vec4 uPlace; uniform float uHole; varying vec2 vP;
  void main() {
    float a=position.x*6.2831853, r=mix(uHole,uPlace.w,position.y); vP=vec2(sin(a),cos(a))*r;
    gl_Position=projectionMatrix*viewMatrix*vec4(uPlace.x+vP.x,uPlace.y,uPlace.z+vP.y,1.);
  }`,
  fragment:paint+`
  uniform vec4 uPlace,uSlabs[4],uWarn; uniform float uShow,uTurn,uFade; varying vec2 vP;
  void main() {
    float r=length(vP), ang=atan(vP.x,vP.y)-uTurn, n2=net(vP*.17-vec2(uTime*.006,uTime*.017));
    float inside=1.-smoothstep(uPlace.w-uFade,uPlace.w,r+(n2-.5)*uFade*.6);
    // Long strips that follow the round of the room; flat, for this alone hurts nobody.
    float lane=runs(vec2(ang*3.8197186-r*.16,r*.075)), dark=soft(.45,.2,net(vec2(ang*.9549297-r*.05,r*.06))), drift=lace(vP*.06+3.,uTime*.7);
    vec3 c=mix(uDeep*.5,uBody*.62,lane*dark); float a=uShow*inside*(.34+.3*dark), white=uShow*inside*max(soft(.8,.1,lane*(.55+.45*dark))*.22,soft(.84,.1,drift)*.2);
    // uWarn: how much of it shows, how far it strikes, how far it has come.
    float warn=uWarn.x;
    if (warn>.01) {
      float near=uWarn.y-r;
      // The same rule as sheltered() in boss-fx-core.js, as metres to the edge of the dry wedge.
      for (int i=0;i<4;i++) {
        vec4 s=uSlabs[i]; if (s.w<.5) continue;
        vec2 d=s.xy-uPlace.xz; float far=length(d); if (far<.5) continue; d/=far;
        float along=dot(vP,d), across=abs(vP.x*d.y-vP.y*d.x);
        if (along>far && along<far+${f(LEE)}) near=min(near,across-s.z*along/far);
      }
      // Ragged inwards only: it never shows more than is struck.
      float rag=near-max(0.,n2-.4)*.45, hot=smoothstep(0.,.14,rag)*smoothstep(uWarn.z-.3,uWarn.z+.1,r)*warn, still=warn*(1.-hot);
      float boil=net(vP*.16+vec2(uTime*.21,-uTime*.16)), jump=net(vP*.37-vec2(uTime*.3,uTime*.23)), rim=1.-smoothstep(.12,.75,rag+n2*.3);
      c=mix(c,uDeep*.4,still); a=max(a,still*inside*.74); white*=1.-still;
      // Lighter than the dry ground, but well below the foam of a wave: who stands on it must still be seen.
      c=mix(c,mix(uBody*.66,uPale*.37,smoothstep(.3,.72,boil*.5+jump*.5)),hot); a=max(a,hot*.8);
      white=mix(white,max(rim*.9,soft(.52,.07,lace(vP*.3+vec2(uTime*.12,-uTime*.1),uTime*4.)*1.25)*.34),hot);
    }
    a=max(a,white); if (a<.015) discard;
    done(mix(c,mix(uPale,uFoam,soft(.5,.2,white)),white),a,white);
  }`
};

// A ring of water that breaks to the side it runs to (uWay: 1 outwards, -1 inwards): the wave of shaders.js, heavier. A long back, a round
// crest that hangs over, foam that runs along it. Its foremost point is the edge of what strikes. Outwards it is broken behind a slab.
export const surge = {
  vertex:low+`
  uniform vec4 uPlace,uSlabs[4]; uniform float uEdge,uHigh,uWay,uToward,uSeed,uEnd; varying float vAlong,vUp,vHigh,vLow,vFar; varying vec2 vAt;
  ${far}
  // From the long back over the crest to the foot in front, one round line: ahead and up, in heights.
  vec2 shape(float v) {
    vec2 p[8]; p[0]=vec2(-2.7,-.06); p[1]=vec2(-2.3,0.); p[2]=vec2(-1.35,.36); p[3]=vec2(-.5,.86); p[4]=vec2(.08,1.); p[5]=vec2(.42,.72); p[6]=vec2(.12,0.); p[7]=vec2(.05,-.5);
    float at=clamp(v,0.,1.)*5.; int i=int(min(4.,floor(at))); float k=at-float(i); vec2 a=p[i],b=p[i+1],c=p[i+2],d=p[i+3];
    vec2 q=.5*((2.*b)+(c-a)*k+(2.*a-5.*b+4.*c-d)*k*k+(3.*b-a-3.*c+d)*k*k*k); q=vec2(min(q.x,.42),max(q.y,0.));
    if (uCalm>.5) q.x=min(q.x,(1.-q.y)*.3-.05);
    return q;
  }
  float lee(vec2 p, vec2 from) {
    float open=1.; if (uWay<0.) return open;
    for (int i=0;i<4;i++) {
      vec4 s=uSlabs[i]; if (s.w<.5) continue;
      vec2 d=s.xy-from; float far=length(d); if (far<.5) continue; d/=far;
      float along=dot(p-from,d), across=abs((p.x-from.x)*d.y-(p.y-from.y)*d.x), wide=s.z*along/far;
      if (along>far && along<far+${f(LEE)}) open=min(open,smoothstep(wide*.9,wide*1.15,across));
    }
    return mix(.08,1.,open);
  }
  void main() {
    float s=position.x*2.-1., v=position.y, a=3.14159265*sign(s)*pow(abs(s),1.3); vFar=farSide(a); a+=uToward; vec2 way=vec2(sin(a),cos(a)), at=uPlace.xz+way*uEdge;
    // It swells and sinks slowly along its length; nothing in it is short enough to look like a tooth.
    float ragged=.85+.15*(sin(a*3.+uSeed*3.)*.5+sin(a*7.-uSeed*2.+uTime*1.3)*.32+sin(a*13.+uTime*2.2)*.18);
    float full=uHigh*ragged*mix(1.,.5,uCalm), high=held(full,at)*lee(at,uPlace.xz); vLow=high/max(full,.01);
    vec2 q=shape(v), p=uPlace.xz+way*clamp(uEdge+uWay*(q.x-.42)*high*.9,.02,uEnd);
    vAlong=a*4.2971835; vUp=v; vHigh=q.y; vAt=p;
    gl_Position=projectionMatrix*viewMatrix*vec4(p.x,uPlace.y+q.y*high,p.y,1.);
  }`,
  fragment:paint+`
  uniform float uStrength; varying float vAlong,vUp,vHigh,vLow,vFar; varying vec2 vAt;
  void main() {
    // Up the back and over: the strokes climb aslant, as water does that is lifted from behind.
    vec2 flow=vec2(vUp*.34-uTime*.22+vAlong*.012,vAlong*.0625+vUp*.3), at=vec2(vAlong*.1875+.4,vUp*.75-uTime*.4);
    float fine=net(at+${ends.web})*.62+net(at*2.3+vec2(.3,-uTime*.2)+${ends.webs[0]})*.5, slow=net(vec2(vAlong*.0625-uTime*.03,vUp*.22-uTime*.1)+${ends.slow}), low_=1.-smoothstep(.25,.8,vLow);
    float back=smoothstep(0.,.36,vUp+.3*fine);
    if (vHigh+.5*fine<.1*step(.8,vUp)+.02 || fine*.7+slow*.5<low_*.5) discard;
    if (uStrength<1. && fine*.6+slow*.6+vHigh*.25<1.25*(1.-uStrength)) discard;
    // Heavy and deep in the body; light comes through where it is thin, just under the crest. Beneath the crest that hangs over it is dark.
    float under=smoothstep(.8,.92,vUp), thin=smoothstep(.45,.68,vUp)*(1.-smoothstep(.72,.84,vUp));
    vec3 c=water(.06+.26*vHigh*(1.-under)+.32*slow+.08*fine+.2*thin); c=mix(c,uDeep,.35*under);
    c=mix(c,mix(uBody,uPale,.75),strokes(flow,${ends.strokes})*.7*(1.-.6*under));
    // White: the lip, torn downwards into threads; a thin line where it meets the floor; a few flecks on the back.
    float lip=1.-abs(vUp-.74)/.15, foot=1.-smoothstep(0.,.13,vHigh), specks=net(at*3.7+vec2(uTime*.1,.6)+${ends.webs[1]});
    float white=soft(.9,.08,fine*.62+specks*.12+max(0.,lip)*.42)*mix(.45,1.,soft(.55,.2,specks)), line=soft(.82,.1,fine*.7+foot*.38)*step(.8,vUp);
    white=max(max(white,line),.6*soft(.94,.07,fine*.75+specks*.25)*smoothstep(.25,.7,vUp)*(1.-under))*(1.-.6*low_);
    c=mix(c,mix(uPale,uFoam,soft(.5,.2,fine+.3*lip)),white);
    done(c,mix(.55+.4*back,1.,white)*back,white);
  }`
};

// Waterspouts: strands of water that wind round one another on their way up. No two are alike: thick ropes, thin threads, and sheets torn into
// drops that stand off as spray. Many below and few above, for they end at different heights. With `spill` their tops turn over and fall as drops.
// Each strand is one strip that faces the eye; its edge is torn, so nowhere is there a clean outline. At the height of a body none is farther
// out than it strikes.
export const spout = {
  vertex:`
  uniform vec4 uAt[4],uRun[4],uForm; uniform vec3 uEye; uniform float uGround,uCalm,uTime,uStrands,uThin,uTwist; uniform sampler2D uNet;
  varying float vS,vSide,vUp,vOver,vKind,vPick,vFall,vLong; varying vec3 vP;
  float some(float n) { return fract(sin(n*12.9898)*43758.5453); }
  // Where strand n of a spout runs, at the share s of its length: beside its middle, and up.
  vec3 path(float s, float n, vec4 S, vec4 R, float kind) {
    float spill=uForm.w, g=min(1.,s/(1.-spill)), over=spill>0. ? clamp((s-1.+spill)/spill,0.,1.) : 0.;
    float tall=S.w*(kind<.5 ? mix(.8,1.,some(n+.1)) : mix(.42,1.,some(n+.1)))*mix(1.,.45,uCalm), lift=R.x*(1.-R.y*R.y);
    float y=tall*(pow(g,1.12)+.16*sin(over*2.6)-.42*over*over)*lift, share=y/max(S.w,.01);
    float waist=S.z*uForm.x, r=waist+(S.z-waist)*exp(-y/(.7*S.z))+(S.z*uForm.y-waist)*pow(smoothstep(uForm.z,1.,share),1.5);
    r=r*(kind>1.5 ? 1.02 : mix(.62,.95,some(n+.2)))+S.z*(.13*sin(s*(5.+4.*some(n+.3))+n*2.-uTime*3.*(1.-uCalm))*g+over*(.35+.6*some(n+.4)));
    r=clamp(r,S.z*.15,S.z*.93+max(0.,y-${f(foot.clear)})*${f(foot.out)});
    float a=n*2.399963+R.z*(.8+.5*some(n+.5))-(.75+.85*some(n+.6))*6.2831853*pow(max(0.,share),.85)*uTwist;
    return vec3(sin(a)*r,y,cos(a)*r);
  }
  void main() {
    int many=int(uStrands+.5), k=gl_InstanceID/many, i=gl_InstanceID-k*many; vec4 S=uAt[k], R=uRun[k];
    float n=float(i)+R.w*17.+1., m=mod(float(i),4.), kind=m>2.5 ? 2. : m==1. ? 1. : 0., s=position.x, side=position.y*2.-1.;
    vec3 at=path(s,n,S,R,kind), to=path(s+.02,n,S,R,kind)-path(s-.02,n,S,R,kind), base=vec3(S.x,uGround,S.y), p=base+at;
    vec3 across=normalize(cross(normalize(to+vec3(0.,1e-4,0.)),normalize(uEye-p))+vec3(1e-5));
    float share=at.y/max(S.w,.01), lump=textureLod(uNet,vec2(s*.9-uTime*.55+some(n)*3.,some(n+.7)),2.).g;
    float wide=S.z*(kind<.5 ? .34 : kind<1.5 ? .13 : .42)*mix(.7,1.3,some(n+.8))*mix(1.35,.6,smoothstep(0.,.8,share))*(.8+.4*lump)*mix(1.,.34,uThin);
    // Pointed at its end, or spread out where it turns over.
    float over=uForm.w>0. ? clamp((s-1.+uForm.w)/uForm.w,0.,1.) : 0.; wide=uForm.w>0. ? mix(wide,S.z*(.3+.2*some(n+.8)),smoothstep(0.,.5,over)) : wide*(1.-.75*smoothstep(.72,1.,s));
    p+=across*side*wide; p.y=max(p.y,uGround);
    // Not wider at its foot than what strikes.
    vec2 off=p.xz-S.xy; float far=length(off), most=S.z+max(0.,p.y-uGround-${f(foot.clear)})*${f(foot.out)}; if (far>most) p.xz=S.xy+off*most/far;
    vS=s; vSide=side; vUp=share; vOver=over; vKind=kind; vPick=some(n+.9); vFall=R.y; vLong=s*S.w; vP=p;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
  fragment:paint+`
  uniform vec4 uSee; uniform vec3 uHero,uEye,uSky; uniform float uThin,uFine; varying float vS,vSide,vUp,vOver,vKind,vPick,vFall,vLong; varying vec3 vP;
  // Is this between the eye and a point? 1 right on the line, 0 at near_ metres from it and behind the point.
  float before(vec3 what, float near_) { vec3 to=what-uEye; float t=dot(vP-uEye,to)/max(dot(to,to),.001); return (1.-smoothstep(near_*.55,near_,length(vP-uEye-to*t)))*step(0.,t)*(1.-smoothstep(.96,1.02,t)); }
  void main() {
    float t=uTime, half_=abs(vSide), fine=net(vec2(vLong*.17-t*1.25,vSide*.32+vPick*7.)), drops=net(vec2(vLong*.42-t*1.9,vSide*.55+vPick*3.)), run=runs(vec2(vLong*.07-t*.95,vSide*.21+vPick*5.));
    float view=max(max(before(uHero+vec3(0.,1.,0.),2.2),uSee.w*before(uSee.xyz,4.6)),1.-smoothstep(.8,2.4,length(vP-uEye)));
    // It tears more the higher it is, where it turns over, as it falls, and wherever the eye has to pass.
    float torn=.3*smoothstep(.25,1.,vUp)+.75*vFall*vFall+.2*uThin+1.3*view, body=fine*.55+drops*.3+run*.3, white; vec3 c;
    if (vOver>.12) {
      // Turned over it is no strand any more, only drops that fly apart as they fall.
      vec2 d=vP.xz-uEye.xz, q=vec2(atan(d.x,d.y)*14.,vP.y); float keep=net(q*vec2(.46,.33)+vec2(vPick*3.,t*.7))*.6+net(q*vec2(1.03,.71)+vec2(vPick*5.,t*1.3))*.55; if (keep<.47+.3*vOver+.45*half_*half_+.6*view+.4*vFall) discard;
      white=soft(.8,.1,keep); done(mix(water(.4),uFoam,white),.95,white); return;
    }
    if (vKind>1.5) {
      // Spray: only what the wind has torn off, thickest in the middle of the strip.
      if (uFine<.5) {
        float keep=fine*drops*2.1; if (keep<.8+.5*half_*half_+.7*torn+.25*(1.-smoothstep(0.,.06,vS))) discard;
        white=soft(.9,.2,keep); c=mix(water(.6),uFoam,white); done(c,.92,max(white,.6)); return;
      }
      // Of a tall one, metres wide and close to the eye, that would be white sheets like torn paper: fine drops and short threads, and water between them.
      float thread=net(vec2(vLong*.23-t*1.5,vSide*1.9+vPick*7.)), dust=net(vec2(vLong*.83-t*2.7,vSide*3.1+vPick*3.)), keep=thread*dust;
      if (keep<.74+.2*half_*half_+.3*torn+.2*(1.-smoothstep(0.,.06,vS))) discard;
      white=soft(.9,.05,keep); done(mix(water(.35+.4*run),uFoam,white),.92,white); return;
    }
    torn-=.2*smoothstep(.25,1.,vUp); float limit=1.-.32*(1.-fine)-.4*torn, left=limit-half_; if (left<0. || body<.12+.8*torn) discard;
    // A round rope: light on one shoulder, deep on the other, long strokes that race upwards, and a torn white edge.
    float round_=sqrt(max(0.,1.-half_*half_)), lit=.5+.5*vSide*(vPick>.5 ? 1. : -1.);
    c=water(.02+.5*lit*round_+.3*(run-.35)+.16*vUp); c=mix(c,uPale,soft(.68,.08,run)*(.15+.55*lit));
    // White at its torn edge and in the net of its foam; fine: thin streaks that run with the water, broken up into flecks.
    float lip=1.-smoothstep(.0,mix(.09,.07,uFine),left);
    if (uFine<.5) white=max(lip*soft(.55,.1,drops),max(soft(1.02,.06,fine*.6+drops*.5),(1.-smoothstep(0.,.1,vS))*soft(.4,.15,fine)));
    else {
      float streak=runs(vec2(vLong*.11-t*1.3,vSide*.62+vPick*3.)), fleck=net(vec2(vLong*.9-t*2.6,vSide*2.3+vPick*5.));
      white=max(max(lip*soft(.8,.08,fleck),soft(.8,.05,streak)*soft(.62,.14,fleck)),(1.-smoothstep(0.,.08,vS))*soft(.75,.1,fleck*.6+fine*.4));
    }
    c+=uSky*smoothstep(.4,.95,vUp)*(.12+.25*lit);
    done(mix(c,uFoam,white),mix(.93,1.,white),white);
  }`
};
