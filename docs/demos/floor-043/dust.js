// 塵土和煙共用的兩件事：怎麼受光，還有不要遮住首領。
import { T } from './kit.js';

// 首領站的地方。foot 是腳下和身高，沒有首領時身高是零。wide 是身體半寬。
// belly 是從地面映上來的光，只有天坑裡有。sun 是朝太陽的方向。
export const ward = { foot: { value: new T.Vector4() }, wide: { value: 1 }, belly: { value: new T.Color(0, 0, 0) }, sun: { value: new T.Vector3(0.3, 0.9, 0.2) } };

export const DUST = `uniform vec4 wardFoot;uniform float wardWide;uniform vec3 belly;
// v 是這一點在鏡頭座標的位置，age 是散了幾秒。剛炸開時照樣濃，接著擋在首領身前的那一片先散，貼地的留著。
float clearing(vec3 v,float age){
if(wardFoot.w<=0.)return 1.;
vec3 a=(viewMatrix*vec4(wardFoot.xyz,1.)).xyz,b=(viewMatrix*vec4(wardFoot.xyz+vec3(0.,wardFoot.w,0.),1.)).xyz;
if(b.z>-1.||a.z>-1.)return 1.;
vec2 s=v.xy/v.z*a.z,q=b.xy/b.z*a.z-a.xy;float h=dot(s-a.xy,q)/dot(q,q),r=length(s-a.xy-q*clamp(h,0.,1.));
return 1.-.94*smoothstep(-wardWide,wardWide*.4,v.z-a.z)*smoothstep(wardWide*2.,wardWide*.8,r)*smoothstep(.0,.2,h)*smoothstep(.06,.30,age);}
// v 同上，m 是鼓起來的法線，l 是太陽，f 是這裡多厚。受光面、暗面、透光的薄邊、被地面映紅的底，四層分開。
vec3 dusty(vec3 c,vec3 air,vec3 v,vec3 m,vec3 l,float f,float w){
vec3 up=viewMatrix[1].xyz;
// 整團煙的上半截吃天光，底下照不到，貼地的地方才映著地光。
float tall=wardFoot.w>0.?max(0.,cameraPosition.y+dot(v,up)-wardFoot.y):9.,high=smoothstep(.1,2.6,tall);
float sun=smoothstep(-.25,.75,dot(m,l)+(w-.5)*1.1)*mix(.25,1.,high);
vec3 o=c*air*mix(vec3(.15,.17,.21),vec3(1.5,1.43,1.32),sun);
o+=c*air*.55*(1.-f)*(1.-f)*max(0.,-l.z);
return o+(c*.6+.1)*belly*smoothstep(.45,-.75,dot(m,up)+(w-.5)*.9)*(wardFoot.w>0.?1.7*exp(-tall*1.15):1.);}
`;
export const dustUniforms = { wardFoot: ward.foot, wardWide: ward.wide, belly: ward.belly };
