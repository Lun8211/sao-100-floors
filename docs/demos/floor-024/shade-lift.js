// Dark timber in the shade. The sky light alone leaves a surface about 14% of its own colour, which pale stone and plaster can bear;
// tarred wood and bark (a few percent of white to begin with) end up black and lose their boards and edges.
// Here brown paint takes more of the sky light the darker it is. Sunlight, lamp light and shadows stay as they are, and so do pale
// surfaces and cool ones (slate, shutters, window glass).
import { patchMaterial } from '../../shared/anime/patch-material.js';

export const lift = {day:2.6,night:3.4,bark:5.5}, pale = .22;

const code = strength => `#include <lights_fragment_end>
  {
    float paint = dot(diffuseColor.rgb,vec3(.3,.59,.11));
    float brown = smoothstep(0.,.45,(diffuseColor.r-diffuseColor.b)/(diffuseColor.r+diffuseColor.b+.001));
    reflectedLight.indirectDiffuse *= 1.+brown*${strength}*(1.-smoothstep(0.,${pale.toFixed(2)},paint));
  }`;

// The same for a shader that is already being changed; `night` is the GLSL name of a 0..1 evening uniform.
export const liftShade = (shader, night) => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>',code(`mix(${lift.day.toFixed(2)},${lift.night.toFixed(2)},${night})`));
};

// Pieces of the town model that need a mark of their own in the vertex colours of the kit.
// Straw is painted with the paper of the lamps, whose glow map is white: green 1 keeps it from shining like a window at night.
const every = (set, color) => { for (let i=0;i<color.count;i++) color[set](i,1); };
export const marks = {'straw-dummy':color => every('setY',color),'travel-stone':color => every('setZ',color)};

// Blue marks a travel stone: a little moonlight at night, so its shape stays clear against the paving away from the lamps.
export const stoneLight = shader => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
  reflectedLight.indirectDiffuse += diffuseColor.rgb*vKit.b*evening*vec3(.10,.125,.17);`);
};

// Leaf pictures are nearly black between the leaves. Seen from a few metres off, a thin leaf and that black share one texel and the
// plant turns black. This takes the black out again by the share the leaf has in the texel; full texels stay as they are.
// `gap` is the mean linear colour of the empty parts of the picture. `gain` then brightens dark green paint, which the contrast of
// the picture would crush; blossoms and pale straw keep theirs. Goes right after the picture is read.
export const leafPaint = (gap, gain = 0) => `
  {
    float leaf = max(diffuseColor.a,.2);
    diffuseColor.rgb = max(diffuseColor.rgb-(1.-leaf)*vec3(${gap.map(v => v.toFixed(4))}),0.)/leaf;
    diffuseColor.rgb *= 1.+${gain.toFixed(2)}*(1.-smoothstep(.06,.42,dot(diffuseColor.rgb,vec3(.3,.59,.11))));
  }`;

// For a material of its own, by day and night alike. Keeps what already hooks into its shader.
export const brightenShade = (material, amount = lift.day) => patchMaterial(material,'shade-lift '+amount,shader => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>',code(amount.toFixed(2)));
});
