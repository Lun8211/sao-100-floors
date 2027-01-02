// Every number of the fight. Times are in steps of 1/60 s, lengths in metres, angles in degrees.
// Pose keys: see moves.js. A key names only what it changes, which is how the torso gets ahead of the arm.
// bladeLength runs from the middle of the grip to the tip.
//   hand, blade  grip position and blade direction, [forward, right, up]
//   twist, lean  positive brings the right shoulder forward / bows
//   hips         [forward, up] from standing
//   right, left  feet, [forward, up] from standing. An attack names only `foot`, the one that steps
//   step         how far the whole body has advanced
// Skills are moves as well, with an id, the slot they fit and a name. The first four are the ones a hero starts with,
// in the order of the keys Q, E, R and T. They also have some of:
//   dash   leaps this far, both feet off the ground and both from the data
//   foot   a list of [step, foot] when the feet take turns
//   fixed  nothing breaks it off
//   guard  no move: held up in the pose `block`. `factor` of the damage gets through, and nothing in the first `parry` steps
//   then   the attack of the loop that begins where the skill ends, counted from 0
//   mark   the figure its hits draw in light
// stop and heavy may list a value for each hit.
// Attacks form a loop: each begins where the one before it ends, and the last leads back to the first. `settle` is the way
// back to the ready pose when the player stops.

import { guard, kiritoSkills } from './moves-kirito.js';
import { asunaSkills } from './moves-asuna.js';

// Drawing: the hand reaches the hilt at `take`, pulls the blade clear and comes to the ready pose. Sheathing runs it backwards.
const garde = {twist:5,lean:3,hips:[0,-.06],right:[.17,0],left:[-.17,0],hand:[.26,.2,1.06],blade:[.98,-.08,.16]};
const overBack = {windup:10,active:0,recover:18,take:10,path:[
  {at:8,twist:-14,lean:5},
  {at:10,twist:-16,lean:6,hand:[-.14,.18,1.5],blade:[.02,-.5,-.86]},
  {at:17,twist:-20,lean:0,hand:[.02,.3,1.72],blade:[-.1,-.42,-.9]},
  {at:22,twist:-12,hand:[.2,.36,1.4],blade:[.3,.35,.9]},
  {at:28,...guard}
]};
const acrossHip = {windup:9,active:0,recover:17,take:9,path:[
  {at:7,twist:18,lean:6},
  {at:9,twist:22,lean:7,hand:[.17,-.15,.98],blade:[-.45,-.17,-.87]},
  {at:17,twist:10,lean:2,hand:[.36,.08,1.24],blade:[-.2,-.5,-.75]},
  {at:22,hand:[.34,.2,1.14],blade:[.85,-.35,.3]},
  {at:26,...garde}
]};

// Quick thrusts, one for each [step it can hit from, side, height] of the point. The fist starts `f` in front.
const stars = points => points.flatMap(([at,r,u,f = .36]) => [
  {at,twist:8,lean:6,hips:[.02,-.1],hand:[f,.22,1.2+u*.2],blade:[1,r*.5-.06,u*.5]},
  {at:at+3,twist:40,lean:10,hips:[.07,-.12],hand:[.64,.1+r*.3,1.2+u*.4],blade:[1,r-.04,u]}
]);

