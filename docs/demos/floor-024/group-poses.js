// Group photo poses (S37) in the terms of poses.js: what is given here replaces the standing gait pose.
//   sword: the sword is in the right hand (hand/blade as in moves.js: [forward, right, up] in metres and a direction);
//          without it both arms swing free from the shoulder (arms.right / arms.left: swing, bend, out, curl in degrees).
//   twist, lean, nod: degrees, as in the gait. right/left: a foot [forward, up, right, pitch, toes out, toe bend].
//   freeHand: where the empty left hand rests, on the chest ([forward, right, up]); freeCurl: how far it is closed.
// The picture's left companion stands on the leader's right hand, so a sword that points to the middle points left (r < 0).
// Original poses for this game (pose-sheet.png, design A, C, D); B (back to back) waits for its drawing.

const still = [0,0,0,0,0,0];

// Relaxed rather than drilled: the free arm hangs with a soft elbow beside the hip, the weight rests on one leg
// (hips shifted and tilted over it, the other knee eased), and the head leans a little (cock).
const easy = {freeHand:[.15,-.15,1.1],freeCurl:30};
export const groupPoses = [
  // raise: how far the swords reach above the heads, so the half shot takes in where the tips meet.
  {id:'cross',name:'劍尖交叉',raise:.5,
    bySlot:{
      // The hand stays on the outer side of the head, so the arm never sweeps the hair over the face.
      left:{sword:true,twist:-12,lean:-2,nod:-3,cock:5,tilt:4,hips:[0,0,-.03],...easy,hand:[.06,.14,1.62],blade:[.1,-.78,.62],
        right:[.03,.02,.02,0,10,8],left:[0,0,0,0,-6,0]},
      center:{sword:true,twist:0,lean:-3,nod:-4,cock:-3,tilt:-3,hips:[0,0,.02],...easy,hand:[.08,.1,1.74],blade:[.12,0,1],
        right:[0,0,0,0,8,0],left:[.04,.02,-.02,0,-10,8]},
      right:{sword:true,twist:12,lean:-2,nod:-3,cock:-5,tilt:-4,hips:[0,0,.03],...easy,hand:[.06,.26,1.6],blade:[.1,.78,.62],
        right:[0,0,0,0,8,0],left:[.03,.02,-.02,0,-10,8]}
    }},
  {id:'peace',name:'比 V 加揮手',
    bySlot:{
      // Waves with the right hand up beside the head, the elbow bent; the other arm hangs loose.
      left:{twist:-10,nod:-2,cock:6,tilt:4,hips:[0,0,-.03],right:[.04,.02,.02,0,10,8],left:[0,0,0,0,-6,0],
        arms:{right:{swing:30,bend:120,out:75,curl:4},left:{swing:-2,bend:22,out:8,curl:24}}},
      // A V beside the face, the other hand at the hip. hipHand is where floor 85 rests that hand; here it is not read.
      center:{twist:0,nod:-3,cock:-4,tilt:-3,hips:[0,0,.02],right:[0,0,0,0,8,0],left:[.04,.02,-.02,0,-10,8],hipHand:[.04,-.17,1.02],
        arms:{right:{swing:40,bend:122,out:36,curl:30},left:{swing:-18,bend:100,out:32,curl:40}}},
      // Both hands up in a V beside the shoulders, clear of the chin, the head a little to one side.
      right:{twist:10,nod:4,cock:-8,tilt:-4,hips:[0,0,.03],right:[0,0,0,0,8,0],left:[.03,.02,-.02,0,-10,8],
        arms:{right:{swing:44,bend:104,out:30,curl:30},left:{swing:44,bend:104,out:30,curl:30}}}
    }},
  {id:'signature',name:'招牌架式',
    byHero:{
      // The black swordsman: sword up beside him, the left hand open low towards the camera, the elbow soft.
      kirito:{sword:true,twist:12,lean:2,nod:-3,cock:-3,hand:[.16,.28,1.36],blade:[.08,.08,1],freeHand:[.3,-.12,1.2],freeCurl:10,
        right:[.02,0,.06,0,12,0],left:[.06,0,-.06,0,-8,0]},
      // The rapier held out low and forward; a short step so the skirt hangs clear of the knees, the free hand easy at the side.
      asuna:{sword:true,twist:22,lean:5,nod:-2,cock:5,hips:[.02,-.05],hand:[.4,.24,1.1],blade:[.86,.1,-.2],freeHand:[.12,-.17,.98],freeCurl:28,
        right:[.12,0,.04,0,18,0],left:[-.08,0,-.04,0,-10,0]},
      // The sword level across her waist, pointing away from the leader and clear of her face, weight low, the free hand reaching ahead.
      yuuki:{sword:true,twist:10,lean:6,nod:-2,cock:-6,hips:[0,-.07],hand:[.34,.06,1.12],blade:[.55,-.8,.15],freeHand:[.12,-.15,.98],freeCurl:12,
        right:[.14,0,.08,0,16,0],left:[-.1,0,-.1,0,-14,0]}
    }}
];

// The pose of one hero in one set, or null.
export const poseFor = (set, id, slot) => set.byHero?.[id] ?? set.bySlot?.[slot] ?? null;
export const standing = {right:still,left:still};
