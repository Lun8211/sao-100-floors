// ai_assisted: true · human_reviewed: true
// One bedding field for the gorge, displaced terrain and hand-placed cliff
// pieces. Project through world space so that rotated pieces share strata.
export const rockSurface = /* glsl */`
// Joints in real strata do not line up from bed to bed. Bend the lookup by a
// few decimetres so the tiled joint set never reads as coursed masonry.
vec3 bendJoints(vec3 p) {
  float a = dot(p.xz, vec2(.071,-.053)), b = dot(p.xz, vec2(-.047,.083));
  // Keep the shear below about one in eight, or the beds start to look like grain.
  return p + vec3(.85*sin(.12*p.y+a*1.7),
                  .80*sin(a*1.5+.6) + .28*sin(b*3.7),
                  .85*sin(.11*p.y+b*1.6+2.));
}
// One colour for all the sandstone of the floor: golden where the face broke
// recently, grey where it has weathered. Patches run along the wall and change
// from bed to bed, so gorge, stairs and outer cliffs meet without a seam.
vec3 rockHue(vec3 p) {
  vec3 q = bendJoints(p); float run = q.x + q.z;
  float age = .5 + .24*sin(run*.047+1.3*sin(p.y*.11)) + .16*sin(run*.131+q.y*.21+2.) + .16*sin(q.y*1.9+1.1*sin(run*.027));
  return mix(vec3(1.13,1.03,.88), vec3(.92,.955,.975), smoothstep(.2,.8,age));
}
void weatherRock(vec3 p, vec3 n, float range, float rain,
                 inout vec3 colour, inout float roughness) {
  colour *= rockHue(p);
  // Thick beds, the undercut line below each of them and the upright joints between: these carry the wall from far away.
  float far = 1.-smoothstep(170.,460.,range), side = 1.-smoothstep(.45,.85,abs(n.y));
  if (far*side>0.) {
    float px = range*.0012, at = abs(n.x)>abs(n.z) ? p.z : p.x;
    float mb = p.y*.27 + .20*sin(at*.071+p.y*.05) + .09*sin(at*.23+1.7), row = floor(mb), f = fract(mb);
    float jt = at*(.13+.05*sin(row*2.4)) + 3.7*sin(row*5.1) + .07*sin(p.y*1.3+row), block = fract(sin(row*17.3+floor(jt)*41.7)*437.5);
    float gap = f/.27, lip = (1.-f)/.27, split = min(fract(jt),1.-fract(jt))/.15;
    float torn = .5+.5*sin(at*.9+3.*sin(at*.31+row));
    float under = (1.-smoothstep(.10+px,.34+px*1.5,gap))*(.45+.55*torn), crack = (1.-smoothstep(.03+px*.5,.12+px*1.2,split))*smoothstep(.25,.6,block);
    float k = far*side;
    colour *= 1.+k*(.26*(block-.5));
    colour *= mix(vec3(1.),vec3(.42,.43,.47),k*under*.80); colour *= mix(vec3(1.),vec3(.46,.47,.50),k*crack*.70);
    colour *= 1.+k*.20*(1.-smoothstep(.05,.45,lip));
    float grow = (1.-smoothstep(.25,1.15,gap-.35*torn))*smoothstep(.46,.72,.5+.5*sin(at*.37+row*3.3+1.2*sin(at*.11)))*step(20.,p.y);
    colour = mix(colour,vec3(.060,.082,.026)*(.6+.8*torn),k*grow*.75);
  }
  float detail = 1.-smoothstep(38.,170.,range);
  if (detail<=0.) return;
  vec2 w = p.xz;
  float run = dot(w, vec2(.78,.61));
  float fold = sin(dot(w,vec2(.21,-.09))) + .38*sin(.48*run+.13*p.y);
  float bed = p.y * 1.16 + fold * .58 + .25*sin(.72*run+.53*p.y);
  float edge = abs(fract(bed)-.5);
  float cleft = (1.-smoothstep(.012,.089,edge))*(1.-smoothstep(18.,68.,range));
  float oxide = smoothstep(.48,.87, sin(1.87*bed+.41*fold)*.5+.5);
  float seam = sin(dot(w,vec2(.94,-1.19))+.21*fold+.03*p.y);
  float streak = smoothstep(.63,.95,seam+.16*sin(3.7*run+.09*p.y));
  float wall = 1.-smoothstep(.48,.94,abs(n.y));
  float film = rain*wall*(.13+.78*streak);
  vec3 tint = mix(vec3(.94,.986,1.04),vec3(1.096,1.012,.915),oxide);
  tint *= 1. - wall*(cleft*.23+streak*.12) - film*.23;
  // Cool lichen collects on shaded shelves. Broken quartz follows the
  // exposed lip of the bedding and vanishes before it can alias.
  float ledge = smoothstep(.08,.7,n.y) * smoothstep(-.45,.58,n.z+.37*fold);
  float lichen = ledge * smoothstep(.12,.86,.5*seam+.38*oxide+.3*fold);
  float quartz = (1.-smoothstep(.024,.066,abs(edge-.117))) *
    smoothstep(.46,.9,seam) * (1.-smoothstep(9.,32.,range));
  tint *= mix(vec3(1.),vec3(.74,.87,.63),lichen);
  tint += vec3(.21,.19,.14)*quartz;
  colour *= mix(vec3(1.),tint,detail);
  roughness = mix(roughness,.37,detail*film);
}
`;