export const heroes = {
  kirito:{
    id:'kirito',letter:'K',hp:7230,radius:.3,height:1.74,bladeLength:1.022,
    shoulder:[-.01,.185,1.304],waist:.95,upper:.275,lower:.26,ready:guard,draw:overBack,
    moves:[
      // 1: upper right to lower left
      {windup:7,active:6,recover:6,foot:'right',damage:[300],hits:[[7,13]],stop:3,path:[
        {at:2,twist:-30},
        {at:4,twist:-44,lean:-4,hips:[-.05,-.05],hand:[-.1,.4,1.6],blade:[-.34,.75,.56]},
        {at:5.5,right:[.1,.07]},
        {at:7,twist:-10,lean:4,hand:[.14,.34,1.57],blade:[.26,.77,.58]},
        {at:8,hips:[.05,-.1],right:[.3,0],step:.35},
        {at:10,twist:20,lean:10,hand:[.54,.11,1.24],blade:[1,0,0]},
        {at:13,twist:38,lean:13,hips:[.07,-.12],hand:[.34,-.21,.98],blade:[.4,-.76,-.5]},
        {at:19,twist:45,lean:9,hips:[.04,-.09],hand:[.22,-.24,1.02],blade:[-.05,-.92,-.38],right:[.3,0]}
      ],settle:[{at:10,twist:24,hand:[.34,.02,1.02],blade:[.8,-.45,.25]},{at:26,...guard}]},
      // 2: lower left to middle right
      {windup:7,active:6,recover:6,foot:'left',damage:[320],hits:[[7,13]],stop:3,path:[
        {at:3,twist:46,lean:6,hips:[-.01,-.08]},
        {at:4,hand:[.2,-.25,1.08],blade:[-.1,-.97,-.24]},
        {at:5.5,left:[.08,.07]},
        {at:7,twist:20,lean:7,hand:[.32,-.2,1.1],blade:[.34,-.91,-.22]},
        {at:8,hips:[.05,-.09],left:[.3,0],step:.35},
        {at:10,twist:-8,lean:8,hand:[.5,.2,1.2],blade:[1,0,0]},
        {at:13,twist:-34,lean:6,hips:[.05,-.09],hand:[.28,.5,1.26],blade:[.26,.95,.16]},
        {at:19,twist:-42,lean:4,hips:[.02,-.08],hand:[.1,.52,1.22],blade:[-.2,.97,.08],left:[.3,0]}
      ],settle:[{at:10,twist:-22,hand:[.24,.42,1.1],blade:[.45,.8,.35]},{at:26,...guard}]},
      // 3: middle right to upper left
      {windup:7,active:6,recover:7,foot:'right',damage:[320],hits:[[7,13]],stop:3,path:[
        {at:3,twist:-46,lean:5,hips:[-.01,-.1]},
        {at:4,hand:[.06,.5,1.12],blade:[-.24,.96,-.1]},
        {at:5.5,right:[.08,.07]},
        {at:7,twist:-20,lean:7,hand:[.28,.44,1.14],blade:[.34,.93,-.1]},
        {at:8,hips:[.05,-.09],right:[.3,0],step:.35},
        {at:10,twist:10,lean:3,hand:[.53,.08,1.36],blade:[.97,.02,.22]},
        {at:13,twist:36,lean:-3,hips:[.05,-.04],hand:[.36,-.14,1.54],blade:[.36,-.72,.6]},
        {at:20,twist:44,lean:-5,hips:[.02,-.04],hand:[.24,-.16,1.58],blade:[-.22,-.7,.68],right:[.3,0]}
      ],settle:[{at:10,twist:20,hand:[.34,.04,1.36],blade:[.5,-.3,.8]},{at:26,...guard}]},
      // 4: upper left to lower right, then round behind to the upper right, where 1 begins
      {windup:11,active:7,recover:18,foot:'left',damage:[560],hits:[[13,18]],stop:6,heavy:true,path:[
        {at:4,twist:50,lean:-8,hips:[-.04,-.05]},
        {at:7,twist:52,lean:-10,hips:[-.05,-.06],hand:[.17,-.12,1.63],blade:[-.5,-.5,.7]},
        {at:9,left:[.16,.12]},
        {at:12,twist:26,lean:2,hand:[.31,-.06,1.57],blade:[.3,-.6,.74]},
        {at:13.5,hips:[.07,-.13],left:[.4,0],step:.55},
        {at:15.3,twist:-4,lean:16,hand:[.56,.14,1.22],blade:[.98,.12,-.1]},
        {at:18,twist:-32,lean:22,hips:[.1,-.18],hand:[.36,.42,.94],blade:[.36,.74,-.56]},
        {at:22,twist:-46,lean:15,hips:[.07,-.15],hand:[.1,.5,1],blade:[-.5,.74,-.45],left:[.4,0]},
        {at:29,twist:-48,lean:3,hips:[-.01,-.08],hand:[-.1,.48,1.32],blade:[-.75,.64,.14]},
        {at:36,twist:-44,lean:-4,hips:[-.05,-.05],hand:[-.1,.4,1.6],blade:[-.34,.75,.56],left:[.4,0]}
      ],settle:[{at:26,...guard}]}
    ],
    glow:'#5fd0ff',second:'#b9f3ee',flinch:[{at:4,twist:-14,lean:-13,hips:[-.1,-.08],hand:[.1,.4,1.06],blade:[.5,.62,.5]},{at:22,...guard}],
    block:{windup:4,active:0,recover:2,path:[{at:6,twist:16,lean:5,hips:[-.04,-.12],hand:[.42,.22,1.1],blade:[.22,-.7,.68]}]},
    parried:[{at:3,twist:-16,lean:-2,hand:[.36,.32,1.24],blade:[.45,.5,.74]},{at:8,twist:-18,hand:[.3,.36,1.22],blade:[.3,.62,.72]}],
    skills:[
      // Drives forward low with the sword over the shoulder and cuts down to the left.
      {id:'sonic_leap',slot:'dash',name:'音速衝擊',windup:10,active:15,recover:15,foot:'right',dash:5,then:1,damage:[850],hits:[[19,25]],stop:5,heavy:true,path:[
        {at:3,twist:-28,lean:4},
        {at:4,hand:[.28,.32,1.22],blade:[.5,.2,.84]},
        {at:7,twist:-50,lean:-2,hips:[-.1,-.2],hand:[-.08,.38,1.5],blade:[-.4,.72,.56]},
        {at:10,twist:-50,lean:14,hips:[-.04,-.24],hand:[-.07,.38,1.48],blade:[-.4,.74,.54],right:[.2,.1],left:[-.3,.03],step:.3},
        {at:15,right:[.44,.12],left:[-.56,.16]},
        {at:17,twist:-40,lean:16,hand:[0,.4,1.54],blade:[-.2,.78,.6]},
        {at:19,twist:-14,lean:14,hips:[.05,-.18],hand:[.3,.31,1.5],blade:[.3,.77,.56]},
        {at:21,right:[.44,0],left:[-.4,.06],step:5},
        {at:22,twist:20,lean:20,hand:[.5,.13,1.28],blade:[.99,-.05,-.05]},
        {at:25,twist:42,lean:24,hips:[.1,-.24],hand:[.32,-.23,.94],blade:[.36,-.8,-.48],left:[-.42,0]},
        {at:39,twist:40,lean:12,hips:[.06,-.14],hand:[.22,-.24,1],blade:[0,-.94,-.34],right:[.44,0],left:[-.42,0]}
      ],settle:[{at:10,twist:24,hand:[.34,.02,1.02],blade:[.8,-.45,.25]},{at:26,...guard}]},
      // Straight down, then back up the same line.
      {id:'vertical_arc',slot:'main',line:[-14,14],name:'垂直弧斬',windup:11,active:17,recover:15,foot:[[0,'right'],[17,'left']],then:3,damage:[600,950],hits:[[11,17],[21,28]],stop:[4,6],heavy:true,path:[
        {at:3,twist:-28},
        {at:4,hand:[.28,.32,1.22],blade:[.5,.2,.84]},
        {at:7,twist:-50,lean:-8,hips:[-.07,-.09],hand:[-.16,.34,1.58],blade:[-.64,.35,.68]},
        {at:9,right:[.12,.1]},
        {at:11,twist:-20,lean:2,hand:[.04,.28,1.64],blade:[0,.25,.97]},
        {at:12,hips:[.05,-.1],right:[.36,0],step:.5},
        {at:14,twist:4,lean:12,hand:[.54,.12,1.26],blade:[.98,.03,.17]},
        {at:17,twist:14,lean:19,hips:[.07,-.18],hand:[.42,.08,1.03],blade:[.45,-.12,-.88],right:[.36,0],step:.5},
        {at:19,twist:-6,lean:17,hand:[.34,.2,1.01],blade:[.36,.2,-.91]},
        {at:20,left:[.02,.1]},
        {at:21,twist:4,lean:12,hips:[.06,-.15],hand:[.36,.26,.98],blade:[.5,.36,-.78]},
        {at:23,left:[.3,0],step:.9},
        {at:24.5,twist:30,lean:4,hand:[.56,.12,1.24],blade:[1,0,.1]},
        {at:28,twist:48,lean:-5,hips:[.07,-.01],hand:[.34,-.06,1.68],blade:[.2,-.4,.89]},
        {at:42,twist:44,lean:-3,hips:[.04,-.03],hand:[.26,-.1,1.64],blade:[-.15,-.5,.85],left:[.3,0]}
      ],settle:[{at:10,twist:20,hand:[.34,.04,1.36],blade:[.5,-.3,.8]},{at:26,...guard}]},
      {id:'guard',slot:'guard',name:'格擋',guard:true,factor:.3,parry:18},
      // Four level cuts, right, left, right, left, each on a step. The light draws one side of a square for each.
      // A main skill since the floor owner's play test: the burst wants a finisher with a cut-in, see howling_octave below.
      {id:'horizontal_square',slot:'main',starter:true,name:'水平四方斬',windup:18,active:42,recover:15,foot:[[0,'right'],[25,'left'],[36,'right'],[46,'left']],then:0,mark:'square',
        damage:[480,480,520,900],hits:[[18,24],[29,35],[40,46],[53,60]],stop:[3,3,3,6],heavy:[false,false,false,true],path:[
        {at:5,twist:-24,lean:4,hips:[-.05,-.12],hand:[.32,.26,1.12],blade:[.75,.4,.3]},
        {at:11,twist:-54,lean:6,hips:[-.08,-.2],hand:[.02,.5,1.12],blade:[-.42,.9,.05]},
        {at:15,twist:-54,lean:7,hips:[-.08,-.21],hand:[.01,.5,1.12],blade:[-.46,.88,.03],right:[.14,.09]},
        {at:18,twist:-24,lean:9,hand:[.26,.45,1.14],blade:[.3,.95,0],right:[.36,0],step:.4},
        {at:21,twist:12,lean:10,hips:[.05,-.14],hand:[.53,.08,1.14],blade:[.99,-.1,0]},
        {at:24,twist:46,lean:8,hips:[.06,-.12],hand:[.32,-.23,1.12],blade:[.12,-.98,.04],right:[.36,0],step:.4},
        {at:26,twist:50,lean:6,hand:[.22,-.26,1.2],blade:[-.2,-.96,.14]},
        {at:27,left:[.06,.09]},
        {at:29,twist:26,lean:6,hand:[.32,-.2,1.28],blade:[.34,-.92,.1],left:[.34,0],step:.65},
        {at:32,twist:-8,lean:5,hips:[.05,-.06],hand:[.52,.2,1.32],blade:[1,0,.04]},
        {at:35,twist:-44,lean:4,hips:[.05,-.07],hand:[.24,.52,1.3],blade:[.06,.98,.1],left:[.34,0],step:.65},
        {at:37,twist:-50,lean:8,hand:[.08,.52,1.16],blade:[-.3,.94,-.06]},
        {at:38,right:[.06,.09]},
        {at:40,twist:-24,lean:14,hand:[.28,.45,1.06],blade:[.34,.93,-.1],right:[.36,0],step:.9},
        {at:43,twist:14,lean:16,hips:[.06,-.2],hand:[.52,.08,1.04],blade:[.99,-.1,-.04]},
        {at:46,twist:48,lean:12,hips:[.06,-.18],hand:[.3,-.25,1.04],blade:[.06,-.99,0],right:[.36,0],step:.9},
        {at:49,twist:54,lean:2,hips:[-.02,-.12],hand:[.14,-.22,1.3],blade:[-.5,-.8,.3]},
        {at:50.5,left:[.1,.13]},
        {at:53,twist:34,lean:4,hand:[.3,-.18,1.34],blade:[.3,-.92,.22],left:[.42,0],step:1.4},
        {at:56,twist:-6,lean:12,hips:[.08,-.16],hand:[.54,.18,1.22],blade:[1,0,0]},
        {at:60,twist:-50,lean:16,hips:[.1,-.22],hand:[.22,.52,1.08],blade:[-.1,.97,-.16]},
        {at:74,twist:-48,lean:13,hips:[.08,-.2],hand:[.14,.52,1.06],blade:[-.3,.93,-.16]},
        {at:96,twist:-24,lean:5,hips:[.02,-.09],hand:[.18,.42,1.02],blade:[.3,.85,.3],left:[.42,0]}
      ],settle:[{at:26,...guard}]}
    ]
  },
  asuna:{
    id:'asuna',letter:'A',hp:7230,radius:.3,height:1.64,bladeLength:1.122,
    shoulder:[-.003,.165,1.255],waist:.9,upper:.234,lower:.246,ready:garde,draw:acrossHip,
    moves:[
      // 1: slanting cut, upper right to lower left
      {windup:6,active:5,recover:6,foot:'left',damage:[290],hits:[[6,11]],stop:3,path:[
        {at:2,twist:-26},
        {at:3.5,twist:-36,lean:-3,hips:[-.04,-.06],hand:[-.04,.36,1.5],blade:[.06,.58,.81]},
        {at:4.5,left:[.06,.07]},
        {at:6,twist:-8,lean:4,hand:[.2,.28,1.46],blade:[.55,.5,.67]},
        {at:7,hips:[.05,-.11],left:[.26,0],step:.4},
        {at:8.5,twist:18,lean:9,hand:[.52,.06,1.2],blade:[.98,-.12,-.05]},
        {at:11,twist:36,lean:11,hips:[.06,-.12],hand:[.36,-.15,.98],blade:[.56,-.74,-.36]},
        {at:17,twist:40,lean:8,hips:[.02,-.1],hand:[.26,-.18,.98],blade:[.52,-.82,-.22],left:[.26,0]}
      ],settle:[{at:26,...garde}]},
      // 2: rising thrust from the lower left
      {windup:7,active:4,recover:6,foot:'right',thrust:true,damage:[280],hits:[[7,11]],stop:3,path:[
        {at:2,twist:34,lean:9,hips:[-.02,-.14]},
        {at:4.5,twist:10,lean:8,hips:[-.02,-.15],hand:[.22,-.14,.97],blade:[.76,-.58,.08]},
        {at:5.5,right:[.1,.07]},
        {at:7,twist:28,lean:7,hand:[.3,-.1,1.05],blade:[.86,-.26,.44]},
        {at:8,hips:[.06,-.1],right:[.36,0],step:.4},
        {at:10,twist:42,lean:3,hand:[.585,.03,1.36],blade:[.86,-.08,.5]},
        {at:11,twist:43,lean:3,hips:[.07,-.08],hand:[.595,.03,1.37],blade:[.86,-.08,.5]},
        {at:17,twist:34,lean:3,hips:[.04,-.07],hand:[.54,.06,1.38],blade:[.88,-.04,.47],right:[.36,0]}
      ],settle:[{at:26,...garde}]},
      // 3: drawn back to the right side, then two quick thrusts
      {windup:8,active:14,recover:6,foot:'left',thrust:true,damage:[200,200],hits:[[8,12],[18,22]],stop:3,path:[
        {at:2.5,twist:4},
        {at:5.5,twist:-28,lean:-2,hips:[-.05,-.08],hand:[.01,.31,1.16],blade:[.99,-.08,.06]},
        {at:6.5,left:[.04,.07]},
        {at:8,twist:-4,lean:5,hand:[.16,.25,1.18],blade:[.99,-.12,.02]},
        {at:9,hips:[.06,-.11],left:[.24,0],step:.35},
        {at:11,twist:38,lean:10,hand:[.66,.1,1.14],blade:[.99,-.12,0]},
        {at:12,twist:38,lean:10,hand:[.665,.1,1.14],blade:[.99,-.12,0]},
        {at:16,twist:4,lean:5,hips:[.03,-.1],hand:[.3,.24,1.24],blade:[.99,-.12,.04]},
        {at:18,twist:14,lean:6,hand:[.38,.2,1.26],blade:[.99,-.1,.06]},
        {at:21,twist:42,lean:10,hips:[.08,-.11],hand:[.67,.1,1.3],blade:[.99,-.1,.06],step:.45},
        {at:22,twist:42,lean:10,hand:[.672,.1,1.3],blade:[.99,-.1,.06]},
        {at:28,twist:28,lean:7,hips:[.04,-.09],hand:[.56,.14,1.22],blade:[.99,-.08,.06],left:[.24,0]}
      ],settle:[{at:26,...garde}]},
      // 4: deep thrust on a long step, then back to the upper right, where 1 begins
      {windup:11,active:6,recover:17,foot:'right',thrust:true,damage:[560],hits:[[11,17]],stop:6,heavy:true,path:[
        {at:3,twist:-22,lean:0},
        {at:7.5,twist:-48,lean:-6,hips:[-.08,-.13],hand:[-.12,.3,1.2],blade:[.99,-.08,.06]},
        {at:9,right:[.3,.12]},
        {at:11,twist:-14,lean:5,hand:[.1,.26,1.18],blade:[1,-.03,0]},
        {at:13,hips:[.08,-.2],right:[.5,0],step:.75},
        {at:16,twist:45,lean:20,hand:[.77,.08,1.06],blade:[1,0,0]},
        {at:17,twist:46,lean:21,hips:[.1,-.22],hand:[.785,.08,1.05],blade:[1,0,0]},
        {at:20,twist:40,lean:17,hips:[.08,-.2],hand:[.72,.12,1.08],blade:[.98,.02,.12],right:[.5,0]},
        {at:27,twist:-8,lean:4,hips:[.01,-.12],hand:[.32,.34,1.28],blade:[.72,.42,.55]},
        {at:34,twist:-36,lean:-3,hips:[-.04,-.07],hand:[-.04,.36,1.5],blade:[.06,.58,.81],right:[.5,0]}
      ],settle:[{at:26,...garde}]}
    ],
    glow:'#ffc8da',flinch:[{at:4,twist:-12,lean:-12,hips:[-.1,-.1],hand:[.12,.34,1.08],blade:[.6,.5,.6]},{at:22,...garde}],
    block:{windup:4,active:0,recover:2,path:[{at:6,twist:20,lean:2,hips:[-.05,-.1],hand:[.4,.12,1.16],blade:[.34,-.3,.89]}]},
    parried:[{at:3,twist:-10,lean:0,hand:[.33,.26,1.14],blade:[.66,.48,.58]},{at:8,twist:-12,hand:[.29,.28,1.12],blade:[.62,.6,.5]}],
    skills:[
      // One long glide behind the point.
      {id:'shooting_star',slot:'dash',wake:true,name:'流星',windup:9,active:15,recover:15,foot:'right',thrust:true,dash:6,then:1,damage:[850],hits:[[15,24]],stop:5,heavy:true,path:[
        {at:3,hand:[.34,.2,1.18]},
        {at:3.5,twist:-20,lean:4},
        {at:7,twist:-52,lean:4,hips:[-.12,-.2],hand:[-.12,.28,1.2],blade:[.99,-.08,.08]},
        {at:9,twist:-40,lean:14,hips:[-.04,-.22],hand:[-.02,.28,1.18],blade:[1,-.04,.04],right:[.2,.1],left:[-.3,.03],step:.3},
        {at:13,twist:44,lean:26,hips:[.1,-.2],hand:[.76,.06,1.1],blade:[1,0,0],right:[.5,.14],left:[-.56,.2]},
        {at:20,right:[.5,.02],left:[-.5,.1],step:6},
        {at:22,twist:47,lean:27,hips:[.12,-.24],hand:[.79,.06,1.04],blade:[1,0,0],right:[.5,0]},
        {at:24,twist:46,lean:24,hips:[.12,-.23],hand:[.78,.07,1.04],blade:[1,0,.02],left:[-.46,0]},
        {at:38,twist:22,lean:10,hips:[.04,-.14],hand:[.46,.16,1.12],blade:[.98,-.04,.14],right:[.5,0],left:[-.46,0]}
      ],settle:[{at:26,...garde}]},
      // The quickest of all: one straight thrust on a lunge.
      {id:'linear',slot:'main',line:90,name:'線性突刺',windup:7,active:5,recover:15,foot:'right',thrust:true,then:2,damage:[1050],hits:[[7,12]],stop:6,heavy:true,path:[
        {at:2.7,twist:-24,hand:[.22,.25,1.16]},
        {at:4.5,twist:-44,lean:-3,hips:[-.08,-.12],hand:[-.1,.29,1.28],blade:[.99,-.08,0]},
        {at:5.5,right:[.26,.11]},
        {at:7,twist:-6,lean:10,hand:[.25,.24,1.18],blade:[1,-.03,0]},
        {at:8.5,hips:[.08,-.2],right:[.54,0],step:.9},
        {at:10,twist:46,lean:23,hand:[.8,.08,1.04],blade:[1,0,0]},
        {at:12,twist:48,lean:24,hips:[.12,-.23],hand:[.81,.08,1.02],blade:[1,0,0]},
        {at:26,twist:30,lean:12,hips:[.06,-.15],hand:[.54,.14,1.12],blade:[.98,-.04,.1],right:[.54,0]}
      ],settle:[{at:26,...garde}]},
      {id:'parry',slot:'guard',name:'架開',guard:true,factor:.5,parry:22},
      // Eight thrusts at the points of a star, the last one deep.
      {id:'star_splash',slot:'burst',name:'星屑飛濺',windup:16,active:57,recover:36,foot:[[0,'right'],[31,'left'],[61,'right']],thrust:true,then:0,fixed:true,mark:'star',
        damage:[540,540,540,540,540,540,540,1620],hits:[[16,20],[23,27],[30,34],[37,41],[44,48],[51,55],[58,62],[68,73]],stop:[2,2,2,2,2,2,2,9],
        heavy:[false,false,false,false,false,false,false,true],path:[
        {at:3,hand:[.36,.18,1.18]},
        {at:5,twist:-20,lean:0,hips:[-.06,-.1]},
        {at:10,twist:-48,lean:-4,hips:[-.1,-.16],hand:[-.1,.3,1.26],blade:[.96,-.1,.26]},
        {at:13,twist:-49,lean:-3,hips:[-.1,-.17],hand:[-.11,.3,1.26],blade:[.96,-.1,.26]},
        {at:14.5,right:[.26,.06]},
        {at:17,right:[.34,0],step:.4},
        ...stars([[16,.02,.16,.18],[23,-.2,-.16],[30,.2,.14],[37,-.2,.14],[44,.18,-.2],[51,0,.3],[58,-.04,-.26]]),
        {at:31,right:[.34,0],step:.4},{at:34,left:[.02,.07]},{at:37,left:[.28,0],step:.7},
        {at:62,left:[.28,0],step:.7},{at:65,right:[.26,.11]},
        {at:66,twist:-24,lean:0,hips:[-.04,-.14],hand:[.06,.3,1.2],blade:[.99,-.08,.06]},
        {at:68,twist:4,lean:10,hand:[.3,.22,1.18],blade:[1,-.03,.02],right:[.54,0],step:1.3},
        {at:71,twist:47,lean:23,hips:[.1,-.22],hand:[.8,.08,1.05],blade:[1,0,0]},
        {at:73,twist:48,lean:24,hips:[.12,-.23],hand:[.81,.08,1.03],blade:[1,0,0]},
        {at:87,twist:44,lean:20,hips:[.1,-.2],hand:[.76,.1,1.05],blade:[1,-.01,.03]},
        {at:109,twist:16,lean:6,hips:[.02,-.1],hand:[.38,.18,1.08],blade:[.98,-.06,.16],right:[.54,0]}
      ].sort((p,q) => p.at-q.at),settle:[{at:26,...garde}]}
    ]
  }
};

