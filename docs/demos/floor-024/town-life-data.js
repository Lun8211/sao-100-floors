import { farFile } from './far-view.js';
import { crowdLook as sharedLook } from '../../shared/town-life/looks.js';
// Who walks where. Street ids come from world/city.json; `points` are map metres where no street runs (across the plaza).
// Full models: one route each. Crowd routes weight how many passers-by use each street.
export const walkers = [
  {file:'./folk_matron.glb',route:{id:'plaza-cross',points:[[-24,0],[-16,-9],[16,-9],[24,0]]},speed:1.05,start:6,lane:.9},
  {file:'./folk_elder.glb',route:{id:'east-street',points:[[22,0]],streets:['street-east']},speed:.8,start:30,lane:.8},
  {file:'./folk_porter.glb',route:{id:'dock-lane',streets:['lane-dock']},speed:1.15,start:60,lane:.6},
  {file:'./folk_merchant.glb',route:{id:'market-lane',streets:['lane-market']},speed:.9,start:8,lane:.7},
  {file:'./folk_fisher.glb',route:{id:'fish-lane',streets:['lane-fish']},speed:1,start:15,lane:.6}
];

// The crowd is drawn only near the player; the rest of the town keeps walking out of sight.
export const crowdRoutes = [
  {id:'plaza-cross',points:[[-24,0],[-16,-9],[16,-9],[24,0]],weight:70},
  {id:'plaza-ring',points:[[-13,-4],[13,-4],[13,-14],[-13,-14]],loop:true,weight:60},
  {streets:['street-west'],weight:45},{streets:['street-west-2']},
  {streets:['street-east'],weight:35},{streets:['street-east-2']},
  {streets:['street-north'],weight:30},{streets:['street-north-2']},
  {streets:['lane-market'],weight:60,dense:true},{streets:['lane-dock'],weight:70,dense:true},{streets:['lane-fish'],weight:45,dense:true},
  {streets:['lane-south'],weight:40,dense:true},{streets:['lane-north'],weight:40,dense:true},{streets:['lane-north-2'],weight:40,dense:true},
  {streets:['lane-east'],weight:30,dense:true},{streets:['lane-east-2'],weight:30,dense:true},
  // The bridges (and the street ends on either side of them) and the ground in front of the teleport gate: short, so they are dense.
  {id:'bridge-north',points:[[0,38],[0,62]],weight:45,dense:true},{id:'bridge-east',points:[[54,0],[78,0]],weight:45,dense:true},
  {id:'bridge-west',points:[[-38,0],[-70,0]],weight:45,dense:true},{id:'bridge-dock',points:[[-95,-18],[-95,-42]],weight:40,dense:true},
  {id:'portal-front',points:[[-2,9],[16,9]],weight:60,dense:true}
];

// How many show at once: the laptop draws more than the phone, the budget stays the same.
export const crowdCap = {laptop:18,phone:8};
export const crowdPool = 110;
// Bodies of the crowd. The laptop adds two of the walking townspeople's bodies (porter, matron: no named story NPC), always in
// crowd clothes so they never read as the walker himself, and the four passers-by made for the crowd (two children, two old
// people), all six as their _low files. The phone keeps four kits (one draw each): two light stand-ins, a girl and an old man.
export const crowdModels = {laptop:['crowd_f1','crowd_f2','crowd_m1','crowd_m2','folk_porter_low','folk_matron_low',
  'folk_kid_boy_low','folk_kid_girl_low','folk_elder_man_low','folk_elder_woman_low'],
  phone:['crowd_f1','crowd_m1','folk_kid_girl_low','folk_elder_man_low']};
// Clothes of a lakeside town, as [light cloth (shirt, blouse, apron), dark cloth (trousers, vest, skirt)], and hair. Only cloth and
// hair are recoloured in the shader; skin and very dark leather stay as painted. The counts (11 and 5) share no factor with the
// body counts (4 and 10), so every member of the pool wears a look of his own and neighbours never match.
export const crowdOutfits = [
  ['E8DEC6','4A5568'],['D9CBB0','6B3F2E'],['CFD8DC','37474F'],['EAD9B5','5B6B3A'],['F0E6D2','7A2E2E'],
  ['C9B79C','2F3E56'],['DCE3D0','6D5A3E'],['E6C9A8','3E5C5A'],['D4D4CC','5A4A6B'],['F2E2C4','8A5A2B'],['BFCAD6','4B4B45']
];
export const crowdHair = ['1E1814','3B2A1E','6A3F22','8C4A2A','9A9288'];
export const crowdKinds = 20;  // a multiple of every body count, so each body gets the same share

// Body, outfit and hair of the i-th member of the pool on the given list of bodies.
export const crowdLook = (i, names) => sharedLook(i,names,{kinds:crowdKinds,outfits:crowdOutfits.length,hairs:crowdHair.length});

// Every body has a twin for afar, worn by the members farther off.
export const crowdEntry = name => ({name,url:`./${name}.glb`,low:farFile(`./${name}.glb`),...(/child|kid/.test(name) ? {neck:.78} : {})});
