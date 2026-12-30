// Every number of the monsters. Times are in steps of 1/60 s, lengths in metres, speeds in metres a second. A monster looks
// along its own +Z, and x is its left.
//   body     capsules the player's sword can hit, as [x, y, z, x, y, z, radius]
//   discs    the room it needs on the ground, as [how far ahead, radius]. Nothing else comes in there
//   gaits    clips for moving, as [clip, the speed its feet were made for, the speed up to which it is used]
//   turn     radians a second
//   poise    damage that throws it off, how long, and how long nothing does so again. An attack that has begun is not stopped
// An attack is one line of time from the first sign to the last of it:
//   range    how far away the player may be when it begins, middle to middle
//   warn     steps of warning. Until `lock` it still turns after the player
//   clips    [from this step, clip], each from its beginning
//   strike   steps in which it hits. Where its weapon is in each of them stands in foe-weapons.js, `thick` is the radius around it
//   rush     [from, to, how far] the whole body goes. With `fit` it goes as far as the player is, from a least to a most and
//            less a piece for its own length
//   rise     height of the jump during the rush, when the clip does not hold it or not all of it. `lift` is the height the clip does hold
//   over     steps of the rush in which it goes over the player's head: he does not hold it up, and it does not push him aside
//   arms     how many weapons hit at once, when there are more than one
//   weak     steps in which it takes `weaken` times the damage, `front` only from ahead
//   carry    how far from its middle the player ends up when it hits or is blocked
//   side     how far to its left the weapon comes down, for aiming
//   shot     what it throws, see `shots`
//   shield   steps in which only the share `lets` of a blow from ahead gets through
//   out      steps in which a creature of the water can be reached, `splash` when the water flies, `bubbles` while it foams
//   again    may follow on itself. Else it takes turns with the others, and `after` waits for another to come first
//   pause    steps before it attacks again, from a least to a most
export const weaken = 1.5, limits = {alive:6,attacking:2,near:20}, flinch = {light:18,heavy:24,parried:72};
// Every wild foe's blows are multiplied by this: at 1 a Lv.38 player took 6-12 blows to fall, which the floor owner found too easy (now about 4-7).
export const harm = 1.7;
export const revival = {after:3600,away:20}; // a dead one comes back after so many steps, once the player is so far away