heroes.kirito.skills.push(...kiritoSkills);
// Kirito's burst from the start is Howling Octave: eight blows, read as a finisher. It moves to the fourth place, the starter of its slot.
{
  const list = heroes.kirito.skills, octave = list.findIndex(s => s.id === 'howling_octave');
  list.splice(3,0,...list.splice(octave,1));
}
heroes.asuna.skills.push(...asunaSkills);

// How far around the blade still counts as a hit: generous for the player, strict for enemies.
export const reach = {player:.25,enemy:.05};
// An enemy within `turn` metres is turned to, and stepped up to until `gap` metres are left, by `most` at the farthest.
// A click continues the loop until `late` steps after an attack has ended.
export const chase = {turn:3.5,gap:1.55,most:1.6}, late = 15;

// The dummies rock on a spring in radians. The drill dummy only moves while the player is within `range` metres, and turns to
// him by `turn` radians a second. shoulder is where its arm hangs, and arm gives the directions it goes through, all as
// [its right, up, forward]. A parried dummy takes `weak` times the damage.
export const dummies = {
  straw:{radius:.32,height:1.8,spring:{rate:9,damping:.18,limit:.35}},
  drill:{radius:.35,height:1.8,spring:{rate:14,damping:.3,limit:.07},range:4,turn:2.4,wait:90,windup:42,swing:8,recover:36,staggered:72,weak:1.5,
    shoulder:[.36,1.35,0],length:1.5,
    arm:{rest:[.1,-.85,.5],back:[.75,.62,-.35],front:[-.16,-.12,1],end:[-.9,-.4,.3],thrown:[.5,.85,-.3]}}
};