export const foes = {
  crab:{
    name:'鋸額澤蟹',level:38,health:3400,height:.95,file:'../../shared/models/monsters/monster_crab.glb',far:'../../shared/models/monsters/monster_crab_low.glb',
    body:[[-.4,.45,.05,.4,.45,.05,.5]],discs:[[0,.75]],
    sense:3,leash:10,turn:3.4,hold:[2.6,4],way:'side',gaits:[['side',1,9]],speed:2.2,
    rest:['feed','idle'],notice:{clip:'idle',steps:20},stand:'idle',hit:['hit',36],death:['death',132],
    poise:{most:1300,steps:30,calm:240},
    attacks:[
      // From a little way off it charges; right in front of it, it pinches. Never two pinches running.
      {id:'charge',again:true,range:[1.8,4.5],warn:120,lock:100,end:234,damage:900,heavy:true,parry:true,clips:[[0,'threat'],[120,'charge']],
        rush:[132,162,3.5],carry:1.7,strike:[157,162],thick:.1,arms:2,side:0,weak:[162,234],pause:[40,80],bubbles:[18,120]},
      {id:'pinch',range:[0,1.75],warn:42,lock:34,end:96,damage:600,parry:true,clips:[[0,'pinch']],
        strike:[47,50],carry:1.7,thick:.1,arms:2,side:0,pause:[40,80]}
    ]
  },
  // The year-end crab (winter.js). It goes for nobody until struck (its place in main.js is passive): winter-crab.js leads it until a blow wakes it,
  // then it fights as the sea crab does, charge from a little way off and pinch up close, and stays after the player while he is in reach.
  frostcrab:{
    name:'霜帆澤蟹',level:39,health:2600,height:.95,file:'winter_crab.glb',far:'winter_crab_low.glb',
    body:[[-.4,.45,.05,.4,.45,.05,.5]],discs:[[0,.75]],
    sense:3,leash:12,turn:3.4,hold:[2.6,4],way:'side',gaits:[['side',1,9]],speed:2.2,
    rest:['idle','feed'],notice:{clip:'threat',steps:60},stand:'idle',hit:['hit',36],death:['death',132],
    poise:{most:1300,steps:30,calm:240},
    attacks:[
      {id:'charge',again:true,range:[1.8,4.5],warn:120,lock:100,end:234,damage:600,heavy:true,parry:true,clips:[[0,'threat'],[120,'charge']],
        rush:[132,162,3.5],carry:1.7,strike:[157,162],thick:.1,arms:2,side:0,weak:[162,234],pause:[60,100],bubbles:[18,120]},
      {id:'pinch',range:[0,1.75],warn:42,lock:34,end:96,damage:450,parry:true,clips:[[0,'pinch']],
        strike:[47,50],carry:1.7,thick:.1,arms:2,side:0,pause:[40,80]}
    ]
  },
  perch:{
    name:'裂帆鱸',level:40,health:3000,height:1,file:'../../shared/models/monsters/monster_perch.glb',far:'../../shared/models/monsters/monster_perch_low.glb',
    body:[[0,.48,.35,0,.48,-.35,.45]],discs:[[.25,.3],[-.35,.3]],
    // It lives in shallow water: nothing reaches it there, and it lets go as soon as the player has left the water.
    water:true,depth:.45,sense:9,leash:99,turn:2.6,hold:[3,5.2],way:'swim',gaits:[['swim',1.241,9]],speed:2,
    rest:['lurk'],notice:{clip:'lurk',steps:12},stand:'lurk',hit:['hit',36],death:['death',144],
    poise:{most:1e9,steps:30,calm:0},
    attacks:[
      {id:'leap',again:true,range:[2.4,5.8],warn:120,lock:96,end:402,damage:1100,heavy:true,parry:true,clips:[[0,'cue'],[120,'leap'],[174,'flop'],[354,'dive']],
        rush:[120,174,6],fit:[1.6,6,.45],rise:2.4,over:[137,172],strike:[146,172],thick:.25,side:0,weak:[174,354],out:[120,366],wave:[0,120],splash:[120,172,211,253,295,360],pause:[150,210]}
    ]
  },
  wolf:{
    name:'蘆影狼',level:38,health:2200,height:1.45,file:'../../shared/models/monsters/monster_reedshade_wolf.glb',far:'../../shared/models/monsters/monster_reedshade_wolf_low.glb',
    body:[[0,.82,.5,0,.8,-.45,.36],[0,1.15,.45,0,1,.6,.24]],discs:[[.42,.36],[-.38,.34]],
    // Wakes its pack, which goes round the player while one of them attacks.
    pack:12,sense:9,leash:16,turn:5.5,hold:[2.9,3.7],way:'circle',gaits:[['walk',.864,1.7],['run',4.018,9]],speed:4,pace:1.5,
    rest:['idle'],notice:{clip:'growl',steps:60},stand:'idle',threat:'growl',hit:['hit',36],death:['death',120],
    poise:{most:620,steps:32,calm:150},
    attacks:[
      {id:'bite',range:[1.1,1.55],warn:33,lock:24,end:78,damage:520,parry:true,clips:[[0,'bite']],
        strike:[37,43],thick:.1,side:0,pause:[50,110]},
      {id:'leap',range:[2.5,3.9],warn:40,lock:34,end:108,damage:780,heavy:true,parry:true,clips:[[0,'leap']],
        rush:[40,68,2.4],fit:[1.2,2.9,1],lift:[[40,0],[46,.3],[58,.45],[68,0]],strike:[48,70],thick:.2,side:0,weak:[70,108],pause:[70,130]}
    ]
  },
  slime:{
    name:'潮凝',level:37,health:2600,height:1.05,file:'slime.glb',far:'slime_low.glb',
    body:[[0,.4,0,0,.45,0,.48]],discs:[[0,.5]],
    sense:6,leash:9,turn:4,hold:[1.9,3.2],way:'hop',hop:{clip:'move',steps:60,air:[20,44],most:1.1,rate:1.3},speed:1,
    rest:['idle'],notice:{clip:'alert',steps:78},stand:'idle',hit:['hit',48],death:['death',156],
    poise:{most:900,steps:40,calm:200},
    attacks:[
      // Flat on the ground for most of a second, then up and down on the spot where the player stood.
      {id:'slam',range:[0,2.9],warn:56,lock:54,end:150,damage:850,heavy:true,parry:false,clips:[[0,'slam']],
        rush:[56,94,2.6],fit:[0,2.7,.1],strike:[88,100],carry:1.3,thick:.62,side:0,weak:[100,140],splash:[94],pause:[50,110],lift:[[56,0],[60,.43],[66,.9],[72,1.12],[78,1.14],[84,.96],[90,.5],[94,0]]},
      {id:'spit',range:[2.6,7],warn:46,lock:40,end:96,damage:380,clips:[[0,'spit']],shot:{kind:'drop',at:46,from:[0,.42,.66]},side:0,pause:[70,130]}
    ]
  },
  goblin:{
    name:'拾閘族',level:39,health:2800,height:1.35,file:'../../shared/models/monsters/monster_goblin.glb',far:'../../shared/models/monsters/monster_goblin_low.glb',
    body:[[0,.35,0,0,.95,.05,.36]],discs:[[0,.42]],
    sense:8,leash:15,turn:5,hold:[1.3,5.5],way:'walk',gaits:[['sneak',.441,.8],['run',2.875,9]],speed:2.9,pace:.75,
    rest:['idle'],notice:{clip:'taunt',steps:126},stand:'idle',hit:['hit',42],death:['death',132],
    poise:{most:800,steps:36,calm:180},
    // Below this share of its health it turns on its heel once, runs, and throws from there.
    flee:{below:.35,clip:'flee',turn:54,far:6.5,most:200},
    attacks:[
      {id:'strike',range:[.7,1.3],warn:37,lock:30,end:96,damage:620,parry:true,clips:[[0,'strike']],
        strike:[43,51],thick:.16,side:-.02,weak:[56,86],pause:[50,100]},
      {id:'throw',range:[3.2,8],warn:56,lock:50,end:96,damage:420,clips:[[0,'throw']],shot:{kind:'nut',at:56,from:[-.1,.95,.7]},side:0,pause:[70,130]}
    ]
  },
  // The four of the ecology table (ecology.md). `hover` lifts a flier that high above the ground while it is not on the ground by its attack,
  // `sun` is what a passive one does, `spot` is where a blow counts in full on the snail and `other` its share everywhere else, `swarm` the number of moths drawn.
  heron:{
    name:'霧翼鷺',level:40,health:2600,height:1.65,file:'foe_mist_heron.glb',far:'foe_mist_heron_low.glb',hover:1.2,sun:'idle',
    body:[[0,.9,-.2,0,1.05,.3,.42],[0,1.3,.2,0,1.55,.45,.22]],discs:[[0,.4]],
    sense:7,leash:16,turn:3.2,hold:[2.5,5],way:'walk',gaits:[['fly',2.4,9]],speed:3,pace:1.4,
    rest:['fly'],notice:{clip:'fly',steps:40},stand:'fly',hit:['hit',37],death:['death',113],
    poise:{most:900,steps:36,calm:200},
    attacks:[
      // A second in the air with its neck drawn in, then the straight stab from above. The beak in the ground, it stands for two seconds.
      {id:'dive',again:true,range:[1.5,5.2],warn:120,lock:100,end:306,damage:950,heavy:true,parry:true,clips:[[0,'fly'],[60,'dive'],[156,'land']],
        rush:[120,144,5],fit:[1.5,5,.6],low:0,strike:[126,150],thick:.2,side:0,weak:[156,276],pause:[120,200]}
    ]
  },
  snail:{
    name:'苔殼螺',level:37,health:3200,height:1.1,file:'foe_moss_snail.glb',far:'foe_moss_snail_low.glb',
    spot:{at:[0,.42,-.47],radius:.6,other:.6},
    body:[[0,.45,-.5,0,.5,.55,.55]],discs:[[0,.75]],
    sense:3,leash:6,turn:1.6,hold:[1.6,3],way:'walk',gaits:[['crawl',.45,9]],speed:.45,
    rest:['idle'],notice:{clip:'idle',steps:40},stand:'idle',hit:['hit',37],death:['death',125],
    poise:{most:1e9,steps:36,calm:0},
    attacks:[
      // It draws into the shell (from ahead it takes only the share `lets` while it does), then the whole shell rolls forward and its head comes out to breathe for three seconds.
      {id:'ram',range:[0,3.4],warn:75,lock:60,end:345,damage:900,heavy:true,parry:false,clips:[[0,'retract'],[75,'ram'],[195,'idle']],
        shell:[20,120],lets:.3,rush:[115,155,1.3],fit:[.4,2.6,.6],strike:[117,160],thick:.4,side:0,weak:[165,345],pause:[60,120]}
    ]
  },
  moth:{
    name:'螢蘆蛾群',level:38,health:1800,height:.08,file:'foe_reed_moth.glb',far:'foe_reed_moth_low.glb',hover:1.3,swarm:5,
    body:[[0,0,0,0,0,0,.8]],discs:[[0,.35]],
    sense:5,leash:12,turn:3,hold:[2.5,4],way:'walk',gaits:[['fly',1.2,9]],speed:1.6,pace:1,
    rest:['fly'],notice:{clip:'fly',steps:30},stand:'fly',hit:['fly',25],death:['death',75],
    poise:{most:700,steps:30,calm:200},
    attacks:[
      // The lights draw together for a second, then the swarm sweeps forward and scatters; for two seconds the whole of it can be hit.
      {id:'dust',again:true,range:[1.2,4],warn:60,lock:50,end:270,damage:560,parry:false,clips:[[0,'fly'],[60,'swoop'],[150,'fly']],tail:true,
        rush:[66,120,3],fit:[.4,3,.3],low:.35,strike:[75,112],thick:1,carry:1.2,side:0,weak:[150,270],pause:[90,160]}
    ]
  },
  // The rare fish. It leaves for good thirty seconds after the first blow that takes it under half its life, or when it is beaten (ecology.js).
  goldperch:{
    name:'金鱗鱸',level:41,health:3000,height:.9,once:true,file:'foe_gold_perch.glb',far:'foe_gold_perch_low.glb',
    body:[[0,.48,.35,0,.48,-.35,.45]],discs:[[.25,.3],[-.35,.3]],
    water:true,depth:.45,sense:9,leash:99,turn:2.6,hold:[1.4,5.2],way:'swim',gaits:[['swim',1.4,9]],speed:2.4,
    rest:['swim'],notice:{clip:'swim',steps:12},stand:'swim',hit:['hit',37],death:['death',150],
    poise:{most:1e9,steps:30,calm:0},
    flee:{below:.5,clip:'flee',turn:60,far:80,most:1800,vanish:true},
    attacks:[
      {id:'leap',again:true,range:[2.4,5.8],warn:120,lock:96,end:435,damage:1100,heavy:true,parry:true,clips:[[0,'swim'],[120,'leap'],[255,'swim']],tail:true,
        rush:[150,240,6],fit:[1.6,6,.45],rise:1,over:[171,230],lift:[[120,0],[140,0],[160,.63],[180,1.25],[200,1.15],[220,.4],[240,0]],strike:[170,230],thick:.2,side:0,weak:[255,435],out:[120,423],wave:[0,120],splash:[150,240,255],pause:[150,210]},
      {id:'bite',range:[0,2.3],after:'leap',warn:40,lock:30,end:75,damage:700,parry:true,clips:[[0,'bite']],strike:[42,56],thick:.12,side:0,pause:[90,150]}
    ]
  },
  guard:{
    name:'鏽閘衛',level:42,health:7200,height:2.65,file:'../../shared/models/monsters/monster_lockguard.glb',far:'../../shared/models/monsters/monster_lockguard_low.glb',
    body:[[0,.65,-.1,0,1.75,-.1,.72]],discs:[[-.05,.95]],
    sense:7,leash:11,turn:1.15,hold:[1.6,3.4],way:'walk',gaits:[['walk',.46,9]],speed:.62,
    rest:['idle'],notice:{clip:'alert',steps:120},stand:'idle',hit:['hit',42],death:['death',204],
    poise:{most:1e9,steps:42,calm:0},
    attacks:[
      {id:'punch',range:[1.4,3.7],warn:60,lock:46,end:228,damage:1400,heavy:true,parry:true,clips:[[0,'punch']],
        strike:[62,70],carry:3.5,thick:.26,side:-.78,weak:[90,192],front:true,pause:[50,100]},
      {id:'slam',range:[0,1.45],warn:57,lock:46,end:156,damage:1200,heavy:true,parry:true,clips:[[0,'slam']],
        strike:[60,68],thick:.25,side:.7,pause:[50,100]},
      // The gate in front of its wheel lets only a share through.
      {id:'block',range:[0,3.6],warn:0,lock:40,end:110,clips:[[0,'block']],shield:[18,96],lets:.3,side:0,pause:[0,20]}
    ]
  }
};

// Things in the air: how fast they go over the ground, how far behind the player they come down, how high above his feet they
// pass him, their radius and how long they last at most.
export const shots = {
  nut:{speed:9,past:.8,low:.6,radius:.14,life:100},
  drop:{speed:7,past:.8,low:.6,radius:.2,life:110}
};