// Training yard on the map. The fight begins within `near` metres of it and ends `leave` metres farther out.
export const yard = {center:[112,34],size:[12,10],near:3,leave:1};

// Skills by key. cooldown in steps, for R from letting go. Every hit of the loop fills `rate` for each point of its damage,
// a skill `hit` for each hit, T nothing. A press waits up to `wait` steps for its turn.
export const slots = ['dash','main','guard','burst'];
export const shielded = 30; // steps after a blow in which no monster hurts the player again
export const skillRules = {cooldown:[360,240,30,0],wait:24,energy:{full:100,rate:.0054,hit:1,parry:15},
  // Half the angle a guard covers, the share of the speed while it is up, and how far a blow pushes back, stopped or not.
  arc:110,pace:.4,pushed:{guard:.15,hit:.8},flinch:12,
  // Q goes for a target this close to the way the stick points, in degrees.
  aim:35};

// The floor guardian, system-design.md 守層戰. Steps of 1/60 s and metres. Places on the body are [its left, up, ahead] in
// the frame of `root`, measured from boss.glb (`points` in `idle`, the hammer along its clips). Within a move `warn` is the
// step the blow starts, `hit` the steps it can land.
export const guardian = {
  id:'bellback', name:'撞鐘背甲', level:45, health:90000, height:3.4, file:'boss.glb', far:'boss_low.glb',
  wake:18, walk:1.2, stride:4.4, turn:.733, gap:3.6, rest:[50,80],
  parts:{head:1,shell:.5,hammer:1,claw:1,gills:2}, weak:1.5,
  body:{head:[[0,1.62,1.9],.8],shellA:[[0,2.1,1.15],1.3],shellB:[[0,2.1,-.15],1.3],shellC:[[0,1.9,-1.4],1.3],
    hammer:[[-1.65,.44,2.53],.62],claw:[[1.42,.45,2.86],.5]},
  gills:[[0,3.05,-1.75],1.5],
  // Circles of [left, ahead] the hero cannot walk into, and the room the middle of the body keeps from every railing.
  bulk:{at:[[0,1.3],[0,0],[0,-1.3]],radius:1.6,inner:15.8,lane:[4,18.6]},
  shift:{clip:'shift',length:240,slam:150,rise:[150,240]},
  death:{clip:'death',length:240},
  wakes:{clip:'wake',length:180},
  moves:{
    strike:{clip:'strike',length:144,warn:54,hit:[54,66],damage:1200,cue:'raise',parry:true,reach:.62,range:[2.2,4.6],aim:-.367,
      path:[[54,-2.01,2.58,2.15],[57,-1.57,1.63,2.85],[60,-1.2,.54,3.12]]},
    sweep:{clip:'sweep',length:156,warn:66,hit:[66,84],damage:1000,cue:'crouch',reach:.62,range:4.3,
      path:[[63,-2.47,.98,2.61],[66,-2.94,1.01,1.99],[69,-3.38,1.11,.65],[72,-3.16,1.23,-1.13],[75,-2.14,1.26,-2.48],[78,-.79,1.37,-3.12],[81,.64,1.55,-2.86],[84,1.45,1.66,-2.2]],
      turn:[[60,0],[66,-.34],[72,-.96],[78,-1.81],[84,-2.46],[90,-2.82],[96,-3],[102,-3.1],[108,-Math.PI]]},
    drift:{clip:'drift',length:180,warn:96,damage:1400,cue:'bells',speed:8,lane:9,span:16,width:4,thick:.6,bells:[48,120,192],every:[900,1260]},
    ring:{clip:'ring',length:186,warn:108,damage:1000,cue:'ripples',speed:8,thick:.6,most:27},
    flow:{clip:'flow',length:360,warn:270,damage:1500,cue:'swell',speed:6,thick:.4,high:1.6,carry:2.5,inset:5,edges:[18,21],every:[1320,1680]},
    charge:{clip:'charge',length:72,warn:72,damage:1600,cue:'wake',speed:9,past:5,most:34,far:7,
      // What strikes: from behind the middle of the body to its front, and how thick. The mark on the floor is measured from the same two.
      body:[[0,1.7,-1.3],[0,1.5,2.1]],reach:1.3}
  },
  brake:{clip:'brake',length:114,way:[[0,0],[9,1.14],[18,1.9],[27,2.36],[36,2.6],[45,2.69],[54,2.7]]},
  staggers:{parried:{clip:'stagger',length:144,open:[32,123]},crash:{clip:'crash',length:180,open:[41,157]}},
  loops:['sleep','idle','rest','walk','stride','turnL','turnR','rush']
};
